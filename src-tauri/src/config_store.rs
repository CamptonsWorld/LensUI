//! The settings in memory, and their saves to disk off the main thread
//! (docs/plans/performance.md, "Wave B: config and commands").
//!
//! * [`snapshot`]: the current settings as a shared `Arc`, no copy. [`config_version`] moves on
//!   every change, so a loop can keep what it read and look again only when the number moves.
//! * [`update_snapshot`] / [`update_if`] / [`replace`]: the only ways to change the settings in memory. They hold the
//!   `AppState.config` lock while they publish, so the snapshot always matches it.
//! * [`queue_config_save`] / [`queue_file_save`]: disk writes on one worker thread, in the order
//!   they were asked for, with back-to-back saves of the same file folded into the last one.
//!   [`flush_saves`] waits for everything asked so far (Quit, sign-out, backups).
//!
//! The writers themselves are unchanged: `config::save_config` (atomic write and rename, keeps
//! newer fields and held-off switches) and `keep::save` for the files beside it.

use crate::config::LensConfig;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};

static STORE: RwLock<Option<Arc<Mutex<LensConfig>>>> = RwLock::new(None);
static SNAP: RwLock<Option<Arc<LensConfig>>> = RwLock::new(None);
static VERSION: AtomicU64 = AtomicU64::new(0);

/// Called once at start-up with the shared settings `AppState` holds.
pub fn init(store: Arc<Mutex<LensConfig>>) {
    let cfg = store.lock().unwrap_or_else(|e| e.into_inner()).clone();
    *STORE.write().unwrap_or_else(|e| e.into_inner()) = Some(store);
    publish(cfg);
}

fn publish(cfg: LensConfig) -> Arc<LensConfig> {
    trace_gestures_switch(&cfg);
    let arc = Arc::new(cfg);
    *SNAP.write().unwrap_or_else(|e| e.into_inner()) = Some(arc.clone());
    VERSION.fetch_add(1, Ordering::AcqRel);
    arc
}

/// Test trace only (LENS_GESTURE_TRACE=1): every change of `gestures.enabled`, with the thread
/// and the call path, so a switch that turns itself off can be traced to its caller.
fn trace_gestures_switch(next: &LensConfig) {
    if crate::gestures::trace_path().is_none() {
        return;
    }
    let was = SNAP.read().unwrap_or_else(|e| e.into_inner()).as_ref().map(|c| c.gestures.enabled);
    if was.is_some_and(|w| w == next.gestures.enabled) {
        return;
    }
    let bt = std::backtrace::Backtrace::force_capture().to_string();
    let frames: Vec<&str> = bt.lines().map(str::trim).filter(|l| l.contains("lens_ui::")).take(10).collect();
    let thread = std::thread::current().name().unwrap_or("?").to_string();
    crate::gestures::trace(&[format!(
        "CONFIG gestures.enabled {was:?} -> {} on thread {thread} by {}",
        next.gestures.enabled,
        frames.join(" < ")
    )]);
}

/// Settings before [`init`] (a unit test, a command-line run).
fn before_init() -> LensConfig {
    #[cfg(test)]
    {
        LensConfig::default()
    }
    #[cfg(not(test))]
    {
        crate::config::load_config_for_run()
    }
}

/// The current settings. Cheap: an `Arc` clone under a read lock.
pub fn snapshot() -> Arc<LensConfig> {
    if let Some(s) = SNAP.read().unwrap_or_else(|e| e.into_inner()).as_ref() {
        return s.clone();
    }
    let mut w = SNAP.write().unwrap_or_else(|e| e.into_inner());
    if let Some(s) = w.as_ref() {
        return s.clone();
    }
    let arc = Arc::new(before_init());
    *w = Some(arc.clone());
    VERSION.fetch_add(1, Ordering::AcqRel);
    arc
}

/// Goes up by one on every settings change. A loop that cached a [`snapshot`] (or something
/// worked out from it) reads it again only when this moves.
pub fn config_version() -> u64 {
    VERSION.load(Ordering::Acquire)
}

fn store() -> Arc<Mutex<LensConfig>> {
    if let Some(s) = STORE.read().unwrap_or_else(|e| e.into_inner()).as_ref() {
        return s.clone();
    }
    let mut w = STORE.write().unwrap_or_else(|e| e.into_inner());
    w.get_or_insert_with(|| Arc::new(Mutex::new((*snapshot()).clone()))).clone()
}

/// Changes the settings in memory and publishes the new snapshot, which it returns (to emit or
/// save without another copy).
pub fn update_snapshot(f: impl FnOnce(&mut LensConfig)) -> Arc<LensConfig> {
    let store = store();
    let mut guard = store.lock().unwrap_or_else(|e| e.into_inner());
    f(&mut guard);
    publish(guard.clone())
}

/// [`update_snapshot`] for a change that may not happen: `f` returns true when it changed something, and
/// only then is a new snapshot published (and returned).
pub fn update_if(f: impl FnOnce(&mut LensConfig) -> bool) -> Option<Arc<LensConfig>> {
    let store = store();
    let mut guard = store.lock().unwrap_or_else(|e| e.into_inner());
    if f(&mut guard) {
        Some(publish(guard.clone()))
    } else {
        None
    }
}

/// Replaces the settings in memory. Returns the new snapshot.
pub fn replace(cfg: LensConfig) -> Arc<LensConfig> {
    let store = store();
    let mut guard = store.lock().unwrap_or_else(|e| e.into_inner());
    *guard = cfg.clone();
    publish(cfg)
}

// ===== The save queue =====

type Job = Box<dyn FnOnce() + Send + 'static>;

struct Pending {
    jobs: VecDeque<(u64, String, Job)>,
    /// The number of the last job asked for, and of the last one finished.
    asked: u64,
    done: u64,
    worker: bool,
}

struct Shared {
    q: Mutex<Pending>,
    cv: Condvar,
}

/// One worker thread that runs jobs in order. Jobs with the same key next to each other in the
/// queue run once, as the last of them (a burst of saves of one file is one write).
pub(crate) struct SaveQueue {
    shared: Arc<Shared>,
    name: &'static str,
}

impl SaveQueue {
    pub(crate) fn new(name: &'static str) -> Self {
        SaveQueue {
            shared: Arc::new(Shared {
                q: Mutex::new(Pending { jobs: VecDeque::new(), asked: 0, done: 0, worker: false }),
                cv: Condvar::new(),
            }),
            name,
        }
    }

    pub(crate) fn push(&self, key: impl Into<String>, job: impl FnOnce() + Send + 'static) {
        let mut q = self.shared.q.lock().unwrap_or_else(|e| e.into_inner());
        q.asked += 1;
        let n = q.asked;
        q.jobs.push_back((n, key.into(), Box::new(job)));
        if !q.worker {
            let shared = self.shared.clone();
            match std::thread::Builder::new().name(self.name.into()).spawn(move || run(shared)) {
                Ok(_) => q.worker = true,
                Err(e) => {
                    // No thread: write here rather than not at all.
                    eprintln!("[Lens Config] save thread did not start ({e}); saving in place.");
                    let jobs: Vec<_> = q.jobs.drain(..).collect();
                    drop(q);
                    run_batch(&self.shared, jobs);
                    return;
                }
            }
        }
        self.shared.cv.notify_all();
    }

    /// Waits until every job asked for before this call has run, or `timeout` passes. True when
    /// everything was written.
    pub(crate) fn flush(&self, timeout: Duration) -> bool {
        let deadline = Instant::now() + timeout;
        let mut q = self.shared.q.lock().unwrap_or_else(|e| e.into_inner());
        let target = q.asked;
        while q.done < target {
            let now = Instant::now();
            if now >= deadline {
                return false;
            }
            q = self.shared.cv.wait_timeout(q, deadline - now).unwrap_or_else(|e| e.into_inner()).0;
        }
        true
    }

    /// True when nothing is waiting or being written.
    #[cfg(test)]
    pub(crate) fn idle(&self) -> bool {
        let q = self.shared.q.lock().unwrap_or_else(|e| e.into_inner());
        q.done == q.asked
    }
}

fn run(shared: Arc<Shared>) {
    loop {
        let batch: Vec<_> = {
            let mut q = shared.q.lock().unwrap_or_else(|e| e.into_inner());
            while q.jobs.is_empty() {
                q = shared.cv.wait(q).unwrap_or_else(|e| e.into_inner());
            }
            q.jobs.drain(..).collect()
        };
        run_batch(&shared, batch);
    }
}

/// Runs a batch in order, skipping a job when the next one has the same key.
fn run_batch(shared: &Shared, batch: Vec<(u64, String, Job)>) {
    let last = batch.last().map(|j| j.0).unwrap_or(0);
    let keys: Vec<String> = batch.iter().map(|j| j.1.clone()).collect();
    for (i, (_, key, job)) in batch.into_iter().enumerate() {
        if keys.get(i + 1).is_some_and(|next| *next == key) {
            continue; // a later save of the same file follows straight after
        }
        if std::panic::catch_unwind(std::panic::AssertUnwindSafe(job)).is_err() {
            eprintln!("[Lens Config] saving {key} failed unexpectedly; the next save tries again.");
        }
    }
    let mut q = shared.q.lock().unwrap_or_else(|e| e.into_inner());
    q.done = q.done.max(last);
    drop(q);
    shared.cv.notify_all();
}

fn saves() -> &'static SaveQueue {
    static Q: OnceLock<SaveQueue> = OnceLock::new();
    Q.get_or_init(|| SaveQueue::new("lens-config-save"))
}

/// Writes `cfg` to `config.json` on the save thread.
pub fn queue_config_save(cfg: Arc<LensConfig>) {
    saves().push("config.json", move || {
        let started = Instant::now();
        if let Err(e) = crate::config::save_config(&cfg) {
            let line = format!("[Lens Config] Could not save settings: {e}");
            eprintln!("{line}");
            crate::tester::log("warn", "config", &line);
        } else if started.elapsed() > Duration::from_millis(500) {
            eprintln!("[Lens Config] Saving settings took {} ms (off the main thread).", started.elapsed().as_millis());
        }
    });
}

/// Runs another settings file's save (`keep::save`) on the save thread, in order with the rest.
pub fn queue_file_save(key: &str, job: impl FnOnce() + Send + 'static) {
    saves().push(key.to_string(), job);
}

/// Waits up to `timeout` for every save asked for so far. True when all of them are on disk.
pub fn flush_saves(timeout: Duration) -> bool {
    let ok = saves().flush(timeout);
    if !ok {
        eprintln!("[Lens Config] Gave up waiting {} ms for settings to save.", timeout.as_millis());
    }
    ok
}

#[cfg(test)]
#[path = "tests/config_store.rs"]
mod config_store_tests;
