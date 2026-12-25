//! One way to place a Lens window (docs/SMOOTHNESS.md, G-02 and G-03).
//!
//! `set_size` followed by `set_position` is two native operations: for one frame the window has its
//! new size at its old place, which shows as a torn edge on a see-through window. It also ran on
//! every settings save, even when nothing had moved, and each call makes WebView2 lay out and
//! repaint. `place_window` does nothing when the window is already there, one call when only the
//! size or only the place changed, and a single `SetWindowPos` when both did.

use crate::app::fastwin::FastWin as _;
use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Placement {
    Unchanged,
    MoveOnly,
    SizeOnly,
    Both,
}

/// What a placement has to do, given where the window is now. Unknown current values count as changed.
pub(crate) fn plan(
    current_pos: Option<(i32, i32)>,
    current_size: Option<(u32, u32)>,
    target_pos: (i32, i32),
    target_size: (u32, u32),
) -> Placement {
    let same_pos = current_pos == Some(target_pos);
    let same_size = current_size == Some(target_size);
    match (same_pos, same_size) {
        (true, true) => Placement::Unchanged,
        (false, true) => Placement::MoveOnly,
        (true, false) => Placement::SizeOnly,
        (false, false) => Placement::Both,
    }
}

/// Pure: after a native move, does the window need a second pass? A move onto a monitor with a
/// different scaling makes Windows send `WM_DPICHANGED` during the move, and the window library
/// answers it by rescaling the window (its logical size kept, so 1920×760 at 100 % becomes
/// 2880×1140 at 150 %) and re-centring it on the suggested rect. The second `SetWindowPos` happens
/// at the new DPI, so it sticks. Unknown values (the window could not be read) also ask for one.
pub(crate) fn needs_second_pass(
    target_pos: (i32, i32),
    target_size: (u32, u32),
    actual_pos: Option<(i32, i32)>,
    actual_size: Option<(u32, u32)>,
) -> bool {
    actual_pos != Some(target_pos) || actual_size != Some(target_size)
}

/// Pure: the size to ask for on the first step of a move onto a display with other scaling, or
/// None when the scaling is the same (or unknown) and one step is enough.
///
/// Windows rescales a window that crosses to a display with other scaling (see
/// `needs_second_pass`): sent straight to its target, a Dock built on a 100 % display and moved to
/// a 175 % one arrived 1.75 times too big (4480 px wide on a 2560 px display, so it reached across
/// the display next to it) and was then placed again, which showed as a jump. So the move is two
/// planned steps: first to the target corner at a size that the rescale turns into the target
/// size, then the exact rect once the window has the new scaling.
///
/// Going to a display with less scaling the rescale shrinks the window, and asking for more to
/// make up for it would reach onto the neighbouring displays (Windows picks a window's scaling by
/// where most of it is), so the first step asks for the target size and the window is briefly
/// smaller, never larger.
pub(crate) fn hop_size(target: (u32, u32), from_scale: f64, to_scale: f64) -> Option<(u32, u32)> {
    if !(from_scale > 0.0 && to_scale > 0.0) || (from_scale - to_scale).abs() < 0.005 {
        return None;
    }
    let k = from_scale / to_scale;
    if k >= 1.0 {
        return Some(target);
    }
    let part = |v: u32| ((v as f64 * k).round() as u32).max(1);
    Some((part(target.0), part(target.1)))
}

/// Put `win` at (`x`, `y`) with a `w` × `h` content area, all in physical pixels.
///
/// A move onto a display with other scaling is done in two planned steps (`hop_size`). Any move
/// is checked once it is done and applied once more when the window did not land where it was
/// sent (B-62). It is never retried more than once, so a window Windows refuses to place can't
/// make this spin.
pub(crate) fn place_window(win: &WebviewWindow, x: i32, y: i32, w: u32, h: u32) -> Placement {
    let pos = win.fast_outer_position().ok().map(|p| (p.x, p.y));
    let size = win.fast_inner_size().ok().map(|s| (s.width, s.height));
    let step = plan(pos, size, (x, y), (w, h));
    match step {
        Placement::Unchanged => {}
        Placement::SizeOnly => {
            if let Err(e) = win.set_size(PhysicalSize::new(w, h)) {
                eprintln!("[Lens UI] place {}: resize failed: {}", win.label(), e);
            }
        }
        Placement::MoveOnly | Placement::Both => {
            // One synchronous native call (also for a plain move), so the result can be checked.
            // Crossing to a display with other scaling: step onto it first, then place exactly.
            let hop = match (win.fast_scale_factor().ok(), scale_at(x, y, w, h)) {
                (Some(from), Some(to)) => hop_size((w, h), from, to),
                _ => None,
            };
            let native = match hop {
                Some((hw, hh)) => place_both(win, x, y, hw, hh) && place_both(win, x, y, w, h),
                None => place_both(win, x, y, w, h),
            };
            if !native {
                fallback_place(win, step, x, y, w, h);
                return step;
            }
            let now_pos = win.fast_outer_position().ok().map(|p| (p.x, p.y));
            let now_size = win.fast_inner_size().ok().map(|s| (s.width, s.height));
            if needs_second_pass((x, y), (w, h), now_pos, now_size) {
                if log_allowed() {
                    eprintln!(
                        "[Lens UI] place {}: landed at {:?} {:?} instead of ({}, {}) {}x{}; placing again",
                        win.label(), now_pos, now_size, x, y, w, h
                    );
                }
                if !place_both(win, x, y, w, h) {
                    fallback_place(win, Placement::Both, x, y, w, h);
                }
            }
            // No frame to measure again: app::frame_guard answers Windows' frame question on every
            // resize, so a rescale can't leave one behind.
        }
    }
    step
}

/// Tauri's own setters, used when the single native call is not available (minimised window,
/// no handle, not Windows). Failures are logged; the next placement tries again.
fn fallback_place(win: &WebviewWindow, step: Placement, x: i32, y: i32, w: u32, h: u32) {
    if step == Placement::Both {
        if let Err(e) = win.set_size(PhysicalSize::new(w, h)) {
            eprintln!("[Lens UI] place {}: resize failed: {}", win.label(), e);
        }
    }
    if let Err(e) = win.set_position(PhysicalPosition::new(x, y)) {
        eprintln!("[Lens UI] place {}: move failed: {}", win.label(), e);
    }
}

/// Shows `win` without taking focus from anything; on failure logs and tries once more (B-18).
/// True when the window is showing afterwards.
pub(crate) fn show_window(win: &WebviewWindow) -> bool {
    retry_once(win, "show", || win.show())
}

/// Hides `win`; on failure logs and tries once more, so a pop-out is never left on screen by one
/// refused call (B-18). True when the window is hidden afterwards.
///
/// A window shown without activation goes through a raw `ShowWindow(SW_SHOWNOACTIVATE)`, which
/// Tauri doesn't see: it still believes the window is hidden, so its own `hide()` changes nothing
/// and the window stayed on screen (Search opened from the Top Bar never closed and held the bar
/// up; a pet stayed over a game). So Windows is told as well.
pub(crate) fn hide_window(win: &WebviewWindow) -> bool {
    let asked = retry_once(win, "hide", || win.hide());
    hide_natively(win);
    asked
}

/// From another thread this only queues the hide, as Tauri's own call does: no worker waits on the
/// main thread here.
#[cfg(windows)]
fn hide_natively(win: &WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowThreadProcessId, IsWindowVisible, ShowWindow, ShowWindowAsync, SW_HIDE};
    let Ok(raw) = win.fast_hwnd() else { return };
    let hwnd = HWND(raw.0 as *mut _);
    unsafe {
        if !IsWindowVisible(hwnd).as_bool() {
            return;
        }
        let _ = if GetWindowThreadProcessId(hwnd, None) == GetCurrentThreadId() { ShowWindow(hwnd, SW_HIDE) } else { ShowWindowAsync(hwnd, SW_HIDE) };
    }
}

#[cfg(not(windows))]
fn hide_natively(_win: &WebviewWindow) {}

/// Makes `win` let clicks through (`ignore`) or take them. False when Windows refused twice: the
/// caller must not remember the new state, so its next pass applies it again.
///
/// On Windows this sets the window's extended style itself instead of calling Tauri's
/// `set_ignore_cursor_events`. That call rewrites the whole style and then calls
/// `ShowWindow(SW_SHOW)`, which activates the window: every time the pointer crossed the Top Bar
/// or the Dock's edge, Lens took the focus from the app the person was using, and an open Dock
/// search closed itself (B-146). Only `WS_EX_TRANSPARENT` (and `WS_EX_LAYERED`, which it needs)
/// change here; nothing is shown, moved or activated. Every Lens window whose click-through is
/// toggled must come through here, so the style has one owner.
pub(crate) fn set_click_through(win: &WebviewWindow, ignore: bool) -> bool {
    retry_once(win, if ignore { "click-through on" } else { "click-through off" }, || {
        apply_click_through(win, ignore)
    })
}

/// The extended style for a window that should (`ignore`) or shouldn't let clicks through. Clicks
/// pass only with both `WS_EX_LAYERED` and `WS_EX_TRANSPARENT`; `WS_EX_LAYERED` is left on when
/// clicks are taken again, so the window is never re-layered (no repaint, no flash). Pure.
pub(crate) fn click_through_style(ex: u32, ignore: bool) -> u32 {
    const WS_EX_TRANSPARENT: u32 = 0x0000_0020;
    const WS_EX_LAYERED: u32 = 0x0008_0000;
    if ignore {
        ex | WS_EX_LAYERED | WS_EX_TRANSPARENT
    } else {
        ex & !WS_EX_TRANSPARENT
    }
}

#[cfg(windows)]
fn apply_click_through(win: &WebviewWindow, ignore: bool) -> tauri::Result<()> {
    use windows::Win32::Foundation::{GetLastError, SetLastError, HWND, WIN32_ERROR};
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE};
    let raw = win.fast_hwnd()?;
    let hwnd = HWND(raw.0 as *mut _);
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        let want = click_through_style(ex, ignore);
        if want != ex {
            SetLastError(WIN32_ERROR(0));
            let prev = SetWindowLongPtrW(hwnd, GWL_EXSTYLE, want as isize);
            if prev == 0 && GetLastError() != WIN32_ERROR(0) {
                return Err(tauri::Error::Io(std::io::Error::last_os_error()));
            }
            whole_layer(hwnd);
        }
    }
    Ok(())
}

/// Tells Windows that the layer covers the whole window. A layer that never heard how see-through
/// it is keeps the size it went on with: once such a window grew, every click beyond that size went
/// to the window behind it (the legs of a large Buddy, seen on Windows Server 2025). 255 changes
/// nothing on screen, and a layer that already has its own value keeps it.
#[cfg(windows)]
unsafe fn whole_layer(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::UI::WindowsAndMessaging::{GetLayeredWindowAttributes, SetLayeredWindowAttributes, LAYERED_WINDOW_ATTRIBUTES_FLAGS, LWA_ALPHA};
    let mut flags = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0);
    if GetLayeredWindowAttributes(hwnd, None, None, Some(&mut flags)).is_err() {
        // Not a layered window, or Windows refused: clicks work as they did before.
        let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
    }
}

#[cfg(not(windows))]
fn apply_click_through(win: &WebviewWindow, ignore: bool) -> tauri::Result<()> {
    win.set_ignore_cursor_events(ignore)
}

/// A call that keeps failing is retried on every watcher pass; its log line is written at most
/// once every five seconds so lens.log stays readable.
fn log_allowed() -> bool {
    use std::sync::atomic::{AtomicU64, Ordering};
    static LAST: AtomicU64 = AtomicU64::new(0);
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let last = LAST.load(Ordering::Relaxed);
    if now.saturating_sub(last) < 5_000 && last != 0 {
        return false;
    }
    LAST.store(now, Ordering::Relaxed);
    true
}

fn retry_once(win: &WebviewWindow, what: &str, mut call: impl FnMut() -> tauri::Result<()>) -> bool {
    match call() {
        Ok(()) => true,
        Err(first) => match call() {
            Ok(()) => {
                eprintln!("[Lens UI] {} {}: failed once ({}), worked on the retry", win.label(), what, first);
                true
            }
            Err(again) => {
                if log_allowed() {
                    eprintln!("[Lens UI] {} {}: failed twice ({}; {}); the next pass tries again", win.label(), what, first, again);
                }
                false
            }
        },
    }
}

/// Size and place in one native call. False when it could not, so the caller falls back.
#[cfg(windows)]
fn place_both(win: &WebviewWindow, x: i32, y: i32, w: u32, h: u32) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_NOZORDER,
    };
    if win.fast_is_minimized().unwrap_or(false) {
        return false;
    }
    let Ok(raw) = win.fast_hwnd() else {
        return false;
    };
    // Lens's windows have no frame, but the frame is measured here, not assumed.
    let (frame_w, frame_h) = match (win.fast_outer_size(), win.fast_inner_size()) {
        (Ok(outer), Ok(inner)) => (
            outer.width.saturating_sub(inner.width) as i32,
            outer.height.saturating_sub(inner.height) as i32,
        ),
        _ => return false,
    };
    unsafe {
        SetWindowPos(
            HWND(raw.0 as *mut _),
            HWND_TOP,
            x,
            y,
            w as i32 + frame_w,
            h as i32 + frame_h,
            SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER,
        )
        .is_ok()
    }
}

/// The scaling of the display a window placed at this rect (physical px) would be on, read from
/// Windows on the calling thread. None when Windows won't say (and off Windows).
#[cfg(windows)]
fn scale_at(x: i32, y: i32, w: u32, h: u32) -> Option<f64> {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Gdi::{MonitorFromRect, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
    let rect = RECT { left: x, top: y, right: x.saturating_add(w as i32), bottom: y.saturating_add(h as i32) };
    let (mut dx, mut dy) = (0u32, 0u32);
    unsafe {
        let mon = MonitorFromRect(&rect, MONITOR_DEFAULTTONEAREST);
        if mon.is_invalid() {
            return None;
        }
        GetDpiForMonitor(mon, MDT_EFFECTIVE_DPI, &mut dx, &mut dy).ok()?;
    }
    (dx > 0).then(|| dx as f64 / 96.0)
}

#[cfg(not(windows))]
fn scale_at(_x: i32, _y: i32, _w: u32, _h: u32) -> Option<f64> {
    None
}

#[cfg(not(windows))]
fn place_both(_win: &WebviewWindow, _x: i32, _y: i32, _w: u32, _h: u32) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Tauri never sees a window that Windows showed without activation, so its own `hide()` leaves
    /// that window on screen, over a game or in the way of a click.
    #[test]
    fn a_window_shown_without_activation_is_hidden_through_here() {
        for (file, code) in [
            ("app/watcher.rs", include_str!("watcher.rs")),
            ("app/notices.rs", include_str!("notices.rs")),
            ("buddy/desk.rs", include_str!("../buddy/desk.rs")),
            ("commands/selection_bar.rs", include_str!("../commands/selection_bar.rs")),
            ("commands/surfaces.rs", include_str!("../commands/surfaces.rs")),
            ("pets/win.rs", include_str!("../pets/win.rs")),
        ] {
            assert!(!code.contains(".hide()"), "{file}: use place::hide_window");
        }
    }

    #[test]
    fn a_window_already_in_place_is_left_alone() {
        assert_eq!(plan(Some((10, 20)), Some((300, 200)), (10, 20), (300, 200)), Placement::Unchanged);
    }

    #[test]
    fn only_the_part_that_changed_is_applied() {
        assert_eq!(plan(Some((10, 20)), Some((300, 200)), (11, 20), (300, 200)), Placement::MoveOnly);
        assert_eq!(plan(Some((10, 20)), Some((300, 200)), (10, 20), (300, 201)), Placement::SizeOnly);
        assert_eq!(plan(Some((10, 20)), Some((300, 200)), (0, 0), (1, 1)), Placement::Both);
    }

    #[test]
    fn a_window_rescaled_by_a_dpi_change_is_placed_again() {
        // Dock sent from a 100 % monitor to a 150 % one left of it: Windows rescaled it on the way.
        assert!(needs_second_pass((-2560, 300), (2560, 1140), Some((-2560, 0)), Some((3840, 1710))));
        assert!(!needs_second_pass((-2560, 300), (2560, 1140), Some((-2560, 300)), Some((2560, 1140))));
        // Moved but not resized, or the other way round, still needs the second pass.
        assert!(needs_second_pass((0, 0), (10, 10), Some((1, 0)), Some((10, 10))));
        assert!(needs_second_pass((0, 0), (10, 10), Some((0, 0)), Some((15, 15))));
        // A window that could not be read is placed again (once).
        assert!(needs_second_pass((0, 0), (10, 10), None, None));
    }

    #[test]
    fn a_move_onto_a_display_with_other_scaling_arrives_at_the_target_size() {
        // What Windows does to a window that crosses: its size times new / old scaling.
        let rescaled = |(w, h): (u32, u32), from: f64, to: f64| ((w as f64 * to / from).round() as i64, (h as f64 * to / from).round() as i64);
        let near = |got: (i64, i64), want: (u32, u32)| (got.0 - want.0 as i64).abs() <= 2 && (got.1 - want.1 as i64).abs() <= 2;
        // Campton's side display at (-2560, -517), 175 %; the Dock is built on the 100 % main one.
        let target = (2560, 1330);
        let hop = hop_size(target, 1.0, 1.75).expect("other scaling: two steps");
        assert_eq!(hop, (1463, 760));
        assert!(near(rescaled(hop, 1.0, 1.75), target), "arrives at the target size, not 4480 px wide");
        // Sent straight there (the old way) it arrived 1.75 times too big.
        assert_eq!(rescaled(target, 1.0, 1.75), (4480, 2328));
        // Other mixes: 125 % to 150 %, 100 % to 250 %, 150 % to 175 %.
        for (from, to) in [(1.25, 1.5), (1.0, 2.5), (1.5, 1.75)] {
            let hop = hop_size((3840, 1140), from, to).unwrap();
            assert!(near(rescaled(hop, from, to), (3840, 1140)), "{from} -> {to}");
        }
        // To a display with less scaling the first step never asks for more than the target, so
        // the window can't reach across the displays next to it.
        assert_eq!(hop_size((1920, 760), 1.75, 1.0), Some((1920, 760)));
        // Same scaling (also a display at negative coordinates), or scaling unknown: one step.
        assert_eq!(hop_size((1920, 760), 1.0, 1.0), None);
        assert_eq!(hop_size((1920, 760), 1.5, 1.5004), None);
        assert_eq!(hop_size((1920, 760), 0.0, 1.5), None);
        assert_eq!(hop_size((1920, 760), 1.0, f64::NAN), None);
        // A sliver never becomes nothing.
        assert_eq!(hop_size((1, 1), 1.0, 2.5), Some((1, 1)));
    }

    #[test]
    fn an_unknown_current_state_counts_as_changed() {
        assert_eq!(plan(None, None, (0, 0), (1, 1)), Placement::Both);
        assert_eq!(plan(None, Some((1, 1)), (0, 0), (1, 1)), Placement::MoveOnly);
    }

    #[test]
    fn click_through_changes_only_the_two_bits_and_keeps_the_layer() {
        let topmost = 0x0000_0008;
        let on = click_through_style(topmost, true);
        assert_eq!(on, topmost | 0x20 | 0x8_0000);
        let off = click_through_style(on, false);
        assert_eq!(off, topmost | 0x8_0000, "transparent off, layered kept, nothing else touched");
        assert_eq!(click_through_style(off, true), on);
    }
}
