// Node side of test/readme-shots.test.tsx: the README's pictures. Real Pi Roam pages with this plugin, on a server
// filled with sample work (`readme-sample.node.ts`), in every theme, light and dark, on a desktop and a phone.

import { mkdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type FolderPath, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import type { ModelId } from "@earendil-works/pi-roam/v1/providers";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { openPage, owner, targetPath, testModelProvider, thingsStore } from "@earendil-works/pi-roam/v1/testing";
import { PALETTE_IDS, type PaletteId } from "../palettes.ts";
import {
	AGES,
	DOCUMENT,
	DRAFT,
	LOOSE_SESSIONS,
	MAIN_PROJECT,
	MAIN_SESSION,
	MODELS,
	namedModelProvider,
	PROJECTS,
	SCRIPT,
	sampleRepository,
	TURNS,
} from "./readme-sample.node.ts";
import { applyLook, settle } from "./shots.node.ts";

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FIELD = "[data-message]";

const VIEWPORTS = [
	{ name: "desktop", width: 1440, height: 900, phone: false },
	{ name: "phone", width: 390, height: 844, phone: true },
] as const;

type Page = Awaited<ReturnType<typeof openPage>>;

/** Fills the page's server with the sample's projects, sessions and document; where the main ones are. */
async function fill(page: Page, folder: string) {
	const store = await thingsStore(page.server.host, context);
	const by = { kind: "person", person: page.as.person } as const;
	const provider = await testModelProvider(
		page.server,
		{ workspace: store.pi, by: page.as, script: SCRIPT, name: "Anthropic" },
		context,
	);
	const location = await page.server.host.root(async (ctx) => {
		const one = await ctx.get(OneThing, { kind: ThisDevice.name });
		const machine = await until(one.thing, (thing) => thing !== "", ctx);
		return { kind: "folder", location: { machine: machine as MachineId, folder: folder as FolderPath } } as const;
	}, context);
	const model = { provider, model: MODELS[0].id as ModelId, thinking: "high" as const };
	const session = (workspace: WorkspaceId, name: string) =>
		store.makeWorkspace({ kind: SessionWorkspace.name, workspace, name, input: { model, location }, by }, context);
	for (const name of [...LOOSE_SESSIONS].reverse()) await session(store.pi, name);
	let main: { project: WorkspaceId; session: WorkspaceId } | undefined;
	for (const { name, sessions } of [...PROJECTS].reverse()) {
		const project = await store.makeWorkspace(
			{ kind: Project.name, workspace: store.pi, name, input: { folder }, by },
			context,
		);
		for (const each of [...sessions].reverse()) {
			const made = await session(project, each);
			if (name === MAIN_PROJECT && each === MAIN_SESSION) main = { project, session: made };
		}
	}
	if (main === undefined) throw new Error("readme shots: the sample has no main session");
	const document = await store.make(
		{
			kind: DocumentKind.name,
			workspace: main.project,
			name: DOCUMENT.name,
			input: { markdown: DOCUMENT.markdown },
			by,
		},
		context,
	);
	return { pi: store.pi, ...main, document };
}

/** Opens every project in the sidebar, so its sessions show. */
async function openProjects(page: Page): Promise<void> {
	await page.browser.evaluate(
		`document.querySelectorAll('[data-coding-fold][aria-expanded="false"], [data-coding-fold][aria-label^="Show"]').forEach((each) => each.click())`,
	);
	await new Promise((done) => setTimeout(done, 400));
}

/** Opens the session's changes beside the chat, from the tabs' menu. */
async function openChanges(page: Page): Promise<void> {
	const { browser } = page;
	const item = `[...document.querySelectorAll('[role="menuitem"]')].find((each) => each.innerText.startsWith("Changes"))`;
	await browser.click("[data-coding-add]");
	await browser.wait(`${item} !== undefined`);
	await browser.evaluate(`${item}.click()`);
	await browser.wait(`document.querySelector("[data-vcs-line]") !== null`);
}

/** Sessions of different ages: the sample's were all made a moment ago. */
async function spreadTimes(page: Page): Promise<void> {
	await page.browser.evaluate(`(() => {
		const ages = ${JSON.stringify(AGES)};
		const nav = document.querySelector("[data-coding-rail]");
		if (nav === null) return;
		const walker = document.createTreeWalker(nav, NodeFilter.SHOW_TEXT);
		for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
			const age = node.data === "now" ? Object.entries(ages).find(([name]) => node.parentElement.closest("li, a, [data-coding-rail] > *, div:has(a)")?.textContent?.includes(name))?.[1] : undefined;
			if (age !== undefined) node.data = age;
		}
	})()`);
}

/** Takes the README's pictures into `HATCHWAY_README_SHOTS`; their paths, or `null` without it. */
export async function captureReadmeShots(): Promise<readonly string[] | null> {
	const out = process.env.HATCHWAY_README_SHOTS?.trim();
	if (out === undefined || out === "") return null;
	const wanted = process.env.HATCHWAY_SHOTS_THEMES?.split(",");
	const themes = PALETTE_IDS.filter((id) => wanted === undefined || wanted.includes(id));
	await mkdir(out, { recursive: true });
	const shots: string[] = [];
	for (const { name: size, ...viewport } of VIEWPORTS) {
		for (const scheme of ["dark", "light"] as const) {
			const sample = await sampleRepository();
			const page = await openPage(
				{
					plugins: [PLUGIN_ROOT],
					shipped: [await namedModelProvider(sample.root)],
					as: owner,
					viewport,
					colorScheme: scheme,
				},
				context,
			);
			const { browser } = page;
			const shoot = async (what: string) => {
				for (const theme of themes) {
					await applyLook(page, theme as PaletteId, scheme);
					await settle(page);
					await spreadTimes(page);
					const path = resolve(out, `${what}-${theme}-${scheme}-${size}.png`);
					await browser.screenshot(path);
					shots.push(path);
				}
			};
			try {
				const at = await fill(page, sample.folder);
				const session = targetPath([at.pi, at.project, at.session], { kind: "workspace", workspace: at.session });
				await page.open(session);
				await browser.wait(`document.querySelector("${FIELD}") !== null`);
				for (const { ask, answered } of TURNS) {
					await browser.type(FIELD, ask);
					// A phone's Enter starts a new line.
					if (viewport.phone) await browser.click("[data-composer-send]");
					else await browser.enter();
					await browser.wait(`document.body.innerText.includes(${JSON.stringify(answered)})`);
				}
				// The answer's last words fade in.
				await new Promise((done) => setTimeout(done, 1500));
				if (await browser.evaluate<boolean>(`/\\d failed/.test(document.body.innerText)`))
					throw new Error("readme shots: a tool call failed");
				if (!viewport.phone) await openProjects(page);
				await shoot("session");
				if (!viewport.phone) {
					await openChanges(page);
					await shoot("changes");
				}

				await page.open(
					targetPath([at.pi, at.project], { kind: "thing", workspace: at.project, thing: at.document }),
				);
				await browser.wait(`document.querySelector("[data-markdown-documents-text]") !== null`);
				await shoot("document");

				await page.open("/?app=pi.coding.app");
				await browser.wait(`document.querySelector("[data-coding-start-composer]") !== null`);
				if (!viewport.phone) {
					await browser.wait(`document.querySelector("[data-coding-fold]") !== null`);
					await openProjects(page);
				}
				await browser.type(FIELD, DRAFT);
				await shoot("start");

				await page.open(`${session}?modal=pi.chrome.me/hatchway`);
				await browser.wait(`document.querySelector("[data-hatchway-settings]") !== null`);
				await browser.wait(`document.body.textContent.includes(${JSON.stringify(TURNS[1].answered)})`);
				if (!viewport.phone) await browser.wait(`document.querySelector("[data-vcs-line]") !== null`);
				await shoot("settings");
			} catch (error) {
				await browser.screenshot(join(out, `failed-${scheme}-${size}.png`));
				throw error;
			} finally {
				await page.close(context);
				await sample.remove();
			}
		}
	}
	return shots;
}
