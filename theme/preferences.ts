// The person's three Hatchway choices, kept by the preferences plugin and followed by every page.

import { oneOf } from "@earendil-works/pi-roam/v1";
import { DEFAULTS, ORIGINAL, PALETTE_IDS, type SceneChoice, type ThemeChoice, type TypeChoice } from "./palettes.ts";
import { themePlugin } from "./plugin.ts";

/** Which palette: one of the seven, or Pi Roam's own look. */
export const Theme = themePlugin.preference<ThemeChoice>("theme", {
	version: 1,
	schema: oneOf(...PALETTE_IDS, ORIGINAL),
	default: DEFAULTS.theme,
});

/** The start screen's scene: the theme's own, any of the seven, or none. */
export const Scene = themePlugin.preference<SceneChoice>("scene", {
	version: 1,
	schema: oneOf("match", ...PALETTE_IDS, "none"),
	default: DEFAULTS.scene,
});

/** Which typefaces: Hatchway's, or Pi Roam's under Hatchway's colours. */
export const Type = themePlugin.preference<TypeChoice>("type", {
	version: 1,
	schema: oneOf("hatchway", ORIGINAL),
	default: DEFAULTS.type,
});
