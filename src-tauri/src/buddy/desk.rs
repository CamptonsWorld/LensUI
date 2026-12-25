//! Desk Buddy (docs/plans/lens-buddy.md, "The desktop"): the Buddy on the desktop, in a small
//! see-through window of its own. Off until the person turns it on.
//!
//! One thread runs while it is out, on the pets' window code (`pets/win.rs`): it waits for the Dock
//! and Top Bar, builds the window, lets the pointer through everywhere but the Buddy and its talk
//! box, hides it over full screen apps, games, presentations and the locked screen, moves it under
//! the pointer while the person drags it, takes it where it was asked to go (desk/going.rs), and
//! remembers where it was left. It never takes the
//! keyboard except while its talk box is open, and it is left out of screenshots, recordings and
//! screen sharing until the person asks for it there. Only this thread touches the window's style.

use super::edge::{self, inside, shared, size_at, Area, Lines, Room, Side, Spot, LINES, SIZES};
use super::goal::GAP;
use super::keep;
use serde::{Deserialize, Serialize};
use crate::app::fastwin::FastWin as _;
use crate::app::keyboard::{self, Borrowed};
use crate::pets::{env, win::platform, PetRect};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

pub mod going;

/// The window's label (src-tauri/tauri.conf.json).
pub const LABEL: &str = "deskbuddy";
/// Its window is called this (tauri.conf.json), by which Lens tells it from its other windows.
pub const TITLE: &str = "Lens Buddy on the desktop";
/// It was put out or away, or shown in recordings or not (`DeskNow`), by any window.
const EVT_DESK: &str = "lens://buddy/desk";
/// How the PC is (`DeskPc`), sent to its own window when that changes.
const EVT_PC: &str = "lens://buddy/desk-pc";
/// The person let go of it after dragging it, sent to its own window.
const EVT_DROPPED: &str = "lens://buddy/desk-dropped";
/// Whether the pointer is on it. Its page can't tell by itself: a pointer thrown to the edge where it
/// peeks out is still by the time its window takes the pointer, and the window can leave from under one.
const EVT_OVER: &str = "lens://buddy/desk-over";
/// The page says where the Buddy is at least once a second. Older than this, it takes no pointer.
const HIT_LIFE: Duration = Duration::from_secs(3);
const READY_LIMIT: Duration = Duration::from_secs(90);
/// Nobody has touched the PC for this long: it falls asleep.
const AWAY_MS: u64 = 5 * 60_000;
/// And for this long: its sign that says they are away comes down when they touch it again.
const IDLE_MS: u64 = 2 * 60_000;
/// "Hide for an hour".
const REST: Duration = Duration::from_secs(60 * 60);
/// Between two steps while it is dragged.
const STEP: Duration = Duration::from_millis(8);
/// Let go off the screen, it takes this long to where it stands.
const GLIDE: Duration = Duration::from_millis(220);
/// Its page has this long to fade the figure out before the window changes size, and back in after.
const FADE: Duration = Duration::from_millis(110);
/// A window that couldn't be built is tried again after this long.
const BUILD_AGAIN: Duration = Duration::from_secs(30);

static RUNNING: AtomicBool = AtomicBool::new(false);
static WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static HITS: Mutex<Option<(Instant, Vec<PetRect>)>> = Mutex::new(None);
static PC: Mutex<DeskPc> = Mutex::new(DeskPc { shown: false, away: false, idle: false, quiet: false, side: None, big: 1.0, sizing: false, under: false });
/// Hidden until then, by "Hide for an hour". Forgotten when Lens closes.
static RESTS_UNTIL: Mutex<Option<Instant>> = Mutex::new(None);
/// The person holds it, from the moment they start to drag it.
static GRAB: Mutex<Option<Grab>> = Mutex::new(None);
/// Its talk box or its menu is open.
static TYPING: AtomicBool = AtomicBool::new(false);
static KEYBOARD: Borrowed = Borrowed::new();
/// It was put somewhere else, or is to be another size.
static SENT: AtomicBool = AtomicBool::new(false);
/// The Dock slid away or came back: look at once whether that moves it.
static LOOK: AtomicBool = AtomicBool::new(false);
/// Its body, as its page last said.
static BODY: Mutex<Body> = Mutex::new(Body { lines: LINES, sits: false });

/// What Buddy's pages show about it on the desktop.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct DeskNow {
    /// Out, and not hidden for an hour.
    pub on: bool,
    /// Screenshots, recordings and screen sharing show it.
    pub filmed: bool,
    /// How big the person has it, 1 as it first comes out.
    pub big: f64,
    /// It comes along with the pointer.
    pub follows: bool,
}

/// What its page knows about the body it has now.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
pub struct Body {
    #[serde(flatten)]
    pub lines: Lines,
    /// It sits on the floor, and gets up before it goes anywhere.
    pub sits: bool,
}

/// How the PC is, as far as the Buddy on the desktop needs to know.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct DeskPc {
    /// It is on screen, not hidden for something full screen.
    pub shown: bool,
    /// Nobody has touched the PC for a while.
    pub away: bool,
    /// Nor for a shorter while: long enough to have left it, too short to fall asleep.
    pub idle: bool,
    /// Do Not Disturb, a meeting or Battery saver: it keeps still.
    pub quiet: bool,
    /// The edge of the screen it peeks out from, or the Dock while it sits on that.
    pub side: Option<Side>,
    /// How big its window has room for: as the person has it, or less on a small screen.
    pub big: f64,
    /// Its window is about to be another size: the figure is out of sight until it is.
    pub sizing: bool,
    /// Its bubble and its talk box open under it: over its head there is no room, or what it shows somebody.
    pub under: bool,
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
        idle: e.idle_ms >= IDLE_MS,
        quiet: e.dnd || e.meeting || e.battery_saver,
        side: None,
        big: 1.0,
        sizing: false,
        under: false,
    }
}

fn resting() -> bool {
    RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()).is_some_and(|t| Instant::now() < t)
}

/// Out of sight behind something full screen, or on a locked PC.
pub(super) fn covered() -> bool {
    !pc_from(&env::sample(), false).shown
}

fn now() -> DeskNow {
    let k = keep::load();
    let on = k.desk && !resting();
    DeskNow { on, filmed: k.filmed, big: k.big(), follows: on && going::follows() }
}

fn tell(app: &AppHandle) {
    let _ = app.emit(EVT_DESK, now());
}

/// Where the window goes while it is held at `grab`: with that point under the pointer. `screens`
/// holds each whole display and its scale; `scale` is the window's own just now.
///
/// Windows gives a window the scale of the display most of it is on, and with another scale it has
/// another size around the pointer. Between two displays, each change could send it back to the
/// other one, over and over. So once it has the scale of the display the pointer is on, most of it
/// stays there.
fn held_at(grab: (f64, f64), scale: f64, big: f64, cursor: (i32, i32), screens: &[(Area, f64)]) -> (i32, i32) {
    let size = size_at(scale, big);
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

/// How much larger than a px of its page one of the screen is. Windows' text size makes a page's own larger too.
fn scale_of(win: &tauri::WebviewWindow) -> f64 {
    win.fast_scale_factor().unwrap_or(1.0) * crate::syssettings::text_zoom()
}

fn screens(app: &AppHandle) -> (Vec<crate::pets::Display>, usize) {
    let (mut displays, home) = crate::pets::win::display_list(app);
    let zoom = crate::syssettings::text_zoom();
    displays.iter_mut().for_each(|d| d.scale *= zoom);
    (displays, home)
}

fn corner(win: &tauri::WebviewWindow) -> Option<(i32, i32)> {
    win.fast_outer_position().ok().map(|p| (p.x, p.y))
}

impl Room {
    fn now(app: &AppHandle) -> Self {
        let (displays, home) = screens(app);
        let lines = BODY.lock().unwrap_or_else(|e| e.into_inner()).lines;
        Room { displays, home, dock: crate::pets::win::dock_pill(app), away: !crate::pets::lab::dock_is_shown(), big: keep::big(), lines }
    }

    /// Let go at `at`: where it stays, and the edge it was pushed behind.
    fn left(&self, at: (i32, i32), cursor: Option<(i32, i32)>) -> Option<([i32; 2], Option<Side>)> {
        if let Some((side, (x, y))) = self.tucked(at, cursor) {
            return Some(([x, y], Some(side)));
        }
        self.stand(Some([at.0, at.1]), None, GAP).map(|s| ([s.at.0, s.at.1], None))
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

/// Where it stands.
struct Stands {
    spot: Option<Spot>,
    /// The corner and the edge the person left it at, whether or not there is room for that now.
    left: (Option<[i32; 2]>, Option<Side>),
}

impl Stands {
    /// Where the person left it, beside what it shows them, or as near to that as there is room for now. `calm`: Windows'
    /// animations are off, or nobody can see it.
    fn there(app: &AppHandle, win: &tauri::WebviewWindow, calm: bool) -> Self {
        let k = keep::load();
        let left = (k.place, k.side);
        let spot = going::spot_now(&Room::now(app), left);
        if let Some(Spot { at, size, big, under, .. }) = spot {
            let sizes = PC.lock().unwrap_or_else(|e| e.into_inner()).big != big;
            if sizes && !calm {
                say(app, |pc| pc.sizing = true);
                std::thread::sleep(FADE);
            } else if !calm {
                if under {
                    longer(win, size);
                }
                glide(win, at);
            }
            if !under {
                say(app, |pc| pc.under = false);
            }
            crate::app::place::place_window(win, at.0, at.1, size.0 as u32, size.1 as u32);
            say(app, |pc| (pc.big, pc.sizing, pc.under) = (big, false, under));
        }
        let stands = Stands { spot, left };
        stands.over_the_dock(app, win);
        stands
    }

    /// Sitting on the Dock its legs are before it, so its window has to be.
    fn over_the_dock(&self, app: &AppHandle, win: &tauri::WebviewWindow) {
        if let Some(dock) = app.get_webview_window("dock").filter(|_| self.side() == Some(Side::Dock)) {
            platform::above(win, &dock);
        }
    }

    fn side(&self) -> Option<Side> {
        self.spot.and_then(|s| s.side)
    }

    fn big(&self) -> f64 {
        self.spot.map_or(1.0, |s| s.big)
    }

    /// What it stands on, sits on or peeks over is somewhere else: the Dock grew, shrank, slid away or came back.
    fn moved(&self, app: &AppHandle) -> bool {
        going::spot_now(&Room::now(app), self.left) != self.spot
    }
}

/// Makes its window as long as it needs to be to talk under its feet. It grows at its foot, where nothing of it is yet.
fn longer(win: &tauri::WebviewWindow, size: (i32, i32)) {
    if win.fast_outer_size().is_ok_and(|s| (s.width as i32, s.height as i32) != size) {
        if let Some((x, y)) = corner(win) {
            crate::app::place::place_window(win, x, y, size.0 as u32, size.1 as u32);
        }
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
fn carry(app: &AppHandle, win: &tauri::WebviewWindow, grab: Grab, big: f64, calm: bool) -> Stands {
    going::follow(app, false);
    going::stays_here();
    say(app, |pc| pc.under = false);
    let screens: Vec<(Area, f64)> = screens(app).0.iter().map(|d| ((d.x, d.y, d.w, d.h), d.scale)).collect();
    let began = Instant::now();
    while env::button_down() && wanted_now() {
        if let Some(cursor) = env::cursor() {
            let (x, y) = held_at(grab.now(began.elapsed(), calm), scale_of(win), big, cursor, &screens);
            platform::move_to(win, x, y);
        }
        std::thread::sleep(STEP);
    }
    let left = corner(win).and_then(|at| Room::now(app).left(at, env::cursor()));
    if let Some((place, side)) = left {
        keep::change(|k| (k.place, k.side) = (Some(place), side));
        // Told first, its page tucks it in while the window slides to the edge.
        say(app, |pc| pc.side = side);
    }
    let _ = app.emit_to(LABEL, EVT_DROPPED, ());
    Stands::there(app, win, calm)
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

/// Lets clicks through its window to what is behind it, or not, and tells its page.
fn lets_through(app: &AppHandle, win: &tauri::WebviewWindow, through: bool) -> bool {
    let done = crate::app::place::set_click_through(win, through);
    if done {
        let _ = app.emit_to(LABEL, EVT_OVER, !through);
    }
    done
}

/// What its window takes.
struct Touch {
    /// The pointer goes through to what is behind it.
    through: bool,
    /// It has the keyboard, for its talk box or its menu.
    typing: bool,
}

impl Touch {
    /// Takes the keyboard once its talk box or its menu is open, and gives it back after that.
    fn keys(&mut self, win: &tauri::WebviewWindow) {
        let asked = TYPING.load(Ordering::Relaxed);
        if asked {
            KEYBOARD.note(win);
        }
        if asked != self.typing {
            self.typing = asked;
            if asked {
                platform::activates(win, true);
                keyboard::take(win);
            } else {
                KEYBOARD.give_back(win);
                platform::activates(win, false);
            }
        }
    }

    /// Takes the pointer on the Buddy and lets it through everywhere else. Whether it is anywhere near.
    fn pointer(&mut self, app: &AppHandle, win: &tauri::WebviewWindow, big: f64) -> bool {
        let (Some(c), Some(at)) = (env::cursor(), corner(win)) else { return false };
        let scale = scale_of(win);
        // Held, it keeps the pointer until the button is up. While Lens presses something in an app its clicks go
        // through, so it can never press the Buddy by mistake.
        let take = (over(at, scale, c) && !crate::presence::pressing()) || (!self.through && env::button_down());
        if self.through == take && lets_through(app, win, !take) {
            self.through = !take;
        }
        let (w, h) = size_at(scale, big);
        (c.0 - at.0 - w / 2).abs() < w && (c.1 - at.1 - h / 2).abs() < h
    }

    /// It goes out of sight.
    fn let_go(&mut self, app: &AppHandle, win: &tauri::WebviewWindow) {
        self.through = lets_through(app, win, true) || self.through;
        if self.typing {
            self.typing = false;
            platform::activates(win, false);
        }
        TYPING.store(false, Ordering::Relaxed);
    }
}

/// Runs while it is out. False when its window couldn't be built.
fn run(app: &AppHandle) -> bool {
    let Some(win) = build(app) else { return false };
    WAKE.register();
    TYPING.store(false, Ordering::Relaxed);
    *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = None;
    *HITS.lock().unwrap_or_else(|e| e.into_inner()) = None;
    let (mut shown, mut touch, mut trail) = (false, Touch { through: true, typing: false }, going::Trail::default());
    let mut stands = Stands::there(app, &win, true);
    let (mut calm, mut quiet) = (false, false);
    let mut rested = resting();
    let mut screens = crate::window_store::display_version();
    let mut checked: Option<Instant> = None;
    while wanted_now() {
        let (sent, look) = (SENT.swap(false, Ordering::Relaxed), LOOK.swap(false, Ordering::Relaxed));
        if sent || look || checked.is_none_or(|t| t.elapsed() >= Duration::from_secs(1)) {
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
            let now = pc_from(&pc, rests);
            (calm, quiet) = (pc.reduced_motion, now.quiet);
            let screens_now = crate::window_store::display_version();
            if sent || (now.shown && (!shown || screens_now != screens || stands.moved(app))) {
                screens = screens_now;
                stands = Stands::there(app, &win, !shown || !now.shown || calm);
            }
            stands.over_the_dock(app, &win);
            if now.shown && !shown {
                platform::show_noactivate(&win);
            } else if !now.shown && (shown || win.fast_is_visible().unwrap_or(false)) {
                touch.let_go(app, &win);
                going::ends(app);
                let _ = crate::app::place::hide_window(&win);
            }
            shown = now.shown;
            say(app, |pc| *pc = DeskPc { side: stands.side(), big: pc.big, sizing: false, under: pc.under, ..now });
        }
        if !shown {
            std::thread::park_timeout(Duration::from_secs(1));
            continue;
        }
        touch.keys(&win);
        let grab = GRAB.lock().unwrap_or_else(|e| e.into_inner()).take();
        if let Some(grab) = grab {
            stands = carry(app, &win, grab, stands.big(), calm);
            continue;
        }
        if let Some(to) = going::due(app, &win, &mut trail, quiet) {
            if let Some(there) = going::go(app, &win, &stands, &mut touch, to, calm) {
                stands = there;
            }
            continue;
        }
        let near = touch.pointer(app, &win, stands.big()) || env::button_down();
        std::thread::park_timeout(Duration::from_millis(if near { 33 } else { 150 }));
    }
    going::ends(app);
    true
}

/// The Dock slid away or came back. Whoever is on it goes along.
pub(crate) fn look() {
    LOOK.store(true, Ordering::Relaxed);
    WAKE.wake();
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

/// A backup put its settings back: it comes out, goes away or changes size as they say.
pub(super) fn restored(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        platform::capture(&w, keep::load().filmed);
    }
    tell(app);
    SENT.store(true, Ordering::Relaxed);
    start(app);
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

/// Its bubble and its talk box, its head and trunk, two pieces of each arm and leg, and what it holds.
const PLACES: usize = 14;

/// Where the Buddy and its talk box are in the window, in px of the screen, and what its body is like. The
/// pointer goes through everywhere else. Answers with how the PC is, for a page that has only just opened.
#[tauri::command]
pub(crate) fn buddy_desk_hit(window: tauri::WebviewWindow, rects: Vec<PetRect>, body: Option<Body>) -> DeskPc {
    if window.label() == LABEL {
        if let Some(body) = body.filter(|b| b.lines.fine()) {
            *BODY.lock().unwrap_or_else(|e| e.into_inner()) = body;
        }
        let s = scale_of(&window);
        let rects = rects.into_iter().take(PLACES).map(|r| PetRect { x: r.x / s, y: r.y / s, w: r.w / s, h: r.h / s }).collect();
        *HITS.lock().unwrap_or_else(|e| e.into_inner()) = Some((Instant::now(), rects));
    }
    *PC.lock().unwrap_or_else(|e| e.into_inner())
}

/// The person started to drag it, holding it at this point of the window, in px of the screen, with
/// the figure `off` from its usual place there. It says when they let go (`EVT_DROPPED`).
#[tauri::command]
pub(crate) fn buddy_desk_drag(window: tauri::WebviewWindow, x: f64, y: f64, off: (f64, f64)) {
    if window.label() == LABEL {
        let s = scale_of(&window);
        let (w, h) = edge::window(PC.lock().unwrap_or_else(|e| e.into_inner()).big);
        let within = |x: f64, y: f64| ((x / s).clamp(0.0, w), (y / s).clamp(0.0, h));
        *GRAB.lock().unwrap_or_else(|e| e.into_inner()) = Some(Grab { from: within(x, y), to: within(x - off.0, y - off.1) });
        WAKE.wake();
    }
}

/// Where its window is, or was, with the edge it is at, and whether anyone can see it there.
fn stood(app: &AppHandle, room: &Room) -> Option<(super::goal::Now, bool)> {
    let (kept, pc) = (keep::load(), *PC.lock().unwrap_or_else(|e| e.into_inner()));
    let out = kept.desk && !resting() && RUNNING.load(Ordering::SeqCst);
    match app.get_webview_window(LABEL).filter(|_| out).and_then(|w| corner(&w)) {
        Some(at) => Some((super::goal::Now { at, side: pc.side }, pc.shown)),
        None => room.stand(kept.place, None, GAP).map(|s| (super::goal::Now { at: s.at, side: None }, false)),
    }
}

/// The person asked it to peek out from an edge of the screen it is on, or to come out into the open
/// again. Put away, it is put out for that. False when it can't there, and when it was out already.
#[tauri::command(async)]
pub(crate) fn buddy_desk_peek(app: AppHandle, side: Option<Side>) -> bool {
    if !super::available() {
        return false;
    }
    going::follow(&app, false);
    let room = Room::now(&app);
    let Some((now, seen)) = stood(&app, &room) else { return false };
    let place = match side {
        Some(s) => room.sent(s, now.at),
        None => now.side.map(|_| now.at),
    };
    let Some((x, y)) = place else { return false };
    if let Some(side) = side.filter(|_| seen) {
        going::send(going::To::Behind(side));
        return true;
    }
    keep::change(|k| (k.place, k.side, k.desk) = (Some([x, y]), side, k.desk || side.is_some()));
    if side.is_some() {
        *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = None;
        tell(&app);
    }
    SENT.store(true, Ordering::Relaxed);
    start(&app);
    true
}

/// The person made it bigger or smaller: 1 is as it first comes out. Its feet stay where they are.
#[tauri::command(async)]
pub(crate) fn buddy_desk_size(app: AppHandle, big: f64) {
    if !super::available() || !big.is_finite() {
        return;
    }
    let big = big.clamp(SIZES.0, SIZES.1);
    let room = Room::now(&app);
    keep::change(|k| {
        k.place = k.place.map(|[x, y]| room.resized((x, y), big)).map(|(x, y)| [x, y]);
        k.size = big;
    });
    tell(&app);
    SENT.store(true, Ordering::Relaxed);
    WAKE.wake();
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

    #[test]
    fn its_window_goes_by_this_title() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let mine = conf["app"]["windows"].as_array().unwrap().iter().find(|w| w["label"] == LABEL).unwrap();
        assert_eq!(mine["title"], TITLE);
    }

    const ONE: (Area, f64) = ((0, 0, 1920, 1040), 1.0);
    const TWO: (Area, f64) = ((1920, 0, 2560, 1400), 1.5);

    /// Windows' part of a drag: a window takes the scale of the display most of it is on.
    fn follow(grab: (f64, f64), big: f64, path: impl Iterator<Item = (i32, i32)>, screens: &[(Area, f64)], from: f64) -> (Vec<f64>, (i32, i32)) {
        let (mut scales, mut at) = (vec![from], (0, 0));
        for cursor in path {
            for _ in 0..3 {
                let scale = *scales.last().unwrap();
                at = held_at(grab, scale, big, cursor, screens);
                let on = screens.iter().max_by_key(|(area, _)| shared(at, size_at(scale, big), *area)).unwrap().1;
                if on != scale {
                    scales.push(on);
                }
            }
        }
        (scales, at)
    }

    #[test]
    fn dragged_it_stays_under_the_pointer_and_changes_size_once_between_displays() {
        assert_eq!(held_at((150.0, 300.0), 1.0, 1.0, (900, 700), &[ONE, TWO]), (750, 400));
        assert_eq!(held_at((150.0, 300.0), 1.5, 1.0, (3000, 700), &[ONE, TWO]), (3000 - 225, 700 - 450));
        assert_eq!(held_at((150.0, 430.0), 1.0, 1.0, (900, 5), &[ONE, TWO]), (750, -425), "it may leave the screen while it is held");
        let small: (Area, f64) = ((0, 0, 1920, 1080), 1.0);
        for (a, b, big) in [(1.0, 1.5, 1.0), (1.5, 1.0, 1.0), (1.0, 2.25, 1.0), (1.25, 1.0, 1.0), (1.0, 1.5, 1.4), (1.5, 1.0, 0.75)] {
            // Side by side with the lower one's foot higher, and one above the other.
            for (one, two, down) in [(small.0, (1920, -200, 2560, 1440), false), (small.0, (300, 1080, 2560, 1440), true)] {
                let screens = [(one, a), (two, b)];
                for grab in (0..=6).flat_map(|x| (0..=8).map(move |y| (f64::from(x) * 50.0, f64::from(y) * 55.0))) {
                    let path = |back: bool| (0..=300).map(move |i| if back { 300 - i } else { i }).map(move |i| if down { (900, 330 + i * 5) } else { (1170 + i * 5, 600) });
                    let (there, at) = follow(grab, big, path(false), &screens, a);
                    assert_eq!(there, [a, b], "{grab:?} {a} to {b}");
                    let end = path(false).last().unwrap();
                    assert_eq!(at, held_at(grab, b, big, end, &[(two, b)]), "well inside, exactly where it is held");
                    assert_eq!(follow(grab, big, path(true), &screens, b).0, [b, a], "{grab:?} back from {b} to {a}");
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
    fn let_go_it_stays_where_it_is_or_behind_the_edge_it_was_pushed_to() {
        let home = crate::pets::Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
        let room = Room { displays: vec![home], home: 0, dock: Some((560, 1006, 1360, 1070)), away: false, big: 1.0, lines: LINES };
        assert_eq!(room.left((800, 740), None), Some(([800, 566], Some(Side::Bottom))));
        assert_eq!(room.left((800, 620), None), Some(([800, 639], Some(Side::Dock))), "with its feet on the Dock it sits down there");
        assert_eq!(room.left((700, 200), None), Some(([700, 200], None)));
        assert_eq!(room.left((700, -200), None), Some(([700, 32 - 220], None)), "let go above the screen, its hat is at the top of it");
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
        assert_eq!(pc_from(&e, false), DeskPc { shown: true, away: false, idle: false, quiet: false, side: None, big: 1.0, sizing: false, under: false });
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
            assert_eq!(pc_from(&quiet, false), DeskPc { shown: true, away: false, idle: false, quiet: true, side: None, big: 1.0, sizing: false, under: false });
        }
        let after = |idle_ms| {
            let pc = pc_from(&crate::pets::PetEnv { idle_ms, ..e.clone() }, false);
            (pc.idle, pc.away)
        };
        assert_eq!([IDLE_MS - 1, IDLE_MS, AWAY_MS - 1, AWAY_MS].map(after), [(false, false), (true, false), (true, false), (true, true)]);
    }

    #[test]
    fn it_is_never_built_at_start_up_or_opened_by_its_label() {
        assert!(!crate::app::setup::LAZY_LABELS.contains(&LABEL));
        assert!(super::super::available() || !wanted());
    }
}
