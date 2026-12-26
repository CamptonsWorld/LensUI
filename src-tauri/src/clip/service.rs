//! The running clipboard-history service: one history, its settings, and sealed persistence.
//!
//! Capture (Windows) calls [`on_capture`]; commands call the rest. Saving is debounced: a write is
//! scheduled at most every 1.5 s, so a burst of copies costs one disk write.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use super::history::{Capture, ClipHistory, ClipSettings, PushOutcome};
use super::parts;
use super::seal::{platform_sealer, Sealer};
use super::store;
use crate::snip::stitch::Img;

type ChangeFn = Box<dyn Fn() + Send + Sync>;

struct Service {
    history: ClipHistory,
    settings: ClipSettings,
    loaded: bool,
}

static SERVICE: OnceLock<Mutex<Service>> = OnceLock::new();
static SEALER: OnceLock<Box<dyn Sealer + Send + Sync>> = OnceLock::new();
static ON_CHANGE: OnceLock<ChangeFn> = OnceLock::new();
static SAVE_PENDING: AtomicBool = AtomicBool::new(false);
/// Held while the history or its part files are written, so one save never tidies away what
/// another has just written. Taken before the service's own lock, never after it.
static SAVING: Mutex<()> = Mutex::new(());
/// The session history (Settings › "Clipboard history" in the Widget Drawer): the last few pieces
/// of text, kept in memory only. It uses this same store and listener; it only differs in limits
/// and in never being written to disk.
static SESSION_ON: AtomicBool = AtomicBool::new(false);

/// Session history keeps this many clips (pinned included)…
pub const SESSION_MAX_ITEMS: usize = 50;
/// …of at most this many bytes each (about 20,000 characters).
pub const SESSION_MAX_ITEM_BYTES: usize = 80_000;
/// A picture larger than this as a PNG file is kept as its preview only.
pub const PICTURE_MAX_BYTES: usize = 24 * 1024 * 1024;

/// The limits the session history records under. Text only, nothing saved.
pub fn session_settings(base: &ClipSettings) -> ClipSettings {
    ClipSettings {
        enabled: true,
        max_items: SESSION_MAX_ITEMS,
        max_days: 0,
        max_total_bytes: base.max_total_bytes,
        max_item_bytes: SESSION_MAX_ITEM_BYTES,
        excluded_apps: base.excluded_apps.clone(),
        capture_images: false,
        capture_files: false,
        prefer_plain_paste: base.prefer_plain_paste,
    }
}

/// Which rules a capture is recorded under right now: the saved history's own settings when it is
/// on, the session limits when only the session history is on, `None` when neither is.
pub fn effective_settings(stored: &ClipSettings, session_on: bool) -> Option<ClipSettings> {
    if stored.enabled {
        Some(stored.clone())
    } else if session_on {
        Some(session_settings(stored))
    } else {
        None
    }
}

pub fn set_session(on: bool) {
    SESSION_ON.store(on, Ordering::SeqCst);
}

pub fn session_on() -> bool {
    SESSION_ON.load(Ordering::SeqCst)
}

/// The settings the capture layer should read the clipboard with, or `None` to leave it alone.
pub fn capture_settings() -> Option<ClipSettings> {
    with_settings(|s| effective_settings(s, session_on()))
}

/// True when any clipboard history is recording.
pub fn capturing() -> bool {
    capture_settings().is_some()
}

pub fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

fn sealer() -> &'static dyn Sealer {
    SEALER.get_or_init(platform_sealer).as_ref()
}

pub fn history_path() -> PathBuf {
    store::data_dir("clip").join("history.bin")
}

pub fn settings_path() -> PathBuf {
    store::data_dir("clip").join("settings.json")
}

fn service() -> &'static Mutex<Service> {
    SERVICE.get_or_init(|| {
        let settings: ClipSettings = crate::keep::load(&settings_path());
        Mutex::new(Service { history: ClipHistory::default(), settings, loaded: false })
    })
}

/// The saved history still has to be read (the feature is on and nothing has read it yet).
fn needs_load(s: &Service) -> bool {
    s.settings.enabled && !s.loaded
}

/// Reads and unseals the saved history. Slow for a big history (disk, DPAPI, parsing), so it
/// takes no lock.
fn read_saved() -> Option<ClipHistory> {
    let mut h: ClipHistory = store::load_kept(sealer(), &history_path(), "your clipboard history")?;
    parts::fill(sealer(), &parts::dir(), &mut h);
    Some(h)
}

/// Puts what [`read_saved`] found in place.
fn install(s: &mut Service, read: Option<ClipHistory>) {
    s.loaded = true;
    // Whatever the session history held stays out of the saved one: it was promised to be
    // memory-only. The saved history starts from what is on disk.
    s.history = ClipHistory::default();
    if let Some(mut h) = read {
        h.paused_until_ms = 0;
        h.ignore_next = false;
        h.prune(&s.settings, now_ms());
        s.history = h;
    }
}

/// Loads the sealed history the first time it is needed (only when the feature is on).
fn ensure_loaded(s: &mut Service) {
    if needs_load(s) {
        install(s, read_saved());
    }
}

/// Reads the saved history ahead of its first use, on the calling thread (a thread of its own:
/// the clipboard listener starts one). The file is read and unsealed with no lock held, so
/// nothing else waits meanwhile; whoever needed the history sooner has read it themselves, and
/// then this changes nothing.
pub fn warm() {
    if !needs_load(&service().lock().unwrap_or_else(|p| p.into_inner())) {
        return;
    }
    let read = read_saved();
    let mut guard = service().lock().unwrap_or_else(|p| p.into_inner());
    if needs_load(&guard) {
        install(&mut guard, read);
    }
}

/// Runs `f` with the loaded service.
pub fn with<R>(f: impl FnOnce(&mut ClipHistory, &mut ClipSettings) -> R) -> R {
    let mut guard = service().lock().unwrap_or_else(|p| p.into_inner());
    ensure_loaded(&mut guard);
    let Service { history, settings, .. } = &mut *guard;
    f(history, settings)
}

/// Runs `f` on the settings alone. Unlike [`with`] it never reads the saved history, so it suits
/// the places that only ask whether a history is on and must not wait for the disk: start-up
/// (`commands::clip::init` runs on Lens's main thread) and the listener's check on every
/// clipboard change.
pub fn with_settings<R>(f: impl FnOnce(&ClipSettings) -> R) -> R {
    f(&service().lock().unwrap_or_else(|p| p.into_inner()).settings)
}

pub fn set_on_change(f: impl Fn() + Send + Sync + 'static) {
    let _ = ON_CHANGE.set(Box::new(f));
}

pub fn notify() {
    if let Some(f) = ON_CHANGE.get() {
        f();
    }
}

/// Schedules a sealed save (debounced).
pub fn schedule_save() {
    if SAVE_PENDING.swap(true, Ordering::SeqCst) {
        return;
    }
    let started = crate::failsafe::thread::spawn_marked(&SAVE_PENDING, || {
        std::thread::sleep(Duration::from_millis(1500));
        SAVE_PENDING.store(false, Ordering::SeqCst);
        save_now();
    });
    if !started {
        save_now();
    }
}

/// Writes what changed: a long clip once, to a file of its own, and the small history file.
pub fn save_now() {
    let _turn = SAVING.lock().unwrap_or_else(|p| p.into_inner());
    let Some(mut split) = with(|h, s| s.enabled.then(|| parts::split(h))) else { return };
    let dir = parts::dir();
    let written = split.write_parts(sealer(), &dir, now_ms());
    match store::save_kept(sealer(), &history_path(), &split.main) {
        Ok(()) => {
            with(|h, _| written.iter().for_each(|w| h.set_part(w)));
            parts::sweep(&dir, &split.main);
        }
        Err(e) => {
            eprintln!("[Lens Clip] could not save history: {e}");
            written.iter().for_each(|w| parts::remove(&dir, &w.part));
        }
    }
}

/// Keeps a picture's full copy beside the history, so choosing the clip pastes the picture.
fn keep_picture(id: u64, picture: &Img) {
    // Copied again, or kept already: its file is there.
    if !with(|h, s| s.enabled && h.get(id).is_some_and(|i| i.preview_only())) {
        return;
    }
    let Ok(png) = crate::snip::image::encode_png(picture, true) else { return };
    if png.len() > PICTURE_MAX_BYTES {
        return;
    }
    let _turn = SAVING.lock().unwrap_or_else(|p| p.into_inner());
    let (dir, name) = (parts::dir(), parts::new_name(now_ms()));
    if let Err(e) = parts::write_picture(sealer(), &dir, &name, &png) {
        eprintln!("[Lens Clip] a picture is kept as its preview only: {e}");
        return;
    }
    let noted = with(|h, s| {
        let noted = h.set_picture(id, &name, png.len());
        h.prune(s, now_ms());
        noted
    });
    if !noted {
        parts::remove(&dir, &name);
    }
}

/// The full picture of a clip, as a PNG file's bytes.
pub fn picture(name: &str) -> Result<Vec<u8>, String> {
    parts::read_picture(sealer(), &parts::dir(), name)
}

pub fn save_settings(settings: &ClipSettings) -> Result<(), String> {
    crate::keep::save(&settings_path(), settings)
}

/// Replaces the settings and handles turning the saved history on or off:
/// * off → the history is saved one last time, then leaves memory (the file stays until cleared),
///   so session captures can never prune or overwrite it;
/// * on  → memory is emptied and the saved history is loaded on next use.
///
/// Returns whether the saved history was on before.
pub fn replace_settings(new: ClipSettings) -> bool {
    let was = with(|_, s| s.enabled);
    if was && !new.enabled {
        save_now();
    }
    let mut guard = service().lock().unwrap_or_else(|p| p.into_inner());
    if was != new.enabled {
        guard.history = ClipHistory::default();
        guard.loaded = false;
    }
    guard.settings = new;
    if guard.settings.enabled {
        ensure_loaded(&mut guard);
        let Service { history, settings, .. } = &mut *guard;
        history.prune(settings, now_ms());
    }
    was
}

/// Called by the capture layer for every clipboard change.
pub fn on_capture(mut cap: Capture) -> PushOutcome {
    let picture = cap.picture.take();
    let session = session_on();
    let outcome = with(|h, s| match effective_settings(s, session) {
        Some(rules) => h.push(cap, &rules, now_ms()),
        None => PushOutcome::Disabled,
    });
    if let PushOutcome::Added(id) | PushOutcome::Bumped(id) = outcome {
        if let Some(p) = &picture {
            keep_picture(id, p);
        }
        schedule_save();
        notify();
    }
    outcome
}

/// Wipes the history in memory and on disk.
pub fn wipe() -> Result<(), String> {
    let _turn = SAVING.lock().unwrap_or_else(|p| p.into_inner());
    with(|h, _| *h = ClipHistory::default());
    // Both are tried, whichever fails.
    let (main, rest) = (store::remove_kept(&history_path()), parts::wipe(&parts::dir()));
    notify();
    main.and(rest)
}

pub fn is_enabled() -> bool {
    with_settings(|s| s.enabled)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The only test that uses the process-wide service (the others work on values of their own).
    #[test]
    fn asking_whether_history_is_on_does_not_read_the_saved_history() {
        // As after a restart: the saved history is on and holds one clip from last time.
        let on = ClipSettings { enabled: true, ..Default::default() };
        let mut saved = ClipHistory::default();
        let clip = Capture { text: Some("kept from last time".into()), ..Default::default() };
        assert!(matches!(saved.push(clip, &on, now_ms()), PushOutcome::Added(_)));
        store::save_kept(sealer(), &history_path(), &saved).expect("the history file is written");
        {
            let mut s = service().lock().unwrap_or_else(|p| p.into_inner());
            s.settings = on.clone();
            s.history = ClipHistory::default();
            s.loaded = false;
        }
        let loaded = || service().lock().unwrap_or_else(|p| p.into_inner()).loaded;

        // What start-up (on Lens's main thread) and every clipboard change ask.
        assert!(capturing());
        assert!(is_enabled());
        assert_eq!(capture_settings().map(|s| s.max_items), Some(on.max_items));
        assert!(!loaded(), "asking whether a history is on read and unsealed the saved history");

        // The listener's thread reads it ahead of the first window that lists it.
        warm();
        assert!(loaded());
        assert_eq!(with(|h, _| h.items.iter().map(|i| i.text.clone()).collect::<Vec<_>>()), vec!["kept from last time".to_string()]);
        // A second call changes nothing.
        warm();
        assert_eq!(with(|h, _| h.items.len()), 1);

        replace_settings(ClipSettings::default());
        assert!(!is_enabled());
        store::remove_kept(&history_path()).expect("the test's history file is removed");
    }
}
