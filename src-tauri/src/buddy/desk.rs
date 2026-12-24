//! Desk Buddy (docs/plans/lens-buddy.md, "The desktop"): the Buddy on the desktop, in a small
//! see-through window of its own. Off until the person turns it on.
//!
//! One thread runs while it is out, on the pets' window code (`pets/win.rs`): it waits for the Dock
//! and Top Bar, builds the window, lets the pointer through everywhere but the Buddy and its talk
//! box, hides it over full screen apps, games, presentations and the locked screen, moves it under
//! the pointer while the person drags it, and remembers where they left it. It never takes the
//! keyboard except while its talk box is open, and it is left out of screenshots, recordings and
//! screen sharing until the person asks for it there. Only this thread touches the window's style.

use super::keep;
use serde::Serialize;
use crate::app::fastwin::FastWin as _;
use crate::app::keyboard::{self, Borrowed};
use crate::pets::{env, win::platform, PetRect};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// The window's label (src-tauri/tauri.conf.json).
pub const LABEL: &str = "deskbuddy";
/// It was put out or away, or shown in recordings or not (`DeskNow`), by any window.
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
/// Between two steps while it is dragged.
const STEP: Duration = Duration::from_millis(8);
/// A window that couldn't be built is tried again after this long.
const BUILD_AGAIN: Duration = Duration::from_secs(30);

static RUNNING: AtomicBool = AtomicBool::new(false);
static WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static HITS: Mutex<Option<(Instant, Vec<PetRect>)>> = Mutex::new(None);
static PC: Mutex<DeskPc> = Mutex::new(DeskPc { shown: false, away: false, quiet: false });
/// Hidden until then, by "Hide for an hour". Forgotten when Lens closes.
static RESTS_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);
/// Where in the window the person holds it, in logical px, from the moment they start to drag it.
static GRAB: Mutex<Option<(f64, f64)>> = Mutex::new(None);
/// Its talk box or its menu is open.
static TYPING: AtomicBool = AtomicBool::new(false);
static KEYBOARD: Borrowed = Borrowed::new();

/// What Buddy's pages show about it on the desktop.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct DeskNow {
    /// Out, and not hidden for an hour.
    pub on: bool,
    /// Screenshots, recordings and screen sharing show it.
    pub filmed: bool,
}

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

fn now() -> DeskNow {
    let k = keep::load();
    DeskNow { on: k.desk && !resting(), filmed: k.filmed }
}

fn tell(app: &AppHandle) {
    let _ = app.emit(EVT_DESK, now());
}

type Area = (i32, i32, u32, u32);

/// The window's size on a display with this scale.
fn size_at(scale: f64) -> (i32, i32) {
    ((SIZE.0 * scale).round() as i32, (SIZE.1 * scale).round() as i32)
}

/// How much of a window of `size` at `at` is on `screen`, in px.
fn shared(at: (i32, i32), size: (i32, i32), screen: Area) -> i64 {
    let span = |v: i32, len: i32, start: i32, room: u32| i64::from((v + len).min(start + room as i32) - v.max(start)).max(0);
    span(at.0, size.0, screen.0, screen.2) * span(at.1, size.1, screen.1, screen.3)
}

/// A corner for the window that keeps all of it inside `work`.
fn inside(at: (i32, i32), size: (i32, i32), work: Area) -> (i32, i32) {
    let fit = |v: i32, start: i32, room: u32, need: i32| v.min(start + room as i32 - need).max(start);
    (fit(at.0, work.0, work.2, size.0), fit(at.1, work.1, work.3, size.1))
}

/// Where the window goes: where it was left, all of it on the display that had most of it, or the
/// bottom left corner of Lens's own display (notifications and "Needs your OK" have the bottom
/// right). `displays` holds each work area and scale.
fn spot(left: Option<[i32; 2]>, displays: &[(Area, f64)], home: usize) -> Option<(i32, i32, u32, u32)> {
    if let Some([x, y]) = left {
        let part = |(work, s): &(Area, f64)| {
            let size = size_at(*s);
            shared((x, y), size, *work) as f64 / (f64::from(size.0) * f64::from(size.1))
        };
        let there = displays.iter().map(|d| (part(d), d)).filter(|(p, _)| *p > 0.0).max_by(|a, b| a.0.total_cmp(&b.0));
        if let Some((_, (work, s))) = there {
            let size = size_at(*s);
            let (x, y) = inside((x, y), size, *work);
            return Some((x, y, size.0 as u32, size.1 as u32));
        }
    }
    let (work, s) = displays.get(home).or_else(|| displays.first())?;
    let size = size_at(*s);
    let gap = (GAP * s).round() as i32;
    let (x, y) = inside((work.0 + gap, work.1 + work.3 as i32 - size.1 - gap), size, *work);
    Some((x, y, size.0 as u32, size.1 as u32))
}

/// Where the window goes while it is held at `grab`: with that point under the pointer. `screens`
/// holds each whole display and its scale; `scale` is the window's own just now.
///
/// Windows gives a window the scale of the display most of it is on, and with another scale it has
/// another size around the pointer. Between two displays, each change could send it back to the
/// other one, over and over. So once it has the scale of the display the pointer is on, most of it
/// stays there.
fn held_at(grab: (f64, f64), scale: f64, cursor: (i32, i32), screens: &[(Area, f64)]) -> (i32, i32) {
    let size = size_at(scale);
    let plain = (cursor.0 - (grab.0 * scale).round() as i32, cursor.1 - (grab.1 * scale).round() as i32);
    let same = |s: f64| (s - scale).abs() < 0.005;
    let pointed = |((x, y, w, h), _): &&(Area, f64)| (*x..x + *w as i32).contains(&cursor.0) && (*y..y + *h as i32).contains(&cursor.1);
    let Some((here, _)) = screens.iter().find(pointed).filter(|(_, s)| same(*s)) else { return plain };
    let most = |at: (i32, i32), like: bool| screens.iter().filter(|(_, s)| same(*s) == like).map(|(area, _)| shared(at, size, *area)).max().unwrap_or(0);
    if most(plain, true) > most(plain, false) {
        return plain;
    }
    // As little as it takes, on the way to standing wholly on that display.
    let whole = inside(plain, size, *here);
    let on_the_way = |t: f64| (plain.0 + (f64::from(whole.0 - plain.0) * t).round() as i32, plain.1 + (f64::from(whole.1 - plain.1) * t).round() as i32);
    let (mut short, mut enough) = (0.0, 1.0);
    for _ in 0..12 {
        let t = (short + enough) / 2.0;
        let at = on_the_way(t);
        // A tenth to spare: Windows may count the edges a little differently.
        if shared(at, size, *here) * 10 > most(at, false) * 11 { enough = t } else { short = t }
    }
    on_the_way(enough)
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
        let built = !wanted() || run(&app);
        if let Some(w) = app.get_webview_window(LABEL) {
            let _ = w.close();
        }
        RUNNING.store(false, Ordering::SeqCst);
        // Put out again while this was winding down, or its window was closed some other way.
        std::thread::sleep(if built { Duration::from_secs(1) } else { BUILD_AGAIN });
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
    platform::capture(&win, keep::load().filmed);
    stand(app, &win);
    Some(win)
}

/// Where the person left it, or as near as the displays there are now allow.
fn stand(app: &AppHandle, win: &tauri::WebviewWindow) {
    let (list, home) = displays(app);
    if let Some((x, y, w, h)) = spot(keep::load().place, &list, home) {
        crate::app::place::place_window(win, x, y, w, h);
    }
}

/// Follows the pointer until the button is let go, and remembers where that was.
fn carry(app: &AppHandle, win: &tauri::WebviewWindow, grab: (f64, f64)) {
    let (list, _) = crate::pets::win::display_list(app);
    let screens: Vec<(Area, f64)> = list.iter().map(|d| ((d.x, d.y, d.w, d.h), d.scale)).collect();
    while env::button_down() && wanted_now() {
        if let (Some(cursor), Ok(scale)) = (env::cursor(), win.fast_scale_factor()) {
            let (x, y) = held_at(grab, scale, cursor, &screens);
            platform::move_to(win, x, y);
        }
        std::thread::sleep(STEP);
    }
    let (list, home) = displays(app);
    if let Some((x, y, _, _)) = win.fast_outer_position().ok().and_then(|p| spot(Some([p.x, p.y]), &list, home)) {
        keep::change(|k| k.place = Some([x, y]));
    }
    stand(app, win);
    let _ = app.emit_to(LABEL, EVT_DROPPED, ());
}

/// Runs while it is out. False when its window couldn't be built.
fn run(app: &AppHandle) -> bool {
    let Some(win) = build(app) else { return false };
    WAKE.register();
    TYPING.store(false, Ordering::Relaxed);
    *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let (mut shown, mut through, mut typing) = (false, true, false);
    let mut pc = DeskPc::default();
    let mut rested = resting();
    let mut screens = crate::window_store::display_version();
    let mut checked: Option<Instant> = None;
    while wanted_now() {
        if checked.is_none_or(|t| t.elapsed() >= Duration::from_secs(1)) {
            checked = Some(Instant::now());
            if app.get_webview_window(LABEL).is_none() {
                return true; // closed some other way: it comes back the next time it is put out
            }
            let rests = resting();
            if rested && !rests {
                tell(app); // the hour is over
            }
            rested = rests;
            let now = pc_from(&env::sample(), rests);
            let screens_now = crate::window_store::display_version();
            if now.shown && (!shown || screens_now != screens) {
                screens = screens_now;
                stand(app, &win);
            }
            if now.shown && !shown {
                platform::show_noactivate(&win);
            } else if !now.shown && (shown || win.fast_is_visible().unwrap_or(false)) {
                through = crate::app::place::set_click_through(&win, true) || through;
                if typing {
                    typing = false;
                    platform::activates(&win, false);
                }
                TYPING.store(false, Ordering::Relaxed);
                let _ = crate::app::place::hide_window(&win);
            }
            shown = now.shown;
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
        let asked = TYPING.load(Ordering::Relaxed);
        if asked {
            KEYBOARD.note(&win);
        }
        if asked != typing {
            typing = asked;
            if typing {
                platform::activates(&win, true);
                keyboard::take(&win);
            } else {
                KEYBOARD.give_back(&win);
                platform::activates(&win, false);
            }
        }
        let grab = GRAB.lock().unwrap_or_else(|e| e.into_inner()).take();
        if let Some(grab) = grab {
            carry(app, &win, grab);
            continue;
        }
        let (down, cursor) = (env::button_down(), env::cursor());
        let near = match (cursor, win.fast_outer_position()) {
            (Some(c), Ok(p)) => {
                let scale = win.fast_scale_factor().unwrap_or(1.0);
                let over = over((p.x, p.y), scale, c);
                // Held, it keeps the pointer until the button is up. While Lens presses something in
                // an app its clicks go through, so it can never press the Buddy by mistake.
                let take = (over && !crate::presence::pressing()) || (!through && down);
                if through == take && crate::app::place::set_click_through(&win, !take) {
                    through = !take;
                }
                let size = (SIZE.0 * scale) as i32;
                (c.0 - p.x - size / 2).abs() < size && (c.1 - p.y - size / 2).abs() < size * 2
            }
            _ => false,
        };
        std::thread::park_timeout(Duration::from_millis(if near || down { 33 } else { 150 }));
    }
    true
}

/// The switch as this run sees it: read once from the file, then kept in memory by `keep`.
fn wanted_now() -> bool {
    keep::desk_on()
}

fn over(origin: (i32, i32), scale: f64, cursor: (i32, i32)) -> bool {
    let hits = HITS.lock().unwrap_or_else(|e| e.into_inner());
    hits.as_ref().is_some_and(|(at, rects)| at.elapsed() < HIT_LIFE && rects.iter().any(|r| crate::pets::over_pet(Some(*r), origin, scale, cursor)))
}

/// The Buddy on the desktop: whether it is out, and in recordings. None where this Lens has no Buddy.
#[tauri::command]
pub(crate) fn buddy_desk() -> Option<DeskNow> {
    super::available().then(now)
}

/// Puts it out on the desktop, or away.
#[tauri::command]
pub(crate) fn buddy_desk_set(app: AppHandle, on: bool) {
    if !super::available() {
        return;
    }
    keep::change(|k| k.desk = on);
    *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = None;
    tell(&app);
    start(&app);
}

/// Shows it in screenshots, recordings and screen sharing, or keeps it out of them.
#[tauri::command]
pub(crate) fn buddy_desk_film(app: AppHandle, on: bool) {
    if !super::available() {
        return;
    }
    keep::change(|k| k.filmed = on);
    if let Some(w) = app.get_webview_window(LABEL) {
        platform::capture(&w, on);
    }
    tell(&app);
}

/// Hides it for an hour. It comes back by itself, or at once from the same switch that puts it out.
#[tauri::command]
pub(crate) fn buddy_desk_rest(app: AppHandle) {
    if !super::available() {
        return;
    }
    *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now() + REST);
    tell(&app);
    WAKE.wake();
}

/// Where the Buddy and its talk box are in the window, in px of the screen. The pointer goes through
/// everywhere else. Answers with how the PC is, for a page that has only just opened.
#[tauri::command]
pub(crate) fn buddy_desk_hit(window: tauri::WebviewWindow, rects: Vec<PetRect>) -> DeskPc {
    if window.label() == LABEL {
        let s = window.fast_scale_factor().unwrap_or(1.0);
        let rects = rects.into_iter().take(4).map(|r| PetRect { x: r.x / s, y: r.y / s, w: r.w / s, h: r.h / s }).collect();
        *HITS.lock().unwrap_or_else(|e| e.into_inner()) = Some((Instant::now(), rects));
    }
    *PC.lock().unwrap_or_else(|e| e.into_inner())
}

/// The person started to drag it, holding it at this point of the window, in px of the screen.
/// It says when they let go (`EVT_DROPPED`).
#[tauri::command]
pub(crate) fn buddy_desk_drag(window: tauri::WebviewWindow, x: f64, y: f64) {
    if window.label() == LABEL {
        let s = window.fast_scale_factor().unwrap_or(1.0);
        *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = Some(((x / s).clamp(0.0, SIZE.0), (y / s).clamp(0.0, SIZE.1)));
        WAKE.wake();
    }
}

/// Its talk box opened, so it takes the keyboard, or closed, so the app that had it gets it back.
#[tauri::command]
pub(crate) fn buddy_desk_typing(window: tauri::WebviewWindow, on: bool) {
    if window.label() == LABEL {
        TYPING.store(on, Ordering::Relaxed);
        WAKE.wake();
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
        assert_eq!(spot(Some([-80, 700]), &[ONE], 0).map(|s| (s.0, s.1)), Some((0, 600)));
        assert_eq!(spot(Some([500, -400]), &[ONE, TWO], 1).map(|s| (s.0, s.1)), Some((500, 0)), "let go above the screen, it stays at the top of it");
        assert_eq!(spot(Some([1900, 100]), &[ONE, TWO], 0), Some((1920, 100, 450, 660)), "most of it was on the other one");
        assert_eq!(spot(Some([3000, 100]), &[ONE], 0).map(|s| (s.0, s.1)), Some((12, 588)), "that display is gone");
    }

    /// Windows' part of a drag: a window takes the scale of the display most of it is on.
    fn follow(grab: (f64, f64), path: impl Iterator<Item = (i32, i32)>, screens: &[(Area, f64)], from: f64) -> (Vec<f64>, (i32, i32)) {
        let (mut scales, mut at) = (vec![from], (0, 0));
        for cursor in path {
            for _ in 0..3 {
                let scale = *scales.last().unwrap();
                at = held_at(grab, scale, cursor, screens);
                let on = screens.iter().max_by_key(|(area, _)| shared(at, size_at(scale), *area)).unwrap().1;
                if on != scale {
                    scales.push(on);
                }
            }
        }
        (scales, at)
    }

    #[test]
    fn dragged_it_stays_under_the_pointer_and_changes_size_once_between_displays() {
        assert_eq!(held_at((150.0, 300.0), 1.0, (900, 700), &[ONE, TWO]), (750, 400));
        assert_eq!(held_at((150.0, 300.0), 1.5, (3000, 700), &[ONE, TWO]), (3000 - 225, 700 - 450));
        assert_eq!(held_at((150.0, 430.0), 1.0, (900, 5), &[ONE, TWO]), (750, -425), "it may leave the screen while it is held");
        let small: (Area, f64) = ((0, 0, 1920, 1080), 1.0);
        for (a, b) in [(1.0, 1.5), (1.5, 1.0), (1.0, 2.25), (1.25, 1.0)] {
            // Side by side with the lower one's foot higher, and one above the other.
            for (one, two, down) in [(small.0, (1920, -200, 2560, 1440), false), (small.0, (300, 1080, 2560, 1440), true)] {
                let screens = [(one, a), (two, b)];
                for grab in (0..=6).flat_map(|x| (0..=8).map(move |y| (f64::from(x) * 50.0, f64::from(y) * 55.0))) {
                    let path = |back: bool| (0..=300).map(move |i| if back { 300 - i } else { i }).map(move |i| if down { (900, 330 + i * 5) } else { (1170 + i * 5, 600) });
                    let (there, at) = follow(grab, path(false), &screens, a);
                    assert_eq!(there, [a, b], "{grab:?} {a} to {b}");
                    let end = path(false).last().unwrap();
                    assert_eq!(at, held_at(grab, b, end, &[(two, b)]), "well inside, exactly where it is held");
                    assert_eq!(follow(grab, path(true), &screens, b).0, [b, a], "{grab:?} back from {b} to {a}");
                }
            }
        }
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
