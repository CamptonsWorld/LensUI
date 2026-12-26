//! The big parts of saved clips, each in a sealed file of its own under `clip/parts`.
//!
//! The history file is written again after every copy, so it holds only what is small: a long
//! clip's text, formatting and preview go into a part file once, and so does a picture's full
//! copy. The history keeps the part's name and the start of the text.
//!
//! One rule keeps the two in step: parts are written before the history that names them, and
//! after the history is written, a part it no longer names is deleted ([`sweep`]). So a clip the
//! person deletes is gone from the disk with the same save.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};

use serde::{Deserialize, Serialize};

use super::history::{ClipHistory, ClipItem};
use super::seal::{self, Sealer};
use super::store;
use crate::keep::file;

/// A clip with more than this many bytes of text, formatting and preview has a part file.
pub const LONG_BYTES: usize = 8 * 1024;
/// What the history file keeps of a long clip's text: enough for the list if its part is lost.
const HEAD_CHARS: usize = 400;

/// What a part file holds for a long clip. A picture's part is the PNG itself.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Part {
    text: String,
    html: Option<String>,
    thumb_png: Option<String>,
}

pub fn dir() -> PathBuf {
    store::data_dir("clip").join("parts")
}

/// A name no other part has: the time and a counter, both in hex.
pub fn new_name(now_ms: u64) -> String {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    format!("{now_ms:x}-{:x}", NEXT.fetch_add(1, Ordering::Relaxed))
}

fn path_of(dir: &Path, name: &str) -> Option<PathBuf> {
    let plain = !name.is_empty() && name.chars().all(|c| c.is_ascii_hexdigit() || c == '-');
    plain.then(|| dir.join(format!("{name}.bin")))
}

fn write(sealer: &dyn Sealer, dir: &Path, name: &str, plain: &[u8]) -> Result<(), String> {
    let path = path_of(dir, name).ok_or("not a part's name")?;
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    crate::win_backup::write_atomic(&path, &seal::seal(sealer, plain)?)
}

fn read(sealer: &dyn Sealer, dir: &Path, name: &str, tries: u32) -> Result<Vec<u8>, String> {
    let path = path_of(dir, name).ok_or("not a part's name")?;
    seal::open(sealer, &file::read_patiently(&path, tries).map_err(|e| e.to_string())?)
}

/// Writes a picture's full copy.
pub fn write_picture(sealer: &dyn Sealer, dir: &Path, name: &str, png: &[u8]) -> Result<(), String> {
    write(sealer, dir, name, png)
}

pub fn read_picture(sealer: &dyn Sealer, dir: &Path, name: &str) -> Result<Vec<u8>, String> {
    read(sealer, dir, name, file::LOAD_TRIES)
}

pub fn remove(dir: &Path, name: &str) {
    if let Some(p) = path_of(dir, name) {
        let _ = std::fs::remove_file(p);
    }
}

/// A long clip that has no part file yet.
fn needs_part(i: &ClipItem) -> bool {
    i.part.is_none() && i.stored_text_bytes() > LONG_BYTES
}

/// The clip as the history file holds it once its part is written.
fn slim(i: &ClipItem, part: &str) -> ClipItem {
    ClipItem {
        id: i.id,
        kind: i.kind,
        text: i.text.chars().take(HEAD_CHARS).collect(),
        html: None,
        files: i.files.clone(),
        thumb_png: None,
        image_size: i.image_size,
        source_app: i.source_app.clone(),
        url: i.url.clone(),
        title: i.title.clone(),
        ts_ms: i.ts_ms,
        pinned: i.pinned,
        local_only: i.local_only,
        part: Some(part.to_string()),
        picture: i.picture.clone(),
        picture_bytes: i.picture_bytes,
        picture_hash: i.picture_hash,
    }
}

/// A history taken apart for saving. Copying it out costs the clips without a part file, not the
/// whole history, so it is quick enough to do with the service's lock held.
pub struct Split {
    pub main: ClipHistory,
    /// Long clips still to write, whole.
    new: Vec<ClipItem>,
}

/// A long clip whose part was written: its id, the part's name, and whether it had formatting.
pub struct Written {
    pub id: u64,
    pub part: String,
    pub had_html: bool,
}

pub fn split(h: &ClipHistory) -> Split {
    let mut new = Vec::new();
    let items = h
        .items
        .iter()
        .map(|i| match &i.part {
            Some(p) => slim(i, p),
            None if needs_part(i) => {
                new.push(i.clone());
                slim(i, "")
            }
            None => i.clone(),
        })
        .collect();
    Split { main: ClipHistory { items, next_id: h.next_id, paused_until_ms: h.paused_until_ms, ignore_next: h.ignore_next }, new }
}

impl Split {
    /// Writes the part files that are missing. A clip whose part can't be written stays whole in
    /// the history file.
    pub fn write_parts(&mut self, sealer: &dyn Sealer, dir: &Path, now_ms: u64) -> Vec<Written> {
        let mut written = Vec::new();
        for item in std::mem::take(&mut self.new) {
            let name = new_name(now_ms);
            let Some(slot) = self.main.items.iter_mut().find(|m| m.id == item.id) else { continue };
            let part = Part { text: item.text.clone(), html: item.html.clone(), thumb_png: item.thumb_png.clone() };
            match serde_json::to_vec(&part).map_err(|e| e.to_string()).and_then(|b| write(sealer, dir, &name, &b)) {
                Ok(()) => {
                    slot.part = Some(name.clone());
                    written.push(Written { id: item.id, part: name, had_html: item.html.is_some() });
                }
                Err(e) => {
                    eprintln!("[Lens Clip] a long clip stays in the history file: {e}");
                    *slot = item;
                }
            }
        }
        written
    }
}

/// Puts the long clips' parts back into a history just read from disk. A clip whose part can't be
/// read keeps the start of its text.
pub fn fill(sealer: &dyn Sealer, dir: &Path, h: &mut ClipHistory) {
    let mut lost = 0usize;
    for i in &mut h.items {
        let Some(name) = &i.part else { continue };
        // The first file that can't be read gets the whole wait; the rest are asked once.
        let tries = if lost == 0 { file::LOAD_TRIES } else { 1 };
        match read(sealer, dir, name, tries).and_then(|b| serde_json::from_slice::<Part>(&b).map_err(|e| e.to_string())) {
            Ok(p) => {
                i.text = p.text;
                i.html = p.html;
                i.thumb_png = p.thumb_png;
            }
            Err(_) => lost += 1,
        }
    }
    if lost > 0 {
        eprintln!("[Lens Clip] {lost} long clips couldn't be read; the start of each is still in the history.");
    }
}

/// Deletes every part file the saved history doesn't name.
pub fn sweep(dir: &Path, saved: &ClipHistory) {
    let named: HashSet<String> =
        saved.items.iter().flat_map(|i| [&i.part, &i.picture]).flatten().map(|n| format!("{n}.bin")).collect();
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if !named.contains(e.file_name().to_string_lossy().as_ref()) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

/// Deletes all of them ("Delete everything").
pub fn wipe(dir: &Path) -> Result<(), String> {
    match std::fs::remove_dir_all(dir) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::history::{Capture, ClipSettings, PushOutcome};
    use crate::clip::seal::PlainSealer;

    fn scratch(name: &str) -> PathBuf {
        let d = store::data_dir("clip-test").join(name);
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    fn on() -> ClipSettings {
        ClipSettings { enabled: true, ..Default::default() }
    }

    fn add(h: &mut ClipHistory, text: &str, ts: u64) -> u64 {
        match h.push(Capture { text: Some(text.into()), html: Some(format!("<p>{text}</p>")), ..Default::default() }, &on(), ts) {
            PushOutcome::Added(id) => id,
            other => panic!("{other:?}"),
        }
    }

    fn files(dir: &Path) -> usize {
        std::fs::read_dir(dir).map(|d| d.count()).unwrap_or(0)
    }

    /// Saves as the service does, without the history file itself.
    fn save(h: &mut ClipHistory, dir: &Path) -> (ClipHistory, usize) {
        let mut s = split(h);
        let written = s.write_parts(&PlainSealer, dir, 7);
        let n = written.len();
        for w in written {
            h.set_part(&w);
        }
        sweep(dir, &s.main);
        (s.main, n)
    }

    #[test]
    fn a_long_clip_is_written_once_and_comes_back_whole() {
        let dir = scratch("parts-long");
        let mut h = ClipHistory::default();
        let long = "wörd ".repeat(4000);
        add(&mut h, &long, 1);
        add(&mut h, "short", 2);
        let (main, wrote) = save(&mut h, &dir);
        assert_eq!((wrote, files(&dir)), (1, 1));
        assert!(serde_json::to_vec(&main).unwrap().len() < 4096, "the history file stays small");
        assert_eq!(h.items[1].text, long, "memory still holds the whole clip");

        // Another copy: the history is written again, the long clip is not.
        add(&mut h, "another", 3);
        let (main, wrote) = save(&mut h, &dir);
        assert_eq!((wrote, files(&dir)), (0, 1));

        let mut back = main.clone();
        fill(&PlainSealer, &dir, &mut back);
        assert_eq!(back.items, h.items);
    }

    #[test]
    fn a_deleted_clip_takes_its_part_along_and_a_lost_part_leaves_the_start() {
        let dir = scratch("parts-gone");
        let mut h = ClipHistory::default();
        let a = add(&mut h, &"first ".repeat(3000), 1);
        add(&mut h, &"second ".repeat(3000), 2);
        save(&mut h, &dir);
        assert_eq!(files(&dir), 2);
        h.delete(a);
        let (main, _) = save(&mut h, &dir);
        assert_eq!(files(&dir), 1);

        wipe(&dir).unwrap();
        let mut back = main;
        fill(&PlainSealer, &dir, &mut back);
        assert!(back.items[0].text.starts_with("second second"));
        assert_eq!(back.items[0].text.chars().count(), HEAD_CHARS);
    }

    #[test]
    fn formatting_that_arrives_later_is_written_too() {
        let dir = scratch("parts-html");
        let mut h = ClipHistory::default();
        let long = "text ".repeat(4000);
        h.push(Capture { text: Some(long.clone()), ..Default::default() }, &on(), 1);
        save(&mut h, &dir);
        h.push(Capture { text: Some(long), html: Some("<b>text</b>".into()), ..Default::default() }, &on(), 2);
        let (mut main, wrote) = save(&mut h, &dir);
        assert_eq!((wrote, files(&dir)), (1, 1), "a new part, and the old one is gone");
        fill(&PlainSealer, &dir, &mut main);
        assert_eq!(main.items[0].html.as_deref(), Some("<b>text</b>"));
    }

    #[test]
    fn a_name_that_leaves_the_folder_is_refused() {
        assert!(path_of(Path::new("x"), "../history").is_none());
        assert!(path_of(Path::new("x"), "").is_none());
        assert!(path_of(Path::new("x"), &new_name(1234)).is_some());
        assert_ne!(new_name(1), new_name(1));
    }
}
