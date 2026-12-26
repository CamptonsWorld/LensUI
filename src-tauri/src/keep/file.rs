//! One rule for files that hold something a person made or chose
//! (docs/plans/follow-through.md §2). `keep::load` / `keep::save` sit on it, and so do the stores
//! with a shape of their own: Lens Browser's state, window rules, clipboard history, the Shelf.
//!
//! Loading:
//! * only "there is no such file" means "nothing saved yet";
//! * any other read error is tried again for about a second ([`read_patiently`]). If it stays, the
//!   store runs on its last good copy, or on its defaults, and the file is **held**: nothing is
//!   saved over content Lens hasn't read;
//! * a file that can't be used is set aside as `<name>.unreadable-<ms>`, each under a name of its
//!   own, and the last good copy takes its place.
//!
//! Saving: one writer at a time for each file, flushed to disk before the rename
//! (`win_backup::write_atomic`).
//!
//! The last good copy is `<name>.bak`; [`Copies`] says when it is written.

use serde::de::DeserializeOwned;
use std::collections::BTreeMap;
use std::io::{self, ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// How a store keeps its last good copy.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Copies {
    /// The file as it was when it last loaded. A save renews it first once it is [`RENEW_AFTER`] old.
    Earlier,
    /// The same as the file, written with every save: what a person removes is gone from both.
    Same,
    /// No copy: what a person clears must not live on in one.
    None,
}

/// How long an [`Copies::Earlier`] copy lasts before a save renews it.
const RENEW_AFTER: Duration = Duration::from_secs(5 * 60);

/// What a store tells this module about its file.
#[derive(Debug, Clone, Copy)]
pub struct Rule {
    pub copies: Copies,
    /// What the file holds, in the person's words ("your window rules"), for the one line they
    /// get when it couldn't be read. None: the log says it, the person isn't told.
    pub what: Option<&'static str>,
}

/// What a store made of a file's bytes.
pub enum Parsed<T> {
    Good(T),
    /// Usable once the named values took their defaults.
    Repaired(T, Vec<String>),
}

/// What [`load`] found.
#[derive(Debug, PartialEq)]
pub enum Loaded<T> {
    /// No file: nothing was saved yet.
    Missing,
    Value(T),
    /// It is there but can't be read now, and there is no copy. The file is held.
    Unread,
    /// It can't be used and there is no copy. It was set aside; these were its bytes.
    Damaged(Vec<u8>),
}

impl<T: Default> Loaded<T> {
    pub fn or_default(self) -> T {
        match self {
            Loaded::Value(v) => v,
            _ => T::default(),
        }
    }
}

/// What a save must do before it may write over the file.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Held {
    /// Memory holds defaults: nothing is saved until a load has read the file.
    UntilLoaded,
    /// Memory holds the last good copy: the save reads the file and sets it aside first.
    UntilSetAside,
}

#[derive(Default)]
struct FileState {
    held: Option<Held>,
    /// When the last good copy was last brought up to date in this run.
    renewed: Option<Instant>,
    /// The content set aside last, so a file that stays as it is gets one copy a run.
    aside: Option<u64>,
}

/// This run's notes on `path`. Holding them is also what makes loads and saves of one file take
/// turns (two saves never share a temporary file) while other files go on.
fn state(path: &Path) -> MutexGuard<'static, FileState> {
    static ALL: Mutex<BTreeMap<PathBuf, &'static Mutex<FileState>>> = Mutex::new(BTreeMap::new());
    // Leaked on purpose: one small entry for each settings file, for the whole run.
    let one: &'static Mutex<FileState> =
        *ALL.lock().unwrap_or_else(|e| e.into_inner()).entry(path.to_path_buf()).or_insert_with(|| &*Box::leak(Box::default()));
    one.lock().unwrap_or_else(|e| e.into_inner())
}

/// How often a load asks, and how long it waits in between: about a second in all, enough for an
/// antivirus or backup tool to let go of the file.
pub const LOAD_TRIES: u32 = 5;
const LOAD_PAUSE: Duration = Duration::from_millis(if cfg!(test) { 2 } else { 200 });

/// Reads `path`, asking up to `tries` times when the error may pass. "No such file" comes back at
/// once.
pub fn read_patiently(path: &Path, tries: u32) -> io::Result<Vec<u8>> {
    let mut asked = 1;
    loop {
        match std::fs::read(path) {
            Err(e) if e.kind() != ErrorKind::NotFound && asked < tries => {
                asked += 1;
                std::thread::sleep(LOAD_PAUSE);
            }
            done => return done,
        }
    }
}

/// Why a save was refused: what is on disk hasn't been read, so it stays as it is.
pub const NOT_SAVED: &str = "Not saved. Lens couldn't read what was saved here before, so it left that file alone. Restart Lens and try again.";

/// Loads `path` by the rule at the top. `parse` turns its bytes into the store's value.
pub fn load<T>(path: &Path, rule: Rule, parse: impl Fn(&[u8]) -> Result<Parsed<T>, String>) -> Loaded<T> {
    let mut st = state(path);
    // A file that already took the whole wait is asked once from then on.
    let tries = if st.held.is_some() { 1 } else { LOAD_TRIES };
    let bytes = match read_patiently(path, tries) {
        Ok(b) => b,
        Err(e) if e.kind() == ErrorKind::NotFound => {
            st.held = None;
            return Loaded::Missing;
        }
        Err(e) => {
            let first = st.held.is_none();
            let copy = last_good(path, rule, &parse);
            st.held = Some(if copy.is_some() { Held::UntilSetAside } else { Held::UntilLoaded });
            drop(st);
            if first {
                tell(path, rule, if copy.is_some() { Event::Copy } else { Event::Unread }, &e.to_string());
            }
            return copy.map_or(Loaded::Unread, |(_, v)| Loaded::Value(v));
        }
    };
    match parse(&bytes) {
        Ok(Parsed::Good(v)) => {
            st.held = None;
            if rule.copies != Copies::None && st.renewed.is_none() {
                renew(&mut st, path, rule, &bytes);
            }
            Loaded::Value(v)
        }
        Ok(Parsed::Repaired(v, reset)) => {
            // The file stays as it is until the store saves; a copy of it is kept first.
            let kept = set_aside_copy(&mut st, path, &bytes);
            st.held = kept.is_err().then_some(Held::UntilSetAside);
            if !matches!(kept, Ok(false)) {
                eprintln!("[Lens Keep] {} had values Lens could not use; kept a copy and reset only: {}.", name(path), reset.join(", "));
            }
            Loaded::Value(v)
        }
        Err(why) => match last_good(path, rule, &parse) {
            Some((good, v)) => {
                // Replaced in one step, so a start in between never finds no file at all.
                let back = set_aside_copy(&mut st, path, &bytes).is_ok() && crate::win_backup::write_atomic(path, &good).is_ok();
                st.held = (!back).then_some(Held::UntilSetAside);
                drop(st);
                tell(path, rule, Event::Copy, &why);
                Loaded::Value(v)
            }
            None => {
                st.held = move_aside(path).is_err().then_some(Held::UntilSetAside);
                drop(st);
                tell(path, rule, Event::Damaged, &why);
                Loaded::Damaged(bytes)
            }
        },
    }
}

/// [`load`] for a JSON file that is used whole or not at all.
pub fn load_json<T: DeserializeOwned + Default>(path: &Path, rule: Rule) -> T {
    load(path, rule, |b| serde_json::from_slice(b).map(Parsed::Good).map_err(|e| e.to_string())).or_default()
}

/// Writes `bytes` to `path` by the rule at the top. An error means the file is as it was.
pub fn save(path: &Path, rule: Rule, bytes: &[u8]) -> Result<(), String> {
    let mut st = state(path);
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    if let Some(held) = st.held {
        if let Some(now) = read_before_save(path)? {
            if held == Held::UntilLoaded {
                return Err(NOT_SAVED.into());
            }
            // Nothing to set aside when the copy Lens runs on is what the file holds.
            if std::fs::read(copy_path(path)).ok().as_ref() != Some(&now) {
                set_aside_copy(&mut st, path, &now).map_err(|e| e.to_string())?;
            }
        }
        st.held = None;
    }
    if rule.copies == Copies::Earlier && st.renewed.is_none_or(|t| t.elapsed() >= RENEW_AFTER) {
        if let Some(old) = std::fs::read(path).ok().filter(|b| serde_json::from_slice::<serde::de::IgnoredAny>(b).is_ok()) {
            renew(&mut st, path, rule, &old);
        }
    }
    crate::win_backup::write_atomic(path, bytes)?;
    if rule.copies == Copies::Same {
        renew(&mut st, path, rule, bytes);
    }
    Ok(())
}

/// What `path` holds now, for a save that builds on it. `None` when there is no file; an error
/// when it can't be read, and then the save must not go ahead.
pub fn read_before_save(path: &Path) -> Result<Option<Vec<u8>>, String> {
    match read_patiently(path, 2) {
        Ok(b) => Ok(Some(b)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(_) => Err(NOT_SAVED.into()),
    }
}

/// Deletes `path`, its last good copy and everything set aside from it ("Clear all").
pub fn forget(path: &Path) -> io::Result<()> {
    let mut st = state(path);
    let gone = |p: &Path| match std::fs::remove_file(p) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    };
    let mut done = gone(path).and(gone(&copy_path(path)));
    let aside = format!("{}.unreadable-", name(path));
    // Lens before 0.7.7 set a sealed file aside under this one name.
    let older = path.with_extension("unreadable");
    for e in path.parent().and_then(|d| std::fs::read_dir(d).ok()).into_iter().flatten().flatten() {
        if e.file_name().to_string_lossy().starts_with(&aside) || e.path() == older {
            done = done.and(gone(&e.path()));
        }
    }
    if done.is_ok() {
        *st = FileState::default();
    }
    done
}

fn name(path: &Path) -> String {
    path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default()
}

fn beside(path: &Path, tail: &str) -> PathBuf {
    let mut p = path.as_os_str().to_owned();
    p.push(tail);
    PathBuf::from(p)
}

fn copy_path(path: &Path) -> PathBuf {
    beside(path, ".bak")
}

fn last_good<T>(path: &Path, rule: Rule, parse: &impl Fn(&[u8]) -> Result<Parsed<T>, String>) -> Option<(Vec<u8>, T)> {
    if rule.copies == Copies::None {
        return None;
    }
    let bytes = std::fs::read(copy_path(path)).ok()?;
    match parse(&bytes).ok()? {
        Parsed::Good(v) | Parsed::Repaired(v, _) => Some((bytes, v)),
    }
}

/// Brings the last good copy up to `bytes`. Not flushed to disk like the file itself: the file is
/// whole whenever this runs, and the next start renews a copy that came out wrong.
fn renew(st: &mut FileState, path: &Path, rule: Rule, bytes: &[u8]) {
    let copy = copy_path(path);
    if std::fs::read(&copy).is_ok_and(|b| b == bytes) {
        st.renewed = Some(Instant::now());
        return;
    }
    let tmp = beside(&copy, ".tmp");
    match std::fs::write(&tmp, bytes).and_then(|_| std::fs::rename(&tmp, &copy)) {
        Ok(()) => st.renewed = Some(Instant::now()),
        Err(e) => {
            let _ = std::fs::remove_file(&tmp);
            if rule.copies == Copies::Same {
                // The old copy may hold what the person removed since: none is better.
                let _ = std::fs::remove_file(&copy);
            }
            st.renewed = None;
            eprintln!("[Lens Keep] The last good copy of {} was not renewed ({e}).", name(path));
        }
    }
}

/// The names to try for the next file set aside from `path`, each with its own time.
fn aside_names(path: &Path) -> impl Iterator<Item = PathBuf> + '_ {
    let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
    (ms..ms + 1000).map(move |ms| beside(path, &format!(".unreadable-{ms}")))
}

/// Writes `bytes` (what `path` held) to a new file beside it. False when the same content was
/// already set aside in this run.
fn set_aside_copy(st: &mut FileState, path: &Path, bytes: &[u8]) -> io::Result<bool> {
    let print = {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        bytes.hash(&mut h);
        h.finish()
    };
    if st.aside == Some(print) {
        return Ok(false);
    }
    for to in aside_names(path) {
        let mut f = match std::fs::OpenOptions::new().write(true).create_new(true).open(&to) {
            Ok(f) => f,
            Err(e) if e.kind() == ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        };
        if let Err(e) = f.write_all(bytes).and_then(|_| f.sync_all()) {
            drop(f);
            let _ = std::fs::remove_file(&to);
            return Err(e);
        }
        st.aside = Some(print);
        return Ok(true);
    }
    Err(io::Error::other("no free name to set the file aside"))
}

fn move_aside(path: &Path) -> io::Result<()> {
    let to = aside_names(path).find(|p| !p.exists()).ok_or_else(|| io::Error::other("no free name to set the file aside"))?;
    std::fs::rename(path, to)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Event {
    /// The last good copy was used.
    Copy,
    /// The file couldn't be read, and there was no copy.
    Unread,
    /// The file couldn't be used, and there was no copy.
    Damaged,
}

/// The one line the person gets.
fn notice(event: Event, what: &str) -> String {
    match event {
        Event::Copy => format!("Lens couldn't read {what}, so it opened the last good copy. Your newest changes may be missing."),
        Event::Unread => format!("Lens couldn't open {what} this time. Nothing was deleted. Restart Lens to try again."),
        Event::Damaged => format!("Lens couldn't read {what}, so some items may be missing or reset. The old file is still in the Lens data folder."),
    }
}

/// Logs what happened and tells the person once a run (the Dock shows it as a notification).
fn tell(path: &Path, rule: Rule, event: Event, why: &str) {
    let did = match event {
        Event::Copy => "using the last good copy",
        Event::Unread => "using defaults for now and leaving the file as it is",
        Event::Damaged => "set it aside, using defaults",
    };
    let line = format!("{} could not be read ({why}); {did}.", name(path));
    eprintln!("[Lens Keep] {line}");
    crate::tester::log("warn", "keep", &line);
    if let Some(what) = rule.what {
        let kind = if event == Event::Copy { "info" } else { "error" };
        crate::failsafe::notify_once(&format!("saved-file:{what}"), kind, &notice(event, what));
        // On a thread of its own: a store can load while its caller holds a lock.
        crate::failsafe::thread::spawn(|| {
            if let Some(app) = crate::app::loadguard::app() {
                let _ = tauri::Emitter::emit(&app, crate::commands::failsafe::NOTICE_EVENT, ());
            }
        });
    }
}

#[cfg(test)]
#[path = "../tests/keep_file.rs"]
mod keep_file_tests;
