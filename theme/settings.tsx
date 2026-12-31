// The Hatchway section of the person's own settings (`preferenceSection`): the theme gallery, the start screen's scene
// and the typefaces. A pick is saved at once; a refusal shows under its control. Pi Roam's card is the way back to Pi
// Roam's own look: it removes every Hatchway attribute, and the start screen and typeface controls wait for a
// Hatchway theme. Every colour, size and font here is Pi's own semantic token, so the section looks right under Pi
// Roam's look too.

import { Heading, Radio } from "@earendil-works/elanor-react";
import { CheckIcon, ErrorLine, PiMark, RowList, RowNote, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type ChoiceOption,
	PreferenceChoice,
	type PreferenceSectionProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { messages } from "./messages.ts";
import {
	isPalette,
	ORIGINAL,
	PALETTE_IDS,
	type PaletteId,
	type SceneChoice,
	type ThemeChoice,
	type TypeChoice,
} from "./palettes.ts";
import { Scene, Theme, Type } from "./preferences.ts";
import styles from "./settings.module.css";
import blueHourDark from "./thumbs/dark/blue-hour.webp?url";
import emberDark from "./thumbs/dark/ember.webp?url";
import frostDark from "./thumbs/dark/frost.webp?url";
import periapsisDark from "./thumbs/dark/periapsis.webp?url";
import stillwaterDark from "./thumbs/dark/stillwater.webp?url";
import umbraDark from "./thumbs/dark/umbra.webp?url";
import undertowDark from "./thumbs/dark/undertow.webp?url";
import blueHourLight from "./thumbs/light/blue-hour.webp?url";
import emberLight from "./thumbs/light/ember.webp?url";
import frostLight from "./thumbs/light/frost.webp?url";
import periapsisLight from "./thumbs/light/periapsis.webp?url";
import stillwaterLight from "./thumbs/light/stillwater.webp?url";
import umbraLight from "./thumbs/light/umbra.webp?url";
import undertowLight from "./thumbs/light/undertow.webp?url";

/** The section's name: its segment in the person's settings address. */
export const HATCHWAY_SECTION = "hatchway";

/** The theme cards, in the order offered: the seven themes, then Pi Roam's own look. */
const CARDS: readonly ThemeChoice[] = [...PALETTE_IDS, ORIGINAL];

/** Each theme's message key. */
const THEME_LABEL = {
	"blue-hour": "blueHour",
	ember: "ember",
	frost: "frost",
	periapsis: "periapsis",
	undertow: "undertow",
	stillwater: "stillwater",
	umbra: "umbra",
	[ORIGINAL]: "piRoam",
} as const;

/** Each palette's scene thumbnail per light or dark mode. */
const THUMBS: Record<"light" | "dark", Record<PaletteId, string>> = {
	light: {
		"blue-hour": blueHourLight,
		ember: emberLight,
		frost: frostLight,
		periapsis: periapsisLight,
		undertow: undertowLight,
		stillwater: stillwaterLight,
		umbra: umbraLight,
	},
	dark: {
		"blue-hour": blueHourDark,
		ember: emberDark,
		frost: frostDark,
		periapsis: periapsisDark,
		undertow: undertowDark,
		stillwater: stillwaterDark,
		umbra: umbraDark,
	},
};

function isThemeChoice(value: unknown): value is ThemeChoice {
	return value === ORIGINAL || isPalette(value);
}

/** The theme choice kept with the refusal of the latest pick, which the gallery shows under it. */
function useThemePick() {
	const [theme, set] = usePreference(Theme);
	const action = useAction();
	const [refusal, setRefusal] = useState<string>();
	const latest = useRef(0);
	const picked = useRef<ThemeChoice | null>(null);
	const pick = (next: ThemeChoice) => {
		if (next === (action.pending ? picked.current : theme)) return;
		const mine = ++latest.current;
		picked.current = next;
		setRefusal(undefined);
		void action
			.overlap((ctx) => set(next, ctx))
			.then((result) => {
				if (mine === latest.current) setRefusal(result.kind === "failed" ? result.error : undefined);
			});
	};
	return { theme, pick, refusal };
}

/** The light or dark mode in effect now: Pi's colour-scheme attribute, else the device's preference. */
function currentScheme(): "light" | "dark" {
	const scheme = document.documentElement.getAttribute("data-color-scheme");
	if (scheme === "light" || scheme === "dark") return scheme;
	return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Follows the mode in effect as the person's Preferences or the device changes it. */
function useScheme(): "light" | "dark" {
	const [scheme, setScheme] = useState<"light" | "dark">(currentScheme);
	useLayoutEffect(() => {
		const media = window.matchMedia("(prefers-color-scheme: dark)");
		const update = () => setScheme(currentScheme());
		const observer = new MutationObserver(update);
		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["data-color-scheme"],
		});
		media.addEventListener("change", update);
		update();
		return () => {
			observer.disconnect();
			media.removeEventListener("change", update);
		};
	}, []);
	return scheme;
}

/** The Hatchway section of the person's own settings. */
export function LookSettings(_props: PreferenceSectionProps) {
	const { t } = useMessages(messages);
	const headingId = useId();
	const { theme, pick, refusal } = useThemePick();
	const [scene, setScene] = usePreference(Scene);
	const [type, setType] = usePreference(Type);
	const scheme = useScheme();

	const sceneOptions: readonly ChoiceOption<SceneChoice>[] = [
		{ value: "match", label: t("sceneMatch") },
		...PALETTE_IDS.map((id): ChoiceOption<SceneChoice> => ({ value: id, label: t(THEME_LABEL[id]) })),
		{ value: "none", label: t("sceneNone") },
	];
	const typeOptions: readonly ChoiceOption<TypeChoice>[] = [
		{ value: "hatchway", label: t("typeHatchway") },
		{ value: ORIGINAL, label: t("typePiRoam") },
	];

	return (
		<div className={styles.settings} data-hatchway-settings="">
			<p className={styles.intro}>{t("intro")}</p>

			<section aria-labelledby={headingId} className={styles.group}>
				<Heading className={styles.heading} id={headingId} level={4} size={5}>
					{t("theme")}
				</Heading>
				<Radio.Group<ThemeChoice>
					aria-labelledby={headingId}
					className={styles.gallery}
					data-hatchway-themes=""
					onValueChange={(next) => {
						if (isThemeChoice(next)) pick(next);
					}}
					value={theme}
				>
					{CARDS.map((value) => (
						<Radio.Root className={styles.card} data-hatchway-theme-card={value} key={value} value={value}>
							<span className={styles.preview}>
								{value === ORIGINAL ? (
									<span className={styles.neutral}>
										<PiMark size={32} />
									</span>
								) : (
									<img alt="" className={styles.thumb} draggable={false} src={THUMBS[scheme][value]} />
								)}
							</span>
							<span className={styles.name}>{t(THEME_LABEL[value])}</span>
							<span aria-hidden="true" className={styles.check}>
								<CheckIcon />
							</span>
						</Radio.Root>
					))}
				</Radio.Group>
				<ErrorLine text={refusal} />
			</section>

			{theme === ORIGINAL ? (
				<RowNote>{t("piRoamNote")}</RowNote>
			) : (
				<RowList>
					<PreferenceChoice<SceneChoice>
						data={{ "data-hatchway-scene": "" }}
						description={t("startScreenLine")}
						label={t("startScreen")}
						onPick={setScene}
						options={sceneOptions}
						value={scene}
					/>
					<PreferenceChoice<TypeChoice>
						data={{ "data-hatchway-type": "" }}
						description={t("typefaceLine")}
						label={t("typeface")}
						onPick={setType}
						options={typeOptions}
						value={type}
					/>
				</RowList>
			)}
		</div>
	);
}
