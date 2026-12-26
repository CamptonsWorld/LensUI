#![cfg(windows)]

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, Ordering};
use std::thread;
use windows::core::PCWSTR;
use windows::Win32::Foundation::{BOOL, COLORREF, HWND, LPARAM, LRESULT, POINT, RECT, SIZE, WPARAM};
use windows::Win32::Graphics::Dwm::{
    DwmFlush, DwmGetWindowAttribute, DWMWA_CAPTION_BUTTON_BOUNDS, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
};
use windows::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, GetMonitorInfoW,
    ClientToScreen, MonitorFromWindow, ReleaseDC, SelectObject, AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO,
    BITMAPINFOHEADER, BI_RGB, BLENDFUNCTION, DIB_RGB_COLORS, MONITORINFO,
    MONITOR_DEFAULTTONEAREST, SRCCOPY,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::HiDpi::GetDpiForWindow;
use windows::Win32::UI::Input::KeyboardAndMouse::{keybd_event, ReleaseCapture, SetCapture, TrackMouseEvent, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, TME_LEAVE, TRACKMOUSEEVENT};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, GetClassNameW, DestroyWindow, DispatchMessageW, EnumWindows, GetAncestor,
    GetMessageW, GetWindow, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsIconic,
    IsWindow, IsWindowVisible, IsZoomed, LoadCursorW, PostMessageW, RegisterClassW, SetCursor,
    GetDesktopWindow, GetForegroundWindow, KillTimer, SendMessageTimeoutW, SetTimer, SetWindowPos, ShowWindow, TranslateMessage,
    SMTO_ABORTIFHUNG, SW_HIDE, WM_NCHITTEST, UpdateLayeredWindow, WindowFromPoint, CS_HREDRAW,
    CS_VREDRAW, EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE,
    EVENT_SYSTEM_FOREGROUND,
    EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MOVESIZEEND, GA_ROOT, GWL_EXSTYLE, GWL_STYLE,
    GW_HWNDPREV, GW_OWNER, HWND_MESSAGE, HWND_TOP, HWND_TOPMOST, IDC_ARROW, IDC_HAND, MSG,
    OBJID_WINDOW, SC_CLOSE, SC_MAXIMIZE, SC_MINIMIZE, SC_RESTORE, SWP_NOACTIVATE,
    SWP_NOSENDCHANGING, SWP_NOZORDER, SWP_SHOWWINDOW, ULW_ALPHA, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE, WM_RBUTTONUP, GetCursorPos, WM_SETCURSOR, WM_SYSCOMMAND, WM_TIMER,
    WM_USER, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_POPUP, SetWindowDisplayAffinity, GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN,
    SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN, WINDOW_DISPLAY_AFFINITY, EVENT_SYSTEM_MOVESIZESTART,
};

const WM_MOUSELEAVE: u32 = 0x02A3;
const WM_CAPTURECHANGED_MSG: u32 = 0x0215;
const WM_APP_SYNC: u32 = WM_USER + 42;
/// `SetWindowDisplayAffinity`: shown on the monitor, left out of screen reads (Windows 10 2004+).
const WDA_EXCLUDEFROMCAPTURE: u32 = 0x11;
const WDA_NONE: u32 = 0;
const MAX_POOL_SLOTS: usize = 12;

use crate::caption_paint::{self as paint, BASE_H};
use crate::caption_paint::{order_code, side_code, slot_buttons, style_code, ORDER_YGR, SIDE_LEFT, SIDE_RIGHT, STYLE_CLASSIC};
use crate::caption_known::{self as known, Source};
use crate::caption_track::{self as track, Geo, Verdict};
use crate::caption_rules;

static ENGINE_RUNNING: AtomicBool = AtomicBool::new(false);
static ENGINE_ENABLED: AtomicBool = AtomicBool::new(true);
/// `windowControls.customTitleBars`: also guess the colour of title bars apps draw themselves.
static CUSTOM_OPT_IN: AtomicBool = AtomicBool::new(false);
/// Button order (caption_paint::ORDER_*): Windows' own minimise, maximise, close by default.
static ORDER: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(ORDER_YGR);

/// The same, for who tells the person which button their pointer is on (`pc::win::point`).
pub fn order() -> u8 {
    ORDER.load(Ordering::Relaxed)
}
/// Button look (caption_paint::STYLE_*), `windowControls.style`.
static STYLE: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(STYLE_CLASSIC);
/// Which side the buttons sit on (caption_paint::SIDE_*), `windowControls.position`.
static SIDE: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(SIDE_RIGHT);
/// Apps the person excluded (`windowControls.excludedProcesses`), cleaned by `caption_rules`.
static EXCLUDED: std::sync::RwLock<Vec<String>> = std::sync::RwLock::new(Vec::new());

/// How long after a change (a new window, activation, a move, a theme or setting change) its
/// title-bar colour keeps being re-read. DWM fades the caption between its active and inactive
/// colours, apps paint their caption after they first show, and Lens's own frame restyle runs on
/// a debounced worker, so a single read at the moment of the event can catch an in-between
/// colour (the "new windows don't blend" report). Reading again on every timer tick inside this
/// window lets the overlay follow the caption until it settles.
const SETTLE_AFTER_EVENT_MS: u64 = 1_400;
const SETTLE_AFTER_CONFIG_MS: u64 = 2_500;
/// A settling, showing overlay's title bar is re-read at most this often.
const READ_GAP_MS: u64 = 120;
/// The frame-rate tick only runs a sync (with its screen reads) once no tracked window has moved
/// for this long.
const MOTION_GAP_MS: u64 = 60;

fn now_ms() -> u64 {
    static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    START.get_or_init(std::time::Instant::now).elapsed().as_millis() as u64
}

// ---- Failsafe: the buttons step aside when the engine stops answering --------------------------
//
// Lens's buttons sit in windows of their own over each app's title bar, and all of them are run by
// this engine's one thread. If that thread is held (a slow call on a busy app, a long sync), every
// one of those windows stops answering at once: the pointer turns into the loading wheel over
// them, clicks are swallowed, and the app's own buttons stay hidden underneath. Campton hit exactly
// that ("it removes the window icons and causes a loading wheel, so it blocks my ability to close
// anything").
//
// A watchdog thread checks how long the engine has been at one piece of work. When that is
// [`STALL_MS`], the watchdog makes every Lens button window fully see-through
// (UpdateLayeredWindow with alpha 0, which needs nothing from the stuck thread). A layered window's
// fully transparent pixels take no clicks, so the app's own minimise, maximise and close are under
// the pointer again. When the engine answers again it paints every overlay back.

/// When the engine started what it is doing now, one message or one window event (`now_ms`; 0:
/// idle, waiting for the next).
static BUSY_SINCE: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// What the engine is doing now ([`DOING`] index), for the log line when it stalls.
static ENGINE_DOING: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0);
/// The watchdog has made the buttons see-through and waits for the engine to answer.
static STEPPED_ASIDE: AtomicBool = AtomicBool::new(false);
/// How often the watchdog looks while the engine works, and how many looks at an idle engine send
/// it to sleep until the engine works again.
const WATCH_EVERY_MS: u64 = 250;
const WATCH_IDLE_LOOKS: u32 = 3;
static WATCH_ASLEEP: AtomicBool = AtomicBool::new(false);
static WATCHDOG: std::sync::OnceLock<thread::Thread> = std::sync::OnceLock::new();

const DOING: [&str; 7] = [
    "waiting for work",
    "placing the buttons",
    "reading title bar colours",
    "colouring an app's title bar",
    "handling a click on the buttons",
    "following a window that moved",
    "checking where windows are",
];
const DOING_IDLE: u8 = 0;
const DOING_SYNC: u8 = 1;
const DOING_READ: u8 = 2;
const DOING_COLOUR: u8 = 3;
const DOING_CLICK: u8 = 4;
const DOING_EVENT: u8 = 5;
const DOING_VERIFY: u8 = 6;

fn doing(what: u8) {
    ENGINE_DOING.store(what, Ordering::Relaxed);
}

/// Marks one piece of the engine's work. Window events arrive while it waits for messages and
/// inside other work, so ending one goes back to whatever was running before it.
struct Working(u64);

impl Working {
    fn start() -> Self {
        let before = BUSY_SINCE.swap(now_ms().max(1), Ordering::SeqCst);
        if WATCH_ASLEEP.swap(false, Ordering::SeqCst) {
            if let Some(w) = WATCHDOG.get() {
                w.unpark();
            }
        }
        Working(before)
    }
}

impl Drop for Working {
    fn drop(&mut self) {
        BUSY_SINCE.store(self.0, Ordering::SeqCst);
    }
}

/// Every Lens button and cover window alive now, so the watchdog can reach them without the
/// engine thread (whose thread-local lists it cannot read).
fn live_overlays() -> &'static std::sync::Mutex<HashSet<isize>> {
    static M: std::sync::OnceLock<std::sync::Mutex<HashSet<isize>>> = std::sync::OnceLock::new();
    M.get_or_init(|| std::sync::Mutex::new(HashSet::new()))
}

/// Makes every Lens button window fully transparent, from any thread. Moves nothing, so Windows
/// sends nothing to the stuck engine thread.
unsafe fn step_aside_all() -> usize {
    let list: Vec<isize> = live_overlays().lock().map(|s| s.iter().copied().collect()).unwrap_or_default();
    let mut n = 0;
    for raw in list {
        let h = HWND(raw as *mut _);
        if !IsWindow(h).as_bool() {
            continue;
        }
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r).is_err() {
            continue;
        }
        let (w, ht) = ((r.right - r.left).max(1), (r.bottom - r.top).max(1));
        let clear = vec![0u8; (w * ht * 4) as usize];
        blit_layered(h, None, w, ht, &clear);
        n += 1;
    }
    n
}

/// The watchdog: steps the buttons aside while the engine is stuck and asks for a rebuild when it
/// answers again.
fn start_watchdog() {
    let _ = thread::Builder::new().name("lens-caption-watch".into()).spawn(|| {
        let _ = WATCHDOG.set(thread::current());
        let mut idle = 0u32;
        loop {
            thread::sleep(std::time::Duration::from_millis(WATCH_EVERY_MS));
            let beat = BUSY_SINCE.load(Ordering::SeqCst);
            let now = now_ms();
            idle = if beat == 0 { idle + 1 } else { 0 };
            if idle >= WATCH_IDLE_LOOKS && !STEPPED_ASIDE.load(Ordering::SeqCst) {
                // Nothing to watch: sleep until the engine's next piece of work. Asked again after
                // saying so, in case it started in between.
                idle = 0;
                WATCH_ASLEEP.store(true, Ordering::SeqCst);
                while WATCH_ASLEEP.load(Ordering::SeqCst) && BUSY_SINCE.load(Ordering::SeqCst) == 0 {
                    thread::park();
                }
                WATCH_ASLEEP.store(false, Ordering::SeqCst);
                continue;
            }
            if track::engine_stuck(beat, now) {
                if !STEPPED_ASIDE.swap(true, Ordering::SeqCst) {
                    let what = DOING.get(ENGINE_DOING.load(Ordering::Relaxed) as usize).copied().unwrap_or("?");
                    let n = crate::failsafe::guard::ffi_guard("caption_engine.step_aside", 0, || unsafe { step_aside_all() });
                    eprintln!(
                        "[Lens UI] The window buttons have not answered for {:.1}s ({what}). Lens's buttons stepped aside on {n} windows so each app's own buttons work until they answer again.",
                        now.saturating_sub(beat) as f64 / 1000.0
                    );
                    crate::tester::log("warn", "captions", &format!("window buttons stuck {}ms ({what}), stepped aside", now.saturating_sub(beat)));
                }
            } else if STEPPED_ASIDE.swap(false, Ordering::SeqCst) {
                eprintln!("[Lens UI] The window buttons answer again; putting them back.");
                let mgr = MANAGER_HWND.load(Ordering::SeqCst);
                if mgr != 0 {
                    unsafe {
                        let _ = PostMessageW(HWND(mgr as *mut _), WM_APP_REBUILD, WPARAM(0), LPARAM(0));
                    }
                }
            }
        }
    });
}

static CORNER_RADIUS_PX: AtomicI32 = AtomicI32::new(8);

const VK_LWIN_CODE: u8 = 0x5B;
const VK_Z_CODE: u8 = 0x5A;

/// How long after hiding an overlay the screen is trusted not to show it any more (a few frames).
const HIDDEN_SETTLE_MS: u64 = 60;
/// Events from other apps arrive in bursts (a window being dragged, an app laying out its
/// children); they ask for one sync, posted behind the events already queued, not one sync each.
/// A posted message, not a timer: WM_TIMER is only delivered once the queue is empty, so under a
/// steady stream of events a timer never fired and the overlays fell behind their windows (the
/// dots flickered as windows were raised over them and native buttons showed through).
const WM_APP_SYNC_SOON: u32 = WM_USER + 43;
/// The reader thread finished a batch of screen reads (`lparam`: a boxed `ReadDone`).
const WM_APP_READ_DONE: u32 = WM_USER + 44;
/// The reader thread measured a window's own buttons (`lparam`: a boxed `ProbeDone`).
const WM_APP_PROBE_DONE: u32 = WM_USER + 45;
/// The engine answers again after the watchdog stepped its buttons aside: paint every overlay
/// back.
const WM_APP_REBUILD: u32 = WM_USER + 46;
/// A batch of reads that hasn't come back by then is given up (and the overlays put back in
/// screen reads).
const READ_TIMEOUT_MS: u64 = 1_500;
/// How long an app's own title bar takes to fade between its active and inactive colours.
const FADE_MS: u64 = 150;
/// After a focus change, how long the colour read under an app's own title bar must hold still.
const FADE_STABLE_MS: u64 = 150;
const EVENT_OBJECT_CLOAKED: u32 = 0x8017;
const EVENT_OBJECT_REORDER: u32 = 0x8004;
static SYNC_PENDING: AtomicBool = AtomicBool::new(false);
/// Hovering the green (maximise) dot this long opens Windows' snap layouts (Win+Z), the way the
/// native maximise button does on Windows 11.
const SNAP_HOVER_MS: u32 = 650;
const SNAP_TIMER_ID: usize = 7;
/// Hold to size (docs/plans/window-size-flyout.md): holding the green dot this long opens the
/// size flyout instead of maximising.
const HOLD_TIMER_ID: usize = 8;
/// `windowControls.holdToSize`: off by default until it has passed a real PC.
static HOLD_ENABLED: AtomicBool = AtomicBool::new(false);

/// Asks the window what is at a screen point (`WM_NCHITTEST`), giving up at once if it is hung.
/// `None` when it didn't answer within `wait_ms`, which says nothing about what is there.
unsafe fn nc_ask(hwnd: HWND, x: i32, y: i32, wait_ms: u32) -> Option<u32> {
    let mut res: usize = 0;
    let lp = (((y as i16 as u16 as u32) << 16) | (x as i16 as u16 as u32)) as i32 as isize;
    let ok = SendMessageTimeoutW(hwnd, WM_NCHITTEST, WPARAM(0), LPARAM(lp), SMTO_ABORTIFHUNG, wait_ms, Some(&mut res));
    (ok.0 != 0).then_some(res as u32)
}

/// `nc_ask`, with no answer read as "nothing there" (0).
unsafe fn nc_hit(hwnd: HWND, x: i32, y: i32) -> u32 {
    nc_ask(hwnd, x, y, 20).unwrap_or(0)
}
static MANAGER_HWND: AtomicIsize = AtomicIsize::new(0);

#[derive(Clone, Copy)]
struct CaptionSlot {
    overlay: HWND,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    /// Median title-bar colour (0x00RRGGBB), kept for comparisons; the per-row colours are in ROWS.
    bg_rgb: u32,
    hovered: bool,
    is_topmost: bool,
    order: u8,
    corner_r: i32,
    created_ms: u64,
    /// Re-read the title-bar colour on every tick until then.
    settle_until_ms: u64,
    /// The overlay has been shown (a new one waits for a stable read).
    shown: bool,
    /// The target window's size when last placed; a change means a maximise, snap or resize.
    tw: i32,
    th: i32,
    /// Hidden while the target is still changing size, until then.
    quiet_until_ms: u64,
    style: u8,
    /// SIDE_LEFT only where the window's title bar has room on the left; otherwise SIDE_RIGHT.
    side: u8,
    /// On the left only: the patch over the native buttons at the right end (null otherwise).
    cover: HWND,
    /// Plain title bar added on the outer side to cover native buttons wider than the standard
    /// three (`caption_paint::pad_for`); `w` includes it.
    pad: i32,
    /// When the overlay was last hidden. The screen keeps showing it for a frame or so after
    /// that, so the area under it only counts as the truth once this is a little in the past.
    hidden_ms: u64,
    /// Pixels the overlay keeps clear of the window's top and outer edge so the window's own
    /// 1 px border shows (not maximised); 0 otherwise.
    inset: i32,
    /// The window frame (and scale, maximised state) the overlay was placed for
    /// (`caption_track::verdict` compares every look at the window with it).
    placed: Geo,
    /// When the title bar under the overlay was last read (reads of a settled, showing overlay are
    /// spaced `READ_GAP_MS` apart).
    last_read_ms: u64,
    /// Hidden and waiting: the next read under it not before then (`caption_track::read_backoff_ms`
    /// after reads that kept it hidden), and how many such reads in a row.
    next_read_ms: u64,
    misses: u8,
    /// Another window covers this window's buttons area: nothing to read there, and the buttons
    /// (stacked directly above their window) couldn't be seen anyway.
    blocked: bool,
    /// When the window last moved or changed (reads wait `caption_track::READ_STILL_MS` after it).
    moved_ms: u64,
    /// The colour is read from the screen (a title bar the app draws), not set by Lens.
    sampled: bool,
    /// The window was the foreground window at the last focus change.
    was_fg: bool,
    /// Until then (after a focus change), read colours must hold still for `FADE_STABLE_MS`.
    fade_until_ms: u64,
    /// When the window appeared or its active state last changed: title bars the app draws are
    /// followed closely for a few seconds after that (`caption_track::follow_gap_ms`), because
    /// some repaint late (Firefox's private window and VS Code take their inactive colour over a
    /// second after focus leaves).
    follow_from_ms: u64,
    /// Not shown, but still there unseen and catching clicks since then (0: not): see `guard_slot`.
    guard_ms: u64,
}

/// An overlay's area on screen: x, y, width, height.
type ReadRect = (i32, i32, i32, i32);

thread_local! {
    static SLOTS: RefCell<HashMap<isize, CaptionSlot>> = RefCell::new(HashMap::new());
    static OVERLAY_TO_TARGET: RefCell<HashMap<isize, isize>> = RefCell::new(HashMap::new());
    static CLASS_NAME_W: RefCell<Vec<u16>> = const { RefCell::new(Vec::new()) };
    /// One title-bar colour per overlay row, per target window.
    static ROWS: RefCell<HashMap<isize, Vec<u32>>> = RefCell::new(HashMap::new());
    /// Round-robin cursor: one settled window is re-read per tick, so a caption that changes
    /// later (a theme switch, an app repainting) is caught within a few seconds.
    static RR: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
    /// When the last round-robin re-read was asked (`caption_track::settled_read_ms` apart).
    static LAST_RR: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// When the timed follow-up sync (`DUE_TIMER_ID`) is set to fire (0: not set).
    static DUE_AT: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    /// The native caption buttons' size per window, keyed by the window's size and DPI (probing
    /// asks the window a few dozen questions, so it runs once per size, not on every tick).
    static PROBES: RefCell<HashMap<isize, (i32, i32, u32, Option<(i32, i32)>)>> = RefCell::new(HashMap::new());
    /// Which slot (0..3) the pointer is over, per overlay, for the snap-layouts hover.
    static HOVER_SLOT: RefCell<HashMap<isize, usize>> = RefCell::new(HashMap::new());
    /// Whether the left end of a window's title bar is free, keyed like PROBES (size and DPI).
    static LEFT_FREE: RefCell<HashMap<isize, (i32, i32, u32, bool)>> = RefCell::new(HashMap::new());
    /// The patches that hide native buttons (they take no clicks and show no buttons).
    static COVERS: RefCell<HashSet<isize>> = RefCell::new(HashSet::new());
    /// The dot that was pressed (on the green one it may become a hold), per overlay.
    static PRESSES: RefCell<HashMap<isize, crate::size_flyout::Press>> = RefCell::new(HashMap::new());
    /// Per window: the last read under its hidden overlay, waiting for a second read to agree.
    static AGREE: RefCell<HashMap<isize, (Vec<u32>, u64)>> = RefCell::new(HashMap::new());
    /// Per window: the buttons area under its overlay at the last read (`Under::sig`).
    static UNDER_SIG: RefCell<HashMap<isize, (ReadRect, Vec<u32>)>> = RefCell::new(HashMap::new());
    /// Windows the person is dragging or sizing with the mouse right now (move-size start to end).
    static DRAGGING: RefCell<HashSet<isize>> = RefCell::new(HashSet::new());
    /// When any overlay last had to move, hide or restack: the frame-rate check runs until
    /// `caption_track::BURST_MS` after it.
    static LAST_CHANGE: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static FAST_ON: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    /// When the stacking order was last followed, and whether a sync after a window without Lens's
    /// buttons moved is on its way.
    static LAST_REORDER: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static UNTRACKED_DUE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    /// The window events this thread listens to now (none while the buttons are off).
    static HOOKS: RefCell<Vec<HWINEVENTHOOK>> = const { RefCell::new(Vec::new()) };
    static FAST_TICKS: std::cell::Cell<u32> = const { std::cell::Cell::new(0) };
    /// Reads under visible overlays that came back showing Lens's own dots, in a row. After a few,
    /// see-through reads are off for this run (older Windows) and only hidden reads are used.
    static LEAKS: std::cell::Cell<u32> = const { std::cell::Cell::new(0) };
    /// Windows whose title bar must be read on the next sync (it was just focused or unfocused, or
    /// dropped after a drag), whatever their spacing.
    static FORCE: RefCell<HashSet<isize>> = RefCell::new(HashSet::new());
    /// When a tracked window last moved or changed: syncs with screen reads wait until things have
    /// been still for `MOTION_GAP_MS`, so the engine is always free to follow the next move.
    static LAST_MOTION: std::cell::Cell<u64> = const { std::cell::Cell::new(0) };
    static PREV_FG: std::cell::Cell<isize> = const { std::cell::Cell::new(0) };
    /// Each window's process path, by window and process id (asking Windows for it on every sync,
    /// for every window, was a large part of a sync's time).
    static PATHS: RefCell<HashMap<isize, (u32, String)>> = RefCell::new(HashMap::new());
    /// Why each waiting overlay is still hidden, as last traced (each change is traced once).
    static WHY: RefCell<HashMap<isize, &'static str>> = RefCell::new(HashMap::new());
    /// The last sync's parts in ms (windows listed, screen read, applied) and counts, for the trace.
    static PHASES: std::cell::Cell<(u32, u32, u32, u32, u32)> = const { std::cell::Cell::new((0, 0, 0, 0, 0)) };
    /// The batch of reads the reader thread is working on: when it was sent, what each read was
    /// asked for, and the overlays left out of screen reads for it.
    static IN_FLIGHT: RefCell<Option<Flight>> = const { RefCell::new(None) };
    /// Reads that came back, waiting for the next sync to use them (only if the window is still
    /// exactly where it was when the read was asked for).
    static READY: RefCell<Vec<(ReadMeta, Under)>> = const { RefCell::new(Vec::new()) };
    /// Windows whose own buttons the reader thread is measuring now, by window size and scale.
    static PROBING: RefCell<HashMap<isize, (i32, i32, u32)>> = RefCell::new(HashMap::new());
    /// Windows too busy to answer when Lens measured their buttons (an app still starting): how
    /// many tries went unanswered, and when to ask again.
    static PROBE_RETRY: RefCell<HashMap<isize, (u32, u64)>> = RefCell::new(HashMap::new());
    /// Per window: the screen check of the colour Lens set (`caption_known::Check`), and the
    /// window size it was made at (a resize starts it afresh).
    static CHECKS: RefCell<HashMap<isize, (known::Check, i32, i32, u32)>> = RefCell::new(HashMap::new());
    /// Per window with a sampled (guessed) colour: whether reads under the buttons keep finding a
    /// title bar Lens can't match (`Seen::Mismatch`), at the window size it was made at. Once it
    /// gives up, the window keeps its own buttons until it changes size or a setting changes.
    static SAMPLE_CHECKS: RefCell<HashMap<isize, (known::Check, i32, i32, u32)>> = RefCell::new(HashMap::new());
}

/// The dot under an overlay-client point, counted along the overlay.
fn dot_at(slot: &CaptionSlot, x: i32, y: i32) -> Option<usize> {
    (x >= 0 && x < slot.w && y >= 0 && y < slot.h).then(|| paint::slot_at_padded(slot.w, slot.pad, x, slot.side))
}

/// Is the overlay-client x over the green (maximise) dot of `slot`?
fn on_green(slot: &CaptionSlot, x: i32) -> bool {
    if x < 0 || x >= slot.w {
        return false;
    }
    slot_buttons(ORDER.load(Ordering::Relaxed))[paint::slot_at_padded(slot.w, slot.pad, x, slot.side)] == 0
}

/// Opens the size flyout for the window behind `overlay`, at the pointer.
unsafe fn open_size_flyout(overlay: HWND) {
    let Some(key) = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(overlay.0 as isize)).copied()) else { return };
    let mut pt = POINT::default();
    let _ = GetCursorPos(&mut pt);
    crate::commands::size_flyout::request(key, pt.x, pt.y);
}

/// Windows' own snap layouts (Win+Z) for `hwnd`, which must be in front first.
pub fn open_windows_snap(hwnd: isize) {
    unsafe {
        crate::win_windows::focus_window(hwnd);
        std::thread::sleep(std::time::Duration::from_millis(60));
        if GetForegroundWindow().0 as isize == hwnd {
            keybd_event(VK_LWIN_CODE, 0, KEYBD_EVENT_FLAGS(0), 0);
            keybd_event(VK_Z_CODE, 0, KEYBD_EVENT_FLAGS(0), 0);
            keybd_event(VK_Z_CODE, 0, KEYEVENTF_KEYUP, 0);
            keybd_event(VK_LWIN_CODE, 0, KEYEVENTF_KEYUP, 0);
        }
    }
}

/// Everything the engine takes from settings: `windowControls` (on/off, order, style, side, whose
/// frames, and the per-app exclusion list) and the theme's corner radius.
pub fn set_caption_engine_config(controls: &crate::config::WindowControlsConfig, border_radius: u32) {
    // Windows-style buttons are Windows' own: nothing to paint over other apps.
    ENGINE_ENABLED.store(controls.enabled && !paint::keeps_native_buttons(&controls.style), Ordering::SeqCst);
    HOLD_ENABLED.store(controls.hold_to_size, Ordering::SeqCst);
    CUSTOM_OPT_IN.store(controls.custom_title_bars, Ordering::SeqCst);
    ORDER.store(order_code(&controls.order), Ordering::SeqCst);
    STYLE.store(style_code(&controls.style), Ordering::SeqCst);
    SIDE.store(side_code(&controls.position), Ordering::SeqCst);
    *EXCLUDED.write().unwrap_or_else(|e| e.into_inner()) = caption_rules::clean_exclusions(&controls.excluded_processes);
    CORNER_RADIUS_PX.store(paint::window_corner(&controls.frame_style, border_radius), Ordering::SeqCst);
    let mgr = MANAGER_HWND.load(Ordering::SeqCst);
    if mgr != 0 {
        unsafe {
            let _ = PostMessageW(HWND(mgr as *mut _), WM_APP_SYNC, WPARAM(0), LPARAM(0));
        }
    }
}

/// The window's process as a lower-cased full path ("lens-ui.exe" for Lens itself, empty when
/// Windows will not say, or for a program with more rights than Lens: Windows refuses the clicks
/// Lens's buttons pass on, so those windows keep their own buttons). The whole path is matched
/// against the protected lists, so a game is recognised by its folder as well as its file name.
fn get_process_path_lower(hwnd: HWND) -> String {
    unsafe {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == std::process::id() || pid == 0 {
            return "lens-ui.exe".into();
        }
        let key = hwnd.0 as isize;
        if let Some(p) = PATHS.with(|c| c.borrow().get(&key).and_then(|(id, p)| (*id == pid).then(|| p.clone()))) {
            return p;
        }
        let Some(p) = process_path_uncached(pid) else { return String::new() };
        keep_path(key, pid, p.clone());
        p
    }
}

/// Remembers a window's process path. An empty one keeps Lens's buttons off that window.
unsafe fn keep_path(key: isize, pid: u32, path: String) {
    PATHS.with(|c| {
        let mut c = c.borrow_mut();
        if c.len() > 512 {
            c.retain(|k, _| IsWindow(HWND(*k as *mut _)).as_bool());
        }
        c.insert(key, (pid, path));
    });
}

/// `None` when Windows won't say (asked again later), empty for a program with more rights.
fn process_path_uncached(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            windows::core::PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let outranks = crate::win_rights::outranks(handle) == Some(true);
        let _ = windows::Win32::Foundation::CloseHandle(handle);
        if outranks {
            return Some(String::new());
        }
        ok.then(|| String::from_utf16_lossy(&buf[..len as usize]).to_lowercase())
    }
}

/// Whether Lens must leave this window alone (AGENTS.md §3.4): one shared decision,
/// `caption_rules::skip_reason`, over the shared protected lists in `win_rules`, the person's
/// exclusion list and their "leave alone" window rules. No names are listed here.
fn skip_reason(path_lower: &str, fullscreen: bool) -> Option<caption_rules::Skip> {
    let excluded = EXCLUDED.read().unwrap_or_else(|e| e.into_inner());
    let rule_excluded = !path_lower.is_empty() && crate::win_rules::resolve_for_path(path_lower).exclude;
    caption_rules::skip_reason(path_lower, &excluded, rule_excluded, fullscreen)
}

unsafe fn is_cloaked(hwnd: HWND) -> bool {
    let mut cloaked: u32 = 0;
    DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        &mut cloaked as *mut u32 as *mut _,
        std::mem::size_of::<u32>() as u32,
    )
    .is_ok()
        && cloaked != 0
}

/// One screen capture of a rectangle, as 0x00RRGGBB pixels row by row (`None` if it failed).
pub(crate) unsafe fn capture(x: i32, y: i32, w: i32, h: i32) -> Option<Vec<u32>> {
    if w <= 0 || h <= 0 {
        return None;
    }
    let screen_dc = GetDC(None);
    if screen_dc.is_invalid() {
        return None;
    }
    let mem_dc = CreateCompatibleDC(screen_dc);
    let bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut bits_ptr: *mut core::ffi::c_void = std::ptr::null_mut();
    let mut block = None;
    if let Ok(hbmp) = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits_ptr, None, 0) {
        if !bits_ptr.is_null() {
            let old = SelectObject(mem_dc, hbmp);
            if BitBlt(mem_dc, 0, 0, w, h, screen_dc, x, y, SRCCOPY).is_ok() {
                // 32-bit DIB pixels are B, G, R, X bytes: as a little-endian u32 that is 0x00RRGGBB.
                block = Some(std::slice::from_raw_parts(bits_ptr as *const u32, (w * h) as usize).iter().map(|c| c & 0x00FF_FFFF).collect());
            }
            SelectObject(mem_dc, old);
        }
        let _ = DeleteObject(hbmp);
    }
    let _ = DeleteDC(mem_dc);
    let _ = ReleaseDC(None, screen_dc);
    block
}

/// Whether another window covers any part of the buttons area (`x`, `y`, `w` x `h`) of `target`:
/// three points along its middle, where the window's own overlay and cover count as the window.
unsafe fn covered(target: HWND, slot: &CaptionSlot, x: i32, y: i32, w: i32, h: i32) -> bool {
    let my = y + h / 2;
    [x + w / 6, x + w / 2, x + w - w / 6 - 1].iter().any(|&px| {
        let hit = WindowFromPoint(POINT { x: px, y: my });
        if hit.0.is_null() {
            return false;
        }
        if hit == slot.overlay || (!slot.cover.0.is_null() && hit == slot.cover) {
            return false;
        }
        !(hit == target || GetAncestor(hit, GA_ROOT) == target)
    })
}

/// Traces why a waiting overlay is still hidden, once per change of reason.
fn why_hidden(key: isize, why: &'static str) {
    if why.is_empty() {
        return;
    }
    let changed = WHY.with(|w| w.borrow_mut().insert(key, why) != Some(why));
    if changed {
        trace(|| format!("wait key={key}: {why}"));
    }
}

/// One read under an overlay: the screen exactly where the overlay sits, so the native buttons on
/// the title bar's own colour (`caption_track::rows_from`).
struct Under {
    key: isize,
    /// Each row's title-bar colour, or `None` when the read wasn't usable (not plain, failed, or it
    /// showed Lens's own dots).
    rows: Option<Vec<u32>>,
    /// Read while the overlay was on screen (seen through it), not while it was hidden.
    through: bool,
    /// A see-through read that wasn't possible or showed Lens's own dots (so says nothing about
    /// the title bar).
    leaked: bool,
    /// The buttons area is off every screen (a window pushed past the edge): nothing to read, and
    /// nothing of the buttons can be seen either.
    off: bool,
    /// Each row's most common colour under the buttons, usable or not: the app's own buttons area
    /// as it is now. When it changes under shown buttons, the app repainted its title bar.
    sig: Option<Vec<u32>>,
}

/// What to read in one batch.
struct UnderAsk {
    key: isize,
    overlay: HWND,
    cover: HWND,
    visible: bool,
    /// Unseen but on screen (`guard_slot`): left out of the read like a visible one, and read
    /// either way (it can't change what the read shows).
    guard: bool,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    /// What Lens painted at each dot's centre (overlay-local x, y, 0x00RRGGBB), to catch a read
    /// that shows the dots after all.
    dots: Vec<(i32, i32, u32)>,
    meta: ReadMeta,
    beside_left: bool,
}

/// What a read was asked for: the window's frame and the overlay's rectangle then, and when.
#[derive(Clone, Copy)]
struct ReadMeta {
    key: isize,
    geo: Geo,
    rect: (i32, i32, i32, i32),
    asked_ms: u64,
    /// The overlay was on screen when the read was asked for (so it was read through it).
    shown: bool,
}

/// A batch of reads on the reader thread.
struct Flight {
    sent_ms: u64,
    metas: Vec<ReadMeta>,
    /// Overlays (and covers) left out of screen reads for this batch, put back when it returns.
    excluded: Vec<isize>,
}

/// One read for the reader thread (window handles as numbers: they cross threads).
struct ReadJob {
    key: isize,
    visible: bool,
    /// The buttons sit at the right end, so the plain title bar to compare with is on their left.
    beside_left: bool,
    /// Nothing of the buttons area is on screen (`w` is 0 then).
    off: bool,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    dots: Vec<(i32, i32, u32)>,
}

enum Job {
    Read { flush: bool, jobs: Vec<ReadJob> },
    Probe { key: isize, right: i32, top: i32, w: i32, h: i32, dpi: u32 },
}

struct ReadDone {
    unders: Vec<Under>,
    leaks: u32,
    clean: u32,
}

struct ProbeDone {
    key: isize,
    w: i32,
    h: i32,
    dpi: u32,
    /// `None`: the window didn't answer in time. `Some(None)`: it did, and reports no buttons.
    r: Option<Option<(i32, i32)>>,
}

static JOBS: std::sync::Mutex<Option<std::sync::mpsc::Sender<Job>>> = std::sync::Mutex::new(None);

/// Hands a job to the reader thread (started on first use). Reads of the screen and questions to
/// other apps take tens of ms; on this thread they held up following the next move.
fn send_job(job: Job) -> bool {
    let mut guard = JOBS.lock().unwrap_or_else(|e| e.into_inner());
    if guard.is_none() {
        let (tx, rx) = std::sync::mpsc::channel::<Job>();
        let started = thread::Builder::new().name("lens-caption-reader".into()).spawn(move || {
            while let Ok(job) = rx.recv() {
                crate::failsafe::guard::ffi_guard("caption_engine.reader", (), || unsafe { run_job(job) });
            }
        });
        if started.is_err() {
            return false;
        }
        *guard = Some(tx);
    }
    let ok = guard.as_ref().is_some_and(|tx| tx.send(job).is_ok());
    if !ok {
        *guard = None;
    }
    ok
}

/// On the reader thread: does the job and posts the answer to the engine.
unsafe fn run_job(job: Job) {
    let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
    match job {
        Job::Read { flush, jobs } => {
            let done = Box::new(read_batch(flush, &jobs));
            let raw = Box::into_raw(done);
            if mgr.0.is_null() || PostMessageW(mgr, WM_APP_READ_DONE, WPARAM(0), LPARAM(raw as isize)).is_err() {
                drop(Box::from_raw(raw));
            }
        }
        Job::Probe { key, right, top, w, h, dpi } => {
            let hwnd = HWND(key as *mut _);
            let t0 = std::time::Instant::now();
            // An app still starting answers late: give it longer than a glance, but never hold up
            // the reads of other windows for more than `PROBE_BUDGET_MS`.
            let ask = |x, y| {
                let left = paint::PROBE_BUDGET_MS.saturating_sub(t0.elapsed().as_millis() as u32);
                if left == 0 { None } else { nc_ask(hwnd, x, y, left.min(paint::PROBE_ASK_MS)) }
            };
            let r = paint::probe_window(ask, right, top, dpi as f32 / 96.0);
            let ms = t0.elapsed().as_millis();
            if ms >= 8 {
                trace(|| format!("probe key={key} {ms} ms (reader)"));
            }
            let raw = Box::into_raw(Box::new(ProbeDone { key, w, h, dpi, r }));
            if mgr.0.is_null() || PostMessageW(mgr, WM_APP_PROBE_DONE, WPARAM(0), LPARAM(raw as isize)).is_err() {
                drop(Box::from_raw(raw));
            }
        }
    }
}

/// Whether reading through visible overlays is allowed right now: not after it kept showing
/// Lens's own dots (Windows older than 10 2004), and not while a screen capture tool or a
/// full-screen window is in front (so a screenshot taken then never misses Lens's buttons).
unsafe fn see_through_allowed() -> bool {
    // While Lens records the screen, the buttons stay in every frame.
    if LEAKS.with(|l| l.get()) >= 3 || crate::commands::snip::is_recording() {
        return false;
    }
    let fg = GetForegroundWindow();
    if fg.0.is_null() {
        return true;
    }
    let mut pid = 0u32;
    GetWindowThreadProcessId(fg, Some(&mut pid));
    if pid == std::process::id() {
        return false;
    }
    if SLOTS.with(|s| s.borrow().contains_key(&(fg.0 as isize))) {
        return true;
    }
    let mut r = RECT::default();
    if GetWindowRect(fg, &mut r).is_err() {
        return true;
    }
    let hmon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
    let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
    if GetMonitorInfoW(hmon, &mut mi).as_bool() {
        let m = mi.rcMonitor;
        if r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom {
            return false;
        }
    }
    true
}

/// Sends one batch of reads to the reader thread. Visible overlays (and their covers) are left out
/// of screen reads first (`SetWindowDisplayAffinity`; they stay on the monitor) and put back when
/// the batch returns.
unsafe fn dispatch_reads(asks: Vec<UnderAsk>, now: u64) {
    let through_ok = see_through_allowed();
    let mut excluded: Vec<isize> = Vec::new();
    let mut jobs = Vec::with_capacity(asks.len());
    let mut metas = Vec::with_capacity(asks.len());
    // The screen: only the part of the buttons area on it can be read (Windows reads black beyond).
    let (vx0, vy0) = (GetSystemMetrics(SM_XVIRTUALSCREEN), GetSystemMetrics(SM_YVIRTUALSCREEN));
    let (vx1, vy1) = (vx0 + GetSystemMetrics(SM_CXVIRTUALSCREEN), vy0 + GetSystemMetrics(SM_CYVIRTUALSCREEN));
    for a in asks {
        let mut visible_ok = false;
        if (a.visible || a.guard) && through_ok {
            visible_ok = SetWindowDisplayAffinity(a.overlay, WINDOW_DISPLAY_AFFINITY(WDA_EXCLUDEFROMCAPTURE)).is_ok();
            if visible_ok {
                excluded.push(a.overlay.0 as isize);
                if !a.cover.0.is_null() && SetWindowDisplayAffinity(a.cover, WINDOW_DISPLAY_AFFINITY(WDA_EXCLUDEFROMCAPTURE)).is_ok() {
                    excluded.push(a.cover.0 as isize);
                }
            }
        }
        metas.push(a.meta);
        let (cx0, cx1) = (a.x.max(vx0), (a.x + a.w).min(vx1));
        let off = a.y < vy0 || a.y + a.h > vy1 || cx1 - cx0 < 24;
        let shift = cx0 - a.x;
        let dots: Vec<(i32, i32, u32)> = a.dots.iter().map(|&(x, y, c)| (x - shift, y, c)).filter(|&(x, _, _)| x >= 0 && x < cx1 - cx0).collect();
        // A visible overlay that couldn't be left out of the read would read itself: say so.
        let w = if off || (a.visible && !visible_ok) { 0 } else { cx1 - cx0 };
        jobs.push(ReadJob { key: a.key, visible: a.visible, beside_left: a.beside_left, off, x: if off { a.x } else { cx0 }, y: a.y, w, h: a.h, dots });
    }
    let flush = !excluded.is_empty();
    IN_FLIGHT.with(|f| *f.borrow_mut() = Some(Flight { sent_ms: now, metas, excluded }));
    if !send_job(Job::Read { flush, jobs }) {
        finish_flight();
    }
}

/// The batch is back (or given up): overlays go back into screen reads.
unsafe fn finish_flight() -> Option<Flight> {
    let f = IN_FLIGHT.with(|f| f.borrow_mut().take())?;
    for &h in &f.excluded {
        let _ = SetWindowDisplayAffinity(HWND(h as *mut _), WINDOW_DISPLAY_AFFINITY(WDA_NONE));
    }
    Some(f)
}

/// Whether a batch of reads is out; one that never came back is given up.
unsafe fn reads_in_flight(now: u64) -> bool {
    let stuck = IN_FLIGHT.with(|f| f.borrow().as_ref().map(|f| now.saturating_sub(f.sent_ms) >= READ_TIMEOUT_MS));
    match stuck {
        Some(true) => {
            finish_flight();
            trace(|| "reads given up (no answer)".to_string());
            false
        }
        Some(false) => true,
        None => false,
    }
}

/// On the reader thread: reads under every overlay of the batch, one screen read for all where the
/// area is reasonable (reading the screen back is the slow part, not its size).
unsafe fn read_batch(flush: bool, asks: &[ReadJob]) -> ReadDone {
    if flush {
        let _ = DwmFlush();
    }
    let readable = |a: &ReadJob| a.w > 0 && a.h > 0;
    // The strip of title bar beside the buttons (6 to 46 px out), read in the same capture.
    const GAP: i32 = 6;
    const STRIP: i32 = 40;
    let strip_x = |a: &ReadJob| if a.beside_left { a.x - GAP - STRIP } else { a.x + a.w + GAP };
    let (mut bx0, mut by0, mut bx1, mut by1) = (i32::MAX, i32::MAX, i32::MIN, i32::MIN);
    for a in asks.iter().filter(|a| readable(a)) {
        bx0 = bx0.min(a.x).min(strip_x(a));
        by0 = by0.min(a.y);
        bx1 = bx1.max(a.x + a.w).max(strip_x(a) + STRIP);
        by1 = by1.max(a.y + a.h);
    }
    let big = if bx1 > bx0 && by1 > by0 && ((bx1 - bx0) as i64) * ((by1 - by0) as i64) <= 4_000_000 {
        capture(bx0, by0, bx1 - bx0, by1 - by0).map(|b| (b, (bx1 - bx0) as usize))
    } else {
        None
    };
    let (mut leaks, mut clean) = (0u32, 0u32);
    let mut out = Vec::with_capacity(asks.len());
    for a in asks {
        if !readable(a) {
            out.push(Under { key: a.key, rows: None, through: a.visible, leaked: !a.off, off: a.off, sig: None });
            continue;
        }
        let cut = |x0: i32, w: i32| -> Option<Vec<u32>> {
            match &big {
                Some((b, bw)) => {
                    let (ox, oy) = ((x0 - bx0) as usize, (a.y - by0) as usize);
                    let mut v = Vec::with_capacity((w * a.h) as usize);
                    for y in 0..a.h as usize {
                        let start = (oy + y) * bw + ox;
                        v.extend_from_slice(&b[start..start + w as usize]);
                    }
                    Some(v)
                }
                None => capture(x0, a.y, w, a.h),
            }
        };
        let block = cut(a.x, a.w);
        let beside: Vec<Option<track::Beside>> = match cut(strip_x(a), STRIP) {
            Some(strip) => (0..a.h as usize).map(|y| track::beside_row(&strip[y * STRIP as usize..(y + 1) * STRIP as usize])).collect(),
            None => Vec::new(),
        };
        let mut rows = block.as_ref().and_then(|b| track::rows_from(b, a.w as usize, a.h as usize, &beside));
        // For the trace: the middle row as read under the buttons and beside them, once per change.
        if let Some(b) = &block {
            let y = (a.h / 2) as usize;
            let under = track::row_mode(&b[y * a.w as usize..(y + 1) * a.w as usize]);
            let side = beside.get(y).copied().flatten();
            let yl = (a.h - 1) as usize;
            let last_under = track::row_mode(&b[yl * a.w as usize..(yl + 1) * a.w as usize]);
            let last_side = beside.get(yl).copied().flatten();
            let line = format!(
                "under {} beside {} -> {}; last row under {} beside {} -> {}",
                under.map_or("-".into(), |(c, s)| format!("#{c:06X} {}%", (s * 100.0) as u32)),
                side.map_or("-".into(), |s| format!("#{:06X} {}%", s.colour, (s.share * 100.0) as u32)),
                rows.as_ref().map_or("-".into(), |r| format!("#{:06X}", r[y.min(r.len().saturating_sub(1))])),
                last_under.map_or("-".into(), |(c, s)| format!("#{c:06X} {}%", (s * 100.0) as u32)),
                last_side.map_or("-".into(), |s| format!("#{:06X} {}%", s.colour, (s.share * 100.0) as u32)),
                rows.as_ref().map_or("-".into(), |r| format!("#{:06X}", r[yl.min(r.len().saturating_sub(1))]))
            );
            static LAST: std::sync::Mutex<Option<HashMap<isize, (String, u32)>>> = std::sync::Mutex::new(None);
            let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
            let map = last.get_or_insert_with(HashMap::new);
            let same = map.get(&a.key).filter(|(l, _)| *l == line).map(|(_, n)| *n);
            if let Some(n) = same {
                map.insert(a.key, (line, n + 1));
            } else {
                let repeats = map.get(&a.key).map_or(0, |(_, n)| *n);
                let how = match &big {
                    Some((_, bw)) => format!("box {bw}x{} at {bx0},{by0}, {} reads", by1 - by0, asks.len()),
                    None => "alone".to_string(),
                };
                trace(|| format!("read key={} {} at {},{} ({how}; last line seen {} more times): {line}", a.key, if a.visible { "through" } else { "hidden" }, a.x, a.y, repeats));
                map.insert(a.key, (line, 0));
            }
        }
        if rows.is_none() {
            if let Some(b) = &block {
                if let Some((y, median, share)) = track::first_uneven_row(b, a.w as usize, a.h as usize) {
                    let runs = track::row_runs(&b[y * a.w as usize..(y + 1) * a.w as usize]);
                    trace(|| format!("uneven key={} row {y}/{}: #{median:06X} on {}% of it: {runs}", a.key, a.h, (share * 100.0) as u32));
                }
            }
        }
        let mut leaked = block.is_none();
        if a.visible {
            if let Some(b) = &block {
                let dots: Vec<(u32, u32)> = a
                    .dots
                    .iter()
                    .filter(|(x, y, _)| *x >= 0 && *y >= 0 && *x < a.w && *y < a.h)
                    .map(|&(x, y, painted)| (b[(y * a.w + x) as usize], painted))
                    .collect();
                if track::read_shows_own_dots(&dots) {
                    leaks += 1;
                    trace(|| format!("leak key={} (read showed Lens's dots)", a.key));
                    rows = None;
                    leaked = true;
                } else {
                    clean += 1;
                }
            }
        }
        let sig = if leaked { None } else { block.as_ref().map(|b| (0..a.h as usize).map(|y| track::row_mode(&b[y * a.w as usize..(y + 1) * a.w as usize]).map_or(0, |m| m.0)).collect()) };
        out.push(Under { key: a.key, rows, through: a.visible, leaked, off: false, sig });
    }
    ReadDone { unders: out, leaks, clean }
}

/// The colour Lens paints at each dot's centre, from the rendered overlay (overlay-local x, y,
/// 0x00RRGGBB; only fully opaque pixels).
fn painted_dots(w: i32, pad: i32, h: i32, rows: &[u32], order: u8, style: u8, side: u8) -> Vec<(i32, i32, u32)> {
    let corner_r = (CORNER_RADIUS_PX.load(Ordering::Relaxed) as f32) * paint::scale_for(w - pad);
    let px = paint::render_padded(w - pad, pad, h, rows, false, order, corner_r, style, side);
    (0..3)
        .filter_map(|slot| {
            let cx = paint::centre_of_slot(w - pad, slot, side).round() as i32 + if side == SIDE_LEFT { 0 } else { pad };
            let cy = h / 2;
            let i = ((cy * w + cx) * 4) as usize;
            if cx < 0 || cx >= w || i + 3 >= px.len() || px[i + 3] != 255 {
                return None;
            }
            Some((cx, cy, ((px[i + 2] as u32) << 16) | ((px[i + 1] as u32) << 8) | px[i] as u32))
        })
        .collect()
}

/// A sync, traced when it takes long enough to hold up the next move.
unsafe fn timed_sync(mode: Resample, why: &str) {
    let t0 = std::time::Instant::now();
    sync_all_windows(mode);
    let ms = t0.elapsed().as_millis();
    if ms >= 12 {
        let (e, r, a, n, k) = PHASES.with(|p| p.get());
        trace(|| format!("slow sync ({why}) {ms} ms: list {e}, read {r} ({k} of {n}), apply {a}"));
    }
}

/// Diagnostics for the real-app test (`tests/e2e/caption.mjs`): one line per decision, written
/// only when `LENS_CAPTION_TRACE` names a file.
fn trace(msg: impl FnOnce() -> String) {
    static FILE: std::sync::OnceLock<Option<std::sync::Mutex<std::fs::File>>> = std::sync::OnceLock::new();
    let f = FILE.get_or_init(|| {
        let path = std::env::var_os("LENS_CAPTION_TRACE")?;
        std::fs::OpenOptions::new().create(true).append(true).open(path).ok().map(std::sync::Mutex::new)
    });
    if let Some(m) = f {
        if let Ok(mut file) = m.lock() {
            use std::io::Write;
            // Windows' tick clock, so the test can line these up with its own samples.
            let _ = writeln!(file, "{} {}", unsafe { windows::Win32::System::SystemInformation::GetTickCount64() }, msg());
        }
    }
}

/// Median of the row colours (for the slot's summary colour and the fallback of the next read).
fn median_rgb(rows: &[u32]) -> u32 {
    if rows.is_empty() {
        return 0x0018_181B;
    }
    rows[rows.len() / 2]
}

/// Paints the overlay from `caption_paint::render`: every non-button pixel is the title bar's own
/// colour on that row, so it blends by construction (tested in caption_paint).
#[allow(clippy::too_many_arguments)]
/// `dst`: where to put it; `None` repaints in place (a hover never moves the overlay, so it can't
/// pull it back to a place its window has just left).
unsafe fn paint_layered_caption(hwnd: HWND, dst: Option<(i32, i32)>, w: i32, pad: i32, h: i32, rows: &[u32], hovered: bool, order: u8, style: u8, side: u8) {
    let corner_r = (CORNER_RADIUS_PX.load(Ordering::Relaxed) as f32) * paint::scale_for(w - pad);
    let src = paint::render_padded(w - pad, pad, h, rows, hovered, order, corner_r, style, side);
    blit_layered(hwnd, dst, w, h, &src);
}

/// Paints the patch that hides the native buttons while Lens's own sit on the left.
unsafe fn paint_layered_cover(hwnd: HWND, dst_x: i32, dst_y: i32, w: i32, pad: i32, h: i32, rows: &[u32]) {
    let corner_r = (CORNER_RADIUS_PX.load(Ordering::Relaxed) as f32) * paint::scale_for(w - pad);
    let src = paint::render_cover_padded(w - pad, pad, h, rows, corner_r);
    blit_layered(hwnd, Some((dst_x, dst_y)), w, h, &src);
}

unsafe fn blit_layered(hwnd: HWND, at: Option<(i32, i32)>, w: i32, h: i32, src: &[u8]) {
    let screen_dc = GetDC(None);
    let mem_dc = CreateCompatibleDC(screen_dc);
    let bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: w,
            biHeight: -h,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut bits_ptr: *mut core::ffi::c_void = std::ptr::null_mut();
    let Ok(hbmp) = CreateDIBSection(mem_dc, &bmi, DIB_RGB_COLORS, &mut bits_ptr, None, 0) else {
        let _ = DeleteDC(mem_dc);
        let _ = ReleaseDC(None, screen_dc);
        return;
    };
    if bits_ptr.is_null() {
        let _ = DeleteObject(hbmp);
        let _ = DeleteDC(mem_dc);
        let _ = ReleaseDC(None, screen_dc);
        return;
    }
    let old = SelectObject(mem_dc, hbmp);
    let dst = std::slice::from_raw_parts_mut(bits_ptr as *mut u8, (w * h * 4) as usize);
    if src.len() >= dst.len() {
        dst.copy_from_slice(&src[..dst.len()]);
    }

    let pt_dst = at.map(|(x, y)| POINT { x, y });
    let pt_src = POINT { x: 0, y: 0 };
    let sz = SIZE { cx: w, cy: h };
    let blend = BLENDFUNCTION {
        BlendOp: AC_SRC_OVER as u8,
        BlendFlags: 0,
        SourceConstantAlpha: 255,
        AlphaFormat: AC_SRC_ALPHA as u8,
    };
    let _ = UpdateLayeredWindow(hwnd, screen_dc, pt_dst.as_ref().map(|p| p as *const POINT), Some(&sz), mem_dc, Some(&pt_src), COLORREF(0), Some(&blend), ULW_ALPHA);

    SelectObject(mem_dc, old);
    let _ = DeleteObject(hbmp);
    let _ = DeleteDC(mem_dc);
    let _ = ReleaseDC(None, screen_dc);
}

fn rows_of(key: isize, h: i32, fallback: u32) -> Vec<u32> {
    ROWS.with(|r| r.borrow().get(&key).cloned()).unwrap_or_else(|| vec![fallback; h.max(1) as usize])
}

struct EnumTarget {
    hwnd: HWND,
    rect: RECT,
    cap_w: i32,
    cap_h: i32,
    is_topmost: bool,
    side: u8,
    /// Part of `cap_w` that is padding over extra-wide native buttons.
    pad: i32,
    /// Where the overlay's colour comes from (`caption_known::source`).
    source: Source,
    /// See `CaptionSlot::inset`.
    inset: i32,
    geo: Geo,
    /// The window's own buttons are being measured at this size (the reader thread asks the
    /// window); its overlay waits.
    measuring: bool,
}

unsafe extern "system" fn enum_targets_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    // A panic must not cross into Windows (docs/FAILSAFE.md §3).
    crate::failsafe::guard::ffi_guard("caption_engine.enum_targets_cb", BOOL(1), || enum_targets_cb_guarded(hwnd, lparam))
}

unsafe fn enum_targets_cb_guarded(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let targets = &mut *(lparam.0 as *mut Vec<EnumTarget>);
    if targets.len() >= MAX_POOL_SLOTS {
        return BOOL(0);
    }

    if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() || is_cloaked(hwnd) {
        return BOOL(1);
    }
    // An app that stopped answering keeps Windows' own buttons: Lens's buttons only post to the
    // app, which a hung app never reads, while Windows' own close offers to end it.
    if hung_or_ghost(hwnd) {
        return BOOL(1);
    }

    // Skip owned popups/dialogs/tooltips
    if let Ok(owner) = GetWindow(hwnd, GW_OWNER) {
        if !owner.0.is_null() {
            return BOOL(1);
        }
    }

    let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    if (ex & WS_EX_TOOLWINDOW.0) != 0 || (ex & WS_EX_NOACTIVATE.0) != 0 {
        return BOOL(1);
    }

    // Protected, excluded and "leave alone" apps are decided before Lens asks the window anything.
    let path_lower = get_process_path_lower(hwnd);
    if skip_reason(&path_lower, false).is_some() {
        return BOOL(1);
    }
    let proc_lower = path_lower.rsplit(['\\', '/']).next().unwrap_or("");

    let mut rect = RECT::default();
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_EXTENDED_FRAME_BOUNDS,
        &mut rect as *mut RECT as *mut _,
        std::mem::size_of::<RECT>() as u32,
    )
    .is_err()
    {
        if GetWindowRect(hwnd, &mut rect).is_err() {
            return BOOL(1);
        }
    }

    if (rect.right - rect.left) < 260 || (rect.bottom - rect.top) < 120 {
        return BOOL(1);
    }

    // Fullscreen games, videos and presentations get no overlay (AGENTS.md §3.4), whether or not
    // the window kept a caption style. A maximised app with its frame is not fullscreen.
    if full_screen(hwnd, &rect) {
        return BOOL(1);
    }

    let dpi = GetDpiForWindow(hwnd).max(96);
    let (win_w, win_h) = (rect.right - rect.left, rect.bottom - rect.top);
    let key = hwnd.0 as isize;

    // Who draws the title bar decides where the overlay's colour comes from. On a Windows-drawn
    // title bar Lens sets the colour itself and paints exactly that, or reads the screen where it
    // sets none (Windows 10, Windows' own frames); a title bar the app draws keeps Windows' own
    // buttons unless the person opted in to the guessing overlay.
    let (kind, source) = {
        let mut origin = POINT { x: 0, y: 0 };
        let mut cls = [0u16; 128];
        let n = GetClassNameW(hwnd, &mut cls).max(0) as usize;
        let class = String::from_utf16_lossy(&cls[..n]);
        let kind = if ClientToScreen(hwnd, &mut origin).as_bool() {
            known::title_bar_kind_for(&class, rect.top, origin.y, dpi)
        } else {
            known::TitleBar::Custom
        };
        let colour = if kind == known::TitleBar::Native {
            doing(DOING_COLOUR);
            let c = crate::win_dwm_engine::overlay_caption_rgb(hwnd);
            doing(DOING_SYNC);
            c
        } else {
            None
        };
        let gave_up = CHECKS.with(|c| matches!(c.borrow().get(&key), Some((chk, w, h, d)) if chk.gave_up && *w == win_w && *h == win_h && *d == dpi));
        (kind, known::source(kind, colour, CUSTOM_OPT_IN.load(Ordering::Relaxed), gave_up))
    };
    if source == Source::Leave {
        return BOOL(1);
    }
    // A guessed colour that kept failing at this size (the title bar isn't plain under the
    // buttons, or what is beside them isn't under them): the window keeps its own buttons.
    if source == Source::Sampled
        && SAMPLE_CHECKS.with(|c| matches!(c.borrow().get(&key), Some((chk, w, h, d)) if chk.gave_up && *w == win_w && *h == win_h && *d == dpi))
    {
        return BOOL(1);
    }
    let cached = PROBES.with(|p| p.borrow().get(&key).copied());
    // Probing asks the window dozens of questions; a window that is still changing (its overlay is
    // hidden until it is still) or being dragged is busy answering its own move, and the answers
    // would be stale anyway. Ask once it is still.
    let unsettled = SLOTS.with(|s| s.borrow().get(&key).is_some_and(|sl| now_ms() < sl.quiet_until_ms)) || DRAGGING.with(|d| d.borrow().contains(&key));
    // The window answers on the reader thread (a busy app can take tens of ms), never on this
    // one: until it has, the overlay keeps the last answer and waits.
    let mut measuring = false;
    let probed = match cached {
        Some((w, h, d, r)) if w == win_w && h == win_h && d == dpi => r,
        Some((_, _, _, r)) if unsettled => r,
        None if unsettled => None,
        other => {
            let retry = PROBE_RETRY.with(|p| p.borrow().get(&key).copied());
            // A title bar Windows draws doesn't need the answer to be covered: while a busy app
            // keeps Lens waiting, the standard size does.
            measuring = kind == known::TitleBar::Custom || retry.is_none();
            let asked = PROBING.with(|p| p.borrow().get(&key) == Some(&(win_w, win_h, dpi)));
            let due = retry.is_none_or(|(_, at)| now_ms() >= at);
            if !asked && due && send_job(Job::Probe { key, right: rect.right, top: rect.top, w: win_w, h: win_h, dpi }) {
                PROBING.with(|p| p.borrow_mut().insert(key, (win_w, win_h, dpi)));
            }
            if measuring { other.and_then(|(_, _, _, r)| r) } else { None }
        }
    };
    // Caption height: Chromium browsers draw their own 38 px tab strip; otherwise DWM's own
    // caption-button bounds when they look like real buttons (this follows maximised windows,
    // whose caption is shorter); otherwise the standard 31 px. Per-row colour sampling keeps the
    // overlay blending even where this height is off by a few pixels.
    let base_h = if proc_lower == "chrome.exe" || proc_lower == "msedge.exe" || proc_lower == "brave.exe" {
        38
    } else {
        let mut b = RECT::default();
        let ok = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CAPTION_BUTTON_BOUNDS,
            &mut b as *mut RECT as *mut _,
            std::mem::size_of::<RECT>() as u32,
        )
        .is_ok();
        if ok {
            paint::base_h_from_button_bounds(b.right - b.left, b.bottom - b.top, dpi).unwrap_or(BASE_H)
        } else {
            BASE_H
        }
    };
    let (base_w, mut cap_h) = paint::overlay_size(dpi, base_h);
    // The window's own answer wins: cover the native buttons' full height, in physical pixels,
    // so no strip of them is left under the dots (tall tab captions, maximised windows), and
    // their full width: buttons wider than the standard three get plain title bar added on the
    // outer side, so no sliver of a native button shows beside the dots. The dots keep the
    // window's scale either way.
    if let Some((_, ph)) = probed {
        cap_h = ph;
    }
    // An app that draws its own title bar gets Lens's buttons only where it tells Windows where
    // its own buttons are (`WM_NCHITTEST` answers min/max/close there, as Chrome, Edge, Firefox
    // and Electron's built-in buttons do). Steam and other apps that draw and handle their buttons
    // as ordinary client area give Lens nothing to line up with: an overlay of the standard size
    // covered Steam's own buttons and the edge of its account menu, so they keep their own.
    if kind == known::TitleBar::Custom && !measuring && probed.is_none() {
        return BOOL(1);
    }
    // A window that isn't maximised: stay 1 px inside the top and outer edge, so the window's own
    // border (drawn there by Windows) shows instead of a line of caption colour.
    let zoomed = IsZoomed(hwnd).as_bool();
    let inset = track::inset_for(zoomed);
    cap_h = (cap_h - inset).max(1);
    // On a title bar the app draws, never wider than its own buttons (it would cover what sits
    // beside them); buttons too narrow for Lens's three leave the window its own.
    let Some((cap_w, pad)) = paint::fit_width(base_w, probed.map(|(pw, _)| pw), kind == known::TitleBar::Custom) else {
        return BOOL(1);
    };
    let is_topmost = (ex & WS_EX_TOPMOST.0) != 0;

    // Buttons on the left only where the title bar's left end is plain caption (asked once per
    // window size); tabs, toolbars and menus there keep the buttons on the right.
    let side = if SIDE.load(Ordering::Relaxed) == SIDE_LEFT {
        let cached = LEFT_FREE.with(|p| p.borrow().get(&key).copied());
        let free = match cached {
            Some((w, h, d, f)) if w == win_w && h == win_h && d == dpi => f,
            _ => {
                let f = paint::left_side_is_free(|x, y| nc_hit(hwnd, x, y), rect.left, rect.top, cap_w, cap_h);
                LEFT_FREE.with(|p| p.borrow_mut().insert(key, (win_w, win_h, dpi, f)));
                f
            }
        };
        if free {
            SIDE_LEFT
        } else {
            SIDE_RIGHT
        }
    } else {
        SIDE_RIGHT
    };

    targets.push(EnumTarget {
        hwnd,
        rect,
        cap_w,
        cap_h,
        is_topmost,
        side,
        pad,
        source,
        inset,
        geo: Geo { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, dpi, zoomed },
        measuring,
    });
    BOOL(1)
}

/// Names the overlay's window on the overlay itself (`LensCaptionTarget`), so the real-app test
/// can tell which window an overlay belongs to even while it is moving.
unsafe fn tag_overlay(ov: HWND, key: isize) {
    let name: Vec<u16> = "LensCaptionTarget\0".encode_utf16().collect();
    let _ = windows::Win32::UI::WindowsAndMessaging::SetPropW(ov, PCWSTR(name.as_ptr()), windows::Win32::Foundation::HANDLE(key as *mut _));
}

unsafe fn create_overlay_window(is_topmost: bool, w: i32, h: i32) -> Option<HWND> {
    let hinst = GetModuleHandleW(None).unwrap_or_default();
    let ex_style = WS_EX_LAYERED
        | WS_EX_TOOLWINDOW
        | WS_EX_NOACTIVATE
        | if is_topmost {
            WS_EX_TOPMOST
        } else {
            windows::Win32::UI::WindowsAndMessaging::WINDOW_EX_STYLE(0)
        };

    CLASS_NAME_W.with(|cn| {
        let name = cn.borrow();
        if name.is_empty() {
            return None;
        }
        CreateWindowExW(
            ex_style,
            PCWSTR(name.as_ptr()),
            PCWSTR::null(),
            WS_POPUP,
            0,
            0,
            w,
            h,
            None,
            None,
            hinst,
            None,
        )
        .ok()
    })
    .inspect(|h| {
        if let Ok(mut s) = live_overlays().lock() {
            s.insert(h.0 as isize);
        }
    })
}

/// Makes the patch over the native buttons for a window whose Lens buttons sit on the left.
unsafe fn create_cover_window(is_topmost: bool, w: i32, h: i32) -> HWND {
    match create_overlay_window(is_topmost, w, h) {
        Some(cover) => {
            COVERS.with(|c| {
                c.borrow_mut().insert(cover.0 as isize);
            });
            cover
        }
        None => HWND(std::ptr::null_mut()),
    }
}

unsafe fn destroy_cover(cover: HWND) {
    if cover.0.is_null() {
        return;
    }
    COVERS.with(|c| {
        c.borrow_mut().remove(&(cover.0 as isize));
    });
    let _ = DestroyWindow(cover);
}

/// On an overlay that is only guarding (`guard_slot`), so the real-app test can tell it from
/// buttons people can see.
const GUARD_PROP: PCWSTR = windows::core::w!("LensCaptionGuard");

unsafe fn set_guard_prop(slot: &CaptionSlot, on: bool) {
    use windows::Win32::UI::WindowsAndMessaging::{RemovePropW, SetPropW};
    if on {
        let _ = SetPropW(slot.overlay, GUARD_PROP, windows::Win32::Foundation::HANDLE(1 as *mut _));
    } else {
        let _ = RemovePropW(slot.overlay, GUARD_PROP);
    }
}

/// The buttons step aside over a window that hasn't moved (its title bar is being repainted, or
/// fades after a focus change). Hiding them outright put the app's own buttons under the pointer
/// for that moment, and its Close reaches under Lens's green: a click on green closed VS Code. So
/// they turn unseen instead and go on catching clicks (`caption_track::guard_pixels`), for at most
/// `caption_track::GUARD_MS` and only while the window stays put (`verify_slot`).
unsafe fn guard_slot(key: isize, slot: &mut CaptionSlot, now: u64) {
    let mut rows = rows_of(key, slot.h, slot.bg_rgb);
    rows.resize(slot.h.max(1) as usize, slot.bg_rgb);
    let clear = track::guard_pixels(slot.w.max(1) as usize, &rows);
    set_guard_prop(slot, true);
    blit_layered(slot.overlay, None, slot.w, slot.h, &clear);
    if !slot.cover.0.is_null() {
        blit_layered(slot.cover, None, slot.w, slot.h, &clear);
    }
    slot.guard_ms = now.max(1);
    slot.shown = false;
    slot.hidden_ms = now;
    trace(|| format!("guard key={key}"));
}

/// Ends a guard: the overlay really leaves the screen.
unsafe fn end_guard(key: isize, slot: &mut CaptionSlot, why: &str) {
    if slot.guard_ms != 0 {
        hide_slot(slot);
        slot.guard_ms = 0;
        trace(|| format!("guard over key={key} ({why})"));
    }
}

unsafe fn hide_slot(slot: &CaptionSlot) {
    if slot.guard_ms != 0 {
        set_guard_prop(slot, false);
    }
    let _ = ShowWindow(slot.overlay, SW_HIDE);
    if !slot.cover.0.is_null() {
        let _ = ShowWindow(slot.cover, SW_HIDE);
    }
}

/// Paints every overlay and cover that is on screen again, where it is (`step_aside_all` made them
/// see-through).
unsafe fn repaint_all_slots() {
    let slots: Vec<(isize, CaptionSlot)> = SLOTS.with(|s| s.borrow().iter().filter(|(_, sl)| sl.shown).map(|(k, sl)| (*k, *sl)).collect());
    for (key, sl) in slots {
        let rows = rows_of(key, sl.h, sl.bg_rgb);
        paint_layered_caption(sl.overlay, None, sl.w, sl.pad, sl.h, &rows, sl.hovered, sl.order, sl.style, sl.side);
        if !sl.cover.0.is_null() {
            let mut r = RECT::default();
            if GetWindowRect(sl.cover, &mut r).is_ok() {
                paint_layered_cover(sl.cover, r.left, r.top, sl.w, sl.pad, sl.h, &rows);
            }
        }
    }
}

unsafe fn clear_all_slots() {
    SLOTS.with(|slots_cell| {
        OVERLAY_TO_TARGET.with(|map_cell| {
            let mut slots = slots_cell.borrow_mut();
            let mut map = map_cell.borrow_mut();
            for (_, slot) in slots.drain() {
                let _ = DestroyWindow(slot.overlay);
                destroy_cover(slot.cover);
            }
            map.clear();
            ROWS.with(|r| r.borrow_mut().clear());
            PROBES.with(|p| p.borrow_mut().clear());
            LEFT_FREE.with(|p| p.borrow_mut().clear());
            AGREE.with(|p| p.borrow_mut().clear());
            CHECKS.with(|p| p.borrow_mut().clear());
            READY.with(|p| p.borrow_mut().clear());
            PROBING.with(|p| p.borrow_mut().clear());
            PROBE_RETRY.with(|p| p.borrow_mut().clear());
            finish_flight();
        });
    });
}

/// Whether `hwnd` (frame `rect`) is full screen on its monitor (`caption_rules::is_fullscreen`):
/// it covers the monitor and isn't a framed maximised window, or Windows itself says a
/// full-screen app (Direct3D, presentation) is in front and this window covers its monitor.
unsafe fn full_screen(hwnd: HWND, rect: &RECT) -> bool {
    let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
    let mut mi = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
        return false;
    }
    let m = mi.rcMonitor;
    let (win, mon) = ((rect.left, rect.top, rect.right, rect.bottom), (m.left, m.top, m.right, m.bottom));
    if !caption_rules::covers_monitor(win, mon) {
        return false;
    }
    let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
    if caption_rules::is_fullscreen(win, mon, IsZoomed(hwnd).as_bool(), caption_rules::has_frame(style)) {
        return true;
    }
    GetForegroundWindow() == hwnd
        && windows::Win32::UI::Shell::SHQueryUserNotificationState().is_ok_and(|q| caption_rules::windows_says_fullscreen(q.0))
}

/// Reads where the window is and how Windows shows it; `Gone` when it isn't on screen.
/// The app behind `hwnd` has stopped answering (Windows' own test, no message sent), or `hwnd` is
/// the stand-in Windows draws for such an app (class "Ghost").
unsafe fn hung_or_ghost(hwnd: HWND) -> bool {
    if windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow(hwnd).as_bool() {
        return true;
    }
    let mut cls = [0u16; 8];
    let n = GetClassNameW(hwnd, &mut cls).max(0) as usize;
    known::is_ghost_class(&String::from_utf16_lossy(&cls[..n]))
}

unsafe fn look(hwnd: HWND) -> track::Seen {
    if !IsWindow(hwnd).as_bool() || !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() || is_cloaked(hwnd) || hung_or_ghost(hwnd) {
        return track::Seen::Gone;
    }
    let mut rect = RECT::default();
    if DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut rect as *mut RECT as *mut _, std::mem::size_of::<RECT>() as u32).is_err()
        && GetWindowRect(hwnd, &mut rect).is_err()
    {
        return track::Seen::Gone;
    }
    // Gone full screen (a video's full-screen button, a game): the buttons go at once, on the
    // same event, never waiting for the next sync.
    if full_screen(hwnd, &rect) {
        return track::Seen::Gone;
    }
    track::Seen::At(Geo {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        dpi: GetDpiForWindow(hwnd).max(96),
        zoomed: IsZoomed(hwnd).as_bool(),
    })
}

/// Reads these windows' title bars on the next sync and keeps re-reading them while they settle
/// (focus, unfocus and a drop change a title bar; other windows' don't).
unsafe fn force_read(keys: &[isize], settle_ms: u64) {
    let now = now_ms();
    for &k in keys {
        if k == 0 {
            continue;
        }
        FORCE.with(|f| f.borrow_mut().insert(k));
        SLOTS.with(|s| {
            if let Some(sl) = s.borrow_mut().get_mut(&k) {
                sl.settle_until_ms = sl.settle_until_ms.max(now + settle_ms);
                sl.misses = 0;
                sl.next_read_ms = 0;
            }
        });
    }
}

/// The frame-rate check (`caption_track::FAST_TICK_MS`) runs while anything changed recently.
const FAST_TIMER_ID: usize = 3;
/// One look at every overlay after a burst of stacking changes.
const REORDER_TIMER_ID: usize = 1;
/// Stacking changes come in bursts: the first is followed at once, the rest together this much
/// later.
const REORDER_GAP_MS: u64 = 50;
/// One sync after a window without Lens's buttons moved, however long it keeps moving.
const UNTRACKED_TIMER_ID: usize = 5;
/// One sync when the next timed read is due (a settle, follow or backoff read), else a safety
/// resync. Syncs otherwise run on window events.
const DUE_TIMER_ID: usize = 4;
/// Never sooner than this after a sync (the old fixed period), never later than the safety resync.
const DUE_MIN_MS: u64 = 220;
fn safety_sync_ms(now: u64) -> u64 {
    track::safety_sync_ms(now.saturating_sub(LAST_CHANGE.with(|c| c.get())))
}

/// When the next read some slot waits for becomes possible (mirrors the read conditions in
/// `sync_all_windows`). Blocked slots wait for an event (the window above moves or closes).
fn next_due(now: u64) -> u64 {
    let mut due = now + safety_sync_ms(now);
    PROBE_RETRY.with(|p| {
        for (_, at) in p.borrow().values() {
            due = due.min(*at);
        }
    });
    SLOTS.with(|s| {
        for sl in s.borrow().values() {
            if sl.blocked {
                continue;
            }
            let after_move = if sl.moved_ms == 0 { 0 } else { sl.moved_ms + track::READ_STILL_MS };
            let base = sl.quiet_until_ms.max(after_move);
            if !sl.shown {
                due = due.min(base.max(sl.next_read_ms).max(sl.hidden_ms + HIDDEN_SETTLE_MS));
            }
            if sl.settle_until_ms > now {
                let t = base.max(sl.last_read_ms + READ_GAP_MS);
                if t < sl.settle_until_ms {
                    due = due.min(t);
                }
            }
            if sl.sampled && sl.shown {
                due = due.min(base.max(track::follow_due_ms(sl.last_read_ms, now.saturating_sub(sl.follow_from_ms))));
            }
        }
    });
    due
}

/// Sets the follow-up sync after a sync: when the next timed read is due, at least `DUE_MIN_MS`
/// and at most `safety_sync_ms` away.
unsafe fn schedule_due(now: u64) {
    let at = next_due(now).clamp(now + DUE_MIN_MS, now + safety_sync_ms(now));
    let old = DUE_AT.with(|d| d.get());
    if old != 0 && old.abs_diff(at) < 16 {
        return;
    }
    let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
    if !mgr.0.is_null() && SetTimer(mgr, DUE_TIMER_ID, (at - now) as u32, None) != 0 {
        DUE_AT.with(|d| d.set(at));
    } else {
        DUE_AT.with(|d| d.set(0));
    }
}

/// Something moved, hid or restacked: check every window each frame for a little while.
unsafe fn mark_change() {
    LAST_CHANGE.with(|c| c.set(now_ms()));
    if FAST_ON.with(|f| f.replace(true)) {
        return;
    }
    let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
    if mgr.0.is_null() || SetTimer(mgr, FAST_TIMER_ID, track::FAST_TICK_MS, None) == 0 {
        FAST_ON.with(|f| f.set(false));
    }
}

/// Hides the overlay now and keeps it away until the window has been still for
/// `caption_track::STILL_MS` (a follow-up sync then measures it afresh).
unsafe fn hide_until_still(key: isize, slot: &mut CaptionSlot, now: u64) {
    end_guard(key, slot, "changing");
    if slot.shown {
        hide_slot(slot);
        slot.hidden_ms = now;
        trace(|| format!("hide key={key} (changing)"));
    }
    slot.shown = false;
    slot.quiet_until_ms = now + track::STILL_MS;
    slot.moved_ms = now;
    slot.misses = 0;
    slot.next_read_ms = 0;
    // A read from before the change says nothing about the title bar after it.
    AGREE.with(|a| a.borrow_mut().remove(&key));
    UNDER_SIG.with(|u| u.borrow_mut().remove(&key));
    let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
    if !mgr.0.is_null() {
        // A follow-up sync once the window has been still (a maximise has no move-size end).
        let _ = SetTimer(mgr, 2, track::STILL_MS as u32 + 20, None);
    }
}

unsafe fn above(h: HWND) -> HWND {
    GetWindow(h, GW_HWNDPREV).unwrap_or(HWND(std::ptr::null_mut()))
}

/// Whether the overlay (and its cover) sit directly above their window in the stack.
unsafe fn z_ok(target: HWND, slot: &CaptionSlot) -> bool {
    let above_cover = if slot.cover.0.is_null() { 0 } else { above(slot.cover).0 as isize };
    track::stacked_right(above(target).0 as isize, slot.overlay.0 as isize, slot.cover.0 as isize, above_cover)
}

/// Where to insert the overlay so it ends up directly above `target`: below the window right above
/// it (skipping its own overlay and cover), or at the top of the window's band.
unsafe fn insert_after(target: HWND, slot: &CaptionSlot, target_topmost: bool) -> HWND {
    let mut p = above(target);
    for _ in 0..4 {
        if p.0.is_null() || (p != slot.overlay && p != slot.cover) {
            break;
        }
        p = above(p);
    }
    if p.0.is_null() {
        return if target_topmost { HWND_TOPMOST } else { HWND_TOP };
    }
    let p_topmost = (GetWindowLongW(p, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0) != 0;
    if !target_topmost && p_topmost {
        HWND_TOP
    } else {
        p
    }
}

/// Puts the overlay (and cover) at `x`, `y`, sized, directly above `target`; `show` also shows them.
unsafe fn place(slot: &CaptionSlot, target: HWND, x: i32, y: i32, right_x: i32, show: bool, restack: bool) {
    let show_flag = if show { SWP_SHOWWINDOW } else { windows::Win32::UI::WindowsAndMessaging::SET_WINDOW_POS_FLAGS(0) };
    if restack {
        let after = insert_after(target, slot, slot.is_topmost);
        if !slot.cover.0.is_null() {
            // First the cover, then the overlay at the same place in the stack: the overlay ends up
            // directly above the cover, and both directly above their window.
            let _ = SetWindowPos(slot.cover, after, right_x, y, slot.w, slot.h, SWP_NOACTIVATE | SWP_NOSENDCHANGING | show_flag);
        }
        let _ = SetWindowPos(slot.overlay, after, x, y, slot.w, slot.h, SWP_NOACTIVATE | SWP_NOSENDCHANGING | show_flag);
    } else {
        if !slot.cover.0.is_null() {
            let _ = SetWindowPos(slot.cover, HWND::default(), right_x, y, slot.w, slot.h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSENDCHANGING | show_flag);
        }
        let _ = SetWindowPos(slot.overlay, HWND::default(), x, y, slot.w, slot.h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOSENDCHANGING | show_flag);
    }
}

/// One look at one window (`caption_track::verdict`): the overlay follows a move at once, hides on
/// anything else, and is put back directly above its window if the stack changed. Cheap (no screen
/// read), so it runs on every event and every frame while anything moves. Returns whether
/// anything changed.
unsafe fn verify_slot(key: isize, now: u64) -> bool {
    let Some(mut slot) = SLOTS.with(|s| s.borrow().get(&key).copied()) else {
        return false;
    };
    if slot.x == i32::MIN {
        return false;
    }
    let hwnd = HWND(key as *mut _);
    let seen = look(hwnd);
    let dragging = DRAGGING.with(|d| d.borrow().contains(&key));
    let mut changed = false;
    let verdict = track::verdict(&slot.placed, &seen, dragging);
    if slot.guard_ms != 0 && !track::guard_holds(slot.guard_ms, now, verdict) {
        end_guard(key, &mut slot, if verdict == Verdict::Keep { "time" } else { "window changed" });
    }
    match verdict {
        Verdict::Keep => {}
        Verdict::Hide => {
            if slot.shown {
                hide_slot(&slot);
                slot.shown = false;
                slot.hidden_ms = now;
                changed = true;
                trace(|| format!("hide key={key} (gone)"));
            }
            request_sync();
        }
        Verdict::HideUntilStill => {
            changed = slot.shown || now >= slot.quiet_until_ms;
            hide_until_still(key, &mut slot, now);
            if let track::Seen::At(g) = seen {
                slot.placed = g;
            }
        }
        Verdict::Move => {
            if let track::Seen::At(g) = seen {
                let (x, y) = track::overlay_origin(&g, slot.w, slot.side == SIDE_LEFT, slot.inset);
                let right_x = track::overlay_origin(&g, slot.w, false, slot.inset).0;
                slot.x = x;
                slot.y = y;
                slot.placed = g;
                slot.moved_ms = now;
                place(&slot, hwnd, x, y, right_x, false, false);
                // Moved again while the overlay was being moved: it moves faster than the overlay
                // can follow, so step aside until it is still rather than trail it.
                let after = look(hwnd);
                if track::moved_while_placing(&g, &after) {
                    hide_until_still(key, &mut slot, now);
                    if let track::Seen::At(g2) = after {
                        slot.placed = g2;
                    }
                }
                changed = true;
            }
        }
    }
    if slot.shown || slot.guard_ms != 0 {
        // Directly above its window, exactly where and as big as it should be.
        let right_x = track::overlay_origin(&slot.placed, slot.w, false, slot.inset).0;
        let mut r = RECT::default();
        let rect_ok = GetWindowRect(slot.overlay, &mut r).is_ok() && r.left == slot.x && r.top == slot.y && r.right - r.left == slot.w && r.bottom - r.top == slot.h;
        let stack_ok = z_ok(hwnd, &slot);
        if !rect_ok || !stack_ok || !IsWindowVisible(slot.overlay).as_bool() {
            place(&slot, hwnd, slot.x, slot.y, right_x, true, !stack_ok);
            changed = true;
        }
    }
    SLOTS.with(|s| {
        if let Some(sl) = s.borrow_mut().get_mut(&key) {
            *sl = slot;
        }
    });
    changed
}

/// [`verify_slot`] for every overlay.
unsafe fn verify_all(now: u64) -> bool {
    let keys: Vec<isize> = SLOTS.with(|s| s.borrow().keys().copied().collect());
    let mut changed = false;
    for k in keys {
        changed |= verify_slot(k, now);
    }
    changed
}

/// Whether some overlay is waiting to show or still settling (the frame-rate tick then also
/// re-reads colours every few frames).
fn any_pending(now: u64) -> bool {
    SLOTS.with(|s| {
        s.borrow().values().any(|sl| {
            let waiting = !sl.shown && !sl.blocked && now >= sl.quiet_until_ms && now >= sl.next_read_ms;
            let settling = now < sl.settle_until_ms && now >= sl.last_read_ms + READ_GAP_MS;
            let following = sl.sampled && sl.shown && now >= track::follow_due_ms(sl.last_read_ms, now.saturating_sub(sl.follow_from_ms));
            waiting || settling || following
        })
    })
}

/// Whether shown buttons on an app-drawn title bar are still being followed closely (the window
/// appeared or changed focus a few seconds ago): the frame-rate tick keeps running for them, or
/// the close follow reads would wait for the next periodic sync.
fn following_closely(now: u64) -> bool {
    SLOTS.with(|s| s.borrow().values().any(|sl| sl.sampled && sl.shown && track::follow_gap_ms(now.saturating_sub(sl.follow_from_ms)) < 1_000))
}

/// When a sync re-reads title-bar colours.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Resample {
    /// Every window now, and keep re-reading for `settle_ms` (activation, move/size end, a
    /// setting or theme change).
    All { settle_ms: u64 },
    /// Only windows still settling or waiting to show, plus now and then one settled window in
    /// turn (the periodic tick).
    Settling,
}

/// One target's part of a sync, between deciding what to read and applying the result.
struct Plan {
    ti: usize,
    key: isize,
    slot: CaptionSlot,
    x: i32,
    y: i32,
    right_x: i32,
    size_changed: bool,
}

/// Synchronizes the pool of overlays with every visible top-level window: creates and destroys
/// overlays, reads title-bar colours (all reads of one sync in one batch), decides which overlays
/// show, and places each directly above its own window, so it never shows through a window
/// stacked in front of it.
unsafe fn sync_all_windows(mode: Resample) {
    if !ENGINE_ENABLED.load(Ordering::Relaxed) {
        clear_all_slots();
        // Off: no timed syncs and no window events (a settings change posts WM_APP_SYNC).
        unhook_events();
        let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
        if !mgr.0.is_null() && DUE_AT.with(|d| d.replace(0)) != 0 {
            let _ = KillTimer(mgr, DUE_TIMER_ID);
        }
        return;
    }
    hook_events();

    let t_start = std::time::Instant::now();
    let mut targets: Vec<EnumTarget> = Vec::with_capacity(MAX_POOL_SLOTS);
    let _ = EnumWindows(Some(enum_targets_cb), LPARAM(&mut targets as *mut _ as isize));
    let enum_ms = t_start.elapsed().as_millis() as u32;

    let order: u8 = ORDER.load(Ordering::Relaxed);
    let style: u8 = STYLE.load(Ordering::Relaxed);
    let cur_corner_r = CORNER_RADIUS_PX.load(Ordering::Relaxed);
    let active_keys: HashSet<isize> = targets.iter().map(|t| t.hwnd.0 as isize).collect();
    let now = now_ms();
    if mode == (Resample::All { settle_ms: SETTLE_AFTER_CONFIG_MS }) {
        // A setting or theme changed: windows Lens gave up on get another look.
        CHECKS.with(|c| c.borrow_mut().retain(|_, (chk, _, _, _)| !chk.gave_up));
        SAMPLE_CHECKS.with(|c| c.borrow_mut().retain(|_, (chk, _, _, _)| !chk.gave_up));
    }

    // 1. Destroy overlays for windows that closed, minimized, or became hidden/cloaked
    SLOTS.with(|slots_cell| {
        OVERLAY_TO_TARGET.with(|map_cell| {
            let mut slots = slots_cell.borrow_mut();
            let mut map = map_cell.borrow_mut();
            let stale: Vec<isize> = slots.keys().copied().filter(|k| !active_keys.contains(k)).collect();
            for key in stale {
                if let Some(slot) = slots.remove(&key) {
                    map.remove(&(slot.overlay.0 as isize));
                    let _ = DestroyWindow(slot.overlay);
                    destroy_cover(slot.cover);
                }
                ROWS.with(|r| r.borrow_mut().remove(&key));
                LEFT_FREE.with(|p| p.borrow_mut().remove(&key));
                AGREE.with(|p| p.borrow_mut().remove(&key));
                WHY.with(|p| p.borrow_mut().remove(&key));
            }
            // A window Lens gave up on stays given up (no overlay, no re-checking) until it
            // closes, changes size or a setting/theme changes; every other check goes.
            CHECKS.with(|c| {
                c.borrow_mut().retain(|k, (chk, _, _, _)| active_keys.contains(k) || (chk.gave_up && IsWindow(HWND(*k as *mut _)).as_bool()));
            });
            SAMPLE_CHECKS.with(|c| {
                c.borrow_mut().retain(|k, (chk, _, _, _)| active_keys.contains(k) || (chk.gave_up && IsWindow(HWND(*k as *mut _)).as_bool()));
            });
            // A window found to report no buttons of its own (Steam) is left out of the targets, so
            // its answer must outlive its slot: without it Lens would ask the window again on every
            // other sync. Kept while the window lives; the answer is tied to its size, so a resize
            // asks again.
            PROBE_RETRY.with(|p| p.borrow_mut().retain(|k, _| active_keys.contains(k)));
            PROBES.with(|p| p.borrow_mut().retain(|k, (_, _, _, r)| active_keys.contains(k) || (r.is_none() && IsWindow(HWND(*k as *mut _)).as_bool())));
        });
    });
    DRAGGING.with(|d| d.borrow_mut().retain(|k| IsWindow(HWND(*k as *mut _)).as_bool()));

    // Now and then one settled window is re-read (about once a second, less often once nothing has
    // changed for a while), so a caption that changes later (a theme switch, an app repainting) is
    // caught.
    let rr_key = if mode == Resample::Settling && !targets.is_empty() && now >= LAST_RR.with(|c| c.get()) + track::settled_read_ms(now.saturating_sub(LAST_CHANGE.with(|c| c.get()))) {
        LAST_RR.with(|c| c.set(now));
        let n = RR.with(|c| {
            let v = c.get().wrapping_add(1);
            c.set(v);
            v
        });
        Some(targets[n % targets.len()].hwnd.0 as isize)
    } else {
        None
    };

    // 2. Every target's slot, bottom to top, and what to read.
    let mut plans: Vec<Plan> = Vec::with_capacity(targets.len());
    let mut asks: Vec<UnderAsk> = Vec::new();
    let in_flight = reads_in_flight(now);
    for (ti, target) in targets.iter().enumerate().rev() {
        let key = target.hwnd.0 as isize;
        // Flush with the window's top-right corner (1 px in on a normal window, so its border
        // shows): the native Close button reaches the very edge, and a gap let the pointer reach
        // it there. On the left, flush with the top-left corner, and a patch (`cover`) sits where
        // the overlay would have been.
        let (x, y) = track::overlay_origin(&target.geo, target.cap_w, target.side == SIDE_LEFT, target.inset);
        let right_x = track::overlay_origin(&target.geo, target.cap_w, false, target.inset).0;

        let existing = SLOTS.with(|s| s.borrow().get(&key).copied());

        let fresh_slot = |ov: HWND, bg_rgb: u32, cover: HWND| CaptionSlot {
            overlay: ov,
            x: i32::MIN,
            y: i32::MIN,
            w: target.cap_w,
            h: target.cap_h,
            bg_rgb,
            hovered: false,
            is_topmost: target.is_topmost,
            order,
            corner_r: cur_corner_r,
            created_ms: now,
            settle_until_ms: now + SETTLE_AFTER_EVENT_MS,
            shown: false,
            tw: target.rect.right - target.rect.left,
            th: target.rect.bottom - target.rect.top,
            quiet_until_ms: 0,
            style,
            side: target.side,
            cover,
            pad: target.pad,
            hidden_ms: now.saturating_sub(HIDDEN_SETTLE_MS),
            inset: target.inset,
            placed: target.geo,
            last_read_ms: 0,
            next_read_ms: 0,
            misses: 0,
            blocked: false,
            moved_ms: 0,
            sampled: false,
            was_fg: GetForegroundWindow() == target.hwnd,
            fade_until_ms: 0,
            follow_from_ms: now,
            guard_ms: 0,
        };
        let new_cover = || {
            if target.side == SIDE_LEFT {
                create_cover_window(target.is_topmost, target.cap_w, target.cap_h)
            } else {
                HWND(std::ptr::null_mut())
            }
        };

        // If topmost band changed on target, recreate overlay in the matching Z-band
        let mut slot = match existing {
            Some(s) if s.is_topmost == target.is_topmost && s.side == target.side && IsWindow(s.overlay).as_bool() => s,
            Some(old) => {
                SLOTS.with(|s| {
                    s.borrow_mut().remove(&key);
                });
                OVERLAY_TO_TARGET.with(|m| {
                    m.borrow_mut().remove(&(old.overlay.0 as isize));
                });
                let _ = DestroyWindow(old.overlay);
                destroy_cover(old.cover);
                // The other end of the title bar may be another colour: start the rows afresh.
                ROWS.with(|r| r.borrow_mut().remove(&key));
                AGREE.with(|r| r.borrow_mut().remove(&key));
                let Some(ov) = create_overlay_window(target.is_topmost, target.cap_w, target.cap_h) else {
                    continue;
                };
                let fresh = fresh_slot(ov, old.bg_rgb, new_cover());
                SLOTS.with(|s| {
                    s.borrow_mut().insert(key, fresh);
                });
                OVERLAY_TO_TARGET.with(|m| {
                    m.borrow_mut().insert(ov.0 as isize, key);
                });
                tag_overlay(ov, key);
                fresh
            }
            None => {
                // Actively apply live window opacity to any newly opened top-level window
                // Queued for the styling thread: styling calls into the app (SetWindowLongW sends
                // it a message), and a busy app must not hold the buttons of every other window.
                crate::win_events::style_soon(target.hwnd);
                let Some(ov) = create_overlay_window(target.is_topmost, target.cap_w, target.cap_h) else {
                    continue;
                };
                let fresh = fresh_slot(ov, 0x0018_181B, new_cover());
                SLOTS.with(|s| {
                    s.borrow_mut().insert(key, fresh);
                });
                OVERLAY_TO_TARGET.with(|m| {
                    m.borrow_mut().insert(ov.0 as isize, key);
                });
                tag_overlay(ov, key);
                fresh
            }
        };

        if let Resample::All { settle_ms } = mode {
            slot.settle_until_ms = slot.settle_until_ms.max(now + settle_ms);
        }
        let is_new_slot = slot.x == i32::MIN;
        let dragging = DRAGGING.with(|d| d.borrow().contains(&key));
        // The window changed shape since the overlay was placed (an event not handled yet), or is
        // being dragged: hide until it is still.
        if !is_new_slot && ((dragging && (slot.shown || slot.guard_ms != 0)) || (!dragging && !slot.placed.same_shape(&target.geo))) {
            hide_until_still(key, &mut slot, now);
        }
        let size_changed = is_new_slot || slot.w != target.cap_w || slot.h != target.cap_h || slot.pad != target.pad;
        let quiet = now < slot.quiet_until_ms;
        // Behind another window: nothing of this window to read there.
        slot.blocked = covered(target.hwnd, &slot, x, y, target.cap_w, target.cap_h);
        // Hidden for long enough that the screen no longer shows it: the area under it is readable,
        // spaced out while reads keep it hidden.
        let hidden_readable = !slot.shown && now >= slot.hidden_ms + HIDDEN_SETTLE_MS && now >= slot.next_read_ms;
        let forced = FORCE.with(|f| f.borrow().contains(&key));
        let read = !in_flight
            && !target.measuring
            && !quiet
            && !dragging
            && !slot.blocked
            && track::readable_after_move(slot.moved_ms, now)
            && (forced
                || is_new_slot
                || size_changed
                || hidden_readable
                || matches!(mode, Resample::All { .. })
                || (now < slot.settle_until_ms && now >= slot.last_read_ms + READ_GAP_MS)
                || (slot.sampled && slot.shown && now >= track::follow_due_ms(slot.last_read_ms, now.saturating_sub(slot.follow_from_ms)))
                || rr_key == Some(key));
        if read {
            slot.last_read_ms = now;
            FORCE.with(|f| f.borrow_mut().remove(&key));
        }
        if read {
            let rows = rows_of(key, slot.h, slot.bg_rgb);
            asks.push(UnderAsk {
                key,
                overlay: slot.overlay,
                cover: slot.cover,
                visible: slot.shown,
                guard: slot.guard_ms != 0,
                x,
                y,
                w: target.cap_w,
                h: target.cap_h,
                dots: if slot.shown { painted_dots(slot.w, slot.pad, slot.h, &rows, slot.order, slot.style, slot.side) } else { Vec::new() },
                meta: ReadMeta { key, geo: target.geo, rect: (x, y, target.cap_w, target.cap_h), asked_ms: now, shown: slot.shown },
                beside_left: target.side != SIDE_LEFT,
            });
        }
        plans.push(Plan { ti, key, slot, x, y, right_x, size_changed });
    }

    // 3. One batch of reads under the overlays.
    // Reads that came back from the reader thread count only if the window and the overlay are
    // still exactly where they were when the read was asked for, and nothing moved since.
    let t_read = std::time::Instant::now();
    let ready = READY.with(|r| std::mem::take(&mut *r.borrow_mut()));
    let mut unders: HashMap<isize, Under> = HashMap::new();
    for (meta, u) in ready {
        let still = plans.iter().any(|p| {
            p.key == meta.key
                && targets[p.ti].geo == meta.geo
                && (p.x, p.y, targets[p.ti].cap_w, targets[p.ti].cap_h) == meta.rect
                && p.slot.moved_ms <= meta.asked_ms
                // A read asked with the overlay hidden that came back after it showed may have
                // caught the overlay itself (it wasn't kept out of the capture).
                && (meta.shown || !p.slot.shown)
        });
        if still {
            unders.insert(meta.key, u);
        } else {
            trace(|| format!("read dropped key={} (window moved or buttons shown since)", meta.key));
        }
    }
    let read_ms = t_read.elapsed().as_millis() as u32;
    let t_apply = std::time::Instant::now();
    let (n_targets, n_reads) = (targets.len() as u32, asks.len() as u32);

    // 4. Decide and apply, bottom to top.
    let mut any_change = false;
    for plan in plans {
        let target = &targets[plan.ti];
        let Plan { key, mut slot, x, y, right_x, size_changed, .. } = plan;
        let dragging = DRAGGING.with(|d| d.borrow().contains(&key));
        let may = track::may_return(slot.quiet_until_ms, now, dragging);
        let old_rows = ROWS.with(|r| r.borrow().get(&key).cloned());
        let fallback_rows = || old_rows.clone().unwrap_or_else(|| vec![slot.bg_rgb; target.cap_h.max(1) as usize]);
        let under = unders.get(&key);
        let (rows, show) = match target.source {
            Source::Known(colour) => {
                // Lens set this title bar's colour: paint exactly it, and check the screen under
                // the overlay (or, when that read wasn't possible, beside it).
                let (tw, th) = (target.rect.right - target.rect.left, target.rect.bottom - target.rect.top);
                let dpi = target.geo.dpi;
                let mut chk = CHECKS.with(|c| match c.borrow().get(&key) {
                    Some((chk, w, h, d)) if *w == tw && *h == th && *d == dpi => *chk,
                    _ => known::Check::default(),
                });
                if let Some(u) = under {
                    // Each row's most common colour under the buttons, not the blended rows: an
                    // app element beside the buttons (an avatar, a search box) says nothing about
                    // whether the title bar took the colour Lens set.
                    let seen = match &u.sig {
                        Some(r) => {
                            if track::known_matches(colour, r) {
                                known::Seen::Match
                            } else {
                                known::Seen::Mismatch
                            }
                        }
                        None => known::Seen::Unknown,
                    };
                    if seen == known::Seen::Mismatch {
                        let mid = u.sig.as_ref().map(|r| r[r.len() / 2]).unwrap_or_default();
                        trace(|| format!("known key={key}: set #{colour:06X}, screen #{mid:06X} ({})", if u.through { "through" } else { "hidden" }));
                    }
                    chk = chk.record(seen, now);
                }
                CHECKS.with(|c| c.borrow_mut().insert(key, (chk, tw, th, dpi)));
                (vec![colour; target.cap_h.max(1) as usize], may && chk.may_show(now.saturating_sub(slot.created_ms)))
            }
            _ => match under {
                // Off the screen: nothing to read and nothing to see; keep the colour it had.
                Some(u) if u.off => (fallback_rows(), may && old_rows.is_some()),
                // Seen through the overlay on screen: the title bar as it is now. Follow it; a
                // title bar that isn't one plain colour under the buttons can't be matched, so
                // Windows' own buttons show.
                Some(u) if u.through => match &u.rows {
                    Some(r) => (r.clone(), may),
                    None if u.leaked => (fallback_rows(), may && slot.shown),
                    None => (fallback_rows(), false),
                },
                // Read while hidden: show once two reads in a row agree (or the read agrees with
                // what was shown before the window moved), so the overlay never appears in a
                // colour the title bar is only passing through.
                Some(u) => match &u.rows {
                    Some(r) => {
                        // After a focus change the title bar must also have held still for a while:
                        // some apps start their fade late, and two reads before it agree.
                        let prev = AGREE.with(|a| a.borrow().get(&key).cloned());
                        let same = prev.as_ref().is_some_and(|(p, _)| track::reads_agree(p, r));
                        let since = if same { prev.map_or(now, |(_, t)| t) } else { now };
                        AGREE.with(|a| a.borrow_mut().insert(key, (r.clone(), since)));
                        let need = if now < slot.fade_until_ms { FADE_STABLE_MS } else { 0 };
                        let agreed = (same && now.saturating_sub(since) >= need) || (need == 0 && old_rows.as_deref().is_some_and(|o| track::reads_agree(o, r)));
                        (r.clone(), may && agreed)
                    }
                    None => {
                        AGREE.with(|a| a.borrow_mut().remove(&key));
                        (fallback_rows(), false)
                    }
                },
                // Nothing read this time: keep what is on screen.
                None => (fallback_rows(), may && slot.shown && old_rows.is_some()),
            },
        };
        let mut show = show && !target.measuring;
        // A guessed colour: count reads that found a title bar Lens can't match. A few in a row
        // over a second and a half (never a burst during an animation) and the window keeps its
        // own buttons (`SAMPLE_CHECKS`), instead of the dots coming and going in a wrong colour.
        let mut sample_gave_up = false;
        if target.source == Source::Sampled {
            if let Some(u) = under.filter(|u| !u.off && !u.leaked) {
                let (tw, th) = (target.rect.right - target.rect.left, target.rect.bottom - target.rect.top);
                let dpi = target.geo.dpi;
                let seen = if u.rows.is_some() { known::Seen::Match } else { known::Seen::Mismatch };
                let chk = SAMPLE_CHECKS.with(|c| match c.borrow().get(&key) {
                    Some((chk, w, h, d)) if *w == tw && *h == th && *d == dpi => *chk,
                    _ => known::Check::default(),
                })
                .record(seen, now);
                SAMPLE_CHECKS.with(|c| c.borrow_mut().insert(key, (chk, tw, th, dpi)));
                if chk.gave_up {
                    sample_gave_up = true;
                    show = false;
                    trace(|| format!("give up key={key} (sampled title bar kept failing)"));
                }
            }
        }
        // The app repainted its title bar under shown buttons (a late theme or inactive colour):
        // they step aside at once and come back when two reads agree on the new colour, never
        // repainting straight into a colour the title bar may only be passing through.
        let mut repainted = false;
        if let Some(sig) = under.and_then(|u| u.sig.clone()) {
            // Only against a read of exactly the same area (a moved or resized window reads anew).
            let at = (x, y, target.cap_w, target.cap_h);
            let prev = UNDER_SIG.with(|m| m.borrow_mut().insert(key, (at, sig.clone())));
            if target.source == Source::Sampled && slot.shown && prev.is_some_and(|(pa, p)| pa == at && !track::reads_agree(&p, &sig)) {
                repainted = true;
                show = false;
                AGREE.with(|a| a.borrow_mut().insert(key, (under.and_then(|u| u.rows.clone()).unwrap_or_default(), now)));
                trace(|| format!("hide key={key} (title bar repainted)"));
            }
        }
        // Reads take a few ms: before showing or moving, the window must still be exactly where
        // it was measured, or the overlay waits for the next look.
        let mut moved_meanwhile = false;
        if show && (!slot.shown || slot.x != x || slot.y != y || size_changed) {
            let again = look(target.hwnd);
            if again != track::Seen::At(target.geo) {
                show = false;
                moved_meanwhile = true;
                request_sync();
            }
        }
        if show {
            slot.misses = 0;
            slot.next_read_ms = 0;
            WHY.with(|w| w.borrow_mut().remove(&key));
        } else {
            let usable = under.is_some_and(|u| u.rows.is_some()) && target.source == Source::Sampled;
            if usable {
                // A good read still waiting for the next to agree: read again soon.
                slot.next_read_ms = now;
            } else if under.is_some() && !moved_meanwhile {
                // This read kept it hidden: the next one waits a little longer.
                slot.misses = slot.misses.saturating_add(1);
                slot.next_read_ms = now + track::read_backoff_ms(slot.misses);
            }
            let why = if dragging {
                "dragged"
            } else if now < slot.quiet_until_ms {
                "changing"
            } else if target.measuring {
                "measuring the window's own buttons"
            } else if slot.blocked {
                "behind another window"
            } else if moved_meanwhile {
                "moved while read"
            } else if sample_gave_up {
                "title bar can't be matched: the app keeps its own buttons"
            } else if repainted {
                "title bar repainted"
            } else if !track::readable_after_move(slot.moved_ms, now) {
                "just moved"
            } else {
                match (target.source, under) {
                    (Source::Known(_), _) => {
                        let chk = CHECKS.with(|c| c.borrow().get(&key).map(|e| e.0)).unwrap_or_default();
                        if chk.gave_up {
                            "known colour: screen kept disagreeing"
                        } else if chk.misses > 0 {
                            "known colour: screen disagrees"
                        } else {
                            "known colour: not confirmed yet"
                        }
                    }
                    (_, None) => "",
                    (_, Some(u)) if u.off => "off the screen",
                    (_, Some(u)) if u.leaked => "read showed Lens's dots",
                    (_, Some(u)) if u.rows.is_none() => "title bar not plain under the buttons",
                    (_, Some(_)) => "waiting for two reads to agree",
                }
            };
            why_hidden(key, why);
        }
        let rows_changed = old_rows.as_deref() != Some(rows.as_slice());
        if rows_changed {
            ROWS.with(|r| r.borrow_mut().insert(key, rows.clone()));
        }

        let pos_changed = slot.x != x || slot.y != y;
        let visual_changed = rows_changed || slot.order != order || slot.style != style || slot.corner_r != cur_corner_r;
        let becomes_visible = show && !slot.shown;
        if becomes_visible {
            // This sync's read was asked with the overlay hidden: it would now see the overlay
            // itself, so it waits for the next look (which reads through it).
            asks.retain(|a| a.key != key);
        }
        if slot.shown && !show {
            // The title bar stopped matching, or the window is changing: Windows' own buttons show
            // until it matches again. Over a still window Lens's keep catching clicks for a moment.
            if may && !target.measuring && !moved_meanwhile && !size_changed && slot.x == x && slot.y == y {
                guard_slot(key, &mut slot, now);
            } else {
                hide_slot(&slot);
                slot.hidden_ms = now;
            }
            any_change = true;
            trace(|| format!("hide key={key} (sync)"));
        }

        if show {
            if slot.guard_ms != 0 {
                set_guard_prop(&slot, false);
                slot.guard_ms = 0;
            }
        } else if slot.guard_ms != 0 && (moved_meanwhile || size_changed || pos_changed || !track::guard_holds(slot.guard_ms, now, Verdict::Keep)) {
            end_guard(key, &mut slot, "sync");
        }

        slot.x = x;
        slot.y = y;
        slot.w = target.cap_w;
        slot.h = target.cap_h;
        slot.pad = target.pad;
        slot.inset = target.inset;
        slot.bg_rgb = median_rgb(&rows);
        slot.order = order;
        slot.style = style;
        slot.corner_r = cur_corner_r;
        slot.shown = show;
        slot.sampled = target.source == Source::Sampled;
        slot.placed = target.geo;
        slot.tw = target.rect.right - target.rect.left;
        slot.th = target.rect.bottom - target.rect.top;
        SLOTS.with(|s| {
            s.borrow_mut().insert(key, slot);
        });

        // Only re-render the bitmap when its size or look changed, never for a move. A guard stays
        // unseen (showing it again paints it afresh).
        if slot.guard_ms == 0 && (size_changed || visual_changed || becomes_visible) {
            paint_layered_caption(slot.overlay, Some((x, y)), target.cap_w, target.pad, target.cap_h, &rows, slot.hovered, order, style, slot.side);
            if !slot.cover.0.is_null() {
                paint_layered_cover(slot.cover, right_x, y, target.cap_w, target.pad, target.cap_h, &rows);
            }
        }

        if show {
            let stack_ok = z_ok(target.hwnd, &slot);
            if pos_changed || size_changed || becomes_visible || !stack_ok {
                place(&slot, target.hwnd, x, y, right_x, true, !stack_ok || becomes_visible);
                any_change = true;
            }
            if becomes_visible {
                trace(|| {
                    format!(
                        "show key={key} src={} at {x},{y} {}x{} frame {},{},{},{} dpi {}",
                        match target.source {
                            Source::Known(_) => "known",
                            Source::Sampled => "sampled",
                            Source::Leave => "leave",
                        },
                        target.cap_w,
                        target.cap_h,
                        target.geo.left,
                        target.geo.top,
                        target.geo.right,
                        target.geo.bottom,
                        target.geo.dpi
                    )
                });
            }
        }
    }
    if any_change {
        mark_change();
    }
    if !asks.is_empty() {
        dispatch_reads(asks, now);
    }
    schedule_due(now_ms());
    PHASES.with(|p| p.set((enum_ms, read_ms, t_apply.elapsed().as_millis() as u32, n_targets, n_reads)));
}

/// Listens to other apps' windows, on this thread, only while the buttons are on.
/// Only the events the engine acts on (caption_track::HOOK_RANGES): the wide ranges this used took
/// every menu, click, scroll, focus and state change in every app as a wake-up. Cloaked windows
/// (moved to another virtual desktop, or by their app) hide at once.
/// These hooks stay here rather than on the shared window-state thread (window_store.rs): the
/// overlays follow their windows frame by frame, and this thread has its own watchdog (PR 97).
/// Moving them is a separate step, measured on a PC first.
unsafe fn hook_events() {
    HOOKS.with(|h| {
        let mut h = h.borrow_mut();
        if !h.is_empty() {
            return;
        }
        for (lo, hi) in track::HOOK_RANGES {
            let hook = SetWinEventHook(lo, hi, None, Some(win_event_cb), 0, 0, WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
            if !hook.is_invalid() {
                h.push(hook);
            }
        }
    });
}

unsafe fn unhook_events() {
    for hook in HOOKS.with(|h| std::mem::take(&mut *h.borrow_mut())) {
        let _ = UnhookWinEvent(hook);
    }
}

unsafe extern "system" fn win_event_cb(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    crate::perf_counters::bump(crate::perf_counters::Counter::CaptionEngine);
    let _work = Working::start();
    // A panic must not cross into Windows (docs/FAILSAFE.md §3).
    crate::failsafe::guard::ffi_guard("caption_engine.win_event_cb", (), || win_event_cb_guarded(_hook, event, hwnd, id_object, _id_child, _thread, _time))
}

unsafe fn win_event_cb_guarded(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    doing(DOING_EVENT);
    let late = windows::Win32::System::SystemInformation::GetTickCount().wrapping_sub(_time);
    if late > 15 && late < 60_000 && (event == EVENT_OBJECT_LOCATIONCHANGE || event == EVENT_SYSTEM_FOREGROUND || event == EVENT_SYSTEM_MOVESIZESTART) {
        trace(|| format!("late event {event:#x} by {late} ms"));
    }
    if event == EVENT_OBJECT_REORDER {
        // The order of the windows themselves changed: the desktop reports that, as their parent.
        // Browsers and Electron apps send the same event for lists inside a page.
        if hwnd != GetDesktopWindow() {
            return;
        }
        // Put every overlay back directly above its window now (a cheap look, no screen read). The
        // rest of a burst waits for one more look.
        let now = now_ms();
        let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
        if now < LAST_REORDER.with(|l| l.get()) + REORDER_GAP_MS && !mgr.0.is_null() {
            let _ = SetTimer(mgr, REORDER_TIMER_ID, REORDER_GAP_MS as u32, None);
            return;
        }
        LAST_REORDER.with(|l| l.set(now));
        if verify_all(now) {
            mark_change();
        }
        return;
    }
    if id_object != OBJID_WINDOW.0 || hwnd.0.is_null() {
        return;
    }
    let key = hwnd.0 as isize;
    let tracked = SLOTS.with(|s| s.borrow().get(&key).copied());
    // Only top-level windows get overlays. Child windows (an app laying out its panes, a browser
    // resizing its views) send location, show and hide events by the hundred; each used to run a
    // full sync, and the backlog made the dots trail and tear.
    if tracked.is_none() && GetAncestor(hwnd, GA_ROOT) != hwnd {
        return;
    }
    let now = now_ms();
    match event {
        EVENT_SYSTEM_MOVESIZESTART => {
            LAST_MOTION.with(|m| m.set(now));
            // The person grabbed the window to move or size it. The overlay can't follow a drag
            // frame for frame (two windows of two processes never move in the same frame), so it
            // steps aside before the first move and Windows' own buttons show until the drop.
            DRAGGING.with(|d| d.borrow_mut().insert(key));
            if tracked.is_some() {
                verify_slot(key, now);
                mark_change();
            }
            return;
        }
        EVENT_SYSTEM_MOVESIZEEND => {
            DRAGGING.with(|d| d.borrow_mut().remove(&key));
            if let Some(mut slot) = tracked {
                // Dropped. A pure move: the overlay may come straight back (the colour read under
                // it, now hidden, must still agree). A size change: wait until it is still (a
                // snap to a screen edge animates after the drop).
                let seen = look(hwnd);
                slot.quiet_until_ms = match seen {
                    track::Seen::At(g) if g.same_shape(&slot.placed) => now,
                    _ => now + track::STILL_MS,
                };
                SLOTS.with(|s| {
                    if let Some(sl) = s.borrow_mut().get_mut(&key) {
                        sl.quiet_until_ms = slot.quiet_until_ms;
                    }
                });
                let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
                if !mgr.0.is_null() && slot.quiet_until_ms > now {
                    let _ = SetTimer(mgr, 2, track::STILL_MS as u32 + 20, None);
                }
            }
            mark_change();
            force_read(&[key], SETTLE_AFTER_EVENT_MS);
            timed_sync(Resample::Settling, "drop");
            return;
        }
        EVENT_SYSTEM_MINIMIZESTART | EVENT_OBJECT_HIDE | EVENT_OBJECT_DESTROY | EVENT_OBJECT_CLOAKED => {
            // Hide at once: before the minimise animation starts (so the dots never fly down
            // with it), and the moment a window is hidden, closed or moved to another virtual
            // desktop (so no dots are left floating where it was). Events arrive late and some
            // apps send them while staying on screen, so the window's state is checked first:
            // hiding on the event alone made the dots blink off and on.
            let really_gone = match event {
                EVENT_SYSTEM_MINIMIZESTART => true,
                EVENT_OBJECT_HIDE => !IsWindowVisible(hwnd).as_bool(),
                EVENT_OBJECT_DESTROY => !IsWindow(hwnd).as_bool(),
                _ => is_cloaked(hwnd),
            };
            if let (Some(slot), true) = (tracked, really_gone) {
                hide_slot(&slot);
                SLOTS.with(|s| {
                    if let Some(sl) = s.borrow_mut().get_mut(&key) {
                        sl.shown = false;
                        sl.guard_ms = 0;
                        sl.hidden_ms = now_ms();
                    }
                });
                trace(|| format!("hide key={key} (event {event:#x})"));
                mark_change();
            }
            request_sync();
            return;
        }
        EVENT_OBJECT_LOCATIONCHANGE => {
            // A tracked window moved, sized or changed state: one cheap look follows a move at once
            // and hides on anything else. Anything else waits for a coalesced sync.
            if let Some(before) = tracked {
                let changed = verify_slot(key, now);
                if changed || SLOTS.with(|s| s.borrow().get(&key).is_some_and(|sl| sl.placed != before.placed)) {
                    LAST_MOTION.with(|m| m.set(now));
                }
                if changed {
                    mark_change();
                }
                return;
            }
            // A window that has no Lens buttons: a tooltip, a menu or a helper never gets them,
            // and another is measured again after it moved, not on each step of the way.
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if ex & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 || GetWindow(hwnd, GW_OWNER).is_ok_and(|o| !o.0.is_null()) {
                return;
            }
            let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
            if !mgr.0.is_null() && !UNTRACKED_DUE.with(|u| u.replace(true)) {
                let _ = SetTimer(mgr, UNTRACKED_TIMER_ID, track::STILL_MS as u32 + 20, None);
            }
            return;
        }
        // Activation fades the caption between its active and inactive colours and raises the
        // window above its own overlay: restack every overlay first (a cheap look), then re-read
        // every window and keep re-reading while it settles.
        EVENT_SYSTEM_FOREGROUND => {
            let prev = PREV_FG.with(|p| p.replace(key));
            // The raised window covers its own overlay until it is restacked, and its own buttons
            // take clicks until then: that one goes first.
            verify_slot(key, now);
            // A title bar the app draws fades between its active and inactive colours, and no read
            // keeps up with a fade: those buttons step aside until two reads agree on the new
            // colour. Colours Lens set don't fade.
            // Every window whose active state changed, not only the last two: focus can pass
            // through other windows on the way (a shell, a menu) faster than events arrive.
            let keys: Vec<isize> = SLOTS.with(|s| s.borrow().iter().filter(|(k, sl)| sl.was_fg != (**k == key)).map(|(k, _)| *k).collect());
            for k in keys {
                let Some(mut slot) = SLOTS.with(|s| s.borrow().get(&k).copied()) else { continue };
                slot.was_fg = k == key;
                slot.follow_from_ms = now;
                SLOTS.with(|s| s.borrow_mut().insert(k, slot));
                if slot.sampled && slot.shown {
                    guard_slot(k, &mut slot, now);
                    slot.quiet_until_ms = now + FADE_MS;
                    slot.fade_until_ms = now + 1_500;
                    AGREE.with(|a| a.borrow_mut().remove(&k));
                    ROWS.with(|r| r.borrow_mut().remove(&k));
                    SLOTS.with(|s| s.borrow_mut().insert(k, slot));
                    trace(|| format!("hide key={k} (focus fade)"));
                }
            }
            // Then restack every overlay (the raised window now covers its own).
            verify_all(now);
            mark_change();
            force_read(&[key, prev], SETTLE_AFTER_EVENT_MS);
            timed_sync(Resample::Settling, "focus");
            return;
        }
        _ => {}
    }
    request_sync();
}

/// Asks for one sync shortly, however many events ask before it runs.
unsafe fn request_sync() {
    if SYNC_PENDING.swap(true, Ordering::Relaxed) {
        return;
    }
    let mgr = HWND(MANAGER_HWND.load(Ordering::Relaxed) as *mut _);
    if mgr.0.is_null() || PostMessageW(mgr, WM_APP_SYNC_SOON, WPARAM(0), LPARAM(0)).is_err() {
        SYNC_PENDING.store(false, Ordering::Relaxed);
        sync_all_windows(Resample::Settling);
    }
}

unsafe extern "system" fn manager_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    // A panic must not cross into Windows (docs/FAILSAFE.md §3).
    crate::failsafe::guard::ffi_guard_else("caption_engine.manager_wnd_proc", || DefWindowProcW(hwnd, msg, wparam, lparam), || manager_wnd_proc_guarded(hwnd, msg, wparam, lparam))
}

unsafe fn manager_wnd_proc_guarded(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_APP_REBUILD => {
            // The watchdog made every overlay see-through while this thread was stuck: paint them
            // back as they were, all at once, then look at every window again.
            doing(DOING_SYNC);
            finish_flight();
            PROBING.with(|p| p.borrow_mut().clear());
            repaint_all_slots();
            sync_all_windows(Resample::All { settle_ms: SETTLE_AFTER_CONFIG_MS });
            LRESULT(0)
        }
        WM_APP_SYNC => {
            doing(DOING_SYNC);
            // A setting or theme change: Lens's frame restyle runs on a debounced worker, so the
            // captions change a little after this message; keep re-reading until they settle.
            sync_all_windows(Resample::All { settle_ms: SETTLE_AFTER_CONFIG_MS });
            LRESULT(0)
        }
        WM_APP_READ_DONE => {
            doing(DOING_READ);
            let done = Box::from_raw(lparam.0 as *mut ReadDone);
            if let Some(flight) = finish_flight() {
                if done.leaks > 0 {
                    LEAKS.with(|l| l.set(l.get() + done.leaks));
                } else if done.clean > 0 {
                    LEAKS.with(|l| l.set(0));
                }
                let mut ready: Vec<(ReadMeta, Under)> = Vec::with_capacity(done.unders.len());
                for u in done.unders {
                    if let Some(m) = flight.metas.iter().find(|m| m.key == u.key) {
                        ready.push((*m, u));
                    }
                }
                READY.with(|r| *r.borrow_mut() = ready);
                timed_sync(Resample::Settling, "read");
            }
            LRESULT(0)
        }
        WM_APP_PROBE_DONE => {
            let d = Box::from_raw(lparam.0 as *mut ProbeDone);
            let asked = PROBING.with(|p| p.borrow().get(&d.key).copied());
            if asked == Some((d.w, d.h, d.dpi)) {
                PROBING.with(|p| p.borrow_mut().remove(&d.key));
            }
            // No answer is not "no buttons": an app still starting is asked again, a little later
            // each time. Only one that never answers is taken as reporting none.
            let tries = PROBE_RETRY.with(|p| p.borrow().get(&d.key).map_or(0, |r| r.0)) + 1;
            match (d.r, paint::probe_retry_ms(tries)) {
                (None, Some(wait)) => {
                    PROBE_RETRY.with(|p| p.borrow_mut().insert(d.key, (tries, now_ms() + wait)));
                    trace(|| format!("probe key={} not answered (try {tries}), again in {wait} ms", d.key));
                }
                (r, _) => {
                    PROBE_RETRY.with(|p| p.borrow_mut().remove(&d.key));
                    PROBES.with(|p| p.borrow_mut().insert(d.key, (d.w, d.h, d.dpi, r.flatten())));
                }
            }
            request_sync();
            LRESULT(0)
        }
        WM_APP_SYNC_SOON => {
            SYNC_PENDING.store(false, Ordering::Relaxed);
            doing(DOING_SYNC);
            timed_sync(Resample::Settling, "soon");
            LRESULT(0)
        }
        WM_TIMER if wparam.0 == FAST_TIMER_ID => {
            // The frame-rate check: every overlay where its window is, directly above it; colours
            // re-read every few frames while a window settles or an overlay waits to show.
            doing(DOING_VERIFY);
            let now = now_ms();
            if verify_all(now) {
                LAST_CHANGE.with(|c| c.set(now));
            }
            let n = FAST_TICKS.with(|t| {
                let v = t.get().wrapping_add(1);
                t.set(v);
                v
            });
            if n.is_multiple_of(track::READ_EVERY_TICKS) && any_pending(now) && now >= LAST_MOTION.with(|m| m.get()) + MOTION_GAP_MS {
                timed_sync(Resample::Settling, "tick");
            }
            if !track::burst_active(LAST_CHANGE.with(|c| c.get()), now_ms()) && !following_closely(now_ms()) {
                let _ = KillTimer(hwnd, FAST_TIMER_ID);
                FAST_ON.with(|f| f.set(false));
            }
            LRESULT(0)
        }
        WM_TIMER if wparam.0 == REORDER_TIMER_ID => {
            let _ = KillTimer(hwnd, REORDER_TIMER_ID);
            doing(DOING_VERIFY);
            LAST_REORDER.with(|l| l.set(now_ms()));
            if verify_all(now_ms()) {
                mark_change();
            }
            LRESULT(0)
        }
        WM_TIMER => {
            doing(DOING_SYNC);
            if wparam.0 == UNTRACKED_TIMER_ID {
                let _ = KillTimer(hwnd, UNTRACKED_TIMER_ID);
                UNTRACKED_DUE.with(|u| u.set(false));
                timed_sync(Resample::Settling, "moved");
            } else if wparam.0 == 2 {
                let _ = KillTimer(hwnd, 2);
                // Some window just came to rest after a change: re-measure it (its hidden overlay's
                // title bar is read on this sync).
                timed_sync(Resample::Settling, "still");
            } else {
                if wparam.0 == DUE_TIMER_ID {
                    let _ = KillTimer(hwnd, DUE_TIMER_ID);
                    DUE_AT.with(|d| d.set(0));
                }
                timed_sync(Resample::Settling, "periodic");
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

unsafe extern "system" fn caption_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    // A panic must not cross into Windows (docs/FAILSAFE.md §3).
    crate::failsafe::guard::ffi_guard_else("caption_engine.caption_wnd_proc", || DefWindowProcW(hwnd, msg, wparam, lparam), || caption_wnd_proc_guarded(hwnd, msg, wparam, lparam))
}

unsafe fn caption_wnd_proc_guarded(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if msg == windows::Win32::UI::WindowsAndMessaging::WM_NCDESTROY {
        if let Ok(mut s) = live_overlays().lock() {
            s.remove(&(hwnd.0 as isize));
        }
    }
    // A cover only hides the native buttons: it shows the normal pointer and takes no clicks.
    if COVERS.with(|c| c.borrow().contains(&(hwnd.0 as isize))) {
        if msg == WM_SETCURSOR {
            if let Ok(arrow) = LoadCursorW(None, IDC_ARROW) {
                SetCursor(arrow);
            }
            return LRESULT(1);
        }
        return DefWindowProcW(hwnd, msg, wparam, lparam);
    }
    match msg {
        WM_SETCURSOR => {
            // Explicitly set crisp hand cursor over traffic-light buttons so Windows NEVER shows a wait/loading wheel!
            if let Ok(hand) = LoadCursorW(None, IDC_HAND) {
                SetCursor(hand);
            } else if let Ok(arrow) = LoadCursorW(None, IDC_ARROW) {
                SetCursor(arrow);
            }
            LRESULT(1)
        }
        WM_MOUSEMOVE => {
            let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
            if let Some(key) = target_key {
                // Snap layouts: arm a timer while the pointer rests on the green (maximise) dot.
                if let Some(slot) = SLOTS.with(|s| s.borrow().get(&key).copied()) {
                    let mx = (lparam.0 & 0xFFFF) as i16 as i32;
                    let si = paint::slot_at_padded(slot.w, slot.pad, mx, slot.side);
                    let prev = HOVER_SLOT.with(|h| h.borrow_mut().insert(hwnd.0 as isize, si));
                    let pressed = PRESSES.with(|p| p.borrow().contains_key(&(hwnd.0 as isize)));
                    if prev != Some(si) && !pressed {
                        let _ = KillTimer(hwnd, SNAP_TIMER_ID);
                        // With Hold to size on, the flyout replaces the hover (Windows' snap
                        // layouts are one row inside it).
                        if slot_buttons(ORDER.load(Ordering::Relaxed))[si] == 0 && !HOLD_ENABLED.load(Ordering::Relaxed) {
                            let _ = SetTimer(hwnd, SNAP_TIMER_ID, SNAP_HOVER_MS, None);
                        }
                    }
                    let my = ((lparam.0 >> 16) & 0xFFFF) as i16 as i32;
                    let moved = PRESSES.with(|p| p.borrow().get(&(hwnd.0 as isize)).is_some_and(|pr| !pr.consumed && pr.moved_away(mx, my)));
                    if moved {
                        let _ = KillTimer(hwnd, HOLD_TIMER_ID);
                    }
                }
                let mut need_paint = None;
                SLOTS.with(|s| {
                    if let Some(slot) = s.borrow_mut().get_mut(&key) {
                        if !slot.hovered {
                            slot.hovered = true;
                            need_paint = Some(*slot);
                        }
                    }
                });
                if let Some(slot) = need_paint {
                    let mut tme = TRACKMOUSEEVENT {
                        cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                        dwFlags: TME_LEAVE,
                        hwndTrack: hwnd,
                        dwHoverTime: 0,
                    };
                    let _ = TrackMouseEvent(&mut tme);
                    // Unseen buttons take the pointer without showing (`guard_slot`).
                    if slot.guard_ms == 0 {
                        let rows = rows_of(key, slot.h, slot.bg_rgb);
                        paint_layered_caption(hwnd, None, slot.w, slot.pad, slot.h, &rows, true, slot.order, slot.style, slot.side);
                    }
                }
            }
            LRESULT(0)
        }
        WM_TIMER if wparam.0 == SNAP_TIMER_ID => {
            let _ = KillTimer(hwnd, SNAP_TIMER_ID);
            let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
            let on_green = HOVER_SLOT
                .with(|h| h.borrow().get(&(hwnd.0 as isize)).copied())
                .is_some_and(|si| slot_buttons(ORDER.load(Ordering::Relaxed))[si] == 0);
            if let (Some(key), true) = (target_key, on_green) {
                // Win+Z opens snap layouts for the window in front; only offer it for that window.
                if GetForegroundWindow().0 as isize == key {
                    keybd_event(VK_LWIN_CODE, 0, KEYBD_EVENT_FLAGS(0), 0);
                    keybd_event(VK_Z_CODE, 0, KEYBD_EVENT_FLAGS(0), 0);
                    keybd_event(VK_Z_CODE, 0, KEYEVENTF_KEYUP, 0);
                    keybd_event(VK_LWIN_CODE, 0, KEYEVENTF_KEYUP, 0);
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONDOWN => {
            // Which dot was pressed: letting go counts only on the same one, so sliding off
            // cancels. The mouse stays with the buttons until then.
            let x = (lparam.0 & 0xFFFF) as i16 as i32;
            let y = ((lparam.0 >> 16) & 0xFFFF) as i16 as i32;
            let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
            let slot = target_key.and_then(|k| SLOTS.with(|s| s.borrow().get(&k).copied()));
            if let Some((sl, dot)) = slot.and_then(|sl| dot_at(&sl, x, y).map(|d| (sl, d))) {
                let _ = KillTimer(hwnd, SNAP_TIMER_ID);
                PRESSES.with(|p| p.borrow_mut().insert(hwnd.0 as isize, crate::size_flyout::Press::new(x, y, dot)));
                let _ = SetCapture(hwnd);
                if HOLD_ENABLED.load(Ordering::Relaxed) && on_green(&sl, x) {
                    let _ = SetTimer(hwnd, HOLD_TIMER_ID, crate::size_flyout::HOLD_MS, None);
                }
            }
            LRESULT(0)
        }
        WM_TIMER if wparam.0 == HOLD_TIMER_ID => {
            let _ = KillTimer(hwnd, HOLD_TIMER_ID);
            let fire = PRESSES.with(|p| match p.borrow_mut().get_mut(&(hwnd.0 as isize)) {
                Some(pr) if !pr.consumed => {
                    pr.consumed = true;
                    true
                }
                _ => false,
            });
            if fire {
                open_size_flyout(hwnd);
            }
            LRESULT(0)
        }
        WM_RBUTTONUP => {
            if HOLD_ENABLED.load(Ordering::Relaxed) {
                let x = (lparam.0 & 0xFFFF) as i16 as i32;
                let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
                let slot = target_key.and_then(|k| SLOTS.with(|s| s.borrow().get(&k).copied()));
                if slot.is_some_and(|sl| on_green(&sl, x)) {
                    open_size_flyout(hwnd);
                }
            }
            LRESULT(0)
        }
        // Windows took the capture away (another window captured, Alt+Tab, a secure desktop):
        // forget the press so no later click is read as its release.
        WM_CAPTURECHANGED_MSG => {
            if PRESSES.with(|p| p.borrow_mut().remove(&(hwnd.0 as isize))).is_some() {
                let _ = KillTimer(hwnd, HOLD_TIMER_ID);
            }
            LRESULT(0)
        }
        WM_MOUSELEAVE => {
            let _ = KillTimer(hwnd, SNAP_TIMER_ID);
            HOVER_SLOT.with(|h| h.borrow_mut().remove(&(hwnd.0 as isize)));
            let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
            if let Some(key) = target_key {
                let mut need_paint = None;
                SLOTS.with(|s| {
                    if let Some(slot) = s.borrow_mut().get_mut(&key) {
                        if slot.hovered {
                            slot.hovered = false;
                            need_paint = Some(*slot);
                        }
                    }
                });
                if let Some(slot) = need_paint.filter(|s| s.guard_ms == 0) {
                    let rows = rows_of(key, slot.h, slot.bg_rgb);
                    paint_layered_caption(hwnd, None, slot.w, slot.pad, slot.h, &rows, false, slot.order, slot.style, slot.side);
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            doing(DOING_CLICK);
            let click_x = (lparam.0 & 0xFFFF) as i16 as i32;
            let click_y = ((lparam.0 >> 16) & 0xFFFF) as i16 as i32;
            let target_key = OVERLAY_TO_TARGET.with(|m| m.borrow().get(&(hwnd.0 as isize)).copied());
            // A press that opened the size flyout, ended off its dot or began elsewhere does
            // nothing.
            let press = PRESSES.with(|p| p.borrow_mut().remove(&(hwnd.0 as isize)));
            if press.is_some() {
                let _ = KillTimer(hwnd, HOLD_TIMER_ID);
                let _ = ReleaseCapture();
            }
            if let Some(key) = target_key {
                let slot_opt = SLOTS.with(|s| s.borrow().get(&key).copied());
                let dot = slot_opt.and_then(|sl| dot_at(&sl, click_x, click_y));
                if crate::size_flyout::release(press, dot) != crate::size_flyout::Release::Click {
                    return LRESULT(0);
                }
                // Only an overlay that is on screen exactly over its window acts (seen, or unseen for
                // a moment while the title bar is repainted): a click that lands in the frame the
                // window has just left does nothing (and the overlay is put right at once).
                let in_place = slot_opt.is_some_and(|sl| (sl.shown || sl.guard_ms != 0) && look(HWND(key as *mut _)) == track::Seen::At(sl.placed));
                if !in_place {
                    verify_slot(key, now_ms());
                    mark_change();
                    return LRESULT(0);
                }
                if let Some(slot) = slot_opt {
                    let target = HWND(key as *mut _);
                    let red_first: u8 = ORDER.load(Ordering::Relaxed);
                    let slot_i = paint::slot_at_padded(slot.w, slot.pad, click_x, slot.side);
                    let action = match slot_buttons(red_first)[slot_i] {
                        0 => "maximize",
                        1 => "minimize",
                        _ => "close",
                    };

                    let cmd = match action {
                        "close" => SC_CLOSE,
                        "minimize" => SC_MINIMIZE,
                        _ => {
                            if IsZoomed(target).as_bool() {
                                SC_RESTORE
                            } else {
                                SC_MAXIMIZE
                            }
                        }
                    };
                    if let Err(e) = PostMessageW(target, WM_SYSCOMMAND, WPARAM(cmd as usize), LPARAM(0)) {
                        // Refused: the app has more rights than Lens. It keeps its own buttons
                        // from here on, so the next click works.
                        if e.code() == windows::Win32::Foundation::ERROR_ACCESS_DENIED.to_hresult() {
                            let mut pid = 0u32;
                            GetWindowThreadProcessId(target, Some(&mut pid));
                            keep_path(key, pid, String::new());
                            request_sync();
                        }
                    }
                }
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

pub fn start_caption_engine() {
    if ENGINE_RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }

    crate::failsafe::thread::spawn_marked(&ENGINE_RUNNING, || unsafe {
        let hinst = GetModuleHandleW(None).unwrap_or_default();

        let mgr_class: Vec<u16> = "LensCaptionManager\0".encode_utf16().collect();
        let mgr_wc = WNDCLASSW {
            lpfnWndProc: Some(manager_wnd_proc),
            hInstance: hinst.into(),
            lpszClassName: PCWSTR(mgr_class.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&mgr_wc);

        let ov_class: Vec<u16> = "LensNativeCaptionOverlay\0".encode_utf16().collect();
        CLASS_NAME_W.with(|cn| {
            *cn.borrow_mut() = ov_class.clone();
        });
        let ov_wc = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(caption_wnd_proc),
            hInstance: hinst.into(),
            hCursor: LoadCursorW(None, IDC_HAND).unwrap_or_default(),
            lpszClassName: PCWSTR(ov_class.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&ov_wc);

        let Ok(mgr_hwnd) = CreateWindowExW(
            windows::Win32::UI::WindowsAndMessaging::WINDOW_EX_STYLE(0),
            PCWSTR(mgr_class.as_ptr()),
            PCWSTR::null(),
            WS_POPUP,
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
            None,
            hinst,
            None,
        ) else {
            return;
        };

        MANAGER_HWND.store(mgr_hwnd.0 as isize, Ordering::SeqCst);

        start_watchdog();
        {
            let _work = Working::start();
            doing(DOING_SYNC);
            // Listens to window events too, if the buttons are on (`hook_events`).
            sync_all_windows(Resample::All { settle_ms: SETTLE_AFTER_CONFIG_MS });
        }

        let mut msg = MSG::default();
        loop {
            doing(DOING_IDLE);
            if !GetMessageW(&mut msg, None, 0, 0).as_bool() {
                break;
            }
            let _work = Working::start();
            crate::perf_counters::bump(crate::perf_counters::Counter::CaptionEngine);
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        unhook_events();
        clear_all_slots();
    });
}


