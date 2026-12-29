// What a look is made of: the choices a person has, and the attributes on `<html>` that turn them on. The stylesheets
// (`theme.css`, `fonts.css`, `start.css`) and the code that sets the attributes (`apply.tsx`, `head.ts`) meet only here.

/** Pi Roam's own look: no attribute is set, so no rule of this plugin applies. */
export const ORIGINAL = "original";

/** The Passage palettes, in the brand kit's order. A scene has the id of its palette. */
export const PALETTE_IDS = ["blue-hour", "ember", "frost", "periapsis", "undertow", "stillwater", "umbra"] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];
export type ThemeChoice = PaletteId | typeof ORIGINAL;

/** The start screen's scene: the theme's own, one of the seven whatever the theme, or none. */
export type SceneChoice = "match" | PaletteId | "none";

/** Which typefaces: Hatchway's, or Pi Roam's under Hatchway's colours. */
export type TypeChoice = "hatchway" | typeof ORIGINAL;

export const DEFAULTS = { theme: "stillwater", scene: "match", type: "hatchway" } as const;

/** `data-hatchway-theme="stillwater"`: a palette id. Absent: Pi Roam's own look, and the two below are absent too. */
export const THEME_ATTRIBUTE = "data-hatchway-theme";
/** `data-hatchway-scene="frost"`: the palette id of the scene to draw, "match" already resolved. Absent: no scene. */
export const SCENE_ATTRIBUTE = "data-hatchway-scene";
/** `data-hatchway-type="hatchway"`: Hatchway's typefaces. Absent: Pi Roam's. */
export const TYPE_ATTRIBUTE = "data-hatchway-type";

export function isPalette(value: unknown): value is PaletteId {
	return PALETTE_IDS.some((id) => id === value);
}
