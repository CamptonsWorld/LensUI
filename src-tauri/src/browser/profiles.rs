//! What is left on disk when a space is removed: its folder under `browser\profiles\` with its
//! cookies, sign-ins and cache.
//!
//! * `retire` marks the folder. The engine still has files open there, so nothing is deleted yet.
//! * `sweep_removed` deletes marked folders: on the 30 s pass while Lens Browser is open
//!   (`host::start_maintenance`), so also after the next start, until each one is gone.
//! * `first_free_id` keeps ids moving forward past every folder on disk, so a new space never
//!   opens on an old space's sign-ins, not even after `state.json` was lost or restored.
//!
//! Only folders Lens marked itself are ever deleted; one a space uses again is kept.

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

use super::model::BrowserState;
use super::store;

/// The file that marks a folder as a removed space's.
const REMOVED: &str = "lens-space-removed";

/// Something may be marked. True at the start: the last run may have left some.
static PENDING: AtomicBool = AtomicBool::new(true);

pub fn root() -> PathBuf {
    store::dir().join("profiles")
}

/// The folder of every space there is now.
pub fn folders(state: &BrowserState) -> Vec<PathBuf> {
    state.spaces.iter().map(|s| store::profile_dir(&s.profile)).collect()
}

/// Marks the folders in `before` that no space uses any more (after a space was removed).
pub fn retire(before: &[PathBuf], state: &BrowserState) {
    if mark(before, &folders(state)) > 0 {
        PENDING.store(true, Ordering::Relaxed);
    }
}

/// Marks each folder in `before` that isn't in `now`. A space that was never opened has none.
fn mark(before: &[PathBuf], now: &[PathBuf]) -> usize {
    before.iter().filter(|d| !now.contains(d) && d.is_dir()).filter(|d| fs::write(d.join(REMOVED), b"").is_ok()).count()
}

/// Deletes the marked folders the engine has let go of. Cheap when there are none.
pub fn sweep_removed() {
    if PENDING.swap(false, Ordering::Relaxed) {
        let keep = folders(&super::host::rt().state);
        if sweep(&root(), &keep) > 0 {
            PENDING.store(true, Ordering::Relaxed);
        }
    }
}

/// Deletes every marked folder in `root`, except those in `keep` (a restored space uses it again:
/// its mark goes instead). Returns how many are still there.
fn sweep(root: &Path, keep: &[PathBuf]) -> usize {
    let Ok(rd) = fs::read_dir(root) else { return 0 };
    let marked: Vec<PathBuf> = rd.flatten().map(|e| e.path()).filter(|p| p.join(REMOVED).is_file()).collect();
    let mut left = 0;
    for dir in marked {
        if keep.contains(&dir) {
            let _ = fs::remove_file(dir.join(REMOVED));
        } else if !delete_folder(&dir) {
            left += 1;
        }
    }
    left
}

/// Deletes one marked folder, its mark last: while the engine still holds a file, the mark stays
/// and the next pass goes on.
fn delete_folder(dir: &Path) -> bool {
    let Ok(rd) = fs::read_dir(dir) else { return false };
    let mut clean = true;
    for e in rd.flatten().filter(|e| e.file_name() != REMOVED) {
        let is_dir = e.file_type().is_ok_and(|t| t.is_dir());
        let done = if is_dir { fs::remove_dir_all(e.path()) } else { fs::remove_file(e.path()) };
        clean &= done.is_ok();
    }
    clean && fs::remove_file(dir.join(REMOVED)).is_ok() && fs::remove_dir(dir).is_ok()
}

/// The first id number no space folder has (`space-s7` → 8). 1 when there are none.
pub fn first_free_id(root: &Path) -> u64 {
    let Ok(rd) = fs::read_dir(root) else { return 1 };
    let last = rd.flatten().filter_map(|e| e.file_name().to_str()?.strip_prefix("space-s")?.parse::<u64>().ok()).max();
    last.map_or(1, |n| n.saturating_add(1))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lens-browser-spaces-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&d);
        fs::create_dir_all(&d).unwrap();
        d
    }

    fn space(root: &Path, name: &str, marked: bool) -> PathBuf {
        let d = root.join(name);
        fs::create_dir_all(d.join("EBWebView").join("Default")).unwrap();
        fs::write(d.join("EBWebView").join("Default").join("Cookies"), b"x").unwrap();
        if marked {
            fs::write(d.join(REMOVED), b"").unwrap();
        }
        d
    }

    #[test]
    fn only_marked_folders_no_space_uses_are_deleted() {
        let root = scratch("sweep");
        let gone = space(&root, "space-s2", true);
        let open = space(&root, "space-s1", false);
        let back = space(&root, "space-s3", true);
        assert_eq!(sweep(&root, &[open.clone(), back.clone()]), 0);
        assert!(!gone.exists());
        assert!(open.join("EBWebView").is_dir(), "never marked, never touched");
        assert!(back.join("EBWebView").is_dir() && !back.join(REMOVED).exists(), "in use again: kept, mark gone");
        // Nothing marked, or no folder at all.
        assert_eq!(sweep(&root, &[]), 0);
        assert!(open.exists() && back.exists());
        assert_eq!(sweep(&root.join("missing"), &[]), 0);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn removing_a_space_marks_its_folder_only() {
        let mut s = BrowserState::default();
        let work = s.add_space("Work");
        let before = folders(&s);
        s.remove_space(&work).unwrap();
        let now = folders(&s);
        assert_eq!((before.len(), &now[..]), (2, &before[..1]), "each space has a folder of its own");

        let root = scratch("mark");
        let stays = space(&root, "space-s1", false);
        let goes = space(&root, "space-s2", false);
        let unopened = root.join("space-s3");
        assert_eq!(mark(&[stays.clone(), goes.clone(), unopened.clone()], &[stays.clone()]), 1);
        assert!(!stays.join(REMOVED).exists() && goes.join(REMOVED).is_file() && !unopened.exists());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn a_new_space_never_takes_an_old_spaces_id() {
        let root = scratch("ids");
        assert_eq!(first_free_id(&root), 1);
        assert_eq!(first_free_id(&root.join("missing")), 1);
        for name in ["space-s1", "space-s12", "space-s3", "default", "space-sx"] {
            fs::create_dir_all(root.join(name)).unwrap();
        }
        assert_eq!(first_free_id(&root), 13);
        let _ = fs::remove_dir_all(root);
    }
}
