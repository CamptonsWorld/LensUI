//! MCP server, agent registry and local-AI detection commands.

use crate::*;

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LocalAiStackStatus {
    tribecode_bat: Option<String>,
    tribecode_working_bat: Option<String>,
    tribecode_url: String,
    tribecode_running: bool,
    claude_desktop_installed: bool,
    claude_desktop_exe: Option<String>,
    claude_mcp_config_exists: bool,
    ollama_running: bool,
}

/// TribeCode's address when the person hasn't set one (Settings › AI).
const TRIBECODE_DEFAULT_URL: &str = "http://localhost:4848";

/// The port of a TribeCode address on this PC (`http://localhost:…` or `http://127.0.0.1:…`), or
/// None for anything else, so Lens never probes another computer.
pub(crate) fn tribecode_port(url: &str) -> Option<u16> {
    let rest = url.trim().strip_prefix("http://")?;
    let authority = rest.split(['/', '?', '#']).next()?;
    if authority.contains('@') {
        return None;
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().ok().filter(|p| *p > 0)?),
        None => (authority, 80),
    };
    matches!(host.to_ascii_lowercase().as_str(), "localhost" | "127.0.0.1").then_some(port)
}

#[tauri::command]
pub(crate) async fn detect_local_ai_stack_cmd(tribecode_url: Option<String>) -> LocalAiStackStatus {
    let tribecode_url = tribecode_url
        .filter(|u| tribecode_port(u).is_some())
        .unwrap_or_else(|| TRIBECODE_DEFAULT_URL.into());
    let tribe_port = tribecode_port(&tribecode_url).unwrap_or(4848);
    let fallback_url = tribecode_url.clone();
    tauri::async_runtime::spawn_blocking(move || {
        use std::net::{SocketAddr, TcpStream};
        use std::path::PathBuf;
        use std::time::Duration;

        let check_port = |port: u16| -> bool {
            let addr = SocketAddr::from(([127, 0, 0, 1], port));
            TcpStream::connect_timeout(&addr, Duration::from_millis(160)).is_ok()
        };

        let user_profile = std::env::var("USERPROFILE").unwrap_or_default();
        let appdata = std::env::var("APPDATA").unwrap_or_default();
        let local_appdata = std::env::var("LOCALAPPDATA").unwrap_or_default();

        let tc_candidates = [
            PathBuf::from(&user_profile).join("Desktop").join("TribeCode").join("TribeCode.bat"),
            PathBuf::from(&user_profile).join("TribeCode").join("TribeCode.bat"),
        ];
        let tribecode_bat = tc_candidates
            .iter()
            .find(|p| p.exists())
            .map(|p| p.to_string_lossy().to_string());

        let tc_work_candidates = [
            PathBuf::from(&user_profile)
                .join("Desktop")
                .join("TribeCode")
                .join("Working")
                .join("Start-Working.bat"),
            PathBuf::from(&user_profile)
                .join("TribeCode")
                .join("Working")
                .join("Start-Working.bat"),
        ];
        let tribecode_working_bat = tc_work_candidates
            .iter()
            .find(|p| p.exists())
            .map(|p| p.to_string_lossy().to_string());

        let claude_candidates = [
            PathBuf::from(&local_appdata).join("AnthropicClaude").join("claude.exe"),
            PathBuf::from(&appdata)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
                .join("Claude.lnk"),
            PathBuf::from(&appdata)
                .join("Microsoft")
                .join("Internet Explorer")
                .join("Quick Launch")
                .join("User Pinned")
                .join("TaskBar")
                .join("Claude.lnk"),
        ];
        let claude_desktop_exe = claude_candidates
            .iter()
            .find(|p| p.exists())
            .map(|p| p.to_string_lossy().to_string());

        let claude_mcp_config_exists = PathBuf::from(&appdata)
            .join("Claude")
            .join("claude_desktop_config.json")
            .exists();

        LocalAiStackStatus {
            tribecode_bat,
            tribecode_working_bat,
            tribecode_url,
            tribecode_running: check_port(tribe_port),
            claude_desktop_installed: claude_desktop_exe.is_some() || claude_mcp_config_exists,
            claude_desktop_exe,
            claude_mcp_config_exists,
            ollama_running: check_port(11434),
        }
    })
    .await
    .unwrap_or(LocalAiStackStatus {
        tribecode_bat: None,
        tribecode_working_bat: None,
        tribecode_url: fallback_url,
        tribecode_running: false,
        claude_desktop_installed: false,
        claude_desktop_exe: None,
        claude_mcp_config_exists: false,
        ollama_running: false,
    })
}

#[tauri::command]
pub(crate) fn get_agents_md_cmd() -> String {
    let path = config::config_dir().join("AGENTS.md");
    if let Ok(text) = std::fs::read_to_string(&path) {
        return text;
    }
    let default_md = include_str!("../../../AGENTS.md").to_string();
    let _ = std::fs::create_dir_all(config::config_dir());
    let _ = std::fs::write(&path, &default_md);
    default_md
}

#[tauri::command]
pub(crate) fn save_agents_md_cmd(content: String) -> Result<(), String> {
    let dir = config::config_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    crate::win_backup::write_atomic(&dir.join("AGENTS.md"), content.as_bytes())
}

#[tauri::command]
pub(crate) fn reset_agents_md_cmd() -> Result<String, String> {
    let default_md = include_str!("../../../AGENTS.md").to_string();
    save_agents_md_cmd(default_md.clone())?;
    Ok(default_md)
}

#[tauri::command]
pub(crate) fn get_agents_registry_cmd() -> String {
    let path = config::config_dir().join("agents.json");
    std::fs::read_to_string(&path).unwrap_or_else(|_| "[]".into())
}

#[tauri::command]
pub(crate) fn save_agents_registry_cmd(json: String) -> Result<(), String> {
    let dir = config::config_dir();
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    crate::win_backup::write_atomic(&dir.join("agents.json"), json.as_bytes())
}

#[tauri::command]
pub(crate) fn import_claude_mcp_cmd() -> Result<String, String> {
    let appdata = std::env::var("APPDATA").map_err(|_| "APPDATA not set".to_string())?;
    let path = std::path::PathBuf::from(appdata)
        .join("Claude")
        .join("claude_desktop_config.json");
    std::fs::read_to_string(&path).map_err(|_| {
        "No Claude Desktop MCP config found at %APPDATA%\\Claude\\claude_desktop_config.json"
            .to_string()
    })
}

// ===== MCP (AI apps) =====
pub(crate) fn mcp_host(app: &AppHandle) -> win_mcp::lens_host::LensMcpHost {
    win_mcp::lens_host::LensMcpHost { app: app.clone() }
}

#[tauri::command]
pub(crate) fn get_mcp_status_cmd() -> win_mcp::McpStatus {
    // The copy-and-paste setup for other AI apps carries their token (control/grants.rs).
    win_mcp::status_with(crate::control::lens::app_token("other").ok().as_deref())
}

#[tauri::command]
pub(crate) fn list_mcp_actions_cmd(app: AppHandle) -> Vec<win_mcp::PendingAction> {
    win_mcp::list_for_person(&mcp_host(&app))
}

#[tauri::command]
pub(crate) async fn approve_mcp_action_cmd(app: AppHandle, id: String, token: Option<String>) -> Result<win_mcp::PendingAction, String> {
    tauri::async_runtime::spawn_blocking(move || win_mcp::approve_action(&id, token.as_deref(), &mcp_host(&app)))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub(crate) fn decline_mcp_action_cmd(app: AppHandle, id: String) -> Result<win_mcp::PendingAction, String> {
    win_mcp::decline_action(&id, &mcp_host(&app))
}

#[tauri::command]
pub(crate) fn complete_mcp_action_cmd(
    app: AppHandle,
    id: String,
    ok: bool,
    message: String,
) -> Result<win_mcp::PendingAction, String> {
    win_mcp::complete_action(&id, ok, &message, &mcp_host(&app))
}

/// A Lens surface is showing its own confirmation (Lens Apps: get, update, run, uninstall).
/// Registering it here puts the same request on the shared approval card, the pill and the
/// approval window. Only kind "app" can be opened from the UI; the assistant's and the bridge's
/// requests are queued by the backend itself.
#[tauri::command]
pub(crate) fn approval_local_open(
    app: AppHandle,
    reference: String,
    tool: String,
    text: String,
    source: String,
    preview: serde_json::Value,
) -> Result<win_mcp::PendingAction, String> {
    let preview = if preview.is_object() { preview } else { serde_json::Value::Null };
    let a = win_mcp::enqueue_local("app", &reference, &tool, &serde_json::Value::Null, &text, &source, preview)?;
    let _ = app.emit("lens://mcp-changed", ());
    Ok(a)
}

/// A step asked for in a window that draws no card of its own (Lens Buddy) waits for the person:
/// "Needs your OK" comes up in its corner. Lens Command and the other windows of Lens Magic draw
/// the same card in place, and the pill in the Top Bar opens it from anywhere.
#[tauri::command]
pub(crate) fn approval_show(app: AppHandle) {
    if win_mcp::list_actions().iter().any(|a| a.status == "pending") {
        crate::app::notices::show_approval(&app);
    }
}

/// The surface that opened a local request settled it (confirmed, cancelled or closed).
#[tauri::command]
pub(crate) fn approval_local_close(app: AppHandle, reference: String, ok: bool, message: Option<String>) -> bool {
    let done = win_mcp::finish_local("app", &reference, ok, message.as_deref().unwrap_or(if ok { "Done." } else { "Cancelled." })).is_some();
    if done {
        let _ = app.emit("lens://mcp-changed", ());
    }
    done
}

#[tauri::command]
pub(crate) fn get_mcp_audit_cmd(limit: Option<usize>) -> Vec<serde_json::Value> {
    win_mcp::recent_audit(limit.unwrap_or(20))
}

pub(crate) fn sync_mcp_server(app: &AppHandle, enabled: bool) {
    if enabled {
        if let Err(e) = win_mcp::start_server(std::sync::Arc::new(mcp_host(app))) {
            eprintln!("[Lens MCP] Could not start: {}", e);
        }
    } else {
        win_mcp::stop_server();
    }
    let _ = app.emit("lens://mcp-changed", ());
}

#[cfg(test)]
mod tests {
    use super::tribecode_port;

    #[test]
    fn tribecode_lives_on_this_pc_only() {
        assert_eq!(tribecode_port("http://localhost:4848"), Some(4848));
        assert_eq!(tribecode_port("http://127.0.0.1:5173/office"), Some(5173));
        assert_eq!(tribecode_port("http://localhost"), Some(80));
        assert_eq!(tribecode_port("https://localhost:4848"), None);
        assert_eq!(tribecode_port("http://example.com:4848"), None);
        assert_eq!(tribecode_port("http://user@localhost:4848"), None);
        assert_eq!(tribecode_port("http://localhost:0"), None);
        assert_eq!(tribecode_port("http://localhost:99999"), None);
    }
}
