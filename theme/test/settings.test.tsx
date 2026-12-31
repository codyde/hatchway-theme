// The Hatchway settings section in a real page of Chromium on a real server (`componentPage`): the page's hold
// applies the defaults, picking a theme sets the attributes at once and remembers the choice, Pi Roam's card removes
// every attribute and hides the start screen and typeface rows, the choice survives a remount, arrow keys move and
// pick a theme, and a theme change notifies watchers of data-color-scheme with the attribute present or absent.

import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { REMEMBERED_LOOK } from "../head.ts";
import { ORIGINAL, SCENE_ATTRIBUTE, THEME_ATTRIBUTE, TYPE_ATTRIBUTE } from "../palettes.ts";
import { LookSettings } from "../settings.tsx";
import blueHourDark from "../thumbs/dark/blue-hour.webp?url";
import blueHourLight from "../thumbs/light/blue-hour.webp?url";

const root = () => document.documentElement;

/** A page of the person's settings with the Hatchway section drawn in it; the page's own hold applies the look. */
async function settingsPage() {
	const page = await componentPage({ as: "participant", builtIns: ["things", "preferences"] });
	page.render(<LookSettings piece={[]} onPiece={() => {}} />);
	await page.loaded();
	return page;
}

it("picking a theme applies its palette and scene at once", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	const frost = await page.screen.findByRole("radio", { name: "Frost" });
	await page.user.click(frost);
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "frost"));
	assert.equal(root().getAttribute(SCENE_ATTRIBUTE), "frost");
	assert.equal(root().getAttribute(TYPE_ATTRIBUTE), "hatchway");
	await waitFor(() => assert.equal(frost.getAttribute("aria-checked"), "true"));
	await waitFor(() =>
		assert.deepEqual(JSON.parse(localStorage.getItem(REMEMBERED_LOOK) ?? "null"), {
			theme: "frost",
			scene: "match",
			type: "hatchway",
		}),
	);
});

it("choosing Pi Roam removes every Hatchway attribute and hides its own rows", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	await page.user.click(await page.screen.findByRole("radio", { name: "Frost" }));
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "frost"));
	await page.user.click(await page.screen.findByRole("radio", { name: "Pi Roam" }));
	await waitFor(() => assert.equal(root().hasAttribute(THEME_ATTRIBUTE), false));
	assert.equal(root().hasAttribute(SCENE_ATTRIBUTE), false);
	assert.equal(root().hasAttribute(TYPE_ATTRIBUTE), false);
	await waitFor(() => assert.ok(page.screen.queryByText("Start screen") === null, "start screen row hidden"));
	assert.ok(page.screen.queryByText("Typeface") === null, "typeface row hidden");
	assert.ok(
		page.screen.queryByRole("radio", { name: "Pi Roam" })?.getAttribute("aria-checked") === "true",
		"Pi Roam chosen",
	);
	const kept = JSON.parse(localStorage.getItem(REMEMBERED_LOOK) ?? "null") as { readonly theme?: string };
	assert.equal(kept.theme, ORIGINAL);
});

it("keeps the chosen theme across a remount", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	await page.user.click(await page.screen.findByRole("radio", { name: "Umbra" }));
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "umbra"));
	page.render(null);
	page.render(<LookSettings piece={[]} onPiece={() => {}} />);
	await page.loaded();
	const umbra = await page.screen.findByRole("radio", { name: "Umbra" });
	await waitFor(() => assert.equal(umbra.getAttribute("aria-checked"), "true"));
	assert.equal(root().getAttribute(THEME_ATTRIBUTE), "umbra");
	assert.equal(root().getAttribute(SCENE_ATTRIBUTE), "umbra");
});

it("moves and picks the theme with arrow keys", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	// The chosen card is the group's one tab stop; an arrow moves to the next card and picks it.
	await page.user.keyboard("{Tab}");
	await page.user.keyboard("{ArrowRight}");
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "umbra"));
	await page.user.keyboard("{ArrowRight}");
	await waitFor(() => assert.equal(root().hasAttribute(THEME_ATTRIBUTE), false));
});

it("picks a start screen scene and Pi Roam's typeface from their rows", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	await page.user.click(await page.screen.findByRole("button", { name: /Start screen/ }));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "Frost" }));
	await waitFor(() => assert.equal(root().getAttribute(SCENE_ATTRIBUTE), "frost"));
	assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater");

	await page.user.click(await page.screen.findByRole("button", { name: /Start screen/ }));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "None" }));
	await waitFor(() => assert.equal(root().hasAttribute(SCENE_ATTRIBUTE), false));
	assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater");

	await page.user.click(await page.screen.findByRole("button", { name: /Typeface/ }));
	await page.user.click(await page.screen.findByRole("menuitemradio", { name: "Pi Roam" }));
	await waitFor(() => assert.equal(root().hasAttribute(TYPE_ATTRIBUTE), false));
	assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater");
});

it("shows the scene thumbnails for the light or dark mode now in effect", async () => {
	await settingsPage();
	const sources = () =>
		[...document.querySelectorAll<HTMLImageElement>("[data-hatchway-themes] img")].map((image) => image.src);
	assert.equal(sources().length, 7, "one thumbnail per theme, Pi Roam's card having none");
	root().setAttribute("data-color-scheme", "light");
	await waitFor(() => assert.equal(sources()[0], blueHourLight));
	root().setAttribute("data-color-scheme", "dark");
	await waitFor(() => assert.equal(sources()[0], blueHourDark));
	root().setAttribute("data-color-scheme", "light");
	await waitFor(() => assert.equal(sources()[0], blueHourLight));
});

it("notifies watchers of data-color-scheme with the attribute set and with it absent", async () => {
	const page = await settingsPage();
	await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "stillwater"));
	let mutations = 0;
	const observer = new MutationObserver(() => {
		mutations += 1;
	});
	observer.observe(root(), { attributes: true, attributeFilter: ["data-color-scheme"] });
	try {
		root().setAttribute("data-color-scheme", "dark");
		await waitFor(() => assert.ok(mutations > 0));
		mutations = 0;
		await page.user.click(await page.screen.findByRole("radio", { name: "Frost" }));
		await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "frost"));
		await waitFor(() => assert.ok(mutations > 0, "told with the attribute set"));
		assert.equal(root().getAttribute("data-color-scheme"), "dark");

		root().removeAttribute("data-color-scheme");
		await waitFor(() => assert.ok(mutations > 0));
		mutations = 0;
		await page.user.click(await page.screen.findByRole("radio", { name: "Ember" }));
		await waitFor(() => assert.equal(root().getAttribute(THEME_ATTRIBUTE), "ember"));
		await waitFor(() => assert.ok(mutations > 0, "told with the attribute absent"));
		assert.equal(root().hasAttribute("data-color-scheme"), false);
	} finally {
		observer.disconnect();
	}
});
