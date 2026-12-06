//! RETIRED 2026-12-06 (Campton): Home lives in Lens Browser's new tab now. `open_dashboard` and
//! `toggle_dashboard` open Lens Browser on its new-tab page, so every old way in (Magic Start,
//! Command "dashboard", the desktop widgets, the hotkey) lands there, and the window below is
//! never built. Its code stays for one release so the retirement is easy to review and undo; it
//! goes in a follow-up.
//!
//! The Dashboard window, Lens Home (docs/DASHBOARD.md, docs/plans/lens-menu.md), opened by the Top
//! Bar's Lens orb on the monitor under the pointer, in frosted Obsidian glass (Windows acrylic under
//! a dark tint). By default it flies out of the orb as a large panel under the Top Bar, with the
//! Dock and the rest of the screen still in view; `topBar.homeFullScreen` makes it cover the whole
//! monitor instead. Your apps, your widgets and Ask Lens are always there; the Magic lanes (Inbox,
//! Feeds, Today…) join them while `magicWaves.dashboard` is on. The window is built on first open,
//! never at start-up. Nothing here touches the network.
#![allow(dead_code)]
use crate::app::fastwin::FastWin as _;
use crate::AppState;
use tauri::{AppHandle, Emitter, Manager, State};

pub(crate) const LABEL: &str = "dashboard";
/// The old Dashboard window is retired (Home is Lens Browser's new tab).
const RETIRED: bool = true;
/// Sent to the Dashboard window each time it opens, so it rebuilds its lanes and context strip.
pub(crate) const EVT_OPEN: &str = "lens://dashboard-open";
/// Tells the page whether Windows applied the frosted glass (true) or it should paint solid.
pub(crate) const EVT_GLASS: &str = "lens://dashboard-glass";
/// Tells the page how it is laid out: "panel" (flies out of the orb) or "full" (the whole monitor).
pub(crate) const EVT_SIZE: &str = "lens://dashboard-size";

/// Where the full-screen Dashboard goes (all physical pixels): the whole monitor, over the Top Bar
/// and the Dock, like Lens Browser in full screen.
pub(crate) fn screen_rect(monitor: (i32, i32, u32, u32)) -> (i32, i32, u32, u32) {
    let (x, y, w, h) = monitor;
    (x, y, w.max(1), h.max(1))
}

/// What the panel leaves free around it, in logical pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct PanelRoom {
    /// Height of the Top Bar above it (0 when the bar is off).
    pub top_bar: u32,
    /// The Dock's edge ("bottom", "left", "top", "right") and its icon size.
    pub dock_edge: &'static str,
    pub dock_icon: u32,
}

/// The largest the panel gets (logical px): room for the rail, the hero clock and two rows of
/// widgets, small enough that it reads as a pop-out rather than a new screen.
pub(crate) const PANEL_MAX: (u32, u32) = (1180, 800);
/// Gap between the panel and the screen's edges, the Top Bar and the Dock (logical px).
const PANEL_GAP: u32 = 8;

/// The panel's rect (physical px) on `monitor` (physical px) at `scale`: at the top left, under the
/// Top Bar, next to the orb it flies out of, clear of the Dock. Never larger than the monitor.
pub(crate) fn panel_rect(monitor: (i32, i32, u32, u32), scale: f64, room: PanelRoom) -> (i32, i32, u32, u32) {
    let (mx, my, mw, mh) = monitor;
    let scale = if scale.is_finite() && scale > 0.0 { scale } else { 1.0 };
    let px = |v: u32| (v as f64 * scale).round() as i32;
    let dock = room.dock_icon + 40;
    let (mut left, mut top, mut right, mut bottom) = (px(PANEL_GAP), px(room.top_bar + PANEL_GAP), px(PANEL_GAP), px(PANEL_GAP));
    match room.dock_edge {
        "left" => left = px(dock + PANEL_GAP),
        "right" => right = px(dock + PANEL_GAP),
        "top" => top = px(room.top_bar + dock + PANEL_GAP),
        _ => bottom = px(dock + PANEL_GAP),
    }
    let free_w = (mw as i32 - left - right).max(1);
    let free_h = (mh as i32 - top - bottom).max(1);
    let w = free_w.min(px(PANEL_MAX.0)).max(1);
    let h = free_h.min(px(PANEL_MAX.1)).max(1);
    (mx + left, my + top, w as u32, h as u32)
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

/// Whether Lens Home covers the whole screen (`topBar.homeFullScreen`) and what the panel leaves free.
fn layout(app: &AppHandle) -> (bool, PanelRoom) {
    let st = app.state::<AppState>();
    let c = st.config.lock().map(|c| c.clone()).ok();
    let full = c.as_ref().map(|c| c.top_bar.home_full_screen).unwrap_or(false);
    let room = PanelRoom {
        top_bar: c.as_ref().filter(|c| c.top_bar.enabled).map(|c| c.top_bar.height).unwrap_or(0),
        dock_edge: match c.as_ref().map(|c| c.dock.position.as_str()) {
            Some("left") => "left",
            Some("right") => "right",
            Some("top") => "top",
            _ => "bottom",
        },
        dock_icon: c.as_ref().map(|c| c.dock.icon_size).unwrap_or(48),
    };
    (full, room)
}

/// Sizes and places the window for this open; returns its size (physical px) and whether it's full screen.
fn place(app: &AppHandle, win: &tauri::WebviewWindow) -> Option<(u32, u32, bool, f64)> {
    let monitor = app
        .cursor_position()
        .ok()
        .and_then(|p| app.monitor_from_point(p.x, p.y).ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten())?;
    let (full, room) = layout(app);
    let m = (monitor.position().x, monitor.position().y, monitor.size().width, monitor.size().height);
    let scale = monitor.scale_factor();
    let (x, y, w, h) = if full { screen_rect(m) } else { panel_rect(m, scale, room) };
    // One native call, checked and repeated once when a scaling change resized it on the way.
    crate::app::place::place_window(win, x, y, w, h);
    let _ = win.set_shadow(!full);
    let _ = app.emit_to(LABEL, EVT_SIZE, if full { "full" } else { "panel" });
    SIZE_FULL.store(full, std::sync::atomic::Ordering::Relaxed);
    Some((w, h, full, scale))
}

/// The layout of the last open (the page asks on load, in case it missed the event).
static SIZE_FULL: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[tauri::command]
pub(crate) fn dashboard_size() -> &'static str {
    if SIZE_FULL.load(std::sync::atomic::Ordering::Relaxed) {
        "full"
    } else {
        "panel"
    }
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

/// Opens Home: Lens Browser on its new-tab page (the old Dashboard window is retired). Done on a
/// thread of its own: building a webview on the IPC thread that is waiting for it can hang on
/// Windows.
#[tauri::command]
pub(crate) fn open_dashboard(app: AppHandle) -> Result<(), String> {
    std::thread::spawn(move || {
        if let Err(e) = crate::commands::browser::show_new_tab_page(&app) {
            eprintln!("[Lens UI] home: opening Lens Browser's new tab failed ({e})");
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
    let placed = place(app, &win);
    frost(app, &win);
    let _ = app.emit_to(LABEL, EVT_OPEN, ());
    // Clipped to a sliver at the orb before it shows, then opened out (flyout::reveal), so it flies
    // out of the orb instead of popping up whole.
    let seq = OPEN_SEQ.load(std::sync::atomic::Ordering::SeqCst) + 1;
    if let Some((w, h, _, scale)) = placed {
        flyout::start(&win, w, h, scale);
    }
    let _ = win.show();
    let _ = win.set_focus();
    if let Some((w, h, full, scale)) = placed {
        flyout::reveal(win.clone(), w, h, scale, full, seq);
    }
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
    let Ok(ours) = win.fast_hwnd().map(|h| h.0 as isize) else { return };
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
            if !w.fast_is_visible().unwrap_or(false) {
                return;
            }
            let front = foreground_hwnd();
            if front == Some(ours) {
                held = true;
                away_since = None;
                continue;
            }
            // Another Lens surface in front (the Top Bar or a Dock taking the focus as it shows
            // itself, a Lens pop-out) is not the person leaving: closing then made Home flash
            // open and shut. What Home opens itself closes it on purpose (dashboard_hide).
            if front.map(is_lens_window).unwrap_or(false) {
                away_since = None;
                continue;
            }
            if !held || opened.elapsed() < Duration::from_millis(500) {
                continue;
            }
            let since = *away_since.get_or_insert_with(Instant::now);
            if since.elapsed() >= Duration::from_millis(300) {
                let _ = w.hide();
                eprintln!("[Lens UI] dashboard: hidden (another window took the focus: {})", front.map(describe).unwrap_or_default());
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

/// Whether `hwnd` is one of Lens's own windows (same process).
#[cfg(windows)]
fn is_lens_window(hwnd: isize) -> bool {
    use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(windows::Win32::Foundation::HWND(hwnd as *mut _), Some(&mut pid)) };
    pid != 0 && pid == std::process::id()
}

#[cfg(not(windows))]
fn is_lens_window(_hwnd: isize) -> bool {
    false
}

/// A window's class name, for the log line saying what took the focus (never its title).
#[cfg(windows)]
fn describe(hwnd: isize) -> String {
    let mut buf = [0u16; 128];
    let n = unsafe { windows::Win32::UI::WindowsAndMessaging::GetClassNameW(windows::Win32::Foundation::HWND(hwnd as *mut _), &mut buf) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

#[cfg(not(windows))]
fn describe(_hwnd: isize) -> String {
    String::new()
}

/// The page lost the focus (WebView2's blur). Closes Home only when the foreground really is
/// another app's window: a Lens surface stepping in front for a moment, or Windows refusing to
/// bring Home forward at all (focus lock), keeps it open. Elsewhere the page's blur decides.
#[tauri::command]
pub(crate) fn dashboard_blurred(app: AppHandle) -> bool {
    let Some(w) = app.get_webview_window(LABEL) else { return false };
    #[cfg(windows)]
    {
        let ours = w.fast_hwnd().ok().map(|h| h.0 as isize);
        let front = foreground_hwnd();
        if front.is_none() || front == ours || front.map(is_lens_window).unwrap_or(false) {
            return false;
        }
        if w.fast_is_visible().unwrap_or(false) {
            eprintln!("[Lens UI] dashboard: hidden (focus moved to {})", front.map(describe).unwrap_or_default());
        }
    }
    let _ = w.hide();
    true
}

#[cfg(windows)]
fn foreground_hwnd() -> Option<isize> {
    let h = unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() };
    (!h.0.is_null()).then_some(h.0 as isize)
}



/// Opens Home (Lens Browser's new tab). Kept as a toggle for older callers; it always opens now.
#[tauri::command]
pub(crate) fn toggle_dashboard(app: AppHandle) -> Result<bool, String> {
    open_dashboard(app).map(|_| true)
}

/// Called after settings are saved: turning the Dashboard on builds its (hidden) window ahead of
/// time on a thread of its own, so the first open is quick; turning it off hides it.
pub(crate) fn on_flag_changed(app: &AppHandle, was: bool, now: bool) {
    // The old window is retired: nothing to build ahead of time.
    if RETIRED {
        return;
    }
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
        if w.fast_is_visible().unwrap_or(false) {
            eprintln!("[Lens UI] dashboard: hidden ({})", reason.as_deref().unwrap_or("unspecified"));
        }
        let _ = w.hide();
    }
}

/// The flyout: Lens Home opens out of the orb at the top left. The window is already at its final
/// size and place (no relayout per frame); only its clip region grows, from a sliver at the orb to
/// the whole window, over about 180 ms with an ease-out. Windows' "Animation effects" off skips it.
mod flyout {
    /// Progress (0..=1) of frame `i` of `n`, eased out (fast start, soft landing).
    pub(crate) fn eased(i: u32, n: u32) -> f64 {
        let t = (i as f64 / n.max(1) as f64).clamp(0.0, 1.0);
        1.0 - (1.0 - t).powi(3)
    }

    /// The clip at progress `t` of a `w` × `h` window: from 14 % × 8 % at the top left to all of it.
    pub(crate) fn clip(t: f64, w: u32, h: u32) -> (i32, i32) {
        let t = t.clamp(0.0, 1.0);
        let grow = |from: f64, full: u32| ((from + (1.0 - from) * t) * full as f64).round().max(1.0) as i32;
        (grow(0.14, w), grow(0.08, h))
    }

    pub(crate) const FRAMES: u32 = 14;
    pub(crate) const FRAME_MS: u64 = 13;

    #[cfg(windows)]
    mod imp {
        use super::*;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn, HRGN};
        use windows::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETCLIENTAREAANIMATION, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS};

        fn hwnd(win: &tauri::WebviewWindow) -> Option<HWND> {
            crate::app::fastwin::FastWin::fast_hwnd(win).ok().map(|h| HWND(h.0 as *mut _))
        }

        fn animations_on() -> bool {
            let mut on = windows::Win32::Foundation::BOOL(1);
            unsafe {
                let _ = SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, Some(&mut on as *mut _ as *mut _), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
            }
            on.as_bool()
        }

        fn set_clip(h: HWND, w: i32, hh: i32, radius: i32) {
            unsafe {
                // Windows owns the region once it is set (no DeleteObject here).
                let rgn = CreateRoundRectRgn(0, 0, w + 1, hh + 1, radius, radius);
                let _ = SetWindowRgn(h, rgn, true);
            }
        }

        fn clear_clip(h: HWND) {
            unsafe {
                let _ = SetWindowRgn(h, HRGN::default(), true);
            }
        }

        fn corners(h: HWND, round: bool) {
            use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND};
            let c = if round { DWMWCP_ROUND } else { DWMWCP_DONOTROUND };
            unsafe {
                let _ = DwmSetWindowAttribute(h, DWMWA_WINDOW_CORNER_PREFERENCE, &c as *const _ as *const _, std::mem::size_of_val(&c) as u32);
            }
        }

        /// Clips the hidden window to the first frame, so it never shows whole before flying out.
        pub(crate) fn start(win: &tauri::WebviewWindow, w: u32, h: u32, scale: f64) {
            let Some(hw) = hwnd(win) else { return };
            if !animations_on() {
                clear_clip(hw);
                return;
            }
            let (cw, ch) = clip(0.0, w, h);
            set_clip(hw, cw, ch, (8.0 * scale) as i32);
        }

        /// Opens the clip out to the whole window, then hands the corners back to Windows (rounded
        /// for the panel, square for full screen). Stops when a newer open starts or it is hidden.
        pub(crate) fn reveal(win: tauri::WebviewWindow, w: u32, h: u32, scale: f64, full: bool, seq: u64) {
            let Some(hw) = hwnd(&win) else { return };
            let raw = hw.0 as isize;
            let animate = animations_on();
            std::thread::spawn(move || {
                let hw = HWND(raw as *mut _);
                if animate {
                    for i in 1..=FRAMES {
                        std::thread::sleep(std::time::Duration::from_millis(FRAME_MS));
                        if super::super::OPEN_SEQ.load(std::sync::atomic::Ordering::SeqCst) > seq {
                            return; // a newer open runs its own flyout
                        }
                        if !crate::app::fastwin::FastWin::fast_is_visible(&win).unwrap_or(false) {
                            break;
                        }
                        let (cw, ch) = clip(eased(i, FRAMES), w, h);
                        set_clip(hw, cw, ch, (8.0 * scale) as i32);
                    }
                }
                clear_clip(hw);
                corners(hw, !full);
            });
        }
    }

    #[cfg(windows)]
    pub(crate) use imp::{reveal, start};

    #[cfg(not(windows))]
    pub(crate) fn start(_win: &tauri::WebviewWindow, _w: u32, _h: u32, _scale: f64) {}

    #[cfg(not(windows))]
    pub(crate) fn reveal(_win: tauri::WebviewWindow, _w: u32, _h: u32, _scale: f64, _full: bool, _seq: u64) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn covers_the_whole_monitor() {
        assert_eq!(screen_rect((0, 0, 1920, 1080)), (0, 0, 1920, 1080));
        assert_eq!(screen_rect((1920, -200, 2560, 1440)), (1920, -200, 2560, 1440));
    }

    const ROOM: PanelRoom = PanelRoom { top_bar: 34, dock_edge: "bottom", dock_icon: 48 };

    #[test]
    fn the_panel_sits_under_the_top_bar_at_the_orb_and_clear_of_the_dock() {
        // 1920×1080 at 100 %: top left under the 34 px bar, at most 1180×800.
        assert_eq!(panel_rect((0, 0, 1920, 1080), 1.0, ROOM), (8, 42, 1180, 800));
        // A small screen: the panel shrinks to what's left above the Dock (48 + 40 + 8 below).
        let (_, y, w, h) = panel_rect((0, 0, 1280, 720), 1.0, ROOM);
        assert_eq!((y, w), (42, 1180));
        assert_eq!(y as u32 + h, 720 - 96);
    }

    #[test]
    fn the_panel_follows_scaling_and_the_monitor_position() {
        // The 175 % display left of the main one.
        assert_eq!(panel_rect((-2560, -517, 2560, 1600), 1.75, ROOM), (-2560 + 14, -517 + 74, 2065, 1358));
    }

    #[test]
    fn the_panel_moves_out_of_the_way_of_a_side_dock() {
        let left = PanelRoom { dock_edge: "left", ..ROOM };
        assert_eq!(panel_rect((0, 0, 1920, 1080), 1.0, left).0, 48 + 40 + 8);
        let no_bar = PanelRoom { top_bar: 0, ..ROOM };
        assert_eq!(panel_rect((0, 0, 1920, 1080), 1.0, no_bar).1, 8);
    }

    #[test]
    fn the_panel_is_never_zero_or_bigger_than_the_monitor() {
        let (_, _, w, h) = panel_rect((0, 0, 50, 50), 2.0, ROOM);
        assert!(w >= 1 && h >= 1 && w <= 50 && h <= 50);
        let (_, _, w, h) = panel_rect((0, 0, 1920, 1080), f64::NAN, ROOM);
        assert_eq!((w, h), (1180, 800));
    }

    #[test]
    fn the_flyout_grows_from_the_orb_to_the_whole_window() {
        assert_eq!(flyout::clip(0.0, 1000, 800), (140, 64));
        assert_eq!(flyout::clip(1.0, 1000, 800), (1000, 800));
        assert_eq!(flyout::eased(0, flyout::FRAMES), 0.0);
        assert_eq!(flyout::eased(flyout::FRAMES, flyout::FRAMES), 1.0);
        // Eased out: more than half way after a third of the frames, and never going back.
        assert!(flyout::eased(flyout::FRAMES / 3, flyout::FRAMES) > 0.5);
        let mut last = 0.0;
        for i in 0..=flyout::FRAMES {
            let v = flyout::eased(i, flyout::FRAMES);
            assert!(v >= last);
            last = v;
        }
        // About 180 ms in all.
        assert!((150..=220).contains(&(flyout::FRAMES as u64 * flyout::FRAME_MS)));
    }

    #[test]
    fn never_zero_sized() {
        assert_eq!(screen_rect((0, 0, 0, 0)), (0, 0, 1, 1));
    }
}
