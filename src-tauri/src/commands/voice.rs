//! Voice control commands. The contract (names, shapes, events) is in docs/VOICE.md and
//! src/voice/contract.ts.

use crate::voice::say::{SpokenSound, Voice};
use crate::voice::{self, config::VoiceConfig, AskedManner, VoiceStatus};
use serde::Serialize;
use serde_json::Value;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
pub struct Mic {
    pub id: String,
    pub name: String,
}

/// Runs blocking work (PowerShell, process start) off the async runtime.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|_| "Voice hit an internal error.".to_string())
}

#[tauri::command]
pub fn voice_status(app: AppHandle) -> VoiceStatus {
    voice::init(&app);
    voice::status()
}

#[tauri::command]
pub fn voice_set_config(app: AppHandle, config: VoiceConfig) -> Result<VoiceStatus, String> {
    voice::init(&app);
    voice::apply(config, true)?;
    crate::app::setup::ensure_voice_windows(&app);
    Ok(voice::status())
}

/// Dock / Lens Mini mic button: `down` true on press, false on release.
#[tauri::command]
pub fn voice_ptt(app: AppHandle, down: bool) {
    voice::init(&app);
    if down {
        crate::app::setup::ensure_voice_windows(&app);
    }
    voice::feed(if down { voice::state::Input::PttDown } else { voice::state::Input::PttUp });
}

#[tauri::command]
pub fn voice_mute(app: AppHandle, muted: bool) {
    voice::init(&app);
    voice::set_muted(muted);
}

#[tauri::command]
pub fn voice_cancel() {
    voice::cancel();
}

/// One sentence for Lens Buddy's window, as plain words (`voice/dictate.rs`). Only that window can
/// ask, and only in a build that has it. The words arrive as `lens://voice/dictation`.
#[tauri::command]
pub fn voice_dictate(window: tauri::WebviewWindow, turn: u32, step: voice::dictate::Step) -> Result<(), String> {
    if !crate::buddy::available() || !crate::buddy::WINDOWS.contains(&window.label()) {
        return Err("This window can't use the microphone.".into());
    }
    voice::init(window.app_handle());
    voice::dictate(window.label(), turn, step)
}

/// Yes / No on a confirmation card.
#[tauri::command]
pub fn voice_answer(yes: bool) {
    voice::answer(yes);
}

/// Off the main thread, like `control_undo`: putting a change back can wait on another app.
#[tauri::command(async)]
pub fn voice_undo() -> Result<String, String> {
    crate::blocking::block_here(voice::undo_last)
}

/// A typed command through the same pipeline and gating (HUD text box, settings "Try it").
#[tauri::command]
pub fn voice_run_text(app: AppHandle, text: String) -> Result<(), String> {
    voice::init(&app);
    voice::run_typed(&text)
}

#[tauri::command]
pub fn voice_commands() -> Value {
    voice::catalog_json()
}

/// Shows the live mic level in settings for a few seconds.
#[tauri::command]
pub fn voice_test_mic(app: AppHandle, on: bool) {
    voice::init(&app);
    voice::test_mic(on);
}

#[tauri::command]
pub async fn voice_list_mics() -> Result<Vec<Mic>, String> {
    blocking(|| voice::winops::list_mics().into_iter().map(|(id, name)| Mic { id, name }).collect()).await
}

/// The voices this PC has. `older`: also those only Windows' older speech has, which takes a second
/// or two to find out.
#[tauri::command]
pub async fn voice_list_tts_voices(older: Option<bool>) -> Result<Vec<Voice>, String> {
    blocking(move || voice::say::all_voices(older.unwrap_or(false))).await
}

/// Conversation mode on/off (the conversation view's open/close).
#[tauri::command]
pub fn voice_converse(app: AppHandle, on: bool) {
    voice::init(&app);
    voice::set_conversation(on);
}

/// Speaks an answer with word progress (`lens://voice/speech`); returns the utterance id.
/// `stop_on_esc`: something the person asked to have read out, which Esc ends in any app.
/// `manner`: how it is said, where that isn't as in Settings. Fails when it can't be heard.
#[tauri::command]
pub async fn voice_say(app: AppHandle, text: String, stop_on_esc: Option<bool>, manner: Option<AskedManner>) -> Result<u64, String> {
    voice::init(&app);
    let how = manner.unwrap_or_default();
    blocking(move || if stop_on_esc.unwrap_or(false) { voice::read_out(&text) } else { voice::speak_answer(&text, &how) }).await?
}

/// A line as sound, for a clip Lens Buddy speaks in. Nothing is played.
#[tauri::command]
pub async fn voice_sound(app: AppHandle, text: String, manner: Option<AskedManner>) -> Result<SpokenSound, String> {
    voice::init(&app);
    blocking(move || voice::sound_of(&text, &manner.unwrap_or_default())).await?
}

#[tauri::command]
pub fn voice_stop_speaking() {
    voice::stop_speaking();
}

/// The Dock shows (or stops showing) the voice UI; the floating HUD steps aside for it.
#[tauri::command]
pub fn voice_set_dock_ui(app: AppHandle, active: bool) {
    voice::init(&app);
    voice::set_dock_ui(active);
}

/// What "Turn on voice" found already on this PC (docs/plans/voice-setup.md).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceSetupFound {
    pub server: Option<String>,
    pub model: Option<String>,
    /// The download that would fill what's missing: ids for `transcribe_setup_download`.
    pub download_ids: Vec<String>,
    /// Lens's own tools folder, shown before anything is downloaded.
    pub folder: String,
}

fn found_for(language: &str) -> VoiceSetupFound {
    let tools = crate::win_mcp::lens_dir().join("tools").join("whisper");
    let path_dirs: Vec<std::path::PathBuf> = std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()).collect();
    let (server, model) = voice::whisper::find_installed(&tools, &path_dirs, language, &|p: &std::path::Path| p.is_file());
    let mut download_ids = Vec::new();
    if server.is_none() {
        download_ids.push("whisper-cpp".to_string());
    }
    if model.is_none() {
        download_ids.push(if language == "en" { "model-base-en" } else { "model-base" }.to_string());
    }
    VoiceSetupFound {
        server: server.map(|p| p.to_string_lossy().into_owned()),
        model: model.map(|p| p.to_string_lossy().into_owned()),
        download_ids,
        folder: tools.to_string_lossy().into_owned(),
    }
}

#[tauri::command]
pub async fn voice_setup_find(app: AppHandle) -> Result<VoiceSetupFound, String> {
    voice::init(&app);
    let lang = voice::status().config.language.clone();
    blocking(move || found_for(&lang)).await
}

/// Points Voice at what was found (after the verified download, or files already here), keeping
/// paths the person chose by hand when they still exist. Doesn't turn voice on by itself.
#[tauri::command]
pub async fn voice_setup_use_found(app: AppHandle) -> Result<VoiceStatus, String> {
    voice::init(&app);
    let mut cfg = voice::status().config.clone();
    let lang = cfg.language.clone();
    let found = blocking(move || found_for(&lang)).await?;
    let keep = |p: &str| !p.trim().is_empty() && std::path::Path::new(p).is_file();
    if !keep(&cfg.whisper_server_path) {
        cfg.whisper_server_path = found.server.clone().ok_or("whisper.cpp isn't on this PC yet. Download it first.")?;
    }
    if !keep(&cfg.whisper_model_path) {
        cfg.whisper_model_path = found.model.clone().ok_or("No speech model is on this PC yet. Download one first.")?;
    }
    voice::apply(cfg, true)?;
    Ok(voice::status())
}
