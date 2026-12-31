# Hatchway Theme

Hatchway's look for [Pi Roam](https://pi.dev): seven colour themes, matching start screen scenes and Hatchway's
typefaces, in light and dark. Pi Roam's own look stays one click away.

![A session in Stillwater, dark, with its changes beside the chat](docs/screenshots/work-stillwater-dark.webp)

## What you get

- **Seven themes**: Blue Hour, Ember, Frost, Periapsis, Undertow, Stillwater (the default) and Umbra.
- **Start screen scenes**: one for each theme, with separate artwork for phones held upright.
- **Typefaces**: Hatchway Sans and Hatchway Mono II.
- **Hatchway's mark** in place of Pi's in the sidebar, the title bar and the start screen.

Each person picks their own look. It changes nothing for anyone else on the same Pi.

## Screenshots

### The seven themes

| Theme | Dark | Light |
| --- | --- | --- |
| **Blue Hour** | ![Blue Hour, dark](docs/screenshots/blue-hour-dark.webp) | ![Blue Hour, light](docs/screenshots/blue-hour-light.webp) |
| **Ember** | ![Ember, dark](docs/screenshots/ember-dark.webp) | ![Ember, light](docs/screenshots/ember-light.webp) |
| **Frost** | ![Frost, dark](docs/screenshots/frost-dark.webp) | ![Frost, light](docs/screenshots/frost-light.webp) |
| **Periapsis** | ![Periapsis, dark](docs/screenshots/periapsis-dark.webp) | ![Periapsis, light](docs/screenshots/periapsis-light.webp) |
| **Undertow** | ![Undertow, dark](docs/screenshots/undertow-dark.webp) | ![Undertow, light](docs/screenshots/undertow-light.webp) |
| **Stillwater** | ![Stillwater, dark](docs/screenshots/stillwater-dark.webp) | ![Stillwater, light](docs/screenshots/stillwater-light.webp) |
| **Umbra** | ![Umbra, dark](docs/screenshots/umbra-dark.webp) | ![Umbra, light](docs/screenshots/umbra-light.webp) |

### At work

The theme colours all of Pi Roam: the sidebar, conversations, code, changes and documents.

| | |
| --- | --- |
| ![A session in Blue Hour, dark](docs/screenshots/work-blue-hour-dark.webp)<br>Blue Hour, dark | ![A session in Stillwater, light](docs/screenshots/work-stillwater-light.webp)<br>Stillwater, light |
| ![A session in Periapsis, dark](docs/screenshots/work-periapsis-dark.webp)<br>Periapsis, dark | ![A session in Undertow, light](docs/screenshots/work-undertow-light.webp)<br>Undertow, light |
| ![A document in Stillwater, dark](docs/screenshots/document-dark.webp)<br>A document in Stillwater, dark | ![A session in Ember, light](docs/screenshots/work-ember-light.webp)<br>Ember, light |

### On a phone

| Blue Hour, dark | Undertow, dark | Ember, light | Periapsis, light |
| --- | --- | --- | --- |
| ![Blue Hour, dark, on a phone](docs/screenshots/phone-start-blue-hour-dark.webp) | ![Undertow, dark, on a phone](docs/screenshots/phone-session-undertow-dark.webp) | ![Ember, light, on a phone](docs/screenshots/phone-start-ember-light.webp) | ![Periapsis, light, on a phone](docs/screenshots/phone-session-periapsis-light.webp) |

The projects and conversation are samples.

## Before you install

- Pi Roam 1.12 or a later 1.x version.
- Access to this private repository, with git on the machine that runs Pi signed in to GitHub. With the GitHub CLI:

  ```sh
  gh auth login
  gh auth setup-git
  git ls-remote https://github.com/codyde/hatchway-theme
  ```

  The last command prints a list of commits when access works.

## Install

1. In Pi Roam, open the **Plugins** page and choose **Add plugin**.
2. Enter this source and choose **Look up**:

   ```text
   git:github.com/codyde/hatchway-theme
   ```

3. Check that it found Hatchway Theme, then choose **Install**.

Or, where the `pi-roam` command is available:

```sh
pi-roam plugin install git:github.com/codyde/hatchway-theme
```

The theme applies right away, starting with Stillwater. Reload a page that still shows the old look.

To stay on one release, add its tag: `git:github.com/codyde/hatchway-theme@v0.2.0`. A pinned install gets no updates.

## Choose your look

Open your account at the end of the title bar and choose **Hatchway**, or run **Hatchway settings** from the command
menu (⌘K).

![Hatchway settings](docs/screenshots/settings.webp)

| Setting | Choices |
| --- | --- |
| Theme | One of the seven, or Pi Roam's own look |
| Start screen | The theme's scene, any other scene, or none |
| Typeface | Hatchway's or Pi Roam's |

Light and dark follow your Pi Roam **Preferences**.

## Update

On the **Plugins** page, choose **Check now** under Plugin updates, then install the update. Or:

```sh
pi-roam plugin update git:github.com/codyde/hatchway-theme
```

[The changelog](theme/CHANGELOG.md) says what changed.

## Turn off or remove

- **For yourself**: choose the **Pi Roam** card in Hatchway settings.
- **For everyone on this Pi**: turn Hatchway Theme off on the **Plugins** page, or choose **Remove** there. Saved
  choices are kept in case you install it again.

## Troubleshooting

- **The repository isn't found, or access is denied**: run the `git ls-remote` command above on the machine that runs
  Pi, as the user that runs it.
- **`pi-roam: command not found`**: use the Plugins page. The desktop app doesn't always put the command on your PATH.
- **Start screen and Typeface are missing from the settings**: they show once a Hatchway theme is chosen.

## Development

You need Node 26.15.1 or later, Python 3, and Chrome or Chromium for the page tests.

```sh
git clone https://github.com/codyde/hatchway-theme
cd hatchway-theme
npm ci --ignore-scripts
npm run check      # types, formatting and Pi Roam's plugin rules
npm test           # server and stylesheet tests
dev/page           # page tests, in a real browser
```

To try local changes in Pi, remove the GitHub source on the Plugins page, add your checkout's full path as the source
instead, and choose **Apply** after each edit. Switch back the same way when you're done.

| Path | What it is |
| --- | --- |
| `theme/` | The plugin |
| `theme/palettes.ts` | The theme names and page attributes the code and stylesheets share |
| `theme/brand/` | Colours and marks from the brand kit |
| `theme/build/` | Scripts that write `theme.css` and `mark.css` |
| `theme/scenes/`, `theme/fonts/` | Start screen artwork and typefaces |

`theme.css` and `mark.css` are generated. Change their sources, then run `npm run build:theme` or `npm run build:marks`.
More rules for working here are in [AGENTS.md](AGENTS.md).

### Screenshots

The pictures above are real Pi Roam pages filled with sample work. The agent's file edits and tests really run, on a
scripted model, so nothing is asked of a real one. To take them again, for every theme, into `.shots/readme/`:

```sh
HATCHWAY_README_SHOTS=$PWD/.shots/readme dev/page
```

What they show is in `theme/build/readme-sample.node.ts`. Convert the ones you need to WebP in `docs/screenshots/`.

### Release

1. Set the same version in `package.json` and `theme/plugin.json`.
2. Add a heading for it to `theme/CHANGELOG.md`.
3. Run the checks and tests, then commit.
4. Tag and push: `git tag -m "Hatchway Theme <version>" v<version> && git push origin main v<version>`.

An install without a tag follows `main`, so anything pushed there is offered as an update.

## Related

`hatchway-sandboxes`, Hatchway's sandbox provider for Pi Roam, is a separate plugin in
[codyde/hatchway-roam](https://github.com/codyde/hatchway-roam). Neither needs the other.

## License

Private and unlicensed. The fonts and artwork belong to Hatchway's brand kit: keep this repository private.
