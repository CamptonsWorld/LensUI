//! The input service: Lens's only low-level keyboard and mouse hooks.
//!
//! Before this module, six features (Win key / Alt+Tab, Alt+drag, the magic menu, voice
//! hold-to-talk, the selection bubble and pointer effects) each installed their own
//! `WH_KEYBOARD_LL` / `WH_MOUSE_LL` hook on their own thread, with their own watchdog and their own
//! idea of "a game is running". Now there is:
//!
//! * **one thread** (`lens-input`) that owns at most one keyboard hook and one mouse hook. A hook
//!   exists only while a feature that needs it has claimed it;
//! * **one dispatch order** per device (the tables in `rt`). A feature's handler returns `true`
//!   to swallow the event; the first swallow wins, exactly like a hook chain;
//! * **one pause signal** ([`paused`]): a fullscreen game, a presentation or an excluded
//!   (anti-cheat) process in front. While paused nothing is ever swallowed. Features marked
//!   `Skip` are not called at all; features marked `Observe` still see the event (they only track
//!   key state) and their answer is ignored. If only `Skip` features hold a claim, the hook is
//!   removed for as long as the pause lasts;
//! * **one watchdog** (`lens-input-watchdog`). It refreshes the pause signal, re-installs a hook
//!   Windows silently dropped, and recovers from a stalled handler: the stuck thread is
//!   abandoned, its hooks are removed (so input flows again at once), the feature that was
//!   running is benched for a minute and a fresh thread takes over. Drops and stalls are
//!   counted per hook: 3 in 10 minutes and that hook rests for 5 ([`HookDrops`]). After any of
//!   these, half-finished gestures are dropped, since events may have gone by unheard.
//!
//! Handlers must stay tiny: no blocking locks (use `try_lock`), no window work, no IPC. Anything
//! slow belongs on the feature's own worker thread.
//!
//! Adding a feature: add a [`Feature`] variant, write `fn(&KeyEvent) -> bool` and/or
//! `fn(&MouseEvent) -> bool` in the feature's module, add a row to the table(s) in `rt`, and
//! call [`claim_keyboard`] / [`claim_mouse`] while the feature is on.

#![allow(dead_code)]

use serde::Serialize;

/// Features that may claim input. The dispatch order is set by the tables in `rt`, not by this
/// enum; the discriminant is only an index.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(usize)]
pub enum Feature {
    /// Win key → Launcher, Alt+Tab → Overview (`win_keyhook`).
    Keyhook = 0,
    /// Alt+drag to move, Alt+right-drag to resize (`win_altdrag`).
    AltDrag = 1,
    /// The magic right-click gesture (`magic::win`).
    Magic = 2,
    /// Hold-to-talk on Right Ctrl / Right Alt (`voice::keyhold`).
    VoiceHold = 3,
    /// The Magic selection bar: "a selection just ended" and, while it shows, what closes it (`clip::uia`).
    ClipBubble = 4,
    /// Pointer effects: ripples, trails, key chips (`win_cursor_fx`).
    CursorFx = 5,
    /// Esc stops a running agent (`presence::esc`). Claimed only while a run is active; it
    /// observes and never swallows.
    AgentStop = 6,
    /// Magic Mouse: hold the left button, then drag to grab a region (`magic_waves::mouse_win`).
    /// Only the button-up after an armed hold is ever swallowed; short clicks always pass.
    MagicMouse = 7,
    /// Clicks outside an open flyout (Search, Quick Settings, Settings on the Dock) close it
    /// (`app::outside_click`). Claimed only while one is open; it observes and never swallows.
    FlyoutClick = 8,
    /// A click on the thing in the ring, while Lens shows somebody something (`pc::clicks`).
    /// Claimed only while a ring is up; it counts clicks and never swallows one.
    ShowMe = 9,
    /// "Watch me": what the person presses, for Lens to learn (`pc::win::watch`). Claimed only
    /// while the bar says that Lens is watching; it observes and never swallows, and which letter
    /// was typed never leaves its handler.
    WatchMe = 10,
}

pub const FEATURES: usize = 11;

impl Feature {
    pub const ALL: [Feature; FEATURES] = [
        Feature::Keyhook,
        Feature::AltDrag,
        Feature::Magic,
        Feature::VoiceHold,
        Feature::ClipBubble,
        Feature::CursorFx,
        Feature::AgentStop,
        Feature::MagicMouse,
        Feature::FlyoutClick,
        Feature::ShowMe,
        Feature::WatchMe,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Feature::Keyhook => "Win key and Alt+Tab",
            Feature::AltDrag => "Alt+drag",
            Feature::Magic => "Magic menu",
            Feature::VoiceHold => "Voice hold-to-talk",
            Feature::ClipBubble => "Selection bar",
            Feature::CursorFx => "Pointer effects",
            Feature::AgentStop => "Esc stops an agent",
            Feature::MagicMouse => "Magic Mouse",
            Feature::FlyoutClick => "Click outside a flyout",
            Feature::ShowMe => "Click on what Lens shows you",
            Feature::WatchMe => "Watch me",
        }
    }
}

pub const LLKHF_INJECTED: u32 = 0x10;
pub const LLKHF_UP: u32 = 0x80;
pub const LLMHF_INJECTED: u32 = 0x01;

/// One keyboard event, copied out of `KBDLLHOOKSTRUCT`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct KeyEvent {
    /// WM_KEYDOWN / WM_KEYUP / WM_SYSKEYDOWN / WM_SYSKEYUP.
    pub msg: u32,
    pub vk: u32,
    pub scan: u32,
    pub flags: u32,
    pub time: u32,
    pub extra: usize,
    /// The pause signal at the time of the event. A handler called with `paused` set is only
    /// observing: whatever it returns, the key is passed on.
    pub paused: bool,
}

impl KeyEvent {
    pub fn down(&self) -> bool {
        self.flags & LLKHF_UP == 0
    }
    pub fn injected(&self) -> bool {
        self.flags & LLKHF_INJECTED != 0
    }
}

/// One mouse event, copied out of `MSLLHOOKSTRUCT`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MouseEvent {
    /// WM_MOUSEMOVE, WM_LBUTTONDOWN, WM_MOUSEWHEEL, …
    pub msg: u32,
    pub x: i32,
    pub y: i32,
    pub mouse_data: u32,
    pub flags: u32,
    pub time: u32,
    pub extra: usize,
    pub paused: bool,
}

impl MouseEvent {
    pub fn injected(&self) -> bool {
        self.flags & LLMHF_INJECTED != 0
    }
}

pub type KeyHandler = fn(&KeyEvent) -> bool;
pub type MouseHandler = fn(&MouseEvent) -> bool;

/// What happens to a feature's handler while the pause signal is on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WhenPaused {
    /// Not called.
    Skip,
    /// Called so it can keep tracking key state; its answer is ignored.
    Observe,
}

/// One row of a dispatch table, as the hook procedure sees it for one event.
#[derive(Clone, Copy)]
pub struct Slot<E> {
    /// `None` when the feature has no claim right now (or is benched after a stall).
    pub handler: Option<fn(&E) -> bool>,
    pub when_paused: WhenPaused,
}

/// Runs the handlers in order and says whether the event is swallowed.
///
/// Guarantees (property-tested in `tests/input.rs`):
/// * no claimed handler → `false` (the event passes through untouched);
/// * `paused` → always `false`, and `Skip` handlers are not called;
/// * otherwise the first handler that returns `true` wins and later handlers are not called.
///
/// `on_enter(i)` is told which slot is about to run, so the watchdog knows whom to blame for a
/// stall.
pub fn dispatch<E>(slots: &[Slot<E>], ev: &E, paused: bool, mut on_enter: impl FnMut(usize)) -> bool {
    for (i, slot) in slots.iter().enumerate() {
        let Some(handler) = slot.handler else { continue };
        if paused && slot.when_paused == WhenPaused::Skip {
            continue;
        }
        on_enter(i);
        if handler(ev) && !paused {
            return true;
        }
    }
    false
}

/// Keys that always reach Windows, whatever a Lens feature asks: the ways out of a stuck desktop
/// and the sign-in / lock keys. `vk` is the key going down; the flags say which modifiers are
/// held. Alt+Tab is not on the list: the optional Lens Alt+Tab (off by default) takes it, and
/// has its own fall-back to Windows when the Lens page does not answer (win_keyhook).
pub fn protected_combo(vk: u32, ctrl: bool, alt: bool, shift: bool, win: bool) -> bool {
    const VK_TAB: u32 = 0x09;
    const VK_ESCAPE: u32 = 0x1B;
    const VK_DELETE: u32 = 0x2E;
    const VK_D: u32 = 0x44;
    const VK_L: u32 = 0x4C;
    const VK_F4: u32 = 0x73;
    match vk {
        VK_DELETE => ctrl && alt,                 // Ctrl+Alt+Del
        VK_ESCAPE => (ctrl && shift) || alt,      // Ctrl+Shift+Esc (Task Manager), Alt+Esc
        VK_F4 => alt,                             // Alt+F4 closes the window in front
        VK_L | VK_D | VK_TAB => win,              // Win+L lock, Win+D desktop, Win+Tab
        _ => false,
    }
}

/// Pure: may a key event a handler wants to swallow be swallowed? `protected` says whether the
/// combination is protected right now ([`protected_combo`]); it is only asked when it matters.
/// `forced`: protection already let this key's down through. Returns (swallow, forced from now
/// on). A protected key-down always passes and is remembered, and its key-up then passes too,
/// so no app is left with a key that went down and never came up.
pub fn protection_allows(down: bool, swallow: bool, forced: bool, protected: impl FnOnce() -> bool) -> (bool, bool) {
    if !down {
        return (swallow && !forced && !protected(), false);
    }
    if swallow && protected() {
        return (false, true);
    }
    (swallow, forced)
}

/// The same keys by name, for people (Settings › Help & Feedback › Safety) and for the test that
/// keeps the names and [`protected_combo`] in step: (label, key, [ctrl, alt, shift, win]).
pub const PROTECTED_KEYS: [(&str, u32, [bool; 4]); 7] = [
    ("Ctrl+Alt+Del", 0x2E, [true, true, false, false]),
    ("Ctrl+Shift+Esc", 0x1B, [true, false, true, false]),
    ("Alt+Esc", 0x1B, [false, true, false, false]),
    ("Alt+F4", 0x73, [false, true, false, false]),
    ("Win+L", 0x4C, [false, false, false, true]),
    ("Win+D", 0x44, [false, false, false, true]),
    ("Win+Tab", 0x09, [false, false, false, true]),
];

/// Does a device need its hook installed? Yes while any claimed feature would be called.
pub fn hook_wanted(claims: &[(bool, WhenPaused)], paused: bool) -> bool {
    claims.iter().any(|&(claimed, when)| claimed && (!paused || when == WhenPaused::Observe))
}

/// Pure: how long the person has left the keyboard and mouse alone, for the rests that only
/// make sense when nobody is using the PC (the moving wallpaper's idle rest).
///
/// `system_idle_ms` is Windows' last-input idle (`GetLastInputInfo`), which also counts other
/// input devices: a game controller plugged in by USB can report about 250 times a second while
/// it lies still (a DualShock 4 on CAMPTOP, 2026-12-12), and then Windows' number never grows
/// past a few milliseconds. `hooks_idle_ms` is the time since Lens's own keyboard and mouse hooks
/// last saw an event (`None` unless both hooks are in and have heard something): with it, only
/// the keyboard and mouse count. It can never be shorter than Windows' number for the same input,
/// so the longer of the two is taken.
pub fn person_idle_ms(system_idle_ms: u64, hooks_idle_ms: Option<u64>) -> u64 {
    hooks_idle_ms.map_or(system_idle_ms, |h| h.max(system_idle_ms))
}

/// The watchdog's guess that Windows silently dropped the keyboard hook, one look every 2 s:
/// Windows saw input, the pointer stayed put and neither hook heard a thing, three looks running.
/// Refreshing the hook is harmless, so the first guess acts at once. A device that is neither
/// keyboard nor mouse (a game controller) looks exactly like that forever, though, so after one
/// refresh that changed nothing the guess waits for the hooks to hear something again. Before
/// 0.7.3 a plugged-in controller made Lens re-install its keyboard hook every 6 s, all day.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct KeySilence {
    /// Quiet looks in a row.
    pub silent: u32,
    /// The hook was refreshed in this quiet spell and the hooks have heard nothing since.
    pub refreshed: bool,
}

impl KeySilence {
    /// One look. `quiet_input`: the keyboard hook is in, Windows saw input since the last look,
    /// the pointer did not move and neither hook heard an event. `hooks_heard`: either hook heard
    /// an event since the last look. True: refresh the keyboard hook now.
    pub fn look(&mut self, quiet_input: bool, hooks_heard: bool) -> bool {
        if hooks_heard {
            *self = Self::default();
            return false;
        }
        if !quiet_input {
            self.silent = 0;
            return false;
        }
        self.silent += 1;
        if self.silent >= 3 && !self.refreshed {
            self.silent = 0;
            self.refreshed = true;
            return true;
        }
        false
    }
}

/// How many times Windows may drop a hook inside [`HOOK_DROP_WINDOW_MS`] before Lens stops
/// putting it back for [`HOOK_REST_MS`]. The keyboard and the mouse hook each keep their own count.
pub const HOOK_DROPS_BEFORE_REST: usize = 3;
pub const HOOK_DROP_WINDOW_MS: u64 = 10 * 60_000;
pub const HOOK_REST_MS: u64 = 5 * 60_000;
/// The same numbers under the names PR 191 gave them, when only the mouse rested.
pub const MOUSE_DROPS_BEFORE_REST: usize = HOOK_DROPS_BEFORE_REST;
pub const MOUSE_DROP_WINDOW_MS: u64 = HOOK_DROP_WINDOW_MS;
pub const MOUSE_REST_MS: u64 = HOOK_REST_MS;

/// Windows drops a low-level hook that did not answer in time (LowLevelHooksTimeout), and every
/// pointer move or key press on the PC waited for it until then. Up to 0.7.4 Lens put the hook
/// straight back every time, so on a PC short of memory (DWM crashing, the page file full) the
/// pointer froze again and again: "the mouse can't move in some windows" (CAMPTOP, 2026-12-16,
/// 18 drops in two days). After [`HOOK_DROPS_BEFORE_REST`] drops in [`HOOK_DROP_WINDOW_MS`] the
/// hook rests for [`HOOK_REST_MS`]: the features that use it pause, and that device belongs to
/// Windows alone. A stalled hook thread counts as a drop too: Windows waited on it the same way.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HookDrops {
    /// `now_ms()` of each recent drop, oldest first.
    pub recent: Vec<u64>,
    /// The hook stays out until this `now_ms()`; 0 when it is not resting.
    pub rest_until: u64,
}

/// PR 191's name, from when only the mouse hook was counted.
pub type MouseDrops = HookDrops;

impl HookDrops {
    /// Windows dropped the hook at `now`. True: start resting now (don't put it back).
    pub fn dropped(&mut self, now: u64) -> bool {
        self.recent.retain(|&t| now.saturating_sub(t) < HOOK_DROP_WINDOW_MS);
        self.recent.push(now);
        if self.recent.len() >= HOOK_DROPS_BEFORE_REST {
            self.recent.clear();
            self.rest_until = now + HOOK_REST_MS;
            return true;
        }
        false
    }

    pub fn resting(&self, now: u64) -> bool {
        now < self.rest_until
    }
}

/// Was a keyboard refresh ([`KeySilence`]) a hook Windows really dropped? Only then does it count
/// toward a rest ([`HookDrops`]). [`KeySilence`] can't tell on its own: a game controller keeps
/// Windows' last-input time fresh with nobody at the keyboard (CAMPTOP has one plugged in, so
/// every pause in reading would have counted), and keys typed into an app running as
/// administrator never reach Lens's hook at all. So a refresh counts only when, in the quiet
/// spell before it, Windows' own key state showed a key going down that the hook never heard,
/// and at the next look the refreshed hook hears keys again.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct KeyDropCheck {
    /// In this quiet spell a key went down that the keyboard hook didn't hear.
    pub unheard_key: bool,
    /// The hook was refreshed after such a spell; the next look decides.
    pub refreshed: bool,
}

impl KeyDropCheck {
    /// One look, alongside [`KeySilence::look`]. `quiet_input`: the same quiet look KeySilence
    /// got. `key_went_down`: Windows' key state shows a key down that was up at the last look.
    /// `keys_heard`: the keyboard hook heard a key since the last look. `refreshing`: KeySilence
    /// asked for a refresh at this look. True: count a keyboard drop now.
    pub fn look(&mut self, quiet_input: bool, key_went_down: bool, keys_heard: bool, refreshing: bool) -> bool {
        let confirmed = self.refreshed && keys_heard;
        self.refreshed = false;
        self.unheard_key = quiet_input && (self.unheard_key || key_went_down);
        if refreshing {
            self.refreshed = self.unheard_key;
            self.unheard_key = false;
        }
        confirmed
    }
}

/// Which hooks a stalled hook thread counts against ([`HookDrops`]): (mouse, keyboard). Every
/// stall is a stretch where Windows waited on Lens, like a drop. With a handler running, the
/// hook whose event it was handling; with none (`culprit_running` false), the whole thread was
/// starved (paged out, a PC short of memory), so both.
pub fn stall_counts_against(culprit_running: bool, mouse_event: bool) -> (bool, bool) {
    if !culprit_running {
        return (true, true);
    }
    (mouse_event, !mouse_event)
}

/// A handler has been inside the hook procedure for this long: Windows has already given up on
/// the event (LowLevelHooksTimeout), so the thread is abandoned and replaced.
pub const STALL_MS: u64 = 400;
/// How long the feature that stalled is left out of dispatch afterwards.
pub const BENCH_MS: u64 = 60_000;

/// What Settings › Help & Feedback and the Tester Hub show.
#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct InputStatus {
    /// Features holding a keyboard claim.
    pub keyboard: Vec<String>,
    /// Features holding a mouse claim.
    pub mouse: Vec<String>,
    pub keyboard_hook: bool,
    pub mouse_hook: bool,
    /// A fullscreen game, presentation or excluded process is in front: nothing is swallowed.
    pub paused: bool,
    /// Times the watchdog re-installed a hook Windows had dropped.
    pub reinstalls: u32,
    /// Times a stalled handler made the watchdog replace the hook thread.
    pub stalls: u32,
    /// Features benched after a stall (they return on their own after a minute).
    pub benched: Vec<String>,
    pub last_problem: String,
}

#[cfg(windows)]
mod rt {
    use super::*;
    use std::cell::Cell;
    use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU32, AtomicU64, AtomicUsize, Ordering};
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Threading::{
        GetCurrentThread, GetCurrentThreadId, GetProcessIdOfThread, OpenProcess, OpenThread,
        QueryFullProcessImageNameW, SetThreadPriority, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
        THREAD_PRIORITY_NORMAL, THREAD_PRIORITY_TIME_CRITICAL, THREAD_QUERY_LIMITED_INFORMATION,
        THREAD_SET_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetClassNameW, GetCursorPos, GetForegroundWindow,
        GetMessageW, GetWindowRect, GetWindowThreadProcessId, PostThreadMessageW,
        SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, HHOOK, MSG, WH_KEYBOARD_LL,
        WH_MOUSE_LL, WM_APP, WM_QUIT,
    };

    /// Keyboard dispatch order. Only the Win key / Alt+Tab machine swallows keys, plus the
    /// selection bar's Esc while the bar is on screen.
    const KEY_TABLE: [(Feature, KeyHandler, WhenPaused); 6] = [
        // First, so it sees Esc whatever the others do. It observes only, also while paused:
        // a run must be stoppable with a fullscreen app in front.
        (Feature::AgentStop, crate::presence::esc::input_key, WhenPaused::Observe),
        // The selection bar, claimed only while it shows: Esc hides it (and is the one key it
        // swallows); any other key hides it and goes on to the app.
        (Feature::ClipBubble, crate::clip::uia::input_key, WhenPaused::Skip),
        (Feature::Keyhook, crate::win_keyhook::input_key, WhenPaused::Observe),
        (Feature::VoiceHold, crate::voice::keyhold::input_key, WhenPaused::Observe),
        (Feature::CursorFx, crate::win_cursor_fx::input_key, WhenPaused::Skip),
        // Last: what a feature above has swallowed never reached the app, so it is no step.
        (Feature::WatchMe, crate::pc::win::watch::input_key, WhenPaused::Skip),
    ];

    /// Mouse dispatch order: the two features that can swallow a click first, observers after.
    const MOUSE_TABLE: [(Feature, MouseHandler, WhenPaused); 8] = [
        (Feature::AltDrag, crate::win_altdrag::input_mouse, WhenPaused::Skip),
        (Feature::Magic, crate::magic::win::input_mouse, WhenPaused::Skip),
        (Feature::MagicMouse, crate::magic_waves::mouse_win::input_mouse, WhenPaused::Skip),
        (Feature::ClipBubble, crate::clip::uia::input_mouse, WhenPaused::Skip),
        (Feature::CursorFx, crate::win_cursor_fx::input_mouse, WhenPaused::Skip),
        // Last: they only count presses, after every feature that may swallow one has had it.
        (Feature::FlyoutClick, crate::app::outside_click::input_mouse, WhenPaused::Skip),
        (Feature::ShowMe, crate::pc::win::point::input_mouse, WhenPaused::Skip),
        (Feature::WatchMe, crate::pc::win::watch::input_mouse, WhenPaused::Skip),
    ];

    /// Told when the pause signal turns on, so a half-finished gesture is dropped.
    const ON_PAUSE: [(Feature, fn()); 3] = [
        (Feature::AltDrag, crate::win_altdrag::input_paused),
        (Feature::Magic, crate::magic::win::input_paused),
        (Feature::MagicMouse, crate::magic_waves::mouse_win::input_paused),
    ];

    /// Told when events may have gone by unheard: a hook was dropped, reinstalled or rested, or
    /// its thread was replaced after a stall. A button-up or key-up Lens never heard must not
    /// leave a gesture half done (an Alt+drag window following a pointer with no button held,
    /// the Magic menu opening after the button is already up, Alt "held" for ever). The
    /// keyboard machine is told too; on a pause it keeps tracking keys itself.
    const ON_GAP: [(Feature, fn()); 6] = [
        (Feature::AltDrag, crate::win_altdrag::input_paused),
        (Feature::Magic, crate::magic::win::input_paused),
        (Feature::MagicMouse, crate::magic_waves::mouse_win::input_paused),
        (Feature::Keyhook, crate::win_keyhook::input_gap),
        (Feature::VoiceHold, crate::voice::keyhold::input_gap),
        (Feature::WatchMe, crate::pc::win::watch::input_gap),
    ];

    const WM_INPUT_SYNC: u32 = WM_APP + 0x51;
    const WM_INPUT_REINSTALL: u32 = WM_APP + 0x52;

    #[repr(C)]
    struct RawKbd {
        vk_code: u32,
        scan_code: u32,
        flags: u32,
        time: u32,
        extra: usize,
    }

    #[repr(C)]
    struct RawMouse {
        pt: POINT,
        mouse_data: u32,
        flags: u32,
        time: u32,
        extra: usize,
    }

    #[allow(clippy::declare_interior_mutable_const)]
    const OFF: AtomicBool = AtomicBool::new(false);
    #[allow(clippy::declare_interior_mutable_const)]
    const ZERO64: AtomicU64 = AtomicU64::new(0);

    static KEY_CLAIMED: [AtomicBool; FEATURES] = [OFF; FEATURES];
    static MOUSE_CLAIMED: [AtomicBool; FEATURES] = [OFF; FEATURES];
    /// `now_ms()` until which a feature is left out of dispatch after a stall.
    static BENCHED_UNTIL: [AtomicU64; FEATURES] = [ZERO64; FEATURES];

    static PAUSED: AtomicBool = AtomicBool::new(false);
    static STARTED: AtomicBool = AtomicBool::new(false);
    /// The watchdog sleeps while nothing claims input and no hook is in; a claim wakes it.
    static WATCH_WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
    /// Bumped whenever the hook thread is replaced; a thread whose own number differs is retired.
    static GENERATION: AtomicU32 = AtomicU32::new(1);
    static THREAD_ID: AtomicU32 = AtomicU32::new(0);
    static KEY_HOOK: AtomicIsize = AtomicIsize::new(0);
    static MOUSE_HOOK: AtomicIsize = AtomicIsize::new(0);
    static KEY_EVENTS: AtomicU64 = AtomicU64::new(0);
    static MOUSE_EVENTS: AtomicU64 = AtomicU64::new(0);
    /// `now_ms()` of the last key or mouse event either hook heard; 0 before the first.
    static LAST_HOOK_INPUT: AtomicU64 = AtomicU64::new(0);
    /// `now_ms()` when the hook procedure started running handlers; 0 while it is not.
    static IN_PROC_SINCE: AtomicU64 = AtomicU64::new(0);
    /// Feature index + 1 of the handler that is running; 0 for none.
    static IN_PROC_FEATURE: AtomicUsize = AtomicUsize::new(0);
    /// The event being handled is a mouse event (else a key).
    static IN_PROC_MOUSE: AtomicBool = AtomicBool::new(false);
    static REINSTALLS: AtomicU32 = AtomicU32::new(0);
    static STALLS: AtomicU32 = AtomicU32::new(0);
    /// `now_ms()` until which the mouse hook rests after Windows dropped it again and again
    /// ([`HookDrops`]); 0 when it is not resting.
    static MOUSE_REST_UNTIL: AtomicU64 = AtomicU64::new(0);
    /// The same for the keyboard hook.
    static KEY_REST_UNTIL: AtomicU64 = AtomicU64::new(0);
    /// Key-downs a handler wanted to swallow but protection passed on (one bit per virtual key):
    /// their key-ups pass too, so no app sees a key go down and never come up.
    static FORCED_DOWN: [AtomicU64; 4] = [ZERO64; 4];
    static PROBLEM: OnceLock<Mutex<String>> = OnceLock::new();
    static EPOCH: OnceLock<Instant> = OnceLock::new();

    thread_local! {
        static MY_GENERATION: Cell<u32> = const { Cell::new(0) };
    }

    /// Milliseconds since the service first ran, never 0.
    fn now_ms() -> u64 {
        EPOCH.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1
    }

    fn set_problem(s: &str) {
        if let Ok(mut p) = PROBLEM.get_or_init(|| Mutex::new(String::new())).lock() {
            *p = s.to_string();
        }
        if !s.is_empty() {
            eprintln!("[Lens Input] {}", s);
        }
    }

    fn benched(f: Feature, now: u64) -> bool {
        BENCHED_UNTIL[f as usize].load(Ordering::Relaxed) > now
    }

    fn key_slots(now: u64) -> [Slot<KeyEvent>; 6] {
        KEY_TABLE.map(|(f, handler, when_paused)| Slot {
            handler: (KEY_CLAIMED[f as usize].load(Ordering::Relaxed) && !benched(f, now)).then_some(handler),
            when_paused,
        })
    }

    fn mouse_slots(now: u64) -> [Slot<MouseEvent>; 8] {
        MOUSE_TABLE.map(|(f, handler, when_paused)| Slot {
            handler: (MOUSE_CLAIMED[f as usize].load(Ordering::Relaxed) && !benched(f, now)).then_some(handler),
            when_paused,
        })
    }

    fn current_thread_is_live() -> bool {
        MY_GENERATION.with(|g| g.get()) == GENERATION.load(Ordering::Relaxed)
    }

    /// A handler panicked inside a hook procedure. The panic was caught at the guard, the event
    /// goes on to the next hook, and the feature that was running sits out for a minute, the
    /// same as a handler that stalled.
    fn bench_after_panic() {
        let culprit = IN_PROC_FEATURE.swap(0, Ordering::Relaxed);
        IN_PROC_SINCE.store(0, Ordering::Relaxed);
        match Feature::ALL.get(culprit.wrapping_sub(1)) {
            Some(&f) if culprit != 0 => {
                BENCHED_UNTIL[f as usize].store(now_ms() + BENCH_MS, Ordering::SeqCst);
                set_problem(&format!(
                    "{} hit an error while handling a key or mouse event, so Lens switched it off for a minute. Nothing was blocked.",
                    f.name()
                ));
            }
            _ => set_problem("Input handling hit an error; the event was passed on. Nothing was blocked."),
        }
    }

    unsafe extern "system" fn key_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        // No panic may cross into Windows from here: it would take the whole process down with
        // the keyboard hook installed.
        let swallow = crate::failsafe::guard::ffi_guard_else(
            "input.key_proc",
            || {
                bench_after_panic();
                false
            },
            || key_event(code, wparam, lparam),
        );
        if swallow {
            return LRESULT(1);
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    /// [`super::protected_combo`] for a key going down now, with the real modifier state.
    /// `alt_is_lens`: Alt is held for Lens's own Alt+Tab, so it doesn't make a protected combo.
    unsafe fn protected_now(vk: u32, alt_is_lens: bool) -> bool {
        use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
        let held = |k: i32| (GetAsyncKeyState(k) as u16 & 0x8000) != 0;
        super::protected_combo(vk, held(0x11), held(0x12) && !alt_is_lens, held(0x10), held(0x5B) || held(0x5C))
    }

    /// Sign-in, lock and "get me out" keys always pass, whatever a handler said. A key-down
    /// that protection let through passes its key-up too: a handler that swallowed only the up
    /// left the app with a key that went down and never came up. One exception: Esc while
    /// Lens's own Alt+Tab is cycling. Lens holds that Alt, and passing the Esc that cancels it
    /// made Windows run Alt+Esc as well, which sent the window in front to the back. Only the
    /// Alt is discounted, so Ctrl+Shift+Esc still always reaches Windows.
    /// `lens_alt_tab`: the Win key and Alt+Tab handler ran for this key and was cycling.
    unsafe fn swallow_allowed(ev: &KeyEvent, swallow: bool, lens_alt_tab: bool) -> bool {
        const VK_ESCAPE: u32 = 0x1B;
        let i = (ev.vk & 0xFF) as usize;
        let (word, bit) = (&FORCED_DOWN[i / 64], 1u64 << (i % 64));
        let forced = word.load(Ordering::Relaxed) & bit != 0;
        let alt_is_lens = ev.down() && ev.vk == VK_ESCAPE && lens_alt_tab;
        let (swallow, forced_now) =
            super::protection_allows(ev.down(), swallow, forced, || protected_now(ev.vk, alt_is_lens));
        if forced_now != forced {
            if forced_now {
                word.fetch_or(bit, Ordering::Relaxed);
            } else {
                word.fetch_and(!bit, Ordering::Relaxed);
            }
        }
        swallow
    }

    /// The keyboard hook's work. True when a handler swallowed the event.
    unsafe fn key_event(code: i32, wparam: WPARAM, lparam: LPARAM) -> bool {
        if code >= 0 && lparam.0 != 0 && current_thread_is_live() {
            KEY_EVENTS.fetch_add(1, Ordering::Relaxed);
            let k = &*(lparam.0 as *const RawKbd);
            let paused = PAUSED.load(Ordering::Relaxed);
            let ev = KeyEvent {
                msg: wparam.0 as u32,
                vk: k.vk_code,
                scan: k.scan_code,
                flags: k.flags,
                time: k.time,
                extra: k.extra,
                paused,
            };
            let now = now_ms();
            LAST_HOOK_INPUT.store(now, Ordering::Relaxed);
            let slots = key_slots(now);
            IN_PROC_MOUSE.store(false, Ordering::Relaxed);
            IN_PROC_SINCE.store(now, Ordering::Relaxed);
            let mut keyhook_ran = false;
            let swallow = dispatch(&slots, &ev, paused, |i| {
                keyhook_ran |= KEY_TABLE[i].0 == Feature::Keyhook;
                IN_PROC_FEATURE.store(KEY_TABLE[i].0 as usize + 1, Ordering::Relaxed)
            });
            let lens_alt_tab = keyhook_ran && crate::win_keyhook::was_cycling();
            let swallow = swallow_allowed(&ev, swallow, lens_alt_tab);
            if current_thread_is_live() {
                IN_PROC_FEATURE.store(0, Ordering::Relaxed);
                IN_PROC_SINCE.store(0, Ordering::Relaxed);
                return swallow;
            }
        }
        false
    }

    unsafe extern "system" fn mouse_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        let swallow = crate::failsafe::guard::ffi_guard_else(
            "input.mouse_proc",
            || {
                bench_after_panic();
                false
            },
            || mouse_event(code, wparam, lparam),
        );
        if swallow {
            return LRESULT(1);
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    /// The mouse hook's work. True when a handler swallowed the event.
    unsafe fn mouse_event(code: i32, wparam: WPARAM, lparam: LPARAM) -> bool {
        if code >= 0 && lparam.0 != 0 && current_thread_is_live() {
            MOUSE_EVENTS.fetch_add(1, Ordering::Relaxed);
            let m = &*(lparam.0 as *const RawMouse);
            let paused = PAUSED.load(Ordering::Relaxed);
            let ev = MouseEvent {
                msg: wparam.0 as u32,
                x: m.pt.x,
                y: m.pt.y,
                mouse_data: m.mouse_data,
                flags: m.flags,
                time: m.time,
                extra: m.extra,
                paused,
            };
            let now = now_ms();
            LAST_HOOK_INPUT.store(now, Ordering::Relaxed);
            let slots = mouse_slots(now);
            IN_PROC_MOUSE.store(true, Ordering::Relaxed);
            IN_PROC_SINCE.store(now, Ordering::Relaxed);
            let swallow = dispatch(&slots, &ev, paused, |i| {
                IN_PROC_FEATURE.store(MOUSE_TABLE[i].0 as usize + 1, Ordering::Relaxed)
            });
            if current_thread_is_live() {
                IN_PROC_FEATURE.store(0, Ordering::Relaxed);
                IN_PROC_SINCE.store(0, Ordering::Relaxed);
                return swallow;
            }
        }
        false
    }

    fn key_hook_wanted(paused: bool) -> bool {
        if now_ms() < KEY_REST_UNTIL.load(Ordering::SeqCst) {
            return false;
        }
        let claims = KEY_TABLE.map(|(f, _, when)| (KEY_CLAIMED[f as usize].load(Ordering::SeqCst), when));
        hook_wanted(&claims, paused)
    }

    fn mouse_hook_wanted(paused: bool) -> bool {
        if now_ms() < MOUSE_REST_UNTIL.load(Ordering::SeqCst) {
            return false;
        }
        let claims = MOUSE_TABLE.map(|(f, _, when)| (MOUSE_CLAIMED[f as usize].load(Ordering::SeqCst), when));
        hook_wanted(&claims, paused)
    }

    fn any_claim() -> bool {
        Feature::ALL.iter().any(|&f| {
            KEY_CLAIMED[f as usize].load(Ordering::SeqCst) || MOUSE_CLAIMED[f as usize].load(Ordering::SeqCst)
        })
    }

    unsafe fn unhook(slot: &AtomicIsize) {
        let h = slot.swap(0, Ordering::SeqCst);
        if h != 0 {
            let _ = UnhookWindowsHookEx(HHOOK(h as *mut _));
        }
    }

    /// Installs or removes each hook so it matches what the claims ask for. Hook thread only:
    /// a low-level hook is serviced by the message loop of the thread that installed it.
    unsafe fn sync_hooks() {
        let paused = PAUSED.load(Ordering::SeqCst);
        let hmod = GetModuleHandleW(windows::core::PCWSTR::null()).unwrap_or_default();
        if key_hook_wanted(paused) {
            if KEY_HOOK.load(Ordering::SeqCst) == 0 {
                match SetWindowsHookExW(WH_KEYBOARD_LL, Some(key_proc), hmod, 0) {
                    Ok(h) => KEY_HOOK.store(h.0 as isize, Ordering::SeqCst),
                    Err(e) => set_problem(&format!("Could not watch the keyboard: {:?}", e)),
                }
            }
        } else {
            unhook(&KEY_HOOK);
        }
        if mouse_hook_wanted(paused) {
            if MOUSE_HOOK.load(Ordering::SeqCst) == 0 {
                match SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), hmod, 0) {
                    Ok(h) => MOUSE_HOOK.store(h.0 as isize, Ordering::SeqCst),
                    Err(e) => set_problem(&format!("Could not watch the mouse: {:?}", e)),
                }
            }
        } else {
            unhook(&MOUSE_HOOK);
        }
    }

    fn spawn_hook_thread(generation: u32) {
        let _ = std::thread::Builder::new().name("lens-input".into()).spawn(move || unsafe {
            MY_GENERATION.with(|g| g.set(generation));
            if GENERATION.load(Ordering::SeqCst) != generation {
                return;
            }
            // Every key press and pointer move on the PC waits for this thread's hook procedures.
            // It sleeps in GetMessageW, so a top priority costs nothing at rest, and under load
            // (a build, a game, a PC short of memory) it still answers before Windows gives up
            // on the hook and the pointer stutters.
            let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
            THREAD_ID.store(GetCurrentThreadId(), Ordering::SeqCst);
            sync_hooks();
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
                if GENERATION.load(Ordering::SeqCst) != generation {
                    break;
                }
                if msg.hwnd.0.is_null() && msg.message == WM_INPUT_SYNC {
                    sync_hooks();
                    continue;
                }
                if msg.hwnd.0.is_null() && msg.message == WM_INPUT_REINSTALL {
                    unhook(&KEY_HOOK);
                    unhook(&MOUSE_HOOK);
                    sync_hooks();
                    continue;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            // A retired thread leaves the shared slots alone: its successor owns them now.
            if GENERATION.load(Ordering::SeqCst) == generation {
                unhook(&KEY_HOOK);
                unhook(&MOUSE_HOOK);
                THREAD_ID.store(0, Ordering::SeqCst);
            }
        });
    }

    fn post(msg: u32) {
        let tid = THREAD_ID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                let _ = PostThreadMessageW(tid, msg, WPARAM(0), LPARAM(0));
            }
        }
    }

    /// A fullscreen game, a presentation or an excluded (anti-cheat) process is in front.
    fn foreground_blocks_input() -> bool {
        unsafe {
            if let Ok(state) = SHQueryUserNotificationState() {
                if state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE {
                    return true;
                }
                // QUNS_BUSY is "a window covers the whole screen". With the Windows taskbar hidden
                // (which Lens can do) every maximised window does, so a maximised window is not a
                // fullscreen app here; a borderless fullscreen one still is.
                if state == QUNS_BUSY {
                    let fg = GetForegroundWindow();
                    if fg.0.is_null() || !windows::Win32::UI::WindowsAndMessaging::IsZoomed(fg).as_bool() {
                        return true;
                    }
                }
            }
            let fg = GetForegroundWindow();
            if fg.0.is_null() {
                return false;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid == std::process::id() || pid == 0 {
                return false;
            }
            let mut cls = [0u16; 64];
            let n = GetClassNameW(fg, &mut cls);
            let class = String::from_utf16_lossy(&cls[..n.max(0) as usize]);
            if matches!(
                class.as_str(),
                "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            ) {
                return false;
            }
            if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                let mut buf = [0u16; 512];
                let mut len = buf.len() as u32;
                let ok = QueryFullProcessImageNameW(
                    h,
                    PROCESS_NAME_WIN32,
                    windows::core::PWSTR(buf.as_mut_ptr()),
                    &mut len,
                )
                .is_ok();
                let _ = CloseHandle(h);
                if ok
                    && crate::win_keyhook::is_excluded_process(&String::from_utf16_lossy(
                        &buf[..len as usize],
                    ))
                {
                    return true;
                }
            }
            // A maximised window is not a fullscreen app. With the Windows taskbar hidden (which
            // Lens can do) its rectangle covers the whole monitor, and treating it as fullscreen
            // paused every hook (the selection bar among them) in any maximised app.
            if windows::Win32::UI::WindowsAndMessaging::IsZoomed(fg).as_bool() {
                return false;
            }
            let mut wr = RECT::default();
            if GetWindowRect(fg, &mut wr).is_err() {
                return false;
            }
            let hmon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
                return false;
            }
            let m = mi.rcMonitor;
            crate::win_keyhook::covers_monitor(
                (wr.left, wr.top, wr.right, wr.bottom),
                (m.left, m.top, m.right, m.bottom),
            )
        }
    }

    fn last_input_tick() -> u32 {
        let mut li = LASTINPUTINFO {
            cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        unsafe {
            if GetLastInputInfo(&mut li).as_bool() {
                li.dwTime
            } else {
                0
            }
        }
    }

    /// Drop every half-finished gesture ([`ON_GAP`]). Watchdog thread; each handler only uses
    /// `try_lock`, so this never waits on the hook thread.
    fn reset_gestures() {
        for (f, on_gap) in ON_GAP {
            if MOUSE_CLAIMED[f as usize].load(Ordering::SeqCst) || KEY_CLAIMED[f as usize].load(Ordering::SeqCst) {
                on_gap();
            }
        }
    }

    /// A hook reached its limit of drops ([`HookDrops`]): leave that device to Windows until
    /// `until`. The next sync removes the hook, and `key_hook_wanted` / `mouse_hook_wanted` keep
    /// it out until then.
    fn start_rest(keyboard: bool, until: u64) {
        if keyboard {
            KEY_REST_UNTIL.store(until, Ordering::SeqCst);
            set_problem(
                "Lens answered key presses too slowly 3 times in 10 minutes, so it's leaving the keyboard to Windows for 5 minutes. Until then the Win key and Alt+Tab work the Windows way, and hold-to-talk is off.",
            );
        } else {
            MOUSE_REST_UNTIL.store(until, Ordering::SeqCst);
            set_problem(
                "Lens answered the mouse too slowly 3 times in 10 minutes, so it's leaving the mouse to Windows for 5 minutes. Alt+drag and the Magic menu wait until then.",
            );
        }
    }

    /// The keys people type with, as Windows' own key state has them (a dropped hook doesn't
    /// touch it), one bit each: Backspace, Enter, Space, digits and letters. Not Esc: reading a
    /// key clears its "pressed since the last read" bit, which `presence::esc` uses to stop an
    /// agent. Not the modifiers either.
    fn typing_keys_down() -> u64 {
        use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
        let keys = [0x08, 0x0D, 0x20].into_iter().chain(0x30..=0x39).chain(0x41..=0x5A);
        keys.enumerate()
            .filter(|&(_, vk)| unsafe { GetAsyncKeyState(vk) } as u16 & 0x8000 != 0)
            .fold(0u64, |set, (i, _)| set | (1 << i))
    }

    /// The stuck thread was raised to top priority for its hooks. If its handler is spinning
    /// rather than waiting, at that priority it would starve a core for every normal thread on
    /// the PC (other apps' too) until it returns, so it goes back to normal.
    unsafe fn lower_abandoned_thread(tid: u32) {
        let access = THREAD_SET_LIMITED_INFORMATION | THREAD_QUERY_LIMITED_INFORMATION;
        if let Ok(h) = OpenThread(access, false, tid) {
            // Only while the id is still one of Lens's threads (it may have ended just now).
            if GetProcessIdOfThread(h) == std::process::id() {
                let _ = SetThreadPriority(h, THREAD_PRIORITY_NORMAL);
            }
            let _ = CloseHandle(h);
        }
    }

    /// A handler has not returned for `STALL_MS`. Windows has already passed the event on; get
    /// out of its way: remove the hooks from here, bench the feature that was running, retire the
    /// stuck thread and start a fresh one. The stall counts as a drop ([`HookDrops`]), so a PC
    /// that keeps starving the hook thread gets a rest instead of stall, restart, stall.
    fn recover_from_stall(mouse_drops: &mut HookDrops, key_drops: &mut HookDrops) {
        let culprit = IN_PROC_FEATURE.swap(0, Ordering::SeqCst);
        let mouse_event = IN_PROC_MOUSE.load(Ordering::SeqCst);
        IN_PROC_SINCE.store(0, Ordering::SeqCst);
        let old_tid = THREAD_ID.swap(0, Ordering::SeqCst);
        let generation = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
        unsafe {
            unhook(&KEY_HOOK);
            unhook(&MOUSE_HOOK);
            if old_tid != 0 {
                lower_abandoned_thread(old_tid);
                // Read once the stuck handler returns; the thread then ends itself.
                let _ = PostThreadMessageW(old_tid, WM_QUIT, WPARAM(0), LPARAM(0));
            }
        }
        STALLS.fetch_add(1, Ordering::Relaxed);
        match Feature::ALL.get(culprit.wrapping_sub(1)) {
            Some(&f) if culprit != 0 => {
                BENCHED_UNTIL[f as usize].store(now_ms() + BENCH_MS, Ordering::SeqCst);
                set_problem(&format!(
                    "{} took too long to answer a key or mouse event, so Lens switched it off for a minute and restarted input handling. Nothing was blocked.",
                    f.name()
                ));
            }
            _ => set_problem("Input handling stopped answering; Lens restarted it. Nothing was blocked."),
        }
        let now = now_ms();
        let (mouse, keys) = super::stall_counts_against(culprit != 0, mouse_event);
        if mouse && mouse_drops.dropped(now) {
            start_rest(false, mouse_drops.rest_until);
        }
        if keys && key_drops.dropped(now) {
            start_rest(true, key_drops.rest_until);
        }
        reset_gestures();
        // A resting hook is left out by the new thread's first sync.
        if any_claim() {
            spawn_hook_thread(generation);
        }
    }

    fn start_watchdog() {
        let _ = std::thread::Builder::new().name("lens-input-watchdog".into()).spawn(|| {
            let mut tick: u64 = 0;
            let mut last_pt = POINT::default();
            let mut last_input = 0u32;
            let mut last_key = 0u64;
            let mut last_mouse = 0u64;
            let mut mouse_silent = 0u32;
            let mut key_silence = KeySilence::default();
            let mut key_check = KeyDropCheck::default();
            let mut last_typed = 0u64;
            let mut mouse_drops = HookDrops::default();
            let mut key_drops = HookDrops::default();
            WATCH_WAKE.register();
            loop {
                while !any_claim()
                    && KEY_HOOK.load(Ordering::SeqCst) == 0
                    && MOUSE_HOOK.load(Ordering::SeqCst) == 0
                    && IN_PROC_SINCE.load(Ordering::SeqCst) == 0
                {
                    PAUSED.store(false, Ordering::SeqCst);
                    crate::wake::park();
                }
                std::thread::sleep(Duration::from_millis(250));
                tick = tick.wrapping_add(1);
                let any = any_claim();

                // 1. The pause signal, and dropping half-finished gestures when it turns on.
                let paused_now = any && foreground_blocks_input();
                let was_paused = PAUSED.swap(paused_now, Ordering::SeqCst);
                if paused_now && !was_paused {
                    for (f, on_pause) in ON_PAUSE {
                        if MOUSE_CLAIMED[f as usize].load(Ordering::SeqCst)
                            || KEY_CLAIMED[f as usize].load(Ordering::SeqCst)
                        {
                            on_pause();
                        }
                    }
                }

                // 2. A stalled handler.
                let since = IN_PROC_SINCE.load(Ordering::SeqCst);
                if since != 0 && now_ms().saturating_sub(since) > STALL_MS {
                    recover_from_stall(&mut mouse_drops, &mut key_drops);
                    continue;
                }

                // 3. The thread and its hooks match what the claims ask for.
                if THREAD_ID.load(Ordering::SeqCst) == 0 {
                    if any {
                        spawn_hook_thread(GENERATION.load(Ordering::SeqCst));
                    }
                    continue;
                }
                let key_on = KEY_HOOK.load(Ordering::SeqCst) != 0;
                let mouse_on = MOUSE_HOOK.load(Ordering::SeqCst) != 0;
                if key_on != key_hook_wanted(paused_now) || mouse_on != mouse_hook_wanted(paused_now) {
                    post(WM_INPUT_SYNC);
                }

                // 4. Every 2 s: did Windows silently drop a hook? Input keeps arriving (the
                //    pointer moved, or the last-input time changed) yet the hook saw nothing.
                if tick % 8 != 0 {
                    continue;
                }
                let mut pt = POINT::default();
                let moved = unsafe { GetCursorPos(&mut pt) }.is_ok() && (pt.x != last_pt.x || pt.y != last_pt.y);
                last_pt = pt;
                let input = last_input_tick();
                let input_seen = input != last_input;
                last_input = input;
                // Windows' own key state before the hooks' counts: a key the hook heard was
                // counted before Windows marked it down, so it can't look unheard. Not while a
                // game or fullscreen app is in front: Lens stays out of its key state too.
                let typed = if key_on && input_seen && !moved && !paused_now { typing_keys_down() } else { 0 };
                let keys = KEY_EVENTS.load(Ordering::Relaxed);
                let mice = MOUSE_EVENTS.load(Ordering::Relaxed);
                // `input_seen` too: a game or a browser's pointer lock moves the pointer with
                // SetCursorPos, which no hook hears and which is not input; only a real mouse
                // move the hook missed means Windows dropped it.
                // Over a program with more rights than Lens the hook hears nothing either: Windows
                // keeps its input to itself, and no one dropped anything.
                let unheard = mouse_on && moved && input_seen && mice == last_mouse;
                mouse_silent = if !unheard { 0 } else if admin_input(pt) { mouse_silent } else { mouse_silent + 1 };
                let hooks_heard = keys != last_key || mice != last_mouse;
                let quiet_input = key_on && input_seen && !moved && !hooks_heard;
                let refresh_keys = key_silence.look(quiet_input, hooks_heard);
                let key_dropped =
                    key_check.look(quiet_input, (typed & !last_typed) != 0, keys != last_key, refresh_keys);
                last_typed = typed;
                last_key = keys;
                last_mouse = mice;
                let now = now_ms();
                if key_dropped {
                    // The refresh at the last look brought a dropped keyboard hook back.
                    if key_drops.dropped(now) {
                        start_rest(true, key_drops.rest_until);
                        reset_gestures();
                        post(WM_INPUT_SYNC);
                    } else {
                        set_problem("Windows switched off Lens's key watcher. Lens turned it back on.");
                    }
                }
                if mouse_silent >= 2 {
                    mouse_silent = 0;
                    key_silence.silent = 0;
                    reset_gestures();
                    if mouse_drops.dropped(now) {
                        start_rest(false, mouse_drops.rest_until);
                    } else {
                        REINSTALLS.fetch_add(1, Ordering::Relaxed);
                        set_problem("Windows switched off Lens's mouse watcher. Lens turned it back on.");
                    }
                    // Both hooks come out and go back in, a resting one excepted: a keyboard
                    // hook Windows dropped at the same moment comes back now too.
                    post(WM_INPUT_REINSTALL);
                } else if refresh_keys {
                    // Could also be wheel or button input with no keyboard use, or a game
                    // controller (KeySilence): refreshing the hook is harmless, so do it quietly.
                    // It counts toward a rest only once KeyDropCheck confirms it at the next look.
                    REINSTALLS.fetch_add(1, Ordering::Relaxed);
                    reset_gestures();
                    post(WM_INPUT_REINSTALL);
                }
            }
        });
    }

    /// The pointer is over, or the person is working in, a program that runs as administrator while
    /// Lens doesn't: Windows shows its input to no hook of Lens's.
    fn admin_input(pt: POINT) -> bool {
        use windows::Win32::UI::WindowsAndMessaging::WindowFromPoint;
        let (under, front) = unsafe { (WindowFromPoint(pt), GetForegroundWindow()) };
        [under, front].iter().any(|h| !h.0.is_null() && crate::win_rights::window_outranks(h.0 as isize))
    }

    fn ensure_started() {
        if !STARTED.swap(true, Ordering::SeqCst) {
            spawn_hook_thread(GENERATION.load(Ordering::SeqCst));
            start_watchdog();
        } else {
            post(WM_INPUT_SYNC);
        }
    }

    pub fn claim(f: Feature, keyboard: bool) {
        // Safe Mode: no low-level hook is installed, whatever asks for one.
        if crate::failsafe::features::safe_mode() {
            return;
        }
        let table = if keyboard { &KEY_CLAIMED } else { &MOUSE_CLAIMED };
        table[f as usize].store(true, Ordering::SeqCst);
        ensure_started();
        WATCH_WAKE.wake();
    }

    pub fn release(f: Feature, keyboard: bool) {
        let table = if keyboard { &KEY_CLAIMED } else { &MOUSE_CLAIMED };
        if table[f as usize].swap(false, Ordering::SeqCst) {
            post(WM_INPUT_SYNC);
        }
    }

    pub fn claimed(f: Feature, keyboard: bool) -> bool {
        let table = if keyboard { &KEY_CLAIMED } else { &MOUSE_CLAIMED };
        table[f as usize].load(Ordering::SeqCst)
    }

    pub fn live(f: Feature, keyboard: bool) -> bool {
        let hook = if keyboard { &KEY_HOOK } else { &MOUSE_HOOK };
        claimed(f, keyboard) && hook.load(Ordering::SeqCst) != 0
    }

    pub fn paused() -> bool {
        PAUSED.load(Ordering::Relaxed)
    }

    /// Time since either hook last heard a key or mouse event, while both hooks are in and have
    /// heard one (see [`super::person_idle_ms`]).
    pub fn hooks_idle_ms() -> Option<u64> {
        let last = LAST_HOOK_INPUT.load(Ordering::Relaxed);
        let both_in = KEY_HOOK.load(Ordering::SeqCst) != 0 && MOUSE_HOOK.load(Ordering::SeqCst) != 0;
        (both_in && last != 0).then(|| now_ms().saturating_sub(last))
    }

    pub fn status() -> InputStatus {
        let now = now_ms();
        let names = |table: &[AtomicBool; FEATURES]| {
            Feature::ALL
                .iter()
                .filter(|&&f| table[f as usize].load(Ordering::SeqCst))
                .map(|f| f.name().to_string())
                .collect::<Vec<_>>()
        };
        InputStatus {
            keyboard: names(&KEY_CLAIMED),
            mouse: names(&MOUSE_CLAIMED),
            keyboard_hook: KEY_HOOK.load(Ordering::SeqCst) != 0,
            mouse_hook: MOUSE_HOOK.load(Ordering::SeqCst) != 0,
            paused: paused(),
            reinstalls: REINSTALLS.load(Ordering::Relaxed),
            stalls: STALLS.load(Ordering::Relaxed),
            benched: Feature::ALL.iter().filter(|&&f| benched(f, now)).map(|f| f.name().to_string()).collect(),
            last_problem: PROBLEM.get().and_then(|p| p.lock().ok().map(|s| s.clone())).unwrap_or_default(),
        }
    }
}

#[cfg(not(windows))]
mod rt {
    use super::*;
    pub fn claim(_f: Feature, _keyboard: bool) {}
    pub fn release(_f: Feature, _keyboard: bool) {}
    pub fn claimed(_f: Feature, _keyboard: bool) -> bool {
        false
    }
    pub fn live(_f: Feature, _keyboard: bool) -> bool {
        false
    }
    pub fn paused() -> bool {
        false
    }
    pub fn hooks_idle_ms() -> Option<u64> {
        None
    }
    pub fn status() -> InputStatus {
        InputStatus::default()
    }
}

/// The feature wants keyboard events from now on. Starts the service on first use.
pub fn claim_keyboard(f: Feature) {
    rt::claim(f, true)
}
/// The feature wants mouse events from now on. Starts the service on first use.
pub fn claim_mouse(f: Feature) {
    rt::claim(f, false)
}
pub fn release_keyboard(f: Feature) {
    rt::release(f, true)
}
pub fn release_mouse(f: Feature) {
    rt::release(f, false)
}
/// Never blocks: safe from the panic hook and from "Remove all Lens changes".
pub fn release_all() {
    for f in Feature::ALL {
        rt::release(f, true);
        rt::release(f, false);
    }
}
pub fn keyboard_claimed(f: Feature) -> bool {
    rt::claimed(f, true)
}
pub fn mouse_claimed(f: Feature) -> bool {
    rt::claimed(f, false)
}
/// The feature holds a claim and the keyboard hook is installed right now.
pub fn keyboard_live(f: Feature) -> bool {
    rt::live(f, true)
}
/// The feature holds a claim and the mouse hook is installed right now.
pub fn mouse_live(f: Feature) -> bool {
    rt::live(f, false)
}
/// A fullscreen game, a presentation or an excluded process is in front.
pub fn paused() -> bool {
    rt::paused()
}
/// How long the person has left the keyboard and mouse alone ([`person_idle_ms`] with Windows'
/// last-input idle and the hooks' own).
pub fn keyboard_mouse_idle_ms() -> u64 {
    person_idle_ms(crate::win_desktop_input::idle_ms(), rt::hooks_idle_ms())
}
pub fn status() -> InputStatus {
    rt::status()
}

#[cfg(test)]
#[path = "tests/input.rs"]
mod tests;

/// Rests, gaps and protected keys, kept beside the code they test (the rest of the input
/// service's tests are in `tests/input.rs`).
#[cfg(test)]
mod safety_tests {
    use super::*;

    #[test]
    fn a_protected_key_down_that_passed_passes_its_key_up_too() {
        // Esc with Alt held (protected): the handler wanted it, protection let it through.
        let (swallow, forced) = protection_allows(true, true, false, || true);
        assert!(!swallow && forced);
        // Alt was let go first, so the Esc-up alone isn't protected any more; the handler
        // still wants it. It passes anyway, and the key is forgotten.
        assert_eq!(protection_allows(false, true, forced, || false), (false, false));
        // Next time, a key-up nobody forced is the handler's to swallow.
        assert_eq!(protection_allows(false, true, false, || false), (true, false));
    }

    #[test]
    fn protection_is_asked_only_when_a_handler_wants_the_key() {
        let asked = std::cell::Cell::new(false);
        let ask = || {
            asked.set(true);
            true
        };
        assert_eq!(protection_allows(true, false, false, ask), (false, false));
        assert!(!asked.get());
        // A key-down nobody wanted leaves an earlier forced down alone (key repeat).
        assert_eq!(protection_allows(true, false, true, || unreachable!()), (false, true));
        // An unprotected key-down a handler wants is swallowed.
        assert_eq!(protection_allows(true, true, false, || false), (true, false));
    }

    #[test]
    fn esc_cancelling_lens_alt_tab_counts_without_its_alt_but_ctrl_shift_esc_stays() {
        // `protected_now` discounts the Alt Lens's own Alt+Tab holds: what is left of Alt+Esc
        // is a plain Esc, and Ctrl+Shift+Esc (Task Manager) is still protected.
        assert!(!protected_combo(0x1B, false, false, false, false));
        assert!(protected_combo(0x1B, true, false, true, false));
        let src = include_str!("input.rs").replace("\r\n", "\n");
        assert!(src.contains("held(0x12) && !alt_is_lens"));
    }

    /// One 2 s look of the watchdog's keyboard check, as `start_watchdog` runs it.
    fn look(s: &mut KeySilence, c: &mut KeyDropCheck, quiet: bool, typed_unheard: bool, keys_heard: bool) -> bool {
        let refresh = s.look(quiet, keys_heard);
        c.look(quiet, typed_unheard, keys_heard, refresh)
    }

    #[test]
    fn a_controller_with_nobody_typing_never_counts_as_a_keyboard_drop() {
        // CAMPTOP: a DualShock keeps Windows' last-input time fresh, so every pause in reading
        // is a quiet spell, and KeySilence refreshes the hook once per spell.
        let (mut s, mut c) = (KeySilence::default(), KeyDropCheck::default());
        for _ in 0..50 {
            for _ in 0..5 {
                assert!(!look(&mut s, &mut c, true, false, false));
            }
            // The person comes back and types: the refreshed hook hears it, but no key went
            // down unheard in the spell, so it was never a drop.
            assert!(!look(&mut s, &mut c, false, false, true));
        }
    }

    #[test]
    fn typing_the_hook_missed_counts_once_the_refresh_hears_keys() {
        let (mut s, mut c) = (KeySilence::default(), KeyDropCheck::default());
        assert!(!look(&mut s, &mut c, true, true, false));
        assert!(!look(&mut s, &mut c, true, false, false));
        assert!(!look(&mut s, &mut c, true, false, false), "refreshed here");
        assert!(look(&mut s, &mut c, false, false, true), "the refreshed hook hears the typing: a drop");
        // Counted once.
        assert!(!look(&mut s, &mut c, false, false, true));
    }

    #[test]
    fn typing_into_an_admin_window_is_not_a_drop() {
        // Keys typed into an app running as administrator never reach Lens's hook, refreshed or
        // not, so the refresh changes nothing and nothing is counted.
        let (mut s, mut c) = (KeySilence::default(), KeyDropCheck::default());
        for _ in 0..3 {
            assert!(!look(&mut s, &mut c, true, true, false));
        }
        for _ in 0..20 {
            assert!(!look(&mut s, &mut c, true, true, false));
        }
        assert_eq!(c, KeyDropCheck { unheard_key: true, refreshed: false });
    }

    #[test]
    fn an_unheard_key_is_forgotten_when_the_quiet_spell_ends() {
        let (mut s, mut c) = (KeySilence::default(), KeyDropCheck::default());
        assert!(!look(&mut s, &mut c, true, true, false));
        // The pointer moved: not a quiet look, the spell starts again.
        assert!(!look(&mut s, &mut c, false, false, false));
        for _ in 0..3 {
            assert!(!look(&mut s, &mut c, true, false, false));
        }
        assert!(!look(&mut s, &mut c, false, false, true), "no unheard key in this spell");
    }

    #[test]
    fn the_keyboard_rests_after_three_confirmed_drops_in_ten_minutes() {
        let (mut s, mut c, mut d) = (KeySilence::default(), KeyDropCheck::default(), HookDrops::default());
        let mut rests = Vec::new();
        let mut now = 0u64;
        for _ in 0..3 {
            for typed in [true, false, false] {
                now += 2_000;
                if look(&mut s, &mut c, true, typed, false) && d.dropped(now) {
                    rests.push(now);
                }
            }
            now += 2_000;
            if look(&mut s, &mut c, false, false, true) && d.dropped(now) {
                rests.push(now);
            }
        }
        assert_eq!(rests.len(), 1, "the third drop starts the rest");
        assert!(d.resting(rests[0] + HOOK_REST_MS - 1));
        assert!(!d.resting(rests[0] + HOOK_REST_MS));
    }

    #[test]
    fn stalls_count_against_the_hook_they_held_up() {
        // A handler was running: the hook whose event it was handling.
        assert_eq!(stall_counts_against(true, true), (true, false));
        assert_eq!(stall_counts_against(true, false), (false, true));
        // No handler running: the whole thread was starved, so both.
        assert_eq!(stall_counts_against(false, true), (true, true));
        assert_eq!(stall_counts_against(false, false), (true, true));
    }

    #[test]
    fn three_stalls_rest_a_hook_like_three_drops() {
        let mut d = HookDrops::default();
        assert!(!d.dropped(10_000));
        assert!(!d.dropped(10_400));
        assert!(d.dropped(10_800), "stall, restart, stall no longer loops");
        assert_eq!(d.rest_until, 10_800 + HOOK_REST_MS);
        assert_eq!((MOUSE_DROPS_BEFORE_REST, MOUSE_REST_MS), (HOOK_DROPS_BEFORE_REST, HOOK_REST_MS));
    }

    #[test]
    fn the_watchdog_wires_gaps_rests_and_stalls_together() {
        let src = include_str!("input.rs").replace("\r\n", "\n");
        let rt = &src[src.find("mod rt {").unwrap()..];
        // Both hooks can rest.
        let wanted = |name: &str| {
            let f = &rt[rt.find(name).unwrap()..];
            f[..f.find("\n    }\n").unwrap()].to_string()
        };
        assert!(wanted("fn key_hook_wanted(").contains("KEY_REST_UNTIL"));
        assert!(wanted("fn mouse_hook_wanted(").contains("MOUSE_REST_UNTIL"));
        // A stall counts as a drop, lowers the stuck thread and drops half-finished gestures.
        let stall = wanted("fn recover_from_stall(");
        assert!(stall.contains(".dropped(now)") && stall.contains("start_rest("));
        assert!(stall.contains("lower_abandoned_thread(old_tid)"));
        assert!(stall.contains("reset_gestures()"));
        // Every drop, rest and refresh the watchdog acts on drops half-finished gestures first.
        let dog = wanted("fn start_watchdog(");
        let keys = &dog[dog.find("if key_dropped {").unwrap()..dog.find("if mouse_silent >= 2").unwrap()];
        let mouse = &dog[dog.find("if mouse_silent >= 2").unwrap()..dog.find("} else if refresh_keys").unwrap()];
        let refresh = &dog[dog.find("} else if refresh_keys").unwrap()..];
        for branch in [keys, mouse, refresh] {
            assert!(branch.contains("reset_gestures()"), "{branch}");
        }
        // The mouse rest puts a co-dropped keyboard hook back, not just syncs.
        assert!(mouse.contains("post(WM_INPUT_REINSTALL)") && !mouse.contains("WM_INPUT_SYNC"));
    }

    #[test]
    fn hook_handlers_ask_the_shell_nothing_and_send_no_messages() {
        // SHQueryUserNotificationState is a shell call, and GetWindowTextW on a Lens window sends
        // WM_GETTEXT to Lens's busy main thread: either one in the mouse hook held every click.
        let magic = include_str!("magic/win.rs");
        let altdrag = include_str!("win_altdrag.rs");
        assert!(!magic.contains("user_is_busy()") && !altdrag.contains("user_is_busy()"));
        assert!(!magic.contains("GetWindowTextW("));
        assert!(magic.contains("trigger_press(m.mode, ev)"), "only the trigger button reaches the gate");
    }
}
