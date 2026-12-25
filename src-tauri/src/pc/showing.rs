//! The one thing that Lens is showing somebody (docs/plans/buddy-shows-you.md): a ring round it that stays until they
//! have used it. The ring goes where the thing goes when its window moves, and goes on to the next thing when the first
//! was only the way there. [`Eyes`] look and [`Showing::tick`] decides, so all of it is tested without Windows. A [`Stage`]
//! draws the ring and tells whoever asked how it goes. Nothing here presses anything.

use super::model::inside;
use super::show::{lost_words, Ask, ShowNeed, State, Used};
use super::Guard;
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Mutex};
use std::time::Duration;

/// The ring waits for a window to be still again this long.
const STILL: u64 = 120;
/// How often the thing itself is looked at. Its window and the mouse are looked at every time.
const LOOKS: u64 = 250;
/// Gone for this long, it is gone: an app may take a thing away and put it back.
const GONE: u64 = 900;
/// How long a menu may take to show what is in it.
const OPENS: u64 = 4_000;
const TRIES: u64 = 120;
/// The thing went away this soon after it was pressed, or after Enter: that is what the press did.
const SOON: u64 = 1_500;

/// The window that the thing is in.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Frame {
    Open([i32; 4]),
    Minimised,
    Closed,
}

/// One look at the thing.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Sight {
    Here { rect: [i32; 4], state: State },
    /// It is there, but scrolled away or with another window over it.
    Hidden,
    Gone,
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Hand {
    /// Where the pointer is, or where the button was let go since the last look.
    pub x: i32,
    pub y: i32,
    /// The button that picks things is down.
    pub down: bool,
    /// It was let go since the last look.
    pub up: bool,
    /// It went down there as well: a click, however quick.
    pub tapped: bool,
    /// The app is what a click there would reach, and nothing over it.
    pub over: bool,
    /// Enter or the space bar was pressed since the last look.
    pub enter: bool,
}

/// What there is to know about a thing before it is shown.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Thing {
    pub rect: [i32; 4],
    pub state: State,
    /// Something to type in.
    pub types: bool,
}

pub trait Eyes {
    /// Quick: it asks Windows, not the app.
    fn window(&mut self) -> Frame;
    /// Quick too.
    fn hand(&mut self) -> Hand;
    /// Asks the app about the thing.
    fn look(&mut self) -> Sight;
    /// Looks for another thing by its name, in the window and in what it has open. `look` is about that one from then on.
    fn turn_to(&mut self, name: &str) -> Option<Thing>;
}

/// How it ended.
#[derive(Debug, Clone, PartialEq)]
pub enum End {
    /// They pressed it, picked it or typed in it.
    Used,
    /// It was only to be seen for a moment, and that is over.
    Seen,
    /// Nothing happened for as long as Lens waits.
    Late,
    /// The thing went away by itself.
    Gone,
    Closed,
    /// The menu is open and this isn't in it.
    NotThere(String),
}

/// What one tick came to.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Tick {
    /// Where the ring is. None: nowhere for now.
    pub ring: Option<[i32; 4]>,
    /// It is round the next thing now: this one, from 1.
    pub turned: Option<usize>,
    pub end: Option<End>,
}

/// What to show, and how.
pub struct Want {
    pub ask: Ask,
    /// They typed it, so their pointer may be where they typed and not on what they mean.
    pub typed: bool,
    pub need: ShowNeed,
    /// What an AI says about it, instead of Lens's own line.
    pub say: Option<String>,
    /// How long Lens waits for them to use it.
    pub wait: Duration,
    /// The rules for an AI that shows it. None: the person asked.
    pub guard: Option<Guard>,
}

/// It is up, or there is something to say.
pub struct Shown {
    pub news: ShowNews,
    /// How it ended, once it has.
    pub over: mpsc::Receiver<Over>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Over {
    End(End),
    Said(ShowWord),
    /// Whoever showed it may not go on, and why.
    Stopped(String),
}

/// How long something stays ringed that was only asked about: as long as it takes to read what stands at it.
pub fn glance_ms(words: &str) -> u64 {
    (1_500 + 330 * words.split_whitespace().count() as u64).clamp(4_000, 12_000)
}

/// The one ring that is up, and how to say something to it.
static NOW: Mutex<Option<(u64, mpsc::Sender<ShowWord>)>> = Mutex::new(None);

pub fn next_id() -> u64 {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    NEXT.fetch_add(1, Ordering::Relaxed)
}

/// This ring is up now. The one before it hears that nobody talks to it any more, and goes.
pub fn begin(id: u64, say: mpsc::Sender<ShowWord>) {
    *NOW.lock().unwrap_or_else(|e| e.into_inner()) = Some((id, say));
}

pub fn finish(id: u64) {
    let mut now = NOW.lock().unwrap_or_else(|e| e.into_inner());
    if now.as_ref().is_some_and(|(n, _)| *n == id) {
        *now = None;
    }
}

/// Says something to the ring that is up, or only to this one. False: it isn't up any more.
pub fn say(id: Option<u64>, word: ShowWord) -> bool {
    let now = NOW.lock().unwrap_or_else(|e| e.into_inner());
    now.as_ref().filter(|(n, _)| id.is_none_or(|id| id == *n)).is_some_and(|(_, to)| to.send(word).is_ok())
}

/// What whoever asked hears, as it happens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ShowHow {
    /// Their pointer is where they typed: Lens waits until it rests on what they mean.
    Waits,
    On,
    /// It is round the next thing now.
    Next,
    Used,
    /// It was only to be seen for a moment, and that is over.
    Seen,
    Late,
    Gone,
    /// The menu is open and this isn't in it.
    Lost,
    Stopped,
}

/// What somebody wanted to know, for what can be offered along with the answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ShowAsked {
    /// What is under their pointer.
    This,
    /// The same, for one thing after the other.
    Each,
    /// Whose window that is.
    Whose,
    Pointer,
    Place,
    Keys,
    /// An AI shows it.
    Step,
}

impl ShowAsked {
    pub fn of(ask: &Ask) -> ShowAsked {
        match ask {
            Ask::This => ShowAsked::This,
            Ask::Each => ShowAsked::Each,
            Ask::Whose => ShowAsked::Whose,
            Ask::Pointer => ShowAsked::Pointer,
            Ask::Where(_) | Ask::Other => ShowAsked::Place,
            Ask::Keys(_) => ShowAsked::Keys,
            Ask::Step { .. } => ShowAsked::Step,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShowNews {
    /// Which ring it is about. 0: there is none, these are only words.
    pub id: u64,
    pub asked: ShowAsked,
    pub how: ShowHow,
    /// What to say now. Empty: nothing new.
    pub words: String,
    /// The thing, and where it is, as a person calls them.
    pub name: String,
    pub kind: String,
    pub app: String,
    /// Left, top, width, height on the screen.
    pub at: Option<[i32; 4]>,
    /// The sentence that has Lens press it.
    pub press: Option<String>,
    /// It pays or lets somebody in: Lens presses that for nobody.
    pub never: bool,
    /// There is another one of that name.
    pub more: bool,
    /// An AI of Lens's own takes them through it and waits, so they can say that it is done or have it done ([`ShowWord`]).
    pub steps: bool,
}

/// What came of a sentence that asks for something in an app.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShowAnswer {
    /// It may be about anything ([`Ask::is_loose`]), so Lens hasn't looked before it was asked for more than the very name.
    pub loose: bool,
    /// None: Lens isn't as sure as it has to be.
    pub news: Option<ShowNews>,
}

/// The ring as it is now.
#[derive(Debug, Clone, PartialEq)]
pub struct Ring {
    /// Which show, and which thing in it. Another one comes in anew instead of sliding there.
    pub id: u64,
    pub step: usize,
    pub rect: [i32; 4],
    pub words: String,
    /// Round the pointer: it closes in on it.
    pub round: bool,
    /// A Buddy on the desktop goes there to point. Not for a thing that is only asked about.
    pub goes: bool,
    /// Pressing it opens a menu there, so nobody stands in front of that.
    pub opens: bool,
    /// One of many that they point at: it comes in without calling for them, and its words stand there also when a Buddy says
    /// them, because that is where they look.
    pub many: bool,
}

/// What somebody can say while a ring is up.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ShowWord {
    Stop,
    /// "Next": this one is done.
    Done,
    /// "Do it for me".
    DoIt,
}

/// Where the ring is drawn and who hears about it: the app's side of this.
pub trait Stage: Send {
    /// None takes away the ring of this show, and no other.
    fn ring(&self, id: u64, ring: Option<&Ring>);
    fn tell(&self, news: &ShowNews);
    /// The person pressed Esc.
    fn esc(&self);
    /// Whether the ring shows by now. The first one since Lens started has to wait for its window.
    fn seen(&self) -> bool;
}

impl ShowHow {
    /// Nothing comes after it.
    pub fn is_over(self) -> bool {
        !matches!(self, ShowHow::Waits | ShowHow::On | ShowHow::Next)
    }
}

impl End {
    pub fn how(&self) -> ShowHow {
        match self {
            End::Used => ShowHow::Used,
            End::Seen => ShowHow::Seen,
            End::Late => ShowHow::Late,
            End::Gone | End::Closed => ShowHow::Gone,
            End::NotThere(_) => ShowHow::Lost,
        }
    }

    /// What the person hears. `menu` is what they opened for it. A ring that is done needs no words.
    pub fn words(&self, menu: &str) -> String {
        match self {
            End::NotThere(name) => lost_words(name, menu),
            _ => String::new(),
        }
    }

}

/// How the answers begin that say the person went on: what an AI hears then is only what they did themself.
const PRESSED: &str = "The user pressed";
const TYPED_IN: &str = "The user typed in";
const SAYS_DONE: &str = "The user says that step is done.";
pub const HAD_DONE: &str = "The user had Lens do that step.";

/// Whether the person went on, by what an AI heard: a round of a talk in which only that happened isn't the AI's work.
pub fn went_on(told: &str) -> bool {
    [PRESSED, TYPED_IN, SAYS_DONE, HAD_DONE].iter().any(|t| told.starts_with(t))
}

/// Waited this long for somebody, there is no point in showing it to them again.
const LONG: Duration = Duration::from_secs(120);

impl Over {
    /// What an AI hears that had `name` shown to them. `types`: it is something to type in. `wait`: how long Lens waited at most.
    pub fn told(&self, name: &str, types: bool, wait: Duration) -> String {
        let name = format!("\"{}\"", crate::win_mcp::clean_text(name, 60).replace('"', "'"));
        match self {
            Over::End(End::Used) if types => format!("{TYPED_IN} {name}."),
            Over::End(End::Used) => format!("{PRESSED} {name}."),
            Over::End(End::Seen | End::Late) if wait >= LONG => format!("The user hasn't used {name}, and Lens waited for {} minutes. Ask them if they want to go on, and show nothing more until they say so.", wait.as_secs() / 60),
            Over::End(End::Seen | End::Late) => format!("The user hasn't used {name} yet. Show it again to wait longer, or ask them if they need something else."),
            Over::End(End::Gone | End::NotThere(_)) => format!("{name} isn't there any more."),
            Over::End(End::Closed) => "The window closed.".into(),
            Over::Said(ShowWord::Done) => SAYS_DONE.into(),
            Over::Said(ShowWord::DoIt) => "The user asked you to do this step for them. Do it with lens_pc_do, then go on showing them the rest.".into(),
            Over::Said(ShowWord::Stop) => "The user stopped this. Show nothing more unless they ask.".into(),
            Over::Stopped(why) => why.clone(),
        }
    }
}

pub struct Showing {
    /// The way there, the thing itself last: "File", "Save".
    way: Vec<String>,
    at: usize,
    used: Used,
    rect: [i32; 4],
    seen: bool,
    frame: Option<[i32; 4]>,
    moved: Option<u64>,
    looked: u64,
    gone: Option<u64>,
    /// When it was pressed, or Enter was.
    pressed: Option<u64>,
    /// It waits for this one to show, since then.
    opening: Option<(usize, u64)>,
    until: u64,
    /// Only to be seen, not to be used, and for how long.
    glance: bool,
    stays: u64,
    /// Looked at more often than needed for the first moments of a thing: a menu slides open.
    fresh: u64,
}

impl Showing {
    /// `way`: the names on the way there, the first one being `thing`. `held`: the mouse button is down already.
    pub fn new(thing: Thing, way: Vec<String>, held: bool, now: u64, max: u64) -> Showing {
        Showing {
            way,
            at: 0,
            used: Used::new(Some(thing.state), thing.types, held),
            rect: thing.rect,
            seen: true,
            frame: None,
            moved: None,
            looked: now,
            gone: None,
            pressed: None,
            opening: None,
            until: now + max,
            glance: false,
            stays: max,
            fresh: now,
        }
    }

    /// Something that is only pointed out for a moment. Nobody needs to know how it is before: the first look tells.
    pub fn glance(rect: [i32; 4], held: bool, now: u64, ms: u64) -> Showing {
        let thing = Thing { rect, state: State::default(), types: false };
        Showing { glance: true, used: Used::new(None, false, held), ..Showing::new(thing, Vec::new(), held, now, ms) }
    }

    /// Nobody could see it until now. What is only up for a moment has that moment from here.
    pub fn seen_from(&mut self, now: u64) {
        if self.glance {
            self.until = now + self.stays;
        }
    }

    fn lately(&self, now: u64) -> bool {
        self.pressed.is_some_and(|at| now.saturating_sub(at) <= SOON)
    }

    fn end(&self, end: End) -> Tick {
        Tick { ring: None, turned: None, end: Some(end) }
    }

    fn ring(&self) -> Tick {
        let on = self.seen && self.moved.is_none() && self.opening.is_none();
        Tick { ring: on.then_some(self.rect), turned: None, end: None }
    }

    /// It was used. What it opens comes next, or that was all.
    fn next(&mut self, now: u64) -> Option<Tick> {
        if self.glance {
            return Some(self.end(End::Seen));
        }
        if self.at + 1 >= self.way.len().max(1) {
            return Some(self.end(End::Used));
        }
        self.opening = Some((self.at + 1, now));
        None
    }

    fn turn(&mut self, to: usize, thing: Thing, held: bool, now: u64) -> Tick {
        self.at = to;
        self.used = Used::new(Some(thing.state), thing.types, held);
        (self.rect, self.seen, self.opening, self.gone, self.pressed) = (thing.rect, true, None, None, None);
        (self.looked, self.fresh) = (now, now);
        Tick { turned: Some(to), ..self.ring() }
    }

    /// The pointer is where the thing in the ring was a moment ago.
    fn there(&self, hand: &Hand) -> bool {
        self.seen && self.opening.is_none() && inside(&[hand.x, hand.y, 1, 1], &self.rect)
    }

    /// Every 40 ms or so. `now` in ms.
    pub fn tick(&mut self, now: u64, eyes: &mut dyn Eyes) -> Tick {
        let (frame, hand) = (eyes.window(), eyes.hand());
        match frame {
            Frame::Closed => {
                // The click that closed it can be news still.
                let used = self.lately(now) || (hand.up && self.there(&hand));
                return self.end(if used && self.opening.is_none_or(|(to, _)| to + 1 >= self.way.len()) { End::Used } else { End::Closed });
            }
            Frame::Minimised => {
                // The button they were shown did that.
                if let Some(end) = (hand.up && self.there(&hand)).then(|| self.next(now)).flatten() {
                    return end;
                }
                (self.frame, self.moved) = (None, Some(now));
                return if now >= self.until { self.end(if self.glance { End::Seen } else { End::Late }) } else { self.ring() };
            }
            Frame::Open(f) => {
                if let Some(was) = self.frame.filter(|was| *was != f) {
                    // Moved, with everything in it. A new size is for the app to say.
                    if (was[2], was[3]) == (f[2], f[3]) {
                        self.rect[0] += f[0] - was[0];
                        self.rect[1] += f[1] - was[1];
                    }
                    self.moved = Some(now);
                }
                self.frame = Some(f);
            }
        }
        let there = self.there(&hand);
        let pressed = self.used.mouse(hand.down, hand.tapped, hand.over && there);
        // Let go on a line of a menu, that menu is closed by now, and what is behind it can be any window. Whether that was
        // it, the next look tells.
        if pressed || hand.enter || (hand.up && there) {
            self.pressed = Some(now);
        }
        if pressed {
            if let Some(end) = self.next(now) {
                return end;
            }
        }
        if now >= self.until {
            return self.end(if self.glance { End::Seen } else { End::Late });
        }
        if let Some((to, since)) = self.opening {
            let due = now.saturating_sub(self.looked) >= TRIES;
            if due {
                self.looked = now;
                let name = self.way.get(to).cloned().unwrap_or_default();
                if let Some(thing) = eyes.turn_to(&name) {
                    return self.turn(to, thing, hand.down, now);
                }
                if now.saturating_sub(since) >= OPENS {
                    return self.end(if to == 0 { End::Gone } else { End::NotThere(name) });
                }
            }
            return self.ring();
        }
        if self.moved.is_some_and(|at| now.saturating_sub(at) >= STILL) {
            // Still again: where is it now?
            (self.moved, self.looked) = (None, 0);
        }
        let every = if now.saturating_sub(self.fresh) < 700 { LOOKS / 3 } else { LOOKS };
        if self.moved.is_none() && now.saturating_sub(self.looked) >= every {
            self.looked = now;
            match eyes.look() {
                Sight::Here { rect, state } => {
                    (self.rect, self.seen, self.gone) = (rect, true, None);
                    if self.used.look(state, now) {
                        self.pressed = Some(now);
                        if let Some(end) = self.next(now) {
                            return end;
                        }
                    }
                }
                Sight::Hidden => (self.seen, self.gone) = (false, None),
                Sight::Gone => {
                    self.seen = false;
                    let since = *self.gone.get_or_insert(now);
                    if self.lately(now) {
                        // It was pressed, and took itself away.
                        if let Some(end) = self.next(now) {
                            return end;
                        }
                    } else if now.saturating_sub(since) >= GONE {
                        if self.at == 0 || self.glance {
                            return self.end(if self.glance { End::Seen } else { End::Gone });
                        }
                        // The menu was closed again: from the beginning.
                        self.opening = Some((0, now));
                    }
                }
            }
        }
        self.ring()
    }

    /// The name of the thing that is ringed now, and of what was opened to get to it.
    pub fn name(&self) -> Option<&str> {
        self.way.get(self.at).map(String::as_str)
    }
    /// There is more to press after this one.
    pub fn goes_on(&self) -> bool {
        self.at + 1 < self.way.len()
    }
    pub fn opened(&self) -> Option<&str> {
        self.way.get(self.at.checked_sub(1).unwrap_or(0)).map(String::as_str)
    }
}

#[cfg(test)]
mod tests;
