// Screenshots of the Hatchway look, for everyone to review: the start screen, a document page (text, buttons, a field
// and code) and the Hatchway settings section, in each theme and scheme, at 1440x900 and a phone's 390x844. The Node
// side (look/build/shots.node.ts) opens real Pi Roam pages with this plugin in a real browser and checks the layout
// numerically; SVG/PNG files go to HATCHWAY_SHOTS.
//
// Run it with:
//
//   HATCHWAY_SHOTS=/Users/codydearkland/projects/hatchway-roam/.shots npm run test:page
//
// Environment:
//   HATCHWAY_SHOTS          where the PNGs (and layout.json) go; without it the case does nothing.
//   HATCHWAY_SHOTS_THEMES   comma-separated palette ids, e.g. "stillwater,frost" (default: stillwater).
//   HATCHWAY_SHOTS_SCHEMES  comma-separated "dark,light" (default: both).
//
// It sets the look's attributes on <html> directly for the pictures, as the brief allows.
import "@earendil-works/pi-roam/v1/testing/component";
import { it } from "node:test";
import { captureShots } from "../build/shots.node.ts";

it("saves screenshots of the look when HATCHWAY_SHOTS names a folder", async () => {
	const result = await captureShots();
	if (result === null) return;
	console.log(`shots: ${result.shots.length} pictures and layout.json in ${result.folder}`);
	for (const note of result.notes) console.log(`shots: ${note}`);
});
