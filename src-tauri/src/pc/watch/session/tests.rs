use super::super::hands::{Seen, Text};
use super::super::notes::{self, Thing};
use super::*;
use crate::pc::keys;
use std::cell::{Cell, RefCell};

/// Notepad with one button, and a page with what they typed.
struct Notepad {
    front: &'static str,
    text: String,
    writes: bool,
    looks: usize,
}

impl Eyes for Notepad {
    fn under(&mut self, at: Spot) -> Option<Seen> {
        self.looks += 1;
        let (id, name, rect) = if at.0 < 100 { (1, "Save", [0, 0, 100, 30]) } else { (2, "Go", [100, 0, 100, 30]) };
        Some(Seen { id, thing: Thing { app: self.front.into(), window: 1, name: name.into(), kind: "button", rect, ..Thing::default() }, away: false })
    }
    fn which(&mut self, _: &mut Seen) {
        self.looks += 1;
    }
    fn focus(&mut self) -> Option<Seen> {
        self.looks += 1;
        let page = Thing { app: self.front.into(), window: 1, name: "Text Editor".into(), kind: "text area", types: true, ..Thing::default() };
        self.writes.then(|| Seen { id: 3, thing: page, away: false })
    }
    fn text(&mut self, _: u64) -> Option<Text> {
        self.looks += 1;
        Some(Text::Is(self.text.clone()))
    }
    fn tick(&mut self, _: &Thing) -> Option<bool> {
        None
    }
    fn on(&mut self, _: u64) -> Option<bool> {
        None
    }
    fn front(&mut self) -> String {
        self.front.into()
    }
}

#[derive(Default)]
struct Told {
    news: RefCell<Vec<WatchNews>>,
    marks: RefCell<Vec<[i32; 4]>>,
    shows: Cell<bool>,
}
impl Bar for Told {
    fn up(&self, _: &WatchNews) {}
    fn gone(&self) {}
    fn tell(&self, news: &WatchNews) {
        self.news.borrow_mut().push(news.clone());
    }
    fn shows(&self) -> bool {
        self.shows.get()
    }
    fn mark(&self, rect: [i32; 4]) {
        self.marks.borrow_mut().push(rect);
    }
    fn takes(&self, _: &Chord) -> bool {
        false
    }
}

const ALL_WELL: Around = Around { locked: false, fullscreen: false, bar: true, hears: true };
// Only what is learned here is kept between the tests, and they run at the same time: each has a number of its own.
static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());

struct Watch {
    s: Session,
    on: Notepad,
    told: Told,
    now: u64,
}

impl Watch {
    fn new(name: Option<&str>) -> Watch {
        Watch { s: Session::new(next_id(), name.map(String::from), 500), on: Notepad { front: "Notepad", text: String::new(), writes: false, looks: 0 }, told: Told::default(), now: 0 }
    }
    fn tick(&mut self, acts: &[Act], word: Option<WatchWord>) -> bool {
        self.with(acts, word, ALL_WELL)
    }
    fn with(&mut self, acts: &[Act], word: Option<WatchWord>, around: Around) -> bool {
        self.now += 100;
        self.s.tick(self.now, (0, 0), acts, word.map(Say::Word), around, &mut self.on, &self.told)
    }
    fn says(&mut self, say: Say) -> bool {
        self.now += 100;
        self.s.tick(self.now, (0, 0), &[], Some(say), ALL_WELL, &mut self.on, &self.told)
    }
    fn click(&mut self, x: i32) -> bool {
        self.now += 1_000;
        self.tick(&[Act::Down { at: (x, 10), right: false }], None) || self.tick(&[Act::Up { at: (x, 10), right: false }], None)
    }
    fn types(&mut self, text: &str) {
        self.on.writes = true;
        for c in text.chars() {
            self.tick(&[Act::Letter], None);
            self.on.text.push(c);
        }
    }
    fn last(&self) -> WatchNews {
        self.told.news.borrow().last().cloned().unwrap()
    }
}

#[test]
fn from_watch_me_to_done() {
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let mut w = Watch::new(Some("Weekly report"));
    assert!(!w.click(50));
    let first = w.last();
    assert_eq!((first.how, first.line.as_str(), first.name.as_deref()), (WatchHow::Noted, "Clicked \"Save\"", Some("Weekly report")));
    assert_eq!((first.steps.len(), w.told.marks.borrow().as_slice()), (2, [[0, 0, 100, 30]].as_slice()), "with a ring round it");
    w.click(150);
    // "Not that one", and it is gone.
    assert!(!w.tick(&[], Some(WatchWord::Back)));
    assert_eq!((w.last().how, w.last().line), (WatchHow::Back, "Left out: click \"Go\"".to_string()));
    // Text that they haven't left yet belongs to it too.
    w.types("Hello");
    assert!(w.tick(&[], Some(WatchWord::Done)));
    let last = w.last();
    assert_eq!((last.how, last.line.as_str()), (WatchHow::Done, ""));
    assert_eq!(last.steps, ["go to Notepad", "click \"Save\" in Notepad", "type \"Hello\" into \"Text Editor\" in Notepad"]);
    assert_eq!(waiting(), Some(last.clone()));
    assert!(forget(last.id) && !forget(last.id) && waiting().is_none());
}

#[test]
fn stop_keeps_what_there_is_until_they_say_and_never_mind_does_not() {
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let mut w = Watch::new(None);
    w.click(50);
    assert!(w.tick(&[], Some(WatchWord::Stop)));
    assert_eq!((w.last().how, w.last().steps.len()), (WatchHow::Stopped, 2));
    assert_eq!(waiting().map(|n| n.id), Some(w.last().id));
    let mut w = Watch::new(None);
    w.click(50);
    w.types("Hello");
    assert!(w.tick(&[], Some(WatchWord::Drop)));
    assert_eq!((w.last().how, w.last().steps.len()), (WatchHow::Dropped, 0));
    assert_eq!(waiting(), None, "nothing of it is left");
    // Nothing was done, so there is nothing to keep.
    let mut w = Watch::new(None);
    assert!(w.tick(&[], Some(WatchWord::Done)));
    assert_eq!((w.last().how, w.last().steps.len(), waiting()), (WatchHow::Done, 0, None));
}

#[test]
fn what_they_tell_lens_meanwhile_is_a_step() {
    let mut w = Watch::new(None);
    w.click(50);
    w.types("Hello");
    // What they typed before that comes before it.
    assert!(!w.says(Say::Asks));
    assert_eq!(w.last().line, "Typed \"Hello\" into \"Text Editor\"");
    assert!(!w.says(Say::Told("turn on dark mode".into())));
    assert_eq!((w.last().how, w.last().line), (WatchHow::Noted, "Noted: turn on dark mode".to_string()));
    // An app that Lens opened for them needs no other line.
    w.says(Say::Asks);
    w.on.front = "Paint";
    w.tick(&[], None);
    w.says(Say::Told("open paint".into()));
    w.click(50);
    assert_eq!(w.last().steps[2..], ["type \"Hello\" into \"Text Editor\" in Notepad", "turn on dark mode", "open paint", "click \"Save\" in Paint"].map(String::from)[..]);
}

#[test]
fn it_ends_by_itself() {
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let ends = [
        (Around { locked: true, ..ALL_WELL }, LOCKED),
        (Around { fullscreen: true, ..ALL_WELL }, FILLED),
        (Around { bar: false, ..ALL_WELL }, NO_BAR),
        (Around { hears: false, ..ALL_WELL }, DEAF),
        (Around { locked: true, fullscreen: true, bar: false, hears: false }, LOCKED),
    ];
    for (around, why) in ends {
        let mut w = Watch::new(None);
        w.click(50);
        let looks = w.on.looks;
        assert!(w.with(&[Act::Down { at: (150, 10), right: false }, Act::Up { at: (150, 10), right: false }], Some(WatchWord::Done), around));
        assert_eq!((w.last().how, w.last().line.as_str(), w.last().steps.len()), (WatchHow::Ended, why, 2), "what was noted until then stays");
        assert_eq!(w.on.looks, looks, "and nothing is looked at any more");
    }
    // Nobody does anything.
    let mut w = Watch::new(None);
    w.click(50);
    w.now += QUIET - 1_000;
    assert!(!w.tick(&[], None));
    assert!(!w.tick(&[Act::Switch], None), "that is something");
    w.now += QUIET - 1_000;
    assert!(!w.tick(&[], None));
    w.now += 1_000;
    assert!(w.tick(&[], None));
    assert_eq!((w.last().how, w.last().line.as_str()), (WatchHow::Ended, NOTHING));
    // As much as a routine holds.
    let mut w = Watch::new(None);
    let presses = (0..60).take_while(|i| !w.click(if i % 2 == 0 { 50 } else { 150 })).count();
    assert_eq!((presses, w.last().line.as_str(), w.last().steps.len()), (notes::MOST - 1, FULL, notes::MOST));
}

#[test]
fn it_says_why_something_is_no_step() {
    let mut w = Watch::new(None);
    w.now += 1_000;
    w.tick(&[Act::Letter], None);
    w.on.writes = true;
    w.on.text = "Hello there".into();
    w.tick(&[Act::Key(keys::parse("ctrl+s").unwrap())], None);
    w.now += 1_000;
    w.tick(&[], None);
    w.tick(&[Act::Key(keys::parse("backspace").unwrap())], None);
    w.on.text = "Hello".into();
    w.tick(&[Act::Key(keys::parse("ctrl+s").unwrap())], None);
    let heard: Vec<(WatchHow, String)> = w.told.news.borrow().iter().map(|n| (n.how, n.line.clone())).collect();
    assert_eq!(heard, [(WatchHow::Noted, "Pressed Ctrl+S".to_string()), (WatchHow::Not, notes::TAKEN_AWAY.into()), (WatchHow::Noted, "Pressed Ctrl+S".into())]);
}

#[test]
fn there_is_one_at_a_time() {
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let (to, heard) = mpsc::channel();
    let news = Session::new(next_id(), None, 500).news();
    assert!(!say(WatchWord::Done) && watching().is_none());
    assert!(begin(news.clone(), to.clone()));
    assert!(!begin(WatchNews { id: next_id(), ..news.clone() }, to));
    assert_eq!(watching(), Some(news.clone()));
    let later = WatchNews { line: "Clicked \"Save\"".into(), ..news.clone() };
    went(&later);
    went(&WatchNews { id: 0, ..news.clone() });
    assert_eq!(watching(), Some(later.clone()));
    assert!(say(WatchWord::Back) && told(None) && told(Some("open paint")));
    assert_eq!(heard.try_iter().map(|(say, _)| say).collect::<Vec<_>>(), [Say::Word(WatchWord::Back), Say::Asks, Say::Told("open paint".into())]);
    // Whoever asks hears what came of it.
    let answers = crate::failsafe::thread::start(move || {
        let (say, back) = heard.recv().unwrap();
        back.unwrap().send(WatchNews { line: "Left out: click \"Go\"".into(), ..later }).unwrap();
        (say, heard)
    });
    assert_eq!(ask(WatchWord::Back).map(|n| n.line), Some("Left out: click \"Go\"".to_string()));
    let (say_, _heard) = answers.unwrap().join().unwrap();
    assert_eq!(say_, Say::Word(WatchWord::Back));
    finish(0);
    assert!(watching().is_some(), "another one's end is none of its business");
    finish(news.id);
    assert!(watching().is_none() && !say(WatchWord::Done) && !told(None));
}

/// What they say about it once it is over.
#[test]
fn a_step_can_be_left_out_afterwards() {
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    let mut w = Watch::new(None);
    w.click(50);
    w.click(150);
    w.tick(&[], Some(WatchWord::Done));
    let news = w.last();
    assert_eq!((news.steps.len(), news.name.as_deref()), (3, Some("Go in Notepad")), "it has a name that says what it is about");
    assert_eq!(news.sums_up(), "That's 3 steps. Keep them as \"Go in Notepad\"?");
    assert_eq!(without(Some(4)), None);
    assert_eq!(without(Some(2)).map(|now| (now.line, now.how, now.steps.len())), Some(("Left out: click \"Save\" in Notepad".to_string(), WatchHow::Changed, 2)));
    assert!(!waiting().unwrap().named, "a name that says what it is about is no name of theirs");
    name_it(news.id, "Weekly report");
    name_it(0, "Not this one");
    let now = waiting().unwrap();
    assert!(now.named);
    assert_eq!((now.name.as_deref(), now.steps.as_slice()), (Some("Weekly report"), ["go to Notepad", "click \"Go\" in Notepad"].map(String::from).as_slice()));
    without(None);
    assert_eq!(waiting().unwrap().sums_up(), "That's one step. Keep it as \"Weekly report\"?");
    assert_eq!((without(None).map(|now| now.steps.len()), waiting()), (Some(0), None), "with none left there is nothing to keep");
    assert_eq!(without(None), None);
}

#[test]
fn what_is_said_at_the_end() {
    let news = |how, line: &str, steps: usize| WatchNews { id: 1, how, name: None, named: false, steps: vec!["go to Word".into(); steps], line: line.into(), said: false }.sums_up();
    assert_eq!(news(WatchHow::Done, "", 0), "There was nothing I could note, so there's nothing to keep.");
    assert_eq!(news(WatchHow::Stopped, "", 2), "That's 2 steps. Keep them?");
    assert_eq!(news(WatchHow::Ended, LOCKED, 0), LOCKED);
    assert_eq!(news(WatchHow::Ended, FULL, 12), format!("{FULL} That's 12 steps. Keep them?"));
    assert_eq!(news(WatchHow::Dropped, "", 0), "Forgotten.");
}

/// The page reads these names.
#[test]
fn how_the_page_hears_it() {
    let news = WatchNews { id: 3, how: WatchHow::Noted, name: Some("Weekly report".into()), named: true, steps: vec!["go to Notepad".into()], line: "Clicked \"Save\"".into(), said: true };
    assert_eq!(
        serde_json::to_value(&news).unwrap(),
        serde_json::json!({ "id": 3, "how": "noted", "name": "Weekly report", "named": true, "steps": ["go to Notepad"], "line": "Clicked \"Save\"", "said": true })
    );
    let over = [WatchHow::On, WatchHow::Noted, WatchHow::Not, WatchHow::Back, WatchHow::Done, WatchHow::Stopped, WatchHow::Ended, WatchHow::Dropped, WatchHow::Changed, WatchHow::Kept].map(WatchHow::is_over);
    assert_eq!(over, [false, false, false, false, true, true, true, true, true, true]);
}

#[test]
fn every_line_fits_on_the_bar() {
    use super::super::notes::*;
    let not = [NO_NAME, DRAGGED, PASSWORD, LETTER, TOO_LONG, LONG, MISSED, AWAY, LENS_ITSELF, TAKEN_AWAY, NO_WORDS, HOW_FAR];
    for line in [LOCKED, FILLED, NOTHING, FULL, NO_BAR, DEAF].into_iter().chain(not) {
        assert!(line.chars().count() <= LINE, "{} letters: {line}", line.chars().count());
    }
}
