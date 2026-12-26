//! "What did I miss", "what's my day like", "what's on tomorrow": the sentences for `catch_up`
//! (docs/plans/what-did-i-miss.md). Whole sentences only, so "what did I miss in the meeting" goes to the AI.

use super::everyday::{intent, say};
use super::intent::RawIntent;
use super::said::{fits, plain, way, Way};
use std::sync::OnceLock;

const PARTS: &[(&str, &str)] = &[
    ("{gone}", "[i was|we were] [away|gone|out|off|at lunch|on a break|in a meeting|asleep|sleeping|playing|in a game|in my game|in the game]"),
    ("{is}", "[whats|what is]"),
    ("{agenda}", "[my |the |][calendar|schedule|agenda|diary|plan|plans]"),
    ("{on}", "[on|planned|coming up|scheduled|up|happening]"),
];

/// `{day}` is "today" or "tomorrow" in all of these.
const DAY: &[&str] = &[
    "{is} {on}[ for| my calendar| on my calendar|][ me|] {day}",
    "{is} {on} my calendar[ for|] {day}",
    "{is} {agenda}[ like|][ for|] {day}",
    "{is} [my |the |]{day} [like|looking like]",
    "[whats|what is|hows|how is] my day[ like| looking| looking like|] {day}",
    "[how|what] does my day look[ like|] {day}",
    "[how|what] does {day} look[ like|]",
    "[how is|hows] {day} looking",
    "what [do i have|have i got|am i doing][ {on}| on my calendar| to do|] {day}",
    "do i have [anything|something|plans|any plans][ {on}| to do|][ for|] {day}",
    "[is there |][anything|something] {on} {day}",
    "[tell me about|show me|read me|give me|read out] [my {day}|{day}]",
    "[tell me about|show me|read me|give me|read out|check] {agenda}[ for|] {day}",
];

/// The same for a day that isn't named, which is today.
const THIS: &[&str] = &[
    "[whats|what is|hows|how is] my day[ like| looking| looking like|]",
    "[how|what] does my day look[ like|]",
    "[tell me about|read me|give me|read out|run me through] my day",
    "{is} on {agenda}",
    "{is} [my|todays|the days] [schedule|agenda|plan]",
    "[read|read me|read out|check] my [calendar|schedule|agenda|diary]",
    "[give me |][my |the |a |todays |][morning|daily] [brief|briefing|rundown]",
    "brief me",
];

const MISSED: &[&str] = &[
    "what [did|have|all did|else did] i [miss|missed][ today| this morning| so far| while {gone}|]",
    "[did|have] i [miss|missed] [anything|something|much|anything important][ today| this morning| while {gone}|]",
    "[tell me|show me] what i [missed|have missed][ today| this morning| so far| while {gone}|]",
    "[what|anything] [happened|happen|came in|come in|came up] while {gone}",
    "did anything [happen|come in|come up] while {gone}",
    "[anything|{is}] new while {gone}",
    "[catch me up|fill me in|bring me up to speed]",
];

fn ways(says: &[&str], day: &str) -> Vec<Way> {
    let words = |s: &str| PARTS.iter().chain(PARTS).fold(s.replace("{day}", day), |s, (part, words)| s.replace(part, words));
    says.iter().map(|s| way(&words(s))).collect()
}

/// Reads one sentence (already through `intent::normalize`).
pub fn parse(t: &str) -> Option<RawIntent> {
    static WAYS: OnceLock<[(&str, Vec<Way>); 4]> = OnceLock::new();
    // Any of these is in every one of them, so the rest of Lens isn't slowed down by the table.
    if !["miss", "day", "tomorrow", "while", "calendar", "schedule", "agenda", "diary", "plan", "brief", "rundown", "catch me up", "fill me in", "up to speed"].iter().any(|w| t.contains(w)) {
        return None;
    }
    let all = WAYS.get_or_init(|| [("missed", ways(MISSED, "")), ("today", ways(DAY, "today")), ("today", ways(THIS, "")), ("tomorrow", ways(DAY, "tomorrow"))]);
    let said = plain(t);
    let (what, _) = all.iter().find(|(_, ways)| fits(ways, &said))?;
    Some(intent("catch_up", &[("what", say(what))], 0.95))
}

#[cfg(test)]
mod tests {
    use crate::ai::intent;

    fn read(said: &str) -> String {
        match intent::parse(said) {
            Some(i) if i.action == "catch_up" => i.arg_str("what").unwrap_or_default().to_string(),
            Some(i) => format!("not this: {}", i.action),
            None => "nothing".into(),
        }
    }

    #[test]
    fn people_ask_it_like_this() {
        for (what, says) in [
            ("missed", &["What did I miss?", "what have I missed", "did I miss anything", "Did I miss anything important?", "what did I miss today", "what did I miss while I was away", "what happened while I was out", "did anything happen while I was at lunch", "anything new while I was gone", "catch me up", "fill me in please", "tell me what I missed", "show me what I missed while I was away"][..]),
            ("today", &["What's my day like?", "what is my day looking like", "how's my day looking", "how does my day look", "what does my day look like today", "what's on today", "What's on my calendar today?", "what's on my calendar", "what do I have today", "do I have anything on today", "do I have anything today", "is there anything planned today", "what's happening today", "what's my schedule for today", "what's today looking like", "tell me about my day", "read my calendar", "brief me", "give me my morning briefing", "daily brief"]),
            ("tomorrow", &["What's on tomorrow?", "what do I have tomorrow", "what's my day like tomorrow", "what does tomorrow look like", "how is tomorrow looking", "what's on my calendar for tomorrow", "do I have any plans tomorrow", "read me my schedule for tomorrow"]),
        ] {
            for s in says {
                assert_eq!(read(s), what, "{s}");
            }
        }
    }

    #[test]
    fn these_are_something_else() {
        for s in [
            "what did I miss in the meeting",
            "what did I miss on the maths test",
            "tell me what I missed in the meeting",
            "what day is it",
            "what is a day in the life of a pilot like",
            "what happened today in history",
            "what's on tv tomorrow",
            "what's the weather tomorrow",
            "how was my day",
            "plan my day",
            "what's happening",
            "I miss you",
            "what's new",
            "open my calendar",
            "remind me tomorrow at 9 to call mum",
        ] {
            assert_ne!(read(s), "missed", "{s}");
            assert_ne!(read(s), "today", "{s}");
            assert_ne!(read(s), "tomorrow", "{s}");
        }
    }
}
