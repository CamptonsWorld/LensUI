//! Lens Browser and the Top Bar's orb (Campton 2026-12-06): a second click on the orb while Lens
//! Browser is in front sucks the window back into the orb, and the next click brings it out of
//! the orb again, so it leaves the way it came (DESIGN.md §3.8).
//!
//! The window never moves or resizes during the motion (no relayout of its pages per frame):
//! only its clip region changes, from the whole window down to a dot at the orb (eased in, so it
//! speeds up as it goes in) and back out (eased out). Windows' "Animation effects" off skips the
//! motion: the window just hides or shows.

use std::sync::atomic::{AtomicU64, Ordering};

/// Frames of one motion, and the time between them: about 190 ms in all.
pub const FRAMES: u32 = 15;
pub const FRAME_MS: u64 = 13;

/// Bumped by each motion; a running motion stops when a newer one starts.
static SEQ: AtomicU64 = AtomicU64::new(0);

/// Progress of a motion at frame `i` of `n`, from 0 to 1.
fn linear(i: u32, n: u32) -> f64 {
    (i as f64 / n.max(1) as f64).clamp(0.0, 1.0)
}

/// Going in: slow start, then faster and faster, like being drawn in.
pub fn ease_in(i: u32, n: u32) -> f64 {
    linear(i, n).powi(3)
}

/// Coming out: fast start, soft landing.
pub fn ease_out(i: u32, n: u32) -> f64 {
    1.0 - (1.0 - linear(i, n)).powi(3)
}

/// The orb's point inside a `w` × `h` window whose top left is at (`wx`, `wy`) (all physical
/// pixels), kept inside the window. No orb point: the window's top left corner.
pub fn target_in_window(orb: Option<(i32, i32)>, wx: i32, wy: i32, w: i32, h: i32) -> (i32, i32) {
    match orb {
        Some((x, y)) => ((x - wx).clamp(0, w.max(0)), (y - wy).clamp(0, h.max(0))),
        None => (0, 0),
    }
}

/// The clip at `t` (0 = the whole window, 1 = a dot at the target), as left, top, right, bottom.
pub fn clip_at(t: f64, w: i32, h: i32, target: (i32, i32)) -> (i32, i32, i32, i32) {
    let t = t.clamp(0.0, 1.0);
    let (tx, ty) = (target.0 as f64, target.1 as f64);
    let mix = |from: f64, to: f64| (from + (to - from) * t).round() as i32;
    let l = mix(0.0, tx - 1.0);
    let top = mix(0.0, ty - 1.0);
    let r = mix(w as f64, tx + 1.0).max(l + 1);
    let b = mix(h as f64, ty + 1.0).max(top + 1);
    (l, top, r, b)
}

#[cfg(windows)]
mod imp {
    use super::*;
    use tauri::Window;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn, HRGN};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindow, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, SystemParametersInfoW, GWL_EXSTYLE,
        GW_HWNDPREV, SPI_GETCLIENTAREAANIMATION, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    fn hwnd(win: &Window) -> Option<HWND> {
        win.hwnd().ok().map(|h| HWND(h.0 as *mut _))
    }

    fn animations_on() -> bool {
        let mut on = windows::Win32::Foundation::BOOL(1);
        unsafe {
            let _ = SystemParametersInfoW(SPI_GETCLIENTAREAANIMATION, 0, Some(&mut on as *mut _ as *mut _), SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0));
        }
        on.as_bool()
    }

    fn rect(h: HWND) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe { GetWindowRect(h, &mut r).ok().map(|_| r) }
    }

    fn set_clip(h: HWND, c: (i32, i32, i32, i32), radius: i32) {
        unsafe {
            // Windows owns the region once it is set (no DeleteObject here).
            let rgn = CreateRoundRectRgn(c.0, c.1, c.2 + 1, c.3 + 1, radius, radius);
            let _ = SetWindowRgn(h, rgn, true);
        }
    }

    fn clear_clip(h: HWND) {
        unsafe {
            let _ = SetWindowRgn(h, HRGN::default(), true);
        }
    }

    fn radius(win: &Window) -> i32 {
        (10.0 * win.scale_factor().unwrap_or(1.0)).round() as i32
    }

    /// Whether Lens Browser is showing and in front: visible, not minimised, and no other app's
    /// window above it overlaps it (Lens's own Top Bar and Dock don't count).
    pub fn in_front(win: &Window) -> bool {
        let Some(h) = hwnd(win) else { return false };
        unsafe {
            if !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() {
                return false;
            }
        }
        let Some(me) = rect(h) else { return false };
        let mut own = 0u32;
        unsafe { GetWindowThreadProcessId(h, Some(&mut own)) };
        let mut above = unsafe { GetWindow(h, GW_HWNDPREV) }.ok();
        let mut guard = 0;
        while let Some(o) = above.filter(|o| !o.0.is_null()) {
            guard += 1;
            if guard > 400 {
                break;
            }
            let mut pid = 0u32;
            unsafe { GetWindowThreadProcessId(o, Some(&mut pid)) };
            let ex = unsafe { GetWindowLongW(o, GWL_EXSTYLE) } as u32;
            let skip = pid == own
                || unsafe { !IsWindowVisible(o).as_bool() || IsIconic(o).as_bool() }
                || ex & WS_EX_TOOLWINDOW.0 != 0
                || ex & WS_EX_TRANSPARENT.0 != 0;
            if !skip {
                if let Some(r) = rect(o) {
                    let overlaps = r.left < me.right && r.right > me.left && r.top < me.bottom && r.bottom > me.top;
                    if overlaps {
                        return false;
                    }
                }
            }
            above = unsafe { GetWindow(o, GW_HWNDPREV) }.ok();
        }
        true
    }

    /// Sucks the window into the orb, then hides it with its clip cleared, so the next show is
    /// whole unless `prepare_out` clips it first.
    pub fn suck_in(win: Window, orb: Option<(i32, i32)>) {
        let seq = SEQ.fetch_add(1, Ordering::SeqCst) + 1;
        let Some(h) = hwnd(&win) else {
            let _ = win.hide();
            return;
        };
        let raw = h.0 as isize;
        let animate = animations_on();
        let rad = radius(&win);
        crate::failsafe::thread::spawn(move || {
            let h = HWND(raw as *mut _);
            if animate {
                if let Some(r) = rect(h) {
                    let (w, hh) = (r.right - r.left, r.bottom - r.top);
                    let target = target_in_window(orb, r.left, r.top, w, hh);
                    for i in 1..=FRAMES {
                        std::thread::sleep(std::time::Duration::from_millis(FRAME_MS));
                        if SEQ.load(Ordering::SeqCst) != seq {
                            return; // a newer motion (the next click) took over
                        }
                        set_clip(h, clip_at(ease_in(i, FRAMES), w, hh, target), rad);
                    }
                }
            }
            if SEQ.load(Ordering::SeqCst) != seq {
                return;
            }
            let _ = win.hide();
            clear_clip(h);
            eprintln!("[Lens UI] browser: back into the orb (second click)");
        });
    }

    /// Clips the hidden window to a dot at the orb before it shows, so it never flashes whole.
    pub fn prepare_out(win: &Window, orb: Option<(i32, i32)>) {
        SEQ.fetch_add(1, Ordering::SeqCst);
        let Some(h) = hwnd(win) else { return };
        if !animations_on() {
            clear_clip(h);
            return;
        }
        if let Some(r) = rect(h) {
            let (w, hh) = (r.right - r.left, r.bottom - r.top);
            let target = target_in_window(orb, r.left, r.top, w, hh);
            set_clip(h, clip_at(1.0, w, hh, target), radius(win));
        }
    }

    /// Opens the window out of the orb (after `prepare_out` and the show), then clears the clip.
    pub fn come_out(win: Window, orb: Option<(i32, i32)>) {
        let seq = SEQ.load(Ordering::SeqCst);
        let Some(h) = hwnd(&win) else { return };
        let raw = h.0 as isize;
        let animate = animations_on();
        let rad = radius(&win);
        crate::failsafe::thread::spawn(move || {
            let h = HWND(raw as *mut _);
            if animate {
                if let Some(r) = rect(h) {
                    let (w, hh) = (r.right - r.left, r.bottom - r.top);
                    let target = target_in_window(orb, r.left, r.top, w, hh);
                    for i in 1..=FRAMES {
                        std::thread::sleep(std::time::Duration::from_millis(FRAME_MS));
                        if SEQ.load(Ordering::SeqCst) != seq {
                            return;
                        }
                        set_clip(h, clip_at(1.0 - ease_out(i, FRAMES), w, hh, target), rad);
                    }
                }
            }
            if SEQ.load(Ordering::SeqCst) == seq {
                clear_clip(h);
            }
        });
    }
}

#[cfg(windows)]
pub use imp::{come_out, in_front, prepare_out, suck_in};

#[cfg(not(windows))]
pub fn in_front(win: &tauri::Window) -> bool {
    win.is_visible().unwrap_or(false) && !win.is_minimized().unwrap_or(false)
}
#[cfg(not(windows))]
pub fn suck_in(win: tauri::Window, _orb: Option<(i32, i32)>) {
    SEQ.fetch_add(1, Ordering::SeqCst);
    let _ = win.hide();
}
#[cfg(not(windows))]
pub fn prepare_out(_win: &tauri::Window, _orb: Option<(i32, i32)>) {}
#[cfg(not(windows))]
pub fn come_out(_win: tauri::Window, _orb: Option<(i32, i32)>) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn going_in_speeds_up_and_coming_out_slows_down() {
        assert_eq!(ease_in(0, FRAMES), 0.0);
        assert_eq!(ease_in(FRAMES, FRAMES), 1.0);
        assert!(ease_in(FRAMES / 2, FRAMES) < 0.5);
        assert!(ease_out(FRAMES / 2, FRAMES) > 0.5);
    }

    #[test]
    fn the_clip_runs_from_the_whole_window_to_a_dot_at_the_orb() {
        assert_eq!(clip_at(0.0, 1280, 820, (40, 10)), (0, 0, 1280, 820));
        let (l, t, r, b) = clip_at(1.0, 1280, 820, (40, 10));
        assert!(r - l <= 3 && b - t <= 3);
        assert!(l <= 40 && 40 <= r && t <= 10 && 10 <= b);
    }

    #[test]
    fn the_orb_point_is_kept_inside_the_window() {
        // Orb at the screen's top left, window further down and right: its own top left corner.
        assert_eq!(target_in_window(Some((20, 16)), 300, 200, 1280, 820), (0, 0));
        assert_eq!(target_in_window(Some((340, 230)), 300, 200, 1280, 820), (40, 30));
        assert_eq!(target_in_window(None, 300, 200, 1280, 820), (0, 0));
    }
}
