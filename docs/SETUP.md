# Lens setup

Every setup in Lens follows one pattern: [SETUP_PATTERN.md](SETUP_PATTERN.md) (one frame, nothing
changes until Finish, every page skippable, every choice tagged Recommended, Optional, Changes
Windows or Its own setup, and every choice says where it lives later).

The setup is a set of full-screen slides in its own window (`setup`, `src/setup/SetupSurface.tsx`,
styles in `src/setup/setup.css`). Rust builds that window at start-up only when the setup is due and
opens it by itself; Settings › Help & Feedback › Run setup again and Command "setup" open it any time.
It opens:

* on the **first launch** after installing or downloading Lens;
* **once after every new version** (Lens compares the running version with `setupSeenVersion`
  in its config); and
* when **Launch-Lens-UI.bat** sees that the folder was updated since the last launch (it sets
  `LENS_SHOW_SETUP=1`).

You can also open it from **Settings › Help & Feedback › Setup** or by typing **setup** in Command.

## Nothing changes until Finish

Every choice is a draft. The previews draw from it, and only **Finish** writes, through the one
settings writer. It writes only what you picked (`applyChoices` in `src/setup/flow.ts`):

* **Skip setup** (or Esc) on any page writes `onboardingCompleted` and `setupSeenVersion`, so
  the setup doesn't come back for this version. A new install keeps its defaults: the floating
  Dock and the default theme. On a first setup it also leaves other apps' windows to Windows
  (`skipped` in `src/setup/flow.ts`): their own title bars, borders and buttons. Settings ›
  Appearance › Other apps' windows turns Lens's on, and a button style or frame you changed there
  before you skipped stays. Skipping after an update changes nothing else.
* **Finish** on a first setup gives other apps' windows Lens's colours, border and buttons unless
  you picked Windows' own buttons, and the Done page says so. On Windows 10 it says dark or light
  title bars, which is all Windows 10 can do.
* **Skip this step** forgets what you picked on that page.
* A colour look never changes the Dock. The Dock changes only if you picked one on the Make your desktop page.

Anything that touches Windows (Start with Windows, hiding the taskbar) goes through the same
config switches as Settings, so **Remove all Lens changes** undoes it.

## Layout

Every page fills the screen. After the first run, a Dock or Top Bar that hides slides away from it, as
from any window, and setup leaves room for one that stays (Dock **Auto-hide: Never**, Top Bar
**Auto-hide: Always show**).
**Skip setup** is a quiet button top right; **Back** and **Next** sit in the bottom corners with one
slim tab per page between them (the current one a white line, with its name; click any tab to jump).
The space backdrop's stars lean a few pixels toward the pointer, and stay put under reduced motion.

## Pages

First launch is one sweep: how Lens works, the choices, a hands-on tour where every page is something to try
(`src/setup/Tour.tsx`, styles in `src/setup/tour.css`). The tour pages change nothing on the PC: the
power buttons, toggles, searches and AI plans on them only answer on the slide; the switch beside
a demo (Turn on Lens Music, Turn on Magic Mouse, Set up AI when I finish) is the same draft choice
as on the Choose page. Welcome is one welcome with one way in, **Get started**: every first setup
shows every page, each skippable (`pagesFor` in `src/setup/flow.ts`). The Lens orb and the words
lean toward the mouse a little (`src/setup/useWelcomeTilt.ts`; still with reduced motion).

| First launch / Run setup again | Tour page? | After an update |
|---|---|---|
| Welcome: "Lens is installed", the Lens orb (it leans toward the mouse), Get started | | What's new in *version*: a screen-wide rainbow banner, cards for what was **Added** (`whatsNewView`) with their details and a × to hide each, the rest folded under "Everything else" |
| How Lens works: the six places that lead to everything (the orb, Settings, the Guide, Search and Palette, Help & Feedback, this setup) and the three promises (`LENS_MAP`, `LENS_PROMISES` in `src/setup/catalogue.ts`) | | Choose: features and extras added since the last setup that are still off (skipped when there are none) |
| Colours: Dark / Light / Day & night, the featured looks, the accent | | Done |
| Make your desktop (`src/setup/DesktopStudio.tsx`): small steps, each with one line of help, beside one live preview of the desktop (your own Windows wallpaper or the picked living one, the Top Bar, widgets, a window and the Dock wearing its finish at its edge). Layout (the six desktop layouts, `src/themes/layouts.ts`; the single picks after it win over it) · Dock style · Finish and edge (the shared `DockFinishPicker`) · Position (side of the screen, every display or the main one) · Wallpaper (`WALLPAPER_CHOICES`, one live canvas) · Top Bar (on/off, full width or floating, hiding, music controls) · Desktop icons · Widgets (`magicWaves.desktopWidgets`, on by default on the first setup) | | |
| Top Bar: Search (with sums), Quick Settings with Sleep / Restart / Shut down / Lock, the calendar, the Desktop tab | yes | |
| Lens Apps: on the Dock (on by default on the first setup), on the desktop (off), open it when setup finishes | | |
| Lens Browser: spaces, vertical tabs, reader view, transcripts, the agent's stop rule, and "Open Lens Browser now" | yes | |
| Magic Mouse: a practice pad driven by the real gesture rules (`src/magic/mouse/gesture.ts`): click, hold and let go, hold and drag | yes | |
| Lens Music: a player with lyrics, like, and "Theme follows the music" | yes | |
| Your apps: tick Lens's own apps to pin them to the Dock | | |
| AI: Command with example asks and their plans; off by default, local by default | yes | |
| Choose what Lens does: four groups (`FEATURES` and `GROUPS` in `src/setup/catalogue.ts`, plus `EXTRAS`). Recommended (Lens Music, Lens Command; ticked on a first setup) · Optional (Magic Mouse, Selection bar, Hot corner, Tester mode) · Changes Windows (Magic Start, Start Lens with Windows, Hide the Windows taskbar, Lens Snip for Print Screen) · Set up after this (Camera gestures, Voice, Lens Magic AI, Lens Mobile, Window styling) | | |
| Done: what Finish will change (queued setups too), where everything lives, and "Also in Lens, nothing to set up" (`FIND_LATER`) | | |

### Live wallpaper

The pick is not part of the Lens config. At Finish the setup reads the wallpaper settings and turns on
the scene (`withWallpaperScene`: `enabled`, `scene`, `interactive`; everything else stays). It draws
in Lens's own wallpaper window behind the icons; the Windows wallpaper is never changed, and
Settings › Appearance › Wallpaper turns it off. Skip writes nothing. (The "Animated backdrop"
extra is gone in 0.6, with Theme glow.)

### Look and cost

The backdrop (`Cosmos`) is three star layers drawn once as box-shadows plus a nebula of gradients;
only `transform` and `opacity` animate. The wallpaper page runs one live canvas (30 fps, preview
quality, DPR 1); thumbnails are warmed up once and stay still. Everything stops under reduced motion
(the Windows setting and Lens's own). The setup window itself is unchanged (not maximised, 8 MB
stack on Windows).

## Set up after this

Features with a setup of their own are never turned on by Lens setup. Ticking one queues its setup
(`laterSteps` in `catalogue.ts`, `src/setup/queue.ts`): Finish opens the first, and each feature
setup opens the next one when it closes, by Finish or by Skip. Feature setups (camera gestures,
voice, Lens Mobile) come first; then at most one Settings page opens (Lens Magic › AI engine or
Window styling), since Settings is one window. The Done page says which one opens and where to find
the rest. The queue lives in localStorage (`lens.setupLater.v1`) and is dropped after an hour. The
1-minute desktop tour isn't offered when setups are queued; the Guide has it any time.

## After the first setup

On the very first setup (the config has never been through setup), Lens Apps opens in its own
window when setup closes, whether by Finish or Skip, so the free tools are the first thing people
see. The switch on the Apps page turns that off. "Run setup again" leaves it off unless you turn it on.

Other first-run welcomes wait their turn: `lens://setup/first-run-done` (`FIRST_RUN_DONE` in
`src/apps/desktopIcon.ts`, payload `{ via: "setup-closed" | "apps-closed" }`) is emitted once,
when the first setup closes with "Open Lens Apps" off, or when the Lens Apps window it opened is
closed or hidden.

The **Lens Apps icon on the desktop** is opt-in. Finish asks Rust to write one shortcut,
`Lens Apps.lnk` (`src-tauri/src/desktop_shortcut.rs`); Settings › Lens Apps turns it on and off
later, and Remove all Lens changes (change registry row `lens-apps-shortcut`) and the uninstaller
remove it. It runs `lens-ui.exe --open-apps`, which asks a running Lens to open Lens Apps or starts
Lens and opens it.

"Day & night" turns on the theme schedule: a light look from 7:00, a dark look from 19:00.

## Feature setups

Some features get their own short setup in the same shape: camera gestures, voice and Lens Mobile. They open in
their own full-screen window (`featuresetup`, `src/setup/feature/`), with the same layout as Lens
setup: **Skip setup** top right, **Back** and **Next** in the bottom corners, one slim tab per page,
Esc to leave and Alt+←/→ to change page (`SetupSlides.tsx`).

* **When they open.** Lens setup's Choose page queues them ("Set up after this"). Turning the
  feature on in Settings opens its setup when it isn't set up yet
  (camera gestures: `gestures.setupDone` is false; voice: no speech engine). Each feature's
  Settings page also has **Run setup again**. `open_feature_setup(flow)` in
  `src-tauri/src/commands/feature_setup.rs` opens it; only `gestures` and `voice` are accepted.
* **The formula.** What it is and how it stays private (two lines at most), a check that the
  hardware works (camera or microphone), one page per thing to learn, where each item ticks as the
  person does it for real, the choices, then Done with a summary of what Finish will write.
* **Nothing changes until Finish.** The camera or microphone is on only while its own pages are
  open and the window is on screen, to show that it works; nothing runs from it there. Finish
  writes the choices (`gesturePatch`, `voicePatch` in `flows.ts`). Skip setup writes nothing. The
  one exception is voice's **Try it** page, which turns voice on so the commands are real; Skip
  setup after that puts back exactly what was there (`voiceRestore`). Downloading the speech engine
  is kept, since it was asked for by name.
* Pages and the pure helpers are tested in `src/__tests__/featureSetup.test.ts`.

## Adding a feature or an extra

A feature: follow "Adding a feature to setup" in [SETUP_PATTERN.md](SETUP_PATTERN.md);
`src/__tests__/setupCatalogue.test.ts` fails when a feature in `guide/features.json` has no place.

An extra (a switch that changes Windows): add it to `EXTRAS` in `src/setup/flow.ts` with `since`
set to the version it first ships in, and its group in `EXTRA_TAG` in `SetupWizard.tsx`. People who
update see it once on the Choose page of that version's setup; new installs see every extra. Handle
it in `extraIsOn` and `applyChoices`, and add a test.

## What's new

`src/setup/whatsNew.ts` is generated from `CHANGELOG.md` by `node tools/setup/whats-new.mjs`
(`bun run gen:whatsnew`). `src/__tests__/setupFlow.test.ts` fails when it is out of date. Each line
is the first sentence of a changelog bullet, so write the bullets with a plain first sentence.

## Checks

* `bun test src/__tests__/setupFlow.test.ts`: when the setup opens; Skip changes only the seen
  markers; Finish writes only the chosen keys; a look doesn't move the Dock.
* `bun test src/__tests__/setupCatalogue.test.ts`: every feature has a place; Pets never show; only
  Recommended ones start ticked; own setups queue in order; a layout gives way to single picks.
* `bun run parity:setup`: screenshots every page of both flows in a dark and a light theme and fails
  on a page error or a page that doesn't render (CI: the Visual parity job).
* Rust: `commands::setup_flow` tests when the setup is due.
