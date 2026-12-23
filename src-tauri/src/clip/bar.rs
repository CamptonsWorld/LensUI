//! The Magic selection bar's rules, as pure functions (docs/plans/SELECTION_BAR.md §2–§3):
//! where it goes, which clipboard buttons it offers, which gestures open it and what closes it.
//! The Windows layer (`uia.rs`, `commands/selection_bar.rs`) gathers the facts and calls these;
//! everything here is plain data in, plain data out, so it is tested without Windows.

/// A screen rectangle in physical pixels.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl Rect {
    pub const fn new(x: i32, y: i32, w: i32, h: i32) -> Self {
        Self { x, y, w, h }
    }
    pub fn right(&self) -> i32 {
        self.x + self.w
    }
    pub fn bottom(&self) -> i32 {
        self.y + self.h
    }
    pub fn contains(&self, p: (i32, i32)) -> bool {
        p.0 >= self.x && p.0 < self.right() && p.1 >= self.y && p.1 < self.bottom()
    }
    /// Distance from `p` to the nearest point of the rectangle (0 inside).
    pub fn distance(&self, p: (i32, i32)) -> i32 {
        let dx = (self.x - p.0).max(p.0 - self.right()).max(0) as i64;
        let dy = (self.y - p.1).max(p.1 - self.bottom()).max(0) as i64;
        ((dx * dx + dy * dy) as f64).sqrt().round() as i32
    }
    pub fn is_empty(&self) -> bool {
        self.w <= 0 || self.h <= 0
    }
    /// The same rectangle, `by` larger on every side.
    pub fn grown(&self, by: i32) -> Rect {
        Rect::new(self.x - by, self.y - by, self.w + 2 * by, self.h + 2 * by)
    }
    /// The smallest rectangle around both.
    pub fn hull(&self, o: &Rect) -> Rect {
        let (x, y) = (self.x.min(o.x), self.y.min(o.y));
        Rect::new(x, y, self.right().max(o.right()) - x, self.bottom().max(o.bottom()) - y)
    }
}

// ---- placement -----------------------------------------------------------------------------

/// Logical pixels between the selection and the bar.
pub const GAP: f64 = 8.0;
/// Logical pixels below the pointer when there is no selection rectangle (clears the cursor).
pub const POINTER_CLEARANCE: f64 = 22.0;
/// The bar starts this far (logical) left of the selection's end, so its first button sits under it.
pub const LEAD: f64 = 16.0;
/// A selection rectangle further than this (physical px) from where the mouse was released is
/// treated as bogus (some apps report the whole document or a stale caret).
pub const MAX_RECT_DISTANCE: i32 = 600;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Placement {
    /// By the end you let go at (default): below the last line, or above the first one after a
    /// drag upwards. The other side when there is no room.
    Below,
    /// Above the start of the selection; below when there is no room.
    Above,
    /// Just below the pointer, wherever the selection is.
    Pointer,
}

impl Placement {
    pub fn parse(s: &str) -> Self {
        match s {
            "above" => Placement::Above,
            "pointer" => Placement::Pointer,
            _ => Placement::Below,
        }
    }
}

/// Where the bar window goes, in physical pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Placed {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
    /// It ended up above the selection (or pointer).
    pub above: bool,
}

/// The selection's line rectangles as UI Automation reports them (one per line, in order). Empty
/// or implausible rectangles are dropped; `None` when nothing usable is left.
pub fn usable_lines(lines: &[Rect], release: (i32, i32)) -> Option<(Rect, Rect)> {
    let ok: Vec<Rect> = lines
        .iter()
        .copied()
        .filter(|r| !r.is_empty() && r.w < 20_000 && r.h < 4_000 && r.distance(release) <= MAX_RECT_DISTANCE)
        .collect();
    Some((*ok.first()?, *ok.last()?))
}

/// Places a `size_logical` bar for a selection whose first and last line rectangles are `lines`
/// (or, without them, the point where the mouse was released), inside the monitor's work area,
/// at the monitor's `scale`.
pub fn place(lines: Option<(Rect, Rect)>, release: (i32, i32), size_logical: (f64, f64), work: Rect, scale: f64, pref: Placement) -> Placed {
    let scale = if scale.is_finite() && scale > 0.25 { scale.min(8.0) } else { 1.0 };
    let px = |v: f64| (v * scale).round() as i32;
    let w = px(size_logical.0.max(1.0)).min(work.w.max(1));
    let h = px(size_logical.1.max(1.0)).min(work.h.max(1));
    let gap = px(GAP);
    // (anchor x, y below, y above) for the chosen anchor.
    let (ax, below, above) = match (pref, lines) {
        (Placement::Pointer, _) | (_, None) => (release.0, release.1 + px(POINTER_CLEARANCE), release.1 - gap - h),
        (_, Some((first, last))) => (last.right(), last.bottom() + gap, first.y - gap - h),
    };
    let fits_below = below + h <= work.bottom();
    let fits_above = above >= work.y;
    let go_above = match pref {
        Placement::Above => fits_above || !fits_below,
        _ => !fits_below && fits_above,
    };
    let y = if go_above { above } else { below };
    let x = ax - px(LEAD);
    let clamp = |v: i32, lo: i32, hi: i32| if hi < lo { lo } else { v.clamp(lo, hi) };
    Placed {
        x: clamp(x, work.x, work.right() - w),
        y: clamp(y, work.y, work.bottom() - h),
        w,
        h,
        above: go_above,
    }
}

/// How far (logical px) the bar may sit from the pointer. Past it (a triple click in the middle of
/// a long paragraph) it goes to the pointer instead of the far end of the text.
pub const REACH: f64 = 140.0;
/// Space kept between the bar and the edge of the screen (logical px).
pub const EDGE: f64 = 6.0;

/// Where the pill goes for a selection made from `down` to `release` (all physical px; `size` is
/// logical). It is centred on the pointer, on the side the drag ended, so the hand never has to
/// travel and the bar never lands under the pointer.
pub fn place_bar(lines: Option<(Rect, Rect)>, down: (i32, i32), release: (i32, i32), size: (f64, f64), work: Rect, scale: f64, pref: Placement) -> Placed {
    let scale = if scale.is_finite() && scale > 0.25 { scale.min(8.0) } else { 1.0 };
    let px = |v: f64| (v * scale).round() as i32;
    let w = px(size.0.max(1.0)).min(work.w.max(1));
    let h = px(size.1.max(1.0)).min(work.h.max(1));
    let gap = px(GAP);
    let (px_below, px_above) = (release.1 + px(POINTER_CLEARANCE), release.1 - gap - h);
    let lines = if pref == Placement::Pointer { None } else { lines };
    let (below, above, upward) = match lines {
        None => (px_below, px_above, false),
        Some((first, last)) => {
            // Let go in the margin past the text: clear the pointer as well as the line.
            let below = (last.bottom() + gap).max(if release.1 >= last.bottom() { px_below } else { i32::MIN });
            let above = (first.y - gap - h).min(if release.1 < first.y { px_above } else { i32::MAX });
            let below = if below - release.1 > px(REACH) { px_below } else { below };
            let above = if release.1 - (above + h) > px(REACH) { px_above } else { above };
            (below, above, release.1 < down.1 - first.h.max(1) / 2 && first.y < last.y)
        }
    };
    let fits_below = below + h <= work.bottom();
    let fits_above = above >= work.y;
    let go_above = if pref == Placement::Above || upward { fits_above || !fits_below } else { !fits_below && fits_above };
    // Over the text of the line it sits by, as near the pointer as that allows.
    let cx = match lines {
        Some((first, last)) => {
            let l = if go_above { first } else { last };
            release.0.clamp(l.x, l.right().max(l.x))
        }
        None => release.0,
    };
    let clamp = |v: i32, lo: i32, hi: i32| if hi < lo { lo } else { v.clamp(lo, hi) };
    let edge = px(EDGE).min((work.w - w).max(0) / 2);
    Placed {
        x: clamp(cx - w / 2, work.x + edge, work.right() - w - edge),
        y: clamp(if go_above { above } else { below }, work.y, work.bottom() - h),
        w,
        h,
        above: go_above,
    }
}

/// Room More's list needs under the pill (logical px): its cap in selectionBar.css plus padding.
pub const MORE_ROOM: f64 = 290.0;

/// Should More open upwards for a pill at `pill`? Only when it doesn't fit below and does above.
pub fn more_opens_up(pill: Rect, work: Rect, scale: f64) -> bool {
    let room = (MORE_ROOM * scale).round() as i32;
    pill.bottom() + room > work.bottom() && pill.y - room >= work.y
}

/// The pill's rectangle after More opened or closed (`size` physical): the row of buttons stays
/// exactly where it is and only the far edge moves.
pub fn resized(pill: Rect, size: (i32, i32), up: bool) -> Rect {
    Rect::new(pill.x, if up { pill.bottom() - size.1 } else { pill.y }, size.0, size.1)
}

// ---- Cut / Copy / Paste ------------------------------------------------------------------------

/// What Lens learnt about the focused element and the clipboard (no text is read for this).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Probe {
    /// UIA ValuePattern present and `IsReadOnly == false`.
    pub value_writable: bool,
    /// UIA TextEditPattern present.
    pub text_edit: bool,
    /// The clipboard holds text (`CF_UNICODETEXT` available; the text itself is not read).
    pub clipboard_text: bool,
    /// The clipboard carries a "private" marker (password managers): no preview of it.
    pub clipboard_private: bool,
    /// The app runs elevated or protected: no keys can be sent to it.
    pub inaccessible: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Availability {
    pub cut: bool,
    pub copy: bool,
    pub paste: bool,
    /// Paste may show the first line of what it will paste.
    pub paste_preview: bool,
    pub editable: bool,
}

pub fn availability(p: Probe) -> Availability {
    if p.inaccessible {
        return Availability::default();
    }
    let editable = p.value_writable || p.text_edit;
    let paste = editable && p.clipboard_text;
    Availability { cut: editable, copy: true, paste, paste_preview: paste && !p.clipboard_private, editable }
}

/// The first line of the clipboard text for Paste's hover preview, shortened.
pub fn paste_preview(text: &str, max_chars: usize) -> String {
    let line = text.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("");
    let mut out: String = line.chars().take(max_chars).collect();
    if line.chars().count() > max_chars {
        out.push('…');
    }
    out
}

/// The three keys the bar sends (always to the app that owns the selection).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClipKey {
    Cut,
    Copy,
    Paste,
}

impl ClipKey {
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "cut" => Some(ClipKey::Cut),
            "copy" => Some(ClipKey::Copy),
            "paste" => Some(ClipKey::Paste),
            _ => None,
        }
    }
    /// The virtual key sent with Ctrl.
    pub fn vk(self) -> u16 {
        match self {
            ClipKey::Cut => 0x58,
            ClipKey::Copy => 0x43,
            ClipKey::Paste => 0x56,
        }
    }
    pub fn allowed(self, a: &Availability) -> bool {
        match self {
            ClipKey::Cut => a.cut,
            ClipKey::Copy => a.copy,
            ClipKey::Paste => a.paste,
        }
    }
}

// ---- when it appears ---------------------------------------------------------------------------

/// Which gestures open the bar (Settings › Advanced › Trigger).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Triggers {
    pub drag: bool,
    pub double_click: bool,
    pub triple_click: bool,
}

impl Default for Triggers {
    fn default() -> Self {
        Self { drag: true, double_click: true, triple_click: true }
    }
}

/// One finished left-button gesture, as the mouse hook saw it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Gesture {
    pub down: (i32, i32),
    pub up: (i32, i32),
    pub held_ms: u32,
    /// 1 = single click, 2 = double, 3 = triple (or more).
    pub clicks: u32,
    /// Shift, Ctrl, Alt or Win was down at release.
    pub modifier_held: bool,
    /// How long the button was held still before the pointer first moved (ms).
    pub still_before_move_ms: u32,
}

/// Magic Mouse's hold-then-drag grab (magicWaves.mouse): a drag that started after the button was
/// held still this long belongs to Magic Mouse, not to the bar.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct MagicMouse {
    pub on: bool,
    pub hold_ms: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NoBar {
    NotASelection,
    TriggerOff,
    ModifierHeld,
    MagicMouseGrab,
}

/// Does this gesture end a selection that should open the bar? (Text is read afterwards, and
/// only when this says yes.)
pub fn gesture_opens(g: &Gesture, t: Triggers, mm: MagicMouse) -> Result<(), NoBar> {
    let (dx, dy) = ((g.up.0 - g.down.0) as i64, (g.up.1 - g.down.1) as i64);
    let dragged = dx * dx + dy * dy >= 36 && g.held_ms >= 80;
    let kind_on = if g.clicks >= 3 {
        t.triple_click
    } else if g.clicks == 2 {
        t.double_click
    } else if dragged {
        t.drag
    } else {
        return Err(NoBar::NotASelection);
    };
    if !kind_on {
        return Err(NoBar::TriggerOff);
    }
    if g.modifier_held {
        return Err(NoBar::ModifierHeld);
    }
    if mm.on && dragged && g.clicks <= 1 && g.still_before_move_ms >= mm.hold_ms.max(200) {
        return Err(NoBar::MagicMouseGrab);
    }
    Ok(())
}

/// How far (logical px) from the selected text the mouse may have gone down or up and still have
/// made that selection.
pub const TOUCH: f64 = 40.0;
/// The same sideways, for a drag that starts or ends in the margin beside the text.
pub const MARGIN: f64 = 600.0;

/// Did this gesture make the selection that was read? Reading says what is selected now, not when
/// it was selected: dragging a scroll bar, a window or a slider, or double-clicking a button, while
/// some text is still selected finds that old text, and the bar used to pop up over it again.
///
/// `lines`: the selection's visible rectangles (empty when the app doesn't report them). `same`:
/// it is the text the last read found in this window. `again`: this gesture started where that one did.
pub fn made_by(lines: &[Rect], g: &Gesture, same: bool, again: bool, scale: f64) -> bool {
    let real: Vec<&Rect> = lines.iter().filter(|r| !r.is_empty() && r.w < 20_000 && r.h < 4_000).collect();
    let Some(first) = real.first() else {
        return !same || again;
    };
    let hull = real.iter().fold(**first, |h, r| h.hull(r));
    let s = if scale.is_finite() && scale > 0.25 { scale } else { 1.0 };
    let (touch, margin) = ((TOUCH * s) as i32, (MARGIN * s) as i32);
    let tight = |p| hull.distance(p) <= touch;
    if same || g.clicks >= 2 {
        // Selecting it again starts on it; so does every double or triple click.
        return tight(g.down);
    }
    let beside = |p: (i32, i32)| hull.grown(touch).y <= p.1 && p.1 < hull.grown(touch).bottom() && hull.distance(p) <= margin;
    (tight(g.down) && hull.distance(g.up) <= margin) || (beside(g.down) && beside(g.up))
}

/// Counts clicks: a press within the double-click time and 4 px of the last one adds one.
pub fn next_click_count(prev: u32, since_last_ms: u32, double_click_ms: u32, moved: (i32, i32)) -> u32 {
    if since_last_ms <= double_click_ms && moved.0.abs() <= 4 && moved.1.abs() <= 4 {
        (prev + 1).min(3)
    } else {
        1
    }
}

/// The wait after release before the selection is read (Settings › delay, 0–600 ms).
pub fn clamp_delay(ms: u32) -> u32 {
    ms.min(600)
}

/// After a double click, how long to wait for a third press before the bar shows (ms).
pub const THIRD_CLICK_MS: u32 = 300;

/// The whole wait between letting go and reading: the person's delay, at least 40 ms so the app
/// can finish its own selection. After a double click it is long enough to see a third press
/// coming, so a triple click opens the bar once instead of flashing it twice.
pub fn settle_ms(clicks: u32, delay_ms: u32, double_click_ms: u32, triple_on: bool) -> u32 {
    let base = clamp_delay(delay_ms).max(40);
    if clicks == 2 && triple_on {
        base.max(double_click_ms.min(THIRD_CLICK_MS))
    } else {
        base
    }
}

/// How long the one retry after a timed-out selection read waits (see [`retry_after_timeout`]).
pub const READ_RETRY_TIMEOUT_MS: u64 = 250;

/// The same retry before any read has answered since the bar started. The first read into an app
/// loads its UI Automation provider, which can take well over a second on a cold PC (seen on the
/// Windows runner with Notepad): with only 250 ms the first selection after turning the bar on
/// showed nothing. The bar's worker is its own thread, so this delays nobody's click.
pub const COLD_READ_RETRY_TIMEOUT_MS: u64 = 2500;

/// Whether a selection read that ran out of time gets another chance, and for how long.
///
/// A cold UI Automation read (first read after start-up, or the first into an app whose
/// provider isn't loaded yet) is slow, not lost: the read is still running and usually answers
/// shortly after the budget. So the selection bar (`bubble`) waits once more, for a short bounded
/// time, for that same read; it never starts a second one (that would queue behind the first or
/// pay the cold cost again on a fresh thread). Exactly one retry: `attempt` counts the waits that
/// already timed out. Reads someone asked for (`bubble == false`) don't wait: the person is
/// waiting for them. A read whose worker went away (`disconnected`) has nothing to wait for.
pub fn retry_after_timeout(bubble: bool, attempt: u32, disconnected: bool, warm: bool) -> Option<u64> {
    (bubble && attempt == 1 && !disconnected).then_some(if warm { READ_RETRY_TIMEOUT_MS } else { COLD_READ_RETRY_TIMEOUT_MS })
}

/// Too short a selection opens nothing (Settings › minimum characters).
pub fn long_enough(chars: usize, min_chars: u32) -> bool {
    chars >= (min_chars.clamp(1, 50) as usize)
}

// ---- what closes it ------------------------------------------------------------------------------

/// The live bar, as the hide rules see it.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Live {
    /// Which offer this is (`BarShow::seq`), so a late "hide" can't close a newer bar.
    pub seq: u64,
    /// The pill as drawn (physical px), without the window's see-through edge.
    pub rect: Rect,
    /// The selected text and where the mouse was let go: being there is not being away.
    pub home: Rect,
    /// `uia::moved_on()` when the mouse was let go; a different count now means the person went on.
    pub token: u64,
    /// The pointer is on the pill (it takes clicks) / within reach (it is drawn solid).
    pub over: bool,
    pub near: bool,
    /// The window that owned the selection (the app's top-level HWND).
    pub owner: isize,
    pub shown_ms: u64,
    /// Last time the pointer was over the bar (hovering keeps it open).
    pub hover_ms: u64,
    /// 0 = never hides on its own.
    pub auto_hide_ms: u32,
    /// Physical pixels the pointer may wander from the bar.
    pub away_px: i32,
    /// The pointer has moved on since the bar showed (outside [`keeps_alive`]'s band). Until
    /// then the person is still reading it, so auto-hide waits: a still pointer never times out.
    pub wandered: bool,
    /// The bar's own direct hotkeys, as (modifier bits, virtual key). See [`mods`].
    pub hotkeys: Vec<(u8, u32)>,
}

/// Modifier bits for [`Live::hotkeys`].
pub fn mods(ctrl: bool, alt: bool, shift: bool, win: bool) -> u8 {
    (ctrl as u8) | (alt as u8) << 1 | (shift as u8) << 2 | (win as u8) << 3
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Input {
    /// A key went down: virtual key, held modifiers ([`mods`]), injected by a program.
    Key { vk: u32, mods: u8, injected: bool },
    /// A mouse button went down at a point.
    Press { x: i32, y: i32 },
    /// The wheel turned with the pointer at this point.
    Wheel { x: i32, y: i32 },
    Move { x: i32, y: i32 },
    /// The foreground window is now this one.
    Foreground(isize),
    /// The clock (ms, same base as `shown_ms`).
    Tick(u64),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Hide {
    /// Esc: the bar hides and the key is consumed (the app never sees it).
    Esc,
    /// Another key: the bar hides and the key reaches the app.
    Key,
    ClickElsewhere,
    Scroll,
    Away,
    FocusChanged,
    Timeout,
}

impl Hide {
    pub fn id(self) -> &'static str {
        match self {
            Hide::Esc => "esc",
            Hide::Key => "key",
            Hide::ClickElsewhere => "click",
            Hide::Scroll => "scroll",
            Hide::Away => "away",
            Hide::FocusChanged => "focus",
            Hide::Timeout => "timeout",
        }
    }
    /// Only Esc is ever swallowed, and only while the bar shows.
    pub fn consumes(self) -> bool {
        self == Hide::Esc
    }
}

const VK_ESCAPE: u32 = 0x1B;

/// Keys that never close the bar on their own: Shift, Ctrl, Alt, the Windows keys, Caps/Num/Scroll lock.
pub fn is_modifier_key(vk: u32) -> bool {
    matches!(vk, 0x10 | 0x11 | 0x12 | 0xA0..=0xA5 | 0x5B | 0x5C | 0x14 | 0x90 | 0x91)
}

/// Should this input close the bar, and how?
pub fn hide_for(live: &Live, input: Input) -> Option<Hide> {
    match input {
        Input::Key { vk, mods, injected } => {
            // Lens's own Ctrl+C/X/V (sent by the bar) and modifier presses never close it.
            if injected || is_modifier_key(vk) {
                return None;
            }
            if vk == VK_ESCAPE && mods == 0 {
                return Some(Hide::Esc);
            }
            if live.hotkeys.contains(&(mods, vk)) {
                return None;
            }
            Some(Hide::Key)
        }
        Input::Press { x, y } => (!live.rect.contains((x, y))).then_some(Hide::ClickElsewhere),
        // Over the bar the wheel scrolls More's list; anywhere else the text moves away under it.
        Input::Wheel { x, y } => (!live.rect.contains((x, y))).then_some(Hide::Scroll),
        Input::Move { x, y } => (live.away_px > 0 && away(live, (x, y)) > live.away_px).then_some(Hide::Away),
        Input::Foreground(h) => (h != 0 && h != live.owner).then_some(Hide::FocusChanged),
        Input::Tick(now) => {
            let since = live.shown_ms.max(live.hover_ms);
            (live.auto_hide_ms > 0 && live.wandered && now >= since + live.auto_hide_ms as u64).then_some(Hide::Timeout)
        }
    }
}

/// How far the pointer is from the bar or the text it belongs to, whichever is nearer.
pub fn away(live: &Live, p: (i32, i32)) -> i32 {
    let bar = live.rect.distance(p);
    if live.home.is_empty() { bar } else { bar.min(live.home.distance(p)) }
}

/// Is the pointer close enough for the bar to be drawn solid? Past half the hide distance it
/// fades back, so it leaves the way it came instead of vanishing at a line nobody can see.
pub fn is_near(live: &Live, p: (i32, i32)) -> bool {
    live.away_px <= 0 || away(live, p) * 2 <= live.away_px
}

/// Has the pointer already gone somewhere else before the bar could show?
pub fn pointer_left(home: Rect, p: (i32, i32), away_px: i32) -> bool {
    away_px > 0 && home.distance(p) > away_px
}

/// Does the pointer moving here count as "still using the bar" for the auto-hide timer? On the
/// bar, or close to it (a quarter of the hide distance, at least 24 px): someone reading the bar
/// with the pointer resting by the selection's end shouldn't see it vanish under them.
pub fn keeps_alive(live: &Live, p: (i32, i32)) -> bool {
    live.rect.contains(p) || live.rect.distance(p) <= (live.away_px / 4).max(24)
}

/// Clamped settings values.
pub fn clamp_auto_hide(ms: u32) -> u32 {
    if ms == 0 {
        0
    } else {
        ms.clamp(1500, 30_000)
    }
}
pub fn clamp_away(px: u32) -> u32 {
    px.clamp(40, 600)
}

// ---- what is behind the bar ---------------------------------------------------------------------

/// Half-size of the patch of screen looked at around the end of the selection (physical px).
pub const BACKDROP_HALF: (i32, i32) = (120, 48);

/// Is the screen around the selection light or dark? `pixels` are 0x00RRGGBB. The median
/// brightness decides, so the text itself, the selection highlight and a picture's edge don't
/// swing it. `None` for an empty capture. The pixels are looked at once and dropped: nothing is
/// kept, stored or sent, and only "light" or "dark" leaves this function.
pub fn backdrop_of(pixels: &[u32]) -> Option<&'static str> {
    if pixels.is_empty() {
        return None;
    }
    // Perceived brightness 0..=255 (Rec. 601 weights, integer maths), as a histogram.
    let mut hist = [0u32; 256];
    for p in pixels {
        let (r, g, b) = ((p >> 16) & 0xFF, (p >> 8) & 0xFF, p & 0xFF);
        hist[((r * 299 + g * 587 + b * 114) / 1000).min(255) as usize] += 1;
    }
    let half = (pixels.len() as u32).div_ceil(2);
    let mut seen = 0u32;
    let median = hist
        .iter()
        .position(|n| {
            seen += n;
            seen >= half
        })
        .unwrap_or(0);
    Some(if median >= 128 { "light" } else { "dark" })
}

/// The patch to look at for a selection that ended at `release`, kept inside `work`.
pub fn backdrop_patch(release: (i32, i32), work: Rect) -> Rect {
    let (hw, hh) = BACKDROP_HALF;
    let w = (hw * 2).min(work.w.max(1));
    let h = (hh * 2).min(work.h.max(1));
    let x = (release.0 - hw).clamp(work.x, (work.x + work.w - w).max(work.x));
    let y = (release.1 - hh).clamp(work.y, (work.y + work.h - h).max(work.y));
    Rect::new(x, y, w, h)
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: Rect = Rect::new(0, 0, 1920, 1040);

    #[test]
    fn sits_eight_px_below_the_end_of_the_selection() {
        let line = Rect::new(200, 300, 400, 20);
        let p = place(Some((line, line)), (600, 310), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert_eq!((p.x, p.y, p.w, p.h, p.above), (600 - 16, 328, 300, 40, false));
    }

    #[test]
    fn uses_the_last_line_for_a_multi_line_selection() {
        let first = Rect::new(200, 300, 600, 20);
        let last = Rect::new(100, 340, 250, 20);
        let p = place(Some((first, last)), (350, 350), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert_eq!((p.x, p.y), (350 - 16, 368));
    }

    #[test]
    fn flips_above_near_the_bottom_edge() {
        let line = Rect::new(200, 1010, 400, 20);
        let p = place(Some((line, line)), (600, 1020), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert!(p.above);
        assert_eq!(p.y, 1010 - 8 - 40);
        // "Above" preferred, but no room above: goes below.
        let top = Rect::new(200, 4, 400, 20);
        let p = place(Some((top, top)), (600, 10), (300.0, 40.0), WORK, 1.0, Placement::Above);
        assert!(!p.above);
        assert_eq!(p.y, 32);
    }

    #[test]
    fn clamps_to_the_work_area() {
        let line = Rect::new(1800, 300, 110, 20);
        let p = place(Some((line, line)), (1910, 310), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert_eq!(p.x, 1920 - 300);
        let line = Rect::new(0, 300, 5, 20);
        let p = place(Some((line, line)), (5, 310), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert_eq!(p.x, 0);
        // A second monitor on the left with negative coordinates.
        let left = Rect::new(-1280, 0, 1280, 984);
        let line = Rect::new(-1300, 500, 20, 20);
        let p = place(Some((line, line)), (-1290, 510), (300.0, 40.0), left, 1.0, Placement::Below);
        assert_eq!(p.x, -1280);
        // Never larger than the work area.
        let tiny = Rect::new(0, 0, 200, 30);
        let p = place(None, (10, 10), (300.0, 40.0), tiny, 1.0, Placement::Below);
        assert_eq!((p.w, p.h, p.x, p.y), (200, 30, 0, 0));
    }

    #[test]
    fn scales_with_the_monitor_dpi() {
        let line = Rect::new(400, 600, 800, 40);
        let p = place(Some((line, line)), (1200, 620), (300.0, 40.0), Rect::new(0, 0, 3840, 2100), 1.5, Placement::Below);
        assert_eq!((p.w, p.h), (450, 60));
        assert_eq!(p.y, 640 + 12);
        assert_eq!(p.x, 1200 - 24);
        // Nonsense scale falls back to 1.
        let p = place(Some((line, line)), (1200, 620), (300.0, 40.0), Rect::new(0, 0, 3840, 2100), f64::NAN, Placement::Below);
        assert_eq!(p.w, 300);
    }

    #[test]
    fn falls_back_to_the_release_point() {
        let p = place(None, (500, 500), (300.0, 40.0), WORK, 1.0, Placement::Below);
        assert_eq!((p.x, p.y), (500 - 16, 522));
        let line = Rect::new(200, 300, 400, 20);
        let p = place(Some((line, line)), (500, 500), (300.0, 40.0), WORK, 1.0, Placement::Pointer);
        assert_eq!(p.y, 522, "at the pointer ignores the selection");
        // Bogus rectangles (empty, huge, far from the pointer) are not used.
        assert_eq!(usable_lines(&[Rect::new(0, 0, 0, 0)], (10, 10)), None);
        assert_eq!(usable_lines(&[Rect::new(0, 0, 50_000, 20)], (10, 10)), None);
        assert_eq!(usable_lines(&[Rect::new(3000, 3000, 20, 20)], (10, 10)), None);
        let a = Rect::new(10, 10, 100, 20);
        let b = Rect::new(10, 40, 60, 20);
        assert_eq!(usable_lines(&[a, Rect::default(), b], (50, 50)), Some((a, b)));
    }

    #[test]
    fn clipboard_buttons_follow_what_would_work() {
        let read_only = availability(Probe { clipboard_text: true, ..Default::default() });
        assert_eq!((read_only.cut, read_only.copy, read_only.paste), (false, true, false));
        let edit = availability(Probe { value_writable: true, ..Default::default() });
        assert_eq!((edit.cut, edit.copy, edit.paste), (true, true, false), "nothing to paste");
        let edit = availability(Probe { text_edit: true, clipboard_text: true, ..Default::default() });
        assert!(edit.cut && edit.paste && edit.paste_preview);
        let private = availability(Probe { text_edit: true, clipboard_text: true, clipboard_private: true, ..Default::default() });
        assert!(private.paste && !private.paste_preview, "a password on the clipboard is never previewed");
        let elevated = availability(Probe { text_edit: true, clipboard_text: true, inaccessible: true, ..Default::default() });
        assert_eq!(elevated, Availability::default(), "no keys into elevated apps");
        assert!(ClipKey::Copy.allowed(&read_only) && !ClipKey::Cut.allowed(&read_only));
        assert_eq!(ClipKey::parse("paste"), Some(ClipKey::Paste));
        assert_eq!(ClipKey::parse("delete"), None);
        assert_eq!((ClipKey::Cut.vk(), ClipKey::Copy.vk(), ClipKey::Paste.vk()), (0x58, 0x43, 0x56));
    }

    #[test]
    fn paste_preview_is_one_short_line() {
        assert_eq!(paste_preview("\n  hello world \nsecond", 40), "hello world");
        assert_eq!(paste_preview("abcdef", 3), "abc…");
        assert_eq!(paste_preview("", 10), "");
    }

    fn g(down: (i32, i32), up: (i32, i32), held: u32, clicks: u32) -> Gesture {
        Gesture { down, up, held_ms: held, clicks, ..Default::default() }
    }

    #[test]
    fn gestures_that_open_it() {
        let t = Triggers::default();
        let mm = MagicMouse::default();
        assert_eq!(gesture_opens(&g((0, 0), (40, 0), 300, 1), t, mm), Ok(()));
        assert_eq!(gesture_opens(&g((0, 0), (2, 2), 300, 1), t, mm), Err(NoBar::NotASelection));
        assert_eq!(gesture_opens(&g((0, 0), (40, 0), 20, 1), t, mm), Err(NoBar::NotASelection), "a flick");
        assert_eq!(gesture_opens(&g((5, 5), (5, 5), 10, 2), t, mm), Ok(()));
        assert_eq!(gesture_opens(&g((5, 5), (5, 5), 10, 3), t, mm), Ok(()));
        let no_double = Triggers { double_click: false, ..t };
        assert_eq!(gesture_opens(&g((5, 5), (5, 5), 10, 2), no_double, mm), Err(NoBar::TriggerOff));
        let no_drag = Triggers { drag: false, ..t };
        assert_eq!(gesture_opens(&g((0, 0), (40, 0), 300, 1), no_drag, mm), Err(NoBar::TriggerOff));
        let shift = Gesture { modifier_held: true, ..g((0, 0), (40, 0), 300, 1) };
        assert_eq!(gesture_opens(&shift, t, mm), Err(NoBar::ModifierHeld));
    }

    #[test]
    fn magic_mouse_grab_takes_precedence() {
        let t = Triggers::default();
        let mm = MagicMouse { on: true, hold_ms: 400 };
        let grab = Gesture { still_before_move_ms: 450, ..g((0, 0), (200, 120), 900, 1) };
        assert_eq!(gesture_opens(&grab, t, mm), Err(NoBar::MagicMouseGrab));
        let quick = Gesture { still_before_move_ms: 90, ..grab };
        assert_eq!(gesture_opens(&quick, t, mm), Ok(()));
        assert_eq!(gesture_opens(&grab, t, MagicMouse { on: false, hold_ms: 400 }), Ok(()), "only while Magic Mouse is on");
    }

    #[test]
    fn click_counting_delay_and_length() {
        assert_eq!(next_click_count(1, 200, 500, (1, 1)), 2);
        assert_eq!(next_click_count(2, 200, 500, (0, 0)), 3);
        assert_eq!(next_click_count(3, 200, 500, (0, 0)), 3);
        assert_eq!(next_click_count(2, 700, 500, (0, 0)), 1, "too slow");
        assert_eq!(next_click_count(1, 100, 500, (9, 0)), 1, "moved");
        assert_eq!(clamp_delay(5_000), 600);
        assert_eq!(clamp_delay(120), 120);
        assert!(long_enough(2, 2) && !long_enough(1, 2));
        assert!(long_enough(1, 0), "at least one character always");
        assert_eq!((clamp_auto_hide(0), clamp_auto_hide(100), clamp_auto_hide(4000)), (0, 1500, 4000));
        assert_eq!((clamp_away(1), clamp_away(120), clamp_away(9999)), (40, 120, 600));
    }

    fn live() -> Live {
        Live {
            seq: 1,
            rect: Rect::new(100, 100, 300, 40),
            home: Rect::default(),
            token: 0,
            over: false,
            near: true,
            owner: 42,
            shown_ms: 1_000,
            hover_ms: 0,
            auto_hide_ms: 4_000,
            away_px: 120,
            wandered: true,
            hotkeys: vec![(mods(true, true, false, false), 0x54)],
        }
    }

    #[test]
    fn keys_close_it_except_modifiers_hotkeys_and_its_own_keys() {
        let l = live();
        assert_eq!(hide_for(&l, Input::Key { vk: 0x1B, mods: 0, injected: false }), Some(Hide::Esc));
        assert!(Hide::Esc.consumes() && !Hide::Key.consumes());
        assert_eq!(hide_for(&l, Input::Key { vk: 0x41, mods: 0, injected: false }), Some(Hide::Key));
        assert_eq!(hide_for(&l, Input::Key { vk: 0x1B, mods: mods(false, false, true, false), injected: false }), Some(Hide::Key), "Shift+Esc reaches the app");
        for m in [0x10, 0x11, 0x12, 0xA0, 0xA5, 0x5B] {
            assert_eq!(hide_for(&l, Input::Key { vk: m, mods: 0, injected: false }), None);
        }
        assert_eq!(hide_for(&l, Input::Key { vk: 0x54, mods: mods(true, true, false, false), injected: false }), None, "its own hotkey");
        assert_eq!(hide_for(&l, Input::Key { vk: 0x43, mods: mods(true, false, false, false), injected: true }), None, "Lens's own Ctrl+C");
    }

    #[test]
    fn pointer_focus_and_time() {
        let l = live();
        assert_eq!(hide_for(&l, Input::Press { x: 150, y: 120 }), None, "a click on the bar");
        assert_eq!(hide_for(&l, Input::Press { x: 10, y: 10 }), Some(Hide::ClickElsewhere));
        assert_eq!(hide_for(&l, Input::Wheel { x: 10, y: 10 }), Some(Hide::Scroll));
        assert_eq!(hide_for(&l, Input::Wheel { x: 150, y: 120 }), None, "scrolling More's list");
        assert_eq!(hide_for(&l, Input::Move { x: 450, y: 120 }), None, "50 px away");
        assert_eq!(hide_for(&l, Input::Move { x: 600, y: 120 }), Some(Hide::Away));
        assert_eq!(hide_for(&Live { away_px: 0, ..l.clone() }, Input::Move { x: 1900, y: 1000 }), None);
        assert_eq!(hide_for(&l, Input::Foreground(42)), None);
        assert_eq!(hide_for(&l, Input::Foreground(0)), None, "no foreground for a moment");
        assert_eq!(hide_for(&l, Input::Foreground(7)), Some(Hide::FocusChanged));
        assert_eq!(hide_for(&l, Input::Tick(4_999)), None);
        assert_eq!(hide_for(&l, Input::Tick(5_000)), Some(Hide::Timeout));
        assert_eq!(hide_for(&Live { hover_ms: 4_500, ..l.clone() }, Input::Tick(5_000)), None, "hovering keeps it");
        assert_eq!(hide_for(&Live { wandered: false, ..l.clone() }, Input::Tick(60_000)), None, "a still pointer: still reading it");
        assert_eq!(hide_for(&Live { auto_hide_ms: 0, ..l }, Input::Tick(u64::MAX)), None, "auto-hide off");
    }

    #[test]
    fn the_selected_text_is_part_of_the_bar() {
        // A tall selection: the bar is by its end, the pointer reads its start.
        let l = Live { home: Rect::new(100, -900, 600, 990), ..live() };
        assert_eq!(hide_for(&l, Input::Move { x: 300, y: -700 }), None, "over the text");
        assert_eq!(hide_for(&l, Input::Move { x: 900, y: -700 }), Some(Hide::Away));
        assert!(is_near(&l, (300, -700)) && is_near(&l, (750, -700)));
        assert!(!is_near(&l, (780, -700)), "past half the distance it fades back");
        assert!(is_near(&Live { away_px: 0, ..l }, (5000, 0)));
        assert!(pointer_left(Rect::new(0, 0, 100, 20), (400, 10), 120));
        assert!(!pointer_left(Rect::new(0, 0, 100, 20), (200, 10), 120));
        assert!(!pointer_left(Rect::new(0, 0, 100, 20), (4000, 10), 0));
    }

    fn drag(down: (i32, i32), up: (i32, i32)) -> Gesture {
        g(down, up, 300, 1)
    }

    #[test]
    fn only_the_gesture_that_made_the_selection_opens_it() {
        let text = [Rect::new(200, 300, 400, 20), Rect::new(200, 320, 180, 20)];
        let fresh = |g: &Gesture| made_by(&text, g, false, false, 1.0);
        assert!(fresh(&drag((205, 310), (378, 330))), "along the text");
        assert!(fresh(&drag((378, 330), (205, 310))), "backwards");
        assert!(fresh(&drag((205, 310), (700, 335))), "let go in the right margin");
        assert!(fresh(&drag((60, 310), (378, 330))), "started in the left margin");
        assert!(fresh(&drag((205, 310), (378, 560))), "let go well under the last line");
        // The old text is still selected while the person does something else.
        assert!(!fresh(&drag((900, 20), (1300, 60))), "moving a window by its title bar");
        assert!(!fresh(&drag((1900, 100), (1900, 700))), "a scroll bar");
        assert!(!fresh(&g((900, 30), (900, 30), 10, 2)), "a double click on a button");
        assert!(!fresh(&g((620, 760), (620, 760), 10, 2)));
        // Same text as last time: only when the gesture starts on it.
        assert!(!made_by(&text, &drag((1100, 310), (1100, 330)), true, false, 1.0), "a slider beside it");
        assert!(made_by(&text, &g((300, 310), (300, 310), 10, 2), true, false, 1.0), "the same word again");
        // No rectangles from the app: new text, or the same place again.
        assert!(made_by(&[], &drag((0, 0), (50, 0)), false, false, 1.0));
        assert!(!made_by(&[], &drag((0, 0), (50, 0)), true, false, 1.0));
        assert!(made_by(&[], &drag((0, 0), (50, 0)), true, true, 1.0));
        assert!(!made_by(&[Rect::default()], &drag((0, 0), (50, 0)), true, false, f64::NAN));
        // At 150 % the same distance on the desk is more pixels.
        assert!(!fresh(&g((300, 392), (300, 392), 10, 2)));
        assert!(made_by(&text, &g((300, 392), (300, 392), 10, 2), false, false, 1.5));
    }

    #[test]
    fn a_double_click_waits_for_the_third() {
        assert_eq!(settle_ms(1, 120, 500, true), 120);
        assert_eq!(settle_ms(1, 0, 500, true), 40);
        assert_eq!(settle_ms(2, 120, 500, true), 300);
        assert_eq!(settle_ms(2, 120, 200, true), 200, "never longer than Windows' own double-click time");
        assert_eq!(settle_ms(2, 120, 500, false), 120, "nothing to wait for");
        assert_eq!(settle_ms(3, 120, 500, true), 120);
        assert_eq!(settle_ms(2, 600, 500, true), 600);
    }

    #[test]
    fn the_bar_goes_where_the_hand_is() {
        let size = (300.0, 30.0);
        let at = |lines, down, up| place_bar(lines, down, up, size, WORK, 1.0, Placement::Below);
        let first = Rect::new(200, 300, 800, 20);
        let last = Rect::new(200, 360, 500, 20);
        // Forwards: under the last line, centred on the pointer.
        let p = at(Some((first, last)), (210, 310), (650, 370));
        assert_eq!((p.x, p.y, p.above), (650 - 150, 388, false));
        // Upwards: over the first line, where the pointer is.
        let p = at(Some((first, last)), (650, 370), (400, 310));
        assert_eq!((p.x, p.y, p.above), (400 - 150, 300 - 8 - 30, true));
        // One line, right to left: still below.
        assert!(!at(Some((last, last)), (650, 372), (210, 368)).above);
        // Let go past the end of the line: by the text, not out in the margin.
        assert_eq!(at(Some((last, last)), (210, 370), (1200, 370)).x, 700 - 150);
        // A triple click in a tall paragraph: by the pointer, not at its far end.
        let tall = Rect::new(200, 900, 500, 20);
        let p = at(Some((first, tall)), (300, 330), (300, 330));
        assert_eq!((p.y, p.above), (330 + 22, false));
        // Let go under the text: never under the pointer.
        let p = at(Some((last, last)), (210, 370), (400, 400));
        assert!(p.y >= 400 + 22, "{p:?}");
        // No room below: over the text.
        let low = Rect::new(200, 1005, 500, 20);
        let p = at(Some((low, low)), (210, 1010), (400, 1010));
        assert_eq!((p.y, p.above), (1005 - 8 - 30, true));
        // By the edge of the screen: inside it, with a little air.
        assert_eq!(at(Some((last, last)), (210, 370), (201, 370)).x, 201 - 150);
        assert_eq!(at(None, (0, 500), (3, 500)).x, 6);
        assert_eq!(at(None, (0, 500), (1919, 500)).x, 1920 - 300 - 6);
        // A screen smaller than the bar, and a nonsense scale, still give a place.
        let p = place_bar(None, (0, 0), (5, 5), size, Rect::new(0, 0, 200, 20), f64::NAN, Placement::Above);
        assert_eq!((p.x, p.y, p.w, p.h), (0, 0, 200, 20));
    }

    #[test]
    fn more_grows_without_moving_the_buttons() {
        let pill = Rect::new(500, 400, 300, 30);
        assert!(!more_opens_up(pill, WORK, 1.0));
        assert_eq!(resized(pill, (300, 300), false), Rect::new(500, 400, 300, 300));
        let low = Rect::new(500, 900, 300, 30);
        assert!(more_opens_up(low, WORK, 1.0));
        assert_eq!(resized(low, (300, 300), true), Rect::new(500, 630, 300, 300));
        assert_eq!(resized(resized(low, (300, 300), true), (300, 30), true), low, "and back");
        assert!(!more_opens_up(Rect::new(0, 150, 300, 30), Rect::new(0, 0, 1920, 300), 1.0), "no room either way");
    }

    #[test]
    fn a_pointer_resting_by_the_bar_keeps_it() {
        let l = live();
        assert!(keeps_alive(&l, (150, 120)), "on the bar");
        assert!(keeps_alive(&l, (150, 125 + 25)), "just under it (by the selection's end)");
        assert!(!keeps_alive(&l, (150, 200)), "60 px off is not using it");
        assert!(keeps_alive(&Live { away_px: 40, ..l.clone() }, (150, 160)), "at least 24 px");
    }

    #[test]
    fn rect_geometry() {
        let r = Rect::new(0, 0, 10, 10);
        assert_eq!(r.distance((5, 5)), 0);
        assert_eq!(r.distance((13, 14)), 5);
        assert_eq!(r.distance((-3, 0)), 3);
        assert!(r.contains((0, 0)) && !r.contains((10, 10)));
        assert_eq!(Placement::parse("above"), Placement::Above);
        assert_eq!(Placement::parse("x"), Placement::Below);
        assert_eq!(Hide::Timeout.id(), "timeout");
    }

    #[test]
    fn a_timed_out_bar_read_gets_exactly_one_short_retry() {
        assert_eq!(retry_after_timeout(true, 1, false, true), Some(READ_RETRY_TIMEOUT_MS));
        // Until a read has answered, the one retry waits long enough for a cold provider.
        assert_eq!(retry_after_timeout(true, 1, false, false), Some(COLD_READ_RETRY_TIMEOUT_MS));
        // Only one: the retry timing out too gives up.
        assert_eq!(retry_after_timeout(true, 2, false, true), None);
        assert_eq!(retry_after_timeout(true, 0, false, false), None);
        // A read someone asked for doesn't wait longer; a worker that went away isn't waited for.
        assert_eq!(retry_after_timeout(false, 1, false, false), None);
        assert_eq!(retry_after_timeout(true, 1, true, false), None);
    }

    #[test]
    fn backdrop_is_the_median_brightness() {
        assert_eq!(backdrop_of(&[]), None);
        assert_eq!(backdrop_of(&[0x00FF_FFFF; 100]), Some("light"));
        assert_eq!(backdrop_of(&[0x0009_090B; 100]), Some("dark"));
        // A dark page with white text and a blue selection highlight is still a dark page.
        let mut page = vec![0x0000_0000u32; 700];
        page.extend(vec![0x00FF_FFFF; 120]);
        page.extend(vec![0x0026_4F78; 180]);
        assert_eq!(backdrop_of(&page), Some("dark"));
        // A white page with black text and a pale highlight is still a light page.
        let mut page = vec![0x00FF_FFFF; 650];
        page.extend(vec![0x0011_1111; 150]);
        page.extend(vec![0x00B3_D4FC; 200]);
        assert_eq!(backdrop_of(&page), Some("light"));
        // Saturated colours go by how bright they look: yellow is light, deep blue is dark.
        assert_eq!(backdrop_of(&[0x00FF_E000; 10]), Some("light"));
        assert_eq!(backdrop_of(&[0x0000_20C0; 10]), Some("dark"));
    }

    #[test]
    fn backdrop_patch_stays_on_the_screen() {
        let work = Rect::new(0, 0, 1920, 1040);
        assert_eq!(backdrop_patch((960, 500), work), Rect::new(840, 452, 240, 96));
        assert_eq!(backdrop_patch((5, 5), work), Rect::new(0, 0, 240, 96));
        assert_eq!(backdrop_patch((1918, 1039), work), Rect::new(1680, 944, 240, 96));
        // A second monitor to the left has negative coordinates.
        assert_eq!(backdrop_patch((-1900, 20), Rect::new(-1920, 0, 1920, 1080)), Rect::new(-1920, 0, 240, 96));
        // A work area smaller than the patch.
        assert_eq!(backdrop_patch((50, 50), Rect::new(0, 0, 100, 60)), Rect::new(0, 0, 100, 60));
    }
}
