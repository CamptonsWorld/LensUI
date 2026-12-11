//! Lens Studio, the everything editor (docs/plans/lens-studio.md), and the outside-AI tools that
//! reach it (`lens_studio_open`, `lens_studio_draft`, `lens_studio_propose` in control::tools).
//!
//! The draft lives in the Studio window. It reports a copy here a moment after each edit, so an AI
//! app can read what the person is working on. Proposals go the other way as an event: Studio shows
//! them on a card, and nothing reaches the desktop until the person presses Apply there.

use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

/// Sent to the Studio window: open on a part (`{ "part": "dock" }`).
pub const EVT_OPEN: &str = "lens://studio-open";
/// Sent to the Studio window: changes an AI app suggests (`{ client, note, changes }`).
pub const EVT_PROPOSAL: &str = "lens://studio-proposal";
/// The Studio window's view switch (src/wallpapers/open.ts).
const EVT_VIEW: &str = "lens://studio-view";

/// Biggest draft copy kept (the draft is look settings only; this is far above a real one).
const MAX_DRAFT_BYTES: usize = 256 * 1024;

#[derive(Default)]
struct Studio {
    draft: Option<Value>,
    pending_part: Option<String>,
    pending_proposal: Option<Value>,
}

fn studio() -> &'static Mutex<Studio> {
    static S: std::sync::OnceLock<Mutex<Studio>> = std::sync::OnceLock::new();
    S.get_or_init(|| Mutex::new(Studio::default()))
}

/// Studio's copy of its draft (part, mode, changes, values). Too big or not an object: dropped.
#[tauri::command]
pub(crate) fn studio_report_draft(draft: Value) {
    if !draft.is_object() || draft.to_string().len() > MAX_DRAFT_BYTES {
        return;
    }
    studio().lock().unwrap_or_else(|e| e.into_inner()).draft = Some(draft);
}

/// What an AI app left for a Studio window that wasn't open yet: the part to open on and a
/// proposal, each once (Studio asks when it starts).
#[tauri::command]
pub(crate) fn studio_take_pending() -> Value {
    let mut s = studio().lock().unwrap_or_else(|e| e.into_inner());
    json!({ "part": s.pending_part.take(), "proposal": s.pending_proposal.take() })
}

/// The last draft Studio reported, or None when Studio hasn't been opened since Lens started.
pub fn draft() -> Option<Value> {
    studio().lock().unwrap_or_else(|e| e.into_inner()).draft.clone()
}

/// Opens the Studio window on the editor, on `part` when given.
pub fn open(app: &AppHandle, part: Option<&str>) -> Result<(), String> {
    studio().lock().unwrap_or_else(|e| e.into_inner()).pending_part = part.map(str::to_string);
    let state = app.state::<crate::app::AppState>();
    crate::commands::surfaces::open_surface(app.clone(), state, "studio".into());
    let _ = app.emit(EVT_VIEW, "editor");
    let _ = app.emit(EVT_OPEN, json!({ "part": part }));
    Ok(())
}

/// Shows an AI app's suggested changes on a card in Studio (opening Studio first).
pub fn propose(app: &AppHandle, client: &str, note: &str, changes: &serde_json::Map<String, Value>) -> Result<(), String> {
    open(app, None)?;
    let payload = json!({ "client": client, "note": note, "changes": changes });
    // A Studio window that is still being built misses the event; keep it for its first look.
    studio().lock().unwrap_or_else(|e| e.into_inner()).pending_proposal = Some(payload.clone());
    app.emit(EVT_PROPOSAL, payload).map_err(|e| e.to_string())
}
