//! What somebody means by "remind me every evening to take my pills at 9": on which days, at what time, and what to do.
//!
//! One rule decides most of it. What stands before "to" is when, and everything after it is what to do, whatever days it
//! names: "every evening to plan tomorrow". Said the other way round, "to call mum on friday at 5", the day by the time is
//! when. Lens Timer rings once within 7 days, or every week on the days somebody picks. What it can't keep ("until june",
//! "every other friday", "next month") and what nobody can tell is refused, because a reminder on the wrong day is worse
//! than none.

use super::everyday::{intent, say, time_of};
use super::intent::{ArgV, RawIntent};
use crate::voice::numbers::{nth, small};

pub(super) const DAYS: [&str; 7] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const HALVES: [&str; 4] = ["morning", "afternoon", "evening", "night"];
const MONTHS: [&str; 12] = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/// The part of today, or of the next day to come, that says when.
const PARTS: [&str; 8] = ["tonight", "this morning", "this afternoon", "this evening", "in the morning", "in the afternoon", "in the evening", "at night"];
/// Words that begin a thought of its own in what to do: "ask if he can drive me", "check what's due".
const CLAUSE: [&str; 33] = [
    "that", "if", "whether", "who", "who's", "whose", "what", "what's", "when", "where", "how", "because", "i", "i'm", "i'll", "i've", "i'd", "we", "we're", "we'll", "we've", "he", "he's", "she", "she's", "they", "they're", "they'll", "is", "are",
    "it's", "due", "expires",
];
/// Words that say how long a reminder comes back for, or on which days it doesn't.
const LIMITS: [&str; 24] = [
    "until", "till", "til", "'til", "untill", "except", "exept", "expect", "accept", "excluding", "but", "not", "no", "never", "skip", "without", "unless", "from", "after", "starting", "beginning", "ending", "stopping", "stop",
];
const FEASTS: [&str; 5] = ["christmas", "easter", "halloween", "thanksgiving", "eve"];
/// What people do the evening before, for the day after.
const AHEAD: [&str; 12] = ["pack", "prepare", "prep", "charge", "iron", "lay", "set", "thaw", "defrost", "plan", "gas", "book"];
/// What they do before or on the day itself.
const EITHER: [&str; 14] = ["buy", "order", "reserve", "make", "bake", "cook", "print", "write", "finish", "study", "revise", "practise", "practice", "shop"];
/// What people get ready for a day, before it: "the homework for tomorrow", "check the weather for saturday".
const FOR_A_DAY: [&str; 40] = [
    "homework", "assignment", "reading", "revision", "exercises", "weather", "forecast", "schedule", "calendar", "rota", "agenda", "kit", "uniform", "uniforms", "clothes", "outfit", "outfits", "shirt", "shirts", "bag", "bags", "lunch", "lunches", "snack",
    "snacks", "menu", "plan", "plans", "notes", "slides", "presentation", "traffic", "groceries", "food", "drinks", "gift", "present", "costume", "prep", "freezer",
];
/// What goes on in the evening, and has people buying, calling or packing earlier that day.
const EVENTS: [&str; 25] = [
    "dinner", "supper", "drinks", "party", "date", "shift", "game", "match", "show", "movie", "movies", "concert", "play", "class", "practice", "rehearsal", "recital", "guests", "gala", "wedding", "night", "event", "meeting", "raid", "stream",
];
/// What people do to the days themselves: "move the meeting from monday to friday", "tell nina i can't do mondays", "ask for
/// time off monday to friday".
const MOVES: [&str; 13] = ["move", "change", "swap", "switch", "shift", "reschedule", "postpone", "push", "bring", "book", "reserve", "rent", "hire"];
const TAKES: [&str; 17] = ["do", "doing", "work", "working", "works", "swap", "swapping", "cover", "covering", "miss", "missing", "hate", "love", "away", "open", "closed", "free"];
/// Before "sun" and "sat", these make them no day: "the afternoon sun", "a mock sat".
const NO_DAY: [&str; 20] = [
    "the", "a", "my", "her", "his", "practice", "mock", "for", "some", "more", "enough", "any", "of", "no", "full", "with", "in", "morning", "afternoon", "evening",
];
/// Days with a name of their own. "Buy a present for black friday" is not for the next Friday.
const NAMED: [&str; 9] = ["good friday", "black friday", "easter sunday", "easter monday", "cyber monday", "blue monday", "taco tuesday", "ruby tuesday", "freaky friday"];

fn first_word(text: &str) -> &str {
    text.split([' ', ',']).find(|w| !w.is_empty()).unwrap_or("")
}

fn last_word(text: &str) -> &str {
    text.rsplit([' ', ',']).find(|w| !w.is_empty()).unwrap_or("")
}

/// The words of a sentence as somebody said them: "monday-friday" is "monday to friday" again.
pub(super) fn own_words(text: &str) -> String {
    let own = |w: &str| if w == "not-to" { "not to".into() } else { run_in_words(w) };
    text.split_whitespace().map(own).collect::<Vec<_>>().join(" ")
}

fn run_in_words(w: &str) -> String {
    w.split_once('-').filter(|(from, to)| DAYS.contains(from) && DAYS.contains(&to.trim_end_matches(','))).map_or(w.to_string(), |(from, to)| format!("{from} to {to}"))
}

/// Whether a text ends in the "till" of a shop, which is no "until".
fn the_till(text: &str) -> bool {
    ["the till", "a till", "my till", "our till", "shop till"].iter().any(|w| text.trim_end_matches([',', ' ']).ends_with(w))
}

fn a_number(word: &str) -> bool {
    small(word) || word.parse::<u32>().is_ok()
}

fn has_clause(what: &str) -> bool {
    what.split([' ', ',']).skip(1).any(|w| CLAUSE.contains(&w))
}

// --- The days, as Lens Timer keeps them

/// The days in full, as the rest of this reads them: "on thurs" is "on thursday", "everyday" is "every day", "on
/// weeknights" is "on weekday nights". "Monday to friday" becomes one word, "monday-friday", so that its "to" isn't taken for
/// the one before what to do.
pub(super) fn full_days(t: &str) -> String {
    const SHORT: [(&str, usize); 11] = [("mon", 0), ("tue", 1), ("tues", 1), ("wed", 2), ("weds", 2), ("thu", 3), ("thur", 3), ("thurs", 3), ("fri", 4), ("sat", 5), ("sun", 6)];
    const SAME: [(&str, &str); 36] = [
        // "A daily alarm for 7".
        (" a daily alarm ", " an alarm every day "), (" a daily reminder ", " a reminder every day "), (" me again ", " me "), (" this coming ", " this "), (" everyday about ", " every day about "),
        // One time, said another way.
        (" at about ", " at "), (" at around ", " at "), (" at exactly ", " at "), (" @ ", " at "), (" on the dot ", " "), (" quarter after ", " quarter past "), (" o clock ", " o'clock "),
        // The comma before when.
        (", every ", " every "), (", tomorrow", " tomorrow"), (", tonight", " tonight"), (" later this ", " this "), (" at the weekends ", " at weekends "),
        (" later today ", " today "), (" later tonight ", " tonight "), (" first thing in the morning", " in the morning"),
        (", please, ", " "), (" please to ", " to "), (" please at ", " at "),
        (" each and every ", " every "), (" once daily", " every day"), (" all days ", " every day "), (" all weekdays ", " every weekday "), (" me early tomorrow", " me tomorrow morning"), (" up early tomorrow", " up tomorrow morning"), (" for early tomorrow", " for tomorrow morning"), (" first thing tomorrow", " tomorrow morning"),
        (" tomorrow morning morning", " tomorrow morning"), (" me later to", " me to"), (" dont let me ", " don't let me "), (" wake me up by ", " wake me up at "), (" me please ", " me "),
    ];
    let words: Vec<&str> = t.split(' ').collect();
    let day = |w: &str| {
        let w = w.trim_end_matches('s');
        DAYS.iter().find(|d| **d == w).copied().or_else(|| SHORT.iter().find(|(short, _)| *short == w).map(|(_, day)| DAYS[*day]))
    };
    // "Sat 10am" and "everyday @ 9".
    let a_time = |w: &str| w == "@" || w.starts_with(|c: char| c.is_ascii_digit()) && ["am", "pm"].iter().any(|h| w.ends_with(h));
    let mut full: Vec<String> = Vec::with_capacity(words.len());
    for (i, word) in words.iter().enumerate() {
        let (bare, comma) = word.strip_suffix(',').map_or((*word, ""), |w| (w, ","));
        let bare = bare.strip_suffix('.').filter(|w| DAYS.contains(w) || ["today", "tonight", "tomorrow"].contains(w)).unwrap_or(bare);
        // Not in "my everyday shoes" and "buy everyday shoes".
        let ends = !comma.is_empty() || words.get(i + 1).is_none_or(|w| ["at", "to", "in", "for", "until", "till", "except", "remind", "starting"].contains(w) || a_time(w));
        let last = full.last().map_or("", |w| w.trim_end_matches(','));
        // "Put on sun cream", "sat nav". "Sun morning" and "sat and sun" are days.
        let a_day = !comma.is_empty() || words.get(i + 1).is_none_or(|w| ["at", "to", "in", "for", "and", "or", "&", "remind", "wake", "set", "from", "until", "till", "every"].contains(w) || a_time(w) || HALVES.contains(&w.trim_end_matches([',', 's'])));
        // "Every single day".
        if bare == "single" && last == "every" && words.get(i + 1).map(|w| w.trim_end_matches([',', 's'])).is_some_and(|w| ["day", "weekday", "weekend"].contains(&w) || DAYS.contains(&w) || HALVES.contains(&w)) {
            continue;
        }
        let settled = !NO_DAY.contains(&last) && words.get(i + 1).is_some_and(|w| *w != "@" && a_time(w) || HALVES.contains(&w.trim_end_matches([',', 's'])));
        let said = match bare {
            "everyday" if ends && (!["the", "my", "our", "your", "an", "for", "of"].contains(&last) || i > 1 && last == "for" && ["alarm", "reminder"].contains(&words[i - 2])) => "every day",
            // "Mondays & wednesdays".
            "&" if DAYS.contains(&last.trim_end_matches('s')) => "and",
            // Not in "plan my workday" and "weeknight dinners".
            "weeknight" | "weeknights" | "workday" | "workdays" if ["", "every", "each", "on", "and", "me", "for"].contains(&last) || bare.ends_with('s') && ends && !["the", "my", "our", "your", "of"].contains(&last) => match bare {
                "weeknight" => "weekday night",
                "weeknights" => "weekday nights",
                "workday" => "weekday",
                _ => "weekdays",
            },
            // "At half 5" is at half past 5.
            "half" if (last == "at" || last == "for" && i > 1 && ["alarm", "reminder", "me"].contains(&words[i - 2])) && words.get(i + 1).is_some_and(|w| w.parse::<u8>().is_ok_and(|h| (1..13).contains(&h))) => "half past",
            "tmrw" | "tmr" | "tmw" | "2moro" | "2morrow" | "tomoro" | "tomoz" | "tomorow" | "tommorow" | "tommorrow" | "tomorrrow" => "tomorrow",
            "tonite" | "2nite" => "tonight",
            "evry" | "everry" => "every",
            "nxt" => "next",
            "wensday" | "wendsday" | "wednsday" => "wednesday",
            // "Tomorrow arvo", but not "christmas eve".
            "morn" | "arvo" | "eve" if DAYS.contains(&last) || ["tomorrow", "this"].contains(&last) => match bare {
                "morn" => "morning",
                "eve" => "evening",
                _ => "afternoon",
            },
            // "Sat" and "sun" are words of their own, but not in "call mum sat morning" and "sun 10am".
            "sat" | "sun" if !a_day || !settled && !DAYS.contains(&last) && !["on", "every", "each", "this", "next", "until", "till", "by", "from", "and", "to", "me", "&", ""].contains(&last) => bare,
            _ => SHORT.iter().find(|(short, _)| *short == bare).map_or(bare, |(_, day)| DAYS[*day]),
        };
        // "Mon/wed/fri", "tuesdays/thursdays".
        let listed: Option<Vec<String>> = bare.contains('/').then(|| bare.split('/').map(|w| day(w).map(|d| if w.ends_with("days") { format!("{d}s") } else { d.to_string() })).collect()).flatten();
        if let Some(listed) = listed {
            full.push(format!("{}{comma}", listed.join(" ")));
            continue;
        }
        let run = |from: &str, to: &str| Some(format!("{}-{}{comma}", day(from)?, day(to)?));
        // "Mon-fri" and "m-f" are one word already.
        if let Some(run) = if bare == "m-f" { run("monday", "friday") } else { bare.split_once('-').and_then(|(from, to)| run(from, to)) } {
            full.push(run);
            continue;
        }
        if let Some(run) = full.len().checked_sub(2).filter(|_| ["to", "through", "thru", "-"].contains(&last)).and_then(|n| run(&full[n], said)) {
            full.truncate(full.len() - 2);
            full.push(run);
            continue;
        }
        full.push(format!("{said}{comma}"));
    }
    // "Tomorrow 5pm" is tomorrow at 5pm.
    let clock = |i: usize| {
        let (w, next) = (full[i].as_str(), full.get(i + 1).map_or("", |w| w.as_str()));
        w.starts_with(|c: char| c.is_ascii_digit()) && (["am", "pm"].iter().any(|h| w.ends_with(h)) && time_of(w).is_some() || ["am", "pm"].contains(&next) && time_of(&format!("{w} {next}")).is_some() || w.contains(':') && time_of(w).is_some())
    };
    let says_a_day = |said: &str| {
        let w = said.rsplit([' ', '-']).next().unwrap_or("").trim_end_matches('s');
        DAYS.contains(&w) || HALVES.contains(&w) || ["today", "tomorrow", "tonight", "me", "up", "day", "daily", "weekday", "weekend"].contains(&w)
    };
    // "Remind me to call mum 5pm tomorrow": the only time there is, and nothing before it that makes it part of something else.
    let asks = [" remind me ", " reminder ", " alarm ", " wake me "].iter().any(|w| format!(" {t} ").contains(w)) && ![" at ", " @ "].iter().any(|w| t.contains(w)) && (0..full.len()).filter(|i| clock(*i)).count() == 1;
    let alone = |i: usize| {
        let next = full[i + 1..].iter().find(|w| !["am", "pm"].contains(&w.as_str())).map_or("", |w| w.trim_end_matches('s'));
        let of_it = ["the", "a", "an", "my", "our", "his", "her", "their", "by", "before", "after", "until", "till", "from", "to", "for", "about", "around", "and", "or", "of", "than", "past", "between", "every", "each", "it's", "is", "are", "was", "be", "that", "with"].contains(&last_word(&full[i - 1]));
        asks && !of_it && (["", "today", "tonight", "tomorrow", "on", "every", "every day", "each", "this", "weekday"].contains(&next) || DAYS.contains(&next))
    };
    let timed: Vec<bool> = (0..full.len()).map(|i| i > 0 && clock(i) && (says_a_day(&full[i - 1]) || alone(i))).collect();
    let mut full: Vec<String> = full.into_iter().zip(timed).map(|(w, timed)| if timed { format!("at {w}") } else { w }).collect();
    // "9pm tonight" and "7am in the morning" say one thing twice.
    for (half, parts) in [("pm", &["tonight", "this evening", "this afternoon", "in the evening", "in the afternoon", "at night"][..]), ("am", &["in the morning", "this morning", "tonight", "at night"][..])] {
        for part in parts {
            let part: Vec<&str> = part.split(' ').collect();
            // "1am tonight", but not "9am tonight".
            let early = |full: &[String], i: usize| half == "pm" || !["tonight", "night"].contains(&part[part.len() - 1]) || time_of(&full[i]).or_else(|| time_of(&format!("{} {}", full[i.checked_sub(1)?], full[i]))).is_some_and(|(h, ..)| h < 6);
            while let Some(i) = (1..full.len()).find(|i| full[*i..].len() >= part.len() && full[*i..].iter().zip(&part).all(|(w, p)| w == p) && (full[i - 1].ends_with(half) && time_of(&full[i - 1]).is_some() || full[i - 1] == half) && early(&full, i - 1)) {
                full.drain(i..i + part.len());
            }
        }
    }
    let mut full = SAME.iter().fold(format!(" {} ", full.join(" ")), |t, (said, same)| t.replace(said, same)).trim_end().to_string();
    // "Call ben around 5", but not "walk around 5 blocks at 6" and "at 9 to call ben around noon".
    let then_a_day = |time: &str| !time.contains(" at ") && time.match_indices(' ').take(2).any(|(i, _)| time_of(&time[..i]).is_some() && ["today", "tonight", "tomorrow", "on", "every", "each", "this"].contains(&first_word(&time[i..])));
    if let Some((what, time)) = full.rsplit_once(" around ").filter(|(what, time)| !what.contains(" at ") && (time_of(time).is_some() || time_and_label(time, " to ").is_some() || then_a_day(time))) {
        full = format!("{what} at {time}");
    }
    // "Remind me at 5 not to forget my keys" is "to not-to forget my keys", for `own_words`.
    if let Some((when, what)) = full.split_once(" not to ").filter(|(when, _)| when.starts_with(" remind me") && !when.contains(" to ")) {
        full = format!("{when} to not-to {what}");
    }
    for d in ["tomorrow"].iter().chain(&DAYS) {
        // "Tomorrow in the evening". In "to finish the report for monday in the morning at 9" the morning is by the time.
        let its_own = full.starts_with(" remind me to ") && full.contains(&format!(" for {d} in the "));
        for half in HALVES.into_iter().filter(|_| !its_own) {
            full = full.replace(&format!(" {d} in the {half}"), &format!(" {d} {half}"));
        }
        for lead in [" once a week on ", " every week on ", " each week on "] {
            full = full.replace(&format!("{lead}{d}"), &format!(" every {d}"));
        }
    }
    // "Stretch once a day at 9" and "read 10 pages a day at 9" are every day, where no other day is said. "Take one 3
    // times a day at 9" is more than one time.
    let a_day = full.rsplit_once(" a day").filter(|(what, time)| {
        let counted = last_word(what) == "once" || time.starts_with(" at ") && what.split(' ').rev().take(5).any(a_number) && !["time", "times", "twice", "hour", "hours", "for", "in", "of", "half", "off"].contains(&last_word(what));
        counted && (time.is_empty() || time.strip_prefix(" at ").is_some_and(|time| time_of(time).is_some() || time_and_label(time, " to ").is_some())) && ![" tonight", " this "].iter().any(|w| full.contains(w)) && take_days(&full).is_none() && day_of(full.trim()).1.is_none()
    });
    a_day.map_or(full.trim().to_string(), |(what, time)| format!("{} every day{time}", what.trim().trim_end_matches(" once")))
}

/// "Every day", "on weekdays" or "on mondays and fridays" in a sentence, and what is left of it.
pub(super) struct Often {
    /// The days as Lens Timer keeps them: bit 0 is Monday.
    pub(super) days: u8,
    /// The half of the day said with them: "evening" for "every evening" and "on monday evenings".
    pub(super) half: &'static str,
    /// How they are said: "every", "on", "in", "from" or the days alone.
    how: String,
    before: String,
    after: String,
}

impl Often {
    /// Whether they are said by themselves: "mondays", "monday to friday". Then they are the least sure to say when.
    fn alone(&self) -> bool {
        !["every", "each", "daily", "nightly", "on", "in", "at"].contains(&self.how.as_str())
    }

    /// Whether the days are a part of what to do: "to tell nina i can't do mondays", "to move the meeting from monday to friday".
    fn of_the_task(&self) -> bool {
        let what = self.before.split_once(" to ").map_or("", |(_, what)| what);
        let (verb, last) = (first_word(what), last_word(what));
        // "Working weekends" and "time off monday to friday". Not "be at work" and "turn the tv off".
        let before = last_word(what.strip_suffix(last).unwrap_or("").trim_end());
        let taken = TAKES.contains(&last) && !["at", "to", "from", "for", "after", "before", "my"].contains(&before) || last == "off" && ["time", "day", "days", "week"].contains(&before);
        let says = ["ask", "tell", "text", "message", "email", "let"].contains(&verb);
        // "Ask if the bus runs every day", but not "ask mum how she is every day".
        let asks = [" if ", " whether "].iter().any(|w| what.contains(w)) && (says || ["find", "check", "see"].contains(&verb) && [" if they", " if he", " if she", " if there", " whether"].iter().any(|w| what.contains(w)));
        // "The class is every tuesday", "the hall for every thursday", "sign up for yoga on tuesdays".
        let its_own = ["is", "are", "for"].contains(&last) || ["register", "enrol", "enroll", "thank"].contains(&verb) || verb == "sign" && what.split(' ').any(|w| w == "up");
        match self.how.as_str() {
            "every" | "daily" | "nightly" => asks && says || its_own,
            "each" => has_clause(what) || its_own,
            "on" | "at" => has_clause(what) && (says || !self.half.is_empty()) || asks || its_own,
            "from" => has_clause(what) || MOVES.contains(&verb) || taken,
            _ => has_clause(what) || taken,
        }
    }

    /// Whether a command on them has an end, an exception or two times: "open slack every weekday except friday", "at 9 and
    /// at 5 on mondays". Lens does it at one time, on all of its days.
    pub(super) fn goes_on(&self) -> bool {
        let rest = self.rest();
        goes_on(&self.after) || format!(" {rest}").split(" at ").skip(1).filter(|time| time_of(first_word(time)).is_some()).count() > 1
    }

    pub(super) fn rest(&self) -> String {
        format!("{} {}", self.before, self.after).trim().to_string()
    }
}

pub(super) fn take_days(t: &str) -> Option<Often> {
    const SAID: [(&str, u8); 12] = [
        (" at weekends", 0x60), (" on the weekends", 0x60), (" every morning", 0x7F), (" every afternoon", 0x7F), (" every evening", 0x7F), (" every night", 0x7F), (" every day", 0x7F), (" daily", 0x7F), (" nightly", 0x7F),
        (" in the mornings", 0x7F), (" in the afternoons", 0x7F), (" in the evenings", 0x7F),
    ];
    // "Each morning" and "each day of the week" are every one. In "an outfit for each day" and "each day of the trip" it
    // says nothing of when.
    let words: Vec<&str> = t.split(' ').collect();
    let every = |i: usize| {
        let day = words.get(i + 1).map_or("", |d| d.trim_end_matches(['s', ',']));
        let of = words.get(i + 2) == Some(&"of") && !words[i + 3..].starts_with(&["the", "week"]);
        let its_own = i > 0 && words[i - 1] == "for" && !words[..i - 1].ends_with(&["alarm"]) || of;
        words[i] == "each" && DAYS.iter().chain(&HALVES).chain(&["day", "weekday", "weekend"]).any(|d| *d == day) && !its_own
    };
    let spaced = format!(" {} ", (0..words.len()).map(|i| if every(i) { "every" } else { words[i] }).collect::<Vec<_>>().join(" "));
    // Where they end, which they are, and whether they are days of the week.
    let days_at = |i: usize| {
        let (text, before) = (&spaced[i..], &spaced[..i]);
        let last = last_word(before);
        let list = |lead: &str, each: bool| week_days(text.strip_prefix(lead)?, each).map(|(to, days)| (i + lead.len() + to, days, true));
        // "Weekdays at 9", "thursday nights at 8". Not "my mondays", "the plan for weekdays" and "tgi fridays".
        let bare = || {
            let of_more = [
                "for", "of", "the", "my", "our", "your", "about", "and", "or", "to", "from", "on", "every", "until", "till", "these", "those", "next", "last", "this", "like", "hate", "love", "between", "alternate", "other", "second", "third", "tgi",
            ];
            list(" ", true).filter(|(to, ..)| {
                let after = &spaced[*to..];
                let after = HALVES.iter().find_map(|h| after.strip_prefix(' ')?.strip_prefix(h)?.strip_prefix('s')).unwrap_or(after);
                // "An alarm for weekdays at 7".
                let asked = [" alarm for", " reminder for", " me for"].iter().any(|w| before.ends_with(w));
                let run = first_word(text).contains('-') && [" with ", " before ", " after ", " for "].iter().any(|w| after.starts_with(w));
                (asked || !of_more.contains(&last) || the_till(before)) && (run || after.trim().is_empty() || [" at ", " to ", " remind ", ","].iter().any(|w| after.starts_with(w)))
            })
        };
        // "Take my pills mornings at 8", but not "book 2 mornings at the spa".
        let halves = || {
            let to = [" mornings", " evenings"].iter().find(|h| text.strip_prefix(**h).and_then(|r| r.strip_prefix(" at ")).is_some_and(|time| time_of(first_word(time)).is_some())).map(|h| i + h.len())?;
            (!a_number(last) && !["the", "my", "our", "your", "these", "those", "good", "and", "or", "of", "for", "some", "most", "both", "all", "few", "many", "other", "school", "work", "bin", "day", "winter", "summer", "spring", "autumn", "cold", "cool", "warm", "hot", "dark", "sunny", "rainy", "icy", "slow", "busy", "quiet", "lazy", "early", "late", "odd", "free", "off", "about"].contains(&last)).then_some((to, 0x7F, false))
        };
        let named = || SAID.iter().find(|(words, _)| text.starts_with(words)).map(|(words, days)| (i + words.len(), *days, false));
        // "From monday to friday".
        let run = || list(" from ", true).filter(|(to, ..)| first_word(&text[" from ".len()..]).contains('-') && !DAYS.iter().any(|d| spaced[*to..].starts_with(&format!(" on {d}"))));
        let (to, days, listed) = list(" every ", false).or_else(|| list(" on ", true)).or_else(run).or_else(named).or_else(bare).or_else(halves)?;
        let after = &spaced[to..];
        // "The daily report" says nothing of when, and after a comma something else has to begin: "at 7 every
        // weekday, set an alarm", "to take my pills every morning, at 9".
        let a_thing = after.starts_with(' ') && [" daily", " nightly"].iter().any(|w| text.starts_with(w)) && ["the", "a", "my", "our", "your", "firefox"].contains(&last);
        let begins = after.starts_with(',') && (before.trim().is_empty() || time_of(before).is_some() || [", at ", ", to ", ", except ", ", but "].iter().any(|w| after.starts_with(w)));
        // "Every day except on sundays" and "even on sundays".
        let of_others = ["except", "exept", "accept", "expect", "excluding", "without", "than", "besides", "but", "not", "never", "skip", "even", "also", "especially", "including"].contains(&last) || before.ends_with(" apart from") || before.ends_with(" aside from");
        (!a_thing && !of_others && (after.starts_with(' ') || begins)).then_some((i, to, days, listed))
    };
    let mut found: Vec<(usize, usize, u8, bool)> = Vec::new();
    for (i, _) in spaced[..spaced.len() - 1].match_indices(' ') {
        if found.last().is_none_or(|(_, to, ..)| i >= *to) {
            found.extend(days_at(i));
        }
    }
    // "Remind me to practise for my lesson on tuesdays every evening": what to do has days of its own.
    let mut n = if t.starts_with("remind me ") { found.len().checked_sub(1)? } else { 0 };
    let (mut from, mut to, mut days, listed) = *found.get(n)?;
    // "Every morning at 8 monday to friday".
    let whole = n.checked_sub(1).map(|n| found[n]).filter(|m| listed && m.2 == 0x7F && m.1 < from && time_of(&spaced[m.1..from]).is_some());
    // "Every evening on weekdays" is both.
    let more = if n > 0 && found[n - 1].1 == from { n -= 1; Some(found[n]) } else { found.get(n + 1).copied().filter(|m| m.0 == to) };
    if let Some(more) = more {
        (from, to) = (from.min(more.0), to.max(more.1));
        days = if listed { days } else { more.2 };
    }
    let said = |text: &str| HALVES.iter().copied().find(|h| text.contains(h));
    // "Every monday" goes on in "evening at 9".
    let next = spaced[to..].split([' ', ',']).nth(1).filter(|w| HALVES.contains(&w.trim_end_matches('s'))).unwrap_or("");
    let to = if next.is_empty() { to } else { to + 1 + next.len() };
    let to = to + [" of the week", " of the year"].iter().find(|w| spaced[to..].strip_prefix(**w).is_some_and(|after| after.starts_with([' ', ',']))).map_or(0, |w| w.len());
    let tidy = |text: &str| text.split_whitespace().collect::<Vec<_>>().join(" ");
    let before = &spaced[..from];
    let before = if before.ends_with(" alarm for") || before.ends_with(" reminder for") { &before[..before.len() - " for".len()] } else { before };
    let how = words.get(before.split_whitespace().count()).unwrap_or(&"").to_string();
    let (before, whole) = whole.map_or((before.to_string(), ""), |m| (format!("{}{}", &spaced[..m.0], &spaced[m.1..from]), &spaced[m.0..m.1]));
    Some(Often { days, half: said(&spaced[from..to]).or_else(|| said(whole)).unwrap_or(""), how, before: tidy(&before), after: tidy(spaced[to..].trim_start_matches(',')) })
}

/// "Every saturday night at 1" is already Sunday: the days it is on then.
pub(super) fn after_midnight(days: u8, half: &str, hour: u8) -> u8 {
    if hour < 5 && half == "night" || hour == 0 && half == "evening" { days << 1 & 0x7F | days >> 6 } else { days }
}

/// Whether what follows the days is an end, an exception or another time: "until i'm better", "except bank holidays", "and 5 at
/// night", "every other week". Lens Timer rings at one time on its days until somebody stops it.
fn goes_on(more: &str) -> bool {
    const ENDS: [&str; 31] = [
        "until", "till", "til", "'til", "untill", "except", "exept", "excluding", "but", "not", "never", "skip", "skipping", "unless", "during", "through", "thru", "throughout", "over", "once", "besides", "apart", "than", "minus", "every", "each", "twice",
        "alternate", "fortnightly", "biweekly", "other",
    ];
    const THEN: [&str; 14] = ["at", "noon", "midnight", "night", "bed", "bedtime", "before", "after", "lunch", "lunchtime", "dinner", "breakfast", "again", "one"];
    let when = more.trim_matches([',', ' ']).split(" to ").next().unwrap_or("");
    let words: Vec<&str> = when.split([' ', ',']).filter(|w| !w.is_empty()).collect();
    let next = words.get(1).copied().unwrap_or("");
    match words.first().copied().unwrap_or("") {
        "no" => next != "matter",
        "without" => next != "fail",
        "up" => words.len() == 1,
        // "Every monday as well as thursday".
        "as" => when.starts_with("as well as "),
        "and" | "plus" | "then" | "&" | "or" => a_number(next) || THEN.contains(&next) || HALVES.contains(&next.trim_end_matches('s')) || DAYS.contains(&next.trim_end_matches('s')) || time_of(next).is_some(),
        "from" | "starting" | "beginning" | "ending" | "stopping" | "after" | "before" | "for" | "in" => {
            let long = ["holidays", "holiday", "term", "ramadan", "lent", "season", "whole", "entire"];
            let words: Vec<&str> = words[1..].iter().copied().filter(|w| !long.contains(w)).collect();
            when.split(' ').any(|w| long.contains(&w)) || only_days(&words)
        }
        w => ENDS.contains(&w),
    }
}

/// The days of the week a text begins with, where they end and which: "monday", "mondays, wednesdays and fridays",
/// "weekdays". `each`: said with "on", where "monday" is one day and "mondays" or "monday and tuesday evenings" are all of
/// them.
fn week_days(text: &str, each: bool) -> Option<(usize, u8)> {
    let names = || DAYS.iter().enumerate().map(|(i, d)| (*d, 1 << i)).chain([("weekday", 0x1F), ("weekend", 0x60)]);
    let (mut to, mut days, mut all, mut plurals, mut ran) = (0, 0u8, !each, false, false);
    loop {
        // What Lens hears has no commas.
        let Some(joint) = (if to == 0 { Some("") } else { [", and ", " and ", " plus ", ", ", " "].into_iter().find(|s| text[to..].starts_with(s)) }) else { break };
        let rest = &text[to + joint.len()..];
        let lead = if to == 0 { None } else { ["every ", "on "].into_iter().find(|w| rest.starts_with(w)) };
        let day = names().find_map(|(d, day)| rest[lead.map_or(0, str::len)..].strip_prefix(d).map(|rest| (day, rest)));
        let Some((day, rest)) = day else { break };
        // "Monday-friday".
        let run = rest.strip_prefix('-').and_then(|r| DAYS.iter().enumerate().find_map(|(i, d)| Some((i, r.strip_prefix(d)?))));
        let (day, first): (u8, usize) = (day, day.trailing_zeros() as usize);
        let (day, rest) = run.map_or((day, rest), |(last, rest)| ((0..=(last + 7 - first) % 7).fold(0, |days, i| days | 1 << ((first + i) % 7)), rest));
        let plural = rest.starts_with('s') || HALVES.iter().any(|h| rest.strip_prefix(' ').and_then(|r| r.strip_prefix(h)).is_some_and(|r| r.starts_with('s')));
        let end = rest.strip_prefix('s').unwrap_or(rest);
        // "Watch the game on sunday, on weekdays" and "check monday on fridays" are no lists, and neither is
        // "every sunday monday is bin day".
        let alike = match lead {
            Some(lead) => joint.contains("and") || joint == " plus " || (lead == "on ") == each && (!each || plural == plurals) && !ran,
            None => true,
        };
        if to > 0 && (!alike || end.starts_with(" is ")) || !end.starts_with([' ', ',']) {
            break;
        }
        (to, days, all, plurals, ran) = (text.len() - end.len(), days | day, all || plural || run.is_some(), plural, run.is_some());
    }
    (all && days != 0).then_some((to, days))
}

/// Whether words end in a day that an alarm can't be set for: "december 28", "the 28th", "next week", "in 3
/// days", "monday and friday". One that rings at the next 5 o'clock is not what they asked for. In "book a
/// table for next week", "see what's on next week" and "finish it by the end of the month" the day belongs to
/// what they want to do.
fn far_day(words: &str) -> bool {
    far_words(words) > 0
}

/// How many words that day is, from the last.
fn far_words(words: &str) -> usize {
    const SEASONS: [&str; 5] = ["spring", "summer", "autumn", "fall", "winter"];
    // The last word first.
    let words: Vec<&str> = words.split([' ', ',']).filter(|w| !w.is_empty()).rev().collect();
    // "Next monday morning" is next monday, and "christmas morning" is christmas.
    let half = (HALVES.contains(words.first().unwrap_or(&"")) && words.get(1).is_some_and(|d| DAYS.contains(d) || FEASTS.contains(d) || *d == "day")) as usize;
    let words = &words[half..];
    let w = |i: usize| words.get(i).copied().unwrap_or("");
    let is = |i: usize, of: &[&str]| of.contains(&w(i));
    let month = |i: usize| MONTHS.iter().any(|m| w(i) == *m || w(i) == &m[..3]) || w(i) == "sept";
    // "Twenty eighth" is two words.
    let numbers = |from: usize| (from..from + 2).take_while(|i| nth(w(*i)) || small(w(*i))).count();
    let day = |i: usize| DAYS.contains(&w(i).trim_end_matches('s'));
    let long = |i: usize| ["day", "week", "fortnight", "month", "year"].contains(&w(i).trim_end_matches(['s', '\'']));
    // How many words "3" or "a couple of" is, before the one at `i`.
    let many = |i: usize| (i + 1..i + 5).take_while(|i| a_number(w(*i)) || nth(w(*i)) || is(*i, &["a", "few", "couple", "of", "other"])).count();
    // How many words the day is.
    let date = || {
        let year = (w(0).len() == 4 && w(0).starts_with("20")) as usize;
        let (n, of) = (numbers(year), year + 1 + is(year + 1, &["of"]) as usize);
        if n > 0 && month(year + n) {
            return year + n + 1;
        }
        if month(year) && numbers(of) > 0 {
            return of + numbers(of) + is(of + numbers(of), &["the"]) as usize;
        }
        // "On 31.12", "on 2026-12-31".
        if is(1, &["on"]) && w(0).contains(['.', '-']) && w(0).chars().all(|c| c.is_ascii_digit() || ['.', '-'].contains(&c)) {
            return 2;
        }
        if nth(w(0)) && is(n, &["the"]) { n + 1 } else { w(0).split_once('/').is_some_and(|(a, b)| small(a) && small(b.split('/').next().unwrap_or(""))) as usize }
    };
    let from_now = || match w(0) {
        "tomorrow" if is(1, &["after"]) => 2 + is(2, &["day"]) as usize + is(3, &["the"]) as usize,
        "tomorrow" if is(1, &["and", "or"]) && is(2, &["today", "tonight"]) => 3,
        // "Starting tomorrow", and nothing before it.
        "tomorrow" if words.len() < 4 && is(words.len() - 1, &["from", "starting", "beginning"]) => words.len(),
        "midweek" => 1,
        "weekly" | "monthly" | "yearly" if !is(1, &["the", "my", "our"]) => 1,
        "weekend" if is(1, &["this", "next", "on"]) => 2,
        "weekend" if is(2, &["on", "at", "over", "after"]) || is(1, &["other"]) && is(2, &["every"]) => 3,
        // "During the week", "friday week".
        "week" if is(1, &["the"]) && is(2, &["during"]) => 3,
        "week" if day(1) => 2,
        s if SEASONS.contains(&s) && is(1, &["the"]) && is(2, &["in"]) => 3,
        // "Friday after next".
        "next" if is(1, &["after"]) && (day(2) || long(2)) => 3 + is(3, &["the"]) as usize,
        // "A week tomorrow".
        "today" | "tomorrow" if long(1) && many(1) > 0 => many(1) + 2,
        // "On the first of the month", "on the last friday of the month", "at the end of every month", "at the end of the week".
        "month" | "week" if is(1, &["the", "each", "every"]) && is(2, &["of"]) && (nth(w(3)) || day(3) || is(3, &["start", "beginning", "middle", "end", "day"])) => (4..7).find(|i| is(*i, &["the"])).map_or(4, |i| i + 1),
        "year" if is(1, &["new"]) && is(2, &["the"]) && is(3, &["in", "after"]) => 4,
        // "In 2 weeks time".
        "time" if long(1) && is(many(1) + 2, &["in"]) => many(1) + 3,
        // "A week from now", "2 weeks from friday".
        _ if is(1, &["from"]) && long(2) && many(2) > 0 => many(2) + 3,
        _ if long(0) => {
            // "In 3 days", "in a couple of weeks", "every other day".
            let many = many(0);
            if is(many + 1, &["in", "every", "each"]) { many + 2 } else { 2 * is(1, &["next", "this", "a"]) as usize }
        }
        // "Every other tuesday".
        _ if day(0) && is(1, &["other", "second", "third"]) && is(2, &["every"]) => 3,
        _ if day(0) => 1 + is(1, &["next", "this", "on"]) as usize,
        // "In march to renew the passport", "to renew the passport in march".
        _ if month(0) && is(1, &["in", "early", "mid", "late"]) => 2,
        _ => 0,
    };
    // "On christmas day", "on her birthday". The "at" in "look at flights for christmas" isn't the day's.
    let feast = || {
        // "To reflect on my day" and "to look back on the day" are about today.
        let this = is(0, &["day"]) && (is(1, &["my", "our", "whole", "entire"]) || is(1, &["the"]) && is(3, &["back", "reflect"]));
        let named = is(0, &FEASTS) || w(0).ends_with("day") && !this && !is(0, &["holiday", "today", "everyday", "yesterday"]);
        let stop = (1..5).find(|i| words.len() > i + 1 && is(*i, &["for", "from", "about"])).unwrap_or(5);
        // "To buy a cake on friday for tom's birthday" is for Friday.
        if named && stop < 5 && day(stop + 1) {
            return stop + 2;
        }
        // "After christmas" and "after mother's day" are days. "After a long day" is this evening.
        let after = !w(0).ends_with("day") || is(0, &["birthday"]) || w(1).ends_with("'s") || is(1, &["christmas", "easter", "boxing"]);
        let on = (1..stop).find(|i| named && (is(*i, &["on", "at", "for"]) || after && is(*i, &["after"]) || is(*i, &["before"]) && (long(i + 1) || is(i + 1, &HALVES)))).map_or(0, |i| i + 1);
        // "Call mum christmas eve", "call dad father's day", "hide the eggs easter morning".
        let whole = is(0, &["eve", "day"]) && (is(1, &FEASTS) || w(1).ends_with("'s"));
        if on > 0 { on } else if whole { 2 + is(2, &["new"]) as usize } else { (half > 0 && is(0, &FEASTS)) as usize }
    };
    let Some(n) = [date(), from_now(), feast()].into_iter().find(|n| *n > 0) else { return 0 };
    let the_tasks = match w(n) {
        "about" | "by" | "due" => true,
        // "To review next week", but not "to do my performance review next week".
        "plan" | "schedule" | "organise" | "organize" | "review" | "discuss" => words.get(n + 1).is_none_or(|w| *w == "to"),
        // "Look at next week", "sort out next week", "go over this week", "look forward to friday", "look back on this week". Not
        // "call ann back on january 4".
        "at" => is(n + 1, &["look"]),
        "out" => is(n + 1, &["sort"]),
        "over" => is(n + 1, &["go", "look"]),
        "to" => is(n + 1, &["ahead", "forward"]),
        "on" => is(n + 1, &["reflect"]) || is(n + 1, &["back"]) && is(n + 2, &["look", "think"]),
        // "The plan for next week" and "a budget for each month", but not "for every other week".
        "for" => n == 2 || !is(n - 1, &["every", "each"]),
        // "The photos of the 28th" and "the plan for the morning of the 28th", but not "the morning of the 28th".
        "of" => !is(n + 1, &HALVES) || is(n + 3, &["for", "about"]),
        // "Pay the rent before the 28th", but not "a week before the 28th" or "the friday before christmas".
        "before" => !long(n + 1) && !day(n + 1) && !is(n + 1, &HALVES) && !is(n + 1, &["hour", "hours", "weekend"]),
        // "The notes from monday" or "from this week", but not "to take my pills from the 28th".
        "from" => n == 1 && day(0) || long(0) && is(n - 1, &["this"]),
        // "The email from last friday", but not "on the last friday".
        "last" => n == 1 && day(0) && !is(2, &["every", "each", "the"]),
        // "To pack my bag for the next day", "to plan the next week", "to plan my next week".
        "the" => n == 2 && is(1, &["next"]) && is(3, &["for", "plan", "about", "review"]),
        // "To book time off in july".
        _ => is(words.len() - 1, &["to"]) && (month(0) || is(0, &SEASONS)) && is(words.len() - 2, &["plan", "organise", "organize", "schedule", "prepare", "book", "look"]),
    };
    // "To ask if they're open on the 28th", "to decide what to cook next week", "to renew the pass that expires next month", "to book the
    // flights for a trip in march". Not "that i have a flight next week" and "to return the book i borrowed next friday".
    let earlier = &words[(n + 1).min(words.len())..];
    let asked = |i: usize, w: &str| match w {
        // "The man who fixed the roof next week".
        "who" | "which" | "where" if earlier.get(i + 2).is_some_and(|w| ["the", "a", "an", "my", "our", "his", "her", "those"].contains(w)) => false,
        "what" | "what's" | "where" | "who" | "who's" | "which" | "how" | "whether" | "if" => true,
        "when" => earlier.get(i + 1).is_some_and(|w| ["ask", "check", "see", "out", "know", "decide"].contains(w)),
        "that" | "that's" | "which's" => earlier[..i].iter().any(|w| ["is", "are", "due", "expires", "expire", "ends", "out", "starts"].contains(w)) || w == "that's",
        _ => false,
    };
    let tells = ["ask", "tell", "text", "message", "email", "let"].contains(&words[words.len() - 1 - is(words.len() - 1, &["to"]) as usize]) && earlier.iter().any(|w| CLAUSE.contains(w));
    let asks = !is(n - 1, &["every", "each"]) && (tells || earlier.iter().enumerate().any(|(i, w)| asked(i, w)));
    // "To buy tickets to the concert in may".
    let trip = month(0) && is(1, &["in"]) && (words[2..].iter().any(|w| ["for", "about"].contains(w)) || words[2..words.len().max(3) - 1].contains(&"to") && ["buy", "book", "get", "order", "invite"].contains(&words[words.len() - 1 - is(words.len() - 1, &["to"]) as usize]));
    let the_tasks = the_tasks || asks || trip;
    if the_tasks && words.len() > n + 1 { 0 } else { n + half }
}

/// Whether words are a day, days or a length of days and nothing more: "friday", "the 28th", "2 weeks", "the end
/// of the month".
fn only_days(words: &[&str]) -> bool {
    let day = |w: &str| {
        let one = w.trim_end_matches('s');
        DAYS.contains(&one) || nth(w) || MONTHS.contains(&w) || ["weekend", "weekday", "day", "week", "fortnight", "month", "year", "today", "tomorrow", "christma", "easter", "new", "summer", "winter", "spring", "autumn", "then"].contains(&one)
    };
    let with = |w: &str| {
        ["on", "the", "next", "this", "last", "and", "or", "for", "of", "a", "an", "one", "few", "couple", "other", "in", "end", "rest", "first", "also", "eve", "now", "to", "just", "only"].contains(&w)
            || HALVES.contains(&w.trim_end_matches('s'))
            || a_number(w)
    };
    words.iter().any(|w| day(w)) && words.iter().all(|w| day(w) || with(w))
}

/// Whether what to do again and again ends in how long, or which days not: "until next friday", "except for
/// sunday", "for 10 days", "monday to friday". Lens Timer rings on its days until somebody stops it. "To turn the
/// heating off until monday" every friday is all what to do.
pub(super) fn limited(what: &str, days: u8) -> bool {
    const HABITS: [&str; 10] = ["take", "do", "use", "give", "feed", "walk", "water", "practise", "practice", "drink"];
    let words: Vec<&str> = what.split([' ', ',']).filter(|w| !w.is_empty()).collect();
    let weekly = days.count_ones() == 1;
    let long = |w: &str| ["day", "week", "fortnight", "month", "year"].contains(&w.trim_end_matches('s'));
    (1..words.len()).any(|i| {
        let (w, last, rest) = (words[i], words[i - 1], &words[i + 1..]);
        let next = rest.first().copied().unwrap_or("");
        let stops = match w {
            // "Count the till for the day".
            _ if ["the", "a", "my", "our"].contains(&last) => false,
            "except" | "exept" | "excluding" | "starting" | "beginning" | "ending" | "stopping" | "skip" => true,
            // "Take my vitamins for 8 weeks" every sunday.
            "for" if weekly && rest.len() == 2 && a_number(next) && ["week", "month", "year"].contains(&rest[1].trim_end_matches('s')) => true,
            "until" | "till" if weekly && rest.iter().any(|w| MONTHS.contains(w) || long(w)) => true,
            // "Take my antibiotics for 10 days", but not "cook for 3 days", "for next week" and "for the week".
            "for" => {
                let some = ["a", "an", "one"].contains(&next) || a_number(next) || next == "the" && (rest.contains(&"rest") || rest.contains(&"next") && rest.last() != Some(&"day") || rest.len() > 2 && rest[rest.len() - 1].ends_with('s'));
                !weekly && some && rest.last().is_some_and(|w| long(w)) && !["buy", "cook", "pack", "get", "make", "book", "plan", "prepare", "order", "shop", "pause", "stop", "hold", "freeze"].contains(&words[0])
            }
            // "The notes from today", "the mess from last week" and "reply to the email from monday" are what to do.
            "from" => {
                let habit = last == "apart" || HABITS.contains(&words[0]) || ["start", "begin", "go"].contains(&words[0]);
                !weekly && !["today", "last", "this", "the"].contains(&next) && (habit || !words[..i].iter().any(|w| ["the", "my", "our"].contains(w)))
            }
            // "Take my antibiotics this week", but not "do the schedule for next week".
            "this" | "next" => !weekly && rest.len() == 1 && long(next) && HABITS.contains(&words[0]) && !words[..i].iter().any(|w| ["for", "about", "of"].contains(w)),
            "to" | "thru" | "through" => !weekly && (DAYS.contains(&last) || ["up", "now"].contains(&last)),
            w => !weekly && LIMITS.contains(&w),
        };
        stops && only_days(rest)
    })
}

/// "every evening at 9" is 21, and "every night at 1" is after midnight.
pub(super) fn in_half(hour: i64, half: &str) -> i64 {
    let h = hour % 12;
    let early = half == "morning" || h == 0 && half != "afternoon" || half == "night" && h < 5;
    if early { h } else { h + 12 }
}

/// Whether a time can be in that part of the day: "9 tonight" can, "11 this afternoon" can't. `near`: they stand side by
/// side. "In the morning at 3" is before dawn, and "in the morning to pick up the kids at 3" names two times.
fn in_part(part: &str, time: &str, near: bool) -> bool {
    let Some((hour, _, either)) = time_of(time) else { return false };
    let h = hour % 12;
    match last_word(part) {
        "morning" => if either { h > if near { 0 } else { 4 } } else { hour < 12 },
        "afternoon" => if either { h < 7 } else { (12..19).contains(&hour) },
        "evening" => if either { h > 3 } else { !(4..16).contains(&hour) },
        _ => either || !(5..16).contains(&hour),
    }
}

/// Takes "tonight" or "in the morning" off the end of what to do, where it says when.
fn part_of<'a>(about: &'a str, time: &str) -> Option<(&'a str, &'static str)> {
    let (what, part) = PARTS.iter().find_map(|p| about.trim_end_matches(',').strip_suffix(p)?.strip_suffix(' ').map(|a| (a, *p)))?;
    let its_day = ["for", "about", "of"].contains(&last_word(what)) || part != "tonight" && last_word(what) == "from";
    (in_part(part, time, part != "this morning") && !its_day && !for_later(what, part, time)).then_some((what, part))
}

/// Whether that part of the day belongs to what to do, and at 9 is the next 9 to come: "the email i got this morning",
/// "pack my bag for school in the morning", "ask tom if he can drive me in the morning". By the time, it says when. Only
/// "the cake for the party tonight at 2" and "wine for dinner tonight at 10" are for something that comes later.
fn for_later(what: &str, part: &str, time: &str) -> bool {
    // What is packed or charged for the evening before: "my bag for school in the morning". Not "plan for retirement in the morning".
    const EARLY: [&str; 24] = [
        "school", "work", "trip", "flight", "drive", "journey", "interview", "surgery", "airport", "exam", "test", "race", "game", "match", "appointment", "nursery", "college", "uni", "hike", "gym", "practice", "train", "class", "camp",
    ];
    let what = what.strip_prefix("to ").unwrap_or(what);
    let (verb, clause) = (first_word(what), has_clause(what));
    // "Review my goals for the week tonight" has a day of its own.
    if what.split([' ', ',']).any(|w| only_days(&[w.trim_end_matches("'s")])) {
        return false;
    }
    let is_for = what.split_once(" for ").is_some_and(|(_, w)| !a_number(first_word(w)));
    let gets = ["buy", "order", "book", "find", "get", "grab", "pick", "bring", "make", "cook", "bake", "print", "defrost", "thaw", "pack", "prepare", "iron", "charge", "wrap", "reserve"].contains(&verb) || verb == "take" && what.contains(" out");
    // "Get online for raid night".
    let gets = gets && !["get online", "get ready", "get dressed", "get changed", "get to", "get home", "get back", "get on", "get in"].iter().any(|w| what.starts_with(w));
    let ready = verb == "get" && what.contains(" ready");
    // "Ask tom to pick me up", but not "text mum to say hi".
    let theirs = what.split_once(" to ").is_some_and(|(_, w)| !["say", "wish", "thank", "ask", "check", "see", "let", "confirm", "arrange", "tell"].contains(&first_word(w)));
    match part {
        "this morning" => clause,
        "in the morning" => is_for && EARLY.contains(&last_word(what)) && (AHEAD.contains(&verb) || ready && !what.starts_with("get ready")) || ["ask", "tell", "text"].contains(&verb) && (clause || theirs) || what.contains(" because "),
        _ if part.ends_with("afternoon") => false,
        _ => {
            let h = time_of(time).map_or(0, |(h, ..)| h % 12);
            let eats = ["dinner", "supper"].contains(&last_word(what));
            let is_for = is_for || (h < 5 || eats) && [" about ", " before "].iter().any(|w| what.contains(w));
            let there = ready || ["go", "leave", "meet", "join", "wait", "head", "log", "be"].contains(&verb);
            h < 5 && part.ends_with("night") && (clause || is_for || what.ends_with(" due")) || h > 8 && is_for && (gets || eats) && !there && EVENTS.contains(&last_word(what))
        }
    }
}

/// A day or a part of it in the middle of what to do, and what is left without it: "to buy dog food tomorrow after work at 5:30",
/// "to take my pills tonight before bed at 10", "about coffee on friday with jules at 11". `Err` where it can't be told
/// whether it says when.
#[allow(clippy::type_complexity)]
fn in_the_middle(about: &str, time: &str) -> Option<Result<(String, Option<OneDay>, &'static str), ()>> {
    const GOES_ON: [&str; 40] = [
        "for", "to", "from", "about", "at", "with", "without", "before", "after", "when", "while", "if", "because", "so", "in", "on", "by", "near", "outside", "inside", "during", "around", "over", "and", "as", "again", "instead", "too", "also", "straight",
        "right", "then", "until", "till", "first", "lunchtime", "lunch", "dinner", "midday", "please",
    ];
    const ABOUT_A_DAY: [&str; 27] = [
        "confirm", "cancel", "swap", "discuss", "plan", "clear", "sort", "keep", "check", "finalise", "finalize", "arrange", "organise", "organize", "schedule", "review", "rearrange", "reschedule", "postpone", "move", "change", "skip", "cover", "free", "book", "agree", "settle",
    ];
    // Said beside the day, and no part of what to do.
    const DROPPED: [&str; 11] = ["first thing", "lunchtime", "lunch time", "around lunch", "lunch", "dinner time", "midday", "maybe", "exactly", "say", "please"];
    let what = to_do(about);
    let verb = first_word(what);
    let said = about.starts_with("that ") || ["i", "i'm", "i've", "we", "we're", "we've", "it's"].contains(&verb);
    for (i, _) in about.match_indices(' ') {
        let (before, rest) = (&about[..i], &about[i + 1..]);
        let day = rest.strip_prefix("on ").or_else(|| rest.strip_prefix("this ")).unwrap_or(rest);
        let day = ["today", "tomorrow"].iter().chain(&DAYS).find_map(|d| Some((*d, day.strip_prefix(d)?))).filter(|(_, r)| r.starts_with([' ', ',']));
        let part = PARTS.iter().find_map(|p| Some((*p, rest.strip_prefix(p)?))).filter(|(_, r)| r.starts_with([' ', ',']));
        let (day, part, after) = match (day, part) {
            (Some((day, after)), _) => {
                let half = HALVES.into_iter().find_map(|h| Some((h, after.trim_start().strip_prefix(h)?))).filter(|(_, r)| r.is_empty() || r.starts_with([' ', ',']));
                (Some((day, half.map_or("", |(h, _)| h))), "", half.map_or(after, |(_, r)| r))
            }
            (_, Some((part, after))) => (None, part, after),
            _ => continue,
        };
        let after = after.trim_start_matches([',', ' ']);
        let last = last_word(before);
        // "For tomorrow", "the friday game", "from monday", "every tuesday", "ask if he's free on friday".
        let of_more = [
            "to", "for", "of", "about", "from", "by", "until", "till", "the", "a", "an", "my", "our", "your", "his", "her", "their", "next", "last", "every", "each", "and", "or", "after", "before", "since", "due", "plan", "than", "not", "is", "are", "was", "between",
        ];
        // "That friday is picture day".
        let states = part.is_empty() && ["is", "are", "will", "starts"].contains(&first_word(after));
        // "Confirm friday with the caterer", "sort out saturday with the girls".
        let doing = to_do(before);
        let the_day = part.is_empty() && !rest.starts_with("on ") && !rest.starts_with("this ") && ABOUT_A_DAY.contains(&first_word(doing)) && doing.split(' ').skip(1).all(|w| ["out", "over", "through", "up", "off", "around"].contains(&w));
        // "Go over tomorrow with the team".
        let the_day = the_day || first_word(after) == "with" && ["go over", "go through", "talk through", "run through", "look over"].contains(&doing);
        // "Book a table on friday for 4 people", "invite mum on sunday for lunch".
        if part.is_empty() && first_word(after) == "for" && ["book", "reserve", "order", "invite", "schedule", "arrange"].contains(&first_word(doing)) {
            return Some(Err(()));
        }
        if the_day || states || of_more.contains(&last) && !the_till(before) || nth(last) || DAYS.contains(&last) || !said && has_clause(before) || !part.is_empty() && for_later(before, part, time) {
            continue;
        }
        let after = DROPPED.iter().find_map(|w| after.strip_prefix(w).filter(|r| r.is_empty() || r.starts_with([' ', ',']))).map_or(after, |r| r.trim_start_matches([',', ' ']));
        let known = after.is_empty() || GOES_ON.contains(&first_word(after));
        let again = after.split([' ', ',']).any(|w| only_days(&[w.trim_end_matches("'s")]) || ["tonight", "every", "weekend"].contains(&w));
        let half = day.map_or(part, |(_, half)| half);
        if known && !again && (half.is_empty() || in_part(half, time, false)) {
            return Some(Ok((format!("{before} {after}").trim().to_string(), day, part)));
        }
        // "The friday game" and "tomorrow never dies" are names.
        if day.is_some_and(|(d, _)| d == "tomorrow") || rest.starts_with("on ") || again {
            return Some(Err(()));
        }
    }
    None
}

/// The one day an alarm is for ("today", "tomorrow" or a weekday), and the half of it when they say.
type OneDay = (&'static str, &'static str);

/// Takes "tomorrow", "on friday" or "tomorrow evening" off a sentence: what is left, and the day.
/// It has to stand by the time or right after the asking: "remind me at 9 to plan tomorrow" and "to pack
/// for tomorrow at 9" are about tomorrow, not for it. In "next friday" and "monday and friday" it is part
/// of something else.
fn day_of(t: &str) -> (String, Option<OneDay>) {
    // "Remind me tomorrow", "an alarm for friday". Not "to set my alarm for tomorrow".
    let ends = [" me", " me up", " alarm", " alarm for", " alarm to", " alarm on"];
    let asks = |b: &str| !b.contains(" to ") && ends.iter().any(|w| b.ends_with(w));
    // `bare`: a weekday said without "on". What Lens hears has no commas: "monday wednesday friday".
    let of_more = |before: &str, day: &str, after: &str, bare: bool| {
        let before = before.trim_end_matches(',');
        let last = last_word(before);
        let next = after.split([' ', ',']).find(|w| !w.is_empty() && *w != "and" && *w != "or").unwrap_or("");
        // "About my appointment for friday" is for Friday, like the appointment. "About the homework for tomorrow" isn't.
        let event = last == "for" && before.starts_with(" remind me ") && !before.starts_with(" remind me to ") && !FOR_A_DAY.contains(&last_word(before.trim_end_matches(" for")));
        // "Remind me about", but not "an alarm for" and "an alarm at 7 for".
        let asked = before.strip_suffix(" for").is_some_and(|b| asks(b) || at_the_end(b).is_some_and(|(b, _)| asks(b)));
        let to_do = ["for", "about", "of"].contains(&last) && !event && !asked || before.ends_with(" to plan");
        // "Monday through saturday" is six days, and "every second friday" isn't the next one.
        let run = [" to", " through"].iter().any(|w| before.strip_suffix(w).is_some_and(|b| DAYS.iter().any(|d| b.ends_with(d))));
        let nth = bare && (["last", "alternate"].contains(&last) || nth(last) || NAMED.contains(&format!("{last} {day}").as_str()));
        // "Monday friday" is two days. "The uniforms for monday sunday evening" and "check when the train leaves on
        // friday wednesday" are for one of them.
        let earlier = before.trim_end_matches([' ', ',']).strip_suffix(last).unwrap_or("").trim_end().trim_end_matches(" on");
        let list = bare && DAYS.contains(&last) && !["for", "due", "by", "to", "plan"].contains(&last_word(earlier)) && !has_clause(earlier);
        // "A week tomorrow", "2 weeks on friday".
        let weeks = [" a week", " a fortnight", " 2 weeks", " two weeks", " 3 weeks", " three weeks"].iter().any(|w| {
            before.trim_end_matches(" on").strip_suffix(w).is_some_and(|b| !["by", "for", "of", "in", "within", "once", "twice", "times", "hour", "hours", "days", "minutes", "take", "wait", "it"].contains(&last_word(b)))
        });
        // "To move the meeting to friday", "to pay the bill before friday", "until friday".
        let ends = ["to", "before", "until", "till", "til", "except", "than", "but", "not", "since", "thru"].contains(&last) && !asks(before) && !the_till(before);
        to_do || run || nth || list || weeks || ends || DAYS.contains(&next) || ["tomorrow", "week"].contains(&next) || ["and", "or", "next", "after", "other", "from", "following"].contains(&last)
    };
    let spaced = format!(" {t} ");
    for day in ["today", "tomorrow"].iter().chain(&DAYS) {
        for lead in [" on ", " this ", " "] {
            for half in HALVES.into_iter().chain([""]) {
                let words = format!("{lead}{day} {half}");
                let words = words.trim_end();
                // "Tomorrow, at 9", "tomorrow, to call mum at 9".
                let Some(i) = [" ", ", at ", ", to "].iter().find_map(|next| spaced.rfind(&format!("{words}{next}"))) else {
                    continue;
                };
                let (before, after) = (&spaced[..i], spaced[i + words.len()..].trim_start_matches(','));
                // "To put the washing on tomorrow", but not "remind me on tomorrow" and "to call the bank on tomorrow".
                if lead == " on " && !DAYS.contains(day) && !asks(before) && (has_clause(before) || ["work", "put", "turn", "switch", "get", "keep", "leave", "try", "log", "sign", "move", "carry", "go", "hold", "add", "have", "pass", "wait", "check"].contains(&first_word(before.split_once(" to ").map_or(before, |(_, what)| what)))) {
                    continue;
                }
                // "To take my pills from tomorrow" and "to start my diet from monday" say when. "To read the notes from
                // monday" and "a week from tomorrow" don't, and "wake me up at 7 from tomorrow" means every day.
                let begins = |b: &str| *day == "tomorrow" || ["start ", "begin ", "stop ", "quit ", "resume "].iter().any(|w| b.starts_with(w));
                let from = before.strip_suffix(" from").filter(|b| b.strip_prefix(" remind me to ").is_some_and(begins) && after.starts_with(" at ") && !far_day(&format!("{before} now")));
                if from.is_none() && of_more(before, day, after, lead == " " && DAYS.contains(day)) {
                    continue;
                }
                let before = from.unwrap_or(before);
                // "Starting monday" by itself is every day from then on.
                let what = [" starting", " beginning"].iter().find_map(|w| before.strip_suffix(w)).unwrap_or(before);
                if what != before && asks(what) {
                    continue;
                }
                let timed = [" at ", " for ", " alarm "].iter().any(|w| before.trim_end_matches(" for").rsplit_once(w).is_some_and(|(_, time)| time_of(time).is_some()));
                if timed || after.starts_with(" at ") || asks(before) {
                    let what = if what.starts_with(" remind me to ") { what } else { what.trim_end_matches(" for") };
                    // "Finish the report by friday at 5", but not "stop by friday at 5".
                    let what = what.strip_suffix(" by").filter(|w| lead != " on " && !["stop", "drop", "come", "swing", "pass", "go", "call", "pop"].contains(&last_word(w))).unwrap_or(what);
                    let left = format!("{what}{after}").split_whitespace().collect::<Vec<_>>().join(" ");
                    return (left, Some((day, half)));
                }
            }
        }
    }
    (t.to_string(), None)
}

/// "Set a reminder to call mum at 5" is "remind me to call mum at 5", and one for tomorrow is "remind me
/// tomorrow". In "set a reminder to call mum for tomorrow at 5" the reminder is for tomorrow. "Remind me to
/// pack for tomorrow at 5" is about packing for tomorrow. `None`: "set a reminder to buy a cake for saturday
/// at 5" could be either.
pub(super) fn reminding(t: &str) -> Option<String> {
    const WAYS: [&str; 19] = [
        "set me a reminder ", "i need a reminder ", "i want a reminder ", "can i have a reminder ", "can i get a reminder ", "put a reminder ",
        "set a reminder ", "set reminder ", "set reminders ", "set up a reminder ", "create a reminder ", "make a reminder ", "give me a reminder ", "add a reminder ", "add reminder ", "schedule a reminder ", "new reminder ", "reminder ",
        "don't let me forget ",
    ];
    // "Pls remind me", "i want you to remind me".
    const OPENINGS: [&str; 6] = ["pls ", "plz ", "i want you to ", "i need you to ", "can u ", "could u "];
    let t = OPENINGS.iter().find_map(|w| t.strip_prefix(w)).unwrap_or(t);
    let t = full_days(t.trim_end_matches([',', ' ']));
    if let Some((when, what)) = when_then_asked(&t) {
        // "In the evening remind me about my meeting tomorrow at 9" has two times.
        if when.starts_with("in the ") && what.starts_with("about ") && what.split([' ', ',']).any(|w| only_days(&[w.trim_end_matches("'s")])) {
            return None;
        }
        return Some(format!("remind me {when} {what}"));
    }
    let Some(rest) = WAYS.iter().find_map(|p| t.strip_prefix(p)) else { return Some(t) };
    let rest = ["for me ", "on my phone ", "on my calendar ", "in my calendar "].iter().find_map(|w| rest.strip_prefix(w)).unwrap_or(rest);
    // "A reminder called dentist" is one for the dentist.
    let named = ["called ", "named ", "titled ", "saying ", "that says "].iter().find_map(|w| rest.strip_prefix(w)).map(|what| format!("for {what}"));
    let rest = named.as_deref().unwrap_or(rest);
    let day = |r: &str| match first_word(r) {
        "today" | "tonight" | "tomorrow" | "this" | "every" | "each" => Some(r.to_string()),
        "on" if r.strip_prefix("on ").is_some_and(|r| DAYS.iter().chain(&["weekday", "weekend"]).any(|d| r.starts_with(d))) => Some(r.to_string()),
        d if ["weekday", "weekend"].iter().chain(&DAYS).any(|day| d.trim_end_matches('s') == *day) => Some(format!("on {r}")),
        _ => None,
    };
    // `Err`: nobody can tell.
    let last = || -> Option<Result<String, ()>> {
        let (what, when) = rest.rsplit_once(" for ")?;
        let (d, time) = when.split_once(" at ")?;
        let d = d.trim_end_matches(',').trim_start_matches("on ");
        time_of(time)?;
        let again = d.starts_with("every ") || d.starts_with("each ");
        // "Set a reminder to pay the rent for december 28 at 9" and "for every month" are for days Lens can't set.
        // "The plan for next week" is what it is about.
        let far = || far_words(d) == d.split(' ').count() && (again || !["week", "month", "year", "weekend", "day", "birthday"].contains(&last_word(d)) && !FEASTS.iter().any(|w| d.contains(w)));
        let d = match day(d).filter(|d| only_a_day(d)) {
            // "Snacks for tonight" at 4 and "my bag for tomorrow morning" at 10pm: the day is what they are for.
            Some(d) => Some(d).filter(|d| again || !HALVES.contains(&last_word(d)) && !d.ends_with("tonight") || in_part(d, time, true))?,
            None => far().then(|| format!("on {d}"))?,
        };
        // "Call mum for tomorrow" is for tomorrow. Lunch is packed the evening before, and a cake is bought on either
        // day.
        let today = ["today", "tonight", "this"].contains(&first_word(&d));
        match what.strip_prefix("to ").filter(|_| !again).map(first_word) {
            Some(_) if today => Some(Ok(format!("{what} {d} at {time}"))),
            Some(w) if AHEAD.contains(&w) && !["plan", "set", "gas", "book"].contains(&w) && !what.contains(" for ") => None,
            Some(w) if EITHER.contains(&w) || AHEAD.contains(&w) || FOR_A_DAY.contains(&last_word(what)) || what.ends_with(" out") && !["bin", "trash", "rubbish", "garbage", "recycling", "dog", "cans"].iter().any(|w| what.contains(w)) => Some(Err(())),
            _ => Some(Ok(format!("{what} {d} at {time}"))),
        }
    };
    let said = match rest.strip_prefix("for ").and_then(day) {
        Some(d) => Some(d),
        // "Set a reminder tomorrow to book a table for friday at 5" has said when.
        None if !["to", "for", "about", "that"].contains(&first_word(rest)) => None,
        None => last().transpose().ok()?,
    };
    Some(format!("remind me {}", said.as_deref().unwrap_or(rest)))
}

/// "Tomorrow at 9 remind me to call mum", "every friday could you remind me to send the report at 5": when, and the rest.
/// Not "set an alarm at 6 every day to remind me", "every friday open my timesheet and remind me" and "the shop closes at 6
/// every day, remind me at 5".
pub(super) fn when_then_asked(t: &str) -> Option<(&str, &str)> {
    let (when, what) = t.split_once(" remind me ")?;
    let when = [",", " please", " can you", " could you", " will you", " would you", " please", ","].iter().fold(when, |when, w| when.trim_end_matches(w));
    says_when(when).then_some((when, what))
}

/// Whether a command names days of its own: "open slack on friday", "next week", "every weekday except friday". At a time it
/// runs today or tomorrow, so they would be lost.
pub(super) fn has_days(say: &str) -> bool {
    far_words(say) > 1 || take_days(say).is_some()
}

/// Whether words say a day and nothing more: "tomorrow", "on friday evening", "tonight", "every weekday".
fn only_a_day(d: &str) -> bool {
    let said = format!("remind me {d}");
    ["tonight", "this morning", "this afternoon", "this evening"].contains(&d) || day_of(&said).0 == "remind me" || take_days(&said).is_some_and(|o| o.rest() == "remind me")
}

/// Whether words say when and nothing more: "tomorrow at 9", "at 5pm", "every evening", "in the morning on".
fn says_when(when: &str) -> bool {
    let asked = format!("remind me {when}");
    let often = take_days(&asked);
    let (left, _) = day_of(&often.map_or(asked, |o| o.rest()));
    let Some(rest) = left.strip_prefix("remind me") else { return false };
    let rest = rest.trim_matches([',', ' ']);
    let timed = |r: &str| r.is_empty() || r.strip_prefix("at ").is_some_and(|time| time_of(time).is_some());
    timed(rest) || PARTS.iter().any(|p| rest.strip_prefix(p).is_some_and(|r| r.is_empty() || r.starts_with([' ', ',']) && timed(r.trim_start_matches([',', ' ']))))
}

/// "5pm to call mum" is a time and what it is for. In "10 to 5 to call mum" and "10 to 5 for work" the time
/// goes on past the first "to".
fn time_and_label<'a>(text: &'a str, word: &str) -> Option<(&'a str, &'a str)> {
    let goes_on = |time: &str, label: &str| word == " to " && time_of(&format!("{time} to {}", first_word(label))).is_some();
    text.rmatch_indices(word).map(|(i, w)| (&text[..i], &text[i + w.len()..])).find(|(time, label)| time_of(time).is_some() && !goes_on(time, label))
}

/// When an alarm rings: every one of `days`, or one day, or the next such hour.
#[derive(Clone, Copy, Default)]
struct Ring<'a> {
    days: u8,
    /// The half of the day said with those days.
    half: &'a str,
    day: Option<OneDay>,
    /// "Tonight" or "in the morning", said beside the time.
    part: &'a str,
    /// From this hour on, a bare hour on another day is in the morning.
    dawn: u8,
    /// Whether "my daily pill" says how often.
    daily: bool,
}

fn ring(time: &str, label: &str, on: Ring) -> Option<RawIntent> {
    // The part of the day only counts where the time doesn't say which half itself.
    let bare = time_of(time)?.2;
    let (mut h, m, either) = if bare { time_of(&format!("{time} {}", on.part))? } else { time_of(time)? };
    // "Before bed to take my pills" is to take them before bed.
    let how = label.trim().match_indices(" to ").map(|(i, w)| (&label.trim()[..i], &label.trim()[i + w.len()..])).find(|(_, what)| !["bed", "sleep", "work", "school"].contains(&first_word(what))).filter(|(how, _)| WITH.contains(&first_word(how)) && !how.contains(',') && how.split(' ').count() < 6).map(|(how, what)| format!("{what} {}", how.trim_start_matches("without fail")));
    let label = how.as_deref().unwrap_or(label).trim();
    let this = [on.part, time].iter().any(|p| p.ends_with("tonight") || p.contains("this "));
    let (mut days, mut day) = (on.days, on.day.map(|(d, _)| d));
    // "Tonight to call mum tomorrow at 9" names two days.
    if days != 0 && day.is_some() || this && day.is_some_and(|d| d != "today") {
        return None;
    }
    // "To take my daily pill at 9" is every day. "To go for my daily walk tomorrow at 9" and "at 9 to take my daily pill" aren't.
    if on.daily && days == 0 && day.is_none() && !this && ["take my daily ", "do my daily ", "have my daily ", "do our daily ", "about my daily ", "go for my daily ", "go on my daily "].iter().any(|w| label.starts_with(w)) {
        days = 0x7F;
    }
    // "Take my antibiotics for 7 days at 8" is every one of them.
    if limited(label, if days == 0 && label.starts_with("take my ") { 0x7F } else { days }) && (days != 0 || label.starts_with("take my ")) {
        return None;
    }
    let half = on.day.map_or(on.half, |(_, half)| half);
    // "Take my evening pills every day at 8" and "my morning run every day at 6", but not "email the evening team" and "get some
    // sleep before my night shift at 4".
    let whose = ["my", "our", "his", "her", "their", "take the", "watch the", "for a", "for an", "take a", "take an"];
    let does = ["take", "do", "have", "give", "go", "start", "watch", "write", "read", "record", "say", "leave", "get"].contains(&first_word(label));
    // "My evening dress", "my morning suit" and "get my night shift changed" say nothing of when.
    let then = |what: &str| {
        let words: Vec<&str> = what.split([' ', ',']).filter(|w| !w.is_empty()).collect();
        let ends = |i: usize| words.get(i).is_none_or(|w| ["for", "with", "without", "before", "after", "and", "at", "in", "on", "to", "from", "because", "when", "while", "by", "if", "so"].contains(w));
        ends(0) || (0..3).any(|i| words.get(i).is_some_and(|w| THEN.contains(&w.trim_end_matches('s'))) && ends(i + 1) && !words[..i].iter().any(|w| ["for", "with", "to", "of"].contains(w)))
    };
    let own = |half: &&str| {
        let said = whose.iter().find_map(|w| format!(" {label} ").split_once(&format!(" {w} {half} ")).map(|(before, after)| (before.trim_start_matches(" go for").to_string(), then(after))));
        does && in_part(half, time, true) && (*half != "night" || h % 12 > 4 || days == 0x7F && label.contains("night feed")) && said.is_some_and(|(b, then)| then && ![" for", " before", " after", " about"].iter().any(|w| format!("{b} ").contains(&format!("{w} "))))
    };
    let half = if (days != 0 || day.is_some_and(|d| d != "today")) && half.is_empty() { HALVES.into_iter().find(own).unwrap_or("") } else { half };
    let half = if either && half.is_empty() { usual_half(label, h) } else { half };
    let other_day = days != 0 || day.is_some_and(|d| d != "today") || !half.is_empty();
    // "To ask if he can work in the evenings at 9 am" is not every evening.
    if !either && ["evening", "afternoon"].contains(&half) && (1..12).contains(&h) {
        return None;
    }
    if either && !half.is_empty() {
        h = in_half(h as i64, half) as u8;
    } else if either && other_day {
        // On another day, or on every one, the next 7 o'clock to come doesn't say which half: 7 is the morning, 3 is
        // not. "To get up at 6" is the morning too, but not "to get up and stretch at 5".
        let up = ["get up", "wake up", "be up"].iter().find_map(|w| label.strip_prefix(w)).is_some_and(|w| w.is_empty() || [" early", " for ", " at "].iter().any(|n| w.starts_with(n)));
        let dawn = if up || label.starts_with("wake ") && !label.contains(" nap") { 5 } else { on.dawn };
        h = h % 12 + if h < dawn || h == 12 { 12 } else { 0 };
    }
    // "Every saturday night at 1" is already Sunday.
    if after_midnight(1, half, h) != 1 {
        days = after_midnight(days, half, h);
        day = match day {
            Some("tomorrow") => return None,
            Some(d) => Some(DAYS.iter().position(|w| *w == d).map_or(d, |i| DAYS[(i + 1) % 7])),
            None => None,
        };
    }
    let mut args = vec![("hour", ArgV::N(h as f64)), ("minute", ArgV::N(m as f64)), ("either", ArgV::B(either && !other_day))];
    if days != 0 {
        args.push(("days", ArgV::N(days as f64)));
    }
    if let Some(day) = day {
        args.push(("day", say(day)));
    }
    if !label.is_empty() {
        args.push(("label", say(&own_words(label))));
    }
    Some(intent("set_alarm", &args, 0.95))
}

/// What people do every morning or every evening, and call that: "my morning run", "my evening pills".
const THEN: [&str; 33] = [
    "pill", "medicine", "med", "medication", "tablet", "vitamin", "dose", "insulin", "drop", "injection", "run", "walk", "jog", "swim", "ride", "routine", "stretche", "workout", "yoga", "exercise", "prayer", "meditation", "shift", "meal", "new", "journal", "page",
    "practice", "skincare", "smoothie", "coffee", "feed", "bottle",
];

/// The half of the day that a task leaves no doubt about, for an hour that could be both: "go to bed at 10", "have breakfast at
/// 6". Not "make the bed" and "book a table for dinner".
fn usual_half(label: &str, h: u8) -> &'static str {
    const EVENING: [&str; 15] =
        [" to bed ", " before bed ", " in bed ", " bedtime ", " to sleep ", " with dinner ", " after dinner ", " have dinner ", " eat dinner ", " have supper ", " with supper ", " after work ", " maghrib ", " isha ", " iftar "];
    const COOKS: [&str; 5] = [" make dinner ", " cook dinner ", " start dinner ", " serve dinner ", " make supper "];
    const MORNING: [&str; 7] = [" with breakfast ", " before breakfast ", " after breakfast ", " before work ", " before school ", " fajr ", " suhoor "];
    let said = format!(" {} ", label.replace(',', ""));
    let has = |of: &[&str]| of.iter().any(|w| said.contains(w));
    let dines = [" for dinner ", " for drinks "].iter().any(|w| said.contains(w)) && ["meet", "join", "go", "be", "leave"].contains(&first_word(label));
    // "About dinner with anna", "i have dinner reservations".
    let dines = dines || ["about ", "i have ", "we have ", "i've got ", "we've got ", "i'm having ", "we're having "].iter().find_map(|w| label.strip_prefix(w)).unwrap_or(label).starts_with("dinner");
    // "Go to evening class", but not "cancel the evening class".
    let goes = [" evening class ", " evening mass ", " evening prayer ", " evening prayers "].iter().any(|w| said.contains(w)) && ["go to", "attend", "about", "join", "leave for", "head to"].iter().any(|w| label.starts_with(w));
    // "Give the dog his breakfast", but not "check the breakfast order".
    let eats = said.ends_with(" breakfast ") && ["have", "eat", "make", "cook", "give", "feed", "serve", "start", "get", "fix"].contains(&first_word(label));
    let planned = [" dinner reservation", " dinner plan", " dinner party", " dinner table"].iter().any(|w| said.contains(w));
    match h % 12 {
        7.. if dines => "evening",
        _ if planned => "",
        7.. if has(&EVENING) || goes || said.ends_with(" night shift ") => "evening",
        7..=9 if has(&COOKS) => "evening",
        5 | 6 if (has(&MORNING) || eats && !said.contains(" for breakfast ")) && !has(&EVENING) => "morning",
        _ => "",
    }
}

/// Words that say how or when else, before what to do: "before bed to take my pills".
const WITH: [&str; 8] = ["before", "after", "with", "when", "while", "if", "without", "during"];

/// The time a sentence ends in, and what stands before it. "To take my pills at 9 at night" has an "at" in its time.
fn at_the_end(text: &str) -> Option<(&str, &str)> {
    let (what, time) = text.rmatch_indices(" at ").map(|(i, w)| (&text[..i], &text[i + w.len()..])).find(|(_, time)| time_of(time).is_some())?;
    // "Fast for 24 hours starting at 8".
    let what = what.trim_end_matches(',');
    Some((what.strip_suffix(" starting").filter(|w| !["is", "are", "was", "it's"].contains(&last_word(w))).unwrap_or(what), time))
}

/// What to do, without the "to" that leads up to it. "Set an alarm for 5 to remind me to call mum" is to call mum.
fn to_do(what: &str) -> &str {
    let what = what.trim_matches([',', ' ', '-']);
    let what = what.strip_prefix("to ").or_else(|| what.strip_prefix("for ")).unwrap_or(what);
    what.strip_prefix("remind me ").map_or(what, to_do)
}

/// "Remind me every evening" and "to practise for my lesson on tuesdays at 6", where somebody says when before
/// they say what.
fn when_first(t: &str) -> Option<(&str, &str)> {
    let rest = t.strip_prefix("remind me ").filter(|r| !["to ", "that ", "about "].iter().any(|w| r.starts_with(w)))?;
    // "Remind me tomorrow, dentist at 3".
    let a_task = |what: &str| {
        let w = first_word(what).trim_end_matches('s');
        !DAYS.contains(&w) && !["at", "to", "for", "and", "in", "on", "not", "but", "except", "about", "that", "every", "each", "weekday", "weekend", "or", "from", "then"].contains(&w)
    };
    if let Some((when, what)) = rest.split_once(", ").filter(|(when, what)| only_a_day(when) && a_task(what)) {
        return Some((&t[..t.len() - rest.len() + when.len()], what));
    }
    // "Tonight i have a meeting at 9", "at 5pm call mum", "every day at 9 for my pills". Not "monday is a holiday", "friday the
    // 13th" and "tomorrow night's game".
    let said = rest.match_indices(' ').map(|(i, _)| i).take(12).collect::<Vec<_>>().into_iter().rev().find(|i| says_when(rest[..*i].trim_end_matches(',')));
    if let Some(i) = said {
        let (when, what) = (rest[..i].trim_end_matches(','), &rest[i + 1..]);
        // "At 5 again to call mum".
        let what = what.strip_prefix("again ").unwrap_or(what);
        let words: Vec<&str> = what.split([' ', ',']).filter(|w| !w.is_empty()).take(3).collect();
        let next = words.first().copied().unwrap_or("");
        let dated = (1..=words.len()).any(|n| only_days(&words[..n])) || HALVES.iter().any(|h| next.starts_with(h)) || next == "tonight" || next == "this" && words.get(1).is_some_and(|w| HALVES.contains(w));
        let states = ["is", "are", "was", "will", "has", "starts"].contains(&next);
        // "At 10 past", "at 10 after 6", "at 10 to midnight" and "at 8 and at 10" go on.
        let more = when.contains("at ") && (["past", "of", "mins", "min", "minutes", "and", "or", "hours"].contains(&next) || time_of(next).is_some() || ["to", "after", "before"].contains(&next) && words.get(1).is_some_and(|w| time_of(w).is_some()));
        // "At 9am pst to join the call", "at 9 monthly to pay the rent", "at 9 28 dec".
        const ODD: [&str; 33] = [
            "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec", "weekly", "monthly", "yearly", "fortnightly", "pst", "pdt", "est", "edt", "cst", "cdt", "mst", "mdt", "gmt", "utc", "bst", "cet", "cest", "ist", "aest", "pt", "et",
        ];
        let odd = when.contains("at ") && (ODD.contains(&next) || next.contains('/') || a_number(next) || ["a", "p"].contains(&next) && words.get(1) == Some(&"m"));
        let what_for = next != "for" || (when.contains("at ") || PARTS.contains(&when)) && words.get(1).is_some_and(|w| !a_number(w) && !["a", "an", "the"].contains(w) || ["the", "a", "an"].contains(w) && words.len() > 2 && !["next", "rest", "whole", "few", "couple", "hour", "minute", "while", "bit"].contains(&words[2]));
        if goes_on(what) || !dated && !states && !more && !odd && what_for && !["at", "in", "on"].contains(&next) {
            return Some((&t[..t.len() - rest.len() + when.len()], what));
        }
    }
    // "10 to 5" goes on.
    let goes_on = |i: usize| rest[i..].strip_prefix(" to ").map(first_word).is_some_and(|w| time_of(w).is_some());
    let i = [" to ", " that ", " about "].iter().flat_map(|w| rest.match_indices(w)).map(|(i, _)| i).filter(|i| !goes_on(*i)).min()?;
    Some((t[..t.len() - rest.len() + i].trim_end_matches(','), &rest[i + 1..]))
}

/// A reminder that says when before it says what: "every evening to practise for my lesson on tuesdays at 6". Any
/// day in what to do is a part of it. `None` where it isn't one, `Some(None)` where Lens Timer can't keep it.
fn said_first(asked: &str, asking: &str, task: &str) -> Option<Option<RawIntent>> {
    // "From today up to friday", "every day until friday that i need my pills". Not "remind me sign up to the gym at 5".
    if asking.strip_suffix(" up").is_some_and(a_day_in) || goes_on(task) {
        return Some(None);
    }
    let often = take_days(asking);
    let (days, each) = often.as_ref().map_or((0, ""), |o| (o.days, o.half));
    let (left, day) = day_of(&often.map_or(asking.to_string(), |o| o.rest()));
    let rest = left.strip_prefix("remind me")?.trim_start_matches(',').trim();
    // "Remind me this week to call the bank on friday at 9".
    if ["this week", "this weekend"].contains(&rest) {
        return Some(alarm(&format!("remind me {task}")).filter(|a| a.arg_str("day").is_some()));
    }
    let (rest, part) = PARTS.iter().find_map(|p| Some((rest.strip_prefix(p)?.trim_start_matches(',').trim(), *p))).unwrap_or((rest, ""));
    let own = rest.strip_prefix("at ").or_else(|| rest.strip_prefix("for ")).filter(|time| time_of(time).is_some());
    if !rest.is_empty() && own.is_none() {
        return None;
    }
    if days == 0 && day.is_none() && part.is_empty() {
        own?;
        let tonight = own.is_some_and(|time| time.ends_with("tonight") || time.contains(" this "));
        // "Remind me at 9 to take my pills every day" says the days last. "At 5 to ask how many he needs each day" doesn't.
        if !tonight && take_days(asked).is_some_and(|o| !o.of_the_task()) {
            return None;
        }
        // "At 9am dentist monday" is on Monday, and "at 9am dentist next tuesday" is on none that Lens can keep. "At 9 i have a
        // dentist appointment on monday" is at the next 9.
        let told = task.split(' ').any(|w| ["due", "expires", "ends", "is", "are"].contains(&w)) || ["to", "that", "about", "for", "i", "i'm", "i've", "i'll", "we", "we're", "we've", "my", "our", "the", "there's", "it's", "if", "when", "because"].contains(&first_word(task));
        if !told && !tonight && at_the_end(task).is_none() && (far_day(task) || day_of(&format!("remind me to {task} at 9")).1.is_some()) {
            return Some(said_together(&format!("remind me to {task} at {}", own?)));
        }
        // "At 8 to put the recycling out every other tuesday", "at 5 to pay the rent on the 1st of every month".
        let far = far_words(task);
        if task.split([' ', ',']).filter(|w| !w.is_empty()).rev().take(far).any(|w| ["every", "monthly", "weekly", "yearly"].contains(&w) || w == "each" && !has_clause(task)) {
            return Some(None);
        }
    }
    // "In the morning to call mum tomorrow at 9" says its day by the time.
    let named = day_of(&format!("remind me {task}"));
    let (task, day) = match (named.0.strip_prefix("remind me "), named.1) {
        (Some(left), Some(d)) if own.is_none() && days == 0 && day.is_none() && part.starts_with("in ") => (left, Some(d)),
        _ => (task, day),
    };
    let (what, time) = own.map(|time| (task, time)).or_else(|| at_the_end(task))?;
    let half = [each, part, day.map_or("", |(_, half)| half)].into_iter().find(|h| !h.is_empty()).unwrap_or("");
    // "Every day to walk the dog in the evening at 7", but not "every evening to pack what i need in the morning at 9".
    let at_end = part_of(what, time).filter(|(what, p)| {
        let its = own.is_none() && (p.starts_with("in ") || day.is_some_and(|(d, _)| d == "today"));
        // "At 9 to call mum in the evening".
        half.is_empty() && (its || own.is_some() && days == 0 && day.is_none() && *p != "this morning" && !has_clause(what))
    });
    let (what, part) = at_end.unwrap_or((what, part));
    // "Tonight to call mum tomorrow at 9" names two days, and "in the morning about my appointment at 3" two times.
    let today = part == "tonight" || part.starts_with("this ");
    let two_days = today && named.1.is_some_and(|(d, _)| d != "today");
    // "Tomorrow morning to catch my flight at 4" is before dawn. "In the morning to be home at 4" isn't.
    let dawn = half == "morning" && time_of(time).is_some_and(|(h, ..)| h == 4) && ["catch", "leave", "go", "wake", "get", "drive", "head", "milk", "feed", "start"].contains(&first_word(to_do(what)));
    if own.is_none() && (two_days || !half.is_empty() && !in_part(half, time, false) && !dawn) {
        return Some(None);
    }
    Some(ring(time, to_do(what), Ring { days, half: each, day, part, dawn: 7, daily: false }))
}

/// A reminder that comes back and says what before it says when: "to practise for the test on friday every evening at
/// 6". All of that is what to do. After its days somebody says for how long, and Lens Timer can't keep that.
fn said_last(asked: &str) -> Option<Option<RawIntent>> {
    let often = take_days(asked)?;
    let what = often.before.strip_prefix("remind me")?.trim();
    // "Starting tomorrow to take my pills", "for the next two weeks to take my pills".
    let lead: Vec<&str> = to_do(what).split(" to ").next().unwrap_or("").split(' ').collect();
    // "After dinner to take my pills" is no end.
    let ends = ["starting", "beginning", "from", "until", "except"].contains(&lead[0]) || lead[0] == "after" && goes_on(&lead.join(" "));
    if lead.len() > 1 && (only_days(&lead) || ends) {
        return Some(None);
    }
    let after = format!(" {}", often.after);
    let own = what.strip_prefix("at ").or_else(|| what.strip_prefix("for ")).and_then(|r| time_and_label(r, " to "));
    let (what, time, more) = if let Some((time, what)) = own {
        (what, time, after.as_str())
    } else if let Some((more, time)) = at_the_end(&after) {
        (what, time, more)
    } else if let Some((time, how)) = after.strip_prefix(" at ").and_then(|r| r.match_indices(' ').take(3).map(|(i, _)| (&r[..i], &r[i + 1..])).filter(|(time, how)| time_of(time).is_some() && WITH.contains(&first_word(how)) && !a_day_in(how)).last()) {
        // "Every day at 9 with food".
        (what, time, how)
    } else {
        let (what, time) = at_the_end(what).or_else(|| what.strip_prefix("at ").map(|time| ("", time)))?;
        (what, time, after.as_str())
    };
    let more = more.trim_matches([',', ' ']);
    // "To move the meeting from monday to friday at 3" is not on those days, and nobody can tell when it is.
    if often.of_the_task() && often.alone() || goes_on(more) {
        return Some(None);
    }
    // "At 8 every morning before work to feed the cat".
    let turned = more.split_once(" to ").filter(|_| to_do(what).is_empty() && WITH.contains(&first_word(more))).map(|(how, what)| format!("to {what} {}", how.trim_start_matches("without fail")));
    let more = turned.as_deref().unwrap_or(more);
    // "To put the bins out every other week on fridays", "twice a month on fridays".
    let spaced = format!(" {what}");
    let now_and_then = [" every ", " each "].iter().filter_map(|w| spaced.rfind(w).map(|i| &spaced[i + w.len()..])).any(|how| {
        let how: Vec<&str> = how.split(' ').collect();
        (how.len() > 1 || how == ["fortnight"]) && !how.contains(&"of") && only_days(&how)
    });
    let now_and_then = now_and_then || what.strip_suffix(" a month").is_some_and(|w| ["once", "twice", "times"].contains(&last_word(w)));
    // "To take my pills this week every day" ends, and "to start my course tomorrow every day" begins tomorrow. "To study
    // for my exam next week every evening" does neither.
    let bounded = often.days.count_ones() > 1 && !what.contains(" for ") && !what.contains(" about ") && {
        let ends = [" this week", " next week", " this month", " next month"].iter().any(|w| what.ends_with(w)) && far_day(what);
        ends || what.starts_with("to start ") && ["tomorrow"].iter().chain(&DAYS).any(|d| what.ends_with(d))
    };
    let words: Vec<&str> = more.split(" to ").next().unwrap_or("").split([' ', ',']).filter(|w| !w.is_empty() && !LIMITS.contains(w)).collect();
    if now_and_then || bounded || only_days(&words) || more.strip_prefix("and ").is_some_and(|w| HALVES.contains(&w)) {
        return Some(None);
    }
    let (more, part) = PARTS.iter().find_map(|p| more.strip_prefix(p).filter(|r| r.is_empty() || r.starts_with([' ', ','])).map(|r| (r, *p))).unwrap_or((more, ""));
    let at_end = part_of(what, time).filter(|(_, p)| often.half.is_empty() && part.is_empty() && (p.starts_with("in ") || *p == "at night"));
    let (what, part) = at_end.unwrap_or((what, part));
    // "To feed the starter every day to keep it alive", "to walk the dog every morning for an hour".
    let what = to_do(what);
    let more = if what.is_empty() { to_do(more) } else { more.trim_matches([',', ' ']) };
    Some(ring(time, &format!("{what} {more}"), Ring { days: often.days, half: often.half, day: None, part, dawn: 7, daily: false }))
}

/// What follows the asking for an alarm: "for 7" in "set my alarm for 7" and "7am" in "new alarm 7am".
fn after_alarm(t: &str) -> Option<&str> {
    let skip = |t: &'_ str, words: &[&str]| words.iter().find_map(|w| t.strip_prefix(w)).map_or(t.len(), str::len);
    let t = &t[t.len() - skip(t, &["set ", "make ", "create ", "add ", "new ", "put ", "i need ", "i want "])..];
    let t = &t[t.len() - skip(t, &["me "])..];
    let t = &t[t.len() - skip(t, &["an ", "a ", "the ", "my "])..];
    let rest = t.strip_prefix("alarm ")?;
    Some(rest.strip_prefix("to ").unwrap_or(rest))
}

/// An alarm, or a reminder whose one day stands with its time: "to pay the rent on friday at 5pm".
fn said_together(asked: &str) -> Option<RawIntent> {
    // "Every monday" comes off first, or its Monday is taken for the one day it is for.
    let often = take_days(asked);
    let (days, half) = often.as_ref().map_or((0, ""), |o| (o.days, o.half));
    let t = often.map_or(asked.to_string(), |o| o.rest());
    let (t, day) = day_of(&t);
    // "An alarm for 6" gets somebody up; "remind me at 6" is after work.
    let on = Ring { days, half, day, part: "", dawn: if t.starts_with("remind me") { 7 } else { 5 }, daily: true };
    // "In the morning at 6" is "6 in the morning".
    let turned = |rest: &str| {
        let rest = ["at ", "for "].iter().find_map(|w| rest.strip_prefix(w)).unwrap_or(rest);
        PARTS.iter().find_map(|p| Some(format!("{} {p}", rest.strip_prefix(p)?.strip_prefix(" at ")?))).unwrap_or_else(|| rest.to_string())
    };
    // "Set an alarm to wake me up at 6" is "wake me up at 6".
    if let Some(rest) = ["wake me up ", "wake me ", "get me up "].iter().find_map(|p| after_alarm(&t).unwrap_or(&t).strip_prefix(p)) {
        let time = turned(rest);
        // "At 6 for work", "for work at 7", "at 2 to feed the baby".
        let why = [" for ", " to "].iter().find_map(|w| time_and_label(&time, w).map(|(time, why)| (time, format!("{}{why}", w.trim_start()))));
        let why = why.or_else(|| at_the_end(rest).filter(|(why, _)| ["for ", "to "].iter().any(|w| why.starts_with(w))).map(|(why, time)| (time, why.to_string())));
        let (time, why) = why.map_or((time.clone(), String::new()), |(time, why)| (time.to_string(), why));
        // "At 7 for school tomorrow".
        let (why, day) = ends_on(&why).filter(|_| days == 0 && day.is_none()).map_or((why.as_str(), day), |(why, day)| (why, Some(day)));
        if goes_on(why) || a_day_in(why) {
            return None;
        }
        // The morning, unless they say. 12 is noon, and "at 5 for dinner" is a nap.
        let (h, m, either) = time_of(&time)?;
        let names = |of: &[&str]| why.split(' ').any(|w| of.contains(&w));
        let nap = h < 10 && names(&["dinner", "supper", "party"]) || h < 4 && names(&["lunch"]) || h < 6 && why.contains("pick up");
        let bare = either && half.is_empty() && day.is_none_or(|(_, half)| half.is_empty());
        let time = if bare { format!("{h}:{m:02} {}", if h == 12 || nap { "pm" } else { "am" }) } else { time };
        return ring(&time, format!("Wake up {why}").trim_end(), Ring { day, ..on });
    }
    if let Some(rest) = after_alarm(&t) {
        let rest = turned(rest);
        let kept = |time: &str, label: &str, on: Ring| ring(time, label, on).filter(|_| on.days != 0 || on.day.is_some() || !on_its_day(label));
        if let Some((time, label, w)) = [" called ", " named ", " labelled ", " to ", " for "].iter().find_map(|w| time_and_label(&rest, w).map(|(time, label)| (time, label, *w))) {
            // "For 5:30 for my flight on monday".
            if let Some((what, day)) = ends_on(label).filter(|_| w == " for " && days == 0 && day.is_none()) {
                return ring(time, what, Ring { day: Some(day), ..on });
            }
            return kept(time, label.strip_prefix("remind me ").map_or(label, to_do), on);
        }
        // "For work at 7", "to take my pills at 9 pm", "for my shift tonight at 10".
        let Some((what, time)) = at_the_end(&rest).filter(|(what, _)| !what.is_empty()) else { return kept(&rest, "", on) };
        let what = ["called ", "named ", "labelled "].iter().find_map(|w| what.strip_prefix(w)).unwrap_or(what);
        // "For my exams next few mornings", "for 10 minutes at 7".
        let often = ["minutes", "minute", "mins", "hour", "hours", "seconds", "day", "days", "night", "nights", "morning", "mornings", "evening", "evenings"].contains(&last_word(what)) && !what.ends_with("in the morning") && !what.ends_with("in the evening") && !what.ends_with("this evening") && !what.ends_with("this morning");
        if often || begins_far(what) || far_day(what) || far_day(&format!("on {what}")) || what.split(' ').any(|w| ["until", "till", "except"].contains(&w)) && !the_till(what) {
            return None;
        }
        let (what, part) = part_of(what, time).filter(|_| day.is_none() && half.is_empty()).unwrap_or((what, ""));
        return kept(time, if ["go off", "ring", "sound"].contains(&what) { "" } else { what }, Ring { part, ..on });
    }
    let t = t.strip_prefix("remind me ")?;
    let Some((about, time)) = at_the_end(t) else {
        let (what, time, more) = timed_inside(t)?;
        let (what, part) = part_of(what, time).filter(|_| day.is_none() && days == 0).unwrap_or((what, ""));
        if a_day_in(what) {
            return None;
        }
        return ring(time, &format!("{} {more}", to_do(what)), Ring { part, ..on });
    };
    let (about, part) = part_of(about, time).filter(|_| day.is_none_or(|(_, half)| half.is_empty())).unwrap_or((about, ""));
    let about = about.trim_end_matches(',');
    // "To call the bank on december 28 at 5", "december 28 to call the bank at 5".
    let leads = [" to ", " that ", " about ", " for "];
    let when = if leads.iter().any(|w| about.starts_with(w.trim_start())) { about } else { &about[..leads.iter().filter_map(|w| about.find(w)).min().unwrap_or(about.len())] };
    // "To move the meeting to friday on monday", "the homework due monday on sunday" and "the flight on saturday at
    // noon on friday": the first day is the meeting's, the homework's and the flight's.
    let the_tasks = day.is_some_and(|(own, _)| {
        DAYS.iter().any(|d| {
            let Some(what) = about.strip_suffix(d).and_then(|a| a.strip_suffix(' ')) else { return false };
            let later = asked.split_once(&format!("{what} {d}")).map_or("", |(_, a)| a);
            let on = [format!(" on {own}"), format!(" this {own}")];
            let of_it = ["to", "from", "for", "due", "by"].contains(&last_word(what));
            of_it || on.iter().any(|w| later.trim_start_matches(',').starts_with(w)) || later.starts_with(" at ") && on.iter().any(|w| later.contains(w))
        })
    });
    // "To call the bank this week on friday" and "to check the weather this weekend on thursday" are for that day.
    let this = day.is_some() && [" this week", " this weekend"].iter().any(|w| about.strip_suffix(w).is_some_and(|a| !["after", "until", "till", "from", "not", "but", "except", "before"].contains(&last_word(a))));
    let today = part == "tonight" || part.starts_with("this ");
    let its_own = the_tasks || this || today || day.is_some_and(|(d, _)| d == "today" || d == "tomorrow");
    // "To ring the vet tomorrow at 9 about the appointment on friday at 3" is at 9, and the 3 is the appointment's.
    let hour = |t: &str| Some(first_word(t)).filter(|w| time_of(w).is_some()).map(str::to_string);
    let left: Vec<String> = about.split(" at ").skip(1).filter_map(hour).collect();
    let own = day.and_then(|(d, _)| {
        let after = asked.split_once(d)?.1.trim_start_matches(',');
        hour(HALVES.iter().find_map(|h| after.strip_prefix(' ')?.strip_prefix(h)).unwrap_or(after).strip_prefix(" at ")?)
    });
    let the_appointments = own.is_some_and(|h| left.contains(&h));
    // "To buy a gift on friday for the party on saturday at 5" names two days.
    if day.is_some() && !the_tasks && in_the_middle(about, time).is_some_and(|m| m.is_err() || m.is_ok_and(|(_, d, _)| d.is_some())) {
        return None;
    }
    // "Just before the 5th to call the caterer" says when, so no part of it is the task's.
    // "Next friday i have a dentist appointment", "on the 28th call mum".
    let far_off = when == about && begins_far(about) || when != about && (far_day(when) || when.match_indices(' ').any(|(i, _)| far_day(&when[i + 1..])));
    let tonight = time.ends_with("tonight") || time.contains(" this ");
    if the_appointments || !its_own && far_day(about) || far_off || day.is_none() && part.is_empty() && !tonight && on_its_day(about) {
        return None;
    }
    if days == 0 && day.is_none() && part.is_empty() {
        if let Some(found) = in_the_middle(about, time) {
            let (about, day, part) = found.ok()?;
            return ring(time, to_do(&about), Ring { day, part, ..on });
        }
    }
    ring(time, to_do(about), Ring { part, ..on })
}

/// Whether words begin with a day that Lens Timer can't ring on: "next friday i have a dentist appointment", "the 5th for my exam".
fn begins_far(text: &str) -> bool {
    let lead: Vec<&str> = text.split([' ', ',']).filter(|w| !w.is_empty()).take(7).collect();
    (2..lead.len()).any(|n| far_words(&lead[..n].join(" ")) + ["on", "in"].contains(&lead[0]) as usize >= n)
}

/// Whether what to do names a day or a time.
fn a_day_in(text: &str) -> bool {
    text.split([' ', ',']).any(|w| only_days(&[w.trim_end_matches("'s")]) || HALVES.contains(&w) || ["tonight", "every", "each", "at"].contains(&w) || time_of(w).is_some())
}

/// "To leave at 5 to pick up the kids", "to call mum at 5 about the party": a time in the middle of what to do.
fn timed_inside(t: &str) -> Option<(&str, &str, &str)> {
    let (what, rest) = t.split_once(" at ")?;
    let (time, more) = rest.match_indices(' ').take(4).map(|(i, _)| (&rest[..i], &rest[i + 1..])).filter(|(time, _)| time_of(time).is_some()).last()?;
    let leave = first_word(more) == "for" && ["leave", "go", "head", "start"].contains(&first_word(to_do(what)));
    let joined = leave || ["to", "about", "because", "before", "after", "with"].contains(&first_word(more)) || more.starts_with("on my way");
    // "Check in for my flight at 9 to paris" and "invite bob to the meeting at 3 about the budget": it is theirs.
    let goes = ["join", "attend", "start", "host", "leave", "go", "watch", "play"].contains(&first_word(to_do(what)));
    let theirs = !goes && (EVENTS.contains(&last_word(what)) && last_word(what) != "guests" || ["flight", "train", "bus", "ferry", "interview", "appointment", "call"].contains(&last_word(what)) && what.split(' ').count() > 3);
    (what.starts_with("to ") && joined && !theirs && !has_clause(what) && !a_day_in(more) && !MOVES.contains(&first_word(to_do(what)))).then_some((what, time, more))
}

/// "My flight on monday", "school tomorrow": the day at the end of what an alarm is for, and what is left.
fn ends_on(why: &str) -> Option<(&str, OneDay)> {
    let cut = |text: &'_ str, w: &str| text.strip_suffix(w).and_then(|r| r.strip_suffix(' ')).map(str::len);
    let (what, half) = HALVES.into_iter().find_map(|h| Some((&why[..cut(why, h)?], h))).unwrap_or((why, ""));
    let (what, day) = ["today", "tomorrow"].into_iter().chain(DAYS).find_map(|d| Some((&what[..cut(what, d)?], d)))?;
    let what = what.strip_suffix(" on").or_else(|| what.strip_suffix(" this")).unwrap_or(what);
    let last = last_word(what);
    let other = ["next", "last", "every", "each", "and", "or", "from", "to", "until", "till", "after", "before", "by", "for", "the", "a", "my", "of", "than", "except", "not", "but"].contains(&last) || DAYS.contains(&last) || nth(last) || last == "week";
    (!what.is_empty() && !other).then_some((what, (day, half)))
}

/// "The monday meeting at 9", "about tomorrow's class at 6", "to watch sunday's match at 8", "next week's exam at 3": on
/// that day, not at the next such hour.
fn on_its_day(about: &str) -> bool {
    let about = to_do(about);
    let about = ["about ", "that ", "of ", "watch ", "join ", "attend ", "go to ", "be at "].iter().find_map(|w| about.strip_prefix(w)).unwrap_or(about);
    let words: Vec<&str> = ["the ", "my ", "our "].iter().find_map(|w| about.strip_prefix(w)).unwrap_or(about).split(' ').collect();
    let day = words[0].trim_end_matches("'s");
    let states = words.len() > 1 && ["is", "are", "will", "starts"].contains(&words[1]);
    words.len() > 1 && !states && (DAYS.contains(&day) || day == "tomorrow" || day == "next" && ["week's", "month's", "year's"].contains(&words[1]))
}

/// Whether what to do still has a time or a day in it that Lens didn't understand: "10 minutes before my meeting", "take a
/// tablet every 8 hours", "take one at 8 and", "water the plants on odd days". What it did read is then for something else.
/// `sure`: the time is said first, and the label is what comes after "to". Then "3 times" and "at 3 and take them home"
/// belong to it.
fn unread(label: &str, again: bool, sure: bool) -> bool {
    let words: Vec<&str> = label.trim_start_matches("on ").split([' ', ',']).filter(|w| !w.is_empty()).collect();
    let (last, before) = (words.last().copied().unwrap_or(""), words.iter().rev().nth(1).copied().unwrap_or(""));
    let clock = |w: &str| ["minute", "min", "hour", "hr"].contains(&w.trim_end_matches('s'));
    let half = |w: &str| HALVES.contains(&w.trim_end_matches('s')) || ["day", "days"].contains(&w);
    let long = |w: &str| clock(w) || half(w) || ["week", "month"].contains(&w.trim_end_matches('s'));
    let many = |w: &str| a_number(w) || ["a", "an", "the", "half", "few", "couple", "of", "or", "so", "other"].contains(&w);
    // "The night before my flight", "the morning of the exam", "on the day of the party".
    let n = words.iter().take(6).position(|w| ["before", "after"].contains(w)).or_else(|| (words.len() > 3 && words[0] == "the" && words[2] == "of" && half(words[1])).then_some(2)).unwrap_or(0);
    let ahead = words[..n].iter().all(|w| many(w) || long(w)) && words[..n].iter().any(|w| long(w));
    // "Every 8 hours", "every school night", "every 1st", "on odd days".
    let every = words.iter().enumerate().any(|(i, w)| {
        let how = &words[i + 1..];
        let end = how.last().copied().unwrap_or("");
        *w == "every" && (how.iter().take_while(|w| many(w) || clock(w)).any(|w| clock(w)) || how.len() < 3 && (half(end) || nth(end))) || *w == "on" && how.len() == 2 && half(end) && end.ends_with('s') && !DAYS.contains(&how[0])
    });
    // "Take one at 8 am and at 8 pm", "call mum at 5 and dad at 6".
    let two = !sure && label.match_indices(" at ").any(|(i, w)| label[i + w.len()..].match_indices(" and ").any(|(n, _)| time_of(&label[i + w.len()..][..n]).is_some()));
    // "Call mum and at 6 to call dad", "call ben tomorrow and on" friday.
    let two = two || label.ends_with(" and on") || label.match_indices(" and at ").any(|(i, w)| time_of(first_word(&label[i + w.len()..])).is_some());
    // "Take my pills twice" daily, "call mum the following" friday, "alternate" fridays.
    let part = PARTS.contains(&label) || label.contains("remind me ") || !sure && ["the night before ", "the day before ", "the week before ", "the evening before "].iter().any(|w| label.contains(w));
    // "Leave at 8 for the interview" at 9, "call ann at 9 about the party on friday" at 6.
    let early = !sure && label.match_indices(" at ").any(|(i, w)| {
        let more = &label[i + w.len()..];
        more.match_indices(' ').take(3).any(|(n, _)| time_of(&more[..n]).is_some() && ["for", "about", "tomorrow", "on", "to"].contains(&first_word(&more[n..])))
    });
    let how_often = last == "twice" || last == "times" && a_number(before);
    // "Call mum sat" and "visit nan sun evening" are days, but not "the sun", "sat nav" and "a mock sat".
    let short = |w: &str, before: &str| ["sat", "sun"].contains(&w) && !NO_DAY.contains(&before);
    let sat = short(last, before) || HALVES.contains(&last) && words.len() > 2 && short(before, words[words.len() - 3]);
    // "Take my pills morning and evening" is two times.
    let twice = ["and", "or", "&"].contains(&before) && HALVES.contains(&last.trim_end_matches('s'));
    // "At 8 and at 10 to take my pills": what is left over names a time.
    let first = words[..words.len().min(2)] == ["at"] || words.len() > 1 && words[0] == "at" && time_of(words[1]).is_some();
    let begins = ["starting", "beginning"].contains(&last) && !["is", "are", "was"].contains(&before) && !before.ends_with("'s");
    // "Pack lunches on school mornings", "some mornings". Not "plan my evenings".
    let some = ["mornings", "afternoons", "evenings", "nights"].contains(&last) && !["my", "our", "the", "his", "her", "their", "your", "for"].contains(&before) && !a_number(before) && !DAYS.contains(&before);
    let cut = part || early || first || twice || some && !sure || words.len() > 1 && (["and", "everyday", "alternate", "hourly", "biweekly", "fortnightly", "following"].contains(&last) || !sure && (begins || again && how_often) || sat);
    ahead || every || two || cut || !sure && words.len() > 1 && only_days(&words)
}

/// "set an alarm for 7:30", "wake me up at 6 tomorrow", "remind me on friday at 5pm to pay the rent".
pub(super) fn alarm(t: &str) -> Option<RawIntent> {
    // Most sentences ask for neither, and Lens Voice reads each of them while it is being said.
    if !["remind", "alarm", "wake me ", "get me up ", "let me forget "].iter().any(|w| t.contains(w)) {
        return None;
    }
    let asked = reminding(t)?;
    let first = when_first(&asked);
    let found = first.and_then(|(when, what)| said_first(&asked, when, what)).or_else(|| said_last(&asked)).unwrap_or_else(|| said_together(&asked))?;
    let sure = first.is_some_and(|(when, what)| ["to ", "that ", "about "].iter().any(|w| what.starts_with(w)) && when.strip_prefix("remind me ").is_some_and(|w| w.contains("at ") && says_when(w)));
    // "Pack my bag for school in the morning at 9" is said of tonight and of the morning.
    let open = !sure && found.args.contains(&("either", ArgV::B(true)));
    (!found.arg_str("label").is_some_and(|l| unread(l, found.arg_num("days").is_some(), sure) || open && l.ends_with(" in the morning"))).then_some(found)
}

#[cfg(test)]
mod tests {
    use super::super::everyday::days_words;
    use super::*;

    /// What Lens Timer is asked for: "9:00 tomorrow: call mum" or "21:00 every day: take my pills". "5:00?" is the next
    /// 5 o'clock to come, and "no" is a sentence Lens doesn't set anything for.
    fn read(said: &str) -> String {
        let Some(i) = alarm(said) else { return "no".into() };
        let n = |name: &str| i.arg_num(name).unwrap_or(0.0) as i64;
        let next = if i.args.contains(&("either", ArgV::B(true))) { "?" } else { "" };
        let day = i.arg_str("day").map(|d| format!(" {d}")).unwrap_or_default();
        let label = i.arg_str("label").map(|l| format!(": {l}")).unwrap_or_default();
        format!("{}:{:02}{next}{day}{}{label}", n("hour"), n("minute"), days_words(n("days")))
    }

    fn all(rows: &[(&str, &str)]) {
        let wrong: Vec<String> = rows.iter().filter(|(say, want)| read(say) != *want).map(|(say, want)| format!("{say:?}: {:?}, not {want:?}", read(say))).collect();
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    /// Every one of them reads the same.
    fn same(want: &str, said: &[&str]) {
        all(&said.iter().map(|s| (*s, want)).collect::<Vec<_>>());
    }

    /// "Remind me to {what}" at 5pm, where all of it is what to do.
    fn whole(tasks: &[&str]) {
        for what in tasks {
            let said = format!("remind me to {what} at 5pm");
            all(&[(&said, &format!("17:00: {what}"))]);
        }
    }

    #[test]
    fn an_alarm_or_a_wake_up() {
        all(&[
            ("set an alarm for 7", "7:00?"),
            ("set an alarm for quarter to 8", "7:45?"),
            // On another day the half is the usual one, or the one they say.
            ("set an alarm for 7 tomorrow", "7:00 tomorrow"),
            ("set an alarm for tomorrow at 7", "7:00 tomorrow"),
            ("set an alarm for tomorrow morning at 5", "5:00 tomorrow"),
            ("set an alarm for 8 tomorrow evening", "20:00 tomorrow"),
            ("set an alarm for 12 tomorrow", "12:00 tomorrow"),
            ("alarm friday 7am", "7:00 friday"),
            // An alarm for 6 gets somebody up. A reminder at 6 is after work.
            ("set an alarm for 6 on friday", "6:00 friday"),
            ("remind me on friday at 6 to call mum", "18:00 friday: call mum"),
            ("remind me to get up tomorrow at 6", "6:00 tomorrow: get up"),
            ("remind me to leave early tomorrow at 5", "17:00 tomorrow: leave early"),
            ("remind me to leave early tomorrow at 3", "15:00 tomorrow: leave early"),
            ("wake me up at 6", "6:00: Wake up"),
            ("wake me up at 12", "12:00: Wake up"),
            ("wake me up at 4 tonight", "4:00: Wake up"),
            ("wake me up tonight at 11", "23:00: Wake up"),
            ("wake me up in the morning at 6", "6:00: Wake up"),
            ("wake me up tomorrow evening at 7", "19:00 tomorrow: Wake up"),
            ("wake me up every monday at 6", "6:00 on Mondays: Wake up"),
            ("wake me up on weekday mornings at 7", "7:00 on weekdays: Wake up"),
            ("set an alarm for 6 every day", "6:00 every day"),
            ("set an alarm for 7 on weekdays and saturdays", "7:00 on Mondays, Tuesdays, Wednesdays, Thursdays, Fridays and Saturdays"),
            ("set an alarm for 7 tomorrow every day", "no"),
        ]);
        same("7:00 tomorrow", &["set my alarm for tomorrow at 7", "set the alarm for tomorrow morning at 7", "new alarm for tomorrow 7 am", "set an alarm at 7 for tomorrow", "set my alarm tomorrow at 7"]);
        all(&[
            ("set an alarm for 10pm tonight", "22:00"),
            ("set an alarm for tonight at 10", "22:00"),
            // Before dinner or before dawn, whichever comes first.
            ("set an alarm for 4 tonight", "4:00?"),
            ("set an alarm to go off at 7", "7:00?"),
            ("set an alarm for work at 7", "7:00?: work"),
            ("set an alarm to take my pills at 9 pm", "21:00: take my pills"),
            ("set an alarm to wake me up at 6", "6:00: Wake up"),
            ("set a daily alarm for 7am", "7:00 every day"),
            ("set an alarm for 7 monday to thursday", "7:00 on Mondays, Tuesdays, Wednesdays and Thursdays"),
            ("set an alarm for school days at 7", "no"),
            ("wake me up around 7", "7:00: Wake up"),
            ("wake me up at 6 for work", "6:00: Wake up for work"),
            ("wake me up for work at 7", "7:00: Wake up for work"),
            ("wake me up at 2 to feed the baby", "2:00: Wake up to feed the baby"),
            ("wake me up by 7", "7:00: Wake up"),
            ("wake me up at 7 for school tomorrow", "7:00 tomorrow: Wake up for school"),
            ("set an alarm for 5:30 for my flight on monday", "5:30 monday: my flight"),
            ("set an alarm for my shift tonight at 10", "22:00: my shift"),
            ("set an alarm called work at 7", "7:00?: work"),
            // A nap ends in the afternoon.
            ("wake me up at 5 for dinner", "17:00: Wake up for dinner"),
            ("wake me up at 3 to pick up the kids", "15:00: Wake up to pick up the kids"),
        ]);
        same("7:00 on weekdays", &["set an alarm for weekdays at 7", "set my alarm for weekdays at 7", "set an alarm for 7 on weekdays", "set an alarm every weekday at 7", "set an alarm every weekday, at 7"]);
        same("7:00 on weekdays: Wake up", &["wake me up every weekday, at 7", "wake me up each weekday at 7", "wake me up at 7 from monday to friday"]);
        same("no", &[
            "set an alarm for 7 on friday and saturday", "wake me up at 7 the day after tomorrow", "set an alarm for 7 on december 28", "set an alarm for 7 for the friday meeting", "set an alarm for next friday for my exam at 7",
            "set an alarm for work until friday at 7", "set an alarm for 10 minutes at 7",
        ]);
    }

    /// What stands before "to" is when. Everything after it is what to do, whatever days it names.
    #[test]
    fn when_is_said_before_what() {
        all(&[
            ("remind me tomorrow to call mum at 5pm", "17:00 tomorrow: call mum"),
            ("remind me tomorrow, to call mum at 9", "9:00 tomorrow: call mum"),
            ("remind me at 5pm to pack for tomorrow", "17:00: pack for tomorrow"),
            ("remind me tomorrow to buy a gift for the party on saturday at 5pm", "17:00 tomorrow: buy a gift for the party on saturday"),
            ("remind me on friday to plan the next week at 4", "16:00 friday: plan the next week"),
            ("remind me on friday to plan each day of the trip at 9", "9:00 friday: plan each day of the trip"),
            ("remind me every evening at 9 to take my pills", "21:00 every day: take my pills"),
            ("remind me at 9 every evening to take my pills", "21:00 every day: take my pills"),
            ("remind me every evening to plan tomorrow at 9", "21:00 every day: plan tomorrow"),
            ("remind me every evening to plan the next day at 9", "21:00 every day: plan the next day"),
            ("remind me every evening to write down what i did today at 9", "21:00 every day: write down what i did today"),
            ("remind me every evening to practise for my lesson on tuesdays at 6", "18:00 every day: practise for my lesson on tuesdays"),
            ("remind me every friday to turn the heating off until monday at 5", "17:00 on Fridays: turn the heating off until monday"),
            ("remind me every friday at 3 to hold the package until tomorrow", "15:00 on Fridays: hold the package until tomorrow"),
            ("remind me every weekday to count the till for the day at 8", "8:00 on weekdays: count the till for the day"),
            ("remind me today to call mum tonight at 9", "21:00 today: call mum"),
            // Only a part of the day, and the day by the time.
            ("remind me in the morning to call mum at 9", "9:00: call mum"),
            ("remind me in the morning to call mum tomorrow at 9", "9:00 tomorrow: call mum"),
            ("remind me in the evening to call mum on friday at 7", "19:00 friday: call mum"),
            ("remind me this week to call the bank on friday at 9", "9:00 friday: call the bank"),
        ]);
        // No "to" after it.
        all(&[
            ("remind me tonight i have a meeting at 9", "21:00: i have a meeting"),
            ("remind me this evening call gran at 8", "20:00: call gran"),
            ("remind me tomorrow, dentist at 3", "15:00 tomorrow: dentist"),
            ("remind me 5pm call mum", "17:00: call mum"),
            ("remind me at 9am dentist monday", "9:00 monday: dentist"),
            ("remind me friday i have a dentist appointment at 9", "9:00 friday: i have a dentist appointment"),
            ("remind me at 8 rent due on friday", "8:00?: rent due on friday"),
            ("remind me tonight for the game at 8", "20:00: the game"),
            ("remind me every day at 9 for my pills", "9:00 every day: my pills"),
            ("remind me tonight before bed to take my pills at 10", "22:00: take my pills before bed"),
            ("remind me after work tomorrow to call mum at 6", "18:00 tomorrow: call mum after work"),
        ]);
        // Before dawn, where it can't be anything else.
        all(&[
            ("remind me tomorrow morning to catch my flight at 4", "4:00 tomorrow: catch my flight"),
            ("remind me every morning to milk the cows at 4", "4:00 every day: milk the cows"),
            ("remind me every night to feed the baby at 3", "3:00 every day: feed the baby"),
        ]);
        // Two days, and only one of them can be meant.
        same("no", &["remind me tomorrow morning to pick up the kids at 3", "remind me tonight to call mum tomorrow at 9", "remind me this evening to call mum on friday at 9", "remind me tonight to study for the test on friday at 9"]);
    }

    /// With the time said first too, whatever follows "to" is what to do.
    #[test]
    fn the_time_first_leaves_the_rest_alone() {
        for what in [
            "move the meeting from monday to friday", "tell my boss i can't work weekends", "ask if they open in the evenings", "sign leo up for football on saturdays", "book the hall for every tuesday", "book a day at the spa", "call back 3 times", "end the day",
            "check the doors twice", "pick up the kids at 3 and take them to practice", "see if the sale is starting", "put on sun cream", "study for the sat", "wrap up my workday", "plan weeknight dinners", "not to forget my keys", "call ben around noon",
        ] {
            let label = what.strip_prefix("not to ").map_or(what.to_string(), |w| format!("not to {w}"));
            let said = what.strip_prefix("not to ").map_or(format!("to {what}"), |w| format!("not to {w}"));
            all(&[(&format!("remind me at 5 {said}"), &format!("5:00?: {label}")), (&format!("remind me tomorrow at 9 {said}"), &format!("9:00 tomorrow: {label}"))]);
        }
        all(&[
            ("remind me at 9 tonight to tell sam the bins go out every wednesday", "21:00: tell sam the bins go out every wednesday"),
            ("remind me on friday at 5 to leave early", "17:00 friday: leave early"),
            ("remind me every weekday at 5 to get up and stretch", "17:00 on weekdays: get up and stretch"),
            ("remind me every day at 7 to do my stretches 3 times", "7:00 every day: do my stretches 3 times"),
            ("remind me every monday at 9 to book the evening class", "9:00 on Mondays: book the evening class"),
            ("remind me at 9 to take my daily pill", "9:00?: take my daily pill"),
        ]);
    }

    #[test]
    fn when_comes_before_the_asking() {
        same("9:00 tomorrow: call mum", &["tomorrow at 9 remind me to call mum", "tomorrow at 9, remind me to call mum", "at 9 tomorrow remind me to call mum", "tomorrow at 9 can you remind me to call mum"]);
        all(&[
            ("at 5pm remind me to call mum", "17:00: call mum"),
            ("at 8 remind me to take my pills every day", "8:00 every day: take my pills"),
            ("at 8 remind me every day to take my pills", "8:00 every day: take my pills"),
            ("every monday at 9 remind me i have a meeting", "9:00 on Mondays: i have a meeting"),
            ("every friday could you remind me to send the report at 5", "17:00 on Fridays: send the report"),
            ("tonight at 9 remind me to revise for the exam next week", "21:00: revise for the exam next week"),
            ("in the morning remind me about the bins at 7", "7:00: about the bins"),
        ]);
        same("no", &["in the evening remind me about my meeting tomorrow at 9", "every friday at 5 open my timesheet and remind me to fill it in"]);
    }

    /// Said the other way round, the day that stands by the time is when.
    #[test]
    fn the_day_by_the_time_is_when() {
        all(&[
            ("remind me to call mum tomorrow, at 9", "9:00 tomorrow: call mum"),
            ("remind me to email tom about friday tomorrow at 5pm", "17:00 tomorrow: email tom about friday"),
            ("remind me to prepare for monday on sunday at 9", "9:00 sunday: prepare for monday"),
            ("remind me to move the meeting to friday on monday at 9", "9:00 monday: move the meeting to friday"),
            ("remind me to log the hours from monday to friday on saturday at 9", "9:00 saturday: log the hours from monday to friday"),
            ("remind me to check in for the flight on monday on sunday at 9", "9:00 sunday: check in for the flight on monday"),
            ("remind me to pack clothes for each day tomorrow at 8pm", "20:00 tomorrow: pack clothes for each day"),
            ("remind me to call the bank this week on friday at 9", "9:00 friday: call the bank this week"),
            ("remind me to join the weekly on tuesday at 10", "10:00 tuesday: join the weekly"),
            ("remind me to set off at 7 tomorrow at 6am", "6:00 tomorrow: set off at 7"),
            ("remind me to plan tomorrow at 9 pm", "21:00: plan tomorrow"),
            // From then on, where the task is to start.
            ("remind me to start my diet from monday at 8am", "8:00 monday: start my diet"),
            ("remind me to take my pills from tomorrow at 9", "9:00 tomorrow: take my pills"),
            // Friday night at 1 is already Saturday.
            ("remind me to lock up on friday night at 1", "1:00 saturday: lock up"),
            ("remind me to lock up on friday evening at 12", "0:00 saturday: lock up"),
            ("remind me to lock up tomorrow night at 1", "no"),
        ]);
        // The day, or the time, in the middle of what to do.
        all(&[
            ("remind me to buy dog food tomorrow after work at 5:30", "17:30 tomorrow: buy dog food after work"),
            ("remind me to meet ann tomorrow for lunch at 12", "12:00 tomorrow: meet ann for lunch"),
            ("remind me to pick up the kids on thursday from their dad's at 6", "18:00 thursday: pick up the kids from their dad's"),
            ("remind me about the call on monday with head office at 10", "10:00 monday: about the call with head office"),
            ("remind me to take my pills tonight before bed at 10", "22:00: take my pills before bed"),
            ("remind me to call mum tomorrow in the evening at 8", "20:00 tomorrow: call mum"),
            ("remind me to leave at 5 to pick up the kids", "5:00?: leave to pick up the kids"),
            ("remind me to call mum tomorrow at 5 about the party", "17:00 tomorrow: call mum about the party"),
            ("remind me to put the washing on tomorrow at 9", "9:00 tomorrow: put the washing on"),
            ("remind me to see what's on tomorrow at 9", "9:00 tomorrow: see what's on"),
            ("remind me to count the till tomorrow at 9", "9:00 tomorrow: count the till"),
            ("remind me to call the bank on tomorrow at 9", "9:00 tomorrow: call the bank"),
            ("remind me to check email tomorrow after work at 5", "17:00 tomorrow: check email after work"),
            ("remind me to join the call at 3 about the budget", "3:00?: join the call about the budget"),
            ("remind me to take my evening pills tomorrow at 8", "20:00 tomorrow: take my evening pills"),
            ("remind me that tomorrow is trash day at 8 pm", "20:00: that tomorrow is trash day"),
            ("remind me about the homework for tomorrow at 8 pm", "20:00: about the homework for tomorrow"),
            // The day itself is what it is about.
            ("remind me to confirm friday with the caterer at 10", "10:00?: confirm friday with the caterer"),
            ("remind me to go over tomorrow with the team at 5pm", "17:00: go over tomorrow with the team"),
        ]);
        // Two times or two days, and nobody can tell which is the reminder's.
        same("no", &[
            "remind me to buy a gift on friday for the party on saturday at 5", "remind me to ring the vet at 9 tomorrow about the appointment on friday at 3", "remind me to leave at 8 for the interview at 9",
            "remind me to ring the vet tomorrow at 9 about the appointment on friday at 3", "remind me to call mum tomorrow at 9 and dad on friday at 10", "remind me to leave on monday at 8 for the interview at 9",
            "remind me to buy a cake on friday for tom's birthday at 9", "remind me to call mum on friday and saturday at 9", "remind me to book a table on friday for 4 people at 9", "remind me to check in for my flight at 9 to paris",
            "remind me to tell the kids at 8 to go to bed at 9",
        ]);
        // The thing is on that day, and the next such hour is today.
        same("no", &["remind me to watch sunday's match at 4 pm", "remind me to join monday's call at 10", "remind me about tomorrow night's game at 8", "remind me about the monday meeting at 9"]);
        all(&[("remind me tonight at 8 about tomorrow night's game", "20:00: about tomorrow night's game")]);
    }

    #[test]
    fn days_that_come_back() {
        // Wherever the day of the week stands, "every Monday" is every one of them.
        same("9:00 on Mondays: take the bins out", &[
            "remind me to take the bins out every monday at 9", "remind me every monday at 9 to take the bins out", "remind me at 9 every monday to take the bins out", "remind me to take the bins out on mondays at 9",
            "set a reminder to take the bins out every monday at 9",
        ]);
        // More than one of them: typed with commas, and heard without.
        same("9:00 on Mondays, Wednesdays and Fridays: water the plants", &[
            "remind me to water the plants on mondays, wednesdays and fridays at 9", "remind me every monday, wednesday and friday at 9 to water the plants", "remind me every monday wednesday and friday at 9 to water the plants",
        ]);
        same("21:00 on Mondays: take the bins out", &["remind me to take the bins out every monday evening at 9", "remind me on monday evenings at 9 to take the bins out"]);
        same("9:00 every day: take my pills", &[
            "remind me to take my pills every morning, at 9", "remind me every morning, to take my pills at 9", "remind me to take my pills each morning at 9", "remind me each day at 9 in the morning to take my pills",
        ]);
        same("7:00 on weekdays: call mum", &["set a reminder for each weekday to call mum at 7", "remind me to call mum each weekday at 7", "remind me monday to friday to call mum at 7", "remind me to call mum monday through friday at 7"]);
        all(&[
            ("remind me at 5 on weekdays to stretch", "17:00 on weekdays: stretch"),
            ("remind me to water the plants on mondays and fridays at 9", "9:00 on Mondays and Fridays: water the plants"),
            ("remind me every afternoon at 12 to eat", "12:00 every day: eat"),
            ("remind me at 1 every night to go to bed", "1:00 every day: go to bed"),
            ("remind me every sunday at 10 to water the plants", "10:00 on Sundays: water the plants"),
            ("remind me to put the bins out every week on tuesdays at 8pm", "20:00 on Tuesdays: put the bins out"),
            ("remind me to water the plants once a week on sundays at 9", "9:00 on Sundays: water the plants"),
            ("set a reminder for monday to friday at 9 to clock in", "9:00 on weekdays: clock in"),
            ("remind me everyday at 5 to stretch", "17:00 every day: stretch"),
            ("remind me to stretch once a day at 9", "9:00 every day: stretch"),
            ("remind me to read 10 pages a day at 9", "9:00 every day: read 10 pages"),
            // Every Saturday night at 1 is already Sunday.
            ("remind me every saturday night at 1 to lock up", "1:00 on Sundays: lock up"),
            // The half of the day can stand in what to do.
            ("remind me to take my pills in the morning at 8 every day", "8:00 every day: take my pills"),
            ("remind me to walk the dog in the evening at 7 every day", "19:00 every day: walk the dog"),
            ("remind me every day to walk the dog in the evening at 7", "19:00 every day: walk the dog"),
            ("remind me to take my evening pills every day at 8", "20:00 every day: take my evening pills"),
            ("set a reminder for 9 pm to take my pills every day", "21:00 every day: take my pills"),
            ("remind me to go for my morning run every day at 6", "6:00 every day: go for my morning run"),
            ("remind me every day to set the table for dinner in the evening at 7", "19:00 every day: set the table for dinner"),
            ("remind me to take my pills mornings at 8", "8:00 every day: take my pills"),
            ("remind me to call mum on the weekends at 10", "10:00 at weekends: call mum"),
            ("remind me to take my pills monday to friday with breakfast at 8", "8:00 on weekdays: take my pills with breakfast"),
            ("remind me monday to saturday to open the shop at 9", "9:00 on Mondays, Tuesdays, Wednesdays, Thursdays, Fridays and Saturdays: open the shop"),
            ("remind me to work out every mon/wed/fri at 6", "18:00 on Mondays, Wednesdays and Fridays: work out"),
            ("remind me to take the bins out every tuesday & thursday at 9", "9:00 on Tuesdays and Thursdays: take the bins out"),
            // The days stand in the middle of it.
            ("remind me to go every friday to the gym at 6", "18:00 on Fridays: go to the gym"),
            ("remind me to take my pill at 9 every day for my blood pressure", "9:00 every day: take my pill for my blood pressure"),
            ("remind me at 9 every night before bed to take my pill", "21:00 every day: take my pill before bed"),
            ("remind me to take my pills every day at 9 with food", "9:00 every day: take my pills with food"),
            ("remind me to count the till every day at 9", "9:00 every day: count the till"),
            ("remind me at weekends at 9 to wash the car", "9:00 at weekends: wash the car"),
            // What to do has days of its own.
            ("remind me to plan the next day every evening at 9", "21:00 every day: plan the next day"),
            ("remind me to plan tomorrow every evening at 9", "21:00 every day: plan tomorrow"),
            ("remind me to read 10 pages a day every night at 9", "21:00 every day: read 10 pages a day"),
            ("remind me to floss twice a day every day at 9 pm", "21:00 every day: floss twice a day"),
            ("remind me to go to the gym three times a week on mondays, wednesdays and fridays at 6", "18:00 on Mondays, Wednesdays and Fridays: go to the gym three times a week"),
            ("remind me to review this week every friday at 4", "16:00 on Fridays: review this week"),
            ("remind me to study for the test on friday every evening at 7", "19:00 every day: study for the test on friday"),
            ("remind me to study for my exam next week every evening at 7", "19:00 every day: study for my exam next week"),
            ("remind me to study for the exam on the 28th every evening at 7", "19:00 every day: study for the exam on the 28th"),
            ("remind me to pick up the kids every day from school at 3pm", "15:00 every day: pick up the kids from school"),
            ("remind me to pick emma up every tuesday from ballet at 6", "18:00 on Tuesdays: pick emma up from ballet"),
            ("remind me to take my vitamins every day from now on at 9", "9:00 every day: take my vitamins from now on"),
            ("remind me about football practice every tuesday starting at 6", "18:00 on Tuesdays: about football practice"),
            // "Daily" and "everyday" are also names for things.
            ("remind me at 9 to send the daily report", "9:00?: send the daily report"),
            ("remind me at 9 to send the daily, weekly and monthly numbers", "9:00?: send the daily, weekly and monthly numbers"),
            ("remind me to buy everyday shoes at 5pm", "17:00: buy everyday shoes"),
            ("remind me to do my daily flashcards at 8 pm", "20:00 every day: do my daily flashcards"),
        ]);
    }

    /// Lens Timer rings on its days until somebody stops it. How long it goes on, and a day it leaves out, it can't keep.
    #[test]
    fn a_reminder_that_ends_or_skips_a_day_is_refused() {
        same("no", &[
            "remind me to take my pills every day this week at 9", "remind me to take my pills this week every day at 9", "remind me to swim every day but sunday at 9", "remind me to take my pills starting on the 28th every day at 9",
            "remind me to put the bins out once a month on fridays at 9", "remind me to start my course tomorrow every day at 9", "remind me every friday except next friday to take the bins out at 9",
            "remind me to take my antibiotics for the next 5 days every day at 8", "remind me to take my antibiotics for 7 days at 8 am", "remind me every day up to friday to take my pills at 8", "remind me starting monday at 9 to take my pills",
            "remind me every morning and evening at 7 to feed the cat", "remind me to swim every day other than sunday at 9", "remind me to clock in monday to friday except wednesday at 9", "remind me to take my antibiotics every day through friday at 9",
            "remind me to take my antibiotics at 8 every day till i'm better", "remind me to take my antibiotics until friday at 9", "remind me every friday at 5 to water the plants until june", "remind me every day at 9 to take my pills this week",
            "remind me to pack lunches on school mornings at 7", "remind me most mornings at 7 to stretch", "remind me winter mornings at 7 to scrape the car", "remind me to water the garden warm evenings at 8", "remind me to call mum at the weekend at 5",
            "remind me at 9 every day until friday that i need my pills", "remind me at 8 every morning and at 10 every night to take my pills", "remind me to go to the gym at 6 every monday and at 10 on saturday", "remind me every tuesday every other week to put the bins out at 8",
        ]);
    }

    /// It rings within a week, or every week. A day further off, or one of several, isn't today.
    #[test]
    fn a_day_it_cannot_ring_on_is_refused() {
        for when in [
            "on december 28", "december 28th", "december 28 2026", "on 28 december", "on the 28th", "on december twenty eighth", "on the twenty eighth of december", "on december 28, 2026", "on 12/28", "on 31.12", "next week", "next friday", "this weekend",
            "on the weekend", "over the weekend", "the day after tomorrow", "in 3 days", "in a couple of days", "in a week", "every week", "every other day", "every other monday", "once a month", "weekly", "on friday and saturday", "on christmas day",
            "the day before halloween", "on her birthday", "at easter", "on good friday", "on black friday", "on the first of the month", "on the 1st of every month", "at the end of the month", "each month", "every fortnight", "in 45 days",
            "in 2 weeks time", "a week from now", "2 weeks from friday", "in the new year", "in early january", "a week before march 3", "the night before the 28th", "on the morning of the 28th", "next monday morning", "on the last friday of the month",
            "every second friday", "every third day", "today and tomorrow", "after christmas", "from next week", "from the 1st of january", "every other week on tuesdays", "every weekday next week", "every evening until the 5th", "every monday or friday",
            "friday week", "at the end of the week", "every other weekend", "on weekdays from january 4", "every day from monday", "every day starting tomorrow", "every day from christmas", "every weekday starting in march", "on the friday before the 28th", "a day after christmas",
        ] {
            same("no", &[&format!("remind me to call mum {when} at 9"), &format!("remind me {when} to call mum at 9"), &format!("remind me {when} at 9 to call mum")]);
        }
        // What somebody has, needs or did doesn't make the day a part of it.
        same("no", &["remind me that i have a dentist appointment next friday at 9", "remind me i need to call the bank next friday at 9", "remind me to call the man who fixed the roof next week at 9", "remind me to call anna back on january 4 at 9"]);
        same("no", &["remind me next friday i have a dentist appointment at 9", "remind me on the 28th call mum at 5", "remind me at 9am dentist next tuesday", "remind me every other sunday bins at 9"]);
        same("no", &["set a reminder for december 28 at 5pm", "set a reminder for the day after tomorrow at 9", "set a reminder for monday, wednesday and friday at 9", "set a reminder for christmas at 9", "remind me just before the 5th to call the caterer at 10"]);
    }

    #[test]
    fn tonight_and_the_other_parts_of_the_day() {
        same("21:00: call mum", &[
            "remind me tonight at 9 to call mum", "remind me to call mum tonight at 9", "remind me to call mum tonight, at 9", "remind me to call mum this evening at 9pm", "set a reminder for tonight to call mum at 9", "remind me later tonight to call mum at 9",
        ]);
        all(&[
            ("remind me to take my pills at 9 at night", "21:00: take my pills"),
            ("remind me at 9pm tonight to take my pills", "21:00: take my pills"),
            ("remind me at 3 tonight to feed the baby", "3:00?: feed the baby"),
            ("remind me to check for updates tonight at 10", "22:00: check for updates"),
            ("remind me to check if the door is locked tonight at 10", "22:00: check if the door is locked"),
            ("remind me that i need to call mum tonight at 9", "21:00: that i need to call mum"),
            ("remind me to make lunch for the kids in the morning at 7", "7:00: make lunch for the kids"),
            ("remind me to eat something before class this evening at 4", "16:00: eat something before class"),
            ("remind me to meet ann for dinner tonight at 8", "20:00: meet ann for dinner"),
            ("remind me to log in for the raid tonight at 9", "21:00: log in for the raid"),
            ("remind me to pack for the weekend tonight at 8", "20:00: pack for the weekend"),
            // At 10 is long before dinner, so the evening is dinner's.
            ("remind me to buy wine for dinner tonight at 10", "10:00?: buy wine for dinner tonight"),
            ("remind me to set the table for tonight at 5pm", "17:00: set the table for tonight"),
            ("remind me to reply to the email from this afternoon at 7", "7:00?: reply to the email from this afternoon"),
            // Tom drives in the morning. The asking comes before.
            ("remind me to ask tom to pick me up in the morning at 9", "no"),
            ("remind me to text mum to say hi in the morning at 9", "9:00: text mum to say hi"),
            // School is in the morning, and the bag is packed the evening before.
            ("remind me to pack my bag for school in the morning at 9", "no"),
            ("remind me to finish the report for monday in the morning at 9", "9:00: finish the report for monday"),
            ("remind me to nap in the afternoon sun at 5", "5:00?: nap in the afternoon sun"),
            ("remind me at 9am tonight to call mum", "no"),
            ("remind me at 1am tonight to call mum", "1:00: call mum"),
            ("remind me early tomorrow to call mum at 8", "8:00 tomorrow: call mum"),
            ("remind me first thing tomorrow to call mum at 8", "8:00 tomorrow: call mum"),
            ("remind me to move the meeting to friday at 9 tonight", "no"),
        ]);
    }

    /// Nobody goes to bed at 10 in the morning. Making the bed is another matter.
    #[test]
    fn what_to_do_can_say_which_half() {
        all(&[
            ("remind me to go to bed every day at 10", "22:00 every day: go to bed"),
            ("remind me at 11 to go to bed", "23:00: go to bed"),
            ("remind me before going to bed to take my pills at 10", "22:00: take my pills before going to bed"),
            ("remind me to make the bed every day at 10", "10:00 every day: make the bed"),
            ("remind me to have breakfast every day at 6", "6:00 every day: have breakfast"),
            ("remind me about dinner with anna on friday at 8", "20:00 friday: about dinner with anna"),
            ("remind me to make dinner reservations on saturday at 10", "10:00 saturday: make dinner reservations"),
            ("remind me to go to evening class on tuesday at 7", "19:00 tuesday: go to evening class"),
            ("remind me to cancel the evening class tomorrow at 9", "9:00 tomorrow: cancel the evening class"),
            ("remind me to start my night shift tomorrow at 10", "22:00 tomorrow: start my night shift"),
            ("remind me to do my night shift paperwork tomorrow at 10", "10:00 tomorrow: do my night shift paperwork"),
            ("remind me to take my evening blood pressure pills every day at 8", "20:00 every day: take my evening blood pressure pills"),
            ("remind me to pick up my evening dress tomorrow at 10", "10:00 tomorrow: pick up my evening dress"),
            // Said, so it stays.
            ("remind me to go to bed tomorrow at 10 in the morning", "10:00 tomorrow: go to bed"),
        ]);
    }

    #[test]
    fn other_ways_to_ask() {
        same("17:00: call mum", &[
            "set a reminder to call mum at 5pm", "set a reminder for 5pm to call mum", "set reminder to call mum at 5pm", "add a reminder to call mum at 5pm", "new reminder to call mum at 5pm", "reminder to call mum at 5pm", "don't let me forget to call mum at 5pm",
            "dont let me forget to call mum at 5pm", "pls remind me to call mum at 5pm", "i want you to remind me to call mum at 5pm",
        ]);
        // The day it is for can come last.
        same("17:00 tomorrow: call mum", &["set a reminder to call mum for tomorrow at 5pm", "set a reminder to call mum for tomorrow, at 5pm", "set a reminder for tomorrow to call mum at 5"]);
        all(&[
            ("set a reminder for 9 tomorrow to pay the rent", "9:00 tomorrow: pay the rent"),
            ("set a reminder for this friday to pay the rent at 5", "17:00 friday: pay the rent"),
            ("set a reminder for my dentist appointment tomorrow at 3pm", "15:00 tomorrow: my dentist appointment"),
            ("set a reminder for my dentist appointment for tomorrow at 3pm", "15:00 tomorrow: my dentist appointment"),
            ("set a reminder for weekdays to stretch at 9", "9:00 on weekdays: stretch"),
            ("set a reminder to call mum for tomorrow morning at 9", "9:00 tomorrow: call mum"),
            ("create a reminder to pay the rent for friday at 9am", "9:00 friday: pay the rent"),
            ("set a reminder to call mum for tonight at 9", "21:00: call mum"),
            ("set a reminder to take my pills for every day at 9", "9:00 every day: take my pills"),
            ("set a reminder for friday to prepare for monday at 9", "9:00 friday: prepare for monday"),
            ("set a reminder to take the bins out for tomorrow at 7", "7:00 tomorrow: take the bins out"),
            // Not where the time can't be in it. The bag is for tomorrow morning.
            ("set a reminder to pack my bag for tomorrow morning at 10pm", "22:00: pack my bag for tomorrow morning"),
            ("set a reminder to buy snacks for tonight at 4", "4:00?: buy snacks"),
            ("set a reminder to print the agenda for this afternoon at 11", "11:00?: print the agenda for this afternoon"),
            ("set a reminder to print the slides for monday morning at 4pm", "16:00: print the slides for monday morning"),
            ("set a reminder to order pizza for this afternoon at 11am", "11:00: order pizza for this afternoon"),
            ("set a reminder to defrost the chicken for tonight at noon", "12:00: defrost the chicken for tonight"),
            ("set a reminder to book a table for friday night at 10am", "10:00: book a table for friday night"),
        ]);
        same("no", &[
            "set a reminder to call mum for december 28 at 9", "set a reminder to call mum for next friday at 9", "set a reminder to call mum for next monday morning at 9", "set a reminder to call mum for every other week on fridays at 9",
            "set a reminder to call mum for every month at 9",
            // For Saturday, or bought on Saturday.
            "set a reminder to buy a cake for saturday at 5", "set a reminder to take the chicken out for tomorrow at 9", "set a reminder to do the prep for tomorrow at 5",
        ]);
        for what in ["look at the plan for next week", "print the slides for this meeting", "walk the dog for a week", "book flights for march", "buy a card for mother's day"] {
            all(&[(&format!("set a reminder to {what} at 5pm"), &format!("17:00: {what}"))]);
        }
    }

    /// A day in what to do says nothing of when.
    #[test]
    fn what_to_do_keeps_its_own_days() {
        whole(&[
            "pack for tomorrow", "pack for friday", "book a table for december 28", "plan next week", "read chapter 5", "send the 2024 report", "march", "call may", "read the second chapter", "go on holiday", "buy milk, eggs and bread", "write to 45 people",
            "read the book of the month", "finish the report by the end of the month", "look at flights for christmas", "turn on the lights for halloween", "look at the photos from yesterday", "read the notes from monday", "wish tom a happy new year",
            "give each child a gift", "pack an outfit for each day of the trip", "pay the rent before the 28th", "answer the email from last friday", "look at the photos from this morning", "look at the emails from this week", "relax after a long day",
            "set a budget for each month", "write a list for each day", "go over the plan for the morning of the 28th", "reflect on my day", "pack my bag for the next day", "book time off in july", "look ahead to next week", "read the notes from this week",
            "buy a dress for the wedding in june", "check what's due next week", "ask if they're open on the 28th", "put on sun cream", "plan my workday", "plan weeknight dinners", "study for the sat", "cancel my daily newspaper", "buy tickets to the concert in may",
        ]);
    }

    #[test]
    fn short_words_and_slips() {
        same("17:00 tomorrow: call mum", &["remind me to call mum tomorrow 5pm", "remind me tmrw 5pm to call mum", "remind me tomorow at 5 to call mum", "remind me tomorrow @ 5 to call mum", "remind me to call mum tomorrow arvo at 5", "remind me tomoz at 5 to call mum", "remind me to call mum tomorrow 17:00"]);
        same("21:00 every day: take my pill", &["remind me to take my pill evry night at 9", "remind me every night at 9pm to take my pill", "set a daily reminder at 9pm to take my pill", "remind me every single day at 9pm to take my pill"]);
        all(&[
            ("remind me to call ben around 5", "5:00?: call ben"),
            ("remind me at quarter after 5 to leave", "5:15?: leave"),
            ("remind me at 5 on the dot to call ben", "5:00?: call ben"),
            ("remind me to call ben around 5 tomorrow", "17:00 tomorrow: call ben"),
            ("remind me at 5 o clock to call ben", "5:00?: call ben"),
            ("remind me to call ben sat morning at 9", "9:00 saturday: call ben"),
            ("set alarm mon-fri 6am", "6:00 on weekdays"),
            ("wake me up at half 6", "6:30: Wake up"),
        ]);
    }

    /// A time or a day that Lens didn't understand is for something else than the one it did.
    #[test]
    fn a_time_left_over_is_refused() {
        same("no", &[
            "remind me an hour before the game at 7", "remind me on the day of the party to buy ice at 10 am", "remind me to call mum at 5 and dad at 6", "remind me to take my pills every 12 hours at 8", "remind me to water the plants on odd days at 9",
            "remind me 10 minutes before my meeting at 3", "remind me at 5 to call mum and at 6 to call dad", "remind me at 10 past to leave", "remind me at 10 after 6 to leave", "remind me to pack the night before the trip at 9",
            "remind me at 9am pst to join the call", "remind me at 9 monthly to pay the rent", "remind me at 9 28/12 to call the bank", "remind me at 9am jan 3 to call the bank", "remind me to book the meeting room at 3 to 5", "remind me to watch the 9pm news",
        ]);
    }

    #[test]
    fn ten_to_five_is_a_time() {
        same("4:50?: call mum", &["set a reminder for 10 to 5 to call mum", "remind me at 10 to 5 to call mum", "remind me to call mum at 10 to 5", "set an alarm for 10 to 5 to call mum", "set an alarm for 10 to 5 called call mum"]);
        all(&[
            ("set an alarm for 10 to 5 for work", "4:50?: work"),
            ("remind me at quarter to 1 to have lunch", "12:45?: have lunch"),
            ("remind me at 10 to 5 about the meeting", "4:50?: about the meeting"),
            ("remind me at 5 to get ready for 10 to 7", "5:00?: get ready for 10 to 7"),
            // Nothing to say.
            ("set a reminder for 10 to 5", "no"),
            ("remind me at 10 to 5", "no"),
            ("set a reminder for 5", "no"),
        ]);
    }
}
