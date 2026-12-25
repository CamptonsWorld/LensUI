//! Lens Pets, the desktop side (docs/plans/pets.md, wave 2).
//!
//! One transparent, click-through, always-on-top window per display the pet may visit (`pet-main`
//! on Lens's display; `pet-<n>` on the others, only at Showtime with "every display" chosen). The
//! window never takes the focus, is left out of Alt+Tab, the taskbar and every screenshot or screen
//! share (`WDA_EXCLUDEFROMCAPTURE`), and takes the pointer only over the pet's own pixels: the page
//! reports the pet's rectangle with `pet_set_hit_rect` and the host loop toggles click-through from
//! the real cursor (a page can't, see app/topbar_hit.rs).
//!
//! The windows exist only while `pet.enabled` and the level is above Off, are built after the Dock
//! and Top Bar are ready, and close when the pet is put away. Lens hides them in full screen, games
//! (anti-cheat), presentations and on the locked screen (`should_show`); the page calms the pet
//! down further from `pet://env` (src/pets/life/visibility.ts).
//!
//! Events (payloads are camelCase):
//! - `pet://env` ([`PetEnv`]), every ~2 s and on change, to every window (Settings shows "why is my
//!   pet asleep?").
//! - `pet://world` ([`PetWorldFacts`]), to each pet window: the Dock pill, Top Bar and app window
//!   rects on its display, in the window's logical px; every ~500 ms at Lively and up, else every 5 s.
//! - `pet://settings` ([`crate::config::PetConfig`]) when the pet settings change.
//! - `pet://preview` (a PetSpec JSON object) when an MCP client made a preview pet.
//!
//! The pet shelf is `%APPDATA%\LensUI\pets\<id>.json` (raw PetSpec JSON; the frontend validates the
//! contents, src/pets/art/validate.ts). Rust enforces the id and size rules and never follows a
//! path it was given. Nothing is ever deleted from the shelf: removing moves a pet to `removed\`.

pub mod agents;
pub mod chat;
pub mod lab;
pub mod env;
pub mod win;

#[cfg(test)]
mod tests;

use crate::config::{PetConfig, PetDisplays, PetLevel};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

pub const EVT_ENV: &str = "pet://env";
pub const EVT_WORLD: &str = "pet://world";
pub const EVT_SETTINGS: &str = "pet://settings";
pub const EVT_PREVIEW: &str = "pet://preview";
/// The pointer near the pet (logical px of that window), so it can look at it and step aside.
pub const EVT_POINTER: &str = "pet://pointer";
/// A press anywhere off the pet (closes the pet menu: the click-through window never hears it).
pub const EVT_PRESS_OUTSIDE: &str = "pet://press-outside";

/// How close (logical px around the pet's rect) the pointer must be before the page hears about it.
pub const NEAR_REACH: f64 = 160.0;

/// Window label prefix; the window on Lens's own display is `pet-main`.
pub const LABEL_PREFIX: &str = "pet-";
pub const MAIN_LABEL: &str = "pet-main";

/// Largest pet file (a spec plus an optional painted sheet as a data: PNG).
pub const MAX_PET_BYTES: usize = 2_621_440;
/// Longest pet id.
pub const MAX_ID_LEN: usize = 64;
/// At most this many pets are read from the shelf.
pub const MAX_PETS: usize = 500;

/// The PetSpec format and how to make a full pet set, for AI makers (`lens://pet/spec`). Single source: docs/pet.md.
pub const SPEC_RESOURCE: &str = include_str!("../../../docs/pet.md");

// ------------------------------------------------------------------------------------ environment

/// What the pet should calm down for. Mirrors `PetEnv` in src/pets/types.ts. Signals Lens can't
/// read are false.
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PetEnv {
    pub fullscreen: bool,
    pub game: bool,
    pub locked: bool,
    pub presenting: bool,
    pub dnd: bool,
    pub meeting: bool,
    pub focus: bool,
    pub on_battery: bool,
    pub battery_saver: bool,
    pub reduced_motion: bool,
    pub idle_ms: u64,
}

impl PetEnv {
    /// Same facts apart from the idle clock (which changes every pass).
    pub fn same_facts(&self, o: &PetEnv) -> bool {
        PetEnv { idle_ms: 0, ..self.clone() } == PetEnv { idle_ms: 0, ..o.clone() }
    }
}

/// Whether this build of Lens offers Pets at all. Pets are built but hidden until they are
/// complete and tested on a real PC (docs/plans/pets.md, "Release gate"): no pet window, Pet maker,
/// Pet lab or pet chat opens, the pet MCP tools and `lens://pet/spec` are left out, and the pet
/// settings stay out of Lens Control. A pet someone already adopted is kept on disk, untouched.
/// Build with `LENS_PETS=1` (the same variable Vite reads for `__LENS_PETS__`, src/features.ts) to
/// turn them on. To ship Pets, make this and src/features.ts default to on.
pub fn available() -> bool {
    matches!(option_env!("LENS_PETS"), Some("1"))
}

/// What a caller hears when it asks for Pets in a build that hides them.
pub const HIDDEN: &str = "Desktop pets aren't in this version of Lens yet.";

/// The settings ask for a pet on the desktop.
pub fn wanted(cfg: &PetConfig) -> bool {
    cfg.enabled && cfg.level != PetLevel::Off
}

/// Whether the pet windows may be on screen right now: never over a full screen app, a game, a
/// presentation or the locked screen (docs/plans/pets.md §3, "Hidden"). Everything gentler (DND,
/// meetings, battery, reduced motion, away) is the page's calm-down, not a hide.
pub fn should_show(cfg: &PetConfig, env: &PetEnv) -> bool {
    wanted(cfg) && !env.fullscreen && !env.game && !env.locked && !env.presenting
}

/// The windows the settings want: (label, index into the display list). `main` is Lens's display.
/// Other displays only at Showtime with "every display" chosen.
pub fn planned_windows(cfg: &PetConfig, displays: usize, main: usize) -> Vec<(String, usize)> {
    if !wanted(cfg) || displays == 0 {
        return Vec::new();
    }
    let main = main.min(displays - 1);
    let mut out = vec![(MAIN_LABEL.to_string(), main)];
    if cfg.displays == PetDisplays::All && cfg.level == PetLevel::Showtime {
        out.extend((0..displays).filter(|i| *i != main).map(|i| (format!("{LABEL_PREFIX}{}", i + 1), i)));
    }
    out
}

pub fn is_pet_label(label: &str) -> bool {
    label.starts_with(LABEL_PREFIX)
}

/// How often the world is sent: lively pets walk on what moves.
pub fn world_every_ms(level: PetLevel) -> u64 {
    if level >= PetLevel::Lively {
        500
    } else {
        5_000
    }
}

// ------------------------------------------------------------------------------------------ world

/// A rectangle in the pet window's logical px.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize, Deserialize)]
pub struct PetRect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// What the pet can stand on and climb, for one pet window (one display), in that window's logical
/// px. The page turns it into floors and walls (`PetWorld` in src/pets/types.ts).
#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PetWorldFacts {
    pub label: String,
    /// The window (the whole display), logical px.
    pub width: f64,
    pub height: f64,
    pub scale: f64,
    /// The display's work area.
    pub work: PetRect,
    /// The Dock's pill, when the Dock is on this display and showing.
    pub dock: Option<PetRect>,
    /// The Top Bar, when it is on this display and showing.
    pub top_bar: Option<PetRect>,
    /// Visible app windows on this display, front to back (at most 32).
    pub windows: Vec<PetRect>,
}

/// A display in physical px: origin, size, work area (x, y, w, h) and scale.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Display {
    pub x: i32,
    pub y: i32,
    pub w: u32,
    pub h: u32,
    pub work: (i32, i32, u32, u32),
    pub scale: f64,
}

/// (left, top, right, bottom) in physical screen px.
pub type ScreenRect = (i32, i32, i32, i32);

fn safe_scale(s: f64) -> f64 {
    if s.is_finite() && s > 0.1 {
        s
    } else {
        1.0
    }
}

fn to_local(d: &Display, r: ScreenRect) -> PetRect {
    let s = safe_scale(d.scale);
    PetRect { x: (r.0 - d.x) as f64 / s, y: (r.1 - d.y) as f64 / s, w: (r.2 - r.0).max(0) as f64 / s, h: (r.3 - r.1).max(0) as f64 / s }
}

fn on_display(d: &Display, r: ScreenRect) -> bool {
    let (l, t, rr, b) = (d.x, d.y, d.x + d.w as i32, d.y + d.h as i32);
    r.2 > r.0 && r.3 > r.1 && r.0 < rr && r.2 > l && r.1 < b && r.3 > t
}

/// Builds one window's world from screen rects. Pure.
pub fn world_facts(label: &str, d: &Display, dock: Option<ScreenRect>, top_bar: Option<ScreenRect>, windows: &[ScreenRect]) -> PetWorldFacts {
    let s = safe_scale(d.scale);
    let (wx, wy, ww, wh) = d.work;
    PetWorldFacts {
        label: label.to_string(),
        width: d.w as f64 / s,
        height: d.h as f64 / s,
        scale: s,
        work: to_local(d, (wx, wy, wx + ww as i32, wy + wh as i32)),
        dock: dock.filter(|r| on_display(d, *r)).map(|r| to_local(d, r)),
        top_bar: top_bar.filter(|r| on_display(d, *r)).map(|r| to_local(d, r)),
        windows: windows.iter().filter(|r| on_display(d, **r)).take(32).map(|r| to_local(d, *r)).collect(),
    }
}

/// The Dock pill on screen: the Dock window's position plus the pill's CSS rect times its scale.
pub fn pill_on_screen(win_pos: (i32, i32), pill_css: (i32, i32, i32, i32), scale: f64) -> Option<ScreenRect> {
    let (x, y, w, h) = pill_css;
    if w <= 0 || h <= 0 {
        return None;
    }
    let s = safe_scale(scale);
    let l = win_pos.0 + (x as f64 * s).round() as i32;
    let t = win_pos.1 + (y as f64 * s).round() as i32;
    Some((l, t, l + (w as f64 * s).round() as i32, t + (h as f64 * s).round() as i32))
}

// -------------------------------------------------------------------------------------- hit test

/// Margin around the pet that still counts as on it (logical px).
const HIT_SLOP: f64 = 2.0;

#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct Hit {
    rect: Option<PetRect>,
    held: bool,
    /// When the page last reported. A page that stopped reporting (hung, reloading) must never
    /// leave a patch of the screen catching clicks: after HIT_STALE the pet counts as gone.
    at: Option<std::time::Instant>,
}

/// The page re-reports its rect at least once a second; three missed beats and the window lets go.
pub const HIT_STALE: std::time::Duration = std::time::Duration::from_secs(3);

/// The rect still counts only while the page keeps reporting.
pub fn fresh_rect(rect: Option<PetRect>, at: Option<std::time::Instant>, now: std::time::Instant) -> Option<PetRect> {
    match at {
        Some(t) if now.saturating_duration_since(t) <= HIT_STALE => rect,
        _ => None,
    }
}

static HITS: Mutex<Option<HashMap<String, Hit>>> = Mutex::new(None);

fn set_hit(label: &str, rect: Option<PetRect>, held: Option<bool>) {
    let mut g = HITS.lock().unwrap_or_else(|e| e.into_inner());
    let m = g.get_or_insert_with(HashMap::new);
    let e = m.entry(label.to_string()).or_default();
    e.rect = rect;
    e.at = Some(std::time::Instant::now());
    if let Some(h) = held {
        e.held = h;
    }
}

fn hit_of(label: &str) -> Hit {
    let mut h: Hit = HITS.lock().unwrap_or_else(|e| e.into_inner()).as_ref().and_then(|m| m.get(label).copied()).unwrap_or_default();
    h.rect = fresh_rect(h.rect, h.at, std::time::Instant::now());
    if h.rect.is_none() {
        h.held = false;
    }
    h
}

fn clear_hits() {
    *HITS.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

/// A rect the page reported, or None for "no pet here" (zero, negative, absurd or not finite).
pub fn clean_rect(x: f64, y: f64, w: f64, h: f64) -> Option<PetRect> {
    let ok = [x, y, w, h].iter().all(|v| v.is_finite() && v.abs() < 100_000.0);
    // A pet is small: never let a page make a whole display catch clicks (DESIGN.md §9.1).
    (ok && w > 0.0 && h > 0.0 && w <= 512.0 && h <= 512.0).then_some(PetRect { x, y, w, h })
}

/// True when the cursor (physical screen px) is over the pet in a window at `origin` with `scale`.
pub fn over_pet(rect: Option<PetRect>, origin: (i32, i32), scale: f64, cursor: (i32, i32)) -> bool {
    let Some(r) = rect else { return false };
    let s = safe_scale(scale);
    let lx = (cursor.0 - origin.0) as f64 / s;
    let ly = (cursor.1 - origin.1) as f64 / s;
    lx >= r.x - HIT_SLOP && lx <= r.x + r.w + HIT_SLOP && ly >= r.y - HIT_SLOP && ly <= r.y + r.h + HIT_SLOP
}

/// The pointer in the window's logical px, but only while it is within NEAR_REACH of the pet.
/// Nothing at all is reported elsewhere on screen: the page never learns where the pointer is
/// unless it is next to the pet.
pub fn near_pointer(rect: Option<PetRect>, origin: (i32, i32), scale: f64, cursor: (i32, i32)) -> Option<(f64, f64)> {
    let r = rect?;
    let s = safe_scale(scale);
    let lx = (cursor.0 - origin.0) as f64 / s;
    let ly = (cursor.1 - origin.1) as f64 / s;
    let near = lx >= r.x - NEAR_REACH && lx <= r.x + r.w + NEAR_REACH && ly >= r.y - NEAR_REACH && ly <= r.y + r.h + NEAR_REACH;
    near.then_some((lx, ly))
}

/// A new press (button went down this tick) that is not on the pet.
pub fn press_outside(rect: Option<PetRect>, over: bool, down: bool, was_down: bool) -> bool {
    rect.is_some() && down && !was_down && !over
}

/// Whether the window takes the pointer: over the pet, or while the pet is being dragged (and the
/// button really is still down, so a lost "let go" can never leave a display catching clicks).
pub fn takes_pointer(over: bool, held: bool, button_down: bool) -> bool {
    over || (held && button_down)
}

// ------------------------------------------------------------------------------------ pet shelf

/// `[a-z0-9-]`, at most 64 characters; spaces and `_` become `-`, anything else is dropped.
/// None when nothing is left.
pub fn sanitize_id(raw: &str) -> Option<String> {
    let mut out = String::new();
    for c in raw.trim().chars() {
        let c = c.to_ascii_lowercase();
        let c = if c == ' ' || c == '_' { '-' } else { c };
        if c.is_ascii_lowercase() || c.is_ascii_digit() || (c == '-' && !out.is_empty() && !out.ends_with('-')) {
            out.push(c);
        }
        if out.len() >= MAX_ID_LEN {
            break;
        }
    }
    let out = out.trim_end_matches('-').to_string();
    (!out.is_empty()).then_some(out)
}

pub fn size_ok(bytes: usize) -> bool {
    bytes > 0 && bytes <= MAX_PET_BYTES
}

pub fn pets_dir() -> PathBuf {
    crate::config::config_dir().join("pets")
}

fn now_ms() -> u128 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// A plain file (not a link, not a folder) no bigger than a pet may be.
fn readable_pet_file(p: &Path) -> bool {
    match std::fs::symlink_metadata(p) {
        Ok(m) => m.file_type().is_file() && size_ok(m.len() as usize),
        Err(_) => false,
    }
}

/// Every pet in `dir` (not its sub-folders), as raw JSON, sorted by file name.
pub fn list_in(dir: &Path) -> Vec<Value> {
    let Ok(rd) = std::fs::read_dir(dir) else { return Vec::new() };
    let mut files: Vec<PathBuf> = rd
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().and_then(|x| x.to_str()) == Some("json"))
        .filter(|p| p.file_stem().and_then(|s| s.to_str()).and_then(sanitize_id).as_deref() == p.file_stem().and_then(|s| s.to_str()))
        .filter(|p| readable_pet_file(p))
        .collect();
    files.sort();
    files
        .into_iter()
        .take(MAX_PETS)
        .filter_map(|p| std::fs::read(&p).ok())
        .filter_map(|b| serde_json::from_slice::<Value>(&b).ok())
        .filter(|v| v.is_object())
        .collect()
}

/// Moves `path` into `dir\removed\` under a name that never overwrites an earlier one.
fn move_to_removed(dir: &Path, id: &str, path: &Path) -> Result<(), String> {
    let removed = dir.join("removed");
    std::fs::create_dir_all(&removed).map_err(|e| e.to_string())?;
    let stamp = now_ms();
    let to = (0..1000u32)
        .map(|n| removed.join(if n == 0 { format!("{id}-{stamp}.json") } else { format!("{id}-{stamp}-{n}.json") }))
        .find(|p| std::fs::symlink_metadata(p).is_err())
        .ok_or("Lens couldn't put that pet away.")?;
    std::fs::rename(path, &to).map_err(|e| e.to_string())
}

/// Checks a pet's id and size and gives back (id, bytes to write). The id inside the JSON is set
/// to the cleaned id so the file name and the pet always agree.
pub fn prepare(json: &Value) -> Result<(String, Vec<u8>), String> {
    let Value::Object(m) = json else { return Err("A pet must be a JSON object.".into()) };
    let raw = m.get("id").and_then(Value::as_str).ok_or("A pet needs an id.")?;
    let id = sanitize_id(raw).ok_or("A pet's id must use letters, numbers and dashes.")?;
    let mut m = m.clone();
    m.insert("id".into(), Value::String(id.clone()));
    let bytes = serde_json::to_vec_pretty(&Value::Object(m)).map_err(|e| e.to_string())?;
    if !size_ok(bytes.len()) {
        return Err(format!("A pet file can be at most {} MB.", MAX_PET_BYTES as f64 / 1_048_576.0));
    }
    Ok((id, bytes))
}

/// Writes a pet to `dir\<id>.json`. A different pet already under that id moves to `removed\`
/// first: a pet is never lost.
pub fn save_in(dir: &Path, json: &Value) -> Result<String, String> {
    let (id, bytes) = prepare(json)?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let path = dir.join(format!("{id}.json"));
    if let Ok(m) = std::fs::symlink_metadata(&path) {
        if !m.file_type().is_file() {
            return Err("Lens can't write that pet (something else has its name).".into());
        }
        if std::fs::read(&path).map(|old| old != bytes).unwrap_or(true) {
            move_to_removed(dir, &id, &path)?;
        }
    }
    crate::win_backup::write_atomic(&path, &bytes)?;
    Ok(id)
}

/// Moves `dir\<id>.json` to `dir\removed\`. Never deletes.
pub fn remove_in(dir: &Path, id: &str) -> Result<(), String> {
    let id = sanitize_id(id).ok_or("That isn't a pet id.")?;
    let path = dir.join(format!("{id}.json"));
    match std::fs::symlink_metadata(&path) {
        Ok(m) if m.file_type().is_file() => move_to_removed(dir, &id, &path),
        Ok(_) => Err("Lens can't move that pet.".into()),
        Err(_) => Err("There's no pet with that id.".into()),
    }
}

// ------------------------------------------------------------------------- AI-made pets (MCP)

const BODIES: &[&str] = &["blob", "cat", "fox", "bunny", "bird", "dragon", "robot", "ghost", "slime", "axolotl", "moth", "frog", "owl", "pup"];

fn is_hex_color(s: &str) -> bool {
    s.len() == 7 && s.starts_with('#') && s[1..].chars().all(|c| c.is_ascii_hexdigit())
}

/// Any string in the value that looks like a web address or a file path (a painted sheet may only
/// be a `data:image/png;base64,` picture).
fn has_link(v: &Value, key: &str) -> bool {
    match v {
        Value::String(s) => {
            if key == "png" {
                return !s.starts_with("data:image/png;base64,");
            }
            let l = s.to_ascii_lowercase();
            l.contains("://") || l.starts_with("www.") || l.starts_with("data:") || l.contains(":\\") || l.starts_with("\\\\")
        }
        Value::Array(a) => a.iter().any(|x| has_link(x, key)),
        Value::Object(m) => m.iter().any(|(k, x)| has_link(x, k)),
        _ => false,
    }
}

/// The checks Rust makes on a pet an AI app sends (the page validates every field again before it
/// shows the preview, src/pets/art/validate.ts): an object in format 1 with a known body, a name,
/// a body and accent colour as #rrggbb, no links, within the size limit. Gives back the pet with a
/// clean id (made from the name when missing).
pub fn check_ai_spec(spec: &Value) -> Result<Value, String> {
    let Value::Object(m) = spec else { return Err("spec must be a PetSpec object (read lens://pet/spec).".into()) };
    let mut m = m.clone();
    if m.get("v").and_then(Value::as_i64) != Some(1) {
        return Err("spec.v must be 1.".into());
    }
    let name = m.get("name").and_then(Value::as_str).map(|n| crate::win_mcp::clean_text(n, 40)).filter(|n| !n.trim().is_empty()).ok_or("spec.name is required (up to 40 characters).")?;
    m.insert("name".into(), Value::String(name.trim().to_string()));
    let body = m.get("body").and_then(Value::as_str).unwrap_or("");
    if !BODIES.contains(&body) {
        return Err(format!("spec.body must be one of: {}.", BODIES.join(", ")));
    }
    if !matches!(m.get("size").and_then(Value::as_i64), Some(32) | Some(48)) {
        return Err("spec.size must be 32 or 48.".into());
    }
    let colors = m.get("colors").and_then(Value::as_object).ok_or("spec.colors is required, e.g. {\"body\": \"#e8a15b\", \"accent\": \"#5b3a29\"}.")?;
    for k in ["body", "accent"] {
        if !colors.get(k).and_then(Value::as_str).map(is_hex_color).unwrap_or(false) {
            return Err(format!("spec.colors.{k} must be a colour as #rrggbb."));
        }
    }
    if colors.values().any(|c| !c.as_str().map(is_hex_color).unwrap_or(false)) {
        return Err("Every colour in spec.colors must be #rrggbb.".into());
    }
    if has_link(&Value::Object(m.clone()), "") {
        return Err("A pet can't contain web addresses or file paths.".into());
    }
    let id = m.get("id").and_then(Value::as_str).and_then(sanitize_id).or_else(|| sanitize_id(&name)).unwrap_or_else(|| "pet".into());
    m.insert("id".into(), Value::String(id));
    let out = Value::Object(m);
    let (_, bytes) = prepare(&out)?;
    if !size_ok(bytes.len()) {
        return Err("That pet is too big.".into());
    }
    Ok(out)
}

/// Saves an AI-made pet as a preview (`pets\previews\<id>.json`); it joins the shelf only when the
/// person keeps it in Lens.
pub fn save_preview_in(dir: &Path, spec: &Value) -> Result<(String, Value), String> {
    let spec = check_ai_spec(spec)?;
    let (id, bytes) = prepare(&spec)?;
    let previews = dir.join("previews");
    std::fs::create_dir_all(&previews).map_err(|e| e.to_string())?;
    let path = previews.join(format!("{id}.json"));
    if std::fs::symlink_metadata(&path).map(|m| !m.file_type().is_file()).unwrap_or(false) {
        return Err("Lens can't write that preview.".into());
    }
    crate::win_backup::write_atomic(&path, &bytes)?;
    Ok((id, spec))
}

/// A short line per pet for an AI app (never the painted sheet).
pub fn summary(v: &Value) -> Value {
    let s = |k: &str, n: usize| v.get(k).and_then(Value::as_str).map(|x| crate::win_mcp::clean_text(x, n));
    serde_json::json!({ "id": s("id", 64), "name": s("name", 40), "body": s("body", 20), "size": v.get("size").and_then(Value::as_i64) })
}

// -------------------------------------------------------------------------------------- config

fn current(app: &tauri::AppHandle) -> PetConfig {
    use tauri::Manager;
    app.try_state::<crate::AppState>()
        .map(|_| crate::config::snapshot().pet.clone())
        .unwrap_or_default()
        .sanitized()
}

/// Called after settings are saved (Settings, Lens Control, an import).
pub fn on_config_saved(app: &tauri::AppHandle, prev: &PetConfig, next: &PetConfig) {
    if prev == next {
        return;
    }
    use tauri::Emitter;
    let _ = app.emit(EVT_SETTINGS, next.clone().sanitized());
    win::sync(app);
}

/// Called once from setup: builds the pet window (after the Dock and Top Bar are ready) when a pet
/// was left on.
pub fn start(app: &tauri::AppHandle) {
    win::sync(app);
}

// ------------------------------------------------------------------------------------ commands

/// The pet's rectangle in this pet window (logical px); `w` or `h` 0 = no pet here. `held` is true
/// while the person drags the pet, so the drag keeps the pointer.
#[tauri::command]
pub(crate) fn pet_set_hit_rect(webview_window: tauri::WebviewWindow, x: f64, y: f64, w: f64, h: f64, held: Option<bool>) {
    let label = webview_window.label();
    if is_pet_label(label) {
        set_hit(label, clean_rect(x, y, w, h), held);
    }
}

/// The calm-down facts right now (the same as the last `pet://env`).
#[tauri::command(async)]
pub(crate) fn pet_env() -> PetEnv {
    crate::blocking::block_here(|| {
        win::last_env()
    })
}

/// The last world sent to this pet window (the same as the last `pet://world`).
#[tauri::command]
pub(crate) fn pet_world(webview_window: tauri::WebviewWindow) -> Option<PetWorldFacts> {
    win::last_world(webview_window.label())
}

/// Every pet on the shelf, as raw PetSpec JSON.
#[tauri::command(async)]
pub(crate) fn pet_list() -> Vec<Value> {
    crate::blocking::block_here(|| {
        list_in(&pets_dir())
    })
}

/// Saves a pet (validated by the page first) and gives back its id.
#[tauri::command(async)]
pub(crate) fn pet_save(json: Value) -> Result<String, String> {
    crate::blocking::block_here(|| {
        save_in(&pets_dir(), &json)
    })
}

/// Puts a pet away: its file moves to `pets\removed\`.
#[tauri::command(async)]
pub(crate) fn pet_remove(id: String) -> Result<(), String> {
    crate::blocking::block_here(|| {
        remove_in(&pets_dir(), &id)
    })
}

/// Pets AI apps made that are waiting to be kept or discarded.
#[tauri::command(async)]
pub(crate) fn pet_previews() -> Vec<Value> {
    crate::blocking::block_here(|| {
        list_in(&pets_dir().join("previews"))
    })
}

/// Discards an AI-made preview (Keep is `pet_save` and then this).
#[tauri::command(async)]
pub(crate) fn pet_preview_discard(id: String) -> Result<(), String> {
    crate::blocking::block_here(|| {
        let id = sanitize_id(&id).ok_or("That isn't a pet id.")?;
        let path = pets_dir().join("previews").join(format!("{id}.json"));
        match std::fs::symlink_metadata(&path) {
            Ok(m) if m.file_type().is_file() => std::fs::remove_file(&path).map_err(|e| e.to_string()),
            _ => Ok(()),
        }
    })
}
