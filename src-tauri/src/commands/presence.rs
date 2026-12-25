//! Commands for "Lens at work" (src-tauri/src/presence, docs/PRESENCE.md).
//!
//! Rust callers use `crate::presence::announce` directly. These commands are for Lens's own
//! windows (voice HUD, the AI apply bridge, Lens Browser's UI, the magic window, Lens Apps): they
//! may only announce as Lens itself — never as an outside app — so a page can't fake or hide a
//! Claude session.

use crate::app::fastwin::FastWin as _;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, WebviewWindow};

use crate::presence::{self, Actor, Announce, LRect, PresenceConfig, Step};

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AnnounceInput {
    /// internal | voice | magic | apps (anything else is treated as internal).
    pub actor: String,
    pub step: Step,
    /// Target in the calling window's CSS px (converted to screen px here).
    pub target_css: Option<LRect>,
    pub dest_css: Option<LRect>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnounceResult {
    pub stopped: bool,
    pub wait_ms: u32,
}

fn own_actor(kind: &str) -> Actor {
    match kind {
        "voice" | "magic" | "apps" => Actor::of_kind(kind),
        _ => Actor::lens(),
    }
}

fn css_to_screen(win: &WebviewWindow, r: LRect) -> Option<presence::PRect> {
    let origin = win.inner_position().ok()?;
    let scale = win.fast_scale_factor().unwrap_or(1.0);
    Some(presence::geom::page_to_screen(r, (origin.x, origin.y), scale, (0.0, 0.0)))
}

/// Async on purpose: the first step creates the overlay window, and building a window from a
/// synchronous command deadlocks the main thread on Windows (WebView2).
#[tauri::command]
pub async fn presence_announce(app: AppHandle, window: WebviewWindow, input: AnnounceInput) -> AnnounceResult {
    let mut step = input.step;
    if let Some(r) = input.target_css.and_then(|r| css_to_screen(&window, r)) {
        step.target = Some(r);
    }
    if let Some(r) = input.dest_css.and_then(|r| css_to_screen(&window, r)) {
        step.dest = Some(r);
    }
    match presence::announce(&app, &own_actor(&input.actor), step) {
        Announce::Stopped => AnnounceResult { stopped: true, wait_ms: 0 },
        Announce::Go { wait_ms } => AnnounceResult { stopped: false, wait_ms },
    }
}

/// Async for the same reason as `presence_announce` (a Done step can be a run's first step).
#[tauri::command]
pub async fn presence_done(app: AppHandle, actor: String, label: Option<String>) {
    presence::done(&app, &own_actor(&actor), label.as_deref().unwrap_or("Done"));
}

/// "Pause agents" and "Resume agents" (docs/PRESENCE.md). Lens's own windows call this when the
/// person presses the button; no tool and no MCP call reaches it.
#[tauri::command(async)]
pub fn agents_set_paused(app: AppHandle, paused: bool) -> Result<(), String> {
    presence::set_paused(&app, paused).map_err(|e| {
        eprintln!("[Lens presence] saving Pause agents: {e}");
        if paused { "Agents are paused, but Lens couldn't save that, so a restart would let them go on." } else { "Agents can use Lens again, but Lens couldn't save that, so they may be paused after a restart." }.to_string()
    })
}

#[tauri::command]
pub fn agents_paused() -> bool {
    presence::pause::paused()
}

/// Orb click, banner Stop, Esc inside a Lens window.
#[tauri::command]
pub fn presence_stop(app: AppHandle) -> Vec<String> {
    presence::stop(&app)
}

#[tauri::command]
pub fn presence_get_config() -> PresenceConfig {
    presence::config()
}

#[tauri::command]
pub fn presence_set_config(app: AppHandle, config: PresenceConfig) -> Result<PresenceConfig, String> {
    let c = presence::set_config(config)?;
    #[cfg(windows)]
    {
        presence::win::sync_hotkey(&app, &c.pause_hotkey);
    }
    #[cfg(not(windows))]
    let _ = app;
    Ok(c)
}

/// The step the overlay should be showing (for an overlay that just loaded).
#[tauri::command]
pub fn presence_last() -> Option<presence::PresenceEvent> {
    #[cfg(windows)]
    {
        presence::win::last()
    }
    #[cfg(not(windows))]
    {
        None
    }
}

/// Shows the person something in an app, or says what a thing there is, when that is what they said (`pc::show`). It never
/// presses anything. `None`: the sentence is about something else. How it goes on from there comes as `lens://pc/show`.
#[tauri::command]
pub async fn pc_show(app: AppHandle, window: WebviewWindow, say: String, typed: bool, need: crate::pc::show::ShowNeed) -> Result<Option<crate::pc::showing::ShowAnswer>, String> {
    // The Buddy on the desktop says the words itself. Asked anywhere else, they stand at the ring.
    let said = window.label() == crate::buddy::desk::LABEL;
    tauri::async_runtime::spawn_blocking(move || crate::control::lens::show(&app, &say, typed, need, said)).await.map_err(|e| e.to_string())?
}

/// "Next", "Do it for me" or "Stop", to the ring that is up. `false`: that one isn't up any more.
#[tauri::command]
pub fn pc_show_say(id: Option<u64>, word: crate::pc::showing::ShowWord) -> bool {
    crate::pc::showing::say(id, word)
}

/// "Watch me", and what they say while Lens watches and about what it learned (`pc::watch`). Only the person's own sentence
/// gets here: it is no tool, and no other app can ask for it. `None`: the sentence is about something else. How it goes comes
/// as `lens://pc/watch`.
#[tauri::command]
pub async fn pc_watch(app: AppHandle, say: String) -> Result<Option<crate::control::lens::WatchAnswer>, String> {
    // The first time, the bar's window has to load before Lens watches.
    tauri::async_runtime::spawn_blocking(move || crate::control::lens::watch(&app, &say)).await.map_err(|e| e.to_string())?
}

/// What Lens watches now, or learned last and hasn't been told what to do with, for a page that just loaded.
#[tauri::command]
pub fn pc_watch_now(window: tauri::WebviewWindow) -> Option<crate::pc::watch::session::WatchNews> {
    presence::watching::page(window.label())
}

/// A key on the bar. `false`: Lens isn't watching any more.
#[tauri::command]
pub fn pc_watch_say(word: crate::pc::watch::WatchWord) -> bool {
    crate::pc::watch::session::say(word)
}

/// The person drags the bar somewhere else.
#[tauri::command(async)]
pub fn pc_watch_drag(app: AppHandle) {
    presence::watching::drag(&app);
}

/// The ring round what Lens is showing somebody now, for a page that just loaded (presence/ring.rs).
#[tauri::command]
pub fn presence_ring(window: tauri::WebviewWindow) -> Option<presence::ring::Round> {
    #[cfg(windows)]
    {
        presence::win::ring_for(window.label())
    }
    #[cfg(not(windows))]
    {
        let _ = window;
        None
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PresenceStatus {
    pub config: PresenceConfig,
    pub hotkey_ok: bool,
    pub active: Vec<String>,
    pub paused: bool,
}

#[tauri::command]
pub fn presence_status(app: AppHandle) -> PresenceStatus {
    let config = presence::config();
    #[cfg(windows)]
    let hotkey_ok = {
        let _ = &app;
        presence::win::hotkey_ok()
    };
    #[cfg(not(windows))]
    let hotkey_ok = {
        let _ = &app;
        false
    };
    let active = presence::state().lock().unwrap_or_else(|e| e.into_inner()).active_kinds(presence::now_ms());
    PresenceStatus { config, hotkey_ok, active, paused: presence::pause::paused() }
}

/// Called from app setup: registers the pause hotkey.
pub fn startup(app: &AppHandle) {
    #[cfg(windows)]
    {
        let c = presence::config();
        presence::win::sync_hotkey(app, &c.pause_hotkey);
    }
    // The approval window's hotkey (shown on the "Approve N actions" pill once registered).
    let _ = presence::esc::register_approval_hotkey(app);
}

/// The hotkey that opens the approval window, as shown on the pill ("Ctrl Alt Y"), or `None`
/// when Windows wouldn't let Lens register one.
#[tauri::command]
pub fn approval_hotkey() -> Option<String> {
    presence::esc::approval_hotkey()
}

pub fn shutdown(app: &AppHandle) {
    #[cfg(windows)]
    presence::win::shutdown(app);
    presence::esc::undo();
    #[cfg(not(windows))]
    let _ = app;
}
