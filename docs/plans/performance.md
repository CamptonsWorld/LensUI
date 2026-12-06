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

## Wave 4 (this PR): wallpaper sync off the main thread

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
- **Always-built pages** (rest): `cursorfx` is built at start-up even when its features are off
  (the spotlight hotkey needs it built on the key press first).
- **Main-thread commands**: 830 sync commands vs 54 async. Next: `open_dock_popout_tab_cmd`
  (window build), `save_config_patch_cmd` (keep patch order: a per-app queue, then async),
  `quit_lens` (exit path).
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
