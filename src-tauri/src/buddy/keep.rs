//! What Lens Core keeps about the Buddy, in `buddy.json` beside Lens's other settings: every choice
//! its pages made (their own note, as text: src/buddy/store.ts reads and checks it), whether it is
//! out on the desktop, where it stands, and whether recordings show it. The windows' own storage
//! holds the same note for speed; this file is what survives when that storage is cleared, and what
//! goes along in a backup (win_backup.rs).

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::sync::atomic::{AtomicU64, AtomicU8, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

/// The file, in Lens's data folder.
pub const FILE: &str = "buddy.json";
/// A backup put the note back: its open pages take it over the one they had.
const EVT_NOTE: &str = "lens://buddy/note";
/// What the person told it about themselves, in the note (src/buddy/talk/remember.ts).
const TOLD: &str = "memory";

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct BuddyKeep {
    pub desk: bool,
    /// The window's corner in physical px.
    pub place: Option<[i32; 2]>,
    /// The edge of the screen it peeks out from.
    pub side: Option<super::edge::Side>,
    /// How many times its first size it is on the desktop. 0 until the person changes it.
    pub size: f64,
    /// Screenshots, recordings and screen sharing show it on the desktop.
    pub filmed: bool,
    pub note: String,
    /// A backup put the note here and no page has read it yet, so it goes before what a page has.
    pub fresh: bool,
}

/// The note as an object, when it is one and not a huge one.
fn opened(note: &str) -> Option<Map<String, Value>> {
    (note.len() <= NOTE_MAX).then(|| serde_json::from_str(note).ok()).flatten()
}

impl BuddyKeep {
    pub fn big(&self) -> f64 {
        if self.size > 0.0 { self.size.clamp(super::edge::SIZES.0, super::edge::SIZES.1) } else { 1.0 }
    }

    /// As a backup holds it. Where it stands belongs to these screens. What the person told it about
    /// themselves stays out: a line they had it forget would live on in the file.
    pub fn for_backup(self) -> Self {
        let note = opened(&self.note).map(|mut n| {
            n.remove(TOLD);
            Value::Object(n).to_string()
        });
        BuddyKeep { place: None, side: None, fresh: false, note: note.unwrap_or_default(), ..self }
    }

    /// The Buddy in a backup, for this PC: it stands where it does `here`, and still knows what it was
    /// told here. None when a page could not read its note.
    pub fn from_backup(self, here: &Self) -> Option<Self> {
        let spot = BuddyKeep { place: here.place, side: here.side, ..self };
        if spot.note.is_empty() {
            return Some(BuddyKeep { note: here.note.clone(), fresh: false, ..spot });
        }
        let mut note = opened(&spot.note)?;
        note.remove(TOLD);
        if let Some(told) = opened(&here.note).and_then(|mut n| n.remove(TOLD)) {
            note.insert(TOLD.into(), told);
        }
        Some(BuddyKeep { note: Value::Object(note).to_string(), fresh: true, ..spot })
    }
}

/// Twelve kept Buddies and the one that is out fit many times over.
const NOTE_MAX: usize = 64 * 1024;

static ONE: Mutex<()> = Mutex::new(());
/// The desktop switch without reading the file: 0 not read yet, 1 off, 2 on.
static DESK: AtomicU8 = AtomicU8::new(0);
/// And how big it is there, as the bits of that number: 0 not read yet.
static BIG: AtomicU64 = AtomicU64::new(0);

/// What the person calls it, read from the note once: Lens search asks at every key.
static NAME: Mutex<Option<String>> = Mutex::new(None);

fn name_in(note: &str) -> String {
    opened(note).and_then(|n| Some(n.get("name")?.as_str()?.trim().chars().take(40).collect())).unwrap_or_default()
}

/// What the person calls it, or "" while there is no note.
pub fn name() -> String {
    NAME.lock().unwrap_or_else(|e| e.into_inner()).get_or_insert_with(|| name_in(&load().note)).clone()
}

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join(FILE)
}

fn remember(k: &BuddyKeep) {
    DESK.store(1 + k.desk as u8, Ordering::Relaxed);
    BIG.store(k.big().to_bits(), Ordering::Relaxed);
}

pub fn load() -> BuddyKeep {
    let k: BuddyKeep = crate::keep::load(&path());
    remember(&k);
    k
}

pub fn desk_on() -> bool {
    match DESK.load(Ordering::Relaxed) {
        0 => load().desk,
        v => v == 2,
    }
}

/// How big the person has it on the desktop.
pub fn big() -> f64 {
    match BIG.load(Ordering::Relaxed) {
        0 => load().big(),
        v => f64::from_bits(v),
    }
}

pub fn change(f: impl FnOnce(&mut BuddyKeep)) {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let was: BuddyKeep = crate::keep::load(&path());
    let mut k = was.clone();
    f(&mut k);
    remember(&k);
    if k != was {
        if let Err(e) = crate::keep::save(&path(), &k) {
            eprintln!("[Lens UI] buddy: couldn't save its settings: {e}");
        }
    }
}

/// The choices as they were last kept, or "" when there are none.
#[tauri::command]
pub(crate) fn buddy_note() -> String {
    if !super::available() {
        return String::new();
    }
    change(|k| k.fresh = false);
    load().note
}

/// Keeps the choices as a page has them. False when a backup has put others back since that page read
/// them: it is to read those first.
#[tauri::command]
pub(crate) fn buddy_note_set(note: String) -> Result<bool, String> {
    if !super::available() {
        return Ok(true);
    }
    if opened(&note).is_none() {
        return Err("That isn't the Buddy's note.".into());
    }
    let (name, mut kept) = (name_in(&note), true);
    change(|k| {
        kept = !k.fresh;
        if kept {
            k.note = note;
        }
    });
    if kept {
        *NAME.lock().unwrap_or_else(|e| e.into_inner()) = Some(name);
    }
    Ok(kept)
}

/// A backup put the file back: what Lens Core has in mind of it, and the pages that are open, follow.
pub fn restored(app: &AppHandle) {
    load();
    *NAME.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let _ = app.emit(EVT_NOTE, ());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_note_is_kept() {
        assert!(opened(r#"{"name":"Pip","edition":3}"#).is_some());
        for bad in ["", "Pip", "[1]", "null"] {
            assert!(opened(bad).is_none(), "{bad:?}");
        }
        assert!(opened(&format!(r#"{{"name":"{}"}}"#, "a".repeat(NOTE_MAX))).is_none());
        assert_eq!([r#"{"name":" Pip "}"#, r#"{"name":3}"#, "{}", ""].map(name_in), ["Pip", "", "", ""]);
    }

    #[test]
    fn a_backup_holds_the_buddy_and_not_where_it_stands_or_what_it_was_told() {
        let read = |k: &BuddyKeep| opened(&k.note).unwrap();
        let there = BuddyKeep {
            desk: true,
            place: Some([-1200, 40]),
            side: Some(crate::buddy::edge::Side::Left),
            size: 1.4,
            filmed: true,
            note: r#"{"name":"Pip","memory":["I like tea"],"edition":4}"#.into(),
            fresh: true,
        };
        let kept = there.clone().for_backup();
        assert_eq!((kept.desk, kept.place, kept.side, kept.size, kept.filmed, kept.fresh), (true, None, None, 1.4, true, false));
        assert!(!kept.note.contains("tea") && read(&kept)["name"] == "Pip" && read(&kept)["edition"] == 4);

        // On another PC, whose Buddy is somewhere else and knows something else.
        let here = BuddyKeep { place: Some([30, 60]), note: r#"{"name":"Max","memory":["Call me Sam"]}"#.into(), ..Default::default() };
        let back = kept.clone().from_backup(&here).unwrap();
        assert_eq!((back.desk, back.place, back.side, back.size, back.fresh), (true, Some([30, 60]), None, 1.4, true));
        assert_eq!((read(&back)["name"].as_str(), read(&back)[TOLD][0].as_str()), (Some("Pip"), Some("Call me Sam")));
        // A line somebody wrote into the file by hand is not something the person told it here.
        assert_eq!(read(&there.clone().from_backup(&BuddyKeep::default()).unwrap()).get(TOLD), None);
        // One that was only ever put on the desktop has no note, and the one here stays.
        let bare = BuddyKeep { desk: true, ..Default::default() }.for_backup().from_backup(&here).unwrap();
        assert_eq!((bare.desk, bare.note, bare.fresh), (true, here.note.clone(), false));
        assert_eq!(BuddyKeep { note: "[1]".into(), ..Default::default() }.from_backup(&here), None);
    }

    #[test]
    fn a_file_from_any_lens_reads() {
        let k: BuddyKeep = serde_json::from_str(r#"{"desk":true,"later":1}"#).unwrap();
        assert_eq!(k, BuddyKeep { desk: true, ..Default::default() });
        assert!(!BuddyKeep::default().desk, "it stays away until it is asked out");
        assert!(!BuddyKeep::default().filmed, "nobody it is shared with sees it until it is asked for there");
        let big = |size| BuddyKeep { size, ..Default::default() }.big();
        assert_eq!([big(0.0), big(1.4), big(90.0), big(f64::NAN), big(-3.0)], [1.0, 1.4, 2.5, 1.0, 1.0]);
    }
}
