# Stability pass: what can take the desktop down (December 2026)

Campton, 2026-12-16: "accelerate your scanning of these types of bugs and the continuity and logic
of Lens overall with a deep pass." This is the study plan and the living status. It goes past the
three fixes for that day's incidents (PR 188 first-run safety, PR 189 Backdrop/compositor/full
disk, PR 191 mouse hook) and looks for the same failure classes everywhere in Lens.

## The incidents that started it (CAMPTOP, 2026-12-15/16)

- Backdrop drew on three screens until the PC ran out of commit memory. Lens aborted
  (`memory allocation of 4429408 bytes failed`), and the reloaded Backdrop page took the Dock and
  Top Bar down with it again (fixed in PR 189).
- C: had 27 MB free, so the page file couldn't grow. dwm.exe (the desktop compositor) crashed out
  of memory twice; Lens's Dock windows came back dead, leaving a frozen strip at the bottom of
  every screen until Lens was ended in Task Manager (PR 189: restart within seconds).
- Windows dropped Lens's low-level mouse hook 18 times in two days; every drop slowed every pointer
  move on the PC. Discord hung under the same memory pressure (PR 191).

## Method

Six read-only audits ran in parallel on `release/0.7.5` plus PRs 188, 189 and 191, one per failure
class. Each finding was checked against the code, with a failure scenario, a code quote, a minimal
fix and a confidence. The full reports (96 findings) are in the project folder:
`stability-pass/audit/` (`resources.md`, `shell-restart.md`, `input-hooks.md`, `lifecycle.md`,
`frontend.md`, `continuity.md`). IDs below are theirs: R resources, D Explorer/DWM/displays,
H hooks and other apps, L crash/restart loops, F frontend, C cross-feature logic.

Severity:
- **S1** can hurt other apps or Windows itself, or loop.
- **S2** Lens dies, freezes, loses settings, or leaves a window dead until a restart.
- **S3** slow degradation, or recovers by itself but visibly.
- **S4** minor.

No CAMPTOP test runs were needed for the ranking: the incident logs were already read by the PR 189
and PR 191 threads, and nothing on CAMPTOP was restarted or changed.

## Wave 1 (this PR, stacked on 188 + 189 + 191)

Everything that can hurt Windows or other apps, loop, or that breaks the fixes in 189/191 themselves.

| ID | Sev | What could happen | Fix |
|---|---|---|---|
| R2 | S1 | Lens's desktop hit-test freed memory inside Explorer that a late `LVM_HITTEST` still wrote to: explorer.exe (taskbar and desktop) could crash on a busy PC | One buffer per Explorer process, never freed (`win_desktop_input.rs`) |
| D1/L3 | S1 | The compositor watch from 189 may never see dwm.exe when Lens isn't elevated (dwm runs as `DWM-1`), so the dead strip would come back unchanged | Session from `WTSEnumerateProcessesW` too, and one dwm.exe on the PC is ours; logs once if it still can't see it (`fresh_start.rs`) |
| D2/L2 | S2 | One failed snapshot, then the same dwm.exe, counted as a restart: Lens quit for nothing and used up the guardian's 2-in-10-min limit | Only a different compositor seen twice in a row is a restart; failed reads never count |
| D3/L14 | S2 | On Lens Live (a development build) a fresh start quit Lens and nothing started it again | Lens leaves a `dev-restart` note; `Lens-Live.bat` starts Lens Live again (at most 3 times) |
| L11/D16 | S3 | A Quit, sign-out or update could turn into a fresh start | `restart()` does nothing while quitting, checked again after the 3 s settle |
| R1/L8 | S1 | The guardian's restart limit failed open: a record that couldn't be read or written meant unlimited restarts | Written whole (temp + flush + rename); unreadable or unsaved means no restart (`guardian/relaunch.rs`) |
| L4 | S2 | A Lens whose journal said it had quit cleanly was restarted if its process then ended with a crash code; also during Windows shutdown | Clean quit or handover = no restart unless Lens asked; nothing starts while Windows shuts down |
| L16 | S4 | Builds in `%USERPROFILE%\.lens-target` weren't seen as development builds | `*-target` folders count too |
| L5 | S2 | A Lens Browser tab's own browser process ending restarted all of Lens (Dock and Top Bar too), and crashed sites reloaded by themselves | The app-wide watchdog leaves `tab-*` to the browser's own handler (`renderer.rs`) |
| L7 | S2 | The stderr copier from 189 stopped on a failed read; after that every log line panics and Lens aborts | It never stops reading (`win_crash.rs`) |
| L1 | S2 | After 3 revives the load guard gave up but left the dead Dock marked ready: shown again at once, and the taskbar hidden behind it | Hide it and clear the ready mark before giving up (`loadguard.rs`) |
| R6 | S2 | A passing read error on config.json (antivirus, backup tool) saved defaults over every setting; atomic writes weren't flushed, so a power cut could leave an empty file | Retry the read; an unreadable file is never overwritten (a copy is kept before the first save); `write_atomic` flushes before the rename |
| R4 | S2 | Equalizer APO's system-wide `config.txt` was rewritten in place: a full disk or a crash could leave every app's sound broken | Written beside it, flushed, renamed (`music/eq.rs`) |
| H4 | S1 | Window styling set dark mode on other apps' title bars and never set it back (after Quit, Exclude or styling off) | Each window's own value is kept and given back (`win_dwm_engine.rs`). The crash path through the guardian is wave 2 |
| D5 | S2 | A per-display Dock whose build failed was never built again: that screen had no Dock, and no taskbar if it was hidden | Missing Docks are built again with growing waits, 10 s to 5 min (`extra_docks.rs`, `watcher.rs`) |
| C3 | S2 | Keyboard tiling took Ctrl+Alt+Space from Lens Command, and the keys Settings listed weren't the ones registered | Next/previous layout are Ctrl+Alt+PageDown/PageUp in both places; a test keeps them in step |
| H7 | S2 | PR 191's "no button down" check ended every Alt+drag on its first move (the swallowed button-down never reaches Windows' key state) | See the input hook items below |

Input hooks and the frontend failsafe are in the same PR (status filled in as they land):
H7, H14, H1, H3, H2, H6, L18 (input.rs, win_altdrag.rs, magic/win.rs, win_keyhook.rs) and F2, F1,
C1, C9, F7 (src/failsafe, main.tsx, notifications, Lens Command).

Already covered by PR 188: H5 (End task could end dwm.exe or Explorer), H10 (taskbar show/hide
waited on Explorer), part of C2 (the widgets key follows its setting) and the renderer reload cap
behind L6.

## Wave 2 (next, S2 by likely impact)

- **H11** the panic hook and the session-end restore have no time limit: one blocked step and the
  guardian never takes over. Run the steps on a helper thread, abort after about 3 s.
- **H12 / D4** Backdrop is parented into Explorer's WorkerW from Lens's main thread, which ties the
  two input queues together. Host it on its own thread, or detach while Explorer is hung. Needs a PC.
- **H8** tiling hotkeys make synchronous calls on other apps' windows from the main thread, plus
  `AttachThreadInput`.
- **H9** voice hold-to-talk spawns a thread and takes a blocking lock inside the keyboard hook.
- **R5 / R8** Snip copies the whole desktop several times with allocations that abort on failure,
  and keeps the last 8 full-size snips in memory (350-800 MB on 3 screens).
- **R3 / R7** undo records for Windows changes and other state files are written in place.
- **F3** Fluid and sand wallpapers have no WebGL context-lost handling (dead until restart after a
  GPU reset). **F6** Backdrop's render targets (~70-140 MB of GPU per screen).
- **F4** the shared localStorage quota fills (pictures, chat history), then writes fail silently.
- **F5** two failed `get_config` reads at start leave a blank Dock that still reports alive.
- **H4 crash path**: the guardian should give dark mode back too (needs the values in its journal).
- **L9 / L10** a relaunch after an out-of-memory crash should wait for free memory, pass
  `--safe-mode` through, and tell the person it happened.
- **C2** the launcher key: Settings offers a choice Lens doesn't register.

## Wave 3 (S3 and S4)

D6-D15 (icons after Explorer restarts, Backdrop reattach after 60 s, cloak retries, monitor sleep
rebuilds, Top Bar on every monitor following plug/unplug, tray icons after Quit, the guardian's hang
clock across sleep), R9-R16 (low-memory response beyond Backdrop, save failures shown, caption
worker queue, thread spawn failures, browser permission timers, capped logs and caches), H13-H19,
F8-F14, L12-L13, L15, C4-C13. Details and fixes are in the audit reports.

## Needs Campton's PC

Nothing here was run on Windows: the Rust was cross-checked for Windows (`cargo clippy
--target x86_64-pc-windows-gnu`, `-D warnings`) and unit-tested on Linux, and the `ready` label runs
the full Windows check. Worth trying once it's built:
- Alt+drag a Notepad window (H7).
- With window styling on and a light Windows theme, quit Lens: title bars go back to light (H4).
- `lens.log` says "Watching the desktop compositor (dwm.exe N)" a few seconds after start (D1).

## Status

- 2026-12-17: audits done (96 findings), wave 1 in one PR stacked on 188/189/191.
