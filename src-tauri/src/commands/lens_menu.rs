//! The Lens menu (docs/plans/lens-menu.md): what a right-click on the Top Bar's Lens orb opens.
//! A small card at the top-left corner, just under the orb, with About Lens, Settings, the Lens
//! Store, Force quit and the power actions. The window (`lensmenu`) is built on first open from
//! its tauri.conf.json entry and closes on a pick, Esc, a click elsewhere or a second right-click.
use crate::app::fastwin::FastWin as _;
use crate::AppState;
use tauri::{AppHandle, Emitter, Manager};

pub(crate) const LABEL: &str = "lensmenu";
/// Sent to the menu each time it opens, so it resets (focus on the first row, nothing armed).
pub(crate) const EVT_OPEN: &str = "lens://lensmenu/open";
/// Card size in logical pixels.
pub(crate) const CARD_W: f64 = 248.0;
pub(crate) const CARD_H: f64 = 364.0;
/// Gap under the bar and from the screen's left edge, in logical pixels.
pub(crate) const MARGIN: f64 = 6.0;

/// Where the card goes (physical pixels). `screen` is the monitor, `bar_h` the Top Bar's height
/// and `anchor_x` the orb's left edge on screen when known. Under the bar, lined up with the orb,
/// kept inside the monitor and never taller than the room below the bar.
pub(crate) fn card_rect(screen: (i32, i32, u32, u32), bar_h: i32, scale: f64, anchor_x: Option<i32>) -> (i32, i32, u32, u32) {
    let (sx, sy, sw, sh) = screen;
    let scale = if scale.is_finite() && scale > 0.0 { scale } else { 1.0 };
    let m = (MARGIN * scale).round() as i32;
    let w = ((CARD_W * scale).round() as i32).min(sw as i32 - 2 * m).max(1);
    let top = sy + bar_h.max(0) + m;
    let h = ((CARD_H * scale).round() as i32).min(sy + sh as i32 - top - m).max(1);
    let right_most = sx + sw as i32 - w - m;
    let x = anchor_x.unwrap_or(sx + m).clamp(sx + m, right_most.max(sx + m));
    (x, top, w as u32, h as u32)
}

fn place(app: &AppHandle, win: &tauri::WebviewWindow, anchor_x: Option<i32>) {
    let state = app.state::<AppState>();
    let cfg = state.config.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(m) = monitor else { return };
    let scale = m.scale_factor();
    let bar_h = ((cfg.top_bar.height as f64) * scale) as i32 + if cfg.top_bar.floating { (10.0 * scale) as i32 } else { 0 };
    let (x, y, w, h) = card_rect((m.position().x, m.position().y, m.size().width, m.size().height), bar_h, scale, anchor_x);
    crate::app::place::place_window(win, x, y, w, h);
}

fn is_showing(app: &AppHandle) -> bool {
    app.get_webview_window(LABEL).map(|w| w.fast_is_visible().unwrap_or(false)).unwrap_or(false)
}

fn show(app: &AppHandle, anchor_x: Option<i32>) -> Result<(), String> {
    let win = match app.get_webview_window(LABEL) {
        Some(w) => w,
        None => crate::app::setup::build_window_from_config(app, LABEL).ok_or("The Lens menu window could not be created.")?,
    };
    place(app, &win, anchor_x);
    let _ = app.emit_to(LABEL, EVT_OPEN, ());
    crate::app::place::show_window(&win);
    let _ = win.set_focus();
    Ok(())
}

/// Right-click on the orb: opens the menu, or closes it when it's already showing.
/// `anchor_x` is the orb's left edge in physical screen pixels. Returns whether it will show.
#[tauri::command]
pub(crate) fn toggle_lens_menu(app: AppHandle, anchor_x: Option<i32>) -> Result<bool, String> {
    if is_showing(&app) {
        lens_menu_hide(app);
        return Ok(false);
    }
    // Building a webview on the IPC thread that waits for it can hang on Windows.
    tauri::async_runtime::spawn_blocking(move || {
        if let Err(e) = show(&app, anchor_x) {
            eprintln!("[Lens UI] lens menu: open failed ({e})");
        }
    });
    Ok(true)
}

/// Hides the menu (a pick, Esc, focus moving away). Safe to call when it doesn't exist.
#[tauri::command]
pub(crate) fn lens_menu_hide(app: AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        crate::app::place::hide_window(&w);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_sits_under_the_bar_at_the_left_edge() {
        let (x, y, w, h) = card_rect((0, 0, 1920, 1080), 34, 1.0, None);
        assert_eq!((x, y, w, h), (6, 40, 248, 364));
    }

    #[test]
    fn card_lines_up_with_the_orb_and_scales() {
        let (x, y, w, _) = card_rect((1920, 0, 2560, 1440), 51, 1.5, Some(1930));
        assert_eq!(w, 372);
        assert_eq!(x, 1930);
        assert_eq!(y, 51 + 9);
    }

    #[test]
    fn card_stays_on_a_small_screen() {
        let (x, y, w, h) = card_rect((0, 0, 200, 300), 34, 1.0, Some(500));
        assert_eq!(w, 188);
        assert_eq!(x, 6);
        assert_eq!(y + h as i32, 300 - 6);
    }

    #[test]
    fn bad_scale_falls_back_to_one() {
        assert_eq!(card_rect((0, 0, 1000, 800), 34, f64::NAN, None), card_rect((0, 0, 1000, 800), 34, 1.0, None));
    }
}
