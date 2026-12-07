# Lens for Mac: study plan

Status: planned (starts after Lens 1.0 ships)   ·   Owner thread: "Plan the Lens Mac version after 1.0"

## The ask

Campton, 2026-12-07: "plan deeply for a milestone 'mac' version created once we have official 1.0 of lens"

## What it's for

Lens 1.0 makes Windows calm, beautiful and yours. Lots of people who'd love that live on a Mac, and Apple Silicon runs local AI well, and Lens Magic is built to run on your own machine. Lens for Mac brings the same Lens (Dock, Top Bar, launcher, wallpapers, Lens Browser, Lens Magic, Music, Pets) to macOS, shaped to fit how a Mac already works instead of fighting it.

## Words you'll meet here

| Word | What it means |
|---|---|
| **Win32** | The old, deep Windows programming interface. Most of `src-tauri/src/win_*.rs` talks to it. None of it exists on a Mac. |
| **AppKit** | The Mac's equivalent: Apple's toolkit for windows, menus and the menu bar. Rust reaches it through the `objc2` crates. |
| **Accessibility API (AX)** | The Mac's sanctioned way for one app to see and move other apps' windows. Window managers like Rectangle use it. The person has to switch it on for Lens in System Settings › Privacy & Security. |
| **TCC** | "Transparency, Consent and Control": the Mac's permission system. Accessibility, Screen Recording, Input Monitoring, Microphone and Camera are each a separate switch the person flips. |
| **WKWebView** | The Safari engine every Mac app gets for web pages. On Mac, Tauri uses it where Windows uses **WebView2** (the Edge/Chromium engine). |
| **Notarization** | Apple scans a signed app and, if it finds no known malware, stamps it so a Mac will open it. Without it, a Mac refuses to open a downloaded app. Needs an Apple Developer account ($99 a year). |
| **Universal binary** | One app file that runs natively on both Apple Silicon (M1 and later) and older Intel Macs. |
| **Menu bar extra** | An icon on the right of the Mac's top menu bar (Wi-Fi, battery, clock). Apps add their own with `NSStatusItem`. |

## Research: where we start

Measured on `main` (2026-12-07):

- **Front end (React, `src/`, about 198k lines): ports almost as-is.** It's web code. The work is in places it assumes Windows (key names like Win+Space, Windows paths, "Explorer", copy that says Windows).
- **Back end (Rust, `src-tauri/src/`, about 186k lines):** 44 `win_*.rs` files (about 36k lines) are Windows-only, and 151 files carry `cfg(windows)` blocks. 325 `cfg(not(windows))` fallbacks already exist, so the project builds on other systems with features switched off. That's our head start: Lens for Mac begins as "everything off", and each wave turns a part back on with a Mac back end.
- **Tauri 2 already supports macOS** (WKWebView, signing, notarization, the updater, universal builds). See-through windows need `macOSPrivateApi`, which rules out the Mac App Store. Lens ships the same way it does on Windows: a download from GitHub and lensdesktop.com.
- **Lens Browser leans on WebView2 directly** (`browser/prefs.rs`, `permissions.rs`, `page_events.rs`, `save_ask.rs`, `auto_pip.rs` uses the DevTools protocol, `app/suspend.rs`). Each needs a WKWebView path.
- **WKWebView can run web extensions** since macOS 15.4 through `WKWebExtensionController`, the same extension format as Safari. So uBlock Origin Lite, Dark Reader and Bitwarden (all on Safari) are reachable. Chrome Web Store installs are not.
- **Apple Silicon for Lens Magic:** whisper.cpp and llama.cpp run on Metal, to be measured against a mid-range Windows GPU in M2. macOS 26 also ships Apple's on-device Foundation Models, a free local model with no download. Fits Lens Magic's promises.

Comparable Mac apps that prove each piece can be done: Rectangle and AeroSpace (window tiling via AX), Ice and Bartender (menu bar), Raycast and Alfred (launcher), Plash (web page as wallpaper), uBar (Dock replacement), Hammerspoon (hot keys and window control).

## Every part of Lens, mapped

Effort is agent time for one thread with parallel agents, plus Campton's checks on a real Mac. **Ports** = shared code works, small glue. **Rebuild** = same feature, new Mac back end. **Reshape** = the Mac does it differently, so Lens does too. **Drop** = not possible or pointless on a Mac.

### Shell

| Part (Windows file) | On a Mac | Verdict | Effort |
|---|---|---|---|
| Dock (`win_taskbar`, `win_windows`, `win_pin_order`) | The Mac Dock can't be removed. Lens hides it (the Dock's own auto-hide, with a long delay) and draws its Dock in a floating window, like uBar. Running apps from `NSWorkspace`, windows per app from AX. Restored exactly on quit and by Remove all Lens changes. | Rebuild | 1 to 2 wk |
| Window previews (`win_previews`) | ScreenCaptureKit thumbnails. Needs the Screen Recording switch. | Rebuild | 3 to 5 days |
| Top Bar (`win_traffic`, `win_tray`, `win_quick_settings`) | The Mac already has a menu bar at the top, and nobody can remove it. Lens Top Bar becomes **Lens in the menu bar**: Lens's own menu bar extras (Music, Volume, Magic, clock style) plus an optional slim bar under the menu bar for people who hide the system one. Other apps' tray icons can't be read without Screen Recording, so we don't mirror them. | Reshape | 1 to 2 wk |
| Quick Settings (volume, brightness, Wi-Fi, Bluetooth) | CoreAudio for volume, CoreWLAN for Wi-Fi, IOBluetooth. Built-in display brightness has no public API (Lens uses the private DisplayServices call MonitorControl uses, or hides the slider). | Rebuild | 1 wk |
| Launcher / search (`win_search`) | Spotlight index through `NSMetadataQuery`, apps from `/Applications`. The Lens hot key replaces nothing: Cmd+Space stays Spotlight, Lens offers Option+Space. | Rebuild | 3 to 5 days |
| Wallpapers + Backdrop Lab (`win_wallpaper`) | Still images: `NSWorkspace` sets them per screen. Live scenes (particle galaxy, 3D): a window that sits at desktop level, like Plash. Paused off screen and on battery. | Rebuild | 1 wk |
| Window buttons + caption paint (`win_caption_*`, `win_dwm_engine`, `win_glass`, `win_themes`) | Other apps' title bars and traffic lights can't be restyled on a Mac (no Windhawk-style hooks without disabling system protection). Lens styles its own windows only. | Drop | 0 |
| Window tiling, snap, alt-drag (`win_tiler`, `win_altdrag`, `win_rules`) | AX moves and sizes windows, a CGEventTap catches the modifier drag. Needs Accessibility. Rectangle shows the way. | Rebuild | 1 to 2 wk |
| Workspaces / desktops (`win_workspaces`, `win_sessions`) | Mac Spaces have no public API to create or switch. Lens either sends the Ctrl+arrow keys (works, can't create Spaces) or runs its own workspaces by hiding window groups (AeroSpace style). Start with the keys. | Reshape | 3 days, or 2 wk for own workspaces |
| Hot corners (`win_hotcorners`) | The Mac has hot corners built in. Lens adds its own actions on top with a mouse watcher. | Ports | 1 day |
| Global keys (`win_keyhook`, `win_summon`) | Tauri's global shortcut plugin, or a CGEventTap for anything fancier (needs Input Monitoring). | Rebuild | 2 to 3 days |
| Focus dim (`win_focus_dim`) | An overlay window behind the front app, positioned from AX. | Rebuild | 2 days |
| Notifications (`win_notifications`) | Lens can send its own. Reading other apps' notifications isn't possible on a Mac. | Reshape | 1 day |
| Media controls (`win_media`) | Since macOS 15.4 the "Now Playing" framework is locked to Apple. Lens Music controls itself fully; for other players it asks Spotify and Apple Music through AppleScript, and shows nothing for the rest. | Reshape | 3 days |
| Cursors (`win_cursors`, `win_cursor_fx`) | No public API to change the system cursor. Cursor effects inside Lens's own windows only. | Drop (mostly) | 0 |
| Desktop row + desktop icons (`win_folders`, `win_desktop_input`) | Reads `~/Desktop`, Finder still owns desktop icons. Lens's row floats at desktop level. | Rebuild | 3 to 5 days |
| Theme follow (`win_theme`) | `NSAppearance` for light/dark, the system accent colour. | Ports | 1 day |
| Explorer menus, Windhawk, shell takeover, taskbar restore (`win_shell`, `win_windhawk`, `win_taskbar` restore) | Windows only. On a Mac the matching "restore" job is putting the system Dock and menu bar back, which the Dock row above covers. | Drop | 0 |
| Start with the computer | `SMAppService` login item. | Ports | 1 day |
| Updates (`win_update`) | Tauri updater has a Mac path. Same main and stable channels, signed by the same updater key. | Ports | 2 days |
| Crash guard + change registry (`win_crash`, `win_backup`, `failsafe`) | Same idea, Mac list: Dock auto-hide state, menu bar auto-hide, wallpaper per screen, login item. A crash still restores the Dock. | Rebuild | 3 days |

### Apps and Lens Magic

| Part | On a Mac | Verdict | Effort |
|---|---|---|---|
| Lens Browser | WKWebView instead of WebView2. Rework permissions, downloads, page events, picture-in-picture (WKWebView has its own), sleeping tabs. Extensions through `WKWebExtensionController` (Safari format). Ad blocking through WebKit content rules, which should be faster than script blocking (measure in M3). Pages look like Safari, not Chrome: run the vs-Chrome test against Safari too. | Rebuild | 3 to 4 wk |
| Lens Magic (chat, Agent Space, Magic Waves, MCP bridge, CLI) | Mostly shared Rust and React. Local models run on Metal. Add Apple Foundation Models as a free built-in choice on macOS 26. Agent actions that drive other apps use AX instead of UI Automation. | Ports + rebuild agent hands | 1 to 2 wk |
| Lens Voice (wake word, whisper) | whisper.cpp with Metal. Microphone switch. | Ports | 3 days |
| Snip + OCR | ScreenCaptureKit for the capture, Apple Vision for text (replaces `Media_Ocr`). | Rebuild | 3 to 5 days |
| Music | Shared, minus Windows media session. | Ports | 2 days |
| Pets, Lens Chat, Notes, Feeds, Calculator, Timer, Clipboard | Shared web code. Clipboard history watches `NSPasteboard`. | Ports | 3 days total |
| Camera gestures | AVFoundation camera, Camera switch. Same model. | Ports | 3 days |
| Lens Mobile link | Shared protocol. Screen streaming uses ScreenCaptureKit. | Ports | 3 days |
| Cleaner, Startup manager, System monitor | Mac versions of each (caches in `~/Library`, login items, `sysinfo` crate). | Rebuild | 1 wk |
| Plugins + Lens Apps store | Shared. Plugins that call Windows features declare "Windows only" and the store hides them on a Mac. | Ports | 2 days |

## Gaps filled

- **Permissions in setup.** A Mac asks for Accessibility, Screen Recording, Input Monitoring, Microphone and Camera one at a time, each in System Settings. Setup shows one card per feature, only when the person turns that feature on, with an "Open Settings" button and a live tick when it's granted. Nothing is asked up front. Off by default still holds.
- **Reversible.** Every Mac change (Dock hidden, menu bar hidden, wallpaper, login item) goes in the change registry and Remove all Lens changes puts it back. A crash puts the Dock back.
- **Keys.** Cmd where Windows uses Ctrl, Option for Lens's own shortcuts, never steal Cmd+Space or Cmd+Tab. Key labels in the UI read ⌘ ⌥ ⌃ ⇧ on a Mac.
- **Keys in the voice guide.** `docs/VOICE_AND_STYLE.md` §2 says keys are written as Windows writes them; add a line for Mac key labels, and say whether "your PC" becomes "your Mac" through the word table.
- **Copy.** "Windows", "Explorer", "taskbar", "Start" get Mac words ("macOS", "Finder", "Dock", "Login items"). One `platform` word table in `src/i18n`, so no screen hard-codes either.
- **Look.** Same matte Lens look. On a Mac the window traffic lights sit top-left, which is where Mac people expect them. Lens Browser's top-right traffic lights move left on a Mac.
- **Multiple displays, notch and Stage Manager.** Top-level Lens windows avoid the notch area, and Lens's Dock stays out of Stage Manager's strip.
- **Intel Macs.** Ship universal. Live wallpapers and local models default to lighter settings on Intel.
- **Oldest macOS.** macOS 14 Sonoma and later (Tauri's floor is lower, but ScreenCaptureKit and the newer AX fixes want 14). Web extensions need 15.4; on 14 the Extensions pane says so.
- **Testing.** GitHub's macOS runners for builds and the Rust tests (cost 10x Linux minutes, so release and `ready` label only, DESIGN.md §9.6). A real Mac is needed for permissions, Dock hide and live wallpapers: Campton borrows or buys one (a base Mac mini is enough), or we recruit two Mac testers from the first 20.
- **Identity.** `docs/brain/IDENTITY.md` opens with "Make Windows calm, beautiful and yours". That sentence needs a Mac-friendly version before this ships (decision below).

## Design

Same Lens, Mac manners: Lens's Dock floats over the hidden system Dock, Lens lives in the menu bar instead of replacing it, Mac keys and Mac words everywhere, and the person only ever sees a permission card for the feature they just switched on. No screenshots yet: design passes happen in wave 1 with before/after shots against real macOS.

## Architecture

1. **One code base, a platform layer.** Each Windows module gets a twin behind a shared trait: `platform::windows::taskbar` and `platform::mac::dock` both expose `RunningApps`, `WindowList`, `Wallpaper` and so on. React never knows which one it's talking to.
2. **Fallbacks first.** The existing `cfg(not(windows))` stubs become the "not on this Mac yet" state, so a half-done Mac build still runs.
3. **Rust crates:** `objc2` + `objc2-app-kit` + `objc2-foundation` (AppKit), `core-graphics` (event taps, displays), `screencapturekit`, `accessibility-sys` (AX). No Swift side app unless Foundation Models needs it (it has no C API; a tiny Swift helper bundled inside the app is the fallback).
4. **Lens Browser host** splits into `browser/host_webview2.rs` and `browser/host_wkwebview.rs` behind one host trait, the biggest single piece of work.

## Waves (all after 1.0 ships)

| Wave | Scope | Done when | Agent time |
|---|---|---|---|
| **M0: it opens** | Mac CI build (universal, signed, notarized), the platform layer, every `win_*` behind its trait, Windows words swapped for the word table. Lens opens on a Mac with Dock off, browser off. | A notarized `.dmg` opens on a clean Mac without warnings. | 1 to 2 wk |
| **M1: the desk** | Dock (with system Dock hidden and restored), Lens in the menu bar, launcher, wallpapers + live scenes, Quick Settings, theme follow, permission cards in setup, change registry. | A new person sets up Lens on a Mac and gets Dock + menu bar + wallpaper, and Remove all Lens changes leaves the Mac exactly as before. | 3 to 4 wk |
| **M2: Magic** | Lens Magic, Voice, Snip + OCR, Music, Pets, Chat, gestures, store with Windows-only plugins hidden, Apple Foundation Models option. | Every Magic feature works with a local model on Apple Silicon. | 2 to 3 wk |
| **M3: Lens Browser** | WKWebView host, extensions, content-rule ad blocking, PiP, sleeping tabs, the vs-Safari and vs-Chrome speed test. | Browser passes its test suite and beats Safari on our page load set or matches it. | 3 to 4 wk |
| **M4: power tools** | Tiling and alt-drag, workspaces (keys first), focus dim, window previews, cleaner and system tools, Mobile link. | Feature parity table above is all ticked or marked Drop with a reason in the Guide. | 2 to 3 wk |
| **M5: launch** | Site, README, Guide and LENS_FOR_AGENTS.md cover both systems; Mac section on lensdesktop.com; 10 Mac testers for two weeks; feedback hub tags reports by system. | Lens for Mac 1.0 released on the stable channel. | 1 to 2 wk + test time |

**Total: about 12 to 18 weeks of agent time**, plus real-Mac testing. M0 and M1 alone give a usable Lens for Mac preview in about 5 weeks. Waves M2 and M3 can run in parallel threads once M1 lands.

## Costs

- Apple Developer Program: $99 a year (signing + notarization). Needed from M0.
- A test Mac: a base Mac mini, or tester machines.
- GitHub macOS runner minutes: release builds and `ready` PRs only.

## Decisions for Campton (before M0)

1. **Identity line.** Keep "Make Windows calm…" for Windows and add a Mac sentence, or one line for both ("Make your desktop calm, beautiful and yours")? Recommend: one line for both.
2. **Name.** "Lens for Mac" (recommended) or one product "Lens" with a Mac download.
3. **Apple account + test Mac.** Buy the developer account and a base Mac mini at M0, or rely on testers? Recommend buying both: permissions and the Dock can't be checked in the cloud.
4. **Top Bar on a Mac.** Menu bar extras only (recommended, fits the Mac), or also the slim bar under the menu bar.
5. **Workspaces.** Ctrl+arrow keys only (recommended for 1.0), or Lens's own workspaces later.

## Proof

Nothing built yet. Each wave adds its PR, tests and before/after shots here.
