# Lens performance pass (study plan)

Campton, 2026-12-06: "something's lagging", do a Fable-level pass on resource load, loading and
caching across Lens. This file is the living plan: what we measured, what each wave fixed, and
what comes next. Keep it current with every perf change.

## What we measured first

**Campton's own log** (`%APPDATA%\LensUI\logs\lens.log` on CAMPTOP, 9,000 lines, Dec 2026). The
main-thread watch (`app/mainwatch.rs`) named the stalls. While the main thread is held, every
Lens window freezes at once:

| Held the main thread | Longest |
|---|---|
| `get_windhawk_status_cmd` | 21.0 s |
| `list_desktop_items_cmd` (older build, polled every 5 s by two pages) | 8.1 s |
| `power_action_cmd` | 4.0 s |
| `quit_lens` | 3.3 s |
| `focus_window_cmd` (Dock click on an app) | 3.2 s |
| `open_dock_popout_tab_cmd` | 1.6 s |
| `save_config_patch_cmd` | 1.1 s |

Also seen: "Placing the Dock and bars is taking long (the main thread is busy)" 102 times, and
two Lens copies running at once (two guardians in `guardian.log`; single instance is PR 90).

**On the PC after the refresh** (one Lens, galaxy wallpaper on): about 1.2 CPU cores and 3 GB at
rest. GPU process (galaxy plus Lens's see-through windows) about 45 %, `lens-ui` about 14 %, the
rest spread over about 40 WebView2 pages.

**Idle cost of the always-on pages** (`tools/perf/idle.mjs`, new). Each page sits still in
Chromium for 6 s; CPU is main-thread task time per second:

| Page | Before | After |
|---|---|---|
| Top Bar | 7 animations, 60 style passes/s, **79.6 ms CPU/s** | 7 compositor-only animations, 2.3 style/s, **5.6 ms CPU/s** |
| Dock | 0.7-1.1 ms/s | same |
| Desktop tab | 0.6 ms/s | same |
| Notifications | 0.3 ms/s | same |
| Desktop widgets | 2.3 ms/s (clock sweep) | same |
| Wallpaper page (no scene) | 0.4 ms/s | same |

## Wave 1 (PR 92, merged)

1. **Window questions without the main thread** (`app/fastwin.rs`). Every Tauri window getter
   (`outer_position`, `outer_size`, `inner_size`, `is_visible`, `is_minimized`, `scale_factor`,
   even `hwnd`) posts a message to the main thread and waits for it (tauri-runtime-wry
   `window_getter!`). The watcher asks dozens every 65 ms; extra Docks, pets and the icon-room
   check more. `FastWin` answers with the same Win32 calls tao makes (GetWindowRect,
   GetClientRect, IsWindowVisible, IsIconic, GetDpiForWindow) on the calling thread; the handle
   is fetched once and dropped when the window is destroyed. 152 call sites, 62 of them in the
   watcher, extra Docks, placement and outside-click paths. The display list is reused for
   750 ms instead of being asked for on every pass.
   - Behaviour note: a read right after a Tauri setter (`show`, `set_position`) from another
     thread can now see the old state for one pass, because Tauri setters are queued. No such
     read-after-write was found in the code; the watcher's next pass corrects it anyway.
2. **Slow commands off the main thread**: `get_windhawk_status_cmd`, `focus_window_cmd`,
   `window_action_cmd`, `power_action_cmd` are now async.
3. **Desktop list**: one read at a time, reused until a desktop folder changes (its modified
   time) or 30 s pass, and each item's folder-or-file comes from the directory listing itself
   instead of opening every item again (`path.is_dir()`, slow on OneDrive). The page hands back
   the same array when nothing changed, so the Desktop tab and desktop row don't re-render.
4. **Fewer WebView2 pages**: the three pet windows join Command, Cleaner, the tester hub and
   Studio as first-use only, and those rarely used windows (plus setup) are closed after 10
   minutes hidden. They build again on the next open (about a second). Settings, Search, Quick
   settings and the launcher stay built.
5. **Top Bar orb**: small orbs (24 px and under) move their blobs with transform only. The
   border-radius morph repainted the orb on the main thread every frame and can't be seen at
   16 px. Big orbs keep the morph.
6. **Wallpapers on other screens pause when covered.** Only the main screen was checked, so the
   other screens kept drawing their scene under a maximised app. Each screen now pauses for what
   covers it (`lens://wallpaper-pause-screen`). The pause monitor reads `wallpaper.json` only
   when it changed, not every second.

How to check on a PC: lens.log should no longer show those commands holding the main thread, and
"Placing the Dock and bars is taking long" should be rare. Task Manager: CPU at rest with the
galaxy on, and the number of `msedgewebview2.exe` processes after an hour of normal use.

## Wave 2 (PR 94, merged)

- `voicehud` and `conversation` are built at start-up only when voice is on (and on first use of
  voice); `approval`, `nowplaying` and `apps` are first use. Start-up pages 17 -> 12 (20 before
  wave 1).
- The watcher logs "dock menu open" only when the menu state changes.

## Freeze failsafe (PR 97, merged): window buttons never block closing

Campton, 2026-12-06: "Sometimes the lens freezes and it removes the window icons and causes a
loading wheel, so it blocks my ability to close anything." Lens's buttons on other apps' title
bars are windows of their own, all run by one thread (`win_caption_engine.rs`). When that thread
is held, every one of them stops answering: loading wheel over them, clicks swallowed, the app's
own buttons hidden underneath. (The code already tried to hide the wheel with a hand cursor, but
that only works while the thread answers.)

1. **Watchdog** (`lens-caption-watch`): the engine stamps a heartbeat every time it gets back to
   its message loop (its timer wakes it every 220 ms when idle). After 1.5 s without one, every
   Lens button window is made fully see-through with `UpdateLayeredWindow` (alpha 0, nothing
   moved), which needs nothing from the stuck thread. Fully transparent layered pixels take no
   clicks, so each app's own minimise, maximise and close are back under the pointer. When the
   engine answers again it rebuilds every overlay. lens.log names what it was doing.
2. **Nothing on that thread waits for another app.** Restyling a new window (`SetWindowLongW`
   sends the app `WM_STYLECHANGING` and waits) now goes to the styling thread. Setting the title
   bar colour runs on its own thread and is waited for 40 ms at most; late means a screen read
   this pass.
3. **Apps that stopped answering keep Windows' own buttons** (`IsHungAppWindow`, and the "Ghost"
   stand-in Windows draws for them). Lens's close only posts to the app, which a hung app never
   reads; Windows' own close offers to end it. Styling skips hung apps too.

Check on a PC: lens.log "The window buttons have not answered for" lines (should be rare), and a
"Not Responding" app shows Windows' own buttons. Main-thread stalls with no command running (seen
in lens.log) are still open: see next waves.

## Wave 3 (PR 103, merged)

1. **Test page loads one stylesheet.** `tools/parity/build.mjs` and `tools/robust/build.mjs`
   linked all 88 CSS files (6.9 MB) into `harness.html`, though `main.css` (1.3 MB) already holds
   every rule of the other 87. Linking `main.css` alone changed 9 visual goldens (Now Playing,
   Settings vivid accent): later copies in the surface files decided some ties. So
   `tools/robust/harness-css.mjs` writes one `harness.css` with the same cascade: every top-level
   block in link order, keeping only the last copy of a repeated block (an earlier identical copy
   can never beat its later twin). Renders match the old page pixel for pixel. Local first
   paint, 4x CPU throttle, before -> after: Dock hover 1228 -> 700 ms, Dock magnification
   1192 -> 796 ms, Settings tabs 1656 -> 816 ms, pop-out grow 1440 -> 952 ms. Most of the Dock's
   520 -> 890 ms baseline jump was this, not the Dock (found by the holes-pass thread). Baselines
   get re-set from the CI runner's numbers. The real app (Vite) is different again: a small
   `index.css` plus each surface's own file.
2. **Extra Docks and the invoker stop asking the main thread** for their screen and client origin
   every pass: `FastWin::fast_current_monitor` (MonitorFromWindow matched against the reused
   display list) and `fast_inner_position` (ClientToScreen).

## Wave 4 (PR 106, merged): wallpaper sync off the main thread

Lens main-thread stalls with no command running (lens.log) have one clear source: the wallpaper
sync. Attaching asks Explorer twice (`SendMessageTimeoutW` to Progman, up to 1 s each) and
re-parents into Explorer's desktop layer; letting go repaints the Windows wallpaper with
`SPI_SETDESKWALLPAPER`, which waits for Explorer to decode the picture. It ran on the main thread
from every wallpaper switch (`run_on_main_thread`), and inside the sync commands
`set_wallpaper_settings_cmd`, `backdrop_migration_undo` and a Lens-screen change in
`save_config`. `sync_wallpaper_soon` now runs it on one `lens-wallpaper-sync` thread; requests that
arrive meanwhile fold into one more run. The watcher's own off-loop sync uses the same thread, so
two syncs never race.

Note for later: a wallpaper window parented into Explorer shares its input state with Explorer's
desktop thread (Windows attaches the input queues of a parent and child on different threads), so
a busy Lens main thread can be felt on the desktop and the other way round. Worth a PC test.

## Wave A: backend wake-ups

Idle Lens kept many Rust threads waking on timers with nothing to do. Now they sleep until there
is work, with the same delays once it arrives. Nothing on screen changes.

- **Window buttons engine** (`win_caption_engine.rs`): the full sync no longer runs every 220 ms.
  It runs on window events (as before, coalesced), when the next timed read is due (settle,
  follow and backoff reads, at least 220 ms after a sync), and as a safety resync every 2 s. A
  400 ms heartbeat timer only wakes the loop for the watchdog (it does no sync); the 1.5 s stall
  threshold keeps a wide margin. The 16 ms burst while windows move is unchanged. The
  round-robin re-read of one settled window is now time-based (about once a second, riding on
  the next sync).
- **Dirty-flag workers park** (`wake.rs`, `Sleeper`): DWM refresh (75 ms), re-tile (50 ms), window
  events (120 ms) wait for work and then keep their debounce. The keyhook watchdog parks while
  neither Win nor Alt+Tab is wanted and nothing waits for an answer; the input watchdog parks
  while nothing claims input; the Magic ticker parks while no gesture is under way; hot corners
  park while off and copy their settings only when they change; hidden pets sleep until their
  next 1 s / 2 s check.
- **Tiler location hook** is only in while tiling is on (workspaces keep show and destroy).
- **Servers** (bridge, MCP, Lens Mobile, Lens Remote) block in `accept()`; stopping wakes them with
  one connection to themselves. Lens Remote's idle stop has its own timer thread that sleeps
  until the limit.
- **Release build** uses `opt-level = 3` (was `"s"`); the DWM hook DLL keeps its own size profile.
- **HTTP**: plain sites share one lazily built blocking client (`http.rs`) with per-request
  timeouts. Sites with their own redirect rule, proxy or user agent keep theirs.

Still polling, not changed here: the watcher's display check (2 s, `app/watcher.rs`; now also on
display events, see Wave B), hot
corners' monitor list (2 s, only while hot corners are on), pets' placement (2 s, only while pets
are on), the caption watchdog (250 ms) and the input watchdog (250 ms while something claims
input).

## Wave A: less IPC

Pages were sent more than they needed, and some asked the main thread every couple of seconds.

1. **Window list by icon key.** `lens://windows-changed` used to carry every window's 48 px icon
   as a PNG data URL, on every focus or title change (up to ~8 a second), to every page with a
   listener, hidden ones included. Now each window carries `iconKey` (a hash of the exe path,
   icon 0) and no icon. A page fetches new keys once (`get_window_icons_cmd`) and keeps them in
   one cache per page (`src/hooks/windowIcons.ts`); a list waits for its new icons before it is
   shown, so no window appears without its icon, and re-renders never blink. Pages read the list
   with `get_window_list_cmd`; `get_running_windows` (full icons) stays for one-off callers.
   - Hidden pages stop listening and read the list again when shown (Tauri only sends an event
     to pages that listen). Each page still reads it once at start, hidden or not, so its first
     show is ready.
   - Failed icon reads are cached too: retried twice 2 s apart (a passing failure heals as fast
     as before), twice 20 s apart, then every 10 minutes. They used to be read again on every list.
   - The push is skipped when nothing a page shows changed (already so; now also counts the key).
   - Settings pages skip event reloads while hidden (`useResource`); the Display page reloaded
     the screen list on every window focus change.
2. **Top Bar media pill is pushed.** The 2 s `get_media_now_playing_cmd` poll is gone. The media
   thread (`win_media.rs`) now listens to Windows' media events (session list, track, play
   state) and sends `lens://media-now` when the pill would change; the position never causes a
   push. Album art that arrives late is looked for again 4 times, 1.5 s apart. A 15 s ask
   remains as a safety net. (Lens Music's own `lens://music/now` only runs when Music is on, and
   the pill only shows when Music's mini player is not, so it could not be the source.)
3. **Polled getters off the main thread.** `get_keyboard_layouts_cmd` (every Top Bar and Dock,
   every 2.5 s), `is_surface_visible_cmd` (Dock, now every 3 s, was 1.5 s; the event carries
   every change) and `get_desktop_icons_hidden_cmd` (desktop tab, 5 s) are async. A sync command
   waits for the main thread. `usePolled` keeps the old state when the answer is the same, so
   these polls cost no render.
4. **Always-on polls, checked.** Desktop tab's 5 s list skips while hidden and reads again when
   shown. Already paused while hidden or slow: Dock pill report, badges (60 s, plus event), desk
   row (only while shown), battery (60 s), Top Bar hit rects (sent only on change), wallpaper
   tick (60 s), heartbeats (failsafe, left alone).

Not done: the keyboard layout chip still polls (2.5 s, visible pages only). Windows has no cheap
event for another app's layout change without a hook into every process.

## Wave A: fewer live pages

From `architecture-assessment.md` Wave A items 1-3. Nothing looks or moves differently.

- **Reap the rarely used first-use windows** (`app/setup.rs`, `REAPABLE`). Closed after 10 min
  hidden: cleaner, setup, testerhub, studio, petmaker, petchat, petlab, approval, nowplaying, apps,
  tour, arcade, and edgeshelf while the Edge Shelf is off. Never a visible window or one opening,
  closing or being built. A rebuild of a reaped window waits (up to 1.5 s, off the main thread) for
  its page to report ready before the open goes on, so the open hears its event and plays its
  motion on a painted frame. The approval hotkey (presence Esc) now builds the window if needed.
- **Kept built, because their open has to be instant** (a rebuild takes about a second, and
  Magic Start answers the Start key inside a deadline): lensmenu, magicstart, magic, magicsearch,
  sizeflyout, bubble (the selection bar), dashboard (Lens Home) and snip. Next step for these:
  suspend them like the pages below, once waking is checked on a real PC.
- **Not reaped, and why**: command (keeps its conversation across opens by default), lensmagic
  (a routine or agent run can go on while it is hidden), voicehud and conversation (the wake word
  shows them without building them), deskwidgets, lyricsline and gestures (their own loop owns
  the window and would rebuild it at once; they already close when switched off), presence and
  presencebar (built in code and shown at once, no ready wait on that path), coreapp windows
  (closing one already destroys it; Clipboard hides but has no per-window ready signal),
  playground-idle (built on the main thread and shown unpainted, not see-through).
- **Suspend what stays built** (`app/suspend.rs`, Windows only). Settings, palette, widgets,
  quicksettings, launcher and overview, after 20 s hidden (and settled, and loaded): WebView2
  controller `IsVisible = false` (wry does not do this on window hide; checked in wry 0.57.3),
  `MemoryUsageTargetLevel = Low`, `TrySuspend`. Waking sets Normal, `IsVisible = true` and
  `Resume` before the window shows: from `dismiss_other_surfaces` and `glide_show_surface` (ahead
  of the "pre" pose event), the tray's Settings opens, and for any other show a window subclass
  that wakes on `WM_SHOWWINDOW` or `SWP_SHOWWINDOW` (sent before the window appears). A page whose
  settings or Windows theme changed while it slept is sent the current ones as it wakes (a hash
  taken at suspend tells; nothing is sent when nothing changed), so it never opens in the old
  look. Never the Dock, Top Bar, notifications, desktop tab or wallpaper. Off in the end-to-end build (DevTools
  port open), which drives hidden pages over DevTools; check it on a real PC.
- **Wallpaper only when on**: `wallpaper` is `create: false`. Built in setup (as Tauri did) when a
  Lens wallpaper is on, else by `sync_wallpaper` when it is turned on (on a thread, attached once
  its page is up).
- **Pointer effects first use**: `cursorfx` is `create: false`. Built in setup when an effect is
  on, else when one is turned on (`cursor_fx_set_cmd`); handed to the effects runtime once its
  page is up.

## Wave A: smooth Quit

Built on PR 101's clean exit. The full list is in `architecture-assessment.md` ("Smoother Quit")
and `holes-pass.md` (Status).

- **Fade, then hide**: Quit sends `lens://leaving`; every page fades on the soft exit
  (`.lens-leaving`: `--lens-dur-exit`, `--lens-ease-exit`, opacity only, 1 ms with reduced motion).
  After 170 ms Lens hides every window but the wallpaper, and its tray icon.
- **One swap**: the steps that don't depend on each other run together (2.5 s limit), then the
  taskbar and the wallpaper come back one after the other, with nothing of Lens on screen.
- **Waits off the visible path**: the desktop icons go back on their own thread and are waited for
  last; hidden pages are closed before `app.exit`; voice stops off the main thread.
- **Nothing comes back while Lens leaves** (`commands::power::quitting()`): the watcher skips its
  passes, no surface opens, no window is built, the reaper and the suspend watcher stop, and a
  suspended page is not woken (it is hidden and closed like the rest).

## Wave B: one window-state core

Three WinEvent hook sets ran on three threads (window list, tiler, window buttons engine), and the
65 ms watcher enumerated every window on every pass for overlap. Now one thread keeps the window
state and the others read it. Nothing on screen changes: same auto-hide delays, reveal latency,
click-through and overlap hysteresis (`extra_docks::Steady`, PR 101).

- **One hook thread** (`window_store.rs`, thread `lens-window-store`): foreground, move/size
  start and end, minimise start and end, destroy/show/hide, title and cloak changes, for every
  top-level window. It keeps a store (rect, display, visible, cloaked, minimised, title, class,
  process) updated from the events, enumerates once at start and every 15 s as a safety net, and
  hands snapshots out as a shared copy rebuilt only after a change. Create events are not hooked:
  a window only matters once it is shown, and menus and tooltips are created all the time.
- **Typed fan-out**: the window list (`win_events.rs`) gets its events inline as before (it only
  marks the list dirty and queues styling); the tiler and workspaces (`win_tiler.rs`) get theirs on
  a channel on their own thread, so a slow re-tile never holds up the store. Location changes are
  hooked only while tiling is on, or for the parked watcher (below): every pointer move fires one.
- **Window buttons engine keeps its own hooks** (`win_caption_engine.rs`): its overlays follow
  windows frame by frame and it has its own watchdog (PR 97). Moving them is the next step, after a
  PC trace with the wake-up counters below.
- **Overlap without EnumWindows** (`app/watcher.rs` `collect_overlap_rects`, also used by pets and
  desktop widgets): candidates (titled, not tool, not Lens) come from the store; for each one,
  visible, minimised, style, cloak and frame are read live, the same reads the old pass made per
  window. Maximising, Win+arrow snapping and apps moving themselves only send location changes,
  which are not hooked while the pointer moves, hence the live read. About 10-20 windows instead
  of every top-level window (hundreds), and no title reads.
- **Toast window**: the store knows the "New notification" CoreWindow; no `FindWindowW` per pass.
- **Displays**: the store's hidden window hears `WM_DISPLAYCHANGE`, `WM_DPICHANGED` and
  `WM_SETTINGCHANGE` (work area). The display list (`app/fastwin.rs`) is re-read at once on one of
  those and otherwise reused for 2 s (was 750 ms); the extra Docks re-sync at once on a change
  (the 2 s check stays as a safety net, and is cheap).
- **Settings snapshot**: the watcher keeps the shared settings snapshot (`CfgCache` over
  `config::snapshot()`), taken again only when `config::config_version()` moves, instead of a
  whole `LensConfig` clone every pass. It never locks the settings.
- **Watcher pacing**: the pass still runs every 65 ms while anything can change on its own: the
  pointer moving or within an eighth of the display of any edge (at least 120 px; for three seconds
  once it lies still there), a flyout,
  menu, hover card, Settings beside the Dock, Search or the Launcher open, any reveal, leave, idle or uncover
  delay running, the Dock sliding or resizing, an app asking for attention. Otherwise it parks
  for up to 250 ms and is woken by a window event, the first move of the pointer, caret or any
  window (a one-shot location hook, out again after the first event), a display change, a
  settings save or an attention request. It never runs faster than 65 ms. The "every ~2 s" checks
  count the passes a park stood for, so they keep their timing.
- **Wake-up counters** (`perf_counters.rs`): watcher, window store, window list, tiler, window
  buttons engine, stall supervisor, and the other workers that sleep until there is work (Wave A:
  key and input watchers, Lens Magic's ticker, styling refresh, hot corners, pets, and the desktop
  row and widgets) as one `idle-workers` count. Written to lens.log as `[Lens Perf] wake-ups: ...` every
  60 s (and to the Tester log at debug level), and listed in the Tester's environment report
  ("Wake-ups since Lens started"), so a PC trace can compare builds. `safety-checks` counts Lens's own
  checks on itself together, and the line ends with how many window events came in and which program
  sent the most. When one program renames parts of its window 60 or more times a second, Lens stops
  listening for names for a while (1, 2, 4, 8, then 15 minutes) and reads the titles every 2 s.

Expected (from code, to confirm with the counters on CAMPTOP): with tiling or workspaces on, 14
hook ranges on 3 threads become 10 on 2 (the caption engine's 3 included); with both off, the store
replaces the window list's hooks (one more range, move/size, which is rare). No EnumWindows in the
watcher, no per-pass config clone, the display list read on change, and the watcher at about 4
passes a second instead of 15 while the pointer rests away from the bars.

Still to do: move the caption engine's hooks to the store (it would then also feed the store
its location changes); build the Dock window list from the store (it still enumerates, on events
only, to keep the Z-order the Dock shows); `MonitorFromWindow` in extra Docks (PR 103 area).

## Wave B: config and commands

Backend items 5, 6, 11 and 15 of `architecture-assessment.md`. Nothing on screen changes: same
windows, same timings, same events.

- **One settings snapshot** (`config_store.rs`). `config::snapshot()` hands out the settings as a
  shared `Arc` (no copy); `config::config_version()` goes up on every change, so a loop can keep
  what it read and look again only when the number moves. Changes go through
  `config::update_snapshot` / `update_if` / `replace` only; they publish while holding the
  `AppState.config` lock, so the snapshot always matches it. A source scan
  (`tests/config_store.rs`) fails on a change made straight on `AppState.config`.
  - All 78 uses of `AppState.config` outside the watcher go through the store: about 57 reads
    (about 30 of them whole-config clones) are snapshot reads now, the rest are writes through
    `update_snapshot` / `update_if` / `replace`. Six runtime reads of `config.json` from disk
    (`load_config()` in gestures, mobile, the bridge theme, the browser menu) read the snapshot
    instead.
  - The suspend catch-up compares the version number instead of hashing the whole settings.
  - The watcher reads the snapshot too and keeps it until `config_version()` moves (see "Wave B:
    one window-state core"); the scan covers it like every other file.
- **Settings saves on one save thread**. `save_config_cmd`, `save_config_patch_cmd`,
  `ai_set_config`, `magic_set_config`, `set_dnd_schedule_cmd`, the folder-theme commands,
  `get_config`'s pin merge, "Start Lens?" and the selection-bar migration apply the change in
  memory, tell Lens and every window at once, then queue the write. The command returns without
  touching the disk (the 1.1 s `save_config_patch_cmd` stall was the disk write and its five
  serde passes on the main thread).
  - One worker, in order. Back-to-back saves of one file fold into the last one (a dial drag is
    one write). The writers are the same: `config::save_config` (atomic write and rename, newer
    fields and held-off switches kept) and `keep::save` for `magic.json` (`magic::load_config`
    sees a queued save at once).
  - Flushed before Lens goes: a step of Quit's parallel restore (2 s, inside the 2.5 s limit), the
    session-end restore (sign-out, shut down, 0.8 s, after the taskbar) and `RunEvent::Exit`.
    Also before a backup export, a restore and Remove all, so nothing queued lands on top.
  - Quit waits for queued saves with the other restore steps (up to 2 s), and once more, briefly,
    after the last step for a save a step asked for. Sign-out waits up to 800 ms.
  - `lens://config-updated` still carries the whole settings: 10 front-end files read it whole.
    It is serialised once per change; the save's serde passes moved to the save thread.
  - Still on the main thread in `save_config_cmd`: what Lens does about the change (placing the
    Dock and bars when the layout changed, the taskbar and start-up switches). Those were never
    the slow part; the theme writes were already queued (`app/theme_apply.rs`).
- **`crate::blocking`, the convention for slow command bodies**. `run_blocking(f).await` (or
  `run_blocking_res`) in an `async fn` command; `block_here(|| ...)` as the body of a
  `#[tauri::command(async)]` fn. Such a fn runs inline on one of Tauri's few async workers, so a
  slow body held up every other async command; `block_here` hands the worker over first
  (`tokio::task::block_in_place`, Tokio is already in the tree through Tauri). Six local copies
  of `blocking` now use the shared one.
  - All 56 existing `#[tauri::command(async)]` fns that block (snip, music and Spotify calls,
    pets, folder themes, Windhawk, apps, focus and window actions) use `block_here`.
  - Off the main thread now (15): `export_backup_cmd`, `import_backup_cmd`,
    `list_tray_icons_cmd`, `list_wallpapers_cmd`, `list_theme_files_cmd`, `list_plugins_cmd`,
    `cleaner_full_list`, `cleaner_share` (waited up to 10 s for the share sheet),
    `control_apply` and `control_undo` (one at a time, so an undo never overtakes its change),
    `bridge_install`, `explorer_verbs_install`, `url_scheme_install`, `run_shell_command_cmd`,
    `snip_record_start` (ffmpeg and the folder off-main; its frame windows still made and shown on
    the main thread).
  - `set_dock_pill_width` stays sync (it is an ordered report). Its follow-up no longer starts a
    sleeping thread per report (one per animation frame): one waiting thread resizes Settings
    once the width has stood still for 140 ms, as before.
  - Kept sync on purpose: `open_dock_popout_tab_cmd` and `toggle_palette_anchored`. Their window
    builds already run on a thread of their own (`ensure_window`); what is left are window calls
    that queue on the main thread anyway, and two quick presses must not race on a pool.
  - `smooth_stop_cmd` waited 450 ms on an async worker; the wait is on the blocking pool now.
- **Blocking HTTP**: every `reqwest::blocking` call reached from a command runs on the blocking
  pool, a thread of its own or behind `block_here` (the Spotify, Last.fm and lyrics commands were
  inline on async workers before). The update checks use the async updater.
- **Counts** (`#[tauri::command]` outside tests): 903 commands. Before: 588 sync, 58
  `(async)` sync fns, 257 `async fn`. Now: **573 sync, 73 `(async)`, 257 `async fn`**.

## Caption engine hook ranges

The window buttons engine (`win_caption_engine.rs`) hooked two wide ranges,
FOREGROUND..MINIMIZEEND and DESTROY..LOCATIONCHANGE. Those also carried menu, mouse capture (every
click), scrolling, drag, dialog, Alt+Tab, focus, selection and state events from every app, and
each one woke the engine's thread; top-level ones fell through to a full sync. CAMPTOP's lens.log
`[Lens Perf]` lines on 8 December show the engine at about 100 wake-ups a second (peak 181).

- Tried in 0.7.0: six exact ranges, as in `window_store.rs` (foreground, move/size start and end,
  minimise start and end, destroy/show/hide/reorder, location change, cloak and uncloak).
- Put back to the two wide ranges before release: with the narrow set, the caption e2e
  (`tests/e2e/caption.mjs`) failed "Chrome incognito: no buttons to click for close" on every
  Windows run, and passes on `main`. The dropped events (mouse capture, focus, state) were what
  brought the buttons back after a title bar repaint on Chrome incognito.
- Next try: keep the wide ranges but return early on the high-volume events that need no sync,
  then check the e2e and the `[Lens Perf] wake-ups` lines in lens.log before and after.

## 0.7.3: the performance release

Targets, sources and the full gap table: the "Lens performance: targets, gap and fix plan" doc
(2026-12-11). Measured as private working set in Task Manager, lens-ui.exe plus its WebView2
processes, Lens Browser closed.

| Tier | Memory | CPU at rest | Start |
| --- | --- | --- | --- |
| Light | 450 MB or less | 0.5% or less | 5 s or less |
| Balanced (default) | 700 MB or less | 1% or less | 5 s or less |
| Full | 1.2 GB or less | 3% animating, 0.5% covered | 5 s or less |

Watcher and other wake-ups: about one a second at rest. These replace the "<900 MB" budget of
2026-12-10.

Since 0.7.7 Lens keeps count itself. The log has `[Lens Perf] memory after 5 min: … MB in … processes`,
and the same line every hour (`sys_telemetry::log_memory`), measured as in this table. Troubleshoot's
self-test compares with the tier's figure. It calls it a problem only above one and a half times that, and only
with Lens Browser closed. The margin is there because Settings is open while the test runs
(`Tier::memory_problem`).

**Where 0.7.1 stood on CAMPTOP (2026-12-11, 3 screens, backdrop scene at 30 fps, widgets, Dock
previews):** 747 MB private, 1,833 MB committed, 25 processes, 17 renderers (942 MB; 6 hidden
pages 330 MB), GPU process 671 MB and 42% of Lens's CPU, 0.31 cores average. Caption engine 25
wake-ups a second, watcher 15. Report and `measure.ps1`: CAMPTOP
`Desktop\LensUI-handoff\perf-targets\`.

### Built for 0.7.3

1. **Lens pages share one engine** (`app/page_share.rs`). Every Lens window runs with
   `--process-per-site`, so pages from `tauri.localhost` share one renderer instead of one each.
   All Lens webviews share one WebView2 environment and WebView2 refuses a webview whose arguments
   differ (0x8007139F), so the arguments are decided once in `lib.rs` before the first window:
   written into every config window, and taken by every window built in code through
   `.lens_args()`. A source-scan test fails when a new `WebviewWindowBuilder` forgets it. Lens
   Browser tabs and pop-ups keep their own profile environments. Off with Settings › Windows & Keys
   "Lens pages share one engine" (`func.sharePages`), in Safe Mode (switch `sharedPages`, checked
   directly too, since a config saved before 0.7.3 has no key to force), or `LENS_SEPARATE_PAGES=1`.
   Cost: one renderer runs every page's script and a renderer crash takes every Lens page (the
   renderer watchdog reloads each one). Hidden pages are suspended already, so they add no script.
2. **Light, Balanced, Full** (`app/perf_tier.rs`, `func.perfTier`, default "auto"). Auto picks
   Light on 8 GB or less, 4 threads or fewer, or no graphics driver (the primary display's adapter,
   from `EnumDisplayDevicesW`, is Windows' basic display adapter or a Hyper-V or Remote Desktop
   display, so WebView2 draws every frame on the processor; `software_display`), otherwise
   Balanced; Full is only by choice. Settings shows "no graphics driver" beside the PC facts. Light
   builds rarely used windows on first use (same as `func.lazy_windows`), closes the six kept
   pages (Settings, palette, widgets, Quick Settings, launcher, Overview) after 10 minutes hidden,
   caps the backdrop at 15 fps and rests it after 2 minutes without input. Balanced rests it after
   10 minutes. Full never rests it for idle. Settings › Windows & Keys shows the row and what Auto picked
   (`perf_tier_cmd`). Applies at the next start.
3. **The backdrop rests when nobody can see it** (`win_wallpaper.rs`). Covered now means windows
   hide at least 95% of the screen between them (`coverage`, Lively's rule; two side-by-side
   windows count), not only one maximised window. Also rests while the screen is locked (input
   desktop is not "Default") and after the tier's idle time. Reasons in order: locked, covered,
   idle, battery saver, battery.
4. **A quieter watcher** (`app/watcher.rs`). The band near a screen edge that keeps the watcher at
   full pace is now an eighth of the shorter side (120 px or more) instead of a quarter (240 px or
   more), so a pointer resting in the middle of a window lets it park. `[Lens Perf] wake-ups`
   lines now end with what held it awake (`watcher held: busy 12, edge 700`), so the next cut can
   go where the passes are. The next cut (2026-12-25): "busy" is a flyout that is really on screen or
   a window on its way in or out, so an open or minimised Lens app no longer counts, nor does one that
   closed itself; and a pointer that lies still near an edge holds the pace for three seconds, not for
   as long as it lies there. In 2,587 logged minutes "busy" held 28% and "edge" 14%.
5. **A quieter window buttons engine** (`win_caption_engine.rs`, `caption_track::HOOK_RANGES`). Its
   WinEvent hooks spanned EVENT_SYSTEM_FOREGROUND..MINIMIZEEND and EVENT_OBJECT_DESTROY..
   LOCATIONCHANGE, so every menu, mouse capture (each click in a browser), scroll, Alt+Tab, dialog,
   focus, selection and state change in every app woke it, and the ones on a top-level window ran
   a full sync. Lens Live on CAMPTOP, Dec 11 (174 samples over 3 hours): 36.9 wake-ups a second
   typical, 135 at the 90th percentile, 1,530 at peaks. It now hooks exactly the events it acts on,
   the same narrow set the window state (`window_store.rs`) uses. Cursor moves still arrive as
   EVENT_OBJECT_LOCATIONCHANGE (no hook filter for them); they return at the first check.
6. **The music player moves where it counts** (`src/music/motion.ts`). Each display's Dock ran its
   own moving mini player: the visualizer asks for the sound level about 8 times a second and
   glides between readings, and a long title scrolled forever, so a three-screen PC drew it three
   times over all day (0.7.2 measure: about 8% of a core per Dock while Spotify played, and most
   of the 15-20% GPU). Full: as before. Balanced: the visualizer moves on the main display's Dock or
   Top Bar only, other displays' bars hold still (still showing "playing"), and a long title
   scrolls through once per song. Light: no moving visualizer anywhere. Harness (headless, 20 s,
   music playing): another display's Dock went from about 4.3% to 1.2% of a core, the main Dock
   from 4.3% to 3.9%.
7. **Buddy budget** (when Lens Buddy lands): 150 MB or less and 2% of a core or less while shown,
   nothing while hidden. The debug build cost +399 MB and +0.46 cores on 2026-12-11; measure the
   release build with `measure.ps1` before it ships on by default.

### Still to do

- The telemetry widget, and whatever the 0.7.3 measure shows next (the held line says where).
- Measured Dec 12 on CAMPTOP (5 min per run, 0.7.2 dev Lens vs the 0.7.3 build): private memory
  876 MB -> 448 MB on Balanced, 355 MB on Light; 18 renderers -> 1; CPU 54% -> 30% / 20% of a
  core. Two things on that PC were not Lens: a DualShock 4 on USB reported ~250 times a second,
  which kept `GetLastInputInfo` at 0 ms (so the idle rests never started), and Task Manager's
  process list sent ~150 NAMECHANGE events a second on child objects, which is the window store's
  "160 wake-ups a second" (`on_event` already drops them after the counter, so only the wake-up
  costs). Fixed for 0.7.3: the backdrop's idle rest uses `input::keyboard_mouse_idle_ms` (the
  longer of Windows' idle and the time since Lens's own hooks last heard a key or the mouse, when
  both hooks are in), and the input watchdog refreshes a "silent" keyboard hook once per quiet
  spell (`KeySilence`) instead of every 6 s while a controller is plugged in. Idle mode and Pets
  still use Windows' idle (a windowed controller game must not bring up idle mode). The watcher
  still held its 65 ms pace with the pointer resting in the top-edge band (CAMPTOP's pointer sat
  at y = 18 all night): about 15 wake-ups a second. Fixed on 2026-12-25 (see "Lighter at rest").
- Checked Dec 12 and left alone: hidden Lens pages. The always-built pages with an endless orb
  (Lens Magic, the Lens menu, Magic Start, Magic Search) would cost up to ~5% of a core each if
  they kept drawing while hidden (the big orb morphs its blobs on the main thread), but on CAMPTOP
  8 to 11 renderers sit at 0% in every 0.7.2 run, which fits hidden pages being throttled by
  WebView2 already. The busy renderers are the three Docks (music player, fixed above), then
  three at 2-5% that fit the Top Bar, the backdrop and the desktop widgets (the analog clock's
  second hand sweeps at 60 fps). measure.ps1 can't tie a renderer to a window: a page reporting its
  own renderer id would settle it, and is the first step of the next cut.
- On-demand pages in a second host (a second site, so the always-on pages stay small).
- Smaller see-through windows (Dock strip), after 0.7.3.
- Measure before and after on CAMPTOP with `measure.ps1`: memory, renderers, GPU process, wake-ups,
  Dock ready time, and that the Dock and Top Bar still reveal from every edge on every screen.

## Lighter at rest (2026-12-25)

The last batch of the whole-app check ([whole-app-fixes.md](whole-app-fixes.md)). None of it changes what
you see.

| Part | At rest before | Now |
| --- | --- | --- |
| The watcher, with a Lens app open or the pointer left near an edge | 15 passes a second | parks, about 4 a second |
| The desktop row and widgets (`magic_waves::desktop_widgets::rest_ms`) | 25 looks a second, always | 25 with the pointer near one or a drag under way, 10 on a clear desktop, 4 while covered, 2 or 3 while a game or full screen hides them |
| The orb on Lens Browser's own pages (`HeroOrb.tsx`) | 30 frames a second plus stars that repainted its art at 60, also behind an open tab | about 15 with the stars in the same pass, none behind a tab |
| A page that keeps changing its title | the whole browser state to every Lens page, each time | that tab alone, four times a second at most |
| Lens Browser asking the page you read | 5 asks a second | 4 once it has been quiet for ten seconds, 1 or 2 while another app is in front |
| HTML wallpapers | every frame each screen shows | the wallpaper's frame rate, and still while it rests |

The desktop row's loop is in the wake-up line now (`idle-workers`), so the next log shows what it costs.
The smoothness check's recording in every page also ends with the check when it stops itself after
15 minutes.

## Next waves (not started)

- **Galaxy wallpaper cost** (code still on the PC-only branch `space-scene-live`; see
  `docs/plans/space-scene.md` once it lands). Ideas, cheapest first:
  - Pixel art mode draws at the picture's own size, so most 30 fps frames are identical pixels.
    Cap Pixel art at 15-20 fps, or skip `render()` when the snapped time has not moved a pixel.
  - "Light on your PC" quality: 15 fps, no falling-star copies, still sky.
  - One renderer for all screens ("One across" span) instead of one WebGL context per screen.
  - Pause the galaxy when the screen is idle-locked or the display is off.
- **See-through windows**: the Dock window is a full-width strip ~760 px deep (room for
  flyouts), always on top of a moving wallpaper. Shrink it to the pill when no flyout is open,
  or move flyouts into their own windows. Needs a careful design pass (flicker on grow).
- **Always-built pages**: done (PR 94 for `voicehud`, `conversation`, `approval`, `nowplaying`,
  `apps`; Wave A for `cursorfx` and `wallpaper`).
- **Main-thread commands**: 573 sync, 330 async after Wave B (see "Wave B: config and commands"
  for what moved). `save_config_patch_cmd` no longer touches the disk and `quit_lens` puts things
  back off the main thread. Next: let the mainwatch log name the next slow sync command.
- **Main thread held with no command running** (lens.log "no Lens command is running"): find the
  window call or task. While the main thread is held, the watcher's click-through change on the
  Dock/Top Bar (`SetWindowLongPtrW` from the watcher thread) waits for it too, so the see-through
  part of the Dock can keep taking clicks until it is free.
- **Dock menu stuck "open"**: the log spam is fixed (wave 2); find why the watcher thought a
  Dock menu stayed open (4,000 lines in Campton's log).
- **Desktop row and tab polling**: replace the 5 s poll with a folder watcher event.

## Tools

- `tools/perf/idle.mjs`: idle cost per page (after `node tools/parity/build.mjs`).
- `tools/perf/run.mjs` + `budgets.json`: first paint per surface (Windows CI).
- `tools/perf/vs-chrome.mjs`: Lens Browser against Chrome.
- lens.log mainwatch lines: which command held the main thread.
