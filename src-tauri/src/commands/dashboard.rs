//! The Dashboard window (docs/DASHBOARD.md, docs/plans/lens-menu.md). Full screen on the monitor
//! under the pointer, in frosted Obsidian glass (Windows acrylic under a dark tint), opened by the
//! Top Bar's Lens orb. Your apps, your widgets and Ask Lens are always there; the Magic lanes (Inbox, Feeds,
//! Today…) join them while `magicWaves.dashboard` is on. The window is built on first open, never
//! at start-up. Nothing here touches the network.
use crate::AppState;
use tauri::{AppHandle, Emitter, Manager, State};

pub(crate) const LABEL: &str = "dashboard";
/// Sent to the Dashboard window each time it opens, so it rebuilds its lanes and context strip.
pub(crate) const EVT_OPEN: &str = "lens://dashboard-open";
/// Tells the page whether Windows applied the frosted glass (true) or it should paint solid.
pub(crate) const EVT_GLASS: &str = "lens://dashboard-glass";
/// Where the Dashboard goes (all physical pixels): the whole monitor, over the Top Bar and the
/// Dock, like Lens Browser in full screen (Campton 2026-12-05: "an entirely full screen" Dashboard).
pub(crate) fn screen_rect(monitor: (i32, i32, u32, u32)) -> (i32, i32, u32, u32) {
    let (x, y, w, h) = monitor;
    (x, y, w.max(1), h.max(1))
}

/// Whether the Magic lanes are on (`magicWaves.dashboard`). The Dashboard itself always opens.
fn lanes_on(state: &AppState) -> bool {
    state.config.lock().map(|c| c.magic_waves.dashboard).unwrap_or(false)
}

/// One build at a time: the ahead-of-time build and a quick first open can otherwise race and
/// try to create the same window twice.
static BUILD: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn ensure_window(app: &AppHandle) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(LABEL) {
        return Ok(w);
    }
    let _one = BUILD.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window(LABEL) {
        return Ok(w);
    }
    // From its tauri.conf.json entry (create: false), like Lens's other on-demand windows, so it
    // gets exactly the same WebView2 settings: a webview built with different browser arguments
    // fails with 0x8007139F because all of Lens's webviews share one WebView2 environment.
    crate::app::setup::build_window_from_config(app, LABEL)
        .ok_or_else(|| "the Dashboard window could not be created".to_string())
}

fn place(app: &AppHandle, win: &tauri::WebviewWindow) {
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(m) = monitor else { return };
    let (x, y, w, h) = screen_rect((m.position().x, m.position().y, m.size().width, m.size().height));
    // place_window re-checks after Windows rescales a window crossing to a screen with other
    // scaling (175 % beside 100 %), so the Dashboard still covers the whole screen there.
    let _ = crate::app::place::place_window(win, x, y, w, h);
}

/// Frosted glass: Windows blurs what's behind the window (acrylic); the page lays a dark Obsidian
/// tint over it, so text stays readable on any wallpaper. If Windows refuses (older builds,
/// transparency effects off), the page's tint is simply more opaque (`data-glass="off"`).
fn frost(app: &AppHandle, win: &tauri::WebviewWindow) {
    use tauri::window::{Color, Effect, EffectsBuilder};
    let ok = win
        .set_effects(EffectsBuilder::new().effect(Effect::Acrylic).color(Color(10, 10, 13, 96)).build())
        .is_ok();
    GLASS.store(ok, std::sync::atomic::Ordering::Relaxed);
    let _ = app.emit_to(LABEL, EVT_GLASS, ok);
    if !ok {
        eprintln!("[Lens UI] dashboard: Windows didn't apply the frosted glass; using the solid tint");
    }
}

/// Whether the last open got the frosted glass (the page asks on load, in case it missed the event).
static GLASS: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[tauri::command]
pub(crate) fn dashboard_glass() -> bool {
    GLASS.load(std::sync::atomic::Ordering::Relaxed)
}

/// Whether the Dashboard can be opened. Always: it holds your apps and widgets now, and the orb
/// opens it. Command still asks, so older builds that gated it keep working.
#[tauri::command]
pub(crate) fn dashboard_available(state: State<AppState>) -> bool {
    let _ = lanes_on(&state);
    true
}

/// Opens the Dashboard (the Top Bar's Lens orb and Command call this).
/// The window is built and shown on a thread of its own: building a webview on the IPC thread
/// that is waiting for it can hang on Windows (the Magic window does the same).
#[tauri::command]
pub(crate) fn open_dashboard(app: AppHandle) -> Result<(), String> {
    std::thread::spawn(move || {
        if let Err(e) = show_dashboard(&app) {
            eprintln!("[Lens UI] dashboard: open failed ({e})");
        }
    });
    Ok(())
}

fn show_dashboard(app: &AppHandle) -> Result<(), String> {
    let fresh = app.get_webview_window(LABEL).is_none();
    if fresh {
        eprintln!("[Lens UI] dashboard: building the window");
    }
    let win = ensure_window(app)?;
    place(app, &win);
    frost(app, &win);
    let _ = app.emit_to(LABEL, EVT_OPEN, ());
    let _ = win.show();
    let _ = win.set_focus();
    eprintln!("[Lens UI] dashboard: shown ({})", if fresh { "first open, window built" } else { "reopened" });
    watch_focus(app.clone(), win);
    Ok(())
}

/// Bumped on every open, so an older focus watch stops when a newer one starts.
static OPEN_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Closes the Dashboard when another window takes the foreground, the way other pop-outs close.
/// Windows' own answer is used (the page's focus events are unreliable on WebView2). Only after
/// the Dashboard has actually held the foreground since this open, so a Dashboard Windows never
/// brought to the front (focus lock) isn't closed under the person; ignores the first 500 ms.
#[cfg(windows)]
fn watch_focus(app: AppHandle, win: tauri::WebviewWindow) {
    use std::sync::atomic::Ordering;
    use std::time::{Duration, Instant};
    let seq = OPEN_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    let Ok(ours) = win.hwnd().map(|h| h.0 as isize) else { return };
    std::thread::spawn(move || {
        let opened = Instant::now();
        let mut held = false;
        let mut away_since: Option<Instant> = None;
        loop {
            std::thread::sleep(Duration::from_millis(100));
            if OPEN_SEQ.load(Ordering::SeqCst) != seq {
                return; // a newer open owns the watch
            }
            let Some(w) = app.get_webview_window(LABEL) else { return };
            if !w.is_visible().unwrap_or(false) {
                return;
            }
            let front = foreground_hwnd();
            if front == Some(ours) {
                held = true;
                away_since = None;
                continue;
            }
            if !held || opened.elapsed() < Duration::from_millis(500) {
                continue;
            }
            let since = *away_since.get_or_insert_with(Instant::now);
            if since.elapsed() >= Duration::from_millis(300) {
                let _ = w.hide();
                eprintln!("[Lens UI] dashboard: hidden (another window took the focus)");
                return;
            }
        }
    });
}

/// Elsewhere the page's own focus events close it (there's no foreground window to ask).
#[cfg(not(windows))]
fn watch_focus(_app: AppHandle, _win: tauri::WebviewWindow) {
    let _ = &OPEN_SEQ;
}

#[cfg(windows)]
fn foreground_hwnd() -> Option<isize> {
    let h = unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() };
    (!h.0.is_null()).then_some(h.0 as isize)
}



/// Opens the Dashboard, or closes it if it's showing (so a second press of the button closes it).
/// Returns whether it will be showing.
#[tauri::command]
pub(crate) fn toggle_dashboard(app: AppHandle) -> Result<bool, String> {
    if let Some(w) = app.get_webview_window(LABEL) {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
            eprintln!("[Lens UI] dashboard: hidden (second press of the button)");
            return Ok(false);
        }
    }
    open_dashboard(app).map(|_| true)
}

/// Called after settings are saved: turning the Dashboard on builds its (hidden) window ahead of
/// time on a thread of its own, so the first open is quick; turning it off hides it.
pub(crate) fn on_flag_changed(app: &AppHandle, was: bool, now: bool) {
    if now && !was {
        let a = app.clone();
        std::thread::spawn(move || {
            if a.get_webview_window(LABEL).is_none() {
                eprintln!("[Lens UI] dashboard: building the window ahead of the first open");
                if let Err(e) = ensure_window(&a) {
                    eprintln!("[Lens UI] dashboard: build failed ({e})");
                }
            }
        });
    }
    // Turning the lanes off leaves the Dashboard open: it still holds your apps and widgets.
}

/// Hides the Dashboard (×, Esc, focus moving to another app, the flag turned off). Safe to call
/// when it doesn't exist. `reason` only goes to the session log, so a hide can be traced.
#[tauri::command]
pub(crate) fn dashboard_hide(app: AppHandle, reason: Option<String>) {
    if let Some(w) = app.get_webview_window(LABEL) {
        if w.is_visible().unwrap_or(false) {
            eprintln!("[Lens UI] dashboard: hidden ({})", reason.as_deref().unwrap_or("unspecified"));
        }
        let _ = w.hide();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn covers_the_whole_monitor() {
        assert_eq!(screen_rect((0, 0, 1920, 1080)), (0, 0, 1920, 1080));
        assert_eq!(screen_rect((1920, -200, 2560, 1440)), (1920, -200, 2560, 1440));
    }

    #[test]
    fn never_zero_sized() {
        assert_eq!(screen_rect((0, 0, 0, 0)), (0, 0, 1, 1));
    }
}
