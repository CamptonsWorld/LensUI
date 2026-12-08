//! The gesture HUD (docs/GESTURES.md): a small card above the Dock that shows what camera
//! gestures see while you use them on the desktop. "Hold your palm still" with a filling ring,
//! "Lens is awake", the move you're making, what it did ("Next desktop", with a tick), why it
//! couldn't, and "almost" when a move fell just short.
//!
//! One window: transparent, always on top, never focused, and every click goes through it to
//! whatever is behind. Built the first time a hand is seen with gestures on, hidden when the hand
//! has gone, closed with Lens. Only the card's words and the gesture's name reach it, never the
//! camera picture.

use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

pub const LABEL: &str = "gesturehud";
/// Logical size, and how far its bottom edge sits above the bottom of the screen (clear of the Dock).
pub const WIDTH: f64 = 460.0;
pub const HEIGHT: f64 = 132.0;
pub const BOTTOM: f64 = 132.0;
/// The card's state, for the HUD page.
pub const EVT_HUD: &str = "lens://gestures/hud";

/// The last card, so a HUD page that was still loading can catch up.
static LAST: Mutex<Option<serde_json::Value>> = Mutex::new(None);
/// One build or show at a time.
static BUSY: Mutex<()> = Mutex::new(());

/// Where the card goes on a monitor, in physical pixels: bottom centre, above the Dock.
pub fn place(mon_x: i32, mon_y: i32, mon_w: u32, mon_h: u32, scale: f64) -> (i32, i32, u32, u32) {
    let s = if scale.is_finite() && scale > 0.0 { scale } else { 1.0 };
    let w = ((WIDTH * s).round() as u32).min(mon_w.max(1));
    let h = ((HEIGHT * s).round() as u32).min(mon_h.max(1));
    let bottom = (BOTTOM * s).round() as u32;
    let y = mon_y + mon_h.saturating_sub(h + bottom) as i32;
    (mon_x + (mon_w.saturating_sub(w) / 2) as i32, y, w, h)
}

/// A card is on screen when it says so (`show: true`); anything else hides it.
pub fn wants_shown(card: &serde_json::Value) -> bool {
    card.get("show").and_then(|v| v.as_bool()).unwrap_or(false)
}

/// From the gestures window: the card to show now, or `{ show: false }` to hide it.
#[tauri::command]
pub(crate) fn gestures_hud(app: AppHandle, card: serde_json::Value) {
    // Only small, flat cards: a phase, a gesture name, a few words and a number or two.
    if card.to_string().len() > 2048 {
        return;
    }
    *LAST.lock().unwrap_or_else(|e| e.into_inner()) = Some(card.clone());
    let show = wants_shown(&card);
    // Windows are built off the main thread (a sync command runs on it).
    std::thread::spawn(move || {
        let _one = BUSY.lock().unwrap_or_else(|e| e.into_inner());
        win::apply(&app, show);
        let _ = app.emit_to(LABEL, EVT_HUD, card);
    });
}

/// From the HUD page when it loads: the card it missed.
#[tauri::command]
pub(crate) fn gestures_hud_last() -> Option<serde_json::Value> {
    LAST.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

#[cfg(windows)]
mod win {
    use super::{place, LABEL};
    use std::ffi::c_void;
    use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, ShowWindow, GWL_EXSTYLE, SW_HIDE, SW_SHOWNOACTIVATE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT};

    fn hwnd_of(w: &tauri::WebviewWindow) -> Option<HWND> {
        crate::app::fastwin::FastWin::fast_hwnd(w).ok().map(|h| HWND(h.0 as *mut c_void))
    }

    fn ensure(app: &AppHandle) -> Option<tauri::WebviewWindow> {
        if let Some(w) = app.get_webview_window(LABEL) {
            return Some(w);
        }
        if crate::commands::power::quitting() {
            return None;
        }
        let w = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("index.html?surface=gesturehud".into()))
            .title("Lens gestures")
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .shadow(false)
            .visible(false)
            .focused(false)
            .build()
            .ok()?;
        // Every click goes to whatever is behind the card, and it is never activated.
        let _ = w.set_ignore_cursor_events(true);
        if let Some(h) = hwnd_of(&w) {
            unsafe {
                let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
                SetWindowLongPtrW(h, GWL_EXSTYLE, ex | (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0 | WS_EX_TRANSPARENT.0) as isize);
            }
        }
        Some(w)
    }

    pub fn apply(app: &AppHandle, show: bool) {
        if !show {
            if let Some(w) = app.get_webview_window(LABEL) {
                if let Some(h) = hwnd_of(&w) {
                    unsafe {
                        let _ = ShowWindow(h, SW_HIDE);
                    }
                }
            }
            return;
        }
        let Some(w) = ensure(app) else { return };
        if !w.is_visible().unwrap_or(false) {
            // On the screen the mouse is on (where the person is looking), else the main one.
            let mon = app
                .cursor_position()
                .ok()
                .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
                .or_else(|| w.primary_monitor().ok().flatten());
            if let Some(m) = mon {
                let (x, y, width, height) = place(m.position().x, m.position().y, m.size().width, m.size().height, m.scale_factor());
                let _ = w.set_position(PhysicalPosition::new(x, y));
                let _ = w.set_size(PhysicalSize::new(width, height));
            }
            if let Some(h) = hwnd_of(&w) {
                unsafe {
                    let _ = ShowWindow(h, SW_SHOWNOACTIVATE);
                }
            }
            let _ = w.set_always_on_top(true);
            let _ = w.set_ignore_cursor_events(true);
        }
    }
}

#[cfg(not(windows))]
mod win {
    pub fn apply(_app: &tauri::AppHandle, _show: bool) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_card_sits_bottom_centre_above_the_dock() {
        // 1920x1080 at 100 %: 460 wide, centred, its bottom 132 px above the screen's.
        assert_eq!(place(0, 0, 1920, 1080, 1.0), (730, 816, 460, 132));
        // At 150 % everything scales, and a second screen keeps its offset.
        let (x, y, w, h) = place(1920, 0, 2560, 1440, 1.5);
        assert_eq!((w, h), (690, 198));
        assert_eq!(x, 1920 + (2560 - 690) / 2);
        assert_eq!(y, 1440 - 198 - 198);
        // Never wider than a tiny screen.
        assert_eq!(place(0, 0, 300, 200, 1.0).2, 300);
    }

    #[test]
    fn only_a_card_that_asks_is_shown() {
        assert!(wants_shown(&serde_json::json!({ "show": true, "phase": "wake" })));
        assert!(!wants_shown(&serde_json::json!({ "show": false })));
        assert!(!wants_shown(&serde_json::json!({ "phase": "wake" })));
    }
}
