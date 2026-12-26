# Fixes from the whole-app check

Status: agreed 2026-12-23. Campton asked on 2026-12-22 for a check of the whole
app, then picked **All four, in order** from the batches below. They go into `release/0.7.7`, one pull
request per batch, each through the full Windows check.

This page lists a batch's fixes once they are in.

## The four batches

| Batch | What you get |
| --- | --- |
| 1. Safe and private | What you save is kept, and locked spaces stay private |
| 2. Never stuck | Lens survives low memory, a hung Explorer and a bad start |
| 3. Everyday glitches | Chat, sign-ins, the Dock and Undo behave as you expect |
| 4. Lighter at rest | Less processor and graphics work while nothing is happening |

## Batch 1

- **Files:** one rule for every store (`src-tauri/src/keep/file.rs`): a last good copy, a wait for a
  busy file, and no save over content Lens hasn't read.
- **Lens Browser:** Lens's menus and buttons respond to your press, locked spaces open no page
  and show no tab,
  Clear browsing data covers every unlocked space, a removed space's folder goes, the unsafe-site check works,
  and saved files carry Windows' internet mark.
- **Voice:** a conversation stops listening in a call, a game or behind a full-screen app, and ends when
  the PC is locked. A question always ends, and a missing microphone is said once ([VOICE.md](../VOICE.md)).
- **Lens Snip:** recordings are written in finished parts, and the bar says how each one ended.
- **Setup:** a setup run over another version keeps settings, and Uninstall Lens completely leaves
  nothing ([RELEASING.md](../RELEASING.md)).
- **Backups:** every settings file is in, or left out by name in a test.

Still to try on a real PC: a long recording, a voice conversation with the PC locked, and the setup
over an older Lens. The installer check in CI covers the setup and the full uninstall.

## Batch 2

- **Waiting on Windows:** icons, taskbar, tiling, layouts and the wallpaper skip a window that doesn't
  answer. Quit, a crash and the end of the session run their restore steps side by side, each with a
  limit ([FAILSAFE.md](../FAILSAFE.md) §11).
- **Starting:** a stuck start ends itself and starts again, the guardian's limits cover an hour too,
  an update that doesn't start can go back a version, and opening a frozen Lens offers to close it
  (FAILSAFE §6 and §14).
- **Memory:** snips share one copy and have a cap, Cleaner's map and older icons are given back,
  resting browser tabs sleep sooner on a full PC, a large wallpaper waits for room, and a job
  Windows can't start is skipped (FAILSAFE §3 and §14).
- **The log names what held Lens:** every job on the main thread has a name (`app/mainwatch.rs`).
- **AI:** Stop works while the AI is silent, only silence ends an answer, and at most 8 runs work at
  once ([AI.md](../AI.md)). Undo and Apply are yours while agents are paused, and a connected app's
  older tools show the banner and return an Undo ([PRESENCE.md](../PRESENCE.md)).
- **Lens Magic:** a finished run stays for ten minutes, and Open in Command takes it along.
- **Lens Browser:** only the engine says a page crashed, a busy page stays in view, and Reload builds
  the page again when its engine is gone.

Still to try on a real PC: a stuck start, going back a version, a full PC, a frozen Explorer, and
a tab's engine ended from Task Manager.

## Batch 3

- **Lens Chat and AI:** an answer lands in the chat it belongs to, skills and routine steps stay while
  you type, voice opens and clears the Shelf, and 32 AI apps can connect ([MCP.md](../MCP.md)).
- **Lens Browser:** windows that open empty, downloads that outlive their tab, the page's own
  shortcuts first, and keys that act on the link preview ([LENS_BROWSER.md](../LENS_BROWSER.md)).
- **Night light and Do Not Disturb:** one owner each (`win_night_light.rs`, `win_notifications.rs`),
  so the switch, the slider, the schedule and every timer agree.
- **Windows:** showing a window never minimises it, snapping uses its own screen, and an app with more
  rights than Lens is left alone (`win_rights.rs`).
- **Window buttons:** a press counts where it began, and the engine rests while nothing moves
  ([WINDOW_STYLING.md](../WINDOW_STYLING.md)).
- **Clipboard history and files:** big clips have files of their own, and dropped files say where they
  are ([SHELF.md](../SHELF.md)).
- **Feeds, Matrix, pins, updates:** each keeps its own schedule and tries again after a miss.
- **Dock, Overview, Settings:** a steady order, the window used before this one, one Esc for one thing,
  and an Undo that edits the settings as they are now (`undoEdit`).
- **Wallpaper and music:** library changes are one step at a time, Calm covers every kind, HTML
  wallpapers keep to the frame rate ([WALLPAPER_SWITCHER.md](../WALLPAPER_SWITCHER.md)), and the
  controls follow what is playing.
- **Shortcuts:** the Launcher and Overview keys are on the list, and a key another app holds says so.
- **The performance line** counts Lens's own checks and names the program that sends the most window
  events ([performance.md](performance.md)).

The setup checklist in Lens Apps is hidden until something reads what it saves (`LENS_APP_SETUP=1`).

Still to try on a real PC: Night light on two screens and after sleep, files dragged from Explorer,
an HTML wallpaper with Calm on and on battery, window buttons beside an administrator app, Alt+Tab in Overview, Quit with the taskbar hidden, and
a switch to headphones while music plays.

## Batch 4, for the version after batch 3

What Lens does while you do nothing. None of it changes what you see; the table is in
[performance.md](performance.md) ("Lighter at rest").

- **The screen watcher** rests while a Lens app is open or minimised, and when the pointer has been
  left near an edge (`app/watcher.rs`, `surface_state::moving_or_up`).
- **The desktop row and widgets** look at the pointer often only when it is near one of them, and hardly
  at all while a window or a game covers them.
- **Lens Browser** sends the rest of Lens the tab that changed instead of everything, and asks a resting
  page less often ([browser-performance.md](browser-performance.md)).
- **The orb** draws its stars in the same pass as its nebula, and nothing while a page covers it.

Still to try on a real PC: the wake-up line before and after with Lens Music open, a hover on the desktop
row right after a game closes, the Dock and Top Bar coming out at an edge where the pointer has rested,
and a site that blinks its title while Lens Browser's pin is on the Dock.

## What the check rested on

- Seven areas read closely, every finding checked a second time against the code, and the worst ones
  by hand.
- The logs of 19 runs on Campton's PC (December 14 to 22). Two ended with no memory left, one start
  stayed stuck for about two hours, and nine times all of Lens stopped for 2 to 6.5 seconds.
- 4,310 interface tests and a crawl of 47 windows (1,443 controls pressed) passed before any fix.

## Rattle, asked again

Still no. Anthropic's Rattle is an unmaintained research preview for Linux. The Open Rattle fork had
none of its Windows features working on December 22. Its proofs leave out running out of memory,
freezes and calls into Windows, which are the problems in the logs. Look again when Open Rattle's
Windows column has real numbers and a small Rattle library can be called from Rust. Until then
[Kani](https://github.com/model-checking/kani) can prove small pieces of the Rust Lens already has.

