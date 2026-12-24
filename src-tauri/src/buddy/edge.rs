//! The desktop Buddy at the edge of the screen (docs/plans/lens-buddy.md, "The desktop"). Let go
//! halfway off the side of the screen, off its foot, or behind the Dock, it stays there and peeks out.
//!
//! Its window never leaves the screen. It stands flush with the edge, and its page moves the figure
//! so that the edge cuts it (src/surfaces/DeskBuddySurface.tsx). Pure, and tested here.

use crate::pets::{Display, ScreenRect};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    Bottom,
}

pub type Area = (i32, i32, u32, u32);

/// Its window at size 1 in logical px, as tauri.conf.json has it, and the figure in it
/// (src/surfaces/deskBuddy.css). What is over the figure is for its bubble and its talk box.
pub const WINDOW: (f64, f64) = (300.0, 440.0);
const FIGURE: (f64, f64) = (150.0, 204.0);
/// The window's own margin round everything in it.
const MARGIN: f64 = 8.0;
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
    pub big: f64,
}

/// Where its window stands, how large the figure in it is, and the edge it peeks out from.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Spot {
    pub at: (i32, i32),
    pub size: (i32, i32),
    pub big: f64,
    pub side: Option<Side>,
}

impl Room {
    /// How large it is on that display: as the person has it, or as there is room for.
    fn big_on(&self, d: &Display) -> f64 {
        let room = (f64::from(d.work.3) / d.scale - WINDOW.1) / FIGURE.1 + 1.0;
        self.big.min(room.max(SIZES.0))
    }

    fn size_on(&self, d: &Display) -> (i32, i32) {
        size_at(d.scale, self.big_on(d))
    }

    /// From the window's corner to the figure's middle, in px.
    fn middle(&self, d: &Display) -> (i32, i32) {
        let (big, size) = (self.big_on(d), self.size_on(d));
        (size.0 / 2, size.1 - ((MARGIN + FIGURE.1 * big / 2.0) * d.scale) as i32)
    }

    /// The display that has most of its window standing at `at`, by the `area` of it that counts.
    fn most(&self, at: (i32, i32), area: impl Fn(&Display) -> Area) -> Option<&Display> {
        let part = |d: &Display| {
            let size = self.size_on(d);
            shared(at, size, area(d)) as f64 / (f64::from(size.0) * f64::from(size.1))
        };
        self.displays.iter().filter(|d| part(d) > 0.0).max_by(|a, b| part(a).total_cmp(&part(b)))
    }

    pub fn display_of(&self, at: (i32, i32)) -> Option<&Display> {
        self.most(at, |d| (d.x, d.y, d.w, d.h))
    }

    /// Where its window goes: where it was left, all of it on the display that had most of it, or `gap`
    /// from the bottom left corner of Lens's own display (notifications and "Needs your OK" have the
    /// bottom right). Peeking out from `side` where that can hide it.
    pub fn stand(&self, left: Option<[i32; 2]>, side: Option<Side>, gap: f64) -> Option<Spot> {
        let there = left.and_then(|[x, y]| self.most((x, y), |d| d.work).map(|d| (d, (x, y))));
        let (d, at) = match there {
            Some(there) => there,
            None => {
                let d = self.displays.get(self.home).or_else(|| self.displays.first())?;
                let gap = (gap * d.scale).round() as i32;
                (d, (d.work.0 + gap, d.work.1 + d.work.3 as i32 - self.size_on(d).1 - gap))
            }
        };
        let (size, big) = (self.size_on(d), self.big_on(d));
        let at = inside(at, size, d.work);
        let behind = side.and_then(|s| self.display_of(at).and_then(|d| self.stands(s, at, d)).map(|at| (at, s)));
        Some(match behind {
            Some((at, side)) => Spot { at, size, big, side: Some(side) },
            None => Spot { at, size, big, side: None },
        })
    }

    /// Where its window stands to peek out from `side`, as near to `at` as that goes. None where the
    /// edge can't hide it: another display begins there, or it isn't behind the Dock.
    fn stands(&self, side: Side, at: (i32, i32), d: &Display) -> Option<(i32, i32)> {
        let (size, middle) = (self.size_on(d), self.middle(d));
        let (x, y) = inside(at, size, d.work);
        let mid = (x + middle.0, y + middle.1);
        let (right, foot) = (d.x + d.w as i32, d.y + d.h as i32);
        let work_ends = (d.work.0 + d.work.2 as i32, d.work.1 + d.work.3 as i32);
        let nothing_at = |px: i32, py: i32| !self.displays.iter().any(|o| (o.x..o.x + o.w as i32).contains(&px) && (o.y..o.y + o.h as i32).contains(&py));
        match side {
            Side::Left => (d.work.0 == d.x && nothing_at(d.x - 1, mid.1)).then_some((d.x, y)),
            Side::Right => (work_ends.0 == right && nothing_at(right, mid.1)).then_some((right - size.0, y)),
            Side::Bottom if work_ends.1 == foot => nothing_at(mid.0, foot).then_some((x, foot - size.1)),
            Side::Bottom => {
                let (from, top, to, _) = self.dock?;
                let reach = self.cover(d);
                let hides = from <= mid.0 - reach && mid.0 + reach <= to && top < foot && top - size.1 >= d.y && top >= work_ends.1 - (NEAR * 2.0 * d.scale) as i32;
                hides.then_some((x, top - size.1))
            }
        }
    }

    /// The Dock hides it only where it reaches this far to both sides of its middle.
    fn cover(&self, d: &Display) -> i32 {
        (FIGURE.0 / 2.0 * self.big_on(d) * d.scale) as i32
    }

    /// The edge it was let go at, with the pointer at `cursor`, and where its window stands there.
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
            })
        };
        [Side::Left, Side::Right, Side::Bottom].into_iter().find_map(|side| {
            let stand = self.stands(side, at, d)?;
            let past = match side {
                Side::Left => mid.0 - stand.0,
                Side::Right => stand.0 + size.0 - mid.0,
                Side::Bottom => stand.1 + size.1 - mid.1,
            };
            (past <= near || pushed(side)).then_some((side, stand))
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
        (at.0 + (was.0 - now.0) / 2, at.1 + was.1 - now.1)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lens's own display with its Dock at the foot, and one to the right of it with nothing on it.
    const HOME: Display = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
    const NEXT: Display = Display { x: 1920, y: 0, w: 2560, h: 1440, work: (1920, 0, 2560, 1440), scale: 1.5 };
    const DOCK: Option<ScreenRect> = Some((560, 1006, 1360, 1070));

    fn room(displays: &[Display], dock: Option<ScreenRect>) -> Room {
        Room { displays: displays.to_vec(), home: 0, dock, big: 1.0 }
    }

    #[test]
    fn it_first_stands_bottom_left_on_lenss_own_display() {
        let both = room(&[HOME, NEXT], DOCK);
        let first = |r: Room| r.stand(None, None, 12.0).map(|s| (s.at, s.size));
        assert_eq!(first(both), Some(((12, 1000 - 440 - 12), (300, 440))));
        assert_eq!(first(Room { home: 1, ..room(&[HOME, NEXT], DOCK) }), Some(((1920 + 18, 1440 - 660 - 18), (450, 660))));
        assert_eq!(first(room(&[], None)), None);
    }

    #[test]
    fn it_stays_where_it_was_left_and_never_off_the_screen() {
        let both = room(&[HOME, NEXT], DOCK);
        let at = |r: &Room, x, y| r.stand(Some([x, y]), None, 12.0).map(|s| (s.at, s.size));
        assert_eq!(at(&both, 100, 200), Some(((100, 200), (300, 440))));
        assert_eq!(at(&both, 500, -400), Some(((500, 32), (300, 440))), "let go above the screen, it stays at the top of it");
        assert_eq!(at(&both, 1900, 100), Some(((1920, 100), (450, 660))), "most of it was on the other one");
        let one = room(&[HOME], DOCK);
        assert_eq!(at(&one, -80, 700).map(|s| s.0), Some((0, 560)));
        assert_eq!(at(&one, 3000, 100).map(|s| s.0), Some((12, 548)), "that display is gone");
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
        assert_eq!(one.tucked((800, 600), None), None, "standing on the Dock isn't behind it");
        assert_eq!(one.tucked((300, 700), None), None, "beside the Dock there is nothing to hide behind");
        assert_eq!(room(&[HOME], None).tucked((800, 640), None), None, "somebody else keeps that strip of the screen");
        assert_eq!(room(&[HOME, NEXT], DOCK).tucked((2500, 1200), None), Some((Side::Bottom, (2500, 1440 - 660))), "no Dock there: the foot of the screen");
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
        assert_eq!(stand(Some((900, 1006, 1000, 1070))), Some(((800, 560), None)), "the Dock is too small for it now");
        assert_eq!(stand(None), Some(((800, 560), None)));
    }

    #[test]
    fn made_bigger_it_grows_from_its_feet_and_its_window_with_it() {
        assert_eq!(window(1.0), WINDOW);
        let mut r = room(&[HOME], DOCK);
        let feet = |r: &Room, at: (i32, i32)| (at.0 + r.size_on(&HOME).0 / 2, at.1 + r.size_on(&HOME).1);
        let was = feet(&r, (800, 400));
        for big in [0.75, 1.4, 1.9, 2.5] {
            let at = r.resized((800, 400), big);
            let next = Room { big, ..room(&[HOME], DOCK) };
            assert_eq!(feet(&next, at), was, "{big}");
            // Its margins, its bubble and its talk box keep their size.
            let (w, h) = window(big);
            assert!(w >= WINDOW.0 && w >= FIGURE.0 * big + 2.0 * MARGIN && (h - FIGURE.1 * big - (WINDOW.1 - FIGURE.1)).abs() <= 0.5, "{big}");
            let back = next.resized(at, 1.0);
            assert!((back.0 - 800).abs() <= 1 && back.1 == 400, "{big}: {back:?}");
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
            assert!(s.at.1 >= 48 && s.at.1 + s.size.1 <= 48 + 930, "{big}: {s:?}");
            assert_eq!(s.big, if big < 1.8 { big } else { (620.0 - 440.0) / 204.0 + 1.0 });
        }
        let tiny = Display { work: (0, 0, 1920, 400), ..laptop };
        assert_eq!(Room { big: 1.0, ..room(&[tiny], None) }.big_on(&tiny), SIZES.0);
    }
}
