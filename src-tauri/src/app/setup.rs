//! Startup: building windows (eagerly or on demand) and the body of `Builder::setup`.

use crate::app::fastwin::FastWin as _;
use crate::app::page_share::LensEngine as _;
use crate::*;
use std::sync::atomic::AtomicBool;

#[cfg(windows)]
pub(crate) fn apply_win11_obsidian_backdrop(window: &tauri::WebviewWindow, _acrylic: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE,
        DWMWCP_DONOTROUND,
    };

    if let Ok(raw_hwnd) = window.fast_hwnd() {
        let hwnd = HWND(raw_hwnd.0 as *mut _);
        unsafe {
            let dark: i32 = 1;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                &dark as *const i32 as *const _,
                std::mem::size_of::<i32>() as u32,
            );
            // Disable native 8px DWM corner frame so custom CSS border-radius never double-corners
            let corner = DWMWCP_DONOTROUND;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner as *const _ as *const _,
                std::mem::size_of_val(&corner) as u32,
            );
        }
    }
}

#[cfg(not(windows))]
pub(crate) fn apply_win11_obsidian_backdrop(_window: &tauri::WebviewWindow, _acrylic: bool) {}

/// Surfaces that may be marked `"create": false` in tauri.conf.json and built on first use.
pub(crate) const LAZY_LABELS: [&str; 21] = [
    "cleaner",
    // Lens setup, full screen: built at start-up only when the setup is due, else on first use.
    "setup",
    // First of the pop-outs: a rest of the pointer on the Top Bar opens it, so it is the one most
    // likely to be asked for while Lens is still starting.
    "quicksettings",
    "settings",
    "palette",
    "widgets",
    "launcher",
    "overview",
    "command",
    "testerhub",
    // Lens Studio (Backdrop Lab): built the first time it is opened.
    "studio",
    // Lens Pets: the full-screen Pet maker, the pet chat (docs/plans/pets.md §10) and the Pet lab (§11).
    "petmaker",
    "petchat",
    "petlab",
    // Lens Buddy's studio (docs/plans/lens-buddy.md): built the first time it is opened, and
    // never while the Buddy is hidden (crate::buddy::shut, checked in ensure_window).
    "buddy",
    // Feature setups (camera gestures, voice): full screen, built the first time one opens.
    "featuresetup",
    // Built at start-up only when their feature is on (performance pass, docs/plans/performance.md):
    // the voice HUD and conversation panel with voice on, the rest on first use.
    "voicehud",
    "conversation",
    "approval",
    "nowplaying",
    "apps",
];

/// Lazy windows never built at start-up, only when first opened: Lens Command and Cleaner, the
/// tester hub, Lens Studio, the three pet windows (most people never open the Pet maker or
/// the Pet lab, and a pet's chat opens on its first talk) and Lens Buddy's studio.
const FIRST_USE_ONLY: [&str; 12] =
    ["command", "cleaner", "testerhub", "studio", "petmaker", "petchat", "petlab", "buddy", "approval", "nowplaying", "apps", "featuresetup"];

/// The voice HUD and conversation panel: needed only while voice is on.
const VOICE_WINDOWS: [&str; 2] = ["voicehud", "conversation"];

/// Builds the voice windows when voice is on and they aren't built yet (start-up skips them while
/// voice is off; turning voice on, or the Dock's mic button, builds them).
pub(crate) fn ensure_voice_windows(app: &AppHandle) {
    if !crate::voice::config::VoiceConfig::load().enabled {
        return;
    }
    for label in VOICE_WINDOWS {
        if app.get_webview_window(label).is_none() {
            let _ = ensure_window(app, label, |_| {});
        }
    }
}

/// Hidden windows are closed again after sitting hidden this long. Their page and renderer are
/// freed; the next open builds them again (about a second, held until the page is up, see
/// [`build_window_from_config`]). Settings, Search, Quick settings, the widgets, the launcher and
/// Overview stay built (they are suspended instead, `app::suspend`).
const REAP_AFTER: Duration = Duration::from_secs(10 * 60);
/// Rarely used windows, closed after [`REAP_AFTER`] hidden.
///
/// Not here, because their open has to be instant and a rebuild takes about a second: the Lens
/// menu, Magic Start (it answers the Start key), Magic, Magic Search, the size flyout, the
/// selection bar, Lens Home and Snip. Also not here: Command (keeps its conversation across
/// opens), Lens Magic (a routine can run while it is hidden), the voice windows (a wake word
/// shows them without building them), and windows that a loop of their own keeps (desktop
/// widgets, the lyrics line, the gestures camera).
const REAPABLE: [&str; 16] = [
    "cleaner", "setup", "featuresetup", "testerhub", "studio", "petmaker", "petchat", "petlab", "buddy",
    "approval", "nowplaying", "apps", "tour", "arcade",
    // Only while the feature is off (turning it on builds them again): the Edge Shelf, and the voice
    // panel, which with Voice off is built for a window that is read out.
    "edgeshelf", "voicehud",
];

/// How long `label` may sit hidden before it is closed, or None when it is never closed now.
fn reap_after(app: &AppHandle, label: &str) -> Option<Duration> {
    let feature_on = match label {
        "edgeshelf" => app
            .try_state::<AppState>()
            .map(|_| crate::config::snapshot().edge_shelf_enabled())
            .unwrap_or(true),
        "voicehud" => crate::voice::is_on(),
        _ => false,
    };
    reap_wait(label, feature_on).or_else(|| kept_page_wait(label, crate::app::perf_tier::current().closes_kept_pages_after()))
}

/// [`reap_after`] without the app: pure (tested).
pub(crate) fn reap_wait(label: &str, feature_on: bool) -> Option<Duration> {
    (REAPABLE.contains(&label) && !feature_on).then_some(REAP_AFTER)
}

/// The pages kept built and suspended (Settings, Search, the widgets, Quick settings, the
/// launcher, Overview) are closed too after `after` hidden, on the Light tier. Pure (tested).
pub(crate) fn kept_page_wait(label: &str, after: Option<Duration>) -> Option<Duration> {
    after.filter(|_| crate::app::suspend::SUSPENDABLE.contains(&label))
}

/// Windows closed by the reaper and not built since: their next build waits for the page.
fn reaped() -> &'static Mutex<std::collections::HashSet<String>> {
    static SET: std::sync::OnceLock<Mutex<std::collections::HashSet<String>>> = std::sync::OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashSet::new()))
}

/// A rarely used window closed by its own page (Lens Studio's close button) is treated as the
/// reaper treats one it closes: its page is no longer up, and the next build waits for the page.
pub(crate) fn page_closed(label: &str) {
    if !REAPABLE.contains(&label) || crate::commands::power::quitting() {
        return;
    }
    if label == "cleaner" {
        crate::commands::cleaner::forget_maps();
    }
    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    reaped().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
}

static MAIN_THREAD: std::sync::OnceLock<thread::ThreadId> = std::sync::OnceLock::new();

/// True on the main (event loop) thread, once `run_setup` has noted it.
pub(crate) fn on_main_thread() -> bool {
    MAIN_THREAD.get().is_some_and(|id| *id == thread::current().id())
}

/// How long a rebuild of a reaped window waits for its page before it is shown anyway.
const REBUILD_READY_LIMIT: Duration = Duration::from_millis(1500);

/// Closes windows that have been hidden for their [`reap_after`] time. Never a visible window, one
/// still opening or closing, or one being built.
pub(crate) fn spawn_window_reaper(app: AppHandle) {
    crate::failsafe::thread::spawn(move || {
        use crate::app::fastwin::FastWin as _;
        let mut hidden_since: std::collections::HashMap<&'static str, std::time::Instant> = Default::default();
        for minutes in 1u64.. {
            thread::sleep(Duration::from_secs(60));
            if crate::commands::power::quitting() {
                return; // Quit closes every window itself
            }
            crate::catch_up::tick();
            sys_telemetry::log_memory(minutes);
            for &label in REAPABLE.iter().chain(crate::app::suspend::SUSPENDABLE.iter()) {
                let Some(win) = app.get_webview_window(label) else {
                    hidden_since.remove(label);
                    continue;
                };
                // Two statements: each lock is let go before the next (queued_presses comes first
                // wherever both are held).
                let waited_for = queued_presses().lock().unwrap_or_else(|e| e.into_inner()).contains_key(label);
                let building = waited_for || lazy_building().lock().unwrap_or_else(|e| e.into_inner()).contains(label);
                let Some(after) = reap_after(&app, label) else {
                    hidden_since.remove(label);
                    continue;
                };
                if building || win.fast_is_visible().unwrap_or(true) || !crate::app::surface_state::is_settled(label) {
                    hidden_since.remove(label);
                    continue;
                }
                let since = *hidden_since.entry(label).or_insert_with(std::time::Instant::now);
                if since.elapsed() >= after {
                    hidden_since.remove(label);
                    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
                    reaped().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
                    eprintln!("[Lens UI] The {label} window was hidden for {} min; closed to free its memory (it opens again on use).", after.as_secs() / 60);
                    let _ = win.destroy();
                }
            }
        }
    });
}

/// Labels `run_setup` is building right now (a subset of `lazy_building`).
fn setup_building() -> &'static Mutex<std::collections::HashSet<String>> {
    static SET: std::sync::OnceLock<Mutex<std::collections::HashSet<String>>> = std::sync::OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashSet::new()))
}

pub(crate) fn lazy_building() -> &'static Mutex<std::collections::HashSet<String>> {
    static SET: std::sync::OnceLock<Mutex<std::collections::HashSet<String>>> =
        std::sync::OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashSet::new()))
}

fn being_built() -> &'static Mutex<Vec<String>> {
    static LIST: Mutex<Vec<String>> = Mutex::new(Vec::new());
    &LIST
}

/// The windows whose WebView2 page is being made right now: what the main thread is most likely
/// busy with when it stops answering (app::mainwatch).
pub(crate) fn windows_being_built() -> Vec<String> {
    being_built().lock().unwrap_or_else(|e| e.into_inner()).clone()
}

/// Builds a window from its tauri.conf.json entry. Safe during `setup`; anywhere else it must run
/// on a thread that is NOT the main thread (WebView2 creation deadlocks inside sync commands).
pub(crate) fn build_window_from_config(app: &AppHandle, label: &str) -> Option<tauri::WebviewWindow> {
    if crate::commands::power::quitting() {
        return None; // Lens is leaving: nothing new comes on screen
    }
    let entry = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == label)?
        .clone();
    crate::tester::log("info", "surface", &format!("building the {label} window (already registered: {})", app.get_webview_window(label).is_some()));
    // Built again after the reaper closed it: hold it until its page is up, so the open that
    // follows looks like any other (its listeners hear the open, its first frame is painted).
    let rebuilding = reaped().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    if rebuilding {
        surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    }
    being_built().lock().unwrap_or_else(|e| e.into_inner()).push(label.to_string());
    let built = tauri::WebviewWindowBuilder::from_config(app, &entry).and_then(|b| crate::commands::wallpaper::frame_rules(b.lens_engine(label), label).build());
    being_built().lock().unwrap_or_else(|e| e.into_inner()).retain(|l| l != label);
    match built {
        Ok(win) => {
            crate::tester::log("info", "surface", &format!("built the {label} window"));
            if rebuilding && !on_main_thread() {
                let started = std::time::Instant::now();
                while started.elapsed() < REBUILD_READY_LIMIT
                    && !surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).contains(label)
                {
                    thread::sleep(Duration::from_millis(20));
                }
            }
            // Lens's app windows (Now Playing, Studio...) cover a Dock like any app's window.
            let own_app = if crate::app::watcher::is_own_app_label(label) {
                win.fast_hwnd().map(crate::app::fastwin::windows_hwnd::as_isize).unwrap_or(0)
            } else {
                0
            };
            crate::app::watcher::set_own_app_window(own_app, true);
            if label == crate::buddy::LABEL {
                crate::buddy::sense::answer_for(&win);
            }
            let l = label.to_string();
            win.on_window_event(move |e| {
                if matches!(e, tauri::WindowEvent::Destroyed) {
                    crate::app::watcher::set_own_app_window(own_app, false);
                    crate::tester::log("info", "surface", &format!("the {l} window was destroyed"));
                }
            });
            Some(win)
        }
        Err(e) => {
            eprintln!("[Lens UI] Could not create '{}' window: {:?}", label, e);
            None
        }
    }
}

/// Lens Music is a transparent, shadowless window whose page draws its own 8 px rounded edge.
/// Windows 11 rounds the window itself to the same 8 px, so nothing square (a light wedge at the
/// corners) can show outside the page's edge, and the web view paints no background of its own.
/// Maximised or full screen, Windows squares the corners again by itself (docs/MUSIC.md §2).
fn round_music_window(win: &tauri::WebviewWindow) {
    let _ = win.set_background_color(Some(tauri::window::Color(0, 0, 0, 0)));
    #[cfg(windows)]
    if let Ok(raw) = win.fast_hwnd() {
        use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND};
        let corner = DWMWCP_ROUND;
        // SAFETY: a live window handle and the attribute's own 4-byte value.
        unsafe {
            let _ = DwmSetWindowAttribute(
                raw,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner as *const _ as *const _,
                std::mem::size_of_val(&corner) as u32,
            );
        }
    }
}

/// What position_dock_and_bars does for a surface at startup, for one freshly built window.
pub(crate) fn first_open_setup(app: &AppHandle, label: &str, win: &tauri::WebviewWindow) {
    // Launcher and Overview never had the native backdrop applied; keep them as they were.
    if label != "launcher" && label != "overview" {
        apply_win11_obsidian_backdrop(win, true);
    }
    if label == "nowplaying" {
        round_music_window(win);
    }
    let Some(state) = app.try_state::<AppState>() else {
        return;
    };
    let cfg = crate::config::snapshot();
    let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
    if label == "settings" {
        position_settings_docked(app, &cfg, dock_w);
        return;
    }
    // Built on first use: on the display it was invoked from (app/invoker.rs).
    if let Some(mon) = crate::app::invoker::invoking_monitor(app, &cfg.func.target_monitor) {
        place_by_rule(&cfg, label, win, &mon);
    }
}

/// Places a surface that has a fixed spot on its display (the Widget drawer, Quick settings) on
/// `mon`. Others are left alone (palette: centred by its config; anchored opens place themselves).
pub(crate) fn place_by_rule(cfg: &LensConfig, label: &str, win: &tauri::WebviewWindow, mon: &tauri::window::Monitor) {
    {
        let (pos, size, work) = (mon.position(), mon.size(), mon.work_area());
        let info = win_monitors::MonitorInfo {
            id: String::new(),
            name: String::new(),
            x: pos.x,
            y: pos.y,
            width: size.width,
            height: size.height,
            work_x: work.position.x,
            work_y: work.position.y,
            work_width: work.size.width,
            work_height: work.size.height,
            scale: mon.scale_factor(),
            primary: false,
        };
        let layout = win_monitors::BarLayout {
            hide_native_taskbar: cfg.func.hide_native_taskbar,
            grounded_margin_bottom: cfg.dock.grounded_margin_bottom,
            top_bar_height: cfg.top_bar.height,
            top_bar_floating: cfg.top_bar.floating,
        };
        let rect = match label {
            "widgets" => Some(win_monitors::widgets_rect(&info, &layout)),
            "quicksettings" => Some(win_monitors::quicksettings_rect(&info, &layout)),
            _ => None, // palette: centred by its config; anchored opens position it themselves
        };
        if let Some(r) = rect {
            // Twice: a move onto a display with other scaling is rescaled on the way (B-62).
            crate::app::place::place_window(win, r.x, r.y, r.w, r.h);
            crate::app::place::place_window(win, r.x, r.y, r.w, r.h);
        }
    }
}

/// A press on a window that cannot take it yet: the command itself, run again once it can.
type Press = Box<dyn FnOnce(AppHandle) + Send + 'static>;

/// The latest press waiting for each window that is not ready for it yet (being built, still
/// closing). One per window: a later press replaces an earlier one, so pressing the gear three
/// times while Settings builds opens it once, on the page the last press asked for, instead of
/// opening, closing and opening it again (ORION, 2026-12-14: "takes about 3 times to open").
///
/// Also the lock that keeps presses and the end of a build in order: it is taken before
/// `lazy_building` and `setup_building`, wherever a build is claimed or let go.
fn queued_presses() -> &'static Mutex<std::collections::HashMap<String, Press>> {
    static MAP: std::sync::OnceLock<Mutex<std::collections::HashMap<String, Press>>> = std::sync::OnceLock::new();
    MAP.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

/// How long a press waits for a freshly built page to say it is listening before it runs anyway.
const PAGE_READY_LIMIT: Duration = Duration::from_millis(4000);
/// How long a press waits for a build started by someone else (start-up, the first-run setup).
const OTHER_BUILD_LIMIT: Duration = Duration::from_secs(30);
/// How long a press waits for a window the reaper is closing to be gone.
const CLOSE_LIMIT: Duration = Duration::from_secs(3);

fn page_ready(label: &str) -> bool {
    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).contains(label)
}

/// Waits (at most `limit`) for `label`'s page to report that its listeners are registered.
fn wait_for_page(label: &str, limit: Duration) -> bool {
    let started = std::time::Instant::now();
    while started.elapsed() < limit {
        if page_ready(label) {
            return true;
        }
        thread::sleep(Duration::from_millis(25));
    }
    page_ready(label)
}

/// Runs the press waiting for `label`, if there still is one.
fn run_queued_press(app: &AppHandle, label: &str) {
    let press = queued_presses().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
    if let Some(press) = press {
        press(app.clone());
    }
}

/// Runs `then` once the page of `label` hears what is sent to it: now, or when it is built.
pub(crate) fn when_page_ready(app: &AppHandle, label: &str, then: impl Fn() + Clone + Send + 'static) {
    let later = then.clone();
    if ensure_window(app, label, move |_| later()).is_some() {
        then();
    }
}

/// Returns the window if it can take a press now. Otherwise returns None and runs `retry` (the
/// press, off the main thread) once it can: a lazy window not built yet is built first, a window
/// being built (on first use or at start-up) is waited for until its page listens, and a window
/// the reaper is closing is waited out and built again. Only the latest press per window is kept.
pub(crate) fn ensure_window<F>(app: &AppHandle, label: &str, retry: F) -> Option<tauri::WebviewWindow>
where
    F: FnOnce(AppHandle) + Send + 'static,
{
    // Lens Buddy's studio is never built while the Buddy is hidden (docs/plans/lens-buddy.md,
    // "Release gate"). Checked here, so every way of opening a window by its label is covered.
    if crate::buddy::shut(label) {
        return None;
    }
    let mut queued = queued_presses().lock().unwrap_or_else(|e| e.into_inner());
    let exists = app.get_webview_window(label);
    let state = FirstUseState {
        exists: exists.is_some(),
        lazy: LAZY_LABELS.contains(&label),
        building: lazy_building().lock().unwrap_or_else(|e| e.into_inner()).contains(label),
        startup: setup_building().lock().unwrap_or_else(|e| e.into_inner()).contains(label),
        closing: exists.is_some() && reaped().lock().unwrap_or_else(|e| e.into_inner()).contains(label),
        queued: queued.contains_key(label),
    };
    let step = first_use_step(state);
    match step {
        FirstUse::Use => return exists,
        FirstUse::NotLazy => return None,
        // A press while an earlier one waits (or while a first-use build runs, which runs the
        // waiting press when its page is ready): this one replaces it. Handing out the half-built
        // window let a second press show a blank window that the first press's retry then closed
        // again: Settings flashed and shut itself (ORION, 2026-12-12).
        FirstUse::Queue => {
            queued.insert(label.to_string(), Box::new(retry));
            crate::tester::log("info", "surface", &format!("{label}: a press while it is not ready yet replaces the waiting one"));
            return None;
        }
        FirstUse::WaitForBuild | FirstUse::WaitForClose => {
            queued.insert(label.to_string(), Box::new(retry));
            drop(queued);
            let (app2, label2) = (app.clone(), label.to_string());
            let started = crate::failsafe::thread::spawn(move || {
                let started = std::time::Instant::now();
                if step == FirstUse::WaitForClose {
                    // Closed by the reaper a moment ago: let it go, then the press builds it again.
                    while started.elapsed() < CLOSE_LIMIT && app2.get_webview_window(&label2).is_some() {
                        thread::sleep(Duration::from_millis(25));
                    }
                    if app2.get_webview_window(&label2).is_some() {
                        // Still there: it was never closed, so it is a working window again.
                        reaped().lock().unwrap_or_else(|e| e.into_inner()).remove(&label2);
                    }
                } else {
                    // Built by start-up (or the first-run setup), which runs no press of its own.
                    while started.elapsed() < OTHER_BUILD_LIMIT
                        && (lazy_building().lock().unwrap_or_else(|e| e.into_inner()).contains(&label2)
                            || setup_building().lock().unwrap_or_else(|e| e.into_inner()).contains(&label2))
                    {
                        thread::sleep(Duration::from_millis(50));
                    }
                    // Registered is not listening: the page's events ("open", the page to show)
                    // only land once it is (seen as a Settings window that opened on the wrong
                    // page, or stayed see-through until it was pressed again).
                    if app2.get_webview_window(&label2).is_some() && !wait_for_page(&label2, PAGE_READY_LIMIT) {
                        crate::tester::log("warn", "surface", &format!("the {label2} page did not report ready within 4 s after its start-up build"));
                    }
                }
                run_queued_press(&app2, &label2);
            });
            if !started {
                queued_presses().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
            }
            return None;
        }
        FirstUse::Build => {}
    }
    lazy_building().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
    queued.insert(label.to_string(), Box::new(retry));
    drop(queued);
    let app2 = app.clone();
    let label2 = label.to_string();
    let started = crate::failsafe::thread::spawn(move || {
        surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).remove(&label2);
        let built = build_window_from_config(&app2, &label2);
        if let Some(win) = &built {
            first_open_setup(&app2, &label2, win);
            let started = std::time::Instant::now();
            let ready = wait_for_page(&label2, PAGE_READY_LIMIT);
            eprintln!("[Lens UI] {label2}: built on first use, page ready after {} ms", started.elapsed().as_millis());
            if !ready {
                crate::tester::log("warn", "surface", &format!("the {label2} page did not report ready within 4 s (registered: {})", app2.get_webview_window(&label2).is_some()));
            }
        }
        // Let go of the build and take the waiting press in one step, so a press can't land in
        // between and be either lost or run twice.
        let press = {
            let mut queued = queued_presses().lock().unwrap_or_else(|e| e.into_inner());
            lazy_building().lock().unwrap_or_else(|e| e.into_inner()).remove(&label2);
            queued.remove(&label2)
        };
        match (built, press) {
            (Some(_), Some(press)) => press(app2),
            (None, Some(_)) => {
                crate::tester::log("warn", "surface", &format!("the {label2} window could not be built; the press was dropped"));
            }
            _ => {}
        }
    });
    if !started {
        // This press is lost; the next one builds the window.
        let mut queued = queued_presses().lock().unwrap_or_else(|e| e.into_inner());
        lazy_building().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
        queued.remove(label);
    }
    None
}

/// What `ensure_window` knows about a window when a press arrives.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub(crate) struct FirstUseState {
    /// Registered with Tauri (its page may still be loading).
    pub exists: bool,
    /// One of [`LAZY_LABELS`]: built on first use.
    pub lazy: bool,
    /// A build is running (first use, start-up or the first-run setup).
    pub building: bool,
    /// That build is the start-up one.
    pub startup: bool,
    /// The reaper closed it and it is not gone yet.
    pub closing: bool,
    /// A press is already waiting for it.
    pub queued: bool,
}

/// What `ensure_window` does with a press.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum FirstUse {
    /// Built, settled and listening: run the action on it.
    Use,
    /// Not a lazy surface and not there: nothing to do.
    NotLazy,
    /// Someone already runs a waiting press when the window is ready: this press replaces it.
    Queue,
    /// Being built by start-up or the first-run setup: wait for the page, then run this press.
    WaitForBuild,
    /// Being closed by the reaper: wait until it is gone, then run this press (it builds it again).
    WaitForClose,
    /// Not built: build it, then run this press once its page listens.
    Build,
}

/// Pure (tested): the step for a press, from what is known about its window.
pub(crate) fn first_use_step(s: FirstUseState) -> FirstUse {
    if s.queued {
        return FirstUse::Queue;
    }
    if s.building {
        // A first-use build always has its own press waiting (`queued`), so a build with none is
        // start-up's or the first-run setup's.
        return FirstUse::WaitForBuild;
    }
    match (s.exists, s.closing, s.lazy) {
        (true, true, _) => FirstUse::WaitForClose,
        (true, false, _) => FirstUse::Use,
        (false, _, false) => FirstUse::NotLazy,
        (false, _, true) => FirstUse::Build,
    }
}

#[cfg(test)]
mod first_use_tests {
    use super::{first_use_step, FirstUse, FirstUseState};

    fn st(f: impl FnOnce(&mut FirstUseState)) -> FirstUseState {
        let mut s = FirstUseState { lazy: true, ..Default::default() };
        f(&mut s);
        s
    }

    #[test]
    fn a_second_press_during_a_first_use_build_replaces_the_first() {
        // The gear pressed twice while Settings builds on first use: the second press must not get
        // the half-built window, and the two must not both run (open, then close again).
        assert_eq!(first_use_step(st(|s| { s.exists = true; s.building = true; s.queued = true })), FirstUse::Queue);
        assert_eq!(first_use_step(st(|s| { s.building = true; s.queued = true })), FirstUse::Queue);
    }

    #[test]
    fn presses_during_a_start_up_build_wait_and_only_the_last_runs() {
        // Lazy windows off (Balanced, Full): Settings is built at start-up, which runs no press.
        let first = st(|s| { s.exists = true; s.building = true; s.startup = true });
        assert_eq!(first_use_step(first), FirstUse::WaitForBuild);
        // The next press finds the first one waiting: it replaces it, no second waiter.
        assert_eq!(first_use_step(FirstUseState { queued: true, ..first }), FirstUse::Queue);
        // Built, but the waiting press has not run yet (its page is still loading): still queued.
        assert_eq!(first_use_step(st(|s| { s.exists = true; s.queued = true })), FirstUse::Queue);
        // The first-run setup's own build (no press of its own) is waited for the same way.
        assert_eq!(first_use_step(st(|s| { s.building = true })), FirstUse::WaitForBuild);
    }

    #[test]
    fn a_window_the_reaper_is_closing_is_built_again_not_used() {
        // Light closes Settings after it sits hidden; a press as it goes must not land on it.
        assert_eq!(first_use_step(st(|s| { s.exists = true; s.closing = true })), FirstUse::WaitForClose);
        assert_eq!(first_use_step(st(|s| { s.exists = true; s.closing = true; s.queued = true })), FirstUse::Queue);
    }

    #[test]
    fn settled_and_missing_windows() {
        assert_eq!(first_use_step(st(|s| s.exists = true)), FirstUse::Use);
        assert_eq!(first_use_step(FirstUseState { exists: true, ..Default::default() }), FirstUse::Use);
        assert_eq!(first_use_step(st(|_| {})), FirstUse::Build);
        assert_eq!(first_use_step(FirstUseState::default()), FirstUse::NotLazy);
    }
}

/// How long the start-up windows wait for the Dock and Top Bar before being built anyway.
const CORE_FIRST_LIMIT: Duration = Duration::from_secs(25);
/// After the reveal, before the first start-up window is built.
const REVEAL_SETTLE: Duration = Duration::from_millis(1500);
/// Between two start-up window builds.
const BETWEEN_BUILDS: Duration = Duration::from_millis(200);

pub(crate) fn core_surfaces_ready() -> bool {
    let set = surface_ready_set().lock().unwrap_or_else(|e| e.into_inner());
    set.contains("dock") && set.contains("topbar")
}

/// How long one start-up window build may take before the next one is started anyway.
const LAZY_BUILD_LIMIT: Duration = Duration::from_secs(20);

/// The setup is due (first launch or a new version): its full-screen window opens by itself.
fn show_setup_on_launch(handle: &AppHandle) {
    let h = handle.clone();
    let _ = crate::app::mainwatch::on_main(handle, "opening the setup", move || {
        let st = h.state::<crate::app::AppState>();
        crate::commands::surfaces::open_surface(h.clone(), st, "setup".into());
    });
}

/// Builds the start-up windows in `labels`, one at a time, off the main thread.
fn build_lazy_windows(handle: &AppHandle, labels: &[&'static str]) {
    // The Dock and Top Bar first: each start-up window is a WebView2 page of its own, and building
    // a dozen of them at once kept the Dock and Top Bar from loading for many seconds on a busy PC
    // (2026-12-01). Wait until Lens has taken over the desktop, or CORE_FIRST_LIMIT at most, and
    // then a moment more: the reveal itself (three pages shown, the bar taken away) runs on the
    // main thread, and a WebView build right then kept the start-up bar on screen for seconds.
    let waited = std::time::Instant::now();
    while waited.elapsed() < CORE_FIRST_LIMIT && !crate::app::loadguard::revealed() {
        thread::sleep(Duration::from_millis(50));
    }
    thread::sleep(REVEAL_SETTLE);
    eprintln!(
        "[Lens UI] Dock and Top Bar {} after {:.1}s; building the other windows.",
        if core_surfaces_ready() { "ready" } else { "still loading" },
        waited.elapsed().as_secs_f64()
    );
    let mut all_built = true;
    for &label in labels {
        // Claim the label first: a first-use build (`ensure_window`) started from another thread at
        // the same moment would otherwise build a second window under the same label, leaving an
        // orphaned page Tauri no longer knows about (seen in CI as two Settings pages).
        // Both marks go on together, under the press lock: a press that saw "building" without
        // "start-up" in between was taken for a first-use build's and dropped.
        {
            let _presses = queued_presses().lock().unwrap_or_else(|e| e.into_inner());
            if handle.get_webview_window(label).is_some()
                || !lazy_building().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string())
            {
                continue;
            }
            setup_building().lock().unwrap_or_else(|e| e.into_inner()).insert(label.to_string());
        }
        let (tx, rx) = std::sync::mpsc::channel();
        let h = handle.clone();
        // Both marks come off together; a press waiting for this build runs once the page
        // listens (ensure_window, FirstUse::WaitForBuild).
        let done = move || {
            let _presses = queued_presses().lock().unwrap_or_else(|e| e.into_inner());
            lazy_building().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
            setup_building().lock().unwrap_or_else(|e| e.into_inner()).remove(label);
        };
        let started = crate::failsafe::thread::spawn(move || {
            let built = build_window_from_config(&h, label).is_some();
            // The next build starts now, but the marks stay on until this page listens. Taken off
            // at once, a press in between showed the window over a page that had not heard it: an
            // empty panel, then the wrong tab, with no glide (2026-12-26).
            let _ = tx.send(());
            if built && label != "setup" {
                wait_for_page(label, PAGE_READY_LIMIT);
            }
            done();
        });
        if !started {
            done();
        }
        let built = rx.recv_timeout(LAZY_BUILD_LIMIT).is_ok();
        // A breath between builds, so clicks, hides and the Dock's own work get the main thread.
        thread::sleep(BETWEEN_BUILDS);
        if built && label == "setup" {
            // After Lens has taken over the desktop, never over a half-started one.
            let waited = std::time::Instant::now();
            while !crate::app::loadguard::revealed() && waited.elapsed() < Duration::from_secs(60) {
                thread::sleep(Duration::from_millis(100));
            }
            show_setup_on_launch(handle);
        }
        if !built {
            all_built = false;
            eprintln!("[Lens UI] Building the {label} window took more than {}s; carrying on without waiting.", LAZY_BUILD_LIMIT.as_secs());
            crate::tester::log("warn", "setup", &format!("{label} window build is slow"));
        }
    }
    // An update swap: the old Lens steps aside when this one takes over the desktop
    // (app::loadguard reveal signals it), not before.
    crate::source_update::catch_up_after_swap();
    if all_built {
        eprintln!("[Lens UI] Start-up windows built.");
    } else {
        eprintln!("[Lens UI] Start-up windows: a build is still running.");
    }
}

/// Everything `tauri::Builder::setup` does once the app exists: lazy windows, system integration,
/// opt-in services, the tray icon, global hotkeys and the background watcher.
#[allow(clippy::too_many_arguments)]
pub(crate) fn run_setup(
    app: &mut tauri::App,
    initial_config: LensConfig,
    running_as_shell: bool,
    bg_dock_pill_width: Arc<Mutex<f64>>,
    bg_dock_menu_open: Arc<Mutex<bool>>,
    bg_topbar_visible: Arc<AtomicBool>,
    bg_topbar_search_open: Arc<AtomicBool>,
) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.handle().clone();
    let _ = MAIN_THREAD.set(thread::current().id());

    // The Dock, Top Bar and desktop tab exist from tauri.conf.json; watch them from the start, so
    // nothing later in setup can keep them from being guarded (B-31).
    // Names whatever holds the main thread, and keeps the load guard from reloading pages that
    // only could not answer because of it.
    // The centred loading bar was opened first thing in `.setup` (lib.rs): the only thing on
    // screen until Lens takes over the desktop.
    crate::app::mainwatch::start(&handle);
    crate::app::hang_cloak::start(&handle);
    crate::app::fresh_start::watch_compositor(&handle);
    // `lens-ui.exe --quit` runs this Lens's own Quit; the Start menu keeps a way out.
    crate::guardian::handback::listen(&handle);
    let _ = std::thread::Builder::new().name("lens-start-menu".into()).spawn(crate::guardian::handback::ensure_start_menu_links);
    // Before the reveal can happen: a fresh Lens holds it for the first-run setup.
    crate::app::first_setup::begin(
        initial_config.onboarding_completed,
        running_as_shell,
        crate::app::integration::automated(&handle),
    );
    // Today's automatic settings backup (one a day and one per new version, newest seven kept), off
    // the main thread so it never slows the start (docs/FAILSAFE.md §12).
    let _ = std::thread::Builder::new().name("lens-auto-backup".into()).spawn(|| {
        match crate::win_backup::run_auto_backup(&crate::config::config_dir(), env!("CARGO_PKG_VERSION")) {
            Ok(Some(p)) => eprintln!("[Lens] Settings backed up: backups\\auto\\{}", p.file_name().and_then(|n| n.to_str()).unwrap_or("")),
            Ok(None) => {}
            Err(e) => eprintln!("[Lens] Automatic settings backup skipped: {e}"),
        }
    });
    crate::app::loadguard::start(&handle);
    // Hold to size: the caption engine opens the size flyout through this handle.
    crate::commands::size_flyout::init(&handle);
    // 0.6: retired wallpaper scenes and living packs become Backdrop Lab presets, once, before any
    // wallpaper window reads its settings (docs/plans/backdrops-0.6.md).
    crate::backdrop_migration::run_once(&initial_config.theme.preset);

    // Windows marked "create": false in tauri.conf.json: build them now unless on-demand windows
    // are enabled. They are built on a background thread, one after the other, never inside
    // setup: on CI one of these builds sometimes never finished (its page stayed on about:blank),
    // and while it was being built on the main thread, setup never got past it, so the load
    // guard, the caption engine, the tray and the hotkeys never started (B-31). A build that takes
    // longer than LAZY_BUILD_LIMIT is reported and the next window is built anyway.
    spawn_window_reaper(handle.clone());
    crate::app::suspend::start(handle.clone());

    // Apply the initial taskbar preference (hidden by default, see FuncConfig). The native desktop
    // icons stay where they are: Lens only shows its Desktop tab, and the icons are tucked away
    // only when the person asks (the tab's right-click or the drawer's Condense). Showing them here
    // also repairs a run that ended with them hidden and no chance to restore them.
    // The taskbar goes only when Lens takes over the desktop in one step, Dock and Top Bar shown
    // at the same moment (app::loadguard reveal); until then Windows looks as it did.
    if !initial_config.func.hide_native_taskbar {
        set_native_taskbar_hidden(false);
    }
    // On its own thread: an Explorer that is slow at sign-in must not hold up the start.
    let _ = crate::win_taskbar::show_desktop_icons_beside();

    // Window styling (borders, title bars, roundness, the window buttons) starts when Lens takes over
    // the desktop, so other apps' windows change once, in the same moment as everything else, and
    // during an update switch they keep the old Lens's identical styling until then (DESIGN.md §9.4).
    // Until setup is finished or skipped this waits (app::first_setup, docs/SAFETY_STANDARDS.md S4).
    crate::app::loadguard::on_reveal(&handle, |_| crate::app::first_setup::start_styling_or_hold());
    // Auto-register startup in release builds when enabled
    #[cfg(not(debug_assertions))]
    if initial_config.func.run_on_startup {
        let _ = set_run_on_startup(true);
    }

    // Dock, top bar and desktop tab stay hidden until their pages report ready (B-21); the load
    // guard watching them was started at the top of setup.
    crate::app::start_watch::step("placing the Dock and Top Bar");
    position_dock_and_bars(&handle, &initial_config);

    // Shell mode: start the user's startup apps, then mark the boot good after ~20 s.
    if running_as_shell {
        crate::failsafe::thread::spawn(|| {
            thread::sleep(Duration::from_secs(3));
            let n = win_shell::run_startup_apps();
            eprintln!("[Lens Shell] Started {} startup item(s).", n);
        });
    }
    crate::failsafe::thread::spawn(|| {
        thread::sleep(Duration::from_secs(win_shell::BOOT_OK_AFTER_SECS));
        win_shell::mark_shell_boot_ok();
    });
    // A sign-in start asking "Start Lens?" (app::start_ask) starts nothing else until the person
    // says Start: no hooks, hotkeys, tray icon, wallpaper, services or extra windows, only the
    // hidden Dock, Top Bar and desktop tab pages loading behind the card. Not now quits with
    // nothing to undo. Every other start goes on at once (docs/plans/clean-startup.md).
    if crate::app::start_ask::asked() {
        let h = handle.clone();
        crate::failsafe::thread::spawn(move || {
            if !crate::app::start_ask::wait() {
                eprintln!("[Lens UI] \"Start Lens?\" -> not now: nothing else was started.");
                return;
            }
            let main = h.clone();
            let _ = crate::app::mainwatch::on_main(&h, "starting Lens after the start question", move || {
                if let Err(e) = start_live(&main, initial_config, running_as_shell, bg_dock_pill_width, bg_dock_menu_open, bg_topbar_visible, bg_topbar_search_open) {
                    eprintln!("[Lens UI] Starting Lens after \"Start Lens?\" failed: {e}");
                }
            });
        });
        return Ok(());
    }
    start_live(&handle, initial_config, running_as_shell, bg_dock_pill_width, bg_dock_menu_open, bg_topbar_visible, bg_topbar_search_open)
}

/// Everything that touches Windows or the person's screen beyond the hidden start-up pages:
/// start-up windows, the window tracker, hooks, hotkeys, the tray icon, services, the wallpaper.
/// Runs on the main thread, at once on a normal start or after Start on the "Start Lens?" card.
#[allow(clippy::too_many_arguments)]
pub(crate) fn start_live(
    app: &AppHandle,
    initial_config: LensConfig,
    running_as_shell: bool,
    bg_dock_pill_width: Arc<Mutex<f64>>,
    bg_dock_menu_open: Arc<Mutex<bool>>,
    bg_topbar_visible: Arc<AtomicBool>,
    bg_topbar_search_open: Arc<AtomicBool>,
) -> Result<(), Box<dyn std::error::Error>> {
    let handle = app.clone();
    crate::app::start_watch::step("starting hooks, hotkeys, the tray icon and services");
    // Crash-loop guard: this start counts as good once all of Lens has been up for a while. Behind
    // the "Start Lens?" card only its pages are, so the count starts here.
    crate::app::safe_start::mark_started_when_up();
    // A page of Settings asked for while Settings is still being built is shown once it listens.
    crate::commands::surfaces::watch_settings_asks(&handle);
    // Started before setup ran in older builds (lib.rs); none of it is needed for the hidden pages.
    bridge::autostart(crate::commands::bridge::emitter(&handle));
    voice::init(&handle);
    crate::commands::coreapps::init_timers(&handle);
    crate::tellme::watch::init(&handle);
    // Search lists apps before files, so have the installed apps ready before the first search.
    sys_telemetry::prewarm_installed_apps();

    let lazy: Vec<&'static str> = LAZY_LABELS
        .iter()
        .copied()
        .filter(|&label| {
            if label == "setup" {
                // Never in the middle of an update switch: the person was using Lens a second ago.
                let swapping = std::env::var_os(crate::source_update::SWAP_READY_ENV).is_some();
                return !swapping && crate::commands::setup_flow::setup_due(&initial_config);
            }
            // Rarely used windows are always built on first use: each one is a WebView2 page
            // (a renderer process and 50-150 MB) that sat hidden all day otherwise.
            if VOICE_WINDOWS.contains(&label) {
                return crate::voice::config::VoiceConfig::load().enabled;
            }
            // Light (app/perf_tier.rs) builds these on first use too, as "on demand" does.
            !FIRST_USE_ONLY.contains(&label)
                && !initial_config.func.lazy_windows
                && crate::app::perf_tier::current().builds_pages_up_front()
        })
        .collect();
    // A fresh Lens: the setup is built first and opens at once, full screen, before the take-over
    // (app::first_setup), not after the other start-up windows.
    let lazy: Vec<&'static str> = if crate::app::first_setup::holding() {
        let h = handle.clone();
        lazy_building().lock().unwrap_or_else(|e| e.into_inner()).insert("setup".to_string());
        let started = crate::failsafe::thread::spawn(move || {
            let built = build_window_from_config(&h, "setup").is_some();
            lazy_building().lock().unwrap_or_else(|e| e.into_inner()).remove("setup");
            if built {
                show_setup_on_launch(&h);
            }
        });
        if !started {
            lazy_building().lock().unwrap_or_else(|e| e.into_inner()).remove("setup");
        }
        lazy.into_iter().filter(|&l| l != "setup").collect()
    } else {
        lazy
    };
    let lazy_handle = handle.clone();
    crate::failsafe::thread::spawn(move || build_lazy_windows(&lazy_handle, &lazy));

    // Event-driven window tracking: pushes the window list to the pages listening the moment it
    // changes, and styles new windows from outside their process. Icons go by key (`iconKey`);
    // pages fetch each one once. Hidden pages stop listening (Tauri only sends to listeners) and
    // ask for the list again when shown (useRunningWindows).
    #[cfg(windows)]
    {
        let ev_handle = handle.clone();
        let last_sig = Mutex::new(String::new());
        win_events::start_window_event_tracker(move || {
            let list = crate::win_windows::list_running_windows_keyed();
            let sig: String = list
                .iter()
                .map(|w| {
                    format!(
                        "{}|{}|{}{}{}|{};",
                        w.hwnd,
                        w.title,
                        w.is_focused as u8,
                        w.is_minimized as u8,
                        w.is_maximized as u8,
                        w.icon_key.as_deref().unwrap_or("")
                    )
                })
                .collect();
            let mut last = last_sig.lock().unwrap_or_else(|e| e.into_inner());
            if *last != sig {
                *last = sig;
                let _ = ev_handle.emit("lens://windows-changed", &list);
            }
        });
    }


    // Refresh the Windhawk mod only if the person installed it earlier (never installs it), and not
    // when their windows have Windows' own frames: the mod draws Lens's.
    if crate::commands::theme::frames_of(&initial_config) == crate::win_dwm_engine::Frames::Lens {
        let _ = sync_lens_windhawk_mod(
            "#0C0C0F",
            "#27272C",
            initial_config.theme.border_radius,
            false,
        );
    }

    // Desktop icons clear of the bars: its own thread, which waits for the Dock and Top Bar.
    crate::icon_room::start(&handle);

    // An old WebView2 runtime gets one notice (Lens still starts).
    crate::app::webview_check::check(&handle);
    // Lens Cleaner: snapshot / low-space alert / weekly SAFE clean, each off until turned on.
    crate::commands::cleaner::start_background(handle.clone());
    // ThumbDesk: the badge on its Dock icon (idle unless it's installed and pinned).
    crate::commands::thumbdesk::start_badge(handle.clone());
    // Desktop widgets (off by default): the host window just above the desktop.
    // Its desktop row tucks Windows' icons away: at the reveal, with everything else.
    crate::app::loadguard::on_reveal(&handle, |h| crate::commands::desktop_widgets::start(h.clone()));
    // Lens Pets (off by default): the pet windows, built after the Dock and Top Bar are ready.
    crate::pets::start(&handle);
    // Desk Buddy (off by default, and hidden with the rest of Lens Buddy): the same way.
    crate::buddy::desk::start(&handle);
    // Lens Mobile and camera gestures (both off by default): serve / watch only if left on.
    {
        let h = handle.clone();
        crate::failsafe::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(6));
            crate::mobile::start_if_enabled(&h);
            crate::commands::mobile::watch_gestures(&h);
        });
    }

    // Auto-tiling + workspaces (both default off; inert until enabled)
    {
        let wa = handle.clone();
        win_tiler::set_work_area_provider(move || {
            let cfg = crate::config::snapshot();
            tiling_work_area(&wa, &cfg)
        });
        let th = handle.clone();
        win_tiler::set_tiling_status_listener(move |s| {
            let _ = th.emit("lens://tiling-changed", s);
        });
        let wh = handle.clone();
        win_workspaces::set_workspace_status_listener(move |s| {
            let _ = wh.emit("lens://workspaces-changed", s);
        });
        win_workspaces::apply_workspaces_config(initial_config.workspaces.clone());
        win_tiler::apply_tiling_config(initial_config.tiling.clone());
    }

    // Productivity input (all off by default): hot corners, Alt+drag, quiet hours, app summon.
    let hc = handle.clone();
    win_hotcorners::set_action_handler(move |action| {
        crate::commands::shell::run_corner_action(&hc, &action);
    });
    win_hotcorners::apply_hot_corners_config(initial_config.hot_corners.clone());
    win_altdrag::apply_alt_drag_config(initial_config.alt_drag.clone());
    win_notifications::set_dnd_schedule(initial_config.dnd_schedule.clone());
    win_notifications::watch_dnd(&handle); // a timed Do Not Disturb set before Lens restarted
    crate::commands::shell::sync_app_summon(&handle, &initial_config.app_summon);

    // Wallpaper (default off) + its pause monitor. Its window is built only while a Lens wallpaper
    // is on: here, in setup, as Tauri used to build it, so a start with it on looks the same.
    if handle.get_webview_window("wallpaper").is_none()
        && crate::commands::wallpaper::has_room(&handle, &win_wallpaper::current_state())
        && !crate::backdrop_guard::held()
    {
        let _ = build_window_from_config(&handle, "wallpaper");
    }
    // Attached when Lens takes over the desktop, in the same moment as the Dock and Top Bar, never
    // seconds before them (the page loads hidden until then).
    crate::app::loadguard::on_reveal(&handle, sync_wallpaper);
    let wp = handle.clone();
    win_wallpaper::start_pause_monitor(move |reason| {
        let _ = wp.emit("lens://wallpaper-pause", reason);
        // A paused wallpaper (covered, on battery) doesn't react to the pointer either.
        crate::app::integration::sync_desktop_input(&wp, &win_wallpaper::current_state());
    }, {
        let wp = handle.clone();
        move |label: &str, reason: Option<&'static str>| {
            // Another screen's wallpaper pauses for what covers its own screen.
            let _ = wp.emit_to(label, "lens://wallpaper-pause-screen", reason);
            crate::app::integration::sync_desktop_input(&wp, &win_wallpaper::current_state());
        }
    }, {
        let wp = handle.clone();
        move || {
            wp.webview_windows()
                .into_keys()
                .filter(|l| l.starts_with(crate::commands::wallpaper::EXTRA_PREFIX))
                .collect()
        }
    }, {
        // Explorer restarted and took the wallpaper window with it: build and attach it again.
        // On the wallpaper thread (finding the desktop layer can wait on Explorer), in turn with
        // any other wallpaper change.
        let wp = handle.clone();
        move || crate::commands::wallpaper::sync_wallpaper_soon(&wp)
    });

    // File index for search: first build after 8 s, refresh every 15 min, cancellable
    win_search::start_file_index();
    crate::win_night_light::start();

    // Plugins: copy the 4 example plugins once, all switched off
    if let Err(e) = win_plugins::install_example_plugins_if_first_run() {
        eprintln!("[Lens Plugins] Example install skipped: {}", e);
    }

    // Opt-in services
    if initial_config.mcp.enabled {
        sync_mcp_server(&handle, true);
    }
    if initial_config.func.tray_host {
        start_tray_host_with_events(&handle);
    }
    if initial_config.func.clipboard_history {
        start_clipboard_with_events(&handle);
    }

    // Settings no longer opens by itself on every start (DESIGN.md §9.4): a start shows nothing
    // but the loading bar and then the desktop. It is built hidden and opens from the Dock.
    eprintln!("[Lens UI] Setup complete!");

    crate::app::tray::build_tray(&handle)?;

    // Global hotkeys: palette and widgets (from config.func), Launcher and Overview. None until
    // setup is finished or skipped (app/hotkeys.rs, docs/SAFETY_STANDARDS.md S4).
    crate::app::hotkeys::sync(&handle, &crate::config::snapshot());

    // Alt+1..9 activates the Nth Dock app (opt-in: takes these keys away from every app).
    if initial_config.func.dock_number_hotkeys {
        let digits = [
            Code::Digit1,
            Code::Digit2,
            Code::Digit3,
            Code::Digit4,
            Code::Digit5,
            Code::Digit6,
            Code::Digit7,
            Code::Digit8,
            Code::Digit9,
        ];
        for (i, code) in digits.into_iter().enumerate() {
            let h = handle.clone();
            let _ = handle.global_shortcut().on_shortcut(
                Shortcut::new(Some(Modifiers::ALT), code),
                move |_app, _s, ev| {
                    if ev.state == ShortcutState::Pressed {
                        let _ = h.emit_to("dock", "lens://dock-activate-index", (i + 1) as u32);
                    }
                },
            );
        }
    }

    // Shell mode only: Ctrl+Alt+Shift+E brings Windows Explorer back at any time.
    if running_as_shell {
        let explorer_shortcut = Shortcut::new(
            Some(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT),
            Code::KeyE,
        );
        let _ = handle.global_shortcut().on_shortcut(explorer_shortcut, move |_app, _s, ev| {
            if ev.state == ShortcutState::Pressed {
                let _ = win_shell::start_explorer_as_shell(true, false);
            }
        });
    }

    // Keyboard tiling — opt-in, because global hotkeys take these keys away from every app
    if initial_config.func.tiling_hotkeys {
        let ca = Modifiers::CONTROL | Modifiers::ALT;
        let cas = Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT;
        let als = Modifiers::ALT | Modifiers::SHIFT;
        let bindings: [(Modifiers, Code, &'static str, &'static str); 18] = [
            (als, Code::ArrowLeft, "focus", "left"),
            (als, Code::ArrowRight, "focus", "right"),
            (als, Code::ArrowUp, "focus", "up"),
            (als, Code::ArrowDown, "focus", "down"),
            (ca, Code::ArrowLeft, "snap", "left"),
            (ca, Code::ArrowRight, "snap", "right"),
            (ca, Code::ArrowUp, "snap", "top"),
            (ca, Code::ArrowDown, "snap", "bottom"),
            (ca, Code::KeyU, "snap", "top-left"),
            (ca, Code::KeyI, "snap", "top-right"),
            (ca, Code::KeyJ, "snap", "bottom-left"),
            (ca, Code::KeyK, "snap", "bottom-right"),
            (ca, Code::Enter, "snap", "maximize"),
            (ca, Code::KeyC, "snap", "center"),
            // Not Ctrl+Alt+Space (Lens Command's key) and not Ctrl+Alt+Shift+Arrow (swap): the
            // same keys as win_tiler::TILING_HOTKEYS, which Settings shows.
            (ca, Code::PageDown, "cycle", "next"),
            (ca, Code::PageUp, "cycle", "prev"),
            (ca, Code::KeyT, "tile", "focus-stack"),
            (ca, Code::KeyG, "tile", "grid"),
        ];
        for (mods, code, action, arg) in bindings {
            let h = handle.clone();
            let _ = handle.global_shortcut().on_shortcut(
                Shortcut::new(Some(mods), code),
                move |_app, _s, ev| {
                    if ev.state == ShortcutState::Pressed {
                        run_tiling_from_key(&h, action, arg);
                    }
                },
            );
        }
        // Auto-tiling extras: swap, float, monocle, stack, resize, retile, workspaces 1–3
        let extra: [(Modifiers, Code, &'static str, &'static str); 15] = [
            (cas, Code::ArrowLeft, "swap", "left"),
            (cas, Code::ArrowRight, "swap", "right"),
            (cas, Code::ArrowUp, "swap", "up"),
            (cas, Code::ArrowDown, "swap", "down"),
            (ca, Code::KeyF, "float", ""),
            (ca, Code::KeyM, "monocle", ""),
            (ca, Code::KeyS, "stack", ""),
            (ca, Code::KeyN, "stack-next", ""),
            (ca, Code::KeyP, "promote", ""),
            (ca, Code::Equal, "resize", "grow"),
            (ca, Code::Minus, "resize", "shrink"),
            (ca, Code::KeyR, "retile", ""),
            (als, Code::Digit1, "workspace", "1"),
            (als, Code::Digit2, "workspace", "2"),
            (als, Code::Digit3, "workspace", "3"),
        ];
        for (mods, code, action, arg) in extra {
            let h = handle.clone();
            let _ = handle.global_shortcut().on_shortcut(
                Shortcut::new(Some(mods), code),
                move |_app, _s, ev| {
                    if ev.state == ShortcutState::Pressed {
                        run_tiling_from_key(&h, action, arg);
                    }
                },
            );
        }
    }

    // Wave 4–6 features: shell keys, pointer effects, Playground idle mode, crash reports and
    // updates, the browser bridge adapters, clipboard history v2 and Lens Command hotkeys.
    crate::app::integration::setup(&handle, &initial_config);

    // Apps asking for attention (FlashWindowEx): the Dock shows them like the taskbar would.
    crate::attention::start(handle.clone());

    // Spotify opening: ask once whether Lens Music should cover it (then do so if the answer was yes).
    crate::music::spotify_overlay::start(&handle);

    // Background thread: theme sync, Top Bar / Dock auto-hide, click-through, desktop tab.
    crate::app::watcher::spawn_watcher(
        handle.clone(),
        bg_dock_pill_width,
        bg_dock_menu_open,
        bg_topbar_visible,
        bg_topbar_search_open,
    );
    // Started from the Lens Apps desktop icon while Lens wasn't running: open Lens Apps once
    // the windows are up.
    if crate::desktop_shortcut::take_open_apps_at_start() {
        let h = handle.clone();
        crate::failsafe::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(2500));
            let h2 = h.clone();
            let _ = crate::app::mainwatch::on_main(&h, "opening Lens Apps", move || {
                let st = h2.state::<crate::app::AppState>();
                crate::commands::surfaces::open_surface(h2.clone(), st, "apps".into());
            });
        });
    }
    #[cfg(feature = "admin")]
    crate::mission::setup(&handle);
    let _ = running_as_shell;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// "Start Lens?" holds everything back (clean-startup.md): before the ask is checked, setup only
    /// guards and places the hidden pages. Nothing that hooks, registers keys, adds the tray icon,
    /// starts a service or changes the desktop.
    #[test]
    fn nothing_hooks_or_shows_before_start_lens_is_answered() {
        let me = include_str!("setup.rs");
        // The main tests module (first_use_tests sits higher up and must not cut the source short).
        let me = &me[..me.find("mod tests {").unwrap()];
        let run = &me[me.find("pub(crate) fn run_setup(").unwrap()..me.find("pub(crate) fn start_live(").unwrap()];
        let before_ask = &run[..run.find("start_ask::asked()").unwrap()];
        for held in [
            "global_shortcut", "build_tray", "start_window_event_tracker", "sync_wallpaper", "build_lazy_windows",
            "desktop_widgets::start", "integration::setup", "voice::init", "bridge::autostart", "icon_room::start",
            "start_file_index", "sync_mcp_server", "start_clipboard", "start_tray_host", "pets::start", "desk::start", "start_if_enabled",
            "apply_hot_corners_config", "apply_alt_drag_config", "spawn_watcher",
        ] {
            assert!(!before_ask.contains(held), "{held} must wait for Start on the \"Start Lens?\" card");
        }
        // Nor is the start called good, or the version before it let go, on the card's hidden pages alone.
        assert!(!run.contains("mark_started_when_up"));
        // The window styling is still kept for the reveal, never applied before it.
        assert!(before_ask.contains("loadguard::on_reveal"));
        // The wallpaper and the desktop row change the desktop in the same moment as the Dock.
        let live = &me[me.find("pub(crate) fn start_live(").unwrap()..];
        assert!(live.contains("mark_started_when_up()"));
        assert!(live.contains("on_reveal(&handle, sync_wallpaper)"));
        assert!(live.contains("on_reveal(&handle, |h| crate::commands::desktop_widgets::start(h.clone()))"));
        let lib = include_str!("../lib.rs");
        let setup_closure = &lib[lib.find(".setup(move |app| {").unwrap()..lib.find(".invoke_handler(").unwrap()];
        for held in ["voice::init", "bridge::autostart", "init_timers", "prewarm_installed_apps", "mission::setup"] {
            assert!(!setup_closure.contains(&format!("{held}(")), "{held} moved to start_live");
        }
    }

    #[test]
    fn hidden_windows_are_closed_on_their_own_clock() {
        assert_eq!(reap_wait("cleaner", false), Some(REAP_AFTER));
        assert_eq!(reap_wait("approval", false), Some(REAP_AFTER));
        assert_eq!(reap_wait("buddy", false), Some(REAP_AFTER));
        // The Edge Shelf and the voice panel only while their feature is off.
        for label in ["edgeshelf", "voicehud"] {
            assert_eq!(reap_wait(label, false), Some(REAP_AFTER));
            assert_eq!(reap_wait(label, true), None);
        }
        // Kept: always-on pages, the suspended ones, and windows whose state or loop needs them.
        for label in [
            "dock", "topbar", "notifications", "desktopfolder", "wallpaper", "cursorfx", "settings", "palette",
            "widgets", "quicksettings", "launcher", "overview", "command", "lensmagic", "conversation",
            "deskwidgets", "gestures", "lyricsline", "snip-pin-1", "playground-idle",
            // Their open has to be instant: never rebuilt.
            "lensmenu", "magicstart", "magic", "magicsearch", "sizeflyout", "bubble", "dashboard", "snip",
        ] {
            assert_eq!(reap_wait(label, false), None, "{label} must not be closed by the reaper");
        }
    }
    #[test]
    fn a_studio_closed_by_its_page_is_rebuilt_like_a_reaped_one() {
        surface_ready_set().lock().unwrap().insert("studio".into());
        page_closed("studio");
        assert!(!surface_ready_set().lock().unwrap().contains("studio"));
        assert!(reaped().lock().unwrap().remove("studio"));
        // Any other window: nothing changes.
        surface_ready_set().lock().unwrap().insert("page-closed-test".into());
        page_closed("page-closed-test");
        assert!(surface_ready_set().lock().unwrap().remove("page-closed-test"));
        assert!(!reaped().lock().unwrap().contains("page-closed-test"));
    }
    #[test]
    fn light_also_closes_the_kept_pages_and_nothing_else() {
        let ten = Some(Duration::from_secs(600));
        for label in ["settings", "palette", "widgets", "quicksettings", "launcher", "overview"] {
            assert_eq!(kept_page_wait(label, ten), ten, "{label} closes on Light");
            assert_eq!(kept_page_wait(label, None), None, "{label} stays on Balanced and Full");
        }
        for label in ["dock", "topbar", "notifications", "desktopfolder", "wallpaper", "lensmenu", "magicstart", "snip"] {
            assert_eq!(kept_page_wait(label, ten), None, "{label} is never closed for the tier");
        }
    }
}

