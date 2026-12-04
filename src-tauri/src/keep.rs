//! Keep: how Lens stores a person's choices so they follow them everywhere (docs/plans/follow-through.md).
//!
//! Every settings file beside `config.json` (`wallpaper.json`, `music.json`, `magic.json`, ...)
//! loads and saves through here, so a choice survives:
//!
//! * **restarts and crashes**: written beside the file and renamed over it, so a crash mid-write
//!   leaves the old file, never half a file;
//! * **updates**: fields the file lacks take their defaults, and one value this version can't use
//!   resets only that value (the per-setting repair `config.json` uses), never the whole file;
//! * **going back to an older Lens** (stable after a dev build, or a rollback): fields this build
//!   doesn't know are kept on save instead of dropped, so the newer Lens finds them again;
//! * **two parts of Lens sharing one file**: each keeps the other's fields (`magic.json` is
//!   written by both Magic's gesture settings and its routines and skills);
//! * **a damaged file**: it is copied aside (`<name>.unreadable-<ms>`) before defaults are used,
//!   so nothing the person made is thrown away.
//!
//! What counts as "a field this build doesn't know": a key missing from the type's default value.
//! Objects whose default is empty (maps such as `perScreen`, free-form blobs such as
//! `sceneOptions`) belong wholly to the value being saved, so an entry the person removed stays
//! removed.

use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;
use std::path::Path;
use std::sync::Mutex;

/// One writer at a time, so two saves never share a temporary file or interleave read-merge-write.
static WRITING: Mutex<()> = Mutex::new(());

/// Loads `path` as `T`. Never fails: a missing file is `T::default()`; a file with a value this
/// build can't use keeps everything else; a file that isn't JSON is copied aside first.
pub fn load<T: DeserializeOwned + Serialize + Default>(path: &Path) -> T {
    let Ok(text) = std::fs::read(path) else {
        return T::default();
    };
    let doc = match serde_json::from_slice::<Value>(&text) {
        Ok(doc) => doc,
        Err(e) => {
            keep_aside(path);
            eprintln!("[Lens Keep] {} is not readable ({e}); kept a copy, using defaults.", name(path));
            return T::default();
        }
    };
    if let Ok(v) = serde_json::from_value::<T>(doc.clone()) {
        return v;
    }
    let defaults = serde_json::to_value(T::default()).unwrap_or(Value::Null);
    match crate::failsafe::config_check::load_repaired::<T>(doc, &defaults) {
        Some(r) => {
            keep_aside(path);
            eprintln!("[Lens Keep] {} had values Lens could not use; kept a copy and reset only: {}.", name(path), r.reset.join(", "));
            r.config
        }
        None => {
            keep_aside(path);
            eprintln!("[Lens Keep] {} could not be repaired; kept a copy, using defaults.", name(path));
            T::default()
        }
    }
}

/// Saves `value` to `path`, keeping fields on disk this build doesn't know, atomically.
pub fn save<T: Serialize + Default>(path: &Path, value: &T) -> Result<(), String> {
    let mut doc = serde_json::to_value(value).map_err(|e| e.to_string())?;
    let schema = serde_json::to_value(T::default()).unwrap_or(Value::Null);
    let _one = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(old) = std::fs::read(path).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) {
        keep_unknown(&mut doc, &old, &schema);
    }
    let bytes = serde_json::to_vec_pretty(&doc).map_err(|e| e.to_string())?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    crate::win_backup::write_atomic(path, &bytes)
}

/// Copies into `new` every key of `old` that `schema` (the type's default value) doesn't know,
/// recursing into nested settings sections. Pure; see the module docs for the rule.
pub fn keep_unknown(new: &mut Value, old: &Value, schema: &Value) {
    let (Some(n), Some(o), Some(s)) = (new.as_object_mut(), old.as_object(), schema.as_object()) else {
        return;
    };
    if s.is_empty() {
        // A map or a free-form blob: the new value owns it whole.
        return;
    }
    for (k, ov) in o {
        match (s.get(k), n.get_mut(k)) {
            // Unknown to this build: keep it as the newer Lens wrote it.
            (None, None) => {
                n.insert(k.clone(), ov.clone());
            }
            // A known section: the same rule one level down.
            (Some(sv), Some(nv)) if sv.is_object() => keep_unknown(nv, ov, sv),
            _ => {}
        }
    }
}

fn name(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
}

/// Once per file per run, so a file that keeps needing a repair doesn't fill the folder.
fn keep_aside(path: &Path) {
    static DONE: Mutex<Vec<std::path::PathBuf>> = Mutex::new(Vec::new());
    {
        let mut done = DONE.lock().unwrap_or_else(|e| e.into_inner());
        if done.iter().any(|p| p == path) {
            return;
        }
        done.push(path.to_path_buf());
    }
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    let mut copy = path.as_os_str().to_owned();
    copy.push(format!(".unreadable-{ms}"));
    let _ = std::fs::copy(path, copy);
}

#[cfg(test)]
#[path = "tests/keep.rs"]
mod keep_tests;
