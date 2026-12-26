//! Live wallpaper commands.

use crate::app::fastwin::FastWin as _;
use crate::*;

// ===== Wallpaper engine =====

/// Other screens' wallpaper windows: "wallpaper-1920_0" for the screen at (1920, 0).
pub(crate) const EXTRA_PREFIX: &str = "wallpaper-";

/// What keeps a web page used as the wallpaper to the frame rate and to Calm (see the script).
const FRAME_RULES: &str = include_str!("../app/wallpaper_frame.js");

/// Gives a wallpaper window the script its frames run first. Any other window is left as it is.
pub(crate) fn frame_rules<'a>(
    b: tauri::WebviewWindowBuilder<'a, tauri::Wry, AppHandle>,
    label: &str,
) -> tauri::WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    if label == "wallpaper" || is_extra_wallpaper(label) {
        b.initialization_script_for_all_frames(FRAME_RULES)
    } else {
        b
    }
}

pub(crate) fn is_extra_wallpaper(label: &str) -> bool {
    label
        .strip_prefix(EXTRA_PREFIX)
        .map(win_wallpaper::is_screen_key)
        .unwrap_or(false)
}

fn rect_of(m: &tauri::window::Monitor) -> win_wallpaper::Rect {
    let (p, s) = (m.position(), m.size());
    win_wallpaper::Rect { left: p.x, top: p.y, right: p.x + s.width as i32, bottom: p.y + s.height as i32 }
}

/// Every screen: (key, rect, is the main wallpaper's screen, the monitor). The main screen is the
/// one Lens's bars live on (`lens_monitor`), as before there was a window per screen.
fn screens(app: &AppHandle) -> Vec<(String, win_wallpaper::Rect, bool, tauri::window::Monitor)> {
    let pref = crate::app::watcher::lens_monitor_pref(app);
    let main = lens_monitor(app, &pref).ok().flatten().map(|m| (m.position().x, m.position().y));
    let all = app.available_monitors().unwrap_or_default();
    let mut out: Vec<_> = all
        .into_iter()
        .map(|m| {
            let r = rect_of(&m);
            let key = win_wallpaper::screen_key(r.left, r.top);
            (key, r, main == Some((r.left, r.top)), m)
        })
        .collect();
    // No match (Windows rearranging): the first screen carries the main wallpaper.
    if !out.iter().any(|s| s.2) {
        if let Some(first) = out.first_mut() {
            first.2 = true;
        }
    }
    out
}

/// Pure: which other screens get a wallpaper window, given each screen's own state.
pub(crate) fn plan_extras(base: &win_wallpaper::WallpaperState, screens: &[(String, win_wallpaper::Rect, bool)]) -> Vec<String> {
    if !win_wallpaper::should_attach(base) {
        return Vec::new();
    }
    let rects: Vec<_> = screens.iter().map(|s| s.1).collect();
    screens
        .iter()
        .filter(|(_, _, main)| !main)
        .filter(|(key, rect, _)| {
            // A missing file never blocks a screen: it falls back to the main wallpaper.
            let st = win_wallpaper::screen_state(base, key, false, *rect, &rects, |_| Some(String::new()));
            win_wallpaper::should_attach(&st)
        })
        .map(|(key, _, _)| format!("{EXTRA_PREFIX}{key}"))
        .collect()
}

/// The screens whose wallpaper reacts to the pointer right now: it shows a scene that does, its
/// window is there and it isn't paused.
pub(crate) fn screens_that_react(app: &AppHandle, state: &win_wallpaper::WallpaperState) -> Vec<win_desktop_input::Screen> {
    if !win_wallpaper::wants_desktop_input(state) {
        return Vec::new();
    }
    let all = screens(app);
    let rects: Vec<_> = all.iter().map(|s| s.1).collect();
    all.iter()
        .filter_map(|(key, rect, main, _)| {
            let label = if *main { "wallpaper".to_string() } else { format!("{EXTRA_PREFIX}{key}") };
            let shown = win_wallpaper::screen_state(state, key, *main, *rect, &rects, win_wallpaper::resolve_wallpaper);
            let reacts = win_wallpaper::wants_desktop_input(&shown)
                && win_wallpaper::pause_now(&label).is_none()
                && app.get_webview_window(&label).is_some();
            reacts.then(|| win_desktop_input::Screen {
                label,
                left: rect.left,
                top: rect.top,
                width: rect.right - rect.left,
                height: rect.bottom - rect.top,
            })
        })
        .collect()
}

/// Labels being built right now (a build runs on its own thread, and waits for the page to draw).
static BUILDING: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

/// Wallpaper windows (by label) whose page has drawn its first frame (`wallpaper_ready_cmd`).
/// Kept apart from the surface-ready set: each page reports its own window label there now, but
/// this set means "drew a frame", which the ready set never promised.
static DRAWN: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());

fn drawn(label: &str) -> bool {
    DRAWN.lock().unwrap_or_else(|e| e.into_inner()).iter().any(|l| l == label)
}

fn forget_drawn(label: &str) {
    DRAWN.lock().unwrap_or_else(|e| e.into_inner()).retain(|l| l != label);
}

/// Waits (on a build thread) until `label`'s page has drawn, at most [`MAIN_READY_LIMIT`]: a
/// window put behind the icons before its page drew shows WebView2's blank white page there.
fn wait_drawn(label: &str) {
    let started = std::time::Instant::now();
    while started.elapsed() < MAIN_READY_LIMIT && !drawn(label) {
        std::thread::sleep(Duration::from_millis(25));
    }
}

/// A wallpaper page has drawn its first frame. `label` is its own window label.
#[tauri::command]
pub(crate) fn wallpaper_ready_cmd(label: String) {
    if label == "wallpaper" || is_extra_wallpaper(&label) {
        let mut list = DRAWN.lock().unwrap_or_else(|e| e.into_inner());
        if !list.contains(&label) {
            list.push(label);
        }
    }
}

/// Why the wallpaper window `label` should be paused right now (None: play). A window asks once
/// when its page starts, since the pause monitor only sends changes.
#[tauri::command]
pub(crate) fn wallpaper_pause_now_cmd(label: String) -> Option<String> {
    win_wallpaper::pause_now(&label).map(str::to_string)
}

/// Builds, attaches and closes the other screens' wallpaper windows so each screen that should
/// show a Lens wallpaper has exactly one. Safe to call often.
pub(crate) fn sync_extra_wallpapers(app: &AppHandle) {
    let base = win_wallpaper::current_state();
    let all = screens(app);
    let plain: Vec<_> = all.iter().map(|(k, r, m, _)| (k.clone(), *r, *m)).collect();
    // Held off (backdrop_guard.rs): no other screen gets one either.
    let wanted = if crate::backdrop_guard::held() { Vec::new() } else { plan_extras(&base, &plain) };
    for (label, win) in app.webview_windows() {
        if is_extra_wallpaper(&label) && !wanted.contains(&label) {
            #[cfg(windows)]
            if let Ok(raw) = win.fast_hwnd() {
                win_wallpaper::detach_extra_window(raw.0 as isize);
            }
            forget_drawn(&label);
            let _ = win.destroy();
        }
    }
    for label in wanted {
        let Some((_, rect, _, _)) = all.iter().find(|(k, ..)| format!("{EXTRA_PREFIX}{k}") == label) else { continue };
        let rect = *rect;
        {
            let mut b = BUILDING.lock().unwrap_or_else(|e| e.into_inner());
            if b.contains(&label) {
                continue; // its build thread attaches it once its page has drawn
            }
            if let Some(win) = app.get_webview_window(&label) {
                drop(b);
                attach_extra(&win, rect);
                continue;
            }
            b.push(label.clone());
        }
        forget_drawn(&label);
        let app = app.clone();
        let building = label.clone();
        let started = crate::failsafe::thread::spawn(move || {
            let built = (|| {
                let mut wc = app.config().app.windows.iter().find(|w| w.label == "wallpaper").cloned()?;
                wc.label = label.clone();
                wc.x = Some(rect.left as f64);
                wc.y = Some(rect.top as f64);
                tauri::WebviewWindowBuilder::from_config(&app, &wc).and_then(|b| frame_rules(b, &label).build()).ok()
            })();
            if built.is_some() {
                wait_drawn(&label);
            }
            BUILDING.lock().unwrap_or_else(|e| e.into_inner()).retain(|l| *l != label);
            match built {
                // Attach (or close) by what is wanted now: the settings may have changed meanwhile.
                // On the wallpaper thread, in turn with every other sync.
                Some(_) => sync_wallpaper_soon(&app),
                None => eprintln!("[Lens Wallpaper] could not build {label}"),
            }
        });
        if !started {
            BUILDING.lock().unwrap_or_else(|e| e.into_inner()).retain(|l| *l != building);
        }
    }
}

fn attach_extra(win: &tauri::WebviewWindow, rect: win_wallpaper::Rect) {
    #[cfg(windows)]
    if let Ok(raw) = win.fast_hwnd() {
        let r = win_wallpaper::attach_extra_window(raw.0 as isize, rect);
        eprintln!("[Lens Wallpaper] attach {}: {:?}", win.label(), r);
        if !r.attached {
            crate::tester::log("warn", "wallpaper", &format!("attach {} failed: {}", win.label(), r.detail));
        }
    }
    #[cfg(not(windows))]
    let _ = (win, rect);
}

/// The main wallpaper window is being built (it is built only while a Lens wallpaper is on).
static MAIN_BUILDING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// How long a new wallpaper window may take to draw before it is attached anyway.
const MAIN_READY_LIMIT: Duration = Duration::from_secs(3);

/// Builds the main wallpaper window on its own thread, waits for its page to be up (so it is
/// never put behind the icons before it has drawn), then syncs again to attach it.
fn build_main_wallpaper(app: &AppHandle) {
    use std::sync::atomic::Ordering;
    if MAIN_BUILDING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    crate::failsafe::thread::spawn_marked(&MAIN_BUILDING, move || {
        forget_drawn("wallpaper");
        let built = crate::app::setup::build_window_from_config(&app, "wallpaper").is_some();
        if built {
            wait_drawn("wallpaper");
        }
        MAIN_BUILDING.store(false, Ordering::SeqCst);
        if built {
            // On the wallpaper thread, in turn with every other sync (two syncs never race).
            sync_wallpaper_soon(&app);
        } else {
            eprintln!("[Lens Wallpaper] could not build the wallpaper window");
        }
    });
}

/// [`sync_wallpaper`] on Lens's wallpaper thread, never the caller's. Attaching asks Explorer
/// (two messages with a second's timeout each, then re-parenting into Explorer's desktop layer)
/// and letting go repaints the Windows wallpaper (SPI_SETDESKWALLPAPER, which waits for Explorer
/// to decode the picture). Run from a sync command or `run_on_main_thread`, that held the main
/// thread, and every Lens window froze with it. Requests that arrive while one runs fold into one
/// more run, so the last settings always win.
pub(crate) fn sync_wallpaper_soon(app: &AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{mpsc, Mutex, OnceLock};
    static TX: OnceLock<Mutex<mpsc::Sender<AppHandle>>> = OnceLock::new();
    static QUEUED: AtomicBool = AtomicBool::new(false);
    if QUEUED.swap(true, Ordering::SeqCst) {
        return; // a run is already queued and will read the newest settings
    }
    let tx = TX.get_or_init(|| {
        let (tx, rx) = mpsc::channel::<AppHandle>();
        let _ = std::thread::Builder::new().name("lens-wallpaper-sync".into()).spawn(move || {
            while let Ok(app) = rx.recv() {
                QUEUED.store(false, Ordering::SeqCst);
                crate::failsafe::guard::ffi_guard("wallpaper.sync", (), || sync_wallpaper(&app));
            }
        });
        Mutex::new(tx)
    });
    let sent = tx.lock().map(|t| t.send(app.clone()).is_ok()).unwrap_or(false);
    if !sent {
        QUEUED.store(false, Ordering::SeqCst);
    }
}

/// The bytes of the wallpaper file that are read whole for each screen: a page or a picture. A
/// video is read in parts, and a scene has no file.
fn whole_file_bytes(state: &win_wallpaper::WallpaperState) -> u64 {
    match (&state.path, &state.kind) {
        (Some(_), Some(win_wallpaper::WallpaperKind::Video)) | (None, _) => 0,
        (Some(path), _) => std::fs::metadata(path).map(|m| m.len()).unwrap_or(0),
    }
}

/// True when a Lens wallpaper is wanted and the PC has the memory for it now. Asked before its
/// window is built and before it shows another file: that is when the file is read. Without room
/// Backdrop is held, and comes back by itself (backdrop_guard.rs).
pub(crate) fn has_room(app: &AppHandle, state: &win_wallpaper::WallpaperState) -> bool {
    static SHOWN: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
    if !win_wallpaper::should_attach(state) {
        return false;
    }
    let mut shown = SHOWN.lock().unwrap_or_else(|e| e.into_inner());
    if app.get_webview_window("wallpaper").is_none() || *shown != state.path {
        crate::backdrop_guard::check_room(whole_file_bytes(state), screens(app).len());
        *shown = state.path.clone();
    }
    !crate::backdrop_guard::held()
}

pub(crate) fn sync_wallpaper(app: &AppHandle) {
    let state = win_wallpaper::current_state();
    let wanted = has_room(app, &state);
    // Held off (its page failed, or the PC is short of memory: backdrop_guard.rs) or turned off:
    // the Windows wallpaper shows, and the window is closed rather than hidden so its memory goes
    // back. It is built again when it is wanted.
    let Some(win) = app.get_webview_window("wallpaper") else {
        // Not built while the Lens wallpaper is off: build it now that it is wanted.
        if wanted {
            build_main_wallpaper(app);
        }
        sync_extra_wallpapers(app);
        let _ = app.emit("lens://wallpaper-changed", ());
        crate::app::integration::sync_desktop_input(app, &state);
        return;
    };
    if wanted && MAIN_BUILDING.load(std::sync::atomic::Ordering::SeqCst) {
        // Its build thread attaches it once its page has drawn.
    } else if wanted {
        let cfg = crate::config::snapshot();
        if let Ok(Some(mon)) = lens_monitor(app, &cfg.func.target_monitor) {
            let rect = rect_of(&mon);
            #[cfg(windows)]
            if let Ok(raw) = win.fast_hwnd() {
                let r = win_wallpaper::attach_wallpaper_window(raw.0 as isize, rect);
                eprintln!("[Lens Wallpaper] attach: {:?}", r);
                if !r.attached {
                    crate::tester::log("warn", "wallpaper", &format!("attach failed: {}", r.detail));
                }
            }
            #[cfg(not(windows))]
            let _ = rect;
        }
    } else {
        win_wallpaper::detach_wallpaper_window();
        forget_drawn("wallpaper");
        let _ = win.destroy();
    }
    sync_extra_wallpapers(app);
    let _ = app.emit("lens://wallpaper-changed", ());
    crate::app::integration::sync_desktop_input(app, &state);
}

/// The state a wallpaper window shows. `label` is the asking window's own label: "wallpaper"
/// (the main screen) or "wallpaper-<key>" (another screen); none = the settings as saved (cards).
#[tauri::command]
pub(crate) fn get_wallpaper_state_cmd(app: AppHandle, label: Option<String>) -> win_wallpaper::WallpaperState {
    let mut base = win_wallpaper::current_state();
    let Some(label) = label else { return base };
    // A wallpaper window draws at most the tier's frame rate (app/perf_tier.rs); the cards (no
    // label) see the setting as saved.
    base.settings.fps = win_wallpaper::capped_fps(base.settings.fps, crate::app::perf_tier::current().backdrop_fps_cap());
    let all = screens(&app);
    let rects: Vec<_> = all.iter().map(|s| s.1).collect();
    let me = if label == "wallpaper" {
        all.iter().find(|s| s.2)
    } else {
        label.strip_prefix(EXTRA_PREFIX).and_then(|k| all.iter().find(|s| s.0 == k))
    };
    match me {
        Some((key, rect, main, _)) => win_wallpaper::screen_state(&base, key, *main, *rect, &rects, win_wallpaper::resolve_wallpaper),
        None => base,
    }
}

/// One screen, for the Screens picker in Settings.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WallpaperScreen {
    /// `per_screen` key (the screen's corner).
    pub key: String,
    /// The number Windows gives it (\\.\DISPLAY2 is 2), or its place left to right.
    pub number: u32,
    pub x: i32,
    pub y: i32,
    /// Physical pixels.
    pub width: u32,
    pub height: u32,
    /// 1.75 at 175 %.
    pub scale: f64,
    /// Shows the main wallpaper (the screen Lens's bars live on).
    pub main: bool,
}

#[tauri::command]
pub(crate) fn wallpaper_screens_cmd(app: AppHandle) -> Vec<WallpaperScreen> {
    let mut list: Vec<WallpaperScreen> = screens(&app)
        .into_iter()
        .map(|(key, r, main, m)| {
            let number = m
                .name()
                .map(|n| n.chars().filter(|c| c.is_ascii_digit()).collect::<String>())
                .and_then(|d| d.parse::<u32>().ok())
                .unwrap_or(0);
            WallpaperScreen {
                key,
                number,
                x: r.left,
                y: r.top,
                width: (r.right - r.left) as u32,
                height: (r.bottom - r.top) as u32,
                scale: m.scale_factor(),
                main,
            }
        })
        .collect();
    list.sort_by_key(|s| (s.x, s.y));
    // Numbers Windows didn't give (or gave twice): their place left to right.
    let mut seen = std::collections::BTreeSet::new();
    let dup = list.iter().any(|s| s.number == 0 || !seen.insert(s.number));
    if dup {
        for (i, s) in list.iter_mut().enumerate() {
            s.number = i as u32 + 1;
        }
    }
    list
}

#[tauri::command]
pub(crate) fn set_wallpaper_settings_cmd(
    app: AppHandle,
    settings: win_wallpaper::WallpaperSettings,
) -> Result<win_wallpaper::WallpaperState, String> {
    win_wallpaper::save_settings(settings)?;
    sync_wallpaper_soon(&app);
    Ok(win_wallpaper::current_state())
}

/// The 0.6 Backdrop Lab notice, once (docs/plans/backdrops-0.6.md).
#[tauri::command]
pub(crate) fn backdrop_migration_notice() -> Option<crate::backdrop_migration::BackdropNotice> {
    crate::backdrop_migration::take_notice()
}

#[tauri::command]
pub(crate) fn backdrop_migration_can_undo() -> bool {
    crate::backdrop_migration::can_undo()
}

/// Undo for now: puts the old wallpaper back. Returns the living pack to restore ("" for none).
#[tauri::command]
pub(crate) fn backdrop_migration_undo(app: AppHandle) -> Result<String, String> {
    let pack = crate::backdrop_migration::undo()?;
    sync_wallpaper_soon(&app);
    Ok(pack)
}

#[tauri::command(async)]
pub(crate) fn list_wallpapers_cmd() -> Vec<win_wallpaper::WallpaperFile> {
    crate::blocking::block_here(|| {
        win_wallpaper::list_wallpapers()
    })
}

#[tauri::command]
pub(crate) fn open_wallpapers_folder_cmd() -> Result<(), String> {
    launch_path(&win_wallpaper::wallpapers_dir().to_string_lossy())
}

#[tauri::command]
pub(crate) fn set_wallpaper_accent_cmd(app: AppHandle, hex: String) -> Result<(), String> {
    win_wallpaper::set_measured_accent(&hex)?;
    let _ = app.emit("lens://wallpaper-changed", ());
    Ok(())
}

#[tauri::command]
pub(crate) async fn snapshot_windows_wallpaper_cmd() -> Option<String> {
    tauri::async_runtime::spawn_blocking(win_wallpaper::snapshot_windows_wallpaper)
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::win_wallpaper::{Rect, ScreenChoice, WallpaperSettings, WallpaperState};

    fn r(l: i32, t: i32, w: i32, h: i32) -> Rect {
        Rect { left: l, top: t, right: l + w, bottom: t + h }
    }

    fn desk() -> Vec<(String, Rect, bool)> {
        vec![
            ("m2560_m517".into(), r(-2560, -517, 2560, 1440), false),
            ("0_0".into(), r(0, 0, 1920, 1080), true),
            ("1920_0".into(), r(1920, 0, 3840, 2160), false),
        ]
    }

    fn state(enabled: bool) -> WallpaperState {
        let settings = WallpaperSettings { enabled, scene: "backdrop".into(), ..Default::default() };
        WallpaperState { settings, path: None, kind: None, attached: false, folder: String::new(), screen: String::new(), span: None }
    }

    #[test]
    fn a_live_wallpaper_gets_a_window_on_every_other_screen() {
        assert_eq!(plan_extras(&state(true), &desk()), vec!["wallpaper-m2560_m517".to_string(), "wallpaper-1920_0".to_string()]);
        assert!(plan_extras(&state(false), &desk()).is_empty(), "off: no windows anywhere");
        assert!(plan_extras(&state(true), &desk()[1..2]).is_empty(), "one screen: only the main window");
    }

    #[test]
    fn a_screen_left_on_the_windows_wallpaper_gets_no_window() {
        let mut st = state(true);
        st.settings.screens = "each".into();
        st.settings.per_screen.insert("m2560_m517".into(), ScreenChoice { show: "windows".into(), ..Default::default() });
        st.settings.per_screen.insert("1920_0".into(), ScreenChoice { show: "file".into(), file: "beach.mp4".into(), fit: "cover".into() });
        assert_eq!(plan_extras(&st, &desk()), vec!["wallpaper-1920_0".to_string()]);
    }

    #[test]
    fn extra_labels_are_window_labels_with_a_capability() {
        assert!(is_extra_wallpaper("wallpaper-1920_0"));
        assert!(is_extra_wallpaper("wallpaper-m2560_m517"));
        assert!(!is_extra_wallpaper("wallpaper"));
        assert!(!is_extra_wallpaper("wallpaper-switcher"));
        let caps = include_str!("../../capabilities/default.json");
        assert!(caps.contains("\"wallpaper-*\""), "other screens' wallpaper windows need their capability (PR 201)");
        assert!(crate::app::invoker::stays_put("wallpaper-1920_0"), "a screen's wallpaper never moves to another screen");
    }
}
