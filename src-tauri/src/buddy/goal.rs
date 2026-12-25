//! Where the desktop Buddy goes when it is asked to, and the way there from where it stands
//! (docs/plans/buddy-comes-here.md, "Going somewhere"). It goes on its feet along the floor it is on, leaps
//! up or down at the end, and gets from one screen to another off the side of the first and in at the side
//! of the next. desk.rs takes it along. Pure, and tested here.

use super::edge::{shared, Room, Side, Spot};
use super::way::{self, Ends, Leg};
use crate::pets::Display;
use serde::{Deserialize, Serialize};

/// What it was asked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Goal {
    /// Beside the pointer.
    Pointer,
    /// There, and along with it from then on.
    Follow,
    /// No further, and no longer along with the pointer.
    Stay,
    /// A part of the screen it is on: left, middle or right (−1, 0, 1), and top, middle or foot.
    Part,
    /// A little to a side, up or down.
    Bit,
    /// The screen on that side, the one Lens lives on (0), or the next one.
    Screen,
    /// Where it first came out.
    Corner,
    /// Some way there and back.
    Walk,
    Run,
    /// Out of the way of the pointer.
    Aside,
    /// Onto the Dock's edge, and up from it.
    Dock,
    Off,
}

/// What came of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Went {
    /// It is on its way.
    Goes,
    /// It is there already.
    Here,
    /// The pointer is on it. It goes once that has come to rest somewhere else.
    Waits,
    /// There is no room for that.
    No,
    /// There is only one screen.
    One,
    /// The Dock is at the side or the top of the screen, it is too small, or there is none.
    Side,
    Small,
    Nodock,
}

/// Where its window is, and the edge it is at.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Now {
    pub at: (i32, i32),
    pub side: Option<Side>,
}

/// What it was sent to do.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Errand {
    To { spot: Spot, runs: bool },
    /// So far to the right, in px, a look around there, and back.
    Stroll { dx: i32, runs: bool },
}

/// Some of a way, on which its window stays one size. Between one of them and the next it is out of sight.
#[derive(Debug, Clone, PartialEq)]
pub struct Part {
    pub from: (i32, i32),
    pub size: (i32, i32),
    pub big: f64,
    pub legs: Vec<Leg>,
}

/// The gap it keeps from the sides of the screen, in logical px.
pub const GAP: f64 = 12.0;
/// What it says over its head or under its feet: how far that goes to both sides of its middle, and how high it gets, with two
/// lines, their keys, and its talk box open (src/surfaces/deskBuddy.css).
const SAYS: (f64, f64) = (136.0, 170.0);
/// Where a menu opens under what opens it, about as large as they get.
const MENU: (f64, f64) = (300.0, 380.0);

// Px of the figure at its first size, 152 of them from its crown to its soles.

/// Its middle stops this far from the pointer, and a little more on every screen.
const BESIDE: (f64, f64) = (75.0, 14.0);
/// Its chest is this far over its soles, and level with the pointer.
const CHEST: f64 = 104.0;
/// Nearer than this it is there already.
const NEAR: f64 = 40.0;
/// Its body with a hat on: how far to both sides of its middle, and up from its soles.
const BODY: (f64, f64) = (44.0, 178.0);
/// It stands this much lower than a thing that it holds a hand up to.
const HAND_UP: f64 = 30.0;
/// Further than this, it runs there.
const FAR: f64 = 800.0;
const A_BIT: (f64, f64) = (120.0, 90.0);
/// With its feet this near to the floor it stands on it, and goes on standing on it.
const ON_FLOOR: f64 = 60.0;
/// The furthest it goes for a walk and for a run, and the least that is worth it.
const STROLLS: (f64, f64) = (620.0, 1400.0);
const WORTH_IT: f64 = 150.0;
/// Seconds it looks around before it comes back.
const LOOKS: f64 = 1.5;
/// Seconds to come out from behind an edge, and to get up from the floor, before it sets off.
const COMES_OUT: f64 = 0.25;
const GETS_UP: f64 = 0.7;
/// This much of its window stays on a screen as it goes off its side, so that Windows doesn't give it the next one's scale.
const STAYS: f64 = 0.52;

fn right(d: &Display) -> i32 {
    d.x + d.w as i32
}

fn px(v: f64, scale: f64) -> i32 {
    (v * scale).round() as i32
}

impl Room {
    fn screen_at(&self, (x, y): (i32, i32)) -> Option<&Display> {
        self.displays.iter().find(|d| (d.x..right(d)).contains(&x) && (d.y..d.y + d.h as i32).contains(&y))
    }

    /// How large the figure is on that display: its scale times how big it is.
    fn px_on(&self, d: &Display) -> f64 {
        self.big_on(d) * d.scale
    }

    /// Its corner when it is on its feet: over its seat where it sits on the Dock. Before it ducks behind the
    /// Dock or the foot of the screen, it stands on that.
    fn standing(&self, at: (i32, i32), side: Option<Side>, d: &Display) -> (i32, i32) {
        let down = match side {
            Some(Side::Dock) => -self.sits_down(d),
            Some(Side::Bottom) => self.size_on(d).1 - self.soles(d),
            _ => 0,
        };
        (at.0, at.1 + down)
    }

    /// Where that is from where it stands. `pointer` is where the pointer is.
    pub fn find(&self, goal: Goal, (x, y): (Option<i8>, Option<i8>), now: Now, pointer: Option<(i32, i32)>) -> Result<Errand, Went> {
        let d = self.display_of(now.at).ok_or(Went::No)?;
        let (size, scale, big) = (self.size_on(d), d.scale, self.px_on(d));
        let (work, half, stood) = (d.work, size.0 / 2, self.standing(now.at, now.side, d));
        let (left, end) = (work.0, work.0 + work.2 as i32);
        // On the floor it stays on the floor, whatever that is where it goes. In the air it stays as high as it is.
        let floor = |x: i32| self.floor(x + half, d) - self.soles(d);
        let on_floor = stood.1 >= floor(stood.0) - px(ON_FLOOR, big);
        let level = |x: i32| if on_floor { floor(x) } else { stood.1 };
        let far = |at: (i32, i32)| (at.0 - stood.0).abs().max((at.1 - stood.1).abs());
        let go = |spot: Spot| if far(spot.at) <= px(NEAR, big) && now.side.is_none() { Err(Went::Here) } else { Ok(Errand::To { spot, runs: false }) };
        let to = |at: (i32, i32)| go(self.spot(self.fits(at, d), None, false, d));
        let corner = |right: bool| {
            let x = if right { end - size.0 - px(GAP, scale) } else { left + px(GAP, scale) };
            (x, floor(x))
        };
        match goal {
            Goal::Pointer | Goal::Follow => self.beside(pointer.ok_or(Went::No)?, d, stood, now.side),
            Goal::Stay => Err(Went::Here),
            Goal::Part => {
                let x = match x {
                    None => stood.0,
                    Some(0) => (left + end - size.0) / 2,
                    Some(side) => corner(side > 0).0,
                };
                let y = match y {
                    None => level(x),
                    Some(0) => work.1 + work.3 as i32 / 2 - self.middle(d).1,
                    Some(1..) => floor(x),
                    Some(_) => work.1 - self.over(d),
                };
                to((x, y))
            }
            Goal::Bit => {
                let (dx, dy) = (i32::from(x.unwrap_or(0).signum()) * px(A_BIT.0, big), i32::from(y.unwrap_or(0).signum()) * px(A_BIT.1, big));
                let x = stood.0 + dx;
                let at = self.fits((x, if dy == 0 { level(x) } else { stood.1 + dy }), d);
                if far(at) < px(NEAR * 0.75, big) { Err(Went::No) } else { Ok(Errand::To { spot: self.spot(at, None, false, d), runs: false }) }
            }
            Goal::Screen => self.next_screen(x, d, stood, on_floor),
            Goal::Corner => go(self.stand(None, None, GAP).ok_or(Went::No)?),
            Goal::Walk | Goal::Run => {
                let runs = goal == Goal::Run;
                let (from, till) = self.along(stood, d, on_floor);
                let (back, on) = (stood.0 - from, till - stood.0);
                let goes = back.max(on).min(px(if runs { STROLLS.1 } else { STROLLS.0 }, big));
                if goes < px(WORTH_IT, big) { Err(Went::No) } else { Ok(Errand::Stroll { dx: if on >= back { goes } else { -goes }, runs }) }
            }
            Goal::Aside => {
                let away = pointer.is_none_or(|(x, _)| x < (left + end) / 2);
                to(corner(away)).or_else(|_| to(corner(!away)))
            }
            Goal::Dock => {
                let (from, top, till, foot) = self.dock.ok_or(Went::Nodock)?;
                let d = self.screen_at(((from + till) / 2, (top + foot) / 2)).ok_or(Went::Nodock)?;
                self.ledge(d).ok_or(Went::Side)?;
                let at = self.stands(Side::Dock, stood, d).ok_or(Went::Small)?;
                if now.side == Some(Side::Dock) { Err(Went::Here) } else { Ok(Errand::To { spot: self.spot(at, Some(Side::Dock), false, d), runs: false }) }
            }
            Goal::Off if now.side == Some(Side::Dock) => Ok(Errand::To { spot: self.spot(self.fits(stood, d), None, false, d), runs: false }),
            Goal::Off => Err(Went::No),
        }
    }

    /// Beside the pointer, on the side it comes from, with its chest level with it.
    fn beside(&self, p: (i32, i32), was: &Display, stood: (i32, i32), side: Option<Side>) -> Result<Errand, Went> {
        let d = self.screen_at(p).ok_or(Went::No)?;
        let same = std::ptr::eq(d, was);
        let (big, half) = (self.px_on(d), self.size_on(d).0 / 2);
        let reach = px(BESIDE.0, big) + px(BESIDE.1, d.scale);
        let from_left = if same { stood.0 + half <= p.0 } else { was.x < d.x };
        let (left, right) = (p.0 - reach - half, p.0 + reach - half);
        let room = |x: i32| x >= d.work.0 && x + 2 * half <= d.work.0 + d.work.2 as i32;
        let (first, other) = if from_left { (left, right) } else { (right, left) };
        let x = if room(first) || !room(other) { first } else { other };
        let at = self.fits((x, p.1 + px(CHEST, big) - self.soles(d)), d);
        let near = (at.0 - stood.0).abs().max((at.1 - stood.1).abs()) <= px(NEAR, big);
        if same && near && side.is_none() { Err(Went::Here) } else { Ok(Errand::To { spot: self.spot(at, None, false, d), runs: false }) }
    }

    /// Beside a thing on the screen (left, top, width, height), to point at it: with its chest level with it, on the side that
    /// is nearer, and neither its body nor what it says over it. Without room beside it, it stands under it or on top of it.
    /// `opens`: a menu will open under the thing, and it keeps out of that as well.
    pub fn by(&self, thing: [i32; 4], opens: bool, now: Now) -> Result<Errand, Went> {
        let [x, y, w, h] = thing;
        let middle = (x + w / 2, y + h / 2);
        let (was, d) = (self.display_of(now.at).ok_or(Went::No)?, self.screen_at(middle).ok_or(Went::No)?);
        let (size, soles, big, scale) = (self.size_on(d), self.soles(d), self.px_on(d), d.scale);
        let (half, reach, gap) = (size.0 / 2, px(BESIDE.0, big) + px(BESIDE.1, scale), px(GAP, scale));
        let menu = (px(MENU.0, scale), px(MENU.1, scale));
        let level = middle.1 + px(CHEST, big);
        // Its middle and its soles there, and whether it holds a hand up to the thing.
        let spots = [
            Some(((x - reach, level), false)),
            Some(((x + w + reach, level), false)),
            opens.then_some(((x + menu.0 + reach, level), false)),
            Some(((middle.0, y + h + px(HAND_UP + BODY.1, big)), true)),
            Some(((middle.0, y - gap), false)),
        ];
        let foot = d.work.1 + d.work.3 as i32;
        let hides = |at: (i32, i32), size: (i32, i32), what: [i32; 4]| {
            let area = i64::from(what[2].max(1)) * i64::from(what[3].max(1));
            shared(at, size, (what[0], what[1], what[2].max(1) as u32, what[3].max(1) as u32)) as f64 / area as f64
        };
        let stood = self.standing(now.at, now.side, was);
        let from = (stood.0 + self.size_on(was).0 / 2, stood.1 + self.soles(was));
        let far = |to: (i32, i32)| f64::from(to.0 - from.0).hypot(f64::from(to.1 - from.1));
        let weighed = spots.into_iter().flatten().map(|((mid, line), below)| {
            let at = self.fits((mid - half, line - soles), d);
            let (mid, line) = (at.0 + half, at.1 + soles);
            let (body, says) = ((px(BODY.0, big), px(BODY.1, big)), (px(SAYS.0, scale), px(SAYS.1, scale)));
            let under = at.1 < d.work.1 || (below && line + gap + says.1 <= foot);
            let over = |what: [i32; 4]| {
                let words = if under { line } else { line - body.1 - says.1 };
                hides((mid - body.0, line - body.1), (2 * body.0, body.1), what) + hides((mid - says.0, words), (2 * says.0, says.1), what)
            };
            let hidden = over(thing) + if opens { over([x, y + h, menu.0, menu.1]) } else { 0.0 };
            // Under a thing it is in the way of what is there, so beside it is better, unless that hides some of it.
            let cost = far((mid, line)) + if hidden > 0.0 { 3000.0 * (1.0 + hidden) * big } else { 0.0 } + if below { 500.0 * big } else { 0.0 };
            (cost, at, under)
        });
        let (_, at, under) = weighed.min_by(|a, b| a.0.total_cmp(&b.0)).ok_or(Went::No)?;
        let goes = far((at.0 + half, at.1 + soles));
        if std::ptr::eq(d, was) && goes <= f64::from(px(NEAR, big)) && now.side.is_none() {
            return Err(Went::Here);
        }
        Ok(Errand::To { spot: self.spot(at, None, under, d), runs: goes > FAR * big })
    }

    /// The screen on that side, Lens's own, or the next one, at the same place there.
    fn next_screen(&self, x: Option<i8>, d: &Display, stood: (i32, i32), on_floor: bool) -> Result<Errand, Went> {
        if self.displays.len() < 2 {
            return Err(Went::One);
        }
        let middle = |d: &Display| d.x + d.w as i32 / 2;
        let next = match x.map(i8::signum) {
            Some(side @ (-1 | 1)) => {
                let on = |o: &&Display| i32::from(side) * (middle(o) - middle(d));
                self.displays.iter().filter(|o| on(o) > 0).min_by_key(on).ok_or(Went::No)?
            }
            Some(_) => {
                let home = self.displays.get(self.home).ok_or(Went::No)?;
                if std::ptr::eq(home, d) {
                    return Err(Went::Here);
                }
                home
            }
            None => {
                let mut all: Vec<&Display> = self.displays.iter().collect();
                all.sort_by_key(|d| (d.x, d.y));
                let at = all.iter().position(|o| (o.x, o.y) == (d.x, d.y)).unwrap_or(0);
                all[(at + 1) % all.len()]
            }
        };
        let share = |v: i32, from: i32, long: u32| (f64::from(v - from) / f64::from(long.max(1))).clamp(0.0, 1.0);
        let (across, down) = (share(stood.0 + self.size_on(d).0 / 2, d.work.0, d.work.2), share(stood.1 + self.soles(d), d.work.1, d.work.3));
        let (w, h) = (f64::from(next.work.2), f64::from(next.work.3));
        let x = next.work.0 + (across * w) as i32 - self.size_on(next).0 / 2;
        let y = if on_floor { next.y + next.h as i32 } else { next.work.1 + (down * h) as i32 - self.soles(next) };
        Ok(Errand::To { spot: self.spot(self.fits((x, y), next), None, false, next), runs: false })
    }

    /// How far its window can go to both sides on the floor it is on: the length of the Dock on that, and up to the
    /// Dock beside it. In the air, the whole screen.
    fn along(&self, stood: (i32, i32), d: &Display, on_floor: bool) -> (i32, i32) {
        let (w, half) = (self.size_on(d).0, self.size_on(d).0 / 2);
        let (left, end) = (d.work.0, d.work.0 + d.work.2 as i32 - w);
        let Some((from, _, to)) = self.ledge(d).filter(|_| on_floor && !self.away) else { return (left, end) };
        // Its feet stay this far from the Dock's ends, on either side of them.
        let (feet, mid) = (px(NEAR, self.px_on(d)), stood.0 + half);
        if (from..=to).contains(&mid) {
            (left.max(from + feet - half), end.min(to - feet - half))
        } else if mid < from {
            (left, end.min(from - feet - half))
        } else {
            (left.max(to + feet - half), end)
        }
    }

    /// Whether it can go straight across to `x` there, on screens of one size, with nothing missing in between.
    fn straight(&self, from: (i32, i32), x: i32, d: &Display) -> bool {
        let (size, half, soles) = (self.size_on(d), self.size_on(d).0 / 2, self.soles(d));
        let (a, b) = (from.0.min(x) + half, from.0.max(x) + half);
        let fine = |x: i32| self.screen_at((x, from.1 + soles - 1)).is_some_and(|o| self.size_on(o) == size && from.1 >= o.work.1 - self.over(o));
        (a..b).step_by(48).chain([b]).all(fine)
    }

    /// The way from where it is to where it was sent. `sits` is whether it sits on the floor and has to get up first.
    pub fn way(&self, now: Now, sits: bool, errand: &Errand) -> Vec<Part> {
        let Some(a) = self.display_of(now.at) else { return Vec::new() };
        let (pa, from) = (self.px_on(a), self.standing(now.at, now.side, a));
        let mut legs: Vec<Leg> = match now.side {
            Some(Side::Dock) => vec![Leg::seat(-f64::from(self.sits_down(a)), pa)],
            Some(Side::Left | Side::Right) => vec![Leg::wait(COMES_OUT, pa)],
            None if sits => vec![Leg::wait(GETS_UP, pa)],
            _ => Vec::new(),
        };
        // Up from its seat it begins there. From behind the Dock its window glides to where it stands first.
        let begins = if now.side == Some(Side::Dock) { now.at } else { from };
        // Long all the way when it is up at the top of a screen at either end: it grows and shrinks where that shows nowhere.
        let long = from.1 < a.work.1 || matches!(errand, Errand::To { spot, .. } if spot.under);
        let part = |from: (i32, i32), d: &Display, legs: Vec<Leg>| Part { from, size: self.long(d, long), big: self.big_on(d), legs };
        let (spot, runs) = match *errand {
            Errand::Stroll { dx, runs } => {
                legs.extend(way::over(f64::from(dx), 0.0, pa, runs));
                legs.push(Leg::wait(LOOKS, pa));
                legs.extend(way::over(f64::from(-dx), 0.0, pa, runs));
                return vec![part(begins, a, legs)];
            }
            Errand::To { spot, runs } => (spot, runs),
        };
        let b = self.display_of(spot.at).unwrap_or(a);
        let (pb, to) = (self.px_on(b), self.standing(spot.at, spot.side, b));
        let sits_down = (spot.side == Some(Side::Dock)).then(|| Leg::seat(f64::from(self.sits_down(b)), pb));
        if std::ptr::eq(a, b) || (self.size_on(b) == self.size_on(a) && self.straight(from, to.0, a)) {
            legs.extend(way::over(f64::from(to.0 - from.0), f64::from(to.1 - from.1), pa, runs));
            legs.extend(sits_down);
            return if legs.is_empty() { Vec::new() } else { vec![part(begins, a, legs)] };
        }
        // Off the side that is nearer to that screen, and in at the side that is nearer to this one. Over or under it, by the nearest sides.
        let nearer = |x: i32, d: &Display| x + self.size_on(d).0 / 2 > d.x + d.w as i32 / 2;
        let (out, into) = if b.x >= right(a) {
            (true, false)
        } else if right(b) <= a.x {
            (false, true)
        } else {
            (nearer(from.0, a), nearer(to.0, b))
        };
        let past = |right_side: bool, d: &Display| {
            let w = f64::from(self.size_on(d).0);
            if right_side { right(d) - (w * STAYS) as i32 } else { d.x - (w * (1.0 - STAYS)) as i32 }
        };
        let (off, on) = (past(out, a), past(into, b));
        let (first, second) = (f64::from(off - from.0), f64::from(to.0 - on));
        let far = first.abs() / pa + second.abs() / pb;
        legs.push(way::part_way(first, pa, far, runs, Ends { runs_on: false, into: true }));
        let mut then = vec![way::part_way(second, pb, far, runs, Ends { runs_on: true, into: false })];
        then.extend(sits_down);
        vec![part(begins, a, legs), part((on, to.1), b, then)]
    }

    /// Where its window is once that is done.
    pub fn ends(&self, now: Now, errand: &Errand) -> Spot {
        match errand {
            Errand::To { spot, .. } => *spot,
            Errand::Stroll { .. } => {
                let d = self.display_of(now.at).unwrap_or(&self.displays[0]);
                self.spot(self.standing(now.at, now.side, d), None, false, d)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::super::edge::LINES;
    use super::*;
    use crate::pets::ScreenRect;

    /// Lens's own screen with its Dock at the foot, a sharper one to the right of it, and one like it to the left.
    const HOME: Display = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 1048), scale: 1.0 };
    const SHARP: Display = Display { x: 1920, y: 0, w: 2560, h: 1600, work: (1920, 0, 2560, 1600), scale: 1.75 };
    const LEFT: Display = Display { x: -1920, y: 0, w: 1920, h: 1080, work: (-1920, 0, 1920, 1080), scale: 1.0 };
    const DOCK: ScreenRect = (560, 1006, 1360, 1070);
    /// On the floor of `HOME`, and on the Dock.
    const FLOOR: i32 = 1080 - 440 + 34;
    const ON_DOCK: i32 = 1006 - 440 + 34;

    fn room(displays: &[Display]) -> Room {
        Room { displays: displays.to_vec(), home: 0, dock: Some(DOCK), away: false, big: 1.0, lines: LINES }
    }
    fn at(x: i32, y: i32) -> Now {
        Now { at: (x, y), side: None }
    }
    /// Where it ends up, or why it stays.
    fn to(r: &Room, goal: Goal, way: (i8, i8), now: Now, pointer: (i32, i32)) -> Result<(i32, i32), Went> {
        let some = |v: i8| (v != 9).then_some(v);
        match r.find(goal, (some(way.0), some(way.1)), now, Some(pointer))? {
            Errand::To { spot, .. } => Ok(spot.at),
            Errand::Stroll { dx, .. } => Ok((now.at.0 + dx, now.at.1)),
        }
    }
    const AS_IT_IS: (i8, i8) = (9, 9);

    #[test]
    fn it_stops_beside_the_pointer_on_the_side_it_comes_from() {
        let r = room(&[HOME]);
        // Its middle is 89 px from the pointer, and its chest level with it.
        let level = 500 + 104 - (440 - 34);
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(12, FLOOR), (900, 500)), Ok((900 - 89 - 150, level)));
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(1500, FLOOR), (900, 500)), Ok((900 + 89 - 150, level)));
        // By the side of the screen there is room on one side only.
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(12, FLOOR), (100, 500)).map(|p| p.0), Ok(100 + 89 - 150));
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(1500, FLOOR), (1900, 500)).map(|p| p.0), Ok(1920 - 300), "all of its window stays on the screen");
        // Near the top and the foot it stays on the screen, and it stands on the Dock, not before its apps.
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(12, FLOOR), (900, 3)).map(|p| p.1), Ok(32 - 220));
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(12, FLOOR), (900, 1070)).map(|p| p.1), Ok(ON_DOCK));
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(12, ON_DOCK), (300, 1070)).map(|p| p.1), Ok(FLOOR));
        assert_eq!(to(&r, Goal::Pointer, AS_IT_IS, at(660, level + 10), (900, 500)), Err(Went::Here));
        // On the sharper screen it is that much further off.
        let both = room(&[HOME, SHARP]);
        assert_eq!(to(&both, Goal::Pointer, AS_IT_IS, at(12, FLOOR), (3000, 800)).map(|p| p.0), Ok(3000 - (131 + 25) - 262));
        assert_eq!(r.find(Goal::Pointer, (None, None), at(12, FLOOR), None), Err(Went::No));
    }

    /// Its body and what it says, once it is there to show something: left, top, right, foot.
    fn boxes(r: &Room, spot: Spot, d: &Display) -> [[i32; 4]; 2] {
        let (mid, line, big, s) = (spot.at.0 + r.size_on(d).0 / 2, spot.at.1 + r.soles(d), r.px_on(d), d.scale);
        let head = line - px(152.0, big);
        let words = if spot.under { [line + px(4.0, s), line + px(170.0, s)] } else { [head - px(26.0, big) - px(166.0, s), head - px(26.0, big)] };
        [[mid - px(26.0, big), head, mid + px(26.0, big), line], [mid - px(136.0, s), words[0], mid + px(136.0, s), words[1]]]
    }
    /// How much of the thing is behind that box, from 0 to 1.
    fn covers(b: [i32; 4], thing: [i32; 4]) -> f64 {
        let (w, h) = (b[2].min(thing[0] + thing[2]) - b[0].max(thing[0]), b[3].min(thing[1] + thing[3]) - b[1].max(thing[1]));
        f64::from(w.max(0)) * f64::from(h.max(0)) / (f64::from(thing[2]) * f64::from(thing[3]))
    }
    fn shows(r: &Room, thing: [i32; 4], now: Now) -> Spot {
        match r.by(thing, false, now) {
            Ok(Errand::To { spot, .. }) => spot,
            other => panic!("{thing:?}: {other:?}"),
        }
    }

    #[test]
    fn it_shows_a_thing_from_beside_it_and_hides_none_of_it() {
        for d in [HOME, SHARP] {
            for big in [0.75, 1.0, 1.4, 1.9, 2.5] {
                let r = Room { big, ..room(&[HOME, SHARP]) };
                let s = d.scale;
                for (w, h) in [(24.0, 24.0), (60.0, 28.0), (140.0, 32.0), (700.0, 34.0), (1500.0, 40.0)] {
                    for (across, down) in (0..=8).flat_map(|x| (0..=8).map(move |y| (f64::from(x) / 8.0, f64::from(y) / 8.0))) {
                        let (w, h) = (px(w, s).min(d.w as i32), px(h, s));
                        let x = d.x + (across * f64::from(d.w as i32 - w)) as i32;
                        let y = d.work.1 + (down * f64::from(d.work.3 as i32 - h)) as i32;
                        for now in [at(12, FLOOR), at(1500, 200), at(2600, 500)] {
                            if r.by([x, y, w, h], false, now) == Err(Went::Here) {
                                continue;
                            }
                            let spot = shows(&r, [x, y, w, h], now);
                            let [body, words] = boxes(&r, spot, &d);
                            let all = (big, d.scale, [x, y, w, h], spot);
                            // Larger than usual, it can have no place at all that is free by a thing as wide as that.
                            let some = if big > 1.0 && w > px(1000.0, s) { 0.1 } else { 0.0 };
                            assert!(covers(body, [x, y, w, h]) + covers(words, [x, y, w, h]) <= some, "{all:?} {body:?} {words:?}");
                            assert!(body[0] >= d.x && body[2] <= right(&d) && body[1] >= d.work.1 && body[3] <= d.y + d.h as i32, "{all:?} {body:?}");
                            assert!(words[0] >= d.x && words[2] <= right(&d) && words[1] >= d.work.1 && words[3] <= d.y + d.h as i32, "{all:?} {words:?}");
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn it_goes_to_the_nearer_side_and_under_a_thing_that_is_as_wide_as_the_screen() {
        let r = room(&[HOME]);
        let mid = |s: Spot| s.at.0 + 150;
        // A button in a tool bar at the top: from the left it stops on its left, and talks under its feet.
        let bold = [900, 60, 32, 32];
        let there = shows(&r, bold, at(12, FLOOR));
        assert_eq!((mid(there), there.at.1, there.under), (900 - 89, 32 - 220, true), "as high as it can go");
        assert_eq!(mid(shows(&r, bold, at(1500, FLOOR))), 932 + 89);
        assert_eq!(r.by(bold, false, Now { at: there.at, side: None }), Err(Went::Here));
        // In the corner there is one side only.
        assert_eq!(mid(shows(&r, [1874, 32, 46, 32], at(1500, FLOOR))), 1770, "all of its window stays on the screen");
        assert_eq!(mid(shows(&r, [0, 400, 40, 40], at(1500, FLOOR))), 150);
        // An address bar from one side to the other: under it, with a hand up.
        let bar = shows(&r, [100, 90, 1720, 36], at(12, FLOOR));
        assert_eq!((mid(bar), bar.at.1 + 406, bar.under), (960, 126 + 208, true));
        // What is in the taskbar or in the Dock it shows from the floor there.
        let start = shows(&r, [700, 1012, 44, 44], at(12, 300));
        assert!((mid(start), start.at.1) == (700 - 89, ON_DOCK) && !start.under, "{start:?}");
        assert!(matches!(r.by(bold, false, at(12, FLOOR)), Ok(Errand::To { runs: true, .. })));
        assert!(matches!(r.by([500, 700, 32, 32], false, at(12, FLOOR)), Ok(Errand::To { runs: false, .. })));
        assert_eq!(r.by([5000, 60, 32, 32], false, at(12, FLOOR)), Err(Went::No), "on no screen");
    }

    #[test]
    fn it_keeps_out_of_the_menu_that_opens() {
        let r = room(&[HOME]);
        let open = |thing: [i32; 4], now| match r.by(thing, true, now) {
            Ok(Errand::To { spot, .. }) => spot,
            other => panic!("{other:?}"),
        };
        // "File" in the corner: past the menu. In the middle of the bar, on the other side of it.
        for (thing, now, from, to) in [([10, 60, 44, 28], at(12, FLOOR), 310, 480), ([800, 60, 44, 28], at(12, FLOOR), 600, 790), ([800, 60, 44, 28], at(1500, FLOOR), 1100, 1300)] {
            let spot = open(thing, now);
            let [body, words] = boxes(&r, spot, &HOME);
            assert!((from..to).contains(&(spot.at.0 + 150)), "{thing:?}: {spot:?}");
            assert!(covers(body, [thing[0], 88, 300, 380]) == 0.0 && covers(words, thing) == 0.0, "{spot:?}");
        }
    }

    #[test]
    fn up_to_the_top_and_back_its_window_is_long_all_the_way() {
        let r = room(&[HOME]);
        let from = at(12, FLOOR);
        let errand = r.by([900, 60, 32, 32], false, from).unwrap();
        let there = r.ends(from, &errand);
        let parts = r.way(from, false, &errand);
        assert_eq!((parts.len(), parts[0].size, there.size), (1, (300, 660), (300, 660)));
        assert_eq!(*stops(&parts).last().unwrap(), there.at);
        let back = r.find(Goal::Corner, (None, None), Now { at: there.at, side: None }, None).unwrap();
        assert_eq!(r.way(Now { at: there.at, side: None }, false, &back)[0].size, (300, 660));
        assert_eq!(r.ends(from, &back).size, (300, 440));
    }

    #[test]
    fn it_goes_to_any_part_of_the_screen_and_a_little_that_way() {
        let r = room(&[HOME]);
        let part = |x, y, now| to(&r, Goal::Part, (x, y), now, (0, 0));
        assert_eq!(part(-1, 9, at(900, ON_DOCK)), Ok((12, FLOOR)), "off the Dock it stands on the floor there");
        assert_eq!(part(1, 9, at(12, FLOOR)), Ok((1920 - 300 - 12, FLOOR)));
        assert_eq!(part(0, 9, at(12, FLOOR)), Ok((810, ON_DOCK)), "the Dock is in the middle");
        assert_eq!(part(1, 9, at(12, 200)), Ok((1608, 200)), "in the air it stays as high as it is");
        assert_eq!(part(1, -1, at(12, FLOOR)), Ok((1608, 32 - 220)));
        assert_eq!(part(9, 1, at(900, 200)), Ok((900, ON_DOCK)));
        assert_eq!(part(0, 0, at(12, 200)), Ok((810, 32 + 524 - 330)));
        assert_eq!(part(-1, 9, at(20, FLOOR)), Err(Went::Here));
        let bit = |x, y, now| to(&r, Goal::Bit, (x, y), now, (0, 0));
        assert_eq!(bit(-1, 0, at(300, FLOOR)), Ok((180, FLOOR)));
        assert_eq!(bit(1, 0, at(400, FLOOR)), Ok((520, ON_DOCK)), "up onto the Dock");
        assert_eq!(bit(0, -1, at(300, FLOOR)), Ok((300, FLOOR - 90)));
        assert_eq!(bit(-1, 0, at(12, FLOOR)), Err(Went::No), "the side of the screen is there");
        assert_eq!(bit(0, 1, at(12, FLOOR)), Err(Went::No));
        assert_eq!(to(&r, Goal::Corner, AS_IT_IS, at(900, 300), (0, 0)), Ok((12, FLOOR)));
        assert_eq!(to(&r, Goal::Corner, AS_IT_IS, at(12, FLOOR - 20), (0, 0)), Err(Went::Here));
        // Twice as large it goes twice as far.
        let large = Room { big: 2.0, ..room(&[HOME]) };
        assert_eq!(to(&large, Goal::Bit, (1, 0), at(300, 300), (0, 0)), Ok((540, 300)));
    }

    #[test]
    fn out_of_the_way_is_the_corner_the_pointer_isnt_in() {
        let r = room(&[HOME]);
        assert_eq!(to(&r, Goal::Aside, AS_IT_IS, at(800, 300), (400, 500)), Ok((1608, FLOOR)));
        assert_eq!(to(&r, Goal::Aside, AS_IT_IS, at(800, 300), (1400, 500)), Ok((12, FLOOR)));
        assert_eq!(to(&r, Goal::Aside, AS_IT_IS, at(1608, FLOOR), (400, 500)), Ok((12, FLOOR)), "it is in the way there as well");
    }

    #[test]
    fn a_walk_goes_where_there_is_more_room_on_the_floor_it_is_on() {
        let r = room(&[HOME]);
        let goes = |goal, now| r.find(goal, (None, None), now, None);
        assert_eq!(goes(Goal::Walk, at(12, 200)), Ok(Errand::Stroll { dx: 620, runs: false }));
        assert_eq!(goes(Goal::Run, at(1608, 200)), Ok(Errand::Stroll { dx: -1400, runs: true }));
        // On the Dock it stays on the Dock, and beside it on the floor.
        assert_eq!(goes(Goal::Walk, at(500, ON_DOCK)), Ok(Errand::Stroll { dx: 620, runs: false }));
        assert_eq!(goes(Goal::Run, at(500, ON_DOCK)), Ok(Errand::Stroll { dx: 1360 - 40 - 150 - 500, runs: true }));
        assert_eq!(goes(Goal::Walk, at(12, FLOOR)), Ok(Errand::Stroll { dx: 560 - 40 - 150 - 12, runs: false }));
        let wide = Room { dock: Some((260, 1006, 1660, 1070)), ..room(&[HOME]) };
        assert_eq!(wide.find(Goal::Walk, (None, None), at(12, FLOOR), None), Err(Went::No));
        assert!(Room { away: true, ..wide }.find(Goal::Walk, (None, None), at(12, FLOOR), None).is_ok(), "past where the Dock was");
        let end = r.ends(at(500, ON_DOCK), &Errand::Stroll { dx: 620, runs: false });
        assert_eq!((end.at, end.side), ((500, ON_DOCK), None), "it is back where it was");
    }

    #[test]
    fn it_goes_to_the_dock_or_says_why_not() {
        let r = room(&[HOME, SHARP]);
        let dock = |r: &Room, now| r.find(Goal::Dock, (None, None), now, None);
        let Ok(Errand::To { spot, .. }) = dock(&r, at(12, FLOOR)) else { panic!() };
        assert_eq!((spot.at, spot.side), ((560 + 48 - 150, ON_DOCK + 39), Some(Side::Dock)));
        assert!(matches!(dock(&r, at(2400, 300)), Ok(Errand::To { spot, .. }) if spot.size == (300, 440)), "from another screen as well");
        assert_eq!(dock(&r, Now { at: spot.at, side: spot.side }), Err(Went::Here));
        assert_eq!(dock(&Room { dock: None, ..room(&[HOME]) }, at(12, FLOOR)), Err(Went::Nodock));
        assert_eq!(dock(&Room { dock: Some((4, 200, 68, 900)), ..room(&[HOME]) }, at(12, FLOOR)), Err(Went::Side));
        assert_eq!(dock(&Room { dock: Some((400, 40, 1500, 100)), ..room(&[HOME]) }, at(12, FLOOR)), Err(Went::Side));
        assert_eq!(dock(&Room { dock: Some((920, 1006, 1000, 1070)), ..room(&[HOME]) }, at(12, FLOOR)), Err(Went::Small));
        // And up from it: it stands on the Dock.
        let sat = Now { at: spot.at, side: spot.side };
        assert_eq!(to(&r, Goal::Off, AS_IT_IS, sat, (0, 0)), Ok((spot.at.0, ON_DOCK)));
        assert_eq!(to(&r, Goal::Off, AS_IT_IS, at(12, FLOOR), (0, 0)), Err(Went::No));
        let legs = r.way(sat, false, &r.find(Goal::Off, (None, None), sat, None).unwrap());
        assert_eq!(legs[0].legs, [Leg::seat(-39.0, 1.0)]);
    }

    #[test]
    fn the_other_screen_is_the_next_one_or_the_one_on_that_side() {
        let three = room(&[HOME, SHARP, LEFT]);
        let next = |x, now| to(&three, Goal::Screen, (x, 9), now, (0, 0));
        assert_eq!(next(9, at(810, FLOOR)), Ok((1920 + 1280 - 262, 1600 - 770 + 60)), "in the middle of that floor too");
        assert_eq!(next(9, at(1920 + 1280 - 262, 400)).map(|p| p.0), Ok(-1920 + 960 - 150), "round to the first");
        assert_eq!(next(-1, at(810, ON_DOCK)), Ok((-960 - 150, 1080 - 440 + 34)));
        assert_eq!(next(-1, at(-900, FLOOR)), Err(Went::No));
        assert_eq!(next(0, at(-960 - 150, 1080 - 440 + 34)), Ok((810, ON_DOCK)), "back to the main one");
        assert_eq!(next(0, at(12, FLOOR)), Err(Went::Here));
        assert_eq!(to(&room(&[HOME]), Goal::Screen, AS_IT_IS, at(810, FLOOR), (0, 0)), Err(Went::One));
    }

    /// Where its window is after each part of the way.
    fn stops(parts: &[Part]) -> Vec<(i32, i32)> {
        parts.iter().map(|p| { let (x, y) = way::moved(&p.legs, 1e3); (p.from.0 + x.round() as i32, p.from.1 + y.round() as i32) }).collect()
    }

    #[test]
    fn it_gets_there_whatever_is_in_between() {
        let r = room(&[HOME, SHARP, LEFT]);
        let kinds = |p: &Part| p.legs.iter().map(|l| l.kind).collect::<Vec<_>>();
        use way::Kind::{Feet, Leap, Seat, Wait};
        let sent = |now: Now, goal, way: (i8, i8), pointer| {
            let some = |v: i8| (v != 9).then_some(v);
            let errand = r.find(goal, (some(way.0), some(way.1)), now, Some(pointer)).unwrap();
            let parts = r.way(now, false, &errand);
            assert_eq!(*stops(&parts).last().unwrap(), r.ends(now, &errand).at, "{goal:?}");
            parts
        };
        // Along the floor and up onto the Dock, where it sits down.
        let dock = sent(at(12, FLOOR), Goal::Dock, AS_IT_IS, (0, 0));
        assert_eq!((dock.len(), kinds(&dock[0])), (1, vec![Feet, Leap, Seat]));
        // Up from there first.
        let sat = Now { at: (800, ON_DOCK + 39), side: Some(Side::Dock) };
        assert_eq!(kinds(&sent(sat, Goal::Corner, AS_IT_IS, (0, 0))[0])[0], Seat);
        // Out from behind an edge, and up from the floor.
        let peeks = Now { at: (0, 300), side: Some(Side::Left) };
        assert_eq!(kinds(&sent(peeks, Goal::Part, (1, 9), (0, 0))[0]), [Wait, Feet]);
        let errand = r.find(Goal::Part, (Some(1), None), at(12, 300), None).unwrap();
        assert_eq!(r.way(at(12, 300), true, &errand)[0].legs[0], Leg::wait(GETS_UP, 1.0));
        // Straight across to a screen that is like this one.
        let left = sent(at(300, FLOOR), Goal::Pointer, AS_IT_IS, (-1000, 700));
        assert_eq!((left.len(), kinds(&left[0])), (1, vec![Feet, Leap]));
        // Off the side of this one and in at the side of the sharper one, on the run all the way.
        let sharp = sent(at(900, 300), Goal::Pointer, AS_IT_IS, (3200, 900));
        assert_eq!(sharp.len(), 2);
        assert_eq!((sharp[0].size, sharp[1].size, sharp[1].big), ((300, 440), (525, 770), 1.0));
        assert_eq!((sharp[0].legs[0].down, sharp[1].legs[0].up), (0.0, 0.0));
        let off = stops(&sharp)[0];
        assert!((1920 - 160..1920 - 140).contains(&off.0) && off.1 == 300, "its middle is at the side of the screen: {off:?}");
        assert!((1920 - 262..1920 - 240).contains(&sharp[1].from.0), "{:?}", sharp[1].from);
        assert_eq!(sharp[1].from.1, r.ends(at(900, 300), &r.find(Goal::Pointer, (None, None), at(900, 300), Some((3200, 900))).unwrap()).at.1);
        // Windows gives a window the scale of the screen most of it is on.
        for (part, d) in [((off, sharp[0].size), HOME), ((sharp[1].from, sharp[1].size), SHARP)] {
            let all = super::super::edge::shared(part.0, part.1, (d.x, d.y, d.w, d.h));
            assert!(all * 2 > i64::from(part.1 .0) * i64::from(part.1 .1), "{part:?}");
        }
        // And back.
        let back = sent(at(2400, 300), Goal::Pointer, AS_IT_IS, (900, 500));
        assert_eq!(back.iter().map(|p| p.legs[0].dx < 0.0).collect::<Vec<_>>(), [true, true]);
        // A walk is there and back in one go.
        let walk = sent(at(12, 300), Goal::Walk, AS_IT_IS, (0, 0));
        assert_eq!((walk.len(), kinds(&walk[0])), (1, vec![Feet, Wait, Feet]));
    }

    #[test]
    fn to_a_screen_over_this_one_it_goes_by_the_nearest_sides() {
        let over = Display { x: 0, y: -1440, w: 2560, h: 1440, work: (0, -1440, 2560, 1440), scale: 1.5 };
        let r = room(&[HOME, over]);
        let now = at(1300, 300);
        let errand = r.find(Goal::Pointer, (None, None), now, Some((400, -700))).unwrap();
        let parts = r.way(now, false, &errand);
        assert_eq!(parts.len(), 2);
        assert!(parts[0].legs[0].dx > 0.0 && parts[1].legs[0].dx > 0.0 && parts[1].from.0 < 0, "off to the right, in from the left: {parts:?}");
        assert_eq!(stops(&parts)[1], r.ends(now, &errand).at);
    }
}
