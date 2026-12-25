//! What somebody's hands do while Lens watches (docs/plans/buddy-watches-you.md, "How"). A button or a key goes down and
//! comes up, [`Eyes`] say what is there, and out of both this makes what they did ([`Did`]): a press on a thing, other text
//! in a field, another app in front. The clock and the eyes come from outside, so all of it is tested without Windows.
//!
//! It never hears which letter was typed. What is new in a field is read from the field, as "read this to me" does, and one
//! for a password isn't read at all.

use super::super::keys::{Chord, DELETE, ENTER, SPACE};
use super::super::{risk, Press};
use super::notes::{Did, Thing};
use super::LENS;

pub type Spot = (i32, i32);

/// People come to rest on a thing before they press it. After this many ms Lens looks what it is.
const RESTS: u64 = 40;
/// After this many it reads the whole window as well, to see which one of several it is.
const KNOWS: u64 = 130;
/// What was seen under the pointer this long ago may be something else by now.
const FRESH: u64 = 600;
/// A hand isn't quite still while it presses.
const STILL: i32 = 6;
/// How often Lens looks at the field with the keyboard, and how soon after a letter and after anything else.
const FIELD: u64 = 250;
const LETTER: u64 = 25;
const ACT: u64 = 60;
/// Typing goes on: one look at the field in so many ms is enough.
const TYPING: u64 = 100;
/// An app that comes to the front this soon after they asked for one is that one. Some take long to start.
const BRINGS: u64 = 20_000;
/// A line in an older menu has its tick by then, or it is none that can be on.
const TICKS: u64 = 250;
/// So many menus deep, and then some.
const GONE_OVER: usize = 12;

/// What the keyboard or the mouse did, as Lens's own hooks tell it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Act {
    Down { at: Spot, right: bool },
    Up { at: Spot, right: bool },
    /// One with Ctrl or Alt, or one that writes nothing.
    Key(Chord),
    /// A letter, a number or a sign. Which one stays with Windows.
    Letter,
    /// Alt+Tab or the Windows key: another app may come up.
    Switch,
    /// Something may have gone by unheard, so a button that is down counts for nothing.
    Gap,
}

/// A thing on the screen as it is now.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Seen {
    /// Which thing it is, to know it again.
    pub id: u64,
    pub thing: Thing,
    /// It is in a window that Lens stays out of. Nothing else is known about it then.
    pub away: bool,
}

/// What a field has in it.
#[derive(Debug, Clone, PartialEq)]
pub enum Text {
    Is(String),
    /// More than Lens reads.
    Long,
}

pub trait Eyes {
    /// What is under a spot. None: Lens's own bar or a Buddy, which are no part of what they show.
    fn under(&mut self, at: Spot) -> Option<Seen>;
    /// Reads the thing's window, to see which one of that name it is, and what to call it when it has no name of its own.
    fn which(&mut self, seen: &mut Seen);
    /// What has the keyboard. None: something of Lens's own.
    fn focus(&mut self) -> Option<Seen>;
    /// What is in a field that was seen lately. None: it is gone, or doesn't say. Nobody asks this about a password.
    fn text(&mut self, id: u64) -> Option<Text>;
    /// Whether a line in one of the window's older menus has a tick. None: there is no such line.
    fn tick(&mut self, thing: &Thing) -> Option<bool>;
    /// The app in front. Empty: a part of Windows, or Lens. Quick.
    fn front(&mut self) -> String;
}

/// The field with the keyboard.
#[derive(Debug)]
struct Field {
    seen: Seen,
    /// What it had when they came to it, and what it had at the last look.
    had: Option<Text>,
    has: Option<Text>,
    /// They typed in it.
    typed: bool,
    /// So many letters since the last look.
    unread: u32,
    /// Something else than typing changed it, such as Ctrl+V. What it has next is where typing starts from.
    begins: bool,
}

#[derive(Debug)]
pub struct Hands {
    /// Two presses that are no further apart are a double click.
    twice: u64,
    at: Spot,
    since: u64,
    /// What the pointer is on, when that was read, and whether its window was too.
    over: Option<(Option<Seen>, u64, bool)>,
    /// What the button went down on, where, and which button.
    down: Option<(Option<Seen>, Spot, bool)>,
    /// The last press: the thing, the spot and the time.
    last: Option<(Seen, Spot, u64)>,
    /// Menus in menus open when the pointer rests on them. These are the ones since the last press.
    gone_over: Vec<Seen>,
    /// The menu that was pressed last.
    opened: Option<Seen>,
    /// What has the keyboard, and when Lens saw that. None: something may have moved it since.
    focus: Option<(Option<Seen>, u64)>,
    look_at: u64,
    field: Option<Field>,
    /// The field that they pressed, with what it had in it then: they are about to type there.
    coming: Option<(Seen, Option<Text>)>,
    /// A line in a menu that had no tick when it was pressed. It may have one soon.
    ticks: Option<(Thing, u64)>,
    front: Option<String>,
    /// When they last did something that brings up an app.
    asked: Option<u64>,
}

fn near(a: Spot, b: Spot) -> bool {
    (a.0 - b.0).abs() <= STILL && (a.1 - b.1).abs() <= STILL
}

fn holds(r: &[i32; 4], at: Spot) -> bool {
    at.0 >= r[0] && at.1 >= r[1] && at.0 < r[0] + r[2] && at.1 < r[1] + r[3]
}

/// Whether two things stand in one row or in one column of the same menu.
fn beside(a: &Seen, b: &Seen) -> bool {
    let same = |i: usize| (a.thing.rect[i] - b.thing.rect[i]).abs() <= 2 && (a.thing.rect[i + 2] - b.thing.rect[i + 2]).abs() <= 4;
    a.thing.window == b.thing.window && (same(0) || same(1))
}

fn is_menu(s: &Seen) -> bool {
    s.thing.opens && s.thing.kind == "menu item"
}

/// Both are the same thing, also when the app has drawn it anew after the first press.
fn same(a: &Seen, b: &Seen) -> bool {
    a.id == b.id || (a.thing.window, a.thing.kind, &a.thing.name) == (b.thing.window, b.thing.kind, &b.thing.name) && !a.thing.name.is_empty()
}

impl Hands {
    pub fn new(twice: u64) -> Hands {
        Hands { twice, at: (i32::MIN, i32::MIN), since: 0, over: None, down: None, last: None, gone_over: vec![], opened: None, focus: None, look_at: 0, field: None, coming: None, ticks: None, front: None, asked: None }
    }

    /// Everything that happened since the last time, and what it comes to. `now` in ms, `at` is where the pointer is.
    pub fn tick(&mut self, now: u64, at: Spot, acts: &[Act], eyes: &mut dyn Eyes) -> Vec<Did> {
        let mut out = Vec::new();
        for act in acts {
            self.act(now, *act, eyes, &mut out);
        }
        self.rest(now, at, eyes);
        if self.ticks.as_ref().is_some_and(|(_, due)| now >= *due) {
            if let Some((thing, _)) = self.ticks.take() {
                out.extend((eyes.tick(&thing) == Some(true)).then_some(Did::TurnedOn(thing)));
            }
        }
        if now >= self.look_at {
            self.look(now, eyes, &mut out);
        }
        self.came_up(now, eyes, &mut out);
        out
    }

    /// What they typed and haven't left yet, for when they say that they are done.
    pub fn finish(&mut self, eyes: &mut dyn Eyes) -> Option<Did> {
        self.typed(eyes)
    }

    /// They tell Lens to do something. An app that comes up now is the one they mean.
    pub fn asks(&mut self, now: u64) {
        self.asked = Some(now);
    }

    fn act(&mut self, now: u64, act: Act, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        match act {
            Act::Down { at, right } => self.goes_down(now, at, right, eyes, out),
            Act::Up { at, right } => self.comes_up(now, at, right, eyes, out),
            Act::Key(c) => self.key(now, c, eyes, out),
            Act::Letter => self.letter(now, eyes, out),
            Act::Switch => {
                out.extend(self.typed(eyes));
                self.asked = Some(now);
            }
            Act::Gap => (self.down, self.over, self.focus) = (None, None, None),
        }
    }

    // ------------------------------------------------------------------------------------- the mouse

    /// Looks at what the pointer rests on, so that it is known before it is pressed.
    fn rest(&mut self, now: u64, at: Spot, eyes: &mut dyn Eyes) {
        if at.0.abs_diff(self.at.0) > 2 || at.1.abs_diff(self.at.1) > 2 {
            (self.at, self.since) = (at, now);
            self.over = self.over.take().filter(|(s, ..)| s.as_ref().is_some_and(|s| holds(&s.thing.rect, at)));
        }
        let rested = now.saturating_sub(self.since);
        if self.down.is_some() || rested < RESTS {
            return;
        }
        if self.over.as_ref().is_none_or(|(_, when, _)| now.saturating_sub(*when) > FRESH) {
            // Its window is only read again when it is another thing.
            let was = self.over.take().filter(|(.., knows)| *knows).and_then(|(s, ..)| s);
            let mut seen = eyes.under(at);
            let mut knows = false;
            if let (Some(was), Some(s)) = (&was, &mut seen) {
                if was.id == s.id && was.thing.rect == s.thing.rect {
                    (s.thing.name, s.thing.nth, knows) = (was.thing.name.clone(), was.thing.nth, true);
                }
            }
            if let Some(s) = seen.as_ref().filter(|s| is_menu(s) && self.opened.as_ref().is_none_or(|o| o.id != s.id)) {
                self.gone_over.retain(|g| g.id != s.id);
                self.gone_over.push(s.clone());
                if self.gone_over.len() > GONE_OVER {
                    self.gone_over.remove(0);
                }
            }
            self.over = Some((seen, now, knows));
        }
        if let Some((Some(s), _, knows)) = self.over.as_mut().filter(|(.., knows)| !knows && rested >= KNOWS) {
            *knows = true;
            if s.pressable() {
                eyes.which(s);
            }
        }
    }

    fn goes_down(&mut self, now: u64, at: Spot, right: bool, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        let known = self.over.take().filter(|(s, when, _)| now.saturating_sub(*when) <= FRESH && s.as_ref().is_some_and(|s| holds(&s.thing.rect, at)));
        let (mut seen, knows) = match known {
            Some((s, _, knows)) => (s, knows),
            None => (eyes.under(at), false),
        };
        if let Some(s) = &mut seen {
            // Into another field, or on a button: what they typed is read before the press does something to it.
            if self.field.as_ref().is_some_and(|f| f.seen.id != s.id) {
                out.extend(self.typed(eyes));
            }
            if !knows && s.pressable() {
                eyes.which(s);
            }
            if s.thing.types && !s.secret() && !s.away {
                self.coming = Some((s.clone(), eyes.text(s.id)));
            }
            if s.thing.kind == "menu item" && s.thing.on.is_none() {
                match eyes.tick(&s.thing) {
                    Some(true) => s.thing.on = Some(true),
                    Some(false) => self.ticks = Some((s.thing.clone(), u64::MAX)),
                    None => {}
                }
            }
        }
        self.down = Some((seen, at, right));
    }

    fn comes_up(&mut self, now: u64, at: Spot, right: bool, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        let Some((seen, from, _)) = self.down.take().filter(|(.., r)| *r == right) else { return };
        // Whatever it did shows in a moment.
        (self.over, self.since, self.focus, self.look_at) = (None, now, None, now + ACT);
        let Some(seen) = seen else { return };
        if seen.away {
            out.push(seen.stays_out());
            return;
        }
        let text = seen.thing.types || matches!(seen.thing.kind, "" | "text" | "page");
        if !near(from, at) && (text || !holds(&seen.thing.rect, at)) {
            self.ticks = None;
            // A menu can be held down on, and let go on what is in it.
            match eyes.under(at).filter(|to| is_menu(&seen) && to.thing.kind == "menu item" && !to.away) {
                Some(mut to) => {
                    eyes.which(&mut to);
                    self.press(now, seen, Press::Left, out);
                    self.press(now, to, Press::Left, out);
                }
                None => out.push(Did::Drag(seen.thing)),
            }
            return;
        }
        let how = if right { Press::Right } else { Press::Left };
        let again = self.last.take().is_some_and(|(s, spot, when)| !right && now.saturating_sub(when) <= self.twice && near(spot, at) && same(&s, &seen));
        if !again && !right {
            self.last = Some((seen.clone(), at, now));
        }
        self.press(now, seen, if again { Press::Double } else { how }, out);
    }

    fn press(&mut self, now: u64, mut seen: Seen, how: Press, out: &mut Vec<Did>) {
        self.asked = seen.thing.app.is_empty().then_some(now).filter(|_| how != Press::Right);
        if let Some((_, due)) = &mut self.ticks {
            *due = now + TICKS;
        }
        let over = std::mem::take(&mut self.gone_over);
        if seen.thing.kind == "menu item" {
            // The menus they went through on the way here opened by themselves.
            let mut way: Vec<Seen> = Vec::new();
            for o in over.into_iter().rev() {
                let to = way.last().unwrap_or(&seen);
                if o.id != to.id && !beside(&o, to) {
                    way.push(o);
                }
            }
            way.reverse();
            // In a bar the pointer goes from one open menu to the next: this one is open now, and not the one they pressed.
            if way.first().zip(self.opened.as_ref()).is_some_and(|(first, was)| beside(first, was)) {
                out.push(Did::Press(way.remove(0).thing, Press::Left));
            }
            seen.thing.within = way.into_iter().map(|w| w.thing.name).collect();
        }
        self.opened = is_menu(&seen).then(|| seen.clone());
        out.push(Did::Press(seen.thing, how));
    }

    // ------------------------------------------------------------------------------------- the keyboard

    /// What has the keyboard, as it was before a key does something to it.
    fn typing_at(&mut self, now: u64, eyes: &mut dyn Eyes, out: &mut Vec<Did>) -> Option<Seen> {
        if self.focus.as_ref().is_none_or(|(_, when)| now.saturating_sub(*when) > FIELD) {
            self.look(now, eyes, out);
        }
        self.focus.as_ref().and_then(|(s, _)| s.clone())
    }

    fn key(&mut self, now: u64, c: Chord, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        let Some(on) = self.typing_at(now, eyes, out) else { return };
        if on.away {
            out.push(on.stays_out());
            return;
        }
        let plain = !c.ctrl && !c.alt;
        if c.vk == SPACE && plain && on.thing.types {
            return self.letter(now, eyes, out);
        }
        let area = on.thing.kind == "text area";
        let moves = matches!(c.vk, 0x21..=0x28);
        let writes = matches!(c.vk, 0x08 | DELETE) || plain && area && matches!(c.vk, ENTER | 0x09);
        self.look_at = self.look_at.min(now + ACT);
        if on.thing.types && !c.alt && (writes || moves && (area || !matches!(c.vk, 0x21 | 0x22 | 0x26 | 0x28))) {
            if let Some(f) = self.field.as_mut().filter(|_| writes) {
                (f.typed, f.unread) = (true, f.unread + 1);
            }
            return;
        }
        out.extend(self.typed(eyes));
        // Marking, copying and saving leave the text as it is. Ctrl+V doesn't, and Enter sends it.
        let same_text = c.ctrl && !c.alt && [b'A', b'C', b'S'].contains(&(c.vk as u8));
        if let Some(f) = self.field.as_mut().filter(|_| !same_text) {
            f.begins = true;
        }
        self.focus = None;
        // Enter on a button presses it, and its name says more than the key.
        let presses = plain && !c.shift && match on.thing.kind {
            "button" => matches!(c.vk, ENTER | SPACE),
            "tick box" | "choice" => c.vk == SPACE,
            "link" | "split button" => c.vk == ENTER,
            _ => false,
        };
        if presses && !on.thing.name.trim().is_empty() {
            return self.press(now, on, Press::Left, out);
        }
        out.push(Did::Key(c, on.thing));
    }

    fn letter(&mut self, now: u64, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        // A window that has just opened can have the keyboard in a field already, and this is its first letter.
        let sure = self.field.as_ref().is_some_and(|f| !f.begins) && self.focus.as_ref().is_some_and(|(_, when)| now.saturating_sub(*when) <= TYPING);
        if !sure {
            self.focus = None;
        }
        let Some(on) = self.typing_at(now, eyes, out) else { return };
        if on.away {
            out.push(on.stays_out());
        } else if on.thing.types || on.thing.password {
            if let Some(f) = &mut self.field {
                (f.typed, f.unread) = (true, f.unread + 1);
            }
            self.look_at = self.look_at.min(now + LETTER);
        } else if !on.thing.app.is_empty() {
            out.push(Did::Letter);
        }
    }

    /// Looks at what has the keyboard, and at what they have typed there so far.
    fn look(&mut self, now: u64, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        self.look_at = now + FIELD;
        let mut seen = eyes.focus();
        if let Some(s) = seen.as_mut().filter(|s| s.secret()) {
            s.thing.password = true;
        }
        if let Some(f) = self.field.as_mut().filter(|f| seen.as_ref().is_some_and(|s| s.id == f.seen.id)) {
            if (f.typed || f.begins) && !f.seen.thing.password {
                if let Some(t) = eyes.text(f.seen.id) {
                    if f.begins {
                        (f.had, f.begins, f.typed) = (Some(t.clone()), false, false);
                    }
                    (f.has, f.unread) = (Some(t), 0);
                }
            }
            self.focus = Some((seen, now));
            return;
        }
        out.extend(self.typed(eyes));
        self.field = None;
        if let Some(s) = seen.as_mut().filter(|s| !s.away) {
            if s.thing.types || s.thing.password {
                let had = match self.coming.take().filter(|(was, _)| was.id == s.id && !s.thing.password) {
                    // Which one it is was read when they pressed it.
                    Some((was, text)) => {
                        *s = was;
                        text
                    }
                    None => {
                        let text = if s.thing.password { None } else { eyes.text(s.id) };
                        eyes.which(s);
                        text
                    }
                };
                self.field = Some(Field { seen: s.clone(), has: had.clone(), had, typed: false, unread: 0, begins: false });
            } else if s.pressable() {
                eyes.which(s);
            }
        }
        self.focus = Some((seen, now));
    }

    /// They are leaving a field, or doing something with what they typed in it.
    fn typed(&mut self, eyes: &mut dyn Eyes) -> Option<Did> {
        let f = self.field.as_mut().filter(|f| f.typed)?;
        let field = f.seen.thing.clone();
        f.typed = false;
        if field.password {
            return Some(Did::Text { field, had: String::new(), has: String::new() });
        }
        let empty = |t: &Option<Text>| t.as_ref().is_none_or(|t| *t == Text::Is(String::new()));
        let now = eyes.text(f.seen.id);
        // A chat has sent it and is empty again, or the window is gone.
        let left = empty(&now) && !empty(&f.has);
        if (left || now.is_none()) && f.unread > 0 {
            (f.has, f.unread, f.begins) = (now, 0, true);
            return Some(Did::Missed(field));
        }
        let has = if left { f.has.clone() } else { now.or_else(|| f.has.clone()) };
        let had = std::mem::replace(&mut f.had, has.clone());
        (f.has, f.unread, f.begins) = (has.clone(), 0, left);
        match (had, has) {
            (Some(Text::Is(had)), Some(Text::Is(has))) => Some(Did::Text { field, had, has }),
            (_, Some(Text::Long)) | (Some(Text::Long), _) => Some(Did::Long(field)),
            _ => Some(Did::Missed(field)),
        }
    }

    // ------------------------------------------------------------------------------------- apps

    /// Whether another app is in front, and whether they brought it up.
    fn came_up(&mut self, now: u64, eyes: &mut dyn Eyes, out: &mut Vec<Did>) {
        let app = eyes.front();
        if self.front.as_ref() == Some(&app) {
            return;
        }
        let first = self.front.replace(app.clone()).is_none();
        (self.over, self.focus) = (None, None);
        self.look_at = self.look_at.min(now + ACT);
        if !first && !app.is_empty() && self.asked.take_if(|when| now.saturating_sub(*when) <= BRINGS).is_some() {
            out.push(Did::Front(app));
        }
    }
}

/// What a key says to the watcher. `held`: Ctrl, Alt, Shift and the Windows key, and whether that Alt is the right one, which
/// writes signs on many keyboards. A letter goes in here, and only "a letter" comes out.
pub fn act_of(vk: u32, held: [bool; 4], right_alt: bool) -> Option<Act> {
    let [ctrl, alt, shift, win] = held;
    let vk = u16::try_from(vk).ok()?;
    match vk {
        0x5B | 0x5C => return Some(Act::Switch),
        // Ctrl, Alt and Shift by themselves, the locks, Print Screen, Pause, the menu key, sound and browser keys.
        0x10..=0x14 | 0x2C | 0x5D | 0x5F | 0x90 | 0x91 | 0xA0..=0xB7 => return None,
        _ if win => return Some(Act::Switch),
        0x09 | 0x1B if alt => return Some(Act::Switch),
        _ => {}
    }
    if alt && (ctrl || right_alt) {
        return Some(Act::Letter);
    }
    let writes_nothing = matches!(vk, 0x08 | 0x09 | ENTER | 0x1B | SPACE | 0x21..=0x28 | 0x2D | DELETE | 0x70..=0x87);
    Some(if ctrl || alt || writes_nothing { Act::Key(Chord { ctrl, alt, shift, vk }) } else { Act::Letter })
}

impl Seen {
    /// A field that is for a password, or has a name such as "PIN": nobody reads that.
    fn secret(&self) -> bool {
        self.thing.password || self.thing.types && risk::secret(&self.thing.name)
    }

    /// They did something in a window that Lens stays out of: which one, as far as they should hear it.
    fn stays_out(&self) -> Did {
        if self.thing.app == LENS { Did::Lens } else { Did::Away }
    }

    /// Something that is worth a name: it isn't a blank spot, a text to type in, or in a window that Lens stays out of.
    fn pressable(&self) -> bool {
        !self.away && !self.thing.app.is_empty() && !matches!(self.thing.kind, "" | "text" | "text area" | "page" | "window" | "title bar" | "scroll bar")
    }
}

#[cfg(test)]
mod tests;
