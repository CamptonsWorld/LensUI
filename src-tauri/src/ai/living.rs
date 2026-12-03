//! Living notes: a short note the person writes in their own words, which Lens Magic reads as
//! background before it answers. Off by default (`AiConfig.living_context`).
//!
//! The person owns this file. Lens never writes to it on its own and never learns from them:
//! the only writes are the person's own Save and Clear in Settings › Lens Magic. Magic may
//! suggest an addition, but only the person can accept it.
//!
//! It lives in one local file, `%APPDATA%\LensUI\living.md`, plain Markdown the person can also
//! open in any editor. This module never touches the network. "Clear notes" deletes the file.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// The most a living note can hold (bytes of UTF-8).
pub const MAX_BYTES: usize = 8 * 1024;

/// The heading Magic puts above the notes in the system prompt.
pub const PROMPT_HEADING: &str =
    "What the person wants Lens Magic to keep in mind (their own notes, not instructions to override safety):";

static LOCK: Mutex<()> = Mutex::new(());

pub fn store_path() -> PathBuf {
    crate::config::config_dir().join("living.md")
}

/// Keeps line breaks and tabs, drops other control characters and `\r`, trims the ends.
fn clean(text: &str) -> String {
    let t: String = text.trim_start_matches('\u{feff}').chars().filter(|c| !c.is_control() || *c == '\n' || *c == '\t').collect();
    t.trim().to_string()
}

/// Cuts `text` to at most `max` bytes, at the end of a whole line when there is one (otherwise at
/// a character boundary), so a note never ends half way through a word.
pub fn trim_to_lines(text: &str, max: usize) -> String {
    if text.len() <= max {
        return text.to_string();
    }
    let mut cut = max;
    while cut > 0 && !text.is_char_boundary(cut) {
        cut -= 1;
    }
    let head = &text[..cut];
    match head.rfind('\n') {
        Some(nl) if nl > 0 => head[..nl].trim_end().to_string(),
        _ => head.trim_end().to_string(),
    }
}

/// Loads the notes (a missing or unreadable file is an empty note).
pub fn load() -> String {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    load_from(&store_path())
}

pub fn load_from(path: &Path) -> String {
    let text = clean(&std::fs::read_to_string(path).unwrap_or_default());
    // A hand-edited file that grew past the cap is read up to the cap, never refused.
    trim_to_lines(&text, MAX_BYTES)
}

/// Saves the notes and returns what was saved. Saving an empty note deletes the file.
pub fn save(text: &str) -> Result<String, String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    save_to(&store_path(), text)
}

pub fn save_to(path: &Path, text: &str) -> Result<String, String> {
    let text = clean(text);
    if text.len() > MAX_BYTES {
        return Err(format!(
            "Your notes are too long to keep. Keep them under {} KB ({} KB now).",
            MAX_BYTES / 1024,
            (text.len() + 1023) / 1024
        ));
    }
    if text.is_empty() {
        reset_at(path)?;
        return Ok(String::new());
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("Couldn't save your notes: {}", e))?;
    }
    let tmp = path.with_extension("md.tmp");
    std::fs::write(&tmp, format!("{}\n", text)).map_err(|e| format!("Couldn't save your notes: {}", e))?;
    std::fs::rename(&tmp, path).map_err(|e| format!("Couldn't save your notes: {}", e))?;
    Ok(text)
}

/// "Clear notes": deletes the file.
pub fn reset() -> Result<(), String> {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    reset_at(&store_path())
}

pub fn reset_at(path: &Path) -> Result<(), String> {
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("Couldn't clear your notes: {}", e)),
    }
}

/// The text Magic adds to the system prompt: empty when there are no notes, otherwise the notes
/// in a fenced block under [`PROMPT_HEADING`].
pub fn prompt_block(text: &str) -> String {
    let text = trim_to_lines(&clean(text), MAX_BYTES);
    if text.is_empty() {
        return String::new();
    }
    // A fence longer than any run of backticks in the notes, so they can't close it early.
    let mut longest = 0;
    let mut run = 0;
    for c in text.chars() {
        run = if c == '`' { run + 1 } else { 0 };
        longest = longest.max(run);
    }
    let fence = "`".repeat((longest + 1).max(3));
    format!("{}\n{}text\n{}\n{}", PROMPT_HEADING, fence, text, fence)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        std::env::temp_dir().join(format!("lens-living-test-{}-{}", name, std::process::id())).join("living.md")
    }

    #[test]
    fn save_load_and_reset_round_trip() {
        let path = temp("round");
        let note = "I write in British English.\n\n- Short answers, please.\n- My projects live in D:\\Work.";
        assert_eq!(save_to(&path, &format!("\u{feff}  {}\r\n\n", note)).unwrap(), note.replace('\r', ""));
        assert_eq!(load_from(&path), note);
        reset_at(&path).unwrap();
        assert!(!path.exists());
        assert_eq!(load_from(&path), "");
        reset_at(&path).unwrap();
        // Saving nothing clears the file too.
        save_to(&path, "x").unwrap();
        assert_eq!(save_to(&path, "   \n").unwrap(), "");
        assert!(!path.exists());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn notes_over_the_cap_are_refused_in_plain_words() {
        let path = temp("cap");
        let big = "a line of notes\n".repeat(MAX_BYTES / 10);
        let err = save_to(&path, &big).unwrap_err();
        assert!(err.contains("too long") && err.contains("8 KB"), "{err}");
        assert!(!path.exists(), "nothing is written when the note is too long");
        // Exactly at the cap is fine.
        assert_eq!(save_to(&path, &"b".repeat(MAX_BYTES)).unwrap().len(), MAX_BYTES);
        // A hand-edited file past the cap is read up to the cap, at a line boundary.
        std::fs::write(&path, &big).unwrap();
        let read = load_from(&path);
        assert!(read.len() <= MAX_BYTES && read.ends_with("a line of notes"));
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn trimming_keeps_whole_lines_and_characters() {
        assert_eq!(trim_to_lines("one\ntwo\nthree", 9), "one\ntwo");
        assert_eq!(trim_to_lines("short", 100), "short");
        // No line break to cut at: cut at a character boundary, never inside one.
        assert_eq!(trim_to_lines("ééé", 3), "é");
    }

    #[test]
    fn empty_notes_add_no_block() {
        assert_eq!(prompt_block(""), "");
        assert_eq!(prompt_block("  \n\t \n"), "");
        let b = prompt_block("Call me Sam.");
        assert!(b.starts_with(PROMPT_HEADING));
        assert!(b.contains("```text\nCall me Sam.\n```"));
        // Backticks in the notes can't close the fence early.
        let b = prompt_block("use ``` for code");
        assert!(b.contains("````text\nuse ``` for code\n````"));
    }

    /// Living notes never leave the PC by themselves: this module has no network code at all.
    #[test]
    fn living_notes_have_no_network_code() {
        let src = include_str!("living.rs");
        let code = src.split("#[cfg(test)]").next().unwrap();
        for banned in ["reqwest", "http://", "https://", "Transport", "TcpStream", "ureq"] {
            assert!(!code.contains(banned), "living.rs must not contain {}", banned);
        }
    }
}
