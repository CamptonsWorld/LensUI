//! The tour window (docs/plans/guide-and-tutorial.md, wave 2): a see-through, full-screen window
//! that dims one whole display during a desktop tour, so the Top Bar orb, Quick settings and the
//! Dock can each be lit in turn. Built on first use from its tauri.conf.json entry (`tour`,
//! `create: false`), shown over the display under the pointer, hidden when the tour ends. It
//! never opens by itself: only a tour the person started shows it.
use tauri::{AppHandle, Manager};

pub(crate) const LABEL: &str = "tour";

/// The whole display, in physical pixels: the Top Bar and the Dock sit inside it. Pure (tested).
pub(crate) fn cover_rect(position: (i32, i32), size: (u32, u32)) -> (i32, i32, u32, u32) {
    (position.0, position.1, size.0.max(1), size.1.max(1))
}

fn show(app: &AppHandle) -> Result<(), String> {
    let win = match app.get_webview_window(LABEL) {
        Some(w) => w,
        None => crate::app::setup::build_window_from_config(app, LABEL).ok_or("The tour window could not be created.")?,
    };
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    if let Some(m) = monitor {
        let (x, y, w, h) = cover_rect((m.position().x, m.position().y), (m.size().width, m.size().height));
        let _ = crate::app::place::place_window(&win, x, y, w, h);
    }
    let _ = win.set_always_on_top(true);
    let _ = crate::app::place::show_window(&win);
    let _ = win.set_focus();
    Ok(())
}

/// Shows the tour window over the display under the pointer (builds it the first time).
#[tauri::command]
pub(crate) async fn tour_show(app: AppHandle) -> Result<(), String> {
    // Building a webview on the IPC thread that waits for it can hang on Windows.
    tauri::async_runtime::spawn_blocking(move || show(&app))
        .await
        .map_err(|_| "Couldn't open the tour.".to_string())?
}

/// Hides the tour window. Safe to call when it doesn't exist.
#[tauri::command]
pub(crate) fn tour_hide(app: AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = crate::app::place::hide_window(&w);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn covers_the_whole_display() {
        assert_eq!(cover_rect((0, 0), (1920, 1080)), (0, 0, 1920, 1080));
        assert_eq!(cover_rect((-2560, -200), (2560, 1440)), (-2560, -200, 2560, 1440));
        assert_eq!(cover_rect((0, 0), (0, 0)), (0, 0, 1, 1));
    }
}
