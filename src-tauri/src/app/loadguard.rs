//! Surface load guard (B-21).
//!
//! The always-on surfaces (dock, top bar, desktop folder tab) are full-width, always-on-top
//! windows. If their page fails to load — a development build with no dev server, a broken
//! install, a WebView2 hiccup — WebView2 paints its own opaque "can't reach this page" screen in
//! them, and that screen then covers most of the desktop and cannot be closed.
//!
//! These windows now start hidden (`"visible": false` in tauri.conf.json) and are only shown
//! once their page has mounted and called `surface_ready_cmd`. A surface that has not reported
//! ready within [`READY_TIMEOUT`] stays hidden and click-through, is reloaded with backoff, and
//! after the last retry Lens brings the Windows taskbar back and tells the person once.
//!
//! A page that loaded can still die later (its WebView2 renderer crashes or is killed). Each of
//! these pages sends a heartbeat, and a page that misses it and does not answer a direct probe
//! is reloaded the same way, visible or hidden (see "Liveness" below).
//!
//! Crash recovery (docs/plans/stability-pass.md, "Wave 2c"): a page that misses its probe while
//! Lens's pages share one renderer means that renderer is stuck, and a reload would only go back
//! into it; the renderer is ended first (app/renderer.rs). And when the guard has given up and the
//! page still doesn't come back after [`RESTART_AFTER_TRIES`] quiet tries, Lens starts a fresh
//! Lens (app/fresh_start.rs) instead of waiting for the person to restart it, at most once in
//! [`PAGES_RESTART_GAP`] and never while Windows is out of memory or an update is being built.

use crate::app::fastwin::FastWin as _;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::commands::surfaces::surface_ready_set;

/// Surfaces that are visible without being asked for, so must never show an error page.
pub(crate) const GUARDED: &[&str] = &["dock", "topbar", "desktopfolder"];

/// How long a page may take to mount before it counts as failed.
pub(crate) const READY_TIMEOUT: Duration = Duration::from_secs(20);

/// Seconds to wait before each reload attempt.
pub(crate) const RETRY_BACKOFF_SECS: [u64; 3] = [3, 10, 30];

fn failed() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

fn is_ready(label: &str) -> bool {
    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).contains(label)
}

fn set_failed(label: &str, value: bool) {
    let mut set = failed().lock().unwrap_or_else(|e| e.into_inner());
    if value {
        set.insert(label.to_string());
    } else {
        set.remove(label);
    }
}

/// Pure decision used by [`may_show`]: guarded surfaces show only once Lens took over the desktop
/// (`revealed`), their page is ready and it has not failed.
pub(crate) fn may_show_with(label: &str, ready: bool, failed: bool, revealed: bool) -> bool {
    if !GUARDED.contains(&label) {
        return true;
    }
    revealed && ready && !failed
}

/// True when Lens may show this surface window. Every `show()` of a guarded surface goes
/// through this, so an unloaded page is never put on screen, and nothing shows piecemeal before
/// the start-up reveal.
pub(crate) fn may_show(label: &str) -> bool {
    let failed = failed().lock().unwrap_or_else(|e| e.into_inner()).contains(label);
    may_show_with(label, is_ready(label), failed, revealed())
}

// ---------------------------------------------------------------------------------------------
// The start-up reveal (DESIGN.md §9.4): while Lens starts, Windows stays exactly as it was and only
// the centred loading bar (app::boot) is on screen. Every page loads hidden. Once the Dock, Top Bar
// and desktop tab are all ready, they are shown together and the taskbar is hidden in the same
// moment, so the desktop switches from Windows to Lens in one step. A page that is not ready by
// the end of its budget is left to the load guard, and the rest are revealed without it.
// ---------------------------------------------------------------------------------------------

static REVEALED: AtomicBool = AtomicBool::new(false);

type RevealTask = Box<dyn FnOnce(&AppHandle) + Send>;
fn reveal_tasks() -> &'static Mutex<Vec<RevealTask>> {
    static TASKS: OnceLock<Mutex<Vec<RevealTask>>> = OnceLock::new();
    TASKS.get_or_init(|| Mutex::new(Vec::new()))
}

/// Runs `f` the moment Lens takes over the desktop (at once if it already has). For work that
/// must not show before then, like restyling every window during an update switch.
pub(crate) fn on_reveal(app: &AppHandle, f: impl FnOnce(&AppHandle) + Send + 'static) {
    {
        let mut tasks = reveal_tasks().lock().unwrap_or_else(|e| e.into_inner());
        if !revealed() {
            tasks.push(Box::new(f));
            return;
        }
    }
    f(app);
}

/// Whether Lens has taken over the desktop in this run.
pub(crate) fn revealed() -> bool {
    REVEALED.load(Ordering::SeqCst)
}

/// How long the reveal waits for every page (stalls of the main thread don't count, as for
/// [`wait_ready`]); after that, whatever is ready is revealed.
const REVEAL_BUDGET: Duration = Duration::from_secs(20);


fn ready_count() -> usize {
    GUARDED.iter().filter(|l| is_ready(l)).count()
}

/// Which guarded pages are ready, in `GUARDED` order (the loading bar's segments).
pub(crate) fn ready_pages() -> Vec<bool> {
    GUARDED.iter().map(|l| is_ready(l)).collect()
}

fn reveal_when_ready(app: AppHandle) {
    // A sign-in start asks "Start Lens?" first (app::start_ask): the pages keep loading hidden
    // behind the card, and nothing is revealed until the person says Start. Not now quits.
    if !crate::app::start_ask::wait() {
        return;
    }
    // A fresh Lens: the full-screen setup first, the take-over after Finish (app::first_setup).
    crate::app::first_setup::wait(&app);
    // Pages still loading after Start: the loading bar takes the card's place until they are.
    if crate::app::start_ask::asked() && ready_count() < GUARDED.len() {
        crate::app::boot::show(&app);
    }
    let started = Instant::now();
    let mut last = started;
    let mut counted = Duration::ZERO;
    let mut shown: Vec<bool> = Vec::new();
    let mut compiling = Sampled::new(started, crate::source_update::compiling());
    while ready_count() < GUARDED.len() && started.elapsed() < REVEAL_BUDGET * PATIENCE_CAP {
        let ready = ready_pages();
        if ready != shown {
            crate::app::boot::steps(&app, &ready, false);
            shown = ready;
        }
        thread::sleep(Duration::from_millis(50));
        let now = Instant::now();
        counted = count_wait(counted, now - last, crate::app::mainwatch::stalled_for().is_some());
        last = now;
        if counted >= ready_budget(REVEAL_BUDGET, compiling.get(now, crate::source_update::compiling)) {
            break;
        }
    }
    if ready_count() == GUARDED.len() {
        // The Docks on the other displays come in the same moment as the main one, not a second
        // later one by one (DESIGN.md §9.4). Bounded: a display whose Dock is slow joins later.
        let t = Instant::now();
        let mut said = false;
        while !crate::app::extra_docks::all_ready(&app) && t.elapsed() < EXTRA_DOCKS_WAIT {
            if !said {
                crate::app::boot::steps(&app, &ready_pages(), true);
                said = true;
            }
            thread::sleep(Duration::from_millis(50));
        }
    }
    // A loading bar that just came on screen is not taken away in a blink (app::boot).
    let hold = crate::app::boot::hold_before_reveal();
    if !hold.is_zero() {
        crate::app::boot::steps(&app, &ready_pages(), false);
        thread::sleep(hold);
    }
    reveal(&app, started.elapsed());
}

/// How long the reveal waits, once the main pages are ready, for the other displays' Docks.
const EXTRA_DOCKS_WAIT: Duration = Duration::from_secs(4);

fn reveal(app: &AppHandle, took: Duration) {
    if crate::commands::power::quitting() {
        return; // Quit during start-up: Lens is leaving, so it never takes the desktop
    }
    let tasks: Vec<RevealTask> = {
        let mut tasks = reveal_tasks().lock().unwrap_or_else(|e| e.into_inner());
        if REVEALED.swap(true, Ordering::SeqCst) {
            return;
        }
        std::mem::take(&mut *tasks)
    };
    let ready: Vec<&str> = GUARDED.iter().copied().filter(|l| is_ready(l)).collect();
    eprintln!("[Lens UI] Lens takes over the desktop after {:.1}s ({} of {} pages ready).", took.as_secs_f64(), ready.len(), GUARDED.len());
    crate::tester::log("info", "startup", &format!("revealed after {} ms", took.as_millis()));
    let hide_taskbar = app
        .state::<crate::app::AppState>()
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .func
        .hide_native_taskbar;
    // Shown and hidden in one go: the Dock appears as the taskbar goes.
    show_now(app);
    if hide_taskbar && ready.contains(&"dock") {
        crate::win_taskbar::set_native_taskbar_hidden(true);
    }
    // The Docks on other displays follow on the watcher's next pass (app::extra_docks).
    crate::app::boot::finish(app);
    // An update switch: the old Lens steps aside once this Dock is really on screen (the show is
    // posted to the main thread, which can be busy for a moment), so the desktop never goes
    // empty and nothing moves.
    let dock = app.get_webview_window("dock");
    crate::failsafe::thread::spawn(move || {
        let t0 = std::time::Instant::now();
        while t0.elapsed() < Duration::from_secs(5) {
            if dock.as_ref().map_or(true, |d| d.fast_is_visible().unwrap_or(false)) {
                break;
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        crate::source_update::signal_swap_ready();
    });
    for task in tasks {
        task(app);
    }
}

/// How often the wait loops ask "is Lens rebuilding itself?". The answer costs a few file-system
/// calls and changes over minutes, so it is not asked on every 50 ms pass of a start-up loop.
const COMPILING_SAMPLE_EVERY: Duration = Duration::from_secs(5);

/// A slow-to-read yes/no, re-read at most every [`COMPILING_SAMPLE_EVERY`].
struct Sampled {
    value: bool,
    looked: Instant,
}

impl Sampled {
    fn new(now: Instant, value: bool) -> Self {
        Self { value, looked: now }
    }

    fn get(&mut self, now: Instant, read: impl FnOnce() -> bool) -> bool {
        if now.saturating_duration_since(self.looked) >= COMPILING_SAMPLE_EVERY {
            self.value = read();
            self.looked = now;
        }
        self.value
    }
}

/// Waits for `label` to report ready. Only time in which the page *could* have loaded counts
/// toward `timeout`: while Lens's main thread is stuck (it carries every page's IPC and asset
/// loads), the clock stands still, and while Lens is rebuilding itself for an update (the PC is
/// busy compiling) the page gets [`BUSY_PC_FACTOR`] times as long. Campton's PC, 2026-12-01: an
/// update compile stalled the main thread, every page missed its first 20 s, and after the retries
/// the guard gave up and brought the taskbar back although nothing was broken.
/// Never waits longer than [`PATIENCE_CAP`] times `timeout` in all.
fn wait_ready(label: &str, timeout: Duration) -> bool {
    let started = Instant::now();
    let mut last = started;
    let mut counted = Duration::ZERO;
    let mut compiling = Sampled::new(started, crate::source_update::compiling());
    while started.elapsed() < timeout * PATIENCE_CAP {
        if is_ready(label) {
            return true;
        }
        thread::sleep(Duration::from_millis(100));
        let now = Instant::now();
        counted = count_wait(counted, now - last, crate::app::mainwatch::stalled_for().is_some());
        last = now;
        if counted >= ready_budget(timeout, compiling.get(now, crate::source_update::compiling)) {
            break;
        }
    }
    is_ready(label)
}

/// A page waiting for its first load gets this many times its budget at most, stalls included.
pub(crate) const PATIENCE_CAP: u32 = 9;
/// How much longer a page may take while Lens rebuilds itself for an update.
pub(crate) const BUSY_PC_FACTOR: u32 = 3;

/// Pure: the wait that counts toward the ready timeout after one more `step`.
pub(crate) fn count_wait(counted: Duration, step: Duration, main_thread_stalled: bool) -> Duration {
    if main_thread_stalled {
        counted
    } else {
        counted + step
    }
}

/// Pure: how long a page may take to report ready.
pub(crate) fn ready_budget(timeout: Duration, building_update: bool) -> Duration {
    if building_update {
        timeout * BUSY_PC_FACTOR
    } else {
        timeout
    }
}

pub(crate) fn app_handle() -> &'static OnceLock<AppHandle> {
    static APP: OnceLock<AppHandle> = OnceLock::new();
    &APP
}

/// The app, once the guard has started (the renderer watchdog uses it from its own threads).
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn app() -> Option<AppHandle> {
    app_handle().get().cloned()
}

/// Whether the shared renderer behind `label` answers: a page that lives in the same engine
/// (app/page_share.rs) is asked directly (the same probe as below), once the main thread is free,
/// since every probe goes through it. For the Dock's engine that is any always-on page that
/// loaded; for the other one it is the page itself. `None` when there is no such page to ask.
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn shared_renderer_answers(app: &AppHandle, label: &str) -> Option<bool> {
    let waited = Instant::now();
    while main_thread_busy(app, Duration::from_secs(3)) && waited.elapsed() < Duration::from_secs(30) {
        thread::sleep(Duration::from_secs(1));
    }
    let desktop = crate::app::page_share::engine_of(label) == crate::app::page_share::Engine::Desktop;
    let label = if desktop { GUARDED.iter().copied().find(|l| is_ready(l) && app.get_webview_window(l).is_some())? } else { label };
    app.get_webview_window(label)?;
    Some(answers_probe(app, label, Duration::from_secs(3)))
}

/// Labels whose watch thread is running (it removes itself on any exit, see [`Running`]).
fn running() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// When each watch thread last looked, and what it is doing now (diagnostics for B-31).
fn ticks() -> &'static Mutex<std::collections::HashMap<String, Instant>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, Instant>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}
fn doing() -> &'static Mutex<std::collections::HashMap<String, &'static str>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, &'static str>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}
fn tick(label: &str, what: &'static str) {
    ticks().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), Instant::now());
    doing().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), what);
}
#[cfg_attr(test, allow(dead_code))]
fn busy_with(label: &str) -> &'static str {
    doing().lock().unwrap_or_else(|e| e.into_inner()).get(label).copied().unwrap_or("?")
}

/// Marks a watch thread as running for its whole life, whichever way it ends.
struct Running(&'static str);
impl Running {
    fn claim(label: &'static str) -> Option<Self> {
        running().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string()).then_some(Running(label))
    }
}
impl Drop for Running {
    fn drop(&mut self) {
        running().lock().unwrap_or_else(|e| e.into_inner()).remove(self.0);
        eprintln!("[Lens UI] The load guard stopped watching the {} page.", self.0);
    }
}

/// Starts one watch thread per guarded surface. Call once from setup, after the windows exist.
pub(crate) fn start(app: &AppHandle) {
    let _ = app_handle().set(app.clone());
    {
        let app = app.clone();
        crate::failsafe::thread::spawn(move || reveal_when_ready(app));
    }
    for label in GUARDED {
        let app = app.clone();
        crate::failsafe::thread::spawn(move || watch(app, label));
    }
}

/// WebView2's browser process ended, taking every Lens page with it (app::renderer). The pages
/// cannot be reloaded, so the person would be left with no Dock, no Top Bar and no taskbar. Once
/// per run: quit so Windows is put back, and the guardian starts a fresh Lens.
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn browser_gone() {
    static ONCE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if ONCE.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    let Some(app) = app_handle().get().cloned() else {
        return;
    };
    let fresh = move || {
        // Not the update swap (a second Lens beside this one): on 2026-12-16 it didn't come up in
        // a PC out of memory. Quit, and the guardian starts the fresh Lens (app/fresh_start.rs).
        crate::app::fresh_start::restart(&app, "WebView2's browser process ended");
    };
    let later = fresh.clone();
    let started = crate::failsafe::thread::spawn(move || {
        // Let the other pages' failure reports arrive first.
        thread::sleep(Duration::from_millis(500));
        later();
    });
    // A PC out of memory may refuse the thread, and this is what gives the person their desktop back.
    if !started {
        fresh();
    }
}

/// A guarded page's renderer exited (app::renderer). Its watch thread is woken and
/// picks that up; if no watch thread is running for it (it ended, or never started), one is
/// started now so the page is still reloaded.
#[cfg_attr(test, allow(dead_code))]
pub(crate) fn kick(label: &str) {
    let Some(label) = GUARDED.iter().copied().find(|l| *l == label) else {
        return;
    };
    let Some(app) = app_handle().get().cloned() else {
        return;
    };
    if running().lock().unwrap_or_else(|e| e.into_inner()).contains(label) {
        // A running watch thread in its keep-alive loop is woken here and reloads the
        // page itself. One still busy starting up (waiting for the first load, or showing the
        // windows) would not get there in time (B-31): reload the page from here instead.
        let busy = busy_with(label);
        if matches!(busy, "waiting" | "probing" | "reloading") {
            if let Some(t) = guards().lock().unwrap_or_else(|e| e.into_inner()).get(label) {
                t.unpark();
            }
            return;
        }
        let idle = ticks().lock().unwrap_or_else(|e| e.into_inner()).get(label).map(|t| t.elapsed()).unwrap_or_default();
        let app2 = app.clone();
        crate::failsafe::thread::spawn(move || {
            let main = match main_thread_answers(&app2, Duration::from_secs(1)) {
                Some(d) => format!("the main thread answers in {}ms", d.as_millis()),
                None => "the main thread did not answer within 1s".to_string(),
            };
            eprintln!("[Lens UI] The load guard for the {label} page is busy ({busy}, {}ms); {main}. Reloading it directly.", idle.as_millis());
            revive(&app2, label);
        });
        return;
    }
    eprintln!("[Lens UI] No load guard was watching the {label} page; starting one to reload it.");
    crate::tester::log("warn", "loadguard", &format!("no watch thread for {label}; restarted"));
    crate::failsafe::thread::spawn(move || {
        let Some(_running) = Running::claim(label) else {
            return;
        };
        let original = app.get_webview_window(label).and_then(|w| page_url(&w, Duration::from_secs(2)));
        keep_alive(&app, label, original.as_ref());
    });
}

/// A label held in a "being worked on" set, given back when this is dropped: also when the work
/// panics, so one failed revive can't leave a window marked as "being revived" for good (it
/// would never be revived again).
struct HeldLabel<'a> {
    set: &'a Mutex<HashSet<String>>,
    label: &'a str,
}

impl<'a> HeldLabel<'a> {
    /// `None` when someone else already holds `label`.
    fn take(set: &'a Mutex<HashSet<String>>, label: &'a str) -> Option<Self> {
        // The lock is let go before the holder exists: a holder made and dropped while it was
        // still held (the "already taken" case) would wait on the lock for ever in its Drop, and
        // would take the first holder's mark away.
        let fresh = set.lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
        fresh.then(|| Self { set, label })
    }
}

impl Drop for HeldLabel<'_> {
    fn drop(&mut self) {
        self.set.lock().unwrap_or_else(|e| e.into_inner()).remove(self.label);
    }
}

/// Reloads a guarded page whose renderer exited while its watch thread was busy elsewhere.
/// Consumes the "dead" mark first, so the watch thread does not reload it a second time.
#[cfg_attr(test, allow(dead_code))]
fn revive(app: &AppHandle, label: &'static str) {
    static REVIVING: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    let set = REVIVING.get_or_init(|| Mutex::new(HashSet::new()));
    let Some(_held) = HeldLabel::take(set, label) else { return };
    if crate::app::renderer::take_dead(label) {
        surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
        if !recover_now(app, label, None, "stopped answering (its renderer exited)") {
            eprintln!("[Lens UI] The {label} page did not come back after a direct reload.");
        }
        beat(label);
        crate::app::renderer::watch_window(app, label);
    }
}

/// The address of the page in `win`, or None if the main thread does not answer within `limit`.
fn page_url(win: &tauri::WebviewWindow, limit: Duration) -> Option<tauri::Url> {
    let (tx, rx) = std::sync::mpsc::channel();
    let win = win.clone();
    crate::failsafe::thread::spawn(move || {
        let _ = tx.send(win.url().ok());
    });
    rx.recv_timeout(limit).ok().flatten()
}

/// Runs `f` on a helper thread and waits at most `limit` for it. Window calls made from a
/// watch thread are answered by the main thread; at start-up the main thread can be busy for a
/// long time (a start-up window build, B-31), and a watch thread that waited for it could not
/// reload a page whose renderer died meanwhile. Returns whether `f` finished in time.
fn bounded(limit: Duration, f: impl FnOnce() + Send + 'static) -> bool {
    let (tx, rx) = std::sync::mpsc::channel();
    crate::failsafe::thread::spawn(move || {
        f();
        let _ = tx.send(());
    });
    rx.recv_timeout(limit).is_ok()
}

/// How long a watch thread waits for a window call before moving on.
const WINDOW_CALL_LIMIT: Duration = Duration::from_secs(3);

fn hide(app: &AppHandle, label: &'static str) {
    let Some(win) = app.get_webview_window(label) else {
        return;
    };
    if !bounded(WINDOW_CALL_LIMIT, move || {
        crate::app::place::set_click_through(&win, true);
        let _ = win.hide();
    }) {
        eprintln!("[Lens UI] Hiding the {label} window is taking long; the load guard carries on.");
    }
}

/// Puts the surfaces back on screen as soon as their pages are ready. Never holds up the watch
/// thread for more than [`WINDOW_CALL_LIMIT`]: the positioning finishes on its own thread.
fn show_now(app: &AppHandle) {
    let app2 = app.clone();
    if !bounded(WINDOW_CALL_LIMIT, move || {
        let cfg = app2
            .state::<crate::app::AppState>()
            .config
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        crate::app::watcher::position_dock_and_bars(&app2, &cfg);
    }) {
        eprintln!("[Lens UI] Placing the Dock and bars is taking long (the main thread is busy); the load guard carries on.");
    }
}

/// Whether the main thread runs a task within `limit` (B-31 diagnostic).
#[cfg_attr(test, allow(dead_code))]
fn main_thread_answers(app: &AppHandle, limit: Duration) -> Option<Duration> {
    let (tx, rx) = std::sync::mpsc::channel();
    let asked = Instant::now();
    if app.run_on_main_thread(move || {
        let _ = tx.send(());
    }).is_err() {
        return None;
    }
    rx.recv_timeout(limit).ok().map(|_| asked.elapsed())
}

fn watch(app: AppHandle, label: &'static str) {
    let Some(_running) = Running::claim(label) else {
        return;
    };
    let Some(win) = app.get_webview_window(label) else {
        eprintln!("[Lens UI] The load guard found no {label} window.");
        return;
    };
    // The page address is only needed to load a page that never came up. Reading it is a call the
    // main thread answers; at start-up that answer sometimes never came, and this thread then sat
    // here for good, so a Dock whose renderer died was never reloaded (B-31). Read it with a time
    // limit instead.
    tick(label, "reading the page address");
    let original = page_url(&win, Duration::from_secs(2));
    tick(label, "waiting for the first load");
    if wait_ready(label, READY_TIMEOUT) {
        tick(label, "showing");
        show_now(&app);
    } else if !recover(&app, label, original.as_ref(), "did not load") {
        give_up();
        come_back(&app, label, original.as_ref());
    }
    keep_alive(&app, label, original.as_ref());
}

/// How often a page the guard gave up on is tried again, and for how long.
const COME_BACK_EVERY: Duration = Duration::from_secs(45);
const COME_BACK_FOR: Duration = Duration::from_secs(30 * 60);

/// After giving up, keep trying quietly: a page that failed because the PC was busy (an update
/// compile, a game loading) comes back by itself once it is not, and the Dock takes over from the
/// Windows taskbar again, instead of waiting for the person to restart Lens.
fn come_back(app: &AppHandle, label: &'static str, original: Option<&tauri::Url>) {
    let started = Instant::now();
    let mut tries = 0u32;
    while started.elapsed() < COME_BACK_FOR {
        tick(label, "coming back");
        thread::sleep(COME_BACK_EVERY);
        if app.get_webview_window(label).is_none() {
            return;
        }
        if !is_ready(label) {
            if crate::app::mainwatch::stalled_for().is_some() {
                continue;
            }
            surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
            if let Some(win) = app.get_webview_window(label) {
                match original {
                    Some(url) => {
                        let _ = win.navigate(url.clone());
                    }
                    None => crate::app::renderer::reload_page(&win),
                }
            }
            if !wait_ready(label, READY_TIMEOUT) {
                tries += 1;
                if tries >= RESTART_AFTER_TRIES && restart_for_pages(app, label) {
                    return;
                }
                continue;
            }
        }
        shown_again(app, label);
        if label == "dock" {
            let hide = app
                .state::<crate::app::AppState>()
                .config
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .func
                .hide_native_taskbar;
            crate::win_taskbar::set_native_taskbar_hidden(hide);
        }
        eprintln!("[Lens UI] The {label} page came back after the load guard had given up.");
        crate::tester::log("info", "loadguard", &format!("{label} came back after giving up"));
        return;
    }
    eprintln!("[Lens UI] The {label} page did not come back; restart Lens to try again.");
}

/// Quiet tries [`come_back`] makes before Lens starts a fresh Lens (about two minutes).
pub(crate) const RESTART_AFTER_TRIES: u32 = 2;
/// Lens restarts itself for pages that don't come back at most once in this long, across runs: a
/// PC that can't keep Lens's pages up gets the Windows taskbar, not a Lens restarting over and over.
pub(crate) const PAGES_RESTART_GAP: Duration = Duration::from_secs(30 * 60);
/// Under this much memory left (MB of commit), a fresh Lens would not come up: wait instead. On
/// 2026-12-22 a Lens started into a PC with no memory left aborted eight seconds in.
pub(crate) const RESTART_MIN_FREE_MB: u64 = 1024;

/// Why a fresh Lens can't be started for pages that don't come back. Pure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum PagesRestart {
    Go,
    /// Lens restarted itself for this less than [`PAGES_RESTART_GAP`] ago.
    TooSoon,
    /// An update is being built: a restart would end it, and the build is what holds the PC.
    Building,
    /// Windows is out of memory; the fresh Lens would not come up.
    LowMemory,
    /// Nothing would start Lens again (no guardian, not Lens Live).
    NoWayBack,
}

/// Pure: `last`: when (Unix seconds) Lens last restarted itself for pages; `free_mb`: commit left.
pub(crate) fn pages_restart(last: Option<u64>, now: u64, building: bool, free_mb: Option<u64>, way_back: bool) -> PagesRestart {
    if !way_back {
        PagesRestart::NoWayBack
    } else if building {
        PagesRestart::Building
    } else if last.is_some_and(|t| now.saturating_sub(t) < PAGES_RESTART_GAP.as_secs()) {
        PagesRestart::TooSoon
    } else if free_mb.is_some_and(|mb| mb < RESTART_MIN_FREE_MB) {
        PagesRestart::LowMemory
    } else {
        PagesRestart::Go
    }
}

/// Where the last self-restart for pages is kept (Unix seconds), beside the guardian's notes.
fn pages_restart_note() -> std::path::PathBuf {
    crate::guardian::guardian_dir().join("pages-restart")
}

/// The page stayed gone after the guard gave up: start a fresh Lens, if that may be done now.
/// True when the restart is under way.
#[cfg_attr(test, allow(dead_code))]
fn restart_for_pages(app: &AppHandle, label: &'static str) -> bool {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let last = std::fs::read_to_string(pages_restart_note()).ok().and_then(|t| t.trim().parse::<u64>().ok());
    let dev = std::env::current_exe().is_ok_and(|exe| crate::guardian::relaunch::is_dev_build(&exe));
    let way_back = dev || crate::guardian::watching();
    match pages_restart(last, now, crate::source_update::compiling(), crate::backdrop_guard::commit_free_mb(), way_back) {
        PagesRestart::Go => {
            let _ = std::fs::create_dir_all(crate::guardian::guardian_dir());
            if crate::win_backup::write_atomic(&pages_restart_note(), now.to_string().as_bytes()).is_err() {
                // A limit that can't be kept must not turn into no limit.
                eprintln!("[Lens UI] The {label} page didn't come back, and Lens can't note a restart; it keeps trying instead.");
                return false;
            }
            crate::app::fresh_start::restart(app, &format!("The {label} page didn't come back"));
            true
        }
        why => {
            static TOLD: AtomicBool = AtomicBool::new(false);
            if !TOLD.swap(true, Ordering::SeqCst) {
                eprintln!("[Lens UI] The {label} page didn't come back; not restarting Lens for it now ({why:?}). It keeps trying.");
            }
            false
        }
    }
}

/// The page is not there (it never loaded, or it stopped answering): keep the window hidden and
/// click-through, reload it with backoff, and show it again once it reports ready.
fn recover(app: &AppHandle, label: &'static str, original: Option<&tauri::Url>, what: &str) -> bool {
    set_failed(label, true);
    hide(app, label);
    eprintln!("[Lens UI] The {label} page {what}; keeping it hidden and retrying.");
    crate::tester::log("error", "loadguard", &format!("{label} page {what}"));
    retry(app, label, original)
}

/// A renderer that exited is not a page that fails to load: reload it straight away, and only
/// fall back to the backoff retries if that first reload does not come up.
fn recover_now(app: &AppHandle, label: &'static str, original: Option<&tauri::Url>, what: &str) -> bool {
    set_failed(label, true);
    hide(app, label);
    eprintln!("[Lens UI] The {label} page {what}; reloading it.");
    crate::tester::log("error", "loadguard", &format!("{label} page {what}"));
    // Reload through WebView2 (works on a dead renderer, needs no address).
    if let Some(win) = app.get_webview_window(label) {
        crate::app::renderer::reload_page(&win);
    }
    if wait_ready(label, READY_TIMEOUT) {
        return shown_again(app, label);
    }
    retry(app, label, original)
}

fn retry(app: &AppHandle, label: &'static str, original: Option<&tauri::Url>) -> bool {
    for secs in RETRY_BACKOFF_SECS {
        thread::sleep(Duration::from_secs(secs));
        if is_ready(label) {
            break;
        }
        // A development build only retries once its dev server answers, so it never
        // loads the error page again.
        if tauri::is_dev()
            && !crate::app::autostart_guard::dev_server_reachable(Duration::from_millis(500))
        {
            continue;
        }
        if let Some(win) = app.get_webview_window(label) {
            surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
            match original {
                Some(url) => {
                    let _ = win.navigate(url.clone());
                }
                None => crate::app::renderer::reload_page(&win),
            }
        }
        if wait_ready(label, READY_TIMEOUT) {
            break;
        }
        hide(app, label);
    }

    if !is_ready(label) {
        return false;
    }
    shown_again(app, label)
}

fn shown_again(app: &AppHandle, label: &'static str) -> bool {
    set_failed(label, false);
    if let Some(win) = app.get_webview_window(label) {
        crate::app::place::set_click_through(&win, false);
    }
    show_now(app);
    eprintln!("[Lens UI] The {label} page loaded after a retry.");
    true
}

// ---------------------------------------------------------------------------------------------
// Liveness (docs/FAILSAFE.md §1): a page that loaded can still die later. If the WebView2
// renderer behind the Dock crashes or is killed, the window stays on screen showing nothing,
// and nothing in the page is left to notice. Two paths catch it:
//   * WebView2's ProcessFailed event (app::renderer) marks the page dead; it is reloaded within a
//     quarter second, visible or not;
//   * the backstop: each guarded page sends a heartbeat (`surface_alive_cmd`, every 5 s). When a
//     whole check went by without one (a hidden page's timers are throttled, so that is normal
//     while hidden), the page is asked directly: Lens runs one line in it that sends a heartbeat
//     at once. A page that answers neither of two such probes is reloaded. This works while the
//     window is hidden, which the old "visible and stale for minutes" rule did not
//     (`webview-killed` E2E, B-31).
// ---------------------------------------------------------------------------------------------

/// How often the watch thread looks at the heartbeat.
const ALIVE_CHECK: Duration = Duration::from_secs(20);
/// Upper bound for the shortened check the end-to-end test asks for.
const ALIVE_STALE_SECS: u64 = 150;
/// How long one probe waits for the page to answer (two probes are sent before reviving).
const PROBE_WAIT: Duration = Duration::from_secs(5);
/// A page revived this often in one run is not coming back: give up instead of looping.
const MAX_REVIVES: u32 = 3;

fn heartbeats() -> &'static Mutex<std::collections::HashMap<String, Instant>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, Instant>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

/// The page behind `label` is running (called on ready and by its heartbeat).
pub(crate) fn beat(label: &str) {
    if !counts(label) {
        return;
    }
    heartbeats().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), Instant::now());
    // Noted by Lens, not sent by the page: the page's own rhythm starts again from its next beat.
    gaps().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
}

/// A heartbeat the page sent itself (`surface_alive_cmd`, also its answer to a probe). Keeps how
/// long it was since the one before, so a page that beats every 5 s and then goes quiet is asked at
/// once ([`early_probe`]); and any page answering shows its engine's renderer is running.
pub(crate) fn heard(label: &str) {
    if counts(label) {
        let gap = beat_age(label);
        heartbeats().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), Instant::now());
        let mut gaps = gaps().lock().unwrap_or_else(|e| e.into_inner());
        match gap {
            Some(g) => gaps.insert(label.to_string(), g),
            None => gaps.remove(label),
        };
    }
    crate::app::renderer::engine_answers(label);
}

/// Whether the heartbeat of `label` is kept: the guarded pages, and pages that were asked.
fn counts(label: &str) -> bool {
    GUARDED.contains(&label) || asked().lock().unwrap_or_else(|e| e.into_inner()).contains(label)
}

/// How long it was between the page's last two heartbeats of its own.
fn gaps() -> &'static Mutex<std::collections::HashMap<String, Duration>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, Duration>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

fn last_gap(label: &str) -> Option<Duration> {
    gaps().lock().unwrap_or_else(|e| e.into_inner()).get(label).copied()
}

/// A page that beats on time (every 5 s, with some slack) ...
const REGULAR_GAP: Duration = Duration::from_millis(6500);
/// ... and then goes this long without a beat is asked at once, not at the next check.
const QUIET_AFTER: Duration = Duration::from_secs(8);
/// How long that first ask waits before the page's engine steps out of the way.
const FIRST_PROBE_WAIT: Duration = Duration::from_secs(3);

/// Pure: ask the page now, before its check is due. Only a page whose own heartbeats came on time
/// (a visible page: a hidden one's timers are slowed, and the check covers it), quiet for
/// [`QUIET_AFTER`]. CAMPTOP 2026-12-22: waiting for the 20 s check kept a frozen engine's windows
/// on screen for 38 s.
pub(crate) fn early_probe(age: Option<Duration>, last_gap: Option<Duration>) -> bool {
    matches!((age, last_gap), (Some(a), Some(g)) if g <= REGULAR_GAP && a >= QUIET_AFTER)
}

/// Pure: how long a page's guard may sleep before it has something to look at: the moment
/// [`early_probe`] could be due, or the check itself. A renderer that exits wakes it at once
/// ([`kick`]), so nothing waits for this.
pub(crate) fn guard_nap(age: Option<Duration>, last_gap: Option<Duration>, check_left: Duration) -> Duration {
    let quiet_due = match (age, last_gap) {
        (Some(a), Some(g)) if g <= REGULAR_GAP => QUIET_AFTER.saturating_sub(a),
        // Not beating on time yet: look again soon, it may start to.
        _ => Duration::from_secs(2),
    };
    quiet_due.min(check_left).max(Duration::from_millis(100))
}

/// The guard thread of each page, so [`kick`] can wake it.
fn guards() -> &'static Mutex<std::collections::HashMap<String, thread::Thread>> {
    static MAP: OnceLock<Mutex<std::collections::HashMap<String, thread::Thread>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

fn beat_age(label: &str) -> Option<Duration> {
    heartbeats().lock().unwrap_or_else(|e| e.into_inner()).get(label).map(|t| t.elapsed())
}

/// The check interval and how long a probe waits. The end-to-end test shortens both through
/// `LENS_ALIVE_STALE_SECS` (never below 10 s) so it does not have to wait.
fn alive_timing() -> (Duration, Duration) {
    match std::env::var("LENS_ALIVE_STALE_SECS").ok().and_then(|v| v.trim().parse::<u64>().ok()) {
        Some(secs) => {
            let stale = secs.clamp(10, ALIVE_STALE_SECS);
            (Duration::from_secs((stale / 3).clamp(3, ALIVE_CHECK.as_secs())), Duration::from_millis(1500))
        }
        None => (ALIVE_CHECK, PROBE_WAIT),
    }
}

/// Whether to ask the page directly after one check: only when a whole check went by without a
/// heartbeat. A page that never reported (still loading) is not judged, nor a check that ran late
/// (the PC slept, so the page's timers were paused too).
pub(crate) fn needs_probe(age: Option<Duration>, check: Duration, late: bool) -> bool {
    !late && matches!(age, Some(a) if a > check.max(Duration::from_secs(6)))
}

/// Pages outside [`GUARDED`] that were asked for an answer: theirs count too.
fn asked() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// True if `label` sent a heartbeat after `since`.
fn beat_since(label: &str, since: Instant) -> bool {
    heartbeats().lock().unwrap_or_else(|e| e.into_inner()).get(label).is_some_and(|t| *t >= since)
}

/// Asks the page behind `label` to send a heartbeat right now, twice if needed. False when the
/// page answered neither probe: its renderer is gone or its main thread is stuck.
fn answers_probe(app: &AppHandle, label: &str, wait: Duration) -> bool {
    answers_probe_then(app, label, wait, wait, || {})
}

/// [`answers_probe`], with the first ask waiting `first_wait` and `first_missed` run once if it
/// goes unanswered, before the second ask.
fn answers_probe_then(app: &AppHandle, label: &str, first_wait: Duration, wait: Duration, first_missed: impl FnOnce()) -> bool {
    if !GUARDED.contains(&label) {
        asked().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
    }
    let mut first_missed = Some(first_missed);
    for limit in [first_wait, wait] {
        let sent = Instant::now();
        let Some(win) = app.get_webview_window(label) else {
            return true;
        };
        let _ = win.eval(format!(
            "window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke('surface_alive_cmd', {{ label: '{label}' }}).catch(function () {{}})"
        ));
        while sent.elapsed() < limit {
            if beat_since(label, sent) {
                return true;
            }
            thread::sleep(Duration::from_millis(100));
        }
        if let Some(missed) = first_missed.take() {
            missed();
        }
    }
    false
}

fn keep_alive(app: &AppHandle, label: &'static str, original: Option<&tauri::Url>) {
    let (check, probe_wait) = alive_timing();
    let mut revives = 0u32;
    guards().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), thread::current());
    crate::app::renderer::watch_window(app, label);
    eprintln!("[Lens UI] The load guard is watching the {label} page (check every {}s).", check.as_secs());
    loop {
        let before = Instant::now();
        // A renderer that WebView2 reports as gone (app::renderer) wakes this thread; its page is
        // reloaded at once, whether the window is visible or not.
        let mut gone = None;
        let mut early = false;
        while before.elapsed() < check {
            tick(label, "waiting");
            if crate::app::renderer::take_dead(label) {
                gone = Some("stopped answering (its renderer exited)");
                break;
            }
            // A page that was beating on time went quiet: ask it now (a frozen engine).
            if early_probe(beat_age(label), last_gap(label)) {
                early = true;
                break;
            }
            thread::park_timeout(guard_nap(beat_age(label), last_gap(label), check.saturating_sub(before.elapsed())));
            crate::perf_counters::bump(crate::perf_counters::Counter::SafetyChecks);
        }
        let late = before.elapsed() > check * 3;
        if late {
            // Coming back from sleep: give the page a fresh start before judging it again.
            beat(label);
            continue;
        }
        if app.get_webview_window(label).is_none() {
            eprintln!("[Lens UI] The {label} window is gone; the load guard stops.");
            return;
        }
        tick(label, "probing");
        let quiet = gone.is_none() && (early || needs_probe(beat_age(label), check, false));
        let first_wait = if early { FIRST_PROBE_WAIT.min(probe_wait) } else { probe_wait };
        if quiet
            && !answers_probe_then(app, label, first_wait, probe_wait, || {
                // The first ask went unanswered. Unless it is Lens's own main thread that is stuck
                // (every page misses the ask then, and the hang cloak has the windows), every
                // window of the Dock's engine steps aside while the second ask decides: a frozen
                // engine stops covering the screen in seconds.
                if !main_thread_busy(app, probe_wait * 2 + check) {
                    crate::app::renderer::suspect(crate::app::page_share::Engine::Desktop, label);
                }
            })
        {
            // A page's heartbeat and the probe both go through the main thread. When that thread
            // is (or just was) stuck, every page misses them at once: that is not a dead page,
            // and reloading the Dock, Top Bar and desktop tab then only loses their state.
            let busy = main_thread_busy(app, probe_wait * 2 + check);
            match liveness(false, busy) {
                Liveness::MainThreadBusy => {
                    eprintln!("[Lens UI] The {label} page did not answer while the main thread was busy; not reloading it.");
                    beat(label);
                }
                Liveness::Dead => gone = Some("stopped answering (no heartbeat, no answer to a direct probe)"),
                Liveness::Alive => {}
            }
            // Lens's pages share one renderer, so it is that renderer that is stuck, and a reload
            // would only go back into it (2026-12-18: seven hours of reloads). End it: WebView2
            // then reports the page's renderer as exited, and the next look reloads it into a
            // fresh one.
            if gone.is_some() && crate::app::renderer::end_shared_renderer(app, crate::app::page_share::Engine::Desktop, &format!("stopped answering (the {label} page)")) {
                beat(label);
                continue;
            }
        }
        let Some(what) = gone else { continue };
        if revives >= MAX_REVIVES {
            // The page is dead but was still marked ready: hide it and clear the mark before
            // giving up, or come_back() showed the dead window again at once and the taskbar was
            // hidden again behind it (stability pass, L1).
            eprintln!("[Lens UI] The {label} page {what} again; it was reloaded {MAX_REVIVES} times, so it stays hidden while Lens keeps trying.");
            set_failed(label, true);
            hide(app, label);
            surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
            give_up();
            come_back(app, label, original);
            revives = 0;
            beat(label);
            continue;
        }
        revives += 1;
        tick(label, "reloading");
        surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
        if !recover_now(app, label, original, what) {
            give_up();
            come_back(app, label, original);
            revives = 0;
            beat(label);
            continue;
        }
        beat(label);
        // A reload can come up on a new WebView2 controller; make sure it is watched too.
        crate::app::renderer::watch_window(app, label);
        if !crate::app::renderer::is_watched(label) {
            eprintln!("[Lens UI] The {label} page is not watched for renderer exits yet; the heartbeat probe covers it.");
        }
    }
}

/// What a missed heartbeat means.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Liveness {
    Alive,
    /// The page could not answer because the main thread (which carries every page's IPC) was
    /// stuck: leave the page alone.
    MainThreadBusy,
    Dead,
}

/// Pure: the verdict for a page after a probe. Only a page that missed the probe while the main
/// thread was free is dead.
pub(crate) fn liveness(answered: bool, main_thread_busy: bool) -> Liveness {
    match (answered, main_thread_busy) {
        (true, _) => Liveness::Alive,
        (false, true) => Liveness::MainThreadBusy,
        (false, false) => Liveness::Dead,
    }
}

/// Whether the main thread is stuck now or was within `window` (the watch in app::mainwatch),
/// or does not answer a direct ping within a second.
fn main_thread_busy(app: &AppHandle, window: Duration) -> bool {
    crate::app::mainwatch::stalled_within(window) || main_thread_answers(app, Duration::from_secs(1)).is_none()
}

/// Brings the Windows taskbar back and tells the person once per run.
fn give_up() {
    static TOLD: AtomicBool = AtomicBool::new(false);
    crate::win_taskbar::set_native_taskbar_hidden(false);
    eprintln!("[Lens UI] The load guard gave up and brought the Windows taskbar back; it keeps retrying in the background.");
    if TOLD.swap(true, Ordering::SeqCst) {
        return;
    }
    crate::tester::log("error", "loadguard", "gave up; native taskbar restored");
    let message = "Lens could not load its dock or top bar, so it hid them and brought back the \
Windows taskbar.\n\nLens keeps trying in the background and puts them back by itself once they load. \
If they still don't load in a couple of minutes, Lens may restart itself. To restart Lens now, \
right-click its icon by the clock and choose Restart Lens. If this keeps happening, run \
Fix-My-Desktop.bat in the Lens folder.";
    crate::failsafe::thread::spawn(move || notify(message));
}

#[cfg(windows)]
pub(crate) fn notify(message: &str) {
    #[link(name = "user32")]
    extern "system" {
        fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, flags: u32) -> i32;
    }
    // MB_OK | MB_ICONWARNING | MB_SETFOREGROUND | MB_TOPMOST
    const FLAGS: u32 = 0x0000_0030 | 0x0001_0000 | 0x0004_0000;
    let text: Vec<u16> = message.encode_utf16().chain(std::iter::once(0)).collect();
    let title: Vec<u16> = "Lens".encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        MessageBoxW(0, text.as_ptr(), title.as_ptr(), FLAGS);
    }
}

#[cfg(not(windows))]
pub(crate) fn notify(message: &str) {
    eprintln!("[Lens UI] {message}");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_held_label_is_given_back_even_when_the_work_panics() {
        let set = Mutex::new(HashSet::new());
        {
            let held = HeldLabel::take(&set, "dock");
            assert!(held.is_some());
            assert!(HeldLabel::take(&set, "dock").is_none(), "one holder at a time");
            assert!(HeldLabel::take(&set, "topbar").is_some(), "other labels are free");
        }
        assert!(HeldLabel::take(&set, "dock").is_some(), "free again after the holder is gone");
        let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _held = HeldLabel::take(&set, "dock");
            panic!("the revive failed");
        }));
        assert!(r.is_err());
        assert!(HeldLabel::take(&set, "dock").is_some(), "a panic must not keep the label");
    }

    #[test]
    fn a_slow_answer_is_read_again_only_every_few_seconds() {
        let t0 = Instant::now();
        let mut s = Sampled::new(t0, false);
        let mut reads = 0;
        // 4.95 s of 50 ms passes: never re-read.
        for i in 1..100u32 {
            assert!(!s.get(t0 + Duration::from_millis(50) * i, || { reads += 1; true }));
        }
        assert_eq!(reads, 0);
        // At 5 s it is read once, and the new answer is kept for the next passes.
        assert!(s.get(t0 + COMPILING_SAMPLE_EVERY, || { reads += 1; true }));
        assert!(s.get(t0 + COMPILING_SAMPLE_EVERY + Duration::from_millis(50), || { reads += 1; false }));
        assert_eq!(reads, 1);
    }

    #[test]
    fn guarded_surfaces_wait_for_ready() {
        assert!(!may_show_with("dock", false, false, true));
        assert!(may_show_with("dock", true, false, true));
        assert!(!may_show_with("topbar", true, true, true));
        assert!(!may_show_with("desktopfolder", false, true, true));
    }

    #[test]
    fn nothing_guarded_shows_before_the_start_up_reveal() {
        assert!(!may_show_with("dock", true, false, false));
        assert!(!may_show_with("topbar", true, false, false));
        assert!(may_show_with("settings", false, false, false));
    }

    #[test]
    fn the_loading_bar_has_one_segment_per_guarded_page_in_its_order() {
        // public/boot.html draws three segments labelled Dock, Top Bar, Desktop.
        assert_eq!(GUARDED, &["dock", "topbar", "desktopfolder"]);
        let html = include_str!("../../../public/boot.html");
        assert_eq!(html.matches("class=\"seg\"").count(), GUARDED.len());
        assert!(html.contains("<span>Dock</span><span>Top Bar</span><span>Desktop</span>"));
    }

    #[test]
    fn other_surfaces_are_not_gated() {
        assert!(may_show_with("settings", false, false, true));
        assert!(may_show_with("command", false, true, true));
    }

    #[test]
    fn a_page_is_probed_only_after_a_whole_check_without_a_heartbeat() {
        let check = Duration::from_secs(20);
        assert!(!needs_probe(Some(Duration::from_secs(4)), check, false), "fresh heartbeat");
        assert!(needs_probe(Some(Duration::from_secs(25)), check, false), "missing for a whole check");
        assert!(!needs_probe(Some(Duration::from_secs(400)), check, true), "the PC slept");
        assert!(!needs_probe(None, check, false), "never reported (still loading)");
    }

    #[test]
    fn short_test_checks_never_probe_a_page_between_two_normal_heartbeats() {
        // The page beats every 5 s; with the E2E's 4 s check a 5 s gap must not trigger a probe.
        assert!(!needs_probe(Some(Duration::from_secs(5)), Duration::from_secs(4), false));
        assert!(needs_probe(Some(Duration::from_secs(7)), Duration::from_secs(4), false));
    }

    #[test]
    fn only_guarded_pages_have_a_heartbeat() {
        beat("settings");
        assert!(beat_age("settings").is_none());
        beat("desktopfolder");
        assert!(beat_age("desktopfolder").is_some_and(|a| a < Duration::from_secs(5)));
    }

    #[test]
    fn a_slow_window_call_never_holds_the_watch_thread() {
        let started = Instant::now();
        assert!(!bounded(Duration::from_millis(50), || thread::sleep(Duration::from_millis(400))));
        assert!(started.elapsed() < Duration::from_millis(300), "returned after the limit, not after the call");
        assert!(bounded(Duration::from_secs(2), || {}));
    }

    #[test]
    fn a_stuck_main_thread_does_not_use_up_the_ready_timeout() {
        let step = Duration::from_millis(100);
        assert_eq!(count_wait(Duration::from_secs(3), step, true), Duration::from_secs(3));
        assert_eq!(count_wait(Duration::from_secs(3), step, false), Duration::from_millis(3100));
    }

    #[test]
    fn pages_get_longer_while_lens_compiles_an_update() {
        assert_eq!(ready_budget(READY_TIMEOUT, false), READY_TIMEOUT);
        assert_eq!(ready_budget(READY_TIMEOUT, true), READY_TIMEOUT * BUSY_PC_FACTOR);
        // The hard cap still ends the wait, even through a long stall.
        assert!(PATIENCE_CAP > BUSY_PC_FACTOR);
    }

    #[test]
    fn a_page_is_only_dead_if_it_missed_the_probe_while_the_main_thread_was_free() {
        assert_eq!(liveness(true, false), Liveness::Alive);
        assert_eq!(liveness(true, true), Liveness::Alive);
        // Campton's log: Dock, Top Bar and desktop tab all "stopped answering" during one stall.
        assert_eq!(liveness(false, true), Liveness::MainThreadBusy);
        assert_eq!(liveness(false, false), Liveness::Dead);
    }

    #[test]
    fn a_page_that_stays_gone_restarts_lens_once_in_a_while_and_never_into_no_memory() {
        let gap = PAGES_RESTART_GAP.as_secs();
        let now = 10 * gap;
        assert_eq!(pages_restart(None, now, false, Some(4000), true), PagesRestart::Go);
        assert_eq!(pages_restart(None, now, false, None, true), PagesRestart::Go, "unknown memory doesn't hold it");
        assert_eq!(pages_restart(Some(now - gap + 60), now, false, Some(4000), true), PagesRestart::TooSoon);
        assert_eq!(pages_restart(Some(now - gap - 1), now, false, Some(4000), true), PagesRestart::Go);
        assert_eq!(pages_restart(None, now, true, Some(4000), true), PagesRestart::Building);
        assert_eq!(pages_restart(None, now, false, Some(RESTART_MIN_FREE_MB - 1), true), PagesRestart::LowMemory);
        assert_eq!(pages_restart(None, now, false, Some(4000), false), PagesRestart::NoWayBack);
        // Wired into come_back, after the quiet tries.
        let src = include_str!("loadguard.rs").replace("\r\n", "\n");
        let body = &src[src.find("fn come_back(").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        assert!(body.contains("tries >= RESTART_AFTER_TRIES && restart_for_pages(app, label)"));
    }

    #[test]
    fn a_stuck_shared_renderer_is_ended_before_the_page_is_reloaded() {
        let src = include_str!("loadguard.rs").replace("\r\n", "\n");
        let body = &src[src.find("fn keep_alive(").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let ends = body.find("renderer::end_shared_renderer(app").expect("the probe path ends the shared renderer");
        assert!(ends < body.find("recover_now(app, label, original, what)").unwrap(), "before any reload into it");
    }

    #[test]
    fn the_guard_sleeps_until_a_page_could_be_late() {
        let (s, left) = (Duration::from_secs, Duration::from_secs(20));
        assert_eq!(guard_nap(Some(s(1)), Some(s(5)), left), s(7), "beating on time: until it would be asked");
        assert_eq!(guard_nap(None, None, left), s(2), "no beat yet: look again soon");
        assert_eq!(guard_nap(Some(s(1)), Some(s(5)), s(3)), s(3), "never past the check");
        assert_eq!(guard_nap(Some(s(30)), Some(s(5)), left), Duration::from_millis(100), "due now, and never a busy loop");
    }

    #[test]
    fn a_page_that_went_quiet_is_asked_at_once() {
        // CAMPTOP 2026-12-22: a frozen engine's windows stayed on screen for 38 s, waiting for the
        // 20 s check and two 5 s probes.
        let s = Duration::from_secs;
        assert!(early_probe(Some(s(8)), Some(s(5))));
        assert!(!early_probe(Some(s(7)), Some(s(5))), "one late beat is not a freeze");
        assert!(!early_probe(Some(s(30)), Some(s(60))), "a hidden page's slowed timers: the regular check covers it");
        assert!(!early_probe(Some(s(30)), None), "no rhythm yet, or Lens noted the beat itself");
        assert!(!early_probe(None, Some(s(5))));
        assert!(QUIET_AFTER + FIRST_PROBE_WAIT <= s(12), "a frozen engine is off screen in about ten seconds");
        // A beat Lens notes itself (after a reload, after sleep) starts the rhythm again.
        asked().lock().unwrap().insert("quiet-gap-test".into());
        gaps().lock().unwrap().insert("quiet-gap-test".into(), s(5));
        beat("quiet-gap-test");
        assert_eq!(last_gap("quiet-gap-test"), None);
        // The page's own heartbeat is the one that counts, and it vouches for its engine.
        let cmds = include_str!("../commands/surfaces.rs").replace("\r\n", "\n");
        let alive = &cmds[cmds.find("pub(crate) fn surface_alive_cmd(").unwrap()..];
        assert!(alive[..alive.find("\n}\n").unwrap()].contains("loadguard::heard(&label)"));
        let src = include_str!("loadguard.rs").replace("\r\n", "\n");
        let heard = &src[src.find("pub(crate) fn heard(").unwrap()..];
        assert!(heard[..heard.find("\n}\n").unwrap()].contains("renderer::engine_answers(label)"));
        // The first missed ask steps the engine aside; only the second can end its renderer.
        let body = &src[src.find("fn keep_alive(").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let aside = body.find("renderer::suspect(").expect("the engine steps aside on the first missed ask");
        assert!(aside < body.find("renderer::end_shared_renderer(app").unwrap());
        assert!(body.contains("if !main_thread_busy(app"), "not when Lens's own main thread is what's stuck");
    }

    #[test]
    fn retries_back_off() {
        assert!(RETRY_BACKOFF_SECS.windows(2).all(|w| w[0] < w[1]));
        assert_eq!(RETRY_BACKOFF_SECS.len(), 3);
    }
}
