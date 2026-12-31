// The README's pictures, taken only when asked for:
//
//   HATCHWAY_README_SHOTS=$PWD/.shots/readme dev/page
//
// HATCHWAY_SHOTS_THEMES (comma-separated palette ids) takes fewer themes; every one by default.
import "@earendil-works/pi-roam/v1/testing/component";
import { it } from "node:test";
import { captureReadmeShots } from "../build/readme-shots.node.ts";

it("saves the README's pictures when HATCHWAY_README_SHOTS names a folder", async () => {
	const shots = await captureReadmeShots();
	if (shots !== null) console.log(`readme shots: ${shots.length} pictures`);
});
