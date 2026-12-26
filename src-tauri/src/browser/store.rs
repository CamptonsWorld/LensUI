//! Saves Lens Browser state under %APPDATA%\LensUI\browser\.
//!
//! * `state.json`   — spaces, folders, tabs (URL, title, zoom, scroll), bookmarks, settings.
//! * `history.json` — visited pages (cleared from Settings or the History panel).
//! * `profiles\space-<id>\` — one WebView2 data folder per space (cookies, cache, storage).
//!
//! All three JSON files follow `keep::file`'s rule: written beside the file and renamed over it, a
//! file that can't be parsed is set aside, and one that can't be read is never saved over.
//! `state.json` also keeps its last good copy (`state.json.bak`). History and downloads don't: what
//! the person clears there must not live on in a second file.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};

use super::model::{BrowserState, History};
use crate::keep::file::{self, Copies, Loaded, Parsed, Rule};

const STATE: Rule = Rule { copies: Copies::Earlier, what: Some("your tabs and bookmarks") };
const HISTORY: Rule = Rule { copies: Copies::None, what: Some("your browsing history") };
const DOWNLOADS: Rule = Rule { copies: Copies::None, what: None };

pub fn dir() -> PathBuf {
    crate::config::config_dir().join("browser")
}

pub fn profile_dir(profile: &str) -> PathBuf {
    // Profile names come from our own ids, but sanitise anyway: no separators or dots.
    let safe: String = profile.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(48).collect();
    dir().join("profiles").join(if safe.is_empty() { "default".into() } else { safe })
}

/// How many sites had answers (camera, location, ...) when the state was last loaded or saved.
static SITES: AtomicUsize = AtomicUsize::new(0);

/// `state.json`'s rule for a save that goes from `before` sites with answers to `now`: a site the
/// person forgot or cleared leaves the last good copy with that save, not later.
fn state_rule(before: usize, now: usize) -> Rule {
    Rule { copies: if now < before { Copies::Same } else { STATE.copies }, ..STATE }
}

pub fn load_state_from(path: &Path) -> BrowserState {
    let whole = |b: &[u8]| serde_json::from_slice::<BrowserState>(b).map(Parsed::Good).map_err(|e| e.to_string());
    let mut s = match file::load(path, STATE, whole) {
        // One value this Lens doesn't know (a newer Lens wrote the file) resets only its part:
        // the bookmarks stay when a tab can't be read, and the other way round.
        Loaded::Damaged(bytes) => match crate::keep::parse::<BrowserState>(&bytes) {
            Ok(Parsed::Good(s) | Parsed::Repaired(s, _)) => {
                let _ = save_state_to(path, &s);
                s
            }
            Err(_) => BrowserState::default(),
        },
        found => found.or_default(),
    };
    SITES.store(s.site_permissions.len(), Ordering::Relaxed);
    s.repair();
    s
}

pub fn save_state_to(path: &Path, s: &BrowserState) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
    let sites = s.site_permissions.len();
    file::save(path, state_rule(SITES.load(Ordering::Relaxed), sites), &bytes)?;
    SITES.store(sites, Ordering::Relaxed);
    Ok(())
}

pub fn load_history_from(path: &Path) -> History {
    file::load_json(path, HISTORY)
}

pub fn save_history_to(path: &Path, h: &History) -> Result<(), String> {
    file::save(path, HISTORY, &serde_json::to_vec(h).map_err(|e| e.to_string())?)
}

/// Downloads from earlier sessions. Anything still marked "downloading" was cut off by the
/// restart, so it comes back as "failed" (shown as interrupted).
pub fn load_downloads_from(path: &Path) -> Vec<super::host::Download> {
    let mut list: Vec<super::host::Download> = file::load_json(path, DOWNLOADS);
    for d in list.iter_mut().filter(|d| d.state == "downloading") {
        d.state = "failed".into();
    }
    list.truncate(50);
    list
}

/// Saves the downloads list soon, on the save thread: pages' downloads call this from the engine's
/// UI thread, which must not wait for the disk.
pub fn save_downloads_to(path: &Path, list: &[super::host::Download]) -> Result<(), String> {
    let bytes = serde_json::to_vec(list).map_err(|e| e.to_string())?;
    let path = path.to_path_buf();
    crate::config_store::queue_file_save(&path.to_string_lossy().into_owned(), move || {
        if let Err(e) = file::save(&path, DOWNLOADS, &bytes) {
            eprintln!("[Lens Browser] The downloads list was not saved: {e}");
        }
    });
    Ok(())
}

pub fn downloads_path() -> PathBuf {
    dir().join("downloads.json")
}

pub fn receipts_path() -> PathBuf {
    dir().join("imports.json")
}

pub fn state_path() -> PathBuf {
    dir().join("state.json")
}

pub fn history_path() -> PathBuf {
    dir().join("history.json")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lens-browser-test-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn round_trip_and_repair() {
        let d = tmp("rt");
        let p = d.join("state.json");
        let mut s = BrowserState::default();
        let t = s.open_tab("https://example.com", None, None, 10).unwrap();
        s.open_tab("https://example.org", None, None, 20).unwrap();
        s.activate(&t, 30).unwrap();
        save_state_to(&p, &s).unwrap();
        let back = load_state_from(&p);
        assert_eq!(back.tabs.len(), 2);
        // On start only the active tab is live.
        assert_eq!(back.tabs.iter().filter(|x| x.life == super::super::model::TabLife::Live).count(), 1);
        assert_eq!(back.active_tab.as_deref(), Some(t.as_str()));
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn unreadable_file_is_moved_aside() {
        let d = tmp("bad");
        let p = d.join("state.json");
        fs::write(&p, b"{ not json").unwrap();
        let s = load_state_from(&p);
        assert_eq!(s.spaces.len(), 1);
        assert!(!p.exists());
        assert!(fs::read_dir(&d).unwrap().any(|e| e.unwrap().file_name().to_string_lossy().contains("unreadable")));
        let _ = fs::remove_dir_all(d);
    }

    fn with_a_bookmark() -> BrowserState {
        let mut s = BrowserState::default();
        s.open_tab("https://example.com", None, None, 10).unwrap();
        s.bookmarks.push(super::super::model::Bookmark { id: "b1".into(), url: "https://a.test".into(), title: "A".into(), created_ms: 1, folder: None });
        s
    }

    #[test]
    fn a_damaged_state_file_comes_back_from_its_last_good_copy() {
        let d = tmp("copy");
        let p = d.join("state.json");
        save_state_to(&p, &with_a_bookmark()).unwrap();
        load_state_from(&p); // a start that went well leaves the copy
        fs::write(&p, vec![0u8; 512]).unwrap(); // what a power cut can leave
        let s = load_state_from(&p);
        assert_eq!((s.bookmarks.len(), s.tabs.len()), (1, 1));
        assert_eq!(load_state_from(&p).bookmarks.len(), 1, "the file itself is whole again");
        let aside = fs::read_dir(&d).unwrap().flatten().filter(|e| e.file_name().to_string_lossy().starts_with("state.json.unreadable-")).count();
        assert_eq!(aside, 1, "the damaged file is kept");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn a_state_file_that_cannot_be_read_is_not_saved_over() {
        let d = tmp("held");
        let p = d.join("state.json");
        // A folder in its place: reading it fails, and the error isn't "no such file".
        fs::create_dir(&p).unwrap();
        assert!(load_state_from(&p).bookmarks.is_empty());
        assert!(save_state_to(&p, &BrowserState::default()).is_err());
        // The file can be read again, but this run's state never held what is in it.
        fs::remove_dir(&p).unwrap();
        let good = serde_json::to_vec(&with_a_bookmark()).unwrap();
        fs::write(&p, &good).unwrap();
        assert!(save_state_to(&p, &BrowserState::default()).is_err());
        assert_eq!(fs::read(&p).unwrap(), good);
        assert_eq!(load_state_from(&p).bookmarks.len(), 1, "the next start has everything");
        assert!(save_state_to(&p, &BrowserState::default()).is_ok(), "and saves again");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn a_value_from_a_newer_lens_resets_only_its_part() {
        let d = tmp("newer");
        let p = d.join("state.json");
        let mut doc = serde_json::to_value(with_a_bookmark()).unwrap();
        doc["tabs"][0]["life"] = serde_json::json!("hovering");
        fs::write(&p, serde_json::to_vec(&doc).unwrap()).unwrap();
        let s = load_state_from(&p);
        assert_eq!(s.bookmarks.len(), 1, "the bookmarks stay");
        assert!(s.tabs.is_empty());
        assert_eq!(load_state_from(&p).bookmarks.len(), 1);
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn a_forgotten_site_leaves_the_last_good_copy_too() {
        let d = tmp("sites");
        let p = d.join("state.json");
        let mut s = with_a_bookmark();
        s.site_permissions.insert("https://one.test".into(), [("camera".to_string(), true)].into());
        save_state_to(&p, &s).unwrap();
        load_state_from(&p);
        s.site_permissions.clear();
        file::save(&p, state_rule(1, 0), &serde_json::to_vec(&s).unwrap()).unwrap();
        for e in fs::read_dir(&d).unwrap().flatten() {
            assert!(!fs::read_to_string(e.path()).unwrap().contains("one.test"), "{:?}", e.file_name());
        }
        assert_eq!(state_rule(1, 1).copies, Copies::Earlier);
        assert_eq!(state_rule(0, 2).copies, Copies::Earlier);
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn cleared_history_leaves_no_second_copy() {
        let d = tmp("cleared");
        let p = d.join("history.json");
        let mut h = History::default();
        h.visit("https://a.test/page", "A page", 1);
        save_history_to(&p, &h).unwrap();
        load_history_from(&p);
        save_history_to(&p, &History::default()).unwrap();
        for e in fs::read_dir(&d).unwrap().flatten() {
            assert!(!fs::read_to_string(e.path()).unwrap().contains("a.test"), "{:?}", e.file_name());
        }
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn downloads_survive_a_restart_and_running_ones_come_back_interrupted() {
        use super::super::host::Download;
        let d = tmp("dl");
        let p = d.join("downloads.json");
        let list = vec![
            Download { id: 2, url: "https://a.test/big.zip".into(), path: Some("C:/dl/big.zip".into()), state: "downloading".into(), started_ms: 20, progress: None, error: None, tab: None },
            Download { id: 1, url: "https://a.test/a.pdf".into(), path: Some("C:/dl/a.pdf".into()), state: "done".into(), started_ms: 10, progress: None, error: None, tab: None },
        ];
        save_downloads_to(&p, &list).unwrap();
        assert!(crate::config_store::flush_saves(std::time::Duration::from_secs(20)));
        let back = load_downloads_from(&p);
        assert_eq!(back.len(), 2);
        assert_eq!(back[0].state, "failed");
        assert_eq!(back[1].state, "done");
        assert!(load_downloads_from(&d.join("missing.json")).is_empty());
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn writers_at_the_same_time_never_leave_a_broken_file() {
        let d = tmp("race");
        let p = d.join("history.json");
        let mut big = History::default();
        for i in 0..400 {
            big.visit(&format!("https://site{i}.test/a/long/path/to/make/the/file/bigger"), "A page", i);
        }
        let small = History::default();
        std::thread::scope(|s| {
            for n in 0..8 {
                let (p, big, small) = (&p, &big, &small);
                s.spawn(move || {
                    for _ in 0..40 {
                        // A rename can lose to another writer on Windows; the file must still parse.
                        let _ = save_history_to(p, if n % 2 == 0 { big } else { small });
                    }
                });
            }
        });
        let raw = fs::read(&p).unwrap();
        assert!(serde_json::from_slice::<History>(&raw).is_ok(), "the file on disk is one whole write");
        let left: Vec<_> = fs::read_dir(&d).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).filter(|n| n.ends_with(".tmp")).collect();
        assert!(left.is_empty(), "no temp files stay behind: {left:?}");
        let _ = fs::remove_dir_all(d);
    }

    #[test]
    fn profile_names_are_sanitised() {
        let p = profile_dir("..\\..\\evil");
        assert!(p.ends_with("evil"));
        assert!(!p.to_string_lossy().contains(".."));
    }
}

#[cfg(test)]
mod compat_tests {
    use super::*;
    use std::fs;

    #[test]
    fn old_state_files_load_with_new_defaults() {
        let d = std::env::temp_dir().join(format!("lens-browser-compat-{}", std::process::id()));
        let _ = fs::create_dir_all(&d);
        let p = d.join("state.json");
        // A v1 file written before appearance/AI settings and bookmark folders existed.
        fs::write(&p, br#"{"version":1,"spaces":[{"id":"s1","name":"Personal","profile":"space-s1"}],"folders":[],"tabs":[],
            "activeSpace":"s1","bookmarks":[{"id":"b2","url":"https://a.test","title":"A","createdMs":1}],
            "settings":{"sleepAfterMin":15,"maxLiveTabs":6,"searchUrl":"https://duckduckgo.com/?q={q}","blockTrackers":true,"lensContextMenu":true,"defaultZoom":1.0},"nextId":3}"#).unwrap();
        let s = load_state_from(&p);
        assert!(s.settings.ai.enabled);
        assert_eq!(s.settings.appearance.dither, 40);
        assert_eq!(s.bookmarks[0].folder, None);
        let _ = fs::remove_dir_all(d);
    }
}
