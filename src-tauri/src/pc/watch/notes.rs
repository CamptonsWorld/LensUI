//! What a person did, written down as steps (docs/plans/buddy-watches-you.md, "What makes a step"). It hears of a press, a
//! key, a field with other text in it, and writes sentences that Lens's own reading of plain commands (`pc::instant`) reads
//! back as exactly those steps. One it can't read back is no step, and Lens says so.
//!
//! It asks Windows nothing, and it keeps what it heard in memory only, until they say what to do with it.

use super::super::keys::{self, Chord, DELETE, ENTER, ESC};
use super::super::show::split_keys;
use super::super::model::{self, Elem};
use super::super::{instant, risk, On, Press, Step};

/// As many steps as a routine holds.
pub const MOST: usize = crate::ai::magic::MAX_ROUTINE_STEPS;
/// A step is a line, and no longer than a routine takes it.
const LINE: usize = crate::ai::magic::MAX_STEP_CHARS;
/// So many pieces of one sentence are still easy to read.
const PIECES: usize = 6;
/// More text than this is a letter, not a step.
const TEXT_MAX: usize = 600;
/// A menu that was opened waits this long for what is chosen in it.
const MENU_MS: u64 = 60_000;
/// Another thing with the keyboard so soon after is still about the same field.
const SOON_MS: u64 = 6_000;

/// A name is cut here. What is left still finds the thing, because it starts with that.
const NAME_WORDS: usize = 8;
const NAME: usize = 56;

const TAB: u16 = 0x09;
const BACKSPACE: u16 = 0x08;
const PAGE_UP: u16 = 0x21;
const DOWN: u16 = 0x28;
const RIGHT: u16 = 0x27;
const LEFT: u16 = 0x25;
const HOME: u16 = 0x24;
const END: u16 = 0x23;
const F4: u16 = 0x73;
const A: u16 = 0x41;

/// A thing they pressed, or a field they typed in, as Lens had read it before anything came of it.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Thing {
    /// The app, as a sentence names it. Empty: the taskbar, the Dock and whatever else is no app.
    pub app: String,
    pub window: i64,
    pub name: String,
    pub kind: &'static str,
    /// Left, top, width and height on the screen.
    pub rect: [i32; 4],
    /// It takes text.
    pub types: bool,
    pub password: bool,
    /// For a tick box, a switch, or a line in a menu that can be on.
    pub on: Option<bool>,
    /// A menu or a list opens from it.
    pub opens: bool,
    /// Which one it is, where a window has several of that name.
    pub nth: Option<i32>,
    /// The menus it is in that opened when the pointer went over them, from the outside in.
    pub within: Vec<String>,
    /// One of the buttons in the corner of a window.
    pub corner: Option<Corner>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Corner {
    Close,
    Minimise,
    /// Maximise, or back from that.
    Maximise,
    Restore,
}

/// What they did.
#[derive(Debug, Clone, PartialEq)]
pub enum Did {
    /// The button went down and came up on the same thing.
    Press(Thing, Press),
    /// It went down here and came up somewhere else.
    Drag(Thing),
    /// A key with Ctrl or Alt, or one like Enter. `at`: what has the keyboard.
    Key(Chord, Thing),
    /// They are done typing in a field: what it had when they came to it, and what it has now.
    Text { field: Thing, had: String, has: String },
    /// A letter went to something that takes no text. Which one Lens doesn't know, and doesn't ask.
    Letter,
    /// They brought another app to the front, or opened it.
    Front(String),
    /// Something that they pressed is on now, or off. That wins over what it looked like when they pressed it.
    Turned(Thing, bool),
    /// They typed in a field that has more in it than Lens reads.
    Long(Thing),
    /// What they typed was gone before Lens had read all of it.
    Missed(Thing),
    /// They did something in a window that Lens stays out of.
    Away,
    /// In one of Lens's own, such as Settings.
    Lens,
    /// They told Lens to do something meanwhile, and it did. Their own words.
    Told(String),
}

/// What became of it.
#[derive(Debug, Clone, PartialEq)]
pub enum Heard {
    /// A step more, or a longer one: `Clicked "Word Wrap"`.
    Noted(String),
    /// It is no step, and they should know why while they are still there.
    Not(&'static str),
    Nothing,
    /// There is no room for another one.
    Full,
}

pub const NO_NAME: &str = "That one has no name I can read. Is there a menu or a key for it?";
pub const DRAGGED: &str = "I can't note down dragging. Is there a menu or a key for it?";
pub const PASSWORD: &str = "I left the password out. You type it each time.";
pub const LETTER: &str = "I can't see what you type there, so I left it out.";
pub const TOO_LONG: &str = "That's more text than a step holds, so I left it out.";
pub const LONG: &str = "There's too much text in there for me to see what you added.";
pub const MISSED: &str = "That was too quick for me to read, so I left it out.";
pub const AWAY: &str = "I stay out of that app, so nothing there is noted.";
pub const LENS_ITSELF: &str = "That's Lens itself. Tell me instead, such as \"turn on dark mode\".";
pub const TAKEN_AWAY: &str = "I can note what you add, not what you take away.";
pub const NO_WORDS: &str = "I have no words for that one, so I left it out.";
pub const HOW_FAR: &str = "I can't note how far you move that. Is there a box for the number?";

/// One line of the list.
#[derive(Debug, Clone, PartialEq)]
struct Line {
    app: String,
    window: i64,
    does: Does,
    /// When the last of it was done, in ms.
    at: u64,
}

#[derive(Debug, Clone, PartialEq)]
enum Does {
    /// Brings the app to the front, or opens it.
    Go,
    /// Things done in it, one after the other.
    Steps(Vec<Piece>),
    /// A button in the corner of its window.
    Window(Corner),
    /// Something they told Lens to do, as they said it.
    Says(String, Moves),
}

/// What something they told Lens does to an app, as far as the steps after it go.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Moves {
    Nothing,
    /// It opens one, or brings it to the front.
    Brings,
    Shuts,
}

#[derive(Debug, Clone, PartialEq)]
struct Piece {
    step: Step,
    opens: Opens,
}

/// What a press opened. What is pressed next in there belongs to the same line.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Opens {
    Nothing,
    /// A menu or a list, which does nothing unless something in it is chosen.
    Menu,
    /// A panel, which stays.
    Panel,
}

impl Line {
    fn new(app: &str, window: i64, does: Does, at: u64) -> Line {
        Line { app: app.into(), window, does, at }
    }

    fn pieces(&self) -> &[Piece] {
        match &self.does {
            Does::Steps(p) => p,
            _ => &[],
        }
    }

    fn steps(&self) -> Vec<Step> {
        self.pieces().iter().map(|p| p.step.clone()).collect()
    }

    /// The app is closed after this.
    fn shuts(&self) -> bool {
        matches!(self.does, Does::Window(Corner::Close) | Does::Says(_, Moves::Shuts))
    }

    /// A menu that is open, with nothing chosen in it yet.
    fn hangs(&self) -> bool {
        self.pieces().last().is_some_and(|p| p.opens == Opens::Menu)
    }

    /// The sentence: `click "Format" in Notepad, then turn on "Word Wrap"`.
    fn say(&self) -> String {
        match &self.does {
            Does::Go => go_to(&self.app),
            Does::Says(what, _) => what.clone(),
            Does::Window(c) => {
                let verb = match c {
                    Corner::Close => "close",
                    Corner::Minimise => "minimise",
                    Corner::Maximise => "maximise",
                    Corner::Restore => "restore",
                };
                format!("{verb} {}", self.app)
            }
            Does::Steps(_) => {
                let steps = self.steps();
                let first = instant::say(instant::first(&steps));
                format!("{first} in {}{}", self.app, &instant::say(&steps)[first.len()..])
            }
        }
    }

    /// Whether Lens reads its own sentence back as these very steps, the way a routine keeps it: one line, with one space
    /// between words.
    fn reads_back(&self) -> bool {
        let steps = self.steps();
        let say = self.say();
        let one_line = !say.contains(['\n', '\t']) && say.split(' ').all(|w| !w.is_empty());
        steps.is_empty() || (one_line && say.chars().count() <= LINE && instant::read(&say, &|app| app.eq_ignore_ascii_case(&self.app)).is_some_and(|a| a.is(&self.app, &steps)))
    }
}

/// "Go to Notepad" brings it to the front, and opens it when it isn't there. A few names mean something else after that.
fn go_to(app: &str) -> String {
    let say = format!("go to {app}");
    match crate::ai::intent::parse(&say) {
        Some(i) if i.action == "switch_app" => say,
        _ => format!("open {app}"),
    }
}

/// A control's name as a sentence has it: without its keys, quotes and the end of a long one.
fn name_in(name: &str) -> String {
    let name = split_keys(name).0.replace(['"', '“', '”'], "");
    let mut out = String::new();
    for w in name.split_whitespace().take(NAME_WORDS) {
        if !out.is_empty() {
            if out.chars().count() + 1 + w.chars().count() > NAME {
                break;
            }
            out.push(' ');
        }
        out.extend(w.chars().take(NAME));
    }
    out
}

/// What a sentence calls a thing so that Lens finds it again in its window: its name, or else the words in it, and which one
/// it is when there are several of that name. None: the window has nothing of that name in that place.
pub fn called(window: &[Elem], thing: &Thing) -> Option<(String, Option<i32>)> {
    let here = |r: &[i32; 4]| r.iter().zip(&thing.rect).all(|(a, b)| (a - b).abs() <= 2);
    let own = Some(thing.name.as_str()).filter(|n| !n.trim().is_empty());
    let within = window.iter().filter(|e| own.is_none() && model::inside(&e.rect, &thing.rect)).map(|e| e.name.as_str());
    own.into_iter().chain(within).find_map(|name| {
        let hits = model::fits(window, &name_in(name), thing.types);
        let at = hits.iter().position(|e| here(&e.rect) || own.is_none() && model::inside(&e.rect, &thing.rect))?;
        Some((name.to_string(), (hits.len() > 1).then_some(at as i32 + 1)))
    })
}

/// Which of the buttons in the corner of a window a button is. Programs name them for machines, in every language, and Windows
/// and the browsers in the person's own. `in_bar`: it is in the title bar. `frame`: its window. `full`: that fills the screen.
pub fn corner(e: &Elem, in_bar: bool, frame: [i32; 4], full: bool) -> Option<Corner> {
    let up_there = e.rect[1] - frame[1] <= 60 && e.rect[3] <= 80;
    if e.kind != "button" || !(in_bar || up_there) {
        return None;
    }
    // How far it is from the window's right edge. A tab has a "Close" as well, and that is no window's.
    let away = frame[0] + frame[2] - e.rect[0] - e.rect[2];
    let there = in_bar || (0..=20).contains(&away);
    let id = e.auto_id.to_lowercase();
    let name = e.name.to_lowercase();
    let is = |words: &[&str]| words.iter().any(|w| id == *w || (in_bar || away <= 320) && name == *w);
    let bigger = if full { Corner::Restore } else { Corner::Maximise };
    if is(&["minimize", "minimise", "minimize-restore", "minimizebutton"]) {
        Some(Corner::Minimise)
    } else if is(&["maximize", "maximise", "maximize-restore", "maximizebutton", "restore", "restore down", "restorebutton", "maximizerestorebutton"]) {
        Some(bigger)
    } else {
        (there && is(&["close", "closebutton"])).then_some(Corner::Close)
    }
}

fn on(thing: &Thing) -> On {
    let name = name_in(&thing.name);
    thing.nth.map_or_else(|| On::Name(name.clone()), |n| On::Nth(name.clone(), n))
}

/// What they have done so far.
#[derive(Debug, Default)]
pub struct Notes {
    lines: Vec<Line>,
    /// Keys that may only have led to what comes next: Ctrl+A before typing over it all, and Tab on the way to the next field.
    maybe: Vec<(Chord, Thing)>,
    /// An app they brought up and haven't touched yet.
    came: Option<String>,
    /// What was said about something that is no step, so that it is said once.
    said: Vec<&'static str>,
}

impl Notes {
    /// The steps as sentences, in order.
    pub fn sentences(&self) -> Vec<String> {
        self.lines.iter().filter(|l| !l.hangs() || l.pieces().iter().any(|p| p.opens != Opens::Menu)).map(Line::say).collect()
    }

    /// They did something. `now` in ms, and never earlier than the last time.
    pub fn hear(&mut self, did: Did, now: u64) -> Heard {
        match did {
            Did::Press(on, how) => self.press(on, how, now),
            Did::Drag(on) => self.drag(&on),
            Did::Key(chord, at) => self.key(chord, at, now),
            Did::Text { field, had, has } => self.text(field, &had, &has, now),
            Did::Letter => self.once(LETTER),
            Did::Front(app) => {
                // They told Lens to open it, and that line says so already.
                match self.lines.last_mut().filter(|l| l.app.is_empty() && matches!(l.does, Does::Says(_, Moves::Brings))) {
                    Some(l) => l.app = app,
                    None => self.came = (!app.is_empty()).then_some(app),
                }
                Heard::Nothing
            }
            Did::Turned(on, is) => self.turned(&on, is),
            Did::Long(field) if !field.app.is_empty() => Heard::Not(LONG),
            Did::Missed(field) if !field.app.is_empty() => Heard::Not(MISSED),
            Did::Long(_) | Did::Missed(_) => Heard::Nothing,
            Did::Away | Did::Lens => {
                self.close_menu();
                self.maybe.clear();
                self.once(if did == Did::Lens { LENS_ITSELF } else { AWAY })
            }
            Did::Told(what) => self.told(&what, now),
        }
    }

    /// The last thing doesn't count. What it was, for the person to hear; `None` when there is nothing.
    pub fn back(&mut self) -> Option<String> {
        self.maybe.clear();
        self.close_menu();
        let mut last = self.lines.pop()?;
        let mut gone = last.say();
        if let Does::Steps(pieces) = &mut last.does {
            if let Some(p) = pieces.pop() {
                gone = instant::say(&[p.step]);
            }
            // The menu that was opened for it does nothing by itself.
            while last.hangs() {
                if let Does::Steps(pieces) = &mut last.does {
                    pieces.pop();
                }
            }
            if !last.pieces().is_empty() {
                self.lines.push(last);
                return Some(gone);
            }
        }
        // Nothing happens in that app any more, so nobody has to go there.
        if self.lines.last().is_some_and(|l| l.does == Does::Go && l.app == last.app) {
            self.lines.pop();
        }
        Some(gone)
    }

    /// They are done. The steps, for them to keep or not, and a name that says what they are about.
    pub fn finish(mut self, now: u64) -> (Vec<String>, Option<String>) {
        // Everything marked, and nothing done with it yet: that is what they meant to show.
        let marked = self.maybe.pop().filter(|(c, _)| c.vk == A);
        self.maybe.clear();
        if let Some((c, at)) = marked {
            self.add(&at, vec![Piece { step: Step::Key(c), opens: Opens::Nothing }], false, now);
        }
        self.close_menu();
        self.went_there("");
        (self.sentences(), self.about())
    }

    /// "Word Wrap in Notepad", for what they pressed last. More than one app, and it is "Outlook and Word".
    fn about(&self) -> Option<String> {
        let mut apps: Vec<&str> = Vec::new();
        for l in self.lines.iter().filter(|l| !l.app.is_empty()) {
            if !apps.contains(&l.app.as_str()) {
                apps.push(&l.app);
            }
        }
        let pressed = self.lines.iter().rev().flat_map(|l| l.pieces().iter().rev()).find_map(|p| match &p.step {
            Step::Click { on: On::Name(n) | On::Nth(n, _), .. } => Some(n.trim_end_matches(['.', '…', ':'])).filter(|n| n.chars().filter(|c| c.is_alphanumeric()).count() > 1),
            _ => None,
        });
        let name = match (apps.as_slice(), pressed) {
            ([], _) => self.lines.iter().find_map(|l| if let Does::Says(what, _) = &l.does { Some(what.clone()) } else { None })?,
            ([app], Some(on)) => format!("{on} in {app}"),
            ([app], None) => format!("Steps in {app}"),
            ([first, .., last], _) => format!("{first} and {last}"),
        };
        Some(super::name_of(&name)).filter(|n| !n.is_empty())
    }

    // ------------------------------------------------------------------------------------- what they did

    fn press(&mut self, thing: Thing, how: Press, now: u64) -> Heard {
        // The taskbar, the Dock, a menu of Lens: what they open there says enough.
        if thing.app.is_empty() {
            self.close_menu();
            return Heard::Nothing;
        }
        if let Some(c) = thing.corner {
            self.close_menu();
            self.maybe.clear();
            return self.corner(&thing, c, now);
        }
        let how = match how {
            // Two quick presses on Next are two pages.
            Press::Double if !model::is_content(thing.kind) => Press::Left,
            how => how,
        };
        // Into a field: that only says where the typing goes.
        if thing.types && how != Press::Right {
            self.close_menu();
            self.maybe.clear();
            return Heard::Nothing;
        }
        if name_in(&thing.name).is_empty() || matches!(thing.kind, "" | "text" | "text area" | "page" | "window" | "title bar" | "scroll bar") {
            self.close_menu();
            let blank = matches!(thing.kind, "" | "text" | "text area" | "page" | "window" | "title bar" | "scroll bar" | "group");
            return if blank { Heard::Nothing } else { Heard::Not(NO_NAME) };
        }
        if matches!(thing.kind, "slider") {
            return self.once(HOW_FAR);
        }
        // Tab only led here, and Ctrl+A marked what this is done to.
        self.maybe.retain(|(c, _)| c.vk == A);
        self.was_meant(now);
        let press = match (how, thing.on) {
            (Press::Left, Some(was)) => Press::Set(!was),
            (how, _) => how,
        };
        let opens = match (how, thing.kind) {
            (Press::Right, _) => Opens::Menu,
            (Press::Left, "menu item" | "list box" | "split button") if thing.opens => Opens::Menu,
            (Press::Left, _) if thing.opens => Opens::Panel,
            _ => Opens::Nothing,
        };
        let step = Step::Click { on: on(&thing), press };
        if how == Press::Double {
            // The first of the two was noted as a press.
            if let Some(Does::Steps(pieces)) = self.lines.last_mut().filter(|l| l.app == thing.app).map(|l| &mut l.does) {
                pieces.pop_if(|p| p.step == Step::Click { on: on(&thing), press: Press::Left });
                if pieces.is_empty() {
                    self.lines.pop();
                }
            }
        }
        let inside = self.in_what_opened(&thing, now);
        if !inside {
            self.close_menu();
        }
        let again = self.lines.last().is_some_and(|l| l.app == thing.app && l.window == thing.window && l.pieces().last().is_some_and(|p| p.step == step));
        // Menus that opened when the pointer went over them have to be opened too.
        let way = thing.within.iter().map(|w| name_in(w)).filter(|w| !w.is_empty()).map(|w| Piece { step: Step::Click { on: On::Name(w), press: Press::Left }, opens: Opens::Menu });
        let pieces: Vec<Piece> = way.filter(|_| inside).chain([Piece { step, opens }]).collect();
        self.add(&thing, pieces, inside || again, now)
    }

    /// What they pressed can be on, and is now, or it isn't any more. They may have gone on since.
    fn turned(&mut self, thing: &Thing, is: bool) -> Heard {
        let (step, to) = (|press| Step::Click { on: on(thing), press }, Press::Set(is));
        let pressed = |p: &Piece| [Press::Left, Press::Set(!is), to].into_iter().any(|press| p.step == step(press));
        let Some(line) = self.lines.iter_mut().rev().find(|l| l.app == thing.app && l.pieces().iter().any(pressed)) else { return Heard::Nothing };
        let mut new = line.clone();
        let Does::Steps(pieces) = &mut new.does else { return Heard::Nothing };
        let Some(last) = pieces.iter_mut().rfind(|p| pressed(p)).filter(|p| p.step != step(to)) else { return Heard::Nothing };
        last.step = step(to);
        let done = instant::did(&[last.step.clone()]);
        if !new.reads_back() {
            return Heard::Nothing;
        }
        *line = new;
        Heard::Noted(done)
    }

    /// Whether a thing is in the menu or the panel that the last press opened.
    fn in_what_opened(&self, thing: &Thing, now: u64) -> bool {
        let chosen = matches!(thing.kind, "menu item" | "item" | "choice" | "tree item" | "row" | "tick box");
        self.lines.last().filter(|l| l.app == thing.app && now.saturating_sub(l.at) <= MENU_MS).and_then(|l| l.pieces().last()).is_some_and(|p| match p.opens {
            Opens::Nothing => false,
            // Going along a menu bar opens one menu after the other. Only the last one counts.
            Opens::Menu => chosen && !(thing.opens && thing.within.is_empty() && thing.window == self.lines.last().map_or(0, |l| l.window)),
            Opens::Panel => true,
        })
    }

    fn corner(&mut self, thing: &Thing, c: Corner, now: u64) -> Heard {
        if !self.room(1) {
            return Heard::Full;
        }
        self.went_there(&thing.app);
        self.lines.push(Line::new(&thing.app, thing.window, Does::Window(c), now));
        let done = match c {
            Corner::Close => "Closed",
            Corner::Minimise => "Minimised",
            Corner::Maximise => "Maximised",
            Corner::Restore => "Restored",
        };
        Heard::Noted(format!("{done} {}", thing.app))
    }

    fn told(&mut self, what: &str, now: u64) -> Heard {
        let what = what.split_whitespace().collect::<Vec<_>>().join(" ");
        if what.is_empty() || what.chars().count() > LINE {
            return Heard::Nothing;
        }
        self.close_menu();
        self.maybe.retain(|(c, _)| c.vk == A);
        self.was_meant(now);
        let read = crate::ai::intent::parse(&what);
        let (moves, app) = match read.as_ref().map(|i| i.action) {
            Some("open_app" | "switch_app") => (Moves::Brings, self.came.take()),
            Some("close_app") => {
                let named = read.as_ref().and_then(|i| i.arg_str("name")).unwrap_or_default().to_lowercase();
                let last = self.lines.iter().rev().map(|l| &l.app).filter(|a| !a.is_empty());
                (Moves::Shuts, last.clone().find(|a| a.to_lowercase() == named || named == "focused").cloned())
            }
            _ => (Moves::Nothing, None),
        };
        self.went_there("");
        if !self.room(1) {
            return Heard::Full;
        }
        self.lines.push(Line::new(&app.unwrap_or_default(), 0, Does::Says(what.clone(), moves), now));
        Heard::Noted(format!("Noted: {what}"))
    }

    fn drag(&mut self, thing: &Thing) -> Heard {
        // Marking words, moving a window, a scroll bar: no step that anybody misses.
        if thing.app.is_empty() || thing.types || matches!(thing.kind, "" | "text" | "text area" | "page" | "window" | "title bar" | "scroll bar" | "group") {
            return Heard::Nothing;
        }
        self.close_menu();
        if thing.kind == "slider" { self.once(HOW_FAR) } else { Heard::Not(DRAGGED) }
    }

    fn key(&mut self, c: Chord, at: Thing, now: u64) -> Heard {
        if at.app.is_empty() || at.password {
            return Heard::Nothing;
        }
        let plain = !c.ctrl && !c.alt;
        if c.vk == ESC && plain && self.lines.last().is_some_and(Line::hangs) {
            self.close_menu();
            return Heard::Nothing;
        }
        if c.vk == F4 && c.alt && !c.ctrl {
            return self.corner(&at, Corner::Close, now);
        }
        if at.types && !c.alt {
            // These change the text or go about in it, and what comes of that is read from the field.
            let edits = matches!(c.vk, BACKSPACE | DELETE | LEFT | RIGHT | HOME | END);
            let lines = at.kind == "text area" && (plain && matches!(c.vk, ENTER | TAB) || (PAGE_UP..=DOWN).contains(&c.vk));
            if edits || lines {
                return Heard::Nothing;
            }
        }
        // Lens doesn't press the Windows key or Alt+Tab for anybody. Where that led to says enough.
        if keys::parse(&c.words()).is_err() {
            return Heard::Nothing;
        }
        self.close_menu();
        if (c.vk == A && c.ctrl) || (c.vk == TAB && plain) {
            self.maybe.push((c, at));
            return Heard::Nothing;
        }
        self.was_meant(now);
        self.add(&at, vec![Piece { step: Step::Key(c), opens: Opens::Nothing }], self.goes_on(&at, now), now)
    }

    /// Whether a key belongs to the line before it: more keys, or what was typed just now.
    fn goes_on(&self, at: &Thing, now: u64) -> bool {
        self.lines.last().is_some_and(|l| {
            l.app == at.app && l.window == at.window && now.saturating_sub(l.at) <= SOON_MS && l.pieces().last().is_some_and(|p| matches!(p.step, Step::Key(_) | Step::Type { .. }))
        })
    }

    fn text(&mut self, field: Thing, had: &str, has: &str, now: u64) -> Heard {
        if field.app.is_empty() || had == has && !field.password {
            return Heard::Nothing;
        }
        self.close_menu();
        if field.password || risk::secret(&field.name) {
            self.maybe.clear();
            return self.once(PASSWORD);
        }
        let even = |s: &str| s.replace("\r\n", "\n").replace('\r', "\n");
        let (had, has) = (even(had), even(has));
        let named = !name_in(&field.name).is_empty();
        // Tab and Ctrl+A led here. A field with no name is only found that way.
        self.maybe.retain(|(c, _)| c.vk == TAB && !named);
        self.was_meant(now);
        let place = named.then(|| on(&field));
        let steps = if has.is_empty() {
            vec![Step::Type { on: place, text: String::new(), replace: true }]
        } else if had.is_empty() {
            let mut steps = lines_of(place, &has);
            // They wanted a field to have just this, whatever is in it the next time. A page keeps what it has, and a message too.
            if let Some(Step::Type { on: Some(_), replace, .. }) = steps.first_mut().filter(|_| field.kind != "text area" && !has.contains('\n')) {
                *replace = true;
            }
            steps
        } else if let Some(more) = has.strip_prefix(&had) {
            lines_of(place, more)
        } else if field.kind == "text area" {
            match put_in(&had, &has) {
                Some(new) => lines_of(None, &new),
                None => return Heard::Not(TAKEN_AWAY),
            }
        } else {
            vec![Step::Type { on: place, text: has.clone(), replace: true }]
        };
        if has.chars().count().saturating_sub(had.chars().count()) > TEXT_MAX || steps.len() > 2 * PIECES {
            return Heard::Not(TOO_LONG);
        }
        if steps.iter().any(|s| matches!(s, Step::Type { text, .. } if crate::control::browser::looks_like_card(text.trim()))) {
            return self.once(PASSWORD);
        }
        self.add(&field, steps.into_iter().map(|step| Piece { step, opens: Opens::Nothing }).collect(), false, now)
    }

    // ------------------------------------------------------------------------------------- writing it down

    /// Writes steps down: on the last line when they belong there (`joins`), and on one of their own when it is full.
    fn add(&mut self, thing: &Thing, pieces: Vec<Piece>, joins: bool, now: u64) -> Heard {
        let before = (self.lines.clone(), self.came.clone());
        let done = pieces.last().map(|p| instant::did(&[p.step.clone()])).unwrap_or_default();
        if !joins {
            self.went_there(&thing.app);
        }
        for (i, p) in pieces.into_iter().enumerate() {
            if joins || i > 0 {
                if let Some(longer) = self.lines.last().and_then(|l| longer(l, &p, now)) {
                    *self.lines.last_mut().expect("there is a last one") = longer;
                    continue;
                }
            }
            let line = Line::new(&thing.app, thing.window, Does::Steps(vec![p]), now);
            if !line.reads_back() {
                (self.lines, self.came) = before;
                return Heard::Not(NO_WORDS);
            }
            self.lines.push(line);
        }
        if self.lines.len() > MOST {
            (self.lines, self.came) = before;
            return Heard::Full;
        }
        Heard::Noted(done)
    }

    fn room(&self, lines: usize) -> bool {
        self.lines.len() + lines <= MOST
    }

    /// They are in this app now. The first time, a line brings it to the front or opens it, and so does one for an app that
    /// they opened on the way and left alone.
    fn went_there(&mut self, app: &str) {
        let left = self.came.take().filter(|c| c != app);
        for app in left.as_deref().into_iter().chain([app]).filter(|a| !a.is_empty()) {
            // After "close Notepad" it has to be opened again.
            if self.lines.iter().rev().find(|l| l.app == app).is_none_or(Line::shuts) {
                self.lines.push(Line::new(app, 0, Does::Go, 0));
            }
        }
    }

    /// A menu they opened and chose nothing in is no step.
    fn close_menu(&mut self) {
        while let Some(l) = self.lines.last_mut().filter(|l| l.hangs()) {
            if let Does::Steps(pieces) = &mut l.does {
                pieces.pop();
                if pieces.is_empty() {
                    self.lines.pop();
                }
            }
        }
    }

    /// The keys that were waiting did mean something.
    fn was_meant(&mut self, now: u64) {
        for (c, at) in std::mem::take(&mut self.maybe) {
            let joins = self.goes_on(&at, now);
            self.add(&at, vec![Piece { step: Step::Key(c), opens: Opens::Nothing }], joins, now);
        }
    }

    fn once(&mut self, why: &'static str) -> Heard {
        if self.said.contains(&why) {
            return Heard::Nothing;
        }
        self.said.push(why);
        Heard::Not(why)
    }
}

/// A line with one more piece at its end, if it holds that.
fn longer(line: &Line, p: &Piece, now: u64) -> Option<Line> {
    let mut l = line.clone();
    let Does::Steps(pieces) = &mut l.does else { return None };
    pieces.push(p.clone());
    l.at = now;
    (instant::pieces(&l.steps()) <= PIECES && l.reads_back()).then_some(l)
}

/// Typing some text, a line at a time: the first into the field, and the rest where the caret is then.
fn lines_of(mut place: Option<On>, text: &str) -> Vec<Step> {
    let enter = Step::Key(Chord { ctrl: false, alt: false, shift: false, vk: ENTER });
    let mut out = Vec::new();
    for (i, line) in text.split('\n').enumerate() {
        if i > 0 {
            if let Some(on) = place.take() {
                // It begins with a new line: into the field and to its end first.
                out.push(Step::Click { on, press: Press::Left });
                out.push(Step::Key(Chord { ctrl: true, alt: false, shift: false, vk: END }));
            }
            out.push(enter.clone());
        }
        for piece in cut(line) {
            out.push(Step::Type { on: place.take(), text: piece, replace: false });
        }
    }
    out
}

/// A long line in pieces that fit into a sentence, each with the space before its next word.
fn cut(line: &str) -> Vec<String> {
    const AT: usize = 70;
    let mut out: Vec<String> = Vec::new();
    for word in line.split_inclusive(' ') {
        match out.last_mut().filter(|l| l.chars().count() + word.chars().count() <= AT) {
            Some(l) => l.push_str(word),
            None => out.push(word.into()),
        }
    }
    out
}

/// What was put into a text that had something before and after it. `None`: something was taken away.
fn put_in(had: &str, has: &str) -> Option<String> {
    let (a, b): (Vec<char>, Vec<char>) = (had.chars().collect(), has.chars().collect());
    let front = a.iter().zip(&b).take_while(|(x, y)| x == y).count();
    let back = a[front..].iter().rev().zip(b[front..].iter().rev()).take_while(|(x, y)| x == y).count();
    (front + back == a.len() && b.len() > a.len()).then(|| b[front..b.len() - back].iter().collect())
}

#[cfg(test)]
mod tests;
