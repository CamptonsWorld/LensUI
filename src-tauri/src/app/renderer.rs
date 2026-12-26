//! Renderer watchdog (B-31, docs/FAILSAFE.md §1).
//!
//! Every Lens window is a WebView2. When the renderer process behind one exits (it crashed, ran
//! out of memory, or something killed it), WebView2 raises `ProcessFailed` on that webview and the
//! window is left showing nothing. Before this module Lens only noticed through the heartbeat of
//! the three always-on pages, minutes later and only while the window was visible.
//!
//! Now there is one path:
//!   * the always-on pages (Dock, Top Bar, desktop tab) are marked dead here, and the load guard
//!     reloads them on its next look (within a second), logging "<label> page stopped answering";
//!   * every other window is reloaded at once, logged once per window.
//!
//! A page that throws while rendering is not a renderer failure: its own boundary
//! (`src/failsafe/SurfaceBoundary.tsx`) shows its notice and reloads it.
//!
//! Crash recovery (docs/plans/stability-pass.md, "Wave 2c", CAMPTOP 2026-12-18 and 12-22):
//!   * **A dead page never stays on screen.** Lens's pages share one renderer
//!     (app/page_share.rs), so when it dies under a memory spike every page dies with it. Only the
//!     three guarded pages were hidden; the Docks on the other screens (windows as tall as most of
//!     their screen) were left showing WebView2's error page or a frozen frame. Now the window of
//!     any page whose renderer failed is cloaked at once ([`step_aside`]: a call to the
//!     compositor, no message to the window) and comes back when its page says it is ready again
//!     ([`page_back`], from `surface_ready_cmd`).
//!   * **A hung renderer is ended, not reloaded into.** `RENDER_PROCESS_UNRESPONSIVE` means the
//!     renderer is still there, stuck. With shared renderers every reload goes back into the same
//!     stuck process: on 2026-12-18 the Dock, Top Bar and desktop tab stayed dead for almost seven
//!     hours while the load guard reloaded them again and again. Now, once a page that should
//!     answer doesn't, Lens ends the renderer behind its own pages ([`end_shared_renderer`]);
//!     WebView2 reports every page's renderer as exited, and each page loads in a fresh one.
//!   * **Only the engine that hung.** The Dock, Top Bar and desktop tab run in one shared renderer
//!     and every other page in another (app/page_share.rs, docs/plans/engine-split.md). The check,
//!     the limit and the end are all per engine, so a stuck Backdrop never takes the Dock down.
//!   * **A freeze clears in seconds.** WebView2 only reports a hung renderer once someone clicks
//!     into it, so on CAMPTOP (2026-12-22) a frozen engine kept its windows on screen for 38 s,
//!     until the load guard's 20 s check found it. Now the guard asks a page that went quiet at
//!     once, and when the first ask goes unanswered every window of that engine steps aside
//!     ([`suspect`]). A heartbeat from any page of the engine brings them back ([`engine_answers`]);
//!     otherwise the renderer is ended as above.

use crate::app::page_share::{engine_of, Engine};
use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};


fn dead() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// What a `ProcessFailed` of this kind means for the page. Kinds are WebView2's
/// `COREWEBVIEW2_PROCESS_FAILED_KIND` values.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Failure {
    /// The page's renderer is gone or hung: the page must be reloaded.
    PageGone,
    /// A helper process (GPU, utility, a frame's renderer) failed; WebView2 recovers by itself.
    Ignore,
}

pub(crate) fn classify(kind: i32) -> Failure {
    match kind {
        // BROWSER_PROCESS_EXITED, RENDER_PROCESS_EXITED, RENDER_PROCESS_UNRESPONSIVE
        0..=2 => Failure::PageGone,
        _ => Failure::Ignore,
    }
}

/// `FRAME_RENDER_PROCESS_EXITED`: a frame inside the page went, the page itself is fine.
const FRAME_EXITED: i32 = 3;

/// Whether this failure took a wallpaper's own frame. Any other page's frames load again when the
/// page does.
pub(crate) fn frame_gone(label: &str, kind: i32) -> bool {
    kind == FRAME_EXITED && crate::backdrop_guard::is_backdrop_label(label)
}

/// A helper process ended and WebView2 starts another: one line for each kind on each page, so a
/// report of a flickering or blank page has something to go on.
fn log_helper(label: &str, kind: i32) {
    static SAID: OnceLock<Mutex<HashSet<(String, i32)>>> = OnceLock::new();
    let said = SAID.get_or_init(Default::default);
    if said.lock().unwrap_or_else(|e| e.into_inner()).insert((label.to_string(), kind)) {
        crate::tester::log("warn", "renderer", &format!("{label}: a WebView2 helper exited (kind {kind}); it restarts by itself"));
    }
}

/// WebView2's own browser process ended (`BROWSER_PROCESS_EXITED`). Every Lens page goes with it
/// and none can be reloaded: the controllers are dead.
pub(crate) fn browser_gone(kind: i32) -> bool {
    kind == 0
}

/// Called by the load guard: true once if the renderer behind `label` died since the last call.
pub(crate) fn take_dead(label: &str) -> bool {
    dead().lock().unwrap_or_else(|e| e.into_inner()).remove(label)
}

/// A Lens Browser tab (`tab-<id>`, browser/host.rs). Tabs run in their own WebView2 profile, with
/// their own browser process, and the browser handles their failures itself
/// (`browser::host::engine_failed`: a notice in the tab).
pub(crate) fn is_browser_tab(label: &str) -> bool {
    label.starts_with("tab-")
}

/// What Lens does about one renderer failure. Pure data: [`on_failure`] decides it, the
/// `ProcessFailed` handler carries it out.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Response {
    /// Take the window off screen until its page is back ([`step_aside`]).
    pub(crate) hide: bool,
    /// Reload the page now, through WebView2.
    pub(crate) reload: bool,
    /// The renderer is hung and Lens's pages share it: end it, once it is confirmed stuck
    /// ([`end_when_hung`]), so every page loads again in a fresh one.
    pub(crate) end_hung: bool,
}

/// `RENDER_PROCESS_UNRESPONSIVE`: the renderer is there but stuck.
pub(crate) fn hung(kind: i32) -> bool {
    kind == 2
}

/// Whether the window of a page whose renderer failed should step out of the way. Not Lens
/// Browser's tabs (their own engine, their own notice), not its chrome (it shares a window with
/// the tabs, which would vanish with it), not the start-up bar (it never reports ready), and not
/// Backdrop (its own guard closes it, app/backdrop_guard.rs).
pub(crate) fn steps_aside(label: &str) -> bool {
    !is_browser_tab(label)
        && label != crate::browser::host::UI_LABEL
        && label != "boot"
        && !crate::backdrop_guard::is_backdrop_label(label)
}

/// A renderer behind `label` failed. Guarded pages are left to the load guard; the rest reload.
/// `shared`: Lens's pages share one renderer this run (app/page_share.rs).
pub(crate) fn on_failure(label: &str, kind: i32, shared: bool) -> Response {
    let nothing = Response::default();
    if frame_gone(label, kind) {
        // An HTML wallpaper runs in a frame of its own. WebView2 leaves its error page there and
        // says nothing more, so Backdrop is held and built again like after any other failure.
        crate::tester::log("error", "renderer", &format!("{label} wallpaper frame exited (kind {kind})"));
        crate::backdrop_guard::page_failed(label, kind);
        return nothing;
    }
    if classify(kind) == Failure::Ignore {
        log_helper(label, kind);
        return nothing;
    }
    if is_browser_tab(label) {
        // A web page crashing, or the tabs' own browser process ending, is not Lens's engine
        // going: it must never restart all of Lens (the Dock and Top Bar with it), nor reload a
        // site over and over (stability pass, L5).
        return nothing;
    }
    crate::tester::log("error", "renderer", &format!("{label} renderer exited (kind {kind})"));
    eprintln!("[Lens UI] The {label} page's renderer exited (kind {kind}).{}", memory_note());
    if !hung(kind) {
        // Gone, not stuck: the page now waits to report ready after its reload. A heartbeat from
        // another page of its engine must not bring its window back early ([`engine_answers`]).
        hung_pages().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    }
    let hide = steps_aside(label);
    // Backdrop is never reloaded in place: the page that just failed would fail again, in the
    // renderer Lens's other pages share. It is held and built again later (backdrop_guard.rs).
    // Closing its window does not free a stuck renderer that other pages keep, so a hung one is
    // still ended.
    if crate::backdrop_guard::is_backdrop_label(label) && !browser_gone(kind) {
        crate::backdrop_guard::page_failed(label, kind);
        return Response { end_hung: hung(kind) && shared, ..nothing };
    }
    if browser_gone(kind) {
        // Reloading cannot help: start a fresh Lens (or, failing that, give Windows back).
        #[cfg(not(test))]
        crate::app::loadguard::browser_gone();
        return Response { hide, ..nothing };
    }
    if hung(kind) && shared {
        // A reload would go back into the same stuck renderer (see the module notes).
        hung_pages().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
        return Response { hide, end_hung: true, ..nothing };
    }
    Response { hide, reload: reload_or_hand_over(label), ..nothing }
}

/// Guarded pages go to the load guard; any other page may be reloaded now, within its budget.
/// True when the caller should reload the page itself.
fn reload_or_hand_over(label: &str) -> bool {
    if crate::app::loadguard::GUARDED.contains(&label) {
        dead().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
        // Not in unit tests: reaching the load guard from a test pulls window code into the test
        // binary, which then needs the app manifest to start (STATUS_ENTRYPOINT_NOT_FOUND).
        #[cfg(not(test))]
        crate::app::loadguard::kick(label);
        false
    } else if reload_allowed(label, std::time::Instant::now()) {
        true
    } else {
        // A page that keeps dying (low memory, a GPU fault) is not reloaded forever: that loop
        // can take a weak PC down with it (docs/SAFETY_STANDARDS.md S2). Its window stays out of
        // the way, and the page is tried once more when its budget is back.
        crate::tester::log("error", "renderer", &format!("{label} keeps crashing; not reloading it again for now"));
        eprintln!("[Lens UI] The {label} page keeps crashing; Lens stops reloading it for a few minutes.");
        #[cfg(not(test))]
        reload_later(label.to_string());
        false
    }
}

/// " Windows has N MB of memory left." when the PC is short of it (under 2 GB of commit), so a
/// failure in lens.log says whether memory was behind it.
fn memory_note() -> String {
    match crate::backdrop_guard::commit_free_mb() {
        Some(mb) if mb < 2048 => format!(" Windows has {mb} MB of memory left."),
        _ => String::new(),
    }
}

/// At most this many automatic reloads of one page ...
const MAX_RELOADS: usize = 3;
/// ... within this window.
const RELOAD_WINDOW: std::time::Duration = std::time::Duration::from_secs(300);

fn reload_history() -> &'static Mutex<HashMap<String, Vec<std::time::Instant>>> {
    static H: OnceLock<Mutex<HashMap<String, Vec<std::time::Instant>>>> = OnceLock::new();
    H.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Whether `label` may be reloaded once more now, and records the reload when it may.
fn reload_allowed(label: &str, now: std::time::Instant) -> bool {
    let mut all = reload_history().lock().unwrap_or_else(|e| e.into_inner());
    budget_take(all.entry(label.to_string()).or_default(), now)
}

fn budget_take(history: &mut Vec<std::time::Instant>, now: std::time::Instant) -> bool {
    history.retain(|t| now.duration_since(*t) < RELOAD_WINDOW);
    if history.len() >= MAX_RELOADS {
        return false;
    }
    history.push(now);
    true
}

// ---------------------------------------------------------------------------------------------
// A dead page never stays on screen.
// ---------------------------------------------------------------------------------------------

/// Windows whose page is down, by label, with the top-level window that was cloaked.
fn down() -> &'static Mutex<HashMap<String, isize>> {
    static MAP: OnceLock<Mutex<HashMap<String, isize>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

/// True while the page behind `label` is down: its window is off screen and must not take clicks.
pub(crate) fn is_down(label: &str) -> bool {
    down().lock().unwrap_or_else(|e| e.into_inner()).contains_key(label)
}

/// True if `hwnd` is the window of a page that is down (the hang cloak leaves it cloaked).
pub(crate) fn is_down_window(hwnd: isize) -> bool {
    hwnd != 0 && down().lock().unwrap_or_else(|e| e.into_inner()).values().any(|h| *h == hwnd)
}

/// Takes the window of a page whose renderer failed off screen. Cloaking is a call to the
/// compositor, not to the window: it sends no message, so it is safe in the `ProcessFailed`
/// handler, and the window's own show and hide logic (the Docks' ticks, Settings, Search) carries
/// on untouched underneath. The window comes back in [`page_back`].
pub(crate) fn step_aside(label: &str, top: isize) {
    if top == 0 {
        return;
    }
    let first = down().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string(), top).is_none();
    if crate::app::hang_cloak::set_cloak(top, true) && first {
        eprintln!("[Lens UI] The {label} window steps out of the way until its page is back.");
    }
}

/// The page behind `label` reported ready (`surface_ready_cmd`): its window comes back if it had
/// stepped out of the way. Nothing happens for a page that was never down.
pub(crate) fn page_back(label: &str) {
    let top = down().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    hung_pages().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    if let Some(top) = top {
        // Not while the main thread is frozen and the hang cloak has every window out of the way:
        // it brings this one back with the others.
        if !crate::app::hang_cloak::cloaked() {
            crate::app::hang_cloak::set_cloak(top, false);
        }
        eprintln!("[Lens UI] The {label} page is back.");
    }
}

/// A window was closed: forget it (a window built again under the same label is a new window).
pub(crate) fn forget(label: &str) {
    down().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    hung_pages().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    tops().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    // The window built next may get its page at the same address: without this it would pass for
    // the one already watched, and go unwatched.
    watched_labels().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    #[cfg(windows)]
    let _ = WATCHED.try_with(|w| w.borrow_mut().remove(label));
}

/// The top-level window of every watched page, by label, as WebView2 named it when the page was
/// registered: what [`suspect`] takes off screen without asking the main thread anything.
fn tops() -> &'static Mutex<HashMap<String, isize>> {
    static MAP: OnceLock<Mutex<HashMap<String, isize>>> = OnceLock::new();
    MAP.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Pure: of the watched pages, the windows to take off screen when `engine` stops answering. Only
/// pages that step aside at all, and not one that is already down. `split`: the two engines run
/// apart this run; when they don't, one renderer holds every page, and every page goes.
pub(crate) fn to_suspect(engine: Engine, split: bool, tops: &HashMap<String, isize>, down: impl Fn(&str) -> bool) -> Vec<(String, isize)> {
    let mut out: Vec<(String, isize)> = tops
        .iter()
        .filter(|(label, top)| **top != 0 && (!split || engine_of(label) == engine) && steps_aside(label) && !down(label))
        .map(|(label, top)| (label.clone(), *top))
        .collect();
    out.sort();
    out
}

/// A page of `engine` did not answer the load guard's first ask (`quiet` names it): every window
/// of that engine steps out of the way while the guard asks once more, so a frozen engine stops
/// covering the screen in seconds. They wait as hung: a heartbeat from the engine brings them
/// back ([`engine_answers`]), and if it is ended they reload and come back when ready.
pub(crate) fn suspect(engine: Engine, quiet: &str) {
    if !shared() {
        // Each page has a renderer of its own: one quiet page says nothing about the others.
        return;
    }
    let tops = tops().lock().unwrap_or_else(|e| e.into_inner()).clone();
    let pages = to_suspect(engine, crate::app::page_share::split(), &tops, is_down);
    if pages.is_empty() {
        return;
    }
    eprintln!(
        "[Lens UI] The {quiet} page did not answer; {} window(s) of its engine step out of the way while Lens checks its renderer.{}",
        pages.len(),
        memory_note()
    );
    for (label, top) in pages {
        hung_pages().lock().unwrap_or_else(|e| e.into_inner()).insert(label.clone());
        step_aside(&label, top);
    }
}

/// A page sent its own heartbeat (`surface_alive_cmd`): its engine's renderer is running, so every
/// page of that engine that was waiting as hung comes back as it is.
pub(crate) fn engine_answers(label: &str) {
    let engine = engine_of(label);
    let split = crate::app::page_share::split();
    let any = hung_pages().lock().unwrap_or_else(|e| e.into_inner()).iter().any(|l| !split || engine_of(l) == engine);
    if !any {
        return;
    }
    // One engine this run: the renderer that answered holds every page.
    let pages = if split { take_hung(engine) } else { hung_pages().lock().unwrap_or_else(|e| e.into_inner()).drain().collect() };
    if !pages.is_empty() {
        eprintln!("[Lens UI] The {label} page answers again; {} window(s) of its engine come back.", pages.len());
    }
    for page in &pages {
        page_back(page);
    }
}

/// After its reload budget ran out, the page is tried once more when the budget is back, so a
/// window like Settings or Search isn't left off screen for the rest of the run.
#[cfg(not(test))]
fn reload_later(label: String) {
    let _ = std::thread::Builder::new().name("lens-renderer-later".into()).spawn(move || {
        std::thread::sleep(RELOAD_WINDOW);
        if !is_down(&label) || !reload_allowed(&label, std::time::Instant::now()) {
            return;
        }
        use tauri::Manager;
        let Some(app) = crate::app::loadguard::app() else { return };
        if let Some(win) = app.get_webview_window(&label) {
            eprintln!("[Lens UI] Trying the {label} page again.");
            reload_page(&win);
        }
    });
}

// ---------------------------------------------------------------------------------------------
// A hung renderer is ended, not reloaded into.
// ---------------------------------------------------------------------------------------------

/// Pages WebView2 reported as hung whose outcome is not known yet.
fn hung_pages() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Whether Lens's pages share one renderer this run (app/page_share.rs).
pub(crate) fn shared() -> bool {
    crate::app::page_share::args().is_some_and(|a| a.split_whitespace().any(|x| x == crate::app::page_share::SHARE_ARG))
}

/// Two ends of the shared renderer at least this far apart ...
const END_GAP: std::time::Duration = std::time::Duration::from_secs(60);
/// ... and at most this many ...
const MAX_ENDS: usize = 3;
/// ... in this long. Past that, Lens's own pages can't stay up on this PC right now: the load
/// guard brings the Windows taskbar back and, if they still don't come back, starts a fresh Lens.
const END_WINDOW: std::time::Duration = std::time::Duration::from_secs(30 * 60);

/// Pure: whether the shared renderer may be ended once more at `now`, given the earlier ends.
/// Records the end when it may.
pub(crate) fn end_allowed(history: &mut Vec<std::time::Instant>, now: std::time::Instant) -> bool {
    history.retain(|t| now.duration_since(*t) < END_WINDOW);
    if history.len() >= MAX_ENDS || history.last().is_some_and(|t| now.duration_since(*t) < END_GAP) {
        return false;
    }
    history.push(now);
    true
}

/// An end this fresh covers whoever asks again: WebView2's report about each page is on its way,
/// and a plain reload beside it loaded the Dock and the desktop tab twice (CAMPTOP, 2026-12-22).
const JUST_ENDED: std::time::Duration = std::time::Duration::from_secs(15);

/// Pure: the engine was ended (or is being ended by another thread) moments before `now`.
pub(crate) fn just_ended(history: &[std::time::Instant], now: std::time::Instant) -> bool {
    history.last().is_some_and(|t| now.saturating_duration_since(*t) < JUST_ENDED)
}

/// Earlier ends, per engine: Backdrop's trouble never uses up the Dock's budget.
fn end_history(engine: Engine) -> &'static Mutex<Vec<std::time::Instant>> {
    static DESKTOP: Mutex<Vec<std::time::Instant>> = Mutex::new(Vec::new());
    static REST: Mutex<Vec<std::time::Instant>> = Mutex::new(Vec::new());
    match engine {
        Engine::Desktop => &DESKTOP,
        Engine::Rest => &REST,
    }
}

/// Takes the pages of `engine` out of the ones waiting for an outcome.
fn take_hung(engine: Engine) -> Vec<String> {
    let mut all = hung_pages().lock().unwrap_or_else(|e| e.into_inner());
    let (mine, others) = all.drain().partition(|l: &String| engine_of(l) == engine);
    *all = others;
    mine.into_iter().collect()
}

/// WebView2 reported a page's renderer as hung, and Lens's pages share it. Waits a moment for the
/// other pages' reports, asks a page of the same engine for an answer (the load guard's probe),
/// and only ends the renderer if none comes. One check at a time per engine; its outcome covers
/// every page of that engine reported hung meanwhile.
#[cfg(not(test))]
fn end_when_hung(label: String) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static DESKTOP: AtomicBool = AtomicBool::new(false);
    static REST: AtomicBool = AtomicBool::new(false);
    let engine = engine_of(&label);
    let checking: &'static AtomicBool = if engine == Engine::Desktop { &DESKTOP } else { &REST };
    if checking.swap(true, Ordering::SeqCst) {
        return;
    }
    let spawned = std::thread::Builder::new().name("lens-renderer-hung".into()).spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(2));
        let outcome = crate::app::loadguard::app().map(|app| {
            let answers = crate::app::loadguard::shared_renderer_answers(&app, &label);
            (app, answers)
        });
        let pages = take_hung(engine);
        match outcome {
            Some((_, Some(true))) => {
                // Busy, not stuck: it answered after all. Its pages come back as they are.
                eprintln!("[Lens UI] The shared renderer answers again after the {label} page was reported hung; leaving it.");
                for page in &pages {
                    page_back(page);
                }
            }
            Some((app, _)) if end_shared_renderer(&app, engine, &format!("stopped answering (the {label} page)")) => {
                // WebView2 now reports every page's renderer as exited, and each one reloads.
            }
            Some((app, _)) => {
                // It may not be ended now (it was ended moments ago, or too often): fall back to
                // the plain path, so the guarded pages still go to the load guard.
                use tauri::Manager;
                for page in &pages {
                    if reload_or_hand_over(page) {
                        if let Some(win) = app.get_webview_window(page) {
                            reload_page(&win);
                        }
                    }
                }
            }
            None => {}
        }
        checking.store(false, Ordering::SeqCst);
    });
    if spawned.is_err() {
        checking.store(false, Ordering::SeqCst);
    }
}

/// Ends the renderer process behind one engine's pages, so each page loads again in a fresh one.
/// Only the renderers of Lens's own WebView2 environment, as WebView2 itself lists them: never its
/// browser process, and never Lens Browser's tabs (they live in environments of their own). Kept
/// to [`MAX_ENDS`] in [`END_WINDOW`], [`END_GAP`] apart. True when a renderer was ended, now or
/// moments ago ([`JUST_ENDED`]): its pages reload by themselves, and the caller only waits.
pub(crate) fn end_shared_renderer(app: &tauri::AppHandle, engine: Engine, why: &str) -> bool {
    if !shared() {
        return false;
    }
    let now = std::time::Instant::now();
    let (moments_ago, allowed) = {
        let mut history = end_history(engine).lock().unwrap_or_else(|e| e.into_inner());
        (just_ended(&history, now), end_allowed(&mut history, now))
    };
    if moments_ago {
        return true;
    }
    if !allowed {
        eprintln!("[Lens UI] The shared renderer {why}, but it was ended moments ago or too often; leaving it to the load guard.");
        return false;
    }
    // Nothing was ended after all: the other pages must not wait for a reload that isn't coming.
    let not_ended = || {
        end_history(engine).lock().unwrap_or_else(|e| e.into_inner()).retain(|t| *t != now);
    };
    let pids = crate::app::page_share::renderers_of(engine, &renderers(app));
    if pids.is_empty() {
        not_ended();
        eprintln!("[Lens UI] The shared renderer {why}, but WebView2 named no renderer to end.");
        return false;
    }
    let ended: Vec<u32> = pids.into_iter().filter(|pid| end_process(*pid)).collect();
    if ended.is_empty() {
        not_ended();
        eprintln!("[Lens UI] The shared renderer {why}, but it could not be ended.");
        return false;
    }
    crate::tester::log("error", "renderer", &format!("shared renderer {why}; ended {ended:?}"));
    eprintln!(
        "[Lens UI] The {} renderer {why}; ended it (pid {}) so its pages load again in a fresh one.{}",
        if engine == Engine::Desktop { "Dock, Top Bar and desktop tab's" } else { "shared" },
        ended.iter().map(u32::to_string).collect::<Vec<_>>().join(", "),
        memory_note()
    );
    true
}

/// The renderer processes of Lens's own WebView2 environment, each with the addresses of its
/// pages, asked through one of the always-on pages (on the main thread, where WebView2 answers;
/// given up after 3 s). A WebView2 too old to list the pages names the processes alone; such a
/// version runs one engine anyway (app/page_share.rs).
#[cfg(windows)]
fn renderers(app: &tauri::AppHandle) -> Vec<(u32, Vec<String>)> {
    use tauri::Manager;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment13, ICoreWebView2Environment8, ICoreWebView2ProcessExtendedInfoCollection, ICoreWebView2ProcessInfo,
        ICoreWebView2_2, COREWEBVIEW2_PROCESS_KIND, COREWEBVIEW2_PROCESS_KIND_RENDERER,
    };
    use windows_core::Interface;

    unsafe fn renderer_pid(info: &ICoreWebView2ProcessInfo) -> Option<u32> {
        let mut kind = COREWEBVIEW2_PROCESS_KIND(0);
        let mut pid = 0i32;
        info.Kind(&mut kind).ok()?;
        info.ProcessId(&mut pid).ok()?;
        (kind == COREWEBVIEW2_PROCESS_KIND_RENDERER && pid > 0).then_some(pid as u32)
    }

    unsafe fn with_pages(infos: &ICoreWebView2ProcessExtendedInfoCollection) -> Vec<(u32, Vec<String>)> {
        let mut out = Vec::new();
        let mut count = 0u32;
        if infos.Count(&mut count).is_err() {
            return out;
        }
        for i in 0..count {
            let Ok(info) = infos.GetValueAtIndex(i) else { continue };
            let Some(pid) = info.ProcessInfo().ok().and_then(|p| renderer_pid(&p)) else { continue };
            let mut urls = Vec::new();
            if let Ok(frames) = info.AssociatedFrameInfos().and_then(|f| f.GetIterator()) {
                let mut more = windows_core::BOOL(0);
                while frames.HasCurrent(&mut more).is_ok() && more.as_bool() {
                    if let Ok(frame) = frames.GetCurrent() {
                        let mut source = windows_core::PWSTR::null();
                        if frame.Source(&mut source).is_ok() {
                            urls.push(webview2_com::take_pwstr(source));
                        }
                    }
                    if frames.MoveNext(&mut more).is_err() {
                        break;
                    }
                }
            }
            out.push((pid, urls));
        }
        out
    }

    let Some(win) = crate::app::loadguard::GUARDED.iter().find_map(|l| app.get_webview_window(l)) else {
        return Vec::new();
    };
    let (tx, rx) = std::sync::mpsc::channel();
    let asked = win.with_webview(move |pw| {
        crate::failsafe::guard::ffi_guard("renderer-pids", (), || unsafe {
            let Ok(env) = pw.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_2>()).and_then(|c| c.Environment()) else {
                return;
            };
            if let Ok(env13) = env.cast::<ICoreWebView2Environment13>() {
                let tx = tx.clone();
                let done = webview2_com::GetProcessExtendedInfosCompletedHandler::create(Box::new(move |_, infos| {
                    crate::failsafe::guard::ffi_guard("renderer-pages", (), || {
                        let _ = tx.send(infos.map(|i| with_pages(&i)).unwrap_or_default());
                    });
                    Ok(())
                }));
                if env13.GetProcessExtendedInfos(&done).is_ok() {
                    return;
                }
            }
            let Ok(infos) = env.cast::<ICoreWebView2Environment8>().and_then(|e| e.GetProcessInfos()) else { return };
            let mut count = 0u32;
            let _ = infos.Count(&mut count);
            let pids = (0..count).filter_map(|i| infos.GetValueAtIndex(i).ok()).filter_map(|p| renderer_pid(&p));
            let _ = tx.send(pids.map(|pid| (pid, Vec::new())).collect());
        });
    });
    if asked.is_err() {
        return Vec::new();
    }
    rx.recv_timeout(std::time::Duration::from_secs(3)).unwrap_or_default()
}

#[cfg(not(windows))]
fn renderers(_app: &tauri::AppHandle) -> Vec<(u32, Vec<String>)> {
    Vec::new()
}

/// Ends one WebView2 renderer and waits (up to 3 s) for it to be gone. Checks the process is still
/// WebView2's (`msedgewebview2.exe`) first, so a process id reused in between is never touched.
#[cfg(windows)]
fn end_process(pid: u32) -> bool {
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "OpenProcess"]
        fn rr_OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        #[link_name = "QueryFullProcessImageNameW"]
        fn rr_QueryFullProcessImageNameW(process: isize, flags: u32, name: *mut u16, size: *mut u32) -> i32;
        #[link_name = "TerminateProcess"]
        fn rr_TerminateProcess(process: isize, code: u32) -> i32;
        #[link_name = "WaitForSingleObject"]
        fn rr_WaitForSingleObject(handle: isize, ms: u32) -> u32;
        #[link_name = "CloseHandle"]
        fn rr_CloseHandle(handle: isize) -> i32;
    }
    const PROCESS_TERMINATE: u32 = 0x0001;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const SYNCHRONIZE: u32 = 0x0010_0000;
    // SAFETY: plain Win32 calls on a handle this function opens and closes.
    unsafe {
        let h = rr_OpenProcess(PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, 0, pid);
        if h == 0 {
            return false;
        }
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let name = if rr_QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len) != 0 {
            String::from_utf16_lossy(&buf[..len as usize])
        } else {
            String::new()
        };
        let ours = is_webview_renderer_exe(&name);
        let ended = ours && rr_TerminateProcess(h, 1) != 0;
        if ended {
            rr_WaitForSingleObject(h, 3000);
        }
        rr_CloseHandle(h);
        ended
    }
}

#[cfg(not(windows))]
fn end_process(_pid: u32) -> bool {
    false
}

/// Pure: whether a process image path is WebView2's (`msedgewebview2.exe`, any case or folder).
pub(crate) fn is_webview_renderer_exe(path: &str) -> bool {
    path.rsplit(['\\', '/']).next().is_some_and(|f| f.eq_ignore_ascii_case("msedgewebview2.exe"))
}

/// Starts watching the renderer behind `webview`. Called from the app-wide page-load hook, so
/// every Lens webview is covered, including windows created later.
///
/// Each webview is registered once. The dedupe is per webview, not per label: a window that is
/// closed and created again under the same label (the Dock after a layout change, for example)
/// gets a new WebView2 controller, and that one must be watched too. A label-keyed set left the
/// recreated Dock unwatched, so killing its renderer went unnoticed (`webview-killed` E2E).
pub(crate) fn watch<R: tauri::Runtime>(webview: &tauri::Webview<R>) {
    register(webview, webview.label().to_string(), 0);
}

/// Anything that can hand out its native webview: a bare webview (the page-load hook) or a
/// webview window (the load guard).
pub(crate) trait HostsWebview: Clone + Send + 'static {
    fn with_native(&self, f: impl FnOnce(tauri::webview::PlatformWebview) + Send + 'static);
}

impl<R: tauri::Runtime> HostsWebview for tauri::Webview<R> {
    fn with_native(&self, f: impl FnOnce(tauri::webview::PlatformWebview) + Send + 'static) {
        let _ = self.with_webview(f);
    }
}

impl<R: tauri::Runtime> HostsWebview for tauri::WebviewWindow<R> {
    fn with_native(&self, f: impl FnOnce(tauri::webview::PlatformWebview) + Send + 'static) {
        let _ = self.with_webview(f);
    }
}

/// Same as [`watch`], for a window by label. The load guard calls this for the always-on pages
/// once they report ready and after every reload, so they are watched even if every attempt from
/// the page-load hook came too early (idempotent: a controller already watched is skipped).
pub(crate) fn watch_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>, label: &str) {
    use tauri::Manager;
    if let Some(win) = app.get_webview_window(label) {
        register(&win, label.to_string(), 0);
    }
}

/// True once the renderer behind `label` is being watched (tests and diagnostics).
pub(crate) fn is_watched(label: &str) -> bool {
    watched_labels().lock().unwrap_or_else(|e| e.into_inner()).contains(label)
}

fn watched_labels() -> &'static Mutex<HashSet<String>> {
    static SET: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(HashSet::new()))
}

#[cfg(windows)]
thread_local! {
    /// The controller (by address) each label is currently watched on. Only the address is kept,
    /// never a COM reference: holding the controller would keep a closed window's page alive.
    /// Only touched inside `with_webview` callbacks, which all run on the main thread.
    static WATCHED: std::cell::RefCell<std::collections::HashMap<String, usize>> =
        std::cell::RefCell::new(std::collections::HashMap::new());
}

#[cfg(windows)]
fn register<W: HostsWebview>(webview: &W, label: String, attempt: u32) {
    let again = webview.clone();
    webview.with_native(move |pw| {
        use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_PROCESS_FAILED_KIND;
        use webview2_com::ProcessFailedEventHandler;
        crate::failsafe::guard::ffi_guard("renderer-register", (), || unsafe {
            use windows_core::Interface;
            let controller = pw.controller();
            let addr = controller.as_raw() as usize;
            if WATCHED.with(|w| w.borrow().get(&label) == Some(&addr)) {
                return;
            }
            let Ok(core) = controller.CoreWebView2() else {
                // Not ready yet. A page that loads only once (the Dock) gets no second page-load
                // event, so try again shortly instead of waiting for one.
                if attempt < 20 {
                    let label = label.clone();
                    crate::failsafe::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(250));
                        register(&again, label, attempt + 1);
                    });
                } else {
                    eprintln!("[Lens UI] Could not watch the {label} page's renderer (WebView2 not ready).");
                    crate::tester::log("warn", "renderer", &format!("could not watch the {label} renderer"));
                }
                return;
            };
            let for_handler = label.clone();
            // The top-level window this page fills, kept as a number (never a COM reference), so
            // the handler can take it off screen without asking the main thread anything.
            let mut fills = 0isize;
            let top = {
                #[link(name = "user32")]
                extern "system" {
                    #[link_name = "GetAncestor"]
                    fn rr_GetAncestor(hwnd: isize, flags: u32) -> isize;
                }
                const GA_ROOT: u32 = 2;
                // WebView2's own HWND type (its `windows` crate), read as a number.
                let mut parent = Default::default();
                if controller.ParentWindow(&mut parent).is_ok() && !parent.0.is_null() {
                    fills = parent.0 as isize;
                    rr_GetAncestor(parent.0 as isize, GA_ROOT)
                } else {
                    0
                }
            };
            let handler = ProcessFailedEventHandler::create(Box::new(move |sender, args| {
                crate::failsafe::guard::ffi_guard("renderer-failed", (), || {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND(0);
                    if let Some(args) = args.as_ref() {
                        let _ = args.ProcessFailedKind(&mut kind);
                    }
                    if crate::backdrop_guard::is_backdrop_label(&for_handler) && (classify(kind.0) != Failure::Ignore || frame_gone(&for_handler, kind.0)) {
                        crate::win_wallpaper::hide_failed_window(fills);
                    }
                    let response = on_failure(&for_handler, kind.0, shared());
                    if response.hide {
                        step_aside(&for_handler, top);
                    }
                    if response.reload {
                        if let Some(view) = sender.as_ref() {
                            let _ = view.Reload();
                        }
                    }
                    #[cfg(not(test))]
                    if response.end_hung {
                        end_when_hung(for_handler.clone());
                    }
                });
                Ok(())
            }));
            let mut token = 0i64;
            if core.add_ProcessFailed(&handler, &mut token).is_ok() {
                WATCHED.with(|w| w.borrow_mut().insert(label.clone(), addr));
                if top != 0 {
                    tops().lock().unwrap_or_else(|e| e.into_inner()).insert(label.clone(), top);
                }
                watched_labels().lock().unwrap_or_else(|e| e.into_inner()).insert(label.clone());
                crate::app::dropped_files::attach(&core, &label);
                eprintln!("[Lens UI] Watching the {label} page's renderer (attempt {attempt}, controller {addr:#x}).");
            } else {
                eprintln!("[Lens UI] Could not watch the {label} page's renderer (add_ProcessFailed failed).");
            }
        });
    });
}

#[cfg(not(windows))]
fn register<W: HostsWebview>(_webview: &W, _label: String, _attempt: u32) {}

/// Reloads the page behind `win` through WebView2 itself. Works when the page's renderer has
/// exited (that is what `Reload` is for), and needs no page address: asking a webview for its URL
/// is a call the main thread has to answer, and the load guard must never wait on that (B-31).
pub(crate) fn reload_page<R: tauri::Runtime>(win: &tauri::WebviewWindow<R>) {
    #[cfg(windows)]
    let _ = win.with_webview(|pw| {
        crate::failsafe::guard::ffi_guard("renderer-reload", (), || unsafe {
            if let Ok(core) = pw.controller().CoreWebView2() {
                let _ = core.Reload();
            }
        });
    });
    #[cfg(not(windows))]
    let _ = win.eval("location.reload()");
}

/// Puts keyboard focus inside the page of `win`, not just on its native window (B-12b).
///
/// `set_focus()` activates the window, but WebView2 only routes keys to the page once its
/// controller has been given focus (`MoveFocus`). Until then the first keys after a window is
/// shown, such as Enter right after Command opens with text in it, never reach the page at all:
/// the E2E traces showed no keydown even in the capture phase.
pub(crate) fn focus_page<R: tauri::Runtime>(win: &tauri::WebviewWindow<R>) {
    #[cfg(windows)]
    let _ = win.with_webview(|pw| {
        use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC;
        crate::failsafe::guard::ffi_guard("renderer-focus", (), || unsafe {
            let _ = pw.controller().MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        });
    });
    #[cfg(not(windows))]
    let _ = win;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_browser_tab_failing_never_restarts_lens_or_reloads_itself() {
        assert!(is_browser_tab("tab-3f2a"));
        assert!(!is_browser_tab("browser-ui") && !is_browser_tab("dock") && !is_browser_tab("topbar"));
        assert_eq!(on_failure("tab-3f2a", 0, true), Response::default(), "the tabs' own browser process ending is the browser's to handle");
        assert_eq!(on_failure("tab-3f2a", 1, true), Response::default(), "no automatic reload of a crashed site");
        assert_eq!(on_failure("tab-3f2a", 2, true), Response::default(), "a hung site never ends Lens's renderer");
    }

    #[test]
    fn a_dead_browser_process_starts_a_fresh_lens_instead_of_reloading() {
        assert!(browser_gone(0));
        assert!(!browser_gone(1) && !browser_gone(2) && !browser_gone(3));
        let r = on_failure("dock", 0, true);
        assert!(!r.reload, "nothing to reload: the controllers are gone");
        assert!(r.hide, "the dead windows step aside while the fresh Lens starts");
        // Line endings follow the checkout (CRLF on Windows runners).
        let src = include_str!("loadguard.rs").replace("\r\n", "\n");
        let body = &src[src.find("pub(crate) fn browser_gone()").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        assert!(body.contains("fresh_start::restart(&app"), "quit, and the guardian starts a fresh Lens");
    }

    #[test]
    fn only_page_failures_reload() {
        assert_eq!(classify(0), Failure::PageGone);
        assert_eq!(classify(1), Failure::PageGone);
        assert_eq!(classify(2), Failure::PageGone);
        assert_eq!(classify(3), Failure::Ignore);
        assert_eq!(classify(6), Failure::Ignore);
        // An HTML wallpaper is a frame: when that goes, the wallpaper has gone.
        assert!(frame_gone("wallpaper", 3) && frame_gone("wallpaper-1920_0", 3));
        assert!(!frame_gone("settings", 3) && !frame_gone("wallpaper", 6));
    }

    #[test]
    fn guarded_pages_are_left_to_the_load_guard() {
        assert!(!on_failure("dock", 1, true).reload);
        assert!(take_dead("dock"));
        assert!(!take_dead("dock"));
        assert!(on_failure("settings", 1, true).reload);
        assert!(!take_dead("settings"));
        assert_eq!(on_failure("settings", 6, true), Response::default());
    }

    #[test]
    fn every_dead_page_steps_out_of_the_way() {
        // CAMPTOP 2026-12-18 and 12-22: the Docks on the other screens were left showing a dead
        // page over most of their screen. Every Lens window steps aside now, guarded or not.
        for label in ["dock", "topbar", "desktopfolder"] {
            assert!(steps_aside(label), "{label}");
        }
        // (Guarded pages are not failed here: the load guard test owns their dead marks.)
        for label in ["dock-1920_0", "dock-m2560_m517", "deskwidgets", "palette"] {
            assert!(steps_aside(label), "{label}");
            assert!(on_failure(label, 1, true).hide, "{label} (exited)");
        }
        // Not Lens Browser's tabs or chrome, not the start-up bar, not Backdrop (its own guard).
        for label in ["tab-1", "tab-popup-2", crate::browser::host::UI_LABEL, "boot", "wallpaper"] {
            assert!(!steps_aside(label), "{label}");
        }
        assert!(!on_failure("palette", 6, true).hide, "a GPU process failing recovers by itself");
    }

    #[test]
    fn a_hung_shared_renderer_is_ended_not_reloaded_into() {
        let r = on_failure("dock-1920_0", 2, true);
        assert!(r.end_hung && r.hide && !r.reload, "{r:?}");
        let r = on_failure("desktopfolder", 2, true);
        assert!(r.end_hung && !take_dead("desktopfolder"), "the guard waits for the end, then reloads it");
        assert!(hung_pages().lock().unwrap().contains("desktopfolder"));
        // Pages that each have their own renderer: the old path, a reload.
        let r = on_failure("notifications", 2, false);
        assert!(!r.end_hung && r.reload, "{r:?}");
        page_back("dock-1920_0");
        page_back("desktopfolder");
        assert!(!hung_pages().lock().unwrap().contains("desktopfolder"), "a page that is back is no longer waiting");
    }

    #[test]
    fn each_engine_has_its_own_check_and_budget() {
        // Backdrop is held by its own guard, but a stuck renderer is still ended.
        assert!(!hung_pages().lock().unwrap().contains("wallpaper"));
        hung_pages().lock().unwrap().extend(["dock-77_7".to_string(), "snip-engine-test".to_string()]);
        let rest = take_hung(Engine::Rest);
        assert!(rest.contains(&"snip-engine-test".to_string()) && !rest.contains(&"dock-77_7".to_string()));
        assert!(hung_pages().lock().unwrap().contains("dock-77_7"), "the other engine's pages keep waiting");
        page_back("dock-77_7");
        assert!(!std::ptr::eq(end_history(Engine::Desktop), end_history(Engine::Rest)));
    }

    #[test]
    fn a_quiet_engine_steps_aside_and_comes_back_when_it_answers() {
        let mut tops = HashMap::new();
        for (label, top) in [("dock", 11), ("dock-1920_0", 12), ("topbar", 13), ("settings", 14), ("wallpaper", 15), ("desktopfolder", 0)] {
            tops.insert(label.to_string(), top);
        }
        let desktop = to_suspect(Engine::Desktop, true, &tops, |l| l == "topbar");
        assert_eq!(desktop, vec![("dock".to_string(), 11), ("dock-1920_0".to_string(), 12)], "not a window that is already down, nor one with no window");
        let rest = to_suspect(Engine::Rest, true, &tops, |_| false);
        assert_eq!(rest, vec![("settings".to_string(), 14)], "only that engine; Backdrop has its own guard");
        let one = to_suspect(Engine::Desktop, false, &tops, |_| false);
        assert_eq!(one.len(), 4, "one engine for every page: every window goes ({one:?})");
        // A page whose renderer exited is reloading: a heartbeat from its engine must not show its
        // window before the page reports ready.
        hung_pages().lock().unwrap().insert("palette-exit-test".into());
        let _ = on_failure("palette-exit-test", 1, true);
        assert!(!hung_pages().lock().unwrap().contains("palette-exit-test"));
        let src = include_str!("renderer.rs").replace("\r\n", "\n");
        let answers = &src[src.find("pub(crate) fn engine_answers(").unwrap()..];
        let answers = &answers[..answers.find("\n}\n").unwrap()];
        assert!(answers.contains("take_hung(engine)") && answers.contains("page_back(page)"));
        let suspect = &src[src.find("pub(crate) fn suspect(").unwrap()..];
        assert!(suspect[..suspect.find("\n}\n").unwrap()].contains("if !shared()"), "pages with their own renderers say nothing about each other");
        let register = &src[src.find("fn register<W: HostsWebview>(webview: &W").unwrap()..];
        assert!(register.contains("tops().lock()"), "every watched page's window is known before it freezes");
    }

    #[test]
    fn a_page_comes_back_when_it_reports_ready() {
        step_aside("settings-test", 0);
        assert!(!is_down("settings-test"), "no window, nothing stepped aside");
        down().lock().unwrap().insert("settings-test".into(), 77);
        assert!(is_down("settings-test") && is_down_window(77));
        page_back("settings-test");
        assert!(!is_down("settings-test") && !is_down_window(77));
        down().lock().unwrap().insert("closed-test".into(), 78);
        forget("closed-test");
        assert!(!is_down_window(78));
        let src = include_str!("../commands/surfaces.rs").replace("\r\n", "\n");
        let ready = &src[src.find("pub(crate) fn surface_ready_cmd(").unwrap()..];
        assert!(ready[..ready.find("\n}\n").unwrap()].contains("renderer::page_back(&label)"));
        let cloak = include_str!("hang_cloak.rs");
        assert!(cloak.contains("renderer::is_down_window(h)"), "the hang cloak leaves a dead page's window off screen");
    }

    #[test]
    fn the_shared_renderer_is_ended_at_most_three_times_in_half_an_hour() {
        let t0 = std::time::Instant::now();
        let s = std::time::Duration::from_secs;
        let mut h = Vec::new();
        assert!(end_allowed(&mut h, t0));
        assert!(!end_allowed(&mut h, t0 + s(20)), "not twice within a minute");
        assert!(end_allowed(&mut h, t0 + s(61)));
        assert!(end_allowed(&mut h, t0 + s(130)));
        assert!(!end_allowed(&mut h, t0 + s(400)), "a fourth end in half an hour is a PC that can't keep Lens up");
        assert!(end_allowed(&mut h, t0 + END_WINDOW + s(1)), "the budget comes back");
        // The Dock's, the Top Bar's and the desktop tab's guards all notice at once: the first one
        // ends it, the others wait for the reload that is coming.
        assert!(!just_ended(&[], t0));
        assert!(just_ended(&[t0], t0) && just_ended(&[t0], t0 + s(3)));
        assert!(!just_ended(&[t0], t0 + JUST_ENDED), "still stuck after that: the plain path");
        assert!(JUST_ENDED < END_GAP);
    }

    #[test]
    fn only_webview2_processes_are_ever_ended() {
        assert!(is_webview_renderer_exe(r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application\131.0\msedgewebview2.exe"));
        assert!(is_webview_renderer_exe("MSEDGEWEBVIEW2.EXE"));
        assert!(!is_webview_renderer_exe(r"C:\Windows\explorer.exe"));
        assert!(!is_webview_renderer_exe(r"C:\Program Files\Lens\lens-ui.exe"));
        assert!(!is_webview_renderer_exe(""));
    }

    #[test]
    fn a_page_that_keeps_dying_stops_reloading() {
        let t0 = std::time::Instant::now();
        let mut h = Vec::new();
        for _ in 0..MAX_RELOADS {
            assert!(budget_take(&mut h, t0));
        }
        assert!(!budget_take(&mut h, t0 + std::time::Duration::from_secs(10)), "fourth crash in 5 minutes");
        assert!(budget_take(&mut h, t0 + RELOAD_WINDOW + std::time::Duration::from_secs(1)), "budget comes back");
    }
}
