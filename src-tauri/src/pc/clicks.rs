//! The clicks while a ring is up (docs/plans/buddy-shows-you.md), as the input service's mouse hook hears them (`input.rs`,
//! `ShowMe`). `GetAsyncKeyState` says whether a button is down at this moment, and its "pressed since the last time" is
//! shared with every program that asks, Lens's own watcher too. So a quick click or a tap on a touchpad, down and up between
//! two looks, was often never seen: the menu closed, and Lens asked for it once more. The hook swallows nothing, and is
//! there only while a ring is.

use crate::input::{claim_mouse, release_mouse, Feature};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

pub const WM_LBUTTONDOWN: u32 = 0x0201;
pub const WM_LBUTTONUP: u32 = 0x0202;
/// Let go further away than this from where it went down, it was a drag.
const DRAG: u32 = 8;

/// Where the button that picks things went down, and where it was let go last: x and y in one number.
static DOWN: AtomicU64 = AtomicU64::new(0);
static UP: AtomicU64 = AtomicU64::new(0);
/// How often it was let go, and how often that was a click.
static UPS: AtomicU64 = AtomicU64::new(0);
static CLICKS: AtomicU64 = AtomicU64::new(0);
/// How many rings listen.
static EARS: Mutex<usize> = Mutex::new(0);

fn packed(x: i32, y: i32) -> u64 {
    (x as u32 as u64) << 32 | y as u32 as u64
}

fn spot(at: u64) -> (i32, i32) {
    ((at >> 32) as u32 as i32, at as u32 as i32)
}

/// One message of the mouse, on the hook's own thread: it only counts.
pub fn note(msg: u32, x: i32, y: i32) {
    match msg {
        WM_LBUTTONDOWN => DOWN.store(packed(x, y), Ordering::Relaxed),
        WM_LBUTTONUP => {
            let from = spot(DOWN.load(Ordering::Relaxed));
            UP.store(packed(x, y), Ordering::Relaxed);
            if from.0.abs_diff(x) <= DRAG && from.1.abs_diff(y) <= DRAG {
                CLICKS.fetch_add(1, Ordering::Relaxed);
            }
            UPS.fetch_add(1, Ordering::Release);
        }
        _ => {}
    }
}

/// What the button did since the last time that was asked.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LetGo {
    pub x: i32,
    pub y: i32,
    /// It went down there too. Otherwise they dragged something here, or went through a menu with the button held.
    pub click: bool,
}

/// Hears the clicks for as long as it lives.
pub struct Ear {
    ups: u64,
    clicks: u64,
}

impl Ear {
    pub fn new() -> Ear {
        let mut ears = EARS.lock().unwrap_or_else(|e| e.into_inner());
        *ears += 1;
        if *ears == 1 {
            claim_mouse(Feature::ShowMe);
        }
        Ear { ups: UPS.load(Ordering::Acquire), clicks: CLICKS.load(Ordering::Relaxed) }
    }

    /// Where the button was let go last, if it was since this was asked before.
    pub fn since(&mut self) -> Option<LetGo> {
        let ups = UPS.load(Ordering::Acquire);
        if std::mem::replace(&mut self.ups, ups) == ups {
            return None;
        }
        let clicks = CLICKS.load(Ordering::Relaxed);
        let click = std::mem::replace(&mut self.clicks, clicks) != clicks;
        let (x, y) = spot(UP.load(Ordering::Relaxed));
        Some(LetGo { x, y, click })
    }
}

impl Drop for Ear {
    fn drop(&mut self) {
        let mut ears = EARS.lock().unwrap_or_else(|e| e.into_inner());
        *ears -= 1;
        if *ears == 0 {
            release_mouse(Feature::ShowMe);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_click_between_two_looks_is_heard() {
        let mut ear = Ear::new();
        assert_eq!(ear.since(), None);
        // Down and up within a few milliseconds, on a screen left of the first one.
        note(WM_LBUTTONDOWN, -1500, 40);
        assert_eq!(ear.since(), None, "still down");
        note(WM_LBUTTONUP, -1498, 41);
        // The pointer goes on, and other buttons and the wheel are nothing.
        for msg in [0x0200, 0x0204, 0x0205, 0x020A] {
            note(msg, 900, 900);
        }
        let mut late = Ear::new();
        assert_eq!(ear.since(), Some(LetGo { x: -1498, y: 41, click: true }));
        assert_eq!(ear.since(), None, "told once");
        assert_eq!(late.since(), None, "it wasn't there yet");
        // Held on "File" and let go on a line of its menu: that is how some people go through menus.
        note(WM_LBUTTONDOWN, 100, 100);
        note(WM_LBUTTONUP, 140, 180);
        assert_eq!(ear.since(), Some(LetGo { x: 140, y: 180, click: false }));
        assert_eq!(late.since(), Some(LetGo { x: 140, y: 180, click: false }));
        // Two clicks between two looks: the last one says where.
        for x in [300, 700] {
            note(WM_LBUTTONDOWN, x, 5);
            note(WM_LBUTTONUP, x, 5);
        }
        assert_eq!(ear.since(), Some(LetGo { x: 700, y: 5, click: true }));
    }
}
