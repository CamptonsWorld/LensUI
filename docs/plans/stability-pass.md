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

Pages (frontend):

| ID | Sev | What could happen | Fix |
|---|---|---|---|
| F2 | S2 | The failsafe's 30 s "healthy" reset beat its 60 s row: a page that crashed 35 s after every load counted as a first crash each time and reloaded for ever | One ten-minute window is the only reset; only Try again clears the count (`policy.ts`, `SurfaceBoundary.tsx`, FAILSAFE §1) |
| F1 | S2 | Every screen's Dock, Top Bar and wallpaper reported ready, beat and hid under the main label: a live second-screen Dock kept a dead main Dock "alive", and a crashed side wallpaper hid the main one | Each window speaks under its own label (`main.tsx`); failsafe notices only in the main Dock |
| C1 | S2 | Do not disturb lived in two places (Lens Core and a page copy); opening the bell pushed the stale copy back into Lens Core | `useDnd`: Lens Core is the only switch; the bell, Calendar and the notification window read it and follow `lens://dnd-changed`; all senders carry the switch; a backup restore sends it too |
| C9 | S3 | `/transcribe` sent `opts`, the command takes `options`: it always failed | Sends the full options |
| F7 | S3 | The Dock's visualizer asked for the sound level 8 times a second while the Dock was auto-hidden | Paused while the Dock is hidden |

Small Rust follow-ups with these: a closed extra Dock's label leaves the ready set
(`extra_docks.rs`), and the wallpaper ready comment is current.

Input hooks:

| ID | Sev | What could happen | Fix |
|---|---|---|---|
| H7 | S2 | PR 191's "no button down" check ended every Alt+drag on its first move | Check removed; a missed button-up is handled by the gap reset (H14). A test keeps the check out |
| H14 | S2 | Gestures were reset only when a full-screen app paused input, not when the hook itself had a gap: a drag or Magic hold whose button-up was missed lived on | Every drop, reinstall, rest and stall runs the same resets, keyboard included (`input.rs` `reset_gestures`) |
| H1/H3 | S2 | Only the mouse hook could rest; a keyboard hook Windows kept dropping, or a hook thread that kept stalling, was put back for ever | Drops and stalls count per hook (`HookDrops`); 3 in 10 min rest that hook for 5 min. A keyboard drop counts only when Windows saw a typing key the hook missed and the refreshed hook then hears keys, so a game controller or an admin window never triggers a rest |
| H2 | S2 | Magic's gesture check ran for every click inside the mouse hook, asked the shell whether the user was busy, and `GetWindowTextW` on Lens's own windows waited on Lens's UI thread | Only the trigger button is checked; no shell query in the hook; `InternalGetWindowText` (sends no message). Alt+drag's begin dropped its shell query too |
| H6 | S2 | A missed Alt-up (Ctrl+Alt+Del screen, dropped hook) left Lens thinking Alt was held: a plain Tab opened the Overview | Each Tab-down checks Alt with Windows; a gap forgets modifiers and cancels an open cycle (`win_keyhook.rs`) |
| L18 | S3 | A replaced hook thread kept time-critical priority while stuck | Lowered to normal when it's abandoned |
| H15 | S3 | A protected key-down (Ctrl+Shift+Esc and the like) passed but its key-up could be swallowed; Esc cancelling Lens's Alt+Tab counted as protected Alt+Esc | Forced key-downs pass their key-up; Lens's own Alt doesn't make Esc protected, Ctrl+Shift+Esc still is |

Already covered by PR 188: H5 (End task could end dwm.exe or Explorer), H10 (taskbar show/hide
waited on Explorer), part of C2 (the widgets key follows its setting) and the renderer reload cap
behind L6.

## Wave 2 (next, S2 by likely impact)

What CAMPTOP's own logs say (lens.log and lens.log.1, guardian.log, Dec 15-16, read 2026-12-17):
- **Main thread held 40 times**, most at start-up while windows are built, about 20 while running.
  The worst while running: `music_spotify_status` held it for **10.4 s** and `music_history` for
  2.5 s. Both are plain (non-async) commands that read files and decrypt tokens on the main
  thread: make them `#[tauri::command(async)]` first, it's two lines. A resolution change (a game
  switching to 800x600) held it 6.5 s while the wallpaper re-attached to WorkerW (H12/D4).
- **18 mouse hook drops**, in bursts of three right before the two bad moments: 12:35 MST, then
  WebView2's browser process ended (every page, kind 0); 13:43 MST, main thread frozen, then Lens
  ended from Task Manager. PR 191 plus wave 1's rests cover the drops; the freezes are this wave.
- **The fresh start at 12:35 didn't come back**: the guardian logged an exit from outside and
  started nothing; Campton started Lens by hand 10 minutes later. That build was a development
  build, the case wave 1's `dev-restart` note and `Lens-Live.bat` loop fix (D3).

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
- **Hold-to-talk gap reset** (`voice/keyhold.rs`): a key-up lost to a hook gap leaves it
  listening; it needs an `input_gap` like the others.
- **`drag_is_stale`** in `win_altdrag.rs` reads the drag's own button, which always reads up; in
  practice 8 s without mouse events ends a drag. Harmless, but its comment is wrong.
- **Mouse rest false positive?** If Windows hides mouse events over an elevated window from the
  hook, three such spells in 10 minutes could start a mouse rest (PR 191). Check on the PC.
- **F1 follow-up** the load guard watches only the main Dock and Top Bar; other screens' copies now
  beat under their own labels and could be watched too (`loadguard.rs` takes `&'static str`).

### Wave 2a (before the 0.7.5 release: small and safe)

| ID | What could happen | Fix |
|---|---|---|
| Log | `music_spotify_status` and `music_history` held the main thread up to 10.4 s | Async commands (`commands/music.rs`) |
| H9 | Hold-to-talk started a thread inside the keyboard hook under its lock; a failed start poisoned the lock and the feature stayed dead; a lost key-up left it listening | One timer thread started with the feature (errors handled), poison-proof locks, `input_gap` in the watchdog's gap resets (`voice/keyhold.rs`, `voice/hold.rs`) |
| R3 | Undo records for Windows changes were best-effort; the change went ahead without them, and a 0-byte accent record was kept for good | Accent, Print Screen, the auto-hide marker, the system settings backup and the desktop.ini backup are written whole; without a record the change is skipped (`UNDO_NOT_SAVED`) |
| R7 | Window rules, clipboard policy, plugin state and storage, templates, play history, AGENTS.md and agents.json were written in place; desktop.ini stayed visible after a failed write | `win_backup::write_atomic`; desktop.ini is hidden again on every path |
| F5 | Two failed `get_config` reads at start left the Dock and Top Bar blank for good | Retries with growing waits (0.5 s to 10 s) until a read or a pushed config arrives (`useLensState.ts`) |

Wave 2b (after the release; each needs more care or a PC): H11, H8, H12/D4, R5/R8, F3/F6, F4, H4
crash path, L9/L10, C2, the load guard for other screens, and making `open_dock_popout_tab_cmd`
async.

### Wave 2c: crash recovery (Campton, 2026-12-22)

Campton: "sometimes lens crashes into edge and blocks lower half of screen when ram and cpu spike
and has no way to self recover or reset safely." CAMPTOP's logs (`lens.log`, `guardian.log`,
`crashes\`) show three runs:

- **Fri 2026-12-18, 4:31 PM to 11:19 PM MST.** The renderer every Lens page shares hung (WebView2
  `RENDER_PROCESS_UNRESPONSIVE`, kind 2). The load guard reloaded the Dock, Top Bar and desktop tab
  into the same stuck process for almost seven hours ("did not come back; restart Lens to try
  again", every 30 minutes), and the Docks on the other two screens, the desktop widgets and Snip
  stayed frozen on screen. It ended when Campton quit Lens.
- **Mon 2026-12-21, 10:45 PM.** The renderer exited (kind 1): every page at once. The guarded three
  came back; the others' windows were only reloaded, never hidden, and the dev server was not
  answering, so they kept WebView2's error page ("crashes into edge"). Each extra Dock is a
  1920x760 window from y=320 (2560x1330 on the left screen): most of its screen.
- **11:17 PM.** A Lens started into the same PC aborted 8 s in: `memory allocation of 45042732
  bytes failed`. The next one panicked in tao (`either event handler is re-entrant`, runner.rs:246)
  during start-up; its report is `crashes\crash-001797927375205.txt`.

| What could happen | Fix |
|---|---|
| A dead page's window stays on screen (error page or frozen frame), over most of a screen | Every Lens window whose renderer exits or hangs is cloaked at once and comes back when its page reports ready (`renderer::step_aside`, `page_back` from `surface_ready_cmd`); the hang cloak leaves it cloaked |
| A dead Dock still takes clicks (a menu open when it died made the whole window take every click) | A down Dock is click-through and its menu flag is cleared (`watcher.rs`, `extra_docks.rs`) |
| A hung shared renderer is reloaded into for hours | Confirmed with the load guard's probe, then ended (`renderer::end_shared_renderer`: Lens's own environment's renderers only, `msedgewebview2.exe` checked, 60 s apart, 3 in 30 min); the guard's dead probe ends it before any reload |
| "Restart Lens to try again" is the end state | After the guard gave up and two more quiet tries, Lens starts a fresh Lens (`loadguard::restart_for_pages`: once in 30 min, not while building an update, not under 1 GB of memory, only with a guardian or Lens Live to start it again) |
| No safe way to reset | Tray icon: **Restart Lens** (native menu; quit then fresh start, or the update swap without a guardian) |
| A Lens started into no memory aborts at once | The guardian waits up to 3 min for 1 GB of memory before starting Lens again (L9, first half) |
| Renderer failures don't say whether memory was behind them | The log line adds "Windows has N MB of memory left" under 2 GB |

Next for this, not in the PR:
- **tao re-entrancy panic at start** (`RedrawRequested` dispatched while the event handler runs:
  some main-thread call pumps a paint). Find the call from a symbolized backtrace; until then the
  guardian's relaunch covers it.
- **Two engines** (Dock, Top Bar and desktop tab in one renderer, everything else in another) is
  built on top of this: [`engine-split.md`](engine-split.md). Only the failing page's engine is
  ended.
- With separate renderers (`func.sharePages` off) a hung page still only gets a reload.
- A key that restarts Lens when the bottom of the screen is covered (the tray sits there): needs a
  free shortcut and Campton's pick.
- Does `TrySuspend` on a hidden page (`app/suspend.rs`) ever stall the renderer the others share?
  The 7-hour hang began with no memory note; worth a test on the PC.

Tried on CAMPTOP (2026-12-22, three screens, Lens Live from `b048ebe`, with the PC's real settings).
The largest renderer under Lens's `--process-per-site` WebView2 browser was crashed with
`Stop-Process` and, after the pages came back, the new one was frozen with `NtSuspendProcess`:

| | Crash | Freeze |
|---|---|---|
| Lens windows stop covering the screen | 0.4 s | 38 s |
| Pages back | about 5 s | about 43 s (the animated wallpaper about 99 s) |
| A window took clicks while its page was down | only in the first 0.4 s | yes, until 38 s: the full-screen setup window (the test build was a new version) and, for 0.3 s at 3.5 s, the desktop widgets window. The Docks and Top Bar let clicks through throughout |
| What ended it | WebView2's kind 1 event | The load guard's probe: "Lens's pages share one renderer and it stopped answering (the topbar page); ended it" |

Nothing restarted Lens, so the self-restart and the tray's **Restart Lens** were not exercised.

Next, before 0.7.6 ships:
- **A freeze clears in seconds, not 38** (built on release/0.7.6, after the two-engines change).
  With no clicks WebView2 raises no kind 2 event, so only the guard's 20 s check and two 5 s probes
  found it. Now a guarded page that beat on time (gap under 6.5 s) and goes 8 s quiet is asked at
  once (`loadguard::early_probe`). When that 3 s ask goes unanswered and Lens's main thread is free,
  every window of the Desktop engine steps aside as hung (`renderer::suspect`). A heartbeat from any
  of its pages brings them back (`renderer::engine_answers`), and an unanswered second ask ends the
  renderer as before. Expected: off screen about 6-11 s into a freeze, pages back about 20 s in.
  To try on CAMPTOP with the 0.7.6 switch. The Rest engine (Settings, Search, desk widgets) has no
  heartbeat: it still waits for WebView2's kind 2 event, raised once someone clicks into it.
- **Lens-Live.bat ended the Claude app's Lens tools** (fixed in 0.7.7). Lens-Live.bat and
  Lens-Stable.bat now call `quit-lens.ps1 -Force`, which ends only the Lens on the desktop.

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
- Alt+drag a Notepad window, and Alt+right-drag to resize it (H7).
- Lens Alt+Tab on: Alt+Tab, Tab, Esc cancels; Ctrl+Shift+Esc mid-cycle opens Task Manager;
  Ctrl+Alt+Del, Cancel, then a plain Tab moves focus and opens nothing (H6, H15).
- Magic on Hold-right: left and middle clicks behave normally (H2).
- DualShock plugged in, 15 minutes of reading and some typing: no keyboard rest (H1).
- Type in an admin terminal for 10 s, three times: no keyboard rest (H1).
- With window styling on and a light Windows theme, quit Lens: title bars go back to light (H4).
- `lens.log` says "Watching the desktop compositor (dwm.exe N)" a few seconds after start (D1).

## Status

- 2026-12-25: wave 2b and the follow-ups from the freeze work are in batch 2 of the whole-app fixes
  ([whole-app-fixes.md](whole-app-fixes.md)), in 0.7.7. Crash recovery shipped in
  0.7.6 (PR 204). On CAMPTOP a freeze clears in about 19 s: windows step aside after 9.7 s and the
  frozen renderer is ended at 14.7 s.
- 2026-12-22: wave 1 and 2a shipped in Lens 0.7.5 (PR 193). Wave 2c (crash recovery, PR 196) tried
  on CAMPTOP: a crash clears in 0.4 s, a freeze in 38 s (to shorten next). It goes into 0.7.6 with
  the two-engines change (PR 197).
- 2026-12-21: wave 1 merged into release/0.7.5 (PR 192, with 188/189/191). Wave 2a in its own PR.
- 2026-12-17: audits done (96 findings), wave 1 in one PR stacked on 188/189/191: 17 Rust items,
  5 page items, 7 input items. Windows clippy (cross-compiled, `-D warnings`) clean; all 2,267 Rust
  unit tests and the touched frontend tests pass on Linux. Waiting for the full Windows check
  (`ready`) and Campton's yes. Wave 2 next.
