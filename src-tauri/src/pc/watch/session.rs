//! One time of watching, from "watch me" to "done" (docs/plans/buddy-watches-you.md): what they do becomes steps, whoever
//! started it hears of each, and it ends when they say so or by itself. What was learned stays here, in memory, until they
//! keep it or not. The clock, the eyes and the bar come from outside, so all of it is tested without Windows.

use super::super::keys::Chord;
use super::hands::{Act, Eyes, Hands, Spot};
use super::notes::{Did, Heard, Notes};
use super::WatchWord;
use serde::Serialize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{mpsc, Mutex};
use std::time::{Duration, Instant};

/// Somebody who does nothing for this long is doing something else.
const QUIET: u64 = 5 * 60_000;
/// What was learned waits this long for them to say what to do with it.
const WAITS: Duration = Duration::from_secs(30 * 60);

/// The bar has room for a line of so many letters beside its keys (`presence/watching.rs`). A cut line would leave out why.
#[cfg(test)]
pub const LINE: usize = 70;

pub const LOCKED: &str = "The PC was locked, so I stopped watching.";
pub const FILLED: &str = "Something fills the whole screen now, so I stopped watching.";
pub const NOTHING: &str = "Nothing happened for five minutes, so I stopped watching.";
pub const FULL: &str = "That's all the steps a routine can hold, so I stopped watching.";
pub const NO_BAR: &str = "The bar that says I'm watching is gone, so I stopped.";
pub const DEAF: &str = "Windows stopped telling me what you press, so I stopped watching.";

/// What the news is about.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum WatchHow {
    /// Lens watches.
    On,
    /// A step more, or a longer one.
    Noted,
    /// It is no step, and why.
    Not,
    /// The last one is gone again.
    Back,
    /// They are done.
    Done,
    /// They said "stop".
    Stopped,
    /// It ended by itself, and why.
    Ended,
    /// They want none of it.
    Dropped,
    /// It is over, and they left one of the steps out.
    Changed,
    /// They kept it, and the name it has.
    Kept,
}

impl WatchHow {
    /// Lens doesn't watch any more.
    pub fn is_over(self) -> bool {
        !matches!(self, WatchHow::On | WatchHow::Noted | WatchHow::Not | WatchHow::Back)
    }
}

/// What whoever started it hears, and the bar.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatchNews {
    pub id: u64,
    pub how: WatchHow,
    /// What they called it: "Weekly report". Once it is over, a name that says what it is about when they gave it none.
    pub name: Option<String>,
    /// They gave it that name themselves.
    pub named: bool,
    /// The steps so far, each a sentence that Lens can do again.
    pub steps: Vec<String>,
    /// What there is to say about it: `Clicked "Save"`. Empty: nothing new.
    pub line: String,
    /// A Buddy on the desktop says it, and asks what to do with it afterwards.
    pub said: bool,
}

impl WatchNews {
    /// What to say once it is over.
    pub fn sums_up(&self) -> String {
        let why = if self.how == WatchHow::Ended { format!("{} ", self.line) } else { String::new() };
        let n = self.steps.len();
        match (self.how, n) {
            (WatchHow::Dropped, _) => "Forgotten.".into(),
            (WatchHow::Kept, _) => self.line.clone(),
            (WatchHow::Ended, 0) => self.line.clone(),
            (_, 0) => "There was nothing I could note, so there's nothing to keep.".into(),
            _ => {
                let what = if n == 1 { "That's one step. Keep it".to_string() } else { format!("That's {n} steps. Keep them") };
                match &self.name {
                    Some(name) => format!("{why}{what} as \"{name}\"?"),
                    None => format!("{why}{what}?"),
                }
            }
        }
    }
}

/// What it can be told.
#[derive(Debug, Clone, PartialEq)]
pub enum Say {
    Word(WatchWord),
    /// They tell Lens to do something else now.
    Asks,
    /// Lens has done that: a step, in their own words.
    Told(String),
}

/// What Lens has to stop for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Around {
    pub locked: bool,
    pub fullscreen: bool,
    /// The bar that says so shows.
    pub bar: bool,
    /// Windows tells Lens of keys and presses.
    pub hears: bool,
}

/// The app's side of it: the bar, the ring round what was noted, and whoever wants to know.
pub trait Bar: Send {
    /// Puts it up, before Lens looks at anything.
    fn up(&self, news: &WatchNews);
    /// Takes it away again: nothing came of it.
    fn gone(&self);
    fn tell(&self, news: &WatchNews);
    /// Whether the bar shows. No bar, no watching.
    fn shows(&self) -> bool;
    /// A short ring round what they pressed: that one is noted.
    fn mark(&self, rect: [i32; 4]);
    /// Whether a key is one of Lens's own, such as the one for its search. The app in front never gets it.
    fn takes(&self, key: &Chord) -> bool;
}

#[derive(Debug)]
pub struct Session {
    news: WatchNews,
    notes: Notes,
    hands: Hands,
    /// When they last did something.
    heard: u64,
}

impl Session {
    /// `twice`: how quickly two presses are a double click, in ms.
    pub fn new(id: u64, name: Option<String>, twice: u64) -> Session {
        let news = WatchNews { id, how: WatchHow::On, named: name.is_some(), name, steps: vec![], line: String::new(), said: false };
        Session { news, notes: Notes::default(), hands: Hands::new(twice), heard: 0 }
    }

    /// As it stands now.
    pub fn news(&self) -> WatchNews {
        self.news.clone()
    }

    /// Everything since the last time. True: it is over, and `bar` has heard how.
    pub fn tick(&mut self, now: u64, at: Spot, acts: &[Act], say: Option<Say>, around: Around, eyes: &mut dyn Eyes, bar: &dyn Bar) -> bool {
        let ends = [(around.locked, LOCKED), (around.fullscreen, FILLED), (!around.bar, NO_BAR), (!around.hears, DEAF)];
        if let Some((_, why)) = ends.into_iter().find(|(so, _)| *so) {
            // Nothing is looked at any more. What was noted until then stays.
            return self.over(WatchHow::Ended, why, now, bar);
        }
        if !acts.is_empty() || say.is_some() || self.heard == 0 {
            self.heard = now;
        }
        for did in self.hands.tick(now, at, acts, eyes) {
            if self.hear(did, now, bar) {
                return true;
            }
        }
        let Some(say) = say else {
            return now.saturating_sub(self.heard) >= QUIET && self.over(WatchHow::Ended, NOTHING, now, bar);
        };
        // What they typed and haven't left yet belongs to it.
        if say != Say::Word(WatchWord::Drop) {
            for did in self.hands.finish(now, eyes) {
                if self.hear(did, now, bar) {
                    return true;
                }
            }
        }
        let word = match say {
            Say::Word(word) => word,
            Say::Asks => {
                self.hands.asks(now);
                return false;
            }
            Say::Told(what) => return self.hear(Did::Told(what), now, bar),
        };
        match word {
            WatchWord::Done => self.over(WatchHow::Done, "", now, bar),
            WatchWord::Stop => self.over(WatchHow::Stopped, "", now, bar),
            WatchWord::Drop => {
                self.notes = Notes::default();
                self.over(WatchHow::Dropped, "", now, bar)
            }
            WatchWord::Back => {
                let line = match self.notes.back() {
                    Some(gone) => format!("Left out: {gone}"),
                    None => "There's no step to leave out yet.".into(),
                };
                self.say(WatchHow::Back, line, bar);
                false
            }
        }
    }

    fn hear(&mut self, did: Did, now: u64, bar: &dyn Bar) -> bool {
        let at = match &did {
            Did::Press(thing, _) => Some(thing.rect),
            _ => None,
        };
        match self.notes.hear(did, now) {
            Heard::Noted(line) => {
                if let Some(rect) = at.filter(|r| r[2] > 0 && r[3] > 0) {
                    bar.mark(rect);
                }
                self.say(WatchHow::Noted, line, bar);
            }
            Heard::Not(why) => self.say(WatchHow::Not, why.into(), bar),
            Heard::Nothing => {}
            Heard::Full => return self.over(WatchHow::Ended, FULL, now, bar),
        }
        false
    }

    fn say(&mut self, how: WatchHow, line: String, bar: &dyn Bar) {
        self.news = WatchNews { how, line, steps: self.notes.sentences(), ..self.news.clone() };
        bar.tell(&self.news);
    }

    fn over(&mut self, how: WatchHow, line: &str, now: u64, bar: &dyn Bar) -> bool {
        let (steps, about) = std::mem::take(&mut self.notes).finish(now);
        let name = self.news.name.take().or(about);
        self.news = WatchNews { how, line: line.into(), steps, name, ..self.news.clone() };
        // Before anybody hears of it, so that "keep it" finds it.
        learned(&self.news);
        bar.tell(&self.news);
        true
    }
}

// ------------------------------------------------------------------------------------- the one there is

/// Something it is told, and where to put what came of that.
pub type Told = (Say, Option<mpsc::Sender<WatchNews>>);

/// The one that is on: how to say something to it, and what it said last.
static NOW: Mutex<Option<(WatchNews, mpsc::Sender<Told>)>> = Mutex::new(None);
/// What was learned, until they say what to do with it.
static LEARNED: Mutex<Option<(WatchNews, Instant)>> = Mutex::new(None);

fn now() -> std::sync::MutexGuard<'static, Option<(WatchNews, mpsc::Sender<Told>)>> {
    NOW.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn next_id() -> u64 {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    NEXT.fetch_add(1, Ordering::Relaxed)
}

/// Lens watches from now on. False: it does already.
pub fn begin(news: WatchNews, say: mpsc::Sender<Told>) -> bool {
    let mut now = now();
    let free = now.is_none();
    if free {
        *waits() = None;
        *now = Some((news, say));
    }
    free
}

/// What a page that opens now has missed.
pub fn went(news: &WatchNews) {
    if let Some((was, _)) = now().as_mut().filter(|(was, _)| was.id == news.id) {
        *was = news.clone();
    }
    if let Some((was, _)) = waits().as_mut().filter(|(was, _)| was.id == news.id) {
        was.said = news.said;
    }
}

pub fn finish(id: u64) {
    now().take_if(|(was, _)| was.id == id);
}

/// Says something to it. False: Lens isn't watching.
pub fn say(word: WatchWord) -> bool {
    tell(Say::Word(word), None)
}

/// The same, and what came of it. None: Lens isn't watching any more.
pub fn ask(word: WatchWord) -> Option<WatchNews> {
    let (back, came) = mpsc::channel();
    // The last field they typed in may have to be read first, and some apps are slow to answer.
    tell(Say::Word(word), Some(back)).then(|| came.recv_timeout(Duration::from_secs(6)).ok()).flatten()
}

/// They tell Lens to do something while it watches, and it has: `None` before, and their words once it worked.
pub fn told(what: Option<&str>) -> bool {
    tell(what.map_or(Say::Asks, |what| Say::Told(what.into())), None)
}

fn tell(say: Say, back: Option<mpsc::Sender<WatchNews>>) -> bool {
    now().as_ref().is_some_and(|(_, to)| to.send((say, back)).is_ok())
}

/// How it stands, while Lens watches.
pub fn watching() -> Option<WatchNews> {
    now().as_ref().map(|(news, _)| news.clone())
}

fn waits() -> std::sync::MutexGuard<'static, Option<(WatchNews, Instant)>> {
    LEARNED.lock().unwrap_or_else(|e| e.into_inner())
}

fn learned(news: &WatchNews) {
    *waits() = (news.how != WatchHow::Dropped && !news.steps.is_empty()).then(|| (news.clone(), Instant::now()));
}

/// What was learned last, as long as it waits for them.
pub fn waiting() -> Option<WatchNews> {
    let mut learned = waits();
    learned.take_if(|(_, when)| when.elapsed() > WAITS);
    learned.as_ref().map(|(news, _)| news.clone())
}

/// Leaves one of its steps out: the last, or the one of that number. What there is now, which says what it was. None:
/// there is no such step.
pub fn without(which: Option<usize>) -> Option<WatchNews> {
    let mut learned = waits();
    let (news, _) = learned.as_mut()?;
    let at = which.unwrap_or(news.steps.len()).checked_sub(1).filter(|at| *at < news.steps.len())?;
    (news.line, news.how) = (format!("Left out: {}", news.steps.remove(at)), WatchHow::Changed);
    let now = news.clone();
    if now.steps.is_empty() {
        *learned = None;
    }
    Some(now)
}

/// They want it under this name.
pub fn name_it(id: u64, name: &str) {
    if let Some((news, _)) = waits().as_mut().filter(|(news, _)| news.id == id) {
        (news.name, news.named) = (Some(name.into()), true);
    }
}

/// They have kept it, or want none of it.
pub fn forget(id: u64) -> bool {
    waits().take_if(|(news, _)| news.id == id).is_some()
}

#[cfg(test)]
mod tests;
