//! Instant commands: "click Save", "type hello in Notepad", "press ctrl+s" read with no model
//! (docs/plans/fast-pc-control.md, wave 2). Pure and unit-tested. The person's own words are the
//! plan: every step here is one they said, and it goes through the same rules, cards and Undo as
//! any other (`needs`, `risk`).
//!
//! It reads only what is plainly a command, and gives back `None` for anything else, so a question
//! goes to the brain instead.

use super::{keys, step, step_words, Step, MAX_STEPS, NTH};
use serde_json::{json, Value};

/// What the person asked for: where, and the steps as `lens_pc_do` takes them.
#[derive(Debug, Clone, PartialEq)]
pub struct Asked {
    /// The app they named; None: the app in front.
    pub window: Option<String>,
    pub steps: Vec<Value>,
    parsed: Vec<Step>,
}

/// The most steps one sentence may hold.
const MAX_SAID: usize = 8;
/// A control's name is short; a longer one is a sentence.
const NAME_WORDS: usize = 8;

/// Reads one sentence. `open` says whether an app of that name has a window open, so "type see you
/// in Paris" isn't taken for an app called Paris.
pub fn read(text: &str, open: &dyn Fn(&str) -> bool) -> Option<Asked> {
    let text = text.trim();
    if text.is_empty() || text.ends_with('?') || text.chars().count() > 600 {
        return None;
    }
    let text = strip(text, &["please ", "lens, ", "can you ", "now "]).unwrap_or(text).trim_end_matches(['.', '!']);
    let (mut window, text) = lead_app(text, open);
    let pieces: Vec<&str> = split_then(text).into_iter().flat_map(split_and).collect();
    if pieces.is_empty() || pieces.len() > MAX_SAID {
        return None;
    }
    let ahead = window.is_some();
    let mut steps = Vec::new();
    for piece in &pieces {
        let mut piece = piece.trim();
        // "type hello in Notepad and press enter" names the app for all of it. Two are two things.
        if let Some((rest, app)) = tail_app(piece, open).filter(|_| !ahead) {
            if window.as_ref().is_some_and(|w| !w.eq_ignore_ascii_case(&app)) {
                return None;
            }
            window = Some(app);
            piece = rest;
        }
        let (piece, times) = times(piece);
        let step = one(piece)?;
        steps.extend(std::iter::repeat_n(step, times));
    }
    if steps.len() > MAX_STEPS {
        return None;
    }
    let parsed = steps.iter().map(step).collect::<Result<Vec<_>, _>>().ok()?;
    Some(Asked { window, steps, parsed })
}

/// "read this window to me", "read Notepad to me": which window to read out. The inner `None` is
/// the app in front.
pub fn reads(text: &str, open: &dyn Fn(&str) -> bool) -> Option<Option<String>> {
    let text = strip(text.trim(), &["please ", "lens, ", "can you ", "now "]).unwrap_or(text.trim()).trim_end_matches(['.', '!', '?']).trim_end();
    if text.eq_ignore_ascii_case("what does this say") || text.eq_ignore_ascii_case("what does it say") {
        return Some(None);
    }
    let rest = strip(text, &["read out ", "read me ", "read "])?;
    let low = rest.to_lowercase();
    let end = [" to me", " out loud", " aloud", " out"].iter().find(|e| low.ends_with(**e));
    let what = end.and_then(|e| rest.get(..rest.len() - e.len())).unwrap_or(rest).trim();
    let name = strip(what, &["the "]).unwrap_or(what);
    if ["this", "it", "this window", "this page", "window", "page", "screen", "what's on screen"].iter().any(|w| name.eq_ignore_ascii_case(w)) {
        return Some(None);
    }
    is_app(name, open).then(|| Some(name.to_string()))
}

impl Asked {
    /// The arguments for `lens_pc_do`, on the view Lens just took of the window.
    pub fn args(&self, view: &str) -> Value {
        json!({ "view": view, "steps": self.steps, "look": false })
    }

    /// Whether it ends in something to type, so words said after it would be typed too.
    pub fn ends_typing(&self) -> bool {
        matches!(self.parsed.last(), Some(Step::Type { .. }))
    }

    /// `Click "Save", then press Ctrl+S`.
    pub fn words(&self) -> String {
        join(&self.parsed, |s| step_words(s, None))
    }

    /// `Clicked "Save", then pressed Ctrl+S`.
    pub fn did(&self) -> String {
        did(&self.parsed)
    }

    /// Whether a window has the first thing that this is about. What comes after that may only show once it was pressed.
    pub fn can_begin(&self, v: &super::View) -> bool {
        match self.parsed.first() {
            Some(Step::Click { on, .. } | Step::Scroll { on: Some(on), .. }) => super::known(Some(v), on, false).is_some(),
            Some(Step::Type { on: Some(on), .. }) => super::known(Some(v), on, true).is_some(),
            _ => true,
        }
    }

    /// Whether it is exactly these steps in that app.
    pub fn is(&self, app: &str, steps: &[Step]) -> bool {
        self.window.as_deref().is_some_and(|w| w.eq_ignore_ascii_case(app)) && self.parsed == steps
    }
}

/// Steps as somebody would say them, for [`read`] to read: `click "Save", then press Ctrl+S`.
pub fn say(steps: &[Step]) -> String {
    small(&join(steps, |s| step_words(s, None)))
}

/// `Clicked "Save", then pressed Ctrl+S`.
pub fn did(steps: &[Step]) -> String {
    join(steps, |s| past(&step_words(s, None)))
}

/// The steps that are said first, in one piece: the same one several times over is said once.
pub fn first(steps: &[Step]) -> &[Step] {
    steps.chunk_by(|a, b| a == b).next().unwrap_or(steps)
}

/// How many pieces it takes to say them.
pub fn pieces(steps: &[Step]) -> usize {
    steps.chunk_by(|a, b| a == b).count()
}

fn join(steps: &[Step], say: impl Fn(&Step) -> String) -> String {
    let said = steps.chunk_by(|a, b| a == b).enumerate().map(|(i, same)| {
        // "Type "ha" twice" would be typed.
        let w = match (same.len(), &same[0]) {
            (1, s) => say(s),
            (n, s @ Step::Type { .. }) => vec![say(s); n].join(", then "),
            (2, s) => format!("{} twice", say(s)),
            (n, s) => format!("{} {n} times", say(s)),
        };
        if i == 0 { w } else { small(&w) }
    });
    said.collect::<Vec<_>>().join(", then ")
}

/// With a small letter at the front.
fn small(words: &str) -> String {
    let mut c = words.chars();
    c.next().map(|f| f.to_ascii_lowercase().to_string() + c.as_str()).unwrap_or_default()
}

/// What a finished batch says to the person: `Ok` when every step ran, `Err` with why it stopped.
/// `text` is the engine's answer, whose first line says how it went.
pub fn outcome(text: &str, did: &str) -> Result<String, String> {
    let line = text.lines().next().unwrap_or("").trim();
    if line.starts_with("Done") {
        return Ok(format!("{did}."));
    }
    // "Did 0 of 1 steps. Stopped at step 1: why": with nothing done, only the why matters.
    let why = match line.split_once("Stopped at step ").and_then(|(_, r)| r.split_once(": ")) {
        Some((_, why)) if line.starts_with("Did 0 of") => why,
        _ => line,
    };
    // Control numbers are for a model: the person never saw any.
    Err(match why.split_once(" Use a number: ") {
        Some((many, which)) => {
            let names: Vec<&str> = which.split("; ").filter_map(|l| l.split('"').nth(1)).collect();
            match names.as_slice() {
                // There is no more of it to say.
                [one, others @ ..] if others.iter().all(|n| n == one) => format!("{many} Say which one, such as the first \"{one}\"."),
                _ => format!("{many} Say more of its name."),
            }
        }
        None => why.to_string(),
    })
}

fn past(words: &str) -> String {
    const PAST: &[(&str, &str)] = &[
        ("Click ", "Clicked "), ("Double-click ", "Double-clicked "), ("Right-click ", "Right-clicked "), ("Type ", "Typed "),
        ("Press ", "Pressed "), ("Scroll ", "Scrolled "), ("Wait ", "Waited "), ("Turn on ", "Turned on "), ("Turn off ", "Turned off "), ("Fill in ", "Filled in "),
        ("Clear ", "Cleared "),
    ];
    PAST.iter().find_map(|(now, then)| words.strip_prefix(now).map(|r| format!("{then}{r}"))).unwrap_or_else(|| words.to_string())
}

/// `text` without the first of these it starts with, whatever its case. All are ASCII.
fn strip<'a>(text: &'a str, starts: &[&str]) -> Option<&'a str> {
    starts.iter().find_map(|p| text.get(..p.len()).filter(|h| h.eq_ignore_ascii_case(p)).map(|_| text[p.len()..].trim_start()))
}

const QUOTES: [char; 3] = ['"', '“', '”'];

/// Splits at "then" outside quotes: "click File, then click Save".
fn split_then(text: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let (mut start, mut quoted) = (0, false);
    let mut skip = 0;
    for (i, c) in text.char_indices() {
        if QUOTES.contains(&c) {
            quoted = !quoted;
        }
        if quoted || i < skip {
            continue;
        }
        for sep in [", and then ", ", then ", " and then ", " then "] {
            if text.get(i..i + sep.len()).is_some_and(|s| s.eq_ignore_ascii_case(sep)) {
                out.push(&text[start..i]);
                start = i + sep.len();
                skip = start;
                break;
            }
        }
    }
    out.push(&text[start..]);
    out
}

/// How a step starts, for "click File and click Save". A button can be called "Save and close".
const STARTS: [&str; 18] = [
    "click ", "double click ", "double-click ", "right click ", "right-click ", "press ", "hit ", "tap ", "type ", "scroll ", "tick ", "untick ", "uncheck ", "fill in ", "wait for ",
    "turn on \"", "turn off \"", "clear \"",
];

/// Splits at "and" where another step plainly starts. What is typed keeps its own "and", but for a
/// key at the end: "type hello and press enter".
fn split_and(piece: &str) -> Vec<&str> {
    let typing = strip(piece.trim_start(), &["type "]).is_some();
    let mut quoted = false;
    for (i, c) in piece.char_indices() {
        if QUOTES.contains(&c) {
            quoted = !quoted;
        }
        if quoted {
            continue;
        }
        for sep in [", and ", " and ", ", "] {
            let Some(next) = piece.get(i..).and_then(|p| p.get(..sep.len()).filter(|s| s.eq_ignore_ascii_case(sep)).map(|_| &p[sep.len()..])) else { continue };
            let cut = if typing { strip(next, &["press ", "hit "]).is_some_and(|k| is_key(times(first_step(k)).0)) } else { strip(next, &STARTS).is_some() };
            if cut {
                let mut out = vec![&piece[..i]];
                out.extend(split_and(next));
                return out;
            }
        }
    }
    vec![piece]
}

/// "enter and click Send" and "enter in Notepad" as far as the key.
fn first_step(said: &str) -> &str {
    let low = said.to_ascii_lowercase();
    let end = [" and ", ", ", " in "].iter().filter_map(|s| low.find(s)).min().unwrap_or(said.len());
    &said[..end]
}

/// "in Notepad, type hello": the app, and the rest.
fn lead_app<'a>(text: &'a str, open: &dyn Fn(&str) -> bool) -> (Option<String>, &'a str) {
    if let Some((app, rest)) = strip(text, &["in "]).and_then(|r| r.split_once(',')) {
        if is_app(app.trim(), open) {
            return (Some(app.trim().to_string()), rest.trim_start());
        }
    }
    (None, text)
}

/// "type hello in Notepad": the step, and the app when one of that name is open.
fn tail_app<'a>(piece: &'a str, open: &dyn Fn(&str) -> bool) -> Option<(&'a str, String)> {
    let at = piece.char_indices().map(|(i, _)| i).filter(|i| piece.get(*i..i + 4).is_some_and(|s| s.eq_ignore_ascii_case(" in "))).last()?;
    let app = piece[at + 4..].trim();
    is_app(app, open).then(|| (piece[..at].trim_end(), app.to_string()))
}

fn is_app(name: &str, open: &dyn Fn(&str) -> bool) -> bool {
    !name.is_empty() && !name.contains(QUOTES) && name.split_whitespace().count() <= 4 && open(name)
}

/// Words for keys everyone knows by what they do.
const KNOWN: &[(&[&str], &str)] = &[
    (&["save", "save it", "save this"], "ctrl+s"),
    (&["copy", "copy it", "copy that", "copy this"], "ctrl+c"),
    (&["paste", "paste it", "paste that"], "ctrl+v"),
    (&["select all", "select everything"], "ctrl+a"),
    (&["new tab", "open a new tab"], "ctrl+t"),
];

/// "press down 3 times" and "click Next twice", as the step and how often. Nothing for what is typed.
fn times(piece: &str) -> (&str, usize) {
    const WORDS: [&str; 9] = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
    if strip(piece, &["type ", "wait ", "fill "]).is_some() {
        return (piece, 1);
    }
    let low = piece.to_ascii_lowercase();
    if let Some(rest) = low.strip_suffix(" twice") {
        return (&piece[..rest.len()], 2);
    }
    let said = low.strip_suffix(" times").and_then(|s| s.rsplit_once(' '));
    let n = said.and_then(|(rest, n)| n.parse().ok().or_else(|| WORDS.iter().position(|w| *w == n).map(|i| i + 2)).map(|n: usize| (rest.len(), n)));
    n.filter(|(_, n)| (1..=MAX_STEPS).contains(n)).map_or((piece, 1), |(end, n)| (&piece[..end], n))
}

/// Which one of several: `the second "Open"`, "the last Reply". `None`: it is part of a name, as in "the first name field".
fn which(said: &str) -> Option<(i32, &str)> {
    const NAMES: &[&str] = &[
        "name", "names", "one", "ones", "page", "line", "row", "column", "slide", "sheet", "item", "tab", "button", "link", "icon", "menu", "box", "field", "step", "day", "week", "month", "year", "word", "record", "section",
        "cell", "result", "message", "file", "picture", "photo", "aid", "person", "class", "half", "quarter",
    ];
    let (word, name) = strip(said, &["the "])?.split_once(' ')?;
    let low = word.to_ascii_lowercase();
    let nth = NTH.iter().position(|n| low == *n).map(|i| i as i32 + 1).or_else(|| (low == "last").then_some(-1)).or_else(|| {
        let n = ["st", "nd", "rd", "th"].iter().find_map(|end| low.strip_suffix(end))?;
        n.parse().ok().filter(|n| (1..=99).contains(n))
    })?;
    let name = name.trim();
    (name.starts_with(QUOTES) || !name.split(' ').next().is_some_and(|w| NAMES.iter().any(|n| w.eq_ignore_ascii_case(n)))).then_some((nth, name))
}

/// `step` on what they say: `the Save button`, `the second "Open"`.
fn on(mut step: Value, said: &str) -> Option<Value> {
    let said = said.trim();
    let (name, nth) = which(said).map_or((said, None), |(nth, name)| (name, Some(nth)));
    step["on"] = json!(control(name)?);
    if let Some(nth) = nth {
        step["nth"] = json!(nth);
    }
    Some(step)
}

fn one(piece: &str) -> Option<Value> {
    let low = piece.to_lowercase();
    if let Some((_, k)) = KNOWN.iter().find(|(said, _)| said.contains(&low.as_str())) {
        return Some(json!({ "do": "key", "keys": k }));
    }
    if let Some(rest) = strip(piece, &["double click on ", "double-click on ", "double click ", "double-click "]) {
        return on(json!({ "do": "click", "button": "double" }), rest);
    }
    if let Some(rest) = strip(piece, &["right click on ", "right-click on ", "right click ", "right-click "]) {
        return on(json!({ "do": "click", "button": "right" }), rest);
    }
    // "Check the weather" is no tick box, so that word needs a name in quotes or a box after it.
    let boxed = |rest: &str| rest.trim().ends_with(QUOTES) || [" box", " checkbox", " tickbox"].iter().any(|k| rest.to_ascii_lowercase().trim_end().ends_with(k));
    if let Some(rest) = strip(piece, &["tick ", "tick off "]).or_else(|| strip(piece, &["check "]).filter(|r| boxed(r))) {
        return on(json!({ "do": "click", "set": true }), rest);
    }
    if let Some(rest) = strip(piece, &["untick ", "uncheck "]) {
        return on(json!({ "do": "click", "set": false }), rest);
    }
    // Without quotes these are about Lens and Windows: "turn on dark mode", "clear the desktop".
    let quoted = |r: &&str| r.starts_with(QUOTES) && r.ends_with(QUOTES) || which(r).is_some_and(|(_, name)| name.starts_with(QUOTES) && name.ends_with(QUOTES));
    if let Some(rest) = strip(piece, &["turn on ", "switch on "]).filter(quoted) {
        return on(json!({ "do": "click", "set": true }), rest);
    }
    if let Some(rest) = strip(piece, &["turn off ", "switch off "]).filter(quoted) {
        return on(json!({ "do": "click", "set": false }), rest);
    }
    if let Some(rest) = strip(piece, &["clear "]).filter(quoted) {
        return on(json!({ "do": "type", "text": "", "replace": true }), rest);
    }
    if let Some(rest) = strip(piece, &["fill in ", "fill out ", "fill "]) {
        let (field, text) = filled(rest)?;
        return on(json!({ "do": "type", "text": text, "replace": true }), field);
    }
    if let Some(rest) = strip(piece, &["press ", "hit "]) {
        let (chord, plus) = chord(rest);
        // A known key, or one with Ctrl or Alt: refusals (the Windows key) are the person's to hear.
        if keys::parse(&chord).is_ok() {
            return Some(json!({ "do": "key", "keys": chord }));
        }
        // Keys Lens doesn't press (the Windows key, Alt+Tab) are never a control's name.
        if plus {
            return None;
        }
    }
    if let Some(rest) = strip(piece, &["click on ", "click ", "press on ", "press ", "tap on ", "tap "]) {
        return on(json!({ "do": "click" }), rest);
    }
    if let Some(rest) = strip(piece, &["type "]) {
        if low.starts_with("type of ") {
            return None;
        }
        let (text, field) = typed(rest)?;
        let step = json!({ "do": "type", "text": text });
        return field.map_or(Some(step.clone()), |f| on(step, f));
    }
    if let Some(rest) = strip(&low, &["scroll "]) {
        let (dir, much) = rest.split_once(' ').unwrap_or((rest, ""));
        let by = match much {
            "" => 5,
            "a bit" | "a little" => 2,
            "a lot" | "more" | "far" => 15,
            _ => return None,
        };
        return match dir {
            "down" => Some(json!({ "do": "scroll", "by": by })),
            "up" => Some(json!({ "do": "scroll", "by": -by })),
            _ => None,
        };
    }
    if let Some(rest) = strip(piece, &["wait for "]) {
        return Some(json!({ "do": "wait", "for": control(rest)?.trim_start_matches('=') }));
    }
    None
}

/// "the enter key" and "ctrl s" as `keys` writes them, and whether they were said with a plus.
fn chord(said: &str) -> (String, bool) {
    let said = said.trim().to_lowercase();
    let said = said.strip_prefix("the ").unwrap_or(&said);
    let said = said.strip_suffix(" key").unwrap_or(said).replace(" + ", "+").replace("page up", "pageup").replace("page down", "pagedown");
    // "ctrl s" is said as often as "ctrl+s".
    (said.split_whitespace().collect::<Vec<_>>().join("+"), said.contains('+'))
}

fn is_key(said: &str) -> bool {
    keys::parse(&chord(said).0).is_ok()
}

/// "the Save button" and "\"Save\"" as the name Lens looks for. The "=" keeps a control called 7
/// from being read as control number 7: the person has seen no numbers.
fn control(said: &str) -> Option<String> {
    let said = said.trim();
    let quoted = said.starts_with(QUOTES) && said.ends_with(QUOTES);
    let mut name = said.trim_matches(QUOTES).trim();
    if !quoted {
        name = strip(name, &["the "]).unwrap_or(name);
        for kind in [" button", " link", " tab", " checkbox", " box", " menu", " field"] {
            let cut = name.len().saturating_sub(kind.len());
            if cut > 0 && name.get(cut..).is_some_and(|e| e.eq_ignore_ascii_case(kind)) {
                name = name[..cut].trim().trim_matches(QUOTES);
                break;
            }
        }
        // "click on it" names nothing.
        if ["it", "that", "this", "here", "there", "me"].iter().any(|w| name.eq_ignore_ascii_case(w)) {
            return None;
        }
    }
    (!name.is_empty() && name.split_whitespace().count() <= NAME_WORDS).then(|| format!("={name}"))
}

/// What to type, and the field it goes in: `"Ada" into Name`, `hello into the search box`.
fn typed(said: &str) -> Option<(&str, Option<&str>)> {
    let said = said.trim();
    if said.starts_with(QUOTES) {
        let inner = said.trim_start_matches(QUOTES);
        // `"Hello" into "Subject"`: the field can have quotes of its own.
        let into = [" into ", " in "].iter().filter_map(|w| inner.rfind(w)).filter(|at| inner[..*at].ends_with(QUOTES)).max();
        let end = into.map_or_else(|| inner.rfind(QUOTES), |at| inner[..at].rfind(QUOTES))?;
        let after = inner[end..].trim_start_matches(QUOTES).trim();
        let field = match after {
            "" => None,
            _ => Some(strip(after, &["into ", "in "])?),
        };
        let text = &inner[..end];
        return (!text.is_empty()).then_some((text, field));
    }
    if let Some(at) = said.to_ascii_lowercase().rfind(" into ") {
        let field = &said[at + 6..];
        if control(field).is_some() {
            return Some((said[..at].trim(), Some(field)));
        }
    }
    (!said.is_empty()).then_some((said, None))
}

/// The field and what goes into it: `"Name" with "Ada"`. One of them has to be in quotes: "fill in the form with my
/// address" is for somebody who knows the address.
fn filled(said: &str) -> Option<(&str, &str)> {
    let mut quoted = false;
    let at = said.char_indices().find(|(i, c)| {
        quoted ^= QUOTES.contains(c);
        !quoted && said[*i..].get(..6).is_some_and(|w| w.eq_ignore_ascii_case(" with "))
    });
    let (field, text) = at.map(|(i, _)| (said[..i].trim(), said[i + 6..].trim()))?;
    let bare = text.trim_matches(QUOTES);
    (!bare.is_empty() && (field.ends_with(QUOTES) || text.starts_with(QUOTES))).then_some((field, bare))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn said(text: &str) -> Option<Asked> {
        read(text, &|app| ["notepad", "edge", "file explorer"].contains(&app.to_lowercase().as_str()))
    }
    fn steps(text: &str) -> Value {
        json!(said(text).unwrap_or_else(|| panic!("not read: {text}")).steps)
    }

    #[test]
    fn plain_commands_become_steps() {
        assert_eq!(steps("click Save"), json!([{ "do": "click", "on": "=Save" }]));
        assert_eq!(steps("Click on the Save button."), json!([{ "do": "click", "on": "=Save" }]));
        assert_eq!(steps("press 7"), json!([{ "do": "click", "on": "=7" }]), "a calculator's 7, not control number 7");
        assert_eq!(steps("double click \"Trip notes\""), json!([{ "do": "click", "on": "=Trip notes", "button": "double" }]));
        assert_eq!(steps("press ctrl s"), json!([{ "do": "key", "keys": "ctrl+s" }]));
        assert_eq!(steps("press the enter key"), json!([{ "do": "key", "keys": "enter" }]));
        assert_eq!(steps("save"), json!([{ "do": "key", "keys": "ctrl+s" }]));
        assert_eq!(steps("scroll up a bit"), json!([{ "do": "scroll", "by": -2 }]));
        assert_eq!(steps("type Hello There"), json!([{ "do": "type", "text": "Hello There" }]), "its case is kept");
        assert_eq!(steps("type Ada into the Name field"), json!([{ "do": "type", "text": "Ada", "on": "=Name" }]));
    }

    #[test]
    fn a_box_is_ticked_only_when_it_isnt() {
        assert_eq!(steps("tick Word Wrap"), json!([{ "do": "click", "set": true, "on": "=Word Wrap" }]));
        assert_eq!(steps("untick the Status bar box"), json!([{ "do": "click", "set": false, "on": "=Status bar" }]));
        assert_eq!(steps("check \"Match case\""), json!([{ "do": "click", "set": true, "on": "=Match case" }]));
        assert_eq!(steps("check the Match case box"), json!([{ "do": "click", "set": true, "on": "=Match case" }]));
        let a = said("click \"Format\" in Notepad, then tick \"Word Wrap\"").unwrap();
        assert_eq!((a.window.as_deref(), a.words().as_str()), (Some("Notepad"), "Click \"Format\", then turn on \"Word Wrap\""));
        assert_eq!(a.did(), "Clicked \"Format\", then turned on \"Word Wrap\"");
        assert_eq!(steps("turn on \"Bold\" and turn off \"Match case\""), json!([{ "do": "click", "set": true, "on": "=Bold" }, { "do": "click", "set": false, "on": "=Match case" }]));
        for t in ["check the weather", "check my mail", "check for updates", "check this out", "turn on dark mode", "turn off the Dock", "clear the desktop"] {
            assert_eq!(said(t), None, "{t}");
        }
    }

    #[test]
    fn a_field_is_filled_in() {
        assert_eq!(steps("fill in \"Name\" with \"Ada\""), json!([{ "do": "type", "text": "Ada", "replace": true, "on": "=Name" }]));
        assert_eq!(steps("fill in the Name field with \"Ada Lovelace\""), json!([{ "do": "type", "text": "Ada Lovelace", "replace": true, "on": "=Name" }]));
        let a = said("fill in \"Pay with\" with \"a card\" in Edge, then press tab").unwrap();
        assert_eq!((a.window.as_deref(), a.words().as_str()), (Some("Edge"), "Fill in \"Pay with\" with \"a card\", then press Tab"));
        assert_eq!(steps("clear \"Name\""), json!([{ "do": "type", "text": "", "replace": true, "on": "=Name" }]));
        assert_eq!(said("clear \"Name\" in Edge").unwrap().did(), "Cleared \"Name\"");
        for t in ["fill in the form with my address", "fill in this form", "fill the bath with water"] {
            assert_eq!(said(t), None, "{t}");
        }
        // Quotes round both.
        assert_eq!(steps("type \"Ada\" into \"Name\""), json!([{ "do": "type", "text": "Ada", "on": "=Name" }]));
        assert_eq!(steps("type \"go into \"town\"\""), json!([{ "do": "type", "text": "go into \"town\"" }]));
    }

    #[test]
    fn one_of_several() {
        assert_eq!(steps("click the second \"Open\""), json!([{ "do": "click", "on": "=Open", "nth": 2 }]));
        assert_eq!(steps("click the last Reply button"), json!([{ "do": "click", "on": "=Reply", "nth": -1 }]));
        assert_eq!(steps("double click the 12th \"notes\""), json!([{ "do": "click", "button": "double", "on": "=notes", "nth": 12 }]));
        assert_eq!(steps("type \"Ada\" into the second \"Name\""), json!([{ "do": "type", "text": "Ada", "on": "=Name", "nth": 2 }]));
        assert_eq!(said("click the second \"Open\" in Notepad").unwrap().words(), "Click the second \"Open\"");
        assert_eq!(said("click the 22nd \"Open\"").unwrap().did(), "Clicked the 22nd \"Open\"");
        // These are names.
        assert_eq!(steps("type Ada into the First name field"), json!([{ "do": "type", "text": "Ada", "on": "=First name" }]));
        assert_eq!(steps("click the Last page button"), json!([{ "do": "click", "on": "=Last page" }]));
        assert_eq!(steps("click Second opinion"), json!([{ "do": "click", "on": "=Second opinion" }]));
    }

    #[test]
    fn several_times() {
        assert_eq!(said("press down 3 times").unwrap().steps, vec![json!({ "do": "key", "keys": "down" }); 3]);
        assert_eq!(said("press tab twice, then press enter").unwrap().words(), "Press Tab twice, then press Enter");
        assert_eq!(said("click Next four times").unwrap().did(), "Clicked \"Next\" 4 times");
        assert_eq!(said("type hello and press enter twice").unwrap().steps.len(), 3);
        assert_eq!(steps("type it three times"), json!([{ "do": "type", "text": "it three times" }]));
        assert_eq!(said("press down 15 times, then press up 15 times"), None, "more than one go holds");
    }

    #[test]
    fn a_window_to_read_out() {
        let r = |t: &str| reads(t, &|app| app.eq_ignore_ascii_case("notepad"));
        for t in ["read this to me", "Read this window", "please read the page aloud", "read it out loud", "what does this say?"] {
            assert_eq!(r(t), Some(None), "{t}");
        }
        assert_eq!(r("read Notepad to me"), Some(Some("Notepad".into())));
        for t in ["read", "read the news", "read that back", "read me a story", "reading list"] {
            assert_eq!(r(t), None, "{t}");
        }
    }

    #[test]
    fn several_steps_and_the_app() {
        let a = said("click File, then click Save in Notepad").unwrap();
        assert_eq!((a.window.as_deref(), a.steps.len()), (Some("Notepad"), 2));
        assert_eq!(a.words(), "Click \"File\", then click \"Save\"");
        assert_eq!(a.did(), "Clicked \"File\", then clicked \"Save\"");
        assert_eq!(a.args("v3")["view"], "v3");
        let a = said("in file explorer, scroll down").unwrap();
        assert_eq!(a.window.as_deref(), Some("file explorer"));
        // Quotes hold what looks like more steps, or an app.
        assert_eq!(steps("type \"first this, then that in Notepad\""), json!([{ "do": "type", "text": "first this, then that in Notepad" }]));
    }

    #[test]
    fn and_joins_steps_too() {
        assert_eq!(said("click File and click Save").unwrap().words(), "Click \"File\", then click \"Save\"");
        assert_eq!(said("Type hello and press enter").unwrap().words(), "Type \"hello\", then press Enter");
        assert_eq!(said("click To, type Ada, and press tab").unwrap().steps.len(), 3);
        let a = said("type hello in Notepad and hit enter and click Send").unwrap();
        assert_eq!((a.window.as_deref(), a.words().as_str()), (Some("Notepad"), "Type \"hello\", then press Enter, then click \"Send\""));
        assert_eq!(said("type hello and press enter in Notepad").unwrap().window.as_deref(), Some("Notepad"));
        assert!(said("click Save in Notepad, then click OK in Edge").is_none(), "two apps are two things");
        // One name, or words to type.
        assert_eq!(steps("click Save and close"), json!([{ "do": "click", "on": "=Save and close" }]));
        assert_eq!(steps("type salt and pepper"), json!([{ "do": "type", "text": "salt and pepper" }]));
        assert_eq!(steps("type click Save and click OK"), json!([{ "do": "type", "text": "click Save and click OK" }]));
        assert_eq!(steps("type press release and hit songs"), json!([{ "do": "type", "text": "press release and hit songs" }]));
        assert!(said("type hello").unwrap().ends_typing() && !said("type hello and press enter").unwrap().ends_typing());
    }

    #[test]
    fn a_place_is_not_an_app() {
        let a = said("type see you in Paris").unwrap();
        assert_eq!((a.window, a.steps[0]["text"].as_str()), (None, Some("see you in Paris")));
        assert_eq!(steps("click Log in"), json!([{ "do": "click", "on": "=Log in" }]));
    }

    #[test]
    fn talk_is_left_to_the_brain() {
        for t in [
            "", "hello", "how do I click Save?", "what is on my screen", "write me a poem", "type of dog", "hit me with a joke", "click it", "scroll through my photos",
            "save my work and close everything", "press win+r then do something odd", "click the third blue thing next to the picture of the big old cat",
        ] {
            assert_eq!(said(t), None, "{t}");
        }
        assert_eq!(said("click über, dann “Öffnen”").map(|a| a.steps.len()), Some(1), "other alphabets don't break it");
        assert!(said("ÄÖÜ").is_none());
    }

    #[test]
    fn a_batch_ends_in_one_plain_line() {
        assert_eq!(outcome("Done: 2 steps.\nmore", "Clicked \"Save\" in Notepad"), Ok("Clicked \"Save\" in Notepad.".into()));
        assert_eq!(outcome("Did 0 of 1 steps. Stopped at step 1: No control called \"Save\": try another.\nv3", "x"), Err("No control called \"Save\": try another.".into()));
        assert_eq!(outcome("Did 0 of 1 steps. Stopped at step 1: 2 things fit \"Save\". Use a number: 3 button \"Save as\"; 9 button \"Save all\"", "x"), Err("2 things fit \"Save\". Say more of its name.".into()));
        assert_eq!(outcome("Did 0 of 1 steps. Stopped at step 1: 2 things fit \"Delete\". Use a number: 3 button \"Delete\"; 9 button \"Delete\" (off)", "x"), Err("2 things fit \"Delete\". Say which one, such as the first \"Delete\".".into()));
        assert_eq!(steps("click the first \"Delete\""), json!([{ "do": "click", "on": "=Delete", "nth": 1 }]), "and that is understood");
        assert!(outcome("Did 1 of 2 steps. Stopped at step 2: it moved.", "x").unwrap_err().starts_with("Did 1 of 2"));
    }
}
