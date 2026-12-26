//! Settings backup / restore (`.lensbackup`) and versioned config migration.
//!
//! A backup is one JSON document holding an allow-list of files from %APPDATA%\LensUI:
//!   config.json, the settings files beside it ([`STORES`]), AGENTS.md, themes/*.lenstheme,
//!   cursors, checklist results, the Do Not Disturb flag, and (only when asked)
//!   training/macros.json + training/dpo_pairs.jsonl.
//! Never included: agents.json (MCP/agent registry, may hold API keys), anything sealed for this
//! Windows account (`secrets/`, `*.bin`, the Shelf, clipboard history), what the person allowed on
//! this PC (`control/`, plug-ins, which of their own tabs Lens reads for Feeds), histories, logs,
//! pictures and Lens Browser's data. A widget keeps the sites approved for it. Voice and
//! Buddy say themselves what of theirs belongs to this PC (`for_backup`, `from_backup`). The test
//! `every_file_lens_keeps_is_decided` names each one. What goes in is also scrubbed of keys, tokens
//! and passwords, and secret-looking keys in a backup are never read back in.
//!
//! Everything here is plain std + serde_json and takes the data directory as an argument, so it can
//! be unit-tested on any OS. The Tauri commands in lib.rs pass `config::config_dir()`.

use crate::buddy::keep::{self as buddy, BuddyKeep};
use crate::voice::config::{self as voice, VoiceConfig};
use serde::de::DeserializeOwned;
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

/// Bump when a migration step is added to `MIGRATIONS`.
pub const CURRENT_CONFIG_VERSION: u32 = 6;
pub const BACKUP_FORMAT: u32 = 1;
pub const BACKUP_EXT: &str = "lensbackup";
const MAX_BACKUP_BYTES: usize = 32 * 1024 * 1024;
/// Largest settings file beside config.json that goes into a backup.
const MAX_STORE_BYTES: u64 = 1024 * 1024;
const MAX_TRAINING_TEXT_BYTES: usize = 8 * 1024 * 1024;

// ---------------------------------------------------------------- config migration

/// One migration step: upgrades a config document from version `from` to `from + 1`.
type Step = fn(&mut Map<String, Value>);

/// MIGRATIONS[i] upgrades version (i + 1) to (i + 2). Configs written before versioning existed
/// have no `configVersion` and count as version 1.
const MIGRATIONS: &[Step] = &[migrate_v1_to_v2, migrate_v2_to_v3, migrate_v3_to_v4, migrate_v4_to_v5, migrate_v5_to_v6];

/// v1 -> v2: introduce `configVersion`; clamp values to the ranges AGENTS.md guarantees
/// (opacity 40–100 %, roundness 0–20 px); repair an invalid accent; "" monitor -> "primary".
fn migrate_v1_to_v2(cfg: &mut Map<String, Value>) {
    if let Some(Value::Object(theme)) = cfg.get_mut("theme") {
        clamp_number(theme, "glassOpacity", 0.4, 1.0);
        clamp_number(theme, "borderRadius", 0.0, 20.0);
        clamp_number(theme, "accentTintStrength", 0.0, 0.5);
        let valid = theme
            .get("customAccent")
            .and_then(Value::as_str)
            .map(is_hex_color)
            .unwrap_or(false);
        if !valid && theme.contains_key("customAccent") {
            theme.insert("customAccent".into(), json!("#FAFAFA"));
        }
        // Older builds stored the master-theme card ids as presets.
        if let Some(Value::String(p)) = theme.get_mut("preset") {
            if p == "stealth" {
                *p = "graphite".into();
            } else if p == "midnight-neon" {
                *p = "midnight".into();
            }
        }
    }
    if let Some(Value::Object(func)) = cfg.get_mut("func") {
        if func.get("targetMonitor").and_then(Value::as_str) == Some("") {
            func.insert("targetMonitor".into(), json!("primary"));
        }
    }
}

/// v2 -> v3: hovering a running app on the Dock shows its windows, like the Windows taskbar.
/// Live previews used to default to off, so every saved config has `false` without anyone having
/// chosen it; turn them on once. Turning them off again afterwards sticks.
fn migrate_v2_to_v3(cfg: &mut Map<String, Value>) {
    if let Some(Value::Object(dock)) = cfg.get_mut("dock") {
        dock.insert("livePreviews".into(), json!(true));
    }
}

/// v3 -> v4: one switch for the Top Bar. It used to show only when `topBar.enabled` AND
/// `dock.showTopBar` were both on, so a config (or an agent, or an import) that set just one of
/// them left Settings showing a switch that did not match the screen. `topBar.enabled` is now the
/// only flag; the old one is folded into it (off if either was off) and dropped.
fn migrate_v3_to_v4(cfg: &mut Map<String, Value>) {
    fold_legacy_top_bar_flag(cfg);
}

/// v4 -> v5: the Dock and Top Bar come to whichever display the pointer is pushed into ("Every
/// display", `cursor`) by default. Every saved config has "primary" (or "") without anyone having
/// chosen it, so it moves to the new default once; a specific display stays, and choosing "Main
/// display" again afterwards sticks.
fn migrate_v4_to_v5(cfg: &mut Map<String, Value>) {
    if let Some(Value::Object(func)) = cfg.get_mut("func") {
        let t = func.get("targetMonitor").and_then(Value::as_str).map(str::trim).unwrap_or("");
        if t.is_empty() || t.eq_ignore_ascii_case("primary") {
            func.insert("targetMonitor".into(), json!("cursor"));
        }
    }
}

/// v5 -> v6: Lens Browser gets its Dock pin (DESIGN.md §3.8), first in the row, so people who
/// installed Lens before it was pinned by default can find it too. Runs once: a pin the person
/// removes later stays removed. A Dock that already has it (any spelling) is left alone, and a
/// document without a usable `dock.pinnedApps` list is left for the defaults to fill.
fn migrate_v5_to_v6(cfg: &mut Map<String, Value>) {
    let Some(Value::Object(dock)) = cfg.get_mut("dock") else { return };
    let Some(Value::Array(pins)) = dock.get_mut("pinnedApps") else { return };
    let has = pins.iter().any(|p| {
        p.get("path").and_then(Value::as_str).is_some_and(crate::coreapps::is_browser_pin)
    });
    if !has {
        pins.insert(
            0,
            json!({
                "id": crate::coreapps::BROWSER_PIN_ID,
                "name": crate::coreapps::BROWSER_PIN_NAME,
                "path": crate::coreapps::BROWSER_PIN,
                "iconHint": null
            }),
        );
    }
}

/// Folds a `dock.showTopBar` left in a document into `topBar.enabled` and removes it. Runs on
/// every load, not only as the v4 step: a hand-edited file, an older backup or a tool that still
/// writes the old key must not bring the second flag back. Returns true when the document changed.
///
/// The bar was visible only when both flags were on, so `false` in the old key turns the bar off
/// and `true` changes nothing (it never could turn the bar on by itself).
pub fn fold_legacy_top_bar_flag(cfg: &mut Map<String, Value>) -> bool {
    let Some(Value::Object(dock)) = cfg.get_mut("dock") else {
        return false;
    };
    let Some(old) = dock.remove("showTopBar") else {
        return false;
    };
    if old.as_bool() == Some(false) {
        match cfg.get_mut("topBar") {
            Some(Value::Object(top_bar)) => {
                top_bar.insert("enabled".into(), json!(false));
            }
            // No (usable) Top Bar section: write just the flag; the other fields take their
            // defaults when the section is read (`TopBarConfig` is `serde(default)`).
            _ => {
                cfg.insert("topBar".into(), json!({ "enabled": false }));
            }
        }
    }
    true
}

fn clamp_number(obj: &mut Map<String, Value>, key: &str, lo: f64, hi: f64) {
    if let Some(n) = obj.get(key).and_then(Value::as_f64) {
        let c = n.clamp(lo, hi);
        if c != n {
            let is_int = obj.get(key).map(|v| v.is_u64() || v.is_i64()).unwrap_or(false);
            obj.insert(
                key.into(),
                if is_int { json!(c.round() as i64) } else { json!(c) },
            );
        }
    }
}

/// ASCII-only check, so it can never split a multi-byte character the way `&s[0..2]` would.
pub fn is_hex_color(s: &str) -> bool {
    let c = s.trim().trim_start_matches('#');
    c.len() == 6 && c.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Version a config document claims (missing = 1).
pub fn config_version_of(v: &Value) -> u32 {
    v.get("configVersion")
        .and_then(Value::as_u64)
        .map(|n| n.min(u32::MAX as u64) as u32)
        .unwrap_or(1)
        .max(1)
}

/// Runs every pending step. Returns the upgraded document and the version it started at.
/// A config from a NEWER Lens is returned unchanged with an error, so it is never downgraded.
pub fn migrate_config_value(mut v: Value) -> Result<(Value, u32), String> {
    let from = config_version_of(&v);
    if from > CURRENT_CONFIG_VERSION {
        return Err(format!(
            "This config was written by a newer Lens (config version {}; this build understands {}).",
            from, CURRENT_CONFIG_VERSION
        ));
    }
    let obj = v
        .as_object_mut()
        .ok_or_else(|| "config.json is not a JSON object.".to_string())?;
    for version in from..CURRENT_CONFIG_VERSION {
        let step = MIGRATIONS
            .get((version - 1) as usize)
            .ok_or_else(|| format!("No migration from config version {}.", version))?;
        step(obj);
    }
    // Also for documents already at the current version (see the function's doc).
    fold_legacy_top_bar_flag(obj);
    obj.insert("configVersion".into(), json!(CURRENT_CONFIG_VERSION));
    Ok((v, from))
}

// ---------------------------------------------------------------- secrets

/// True for object keys that commonly hold credentials. Deliberately does NOT match plain "key"
/// (paletteHotkey, keyboard ids) — only the specific credential words. `max_tokens` is how long an
/// answer may be, not a credential.
pub fn is_secret_key(key: &str) -> bool {
    let k = key.to_ascii_lowercase().replace(['-', '_', ' '], "").replace("maxtokens", "");
    [
        "apikey", "token", "secret", "password", "passwd", "bearer", "authorization",
        "credential", "privatekey", "clientsecret", "cookie",
    ]
    .iter()
    .any(|w| k.contains(w))
}

/// `text` without the keys, tokens and passwords written inside it: well-known key shapes, `Bearer
/// ...`, `token=...`, `password: ...` and the sign-in part of a web address. None when it holds
/// none; everything else stays as the person wrote it.
pub fn clean_text(text: &str) -> Option<String> {
    let out = drop_assigned(&drop_sign_in(&crate::tester::redact_token_prefixes(text)));
    (out != text).then_some(out)
}

/// `https://name:password@host/` -> `https://host/`.
fn drop_sign_in(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find("://") {
        let (head, tail) = rest.split_at(i + 3);
        out.push_str(head);
        let end = tail
            .find(|c: char| c.is_whitespace() || matches!(c, '/' | '?' | '#' | '"' | '\'' | '\\'))
            .unwrap_or(tail.len());
        rest = match tail[..end].rfind('@') {
            Some(at) if tail[..at].contains(':') => &tail[at + 1..],
            _ => tail,
        };
    }
    out.push_str(rest);
    out
}

/// Whether the text right before a `=` or `:` names a credential ("token", "API key", `?key`).
fn names_secret(before: &str) -> bool {
    let b = before.trim_end_matches([' ', '"', '\'']);
    let name = b.rsplit(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '_' | '-'))).next().unwrap_or("");
    let lead = &b[..b.len() - name.len()];
    let short = name.to_ascii_lowercase();
    is_secret_key(name)
        || (lead.ends_with(['?', '&']) && matches!(short.as_str(), "key" | "sig" | "signature" | "auth" | "pwd" | "pass"))
        || (short == "key" && lead.trim_end().to_ascii_lowercase().ends_with("api"))
}

/// Takes the value out of every `name=value` and `name: value` whose name is a credential's.
fn drop_assigned(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find(['=', ':']) {
        let (before, value) = (&rest[..i], &rest[i + 1..]);
        out.push_str(&rest[..=i]);
        let start = value.len() - value.trim_start_matches([' ', '"', '\'']).len();
        let word = &value[start..];
        let len = word
            .find(|c: char| c.is_whitespace() || matches!(c, '&' | '"' | '\'' | ',' | ';' | '\\' | '#' | ')'))
            .unwrap_or(word.len());
        // After a colon people also write sentences ("Token: ask me first"), so there it has to
        // look like a value.
        let is_value = match rest.as_bytes()[i] {
            b'=' => len > 0,
            _ => len >= 6 && word[..len].bytes().any(|b| b.is_ascii_digit()),
        };
        if is_value && names_secret(before) {
            out.push_str(&value[..start]);
            out.push_str(crate::tester::REDACTED);
            rest = &word[len..];
        } else {
            rest = value;
        }
    }
    out.push_str(rest);
    out
}

/// What a backup may hold of `v`: no secret-looking keys anywhere in the tree, and no secrets
/// written inside its texts ([`clean_text`]). Returns how many were removed.
pub fn scrub_secrets(v: &mut Value) -> usize {
    drop_secret_keys(v) + clean_texts(v)
}

fn clean_texts(v: &mut Value) -> usize {
    match v {
        Value::String(text) => match clean_text(text) {
            Some(clean) => {
                *text = clean;
                1
            }
            None => 0,
        },
        Value::Array(items) => items.iter_mut().map(clean_texts).sum(),
        Value::Object(map) => map.values_mut().map(clean_texts).sum(),
        _ => 0,
    }
}

/// Removes secret-looking keys anywhere in the tree. Returns how many were removed.
fn drop_secret_keys(v: &mut Value) -> usize {
    match v {
        Value::Object(map) => {
            let doomed: Vec<String> = map.keys().filter(|k| is_secret_key(k)).cloned().collect();
            let mut n = doomed.len();
            for k in doomed {
                map.remove(&k);
            }
            for child in map.values_mut() {
                n += drop_secret_keys(child);
            }
            n
        }
        Value::Array(items) => items.iter_mut().map(drop_secret_keys).sum(),
        _ => 0,
    }
}

// ---------------------------------------------------------------- what a backup holds

/// A settings file beside `config.json` that travels in a backup.
struct Store {
    /// Path inside the data folder, with "/". Also its name in the backup.
    path: &'static str,
    /// The file is a JSON list; every other one is an object.
    list: bool,
    /// Fields that only mean something on the PC they were set on: a folder, a microphone, a link
    /// whose sign-in is sealed there. They stay out of the backup, and a restore keeps this PC's.
    /// One inside another is named with a dot ("settings.folders").
    local: &'static [&'static str],
    /// The rows of a list for which that is so.
    local_rows: Option<fn(&Value) -> bool>,
}

const fn list(path: &'static str, local_rows: Option<fn(&Value) -> bool>) -> Store {
    Store { path, list: true, local: &[], local_rows }
}

const fn object(path: &'static str, local: &'static [&'static str]) -> Store {
    Store { path, list: false, local, local_rows: None }
}

impl Store {
    /// Takes this PC's own parts out of `v`, for a backup.
    fn without_local(&self, v: &mut Value) {
        for name in self.local {
            take_field(v, name);
        }
        if let (Some(own), Some(rows)) = (self.local_rows, v.as_array_mut()) {
            rows.retain(|r| !own(r));
        }
    }

    /// Gives `new`, from a backup, the parts of `current` that belong to this PC.
    fn with_local(&self, new: &mut Value, current: &Value) {
        self.without_local(new);
        for name in self.local {
            if let Some(v) = current.pointer(&format!("/{}", name.replace('.', "/"))) {
                put_field(new, name, v.clone());
            }
        }
        if let (Some(own), Some(rows), Some(here)) = (self.local_rows, new.as_array_mut(), current.as_array()) {
            rows.extend(here.iter().filter(|r| own(r)).cloned());
        }
    }
}

/// Removes the field called `name`, with a dot for one inside another.
fn take_field(v: &mut Value, name: &str) {
    let (inside, last) = name.rsplit_once('.').unwrap_or(("", name));
    let parent = if inside.is_empty() { Some(v) } else { v.pointer_mut(&format!("/{}", inside.replace('.', "/"))) };
    if let Some(o) = parent.and_then(Value::as_object_mut) {
        o.remove(last);
    }
}

fn put_field(v: &mut Value, name: &str, value: Value) {
    let Some(o) = v.as_object_mut() else { return };
    match name.split_once('.') {
        Some((first, rest)) => put_field(o.entry(first).or_insert_with(|| json!({})), rest, value),
        None => {
            o.insert(name.into(), value);
        }
    }
}

/// A site Lens reads from the person's own open tabs for Feeds. Only the person switches that on,
/// for each site and on each PC (docs/FEEDS.md); `readers` in feeds/settings.json is the switch.
fn is_tab_reader(source: &Value) -> bool {
    source.get("id").and_then(Value::as_str).is_some_and(|id| id.starts_with("reader:"))
}

/// The settings files a backup holds besides `config.json`. Only plain settings: a file that is
/// sealed, grants something on this PC, records a change to Windows or is a history stays out.
/// One that Lens keeps in memory while it runs is read again after a restore
/// (`commands::backup::reload_restored`).
const STORES: &[Store] = &[
    list("window-rules.json", None),
    object("window-styling.json", &[]),
    object("wallpaper.json", &[]),
    object("wallpaper-library.json", &["settings.folders", "current", "history", "before"]),
    object("widgets.json", &[]),
    object("desktop-widgets.json", &[]),
    object("music.json", &["lyricsFolder"]),
    object("magic.json", &[]),
    list("commands.json", None),
    object("context-actions.json", &["usage"]),
    object("clipper.json", &["folders"]),
    object("clip/settings.json", &[]),
    object("clip/selection.json", &[]),
    object("snip/settings.json", &["saveDir", "recordMic"]),
    object("presence.json", &[]),
    object("night-light.json", &[]),
    object("feeds/settings.json", &["readers"]),
    list("feeds/sources.json", Some(is_tab_reader)),
    object("feeds/messages.json", &["beeper"]),
    object("apps/settings.json", &[]),
    object("guide/progress.json", &[]),
    object("updates.json", &["lastCheckMs"]),
];

/// The file as JSON. None when there is none; an error when it can't be read, is too large or
/// isn't the shape Lens writes.
fn read_store(path: &Path, list: bool) -> Result<Option<Value>, String> {
    match fs::metadata(path) {
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
        Ok(m) if m.len() > MAX_STORE_BYTES => return Err("too large".into()),
        Ok(_) => {}
    }
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    let v: Value = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    if (list && v.is_array()) || (!list && v.is_object()) {
        Ok(Some(v))
    } else {
        Err("not the shape Lens writes".into())
    }
}

/// Fills in the texts that differ from the file this PC has now only by a key the backup removed. A
/// restore on the same PC then never breaks a feed or a pin that worked.
fn keep_this_pcs(new: &mut Value, current: &Value) {
    let mut texts = HashMap::new();
    cleaned_texts(current, &mut texts);
    if !texts.is_empty() {
        refill(new, &texts);
    }
}

/// Every text in `v` that holds a secret, by what is left of it without the secret. None where two
/// different ones read the same without theirs.
fn cleaned_texts(v: &Value, out: &mut HashMap<String, Option<String>>) {
    match v {
        Value::String(s) => {
            if let Some(clean) = clean_text(s) {
                let kept = match out.get(&clean) {
                    Some(old) if old.as_ref() != Some(s) => None,
                    _ => Some(s.clone()),
                };
                out.insert(clean, kept);
            }
        }
        Value::Array(items) => items.iter().for_each(|i| cleaned_texts(i, out)),
        Value::Object(map) => map.values().for_each(|i| cleaned_texts(i, out)),
        _ => {}
    }
}

fn refill(v: &mut Value, texts: &HashMap<String, Option<String>>) {
    match v {
        Value::String(s) => {
            if let Some(Some(full)) = texts.get(s) {
                *s = full.clone();
            }
        }
        Value::Array(items) => items.iter_mut().for_each(|i| refill(i, texts)),
        Value::Object(map) => map.values_mut().for_each(|i| refill(i, texts)),
        _ => {}
    }
}

/// What a restore writes to `target`: the backup's value without secret-looking keys, with this
/// PC's own parts.
fn restored_json(target: &Path, mut value: Value, store: Option<&Store>) -> Result<Vec<u8>, String> {
    let here = read_json(target).unwrap_or(Value::Null);
    drop_secret_keys(&mut value);
    if let Some(s) = store {
        s.with_local(&mut value, &here);
    }
    keep_this_pcs(&mut value, &here);
    pretty(&value)
}

// ---------------------------------------------------------------- backup files

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Same rule as win_themes::sanitize_theme_name: letters, digits, space, '-', '_'; ≤ 60 chars.
fn safe_theme_stem(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_'))
        .take(60)
        .collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn read_json(path: &Path) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

/// One part of Lens's settings, if the file is there and can be read.
fn read_as<T: DeserializeOwned>(path: &Path) -> Option<T> {
    read_json(path).and_then(|v| serde_json::from_value(v).ok())
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BackupSummary {
    pub files: Vec<String>,
    /// Settings files that exist but couldn't go in (unreadable, damaged or too large).
    pub left_out: Vec<String>,
    pub secrets_removed: usize,
    pub includes_training: bool,
    pub config_version: u32,
}

/// Builds the backup document from `dir` (normally %APPDATA%\LensUI).
pub fn build_backup(dir: &Path, include_training: bool) -> Result<(Value, BackupSummary), String> {
    let mut files = Map::new();
    let mut left_out = Vec::new();
    let mut secrets_removed = 0usize;
    let mut config_version = CURRENT_CONFIG_VERSION;

    if let Some(cfg) = read_json(&dir.join("config.json")) {
        // A config from a newer Lens (after a dev build) goes in as it is, with its own version,
        // instead of failing the whole export (docs/plans/follow-through.md, L3).
        let (mut cfg, _) = if config_version_of(&cfg) > CURRENT_CONFIG_VERSION {
            (cfg.clone(), config_version_of(&cfg))
        } else {
            migrate_config_value(cfg)?
        };
        config_version = config_version_of(&cfg);
        secrets_removed += scrub_secrets(&mut cfg);
        files.insert("config.json".into(), cfg);
    } else if dir.join("config.json").is_file() {
        left_out.push("config.json".to_string());
    }
    for s in STORES {
        match read_store(&dir.join(s.path), s.list) {
            Ok(Some(mut v)) => {
                s.without_local(&mut v);
                secrets_removed += scrub_secrets(&mut v);
                files.insert(s.path.into(), v);
            }
            Ok(None) => {}
            Err(why) => {
                eprintln!("[Lens Backup] {} is not in this backup: {why}", s.path);
                left_out.push(s.path.to_string());
            }
        }
    }
    let voice = read_as::<VoiceConfig>(&dir.join(voice::FILE)).map(|v| json!(v.for_backup()));
    let buddy = read_as::<BuddyKeep>(&dir.join(buddy::FILE)).map(|b| json!(b.for_backup()));
    for (name, kept) in [(voice::FILE, voice), (buddy::FILE, buddy)] {
        match kept {
            Some(mut v) => {
                secrets_removed += scrub_secrets(&mut v);
                files.insert(name.into(), v);
            }
            None if dir.join(name).is_file() => left_out.push(name.to_string()),
            None => {}
        }
    }
    if let Ok(md) = fs::read_to_string(dir.join("AGENTS.md")) {
        let mut md = Value::String(md);
        secrets_removed += scrub_secrets(&mut md);
        files.insert("AGENTS.md".into(), md);
    }
    for (name, text) in crate::win_cursors::backup_files() {
        files.insert(format!("cursors/{}", name), Value::String(text));
    }
    // Tester Hub checklist results (tester/results-<build>.json).
    if let Ok(entries) = fs::read_dir(dir.join("tester")) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if is_tester_results_name(&name) {
                if let Some(mut v) = read_json(&e.path()) {
                    secrets_removed += scrub_secrets(&mut v);
                    files.insert(format!("tester/{}", name), v);
                }
            }
        }
    }
    if let Some(n) = read_json(&dir.join("notifications.json")) {
        // One with an end time is about today, not a setting.
        let dnd = n.get("dnd").and_then(Value::as_bool).unwrap_or(false) && n.get("dndUntil").is_none_or(Value::is_null);
        files.insert("notifications-dnd".into(), json!({ "dnd": dnd }));
    }
    if let Ok(entries) = fs::read_dir(dir.join("themes")) {
        let mut names: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
        names.sort();
        for p in names {
            let is_theme = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lenstheme"))
                .unwrap_or(false);
            let stem = p.file_stem().and_then(|s| s.to_str()).and_then(safe_theme_stem);
            if let (true, Some(stem), Some(mut v)) = (is_theme, stem, read_json(&p)) {
                secrets_removed += scrub_secrets(&mut v);
                files.insert(format!("themes/{}.lenstheme", stem), v);
            }
        }
    }
    if include_training {
        let tdir = dir.join("training");
        if let Some(mut m) = read_json(&tdir.join("macros.json")) {
            secrets_removed += scrub_secrets(&mut m);
            files.insert("training/macros.json".into(), m);
        }
        if let Ok(t) = fs::read_to_string(tdir.join("dpo_pairs.jsonl")) {
            if t.len() <= MAX_TRAINING_TEXT_BYTES {
                let mut t = Value::String(t);
                secrets_removed += scrub_secrets(&mut t);
                files.insert("training/dpo_pairs.jsonl".into(), t);
            }
        }
    }

    let summary = BackupSummary {
        files: files.keys().cloned().collect(),
        left_out,
        secrets_removed,
        includes_training: include_training,
        config_version,
    };
    let doc = json!({
        "lensbackup": BACKUP_FORMAT,
        "createdAtMs": now_ms(),
        "appVersion": env!("CARGO_PKG_VERSION"),
        "configVersion": config_version,
        "includesTraining": include_training,
        "files": Value::Object(files),
    });
    Ok((doc, summary))
}

/// Writes a backup to `out_path` (a `.lensbackup` extension is added if missing).
pub fn export_backup_to(dir: &Path, out_path: &Path, include_training: bool) -> Result<(PathBuf, BackupSummary), String> {
    let (doc, summary) = build_backup(dir, include_training)?;
    let mut path = out_path.to_path_buf();
    let has_ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case(BACKUP_EXT))
        .unwrap_or(false);
    if !has_ext {
        let name = format!(
            "{}.{}",
            path.file_name().and_then(|n| n.to_str()).unwrap_or("LensUI"),
            BACKUP_EXT
        );
        path.set_file_name(name);
    }
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(&doc).map_err(|e| e.to_string())?;
    write_atomic(&path, text.as_bytes())?;
    Ok((path, summary))
}

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RestoreReport {
    /// Files written into the data folder.
    pub restored: Vec<String>,
    /// Entries in the backup that were not restored, with the reason.
    pub skipped: Vec<String>,
    /// Folder holding the files as they were before this restore.
    pub previous_saved_to: String,
    /// Do Not Disturb value from the backup: the caller applies it via win_notifications::set_dnd.
    pub dnd: Option<bool>,
    pub migrated_from_version: Option<u32>,
}

/// Restores a backup document into `dir`. The current files are copied to
/// `dir/backups/pre-restore-<ms>/` first, so a restore can always be undone by hand.
pub fn restore_backup(dir: &Path, text: &str, restore_training: bool) -> Result<RestoreReport, String> {
    if text.len() > MAX_BACKUP_BYTES {
        return Err("Backup file is too large.".into());
    }
    let doc: Value = serde_json::from_str(text).map_err(|e| format!("Not a Lens backup: {}", e))?;
    let format = doc.get("lensbackup").and_then(Value::as_u64).unwrap_or(0);
    if format == 0 {
        return Err("Not a Lens backup (missing \"lensbackup\").".into());
    }
    if format > BACKUP_FORMAT as u64 {
        return Err("This backup was made by a newer Lens.".into());
    }
    let files = doc
        .get("files")
        .and_then(Value::as_object)
        .ok_or("Backup has no files.")?;

    // Validate everything before touching the disk.
    let mut plan: Vec<(PathBuf, Vec<u8>, String)> = Vec::new();
    let mut skipped = Vec::new();
    let mut dnd = None;
    let mut migrated_from_version = None;
    for (name, value) in files {
        let mut value = value.clone();
        if let Some(s) = STORES.iter().find(|s| s.path == name) {
            if (s.list && value.is_array()) || (!s.list && value.is_object()) {
                let target = dir.join(s.path);
                plan.push((target.clone(), restored_json(&target, value, Some(s))?, name.clone()));
            } else {
                skipped.push(format!("{} (damaged)", name));
            }
            continue;
        }
        match name.as_str() {
            "config.json" => {
                let (cfg, from) = migrate_config_value(value)?;
                if from < CURRENT_CONFIG_VERSION {
                    migrated_from_version = Some(from);
                }
                let target = dir.join("config.json");
                plan.push((target.clone(), restored_json(&target, cfg, None)?, name.clone()));
            }
            other if other.starts_with("tester/") && is_tester_results_name(&other["tester/".len()..]) => {
                if !value.is_object() {
                    skipped.push(format!("{} (damaged)", name));
                    continue;
                }
                plan.push((dir.join(other), pretty(&value)?, name.clone()));
            }
            voice::FILE => match serde_json::from_value::<VoiceConfig>(value) {
                Ok(saved) => {
                    let path = dir.join(voice::FILE);
                    let here = read_as(&path).unwrap_or_default();
                    plan.push((path, pretty(&json!(saved.from_backup(&here)))?, name.clone()));
                }
                Err(_) => skipped.push(format!("{} (not Lens Voice's settings)", name)),
            },
            buddy::FILE => {
                let path = dir.join(buddy::FILE);
                let here = read_as(&path).unwrap_or_default();
                match serde_json::from_value::<BuddyKeep>(value).ok().and_then(|saved| saved.from_backup(&here)) {
                    Some(buddy) => plan.push((path, pretty(&json!(buddy))?, name.clone())),
                    None => skipped.push(format!("{} (not a Buddy's settings)", name)),
                }
            }
            // The pointers this PC had before Lens: its own record is what Remove all needs.
            "cursors/backup.json" | "cursors/pointer-backup.json" if dir.join(name).is_file() => {}
            "cursors/backup.json" | "cursors/pointer-backup.json" | "cursors/state.json"
            | "cursors/fx.json" => match value.as_str() {
                Some(s) => {
                    let file = name.trim_start_matches("cursors/");
                    plan.push((dir.join("cursors").join(file), s.as_bytes().to_vec(), name.clone()));
                }
                None => skipped.push(format!("{} (not text)", name)),
            },
            "AGENTS.md" => {
                let target = dir.join("AGENTS.md");
                // The same words with a key of this PC's in them: keep this PC's.
                let now = Value::String(fs::read_to_string(&target).unwrap_or_default());
                keep_this_pcs(&mut value, &now);
                match value.as_str() {
                    Some(s) => plan.push((target, s.as_bytes().to_vec(), name.clone())),
                    None => skipped.push(format!("{} (not text)", name)),
                }
            }
            "notifications-dnd" => {
                dnd = value.get("dnd").and_then(Value::as_bool);
            }
            "training/macros.json" | "training/dpo_pairs.jsonl" if !restore_training => {
                skipped.push(format!("{} (training data not requested)", name));
            }
            "training/macros.json" => {
                drop_secret_keys(&mut value);
                plan.push((dir.join("training").join("macros.json"), pretty(&value)?, name.clone()));
            }
            "training/dpo_pairs.jsonl" => match value.as_str() {
                Some(s) if s.len() <= MAX_TRAINING_TEXT_BYTES => plan.push((
                    dir.join("training").join("dpo_pairs.jsonl"),
                    s.as_bytes().to_vec(),
                    name.clone(),
                )),
                _ => skipped.push(format!("{} (not text or too large)", name)),
            },
            other => {
                let theme = other
                    .strip_prefix("themes/")
                    .and_then(|f| f.strip_suffix(".lenstheme"))
                    .and_then(safe_theme_stem);
                match (theme, value.is_object()) {
                    (Some(stem), true) => {
                        drop_secret_keys(&mut value);
                        plan.push((
                            dir.join("themes").join(format!("{}.lenstheme", stem)),
                            pretty(&value)?,
                            name.clone(),
                        ));
                    }
                    _ => skipped.push(format!("{} (not allowed in a backup)", other)),
                }
            }
        }
    }

    // Save what is there now.
    let snapshot = dir.join("backups").join(format!("pre-restore-{}", now_ms()));
    fs::create_dir_all(&snapshot).map_err(|e| e.to_string())?;
    for (target, _, _) in &plan {
        if target.is_file() {
            let rel = target.strip_prefix(dir).unwrap_or(target);
            let dest = snapshot.join(rel);
            if let Some(p) = dest.parent() {
                fs::create_dir_all(p).map_err(|e| e.to_string())?;
            }
            fs::copy(target, &dest).map_err(|e| e.to_string())?;
        }
    }

    let mut restored = Vec::new();
    for (target, bytes, name) in plan {
        let folder = target.parent().map_or(Ok(()), fs::create_dir_all).map_err(|e| e.to_string());
        let written = folder.and_then(|()| {
            if name == "config.json" {
                // Settings have one writer, with its own checks (config::write_config_file).
                crate::config::write_config_file(&target, &bytes)
            } else {
                write_atomic(&target, &bytes)
            }
        });
        // One file that can't be written doesn't stop the rest: the caller has to know which ones
        // are new so Lens reads them again.
        match written {
            Ok(()) => restored.push(name),
            Err(e) => skipped.push(format!("{} (couldn't be saved: {})", name, e)),
        }
    }

    Ok(RestoreReport {
        restored,
        skipped,
        previous_saved_to: snapshot.to_string_lossy().to_string(),
        dnd,
        migrated_from_version,
    })
}

fn pretty(v: &Value) -> Result<Vec<u8>, String> {
    serde_json::to_string_pretty(v)
        .map(|s| s.into_bytes())
        .map_err(|e| e.to_string())
}

/// Write to `<path>.tmp`, flush it to disk, then rename over the target, so a crash or a power
/// cut mid-write can never leave a truncated or empty file. (Without the flush, NTFS can commit
/// the rename before the data, and the file comes back empty after a power cut.)
/// (std::fs::rename replaces an existing file on Windows.)
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    use std::io::Write;
    let mut tmp = path.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    let written = fs::File::create(&tmp).and_then(|mut f| {
        f.write_all(bytes)?;
        f.sync_all()
    });
    if let Err(e) = written {
        let _ = fs::remove_file(&tmp);
        return Err(e.to_string());
    }
    fs::rename(&tmp, path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        e.to_string()
    })
}

/// Default export location: LensUI-YYYYMMDD-HHMMSS.lensbackup (UTC timestamp) in the Documents
/// folder Windows shows the person, which may be in OneDrive or on another drive.
pub fn default_backup_path() -> PathBuf {
    let profile = std::env::var("USERPROFILE").unwrap_or_else(|_| ".".into());
    backup_path_in(crate::desktop_shortcut::known_folder("documents"), Path::new(&profile), now_ms() / 1000)
}

/// Pure: the backup's path in `documents`, or in the profile's own Documents when Windows can't say.
fn backup_path_in(documents: Option<PathBuf>, profile: &Path, now_secs: u64) -> PathBuf {
    let (y, mo, d, h, mi, s) = civil_from_unix(now_secs as i64);
    documents.unwrap_or_else(|| profile.join("Documents")).join(format!(
        "LensUI-{:04}{:02}{:02}-{:02}{:02}{:02}.{}",
        y, mo, d, h, mi, s, BACKUP_EXT
    ))
}

// ---------------------------------------------------------------- automatic backups

/// Automatic backups live in `%APPDATA%\LensUI\backups\auto` (docs/FAILSAFE.md §12).
pub const AUTO_BACKUP_DIR: &str = "auto";
/// How many automatic backups are kept; the oldest go first.
pub const AUTO_BACKUP_KEEP: usize = 7;

/// `auto-YYYY-MM-DD-HHMM-v<version>.lensbackup` (UTC), so names sort oldest to newest.
pub fn auto_backup_name(now_secs: u64, version: &str) -> String {
    let (y, mo, d, h, mi, _) = civil_from_unix(now_secs as i64);
    let version: String = version.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-')).take(32).collect();
    format!("auto-{:04}-{:02}-{:02}-{:02}{:02}-v{}.{}", y, mo, d, h, mi, version, BACKUP_EXT)
}

/// (day "YYYY-MM-DD", version) of an automatic backup's file name; None for any other file.
fn parse_auto_name(name: &str) -> Option<(&str, &str)> {
    let rest = name.strip_prefix("auto-")?.strip_suffix(&format!(".{}", BACKUP_EXT))?;
    // "YYYY-MM-DD-HHMM" is 15 characters, then "-v".
    if rest.len() < 18 || !rest.is_char_boundary(15) {
        return None;
    }
    let (stamp, tail) = rest.split_at(15);
    let version = tail.strip_prefix("-v")?;
    let ok = stamp.bytes().enumerate().all(|(i, b)| if matches!(i, 4 | 7 | 10) { b == b'-' } else { b.is_ascii_digit() });
    if !ok || version.is_empty() {
        return None;
    }
    Some((&stamp[..10], version))
}

/// Pure: one automatic backup a day, plus one whenever Lens starts as a new version (so the
/// settings from before an update are always there to go back to).
pub fn auto_backup_due(existing: &[String], now_secs: u64, version: &str) -> bool {
    let today = auto_backup_name(now_secs, version);
    let Some((today_day, this_version)) = parse_auto_name(&today) else { return true };
    let mut autos: Vec<(&str, &str, &String)> =
        existing.iter().filter_map(|n| parse_auto_name(n).map(|(d, v)| (d, v, n))).collect();
    autos.sort_by(|a, b| a.2.cmp(b.2));
    match autos.last() {
        None => true,
        Some((day, v, _)) => *day != today_day || *v != this_version,
    }
}

/// Pure: the automatic backups to delete so only the newest `keep` stay. Other files are never named.
pub fn auto_backups_to_prune(existing: &[String], keep: usize) -> Vec<String> {
    let mut autos: Vec<&String> = existing.iter().filter(|n| parse_auto_name(n).is_some()).collect();
    autos.sort();
    let extra = autos.len().saturating_sub(keep);
    autos.into_iter().take(extra).cloned().collect()
}

/// The newest automatic backup in `dir`, if there is one.
pub fn latest_auto_backup(dir: &Path) -> Option<PathBuf> {
    let auto = dir.join("backups").join(AUTO_BACKUP_DIR);
    fs::read_dir(&auto)
        .ok()?
        .filter_map(|e| e.ok())
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|n| parse_auto_name(n).is_some())
        .max()
        .map(|n| auto.join(n))
}

/// Whether `dir` holds settings somebody has made: Lens writes its defaults on the very first start, and
/// going back to those would undo the setup they did a minute later. Settings that can't be read don't count
/// either: a backup without them would become the newest one.
fn set_up(dir: &Path) -> bool {
    read_json(&dir.join("config.json")).is_some_and(|c| c["onboardingCompleted"] != Value::Bool(false))
}

/// Writes today's automatic backup of `dir` (normally %APPDATA%\LensUI) when one is due, then
/// keeps only the newest seven. Settings only: never training data, never agents.json, and secrets
/// are scrubbed as in every backup. Returns the new file, or None when nothing was due.
pub fn run_auto_backup(dir: &Path, version: &str) -> Result<Option<PathBuf>, String> {
    if !set_up(dir) {
        return Ok(None);
    }
    let auto = dir.join("backups").join(AUTO_BACKUP_DIR);
    let names: Vec<String> = fs::read_dir(&auto)
        .map(|rd| rd.filter_map(|e| e.ok()).filter_map(|e| e.file_name().into_string().ok()).collect())
        .unwrap_or_default();
    let now = now_ms() / 1000;
    if !auto_backup_due(&names, now, version) {
        return Ok(None);
    }
    let (path, _) = export_backup_to(dir, &auto.join(auto_backup_name(now, version)), false)?;
    let mut all = names;
    all.push(path.file_name().and_then(|n| n.to_str()).unwrap_or_default().to_string());
    for old in auto_backups_to_prune(&all, AUTO_BACKUP_KEEP) {
        let _ = fs::remove_file(auto.join(old));
    }
    Ok(Some(path))
}

/// Unix seconds -> (year, month, day, hour, minute, second) in UTC. (Howard Hinnant's algorithm.)
pub fn civil_from_unix(t: i64) -> (i64, u32, u32, u32, u32, u32) {
    let days = t.div_euclid(86_400);
    let rem = t.rem_euclid(86_400);
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    (y, m, d, (rem / 3600) as u32, ((rem % 3600) / 60) as u32, (rem % 60) as u32)
}

#[cfg(test)]
#[path = "tests/win_backup.rs"]
mod tests;

/// `results-<build>.json`, where the build id is letters, digits, dots, dashes or underscores.
fn is_tester_results_name(name: &str) -> bool {
    name.strip_prefix("results-")
        .and_then(|n| n.strip_suffix(".json"))
        .map(|id| !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_')))
        .unwrap_or(false)
}
