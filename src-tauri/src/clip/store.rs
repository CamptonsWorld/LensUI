//! Sealed JSON files under `%APPDATA%\LensUI\<sub>` (clip history, shelves).
//!
//! What a person keeps (clips, the Shelf, packs, snips) goes through [`load_kept`] / [`save_kept`]:
//! `keep::file`'s rule, with a sealed last good copy written with every save, so a clip the person
//! deletes is gone from both files. Sign-ins use [`load_sealed`] / [`save_sealed`]: no copy, so
//! disconnecting leaves nothing behind.

use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::Serialize;

use super::seal::{self, Sealer};
use crate::keep::file::{self, Copies, Loaded, Parsed, Rule};

pub fn data_dir(sub: &str) -> PathBuf {
    crate::config::config_dir().join(sub)
}

fn sealed_bytes<T: Serialize>(sealer: &dyn Sealer, value: &T) -> Result<Vec<u8>, String> {
    seal::seal(sealer, &serde_json::to_vec(value).map_err(|e| e.to_string())?)
}

fn opened<T: DeserializeOwned>(sealer: &dyn Sealer, data: &[u8]) -> Result<T, String> {
    serde_json::from_slice(&seal::open(sealer, data)?).map_err(|e| e.to_string())
}

pub fn save_sealed<T: Serialize>(sealer: &dyn Sealer, path: &Path, value: &T) -> Result<(), String> {
    let sealed = sealed_bytes(sealer, value)?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    crate::win_backup::write_atomic(path, &sealed)
}

/// `Ok(None)` when the file does not exist. A file that cannot be opened (another user, corrupt)
/// is an error.
pub fn load_sealed<T: DeserializeOwned>(sealer: &dyn Sealer, path: &Path) -> Result<Option<T>, String> {
    match file::read_patiently(path, file::LOAD_TRIES) {
        Ok(data) => opened(sealer, &data).map(Some),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn kept(what: Option<&'static str>) -> Rule {
    Rule { copies: Copies::Same, what }
}

/// `None` when there is nothing to start from: no file yet, or one that can't be used (it stays,
/// or is set aside, by `keep::file`'s rule). `what` is what the person calls it.
pub fn load_kept<T: DeserializeOwned>(sealer: &dyn Sealer, path: &Path, what: &'static str) -> Option<T> {
    match file::load(path, kept(Some(what)), |data| opened(sealer, data).map(Parsed::Good)) {
        Loaded::Value(v) => Some(v),
        _ => None,
    }
}

pub fn save_kept<T: Serialize>(sealer: &dyn Sealer, path: &Path, value: &T) -> Result<(), String> {
    file::save(path, kept(None), &sealed_bytes(sealer, value)?)
}

/// Deletes a file Lens owns together with its last good copy and anything set aside from it.
pub fn remove_kept(path: &Path) -> Result<(), String> {
    if !path.starts_with(crate::config::config_dir()) {
        return Err("refusing to delete outside the Lens data folder".into());
    }
    file::forget(path).map_err(|e| e.to_string())
}

/// Deletes a file Lens owns (inside `%APPDATA%\LensUI`) — used by "Clear all".
pub fn remove_owned(path: &Path) -> Result<(), String> {
    let root = crate::config::config_dir();
    if !path.starts_with(&root) {
        return Err("refusing to delete outside the Lens data folder".into());
    }
    match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clip::seal::PlainSealer;
    use std::fs;

    #[test]
    fn save_load_round_trip_and_missing() {
        let path = data_dir("clip-test").join("rt.bin");
        let _ = fs::remove_file(&path);
        assert_eq!(load_sealed::<Vec<u32>>(&PlainSealer, &path).unwrap(), None);
        save_sealed(&PlainSealer, &path, &vec![1u32, 2, 3]).unwrap();
        assert_eq!(load_sealed::<Vec<u32>>(&PlainSealer, &path).unwrap(), Some(vec![1, 2, 3]));
        remove_owned(&path).unwrap();
        assert!(!path.exists());
    }

    /// A folder of its own under the test data folder, empty.
    fn scratch(name: &str) -> PathBuf {
        let dir = data_dir("clip-test").join(name);
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn names(dir: &Path) -> Vec<String> {
        fs::read_dir(dir).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect()
    }

    #[test]
    fn a_corrupt_file_is_an_error_and_sign_ins_keep_no_copy() {
        let dir = scratch("sign-in");
        let path = dir.join("bad.bin");
        save_sealed(&PlainSealer, &path, &vec![1u32]).unwrap();
        assert_eq!(names(&dir), vec!["bad.bin"]);
        fs::write(&path, b"garbage").unwrap();
        assert!(load_sealed::<Vec<u32>>(&PlainSealer, &path).is_err());
        assert_eq!(names(&dir), vec!["bad.bin"]);
    }

    #[test]
    fn a_corrupt_history_comes_back_from_its_copy() {
        let dir = scratch("kept");
        let path = dir.join("history.bin");
        save_kept(&PlainSealer, &path, &vec![1u32, 2]).unwrap();
        fs::write(&path, b"garbage").unwrap();
        assert_eq!(load_kept::<Vec<u32>>(&PlainSealer, &path, "a test list"), Some(vec![1, 2]));
        assert!(names(&dir).iter().any(|n| n.starts_with("history.bin.unreadable-")));
        // Both gone bad: empty, and both corrupt files are still there, each under its own name.
        fs::write(&path, b"garbage too").unwrap();
        fs::write(dir.join("history.bin.bak"), b"garbage too").unwrap();
        assert_eq!(load_kept::<Vec<u32>>(&PlainSealer, &path, "a test list"), None);
        assert_eq!(names(&dir).iter().filter(|n| n.starts_with("history.bin.unreadable-")).count(), 2);
        // "Clear all" leaves nothing.
        remove_kept(&path).unwrap();
        assert!(names(&dir).is_empty(), "{:?}", names(&dir));
    }

    #[test]
    fn what_is_deleted_leaves_the_copy_with_the_same_save() {
        let dir = scratch("deleted");
        let path = dir.join("history.bin");
        save_kept(&PlainSealer, &path, &vec!["one", "two"]).unwrap();
        save_kept(&PlainSealer, &path, &vec!["one"]).unwrap();
        for n in names(&dir) {
            assert!(!String::from_utf8_lossy(&fs::read(dir.join(&n)).unwrap()).contains("two"), "{n}");
        }
    }

    #[test]
    fn refuses_to_delete_outside_data_dir() {
        assert!(remove_owned(Path::new("/etc/hosts")).is_err());
        assert!(remove_kept(Path::new("/etc/hosts")).is_err());
    }
}
