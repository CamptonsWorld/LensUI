//! Lens Snip state: the frozen frame of the capture in progress, recent snips kept in memory for
//! the studio, settings, recent share targets and the sealed history on disk.

use std::collections::VecDeque;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

use super::config::{sanitize, SnipSettings};
use super::geom::{Monitor, Rect};
use super::history::{file_name_for, Library, Retention, SnipEntry};
use super::recent::RecentTarget;
use super::stitch::Img;
use crate::clip::seal::{self, platform_sealer, Sealer};
use crate::clip::store;
use crate::keep::file::{self, Copies, Rule};

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

pub fn snip_dir() -> PathBuf {
    store::data_dir("snip")
}
fn settings_path() -> PathBuf {
    snip_dir().join("settings.json")
}
fn recent_path() -> PathBuf {
    snip_dir().join("recent.json")
}
pub fn history_dir() -> PathBuf {
    snip_dir().join("history")
}
fn index_path() -> PathBuf {
    history_dir().join("index.sealed")
}
pub fn printscreen_backup_path() -> PathBuf {
    snip_dir().join("printscreen-backup.json")
}
/// Plain PNGs handed to other Lens features (Shelf items, Command attachments, share sheet).
pub fn handoff_dir() -> PathBuf {
    snip_dir().join("handoff")
}

fn sealer() -> &'static dyn Sealer {
    static S: OnceLock<Box<dyn Sealer + Send + Sync>> = OnceLock::new();
    S.get_or_init(platform_sealer).as_ref()
}

// ------------------------------------------------------------------------------------ settings

pub fn load_settings() -> SnipSettings {
    if !settings_path().is_file() {
        return SnipSettings::default();
    }
    let mut s: SnipSettings = crate::keep::load(&settings_path());
    // One-time move off the old default shortcut (Ctrl+Shift+S, Save As in most apps); written
    // back so it happens once. If the write fails the move is simply made again next time.
    if super::config::migrate(&mut s) {
        let _ = save_settings(&s);
    }
    sanitize(s)
}

pub fn save_settings(s: &SnipSettings) -> Result<SnipSettings, String> {
    let s = sanitize(s.clone());
    crate::keep::save(&settings_path(), &s)?;
    Ok(s)
}

// ------------------------------------------------------------------------------------ session

/// A capture in progress: the whole virtual desktop frozen at hotkey time.
pub struct Session {
    pub id: String,
    pub frame: Img,
    /// Top-left of the virtual desktop (physical px).
    pub origin: (i32, i32),
    /// The display the overlay covers (physical px); the page only gets this part of `frame`.
    pub view: Rect,
    pub monitors: Vec<Monitor>,
    pub windows: Vec<WindowInfo>,
    /// The app that was in front before the overlay opened.
    pub source_app: String,
    pub source_title: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowInfo {
    /// HWND as a number (only meaningful on this PC, this session).
    pub hwnd: i64,
    pub rect: Rect,
    pub title: String,
    pub app: String,
    pub exe: String,
}

/// A finished snip the studio is working on.
///
/// The picture is shared, never copied: a snip of three 4K screens is 100 MB, and the studio, a pin
/// and the clipboard all hold the same one.
#[derive(Clone)]
pub struct Snip {
    pub id: String,
    pub img: Arc<Img>,
    /// Where it came from on screen (for pinning in place).
    pub screen_rect: Rect,
    pub source_app: String,
    pub source_title: String,
    pub created_ms: u64,
}

struct State {
    session: Option<Session>,
    snips: VecDeque<Snip>,
    last_region: Option<Rect>,
    pins: Vec<(String, Snip)>,
    counter: u32,
    /// The snip the studio shows, with the marks drawn on it: never let go of.
    open: Option<String>,
}

fn state() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(State { session: None, snips: VecDeque::new(), last_region: None, pins: Vec::new(), counter: 0, open: None }))
}

fn lock() -> std::sync::MutexGuard<'static, State> {
    state().lock().unwrap_or_else(|e| e.into_inner())
}

pub fn new_id(prefix: &str) -> String {
    let mut s = lock();
    s.counter = s.counter.wrapping_add(1);
    format!("{prefix}-{:x}-{}", now_ms(), s.counter)
}

pub fn set_session(sess: Session) {
    lock().session = Some(sess);
}

pub fn with_session<R>(f: impl FnOnce(&Session) -> R) -> Option<R> {
    lock().session.as_ref().map(f)
}

pub fn end_session() {
    lock().session = None;
}

pub fn last_region() -> Option<Rect> {
    lock().last_region
}

pub fn set_last_region(r: Rect) {
    lock().last_region = Some(r);
}

/// The most snips kept in memory for the studio, and the most memory they may take together (the
/// newest is always kept, whatever its size). Older ones are in the history on disk.
const SNIPS_KEPT: usize = 8;
const SNIPS_BYTES: usize = 128 * 1024 * 1024;

/// Pure: how many of the snips (their sizes, newest first) stay in memory.
fn snips_to_keep(sizes: impl IntoIterator<Item = usize>, bytes: usize) -> usize {
    let mut total = 0usize;
    sizes
        .into_iter()
        .take(SNIPS_KEPT)
        .enumerate()
        .take_while(|(i, size)| {
            total = total.saturating_add(*size);
            *i == 0 || total <= bytes
        })
        .count()
}

/// Keeps a snip in memory for the studio, and lets the oldest go when there are too many.
pub fn put_snip(s: Snip) {
    let mut st = lock();
    st.snips.retain(|x| x.id != s.id);
    st.snips.push_front(s);
    let keep = snips_to_keep(st.snips.iter().map(|x| x.img.px.len()), SNIPS_BYTES);
    keep_newest(&mut st, keep);
}

/// Keeps the newest `n` snips and the one open in the studio.
fn keep_newest(st: &mut State, n: usize) {
    let open = st.open.take();
    let mut at = 0;
    st.snips.retain(|x| {
        at += 1;
        at <= n || Some(&x.id) == open.as_ref()
    });
    st.open = open;
}

/// The studio closed, or the PC is short of memory: only the newest snip stays, and the one open
/// in the studio.
pub fn trim_snips() {
    keep_newest(&mut lock(), 1);
}

/// The studio opened with this snip, or closed (None).
pub fn set_open(id: Option<&str>) {
    lock().open = id.map(str::to_string);
}

pub fn get_snip(id: &str) -> Option<Snip> {
    lock().snips.iter().find(|s| s.id == id).cloned()
}

pub fn put_pin(label: &str, s: Snip) {
    let mut st = lock();
    st.pins.retain(|(l, _)| l != label);
    st.pins.push((label.to_string(), s));
}

pub fn get_pin(label: &str) -> Option<Snip> {
    lock().pins.iter().find(|(l, _)| l == label).map(|(_, s)| s.clone())
}

pub fn drop_pin(label: &str) {
    lock().pins.retain(|(l, _)| l != label);
}

pub fn pin_count() -> usize {
    lock().pins.len()
}

// ------------------------------------------------------------------------------------ recent

/// How the recent apps list is kept (keep::file). No second copy: "Clear" removes all there is.
const RECENT_FILE: Rule = Rule { copies: Copies::None, what: None };

pub fn load_recent() -> Vec<RecentTarget> {
    file::load_json(&recent_path(), RECENT_FILE)
}

pub fn save_recent(list: &[RecentTarget]) -> Result<(), String> {
    file::save(&recent_path(), RECENT_FILE, &serde_json::to_vec(list).map_err(|e| e.to_string())?)
}

pub fn clear_recent() -> Result<(), String> {
    store::remove_owned(&recent_path())
}

// ------------------------------------------------------------------------------------ history

fn library_lock() -> &'static Mutex<Option<Library>> {
    static L: OnceLock<Mutex<Option<Library>>> = OnceLock::new();
    L.get_or_init(|| Mutex::new(None))
}

/// Runs `f` on the loaded library; saves when `f` says it changed something.
pub fn with_library<R>(f: impl FnOnce(&mut Library) -> (R, bool)) -> R {
    let mut guard = library_lock().lock().unwrap_or_else(|e| e.into_inner());
    if guard.is_none() {
        *guard = Some(store::load_kept::<Library>(sealer(), &index_path(), "your snip history").unwrap_or_default());
    }
    let lib = guard.as_mut().expect("library loaded above");
    let (r, changed) = f(lib);
    if changed {
        if let Err(e) = store::save_kept(sealer(), &index_path(), lib) {
            eprintln!("[Lens Snip] could not save history: {e}");
        }
    }
    r
}

pub fn history_count() -> usize {
    with_library(|lib| (lib.entries.len(), false))
}

/// Seals `bytes` into the history folder and records the entry; applies retention.
pub fn history_add(mut entry: SnipEntry, bytes: &[u8], ext: &str, settings: &SnipSettings) -> Result<SnipEntry, String> {
    fs::create_dir_all(history_dir()).map_err(|e| e.to_string())?;
    entry.file = file_name_for(&entry.id, ext);
    entry.bytes = bytes.len() as u64;
    let sealed = seal::seal(sealer(), bytes)?;
    fs::write(history_dir().join(&entry.file), sealed).map_err(|e| e.to_string())?;
    let retention = Retention {
        max_days: settings.history_days,
        max_count: settings.history_max,
        max_bytes: settings.history_max_mb as u64 * 1024 * 1024,
    };
    let e2 = entry.clone();
    let removed = with_library(move |lib| {
        lib.add(e2);
        (lib.prune(now_ms(), retention), true)
    });
    for r in removed {
        let _ = store::remove_owned(&history_dir().join(&r.file));
    }
    Ok(entry)
}

/// Opens a history item's sealed bytes.
pub fn history_bytes(id: &str) -> Result<Vec<u8>, String> {
    let file = with_library(|lib| (lib.get(id).map(|e| e.file.clone()), false)).ok_or("No such snip.")?;
    let data = fs::read(history_dir().join(file)).map_err(|e| e.to_string())?;
    seal::open(sealer(), &data)
}

pub fn history_delete(id: &str) -> Result<(), String> {
    let removed = with_library(|lib| {
        let r = lib.remove(id);
        let changed = r.is_some();
        (r, changed)
    });
    match removed {
        Some(e) => store::remove_owned(&history_dir().join(e.file)),
        None => Err("No such snip.".into()),
    }
}

pub fn history_clear() -> Result<usize, String> {
    let all = with_library(|lib| (std::mem::take(&mut lib.entries), true));
    let n = all.len();
    for e in all {
        let _ = store::remove_owned(&history_dir().join(e.file));
    }
    Ok(n)
}

/// Writes a plain PNG for hand-off to another Lens feature; returns its path.
pub fn write_handoff(id: &str, png: &[u8]) -> Result<PathBuf, String> {
    let dir = handoff_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let safe: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-').take(48).collect();
    let path = dir.join(format!("{safe}.png"));
    fs::write(&path, png).map_err(|e| e.to_string())?;
    Ok(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn history_roundtrip_is_sealed_and_retained() {
        let settings = SnipSettings { history_max: 10, ..Default::default() };
        let e = SnipEntry {
            id: "t-roundtrip".into(),
            created_ms: now_ms(),
            w: 2,
            h: 2,
            kind: "image".into(),
            source_app: "Test".into(),
            window_title: "t".into(),
            ocr_text: "hello world".into(),
            tags: vec![],
            pinned: false,
            file: String::new(),
            bytes: 0,
            thumb: String::new(),
        };
        let saved = history_add(e, b"\x89PNG fake bytes", "png", &settings).unwrap();
        // On disk the file is wrapped in the sealed container, never the raw bytes.
        let raw = fs::read(history_dir().join(&saved.file)).unwrap();
        assert_eq!(&raw[..8], seal::MAGIC);
        assert_eq!(history_bytes("t-roundtrip").unwrap(), b"\x89PNG fake bytes");
        assert_eq!(with_library(|l| (l.search("hello").len(), false)), 1);
        history_delete("t-roundtrip").unwrap();
        assert!(history_bytes("t-roundtrip").is_err());
        assert!(!history_dir().join(&saved.file).exists());
    }

    #[test]
    fn snips_in_memory_are_limited_by_size_and_the_newest_always_stays() {
        let mb = 1024 * 1024;
        assert_eq!(snips_to_keep([0; 0], SNIPS_BYTES), 0);
        assert_eq!(snips_to_keep([mb; 20], SNIPS_BYTES), SNIPS_KEPT);
        assert_eq!(snips_to_keep([33 * mb; 8], SNIPS_BYTES), 3);
        assert_eq!(snips_to_keep([400 * mb, mb], SNIPS_BYTES), 1, "a huge one is still open in the studio");
    }

    #[test]
    fn the_snip_open_in_the_studio_is_never_let_go_of() {
        let snip = |id: &str| Snip {
            id: id.into(),
            img: Arc::new(Img::new(2, 2)),
            screen_rect: Rect::default(),
            source_app: String::new(),
            source_title: String::new(),
            created_ms: 0,
        };
        put_snip(snip("open-one"));
        set_open(Some("open-one"));
        for i in 0..SNIPS_KEPT + 2 {
            put_snip(snip(&format!("later-{i}")));
        }
        trim_snips();
        assert!(get_snip("open-one").is_some() && get_snip("later-8").is_none() && get_snip("later-9").is_some());
        set_open(None);
        trim_snips();
        assert!(get_snip("open-one").is_none() && get_snip("later-9").is_some());
    }

    #[test]
    fn a_pin_that_goes_any_way_gives_its_place_back() {
        let snip = Snip {
            id: "p".into(),
            img: Arc::new(Img::new(2, 2)),
            screen_rect: Rect::default(),
            source_app: String::new(),
            source_title: String::new(),
            created_ms: 0,
        };
        put_pin("snip-pin-test", snip.clone());
        assert!(Arc::ptr_eq(&get_pin("snip-pin-test").unwrap().img, &snip.img), "the picture is shared, not copied");
        drop_pin("snip-pin-test");
        assert!(get_pin("snip-pin-test").is_none());
        // Closed by its own button, by Alt+F4 or by Windows: every way ends in Destroyed.
        let lib = include_str!("../lib.rs");
        let destroyed = &lib[lib.find("tauri::WindowEvent::Destroyed").unwrap()..];
        assert!(destroyed[..destroyed.find("// One renderer watchdog").unwrap()].contains("snip::window_gone("));
    }

    #[test]
    fn settings_default_when_missing() {
        let s = load_settings();
        assert!(!s.enabled);
    }
}
