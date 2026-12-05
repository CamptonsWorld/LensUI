# Lens Browser

A calm browser for Windows that's part of your desktop. Ask Lens anything about a page, compare tabs, or hand Lens a task.

This repo is Lens Browser on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **One left pane.** Spaces, vertical tabs and folders down the left, the page everywhere else. No right pane.
- **Ask Lens on any page.** The short version of a page, a YouTube transcript, a side-by-side of your tabs, or a task Lens does on the page.
- **Pages load clean.** Lens blocks ads and trackers, and sleeping tabs wake where you left them.
- **Spaces with their own sign-ins.** Each space keeps its own cookies and history, apart from Lens and from your main browser.
- **Side by side, reader view, picture in picture,** and a mini player when you switch tabs.
- **Your PC, no telemetry.** Nothing is sent anywhere unless you ask Lens about a page, and then only to the AI you picked.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/browser/` | The browser window: tab strip, left pane, setup, settings, Lens on the page |
| `src-tauri/src/browser/` | The Rust host: one webview per tab, content blocking, separate profiles, downloads |
| `extensions/browser/` | Lens for Browsers: send pages, selections and videos from Chrome or Edge to Lens |
| `docs/` | The browser's own docs and plans |
| everything else | Shared Lens pieces the browser imports (buttons, motion, themes, the approval card), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Browser runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases) and open Lens Browser from the Dock.

Running this repo as its own app is the next step: a small host that opens only the browser window. Its progress is tracked in Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
