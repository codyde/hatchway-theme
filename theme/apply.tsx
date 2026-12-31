// The page's follower of the person's look: a page hold (`pageHold`) that sets the three attributes on `<html>` from
// the three preferences, as the head script did before first paint, and removes them when the plugin is turned off.
// Until the preferences answer and while their provider is away, the look this browser remembered last is shown.

import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useState } from "react";
import { applyLook, clearLook, type LookValues, rememberedLook, rememberLook } from "./head.ts";
import { Scene, Theme, Type } from "./preferences.ts";

/** What the look holds read: each preference's current value. */
const CURRENT = ["current"] as const;

/** Applies the person's look for the page's life and keeps the three choices remembered for the next start. */
export function LookHold() {
	const heldTheme = useHeld(MyPreferences, { key: Theme.name }, CURRENT);
	const heldScene = useHeld(MyPreferences, { key: Scene.name }, CURRENT);
	const heldType = useHeld(MyPreferences, { key: Type.name }, CURRENT);
	const liveTheme = heldTheme.kind === "ready" ? readPreferenceValue(Theme, heldTheme.held.data.current) : undefined;
	const liveScene = heldScene.kind === "ready" ? readPreferenceValue(Scene, heldScene.held.data.current) : undefined;
	const liveType = heldType.kind === "ready" ? readPreferenceValue(Type, heldType.held.data.current) : undefined;

	const [known, setKnown] = useState<LookValues>(rememberedLook);
	const theme = liveTheme ?? known.theme;
	const scene = liveScene ?? known.scene;
	const type = liveType ?? known.type;
	if (theme !== known.theme || scene !== known.scene || type !== known.type) {
		setKnown({ theme, scene, type });
	}

	useLayoutEffect(() => {
		if (liveTheme !== undefined && liveScene !== undefined && liveType !== undefined) {
			rememberLook({ theme: liveTheme, scene: liveScene, type: liveType });
		}
	}, [liveTheme, liveScene, liveType]);

	useLayoutEffect(() => {
		applyLook(document.documentElement, { theme, scene, type });
	}, [theme, scene, type]);

	useLayoutEffect(() => () => clearLook(document.documentElement), []);

	return null;
}
