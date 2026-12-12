<!-- The feature tour below is generated from tools/site/content/features.mjs by
     tools/site/gen-readme.mjs. Edit that file, then re-run the script. -->
<div align="center">
  <picture><source srcset="./docs/brand/lens-logo-anim.webp" media="(prefers-reduced-motion: no-preference)"><img src="./docs/brand/lens-logo.svg" alt="Lens logo: a silver lens holding a rainbow nebula" width="112" /></picture>
  <h1>Lens</h1>
  <p><strong>The everything desktop.</strong> An open-source desktop where look, apps and AI finally work as one.</p>
  <p>
    <a href="https://github.com/CamptonsWorld/LensUI/actions/workflows/build.yml"><img src="https://github.com/CamptonsWorld/LensUI/actions/workflows/build.yml/badge.svg" alt="build status" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-09090b?style=flat-square" alt="MIT license" /></a>
  </p>
  <p><a href="https://lensdesktop.com/">Website</a> · <a href="https://lensdesktop.com/#stage">Try it in your browser</a> · <a href="./docs/guide-for-users/README.md">User guide</a> · <a href="./docs/MASTERPLAN.md">Plan</a></p>
</div>

<p align="center"><img src="./docs/media/showcase/desk-default.webp" alt="Lens out of the box: the Top Bar with the Lens orb, Lens Browser's new tab and the Matte Dock over a dusk wallpaper" width="860"></p>

> **Status: beta 0.7.2, not yet tested on many real machines.** Everything compiles and runs its tests on Windows in CI, and every surface renders in automated screenshot tests, but most features have only been tried on a few PCs. The installers are code-signed through Microsoft's Artifact Signing. Lens is new, so Windows may still show "Windows protected your PC": choose **More info › Run anyway**. Updates are signed too, so Lens checks each one before it installs it. New features are off by default, and apart from the update check (which you can turn off) Lens sends nothing anywhere unless you turn something on: see [PRIVACY.md](./PRIVACY.md). Keep [`Restore-Windows-Taskbar.bat`](./Restore-Windows-Taskbar.bat) handy while you try it.
>
> The clips in this README are rendered from the real Lens interface in a headless browser; the Windows side (other apps, the real desktop) is simulated in them. Recordings from real Windows machines will replace them.

## What Lens is

Lens is the everything desktop for Windows 10 and 11: macOS's docks, Linux's theming, a launcher like Raycast and AI that helps wherever you are, rebuilt as one open-source app. That means a dock with real magnification, theme packs that restyle every surface (including other apps' window frames), a launcher that understands plain requests, and **Lens Magic**: helpful AI woven through the whole desktop, with the model you choose (Claude, OpenAI, Gemini, a local model and more), local by default, and free of telemetry. It sits on top of Windows Explorer instead of patching it: features stay off until you turn them on, and every change undoes.

<p align="center"><img src="./docs/media/showcase/settings-dock.webp" alt="Settings, Dock and Bar: four quick looks, then every Dock style as a raised key" width="49%"> <img src="./docs/media/showcase/browser-layout-sidebar.webp" alt="Lens Browser in the Sidebar layout: address, keys and tabs in the pane, the page in a frame" width="49%"></p>

Built with [Tauri 2](https://tauri.app) (Rust and Win32) and React. Try the dock and themes on the [website](https://lensdesktop.com/).

## Feature tour

### Dock

Eight Dock styles, 24 finishes and five rims, all with the same physics, plus search inside the Dock.

<p align="center"><img src="./docs/media/dock-tour.gif" alt="Every Dock style, finish and rim: 8 styles, 24 finishes, 5 rims" width="860"></p>

- Floating, Slim, Taskbar (a Windows 11-style bar), Studio, Minimal, Split, Islands and Unified, on any screen edge.
- 24 finishes in four families (everyday, glass, bold and materials), from flat Matte, the default, to frosted glass, brushed metal and oak. Any finish works with any style, and a rim (Chamfer, Pillow, Trench, Groove or Razor) goes over any finish.
- Four quick looks to start from (Lens, Glass, Taskbar and Minimal), then app names, icon size, spacing and how running apps are marked.
- Optional macOS-style magnification, bounce or jelly launch animations, app labels and a minimise pulse.
- Search spreads out of the magnifier inside the Dock, and your icons stay visible.

More: [DOCK_STYLES.md](./docs/DOCK_STYLES.md)

### Themes & look

Theme packs and looks that restyle the Dock, Top Bar, panels and app window frames together.

<p align="center"><img src="./docs/media/themes.gif" alt="Theme packs restyle every surface at once" width="860"></p>

- Catppuccin, Tokyo Night, Nord, Dracula, Gruvbox, Solarized, Rosé Pine and more, using their real palettes.
- Every pack passes a 4.5:1 contrast check for body text. Day and night schedules switch packs for you.
- Export your look as a .lenstheme file and share it. Importing checks every value first.

More: [THEMES_ROADMAP.md](./docs/THEMES_ROADMAP.md)

### Moving desktop

Backdrop Lab looks play as your wallpaper: animated gradients, light and glass.

- Lens Nebula, Lagoon, Gallery Beam, Polar Curtain, Moon Sea, Afternoon Wall, Midnight Tiles, Night Drive and more, or one in your theme's colours.
- Make your own in Backdrop Lab: press Inspire, tweak it, then set it live or turn it into a theme.
- Moving wallpapers pause when a window fills the screen or you're on battery, and always rest while battery saver is on.

More: [BACKDROP_LAB.md](./docs/BACKDROP_LAB.md)

### Pointer suite

Six pointer families drawn in your accent colour, every Windows mouse setting, and pointer effects.

<p align="center"><img src="./docs/media/pointer-tour.gif" alt="All six pointer families, light and dark" width="860"></p>

- Obsidian, Accent, Glass, Minimal dot, Outline and Retro pixel, sharp from 32 to 128 px.
- Click ripples, glow and comet trails, a spotlight, shake to find and an on-screen shortcut display.
- Your original pointers and mouse settings are saved first, and one button puts them back.

More: [CURSORS.md](./docs/CURSORS.md)

### Lens Command, Shelf & right-click

One place for context: a standing clipboard, a pocket command bar and the same right-click menu everywhere.

<p align="center"><img src="./docs/media/command-mini.gif" alt="Lens Mini opens at your pointer and expands into Lens Command" width="860"></p>

- Lens Mini opens at your pointer and expands into Lens Command: one thread for answers, actions and approvals.
- The Shelf keeps selections, pages, files and transcripts. Clipboard history is encrypted and skips password managers.
- Right-click in the browser and File Explorer: summarise, translate, add to Shelf or pack it as context for Claude.

More: [COMMAND.md](./docs/COMMAND.md) · [SHELF.md](./docs/SHELF.md) · [BROWSER_BRIDGE.md](./docs/BROWSER_BRIDGE.md)

### Voice

"Lens, minimise this." Push-to-talk by default, recognised on your PC.

<p align="center"><img src="./docs/media/voice.gif" alt="Voice: &quot;Lens, minimise this&quot; with live transcript, confirm and undo" width="860"></p>

- Windows, apps, workspaces, themes, volume, timers, the Shelf and questions, with confirm and undo.
- Speech is recognised locally with whisper.cpp. Audio is never saved or sent anywhere. Setup can download whisper.cpp and a speech model, checked against pinned SHA-256 fingerprints.
- "Hey Lens" is opt-in and pauses in calls, games, full-screen apps and on the lock screen.

### Lens Browser

A light, calm browser you can shape into any layout, with Lens on every page.

<p align="center"><img src="./docs/media/browser-tour.gif" alt="Lens Browser: six layouts, tab styles and your colours" width="860"><br><img src="./docs/media/browser-looks.gif" alt="Lens Browser: new tab, themes, a moving backdrop and the built-in tools" width="860"></p>

- Six layouts in one click (Lens, Tabs on top, Side tabs, Sidebar, Compact and Icon rail), then every key, pane and frame under your control in Make it yours.
- Twelve themes, colours you pick, and new-tab backdrops, three of them slowly moving. The new tab holds a clock, a note and your sites, in the order you like. Share a look as a .lenstheme file.
- Built in: command palette, split view, reader, find, QR codes, read aloud and a blocker. Its core is Rust and it runs inside Lens, on the web engine Windows already has, so there's no second browser to download.
- Spaces with their own profiles, vertical tabs that sleep when idle, and picture-in-picture.
- YouTube transcripts with timestamps you can click, summarise or add to the Shelf.
- Submit, book, send and delete always ask first. Passwords, card numbers and CAPTCHAs are never touched, and paying is blocked unless you allow it for one task.

### Lens Snip

Capture, then do the useful part before anything is saved.

<p align="center"><img src="./docs/media/snip.gif" alt="Lens Snip: annotate, redact and send before anything is saved" width="860"></p>

- Region, window or screen, with a loupe. Annotate, blur and number steps before you save.
- Auto-redaction suggests blurring e-mails, API keys and card-like numbers it finds in the image.
- One key to copy, copy text, pin to screen, add to the Shelf or paste to Claude with what is sent shown first.

### Ask Lens

"How do I…?" answered from Lens's own settings, with Show me.

<p align="center"><img src="./docs/media/guide.gif" alt="Lens Guide answers &quot;how do I…&quot; and shows you where" width="860"></p>

- An offline index of every setting, theme, dock style, command and shortcut. It only knows things that exist.
- Show me opens the right Settings tab and highlights the setting.
- Eleven short lessons that notice when you have done each step.

### Small apps, already there

Themed tools for the jobs Windows makes awkward, built into Lens and opened from the Dock.

<p align="center"><img src="./docs/media/music.gif" alt="Music: now playing in the dock, with controls on hover" width="860"></p>

- Lens Music: Now Playing for Spotify, browsers and any app that reports media, with controls on the Dock and the Top Bar.
- Lens Cleaner finds caches, temp files and leftovers, shows what each one is, and undoes a clean-up in one click.
- Monitor names what is slowing your PC right now. Power shows battery health, Network shows which apps use it, and Startup shows what runs when you sign in.
- Timer, Calculator, Color picker, Notes with stickies, and a Clipboard history kept encrypted on your PC.

### Lens Apps

Free and open-source apps, one click away. Official releases, checked before they install.

- A store of open-source apps such as Krita, Blender, OBS Studio, Ollama and AFFiNE, each with screenshots from its own repository.
- Each app installs from its official release, and Lens checks the download before it runs.
- Names, screenshots and trademarks belong to each project; Lens isn't affiliated with any of them.

More: [LENS_APPS.md](./docs/LENS_APPS.md)

### Tester Hub

For people testing Lens builds: what changed, what to test today and a report you can send.

<p align="center"><img src="./docs/media/tester-hub.gif" alt="Tester Hub: what's new, today's checklist and a redacted report" width="860"></p>

- What's new in this build, grouped by area, and today's checklist with Pass, Fail and Skip.
- A session log with personal details hidden, and Mark moment (Ctrl+Alt+M) while you test.
- Export one zip with results and PC details. API keys, paths and clipboard contents are stripped.

More: [TESTER_HUB.md](./docs/TESTER_HUB.md)

## Trust model

- **Off until you turn it on.** New features ship disabled. Your desktop only changes when you ask it to.
- **Every change can be undone.** Lens records what it changes and puts it back. Remove all Lens changes is one button.
- **Games are left alone.** By default Lens loads nothing into other apps, and its overlays pause for full-screen apps and anti-cheat games. Two optional window-styling extras (the experimental styling hook and the Windhawk mod) do load into other apps; both stay off until you turn them on and skip known anti-cheat games. Leave them off if you play online games with anti-cheat.
- **Local first.** The command engine and Guide work offline. Cloud AI is opt-in and shows what it would send.
- **Open source.** MIT licensed, and you can build every part yourself. The installers are code-signed. Updates are signed too, and Lens checks each one before it installs it.

Restore scripts work even when Lens isn't running: [`Restore-Windows-Taskbar.bat`](./Restore-Windows-Taskbar.bat), [`Restore-Windows-Shell.bat`](./Restore-Windows-Shell.bat) and [`Uninstall-Lens-UI.bat`](./Uninstall-Lens-UI.bat). No telemetry and no account.

**Seeing "Hmmm… can't reach this page / localhost refused to connect" windows over your desktop?** A development build of Lens was started without its dev server. Run [`Fix-My-Desktop.bat`](./Fix-My-Desktop.bat): it closes Lens, stops it starting at sign-in and brings Explorer back. Then build the standalone version with `Build-Lens-UI.bat` and turn on Start with Windows from that copy.

## Works on

| Feature | Windows 10 | Windows 11 |
| :--- | :--- | :--- |
| Dock, Top Bar, themes, Backdrop Lab, Command, Shelf | Yes (1809+) | Yes |
| Dark title bars on other apps | Yes (1809+) | Yes |
| Window frame colours and rounded corners | No | Yes |
| Glass backdrops (Mica / acrylic) | No | 22H2 and later |
| Pointer size (CursorBaseSize) | 1903+ | Yes |

Expected support, based on the Windows features each part uses; real-machine testing is ongoing. Linux and macOS: the interface runs and CI compile-checks the Rust on both, but real support needs a platform layer (see the [plan](./docs/MASTERPLAN.md)).

## Install

1. Press **Download for Windows** on the [download page](https://lensdesktop.com/download.html), or take **`Lens.UI_<version>_x64-setup.exe`** from the latest [GitHub Release](https://github.com/CamptonsWorld/LensUI/releases/latest). That one file is all you need on Windows 10 (1809 or newer) or 11: Rust, Bun and Git are only for building Lens from source.
2. Run it. The installer is code-signed, but Lens is new, so Windows SmartScreen may still say "Windows protected your PC": choose **More info › Run anyway**.
3. It installs for your account only (no administrator prompt) and adds Lens to the Start menu. If the Microsoft Edge WebView2 Runtime is missing (rare on Windows 10, built into Windows 11), the installer fetches it.
4. Lens opens a short setup on first launch. Nothing changes until you press **Finish**.

To remove Lens, uninstall it from **Settings › Apps** like any app. The uninstaller first puts back everything Lens changed in Windows (taskbar, desktop icons, start-with-Windows, shell mode, folder icons and the rest of the list in Settings › Remove all Lens changes) and writes what it did to `%TEMP%\LensUI-uninstall.log`. Tick **Delete the application data** to also remove your Lens settings.

The `.msi` on the same page is for IT deployment (per-machine, needs admin). It doesn't run the clean-up step, so use **Remove all Lens changes** in Settings before uninstalling it. winget and a portable `.zip` come later.

Known issues in the current beta are listed on the [download page](https://lensdesktop.com/download.html#known).

### Build from source

You only need this to change Lens. Requirements:

- Windows 10 (1809 or newer) or Windows 11, 16 GB of RAM recommended (8 GB works with `-LowMemory`), about 10 GB free disk space
- [Rust](https://rustup.rs) (stable, MSVC toolchain, 1.80 or newer) and [Bun](https://bun.sh)
- Visual Studio C++ Build Tools with the Windows SDK:
  `winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"`

```bat
git clone https://github.com/CamptonsWorld/LensUI
cd LensUI
Build-Lens-UI.bat
```

`Build-Lens-UI.bat` checks every requirement first and says what to install, builds the installer into `src-tauri\target\release\bundle\nsis`, and keeps the full log in `build-logs\`. If the build fails it names the problem and the fix (missing linker or SDK, out of memory, a running Lens locking the exe, disk space, network). Options: `-CheckOnly` (just the check), `-LowMemory`, `-Msi` (also the .msi), `-Full` (exactly the shipping profile; slowest).

The first build compiles about 530 packages and takes 10 to 30 minutes. The last one, `lens-ui` itself (`530/532`), is one large compile that can be silent for several minutes. That is normal; the build script prints a line every minute while it works.

For development, `bun install` then `bun run tauri dev`, or double-click `Launch-Lens-UI.bat`.

After the first launch, open Settings and press **Run self-test**. If anything looks wrong, send it from Settings › Help & Feedback, or use the [feedback page](https://lensdesktop.com/feedback.html), which also shows what's being fixed. Testers: Settings › Help & Feedback has today's checklist and a one-click report.

## Documentation

- [User guide](./docs/guide-for-users/README.md): short how-tos for every area, generated from Lens's own settings.
- [Website](https://lensdesktop.com/): the real Dock, Lens Browser, Backdrop Lab and every theme, live in your browser. [Features](https://lensdesktop.com/features.html) lists everything on one page, and [Download](https://lensdesktop.com/download.html) has the installer and known issues.
- [Credits](https://lensdesktop.com/credits.html): every open-source project Lens is built on, with its people and licence.
- Reference: [Dock styles](./docs/DOCK_STYLES.md) · [Window styling](./docs/WINDOW_STYLING.md) · [Productivity](./docs/PRODUCTIVITY.md) · [Backdrop Lab](./docs/BACKDROP_LAB.md) · [Pointers](./docs/CURSORS.md) · [AI](./docs/AI.md) · [Command](./docs/COMMAND.md) · [Shelf](./docs/SHELF.md) · [Browser bridge](./docs/BROWSER_BRIDGE.md) · [Transcription](./docs/TRANSCRIPTION.md) · [MCP](./docs/MCP.md) · [Plugins](./docs/PLUGINS.md)
- Project: [Master plan](./docs/MASTERPLAN.md) · [Roadmap](./docs/ROADMAP.md) · [Design system](./DESIGN.md) · [Releasing](./docs/RELEASING.md) · [Tester Hub](./docs/TESTER_HUB.md) · [Media](./docs/media/README.md)

## Build Lens with your AI

Lens is open source, and you can change it with any AI that writes code: Claude Code, Codex, Cursor, Copilot or a local model. Ask it for the feature you want, send the change in, and if it's accepted it ships in the next release with your name on it.

- **Share** a look, a desk, a Dock style or a plugin: it's a file, so people can use it as soon as you share it.
- **Change Lens** itself (a feature, a fix, a setting): send a pull request. It's checked automatically, reviewed, and credited in [CONTRIBUTORS.md](./CONTRIBUTORS.md) and the release notes.

Start with [docs/BUILD_WITH_AI.md](./docs/BUILD_WITH_AI.md): a prompt to paste into your AI, the rules it follows, and how credit works.

## Contributing

Issues and pull requests are welcome. Before opening a pull request:

- Read [AGENTS.md](./AGENTS.md): never touch user files outside `%APPDATA%\LensUI\` without confirmation, and keep every OS change reversible.
- Run `bun run build` and `bun run test`, and on Windows `cargo clippy` and `cargo test` in `src-tauri`.
- CI renders every surface in a headless browser and fails on crashes or console errors; look at its screenshots for visual changes.
- Sign off each commit (`git commit -s`), say which AI helped, and run `bun run contrib:check`.

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE). Lens is not affiliated with Microsoft or Anthropic.
