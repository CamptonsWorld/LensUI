//! Theme, config, window-rule, folder-icon and .lenstheme commands.

use crate::app::fastwin::FastWin as _;
use crate::*;

/// A page asked for the settings: a good moment to look for apps newly pinned to the Windows
/// taskbar. On a thread of its own (it reads a folder and the registry), at most twice a minute.
fn look_for_taskbar_pins(app: AppHandle) {
    static LAST: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
    {
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        if last.is_some_and(|t| t.elapsed() < std::time::Duration::from_secs(30)) {
            return;
        }
        *last = Some(std::time::Instant::now());
    }
    crate::failsafe::thread::spawn(move || {
        let Some(pins) = config::scan_windows_taskbar_pins() else { return };
        if let Some(merged) = config::update_if(|cfg| config::merge_taskbar_pins(cfg, pins)) {
            save_and_tell(&app, merged);
        }
    });
}

/// Saves a changed config and tells every window.
fn save_and_tell(app: &AppHandle, cfg: std::sync::Arc<LensConfig>) {
    config::queue_config_save(cfg.clone());
    let _ = app.emit("lens://config-updated", &*cfg);
}

#[tauri::command]
pub(crate) fn get_config(app: AppHandle) -> LensConfig {
    look_for_taskbar_pins(app);
    (*config::snapshot()).clone()
}

/// Applies the theme to Windows. Queued and coalesced (see `app::theme_apply`): window frames update
/// after a short pause, system-wide writes (Windows accent, Windhawk) after things settle.
pub(crate) fn apply_theme_to_system(cfg: &LensConfig, write_win_accent: bool) {
    crate::app::theme_apply::schedule(cfg, write_win_accent);
}

/// Colours Lens computes for window frames from a config.
pub(crate) struct FrameColors {
    pub caption_hex: String,
    pub border_hex: String,
    pub is_light: bool,
}

pub(crate) fn frame_colors(cfg: &LensConfig) -> FrameColors {
    let chosen_accent = if cfg.theme.accent_mode == "custom" {
        cfg.theme.custom_accent.clone()
    } else {
        read_windows_theme().accent_hex
    };
    let parse_rgb = |hex: &str| -> Option<(f32, f32, f32)> {
        let clean = hex.trim().trim_start_matches('#');
        if clean.len() != 6 || !clean.is_ascii() {
            return None;
        }
        Some((
            u8::from_str_radix(&clean[0..2], 16).ok()? as f32,
            u8::from_str_radix(&clean[2..4], 16).ok()? as f32,
            u8::from_str_radix(&clean[4..6], 16).ok()? as f32,
        ))
    };

    // Titlebar color = active theme pack surface, optionally tinted toward the accent.
    let (base_r, base_g, base_b) = parse_rgb(&cfg.theme.surface_hex).unwrap_or((12.0, 12.0, 15.0));
    let t = if cfg.theme.accent_tint_strength > 0.01 {
        cfg.theme.accent_tint_strength.clamp(0.0, 0.5)
    } else {
        0.0
    };
    let (ar, ag, ab) = parse_rgb(&chosen_accent).unwrap_or((base_r, base_g, base_b));
    let (cap_r, cap_g, cap_b) = (
        base_r * (1.0 - t) + ar * t,
        base_g * (1.0 - t) + ag * t,
        base_b * (1.0 - t) + ab * t,
    );
    let caption_hex = format!(
        "#{:02X}{:02X}{:02X}",
        cap_r.round() as u8,
        cap_g.round() as u8,
        cap_b.round() as u8
    );
    // Light packs: dark titlebar text and light window chrome.
    let is_light = 0.299 * cap_r + 0.587 * cap_g + 0.114 * cap_b > 140.0;

    // Window frame style -> DWM border color. "none" removes the border entirely.
    let hairline = if is_light { "#C8C8CE".to_string() } else { "#27272C".to_string() };
    let frame_style = if cfg.window_controls.frame_border_enabled {
        cfg.window_controls.frame_style.as_str()
    } else {
        "none"
    };
    let border_hex = match frame_style {
        "none" => "none".to_string(),
        "obsidian-hairline" => hairline.clone(),
        _ if chosen_accent.eq_ignore_ascii_case("#FAFAFA") => hairline.clone(),
        "neon" => match parse_rgb(&chosen_accent) {
            // Brightened accent for a vivid edge
            Some((r, g, b)) => format!(
                "#{:02X}{:02X}{:02X}",
                (r + (255.0 - r) * 0.3).round() as u8,
                (g + (255.0 - g) * 0.3).round() as u8,
                (b + (255.0 - b) * 0.3).round() as u8
            ),
            None => chosen_accent.clone(),
        },
        _ => chosen_accent.clone(),
    };

    FrameColors { caption_hex, border_hex, is_light }
}

/// Whose frames other apps' windows wear: Lens's, or Windows' own ("windows", which is what
/// skipping the first setup leaves).
pub(crate) fn frames_of(cfg: &LensConfig) -> win_dwm_engine::Frames {
    match cfg.window_controls.frame_style.as_str() {
        "windows" => win_dwm_engine::Frames::Windows,
        _ => win_dwm_engine::Frames::Lens,
    }
}

/// Window frames only: DWM caption/border colours for every window (the restyle itself runs on the
/// DWM engine's own debounced worker).
pub(crate) fn apply_frames(cfg: &LensConfig) {
    let c = frame_colors(cfg);
    win_dwm_engine::set_dwm_scheme(c.is_light);
    win_dwm_engine::update_dwm_theme(
        frames_of(cfg),
        &c.caption_hex,
        &c.border_hex,
        cfg.theme.border_radius,
        cfg.theme.glass_opacity as f64,
    );
}

/// The system-wide writes, each only when its value changed: the Windows accent (registry plus a
/// settings broadcast every app repaints for) and the Windhawk mod (Windhawk recompiles on write).
pub(crate) fn apply_system_wide(cfg: &LensConfig, write_win_accent: bool, epoch: u64) {
    if write_win_accent && cfg.theme.write_windows_accent && cfg.theme.accent_mode == "custom" {
        // Under the accent lock, and only if no "Remove all" ran since this was queued.
        let _io = crate::app::theme_apply::ACCENT_IO.lock().unwrap_or_else(|e| e.into_inner());
        if crate::app::theme_apply::accent_write_current(epoch)
            && crate::app::theme_apply::changed("accent", &cfg.theme.custom_accent)
        {
            let _ = set_windows_accent_color(&cfg.theme.custom_accent);
            crate::app::theme_apply::note_accent_written(epoch);
        }
    }
    if frames_of(cfg) != win_dwm_engine::Frames::Lens {
        return; // the mod draws Lens's frames
    }
    let c = frame_colors(cfg);
    // Windhawk's mod needs a real color; DWM accepts the borderless sentinel.
    let windhawk_border = if c.border_hex == "none" { c.caption_hex.clone() } else { c.border_hex.clone() };
    let key = format!("{}|{}|{}", c.caption_hex, windhawk_border, cfg.theme.border_radius);
    if crate::app::theme_apply::changed("windhawk", &key) {
        let _ = sync_lens_windhawk_mod(&c.caption_hex, &windhawk_border, cfg.theme.border_radius, false);
    }
}

/// Saves the whole settings. Applies them in memory and to Lens at once; the disk write follows
/// on the save thread (config_store), so the window that saved never waits on the disk.
#[tauri::command]
pub(crate) fn save_config_cmd(app: AppHandle, window: tauri::Window, new_config: LensConfig) -> Result<(), String> {
    if crate::gestures::trace_path().is_some() && config::snapshot().gestures.enabled != new_config.gestures.enabled {
        crate::gestures::trace(&[format!("CONFIG save from window {} sets gestures.enabled {}", window.label(), new_config.gestures.enabled)]);
    }
    apply_config(&app, new_config);
    Ok(())
}

/// Pure: whether the window buttons' engine has to hear of a save. It asks about the whole of
/// `windowControls`, so a new switch there can't be left waiting for a restart.
fn buttons_changed(prev: &LensConfig, new: &LensConfig) -> bool {
    prev.window_controls != new.window_controls || prev.theme.border_radius != new.theme.border_radius
}

/// Pure: whether the Dock's pins are the same ones in another order. Somebody who does that in Lens chose
/// their own: from then on Lens keeps it instead of following the Windows taskbar's (B-22).
fn reordered(prev: &LensConfig, new: &LensConfig) -> bool {
    let ids = |c: &LensConfig| c.dock.pinned_apps.iter().map(|a| a.id.clone()).collect::<Vec<_>>();
    crate::win_pin_order::is_reorder(&ids(prev), &ids(new))
}

/// A change to the settings by a person, or by Lens or an AI for them: [`put_in_place`], and what a new order
/// of the Dock's pins means.
pub(crate) fn apply_config(app: &AppHandle, mut new_config: LensConfig) -> std::sync::Arc<LensConfig> {
    new_config.dock.pins_user_ordered |= reordered(&config::snapshot(), &new_config);
    put_in_place(app, new_config)
}

/// What new settings change: Lens follows them, the snapshot is published, the write is queued and every
/// window hears `lens://config-updated`. Returns the saved settings. A backup, and Undo of a step that changed
/// a theme, come here directly: they bring back all of what was, also who orders the Dock.
pub(crate) fn put_in_place(app: &AppHandle, new_config: LensConfig) -> std::sync::Arc<LensConfig> {
    let app = app.clone();
    let mut new_config = new_config;
    let prev_config = config::snapshot();
    // Development builds can't start with Windows (B-21): keep the switch off and say why.
    let startup_blocked = if new_config.func.run_on_startup && !prev_config.func.run_on_startup {
        crate::app::autostart_guard::startup_block_reason()
    } else {
        None
    };
    if startup_blocked.is_some() {
        new_config.func.run_on_startup = false;
    }
    crate::app::integration::on_config_saved(&app, &prev_config, &new_config);
    crate::commands::dashboard::on_flag_changed(&app, prev_config.magic_waves.dashboard, new_config.magic_waves.dashboard);
    crate::commands::desktop_widgets::on_flag_changed(&app, prev_config.magic_waves.desktop_widgets, new_config.magic_waves.desktop_widgets);
    crate::commands::desktop_widgets::on_row_changed(&app, prev_config.func.desktop_row, new_config.func.desktop_row);
    crate::pets::on_config_saved(&app, &prev_config.pet, &new_config.pet);

    // Only touch taskbar/startup/window geometry when those specific settings actually changed!
    // Never call set_size/set_position/backdrop on every Opacity/Roundness/Color dial tick (eliminates flicker!).
    if prev_config.func.hide_native_taskbar != new_config.func.hide_native_taskbar {
        set_native_taskbar_hidden(new_config.func.hide_native_taskbar);
    }
    if prev_config.func.run_on_startup != new_config.func.run_on_startup {
        let _ = set_run_on_startup(new_config.func.run_on_startup);
    }

    let layout_changed = prev_config.func.target_monitor != new_config.func.target_monitor
        || prev_config.func.hide_native_taskbar != new_config.func.hide_native_taskbar
        || prev_config.dock.grounded_margin_bottom != new_config.dock.grounded_margin_bottom
        || prev_config.dock.icon_size != new_config.dock.icon_size
        || prev_config.dock.position != new_config.dock.position
        || prev_config.top_bar.enabled != new_config.top_bar.enabled
        || prev_config.top_bar.height != new_config.top_bar.height
        || prev_config.top_bar.floating != new_config.top_bar.floating
        || prev_config.dock.style != new_config.dock.style;

    if layout_changed {
        position_dock_and_bars(&app, &new_config);
    }

    // Only write Windows registry accent when accent color/mode actually changed
    let accent_changed = prev_config.theme.accent_mode != new_config.theme.accent_mode
        || prev_config.theme.custom_accent != new_config.theme.custom_accent
        || prev_config.theme.write_windows_accent != new_config.theme.write_windows_accent;

    let dwm_changed = accent_changed
        || prev_config.theme.surface_hex != new_config.theme.surface_hex
        || prev_config.window_controls.frame_style != new_config.window_controls.frame_style
        || prev_config.window_controls.frame_border_enabled
            != new_config.window_controls.frame_border_enabled
        || prev_config.theme.border_radius != new_config.theme.border_radius
        || (prev_config.theme.glass_opacity - new_config.theme.glass_opacity).abs() > 0.005
        || (prev_config.theme.accent_tint_strength - new_config.theme.accent_tint_strength).abs()
            > 0.005;

    // "Also use this accent in Windows" turned off: put Windows' own accent back now.
    if prev_config.theme.write_windows_accent && !new_config.theme.write_windows_accent {
        crate::app::theme_apply::restore_accent_soon();
    }
    // Other apps' windows wait until setup is done, also while it is still open (app::first_setup).
    let wait = crate::app::first_setup::setup_pending(&new_config);
    if dwm_changed && !wait {
        apply_theme_to_system(&new_config, accent_changed);
    }
    // The experimental in-app hook follows its switch at once, both ways: on installs it (when
    // the guard says it is safe), off removes it from every app without a restart.
    if new_config.func.injected_hook && !prev_config.func.injected_hook && !wait {
        win_dwm_engine::start_dwm_hook_engine();
    } else if !new_config.func.injected_hook && prev_config.func.injected_hook {
        win_dwm_engine::stop_dwm_hook_engine();
    }
    if prev_config.workspaces != new_config.workspaces {
        win_workspaces::apply_workspaces_config(new_config.workspaces.clone());
    }
    if prev_config.tiling != new_config.tiling {
        win_tiler::apply_tiling_config(new_config.tiling.clone());
    }
    if prev_config.hot_corners != new_config.hot_corners {
        win_hotcorners::apply_hot_corners_config(new_config.hot_corners.clone());
    }
    if prev_config.alt_drag != new_config.alt_drag {
        win_altdrag::apply_alt_drag_config(new_config.alt_drag.clone());
    }
    if prev_config.dnd_schedule != new_config.dnd_schedule {
        win_notifications::set_dnd_schedule(new_config.dnd_schedule.clone());
    }
    if prev_config.app_summon != new_config.app_summon {
        crate::commands::shell::sync_app_summon(&app, &new_config.app_summon);
    }
    if prev_config.func.target_monitor != new_config.func.target_monitor {
        crate::commands::wallpaper::sync_wallpaper_soon(&app);
    }
    if prev_config.mcp.enabled != new_config.mcp.enabled {
        sync_mcp_server(&app, new_config.mcp.enabled);
    }
    if prev_config.func.tray_host != new_config.func.tray_host {
        if new_config.func.tray_host {
            start_tray_host_with_events(&app);
        } else {
            win_tray::stop_tray_host();
            let _ = app.emit("lens://tray-changed", Vec::<win_tray::TrayIcon>::new());
        }
    }
    if new_config.func.clipboard_history && !prev_config.func.clipboard_history {
        start_clipboard_with_events(&app);
    } else if !new_config.func.clipboard_history && prev_config.func.clipboard_history {
        // Stops the session history recording at once (the saved history has its own switch).
        crate::clip::service::set_session(false);
    }

    if buttons_changed(&prev_config, &new_config) {
        #[cfg(windows)]
        win_caption_engine::set_caption_engine_config(&new_config.window_controls, new_config.theme.border_radius);
    }

    crate::app::hotkeys::on_config_saved(&app, &prev_config, &new_config);
    let saved = config::replace(new_config);
    crate::app::first_setup::on_config_saved(&prev_config, &saved);
    config::queue_config_save(saved.clone());
    let _ = app.emit("lens://config-updated", &*saved);
    saved
}

/// Saves one window's changes to the settings: `patch` holds only the fields that window changed
/// and is merged into the current settings (config::apply_patch), so a window with an older copy
/// can't undo another window's change. Returns the saved settings.
#[tauri::command]
pub(crate) fn save_config_patch_cmd(
    app: AppHandle,
    patch: serde_json::Value,
) -> Result<LensConfig, String> {
    let next = config::apply_patch(&config::snapshot(), &patch)?;
    Ok((*apply_config(&app, next)).clone())
}

/// The experimental in-app styling hook: whether its switch is on and whether it is installed
/// right now (it is kept out while a protected game or a fullscreen app is running).
#[tauri::command]
pub(crate) fn legacy_hook_status() -> serde_json::Value {
    let wanted = config::snapshot().func.injected_hook;
    serde_json::json!({ "wanted": wanted, "installed": win_dwm_engine::hook_installed() })
}

#[tauri::command]
pub(crate) fn get_windows_theme() -> WindowsThemeInfo {
    read_windows_theme()
}

// Off the main thread: it tells every open window the colours changed and waits for them (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn set_windows_titlebar_accent_cmd(enabled: bool) -> Result<(), String> {
    crate::blocking::block_here(|| {
        set_windows_native_titlebar_accent(enabled)
    })
}

// Off the main thread: it looks for files on disk, and one slow look held every Lens window for 21 s.
#[tauri::command(async)]
pub(crate) fn get_windhawk_status_cmd() -> WindhawkStatus {
    crate::blocking::block_here(|| {
        get_windhawk_status()
    })
}

#[tauri::command]
pub(crate) fn install_windhawk_cmd() -> Result<(), String> {
    launch_windhawk_installer()
}

#[tauri::command]
pub(crate) fn sync_windhawk_mod_cmd(
    caption_hex: String,
    border_hex: String,
    border_radius: u32,
) -> Result<String, String> {
    // The person's own click: the only path that puts the mod into Windhawk's folder.
    let out = sync_lens_windhawk_mod(&caption_hex, &border_hex, border_radius, true)?;
    if let Some(exe) = win_windhawk::find_windhawk_exe() {
        let _ = launch_path(&exe.to_string_lossy());
    } else if let Some(parent) = std::path::Path::new(&out).parent() {
        let _ = launch_path(&parent.to_string_lossy());
    }
    Ok(out)
}

/// Notes that Lens styled a folder, so it can be undone.
fn note_styled(cfg: &mut LensConfig, folder: &str, theme: &str) {
    cfg.styled_folders.retain(|r| !r.path.eq_ignore_ascii_case(folder));
    cfg.styled_folders.push(config::StyledFolderRecord { path: folder.to_string(), theme: theme.to_string() });
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn apply_folder_theme_cmd(
    app: AppHandle,
    folder_path: String,
    theme: String,
    accent_hex: String,
) -> Result<(), String> {
    crate::blocking::block_here(|| {
        apply_folder_theme(&folder_path, &theme, &accent_hex)?;
        save_and_tell(&app, config::update_snapshot(|cfg| note_styled(cfg, &folder_path, &theme)));
        Ok(())
    })
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn revert_folder_theme_cmd(
    app: AppHandle,
    folder_path: String,
) -> Result<(), String> {
    crate::blocking::block_here(|| {
        revert_folder_theme(&folder_path)?;
        save_and_tell(&app, config::update_snapshot(|cfg| cfg.styled_folders.retain(|r| !r.path.eq_ignore_ascii_case(&folder_path))));
        Ok(())
    })
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn apply_global_folder_theme_cmd(
    app: AppHandle,
    theme: String,
    accent_hex: String,
) -> Result<(), String> {
    crate::blocking::block_here(|| {
        apply_global_explorer_folder_theme(&theme, &accent_hex)?;
        save_and_tell(
            &app,
            config::update_snapshot(|cfg| {
                cfg.folder_style.theme = theme;
                cfg.folder_style.global_explorer_override = true;
            }),
        );
        Ok(())
    })
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn revert_global_folder_theme_cmd(
    app: AppHandle,
) -> Result<(), String> {
    crate::blocking::block_here(|| {
        revert_global_explorer_folder_theme()?;
        save_and_tell(&app, config::update_snapshot(|cfg| cfg.folder_style.global_explorer_override = false));
        Ok(())
    })
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn apply_all_user_folders_cmd(
    app: AppHandle,
    theme: String,
    accent_hex: String,
) -> Result<usize, String> {
    crate::blocking::block_here(|| {
        // Seconds of work. The settings are changed after it, and only the folder list, so
        // anything the person set meanwhile stays.
        let styled: Vec<String> =
            user_core_folders().into_iter().filter(|f| apply_folder_theme(f, &theme, &accent_hex).is_ok()).collect();
        save_and_tell(&app, config::update_snapshot(|cfg| styled.iter().for_each(|f| note_styled(cfg, f, &theme))));
        Ok(styled.len())
    })
}

// Off the main thread: this waits on other programs or the disk (Fable pass A1).
#[tauri::command(async)]
pub(crate) fn revert_all_user_folders_cmd(
    app: AppHandle,
) -> Result<(), String> {
    crate::blocking::block_here(|| {
        let (mut undone, mut left) = (Vec::new(), 0usize);
        for rec in &config::snapshot().styled_folders {
            // A folder that is gone has nothing to put back.
            match revert_folder_theme(&rec.path) {
                Err(_) if std::path::Path::new(&rec.path).is_dir() => left += 1,
                _ => undone.push(rec.path.clone()),
            }
        }
        // As above: only the folders that are done, so nothing set meanwhile is lost and a folder
        // that failed can be tried again.
        save_and_tell(
            &app,
            config::update_snapshot(|cfg| cfg.styled_folders.retain(|r| !undone.iter().any(|u| r.path.eq_ignore_ascii_case(u)))),
        );
        match left {
            0 => Ok(()),
            1 => Err("One folder couldn't be put back. Try again.".into()),
            n => Err(format!("{n} folders couldn't be put back. Try again.")),
        }
    })
}

#[tauri::command(async)]
pub(crate) fn list_theme_files_cmd() -> Vec<win_themes::ThemeFileInfo> {
    crate::blocking::block_here(|| {
        win_themes::list_theme_files()
    })
}

#[tauri::command]
pub(crate) fn save_theme_file_cmd(name: String, json: String) -> Result<String, String> {
    win_themes::save_theme_file(&name, &json)
}

#[tauri::command]
pub(crate) fn read_theme_file_cmd(name: String) -> Result<String, String> {
    win_themes::read_theme_file(&name)
}

#[tauri::command]
pub(crate) fn delete_theme_file_cmd(name: String) -> Result<(), String> {
    win_themes::delete_theme_file(&name)
}

#[tauri::command]
pub(crate) fn open_themes_folder_cmd() -> Result<(), String> {
    launch_path(&win_themes::themes_dir().to_string_lossy())
}

// ===== Window rules =====
#[tauri::command]
pub(crate) fn get_window_rules_cmd() -> Vec<win_rules::WindowRule> {
    win_rules::get_window_rules()
}

#[tauri::command]
pub(crate) fn set_window_rules_cmd(rules: Vec<win_rules::WindowRule>) -> Result<Vec<win_rules::WindowRule>, String> {
    let clean = win_rules::set_window_rules(rules)?;
    win_dwm_engine::refresh_all_windows();
    Ok(clean)
}

#[tauri::command]
pub(crate) async fn save_lenstheme_dialog_cmd(
    app: AppHandle,
    suggested_name: String,
    content: String,
) -> Result<Option<String>, String> {
    #[cfg(windows)]
    let owner = app
        .get_webview_window("settings")
        .and_then(|w| w.fast_hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    #[cfg(not(windows))]
    let owner = {
        let _ = &app;
        0isize
    };
    tauri::async_runtime::spawn_blocking(move || {
        win_plugins::save_theme_with_dialog(owner, &suggested_name, &content)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    #[test]
    fn every_switch_of_the_window_buttons_reaches_their_engine() {
        let before = LensConfig::default();
        assert!(!buttons_changed(&before, &before.clone()));
        // Each of them in turn, so one that is added later is asked about too.
        let controls = serde_json::to_value(&before.window_controls).unwrap();
        for (key, value) in controls.as_object().unwrap() {
            let other = match value {
                Value::Bool(on) => json!(!on),
                Value::String(s) => json!(format!("{s}-other")),
                Value::Array(_) => json!(["notepad.exe"]),
                v => panic!("{key} is {v}: say here what else it can be"),
            };
            let mut doc = controls.clone();
            doc[key] = other;
            let mut after = before.clone();
            after.window_controls = serde_json::from_value(doc).unwrap();
            assert!(buttons_changed(&before, &after), "{key}");
        }
        let mut after = before.clone();
        after.theme.border_radius += 1;
        assert!(buttons_changed(&before, &after));
    }

    /// A restored backup used to be taken for a reorder by hand, and the Dock stopped following the taskbar.
    #[test]
    fn a_new_order_of_the_dock_is_a_choice_and_a_restored_one_is_not() {
        let before = LensConfig::default();
        assert!(before.dock.pinned_apps.len() > 1 && !before.dock.pins_user_ordered);
        let mut after = before.clone();
        after.dock.pinned_apps.reverse();
        assert!(reordered(&before, &after) && !reordered(&before, &before));
        after.dock.pinned_apps.pop();
        assert!(!reordered(&before, &after), "one was taken off");
        let of = |from: &str, to: &str| include_str!("theme.rs").split(from).nth(1).and_then(|s| s.split(to).next()).unwrap().to_string();
        assert!(of("pub(crate) fn apply_config(", "pub(crate) fn put_in_place(").contains("reordered("));
        assert!(!of("pub(crate) fn put_in_place(", "fn save_config_patch_cmd(").contains("reordered("));
    }
}
