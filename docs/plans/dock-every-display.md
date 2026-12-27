# A Dock on every display follows your hide setting

Status: fix in review (branch `claude/multidock-hide`). Part of roadmap-0.6 M2 ("multi-monitor just works").

## What people saw

With **Every display** on and **Hide the Dock: When windows overlap**, the Dock on another display stayed out over a window that filled that display.

## What lens.log showed (Campton's PC, 10 Dec 2026, Lens 0.7.1)

Three displays: the 175 % one up-left at (-2560, -517) 2560x1600, the main one at (0, 0), one to the right at (1920, 0).

- Now Playing was maximised on the 175 % display. That display's Dock logged
  `dock-m2560_m517: hide=overlap covered=false pill reported=true held out=false -> shown`
  for the whole session and never `covered=true`.
- The right display's Dock hid over a maximised Chrome as it should:
  `dock-1920_0: hide=overlap covered=true pill reported=true held out=false -> hidden`.

So the extra Docks' own hide path worked. The overlap test (`watcher::collect_overlap_rects`) left out every Lens window except Lens Browser, so a maximised Lens app (Now Playing, Studio, the Lens apps) never covered any Dock. It showed up on the other displays first because that is where Now Playing opens (on the display under the pointer).

## Fixes

1. **Lens's app windows cover a Dock like any app.** Now Playing, Lens Studio, Lens Apps, Cleaner and Arcade, since 0.7.7 the setups and the Pet maker (`watcher::OWN_APP_LABELS`), and every Lens app window (`commands/coreapps.rs`), are registered as app windows when built and forgotten when closed. Lens's own surfaces (Dock, Top Bar, Settings, Search, flyouts, Snip) still never count.
2. **Search holds out the Dock of its own display.** Only the main Dock stayed out while Search was in use. Search opened from another display's Dock could watch that Dock hide under it, while the main Dock on another screen was held out for nothing. Each Dock is now held only by Search on its own display (`extra_docks::centre_on`).

## Right-click menu closed the Dock (ORION, 11 Dec 2026)

"Right-clicking something on the dock and moving up through the window closes the dock."

lens.log, main Dock: `dock menu open: fg other app=false dock fg=true over pill=true clicked=true`, then on the next pass `fg other app=true dock fg=false over pill=true`, then nothing (the menu was gone before the pointer reached it; `over panel` never came on and the watcher never logged `clear=true`). The right-click activates the Dock for a moment and Windows hands the front straight back to the app you were in.

1. **The page no longer closes the menu on blur** (`DockSurface.tsx`). That hand-back fired a blur, the menu closed, and with the pointer above the icon the Dock hid. The watcher already closes menus on a click outside, another app taking the front, or the pointer staying away (`lens://dock-dismiss-menus`).
2. **The watcher never remembers a Lens window as "the app in front when the menu opened"** (`watcher::foreground_changed_since_open`). A menu opened while the Dock was in front remembered the Dock, so the hand-back counted as another app taking the front and closed the menu once the pointer left the icon. Every Dock, the extra ones too.

## Tests

- `watcher::own_app_window_tests::lens_app_windows_cover_a_dock_but_its_own_surfaces_do_not`
- `extra_docks::tests::search_holds_out_the_dock_of_its_own_display`
- `watcher::hide_robustness_tests::a_right_click_menu_survives_the_pointer_moving_up_to_it`
- `src/__tests__/dockMenuBlur.test.ts`
- The existing `extra_docks` and `watcher` suites.

## Still to check on the 3-display PC

- Maximise Now Playing on each display with "When windows overlap": that display's Dock hides, and the pointer at its edge brings it back.
- Open Search from the Dock on the right display: that Dock stays while Search is in front.
- Right-click an icon on each Dock and move up into the menu: the menu stays and the Dock stays.
