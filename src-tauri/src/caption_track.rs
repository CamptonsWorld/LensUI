//! Keeping Lens's window buttons glued to their window (docs/WINDOW_STYLING.md, "Window buttons
//! never trail their window"). Pure and platform-free, so every rule is unit-tested on any machine;
//! `win_caption_engine` only reads the window and does what these functions say.
//!
//! The buttons are Lens's own small window sitting over another app's title bar. Windows can't
//! move two windows of two processes in one frame, so the rule is simple: the buttons are either
//! exactly where the window says they belong (same place, same size, same scale, directly above
//! it in the stack) or they are not on screen at all. Every event, and every frame while anything
//! is moving, checks that again ([`verdict`]); any mismatch that can't be fixed in place hides the
//! buttons at once, and they come back only once the window has been still for a moment.

/// The window's visible frame and how Windows shows it, as the engine last read it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Geo {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
    pub dpi: u32,
    pub zoomed: bool,
}

impl Geo {
    pub fn w(&self) -> i32 {
        self.right - self.left
    }
    pub fn h(&self) -> i32 {
        self.bottom - self.top
    }
    /// Same size, scale and maximised state (a pure move keeps all three).
    pub fn same_shape(&self, o: &Geo) -> bool {
        self.w() == o.w() && self.h() == o.h() && self.dpi == o.dpi && self.zoomed == o.zoomed
    }
}

/// What the engine saw when it looked at the window.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Seen {
    /// Closed, hidden, minimised, cloaked (another virtual desktop) or minimising.
    Gone,
    At(Geo),
}

/// What to do with the buttons after one look.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Verdict {
    /// Exactly where they belong.
    Keep,
    /// The window moved (same size and scale): move the buttons to the new place now.
    Move,
    /// The window changed size, scale or maximised state, or the person is dragging it: hide
    /// now, and show again once it has been still for [`STILL_MS`].
    HideUntilStill,
    /// The window is gone: hide now.
    Hide,
}

/// How long a window must keep the same size and scale after a change before its buttons come
/// back (a maximise, restore or snap animates for about 200 ms).
pub const STILL_MS: u64 = 260;

/// One look at the window. `placed` is the frame the buttons were placed for, `dragging` whether
/// the person is moving or sizing the window with the mouse right now (between Windows'
/// move-size start and end): the buttons can't keep up with a drag, so they step aside for it
/// instead of trailing it.
pub fn verdict(placed: &Geo, seen: &Seen, dragging: bool) -> Verdict {
    match seen {
        Seen::Gone => Verdict::Hide,
        Seen::At(g) if dragging => {
            let _ = g;
            Verdict::HideUntilStill
        }
        Seen::At(g) if !g.same_shape(placed) => Verdict::HideUntilStill,
        Seen::At(g) if g.left != placed.left || g.top != placed.top || g.right != placed.right => Verdict::Move,
        Seen::At(_) => Verdict::Keep,
    }
}

/// After moving the buttons, the engine reads the window again. If it moved in between, it is
/// being moved faster than the buttons can follow (an animation, an app moving itself): hide
/// until it is still rather than show them a frame behind.
pub fn moved_while_placing(before: &Geo, after: &Seen) -> bool {
    match after {
        Seen::Gone => true,
        Seen::At(g) => g != before,
    }
}

/// Where the buttons go for a window frame: flush with the top-right corner (or top-left),
/// `inset` px inside the frame so the window's own 1 px border shows (not when maximised).
pub fn overlay_origin(g: &Geo, overlay_w: i32, left_side: bool, inset: i32) -> (i32, i32) {
    let x = if left_side { g.left + inset } else { g.right - inset - overlay_w };
    (x, g.top + inset)
}

/// How far in from the frame the buttons sit: 1 px on a normal window (its border is drawn there),
/// none on a maximised one (no border).
pub fn inset_for(zoomed: bool) -> i32 {
    if zoomed {
        0
    } else {
        1
    }
}

/// While anything moved within this long, the engine checks every window each frame.
pub const BURST_MS: u64 = 700;
/// The frame-rate check's period while a burst lasts.
pub const FAST_TICK_MS: u32 = 16;
/// Colours are re-read on every this-many fast ticks while a window is settling.
pub const READ_EVERY_TICKS: u32 = 3;

/// Whether the frame-rate check should still run.
/// One piece of work (a message, or one window event) taking the window buttons engine this long
/// counts as stuck. A burst of many short events never does: each starts the count again.
pub const STALL_MS: u64 = 1_500;

/// Has the engine been away long enough for its buttons to step aside? (`busy_since` 0: idle.)
pub fn engine_stuck(busy_since: u64, now: u64) -> bool {
    busy_since != 0 && now.saturating_sub(busy_since) >= STALL_MS
}

/// Nothing about any window has changed for this long: the engine slows its own checks down.
pub const QUIET_AFTER_MS: u64 = 30_000;

/// How often the engine looks at every window with nothing asking for it (a safety net; events do
/// the work), and how often one settled window's title bar is read again. `quiet_ms`: how long
/// since anything changed.
pub fn safety_sync_ms(quiet_ms: u64) -> u64 {
    if quiet_ms < QUIET_AFTER_MS { 2_000 } else { 10_000 }
}
pub fn settled_read_ms(quiet_ms: u64) -> u64 {
    if quiet_ms < QUIET_AFTER_MS { 880 } else { 10_000 }
}

pub fn burst_active(last_change_ms: u64, now_ms: u64) -> bool {
    now_ms.saturating_sub(last_change_ms) < BURST_MS
}

/// The screen shows a window's new place a frame or two after it moved: a read of the title bar
/// sooner than this after a move can still show the old picture.
pub const READ_STILL_MS: u64 = 90;

/// Whether the title bar under a window that last moved at `moved_ms` (0: never) may be read now.
pub fn readable_after_move(moved_ms: u64, now_ms: u64) -> bool {
    moved_ms == 0 || now_ms >= moved_ms.saturating_add(READ_STILL_MS)
}

/// Wait before the next read under hidden buttons that a read just kept hidden (the title bar
/// isn't plain, the reads disagree, the colour isn't the one Lens set): 60 ms, doubling, at most
/// a second. A window that can't show never keeps the engine reading the screen every frame.
pub fn read_backoff_ms(misses: u8) -> u64 {
    (60u64 << misses.min(5).saturating_sub(1)).min(1_000)
}

/// How often the title bar under shown buttons is read again when the app draws it (and can
/// repaint it any time): every 150 ms for 6 s after the window appears or its focus changes
/// (browsers and Electron apps paint a placeholder title bar first and their theme's a second or
/// more later; Firefox's private window and VS Code take their inactive colour late too), then
/// every second; every 60 ms in the first 2 s, when most of those repaints land. After
/// [`QUIET_AFTER_MS`] the colour has settled, and every 10 s is enough: each read leaves the
/// buttons out of screen captures for a moment, so a recording or a shared screen could miss them.
/// `age_ms` counts from the later of the two.
pub fn follow_gap_ms(age_ms: u64) -> u64 {
    if age_ms < 2_000 {
        60
    } else if age_ms < 6_000 {
        150
    } else if age_ms < QUIET_AFTER_MS {
        1_000
    } else {
        10_000
    }
}

/// When the title bar last read at `last_read_ms` is read again. The slow reads of all windows
/// fall on the same few moments, so ten windows cost one wake-up, not ten.
pub fn follow_due_ms(last_read_ms: u64, age_ms: u64) -> u64 {
    let gap = follow_gap_ms(age_ms);
    let due = last_read_ms + gap;
    if gap < 1_000 { due } else { due.next_multiple_of(gap / 2) }
}

/// Whether hidden buttons may come back: the window has been still long enough and isn't being
/// dragged.
pub fn may_return(quiet_until_ms: u64, now_ms: u64, dragging: bool) -> bool {
    !dragging && now_ms >= quiet_until_ms
}

/// How long buttons that stepped aside over a still window keep catching clicks, unseen. The app's
/// own Close reaches under Lens's green and red, so a click aimed at the buttons a moment ago must
/// not land on it. Longer than a repaint or focus change usually keeps them away (125 to 450 ms on
/// CI), and never so long that an app whose title bar Lens can't match has dead buttons. Under
/// [`BURST_MS`], so the frame-rate check that ends it is still running.
pub const GUARD_MS: u64 = 500;

/// Whether an unseen guard started at `since_ms` still catches clicks: only for [`GUARD_MS`], and
/// only while its window is exactly where it was.
pub fn guard_holds(since_ms: u64, now_ms: u64, look: Verdict) -> bool {
    look == Verdict::Keep && now_ms < since_ms.saturating_add(GUARD_MS)
}

/// The picture of an unseen guard (premultiplied BGRA, `w` pixels for each colour in `rows`): alpha
/// 1 of 255, the least that still takes clicks. Each channel is 1 where the title bar is light and
/// 0 where it is dark, so the blend rounds back to the title bar's own colour and a screen read
/// that catches the guard is still true.
pub fn guard_pixels(w: usize, rows: &[u32]) -> Vec<u8> {
    let mut px = Vec::with_capacity(w * rows.len() * 4);
    for &c in rows {
        let ch = |s: u32| u8::from((c >> s) & 0xFF >= 128);
        for _ in 0..w {
            px.extend_from_slice(&[ch(0), ch(8), ch(16), 1]);
        }
    }
    px
}

/// Stack check: the buttons must sit directly above their window. `above_window` is the window
/// right above it in the stack, `above_cover` the one above the cover (when the buttons sit on the
/// left, a cover hides the native ones on the right and sits between).
pub fn stacked_right(above_window: isize, overlay: isize, cover: isize, above_cover: isize) -> bool {
    if cover != 0 {
        above_window == cover && above_cover == overlay
    } else {
        above_window == overlay
    }
}

// ---- Reading the title bar under the buttons ----------------------------------------------------
//
// To know a title bar's colour, the engine reads the screen under the buttons themselves: that is
// where the native buttons sit on the title bar's own colour, so it is the truth for every row.
// While the buttons show, they are excluded from that one read (`SetWindowDisplayAffinity`), so
// the read sees through them. If Windows ever hands back Lens's own dots (the exclusion didn't
// apply), [`read_shows_own_dots`] catches it and the read is thrown away.

/// Each row's title-bar colour from a read under the buttons (0x00RRGGBB, `w` × `h`, row-major):
/// the row's most common colour band (the native glyphs are thin lines, so they never win).
/// `None` when a row isn't mostly one plain colour (an image theme, a hovered native button).
#[cfg(test)]
pub fn rows_under(block: &[u32], w: usize, h: usize) -> Option<Vec<u32>> {
    rows_from(block, w, h, &[])
}

/// Each row's title-bar colour from a read under the buttons and, where known, the plain colour
/// just beside them (`beside[y]`, see `beside_row`). A row's colour is its most common colour; it
/// counts when the strip beside agrees with it (then the strip's colour is used, so the overlay's
/// edge disappears into the title bar) or, with nothing beside to agree, when it covers at least
/// `PLAIN_SHARE` of the row. A native button the pointer is over (hover tint, the red Close) can
/// take a third of a row; the strip beside still names the colour.
pub fn rows_from(block: &[u32], w: usize, h: usize, beside: &[Option<Beside>]) -> Option<Vec<u32>> {
    if w == 0 || h == 0 || block.len() < w * h {
        return None;
    }
    let beside = if strip_covered(block, w, h, beside) { &[][..] } else { beside };
    let found: Vec<Option<u32>> = (0..h).map(|y| row_colour(&block[y * w..(y + 1) * w], beside.get(y).copied().flatten())).collect();
    // The very top and bottom rows may catch the window's edge (a border, a rounded corner, the
    // line under the title bar): up to `EDGE_ROWS` at each end take the nearest plain row.
    let first = found.iter().position(Option::is_some)?;
    let last = found.iter().rposition(Option::is_some)?;
    if first > EDGE_ROWS || h - 1 - last > EDGE_ROWS || found[first..=last].iter().any(Option::is_none) {
        return None;
    }
    Some((0..h).map(|y| found[y.clamp(first, last)].unwrap_or_default()).collect())
}

/// Whether something lies over the title bar beside the buttons, so the strip there says nothing
/// about it. VS Code opens its panels (sign-in, the command list) over its own title bar but under
/// its window controls: the strip then shows the panel's shadow, its edge and its inside, and Lens
/// drew all three across its buttons. The sign is an edge: two neighbouring rows of the strip step
/// apart where the title bar under the buttons doesn't. The top and bottom `EDGE_ROWS` don't count
/// (borders live there).
pub fn strip_covered(block: &[u32], w: usize, h: usize, beside: &[Option<Beside>]) -> bool {
    if w == 0 || block.len() < w * h {
        return false;
    }
    let under = |y: usize| row_mode(&block[y * w..(y + 1) * w]).map(|m| m.0);
    (EDGE_ROWS + 1..h.saturating_sub(EDGE_ROWS)).any(|y| {
        let (Some(Some(a)), Some(Some(b))) = (beside.get(y - 1), beside.get(y)) else { return false };
        let plain = a.share >= BESIDE_PLAIN && b.share >= BESIDE_PLAIN;
        plain && delta(a.colour, b.colour) > EDGE_STEP && matches!((under(y - 1), under(y)), (Some(c), Some(d)) if delta(c, d) <= PLAIN_TOLERANCE)
    })
}

/// Neighbouring rows of the strip further apart than this (largest channel difference) are an edge;
/// a shaded title bar changes far less from one row to the next.
pub const EDGE_STEP: u32 = 6;

/// The title bar beside the buttons on one row: its most common colour and the share of the strip
/// it covers.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Beside {
    pub colour: u32,
    pub share: f32,
}

/// One row's colour (see `rows_from`). Where the strip beside is almost all one colour, that is
/// the colour the overlay must match to be seamless, whatever the area under the native buttons
/// shows (Electron and Firefox give that area a shade of its own).
///
/// A plain strip beside never names a colour that isn't under the buttons at all: when it is
/// neither a near shade of the row's own colour (`BESIDE_SHADE`) nor a fair share of the row, the
/// strip caught something of the app's (Steam's green account button sits right beside its
/// buttons), and the row fails, so the overlay stays away instead of painting a wrong colour.
pub fn row_colour(row: &[u32], beside: Option<Beside>) -> Option<u32> {
    let (mode, share) = row_mode(row)?;
    match beside {
        Some(b) if b.share >= BESIDE_PLAIN => (delta(b.colour, mode) <= BESIDE_SHADE || share_of(row, b.colour) >= BESIDE_SHARE).then_some(b.colour),
        Some(b) if delta(b.colour, mode) <= BESIDE_CLOSE && share >= BESIDE_SHARE => Some(b.colour),
        _ if share >= PLAIN_SHARE => Some(mode),
        _ => None,
    }
}

/// A strip beside the buttons this plain names the row's colour on its own.
pub const BESIDE_PLAIN: f32 = 0.85;

/// How far (largest channel difference) a plain strip beside may be from the row's own colour
/// under the buttons and still name it: Electron and Firefox give their button area a shade of
/// its own (up to about 23 apart). Further apart, the strip beside is something else.
pub const BESIDE_SHADE: u32 = 32;

/// Share of `row` within `PLAIN_TOLERANCE` of `colour`.
pub fn share_of(row: &[u32], colour: u32) -> f32 {
    if row.is_empty() {
        return 0.0;
    }
    row.iter().filter(|&&c| delta(c, colour) <= PLAIN_TOLERANCE).count() as f32 / row.len() as f32
}

/// With the strip beside agreeing, the row's colour must still cover at least this share of it.
pub const BESIDE_SHARE: f32 = 0.3;

/// The row's most common colour and the share of the row within `PLAIN_TOLERANCE` of it.
pub fn row_mode(row: &[u32]) -> Option<(u32, f32)> {
    if row.is_empty() {
        return None;
    }
    let mut counts: std::collections::HashMap<u32, usize> = std::collections::HashMap::new();
    for &c in row {
        *counts.entry(c & 0x00FF_FFFF).or_default() += 1;
    }
    let (&top, _) = counts.iter().max_by_key(|(c, n)| (**n, std::cmp::Reverse(**c)))?;
    let near: Vec<u32> = row.iter().map(|c| c & 0x00FF_FFFF).filter(|&c| delta(c, top) <= PLAIN_TOLERANCE).collect();
    Some((top, near.len() as f32 / row.len() as f32))
}

/// Rows at the top and bottom edge of a read that may be uneven (see `rows_under`).
pub const EDGE_ROWS: usize = 2;

/// The title bar just beside the buttons, per row: its most common colour where that covers at
/// least 35% of the strip (icons or title text may take the rest; it only counts on its own when
/// it is almost the whole strip), else `None`.
pub fn beside_row(strip: &[u32]) -> Option<Beside> {
    let (colour, share) = row_mode(strip)?;
    (share >= 0.35).then_some(Beside { colour, share })
}

/// How close (largest channel difference) the colour beside the buttons must be to the row's colour
/// under them to name it (and be painted instead).
pub const BESIDE_CLOSE: u32 = 12;

/// For the trace: a row as runs of colours (`RRGGBBxN`), at most 12 runs.
pub fn row_runs(row: &[u32]) -> String {
    let mut out: Vec<String> = Vec::new();
    let mut i = 0;
    while i < row.len() && out.len() < 12 {
        let c = row[i] & 0x00FF_FFFF;
        let mut j = i + 1;
        while j < row.len() && delta(row[j], c) <= PLAIN_TOLERANCE {
            j += 1;
        }
        out.push(format!("{c:06X}x{}", j - i));
        i = j;
    }
    if i < row.len() {
        out.push("…".into());
    }
    out.join(" ")
}

/// Share of a row that must be its median colour for the row to count as plain title bar.
pub const PLAIN_SHARE: f32 = 0.6;
pub const PLAIN_TOLERANCE: u32 = 4;

/// For the trace: the first row `rows_under` finds uneven, its most common colour and the share
/// of the row within `PLAIN_TOLERANCE` of it.
pub fn first_uneven_row(block: &[u32], w: usize, h: usize) -> Option<(usize, u32, f32)> {
    if w == 0 || block.len() < w * h {
        return None;
    }
    (0..h).find_map(|y| {
        let (mode, share) = row_mode(&block[y * w..(y + 1) * w])?;
        (share < PLAIN_SHARE).then_some((y, mode, share))
    })
}

/// Largest per-channel difference between two 0x00RRGGBB colours.
pub fn delta(a: u32, b: u32) -> u32 {
    let ch = |c: u32, s: u32| ((c >> s) & 0xFF) as i32;
    [16, 8, 0].iter().map(|&s| (ch(a, s) - ch(b, s)).unsigned_abs()).max().unwrap_or(0)
}

/// Whether a read under visible buttons shows Lens's own dots (so the exclusion didn't apply).
/// `dots` holds, per button, the read's colour at that dot's centre and the colour Lens painted
/// there. All three matching is impossible on a real title bar (it can't be red, yellow and green
/// at once).
pub fn read_shows_own_dots(dots: &[(u32, u32)]) -> bool {
    !dots.is_empty() && dots.iter().all(|&(seen, painted)| delta(seen, painted) <= 24)
}

/// Whether two reads of the same title bar agree (a new window shows its buttons only once two
/// reads in a row agree, so it never shows a colour the title bar is only passing through).
pub fn reads_agree(a: &[u32], b: &[u32]) -> bool {
    a.len() == b.len() && a.iter().zip(b).all(|(x, y)| delta(*x, *y) <= 2)
}

/// How a known title-bar colour compares with a read under the buttons: the middle rows (away
/// from the border and the corner) must show it.
pub fn known_matches(known: u32, rows: &[u32]) -> bool {
    if rows.is_empty() {
        return false;
    }
    let (a, b) = (rows.len() * 3 / 10, (rows.len() * 7 / 10).max(rows.len() * 3 / 10 + 1).min(rows.len()));
    let mid = &rows[a..b];
    mid.iter().filter(|&&c| delta(c, known) <= 6).count() * 2 > mid.len()
}

#[cfg(test)]
mod tests {
    #[test]
    fn engine_is_stuck_only_after_the_stall_time() {
        assert!(!super::engine_stuck(0, 99_999), "not started");
        assert!(!super::engine_stuck(1_000, 1_000 + 220), "a timer tick apart");
        assert!(!super::engine_stuck(1_000, 1_000 + super::STALL_MS - 1));
        assert!(super::engine_stuck(1_000, 1_000 + super::STALL_MS));
        assert!(!super::engine_stuck(5_000, 4_000), "clock read before the beat");
    }

    use super::*;

    fn g(l: i32, t: i32, r: i32, b: i32) -> Geo {
        Geo { left: l, top: t, right: r, bottom: b, dpi: 96, zoomed: false }
    }

    #[test]
    fn a_hovered_native_button_is_read_through_with_the_strip_beside() {
        // Chrome on the CI runner, row 19 under the hidden overlay: the pointer was over Close.
        let mut row = Vec::new();
        for (c, n) in [(0xD3E3FDu32, 18), (0, 10), (0xD3E3FD, 36), (0, 1), (0xD3E3FD, 8), (0, 1), (0xD3E3FD, 19), (0xE81123, 45)] {
            row.extend(std::iter::repeat_n(c, n));
        }
        assert_eq!(row_colour(&row, None), None, "alone, the row isn't plain enough");
        assert_eq!(row_colour(&row, Some(Beside { colour: 0xD3E3FD, share: 0.6 })), Some(0xD3E3FD));
        // Maximise hovered instead: the title bar colour covers well under half the row.
        let mut row = Vec::new();
        for (c, n) in [(0xD3E3FDu32, 18), (0, 10), (0xD3E3FD, 19), (0xBDCBE3, 17), (0, 1), (0xBDCBE3, 8), (0, 1), (0xBDCBE3, 18), (0xD3E3FD, 21), (0x0B0C0D, 25)] {
            row.extend(std::iter::repeat_n(c, n));
        }
        assert_eq!(row_colour(&row, Some(Beside { colour: 0xD3E3FD, share: 0.6 })), Some(0xD3E3FD));
        // The strip beside disagrees and isn't plain (a tab edge there): the row alone decides.
        assert_eq!(row_colour(&row, Some(Beside { colour: 0x202020, share: 0.6 })), None);
        // A plain strip beside names the colour on its own (Electron's button area has its own shade).
        assert_eq!(row_colour(&[0x1F1F1F; 20], Some(Beside { colour: 0x181818, share: 0.95 })), Some(0x181818));
        assert_eq!(row_colour(&[0x252428; 20], Some(Beside { colour: 0x100D18, share: 1.0 })), Some(0x100D18));
        // A plain row needs nothing beside.
        assert_eq!(row_colour(&[0x303030; 20], None), Some(0x303030));
    }

    #[test]
    fn a_plain_strip_beside_that_is_not_under_the_buttons_fails_the_row() {
        // Steam on CAMPTOP (2026-12-09): its green account button (#3A4E1A) sits right beside its
        // own buttons on a #181D25 bar. Painting the green made a green bar round the dots.
        let steam = [0x181D25u32; 40];
        assert_eq!(row_colour(&steam, Some(Beside { colour: 0x3A4E1A, share: 1.0 })), None);
        // A plain bar under the buttons with nothing plain beside still names itself.
        assert_eq!(row_colour(&steam, None), Some(0x181D25));
        // The colour beside that is a fair share of the row under the buttons still wins.
        let mut mixed = vec![0x3A4E1Au32; 20];
        mixed.extend([0x181D25u32; 20]);
        assert_eq!(row_colour(&mixed, Some(Beside { colour: 0x3A4E1A, share: 1.0 })), Some(0x3A4E1A));
        assert_eq!(share_of(&mixed, 0x3A4E1A), 0.5);
    }

    #[test]
    fn edge_rows_may_be_uneven_but_not_the_middle() {
        let (w, h) = (20, 8);
        let plain = vec![0x303030u32; w * h];
        let mut top = plain.clone();
        for x in 0..10 {
            top[x] = 0;
            top[w + x] = 0;
        }
        let rows = rows_under(&top, w, h).unwrap();
        assert!(rows.iter().all(|&r| r == 0x303030), "two uneven top rows take the row below");
        let mut three = top.clone();
        for x in 0..10 {
            three[2 * w + x] = 0;
        }
        assert!(rows_under(&three, w, h).is_none(), "three uneven top rows are too many");
        let mut mid = plain.clone();
        for x in 0..10 {
            mid[4 * w + x] = 0xFFFFFF;
        }
        assert!(rows_under(&mid, w, h).is_none(), "an uneven middle row fails the read");
        let mut bottom = plain;
        for x in 0..10 {
            bottom[(h - 1) * w + x] = 0;
        }
        assert_eq!(rows_under(&bottom, w, h).unwrap().len(), h);
    }

    #[test]
    fn a_panel_over_the_title_bar_beside_the_buttons_is_not_the_title_bar() {
        // VS Code on the CI runner (PR 206's full run): shadow, then the panel's edge at row 26, then
        // its inside. The title bar under the buttons stays #191A1B.
        let (w, h) = (138usize, 33usize);
        let block = vec![0x191A1Bu32; w * h];
        let panel: Vec<Option<Beside>> = (0..h)
            .map(|y| match y {
                0..=5 => 0x111112,
                6..=25 => 0x141415,
                26 => 0x2A2B2C,
                27 => 0x1E1F1F,
                _ => 0x121314,
            })
            .map(|colour| Some(Beside { colour, share: 1.0 }))
            .collect();
        assert!(strip_covered(&block, w, h, &panel));
        assert_eq!(rows_from(&block, w, h, &panel).unwrap(), vec![0x191A1B; h]);
        // One even strip of another shade is the title bar (Electron, Firefox): it names the colour.
        let even = vec![Some(Beside { colour: 0x100D18, share: 1.0 }); h];
        assert!(!strip_covered(&block, w, h, &even));
        assert_eq!(rows_from(&block, w, h, &even).unwrap(), vec![0x100D18; h]);
        // A line along the bottom of the title bar (Edge) is no panel.
        let mut line = even.clone();
        line[h - 1] = Some(Beside { colour: 0x2A2B2C, share: 1.0 });
        assert!(!strip_covered(&block, w, h, &line));
        // Neither is an edge the title bar has under the buttons too.
        let mut two = block.clone();
        two[20 * w..].fill(0x303030);
        let both: Vec<Option<Beside>> = (0..h).map(|y| Some(Beside { colour: if y < 20 { 0x191A1B } else { 0x303030 }, share: 1.0 })).collect();
        assert!(!strip_covered(&two, w, h, &both));
    }

    #[test]
    fn the_overlay_takes_the_colour_beside_it_when_close() {
        assert_eq!(row_colour(&[0x807774; 20], Some(Beside { colour: 0x7E7778, share: 0.6 })), Some(0x7E7778));
        assert_eq!(row_colour(&[0x807774; 20], None), Some(0x807774));
        assert_eq!(row_colour(&[0x202020; 20], Some(Beside { colour: 0x909090, share: 0.6 })), Some(0x202020));
        assert_eq!(beside_row(&[0x7E7778; 10]), Some(Beside { colour: 0x7E7778, share: 1.0 }));
        let mut text = vec![0x7E7778u32; 10];
        for p in text.iter_mut().take(4) {
            *p = 0;
        }
        assert_eq!(beside_row(&text).map(|b| b.colour), Some(0x7E7778), "an icon in the strip");
        for p in text.iter_mut().take(6) {
            *p = 0;
        }
        assert_eq!(beside_row(&text).map(|b| b.colour), Some(0), "mostly something else: that's what it is");
        let mixed: Vec<u32> = (0..10).map(|i| i * 0x101010).collect();
        assert_eq!(beside_row(&mixed), None);
        assert_eq!(row_runs(&[1, 1, 0xFFFFFF]), "000001x2 FFFFFFx1");
    }

    #[test]
    fn the_first_uneven_row_is_named() {
        let w = 10;
        let mut b = vec![0x202020u32; w * 3];
        assert_eq!(first_uneven_row(&b, w, 3), None);
        for x in 0..5 {
            b[w + x] = 0xFFFFFF;
        }
        let (y, _, share) = first_uneven_row(&b, w, 3).unwrap();
        assert_eq!(y, 1);
        assert!(share < PLAIN_SHARE);
        assert!(rows_under(&b, w, 3).is_none());
    }

    #[test]
    fn new_windows_are_followed_closely() {
        assert_eq!(follow_gap_ms(0), 60);
        assert_eq!(follow_gap_ms(1_999), 60);
        assert_eq!(follow_gap_ms(2_000), 150);
        assert_eq!(follow_gap_ms(5_999), 150);
        assert_eq!(follow_gap_ms(6_000), 1_000);
        assert_eq!(follow_gap_ms(29_999), 1_000);
        assert_eq!(follow_gap_ms(QUIET_AFTER_MS), 10_000);
    }

    /// Settled title bars are read together: windows last read at different moments wait for the
    /// same one, and never less than their gap.
    #[test]
    fn slow_reads_fall_on_shared_moments() {
        let settled = QUIET_AFTER_MS;
        assert_eq!(follow_due_ms(100_010, settled), 115_000);
        assert_eq!(follow_due_ms(104_900, settled), 115_000);
        assert_eq!(follow_due_ms(100_010, 7_000), 101_500);
        assert_eq!(follow_due_ms(100_010, 100), 100_070, "the close reads keep their own time");
        assert!(safety_sync_ms(0) < safety_sync_ms(settled) && settled_read_ms(0) < settled_read_ms(settled));
    }

    #[test]
    fn reads_wait_for_the_screen_after_a_move() {
        assert!(!readable_after_move(1_000, 1_000));
        assert!(!readable_after_move(1_000, 1_000 + READ_STILL_MS - 1));
        assert!(readable_after_move(1_000, 1_000 + READ_STILL_MS));
        assert!(readable_after_move(0, 5));
    }

    #[test]
    fn reads_that_keep_buttons_hidden_back_off_to_a_second() {
        assert_eq!(read_backoff_ms(0), 60);
        assert_eq!(read_backoff_ms(1), 60);
        assert_eq!(read_backoff_ms(2), 120);
        assert_eq!(read_backoff_ms(3), 240);
        assert_eq!(read_backoff_ms(4), 480);
        assert_eq!(read_backoff_ms(5), 960);
        assert_eq!(read_backoff_ms(200), 960);
        assert!((0..=255u8).all(|m| read_backoff_ms(m) <= 1_000));
    }

    #[test]
    fn a_guard_ends_on_time_and_with_any_move() {
        assert!(guard_holds(1_000, 1_000, Verdict::Keep));
        assert!(guard_holds(1_000, 1_000 + GUARD_MS - 1, Verdict::Keep));
        assert!(!guard_holds(1_000, 1_000 + GUARD_MS, Verdict::Keep));
        for v in [Verdict::Move, Verdict::HideUntilStill, Verdict::Hide] {
            assert!(!guard_holds(1_000, 1_000, v), "{v:?}");
        }
        const { assert!(GUARD_MS < BURST_MS, "the frame-rate check must outlast the guard") };
    }

    #[test]
    fn a_guard_takes_clicks_and_never_changes_the_title_bar() {
        for level in 0..=255u32 {
            let px = guard_pixels(2, &[level * 0x01_01_01]);
            assert_eq!(px.len(), 8);
            assert_eq!(px[3], 1, "a pixel with alpha 0 lets clicks through");
            assert!(px[0] <= px[3], "premultiplied");
            let seen = px[0] as f32 + level as f32 * 254.0 / 255.0;
            assert!((seen - level as f32).abs() <= 0.51, "{level} became {seen}");
        }
        // Blue, green, red, alpha.
        assert_eq!(guard_pixels(1, &[0xFF0010]), vec![0, 0, 1, 1]);
    }

    #[test]
    fn still_window_keeps_its_buttons() {
        let p = g(100, 100, 900, 600);
        assert_eq!(verdict(&p, &Seen::At(p), false), Verdict::Keep);
    }

    #[test]
    fn a_move_moves_and_any_other_change_hides() {
        let p = g(100, 100, 900, 600);
        assert_eq!(verdict(&p, &Seen::At(g(140, 90, 940, 590)), false), Verdict::Move);
        // Size, scale and maximised state each hide until still.
        assert_eq!(verdict(&p, &Seen::At(g(100, 100, 901, 600)), false), Verdict::HideUntilStill);
        assert_eq!(verdict(&p, &Seen::At(g(100, 100, 900, 599)), false), Verdict::HideUntilStill);
        assert_eq!(verdict(&p, &Seen::At(Geo { dpi: 144, ..p }), false), Verdict::HideUntilStill);
        assert_eq!(verdict(&p, &Seen::At(Geo { zoomed: true, ..p }), false), Verdict::HideUntilStill);
        assert_eq!(verdict(&p, &Seen::Gone, false), Verdict::Hide);
    }

    #[test]
    fn a_drag_always_hides_even_when_nothing_moved_yet() {
        let p = g(100, 100, 900, 600);
        assert_eq!(verdict(&p, &Seen::At(p), true), Verdict::HideUntilStill);
        assert_eq!(verdict(&p, &Seen::At(g(110, 100, 910, 600)), true), Verdict::HideUntilStill);
        assert!(!may_return(0, 10_000, true));
        assert!(may_return(500, 500, false));
        assert!(!may_return(501, 500, false));
    }

    #[test]
    fn moving_while_placing_is_caught() {
        let p = g(100, 100, 900, 600);
        assert!(!moved_while_placing(&p, &Seen::At(p)));
        assert!(moved_while_placing(&p, &Seen::At(g(101, 100, 901, 600))));
        assert!(moved_while_placing(&p, &Seen::Gone));
    }

    #[test]
    fn origin_is_flush_with_the_corner_inside_the_border() {
        let p = g(100, 50, 900, 600);
        assert_eq!(overlay_origin(&p, 138, false, 1), (900 - 1 - 138, 51));
        assert_eq!(overlay_origin(&p, 138, true, 1), (101, 51));
        assert_eq!(overlay_origin(&p, 138, false, 0), (762, 50));
        assert_eq!(inset_for(true), 0);
        assert_eq!(inset_for(false), 1);
    }

    #[test]
    fn stack_check_with_and_without_cover() {
        assert!(stacked_right(7, 7, 0, 0));
        assert!(!stacked_right(8, 7, 0, 0));
        assert!(stacked_right(9, 7, 9, 7));
        assert!(!stacked_right(7, 7, 9, 0), "cover must be between");
        assert!(!stacked_right(9, 7, 9, 5));
    }

    #[test]
    fn burst_runs_for_a_while_after_the_last_change() {
        assert!(burst_active(1000, 1000));
        assert!(burst_active(1000, 1000 + BURST_MS - 1));
        assert!(!burst_active(1000, 1000 + BURST_MS));
    }

    #[test]
    fn rows_under_ignores_native_glyphs_and_rejects_busy_rows() {
        let (w, h) = (138usize, 31usize);
        let bg = 0x202124u32;
        let mut block = vec![bg; w * h];
        // Glyph lines (white) over a sixth of each middle row.
        for y in 10..20 {
            for x in 20..43 {
                block[y * w + x] = 0xFFFFFF;
            }
        }
        // A 1 px border on the top row.
        block[..w].fill(0x3C3C3C);
        let rows = rows_under(&block, w, h).unwrap();
        assert_eq!(rows[0], 0x3C3C3C);
        assert!(rows[1..].iter().all(|&c| c == bg));
        // A hovered native close button (red over half the row) is not plain.
        let mut hovered = vec![bg; w * h];
        for y in 0..h {
            for x in 46..138 {
                hovered[y * w + x] = if x >= 92 { 0xC42B1C } else { 0x2D2D2D };
            }
        }
        assert!(rows_under(&hovered, w, h).is_none());
        assert!(rows_under(&[], 0, 0).is_none());
    }

    #[test]
    fn own_dots_in_a_read_are_caught() {
        let painted = [(0xFEBC2E, 0xFEBC2E), (0x28C840, 0x28C840), (0xFF5F57, 0xFF5F57)];
        assert!(read_shows_own_dots(&painted));
        let seen_title_bar = [(0x202124, 0xFEBC2E), (0x202124, 0x28C840), (0xFFFFFF, 0xFF5F57)];
        assert!(!read_shows_own_dots(&seen_title_bar));
        // A red title bar matches one dot, never all three.
        let red_bar = [(0xFF5F57, 0xFEBC2E), (0xFF5F57, 0x28C840), (0xFF5F57, 0xFF5F57)];
        assert!(!read_shows_own_dots(&red_bar));
        assert!(!read_shows_own_dots(&[]));
    }

    #[test]
    fn known_colour_is_judged_on_the_middle_rows() {
        let mut rows = vec![0x0F222Bu32; 31];
        rows[0] = 0x777777; // border
        assert!(known_matches(0x0F222B, &rows));
        assert!(known_matches(0x10232C, &rows));
        assert!(!known_matches(0xF3F3F3, &rows));
        assert!(!known_matches(0x0F222B, &[]));
        assert!(reads_agree(&[1, 2, 3], &[1, 2, 4]));
        assert!(!reads_agree(&[1, 2, 3], &[1, 2]));
        assert!(!reads_agree(&[0x000000], &[0x101010]));
    }
}

/// The WinEvents the window buttons engine listens to, as hook ranges (first event, last event).
/// Exactly the events it acts on (focus, a drag starting and ending, minimise and restore, a
/// window appearing, hiding, closing or changing the stacking order, a window moving, a window
/// cloaked to another desktop) and nothing between them. The hooks used to span
/// EVENT_SYSTEM_FOREGROUND..EVENT_SYSTEM_MINIMIZEEND and EVENT_OBJECT_DESTROY..
/// EVENT_OBJECT_LOCATIONCHANGE, which also took every menu, mouse capture (each click in a
/// browser), scroll, Alt+Tab, dialog, focus, selection and state change in every app, each one a
/// wake-up for Lens and some a full re-read of every window (0.7.2 measure: 37 wake-ups a second
/// typical, over 1,500 at peaks). The window state (window_store.rs) has used the same narrow set
/// since 0.6.
pub const HOOK_RANGES: [(u32, u32); 6] = [
    (0x0003, 0x0003), // EVENT_SYSTEM_FOREGROUND
    (0x000A, 0x000B), // EVENT_SYSTEM_MOVESIZESTART, EVENT_SYSTEM_MOVESIZEEND
    (0x0016, 0x0017), // EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND
    (0x8001, 0x8004), // EVENT_OBJECT_DESTROY, _SHOW, _HIDE, _REORDER
    (0x800B, 0x800B), // EVENT_OBJECT_LOCATIONCHANGE
    (0x8017, 0x8018), // EVENT_OBJECT_CLOAKED, EVENT_OBJECT_UNCLOAKED
];

/// Whether one of [`HOOK_RANGES`] takes `event` (tests only; the hook itself is set per range).
#[cfg(test)]
pub fn hooked(event: u32) -> bool {
    HOOK_RANGES.iter().any(|&(lo, hi)| (lo..=hi).contains(&event))
}

#[cfg(test)]
mod hook_tests {
    use super::*;

    #[test]
    fn hooks_take_what_the_engine_acts_on_and_nothing_else() {
        // Everything win_event_cb has a branch for (or a top-level window's SHOW for a new window).
        for e in [0x0003, 0x000A, 0x000B, 0x0016, 0x0017, 0x8001, 0x8002, 0x8003, 0x8004, 0x800B, 0x8017, 0x8018] {
            assert!(hooked(e), "{e:#x} must be hooked");
        }
        // The chatty ones in between: menus, mouse capture, dialogs, scrolling, Alt+Tab, focus,
        // selection and state changes.
        for e in [0x0004, 0x0005, 0x0006, 0x0007, 0x0008, 0x0009, 0x0010, 0x0011, 0x0012, 0x0013, 0x0014, 0x0015, 0x8005, 0x8006, 0x8007, 0x8008, 0x8009, 0x800A, 0x800C, 0x800E] {
            assert!(!hooked(e), "{e:#x} must not be hooked");
        }
        for &(lo, hi) in &HOOK_RANGES {
            assert!(lo <= hi);
        }
    }

    #[test]
    fn the_engine_hooks_only_these_ranges() {
        let src = include_str!("win_caption_engine.rs");
        let start = src.find("unsafe fn hook_events").expect("hook_events");
        let body = &src[start..];
        assert!(body.contains("track::HOOK_RANGES"), "the engine hooks HOOK_RANGES");
        // One hook call, in the loop over HOOK_RANGES; no wide literal ranges left.
        let call = ["SetWin", "EventHook("].concat();
        assert_eq!(body.matches(call.as_str()).count(), 1);
        assert!(!body.contains("EVENT_SYSTEM_FOREGROUND,\n            EVENT_SYSTEM_MINIMIZEEND"));
    }
}
