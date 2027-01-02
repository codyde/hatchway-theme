# Working on Hatchway Theme

- Run everything through `dev/limit <seconds> <command>` (Node 26, ends a hung run): `dev/limit 180 npm run check`, `dev/limit 180 npm test`, `dev/page` (the page tests). Never raise a limit and wait: find out why it hung.
- The plugin is in `theme/`. `theme/palettes.ts` is the contract between stylesheets and code. `theme.css` is generated: run `npm run build:theme`. The marks in `theme/brand/` are copied unchanged from the brand kit (`integration/ios/pixel-hatch/`); `working-*.svg`, the working animation's frames, are made from them: run `npm run build:working`.
- Every CSS rule sits below one of the plugin's attributes on `:root`, so Pi Roam's own look is untouched when the theme is `original` or the plugin is off.
- Style Pi Roam only through its `--semantic-*` tokens and stable `data-*` hooks, never hashed class names. A missing hook must degrade to nothing.
- Never kill a process you did not start: no `pkill`, no `killall`.
- This repository is public. Commit no secrets, private paths or personal details. The fonts, artwork and marks keep all rights reserved (`NOTICE.md`).
- A release: the same version in `theme/plugin.json` and `package.json`, a `theme/CHANGELOG.md` heading, a tag `v<version>`. Pi installs it from GitHub, so a local edit shows only once pushed and updated.
- Tabs, not spaces. Comments say why, briefly. Text people read is plain and short, in sentence case, with US spelling.
