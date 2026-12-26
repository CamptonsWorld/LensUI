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
//! * **a damaged file**: it is set aside (`<name>.unreadable-<ms>`) and the last good copy
//!   (`<name>.bak`) is used, so nothing the person made is thrown away;
//! * **a file another program holds**: it is tried again for about a second, and a save never goes
//!   over content Lens hasn't read ([`file`] has the whole rule, shared by every store).
//!
//! What counts as "a field this build doesn't know": a key missing from the type's default value.
//! Objects whose default is empty (maps such as `perScreen`, free-form blobs such as
//! `sceneOptions`) belong wholly to the value being saved, so an entry the person removed stays
//! removed.

pub mod file;

use file::{Copies, Parsed, Rule};
use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::Value;
use std::path::Path;
use std::sync::Mutex;

const SETTINGS: Rule = Rule { copies: Copies::Earlier, what: Some("some of your settings") };

/// One writer at a time, so two saves never interleave read-merge-write.
static WRITING: Mutex<()> = Mutex::new(());

/// Loads `path` as `T`. Never fails: a missing file is `T::default()`; a file with a value this
/// build can't use keeps everything else; a file that can't be read or isn't JSON gives the last
/// good copy.
pub fn load<T: DeserializeOwned + Serialize + Default>(path: &Path) -> T {
    file::load(path, SETTINGS, parse::<T>).or_default()
}

/// `bytes` as `T`, resetting only the values this build can't use.
pub fn parse<T: DeserializeOwned + Serialize + Default>(bytes: &[u8]) -> Result<Parsed<T>, String> {
    let doc = serde_json::from_slice::<Value>(bytes).map_err(|e| e.to_string())?;
    if let Ok(v) = serde_json::from_value::<T>(doc.clone()) {
        return Ok(Parsed::Good(v));
    }
    let defaults = serde_json::to_value(T::default()).unwrap_or(Value::Null);
    match crate::failsafe::config_check::load_repaired::<T>(doc, &defaults) {
        Some(r) => Ok(Parsed::Repaired(r.config, r.reset)),
        None => Err("it holds no settings this Lens can use".into()),
    }
}

/// Saves `value` to `path`, keeping fields on disk this build doesn't know, atomically.
pub fn save<T: Serialize + Default>(path: &Path, value: &T) -> Result<(), String> {
    let mut doc = serde_json::to_value(value).map_err(|e| e.to_string())?;
    let schema = serde_json::to_value(T::default()).unwrap_or(Value::Null);
    let _one = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(old) = file::read_before_save(path)?.and_then(|b| serde_json::from_slice::<Value>(&b).ok()) {
        keep_unknown(&mut doc, &old, &schema);
    }
    let bytes = serde_json::to_vec_pretty(&doc).map_err(|e| e.to_string())?;
    file::save(path, SETTINGS, &bytes)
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

#[cfg(test)]
#[path = "tests/keep.rs"]
mod keep_tests;
