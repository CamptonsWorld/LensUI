//! Several things asked in one sentence: "mute Spotify, hide the Dock and open Notepad". Pure and
//! unit-tested. Lens search, Buddy, routines and Lens Voice all read a sentence through it.
//!
//! Every part has to be something Lens can do on its own, so "search for salt and pepper" and an app
//! called Command & Conquer stay one thing. "Turn off Wi-Fi and Bluetooth" says the verb once: a part
//! that is no command by itself is read again with the words the part before it started with.

use super::intent::{self, RawIntent};
use super::tools::ToolHost;
use serde_json::Value;
use std::cell::RefCell;
use std::collections::HashMap;

/// The most things one sentence may ask for.
const MOST: usize = 6;
/// A sentence with more joins than this is a list or a paragraph, not a row of commands.
const PIECES: usize = 10;
/// Lens is guessing below this, and a guess is no reason to take a sentence apart.
const SURE: f32 = 0.8;

const JOINS: [&str; 10] = [", and then ", " and then ", ", then ", ", and ", " and also ", " after that ", " then ", " and ", "; ", ", "];

/// What is known of a part once it is read.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Every word of it was understood: "hide the Dock".
    Whole,
    /// It is about something by name: "open Notepad". `known`: there is an app, a folder or a website
    /// of that name.
    Named { known: bool },
    /// Several steps in another app, read one by one: "type hello and press enter".
    Row,
    /// It ends in words of the person's own, such as a note or a web search. What follows belongs to
    /// them, so only the last part can be one.
    Words,
}

/// How a command goes into a sentence with others. `None`: it answers rather than does ("2 + 2"), or
/// Lens is only guessing.
pub fn kind(said: &str, i: &RawIntent, known: &dyn Fn(&str) -> bool) -> Option<Kind> {
    // "Shut down the PC when the download is done" holds both halves already.
    if i.confidence < SURE || matches!(i.action, "calculate" | "convert" | "when_do" | "when_ask") {
        return None;
    }
    // "Tell me when the download is done and open the folder" isn't about opening it now.
    let own = matches!(i.action, "create_note" | "web_search" | "search_files" | "make_backdrop" | "tell_when");
    // "remind me at 5 to call mum" ends in the label. "remind me to call mum at 5" is over at the 5.
    if own || i.arg_str("label").is_some_and(|l| !l.is_empty() && intent::normalize(said).ends_with(l)) {
        return Some(Kind::Words);
    }
    Some(match i.arg_str("name").filter(|n| *n != "focused") {
        Some(n) => Kind::Named { known: known(n) },
        None => Kind::Whole,
    })
}

/// Whether Lens may have heard only part of a sentence: it joins things ("dark mode and tell me a
/// joke"), and one command was found in it.
pub fn half_read(said: &str, i: &RawIntent, known: &dyn Fn(&str) -> bool) -> bool {
    let said = intent::bare(said);
    // An alarm takes every word or isn't one: "remind me to buy milk and eggs at 5".
    i.action != "set_alarm" && pieces(said).len() > 1 && matches!(kind(said, i, known), Some(Kind::Whole | Kind::Named { known: false }))
}

/// `Mute Spotify, then hide the Dock`, from what each part does.
pub fn words<'a>(parts: impl IntoIterator<Item = &'a str>) -> String {
    let mut out = String::new();
    for p in parts {
        if out.is_empty() {
            out.push_str(p);
            continue;
        }
        out.push_str(", then ");
        let mut c = p.chars();
        out.extend(c.next().map(|f| f.to_ascii_lowercase()));
        out.push_str(c.as_str());
    }
    out
}

/// The things a sentence asks for, in the order they were said. `None`: it asks for one, or not all
/// of it is something Lens can do. `read` says what one part is, on its own.
pub fn split<T: Clone>(text: &str, read: &dyn Fn(&str) -> Option<(T, Kind)>) -> Option<Vec<T>> {
    let text = intent::bare(text);
    if text.len() > 400 || text.contains('\n') {
        return None;
    }
    let at = pieces(text);
    if at.len() < 2 || at.len() > PIECES {
        return None;
    }
    let s = Splitter { text, at, read, seen: RefCell::default() };
    // An app, a folder or a website of that very name.
    if matches!(s.part(text), Some((_, Kind::Named { known: true }))) {
        return None;
    }
    let parts = s.rest(0, None, MOST)?;
    (parts.len() > 1).then_some(parts)
}

/// Where the pieces between joins start and end. What is in quotes is left whole.
fn pieces(text: &str) -> Vec<(usize, usize)> {
    let low = text.to_ascii_lowercase();
    let (mut out, mut start, mut skip, mut quoted) = (Vec::new(), 0, 0, false);
    for (i, c) in text.char_indices() {
        if matches!(c, '"' | '“' | '”') {
            quoted = !quoted;
        }
        if quoted || i < skip {
            continue;
        }
        if let Some(join) = JOINS.iter().find(|j| low[i..].starts_with(**j)) {
            out.push((start, i));
            // The space at the end of one join can start the next: "hide the Dock, and then mute".
            start = i + join.len();
            skip = start;
        }
    }
    out.push((start, text.len()));
    out.retain(|(a, b)| !text[*a..*b].trim().is_empty());
    out
}

struct Splitter<'a, T> {
    text: &'a str,
    at: Vec<(usize, usize)>,
    read: &'a dyn Fn(&str) -> Option<(T, Kind)>,
    seen: RefCell<HashMap<String, Option<(T, Kind)>>>,
}

impl<T: Clone> Splitter<'_, T> {
    fn part(&self, said: &str) -> Option<(T, Kind)> {
        if let Some(known) = self.seen.borrow().get(said) {
            return known.clone();
        }
        let got = (self.read)(said);
        self.seen.borrow_mut().insert(said.to_string(), got.clone());
        got
    }

    /// The parts from piece `i` on. `before` is the part just before, as it was read.
    fn rest(&self, i: usize, before: Option<&str>, left: usize) -> Option<Vec<T>> {
        if i == self.at.len() {
            return Some(Vec::new());
        }
        if left == 0 {
            return None;
        }
        for end in i + 1..=self.at.len() {
            let own = self.text[self.at[i].0..self.at[end - 1].1].trim();
            for (n, said) in std::iter::once(own.to_string()).chain(before.iter().flat_map(|b| verbs(b)).map(|v| format!("{v} {own}"))).enumerate() {
                let Some((what, kind)) = self.part(&said) else { continue };
                let fits = match kind {
                    Kind::Words => n == 0 && end == self.at.len(),
                    // With a verb it never had, or a join inside, it has to be a name Lens knows.
                    Kind::Named { known } => known || (n == 0 && end == i + 1),
                    // "Click Save and Close" names one button.
                    Kind::Row => n == 0,
                    Kind::Whole => end == i + 1,
                };
                if !fits {
                    continue;
                }
                if let Some(rest) = self.rest(end, Some(&said), left - 1) {
                    return Some(std::iter::once(what).chain(rest).collect());
                }
            }
        }
        None
    }
}

/// The words a command starts with that the next one may have left out: "turn off", then "turn".
fn verbs(said: &str) -> Vec<String> {
    let said = intent::bare(said);
    let words: Vec<&str> = said.split_whitespace().collect();
    [2, 1].into_iter().filter(|n| words.len() > *n).map(|n| words[..n].join(" ")).collect()
}

/// Whether a tool acts on whichever window is in front.
pub fn acts_in_front(tool: &str, args: &Value) -> bool {
    matches!(tool, "snap_window" | "move_window") || args.get("name").and_then(Value::as_str) == Some("focused")
}

/// An app about to be opened or switched to, and the window in front before that.
pub struct Opening {
    app: String,
    was: Option<i64>,
}

/// Keeps commands done in a row in the right window. What comes after "open Notepad" waits until
/// Notepad is in front, and is left out if it never comes: nothing may land in the app that was
/// there before.
pub struct Row<'a> {
    host: &'a dyn ToolHost,
    coming: Option<(Opening, bool)>,
    missing: Option<String>,
    /// The last thing was done in an app, or opened one: what comes next may be about something that is still opening.
    pub acted: bool,
    /// Something in an app didn't work, and what comes after it there counts on it.
    broke: bool,
    /// Why has been said, for all of them.
    said: bool,
}

impl<'a> Row<'a> {
    pub fn new(host: &'a dyn ToolHost) -> Self {
        Row { host, coming: None, missing: None, acted: false, broke: false, said: false }
    }

    /// Waits for the app the command before opened. False: there was none to wait for.
    pub fn settle(&mut self) -> bool {
        let Some((o, opened)) = self.coming.take() else { return false };
        self.missing = (!self.host.wait_for_app(&o.app, opened, o.was)).then_some(o.app);
        true
    }

    /// Why a command for the window in front has to be left out, said once: nothing for the ones after it. `more`: how many of
    /// those there are, up to the next app that is opened (`true`) or to the end.
    pub fn left_out(&mut self, what: &str, more: impl Fn(bool) -> usize) -> Option<String> {
        if !self.broke && self.missing.is_none() {
            return None;
        }
        if std::mem::replace(&mut self.said, true) {
            return Some(String::new());
        }
        let more = more(!self.broke);
        let what = match more {
            0 => format!("\"{what}\""),
            1 => format!("\"{what}\" and the step after it"),
            n => format!("\"{what}\" and the {n} steps after it"),
        };
        let why = match &self.missing {
            Some(app) if !self.broke => format!("{} isn't in front", intent::title_case(app)),
            _ => format!("the step before {} didn't work", if more == 0 { "it" } else { "them" }),
        };
        Some(format!("Lens left out {what}, because {why}."))
    }

    /// Something was done in an app, or that didn't work.
    pub fn did(&mut self, ok: bool) {
        self.acted = ok;
        self.broke |= !ok;
    }

    /// Call it just before a tool runs, and [`Row::went`] with how that went.
    pub fn opening(&self, tool: &str, args: &Value) -> Option<Opening> {
        let app = args.get("name").and_then(Value::as_str).filter(|_| matches!(tool, "launch_app" | "focus_app"))?;
        Some(Opening { app: app.into(), was: self.host.front_window() })
    }

    pub fn went(&mut self, o: Option<Opening>, ok: bool, message: &str) {
        let Some(o) = o else { return };
        (self.acted, self.said) = (ok, self.broke && self.said);
        self.missing = (!ok).then(|| o.app.clone());
        self.coming = ok.then(|| (o, message.starts_with("Opened")));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const APPS: &[&str] = &["spotify", "notepad", "chrome", "discord", "excel", "word", "command and conquer", "downloads", "youtube"];

    fn parts(text: &str) -> Vec<String> {
        let known = |n: &str| APPS.contains(&n);
        let read = |said: &str| {
            let i = intent::parse(said)?;
            let k = kind(said, &i, &known)?;
            Some((format!("{}{}", i.action, i.arg_str("name").map(|n| format!(":{n}")).unwrap_or_default()), k))
        };
        split(text, &read).unwrap_or_default()
    }

    #[test]
    fn several_things_in_one_sentence() {
        for (said, does) in [
            ("mute Spotify and hide the Dock", "app_volume:spotify change_setting"),
            ("Mute Spotify, hide the Dock, and open Notepad.", "app_volume:spotify change_setting open_app:notepad"),
            ("Hey Lens, could you please hide the Dock and then lock the PC?", "change_setting lock_screen"),
            ("open Notepad then set a timer for 10 minutes", "open_app:notepad start_timer"),
            ("volume 40 and brightness 60", "set_volume set_brightness"),
            ("dark mode; night light on; do not disturb", "set_color_mode set_night_light set_dnd"),
            ("pause the music, take a screenshot and close Excel", "control_music take_screenshot close_app:excel"),
            // Its own words come last.
            ("hide the Dock and search the web for salt and pepper", "change_setting web_search"),
            ("mute Spotify and take a note buy milk, eggs and bread", "app_volume:spotify create_note"),
            ("remind me to call mum at 5pm and hide the Dock", "set_alarm change_setting"),
        ] {
            assert_eq!(parts(said).join(" "), does, "{said}");
        }
    }

    #[test]
    fn the_verb_may_be_said_once() {
        for (said, does) in [
            ("open Spotify and Notepad", "open_app:spotify open_app:notepad"),
            ("mute Spotify, Chrome and Discord", "app_volume:spotify app_volume:chrome app_volume:discord"),
            ("turn off wifi and bluetooth", "set_radio set_radio"),
            ("hide the Dock and the desktop icons", "change_setting desktop_icons"),
            ("open Command and Conquer and Notepad", "open_app:command and conquer open_app:notepad"),
        ] {
            assert_eq!(parts(said).join(" "), does, "{said}");
        }
    }

    #[test]
    fn one_thing_stays_one_thing() {
        for said in [
            "open Command and Conquer",
            "open black and white",
            "open pen and paper",
            "search the web for salt and pepper",
            "search the web for how to mute Spotify and hide the Dock",
            "take a note: hide the Dock, then lock the PC",
            "remind me at 5pm to call mum and close the garage",
            "rock and roll",
            "play some rock and roll",
            "hide the Dock and tell me a joke",
            "tell me a joke and hide the Dock",
            "hide the Dock",
            "close a deal and shake hands",
            "drag and drop",
            "what's 5 plus 3 and 2 plus 2",
            "hide the Dock\nand lock the PC",
        ] {
            assert!(parts(said).is_empty(), "{said}: {:?}", parts(said));
        }
        // More than a sentence holds.
        assert!(parts("mute, mute, mute, mute, mute, mute, mute, mute").is_empty());
    }

    #[test]
    fn half_a_sentence_is_told_from_a_whole_one() {
        let half = |said: &str| half_read(said, &intent::parse(said).unwrap_or_else(|| panic!("not read: {said}")), &|n| APPS.contains(&n));
        assert!(half("open notepad and write a poem about the sea"));
        for said in ["open Command and Conquer", "search the web for salt and pepper", "open Notepad", "Lens, open Paint", "remind me at 5pm to buy milk and eggs", "remind me to buy milk and eggs at 5pm", "remind me to water the plants on mondays, wednesdays and fridays at 9"] {
            assert!(!half(said), "{said}");
        }
    }

    #[test]
    fn said_in_a_row() {
        assert_eq!(words(["Mute Spotify", "Hide the Dock", "Open Notepad"]), "Mute Spotify, then hide the Dock, then open Notepad");
    }
}
