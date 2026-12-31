// The look's web facet: its stylesheets, the section in the person's own settings, the page hold that applies the
// person's look, the "Hatchway settings" command that opens the section, and its texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { AutoAwesomeIcon, type Command, command, pageHold, useCommand, useMe } from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute, meRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { LookHold } from "./apply.tsx";
import "./fonts.css";
import "./frame.css";
import "./mark.css";
import { messages } from "./messages.ts";
import { themePlugin } from "./plugin.ts";
import { HATCHWAY_SECTION, LookSettings } from "./settings.tsx";
import "./start.css";
import "./theme.css";

/** Hatchway settings: opens the person's own settings at the Hatchway section. */
export const OpenLookSettings: Command = {
	id: themePlugin.id("settings"),
	title: messages.message("settingsCommand"),
	icon: AutoAwesomeIcon,
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	preferenceSection(self, {
		name: HATCHWAY_SECTION,
		title: messages.message("settingsTitle"),
		icon: AutoAwesomeIcon,
		component: LookSettings,
	});
	pageHold(self, LookHold);
	command(self, OpenLookSettings);
	pageHold(self, SettingsCommandHold);
});

/** Handles "Hatchway settings" at the page level, for a signed-in person. */
function SettingsCommandHold() {
	const me = useMe();
	const person = me?.kind === "person";
	useCommand(
		OpenLookSettings,
		person
			? () => openModalRoute(MeModalRoute, meRoute.format({ kind: "section", name: HATCHWAY_SECTION }))
			: undefined,
	);
	return null;
}
