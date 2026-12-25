//! The Pet lab and the pet's layer (docs/plans/pets.md §11).
//!
//! - **Lab:** while the `petlab` window is open the pet lives on the display the lab picked (one window, at
//!   whatever level the person chose), shows in screenshots (the capture exclusion is lifted), and can draw a map
//!   of its floors and walls. Closing the lab puts all of that back.
//! - **Layer:** each pet window asks to sit in front of the Dock or behind it (`pet_layer`); the host loop
//!   applies that with the Dock's window as the reference, and the "Over everything" layer re-raises the pet.
//! - **Moves on demand:** `pet_do` (and MCP `lens_pet_do`) sends one of the known moves to the pet windows.

use crate::app::fastwin::FastWin as _;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};

/// The lab window's label (tauri.conf.json, create: false).
pub const LAB_LABEL: &str = "petlab";
/// A move for the pet windows: `{ "move": "dock" }`.
pub const EVT_DO: &str = "pet://do";
/// Lab state for the pet windows: `{ "on": bool, "map": bool }`.
pub const EVT_LAB: &str = "pet://lab";

/// The Dock slid away or came back: `{ "shown": bool }` (docs/plans/pets.md §12.2).
pub const EVT_DOCK: &str = "pet://dock";
/// A sample bubble from the lab: `{ "app": str, "title": str }` (§12.3).
pub const EVT_NOTIFY: &str = "pet://notify";

/// Moves the page knows (src/pets/life/behaviour.ts PET_COMMANDS). Anything else is refused here.
pub const MOVES: &[&str] = &["dock", "tuck", "climb", "walk", "run", "fall", "sleep", "wave", "home", "sit"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Lab {
    /// Index into the display list.
    pub display: usize,
    pub map: bool,
}

static LAB: Mutex<Option<Lab>> = Mutex::new(None);
/// Per pet window: true = behind the Dock.
static BEHIND: Mutex<Option<HashMap<String, bool>>> = Mutex::new(None);

static DOCK_SHOWN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

/// Whether the Dock is out, as the watcher last had it.
pub fn dock_is_shown() -> bool {
    DOCK_SHOWN.load(std::sync::atomic::Ordering::Relaxed)
}

/// The watcher showed or hid the Dock: the pet windows follow it, and so does the Buddy on the desktop.
pub fn dock_shown(app: &AppHandle, shown: bool) {
    DOCK_SHOWN.store(shown, std::sync::atomic::Ordering::Relaxed);
    crate::buddy::desk::look();
    for label in app.webview_windows().into_keys().filter(|l| super::is_pet_label(l)) {
        let _ = app.emit_to(label.as_str(), EVT_DOCK, serde_json::json!({ "shown": shown }));
    }
}

pub fn lab() -> Option<Lab> {
    *LAB.lock().unwrap_or_else(|e| e.into_inner())
}

fn set_lab(next: Option<Lab>) {
    *LAB.lock().unwrap_or_else(|e| e.into_inner()) = next;
}

pub fn behind(label: &str) -> bool {
    BEHIND.lock().ok().and_then(|g| g.as_ref().and_then(|m| m.get(label).copied())).unwrap_or(false)
}

/// The windows to keep while the lab is open: only the main pet window, on the lab's display (clamped).
pub fn lab_plan(lab: Option<Lab>, displays: usize) -> Option<Vec<(String, usize)>> {
    let lab = lab?;
    if displays == 0 {
        return Some(Vec::new());
    }
    Some(vec![(super::MAIN_LABEL.to_string(), lab.display.min(displays - 1))])
}

/// A move name the page knows, trimmed and lower-cased; None for anything else.
pub fn clean_move(raw: &str) -> Option<&'static str> {
    let m = raw.trim().to_ascii_lowercase();
    MOVES.iter().copied().find(|k| *k == m)
}

/// Sends a move to every pet window. Err when the move isn't known or no pet is out.
pub fn send_move(app: &AppHandle, raw: &str) -> Result<&'static str, String> {
    let m = clean_move(raw).ok_or_else(|| format!("Pets know these moves: {}.", MOVES.join(", ")))?;
    let labels: Vec<String> = app.webview_windows().into_keys().filter(|l| super::is_pet_label(l)).collect();
    if labels.is_empty() {
        return Err("No pet is out. Turn on the desktop pet in Settings › Pets first.".into());
    }
    for l in labels {
        let _ = app.emit_to(l.as_str(), EVT_DO, serde_json::json!({ "move": m }));
    }
    Ok(m)
}

fn emit_lab(app: &AppHandle) {
    let l = lab();
    let payload = serde_json::json!({ "on": l.is_some(), "map": l.map(|l| l.map).unwrap_or(false) });
    for label in app.webview_windows().into_keys().filter(|l| super::is_pet_label(l)) {
        let _ = app.emit_to(label.as_str(), EVT_LAB, payload.clone());
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LabDisplay {
    pub index: usize,
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    /// Lens's own display (where the Dock is).
    pub home: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LabState {
    pub on: bool,
    pub display: usize,
    pub map: bool,
    pub displays: Vec<LabDisplay>,
}

fn state_of(app: &AppHandle) -> LabState {
    let (list, main) = super::win::display_list(app);
    let l = lab();
    LabState {
        on: l.is_some(),
        display: l.map(|l| l.display).unwrap_or(main),
        map: l.map(|l| l.map).unwrap_or(false),
        displays: list.iter().enumerate().map(|(i, d)| LabDisplay { index: i, x: d.x, y: d.y, w: d.w, h: d.h, home: i == main }).collect(),
    }
}

/// Centres the lab panel on its display, a little right of centre so the pet has room.
fn place_panel(app: &AppHandle, display: usize) {
    let (list, _) = super::win::display_list(app);
    let (Some(d), Some(win)) = (list.get(display), app.get_webview_window(LAB_LABEL)) else { return };
    let Ok(size) = win.fast_outer_size() else { return };
    let (wx, wy, ww, wh) = d.work;
    let x = wx + (ww as i32 - size.width as i32) * 3 / 4;
    let y = wy + (wh as i32 - size.height as i32) / 3;
    let _ = win.set_position(tauri::PhysicalPosition::new(x.max(wx), y.max(wy)));
}

// ------------------------------------------------------------------------------------ commands

/// Opens the Pet lab on `display` (default: a display other than Lens's, else Lens's own).
#[tauri::command]
pub(crate) fn pet_lab_open(app: AppHandle, state: tauri::State<crate::app::AppState>, display: Option<usize>) -> LabState {
    if !super::available() {
        return state_of(&app);
    }
    let (list, main) = super::win::display_list(&app);
    let pick = display.filter(|i| *i < list.len()).unwrap_or_else(|| if list.len() > 1 { (main + 1) % list.len() } else { main });
    let map = lab().map(|l| l.map).unwrap_or(true);
    set_lab(Some(Lab { display: pick, map }));
    crate::commands::surfaces::open_surface(app.clone(), state, LAB_LABEL.into());
    place_panel(&app, pick);
    super::win::sync(&app);
    emit_lab(&app);
    state_of(&app)
}

/// Changes the lab's display or map. Ignored while the lab is closed.
#[tauri::command]
pub(crate) fn pet_lab_set(app: AppHandle, display: Option<usize>, map: Option<bool>) -> LabState {
    if let Some(mut l) = lab() {
        let (list, _) = super::win::display_list(&app);
        if let Some(d) = display.filter(|i| *i < list.len()) {
            l.display = d;
        }
        if let Some(m) = map {
            l.map = m;
        }
        set_lab(Some(l));
        if display.is_some() {
            place_panel(&app, l.display);
        }
        emit_lab(&app);
    }
    state_of(&app)
}

/// Closes the lab: the pet goes back to its own display(s) and out of screenshots again.
#[tauri::command]
pub(crate) fn pet_lab_close(app: AppHandle) {
    set_lab(None);
    emit_lab(&app);
    if let Some(w) = app.get_webview_window(LAB_LABEL) {
        let _ = crate::app::place::hide_window(&w);
    }
}

#[tauri::command]
pub(crate) fn pet_lab_state(app: AppHandle) -> LabState {
    state_of(&app)
}

/// Lab state for a pet window that just loaded, and whether the Dock is showing.
#[tauri::command]
pub(crate) fn pet_lab_peek() -> serde_json::Value {
    let l = lab();
    serde_json::json!({
        "on": l.is_some(),
        "map": l.map(|l| l.map).unwrap_or(false),
        "dockShown": DOCK_SHOWN.load(std::sync::atomic::Ordering::Relaxed),
    })
}

/// Shows a sample bubble on the pet, so you see what a notification looks like (Pet lab, "Show me").
#[tauri::command]
pub(crate) fn pet_notify_sample(app: AppHandle) {
    let payload = serde_json::json!({ "app": "Lens", "title": "Your timer is done" });
    for label in app.webview_windows().into_keys().filter(|l| super::is_pet_label(l)) {
        let _ = app.emit_to(label.as_str(), EVT_NOTIFY, payload.clone());
    }
}

/// Asks the pet to do one move (dock, tuck, climb, walk, run, fall, sleep, wave, home).
#[tauri::command(async)]
pub(crate) fn pet_do(app: AppHandle, r#move: String) -> Result<String, String> {
    crate::blocking::block_here(|| {
        if !super::available() {
            return Err(super::HIDDEN.to_string());
        }
        send_move(&app, &r#move).map(str::to_string)
    })
}

/// This pet window wants to sit behind the Dock (true) or in front of it (false).
#[tauri::command(async)]
pub(crate) fn pet_layer(webview_window: tauri::WebviewWindow, behind: bool) {
    crate::blocking::block_here(|| {
        let label = webview_window.label().to_string();
        if !super::is_pet_label(&label) {
            return;
        }
        let changed = {
            let mut g = BEHIND.lock().unwrap_or_else(|e| e.into_inner());
            let m = g.get_or_insert_with(HashMap::new);
            m.insert(label.clone(), behind) != Some(behind)
        };
        if changed {
            let app = webview_window.app_handle().clone();
            let layer = super::current(&app).layer;
            super::win::apply_layer(&app, &webview_window, layer, behind);
        }
    })
}

pub fn forget(label: &str) {
    if let Ok(mut g) = BEHIND.lock() {
        if let Some(m) = g.as_mut() {
            m.remove(label);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lab_plan_keeps_one_window_on_the_lab_display() {
        assert_eq!(lab_plan(None, 3), None);
        assert_eq!(lab_plan(Some(Lab { display: 1, map: true }), 3), Some(vec![("pet-main".to_string(), 1)]));
        // A display that went away: the last one.
        assert_eq!(lab_plan(Some(Lab { display: 5, map: false }), 2), Some(vec![("pet-main".to_string(), 1)]));
        assert_eq!(lab_plan(Some(Lab::default()), 0), Some(vec![]));
    }

    #[test]
    fn only_known_moves_pass() {
        assert_eq!(clean_move(" Dock "), Some("dock"));
        assert_eq!(clean_move("tuck"), Some("tuck"));
        assert_eq!(clean_move("delete"), None);
        assert_eq!(clean_move(""), None);
        assert_eq!(MOVES.len(), 10);
    }
}
