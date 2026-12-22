//! "Recently played in Lens": the tracks Lens has seen through Windows' media sessions,
//! kept only on this PC (%APPDATA%\LensUI\music\history.json, at most 100 entries). It stands
//! in for the queue panel when the player doesn't expose a queue (GSMTC never does).
//!
//! Only music goes in: a browser video, a lecture or a clip with no song details is left out
//! ([`is_music`]). Each song keeps the cover Lens saw while it played, one small file per song in
//! `music\art\` next to the history, so Played before shows real artwork.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Played {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub source_label: String,
    pub duration_ms: u64,
    /// Unix ms when it started.
    pub at_ms: u64,
    /// The cover. On disk: the name of its file in `music\art\`. From `music_history`: the
    /// picture itself (a data URL), for the newest [`ART_SHOWN`] songs. None when Lens never saw one.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub art: Option<String>,
}

pub const MAX: usize = 100;
/// How many songs `music_history` sends with their covers (the lists show about this many).
pub const ART_SHOWN: usize = 48;
/// Longer than this is a video, a podcast or a mix, not a song.
const LONGEST_SONG_MS: u64 = 20 * 60 * 1000;
/// Apps that play anything: a song from them needs song details (an album, or YouTube's
/// "Artist - Topic" channels) to count.
const VIDEO_APPS: &[&str] = &["google chrome", "microsoft edge", "brave", "firefox", "opera", "vivaldi", "arc", "youtube", "twitch", "netflix", "media player", "vlc"];

/// True when a play is music worth keeping in Played before: it has a real title, isn't longer
/// than a song, and, from a browser or video app, has an album or is from a YouTube Topic channel.
pub fn is_music(title: &str, artist: &str, album: &str, source_label: &str, duration_ms: u64) -> bool {
    if !title.chars().any(|c| c.is_alphanumeric()) {
        return false;
    }
    if duration_ms > LONGEST_SONG_MS {
        return false;
    }
    let source = source_label.to_lowercase();
    let video_app = VIDEO_APPS.iter().any(|a| source.contains(a)) && !source.contains("music");
    if !video_app {
        return true;
    }
    !album.trim().is_empty() || artist.trim_end().ends_with(" - Topic")
}

/// Adds a track to the front unless it is the same track as the newest entry (a pause /
/// resume or a metadata refresh, not a new play).
pub fn push(list: &mut Vec<Played>, p: Played) -> bool {
    if p.title.trim().is_empty() {
        return false;
    }
    if let Some(first) = list.first() {
        if first.title == p.title && first.artist == p.artist && first.source_label == p.source_label {
            return false;
        }
    }
    list.insert(0, p);
    list.truncate(MAX);
    true
}

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("music").join("history.json")
}

pub fn load() -> Vec<Played> {
    std::fs::read_to_string(path()).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

pub fn save(list: &[Played]) {
    let p = path();
    if let Some(d) = p.parent() {
        let _ = std::fs::create_dir_all(d);
    }
    if let Ok(s) = serde_json::to_string(list) {
        let _ = crate::win_backup::write_atomic(&p, s.as_bytes());
    }
}

pub fn clear() -> Result<(), String> {
    let _ = std::fs::remove_dir_all(art_dir());
    match std::fs::remove_file(path()) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err("Couldn't clear the listening history.".into()),
    }
}

fn art_dir() -> std::path::PathBuf {
    crate::config::config_dir().join("music").join("art")
}

/// A cover's file name: 32 hex characters (anything else is never read or written).
fn art_name_ok(name: &str) -> bool {
    name.len() == 32 && name.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Keeps a song's cover (a data URL from Windows' media controls) and returns its file name.
pub fn save_art(track_key: &str, data_url: &str) -> Option<String> {
    if !data_url.starts_with("data:image/") || data_url.len() > 2_100_000 {
        return None;
    }
    let name = super::hash::md5_hex(track_key.as_bytes());
    let dir = art_dir();
    std::fs::create_dir_all(&dir).ok()?;
    let file = dir.join(format!("{}.txt", name));
    if !file.exists() {
        std::fs::write(&file, data_url).ok()?;
    }
    Some(name)
}

/// The list as the window gets it: the newest [`ART_SHOWN`] songs carry their cover itself.
pub fn with_art(list: Vec<Played>) -> Vec<Played> {
    let dir = art_dir();
    list.into_iter()
        .enumerate()
        .map(|(i, mut p)| {
            p.art = match p.art.take() {
                Some(n) if i < ART_SHOWN && art_name_ok(&n) => std::fs::read_to_string(dir.join(format!("{}.txt", n))).ok(),
                _ => None,
            };
            p
        })
        .collect()
}

/// Deletes covers no song in the history uses any more (the list keeps only [`MAX`]).
pub fn prune_art(list: &[Played]) {
    let keep: std::collections::HashSet<&str> = list.iter().filter_map(|p| p.art.as_deref()).collect();
    let Ok(entries) = std::fs::read_dir(art_dir()) else { return };
    for e in entries.flatten() {
        let path = e.path();
        let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or_default().to_string();
        if path.extension().and_then(|x| x.to_str()) == Some("txt") && art_name_ok(&stem) && !keep.contains(stem.as_str()) {
            let _ = std::fs::remove_file(path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(t: &str, a: &str) -> Played {
        Played { title: t.into(), artist: a.into(), album: String::new(), source_label: "Spotify".into(), duration_ms: 1, at_ms: 1, art: None }
    }

    #[test]
    fn dedupes_consecutive_and_caps() {
        let mut v = Vec::new();
        assert!(push(&mut v, p("A", "x")));
        assert!(!push(&mut v, p("A", "x")), "same track again is a resume");
        assert!(push(&mut v, p("B", "x")));
        assert!(push(&mut v, p("A", "x")), "replays later count");
        assert!(!push(&mut v, p("  ", "x")));
        for i in 0..200 {
            push(&mut v, p(&format!("T{}", i), "y"));
        }
        assert_eq!(v.len(), MAX);
        assert_eq!(v[0].title, "T199");
    }

    #[test]
    fn music_only() {
        assert!(is_music("Dancer on the Water", "Brothertiger", "Brothertiger", "Spotify", 232_000));
        assert!(is_music("Song", "Band", "", "Spotify", 0), "a music app counts even without an album");
        assert!(!is_music("this video proves ai brain chips exist", "", "", "Google Chrome", 85_000));
        assert!(!is_music("\u{1F3AE}", "Emilie Trahan", "", "Google Chrome", 54_000), "no letters: not a title");
        assert!(!is_music("Lecture 4", "Open Course", "", "Microsoft Edge", 2_700_000));
        assert!(!is_music("A long mix", "DJ", "Mixes", "Spotify", 3_600_000), "longer than a song");
        assert!(is_music("Song", "Band", "Album", "Google Chrome", 200_000), "YouTube Music in a browser has an album");
        assert!(is_music("Song", "Band - Topic", "", "Microsoft Edge", 200_000));
        assert!(is_music("Song", "Band", "", "Apple Music", 200_000));
        assert!(is_music("Song", "Band", "", "YouTube Music", 200_000));
        assert!(!is_music("Clip", "Someone", "", "YouTube", 40_000));
    }

    #[test]
    fn art_names_are_checked() {
        assert!(art_name_ok(&crate::music::hash::md5_hex(b"k")));
        assert!(!art_name_ok("../../evil"));
        assert!(!art_name_ok("abc"));
    }

    #[test]
    fn old_history_files_still_load() {
        let v: Vec<Played> = serde_json::from_str(r#"[{"title":"A","artist":"x","album":"","sourceLabel":"Spotify","durationMs":1,"atMs":1}]"#).unwrap();
        assert_eq!(v[0].art, None);
        assert!(!serde_json::to_string(&v).unwrap().contains("\"art\""), "no art key when there is none");
    }
}
