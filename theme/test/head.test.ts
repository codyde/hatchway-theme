// The look's head script against a fake document and localStorage: with nothing stored it draws the defaults, with
// stored choices it draws those (theme "original" clearing every attribute, scene "match" resolving to the theme),
// and garbage or storage that throws still applies the defaults without throwing. Pure: the script is a string run in
// Node with the fakes as its globals.

import assert from "node:assert/strict";
import { it } from "node:test";
import { LOOK_HEAD_SCRIPT, REMEMBERED_LOOK, readStoredLook } from "../head.ts";
import { SCENE_ATTRIBUTE, THEME_ATTRIBUTE, TYPE_ATTRIBUTE } from "../palettes.ts";

/** A document with just the root element's attribute methods the head script uses. */
function fakeDocument(initial: Record<string, string> = {}) {
	const attributes = new Map(Object.entries(initial));
	const documentElement = {
		setAttribute: (name: string, value: string) => {
			attributes.set(name, String(value));
		},
		removeAttribute: (name: string) => {
			attributes.delete(name);
		},
		getAttribute: (name: string) => attributes.get(name) ?? null,
		hasAttribute: (name: string) => attributes.has(name),
	};
	return { attributes, document: { documentElement } };
}

/** Storage with one item, or one whose reads throw as a browser's does when storage is refused. */
function fakeStorage(options: { readonly stored?: string; readonly throws?: boolean } = {}) {
	return {
		getItem: (key: string) => {
			if (options.throws === true) throw new DOMException("Storage is disabled", "SecurityError");
			return key === REMEMBERED_LOOK && options.stored !== undefined ? options.stored : null;
		},
		setItem: () => {
			if (options.throws === true) throw new DOMException("Storage is disabled", "SecurityError");
		},
	};
}

/** Runs the head script with the fakes as the globals it reads. */
function runHead(storage: unknown, document: unknown): void {
	const run = new Function("localStorage", "document", LOOK_HEAD_SCRIPT);
	run(storage, document);
}

it("applies the defaults when nothing is stored", () => {
	const { attributes, document } = fakeDocument();
	runHead(fakeStorage(), document);
	assert.equal(attributes.get(THEME_ATTRIBUTE), "stillwater");
	assert.equal(attributes.get(SCENE_ATTRIBUTE), "stillwater");
	assert.equal(attributes.get(TYPE_ATTRIBUTE), "hatchway");
});

it("applies stored choices, resolving match to the theme's palette", () => {
	const { attributes, document } = fakeDocument();
	runHead(fakeStorage({ stored: JSON.stringify({ theme: "frost", scene: "match", type: "hatchway" }) }), document);
	assert.equal(attributes.get(THEME_ATTRIBUTE), "frost");
	assert.equal(attributes.get(SCENE_ATTRIBUTE), "frost");
	assert.equal(attributes.get(TYPE_ATTRIBUTE), "hatchway");

	const other = fakeDocument();
	runHead(
		fakeStorage({ stored: JSON.stringify({ theme: "ember", scene: "umbra", type: "original" }) }),
		other.document,
	);
	assert.equal(other.attributes.get(THEME_ATTRIBUTE), "ember");
	assert.equal(other.attributes.get(SCENE_ATTRIBUTE), "umbra");
	assert.equal(other.attributes.has(TYPE_ATTRIBUTE), false);

	const none = fakeDocument();
	runHead(
		fakeStorage({ stored: JSON.stringify({ theme: "stillwater", scene: "none", type: "hatchway" }) }),
		none.document,
	);
	assert.equal(none.attributes.get(THEME_ATTRIBUTE), "stillwater");
	assert.equal(none.attributes.has(SCENE_ATTRIBUTE), false);
	assert.equal(none.attributes.get(TYPE_ATTRIBUTE), "hatchway");
});

it("sets nothing for Pi Roam's look, removing any attribute there", () => {
	const { attributes, document } = fakeDocument({
		[THEME_ATTRIBUTE]: "stillwater",
		[SCENE_ATTRIBUTE]: "stillwater",
		[TYPE_ATTRIBUTE]: "hatchway",
	});
	runHead(fakeStorage({ stored: JSON.stringify({ theme: "original", scene: "frost", type: "hatchway" }) }), document);
	assert.equal(attributes.has(THEME_ATTRIBUTE), false);
	assert.equal(attributes.has(SCENE_ATTRIBUTE), false);
	assert.equal(attributes.has(TYPE_ATTRIBUTE), false);
});

it("applies the defaults when the stored value is garbage", () => {
	for (const stored of ["not json", "null", "[]", '"stillwater"', "{}", '{"theme":"nope","scene":7,"type":true}']) {
		const { attributes, document } = fakeDocument();
		runHead(fakeStorage({ stored }), document);
		assert.equal(attributes.get(THEME_ATTRIBUTE), "stillwater", stored);
		assert.equal(attributes.get(SCENE_ATTRIBUTE), "stillwater", stored);
		assert.equal(attributes.get(TYPE_ATTRIBUTE), "hatchway", stored);
	}
	// A valid field survives a neighbor that is garbage.
	const partial = fakeDocument();
	runHead(fakeStorage({ stored: JSON.stringify({ theme: "umbra", scene: "bogus", type: 42 }) }), partial.document);
	assert.equal(partial.attributes.get(THEME_ATTRIBUTE), "umbra");
	assert.equal(partial.attributes.get(SCENE_ATTRIBUTE), "umbra");
	assert.equal(partial.attributes.get(TYPE_ATTRIBUTE), "hatchway");
});

it("applies the defaults when storage is refused or missing", () => {
	const refused = fakeDocument();
	assert.doesNotThrow(() => runHead(fakeStorage({ throws: true }), refused.document));
	assert.equal(refused.attributes.get(THEME_ATTRIBUTE), "stillwater");
	assert.equal(refused.attributes.get(SCENE_ATTRIBUTE), "stillwater");
	assert.equal(refused.attributes.get(TYPE_ATTRIBUTE), "hatchway");

	const missing = fakeDocument();
	assert.doesNotThrow(() => runHead(undefined, missing.document));
	assert.equal(missing.attributes.get(THEME_ATTRIBUTE), "stillwater");
});

it("reads stored values the same way outside the script", () => {
	assert.deepEqual(readStoredLook(null), { theme: "stillwater", scene: "match", type: "hatchway" });
	assert.deepEqual(readStoredLook(JSON.stringify({ theme: "ember", scene: "none", type: "original" })), {
		theme: "ember",
		scene: "none",
		type: "original",
	});
	assert.deepEqual(readStoredLook("{"), { theme: "stillwater", scene: "match", type: "hatchway" });
});
