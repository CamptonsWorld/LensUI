//! Freezes tabs that have been out of sight for a while (docs/plans/browser-performance.md, P2).
//!
//! What Edge's sleeping tabs and Chrome's tab freezing do, through WebView2's own calls: a tab
//! that has not been on screen for [`FREEZE_AFTER`] is asked to use less memory
//! (`MemoryUsageTargetLevel = Low`) and suspended (`TrySuspend`: its timers, animations and
//! scripts stop and Windows may reuse its memory). Unlike sleeping (the webview is closed), a
//! frozen tab keeps everything: its back and forward list, what was typed, where it was scrolled,
//! a half-played video. It wakes at once.
//!
//! Waking: the engine resumes a webview by itself when it is shown, and `layout` sets its memory
//! back to normal just before. Anything else that talks to a tab (`host::eval_op`) wakes it first,
//! so a frozen page never makes Lens wait for an answer it can't give.
//!
//! Never frozen: a tab on screen, the Glance, a tab making sound or in the mini player, a tab with
//! unsaved input, and messenger web apps (Lens Messages reads their unread count from the title).
//! Nothing here changes how a tab looks; the tab list still shows it as open.

use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use tauri::Webview;

/// Out of sight this long before a tab is frozen. Chrome freezes background tabs after five
/// minutes when it saves energy; Lens does the same for every hidden tab.
pub const FREEZE_AFTER: Duration = Duration::from_secs(5 * 60);

struct Book {
    /// Tab id → when it was last on screen (or first seen hidden).
    seen: HashMap<String, Instant>,
    frozen: HashSet<String>,
}

fn book() -> std::sync::MutexGuard<'static, Book> {
    static B: OnceLock<Mutex<Book>> = OnceLock::new();
    B.get_or_init(|| Mutex::new(Book { seen: HashMap::new(), frozen: HashSet::new() })).lock().unwrap_or_else(|e| e.into_inner())
}

/// `layout` placed these tabs on screen now.
pub fn on_screen(ids: &[String]) {
    let now = Instant::now();
    let mut b = book();
    for id in ids {
        b.seen.insert(id.clone(), now);
    }
}

/// What one tab is, for [`should_freeze`]. Pure facts, so the choice is tested without a window.
#[derive(Debug, Clone, Default)]
pub struct Facts {
    pub on_screen: bool,
    pub audible: bool,
    pub muted: bool,
    pub pip: bool,
    pub busy: bool,
    pub messenger: bool,
    pub frozen: bool,
    pub hidden_for: Duration,
}

pub fn should_freeze(f: &Facts) -> bool {
    !f.on_screen && !f.frozen && !(f.audible && !f.muted) && !f.pip && !f.busy && !f.messenger && f.hidden_for >= FREEZE_AFTER
}

/// The live tabs to freeze now. Tabs first met here start their hidden time now.
pub fn candidates(live: &[(String, Facts)]) -> Vec<String> {
    let now = Instant::now();
    let mut b = book();
    let mut out = vec![];
    for (id, facts) in live {
        let since = *b.seen.entry(id.clone()).or_insert(now);
        let mut f = facts.clone();
        f.frozen = b.frozen.contains(id);
        f.hidden_for = now.saturating_duration_since(since);
        if should_freeze(&f) {
            out.push(id.clone());
        }
    }
    out
}

/// The tab closed or went to sleep: forget it.
pub fn gone(tab_id: &str) {
    let mut b = book();
    b.frozen.remove(tab_id);
    b.seen.remove(tab_id);
}

/// Freezes one hidden tab. The caller holds the layout lock and has checked it is off screen.
pub fn freeze(tab_id: &str, view: &Webview) {
    book().frozen.insert(tab_id.to_string());
    #[cfg(windows)]
    win::suspend(view);
    #[cfg(not(windows))]
    let _ = view;
    crate::tester::log("info", "browser", &format!("tab {tab_id} frozen (out of sight {} min)", FREEZE_AFTER.as_secs() / 60));
}

/// Wakes a frozen tab: normal memory and resumed. Shown or not; does nothing for a tab that is
/// not frozen.
pub fn thaw(tab_id: &str, view: &Webview) {
    if !book().frozen.remove(tab_id) {
        return;
    }
    #[cfg(windows)]
    win::resume(view);
    #[cfg(not(windows))]
    let _ = view;
}

#[cfg(windows)]
mod win {
    use tauri::Webview;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::TrySuspendCompletedHandler;
    use windows_core::Interface;

    pub fn suspend(view: &Webview) {
        let _ = view.with_webview(|pv| {
            crate::failsafe::guard::ffi_guard("browser.freeze", (), || unsafe {
                let controller = pv.controller();
                // TrySuspend needs the controller hidden; a hidden tab already is, this makes sure.
                let mut visible: windows_core::BOOL = false.into();
                let _ = controller.IsVisible(&mut visible);
                if visible.as_bool() {
                    return;
                }
                let Ok(core) = controller.CoreWebView2() else { return };
                if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                    let _ = c19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
                }
                if let Ok(c3) = core.cast::<ICoreWebView2_3>() {
                    let done = TrySuspendCompletedHandler::create(Box::new(|_r, _ok| Ok(())));
                    let _ = c3.TrySuspend(&done);
                }
            });
        });
    }

    pub fn resume(view: &Webview) {
        let _ = view.with_webview(|pv| {
            crate::failsafe::guard::ffi_guard("browser.thaw", (), || unsafe {
                let Ok(core) = pv.controller().CoreWebView2() else { return };
                if let Ok(c19) = core.cast::<ICoreWebView2_19>() {
                    let _ = c19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
                }
                if let Ok(c3) = core.cast::<ICoreWebView2_3>() {
                    let _ = c3.Resume();
                }
            });
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hidden(min: u64) -> Facts {
        Facts { hidden_for: Duration::from_secs(min * 60), ..Default::default() }
    }

    #[test]
    fn only_quiet_tabs_out_of_sight_long_enough_freeze() {
        assert!(should_freeze(&hidden(5)));
        assert!(!should_freeze(&hidden(4)), "not yet");
        assert!(!should_freeze(&Facts { on_screen: true, ..hidden(60) }), "on screen");
        assert!(!should_freeze(&Facts { audible: true, ..hidden(60) }), "making sound");
        assert!(should_freeze(&Facts { audible: true, muted: true, ..hidden(60) }), "muted sound may freeze");
        assert!(!should_freeze(&Facts { pip: true, ..hidden(60) }), "mini player");
        assert!(!should_freeze(&Facts { busy: true, ..hidden(60) }), "unsaved input");
        assert!(!should_freeze(&Facts { messenger: true, ..hidden(60) }), "messenger badge");
        assert!(!should_freeze(&Facts { frozen: true, ..hidden(60) }), "already frozen");
    }

    #[test]
    fn a_tab_first_met_hidden_starts_its_time_then() {
        let id = "freeze-test-new".to_string();
        assert!(candidates(&[(id.clone(), Facts::default())]).is_empty(), "hidden time starts at zero");
        gone(&id);
        on_screen(&[id.clone()]);
        assert!(candidates(&[(id.clone(), Facts::default())]).is_empty(), "just on screen");
        gone(&id);
    }
}
