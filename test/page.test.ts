// The whole look in a real Pi Roam page: "Hatchway settings" opens the section from the command menu, a theme picked
// there holds through a reload and is on `<html>` from the first script on, and Pi Roam's own look leaves nothing.

import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const theme = "document.documentElement.dataset.hatchwayTheme";
const card = (id: string) => `[data-hatchway-theme-card="${id}"]`;

it("is set up from the command menu, holds through a reload, and goes away with Pi Roam's own look", async () => {
	const page = await openPage(
		{ plugins: [ROOT], as: owner, viewport: { width: 1280, height: 900, phone: false } },
		context,
	);
	try {
		const { browser } = page;
		await page.open("/?app=pi.coding.app");
		await browser.wait(`${theme} === "stillwater" && document.querySelector("[data-coding-start]") !== null`);

		const modifiers = process.platform === "darwin" ? 4 : 2;
		for (const type of ["rawKeyDown", "keyUp"])
			await browser.call("Input.dispatchKeyEvent", {
				type,
				key: "k",
				code: "KeyK",
				windowsVirtualKeyCode: 75,
				modifiers,
			});
		await browser.wait(`document.activeElement?.matches("input, [role=combobox]") === true`);
		await browser.call("Input.insertText", { text: "Hatchway settings" });
		await browser.wait(
			`[...document.querySelectorAll("[role=option]")].some((option) => option.textContent.includes("Hatchway settings"))`,
		);
		for (const type of ["rawKeyDown", "keyUp"])
			await browser.call("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
		await browser.wait(`document.querySelector("[data-hatchway-settings]") !== null`);

		await browser.click(card("frost"));
		await browser.wait(`${theme} === "frost" && document.querySelector('${card("frost")}').ariaChecked === "true"`);
		// The first value a script of the page sees after the head's: no default drawn before the person's choice.
		await browser.call("Page.addScriptToEvaluateOnNewDocument", {
			source: `document.addEventListener("readystatechange", () => { window.firstTheme ??= ${theme} ?? "none"; });`,
		});
		await browser.reload();
		await browser.wait(`document.querySelector('${card("frost")}')?.ariaChecked === "true"`);
		assert.equal(await browser.evaluate("window.firstTheme"), "frost", "from the start of the page");

		await browser.click(card("original"));
		await browser.wait(`${theme} === undefined`);
		assert.deepEqual(
			await browser.evaluate(
				'document.documentElement.getAttributeNames().filter((name) => name.startsWith("data-hatchway"))',
			),
			[],
			"no attribute is left",
		);
	} finally {
		await page.close(context);
	}
});
