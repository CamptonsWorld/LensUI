//! Lens Chat's own chats (characters, your pet, notes to self) kept on this PC, in
//! `%APPDATA%\LensUI\chat\chats.json` (docs/plans/lens-chat.md, wave 2; docs/plans/chat-forum-0.7.5.md).
//!
//! The window keeps a copy in its own storage so the list draws at once; this file is the one that
//! lasts. Messenger rows are never saved here: they come from the messengers each time.
//!
//! Writes go to a temp file and are renamed into place, so a crash never leaves half a file. A file
//! that can't be read is moved aside, never overwritten, and the window falls back to its own copy.

use std::fs;
use std::path::{Path, PathBuf};

/// Big enough for years of text chats; pictures and voice notes are kept as links, not bytes.
const MAX_BYTES: usize = 32 * 1024 * 1024;

fn dir() -> PathBuf {
    crate::config::config_dir().join("chat")
}

fn file() -> PathBuf {
    dir().join("chats.json")
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(p) = path.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    static N: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let tmp = path.with_extension(format!("{}-{}.tmp", std::process::id(), N.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    let done = fs::write(&tmp, bytes).and_then(|_| fs::rename(&tmp, path));
    if done.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    done.map_err(|e| e.to_string())
}

/// Reads the chats at `path`: `None` when there is no file yet, or when it couldn't be read (then
/// it is moved aside as `chats.unreadable-<ms>.json`).
pub(crate) fn load_from(path: &Path) -> Option<serde_json::Value> {
    let bytes = fs::read(path).ok()?;
    match serde_json::from_slice::<serde_json::Value>(&bytes) {
        Ok(v) if v.is_array() => Some(v),
        _ => {
            let aside = path.with_extension(format!("unreadable-{}.json", crate::clip::service::now_ms()));
            let _ = fs::rename(path, aside);
            None
        }
    }
}

/// Saves `chats` (a list) at `path`.
pub(crate) fn save_to(path: &Path, chats: &serde_json::Value) -> Result<(), String> {
    if !chats.is_array() {
        return Err("Lens Chat saves a list of chats".into());
    }
    let bytes = serde_json::to_vec(chats).map_err(|e| e.to_string())?;
    if bytes.len() > MAX_BYTES {
        return Err("These chats are too big to save. Clear an old chat and try again.".into());
    }
    write_atomic(path, &bytes)
}

/// The saved chats, or `None` when Lens Chat hasn't saved any on this PC yet.
#[tauri::command]
pub(crate) async fn lens_chat_load() -> Option<serde_json::Value> {
    crate::blocking::run_blocking(|| load_from(&file())).await.ok().flatten()
}

/// Saves the whole list of Lens Chat's own chats.
#[tauri::command]
pub(crate) async fn lens_chat_save(chats: serde_json::Value) -> Result<(), String> {
    crate::blocking::run_blocking_res(move || save_to(&file(), &chats)).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lens-chat-test-{}-{}", std::process::id(), name));
        let _ = fs::remove_dir_all(&d);
        d.join("chats.json")
    }

    #[test]
    fn lens_chat_saves_and_reads_back() {
        let p = tmp("roundtrip");
        assert!(load_from(&p).is_none());
        let chats = serde_json::json!([{ "id": "lens", "messages": [{ "id": "hello", "text": "Hi" }] }]);
        save_to(&p, &chats).unwrap();
        assert_eq!(load_from(&p), Some(chats));
    }

    #[test]
    fn lens_chat_refuses_what_is_not_a_list() {
        let p = tmp("notalist");
        assert!(save_to(&p, &serde_json::json!({ "id": "lens" })).is_err());
        assert!(!p.exists());
    }

    #[test]
    fn lens_chat_moves_a_broken_file_aside() {
        let p = tmp("broken");
        fs::create_dir_all(p.parent().unwrap()).unwrap();
        fs::write(&p, b"{not json").unwrap();
        assert!(load_from(&p).is_none());
        assert!(!p.exists());
        let aside = fs::read_dir(p.parent().unwrap()).unwrap().filter_map(|e| e.ok()).any(|e| e.file_name().to_string_lossy().contains("unreadable"));
        assert!(aside);
    }
}
