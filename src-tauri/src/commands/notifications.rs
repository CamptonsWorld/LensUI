//! Notification Center commands.

use crate::*;

#[tauri::command]
pub(crate) fn push_notification_cmd(
    app: AppHandle,
    title: String,
    body: String,
    app_name: Option<String>,
    category: Option<String>,
) {
    push_with(&app, &title, &body, app_name.as_deref().unwrap_or("Lens"), category.as_deref().unwrap_or("system"), Vec::new());
}

/// A notification of Lens's own, with up to two buttons (id, label). What a button does is up to the
/// page (`runAction` in NotificationOverlaySurface.tsx). Gives back its id in the Notification Center.
pub(crate) fn push_with(app: &AppHandle, title: &str, body: &str, app_name: &str, category: &str, buttons: Vec<(String, String)>) -> String {
    // Always keep it in the Notification Center; only pop up when Do Not Disturb allows.
    let item = win_notifications::record_notification(title, body, app_name, category);
    let _ = app.emit("lens://notifications-changed", ());
    if !win_notifications::should_show_popup(category) {
        return item.id;
    }
    crate::app::notices::show_toasts(app);
    let buttons: Vec<_> = buttons.into_iter().map(|(id, label)| serde_json::json!({ "id": id, "label": label })).collect();
    let _ = app.emit(
        "lens://notification",
        serde_json::json!({
            "id": item.id,
            "title": item.title,
            "body": item.body,
            "appName": item.app_name,
            "category": item.category,
            "actions": buttons,
        }),
    );
    item.id
}

/// Takes notifications of Lens's own off the list: what they said is over.
pub(crate) fn take_back(app: &AppHandle, ids: &[String]) {
    for id in ids {
        if let Err(e) = win_notifications::dismiss_notification(id) {
            crate::tester::log("warn", "timers", &format!("A notification that is over stays in the list: {e}"));
        }
    }
    if !ids.is_empty() {
        let _ = app.emit("lens://notifications-changed", ());
    }
}

// ===== Notification center =====
#[tauri::command]
pub(crate) async fn get_notification_center_cmd() -> win_notifications::NotificationCenterState {
    tauri::async_runtime::spawn_blocking(win_notifications::notification_center_state)
        .await
        .unwrap_or_else(|_| win_notifications::NotificationCenterState {
            dnd: win_notifications::is_dnd(),
            dnd_status: win_notifications::dnd_status(),
            items: win_notifications::list_notification_history(),
            windows: win_notifications::WindowsToastResult {
                status: "unavailable".into(),
                reason: "The notification reader stopped unexpectedly.".into(),
                items: Vec::new(),
            },
        })
}

#[tauri::command]
pub(crate) async fn dismiss_notification_cmd(app: AppHandle, id: String) -> Result<(), String> {
    let res = tauri::async_runtime::spawn_blocking(move || win_notifications::dismiss_notification(&id))
        .await
        .map_err(|e| e.to_string())?;
    let _ = app.emit("lens://notifications-changed", ());
    res
}

#[tauri::command]
pub(crate) async fn clear_notifications_cmd(app: AppHandle, include_windows: bool) -> Result<(), String> {
    let res = tauri::async_runtime::spawn_blocking(move || {
        win_notifications::clear_notification_history();
        if include_windows {
            win_notifications::clear_windows_toasts()
        } else {
            Ok(())
        }
    })
    .await
    .map_err(|e| e.to_string())?;
    let _ = app.emit("lens://notifications-changed", ());
    res
}

#[tauri::command]
pub(crate) fn set_dnd_cmd(app: AppHandle, enabled: bool) {
    win_notifications::set_dnd(enabled);
    let _ = app.emit("lens://dnd-changed", enabled);
}

#[tauri::command]
pub(crate) fn get_dnd_cmd() -> bool {
    win_notifications::is_dnd()
}

/// Manual switch, quiet hours and fullscreen combined (what the pane's status line shows).
#[tauri::command]
pub(crate) fn get_dnd_status_cmd() -> win_notifications::DndStatus {
    win_notifications::dnd_status()
}

/// Saves the quiet-hours schedule to the config and applies it at once.
#[tauri::command]
pub(crate) fn set_dnd_schedule_cmd(
    app: AppHandle,
    schedule: win_notifications::DndSchedule,
) -> Result<win_notifications::DndStatus, String> {
    let schedule = win_notifications::sanitize_dnd_schedule(schedule);
    let next = config::update_snapshot(|cfg| cfg.dnd_schedule = schedule.clone());
    config::queue_config_save(next.clone());
    let _ = app.emit("lens://config-updated", &*next);
    win_notifications::set_dnd_schedule(schedule);
    let status = win_notifications::dnd_status();
    // Every sender of this event carries the switch itself; pages ask for the full status.
    let _ = app.emit("lens://dnd-changed", status.manual);
    Ok(status)
}

#[tauri::command]
pub(crate) async fn request_windows_notification_access_cmd() -> win_notifications::WindowsToastResult {
    tauri::async_runtime::spawn_blocking(win_notifications::request_windows_toast_access)
        .await
        .unwrap_or_else(|_| win_notifications::WindowsToastResult {
            status: "unavailable".into(),
            reason: "The access request stopped unexpectedly.".into(),
            items: Vec::new(),
        })
}
