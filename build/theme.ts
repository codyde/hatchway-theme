// Builds look/theme.css: Hatchway's neutrals and seven Passage accents mapped onto Pi Roam's semantic colour tokens.
// Plain Node with type stripping, no dependencies: `node look/build/theme.ts` (or `npm run build:theme`).

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PALETTE_IDS } from "../palettes.ts";

type Scheme = "light" | "dark";
type Rgb = [number, number, number];

interface ThemeEntry {
	id: string;
	label: string;
	accentLight: string;
	accentDark: string;
}

interface ThemesFile {
	themes: ThemeEntry[];
}

interface ControlColours {
	accent: string;
	onAccent: string;
	hover: string;
	pressed: string;
	focus: string;
}

interface ControlsFile {
	themes: Record<string, Record<Scheme, ControlColours>>;
}

interface Neutrals {
	face: string;
	well: string;
	ink: string;
	dim: string;
	line: string;
	edge: string;
	danger: string;
	success: string;
	merged: string;
	warning: string;
}

// The Passages' shared neutrals and status colours, light / dark. Face is the canvas, well the surface (sidebar,
// insets); line is the quiet divider, edge the control border (strengthened below until it holds 3:1 on its fills).
const NEUTRALS: Record<Scheme, Neutrals> = {
	light: {
		face: "#ffffff",
		well: "#f7f7f6",
		ink: "#191a1d",
		dim: "#575961",
		line: "#e0e0df",
		edge: "#c3c5c9",
		danger: "#ac1638",
		success: "#126342",
		merged: "#6b33ae",
		warning: "#834d00",
	},
	dark: {
		face: "#141518",
		well: "#0d0e10",
		ink: "#f8f7f5",
		dim: "#acafb8",
		line: "#303136",
		edge: "#42444b",
		danger: "#ff8395",
		success: "#78dfb1",
		merged: "#c39af9",
		warning: "#e6ac3d",
	},
};

// The indicator on a selected accent fill (the links' accentLight / accentDark): white in light, near-black in dark,
// since the dark accents are light pastels. Primary controls take their own onAccent from controls.json instead.
const ON_ACCENT: Record<Scheme, string> = { light: "#ffffff", dark: "#0b0c0e" };

// Alpha of the soft ghost washes (hover / active).
const GHOST_NEUTRAL: Record<Scheme, [number, number]> = { light: [0.04, 0.08], dark: [0.05, 0.08] };
const GHOST_SEMANTIC: Record<Scheme, [number, number]> = { light: [0.06, 0.11], dark: [0.08, 0.12] };
// How strongly a semantic tint pulls off the canvas for secondary fills (rest / hover / active).
const SECONDARY_TINT: Record<Scheme, [number, number, number]> = {
	light: [0.07, 0.1, 0.13],
	dark: [0.1, 0.14, 0.18],
};
// Focus halo alpha.
const FOCUS_HALO: Record<Scheme, number> = { light: 0.32, dark: 0.48 };

function parseHex(hex: string): Rgb {
	const clean = hex.trim().replace(/^#/, "");
	if (!/^[0-9a-fA-F]{6}$/.test(clean)) throw new Error(`Not a six-digit hex colour: ${hex}`);
	return [
		Number.parseInt(clean.slice(0, 2), 16),
		Number.parseInt(clean.slice(2, 4), 16),
		Number.parseInt(clean.slice(4, 6), 16),
	];
}

function toHex(rgb: Rgb): string {
	return `#${rgb
		.map((channel) =>
			Math.max(0, Math.min(255, Math.round(channel)))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

function mix(a: string, b: string, amount: number): string {
	const from = parseHex(a);
	const to = parseHex(b);
	return toHex([0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * amount) as Rgb);
}

function rgbString(rgb: Rgb, alpha: number): string {
	const [r, g, b] = rgb;
	return `rgb(${r} ${g} ${b} / ${Number(alpha.toFixed(2))})`;
}

function withAlpha(hex: string, alpha: number): string {
	return rgbString(parseHex(hex), alpha);
}

function luminance(rgb: Rgb): number {
	const channels = rgb.map((channel) => {
		const value = channel / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
	const la = luminance(parseHex(a));
	const lb = luminance(parseHex(b));
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

// A translucent colour laid over an opaque one, rounded the way the compositor settles it.
function composite(fg: string, alpha: number, bg: string): string {
	const top = parseHex(fg);
	const bottom = parseHex(bg);
	return toHex([0, 1, 2].map((i) => top[i] * alpha + bottom[i] * (1 - alpha)) as Rgb);
}

interface Adjustment {
	colour: string;
	step: number;
}

// The smallest step from a brand colour toward `toward` that clears `ratio` on every background. Ties go to the brand.
function ensureContrast(
	start: string,
	backgrounds: string[],
	ratio: number,
	toward: string,
	stepSize: number,
): Adjustment {
	for (let step = 0; step <= 1 + 1e-9; step += stepSize) {
		const colour = mix(start, toward, Math.min(1, step));
		if (backgrounds.every((background) => contrast(colour, background) >= ratio)) {
			return { colour, step: Number(step.toFixed(3)) };
		}
	}
	throw new Error(`No mix of ${start} toward ${toward} reached ${ratio}:1 on every background`);
}

interface Derived {
	neutrals: Neutrals;
	fillSecondary: string;
	fillSecondaryHover: string;
	fillSecondaryActive: string;
	edgeStrong: string;
	edgeStep: number;
}

function derive(scheme: Scheme): Derived {
	const n = NEUTRALS[scheme];
	const fillSecondary = mix(n.well, n.line, 0.4);
	const fillSecondaryHover = mix(n.well, n.line, 0.6);
	const fillSecondaryActive = mix(n.well, n.line, 0.8);
	// Pi uses its primary border for checkbox, radio and other control outlines, so the brand edge must hold 3:1 on
	// the canvas, surface and every fill a control can sit on (inputs use fill-secondary and its hover / active).
	const edge = ensureContrast(
		n.edge,
		[n.face, n.well, fillSecondary, fillSecondaryHover, fillSecondaryActive],
		3.02,
		n.ink,
		0.005,
	);
	return {
		neutrals: n,
		fillSecondary,
		fillSecondaryHover,
		fillSecondaryActive,
		edgeStrong: edge.colour,
		edgeStep: edge.step,
	};
}

const DERIVED: Record<Scheme, Derived> = { light: derive("light"), dark: derive("dark") };

interface Accent {
	brand: string;
	colour: string;
	step: number;
}

// The link / selected accent: the brand's accentLight or accentDark, lifted or deepened toward ink just enough that
// link and information text hold 4.5:1 on canvas, surface, fill-secondary, the neutral and semantic ghost washes, and
// the semantic tints it sits on.
function ensureAccent(scheme: Scheme, accentLight: string, accentDark: string): Accent {
	const d = DERIVED[scheme];
	const brand = (scheme === "light" ? accentLight : accentDark).toLowerCase();
	const [ghostHover, ghostActive] = GHOST_NEUTRAL[scheme];
	const [semanticHover, semanticActive] = GHOST_SEMANTIC[scheme];
	const tints = SECONDARY_TINT[scheme];
	const fixed: string[] = [
		d.neutrals.face,
		d.neutrals.well,
		d.fillSecondary,
		d.fillSecondaryHover,
		d.fillSecondaryActive,
	];
	for (const bg of [d.neutrals.face, d.neutrals.well]) {
		fixed.push(composite(d.neutrals.ink, ghostHover, bg), composite(d.neutrals.ink, ghostActive, bg));
	}
	// 4.52 gives a hair of room for rounding between the generator and any renderer.
	for (let step = 0; step <= 1 + 1e-9; step += 0.01) {
		const candidate = mix(brand, d.neutrals.ink, Math.min(1, step));
		const checks = [...fixed];
		for (const amount of tints) checks.push(mix(d.neutrals.face, candidate, amount));
		for (const bg of [d.neutrals.face, d.neutrals.well]) {
			checks.push(composite(candidate, semanticHover, bg), composite(candidate, semanticActive, bg));
		}
		if (checks.every((background) => contrast(candidate, background) >= 4.52)) {
			return { brand, colour: candidate, step: Number(step.toFixed(2)) };
		}
	}
	throw new Error(`No adjustment of ${brand} in ${scheme} reached 4.5:1`);
}

// Tokens kept from Pi Roam, with the reason they are not themed. The logo marks are Pi Roam's own brand, not
// Hatchway's; the monochrome mark already flips black / white with Pi's color-scheme.
export const ALLOWED_UNDECLARED: Record<string, string> = {
	"--semantic-color-logo-earendil": "Earendil's own mark keeps Pi Roam's colour.",
	"--semantic-color-logo-monochrome": "Pi Roam flips its monochrome mark with the color scheme.",
	"--semantic-color-logo-symbol-1": "Earendil's own mark keeps Pi Roam's colour.",
	"--semantic-color-logo-symbol-2": "Earendil's own mark keeps Pi Roam's colour.",
	"--semantic-color-logo-symbol-3": "Earendil's own mark keeps Pi Roam's colour.",
	"--semantic-color-logo-symbol-4": "Earendil's own mark keeps Pi Roam's colour.",
	"--semantic-color-logo-wordmark": "Earendil's own wordmark keeps Pi Roam's colour.",
};

const color = (name: string): string => `--semantic-color-${name}`;

// Every semantic colour and shadow token Pi Roam declares, in the order the generated sheet lists them.
const BACKGROUND_TOKENS = [
	"activity",
	"backdrop",
	"canvas",
	"checkbox",
	"checkbox-active",
	"checkbox-hover",
	"checkbox-selected",
	"fill-data-viz-100",
	"fill-data-viz-200",
	"fill-data-viz-300",
	"fill-data-viz-400",
	"fill-data-viz-500",
	"fill-data-viz-600",
	"fill-data-viz-700",
	"fill-data-viz-800",
	"fill-data-viz-900",
	"fill-data-viz-1000",
	"fill-ghost",
	"fill-ghost-active",
	"fill-ghost-hover",
	"fill-ghost-information",
	"fill-ghost-information-active",
	"fill-ghost-information-hover",
	"fill-ghost-negative",
	"fill-ghost-negative-active",
	"fill-ghost-negative-hover",
	"fill-ghost-neutral",
	"fill-ghost-neutral-active",
	"fill-ghost-neutral-hover",
	"fill-ghost-positive",
	"fill-ghost-positive-active",
	"fill-ghost-positive-hover",
	"fill-ghost-warning-active",
	"fill-ghost-warning-hover",
	"fill-inverse",
	"fill-inverse-active",
	"fill-inverse-hover",
	"fill-primary",
	"fill-primary-active",
	"fill-primary-hover",
	"fill-primary-information",
	"fill-primary-information-active",
	"fill-primary-information-hover",
	"fill-primary-negative",
	"fill-primary-negative-active",
	"fill-primary-negative-hover",
	"fill-primary-neutral",
	"fill-primary-neutral-active",
	"fill-primary-neutral-hover",
	"fill-primary-positive",
	"fill-primary-positive-active",
	"fill-primary-positive-hover",
	"fill-primary-warning",
	"fill-primary-warning-active",
	"fill-primary-warning-hover",
	"fill-secondary",
	"fill-secondary-active",
	"fill-secondary-hover",
	"fill-secondary-information",
	"fill-secondary-information-active",
	"fill-secondary-information-hover",
	"fill-secondary-negative",
	"fill-secondary-negative-active",
	"fill-secondary-negative-hover",
	"fill-secondary-positive",
	"fill-secondary-positive-active",
	"fill-secondary-positive-hover",
	"fill-secondary-warning",
	"fill-secondary-warning-active",
	"fill-secondary-warning-hover",
	"fill-selected",
	"fill-selected-active",
	"fill-selected-hover",
	"media",
	"radio",
	"radio-active",
	"radio-hover",
	"radio-selected",
	"radio-selected-active",
	"radio-selected-hover",
	"scrim",
	"scrim-hover",
	"skeleton",
	"slider-progress",
	"slider-progress-active",
	"slider-progress-hover",
	"slider-track",
	"slider-track-active",
	"slider-track-endstop",
	"slider-track-hover",
	"surface",
	"switch",
	"switch-knob",
	"switch-selected",
] as const;

const BORDER_TOKENS = ["edge", "information", "negative", "positive", "primary", "secondary", "warning"] as const;

const FOCUS_TOKENS = ["halo", "halo-negative", "ring", "ring-negative", "ring-positive", "ring-warning"] as const;

const ICON_TOKENS = [
	"checkbox-indicator",
	"information",
	"link",
	"negative",
	"on-inverse-fill",
	"on-primary-fill",
	"on-secondary-fill",
	"on-secondary-fill-information",
	"on-secondary-fill-negative",
	"on-secondary-fill-positive",
	"on-secondary-fill-warning",
	"on-selected-fill",
	"positive",
	"primary",
	"radio-indicator",
	"secondary",
	"warning",
] as const;

const TEXT_TOKENS = [
	"code",
	"code-comment",
	"code-function",
	"code-keyword",
	"code-number",
	"code-punctuation",
	"code-string",
	"code-type",
	"code-variable",
	"information",
	"link",
	"message-sender-1",
	"message-sender-2",
	"message-sender-3",
	"message-sender-4",
	"message-sender-5",
	"message-sender-6",
	"negative",
	"on-inverse-fill",
	"on-media",
	"on-primary-fill",
	"on-secondary-fill",
	"on-secondary-fill-information",
	"on-secondary-fill-negative",
	"on-secondary-fill-positive",
	"on-secondary-fill-warning",
	"positive",
	"primary",
	"secondary",
	"warning",
] as const;

const SHADOW_TOKENS = ["--semantic-shadow-popup", "--semantic-shadow-sticky"] as const;

const ALL_TOKENS: string[] = [
	...BACKGROUND_TOKENS.map((name) => color(`background-${name}`)),
	...BORDER_TOKENS.map((name) => color(`border-${name}`)),
	...FOCUS_TOKENS.map((name) => color(`focus-${name}`)),
	...ICON_TOKENS.map((name) => color(`icon-${name}`)),
	...TEXT_TOKENS.map((name) => color(`text-${name}`)),
	...SHADOW_TOKENS,
];

// Accent-dependent tokens: the same names on every theme, filled from that theme's controls and accent.
const THEME_TOKENS = [
	color("background-fill-ghost-information-hover"),
	color("background-fill-ghost-information-active"),
	color("background-fill-primary"),
	color("background-fill-primary-hover"),
	color("background-fill-primary-active"),
	color("background-fill-primary-information"),
	color("background-fill-primary-neutral"),
	color("background-fill-primary-neutral-hover"),
	color("background-fill-primary-neutral-active"),
	color("background-fill-primary-negative"),
	color("background-fill-primary-negative-hover"),
	color("background-fill-primary-negative-active"),
	color("background-fill-primary-positive"),
	color("background-fill-primary-positive-hover"),
	color("background-fill-primary-positive-active"),
	color("background-fill-primary-warning"),
	color("background-fill-primary-warning-hover"),
	color("background-fill-primary-warning-active"),
	color("background-fill-primary-information-hover"),
	color("background-fill-primary-information-active"),
	color("background-fill-secondary-information"),
	color("background-fill-secondary-information-hover"),
	color("background-fill-secondary-information-active"),
	color("background-fill-selected"),
	color("background-fill-selected-hover"),
	color("background-fill-selected-active"),
	color("border-information"),
	color("focus-halo"),
	color("focus-ring"),
	color("text-code-keyword"),
	color("text-information"),
	color("text-link"),
	color("text-on-primary-fill"),
	color("text-on-secondary-fill-information"),
];

// Aliases that hold in every scheme and theme; each points at a token this sheet also declares.
const ALIASES: Record<string, string> = {
	[color("background-checkbox")]: "var(--semantic-color-background-fill-ghost-neutral)",
	[color("background-checkbox-active")]: "var(--semantic-color-background-fill-ghost-neutral-active)",
	[color("background-checkbox-hover")]: "var(--semantic-color-background-fill-ghost-neutral-hover)",
	[color("background-checkbox-selected")]: "var(--semantic-color-background-fill-selected)",
	[color("background-radio")]: "var(--semantic-color-background-fill-ghost-neutral)",
	[color("background-radio-active")]: "var(--semantic-color-background-fill-ghost-neutral-active)",
	[color("background-radio-hover")]: "var(--semantic-color-background-fill-ghost-neutral-hover)",
	[color("background-radio-selected")]: "var(--semantic-color-background-fill-selected)",
	[color("background-radio-selected-active")]: "var(--semantic-color-background-fill-selected-active)",
	[color("background-radio-selected-hover")]: "var(--semantic-color-background-fill-selected-hover)",
	[color("background-slider-progress")]: "var(--semantic-color-background-fill-selected)",
	[color("background-slider-progress-active")]: "var(--semantic-color-background-fill-selected-active)",
	[color("background-slider-progress-hover")]: "var(--semantic-color-background-fill-selected-hover)",
	[color("background-slider-track")]: "var(--semantic-color-background-fill-secondary)",
	[color("background-slider-track-active")]: "var(--semantic-color-background-fill-secondary-active)",
	[color("background-slider-track-hover")]: "var(--semantic-color-background-fill-secondary-hover)",
	[color("background-slider-track-endstop")]: "var(--semantic-color-border-primary)",
	[color("background-switch-selected")]: "var(--semantic-color-background-fill-selected)",
	[color("icon-checkbox-indicator")]: "var(--semantic-color-icon-on-selected-fill)",
	[color("icon-information")]: "var(--semantic-color-text-information)",
	[color("icon-link")]: "var(--semantic-color-text-link)",
	[color("icon-negative")]: "var(--semantic-color-text-negative)",
	[color("icon-on-inverse-fill")]: "var(--semantic-color-text-on-inverse-fill)",
	[color("icon-on-primary-fill")]: "var(--semantic-color-text-on-primary-fill)",
	[color("icon-on-secondary-fill")]: "var(--semantic-color-text-on-secondary-fill)",
	[color("icon-on-secondary-fill-information")]: "var(--semantic-color-text-on-secondary-fill-information)",
	[color("icon-on-secondary-fill-negative")]: "var(--semantic-color-text-on-secondary-fill-negative)",
	[color("icon-on-secondary-fill-positive")]: "var(--semantic-color-text-on-secondary-fill-positive)",
	[color("icon-on-secondary-fill-warning")]: "var(--semantic-color-text-on-secondary-fill-warning)",
	[color("icon-radio-indicator")]: "var(--semantic-color-icon-on-selected-fill)",
	[color("icon-positive")]: "var(--semantic-color-text-positive)",
	[color("icon-primary")]: "var(--semantic-color-text-primary)",
	[color("icon-secondary")]: "var(--semantic-color-text-secondary)",
	[color("icon-warning")]: "var(--semantic-color-text-warning)",
};

// Values that do not change with the color scheme (or carry their own light-dark() in a shadow).
const CONSTANTS: Record<string, string> = {
	[color("background-media")]: "#000000",
	[color("text-on-media")]: "#ffffff",
	[color("icon-on-selected-fill")]: `light-dark(${ON_ACCENT.light}, ${ON_ACCENT.dark})`,
	"--semantic-shadow-popup": "2px 2px 8px light-dark(rgb(17 18 21 / 0.14), rgb(0 0 0 / 0.55))",
	"--semantic-shadow-sticky": "0 4px 8px light-dark(rgb(17 18 21 / 0.12), rgb(0 0 0 / 0.35))",
};

// Chart and sender order: brand themes whose ensured accents stay readable on both canvas and surface.
const SHARED_ACCENT_THEMES = ["blue-hour", "ember", "stillwater", "periapsis", "undertow", "frost", "umbra"] as const;

interface BuildInputs {
	themes: ThemesFile;
	controls: ControlsFile;
}

function loadInputs(): BuildInputs {
	const here = dirname(fileURLToPath(import.meta.url));
	const brandDir = join(here, "..", "brand");
	const themes = JSON.parse(readFileSync(join(brandDir, "themes.json"), "utf8")) as ThemesFile;
	const controls = JSON.parse(readFileSync(join(brandDir, "controls.json"), "utf8")) as ControlsFile;
	return { themes, controls };
}

function themeEntry(themes: ThemesFile, id: string): ThemeEntry {
	const entry = themes.themes.find((candidate) => candidate.id === id);
	if (!entry) throw new Error(`themes.json has no theme ${id}`);
	return entry;
}

interface Context {
	themes: ThemesFile;
	controls: ControlsFile;
	accents: Record<Scheme, Record<string, Accent>>;
}

function makeContext(inputs: BuildInputs): Context {
	const accents: Record<Scheme, Record<string, Accent>> = { light: {}, dark: {} };
	for (const scheme of ["light", "dark"] as const) {
		for (const id of SHARED_ACCENT_THEMES) {
			const entry = themeEntry(inputs.themes, id);
			accents[scheme][id] = ensureAccent(scheme, entry.accentLight, entry.accentDark);
		}
	}
	return { ...inputs, accents };
}

function accentOf(context: Context, id: string, scheme: Scheme): Accent {
	const accent = context.accents[scheme][id];
	if (!accent) throw new Error(`No ensured accent for ${id} in ${scheme}`);
	return accent;
}

// All tokens the same for every theme, one scheme at a time. Values are final CSS colours (hex, rgb(), transparent).
function commonColours(context: Context, scheme: Scheme): Map<string, string> {
	const d = DERIVED[scheme];
	const n = d.neutrals;
	const values = new Map<string, string>();
	const set = (name: string, value: string): void => {
		values.set(color(name), value);
	};
	const [ghostHover, ghostActive] = GHOST_NEUTRAL[scheme];
	const [semanticHover, semanticActive] = GHOST_SEMANTIC[scheme];
	const tints = SECONDARY_TINT[scheme];
	const tint = (semantic: string, amount: number): string => mix(n.face, semantic, amount);

	set("background-canvas", n.face);
	set("background-surface", n.well);
	set("background-activity", withAlpha(n.ink, 0.04));
	set("background-scrim", withAlpha("#0b0c0e", scheme === "light" ? 0.5 : 0.62));
	set("background-scrim-hover", withAlpha("#0b0c0e", scheme === "light" ? 0.18 : 0.24));
	set("background-backdrop", scheme === "light" ? withAlpha(n.ink, 0.24) : withAlpha("#0b0c0e", 0.55));
	set("background-skeleton", withAlpha(n.ink, scheme === "light" ? 0.08 : 0.09));

	set("background-fill-secondary", d.fillSecondary);
	set("background-fill-secondary-hover", d.fillSecondaryHover);
	set("background-fill-secondary-active", d.fillSecondaryActive);

	// Negative, positive and warning keep one meaning in every theme: tinted secondary fills, ghost washes, solid
	// primary fills (with the brand's darkened/lightened steps), borders, text and focus rings.
	const semantic = (prefix: "negative" | "positive" | "warning", tone: string): void => {
		set(`background-fill-secondary-${prefix}`, tint(tone, tints[0]));
		set(`background-fill-secondary-${prefix}-hover`, tint(tone, tints[1]));
		set(`background-fill-secondary-${prefix}-active`, tint(tone, tints[2]));
		if (prefix !== "warning") set(`background-fill-ghost-${prefix}`, "transparent");
		set(`background-fill-ghost-${prefix}-hover`, withAlpha(tone, semanticHover));
		set(`background-fill-ghost-${prefix}-active`, withAlpha(tone, semanticActive));
		set(`border-${prefix}`, tone);
		set(`text-${prefix}`, tone);
		set(`text-on-secondary-fill-${prefix}`, tone);
		set(`focus-ring-${prefix}`, tone);
	};
	semantic("negative", n.danger);
	semantic("positive", n.success);
	semantic("warning", n.warning);

	set("background-fill-ghost", "transparent");
	set("background-fill-ghost-hover", withAlpha(n.ink, ghostHover));
	set("background-fill-ghost-active", withAlpha(n.ink, ghostActive));
	set("background-fill-ghost-neutral", "transparent");
	set("background-fill-ghost-neutral-hover", withAlpha(n.ink, ghostHover));
	set("background-fill-ghost-neutral-active", withAlpha(n.ink, ghostActive));
	set("background-fill-ghost-information", "transparent");

	set("background-fill-inverse", n.ink);
	set("background-fill-inverse-hover", mix(n.ink, n.face, 0.12));
	set("background-fill-inverse-active", mix(n.ink, n.face, 0.24));
	set("background-switch", d.edgeStrong);
	set("background-switch-knob", n.face);

	set("border-edge", d.edgeStrong);
	set("border-primary", d.edgeStrong);
	set("border-secondary", n.line);

	set("focus-halo-negative", withAlpha(n.danger, FOCUS_HALO[scheme]));

	set("text-primary", n.ink);
	set("text-secondary", n.dim);
	set("text-code", mix(n.ink, n.face, 0.12));
	set("text-code-comment", n.dim);
	set("text-code-punctuation", n.dim);
	set("text-code-function", n.warning);
	set("text-code-number", n.success);
	set("text-code-string", n.danger);
	set("text-code-type", n.merged);
	set("text-code-variable", scheme === "light" ? "#366484" : "#9bcce4");
	set("text-on-inverse-fill", n.face);
	set("text-on-secondary-fill", n.dim);

	// Ten calm chart steps and six sender colours, drawn from brand themes, merged purple, warning and dim.
	const chart = SHARED_ACCENT_THEMES.map((id) => accentOf(context, id, scheme).colour);
	const chartAll = [...chart, n.merged, n.warning, n.dim];
	for (const [index, value] of chartAll.entries()) set(`background-fill-data-viz-${(index + 1) * 100}`, value);
	const senders = ["blue-hour", "stillwater", "undertow", "periapsis", "frost", "warning"] as const;
	for (const [index, id] of senders.entries()) {
		set(`text-message-sender-${index + 1}`, id === "warning" ? n.warning : accentOf(context, id, scheme).colour);
	}

	return values;
}

interface ThemeResult {
	values: Map<string, string>;
	notes: string[];
}

// Accent-dependent tokens for one theme in one scheme.
function themeColours(context: Context, themeId: string, scheme: Scheme): ThemeResult {
	const d = DERIVED[scheme];
	const n = d.neutrals;
	const accent = accentOf(context, themeId, scheme);
	const control = context.controls.themes[themeId]?.[scheme];
	if (!control) throw new Error(`controls.json has no ${scheme} controls for ${themeId}`);
	const values = new Map<string, string>();
	const set = (name: string, value: string): void => {
		values.set(color(name), value);
	};
	const tints = SECONDARY_TINT[scheme];
	const [semanticHover, semanticActive] = GHOST_SEMANTIC[scheme];
	const link = accent.colour;
	const accentColour = control.accent.toLowerCase();
	const hoverColour = control.hover.toLowerCase();
	const pressedColour = control.pressed.toLowerCase();
	const focusColour = control.focus.toLowerCase();

	set("background-fill-primary", accentColour);
	set("background-fill-primary-hover", hoverColour);
	set("background-fill-primary-active", pressedColour);
	set("background-fill-primary-information", accentColour);
	set("background-fill-primary-information-hover", hoverColour);
	set("background-fill-primary-information-active", pressedColour);

	set("background-fill-selected", link);
	set("background-fill-selected-hover", mix(link, n.ink, 0.12));
	set("background-fill-selected-active", mix(link, n.ink, 0.24));

	set("background-fill-secondary-information", mix(n.face, link, tints[0]));
	set("background-fill-secondary-information-hover", mix(n.face, link, tints[1]));
	set("background-fill-secondary-information-active", mix(n.face, link, tints[2]));
	set("background-fill-ghost-information-hover", withAlpha(link, semanticHover));
	set("background-fill-ghost-information-active", withAlpha(link, semanticActive));

	set("border-information", link);
	set("focus-ring", focusColour);
	set("focus-halo", withAlpha(focusColour, FOCUS_HALO[scheme]));

	// The controls carry their own onAccent (white on the dark scheme's blue-hour and umbra). Solid semantic and
	// neutral primary fills follow it: deep tones for light text, the scheme's pastel tones for dark text, each
	// hover / active stepping away from the text's luminance so contrast only grows.
	const onAccent = control.onAccent.toLowerCase();
	const lightText = luminance(parseHex(onAccent)) > 0.5;
	set("text-on-primary-fill", onAccent);
	const away = lightText ? "#0b0c0e" : "#ffffff";
	for (const [prefix, tone] of [
		["negative", lightText ? NEUTRALS.light.danger : n.danger],
		["positive", lightText ? NEUTRALS.light.success : n.success],
		["warning", lightText ? NEUTRALS.light.warning : n.warning],
	] as const) {
		set(`background-fill-primary-${prefix}`, tone);
		set(`background-fill-primary-${prefix}-hover`, mix(tone, away, 0.08));
		set(`background-fill-primary-${prefix}-active`, mix(tone, away, 0.16));
	}
	const neutral = lightText ? "#191a1d" : n.ink;
	set("background-fill-primary-neutral", neutral);
	set("background-fill-primary-neutral-hover", lightText ? mix(neutral, "#ffffff", 0.12) : mix(neutral, n.face, 0.12));
	set(
		"background-fill-primary-neutral-active",
		lightText ? mix(neutral, "#ffffff", 0.24) : mix(neutral, n.face, 0.24),
	);

	set("text-link", link);
	set("text-information", link);
	set("text-code-keyword", link);
	set("text-on-secondary-fill-information", link);

	const notes: string[] = [];
	if (accent.step > 0) {
		const percent = Math.round(accent.step * 100);
		notes.push(
			`${scheme}: brand accent ${accent.brand} adjusted ${percent}% toward ink (${link}) to hold 4.5:1 on surface and its fills`,
		);
	}
	return { values, notes };
}

// Biome keeps lines to 120 columns (a tab counting as its 3-space indent) and breaks a long light-dark() over three
// lines; match that so the generated sheet needs no formatting pass.
function declaration(line: string): string {
	if (!line.startsWith("--")) return `\t${line}`;
	const inside = line.slice(0, -1);
	const start = inside.indexOf(": light-dark(");
	if (start !== -1 && inside.length + 4 > 120) {
		const args = inside.slice(start + ": light-dark(".length, -1);
		const split = args.indexOf(", ");
		if (split !== -1) {
			const name = inside.slice(0, start);
			return `\t${name}: light-dark(\n\t\t${args.slice(0, split)},\n\t\t${args.slice(split + 2)}\n\t);`;
		}
	}
	return `\t${line}`;
}

function cssBlock(selectorLines: string[], lines: string[]): string {
	const body = lines.flatMap((line) => declaration(line).split("\n")).join("\n");
	return `${selectorLines.join(",\n")} {\n${body}\n}\n`;
}

function lightDark(light: string, dark: string): string {
	return light === dark ? light : `light-dark(${light}, ${dark})`;
}

export function buildThemeCss(): string {
	const context = makeContext(loadInputs());
	const common = { light: commonColours(context, "light"), dark: commonColours(context, "dark") };
	const themeResults: Record<string, Record<Scheme, ThemeResult>> = {};
	for (const id of PALETTE_IDS) {
		themeResults[id] = {
			light: themeColours(context, id, "light"),
			dark: themeColours(context, id, "dark"),
		};
	}

	// Every token must land in exactly one of: a shared value, a theme value, an alias, or a constant.
	const themeNames = new Set(THEME_TOKENS);
	for (const name of common.light.keys()) {
		if (!common.dark.has(name)) throw new Error(`Shared token ${name} missing in dark`);
	}
	for (const name of common.dark.keys()) {
		if (!common.light.has(name)) throw new Error(`Shared token ${name} missing in light`);
	}
	for (const id of PALETTE_IDS) {
		const block = themeResults[id];
		if (!block) throw new Error(`Missing ${id}`);
		for (const scheme of ["light", "dark"] as const) {
			for (const name of block[scheme].values.keys()) {
				if (!themeNames.has(name)) throw new Error(`Theme token ${name} not in THEME_TOKENS`);
			}
		}
	}
	for (const name of ALL_TOKENS) {
		if (name in ALLOWED_UNDECLARED) continue;
		const inCommon = common.light.has(name);
		const inTheme = themeNames.has(name);
		const inAlias = name in ALIASES;
		const inConstant = name in CONSTANTS;
		const count = [inCommon, inTheme, inAlias, inConstant].filter(Boolean).length;
		if (count !== 1) throw new Error(`Token ${name} is set ${count} ways; it needs exactly one`);
	}
	for (const name of common.light.keys()) {
		if (!ALL_TOKENS.includes(name) || themeNames.has(name)) throw new Error(`Unexpected shared token ${name}`);
	}
	for (const id of PALETTE_IDS) {
		for (const scheme of ["light", "dark"] as const) {
			for (const name of themeResults[id][scheme].values.keys()) {
				if (common.light.has(name)) throw new Error(`Token ${name} set both shared and themed`);
			}
		}
	}
	for (const name of [...Object.keys(ALIASES), ...Object.keys(CONSTANTS)]) {
		if (!ALL_TOKENS.includes(name)) throw new Error(`Unexpected token ${name}`);
		if (common.light.has(name) || themeNames.has(name)) throw new Error(`Token ${name} set more than once`);
	}

	const header = [
		"/* Hatchway Look: colours for Pi Roam. Generated by look/build/theme.ts from look/brand/themes.json and",
		" * look/brand/controls.json. Do not edit by hand; run `npm run build:theme`.",
		" *",
		" * Values that follow the color scheme use light-dark(), so System, forced light, forced dark and a nested",
		" * [data-color-scheme] subtree each resolve to their own scheme. Selectors carry :root twice (and the theme",
		" * attribute) to win over Pi's :root, :root[data-color-scheme] and prefers-color-scheme rules; the token blocks",
		" * repeat on [data-color-scheme] descendants so a nested subtree is themed too.",
		" *",
		" * Canvas is face, surface is well, text is ink / dim, dividers line, control borders edge (strengthened to 3:1).",
		" * Primary fills come from controls.json, with each theme's own onAccent; links, selected states and information",
		" * follow accentLight / accentDark; negative, positive and warning keep one meaning in every theme. Solid",
		" * semantic primary fills follow onAccent: deep tones under light text, the scheme's pastel tones under dark text.",
		" * Charts, code syntax and sender names use one calm set drawn from the brand colours in both schemes.",
		" *",
		" * Kept from Pi Roam (not themed):",
		...Object.entries(ALLOWED_UNDECLARED).map(([name, reason]) => ` *   ${name} - ${reason}`),
		" */",
	].join("\n");

	// color-scheme itself: Pi sets it on :root, forced light/dark and in the prefers-color-scheme media rule, but not
	// on nested [data-color-scheme] elements. Set it explicitly on all of them, above Pi's specificity.
	const schemeRules = [
		cssBlock([":root:root[data-hatchway-theme]"], ["color-scheme: light dark;"]),
		cssBlock([':root:root[data-hatchway-theme][data-color-scheme="light"]'], ["color-scheme: light;"]),
		cssBlock([':root:root[data-hatchway-theme][data-color-scheme="dark"]'], ["color-scheme: dark;"]),
		cssBlock([':root:root[data-hatchway-theme] [data-color-scheme="light"]'], ["color-scheme: light;"]),
		cssBlock([':root:root[data-hatchway-theme] [data-color-scheme="dark"]'], ["color-scheme: dark;"]),
	].join("\n");

	const light = DERIVED.light;
	const dark = DERIVED.dark;
	const commonLines: string[] = [
		`/* Control edge: brand ${NEUTRALS.light.edge} / ${NEUTRALS.dark.edge} fails 3:1 on control fills;`,
		` * moved ${Math.round(light.edgeStep * 100)}% / ${Math.round(dark.edgeStep * 100)}% toward ink to ${light.edgeStrong} / ${dark.edgeStrong}. */`,
	];
	for (const name of ALL_TOKENS) {
		if (name in ALLOWED_UNDECLARED || themeNames.has(name)) continue;
		if (name in ALIASES) {
			commonLines.push(`${name}: ${ALIASES[name]};`);
		} else if (name in CONSTANTS) {
			commonLines.push(`${name}: ${CONSTANTS[name]};`);
		} else {
			const l = common.light.get(name);
			const r = common.dark.get(name);
			if (!l || !r) throw new Error(`No shared value for ${name}`);
			commonLines.push(`${name}: ${lightDark(l, r)};`);
		}
	}
	// Radii: medium 7, small 5, large 11; Pi's default follows medium.
	commonLines.push(
		"--semantic-dimension-radius-small: 5px;",
		"--semantic-dimension-radius-medium: 7px;",
		"--semantic-dimension-radius-large: 11px;",
		"--semantic-dimension-radius-default: var(--semantic-dimension-radius-medium);",
	);

	const themeBlocks: string[] = [];
	for (const id of PALETTE_IDS) {
		const palette = themeResults[id];
		if (!palette) throw new Error(`Missing theme ${id}`);
		const selector = `:root:root[data-hatchway-theme="${id}"]`;
		const lines: string[] = [];
		const themeNotes = [...palette.light.notes, ...palette.dark.notes];
		if (themeNotes.length > 0) lines.push(`/* ${id}: ${themeNotes.join("; ")}. */`);
		for (const name of THEME_TOKENS) {
			const l = palette.light.values.get(name);
			const r = palette.dark.values.get(name);
			if (!l || !r) throw new Error(`No ${id} value for ${name}`);
			lines.push(`${name}: ${lightDark(l, r)};`);
		}
		themeBlocks.push(cssBlock([selector, `${selector} [data-color-scheme]`], lines));
	}

	const commonBlock = cssBlock(
		[":root:root[data-hatchway-theme]", ":root:root[data-hatchway-theme] [data-color-scheme]"],
		commonLines,
	);

	return `${header}\n\n${schemeRules}\n${[commonBlock, ...themeBlocks].join("\n")}`;
}

export function writeThemeCss(): string {
	const css = buildThemeCss();
	const output = join(dirname(fileURLToPath(import.meta.url)), "..", "theme.css");
	writeFileSync(output, css);
	return output;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	const written = writeThemeCss();
	console.log(`Wrote ${written}`);
}
