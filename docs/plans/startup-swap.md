# Start-up swap and the Lens pin size (study plan + hand-off)

Asked by Campton, 2026-12-04: "the rack icon for Lens is slightly smaller than the circles for
Chrome" and "make sure that the loading bar ... actually functions instead of glitches everything
around ... a seamless swap with only the visual of the dock appearing".

## What was wrong

**The Lens Browser pin.** `lensBrowserIconSvg` drew the lens's silver rim out to 28 of 32 (56 of
64 px). Lens's own tiles run 2 to 62 and round app icons such as Chrome fill about the same, so
the lens sat visibly smaller on the Dock.

**The loading bar.** Campton's `lens.log` shows every start logging "Lens takes over the desktop
after 0.0s (3 of 3 pages ready)" *before* the bar's page even loaded. The Dock, Top Bar and
desktop tab pages finish loading while the config windows are built, ahead of `run_setup`, so by
the time the bar opened Lens had already switched. The bar's window was built visible, so it
appeared for a split second with its fade-in half done, never got its "done" call (the page had
not loaded yet), and was destroyed 320 ms later. The fade-out also had a bug: replacing the
`in` animation with `out` dropped the card to its base opacity 0 during the 120 ms delay, so a
bar that did finish vanished instead of fading. Its shadow ran past the window's edge and was cut
off in a hard line.

**Pop-in on other displays.** DESIGN.md §9.4 says "Docks on other displays wait too", but the
reveal never waited for them: they were built after the switch and appeared a second or two later,
one by one (the 2560 px display's Dock is even placed twice).

## What changed (PR on `claude/project-thread-fa9red`)

- `src/icons/lensApps.ts`: the lens grows by `LENS_BROWSER_GROW` (30/28) so its rim reaches 30 of
  32, the tiles' edge. Test in `lensAppIcons.test.ts`.
- `app/boot.rs`: the bar's window is built hidden (`tauri.conf.json` `visible: false`) and comes on
  screen (no-activate) only when its page has painted (`lib.rs` `on_page_load`) and Lens has not
  switched yet. A fast start shows no bar at all. A bar that came up stays at least 700 ms
  (`MIN_ON_SCREEN`) so it never blinks, then fills and fades as the Dock appears. Click-through
  now goes through `place::set_click_through` (Tauri's call does `ShowWindow(SW_SHOW)`, which
  would have shown the hidden bar early). The bar opens first thing in `.setup`.
- `public/boot.html`: fades in on `lensBoot.show()`, fade-out holds full opacity through its delay,
  flat matte card (solid fill, 1px edge, no shadow, no blur).
- Campton asked for "a cooler more accurate loading bar": the bar is now three segments, one per
  real page (Dock, Top Bar, Desktop). A segment fills the moment its page reports ready
  (`boot::steps`, fed by `loadguard::ready_pages`), segments still loading run a short sweep, and
  the label names what is loading ("Loading the Top Bar", "Docks on other screens", "Ready"). The
  fake creep is gone. The Lens logo replaces the old orb (a copy of `lensBrowserIconSvg`, kept in
  step by a test).
- `app/loadguard.rs` + `app/extra_docks.rs`: once the three pages are ready, the reveal waits up to
  4 s for every other display's Dock to be built and loaded, so all Docks appear in one moment.

## Still to check on a real PC

- Cold start on CAMPTOP (three displays): no bar on a fast start, or one bar that fills and fades;
  all three Docks appear together; nothing else moves.
- Not changed, by design: maximised windows grow by the taskbar's height when the taskbar hides
  (Windows re-lays them out). If that still reads as "snapping", the next step is to keep the work
  area and only hide the taskbar's window; that is a behaviour change for Campton to decide.
- Wallpaper windows for other displays still attach on their own timing (`sync_extra_wallpapers`).
