//! Suspends the pages Lens keeps built but hidden (docs/plans/performance.md, Wave A).
//!
//! Settings, Search, the Widget drawer, Quick settings, the launcher and Overview are built at
//! start-up and kept, so they open at once. Hidden, each still holds a live renderer. After
//! [`SUSPEND_AFTER`] hidden, its WebView2 is told it is not visible (wry leaves that to the app),
//! asked to use less memory and suspended (`TrySuspend`: timers and script stop until it wakes).
//!
//! Waking happens before the window is shown, so its first frame is fresh and the open motion is
//! the same as before: [`wake`] from the show paths (`glide_show_surface` and the few direct
//! shows), and, for any other show, a subclass on the window that wakes it on `WM_SHOWWINDOW` or a
//! `SWP_SHOWWINDOW` move, which Windows sends before the window appears.

use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::AppHandle;

/// Pages that stay built while hidden. Never the Dock, Top Bar, notifications, desktop tab,
/// wallpaper or anything else that is on screen.
pub(crate) const SUSPENDABLE: [&str; 6] = ["settings", "palette", "widgets", "quicksettings", "launcher", "overview"];

/// Hidden this long before the page is suspended.
const SUSPEND_AFTER: Duration = Duration::from_secs(20);
const CHECK_EVERY: Duration = Duration::from_secs(5);

/// Labels whose page has been asked to suspend and not woken since.
fn suspended() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Labels woken since the watcher last looked: their hidden time starts again.
fn woken() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Whether a hidden page may be suspended now. Pure (tested).
pub(crate) fn may_suspend(label: &str, visible: bool, settled: bool, ready: bool, hidden_for: Duration) -> bool {
    SUSPENDABLE.contains(&label) && !visible && settled && ready && hidden_for >= SUSPEND_AFTER
}

/// Wakes `label`'s page if it was suspended. Call before showing the window: the wake is queued
/// on the main thread ahead of the show (and of the page's "pre" pose event), in order.
pub(crate) fn wake(app: &AppHandle, label: &str) {
    if !suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(label) {
        return;
    }
    woken().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
    #[cfg(windows)]
    {
        use tauri::Manager;
        if let Some(win) = app.get_webview_window(label) {
            native::wake(&win);
        }
    }
    #[cfg(not(windows))]
    let _ = app;
}

/// Watches the [`SUSPENDABLE`] pages and suspends the ones hidden for [`SUSPEND_AFTER`].
pub(crate) fn start(app: AppHandle) {
    #[cfg(windows)]
    std::thread::Builder::new()
        .name("lens-suspend".into())
        .spawn(move || {
            use crate::app::fastwin::FastWin as _;
            use std::collections::HashMap;
            use std::time::Instant;
            use tauri::Manager;
            let mut hidden_since: HashMap<&'static str, Instant> = HashMap::new();
            // The end-to-end build drives every page over DevTools, hidden ones too, and a
            // suspended page would hold those calls: no suspending there.
            let devtools = app
                .config()
                .app
                .windows
                .iter()
                .any(|w| w.additional_browser_args.as_deref().is_some_and(|a| a.contains("--remote-debugging-port")));
            if devtools {
                eprintln!("[Lens UI] DevTools port open (test build): hidden pages are not suspended.");
                return;
            }
            loop {
                std::thread::sleep(CHECK_EVERY);
                for &label in SUSPENDABLE.iter() {
                    let Some(win) = app.get_webview_window(label) else {
                        hidden_since.remove(label);
                        suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
                        continue;
                    };
                    if woken().lock().unwrap_or_else(|e| e.into_inner()).remove(label) {
                        hidden_since.remove(label);
                    }
                    let visible = win.fast_is_visible().unwrap_or(true);
                    let settled = crate::app::surface_state::is_settled(label);
                    if visible || !settled {
                        hidden_since.remove(label);
                        if visible {
                            // Shown by a path that did not call `wake` (the subclass woke it).
                            suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
                        }
                        continue;
                    }
                    if suspended().lock().unwrap_or_else(|e| e.into_inner()).contains(label) {
                        continue;
                    }
                    let since = *hidden_since.entry(label).or_insert_with(Instant::now);
                    let ready = crate::commands::surfaces::surface_ready_set()
                        .lock()
                        .unwrap_or_else(|e| e.into_inner())
                        .contains(label);
                    let building = crate::app::setup::lazy_building().lock().unwrap_or_else(|e| e.into_inner()).contains(label);
                    if !building && may_suspend(label, visible, settled, ready, since.elapsed()) {
                        suspended().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
                        native::suspend(&win, label);
                    }
                }
            }
        })
        .ok();
    #[cfg(not(windows))]
    let _ = app;
}

#[cfg(windows)]
mod native {
    use super::{suspended, woken};
    use crate::app::fastwin::FastWin as _;
    use std::collections::HashMap;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Controller, ICoreWebView2_19, ICoreWebView2_3, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use webview2_com::TrySuspendCompletedHandler;
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
    use windows::Win32::UI::WindowsAndMessaging::{
        IsWindowVisible, SWP_SHOWWINDOW, WINDOWPOS, WM_NCDESTROY, WM_SHOWWINDOW, WM_WINDOWPOSCHANGING,
    };
    use windows_core::Interface;

    const SUBCLASS_ID: usize = 0x4c53_5550; // "LSUP"

    thread_local! {
        /// Suspended pages by window handle: the controller to wake and the label. Main thread
        /// only (`with_webview` callbacks and window procedures both run there).
        static ASLEEP: std::cell::RefCell<HashMap<isize, (ICoreWebView2Controller, String)>> =
            std::cell::RefCell::new(HashMap::new());
    }

    pub(super) fn suspend(win: &tauri::WebviewWindow, label: &str) {
        let Ok(top) = win.fast_hwnd() else { return };
        let top = top.0 as isize;
        let label = label.to_string();
        let _ = win.with_webview(move |pw| {
            crate::failsafe::guard::ffi_guard("suspend-page", (), || unsafe {
                // Shown since the check: leave it awake.
                if IsWindowVisible(HWND(top as _)).as_bool() {
                    suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
                    return;
                }
                let controller = pw.controller();
                let Ok(core) = controller.CoreWebView2() else { return };
                // Wake on any show, before it is on screen.
                if !SetWindowSubclass(HWND(top as _), Some(wake_on_show), SUBCLASS_ID, 0).as_bool() {
                    suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
                    return;
                }
                ASLEEP.with(|m| m.borrow_mut().insert(top, (controller.clone(), label.clone())));
                let _ = controller.SetIsVisible(false);
                if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                    let _ = c19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
                }
                if let Ok(c3) = core.cast::<ICoreWebView2_3>() {
                    let done = TrySuspendCompletedHandler::create(Box::new(|_r, _ok| Ok(())));
                    let _ = c3.TrySuspend(&done);
                }
                crate::tester::log("info", "suspend", &format!("{label} page suspended (hidden)"));
            });
        });
    }

    pub(super) fn wake(win: &tauri::WebviewWindow) {
        let Ok(top) = win.fast_hwnd() else { return };
        let top = top.0 as isize;
        let _ = win.with_webview(move |_pw| {
            crate::failsafe::guard::ffi_guard("wake-page", (), || unsafe { wake_hwnd(HWND(top as _)) });
        });
    }

    /// Normal memory, visible and resumed, then the subclass is removed. Main thread only.
    unsafe fn wake_hwnd(top: HWND) {
        let Some((controller, label)) = ASLEEP.with(|m| m.borrow_mut().remove(&(top.0 as isize))) else { return };
        let _ = RemoveWindowSubclass(top, Some(wake_on_show), SUBCLASS_ID);
        suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
        woken().lock().unwrap_or_else(|e| e.into_inner()).insert(label);
        if let Ok(core) = controller.CoreWebView2() {
            if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                let _ = c19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
            }
            let _ = controller.SetIsVisible(true);
            if let Ok(c3) = core.cast::<ICoreWebView2_3>() {
                let _ = c3.Resume();
            }
        } else {
            let _ = controller.SetIsVisible(true);
        }
    }

    unsafe extern "system" fn wake_on_show(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _id: usize,
        _data: usize,
    ) -> LRESULT {
        let showing = match msg {
            WM_SHOWWINDOW => wparam.0 != 0,
            WM_WINDOWPOSCHANGING => {
                let pos = lparam.0 as *const WINDOWPOS;
                !pos.is_null() && ((*pos).flags.0 & SWP_SHOWWINDOW.0) != 0
            }
            _ => false,
        };
        if showing {
            crate::failsafe::guard::ffi_guard("wake-page-on-show", (), || wake_hwnd(hwnd));
        } else if msg == WM_NCDESTROY {
            ASLEEP.with(|m| m.borrow_mut().remove(&(hwnd.0 as isize)));
            let _ = RemoveWindowSubclass(hwnd, Some(wake_on_show), SUBCLASS_ID);
        }
        DefSubclassProc(hwnd, msg, wparam, lparam)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_kept_pages_hidden_long_enough_are_suspended() {
        let long = Duration::from_secs(21);
        assert!(may_suspend("settings", false, true, true, long));
        assert!(may_suspend("overview", false, true, true, long));
        // Never what is on screen, opening or closing, still loading, or hidden only briefly.
        assert!(!may_suspend("settings", true, true, true, long));
        assert!(!may_suspend("settings", false, false, true, long));
        assert!(!may_suspend("settings", false, true, false, long));
        assert!(!may_suspend("settings", false, true, true, Duration::from_secs(19)));
        for label in ["dock", "topbar", "notifications", "desktopfolder", "wallpaper", "cursorfx"] {
            assert!(!may_suspend(label, false, true, true, long), "{label} must never be suspended");
        }
    }
}
