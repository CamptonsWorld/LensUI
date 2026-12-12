//! Lens's own app windows open clear of the Top Bar and the Dock (0.7.3 clean-PC check: after
//! setup Lens Apps opened where Windows put it, full height over the Top Bar and the Dock, and
//! Lens Browser opened in the top-left corner under the Top Bar).
//!
//! The free space on a display is its Windows work area less the Top Bar at the top and the Dock
//! on its edge. A window that already sits inside it is left where the person put it; one that
//! doesn't is fitted (never larger than it was) and centred there. Lens Browser, built fresh on
//! every open, is sized to the free space and centred.

use crate::app::fastwin::FastWin as _;
use crate::*;

/// `(x, y, w, h)` in physical px.
pub(crate) type Rect = (i32, i32, i32, i32);

/// The app windows this applies to. Lens Music is left out: it has its own modes and sizes.
pub(crate) const KEPT_CLEAR: [&str; 4] = ["apps", "cleaner", "studio", "arcade"];

/// Space kept between a fitted window and the edges of the free space, in logical px.
const MARGIN: f64 = 12.0;

/// Pure: the part of a display's work area the Top Bar and the Dock leave free. `top_bar` is the
/// Top Bar's depth and `dock` the Dock's depth with its edge ("bottom", "top", "left", "right"),
/// both in logical px; `scale` turns them into physical px.
pub(crate) fn free_area(work: Rect, scale: f64, top_bar: f64, dock: Option<(&str, f64)>) -> Rect {
    let (mut x, mut y, mut w, mut h) = work;
    let px = |v: f64| (v * scale).round() as i32;
    let bar = px(top_bar).clamp(0, h / 3);
    y += bar;
    h -= bar;
    if let Some((edge, depth)) = dock {
        match edge {
            "top" => {
                let d = px(depth).clamp(0, h / 3);
                y += d;
                h -= d;
            }
            "left" => {
                let d = px(depth).clamp(0, w / 3);
                x += d;
                w -= d;
            }
            "right" => w -= px(depth).clamp(0, w / 3),
            _ => h -= px(depth).clamp(0, h / 3),
        }
    }
    (x, y, w.max(1), h.max(1))
}

/// Pure: where a window at `rect` goes so it sits inside `area` with `margin` px to spare, or
/// None when it is inside already. It keeps its size where that fits and is centred.
pub(crate) fn fit_inside(rect: Rect, area: Rect, margin: i32) -> Option<Rect> {
    let (x, y, w, h) = rect;
    let (ax, ay, aw, ah) = area;
    if x >= ax && y >= ay && x + w <= ax + aw && y + h <= ay + ah {
        return None;
    }
    let m = margin.max(0).min(aw / 8).min(ah / 8);
    let w2 = w.min(aw - 2 * m).max(1);
    let h2 = h.min(ah - 2 * m).max(1);
    Some((ax + (aw - w2) / 2, ay + (ah - h2) / 2, w2, h2))
}

/// Pure: a fresh Lens Browser window: the free space less a margin, at most `max` (physical px),
/// centred.
pub(crate) fn browser_rect(area: Rect, margin: i32, max: (i32, i32)) -> Rect {
    let (ax, ay, aw, ah) = area;
    let m = margin.max(0).min(aw / 8).min(ah / 8);
    let w = (aw - 2 * m).min(max.0).max(1);
    let h = (ah - 2 * m).min(max.1).max(1);
    (ax + (aw - w) / 2, ay + (ah - h) / 2, w, h)
}

/// The free space on `mon` with Lens's bars as set now, and the display's scale.
pub(crate) fn free_area_on(mon: &tauri::window::Monitor) -> (Rect, f64) {
    let cfg = crate::config::snapshot();
    let scale = mon.scale_factor();
    let work = mon.work_area();
    let work = (work.position.x, work.position.y, work.size.width as i32, work.size.height as i32);
    let top_bar = if cfg.top_bar.enabled {
        cfg.top_bar.height as f64 + if cfg.top_bar.floating { 10.0 } else { 0.0 }
    } else {
        0.0
    };
    let dock = (crate::win_previews::clamp_icon_size(cfg.dock.icon_size) + 26.0 + cfg.dock.grounded_margin_bottom as f64, cfg.dock.position.as_str());
    (free_area(work, scale, top_bar, Some((dock.1, dock.0))), scale)
}

/// Before `label` shows: when it isn't inside the free space of the display it is on, fit and
/// centre it there. Maximised, full-screen and minimised windows are left alone.
pub(crate) fn keep_clear(app: &AppHandle, label: &str) {
    if !KEPT_CLEAR.contains(&label) {
        return;
    }
    let Some(win) = app.get_webview_window(label) else { return };
    if win.is_maximized().unwrap_or(false) || win.is_fullscreen().unwrap_or(false) || win.is_minimized().unwrap_or(false) {
        return;
    }
    let (Ok(pos), Ok(size)) = (win.fast_outer_position(), win.fast_outer_size()) else { return };
    let mon = win
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| crate::app::invoker::invoking_monitor(app, &crate::app::watcher::lens_monitor_pref(app)));
    let Some(mon) = mon else { return };
    let (area, scale) = free_area_on(&mon);
    let rect = (pos.x, pos.y, size.width as i32, size.height as i32);
    if let Some((x, y, w, h)) = fit_inside(rect, area, (MARGIN * scale).round() as i32) {
        crate::tester::log("info", "surface", &format!("{label}: opened clear of the Top Bar and Dock at ({x}, {y}) {w}x{h}"));
        crate::app::place::place_window(&win, x, y, w as u32, h as u32);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = (0, 0, 1920, 1080);

    #[test]
    fn the_free_space_leaves_out_the_top_bar_and_the_dock() {
        assert_eq!(free_area(SCREEN, 1.0, 34.0, Some(("bottom", 76.0))), (0, 34, 1920, 970));
        assert_eq!(free_area(SCREEN, 1.5, 34.0, Some(("bottom", 76.0))), (0, 51, 1920, 915));
        assert_eq!(free_area(SCREEN, 1.0, 34.0, Some(("left", 76.0))), (76, 34, 1844, 1046));
        assert_eq!(free_area(SCREEN, 1.0, 0.0, Some(("right", 76.0))), (0, 0, 1844, 1080));
        assert_eq!(free_area(SCREEN, 1.0, 34.0, Some(("top", 76.0))), (0, 110, 1920, 970));
        // A taskbar shown by Windows is already outside the work area.
        assert_eq!(free_area((0, 0, 1920, 1032), 1.0, 34.0, None), (0, 34, 1920, 998));
        // Silly sizes never eat the screen.
        let (_, _, w, h) = free_area((0, 0, 800, 600), 3.0, 400.0, Some(("bottom", 400.0)));
        assert!(w == 800 && h >= 600 / 3, "{w}x{h}");
    }

    #[test]
    fn a_window_inside_the_free_space_stays_where_it_is() {
        let area = free_area(SCREEN, 1.0, 34.0, Some(("bottom", 76.0)));
        assert_eq!(fit_inside((440, 160, 1040, 760), area, 12), None);
    }

    #[test]
    fn lens_apps_at_windows_default_spot_is_moved_clear_of_the_bars() {
        // The clean VM: 1280x800, Lens Apps (1040x760) where Windows put it, over the Top Bar.
        let area = free_area((0, 0, 1280, 800), 1.0, 34.0, Some(("bottom", 76.0)));
        let (x, y, w, h) = fit_inside((26, 26, 1040, 760), area, 12).unwrap();
        assert_eq!((w, h), (1040, 690 - 24));
        assert!(y >= 34 && y + h <= 800 - 76, "({x}, {y}) {w}x{h}");
        assert_eq!(x, (1280 - 1040) / 2);
    }

    #[test]
    fn a_window_too_big_for_the_space_shrinks_to_fit() {
        let area = (0, 34, 1024, 658);
        let (x, y, w, h) = fit_inside((0, 0, 1280, 820), area, 12).unwrap();
        assert_eq!((x, y, w, h), (12, 46, 1000, 634));
    }

    #[test]
    fn lens_browser_fills_the_free_space_up_to_its_largest_size() {
        let area = free_area(SCREEN, 1.0, 34.0, Some(("bottom", 76.0)));
        assert_eq!(browser_rect(area, 24, (1600, 1000)), (160, 58, 1600, 922));
        let small = free_area((0, 0, 1280, 800), 1.0, 34.0, Some(("bottom", 76.0)));
        let (x, y, w, h) = browser_rect(small, 24, (1600, 1000));
        assert!(x >= 0 && y >= 34 && x + w <= 1280 && y + h <= 724, "({x}, {y}) {w}x{h}");
    }

    #[test]
    fn surfaces_and_the_browser_use_it() {
        let surfaces = include_str!("../commands/surfaces.rs");
        let glide = &surfaces[surfaces.find("pub(crate) fn glide_show_surface").unwrap()..];
        let glide = &glide[..glide.find("\n}\n").unwrap()];
        assert!(glide.find("carry_to_invoker(app, label)").unwrap() < glide.find("open_place::keep_clear(app, label)").unwrap());
        let host = include_str!("../browser/host.rs");
        let open = &host[host.find("pub fn open_frame").unwrap()..];
        let open = &open[..open.find("\n}\n").unwrap()];
        let placed = open.find("place_fresh_frame(app, &window)").unwrap();
        assert!(open.find("apply_frame(&window, unified)").unwrap() < placed && placed < open.find("let _ = window.show();").unwrap());
    }
}
