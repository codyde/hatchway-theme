// Writes the working sign's drawings, `npm run build:working`: the mark's arch, diamond and door light up one after the
// other, as a strip of frames side by side that `mark.css` steps through, as Pi Roam does with its own sign.

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** The strip's frames, one round of the three parts. `mark.css` has the same number. */
const FRAMES = 45;
/** The square of the mark's drawing that a frame shows. */
const VIEW = { x: 6, y: 4, size: 88 };
/**
 * The parts in the order they light up, with their opacity at rest and lit. The arch is the mark's own and, much the
 * largest, stays gray, so the two colors are the bright moments. The diamond and the door are drawn larger and with
 * straight edges: the mark's stepped ones blur at 16 px.
 */
const PARTS = [
	{ id: "Passage", rest: 0.3, lit: 0.6, drawing: undefined },
	{ id: "Crown", rest: 0.2, lit: 1, drawing: "M50 34 72 47 50 60 28 47Z" },
	{ id: "Door", rest: 0.2, lit: 1, drawing: "M72 53 51 65.5V92L72 79.5Z" },
] as const;

/** How lit a part is at `turn` of the round: an even swell with no hold, so one part rises as the last one falls. */
function light(turn: number): number {
	return (1 - Math.cos(turn * 2 * Math.PI)) / 2;
}

const at = (path: string) => fileURLToPath(new URL(`../brand/${path}`, import.meta.url));

for (const scheme of ["light", "dark"] as const) {
	const mark = readFileSync(at(`mark-${scheme}.svg`), "utf8");
	const ink = /<g [^>]*fill="([^"]+)"/.exec(mark)?.[1];
	const parts = PARTS.map(({ id, drawing }) => {
		const path = new RegExp(`<path id="${id}"[^>]*/>`).exec(mark)?.[0];
		if (path === undefined || ink === undefined) throw new Error(`no ${id} in mark-${scheme}.svg`);
		const drawn = drawing === undefined ? path : path.replace(/ d="[^"]+"/, ` d="${drawing}"`);
		return drawn.includes("fill=") ? drawn : drawn.replace("<path ", `<path fill="${ink}" `);
	});
	const frames = Array.from({ length: FRAMES }, (_, frame) =>
		PARTS.map(({ id, rest, lit }, part) => {
			const opacity = rest + (lit - rest) * light(frame / FRAMES - part / PARTS.length);
			return `<use href="#${id}" x="${frame * VIEW.size}" opacity="${Number(opacity.toFixed(3))}"/>`;
		}).join(""),
	);
	writeFileSync(
		at(`working-${scheme}.svg`),
		`<svg xmlns="http://www.w3.org/2000/svg" width="${FRAMES * 64}" height="64" viewBox="${VIEW.x} ${VIEW.y} ${FRAMES * VIEW.size} ${VIEW.size}">
  <defs>
    ${parts.join("\n    ")}
  </defs>
  ${frames.join("\n  ")}
</svg>
`,
	);
}
