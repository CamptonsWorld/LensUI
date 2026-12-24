//! The desktop Buddy at the edge of the screen (docs/plans/lens-buddy.md, "The desktop"). Let go
//! halfway off the side of the screen, off its foot, or behind the Dock, it stays there and peeks out.
//!
//! Its window never leaves the screen. It stands flush with the edge, and its page moves the figure
//! so that the edge cuts it (src/surfaces/DeskBuddySurface.tsx). Pure, and tested here.

use super::desk::{inside, shared, size_at, SIZE};
use crate::pets::{Display, ScreenRect};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Side {
    Left,
    Right,
    Bottom,
}

/// The figure's middle in its window, in logical px (src/surfaces/deskBuddy.css: 204 tall, 8 above the foot).
const MIDDLE: (f64, f64) = (SIZE.0 / 2.0, SIZE.1 - 8.0 - 102.0);
/// Let go with its middle this near an edge, or past it, it goes behind that edge.
const NEAR: f64 = 40.0;
/// The Dock hides it only where it reaches this far to both sides of its middle.
const COVER: f64 = 75.0;

/// The display that has most of a window standing at `at`.
pub fn display_of(at: (i32, i32), all: &[Display]) -> Option<&Display> {
    let part = |d: &Display| {
        let size = size_at(d.scale);
        shared(at, size, (d.x, d.y, d.w, d.h)) as f64 / (f64::from(size.0) * f64::from(size.1))
    };
    all.iter().filter(|d| part(d) > 0.0).max_by(|a, b| part(a).total_cmp(&part(b)))
}

/// Where its window stands to peek out from `side`, as near to `at` as that goes. None where the
/// edge can't hide it: another display begins there, or it isn't behind the Dock.
pub fn stands(side: Side, at: (i32, i32), d: &Display, all: &[Display], dock: Option<ScreenRect>) -> Option<(i32, i32)> {
    let size = size_at(d.scale);
    let (x, y) = inside(at, size, d.work);
    let mid = (x + (MIDDLE.0 * d.scale) as i32, y + (MIDDLE.1 * d.scale) as i32);
    let (right, foot) = (d.x + d.w as i32, d.y + d.h as i32);
    let work_ends = (d.work.0 + d.work.2 as i32, d.work.1 + d.work.3 as i32);
    let nothing_at = |px: i32, py: i32| !all.iter().any(|o| (o.x..o.x + o.w as i32).contains(&px) && (o.y..o.y + o.h as i32).contains(&py));
    match side {
        Side::Left => (d.work.0 == d.x && nothing_at(d.x - 1, mid.1)).then_some((d.x, y)),
        Side::Right => (work_ends.0 == right && nothing_at(right, mid.1)).then_some((right - size.0, y)),
        Side::Bottom if work_ends.1 == foot => nothing_at(mid.0, foot).then_some((x, foot - size.1)),
        Side::Bottom => {
            let (from, top, to, _) = dock?;
            let reach = (COVER * d.scale) as i32;
            let hides = from <= mid.0 - reach && mid.0 + reach <= to && top < foot && top - size.1 >= d.y && top >= work_ends.1 - reach;
            hides.then_some((x, top - size.1))
        }
    }
}

/// The edge it was let go at, with the pointer at `cursor`, and where its window stands there.
pub fn tucked(at: (i32, i32), cursor: Option<(i32, i32)>, d: &Display, all: &[Display], dock: Option<ScreenRect>) -> Option<(Side, (i32, i32))> {
    let size = size_at(d.scale);
    let mid = (at.0 + (MIDDLE.0 * d.scale) as i32, at.1 + (MIDDLE.1 * d.scale) as i32);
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
        let stand = stands(side, at, d, all, dock)?;
        let past = match side {
            Side::Left => mid.0 - stand.0,
            Side::Right => stand.0 + size.0 - mid.0,
            Side::Bottom => stand.1 + size.1 - mid.1,
        };
        (past <= near || pushed(side)).then_some((side, stand))
    })
}

/// Asked to peek out from `side`: from where it is, or from the nearest place it can.
pub fn sent(side: Side, at: (i32, i32), d: &Display, all: &[Display], dock: Option<ScreenRect>) -> Option<(i32, i32)> {
    stands(side, at, d, all, dock).or_else(|| {
        let (from, _, to, _) = dock.filter(|_| side == Side::Bottom)?;
        let (half, reach) = ((MIDDLE.0 * d.scale) as i32, (COVER * d.scale).ceil() as i32 + 1);
        if to - from < 2 * reach {
            return None;
        }
        stands(side, ((at.0 + half).clamp(from + reach, to - reach) - half, at.1), d, all, dock)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lens's own display with its Dock at the foot, and one to the right of it with nothing on it.
    const HOME: Display = Display { x: 0, y: 0, w: 1920, h: 1080, work: (0, 32, 1920, 968), scale: 1.0 };
    const NEXT: Display = Display { x: 1920, y: 0, w: 2560, h: 1440, work: (1920, 0, 2560, 1440), scale: 1.5 };
    const DOCK: Option<ScreenRect> = Some((560, 1006, 1360, 1070));

    #[test]
    fn half_off_the_side_it_peeks_out_from_there() {
        assert_eq!(tucked((-130, 300), Some((10, 500)), &HOME, &[HOME], DOCK), Some((Side::Left, (0, 300))));
        assert_eq!(tucked((1750, 300), Some((1900, 500)), &HOME, &[HOME], DOCK), Some((Side::Right, (1620, 300))));
        assert_eq!(tucked((-60, 300), Some((90, 500)), &HOME, &[HOME], DOCK), None, "only a little off, it steps back onto the screen");
        assert_eq!(tucked((-60, 300), Some((0, 500)), &HOME, &[HOME], DOCK), Some((Side::Left, (0, 300))), "held by its side, the pointer can't go further");
    }

    #[test]
    fn where_another_display_begins_it_walks_over() {
        let both = [HOME, NEXT];
        assert_eq!(tucked((1750, 300), None, &HOME, &both, DOCK), None);
        assert_eq!(tucked((1700, 300), None, &NEXT, &both, DOCK), None);
        assert_eq!(tucked((4300, 300), None, &NEXT, &both, DOCK), Some((Side::Right, (4480 - 450, 300))));
        assert_eq!(display_of((1700, 300), &both), Some(&HOME));
        assert_eq!(display_of((1900, 300), &both), Some(&NEXT));
        assert_eq!(display_of((-9000, 300), &both), None);
    }

    #[test]
    fn behind_the_dock_its_top_edge_cuts_it() {
        assert_eq!(tucked((800, 640), None, &HOME, &[HOME], DOCK), Some((Side::Bottom, (800, 1006 - 440))));
        assert_eq!(tucked((800, 600), None, &HOME, &[HOME], DOCK), None, "standing on the Dock isn't behind it");
        assert_eq!(tucked((300, 700), None, &HOME, &[HOME], DOCK), None, "beside the Dock there is nothing to hide behind");
        assert_eq!(tucked((800, 640), None, &HOME, &[HOME], None), None, "somebody else keeps that strip of the screen");
        assert_eq!(tucked((2500, 1200), None, &NEXT, &[HOME, NEXT], DOCK), Some((Side::Bottom, (2500, 1440 - 660))), "no Dock there: the foot of the screen");
    }

    #[test]
    fn asked_to_it_goes_to_the_nearest_place_behind_the_dock() {
        assert_eq!(sent(Side::Bottom, (100, 300), &HOME, &[HOME], DOCK), Some((560 + 76 - 150, 566)));
        assert_eq!(sent(Side::Bottom, (1700, 300), &HOME, &[HOME], DOCK), Some((1360 - 76 - 150, 566)));
        assert_eq!(sent(Side::Bottom, (800, 300), &HOME, &[HOME], DOCK), Some((800, 566)));
        assert_eq!(sent(Side::Bottom, (800, 300), &HOME, &[HOME], Some((900, 1006, 1000, 1070))), None, "a Dock with one app is too small");
        assert_eq!(sent(Side::Left, (800, 300), &HOME, &[HOME], DOCK), Some((0, 300)));
    }
}
