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

use super::{env, PetEnv, PetWorldFacts};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewWindowBuilder};

static RUNNING: AtomicBool = AtomicBool::new(false);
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
    if super::wanted(&super::current(app)) {
        ensure_running(app.clone());
    }
    // Put away: the loop sees it within one pass and closes the windows.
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
        if super::wanted(&super::current(&app)) {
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

/// Displays in physical px, and the index of Lens's own.
fn displays(app: &AppHandle) -> (Vec<super::Display>, usize) {
    let list: Vec<tauri::window::Monitor> = app.available_monitors().unwrap_or_default();
    let pref = crate::app::watcher::lens_monitor_pref(app);
    let home = crate::app::watcher::lens_monitor(app, &pref).ok().flatten().or_else(|| app.primary_monitor().ok().flatten());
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

/// The Dock pill and the Top Bar on screen, when they are showing.
fn bars(app: &AppHandle) -> (Option<super::ScreenRect>, Option<super::ScreenRect>) {
    let dock = app.get_webview_window("dock").filter(|w| w.is_visible().unwrap_or(false)).and_then(|w| {
        let p = w.outer_position().ok()?;
        super::pill_on_screen((p.x, p.y), crate::win_previews::pill_rect_css(), w.scale_factor().unwrap_or(1.0))
    });
    let top = app.get_webview_window("topbar").filter(|w| w.is_visible().unwrap_or(false)).and_then(|w| {
        let p = w.outer_position().ok()?;
        let s = w.outer_size().ok()?;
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

    loop {
        let cfg = super::current(app);
        if !super::wanted(&cfg) {
            break;
        }

        // Placement: one window per planned display (also after a display or scale change).
        if due(&last_place, Duration::from_secs(2)) {
            last_place = Some(Instant::now());
            let (list, main) = displays(app);
            let plan = super::planned_windows(&cfg, list.len(), main);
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
            let rects = if cfg.walk_on.windows { env::app_windows() } else { Vec::new() };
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
        std::thread::sleep(Duration::from_millis(if shown && any_pet { 33 } else { 250 }));
    }
}

#[cfg(windows)]
mod platform {
    use std::ffi::c_void;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowDisplayAffinity, SetWindowLongPtrW, ShowWindow, GWL_EXSTYLE, SW_SHOWNOACTIVATE, WINDOW_DISPLAY_AFFINITY, WS_EX_APPWINDOW,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    fn hwnd(w: &tauri::WebviewWindow) -> Option<HWND> {
        w.hwnd().ok().map(|h| HWND(h.0 as *mut c_void))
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
mod platform {
    pub fn harden(_w: &tauri::WebviewWindow) {}
    pub fn show_noactivate(w: &tauri::WebviewWindow) {
        crate::app::place::show_window(w);
    }
}
