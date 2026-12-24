//! Desk Buddy (docs/plans/lens-buddy.md, "The desktop"): the Buddy on the desktop, in a small
//! see-through window of its own. Off until the person turns it on.
//!
//! One thread runs while it is out, on the pets' window code (`pets/win.rs`): it waits for the Dock
//! and Top Bar, builds the window, lets the pointer through everywhere but the Buddy and its talk
//! box, hides it over full screen apps, games, presentations and the locked screen, moves it under
//! the pointer while the person drags it, and remembers where they left it. It never takes the
//! keyboard except while its talk box is open, and it is left out of screenshots, recordings and
//! screen sharing until the person asks for it there. Only this thread touches the window's style.

use super::edge::{self, Side};
use super::keep;
use serde::Serialize;
use crate::app::fastwin::FastWin as _;
use crate::app::keyboard::{self, Borrowed};
use crate::pets::{env, win::platform, Display, PetRect, ScreenRect};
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
/// The pointer went off it, or it moved from under the pointer.
const EVT_LEFT: &str = "lens://buddy/desk-left";
/// The window's size in logical px, as tauri.conf.json has it.
pub(super) const SIZE: (f64, f64) = (300.0, 440.0);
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
/// Let go off the screen, it takes this long to where it stands.
const GLIDE: Duration = Duration::from_millis(220);
/// A window that couldn't be built is tried again after this long.
const BUILD_AGAIN: Duration = Duration::from_secs(30);

static RUNNING: AtomicBool = AtomicBool::new(false);
static WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static HITS: Mutex<Option<(Instant, Vec<PetRect>)>> = Mutex::new(None);
static PC: Mutex<DeskPc> = Mutex::new(DeskPc { shown: false, away: false, quiet: false, side: None });
/// Hidden until then, by "Hide for an hour". Forgotten when Lens closes.
static RESTS_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);
/// The person holds it, from the moment they start to drag it.
static GRAB: Mutex<Option<Grab>> = Mutex::new(None);
/// Its talk box or its menu is open.
static TYPING: AtomicBool = AtomicBool::new(false);
static KEYBOARD: Borrowed = Borrowed::new();
/// It was asked to go somewhere else (`buddy_desk_peek`).
static SENT: AtomicBool = AtomicBool::new(false);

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
    /// The edge of the screen it peeks out from.
    pub side: Option<Side>,
}

/// Where in its window it is held, in logical px: at first, and once its page has the figure back in
/// the middle of the window, when it was picked up while it peeked out from an edge.
#[derive(Clone, Copy)]
struct Grab {
    from: (f64, f64),
    to: (f64, f64),
}

impl Grab {
    fn now(&self, held: Duration, calm: bool) -> (f64, f64) {
        let left = if calm { 0.0 } else { slowing(held) };
        (self.to.0 + (self.from.0 - self.to.0) * left, self.to.1 + (self.from.1 - self.to.1) * left)
    }
}

/// How much of the way is left after `t`, slowing into its place (deskBuddy.css has the same curve).
fn slowing(t: Duration) -> f64 {
    (1.0 - t.as_secs_f64() / GLIDE.as_secs_f64()).clamp(0.0, 1.0).powi(3)
}

fn pc_from(e: &crate::pets::PetEnv, resting: bool) -> DeskPc {
    DeskPc {
        shown: !e.fullscreen && !e.game && !e.locked && !e.presenting && !resting,
        away: e.idle_ms >= AWAY_MS,
        quiet: e.dnd || e.meeting || e.battery_saver,
        side: None,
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

pub(super) type Area = (i32, i32, u32, u32);

/// The window's size on a display with this scale.
pub(super) fn size_at(scale: f64) -> (i32, i32) {
    ((SIZE.0 * scale).round() as i32, (SIZE.1 * scale).round() as i32)
}

/// How much of a window of `size` at `at` is on `screen`, in px.
pub(super) fn shared(at: (i32, i32), size: (i32, i32), screen: Area) -> i64 {
    let span = |v: i32, len: i32, start: i32, room: u32| i64::from((v + len).min(start + room as i32) - v.max(start)).max(0);
    span(at.0, size.0, screen.0, screen.2) * span(at.1, size.1, screen.1, screen.3)
}

/// A corner for the window that keeps all of it inside `work`.
pub(super) fn inside(at: (i32, i32), size: (i32, i32), work: Area) -> (i32, i32) {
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

/// Everything it can stand by: the displays, which of them is Lens's own, and the Dock.
struct Room {
    displays: Vec<Display>,
    home: usize,
    dock: Option<ScreenRect>,
}

impl Room {
    fn now(app: &AppHandle) -> Self {
        let (displays, home) = crate::pets::win::display_list(app);
        Room { displays, home, dock: crate::pets::win::dock_pill(app) }
    }

    /// Where its window goes, left at `place` peeking out from `side`, and the edge it does peek from.
    fn stand(&self, place: Option<[i32; 2]>, side: Option<Side>) -> Option<((i32, i32, u32, u32), Option<Side>)> {
        let works: Vec<(Area, f64)> = self.displays.iter().map(|d| (d.work, d.scale)).collect();
        let (x, y, w, h) = spot(place, &works, self.home)?;
        let there = side.zip(edge::display_of((x, y), &self.displays)).and_then(|(s, d)| edge::stands(s, (x, y), d, &self.displays, self.dock));
        Some(match there {
            Some((x, y)) => ((x, y, w, h), side),
            None => ((x, y, w, h), None),
        })
    }

    /// Let go at `at`: where it stays, and the edge it was pushed behind.
    fn left(&self, at: (i32, i32), cursor: Option<(i32, i32)>) -> Option<([i32; 2], Option<Side>)> {
        let edge = edge::display_of(at, &self.displays).and_then(|d| edge::tucked(at, cursor, d, &self.displays, self.dock));
        if let Some((side, (x, y))) = edge {
            return Some(([x, y], Some(side)));
        }
        self.stand(Some([at.0, at.1]), None).map(|((x, y, ..), _)| ([x, y], None))
    }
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
    Some(win)
}

/// Where it stands: its window's corner, and the edge it peeks out from.
#[derive(Default)]
struct Stands {
    at: (i32, i32),
    side: Option<Side>,
    /// The corner and the edge the person left it at, whether or not there is room for that now.
    left: (Option<[i32; 2]>, Option<Side>),
}

impl Stands {
    /// Where the person left it, or as near as there is room for now.
    fn there(app: &AppHandle, win: &tauri::WebviewWindow, slide: bool) -> Self {
        let k = keep::load();
        let left = (k.place, k.side);
        let Some(((x, y, w, h), side)) = Room::now(app).stand(k.place, k.side) else { return Stands { left, ..Stands::default() } };
        if slide {
            glide(win, (x, y));
        }
        crate::app::place::place_window(win, x, y, w, h);
        Stands { at: (x, y), side, left }
    }

    /// The Dock it peeks over grew, shrank or went away.
    fn moved(&self, app: &AppHandle) -> bool {
        self.left.1.is_some() && Room::now(app).stand(self.left.0, self.left.1).is_some_and(|((x, y, ..), side)| (x, y) != self.at || side != self.side)
    }
}

fn glide(win: &tauri::WebviewWindow, to: (i32, i32)) {
    let Ok(from) = win.fast_outer_position() else { return };
    let began = Instant::now();
    while (from.x, from.y) != to && began.elapsed() < GLIDE {
        let left = slowing(began.elapsed());
        let step = |from: i32, to: i32| to + (f64::from(from - to) * left).round() as i32;
        platform::move_to(win, step(from.x, to.0), step(from.y, to.1));
        std::thread::sleep(STEP);
    }
}

/// Follows the pointer until the button is let go, and remembers where that was. `calm`: Windows'
/// animations are off.
fn carry(app: &AppHandle, win: &tauri::WebviewWindow, grab: Grab, calm: bool) -> Stands {
    let (list, _) = crate::pets::win::display_list(app);
    let screens: Vec<(Area, f64)> = list.iter().map(|d| ((d.x, d.y, d.w, d.h), d.scale)).collect();
    let began = Instant::now();
    while env::button_down() && wanted_now() {
        if let (Some(cursor), Ok(scale)) = (env::cursor(), win.fast_scale_factor()) {
            let (x, y) = held_at(grab.now(began.elapsed(), calm), scale, cursor, &screens);
            platform::move_to(win, x, y);
        }
        std::thread::sleep(STEP);
    }
    let left = win.fast_outer_position().ok().and_then(|p| Room::now(app).left((p.x, p.y), env::cursor()));
    if let Some((place, side)) = left {
        keep::change(|k| (k.place, k.side) = (Some(place), side));
        // Told first, its page tucks it in while the window slides to the edge.
        say(app, |pc| pc.side = side);
    }
    let _ = app.emit_to(LABEL, EVT_DROPPED, ());
    Stands::there(app, win, !calm)
}

/// Tells its page how the PC is, when that changed.
fn say(app: &AppHandle, change: impl FnOnce(&mut DeskPc)) {
    let now = {
        let mut pc = PC.lock().unwrap_or_else(|e| e.into_inner());
        let was = *pc;
        change(&mut pc);
        if *pc == was {
            return;
        }
        *pc
    };
    let _ = app.emit_to(LABEL, EVT_PC, now);
}

/// Runs while it is out. False when its window couldn't be built.
fn run(app: &AppHandle) -> bool {
    let Some(win) = build(app) else { return false };
    WAKE.register();
    TYPING.store(false, Ordering::Relaxed);
    *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let (mut shown, mut through, mut typing) = (false, true, false);
    let mut stands = Stands::there(app, &win, false);
    let mut calm = false;
    let mut rested = resting();
    let mut screens = crate::window_store::display_version();
    let mut checked: Option<Instant> = None;
    while wanted_now() {
        let sent = SENT.swap(false, Ordering::Relaxed);
        if sent || checked.is_none_or(|t| t.elapsed() >= Duration::from_secs(1)) {
            checked = Some(Instant::now());
            if app.get_webview_window(LABEL).is_none() {
                return true; // closed some other way: it comes back the next time it is put out
            }
            let rests = resting();
            if rested && !rests {
                tell(app); // the hour is over
            }
            rested = rests;
            let mut pc = env::sample();
            pc.meeting &= !super::sense::hears();
            calm = pc.reduced_motion;
            let now = pc_from(&pc, rests);
            let screens_now = crate::window_store::display_version();
            if sent || (now.shown && (!shown || screens_now != screens || stands.moved(app))) {
                screens = screens_now;
                stands = Stands::there(app, &win, sent && shown && !calm);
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
            say(app, |pc| *pc = DeskPc { side: stands.side, ..now });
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
            stands = carry(app, &win, grab, calm);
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
                    if through {
                        let _ = app.emit_to(LABEL, EVT_LEFT, ());
                    }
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

/// The person started to drag it, holding it at this point of the window, in px of the screen, with
/// the figure `off` from its usual place there. It says when they let go (`EVT_DROPPED`).
#[tauri::command]
pub(crate) fn buddy_desk_drag(window: tauri::WebviewWindow, x: f64, y: f64, off: (f64, f64)) {
    if window.label() == LABEL {
        let s = window.fast_scale_factor().unwrap_or(1.0);
        let within = |x: f64, y: f64| ((x / s).clamp(0.0, SIZE.0), (y / s).clamp(0.0, SIZE.1));
        *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = Some(Grab { from: within(x, y), to: within(x - off.0, y - off.1) });
        WAKE.wake();
    }
}

/// The person asked it to peek out from an edge of the screen it is on, or to come out into the open
/// again. Put away, it is put out for that. False when it can't there, and when it was out already.
#[tauri::command(async)]
pub(crate) fn buddy_desk_peek(app: AppHandle, side: Option<Side>) -> bool {
    if !super::available() {
        return false;
    }
    let (room, kept) = (Room::now(&app), keep::load());
    let there = || app.get_webview_window(LABEL).filter(|_| kept.desk).and_then(|w| w.fast_outer_position().ok()).map(|p| (p.x, p.y));
    let Some(at) = there().or_else(|| room.stand(kept.place, None).map(|((x, y, ..), _)| (x, y))) else { return false };
    let place = match side {
        Some(s) => edge::display_of(at, &room.displays).and_then(|d| edge::sent(s, at, d, &room.displays, room.dock)),
        None => kept.side.map(|_| at),
    };
    let Some((x, y)) = place else { return false };
    keep::change(|k| (k.place, k.side, k.desk) = (Some([x, y]), side, k.desk || side.is_some()));
    if side.is_some() {
        *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = None;
        tell(&app);
    }
    SENT.store(true, Ordering::Relaxed);
    start(&app);
    true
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
    fn picked_up_at_the_edge_it_comes_to_the_middle_of_its_window_under_the_pointer() {
        let g = Grab { from: (20.0, 330.0), to: (156.0, 330.0) };
        assert_eq!(g.now(Duration::ZERO, false), (20.0, 330.0));
        assert!(g.now(GLIDE / 2, false).0 > 130.0, "most of the way at once, then slower");
        assert_eq!(g.now(GLIDE, false), (156.0, 330.0));
        assert_eq!(g.now(Duration::ZERO, true), (156.0, 330.0), "with Windows' animations off it is there at once");
    }

    #[test]
    fn left_behind_an_edge_it_comes_out_when_that_edge_is_gone() {
        let home = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
        let room = |dock| Room { displays: vec![home], home: 0, dock };
        let dock = Some((560, 1006, 1360, 1070));
        let (place, side) = room(dock).left((800, 640), None).unwrap();
        assert_eq!((place, side), ([800, 566], Some(Side::Bottom)));
        assert_eq!(room(dock).stand(Some(place), side), Some(((800, 566, 300, 440), Some(Side::Bottom))));
        assert_eq!(room(Some((900, 1006, 1000, 1070))).stand(Some(place), side), Some(((800, 560, 300, 440), None)), "the Dock is too small for it now");
        assert_eq!(room(None).stand(Some(place), side), Some(((800, 560, 300, 440), None)));
        assert_eq!(room(dock).left((700, 200), None), Some(([700, 200], None)));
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
        assert_eq!(pc_from(&e, false), DeskPc { shown: true, away: false, quiet: false, side: None });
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
            assert_eq!(pc_from(&quiet, false), DeskPc { shown: true, away: false, quiet: true, side: None });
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
