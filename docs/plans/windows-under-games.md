# Windows under games, and Alt+drag polish (0.7.4)

Status: built on release/0.7.4, Windows checks pending. Owner: the 0.7.4 bug pass.

## What Campton saw

- Rocket League sometimes minimises, then comes back on a different screen.
- Alt+drag is slightly off.

## Evidence (CAMPTOP, 2026-12-14 lens.log)

- Three screens: laptop panel 2560x1600 at 175 % (left, above), two 1920x1080 at 100 % (main in the
  middle). Rocket League runs in exclusive full screen at 1920x1080 (`Borderless=False`).
- Each time the game came to the front or left it, Windows switched the panel's resolution, which
  moved its corner (-2560,-517 to -1920,-517) and once put the main screen into 800x600 (the right
  screen moved from x=1920 to x=800).
- Lens treated each corner as a new display: it closed and built Docks ("Dock for the display at
  ... built"), re-placed the Dock and Top Bar and re-attached the wallpaper, while the game ran.
  The main thread froze for 2 to 6.5 s each time.
- A Dock built hidden is shown with Tauri's `show()`, which is `ShowWindow(SW_SHOW)` and takes the
  front (`focus: false` only covers the first show at build time). A game in exclusive full screen
  minimises when it loses the front; Windows then restores it on whichever screen the half-changed
  layout gives it.

## Fix

- `app/game_guard.rs`: `game_in_front()` (Direct3D full screen, a `win_rules` game or anti-cheat
  process, or a captionless window covering its monitor) and `follow_display_change()`.
- Watcher: a display change re-places the bars and syncs the extra Docks and wallpaper only when
  no game is in front and the screens have held still for 1.5 s. A game that switched the
  resolution and back leaves nothing to do.
- Watcher and extra Docks: a hidden Dock is not re-shown while a game is in front.
- `open_place::keep_new_window_clear` never moves a game's or protected process's first window.

## Re-check (same evening, Lens Live 3a733f26)

- Still jumped. lens.log: the display guard fired ("the Docks wait until it leaves") and no Dock
  was rebuilt. The game lost the front right after a click on a Dock ("dock fg=true
  clicked=true"): the panel's own Dock (auto-hide "overlap") still came out at its edge over the
  game, sat on top, and one click took the front. Rocket League's restore spot is on the panel
  (GetWindowPlacement), so it came back there.
- Fix: `game_screen()` (cached 250 ms); `dock_under_game()` keeps the main Dock and every extra
  Dock on the game's screen hidden with a dead edge; `edge_live()` does the same for the Top Bar
  edges. Docks and bars on other screens behave as usual.
- At the time Lens never moved a game's window, so one that lived on the panel still opened there.
  0.7.6 changes that: [games on the clicked screen](games-on-the-clicked-screen.md). Borderless in the game's video settings avoids the resolution switches.

## Alt+drag

- Restoring a maximised window used `ShowWindow` and a blocking `SetWindowPos` inside the mouse
  hook. Past the input service's 400 ms stall limit Alt+drag was benched for a minute and the click
  reached the app. Now: size from `GetWindowPlacement`, `ShowWindowAsync`, async move; hung windows
  are skipped.
- Crossing onto a screen with other scaling, the app rescales itself; the drag now regrabs so the
  pointer keeps the same spot of the window (`regrab`).
- The Alt mask key is tapped when the drag starts, so letting go of Alt before the button no longer
  opens the app's menu.
- A drag that has gone quiet for 8 s ends only when no button is down (`drag_is_stale`).

## Test

- Pure: `app::game_guard` 4, `win_altdrag` 13, `tests::win_rules` table.
- On CAMPTOP: launch Rocket League in exclusive full screen on the panel, alt-tab out and back
  three times; it must not minimise on its own, every Dock stays one per screen, and lens.log shows
  "the Docks wait until it leaves" instead of "Dock for the display at ... built".
- Alt+drag a window from a 100 % screen onto the 175 % panel and back; Alt+drag a maximised
  window; release Alt first, then the button, in Notepad (no menu underline).
