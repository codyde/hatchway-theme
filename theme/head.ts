// The look before the page's first paint and the values remembered for it: one head script (`server.ts`,
// `PageHeadScripts` every page) sets the attributes from this browser's last choices, so there is no flash of Pi Roam's
// look before the preferences answer. `apply.tsx` sets the same attributes while the page runs and keeps the choices
// remembered. Stored values are the device's and untrusted: every field is checked, and anything else falls back to
// the defaults (what a new person gets).

import {
	DEFAULTS,
	isPalette,
	ORIGINAL,
	PALETTE_IDS,
	type PaletteId,
	SCENE_ATTRIBUTE,
	type SceneChoice,
	THEME_ATTRIBUTE,
	type ThemeChoice,
	TYPE_ATTRIBUTE,
	type TypeChoice,
} from "./palettes.ts";
import { themePlugin } from "./plugin.ts";

/** The person's look: the three choices together. */
export type LookValues = {
	readonly theme: ThemeChoice;
	readonly scene: SceneChoice;
	readonly type: TypeChoice;
};

/** Where the last look is remembered: `localStorage` is the origin's, every plugin's, so the key is the plugin's own. */
export const REMEMBERED_LOOK = themePlugin.id("remembered-look");

/** The palette id of the scene to draw, or `undefined` for none (Pi Roam's own look has no scene either). */
export function sceneOf(theme: ThemeChoice, scene: SceneChoice): PaletteId | undefined {
	if (theme === ORIGINAL || scene === "none") return undefined;
	return scene === "match" ? theme : scene;
}

/** Reads a stored string as choices, one field at a time: anything unreadable or unknown falls back to its default. */
export function readStoredLook(raw: string | null): LookValues {
	if (raw === null) return DEFAULTS;
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return DEFAULTS;
	}
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return DEFAULTS;
	const record = parsed as Record<string, unknown>;
	return {
		theme: isTheme(record.theme) ? record.theme : DEFAULTS.theme,
		scene: isScene(record.scene) ? record.scene : DEFAULTS.scene,
		type: isType(record.type) ? record.type : DEFAULTS.type,
	};
}

function isTheme(value: unknown): value is ThemeChoice {
	return value === ORIGINAL || isPalette(value);
}

function isScene(value: unknown): value is SceneChoice {
	return value === "match" || value === "none" || isPalette(value);
}

function isType(value: unknown): value is TypeChoice {
	return value === "hatchway" || value === ORIGINAL;
}

/** The look this browser last saw, else the defaults. Never throws: storage may be refused. */
export function rememberedLook(): LookValues {
	try {
		const storage = localStorage;
		try {
			return readStoredLook(storage.getItem(REMEMBERED_LOOK));
		} catch {
			return DEFAULTS;
		}
	} catch {
		return DEFAULTS;
	}
}

/** Keeps `values` for the next page's start. Storage full or refused keeps the page working without it. */
export function rememberLook(values: LookValues): void {
	try {
		localStorage.setItem(
			REMEMBERED_LOOK,
			JSON.stringify({ theme: values.theme, scene: values.scene, type: values.type }),
		);
	} catch {
		// Storage full or refused: the next start draws the defaults until the preference answers.
	}
}

/** Removes the three attributes: Pi Roam's own look. */
function clearAttributes(root: HTMLElement): void {
	root.removeAttribute(THEME_ATTRIBUTE);
	root.removeAttribute(SCENE_ATTRIBUTE);
	root.removeAttribute(TYPE_ATTRIBUTE);
}

/**
 * Tells the page's colour watchers (the terminals' `watchTheme`: a MutationObserver on `data-color-scheme`) that the
 * look changed. Present: the attribute is set again to the same value, which is a mutation. Absent (System): a value
 * no light or dark rule matches is added and removed in the same task; the observer still gets its records and reads
 * the final, absent state, and nothing paints the temporary value.
 */
export function notifyColorScheme(root: HTMLElement): void {
	const scheme = root.getAttribute("data-color-scheme");
	if (scheme !== null) {
		root.setAttribute("data-color-scheme", scheme);
		return;
	}
	root.setAttribute("data-color-scheme", "system");
	root.removeAttribute("data-color-scheme");
}

/** Sets `values` on `root`: theme "original" removes all three; scene "match" resolves to the theme's own palette. */
export function applyLook(root: HTMLElement, values: LookValues): void {
	clearAttributes(root);
	if (values.theme !== ORIGINAL) {
		root.setAttribute(THEME_ATTRIBUTE, values.theme);
		const scene = sceneOf(values.theme, values.scene);
		if (scene !== undefined) root.setAttribute(SCENE_ATTRIBUTE, scene);
		if (values.type === "hatchway") root.setAttribute(TYPE_ATTRIBUTE, values.type);
	}
	notifyColorScheme(root);
}

/** Removes all three attributes, for when the plugin is off, and tells the page's colour watchers. */
export function clearLook(root: HTMLElement): void {
	clearAttributes(root);
	notifyColorScheme(root);
}

/**
 * The head script: sets the attributes on `<html>` from the remembered look, before the page's first paint. With
 * nothing stored, or storage refused or full of garbage, it applies the defaults; it never throws.
 */
export const LOOK_HEAD_SCRIPT = `(() => {
	const DEFAULTS = ${JSON.stringify(DEFAULTS)};
	const PALETTES = ${JSON.stringify(PALETTE_IDS)};
	const isPalette = (value) => typeof value === "string" && PALETTES.indexOf(value) !== -1;
	let values = DEFAULTS;
	try {
		const raw = localStorage.getItem(${JSON.stringify(REMEMBERED_LOOK)});
		if (typeof raw === "string") {
			const parsed = JSON.parse(raw);
			if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
				values = {
					theme: parsed.theme === "original" || isPalette(parsed.theme) ? parsed.theme : DEFAULTS.theme,
					scene: parsed.scene === "match" || parsed.scene === "none" || isPalette(parsed.scene) ? parsed.scene : DEFAULTS.scene,
					type: parsed.type === "hatchway" || parsed.type === "original" ? parsed.type : DEFAULTS.type,
				};
			}
		}
	} catch {}
	const root = document.documentElement;
	if (!root) return;
	root.removeAttribute(${JSON.stringify(THEME_ATTRIBUTE)});
	root.removeAttribute(${JSON.stringify(SCENE_ATTRIBUTE)});
	root.removeAttribute(${JSON.stringify(TYPE_ATTRIBUTE)});
	if (values.theme === "original") return;
	root.setAttribute(${JSON.stringify(THEME_ATTRIBUTE)}, values.theme);
	const scene = values.scene === "match" ? values.theme : values.scene;
	if (scene !== "none") root.setAttribute(${JSON.stringify(SCENE_ATTRIBUTE)}, scene);
	if (values.type === "hatchway") root.setAttribute(${JSON.stringify(TYPE_ATTRIBUTE)}, values.type);
})();`;
