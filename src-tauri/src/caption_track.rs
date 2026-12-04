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
/// every second; every 60 ms in the first 2 s, when most of those repaints land. `age_ms` counts
/// from the later of the two.
pub fn follow_gap_ms(age_ms: u64) -> u64 {
    if age_ms < 2_000 {
        60
    } else if age_ms < 6_000 {
        150
    } else {
        1_000
    }
}

/// Whether hidden buttons may come back: the window has been still long enough and isn't being
/// dragged.
pub fn may_return(quiet_until_ms: u64, now_ms: u64, dragging: bool) -> bool {
    !dragging && now_ms >= quiet_until_ms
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
pub fn row_colour(row: &[u32], beside: Option<Beside>) -> Option<u32> {
    let (mode, share) = row_mode(row)?;
    match beside {
        Some(b) if b.share >= BESIDE_PLAIN => Some(b.colour),
        Some(b) if delta(b.colour, mode) <= BESIDE_CLOSE && share >= BESIDE_SHARE => Some(b.colour),
        _ if share >= PLAIN_SHARE => Some(mode),
        _ => None,
    }
}

/// The strip right beside the buttons (6 to 46 px out), checked against one further out (52 to
/// 92 px): only where both show the same colour is it the title bar itself, plain enough to name
/// the row's colour on its own. An app's button or badge right beside Lens's (VS Code's) fills the
/// near strip alone; it can still agree with the row (`BESIDE_CLOSE`) but never paints its colour
/// over the buttons.
pub fn beside_pair(near: Option<Beside>, far: Option<Beside>) -> Option<Beside> {
    let near = near?;
    match far {
        Some(f) if delta(f.colour, near.colour) <= 2 => Some(near),
        _ => Some(Beside { colour: near.colour, share: near.share.min(BESIDE_PLAIN - 0.01) }),
    }
}

/// A strip beside the buttons this plain names the row's colour on its own.
pub const BESIDE_PLAIN: f32 = 0.85;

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

/// Which traffic-light colour a pixel is, if any: 0 red, 1 yellow, 2 green (the saturated
/// shades apps use for their own window buttons).
fn light_of(c: u32) -> Option<usize> {
    let (r, g, b) = (((c >> 16) & 0xFF) as i32, ((c >> 8) & 0xFF) as i32, (c & 0xFF) as i32);
    if r >= 190 && g <= 130 && b <= 130 && r - g >= 90 {
        Some(0)
    } else if r >= 190 && g >= 150 && b <= 110 && r - b >= 110 && (r - g).abs() <= 80 {
        Some(1)
    } else if g >= 150 && r <= 140 && b <= 140 && g - r >= 50 && g - b >= 50 {
        Some(2)
    } else {
        None
    }
}

/// Whether the top of a window already shows its own traffic-light buttons: a red, a yellow and
/// a green dot side by side in one row (any order), each at least about 8 px across at `scale`,
/// 10 to 48 px apart. `block` is `w` x `h` pixels (0x00RRGGBB) read with Lens's own buttons out
/// of the picture. An app that draws its own lights keeps them; Lens never doubles them.
pub fn shows_own_lights(block: &[u32], w: usize, h: usize, scale: f32) -> bool {
    if w == 0 || h == 0 || block.len() < w * h {
        return false;
    }
    // Per colour: pixel count and the sums of x and y (their centroid), per vertical band so two
    // dots of one colour elsewhere don't merge into one; bands are the dot's own row.
    let min_px = ((8.0 * scale) * (8.0 * scale) * 0.6) as usize;
    let band = ((24.0 * scale) as usize).max(8);
    let mut y0 = 0;
    while y0 < h {
        let y1 = (y0 + band).min(h);
        let mut n = [0usize; 3];
        let mut sx = [0usize; 3];
        let mut sy = [0usize; 3];
        for y in y0..y1 {
            for x in 0..w {
                if let Some(k) = light_of(block[y * w + x]) {
                    n[k] += 1;
                    sx[k] += x;
                    sy[k] += y;
                }
            }
        }
        if n.iter().all(|&c| c >= min_px) {
            let cx: Vec<f32> = (0..3).map(|k| sx[k] as f32 / n[k] as f32).collect();
            let cy: Vec<f32> = (0..3).map(|k| sy[k] as f32 / n[k] as f32).collect();
            let mut xs = cx.clone();
            xs.sort_by(|a, b| a.total_cmp(b));
            let gaps_ok = xs.windows(2).all(|p| {
                let g = p[1] - p[0];
                g >= 10.0 * scale && g <= 48.0 * scale
            });
            let row_ok = cy.iter().all(|&y| (y - cy[0]).abs() <= 5.0 * scale);
            // Each colour sits in one dot, not spread across the band (a gradient, a photo).
            let compact = (0..3).all(|k| n[k] as f32 <= (26.0 * scale) * (26.0 * scale));
            if gaps_ok && row_ok && compact {
                return true;
            }
        }
        // Overlapping bands, so a row of dots on a band edge is still seen whole.
        y0 += band / 2;
    }
    false
}

#[cfg(test)]
mod tests {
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

    fn dots(w: usize, h: usize, bg: u32, at: &[(usize, usize, usize, u32)]) -> Vec<u32> {
        let mut v = vec![bg; w * h];
        for &(cx, cy, r, c) in at {
            for y in 0..h {
                for x in 0..w {
                    let (dx, dy) = (x as i64 - cx as i64, y as i64 - cy as i64);
                    if dx * dx + dy * dy <= (r * r) as i64 {
                        v[y * w + x] = c;
                    }
                }
            }
        }
        v
    }

    #[test]
    fn own_lights_are_seen_in_any_order() {
        let (r, y, g) = (0xFF5F57, 0xFEBC2E, 0x28C840);
        // macOS order, and Lens's own order (yellow, green, red), on dark and light bars.
        assert!(shows_own_lights(&dots(200, 60, 0x1E1E1E, &[(40, 30, 6, r), (60, 30, 6, y), (80, 30, 6, g)]), 200, 60, 1.0));
        assert!(shows_own_lights(&dots(200, 60, 0xF2F2F2, &[(100, 20, 7, y), (124, 20, 7, g), (148, 20, 7, r)]), 200, 60, 1.0));
        // 150% scale.
        assert!(shows_own_lights(&dots(300, 90, 0x202020, &[(150, 40, 10, y), (185, 40, 10, g), (220, 40, 10, r)]), 300, 90, 1.5));
    }

    #[test]
    fn other_tops_are_not_own_lights() {
        let (r, y, g) = (0xFF5F57, 0xFEBC2E, 0x28C840);
        // Plain bar; Windows' red Close hover alone; two lights only; lights far apart; a
        // traffic-light gradient across the whole band.
        assert!(!shows_own_lights(&vec![0x202020; 200 * 60], 200, 60, 1.0));
        let mut close = vec![0x202020; 200 * 60];
        for yy in 0..31 {
            for xx in 154..200 {
                close[yy * 200 + xx] = 0xC42B1C;
            }
        }
        assert!(!shows_own_lights(&close, 200, 60, 1.0));
        assert!(!shows_own_lights(&dots(200, 60, 0x1E1E1E, &[(40, 30, 6, r), (60, 30, 6, y)]), 200, 60, 1.0));
        assert!(!shows_own_lights(&dots(300, 60, 0x1E1E1E, &[(20, 30, 6, r), (120, 30, 6, y), (220, 30, 6, g)]), 300, 60, 1.0));
        // Dots on different rows (an icon column, not a button row).
        assert!(!shows_own_lights(&dots(200, 90, 0x1E1E1E, &[(40, 10, 6, r), (60, 40, 6, y), (80, 75, 6, g)]), 200, 90, 1.0));
        // Big blocks of colour (a banner image), not dots.
        let mut banner = vec![0u32; 200 * 60];
        for yy in 0..60 {
            for xx in 0..200 {
                banner[yy * 200 + xx] = if xx < 66 { r } else if xx < 133 { y } else { g };
            }
        }
        assert!(!shows_own_lights(&banner, 200, 60, 1.0));
    }

    #[test]
    fn an_app_button_beside_does_not_colour_the_row() {
        let b = |colour, share| Some(Beside { colour, share });
        // VS Code: a 0x313131 button fills the near strip; further out and under, the title bar
        // is 0x181818.
        let row = vec![0x181818u32; 138];
        assert_eq!(row_colour(&row, beside_pair(b(0x313131, 1.0), b(0x181818, 1.0))), Some(0x181818));
        // Firefox private, inactive: its buttons area is a shade of its own, and the title bar is
        // the same on both strips, so it wins.
        let row = vec![0x252428u32; 138];
        assert_eq!(row_colour(&row, beside_pair(b(0x100D18, 1.0), b(0x100D18, 1.0))), Some(0x100D18));
        // Nothing readable further out (a narrow window): the near strip can only agree.
        assert_eq!(row_colour(&row, beside_pair(b(0x100D18, 1.0), None)), Some(0x252428));
        assert_eq!(beside_pair(None, b(0x100D18, 1.0)), None);
    }
}
