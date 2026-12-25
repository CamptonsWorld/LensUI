//! "Watch me" (docs/plans/buddy-watches-you.md): the person does something once, and Lens writes down what they pressed as
//! sentences that it can do again. This is what they say for it: to begin, while Lens watches, and about what it learned.
//! [`notes`] makes the steps. Both are pure, and tested here.
//!
//! Only the person's own sentence starts it. It is no tool, no step of a routine, and no AI and no other app can ask for it.

use super::show::{as_said, even, without_leads};
use crate::ai::said::{fits, left, pattern, Way};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

pub mod hands;
pub mod notes;
pub mod session;

/// Lens among the apps that something is pressed in.
pub const LENS: &str = "Lens";
/// The title of the window that says that Lens watches.
pub const BAR_TITLE: &str = "Lens is watching";

/// A part of Windows that other things are opened from, and no app by itself: Start, search, the taskbar and its panels, the
/// way from one window to the next, the Run box. `exe` in small letters, `class` of the window itself.
pub fn of_windows(exe: &str, class: &str) -> bool {
    const PARTS: &[&str] =
        &["searchhost.exe", "searchapp.exe", "searchui.exe", "startmenuexperiencehost.exe", "shellexperiencehost.exe", "shellhost.exe", "lockapp.exe", "logonui.exe", "textinputhost.exe"];
    const FILES: &[&str] = &["CabinetWClass", "ExploreWClass", "OperationStatusWindow"];
    PARTS.contains(&exe) || exe == "explorer.exe" && !FILES.contains(&class)
}

/// What somebody says while Lens watches.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum WatchWord {
    /// That was all of it.
    Done,
    /// The last thing doesn't count.
    Back,
    /// Watch no longer. What there is stays until they say what to do with it, so nobody loses anything by the wrong word.
    Stop,
    /// Watch no longer, and forget all of it.
    Drop,
}

/// Words used all over the sentences below.
const PARTS: &[(&str, &str)] = &[
    ("{show}", "[let me [show|teach]|ill [show|teach]|i will [show|teach]|im going to [show|teach]|i am going to [show|teach]|i want to [show|teach]|id like to [show|teach]|i would like to [show|teach]|can i [show|teach]|may i [show|teach]|time to [show|teach]] you"),
    ("{this}", "[this|that|it|something]"),
    ("{closely}", "[|closely|carefully|and learn|and learn it|and remember|and remember it|and take notes|now]"),
];

/// Without a name for what comes.
const START: &[&str] = &[
    "watch me[| {closely}]",
    "watch me [do|as i do|while i do] {this}[| {closely}]",
    "watch [this|and learn|closely|carefully|me and learn]",
    "watch [what|how] i do[| {this}| things][| {closely}]",
    "[look at|note|note down|write down|take notes of|take note of|follow|record|remember|memorise|memorize|pay attention to] [what im doing|what i am doing|what i do|how i do {this}|what i do now]",
    "learn [this|from me|from this|by watching[| me]|from watching me|from what i do|what i do|how i do {this}|how to do {this}|by example]",
    "{show}[| {this}| a trick| something new| how| how to do {this}| how i do {this}| how its done| how it is done| how it works| what i do]",
    "[make|create|record|build] [a|me a|a new] [routine|macro] [from|of|out of] what i do",
    "[record|make|create] [a|a new|me a] macro",
    "[|let me ]teach you[| {this}| something new]",
];

/// With what they are about to do, as what comes before it.
const START_NAMED: &[&str] = &[
    "watch me [do|as i do|while i do|as i|while i] ",
    "watch how [i|to|you|we] [do |]",
    "learn how [i|to|we|you] [do |]",
    "learn to do ",
    "[remember|note|memorise|memorize] how [i|to|we|you] [do |]",
    "{show} how [i|to|we|you] [do |]",
];
/// "Watch me" with a verb. Only one of something that is done on a PC: "watch me dance" is about something else.
const DOES: &[&str] = &[
    "add", "attach", "back up", "book", "change", "check", "clean", "clean up", "close", "convert", "copy", "create", "download", "edit", "empty", "export", "file", "fill in", "fill out", "find", "format", "forward",
    "import", "insert", "join", "log", "log in", "log in to", "make", "merge", "move", "open", "paste", "post", "prepare", "print", "publish", "rename", "reply", "resize", "run", "save", "scan", "search", "send",
    "set", "set up", "share", "sign in", "sort", "split", "start", "switch", "tidy", "turn off", "turn on", "update", "upload", "write", "zip",
];

const DONE: &[&str] = &[
    "[|im |i am |all |were |we are |thats me |ok |right ][done|finished]",
    "[thats|that is|that was] [it|all|all of it|everything|how|how its done|how i do it|how you do it|how to do it|the whole thing|the end]",
    "[|and ][done|finish|finished|end|end it|the end|that will do|thatll do|enough|thats enough|got it|got that|did you get [that|it|all that]|you got it|there you go|there you have it|voila]",
    "[|you can ]stop [watching|looking|recording|learning|taking notes][| me| now]",
    "[what did|what have] you [learn|learned|learnt|got|get|note|noted|see|seen]",
];
const BACK: &[&str] = &[
    "[forget|drop|skip|remove|delete|ignore|scratch|undo|cross out|strike] [the last|that last|the last one|that|that one|this one|the last step|that step|the last bit|that last one|that last step]",
    "[leave|take] [the last one|that|that one|the last step|that step|it] [out|off|away|back]",
    "[leave|take] [out|off|away|back] [the last one|that|that one|the last step|that step]",
    "[|no ]not [that|that one|the last one|this one]",
    "[dont|do not] [count|note|write down|keep|include] [that|that one|the last one|it|this one]",
    "[that|that one|the last one|this one] [doesnt|does not|didnt|did not|shouldnt|should not] count",
    "[|oops ][that|the last one] was [wrong|a mistake|the wrong one|an accident|by accident|by mistake|not it]",
    "[without|except|but not] [that|that one|the last one]",
    "[|oops ][wrong one|my mistake|i misclicked|misclick|oops]",
];
const STOP: &[&str] = &["[stop|stop it|halt|abort|quit|end now|stop now|thats enough now]"];
const DROP: &[&str] = &[
    "[cancel|cancel it|cancel that|never mind|nevermind|forget it|forget everything|forget all of it|forget all that|forget the lot|drop it|start over|throw it away|dont bother|do not bother]",
    "[dont|do not|stop and dont] [keep|save|remember] [it|any of it|anything|this]",
];

/// About what it learned, once it is over and as long as that waits for them.
const KEEP: &[&str] = &[
    "[|yes |yes please |sure |ok |yeah |and ][keep|save|store|remember] [it|that|this|them|those|all of it|all of them|the steps|the routine][| for me]",
    "[|yes |sure |ok |yeah ][keep|make|turn] [it|that|this] [|into |as ]a routine",
    "[|yes |sure |ok |yeah ]keep",
];
/// With the name behind it.
const KEEP_AS: &[&str] = &[
    "[|yes |sure |ok |yeah |and ][keep|save|store|remember] [it|that|this|them|those|the steps|the routine] [as|under|under the name|under the name of|with the name|and call it|and name it|called|named] ",
    "[|yes |ok |and |lets |you can |no ][call|name] [it|that|this|them|the routine|this one|that one] ",
    "[|and ][its|the] name is ",
    "[|and ][its|thats|it is|that is] called ",
];
const REPLACE: &[&str] = &["[|yes |yes please |sure |ok |yeah ][replace|overwrite|change|update] [it|that|that one|the old one|the other one|this one]", "[|yes |sure |ok |yeah ][use|keep|take] [the new one|this one]"];
/// There is a routine of that name, and both are wanted.
const BOTH: &[&str] = &["[|yes |sure |ok |yeah |no ][keep|save|leave] both[| of them]", "[|yes |sure |ok ]both[| of them]", "[|yes |ok |no |just ][keep|save] it as well"];
const TRY: &[&str] = &[
    "[|and |ok |now ][do|run|try|test|play] [it|that|this|them|all of it|the steps|the routine][| now| again| once| yourself| for me| out| once more| one time| back| right now]",
    "try",
    "[|and |ok |now |and now ][your turn|you try|you do it|you try it][| now| yourself| once]",
    "you",
    "[can|could] you do [it|that|this][| now| yourself| for me| again]",
    "[|let me see ][you do it|if you can do it|that you can do it]",
];
const LIST: &[&str] = &[
    "what [did|have] you [learn|learned|learnt|note|noted|get|got|see|seen|write down]",
    "[show|read|tell|list|give] [|me |me all |me again ][the steps|the list|the steps again|the list again|what you learned|what you learnt|what you noted]",
    "[what|which] [steps|are the steps|were the steps][| are there| do you have| did you note| again]",
];
const FORGET: &[&str] = &["[no|nope|no thanks|no thank you|dont|throw it out|bin it|discard it|discard that|delete it|delete that|delete all of it|leave it|let it go|get rid of it|i dont need it|i dont want it]"];
/// With which one behind it.
const WITHOUT: &[&str] = &["[|and |but ][leave out|take out|forget|drop|remove|delete|skip|cross out|strike|without|not|except] [|the ]"];

/// What a sentence wants of watching.
#[derive(Debug, Clone, PartialEq)]
pub enum Wish {
    /// To begin, with the name they gave it.
    Start(Option<String>),
    /// Something while Lens watches.
    Word(WatchWord),
    /// To have what it learned kept, under the name they gave it or its own.
    Keep(Option<String>),
    /// There is a routine of that name, and this one is to take its place.
    Replace,
    /// There is a routine of that name, and this one gets a number behind its own.
    Both,
    /// To have it done, before it is kept.
    Try,
    /// To hear the steps again.
    List,
    /// Without this one of them, or the last.
    Without(Option<usize>),
    Forget,
}

/// `watching`: Lens does now. `learned`: something waits for them to keep it or not.
pub fn wish(text: &str, watching: bool, learned: bool) -> Option<Wish> {
    let about = if watching { word(text).map(Wish::Word) } else { learned.then(|| after(text)).flatten() };
    about.or_else(|| start(text).map(Wish::Start))
}

fn after(text: &str) -> Option<Wish> {
    if text.chars().count() > 160 {
        return None;
    }
    let whole = even(text);
    let all = without_leads(&whole);
    let last = ends(all);
    let after = &said().after;
    let is = |w: &Wish| after.iter().any(|(wish, ways)| wish == w && [all, last].iter().any(|s| fits(ways, s)));
    if let Some(w) = [Wish::Try, Wish::Replace, Wish::Both, Wish::Keep(None), Wish::List].into_iter().find(|w| is(w)) {
        return Some(w);
    }
    if let Some(name) = said().keep_as.iter().flat_map(|w| left(w, last)).min_by_key(|rest| rest.len()).filter(|n| !n.is_empty() && *n != "a day") {
        return (name.split(' ').count() <= NAME_WORDS).then(|| Wish::Keep(Some(name_of(&as_said(text, name)))));
    }
    if let Some(which) = said().without.iter().flat_map(|w| left(w, last)).find_map(which_step) {
        return Some(Wish::Without(Some(which)));
    }
    match word(text) {
        Some(WatchWord::Back) => Some(Wish::Without(None)),
        Some(WatchWord::Drop) => Some(Wish::Forget),
        _ => is(&Wish::Forget).then_some(Wish::Forget),
    }
}

/// "Step 3", "number three", "the third one", "the third step".
fn which_step(rest: &str) -> Option<usize> {
    const NUMBERS: &str = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty";
    let one = |s: &str| {
        let s = ["st", "nd", "rd", "th"].iter().find_map(|end| s.strip_suffix(end)).filter(|n| n.parse::<usize>().is_ok()).unwrap_or(s);
        s.parse().ok().or_else(|| NUMBERS.split(' ').position(|n| n == s).map(|i| i + 1)).filter(|n| (1..100).contains(n))
    };
    let nth = |s: &str| super::NTH.iter().position(|n| *n == s).map(|i| i + 1).or_else(|| one(s).filter(|_| s.ends_with(['t', 'd', 'h'])));
    let named = ["step number ", "step ", "number "].iter().find_map(|l| rest.strip_prefix(l));
    named.and_then(one).or_else(|| [" step", " one"].iter().find_map(|end| rest.strip_suffix(end)).and_then(nth))
}

struct Said {
    start: Vec<Way>,
    named: Vec<Way>,
    words: [(WatchWord, Vec<Way>); 4],
    after: [(Wish, Vec<Way>); 6],
    keep_as: Vec<Way>,
    without: Vec<Way>,
}

fn said() -> &'static Said {
    static SAID: OnceLock<Said> = OnceLock::new();
    let all = |says: &[&str]| -> Vec<Way> { says.iter().map(|s| pattern(&PARTS.iter().fold(s.to_string(), |s, (part, words)| s.replace(part, words)))).collect() };
    SAID.get_or_init(|| Said {
        start: all(START),
        named: all(START_NAMED),
        words: [(WatchWord::Drop, all(DROP)), (WatchWord::Back, all(BACK)), (WatchWord::Done, all(DONE)), (WatchWord::Stop, all(STOP))],
        after: [(Wish::Keep(None), all(KEEP)), (Wish::Replace, all(REPLACE)), (Wish::Both, all(BOTH)), (Wish::Try, all(TRY)), (Wish::List, all(LIST)), (Wish::Forget, all(FORGET))],
        keep_as: all(KEEP_AS),
        without: all(WITHOUT),
    })
}

/// A name is short, and a longer one is a sentence about something else.
const NAME_WORDS: usize = 9;
/// What a name can have in front of it that is no part of it.
const ARTICLES: &[&str] = &["the ", "my ", "a ", "an ", "our ", "this ", "that ", "some "];

/// "Watch me", "learn this", "let me show you how to make a page break": they want to do something once, for Lens to learn.
/// With the name they gave it, as they wrote it. `None`: the sentence is about something else.
pub fn start(text: &str) -> Option<Option<String>> {
    if text.chars().count() > 160 {
        return None;
    }
    let whole = even(text);
    let s = without_leads(&whole);
    let s = s.strip_prefix("and ").unwrap_or(s);
    if fits(&said().start, s) {
        return Some(None);
    }
    let said_so = said().named.iter().flat_map(|w| left(w, s)).min_by_key(|rest| rest.len());
    let name = said_so.or_else(|| ["watch me ", "learn to "].iter().find_map(|l| s.strip_prefix(l)).filter(|rest| does(rest)))?;
    let name = [" now", " for you", " again", " please", " once"].iter().find_map(|end| name.strip_suffix(end)).unwrap_or(name).trim();
    // "Learn how to do it" has said nothing yet.
    let bare = ARTICLES.iter().find_map(|a| name.strip_prefix(a)).unwrap_or(name);
    if bare.is_empty() || ["it", "this", "that", "something", "things", "stuff", "one thing"].contains(&bare) {
        return Some(None);
    }
    (name.split(' ').count() <= NAME_WORDS).then(|| Some(name_of(&as_said(text, bare))))
}

/// Something that is done on a PC.
fn does(rest: &str) -> bool {
    DOES.iter().any(|d| rest.strip_prefix(d).is_some_and(|more| more.is_empty() || more.starts_with(' ')))
}

/// A name as it is kept: "Weekly report".
pub fn name_of(said: &str) -> String {
    let said = crate::win_mcp::clean_text(said.trim().trim_matches(['"', '“', '”', '\'', '.', '!', ',']), 60);
    let mut c = said.trim().chars();
    c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

/// Without the word that some people end a sentence with.
fn ends(all: &str) -> &str {
    [" please", " thanks", " thank you", " now", " buddy", " lens"].iter().find_map(|end| all.strip_suffix(end)).unwrap_or(all)
}

/// What they say while Lens watches. Only then: "done" and "that's it" are about anything at other times.
pub fn word(text: &str) -> Option<WatchWord> {
    if text.chars().count() > 80 {
        return None;
    }
    let whole = even(text);
    let all = without_leads(&whole);
    let last = ends(all);
    let said = &said().words;
    [all, last].iter().find_map(|s| said.iter().find(|(_, ways)| fits(ways, s)).map(|(w, _)| *w))
}

#[cfg(test)]
mod tests;
