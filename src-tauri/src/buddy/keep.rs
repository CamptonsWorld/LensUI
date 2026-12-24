//! What Lens Core keeps about the Buddy, in `buddy.json` beside Lens's other settings: every choice
//! its pages made (their own note, as text: src/buddy/store.ts reads and checks it), whether it is
//! out on the desktop, where it stands, and whether recordings show it. The windows' own storage
//! holds the same note for speed; this file is what survives when that storage is cleared.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::Mutex;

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
}

impl BuddyKeep {
    pub fn big(&self) -> f64 {
        if self.size > 0.0 { self.size.clamp(super::edge::SIZES.0, super::edge::SIZES.1) } else { 1.0 }
    }
}

/// Twelve kept Buddies and the one that is out fit many times over.
const NOTE_MAX: usize = 64 * 1024;

static ONE: Mutex<()> = Mutex::new(());
/// The desktop switch without reading the file: 0 not read yet, 1 off, 2 on.
static DESK: AtomicU8 = AtomicU8::new(0);

/// What the person calls it, read from the note once: Lens search asks at every key.
static NAME: Mutex<Option<String>> = Mutex::new(None);

fn name_in(note: &str) -> String {
    serde_json::from_str::<serde_json::Value>(note).ok().and_then(|n| Some(n.get("name")?.as_str()?.trim().chars().take(40).collect())).unwrap_or_default()
}

/// What the person calls it, or "" while there is no note.
pub fn name() -> String {
    NAME.lock().unwrap_or_else(|e| e.into_inner()).get_or_insert_with(|| name_in(&load().note)).clone()
}

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("buddy.json")
}

fn remember(k: &BuddyKeep) {
    DESK.store(1 + k.desk as u8, Ordering::Relaxed);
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

/// A note worth keeping: a JSON object, not a huge one.
fn is_note(note: &str) -> bool {
    note.len() <= NOTE_MAX && serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(note).is_ok()
}

/// The choices as they were last kept, or "" when there are none.
#[tauri::command]
pub(crate) fn buddy_note() -> String {
    if super::available() { load().note } else { String::new() }
}

#[tauri::command]
pub(crate) fn buddy_note_set(note: String) -> Result<(), String> {
    if !super::available() {
        return Ok(());
    }
    if !is_note(&note) {
        return Err("That isn't the Buddy's note.".into());
    }
    *NAME.lock().unwrap_or_else(|e| e.into_inner()) = Some(name_in(&note));
    change(|k| k.note = note);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_note_is_kept() {
        assert!(is_note(r#"{"name":"Pip","edition":3}"#));
        for bad in ["", "Pip", "[1]", "null"] {
            assert!(!is_note(bad), "{bad:?}");
        }
        assert!(!is_note(&format!(r#"{{"name":"{}"}}"#, "a".repeat(NOTE_MAX))));
        assert_eq!([r#"{"name":" Pip "}"#, r#"{"name":3}"#, "{}", ""].map(name_in), ["Pip", "", "", ""]);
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
