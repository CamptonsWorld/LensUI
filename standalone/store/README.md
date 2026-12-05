# Lens Apps

One store for Lens: free apps for Windows, plugins for your Top Bar and Dock, themes, wallpapers and games. With a plugin format anyone can build for.

This repo is Lens Apps on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **Seven sections, one rail.** Overview, Apps, Plugins, Games, Wallpapers, Themes and Library down the left. The same sections show in Lens Browser's left pane.
- **Apps in one click.** 53 hand-picked tools, 50 of them open source. Get installs through winget or a verified GitHub release, and the Library shows what has an update. Apps update when you say so.
- **Credit where it's due.** Every app page says who made it, links the source and explains the licence in plain words. ArtCraft and WordCraft are storytold's apps, credited on their pages.
- **Plugins for the Top Bar, the Dock and the Widget Drawer.** Eight made by Campton (a clock, CPU and memory, Pomodoro, now playing, a quick note and more). They ship inside Lens, so Add works offline.
- **A plugin format anyone can build for.** One `lensplugin.json` and one HTML file. A plugin gets only what its manifest lists, and you add it from a folder or a `.zip`.
- **Themes, wallpapers and games.** The looks, living wallpapers, Backdrop Lab presets and Lens Arcade games that Lens ships, each opening the place in Lens that uses it.
- **Share a theme.** Export your look as a `.lenstheme` file and import one from a friend.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/store/` | The store's sections and left rail, plugin rows and pills, the Library's plugin side, Picks, and the Games, Themes and Wallpapers lists |
| `src/apps/` | The store's screens: Overview, Apps, Plugins, Library and the detail pages |
| `src/plugins/` | The plugin format at work: the sandbox that runs plugins, the `lens` object they call, reading a `.zip`, theme sharing |
| `src-tauri/src/win_plugins.rs` | The Rust side: checks manifests, installs plugin files safely, keeps on/off, approvals and each plugin's storage |
| `plugins/` | The example and first-party plugins |
| `catalog/` | What the store lists: `apps/catalog.json` with its schema, and `plugins/catalog.json` |
| `docs/` | The store's own docs and plan |
| everything else | Shared Lens pieces the store lists or uses (themes, wallpapers, Lens Arcade, the Dock's finishes), copied exactly |

The app installer stays in Lens for now; [DOCS.md](DOCS.md) says which files. Every file here sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Apps runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases) and open Lens Apps from Settings › Lens Apps, by typing `/apps` in Command, or from Lens Browser's left pane.

The newest parts, the seven sections and adding plugins from the store, haven't been run on a real PC yet.

Running this repo as its own app is the next step: a small host that opens only the store. Its progress is tracked in Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md) (wave 3).

## Build a plugin

The manifest, the permissions and the `lens` calls a plugin can make are in [`docs/PLUGINS.md`](docs/PLUGINS.md). A store listing for plugins made outside Lens is planned, with a checked, signed list; until then, people add your plugin from its folder or `.zip`.

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
