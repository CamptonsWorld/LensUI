# Window styling 2.0

Wave 5 package W5-C (docs/FEATURE_RESEARCH.md, Linux ideas 6 and 13, §2.2 #3–#6 and #11).

Everything here is **off by default**. With the defaults, windows look exactly as they did before.

| Feature | Where | Windows 10 | Windows 11 |
|---|---|---|---|
| Focus dimming (0–40 %) | `win_focus_dim.rs` overlay | Yes | Yes |
| Active border, **Styled**: 1–8 px, solid or 2–4 colour gradient, glow | `win_focus_dim.rs` overlay | Yes, with square corners | Yes, corners follow the window (8 / 4 / 0 px) |
| Active border, **Thin (native)**: DWM border colour, 1 px | `win_dwm_engine.rs` | Greyed out ("Needs Windows 11") | Yes |
| Inactive opacity per app | `WindowRule.inactiveOpacity` | Yes | Yes |
| Never-decorate list, skip fullscreen | `WindowStyling.exclusions`, `skipFullscreen` (default on) | Yes | Yes |
| Hover peek API (for the Dock) | `peek_window_cmd` / `end_peek_cmd` | Yes | Yes |
| Pin on top, tracked and undone on quit | `set_window_pinned_cmd` | Yes | Yes |
| Window picker ("click a window") | `pick_window_cmd` | Yes | Yes |

## How it stays safe and reversible

- **No other process is modified for dimming, borders or peek.** These effects are Lens' own native
  Win32 windows. They are click-through (`WS_EX_LAYERED | WS_EX_TRANSPARENT`), never activate, and are
  not WebViews, so they cost almost no RAM.
  - The dim layer is one black layered window per monitor. It sits directly **below** the focused
    window, with a hole cut where that window is.
  - The border is four thin per-pixel-alpha strips directly **above** the focused window. Four strips
    use a fraction of the memory of one window drawn around the whole app.
  - Peek is a dark backdrop plus a live DWM thumbnail of the target, so the target window is never
    raised or recoloured. If the thumbnail fails, the backdrop gets a hole cut at the target instead.
  - Peek always ends on its own after a timeout (default 3 s, at most 10 s), so a missed mouse-out
    can never leave the screen dark.
- **Restore is hiding Lens' own windows.** `win_focus_dim::shutdown()` hides every overlay and unpins
  every window Lens pinned. It runs from:
  - `win_dwm_engine::revert_dwm_theme()`, which every quit path calls (tray Quit, `quit_lens`,
    `RunEvent::Exit`, uninstall);
  - the panic hook in `lib.rs`.
- **Pin on top** is the only change to another window. Lens records each window it pins and sends
  `HWND_NOTOPMOST` back on quit. Windows that were already topmost are not recorded, so the app's own
  choice is never undone.
- **Never decorated:**
  - protected processes (`win_rules::SHELL_PROCESS_FRAGMENTS` — Lens and the Windows shell hosts —
    and `win_rules::ANTI_CHEAT_FRAGMENTS` — anti-cheat services, their launchers and protected games);
  - the never-decorate list;
  - apps with a "Leave alone" rule;
  - fullscreen windows. A window counts as fullscreen when it covers its monitor and has no caption,
    so a maximised app is not treated as a game even when the taskbar is hidden. (The window-button
    overlay uses its own, stricter rule: see "Window buttons: which windows" below.)
  - Precedence is in that order: `win_rules::decorate_decision`, which is tested.
- **No hooks into other processes.**
  - Focus changes arrive through the existing out-of-process WinEvent tracker (`win_events.rs`).
  - Moves of the focused window come from a `LOCATIONCHANGE` hook scoped to that window's process,
    which is re-scoped on every focus change.
  - The picker only watches `GetForegroundWindow()`, since clicking a window focuses it. There is no
    mouse hook.

## Storage

Settings live in `%APPDATA%\LensUI\window-styling.json`, next to `window-rules.json`. **`config.rs` is
not touched.** Older rule files load unchanged, because `inactiveOpacity` defaults to `null`.

## IPC

| Command | Args | Returns |
|---|---|---|
| `get_window_styling_cmd` | — | `{ settings: WindowStyling, caps: StylingCaps }` |
| `set_window_styling_cmd` | `{ settings }` | cleaned `WindowStyling` (applies at once) |
| `peek_window_cmd` | `{ hwnd, durationMs? }` | `()`, or an error for fullscreen / excluded / minimised windows |
| `end_peek_cmd` | — | `()` |
| `set_window_pinned_cmd` | `{ hwnd, pinned }` | `bool` (pinned now) |
| `list_pinned_windows_cmd` | — | `PinnedWindow[]` |
| `pick_window_cmd` | `{ timeoutMs? }` (default 20 s) | `PickedWindow \| null` |
| `cancel_pick_window_cmd` | — | `()` |

Types are in `src/types/generated.ts`, which is regenerated.

## Shared-file edits made in this PR (minimal, needed to compile)

- `src-tauri/src/lib.rs`:
  - adds `mod win_focus_dim;`;
  - adds the 8 `commands::rules::*` entries in `generate_handler!`;
  - adds `win_focus_dim::shutdown();` in the panic hook.
- `src-tauri/src/commands/mod.rs`: adds `pub(crate) mod rules;`.
- `src/types/generated.ts`: regenerated.
- `tools/parity/mock/core.ts`: adds mocks for the new commands. `?styling=demo` shows the feature
  switched on and `?styling=w10` simulates a Windows 10 PC.

Not touched: `config.rs`, `lens.ts`, `useLensState.ts`, `ControlCenterSurface.tsx`.
`WindowRulesCard` now renders the **Focus & Borders** card followed by the existing rules card, so the
existing mount in Settings › Windows & Keys shows both.

## Snippets for the integrator

**1. Dock hover peek (W5-A, `DockSurface.tsx` / `DockPreviewStrip.tsx`).** Start the peek after
`peekDelayMs` of hovering a preview thumbnail, re-call it to extend, and end it on mouse-out:

```ts
const { settings } = await invoke<Gen.WindowStylingState>("get_window_styling_cmd");
let peekTimer: ReturnType<typeof setTimeout> | null = null;
const onThumbEnter = (hwnd: number) => {
  peekTimer = setTimeout(() => invoke("peek_window_cmd", { hwnd, durationMs: 4000 }).catch(() => {}), settings.peekDelayMs);
};
const onThumbLeave = () => {
  if (peekTimer) clearTimeout(peekTimer);
  invoke("end_peek_cmd").catch(() => {});
};
```

**2. Dock context menu "Pin on top"** (replaces the untracked `window_action_cmd("toggle_topmost")`,
so Lens can undo it on quit):

```ts
invoke<boolean>("set_window_pinned_cmd", { hwnd, pinned: !isPinned });
```

**3. Optional full-size preview page (`src/main.tsx`).** Not needed for the feature; useful for docs:

```ts
focusdim: lazy(() => import("./surfaces/FocusDimSurface").then((m) => ({ default: m.FocusDimSurface }))),
```

**4. Backup / "Remove all Lens changes" (`commands/backup.rs`).**
- Include `window-styling.json` in the export, next to `window-rules.json`.
- In `remove_all_lens_changes_cmd`, call `crate::win_focus_dim::shutdown();` before
  `win_dwm_engine::revert_dwm_theme()`. That call already shuts the overlays down too, so this
  only makes it explicit.

**5. After PR #5 (Windows 10 and 11) merges.** Swap `win_focus_dim::os_build()` for
`win_theme::windows_build()`, and set `caps()` from `win_theme::os_features()`. The registry read
here only exists so this branch does not depend on #5.

## Tests

- Rust, `tests/win_focus_dim.rs`:
  - fullscreen detection;
  - dim and DPI maths, and corner radii by OS and rule;
  - gradient interpolation and rounded-rect SDF signs;
  - ring pixels: never over the window, premultiplied glow, gradient direction;
  - strips cover every visible pixel, never overlap, and use less than the full overlay;
  - spec from settings.
- Rust, `tests/win_rules.rs`:
  - inactive opacity: resolves, is clamped, and never makes a window more opaque;
  - old files still load;
  - styling cleaning;
  - `decorate_decision` precedence (protected → list → rule → fullscreen).
- Frontend, `src/__tests__/windowStyling.test.ts`: the UI's copy of the cleaning rules, the preview
  border per OS, and the Windows 10 note.
- Screenshots in `docs/screenshots/window-styling/`:
  - the card in its default, styled, light and Windows 10 states;
  - the rules card with the new **Inactive** row;
  - the dim and border preview.


## The legacy in-app hook (experimental, off by default)

Lens styles windows from outside their process. One optional extra, **Legacy In-App Window Styling**
(`func.injectedHook`), installs a global `WH_CALLWNDPROC` hook so a small DLL can restyle a window
that keeps its old titlebar. Because Windows loads a global hook's DLL into every app with a window,
this stays an explicit experimental switch and is fenced in (`win_hook_guard.rs`, docs/brain/BUGS.md
B-05, B-06):

- **Kept out when it could do harm.** While the switch is on, the engine re-checks every 1.5 s. If
  an anti-cheat service or a protected game is running, or a fullscreen app is in front, the hook is
  removed at once; it returns only after about six clear seconds.
- **Removed, not abandoned.** Switching it off, quitting, the tray's Exit and Remove all Lens changes
  all call `stop_dwm_hook_engine()`: the hook is removed, apps are nudged to unload the DLL, and the
  thread ends. No restart needed.
- **The DLL on disk is the one built into this Lens.** It is named by its content hash and compared
  byte for byte before each load; a different, partial or altered copy is replaced, and nothing is
  loaded if a matching copy can't be guaranteed.
- **The DLL refuses excluded processes.** Its `DllMain` returns FALSE in shell hosts, anti-cheat
  services and protected games, so nothing of Lens stays in them. Lens's own process loads it (to
  install the hook) and does nothing with it. The committed `lens_dwm_hook.dll` predates this change;
  release installers are rebuilt from source by CI.

Settings shows whether the helper is in use right now or paused.

## Window buttons: which windows, which look, which side

One decision per window, `caption_rules::skip_reason` (pure, tested on any machine), strongest
reason first:

1. **Protected** — Lens itself, Windows shell hosts and every name on
   `win_rules::ANTI_CHEAT_FRAGMENTS`, matched against the process's full path, plus any process
   Windows will not name. The engine has no list of its own. Two source tests in
   `tests/win_rules.rs` fail the build if any file under `src-tauri/src` names an anti-cheat
   process itself, or if an engine that touches other apps' windows (window buttons, DWM styling,
   dimming, tiling, Alt+drag, the key hook, pointer effects) stops asking `win_rules`.
2. **Excluded** — `windowControls.excludedProcesses` (Settings › Windows & Keys › Window styling ›
   Apps and window buttons). "Notepad.exe", "notepad" and a full path all mean the same app; whole
   names only, so excluding Notepad does not exclude Notepad++.
3. **Left alone by a rule** — a per-app rule with `exclude`.
4. **Fullscreen** — the window covers its whole monitor and is not a maximised window that keeps
   its frame (`caption_rules::is_fullscreen`, `has_frame`: `WS_CAPTION` or `WS_THICKFRAME`). A
   framed maximised app is not fullscreen (with the taskbar hidden it covers the monitor too); a
   maximised one with no frame is (a video or game that went full screen that way). Windows' own
   word counts as well: the foreground window covering its monitor while
   `SHQueryUserNotificationState` says Direct3D full screen or presentation mode. Checked on every
   sync and on every move event (`look`), so buttons go the moment a video goes full screen, on
   any monitor. Test: `caption_rules::tests::a_full_screen_video_never_gets_buttons`.

| Setting | What the engine does | Where it is drawn |
|---|---|---|
| `windowControls.order` | Order of the three buttons, left to right | `caption_paint::slot_buttons` |
| `windowControls.style` | `traffic-classic`, `traffic-muted` (soft fill, 1 px outline), `minimal-dots` (smaller, slightly see-through), `accent-pills` (18 × 10 pills); the colours of the in-app buttons in `global.css` | `caption_paint::render_with` |
| `windowControls.position` | `top-left` puts the buttons 18 px in from the window's left edge and lays a plain title-bar patch over the native buttons on the right | `render_with` mirrored, `render_cover` |
| `windowControls.excludedProcesses` | No overlay for those apps | `caption_rules::clean_exclusions` |

**The left side has a limit that cannot be removed from outside the app.** The left end of a title
bar is where apps put their icon, title, tabs and tools. Lens asks the window what is there
(`WM_NCHITTEST`, `caption_paint::left_side_is_free`) and only uses the left where every point is
plain caption or the window icon. Browsers, File Explorer, Terminal, Notepad and most Windows 11
apps answer "client" (tabs or tools) and keep their buttons on the right. On a classic title bar
the buttons cover the icon and the start of the title text. The patch on the right takes clicks
and does nothing with them. Needs a look on a real PC before it is offered more widely.

Tests: `caption_rules::tests` (all 42 names in four spellings each, shell hosts, exclusions,
precedence, fullscreen), `caption_paint::tests` (every style blends on both sides, each style's
colours in the configured order, the mirror, the cover, the left-side probe), and
`tools/parity/caption/run.mjs` now runs every style on both sides over every title bar.

## Lens sets the colour, then paints (the window-button makeover)

The overlay used to *guess* each title bar's colour by reading the screen, and every wrong guess
(a fade, an open animation, title text, Mica, a repaint) showed as a strip or lines around the
dots. On Windows 11 Lens already sets every standard title bar's colour itself
(`DWMWA_CAPTION_COLOR`, `win_dwm_engine::style_hwnd`), so the guess was never needed there.
`caption_known.rs` (pure, unit-tested) now decides per window:

| Title bar | Lens's colour known? | What happens |
|---|---|---|
| Drawn by Windows (`caption_known::title_bar_kind`: the client area starts at least 18 px × scale below the frame) | Yes (Windows 11, Lens's frames) | `win_dwm_engine::overlay_caption_rgb` sets `DWMWA_CAPTION_COLOR` and the overlay paints exactly that colour. No screen reading for colour. |
| Drawn by the app (Chrome, Edge, Firefox, Electron, VS Code, Terminal, Store/WinUI apps, the new File Explorer) | No: apps ignore `DWMWA_CAPTION_COLOR` | Read from the screen under the buttons (below). `windowControls.customTitleBars` (on by default, Settings › Windows & Keys › Apps and window buttons) switches this off. |
| Drawn by Windows, on Windows 10 or with Windows' own frames | No | Read from the screen too, whatever `customTitleBars` says: that switch is about the title bars apps draw. |

With Windows' own frames the overlay's rounded corner is Windows' own (8 px), not the theme's
(`caption_paint::window_corner`).

**Check, don't guess.** The screen is still read, but only to *confirm*: the screen under the
overlay itself, seen through it (below), must show Lens's colour on the middle rows
(`caption_track::known_matches`); a read that isn't usable says nothing either way. A new overlay shows once a read
confirms the colour (or after 0.4 s when nothing could be read). A read that disagrees hides the
overlay at once (Windows' buttons show), and three disagreeing reads in a row give the window up
until it is resized or a setting or theme changes (`caption_known::Check`). So the overlay is either
exactly the title bar's colour or not on screen at all.

**App-drawn title bars: read under the buttons, seen through them.** Chrome, Edge, Firefox, Electron apps, Store
and WinUI apps, Terminal and the tabbed File Explorer (`caption_known::APP_DRAWN_CLASSES` plus the
client-area rule) ignore the colour Lens sets, so `windowControls.customTitleBars` (on by default)
reads it from the one place that is always the truth: the screen exactly under the overlay, where
the native buttons sit on the title bar's own colour. While the overlay is on screen it is left out
of that one read (`SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)` on the overlay, `DwmFlush` so
the change has reached the screen, read, then back to normal; the overlay never leaves the monitor).
All reads of one sync go in one batch on the reader thread (`read_batch`), so that is one frame's wait however many
windows are read. Each row takes the row's median (the native glyphs are thin lines), and a row that
isn't mostly one plain colour (an image theme, a hovered native button) makes the read unusable
(`caption_track::rows_from`): Windows' own buttons show. A read that still shows Lens's own three
dots (the exclusion didn't apply) is thrown away (`caption_track::read_shows_own_dots`); after three
of those in a row, see-through reads are off for the run and only reads taken while the overlay is
hidden are used. No see-through reads while a Lens window, a screen capture tool or any other
full-screen window is in front, so a screenshot taken then always has Lens's buttons in it. A new or
returning overlay shows only once two reads in a row agree (or the read agrees with what it showed
before a drag), so it never appears in a colour the title bar is only passing through.
`PrintWindow` was tried first and dropped: Chromium and Electron hand back a black or stale picture,
which is why Chrome, Edge and VS Code got no buttons (or dark ones) in the first CI run.

### When an app's title bar can't take Lens's buttons, the app keeps its own

Reported 2026-12-09 on Steam: the buttons were too big, covered some of Steam's own controls and
came out in the wrong colour. Where Lens can tell the colour or the fit is off, it now leaves the
window's own buttons alone. Four rules (pure parts unit-tested in `caption_track.rs` and
`caption_paint.rs`; the engine in `win_caption_engine.rs`):

| Rule | Why (what Steam showed, CAMPTOP, 96 DPI) |
|---|---|
| **The app must say where its buttons are.** An app-drawn title bar gets Lens's buttons only when `WM_NCHITTEST` answers min/max/close over its own buttons (`caption_paint::probe_caption_buttons` finds them). Chrome, Edge, Firefox and Electron's built-in buttons do. A window too busy to answer (an app still starting) hasn't said no: Lens asks again for about 11 s (`probe_window`, `probe_retry_ms`). | Steam (class `SDL_app`) draws its buttons and answers "client" over them. Lens fell back to the standard 138 px overlay and sat over Steam's buttons plus the strip beside them. |
| **Never wider than the app's own buttons.** On a title bar the app draws, narrower buttons shrink the overlay to their width; under 70 % of the standard width (dots too small, or a window with fewer than three buttons) the window keeps its own (`caption_paint::fit_width`). Wider ones still get padding (`pad_for`). A title bar Windows draws keeps the standard width: `WM_NCHITTEST` answers there with an older, smaller size (104 px for buttons drawn 138 wide). | The old rule only ever grew the overlay. |
| **The colour beside must be under the buttons too.** A plain strip beside the buttons names the row's colour only when it is a near shade of the colour under the buttons (`BESIDE_SHADE`, 32) or covers a fair share of that row (`BESIDE_SHARE`); otherwise the read fails and Windows' or the app's buttons show (`caption_track::row_colour`). | Steam's green account button (#3A4E1A) sits right beside its buttons on a #181D25 bar; Lens painted the green. |
| **Keeps failing: give up.** For a guessed (sampled) colour, reads that find a title bar Lens can't match count like a known colour's mismatches (`caption_known::Check`): three in a row over 1.5 s and the window keeps its own buttons until it changes size or a setting changes (`SAMPLE_CHECKS`). | The dots no longer come and go in a wrong colour. |

### At rest

The engine listens only for the window events it acts on, and for none while the buttons are off. A
burst of stacking changes is answered once, and a program's rights are looked up once. Its watchdog
looks only while the engine works on something, so a quiet minute is no longer taken for a stuck engine.

### Window buttons never trail their window

The buttons are Lens's own small window over another app's title bar, and Windows never moves two
windows of two processes in the same frame. Anything that moved the window and didn't move the
buttons in the same moment left a stale frame: dots trailing a drag, a sliver of the native Close
button beside them, dots floating where a window used to be, or a background window's dots jumping
in front of the window covering it. The rule now (`caption_track.rs`, pure and unit-tested) is that
the buttons are either exactly where the window says they belong (same place, size, scale and
maximised state, directly above it in the stack) or not on screen at all:

| Change | What the buttons do |
|---|---|
| The person drags or sizes the window with the mouse | Step aside at Windows' move-size start, before the first move; Windows' own buttons show for the drag. Back at the drop, at once for a pure move (the read under them, now hidden, must still agree), after the window has been still for 260 ms when the drop changed its size (a snap animates after the drop). |
| Moved by code (an app, Win+Shift+arrow) | Follow on the same event, then the window is read again: if it moved in between, they hide until it is still rather than trail it. |
| Size, scale (DPI) or maximised state changes (maximise, restore, snap, a move to another display) | Hide on the first event, back once it has been still for 260 ms and re-measured. |
| Another window raised over it, or it is raised | Put back directly above their own window on the same event (`EVENT_OBJECT_REORDER`, focus), never above a window that covers it. Restacking never moves a background window's buttons to the top of the stack any more (the old sync did that whenever their window's size or colour changed). |
| Minimised, hidden, closed, cloaked (another virtual desktop) | Hide on the event. |
| The app repaints its title bar, or focus changes and it fades, while the window stays put | Out of sight at once, but for up to half a second they go on catching clicks where they were ("The unseen moment" below). |
| A click on the dots | Acts only if the buttons are on screen (seen, or in that unseen moment) exactly over their window; a click that lands where the window has just left does nothing. |
| A hover repaint | Repaints in place; it can no longer pull the buttons back to the place the window has just left. |

**The unseen moment.** When an app repaints its own title bar, the buttons step aside for about 125
to 450 ms. They used to leave the screen for it, which put the app's own buttons under the pointer,
and Windows' Close (46 px wide) reaches under Lens's green (38 px in from the edge). In a CI run a
click on green landed in such a gap and closed VS Code: the engine's read from that moment shows the
red hover of VS Code's own Close under the pointer. Now they turn unseen instead of leaving
(`guard_slot`): every pixel has alpha 1 of 255, the least that still takes a click, so a click does
what Lens's button there does. It ends when the buttons show again, when the window moves, changes
size, is dragged or goes away, or after 500 ms (`caption_track::GUARD_MS`), so an app whose title bar
Lens can't match gets its own buttons back. Colour reads leave it out, as they do shown buttons. If a
read catches it anyway, its pixels still round back to the title bar's colour
(`caption_track::guard_pixels`). The real-window test clicks green inside the gap after a focus
change on every browser and VS Code.

Every event for a tracked window runs one cheap look (`verify_slot`: frame, DPI, maximised, visible,
the overlay's own rectangle and its place in the stack; no screen read). After any change, the same
look runs for every window every frame (16 ms) until 0.7 s after the last change, and colours are
re-read every third frame while a window settles. Then only the 220 ms tick remains. Before an
overlay is shown or moved after a colour read, the window is read once more: if it moved during the
read, the overlay waits for the next look.

Keeping the engine free to follow the next move matters as much as reading well. The first runs on
real Windows showed syncs of 20 to 120 ms running back to back, because every window that couldn't
show its buttons (one behind another window, a title bar that isn't plain) was read again on every
third frame for as long as it stayed hidden, and events waited behind those reads. A single read of
the screen took 20 to 70 ms there, and asking a busy app where its buttons are took up to 90 ms.
Now:

- Screen reads and questions to other apps run on their own thread (`lens-caption-reader`). The
  engine's thread only looks at windows and moves, hides and restacks overlays, so it is always
  free for the next event. A read that comes back counts only if the window and its overlay are
  still exactly where they were when it was asked for and nothing moved since; otherwise it is
  dropped and the next one is asked. While a window's own buttons are being measured at a new size,
  its overlay waits.

- A window whose buttons area is covered by another window isn't read at all (three
  `WindowFromPoint` checks), and doesn't keep the frame-rate check running.
- A read that keeps the buttons hidden spaces out the next one: 60 ms, doubling, at most a second
  (`caption_track::read_backoff_ms`). Focus, a drop, a resize or a setting change starts it afresh.
- Nothing is read within 90 ms of a window moving (`caption_track::READ_STILL_MS`): the screen shows
  the new place a frame or two later, and a read sooner sees the old picture and hid the buttons for
  nothing.
- Each window's process path is asked once, not on every sync.

What the third and fourth runs taught about the reads themselves:

- The top and bottom row or two under the buttons can catch the window's edge (a border, a rounded
  corner, the line under the title bar), and that used to fail the whole read. Up to two rows at
  each end now take the nearest plain row (`caption_track::rows_from`, `EDGE_ROWS`); an uneven row
  in the middle still fails it.
- The area under the native buttons can be a shade off the rest of the title bar (a gradient), and
  while Lens's buttons are hidden the pointer can be over a native one: on the runner, a window
  opened where the last one's Close was clicked showed the red hover on its own Close, a third of
  every row, and never got Lens's buttons. The same capture now also reads 40 px of title bar beside
  the buttons. Where that strip is almost all one colour (85%), that is the colour painted: it is
  what the overlay's edge must disappear into, and Electron apps (VS Code) and Firefox give the
  area under their native buttons a shade of its own (7 to 24 apart on the runner). Otherwise a
  row's colour is its most common colour, used when the strip beside agrees (within 12, and the
  colour covers at least 30% of the row) or, with nothing beside to agree, when it covers 60% of
  the row (`caption_track::row_colour`).
- The strip beside isn't always title bar. VS Code opens panels over its own title bar but under its
  window controls, so the strip showed the panel's shadow, edge and inside, and Lens drew them across
  its buttons (and the test failed when it caught the panel fading in: "28 of 33 overlay rows
  differ"). An edge between two neighbouring rows of the strip that the title bar under the buttons
  doesn't have means a panel: the strip is then ignored and the colour under the buttons is used
  (`caption_track::strip_covered`). The test sees the same edge and then asks for one even colour
  across the buttons.
- A title bar the app draws fades between its active and inactive colours on a focus change, and no
  read keeps up with a fade. Those buttons step aside on the focus change (every window whose
  active state changed) and come back once the colour has held still for 150 ms; some apps start
  their fade late. Colours Lens set don't fade, so those buttons stay.
- Browsers and Electron apps paint a placeholder title bar first (Chrome and Edge #202020, VS Code
  #1F1F1F on the runner) and their theme's colour a second or more later. Lens's buttons matched
  the placeholder, then lagged the change until the next once-a-second check. The title bar under
  shown buttons on an app-drawn title bar is now read every 60 ms for 2 s after the window appears
  or its focus changes, every 150 ms until 6 s, then every second (`caption_track::follow_gap_ms`),
  on the reader thread. The focus part is for Firefox's private window and VS Code, which take
  their inactive colour up to a second after focus leaves, after the buttons had already come back
  in the old one. The frame-rate tick keeps running while any window is followed this closely;
  before, it stopped a second after the last change and the close reads waited for the next
  periodic sync (Firefox's dark inactive colour showed under white buttons for most of a second).
- When such a read finds the app's own buttons area changed under shown buttons, the app repainted
  its title bar: the buttons step aside at once and come back when two reads agree on the new
  colour, rather than repainting straight into a colour the title bar may only be passing through.
  A read asked while the buttons were hidden never counts once they have shown: it isn't kept out
  of the capture, so it can catch Lens's own buttons (that read once made every window's buttons
  flicker off and on after each move, the bottom row looking "repainted").
  The test counts a colour mismatch only when the look straight after still shows it, and prints a
  one-look mismatch as a note.
- While Lens reads the title bar through shown buttons, it hides the overlay from screen captures
  for a few ms (people still see it). A test capture in that moment shows the native buttons
  underneath instead (Edge's area there lacks the darker line on the title bar's last row), so the
  test captures again until the overlay was in the picture (`GetWindowDisplayAffinity`).
- The test moves the pointer somewhere empty before it compares colours: left resting over the last
  app's Close (every app opens in the same place), Windows showed its own "Close" tooltip over the
  title bar strip the test compares with, and the reference itself was wrong (white or dark boxes
  in the strip while Lens's own reads, traced, saw the plain title bar).

With `LENS_CAPTION_TRACE` set, slow syncs say where the time went (listing windows, using reads,
applying), slow probes are named, a read that finds the title bar uneven names the row and its
colour, and every hidden overlay says once why it is still waiting.

Real windows in CI: `tests/e2e/caption.mjs` (Windows E2E job, and on its own in `caption.yml` for
a PR labelled `caption-e2e`) opens Notepad, Registry Editor, a console, System Information, Chrome
(light, dark, incognito), Edge (light, InPrivate), Firefox (normal, private) and VS Code with Lens
running. Visual, active and inactive: every app must get its buttons, and every overlay row must
match the real title bar beside it within 2 per channel (`tools/e2e/caption.ps1 scan`). Motion: the
window is moved and resized by code, dragged by its title bar with the real mouse, maximised,
restored, snapped left and right, and covered and uncovered by another window, while the helper
samples it every millisecond or so (it finds each overlay by the `LensCaptionTarget` property the
engine sets on it). A visible overlay out of place for more than 40 ms, or not back in place within
0.9 s of the window coming to rest, fails. With `LENS_CAPTION_TRACE` set, the engine writes every
show/hide decision to a file, and the test prints its last lines on failure. Function: the real cursor clicks yellow (minimised), green
(maximised), green again (restored) and red (closed) on every app. Store apps can't be installed on
the Windows Server runner, so they are covered by the class rule and unit tests only. Display scaling can't be changed on the runner, so 125-250 % is covered by the unit
and parity tests only.

Tests: `caption_track::tests` (every verdict: keep, follow a move, hide on size, scale, maximise
and drag; moved while placing; the corner and border inset; the stack check with and without a
cover; reads under the buttons ignore glyphs and refuse busy rows; Lens's own dots in a read are
caught), `caption_known::tests` (title-bar kind at 6 DPIs, maximised captions, the decision table,
the check on the reported screenshot's colours, give-up and recovery), and a `known` mode for every
app scene × 3 scales in `tools/parity/caption/run.mjs` (exact paint when confirmed; plain title
bars must confirm; a wrong colour must be rejected).

Real-PC checks for this change: Notepad (classic), Paint, Task Manager, Control Panel, Registry
Editor and an MMC console show dots with no strip, active and inactive, maximised and restored, at
100/125/150 %; Chrome, Edge, VS Code, Terminal, Calculator and File Explorer show dots in their own
title bar colour, light and dark, and turning the switch off gives them Windows' own buttons back;
dragging any window shows Windows' buttons for the drag and Lens's straight after the drop, with no
dots left behind; a window moved to a display with another scale gets correctly sized dots; a
screenshot (Print Screen, Snipping Tool, Lens Snip) has Lens's dots in it.

## Window buttons blend into every title bar

Lens's coloured window buttons on other apps' windows are drawn by `win_caption_engine.rs`: a small
layered window laid over each window's own minimise/maximise/close buttons. It has to be opaque
(the native buttons are underneath), so it only blends if every pixel that is not one of the three
dots is exactly the title bar's colour on that row. The pixels come from
`src-tauri/src/caption_paint.rs`, which is pure and tested on any machine.

Why a strip used to show (the "new window options don't blend" report):

- **One colour for the whole overlay.** The old engine read five pixels and painted their median
  everywhere. A gradient or Mica title bar, a caption shorter than the overlay (maximised windows,
  apps with a thin caption) or title text near the sample points left a visible box.
- **Read once, too early.** Colours were re-read only at activation and at the end of a move.
  DWM fades the caption between its active and inactive colours, a new window often paints its
  caption after it first shows, and Lens's own frame restyle runs on a debounced worker after a
  theme change, so the single read could catch a colour the title bar was only passing through
  and keep it until the next activation.
- **A fixed caption height** (31 px, 38 for Chromium) that ignored maximised windows.

What is guaranteed now:

- The colour is read **per row** (one screen capture per read; a row only counts where
  `WindowFromPoint` says the pixel belongs to that window), so gradients, tab strips and a caption
  that ends above the overlay's bottom edge match row by row.
- **Calibrated, not guessed** (the "olive box" report: a green pill beside the buttons coloured the
  whole overlay). While the overlay is hidden (a new window, and after every maximise, snap or
  resize) the engine reads the area *under* it: the native buttons sit on the title bar's own
  colour and the row median ignores their glyphs. For each row it then picks the nearest of up to
  10 strips beside the overlay that matches (`caption_paint::calibrate`). While the overlay shows,
  only those strips are followed (`caption_paint::follow`): when most rows change together the
  title bar changed (activation, theme, Mica) and rows without a clean strip move by the average
  change; when only a few rows change, app content moved into their strip (a hover, longer title
  text) and those rows drop that strip instead of taking its colour.
- **The read under the overlay is checked before it is painted** (the "light lines behind the
  dots" report). It is only the title bar if the screen showed the title bar at that moment; a
  window still animating into a maximise or snap, an app repainting or an overlay the screen had
  not dropped yet put other pixels there, and a row no strip confirmed kept that colour for good.
  Now a row is painted from that read only when a strip beside the overlay matched it, when no
  strip could be read on that row (a window in front), or when it sits within 6 per channel of
  the checked rows around it (gradients, Mica). Any other row takes the colour between its checked
  neighbours (`caption_paint::checked_truth`).
- **Wide native buttons** (an extra button, wider touch buttons): the probed width is covered with
  plain title bar on the overlay's outer side (`caption_paint::render_padded`, `pad_for`); the dots
  keep the window's scale and place, and a click on the padding counts as the nearest button.
- **Behaviour**: events from child windows are ignored and the rest are coalesced into one posted
  sync (a message, not a timer: WM_TIMER starves under a steady event stream, which made the
  dots flicker) (bursts used to queue a full sync each, so the dots trailed and tore); a window that is
  hidden, closed, minimised or cloaked (moved to another virtual desktop) hides its dots at once,
  after checking the window really is gone (events arrive late, and some apps send them while
  staying on screen).
- After a new window, activation, a move or resize, the colour is re-read on every 220 ms tick for
  1.4 s; after a setting or theme change, for 2.5 s. One settled window is re-read per tick in
  turn, so a caption that changes later is caught within a few seconds.
- A new overlay stays hidden (the native buttons show) until two reads agree or 0.9 s passes, so it
  never appears in a colour the title bar is passing through.
- The caption height comes from DWM's caption-button bounds when they look like real buttons
  (this follows maximised windows), else the known Chromium height, else 31 px.
- `caption_paint` unit tests: every non-button pixel equals the row's title-bar colour (opaque)
  for 6 DPIs × 3 caption heights × 3 orders × hover × 3 corner radii × 7 title-bar colours; the
  feathered left edge and the rounded corner carry the same colour at partial alpha; each row of a
  gradient gets its own colour; the median ignores title text and rows of other windows.
- `caption_paint` sampling tests: calibration skips app content beside the buttons, a read under
  the overlay that is not the title bar (the reported light lines) is not painted, a real
  caption change is followed on every row (including rows with no clean strip), content moving
  into a strip is not taken for the title bar, covered rows; padding covers wide buttons without
  moving the dots and clicks land on the right slot.
- App scenes in `tools/parity/caption/run.mjs`: the whole read pipeline over 10 title bars with
  app content beside the buttons (green pill, toolbar icons with a hover, search box, account
  picture, title text, a browser's new-tab button, accent and Mica title bars) at 3 scales; the
  window opens active with the overlay hidden and then deactivates. It fails if any pixel outside
  the dots differs by more than 2, checks that the old single-strip read fails, and writes a
  before/after sheet to `tools/parity/caption/out/apps.html`.
- `tools/parity/caption/run.mjs` (robustness CI job): the real code over every theme pack's title
  bar plus Windows' dark, light, accent, Mica-dark, Mica-light and Chromium title bars × active and
  inactive × normal, maximised, maximised without DWM bounds and Chromium caption heights × all
  three button orders × 100/125/150/200/250 % (hover on a subset), composited over a simulated
  title bar with title text in the sampled strip. It fails if any pixel outside the buttons
  differs by more than 2 per channel, and checks that the old single-colour overlay would have
  failed. `node tools/parity/caption/run.mjs` writes before/after strips and per-scale contact
  sheets to `tools/parity/caption/out/`.

Lens's own windows don't use this overlay: their title-bar buttons sit on the surface itself
(`.traffic-lights` has no background of its own).

Only checkable on a real PC (the CI Windows runner has no visible desktop to read pixels from):

1. Open a new Notepad, Explorer and Settings window in dark and light mode: the dots appear
   within a second with no box around them.
2. Click between two windows: active and inactive title bars both blend after the fade.
3. Maximise and restore: no strip below a shorter maximised caption.
4. Turn on Settings › Personalisation › Colours › "Show accent colour on title bars": the
   accent title bar blends, active and inactive.
5. Switch Lens theme packs with windows open: every title bar blends within about 3 s.
6. Move a window between monitors at different scaling (100 % and 150 %): size and colour follow.
7. Chrome, Edge, VS Code, Windows Terminal and a UWP app (Calculator): no strip; where an app
   draws its own caption the dots sit on its tab strip without a box.
8. Hover the dots: glyphs appear, the background does not change.
