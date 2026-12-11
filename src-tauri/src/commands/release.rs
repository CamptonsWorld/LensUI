//! Crash reports, updates and the sandboxed plugin frame. See docs/RELEASING.md.

use crate::*;

#[tauri::command]
pub(crate) fn write_plugin_frame_cmd(id: String, html: String) -> Result<String, String> {
    win_plugins::write_plugin_frame(&id, &html)
}

#[tauri::command]
pub(crate) fn list_crash_reports_cmd() -> Vec<win_crash::CrashReportInfo> {
    win_crash::list_crash_reports()
}

#[tauri::command]
pub(crate) fn read_crash_report_cmd(name: String) -> Result<String, String> {
    win_crash::read_crash_report(&name)
}

#[tauri::command]
pub(crate) fn open_crashes_folder_cmd() -> Result<(), String> {
    let dir = win_crash::crashes_dir();
    let _ = std::fs::create_dir_all(&dir);
    launch_path(&dir.to_string_lossy())
}

#[tauri::command]
pub(crate) fn get_update_settings_cmd() -> win_update::UpdateSettings {
    win_update::load_settings()
}

#[tauri::command]
pub(crate) fn set_update_settings_cmd(
    settings: win_update::UpdateSettings,
) -> Result<win_update::UpdateSettings, String> {
    win_update::save_settings(settings)
}

#[tauri::command]
pub(crate) async fn check_for_update_cmd(app: AppHandle) -> win_update::UpdateStatus {
    win_update::check_and_publish(&app).await
}

/// What every window should show right now (also broadcast as `lens://update-state`).
#[tauri::command]
pub(crate) fn get_update_state_cmd(app: AppHandle) -> win_update::UpdateStatus {
    win_update::current(&app)
}

/// Downloads and verifies the update without installing it.
#[tauri::command]
pub(crate) async fn download_update_cmd(app: AppHandle) -> Result<win_update::UpdateStatus, String> {
    win_update::download(&app).await
}

/// "Restart to update": the one click that installs. Downloads first if needed.
#[tauri::command]
pub(crate) async fn restart_to_update_cmd(app: AppHandle) -> Result<String, String> {
    win_update::restart_to_update(&app).await
}

/// Restarts Lens without the desktop going empty: the same switch as Restart to update, into this
/// same exe. The new Lens loads hidden and takes over in one step; the windows of other apps don't
/// move (DESIGN.md §9.4). The Windows E2E runs the update switch through this.
#[tauri::command]
pub(crate) async fn restart_lens_cmd(app: AppHandle) -> Result<String, String> {
    crate::source_update::restart_into_build(&app)
}

#[tauri::command]
pub(crate) async fn install_update_cmd(app: AppHandle) -> Result<String, String> {
    win_update::install(&app).await
}

// ------------------------------------------------------------------------- Report a problem

/// What the report preview shows: exactly the text that will be shared, already redacted.
#[tauri::command]
pub(crate) async fn bug_report_preview(app: AppHandle, req: crate::report::ReportRequest) -> crate::report::ReportPreview {
    let self_test = if req.include_self_test {
        crate::commands::misc::run_self_test_cmd(app).await.get("text").and_then(|v| v.as_str()).map(str::to_string)
    } else {
        None
    };
    tauri::async_runtime::spawn_blocking(move || crate::report::preview(&req, &crate::report::gather(&req, self_test)))
        .await
        .unwrap_or_default()
}

/// Send: rebuilds the report from the same request (so what goes is exactly the preview) and posts
/// it to the report relay, which files it privately for Campton. Returns the report's reference.
/// Only runs when the person presses Send; nothing else in Lens calls it.
#[tauri::command]
pub(crate) async fn bug_report_send(app: AppHandle, req: crate::report::ReportRequest, contact: String) -> Result<String, String> {
    let preview = bug_report_preview(app, req.clone()).await;
    let body = crate::report::send_body(&req.kind, &preview, &contact, env!("CARGO_PKG_VERSION"))?;
    tauri::async_runtime::spawn_blocking(move || {
        let resp = crate::http::lens_https()?
            .post(crate::report::RELAY_URL)
            .timeout(std::time::Duration::from_secs(20))
            .header("content-type", "application/json")
            .body(body.to_string())
            .send()
            .map_err(|_| "Couldn't reach the report service. Check your connection, or use Copy or Save instead.".to_string())?;
        let status = resp.status();
        let v: serde_json::Value = resp.text().ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
        if !status.is_success() {
            let why = v.get("error").and_then(|e| e.as_str()).unwrap_or("The report service said no.");
            return Err(format!("{why} You can still use Copy or Save."));
        }
        crate::tester::log("info", "report", "Sent a report");
        Ok(v.get("id").and_then(|i| i.as_str()).unwrap_or("").to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Opens the prefilled GitHub issue in the default browser. Nothing is uploaded by Lens.
#[tauri::command]
pub(crate) fn bug_report_open_issue(url: String) -> Result<(), String> {
    if !crate::report::is_issue_url(&url) {
        return Err("Not a Lens issue link.".into());
    }
    launch_path(&url)
}

/// Settings › Help & Feedback › Troubleshoot › Export logs: a redacted zip in Downloads, shown in
/// Explorer. Returns where it went (user name replaced) and the files inside. Nothing is sent.
#[tauri::command]
pub(crate) async fn troubleshoot_export_logs() -> Result<crate::report::LogExport, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (path, files) = crate::report::export_logs()?;
        let shown = path.to_string_lossy().into_owned();
        let _ = crate::win_windows::launch_path_advanced(&shown, "reveal");
        crate::tester::log("info", "report", &format!("Exported logs ({} files)", files.len()));
        Ok(crate::report::LogExport { path: crate::tester::redact_text(&shown, crate::tester::user_profile().as_deref()), files })
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Opens %APPDATA%\LensUI\logs in Explorer.
#[tauri::command]
pub(crate) fn troubleshoot_open_logs_folder() -> Result<(), String> {
    let dir = crate::win_crash::log_path().parent().map(|p| p.to_path_buf()).ok_or("No logs folder.")?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    launch_path(&dir.to_string_lossy())
}

/// Saves the report as a Markdown file in Downloads and shows it in Explorer.
#[tauri::command]
pub(crate) fn bug_report_save(text: String) -> Result<String, String> {
    let path = crate::report::save(&text)?;
    let shown = path.to_string_lossy().into_owned();
    let _ = crate::win_windows::launch_path_advanced(&shown, "reveal");
    Ok(crate::tester::redact_text(&shown, crate::tester::user_profile().as_deref()))
}
