//! Where the desktop Buddy stands: on the floor of a screen, on the Dock, or at an edge of the screen
//! (docs/plans/lens-buddy.md, "The desktop"). Let go halfway off the side, off the foot of the screen, or
//! behind the Dock, it stays there and peeks out. Its window stands flush with that edge then, and its page
//! moves the figure so that the edge cuts it (src/surfaces/DeskBuddySurface.tsx). Let go with its feet on the
//! Dock, it sits down on it. Pure, and tested here.

use crate::pets::{Display, ScreenRect};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    Bottom,
    /// On the Dock's edge, its legs over the front. The other three it peeks out from.
    Dock,
}

pub type Area = (i32, i32, u32, u32);

/// Its window at size 1 in logical px, as tauri.conf.json has it, and the figure in it
/// (src/surfaces/deskBuddy.css). What is over the figure is for its bubble and its talk box.
pub const WINDOW: (f64, f64) = (300.0, 440.0);
const FIGURE: (f64, f64) = (150.0, 204.0);
/// The window's own margin round everything in it.
const MARGIN: f64 = 8.0;
/// How high the room over the figure is, for its bubble and its talk box. Up at the top of a screen that part of its window
/// is off the screen, and there they are under it: the window is longer by as much then.
const TALKS: f64 = WINDOW.1 - FIGURE.1 - 2.0 * MARGIN;
/// How small and how big it can be on the desktop.
pub const SIZES: (f64, f64) = (0.6, 2.5);
/// The sizes it has keys and words for (src/buddy/deskSize.ts).
pub const STEPS: [(&str, f64); 5] = [("small", 0.75), ("usual", 1.0), ("large", 1.4), ("huge", 1.9), ("giant", 2.5)];

/// The one next to `big`, or the same at the end of them.
pub fn step(big: f64, up: bool) -> f64 {
    let sizes = STEPS.map(|(_, b)| b);
    let next = if up { sizes.into_iter().find(|b| *b > big + 0.01) } else { sizes.into_iter().rev().find(|b| *b < big - 0.01) };
    next.unwrap_or(big)
}
/// Let go with its middle this near an edge, or past it, it goes behind that edge.
const NEAR: f64 = 40.0;
/// Let go with its feet no higher over the Dock than this, it sits down there.
const OVER: f64 = 24.0;
/// How far its feet, and all of it when it sits, reach to both sides of its middle at size 1.
const FEET: f64 = 24.0;
const SEATED: f64 = 48.0;

/// How far its soles, and the line it sits on, are above the foot of the figure's box at size 1. That goes by
/// the body it has, so its page says.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
pub struct Lines {
    pub soles: f64,
    pub seat: f64,
}

pub const LINES: Lines = Lines { soles: 26.3, seat: 64.7 };

impl Lines {
    /// A page can say anything. These are the lines of some body.
    pub fn fine(&self) -> bool {
        (0.0..=80.0).contains(&self.soles) && (self.soles..=160.0).contains(&self.seat)
    }
}

/// Its window in logical px with the figure `big` times as large.
pub fn window(big: f64) -> (f64, f64) {
    (WINDOW.0.max(FIGURE.0 * big + 2.0 * MARGIN).round(), (WINDOW.1 + FIGURE.1 * (big - 1.0)).round())
}

/// The same on a display with this scale, in px.
pub fn size_at(scale: f64, big: f64) -> (i32, i32) {
    let (w, h) = window(big);
    ((w * scale).round() as i32, (h * scale).round() as i32)
}

/// How much of a window of `size` at `at` is on `screen`, in px.
pub fn shared(at: (i32, i32), size: (i32, i32), screen: Area) -> i64 {
    let span = |v: i32, len: i32, start: i32, room: u32| i64::from((v + len).min(start + room as i32) - v.max(start)).max(0);
    span(at.0, size.0, screen.0, screen.2) * span(at.1, size.1, screen.1, screen.3)
}

/// A corner for the window that keeps all of it inside `work`.
pub fn inside(at: (i32, i32), size: (i32, i32), work: Area) -> (i32, i32) {
    let fit = |v: i32, start: i32, room: u32, need: i32| v.min(start + room as i32 - need).max(start);
    (fit(at.0, work.0, work.2, size.0), fit(at.1, work.1, work.3, size.1))
}

/// Everything it can stand by: the displays, which of them is Lens's own, and the Dock. `big` is how
/// large the person has it.
pub struct Room {
    pub displays: Vec<Display>,
    pub home: usize,
    pub dock: Option<ScreenRect>,
    /// The Dock has slid away for now. What is on it goes along, and comes back up with it.
    pub away: bool,
    pub big: f64,
    pub lines: Lines,
}

/// Where its window stands, how large the figure in it is, and the edge it peeks out from.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Spot {
    pub at: (i32, i32),
    pub size: (i32, i32),
    pub big: f64,
    pub side: Option<Side>,
    /// Its bubble and its talk box are under it, and its window is longer for them.
    pub under: bool,
}

impl Room {
    /// How large it is on that display: as the person has it, or as there is room for.
    pub fn big_on(&self, d: &Display) -> f64 {
        let room = (f64::from(d.work.3) / d.scale - WINDOW.1) / FIGURE.1 + 1.0;
        self.big.min(room.max(SIZES.0))
    }

    pub fn size_on(&self, d: &Display) -> (i32, i32) {
        size_at(d.scale, self.big_on(d))
    }

    /// How far the top of its window can be over the top of the screen, in px.
    pub fn over(&self, d: &Display) -> i32 {
        (TALKS * d.scale).round() as i32
    }

    /// Whether its bubble has no room over its head there.
    pub fn at_top(&self, at: (i32, i32)) -> bool {
        self.display_of(at).is_some_and(|d| at.1 < d.work.1)
    }

    /// How large its window is there, longer for what it says under it or not.
    pub fn long(&self, d: &Display, under: bool) -> (i32, i32) {
        let (w, h) = self.size_on(d);
        (w, if under { h + self.over(d) } else { h })
    }

    /// It standing at `at` on that display. `under`: what it says goes under it, also where there is room over it.
    pub fn spot(&self, at: (i32, i32), side: Option<Side>, under: bool, d: &Display) -> Spot {
        let under = under || at.1 < d.work.1;
        Spot { at, size: self.long(d, under), big: self.big_on(d), side, under }
    }

    /// From the window's corner to the figure's middle, in px.
    pub fn middle(&self, d: &Display) -> (i32, i32) {
        let (big, size) = (self.big_on(d), self.size_on(d));
        (size.0 / 2, size.1 - ((MARGIN + FIGURE.1 * big / 2.0) * d.scale) as i32)
    }

    /// From the window's top down to its soles, in px.
    pub fn soles(&self, d: &Display) -> i32 {
        self.size_on(d).1 - up(self.lines.soles, self.big_on(d), d.scale)
    }

    /// How far down it comes from standing on the Dock to sitting on it, in px.
    pub fn sits_down(&self, d: &Display) -> i32 {
        let big = self.big_on(d);
        up(self.lines.seat, big, d.scale) - up(self.lines.soles, big, d.scale)
    }

    /// The Dock at the foot of that display: how far it goes to the left, its top line, and how far to the
    /// right. One that has slid away leaves the foot of the screen.
    pub fn ledge(&self, d: &Display) -> Option<(i32, i32, i32)> {
        let (from, top, to, bottom) = self.dock?;
        let (foot, work_ends) = (d.y + d.h as i32, d.work.1 + d.work.3 as i32);
        let there = (d.x..d.x + d.w as i32).contains(&((from + to) / 2)) && (d.y + d.h as i32 / 2..foot).contains(&top) && to - from > bottom - top;
        there.then_some((from, if self.away { work_ends } else { top }, to))
    }

    /// The floor for someone whose middle is at `x`: the Dock where that is under its feet, else the foot of
    /// what Windows leaves for apps.
    pub fn floor(&self, x: i32, d: &Display) -> i32 {
        let feet = (FEET * self.big_on(d) * d.scale) as i32;
        match self.ledge(d) {
            Some((from, line, to)) if (from - feet..=to + feet).contains(&x) => line,
            _ => d.work.1 + d.work.3 as i32,
        }
    }

    /// The nearest corner to `at` with its window on that display. Once the foot of its window is down to the
    /// floor it stands on it, and what is under its soles in the window goes below that. Left standing on the
    /// Dock, it is on the floor under it while that has slid away.
    pub fn fits(&self, at: (i32, i32), d: &Display) -> (i32, i32) {
        let (size, soles) = (self.size_on(d), self.soles(d));
        let x = inside(at, size, d.work).0;
        let (mid, floor) = (x + size.0 / 2, self.floor(x + size.0 / 2, d));
        let on_dock = self.dock.is_some_and(|(from, top, to, _)| (from..to).contains(&mid) && (at.1 + soles - top).abs() <= 2);
        let y = if at.1 + size.1 >= floor || (self.away && on_dock) { floor - soles } else { at.1 };
        (x, y.max(d.work.1 - self.over(d)))
    }

    /// The display that has most of the figure with its window at `at`, by the `area` of it that counts. Where
    /// none of the figure is on one, the display that has most of its window.
    fn most(&self, at: (i32, i32), area: impl Fn(&Display) -> Area) -> Option<&Display> {
        let from = |top: &dyn Fn(&Display) -> i32| {
            let part = |d: &Display| {
                let ((w, h), top) = (self.size_on(d), top(d));
                shared((at.0, at.1 + top), (w, h - top), area(d)) as f64 / (f64::from(w) * f64::from(h - top))
            };
            self.displays.iter().map(|d| (d, part(d))).filter(|(_, p)| *p > 0.0).max_by(|a, b| a.1.total_cmp(&b.1)).map(|(d, _)| d)
        };
        from(&|d| self.over(d)).or_else(|| from(&|_| 0))
    }

    pub fn display_of(&self, at: (i32, i32)) -> Option<&Display> {
        self.most(at, |d| (d.x, d.y, d.w, d.h))
    }

    /// Where its window goes: where it was left, on the display that had most of it, or on the floor of Lens's
    /// own display, `gap` from its left side (notifications and "Needs your OK" have the bottom right).
    /// Peeking out from `side` where that can hide it, or sitting on the Dock.
    pub fn stand(&self, left: Option<[i32; 2]>, side: Option<Side>, gap: f64) -> Option<Spot> {
        let there = left.and_then(|[x, y]| self.most((x, y), |d| d.work).map(|d| (d, (x, y))));
        let (d, at) = match there {
            Some(there) => there,
            None => {
                let d = self.displays.get(self.home).or_else(|| self.displays.first())?;
                let gap = (gap * d.scale).round() as i32;
                (d, (d.work.0 + gap, d.y + d.h as i32))
            }
        };
        let at = self.fits(at, d);
        let behind = side.and_then(|s| self.display_of(at).and_then(|d| self.stands(s, at, d)).map(|at| (at, s)));
        Some(match behind {
            Some((at, side)) => self.spot(at, Some(side), false, d),
            None => self.spot(at, None, false, d),
        })
    }

    /// Where it stands beside something it shows, as near to that as there is room for now.
    pub fn visits(&self, at: (i32, i32), under: bool) -> Option<Spot> {
        let d = self.display_of(at)?;
        Some(self.spot(self.fits(at, d), None, under, d))
    }

    /// Where its window stands to peek out from `side`, or to sit on the Dock, as near to `at` as that goes.
    /// None where the edge can't hide it (another display begins there, or it isn't behind the Dock), and
    /// where there is no Dock, or no room on it.
    pub fn stands(&self, side: Side, at: (i32, i32), d: &Display) -> Option<(i32, i32)> {
        let (size, middle) = (self.size_on(d), self.middle(d));
        let (x, y) = self.fits(at, d);
        let mid = (x + middle.0, y + middle.1);
        let (right, foot) = (d.x + d.w as i32, d.y + d.h as i32);
        let work_ends = (d.work.0 + d.work.2 as i32, d.work.1 + d.work.3 as i32);
        let nothing_at = |px: i32, py: i32| !self.displays.iter().any(|o| (o.x..o.x + o.w as i32).contains(&px) && (o.y..o.y + o.h as i32).contains(&py));
        match side {
            Side::Left => (d.work.0 == d.x && nothing_at(d.x - 1, mid.1)).then_some((d.x, y)),
            Side::Right => (work_ends.0 == right && nothing_at(right, mid.1)).then_some((right - size.0, y)),
            Side::Bottom => {
                let reach = self.cover(d);
                match self.ledge(d) {
                    Some((from, line, to)) if from <= mid.0 - reach && mid.0 + reach <= to => (line - size.1 >= d.y).then_some((x, line - size.1)),
                    // Half behind the Dock and half beside it is no place.
                    Some((from, _, to)) if !self.away && from < mid.0 + reach && mid.0 - reach < to => None,
                    _ => (work_ends.1 == foot && nothing_at(mid.0, foot)).then_some((x, foot - size.1)),
                }
            }
            Side::Dock => {
                let (from, line, to) = self.ledge(d)?;
                let (reach, y) = ((SEATED * self.big_on(d) * d.scale) as i32, line - self.soles(d) + self.sits_down(d));
                (to - from >= 2 * reach && y >= d.y).then(|| (mid.0.clamp(from + reach, to - reach) - middle.0, y))
            }
        }
    }

    /// The Dock hides it only where it reaches this far to both sides of its middle.
    fn cover(&self, d: &Display) -> i32 {
        (FIGURE.0 / 2.0 * self.big_on(d) * d.scale) as i32
    }

    /// The edge it was let go at, or on, with the pointer at `cursor`, and where its window stands there.
    pub fn tucked(&self, at: (i32, i32), cursor: Option<(i32, i32)>) -> Option<(Side, (i32, i32))> {
        let d = self.display_of(at)?;
        let (size, middle) = (self.size_on(d), self.middle(d));
        let mid = (at.0 + middle.0, at.1 + middle.1);
        let near = (NEAR * d.scale) as i32;
        // The pointer stops at the edge of the screen, so held by its side its middle can't get there.
        let pushed = |side: Side| {
            cursor.is_some_and(|(x, y)| match side {
                Side::Left => x <= d.x + 1,
                Side::Right => x >= d.x + d.w as i32 - 2,
                Side::Bottom => y >= d.y + d.h as i32 - 2,
                Side::Dock => false,
            })
        };
        [Side::Left, Side::Right, Side::Bottom, Side::Dock].into_iter().find_map(|side| {
            let stand = self.stands(side, at, d)?;
            let past = match side {
                Side::Left => mid.0 - stand.0 <= near,
                Side::Right => stand.0 + size.0 - mid.0 <= near,
                Side::Bottom => stand.1 + size.1 - mid.1 <= near,
                Side::Dock => {
                    let (from, line, to) = self.ledge(d)?;
                    !self.away && (from..to).contains(&mid.0) && at.1 + self.soles(d) >= line - (OVER * d.scale) as i32
                }
            };
            (past || pushed(side)).then_some((side, stand))
        })
    }

    /// Asked to peek out from `side`: from where it is, or from the nearest place it can.
    pub fn sent(&self, side: Side, at: (i32, i32)) -> Option<(i32, i32)> {
        let d = self.display_of(at)?;
        self.stands(side, at, d).or_else(|| {
            let (from, _, to, _) = self.dock.filter(|_| side == Side::Bottom)?;
            let (half, reach) = (self.middle(d).0, self.cover(d) + 1);
            if to - from < 2 * reach {
                return None;
            }
            self.stands(side, ((at.0 + half).clamp(from + reach, to - reach) - half, at.1), d)
        })
    }

    /// Where its window goes to be `big`, with its feet where they are.
    pub fn resized(&self, at: (i32, i32), big: f64) -> (i32, i32) {
        let Some(d) = self.display_of(at) else { return at };
        let (was, now) = (self.size_on(d), size_at(d.scale, big));
        (at.0 + (was.0 - now.0) / 2, at.1 + self.soles(d) - (now.1 - up(self.lines.soles, big, d.scale)))
    }
}

/// How far up from the foot of its window a line of the figure's box is, in px.
fn up(line: f64, big: f64, scale: f64) -> i32 {
    ((MARGIN + line * big) * scale).round() as i32
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lens's own display with its Dock at the foot, and one to the right of it with nothing on it.
    const HOME: Display = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
    const NEXT: Display = Display { x: 1920, y: 0, w: 2560, h: 1440, work: (1920, 0, 2560, 1440), scale: 1.5 };
    const DOCK: Option<ScreenRect> = Some((560, 1006, 1360, 1070));

    fn room(displays: &[Display], dock: Option<ScreenRect>) -> Room {
        Room { displays: displays.to_vec(), home: 0, dock, away: false, big: 1.0, lines: LINES }
    }
    /// The foot of its window is this far under its soles, and under the line it sits on.
    const UNDER: (i32, i32) = (34, 73);

    #[test]
    fn it_first_stands_bottom_left_on_lenss_own_display() {
        let both = room(&[HOME, NEXT], DOCK);
        let first = |r: Room| r.stand(None, None, 12.0).map(|s| (s.at, s.size));
        assert_eq!(first(both), Some(((12, 1000 - 440 + UNDER.0), (300, 440))), "with its soles on the floor");
        assert_eq!(first(Room { home: 1, ..room(&[HOME, NEXT], DOCK) }), Some(((1920 + 18, 1440 - 660 + 51), (450, 660))));
        assert_eq!(first(room(&[], None)), None);
    }

    #[test]
    fn it_stays_where_it_was_left_and_never_off_the_screen() {
        let both = room(&[HOME, NEXT], DOCK);
        let at = |r: &Room, x, y| r.stand(Some([x, y]), None, 12.0).map(|s| (s.at, s.size));
        assert_eq!(at(&both, 100, 200), Some(((100, 200), (300, 440))));
        assert_eq!(at(&both, 500, -400), Some(((500, 32 - 220), (300, 660))), "let go above the screen, its hat is at the top of it");
        assert_eq!(at(&both, 1900, 100), Some(((1920, 100), (450, 660))), "most of it was on the other one");
        let one = room(&[HOME], DOCK);
        assert_eq!(at(&one, -80, 700).map(|s| s.0), Some((0, 560 + UNDER.0)));
        assert_eq!(at(&one, 3000, 100).map(|s| s.0), Some((12, 560 + UNDER.0)), "that display is gone");
        // Over the Dock that is its floor, and beside it the foot of the screen.
        assert_eq!(at(&one, 800, 700).map(|s| s.0), Some((800, 1006 - 440 + UNDER.0)));
        assert_eq!(at(&one, 100, 555).map(|s| s.0), Some((100, 555)));
        assert_eq!(at(&one, 100, 565).map(|s| s.0), Some((100, 560 + UNDER.0)), "a little over the floor it stands on it");
        let all = Display { work: (0, 0, 1920, 1080), ..HOME };
        assert_eq!(at(&room(&[all], DOCK), 800, 640).map(|s| s.0), Some((800, 1006 - 440 + UNDER.0)), "it never stands before the Dock's apps");
        let away = Room { away: true, ..room(&[all], DOCK) };
        assert_eq!(at(&away, 800, 1006 - 440 + UNDER.0).map(|s| s.0), Some((800, 1080 - 440 + UNDER.0)), "the Dock it stands on slid away under it");
        assert_eq!(at(&away, 800, 500).map(|s| s.0), Some((800, 500)));
        assert_eq!(at(&room(&[all], DOCK), 100, 900).map(|s| s.0), Some((100, 1080 - 440 + UNDER.0)));
    }

    #[test]
    fn at_the_top_of_a_screen_it_talks_under_its_feet() {
        // A sharper screen stands over Lens's own.
        let over = Display { x: 0, y: -1440, w: 2560, h: 1440, work: (0, -1440, 2560, 1440), scale: 1.5 };
        let r = room(&[HOME, over], DOCK);
        let at = |x, y| r.stand(Some([x, y]), None, 12.0).unwrap();
        let top = at(800, 32 - 220);
        assert_eq!((top.at, top.size, top.under), ((800, -188), (300, 660), true), "it is on the screen that has its body");
        assert_eq!((at(800, 32).size, at(800, 32).under), ((300, 440), false));
        assert_eq!((at(800, 31).size, at(800, 31).under), ((300, 660), true));
        // Windows gives a window the scale of the screen most of it is on.
        for (spot, d) in [(top, HOME), (r.visits((900, 640), true).unwrap(), HOME), (at(800, -1440 - 330), over)] {
            let on = shared(spot.at, spot.size, (d.x, d.y, d.w, d.h));
            assert!(on * 2 > i64::from(spot.size.0) * i64::from(spot.size.1), "{spot:?}");
        }
        assert_eq!(at(800, -1440 - 330).size, (450, 990));
        // Asked to, it talks under its feet anywhere, and it stands on the same floor.
        let shows = r.visits((900, 400), true).unwrap();
        assert_eq!((shows.at, shows.size, shows.under), ((900, 400), (300, 660), true));
        assert_eq!(r.visits((100, 900), false).map(|s| (s.at, s.size)), Some(((100, 560 + UNDER.0), (300, 440))));
        assert!(r.at_top((800, -188)) && !r.at_top((800, 32)) && !r.at_top((9000, 0)));
        // Up there it still goes behind the side of the screen.
        assert_eq!(room(&[HOME], DOCK).stand(Some([0, -100]), Some(Side::Left), 12.0).map(|s| (s.at, s.side, s.under)), Some(((0, -100), Some(Side::Left), true)));
    }

    #[test]
    fn let_go_with_its_feet_on_the_dock_it_sits_down_there() {
        let one = room(&[HOME], DOCK);
        // Its feet a little over the Dock, on it, and a little through it.
        for y in [1006 - 440 + UNDER.0 - 24, 1006 - 440 + UNDER.0, 600, 625] {
            assert_eq!(one.tucked((800, y), None), Some((Side::Dock, (800, 1006 - 440 + UNDER.1))), "{y}");
        }
        assert_eq!(one.tucked((800, 1006 - 440 + UNDER.0 - 26), None), None, "well over it, it stays there");
        assert_eq!(one.tucked((300, 600), None), None, "beside it");
        assert_eq!(one.tucked((430, 600), None), Some((Side::Dock, (560 + 48 - 150, 639))), "at its end it sits a little further in");
        assert_eq!(Room { away: true, ..room(&[HOME], DOCK) }.tucked((800, 600), None), None, "nothing there to sit on just now");
        // Sent there from anywhere, and only where there is room.
        assert_eq!(one.sent(Side::Dock, (100, 100)), Some((560 + 48 - 150, 639)));
        assert_eq!(room(&[HOME], Some((900, 1006, 980, 1070))).sent(Side::Dock, (800, 300)), None);
        assert_eq!(room(&[HOME], None).sent(Side::Dock, (800, 300)), None);
        for beside in [(4, 200, 68, 900), (400, 4, 1500, 60)] {
            assert_eq!(room(&[HOME], Some(beside)).ledge(&HOME), None, "a Dock at the side or the top");
        }
        // Its page says where that line is on the body it has.
        let tall = Room { lines: Lines { soles: 30.0, seat: 80.0 }, ..room(&[HOME], DOCK) };
        assert_eq!(tall.sent(Side::Dock, (800, 100)), Some((800, 1006 - 440 + 88)));
        assert_eq!((tall.sits_down(&HOME), one.sits_down(&HOME)), (50, UNDER.1 - UNDER.0));
    }

    #[test]
    fn the_dock_takes_along_what_is_on_it_when_it_slides_away() {
        let all = Display { work: (0, 0, 1920, 1080), ..HOME };
        for (d, foot) in [(all, 1080), (HOME, 1000)] {
            for side in [Side::Bottom, Side::Dock] {
                let y = |away| Room { away, ..room(&[d], DOCK) }.stand(Some([800, 566]), Some(side), 12.0).map(|s| (s.at.1, s.side)).unwrap();
                assert_eq!((y(false).1, y(true).1), (Some(side), Some(side)));
                assert_eq!(y(true).0 - y(false).0, foot - 1006, "{side:?}");
            }
        }
    }

    #[test]
    fn half_off_the_side_it_peeks_out_from_there() {
        let one = room(&[HOME], DOCK);
        assert_eq!(one.tucked((-130, 300), Some((10, 500))), Some((Side::Left, (0, 300))));
        assert_eq!(one.tucked((1750, 300), Some((1900, 500))), Some((Side::Right, (1620, 300))));
        assert_eq!(one.tucked((-60, 300), Some((90, 500))), None, "only a little off, it steps back onto the screen");
        assert_eq!(one.tucked((-60, 300), Some((0, 500))), Some((Side::Left, (0, 300))), "held by its side, the pointer can't go further");
    }

    #[test]
    fn where_another_display_begins_it_walks_over() {
        let both = room(&[HOME, NEXT], DOCK);
        assert_eq!(both.tucked((1750, 300), None), None);
        assert_eq!(both.stands(Side::Left, (1950, 300), &NEXT), None);
        assert_eq!(both.tucked((4300, 300), None), Some((Side::Right, (4480 - 450, 300))));
        assert_eq!(both.display_of((1700, 300)), Some(&HOME));
        assert_eq!(both.display_of((1900, 300)), Some(&NEXT));
        assert_eq!(both.display_of((-9000, 300)), None);
    }

    #[test]
    fn behind_the_dock_its_top_edge_cuts_it() {
        let one = room(&[HOME], DOCK);
        assert_eq!(one.tucked((800, 640), None), Some((Side::Bottom, (800, 1006 - 440))));
        assert_eq!(one.tucked((800, 560), None), None, "standing over the Dock isn't behind it");
        assert_eq!(one.tucked((300, 700), None), None, "beside the Dock there is nothing to hide behind");
        assert_eq!(room(&[HOME], None).tucked((800, 640), None), None, "somebody else keeps that strip of the screen");
        assert_eq!(room(&[HOME, NEXT], DOCK).tucked((2500, 1200), None), Some((Side::Bottom, (2500, 1440 - 660))), "no Dock there: the foot of the screen");
        // Where the Dock floats over a foot of the screen that is free, it is behind that, or beside it, not half of each.
        let all = room(&[Display { work: (0, 0, 1920, 1080), ..HOME }], DOCK);
        assert_eq!(all.tucked((800, 700), None), Some((Side::Bottom, (800, 566))));
        assert_eq!(all.tucked((100, 760), None), Some((Side::Bottom, (100, 640))));
        assert_eq!(all.stands(Side::Bottom, (400, 700), &all.displays[0]), None);
    }

    #[test]
    fn asked_to_it_goes_to_the_nearest_place_behind_the_dock() {
        let one = room(&[HOME], DOCK);
        assert_eq!(one.sent(Side::Bottom, (100, 300)), Some((560 + 76 - 150, 566)));
        assert_eq!(one.sent(Side::Bottom, (1700, 300)), Some((1360 - 76 - 150, 566)));
        assert_eq!(one.sent(Side::Bottom, (800, 300)), Some((800, 566)));
        assert_eq!(room(&[HOME], Some((900, 1006, 1000, 1070))).sent(Side::Bottom, (800, 300)), None, "a Dock with one app is too small");
        assert_eq!(one.sent(Side::Left, (800, 300)), Some((0, 300)));
    }

    #[test]
    fn left_behind_an_edge_it_comes_out_when_that_edge_is_gone() {
        let stand = |dock| room(&[HOME], dock).stand(Some([800, 566]), Some(Side::Bottom), 12.0).map(|s| (s.at, s.side));
        assert_eq!(stand(DOCK), Some(((800, 566), Some(Side::Bottom))));
        assert_eq!(stand(Some((900, 1006, 1000, 1070))), Some(((800, 566 + UNDER.0), None)), "the Dock is too small for it now, so it stands on it");
        assert_eq!(stand(None), Some(((800, 560 + UNDER.0), None)));
    }

    #[test]
    fn made_bigger_it_grows_from_its_feet_and_its_window_with_it() {
        assert_eq!(window(1.0), WINDOW);
        let mut r = room(&[HOME], DOCK);
        let feet = |r: &Room, at: (i32, i32)| (at.0 + r.size_on(&HOME).0 / 2, at.1 + r.soles(&HOME));
        let was = feet(&r, (800, 400));
        for big in [0.75, 1.4, 1.9, 2.5] {
            let at = r.resized((800, 400), big);
            let next = Room { big, ..room(&[HOME], DOCK) };
            assert_eq!(feet(&next, at), was, "{big}");
            assert_eq!(next.stands(Side::Dock, at, &HOME).map(|p| p.1 + next.soles(&HOME)), Some(1006 + next.sits_down(&HOME)), "{big}");
            // Its margins, its bubble and its talk box keep their size.
            let (w, h) = window(big);
            assert!(w >= WINDOW.0 && w >= FIGURE.0 * big + 2.0 * MARGIN && (h - FIGURE.1 * big - (WINDOW.1 - FIGURE.1)).abs() <= 0.5, "{big}");
            let back = next.resized(at, 1.0);
            assert!((back.0 - 800).abs() <= 1 && (back.1 - 400).abs() <= 1, "{big}: {back:?}");
        }
        // Behind the Dock it needs a wider one.
        r.big = 2.5;
        assert_eq!(r.sent(Side::Bottom, (100, 60)), Some((560 + 188 - 195, 1006 - 746)));
        assert_eq!(room(&[HOME], Some((800, 1006, 1100, 1070))).sent(Side::Bottom, (800, 300)).map(|p| p.1), Some(566));
        assert_eq!(Room { big: 2.5, ..room(&[HOME], Some((800, 1006, 1100, 1070))) }.sent(Side::Bottom, (800, 100)), None);
    }

    #[test]
    fn a_step_goes_to_the_next_size_and_stops_at_the_last() {
        let all = |from: f64, up| std::iter::successors(Some(from), |b| Some(step(*b, up))).take(6).collect::<Vec<_>>();
        assert_eq!(all(0.75, true), [0.75, 1.0, 1.4, 1.9, 2.5, 2.5]);
        assert_eq!(all(2.5, false), [2.5, 1.9, 1.4, 1.0, 0.75, 0.75]);
        assert_eq!([step(1.2, true), step(1.2, false)], [1.4, 1.0]);
        assert!(STEPS.iter().all(|(_, b)| (SIZES.0..=SIZES.1).contains(b)));
    }

    #[test]
    fn on_a_small_screen_it_is_as_big_as_there_is_room_for() {
        let laptop = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 48, 1920, 930), scale: 1.5 };
        for big in [1.0, 1.4, 2.5] {
            let r = Room { big, ..room(&[laptop], None) };
            let s = r.stand(Some([300, 100]), None, 12.0).unwrap();
            assert!(s.at.1 >= 48 && s.at.1 + r.soles(&laptop) <= 48 + 930, "{big}: {s:?}");
            assert_eq!(s.big, if big < 1.8 { big } else { (620.0 - 440.0) / 204.0 + 1.0 });
        }
        let tiny = Display { work: (0, 0, 1920, 400), ..laptop };
        assert_eq!(Room { big: 1.0, ..room(&[tiny], None) }.big_on(&tiny), SIZES.0);
    }
}
