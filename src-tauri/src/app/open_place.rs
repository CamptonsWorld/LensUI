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
pub(crate) const KEPT_CLEAR: [&str; 5] = ["apps", "cleaner", "studio", "arcade", "buddy"];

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

/// Shortest a resizable window is made to fit below the Top Bar, in physical px.
const MIN_FIT_H: i32 = 240;

/// Pure: a new app window whose top edge sits under the Top Bar (`bar`, the bar's own rect) moves
/// down to just below it, so its title bar isn't covered and the bar doesn't have to hide (0.7.3
/// clean-PC check: Notepad opened under the bar, the bar hid, and its clock and keys went with
/// it). A resizable window that would then run past the work area's bottom is made shorter.
/// None when the window is already clear of the bar.
pub(crate) fn below_top_bar(win: Rect, bar: Rect, work_bottom: i32, resizable: bool) -> Option<Rect> {
    let (x, y, w, h) = win;
    let (bx, by, bw, bh) = bar;
    let bar_bottom = by + bh;
    let across = x < bx + bw && x + w > bx;
    if w <= 0 || h <= 0 || bh <= 0 || !across || y >= bar_bottom || y + h <= by {
        return None;
    }
    let room = work_bottom - bar_bottom;
    let h = if resizable && bar_bottom + h > work_bottom && room >= MIN_FIT_H { room } else { h };
    Some((x, bar_bottom, w, h))
}

/// Lens's Top Bars on screen now, as `(x, y, w, h)`. Read without a message to Lens's main thread.
#[cfg(windows)]
fn shown_top_bars() -> Vec<Rect> {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, GetWindowRect, GetWindowThreadProcessId, InternalGetWindowText, IsWindowVisible};
    unsafe extern "system" fn each(hwnd: HWND, lparam: LPARAM) -> BOOL {
        crate::failsafe::guard::ffi_guard("open_place.top_bars", BOOL(1), || {
            let out = &mut *(lparam.0 as *mut Vec<Rect>);
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid != std::process::id() || !IsWindowVisible(hwnd).as_bool() {
                return BOOL(1);
            }
            let mut buf = [0u16; 32];
            let n = InternalGetWindowText(hwnd, &mut buf).max(0) as usize;
            if String::from_utf16_lossy(&buf[..n.min(buf.len())]) != "Lens Top Bar" {
                return BOOL(1);
            }
            let mut r = RECT::default();
            if GetWindowRect(hwnd, &mut r).is_ok() {
                out.push((r.left, r.top, r.right - r.left, r.bottom - r.top));
            }
            BOOL(1)
        })
    }
    let mut out: Vec<Rect> = Vec::new();
    // SAFETY: the callback only reads window state and writes into `out`, which outlives the call.
    unsafe {
        let _ = EnumWindows(Some(each), LPARAM(&mut out as *mut Vec<Rect> as isize));
    }
    out
}

/// The window belongs to a game, an anti-cheat process or a shell host (`win_rules`), or its
/// process can't be read (left alone too).
#[cfg(windows)]
unsafe fn protected_window(h: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    let mut pid = 0u32;
    GetWindowThreadProcessId(h, Some(&mut pid));
    let Ok(ph) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return true };
    let mut buf = [0u16; 520];
    let mut len = buf.len() as u32;
    let ok = QueryFullProcessImageNameW(ph, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
    let _ = CloseHandle(ph);
    !ok || crate::win_rules::is_protected_process(&String::from_utf16_lossy(&buf[..len as usize]))
}

/// Moves another app's window, just shown for the first time, clear of the Top Bar when its
/// title bar would be under it. Normal captioned windows only: never maximised, minimised,
/// full-screen, topmost or tool windows, and never a game's. Off while the Top Bar is off or always hidden.
#[cfg(windows)]
pub(crate) fn keep_new_window_clear(hwnd: isize) {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowRect, IsIconic, IsWindowVisible, IsZoomed, SetWindowPos, GWL_EXSTYLE, GWL_STYLE,
        SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER, WS_CAPTION, WS_CHILD,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_THICKFRAME,
    };
    let cfg = crate::config::snapshot();
    if !cfg.top_bar.enabled || cfg.top_bar.auto_hide == "always" {
        return;
    }
    // SAFETY: plain reads of another window's state, and one asynchronous move (never waits on it).
    unsafe {
        let h = HWND(hwnd as *mut _);
        if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() || IsZoomed(h).as_bool() {
            return;
        }
        let style = GetWindowLongW(h, GWL_STYLE) as u32;
        let ex = GetWindowLongW(h, GWL_EXSTYLE) as u32;
        if style & WS_CAPTION.0 != WS_CAPTION.0 || style & WS_CHILD.0 != 0 {
            return;
        }
        if ex & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0 | WS_EX_TOPMOST.0) != 0 {
            return;
        }
        // Games and anti-cheat processes are never moved (AGENTS.md §3.4): a game's first window
        // is often a small one it is about to make full screen.
        if protected_window(h) {
            return;
        }
        let mut r = RECT::default();
        if GetWindowRect(h, &mut r).is_err() {
            return;
        }
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST), &mut mi).as_bool() {
            return;
        }
        let m = mi.rcMonitor;
        if r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom {
            return; // full screen: a game or a video, left alone
        }
        let win = (r.left, r.top, r.right - r.left, r.bottom - r.top);
        let resizable = style & WS_THICKFRAME.0 != 0;
        for bar in shown_top_bars() {
            if let Some((x, y, w, nh)) = below_top_bar(win, bar, mi.rcWork.bottom, resizable) {
                let mut flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
                if nh == win.3 {
                    flags |= SWP_NOSIZE;
                }
                let _ = SetWindowPos(h, None, x, y, w, nh, flags);
                crate::tester::log("info", "surface", &format!("a new window opened under the Top Bar: moved down to y {y}"));
                return;
            }
        }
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
        let surfaces = include_str!("../commands/surfaces.rs").replace("\r\n", "\n");
        let glide = &surfaces[surfaces.find("pub(crate) fn glide_show_surface").unwrap()..];
        let glide = &glide[..glide.find("\n}\n").unwrap()];
        assert!(glide.find("carry_to_invoker(app, label)").unwrap() < glide.find("open_place::keep_clear(app, label)").unwrap());
        let host = include_str!("../browser/host.rs").replace("\r\n", "\n");
        let open = &host[host.find("pub fn open_frame").unwrap()..];
        let open = &open[..open.find("\n}\n").unwrap()];
        let placed = open.find("place_fresh_frame(app, &window)").unwrap();
        assert!(open.find("apply_frame(&window, unified)").unwrap() < placed && placed < open.find("let _ = window.show();").unwrap());
    }

    #[test]
    fn a_new_window_under_the_top_bar_moves_just_below_it() {
        let bar = (0, 0, 1920, 34);
        // Notepad's first spot on a fresh PC: its title bar under the bar.
        assert_eq!(below_top_bar((26, 26, 900, 600), bar, 1032, true), Some((26, 34, 900, 600)));
        // Already clear, or on another screen: left alone.
        assert_eq!(below_top_bar((26, 40, 900, 600), bar, 1032, true), None);
        assert_eq!(below_top_bar((2000, 0, 900, 600), bar, 1032, true), None);
        // Too tall for the room left: a resizable window is made shorter, a fixed one keeps its size.
        assert_eq!(below_top_bar((0, 0, 1000, 1032), bar, 1032, true), Some((0, 34, 1000, 998)));
        assert_eq!(below_top_bar((0, 0, 1000, 1032), bar, 1032, false), Some((0, 34, 1000, 1032)));
        // A hidden bar (no height) moves nothing.
        assert_eq!(below_top_bar((26, 26, 900, 600), (0, 0, 1920, 0), 1032, true), None);
    }
}
