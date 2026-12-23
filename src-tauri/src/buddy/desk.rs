//! Desk Buddy (docs/plans/lens-buddy.md, "The desktop"): the Buddy on the desktop, in a small
//! see-through window of its own. Off until the person turns it on.
//!
//! One thread runs while it is out, on the pets' window code (`pets/win.rs`): it waits for the Dock
//! and Top Bar, builds the window, lets the pointer through everywhere but the Buddy and its talk
//! box, hides it over full screen apps, games, presentations and the locked screen, and remembers
//! where the person dragged it. It never takes the keyboard except while its talk box is open, and
//! it is left out of screenshots and screen sharing.

use super::keep;
use serde::Serialize;
use crate::app::fastwin::FastWin as _;
use crate::pets::{env, win::platform, PetRect};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// The window's label (src-tauri/tauri.conf.json).
pub const LABEL: &str = "deskbuddy";
/// It was put out or away, by any window: true or false.
const EVT_DESK: &str = "lens://buddy/desk";
/// How the PC is (`DeskPc`), sent to its own window when that changes.
const EVT_PC: &str = "lens://buddy/desk-pc";
/// The person let go of it after dragging it, sent to its own window.
const EVT_DROPPED: &str = "lens://buddy/desk-dropped";
/// The window's size in logical px, as tauri.conf.json has it.
const SIZE: (f64, f64) = (300.0, 440.0);
/// The gap it keeps from the edges of the screen when it first comes out, in logical px.
const GAP: f64 = 12.0;
/// The page says where the Buddy is at least once a second. Older than this, it takes no pointer.
const HIT_LIFE: Duration = Duration::from_secs(3);
const READY_LIMIT: Duration = Duration::from_secs(90);
/// Nobody has touched the PC for this long: it falls asleep.
const AWAY_MS: u64 = 5 * 60_000;
/// "Hide for an hour".
const REST: Duration = Duration::from_secs(60 * 60);

static RUNNING: AtomicBool = AtomicBool::new(false);
static WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static HITS: Mutex<Option<(Instant, Vec<PetRect>)>> = Mutex::new(None);
static PC: Mutex<DeskPc> = Mutex::new(DeskPc { shown: false, away: false, quiet: false });
/// Hidden until then, by "Hide for an hour". Forgotten when Lens closes.
static RESTS_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);

/// How the PC is, as far as the Buddy on the desktop needs to know.
#[derive(Debug, Clone, Copy, Default, PartialEq, Serialize)]
pub struct DeskPc {
    /// It is on screen, not hidden for something full screen.
    pub shown: bool,
    /// Nobody has touched the PC for a while.
    pub away: bool,
    /// Do Not Disturb, a meeting or Battery saver: it keeps still.
    pub quiet: bool,
}

fn pc_from(e: &crate::pets::PetEnv, resting: bool) -> DeskPc {
    DeskPc {
        shown: !e.fullscreen && !e.game && !e.locked && !e.presenting && !resting,
        away: e.idle_ms >= AWAY_MS,
        quiet: e.dnd || e.meeting || e.battery_saver,
    }
}

fn resting() -> bool {
    RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()).is_some_and(|t| Instant::now() < t)
}

/// Out on the desktop now: switched on, and not hidden for an hour.
fn is_out() -> bool {
    keep::load().desk && !resting()
}

type Area = (i32, i32, u32, u32);

/// A corner for the window that keeps all of it inside `work`.
fn inside(at: (i32, i32), size: (i32, i32), work: Area) -> (i32, i32) {
    let fit = |v: i32, start: i32, room: u32, need: i32| v.min(start + room as i32 - need).max(start);
    (fit(at.0, work.0, work.2, size.0), fit(at.1, work.1, work.3, size.1))
}

/// Where the window goes: where it was left, on the display it was left on, or the bottom left corner
/// of Lens's own display (notifications and "Needs your OK" have the bottom right). `displays` holds
/// each work area and scale.
fn spot(left: Option<[i32; 2]>, displays: &[(Area, f64)], home: usize) -> Option<(i32, i32, u32, u32)> {
    let px = |scale: f64| ((SIZE.0 * scale).round() as i32, (SIZE.1 * scale).round() as i32);
    if let Some([x, y]) = left {
        let there = displays.iter().find(|((wx, wy, ww, wh), s)| {
            let (w, h) = px(*s);
            let (cx, cy) = (x + w / 2, y + h / 2);
            cx >= *wx && cx < wx + *ww as i32 && cy >= *wy && cy < wy + *wh as i32
        });
        if let Some((work, s)) = there {
            let size = px(*s);
            let (x, y) = inside((x, y), size, *work);
            return Some((x, y, size.0 as u32, size.1 as u32));
        }
    }
    let (work, s) = displays.get(home).or_else(|| displays.first())?;
    let size = px(*s);
    let gap = (GAP * s).round() as i32;
    let (x, y) = inside((work.0 + gap, work.1 + work.3 as i32 - size.1 - gap), size, *work);
    Some((x, y, size.0 as u32, size.1 as u32))
}

fn displays(app: &AppHandle) -> (Vec<(Area, f64)>, usize) {
    let (list, home) = crate::pets::win::display_list(app);
    (list.iter().map(|d| (d.work, d.scale)).collect(), home)
}

pub fn wanted() -> bool {
    super::available() && keep::load().desk
}

/// Puts it out if the person left it out. Safe from any thread, any number of times.
pub fn start(app: &AppHandle) {
    if !wanted() || RUNNING.swap(true, Ordering::SeqCst) {
        WAKE.wake();
        return;
    }
    let app = app.clone();
    let spawned = std::thread::Builder::new().name("lens-desk-buddy".into()).spawn(move || {
        let waited = Instant::now();
        while !crate::app::loadguard::revealed() && waited.elapsed() < READY_LIMIT {
            std::thread::sleep(Duration::from_millis(200));
        }
        if wanted() {
            run(&app);
        }
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.close();
        }
        RUNNING.store(false, Ordering::SeqCst);
        // Put out again while this was winding down, or its window was closed some other way.
        std::thread::sleep(Duration::from_secs(1));
        if wanted() && !crate::commands::power::quitting() {
            start(&app);
        }
    });
    if spawned.is_err() {
        RUNNING.store(false, Ordering::SeqCst);
    }
}

fn build(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    let win = match app.get_webview_window(LABEL) {
        Some(w) => w,
        None => crate::app::setup::build_window_from_config(app, LABEL)?,
    };
    let _ = crate::app::place::set_click_through(&win, true);
    platform::harden(&win);
    let (list, home) = displays(app);
    let (x, y, w, h) = spot(keep::load().place, &list, home)?;
    crate::app::place::place_window(&win, x, y, w, h);
    Some(win)
}

/// Dropped somewhere new: brought back inside its screen if need be, and remembered. True when it moved.
fn settle(app: &AppHandle, win: &tauri::WebviewWindow, known: &mut Option<[i32; 2]>) -> bool {
    let Ok(p) = win.fast_outer_position() else { return false };
    if *known == Some([p.x, p.y]) {
        return false;
    }
    let (list, home) = displays(app);
    let Some((x, y, w, h)) = spot(Some([p.x, p.y]), &list, home) else { return false };
    crate::app::place::place_window(win, x, y, w, h);
    *known = Some([x, y]);
    keep::change(|k| k.place = Some([x, y]));
    true
}

fn run(app: &AppHandle) {
    let Some(win) = build(app) else { return };
    WAKE.register();
    let mut known = win.fast_outer_position().ok().map(|p| [p.x, p.y]);
    let (mut shown, mut through) = (false, true);
    let mut pc = DeskPc::default();
    let mut rested = resting();
    let mut checked: Option<Instant> = None;
    let mut was_down = false;
    while wanted_now() {
        if checked.is_none_or(|t| t.elapsed() >= Duration::from_secs(1)) {
            checked = Some(Instant::now());
            if app.get_webview_window(LABEL).is_none() {
                return; // closed some other way: it comes back the next time it is put out
            }
            let rests = resting();
            if rested && !rests {
                let _ = app.emit(EVT_DESK, true); // the hour is over
            }
            rested = rests;
            let now = pc_from(&env::sample(), rests);
            if now.shown != shown {
                shown = now.shown;
                if shown {
                    settle(app, &win, &mut known);
                    platform::show_noactivate(&win);
                } else {
                    through = crate::app::place::set_click_through(&win, true) || through;
                    let _ = crate::app::place::hide_window(&win);
                }
            }
            if now != pc {
                pc = now;
                *PC.lock().unwrap_or_else(|e| e.into_inner()) = now;
                let _ = app.emit_to(LABEL, EVT_PC, now);
            }
        }
        if !shown {
            std::thread::park_timeout(Duration::from_secs(1));
            continue;
        }
        let (down, cursor) = (env::button_down(), env::cursor());
        let near = match (cursor, win.fast_outer_position()) {
            (Some(c), Ok(p)) => {
                let scale = win.fast_scale_factor().unwrap_or(1.0);
                let over = over((p.x, p.y), scale, c);
                // Held, it keeps the pointer until the button is up. While Lens works in an app its
                // clicks go through, so it can never press the Buddy by mistake.
                let take = (over && !crate::presence::run_active()) || (!through && down);
                if through == take && crate::app::place::set_click_through(&win, !take) {
                    through = !take;
                }
                let size = (SIZE.0 * scale) as i32;
                (c.0 - p.x - size / 2).abs() < size && (c.1 - p.y - size / 2).abs() < size * 2
            }
            _ => false,
        };
        if was_down && !down && settle(app, &win, &mut known) {
            let _ = app.emit_to(LABEL, EVT_DROPPED, ());
        }
        was_down = down;
        std::thread::park_timeout(Duration::from_millis(if near || down { 33 } else { 150 }));
    }
}

/// The switch as this run sees it: read once from the file, then kept in memory by `keep`.
fn wanted_now() -> bool {
    keep::desk_on()
}

fn over(origin: (i32, i32), scale: f64, cursor: (i32, i32)) -> bool {
    let hits = HITS.lock().unwrap_or_else(|e| e.into_inner());
    hits.as_ref().is_some_and(|(at, rects)| at.elapsed() < HIT_LIFE && rects.iter().any(|r| crate::pets::over_pet(Some(*r), origin, scale, cursor)))
}

/// Whether the Buddy is out on the desktop. None where this Lens has no Buddy.
#[tauri::command]
pub(crate) fn buddy_desk() -> Option<bool> {
    super::available().then(is_out)
}

/// Puts it out on the desktop, or away.
#[tauri::command]
pub(crate) fn buddy_desk_set(app: AppHandle, on: bool) {
    if !super::available() {
        return;
    }
    keep::change(|k| k.desk = on);
    *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let _ = app.emit(EVT_DESK, on);
    start(&app);
}

/// Hides it for an hour. It comes back by itself, or at once from the same switch that puts it out.
#[tauri::command]
pub(crate) fn buddy_desk_rest(app: AppHandle) {
    if !super::available() {
        return;
    }
    *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now() + REST);
    let _ = app.emit(EVT_DESK, false);
    WAKE.wake();
}

/// Where the Buddy and its talk box are in the window, in logical px. The pointer goes through
/// everywhere else. Answers with how the PC is, for a page that has only just opened.
#[tauri::command]
pub(crate) fn buddy_desk_hit(window: tauri::WebviewWindow, rects: Vec<PetRect>) -> DeskPc {
    if window.label() == LABEL {
        *HITS.lock().unwrap_or_else(|e| e.into_inner()) = Some((Instant::now(), rects.into_iter().take(4).collect()));
    }
    *PC.lock().unwrap_or_else(|e| e.into_inner())
}

/// Its talk box opened, so it takes the keyboard, or closed, so it never does.
#[tauri::command]
pub(crate) fn buddy_desk_typing(window: tauri::WebviewWindow, on: bool) {
    if window.label() == LABEL {
        platform::activates(&window, on);
        if on {
            let _ = window.set_focus();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ONE: (Area, f64) = ((0, 0, 1920, 1040), 1.0);
    const TWO: (Area, f64) = ((1920, 0, 2560, 1400), 1.5);

    #[test]
    fn it_first_stands_bottom_left_on_lenss_own_display() {
        assert_eq!(spot(None, &[ONE, TWO], 0), Some((12, 588, 300, 440)));
        assert_eq!(spot(None, &[ONE, TWO], 1), Some((1920 + 18, 1400 - 660 - 18, 450, 660)));
        assert_eq!(spot(None, &[], 0), None);
    }

    #[test]
    fn it_stays_where_it_was_left_and_never_off_the_screen() {
        assert_eq!(spot(Some([100, 200]), &[ONE, TWO], 0), Some((100, 200, 300, 440)));
        assert_eq!(spot(Some([-80, 900]), &[ONE, TWO], 0).map(|s| (s.0, s.1)), Some((12, 588)), "its middle was off every screen");
        assert_eq!(spot(Some([-80, 700]), &[ONE], 0).map(|s| (s.0, s.1)), Some((0, 600)));
        assert_eq!(spot(Some([3000, 100]), &[ONE], 0).map(|s| (s.0, s.1)), Some((12, 588)), "that display is gone");
    }

    #[test]
    fn only_the_buddy_itself_takes_the_pointer() {
        *HITS.lock().unwrap() = Some((Instant::now(), vec![PetRect { x: 75.0, y: 240.0, w: 150.0, h: 200.0 }]));
        assert!(over((1000, 500), 1.0, (1150, 800)));
        assert!(!over((1000, 500), 1.0, (1150, 600)));
        assert!(over((1000, 500), 2.0, (1300, 1100)));
        *HITS.lock().unwrap() = None;
        assert!(!over((1000, 500), 1.0, (1150, 800)));
    }

    #[test]
    fn it_hides_for_what_fills_the_screen_and_keeps_still_when_asked_to() {
        let e = crate::pets::PetEnv::default();
        assert_eq!(pc_from(&e, false), DeskPc { shown: true, away: false, quiet: false });
        assert!(!pc_from(&e, true).shown, "hidden for an hour");
        for hide in [
            crate::pets::PetEnv { fullscreen: true, ..e.clone() },
            crate::pets::PetEnv { game: true, ..e.clone() },
            crate::pets::PetEnv { locked: true, ..e.clone() },
            crate::pets::PetEnv { presenting: true, ..e.clone() },
        ] {
            assert!(!pc_from(&hide, false).shown);
        }
        for quiet in [
            crate::pets::PetEnv { dnd: true, ..e.clone() },
            crate::pets::PetEnv { meeting: true, ..e.clone() },
            crate::pets::PetEnv { battery_saver: true, ..e.clone() },
        ] {
            assert_eq!(pc_from(&quiet, false), DeskPc { shown: true, away: false, quiet: true });
        }
        assert!(pc_from(&crate::pets::PetEnv { idle_ms: AWAY_MS, ..e.clone() }, false).away);
        assert!(!pc_from(&crate::pets::PetEnv { idle_ms: AWAY_MS - 1, ..e }, false).away);
    }

    #[test]
    fn it_is_never_built_at_start_up_or_opened_by_its_label() {
        assert!(!crate::app::setup::LAZY_LABELS.contains(&LABEL));
        assert!(super::super::available() || !wanted());
    }
}
