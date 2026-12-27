//! Tiling, workspace and virtual-desktop commands.

use crate::*;

#[tauri::command]
pub(crate) fn switch_virtual_desktop_cmd(direction: String) {
    if direction == "new" {
        // A desktop made from Lens starts plain: no desktop icons until the person asks for them.
        crate::app::desktop_folder::expect_new_desktop();
    }
    switch_virtual_desktop(&direction);
}

// Off the main thread: it lists every window (a process lookup each) and restores other apps'
// windows, which waits on those apps.
#[tauri::command(async)]
pub(crate) fn tile_windows_cmd(app: AppHandle, layout: String) -> Result<String, String> {
    crate::blocking::block_here(|| tile_windows_now(&app, &layout))
}

/// Arranges the windows on the screen the person is working on.
pub(crate) fn tile_windows_now(app: &AppHandle, layout: &str) -> Result<String, String> {
    let r = working_area(app, &crate::config::snapshot(), None).ok_or(NO_SCREEN)?;
    tile_windows(layout, r.x, r.y, r.w, r.h)
}

// ===== Keyboard tiling =====
const NO_SCREEN: &str = "Lens can't find that screen. Try again.";

/// What a window may fill on display `m`: all of it but Lens's bars, and Windows' own taskbar
/// while that shows. `home`: the display Lens's main bars live on (func.targetMonitor); the
/// others have a Top Bar and a Dock only when the settings give them one.
fn area_on(m: &win_monitors::MonitorInfo, cfg: &LensConfig, home: bool) -> win_tiler::TileRect {
    area_beside(m, cfg, home, cfg.top_bar.enabled)
}

/// The part of `m` that no bar of Lens lies over whatever is under it: beside a Dock and below a Top
/// Bar that never hide. The others slide away from a window (watcher::OWN_APP_LABELS), so it may go
/// where they are.
fn clear_area(m: &win_monitors::MonitorInfo, cfg: &LensConfig, home: bool) -> win_tiler::TileRect {
    area_beside(m, cfg, home, cfg.top_bar.enabled && cfg.top_bar.auto_hide == "never")
}

/// `m` less a Dock that never hides and, with `top_bar`, less the Top Bar.
fn area_beside(m: &win_monitors::MonitorInfo, cfg: &LensConfig, home: bool, top_bar: bool) -> win_tiler::TileRect {
    let px = |css: f64| (css * m.scale) as i32;
    let (mut left, mut top, mut right, mut bottom) = if cfg.func.hide_native_taskbar {
        (m.x, m.y, m.x + m.width as i32, m.y + m.height as i32)
    } else {
        (m.work_x, m.work_y, m.work_x + m.work_width as i32, m.work_y + m.work_height as i32)
    };
    let bar = match cfg.top_bar.enabled {
        true => px(cfg.top_bar.height as f64) + if cfg.top_bar.floating { px(10.0) } else { 0 },
        false => 0,
    };
    if top_bar && (home || cfg.func.per_monitor_bars) {
        top = top.max(m.y + bar);
    }
    if cfg.dock.auto_hide == "never" && (home || crate::app::extra_docks::wanted(&cfg.func.target_monitor)) {
        let dock = px(win_previews::dock_room(&cfg.dock));
        match cfg.dock.position.as_str() {
            "left" => left += dock,
            "right" => right -= dock,
            // Below the Top Bar's place, also where and while there is no Top Bar (dock_window_target).
            "top" => top = top.max(m.y + bar) + dock,
            _ => bottom -= dock,
        }
    }
    win_tiler::TileRect { x: left, y: top, w: (right - left).max(320), h: (bottom - top).max(320) }
}

/// [`clear_area`] of the display at `at`, for Lens's own full-size windows (surfaces::fit_setup_to_screen).
pub(crate) fn clear_area_at(app: &AppHandle, at: (i32, i32)) -> Option<win_tiler::TileRect> {
    let cfg = crate::config::snapshot();
    let monitors = win_monitors::list_monitors();
    let m = &monitors[win_monitors::monitor_index_at(&monitors, at.0, at.1)?];
    let home = lens_monitor(app, &cfg.func.target_monitor).ok().flatten().map(|h| (h.position().x, h.position().y));
    Some(clear_area(m, &cfg, home == Some((m.x, m.y))))
}

/// The room for windows on the display `window` is on, or, with none given, on the one the person
/// is working on. With no window open that is the display Lens lives on.
fn working_area(app: &AppHandle, cfg: &LensConfig, window: Option<isize>) -> Option<win_tiler::TileRect> {
    let monitors = win_monitors::list_monitors();
    let home = lens_monitor(app, &cfg.func.target_monitor).ok().flatten().map(|m| (m.position().x, m.position().y));
    let on = window.or_else(win_tiler::working_window).and_then(win_tiler::display_of).map(|d| (d.x, d.y)).or(home)?;
    let at = win_monitors::monitor_index_at(&monitors, on.0, on.1)?;
    Some(area_on(&monitors[at], cfg, home == Some(on)))
}

/// The room for windows on the monitor Lens lives on (func.targetMonitor), like every other
/// surface: automatic tiling works there.
pub(crate) fn tiling_work_area(app: &AppHandle, cfg: &LensConfig) -> Option<win_tiler::TileRect> {
    let home = lens_monitor(app, &cfg.func.target_monitor).ok()??;
    let monitors = win_monitors::list_monitors();
    let at = win_monitors::monitor_index_at(&monitors, home.position().x, home.position().y)?;
    Some(area_on(&monitors[at], cfg, true))
}

pub(crate) fn run_tiling(app: &AppHandle, action: &str, arg: &str) -> Result<String, String> {
    let r = working_area(app, &crate::config::snapshot(), None).ok_or(NO_SCREEN)?;
    win_tiler::run_tiling_action(action, arg, r.x, r.y, r.w, r.h)
}

/// Snaps one window on the display it is on.
pub(crate) fn snap_window(app: &AppHandle, hwnd: isize, slot: &str) -> Result<(), String> {
    let area = working_area(app, &crate::config::snapshot(), Some(hwnd)).ok_or(NO_SCREEN)?;
    win_tiler::snap_window(hwnd, slot, area)
}

// Off the main thread, like tile_windows_cmd: it lists every window and works on other apps'.
#[tauri::command(async)]
pub(crate) fn tiling_action_cmd(app: AppHandle, action: String, arg: String) -> Result<String, String> {
    crate::blocking::block_here(|| run_tiling(&app, &action, &arg))
}

/// The tiling shortcuts: key presses arrive on the main thread, the work runs on one thread of
/// its own, in the order the keys were pressed.
pub(crate) fn run_tiling_from_key(app: &AppHandle, action: &'static str, arg: &'static str) {
    use std::sync::mpsc::{channel, Sender};
    static KEYS: std::sync::Mutex<Option<Sender<(&'static str, &'static str)>>> = std::sync::Mutex::new(None);
    let mut keys = KEYS.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(tx) = keys.as_ref() {
        if tx.send((action, arg)).is_ok() {
            return;
        }
    }
    let (tx, rx) = channel::<(&'static str, &'static str)>();
    let worker = app.clone();
    let spawned = std::thread::Builder::new().name("lens-tiling-keys".into()).spawn(move || {
        while let Ok((action, arg)) = rx.recv() {
            let _ = crate::failsafe::guard::guard("tiling.key", || run_tiling(&worker, action, arg));
        }
    });
    if spawned.is_ok() && tx.send((action, arg)).is_ok() {
        *keys = Some(tx);
    }
}

#[tauri::command]
pub(crate) fn get_tiling_hotkeys_cmd() -> Vec<win_tiler::TilingHotkey> {
    win_tiler::TILING_HOTKEYS.to_vec()
}

// ===== Auto-tiling + workspaces =====
#[tauri::command]
pub(crate) fn get_tiling_status_cmd() -> win_tiler::TilingStatus {
    win_tiler::get_tiling_status()
}

#[tauri::command]
pub(crate) fn get_auto_tiling_hotkeys_cmd() -> Vec<win_tiler::TilingHotkey> {
    let mut v = win_tiler::TILING_HOTKEYS.to_vec();
    v.extend_from_slice(&win_tiler::AUTO_TILING_HOTKEYS);
    v
}

#[tauri::command]
pub(crate) fn get_workspaces_status_cmd() -> win_workspaces::WorkspaceStatus {
    win_workspaces::get_workspace_status()
}

#[tauri::command]
pub(crate) async fn switch_workspace_cmd(target: String) -> Result<win_workspaces::WorkspaceStatus, String> {
    tauri::async_runtime::spawn_blocking(move || win_workspaces::switch_workspace(&target))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) fn send_window_to_workspace_cmd(target: String) -> Result<win_workspaces::WorkspaceStatus, String> {
    win_workspaces::send_focused_to_workspace(&target)
}

#[cfg(test)]
mod tests {
    use super::*;
    use win_tiler::TileRect;

    fn display(x: i32, w: u32, h: u32, scale: f64) -> win_monitors::MonitorInfo {
        win_monitors::MonitorInfo {
            id: String::new(),
            name: String::new(),
            x,
            y: 0,
            width: w,
            height: h,
            work_x: x,
            work_y: 0,
            work_width: w,
            work_height: h - 48,
            scale,
            primary: x == 0,
        }
    }

    /// Room is left for the bars only on the displays that have them, at that display's scale.
    #[test]
    fn a_window_fills_its_own_display_around_the_bars_that_are_there() {
        let mut cfg = LensConfig::default();
        cfg.func.hide_native_taskbar = true;
        cfg.func.target_monitor = "primary".into();
        cfg.func.per_monitor_bars = false;
        cfg.top_bar.enabled = true;
        cfg.top_bar.floating = false;
        cfg.top_bar.height = 40;
        cfg.dock.auto_hide = "never".into();
        cfg.dock.position = "bottom".into();
        cfg.dock.icon_size = 48;
        cfg.dock.grounded_margin_bottom = 6;
        let dock = win_previews::clamp_icon_size(48) as i32 + 32;
        let main = display(0, 1920, 1080, 1.0);
        let side = display(1920, 2560, 1440, 2.0);
        assert_eq!(area_on(&main, &cfg, true), TileRect { x: 0, y: 40, w: 1920, h: 1080 - 40 - dock });
        assert_eq!(area_on(&side, &cfg, false), TileRect { x: 1920, y: 0, w: 2560, h: 1440 });
        // A Dock and a Top Bar on every display.
        cfg.func.target_monitor = "cursor".into();
        cfg.func.per_monitor_bars = true;
        assert_eq!(area_on(&side, &cfg, false), TileRect { x: 1920, y: 80, w: 2560, h: 1440 - 80 - dock * 2 });
        // A Dock at the side takes the side, and Windows' own taskbar keeps its room when it shows.
        cfg.dock.position = "left".into();
        cfg.func.hide_native_taskbar = false;
        assert_eq!(area_on(&main, &cfg, true), TileRect { x: dock, y: 40, w: 1920 - dock, h: 1080 - 40 - 48 });
    }

    /// Every other bar slides away from the page, as from any window.
    #[test]
    fn a_lens_page_leaves_room_only_for_bars_that_never_hide() {
        let mut cfg = LensConfig::default();
        cfg.func.hide_native_taskbar = true;
        let main = display(0, 1920, 1080, 1.0);
        let whole = TileRect { x: 0, y: 0, w: 1920, h: 1080 };
        let (bar, dock) = (cfg.top_bar.height as i32, win_previews::dock_room(&cfg.dock) as i32);
        assert_eq!(clear_area(&main, &cfg, true), whole, "Lens's defaults");
        for hide in ["smart", "overlap", "always"] {
            cfg.dock.auto_hide = hide.into();
            cfg.top_bar.auto_hide = hide.into();
            assert_eq!(clear_area(&main, &cfg, true), whole, "{hide}");
        }
        cfg.top_bar.auto_hide = "never".into();
        assert_eq!(clear_area(&main, &cfg, true), TileRect { x: 0, y: bar, w: 1920, h: 1080 - bar });
        cfg.dock.auto_hide = "never".into();
        assert_eq!(clear_area(&main, &cfg, true), TileRect { x: 0, y: bar, w: 1920, h: 1080 - bar - dock });
        // On the top edge the Dock hangs below the Top Bar's place, also while that bar is away.
        cfg.dock.position = "top".into();
        cfg.top_bar.auto_hide = "overlap".into();
        let below = TileRect { x: 0, y: bar + dock, w: 1920, h: 1080 - bar - dock };
        assert_eq!(clear_area(&main, &cfg, true), below);
        cfg.func.target_monitor = "cursor".into();
        cfg.func.per_monitor_bars = false;
        assert_eq!(clear_area(&main, &cfg, false), below, "a display with a Dock and no Top Bar");
        cfg.top_bar.enabled = false;
        assert_eq!(clear_area(&main, &cfg, true), TileRect { x: 0, y: dock, w: 1920, h: 1080 - dock });
    }
}
