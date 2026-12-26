//! "Every display": a Dock on every monitor (docs/plans/roadmap-0.6.md, M2).
//!
//! The main Dock window ("dock") stays on the main display. Every other monitor gets its own Dock
//! window ("dock-<n>", the same page) that works there by itself: it hides and reveals at that
//! monitor's own edge, shows the running apps and their hover cards and previews, and never
//! travels between screens. Docks are added and removed when displays are plugged in or out, and
//! re-placed when a display's size or scaling changes.
//!
//! The page reports its pill, open flyout and "menu open" state through the same commands as the
//! main Dock; they are filed here by window label (see `commands::dock`).

use crate::app::fastwin::FastWin as _;
use crate::app::page_share::LensEngine as _;
use crate::*;
use std::collections::BTreeMap;
use std::time::{Duration, Instant};

/// Label prefix of the extra Dock windows.
pub(crate) const PREFIX: &str = "dock-";

/// True for an extra Dock window's label.
pub(crate) fn is_extra(label: &str) -> bool {
    label.starts_with(PREFIX)
}

/// Whether Docks go on every display: "Every display" (`cursor`, the default, or empty).
pub(crate) fn wanted(target_monitor: &str) -> bool {
    let t = target_monitor.trim();
    t.is_empty() || t.eq_ignore_ascii_case("cursor")
}

/// What an extra Dock's page last reported (CSS px inside its window).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Reports {
    pub pill: (i32, i32, i32, i32),
    pub flyout: (i32, i32, i32, i32),
    pub menu_open: bool,
}

static REPORTS: Mutex<BTreeMap<String, Reports>> = Mutex::new(BTreeMap::new());

fn with_reports<T>(f: impl FnOnce(&mut BTreeMap<String, Reports>) -> T) -> T {
    f(&mut REPORTS.lock().unwrap_or_else(|e| e.into_inner()))
}

pub(crate) fn report_pill(label: &str, x: f64, y: f64, w: f64, h: f64) {
    with_reports(|r| r.entry(label.to_string()).or_default().pill = (x.round() as i32, y.round() as i32, w.round() as i32, h.round() as i32));
}

pub(crate) fn report_flyout(label: &str, x: f64, y: f64, w: f64, h: f64) {
    with_reports(|r| r.entry(label.to_string()).or_default().flyout = (x.round() as i32, y.round() as i32, w.round() as i32, h.round() as i32));
}

pub(crate) fn set_menu_open(label: &str, open: bool) {
    with_reports(|r| r.entry(label.to_string()).or_default().menu_open = open);
}

pub(crate) fn reports(label: &str) -> Reports {
    with_reports(|r| r.get(label).copied().unwrap_or_default())
}

fn forget(label: &str) {
    with_reports(|r| {
        r.remove(label);
    });
    LOADED.lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    // Each page reports ready under its own label now; a closed Dock's label goes with it, so a
    // later Dock on a screen at the same spot starts out not ready.
    crate::commands::surfaces::surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
}

/// Set once the first `sync` has planned the extra Docks (and started building any).
static SYNCED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// Extra Docks whose page has finished loading (`on_page_load`).
static LOADED: Mutex<std::collections::BTreeSet<String>> = Mutex::new(std::collections::BTreeSet::new());

/// An extra Dock's page has loaded (lib.rs `on_page_load`).
pub(crate) fn page_loaded(label: &str) {
    if is_extra(label) {
        LOADED.lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
    }
}

/// Pure: every display's Dock is ready to appear with the main one: they have been planned, none
/// is still being built, and every one that exists has loaded its page.
pub(crate) fn all_ready_with(synced: bool, building: usize, existing: &[String], loaded: &std::collections::BTreeSet<String>) -> bool {
    synced && building == 0 && existing.iter().all(|l| loaded.contains(l))
}

/// Whether the Docks on the other displays are built and loaded, so the start-up reveal can show
/// every Dock in one moment (DESIGN.md §9.4). Never waits on the main thread.
pub(crate) fn all_ready(app: &AppHandle) -> bool {
    let existing: Vec<String> = app.webview_windows().into_keys().filter(|l| is_extra(l)).collect();
    let building = BUILDING.lock().unwrap_or_else(|e| e.into_inner()).len();
    let loaded = LOADED.lock().unwrap_or_else(|e| e.into_inner()).clone();
    all_ready_with(SYNCED.load(std::sync::atomic::Ordering::SeqCst), building, &existing, &loaded)
}

/// One monitor as the planner sees it: its top-left corner (the key that survives a re-plug)
/// and whether it is the main display.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Display {
    pub x: i32,
    pub y: i32,
    pub primary: bool,
}

/// Pure: the extra Dock for every display but the main one, labelled by the display's corner so
/// a Dock keeps its window when other displays come and go. With one display (or "Every display"
/// off) there are none.
pub(crate) fn plan(displays: &[Display], on: bool) -> Vec<(String, (i32, i32))> {
    if !on || displays.len() < 2 {
        return Vec::new();
    }
    // No display flagged as main (seen while Windows rearranges): keep the first one for the main Dock.
    let main = displays.iter().position(|d| d.primary).unwrap_or(0);
    let mut out: Vec<(String, (i32, i32))> = Vec::new();
    for (_, d) in displays.iter().enumerate().filter(|(i, _)| *i != main) {
        let label = label_for(d.x, d.y);
        // One Dock per corner, even if a display is listed twice.
        if !out.iter().any(|(l, _)| *l == label) {
            out.push((label, (d.x, d.y)));
        }
    }
    out
}

/// "dock-m2560_m517" for a display at (-2560, -517): only letters, digits, '-' and '_' (window
/// labels must be).
pub(crate) fn label_for(x: i32, y: i32) -> String {
    let part = |v: i32| if v < 0 { format!("m{}", -v) } else { v.to_string() };
    format!("{}{}_{}", PREFIX, part(x), part(y))
}

/// The displays and the key that changes when any of them is added, removed, moved, resized or
/// rescaled (the watcher re-syncs on a change).
fn displays(app: &AppHandle) -> (Vec<(Display, tauri::window::Monitor)>, String) {
    let primary = crate::app::fastwin::primary_monitor(app).ok().flatten().map(|m| (m.position().x, m.position().y));
    let all = crate::app::fastwin::monitors(app).unwrap_or_default();
    let mut key = String::new();
    let mut list = all
        .into_iter()
        .map(|m| {
            let (p, s, w) = (m.position(), m.size(), m.work_area());
            key.push_str(&format!(
                "{},{},{},{},{},{},{},{},{};",
                p.x, p.y, s.width, s.height, w.position.y, w.size.height, w.position.x, w.size.width,
                (m.scale_factor() * 100.0).round() as i32
            ));
            (Display { x: p.x, y: p.y, primary: primary == Some((p.x, p.y)) }, m)
        })
        .collect::<Vec<_>>();
    // E2E only (debug builds with LENS_E2E_EXTRA_DOCK=1): CI runners have one screen, so the main
    // display is listed a second time, not as the main one, and gets an extra Dock of its own. That
    // Dock runs every line of this file (build, pill report, auto-hide, click-through) for
    // tests/e2e/multidock.mjs. Its label is "dock-<x>_<y>" of the main display.
    if e2e_extra_dock() {
        if let Some((d, m)) = list.iter().find(|(d, _)| d.primary).map(|(d, m)| (*d, m.clone())) {
            key.push_str("e2e;");
            list.push((Display { primary: false, ..d }, m));
        }
    }
    (list, key)
}

/// Whether this is an E2E build asked to stand in a second display (see `displays`).
fn e2e_extra_dock() -> bool {
    cfg!(debug_assertions) && std::env::var("LENS_E2E_EXTRA_DOCK").map(|v| v == "1").unwrap_or(false)
}

/// Where an extra Dock goes on `m` (physical px), the same strip the main Dock gets on its display.
fn target_on(cfg: &LensConfig, m: &tauri::window::Monitor) -> (i32, i32, u32, u32) {
    let (pos, size, work, scale) = (m.position(), m.size(), m.work_area(), m.scale_factor());
    let bottom_edge = if cfg.func.hide_native_taskbar {
        pos.y + size.height as i32
    } else {
        work.position.y + work.size.height as i32
    };
    crate::app::watcher::dock_window_target(cfg, (pos.x, pos.y), (size.width, size.height), bottom_edge, scale)
}

/// Builds, places and removes the extra Docks so there is exactly one per display (with "Every
/// display" on). Safe to call often: a Dock that is already where it belongs is left alone.
pub(crate) fn sync(app: &AppHandle, cfg: &LensConfig) {
    let (list, _) = displays(app);
    let ds: Vec<Display> = list.iter().map(|(d, _)| *d).collect();
    let wanted_docks = plan(&ds, wanted(&cfg.func.target_monitor));
    // Docks for displays that are gone (or "Every display" turned off) close.
    for (label, win) in app.webview_windows() {
        if is_extra(&label) && !wanted_docks.iter().any(|(l, _)| *l == label) {
            let _ = win.destroy();
            forget(&label);
        }
    }
    for (label, corner) in wanted_docks {
        let Some((_, mon)) = list.iter().find(|(d, _)| (d.x, d.y) == corner) else { continue };
        let (x, y, w, h) = target_on(cfg, mon);
        if let Some(win) = app.get_webview_window(&label) {
            crate::app::place::place_window(&win, x, y, w, h);
            continue;
        }
        // One build per Dock at a time: two syncs in a row (a display change and a settings
        // save) both found no window yet and both built it; the second failed on the label.
        let Some(building) = Building::start(&label) else { continue };
        let app = app.clone();
        crate::failsafe::thread::spawn(move || {
            let _building = building;
            let Some(mut wc) = app.config().app.windows.iter().find(|w| w.label == "dock").cloned() else {
                return;
            };
            wc.label = label.clone();
            match tauri::WebviewWindowBuilder::from_config(&app, &wc).and_then(|b| b.lens_engine(&wc.label).build()) {
                Ok(win) => {
                    // Built on the main monitor and moved to one with other scaling, Windows
                    // rescales it on the way: place it once more (B-62).
                    crate::app::place::place_window(&win, x, y, w, h);
                    crate::app::place::place_window(&win, x, y, w, h);
                    let _ = win.set_always_on_top(true);
                    crate::app::place::set_click_through(&win, true);
                    // Nothing appears piecemeal at start-up: the extra Docks come with the main
                    // one when Lens takes over the desktop (app::loadguard reveal).
                    if crate::app::loadguard::revealed() {
                        crate::app::place::show_window(&win);
                    }
                    eprintln!("[Lens UI] Dock for the display at {:?} built ({}, {}) {}x{}", corner, x, y, w, h);
                }
                Err(e) => eprintln!("[Lens UI] Could not build the Dock for the display at {:?}: {}", corner, e),
            }
        });
    }
    SYNCED.store(true, std::sync::atomic::Ordering::SeqCst);
}

/// Pure: how long to wait before building a missing Dock again after `failures` tries
/// (10 s, 20 s, 40 s, … at most 5 min).
pub(crate) fn rebuild_wait(failures: u32) -> Duration {
    Duration::from_secs((10u64 << failures.min(5)).min(300))
}

/// When the last try to build missing Docks was, and how many tries in a row found one missing.
static REBUILD: Mutex<Option<(Instant, u32)>> = Mutex::new(None);

/// Builds again any planned Dock that has no window (stability pass, D5). A build can fail when
/// the PC is short of memory or WebView2 is in trouble; that display used to stay without a Dock
/// (and, with the Windows taskbar hidden, without any taskbar) until the screens changed again.
/// Called by the watcher every couple of seconds; cheap when nothing is missing.
pub(crate) fn rebuild_missing(app: &AppHandle, cfg: &LensConfig) {
    if !SYNCED.load(std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    let (list, _) = displays(app);
    let ds: Vec<Display> = list.iter().map(|(d, _)| *d).collect();
    let building = BUILDING.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let missing = plan(&ds, wanted(&cfg.func.target_monitor))
        .into_iter()
        .any(|(label, _)| app.get_webview_window(&label).is_none() && !building.contains(&label));
    let mut state = REBUILD.lock().unwrap_or_else(|e| e.into_inner());
    if !missing {
        *state = None;
        return;
    }
    let tries = match *state {
        // The first time it is seen missing: wait one round, the build may only just have failed.
        None => {
            *state = Some((Instant::now(), 0));
            return;
        }
        Some((at, tries)) if at.elapsed() < rebuild_wait(tries) => return,
        Some((_, tries)) => tries,
    };
    *state = Some((Instant::now(), tries + 1));
    drop(state);
    eprintln!("[Lens UI] A display has no Dock (its build failed); building it again (try {}).", tries + 1);
    sync(app, cfg);
}

/// Marks an extra Dock as being built until dropped (also if the build panics).
struct Building(String);

static BUILDING: Mutex<std::collections::BTreeSet<String>> = Mutex::new(std::collections::BTreeSet::new());

impl Building {
    /// `None` while another build of the same Dock is under way.
    fn start(label: &str) -> Option<Self> {
        BUILDING.lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string()).then(|| Building(label.to_string()))
    }
}

impl Drop for Building {
    fn drop(&mut self) {
        BUILDING.lock().unwrap_or_else(|e| e.into_inner()).remove(&self.0);
    }
}

/// Moves every extra Dock that already exists to where it now belongs, without building or closing
/// any. Called whenever the main Dock is re-placed (a Screen edge, icon size, style or gap change
/// in Settings, or the watcher resizing the Dock to its pill), so the Docks on the other displays
/// follow the same settings instead of keeping their old strip until a display changes.
/// Cheap: `place_window` does nothing for a Dock that is already where it belongs.
pub(crate) fn place_existing(app: &AppHandle, cfg: &LensConfig) {
    let (list, _) = displays(app);
    let ds: Vec<Display> = list.iter().map(|(d, _)| *d).collect();
    for (label, corner) in plan(&ds, wanted(&cfg.func.target_monitor)) {
        let Some(win) = app.get_webview_window(&label) else { continue };
        let Some((_, mon)) = list.iter().find(|(d, _)| (d.x, d.y) == corner) else { continue };
        let (x, y, w, h) = target_on(cfg, mon);
        crate::app::place::place_window(&win, x, y, w, h);
    }
}

/// The watcher's per-Dock state for one extra Dock.
#[derive(Debug)]
pub(crate) struct DockState {
    visible: bool,
    edge_since: Option<Instant>,
    leave_since: Option<Instant>,
    menu_idle_since: Option<Instant>,
    settings_since: Option<Instant>,
    menu_foreground: Option<isize>,
    pointer_seen: Option<Instant>,
    restated_at: Instant,
    steady: Steady,
    /// The last decision written to the log (one line per change, see `Decision`).
    logged: Option<Decision>,
    /// The last pill this Dock's page reported that fit its window, and when (`pill_or_recent`).
    last_pill: Option<((i32, i32, i32, i32), Instant)>,
}

impl Default for DockState {
    fn default() -> Self {
        DockState {
            visible: true,
            edge_since: None,
            leave_since: None,
            menu_idle_since: None,
            settings_since: None,
            menu_foreground: None,
            pointer_seen: None,
            restated_at: Instant::now(),
            steady: Steady::default(),
            last_pill: None,
            logged: None,
        }
    }
}

/// Pure: the pill to hit-test (CSS px inside the Dock's window), or None when the page hasn't
/// said where it is in a way that fits the window it is in now. A report can be missing (the page
/// loaded after the window was built on another display, a reload, a refused call) or stale: the
/// page reported inside the window Windows first gave it (built on the main display and rescaled
/// on the way to a display with other scaling, it landed at 4480x2328 instead of 2560x1330 on
/// Campton's 175% screen) and the resize that should have brought a new report got lost. A stale
/// rect lies partly outside the window, so its zones sat below the screen: no window could ever
/// overlap it, so "When windows overlap" never hid that Dock, and the pointer never counted as on
/// it.
pub(crate) fn usable_pill(pill: (i32, i32, i32, i32), win_css: (f64, f64)) -> Option<(i32, i32, i32, i32)> {
    let (x, y, w, h) = pill;
    if w <= 0 || h <= 0 || win_css.0 <= 0.0 || win_css.1 <= 0.0 {
        return None;
    }
    // A few CSS px of slack for rounding and magnified icons' headroom.
    let slack = 4.0;
    let fits = x as f64 >= -slack
        && y as f64 >= -slack
        && (x + w) as f64 <= win_css.0 + slack
        && (y + h) as f64 <= win_css.1 + slack;
    fits.then_some(pill)
}

/// How long a Dock keeps using its last good pill while its page's report is missing or does not
/// fit (a reveal slide, a window resize for a flyout).
pub(crate) const PILL_HOLD_MS: u128 = 1500;

/// Pure: the pill to steer by this pass. CAMPTOP's log (2026-12-12) showed the report drop out for
/// one pass right after each reveal ("pill reported=false"); with no pill, the pointer on the Dock
/// counted as away, the hide delay ran, and the Dock slid away under the pointer. The last good
/// pill stands in for up to `PILL_HOLD_MS`.
pub(crate) fn pill_or_recent(
    fresh: Option<(i32, i32, i32, i32)>,
    last: &mut Option<((i32, i32, i32, i32), Instant)>,
    now: Instant,
) -> Option<(i32, i32, i32, i32)> {
    match fresh {
        Some(p) => {
            *last = Some((p, now));
            Some(p)
        }
        None => last.filter(|(_, at)| now.duration_since(*at).as_millis() <= PILL_HOLD_MS).map(|(p, _)| p),
    }
}

#[cfg(test)]
mod pill_hold_tests {
    use super::*;

    #[test]
    fn a_dropped_report_keeps_the_last_pill_for_a_moment_only() {
        let t0 = Instant::now();
        let mut last = None;
        let p = (100, 700, 600, 60);
        assert_eq!(pill_or_recent(None, &mut last, t0), None, "nothing reported yet");
        assert_eq!(pill_or_recent(Some(p), &mut last, t0), Some(p));
        assert_eq!(pill_or_recent(None, &mut last, t0 + Duration::from_millis(400)), Some(p), "the one-pass dropout after a reveal");
        assert_eq!(pill_or_recent(None, &mut last, t0 + Duration::from_millis(1600)), None, "gone for real");
        let q = (120, 700, 560, 60);
        assert_eq!(pill_or_recent(Some(q), &mut last, t0 + Duration::from_millis(1700)), Some(q), "a new report wins at once");
    }
}

/// The pill another display's Dock reported, when it fits the window that Dock is in now
/// (`usable_pill`); all zeros otherwise, which every caller reads as "not reported yet". Whoever
/// places something against that Dock (Settings joining it, a flyout, the watcher's "is Settings
/// on its Dock" test) asks here, so a stale report is refused in one place.
pub(crate) fn trusted_pill(win: &tauri::WebviewWindow, label: &str) -> (i32, i32, i32, i32) {
    let scale = win.fast_scale_factor().unwrap_or(1.0);
    let win_css = win.fast_inner_size().map(|s| (s.width as f64 / scale, s.height as f64 / scale)).unwrap_or((0.0, 0.0));
    usable_pill(reports(label).pill, win_css).unwrap_or((0, 0, 0, 0))
}

/// Pure: where the pill is assumed to be (CSS px inside its window) until the page has reported
/// one that fits: as long as the main Dock's pill (`like`, CSS px; same settings, so close to the
/// same size) and centred along the Dock's edge, the way the main Dock estimates itself. Before
/// the main Dock has reported either, a band as deep as the pill (icon size + its padding) across
/// the whole window. Without an estimate an extra Dock in "When windows overlap" stayed out over
/// maximised windows until its page's report arrived. A full-width band was too eager: a window
/// touching a bottom corner, nowhere near the icons, kept it hidden, and a hidden Dock's page
/// never reports, so it stayed hidden.
pub(crate) fn fallback_pill(edge: &str, win_css: (f64, f64), icon_size: u32, like: (i32, i32, i32, i32)) -> (i32, i32, i32, i32) {
    let (w, h) = (win_css.0.round().max(1.0) as i32, win_css.1.round().max(1.0) as i32);
    let side = matches!(win_previews::normalize_edge(edge), "left" | "right");
    let measured = like.2 > 0 && like.3 > 0;
    let est_depth = (win_previews::clamp_icon_size(icon_size) + 34.0).round() as i32;
    // (length along the edge, depth away from it), clamped to the window.
    let (len, depth) = match (measured, side) {
        (true, false) => (like.2, like.3),
        (true, true) => (like.3, like.2),
        (false, false) => (w, est_depth),
        (false, true) => (h, est_depth),
    };
    let (along, across) = if side { (h, w) } else { (w, h) };
    let len = len.clamp(1, along);
    let depth = depth.clamp(1, across);
    let start = (along - len) / 2;
    match win_previews::normalize_edge(edge) {
        "top" => (start, 0, len, depth),
        "left" => (0, start, depth, len),
        "right" => (w - depth, start, depth, len),
        _ => (start, h - depth, len, depth),
    }
}

/// Pure: should a Dock hide for the person's auto-hide choice, with nothing (a menu, a hover
/// card, Settings, an app asking for attention) holding it out? `covered`: an app window overlaps
/// its pill. Every Dock asks this, the main one too (watcher.rs).
pub(crate) fn wants_hidden(auto_hide: &str, covered: bool) -> bool {
    match auto_hide {
        "always" => true,
        "overlap" | "smart" => covered,
        _ => false,
    }
}

/// How long nothing may cover a Dock before one that hid for "When covered" comes back. The
/// windows under a Dock are read every pass, and one pass that misses the window (it is being
/// moved, restored or swapped for another) brought the Dock out for the whole hide delay.
pub(crate) const UNCOVER_MS: u128 = 250;
/// After a Dock came out for an app asking for attention, how long until another request may
/// bring it out again. Every new request brought every Dock on every display out for five
/// seconds, so an app that asks often (a terminal, a chat) made covered Docks pop in and out all
/// session. The app's glow is on the Dock the next time it is out, and the pointer at the edge
/// always brings it out.
pub(crate) const ATTENTION_AGAIN_MS: u128 = 60_000;

/// What keeps a Dock's hide choice steady from pass to pass. Every Dock has one, the main one
/// too (watcher.rs), so they can't drift apart.
#[derive(Debug, Default)]
pub(crate) struct Steady {
    covered: bool,
    clear_since: Option<Instant>,
    attention_was: bool,
    attention_out: bool,
    attention_ended: Option<Instant>,
}

impl Steady {
    /// One pass: should this Dock hide (the pointer then decides when, see `dock_step`)?
    /// `covered_now`: a window overlaps its pill this pass. `in_use`: a menu, hover card, Search
    /// or Settings holds it out. `attention`: an app has just started asking for attention.
    pub(crate) fn step(&mut self, auto_hide: &str, covered_now: bool, in_use: bool, attention: bool, now: Instant) -> bool {
        // Covered at once; uncovered only after nothing has covered it for a moment.
        if covered_now {
            self.covered = true;
            self.clear_since = None;
        } else if self.covered {
            let since = *self.clear_since.get_or_insert(now);
            if now.duration_since(since).as_millis() >= UNCOVER_MS {
                self.covered = false;
                self.clear_since = None;
            }
        }
        let wants = wants_hidden(auto_hide, self.covered);
        // A request brings a Dock that would hide out once, then not again for a while.
        if attention && !self.attention_was {
            let rested = self.attention_ended.map(|t| now.duration_since(t).as_millis() >= ATTENTION_AGAIN_MS).unwrap_or(true);
            self.attention_out = wants && rested;
        } else if !attention && self.attention_was && self.attention_out {
            self.attention_out = false;
            self.attention_ended = Some(now);
        }
        self.attention_was = attention;
        wants && !in_use && !self.attention_out
    }

    /// A window covers this Dock (steadied: see `UNCOVER_MS`).
    pub(crate) fn covered(&self) -> bool {
        self.covered
    }

    /// This Dock is out for an app asking for attention.
    pub(crate) fn attention_out(&self) -> bool {
        self.attention_out
    }

    /// Waiting out `UNCOVER_MS` after a window moved off (the watcher keeps its pace meanwhile).
    pub(crate) fn settling(&self) -> bool {
        self.clear_since.is_some()
    }
}

impl DockState {
    /// Nothing for this Dock is waiting out a delay, held out or open (the watcher may park).
    pub(crate) fn quiet(&self, rep: &Reports) -> bool {
        self.edge_since.is_none()
            && self.leave_since.is_none()
            && self.menu_idle_since.is_none()
            && self.settings_since.is_none()
            && !self.steady.settling()
            && !self.steady.attention_out()
            && self.pointer_seen.map(|t| t.elapsed().as_millis() >= crate::app::watcher::DOCK_FOCUS_GRACE_MS).unwrap_or(true)
            && !rep.menu_open
            && rep.flyout.2 <= 0
    }
}

/// Every extra Dock is quiet (see `DockState::quiet`).
pub(crate) fn all_quiet(states: &BTreeMap<String, DockState>) -> bool {
    states.iter().all(|(label, st)| st.quiet(&reports(label)))
}

/// What one pass decided for an extra Dock, logged when it changes so lens.log shows why a Dock
/// on another display stayed out or went away.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Decision {
    pub reported: bool,
    pub covered: bool,
    pub held: bool,
    pub visible: bool,
}

/// Pure: the reveal / hide step every Dock runs (the main one calls it from watcher.rs): with
/// nothing asking it to hide it shows; shown, it stays while the pointer is over it or along its
/// edge and hides after `leave_ms` away; hidden, the pointer resting at its edge for `reveal_ms`
/// brings it out.
pub(crate) fn dock_step(
    visible: bool,
    should_hide: bool,
    over_or_keep: bool,
    at_edge: bool,
    edge_since: &mut Option<Instant>,
    leave_since: &mut Option<Instant>,
    now: Instant,
    reveal_ms: u128,
    leave_ms: u128,
) -> bool {
    if !should_hide {
        *edge_since = None;
        *leave_since = None;
        return true;
    }
    if visible {
        if over_or_keep {
            *leave_since = None;
            return true;
        }
        let since = *leave_since.get_or_insert(now);
        if now.duration_since(since).as_millis() >= leave_ms {
            *leave_since = None;
            return false;
        }
        return true;
    }
    if at_edge {
        let since = *edge_since.get_or_insert(now);
        if now.duration_since(since).as_millis() >= reveal_ms {
            *edge_since = None;
            return true;
        }
        return false;
    }
    *edge_since = None;
    false
}

/// Reveal and hide delays for every Dock, the main one too (watcher.rs).
pub(crate) const REVEAL_MS: u128 = 80;
pub(crate) const LEAVE_MS: u128 = 420;
/// How long a Dock stays after the pointer went to another display: the Docks on the screens you
/// left close by themselves a little later, not the moment you reach another screen's Dock.
pub(crate) const LEAVE_AWAY_MS: u128 = 1200;

/// Pure: the hide delay for a Dock, by whether the pointer is still on its display.
pub(crate) fn leave_ms(pointer_on_its_display: bool) -> u128 {
    if pointer_on_its_display {
        LEAVE_MS
    } else {
        LEAVE_AWAY_MS
    }
}

/// Pure: is (cx, cy) inside the flyout reported in CSS px inside a window at `win` (physical),
/// padded a little?
fn over_flyout(win: (i32, i32), fly: (i32, i32, i32, i32), scale: f64, c: (i32, i32)) -> bool {
    if fly.2 <= 0 || fly.3 <= 0 {
        return false;
    }
    let pad = (6.0 * scale) as i32;
    let l = win.0 + (fly.0 as f64 * scale) as i32 - pad;
    let t = win.1 + (fly.1 as f64 * scale) as i32 - pad;
    let r = l + (fly.2 as f64 * scale) as i32 + 2 * pad;
    let b = t + (fly.3 as f64 * scale) as i32 + 2 * pad;
    c.0 >= l && c.0 < r && c.1 >= t && c.1 < b
}

/// One watcher pass for every extra Dock: auto-hide on its own display, menus and hover cards
/// that stay while in use, and click-through everywhere but the pill (or an open menu).
/// Settings sits on this Dock's pill as a pop-out (the same test the main watcher uses).
fn settings_docked_on(app: &AppHandle, cfg: &LensConfig, settings: Option<&tauri::WebviewWindow>, label: &str, scale: f64) -> bool {
    if crate::app::flyout_geom::opens_like_windows(&cfg.dock.style) {
        return false;
    }
    let Some((l, t, w, h)) = settings.and_then(crate::app::outside_click::rect_of) else { return false };
    let Some(pill) = crate::app::invoker::pill_on_screen(app, label) else { return false };
    crate::app::watcher::settings_is_docked(&cfg.dock.position, (l, t, l + w, t + h), pill, (12.0 * scale) as i32)
}

pub(crate) fn tick(
    app: &AppHandle,
    cfg: &LensConfig,
    cursor: Option<(i32, i32)>,
    clicked: bool,
    pass_rects: &mut Option<Vec<crate::app::watcher::OverlapRect>>,
    states: &mut BTreeMap<String, DockState>,
) {
    use crate::app::watcher::{dock_guard_at, foreground_changed_since_open, foreground_hwnd, foreground_is_other_app, is_foreground, pass_overlaps, DockGuardInput, DOCK_FOCUS_GRACE_MS};
    let now = Instant::now();
    states.retain(|label, _| app.get_webview_window(label).is_some());
    // Settings opened from this display belongs to this Dock (app/invoker.rs): while it is open,
    // this Dock stays, as the main Dock does for Settings opened from it.
    let settings_win = app.get_webview_window("settings");
    let settings_vis = settings_win
        .as_ref()
        .map(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false))
        .unwrap_or(false);
    let settings_host = if settings_vis {
        crate::app::invoker::settings_host_for(app, &cfg.func.target_monitor)
    } else {
        String::new()
    };
    let settings_focused = settings_vis && settings_win.as_ref().map(is_foreground).unwrap_or(false);
    let settings_hovered = settings_vis
        && match (settings_win.as_ref().and_then(crate::app::outside_click::rect_of), cursor) {
            (Some(r), Some(c)) => crate::app::watcher::pointer_in_rect(r, c),
            _ => false,
        };
    // Search in use (in front) on a display holds that display's Dock out, as the main Dock is
    // for Search on its display. Only the main Dock was held, so Search opened from another
    // display's Dock could watch that Dock hide under it.
    let palette_rect = app
        .get_webview_window("palette")
        .filter(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false) && is_foreground(w))
        .and_then(|w| crate::app::outside_click::rect_of(&w));
    // The main Dock's measured pill: the size an extra Dock's pill is assumed to have until its
    // own page has reported one that fits.
    let main_pill = win_previews::pill_rect_css();
    for (label, win) in app.webview_windows() {
        if !is_extra(&label) {
            continue;
        }
        let Ok(Some(mon)) = win.fast_current_monitor() else { continue };
        let Ok(wp) = win.fast_outer_position() else { continue };
        let (mp, ms, scale) = (mon.position(), mon.size(), mon.scale_factor());
        let monr = (mp.x, mp.y, mp.x + ms.width as i32, mp.y + ms.height as i32);
        let rep = reports(&label);
        let st = states.entry(label.clone()).or_default();
        let win_css = win.fast_inner_size().map(|s| (s.width as f64 / scale, s.height as f64 / scale)).unwrap_or((0.0, 0.0));
        // The pill the page reported, if it fits the window as it is now: hover, "keep" and
        // clicks follow only this.
        let fresh = usable_pill(rep.pill, win_css);
        let reported = fresh.is_some();
        let pill = pill_or_recent(fresh, &mut st.last_pill, now);
        let zones = pill.map(|p| win_previews::dock_zones(&cfg.dock.position, (wp.x, wp.y), p, scale, monr));
        // Overlap is tested against that pill, or the estimate until there is one.
        let overlap_zone = match zones.as_ref() {
            Some(z) => Some(z.overlap),
            None => {
                let est = fallback_pill(&cfg.dock.position, win_css, cfg.dock.icon_size, main_pill);
                (est.2 > 0 && est.3 > 0).then(|| win_previews::dock_zones(&cfg.dock.position, (wp.x, wp.y), est, scale, monr).overlap)
            }
        };
        let inside = |r: &win_previews::IRect| cursor.map(|(x, y)| r.contains(x, y)).unwrap_or(false);
        let over_pill = zones.as_ref().map(|z| inside(&z.over)).unwrap_or(false);
        let in_keep = zones.as_ref().map(|z| inside(&z.keep)).unwrap_or(false);
        // Before the page has reported its pill: the strip along its edge of its own display
        // reveals it (the same strip the zones give, from the estimate).
        let at_edge = match zones.as_ref() {
            Some(z) => inside(&z.reveal),
            None => {
                let est = fallback_pill(&cfg.dock.position, win_css, cfg.dock.icon_size, main_pill);
                inside(&win_previews::dock_zones(&cfg.dock.position, (wp.x, wp.y), est, scale, monr).reveal)
            }
        };
        let on_flyout = cursor.map(|c| over_flyout((wp.x, wp.y), rep.flyout, scale, c)).unwrap_or(false);
        if over_pill || on_flyout {
            st.pointer_seen = Some(now);
        }
        let focused = is_foreground(&win) && st.pointer_seen.map(|t| t.elapsed().as_millis() < DOCK_FOCUS_GRACE_MS).unwrap_or(false);
        let mut menu_open = rep.menu_open;
        let changed = foreground_changed_since_open(menu_open, &mut st.menu_foreground, foreground_hwnd().unwrap_or(0), !foreground_is_other_app());
        let guard = dock_guard_at(
            DockGuardInput {
                menu_open,
                dock_focused: focused,
                cursor_over_pill: over_pill,
                cursor_over_dock_window: on_flyout,
                click_outside: menu_open && crate::app::outside_click::fresh_click(&label, true, None) && clicked && !on_flyout && !over_pill,
                foreground_other_app: foreground_is_other_app(),
                foreground_changed: changed,
                settings_visible: settings_vis && settings_host == label,
                settings_focused: settings_vis && settings_host == label && settings_focused,
                settings_hovered: settings_vis && settings_host == label && settings_hovered,
                settings_docked: settings_vis && settings_host == label && settings_docked_on(app, cfg, settings_win.as_ref(), &label, scale),
                palette_visible: palette_rect.map(|r| centre_on(r, monr)).unwrap_or(false),
                ..Default::default()
            },
            &mut st.menu_idle_since,
            &mut st.settings_since,
            now,
        );
        if guard.clear_stale_menu {
            set_menu_open(&label, false);
            menu_open = false;
            let _ = app.emit_to(label.as_str(), "lens://dock-dismiss-menus", ());
        }
        let covered_now = matches!(cfg.dock.auto_hide.as_str(), "overlap" | "smart")
            && overlap_zone
                .map(|o| pass_overlaps(pass_rects, (o.left, o.top, o.right, o.bottom)))
                .unwrap_or(false);
        // The same steadied rule the main Dock runs (`Steady`): an app asking for attention
        // brings a Dock out once, and a window that covers it keeps it hidden.
        let should_hide = st.steady.step(cfg.dock.auto_hide.as_str(), covered_now, guard.blocks_hide, crate::attention::wants_dock_revealed(), now);
        let covered = st.steady.covered();
        let held = guard.blocks_hide || st.steady.attention_out();
        let pointer_here = cursor.map(|(x, y)| x >= monr.0 && x < monr.2 && y >= monr.1 && y < monr.3).unwrap_or(false);
        // On a game's screen the Dock stays hidden and its edge is dead (app/game_guard.rs).
        let (should_hide, over_or_keep, at_edge) =
            crate::app::game_guard::dock_under_game(monr, crate::app::game_guard::game_screen(), should_hide, over_pill || in_keep, at_edge);
        let vis = dock_step(st.visible, should_hide, over_or_keep, at_edge, &mut st.edge_since, &mut st.leave_since, now, REVEAL_MS, leave_ms(pointer_here));
        let restate = st.restated_at.elapsed() >= Duration::from_millis(2000);
        if vis != st.visible || restate {
            st.restated_at = now;
            if !vis {
                #[cfg(windows)]
                if let Ok(h) = win.fast_hwnd() {
                    win_previews::hide_previews_of(h.0 as isize);
                }
            }
            let _ = app.emit_to(label.as_str(), "lens://dock-visible", vis);
        }
        st.visible = vis;
        let decision = Decision { reported, covered, held, visible: vis };
        if st.logged != Some(decision) {
            st.logged = Some(decision);
            eprintln!(
                "[Lens UI] {}: hide={} covered={} pill reported={} held out={} -> {}",
                label,
                cfg.dock.auto_hide,
                covered,
                reported,
                held,
                if vis { "shown" } else { "hidden" }
            );
        }
        // Never over a game (app/game_guard.rs): a plain show takes the front.
        if vis
            && crate::app::loadguard::revealed()
            && (!win.fast_is_visible().unwrap_or(true) || win.fast_is_minimized().unwrap_or(false))
            && !crate::app::game_guard::game_in_front()
        {
            let _ = win.unminimize();
            crate::app::place::show_window(&win);
        }
        // Applied every pass, like the main Dock: `set_click_through` reads the window's real
        // style and writes only when it differs. This Dock used to remember what it last asked
        // for, so a style rewritten behind its back (a show after a hide) stayed wrong until the
        // pointer next crossed the pill: a shown Dock could ignore clicks, or a hidden one take
        // them (B-18, B-146).
        // A Dock whose page is down (its renderer failed, app/renderer.rs) is off screen and must
        // take no clicks either, whatever its last report said: a menu that was open when it died
        // made the whole window, most of its screen, take every click.
        let page_down = crate::app::renderer::is_down(&label);
        if page_down && menu_open {
            set_menu_open(&label, false);
        }
        let ignore = page_down || (!menu_open && (!vis || !(over_pill || on_flyout)));
        crate::app::place::set_click_through(&win, ignore);
    }
}

/// Pure: is the centre of `win` (left, top, width, height) on the display `monr` (left, top,
/// right, bottom)? Which display's Dock a window like Search belongs to.
pub(crate) fn centre_on(win: (i32, i32, i32, i32), monr: (i32, i32, i32, i32)) -> bool {
    let (cx, cy) = (win.0 + win.2 / 2, win.1 + win.3 / 2);
    cx >= monr.0 && cx < monr.2 && cy >= monr.1 && cy < monr.3
}

/// Re-syncs the extra Docks when the displays change (watched by the watcher every ~2 s).
pub(crate) fn displays_key(app: &AppHandle) -> String {
    displays(app).1
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(x: i32, y: i32, primary: bool) -> Display {
        Display { x, y, primary }
    }

    #[test]
    fn a_dock_that_failed_to_build_is_tried_again_with_growing_waits() {
        assert_eq!(rebuild_wait(0).as_secs(), 10);
        assert_eq!(rebuild_wait(1).as_secs(), 20);
        assert_eq!(rebuild_wait(3).as_secs(), 80);
        assert_eq!(rebuild_wait(9).as_secs(), 300, "never more than 5 minutes");
    }

    #[test]
    fn one_dock_per_display_besides_the_main_one() {
        // Campton's layout: a small display up-left, the main one, one to the right.
        let ds = [d(-2560, -517, false), d(0, 0, true), d(1920, 0, false)];
        let p = plan(&ds, true);
        assert_eq!(p, vec![("dock-m2560_m517".to_string(), (-2560, -517)), ("dock-1920_0".to_string(), (1920, 0))]);
        // Off, or a single display: no extra Docks.
        assert!(plan(&ds, false).is_empty());
        assert!(plan(&[d(0, 0, true)], true).is_empty());
        // A display unplugged: only its Dock goes, the other keeps its label (and window).
        let p2 = plan(&[d(0, 0, true), d(1920, 0, false)], true);
        assert_eq!(p2, vec![("dock-1920_0".to_string(), (1920, 0))]);
        // No main display flagged for a moment: the first keeps the main Dock, nothing doubles up.
        assert_eq!(plan(&[d(0, 0, false), d(1920, 0, false)], true).len(), 1);
    }

    #[test]
    fn other_displays_docks_may_call_lens() {
        // Without a capability that covers their label, every call from another display's Dock
        // was refused: no settings, no pill report, so it never auto-hid ("perma showing").
        let caps: serde_json::Value = serde_json::from_str(include_str!("../../capabilities/default.json")).unwrap();
        let windows: Vec<&str> = caps["windows"].as_array().unwrap().iter().filter_map(|w| w.as_str()).collect();
        let covered = |label: &str| windows.iter().any(|w| match w.strip_suffix('*') {
            Some(prefix) => label.starts_with(prefix),
            None => *w == label,
        });
        for (x, y) in [(-2560, -517), (1920, 0)] {
            assert!(covered(&label_for(x, y)), "{} needs a capability", label_for(x, y));
        }
        assert!(covered("dock"));
    }

    #[test]
    fn labels_are_valid_window_labels() {
        for (x, y) in [(-2560, -517), (0, 0), (3840, 1080)] {
            let l = label_for(x, y);
            assert!(l.starts_with(PREFIX) && is_extra(&l));
            assert!(l.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'), "{l}");
        }
        assert!(!is_extra("dock") && !is_extra("dockmenu"));
    }

    #[test]
    fn every_display_is_the_default_and_main_display_turns_it_off() {
        assert!(wanted("cursor") && wanted("") && wanted("  Cursor "));
        assert!(!wanted("primary") && !wanted("\\\\.\\DISPLAY2"));
    }

    #[test]
    fn each_dock_hides_and_reveals_at_its_own_edge() {
        let t0 = Instant::now();
        let ms = |n: u64| t0 + Duration::from_millis(n);
        let (mut e, mut l) = (None, None);
        // Something covers it: shown until the pointer has been away for the leave delay.
        assert!(dock_step(true, true, false, false, &mut e, &mut l, ms(0), REVEAL_MS, LEAVE_MS));
        assert!(!dock_step(true, true, false, false, &mut e, &mut l, ms(LEAVE_MS as u64), REVEAL_MS, LEAVE_MS));
        // Along its edge it stays.
        let (mut e2, mut l2) = (None, None);
        assert!(dock_step(true, true, true, false, &mut e2, &mut l2, ms(5000), REVEAL_MS, LEAVE_MS));
        // Hidden: the pointer resting at this display's edge brings it out after the reveal delay.
        assert!(!dock_step(false, true, false, true, &mut e, &mut l, ms(1000), REVEAL_MS, LEAVE_MS));
        assert!(dock_step(false, true, false, true, &mut e, &mut l, ms(1000 + REVEAL_MS as u64), REVEAL_MS, LEAVE_MS));
        // Nothing asks it to hide: always shown.
        assert!(dock_step(false, false, false, false, &mut e, &mut l, ms(0), REVEAL_MS, LEAVE_MS));
    }

    /// One Dock run the way `tick` and the main watcher run it: `Steady` then `dock_step`.
    struct Sim {
        steady: Steady,
        visible: bool,
        edge: Option<Instant>,
        leave: Option<Instant>,
        t0: Instant,
        flips: u32,
    }

    impl Sim {
        fn new() -> Self {
            Sim { steady: Steady::default(), visible: true, edge: None, leave: None, t0: Instant::now(), flips: 0 }
        }
        /// One pass at `ms`: (covered, in use, attention, pointer at the edge). Returns shown.
        fn pass(&mut self, ms: u64, covered: bool, in_use: bool, attention: bool, at_edge: bool) -> bool {
            let now = self.t0 + Duration::from_millis(ms);
            let hide = self.steady.step("overlap", covered, in_use, attention, now);
            let vis = dock_step(self.visible, hide, at_edge, at_edge, &mut self.edge, &mut self.leave, now, REVEAL_MS, LEAVE_MS);
            if vis != self.visible {
                self.flips += 1;
            }
            self.visible = vis;
            vis
        }
        /// Passes every 65 ms (the watcher's pace) from `from` up to `to`.
        fn run(&mut self, from: u64, to: u64, covered: bool, attention: bool) {
            let mut ms = from;
            while ms < to {
                self.pass(ms, covered, false, attention, false);
                ms += 65;
            }
        }
    }

    #[test]
    fn a_covered_dock_stays_hidden_until_the_pointer_asks() {
        // From lens.log on Campton's PC: a side display's Dock under a window went
        // "held out=true -> shown", "held out=false -> hidden" dozens of times a session.
        let mut d = Sim::new();
        d.run(0, 1_000, true, false);
        assert!(!d.visible, "covered and left alone: hidden");
        assert_eq!(d.flips, 1);
        // One pass misses the window under it (being moved, restored): it used to pop out.
        d.pass(1_000, false, false, false, false);
        assert!(!d.visible, "one pass uncovered is not uncovered");
        d.run(1_065, 3_000, true, false);
        // An app asks for attention: out once for those five seconds, then hidden again.
        d.run(3_000, 8_000, true, true);
        assert!(d.visible, "the first request shows it");
        d.run(8_000, 10_000, true, false);
        assert!(!d.visible);
        assert_eq!(d.flips, 3);
        // The same app (or another) asks again and again over the next minute: it stays hidden.
        for start in [12_000u64, 20_000, 31_000, 45_000, 58_000] {
            d.run(start, start + 5_000, true, true);
            assert!(!d.visible, "no second reveal {} ms in", start);
            d.run(start + 5_000, start + 6_000, true, false);
        }
        assert_eq!(d.flips, 3, "no flapping");
        // The pointer resting at its edge always brings it out, and it leaves when the pointer does.
        d.pass(70_000, true, false, false, true);
        assert!(d.pass(70_000 + REVEAL_MS as u64, true, false, false, true));
        d.run(70_200, 71_000, true, false);
        assert!(!d.visible);
        // Much later a request shows it again.
        d.run(140_000, 141_000, true, true);
        assert!(d.visible, "after a rest, attention reveals again");
    }

    #[test]
    fn an_uncovered_dock_comes_back_after_a_moment_and_holds_still_apply() {
        let mut d = Sim::new();
        d.run(0, 1_000, true, false);
        assert!(!d.visible);
        // The window is moved away: back after UNCOVER_MS, not on the first pass.
        assert!(!d.pass(1_000, false, false, false, false));
        assert!(d.pass(1_000 + UNCOVER_MS as u64, false, false, false, false));
        assert!(!d.steady.covered());
        // Covered again while a menu or Settings is in use: stays out, then goes once it closes.
        assert!(d.pass(2_000, true, true, false, false));
        assert!(d.pass(4_000, true, true, false, false));
        d.run(4_065, 5_000, true, false);
        assert!(!d.visible);
        // In use brings a hidden Dock out at once (Search opened from the keyboard, Settings on it).
        assert!(d.pass(5_000, true, true, false, false));
        // A request while nothing covers it changes nothing and doesn't use up the next reveal.
        let mut e = Sim::new();
        e.run(0, 5_000, false, true);
        assert!(e.visible && !e.steady.attention_out());
        e.run(5_000, 7_000, true, false);
        assert!(!e.visible);
        e.run(7_000, 8_000, true, true);
        assert!(e.visible && e.steady.attention_out());
        // "Never" stays out and "Always" hides whatever is or isn't under it.
        let mut s = Steady::default();
        let now = Instant::now();
        assert!(!s.step("never", true, false, false, now));
        assert!(s.step("always", false, false, false, now));
    }

    #[test]
    fn docks_on_screens_you_left_close_by_themselves_later() {
        assert_eq!(leave_ms(true), LEAVE_MS);
        assert!(leave_ms(false) > LEAVE_MS * 2);
        // Pointer on another display: still shown just after the usual delay, gone after the longer one.
        let t0 = Instant::now();
        let (mut e, mut l) = (None, None);
        assert!(dock_step(true, true, false, false, &mut e, &mut l, t0, REVEAL_MS, leave_ms(false)));
        assert!(dock_step(true, true, false, false, &mut e, &mut l, t0 + Duration::from_millis(LEAVE_MS as u64 + 50), REVEAL_MS, leave_ms(false)));
        assert!(!dock_step(true, true, false, false, &mut e, &mut l, t0 + Duration::from_millis(LEAVE_AWAY_MS as u64), REVEAL_MS, leave_ms(false)));
    }

    #[test]
    fn flyout_hit_test_follows_the_window_and_scale() {
        // Window at (1920, 320), flyout at CSS (100, 200) 300x150, scale 1.5.
        assert!(over_flyout((1920, 320), (100, 200, 300, 150), 1.5, (1920 + 200, 320 + 350)));
        assert!(!over_flyout((1920, 320), (100, 200, 300, 150), 1.5, (100, 100)));
        assert!(!over_flyout((1920, 320), (0, 0, 0, 0), 1.0, (1920, 320)));
    }

    #[test]
    fn hides_over_a_window_before_its_page_has_reported_the_pill() {
        // Campton's right display: Dock window 1920x760 CSS at (1920, 320), icons 40 px.
        // The main Dock has reported a 480x64 pill.
        let main = (720, 760 - 64, 480, 64);
        let est = fallback_pill("bottom", (1920.0, 760.0), 40, main);
        assert_eq!(est, (720, 760 - 64, 480, 64));
        let mon = (1920, 0, 3840, 1080);
        let z = win_previews::dock_zones("bottom", (1920, 320), est, 1.0, mon);
        // A maximised window on that display covers the estimate; one clear of the bottom doesn't,
        // and neither does one that only touches a bottom corner, far from the icons (the runner's
        // terminal kept the second Dock hidden in CI with a full-width band).
        let o = (z.overlap.left, z.overlap.top, z.overlap.right, z.overlap.bottom);
        assert!(crate::app::watcher::rects_overlap(&[(1912, -8, 3848, 1088)], o));
        assert!(!crate::app::watcher::rects_overlap(&[(2200, 100, 3400, 500)], o));
        assert!(!crate::app::watcher::rects_overlap(&[(1920, 600, 2500, 1080)], o));
        // Side edges: the main pill's length runs down the edge, centred.
        assert_eq!(fallback_pill("left", (760.0, 1080.0), 40, (0, 300, 64, 480)), (0, 300, 64, 480));
        assert_eq!(fallback_pill("right", (760.0, 1080.0), 40, (696, 300, 64, 480)), (696, 300, 64, 480));
        assert_eq!(fallback_pill("top", (1920.0, 760.0), 40, main), (720, 0, 480, 64));
        // Nothing measured yet: a band as deep as the pill across the whole window.
        let none = (0, 0, 0, 0);
        assert_eq!(fallback_pill("bottom", (1920.0, 760.0), 40, none), (0, 760 - 74, 1920, 74));
        assert_eq!(fallback_pill("top", (1920.0, 760.0), 40, none), (0, 0, 1920, 74));
        assert_eq!(fallback_pill("left", (760.0, 1080.0), 40, none), (0, 0, 74, 1080));
        assert_eq!(fallback_pill("right", (760.0, 1080.0), 40, none), (760 - 74, 0, 74, 1080));
        // Never larger than the window.
        assert_eq!(fallback_pill("bottom", (50.0, 30.0), 40, none).3, 30);
        assert_eq!(fallback_pill("bottom", (300.0, 760.0), 40, main), (0, 760 - 64, 300, 64));
    }

    #[test]
    fn a_pill_reported_for_another_window_size_is_not_trusted() {
        // Campton's 175% display: the page first sat in a 2560x1330 CSS window (Windows rescaled
        // it on the way there) and reported its pill near that window's bottom. The window was
        // then put right, 1463x760 CSS, and no new report came.
        let stale = (500, 1330 - 70, 460, 64);
        assert_eq!(usable_pill(stale, (1463.0, 760.0)), None);
        // Its zones would have sat below the screen: nothing could overlap them.
        let mon = (-2560, -517, 0, 1083);
        let z = win_previews::dock_zones("bottom", (-2560, -247), stale, 1.75, mon);
        assert!(z.overlap.top >= mon.3, "a stale pill's zone lies off the screen: {:?}", z.overlap);
        // A pill inside the window (magnified headroom may poke out a few px) is used as is.
        let good = (500, 760 - 70, 460, 64);
        assert_eq!(usable_pill(good, (1463.0, 760.0)), Some(good));
        assert_eq!(usable_pill((500, -3, 460, 64), (1463.0, 760.0)), Some((500, -3, 460, 64)));
        // Nothing reported, or no window size yet: the estimate is used.
        assert_eq!(usable_pill((0, 0, 0, 0), (1463.0, 760.0)), None);
        assert_eq!(usable_pill(good, (0.0, 0.0)), None);
    }

    #[test]
    fn the_hide_choice_is_followed_on_every_display() {
        assert!(wants_hidden("always", false) && wants_hidden("always", true));
        assert!(wants_hidden("overlap", true) && !wants_hidden("overlap", false));
        assert!(wants_hidden("smart", true) && !wants_hidden("smart", false));
        assert!(!wants_hidden("never", true) && !wants_hidden("", true));
        // Every mode, end to end through the hide step, for a Dock covered by a maximised window
        // with the pointer away: "never" stays, the others go after the leave delay.
        let t0 = Instant::now();
        for (mode, hides) in [("never", false), ("overlap", true), ("smart", true), ("always", true)] {
            let (mut e, mut l) = (None, None);
            let want = wants_hidden(mode, true);
            assert!(dock_step(true, want, false, false, &mut e, &mut l, t0, REVEAL_MS, LEAVE_MS), "{mode}: not at once");
            let later = dock_step(true, want, false, false, &mut e, &mut l, t0 + Duration::from_millis(LEAVE_MS as u64), REVEAL_MS, LEAVE_MS);
            assert_eq!(!later, hides, "{mode}");
        }
    }

    #[test]
    fn the_main_dock_runs_the_same_rules() {
        // One copy of the hide choice and the reveal / hide step. The main watcher had its own,
        // and the two drifted (side Docks that never hid, a Dock that forgot its click state).
        let watcher = include_str!("watcher.rs");
        // The hide choice, steadied (`Steady::step` calls `wants_hidden`), with nothing beside it.
        assert!(watcher.contains("dock_steady.step(") && watcher.contains("extra_docks::Steady::default()"));
        assert!(!watcher.contains("extra_docks::wants_hidden("));
        assert!(include_str!("extra_docks.rs").contains("st.steady.step("));
        assert!(watcher.contains("extra_docks::dock_step("));
        assert!(watcher.contains("extra_docks::REVEAL_MS"));
        assert!(watcher.contains("extra_docks::leave_ms("));
    }

    #[test]
    fn a_dock_is_built_once_at_a_time() {
        let first = Building::start("dock-test_build");
        assert!(first.is_some());
        assert!(Building::start("dock-test_build").is_none(), "a second build waits for the first");
        assert!(Building::start("dock-test_other").is_some(), "other Docks are not held up");
        drop(first);
        assert!(Building::start("dock-test_build").is_some(), "free again when the build ends");
    }

    #[test]
    fn a_display_listed_twice_still_gets_one_dock() {
        let ds = [d(0, 0, true), d(1920, 0, false), d(1920, 0, false), d(0, 0, false)];
        let p = plan(&ds, true);
        assert_eq!(p, vec![("dock-1920_0".to_string(), (1920, 0)), ("dock-0_0".to_string(), (0, 0))]);
    }

    #[test]
    fn every_dock_appears_together_only_once_each_is_built_and_loaded() {
        let loaded: std::collections::BTreeSet<String> = ["dock-1920_0".to_string()].into();
        let both = ["dock-1920_0".to_string(), "dock-m2560_m517".to_string()];
        assert!(!all_ready_with(false, 0, &[], &loaded), "not planned yet");
        assert!(all_ready_with(true, 0, &[], &loaded), "one display: nothing to wait for");
        assert!(!all_ready_with(true, 1, &both[..1], &loaded), "one still being built");
        assert!(!all_ready_with(true, 0, &both, &loaded), "one page still loading");
        assert!(all_ready_with(true, 0, &both[..1], &loaded));
    }

    #[test]
    fn a_dock_waiting_out_a_delay_is_not_quiet() {
        let rep = Reports::default();
        let st = DockState::default();
        assert!(st.quiet(&rep));
        let mut leaving = DockState::default();
        leaving.leave_since = Some(Instant::now());
        assert!(!leaving.quiet(&rep));
        let mut uncovering = DockState::default();
        uncovering.steady.step("overlap", true, false, false, Instant::now());
        uncovering.steady.step("overlap", false, false, false, Instant::now());
        assert!(uncovering.steady.settling());
        assert!(!uncovering.quiet(&rep));
        assert!(!st.quiet(&Reports { menu_open: true, ..Reports::default() }));
        assert!(!st.quiet(&Reports { flyout: (0, 0, 300, 200), ..Reports::default() }));
    }

    #[test]
    fn search_holds_out_the_dock_of_its_own_display() {
        // Campton's displays: the 175% one up-left, the main one, one to the right.
        let left = (-2560, -517, 0, 1083);
        let main = (0, 0, 1920, 1080);
        let right = (1920, 0, 3840, 1080);
        let search_on_left = (-1800, 0, 1100, 640);
        assert!(centre_on(search_on_left, left));
        assert!(!centre_on(search_on_left, main) && !centre_on(search_on_left, right));
        // Straddling two displays: the one holding its centre.
        let straddle = (1700, 200, 600, 400);
        assert!(centre_on(straddle, right) && !centre_on(straddle, main));
    }

    #[test]
    fn reports_are_kept_per_dock() {
        report_pill("dock-test_a", 10.0, 20.0, 300.0, 64.0);
        set_menu_open("dock-test_a", true);
        report_pill("dock-test_b", 1.0, 2.0, 3.0, 4.0);
        assert_eq!(reports("dock-test_a").pill, (10, 20, 300, 64));
        assert!(reports("dock-test_a").menu_open && !reports("dock-test_b").menu_open);
        forget("dock-test_a");
        assert_eq!(reports("dock-test_a"), Reports::default());
    }
}
