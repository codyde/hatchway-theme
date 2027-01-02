// The sign of a working agent in a real Pi Roam page: Hatchway's arch, diamond and door in place of Pi's dots, one after
// the other, still with reduced motion. HATCHWAY_WORKING_SHOTS names a folder for a picture every 150 ms.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, until } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SIGN = "[data-transcript-working] > span";

for (const scheme of ["dark", "light"] as const)
	it(`shows an agent at work with the mark's parts, ${scheme}`, async () => {
		const folder = await mkdtemp(join(tmpdir(), "hatchway-working-"));
		const page = await openPage(
			{
				plugins: [ROOT, TEST_MODEL_PROVIDER],
				as: owner,
				viewport: { width: 900, height: 600, phone: false },
				colorScheme: scheme,
			},
			context,
		);
		try {
			const { browser } = page;
			const store = await thingsStore(page.server.host, context);
			const provider = await testModelProvider(
				page.server,
				{ workspace: store.pi, by: page.as, script: [callAnswer("bash", { command: "sleep 20" }), "Done."] },
				context,
			);
			const location = await page.server.host.root(async (ctx) => {
				const one = await ctx.get(OneThing, { kind: ThisDevice.name });
				const machine = await until(one.thing, (thing) => thing !== "", ctx);
				return {
					kind: "folder",
					location: { machine: machine as MachineId, folder: folder as FolderPath },
				} as const;
			}, context);
			const session = await store.makeWorkspace(
				{
					kind: SessionWorkspace.name,
					workspace: store.pi,
					name: "Work",
					input: { model: { provider, model: "faux-1" as ModelId, thinking: "off" }, location },
					by: { kind: "person", person: page.as.person },
				},
				context,
			);
			// A conversation loads in a moment: the page keeps a copy of its loading rows, where they stood, to look at.
			await browser.call("Page.addScriptToEvaluateOnNewDocument", {
				source: `new MutationObserver(() => {
					const rows = document.querySelector("[data-transcript-loading]");
					if (rows === null || window.keptRows !== undefined) return;
					const { left, top, width, height } = rows.getBoundingClientRect();
					window.keptRows = rows.cloneNode(true);
					window.keptRows.id = "kept-rows";
					Object.assign(window.keptRows.style, { position: "fixed", left: left + "px", top: top + "px", width: width + "px", height: height + "px", boxSizing: "border-box" });
				}).observe(document, { childList: true, subtree: true });`,
			});
			await page.open(targetPath([store.pi, session], { kind: "workspace", workspace: session }));
			await browser.wait(`document.querySelector("[data-message]") !== null`);
			const out = process.env.HATCHWAY_WORKING_SHOTS;
			if (out !== undefined) await mkdir(out, { recursive: true });

			assert.equal(
				await browser.evaluate("window.keptRows !== undefined"),
				true,
				"the conversation loaded in sight",
			);
			const loading = await browser.evaluate<{ image: string; bars: string }>(`(() => {
				document.body.append(window.keptRows);
				return {
					image: getComputedStyle(window.keptRows, "::after").backgroundImage,
					bars: getComputedStyle(window.keptRows.firstElementChild).visibility,
				};
			})()`);
			assert.match(loading.image, new RegExp(`working-${scheme}`));
			assert.equal(loading.bars, "hidden", "no grey bars");
			if (out !== undefined) {
				await new Promise((done) => setTimeout(done, 400));
				await browser.screenshot(join(out, `loading-${scheme}.png`));
			}
			// Pi's other two signs, with the markup Pi gives them.
			const others = await browser.evaluate<readonly string[]>(`(() => {
				window.keptRows.innerHTML =
					'<span data-session-mark="working"><span><span></span></span></span><div data-provider="x" data-state="waiting"><output><span aria-hidden="true"></span></output></div>';
				const images = ["[data-session-mark] > span", "output > span"].map(
					(each) => getComputedStyle(window.keptRows.querySelector(each)).backgroundImage,
				);
				window.keptRows.remove();
				return images;
			})()`);
			for (const image of others) assert.match(image, new RegExp(`working-${scheme}`));

			await browser.type("[data-message]", "Wait a little");
			await browser.enter();
			await browser.wait(`document.querySelector("${SIGN}") !== null`);

			const drawn = () =>
				browser.evaluate<{ image: string; animation: string }>(
					`(({ backgroundImage, animationName }) => ({ image: backgroundImage, animation: animationName }))(getComputedStyle(document.querySelector("${SIGN}")))`,
				);
			const moving = await drawn();
			assert.match(moving.image, new RegExp(`working-${scheme}`));
			assert.equal(moving.animation, "hatchway-sign", "the strip's steps, not Pi's");
			const seen = new Set<string>();
			for (let at = 0; at < 6; at++) {
				seen.add(
					await browser.evaluate<string>(
						`getComputedStyle(document.querySelector("${SIGN}")).backgroundPositionX`,
					),
				);
				await new Promise((done) => setTimeout(done, 130));
			}
			assert.ok(seen.size > 3, `the sign moves: ${[...seen].join(", ")}`);

			if (out !== undefined) {
				for (let at = 0; at < 14; at++) {
					await browser.screenshot(join(out, `${scheme}-${String(at).padStart(2, "0")}.png`));
					await new Promise((done) => setTimeout(done, 150));
				}
			}

			await browser.call("Emulation.setEmulatedMedia", {
				features: [
					{ name: "prefers-reduced-motion", value: "reduce" },
					{ name: "prefers-color-scheme", value: scheme },
				],
			});
			assert.match((await drawn()).image, new RegExp(`mark-${scheme}`), "reduced motion: the still mark");
		} finally {
			await page.close(context);
			await rm(folder, { recursive: true, force: true });
		}
	});
