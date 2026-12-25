//! "Buddy, tell me a joke", typed in Lens search or said to Lens Voice (docs/plans/lens-buddy.md, "Called
//! by name"). Lens Core finds the name and keeps what follows it until one of the Buddy's windows takes
//! it. The Buddy answers there, in its own talk and with its own cards. An AI can't say anything to it:
//! only a sentence the person typed or spoke is read here.

use super::{desk, keep};
use crate::app::fastwin::FastWin as _;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// Something was said to it. Its window then takes it (`buddy_called`).
const EVT_CALLED: &str = "lens://buddy/called";
/// The word for it in every Lens. It also answers to its own name.
const BUDDY: &str = "buddy";
const HAILS: [&str; 7] = ["hey", "hi", "hello", "ok", "okay", "yo", "dear"];
/// "Buddy is my cat" is about a Buddy.
const ABOUT: [&str; 12] = ["is", "was", "has", "had", "and", "or", "are", "were", "will", "would", "isn't", "hasn't"];
pub const MAX: usize = 400;
/// A window that takes longer than this to open finds nothing: by then nobody waits for the answer.
const WAITS: Duration = Duration::from_secs(20);

/// What was said to it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Called {
    pub say: String,
    /// "Make Buddy …": something to do, or something to be.
    pub make: bool,
    /// Said aloud, so it is answered aloud.
    pub aloud: bool,
}

/// `Called`, and whether the sentence can only be meant for the Buddy.
#[derive(Debug, PartialEq, Eq)]
pub struct Read {
    pub called: Called,
    pub sure: bool,
}

/// What follows `word`, if that is the whole first word of `t`.
fn after<'a>(t: &'a str, word: &str) -> Option<&'a str> {
    let (head, rest) = t.split_at(t.chars().take(word.chars().count()).map(char::len_utf8).sum());
    (head.to_lowercase() == word.to_lowercase() && !rest.starts_with(|c: char| c.is_alphanumeric() || "'’_-".contains(c))).then_some(rest)
}

fn tidy(s: &str) -> &str {
    s.trim_start_matches([',', ':', '!', '.', ' ']).trim_end()
}

const POLITE: [&str; 4] = ["please", "can you", "could you", "would you"];
const SENDS: [&str; 11] = ["bring", "call", "get", "fetch", "send", "move", "put", "sit", "take", "walk", "run"];
/// The words that a place on the screen is said with, and those that make it one.
const WITH: [&str; 28] = [
    "to", "in", "into", "on", "onto", "over", "the", "my", "your", "of", "screen", "monitor", "display", "side", "edge", "half", "hand", "left-hand", "right-hand", "back", "a", "bit", "little", "more", "all", "way", "far", "own",
];
const PLACE: [&str; 21] = [
    "left", "right", "top", "bottom", "upper", "lower", "middle", "centre", "center", "corner", "spot", "other", "next", "main", "second", "first", "up", "down", "higher", "further", "floor",
];

/// "Bring Buddy here", "put Buddy on the Dock", "send Buddy to the other screen": what it is told itself for
/// that (src/buddy/talk/going.ts). None when it isn't somewhere that it goes.
fn sent(to: &str) -> Option<String> {
    let to = to.to_lowercase();
    let to = to.trim_end_matches(['.', '!', '?', ' ']);
    let to = to.strip_suffix("please").map_or(to, |t| t.trim_end_matches([',', ' ']));
    let on = |ways: &[&str]| ways.iter().any(|w| to.strip_prefix(w).is_some_and(|rest| ["the dock", "my dock", "the taskbar", "my taskbar"].contains(&rest.trim_start())));
    if on(&["on ", "onto ", "on top of "]) {
        return Some("sit on the Dock".into());
    }
    if on(&["off ", "down from "]) {
        return Some("get off the Dock".into());
    }
    let words: Vec<&str> = to.split_whitespace().map(|w| if ["its", "his", "her", "their"].contains(&w) { "your" } else { w }).collect();
    let say = match to {
        "here" | "over" | "over here" | "back here" | "right here" | "to me" | "over to me" | "back to me" | "closer" => "come here",
        "to my mouse" | "to the mouse" | "to my pointer" | "to the pointer" | "to my cursor" | "to the cursor" => "come here",
        "for a walk" => "go for a walk",
        "for a run" => "go for a run",
        "out of the way" | "out of my way" | "aside" | "to one side" => "get out of the way",
        "to sleep" | "to bed" => "go to sleep",
        _ if words.iter().any(|w| PLACE.contains(w)) && words.iter().all(|w| PLACE.contains(w) || WITH.contains(w)) => return Some(format!("go {}", words.join(" "))),
        _ => return None,
    };
    Some(say.into())
}

/// Reads a sentence that calls the Buddy: "Buddy, tell me a joke", "hey Buddy what time is it", "ask Buddy
/// to dance", "make Buddy blue", "bring Buddy here". `name` is what the person calls it. Typed, a name in front needs a comma
/// or a hail, because "buddy holly" is a search. `aloud`, there is no telling whether there was a comma.
pub fn read(text: &str, name: &str, aloud: bool) -> Option<Read> {
    let t = text.trim();
    let named = |t: &str| -> Option<(usize, bool)> {
        [BUDDY, name].iter().filter(|n| !n.trim().is_empty()).find_map(|n| after(t, n).map(|rest| (t.len() - rest.len(), n.eq_ignore_ascii_case(BUDDY))))
    };
    let made = |say: &str, make: bool, sure: bool| {
        let say: String = tidy(say).chars().filter(|c| !c.is_control()).take(MAX).collect();
        (!say.is_empty()).then_some(Read { called: Called { say, make, aloud }, sure })
    };
    let t = POLITE.iter().find_map(|p| after(t, p)).map_or(t, tidy);
    for rest in SENDS.iter().filter_map(|verb| after(t, verb)).map(tidy) {
        let rest = ["my", "the", "lens"].iter().find_map(|w| after(rest, w)).map_or(rest, tidy);
        let to = named(rest).and_then(|(n, own)| Some((sent(tidy(&rest[n..]))?, own)));
        if let Some((say, own)) = to {
            return made(&say, false, own);
        }
    }
    for (verb, make) in [("ask", false), ("tell", false), ("get", false), ("make", true), ("let", true), ("have", true)] {
        let Some(rest) = after(t, verb).map(tidy) else { continue };
        let Some((n, own)) = named(rest) else { continue };
        let rest = tidy(&rest[n..]);
        if let Some(to) = after(rest, "to") {
            return made(to, false, own);
        }
        return match verb {
            "get" => None,
            "ask" => match after(rest, "about") {
                Some(what) => made(&format!("tell me about {}", tidy(what)), false, own),
                None => made(rest, false, own),
            },
            "tell" => made(after(rest, "that").unwrap_or(rest), false, own),
            _ => made(rest, make, own),
        };
    }
    let hailed = HAILS.iter().find_map(|h| after(t, h)).map(tidy).filter(|rest| named(rest).is_some());
    let t = hailed.unwrap_or(t);
    let (n, own) = named(t)?;
    let rest = &t[n..];
    let comma = rest.trim_start().starts_with([',', ':', '!']);
    let sure = hailed.is_some() || comma;
    if !sure && (!aloud || ABOUT.iter().any(|w| after(tidy(rest), w).is_some())) {
        return None;
    }
    if tidy(rest).is_empty() {
        // "Hey Buddy", and nothing more. Typed, that is a song.
        return (aloud && (sure || own)).then(|| Read { called: Called { say: "hello".into(), make: false, aloud }, sure: true });
    }
    made(rest, false, sure || own)
}

/// "Hey Buddy" wakes Lens Voice the way "Hey Lens" does. The bare name doesn't: people say it to each other.
pub fn hails(text: &str) -> bool {
    super::available() && HAILS.iter().find_map(|h| after(text.trim(), h)).is_some_and(|rest| [BUDDY.to_string(), keep::name()].iter().any(|n| !n.is_empty() && after(tidy(rest), n).is_some()))
}

/// The same for this Lens and its Buddy.
pub fn heard(text: &str, aloud: bool) -> Option<Read> {
    super::available().then(|| read(text, &keep::name(), aloud)).flatten()
}

static SAID: Mutex<Option<(&'static str, Called, Instant)>> = Mutex::new(None);

fn said() -> std::sync::MutexGuard<'static, Option<(&'static str, Called, Instant)>> {
    SAID.lock().unwrap_or_else(|e| e.into_inner())
}

/// Which of its windows answers: the one on the desktop, or the studio while only that is open. With
/// neither it comes out on the desktop for it.
fn window(on: bool, studio: bool) -> &'static str {
    if studio && !on { super::LABEL } else { desk::LABEL }
}

/// Passes on what the person said to it. The answer is the Buddy's own, over its head.
pub fn tell(app: &AppHandle, called: Called) -> Result<&'static str, String> {
    let now = desk::buddy_desk().ok_or("This Lens has no Buddy.")?;
    if now.on && desk::covered() {
        return Err("Buddy stays out of sight while something is full screen.".into());
    }
    let studio = app.get_webview_window(super::LABEL).is_some_and(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false));
    let to = window(now.on, studio);
    *said() = Some((to, called, Instant::now()));
    if to == desk::LABEL && !now.on {
        desk::buddy_desk_set(app.clone(), true);
    }
    // A window that is still opening asks by itself.
    let _ = app.emit_to(to, EVT_CALLED, ());
    Ok("Buddy heard you.")
}

fn take(slot: &mut Option<(&'static str, Called, Instant)>, window: &str) -> Option<Called> {
    slot.take_if(|(to, ..)| *to == window).filter(|(.., at)| at.elapsed() < WAITS).map(|(_, called, _)| called)
}

/// What was said to the Buddy in the window that asks, once.
#[tauri::command]
pub(crate) fn buddy_called(window: tauri::WebviewWindow) -> Option<Called> {
    take(&mut said(), window.label())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn typed(t: &str) -> Option<(String, bool)> {
        read(t, "Pip", false).map(|r| (r.called.say, r.called.make))
    }
    fn spoken(t: &str) -> Option<String> {
        read(t, "Pip", true).map(|r| r.called.say)
    }

    #[test]
    fn what_follows_its_name_is_said_to_it() {
        for (t, say) in [
            ("Buddy, tell me a joke", "tell me a joke"),
            ("buddy: my name is Dana", "my name is Dana"),
            ("Hey Buddy what's the time?", "what's the time?"),
            ("hey, Buddy, dance", "dance"),
            ("Pip, wear a hat", "wear a hat"),
            ("ok pip do a backflip", "do a backflip"),
            ("ask Buddy to dance", "dance"),
            ("ask buddy what 5 km is in miles", "what 5 km is in miles"),
            ("ask Buddy about black holes", "tell me about black holes"),
            ("tell Pip that I like tea", "I like tea"),
            ("tell Buddy my name is Dana", "my name is Dana"),
            ("get Buddy to sit down", "sit down"),
            ("can you ask Buddy to come here", "come here"),
            ("bring Buddy here", "come here"),
            ("call Pip over!", "come here"),
            ("please bring my Buddy over here", "come here"),
            ("put Buddy on the Dock", "sit on the Dock"),
            ("get Lens Buddy off my dock", "get off the Dock"),
            ("take Buddy for a walk", "go for a walk"),
            ("move Buddy out of the way", "get out of the way"),
            ("send Buddy to the other screen", "go to the other screen"),
            ("move Buddy a bit to the left, please", "go a bit to the left"),
            ("put Buddy back in his corner", "go back in your corner"),
        ] {
            assert_eq!(typed(t), Some((say.to_string(), false)), "{t}");
        }
        for (t, say) in [("make Buddy blue", "blue"), ("let Buddy sing", "sing"), ("have pip wear a hat", "wear a hat")] {
            assert_eq!(typed(t), Some((say.to_string(), true)), "{t}");
        }
    }

    #[test]
    fn typed_a_name_alone_is_a_search_and_aloud_it_is_a_call() {
        let not = [
            "buddy holly", "buddy", "hey buddy", "pip install requests", "buddy's list", "get buddy a hat", "the buddy movie", "tell me a joke", "make a list", "pipeline, stalled", "hey", "",
            // Someone else, somewhere else, or out and away, which is Lens's own (`everyday`).
            "send buddy to Dana", "move buddy to the trash", "bring buddy to work", "call buddy", "put Buddy on my screen", "put Buddy behind the Dock", "take buddy off the screen", "bring Buddy back", "move the window here", "put the Dock on the left",
        ];
        for t in not {
            assert_eq!(typed(t), None, "{t}");
        }
        assert_eq!(spoken("Buddy tell me a joke."), Some("tell me a joke.".into()));
        assert_eq!(spoken("Hey Buddy."), Some("hello".into()));
        for t in ["Buddy is my cat", "Tell me a joke", "Open Notepad", "Buddy's asleep"] {
            assert_eq!(spoken(t), None, "{t}");
        }
        // Its own name can be a word of another command, so that is only a guess.
        assert!(read("Buddy volume up", "Max", true).unwrap().sure);
        assert!(!read("Max volume", "Max", true).unwrap().sure);
        assert!(read("Hey Max, volume up", "Max", true).unwrap().sure);
    }

    #[test]
    fn no_name_and_odd_names_are_fine() {
        assert_eq!(read("Buddy, dance", "", false).map(|r| r.called.say), Some("dance".into()));
        assert_eq!(read(", dance", "", false), None);
        assert_eq!(read("Çınar, dance", "Çınar", false).map(|r| r.called.say), Some("dance".into()));
        assert_eq!(read("Sir Fluff, dance", "Sir Fluff", false).map(|r| r.called.say), Some("dance".into()));
        assert_eq!(read(&format!("Buddy, {}", "a".repeat(900)), "", false).map(|r| r.called.say.len()), Some(MAX));
    }

    #[test]
    fn only_the_window_it_is_for_takes_it_and_only_once() {
        assert_eq!([window(true, true), window(true, false), window(false, true), window(false, false)], [desk::LABEL, desk::LABEL, super::super::LABEL, desk::LABEL]);
        let called = Called { say: "dance".into(), make: false, aloud: true };
        let mut slot = Some((desk::LABEL, called.clone(), Instant::now()));
        assert_eq!(take(&mut slot, "buddy"), None);
        assert_eq!(take(&mut slot, desk::LABEL), Some(called.clone()));
        assert_eq!(take(&mut slot, desk::LABEL), None);
        let long_ago = Instant::now().checked_sub(WAITS + Duration::from_secs(1));
        let mut slot = long_ago.map(|at| (desk::LABEL, called, at));
        assert_eq!(take(&mut slot, desk::LABEL), None);
        assert!(slot.is_none());
    }
}
