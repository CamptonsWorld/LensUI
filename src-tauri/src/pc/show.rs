//! Showing the person something in an app, and telling them what a thing is
//! (docs/plans/buddy-shows-you.md). Nothing here presses, types or opens anything: what was asked
//! for, which control that is, where it usually is when it doesn't show, what to say about it, and
//! when the person has used it. Pure, and tested here. `point` is the Windows side.

use super::model::{editable, is_content, Elem};
use super::{risk, On};
use crate::ai::said::{fits, left, pattern, Way};
use serde::Deserialize;
use std::sync::OnceLock;

mod does;

// ------------------------------------------------------------------------------- what was asked for

/// What someone asked for.
#[derive(Debug, Clone, PartialEq)]
pub enum Ask {
    /// What the pointer is on.
    This,
    /// Which program the window under it belongs to.
    Whose,
    /// Where the pointer is.
    Pointer,
    Where(Thing),
    /// The keys that do the same.
    Keys(Thing),
    /// The next one of that name.
    Other,
    /// Whatever the pointer rests on, one thing after the other, until they say that it is enough (`pc::pointing`).
    Each,
    /// A step that an AI shows: a control by its number in its last look, or by its name.
    Step { window: Option<String>, view: Option<String>, on: On },
}

impl Ask {
    fn thing(&self) -> Option<&Thing> {
        match self {
            Ask::Where(t) | Ask::Keys(t) => Some(t),
            _ => None,
        }
    }

    /// It may be about anything at all ("how do I print", "show me my calendar"): what Lens does itself, and what its Guide
    /// says, come first.
    pub fn is_loose(&self) -> bool {
        self.thing().is_some_and(|t| t.loose && !t.control && !t.in_app)
    }

    /// It can't be about anything but an app: nobody has to look first whether there is such a thing.
    pub fn is_plain(&self) -> bool {
        match self {
            Ask::This | Ask::Each | Ask::Whose | Ask::Pointer => true,
            Ask::Where(t) => t.control || t.in_app,
            Ask::Keys(t) => t.in_app,
            Ask::Other | Ask::Step { .. } => false,
        }
    }

    /// How sure Lens has to be. Whoever says which app it is in doesn't mean something else by it.
    pub fn need(&self, need: ShowNeed) -> ShowNeed {
        if need == ShowNeed::Exact && self.thing().is_some_and(|t| t.in_app) { ShowNeed::Likely } else { need }
    }

    /// What Lens will do, for a row in search: `Show "Save" in Notepad`.
    pub fn words(&self) -> String {
        let named = |t: &Thing| {
            let app = t.window.as_deref().map(|w| format!(" in {}", crate::win_mcp::clean_text(w, 40))).unwrap_or_default();
            format!("{}{app}", quoted(t.names.last().map_or("", String::as_str)))
        };
        match self {
            Ask::This => "Say what you're pointing at".into(),
            Ask::Each => "Say what things are as you point at them".into(),
            Ask::Whose => "Say whose window this is".into(),
            Ask::Pointer => "Show your pointer".into(),
            Ask::Where(t) => format!("Show {}", named(t)),
            Ask::Keys(t) => format!("Say the keys for {}", named(t)),
            Ask::Other => "Show the next one".into(),
            Ask::Step { .. } => "Show you a step".into(),
        }
    }
}

/// Something in an app, by the name it goes by.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Thing {
    /// The names it could go by, the likeliest first: "how do I print this page" may be about "print this page" or
    /// "print". Never empty.
    pub names: Vec<String>,
    /// The app they named. None: the one in front.
    pub window: Option<String>,
    /// They said that it is in an app: by the app's name, or "in this app".
    pub in_app: bool,
    /// They said what it is: "the Save button".
    pub control: bool,
    /// "Show me …" and "how do I …" are about anything at all, so only the very name will do.
    pub loose: bool,
}

/// Words used all over the sentences below.
const PARTS: &[(&str, &str)] = &[
    (
        "{thing}",
        "[|little |small |tiny |big |blue |red |green |grey |yellow |orange |round |weird |strange |funny |odd |new |other ][button|icon|key|link|tab|menu item|menu|tick box|tickbox|check box|checkbox|\
         drop down|dropdown|switch|toggle|slider|text box|text field|box|field|control|symbol|picture|image|sign|logo|thing|thingy|option|item|label|arrow|bar|list|one]",
    ),
    // Several of them. A part that has others in it comes before those.
    ("{things}", "[{ui}|things|thingies|options|items|boxes|fields|links|pictures|images|signs|logos|lists|labels|ones]"),
    ("{ui}", "[|little |small |tiny |big |coloured |colored |round |weird |strange |other ][buttons|icons|tabs|menus|menu items|switches|toggles|sliders|controls|symbols|keys|tick boxes|checkboxes|check boxes|arrows|bars|tools]"),
    ("{all}", "[|all |all of ]"),
    ("{here}", "[here|in here|on here|up here|down here|there|on this page|in this window|in this app|in this program|on this bar|in this bar|on this screen|on my screen|on the screen|on screen|at the top]"),
    ("{as}", "[|{point}]"),
    ("{point}", " [as|while|when|whenever|wherever] i {going}"),
    ("{going}", "[point|hover|go|go along|move|move along|move {my} {mouse}|am pointing|am hovering|[point at|point to|hover over|go over] [things|them|it|something|stuff|each one]]"),
    ("{it}", "[it|that|this|each one|each thing]"),
    ("{mouse}", "[mouse pointer|mouse cursor|mouse arrow|pointer|cursor|mouse]"),
    ("{app}", "[app|application|program|programme|software]"),
    ("{window}", "[window|pop up|popup|pop up window|dialog|dialogue|message|box]"),
    ("{press}", "[press|click|click on|tap|hit|use]"),
    ("{this}", "[this|that]"),
    ("{my}", "[my|the]"),
    ("{is}", "[whats|what is]"),
    ("{say}", "[tell|say|explain|describe|name|read|read out|read aloud]"),
];

const THIS: &[&str] = &[
    "{is} {this}[| {thing}][| here| there| for| here for| called| good for| used for| supposed to be| supposed to do| supposed to mean| meant to do]",
    "what [does|do|would|will] {this}[| {thing}] [do|mean|stand for][| here]",
    "what [does|would|will] {this}[| {thing}] do [if|when] i {press} it",
    "what [happens|would happen|will happen] [if|when] i {press} {this}[| {thing}]",
    "what {this}[| {thing}] [is|does|means|is for|is called|would do|stands for]",
    "[explain|describe|identify] {this}[| {thing}][| to me]",
    "[|tell me ]about {this}[| {thing}]",
    "what [am i|im] [pointing|hovering][| at| to| on| over]",
    "{is} [under|below|beneath|at|behind] {my} {mouse}",
    "{is} {my} {mouse} [|pointing |hovering |resting |sitting ][on|over|at|to]",
    "what {my} {mouse} is [|pointing |hovering |resting |sitting ][on|over|at|to]",
    "[what|how] about {this}[| {thing}]",
    "and {this}[| {thing}]",
    "{this} one",
];

/// About more than one thing: words such as "options" and "things" can also be about what was said before, so with those they
/// say that it is on screen.
const EACH: &[&str] = &[
    "what [do|does|would|will] {all}[these|those] [do|mean]{as}",
    "what [do|does|would|will] {all}[these|those|the] {ui} [do|mean|stand for][| {here}]{as}",
    "what [do|does] {all}[these|those|the] {things} {here} [do|mean|stand for]{as}",
    "what [do|does] {all}[these|those|the] {things} [do|mean|stand for] {here}{as}",
    "[what are|whatre] {all}[these|those][| {ui}| things| thingies][| {here}| for| called| good for| used for]{as}",
    "[|show me |teach me |let me know |explain |say |name ]what [things|everything|each thing|every thing|each {thing}|every {thing}|{all}[the|these|those] {ui}|all {ui}|{all}[these|those]|{all}[these|those] things|all this|all of this][| {here}] \
     [is|are|do|does|mean|means][| for| called]{as}",
    "[whats|what is] [everything|all this|all of this] {here}{as}",
    "[explain|describe|name|identify][| to me] [everything|things|each thing|every thing|all this|all of this|{all}[these|those|the] {things}] {here}[| to me]{as}",
    "[explain|describe|name|identify][| to me] [each {thing}|every {thing}|{all}[these|those|the] {ui}][| to me| for me][| one by one| one at a time]{as}",
    "{say}[| me| to me][| things| everything| each thing| it| it all| the name| the names| their names| its name| what [things are|things do|everything is|everything does|they are|they do]] [as|while|whenever|wherever] i {going}",
    "[|say |explain |name ]what [{it} [is|does|means]|they [are|do|mean]]{point}",
    "[{say}|{say} me|{say} to me] [what|whatever|everything|anything|each thing|each {thing}|the {things}|things|it all][| that] i [point at|point to|hover over|hover on|rest on]",
    "[what|whatever] i [point at|point to|hover over|hover on]",
    "[|tell me ]about [everything|the things|things|whatever|what|each thing|anything] i [point at|point to|hover over]",
    "keep [telling me|saying|naming|explaining|describing|reading out|reading] [what [im pointing at|i am pointing at|i point at|things are|things do|everything is|everything does]|[whats|what is] under {my} {mouse}|what {it} is|things|everything][| to me]{as}",
    "[whats|what is] [under|below|beneath|at] {my} {mouse} [as|while|whenever|wherever] i [move|move it|go|point|hover]",
];

const WHOSE: &[&str] = &[
    "[what|which] [{app}|window] is {this}[| {window}| from]",
    "{is} {this} [{app}|{window}]",
    "[whose|whos] {window} is {this}",
    "whose is {this}[| {window}]",
    "[what|which] {app} [does|did] {this}[| {window}] [belong to|come from]",
    "[what|which] {app} is {this} {window} from",
    "[what|which] {app} [opened|put up|shows|is showing] {this}[| {window}]",
    "where [does|did] {this} {window} come from",
    "who made {this} [{app}|{window}]",
];

const POINTER: &[&str] = &[
    "[wheres|where is|where has] {my} {mouse}[| gone| now| at]",
    "where did {my} {mouse} go",
    "[find|find me|show me|locate] {my} {mouse}",
    "[|show me ]where {my} {mouse} [is|went|has gone]",
    "[|i ][cant|cannot|dont|can not] [find|see] {my} {mouse}[| anymore| any more]",
    "[|i |ive |i have |i just ]lost {my} {mouse}",
    "{my} {mouse} is [gone|missing|lost]",
];

const OTHER: &[&str] = &[
    "[|show me |no |no show me ][the|another] [next|other] one",
    "[|no ][next|another] one",
    "[|no ]not [that|this] one",
    "[|no ][the |thats the |]wrong one",
];

/// Sentences with a name in them, as what comes before it and after it.
const WHERE: &[(&str, &str)] = &[
    ("[wheres|where is there|where is|where are|where do i find|where can i find|where would i find|where will i find|where do i get|where do i see|where to find|show me where to find] ", "[| here| now| on my screen| on screen| on the screen]"),
    ("[|show me |show me exactly ]where ", " [is|are|lives|sits|has gone|went]"),
    ("point [at|to|out|me to|me at|towards|your finger at] ", ""),
];
const WHICH: &[(&str, &str)] = &[("[which|what] [one|button|icon|tab|menu|key|link] is ", "")];
const SHOW: &[(&str, &str)] = &[
    ("[show me|find me|find|highlight|locate|mark|i cant find|i cannot find|cant find|i cant see|i cannot see|i dont see|im looking for|i am looking for|looking for] ", "[| here| now| on my screen| on screen| on the screen]"),
];
const HOW: &[(&str, &str)] = &[
    ("[how do i|how can i|how could i|how would i|how to|how do you|how do we|where do i|where can i|where would i] ", "[| here| now]"),
    ("[which|what] [button|key|icon|menu|tab] do i [press|click|use|need|click on] to ", "[| here| now]"),
    ("i dont know how to ", "[| here| now]"),
];
const KEYS: &[(&str, &str)] = &[
    ("[|whats |what is |what are |is there |tell me ][|the |a ][|keyboard |key ][shortcut|short cut|shortcuts|hotkey|hot key|hotkeys|keys|key combination] [for|to] ", ""),
    ("[what|which] keys [do i press|do i use|do i need] [for|to] ", ""),
    ("how do i ", " with [the|my] keyboard"),
];

struct Said {
    whole: [Vec<Way>; 5],
    named: [Vec<(Way, Way)>; 5],
}

fn said() -> &'static Said {
    static SAID: OnceLock<Said> = OnceLock::new();
    let one = |s: &str| {
        // A part can hold another.
        let mut s = s.to_string();
        for _ in 0..2 {
            for (part, words) in PARTS {
                s = s.replace(part, words);
            }
        }
        pattern(&s)
    };
    SAID.get_or_init(|| Said {
        whole: [OTHER, EACH, THIS, WHOSE, POINTER].map(|says| says.iter().map(|s| one(s)).collect()),
        named: [KEYS, WHERE, WHICH, SHOW, HOW].map(|says| says.iter().map(|(a, b)| (one(a), one(b))).collect()),
    })
}

/// A sentence, or a name, as they are compared: small letters, no marks, one space between words.
pub(super) fn even(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut all = s.chars().peekable();
    while let Some(c) = all.next() {
        match c {
            // "Find & Replace", which a menu has as "Find && Replace". In "&Save" it only says which letter to press.
            '&' if out.ends_with(' ') && all.peek().is_some_and(|n| matches!(n, ' ' | '&')) => out.push_str("and"),
            '\'' | '’' | '‘' | '"' | '“' | '”' | '&' | '…' | '.' | '!' | '?' | '\u{200b}' | '(' | ')' => {}
            '-' | ',' | '–' | '—' | '/' | '_' | ':' | ';' | '\t' | '\n' | '\r' => out.push(' '),
            c => out.extend(c.to_lowercase()),
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// A name as both sides of the Atlantic write it, and as one of a thing or several: "font colour" and "Font Color",
/// "page numbers" and "Page Number".
fn alike(name: &str) -> String {
    let mut s = even(name);
    for (uk, us) in [("colour", "color"), ("centre", "center"), ("favourite", "favorite"), ("grey", "gray"), ("customise", "customize"), ("organise", "organize"), ("minimise", "minimize"), ("maximise", "maximize")] {
        s = s.replace(uk, us);
    }
    // "News" isn't more than one "New".
    let one = s.strip_suffix('s').filter(|one| !one.ends_with('s') && one.rsplit(' ').next().is_some_and(|w| w.chars().count() > 3));
    one.map(str::to_string).unwrap_or(s)
}

/// Words that lead into a question without being any of it.
const LEADS: &[&str] = &[
    "hey ", "hi ", "ok ", "okay ", "so ", "well ", "please ", "lens ", "but ", "now ", "wait ", "um ", "can you please ", "could you please ", "can you ", "could you ", "would you ", "will you ",
    "do you know ", "any idea ", "i want to know ", "id like to know ", "i would like to know ", "tell me ",
];

pub(super) fn without_leads(mut s: &str) -> &str {
    while let Some(rest) = LEADS.iter().find_map(|l| s.strip_prefix(l)) {
        // "Tell me" only leads into a question of its own.
        if s.starts_with("tell me ") && !["what", "which", "where", "whose", "who", "how"].iter().any(|w| rest.starts_with(w)) {
            break;
        }
        s = rest;
    }
    s.strip_suffix(" please").unwrap_or(s)
}

/// The words between a way to begin and a way to end: the fewest that fit, so "where is Save now" is about Save.
fn between<'a>(ways: &[(Way, Way)], s: &'a str) -> Option<&'a str> {
    ways.iter().find_map(|(head, tail)| {
        left(head, s).into_iter().find_map(|rest| {
            let ends = rest.char_indices().map(|(i, _)| i).chain([rest.len()]);
            ends.filter(|i| *i > 0).find(|i| left(tail, &rest[*i..]).contains(&"")).map(|i| rest[..i].trim()).filter(|n| !n.is_empty())
        })
    })
}

/// What a person calls the thing itself, after its name.
const KINDS: &[&str] = &[
    " button", " icon", " tab", " menu", " link", " tick box", " tickbox", " check box", " checkbox", " drop down", " dropdown", " switch", " toggle", " slider", " text box", " text field", " box", " field",
    " key", " option", " menu item",
];
/// Where they say it is, when that is the app in front.
const HERE: &[&str] = &[" in this app", " in this window", " in this program", " in this programme", " in the app", " in the window", " in here", " on this page", " in this one"];

/// `name` without "the" and "button", and whether it had a word for what it is.
fn bare_name(name: &str) -> (String, bool) {
    let name = ["the ", "a ", "an ", "my ", "that ", "this "].iter().find_map(|a| name.strip_prefix(a)).unwrap_or(name);
    match KINDS.iter().find_map(|k| name.strip_suffix(k)).map(str::trim).filter(|n| !n.is_empty()) {
        Some(n) => (n.to_string(), true),
        None => (name.trim().to_string(), false),
    }
}

/// A name that says nothing: "where is it".
const NOTHING: &[&str] = &["it", "that", "this", "he", "she", "they", "everyone", "everybody", "here", "there", "you", "we", "i", "one", "everything", "something", "anything", "all", "them", "him", "her"];
/// A control's name is short; a longer one is a sentence.
const NAME_WORDS: usize = 7;

/// `open` says whether an app of that name has a window open, so that "where's the Louvre in Paris" isn't taken for an
/// app called Paris.
pub fn read(text: &str, open: &dyn Fn(&str) -> bool) -> Option<Ask> {
    if text.chars().count() > 200 {
        return None;
    }
    let whole = even(text);
    let s = without_leads(&whole);
    let said = said();
    let [other, each, this, whose, pointer] = &said.whole;
    let and = s.strip_prefix("and ").unwrap_or(s);
    if fits(other, s) {
        return Some(Ask::Other);
    }
    if fits(each, and) {
        return Some(Ask::Each);
    }
    if fits(whose, and) {
        return Some(Ask::Whose);
    }
    if fits(this, s) || fits(this, and) {
        return Some(Ask::This);
    }
    if fits(pointer, and) {
        return Some(Ask::Pointer);
    }
    let [keys, place, which, show, how] = &said.named;
    let thing = |ways: &[(Way, Way)], how: bool| -> Option<Thing> {
        let mut name = between(ways, and)?;
        let (mut window, mut in_app) = (None, false);
        if let Some(rest) = HERE.iter().find_map(|h| name.strip_suffix(h)) {
            (name, in_app) = (rest, true);
        } else if let Some((rest, app)) = name.rsplit_once(" in ").filter(|(_, app)| app.split(' ').count() <= 4 && open(app)) {
            (name, window, in_app) = (rest, Some(as_said(text, app)), true);
        }
        let (names, control) = if how { (names_in(name), false) } else { let (bare, control) = bare_name(name); (vec![bare], control) };
        let names: Vec<String> = names.into_iter().filter(|n| !n.is_empty() && !NOTHING.contains(&n.as_str()) && n.split(' ').count() <= NAME_WORDS).map(|n| as_said(text, &n)).collect();
        (!names.is_empty()).then_some(Thing { names, window, in_app, control, loose: false })
    };
    if let Some(t) = thing(keys, true) {
        return Some(Ask::Keys(t));
    }
    if let Some(t) = thing(which, false) {
        return Some(Ask::Where(Thing { control: true, ..t }));
    }
    if let Some(t) = thing(place, false) {
        return Some(Ask::Where(t));
    }
    if let Some(t) = thing(show, false) {
        return Some(Ask::Where(Thing { loose: true, ..t }));
    }
    thing(how, true).map(|t| Ask::Where(Thing { loose: true, ..t }))
}

/// `name` the way it stands in what was typed, with its capitals and marks.
pub(super) fn as_said(text: &str, name: &str) -> String {
    let words: Vec<(usize, usize)> = text
        .split_whitespace()
        .map(|w| {
            let from = w.as_ptr() as usize - text.as_ptr() as usize;
            (from, from + w.len())
        })
        .collect();
    let marks: &[char] = &['"', '“', '”', '\'', '’', '‘', '?', '!', '.', ',', ' '];
    for (i, (from, _)) in words.iter().enumerate() {
        if let Some((_, to)) = words[i..].iter().find(|(_, to)| even(&text[*from..*to]) == name) {
            return text[*from..*to].trim_matches(marks).to_string();
        }
    }
    name.to_string()
}

/// Verbs that make something of the thing after them.
const VERBS: &[&str] = &[
    "add ", "insert ", "make ", "put in ", "put ", "create ", "get ", "use ", "open ", "change ", "turn on ", "turn off ", "switch on ", "switch off ", "set ", "see ", "show ", "do ", "start ", "go ", "write in ", "write ", "draw ",
    "find ", "enable ", "give it ", "have ",
];
const ARTICLES: &[&str] = &["a ", "an ", "the ", "my ", "some ", "this ", "that ", "to ", "in "];
/// What the thing is done to, said after it.
const DONE_TO: &[&str] = &[
    " this page", " the page", " this document", " the document", " a document", " my document", " this file", " the file", " a file", " my file", " my work", " my text", " my words", " my page", " something", " some text", " the text", " text", " a word", " this", " it",
    " that", " a picture of it",
];

/// The names "how do I …" may be about: all of it, and then without what it is done to and the verb in front.
fn names_in(how: &str) -> Vec<String> {
    let mut out = vec![how.to_string()];
    let mut keep = |s: &str| {
        let s = s.trim();
        if !s.is_empty() && !out.iter().any(|o| o == s) {
            out.push(s.to_string());
        }
    };
    // "Add a comment to this document": what it is done to goes, and so does the "to".
    let done_to = |s: &str| DONE_TO.iter().find_map(|t| s.strip_suffix(t)).map(|s| [" to", " in", " on", " of", " from"].iter().find_map(|w| s.strip_suffix(w)).unwrap_or(s).to_string());
    if let Some(s) = done_to(how) {
        keep(&s);
    }
    // "Make this text bold": what it becomes is the thing.
    if let Some(rest) = how.strip_prefix("make ") {
        if let Some(s) = ["this text ", "the text ", "my text ", "some text ", "text ", "this ", "it ", "a word ", "words ", "the font "].iter().find_map(|t| rest.strip_prefix(t)) {
            keep(s);
        }
    }
    if let Some(mut s) = VERBS.iter().find_map(|v| how.strip_prefix(v)) {
        while let Some(rest) = ARTICLES.iter().find_map(|a| s.strip_prefix(a)) {
            s = rest;
        }
        let s = [" to my ", " to the ", " to this ", " to a ", " to it", " in my ", " in the ", " in this "].iter().filter_map(|w| s.find(w)).min().map_or(s, |i| &s[..i]);
        for s in [Some(s), done_to(s).as_deref(), s.strip_prefix("new ")].into_iter().flatten() {
            keep(s);
            // "Open the File menu" is about File.
            keep(&bare_name(s).0);
        }
    }
    out
}

// ------------------------------------------------------------------------------------- finding it

/// How well a name fits.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Fit {
    Holds,
    Starts,
    Same,
}

/// "Bold (Ctrl+B)", "Save\tCtrl+S" and "Find Ctrl+F" as the name and the keys.
pub fn split_keys(name: &str) -> (String, Option<String>) {
    let name = name.trim();
    let trim = |s: &str| s.trim().trim_end_matches(['(', '[', ',', '-', '–', ':']).trim().to_string();
    if let Some((rest, inner)) = name.strip_suffix(')').and_then(|n| n.rsplit_once('(')) {
        if let Some(keys) = chord(inner) {
            return (trim(rest), Some(keys));
        }
    }
    // A menu has the keys in a column of their own, where one alone is no part of the name: "Time/Date\tF5", "Delete\tDel".
    if let Some((rest, keys)) = name.split_once('\t') {
        let one = || Some(keys.trim()).filter(|k| (2..=9).contains(&k.chars().count()) && k.chars().all(char::is_alphabetic));
        return (trim(rest), chord(keys).or_else(|| one().map(String::from)));
    }
    if let Some((rest, last)) = name.rsplit_once([' ', '\u{a0}']) {
        if let Some(keys) = chord(last).filter(|k| k.contains('+')) {
            return (trim(rest), Some(keys));
        }
    }
    (name.to_string(), None)
}

/// Keys as an app writes them, "ctrl+s" or "Strg + S", the way Lens does: "Ctrl+S". None for anything else.
fn chord(s: &str) -> Option<String> {
    const HELD: &[(&str, &str)] =
        &[("ctrl", "Ctrl"), ("control", "Ctrl"), ("strg", "Strg"), ("alt", "Alt"), ("altgr", "AltGr"), ("shift", "Shift"), ("umschalt", "Umschalt"), ("maj", "Maj"), ("win", "Win"), ("windows", "Win"), ("windows logo key", "Win")];
    let s = s.trim();
    if s.is_empty() || s.chars().count() > 30 {
        return None;
    }
    let func = |k: &str| k.len() <= 3 && k.starts_with(['f', 'F']) && k[1..].parse::<u8>().is_ok_and(|n| (1..=24).contains(&n));
    if func(s) {
        return Some(s.to_uppercase());
    }
    // "Ctrl++" is Ctrl and the plus key.
    let (body, plus) = match s.strip_suffix("++") {
        Some(b) => (b, true),
        None => (s, false),
    };
    let mut parts: Vec<&str> = body.split('+').map(str::trim).collect();
    let last = if plus { "+" } else { parts.pop()? };
    let held: Vec<&str> = parts.iter().map(|p| HELD.iter().find(|(k, _)| p.eq_ignore_ascii_case(k)).map(|(_, v)| *v)).collect::<Option<_>>()?;
    if held.is_empty() || last.is_empty() || last.split_whitespace().count() > 2 || last.chars().count() > 12 {
        return None;
    }
    let mut c = last.chars();
    let last = c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default();
    Some(format!("{}+{last}", held.join("+")))
}

/// The things in a window that go by this name: those that fit best, in the order they are read. What can be
/// used comes before words that only stand there.
pub fn fitting<'a>(elems: &'a [Elem], name: &str) -> Option<(Fit, Vec<&'a Elem>)> {
    let want = even(name);
    if want.is_empty() {
        return None;
    }
    let near = alike(name);
    let pool: Vec<(&Elem, String)> = elems.iter().map(|e| (e, even(&split_keys(&e.name).0))).filter(|(_, n)| !n.is_empty()).collect();
    // Holding it has to be a word of its own: "Save" is in "Autosave" by chance.
    let holds = |n: &str| format!(" {n} ").contains(&format!(" {want} "));
    let starts = |n: &str| n.strip_prefix(want.as_str()).is_some_and(|r| r.starts_with(' '));
    // Office calls it "Undo Typing", or whatever it would take back.
    let same = |n: &str| n == want || (matches!(want.as_str(), "undo" | "redo") && starts(n));
    // A mail or a file is named by its content, so only the whole of a long one counts.
    let short = |e: &Elem, n: &str| !(is_content(e.kind) || e.kind == "text") || n.split(' ').count() <= 4;
    for usable in [true, false] {
        let of = |f: &dyn Fn(&Elem, &str) -> bool| -> Vec<&'a Elem> { pool.iter().filter(|(e, n)| (e.id > 0) == usable && f(e, n)).map(|(e, _)| *e).collect() };
        for (fit, hits) in [
            (Fit::Same, of(&|_, n| same(n))),
            (Fit::Same, of(&|_, n| alike(n) == near)),
            (Fit::Starts, of(&|e, n| starts(n) && short(e, n))),
            (Fit::Holds, of(&|e, n| holds(n) && short(e, n))),
        ] {
            if !hits.is_empty() {
                return Some((fit, once(hits)));
            }
        }
    }
    None
}

/// Without a thing that is in another one of the same name: a list row and the link that fills it.
fn once(hits: Vec<&Elem>) -> Vec<&Elem> {
    let mut out: Vec<&Elem> = Vec::with_capacity(hits.len());
    for e in hits {
        if !out.iter().any(|o| super::model::inside(&e.rect, &o.rect) || super::model::inside(&o.rect, &e.rect)) {
            out.push(e);
        }
    }
    out
}

/// Where the usual things are when they aren't on screen: the names of a thing, and the menus or tabs it is in, the
/// likeliest first.
const USUAL: &[(&[&str], &[&str])] = &[
    (
        &[
            "save", "save as", "save as pdf", "save a copy", "save all", "open", "open file", "open folder", "new", "new file", "new window", "new document", "print", "print preview", "page setup", "close file", "exit", "quit", "export",
            "import", "share", "recent files", "recent", "properties", "account", "options", "pdf",
        ],
        &["file"],
    ),
    (&["undo", "redo", "cut", "copy", "paste", "find", "find next", "find and replace", "replace", "select all", "select everything", "time and date", "preferences"], &["edit", "home"]),
    (
        &[
            "zoom", "zoom in", "zoom out", "full screen", "fullscreen", "status bar", "word wrap", "sidebar", "side bar", "toolbar", "ruler", "gridlines", "navigation pane", "print layout", "read mode", "freeze panes", "macros", "split screen",
            "hidden files", "hidden items", "file extensions", "file name extensions",
        ],
        &["view", "format"],
    ),
    (&["about", "check for updates", "keyboard shortcuts", "user guide"], &["help"]),
    // Word, Excel, PowerPoint and Outlook.
    (
        &[
            "page break", "blank page", "cover page", "table", "tables", "picture", "pictures", "image", "photo", "shape", "shapes", "icons", "chart", "graph", "smartart", "link", "hyperlink", "comment", "header", "footer", "page number",
            "page numbers", "text box", "equation", "symbol", "drop cap", "pivot table", "pivottable", "sparkline", "sparklines", "slide number", "word art", "wordart", "bookmark",
        ],
        &["insert"],
    ),
    (&["margins", "orientation", "landscape", "portrait", "columns", "column break", "section break", "paper size", "line numbers", "hyphenation", "print area", "print titles"], &["layout", "page layout"]),
    (&["footnote", "endnote", "citation", "bibliography", "table of contents", "caption"], &["references"]),
    (&["spelling", "spell check", "spelling and grammar", "word count", "thesaurus", "translate", "track changes", "read aloud", "protect sheet"], &["review"]),
    (&["watermark", "page colour", "page color", "page borders", "theme", "themes"], &["design"]),
    (&["mail merge", "envelopes", "labels"], &["mailings"]),
    (&["sort", "filter", "remove duplicates", "data validation", "text to columns"], &["data"]),
    (&["autosum", "name manager", "insert function"], &["formulas"]),
    (&["animation", "animations", "animation pane"], &["animations"]),
    (&["transition", "transitions"], &["transitions"]),
    (&["slide show", "slideshow", "presenter view", "rehearse timings"], &["slide show"]),
    (
        &[
            "bold", "italic", "italics", "underline", "underlined", "strikethrough", "font", "font size", "font colour", "font color", "bullets", "bullet points", "numbering", "styles", "format painter", "merge and center", "merge and centre",
            "wrap text", "conditional formatting", "new slide",
        ],
        &["home"],
    ),
];
/// What a browser has behind its three dots, and how that key is called there.
const IN_BROWSERS: &[&str] = &[
    "print", "settings", "history", "downloads", "extensions", "bookmarks", "favourites", "favorites", "find", "zoom", "zoom in", "zoom out", "new incognito window", "incognito", "incognito window", "new private window", "private window",
    "new inprivate window", "inprivate", "save page as", "cast", "help", "exit", "more tools", "clear browsing data", "delete browsing data", "passwords",
];
const DOTS: &[&str] = &["settings and more", "customize and control google chrome", "chrome", "open application menu", "firefox", "brave", "customize and control brave", "menu"];

/// The menu or tab of that name in a window.
fn opener<'a>(elems: &'a [Elem], menu: &str) -> Option<&'a Elem> {
    let menu = even(menu);
    elems.iter().filter(|e| e.id > 0 && matches!(e.kind, "menu item" | "tab" | "button" | "split button" | "item" | "list box" | "tick box")).find(|e| {
        let n = even(&split_keys(&e.name).0);
        // "File tab" in Office.
        n == menu || n.strip_suffix(" tab").is_some_and(|n| n == menu)
    })
}

/// The menu or tab in this window that a thing which doesn't show is usually in.
fn usual<'a>(elems: &'a [Elem], exe: &str, name: &str) -> Option<&'a Elem> {
    let want = alike(name);
    let among = |things: &[&str]| things.iter().any(|t| alike(t) == want);
    if risk::is_browser(exe) {
        return among(IN_BROWSERS).then(|| DOTS.iter().find_map(|d| opener(elems, d))).flatten();
    }
    USUAL.iter().filter(|(things, _)| among(things)).flat_map(|(_, menus)| menus.iter()).find_map(|m| opener(elems, m))
}

/// A line of a classic menu that isn't open, as Windows has it.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct MenuLine {
    /// The menus it is in, the one in the menu bar first.
    pub path: Vec<String>,
    /// As it is written: "&Save\tCtrl+S".
    pub text: String,
}

/// A menu's words without the marks for the letters to press.
fn unmarked(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut all = text.chars().peekable();
    while let Some(c) = all.next() {
        if c != '&' {
            out.push(c);
        } else if all.next_if_eq(&'&').is_some() {
            out.push('&');
        }
    }
    out
}

/// Where a thing is.
#[derive(Debug, Clone, PartialEq)]
pub enum Place<'a> {
    Here(Fit, Vec<&'a Elem>),
    /// It is in something that has to be opened first. `then` is what to press after that, the thing itself last.
    /// `sure`: Lens has read that menu.
    Inside { opener: &'a Elem, then: Vec<String>, keys: Option<String>, sure: bool },
}

/// How sure Lens has to be that this is what was meant before it shows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ShowNeed {
    /// The very name shows in the window, or Lens has read it in one of its menus.
    Exact,
    /// Something of that name shows, or is in a menu, or usually is.
    Likely,
    /// Whatever comes of it, also that it isn't there.
    #[default]
    Any,
}

impl ShowNeed {
    pub fn met(self, place: Option<&Place>) -> bool {
        match (self, place) {
            (ShowNeed::Any, _) | (ShowNeed::Likely, Some(_)) => true,
            (ShowNeed::Exact, Some(Place::Here(fit, _))) => *fit == Fit::Same,
            (ShowNeed::Exact, Some(Place::Inside { sure, .. })) => *sure,
            _ => false,
        }
    }
}

/// The sentence that has Lens press this ([`super::instant`]), for "Press it for me", and after it what is in the menu that
/// opens. None for what isn't pressed, for what Lens never presses, and for one of several with the same name.
pub fn press_say(elems: &[Elem], first: &Elem, then: &[String], app: &str) -> Option<String> {
    if app.is_empty() || !first.enabled || first.password || editable(first) || first.kind == "text" {
        return None;
    }
    // The name alone where that is enough: "Bold" for "Bold (Ctrl+B)".
    let own = [split_keys(&first.name).0, first.name.trim().to_string()].into_iter().find(|n| super::model::find(elems, n, false).is_ok_and(|e| e.id == first.id))?;
    let names: Vec<String> = [own].into_iter().chain(then.iter().map(|n| n.trim_end_matches(['.', '…']).to_string())).collect();
    let never = |n: &str| matches!(risk::named(n), risk::Risk::Never(_));
    if names.iter().any(|n| n.is_empty() || n.contains('"') || never(n)) || never(&first.auto_id) {
        return None;
    }
    let say: Vec<String> = names.iter().enumerate().map(|(i, n)| if i == 0 { format!("click \"{n}\" in {app}") } else { format!("click \"{n}\"") }).collect();
    Some(say.join(", then "))
}

/// Looks for a thing: under each of its names on screen, then in the menus, then where such things usually are.
pub fn seek<'a>(elems: &'a [Elem], menus: &[MenuLine], exe: &str, thing: &Thing) -> Option<Place<'a>> {
    let on_screen = |name: &str| fitting(elems, name).filter(|(fit, _)| !thing.loose || *fit == Fit::Same);
    let in_menu = |name: &str| {
        let want = alike(name);
        menus.iter().find_map(|l| {
            let (text, keys) = split_keys(&l.text);
            let opener = (alike(&text) == want).then(|| opener(elems, l.path.first()?)).flatten()?;
            Some(Place::Inside { opener, then: l.path.iter().skip(1).chain([&text]).map(|t| unmarked(t)).collect(), keys, sure: true })
        })
    };
    thing.names.iter().find_map(|name| {
        let here = on_screen(name);
        if let Some((Fit::Same, hits)) = here {
            return Some(Place::Here(Fit::Same, hits));
        }
        in_menu(name)
            .or_else(|| usual(elems, exe, name).map(|opener| Place::Inside { opener, then: vec![name.clone()], keys: None, sure: false }))
            .or(here.map(|(fit, hits)| Place::Here(fit, hits)))
    })
}

/// Keys that do the same nearly everywhere.
const KNOWN: &[(&[&str], &str)] = &[
    (&["save"], "Ctrl+S"),
    (&["copy"], "Ctrl+C"),
    (&["cut"], "Ctrl+X"),
    (&["paste"], "Ctrl+V"),
    (&["undo"], "Ctrl+Z"),
    (&["redo"], "Ctrl+Y"),
    (&["find", "search"], "Ctrl+F"),
    (&["print"], "Ctrl+P"),
    (&["select all", "select everything"], "Ctrl+A"),
    (&["open", "open file"], "Ctrl+O"),
    (&["new", "new file", "new document"], "Ctrl+N"),
    (&["new tab"], "Ctrl+T"),
    (&["bold"], "Ctrl+B"),
    (&["italic", "italics"], "Ctrl+I"),
    (&["underline", "underlined"], "Ctrl+U"),
    (&["zoom in"], "Ctrl+Plus"),
    (&["zoom out"], "Ctrl+Minus"),
    (&["full screen", "fullscreen"], "F11"),
    (&["refresh", "reload"], "F5"),
    (&["help"], "F1"),
];

pub fn known_keys(names: &[String]) -> Option<&'static str> {
    names.iter().map(|n| even(n)).find_map(|n| KNOWN.iter().find(|(all, _)| all.contains(&n.as_str())).map(|(_, k)| *k))
}

// ------------------------------------------------------------------------------------ what to say

/// All there is to say about one thing.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct About {
    /// The app, as a person calls it.
    pub app: String,
    /// The control itself. Its kind may also be one an outline leaves out ("title bar").
    pub elem: Elem,
    /// What the app says it does, or what is under its name in a tooltip.
    pub help: String,
    /// The keys for it, as the app gives them.
    pub keys: String,
    /// What it stands at, for a slider or a bar: "40".
    pub level: Option<String>,
    /// It is one of the buttons in the corner of its window.
    pub caption: bool,
}

/// The word for a thing that an outline of a window leaves out, for when the pointer is on it.
pub fn other_kind(control_type: i32) -> Option<&'static str> {
    Some(match control_type {
        50001 => "calendar",
        50006 => "picture",
        50008 | 50023 => "list",
        50009 => "menu",
        50010 => "menu bar",
        50012 => "progress bar",
        50014 => "scroll bar",
        50017 => "status bar",
        50018 => "tab bar",
        50021 | 50040 => "tool bar",
        50022 => "tooltip",
        50028 | 50036 => "table",
        50030 => "page",
        50032 => "window",
        50034 => "header",
        50037 => "title bar",
        50025 | 50026 | 50033 => "group",
        _ => return None,
    })
}

/// How far up from the spot under the pointer Lens looks for the thing that is meant.
const UP: usize = 6;

/// What a slider or a bar stands at, as it is said: "40", or "40 %" for one that goes from 0 to 1. None when the app gives it no
/// range.
pub fn level(value: f64, min: f64, max: f64) -> Option<String> {
    if !(value.is_finite() && min.is_finite() && max.is_finite() && max > min) {
        return None;
    }
    if min == 0.0 && max == 1.0 {
        return Some(format!("{:.0} %", value * 100.0));
    }
    let short = format!("{value:.1}");
    Some(short.strip_suffix(".0").map(str::to_string).unwrap_or(short))
}

/// Which of the things under the pointer is meant. They go from the smallest up to the window. A picture or a word in a
/// button isn't what somebody asks about, so it is the nearest one that does something, and otherwise the nearest that says
/// something.
pub fn meant(under: &[Elem]) -> Option<usize> {
    let named = |e: &Elem| !e.name.trim().is_empty();
    let does = |e: &Elem| match e.kind {
        "button" | "tick box" | "list box" | "field" | "link" | "item" | "menu item" | "choice" | "slider" | "number" | "tab" | "tree item" | "split button" | "column" | "row" | "scroll bar" | "progress bar" | "calendar" => true,
        // A clickable box round half the window is only that.
        "picture" | "group" => named(e) && e.can.invoke,
        _ => false,
    };
    let near = under.iter().take(UP);
    near.clone().position(does).or_else(|| near.clone().position(|e| named(e) && !matches!(e.kind, "group" | "window"))).or_else(|| near.clone().position(|e| named(e) || e.kind != "group")).or((!under.is_empty()).then_some(0))
}

/// Where the pointer is, and on which screen when there are several.
pub fn pointer_words(screens: &[[i32; 4]], at: (i32, i32)) -> String {
    let on = |s: &[i32; 4]| at.0 >= s[0] && at.1 >= s[1] && at.0 < s[0] + s[2] && at.1 < s[1] + s[3];
    let Some(mine) = screens.iter().find(|s| on(s)).filter(|_| screens.len() > 1) else { return "Here's your pointer.".into() };
    let middle = |s: &[i32; 4]| (s[0] + s[2] / 2, s[1] + s[3] / 2);
    let spread = |f: &dyn Fn(&[i32; 4]) -> i32| screens.iter().map(f).max().unwrap_or(0) - screens.iter().map(f).min().unwrap_or(0);
    let across = spread(&|s| middle(s).0) >= spread(&|s| middle(s).1);
    let along = |s: &[i32; 4]| if across { middle(s).0 } else { middle(s).1 };
    let before = screens.iter().filter(|s| along(s) < along(mine)).count();
    let (first, last) = if across { ("left", "right") } else { ("top", "bottom") };
    match (before, screens.len()) {
        (0, _) => format!("Here's your pointer, on your {first} screen."),
        (b, n) if b + 1 == n => format!("Here's your pointer, on your {last} screen."),
        (1, 3) => "Here's your pointer, on your middle screen.".into(),
        (b, _) => format!("Here's your pointer, on screen {} from the {first}.", b + 1),
    }
}

/// " in Word", " on the taskbar": where a thing is, after what it is.
fn inside(app: &str) -> String {
    match app {
        "" => String::new(),
        ON_DESKTOP | ON_TASKBAR | ON_DOCK | ON_TOP_BAR => format!(" on {app}"),
        _ => format!(" in {app}"),
    }
}
pub const ON_DESKTOP: &str = "your desktop";
pub const ON_TASKBAR: &str = "the taskbar";
pub const ON_DOCK: &str = "Lens's Dock";
pub const ON_TOP_BAR: &str = "Lens's Top Bar";

/// A thing's kind with its article, for a sentence.
fn a_kind(kind: &str) -> &'static str {
    match kind {
        "button" => "a button",
        "tick box" => "a tick box",
        "list box" => "a drop-down list",
        "text" => "text",
        "field" => "a field to type in",
        "text area" => "the page you write on",
        "link" => "a link",
        "picture" => "a picture",
        "item" => "an item",
        "menu item" => "a menu item",
        "choice" => "one of several choices",
        "slider" => "a slider",
        "number" => "a number you can change",
        "tab" => "a tab",
        "tree item" => "an item in a list",
        "row" => "a row",
        "split button" => "a button with a menu",
        "column" => "a column",
        "scroll bar" => "a scroll bar",
        "tab bar" => "a row of tabs",
        "title bar" => "the title bar",
        "progress bar" => "a progress bar",
        "status bar" => "the status bar",
        "tool bar" => "a toolbar",
        "menu bar" => "the menu bar",
        "menu" => "a menu",
        "list" => "a list",
        "table" => "a table",
        "header" => "a heading",
        "tooltip" => "a tooltip",
        "window" => "a window",
        "calendar" => "a calendar",
        "page" => "a page",
        _ => "part of the window",
    }
}

/// `text` in one line of at most `max` characters, ending in a full stop: whole sentences where they fit.
fn sentence(text: &str, max: usize) -> String {
    let one = crate::win_mcp::clean_text(&text.replace(['\r', '\n', '\t'], " "), 600).split_whitespace().collect::<Vec<_>>().join(" ");
    if one.is_empty() {
        return one;
    }
    let mut out = one.clone();
    if one.chars().count() > max {
        let cut: String = one.chars().take(max).collect();
        out = match cut.rfind(". ") {
            Some(i) if i > max / 3 => cut[..=i].to_string(),
            _ => format!("{}…", cut.rsplit_once(' ').map(|(a, _)| a).unwrap_or(&cut)),
        };
    }
    if out.ends_with(['.', '!', '?', '…']) {
        out
    } else {
        format!("{out}.")
    }
}

const HELP_MAX: usize = 180;

/// The help text without the name and the keys, which are said on their own. `keys` gets those that were in it.
fn help_line(help: &str, name: &str, keys: &mut String) -> String {
    let mut lines: Vec<String> = Vec::new();
    for l in help.lines() {
        let (l, found) = split_keys(l);
        if let Some(k) = found.filter(|_| keys.is_empty()) {
            *keys = k;
        }
        let same = even(&l);
        if !same.is_empty() && same != even(name) && !l.contains("://") && !lines.iter().any(|o| even(o) == same) {
            lines.push(l);
        }
    }
    let text = lines.iter().map(|l| sentence(l, HELP_MAX)).collect::<Vec<_>>().join(" ");
    // "Save this file" for a button called "Save this file" says nothing new.
    if even(&text) == even(name) { String::new() } else { sentence(&text, HELP_MAX) }
}

fn quoted(name: &str) -> String {
    format!("\"{}\"", crate::win_mcp::clean_text(name, 80).replace('"', "'"))
}

/// "SaveButton" and "btnSave" as "Save", for an app that gives its button no name. None when it says nothing.
fn from_id(id: &str) -> Option<String> {
    const EMPTY: &[&str] = &["button", "btn", "icon", "image", "img", "item", "grid", "root", "panel", "view", "control", "text", "label", "box", "list", "tab", "part", "container", "content", "ui", "id", "cmd", "menu"];
    let mut spaced = String::new();
    let mut low = false;
    for c in id.chars() {
        if !c.is_ascii_alphabetic() {
            spaced.push(' ');
            low = false;
            continue;
        }
        if c.is_ascii_uppercase() && low {
            spaced.push(' ');
        }
        low = c.is_ascii_lowercase();
        spaced.push(c.to_ascii_lowercase());
    }
    let words: Vec<&str> = spaced.split_whitespace().filter(|w| !EMPTY.contains(w)).collect();
    let fine = !words.is_empty() && words.len() <= 4 && words.iter().all(|w| w.len() >= 3 && w.contains(['a', 'e', 'i', 'o', 'u', 'y']));
    let all = words.join(" ");
    let mut c = all.chars();
    fine.then(|| c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default())
}

/// The text under the pointer is read out up to here.
const TEXT_MAX: usize = 160;

impl About {
    /// The name without the keys some apps put in it.
    pub fn name(&self) -> String {
        split_keys(&self.elem.name).0
    }

    /// The keys, wherever the app has them.
    pub fn all_keys(&self) -> String {
        if let Some(k) = chord(&self.keys) {
            return k;
        }
        if let Some(k) = split_keys(&self.elem.name).1 {
            return k;
        }
        let mut keys = String::new();
        help_line(&self.help, &self.elem.name, &mut keys);
        keys
    }

    fn state(&self) -> Option<String> {
        let e = &self.elem;
        if !e.enabled {
            return Some("It can't be used just now.".into());
        }
        match (e.kind, e.on) {
            ("tick box", Some(true)) => return Some("It's ticked.".into()),
            ("tick box", Some(false)) => return Some("It isn't ticked.".into()),
            (_, Some(true)) => return Some("It's on.".into()),
            (_, Some(false)) => return Some("It's off.".into()),
            _ => {}
        }
        if let Some(l) = self.level.as_deref().filter(|l| !l.trim().is_empty()) {
            return Some(format!("It's at {}.", crate::win_mcp::clean_text(l, 20)));
        }
        (e.kind == "tab" && e.selected).then(|| "It's the one that's open.".into())
    }

    #[cfg(test)]
    pub fn words(&self) -> String {
        self.words_after("")
    }

    /// "That's "Bold", a button in Word. Makes your text bold. Ctrl+B does the same." `app`: the one they were told about
    /// something in just now, which isn't said again.
    pub fn words_after(&self, app: &str) -> String {
        let (e, name, inside) = (&self.elem, self.name(), if self.app == app { String::new() } else { inside(&self.app) });
        if e.password {
            return format!("That's a password field{inside}. Lens never reads those.");
        }
        if e.kind == "text" {
            return format!("That says {}", sentence(&quoted(&e.name.chars().take(TEXT_MAX).collect::<String>()), TEXT_MAX + 4));
        }
        let mut keys = self.all_keys();
        let mut help = help_line(&self.help, &name, &mut keys);
        if help.is_empty() && !is_content(e.kind) && !editable(e) {
            help = does::does(&even(&name), self.caption).unwrap_or_default().to_string();
        }
        let mut out = vec![match (name.trim().is_empty(), from_id(&e.auto_id)) {
            (false, _) if e.kind == "title bar" => format!("That's the top of {}. Drag it to move the window, and press it twice to fill the screen.", quoted(&name)),
            (false, _) if e.kind == "window" => format!("That's {}, a window of {}.", quoted(&name), if self.app.is_empty() { "an app" } else { &self.app }),
            (false, _) => format!("That's {}, {}{inside}.", quoted(&name), a_kind(e.kind)),
            (true, Some(maybe)) if e.kind == "button" => format!("That's a button{inside}. The app gives it no name for people, but calls it {} inside.", quoted(&maybe)),
            (true, _) => format!("That's {}{inside}, and the app gives it no name.", a_kind(e.kind)),
        }];
        out.extend((!help.is_empty()).then_some(help));
        out.extend(self.state());
        if !keys.is_empty() && e.enabled {
            out.push(format!("{keys} does the same."));
        }
        out.join(" ")
    }
}

/// How a thing was found, for the line about it.
#[derive(Debug, Clone, PartialEq)]
pub enum Found {
    /// It shows. `many` of that name do, and this is number `at`, from 0.
    Here { about: Box<About>, many: usize, at: usize },
    /// It is in a menu that isn't open. `sure`: Lens has read that menu.
    Inside { menu: String, name: String, keys: Option<String>, sure: bool },
    Nowhere { name: String, app: String, keys: Option<&'static str> },
}

fn nth(n: usize) -> String {
    match n {
        1 => "the first".into(),
        2 => "the second".into(),
        3 => "the third".into(),
        n => format!("number {n}"),
    }
}

impl Found {
    pub fn words(&self) -> String {
        match self {
            Found::Here { about, many, at } => {
                let name = quoted(&about.name());
                let mut out = vec![if *many > 1 { format!("There are {many} called {name}. This is {}.", nth(at + 1)) } else { format!("Here's {name}.") }];
                out.extend(about.state().filter(|_| !about.elem.enabled || about.elem.kind != "tab"));
                let keys = about.all_keys();
                if !keys.is_empty() && about.elem.enabled {
                    out.push(format!("{keys} does the same."));
                }
                out.join(" ")
            }
            Found::Inside { menu, name, keys, sure } => {
                let (name, menu) = (quoted(name), quoted(menu));
                let first = if *sure { format!("{name} is in the menu {menu}. Press that first.") } else { format!("{name} isn't showing. It's usually under {menu}, so press that first.") };
                match keys {
                    Some(k) if *sure => format!("{first} {k} does the same."),
                    Some(k) => format!("{first} {k} does the same in most apps."),
                    None => first,
                }
            }
            Found::Nowhere { name, app, keys } => {
                let first = format!("{} isn't showing{}.", quoted(name), inside(app));
                keys.map(|k| format!("{first} {k} does it in most apps.")).unwrap_or(first)
            }
        }
    }
}

/// The line for a step that an AI shows: what it says, or Lens's own words, and what Lens thinks of pressing it.
pub fn step_line(say: Option<&str>, e: &Elem) -> String {
    let own = || format!("{} {}.", if editable(e) { "Type in" } else { "Press" }, if e.name.trim().is_empty() { format!("this {}", e.kind) } else { quoted(&split_keys(&e.name).0) });
    let line = say.map(clean_say).filter(|s| !s.is_empty()).unwrap_or_else(own);
    match mind(e) {
        Some(mind) => format!("{line} {mind}"),
        None => line,
    }
}

/// The line for "the next one" when there is no other.
pub fn only_words(name: &str) -> String {
    format!("That's the only {} here.", quoted(name))
}

/// The line once the ring has gone on to the next thing.
pub fn next_words(name: &str) -> String {
    format!("Now press {}.", quoted(name))
}

/// The line when a menu is open and what was looked for isn't in it.
pub fn lost_words(name: &str, menu: &str) -> String {
    format!("{} isn't in {}.", quoted(name), quoted(menu))
}

/// Whose window something is.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Owner {
    pub app: String,
    /// Who made it, as its file says.
    pub maker: Option<String>,
    /// Its file, and the folder that is in, when the file says nothing about itself.
    pub file: Option<(String, String)>,
}

impl Owner {
    pub fn words(&self) -> String {
        let app = crate::win_mcp::clean_text(&self.app, 80);
        match (self.maker.as_deref().map(|m| crate::win_mcp::clean_text(m, 80)).filter(|m| !m.is_empty()), &self.file) {
            // "Spotify, by Spotify" says nothing twice.
            (Some(m), _) if even(&m) == even(&app) => format!("That's {app}."),
            (Some(m), _) => format!("That's {app}, by {}", sentence(&m, 80)),
            (None, Some((file, folder))) => format!("That's {app}. It doesn't say who made it. Its file is {file}, in {}", sentence(folder, 120)),
            (None, None) => format!("That's {app}. It doesn't say who made it."),
        }
    }
}

/// The keys for something: those the app gives, or those that do it nearly everywhere.
pub fn keys_words(name: &str, app: &str, own: Option<&str>, known: Option<&str>) -> String {
    let name = quoted(name);
    match (own, known) {
        (Some(k), _) => format!("{name} is {k}{}.", inside(app)),
        (None, Some(k)) => format!("{name} is {k} in most apps."),
        (None, None) => format!("{} gives no keys for {name}.", if app.is_empty() { "The app" } else { app }),
    }
}

/// The longest line an AI may say about a step.
pub const SAY_MAX: usize = 140;

/// What an AI says about a step, as it may be shown: one line, no links, not too long.
pub fn clean_say(say: &str) -> String {
    let kept: Vec<&str> = say.split_whitespace().filter(|w| !(w.contains("://") || w.to_ascii_lowercase().starts_with("www."))).collect();
    let line = crate::win_mcp::clean_text(&kept.join(" ").replace(['*', '`', '#'], ""), 400);
    if line.is_empty() { line } else { sentence(&line, SAY_MAX) }
}

/// What a press on this comes to, by its name. Words on a page or in a list are about something, and don't do it.
fn risk_of(e: &Elem) -> risk::Risk {
    if editable(e) || e.kind == "text" || (is_content(e.kind) && e.name.split_whitespace().count() > 4) {
        return risk::Risk::Free;
    }
    [risk::named(&e.name), risk::named(&e.auto_id)].into_iter().max_by_key(risk::Risk::rank).unwrap_or(risk::Risk::Free)
}

/// Lens's own line about a step an AI points at, where Lens would ask before it did the same.
pub fn mind(e: &Elem) -> Option<&'static str> {
    match risk_of(e) {
        risk::Risk::Free => None,
        risk::Risk::Ask(_) => Some("Look it over first: Lens would ask you before it pressed this one."),
        risk::Risk::Never(_) => Some("Look it over first: this one pays or signs in, and Lens never presses those."),
    }
}

/// Lens presses this for nobody.
pub fn never(e: &Elem) -> bool {
    e.password || matches!(risk_of(e), risk::Risk::Never(_))
}

// ------------------------------------------------------------------------------- when it is done

/// How a thing is, as far as that tells whether it has been used.
#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct State {
    pub on: Option<bool>,
    pub open: Option<bool>,
    pub selected: bool,
    pub focused: bool,
    /// A number for what is typed in it: the same as long as that is the same. Never the text itself.
    pub text: u64,
}

/// Somebody who has typed nothing more for this long is done with a field.
const TYPED: u64 = 1_400;

/// Tells when the person has used the thing they were shown.
#[derive(Debug, Clone)]
pub struct Used {
    /// None: the first look tells how it is.
    was: Option<State>,
    /// It is something to type in: pressing it is only the start.
    types: bool,
    down: bool,
    armed: bool,
    text: u64,
    /// When the text in it last changed.
    typed: Option<u64>,
}

impl Used {
    /// `down`: a mouse button is held already.
    pub fn new(was: Option<State>, types: bool, down: bool) -> Used {
        Used { was, types, down, armed: false, text: was.map_or(0, |w| w.text), typed: None }
    }

    /// One look at the mouse. `tapped`: its button went down and up again since the last look. True once the button
    /// has been let go on the thing it went down on.
    pub fn mouse(&mut self, down: bool, tapped: bool, on_it: bool) -> bool {
        let fresh = (down && !self.down) || (tapped && !down && !self.down);
        self.down = down;
        if fresh {
            self.armed = on_it;
        }
        let done = self.armed && !down && on_it;
        if !down {
            self.armed = false;
        }
        done && !self.types
    }

    /// One look at the thing itself, at `now` in ms. True once it was used in some other way, or has been typed in.
    pub fn look(&mut self, s: State, now: u64) -> bool {
        let Some(was) = self.was else {
            (self.was, self.text) = (Some(s), s.text);
            return false;
        };
        if self.types {
            if s.text != self.text {
                (self.text, self.typed) = (s.text, Some(now));
            }
            return self.typed.is_some_and(|at| s.text != was.text && (now.saturating_sub(at) >= TYPED || !s.focused));
        }
        s.on != was.on || s.open != was.open || (s.selected && !was.selected)
    }
}

#[cfg(test)]
mod tests;
