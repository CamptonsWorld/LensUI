# Lens design

> **What this is.** The one place that says how Lens looks, moves and behaves, and why. Every surface (the Docks, the Top Bar, Settings, Quick settings, Search, the Launcher, Overview, Command, Magic, the Lens apps and the native Win32 overlays) follows it, so Lens feels like one calm desktop instead of a pile of features.
>
> **How to read it.** Start with §1, the ten principles: they decide every case this document doesn't spell out. §2 to §7 are the rules for each part, and §8 is the check before you ship. Mission, brand and the promises Lens keeps are in [`docs/brain/IDENTITY.md`](docs/brain/IDENTITY.md); where the two disagree, IDENTITY wins and this file gets fixed. Agents also obey [`AGENTS.md`](AGENTS.md). How Lens sounds, and the style every page keeps, is [`docs/VOICE_AND_STYLE.md`](docs/VOICE_AND_STYLE.md).
>
> **How to change it.** Change this file in the same PR as the decision or the code that sets a new rule. Keep section numbers stable: code and tests cite them (`§3.7`, `§4.1`, `§5.0`–`§5.5`).

## Contents

1. [Principles](#1-principles)
2. [Look: colour, type, icons](#2-look-colour-type-icons)
3. [Surfaces and geometry](#3-surfaces-and-geometry)
4. [Controls](#4-controls) (§4.3 Simple and Advanced)
5. [Motion & Feel](#5-motion--feel)
6. [Many displays](#6-many-displays)
7. [Words](#7-words)
8. [Before you ship](#8-before-you-ship)
9. [Quality assurance: every merge, every update](#9-quality-assurance-every-merge-every-update)
10. [Feature test pass](#10-feature-test-pass)

---

## 1. Principles

Twelve rules. When a case isn't covered below, the principle decides it. Each one has a line that says what it never allows, because that is where bugs and drift come from.

**P1. One desktop, one language.** The same row, chip, slider, close button, press and glide everywhere, from the Dock to the smallest Lens app. *Never* a new control style for one feature.

**P2. Calm by default.** Matte monochrome chrome; colour is earned (§2.1); badges and motion only when something needs you. *Never* counters, pulses or colour for their own sake.

**P3. Things open where you invoked them.** Whatever you open appears on the display you opened it from: the Dock you clicked, the bar you clicked, the window whose button you pressed, the display your pointer is on when you press a key. *Never* on the main display because that is where it was last time, or where it happened to be built (§6.1).

**P4. Every display obeys your rules.** A setting applies to the Dock, bars and pop-outs on every display, the same way. Each display's Dock hides, reveals, magnifies and opens pop-outs by your rules on its own edge. *Never* a setting that quietly works on the main display only (§6.3).

**P5. Everything comes from somewhere, as one shape.** A pop-out grows from the button that opened it and goes back there; a flyout off a bar or Dock is one shape with it, with no seam. *Never* a panel that appears from nowhere or floats beside the thing it belongs to (§3.1, §5.3).

**P6. Light to look at, weighty to touch.** Lens looks quiet, and every press has weight: it sinks, holds and springs back (§5.1). *Never* a dead click, a flat colour flash or a hover that scales.

**P7. Show, then ask; undo everything.** Preview what a change will do, offer one main button, and put Undo next to the result. Changes to Windows are reversible from Remove all. *Never* apply on hover, three equal buttons, or a one-way change.

**P8. Simple first, depth on demand.** The first screen shows what most people need, as visual cards; the rest is one step away under **More options** on the same page, and Advanced is that page with More options already open (§4.3). *Never* every option at once, and never an option that only exists in one mode.

**P9. Robust by construction.** One owner for each piece of state, checked against the real window, with timeouts and fallbacks. An event every window hears is filtered by who owns it (§6.4). *Never* two flags that can disagree, or a "should never happen" branch.

**P10. Native on Windows, measured not guessed.** Honour Windows' light/dark, accent, scaling, focus and keys; the Taskbar style sits at Windows proportions. Quality is proved by rigs (parity, goldens, perf, failsafe, real-Windows E2E), not by "looks fine here". *Never* steal focus, fight the OS, or ship a look nobody measured.

**P11. The Lens mark is always hero quality.** Wherever Lens shows its own logo as a mark, it is the website hero's master art (`docs/brand/lens-logo.svg`, drawn by `LensMark`, `src/presence/LensMark.tsx`): silver bezel, rainbow nebula and stars, as vector, at every size and scale (Campton 2026-12-05). *Never* a blurry bitmap, a CSS look-alike or a cheaper redraw standing in for the logo; if the art can't be read at a size, the place gets a bigger mark, not a worse one (§2.4).

**P12. Hidden stays hidden, with a way back.** Anything a person hides, folds, dismisses or removes stays that way across the next song, the next open, a restart and an update, and has a way back that is easy to find: a small key in the same spot, the right-click menu of the thing that owned it, and a "Hidden for now · Show it" line on its Settings page (Campton 2026-12-08). *Never* a thing that pops back by itself, and never a hide with no way back.

---

## 2. Look: colour, type, icons

### 2.1 Colour

- **Obsidian monochrome chrome.** Lens's own surfaces are near-black (`#09090b`) or near-white (`#fafafa`) with hairline borders (`rgb(255 255 255 / 0.08–0.14)` on dark). Matte, not glossy: depth comes from a faint top highlight and a hairline, never from glare, heavy gradients or neon.
- **Colour is earned.** It appears only in:
  1. Full-colour application icons in the Dock. **Never** strip colour or apply monochrome filters to app icons.
  2. The person's accent (the Color Wheel, or the Windows accent), only on things that are **on or selected**: switch tracks, the mark under a running app, focus rings, slider and meter fills, selected chips and tabs, the one primary button of a card or step, a soft wash on the selected row, and selected text (`::selection`, the accent with its readable ink). How much is the **Accent strength** setting (Subtle · Balanced · Vivid, default Balanced). Surfaces, text and resting controls stay monochrome, and a white, black or grey accent shows no colour at all. Always through the accent tokens (§4.1), never the raw `--lens-accent`.
  3. Minimal semantic accents on active quick-control tiles and fill bars (Volume blue `#60A5FA`, Night Mode amber `#FBBF24`, Audio cyan `#38BDF8`, Power emerald `#34D399`), and semantic meaning (attention, danger).
  4. Window buttons (**Yellow `#FEBC2E` · Green `#28C840` · Red `#FF5F57`** by default, §3.5).
  5. The Lens cloud, the one rainbow moment (the orb, Lens Magic's presence; `src/styles/lens-cloud.css`). It billows; it never spins or flips.
- **Materials.** Obsidian, the default, is matte: depth from luminance steps and hairlines. A theme may choose another material for its chrome: a Dock finish (Matte, Paper, Saddle, Slate…, §3.9) or **Liquid Glass** (the **Liquid** finish in the app, Campton 2026-12-08), which paints a pre-blurred still of the wallpaper behind the surface with a static rim and highlight, so there is no live blur and no per-frame cost. Every material keeps a tinted base that holds text at 4.5:1 over any wallpaper (Liquid aims for 4.7:1 on panels; with no wallpaper still its tint goes to 90–100 %, so §3.9's solid base still holds), and Liquid Glass falls back to matte when Windows transparency effects are off, the person asks for reduced transparency, high contrast or forced colours are on, or no wallpaper still exists. Spec: [`docs/LIQUID_GLASS.md`](docs/LIQUID_GLASS.md). Live `backdrop-filter` stays out of new code (§5.4).
- **Themes change colour and material, not layout.** Switching theme never moves or resizes anything. Where the Dock and Top Bar sit is a separate choice, the **Layout** (Lens, Mac-style, Windows-style, Classic Windows, Linux-style, Linux panel): picking one may move them, it is previewed before it applies, and it has Undo. A theme that imitates a system (classic Windows, macOS, a Linux desktop) must be true to it in colour, type, window buttons and material, and may *offer* its matching layout as one click with preview and Undo, never apply it by itself. Spec: [`docs/DESKTOP_LAYOUTS.md`](docs/DESKTOP_LAYOUTS.md).
- **Zero visual clutter.** Never wrap a standalone utility icon in a pill or a double border. Bold white icons sit directly on the surface.

### 2.2 Typography

- **Family:** `"Arial Rounded MT Bold"`, `"Arial Rounded"`, `"Segoe UI Variable"`, `system-ui`, `sans-serif`.
- **Numbers never jitter:** clocks, percentages, pixel readouts and meters use `font-variant-numeric: tabular-nums`.
- **Hierarchy:**
  - Surface title: `13px`, weight `600`, `#fafafa`.
  - Section label: `11px`, uppercase or semibold, `#a1a1aa`, `letter-spacing: 0.04em`.
  - Body and control label: `12px–12.5px`, weight `500–600`, `#fafafa`.
  - Metadata and subtext: `10.5px–11px`, `#71717a`.
- Strong type and spacing replace boxes, lines and labels.

### 2.3 Icons

- Lucide-style line icons with bold strokes (`2–2.6`); no bubble around a standalone utility icon.
- Icon chips (26 px, 8 px radius, matte fill and hairline) only where an icon names a control (Quick settings tiles); filled with the accent when that control is on.
- Lens's own app icons are one set with one look (§3.7). Third-party app icons are never touched.

### 2.4 Lens Magic's mark

- **The logo itself is the hero art (P11).** A brand mark (the Top Bar's orb button, the Dashboard's rail, a window's corner, About) uses `LensMark`; the Top Bar orb switched to it on 2026-12-06 because the live orb looked off beside the hero art (Campton). The live `lens-cloud` orb stays only where the orb is Lens Magic's animated face (Lens Magic's header and presence); it must match the hero art's quality at its size.
- **Always the full-fidelity orb, never a low snapshot (2026-12-05, Campton).** Every place the Lens orb appears as a picture (setup, a welcome, a tour, a preview, a new tab page, a store card) shows the full hero art at its real resolution (`LensLogo` above 48 px draws `docs/brand/lens-logo.svg`; `LensMark` elsewhere), never a flat `lens-cloud` stand-in, a downscaled bitmap or a cropped screenshot. A small preview of a screen uses the same vector mark at its small size.
- **Lens Magic wears the Lens orb, never a stock AI bubble.** Wherever the UI says "this is Lens Magic" (a panel header, a method tile, an empty state, an intro card) it shows the orb through `LensOrb` (`src/presence/LensOrb.tsx`, the crisp `lens-cloud.css` orb). 24 px and under it takes the small pose by itself; big marks add `is-hero` for the thicker bezel.
- **No coloured bubble with a white sparkle inside.** No round, gradient-filled disc or tile around a glyph, for Magic or anything else; `magicMark.test.ts` fails on one. A sparkle *glyph* is fine as the icon of a text button ("Suggest folders", "Summarise"), drawn like any other Lucide icon (§2.3).
- **Done and success states** are a matte disc with the semantic colour on the glyph (emerald check), not a glossy green bubble.

---

## 3. Surfaces and geometry

### 3.1 One shape, flush flow-outs

- A pop-out anchored to the Top Bar (Quick settings, Search) attaches **flush at `0px`** beneath it (`border-top: none`, `border-right: none`, `border-radius: 0 0 0 var(--lens-radius)`). A pop-out off a Dock joins that Dock's pill the same way, on whichever display the Dock is (§6.2). No floating gap, no double edge, rounded only on the outer corners.
- Every pop-out has the same small × (top-right) and closes on `Escape` and on a click outside.
- Nothing a see-through window draws may reach its edge: leave room for the shadow, turn off the frame Windows adds (`"shadow": false`), and let clicks through where nothing is drawn (`app/notices.rs`, Campton 2026-12-22).
- Pop-outs exclude each other: opening Search closes Quick settings, and the other way round.
- Window roundness `0–20px` (`8px` default, matching Windows 11); window opacity `40–100 %`. Hit targets at least `32px`.

### 3.2 Top Bar

- **Left:** the virtual desktops switcher (`<` · `Desktops` · `>` · `+`).
- **Centre:** the active window's title (`App — Title`).
- **Right:**
  - The **search capsule**: no `"Search..."` placeholder, a subtle recessed glass rim and a bold white magnifier (`strokeWidth: 2.55`), widening on focus (`132px → 216px`) and streaming results into the flush Search pop-out.
  - **Free-floating system icons** (`Wi-Fi`, `Volume`, `Gear`): no pill around them, white strokes `2.55–2.6` at `16px`. Hover brightens the icon and adds a soft halo; each opens its own flush area: Wi-Fi → Wi-Fi & Network; Volume → Sound & Mixer (master, per-app mixer, devices); Gear → Quick settings.
  - **Clock:** tabular date and time (`Sat, Nov 21 · 03:30 PM`).
- **Auto-hide on overlap** is on by default; the bar stays while Search or Quick settings is open.
- **The camera chip.** Whenever Lens has the camera open (camera gestures), a chip with the camera glyph sits in the Top Bar; its dot is red, the one semantic colour, because the camera is on. Awake, it turns to full-strength text; after a pause it spells out what a hand can do ("Up: Overview · Left, right: desktops"); it names each gesture as it lands and shows the level while a pinch slides the volume. No glow, no pulse, and its text changes without animating layout. One click opens Settings › Lens Mobile. It is never hidden while the camera is on ([plans/gestures.md](docs/plans/gestures.md)).

### 3.3 Quick settings

- One right-aligned flow-out with a flick switcher at the top (`Quick` · `Theme` · `All`): quick toggles, Volume and Brightness fill bars, the Night Mode card and the per-app mixer; every theme and desktop control without leaving the flow-out; and the Windows Settings grid with live CPU, RAM and uptime.
- Flick by clicking a segment, the scroll wheel over the switcher, a horizontal drag, or `ArrowLeft` / `ArrowRight`.

### 3.4 The Dock

- Grounded to its edge (`0px` margin by default) with soft rounded pill geometry, on every display that has one (§6.3).
- **Auto-fit:** icon and gap sizes scale so any number of pinned and running apps fit without overflowing.
- **No dip:** icons magnify on hover with a neighbour wave, stay up on press (**never dip downward**) and animate up from themselves when launching. Dock icons press **medium** on click only; magnification is the Dock's own system (§5.5).
- **One slot per app:** a running app shows on its pinned slot (no duplicates), with an instance mark and a full right-click menu.
- **Its pop-outs are its own:** Settings and Quick settings opened from a Dock join that Dock's pill and belong to it (§6.4).
- **Never on top of a desktop icon:** an icon the Dock or a Top Bar covers moves to the nearest free spot on its own display, and goes back where the person had it when the bar moves, the setting (Desktop drawer › "Keep icons clear of the Dock", off by default so the person's own layout is never touched unasked) is turned off, or Lens quits. Only covered icons move, never onto another icon or another display; an icon the person moves afterwards is theirs. `src-tauri/src/icon_room/`, docs/features/icon-room.md.

### 3.5 Window Controls (Traffic Lights)
- Default order: **Yellow (Minimize) · Green (Maximize) · Red (Close)**, left-to-right. Options: Green · Yellow · Red, and Red · Yellow · Green (Mac). Buttons sit directly on the title bar, never on a strip of their own (#80).
- Proportions: `11.5px–12px` diameter (`5.75px` radius) with `20px` center-to-center spacing (`8px` gap), scaled per-monitor by DPI, matching Control Center's own traffic lights.
- **Lens Browser draws its own** (2026-12-03, Campton: "traffic icons and a unified header window", then "move the traffic icons to the right side"): by default it has no Windows title bar; Lens's buttons sit top-right, in the Window Buttons style and order, at the end of whichever row owns that corner (the toolbar, the tab strip, the side panel's tabs or a right-hand sidebar), and that row is the drag area. Make it yours › Window can bring the Windows title bar back. `src/browser/windowFrame.ts`, `browser::host::apply_frame`.
- **Every frameless Lens window can be moved and closed.** Its top row is the drag area and carries the traffic lights (Lens Browser above; Lens Music since 2026-12-04, `TitleBar` in `src/music/NowPlaying.tsx`). A frameless window with no drag row and no visible Close is a bug.
- Rendered natively on Lens windows and across **all visible third-party Windows apps** via the Multi-Window Z-Ordered Win32 Caption Pool (`win_caption_engine.rs`) with occlusion-safe titlebar pixel matching and true per-window Z-order (no bleed-through).

### 3.6 Settings and first-run setup

- **One Settings window, four groups** (`src/settings/registry.ts`, the single list that the sidebar, search and Command all read): **Quick** (Quick settings), **Lens** (Appearance, Dock & Bar, Desktop, Windows & Keys, Lens Magic, Music, Lens Mobile, Lens Apps), **Windows** (Display, Sound, Network & Bluetooth, Power & Battery, Apps & Startup, Storage, Focus & Notifications, Privacy & Security, Update, Time & Language, Accessibility, Gaming) and **Status** (System & Tasks, Help & Feedback). Labels are plain words a person would search for; every section carries search keywords.
- **Simple and Advanced** are one pill at the top of the sidebar and the same pages, not two apps (§4.3, [`docs/SETTINGS_SIMPLE.md`](docs/SETTINGS_SIMPLE.md)).
- **Appearance** opens on the current theme as a live preview, then *Choose a theme* (recommended looks, "All themes" with search and filters), then *Customise* sections that show a one-line summary when closed. The Dock's look (style, material and rim) is picked right under the current theme, in Simple too, with the same cards as Dock & Bar (`src/dock/DockStylePicker.tsx`, `DockFinishPicker.tsx`); the Dock's size, hiding, edge and the other shell options live in Dock & Bar.
- **Setup** is full-screen slides in its own window ([`docs/SETUP.md`](docs/SETUP.md)): it opens on first launch and once per new version, every choice is a draft until **Finish**, **Skip setup** is always one click (top right) and writes only that it was seen, Back always works and Esc leaves. A colour look never changes the Dock. **Make your desktop** (`src/setup/DesktopStudio.tsx`) walks Dock, Finish, Position, Wallpaper, Top Bar, Desktop icons and Widgets with live previews. Setup reopens from Help & Feedback or by typing **setup** in Command.

### 3.7 Lens's Own App Icons
- **One set, one source:** every Lens app that shows up *as an app* (Dock pins, Lens Apps, Search, Command, the core-app title bar, the website's demo desks) draws its icon from `src/icons/lensApps.ts`; the Rust Dock-pin icons (`src-tauri/src/coreapps/mod.rs`) and the site (`tools/site/lib/icons.mjs`) use the same tile and glyphs, and a test keeps them identical.
- **The look:** a bold white glyph (`#FAFAFA`, stroke `2.5` on a 24 px grid, round caps and joins, one idea per icon) on a plain matte tile (`#18181B`, 15/64 corner radius) with one faint `10 %` white hairline. **No effects:** no gradient, glow, shadow, inner highlight, filter, colour or per-app tint. Icons must stay distinct at 16–24 px.
- **Every theme, same tile:** the dark tile is kept on light themes too. On a dark dock the hairline separates it; on a light dock the tile itself is the edge (~15:1), and the glyph is ~17:1 on the tile either way. A light tile would vanish into a light dock (~1.1:1).
- **Lens Browser is the one exception:** it keeps the Lens logo (a silver lens with the colour inside), drawn flat on the same tile so it stays crisp at icon sizes: solid ring, soft colour, no turbulence, blur, drop shadow, stars or pinstripe rims.
- **The full rainbow logo is for brand moments only** (site hero and logo, About, installer, tray, the Lens orb): never as an app icon.
- **Third-party app icons are untouched:** full colour, never filtered (§2.1).

### 3.8 Where Lens Magic and Lens Browser live

- **Lens Magic has three doors, and only three:** the **Lens orb on the Top Bar** (since
  2026-12-04 it sits at the far left: a click opens Lens Browser, where Magic lives; a right-click
  opens the Lens menu, which has Ask Lens; docs/plans/lens-menu.md), its **keyboard
  shortcut**, and **inside Lens Browser**. The Dock never carries a Magic button, sparkle or drop
  target of its own (removed 2026-12-02 at Campton's ask: "It's supposed to just be the orb at the
  top or through a key command or within the browsers"). Ask in the Dock's search field (Tab) and
  the per-app Magic row in a Dock icon's right-click menu stay, because they are not icons on the
  Dock. A new Magic feature joins one of the three doors instead of adding a fourth.
  The one named exception (Campton, 2026-12-03): when a desktop pet is set to show what Lens Magic
  is doing, the pet's own click menu offers **Ask Lens Magic** (`docs/PETS.md`, `docs/plans/pets.md` D1).
  The pet is Magic's body, not a button on the Dock.
- **Lens Browser is Lens's core surface, and the orb opens it** (Campton, 2026-12-06): a click on
  the Lens orb opens Lens Browser whether or not it is Windows' default browser, and its new tab
  page carries the widgets. **Home is Lens Browser's new tab; the old Dashboard window is
  retired** (Campton, 2026-12-06): every way that used to open the Dashboard (Magic Start,
  Command's `/dashboard`, the desktop widgets) opens Lens Browser on its new tab instead, and no
  setting brings the old window back. A second click on the orb, with Lens Browser in front,
  sucks it back into the orb (its clip shrinks to a dot at the orb, speeding up as it goes; tabs
  kept), and the next click brings it out of the orb the same way: it leaves the way it came
  (Campton, 2026-12-06, `src-tauri/src/browser/orb_motion.rs`). A right-click on the orb always
  opens the Lens menu.
- **Lens Browser is one click away from the first minute:**
  - the **Lens orb** on the Top Bar (above);
  - a **Dock pin** (`lens-surface:browser`, `src/dock/browserPin.ts`, `coreapps::BROWSER_PIN`),
    first in the row on new installs, and added once to existing Docks by the config v6 migration
    (`win_backup.rs`). It is an ordinary pin: it can be moved or unpinned, and an unpinned one never
    comes back. Lens's own windows never appear in the running-window list, so the pin lights its
    running mark from Lens Browser's state event (`open`);
  - a **Start menu** shortcut ("Lens Browser", every install and update) and a **desktop** shortcut
    (fresh installs only), both running `lens-ui.exe --open-browser`
    (`src-tauri/windows/hooks.nsh`). The uninstaller removes them; the installer smoke test checks
    both ways. The MSI has neither, so the Dock pin is its way in;
  - the first-run welcome, which still opens Lens Browser once after setup.

- **Lens Magic's work has one home: the Agent Space** (`src/lensmagic/agent/AgentSpace.tsx`,
  plan in `docs/plans/agent-space.md`). Any run with steps (a routine, a desktop ask, a Lens Browser
  task) shows its goal, steps, the one "Needs your OK", the answer and who answered in that one
  contained column, with Pause and Stop always in its header. Never draw an agent's steps, chips or
  approvals loose over a page or in a second timeline. Skins (Matte, Workroom) change paint, never
  layout.

### 3.9 Flyouts wear the Dock's style
- **One set.** The Dock's finish (`dock.finish`, the material) and rim (`dock.edge`) are not only the Dock's: every menu and flyout of the desktop wears them too. The Top Bar, Quick settings (from the bar or the Dock), the launcher, search, the widget drawer, the desktop drawer and its tab, Overview, notifications, Lens Mini, the edge shelf, Magic at the pointer, Magic Search, the selection bar, Lens Magic, Magic Start, the size flyout, and the Dock's own menus and previews. Pick Saddle and the whole desktop is stitched leather; pick Paper and every flyout is paper.
- **How.** In the desktop's own windows (`FINISH_SURFACES`, `src/shell/flyoutFinish.ts`) `<body>` carries the finish classes, so every flyout inherits the finish's tokens from `src/dock/finishes.css`, and `src/styles/flyoutFinish.css` paints the panels. A new flyout joins the list there, in every rule (a test keeps the lists equal). Selectors are spelled out one per flyout, never a trailing `:is()`: Chromium can't bucket that by class, so with `<body>` matching, every element of the window would test it (it cost the Dock half its frame rate).
- **Panels and menus.** Flyouts joined to a bar, the Dock or a screen edge take the material and the rim but keep their own per-side borders, so they still meet flush (§3.1). Free-floating cards and menus also take the plate's border and inner line (stitching, inlay).
- **Readable on every finish.** Every flyout sits on a solid base under the material, never a see-through panel, so text is readable over any wallpaper; no backdrop blur. A material that keeps its colour in every theme (Paper, Sky, Oak, Porcelain; Slate, Navy, Neon, Saddle) brings its own text, hairline and card tokens (light cards on Paper in a dark theme, dark cards on Saddle in a light one; mid-tone materials get a light scrim on flyouts only), and the accent is re-fitted to it with the same contrast rules as a theme (§4.1), so a white switch never sits on Paper.
- **The theme still decides with Classic.** Classic and Bare change nothing (new installs start on Matte, a quiet plate in the theme's colours): flyouts keep the theme's look, and a theme look (`docs/THEME_LOOKS.md`) keeps its own panels. Any other finish wins over a look's panels, the same rule as the Dock plate.
- **Settings too.** Settings is the Dock gear's pop-out and sits joined to the Dock, so it wears the same finish and rim on the window itself, and the Dock keeps its finish while Settings is joined to it: the Dock and its pop-out read as one piece. A finish preview inside Settings (Dock & Bar, the finish picker) takes the theme's own tokens back, so each still shows its own finish. Setup, the other Lens apps and full-screen views (Now Playing, Arcade, Snip) keep their own designs.
- **Under a theme look** the default Matte defers to the look's own panels, as the Dock and Top Bar do; a material the person picks still wins.
- **Live.** Changing the finish or rim in Settings repaints every open flyout at once, in every window, with no restart.
- **Proof.** `node tools/parity/finishes/surfaces.mjs` renders every flyout in every finish, in a dark and a light theme, and audits every visible line of text against the pixels behind it (4.5:1, 3:1 for large text, or no worse than Classic); `tools/visual` holds goldens for a light and a dark material and a rim.

---

## 4. Controls

| Control | Component | Rules |
|---|---|---|
| **Fill Bar** | `PillFillBar` | Rounded-rectangle track with vibrant fill, crisp `4×20px` thumb handle, `pointer`/`grabbing` cursor, click + drag + non-passive mouse-wheel support. **Never** use a "dot on a thin line" slider. |
| **Rotary Knob** | `RotaryDial` | `88px` brushed-metal tactile dial with non-passive mouse-wheel, vertical drag, and double-click reset. |
| **Color Wheel** | `ColorWheel` | Outer Hue Ring + inner `68×68` SV Square with a live `18px` zoomed color circle loupe (**never** a crosshair) and 8 curated swatches. |
| **Toggle Switch** | Pill | `38×21px` capsule; active track `--lens-accent-ui` with a `--lens-on-accent-ui` knob (`#fafafa` / `#09090b` when the accent has no colour; `#FBBF24` with a dark knob for Night Mode), smooth `cubic-bezier(0.22, 1, 0.36, 1)` slide. |
| **Scroll bar** | `src/styles/global.css` | A thin see-through bar with no track and no arrows. Never set `scrollbar-width` (but `none`, for a strip with another way to scroll) or `scrollbar-color`: with either, the engine draws its own white bar with arrows. Pictures from tests hide every scroll bar, so look at one on a PC. |
| **Tooltips** | custom pills | `aria-label` for meaning; a custom Obsidian pill only where a label helps. **Never** a native `title="..."` tooltip. |

### 4.1 Accent tokens

Computed per window by `src/themes/accentTokens.ts` from the accent, the surfaces the pack paints and the Accent strength; the defaults in `tokens.css` are the monochrome look. Every pair is readable by construction and checked for every pack and the whole colour wheel (`fableSettings.test.tsx`).

| Token | Use | Guarantee |
|---|---|---|
| `--lens-accent-ui` / `--lens-on-accent-ui` | switch tracks, running marks, meter and slider fills, focus rings (`--lens-focus-ring`); the knob or glyph on them | ≥ 3:1 on the surface and on cards; ≥ 4.5:1 for the ink on it |
| `--lens-accent-fill` / `--lens-on-accent-fill` | selected chips, segments and tabs, primary buttons (Balanced and Vivid; ink at Subtle) | ≥ 4.5:1 text on fill |
| `--lens-accent-wash`, `--lens-accent-edge`, `--lens-accent-hover` | percentages for `color-mix(in srgb, var(--lens-accent-ui) <pct>, <plain value>)`: a selected row, a selected card's hairline, a hover (Vivid) | wash capped so body and secondary text stay ≥ 4.5:1 |

Rules: never pair an accent fill with `--lens-on-fg`; never key a selector on the accent or its strength (values only, so a theme switch costs nothing more); a plain filled button (`.cc-btn`) stays ink, and only the one main action is `-primary`.

A subtree that paints its own accent or scheme computes its own tokens and writes all of them on its root, so none leak in from the window: `useScopedAccent(look, plain)` (`src/themes/useScopedAccent.ts`, `scopedAccentVariables`) at the theme's strength and High contrast. Lens Browser does this for "Make it yours" (`src/browser/accentLook.ts`), Lens Music for the artwork tint on Now Playing and Immersive (`tintLook` in `src/music/tint.ts`); "Theme follows music" re-derives the window's tokens on every step of its fade (`followAccent`). The artwork colour feeds the tokens; it never bypasses them.

### 4.2 Buttons are raised keys, inputs are recessed pills

2026-12-04, Campton: buttons should have "our new aesthetic feel". Every Lens button and text field follows this; `src/styles/raised.css` (imported once in `main.tsx`) is the shared version, so use its classes rather than drawing your own.

| | Class | Looks like | Pressed / on |
|---|---|---|---|
| **Button** | `.lens-raised` | A solid matte key one step above its surface: opaque fill (never see-through), 1px edge, a faint top highlight and a 1px shadow under the bottom edge. Rounded pill, 36px (28px with `.is-small`), 13px semibold label, icon 15px. | The press system sinks it (§5.2): the raised shadow turns into an inner shade and it scales in. Declare `data-weight`, nothing more. |
| **Icon button** | `.lens-raised.is-icon` | The same key, round. Give it an `aria-label`. | Same. |
| **Main action** | `.is-primary` | The accent fill (`--lens-accent-fill` / `--lens-on-accent-fill`, monochrome ink by default). One per view. | Same. |
| **Toggle** | `aria-pressed="true"` or `.is-on` | | Stays pressed in (inner shade, a step darker) with its icon in `--lens-accent-ui`, so on and off read by shape as well as colour. |
| **Quiet** | `.is-quiet` | No fill at rest; raises on hover. For dense rows of secondary actions (a player bar, a toolbar). | Toggles still show pressed in. |
| **Pane key** | `.lens-key` | The look of the picked row in a left pane (the Dashboard rail, Lens Browser's sidebar), and the standard for action buttons and tiles inside a page: Get, Add, Update, Turn on, Browse tiles, cards you press. Solid face one step above the surface (`--lens-key-face`), hairline, faint top highlight, 1px lip (`--lens-key-lift`), a 10-12px corner rather than a pill, full-strength bold text (Campton 2026-12-05: "the same design type as the left side pane options"). The store wears it through `src/apps/keys.css`. | The press system sinks it. The one main state (an installed app's Open, a plugin that is on) keeps the accent fill on the same shape. |
| **Input** | `.lens-pill-input` | The opposite of a button: a dark rounded pill recessed into the surface (inner shadow along the top), 36px / 28px. Text fields, selects and search boxes. | Focus ring only. |

Rules:

- A button never looks like a field and a field never looks like a button: raised means press, recessed means type.
- Labels beat icons where there is room: "Add to Shelf" over a lone "…" menu, "Sleep timer" over a moon. A row of icons only where the icon is universal (play, skip, shuffle, repeat).
- Tokens only. The colours resolve on each control from `--lens-ink`, `--lens-fg` and `--lens-bg-elevated`, so a surface that paints itself dark on a light pack (Lens Music) sets those on its root and gets matching buttons; it can tune `--lens-raised-bg`, `--lens-raised-bg-hover` and `--lens-input-bg` there too.
- Disabled: 40 % and no shadow (§5.2). Focus: the shared focus ring.
- Retire one-off button styles as you touch a surface; Lens Music was first (`src/music/NowPlaying.tsx`).

### 4.3 Simple and Advanced

How every settings page, and any surface with more than a handful of options, is laid out (P8). Decided in [`docs/SETTINGS_SIMPLE.md`](docs/SETTINGS_SIMPLE.md) (concept B); these are the rules that apply it everywhere.

**The layout, top to bottom:**

1. **Hero:** what this page is about, shown as the real thing (a live preview, a mini Dock, the current theme), not a sentence about it.
2. **Cards:** four to six visual cards for the choices most people make in their first week. Each card shows its effect (a swatch, a diagram, a moving illustration) and changes one thing.
3. **More options · Show ⌄:** one row. Opening it reveals the rest of the page in place, with a fade and slide (transform and opacity only); nothing above it moves. The page's **Reset** lives in this row once it's open.
4. **Advanced** is the same page with More options already open. Nothing exists only in Advanced, and nothing exists only in Simple.

**What earns a place in Simple (all four):**

- Most people would change it in their first week.
- Its effect can be shown, not just described.
- It is safe: it doesn't change Windows, write outside Lens, listen, or cost battery without saying so on the card.
- Its words need no explanation ("Dock size", not "Magnification curve").

Everything else goes under More options. A control with more than five states, a number to type, a list to manage, a key, a path, a model name or an expert term is Advanced by default.

**Rules:**

- **One choice per card, one main button per page.** A card that needs a paragraph is two cards or belongs under More options.
- **Search finds everything.** In Simple, a result that lives under More options carries an **Advanced** tag; opening it opens More options at that section. Deep links and Command ("Lens, show advanced settings") do the same.
- **Folded pages still open.** Simple's sidebar shows the essentials and folds the rest under **··· More (N pages)**; a folded page opened from search or a link still shows.
- **Defaults:** a new person starts in Simple; an existing person keeps what they had so nothing disappears. The choice is stored once (`settingsMode`) and offered once with a dismissible chip.
- **Simplify by moving, not removing.** Making a page simpler moves options under More options; it never deletes a setting someone relies on. A setting that is removed gets a migration and a line in the changelog.
- **The same rule outside Settings:** a flyout, sheet or app with many options shows its essentials and one "More" step (Lens Browser's settings, Lens Magic's sheet, Backdrop Lab's controls).
- **Checked by** the visual-aid audit in `docs/SETTINGS_SIMPLE.md` and `src/__tests__/settings-simple.test.ts`: every Simple card has a visual, and every Advanced result is reachable from Simple search.

---

## 5. Motion & Feel

The motion tokens live in `src/styles/motion.css` and `src/ui/motion/tokens.ts`. Use them, never raw values (the `polishGuardrails` and `motionOpenClose` tests and `bun run lint:motion` enforce this).

### 5.0 Open and close: smooth is a must

**Every animation in Lens is smooth. This is a design must, not a polish item:** a surface that snaps open or snaps shut is a bug, the same as a wrong colour. On 2026-12-01 the Desktop drawer, and with it most pop-outs, menus and toasts, opened in 140–200 ms on a curve that covered ~70 % of the distance in the first quarter of the time, and closed on a curve that hit the end at full speed. Both read as a snap. The rules below replace that.

| Token | Value | Use for |
|---|---|---|
| `--lens-ease-open` | a sampled spring (stiffness 520, damping 37: ~1 % overshoot, 90 % there in about 130 ms) as `linear()` | **every** opening: pop-outs, flyouts, drawers, panels, dialogs, menus, toasts, tooltips, rows arriving, content swaps, the Dock and Top Bar sliding back in |
| `--lens-dur-open` | 360 ms (the spring's full settle) | panels and pop-outs: Quick settings, Search, Settings, the Desktop drawer, Magic, Command, the Guide, dialogs |
| `--lens-dur-pop` | 260 ms | small things: menus, toasts, tooltips, hover cards, list rows, page and step swaps, auto-hide reveal |
| `--lens-ease-close` | `cubic-bezier(0.4, 0, 0.2, 1)` | every closing: starts softly, lands softly, never ends at full speed |
| `--lens-dur-close` | 200 ms | panels and pop-outs closing, the Dock and Top Bar hiding |
| `--lens-ease-exit` / `--lens-dur-exit` | the same soft curve / 150 ms | small things leaving (a toast, a row, a menu) |

Rules:

1. **Open on the spring, close softly.** Opening uses `--lens-ease-open`; closing uses `--lens-ease-close` (or `--lens-ease-exit` for small things). In code, `glideIn` / `growFrom` / `staggerIn` / `swapIn` already do this and `glideOut` / `returnTo` close softly; in CSS, the shared `.lens-glide-*`, `.lens-enter` / `.lens-exit` and `data-swap` classes do. Use them before writing a keyframe.
2. **Responsive, not sluggish.** The spring is 90 % of the way there in about 130 ms, so a surface is readable almost at once and the rest is a soft landing. Nothing opens slower than 400 ms or closes slower than 250 ms, except the signature moments in §5.3 (setup Done, Immersive, the first-run tour).
3. **Closing is quicker than opening,** and always reaches a finished, see-through frame before a window hides (`useSurfaceTransition` reports when the exit is done).
   - **Leave the way you came (2026-12-06, Campton).** Whatever slid, grew or faded in goes back out the same way, however it closes: a click, Escape, or the pointer moving away from a hover preview or flyout. It stays on screen until its exit finishes and only then unmounts; it never vanishes on the frame it was told to go. Hovering back while it leaves reverses it from where it is (rule 6). The Lens Browser's floating pane is the reference: it slides out to the left on `--lens-ease-close`.
4. **Small moves.** Things open from 6–12 px away and from `--lens-enter-scale` (0.96), never from scale 0 and never from far off screen. The spring's overshoot is then a fraction of a pixel: it reads as weight, never as a bounce.
5. **One curve per kind of moment.** State changes (a hover, a colour, a selected tab) stay on `--lens-ease-out` with `--lens-dur-fast`; moving something across the screen uses `--lens-ease-in-out`; `--lens-ease-spring` stays for the release of a press (§5.2). Don't invent a curve for one surface.
6. **Interruptible.** Reopening while closing reverses from where it is (§5.3); rapid toggling never queues.
7. **Off the main thread, GPU only.** Animate `transform` and `opacity` (colours for state). Use CSS transitions and keyframes or the Web Animations API through `glide()`, which run on the compositor; never a JavaScript animation loop, a timer standing in for an animation, or a layout property (`width`, `height`, `top`, `left`, `margin`, `padding`). Never resize a native window while its page animates (`docs/SMOOTHNESS.md`).
8. **Reduced motion** (Windows "Animation effects" off, or the Lens setting) collapses every open and close token to 1 ms. Feedback stays through colour and depth (§5.4).

Enforced by `src/__tests__/motionOpenClose.test.ts`: the tokens keep their order and limits, `--lens-ease-open` stays the sampled spring, closing curves land softly, reduced motion collapses them, and every CSS keyframe animation named `*-in`, `*-pop`, `*-rise`, `*-drop`, `*-grow` or `*-expand` outside first-run setup and the Cleaner uses `--lens-ease-open` with `--lens-dur-open` or `--lens-dur-pop`.

### 5.0.2 Pop-outs on the Dock open like a shelf

Settings (from the gear, or anywhere, when it joins the Dock) and the Dock's search open as a **shelf**: the Dock stays exactly as it is, the same size with every icon where it was, and the panel rises straight out of its edge, centred on it. On 2026-12-03 Campton found Settings flying in diagonally (it grew from the gear, which sits off to one side) and search widening the Dock and pushing its icons aside.

- **How it moves.** A clip uncovers the panel from the Dock outwards (Settings, in its own window, also settles the last 10 px; the search panel shares the Dock's window and stays put, since a sub-pixel move of its joined edge drew a line across the joint), on `--lens-ease-open` over `--lens-dur-open`. It never scales, slides sideways or fades. Closing runs the same path back into the Dock on `--lens-ease-close` over `--lens-dur-close`. Transform and `clip-path` only.
- **Where.** Settings: `data-shelf="<dock edge>"` on its root, CSS in `src/styles/global.css` › Shelf (the Taskbar style still opens Settings like the Start menu, growing from its button). Search: `src/dock/shelf.ts` (`shelfOpen` / `shelfClose`), run from `DockSurface.tsx`. Docks on the top, left and right edges rise the same way, away from their edge.
- **The Dock never changes for a pop-out.** The search field lives at the top of the shelf, not in the Dock row; the search glass stays a normal Dock icon and lights while search is open. At the joint nothing fades: the Dock's fill, its joined border, its top highlight and its joined corners change in the frame the pop-out appears, and the Dock holds the joint until Settings has folded away (then its corners round softly). Anything that faded there showed as a light seam mid-animation.
- **Checked by** `tools/robust/dock-layout.mjs` (every style and edge: opening search moves no icon and doesn't resize the Dock, the field sits in the shelf, no seam at the join), `tools/robust/dock-seam-motion.mjs` (every frame, slowed 10×, while opening, closing and toggling fast: no seam) and `src/__tests__/dockShelf.test.ts`.

### 5.0.3 Top Bar Volume and Quick settings open on hover

Resting the pointer on the Top Bar's Volume or gear button opens its flyout without a click (Campton, 2026-12-05). Passing over them on the way somewhere else never opens anything.

- **Intent, then open.** The pointer has to stay on the button for 350 ms and be nearly still (under 7 px of movement per 100 ms check). Then the flyout opens on its usual glide (`--lens-ease-open`, `--lens-dur-open`), without taking focus from the app in front. Mouse only: pen and touch open by tap.
- **The pointer comes to the button.** When Lens starts, or a hidden bar slides in under a pointer waiting at the top edge, the button came to the pointer: nothing opens until the pointer moves on it. If the flyout is still being built, it opens only if the pointer is still on the button when it's ready.
- **Ready before it's asked for.** A pop-out's page sleeps while hidden. It wakes when the pointer reaches a control that opens it (`data-opens`), shows its last known values at once, and asks Windows for new ones.
- **Close when you leave.** It closes once the pointer has been off both the button and the flyout for 300 ms, on `--lens-ease-close` over `--lens-dur-close`. Moving from the button down into the flyout, or between Volume and the gear (which switches the tab in place), keeps it open.
- **Using it pins it.** A press inside the flyout, or a click on its button, keeps it open like one opened by a click; it then closes the usual way (click away, Escape, or click the button again).
- **Never over something else.** A hover doesn't open the flyout while Search, the Launcher, Settings, Widgets or Overview is open.
- **Where.** The intent check is `src/topbar/hoverOpen.ts`; Lens Core's `qs_hover_cmd` (`commands/surfaces.rs`) opens it and watches the real cursor to close it, since the flyout is its own window. Checked by `src/__tests__/topbarHoverOpen.test.ts`, `tools/robust/popouts-ready.mjs` and the Rust tests beside `qs_hover_should_close`.

### 5.0.1 Other motion tokens

- **State and moves:** `--lens-ease-out` = `cubic-bezier(0.22, 1, 0.36, 1)` (fast, crisp start, silky stop, no overshoot) for changing state; `--lens-ease-in-out` for moving across the screen; `--lens-ease-spring` only for the release of a press (§5.2) and signature moments.
- **Durations:** hover and micro-scale `--lens-dur-fast` (140 ms); `--lens-dur-base`–`--lens-dur-slow` (180–240 ms) for state changes that move something; leaving is always quicker than arriving.
- **Feedback:** every clickable element has an immediate hover state and the right cursor (`pointer` / `grab` / `grabbing`). No dead clicks, no layout shifts, no native `title="..."` tooltips (use `aria-label`, or custom Obsidian pills only where needed).

### 5.1 The feel: light to look at, weighty to touch

Lens looks minimal and quiet, but **controls have weight**. A press should feel like pressing a well-made physical key: it gives, holds, and springs back. It should never feel like a flat web link that only changes colour. Three rules:

1. **Every press is seen.** Pressing starts the press-in within one frame (no waiting for `click`), and the pressed state stays visible for at least **90 ms** even on the fastest click, so it never "flashes" invisibly.
2. **Weight comes from depth, not decoration.** The control sinks: scale down, move 1 px towards the surface, its top highlight dims and its fill darkens a step (or lightens a step on light themes). There's no glow, no ripple, no colour flash.
3. **The release springs back.** Press-in is fast and firm (`--lens-press-in`, 70 ms, `--lens-ease-out`). The release uses the spring (`--lens-press-release`, 220 ms, `--lens-ease-spring`), so the control settles with a tiny, damped overshoot. The overshoot gives the weight; it is never a bounce.

### 5.2 Press weights

Every interactive element declares one weight (`data-weight` or the UI-kit prop). If it doesn't, the kit default applies (**medium** for buttons, **light** for rows).

| Weight | Use for | Press-in | Depth | Release |
|---|---|---|---|---|
| **light** | list rows, menu items, tabs, sidebar entries, chips in dense lists | fill steps one shade; no scale | none | `--lens-dur-fast` colour ease |
| **medium** (default) | buttons, icon buttons, segmented options, Quick settings tiles, dock icons (on click, not hover) | scale `--lens-press-scale` (0.97), translateY 1 px, fill one shade, top highlight to 40 % | 1 px | spring 220 ms |
| **heavy** | primary actions (Done, Install, Approve), destructive actions, big tiles and cards that open something | scale 0.955, translateY 1.5 px, fill two shades, highlight off, inner shade 1 px | 1.5 px | spring 260 ms |

- **Hover** never scales a control. It only steps the fill or brightens the icon (`--lens-dur-fast`). The dock's magnification is its own system.
- **Keyboard** presses (Space/Enter) play the same press as the pointer.
- **Disabled** controls have no press and no hover, at 40 % opacity, with the `not-allowed` cursor.
- **Pending work:** a press that starts work (install, search, apply) keeps the control **sunk** until the work answers. After 300 ms it shows a small inline spinner in place of the icon. No layout change; the width is fixed beforehand.
- **Toggles:** the knob travels with the spring (220 ms) and squashes 6 % wide while pressed; the track colour crossfades over `--lens-dur-fast`.
- **Segmented controls and tabs:** the selected indicator *slides* to the new option (FLIP, transform only) with `--lens-ease-out`; it never jumps.
- **Sliders and fill bars:** the thumb grows 1 px wide while grabbed; the fill follows the pointer 1:1 (no easing while dragging) and settles with `--lens-ease-out` on release or on wheel steps.

### 5.3 Flows: everything comes from somewhere

- **Continuity.** A thing that opens grows from what opened it, using transform from the trigger's rect (FLIP, `src/ui/motion/flip.ts`):
  - a pop-out from its dock icon or bar button;
  - a card into its panel;
  - a search result into its page;
  - a tab into the page.

  Closing returns it to the same place, quicker.
- **One shape.** Flow-outs that leave a bar or dock are one shape with it during the motion too: no seam appears mid-animation (§3.1, P5).
- **Lists arrive in order.** Items stagger by `--lens-stagger` (30 ms), first 6 items only, then the rest appear together. Leaving lists don't stagger.
- **Content swaps** (a page change in Settings, a step in a setup flow) crossfade with a 6 px slide in the direction of travel (forward → from the right, back → from the left), on `--lens-ease-open` over `--lens-dur-pop` (§5.0).
- **Interruptible.** Any animation can be reversed mid-way from where it is (glide/Presence), never restarted from the end. Rapid toggling never queues animations.
- **Nothing moves the layout.** Only transform, opacity and colour animate. Width, height and position changes are measured and expressed as transforms (FLIP), or happen instantly while hidden.
- **Calm by default.** Things used 100+ times a day (dock hover, list hover, tab switch) get the shortest durations or none. Signature moments (setup Done, Immersive mode, Magic opening) may use `--lens-dur-slower` and the spring.

### 5.4 Reduced motion and performance

- Reduced motion (Windows "Animation effects" off, or the Lens setting) collapses durations to 1 ms and press scales to 1. Presses then show depth only through the fill step, so feedback stays.
- Budgets: p95 frame ≤ 16.7 ms at 60 Hz during any of the above; no animation may trigger layout or paint of large layers (no `filter: blur` on large layers, no `backdrop-filter` in new code).

### 5.5 How it is enforced

- [x] **UI kit primitives** (`src/ui/press` and the kit components) implement §5.2–5.3, so apps get the feel by using the kit, not by hand-writing `:active` rules.
  - [x] Tokens: `--lens-press-in` (70 ms), `--lens-press-release` (220 ms) / `--lens-press-release-heavy` (260 ms), `--lens-press-hold-min` (90 ms), `--lens-pending-delay` (300 ms), per-weight scale / travel / fill step / highlight, the light-pack fill direction, and their reduced-motion values (`src/styles/motion.css`, `src/ui/motion/tokens.ts`).
  - [x] `src/ui/press`: `installPress()` (one delegate per window, attributes only, no re-renders), `usePress()` / `pressProps()`, `data-weight` CSS with the minimum hold, keyboard presses, clean cancel, `pending` (sunk, spinner after 300 ms, no layout change) and no press when disabled.
  - [x] Kit: `Button` / `IconButton` (medium; primary and danger heavy; `pending`), `Toggle` (knob spring + 6 % squash), `Segmented` (sliding indicator, `useSlidingIndicator`), `Chip`, `Card` with `onClick` (heavy), `FlyoutClose`; fill sliders grow 1 px while grabbed (`data-grab`). Shared classes (`cc-btn`, `cc-chip`, `cc-nav-btn`, Quick settings tiles…) get their weight from `src/ui/press/weights.ts`; `global.css` no longer hand-writes `:active`.
  - [x] Flows (`src/ui/motion/flow.ts`, `origin.ts`): `growFrom` / `returnTo`, `staggerIn` (first 6), `swapIn` (6 px, forward/back), and pop-outs that grow from their trigger across windows (`data-opens` on the trigger, `useGrowFromTrigger` on the pop-out's content root; the native window is never resized). Applied to Settings page swaps, setup steps, and the Quick settings, Settings and Search pop-outs.
- **Guardrails:**
  - [x] a test fails when an interactive element in a migrated surface has no press weight or uses raw durations (`src/__tests__/feel.test.ts`, list in `tools/polish/feel-migrated.txt`);
  - [x] the parity rig renders a "feel" scene (each weight at rest, hover, pressed, pending, disabled; light and dark; toggles mid-press; the segmented indicator) — `tools/parity/feel`, goldens `feel-*` in `tools/parity/golden`;
  - [x] the perf rig measures press and flow frames (`feel-rapid-press`, `feel-settings-press`, `feel-popout-grow` in `tools/perf/run.mjs`).
- **Review:** every Fable pass checks its area against §5.1–5.4.

#### Adopting the feel (areas not migrated yet: older apps outside the feel guardrail list)

1. Use the kit (`Button`, `IconButton`, `Toggle`, `Segmented`, `Chip`, `Card`) or put `data-weight="light|medium|heavy"` on each control (`usePress()` when it starts work, for `pending`). Delete the area's `:active` scale rules.
2. A window that still draws its own presses can run in "own" press mode (`OWN_PRESS_SURFACES` in `main.tsx`, `data-press-mode="own"`) so the two never stack; none does now. **Lens Browser is done** (accent-tokens pass): its `:active` rules are gone and every control declares a weight (rows, tabs, chips and menu items light; buttons medium; primary actions and Start page tiles heavy); Lens Music, Cleaner, Lens Apps, the core apps and Snip are on the guardrail list too. **The Dock is done** (Settings and themes Fable pass): no `:active` rules, the shared press draws its presses, its gear and system buttons carry `data-opens`, and its search filter is a sliding pill. Dock icons are **medium on click only**; magnification stays the Dock's own system (the press uses the separate `scale` / `translate` properties, so it composes with the magnify `transform`).
3. Pop-outs: add `data-opens="<surface label>"` to the button that opens one (the Dock's Settings and Quick settings buttons have it; Settings joined to the Dock and the Dock's search rise as a shelf instead, §5.0.2) and `useGrowFromTrigger(label, rootRef)` on the pop-out's root. In-window cards and panels use `growFrom(el, triggerRect)` / `returnTo(...)`.
4. Lists: `staggerIn(items)` on arrival; content swaps: `data-swap="forward|back"` on a `.lens-swap` root, or `swapIn(el, dir)`.
5. Add the area's files to `tools/polish/feel-migrated.txt` so the guardrail holds them.

---

## 6. Many displays

Lens runs on desks with two, three or more displays, often at different scaling (100 % beside 175 %) and placed left of or above the main one (negative coordinates). The rules below make that feel like one desk. They are P3 and P4 in detail.

### 6.1 Things open where you invoked them

- **The invoking display is the one with the pointer** at the moment you ask: the Dock or bar you clicked, the Lens window whose button you pressed, or, for a key, wherever your pointer is. The tray menu sits on the main display's taskbar, so what it opens appears there.
- **This holds for every surface that opens:** Settings, Quick settings, Search, the Widget drawer, the Launcher, Overview, Command, Lens setup, Backdrop Lab, Lens Cleaner, Lens Apps, Lens Arcade, the Magic window, Magic search, the dashboard and the size flyout. A new surface follows it from day one.
- **Already open on another display?** Invoking it again here brings it here.
- **In code:** `src-tauri/src/app/invoker.rs`. `open_on_invoker` picks (and remembers) the display for a surface that places itself, such as Settings, Quick settings and Search; `carry_to_invoker` brings any other surface over before it shows, keeping its logical size and its relative place on the screen (a centred window stays centred). `glide_show_surface` calls it for every surface it shows. Never place a surface with `lens_monitor`, `primary_monitor()` or the window's `current_monitor()` when it is being opened: those are where the bars live, or where the window was last time, not where the person is. Notices are the exception, because nobody opened them (§6.5).

### 6.2 It joins the Dock it came from, and stays there

- A pop-out opened from a Dock joins **that** Dock's pill (`invoker::dock_on`: another display's Dock reports its own pill, `extra_docks::reports`), at the same size and in the same shape as on the main display.
- Once open, a surface stays on its display. Later re-placements (Settings fitting a page, the watcher keeping it joined) use the display it was opened on (`invoker::surface_monitor`), never the main one.
- If that display is unplugged, the surface falls back to the display Lens's bars live on.

### 6.3 Every display's Dock obeys your rules

- With **Every display** (the default), each display has its own Dock (`app/extra_docks.rs`, windows `dock-<x>_<y>`). Each one uses your style, finish, edge, icon size, magnification and auto-hide, and works by itself on its own edge: it hides and reveals there, shows its own hover cards and previews, and keeps itself shown while its own menu or pop-out is in use.
- **One copy of the rules.** Every Dock, the main one too, asks the same code whether to hide (`extra_docks::wants_hidden`), when to reveal and leave (`extra_docks::dock_step`) and what holds it out (`watcher::dock_guard_at`). A rule changed for one Dock is changed for all. A Dock on another display trusts its page's pill report only while it fits the window (`extra_docks::trusted_pill`).
- A setting applies to every Dock. If a setting is truly for the main display only, its name says so.
- With one chosen display (Main display, or a picked one) there is one Dock, on that display. Things still open where you invoked them.

### 6.4 A pop-out belongs to the Dock that opened it

- Settings opened from a display's Dock belongs to that Dock (`lens://settings-host` names it; `src/dock/settingsOwner.ts`). Only that Dock lights its gear, fuses its top edge to Settings, stays shown while Settings is open, and closes Settings when it hides. The other Docks carry on as if Settings were shut.
- Events that every window hears (`lens://settings-open`, `lens://settings-docked`) are filtered by owner on the page. Per-window events go with `emit_to`. A periodic re-send (the watcher's ~2 s "still hidden") is never treated as a change.

### 6.5 Nothing travels by itself

- Docks, Top Bars, the wallpaper and cursor-effect layers and the desktop pieces belong to their display and never move (`invoker::stays_put`).
- **Notices stay on one display.** Nobody opened them, so they don't follow the pointer: notifications and "Needs your OK" come up in the corner of the main display, or of the display picked for Lens (`invoker::open_at_home`).
- A refresh, a display change, sleep or a setting change never pulls a surface to the main display. Docks and bars are re-placed on their own display when its size or scaling changes.

### 6.6 Mixed scaling

- Sizes are logical px. A surface carried to a display with other scaling keeps its logical size, so it looks the same there.
- Windows rescales a window that crosses into a display with other scaling: place it twice so it ends exactly where it belongs (B-62).
- Geometry is computed in physical px from the target display's own position, size, work area and scale, never from the main display's.

### 6.7 How it is tested

- Pure geometry is unit-tested with a three-display layout (one up-left at negative coordinates, the main one, a 150 % one to the right): `app/invoker.rs`, `app/extra_docks.rs`, `app/flyout_geom.rs`, `app/integration.rs` (side flyouts).
- Ownership rules are tested on the page side (`src/__tests__/dockSettingsOwner.test.ts`).
- A change to anything above gets a check on a real multi-display PC before it is called done, and the PR says whether it had one.

---

## 7. Words

- Plain, short, honest. Say what happens and what it changes ("Moves 2.3 GB to the Recycle Bin"), not marketing.
- No exclamation marks, no "Oops", no "simply". Name things by what people call them ("Settings", "the Dock on your other display"), never by internal ids (`dock-1920_0`, `settings-host`).
- The product is **Lens**; the AI brand is **Lens Magic** (helpful everywhere, any model, local, no telemetry). Naming rules are in [IDENTITY §2](docs/brain/IDENTITY.md#2-naming).
- **The voice, in full, is [`docs/VOICE_AND_STYLE.md`](docs/VOICE_AND_STYLE.md):** how Lens sounds, how it talks about its AI (never "an AI beside the page that asks before it acts"), the words it avoids, copy patterns for every kind of surface, and the page-by-page style Campton keeps asking for. Check every string against it; `bun run lint:voice` catches the worst phrases.

---

## 8. Before you ship

A surface or change is ready when every line holds:

- [ ] **Looks:** monochrome chrome, accent only through the tokens and only on what is on or selected, full-colour app icons, tabular numbers, Lens Magic shown as the Lens orb and no gradient icon bubbles (§2, §2.4, §4.1).
- [ ] **Shape:** pop-outs flush and one shape with their bar or Dock, the same ×, closes on `Escape` and click-outside (§3.1).
- [ ] **Buttons and fields:** buttons are raised keys (`.lens-raised`), fields recessed pills (`.lens-pill-input`), toggles that are on stay pressed in (§4.2).
- [ ] **Feel:** every control declares a press weight; opens grow from their trigger; only transform and opacity animate; reduced motion respected (§5).
- [ ] **Smooth:** every open runs on `--lens-ease-open` (`--lens-dur-open` / `--lens-dur-pop`) and every close on `--lens-ease-close` / `--lens-ease-exit`; nothing snaps open or shut, nothing feels sluggish, and the `motionOpenClose` test passes. Open and close it ten times fast on a real PC: no stutter, no queued animations, no flash on the last frame (§5.0).
- [ ] **Displays:** opened from another display's Dock, a bar, a key and a Lens window, it appears on that display, joined to that display's Dock; settings apply on every display; nothing jumps to the main display afterwards (§6).
- [ ] **Light and dark,** and at least one light theme and one dark theme from the packs. With a contrast theme of Windows on, nothing is told by a shadow or a fill alone: what is on, picked or pressable has an edge (`src/styles/global.css`, `raised.css`).
- [ ] **Keyboard and screen reader:** everything works without a mouse, and when the key that has the keyboard goes away, the keyboard goes to its neighbour, not nowhere. Every control has a name with the words on it in it. What happens by itself is told once, in one `role="status"` line that was there before the words were.
- [ ] **Finishes:** a flyout on the desktop is in the flyout-finish list and reads well in a light material (Paper) and a dark one (Saddle), with a rim (§3.9).
- [ ] **Undo:** anything it changes can be undone, and Windows changes are in the change registry (P7, AGENTS.md).
- [ ] **Hide has a way back:** anything that can be hidden or dismissed stays hidden after a restart and can be found again from its spot, its right-click menu and its Settings page (P12).
- [ ] **Simple first:** a new setting is placed in Simple or under More options by the four tests in §4.3, and Settings search finds it from both modes.
- [ ] **Materials:** it reads at 4.5:1 on Obsidian matte, on a light and a dark finish, and on Liquid Glass over a bright and a dark wallpaper (§2.1).
- [ ] **Words:** plain, honest, no internal names, and the voice check in [VOICE_AND_STYLE.md §9](docs/VOICE_AND_STYLE.md#9-the-voice-check) passes (§7).
- [ ] **Proof:** tests for the logic, a golden or parity scene for the look where one exists, and the PR says what was checked on a real PC and what was not (P10).
- [ ] **Starts clean:** the Windows start-up smoke passes, start-up stays inside its budget, and nothing new shows before the switch (§9, §9.4).

---

## 9. Quality assurance: every merge, every update

Lens replaces the taskbar, so a build that does not start is not a small bug: it takes the person's
desktop away. Installed copies take main's nightly build the next morning, and source folders rebuild
from it, so every merge must be safe to land on someone's PC the next day. On 2026-12-01 a source
folder rebuilding itself loaded the PC so heavily that the load guard gave up on the Dock and Top
Bar, and starting Lens was slow on every start. This section is the rule set that keeps that from
reaching anyone again.

### 9.1 Before a merge (required)

- [ ] **CI is green on the PR with the `ready` label**, including **End-to-end on Windows** (the
  heavy checks only run once the label is on; §9.6). Its first step is the
  start-up smoke (`tests/e2e/startup.mjs`): Lens starts once to get the new exe past Windows (judged
  on Lens's own part of that start), then three times and once with every CPU core
  busy; each time the Dock and Top Bar must report ready within the budget, with no load guard
  retry, no "stopped answering", no give-up and no panic in the log. A red smoke blocks the merge.
  Do not merge over it, re-run it into green or loosen its budget in the same PR.
- [ ] **Start-up time did not grow.** The smoke prints each start's time in the job summary.
  Compare it with main's last run; anything slower by more than a second is explained in the PR or
  fixed first.
- [ ] **Nothing new on the main thread at start-up.** A new window, command or watcher built at
  start-up either waits until the Dock and Top Bar are ready (`build_lazy_windows`) or runs off the
  main thread. A sync `#[tauri::command]` never waits on a process, the network, a sleep or a
  channel (`app::mainwatch` names offenders in `lens.log`).
- [ ] **No window can trap the person.** Anything full-screen or top-most closes on Esc read
  from the keyboard itself (not only from its page, which may not have the focus), closes by
  itself when Lens's main thread is stuck or after a time limit, and never covers the desktop
  before its content is drawn. `tests/e2e/switch.mjs` fails if a Lens window catches clicks in the
  middle of the screen after start-up or after a snip is escaped.
- [ ] **A new window label has its capability** in `capabilities/default.json` (PR 201), and a
  settings change keeps old `config.json` files loading (defaults for every new field).
- [ ] **A control builds its change from the settings it was shown and passes the whole copy to
  `updateConfig`** (`{ ...config, x }`, or a helper that keeps untouched groups). useLensState
  diffs each edit against the copy it came from (`pickBase` in `src/hooks/configPatch.ts`), so a
  late commit can't put back newer values; never deep-copy settings before `updateConfig`. A
  debounced control commits its last value when it unmounts instead of dropping it.
- [ ] **The QA pass for the area** (§8 for looks, the feature's own checklist) is done and the PR
  says what was checked on a real PC and what was not.
- [ ] **Lens Magic stays behind its three doors** (§3.8): no Magic button, sparkle or drop target
  appears on the Dock, and Lens Browser's Dock pin and shortcuts still open it.

### 9.2 Before an update reaches anyone (enforced by CI)

- **Main channel** (`main-channel.yml`, nightly): the exact release exe that ships is started by the
  start-up smoke, and it only builds after the same commit's **full Windows feature run** passed
  (End-to-end on Windows: start-up smoke, start-up and update switch, every scenario on the real app, Windows put back after
  quit, Remove all leaves nothing, failsafe chaos, auto-hide with the real cursor, command intents)
  on a clean Windows runner, a fresh virtual machine each run. Unless both pass, nothing is
  uploaded and the `main-build` tag stays on the last good commit.
- **Source folders** (`source_update.rs`): Restart to update follows main only as far as the
  `main-build` tag, so a source folder never builds a commit CI has not seen start. A folder that is
  already past it (a hand pull) stays where it is until CI catches up.
- **Releases** (`release.yml`): the same smoke runs on the release build before the release is
  written.

### 9.3 Start-up budget

| Measure | Budget |
|---|---|
| Dock and Top Bar ready, exe start to ready, normal start | 20 s on CI (the load guard's own ready timeout) |
| Same, every core busy | 60 s, and never a give-up |
| Main thread stalls at start-up | none over 2 s in `lens.log` |
| Pages ready at the reveal | all of them (Dock, Top Bar, desktop tab) |

The budgets start generous and only ever get tighter: when main is comfortably under one for a
week, lower it in its own PR.

### 9.4 Starting Lens: one bar, then one switch

Starting Lens should feel as quiet as Windows Explorer starting. Nobody sees Lens's work:

- **Windows stays as it was** while Lens starts: the taskbar, the desktop, the open apps. The only
  thing Lens puts on screen is one small centred loading bar in Lens's look
  (`public/boot.html`, `app/boot.rs`), static so it paints at once. It never takes focus.
- **At sign-in, Lens asks first.** A "Start with Windows" launch shows a small "Start Lens?" card
  in the Dock's finish (`src/startask/`, `app/start_ask.rs`) in place of the bar: Start Lens
  (Enter) and Not now (Esc). The pages load hidden behind it, so Start is instant; Not now quits
  with nothing changed. Started by hand, during an update switch or with `func.askOnStartup` off,
  there is no card.
- **Every page loads hidden.** The Dock, Top Bar and desktop tab load behind the bar; the other
  windows (Settings, Apps, Launcher, Overview and the rest) are built hidden only once those three
  are ready, so they never slow them down. Docks on other displays wait too.
- **One switch.** When all three are ready, the bar fills and fades, and in the same moment the
  Dock, Top Bar and desktop tab appear together and the Windows taskbar goes (if it is set to
  hide). No pop-in, no window appearing on its own, no flash of an empty page.
- **Nothing opens by itself afterwards.** Settings no longer opens on every start; first-run
  setup opens only after the switch.
- **If a page is late** (a busy PC), the bar keeps moving, a stuck main thread doesn't count, and
  after the budget Lens switches with what is ready while the load guard brings the rest; the
  taskbar stays until the Dock is there. An update switch shows no bar: the old Lens stays on
  screen until the new one is ready.
- **Restart to update is the same switch.** The new Lens loads hidden while the old one stays on
  screen untouched (its window styling too); when the new one is ready it appears in the same
  place and the old one steps aside. Other apps' windows keep their place: Lens changes the
  taskbar only when it isn't already as asked, because every change makes Windows re-lay-out
  maximised windows.
- **Proof:** the start-up smoke fails a start that reveals with any page missing or late, and
  `tests/e2e/switch.mjs` (Windows E2E) samples the screen every 100 ms through a cold start and an
  update switch: anything shown before the switch other than the bar, any other app's window that
  moves or hangs, any moment without a Dock, or any window opening on the way is a failure.

### 9.5 When the desktop still breaks

The load guard never leaves someone without a desktop: it brings the Windows taskbar back, says so
once, and keeps retrying in the background, so the Dock returns by itself once the PC is less
busy. It waits out a busy main thread instead of counting it against a page, and gives pages
longer while Lens is compiling an update. Read `%APPDATA%\LensUI\logs\lens.log` first: the main
thread watch names what held it, and the load guard says what it decided.

### 9.6 CI budget: test once, at the right moment

CI minutes are a budget, not free. On the old repo every PR push ran about 100 runner minutes
(Windows build, visual parity, the headless robustness suite, End-to-end on Windows, a macOS
check) and every merge ran it all again on main plus a signed Windows build: about 850 billed
minutes per merged PR on a private plan, with 15+ merges a day. The workflows now follow these rules.
Keep them when you add or change a workflow.

1. **Cheap on every push, heavy once.** A PR push runs only the fast Linux checks (IPC types,
   frontend unit tests: about a minute). The heavy jobs (Windows build, visual parity, robustness,
   End-to-end on Windows, the installer smoke, portability) run only when the PR carries the
   **`ready` label**, in the merge queue, or by hand. Add `ready` when the PR is done, not before;
   each push while it is on runs the heavy set again, so batch fixes into one push. Draft PRs never
   run them.
2. **Nothing runs twice for the same change.** No workflow runs the test suites on pushes to main:
   the PR already ran them. Main is covered nightly.
3. **A new push cancels the old run.** Every workflow has `concurrency` with
   `cancel-in-progress: true`. A label other than `ready` never cancels a run. Three workflows
   queue instead, because stopping them halfway leaves something half done: `release` (a tag with
   half its installers), `brain` (a pushed branch without its PR text) and `feedback-claude` (an
   issue half labelled). Every job has `timeout-minutes`. `src/__tests__/ciRules.test.ts` checks
   all of this.
4. **Docs don't build the app.** `docs/**`, `**/*.md`, `tools/site/**`, `tools/media/**` and `*.bat`
   skip the app workflows. The site builds (Pages) on site changes and weekly.
5. **Nightly, only when main moved.** robustness runs at 02:17 Phoenix on main and skips if main
   hasn't changed since the last nightly run. When it passes with its Windows feature run, the
   main channel builds and publishes that commit (`main-channel.yml`). Run main-channel by hand to
   ship sooner.
6. **macOS only for releases.** macOS minutes cost 10× Linux on a private plan: `portability` checks
   macOS on version tags and by hand only. PRs check Linux.
7. **Every job has a timeout** close to its real length (warm and cold cache), never the 6-hour
   default. A job never waits for another workflow on a Windows runner; it reads a finished result
   or a cheap Linux job decides first.
8. **Keep the repo public.** Standard runners are free for public repositories; the rules above keep
   CI fast either way.

| Per merged PR (billed minutes, private-plan rates) | Before | After |
|---|---|---|
| PR pushes before it's ready (about 3) | ~630 | ~5 |
| The `ready` run (1 to 2 per PR) | — | ~130 to 260 |
| Push to main | ~215 | 0 to 13 (Pages, docs only) |
| **Total** | **~850** | **~140 to 280** |
| Nightly, once a day if main changed (not per merge) | ~75 | ~125 (robustness + main-channel) |


---

## 10. Feature test pass

Every Settings control must change the real desktop, not only the Settings page. A control that saves but leaves the Dock or bar as it was is a broken feature, even when every unit test passes. Run this pass before every release and after any change to Settings, the Dock, the Top Bar, window placement or the watcher.

**Automated (Windows CI, every PR):** `tests/e2e/settings-apply.mjs` clicks each control below on the real Settings page and checks that the setting was saved, that the Dock or Top Bar page took it, and that the real window and pill moved, resized, hid or restyled to match (docs/TESTING.md › Settings reach the desktop). The CI runner has one display, so the "every display" lines stay manual.

**Manual (a real PC, ideally with two or more displays at different scaling).** Tick each line on the main display and on another display's Dock:

### 10.1 Dock

- [ ] **Dock style:** each of the eight cards changes the Dock at once (Taskbar and Studio span the full width).
- [ ] **Screen edge:** bottom, left, right and top each move the Dock to that edge on every display, with the icons in a column on left and right. Nothing is cut off or left behind on the old edge.
- [ ] **Screen edge × style:** every style on every edge sits flush, with its pop-outs (hover card, right-click menu, search) opening away from the edge.
- [ ] **Size:** dragging the slider resizes the icons live on every Dock; the pill grows and shrinks with them.
- [ ] **Auto-hide:** Never keeps the Dock up; When covered hides it only while a window overlaps it; Always hides it until the pointer touches the edge. Each works on the Dock's own edge on every display.
- [ ] **Finish and rim:** a finish and a rim change every Dock.
- [ ] **Alignment, gap from edge, spacing and running marks** (More options) change every Dock.

### 10.2 Top Bar

- [ ] **Enable Top Bar:** off hides it, on brings it back (on every display when "Top Bar on every monitor" is on).
- [ ] **Bar style:** Full width and Floating pill change the bar at once; the Dock's side strip and Quick settings move to stay under it.
- [ ] **Auto-hide:** When a window overlaps, Always show and Always hide each behave as named.
- [ ] **Reveal and hide delays** change how long the edge takes.

### 10.3 Full scope (next waves)

The same check, one control at a time, grows page by page in this order: Dock & Bar (done above), Appearance (theme, dark and light, accent, glass, roundness, finish), Keys (window buttons, hot corners, Alt-drag), Display and Sound, Desktop (organiser, desktop tab, widgets), Lens Magic (on/off, engine, flyout), Music, Power and Network. Each page gets a scenario in `tests/e2e/settings-apply.mjs` (or a sibling file) and its lines here. A Rust or page unit test proves the logic; this pass proves the feature.
