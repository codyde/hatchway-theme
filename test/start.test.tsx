// start.test.tsx: the start screen's stylesheet in a real browser page: the scene follows Pi's effective scheme
// (explicit light/dark on `:root`, or the device's when the attribute is absent), the screen's flat colour matches the
// scene's edge, only the chosen scene image is downloaded, and nothing of the look applies without its attributes.
// A component test because computed styles and resource loads need a real browser. The markup is drawn directly with
// the start screen's stable hooks so the plugin's page hold (which sets the person's choices) does not interfere.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import lockupNight from "../brand/lockup-stillwater-night.svg?url";
import lockupPaper from "../brand/lockup-stillwater-paper.svg?url";
import darkStillwater from "../scenes/dark/stillwater.webp?url";
import darkStillwater2880 from "../scenes/dark/stillwater-2880.webp?url";
import frostLight from "../scenes/light/frost.webp?url";
import lightStillwater from "../scenes/light/stillwater.webp?url";
import lightStillwater2880 from "../scenes/light/stillwater-2880.webp?url";
import "../start.css";

type Viewport = { readonly width: number; readonly height: number; readonly phone: boolean };
const DESKTOP: Viewport = { width: 1440, height: 900, phone: false };
const LARGE: Viewport = { width: 1700, height: 1000, phone: false };

function setRoot(attrs: Readonly<Record<string, string | undefined>>): void {
	const root = document.documentElement;
	for (const [name, value] of Object.entries(attrs)) {
		if (value === undefined) root.removeAttribute(name);
		else root.setAttribute(name, value);
	}
}

/**
 * Re-links the served stylesheet this test's page loaded as a data URL, a same-origin stylesheet. Chromium loads the
 * images of the bundle's cross-origin stylesheet too, but records no resource timing entry for them; from a data URL
 * it does, so the test can count the scene images requested.
 */
async function observableStylesheet(): Promise<void> {
	for (const link of document.querySelectorAll<HTMLLinkElement>("link[rel=stylesheet]")) {
		const text = await (await fetch(link.href)).text();
		if (!text.includes("data-hatchway-scene")) continue;
		const copy = document.createElement("link");
		copy.rel = "stylesheet";
		copy.href = `data:text/css,${encodeURIComponent(text)}`;
		await new Promise<void>((resolve) => {
			copy.onload = () => resolve();
			copy.onerror = () => resolve();
			document.head.append(copy);
		});
		return;
	}
	throw new Error("start.css was not among the page's stylesheets");
}

/** Opens a real page for the case, sets `attrs` on `<html>` and appends the start screen's empty element. */
async function startScreen(options: {
	readonly scheme: "light" | "dark";
	readonly attrs: Readonly<Record<string, string | undefined>>;
	readonly viewport?: Viewport;
}): Promise<{ readonly el: HTMLElement; readonly frames: () => Promise<void> }> {
	const page = await componentPage({
		builtIns: ["preferences"],
		colorScheme: options.scheme,
		viewport: options.viewport ?? DESKTOP,
	});
	setRoot(options.attrs);
	await observableStylesheet();
	const el = document.createElement("div");
	el.setAttribute("data-coding-start", "");
	el.style.inlineSize = "100vw";
	el.style.blockSize = "100vh";
	document.body.prepend(el);
	const frames = async () => {
		await page.loaded();
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
	};
	return { el, frames };
}

/** The scene images the page has requested so far. */
function sceneRequests(): string[] {
	return performance
		.getEntriesByType("resource")
		.map((entry) => entry.name)
		.filter((url) => /\.webp(\?|$)/.test(url));
}

/** Waits until the page requested the scene images, then answers them. */
async function requested(frames: () => Promise<void>): Promise<string[]> {
	await waitFor(() => assert.ok(sceneRequests().length > 0, "a scene image is requested"));
	await frames();
	return sceneRequests();
}

/** Whether `url` answers a decodable image, so the stylesheet's URL resolves to a real file. */
async function decodes(url: string): Promise<number> {
	const match = /url\("([^"]+)"\)/.exec(url);
	assert.ok(match !== null, `an image URL in ${url}`);
	const image = new Image();
	image.src = match[1]!;
	await image.decode();
	return image.naturalWidth;
}

it("draws the dark scene with an explicit dark scheme on a light device", async () => {
	const { el, frames } = await startScreen({
		scheme: "light",
		attrs: {
			"data-hatchway-theme": "stillwater",
			"data-hatchway-scene": "stillwater",
			"data-color-scheme": "dark",
		},
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(darkStillwater), `dark scene in ${style.backgroundImage}`);
	assert.ok(!style.backgroundImage.includes(lightStillwater), "not the light scene");
	assert.ok(!style.backgroundImage.includes(darkStillwater2880), "not the large file on a 1440 screen at 1x");
	assert.ok(style.backgroundPosition.endsWith("50% 100%"), `anchored bottom: ${style.backgroundPosition}`);
	assert.ok(style.backgroundSize.includes("cover"), `cover: ${style.backgroundSize}`);
	assert.equal(style.backgroundColor, "rgb(0, 0, 0)", "the flat colour of the dark image's top edge");
	assert.deepEqual(await requested(frames), [darkStillwater], "only the chosen scene image is downloaded");
	assert.equal(await decodes(style.backgroundImage), 1920, "the dark scene file decodes");
});

it("draws the light scene with an explicit light scheme on a dark device", async () => {
	const { el, frames } = await startScreen({
		scheme: "dark",
		attrs: {
			"data-hatchway-theme": "stillwater",
			"data-hatchway-scene": "stillwater",
			"data-color-scheme": "light",
		},
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(lightStillwater), `light scene in ${style.backgroundImage}`);
	assert.ok(!style.backgroundImage.includes(darkStillwater), "not the dark scene");
	assert.equal(style.backgroundColor, "rgb(253, 251, 247)", "the light image's top edge");
	assert.deepEqual(await requested(frames), [lightStillwater], "only the chosen scene image is downloaded");
});

it("draws the scene named by the scene attribute, in its own flat colour", async () => {
	const { el, frames } = await startScreen({
		scheme: "dark",
		attrs: {
			"data-hatchway-theme": "stillwater",
			"data-hatchway-scene": "frost",
			"data-color-scheme": "light",
		},
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(frostLight), `frost scene in ${style.backgroundImage}`);
	assert.ok(!style.backgroundImage.includes(lightStillwater), "not the theme's own scene");
	assert.equal(style.backgroundColor, "rgb(254, 254, 254)", "frost's light top edge");
	assert.deepEqual(await requested(frames), [frostLight], "only the frost scene image is downloaded");
});

it("follows the system dark scheme when no scheme attribute is set", async () => {
	const { el, frames } = await startScreen({
		scheme: "dark",
		attrs: { "data-hatchway-theme": "stillwater", "data-hatchway-scene": "stillwater" },
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(darkStillwater), `system dark: ${style.backgroundImage}`);
	assert.equal(style.backgroundColor, "rgb(0, 0, 0)", "the dark image's top edge");
	assert.deepEqual(await requested(frames), [darkStillwater], "only the dark scene image is downloaded");
});

it("follows the system light scheme when no scheme attribute is set", async () => {
	const { el, frames } = await startScreen({
		scheme: "light",
		attrs: { "data-hatchway-theme": "stillwater", "data-hatchway-scene": "stillwater" },
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(lightStillwater), `system light: ${style.backgroundImage}`);
	assert.equal(style.backgroundColor, "rgb(253, 251, 247)", "the light image's top edge");
	assert.deepEqual(await requested(frames), [lightStillwater], "only the light scene image is downloaded");
});

it("uses the 2880px scene on a large screen", async () => {
	const { el, frames } = await startScreen({
		scheme: "light",
		viewport: LARGE,
		attrs: {
			"data-hatchway-theme": "stillwater",
			"data-hatchway-scene": "stillwater",
			"data-color-scheme": "light",
		},
	});
	const style = getComputedStyle(el);
	assert.ok(style.backgroundImage.includes(lightStillwater2880), `large screen: ${style.backgroundImage}`);
	assert.ok(!style.backgroundImage.includes(lightStillwater), "not the 1x file");
	assert.deepEqual(await requested(frames), [lightStillwater2880], "only the large scene image is downloaded");
});

it("draws no background and asks for no scene without the look's attributes", async () => {
	const { el, frames } = await startScreen({ scheme: "dark", attrs: {} });
	await frames();
	const style = getComputedStyle(el);
	assert.equal(style.backgroundImage, "none", "no background from the plugin");
	assert.equal(style.backgroundColor, "rgba(0, 0, 0, 0)", "no background colour from the plugin");
	assert.equal(getComputedStyle(el, "::before").content, "none", "no lockup without a theme");
	assert.deepEqual(sceneRequests(), [], "no scene image is requested");
});

it("keeps the lockup whenever a theme is set, even with no scene", async () => {
	const { el, frames } = await startScreen({
		scheme: "dark",
		attrs: { "data-hatchway-theme": "stillwater", "data-color-scheme": "dark" },
	});
	await frames();
	assert.equal(getComputedStyle(el).backgroundImage, "none", "no scene without a scene attribute");
	const lockup = getComputedStyle(el, "::before");
	assert.equal(lockup.content, '""', "the lockup's pseudo-element exists");
	assert.ok(lockup.backgroundImage.includes(lockupNight), `the dark lockup: ${lockup.backgroundImage}`);
	assert.equal(lockup.height, "22px", "22px high");
	assert.equal(lockup.position, "absolute", "placed at the screen's top left");
});

it("uses the paper lockup under a light scheme", async () => {
	const { el, frames } = await startScreen({
		scheme: "dark",
		attrs: { "data-hatchway-theme": "stillwater", "data-color-scheme": "light" },
	});
	await frames();
	const lockup = getComputedStyle(el, "::before");
	assert.ok(lockup.backgroundImage.includes(lockupPaper), `the light lockup: ${lockup.backgroundImage}`);
});

it("gives the composer field the opaque canvas face and a clear border", async () => {
	const { el } = await startScreen({
		scheme: "light",
		attrs: { "data-hatchway-theme": "stillwater", "data-hatchway-scene": "stillwater" },
	});
	const composer = document.createElement("div");
	composer.setAttribute("data-composer-field", "");
	composer.style.borderWidth = "1px";
	composer.style.borderStyle = "solid";
	el.append(composer);
	const face = document.createElement("div");
	face.style.backgroundColor = "var(--semantic-color-background-canvas)";
	const edge = document.createElement("div");
	edge.style.border = "1px solid var(--semantic-color-border-primary)";
	document.body.append(face, edge);
	const style = getComputedStyle(composer);
	const faceColor = getComputedStyle(face).backgroundColor;
	assert.equal(style.backgroundColor, faceColor, "the face colour is the canvas token");
	assert.match(faceColor, /^rgb\(/, `the canvas colour is opaque: ${faceColor}`);
	assert.equal(style.backgroundImage, "none", "no translucent fill");
	assert.equal(
		style.borderTopColor,
		getComputedStyle(edge).borderTopColor,
		"a clear border from the primary border token",
	);
	assert.equal(style.borderTopWidth, "1px", "a drawn border");
});

it("uses the code typeface for the heading only with the type attribute", async () => {
	const { el } = await startScreen({ scheme: "light", attrs: {} });
	const heading = document.createElement("h2");
	heading.textContent = "What do you want to do?";
	el.append(heading);
	const before = getComputedStyle(heading).fontFamily;
	setRoot({ "data-hatchway-type": "hatchway" });
	const style = getComputedStyle(heading);
	const normalize = (family: string) =>
		family
			.split(",")
			.map((name) => name.trim().replace(/^["']|["']$/g, ""))
			.join(",");
	const code = getComputedStyle(document.documentElement).getPropertyValue("--semantic-font-family-code");
	assert.match(normalize(code), /Hatchway Mono/, "the token names Hatchway's code typeface");
	assert.equal(normalize(style.fontFamily), normalize(code), "the heading uses the code typeface");
	assert.equal(style.fontWeight, "700", "bold");
	assert.ok(Number.parseFloat(style.letterSpacing) < 0, `tight tracking: ${style.letterSpacing}`);
	assert.notEqual(normalize(before), normalize(code), "Pi Roam's own heading typeface without the attribute");
});
