// Proves the colour theme and typefaces: the generated sheet matches its generator, every colour token Pi Roam
// declares is either set or openly kept, rules stay under the look's attributes, contrast holds in all 14 theme and
// scheme pairs, and fonts apply only under the type attribute. Pure node:test, no page.

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ALLOWED_UNDECLARED, buildThemeCss } from "../build/theme.ts";
import { PALETTE_IDS, THEME_ATTRIBUTE, TYPE_ATTRIBUTE } from "../palettes.ts";

type Scheme = "light" | "dark";

const here = dirname(fileURLToPath(import.meta.url));
const lookDir = join(here, "..");
const themeCss = readFileSync(join(lookDir, "theme.css"), "utf8");
const fontsCss = readFileSync(join(lookDir, "fonts.css"), "utf8");
const require = createRequire(import.meta.url);
const piTokensCss = readFileSync(require.resolve("@earendil-works/design-tokens/pi.css"), "utf8");

interface ParsedRule {
	selectors: string[];
	declarations: Array<[string, string]>;
}

function parseRules(css: string): ParsedRule[] {
	const source = css.replace(/\/\*[\s\S]*?\*\//g, "");
	const rules: ParsedRule[] = [];
	const pattern = /([^{}]+)\{([^{}]*)\}/g;
	let match = pattern.exec(source);
	while (match) {
		const selectors = match[1]
			.split(",")
			.map((selector) => selector.trim())
			.filter(Boolean);
		const declarations: Array<[string, string]> = [];
		for (const piece of match[2].split(";")) {
			const text = piece.trim();
			if (!text) continue;
			const colon = text.indexOf(":");
			if (colon < 0) throw new Error(`Declaration without a colon: ${text}`);
			declarations.push([
				text.slice(0, colon).trim(),
				text
					.slice(colon + 1)
					.trim()
					.replace(/\s+/g, " "),
			]);
		}
		rules.push({ selectors, declarations });
		match = pattern.exec(source);
	}
	return rules;
}

const themeRules = parseRules(themeCss);
const fontRules = parseRules(fontsCss);
const declaredColourTokens = new Set<string>();
const declaredProps = new Set<string>();
for (const rule of themeRules) {
	for (const [prop] of rule.declarations) {
		if (!prop.startsWith("--")) continue;
		declaredProps.add(prop);
		if (/^--semantic-(color|shadow)-/.test(prop)) declaredColourTokens.add(prop);
	}
}

// One scheme's value for a declaration: light-dark() picks its side, then var() follows tokens in the sheet.
function pickLightDark(value: string, scheme: Scheme): string {
	if (!value.startsWith("light-dark(") || !value.endsWith(")")) return value;
	const inner = value.slice("light-dark(".length, -1);
	let depth = 0;
	let split = -1;
	for (let i = 0; i < inner.length; i++) {
		const char = inner[i];
		if (char === "(") depth += 1;
		else if (char === ")") depth -= 1;
		else if (char === "," && depth === 0) {
			split = i;
			break;
		}
	}
	if (split < 0) throw new Error(`Bad light-dark(): ${value}`);
	const light = inner.slice(0, split).trim();
	const dark = inner.slice(split + 1).trim();
	return scheme === "light" ? light : dark;
}

function rawThemeMap(themeId: string): Map<string, string> {
	const raw = new Map<string, string>();
	for (const rule of themeRules) {
		const applies = rule.selectors.some(
			(selector) =>
				selector === `:root:root[${THEME_ATTRIBUTE}]` || selector === `:root:root[${THEME_ATTRIBUTE}="${themeId}"]`,
		);
		if (!applies) continue;
		for (const [prop, value] of rule.declarations) {
			if (prop.startsWith("--")) raw.set(prop, value);
		}
	}
	return raw;
}

function resolveValue(value: string, raw: Map<string, string>, scheme: Scheme): string {
	const picked = pickLightDark(value, scheme);
	const variable = /^var\((--[a-z0-9-]+)\)$/.exec(picked);
	if (!variable) return picked;
	const target = variable[1];
	const next = raw.get(target);
	if (next === undefined) throw new Error(`Undeclared variable ${target}`);
	return resolveValue(next, raw, scheme);
}

interface ResolvedMap {
	raw: Map<string, string>;
	values: Map<string, string>;
}

function themeMap(themeId: string, scheme: Scheme): ResolvedMap {
	const raw = rawThemeMap(themeId);
	const values = new Map<string, string>();
	for (const [prop] of raw) {
		const value = raw.get(prop);
		if (value === undefined) continue;
		values.set(prop, resolveValue(value, raw, scheme));
	}
	return { raw, values };
}

interface Rgba {
	r: number;
	g: number;
	b: number;
	a: number;
}

function parseColour(value: string): Rgba {
	if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
	const hex = /^#([0-9a-f]{6})$/i.exec(value);
	if (hex) {
		const clean = hex[1];
		return {
			r: Number.parseInt(clean.slice(0, 2), 16),
			g: Number.parseInt(clean.slice(2, 4), 16),
			b: Number.parseInt(clean.slice(4, 6), 16),
			a: 1,
		};
	}
	const rgb = /^rgb\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+))?\s*\)$/i.exec(value);
	if (rgb) {
		return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] === undefined ? 1 : Number(rgb[4]) };
	}
	throw new Error(`Not a colour: ${value}`);
}

function over(top: Rgba, bottom: Rgba): Rgba {
	if (top.a >= 1) return top;
	if (bottom.a < 1) throw new Error("A translucent backdrop cannot be composited");
	return {
		r: top.r * top.a + bottom.r * (1 - top.a),
		g: top.g * top.a + bottom.g * (1 - top.a),
		b: top.b * top.a + bottom.b * (1 - top.a),
		a: 1,
	};
}

function relativeLuminance(colour: Rgba): number {
	const [r, g, b] = [colour.r, colour.g, colour.b].map((channel) => {
		const value = channel / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(foreground: Rgba, background: Rgba): number {
	const a = relativeLuminance(over(foreground, background));
	const b = relativeLuminance(background);
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function tokenColour(combo: { id: string; scheme: Scheme; values: Map<string, string> }, token: string): Rgba {
	const value = combo.values.get(token);
	if (value === undefined) throw new Error(`${combo.id}/${combo.scheme}: missing ${token}`);
	return parseColour(value);
}

function measure(
	combo: { id: string; scheme: Scheme; values: Map<string, string> },
	foreground: string,
	background: string,
	backdrop?: string,
): number {
	const fg = tokenColour(combo, foreground);
	let bg = tokenColour(combo, background);
	if (bg.a < 1) {
		if (!backdrop) throw new Error(`${combo.id}/${combo.scheme}: ${background} is translucent; name a backdrop`);
		bg = over(bg, tokenColour(combo, backdrop));
	}
	return contrastRatio(over(fg, bg), bg);
}

interface Combo {
	id: string;
	scheme: Scheme;
	values: Map<string, string>;
}

const COMBOS: Combo[] = [];
for (const id of PALETTE_IDS) {
	for (const scheme of ["light", "dark"] as const) {
		const resolved = themeMap(id, scheme);
		for (const [prop, value] of resolved.values) {
			if (/^--semantic-color-/.test(prop)) {
				assert.doesNotThrow(() => parseColour(value), `${id}/${scheme}: ${prop} resolves to a colour (${value})`);
			}
		}
		COMBOS.push({ id, scheme, values: resolved.values });
	}
}

function expectAtLeast(
	failures: string[],
	combo: Combo,
	foreground: string,
	background: string,
	minimum: number,
	backdrop?: string,
): void {
	const ratio = measure(combo, foreground, background, backdrop);
	if (ratio < minimum) {
		const where = backdrop ? `${background} over ${backdrop}` : background;
		failures.push(
			`${combo.id}/${combo.scheme}: ${foreground} (${combo.values.get(foreground)}) on ${where} (${combo.values.get(background)}) is ${ratio.toFixed(2)}:1, needs ${minimum}:1`,
		);
	}
}

function report(failures: string[], title: string): void {
	assert.equal(failures.length, 0, `${title}\n${failures.join("\n")}`);
}

test("theme.css is exactly what look/build/theme.ts writes", () => {
	assert.equal(themeCss, buildThemeCss());
});

test("every colour and shadow token Pi declares is either set or in the commented allowlist", () => {
	const piTokens = new Set<string>();
	for (const match of piTokensCss.matchAll(/(--semantic-(?:color|shadow)-[a-z0-9-]+)\s*:/g)) {
		piTokens.add(match[1]);
	}
	assert.ok(piTokens.size > 150, `Expected Pi's semantic colour tokens, found ${piTokens.size}`);
	for (const token of piTokens) {
		const kept = token in ALLOWED_UNDECLARED;
		assert.ok(
			declaredColourTokens.has(token) !== kept,
			kept ? `${token} is allowlisted so theme.css must not set it` : `${token} must be set or allowlisted`,
		);
	}
	for (const token of declaredColourTokens) {
		assert.ok(piTokens.has(token), `${token} is not a Pi Roam colour token`);
	}
	for (const [token, reason] of Object.entries(ALLOWED_UNDECLARED)) {
		assert.ok(reason.length > 10, `${token} needs a reason in the allowlist`);
		assert.ok(themeCss.includes(` *   ${token} - `), `${token} must be named in theme.css's comment`);
	}
});

test("every selector sits under an attribute from palettes.ts, with raised specificity", () => {
	for (const rule of themeRules) {
		for (const selector of rule.selectors) {
			assert.ok(selector.includes(`[${THEME_ATTRIBUTE}`), `Selector must require ${THEME_ATTRIBUTE}: ${selector}`);
			assert.ok(
				selector.startsWith(":root:root["),
				`Selector must raise specificity above Pi's :root / [data-color-scheme] rules: ${selector}`,
			);
			const named = new RegExp(`\\[${THEME_ATTRIBUTE}="([^"]+)"\\]`).exec(selector);
			if (named) {
				assert.ok(
					(PALETTE_IDS as readonly string[]).includes(named[1]),
					`Selector names an unknown palette: ${selector}`,
				);
			}
		}
	}
	for (const id of PALETTE_IDS) {
		assert.ok(
			themeRules.some((rule) => rule.selectors.includes(`:root:root[${THEME_ATTRIBUTE}="${id}"]`)),
			`theme.css must style palette ${id}`,
		);
	}
	for (const rule of fontRules) {
		if (rule.selectors.includes("@font-face")) continue;
		for (const selector of rule.selectors) {
			assert.ok(
				selector.includes(`[${TYPE_ATTRIBUTE}]`) || selector.includes(`[${TYPE_ATTRIBUTE}=`),
				`fonts.css rule must require ${TYPE_ATTRIBUTE}: ${selector}`,
			);
		}
	}
});

test("token blocks repeat on a nested [data-color-scheme] subtree and set color-scheme explicitly", () => {
	const tokenRules = themeRules.filter((rule) => rule.declarations.some(([prop]) => prop.startsWith("--")));
	assert.ok(tokenRules.length >= 8, "expected shared and per-theme token blocks");
	for (const rule of tokenRules) {
		const rootSelectors = rule.selectors.filter((selector) => !selector.includes("[data-color-scheme]"));
		assert.ok(rootSelectors.length > 0, "each token block needs a root selector");
		for (const rootSelector of rootSelectors) {
			assert.ok(
				rule.selectors.includes(`${rootSelector} [data-color-scheme]`),
				`${rootSelector} must repeat its tokens on a nested [data-color-scheme]`,
			);
		}
	}
	const schemeValue = (selector: string): string | undefined => {
		const rule = themeRules.find((candidate) => candidate.selectors.includes(selector));
		return rule?.declarations.find(([prop]) => prop === "color-scheme")?.[1];
	};
	const root = `:root:root[${THEME_ATTRIBUTE}]`;
	assert.equal(schemeValue(root), "light dark");
	assert.equal(schemeValue(`${root}[data-color-scheme="light"]`), "light");
	assert.equal(schemeValue(`${root}[data-color-scheme="dark"]`), "dark");
	assert.equal(schemeValue(`${root} [data-color-scheme="light"]`), "light");
	assert.equal(schemeValue(`${root} [data-color-scheme="dark"]`), "dark");
});

test("aliases and radii resolve inside theme.css itself", () => {
	for (const themeId of PALETTE_IDS) {
		const raw = rawThemeMap(themeId);
		for (const [prop, value] of raw) {
			for (const match of value.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
				const target = match[1];
				assert.ok(declaredProps.has(target), `${prop} points at ${target}, which theme.css does not declare`);
				assert.ok(raw.has(target), `${prop} points at ${target}, which theme ${themeId} does not set`);
			}
		}
	}
	for (const scheme of ["light", "dark"] as const) {
		const resolved = themeMap(PALETTE_IDS[0], scheme);
		assert.equal(resolved.values.get("--semantic-dimension-radius-small"), "5px");
		assert.equal(resolved.values.get("--semantic-dimension-radius-medium"), "7px");
		assert.equal(resolved.values.get("--semantic-dimension-radius-large"), "11px");
		assert.equal(resolved.values.get("--semantic-dimension-radius-default"), "7px");
		for (const alias of [
			"--semantic-color-icon-primary",
			"--semantic-color-background-checkbox-selected",
			"--semantic-color-background-slider-progress",
			"--semantic-color-icon-checkbox-indicator",
		]) {
			assert.ok(resolved.values.get(alias)?.startsWith("#"), `${alias} must resolve to our value`);
		}
	}
});

test("text holds 4.5:1 on canvas, surface, the secondary fills and the ghost washes it sits on", () => {
	const failures: string[] = [];
	const textTokens = [
		"--semantic-color-text-primary",
		"--semantic-color-text-secondary",
		"--semantic-color-text-link",
		"--semantic-color-text-information",
		"--semantic-color-text-negative",
		"--semantic-color-text-positive",
		"--semantic-color-text-warning",
	];
	const codeTokens = [
		"--semantic-color-text-code",
		"--semantic-color-text-code-comment",
		"--semantic-color-text-code-punctuation",
		"--semantic-color-text-code-function",
		"--semantic-color-text-code-keyword",
		"--semantic-color-text-code-number",
		"--semantic-color-text-code-string",
		"--semantic-color-text-code-type",
		"--semantic-color-text-code-variable",
	];
	const baseFills = [
		"--semantic-color-background-canvas",
		"--semantic-color-background-surface",
		"--semantic-color-background-fill-secondary",
		"--semantic-color-background-fill-secondary-hover",
		"--semantic-color-background-fill-secondary-active",
	];
	for (const combo of COMBOS) {
		for (const text of [...textTokens, ...codeTokens]) {
			for (const fill of baseFills) expectAtLeast(failures, combo, text, fill, 4.5);
		}
		for (let index = 1; index <= 6; index++) {
			for (const fill of baseFills) {
				expectAtLeast(failures, combo, `--semantic-color-text-message-sender-${index}`, fill, 4.5);
			}
		}
		for (const backdrop of ["--semantic-color-background-canvas", "--semantic-color-background-surface"]) {
			// Neutral ghost wash: primary and secondary text, and information text on secondary/tertiary buttons.
			for (const fill of [
				"--semantic-color-background-fill-ghost-neutral-hover",
				"--semantic-color-background-fill-ghost-neutral-active",
			]) {
				for (const text of ["text-primary", "text-secondary", "text-information"]) {
					expectAtLeast(failures, combo, `--semantic-color-${text}`, fill, 4.5, backdrop);
				}
			}
			// Semantic ghost washes: each semantic text on its own ghost fill.
			for (const name of ["information", "negative", "positive", "warning"]) {
				for (const state of ["hover", "active"]) {
					expectAtLeast(
						failures,
						combo,
						`--semantic-color-text-${name}`,
						`--semantic-color-background-fill-ghost-${name}-${state}`,
						4.5,
						backdrop,
					);
				}
			}
		}
		// Paired text on semantic secondary fills.
		for (const name of ["information", "negative", "positive", "warning"]) {
			for (const state of ["", "-hover", "-active"]) {
				expectAtLeast(
					failures,
					combo,
					`--semantic-color-text-on-secondary-fill-${name}`,
					`--semantic-color-background-fill-secondary-${name}${state}`,
					4.5,
				);
			}
		}
		// Paired text on the neutral secondary fill.
		expectAtLeast(
			failures,
			combo,
			"--semantic-color-text-on-secondary-fill",
			"--semantic-color-background-fill-secondary",
			4.5,
		);
		expectAtLeast(
			failures,
			combo,
			"--semantic-color-text-on-secondary-fill",
			"--semantic-color-background-fill-secondary-hover",
			4.5,
		);
		expectAtLeast(
			failures,
			combo,
			"--semantic-color-text-on-secondary-fill",
			"--semantic-color-background-fill-secondary-active",
			4.5,
		);
		// Text on media.
		expectAtLeast(failures, combo, "--semantic-color-text-on-media", "--semantic-color-background-media", 4.5);
	}
	report(failures, "Text contrast below 4.5:1:");
});

test("text on every filled control holds 4.5:1 in rest, hover and active", () => {
	const failures: string[] = [];
	const families = ["", "-information", "-negative", "-positive", "-warning", "-neutral"];
	for (const combo of COMBOS) {
		for (const family of families) {
			for (const state of ["", "-hover", "-active"]) {
				expectAtLeast(
					failures,
					combo,
					"--semantic-color-text-on-primary-fill",
					`--semantic-color-background-fill-primary${family}${state}`,
					4.5,
				);
			}
		}
		for (const state of ["", "-hover", "-active"]) {
			expectAtLeast(
				failures,
				combo,
				"--semantic-color-text-on-inverse-fill",
				`--semantic-color-background-fill-inverse${state}`,
				4.5,
			);
		}
	}
	report(failures, "Filled control text below 4.5:1:");
});

test("focus rings, control boundaries and switch marks hold 3:1", () => {
	const failures: string[] = [];
	for (const combo of COMBOS) {
		const controlBackgrounds = [
			"--semantic-color-background-canvas",
			"--semantic-color-background-surface",
			"--semantic-color-background-fill-secondary",
			"--semantic-color-background-fill-secondary-hover",
			"--semantic-color-background-fill-secondary-active",
		];
		for (const ring of [
			"--semantic-color-focus-ring",
			"--semantic-color-focus-ring-negative",
			"--semantic-color-focus-ring-positive",
			"--semantic-color-focus-ring-warning",
		]) {
			for (const bg of controlBackgrounds) expectAtLeast(failures, combo, ring, bg, 3);
		}
		for (const edge of ["--semantic-color-border-edge", "--semantic-color-border-primary"]) {
			for (const bg of controlBackgrounds) expectAtLeast(failures, combo, edge, bg, 3);
		}
		for (const border of [
			"--semantic-color-border-information",
			"--semantic-color-border-negative",
			"--semantic-color-border-positive",
			"--semantic-color-border-warning",
		]) {
			for (const bg of controlBackgrounds) expectAtLeast(failures, combo, border, bg, 3);
		}
		for (const mark of ["--semantic-color-icon-on-selected-fill", "--semantic-color-icon-checkbox-indicator"]) {
			for (const state of ["", "-hover", "-active"]) {
				expectAtLeast(failures, combo, mark, `--semantic-color-background-fill-selected${state}`, 3);
			}
		}
		for (const bg of ["--semantic-color-background-canvas", "--semantic-color-background-surface"]) {
			expectAtLeast(failures, combo, "--semantic-color-background-switch", bg, 3);
		}
		expectAtLeast(
			failures,
			combo,
			"--semantic-color-background-switch-knob",
			"--semantic-color-background-switch",
			3,
		);
		expectAtLeast(
			failures,
			combo,
			"--semantic-color-background-switch-knob",
			"--semantic-color-background-switch-selected",
			3,
		);
		for (let index = 1; index <= 10; index++) {
			for (const bg of ["--semantic-color-background-canvas", "--semantic-color-background-surface"]) {
				expectAtLeast(failures, combo, `--semantic-color-background-fill-data-viz-${index * 100}`, bg, 3);
			}
		}
	}
	report(failures, "Focus, boundary or mark contrast below 3:1:");
});

test("fonts.css declares Hatchway Sans and Hatchway Mono II and applies them only under the type attribute", () => {
	const faces = fontRules.filter((rule) => rule.selectors.includes("@font-face"));
	const value = (rule: ParsedRule, prop: string): string | undefined =>
		rule.declarations.find(([name]) => name === prop)?.[1];
	const expected: Array<[string, string, string, string, string]> = [
		["Hatchway Sans", "normal", "400", "HatchwaySans-Regular.woff2", "woff2"],
		["Hatchway Sans", "normal", "500", "HatchwaySans-Medium.woff2", "woff2"],
		["Hatchway Sans", "normal", "600", "HatchwaySans-SemiBold.woff2", "woff2"],
		["Hatchway Sans", "normal", "700", "HatchwaySans-Bold.woff2", "woff2"],
		["Hatchway Mono II", "normal", "400", "HatchwayMonoII-Regular.ttf", "truetype"],
		["Hatchway Mono II", "italic", "400", "HatchwayMonoII-Italic.ttf", "truetype"],
		["Hatchway Mono II", "normal", "700", "HatchwayMonoII-Bold.ttf", "truetype"],
		["Hatchway Mono II", "italic", "700", "HatchwayMonoII-BoldItalic.ttf", "truetype"],
	];
	assert.equal(faces.length, expected.length, "one @font-face per cut");
	for (const [family, style, weight, file, format] of expected) {
		const face = faces.find(
			(rule) =>
				value(rule, "font-family") === `"${family}"` &&
				value(rule, "font-style") === style &&
				value(rule, "font-weight") === weight,
		);
		assert.ok(face, `missing ${family} ${style} ${weight}`);
		assert.equal(value(face, "font-display"), "swap");
		const src = value(face, "src") ?? "";
		assert.ok(src.includes(`url("./fonts/${file}")`), `${family} ${weight} must point at ./fonts/${file}`);
		assert.ok(src.includes(`format("${format}")`), `${family} ${weight} must declare format("${format}")`);
		assert.ok(existsSync(join(lookDir, "fonts", file)), `font file missing: look/fonts/${file}`);
	}
	// Hatchway Sans ships no italic cut; emphasis relies on synthesis, so the font-synthesis rule must allow it.
	assert.ok(
		faces
			.filter((rule) => value(rule, "font-family") === '"Hatchway Sans"')
			.every((rule) => value(rule, "font-style") === "normal"),
		"Hatchway Sans has only normal faces",
	);
	const scoped = fontRules.filter((rule) => !rule.selectors.includes("@font-face"));
	assert.equal(scoped.length, 1, "one rule applies the typefaces");
	const rule = scoped[0];
	const families = {
		"--semantic-font-family-ui": { starts: '"Hatchway Sans"', ends: "sans-serif" },
		"--semantic-font-family-prose": { starts: '"Hatchway Sans"', ends: "serif" },
		"--semantic-font-family-code": { starts: '"Hatchway Mono II"', ends: "monospace" },
	} as const;
	for (const [prop, shape] of Object.entries(families)) {
		const stack = value(rule, prop);
		assert.ok(stack, `${prop} must be set under [${TYPE_ATTRIBUTE}]`);
		assert.ok(stack.startsWith(shape.starts), `${prop} must lead with ${shape.starts}: ${stack}`);
		assert.ok(stack.trimEnd().endsWith(shape.ends), `${prop} must fall back to ${shape.ends}: ${stack}`);
		assert.ok(stack.split(",").length >= 3, `${prop} needs sensible fallbacks: ${stack}`);
	}
	assert.match(value(rule, "font-synthesis") ?? "", /\bstyle\b/, "italic synthesis must be allowed");
	// The families are named only by @font-face and by the scoped rule, so nothing uses them without the attribute.
	for (const candidate of fontRules) {
		if (candidate.selectors.includes("@font-face") || candidate === rule) continue;
		assert.ok(
			!candidate.declarations.some(([, declValue]) => declValue.includes("Hatchway")),
			"Hatchway fonts must not be applied outside the type attribute",
		);
	}
});
