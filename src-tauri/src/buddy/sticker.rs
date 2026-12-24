//! A moving picture of the Buddy, ready to paste (docs/plans/lens-buddy.md). A chat takes one as a
//! file, so Lens writes what its page made into a folder of its own and puts that file on the
//! clipboard, the way Copy in a folder does. The folder keeps a day's worth.

use base64::Engine as _;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

/// More than any chat takes.
const MOST: usize = 25 * 1024 * 1024;
const KEPT: Duration = Duration::from_secs(24 * 60 * 60);

pub fn folder() -> PathBuf {
    std::env::temp_dir().join(FOLDER)
}

/// In `%TEMP%`; an uninstall takes it away (full_uninstall.rs).
pub const FOLDER: &str = "LensUI-buddy";

/// What kind of picture or clip this is, from its first bytes. Nothing else is written.
fn kind(bytes: &[u8]) -> Option<&'static str> {
    match bytes {
        [0x89, b'P', b'N', b'G', ..] => Some("png"),
        [b'G', b'I', b'F', b'8', ..] => Some("gif"),
        [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => Some("webp"),
        [_, _, _, _, b'f', b't', b'y', b'p', ..] => Some("mp4"),
        _ => None,
    }
}

/// A name for the file that Windows takes: letters, digits, spaces and dashes of what the page called it.
fn file_name(name: &str, kind: &str) -> String {
    let plain: String = name.chars().map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
    let words: Vec<&str> = plain.split_whitespace().collect();
    let short: String = words.join("-").chars().take(60).collect();
    let short = short.trim_matches('-');
    // "con.gif" is a device to Windows.
    format!("{}.{kind}", if short.chars().count() < 5 { format!("Lens-Buddy{}{short}", if short.is_empty() { "" } else { "-" }) } else { short.to_string() })
}

/// Files from before yesterday go: whatever they were pasted into has its own copy.
fn tidy(folder: &Path, now: SystemTime) {
    let Ok(all) = std::fs::read_dir(folder) else { return };
    for file in all.flatten() {
        let old = file.metadata().and_then(|m| m.modified()).is_ok_and(|t| now.duration_since(t).is_ok_and(|age| age > KEPT));
        if old {
            let _ = std::fs::remove_file(file.path());
        }
    }
}

fn write(folder: &Path, name: &str, bytes: &[u8]) -> Result<PathBuf, String> {
    let kind = kind(bytes).filter(|_| bytes.len() <= MOST).ok_or("That isn't a picture or a clip of the Buddy.")?;
    std::fs::create_dir_all(folder).map_err(|e| e.to_string())?;
    tidy(folder, SystemTime::now());
    let path = folder.join(file_name(name, kind));
    std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
    Ok(path)
}

/// Copies a picture or a clip one of the Buddy's pages made, as a file to paste. `bytes` is base64.
#[tauri::command(async)]
pub(crate) fn buddy_copy_file(window: tauri::WebviewWindow, name: String, bytes: String) -> Result<(), String> {
    if !super::available() || !super::WINDOWS.contains(&window.label()) || bytes.len() > MOST / 3 * 4 + 4 {
        return Err("That can't be copied from here.".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(bytes).map_err(|e| e.to_string())?;
    let path = write(&folder(), &name, &bytes)?;
    #[cfg(windows)]
    return crate::clip::win::set_file(&path);
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("Copying a file needs Windows.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_picture_or_a_clip_is_written() {
        assert_eq!(kind(b"\x89PNG\r\n\x1a\n...."), Some("png"));
        assert_eq!(kind(b"GIF89a.."), Some("gif"));
        assert_eq!(kind(b"RIFF\x10\0\0\0WEBPVP8X"), Some("webp"));
        assert_eq!(kind(b"\0\0\0\x20ftypisom"), Some("mp4"));
        for other in [&b"MZ\x90\0"[..], b"<html>", b"RIFF\x10\0\0\0WAVE", b"PK\x03\x04", b""] {
            assert_eq!(kind(other), None);
        }
    }

    #[test]
    fn its_name_is_one_windows_takes() {
        assert_eq!(file_name("Pip waves", "gif"), "Pip-waves.gif");
        assert_eq!(file_name("..\\..\\Start: \"Ünal\"?", "webp"), "Start-Ünal.webp");
        assert_eq!(file_name("con", "gif"), "Lens-Buddy-con.gif");
        assert_eq!(file_name(" .. ", "png"), "Lens-Buddy.png");
        assert!(file_name(&"a".repeat(300), "mp4").len() < 70);
    }

    #[test]
    fn it_keeps_a_days_worth() {
        let dir = std::env::temp_dir().join(format!("lens-buddy-test-{}", std::process::id()));
        let path = write(&dir, "Pip waves", b"GIF89a..").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"GIF89a..");
        assert!(write(&dir, "Pip waves", b"MZ\x90\0").is_err());
        tidy(&dir, SystemTime::now() + KEPT / 2);
        assert!(path.exists());
        tidy(&dir, SystemTime::now() + KEPT * 2);
        assert!(!path.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
