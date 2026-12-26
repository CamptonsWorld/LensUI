//! Backup, restore and "remove all Lens changes" commands.

use crate::*;

// ===== Backup / restore / remove all Lens changes =====

/// How long a backup waits for queued settings saves (they take milliseconds).
const SETTLE: std::time::Duration = std::time::Duration::from_secs(3);

#[tauri::command(async)]
pub(crate) fn export_backup_cmd(include_training: bool) -> Result<serde_json::Value, String> {
    crate::blocking::block_here(|| {
        // The backup reads config.json: the last change goes in.
        config::flush_saves(SETTLE);
        let (path, summary) = win_backup::export_backup_to(
            &config::config_dir(),
            &win_backup::default_backup_path(),
            include_training,
        )?;
        Ok(serde_json::json!({ "path": path.to_string_lossy(), "summary": summary }))
    })
}

/// The newest automatic backup (docs/FAILSAFE.md §12), for "Use the newest automatic backup".
#[tauri::command]
pub(crate) fn latest_auto_backup_cmd() -> Option<String> {
    win_backup::latest_auto_backup(&config::config_dir()).map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command(async)]
pub(crate) fn import_backup_cmd(
    app: AppHandle,
    path: String,
    restore_training: bool,
) -> Result<win_backup::RestoreReport, String> {
    crate::blocking::block_here(|| {
        // A save still queued must not land on top of the restored settings.
        config::flush_saves(SETTLE);
        let text = std::fs::read_to_string(&path).map_err(|e| format!("Can't read {}: {}", path, e))?;
        let report = win_backup::restore_backup(&config::config_dir(), &text, restore_training)?;
        if let Some(dnd) = report.dnd {
            win_notifications::set_dnd(dnd);
            // The bell, Calendar and Settings follow this event (src/hooks/useDnd.ts).
            let _ = app.emit("lens://dnd-changed", dnd);
        }
        if report.restored.iter().any(|name| name == crate::voice::config::FILE) {
            crate::voice::apply(crate::voice::config::VoiceConfig::load(), false)?;
        }
        if report.restored.iter().any(|name| name == crate::buddy::keep::FILE) {
            crate::buddy::restored(&app);
        }
        // As if each of them had just been changed in Settings: window buttons, tiling, shortcuts and all.
        crate::commands::theme::apply_config(&app, config::load_config_for_run());
        Ok(report)
    })
}

#[tauri::command]
pub(crate) fn remove_all_lens_changes_cmd(
    app: AppHandle,
    delete_data: bool,
) -> Vec<win_uninstall::UninstallStep> {
    config::flush_saves(SETTLE);
    let mut cfg = (*config::snapshot()).clone();
    // Workspaces, the live wallpaper and the input hooks are rows in the change registry too.
    let mut steps = win_uninstall::remove_all_lens_changes(&mut cfg);
    let _ = app.emit(crate::commands::apps::INTEGRATIONS_EVENT, crate::commands::apps::apps_integrations());
    // A failed undo step keeps the data folder: its backups are what a second try needs.
    let blocked = if delete_data { win_uninstall::data_deletion_blocked(&steps) } else { None };
    if delete_data && blocked.is_none() {
        let res = win_uninstall::delete_lens_data();
        steps.push(win_uninstall::UninstallStep {
            step: "Lens data".into(),
            ok: res.is_ok(),
            detail: res.unwrap_or_else(|e| e),
        });
    } else {
        if let Some(why) = blocked {
            steps.push(win_uninstall::UninstallStep { step: "Lens data".into(), ok: false, detail: why });
        }
        // Remove all switches features off for good: write those values as they are.
        crate::failsafe::features::release_overrides();
        let _ = save_config(&cfg);
    }
    let cfg = config::replace(cfg);
    let _ = app.emit("lens://config-updated", &*cfg);
    steps
}

/// The change registry without its undo functions: what Lens can change outside its own data
/// folder and where. Shown in Settings and used by the Remove-all check on CI.
#[tauri::command]
pub(crate) fn changes_manifest_cmd() -> Vec<crate::changes::ChangeInfo> {
    crate::changes::manifest()
}

/// Settings › Back up & restore › Uninstall Lens completely: starts `lens-ui.exe
/// --uninstall-completely` on its own (docs/FAILSAFE.md §13). That program asks first, then asks
/// this Lens to quit, so nothing here closes or deletes anything.
#[tauri::command]
pub(crate) fn uninstall_lens_completely_cmd() -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    std::process::Command::new(exe)
        .arg(crate::full_uninstall::FLAG)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Couldn't start Uninstall Lens completely: {e}"))
}

#[cfg(test)]
mod tests {
    /// What a backup brings back goes the way of every change in Settings. It used to swap the settings by
    /// itself, and the window buttons, tiling and shortcuts in them waited for the next start.
    #[test]
    fn a_restored_backup_is_applied_like_any_change() {
        let src = include_str!("backup.rs");
        let restore = src.split("fn import_backup_cmd(").nth(1).and_then(|s| s.split("fn remove_all_lens_changes_cmd(").next()).unwrap();
        assert!(restore.contains("apply_config(&app, config::load_config_for_run())"));
        assert!(!restore.contains("config::replace("));
    }
}
