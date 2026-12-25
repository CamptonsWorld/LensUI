//! The pet windows and their host loop. One thread runs while a pet is wanted:
//! - placement (every 2 s): one full-display window per planned display, closed when no longer
//!   planned (put away, level Off, back to the home display);
//! - environment (every 1 s): `pet://env` on change and at least every 2 s; hidden over full
//!   screen apps, games, presentations and the locked screen;
//! - world (every 500 ms at Lively and up, else 5 s): `pet://world` to each window, when it changed;
//! - hit test (about 30 times a second while a pet is reported): each window takes the pointer
//!   only over the pet, through `app::place::set_click_through` (which never activates a window).
//!
//! The loop waits for the Dock and Top Bar before it builds anything (DESIGN.md §9.1) and never
//! runs on the main thread; no command waits on it.

use crate::app::fastwin::FastWin as _;
use super::{env, PetEnv, PetWorldFacts};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

static RUNNING: AtomicBool = AtomicBool::new(false);
/// Wakes the loop while the pets are hidden (it otherwise sleeps until its next 1 s / 2 s check).
static PETS_WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static LAST_ENV: Mutex<Option<PetEnv>> = Mutex::new(None);
static LAST_WORLD: Mutex<Option<HashMap<String, PetWorldFacts>>> = Mutex::new(None);
/// One build at a time.
static BUILD: Mutex<()> = Mutex::new(());

/// Longest wait for the Dock and Top Bar before the pet is built anyway.
const READY_LIMIT: Duration = Duration::from_secs(90);
/// And a moment more after they are up, so the reveal has the main thread to itself.
const READY_SETTLE: Duration = Duration::from_secs(3);

pub fn last_env() -> PetEnv {
    LAST_ENV.lock().ok().and_then(|g| g.clone()).unwrap_or_else(env::sample)
}

pub fn last_world(label: &str) -> Option<PetWorldFacts> {
    LAST_WORLD.lock().ok().and_then(|g| g.as_ref().and_then(|m| m.get(label).cloned()))
}

/// Brings the pet windows in line with the settings. Safe from any thread, any number of times.
pub fn sync(app: &AppHandle) {
    if super::available() && super::wanted(&super::current(app)) {
        ensure_running(app.clone());
    }
    // Put away: the loop sees it within one pass and closes the windows.
    PETS_WAKE.wake();
}

fn ensure_running(app: AppHandle) {
    if RUNNING.swap(true, Ordering::SeqCst) {
        return;
    }
    let spawned = std::thread::Builder::new().name("lens-pets".into()).spawn(move || {
        // After the Dock and Top Bar (a pet left on must never slow Lens's start).
        let waited = Instant::now();
        while !crate::app::loadguard::revealed() && waited.elapsed() < READY_LIMIT {
            std::thread::sleep(Duration::from_millis(200));
        }
        std::thread::sleep(READY_SETTLE);
        if super::available() && super::wanted(&super::current(&app)) {
            eprintln!("[Lens UI] pets: starting");
            run(&app);
        }
        close_all(&app, &[]);
        super::clear_hits();
        if let Ok(mut w) = LAST_WORLD.lock() {
            *w = None;
        }
        RUNNING.store(false, Ordering::SeqCst);
        eprintln!("[Lens UI] pets: stopped");
        // Turned back on while this was winding down.
        if super::wanted(&super::current(&app)) {
            ensure_running(app);
        }
    });
    if spawned.is_err() {
        RUNNING.store(false, Ordering::SeqCst);
    }
}

/// Closes every pet window whose label is not in `keep`.
fn close_all(app: &AppHandle, keep: &[String]) {
    for (label, w) in app.webview_windows() {
        if super::is_pet_label(&label) && !keep.contains(&label) {
            super::lab::forget(&label);
            let _ = w.close();
        }
    }
}

fn build(app: &AppHandle, label: &str) -> Option<tauri::WebviewWindow> {
    if let Some(w) = app.get_webview_window(label) {
        return Some(w);
    }
    let _one = BUILD.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window(label) {
        return Some(w);
    }
    eprintln!("[Lens UI] pets: building the {label} window");
    // Declared once in tauri.conf.json (`pet-main`, create: false) so every pet window shares the
    // one WebView2 environment (a window built in code can get other browser arguments and be
    // refused, 0x8007139F). Other displays reuse that entry under their own label.
    let w = if label == super::MAIN_LABEL {
        crate::app::setup::build_window_from_config(app, label)?
    } else {
        let mut entry = app.config().app.windows.iter().find(|w| w.label == super::MAIN_LABEL)?.clone();
        entry.label = label.to_string();
        WebviewWindowBuilder::from_config(app, &entry)
            .and_then(|b| b.build())
            .map_err(|e| eprintln!("[Lens UI] pets: could not build {label}: {e}"))
            .ok()?
    };
    let _ = crate::app::place::set_click_through(&w, true);
    platform::harden(&w);
    Some(w)
}

/// Displays in physical px, and the index of Lens's own (also for the Pet lab).
pub fn display_list(app: &AppHandle) -> (Vec<super::Display>, usize) {
    displays(app)
}

/// Displays in physical px, and the index of Lens's own.
fn displays(app: &AppHandle) -> (Vec<super::Display>, usize) {
    let list: Vec<tauri::window::Monitor> = crate::app::fastwin::monitors(app).unwrap_or_default();
    let pref = crate::app::watcher::lens_monitor_pref(app);
    let home = crate::app::watcher::lens_monitor(app, &pref).ok().flatten().or_else(|| crate::app::fastwin::primary_monitor(app).ok().flatten());
    let main = home
        .and_then(|h| list.iter().position(|m| m.position().x == h.position().x && m.position().y == h.position().y))
        .unwrap_or(0);
    let out = list
        .iter()
        .map(|m| {
            let wa = m.work_area();
            super::Display {
                x: m.position().x,
                y: m.position().y,
                w: m.size().width,
                h: m.size().height,
                work: (wa.position.x, wa.position.y, wa.size.width, wa.size.height),
                scale: m.scale_factor(),
            }
        })
        .collect();
    (out, main)
}

/// The Dock pill on screen, when the Dock is showing.
pub fn dock_pill(app: &AppHandle) -> Option<super::ScreenRect> {
    bars(app).0
}

/// The Dock pill and the Top Bar on screen, when they are showing.
fn bars(app: &AppHandle) -> (Option<super::ScreenRect>, Option<super::ScreenRect>) {
    let dock = app.get_webview_window("dock").filter(|w| w.fast_is_visible().unwrap_or(false)).and_then(|w| {
        let p = w.fast_outer_position().ok()?;
        super::pill_on_screen((p.x, p.y), crate::win_previews::plain_pill_css(), w.fast_scale_factor().unwrap_or(1.0))
    });
    let top = app.get_webview_window("topbar").filter(|w| w.fast_is_visible().unwrap_or(false)).and_then(|w| {
        let p = w.fast_outer_position().ok()?;
        let s = w.fast_outer_size().ok()?;
        Some((p.x, p.y, p.x + s.width as i32, p.y + s.height as i32))
    });
    (dock, top)
}

struct Placed {
    win: tauri::WebviewWindow,
    display: super::Display,
    click_through: bool,
    /// Last pointer sent to the page (None = it was away), so moves are only sent while near.
    near: Option<(i32, i32)>,
}

fn run(app: &AppHandle) {
    let due = |t: &Option<Instant>, every: Duration| t.map(|t| t.elapsed() >= every).unwrap_or(true);
    let mut placed: HashMap<String, Placed> = HashMap::new();
    let mut shown = false;
    let mut env_now = PetEnv::default();
    let mut last_place: Option<Instant> = None;
    let mut last_env: Option<Instant> = None;
    let mut last_env_emit: Option<Instant> = None;
    let mut last_world: Option<Instant> = None;
    let mut last_down = false;
    PETS_WAKE.register();

    loop {
        let cfg = super::current(app);
        if !super::wanted(&cfg) {
            break;
        }

        // Placement: one window per planned display (also after a display or scale change).
        if due(&last_place, Duration::from_secs(2)) {
            last_place = Some(Instant::now());
            let (list, main) = displays(app);
            // The Pet lab closed some other way (its window is gone or hidden): leave lab mode.
            if super::lab::lab().is_some() && !app.get_webview_window(super::lab::LAB_LABEL).map(|w| w.fast_is_visible().unwrap_or(false)).unwrap_or(false) {
                super::lab::pet_lab_close(app.clone());
            }
            let lab = super::lab::lab();
            let plan = super::lab::lab_plan(lab, list.len()).unwrap_or_else(|| super::planned_windows(&cfg, list.len(), main));
            let keep: Vec<String> = plan.iter().map(|(l, _)| l.clone()).collect();
            placed.retain(|l, _| keep.contains(l));
            close_all(app, &keep);
            for (label, i) in plan {
                let d = list[i];
                let Some(win) = build(app, &label) else { continue };
                crate::app::place::place_window(&win, d.x, d.y, d.w.max(1), d.h.max(1));
                let fresh = !placed.contains_key(&label);
                let entry = placed.entry(label.clone()).or_insert(Placed { win: win.clone(), display: d, click_through: true, near: None });
                entry.display = d;
                entry.win = win;
                if fresh && shown {
                    platform::show_noactivate(&entry.win);
                }
                // In screenshots only while the lab is open; the layer is put back every pass (the Dock and
                // pop-outs re-raise themselves).
                platform::capture(&entry.win, lab.is_some());
                apply_layer(app, &entry.win, cfg.layer, super::lab::behind(&label));
            }
        }

        // Environment: hide over full screen apps, games, presentations, the lock screen.
        if due(&last_env, Duration::from_secs(1)) {
            last_env = Some(Instant::now());
            let next = env::sample();
            let changed = !next.same_facts(&env_now);
            env_now = next;
            if let Ok(mut g) = LAST_ENV.lock() {
                *g = Some(env_now.clone());
            }
            if changed || due(&last_env_emit, Duration::from_secs(2)) {
                last_env_emit = Some(Instant::now());
                let _ = app.emit(super::EVT_ENV, &env_now);
            }
            let want = super::should_show(&cfg, &env_now);
            if want != shown {
                for p in placed.values_mut() {
                    if want {
                        platform::show_noactivate(&p.win);
                    } else {
                        let _ = crate::app::place::set_click_through(&p.win, true);
                        p.click_through = true;
                        let _ = crate::app::place::hide_window(&p.win);
                    }
                }
                eprintln!("[Lens UI] pets: {}", if want { "shown" } else { "hidden" });
                shown = want;
                if want {
                    last_world = None;
                }
            }
        }

        // World: what the pet can stand on, per window, when it changed.
        if shown && due(&last_world, Duration::from_millis(super::world_every_ms(cfg.level))) {
            last_world = Some(Instant::now());
            let (dock, top) = bars(app);
            let mut rects = if cfg.walk_on.windows { env::app_windows() } else { Vec::new() };
            // The Pet lab's own panel is furniture too (Lens's windows are left out of the list otherwise).
            if super::lab::lab().is_some() {
                if let Some(w) = app.get_webview_window(super::lab::LAB_LABEL).filter(|w| w.fast_is_visible().unwrap_or(false)) {
                    if let (Ok(p), Ok(z)) = (w.fast_outer_position(), w.fast_outer_size()) {
                        rects.push((p.x, p.y, p.x + z.width as i32, p.y + z.height as i32));
                    }
                }
            }
            let mut sent = LAST_WORLD.lock().unwrap_or_else(|e| e.into_inner());
            let map = sent.get_or_insert_with(HashMap::new);
            for (label, p) in &placed {
                let facts = super::world_facts(label, &p.display, dock.filter(|_| cfg.walk_on.dock), top.filter(|_| cfg.walk_on.topbar), &rects);
                if map.get(label) != Some(&facts) {
                    let _ = app.emit_to(label.as_str(), super::EVT_WORLD, &facts);
                    map.insert(label.clone(), facts);
                }
            }
        }

        // Hit test: only the pet's own pixels take the pointer.
        let mut any_pet = false;
        if shown {
            let cursor = env::cursor();
            let down = env::button_down();
            let was_down = std::mem::replace(&mut last_down, down);
            for (label, p) in placed.iter_mut() {
                let hit = super::hit_of(label);
                any_pet |= hit.rect.is_some();
                let over = cursor.map(|c| super::over_pet(hit.rect, (p.display.x, p.display.y), p.display.scale, c)).unwrap_or(false);
                let take = super::takes_pointer(over, hit.held, down);
                // The page only hears the pointer while it is next to the pet, and a press off the pet.
                let near = cursor.and_then(|c| super::near_pointer(hit.rect, (p.display.x, p.display.y), p.display.scale, c));
                let key = near.map(|(x, y)| (x.round() as i32, y.round() as i32));
                if key != p.near {
                    p.near = key;
                    let payload = near.map(|(x, y)| serde_json::json!({ "x": x, "y": y, "down": down }));
                    let _ = app.emit_to(label.as_str(), super::EVT_POINTER, payload);
                }
                if super::press_outside(hit.rect, over, down, was_down) {
                    let _ = app.emit_to(label.as_str(), super::EVT_PRESS_OUTSIDE, ());
                }
                if p.click_through == take && crate::app::place::set_click_through(&p.win, !take) {
                    p.click_through = !take;
                }
            }
        }
        if shown {
            std::thread::sleep(Duration::from_millis(if any_pet { 33 } else { 250 }));
        } else {
            // Hidden: only the environment (1 s) and placement (2 s) checks run, so sleep until
            // the next one is due; a settings change wakes it sooner.
            let left = |t: &Option<Instant>, every: Duration| t.map(|t| every.saturating_sub(t.elapsed())).unwrap_or_default();
            let wait = left(&last_env, Duration::from_secs(1)).min(left(&last_place, Duration::from_secs(2))).max(Duration::from_millis(250));
            std::thread::park_timeout(wait);
            crate::perf_counters::bump(crate::perf_counters::Counter::IdleWorkers);
        }
    }
}

/// Puts a pet window in its place among windows (docs/plans/pets.md §11.2): just under the Dock's window when
/// it is behind it, just above it when in front, and on top of every topmost window for "Over everything".
pub fn apply_layer(app: &AppHandle, pet: &tauri::WebviewWindow, layer: crate::config::PetLayer, behind: bool) {
    use crate::config::PetLayer;
    let dock = dock_on_same_display(app, pet);
    match (layer, behind, dock) {
        (PetLayer::Free, true, Some(d)) => platform::below(pet, &d),
        (PetLayer::Top, _, _) => platform::to_top(pet),
        (_, _, Some(d)) => platform::above(pet, &d),
        _ => platform::to_top(pet),
    }
}

/// The Dock window on the pet window's display (`dock` or a per-display `dock-*`).
fn dock_on_same_display(app: &AppHandle, pet: &tauri::WebviewWindow) -> Option<tauri::WebviewWindow> {
    let p = pet.fast_outer_position().ok()?;
    let s = pet.fast_outer_size().ok()?;
    let inside = |x: i32, y: i32| x >= p.x && y >= p.y && x < p.x + s.width as i32 && y < p.y + s.height as i32;
    app.webview_windows()
        .into_iter()
        .filter(|(l, w)| (l == "dock" || l.starts_with("dock-")) && w.fast_is_visible().unwrap_or(false))
        .map(|(_, w)| w)
        .find(|w| w.fast_outer_position().ok().zip(w.fast_outer_size().ok()).map(|(q, z)| inside(q.x + z.width as i32 / 2, q.y + z.height as i32 / 2)).unwrap_or(false))
}

#[cfg(windows)]
pub(crate) mod platform {
    use std::ffi::c_void;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindow, GetWindowLongPtrW, SetWindowDisplayAffinity, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, GW_HWNDPREV, HWND_TOPMOST,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER, SW_SHOWNOACTIVATE, WINDOW_DISPLAY_AFFINITY, WS_EX_APPWINDOW,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    const FLAGS: windows::Win32::UI::WindowsAndMessaging::SET_WINDOW_POS_FLAGS =
        windows::Win32::UI::WindowsAndMessaging::SET_WINDOW_POS_FLAGS(SWP_NOMOVE.0 | SWP_NOSIZE.0 | SWP_NOACTIVATE.0 | SWP_NOOWNERZORDER.0);

    /// Out of captures (WDA_EXCLUDEFROMCAPTURE) normally; in them while the Pet lab is open.
    pub fn capture(w: &tauri::WebviewWindow, allowed: bool) {
        if let Some(h) = hwnd(w) {
            unsafe {
                let _ = SetWindowDisplayAffinity(h, WINDOW_DISPLAY_AFFINITY(if allowed { 0 } else { 0x11 }));
            }
        }
    }

    /// Directly under the Dock (both stay in the topmost band, so the pet is still above every app).
    pub fn below(pet: &tauri::WebviewWindow, dock: &tauri::WebviewWindow) {
        if let (Some(p), Some(d)) = (hwnd(pet), hwnd(dock)) {
            unsafe {
                let _ = SetWindowPos(p, d, 0, 0, 0, 0, FLAGS);
            }
        }
    }

    /// Directly above the Dock: after whatever is above it (a pop-out stays above the pet).
    pub fn above(pet: &tauri::WebviewWindow, dock: &tauri::WebviewWindow) {
        if let (Some(p), Some(d)) = (hwnd(pet), hwnd(dock)) {
            unsafe {
                match GetWindow(d, GW_HWNDPREV).ok().filter(|h| !h.0.is_null()) {
                    Some(prev) if prev == p => {} // there already
                    Some(prev) => {
                        let _ = SetWindowPos(p, prev, 0, 0, 0, 0, FLAGS);
                    }
                    None => {
                        let _ = SetWindowPos(p, HWND_TOPMOST, 0, 0, 0, 0, FLAGS);
                    }
                }
            }
        }
    }

    /// On top of every topmost window (Over everything).
    pub fn to_top(pet: &tauri::WebviewWindow) {
        if let Some(p) = hwnd(pet) {
            unsafe {
                let _ = SetWindowPos(p, HWND_TOPMOST, 0, 0, 0, 0, FLAGS);
            }
        }
    }

    fn hwnd(w: &tauri::WebviewWindow) -> Option<HWND> {
        crate::app::fastwin::FastWin::fast_hwnd(w).ok().map(|h| HWND(h.0 as *mut c_void))
    }

    /// Never activated, no Alt+Tab or taskbar button, and left out of every screenshot, recording
    /// and screen share (WDA_EXCLUDEFROMCAPTURE, Windows 10 2004+), so an AI looking at the screen
    /// never sees the pet either.
    pub fn harden(w: &tauri::WebviewWindow) {
        if let Some(h) = hwnd(w) {
            unsafe {
                let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
                let next = (ex | (WS_EX_NOACTIVATE.0 | WS_EX_TOOLWINDOW.0) as isize) & !(WS_EX_APPWINDOW.0 as isize);
                SetWindowLongPtrW(h, GWL_EXSTYLE, next);
                let _ = SetWindowDisplayAffinity(h, WINDOW_DISPLAY_AFFINITY(0x11));
            }
        }
    }

    /// Moves the window and nothing else: not its size, its layer or the keyboard.
    pub fn move_to(w: &tauri::WebviewWindow, x: i32, y: i32) {
        if let Some(h) = hwnd(w) {
            unsafe {
                let _ = SetWindowPos(h, HWND_TOPMOST, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
            }
        }
    }

    /// Waits for the screen's next picture, so that a window on its way moves once for each.
    pub fn next_frame() {
        let began = std::time::Instant::now();
        let _ = unsafe { windows::Win32::Graphics::Dwm::DwmFlush() };
        // It comes back at once where nothing is drawn (a screen that is off, a remote session).
        if began.elapsed() < std::time::Duration::from_millis(1) {
            std::thread::sleep(std::time::Duration::from_millis(8));
        }
    }

    /// Whether a click gives the window the keyboard (Desk Buddy's talk box).
    pub fn activates(w: &tauri::WebviewWindow, on: bool) {
        if let Some(h) = hwnd(w) {
            unsafe {
                let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
                let bit = WS_EX_NOACTIVATE.0 as isize;
                SetWindowLongPtrW(h, GWL_EXSTYLE, if on { ex & !bit } else { ex | bit });
            }
        }
    }

    pub fn show_noactivate(w: &tauri::WebviewWindow) {
        match hwnd(w) {
            Some(h) => unsafe {
                let _ = ShowWindow(h, SW_SHOWNOACTIVATE);
            },
            None => {
                crate::app::place::show_window(w);
            }
        }
    }
}

#[cfg(not(windows))]
pub(crate) mod platform {
    pub fn harden(_w: &tauri::WebviewWindow) {}
    pub fn capture(_w: &tauri::WebviewWindow, _allowed: bool) {}
    pub fn activates(_w: &tauri::WebviewWindow, _on: bool) {}
    pub fn move_to(_w: &tauri::WebviewWindow, _x: i32, _y: i32) {}
    pub fn next_frame() {
        std::thread::sleep(std::time::Duration::from_millis(16));
    }
    pub fn below(_p: &tauri::WebviewWindow, _d: &tauri::WebviewWindow) {}
    pub fn above(_p: &tauri::WebviewWindow, _d: &tauri::WebviewWindow) {}
    pub fn to_top(_p: &tauri::WebviewWindow) {}
    pub fn show_noactivate(w: &tauri::WebviewWindow) {
        crate::app::place::show_window(w);
    }
}
