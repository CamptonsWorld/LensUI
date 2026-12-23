//! Instant commands: "click Save", "type hello in Notepad", "press ctrl+s" read with no model
//! (docs/plans/fast-pc-control.md, wave 2). Pure and unit-tested. The person's own words are the
//! plan: every step here is one they said, and it goes through the same rules, cards and Undo as
//! any other (`needs`, `risk`).
//!
//! It reads only what is plainly a command, and gives back `None` for anything else, so a question
//! goes to the brain instead.

use super::{keys, step, step_words, Step};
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
        steps.push(one(piece)?);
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
        self.join(|s| step_words(s, None))
    }

    /// `Clicked "Save", then pressed Ctrl+S`.
    pub fn did(&self) -> String {
        self.join(|s| past(&step_words(s, None)))
    }

    fn join(&self, say: impl Fn(&Step) -> String) -> String {
        let mut out = String::new();
        for (i, s) in self.parsed.iter().enumerate() {
            let w = say(s);
            if i == 0 {
                out.push_str(&w);
            } else {
                out.push_str(", then ");
                let mut c = w.chars();
                out.extend(c.next().map(|f| f.to_ascii_lowercase()));
                out.push_str(c.as_str());
            }
        }
        out
    }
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
        Some((many, _)) => format!("{many} Say more of its name."),
        None => why.to_string(),
    })
}

fn past(words: &str) -> String {
    const PAST: &[(&str, &str)] = &[
        ("Click ", "Clicked "), ("Double-click ", "Double-clicked "), ("Right-click ", "Right-clicked "), ("Type ", "Typed "),
        ("Press ", "Pressed "), ("Scroll ", "Scrolled "), ("Wait ", "Waited "),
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
const STARTS: [&str; 10] =
    ["click ", "double click ", "double-click ", "right click ", "right-click ", "press ", "hit ", "tap ", "type ", "scroll "];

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
            let cut = if typing { strip(next, &["press ", "hit "]).is_some_and(|k| is_key(first_step(k))) } else { strip(next, &STARTS).is_some() };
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

fn one(piece: &str) -> Option<Value> {
    let low = piece.to_lowercase();
    if let Some((_, k)) = KNOWN.iter().find(|(said, _)| said.contains(&low.as_str())) {
        return Some(json!({ "do": "key", "keys": k }));
    }
    if let Some(rest) = strip(piece, &["double click on ", "double-click on ", "double click ", "double-click "]) {
        return Some(json!({ "do": "click", "on": control(rest)?, "button": "double" }));
    }
    if let Some(rest) = strip(piece, &["right click on ", "right-click on ", "right click ", "right-click "]) {
        return Some(json!({ "do": "click", "on": control(rest)?, "button": "right" }));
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
        return Some(json!({ "do": "click", "on": control(rest)? }));
    }
    if let Some(rest) = strip(piece, &["type "]) {
        if low.starts_with("type of ") {
            return None;
        }
        let (text, on) = typed(rest)?;
        return Some(match on {
            Some(on) => json!({ "do": "type", "text": text, "on": on }),
            None => json!({ "do": "type", "text": text }),
        });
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
fn typed(said: &str) -> Option<(String, Option<String>)> {
    let said = said.trim();
    if said.starts_with(QUOTES) {
        let inner = said.trim_start_matches(QUOTES);
        let end = inner.rfind(QUOTES)?;
        let after = inner[end..].trim_start_matches(QUOTES).trim();
        let field = match after {
            "" => None,
            _ => Some(control(strip(after, &["into ", "in "])?)?),
        };
        let text = &inner[..end];
        return (!text.is_empty()).then(|| (text.to_string(), field));
    }
    if let Some(at) = said.to_ascii_lowercase().rfind(" into ") {
        if let Some(field) = control(&said[at + 6..]) {
            return Some((said[..at].trim().to_string(), Some(field)));
        }
    }
    (!said.is_empty()).then(|| (said.to_string(), None))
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
        assert_eq!(outcome("Did 0 of 1 steps. Stopped at step 1: 2 things fit \"Save\". Use a number: [3] button Save", "x"), Err("2 things fit \"Save\". Say more of its name.".into()));
        assert!(outcome("Did 1 of 2 steps. Stopped at step 2: it moved.", "x").unwrap_err().starts_with("Did 1 of 2"));
    }
}
