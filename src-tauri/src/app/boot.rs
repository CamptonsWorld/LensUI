//! The start-up loading bar (DESIGN.md §9.4).
//!
//! While Lens starts, nothing of its work shows: Windows stays as it was, every Lens page loads
//! hidden, and only this small centred bar is on screen. When the load guard reveals the desktop
//! (`app::loadguard`), the bar fills, fades, and its window closes, the same moment the Dock, Top
//! Bar and desktop tab appear and the taskbar goes.
//!
//! The page is a static `public/boot.html` (no React, no bundle), so it paints within a frame of
//! its window opening. Lens drives it with one-line scripts (`window.lensBoot(...)`); it never
//! calls back, so it needs no IPC and no capability.
//!
//! No bar when another Lens is still on screen (an update switch: the old Lens stays until the new
//! one is ready), or when `LENS_NO_BOOT_BAR` is set.
//!
//! The bar never blinks (Campton, 2026-12-04: "nothing should bug and freak the user out"). Its
//! window is built hidden and comes on screen only once its page has painted, and only if Lens has
//! not taken over yet: a fast start shows no bar at all. A bar that did come up stays long enough
//! to be read ([`hold_before_reveal`]), then fills and fades as the Dock appears.

use crate::app::fastwin::FastWin as _;
use std::sync::atomic::AtomicIsize;
#[cfg(windows)]
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, WebviewWindowBuilder};

const LABEL: &str = "boot";

/// Where the bar is in its short life.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Stage {
    /// Built (or not built yet), not on screen.
    Waiting,
    /// On screen since then.
    Shown(Instant),
    /// Lens took over: the bar fades or never showed.
    Finished,
}

static STAGE: Mutex<Stage> = Mutex::new(Stage::Waiting);

fn stage() -> std::sync::MutexGuard<'static, Stage> {
    STAGE.lock().unwrap_or_else(|e| e.into_inner())
}

/// The shortest time a bar that came on screen stays there: shorter reads as a flash.
pub(crate) const MIN_ON_SCREEN: Duration = Duration::from_millis(700);
/// The fill and fade in boot.html (160 ms delay + 220 ms fade), and a frame to spare.
const FADE: Duration = Duration::from_millis(420);

/// Pure: how much longer a bar that has been on screen for `shown_for` (None: never shown) keeps
/// the reveal waiting, so it never comes and goes in a blink.
pub(crate) fn hold_for(shown_for: Option<Duration>) -> Duration {
    match shown_for {
        Some(d) => MIN_ON_SCREEN.saturating_sub(d),
        None => Duration::ZERO,
    }
}

/// How long the reveal should wait for the bar right now (zero when it is not on screen).
pub(crate) fn hold_before_reveal() -> Duration {
    match *stage() {
        Stage::Shown(at) => hold_for(Some(at.elapsed())),
        _ => Duration::ZERO,
    }
}
/// The bar's native window, read once it is built (on the main thread, where that is instant), so
/// it can go off screen at the reveal without waiting on a busy main thread.
#[cfg_attr(not(windows), allow(dead_code))]
static HWND_RAW: AtomicIsize = AtomicIsize::new(0);

/// Pure: whether this start shows the bar.
pub(crate) fn wanted(swapping: bool, opted_out: bool) -> bool {
    !swapping && !opted_out
}

/// Opens the bar. Call first thing in setup.
pub(crate) fn show(app: &AppHandle) {
    let swapping = std::env::var_os(crate::source_update::SWAP_READY_ENV).is_some();
    if !wanted(swapping, std::env::var_os("LENS_NO_BOOT_BAR").is_some()) {
        return;
    }
    // Declared in tauri.conf.json ("create": false) so it shares every other window's WebView2
    // environment (src/__tests__/webviewEnvironment.test.ts).
    let built = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == LABEL)
        .cloned()
        .ok_or_else(|| tauri::Error::WindowNotFound)
        .and_then(|wc| WebviewWindowBuilder::from_config(app, &wc).and_then(|b| b.build()));
    match built {
        // The bar only shows progress: clicks go through it to whatever is underneath, so it can
        // never trap the person, even if Lens stalls with it up.
        // Not Tauri's set_ignore_cursor_events: it ends in ShowWindow(SW_SHOW), which would put
        // the hidden bar on screen before its page has painted (app::place::set_click_through).
        Ok(win) => {
            crate::app::place::set_click_through(&win, true);
            #[cfg(windows)]
            if let Ok(h) = win.fast_hwnd() {
                HWND_RAW.store(h.0 as isize, Ordering::SeqCst);
            }
        }
        Err(e) => eprintln!("[Lens UI] The start-up bar could not open ({e}); starting without it."),
    }
}

/// The bar's page has painted (`on_page_load`, finished): it comes on screen now, unless Lens
/// already took over, in which case it never shows.
pub(crate) fn page_loaded(win: &tauri::WebviewWindow) {
    {
        let mut st = stage();
        if *st != Stage::Waiting {
            return;
        }
        *st = Stage::Shown(Instant::now());
    }
    show_native(win);
    // The card fades in from here, not from when the hidden page loaded, showing the pages ready
    // so far.
    let _ = win.eval("window.lensBoot && window.lensBoot.show()");
    let ready = crate::app::loadguard::ready_pages();
    let _ = win.eval(steps_script(&ready, false));
}

/// Pure: the script that shows which pages are ready (one per segment) and whether Lens is
/// waiting on the other displays' Docks.
pub(crate) fn steps_script(ready: &[bool], screens: bool) -> String {
    let list: Vec<&str> = ready.iter().map(|r| if *r { "true" } else { "false" }).collect();
    format!("window.lensBoot && window.lensBoot.steps && window.lensBoot.steps([{}], {screens})", list.join(","))
}

/// Shows which of the guarded pages are ready (Dock, Top Bar, desktop tab, in that order). Cheap;
/// ignored once finished.
pub(crate) fn steps(app: &AppHandle, ready: &[bool], screens: bool) {
    if *stage() == Stage::Finished {
        return;
    }
    if let Some(win) = app.get_webview_window(LABEL) {
        let _ = win.eval(steps_script(ready, screens));
    }
}

/// Fills the bar, fades it and closes its window.
pub(crate) fn finish(app: &AppHandle) {
    let was = std::mem::replace(&mut *stage(), Stage::Finished);
    if was == Stage::Finished {
        return;
    }
    let Some(win) = app.get_webview_window(LABEL) else { return };
    // Never on screen (a fast start): it goes without ever being seen.
    let fade = if matches!(was, Stage::Shown(_)) {
        let _ = win.eval("window.lensBoot && window.lensBoot(100, true)");
        FADE
    } else {
        Duration::ZERO
    };
    crate::failsafe::thread::spawn(move || {
        std::thread::sleep(fade);
        // Off screen first, without Lens's main thread (busy for a moment while every surface
        // appears), then destroy, not close: Lens keeps most windows alive by turning a close
        // into a hide.
        #[cfg(windows)]
        hide_native(HWND_RAW.load(Ordering::SeqCst));
        let _ = win.hide();
        let _ = win.destroy();
    });
}

/// On screen without taking focus from the app the person is in.
fn show_native(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    {
        let raw = HWND_RAW.load(Ordering::SeqCst);
        if raw != 0 {
            use windows::Win32::Foundation::HWND;
            use windows::Win32::UI::WindowsAndMessaging::{ShowWindowAsync, SW_SHOWNOACTIVATE};
            unsafe {
                let _ = ShowWindowAsync(HWND(raw as *mut _), SW_SHOWNOACTIVATE);
            }
            return;
        }
    }
    let _ = win.show();
}

/// Takes the window off screen without waiting: both calls are posted to the window's thread,
/// ahead of Tauri's own queue, and the caller never blocks on it.
#[cfg(windows)]
fn hide_native(raw: isize) {
    if raw == 0 {
        return;
    }
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindowAsync, SWP_ASYNCWINDOWPOS, SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SW_HIDE,
    };
    let h = HWND(raw as *mut _);
    unsafe {
        let _ = SetWindowPos(h, HWND::default(), -32000, -32000, 0, 0, SWP_ASYNCWINDOWPOS | SWP_HIDEWINDOW | SWP_NOACTIVATE | SWP_NOSIZE | SWP_NOZORDER);
        let _ = ShowWindowAsync(h, SW_HIDE);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_bar_while_another_lens_is_on_screen() {
        assert!(wanted(false, false));
        assert!(!wanted(true, false), "an update switch keeps the old Lens up instead");
        assert!(!wanted(false, true));
    }

    #[test]
    fn a_bar_that_came_up_stays_long_enough_to_read_and_one_that_never_did_holds_nothing() {
        assert_eq!(hold_for(None), Duration::ZERO, "a fast start shows no bar and waits for none");
        assert_eq!(hold_for(Some(Duration::ZERO)), MIN_ON_SCREEN);
        assert_eq!(hold_for(Some(Duration::from_millis(200))), MIN_ON_SCREEN - Duration::from_millis(200));
        assert_eq!(hold_for(Some(Duration::from_secs(3))), Duration::ZERO, "a slow start is not held longer");
    }

    #[test]
    fn the_bar_is_told_exactly_which_pages_are_ready() {
        assert_eq!(
            steps_script(&[true, false, true], false),
            "window.lensBoot && window.lensBoot.steps && window.lensBoot.steps([true,false,true], false)"
        );
        assert!(steps_script(&[true, true, true], true).ends_with("([true,true,true], true)"));
    }
}
