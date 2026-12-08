//! Where the Desktop tab sits in the stack of windows: just above the Windows desktop, below
//! every app window.
//!
//! `HWND_BOTTOM` alone doesn't say that. It is the bottom of the whole stack, and the desktop
//! (`Progman`, or the `WorkerW` that carries the icons) is a window in that stack too: after Show
//! desktop (Win+D, the corner of the taskbar) Windows lifts the desktop over the app windows, and
//! a window sent to the bottom then lies under it, drawn over and unclickable. So the place is
//! worked out from the real order each time ([`plan`], pure) and the tab is put directly above
//! the desktop, wherever the desktop is.
//!
//! The same look says whether the desktop is lifted over the app windows ([`desktop_raised`]):
//! those windows still count as visible to Windows, but they cover nothing, so the tab stays.

use std::sync::atomic::{AtomicBool, Ordering};

/// What one visible top-level window is, as far as stacking the tab goes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    /// The window being placed (listed whether it is showing or not).
    Ours,
    /// The Windows desktop under the tab: `Progman`, or the shell's `WorkerW`.
    Desktop,
    /// An app window that would hide the tab (the same rule as the watcher's overlap rects).
    App,
    /// Anything else that is visible: Lens's other windows, tool windows, small helpers.
    Other,
}

/// One window of the stack, listed from the top down.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct ZWin {
    pub hwnd: isize,
    pub kind: Kind,
    /// Always-on-top (`WS_EX_TOPMOST`): the tab is never put among these.
    pub topmost: bool,
}

/// What to do with the tab.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Move {
    /// It is already just above the desktop.
    Keep,
    /// Directly under this window (the lowest one above the desktop).
    After(isize),
    /// Top of the ordinary windows: everything above the desktop is always-on-top, or nothing is.
    Top,
    /// No desktop window was found (Explorer isn't running): the bottom of the stack.
    Bottom,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Plan {
    pub mv: Move,
    /// No ordinary app window is above the desktop: the desktop is what the person sees.
    pub desktop_raised: bool,
}

/// Pure: where the tab goes, from the stack as it is (`z` from the top down).
///
/// The tab is in place when it is above the desktop with no ordinary app window between the two;
/// Lens's own windows and helpers in between don't matter, so two desktop-level Lens windows
/// never push each other around. Otherwise it goes directly above the desktop.
pub(crate) fn plan(z: &[ZWin]) -> Plan {
    let Some(d) = z.iter().position(|w| w.kind == Kind::Desktop) else {
        let last = z.last().is_some_and(|w| w.kind == Kind::Ours);
        return Plan { mv: if last { Move::Keep } else { Move::Bottom }, desktop_raised: false };
    };
    let app = |w: &ZWin| w.kind == Kind::App && !w.topmost;
    let desktop_raised = !z[..d].iter().any(app);
    let Some(t) = z.iter().position(|w| w.kind == Kind::Ours) else {
        return Plan { mv: Move::Keep, desktop_raised };
    };
    if t < d && !z[t + 1..d].iter().any(app) {
        return Plan { mv: Move::Keep, desktop_raised };
    }
    // The lowest window above the desktop that isn't the tab itself.
    let mv = match z[..d].iter().rev().find(|w| w.kind != Kind::Ours) {
        Some(w) if !w.topmost => Move::After(w.hwnd),
        _ => Move::Top,
    };
    Plan { mv, desktop_raised }
}

static DESKTOP_RAISED: AtomicBool = AtomicBool::new(false);

/// Whether the last [`settle`] found the desktop lifted over the app windows (Show desktop).
pub(crate) fn desktop_raised() -> bool {
    DESKTOP_RAISED.load(Ordering::Relaxed)
}

/// Puts `win` just above the Windows desktop (never activating, moving or resizing it) and
/// remembers whether the desktop is lifted over the app windows. Not for a window that is
/// always-on-top at the moment (the open drawer): the caller skips those.
pub(crate) fn settle(win: &tauri::WebviewWindow) {
    #[cfg(windows)]
    imp::settle(win);
    #[cfg(not(windows))]
    let _ = win;
}

#[cfg(windows)]
mod imp {
    use super::*;
    use crate::app::fastwin::FastWin as _;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetShellWindow, GetTopWindow, GetWindow, GetWindowLongW, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindowVisible, SetWindowPos, GWL_EXSTYLE, GW_HWNDNEXT, HWND_BOTTOM, HWND_TOP, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    };

    /// More top-level windows than any desktop has; also ends a walk the stack changed under.
    const MAX_WINDOWS: usize = 4000;

    unsafe fn pid_of(h: HWND) -> u32 {
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, Some(&mut pid));
        pid
    }

    unsafe fn cloaked(h: HWND) -> bool {
        let mut c = 0u32;
        let _ = DwmGetWindowAttribute(h, DWMWA_CLOAKED, &mut c as *mut u32 as *mut _, std::mem::size_of::<u32>() as u32);
        c != 0
    }

    /// The visible top-level windows from the top down, with `ours` listed even while hidden.
    /// A desktop window only counts when it lies under `at` (the middle of the tab).
    unsafe fn stack(ours: HWND, at: (i32, i32)) -> Vec<ZWin> {
        let own = std::process::id();
        let shell_pid = {
            let s = GetShellWindow();
            if s.0.is_null() {
                0
            } else {
                pid_of(s)
            }
        };
        let mut out = Vec::new();
        let mut h = GetTopWindow(None).unwrap_or_default();
        let mut steps = 0;
        while !h.0.is_null() && steps < MAX_WINDOWS {
            steps += 1;
            let ex = GetWindowLongW(h, GWL_EXSTYLE) as u32;
            let topmost = ex & WS_EX_TOPMOST.0 != 0;
            if h == ours {
                out.push(ZWin { hwnd: h.0 as isize, kind: Kind::Ours, topmost });
            } else if IsWindowVisible(h).as_bool() {
                let mut buf = [0u16; 64];
                let n = GetClassNameW(h, &mut buf).max(0) as usize;
                let class = String::from_utf16_lossy(&buf[..n]);
                let mut r = RECT::default();
                let has_rect = GetWindowRect(h, &mut r).is_ok();
                let pid = pid_of(h);
                let desktop = (class == "Progman" || (class == "WorkerW" && shell_pid != 0 && pid == shell_pid))
                    && has_rect
                    && at.0 >= r.left
                    && at.0 < r.right
                    && at.1 >= r.top
                    && at.1 < r.bottom
                    && !cloaked(h);
                let kind = if desktop {
                    Kind::Desktop
                } else if is_app(h, ex, pid, own, has_rect.then_some(r)) {
                    Kind::App
                } else {
                    Kind::Other
                };
                out.push(ZWin { hwnd: h.0 as isize, kind, topmost });
            }
            h = GetWindow(h, GW_HWNDNEXT).unwrap_or_default();
        }
        out
    }

    /// The watcher's rule for a window that hides the tab (`watcher::enum_overlap_rects`): not
    /// Lens's, not minimised, not a tool or no-activate window, titled, not cloaked, big enough.
    unsafe fn is_app(h: HWND, ex: u32, pid: u32, own: u32, rect: Option<RECT>) -> bool {
        if pid == own || IsIconic(h).as_bool() || ex & (WS_EX_TOOLWINDOW.0 | WS_EX_NOACTIVATE.0) != 0 {
            return false;
        }
        let len = GetWindowTextLengthW(h);
        if len <= 0 {
            return false;
        }
        let mut t = vec![0u16; len as usize + 1];
        let copied = GetWindowTextW(h, &mut t).max(0) as usize;
        let title = String::from_utf16_lossy(&t[..copied]);
        if title == "Program Manager" || title == "Windows Input Experience" || cloaked(h) {
            return false;
        }
        rect.is_some_and(|r| r.right - r.left >= 120 && r.bottom - r.top >= 80)
    }

    pub(super) fn settle(win: &tauri::WebviewWindow) {
        let Ok(raw) = win.fast_hwnd() else { return };
        let ours = HWND(raw.0 as *mut _);
        unsafe {
            let mut r = RECT::default();
            if GetWindowRect(ours, &mut r).is_err() {
                return;
            }
            let at = (r.left + (r.right - r.left) / 2, r.top + (r.bottom - r.top) / 2);
            let p = plan(&stack(ours, at));
            DESKTOP_RAISED.store(p.desktop_raised, Ordering::Relaxed);
            let after = match p.mv {
                Move::Keep => return,
                Move::After(h) => HWND(h as *mut _),
                Move::Top => HWND_TOP,
                Move::Bottom => HWND_BOTTOM,
            };
            let _ = SetWindowPos(ours, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(hwnd: isize, kind: Kind) -> ZWin {
        ZWin { hwnd, kind, topmost: false }
    }
    fn top(hwnd: isize, kind: Kind) -> ZWin {
        ZWin { hwnd, kind, topmost: true }
    }

    #[test]
    fn stays_when_it_is_already_just_above_the_desktop() {
        // Apps, then the tab, then the desktop: the everyday order.
        let z = [top(1, Kind::Other), w(2, Kind::App), w(3, Kind::Ours), w(9, Kind::Desktop)];
        assert_eq!(plan(&z), Plan { mv: Move::Keep, desktop_raised: false });
        // Lens's other desktop-level windows in between don't move it (no tug of war).
        let z = [w(2, Kind::App), w(3, Kind::Ours), w(4, Kind::Other), w(9, Kind::Desktop)];
        assert_eq!(plan(&z).mv, Move::Keep);
    }

    #[test]
    fn comes_out_from_under_the_desktop() {
        // Sent to the bottom of the whole stack, it lies under the desktop: it goes directly
        // under the lowest window above the desktop, so still below every app window.
        let z = [w(1, Kind::App), w(2, Kind::App), w(9, Kind::Desktop), w(3, Kind::Ours)];
        assert_eq!(plan(&z), Plan { mv: Move::After(2), desktop_raised: false });
    }

    #[test]
    fn show_desktop_lifts_the_desktop_and_the_tab_follows() {
        // Show desktop: the desktop is over the app windows, with only always-on-top windows
        // (the Dock, the Windows taskbar) above it. The tab goes to the top of the ordinary ones.
        let z = [top(1, Kind::Other), top(2, Kind::Other), w(9, Kind::Desktop), w(5, Kind::App), w(3, Kind::Ours)];
        assert_eq!(plan(&z), Plan { mv: Move::Top, desktop_raised: true });
        // Then it is in place, and the app windows under the desktop cover nothing.
        let z = [top(1, Kind::Other), w(3, Kind::Ours), w(9, Kind::Desktop), w(5, Kind::App)];
        assert_eq!(plan(&z), Plan { mv: Move::Keep, desktop_raised: true });
        // Nothing at all above the desktop.
        let z = [w(9, Kind::Desktop), w(3, Kind::Ours)];
        assert_eq!(plan(&z).mv, Move::Top);
    }

    #[test]
    fn never_stays_above_an_app_window() {
        // Left over an app (after Show desktop ends, or after the drawer closes): back down to
        // just above the desktop.
        let z = [w(3, Kind::Ours), w(1, Kind::App), w(2, Kind::App), w(9, Kind::Desktop)];
        assert_eq!(plan(&z), Plan { mv: Move::After(2), desktop_raised: false });
        // An always-on-top app window isn't one the tab can sit over, and doesn't count.
        let z = [top(1, Kind::App), w(3, Kind::Ours), w(9, Kind::Desktop)];
        assert_eq!(plan(&z), Plan { mv: Move::Keep, desktop_raised: true });
    }

    #[test]
    fn the_highest_desktop_window_is_the_one_that_counts() {
        // The icons' WorkerW over Progman: above the upper one.
        let z = [w(1, Kind::App), w(8, Kind::Desktop), w(3, Kind::Ours), w(9, Kind::Desktop)];
        assert_eq!(plan(&z).mv, Move::After(1));
    }

    #[test]
    fn without_a_desktop_window_it_goes_to_the_bottom() {
        let z = [w(3, Kind::Ours), w(1, Kind::App)];
        assert_eq!(plan(&z), Plan { mv: Move::Bottom, desktop_raised: false });
        let z = [w(1, Kind::App), w(3, Kind::Ours)];
        assert_eq!(plan(&z).mv, Move::Keep);
        assert_eq!(plan(&[]).mv, Move::Bottom);
    }

    #[test]
    fn a_window_that_is_not_listed_is_left_alone() {
        let z = [w(1, Kind::App), w(9, Kind::Desktop)];
        assert_eq!(plan(&z), Plan { mv: Move::Keep, desktop_raised: false });
    }
}
