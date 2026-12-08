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
//!
//! A suspended page runs no script, so it may not hear a settings or theme change. On waking, a
//! page whose settings or Windows theme changed while it slept is sent the current ones
//! ([`catch_up`]), so it never opens in the old look. Quit wakes nothing and suspends nothing.

use std::collections::HashSet;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::AppHandle;

/// Pages that stay built while hidden. Never the Dock, Top Bar, notifications, desktop tab,
/// wallpaper or anything else that is on screen.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) const SUSPENDABLE: [&str; 6] = ["settings", "palette", "widgets", "quicksettings", "launcher", "overview"];

/// Hidden this long before the page is suspended.
#[cfg_attr(not(windows), allow(dead_code))]
const SUSPEND_AFTER: Duration = Duration::from_secs(20);
#[cfg_attr(not(windows), allow(dead_code))]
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

/// The app, for [`catch_up`] from the window subclass (which has no handle of its own).
#[cfg(windows)]
static APP: OnceLock<AppHandle> = OnceLock::new();

/// What a page had when it was suspended: a hash of the settings and of the Windows theme.
#[cfg(windows)]
fn had() -> &'static Mutex<std::collections::HashMap<String, (u64, u64)>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, (u64, u64)>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

/// A hash of anything that serialises, to tell "changed since" without keeping a copy.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn hash_of<T: serde::Serialize>(value: &T) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    serde_json::to_string(value).unwrap_or_default().hash(&mut h);
    h.finish()
}

/// Pure: what a woken page must be sent again, (settings, Windows theme).
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn stale(had: (u64, u64), now: (u64, u64)) -> (bool, bool) {
    (had.0 != now.0, had.1 != now.1)
}

/// The settings and Windows theme as they are now, with their hashes.
#[cfg(windows)]
fn current(app: &AppHandle) -> Option<(std::sync::Arc<crate::config::LensConfig>, crate::win_theme::WindowsThemeInfo, (u64, u64))> {
    use tauri::Manager;
    app.try_state::<crate::app::AppState>()?;
    let cfg = crate::config::snapshot();
    let theme = crate::commands::theme::get_windows_theme();
    // The settings' version number moves on every change: no need to hash the whole settings.
    let hashes = (crate::config::config_version(), hash_of(&theme));
    Some((cfg, theme, hashes))
}

/// A woken page is sent the settings and Windows theme again when they changed while it slept.
/// On a thread of its own: never work inside the show.
#[cfg(windows)]
fn catch_up(label: &str) {
    let Some(was) = had().lock().unwrap_or_else(|e| e.into_inner()).remove(label) else { return };
    let Some(app) = APP.get().cloned() else { return };
    let label = label.to_string();
    let _ = std::thread::Builder::new().name("lens-suspend-catch-up".into()).spawn(move || {
        use tauri::Emitter;
        let Some((cfg, theme, now)) = current(&app) else { return };
        let (settings, look) = stale(was, now);
        if look {
            let _ = app.emit_to(label.as_str(), "lens://windows-theme", &theme);
        }
        if settings {
            let _ = app.emit_to(label.as_str(), "lens://config-updated", &*cfg);
        }
        if settings || look {
            crate::tester::log("info", "suspend", &format!("{label} woke to changed settings; sent again"));
        }
    });
}

/// Whether a hidden page may be suspended now. Pure (tested).
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn may_suspend(label: &str, visible: bool, settled: bool, ready: bool, hidden_for: Duration) -> bool {
    SUSPENDABLE.contains(&label) && !visible && settled && ready && hidden_for >= SUSPEND_AFTER
}

/// Wakes `label`'s page if it was suspended. Call before showing the window: the wake is queued
/// on the main thread ahead of the show (and of the page's "pre" pose event), in order.
pub(crate) fn wake(app: &AppHandle, label: &str) {
    if crate::commands::power::quitting() {
        return;
    }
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
            let _ = APP.set(app.clone());
            loop {
                std::thread::sleep(CHECK_EVERY);
                if crate::commands::power::quitting() {
                    return; // Quit hides and closes every page itself
                }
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
                        if let Some((_, _, now)) = current(&app) {
                            had().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), now);
                        }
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
    use windows::Win32::UI::WindowsAndMessaging::DefWindowProcW;
    use windows::Win32::UI::WindowsAndMessaging::{
        IsWindowVisible, SWP_SHOWWINDOW, WINDOWPOS, WM_NCDESTROY, WM_SHOWWINDOW, WM_WINDOWPOSCHANGING,
    };
    use windows_core::Interface;

    const SUBCLASS_ID: usize = 0x4c53_5550; // "LSUP"

    // The subclass calls live in comctl32 v6, which only the app's manifest selects. Linking them
    // by name made the unit-test exe (no manifest) fail to start, so they are looked up at run
    // time: in Lens they resolve to v6; where they don't, pages are simply never suspended.
    type SubclassProc = unsafe extern "system" fn(HWND, u32, WPARAM, LPARAM, usize, usize) -> LRESULT;
    type SetFn = unsafe extern "system" fn(HWND, Option<SubclassProc>, usize, usize) -> i32;
    type RemoveFn = unsafe extern "system" fn(HWND, Option<SubclassProc>, usize) -> i32;
    type DefFn = unsafe extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT;

    type RawFn = unsafe extern "system" fn() -> isize;

    struct Comctl {
        set: SetFn,
        remove: RemoveFn,
        def: DefFn,
    }

    fn comctl() -> Option<&'static Comctl> {
        static FNS: std::sync::OnceLock<Option<Comctl>> = std::sync::OnceLock::new();
        FNS.get_or_init(|| unsafe {
            use windows::core::{s, w};
            use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
            let lib = LoadLibraryW(w!("comctl32.dll")).ok()?;
            let set = GetProcAddress(lib, s!("SetWindowSubclass"))?;
            let remove = GetProcAddress(lib, s!("RemoveWindowSubclass"))?;
            let def = GetProcAddress(lib, s!("DefSubclassProc"))?;
            Some(Comctl {
                set: std::mem::transmute::<RawFn, SetFn>(set),
                remove: std::mem::transmute::<RawFn, RemoveFn>(remove),
                def: std::mem::transmute::<RawFn, DefFn>(def),
            })
        })
        .as_ref()
    }

    #[allow(non_snake_case)]
    unsafe fn SetWindowSubclass(h: HWND, f: Option<SubclassProc>, id: usize, data: usize) -> windows::Win32::Foundation::BOOL {
        windows::Win32::Foundation::BOOL(comctl().map(|c| (c.set)(h, f, id, data)).unwrap_or(0))
    }

    #[allow(non_snake_case)]
    unsafe fn RemoveWindowSubclass(h: HWND, f: Option<SubclassProc>, id: usize) -> windows::Win32::Foundation::BOOL {
        windows::Win32::Foundation::BOOL(comctl().map(|c| (c.remove)(h, f, id)).unwrap_or(0))
    }

    #[allow(non_snake_case)]
    unsafe fn DefSubclassProc(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
        match comctl() {
            Some(c) => (c.def)(h, m, w, l),
            None => DefWindowProcW(h, m, w, l),
        }
    }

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
        woken().lock().unwrap_or_else(|e| e.into_inner()).insert(label.clone());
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
        super::catch_up(&label);
    }

    unsafe extern "system" fn wake_on_show(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _id: usize,
        _data: usize,
    ) -> LRESULT {
        crate::failsafe::guard::ffi_guard_else(
            "suspend.wake_on_show",
            || unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) },
            || unsafe { wake_on_show_guarded(hwnd, msg, wparam, lparam) },
        )
    }

    unsafe fn wake_on_show_guarded(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        let showing = match msg {
            WM_SHOWWINDOW => wparam.0 != 0,
            WM_WINDOWPOSCHANGING => {
                let pos = lparam.0 as *const WINDOWPOS;
                !pos.is_null() && ((*pos).flags.0 & SWP_SHOWWINDOW.0) != 0
            }
            _ => false,
        };
        // Quit hides and closes the page: nothing to wake then.
        if showing && !crate::commands::power::quitting() {
            wake_hwnd(hwnd);
        } else if msg == WM_NCDESTROY {
            if let Some((_, label)) = ASLEEP.with(|m| m.borrow_mut().remove(&(hwnd.0 as isize))) {
                suspended().lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
                super::had().lock().unwrap_or_else(|e| e.into_inner()).remove(&label);
            }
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

    #[test]
    fn a_woken_page_is_sent_only_what_changed_while_it_slept() {
        let a = hash_of(&serde_json::json!({ "theme": "obsidian" }));
        let b = hash_of(&serde_json::json!({ "theme": "paper" }));
        assert_ne!(a, b);
        assert_eq!(a, hash_of(&serde_json::json!({ "theme": "obsidian" })));
        assert_eq!(stale((a, 1), (a, 1)), (false, false), "nothing changed: nothing is sent");
        assert_eq!(stale((a, 1), (b, 1)), (true, false));
        assert_eq!(stale((a, 1), (a, 2)), (false, true));
    }

    #[test]
    fn quit_wakes_and_suspends_nothing() {
        let me = include_str!("suspend.rs");
        let me = &me[..me.find("#[cfg(test)]").unwrap()];
        assert_eq!(me.matches("power::quitting()").count(), 3, "wake, the watching loop and the show subclass");
    }
}
