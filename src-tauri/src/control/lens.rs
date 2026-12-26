//! The real Lens host for Lens Control: settings stores, live desktop, Shelf; plus the shared
//! engine, grants and audit, and the entry points MCP, the in-app AI and the UI call.

use super::audit::{self, AuditEntry};
use super::catalogue;
use super::engine::{Engine, Stores};
use super::grants::{Decision, Grants, Level, MemoryPolicy, SiteTrust, TrustSpan};
use super::tools::{self, Assessment, Call, Desktop, Outcome, ShelfAction, WinAction, WinInfo};
use super::{Capability, Risk};
use serde_json::{json, Map, Value};
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

mod shows;
pub use shows::show;
mod watches;
pub use watches::{watch, WatchAnswer, WatchCame};

// ---------------------------------------------------------------------------------------------
// Shared state
// ---------------------------------------------------------------------------------------------

/// Each store's default value, serialized exactly as Lens saves it.
pub fn default_stores() -> Vec<(&'static str, Value)> {
    vec![
        ("config", serde_json::to_value(crate::config::LensConfig::default()).unwrap_or(Value::Null)),
        ("wallpaper", serde_json::to_value(crate::win_wallpaper::WallpaperSettings::default()).unwrap_or(Value::Null)),
        ("windowStyling", serde_json::to_value(crate::win_rules::WindowStyling::default()).unwrap_or(Value::Null)),
        ("cursorFx", serde_json::to_value(crate::win_cursor_fx::FxSettings::default()).unwrap_or(Value::Null)),
        ("clipboard", serde_json::to_value(crate::clip::history::ClipSettings::default()).unwrap_or(Value::Null)),
        ("live", live_default()),
    ]
}

/// Quick settings as a store (`live.volume` …). Values here are only the shape; reads are live.
pub fn live_default() -> Value {
    json!({ "volume": 50, "muted": false, "brightness": 80, "nightLight": false, "nightLightWarmth": 40, "dnd": false })
}

pub fn engine() -> &'static Engine {
    static E: OnceLock<Engine> = OnceLock::new();
    // The undo stack is kept in the journal, so "Undo" still works after Lens restarts.
    E.get_or_init(|| Engine::with_journal(shown_entries(catalogue::build(&default_stores())), undo_path()))
}

/// The settings Lens Control offers: the `pet.*` settings stay out while Pets are hidden
/// (`crate::pets::available`), so an AI app can't switch on a pet people can't see.
pub fn shown_entries(entries: Vec<catalogue::Entry>) -> Vec<catalogue::Entry> {
    if crate::pets::available() {
        return entries;
    }
    entries.into_iter().filter(|e| !e.path.starts_with("pet.")).collect()
}

/// %APPDATA%\LensUI\control\undo.jsonl: the last settings changes an agent made, with the values
/// to put back. Bounded (`engine::UNDO_DEPTH` steps, `engine::UNDO_JOURNAL_MAX_BYTES`).
pub fn undo_path() -> PathBuf {
    control_dir().join("undo.jsonl")
}

pub fn control_dir() -> PathBuf {
    crate::config::config_dir().join("control")
}

pub fn grants_path() -> PathBuf {
    control_dir().join("grants.json")
}

pub fn audit_path() -> PathBuf {
    control_dir().join("audit.jsonl")
}

pub fn grants() -> &'static Mutex<Grants> {
    static G: OnceLock<Mutex<Grants>> = OnceLock::new();
    G.get_or_init(|| Mutex::new(Grants::load(&grants_path())))
}

pub fn set_grant(client: &str, cap: Capability, level: Level, session: bool) -> Result<(), String> {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    g.set(client, cap, level, session)?;
    if !session {
        g.save(&grants_path())?;
    }
    Ok(())
}

/// "Approve similar actions" / per-site trust. Logged so it can be revoked from the audit log.
pub fn add_trust(client: &str, cap: Capability, site: &str, label: &str, span: TrustSpan) -> Result<SiteTrust, String> {
    let now = crate::win_mcp::now_ms();
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    let t = g.trust(client, cap, site, label, span, now)?;
    if span != TrustSpan::Run {
        g.save(&grants_path())?;
    }
    let how = match span {
        TrustSpan::Run => "this run",
        TrustSpan::Day => "1 day",
        TrustSpan::Always => "always",
    };
    log(client, "trust", &format!("Trusted: {} ({})", t.label, how), "trusted", Some(t.id.clone()));
    Ok(t)
}

pub fn revoke_trust(id: &str) -> Result<bool, String> {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    let gone = g.revoke_trust(id);
    g.save(&grants_path())?;
    if gone {
        log("you", "trust", &format!("Revoked {}", id), "revoked", Some(id.to_string()));
    }
    Ok(gone)
}

pub fn set_memory(policy: MemoryPolicy) -> Result<MemoryPolicy, String> {
    let mut clean = policy;
    clean.never_remember = clean.never_remember.iter().map(|x| super::grants::site_of(x)).filter(|x| !x.is_empty()).take(500).collect();
    clean.private_spaces.truncate(100);
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    g.memory = clean.clone();
    g.save(&grants_path())?;
    Ok(clean)
}

/// The token a kind of AI app connects with ("claude-desktop", "claude-code", "other"), made
/// and saved the first time it is asked for. The Connect flows write it into the app's config.
pub fn app_token(kind: &str) -> Result<String, String> {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(t) = g.token_of(kind) {
        return Ok(t);
    }
    let t = g.token_for(kind, crate::win_mcp::now_ms(), &crate::win_mcp::random_token)?;
    g.save(&grants_path())?;
    Ok(t)
}

/// The token for a kind of app if one was ever made (never makes one).
pub fn app_token_peek(kind: &str) -> Option<String> {
    grants().lock().unwrap_or_else(|e| e.into_inner()).token_of(kind)
}

/// A connection showed a token: the connected app's (id, kind), or None for a token Lens never
/// gave out. On an app's first connection the grants saved under its name become its own.
pub fn app_connected(token: &str) -> Option<(String, String)> {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    let found = g.app_for_token(token)?;
    if g.connected(&found.0) {
        let _ = g.save(&grants_path());
        log(super::grants::client_label(&found.1), "connect", "Connected with its own token; its permissions now follow the token", "connected", None);
    }
    Some(found)
}

/// The person took Lens out of a kind of app: its token stops working.
pub fn forget_app(kind: &str) {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    if g.forget_app(kind) {
        let _ = g.save(&grants_path());
    }
}

pub fn revoke(client: &str) -> Result<(), String> {
    let mut g = grants().lock().unwrap_or_else(|e| e.into_inner());
    g.revoke(client);
    g.save(&grants_path())
}

fn log(client: &str, tool: &str, summary: &str, outcome: &str, undo_id: Option<String>) {
    audit::append(&audit_path(), &AuditEntry::new(crate::win_mcp::now_ms(), client, tool, summary, outcome, undo_id));
}

// ---------------------------------------------------------------------------------------------
// The desktop
// ---------------------------------------------------------------------------------------------

pub struct LensDesktop {
    pub app: AppHandle,
    /// Who is asking (MCP client name, "internal", "voice", "you").
    pub client: String,
    /// What the step sets besides a theme ([`asked_with_theme`]).
    asked: Map<String, Value>,
}

impl LensDesktop {
    pub fn new(app: &AppHandle, client: &str) -> LensDesktop {
        LensDesktop { app: app.clone(), client: client.to_string(), asked: Map::new() }
    }

    fn cfg(&self) -> crate::config::LensConfig {
        (*crate::config::snapshot()).clone()
    }

    fn external(&self) -> bool {
        !matches!(super::grants::client_kind(&self.client), "internal" | "voice") && self.client != "you"
    }

    /// The rules that hold while `client` looks at another app or uses it. Made on the thread that was asked, because the
    /// steps run on another one.
    fn pc_guard(&self, client: &str) -> crate::pc::Guard {
        use crate::presence::tool;
        let kind = crate::presence::Actor::from_client(client).kind;
        let (origin, request) = (tool::current_origin(), tool::current_request());
        crate::pc::Guard {
            pages: self.external().then(|| self.memory_policy()),
            go: Box::new(move || {
                if request.as_deref().is_some_and(|id| crate::ai::runtime().called_off(id)) {
                    return Err("Cancelled.".into());
                }
                crate::presence::may_act(&kind, origin)
            }),
        }
    }
}

fn from<T: serde::de::DeserializeOwned>(v: Value, what: &str) -> Result<T, String> {
    serde_json::from_value(v).map_err(|e| format!("Lens rejected the {} settings: {}", what, crate::win_mcp::clean_text(&e.to_string(), 160)))
}

impl Stores for LensDesktop {
    fn read(&self, store: &str) -> Result<Value, String> {
        let v = match store {
            "config" => serde_json::to_value(self.cfg()),
            "wallpaper" => serde_json::to_value(crate::win_wallpaper::load_settings()),
            "windowStyling" => serde_json::to_value(crate::win_rules::get_window_styling()),
            "cursorFx" => serde_json::to_value(crate::win_cursor_fx::load_settings(&crate::win_cursors::cursors_dir())),
            "clipboard" => serde_json::to_value(crate::commands::clip::clip_status(self.app.clone()).settings),
            "live" => {
                let q = crate::win_quick_settings::get_quick_settings_state();
                return Ok(json!({
                    "volume": q.volume, "muted": q.muted, "brightness": q.brightness,
                    "nightLight": q.night_light_enabled, "nightLightWarmth": night_warmth(q.night_light_warmth), "dnd": crate::win_notifications::is_dnd()
                }));
            }
            other => return Err(format!("Unknown settings store \"{}\".", other)),
        };
        v.map_err(|e| e.to_string())
    }

    fn restore(&self, store: &str, value: Value) -> Result<(), String> {
        if store == "config" {
            // Every value is here, so the theme pack must not be applied over them again.
            crate::commands::theme::put_in_place(&self.app, from(value, "Lens")?);
            return Ok(());
        }
        self.write(store, value)
    }

    fn write(&self, store: &str, value: Value) -> Result<(), String> {
        match store {
            "config" => {
                let next: crate::config::LensConfig = from(value, "Lens")?;
                let prev = self.cfg();
                let pack_changed = prev.theme.preset != next.theme.preset;
                let pack = next.theme.preset.clone();
                crate::commands::theme::apply_config(&self.app, next);
                if pack_changed {
                    // Packs live in the frontend (src/themes/packs.ts); McpBridge applies the tokens, and
                    // what was asked for with them on top.
                    let _ = self.app.emit("lens://mcp-apply-pack", json!({ "id": pack, "with": self.asked }));
                }
                Ok(())
            }
            "wallpaper" => crate::commands::wallpaper::set_wallpaper_settings_cmd(self.app.clone(), from(value, "wallpaper")?).map(|_| ()),
            "windowStyling" => crate::commands::rules::set_window_styling_cmd(from(value, "window styling")?).map(|_| ()),
            "cursorFx" => crate::commands::cursors::cursor_fx_set_cmd(self.app.clone(), from(value, "pointer effect")?).map(|_| ()),
            "clipboard" => crate::commands::clip::clip_set_settings(self.app.clone(), from(value, "clipboard")?).map(|_| ()),
            "live" => {
                let cur = self.read("live")?;
                let get = |k: &str| value.get(k).filter(|v| Some(*v) != cur.get(k));
                if let Some(v) = get("volume").and_then(Value::as_u64) {
                    crate::win_quick_settings::set_system_volume(v.min(100) as u32)?;
                }
                if let Some(v) = get("muted").and_then(Value::as_bool) {
                    crate::win_quick_settings::set_system_mute(v)?;
                }
                if let Some(v) = get("brightness").and_then(Value::as_u64) {
                    crate::win_quick_settings::set_screen_brightness(v.clamp(10, 100) as u32)?;
                }
                if get("nightLight").is_some() || get("nightLightWarmth").is_some() {
                    let of = |k: &str| value.get(k).or_else(|| cur.get(k));
                    let warmth = of("nightLightWarmth").and_then(Value::as_u64).unwrap_or(0) as u32;
                    crate::win_quick_settings::set_night_light(of("nightLight") == Some(&json!(true)), night_warmth(warmth))?;
                }
                if let Some(v) = get("dnd").and_then(Value::as_bool) {
                    crate::win_notifications::set_dnd(v);
                    let _ = self.app.emit("lens://dnd-changed", v);
                }
                Ok(())
            }
            other => Err(format!("Unknown settings store \"{}\".", other)),
        }
    }
}

/// How warm the night light is, in percent: 40 until it was ever set.
fn night_warmth(set: u32) -> u32 {
    if set == 0 { 40 } else { set.clamp(10, 100) }
}

/// The process that owns a window and when it started, so a reused handle isn't mistaken for it.
#[cfg(windows)]
fn window_owner(hwnd: i64) -> Option<super::undo::Owner> {
    use windows::Win32::Foundation::{CloseHandle, FILETIME, HWND};
    use windows::Win32::System::Threading::{GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(HWND(hwnd as isize as *mut _), Some(&mut pid)) };
    if pid == 0 {
        return None;
    }
    let (mut made, mut exit, mut kernel, mut user) = (FILETIME::default(), FILETIME::default(), FILETIME::default(), FILETIME::default());
    let known = unsafe {
        OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).map(|h| {
            let ok = GetProcessTimes(h, &mut made, &mut exit, &mut kernel, &mut user).is_ok();
            let _ = CloseHandle(h);
            ok
        })
    };
    // An app Lens may not look at (run as administrator) is told apart by its process id alone.
    let started = if known.unwrap_or(false) { ((made.dwHighDateTime as u64) << 32) | made.dwLowDateTime as u64 } else { 0 };
    Some(super::undo::Owner { pid, started })
}

#[cfg(not(windows))]
fn window_owner(_hwnd: i64) -> Option<super::undo::Owner> {
    None
}

#[cfg(windows)]
fn get_rect(hwnd: i64) -> Option<[i32; 4]> {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::GetWindowRect;
    let mut r = RECT::default();
    unsafe { GetWindowRect(HWND(hwnd as isize as *mut _), &mut r) }.ok()?;
    Some([r.left, r.top, r.right - r.left, r.bottom - r.top])
}

#[cfg(not(windows))]
fn get_rect(_hwnd: i64) -> Option<[i32; 4]> {
    None
}

#[cfg(windows)]
fn set_rect(hwnd: i64, x: i32, y: i32, w: i32, h: i32) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOZORDER};
    // Queued to the app that owns the window, so a frozen app cannot hold Lens up.
    unsafe { SetWindowPos(HWND(hwnd as isize as *mut _), HWND::default(), x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS) }
        .map_err(|_| "Windows didn't let Lens move that window.".to_string())
}

#[cfg(not(windows))]
fn set_rect(_hwnd: i64, _x: i32, _y: i32, _w: i32, _h: i32) -> Result<(), String> {
    Err("Moving windows needs Windows.".into())
}

/// Where a window lands on another monitor: same relative position, clamped to the work area.
pub fn place_on_monitor(rect: [i32; 4], from_work: [i32; 4], to_work: [i32; 4]) -> [i32; 4] {
    let [x, y, w, h] = rect;
    let [fx, fy, fw, fh] = from_work;
    let [tx, ty, tw, th] = to_work;
    let w2 = w.min(tw).max(120);
    let h2 = h.min(th).max(80);
    let rx = if fw > w { (x - fx) as f64 / (fw - w) as f64 } else { 0.0 };
    let ry = if fh > h { (y - fy) as f64 / (fh - h) as f64 } else { 0.0 };
    let nx = tx + ((tw - w2).max(0) as f64 * rx.clamp(0.0, 1.0)).round() as i32;
    let ny = ty + ((th - h2).max(0) as f64 * ry.clamp(0.0, 1.0)).round() as i32;
    [nx, ny, w2, h2]
}

impl Desktop for LensDesktop {
    fn as_stores(&self) -> &dyn Stores {
        self
    }

    fn windows(&self) -> Vec<WinInfo> {
        crate::win_windows::list_running_windows()
            .into_iter()
            .map(|w| WinInfo {
                hwnd: w.hwnd as i64,
                title: w.title,
                app: w.process_name.trim_end_matches(".exe").to_string(),
                focused: w.is_focused,
                minimized: w.is_minimized,
                maximized: w.is_maximized,
            })
            .collect()
    }

    fn monitors(&self) -> Value {
        serde_json::to_value(crate::win_monitors::list_monitors()).unwrap_or(Value::Null)
    }

    fn window_rect(&self, hwnd: i64) -> Option<[i32; 4]> {
        get_rect(hwnd)
    }

    fn window_workspace(&self, hwnd: i64) -> Option<usize> {
        crate::win_workspaces::window_workspaces().into_iter().find(|(h, _)| *h as i64 == hwnd).map(|(_, i)| i)
    }

    fn is_pinned(&self, hwnd: i64) -> bool {
        crate::win_focus_dim::list_pinned().iter().any(|p| p.hwnd as i64 == hwnd)
    }

    fn window_owner(&self, hwnd: i64) -> Option<super::undo::Owner> {
        window_owner(hwnd)
    }

    fn active_workspace(&self) -> Option<usize> {
        let s = crate::win_workspaces::get_workspace_status();
        s.enabled.then_some(s.active)
    }

    fn show_workspace(&self, index: usize) -> Result<(), String> {
        crate::win_workspaces::switch_workspace(&(index + 1).to_string()).map(|_| ())
    }

    fn tile_layout(&self) -> Option<String> {
        let s = crate::win_tiler::get_tiling_status();
        s.enabled.then_some(s.layout)
    }

    fn set_tile_layout(&self, layout: &str) -> Result<(), String> {
        crate::commands::workspaces::run_tiling(&self.app, "tile", layout).map(|_| ())
    }

    fn window_do(&self, hwnd: i64, action: &WinAction) -> Result<String, String> {
        let h = hwnd as isize;
        let title = self.windows().into_iter().find(|w| w.hwnd == hwnd).map(|w| crate::win_mcp::clean_text(&w.title, 60)).unwrap_or_default();
        match action {
            WinAction::Focus => {
                crate::win_windows::bring_forward(h);
                Ok(format!("Switched to \"{}\".", title))
            }
            WinAction::Minimize | WinAction::Maximize | WinAction::Restore | WinAction::Close => {
                let a = match action {
                    WinAction::Minimize => "minimize",
                    WinAction::Maximize => "maximize",
                    WinAction::Restore => "restore",
                    _ => "close",
                };
                crate::win_windows::window_action(h, a);
                Ok(format!("{} \"{}\".", action.verb(), title))
            }
            WinAction::Snap(slot) => {
                crate::win_windows::bring_forward(h);
                std::thread::sleep(std::time::Duration::from_millis(120));
                crate::commands::workspaces::run_tiling(&self.app, "snap", slot)
            }
            WinAction::Move { x, y, w, h: hh } => {
                set_rect(hwnd, *x, *y, *w, *hh)?;
                Ok(format!("Moved \"{}\".", title))
            }
            WinAction::Monitor(target) => {
                let mons = crate::win_monitors::list_monitors();
                if mons.len() < 2 {
                    return Err("There's only one monitor.".into());
                }
                let r = get_rect(hwnd).ok_or("Couldn't read that window's position.")?;
                let (cx, cy) = (r[0] + r[2] / 2, r[1] + r[3] / 2);
                let cur = mons
                    .iter()
                    .position(|m| cx >= m.x && cx < m.x + m.width as i32 && cy >= m.y && cy < m.y + m.height as i32)
                    .unwrap_or(0);
                let to = if target == "next" {
                    (cur + 1) % mons.len()
                } else if target == "prev" || target == "previous" {
                    (cur + mons.len() - 1) % mons.len()
                } else {
                    mons.iter().position(|m| m.id == *target || m.name == *target).ok_or("No monitor with that id.")?
                };
                let wa = |m: &crate::win_monitors::MonitorInfo| [m.work_x, m.work_y, m.work_width as i32, m.work_height as i32];
                let [x, y, w, hh] = place_on_monitor(r, wa(&mons[cur]), wa(&mons[to]));
                set_rect(hwnd, x, y, w, hh)?;
                Ok(format!("Moved \"{}\" to {}.", title, mons[to].name))
            }
            WinAction::Workspace(t) => {
                let s = crate::win_workspaces::move_window(h, t)?;
                Ok(format!("Moved \"{}\" (now on workspace {}).", title, s.active + 1))
            }
            WinAction::Pin(p) => {
                crate::win_focus_dim::set_pinned(h, *p)?;
                Ok(format!("{} \"{}\".", if *p { "Pinned" } else { "Unpinned" }, title))
            }
        }
    }

    fn shelf(&self, action: &ShelfAction) -> Result<Value, String> {
        match action {
            ShelfAction::List { shelf, limit } => {
                let items = crate::commands::shelf::shelf_list(shelf.clone());
                Ok(Value::Array(
                    items
                        .into_iter()
                        .take(*limit)
                        .map(|i| {
                            let hidden = i.local_only && self.external();
                            json!({
                                "id": i.id, "title": i.title, "kind": i.kind, "url": i.url,
                                "tokens": i.approx_tokens, "localOnly": i.local_only,
                                "preview": if hidden { "(stays on this PC)".to_string() } else { crate::win_mcp::clean_text(&i.text, 300) },
                            })
                        })
                        .collect(),
                ))
            }
            ShelfAction::Add { title, text, url } => {
                let input = crate::shelf::ShelfItemInput {
                    kind: Some(crate::shelf::ShelfKind::Text),
                    title: if title.is_empty() { None } else { Some(title.clone()) },
                    text: Some(text.clone()),
                    url: url.clone(),
                    source_app: Some(super::grants::client_label(super::grants::client_kind(&self.client)).to_string()),
                    ..Default::default()
                };
                crate::commands::shelf::shelf_add(self.app.clone(), input, None).map(Value::String)
            }
            ShelfAction::Context { ids } => {
                let c = crate::commands::shelf::shelf_as_context(ids.clone(), None);
                if c.local_only && self.external() {
                    return Err("Some of those Shelf items must stay on this PC, so Lens won't send them to this app.".into());
                }
                serde_json::to_value(c).map_err(|e| e.to_string())
            }
        }
    }

    fn app(&self, launch: bool, name: &str) -> Result<String, String> {
        use crate::ai::tools::ToolHost;
        crate::ai::tools::lens::LensToolHost { app: self.app.clone() }.run(if launch { "launch_app" } else { "focus_app" }, &json!({ "name": name }))
    }

    fn snapshots_dir(&self) -> PathBuf {
        control_dir().join("snapshots")
    }

    fn now_ms(&self) -> u64 {
        crate::win_mcp::now_ms()
    }

    fn memory_policy(&self) -> MemoryPolicy {
        grants().lock().unwrap_or_else(|e| e.into_inner()).memory.clone()
    }

    /// Lens Browser, after Lens Control's gating (browser/agent_control.rs).
    fn browser(&self, call: &super::browser::BrowserCall) -> Result<Value, String> {
        crate::browser::agent_control::run(&self.app, call)
    }

    fn browser_tab(&self, tab: Option<&str>) -> Option<(String, Option<String>)> {
        crate::browser::agent_control::tab_info(tab)
    }

    fn pc_window(&self, call: &crate::pc::PcCall) -> Result<crate::pc::model::Win, String> {
        crate::pc::target(call)
    }

    fn pc(&self, client: &str, call: &crate::pc::PcCall) -> Result<crate::pc::Reply, String> {
        if matches!(call, crate::pc::PcCall::Show { .. }) {
            return shows::step(self, client, call);
        }
        crate::pc::run(call.clone(), self.pc_guard(client))
    }

    fn undo_foreign(&self, what: &super::undo::Foreign) -> Result<String, String> {
        match what.kind.as_str() {
            crate::pc::UNDO_KIND => crate::pc::undo(&what.id),
            _ => Err("Lens can't undo that.".into()),
        }
    }

    fn pets(&self) -> Result<Value, String> {
        let cfg = self.cfg().pet.sanitized();
        let pets: Vec<Value> = crate::pets::list_in(&crate::pets::pets_dir()).iter().map(crate::pets::summary).collect();
        Ok(json!({ "pets": pets, "adopted": cfg.active, "enabled": cfg.enabled, "level": cfg.level }))
    }

    fn pet_preview(&self, spec: &Value) -> Result<String, String> {
        let (id, spec) = crate::pets::save_preview_in(&crate::pets::pets_dir(), spec)?;
        // The pet shelf in Lens shows it with Keep and Discard.
        let _ = self.app.emit(crate::pets::EVT_PREVIEW, &spec);
        Ok(id)
    }

    fn pet_say(&self, who: &str, text: &str) -> Result<(), String> {
        use crate::pets::chat;
        let m = chat::with_log(|l| l.app(who, text, chat::now_ms())).ok_or("text is empty")?;
        let _ = self.app.emit(chat::EVT_CHAT, &m);
        if let Some(line) = chat::bubble_line(&m.text) {
            let _ = self.app.emit(chat::EVT_SAY, json!({ "text": line, "who": m.who }));
        }
        Ok(())
    }

    fn pet_status(&self, client: &str, who: &str, state: &'static str, detail: &str, progress: Option<f64>) -> Result<Value, String> {
        use crate::pets::agents;
        if !self.cfg().pet.sanitized().agent_pets {
            // The person's own switch; an app can't turn it on for itself (pet.agentPets is theirs to set).
            return Err("The user hasn't let AI apps show on their pet. They can turn it on in Settings > Pets > AI apps may bring a pet.".into());
        }
        let now = crate::pets::chat::now_ms();
        if let Some(live) = agents::with_agents(|a| a.report(client, who, state, detail, progress, now)) {
            let _ = self.app.emit(agents::EVT_AGENTS, &live);
        }
        Ok(json!({ "status": "shown", "state": state, "leaseSeconds": agents::LEASE_MS / 1000 }))
    }

    fn pet_release(&self, client: &str) -> Result<(), String> {
        use crate::pets::agents;
        if let Some(live) = agents::with_agents(|a| a.release(client, crate::pets::chat::now_ms())) {
            let _ = self.app.emit(agents::EVT_AGENTS, &live);
        }
        Ok(())
    }

    fn pet_get(&self, id: &str) -> Result<Value, String> {
        let mut pet = crate::pets::list_in(&crate::pets::pets_dir())
            .into_iter()
            .find(|p| p.get("id").and_then(Value::as_str) == Some(id))
            .ok_or("No pet has that id. lens_pet_list shows the ones there are.")?;
        // The painted sheet is a picture of up to 2 MB: say that there is one, never send it.
        if let Some(o) = pet.as_object_mut() {
            if o.remove("sheet").is_some() {
                o.insert("hasSheet".into(), Value::Bool(true));
            }
        }
        Ok(pet)
    }

    fn pet_do(&self, what: &str) -> Result<(), String> {
        crate::pets::lab::send_move(&self.app, what).map(|_| ())
    }

    fn pet_listen(&self, client: &str, wait: std::time::Duration) -> Result<Vec<Value>, String> {
        let msgs = crate::pets::chat::listen(client, wait);
        Ok(msgs.iter().map(|m| json!({ "text": m.text, "at": m.at })).collect())
    }

    fn studio_open(&self, part: Option<&str>) -> Result<(), String> {
        crate::commands::studio::open(&self.app, part)
    }

    fn studio_draft(&self) -> Result<Option<Value>, String> {
        Ok(crate::commands::studio::draft())
    }

    fn studio_propose(&self, who: &str, note: &str, changes: &serde_json::Map<String, Value>) -> Result<(), String> {
        crate::commands::studio::propose(&self.app, who, note, changes)
    }
}

// ---------------------------------------------------------------------------------------------
// Entry points
// ---------------------------------------------------------------------------------------------

pub enum Gate {
    Run,
    Ask(Assessment),
    Block(String),
}

/// Parses and assesses a call for `client` and decides with the client's grants.
pub fn gate(app: &AppHandle, client: &str, tool: &str, args: &Value) -> Result<Gate, String> {
    let call = tools::parse(tool, args)?;
    let d = LensDesktop::new(app, client);
    let mut a = tools::assess(engine(), &d, client, &call)?;
    let decision = grants().lock().unwrap_or_else(|e| e.into_inner()).decide_at(client, &a.capabilities, a.risk, a.site.as_deref(), crate::win_mcp::now_ms());
    if let Decision::Block(m) = &decision {
        log(client, tool, &a.summary, "blocked", None);
        // Say why when the call knows (a password field, a banking page), so an agent doesn't retry.
        return Ok(Gate::Block(match tools::why_not(&a.preview) {
            Some(why) if a.risk == Risk::Blocked => format!("{m} {why}"),
            _ => m.clone(),
        }));
    }
    // The agent-safety gate: look-alike sites, steps planned from untrusted text, the
    // confused-deputy rule and the hard blocks. It can only make a call wait or refuse it.
    let safety = super::safety::check_call(client, &call, a.site.as_deref(), matches!(decision, Decision::Run));
    if safety.is_block() {
        log(client, tool, &a.summary, "blocked by safety", None);
        let _ = app.emit("lens://agentsafe/flag", json!({ "id": "", "source": "control", "label": a.summary, "client": client, "verdict": "block", "setAside": 0, "reasons": super::safety::reasons_json(&safety) }));
        return Ok(Gate::Block(format!("Lens stopped this for safety: {}", safety.text())));
    }
    super::safety::attach(&mut a.preview, &safety);
    if safety.is_ask() {
        // Say what the app read just before asking, so the card explains itself.
        if let Some(t) = crate::agentsafe::gate::taint_for(client) {
            let why = a.preview.get("reason").and_then(Value::as_str).unwrap_or("").trim().to_string();
            a.preview["reason"] = json!(format!("{}{}It asked after reading {}.", why, if why.is_empty() { "" } else { " " }, t.label));
        }
    }
    Ok(match decision {
        Decision::Run if !safety.is_ask() => Gate::Run,
        _ => Gate::Ask(a),
    })
}

/// Whether a call waits for the person: its own steps need a card, or they set this to ask. `Err`
/// with the reason when Lens won't do it at all.
pub fn asks_first(app: &AppHandle, client: &str, tool: &str, args: &Value) -> Result<bool, String> {
    match gate(app, client, tool, args)? {
        Gate::Run => Ok(false),
        Gate::Ask(_) => Ok(true),
        Gate::Block(why) => Err(why),
    }
}

/// Runs a call (already approved or allowed) and records it in the audit log.
pub fn run(app: &AppHandle, client: &str, tool: &str, args: &Value, outcome_word: &str) -> Result<Outcome, String> {
    use crate::presence::{pause::Origin, tool};
    // "you" is the person pressing something in Lens itself; anyone else says who planned it.
    let origin = if client == "you" { Origin::Person } else { tool::current_origin() };
    tool::with_origin(origin, || run_as(app, client, tool, args, outcome_word))
}

fn run_as(app: &AppHandle, client: &str, tool: &str, args: &Value, outcome_word: &str) -> Result<Outcome, String> {
    let call = tools::parse(tool, args)?;
    let mut d = LensDesktop::new(app, client);
    d.asked = asked_with_theme(&call, |look| super::engine::load_snapshot(&d.snapshots_dir(), look).map(|s| s.values).unwrap_or_default());
    let summary = tools::assess(engine(), &d, client, &call).map(|a| a.summary).unwrap_or_else(|_| tool.to_string());
    // "Lens at work": show who is doing what before it happens; refuse when the user pressed Stop.
    if let Err(e) = crate::presence::before_control(app, client, &call, &summary, get_rect) {
        log(client, tool, &summary, "stopped", None);
        return Err(e);
    }
    let look = changes_pack(&call).then(|| super::undo::look(engine(), &d, &LOOK_WATCH, None));
    match tools::execute(engine(), &d, client, &call) {
        Ok(o) => {
            if let (Some(before), Some(id)) = (look, &o.undo_id) {
                settle_pack(&d, id, before);
            }
            // An outside app was just handed untrusted content: scan it, set the findings aside
            // for the viewer, and remember it so the app's next write requests are checked as
            // possibly planned from that content.
            if d.external() {
                if let Some(label) = super::safety::facts(&call, None).reads_untrusted {
                    let scanned = crate::agentsafe::gate::scan_text(&o.text, "tool", label);
                    crate::agentsafe::gate::taint_note(client, label, scanned.injection);
                } else if matches!(call, Call::Windows) {
                    // Window titles come from pages and documents; they only count when they
                    // actually carry something that reads as an instruction.
                    let scanned = crate::agentsafe::gate::scan_text(&o.text, "tool", "window titles");
                    if !scanned.injection.is_clean() {
                        crate::agentsafe::gate::taint_note(client, "window titles", scanned.injection);
                    }
                }
            }
            if !matches!(call, Call::List { .. } | Call::Get { .. } | Call::Windows | Call::PetList | Call::PetListen(_) | Call::PetStatus { .. } | Call::PetRelease | Call::PetCapabilities | Call::PetGet(_) | Call::PetValidate(_)) {
                log(client, tool, &summary, outcome_word, o.undo_id.clone());
                let _ = app.emit("lens://control/changed", json!({ "tool": tool, "undoId": o.undo_id }));
            }
            Ok(o)
        }
        Err(e) => {
            log(client, tool, &summary, "failed", None);
            Err(e)
        }
    }
}

/// The in-app assistant and voice: tool proposals were already approved by the user for every
/// mutating `lens_*` tool, so only Blocked grants stop it here.
pub fn run_internal(app: &AppHandle, client: &str, tool: &str, args: &Value) -> Result<Outcome, String> {
    match gate(app, client, tool, args)? {
        Gate::Block(m) => Err(m),
        _ => run(app, client, tool, args, "approved"),
    }
}

const LOOK_WATCH: super::undo::Watch =
    super::undo::Watch { settings: super::undo::LOOK, windows: super::undo::Windows::None, workspace: false, layout: false, wait_ms: super::undo::SOON_MS };

/// A theme pack asked for as one setting brings its accent, icons and Dock along a moment later,
/// from a Lens page.
fn changes_pack(call: &Call) -> bool {
    match call {
        Call::Set { changes } => changes.contains_key("theme.preset"),
        Call::Preset(id) => id.starts_with("pack:"),
        Call::SnapshotRestore(_) => true,
        _ => false,
    }
}

/// What a step sets besides a theme, by path: "Tokyo Night with a pink accent". The theme comes along a moment
/// later with an accent of its own, and these win over it. `saved`: the settings of a saved look.
pub(super) fn asked_with_theme(call: &Call, saved: impl Fn(&str) -> Map<String, Value>) -> Map<String, Value> {
    let mut all = match call {
        Call::Set { changes } => changes.clone(),
        Call::SnapshotRestore(look) => saved(look),
        _ => Map::new(),
    };
    all.retain(|path, _| path != "theme.preset" && catalogue::split_store(path).0 == "config");
    all
}

/// Waits for the pack to be in place, then makes the step's undo put back all it changed.
fn settle_pack(d: &LensDesktop, id: &str, before: super::undo::Seen) {
    let start = std::time::Instant::now();
    let mut last = super::undo::Seen::default();
    while start.elapsed() < std::time::Duration::from_millis(super::undo::SOON_MS) {
        std::thread::sleep(std::time::Duration::from_millis(200));
        let now = super::undo::look(engine(), d, &LOOK_WATCH, None);
        if now == last {
            break;
        }
        last = now;
    }
    let (changes, _) = super::undo::moved(engine(), &before, &last);
    if !changes.is_empty() {
        engine().amend(id, changes);
    }
}

/// Runs an assistant, voice or menu tool and keeps what it takes to undo it. Gives back the text
/// and the undo id, when the step changed something Lens can put back.
pub fn run_undoable(app: &AppHandle, tool: &str, args: &Value, act: impl FnOnce() -> Result<String, String>) -> Result<(String, Option<String>), String> {
    let Some(watch) = super::undo::watch(tool) else { return Ok((act()?, None)) };
    let client = crate::presence::tool::current_actor().kind;
    let d = LensDesktop::new(app, &client);
    let only = match watch.windows {
        super::undo::Windows::Named => {
            let name = args.get("name").and_then(Value::as_str).unwrap_or("focused");
            crate::voice::winops::resolve_window(name).ok().map(|h| h as i64)
        }
        _ => None,
    };
    let (text, changes, desk) = super::undo::observe(engine(), &d, &watch, only, act)?;
    if changes.is_empty() && desk.is_empty() {
        return Ok((text, None));
    }
    let rec = engine().record(super::engine::UndoRecord {
        capabilities: super::undo::capabilities(engine(), &changes, &desk),
        changes,
        whole: true,
        desk: (!desk.is_empty()).then_some(desk),
        ..Engine::entry_for(&client, &crate::ai::tools::describe(tool, args), crate::win_mcp::now_ms())
    });
    let _ = app.emit("lens://control/changed", json!({ "tool": tool, "undoId": rec.id }));
    Ok((text, Some(rec.id)))
}

/// "Undo" pressed or said by the person, for one step or a whole run.
pub fn undo_steps(app: &AppHandle, ids: &[String]) -> super::undo::UndoneAll {
    super::undo::undo_all(ids, |id| run(app, "you", "lens_undo", &json!({ "id": id }), "undone").map(|o| o.text))
}

/// The card for an app Lens can't verify: no green "known source" dot, and nothing to remember
/// (a trust or a session grant would be open to any other app without a token).
pub fn unverified_card(pv: &mut Value) {
    if let Some(o) = pv.as_object_mut() {
        o.remove("similar");
        if o.get("tone").and_then(Value::as_str) != Some("danger") {
            o.insert("tone".into(), json!("neutral"));
        }
    }
}

/// The card's data for a pending call: the assessment preview plus the "This task can" list.
pub fn preview(app: &AppHandle, client: &str, tool: &str, args: &Value) -> Result<Value, String> {
    let (caps, mut pv) = if tools::is_control_tool(tool) {
        let call = tools::parse(tool, args)?;
        let mut a = tools::assess(engine(), &LensDesktop::new(app, client), client, &call)?;
        let granted = matches!(
            grants().lock().unwrap_or_else(|e| e.into_inner()).decide_at(client, &a.capabilities, a.risk, a.site.as_deref(), crate::win_mcp::now_ms()),
            Decision::Run
        );
        super::safety::attach(&mut a.preview, &super::safety::check_call(client, &call, a.site.as_deref(), granted));
        (a.capabilities, a.preview)
    } else {
        let (caps, risk, mut pv) = legacy_preview(client, tool, args)?;
        let granted = matches!(grants().lock().unwrap_or_else(|e| e.into_inner()).decide(client, &caps, risk), Decision::Run);
        super::safety::attach(&mut pv, &super::safety::check_legacy(client, tool, granted));
        (caps, pv)
    };
    let g = grants().lock().unwrap_or_else(|e| e.into_inner());
    pv["taskList"] = g.task_list(client, &caps);
    let kind = super::grants::client_kind(client);
    pv["source"] = json!({ "client": client, "kind": kind, "label": super::grants::client_label(kind) });
    if kind == super::grants::UNVERIFIED {
        unverified_card(&mut pv);
    }
    Ok(pv)
}

/// The card for one of the pre-existing tools. An error for a step of Lens's own that no other app is
/// ever offered, such as restarting the PC: its registry (`ai::tools`) has already said it may be
/// asked about, and the caller has its card.
fn legacy_preview(client: &str, tool: &str, args: &Value) -> Result<(Vec<Capability>, Risk, Value), String> {
    let kind = super::grants::client_kind(client);
    if kind == "internal" && legacy_capability(tool).is_none() {
        return Err(format!("{tool} isn't offered to other apps."));
    }
    let (caps, risk) = legacy_needs(tool);
    let text = crate::ai::tools::describe(tool, args);
    let pv = json!({
        "question": format!("{}?", text), "reason": format!("{} wants to {}.", super::grants::client_label(kind), text.to_lowercase()),
        "verb": "Allow", "kind": "none", "details": [], "reversible": tool != "close_app", "risk": risk,
        "holdToConfirm": risk == Risk::Confirm, "capabilities": caps.iter().map(|c| c.id()).collect::<Vec<_>>()
    });
    Ok((caps, risk, pv))
}

/// Capabilities and risk of the pre-existing MCP / AI tools, so grants cover them too. Any other is
/// refused.
pub fn legacy_needs(tool: &str) -> (Vec<Capability>, Risk) {
    let risk = match (tool, legacy_capability(tool)) {
        (_, None) => Risk::Blocked,
        ("close_app" | "create_note" | "run_action", _) => Risk::Confirm,
        _ => Risk::Low,
    };
    (vec![legacy_capability(tool).unwrap_or(Capability::Destructive)], risk)
}

fn legacy_capability(tool: &str) -> Option<Capability> {
    use Capability as C;
    Some(match tool {
        "list_windows" | "search" | "get_action_status" | "search_files" => C::ReadSettings,
        "focus_window" | "tile_windows" | "switch_workspace" | "focus_app" | "snap_window" | "arrange_windows" | "show_desktop" => C::ArrangeWindows,
        "apply_theme_pack" | "set_theme_pack" | "set_color_mode" | "set_accent" => C::ChangeLook,
        "set_volume" | "set_brightness" | "toggle_night_light" | "set_night_light" | "set_mute" | "set_dnd" | "set_focus_mode" | "start_timer" => C::QuickSettings,
        "launch_app" | "open_settings_page" => C::LaunchApps,
        "close_app" => C::CloseApps,
        "create_note" => C::UseShelf,
        "run_action" => C::ChangeSettings,
        _ => return None,
    })
}

/// Grants decision for a pre-existing tool (MCP gating for non-`lens_*` tools).
pub fn legacy_decision(client: &str, tool: &str) -> Decision {
    let (caps, risk) = legacy_needs(tool);
    let decision = grants().lock().unwrap_or_else(|e| e.into_inner()).decide(client, &caps, risk);
    if matches!(decision, Decision::Block(_)) {
        return decision;
    }
    // Same agent-safety gate as `gate` above, for the older tools.
    let safety = super::safety::check_legacy(client, tool, matches!(decision, Decision::Run));
    if safety.is_block() {
        log(client, tool, tool, "blocked by safety", None);
        Decision::Block(format!("Lens stopped this for safety: {}", safety.text()))
    } else if safety.is_ask() {
        Decision::Ask
    } else {
        decision
    }
}

// ---------------------------------------------------------------------------------------------
// MCP resources
// ---------------------------------------------------------------------------------------------

pub fn resources() -> Vec<Value> {
    let mut list = vec![
        json!({ "uri": "lens://settings/catalogue", "name": "Lens settings catalogue", "description": "Every Lens setting with its path, label, description, allowed values and an example.", "mimeType": "application/json" }),
        json!({ "uri": "lens://theme/current", "name": "Current look", "description": "The current theme, Dock, window frames, borders, cursor effects and wallpaper values.", "mimeType": "application/json" }),
        json!({ "uri": "lens://shelf/items", "name": "Shelf", "description": "Items on the user's Shelf (needs \"Use Shelf\" allowed for this app).", "mimeType": "application/json" }),
        json!({ "uri": "lens://pet/spec", "name": "Desktop pet format", "description": "How to design a Lens desktop pet for lens_pet_create: the PetSpec fields, allowed values and art direction.", "mimeType": "text/markdown" }),
    ];
    // How to make a pet, only while Pets are offered.
    if !crate::pets::available() {
        list.retain(|r| r["uri"] != "lens://pet/spec");
    }
    list
}

pub fn read_resource(app: &AppHandle, client: &str, uri: &str) -> Result<Value, String> {
    let g = grants().lock().unwrap_or_else(|e| e.into_inner()).clone();
    if uri == "lens://pet/spec" && !crate::pets::available() {
        return Err(crate::pets::HIDDEN.into());
    }
    if uri == "lens://pet/spec" {
        // Lens's own words about a file format: nothing of the user's.
        log(client, "resources/read", uri, "ran", None);
        return Ok(json!({ "contents": [{ "uri": uri, "mimeType": "text/markdown", "text": crate::pets::SPEC_RESOURCE }] }));
    }
    let d = LensDesktop::new(app, client);
    let body = match uri {
        "lens://settings/catalogue" => {
            if g.level(client, Capability::ReadSettings) == Level::Blocked {
                return Err("Reading settings is blocked for this app in Lens.".into());
            }
            let mut doc = catalogue::export_json(&engine().entries);
            if let Some(list) = doc.get_mut("tools").and_then(Value::as_array_mut) {
                list.retain(|t| t["name"].as_str().is_some_and(|n| tools::shown().any(|s| s.name == n)));
            }
            doc
        }
        "lens://theme/current" => {
            if g.level(client, Capability::ReadSettings) == Level::Blocked {
                return Err("Reading settings is blocked for this app in Lens.".into());
            }
            Value::Object(engine().look_values(&d)?)
        }
        "lens://shelf/items" => {
            if g.level(client, Capability::UseShelf) != Level::Allowed {
                return Err("Allow \"Use Shelf\" for this app in Lens (Lens Magic › Permissions) to share Shelf items.".into());
            }
            let items = d.shelf(&ShelfAction::List { shelf: None, limit: 100 })?;
            if d.external() {
                let scanned = crate::agentsafe::gate::scan_text(&items.to_string(), "tool", "Shelf items");
                crate::agentsafe::gate::taint_note(client, "Shelf items", scanned.injection);
            }
            items
        }
        _ => return Err("Unknown resource.".into()),
    };
    log(client, "resources/read", uri, "ran", None);
    Ok(json!({ "contents": [{ "uri": uri, "mimeType": "application/json", "text": body.to_string() }] }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::{everyday, tools as own};

    /// Every step of Lens's own that waits for an OK: its card must have an Allow on it.
    #[test]
    fn what_is_asked_for_with_a_theme_goes_along() {
        let call = tools::parse("lens_set", &json!({ "changes": { "theme.preset": "tokyo-night", "theme.customAccent": "#f472b6", "windowStyling.dimInactive": 20 } })).unwrap();
        assert_eq!(Value::Object(asked_with_theme(&call, |_| Map::new())), json!({ "theme.customAccent": "#f472b6" }));
        let saved = |look: &str| json!({ "theme.preset": "nord-frost", "windowControls.frameStyle": look }).as_object().unwrap().clone();
        assert_eq!(Value::Object(asked_with_theme(&Call::SnapshotRestore("windows".into()), saved)), json!({ "windowControls.frameStyle": "windows" }));
        assert!(asked_with_theme(&Call::Preset("pack:nord-frost".into()), saved).is_empty());
    }

    #[test]
    fn a_step_that_asks_can_be_agreed_to() {
        let args = json!({ "name": "Notepad", "do": "restart" });
        let asks: Vec<&str> = own::REGISTRY.iter().chain(everyday::TOOLS).filter(|t| t.risk == Risk::Confirm).map(|t| t.name).collect();
        for tool in ["close_app", "lock_screen", "hide_taskbar", "power", "when_ask"] {
            assert!(asks.contains(&tool), "{tool}");
        }
        for tool in asks {
            // Without a preview of its own the card is the one in commands/ai.rs, which can be agreed to.
            if let Ok((_, risk, pv)) = legacy_preview("internal", tool, &args) {
                assert_ne!(risk, Risk::Blocked, "{tool}");
                assert_ne!(pv["risk"], "blocked", "{tool}");
            }
        }
    }

    #[test]
    fn another_app_never_gets_a_step_it_isnt_offered() {
        for client in ["Claude Desktop", "claude-code", "voice", "Some app", "Lens assistant (unverified)"] {
            for tool in ["power", "when_ask", "lock_screen", "hide_taskbar", "delete_file", "made_up"] {
                assert_eq!(legacy_needs(tool), (vec![Capability::Destructive], Risk::Blocked), "{tool}");
                if super::super::grants::client_kind(client) != "internal" {
                    assert_eq!(legacy_preview(client, tool, &json!({})).unwrap().2["risk"], "blocked", "{client} {tool}");
                }
                assert!(matches!(legacy_decision(client, tool), Decision::Block(_)), "{client} {tool}");
            }
        }
    }
}
