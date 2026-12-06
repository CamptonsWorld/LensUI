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

- 2026-12-06: assessment written; wave 1 started.
