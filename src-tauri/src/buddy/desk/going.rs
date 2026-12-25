//! The Buddy on its way over the desktop (docs/plans/buddy-comes-here.md, "Going somewhere"). Its window goes
//! along the legs that goal.rs worked out, once for every picture of the screen, and its page plays the same
//! legs, so that each foot stands still on the screen while it stands. What stops it halfway, when it
//! comes along with the pointer, and how it goes to what Lens shows somebody (docs/plans/buddy-shows-you.md)
//! and back, is here too.

use super::*;
use crate::buddy::goal::{Errand, Goal, Now, Part, Went};
use crate::buddy::way::{self, Leg, Stops};

/// The legs it is on now (`Going`), sent to its own window, and null once it is there.
const EVT_WAY: &str = "lens://buddy/desk-way";
/// Called with the pointer on it, it goes once that has rested this long somewhere else.
const SETTLES: Duration = Duration::from_millis(500);
/// And it stops waiting for that after this long. A Buddy that is only just coming out has as long to be there.
const WAITS: Duration = Duration::from_secs(15);
/// It comes along with a pointer that has rested this long.
const RESTS: Duration = Duration::from_millis(700);
/// Clicked or typed since then, they are at work there, until they have touched nothing for this long.
const AT_WORK: Duration = Duration::from_millis(2500);
/// A hand on the mouse is never quite still, in px.
const STILL: i32 = 4;
/// It stays where it is while the pointer rests nearer than this, in px of the figure at its first size.
const LEASH: f64 = 220.0;
/// When what it showed is over it stays for as long, and then goes back to its place. An AI needs a moment for its next step.
const GOES_BACK: Duration = Duration::from_millis(2500);
const GOES_BACK_AI: Duration = Duration::from_secs(9);
/// How often it looks whether something is in its way, on the way.
const LOOKS: Duration = Duration::from_millis(250);
const FEELS: Duration = Duration::from_millis(33);

/// What it was asked for: to go somewhere, or to hide behind an edge of the screen.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(super) enum To {
    Goal(Goal, Option<i8>, Option<i8>),
    Behind(Side),
    /// Beside a thing on the screen, to point at it, and whether a menu will open there.
    Thing([i32; 4], bool),
    /// Back to its place after that.
    Back,
}

struct Asked {
    to: To,
    until: Instant,
    /// Once the pointer has come to rest somewhere else.
    after_rest: bool,
}

static ASKED: Mutex<Option<Asked>> = Mutex::new(None);
/// It comes along with the pointer. Forgotten when Lens closes.
static FOLLOWS: AtomicBool = AtomicBool::new(false);
/// It was told to stay where it is.
static STAY: AtomicBool = AtomicBool::new(false);
/// It is away from its place to show something: where it stands, and whether it talks under its feet there. Its place is
/// kept, so it is back there when Lens starts again.
static VISIT: Mutex<Option<((i32, i32), bool)>> = Mutex::new(None);
/// When it goes back.
static BACK: Mutex<Option<Instant>> = Mutex::new(None);

/// The legs, and when they began, in ms since 1970: its page has the same clock.
#[derive(Debug, Clone, Serialize)]
struct Going {
    at: f64,
    legs: Vec<Leg>,
}

pub(super) fn follows() -> bool {
    FOLLOWS.load(Ordering::Relaxed)
}

pub(super) fn follow(app: &AppHandle, on: bool) {
    if FOLLOWS.swap(on, Ordering::Relaxed) != on {
        tell(app);
    }
}

fn ask(to: To, after_rest: bool) {
    *ASKED.lock().unwrap_or_else(|e| e.into_inner()) = Some(Asked { to, until: Instant::now() + WAITS, after_rest });
    WAKE.wake();
}

pub(super) fn send(to: To) {
    ask(to, false);
}

/// It is out of sight: whatever it was up to is over.
pub(super) fn ends(app: &AppHandle) {
    *ASKED.lock().unwrap_or_else(|e| e.into_inner()) = None;
    follow(app, false);
    forget_visit();
}

fn visit() -> Option<((i32, i32), bool)> {
    *VISIT.lock().unwrap_or_else(|e| e.into_inner())
}

fn forget_visit() {
    *VISIT.lock().unwrap_or_else(|e| e.into_inner()) = None;
    *BACK.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

/// Beside what it shows or not, it doesn't go back from here: the person picked it up, or told it to stay.
pub(super) fn stays_here() {
    if let Some(((x, y), _)) = visit() {
        keep::change(|k| (k.place, k.side) = (Some([x, y]), None));
    }
    forget_visit();
}

/// Where it stands now: beside what it shows, or at the place it was left.
pub(super) fn spot_now(room: &Room, left: (Option<[i32; 2]>, Option<Side>)) -> Option<Spot> {
    match visit() {
        Some((at, under)) => room.visits(at, under),
        None => room.stand(left.0, left.1, GAP),
    }
}

/// Lens rings a thing for the person: it goes there to point at it, when it is out. `opens`: a menu will open there.
pub(crate) fn shows(thing: [i32; 4], opens: bool) {
    if is_here() {
        *BACK.lock().unwrap_or_else(|e| e.into_inner()) = None;
        send(To::Thing(thing, opens));
    }
}

/// The ring is gone. `more`: an AI showed it, and may have more to show.
pub(crate) fn has_shown(more: bool) {
    let later = Instant::now() + if more { GOES_BACK_AI } else { GOES_BACK };
    *BACK.lock().unwrap_or_else(|e| e.into_inner()) = Some(later);
    WAKE.wake();
}

fn find(room: &Room, to: To, now: Now, pointer: Option<(i32, i32)>) -> Result<Errand, Went> {
    match to {
        To::Goal(goal, x, y) => room.find(goal, (x, y), now, pointer),
        To::Behind(side) => {
            let at = room.sent(side, now.at).ok_or(Went::No)?;
            let d = room.display_of(at).ok_or(Went::No)?;
            Ok(Errand::To { spot: room.spot(at, Some(side), false, d), runs: false })
        }
        To::Thing(thing, opens) => room.by(thing, opens, now),
        To::Back => {
            let k = keep::load();
            let spot = room.stand(k.place, k.side, GAP).ok_or(Went::No)?;
            Ok(Errand::To { spot, runs: false })
        }
    }
}

/// Where the pointer rests, and since when.
#[derive(Default)]
pub(super) struct Trail {
    rests: Option<((i32, i32), Instant)>,
    /// It has looked at this rest: too near to go anywhere.
    near: bool,
}

impl Trail {
    fn see(&mut self, pointer: Option<(i32, i32)>, now: Instant) {
        match (pointer, self.rests) {
            (Some(p), Some((at, _))) if (p.0 - at.0).abs().max((p.1 - at.1).abs()) < STILL => {}
            (Some(p), _) => *self = Trail { rests: Some((p, now)), near: false },
            (None, _) => *self = Trail::default(),
        }
    }

    fn rested(&self, now: Instant) -> Duration {
        self.rests.map_or(Duration::ZERO, |(_, since)| now.duration_since(since))
    }
}

/// It may come along with a pointer that has rested for `rested`, `idle` after the last key, click or move: nobody
/// clicked or typed since it came to rest there, or that is a while ago.
fn may_come(rested: Duration, idle: Duration) -> bool {
    rested >= RESTS && (idle + Duration::from_millis(150) >= rested || idle >= AT_WORK)
}

/// What it is to do now: what it was asked for, or going along with the pointer.
pub(super) fn due(app: &AppHandle, win: &tauri::WebviewWindow, trail: &mut Trail, quiet: bool) -> Option<To> {
    let (now, pointer) = (Instant::now(), env::cursor());
    trail.see(pointer, now);
    // Its page is there and says where the Buddy is.
    HITS.lock().unwrap_or_else(|e| e.into_inner()).as_ref().filter(|(at, _)| at.elapsed() < HIT_LIFE)?;
    let on_it = || pointer.zip(corner(win)).is_some_and(|(p, at)| over(at, scale_of(win), p));
    let mut asked = ASKED.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(a) = asked.as_ref() {
        let to = a.to;
        if now > a.until {
            *asked = None;
        } else if !a.after_rest || (trail.rested(now) >= SETTLES && !on_it()) {
            *asked = None;
            return Some(to);
        }
        return None;
    }
    drop(asked);
    let mut back = BACK.lock().unwrap_or_else(|e| e.into_inner());
    if back.is_some_and(|at| now >= at) && !TYPING.load(Ordering::Relaxed) && !env::button_down() {
        *back = None;
        // Coming along with the pointer, it does that from here.
        return visit().map(|_| if follows() { To::Goal(Goal::Follow, None, None) } else { To::Back });
    }
    drop(back);
    let idle = Duration::from_millis(crate::win_desktop_input::idle_ms());
    if !follows() || quiet || visit().is_some() || trail.near || TYPING.load(Ordering::Relaxed) || env::button_down() || crate::presence::pressing() || !may_come(trail.rested(now), idle) {
        return None;
    }
    // Once for each rest.
    trail.near = true;
    let (to, room, at) = (To::Goal(Goal::Follow, None, None), Room::now(app), corner(win)?);
    let side = PC.lock().unwrap_or_else(|e| e.into_inner()).side;
    let errand = find(&room, to, Now { at, side }, pointer).ok()?;
    let there = room.ends(Now { at, side }, &errand).at;
    let far = (there.0 - at.0).abs().max((there.1 - at.1).abs());
    let leash = room.display_of(at).map_or(0.0, |d| LEASH * room.big_on(d) * d.scale);
    (f64::from(far) > leash && !on_it()).then_some(to)
}

/// How a part of the way ended.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Halt {
    There,
    /// It was told to stop, and stands.
    Stopped,
    /// It was picked up.
    Held,
    /// Something else has a say in where it is now: it was put away, a screen is gone, or one is covered.
    Off,
}

/// Takes it there. None when there is no way there any more.
pub(super) fn go(app: &AppHandle, win: &tauri::WebviewWindow, stands: &Stands, touch: &mut Touch, to: To, calm: bool) -> Option<Stands> {
    let at = corner(win)?;
    let room = Room::now(app);
    let now = Now { at, side: stands.side() };
    let Ok(errand) = find(&room, to, now, env::cursor()) else {
        if !matches!(to, To::Thing(..)) && visit().is_some() {
            stays_here(); // with nowhere to go back to
        }
        return None;
    };
    let there = room.ends(now, &errand);
    // Kept first: put away on the way, it is there when it comes back.
    match to {
        To::Thing(..) => *VISIT.lock().unwrap_or_else(|e| e.into_inner()) = Some((there.at, there.under)),
        To::Back => forget_visit(),
        To::Goal(..) | To::Behind(_) => {
            forget_visit();
            keep::change(|k| (k.place, k.side) = (Some([there.at.0, there.at.1]), there.side));
        }
    }
    STAY.store(false, Ordering::Relaxed);
    let sits = BODY.lock().unwrap_or_else(|e| e.into_inner()).sits;
    let parts = if calm { Vec::new() } else { room.way(now, sits, &errand) };
    let (mut halt, mut big) = (Halt::There, stands.big());
    if !parts.is_empty() {
        say(app, |pc| pc.side = None);
    }
    for (i, part) in parts.iter().enumerate() {
        big = part.big;
        if i == 0 {
            longer(win, part.size);
            glide(win, part.from);
        } else {
            crate::app::place::place_window(win, part.from.0, part.from.1, part.size.0 as u32, part.size.1 as u32);
            say(app, |pc| (pc.big, pc.sizing) = (part.big, false));
        }
        halt = ride(app, win, &room, touch, part, i + 1 < parts.len());
        if halt != Halt::There {
            break;
        }
    }
    if !parts.is_empty() {
        let _ = app.emit_to(LABEL, EVT_WAY, None::<Going>);
    }
    match halt {
        Halt::There => say(app, |pc| pc.side = there.side),
        // On its way to the next thing that Lens shows, it stands here only for a moment.
        Halt::Stopped if next_thing() => *VISIT.lock().unwrap_or_else(|e| e.into_inner()) = corner(win).map(|at| (at, room.at_top(at))),
        Halt::Stopped => {
            forget_visit();
            if let Some((x, y)) = corner(win) {
                keep::change(|k| (k.place, k.side) = (Some([x, y]), None));
            }
        }
        Halt::Held | Halt::Off => {
            SENT.store(halt == Halt::Off, Ordering::Relaxed);
            let spot = corner(win).map(|at| Spot { at, size: size_at(scale_of(win), big), big, side: None, under: false });
            return Some(Stands { spot, left: (Some([there.at.0, there.at.1]), there.side) });
        }
    }
    Some(Stands::there(app, win, calm))
}

/// It was sent to another thing that Lens shows.
fn next_thing() -> bool {
    ASKED.lock().unwrap_or_else(|e| e.into_inner()).as_ref().is_some_and(|a| matches!(a.to, To::Thing(..)))
}

fn epoch_ms() -> f64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_or(0.0, |t| t.as_secs_f64() * 1000.0)
}

/// Along the legs of one part. `on`: there is another one after it, where its window has another size.
fn ride(app: &AppHandle, win: &tauri::WebviewWindow, room: &Room, touch: &mut Touch, part: &Part, on: bool) -> Halt {
    let say_legs = |at: f64, legs: &[Leg]| {
        let _ = app.emit_to(LABEL, EVT_WAY, Some(Going { at, legs: legs.to_vec() }));
    };
    let (mut legs, mut from) = (part.legs.clone(), part.from);
    let (mut began, mut since) = (Instant::now(), epoch_ms());
    say_legs(since, &legs);
    let mut ends = way::long(&legs);
    let (mut stops, mut fades) = (false, on);
    let mut typing = TYPING.load(Ordering::Relaxed);
    let displays = crate::window_store::display_version();
    let (mut felt, mut looked) = (Instant::now(), Instant::now());
    loop {
        let t = began.elapsed().as_secs_f64();
        let (dx, dy) = way::moved(&legs, t.min(ends));
        let at = (from.0 + dx.round() as i32, from.1 + dy.round() as i32);
        platform::move_to(win, at.0, at.1);
        // Its bubble goes under it as soon as there is no room over its head.
        let under = room.at_top(at);
        say(app, |pc| pc.under = under);
        if GRAB.lock().unwrap_or_else(|e| e.into_inner()).is_some() {
            return Halt::Held;
        }
        if t >= ends {
            return if stops { Halt::Stopped } else { Halt::There };
        }
        if !wanted_now() || SENT.load(Ordering::Relaxed) || crate::commands::power::quitting() {
            return Halt::Off;
        }
        if looked.elapsed() >= LOOKS {
            looked = Instant::now();
            if env::covered() || crate::window_store::display_version() != displays || app.get_webview_window(LABEL).is_none() {
                return Halt::Off;
            }
        }
        if felt.elapsed() >= FEELS {
            felt = Instant::now();
            touch.pointer(app, win, part.big);
        }
        touch.keys(win);
        // Someone opened its talk box, said "stay here", or wants it somewhere else.
        let opened = TYPING.load(Ordering::Relaxed) && !std::mem::replace(&mut typing, TYPING.load(Ordering::Relaxed));
        let other = ASKED.lock().unwrap_or_else(|e| e.into_inner()).as_ref().is_some_and(|a| !a.after_rest);
        if !stops && (STAY.swap(false, Ordering::Relaxed) || opened || other) {
            stops = true;
            match way::stop(&legs, t) {
                Stops::With(leg) => {
                    (legs, from) = (vec![leg], at);
                    (began, since) = (Instant::now(), epoch_ms());
                }
                Stops::After(t) => legs = way::until(&legs, t),
            }
            ends = way::long(&legs);
            say_legs(since, &legs);
        }
        if fades && !stops && ends - t <= FADE.as_secs_f64() {
            fades = false;
            say(app, |pc| pc.sizing = true);
        }
        platform::next_frame();
    }
}

/// The person asked it to go somewhere, with −1, 0 or 1 for the left, the middle or the right, and for the top, the
/// middle or the foot. Not on the desktop, it is put out first. What comes of it.
#[tauri::command(async)]
pub(crate) fn buddy_desk_go(app: AppHandle, to: Goal, x: Option<i8>, y: Option<i8>) -> Went {
    if !crate::buddy::available() {
        return Went::No;
    }
    let comes = matches!(to, Goal::Pointer | Goal::Follow);
    let on = to == Goal::Follow || (comes && follows());
    if to == Goal::Stay {
        *ASKED.lock().unwrap_or_else(|e| e.into_inner()) = None;
        follow(&app, false);
        stays_here();
        STAY.store(true, Ordering::Relaxed);
        return Went::Here;
    }
    if matches!(to, Goal::Walk | Goal::Run) && env::sample().reduced_motion {
        return Went::Here; // there and back is nothing to see with Windows' animations off
    }
    let room = Room::now(&app);
    let Some((now, seen)) = stood(&app, &room) else { return Went::No };
    let (pointer, goal) = (env::cursor(), To::Goal(to, x, y));
    if !now_out() {
        // It comes out where it stood, and goes from there.
        keep::change(|k| k.desk = true);
        *RESTS_UNTIL.lock().unwrap_or_else(|e| e.into_inner()) = None;
        FOLLOWS.store(on, Ordering::Relaxed);
        tell(&app);
        ask(goal, false);
        start(&app);
        return Went::Goes;
    }
    let on_it = || app.get_webview_window(LABEL).zip(pointer).is_some_and(|(w, p)| over(now.at, scale_of(&w), p));
    if comes && seen && on_it() {
        follow(&app, on);
        ask(goal, true);
        return Went::Waits;
    }
    let errand = match find(&room, goal, now, pointer) {
        Ok(errand) => errand,
        Err(why) => {
            if why == Went::Here {
                follow(&app, on);
            }
            return why;
        }
    };
    follow(&app, on);
    if seen {
        ask(goal, false);
    } else {
        // Behind something full screen: it is there once that is gone.
        let there = room.ends(now, &errand);
        keep::change(|k| (k.place, k.side) = (Some([there.at.0, there.at.1]), there.side));
        SENT.store(true, Ordering::Relaxed);
        WAKE.wake();
    }
    Went::Goes
}

fn now_out() -> bool {
    keep::desk_on() && !resting()
}

/// It is out, and nothing keeps it from being seen: a full screen app does, and a call.
pub(crate) fn is_here() -> bool {
    let shown = PC.lock().unwrap_or_else(|e| e.into_inner()).shown && RUNNING.load(Ordering::SeqCst);
    shown && now_out()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn it_comes_along_once_the_pointer_rests_and_nobody_works_there() {
        let ms = Duration::from_millis;
        assert!(!may_come(ms(400), ms(400)), "still on its way");
        assert!(may_come(ms(750), ms(750)), "the pointer was the last thing they touched");
        assert!(!may_come(ms(4000), ms(900)), "they have typed there");
        assert!(may_come(ms(9000), ms(2600)), "and stopped a while ago");
    }

    #[test]
    fn a_hand_that_trembles_is_a_pointer_at_rest() {
        let began = Instant::now();
        let later = began + Duration::from_secs(1);
        let mut trail = Trail::default();
        assert_eq!(trail.rested(later), Duration::ZERO);
        trail.see(Some((500, 500)), began);
        trail.near = true;
        trail.see(Some((502, 499)), later);
        assert_eq!((trail.rested(later), trail.near), (Duration::from_secs(1), true));
        trail.see(Some((506, 499)), later);
        assert_eq!((trail.rested(later), trail.near), (Duration::ZERO, false), "it looks again");
        trail.see(None, later);
        assert!(trail.rests.is_none());
    }

    #[test]
    fn behind_an_edge_it_goes_the_same_way() {
        let home = crate::pets::Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
        let room = Room { displays: vec![home], home: 0, dock: Some((560, 1006, 1360, 1070)), away: false, big: 1.0, lines: LINES };
        let now = Now { at: (100, 594), side: None };
        let Ok(Errand::To { spot, .. }) = find(&room, To::Thing([900, 60, 32, 32], false), now, None) else { panic!() };
        assert!(spot.under && (700..900).contains(&(spot.at.0 + 150)), "beside a button in a tool bar: {spot:?}");
        let errand = find(&room, To::Behind(Side::Bottom), now, None).unwrap();
        let there = room.ends(now, &errand);
        assert_eq!(there.side, Some(Side::Bottom));
        assert!((560..1360).contains(&(there.at.0 + 150)) && there.at.1 == 1006 - 440, "{there:?}");
        // It walks up to the Dock, leaps onto it, and stands there before it ducks.
        let parts = room.way(now, false, &errand);
        let (dx, dy) = way::moved(&parts[0].legs, 99.0);
        assert_eq!((100 + dx.round() as i32, 594 + dy.round() as i32), (there.at.0, there.at.1 + 34));
        let left = find(&room, To::Behind(Side::Left), now, None).unwrap();
        assert_eq!(room.ends(now, &left).at, (0, 594));
        assert_eq!(find(&room, To::Goal(Goal::Screen, None, None), now, None), Err(Went::One));
    }
}
