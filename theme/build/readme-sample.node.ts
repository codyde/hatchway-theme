// What the README's pictures show: a small repository in a temporary folder, the projects and sessions of a
// busy Pi, and the script of one conversation. The agent's tools really run in that folder; only its words are written.

import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { callAnswer, callsAnswer, TEST_MODEL_PROVIDER } from "@earendil-works/pi-roam/v1/testing";

const FILES: Readonly<Record<string, string>> = {
	"package.json": `{
	"name": "flight-simulator",
	"type": "module",
	"scripts": { "test": "node --test --test-reporter=spec" }
}
`,
	"README.md": "# Flight simulator\n\nFly over scenes drawn in the browser.\n",
	"src/scenes.ts": `export type Scene = {
	readonly name: string;
	/** Degrees of the sun above the horizon. */
	readonly sun: number;
	readonly visibility: number;
};

export const scenes: readonly Scene[] = [
	{ name: "Alpine morning", sun: 24, visibility: 60 },
	{ name: "Desert noon", sun: 71, visibility: 90 },
];

export const find = (name: string) => scenes.find((scene) => scene.name === name);
`,
	"src/lights.ts": `import type { Scene } from "./scenes.ts";

/** Whether the runway is lit. */
export const runwayLit = (scene: Scene): boolean => scene.visibility < 5;
`,
	"test/scenes.test.ts": `import assert from "node:assert/strict";
import { test } from "node:test";
import { runwayLit } from "../src/lights.ts";
import { find } from "../src/scenes.ts";

test("keeps the runway dark on a clear day", () => {
	assert.equal(runwayLit(find("Desert noon")!), false);
});
`,
};

const SCENE_BEFORE = `	{ name: "Desert noon", sun: 71, visibility: 90 },`;
const SCENE_AFTER = `${SCENE_BEFORE}
	{ name: "Coast at dusk", sun: -3, visibility: 35 },`;
const LIT_BEFORE = "scene.visibility < 5;";
const LIT_AFTER = "scene.sun < 0 || scene.visibility < 5;";
const TEST_BEFORE = `	assert.equal(runwayLit(find("Desert noon")!), false);
});`;
const TEST_AFTER = `${TEST_BEFORE}

test("lights the runway once the sun is down", () => {
	assert.equal(runwayLit(find("Coast at dusk")!), true);
});`;

/** The conversation's messages from the person, each with the last words of its answer. */
export const TURNS = [
	{ ask: "Where do the scenes come from?", answered: "only when visibility is poor." },
	{
		ask: "Add a dusk scene over the coast, and keep the runway lit once the sun is down.",
		answered: "fade in as the sun sets?",
	},
] as const;

/** The agent's side, one answer per request. */
export const SCRIPT: readonly string[] = [
	callsAnswer([
		{ tool: "read", args: { path: "src/scenes.ts" } },
		{ tool: "read", args: { path: "src/lights.ts" } },
	]),
	"From the `scenes` list in `src/scenes.ts`: each one has a name, the sun's angle and the visibility. `src/lights.ts` reads it too, and lights the runway only when visibility is poor.",
	callsAnswer([
		{ tool: "edit", args: { path: "src/scenes.ts", edits: [{ oldText: SCENE_BEFORE, newText: SCENE_AFTER }] } },
		{ tool: "edit", args: { path: "src/lights.ts", edits: [{ oldText: LIT_BEFORE, newText: LIT_AFTER }] } },
		{ tool: "edit", args: { path: "test/scenes.test.ts", edits: [{ oldText: TEST_BEFORE, newText: TEST_AFTER }] } },
	]),
	callAnswer("bash", { command: "npm test" }),
	`**Coast at dusk** is in, with the sun three degrees below the horizon. Both tests pass.

- **The scene** sits after Desert noon in the list.
- **The runway** is lit whenever the sun is down, as well as in poor visibility.

\`\`\`ts
export const runwayLit = (scene: Scene): boolean => scene.sun < 0 || scene.visibility < 5;
\`\`\`

The lights switch on at once. Want them to fade in as the sun sets?`,
];

/** The message being written on the start screen. */
export const DRAFT = "Add a night scene with a full moon over the bay";

/** The models the sessions run on, as Pi names and prices them. */
export const MODELS = [
	{
		id: "claude-opus-5-6",
		name: "Claude Opus 5.6",
		contextWindow: 1_000_000,
		cost: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
	},
	{
		id: "gpt-6.3-astra",
		name: "GPT-6.3 Astra",
		contextWindow: 272_000,
		cost: { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 },
	},
] as const;

export const MAIN_PROJECT = "Flight simulator";
export const MAIN_SESSION = "Add a dusk scene";

/** The sidebar's projects with their sessions, newest first. */
export const PROJECTS: readonly { readonly name: string; readonly sessions: readonly string[] }[] = [
	{ name: MAIN_PROJECT, sessions: [MAIN_SESSION, "Smoother cloud shadows", "Landing gear physics"] },
	{ name: "Hatchway-Roam", sessions: ["Theme as its own plugin", "Fleet in the sidebar", "Start from a workspace"] },
	{ name: "Pi Roam plugins", sessions: ["Sidebar sections", "Ask an aside with /btw", "Inbox under Search"] },
	{ name: "Pi Roam for iOS", sessions: ["Simulator testing", "Push notifications"] },
];

/** Sessions of no project. */
export const LOOSE_SESSIONS: readonly string[] = ["Railway sandbox previews", "Set up Radius"];

/** When each session was last used, as the sidebar says it. */
export const AGES: Readonly<Record<string, string>> = {
	"Railway sandbox previews": "12m",
	"Set up Radius": "3h",
	"Smoother cloud shadows": "25m",
	"Landing gear physics": "2d",
	"Theme as its own plugin": "8m",
	"Fleet in the sidebar": "1h",
	"Start from a workspace": "4h",
	"Sidebar sections": "1d",
	"Ask an aside with /btw": "2d",
	"Inbox under Search": "3d",
	"Simulator testing": "5h",
	"Push notifications": "1d",
};

export const DOCUMENT = {
	name: "Scene notes",
	markdown: `# Scene notes

Every scene is a place, a time of day and how far you can see. The light does most of the work.

- **Alpine morning**: low sun, long shadows, thin haze in the valleys
- **Desert noon**: hard light and heat shimmer over the runway
- **Coast at dusk**: the sun just under the horizon, runway lit

> Next: a night scene with a full moon, bright enough to see the water.

\`\`\`ts
{ name: "Coast at dusk", sun: -3, visibility: 35 }
\`\`\`
`,
} as const;

/**
 * Pi Roam's scripted test model provider in folder `to`, its models named, sized and priced as `MODELS`: nothing is
 * asked of a real model, and the pages show the names people know.
 */
export async function namedModelProvider(to: string): Promise<string> {
	const copy = join(to, "faux-model-provider");
	await cp(TEST_MODEL_PROVIDER, copy, { recursive: true });
	const path = join(copy, "contract.ts");
	const source = await readFile(path, "utf8");
	const models = `export const FAUX_MODELS = ${JSON.stringify(MODELS)}.map((model) => ({
	...model,
	id: model.id as ModelId,
	api: "faux",
	provider: FAUX_PROVIDER,
	baseUrl: "http://localhost:0",
	reasoning: true,
	input: ["text" as const, "image" as const],
	maxTokens: 64_000,
}));
`;
	const patched = source.replace(/export const FAUX_MODELS = [\s\S]*?\n\}\)\);\n/, () => models);
	if (patched === source) throw new Error("readme sample: Pi Roam's test model provider has changed");
	await writeFile(path, patched);
	return copy;
}

/** Makes the sample's repository, committed, in a new temporary folder; `remove` deletes it. */
export async function sampleRepository(): Promise<{
	readonly root: string;
	readonly folder: string;
	remove(): Promise<void>;
}> {
	const root = await realpath(await mkdtemp(join(tmpdir(), "hatchway-theme-")));
	const folder = join(root, "flight-simulator");
	for (const [path, text] of Object.entries(FILES)) {
		await mkdir(dirname(join(folder, path)), { recursive: true });
		await writeFile(join(folder, path), text);
	}
	const git = (...args: string[]) =>
		execFileSync("git", ["-c", "user.name=Sample", "-c", "user.email=sample@example.com", ...args], { cwd: folder });
	git("init", "-q", "-b", "main");
	git("add", "-A");
	git("-c", "commit.gpgsign=false", "commit", "-q", "-m", "Flight simulator");
	git("switch", "-q", "-c", "dusk-scene");
	return { root, folder, remove: () => rm(root, { recursive: true, force: true }) };
}
