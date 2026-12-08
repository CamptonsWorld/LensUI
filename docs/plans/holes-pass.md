# Lens holes, glitches and performance pass (2026-12-06)

Campton, 2026-12-06: "Today is a big performance pass for Lens, including holes, glitches, things
I'm missing", assessed first, then run as a Fable pass. This is the study plan and the living
status. The freeze where window buttons vanish and a spinner blocks closing, main-thread
blocking, PR 94 and the galaxy / see-through Dock items belong to the "Find what makes Lens lag
and fix it" thread (`docs/plans/performance.md`). The "Start Lens?" prompt at start-up has its own
thread. This pass covers everything else.

## Evidence

Read-only from CAMPTOP, `%APPDATA%\LensUI\logs` (9,363 lines of lens.log, guardian.log):

| Signal | Count | What it means |
|---|---|---|
| Guardian: "Lens ended without putting things back" | every exit in the log (9 of 9) | Lens never finishes its own clean-up; the guardian restores taskbar, window colours, wallpaper and tray each time |
| Two Lens shells at once | today 15:33 (Lens 23304 and 30652) | PR 90 (single shell) is green and unmerged |
| `quit_lens` held the main thread | 5 times, up to 5.4 s | Quit freezes every Lens window while it restores |
| "Placing the Dock and bars is taking long" | 102 | main-thread stalls (lag thread) |
| Placement "landed at ... instead of ...; placing again" | 55 | side-display Dock lands at the wrong spot, then is moved: a visible jump |
| Side-display Dock `hide=overlap` flipping shown/hidden | dozens per session | the Dock pops in and out over a window that covers it ("held out" toggles) |
| Top Bar "stopped answering ... reloading it" | 3 | a visible Top Bar flash |
| "Windows dropped the mouse hook" | 12 | the hook thread missed Windows' timeout while the PC was busy; self-healing, low priority |
| `apps_installed` held the main thread | 5.6 s once | first open of the app list |
| Start-up | Dock and Top Bar ready after 3.1-5.6 s | the start-up feel is also the "Start Lens?" thread's |

From the repo: the wide scan's open list (`docs/fable-pass/HANDOFF.md`), Fable chunks A2 and
B2..E3 never started, Dock first paint grew ~520 to ~890 ms (perf baseline, PR 67), 20 open PRs.

## Ranked list

1. **Freeze: window buttons vanish, spinner, can't close.** Lag thread (owned there).
2. **Two Lens shells at once.** Merge PR 90 (green). No new code.
3. **Every exit is unclean.** `quit_lens` runs its restore list on the main thread (5 s freeze),
   and exits that are not Quit (sign-out, shutdown, crash-free kills, update swaps that fail)
   never run it. Make Quit async with the restore off the main thread, run the same restore on
   `WM_ENDSESSION` / console close, and log which step is slow.
4. **Side-display Dock jumps and flickers.** Placement retries 55 times and the overlap rule
   flips shown/hidden while a window sits under it. Find why the first placement misses on
   negative-coordinate / mixed-DPI displays, and add hysteresis to the overlap hide.
5. **Top Bar Search closes as it opens.** `search_click_outside` in `watcher.rs` reads the opening
   click as a click outside (seen in CI, Fable chunk A2).
6. **Lens Browser holes from the wide scan.** https-only loop with no fallback (`host.rs` ~402),
   and the "Ask where to save" dialog opened inside the download-starting handler (needs
   deferral, ~451).
7. **Dock first paint 520 to 890 ms.** Profile the Dock bundle, split what isn't needed for the
   first frame.
8. **Slow first-use commands**: `apps_installed` (5.6 s) and `list_plugins_cmd` off the main thread
   and cached. (Coordinate with the lag thread; they own the sync-to-async sweep.)
9. **Top Bar reloads by the load guard.** Check whether the 3 reloads were real hangs or a
   stall-blind probe; the guard should never reload a page while the main thread is stalled.
10. **Mouse hook drops.** Low priority; confirm the handlers do no blocking work.

## Fable pass, wave 1

Items 3, 4, 5, 6 and 7, one Fable agent each, combined into one PR. Items 1 and 8 stay with the
lag thread; item 2 is a merge.

## Status

- 2026-12-06: assessment written; wave 1 done in one PR (branch claude/project-thread-s5kye2):
  - Item 3 clean exit: quit_lens async, tray Quit on its own thread, RunEvent::Exit no longer repeats the restore, slow restore steps logged, new guardian/session.rs puts things back on sign-out/shut down/restart, console close marks clean, journal write retried. Root cause by code reading: no WM_ENDSESSION handling, power buttons don't mark clean, dev launch bat and build script force-kill Lens. power_action_cmd left alone.
  - Item 4 side-display Dock: crossing to a display with other scaling made WM_DPICHANGED resize the Dock (1.75x on the 175 % side screen); place_window now hops in two planned steps. Overlap flapping: global attention (flashing app) held every Dock out for 5 s per request; now once per 60 s, and uncovered counts only after 250 ms clear. One rule (extra_docks::Steady) for main and extra Docks. The log shows both Docks "held out" together while covered, which fits.
  - Item 5 flyout open-click race: outside_click::gate arms only after the flyout is up 250 ms with no button down; Search, Quick settings, Launcher, Dock Settings and Dock menus.
  - Item 6 browser: https upgrade tried once per tab, a bar asks "Open anyway / Stay here" (browser/secure.rs); Save as dialog runs after a WebView2 deferral (browser/save_ask.rs).
  - Item 7 Dock first paint: Magic apply bridge, Ask panel, plug-in slot, music card and the Backdrop Lab notice load after first paint (Dock JS before paint 955 to 716 KB). Most of the 520 to 890 ms baseline jump is the harness linking all 88 CSS files on top of main.css (~480 ms); fix belongs to the perf tooling owner (tools/robust/build.mjs, tools/parity/build.mjs).
  - Needs CAMPTOP: every item; Windows-only code was reviewed but not compiled here.
- 2026-12-06, Wave A smooth Quit (on top of wave 1): Quit sends `lens://leaving`, every page fades on
  the soft exit (`.lens-leaving`, `--lens-dur-exit`, reduced motion respected), and after 170 ms Lens
  hides every window but the wallpaper, plus its tray icon; the watcher skips its passes from then on
  (`commands::power::quitting()`). The restore then runs hooks, voice, MCP, previews, Alt-drag,
  workspace windows and the tray host together (bounded at 2.5 s), the styling revert meanwhile, then
  the taskbar and the wallpaper back to back and Explorer. The journal is marked clean only when no
  step was left running; otherwise `RunEvent::Exit` leaves it for the guardian too. The desktop-icon
  put-back starts as Lens hides and is waited for last; hidden pages are destroyed (one kept, so
  Tauri doesn't end the app early) before `app.exit`. `voice::shutdown()` left the main-thread exit
  path. `quit_lens` (Settings, the backup card, "Start Lens?") now hands over to the `lens-quit`
  thread at once. Target: Lens gone in about 170 ms, desktop settled by the slowest step plus the
  swap. Needs CAMPTOP to measure; the Lens Browser's tab pages don't fade (they are other sites),
  they go when the window hides.
- Next: items 8-10, Fable chunks B2..E3, useLensState living-sky import, CoachMark/Tour lazy, vite chunk merging.
