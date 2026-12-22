# Lens architecture assessment: CPU and memory against other shells (study plan)

Campton, 2026-12-06: "Assess Lens CPU and memory compared to other UIs out there, and tell me if it
needs to be reworked, is working like normal, or needs a rewrite in Rust and a new architecture.
Don't build anything until you talk to me." Follow-ups the same morning: "add a smoother Lens quit
to the doc and pass" and "Lens is clearly not performance efficient on the backend, deep research
this too."

Research only. Three Fable studies fed this: public measurements of other shells (web), a code read
of the window and bundle architecture, and a code read of the Rust backend. Nothing was profiled on
Windows for this study; Lens's own numbers come from `docs/plans/performance.md` (CAMPTOP, after the
refresh, before PR 92/94/97). Code numbers are from `main` at `b13e5c4`.

## Verdict

**Rework, not rewrite.** Each Lens page costs what a WebView2 page normally costs. What is not
normal is how many pages stay alive, how much the always-on surfaces draw, and a backend that polls
the same Windows state from many threads and pushes it through one busy main thread.

- **Memory is about 2-3 times a comparable shell.** Seelen UI, the closest relative (also Tauri and
  WebView2), sits at 1.3 GB with defaults and 0.5 GB with a shared renderer. Lens was at 3 GB.
- **CPU is the real outlier.** 1.2 cores at rest is roughly 85 times the Windows taskbar and far
  above the 1-5 % Seelen users expect. Most of it is the animated wallpaper and see-through windows
  on the GPU; the backend adds a steady few percent and all of the freezes.
- **A full native rewrite is not justified.** It would cost 1.5-3 engineer-years (162k lines of
  TS/TSX, 46k of CSS, 177k of Rust), and the browser, Settings and plug-ins need a web engine anyway.
  Microsoft and the Seelen fork are fixing the same problem the cheap way first: share, suspend and
  reap webviews.
- **Native drawing pays only for the wallpaper** (and the cursor effects overlay). They are already
  canvas/WebGL, so a wgpu or Direct2D port is 3-5 weeks. A native Dock would be 12-20 weeks for
  parity and would still need web flyouts.

Targets after the pathway below: under 1 GB and under 5 % of one core at rest with a still
wallpaper, no main-thread stall over 100 ms, and Quit finished in under 300 ms.

## How Lens compares

Public numbers; dates and links in the sources section. "Est." marks an estimate, not a measurement.

| Product | Built with | Idle memory | Idle CPU |
|---|---|---|---|
| **Lens (CAMPTOP, before PR 92)** | Tauri + ~40 WebView2 pages | **~3 GB** | **~1.2 cores, GPU ~45 %** |
| Seelen UI, defaults | Tauri + 12 WebView2 pages | 1.29 GB (9 renderers at 80-143 MB) | users expect 1-5 % |
| Seelen UI, `--process-per-site` | same, one shared renderer | 0.51 GB | n/a |
| Zebar (bar) | Tauri + WebView2 | 43 MB per idle widget renderer | n/a |
| Windows 11 taskbar | native | n/a | ~1.4 % of one core |
| Lightbar (taskbar + Start) | Rust, Win32 + GDI | 11 MB | 0.3-1.6 % of one core |
| Open-Shell, Rainmeter | native | 5 MB; 6-65 MB with skins | Rainmeter 3-8 % |
| GNOME Shell / KDE plasmashell | GJS / Qt | 268 MiB / 291 MiB | n/a |
| macOS WindowServer | native | 155-212 MB | n/a |
| Wallpaper Engine | native + CEF | ~270 MB | 5-12 % (scenes), pauses when covered |
| Teams / new Outlook | WebView2 | 963 MB / 490-636 MB | GitHub's WebView2 app at 40 % of a core was filed as a bug |

What this says:

1. **Per page Lens is normal**: about 75 MB a page against Seelen's 80-143 MB. The count is the
   problem.
2. **A shared renderer is the biggest proven lever.** Seelen went from 1.29 GB to 0.51 GB with
   `--process-per-site` (the trade: one page crashing restarts its siblings).
3. **Microsoft's own guidance** is one environment, `MemoryUsageTargetLevel = Low` on inactive
   webviews and `TrySuspendAsync` on hidden ones. Lens uses none of these today.
4. **Microsoft is moving Widgets and Run off WebView2 to WinUI 3** (July 2026), the same direction
   as a native wallpaper, but only for its smallest always-on surfaces.
5. **Native toolkits for small surfaces**: Slint 30-50 MB, egui/iced 140-177 MB with wgpu, raw
   Win32/Direct2D est. 5-20 MB; all sit at 1-4 ms CPU a second when idle.

## What Lens runs today

### Pages

- `tauri.conf.json` declares 42 windows; 38 are see-through.
- **14 are alive at rest on a 3-display PC with default settings**: Dock plus 2 extra Docks, Top Bar,
  notifications, desktop tab, wallpaper (built even when wallpaper is off, `tauri.conf.json:188`),
  cursor effects (full-screen, hidden), and Settings, palette, widgets, Quick settings, launcher
  and overview (built in the background at start-up, never closed, `app/setup.rs:408-427`).
- **Only 7 first-use windows are reaped** after 10 minutes hidden (`app/setup.rs:93-94`). About 20
  others (command, approval, now playing, apps, voice HUD, conversation, Lens menu, Magic, snip,
  tour, dashboard, desk widgets, edge shelf, gestures, presence, lyrics, core apps and more) stay
  alive once opened. That is how 14 grows to 40 over a day, plus per-display wallpapers and pets.
- **All shell pages share one WebView2 environment** (one browser and one GPU process) but each has
  its own renderer. Lens Browser tabs use a second environment per profile (`browser/host.rs:395`).
- **No memory knobs**: no `MemoryUsageTargetLevel`, `TrySuspend`, renderer limit or
  process-per-site. `webview2-com` and `with_webview` are already in the code
  (`app/renderer.rs:87-211`), so all of them are reachable without new dependencies.

### Front end

- One Vite build, one entry. Each window lazy-loads only its surface, but **every window loads a
  441 kB JS / 100 kB CSS entry** that includes themes, Studio, Guide and autocorrect, and mounts
  coach marks, tours, PresenceTwin and autocorrect even on overlays like cursor effects and the
  wallpaper (`src/main.tsx:147-166`, `:207-222`).
- The Dock parses about 1 MB of JS and 280 kB of CSS, three times on three displays.
- Bundle size is not the memory driver; the renderer per page is.

### Backend

177k lines of Rust, about 45 named long-lived threads plus ~170 other `thread::spawn` sites, 902
commands. Estimated **120-160 thread wake-ups a second at rest**, several hundred while the mouse
moves: roughly 3-6 % of a core in Rust, plus the main-thread work it causes. The freezes are a
main-thread queueing problem, not raw CPU.

Correction to `performance.md`: commands are **589 sync / 308 async**, not 830 / 54 (`async fn`
commands were not counted).

Top backend costs (estimates from code, not profiled):

| # | Where | What | Fix | Effort |
|---|---|---|---|---|
| 1 | `app/setup.rs:466-486`, `win_windows.rs:344-476` | `lens://windows-changed` broadcasts the full window list with a PNG data-URL icon per window, up to 8 times a second, to 7 page types including hidden ones. Failed icon reads are retried every time (`win_windows.rs:329`). Likely 100-300 KB per event per page through the main thread. | Icons sent once by key, diffs only, `emit_to` visible listeners, cache failures | M |
| 2 | `app/watcher.rs:539`, `375-456`, `573`, `608` | 65 ms watcher does a full `EnumWindows` every pass (desktop-tab overlap), clones the whole `LensConfig`, `FindWindowW` for toasts, ~15 window lookups. 1-3 % of a core, always. | Overlap on WinEvents; pointer timer only near an edge; `Arc<LensConfig>` | M |
| 3 | `app/extra_docks.rs:500-504`, `watcher.rs:1055` | Each pass clones the window map and calls `current_monitor()`, a blocking Tauri getter FastWin missed: ~30 main-thread round trips a second on 3 displays. | `MonitorFromWindow` on the calling thread | S |
| 4 | `win_events.rs:176-192`, `win_caption_engine.rs:2673-2700`, `win_tiler.rs:1841-1862` | Three separate global WinEvent hook threads; caption engine and tiler hook `LOCATIONCHANGE` globally even with tiling off, so every cursor move wakes them. | One hook thread, typed fan-out, `LOCATIONCHANGE` only when needed | M |
| 5 | `commands/theme.rs:131-290`, `config.rs:1001-1030` | Config save on the main thread: 3 clones, ~5 serde passes, read + write + rename, then broadcast the whole config. 1.1 s seen in the log. | Save queue on a worker, coalesce, emit only the patch | M |
| 6 | 589 sync commands | Each freezes every window for its length. Worst: config saves, `open_dock_popout_tab_cmd`, `toggle_palette_anchored`, `quit_lens`, `snip_record_start`, backup import/export, `list_tray_icons_cmd`, directory listings, cleaner (waits up to 10 s), `set_dock_pill_width` (sleeps). | Disk/registry/process/COM/network/other-app work on a blocking pool; ordered setters on one serial queue | M |
| 7 | `win_caption_engine.rs:2704`, `2389-2399` | 220 ms timer runs a full window sync (EnumWindows, maybe screen reads) forever. | Sync on events plus a 2-5 s safety resync | S |
| 8 | `win_dwm_engine.rs:630-643` | With in-app styling on: all-process refresh every 1.5 s. | Process-start events or a 15 s names-only check | S |
| 9 | 8 lazy pollers (40-250 ms) | Sleep-and-check dirty flags that never stop: ~70 wake-ups a second. | Condvar / channel / park | S |
| 10 | `bridge/ipc.rs:617`, `win_mcp.rs:1361`, `mobile/mod.rs:239`, `music/remote.rs:587` | Non-blocking accept with 60-150 ms sleeps for idle servers. | Blocking accept | S |
| 11 | async commands with blocking bodies | Blocking work inline on tokio workers; `spawn_blocking` in ~12 places. A 21 s Windhawk check can starve all async IPC. | `blocking!` wrapper as the convention | S-M |
| 12 | `fastwin.rs:179-200`, `watcher.rs:1083`, `win_wallpaper.rs:1063` | Display list every 750 ms, display key every 2 s, wallpaper cover check every 1 s, all via the main thread. | `WM_DISPLAYCHANGE`, `WM_DPICHANGED`, foreground event | S |
| 13 | Front-end polling | Dock visibility every 1.5 s (sync), Top Bar media every 2 s, keyboard layout every 2.5-5 s, heartbeats, desktop lists every 5 s; Settings-open re-broadcast about once a second. | Push events (music service is already event-driven) | S |
| 14 | `Cargo.toml` | Release `opt-level = "s"`; 15 `reqwest::blocking` clients each with a runtime thread. | `opt-level = 3` (keep "s" for the hook DLL), one shared client | S |
| 15 | 249 global `Mutex` statics | Config cloned whole at ~45 sites. Low contention, allocation churn. | `ArcSwap` snapshot for config | S |

Already fine: mouse/keyboard hooks only while claimed, music service, clipboard listener, shell
hook for attention, in-memory logging.

Lean shells (komorebi, GlazeWM, Seelen, Windhawk) keep one WinEvent thread feeding one state owner,
enumerate windows once, then send diffs. Lens can move overlap, auto-hide, taskbar re-hide, theme,
display, wallpaper pause, caption sync and all dirty-flag sleepers to events. Only pointer-near-edge
logic needs a timer, and only while the pointer is near a bar.

## Smoother Quit

PR 101 (thread "Assess and run today's performance pass", branch `claude/project-thread-s5kye2`)
already makes Quit async, runs the tray Quit on its own thread, times each restore step over 200 ms
in lens.log, and adds `guardian/session.rs` so sign-out and shut down put things back. The 5.4 s
freeze goes away. Build on it; don't redo it.

What will still feel rough after PR 101 (read from code, not seen on the PC):

- **Nothing acknowledges the click.** The Dock and Top Bar stay drawn and clickable for the whole
  restore.
- **The desktop is taken apart under the live Dock**: focus dim drops, every app's title bar
  repaints (`win_dwm_engine.rs:850-883`), workspace windows reappear, the wallpaper swaps, icons
  slide back.
- **Taskbar and Dock overlap**: the taskbar returns (restore step 9) while the Dock is on screen,
  maximised windows re-lay-out, then all Lens windows vanish at once with no fade.
- **Blocking waits remain**: desktop icons up to 2.5 s (`win_taskbar.rs:22-24`,
  `icon_room/mod.rs:267-276`), tray host thread join (`win_tray.rs:884-887`), hook engine stop.
- **A hitch at the very end**: `voice::shutdown()` and 14+ webview teardowns on the main thread in
  `RunEvent::Exit`; the watcher keeps placing the Dock during the restore.

The smooth version (goal: Lens gone in under 300 ms, desktop settled in under 500 ms):

1. **Fade first.** One "leaving" event: every visible surface fades out in ~150 ms
   (DESIGN.md §5.0 soft close), then all Lens windows hide and the watcher stops placing.
2. **One swap.** With Lens hidden, bring the taskbar back and detach the wallpaper back to back, the
   mirror of the start-up "one switch" (DESIGN.md §9.4). The taskbar never overlaps the Dock.
3. **Parallel steps.** MCP stop, tray host, previews, Alt-drag, workspace windows and icon put-back
   run together; the styling revert stays just before the taskbar.
4. **Waits off the visible path.** Lens can outlive its windows by a second to finish the icon put-back
   quietly; the guardian journal already covers a kill during that tail.
5. **Tidy exit.** `voice::shutdown()` into the off-thread restore; destroy hidden webviews before
   `app.exit`.

## Pathway

Each wave is one PR, measured before and after on CAMPTOP (Task Manager totals, `msedgewebview2`
count after an hour, lens.log stall lines, and a new wake-ups/emit-bytes counter).

### Wave A: quickest wins (about 1 week, low risk)

1. **Reap every first-use window**, not 7 (`REAPABLE`, `app/setup.rs:94`). Likely the biggest single
   cut in the 14-to-40 drift.
2. **Suspend what stays built**: `TrySuspend` + `MemoryUsageTargetLevel::Low` on hide for Settings,
   palette, widgets, Quick settings, launcher and overview via `with_webview`. They wake on show.
3. **Don't build the wallpaper page when wallpaper is off**; make cursor effects first-use.
4. **Trial a shared renderer**: `--renderer-process-limit` (a middle ground) or `--process-per-site`
   for shell pages only, never the Browser. Measure memory and what a crash takes down.
5. **Backend S items**: `MonitorFromWindow` in extra Docks, caption sync on events, park the dirty-flag
   pollers, blocking accept, `opt-level = 3`, one shared HTTP client.
6. **Window list diet**: icons by key, `emit_to` visible listeners, cache failed icons.
7. **Quit fade-first and one swap** on top of PR 101 (items 1, 2 and 5 above).

Expected: about 14 to 7-8 pages at rest, 0.5-1 GB less, idle wake-ups roughly halved, Quit feels
instant.

### Wave B: one event-driven backend core (about 3-4 weeks)

- One WinEvent thread feeding a `WindowStore` that the Dock list, overlap, caption engine, tiler and
  focus dim all read. Diff-based emits.
- `Arc` config snapshot, save queue, patch emits.
- `blocking!` wrapper for slow commands; one serial queue for ordered setters (a blanket async
  switch is not safe: order, main-thread-only calls, worker starvation).
- Watcher split: event-driven visibility plus a pointer timer that parks when idle; front-end polls
  become pushes.

Expected: no main-thread stalls from commands, backend under 2 % of a core at rest.

### Wave C: fewer, smaller windows (about 4-6 weeks)

- One shared flyout host for palette, widgets, Quick settings, launcher and overview.
- Dock window shrinks to the pill when no flyout is open; flyouts move to the host (needs a design
  pass for flicker on grow, DESIGN.md §5.0 and per-display rules §6).
- Slim the shared entry: themes, Studio, Guide, autocorrect and tours load only on interactive
  surfaces.

Expected: 3-5 fewer renderers (300-600 MB), less see-through overdraw on the GPU.

### Wave D, optional: native wallpaper (about 3-5 weeks)

- Galaxy and scenes drawn with wgpu or Direct2D + DirectComposition in Rust, cursor effects too.
- Removes the heaviest renderer and most of the GPU load. Do it only if Wave A-C numbers show the
  wallpaper is still the top cost (the galaxy fps cap and pause rules in `performance.md` come
  first).

### Not recommended

- Native Dock or Top Bar: 12-20 and 4-6 weeks, loses finishes, `backdrop-filter`, blob orb, shelf
  motion and plug-in slots; flyouts stay web anyway.
- Full rewrite: 80-150+ engineer-weeks.

## Addendum, 2026-12-22: better ways to run and build Lens, ranked

Campton asked for more useful ways to run Lens after memory spikes left a dead page over the lower
part of a screen. The fix for that (hide dead pages, end a frozen engine, restart safely) belongs
to [`stability-pass.md`](stability-pass.md). This ranks what to change underneath it. It comes from
reading the code, the plans and the CAMPTOP log findings; nothing here was measured on a PC.

| # | Change | Why | Already planned? |
|---|---|---|---|
| 1 | **Two engines instead of one.** Dock, Top Bar and desktop tab in one renderer; Backdrop and everything else in another. Being built: [`engine-split.md`](engine-split.md). | Since 0.7.3 every Lens page shares one renderer (`app/page_share.rs`), so any page that crashes or freezes takes the Dock with it. | Partly. `performance.md` lists a second host for on-demand pages, to save memory. New: split by what must stay up, Backdrop first. |
| 2 | **Dock windows the size of the Dock.** | Each Dock is a see-through window far larger than the bar. When its page dies, that whole area is covered. | Yes, Wave C. Moved up: it now fixes a failure as well as saving memory. |
| 3 | **Give memory back in steps.** Rest Backdrop, close hidden pages, sleep idle tabs, then return in reverse. | Only Backdrop gives way today (`backdrop_guard.rs`), and the Light, Balanced or Full tier is fixed at start. | Partly. Audit R9 and Browser 2 cover memory. New: one ordered list for all of Lens, and a response to a busy processor. |
| 4 | **A Windows stress test on the real app.** Little memory, busy processor, a killed and a frozen renderer; also fail when idle memory or CPU passes the tier's target. | The Windows suites kill renderers and start Lens on a busy processor, but none runs it short of memory or checks its idle use. | Partly. Audit Shell 2 is the soak. New: low memory and the idle budgets. |
| 5 | **Finish Wave B's leftovers.** | Fewer wake-ups at rest. Useful, but it won't prevent a crash. | Yes. |
| 6 | **Kani on the safety limits.** It checks a small Rust function for every input within set bounds. | Fits `guardian/relaunch.rs`, `backdrop_guard::memory_step` and `presence/queue.rs`. It can't see memory running out, a frozen page or Windows calls, so it would not have caught these incidents. | New. |

Order: 1 with 4's killed and frozen renderer cases, so the split is proven; then 3; then 2; 5 and 6
when there is room.

Notes for whoever builds it:

- 1 costs the memory of one more renderer. Measure with `measure.ps1` before and after. Both
  renderers still share one WebView2 browser process, so if that process ends, both go.
- 3 keeps the check on commit left. Windows' own low-memory signal
  (`CreateMemoryResourceNotification`) reports physical memory only, and Lens aborted on a failed
  allocation. Firefox uses the signal and checks commit as well.
- Not worth it: Rattle (no Windows support, not for production) and a native rewrite (see "Not
  recommended").

Sources: [WebView2 process events](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/process-related-events),
[WebView2 performance](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/performance),
[low-memory signal](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-creatememoryresourcenotification),
[Firefox's watcher](https://searchfox.org/firefox-main/source/xpcom/base/AvailableMemoryWatcherWin.cpp),
[Kani](https://github.com/model-checking/kani), [Rattle](https://github.com/anthropics/rattle).

## Open questions for Campton

- Go with Wave A now? (Recommended: yes, it is low risk and measured on your PC.)
- Shared renderer: accept that one shell page crashing reloads its siblings, in exchange for
  roughly half the memory?
- Native wallpaper: decide after Wave A-C numbers, or commit now?

## Sources

- Seelen UI memory: github.com/eythaann/Seelen-UI/issues/1827, /issues/2044 (26 Nov 2026), CPU
  expectation /issues/1628; suspend pattern github.com/dlrowelleh/Seelen-UI/pull/2 (2 Nov 2026)
- Zebar renderer: github.com/ShortArrow/zebar-systray-memory-repro (2026)
- Windows taskbar and Lightbar: github.com/SauerExe/lightbar (2026)
- GNOME / KDE: computingforgeeks.com/desktop-environment-ram-usage (Oct 2026); discuss.kde.org
  (Mar 2026)
- WindowServer: eclecticlight.co (Feb 2022)
- WebView2 apps (Teams, Outlook): windowslatest.com (2 Oct 2026); GitHub app github.com/github/app
  issue 6323 (1 Dec 2026)
- WebView2 process model and performance guidance: learn.microsoft.com/microsoft-edge/webview2/
  concepts/process-model and /performance (Jan 2026); TrySuspendAsync API reference
- Widgets and Run to WinUI 3: techtimes.com (2 Aug 2026)
- Native toolkit memory: zenn.dev/mizugeeks (Aug 2026), dev.to Slint software renderer post; idle
  CPU blog.zortax.de/posts/benchmarking-gui-frameworks (1 Dec 2026)
- Rainmeter forum (Oct 2021), Wallpaper Engine Steam thread (Feb 2017), Lively wiki Performance
- No public numbers found for Start11, StartAllBack, ExplorerPatcher, Windhawk, Nexus, ObjectDock,
  TranslucentTB, YASB.

## Status

- 2026-12-06: study written (this file).
- 2026-12-06: **Wave A built** (branch `claude/project-thread-pad9re`, on top of PR 101; details in
  `performance.md`, the four "Wave A" sections). Items 1, 2, 3, 5, 6 and 7. Item 4 (shared
  renderer trial) is not started: it needs a PC to measure.
  - Item 1 is narrower than planned: only rarely used windows are closed (10 min hidden). The
    Lens menu, Magic Start, Magic, Magic Search, the size flyout, the selection bar, Lens Home and
    Snip stay built, because their open has to be instant.
  - Nothing here was run on Windows. It compiles for Windows and the pure logic is tested.
  - **Needs CAMPTOP**, in this order:
    1. Quit from Settings and from the tray: Lens fades and is gone in about 170 ms, the taskbar
       and wallpaper come back once, no window returns. Read `lens.log` for "Quit:" lines.
    2. Suspended pages: leave Settings, Search, the widgets, Quick settings, the launcher and
       Overview closed for 30 s, then open each. Same first frame and motion as before; `lens.log`
       says "page suspended (hidden)". Change the look in Settings, wait 30 s, open the launcher:
       it must open in the new look.
    3. Window buttons: no "have not answered" line while idle; buttons follow moves, theme
       changes and a new window as fast as before.
    4. Dock and Search icons: every window has its icon on first show, none blinks on focus changes.
    5. Top Bar media pill: follows play, pause and track changes without the 2 s poll.
    6. Wallpaper and pointer effects: off at start, turn each on (it appears painted), restart
       with each on.
    7. Numbers: Task Manager totals, `msedgewebview2` count at rest and after an hour, idle CPU.
- 2026-12-06: **Wave B, config and commands built** (backend items 5, 6, 11 and 15; details in
  `performance.md`, "Wave B: config and commands"). One settings snapshot with a version number,
  one save thread (in order, coalesced, flushed on Quit, sign-out and exit), `crate::blocking`
  for slow command bodies, 15 commands off the main thread. Commands now: 573 sync, 73
  `(async)`, 257 `async fn` (903). **Needs CAMPTOP**: drag a Settings dial and watch `lens.log` (no "Saving settings took"
  line, no mainwatch line for `save_config_patch_cmd`); change a setting and Quit at once, then
  start Lens: the change is there; export and restore a backup.
- 2026-12-06: **Wave B, window-state core built** (details in `performance.md`, "Wave B: one
  window-state core"). One WinEvent thread (`window_store.rs`) feeds the window list, the tiler
  and the watcher's overlap and toast checks; the display list is re-read on display events; the
  watcher parks for up to 250 ms while the pointer rests away from the bars; wake-up counters per
  thread go to `lens.log` every 60 s and into the Tester report. Not done: the caption engine's
  hooks on the store, the Dock list built from the store, focus dim on the store.
  **Needs CAMPTOP**: Dock and Top Bar auto-hide feel exactly as before (reveal at the edge, hide
  on overlap, click-through) with the pointer resting mid-screen first; plug and unplug a display
  and change scale (Docks and wallpapers follow at once); tiling follows moves; `lens.log`
  `[Lens Perf] wake-ups:` shows the watcher near 4 a second at rest.
- 2026-12-06: **Wave B joined up, with three audits** (branch `claude/wave-b-audit`, stacked on
  PR 105; audits in `docs/audit/`). The integration pass: the watcher reads `config::snapshot()`
  and follows `config_version()` (no lock on the settings anywhere outside the store; the source
  scan covers every file); the tray peek reads the snapshot; the wallpaper re-sync after an
  Explorer restart runs on the one wallpaper thread; Quit waits once more, briefly, for a save a
  restore step asked for; the Wave A sleeping workers are counted as `idle-workers`.
  Wave B is not finished: patch emits (`lens://config-updated` still carries the whole
  settings), the serial queue for ordered setters, and front-end polls to pushes are open.
  Decisions waiting on Campton: `docs/audit/README.md`, "Security".
