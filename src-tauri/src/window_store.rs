//! One window-state core (docs/plans/performance.md, "Wave B: one window-state core").
//!
//! One thread owns one set of WinEvent hooks and keeps a [`Store`] of every top-level window
//! (rect, monitor, visible, cloaked, minimized, title, class, process) up to date from the events,
//! instead of each feature hooking and enumerating on its own:
//!
//! - the window list (win_events.rs) gets the raw events inline, as it did from its own hooks;
//! - the tiler and workspaces (win_tiler.rs) get them through a channel on their own thread;
//! - the Dock and Top Bar watcher reads overlap candidates and the toast window from the store,
//!   and is woken by the changes that can move its decisions (app/watcher.rs, `nudge`).
//!
//! Windows are enumerated once at start and again every [`RECONCILE_MS`] as a safety net. Location
//! changes are hooked only while someone asks for them ([`want_location`]): every pointer move
//! fires one. The same thread has a hidden window that hears display, scaling and work-area
//! changes, so the display list is re-read when they happen instead of on a short timer.
//!
//! The window buttons engine (win_caption_engine.rs) keeps its own hooks: it follows windows frame
//! by frame and has its own watchdog (PR 97); moving it here is a separate, measured step.
//!
//! Nothing runs inside other apps (WINEVENT_OUTOFCONTEXT), and the hook thread never sends a
//! message to another window: titles of Lens's own windows are never read (that would wait on
//! Lens's main thread), and other apps' titles are read without a message.

// The snapshot API is for readers that want the whole state at once (the Dock list, focus dim
// and the caption engine in later steps); today the tests and the candidate lists use it.
#![allow(dead_code)]

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};

/// (left, top, right, bottom) in screen pixels.
pub(crate) type Rect = (i32, i32, i32, i32);

/// How often the store re-enumerates every window as a safety net for a missed event.
pub(crate) const RECONCILE_MS: u32 = 15_000;
/// How often the wake-up counters are written to lens.log.
pub(crate) const PERF_LOG_MS: u32 = 60_000;

// WinEvent ids (winuser.h)
pub(crate) const EVENT_SYSTEM_FOREGROUND: u32 = 0x0003;
pub(crate) const EVENT_SYSTEM_MOVESIZESTART: u32 = 0x000A;
pub(crate) const EVENT_SYSTEM_MOVESIZEEND: u32 = 0x000B;
pub(crate) const EVENT_SYSTEM_MINIMIZESTART: u32 = 0x0016;
pub(crate) const EVENT_SYSTEM_MINIMIZEEND: u32 = 0x0017;
pub(crate) const EVENT_OBJECT_DESTROY: u32 = 0x8001;
pub(crate) const EVENT_OBJECT_SHOW: u32 = 0x8002;
pub(crate) const EVENT_OBJECT_HIDE: u32 = 0x8003;
pub(crate) const EVENT_OBJECT_LOCATIONCHANGE: u32 = 0x800B;
pub(crate) const EVENT_OBJECT_NAMECHANGE: u32 = 0x800C;
pub(crate) const EVENT_OBJECT_CLOAKED: u32 = 0x8017;
pub(crate) const EVENT_OBJECT_UNCLOAKED: u32 = 0x8018;
/// `OBJID_WINDOW`: the event is about the window itself (not its caret, cursor or a child part).
pub(crate) const OBJID_WINDOW: i32 = 0;

/// The kinds of event the store hooks. A subscriber's mask is a set of these.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Foreground = 0,
    MoveSizeStart,
    MoveSizeEnd,
    MinimizeStart,
    MinimizeEnd,
    Destroy,
    Show,
    Hide,
    Location,
    Name,
    Cloaked,
    Uncloaked,
}

impl Kind {
    pub(crate) fn from_event(event: u32) -> Option<Kind> {
        Some(match event {
            EVENT_SYSTEM_FOREGROUND => Kind::Foreground,
            EVENT_SYSTEM_MOVESIZESTART => Kind::MoveSizeStart,
            EVENT_SYSTEM_MOVESIZEEND => Kind::MoveSizeEnd,
            EVENT_SYSTEM_MINIMIZESTART => Kind::MinimizeStart,
            EVENT_SYSTEM_MINIMIZEEND => Kind::MinimizeEnd,
            EVENT_OBJECT_DESTROY => Kind::Destroy,
            EVENT_OBJECT_SHOW => Kind::Show,
            EVENT_OBJECT_HIDE => Kind::Hide,
            EVENT_OBJECT_LOCATIONCHANGE => Kind::Location,
            EVENT_OBJECT_NAMECHANGE => Kind::Name,
            EVENT_OBJECT_CLOAKED => Kind::Cloaked,
            EVENT_OBJECT_UNCLOAKED => Kind::Uncloaked,
            _ => return None,
        })
    }

    pub(crate) const fn bit(self) -> u32 {
        1 << (self as u32)
    }
}

/// A set of [`Kind`]s.
pub(crate) const fn mask(kinds: &[Kind]) -> u32 {
    let mut m = 0;
    let mut i = 0;
    while i < kinds.len() {
        m |= kinds[i].bit();
        i += 1;
    }
    m
}

/// The changes that can move the watcher's decisions (overlap, auto-hide, a surface shown or
/// hidden). Name changes are left out: a title only matters when it goes from empty to set, and
/// titles change many times a second in some apps. Location changes wake a parked watcher
/// through the one-shot hook instead (`arm_wake_on_move`).
pub(crate) fn wakes_watcher(k: Kind) -> bool {
    matches!(
        k,
        Kind::Foreground
            | Kind::MoveSizeEnd
            | Kind::MinimizeStart
            | Kind::MinimizeEnd
            | Kind::Destroy
            | Kind::Show
            | Kind::Hide
            | Kind::Cloaked
            | Kind::Uncloaked
    )
}

/// One WinEvent as Windows delivered it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct RawEvent {
    pub event: u32,
    pub hwnd: isize,
    pub id_object: i32,
    pub id_child: i32,
}

/// What the store knows about one top-level window.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub(crate) struct WinInfo {
    pub hwnd: isize,
    pub pid: u32,
    /// A window of Lens itself.
    pub own: bool,
    /// The visible frame (DWM's extended frame bounds, or the window rect).
    pub rect: Rect,
    pub monitor: isize,
    pub visible: bool,
    pub cloaked: bool,
    pub minimized: bool,
    /// Empty for Lens's own windows (never read, see the module notes).
    pub title: String,
    pub class: String,
    /// Full path of the process image ("" until known, or for Lens's own windows).
    pub exe: String,
    pub ex_style: u32,
}

/// A read-only copy of the store at one version.
#[derive(Debug, Default)]
pub(crate) struct Snapshot {
    pub version: u64,
    pub foreground: isize,
    pub windows: Vec<WinInfo>,
}

/// The windows the overlap and toast checks look at, rebuilt only when one is added, removed, or
/// changes title, owner or style.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub(crate) struct Candidates {
    pub overlap: Vec<isize>,
    pub toast: Vec<isize>,
}

/// The window state itself. Pure: the hook thread feeds it what it read from Windows.
#[derive(Debug, Default)]
pub(crate) struct Store {
    map: HashMap<isize, WinInfo>,
    foreground: isize,
    version: u64,
    /// Bumped when the candidate lists may have changed.
    cand_version: u64,
    snap: Option<Arc<Snapshot>>,
    cands: Option<(u64, Arc<Candidates>)>,
}

/// Does a change between `a` and `b` change who is a candidate?
fn candidacy_differs(a: &WinInfo, b: &WinInfo) -> bool {
    a.own != b.own || a.title != b.title || a.class != b.class || a.ex_style != b.ex_style
}

impl Store {
    pub(crate) fn version(&self) -> u64 {
        self.version
    }

    pub(crate) fn len(&self) -> usize {
        self.map.len()
    }

    /// Each window on screen that isn't Lens's own, with the title the store has for it.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub(crate) fn titles(&self) -> Vec<(isize, String)> {
        self.map.values().filter(|w| w.visible && !w.own).map(|w| (w.hwnd, w.title.clone())).collect()
    }

    pub(crate) fn get(&self, hwnd: isize) -> Option<&WinInfo> {
        self.map.get(&hwnd)
    }

    pub(crate) fn contains(&self, hwnd: isize) -> bool {
        self.map.contains_key(&hwnd)
    }

    pub(crate) fn foreground(&self) -> isize {
        self.foreground
    }

    /// Adds or replaces one window. True when anything changed.
    pub(crate) fn upsert(&mut self, w: WinInfo) -> bool {
        match self.map.get(&w.hwnd) {
            Some(old) if *old == w => false,
            old => {
                if old.map(|o| candidacy_differs(o, &w)).unwrap_or(true) {
                    self.cand_version += 1;
                }
                self.map.insert(w.hwnd, w);
                self.version += 1;
                true
            }
        }
    }

    /// Forgets a destroyed window. True when it was known.
    pub(crate) fn remove(&mut self, hwnd: isize) -> bool {
        if self.map.remove(&hwnd).is_some() {
            self.version += 1;
            self.cand_version += 1;
            if self.foreground == hwnd {
                self.foreground = 0;
            }
            true
        } else {
            false
        }
    }

    pub(crate) fn set_foreground(&mut self, hwnd: isize) -> bool {
        if self.foreground == hwnd {
            return false;
        }
        self.foreground = hwnd;
        self.version += 1;
        true
    }

    /// Replaces everything with a fresh enumeration. True when it differed from what was known
    /// (a missed event); the version only moves then.
    pub(crate) fn replace_all(&mut self, list: Vec<WinInfo>, foreground: isize) -> bool {
        let fresh: HashMap<isize, WinInfo> = list.into_iter().map(|w| (w.hwnd, w)).collect();
        let same = fresh.len() == self.map.len() && fresh.iter().all(|(h, w)| self.map.get(h) == Some(w));
        let cand_same = same
            || (fresh.len() == self.map.len()
                && fresh.iter().all(|(h, w)| self.map.get(h).map(|o| !candidacy_differs(o, w)).unwrap_or(false)));
        let fg_changed = self.foreground != foreground;
        self.foreground = foreground;
        if same && !fg_changed {
            return false;
        }
        if !same {
            self.map = fresh;
        }
        if !cand_same {
            self.cand_version += 1;
        }
        self.version += 1;
        true
    }

    /// The current state as a shared copy, rebuilt only after a change.
    pub(crate) fn snapshot(&mut self) -> Arc<Snapshot> {
        if let Some(s) = &self.snap {
            if s.version == self.version {
                return s.clone();
            }
        }
        let s = Arc::new(Snapshot {
            version: self.version,
            foreground: self.foreground,
            windows: self.map.values().cloned().collect(),
        });
        self.snap = Some(s.clone());
        s
    }

    /// The overlap and toast candidates, rebuilt only when candidacy may have changed.
    pub(crate) fn candidates(&mut self) -> Arc<Candidates> {
        if let Some((v, c)) = &self.cands {
            if *v == self.cand_version {
                return c.clone();
            }
        }
        let mut c = Candidates::default();
        for w in self.map.values() {
            if overlap_candidate(w) {
                c.overlap.push(w.hwnd);
            }
            if is_toast(w) {
                c.toast.push(w.hwnd);
            }
        }
        c.overlap.sort_unstable();
        c.toast.sort_unstable();
        let c = Arc::new(c);
        self.cands = Some((self.cand_version, c.clone()));
        c
    }
}

const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
const WS_EX_NOACTIVATE: u32 = 0x0800_0000;

/// Pure: the parts of the overlap rule that only change with an event (owner, style, title).
/// The same rules the watcher's EnumWindows pass used.
pub(crate) fn overlap_candidate(w: &WinInfo) -> bool {
    !w.own
        && (w.ex_style & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) == 0
        && !w.title.is_empty()
        && w.title != "Program Manager"
        && w.title != "Windows Input Experience"
}

/// Pure: the rect a window covers for overlap, or None when it doesn't count: visible, not
/// minimised, not cloaked, a candidate, and at least 120 x 80 px.
pub(crate) fn overlap_rect(w: &WinInfo) -> Option<Rect> {
    if !w.visible || w.minimized || w.cloaked || !overlap_candidate(w) {
        return None;
    }
    big_enough(w.rect).then_some(w.rect)
}

/// Pure: small windows (under 120 x 80 px) never count as covering a bar.
pub(crate) fn big_enough(r: Rect) -> bool {
    (r.2 - r.0) >= 120 && (r.3 - r.1) >= 80
}

/// Pure: every overlap rect in a snapshot (what the watcher tests its zones against).
pub(crate) fn overlap_rects(snap: &Snapshot) -> Vec<Rect> {
    snap.windows.iter().filter_map(overlap_rect).collect()
}

/// Pure: the Windows toast popup ("New notification" CoreWindow) the Notification Overlay mirrors.
pub(crate) fn is_toast(w: &WinInfo) -> bool {
    !w.own && w.class == "Windows.UI.Core.CoreWindow" && w.title == "New notification"
}

// ---------------------------------------------------------------------------------------------
// Shared state and fan-out
// ---------------------------------------------------------------------------------------------

fn store() -> &'static Mutex<Store> {
    static S: OnceLock<Mutex<Store>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(Store::default()))
}

fn lock() -> std::sync::MutexGuard<'static, Store> {
    store().lock().unwrap_or_else(|e| e.into_inner())
}

/// The store's version: moves on every change.
pub(crate) fn version() -> u64 {
    lock().version()
}

/// The current window state.
pub(crate) fn snapshot() -> Arc<Snapshot> {
    lock().snapshot()
}

enum Sink {
    Inline(fn(RawEvent)),
    Channel(std::sync::mpsc::Sender<RawEvent>),
}

struct Sub {
    mask: u32,
    sink: Sink,
}

fn subs() -> &'static Mutex<Vec<Sub>> {
    static S: OnceLock<Mutex<Vec<Sub>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(Vec::new()))
}

/// Calls `f` on the hook thread for every event in `mask` about a window (`OBJID_WINDOW`), before
/// the store updates. `f` must be quick and never wait (queue slow work elsewhere).
pub(crate) fn subscribe_inline(mask: u32, f: fn(RawEvent)) {
    subs().lock().unwrap_or_else(|e| e.into_inner()).push(Sub { mask, sink: Sink::Inline(f) });
}

/// Every event in `mask` about a window, sent to a channel the caller drains on its own thread
/// (so a subscriber that waits on a busy app never holds up the others).
pub(crate) fn subscribe_channel(mask: u32) -> std::sync::mpsc::Receiver<RawEvent> {
    let (tx, rx) = std::sync::mpsc::channel();
    subs().lock().unwrap_or_else(|e| e.into_inner()).push(Sub { mask, sink: Sink::Channel(tx) });
    rx
}

/// Hands `ev` to every subscriber whose mask has `kind`. Drops channels whose receiver is gone.
pub(crate) fn dispatch(kind: Kind, ev: RawEvent) {
    let mut subs = subs().lock().unwrap_or_else(|e| e.into_inner());
    subs.retain(|s| {
        if s.mask & kind.bit() == 0 {
            return true;
        }
        match &s.sink {
            Sink::Inline(f) => {
                f(ev);
                true
            }
            Sink::Channel(tx) => tx.send(ev).is_ok(),
        }
    });
}

/// Who wants location changes hooked (each a bit). Every pointer move fires one, so the hook is in
/// only while one of these is set.
pub(crate) const LOC_TILER: u32 = 1;
/// The watcher, parked: the first move of anything (pointer, caret, a window) wakes it.
pub(crate) const LOC_WAKE: u32 = 2;
static LOC_WANT: AtomicU32 = AtomicU32::new(0);

/// Bumped when the displays, their scaling or a work area may have changed.
static DISPLAY_VERSION: AtomicU64 = AtomicU64::new(0);

/// Moves when a display was added, removed, rescaled or a work area changed (WM_DISPLAYCHANGE,
/// WM_DPICHANGED, WM_SETTINGCHANGE), as heard by the store's hidden window.
pub(crate) fn display_version() -> u64 {
    DISPLAY_VERSION.load(Ordering::SeqCst)
}

/// True once the store's hidden window is listening for display changes.
pub(crate) fn display_events_live() -> bool {
    imp::running()
}

/// Asks for location changes to be hooked (`on`) or not, for `who` (a `LOC_*` bit).
pub(crate) fn want_location(who: u32, on: bool) {
    if on {
        LOC_WANT.fetch_or(who, Ordering::SeqCst);
    } else {
        LOC_WANT.fetch_and(!who, Ordering::SeqCst);
    }
    imp::sync_hooks(false);
}

/// The watcher is about to park: hook location changes until the first one arrives, which wakes
/// it (the pointer moved, a window moved). Returns true once the hook is in; false means the
/// watcher must not park (the store isn't running, or didn't answer in time). Already armed (a
/// park that ended on its timer), it returns at once.
pub(crate) fn arm_wake_on_move() -> bool {
    if LOC_WANT.fetch_or(LOC_WAKE, Ordering::SeqCst) & LOC_WAKE != 0 && imp::location_hooked() {
        return true;
    }
    let ok = imp::sync_hooks(true);
    if !ok {
        LOC_WANT.fetch_and(!LOC_WAKE, Ordering::SeqCst);
    }
    ok
}

/// The watcher woke: the one-shot hook is no longer needed.
pub(crate) fn disarm_wake_on_move() {
    if LOC_WANT.fetch_and(!LOC_WAKE, Ordering::SeqCst) & LOC_WAKE != 0 {
        imp::sync_hooks(false);
    }
}

/// Overlap rects for the watcher's zones, or None when the store isn't running (the caller then
/// enumerates as before). Candidates come from the store; whether each is visible, minimised,
/// cloaked and where it is are read live, because maximising, keyboard snapping and an app moving
/// itself only send location changes, which aren't hooked while the pointer moves.
pub(crate) fn overlap_rects_live() -> Option<Vec<Rect>> {
    if !imp::running() {
        return None;
    }
    let cands = lock().candidates();
    Some(cands.overlap.iter().filter_map(|h| imp::live_overlap_rect(*h)).collect())
}

/// The overlap rect of one window read now (visible, not minimised, not a tool window, not
/// cloaked, big enough), whoever owns it. For Lens's own app windows, which are never candidates.
pub(crate) fn live_overlap_rect(h: isize) -> Option<Rect> {
    imp::live_overlap_rect(h)
}

/// Whether the Windows toast popup is on screen, or None when the store isn't running.
pub(crate) fn toast_visible_live() -> Option<bool> {
    if !imp::running() {
        return None;
    }
    let cands = lock().candidates();
    Some(cands.toast.iter().any(|h| imp::is_visible(*h)))
}

/// Starts the window-state thread once. Safe to call from anywhere, any number of times.
pub(crate) fn start() {
    imp::start();
}

/// Applies one event to the store from what `read` says about the window now. Returns
/// `(changed, kind)`. Pure apart from `read`, so the rules are tested without Windows.
pub(crate) fn apply_event(
    store: &mut Store,
    ev: RawEvent,
    is_root: impl FnOnce(isize) -> bool,
    read: impl FnOnce(isize, Option<&WinInfo>, Kind) -> Option<WinInfo>,
) -> Option<(bool, Kind)> {
    let kind = Kind::from_event(ev.event)?;
    if ev.id_object != OBJID_WINDOW || ev.hwnd == 0 {
        return None;
    }
    let h = ev.hwnd;
    let changed = match kind {
        Kind::Destroy => store.remove(h),
        // A location change only refreshes a window already known (it fires for every move).
        Kind::Location if !store.contains(h) => false,
        _ => {
            if !is_root(h) {
                false
            } else {
                let prev = store.get(h).cloned();
                let fg = kind == Kind::Foreground && store.set_foreground(h);
                match read(h, prev.as_ref(), kind) {
                    Some(info) => store.upsert(info) || fg,
                    // Gone between the event and the read.
                    None => store.remove(h) || fg,
                }
            }
        }
    };
    Some((changed, kind))
}

// ------------------------------------------------------------------- a program that floods names

/// How long one count of name changes runs.
const NAMES_WINDOW_MS: u64 = 10_000;
/// Name changes a second, all of them for things inside a window, above which Lens stops listening
/// for a while. Windows sends every one of them to every listener: one program that keeps renaming
/// a part of its window woke Lens 200 times a second all day (2026-12 audit).
const NAMES_FLOOD_PER_S: u64 = 60;
/// How often the titles are read while the name hook rests.
pub(crate) const TITLES_EVERY_MS: u32 = 2_000;

/// Decides when the name-change hook rests. Pure: the hook thread hands it the time.
#[derive(Default)]
pub(crate) struct NameFlood {
    since_ms: u64,
    noise: u64,
    rests: u32,
    back_at_ms: u64,
}

impl NameFlood {
    /// A name change that is no window's own title. True: take the hook out now.
    pub(crate) fn noise(&mut self, now_ms: u64) -> bool {
        if now_ms.saturating_sub(self.since_ms) >= NAMES_WINDOW_MS {
            // A whole count without a flood: the next rest is a short one again.
            if self.noise > 0 && self.noise < NAMES_FLOOD_PER_S {
                self.rests = 0;
            }
            (self.since_ms, self.noise) = (now_ms, 0);
        }
        self.noise += 1;
        if self.noise < NAMES_FLOOD_PER_S * NAMES_WINDOW_MS / 1000 {
            return false;
        }
        // 1, 2, 4 and 8 minutes, then 15: the same program is usually still at it.
        let minutes = (1u64 << self.rests.min(4)).min(15);
        self.rests += 1;
        self.back_at_ms = now_ms + minutes * 60_000;
        (self.since_ms, self.noise) = (now_ms, 0);
        true
    }

    /// The rest is over: the hook goes back in, and the count starts again.
    pub(crate) fn back(&mut self, now_ms: u64) -> bool {
        let back = now_ms >= self.back_at_ms;
        if back {
            (self.since_ms, self.noise) = (now_ms, 0);
        }
        back
    }
}

/// What the window events were since the last performance line: how many of each sort, how many
/// were for things inside a window (heard and dropped), and which program sent most of those.
#[derive(Default)]
pub(crate) struct Heard {
    names: (u32, u32),
    shows: (u32, u32),
    moves: (u32, u32),
    other: (u32, u32),
    by_pid: HashMap<u32, u32>,
}

impl Heard {
    pub(crate) fn note(&mut self, kind: Kind, dropped: bool) -> u32 {
        let c = match kind {
            Kind::Name => &mut self.names,
            Kind::Show | Kind::Hide | Kind::Destroy => &mut self.shows,
            Kind::Location => &mut self.moves,
            _ => &mut self.other,
        };
        c.0 += 1;
        c.1 += dropped as u32;
        c.1
    }

    pub(crate) fn sender(&mut self, pid: u32) {
        *self.by_pid.entry(pid).or_default() += 1;
    }

    /// The end of the performance line, and a fresh start. `name_of` names the busiest program.
    pub(crate) fn line(&mut self, resting: bool, name_of: impl Fn(u32) -> String) -> String {
        let h = std::mem::take(self);
        let part = |what: &str, (all, dropped): (u32, u32)| (all > 0).then(|| format!("{what} {all} ({dropped} dropped)"));
        let parts: Vec<String> =
            [part("names", h.names), part("shows", h.shows), part("moves", h.moves), part("other", h.other)].into_iter().flatten().collect();
        let mut out = if parts.is_empty() { String::new() } else { format!(" · window events: {}", parts.join(", ")) };
        if let Some((pid, _)) = h.by_pid.iter().max_by_key(|(_, n)| **n).filter(|(_, n)| **n >= 100) {
            out.push_str(&format!(", most from {}", name_of(*pid)));
        }
        if resting {
            out.push_str(" · name changes resting");
        }
        out
    }
}

#[cfg(not(windows))]
mod imp {
    pub(super) fn running() -> bool {
        false
    }
    pub(super) fn start() {}
    pub(super) fn sync_hooks(_wait: bool) -> bool {
        false
    }
    pub(super) fn location_hooked() -> bool {
        false
    }
    pub(super) fn live_overlap_rect(_h: isize) -> Option<super::Rect> {
        None
    }
    pub(super) fn is_visible(_h: isize) -> bool {
        false
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use crate::perf_counters::{bump, Counter};
    use std::sync::atomic::{AtomicBool, AtomicIsize};
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, EnumWindows, GetAncestor, GetClassNameW,
        GetForegroundWindow, GetMessageW, GetWindowLongW, GetWindowRect, GetWindowTextLengthW,
        GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, KillTimer, PostMessageW,
        RegisterClassW, SendMessageTimeoutW, SetTimer, TranslateMessage, GA_ROOT, GWL_EXSTYLE, MSG,
        SMTO_ABORTIFHUNG, WINEVENT_OUTOFCONTEXT, WM_APP, PBT_APMRESUMEAUTOMATIC, WM_POWERBROADCAST, WM_DISPLAYCHANGE,
        WM_DPICHANGED, WM_SETTINGCHANGE, WM_TIMER, WNDCLASSW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP,
    };

    /// Put the location hook in or take it out to match `LOC_WANT`.
    const WM_STORE_SYNC: u32 = WM_APP + 0x31;
    const RECONCILE_TIMER: usize = 1;
    const PERF_TIMER: usize = 2;
    const TITLES_TIMER: usize = 3;

    static STARTED: AtomicBool = AtomicBool::new(false);
    static RUNNING: AtomicBool = AtomicBool::new(false);
    /// The hidden window (0 until it exists).
    static HIDDEN: AtomicIsize = AtomicIsize::new(0);
    /// The location hook (0 when out). Only the hook thread touches it.
    static LOC_HOOK: AtomicIsize = AtomicIsize::new(0);
    /// The name-change hook (0 while it rests). Only the hook thread touches it.
    static NAME_HOOK: AtomicIsize = AtomicIsize::new(0);

    thread_local! {
        // Both belong to the hook thread: every event and timer arrives there.
        static FLOOD: std::cell::RefCell<NameFlood> = std::cell::RefCell::new(NameFlood::default());
        static HEARD: std::cell::RefCell<Heard> = std::cell::RefCell::new(Heard::default());
    }

    fn clock_ms() -> u64 {
        static EPOCH: OnceLock<std::time::Instant> = OnceLock::new();
        EPOCH.get_or_init(std::time::Instant::now).elapsed().as_millis() as u64
    }

    unsafe fn hook_names() {
        let hook = SetWinEventHook(EVENT_OBJECT_NAMECHANGE, EVENT_OBJECT_NAMECHANGE, None, Some(event_cb), 0, 0, WINEVENT_OUTOFCONTEXT);
        NAME_HOOK.store(if hook.is_invalid() { 0 } else { hook.0 as isize }, Ordering::SeqCst);
    }

    /// One program floods the name hook: take it out and read the titles on a timer meanwhile.
    unsafe fn rest_names() {
        let h = NAME_HOOK.swap(0, Ordering::SeqCst);
        let hidden = HIDDEN.load(Ordering::SeqCst);
        if h != 0 && hidden != 0 {
            let _ = UnhookWinEvent(HWINEVENTHOOK(h as *mut _));
            SetTimer(HWND(hidden as *mut _), TITLES_TIMER, TITLES_EVERY_MS, None);
        } else {
            NAME_HOOK.store(h, Ordering::SeqCst);
        }
    }

    /// While the name hook rests: pass on the titles that changed, as the hook would have.
    unsafe fn read_titles(hwnd: HWND) {
        let known: Vec<(isize, String)> = lock().titles();
        for (h, was) in known {
            if title_of(HWND(h as *mut _)) != was {
                on_event(RawEvent { event: EVENT_OBJECT_NAMECHANGE, hwnd: h, id_object: OBJID_WINDOW, id_child: 0 });
            }
        }
        if FLOOD.with(|f| f.borrow_mut().back(clock_ms())) {
            let _ = KillTimer(hwnd, TITLES_TIMER);
            hook_names();
        }
    }

    /// Counts one event. One dropped event in eight is asked who sent it.
    unsafe fn heard(kind: Kind, ev: RawEvent, dropped: bool) {
        let n = HEARD.with(|h| h.borrow_mut().note(kind, dropped));
        if !dropped {
            return;
        }
        if n % 8 == 0 && ev.hwnd != 0 {
            let mut pid = 0u32;
            if GetWindowThreadProcessId(HWND(ev.hwnd as *mut _), Some(&mut pid)) != 0 {
                HEARD.with(|h| h.borrow_mut().sender(pid));
            }
        }
        if kind == Kind::Name && FLOOD.with(|f| f.borrow_mut().noise(clock_ms())) {
            rest_names();
        }
    }

    pub(super) fn running() -> bool {
        RUNNING.load(Ordering::SeqCst)
    }

    pub(super) fn is_visible(h: isize) -> bool {
        unsafe { IsWindowVisible(HWND(h as *mut _)) }.as_bool()
    }

    pub(super) fn location_hooked() -> bool {
        LOC_HOOK.load(Ordering::SeqCst) != 0
    }

    /// Asks the hook thread to match the location hook to `LOC_WANT`. With `wait`, returns only
    /// once it has (or 100 ms passed: false).
    pub(super) fn sync_hooks(wait: bool) -> bool {
        let h = HIDDEN.load(Ordering::SeqCst);
        if h == 0 {
            return false;
        }
        let hwnd = HWND(h as *mut _);
        unsafe {
            if wait {
                let mut result = 0usize;
                let r = SendMessageTimeoutW(hwnd, WM_STORE_SYNC, WPARAM(0), LPARAM(0), SMTO_ABORTIFHUNG, 100, Some(&mut result));
                r.0 != 0 && LOC_HOOK.load(Ordering::SeqCst) != 0
            } else {
                PostMessageW(hwnd, WM_STORE_SYNC, WPARAM(0), LPARAM(0)).is_ok()
            }
        }
    }

    /// On the hook thread: location hook in while anyone wants it, out otherwise.
    unsafe fn apply_location_hook() {
        let want = LOC_WANT.load(Ordering::SeqCst) != 0;
        let cur = LOC_HOOK.load(Ordering::SeqCst);
        if want && cur == 0 {
            let hook = SetWinEventHook(
                EVENT_OBJECT_LOCATIONCHANGE,
                EVENT_OBJECT_LOCATIONCHANGE,
                None,
                Some(event_cb),
                0,
                0,
                WINEVENT_OUTOFCONTEXT,
            );
            if !hook.is_invalid() {
                LOC_HOOK.store(hook.0 as isize, Ordering::SeqCst);
            }
        } else if !want && cur != 0 {
            let _ = UnhookWinEvent(HWINEVENTHOOK(cur as *mut _));
            LOC_HOOK.store(0, Ordering::SeqCst);
        }
    }

    fn exe_cache() -> &'static Mutex<HashMap<u32, String>> {
        static C: OnceLock<Mutex<HashMap<u32, String>>> = OnceLock::new();
        C.get_or_init(|| Mutex::new(HashMap::new()))
    }

    unsafe fn exe_of(pid: u32) -> String {
        if let Some(e) = exe_cache().lock().ok().and_then(|c| c.get(&pid).cloned()) {
            return e;
        }
        let mut exe = String::new();
        if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 512];
            let mut len = buf.len() as u32;
            if QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok() {
                exe = String::from_utf16_lossy(&buf[..len as usize]);
            }
            let _ = windows::Win32::Foundation::CloseHandle(h);
        }
        if let Ok(mut c) = exe_cache().lock() {
            c.insert(pid, exe.clone());
        }
        exe
    }

    unsafe fn title_of(hwnd: HWND) -> String {
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len + 1) as usize];
        let n = GetWindowTextW(hwnd, &mut buf);
        String::from_utf16_lossy(&buf[..n.max(0) as usize])
    }

    unsafe fn class_of(hwnd: HWND) -> String {
        let mut buf = [0u16; 256];
        let n = GetClassNameW(hwnd, &mut buf);
        String::from_utf16_lossy(&buf[..n.max(0) as usize])
    }

    unsafe fn cloaked(hwnd: HWND) -> bool {
        let mut c: u32 = 0;
        let _ = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut c as *mut u32 as *mut _, std::mem::size_of::<u32>() as u32);
        c != 0
    }

    unsafe fn frame(hwnd: HWND) -> Option<Rect> {
        let mut r = RECT::default();
        if DwmGetWindowAttribute(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut RECT as *mut _, std::mem::size_of::<RECT>() as u32).is_err()
            && GetWindowRect(hwnd, &mut r).is_err()
        {
            return None;
        }
        Some((r.left, r.top, r.right, r.bottom))
    }

    /// Everything the store keeps about `h`, read now. None when the window is gone.
    pub(super) unsafe fn read_info(h: isize, prev: Option<&WinInfo>, kind: Option<Kind>) -> Option<WinInfo> {
        let hwnd = HWND(h as *mut _);
        let mut pid = 0u32;
        if GetWindowThreadProcessId(hwnd, Some(&mut pid)) == 0 {
            return None;
        }
        let own = pid == std::process::id();
        let visible = IsWindowVisible(hwnd).as_bool();
        // A title change changes the title, nothing else (some apps retitle many times a second).
        if kind == Some(Kind::Name) {
            if let Some(p) = prev.filter(|p| p.pid == pid) {
                let mut w = p.clone();
                w.title = if own { String::new() } else { title_of(hwnd) };
                return Some(w);
            }
        }
        // A location change moves the window, nothing else: keep the rest.
        if kind == Some(Kind::Location) {
            if let Some(p) = prev {
                let mut w = p.clone();
                w.visible = visible;
                w.minimized = IsIconic(hwnd).as_bool();
                if let Some(r) = if visible { frame(hwnd) } else { None } {
                    w.rect = r;
                }
                return Some(w);
            }
        }
        let class = match prev {
            Some(p) if p.pid == pid => p.class.clone(),
            _ => class_of(hwnd),
        };
        let title = if own { String::new() } else { title_of(hwnd) };
        let (cloak, rect) = if visible {
            (cloaked(hwnd), frame(hwnd).unwrap_or_default())
        } else {
            let mut r = RECT::default();
            let _ = GetWindowRect(hwnd, &mut r);
            (false, (r.left, r.top, r.right, r.bottom))
        };
        let exe = if own || !visible {
            prev.filter(|p| p.pid == pid).map(|p| p.exe.clone()).unwrap_or_default()
        } else {
            exe_of(pid)
        };
        Some(WinInfo {
            hwnd: h,
            pid,
            own,
            rect,
            monitor: MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST).0 as isize,
            visible,
            cloaked: cloak,
            minimized: IsIconic(hwnd).as_bool(),
            title,
            class,
            exe,
            ex_style: GetWindowLongW(hwnd, GWL_EXSTYLE) as u32,
        })
    }

    /// The overlap rect of candidate `h` (owner and title already checked by the store), from
    /// what can change without a hooked event, read now: visible, minimised, style, cloaked, frame.
    /// The same reads the watcher's EnumWindows pass made per window.
    pub(super) fn live_overlap_rect(h: isize) -> Option<Rect> {
        let hwnd = HWND(h as *mut _);
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
                return None;
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if ex & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 || cloaked(hwnd) {
                return None;
            }
            frame(hwnd).filter(|r| big_enough(*r))
        }
    }

    unsafe extern "system" fn event_cb(
        _hook: HWINEVENTHOOK,
        event: u32,
        hwnd: HWND,
        id_object: i32,
        id_child: i32,
        _thread: u32,
        _time: u32,
    ) {
        // A panic must not cross into Windows (docs/FAILSAFE.md §3).
        crate::failsafe::guard::ffi_guard("window_store.event_cb", (), || {
            on_event(RawEvent { event, hwnd: hwnd.0 as isize, id_object, id_child })
        })
    }

    unsafe fn on_event(ev: RawEvent) {
        bump(Counter::WindowStore);
        let Some(kind) = Kind::from_event(ev.event) else { return };
        // Parked watcher: the first move of anything wakes it, then the one-shot hook comes out.
        if kind == Kind::Location && LOC_WANT.load(Ordering::SeqCst) & LOC_WAKE != 0 {
            LOC_WANT.fetch_and(!LOC_WAKE, Ordering::SeqCst);
            sync_hooks(false);
            crate::app::watcher::nudge();
        }
        let dropped = ev.id_object != OBJID_WINDOW || ev.hwnd == 0;
        heard(kind, ev, dropped);
        if dropped {
            return;
        }
        // The location hook can be in for the watcher alone: the tiler only hears them while it
        // asked for them.
        if kind != Kind::Location || LOC_WANT.load(Ordering::SeqCst) & LOC_TILER != 0 {
            dispatch(kind, ev);
        }
        // Read outside the store's lock: readers never wait on these calls.
        let prev = {
            let s = lock();
            if kind == Kind::Location && !s.contains(ev.hwnd) {
                return;
            }
            s.get(ev.hwnd).cloned()
        };
        let root = kind == Kind::Destroy || GetAncestor(HWND(ev.hwnd as *mut _), GA_ROOT).0 as isize == ev.hwnd;
        let info = if kind != Kind::Destroy && root { read_info(ev.hwnd, prev.as_ref(), Some(kind)) } else { None };
        let changed = {
            let mut s = lock();
            apply_event(&mut s, ev, |_| root, move |_, _, _| info).map(|(c, _)| c).unwrap_or(false)
        };
        if changed && wakes_watcher(kind) {
            crate::app::watcher::nudge();
        }
    }

    /// Every top-level window, read now.
    unsafe fn enumerate() -> Vec<isize> {
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            crate::failsafe::guard::ffi_guard("window_store.enum_cb", BOOL(1), || {
                let out = &mut *(lparam.0 as *mut Vec<isize>);
                out.push(hwnd.0 as isize);
                BOOL(1)
            })
        }
        let mut out: Vec<isize> = Vec::new();
        let _ = EnumWindows(Some(cb), LPARAM(&mut out as *mut Vec<isize> as isize));
        out
    }

    /// Re-reads every window and replaces the store (a missed event is put right here).
    unsafe fn reconcile() {
        let hwnds = enumerate();
        let prev: HashMap<isize, WinInfo> = {
            let s = lock();
            hwnds.iter().filter_map(|h| s.get(*h).map(|w| (*h, w.clone()))).collect()
        };
        let list: Vec<WinInfo> = hwnds.iter().filter_map(|h| read_info(*h, prev.get(h), None)).collect();
        let live_pids: std::collections::HashSet<u32> = list.iter().map(|w| w.pid).collect();
        if let Ok(mut c) = exe_cache().lock() {
            c.retain(|pid, _| live_pids.contains(pid));
        }
        let fg = GetForegroundWindow().0 as isize;
        let changed = lock().replace_all(list, fg);
        if changed {
            crate::app::watcher::nudge();
        }
    }

    unsafe extern "system" fn hidden_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        crate::failsafe::guard::ffi_guard_else(
            "window_store.hidden_proc",
            || DefWindowProcW(hwnd, msg, wparam, lparam),
            || {
                bump(Counter::WindowStore);
                match msg {
                    WM_STORE_SYNC => {
                        apply_location_hook();
                        LRESULT(1)
                    }
                    WM_DISPLAYCHANGE | WM_DPICHANGED | WM_SETTINGCHANGE => {
                        DISPLAY_VERSION.fetch_add(1, Ordering::SeqCst);
                        crate::app::watcher::nudge();
                        if msg == WM_DISPLAYCHANGE {
                            crate::win_night_light::screens_changed();
                        }
                        DefWindowProcW(hwnd, msg, wparam, lparam)
                    }
                    // The PC woke up: the displays start again with Windows' own colours.
                    WM_POWERBROADCAST if wparam.0 == PBT_APMRESUMEAUTOMATIC as usize => {
                        crate::win_night_light::screens_changed();
                        LRESULT(1)
                    }
                    WM_TIMER if wparam.0 == RECONCILE_TIMER => {
                        reconcile();
                        LRESULT(0)
                    }
                    WM_TIMER if wparam.0 == PERF_TIMER => {
                        let resting = NAME_HOOK.load(Ordering::SeqCst) == 0;
                        let more = HEARD.with(|h| h.borrow_mut().line(resting, |pid| {
                            let exe = exe_of(pid);
                            exe.rsplit('\\').next().filter(|n| !n.is_empty()).map_or_else(|| format!("process {pid}"), str::to_string)
                        }));
                        crate::perf_counters::log_now(&more);
                        LRESULT(0)
                    }
                    WM_TIMER if wparam.0 == TITLES_TIMER => {
                        read_titles(hwnd);
                        LRESULT(0)
                    }
                    _ => DefWindowProcW(hwnd, msg, wparam, lparam),
                }
            },
        )
    }

    pub(super) fn start() {
        if STARTED.swap(true, Ordering::SeqCst) {
            return;
        }
        let _ = std::thread::Builder::new().name("lens-window-store".into()).spawn(|| unsafe { run() });
    }

    unsafe fn run() {
        let hinst = GetModuleHandleW(None).unwrap_or_default();
        let class: Vec<u16> = "LensWindowStore\0".encode_utf16().collect();
        let wc = WNDCLASSW {
            lpfnWndProc: Some(hidden_proc),
            hInstance: hinst.into(),
            lpszClassName: PCWSTR(class.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&wc);
        // A hidden top-level window, never shown: a message-only window would not hear the
        // display and work-area broadcasts.
        let hidden = CreateWindowExW(
            WS_EX_TOOLWINDOW,
            PCWSTR(class.as_ptr()),
            PCWSTR::null(),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            hinst,
            None,
        );

        let ranges: [(u32, u32); 5] = [
            (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
            (EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND),
            (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
            (EVENT_OBJECT_DESTROY, EVENT_OBJECT_HIDE),
            (EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED),
        ];
        let mut hooks: Vec<HWINEVENTHOOK> = Vec::new();
        for (lo, hi) in ranges {
            let hook = SetWinEventHook(lo, hi, None, Some(event_cb), 0, 0, WINEVENT_OUTOFCONTEXT);
            if !hook.is_invalid() {
                hooks.push(hook);
            }
        }
        if hooks.is_empty() {
            eprintln!("[Lens Events] SetWinEventHook failed; the window state falls back to polling.");
            return;
        }
        hook_names();
        crate::perf_counters::begin();
        reconcile();
        if let Ok(hidden) = hidden {
            HIDDEN.store(hidden.0 as isize, Ordering::SeqCst);
            SetTimer(hidden, RECONCILE_TIMER, RECONCILE_MS, None);
            SetTimer(hidden, PERF_TIMER, PERF_LOG_MS, None);
            RUNNING.store(true, Ordering::SeqCst);
            apply_location_hook();
        } else {
            eprintln!("[Lens Events] Window state: no hidden window; display changes use the timer.");
        }
        eprintln!("[Lens Events] Window state active ({} hooks, {} windows).", hooks.len() + 1, lock().len());

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        RUNNING.store(false, Ordering::SeqCst);
        for hook in hooks.into_iter().chain(Some(HWINEVENTHOOK(NAME_HOOK.swap(0, Ordering::SeqCst) as *mut _))) {
            let _ = UnhookWinEvent(hook);
        }
    }
}

#[cfg(test)]
#[path = "tests/window_store.rs"]
mod tests;
