# Hatchway Theme

Hatchway's typefaces, seven Passage colour themes and start screen scenes for Pi Roam, in light and dark. Pi Roam's
own look stays one choice away. A phone held upright shows the scenes' own phone compositions.

Hatchway's mark stands where Pi's does (the sidebar, the title bar, the start screen), and the start screen leaves out
the **Show me around** invitation; Home still has the tour.

## Where the settings are

Open your account at the end of the title bar and choose **Hatchway** under Your preferences, or run **Hatchway
settings** from the command menu (⌘K). There you pick a theme from the seven cards, the scene behind your start
screen (the theme's own, any of the seven, or none) and the typeface (Hatchway's, or Pi Roam's under Hatchway's
colours). A pick applies at once and is only yours: light and dark follow your Pi Roam Preferences.

## Back to Pi Roam's look

Choose the **Pi Roam** card under Theme. It removes Hatchway's colours, scene and typefaces at once, and the start
screen and typeface rows wait until a Hatchway theme is chosen again. Turning the plugin off does the same.

## Install and update

The repository is private, as the brand's fonts are: the machine's git must be signed in to GitHub.

```sh
pi-roam plugin install git:github.com/codyde/hatchway-theme
```

The Plugins page checks for and installs updates. The Hatchway sandbox provider is a separate plugin,
`hatchway-sandboxes`, in `codyde/hatchway-roam`; neither needs the other.
