#![cfg(windows)]
//! Out-of-process window event tracker.
//!
//! Replaces two older mechanisms with WinEvents:
//!   1. the Dock / Top Bar polling `get_running_windows` every 900 ms, and
//!   2. the injected `lens_dwm_hook.dll`, which was loaded into every process just to
//!      restyle new windows.
//!
//! The hooks themselves belong to the one window-state thread (window_store.rs); this module
//! subscribes to the events it used to hook. Nothing here runs inside other applications.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::Duration;
use windows::Win32::Foundation::HWND;
use crate::window_store::{
    Kind, RawEvent, EVENT_OBJECT_DESTROY, EVENT_OBJECT_SHOW, EVENT_OBJECT_UNCLOAKED, EVENT_SYSTEM_FOREGROUND,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetAncestor, GetWindowLongW, GetWindowThreadProcessId, GA_ROOT, GWL_EXSTYLE, OBJID_WINDOW, WS_EX_TOOLWINDOW,
};

/// The events the tracker used to hook itself: focus, minimise, destroy / show / hide, title,
/// cloak. (Not moves or location changes: the window list doesn't change with those.)
const TRACKER_EVENTS: u32 = crate::window_store::mask(&[
    Kind::Foreground,
    Kind::MinimizeStart,
    Kind::MinimizeEnd,
    Kind::Destroy,
    Kind::Show,
    Kind::Hide,
    Kind::Name,
    Kind::Cloaked,
    Kind::Uncloaked,
]);

static TRACKER_STARTED: AtomicBool = AtomicBool::new(false);
static WINDOWS_DIRTY: AtomicBool = AtomicBool::new(false);
static DIRTY_WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();

/// Windows waiting to be styled by the styling thread.
///
/// Styling calls SetWindowLongW / SetLayeredWindowAttributes / DWM on other apps' windows, and
/// those can wait on a busy or hung app (or on Lens's own main thread for its own windows). Run
/// inline on the hook thread, one slow call held up every event after it and the Dock stopped
/// seeing new windows, so the hook only queues the window and returns.
static STYLE_QUEUE: OnceLock<Mutex<Sender<isize>>> = OnceLock::new();

/// Styles `hwnd` on the styling thread, never on the caller's (the window buttons engine must not
/// wait on a busy app). Before the tracker has started, a one-off thread does it.
pub(crate) fn style_soon(hwnd: HWND) {
    if STYLE_QUEUE.get().is_some() {
        queue_style(hwnd);
    } else {
        let key = hwnd.0 as isize;
        let _ = thread::Builder::new()
            .name("lens-style-once".into())
            .spawn(move || crate::win_dwm_engine::apply_opacity_to_hwnd(HWND(key as *mut _)));
    }
}

fn queue_style(hwnd: HWND) {
    if let Some(tx) = STYLE_QUEUE.get() {
        if let Ok(tx) = tx.lock() {
            let _ = tx.send(hwnd.0 as isize);
        }
    }
}

/// Windows just shown for the first time, waiting for their check against the Top Bar, and the
/// last few hundred already checked (a window shown again later, from a tray, is left alone).
static FRESH: Mutex<Vec<isize>> = Mutex::new(Vec::new());
static CHECKED: Mutex<Vec<isize>> = Mutex::new(Vec::new());
const CHECKED_KEEP: usize = 512;

/// Marks a window shown for the first time; false if it was seen before.
fn mark_fresh(key: isize) -> bool {
    let mut checked = CHECKED.lock().unwrap_or_else(|e| e.into_inner());
    if checked.contains(&key) {
        return false;
    }
    if checked.len() >= CHECKED_KEEP {
        checked.remove(0);
    }
    checked.push(key);
    FRESH.lock().unwrap_or_else(|e| e.into_inner()).push(key);
    true
}

fn take_fresh(key: isize) -> bool {
    let mut fresh = FRESH.lock().unwrap_or_else(|e| e.into_inner());
    let before = fresh.len();
    fresh.retain(|&k| k != key);
    fresh.len() != before
}

/// Drains the queue: each window once per burst, in the order first asked.
fn run_style_worker(rx: Receiver<isize>) {
    while let Ok(first) = rx.recv() {
        let batch = dedupe_batch(first, rx.try_iter());
        for key in batch {
            crate::win_dwm_engine::apply_opacity_to_hwnd(HWND(key as *mut _));
            // A window that opened under the Top Bar moves just below it (0.7.3 clean-PC check).
            if take_fresh(key) {
                crate::failsafe::guard::ffi_guard("events.keep_clear", (), || {
                    // A game opens on the screen it was opened from; anything else just clears the bar.
                    if !crate::app::launch_screen::on_new_window(key) {
                        crate::app::open_place::keep_new_window_clear(key)
                    }
                });
            }
        }
    }
}

/// `first` and everything already queued behind it, each window once, first-asked order.
pub(crate) fn dedupe_batch(first: isize, rest: impl Iterator<Item = isize>) -> Vec<isize> {
    let mut out = vec![first];
    for k in rest {
        if !out.contains(&k) {
            out.push(k);
        }
    }
    out
}

/// True when `hwnd` belongs to Lens itself. Lens styles its own windows directly; touching them
/// from here would wait on Lens's main thread.
unsafe fn is_own_window(hwnd: HWND) -> bool {
    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, Some(&mut pid));
    pid == std::process::id()
}

/// On the window-state thread, for every event in `TRACKER_EVENTS` (window_store.rs).
fn on_window_event(ev: RawEvent) {
    // A panic must not cross into Windows (docs/FAILSAFE.md §3).
    crate::failsafe::guard::ffi_guard("events.window_event_cb", (), || unsafe {
        window_event_cb_guarded(ev.event, HWND(ev.hwnd as *mut _), ev.id_object)
    })
}

unsafe fn window_event_cb_guarded(event: u32, hwnd: HWND, id_object: i32) {
    if id_object != OBJID_WINDOW.0 || hwnd.0.is_null() {
        return;
    }
    // Window styling 2.0 (focus dimming, overlay border) follows every focus change, including
    // focus moving to the desktop or a tool window, so it sees events before the filter below.
    // When focus moves on, the previous window is restyled so per-app inactive opacity and the
    // native active-border colour switch over.
    if let Some(prev) = crate::win_focus_dim::notify_window_event(event, hwnd.0 as isize) {
        let prev = HWND(prev as *mut _);
        if !is_own_window(prev) {
            queue_style(prev);
        }
    }
    // A destroyed window can no longer be inspected, so always treat it as a change. Its handle
    // can come back for a new window, which then gets its own Top Bar check.
    if event == EVENT_OBJECT_DESTROY {
        CHECKED.lock().unwrap_or_else(|e| e.into_inner()).retain(|&k| k != hwnd.0 as isize);
    } else {
        // Top-level application windows only: skip child controls, tooltips, menus and overlays.
        let root = GetAncestor(hwnd, GA_ROOT);
        if root.0 != hwnd.0 {
            return;
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_TOOLWINDOW.0) != 0 {
            return;
        }
        // Style new and newly focused windows from here instead of from an injected DLL.
        if (event == EVENT_OBJECT_SHOW
            || event == EVENT_OBJECT_UNCLOAKED
            || event == EVENT_SYSTEM_FOREGROUND)
            && !is_own_window(hwnd)
        {
            // Shown, not uncloaked: switching Windows desktops uncloaks windows the person placed.
            if event == EVENT_OBJECT_SHOW {
                mark_fresh(hwnd.0 as isize);
            }
            queue_style(hwnd);
        }
    }
    WINDOWS_DIRTY.store(true, Ordering::Relaxed);
    DIRTY_WAKE.wake();
}

/// Starts the tracker once. `on_change` runs on a background thread, at most about eight
/// times a second, whenever the set of app windows (or a title / focus / minimize state)
/// may have changed.
pub fn start_window_event_tracker<F>(on_change: F)
where
    F: Fn() + Send + 'static,
{
    if TRACKER_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    // Starts the focus-dim / border overlay thread only if those options are switched on.
    crate::win_focus_dim::init();

    // Styling thread: styles windows the hook queued, so a slow app never stalls tracking.
    let (tx, rx) = channel::<isize>();
    let _ = STYLE_QUEUE.set(Mutex::new(tx));
    crate::failsafe::thread::spawn(move || run_style_worker(rx));

    // The window-state thread owns the hooks; the tracker hears the same events it used to hook.
    crate::window_store::subscribe_inline(TRACKER_EVENTS, on_window_event);
    crate::window_store::start();

    // Debounce thread: collapses bursts of events into one notification.
    // Sleeps until an event marks the windows dirty, then waits 120 ms for the rest of the burst.
    crate::failsafe::thread::spawn(move || {
        DIRTY_WAKE.register();
        WINDOWS_DIRTY.store(true, Ordering::Relaxed);
        loop {
            while !WINDOWS_DIRTY.load(Ordering::Relaxed) {
                thread::park(); // counted below, as the window list
            }
            crate::perf_counters::bump(crate::perf_counters::Counter::WindowList);
            thread::sleep(Duration::from_millis(120));
            if WINDOWS_DIRTY.swap(false, Ordering::Relaxed) {
                on_change();
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::dedupe_batch;

    #[test]
    fn a_burst_styles_each_window_once_in_first_asked_order() {
        assert_eq!(dedupe_batch(7, [3, 7, 3, 9].into_iter()), vec![7, 3, 9]);
        assert_eq!(dedupe_batch(1, std::iter::empty()), vec![1]);
    }
}
