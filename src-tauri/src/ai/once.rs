//! "When the download is done, shut down the PC", "pause the music in 20 minutes", "open Slack when I'm
//! back": reading the sentence. `tell` reads what is waited for, and the readers there are already read
//! what follows (docs/plans/tell-me-when.md, "Then do something about it"). `crate::tellme` does it.
//!
//! Both halves have to be understood, word for word, or it is no command at all. A sentence that is a
//! command as a whole stays one.

use super::everyday::{self, time_of};
use super::intent::{self, ArgV, RawIntent};
use super::reminders;
use super::several::{self, Kind};
use super::{calc, tell, tools};
use crate::tellme::then::{self, Call};
use serde_json::{json, Value};

/// What is waited for, as the arguments of `tell_when` or a time (`tellme::validate_when`).
type When = Value;

/// The words a condition comes after, and how it is read.
const LEADS: &[(&str, fn(&str) -> Option<When>)] = &[
    ("when ", event),
    ("once ", event),
    ("if ", event),
    ("as soon as ", event),
    ("the moment ", event),
    ("the minute ", event),
    ("after ", after),
    ("wait until ", event),
    ("wait till ", event),
    ("wait til ", event),
    ("wait for ", after),
    ("wait ", length),
    ("in ", length),
    ("at ", clock),
    ("tonight", |c| clock(&format!("tonight{c}"))),
    ("tomorrow", |c| clock(&format!("tomorrow{c}"))),
    ("today at ", |c| clock(&format!("today at {c}"))),
    ("this evening at ", |c| clock(&format!("this evening at {c}"))),
    ("this afternoon at ", |c| clock(&format!("this afternoon at {c}"))),
];

/// The most words a condition has. A question that starts with "when" can go on for much longer.
const LONGEST: usize = 14;

/// Words between the two halves, and politeness around a command.
const JOINS: &[&str] = &["and then ", "then ", "and ", "also ", "please ", "you can ", "can you ", "could you ", "lens ", "tell me and ", "let me know and ", "tell me, then ", "just "];
const TAILS: &[&str] = &[" and tell me", " and let me know", " as well", " too", " then", " for me", " please"];

/// "Show it" once a download is done, or once an app is.
const SHOW: &[&str] = &[
    "show it", "show me", "show it to me", "show me it", "show me the file", "show the file", "show me where it is", "show me the download", "open it", "open the file", "open that", "open its folder", "open the folder",
    "show me the folder", "show me the result", "bring it up", "bring it to the front", "bring it forward", "bring it back", "switch to it", "go to it", "go back to it", "put it in front",
];
/// "Start it again" once an app has closed.
const AGAIN: &[&str] = &["open it", "open it again", "start it", "start it again", "reopen it", "restart it", "launch it again", "launch it", "bring it back"];

/// Reads one sentence (already through `intent::normalize`).
pub fn parse(t: &str) -> Option<RawIntent> {
    if let Some(i) = every_so_often(t).or_else(|| on_days(t)) {
        return Some(i);
    }
    let eyed = watched(t);
    let t = eyed.as_deref().unwrap_or(t);
    let found = condition_first(t).or_else(|| command_first(t))?;
    let whole = |i: &RawIntent| i.confidence >= 0.9 && several::kind(t, i, &|_| false) == Some(Kind::Whole);
    (!intent::command(t).is_some_and(|i| whole(&i))).then_some(found)
}

/// "Keep an eye on the download and shut down the PC when it's done": about the download, not "it".
fn watched(t: &str) -> Option<String> {
    let rest = ["keep an eye on ", "keep watching ", "watch ", "monitor "].iter().find_map(|p| t.strip_prefix(p))?;
    let (what, rest) = rest.split_once(" and then ").or_else(|| rest.split_once(" and ")).or_else(|| rest.split_once(", then "))?;
    let i = [" when it", " once it", " if it", " as soon as it"].iter().filter_map(|w| rest.find(w).map(|i| i + w.len() - "it".len())).min()?;
    let (head, tail) = (&rest[..i], &rest[i + "it".len()..]);
    let tail = tail.strip_prefix("'s ").map_or_else(|| tail.to_string(), |x| format!(" is {x}"));
    tail.starts_with(' ').then(|| format!("{head}{what}{tail}"))
}

/// "When the download is done, shut down the PC", "tell me when it's done and open Slack".
fn condition_first(t: &str) -> Option<RawIntent> {
    let told = tell::after_asking(t);
    let leads = LEADS.iter().filter_map(|(lead, read)| t.strip_prefix(lead).map(|rest| (rest, *read)));
    for (rest, read) in told.map(|rest| (rest, event as fn(&str) -> Option<When>)).into_iter().chain(leads) {
        for (i, _) in rest.match_indices(' ').take(LONGEST) {
            let (c, say) = (rest[..i].trim_end_matches([',', ' ']), tidy(&rest[i..]));
            if c.is_empty() || say.is_empty() {
                continue;
            }
            if let Some(found) = read(c).and_then(|when| follows(when, say)) {
                return Some(found);
            }
        }
    }
    None
}

/// "Shut down the PC when the download is done", "pause the music in 20 minutes".
fn command_first(t: &str) -> Option<RawIntent> {
    for (i, _) in t.match_indices(' ') {
        let (say, c) = (tidy(&t[..i]), &t[i + 1..]);
        let when = LEADS.iter().find_map(|(lead, read)| c.strip_prefix(lead).and_then(read)).or_else(|| c.trim_end_matches(" now").strip_suffix(" from").and_then(length));
        if let Some(found) = when.filter(|_| !say.is_empty()).and_then(|when| follows(when, say)) {
            return Some(found);
        }
    }
    None
}

fn tidy(say: &str) -> &str {
    let mut s = say.trim_matches([',', ' ']);
    loop {
        let before = s;
        s = JOINS.iter().find_map(|j| s.strip_prefix(j)).unwrap_or(s).trim_start();
        s = TAILS.iter().find_map(|j| s.strip_suffix(j)).unwrap_or(s).trim_end_matches([',', ' ']);
        if s == before {
            return s;
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Again and again
// ---------------------------------------------------------------------------------------------

/// "Remind me to stretch every hour", "every 20 minutes tell me to look away from the screen".
fn every_so_often(t: &str) -> Option<RawIntent> {
    if !["every", "evry", "everry", "hourly"].iter().any(|w| t.contains(w)) {
        return None;
    }
    let hourly = ["set an hourly reminder ", "set hourly reminders ", "remind me hourly "].iter().find_map(|p| t.strip_prefix(p));
    let t = hourly.map_or_else(|| reminders::reminding(t), |rest| Some(format!("remind me every hour {rest}")))?;
    let t = t.strip_suffix(" hourly").map_or(t.clone(), |rest| format!("{rest} every hour"));
    let spaced = format!(" {t}");
    let i = spaced.find(" every ")?;
    let (before, after) = (spaced[..i].trim(), &spaced[i + " every ".len()..]);
    // The longest start of it that is a length of time.
    let ends = after.match_indices(' ').take(5).map(|(i, _)| i).chain([after.len()]).collect::<Vec<_>>();
    let (secs, rest) = ends.iter().rev().find_map(|end| Some((span(after[..*end].trim_end_matches(','))?, after[*end..].trim_matches([',', ' ']))))?;
    let asks = |s: &str| ["remind me ", "tell me "].iter().find_map(|p| s.strip_prefix(p).map(str::to_string));
    let what = match (before, rest) {
        ("remind me" | "tell me", rest) => rest.to_string(),
        ("", rest) => asks(tidy(rest))?,
        // "every 10 minutes for the next hour": it would go on after that.
        (before, "" | "from now on" | "while i work" | "while i'm working" | "today") => asks(before)?,
        _ => return None,
    };
    // "Remind me every hour not to slouch".
    let what = reminders::own_words(&what);
    let what = what.strip_prefix("to not to ").map_or(what.clone(), |rest| format!("not to {rest}"));
    let own = ["to ", "that ", "about ", "not to "].iter().any(|p| what.strip_prefix(p).is_some_and(|w| !w.trim().is_empty()));
    own.then(|| everyday::intent("tell_when", &[("what", ArgV::S("every".into())), ("secs", ArgV::N(secs as f64)), ("label", ArgV::S(what))], 0.93))
}

/// "hour", "20 minutes", "other hour", "hour and a half", in seconds.
fn span(s: &str) -> Option<i64> {
    let s = match s {
        "half hour" | "half an hour" | "half-hour" => "30 minutes",
        "other hour" | "couple of hours" | "couple hours" => "2 hours",
        "quarter hour" | "quarter of an hour" => "15 minutes",
        "hour or so" | "single hour" | "full hour" => "1 hour",
        "few minutes" => "10 minutes",
        "hour" => "1 hour",
        "minute" => "1 minute",
        "hour and a half" => "90 minutes",
        s => s,
    };
    length(s)?["secs"].as_i64()
}

/// "Turn on dark mode every day at 8", "every weekday at 9 open Slack".
fn on_days(t: &str) -> Option<RawIntent> {
    let t = &reminders::full_days(t);
    // An alarm is Lens Timer's: "set an alarm every weekday at 7" doesn't open Timer at 7. Said the other way round,
    // "every morning at 9 remind me to take my pills", everything after "remind me" is what to do.
    if t.contains(" remind me ") {
        return reminders::alarm(t);
    }
    let often = reminders::take_days(t)?;
    let (rest, days, half) = (often.rest(), often.days, often.half);
    if let Some(alarm) = reminders::alarm(t) {
        return Some(alarm);
    }
    let turned = |asking: &str| rest.strip_prefix("at ")?.split_once(asking).map(|(time, what)| (time.trim_end_matches(',').to_string(), format!("{}{what}", asking.trim_start())));
    if let Some((time, asked)) = [" wake me up", " set an alarm"].iter().find_map(|a| turned(a)) {
        let (h, m, either) = time_of(&time)?;
        let h = if either && !half.is_empty() { reminders::in_half(h as i64, half) } else { h as i64 };
        let time = if either && half.is_empty() { time } else { format!("{h:02}:{m:02}") };
        let days = reminders::after_midnight(days, half, h as u8);
        return reminders::alarm(&format!("{asked} at {time}{}", everyday::days_words(days as i64).to_lowercase()));
    }
    if often.goes_on() {
        return None;
    }
    let found = condition_first(&rest).or_else(|| command_first(&rest))?;
    let (_, mut args) = tools::tool_for_intent(&found)?;
    let when = args.get_mut("when").filter(|w| w["what"] == "at" && w.get("day").is_none())?;
    if when["either"] == json!(true) && !half.is_empty() {
        when["hour"] = json!(reminders::in_half(when["hour"].as_i64()?, half));
        when["either"] = json!(false);
    }
    when["days"] = json!(reminders::after_midnight(days, half, when["hour"].as_i64()? as u8));
    let (when, calls) = (when.clone(), args["do"].clone());
    let tool = if found.action == "when_ask" { "when_ask" } else { "when_do" };
    Some(everyday::intent(tool, &[("when", ArgV::J(when)), ("do", ArgV::J(calls))], 0.93))
}

// ---------------------------------------------------------------------------------------------
// What is waited for
// ---------------------------------------------------------------------------------------------

fn event(c: &str) -> Option<When> {
    if let Some(time) = tell::time_said(c) {
        return clock(time);
    }
    if let Some(long) = tell::length_said(c) {
        return length(long);
    }
    let (tool, args) = tools::tool_for_intent(&tell::holds(c)?)?;
    (tool == "tell_when").then_some(args)
}

/// "After this song", "wait for the download": the end of it is meant.
fn after(c: &str) -> Option<When> {
    let ends = || {
        let over = event(&format!("{c} is over"))?;
        // Of an app's name alone nobody means that it has gone quiet: "after Blender".
        let app = over["what"] == "done" && over["name"] != "focused";
        (!app).then_some(over)
    };
    event(c).or_else(|| length(c)).or_else(ends)
}

/// "20 minutes", "an hour and a half". A day at the most.
fn length(c: &str) -> Option<When> {
    let c = c.trim().trim_start_matches("about ").trim_start_matches("another ");
    let c = match c {
        "an hour and a half" | "one and a half hours" | "1 and a half hours" | "hour and a half" => "90 minutes",
        "2 and a half hours" | "two and a half hours" => "150 minutes",
        "a couple of minutes" | "a couple minutes" => "2 minutes",
        "a couple of hours" | "a couple hours" => "2 hours",
        c => c,
    };
    // A bare number is no length of time: "set the volume to 50 in 10".
    let secs = calc::parse_duration_secs(c).filter(|s| (1..=86_400).contains(s) && c.chars().any(char::is_alphabetic))?;
    Some(json!({ "what": "in", "secs": secs }))
}

/// "11 pm", "tonight at 11", "7 tomorrow morning", "midnight".
fn clock(c: &str) -> Option<When> {
    const PARTS: &[(&str, &str, &str)] = &[
        ("tomorrow morning", "tomorrow", "morning"),
        ("tomorrow afternoon", "tomorrow", "afternoon"),
        ("tomorrow evening", "tomorrow", "evening"),
        ("tomorrow night", "tomorrow", "night"),
        ("tomorrow", "tomorrow", ""),
        ("tonight", "", "night"),
        ("this evening", "", "evening"),
        ("this afternoon", "", "afternoon"),
        ("today", "today", ""),
    ];
    let c = c.trim().trim_start_matches("exactly ").trim_start_matches("around ");
    let found = PARTS.iter().find_map(|(words, day, half)| {
        let time = c.strip_suffix(words).filter(|r| r.is_empty() || r.ends_with(' ')).or_else(|| c.strip_prefix(words).filter(|r| r.starts_with(' ')))?;
        Some((time.trim().trim_start_matches("at ").trim_end_matches(" at").to_string(), *day, *half))
    });
    let (time, day, half) = found.unwrap_or((c.to_string(), "", ""));
    let (mut h, m, mut either) = time_of(&time)?;
    if either && !half.is_empty() {
        (h, either) = (reminders::in_half(h as i64, half) as u8, false);
    }
    if either && day == "tomorrow" {
        // Tomorrow at 7 is the morning, tomorrow at 3 is not.
        (h, either) = (h % 12 + if h < 6 || h == 12 { 12 } else { 0 }, false);
    }
    let mut when = json!({ "what": "at", "hour": h, "minute": m, "either": either });
    if !day.is_empty() {
        when["day"] = json!(day);
    }
    Some(when)
}

// ---------------------------------------------------------------------------------------------
// What follows
// ---------------------------------------------------------------------------------------------

fn follows(when: When, say: &str) -> Option<RawIntent> {
    let what = when["what"].as_str().unwrap_or("").to_string();
    if let Some(words) = say.strip_prefix("remind me ").filter(|w| ["to ", "that ", "about ", "of "].iter().any(|p| w.strip_prefix(p).is_some_and(|w| !w.trim().is_empty()))) {
        // At a time of day it is an alarm, and after a while a timer. Both read their own sentences.
        if ["at", "in"].contains(&what.as_str()) {
            return None;
        }
        let mut args: Vec<(&'static str, ArgV)> = Vec::new();
        for k in ["what", "name", "level", "way", "words"] {
            match &when[k] {
                Value::String(s) => args.push((k, ArgV::S(s.clone()))),
                Value::Number(n) => args.push((k, ArgV::N(n.as_f64()?))),
                _ => {}
            }
        }
        args.push(("label", ArgV::S(words.trim().to_string())));
        return Some(everyday::intent("tell_when", &args, 0.93));
    }
    // "Open slack on friday at 5" isn't for the next 5 o'clock.
    if what == "at" && (reminders::has_days(say) || say.contains(" remind me ")) {
        return None;
    }
    let calls = steps(&when, &what, say)?;
    let tool = if then::asks(&calls) { "when_ask" } else { "when_do" };
    Some(everyday::intent(tool, &[("when", ArgV::J(when)), ("do", ArgV::J(json!(calls)))], 0.93))
}

/// The commands in `say`, as tool calls. `None`: not all of it is a command, or it ends in words of the
/// person's own ("search the web for how to cook in 10 minutes").
fn steps(when: &When, what: &str, say: &str) -> Option<Vec<Call>> {
    let named = when["name"].as_str().filter(|n| *n != "focused");
    if ["download", "done", "opens", "says"].contains(&what) && SHOW.contains(&say) {
        return Some(vec![Call { tool: then::SHOW.into(), args: json!({}) }]);
    }
    if let Some(app) = named.filter(|_| what == "closes" && AGAIN.contains(&say)) {
        return Some(vec![Call { tool: "launch_app".into(), args: json!({ "name": app }) }]);
    }
    // "When Blender is done, close it": it is Blender. "Make it dark" is not about Blender.
    let about = named.and_then(|app| {
        let words: Vec<&str> = say.split(' ').map(|w| if w == "it" { app } else { w }).collect();
        let about = words.join(" ");
        (about != say).then_some(about)
    });
    about.as_deref().and_then(commands).or_else(|| commands(say))
}

fn commands(say: &str) -> Option<Vec<Call>> {
    let one = |said: &str| {
        let i = intent::command(&intent::normalize(said))?;
        let kind = several::kind(said, &i, &tools::lens::known_name)?;
        let (tool, args) = tools::tool_for_intent(&i)?;
        Some((Call { tool: tool.into(), args }, kind))
    };
    let all = several::split(say, &one).or_else(|| one(say).filter(|(_, kind)| *kind != Kind::Words).map(|(c, _)| vec![c]))?;
    (!all.iter().any(|c| then::OWN_WORDS.contains(&c.tool.as_str()))).then_some(all)
}

#[cfg(test)]
mod tests {
    use super::super::intent;
    use super::*;

    /// "shutdown when download": what a sentence comes to, short enough for a table.
    fn read(text: &str) -> String {
        let Some(i) = intent::parse(text) else { return "nothing".into() };
        let get = |k: &str| i.args.iter().find(|(n, _)| *n == k).map(|(_, v)| v);
        if i.action == "tell_when" {
            if i.arg_str("what") == Some("every") {
                return format!("remind {} every {}", i.arg_str("label").unwrap_or(""), i.arg_num("secs").unwrap_or(0.0));
            }
            let label = i.arg_str("label").map(|l| format!("remind {l} when ")).unwrap_or_default();
            return format!("{label}{} {}", i.arg_str("what").unwrap_or(""), i.arg_str("name").unwrap_or("")).trim().to_string();
        }
        let (Some(ArgV::J(when)), Some(ArgV::J(calls))) = (get("when"), get("do")) else { return format!("{}:", i.action) };
        let short = |v: &Value| match v {
            Value::String(s) => s.clone(),
            v => v.to_string(),
        };
        let all = |v: &Value| v.as_object().map(|o| o.values().map(short).collect::<Vec<_>>().join(" ")).unwrap_or_default();
        let does: Vec<String> = calls.as_array().unwrap().iter().map(|c| format!("{} {}", c["tool"].as_str().unwrap(), all(&c["args"])).trim().to_string()).collect();
        let when = match when["what"].as_str().unwrap() {
            "in" => format!("in {}", when["secs"]),
            "at" => {
                let days = when["days"].as_i64().map(everyday::days_words).unwrap_or_default();
                format!("at {}:{}{}{}{days}", when["hour"], when["minute"], if when["either"] == true { "?" } else { "" }, when["day"].as_str().map(|d| format!(" {d}")).unwrap_or_default())
            }
            what => format!("when {what} {}", when["name"].as_str().or(when["words"].as_str()).unwrap_or("")).trim().to_string(),
        };
        format!("{}{} {when}", if i.action == "when_ask" { "ask: " } else { "" }, does.join(", "))
    }

    fn all(rows: &[(&str, &str)]) {
        let wrong: Vec<String> = rows.iter().filter(|(say, want)| read(say) != *want).map(|(say, want)| format!("{say:?}: {:?}, not {want:?}", read(say))).collect();
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    #[test]
    fn once_something_has_happened() {
        all(&[
            ("When the download is done, shut down the PC", "ask: power shutdown when download"),
            ("shut down my pc when the download is done", "ask: power shutdown when download"),
            ("Tell me when the download is done and shut down the computer", "ask: power shutdown when download"),
            ("when the download's finished shut down", "ask: power shutdown when download"),
            ("once steam is done downloading restart the pc", "ask: power restart when download"),
            ("after the download, put the pc to sleep", "ask: power sleep when download"),
            ("wait for the download and then shut down the pc", "ask: power shutdown when download"),
            ("wait for the download to finish, then put the computer to sleep", "ask: power sleep when download"),
            ("keep an eye on the download and shut down the pc when it's done", "ask: power shutdown when download"),
            ("pause the music when blender closes", "control_music pause when closes blender"),
            ("when blender closes, pause the music", "control_music pause when closes blender"),
            ("When Blender closes pause the music and turn on dark mode", "control_music pause, set_color_mode dark when closes blender"),
            ("pause the music and turn on dark mode when blender closes", "control_music pause, set_color_mode dark when closes blender"),
            ("open photoshop when blender closes", "launch_app photoshop when closes blender"),
            ("when this is done, turn the sound back on", "set_mute false when done focused"),
            ("when it's done rendering shut down the pc", "ask: power shutdown when done focused"),
            ("put the pc to sleep when this song ends", "ask: power sleep when song"),
            ("put the pc to sleep after this song", "ask: power sleep when song"),
            ("after this video, go to sleep", "nothing"),
            ("close spotify when this song is over", "ask: close_app spotify when song"),
            ("when the battery is at 20%, turn on night light", "set_night_light true when battery"),
            ("if the battery drops below 20%, turn the brightness down to 30", "set_brightness 30 when battery"),
            ("when i'm back online open slack", "launch_app slack when online"),
            ("once photoshop opens, mute spotify", "app_volume true spotify when opens photoshop"),
        ]);
    }

    #[test]
    fn it_is_the_app_that_was_named() {
        all(&[
            ("when blender is done, close it", "ask: close_app blender when done blender"),
            ("when spotify opens, mute it", "app_volume true spotify when opens spotify"),
            ("when discord closes, open it again", "launch_app discord when closes discord"),
            ("when blender is done, show it", "show_it when done blender"),
            ("when the download is done, open it", "show_it when download"),
            ("show it to me when the download is done", "show_it when download"),
            ("when blender closes, make it dark", "set_color_mode dark when closes blender"),
        ]);
    }

    #[test]
    fn at_a_time_and_after_a_while() {
        all(&[
            ("pause the music in 20 minutes", "control_music pause in 1200"),
            ("in 20 minutes pause the music", "control_music pause in 1200"),
            ("shut down the pc in an hour", "ask: power shutdown in 3600"),
            ("put the computer to sleep in half an hour", "ask: power sleep in 1800"),
            ("shut down in an hour and a half", "ask: power shutdown in 5400"),
            ("lock the pc in 5 minutes", "ask: lock_screen in 300"),
            ("close chrome in 10 minutes", "ask: close_app chrome in 600"),
            ("open spotify 10 minutes from now", "launch_app spotify in 600"),
            ("wait 10 minutes and pause the music", "control_music pause in 600"),
            ("when 10 minutes are up, pause the music", "control_music pause in 600"),
            ("stop recording in 10 minutes", "take_screenshot stop in 600"),
            ("shut down my pc at 11 pm", "ask: power shutdown at 23:0"),
            ("at 11 shut down my pc", "ask: power shutdown at 11:0?"),
            ("tonight at 11 shut down my pc", "ask: power shutdown at 23:0"),
            ("shut down my pc tonight at 12", "ask: power shutdown at 0:0"),
            ("shut down my pc at 1 tonight", "ask: power shutdown at 1:0"),
            ("shut down my pc at 12:30 this afternoon", "ask: power shutdown at 12:30"),
            ("shut down the pc at midnight", "ask: power shutdown at 0:0"),
            ("turn on dark mode at 8 tonight", "set_color_mode dark at 20:0"),
            ("turn on dark mode at 20:30", "set_color_mode dark at 20:30"),
            ("play spotify at 7 am tomorrow", "control_music spotify play at 7:0 tomorrow"),
            ("open slack tomorrow at 9", "launch_app slack at 9:0 tomorrow"),
            ("tomorrow morning at 9 open slack", "launch_app slack at 9:0 tomorrow"),
            ("when it's 5 open spotify", "launch_app spotify at 5:0?"),
            ("open bbc.com at 6 pm", "open_site bbc.com at 18:0"),
            ("open notepad and mute the sound at 5 pm", "launch_app notepad, set_mute true at 17:0"),
        ]);
    }

    #[test]
    fn again_and_again() {
        all(&[
            ("Remind me to stretch every hour", "remind to stretch every 3600"),
            ("remind me every hour to stretch", "remind to stretch every 3600"),
            ("every hour, remind me to stretch", "remind to stretch every 3600"),
            ("every 20 minutes tell me to look away from the screen", "remind to look away from the screen every 1200"),
            ("remind me to drink water every half hour please", "remind to drink water every 1800"),
            ("remind me every 2 hours that my tea is cold", "remind that my tea is cold every 7200"),
            ("remind me every other hour to move", "remind to move every 7200"),
            ("remind me hourly to stand up", "remind to stand up every 3600"),
            ("remind me to stand up hourly", "remind to stand up every 3600"),
            ("set an hourly reminder to stretch", "remind to stretch every 3600"),
            ("set a reminder to stretch every 45 minutes", "remind to stretch every 2700"),
            ("remind me to take a break every hour and a half", "remind to take a break every 5400"),
            ("remind me to stretch every hour while i'm working", "remind to stretch every 3600"),
            // It would go on after that, so it isn't half read.
            ("remind me to check the oven every 10 minutes for the next hour", "nothing"),
            // Not a length of time.
            ("remind me to thank every customer", "nothing"),
            ("how many people are born every minute", "nothing"),
        ]);
    }

    #[test]
    fn every_day_at_a_time() {
        all(&[
            ("turn on dark mode every day at 8 pm", "set_color_mode dark at 20:0 every day"),
            ("every day at 8 pm turn on dark mode", "set_color_mode dark at 20:0 every day"),
            ("turn on the night light every evening at 9", "set_night_light true at 21:0 every day"),
            ("every evening at 9 turn on the night light", "set_night_light true at 21:0 every day"),
            ("at 9 every evening turn on the night light", "set_night_light true at 21:0 every day"),
            ("every night at 1 pause the music", "control_music pause at 1:0 every day"),
            ("open slack every weekday at 9 am", "launch_app slack at 9:0 on weekdays"),
            ("open slack on weekdays at 9:30 am", "launch_app slack at 9:30 on weekdays"),
            ("every monday at 9 am, open slack and play music", "launch_app slack, control_music play at 9:0 on Mondays"),
            ("turn on dark mode every day at 8", "set_color_mode dark at 8:0? every day"),
            // Its card is for one evening, and Lens says so.
            ("shut down the pc every night at 11", "ask: power shutdown at 23:0 every day"),
        ]);
        // An alarm is Lens Timer's, whichever way round it is said.
        for said in ["remind me at 9 every morning to take my pills", "every morning at 9 remind me to take my pills"] {
            let i = intent::parse(said).unwrap();
            assert_eq!((i.action, i.arg_num("hour"), i.arg_num("days"), i.arg_str("label")), ("set_alarm", Some(9.0), Some(127.0), Some("take my pills")), "{said}");
        }
        for (said, days, label) in [("every friday at 9 remind me to write down what i did this week", 16.0, "write down what i did this week"), ("every morning at 9 remind me to plan what to do today", 127.0, "plan what to do today")] {
            let i = intent::parse(said).unwrap();
            assert_eq!((i.arg_num("hour"), i.arg_num("days"), i.arg_str("day"), i.arg_str("label")), (Some(9.0), Some(days), None, Some(label)), "{said}");
        }
        let i = intent::parse("every monday, every wednesday and every friday at 9 remind me to water the plants").unwrap();
        assert_eq!((i.arg_num("hour"), i.arg_num("days"), i.arg_str("label")), (Some(9.0), Some(21.0), Some("water the plants")));
        assert_eq!(intent::parse("every day at 9 remind me to swim except on friday"), None);
        // It rings: opening Timer at 7 is not what they asked for.
        for said in [
            "set an alarm every weekday at 7", "set an alarm at 7 every weekday", "set an alarm for 7 every weekday", "alarm every weekday at 7", "alarm at 7 every weekday", "every weekday at 7 set an alarm", "at 7 every weekday, set an alarm",
            "wake me up every weekday at 7", "every weekday at 7 wake me up",
        ] {
            let i = intent::parse(said).unwrap_or_else(|| panic!("{said}"));
            assert_eq!((i.action, i.arg_num("hour"), i.arg_num("days")), ("set_alarm", Some(7.0), Some(31.0)), "{said}");
        }
        for said in ["every day is a new day", "what happens every night at 11"] {
            assert_eq!(read(said), "nothing", "{said}");
        }
    }

    #[test]
    fn leaving_and_coming_back() {
        all(&[
            ("when i'm back, open slack", "launch_app slack when back"),
            ("open slack when i come back", "launch_app slack when back"),
            ("lock the pc when i leave", "ask: lock_screen when away"),
            ("pause the music when i walk away", "control_music pause when away"),
            ("remind me to call mum when i'm back", "remind to call mum when back"),
        ]);
    }

    #[test]
    fn a_reminder_in_their_own_words() {
        all(&[
            ("remind me to upload it when blender closes", "remind to upload it when closes blender"),
            ("when blender closes, remind me to upload it", "remind to upload it when closes blender"),
            ("remind me to email sam once the download is done", "remind to email sam when download"),
            // A time is still an alarm, and a while a timer.
            ("remind me to call mum at 5", "set_alarm:"),
            ("remind me to stretch in 20 minutes", "start_timer:"),
        ]);
    }

    #[test]
    fn what_was_a_command_before_still_is_that_command() {
        for (say, action) in [
            ("set an alarm for 7", "set_alarm"),
            ("wake me up at 6 tomorrow", "set_alarm"),
            ("set a timer for 10 minutes", "start_timer"),
            ("search youtube for how to cook in 10 minutes", "web_search"),
            ("search for flights at 9", "search_files"),
            ("make a note to call sam at 5", "create_note"),
            ("turn on do not disturb for 2 hours", "set_dnd"),
            ("turn on do not disturb until 5", "set_dnd"),
            ("tell me when the download is done", "tell_when"),
            ("tell me when i'm back online", "tell_when"),
            ("shut down the pc", "power"),
            ("set the volume to 50", "set_volume"),
            ("open five nights at freddy's", "open_app"),
            ("go to workspace 2", "switch_workspace"),
        ] {
            assert_eq!(intent::parse(say).map(|i| i.action), Some(action), "{say}");
        }
        for say in ["when is the next bus", "when did the war end", "what happens when i shut down my pc", "when the war is over, open the wine", "after work i open spotify", "in 10 minutes i'll shut down the pc", "why does my pc shut down when i open chrome"] {
            assert!(!intent::parse(say).is_some_and(|i| ["when_do", "when_ask"].contains(&i.action)), "{say}: {}", read(say));
        }
    }

    #[test]
    fn what_cant_be_put_off_is_read_and_refused() {
        for say in ["minimize this window when the download is done", "snap the window to the left in 10 minutes", "when blender closes, close this window", "take a screenshot when the download is done"] {
            let i = intent::parse(say).unwrap_or_else(|| panic!("{say}"));
            assert!(["when_do", "when_ask"].contains(&i.action), "{say}: {}", read(say));
            let (tool, args) = tools::tool_for_intent(&i).unwrap();
            assert_eq!(tools::validate(tool, &args).unwrap_err(), then::CANT, "{say}");
        }
    }

    #[test]
    fn the_summary_says_what_and_when() {
        for (say, want) in [
            ("when the download is done, shut down the pc", "Shut down the PC when the download is done"),
            ("pause the music in 20 minutes", "Pause what's playing in 20 min"),
            ("turn on dark mode at 8 tonight", "Switch to dark mode at 8:00 pm"),
            ("open slack tomorrow at 9", "Open Slack at 9:00 am tomorrow"),
            ("lock the pc when i leave", "Lock the PC when you leave"),
            ("remind me to upload it when blender closes", "Remind you to upload it when Blender closes"),
            ("mute spotify and shut down the pc when blender is done", "Mute Spotify, then shut down the PC, when Blender is done"),
            ("when the download is done, show it", "Show it when the download is done"),
        ] {
            assert_eq!(intent::parse(say).map(|i| i.summary).as_deref(), Some(want), "{say}");
        }
    }

    #[test]
    fn a_long_sentence_is_read_quickly() {
        let say = "when you get a moment could you look at the report i wrote about the download that was finished in the morning at the office and tell me what you think of it when it is done";
        let started = std::time::Instant::now();
        for _ in 0..20 {
            let _ = intent::parse(say);
        }
        let ms = started.elapsed().as_millis() / 20;
        println!("a long sentence: {ms} ms");
        assert!(ms < 60, "{ms} ms");
    }
}
