use super::super::notes::{self, Heard, Notes};
use super::*;
use crate::pc::keys;
use std::collections::HashMap;

/// A screen for a test: things in their places, the last one on top, and fields with text in them.
#[derive(Default)]
struct Screen {
    things: Vec<Seen>,
    texts: HashMap<u64, String>,
    focus: Option<Seen>,
    front: String,
    /// Lines in older menus, and whether they have a tick.
    ticks: HashMap<String, bool>,
    /// Text that goes into fields while Lens takes its first look at something.
    meanwhile: Vec<(u64, &'static str)>,
    /// Every text that was asked for.
    read: Vec<u64>,
    /// How often a whole window was read.
    windows: usize,
}

impl Eyes for Screen {
    fn under(&mut self, at: Spot) -> Option<Seen> {
        for (id, text) in self.meanwhile.drain(..) {
            self.texts.insert(id, text.into());
        }
        let hit = self.things.iter().rev().find(|s| holds(&s.thing.rect, at)).cloned();
        match hit {
            Some(s) if s.thing.name == "Lens's bar" => None,
            Some(s) => Some(s),
            None => Some(Seen { id: 1, thing: Thing { rect: [0, 0, 1920, 1080], ..Thing::default() }, away: false }),
        }
    }
    fn which(&mut self, seen: &mut Seen) {
        self.windows += 1;
        let same: Vec<u64> = self.things.iter().filter(|t| (t.thing.window, &t.thing.name) == (seen.thing.window, &seen.thing.name)).map(|t| t.id).collect();
        if same.len() > 1 {
            seen.thing.nth = same.iter().position(|id| *id == seen.id).map(|i| i as i32 + 1);
        }
    }
    fn focus(&mut self) -> Option<Seen> {
        self.focus.clone()
    }
    fn text(&mut self, id: u64) -> Option<Text> {
        let field = self.things.iter().find(|t| t.id == id)?;
        assert!(!field.thing.password && !risk::secret(&field.thing.name) && !field.away, "nobody may read {field:?}");
        self.read.push(id);
        self.texts.get(&id).map(|t| if t.chars().count() > 5_000 { Text::Long } else { Text::Is(t.clone()) })
    }
    fn tick(&mut self, thing: &Thing) -> Option<bool> {
        self.ticks.get(&thing.name).copied()
    }
    fn on(&mut self, id: u64) -> Option<bool> {
        self.things.iter().find(|t| t.id == id)?.thing.on
    }
    fn front(&mut self) -> String {
        self.front.clone()
    }
}

/// Somebody at a PC, and Lens watching them.
struct Desk {
    on: Screen,
    hands: Hands,
    notes: Notes,
    now: u64,
    at: Spot,
    said: Vec<String>,
}

impl Desk {
    fn new(front: &str) -> Desk {
        Desk { on: Screen { front: front.into(), ..Screen::default() }, hands: Hands::new(500), notes: Notes::default(), now: 0, at: (900, 900), said: vec![] }
    }

    /// Puts a thing on the screen, and says which one it is.
    fn put(&mut self, app: &str, window: i64, kind: &'static str, name: &str, rect: [i32; 4]) -> u64 {
        let id = 100 + self.on.things.len() as u64 + self.now * 1_000;
        let types = matches!(kind, "field" | "text area");
        self.on.things.push(Seen { id, thing: Thing { app: app.into(), window, name: name.into(), kind, rect, types, ..Thing::default() }, away: false });
        if types {
            self.on.texts.insert(id, String::new());
        }
        id
    }
    fn that(&mut self, id: u64, change: impl FnOnce(&mut Seen)) -> u64 {
        change(self.on.things.iter_mut().find(|t| t.id == id).unwrap());
        id
    }
    /// A menu with lines under each other. The ones with an arrow open another menu.
    fn menu(&mut self, app: &str, window: i64, at: Spot, lines: &[&str]) {
        for (i, l) in lines.iter().enumerate() {
            let id = self.put(app, window, "menu item", l.trim_end_matches(" >"), [at.0, at.1 + 24 * i as i32, 220, 24]);
            self.that(id, |s| s.thing.opens = l.ends_with(" >"));
        }
    }
    fn bar(&mut self, app: &str, window: i64, names: &[&str]) {
        for (i, n) in names.iter().enumerate() {
            let id = self.put(app, window, "menu item", n, [100 + 60 * i as i32, 40, 56, 22]);
            self.that(id, |s| s.thing.opens = true);
        }
    }
    fn close(&mut self, window: i64) {
        self.on.things.retain(|t| t.thing.window != window);
    }

    fn acts(&mut self, acts: &[Act]) {
        let did = self.hands.tick(self.now, self.at, acts, &mut self.on);
        self.hear(did);
    }
    fn hear(&mut self, did: impl IntoIterator<Item = Did>) {
        for d in did {
            match self.notes.hear(d, self.now) {
                Heard::Noted(what) => self.said.push(what),
                Heard::Not(why) => self.said.push(why.into()),
                Heard::Nothing | Heard::Full => {}
            }
        }
    }
    fn wait(&mut self, ms: u64) {
        for _ in 0..ms / 20 {
            self.now += 20;
            self.acts(&[]);
        }
    }
    fn spot(&self, name: &str) -> Spot {
        let s = self.on.things.iter().rev().find(|t| t.thing.name == name).unwrap_or_else(|| panic!("there is no {name}"));
        (s.thing.rect[0] + s.thing.rect[2] / 2, s.thing.rect[1] + s.thing.rect[3] / 2)
    }
    /// The pointer goes there and rests, as a hand does.
    fn go(&mut self, name: &str) {
        let (to, from) = (self.spot(name), self.at);
        for i in 1..=4 {
            self.now += 20;
            self.at = (from.0 + (to.0 - from.0) * i / 4, from.1 + (to.1 - from.1) * i / 4);
            self.acts(&[]);
        }
        self.wait(200);
    }
    fn down(&mut self) {
        self.now += 10;
        self.acts(&[Act::Down { at: self.at, right: false }]);
    }
    fn up(&mut self) {
        self.now += 70;
        self.acts(&[Act::Up { at: self.at, right: false }]);
    }
    fn click(&mut self, name: &str) {
        self.go(name);
        self.down();
        self.up();
    }
    fn right_click(&mut self, name: &str) {
        self.go(name);
        self.acts(&[Act::Down { at: self.at, right: true }]);
        self.now += 70;
        self.acts(&[Act::Up { at: self.at, right: true }]);
    }
    fn focus(&mut self, id: Option<u64>) {
        self.on.focus = id.and_then(|id| self.on.things.iter().find(|t| t.id == id).cloned());
    }
    /// Lens hears of a letter before the app has it.
    fn types(&mut self, text: &str) {
        let id = self.on.focus.as_ref().map_or(0, |f| f.id);
        for c in text.chars() {
            self.now += 110;
            let act = if c == ' ' { Act::Key(Chord { ctrl: false, alt: false, shift: false, vk: SPACE }) } else { Act::Letter };
            self.acts(&[act]);
            if let Some(t) = self.on.texts.get_mut(&id) {
                t.push(c);
            }
            self.now += 30;
            self.acts(&[]);
        }
    }
    fn key(&mut self, k: &str) {
        self.now += 150;
        self.acts(&[Act::Key(keys::parse(k).unwrap())]);
    }
    fn done(mut self) -> Vec<String> {
        let last = self.hands.finish(self.now, &mut self.on);
        self.hear(last);
        self.notes.finish(self.now).0
    }
}

#[test]
fn a_line_in_a_menu() {
    let mut d = Desk::new("Notepad");
    d.bar("Notepad", 1, &["File", "Edit", "Format"]);
    d.click("Format");
    d.menu("Notepad", 2, (220, 62), &["Word Wrap", "Font..."]);
    d.on.ticks.insert("Word Wrap".into(), false);
    d.click("Word Wrap");
    // The menu is gone at once, and the line has its tick a moment later.
    d.close(2);
    d.on.ticks.insert("Word Wrap".into(), true);
    assert_eq!(d.said, ["Clicked \"Format\"", "Clicked \"Word Wrap\""]);
    d.wait(400);
    assert_eq!(d.said.last().unwrap(), "Turned on \"Word Wrap\"");
    // Again: it has its tick, so this turns it off.
    d.click("Format");
    d.menu("Notepad", 2, (220, 62), &["Word Wrap", "Font..."]);
    d.click("Word Wrap");
    d.close(2);
    d.on.ticks.insert("Word Wrap".into(), false);
    d.wait(400);
    assert_eq!(d.done(), ["go to Notepad", "click \"Format\" in Notepad, then turn on \"Word Wrap\"", "click \"Format\" in Notepad, then turn off \"Word Wrap\""]);
}

#[test]
fn along_a_menu_bar_and_into_a_menu_in_a_menu() {
    let mut d = Desk::new("Notepad");
    d.bar("Notepad", 1, &["File", "Edit", "Format"]);
    d.click("File");
    d.menu("Notepad", 2, (100, 62), &["New", "Open..."]);
    // The pointer goes over Edit, and that is the menu that is open then.
    d.go("Edit");
    d.close(2);
    d.menu("Notepad", 3, (160, 62), &["Undo", "Time/Date"]);
    d.click("Time/Date");
    d.close(3);
    assert_eq!(d.notes.sentences(), ["go to Notepad", "click \"Edit\" in Notepad, then click \"Time/Date\""]);
    // One that opens when the pointer rests on it, past another one that does.
    d.click("File");
    d.menu("Notepad", 4, (100, 62), &["New >", "Open recent >", "Save"]);
    d.go("Open recent");
    d.menu("Notepad", 5, (330, 86), &["Trip.txt"]);
    d.go("New");
    d.close(5);
    d.menu("Notepad", 6, (330, 62), &["Tab", "Window"]);
    d.click("Window");
    assert_eq!(d.done().last().unwrap(), "click \"File\" in Notepad, then click \"New\", then click \"Window\"");
    // Past one that opens, and then not into it.
    let mut d = Desk::new("Notepad");
    d.bar("Notepad", 1, &["File"]);
    d.click("File");
    d.menu("Notepad", 4, (100, 62), &["New >", "Open recent >", "Save"]);
    d.go("Open recent");
    d.click("Save");
    assert_eq!(d.done(), ["go to Notepad", "click \"File\" in Notepad, then click \"Save\""]);
}

#[test]
fn held_down_on_a_menu_and_let_go_on_a_line() {
    let mut d = Desk::new("Notepad");
    d.bar("Notepad", 1, &["File"]);
    d.go("File");
    d.down();
    d.menu("Notepad", 2, (100, 62), &["New", "Save"]);
    d.go("Save");
    d.up();
    assert_eq!(d.done(), ["go to Notepad", "click \"File\" in Notepad, then click \"Save\""]);
    // The same on a page marks words, and that is no step.
    let mut d = Desk::new("Notepad");
    d.put("Notepad", 1, "text area", "Text Editor", [0, 100, 800, 600]);
    d.put("Notepad", 1, "button", "Go", [900, 100, 80, 30]);
    d.go("Text Editor");
    d.down();
    d.at = (d.at.0 + 90, d.at.1);
    d.up();
    // And so is a button they thought better of.
    d.go("Go");
    d.down();
    d.go("Text Editor");
    d.up();
    assert_eq!((d.said, d.notes.sentences()), (vec![notes::DRAGGED.to_string()], vec![]));
}

#[test]
fn a_form() {
    let mut d = Desk::new("Edge");
    let name = d.put("Edge", 1, "field", "Name", [100, 100, 200, 30]);
    let mail = d.put("Edge", 1, "field", "Mail", [100, 150, 200, 30]);
    d.put("Edge", 1, "button", "Send it", [100, 200, 80, 30]);
    d.on.texts.insert(name, "Bob".into());
    d.click("Name");
    d.focus(Some(name));
    d.wait(200);
    // They mark what is there and type over it.
    d.key("ctrl+a");
    d.on.texts.insert(name, String::new());
    d.types("Ada");
    d.key("tab");
    d.focus(Some(mail));
    d.types("ada @example");
    d.click("Send it");
    assert_eq!(d.said, ["Filled in \"Name\" with \"Ada\"", "Filled in \"Mail\" with \"ada @example\"", "Clicked \"Send it\""]);
    assert_eq!(d.done(), ["go to Edge", "fill in \"Name\" with \"Ada\" in Edge", "fill in \"Mail\" with \"ada @example\" in Edge", "click \"Send it\" in Edge"]);
}

#[test]
fn what_is_typed_is_read_before_it_is_gone() {
    // A chat sends with Enter, and is empty again at once.
    let mut d = Desk::new("Teams");
    let chat = d.put("Teams", 1, "field", "Type a message", [100, 700, 600, 40]);
    d.click("Type a message");
    d.focus(Some(chat));
    d.types("Good morning");
    d.key("enter");
    d.on.texts.insert(chat, String::new());
    d.wait(300);
    d.types("all");
    // This time it is gone before Lens looks: what it saw last is what they typed.
    d.on.texts.insert(chat, String::new());
    d.key("enter");
    d.wait(300);
    assert_eq!(d.done(), ["go to Teams", "fill in \"Type a message\" with \"Good morning\" in Teams, then press Enter", "fill in \"Type a message\" with \"all\" in Teams, then press Enter"]);
    // And here the last letters were never seen. Half a word is worse than none.
    let mut d = Desk::new("Teams");
    let chat = d.put("Teams", 1, "field", "Type a message", [100, 700, 600, 40]);
    d.click("Type a message");
    d.focus(Some(chat));
    d.types("Go");
    d.acts(&[Act::Letter, Act::Letter]);
    d.on.texts.insert(chat, String::new());
    d.key("enter");
    assert_eq!(d.said, [notes::MISSED, "Pressed Enter"]);
}

#[test]
fn what_is_pasted_is_a_key_and_not_text() {
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    d.click("Page 1");
    d.focus(Some(page));
    d.wait(200);
    d.key("ctrl+v");
    d.on.texts.insert(page, "From the clipboard. ".into());
    d.wait(300);
    d.types("And mine");
    d.key("ctrl+s");
    // More typing after it was saved is another step.
    d.types(" too");
    assert_eq!(d.done(), ["go to Word", "press Ctrl+V in Word", "type \"And mine\" into \"Page 1\" in Word, then press Ctrl+S", "type \" too\" into \"Page 1\" in Word"]);
}

#[test]
fn moving_about_in_a_text_is_no_step() {
    let mut d = Desk::new("Notepad");
    let page = d.put("Notepad", 1, "text area", "Text Editor", [100, 100, 600, 800]);
    d.on.texts.insert(page, "Dear , hello".into());
    d.click("Text Editor");
    d.focus(Some(page));
    d.wait(100);
    for k in ["home", "ctrl+right", "left", "down", "pageup"] {
        d.key(k);
    }
    d.now += 100;
    d.acts(&[Act::Letter, Act::Letter, Act::Letter]);
    d.on.texts.insert(page, "Dear Ada, hello".into());
    d.wait(300);
    // Another spot in the same text: they are still writing.
    d.at = (d.at.0 + 40, d.at.1 + 40);
    d.down();
    d.up();
    assert_eq!(d.done(), ["go to Notepad", "type \"Ada\" in Notepad"]);
}

/// Not once does Lens ask what is in a field like that, and nothing of it is said.
#[test]
fn a_password_is_never_read() {
    let mut d = Desk::new("Edge");
    let user = d.put("Edge", 1, "field", "User name", [100, 100, 200, 30]);
    let pass = d.put("Edge", 1, "field", "Password", [100, 150, 200, 30]);
    let pin = d.put("Edge", 1, "field", "PIN", [100, 200, 200, 30]);
    d.that(pass, |s| s.thing.password = true);
    d.put("Edge", 1, "button", "Go on", [100, 250, 80, 30]);
    d.click("User name");
    d.focus(Some(user));
    d.types("ada");
    d.key("tab");
    d.focus(Some(pass));
    d.types("hunter 2");
    d.click("PIN");
    d.focus(Some(pin));
    d.types("1234");
    d.click("Go on");
    assert_eq!(d.said, ["Filled in \"User name\" with \"ada\"", notes::PASSWORD, "Clicked \"Go on\""]);
    assert_eq!(d.on.read.iter().filter(|id| **id == pass || **id == pin).count(), 0);
    assert!(!format!("{:?}{:?}", d.hands, d.notes).contains("hunter"));
    assert_eq!(d.done(), ["go to Edge", "fill in \"User name\" with \"ada\" in Edge", "click \"Go on\" in Edge"]);
}

/// The first look at an app can take so long that they are done with a whole form by then. Everything they did waits in
/// line, and the app shows only how it all ended.
#[test]
fn hands_that_are_quicker_than_lens() {
    let mut d = Desk::new("Try");
    let user = d.put("Try", 1, "field", "User name", [100, 100, 200, 30]);
    let pass = d.put("Try", 1, "field", "Password", [100, 150, 200, 30]);
    d.that(pass, |s| s.thing.password = true);
    let keep = d.put("Try", 1, "tick box", "Keep me signed in", [100, 200, 200, 20]);
    let go = d.put("Try", 1, "button", "Go on", [100, 250, 80, 30]);
    let at = |d: &Desk, name: &str| [false, true].map(|up| if up { Act::Up { at: d.spot(name), right: false } } else { Act::Down { at: d.spot(name), right: false } });
    let mut acts = at(&d, "User name").to_vec();
    acts.extend([Act::Letter; 3]);
    acts.extend(at(&d, "Password"));
    acts.extend([Act::Letter; 8]);
    acts.extend(at(&d, "Keep me signed in"));
    acts.extend(at(&d, "Go on"));
    d.on.meanwhile.push((user, "Ada"));
    d.that(keep, |s| s.thing.on = Some(true));
    d.focus(Some(go));
    d.now += 20;
    d.acts(&acts);
    assert_eq!(d.said, ["Filled in \"User name\" with \"Ada\"", notes::PASSWORD, "Turned off \"Keep me signed in\"", "Clicked \"Go on\""], "so it looks at first");
    d.wait(1_500);
    assert_eq!(d.said.last().unwrap(), "Turned on \"Keep me signed in\"", "it is on, so that is what they did");
    assert_eq!(d.on.read.iter().filter(|id| **id == pass).count(), 0);
    assert_eq!(d.done(), ["go to Try", "fill in \"User name\" with \"Ada\" in Try", "turn on \"Keep me signed in\" in Try", "click \"Go on\" in Try"]);
    // A page that had words in it already: what of them is new nobody can say.
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    let mut acts = at(&d, "Page 1").to_vec();
    acts.extend([Act::Letter; 3]);
    d.on.meanwhile.push((page, "Dear Ada"));
    d.now += 20;
    d.acts(&acts);
    d.focus(Some(page));
    d.key("ctrl+s");
    d.types(" and all");
    assert_eq!(d.said, [notes::MISSED, "Pressed Ctrl+S"]);
    assert_eq!(d.done(), ["go to Word", "press Ctrl+S in Word", "type \" and all\" into \"Page 1\" in Word"], "from there on it is known");
    // As many letters more as they typed: Lens was there in time after all.
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    d.on.texts.insert(page, "Dear ".into());
    let mut acts = at(&d, "Page 1").to_vec();
    acts.extend([Act::Letter; 3]);
    d.now += 20;
    d.acts(&acts);
    d.focus(Some(page));
    d.on.texts.insert(page, "Dear Ada".into());
    d.key("ctrl+s");
    assert_eq!(d.done(), ["go to Word", "type \"Ada\" into \"Page 1\" in Word, then press Ctrl+S"]);
}

/// What is on after the press says what the press was for, however long the app takes and whatever they do meanwhile.
#[test]
fn a_box_to_tick() {
    let mut d = Desk::new("Word");
    let bold = d.put("Word", 1, "tick box", "Bold", [100, 100, 80, 30]);
    d.that(bold, |s| s.thing.on = Some(false));
    d.click("Bold");
    assert_eq!(d.said, ["Turned on \"Bold\""]);
    // A slow app: only now it is on.
    d.wait(600);
    d.that(bold, |s| s.thing.on = Some(true));
    d.wait(3_000);
    assert_eq!(d.said.len(), 1, "that was said already");
    // Twice, one right after the other: it is what it was.
    d.click("Bold");
    d.that(bold, |s| s.thing.on = Some(false));
    d.wait(300);
    d.now += 600;
    d.click("Bold");
    d.that(bold, |s| s.thing.on = Some(true));
    d.wait(1_500);
    assert_eq!(d.said, ["Turned on \"Bold\"", "Turned off \"Bold\"", "Turned on \"Bold\""]);
    // Done, and Lens hadn't looked again yet.
    let mut d = Desk::new("Word");
    let bold = d.put("Word", 1, "tick box", "Bold", [100, 100, 80, 30]);
    d.that(bold, |s| s.thing.on = Some(true));
    d.click("Bold");
    assert_eq!(d.done(), ["go to Word", "turn on \"Bold\" in Word"]);
}

#[test]
fn a_window_that_lens_stays_out_of() {
    let mut d = Desk::new("");
    let vault = d.put("", 1, "button", "", [100, 100, 80, 30]);
    d.that(vault, |s| s.away = true);
    d.at = (140, 115);
    d.wait(300);
    d.down();
    d.up();
    d.focus(Some(vault));
    d.wait(300);
    d.types("secret words");
    d.key("ctrl+c");
    assert_eq!((d.said.as_slice(), d.on.windows, d.on.read.len()), ([notes::AWAY.to_string()].as_slice(), 0, 0), "said once, and nothing is read");
    assert!(d.done().is_empty());
}

#[test]
fn lens_itself_is_no_part_of_it() {
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    d.put("", 9, "button", "Lens's bar", [700, 0, 500, 40]);
    d.click("Page 1");
    d.focus(Some(page));
    d.types("Hello");
    d.click("Lens's bar");
    d.focus(None);
    d.on.front = String::new();
    d.types("done");
    assert_eq!(d.said, ["Typed \"Hello\" into \"Page 1\""], "and nothing of what they say to Lens");
    assert_eq!(d.done(), ["go to Word", "type \"Hello\" into \"Page 1\" in Word"]);
    // Said aloud, with the keyboard still in the text: what they had typed counts.
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    d.click("Page 1");
    d.focus(Some(page));
    d.types("Hello");
    assert!(d.said.is_empty());
    assert_eq!(d.done(), ["go to Word", "type \"Hello\" into \"Page 1\" in Word"]);
}

#[test]
fn an_app_that_they_bring_up() {
    let mut d = Desk::new("Word");
    d.put("Word", 1, "button", "Copy", [100, 100, 80, 30]);
    d.put("", 8, "button", "Outlook on the Dock", [500, 1000, 60, 60]);
    d.click("Copy");
    d.click("Outlook on the Dock");
    d.on.front = String::new();
    d.wait(300);
    // It takes its time to open.
    d.now += 9_000;
    d.on.front = "Outlook".into();
    d.wait(100);
    d.now += 200;
    d.acts(&[Act::Switch]);
    d.on.front = "Edge".into();
    d.wait(100);
    // This one came by itself.
    d.on.front = "Teams".into();
    d.wait(100);
    assert_eq!(d.done(), ["go to Word", "click \"Copy\" in Word", "go to Edge"], "the last one they brought up, and only looked at");
    let mut d = Desk::new("Word");
    d.put("", 8, "button", "Outlook on the Dock", [500, 1000, 60, 60]);
    let new = d.put("Outlook", 2, "button", "New mail", [100, 100, 80, 30]);
    d.click("Outlook on the Dock");
    d.on.front = "Outlook".into();
    d.click("New mail");
    d.focus(Some(new));
    assert_eq!(d.done(), ["go to Outlook", "click \"New mail\" in Outlook"]);
}

#[test]
fn a_quick_press_two_of_them_and_one_of_several() {
    let mut d = Desk::new("File Explorer");
    for i in 0..3 {
        d.put("File Explorer", 1, "item", "Report", [100, 100 + 30 * i, 300, 28]);
        d.put("File Explorer", 1, "button", "Open", [420, 100 + 30 * i, 60, 28]);
    }
    // No time to rest on it before.
    d.at = (450, 145);
    d.now += 5;
    d.acts(&[Act::Down { at: d.at, right: false }]);
    d.up();
    assert_eq!(d.notes.sentences(), ["go to File Explorer", "click the second \"Open\" in File Explorer"]);
    d.wait(1_000);
    d.click("Report");
    d.now += 90;
    d.down();
    d.up();
    assert_eq!(d.notes.sentences()[2..], ["double-click the third \"Report\" in File Explorer"]);
    // A third press soon after is a press.
    d.now += 90;
    d.down();
    d.up();
    assert_eq!(d.said, ["Clicked the second \"Open\"", "Clicked the third \"Report\"", "Double-clicked the third \"Report\"", "Clicked the third \"Report\""]);
}

#[test]
fn a_menu_from_the_right_button() {
    let mut d = Desk::new("File Explorer");
    d.put("File Explorer", 1, "item", "Trip notes", [100, 100, 300, 28]);
    d.right_click("Trip notes");
    d.menu("File Explorer", 2, (260, 120), &["Open", "Send to >", "Rename"]);
    d.go("Send to");
    d.menu("File Explorer", 3, (490, 144), &["Desktop"]);
    d.click("Desktop");
    assert_eq!(d.done(), ["go to File Explorer", "right-click \"Trip notes\" in File Explorer, then click \"Send to\", then click \"Desktop\""]);
}

#[test]
fn enter_and_space_on_a_button_press_it() {
    let mut d = Desk::new("Word");
    let ok = d.put("Word", 1, "button", "OK", [100, 100, 80, 30]);
    let bold = d.put("Word", 1, "tick box", "Bold", [100, 150, 80, 30]);
    d.that(bold, |s| s.thing.on = Some(false));
    let row = d.put("Word", 1, "item", "Trip notes", [100, 200, 80, 30]);
    d.focus(Some(bold));
    d.wait(300);
    d.key("space");
    d.that(bold, |s| s.thing.on = Some(true));
    d.key("tab");
    d.focus(Some(ok));
    d.wait(300);
    d.key("enter");
    d.focus(Some(row));
    d.wait(300);
    d.key("enter");
    assert_eq!(d.done(), ["go to Word", "turn on \"Bold\" in Word", "click \"OK\" in Word", "press Enter in Word"], "and Tab only led there");
}

#[test]
fn a_long_text_and_a_letter_that_is_a_key() {
    let mut d = Desk::new("Word");
    let page = d.put("Word", 1, "text area", "Page 1", [100, 100, 600, 800]);
    d.on.texts.insert(page, "word ".repeat(2_000));
    d.click("Page 1");
    d.focus(Some(page));
    d.types("Hello");
    d.key("ctrl+s");
    let row = d.put("Gmail", 2, "row", "Trip notes", [100, 100, 600, 30]);
    d.focus(Some(row));
    d.wait(300);
    d.types("j");
    assert_eq!(d.said, [notes::LONG, "Pressed Ctrl+S", notes::LETTER]);
}

#[test]
fn something_may_have_gone_by_unheard() {
    let mut d = Desk::new("Word");
    d.put("Word", 1, "button", "OK", [100, 100, 80, 30]);
    d.go("OK");
    d.down();
    d.acts(&[Act::Gap]);
    d.up();
    assert!(d.done().is_empty(), "a button that Lens didn't see come up counts for nothing");
}

/// It reads a window when they come to a thing, and not again and again.
#[test]
fn it_looks_no_more_than_it_has_to() {
    let mut d = Desk::new("Word");
    d.put("Word", 1, "button", "OK", [100, 100, 80, 30]);
    d.go("OK");
    d.wait(5_000);
    d.down();
    d.up();
    assert_eq!((d.on.windows, d.on.read.len()), (1, 0));
    d.wait(5_000);
    assert_eq!(d.on.windows, 2, "once more after it was pressed, for the next time");
}

#[test]
fn letters_stay_letters() {
    let act = |vk: u32, held: [bool; 4]| act_of(vk, held, false);
    let none = [false; 4];
    let (ctrl, alt, shift, win) = ([true, false, false, false], [false, true, false, false], [false, false, true, false], [false, false, false, true]);
    // Every key that writes something says the same: a letter.
    for vk in (0x30..=0x39).chain(0x41..=0x5A).chain(0x60..=0x6F).chain(0xBA..=0xC0).chain(0xDB..=0xDF).chain([0xE2, 0xE5, 0xE7]) {
        assert_eq!(act(vk, none), Some(Act::Letter), "{vk:#x}");
        assert_eq!(act(vk, shift), Some(Act::Letter), "{vk:#x}");
        assert_eq!(act_of(vk, [true, true, false, false], true), Some(Act::Letter), "AltGr writes signs");
        assert_eq!(act_of(vk, [false, true, false, false], true), Some(Act::Letter));
    }
    assert_eq!(act(0x53, ctrl), Some(Act::Key(keys::parse("ctrl+s").unwrap())));
    assert_eq!(act(0x46, alt), Some(Act::Key(keys::parse("alt+f").unwrap())));
    for (vk, k) in [(0x0D, "enter"), (0x1B, "esc"), (0x09, "tab"), (0x20, "space"), (0x08, "backspace"), (0x2E, "delete"), (0x74, "f5"), (0x28, "down")] {
        assert_eq!(act(vk, none), Some(Act::Key(keys::parse(k).unwrap())), "{k}");
    }
    // Another app may come up.
    for a in [act(0x5B, none), act(0x45, win), act(0x09, alt), act(0x1B, alt)] {
        assert_eq!(a, Some(Act::Switch));
    }
    for vk in [0x10, 0x11, 0x12, 0x14, 0x2C, 0x5D, 0x90, 0xA0, 0xA5, 0xAD, 0xAF, 0xB3] {
        assert_eq!(act(vk, none), None, "{vk:#x}");
    }
}
