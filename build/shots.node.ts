// Node side of look/test/shots.test.tsx (a `.node.ts` file, so the component test's page calls these functions here).
// It opens real Pi Roam pages with the look plugin in a real browser and saves PNG screenshots of the start screen, a
// document page and the Hatchway settings section, for the themes and schemes named in the environment, at 1440x900
// and a phone's 390x844. It also checks the layout numerically: the lockup clear of Pi's controls, the composer inside
// the viewport.

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { openPage, owner, targetPath, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { DEFAULTS, PALETTE_IDS, type PaletteId } from "../palettes.ts";

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type Scheme = "light" | "dark";
type Viewport = { readonly width: number; readonly height: number; readonly phone: boolean };
type Rect = { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number };

const VIEWPORTS: readonly (Viewport & { readonly name: string })[] = [
	{ name: "desktop", width: 1440, height: 900, phone: false },
	{ name: "phone", width: 390, height: 844, phone: true },
];

const DOCUMENT_MARKDOWN = `# Field notes

A document page with text, buttons, a field and code. Every surface comes from Pi Roam's own semantic tokens, so headings, prose, buttons and fields follow the palette.

- A list item, with a little more text
- Another item to check spacing

> A short quote to check borders and quiet text.

\`\`\`ts
export function greet(name: string): string {
	const message = \`Hello, \${name}\`;
	return message.trim();
}
\`\`\`
`;

export type ShotResult = {
	readonly folder: string;
	readonly shots: readonly string[];
	readonly notes: readonly string[];
};

type Geometry = {
	readonly viewport: { readonly width: number; readonly height: number };
	readonly start: Rect;
	readonly lockup: (Rect & { readonly height: number; readonly width: number; readonly background: string }) | null;
	readonly composer: Rect | null;
	readonly field: Rect | null;
	readonly heading: Rect | null;
	readonly places: Rect | null;
	readonly controls: readonly (Rect & { readonly what: string })[];
	readonly scene: string;
	readonly sceneColor: string;
	readonly fieldColor: string | null;
};

/** Reads the folder and lists from the environment: `HATCHWAY_SHOTS`, `HATCHWAY_SHOTS_THEMES`, `HATCHWAY_SHOTS_SCHEMES`. */
function settings(): { folder: string; themes: readonly PaletteId[]; schemes: readonly Scheme[] } | null {
	const folder = process.env.HATCHWAY_SHOTS?.trim();
	if (folder === undefined || folder === "") {
		console.log("shots: HATCHWAY_SHOTS is not set; skipping the screenshots");
		return null;
	}
	const themesRaw = (process.env.HATCHWAY_SHOTS_THEMES ?? DEFAULTS.theme)
		.split(",")
		.map((id) => id.trim())
		.filter((id) => id !== "");
	const themes: PaletteId[] = [];
	for (const id of themesRaw) {
		const palette = PALETTE_IDS.find((each) => each === id);
		if (palette === undefined) throw new Error(`HATCHWAY_SHOTS_THEMES: unknown theme "${id}"`);
		if (!themes.includes(palette)) themes.push(palette);
	}
	const schemesRaw = (process.env.HATCHWAY_SHOTS_SCHEMES ?? "dark,light")
		.split(",")
		.map((each) => each.trim())
		.filter((each) => each !== "");
	const schemes: Scheme[] = [];
	for (const value of schemesRaw) {
		if (value !== "light" && value !== "dark") throw new Error(`HATCHWAY_SHOTS_SCHEMES: unknown scheme "${value}"`);
		if (!schemes.includes(value)) schemes.push(value);
	}
	return { folder: resolve(folder), themes, schemes };
}

const overlap = (a: Rect, b: Rect): boolean =>
	a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;

const inside = (inner: Rect, outer: Rect): boolean =>
	inner.left >= outer.left - 0.5 &&
	inner.right <= outer.right + 0.5 &&
	inner.top >= outer.top - 0.5 &&
	inner.bottom <= outer.bottom + 0.5;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Sets the look's attributes on `<html>` directly, as the task allows for pictures. */
async function applyLook(page: Awaited<ReturnType<typeof openPage>>, theme: PaletteId, scheme: Scheme): Promise<void> {
	const source = JSON.stringify({ theme, scheme });
	await page.browser.evaluate(`(() => {
		const look = ${source};
		const root = document.documentElement;
		root.setAttribute("data-hatchway-theme", look.theme);
		root.setAttribute("data-hatchway-scene", look.theme);
		root.setAttribute("data-hatchway-type", "hatchway");
		root.setAttribute("data-color-scheme", look.scheme);
		return true;
	})()`);
}

/** Waits for fonts, images and the scene image the start screen uses, and for two painted frames. */
async function settle(page: Awaited<ReturnType<typeof openPage>>): Promise<void> {
	await page.browser.evaluate(`(async () => {
		await document.fonts.ready;
		await Promise.all([...document.images].map((img) => img.complete
			? null
			: new Promise((done) => { img.onload = img.onerror = () => done(true); })));
		const start = document.querySelector("[data-coding-start]");
		if (start) {
			const bg = getComputedStyle(start).backgroundImage;
			const urls = bg.split('url("').slice(1).map((part) => part.split('"')[0]);
			await Promise.all(urls.map((src) => new Promise((done) => {
				const img = new Image();
				img.onload = img.onerror = () => done(true);
				img.src = src;
			})));
		}
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))));
		return true;
	})()`);
}

/** Waits until `expression` is true or `ms` passes; `false` if it never was. */
async function waitAtMost(
	page: Awaited<ReturnType<typeof openPage>>,
	expression: string,
	ms: number,
): Promise<boolean> {
	const end = Date.now() + ms;
	while (Date.now() < end) {
		if (await page.browser.evaluate<boolean>(`Boolean(${expression})`)) return true;
		await sleep(150);
	}
	return false;
}

/** The start screen's measurements, read in the page. */
function measure(page: Awaited<ReturnType<typeof openPage>>): Promise<Geometry | null> {
	return page.browser.evaluate<Geometry | null>(`(() => {
		const rect = (r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height });
		const start = document.querySelector("[data-coding-start]");
		if (start === null) return null;
		const startRect = start.getBoundingClientRect();
		const before = getComputedStyle(start, "::before");
		const number = (value) => Number.parseFloat(value) || 0;
		const lockup = before.content === "none" || before.content === "normal" || before.content === ""
			? null
			: {
				left: startRect.left + number(before.left),
				top: startRect.top + number(before.top),
				right: startRect.left + number(before.left) + number(before.width),
				bottom: startRect.top + number(before.top) + number(before.height),
				width: number(before.width),
				height: number(before.height),
				background: before.backgroundImage,
			};
		const composer = document.querySelector("[data-coding-start-composer]");
		const field = document.querySelector("[data-composer-field]");
		const heading = document.querySelector("[data-coding-start] h2");
		const places = document.querySelector("[data-coding-start-places]");
		const controls = [...document.querySelectorAll("header, header button, header a, [data-phone-menu], [data-coding-rail-open], [data-title-bar]")].map((el) => ({
			what: el.tagName.toLowerCase() + (el.hasAttribute("data-phone-menu") ? "[data-phone-menu]" : el.hasAttribute("data-coding-rail-open") ? "[data-coding-rail-open]" : el.hasAttribute("data-title-bar") ? "[data-title-bar]" : ""),
			...rect(el.getBoundingClientRect()),
		}));
		return {
			viewport: { width: innerWidth, height: innerHeight },
			start: rect(startRect),
			lockup,
			composer: composer === null ? null : rect(composer.getBoundingClientRect()),
			field: field === null ? null : rect(field.getBoundingClientRect()),
			heading: heading === null ? null : rect(heading.getBoundingClientRect()),
			places: places === null ? null : rect(places.getBoundingClientRect()),
			controls,
			scene: getComputedStyle(start).backgroundImage,
			sceneColor: getComputedStyle(start).backgroundColor,
			fieldColor: field === null ? null : getComputedStyle(field).backgroundColor,
		};
	})()`);
}

/** Opens the comment form on a document by selecting some rendered text and pressing Comment. */
async function openCommentForm(page: Awaited<ReturnType<typeof openPage>>): Promise<boolean> {
	const selected = await page.browser.evaluate<boolean>(`(() => {
		const body = document.querySelector("[data-markdown-documents-text]");
		if (body === null) return false;
		const paragraph = body.querySelector("p") ?? body;
		const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
		let node = walker.nextNode();
		while (node !== null && (node.textContent ?? "").trim().length < 8) node = walker.nextNode();
		if (node === null) return false;
		const range = document.createRange();
		range.setStart(node, 0);
		range.setEnd(node, Math.min(14, (node.textContent ?? "").length));
		const selection = getSelection();
		if (selection === null) return false;
		selection.removeAllRanges();
		selection.addRange(range);
		document.dispatchEvent(new Event("selectionchange"));
		return true;
	})()`);
	if (!selected) return false;
	try {
		await page.browser.wait(`document.querySelector("[data-markdown-documents-comment]") !== null`);
		await page.browser.click("[data-markdown-documents-comment]");
		await page.browser.wait(`document.querySelector("[data-markdown-documents-comment-text]") !== null`);
		await page.browser.type("[data-markdown-documents-comment-text]", "Clear and calm.");
		return true;
	} catch {
		return false;
	}
}

export async function captureShots(): Promise<ShotResult | null> {
	const config = settings();
	if (config === null) return null;
	const out = config.folder;
	await mkdir(out, { recursive: true });
	const shots: string[] = [];
	const notes: string[] = [];
	const failures: string[] = [];
	const records: unknown[] = [];
	const shoot = async (page: Awaited<ReturnType<typeof openPage>>, name: string) => {
		const path = join(out, `${name}.png`);
		await page.browser.screenshot(path);
		shots.push(path);
	};
	for (const viewport of VIEWPORTS) {
		for (const scheme of config.schemes) {
			const page = await openPage(
				{
					plugins: [PLUGIN_ROOT],
					as: owner,
					viewport: { width: viewport.width, height: viewport.height, phone: viewport.phone },
					colorScheme: scheme,
				},
				BACKGROUND_CONTEXT,
			);
			try {
				// The start screen: the coding app at home with no focus draws it.
				await page.open("/?app=pi.coding.app");
				await page.browser.wait(
					`document.querySelector("[data-coding-start]") !== null && document.querySelector("[data-coding-start-composer]") !== null`,
				);
				for (const theme of config.themes) {
					await applyLook(page, theme, scheme);
					await settle(page);
					const geometry = await measure(page);
					if (geometry === null) {
						failures.push(`start ${theme} ${scheme} ${viewport.name}: no start screen`);
						continue;
					}
					const label = `start ${theme} ${scheme} ${viewport.name}`;
					records.push({ page: "start", theme, scheme, size: viewport.name, ...geometry });
					if (viewport.phone) {
						if (geometry.lockup !== null) failures.push(`${label}: a lockup, where a phone has no room for it`);
					} else if (geometry.lockup === null) {
						failures.push(`${label}: no lockup`);
					} else {
						const lockup = geometry.lockup;
						if (lockup.height < 21.5 || lockup.height > 22.5)
							failures.push(`${label}: lockup ${lockup.height}px high, not 22px`);
						if (!lockup.background.includes("lockup-"))
							failures.push(`${label}: lockup has no image: ${lockup.background}`);
						for (const control of geometry.controls) {
							if (overlap(lockup, control))
								failures.push(
									`${label}: lockup overlaps ${control.what} (${JSON.stringify(lockup)} vs ${JSON.stringify(control)})`,
								);
						}
						if (
							!inside(lockup, {
								left: 0,
								top: 0,
								right: geometry.viewport.width,
								bottom: geometry.viewport.height,
							})
						)
							failures.push(`${label}: lockup outside the viewport: ${JSON.stringify(lockup)}`);
					}
					if (!geometry.scene.includes("url(")) failures.push(`${label}: no scene background`);
					if (geometry.composer === null) failures.push(`${label}: no composer`);
					else if (
						!inside(geometry.composer, {
							left: 0,
							top: 0,
							right: geometry.viewport.width,
							bottom: geometry.viewport.height,
						})
					)
						failures.push(`${label}: composer outside the viewport: ${JSON.stringify(geometry.composer)}`);
					if (geometry.field === null) failures.push(`${label}: no composer field`);
					else if (
						!inside(geometry.field, {
							left: 0,
							top: 0,
							right: geometry.viewport.width,
							bottom: geometry.viewport.height,
						})
					)
						failures.push(`${label}: composer field outside the viewport: ${JSON.stringify(geometry.field)}`);
					for (const [what, rect] of [
						["heading", geometry.heading],
						["Work in… sentence", geometry.places],
					] as const) {
						if (rect === null) failures.push(`${label}: no ${what}`);
						else if (
							!inside(rect, {
								left: 0,
								top: 0,
								right: geometry.viewport.width,
								bottom: geometry.viewport.height,
							})
						)
							failures.push(`${label}: ${what} outside the viewport: ${JSON.stringify(rect)}`);
					}
					await shoot(page, `start-${theme}-${scheme}-${viewport.width}x${viewport.height}`);
				}

				// A document page: text, buttons, fields and code.
				const store = await thingsStore(page.server.host, BACKGROUND_CONTEXT);
				const documentId = await store.make(
					{
						kind: DocumentKind.name,
						workspace: store.pi,
						name: "Field notes",
						input: { markdown: DOCUMENT_MARKDOWN },
						by: { kind: "person", person: page.as.person },
					},
					BACKGROUND_CONTEXT,
				);
				await page.open(targetPath([store.pi], { kind: "thing", workspace: store.pi, thing: documentId }));
				await page.browser.wait(`document.querySelector("[data-markdown-documents-text]") !== null`);
				const comment = await openCommentForm(page);
				if (!comment) notes.push(`${viewport.name}/${scheme}: the document comment form did not open`);
				for (const theme of config.themes) {
					await applyLook(page, theme, scheme);
					await settle(page);
					const layout = await measure(page);
					if (layout !== null)
						records.push({
							page: "document",
							theme,
							scheme,
							viewport: viewport.name,
							viewportSize: layout.viewport,
						});
					await shoot(page, `document-${theme}-${scheme}-${viewport.width}x${viewport.height}`);
				}

				// The Hatchway settings section; tolerated absent.
				await page.open("/?modal=pi.chrome.me/hatchway");
				const present = await waitAtMost(page, `document.querySelector("[data-hatchway-settings]") !== null`, 8000);
				if (!present) {
					notes.push(
						`${viewport.name}/${scheme}: the Hatchway settings section is not present; skipped its screenshots`,
					);
				} else {
					for (const theme of config.themes) {
						await applyLook(page, theme, scheme);
						await settle(page);
						await shoot(page, `settings-${theme}-${scheme}-${viewport.width}x${viewport.height}`);
					}
				}
			} finally {
				await page.close(BACKGROUND_CONTEXT);
			}
		}
	}
	await writeFile(join(out, "layout.json"), `${JSON.stringify({ shots, notes, failures, records }, null, "\t")}\n`);
	if (failures.length > 0) throw new Error(`shots: layout checks failed:\n${failures.join("\n")}`);
	return { folder: out, shots, notes };
}
