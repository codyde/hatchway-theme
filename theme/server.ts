// The look on the server: its personal preferences and the head script that draws the person's look from the first
// frame (`head.ts`). No store of its own.

// roam-test: keeps no state

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { LOOK_HEAD_SCRIPT } from "./head.ts";
import { Scene, Theme, Type } from "./preferences.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [Theme, Scene, Type]);
	self.contribute(PageHeadScripts, { source: LOOK_HEAD_SCRIPT, when: "always" });
});
