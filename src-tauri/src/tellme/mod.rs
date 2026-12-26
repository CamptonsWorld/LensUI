//! "Tell me when": Lens waits for something and says so once it has happened, "when Blender closes",
//! "when the download is done" (docs/plans/tell-me-when.md).
//!
//! This file is the thinking: what is waited for, one look at a time. It is given the PC as a
//! [`Pc`] and the time as a number, so all of it is tested with a stand-in and a clock. `ai/tell.rs`
//! reads the sentence, `pc.rs` is the real PC, and `watch.rs` owns the list and the thread.
//!
//! It only looks, at names, sizes and numbers, and none of it leaves the PC. What follows once it has
//! happened ("then shut down the PC") is `then.rs`.

pub mod pc;
pub mod then;
pub mod watch;

use crate::ai::tools::lens::names_app;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};

/// How many things Lens waits for at once.
const MOST: usize = 20;
/// A look this long after the one before: the PC slept, or Lens wasn't running. What was measured
/// before doesn't join up with what is measured now.
const GAP_MS: i64 = 15_000;
/// Something has to be so for this many looks in a row. An app that swaps its first window for the
/// real one, or a connection that drops for a moment, isn't gone.
const SURE: u8 = 2;
/// Nobody has touched the keyboard or the mouse for this long: they have left.
const AWAY_MS: i64 = 5 * 60_000;
/// After this long without, a touch means that somebody is back.
const BACK_MS: i64 = 3 * 60_000;
/// Later than this, what was to follow is left out: nobody wants last night's shutdown at breakfast.
const LATE_MS: i64 = 5 * 60_000;
/// How long the notice of something with a card of its own is up before it is done.
pub const NOTICE_MS: i64 = 60_000;
/// A film in full screen that nobody has touched the PC during for this long is over.
const FILM_MS: i64 = 15 * 60_000;
/// How far apart something said again and again can be, in seconds: 5 minutes to 12 hours.
const EVERY: std::ops::RangeInclusive<i64> = 300..=43_200;

// ---------------------------------------------------------------------------------------------
// What Lens can see of the PC
// ---------------------------------------------------------------------------------------------

/// An app's window. `exe` is the program's full path.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Open {
    pub hwnd: i64,
    pub exe: String,
    pub title: String,
}

/// A file that is still coming in. `made` (Unix ms) stays the same when it is renamed.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Coming {
    pub file: String,
    pub size: u64,
    pub made: i64,
}

impl Coming {
    /// Whether this is the same download a moment later. Its name can change on the way, and the pieces of a
    /// video come and go. A browser's finished file can have a name like such a piece.
    fn is(&self, o: &Coming) -> bool {
        match (video_of(&self.file), video_of(&o.file)) {
            (Some(video), Some(other)) => video == other,
            (None, None) => self.made == o.made || self.file == o.file,
            _ => false,
        }
    }
}

/// A game Steam is downloading.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Game {
    pub id: String,
    pub name: String,
    /// Looks in a row that found nothing about it.
    #[serde(default, skip_serializing_if = "is_zero")]
    pub gone: u8,
    /// As with a file ([`Tracked::late`]).
    #[serde(default, skip_serializing_if = "is_zero")]
    pub late: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Default)]
pub struct Power {
    pub percent: u8,
    pub charging: bool,
    pub plugged: bool,
}

#[derive(Debug, Clone, PartialEq, Default)]
pub struct Playing {
    pub title: String,
    pub artist: String,
    pub on: bool,
    /// How much of it is left, where the player says.
    pub left_ms: Option<i64>,
}

/// Whether some words are in a window.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reading {
    There,
    Missing,
    /// The window has closed.
    Closed,
    /// Minimised, or Lens can't read it just now.
    Unseen,
}

/// An app in full screen in front, which a notice can't be seen over.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Cover {
    /// A browser or a player: it is only watched.
    Film,
    /// Anything else. A gamepad doesn't count as the keyboard, so nobody knows whether it is played.
    Game,
}

/// The PC, as much of it as waiting needs. One look asks for each thing at most once per wait.
pub trait Pc {
    fn windows(&mut self) -> Vec<Open>;
    /// Where a running program of that name is: one with no window of its own, such as cargo, or
    /// PowerShell inside Terminal.
    fn program(&mut self, name: &str) -> Option<String>;
    fn runs(&mut self, exe: &str) -> bool;
    /// The app in front, or the one behind Lens's own window.
    fn front(&mut self) -> Option<Open>;
    /// How many processor cores the app and the programs it started have kept busy since the last
    /// look. `None`: the first look at it. With no app, the share of the whole processor (0 to 1).
    fn work(&mut self, exe: Option<&str>) -> Option<f32>;
    /// The half-finished files in Downloads.
    fn coming(&mut self) -> Vec<Coming>;
    /// The finished file a half-finished one turned into.
    fn landed(&mut self, was: &Coming) -> Option<String>;
    /// A file that came into Downloads after `since`, whole.
    fn arrived(&mut self, since: i64) -> Option<String>;
    fn games(&mut self) -> Vec<Game>;
    /// Whether a game is whole. `None`: Steam no longer knows it.
    fn game_ready(&mut self, id: &str) -> Option<bool>;
    /// Windows' own window for copying, moving and deleting files is open.
    fn copying(&mut self) -> bool;
    fn power(&mut self) -> Option<Power>;
    fn online(&mut self) -> Option<bool>;
    fn playing(&mut self) -> Option<Playing>;
    fn reads(&mut self, hwnd: i64, words: &str) -> Reading;
    /// How long the keyboard and the mouse have been still.
    fn still_ms(&mut self) -> i64;
    fn covered(&mut self) -> Option<Cover>;
    /// The time of day here: minutes east of UTC, and whether the clock shows 24 hours.
    fn clock(&mut self) -> (i32, bool);
}

// ---------------------------------------------------------------------------------------------
// What is waited for
// ---------------------------------------------------------------------------------------------

/// A file that is waited for, and when it last grew.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Tracked {
    pub was: Coming,
    pub grew_at: i64,
    pub grew: bool,
    pub gone: u8,
    /// It began after they asked ([`For::take_in`]). Stopping it stops nothing else.
    pub late: bool,
}

/// Whether something has worked and gone quiet again.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Work {
    busy_ms: i64,
    quiet_ms: i64,
    /// The use of the processor, evened out, and the most it has been.
    level: f32,
    most: f32,
}

/// What busy and quiet mean.
struct Measure {
    /// This much is work.
    busy: f32,
    busy_ms: i64,
    /// Below this is quiet, and so is below a twelfth of the most there was: a big app is never quite
    /// still.
    quiet: f32,
    quiet_ms: i64,
}

const APP: Measure = Measure { busy: 0.33, busy_ms: 4_000, quiet: 0.125, quiet_ms: 20_000 };
const WHOLE_PC: Measure = Measure { busy: 0.35, busy_ms: 10_000, quiet: 0.12, quiet_ms: 30_000 };

impl Work {
    fn worked(&self, m: &Measure) -> bool {
        self.busy_ms >= m.busy_ms
    }

    /// One look, `ms` after the last. True once it has worked and has been quiet for long enough.
    fn look(&mut self, used: f32, ms: i64, m: &Measure) -> bool {
        self.level += (used - self.level) * (ms as f32 / 8_000.0).min(1.0);
        self.most = self.most.max(self.level);
        if used >= m.busy {
            self.busy_ms += ms;
        }
        let quiet = used < m.quiet.max(self.most / 12.0);
        self.quiet_ms = if quiet && self.worked(m) { self.quiet_ms + ms } else { 0 };
        self.quiet_ms >= m.quiet_ms
    }
}

/// What is waited for, and how far it has got.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum For {
    /// `hwnd`: only that window, for an app Windows can't tell from others by its program.
    /// `alone`: a program with no window of its own, so it is the program that goes.
    Closes {
        app: String,
        exe: String,
        hwnd: Option<i64>,
        gone: u8,
        #[serde(default, skip_serializing_if = "is_zero")]
        alone: bool,
    },
    /// `were`: the windows that were open when they asked.
    Opens { app: String, name: String, were: Vec<i64> },
    Done {
        app: String,
        exe: String,
        work: Work,
        gone: u8,
        #[serde(default, skip_serializing_if = "is_zero")]
        alone: bool,
    },
    PcDone { work: Work },
    /// `done` are files, `ready` games. `since`: when they asked, for a download that hadn't begun.
    Download { files: Vec<Tracked>, games: Vec<Game>, done: Vec<String>, ready: Vec<String>, stopped: usize, stalled: bool, since: i64 },
    Copy { gone: u8 },
    Battery { at: u8, up: bool },
    /// `idle_ms`: how long it has been plugged in and not charging, after charging.
    Full { charged: bool, idle_ms: i64 },
    Charger { on: bool, held: u8 },
    Online { on: bool, held: u8 },
    Song { title: String, over: u8 },
    /// `gone`: the words are there, and it is about them going away.
    Says { app: String, hwnd: i64, words: String, gone: bool, held: u8 },
    /// A time, for something to do then. `shown`: "at 11:00 pm". `days`: it comes again on these, as Lens
    /// Timer keeps them (bit 0 is Monday), at this `minute` of the day.
    Time {
        at: i64,
        shown: String,
        #[serde(default, skip_serializing_if = "is_zero")]
        days: u8,
        #[serde(default, skip_serializing_if = "is_zero")]
        minute: i64,
    },
    /// Again and again, for a reminder. It counts the time somebody is at the PC.
    Every { every: i64, next: i64 },
    /// `back`: they come back, after having been `away`. `since`: when they asked, because nobody had to
    /// touch the keyboard to ask it aloud.
    Here { back: bool, away: bool, since: i64 },
}

fn is_zero<T: Default + PartialEq>(n: &T) -> bool {
    *n == T::default()
}

/// One thing waited for.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Wait {
    pub id: u64,
    /// Unix ms.
    pub asked_at: i64,
    /// Asked for aloud, so told aloud.
    #[serde(default)]
    pub aloud: bool,
    pub what: For,
    /// "to upload it": a reminder in their own words.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub remind: String,
    /// What Lens does once it has happened.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub then: Vec<then::Call>,
    /// It has happened, and what follows has its minute's notice first.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub due: Option<Due>,
}

/// Something that has happened, and is about to be followed up.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Due {
    /// "blender.zip has finished downloading". Nothing for a time of day.
    pub what: String,
    /// When the minute is up (Unix ms). `None`: an app in full screen would hide the notice, so it hasn't
    /// begun.
    pub at: Option<i64>,
}

/// What Lens says when it has happened.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Told {
    pub title: String,
    pub body: String,
    pub show: Option<Show>,
}

/// What a look comes to for one wait.
#[derive(Debug, Clone, PartialEq)]
pub enum News {
    Say(Wait, Told),
    /// It has a minute to be stopped.
    Notice(Wait, Told),
    /// Now it is done (`then::run`).
    Do(Wait, Told),
}

/// What there is to show for it.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Show {
    /// A file in Downloads, by its name.
    File(String),
    Window(i64),
}

fn told(title: impl Into<String>, body: impl Into<String>) -> Told {
    Told { title: title.into(), body: body.into(), show: None }
}

impl Told {
    fn window(self, hwnd: Option<i64>) -> Told {
        Told { show: hwnd.map(Show::Window), ..self }
    }
}

/// What one look found.
#[derive(Debug, Clone, PartialEq)]
pub enum Look {
    Nothing,
    /// Something worth saying on the way; the waiting goes on.
    News(Told),
    Over(Told),
    /// It ended, and not the way they meant: a download that was stopped. What was to follow is left out.
    Stopped(Told),
}

/// How asking for something ended.
#[derive(Debug, Clone, PartialEq)]
pub enum Begun {
    /// It is so already: nothing to wait for.
    Already(String),
    Waits(For),
}

// ---------------------------------------------------------------------------------------------
// The tool's arguments
// ---------------------------------------------------------------------------------------------

/// Everything `what` can be.
pub const WHAT: &[&str] = &[
    "closes", "opens", "done", "pc_done", "download", "copy", "battery", "full", "plugged", "unplugged", "online", "offline", "song", "says", "says_no_more", "back", "away", "every",
];
/// And what something can be put off to besides (`when_do`). Being told at a time is an alarm.
const TIMES: &[&str] = &["at", "in"];

/// Which of them are about an app with a name.
fn wants_name(what: &str) -> bool {
    matches!(what, "closes" | "opens" | "done")
}

/// Checks a call to `tell_when` and gives back its arguments with nothing extra in them.
pub fn validate(m: &Map<String, Value>) -> Result<Value, String> {
    let mut out = validate_when(m)?;
    if TIMES.contains(&out["what"].as_str().unwrap_or("")) {
        return Err("Set an alarm or a timer for that.".into());
    }
    let label: String = m.get("label").and_then(Value::as_str).unwrap_or("").chars().filter(|c| !c.is_control()).take(80).collect();
    if !label.trim().is_empty() {
        out["label"] = json!(label.trim());
    } else if out["what"] == "every" {
        return Err("Say what to remind you of.".into());
    }
    Ok(out)
}

/// Checks what is waited for: the arguments of `tell_when`, or a time.
pub fn validate_when(m: &Map<String, Value>) -> Result<Value, String> {
    let text = |k: &str| m.get(k).and_then(Value::as_str).unwrap_or("").trim().to_string();
    let int = |k: &str, max: i64| m.get(k).and_then(Value::as_i64).filter(|n| (0..=max).contains(n));
    match text("what").as_str() {
        "in" => {
            let secs = int("secs", 86_400).filter(|s| *s > 0).ok_or("Lens can put something off for a day at the most.")?;
            return Ok(json!({ "what": "in", "secs": secs }));
        }
        "at" => {
            let (hour, minute) = int("hour", 23).zip(int("minute", 59)).ok_or("That isn't a time of day.")?;
            let mut out = json!({ "what": "at", "hour": hour, "minute": minute, "either": m.get("either") == Some(&json!(true)) });
            match text("day").as_str() {
                "" => {}
                d @ ("today" | "tomorrow") => out["day"] = json!(d),
                _ => return Err("day must be today or tomorrow".into()),
            }
            if m.contains_key("days") {
                out["days"] = json!(int("days", 0x7F).filter(|d| *d > 0).ok_or("days must be 1 to 127")?);
            }
            return Ok(out);
        }
        "every" => {
            let secs = m.get("secs").and_then(Value::as_i64).filter(|s| EVERY.contains(s)).ok_or("Lens can remind you every 5 minutes at the most, and every 12 hours at the least.")?;
            return Ok(json!({ "what": "every", "secs": secs }));
        }
        _ => {}
    }
    let what = text("what");
    if !WHAT.contains(&what.as_str()) {
        return Err(format!("what must be one of: {}", WHAT.join(", ")));
    }
    let mut out = json!({ "what": what });
    if wants_name(&what) {
        let name = text("name");
        if name.is_empty() || name.chars().count() > 60 || name.chars().any(char::is_control) {
            return Err("name must be an app name".into());
        }
        out["name"] = json!(name);
    }
    if what == "battery" {
        let at = m.get("level").and_then(Value::as_i64).filter(|n| (1..=100).contains(n)).ok_or("level must be 1 to 100")?;
        out["level"] = json!(at);
        match text("way").as_str() {
            "" => {}
            w @ ("up" | "down") => out["way"] = json!(w),
            _ => return Err("way must be up or down".into()),
        }
    }
    if what.starts_with("says") {
        let words: String = text("words").chars().filter(|c| !c.is_control()).take(80).collect();
        if words.trim().is_empty() {
            return Err("words must not be empty".into());
        }
        out["words"] = json!(words.trim());
    }
    Ok(out)
}

/// "spotify" as "Spotify"; a name with a capital already keeps its own.
fn capital(name: &str) -> String {
    let mut c = name.chars();
    c.next().map_or(String::new(), |f| f.to_uppercase().collect::<String>() + c.as_str())
}

/// What a call comes to, in words: "Tell you when Blender closes".
pub fn describe(args: &Value) -> String {
    let when = when_words(args);
    match args.get("label").and_then(Value::as_str).unwrap_or("") {
        "" => format!("Tell you {when}"),
        label => format!("Remind you {} {when}", to_you(label)),
    }
}

/// "to call my mum" as Lens says it back: "to call your mum".
fn to_you(words: &str) -> String {
    let swap = |w: &str| match w {
        "my" => "your",
        "me" | "i" => "you",
        "i'm" => "you're",
        "i've" => "you've",
        "mine" => "yours",
        "myself" => "yourself",
        w => return w.to_string(),
    }
    .to_string();
    words.split(' ').map(swap).collect::<Vec<_>>().join(" ")
}

/// "when Blender closes", "in 20 min", "at 8:00 pm tomorrow".
pub fn when_words(args: &Value) -> String {
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("");
    let n = |k: &str| args.get(k).and_then(Value::as_i64).unwrap_or(0);
    if s("what") == "in" {
        return format!("in {}", crate::ai::calc::describe_duration(n("secs").max(0) as u64));
    }
    if s("what") == "at" {
        let at = if args["either"] == json!(true) { format!("{}:{:02}", n("hour"), n("minute")) } else { crate::ai::everyday::clock(n("hour"), n("minute"), false) };
        return format!("at {at}{}{}", if s("day") == "tomorrow" { " tomorrow" } else { "" }, crate::ai::everyday::days_words(n("days")));
    }
    if s("what") == "every" {
        return every_words(n("secs") * 1000);
    }
    let app = match s("name") {
        "focused" => "this app".to_string(),
        n => n.split(' ').map(capital).collect::<Vec<_>>().join(" "),
    };
    let level = args.get("level").and_then(Value::as_i64).unwrap_or(0);
    let when = match s("what") {
        "closes" => format!("{app} closes"),
        "opens" => format!("{app} opens"),
        "done" => format!("{app} is done"),
        "pc_done" => "the PC is done".into(),
        "download" => "the download is done".into(),
        "copy" => "the files are copied".into(),
        "battery" => match s("way") {
            "down" => format!("the battery is down to {level}%"),
            _ => format!("the battery is at {level}%"),
        },
        "full" => "the battery is full".into(),
        "plugged" => "the PC is plugged in".into(),
        "unplugged" => "the PC is unplugged".into(),
        "online" => "the internet is back".into(),
        "offline" => "the internet goes out".into(),
        "song" => "this is over".into(),
        "back" => "you're back".into(),
        "away" => "you leave".into(),
        "says" => format!("it says \"{}\"", s("words")),
        _ => format!("\"{}\" is gone", s("words")),
    };
    format!("when {when}")
}

/// "every hour", "every 20 min".
fn every_words(ms: i64) -> String {
    match ms / 60_000 {
        60 => "every hour".into(),
        30 => "every half hour".into(),
        min if min % 60 == 0 => format!("every {} hours", min / 60),
        min => format!("every {min} minutes"),
    }
}

// ---------------------------------------------------------------------------------------------
// Apps by name
// ---------------------------------------------------------------------------------------------

fn file_name(path: &str) -> String {
    path.rsplit(['\\', '/']).next().unwrap_or(path).trim().to_lowercase()
}

/// "C:\…\blender.exe" as "Blender".
fn app_of(exe: &str) -> String {
    crate::pc::app_name(&file_name(exe))
}

/// Programs that show many apps' windows, or whose windows are named after a page or a folder. A
/// title says nothing of the app there.
fn borrowed_title(exe: &str) -> bool {
    let exe = file_name(exe);
    exe == "explorer.exe" || crate::pc::risk::is_browser(&exe)
}

/// The open window a name means: an app of that name, else one with it in its title ("cyberpunk"
/// for Cyberpunk2077.exe). `true` when it was the title.
fn find(name: &str, open: &[Open]) -> Option<(Open, bool)> {
    if let Some(w) = open.iter().find(|w| is_app(name, w)) {
        return Some((w.clone(), false));
    }
    open.iter().find(|w| !borrowed_title(&w.exe) && names_app(name, &w.title)).map(|w| (w.clone(), true))
}

fn is_app(name: &str, w: &Open) -> bool {
    !w.exe.is_empty() && (names_app(name, &app_of(&w.exe)) || names_app(name, file_name(&w.exe).trim_end_matches(".exe")))
}

/// The app a call is about.
struct Its {
    /// What to call it.
    app: String,
    exe: String,
    /// Its window, where the program could be anyone's.
    hwnd: Option<i64>,
    /// A program with no window of its own.
    alone: bool,
}

fn app_for(name: &str, pc: &mut dyn Pc) -> Result<Its, String> {
    let said = name.split(' ').map(capital).collect::<Vec<_>>().join(" ");
    let found = match name {
        "focused" => Some((pc.front().ok_or("Open the app first, then ask again.")?, false)),
        _ => find(name, &pc.windows()),
    };
    // Terminal shows PowerShell's window, and what cargo does. The work is theirs.
    if found.as_ref().is_none_or(|(_, by_title)| *by_title) {
        if let Some(exe) = pc.program(name) {
            return Ok(Its { app: app_of(&exe), exe, hwnd: None, alone: true });
        }
    }
    let (w, by_title) = found.ok_or_else(|| format!("{said} isn't open."))?;
    // Windows draws every Store app from one program.
    let shared = w.exe.is_empty() || file_name(&w.exe) == "applicationframehost.exe";
    let shown = match (by_title, shared) {
        (true, _) => said,
        (_, true) => crate::win_mcp::clean_text(&w.title, 40),
        _ => app_of(&w.exe),
    };
    Ok(Its { app: shown, exe: w.exe, hwnd: shared.then_some(w.hwnd), alone: false })
}

fn same_exe(a: &str, b: &str) -> bool {
    !a.is_empty() && a.eq_ignore_ascii_case(b)
}

/// Counts the looks in a row that something was so, up to being sure.
fn held(count: &mut u8, so: bool) -> bool {
    *count = if so { count.saturating_add(1) } else { 0 };
    *count >= SURE
}

/// "2 hours ago", for how long since they asked.
pub fn ago(ms: i64) -> String {
    let min = (ms.max(0) + 30_000) / 60_000;
    match min {
        0 => "a moment ago".into(),
        1 => "a minute ago".into(),
        2..=89 => format!("{min} minutes ago"),
        90..=1439 => match (min + 30) / 60 {
            1 => "an hour ago".into(),
            h => format!("{h} hours ago"),
        },
        _ => match (min + 720) / 1440 {
            1 => "a day ago".into(),
            d => format!("{d} days ago"),
        },
    }
}

/// `a`, `a and b`, `a, b and c`.
fn list(of: &[String]) -> String {
    match of {
        [] => String::new(),
        [one] => one.clone(),
        [most @ .., last] => format!("{} and {last}", most.join(", ")),
    }
}

// ---------------------------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------------------------

/// Begins to wait, or says that it is so already. `args` are checked ([`validate`]).
pub fn begin(args: &Value, pc: &mut dyn Pc, now: i64) -> Result<Begun, String> {
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("");
    let already = |line: String| Ok(Begun::Already(line));
    let waits = |what: For| Ok(Begun::Waits(what));
    match s("what") {
        "closes" => {
            let Its { app, exe, hwnd, alone } = app_for(s("name"), pc)?;
            waits(For::Closes { app, exe, hwnd, gone: 0, alone })
        }
        "opens" => {
            let name = s("name");
            let open = pc.windows();
            if let Some((w, by_title)) = find(name, &open) {
                let app = if by_title { capital(name) } else { app_of(&w.exe) };
                return already(format!("{app} is open already."));
            }
            waits(For::Opens { app: name.split(' ').map(capital).collect::<Vec<_>>().join(" "), name: name.into(), were: open.iter().map(|w| w.hwnd).collect() })
        }
        "done" => {
            let Its { app, exe, hwnd, alone } = app_for(s("name"), pc)?;
            // Its program could be anyone's, so what it uses can't be told apart.
            if hwnd.is_some() {
                return waits(For::Closes { app, exe, hwnd, gone: 0, alone });
            }
            pc.work(Some(&exe));
            waits(For::Done { app, exe, work: Work::default(), gone: 0, alone })
        }
        "pc_done" => {
            pc.work(None);
            waits(For::PcDone { work: Work::default() })
        }
        "download" => {
            // One left behind by a crash last week isn't coming in.
            let files = pc.coming().into_iter().filter(|c| now - c.made < DAY_MS).map(|was| Tracked { was, grew_at: now, ..Default::default() }).collect();
            waits(For::Download { files, games: pc.games(), done: Vec::new(), ready: Vec::new(), stopped: 0, stalled: false, since: now })
        }
        "copy" if !pc.copying() => Err("Windows isn't copying any files right now.".into()),
        "copy" => waits(For::Copy { gone: 0 }),
        "battery" | "full" => {
            let p = pc.power().ok_or(NO_BATTERY)?;
            let at = args.get("level").and_then(Value::as_i64).unwrap_or(100).clamp(1, 100) as u8;
            let up = match s("way") {
                "up" => true,
                "down" => false,
                _ => p.percent < at,
            };
            if at == 100 && up || s("what") == "full" {
                return if p.percent >= 100 { already("Your battery is full.".into()) } else { waits(For::Full { charged: p.charging, idle_ms: 0 }) };
            }
            let there = if up { p.percent >= at } else { p.percent <= at };
            if there {
                return already(format!("Your battery is at {}% now.", p.percent));
            }
            waits(For::Battery { at, up })
        }
        "plugged" | "unplugged" => {
            let on = s("what") == "plugged";
            match pc.power().ok_or(NO_BATTERY)?.plugged {
                p if p == on => already(if on { "Your PC is plugged in already." } else { "Your PC is on its battery already." }.into()),
                _ => waits(For::Charger { on, held: 0 }),
            }
        }
        "online" | "offline" => {
            let on = s("what") == "online";
            match pc.online().ok_or("Windows doesn't say whether this PC is online.")? {
                o if o == on => already(if on { "You're online already." } else { "The internet is out already." }.into()),
                _ => waits(For::Online { on, held: 0 }),
            }
        }
        "song" => {
            let p = pc.playing().filter(|p| !p.title.trim().is_empty()).ok_or("Nothing is playing.")?;
            waits(For::Song { title: p.title, over: 0 })
        }
        "says" | "says_no_more" => {
            let gone = s("what") == "says_no_more";
            let words = s("words").to_string();
            let w = pc.front().ok_or("Open the window first, then ask again.")?;
            let app = app_of(&w.exe);
            match (pc.reads(w.hwnd, &words), gone) {
                (Reading::There, false) => already(format!("It says \"{words}\" already.")),
                (Reading::Missing, true) => already(format!("\"{words}\" isn't there now.")),
                (Reading::Closed | Reading::Unseen, _) => Err(format!("Lens can't read {app}'s window.")),
                _ => waits(For::Says { app, hwnd: w.hwnd, words, gone, held: 0 }),
            }
        }
        "back" | "away" => waits(For::Here { back: s("what") == "back", away: false, since: now }),
        "in" => {
            let at = now + args["secs"].as_i64().unwrap_or(0) * 1000;
            let (zone, day24) = pc.clock();
            waits(For::Time { at, shown: format!("at {}", time_words(at, zone, day24)), days: 0, minute: 0 })
        }
        "at" => {
            let (zone, day24) = pc.clock();
            let at = time_ms(args, now, zone)?;
            let days = args["days"].as_u64().unwrap_or(0) as u8;
            if days != 0 {
                let minute = (at + zone as i64 * 60_000).rem_euclid(DAY_MS) / 60_000;
                let shown = format!("at {}{}", time_words(at, zone, day24), crate::ai::everyday::days_words(days as i64));
                return waits(For::Time { at: next_day(now, zone, minute, days), shown, days, minute });
            }
            let shown = format!("at {}{}", time_words(at, zone, day24), if day_of(at, zone) > day_of(now, zone) { " tomorrow" } else { "" });
            waits(For::Time { at, shown, days: 0, minute: 0 })
        }
        "every" => {
            let every = args["secs"].as_i64().unwrap_or(3600) * 1000;
            waits(For::Every { every, next: now + every })
        }
        _ => Err("Lens can't wait for that.".into()),
    }
}

/// Which day a moment is on, here.
fn day_of(ms: i64, zone: i32) -> i64 {
    (ms + zone as i64 * 60_000).div_euclid(DAY_MS)
}

/// The next moment after `now` that is this minute of one of these days, here.
fn next_day(now: i64, zone: i32, minute: i64, days: u8) -> i64 {
    let today = day_of(now, zone);
    let on = |day: i64| day * DAY_MS + minute * 60_000 - zone as i64 * 60_000;
    // The first of January 1970 was a Thursday, and bit 0 is Monday.
    let wanted = |day: i64| days & (1 << (day + 3).rem_euclid(7)) != 0;
    (today..=today + 7).find(|d| wanted(*d) && on(*d) > now).map_or_else(|| on(today + 1), on)
}

/// "11:00 pm".
fn time_words(ms: i64, zone: i32, day24: bool) -> String {
    let min = (ms + zone as i64 * 60_000).rem_euclid(DAY_MS) / 60_000;
    crate::ai::everyday::clock(min / 60, min % 60, day24)
}

/// The moment a time of day means: the next one to come, or the one on the day they said.
fn time_ms(args: &Value, now: i64, zone: i32) -> Result<i64, String> {
    let n = |k: &str| args.get(k).and_then(Value::as_i64).unwrap_or(0);
    let now_min = (now + zone as i64 * 60_000).rem_euclid(DAY_MS) / 60_000;
    let hour = if args["either"] == json!(true) { crate::ai::everyday::next_half(n("hour"), n("minute"), now_min) } else { n("hour") };
    let on = |days: i64| (day_of(now, zone) + days) * DAY_MS + (hour * 60 + n("minute")) * 60_000 - zone as i64 * 60_000;
    match args["day"].as_str() {
        Some("tomorrow") => Ok(on(1)),
        Some(_) if on(0) <= now => Err(format!("{} has gone by today.", crate::ai::everyday::clock(hour, n("minute"), false))),
        _ => Ok(if on(0) > now { on(0) } else { on(1) }),
    }
}

const DAY_MS: i64 = 86_400_000;
const NO_BATTERY: &str = "This PC has no battery.";
/// A download that hasn't grown for this long has stalled.
const STALLED_MS: i64 = 10 * 60_000;
/// One that hasn't grown for this long doesn't hold up the news of the others.
const STILL_MS: i64 = 2 * 60_000;
/// Plugged in and not charging for this long, it won't charge any further.
const SETTLED_MS: i64 = 3 * 60_000;

impl For {
    /// Which kind it is, with nothing of the person's in it, for Lens's own log.
    pub fn kind(&self) -> String {
        serde_json::to_value(self).ok().and_then(|v| v["kind"].as_str().map(str::to_string)).unwrap_or_default()
    }

    /// Whether two waits are for the same thing.
    fn same(&self, o: &For) -> bool {
        use For::*;
        match (self, o) {
            (Closes { exe, hwnd, .. }, Closes { exe: e, hwnd: h, .. }) => exe == e && hwnd == h,
            (Opens { name, .. }, Opens { name: n, .. }) => name.eq_ignore_ascii_case(n),
            (Done { exe, .. }, Done { exe: e, .. }) => exe == e,
            (Battery { at, up }, Battery { at: a, up: u }) => at == a && up == u,
            (Charger { on, .. }, Charger { on: n, .. }) | (Online { on, .. }, Online { on: n, .. }) => on == n,
            (Song { title, .. }, Song { title: t, .. }) => title == t,
            (Time { at, days, .. }, Time { at: a, days: d, .. }) => (at - a).abs() < 60_000 && days == d,
            (Here { back, .. }, Here { back: b, .. }) => back == b,
            (Says { hwnd, words, gone, .. }, Says { hwnd: h, words: w, gone: g, .. }) => hwnd == h && gone == g && words.eq_ignore_ascii_case(w),
            _ => std::mem::discriminant(self) == std::mem::discriminant(o),
        }
    }

    /// What Lens is waiting for: "Blender to close".
    pub fn label(&self) -> String {
        match self {
            For::Closes { app, .. } => format!("{app} to close"),
            For::Opens { app, .. } => format!("{app} to open"),
            For::Done { app, .. } => format!("{app} to go quiet"),
            For::PcDone { .. } => "the PC to go quiet".into(),
            For::Download { files, games, .. } => match (files.as_slice(), games.as_slice()) {
                ([], []) => "the next download".into(),
                ([one], []) => format!("{} to download", whole_name(&one.was.file).unwrap_or_else(|| "the download".into())),
                ([], [one]) => format!("{} to download", one.name),
                _ => format!("{} downloads", files.len() + games.len()),
            },
            For::Copy { .. } => "Windows to finish with your files".into(),
            For::Battery { at, up: true } => format!("the battery to reach {at}%"),
            For::Battery { at, .. } => format!("the battery to drop to {at}%"),
            For::Full { .. } => "the battery to be full".into(),
            For::Charger { on: true, .. } => "the charger to go in".into(),
            For::Charger { .. } => "the charger to come out".into(),
            For::Online { on: true, .. } => "the internet to come back".into(),
            For::Online { .. } => "the internet to go out".into(),
            For::Song { title, .. } => format!("{title} to end"),
            For::Says { app, words, gone: false, .. } => format!("\"{words}\" in {app}"),
            For::Says { app, words, .. } => format!("\"{words}\" to go from {app}"),
            For::Time { shown, .. } => shown.trim_start_matches("at ").into(),
            For::Every { every, .. } => every_words(*every),
            For::Here { back: true, .. } => "you to come back".into(),
            For::Here { .. } => "you to leave".into(),
        }
    }

    /// When that is, in a sentence: "when Blender closes", "at 11:00 pm".
    pub fn moment(&self) -> String {
        let when = |what: String| format!("when {what}");
        match self {
            For::Closes { app, .. } => when(format!("{app} closes")),
            For::Opens { app, .. } => when(format!("{app} opens")),
            For::Done { app, .. } => when(format!("{app} has worked and gone quiet")),
            For::PcDone { .. } => when("the PC has worked and gone quiet".into()),
            For::Download { files, games, .. } => match files.len() + games.len() {
                0 => when("the next download is done".into()),
                1 => {
                    let name = games.first().map(|g| g.name.clone()).or_else(|| files.first().and_then(|f| whole_name(&f.was.file)));
                    when(format!("{} has finished downloading", name.unwrap_or_else(|| "it".into())))
                }
                n => when(format!("all {n} downloads are done")),
            },
            For::Copy { .. } => when("Windows is done with your files".into()),
            For::Battery { at, up: true } => when(format!("your battery is at {at}%")),
            For::Battery { at, .. } => when(format!("your battery is down to {at}%")),
            For::Full { .. } => when("your battery is full".into()),
            For::Charger { on: true, .. } => when("your PC is plugged in".into()),
            For::Charger { .. } => when("your PC is unplugged".into()),
            For::Online { on: true, .. } => when("the internet is back".into()),
            For::Online { .. } => when("the internet goes out".into()),
            For::Song { title, .. } => when(format!("{title} is over")),
            For::Says { app, words, gone: false, .. } => when(format!("{app} says \"{words}\"")),
            For::Says { app, words, .. } => when(format!("\"{words}\" is gone from {app}")),
            For::Time { shown, .. } => shown.clone(),
            For::Every { every, .. } => every_words(*every),
            For::Here { back: true, .. } => when("you're back".into()),
            For::Here { .. } => when(format!("nobody has touched this PC for {} minutes", AWAY_MS / 60_000)),
        }
    }

    /// What Lens promises when it is asked. `will`: "tell you", "shut down the PC".
    pub fn promise(&self, will: &str, pc: &mut dyn Pc) -> String {
        let line = format!("Lens will {}.", then::at(will, &self.moment()));
        match self {
            For::Download { files, games, .. } if files.is_empty() && games.is_empty() => {
                format!("Nothing is coming into your Downloads folder yet. Lens will {}.", then::at(will, "when the next download there is done"))
            }
            For::Battery { up: true, .. } | For::Full { .. } => charging(line, pc),
            For::Says { gone: false, .. } => format!("{line} Leave that window open: Lens can't read a minimised one."),
            _ => line,
        }
    }

    /// One look at the PC, `ms` after the last one. `cuts`: what follows would cut a download short.
    fn look(&mut self, pc: &mut dyn Pc, now: i64, ms: i64, asked: &str, cuts: bool) -> Look {
        let over = |title: String| Look::Over(told(title, asked));
        // The PC slept in between, or Lens has just started: what is measured starts afresh.
        let joined = ms <= GAP_MS;
        match self {
            For::Closes { app, exe, hwnd, gone, alone } => {
                if closed(pc, exe, *hwnd, *alone, gone) {
                    return over(format!("{app} has {}", if *alone { "ended" } else { "closed" }));
                }
            }
            For::Opens { app, name, were } => {
                let open = pc.windows();
                let new = |w: &&Open| !were.contains(&w.hwnd) && !borrowed_title(&w.exe) && names_app(name, &w.title);
                if let Some(w) = open.iter().find(|w| is_app(name, w)).or_else(|| open.iter().find(new)) {
                    return Look::Over(told(format!("{app} is open"), asked).window(Some(w.hwnd)));
                }
            }
            For::Done { app, exe, work, gone, alone } => {
                if closed(pc, exe, None, *alone, gone) {
                    return over(format!("{app} has {}", if *alone { "ended" } else { "closed" }));
                }
                let used = pc.work(Some(exe)).filter(|_| joined);
                if used.is_some_and(|u| work.look(u, ms, &APP)) {
                    let its = pc.windows().iter().find(|w| same_exe(&w.exe, exe)).map(|w| w.hwnd);
                    return Look::Over(told(format!("{app} looks done"), format!("It has hardly used the processor for {} seconds. {asked}", APP.quiet_ms / 1000)).window(its));
                }
            }
            For::PcDone { work } => {
                let used = pc.work(None).filter(|_| joined);
                if used.is_some_and(|u| work.look(u, ms, &WHOLE_PC)) {
                    return Look::Over(told("Your PC looks done", format!("Its processor has been quiet for {} seconds. {asked}", WHOLE_PC.quiet_ms / 1000)));
                }
            }
            For::Download { .. } => return self.download(pc, now, joined, asked, cuts),
            For::Copy { gone } => {
                if held(gone, !pc.copying()) {
                    return over("Windows is done with your files".into());
                }
            }
            For::Battery { at, up } => {
                if let Some(p) = pc.power().filter(|p| if *up { p.percent >= *at } else { p.percent <= *at }) {
                    return over(if *up { format!("Your battery is at {}%", p.percent) } else { format!("Your battery is down to {}%", p.percent) });
                }
            }
            For::Full { charged, idle_ms } => {
                let Some(p) = pc.power() else { return Look::Nothing };
                if p.percent >= 100 {
                    return over("Your battery is full".into());
                }
                *charged |= p.charging;
                *idle_ms = if *charged && p.plugged && !p.charging && joined { *idle_ms + ms } else { 0 };
                if *idle_ms >= SETTLED_MS {
                    return Look::Over(told(format!("Your battery stopped charging at {}%", p.percent), format!("Some PCs stop there to look after the battery. {asked}")));
                }
            }
            For::Charger { on, held: n } => {
                if held(n, pc.power().is_some_and(|p| p.plugged == *on)) {
                    return over(if *on { "Your PC is plugged in" } else { "Your PC is on its battery" }.into());
                }
            }
            For::Online { on, held: n } => {
                if held(n, pc.online() == Some(*on)) {
                    return over(if *on { "The internet is back" } else { "The internet is out" }.into());
                }
            }
            For::Song { title, over: n } => {
                let next = pc.playing().filter(|p| !p.title.trim().is_empty());
                match &next {
                    Some(p) if p.title != *title => {
                        let by = if p.artist.trim().is_empty() { String::new() } else { format!(" by {}", p.artist) };
                        return Look::Over(told(format!("{title} is over"), format!("Next is {}{by}. {asked}", p.title)));
                    }
                    // A video stands still at its end. One that is paused has some left.
                    Some(p) => {
                        if held(n, !p.on && p.left_ms.is_some_and(|l| l <= 3_000)) {
                            return over(format!("{title} is over"));
                        }
                    }
                    None => {
                        if held(n, true) {
                            return over(format!("{title} is over"));
                        }
                    }
                }
            }
            For::Says { app, hwnd, words, gone, held: n } => match pc.reads(*hwnd, words) {
                Reading::Closed => return over(if *gone { format!("{app}'s window has closed") } else { format!("{app}'s window closed before it said \"{words}\"") }),
                Reading::There if !*gone => return Look::Over(told(format!("{app} says \"{words}\""), asked).window(Some(*hwnd))),
                // A page that is drawn again is empty for a moment.
                r => {
                    if held(n, *gone && r == Reading::Missing) {
                        return over(format!("\"{words}\" is gone from {app}"));
                    }
                }
            },
            // Nothing has happened but the time: what is done then is all there is to say.
            For::Time { at, days, .. } if now >= *at => {
                let asked = if *days == 0 { asked.to_string() } else { format!("You asked for this{}.", crate::ai::everyday::days_words(*days as i64)) };
                return Look::Over(told(String::new(), asked));
            }
            For::Time { .. } => {}
            For::Every { every, next } => {
                let covered = pc.covered().is_some();
                if !covered && pc.still_ms() >= AWAY_MS || ms > AWAY_MS {
                    // They have had their break, or the PC slept.
                    *next = now + *every;
                } else if now >= *next && !covered {
                    *next = now + *every;
                    return Look::News(told(String::new(), format!("You asked for this {}.", every_words(*every))));
                }
            }
            For::Here { back, away, since } => {
                let still = pc.still_ms().min(now - *since);
                if !*back {
                    // A film is watched without touching anything, and a game can have a gamepad.
                    if still >= AWAY_MS && pc.covered().is_none() {
                        return over("You stepped away".into());
                    }
                } else if still >= BACK_MS || !joined {
                    *away = true;
                } else if *away && still < GAP_MS {
                    return over("Welcome back".into());
                }
            }
        }
        Look::Nothing
    }

    /// Downloads that began after they asked are waited for as well, where what follows would cut them short:
    /// "then shut down the PC". True when there is a new one, or one that stood still goes on.
    fn take_in(&mut self, coming: &[Coming], steam: Vec<Game>, now: i64) -> bool {
        let For::Download { files, games, done, ready, since, .. } = self else { return false };
        // Nothing had begun when they asked, so the next one is meant (`download`).
        if files.is_empty() && games.is_empty() && done.is_empty() && ready.is_empty() {
            return false;
        }
        let goes_on = files.iter().any(|f| coming.iter().find(|c| f.was.is(c)).is_some_and(|c| c.size > f.was.size));
        let had = files.len() + games.len();
        for c in coming.iter().filter(|c| c.made > *since && !done.contains(&c.file)) {
            if !files.iter().any(|f| f.was.is(c) || f.was.made == c.made) {
                files.push(Tracked { was: c.clone(), grew_at: now, late: true, ..Default::default() });
            }
        }
        for g in steam {
            if !games.iter().any(|had| had.id == g.id) {
                games.push(Game { late: true, ..g });
            }
        }
        goes_on || files.len() + games.len() > had
    }

    fn download(&mut self, pc: &mut dyn Pc, now: i64, joined: bool, asked: &str, cuts: bool) -> Look {
        let coming = pc.coming();
        if cuts {
            self.take_in(&coming, pc.games(), now);
        }
        let For::Download { files, games, done, ready, stopped, stalled, since } = self else { return Look::Nothing };
        // What went without stopping anything: old half files that somebody cleared away, and those that began
        // after they asked.
        let mut old = 0;
        // One that began later doesn't count as done while the one they asked about is still coming in. If it
        // did, a pause in that one would end the wait.
        let asked_for = files.iter().any(|f| !f.late && f.grew);
        files.retain_mut(|f| {
            let Some(c) = coming.iter().find(|c| f.was.is(c)) else {
                // Its last step is a change of name, which can fall between two looks.
                f.gone += 1;
                match pc.landed(&f.was) {
                    Some(_) if f.late && asked_for => {}
                    // yt-dlp writes a repaired video over the one that was there.
                    Some(name) if done.contains(&name) => {}
                    Some(name) => done.push(name),
                    None if f.gone < SURE => return true,
                    None if f.grew && !f.late => *stopped += 1,
                    None => old += 1,
                }
                return false;
            };
            if c.size > f.was.size || !joined {
                (f.grew_at, f.grew) = (now, f.grew || c.size > f.was.size);
                *stalled = false;
            }
            (f.was, f.gone) = (c.clone(), 0);
            true
        });
        games.retain_mut(|g| match pc.game_ready(&g.id) {
            Some(false) => {
                g.gone = 0;
                true
            }
            Some(true) => {
                if !(g.late && asked_for) {
                    ready.push(g.name.clone());
                }
                false
            }
            // Steam writes its file about a game anew every so often.
            None if g.gone + 1 < SURE => {
                g.gone += 1;
                true
            }
            None => {
                if g.late {
                    old += 1;
                } else {
                    *stopped += 1;
                }
                false
            }
        });
        let over = |done: &[String], ready: &[String], stopped: usize| !done.is_empty() || !ready.is_empty() || stopped > 0;
        if files.is_empty() && games.is_empty() && !over(done, ready, *stopped) {
            // There was nothing else, so it is what they were waiting for.
            *stopped = old;
        }
        if files.is_empty() && games.is_empty() && !over(done, ready, *stopped) {
            // Asked before anything was coming: the next one is meant. A small one is done between
            // two looks.
            files.extend(coming.into_iter().filter(|c| now - c.made < DAY_MS).map(|was| Tracked { was, grew_at: now, ..Default::default() }));
            games.extend(pc.games());
            if files.is_empty() && games.is_empty() {
                done.extend(pc.arrived(*since));
            }
        }
        if !over(done, ready, *stopped) {
            let still = games.is_empty() && !files.is_empty() && files.iter().all(|f| now - f.grew_at >= STALLED_MS);
            if still && !*stalled {
                *stalled = true;
                let name = files.first().and_then(|f| whole_name(&f.was.file)).unwrap_or_else(|| "It".into());
                return Look::News(told("The download has stalled", format!("{name} hasn't grown for 10 minutes. Lens is still waiting for it.")));
            }
            return Look::Nothing;
        }
        // One that isn't moving doesn't hold up the news of the others.
        let still = files.iter().filter(|f| now - f.grew_at >= STILL_MS || (!f.grew && now - f.grew_at >= STILL_MS / 4)).count();
        if !games.is_empty() || files.len() > still {
            return Look::Nothing;
        }
        let rest = match still {
            0 => String::new(),
            1 => "Another one isn't moving. ".into(),
            n => format!("{n} others aren't moving. "),
        };
        let all: Vec<String> = done.iter().chain(ready.iter()).cloned().collect();
        let file = match (done.as_slice(), ready.as_slice()) {
            ([one], []) => Some(Show::File(one.clone())),
            _ => None,
        };
        let what = match (all.as_slice(), *stopped) {
            ([one], 0) if file.is_none() => told(format!("{one} is ready in Steam"), format!("{rest}{asked}")),
            ([one], 0) => Told { title: format!("{one} has finished downloading"), body: format!("{rest}{asked}"), show: file },
            ([], 1) => told("The download was stopped", format!("It ended without a finished file. {rest}{asked}")),
            ([], n) => told(format!("{n} downloads were stopped"), format!("They ended without a finished file. {rest}{asked}")),
            (all, 0) => told(format!("{} downloads are done", all.len()), format!("{}. {rest}{asked}", list(&short(all)))),
            (all, n) => told(
                format!("{} is done, {n} {} stopped", if all.len() == 1 { all[0].clone() } else { format!("{} downloads", all.len()) }, if n == 1 { "was" } else { "were" }),
                format!("{rest}{asked}"),
            ),
        };
        // One that grew and then stood still isn't done either. One that never moved since they asked was
        // left behind by a browser long ago, and one that began later isn't what they asked about.
        if *stopped > 0 || files.iter().any(|f| f.grew && !f.late) {
            Look::Stopped(what)
        } else {
            Look::Over(what)
        }
    }
}

impl For {
    /// A download was stopped and others are still coming in: what to say of that. Nothing can follow any
    /// more, however those end.
    fn cut_short(&self) -> Option<Told> {
        let For::Download { files, games, stopped: n @ 1.., .. } = self else { return None };
        let title = if *n == 1 { "A download was stopped".into() } else { format!("{n} downloads were stopped") };
        let rest = match files.len() + games.len() {
            1 => {
                let name = games.first().map(|g| g.name.clone()).or_else(|| files.first().and_then(|f| whole_name(&f.was.file)));
                format!("{} is still coming in. Ask again to wait for it.", name.unwrap_or_else(|| "Another one".into()))
            }
            n => format!("{n} others are still coming in. Ask again to wait for them."),
        };
        Some(told(title, rest))
    }
}

/// The first three names, and how many more.
fn short(all: &[String]) -> Vec<String> {
    let mut out: Vec<String> = all.iter().take(3).cloned().collect();
    if all.len() > 3 {
        out.push(format!("{} more", all.len() - 3));
    }
    out
}

/// Adds that the PC isn't charging, for something that only charging brings.
fn charging(line: String, pc: &mut dyn Pc) -> String {
    match pc.power() {
        Some(p) if !p.plugged => format!("{line} It isn't charging right now."),
        _ => line,
    }
}

/// Whether the app's last window is gone, or its one window, or the program where it has none.
fn closed(pc: &mut dyn Pc, exe: &str, hwnd: Option<i64>, alone: bool, gone: &mut u8) -> bool {
    let there = if alone {
        pc.runs(exe)
    } else {
        pc.windows().iter().any(|w| match hwnd {
            Some(h) => w.hwnd == h,
            None => same_exe(&w.exe, exe),
        })
    };
    held(gone, !there)
}

/// The endings of a file that is still coming in.
const HALF: &[&str] = &[".crdownload", ".part", ".partial", ".opdownload"];

/// The endings of a video or a sound.
pub const MEDIA: &[&str] = &["mp4", "webm", "mkv", "mov", "m4v", "flv", "3gp", "ts", "m4a", "mp3", "opus", "ogg", "aac"];

/// yt-dlp, which saves a page's video for Lens Browser, fetches the picture and the sound into files of
/// their own and makes one of them at the end. "Clip.f137.mp4.part", "Clip.f251.webm" and "Clip.temp.mp4"
/// are all pieces of Clip: this gives back that name, which has no ending yet.
pub fn video_of(file: &str) -> Option<&str> {
    let (name, ending) = file.strip_suffix(".part").unwrap_or(file).rsplit_once('.')?;
    let (video, mark) = name.rsplit_once('.')?;
    // What comes after the f is the site's own name for it: "137", "hls-audio-128000", "VOF-2204". yt-dlp takes
    // spaces and brackets out of it, so "1.f4 explained [abc]" is a title. Lens ends the name of a video with
    // "[its id]"; elsewhere the mark has to begin as most sites have it.
    let its = |id: &str| video.ends_with(']') && id.contains(|c: char| c.is_ascii_digit() || matches!(c, '-' | '_' | '='));
    let most = |id: &str| id.starts_with(|c: char| c.is_ascii_digit()) || ["hls", "dash", "http", "mpd", "audio", "video", "fallback"].iter().any(|w| id.starts_with(w));
    let fetched = !mark.contains([' ', '[', ']', '(', ')']) && mark.strip_prefix('f').is_some_and(|id| its(id) || most(id));
    (!video.is_empty() && MEDIA.contains(&ending) && (fetched || mark == "temp")).then_some(video)
}

/// yt-dlp's own notes, and the bits of a video it is about to add to the rest ("Clip.mp4.part-Frag12.part").
/// They come and go all the time.
pub fn is_scrap(file: &str) -> bool {
    file.contains(".part-Frag") || file.ends_with(".ytdl")
}

/// Whether a file name is a half-finished download's.
pub fn is_half(file: &str) -> bool {
    let f = file.to_lowercase();
    !is_scrap(file) && (video_of(file).is_some() || HALF.iter().any(|h| f.ends_with(h) && f.len() > h.len()))
}

/// The name a half-finished file is going to have, where it says: "tool.zip.crdownload" is tool.zip,
/// "Unconfirmed 5821.crdownload" doesn't say. Firefox puts eight letters in the middle.
pub fn whole_name(file: &str) -> Option<String> {
    if let Some(video) = video_of(file) {
        return Some(video.to_string());
    }
    let low = file.to_lowercase();
    let end = HALF.iter().find(|h| low.ends_with(**h))?;
    let name = file.get(..file.len() - end.len())?.trim();
    if name.is_empty() || low.starts_with("unconfirmed ") || !name.contains('.') {
        return None;
    }
    if *end == ".part" {
        let bits: Vec<&str> = name.split('.').collect();
        if let [head @ .., mark, kind] = bits.as_slice() {
            if !head.is_empty() && mark.len() == 8 && mark.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
                return Some(format!("{}.{kind}", head.join(".")));
            }
        }
    }
    Some(name.to_string())
}

// ---------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------

/// Everything Lens is waiting for, as it is kept on disk.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Waits {
    /// The sign-in to Windows these belong to.
    pub session: String,
    /// When Lens last looked, as far as it was written down (Unix ms).
    pub looked: i64,
    pub next_id: u64,
    pub items: Vec<Wait>,
    /// What to say at the next start: "Lens shut down the PC at 2:10 am", and why.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub did: Option<Did>,
}

/// Something Lens did that ended Windows, told at the next start.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Did {
    pub title: String,
    pub body: String,
}

/// What "stop waiting for …" is given for whatever has its minute's notice up.
pub const NOTICE: &str = "the notice that is up";

impl Wait {
    pub fn new(what: For, now: i64) -> Wait {
        Wait { id: 0, asked_at: now, aloud: false, what, remind: String::new(), then: Vec::new(), due: None }
    }

    /// Its minute's notice is up.
    pub fn soon(&self) -> bool {
        self.due.as_ref().is_some_and(|d| d.at.is_some())
    }

    /// "Lens will shut down the PC when Blender closes", "Lens is waiting for Blender to close".
    fn words(&self) -> String {
        match (self.then.as_slice(), self.remind.as_str()) {
            ([], "") => format!("Lens is waiting for {}.", self.what.label()),
            ([], remind) => format!("Lens will remind you {} {}.", to_you(remind), self.what.moment()),
            (then, _) if self.soon() => format!("{}.", then::notice(then).0),
            (then, _) => format!("Lens will {}.", then::at(&then::words(then), &self.what.moment())),
        }
    }

    /// What happened, with their own words for it first.
    fn reminding(&self, t: Told) -> Told {
        if self.remind.is_empty() {
            return t;
        }
        // Nothing has happened but the time: "Time to stretch".
        if t.title.is_empty() && self.remind.starts_with("to ") {
            return Told { title: format!("Time {}", to_you(&self.remind)), ..t };
        }
        let words = ["to ", "that ", "about ", "of "].iter().find_map(|p| self.remind.strip_prefix(p)).unwrap_or(&self.remind);
        let what = if t.title.is_empty() { String::new() } else { format!("{}. ", t.title) };
        Told { body: format!("{what}{}", t.body), title: capital(words), show: t.show }
    }

    /// What Lens says when it is asked.
    pub fn promise(&self, pc: &mut dyn Pc) -> String {
        if !self.then.is_empty() {
            let line = self.what.promise(&then::words(&self.then), pc);
            return if then::gives_notice(&self.then) { format!("{line} There is a minute's notice first.") } else { line };
        }
        match self.remind.as_str() {
            "" => self.what.promise("tell you", pc),
            remind => self.what.promise(&format!("remind you {}", to_you(remind)), pc),
        }
    }

    /// It ended another way than they meant, so it is only told.
    fn stopped(&self, what: Told) -> Told {
        if self.then.is_empty() {
            return self.reminding(what);
        }
        self.not("didn't", what)
    }

    /// "Lens didn't shut down the PC", and why.
    fn not(&self, how: &str, why: Told) -> Told {
        Told { title: format!("Lens {how} {}", then::words(&self.then)), body: format!("{}. {}", why.title, why.body), show: why.show }
    }

    /// It would have come too late, so it is only told.
    fn left_out(&self, what: &str) -> Told {
        let when = match &self.what {
            For::Time { shown, .. } => shown.clone(),
            _ => "when it happened".into(),
        };
        let what = if what.is_empty() { String::new() } else { format!("{what}. ") };
        told(format!("Lens didn't {}", then::words(&self.then)), format!("{what}The PC was asleep, or Lens wasn't running, {when}."))
    }

    /// The minute's notice. False: it is over.
    fn count_down(&mut self, pc: &mut dyn Pc, now: i64, ms: i64, asked: &str, news: &mut Vec<News>) -> bool {
        let Some(due) = self.due.clone() else { return true };
        // It slept with the notice up, or while a game held it back.
        if ms > if due.at.is_some() { GAP_MS } else { LATE_MS } {
            news.push(News::Say(self.clone(), self.left_out(&due.what)));
            return false;
        }
        // The next game in Steam's queue begins only when the one before is done, and a download that stood still
        // when this was decided can go on.
        if matches!(self.what, For::Download { .. }) && self.what.take_in(&pc.coming(), pc.games(), now) {
            self.due = None;
            if due.at.is_some() {
                news.push(News::Say(self.clone(), told("Lens is waiting for another download", self.words())));
            }
            return true;
        }
        match due.at {
            None if hidden(pc) => true,
            None => {
                self.due = Some(Due { at: Some(now + NOTICE_MS), ..due.clone() });
                let (title, hint) = then::notice(&self.then);
                let what = if due.what.is_empty() { String::new() } else { format!("{}. ", due.what) };
                news.push(News::Notice(self.clone(), told(title, format!("{what}{hint}"))));
                true
            }
            Some(at) if now < at => true,
            Some(_) => {
                news.push(News::Do(self.clone(), told(due.what, asked)));
                false
            }
        }
    }
}

/// Whether a notice couldn't be seen now: an app in full screen is in front. A film nobody has touched
/// the PC during for a while is over.
fn hidden(pc: &mut dyn Pc) -> bool {
    match pc.covered() {
        None => false,
        Some(Cover::Film) => pc.still_ms() < FILM_MS,
        Some(Cover::Game) => true,
    }
}

impl Waits {
    /// Adds one, or says why not. Gives back its id.
    pub fn add(&mut self, new: Wait) -> Result<u64, String> {
        // Asked again: from now on, and in the way it was asked now. Something that follows is told as
        // well, so being told about the same thing is part of it.
        if let Some(w) = self.items.iter_mut().find(|w| w.what.same(&new.what) && w.remind == new.remind && (w.then == new.then || w.then.is_empty())) {
            *w = Wait { id: w.id, ..new };
            return Ok(w.id);
        }
        if self.items.len() >= MOST {
            return Err(format!("Lens is waiting for {MOST} things already. Remove one in Lens Timer first."));
        }
        self.next_id += 1;
        self.items.push(Wait { id: self.next_id, ..new });
        Ok(self.next_id)
    }

    /// The ones a person means by "stop waiting for …", or all of them.
    pub fn meant(&self, by: &str) -> Vec<u64> {
        let said = by.trim().to_lowercase();
        let said = if said == NOTICE { said } else { ["the ", "my ", "that ", "this "].iter().find_map(|p| said.strip_prefix(p)).unwrap_or(&said).to_string() };
        let all = matches!(said.as_str(), "" | "it" | "all" | "everything" | "anything" | "me");
        let reminds = |w: &Wait| !w.remind.is_empty() && !said.is_empty() && names_app(&said, &w.remind);
        let meant = |w: &Wait| if said == NOTICE { w.soon() } else { all || w.what.goes_by(&said) || then::goes_by(&w.then, &said) || reminds(w) };
        self.items.iter().filter(|w| meant(w)).map(|w| w.id).collect()
    }

    /// What "stop" means while a minute's notice is up: "Don't shut down the PC".
    pub fn stop_words(&self) -> Option<String> {
        let soon: Vec<String> = self.items.iter().filter(|w| w.soon()).map(|w| then::words(&w.then)).collect();
        (!soon.is_empty()).then(|| format!("Don't {}", list(&soon)))
    }

    /// "Lens is waiting for Blender to close and the battery to be full. Lens will shut down the PC at
    /// 11:00 pm."
    pub fn words(&self) -> String {
        if self.items.is_empty() {
            return "Lens isn't waiting for anything. Say \"tell me when the download is done\" and it will.".into();
        }
        let plain: Vec<String> = self.items.iter().filter(|w| w.then.is_empty() && w.remind.is_empty()).map(|w| w.what.label()).collect();
        let first = (!plain.is_empty()).then(|| format!("Lens is waiting for {}.", list(&plain)));
        let rest = self.items.iter().filter(|w| !w.then.is_empty() || !w.remind.is_empty()).map(Wait::words);
        first.into_iter().chain(rest).collect::<Vec<_>>().join(" ")
    }

    /// Takes the ones off that a person means, and says so.
    pub fn stop(&mut self, by: &str) -> String {
        if self.items.is_empty() {
            return "Lens isn't waiting for anything.".into();
        }
        let ids = self.meant(by);
        if ids.is_empty() {
            return format!("Lens isn't waiting for that. {}", self.words());
        }
        let (gone, left): (Vec<Wait>, Vec<Wait>) = std::mem::take(&mut self.items).into_iter().partition(|w| ids.contains(&w.id));
        self.items = left;
        let again = |w: &&Wait| matches!(w.what, For::Every { .. });
        let plain: Vec<String> = gone.iter().filter(|w| w.then.is_empty() && !again(w)).map(|w| w.what.label()).collect();
        let first = (!plain.is_empty()).then(|| format!("Lens has stopped waiting for {}.", list(&plain)));
        let reminders = gone.iter().filter(again).map(|w| format!("Lens won't remind you {} any more.", to_you(&w.remind)));
        let rest = gone.iter().filter(|w| !w.then.is_empty()).map(|w| format!("Lens won't {}.", then::at(&then::words(&w.then), &w.what.moment())));
        first.into_iter().chain(reminders).chain(rest).collect::<Vec<_>>().join(" ")
    }

    /// Lens has started again. Another sign-in to Windows ends all but a time of day: apps have closed by
    /// then and downloads have ended. A while without Lens ends what has something to follow, because
    /// nobody knows when it happened. Gives back what to say about it. An empty `session`: Windows
    /// doesn't say.
    pub fn resume(&mut self, session: &str, now: i64) -> Option<Told> {
        let fresh = !session.is_empty() && self.session != session;
        let long = now - self.looked > LATE_MS;
        if !session.is_empty() {
            self.session = session.to_string();
        }
        let (mut kept, left): (Vec<Wait>, Vec<Wait>) =
            std::mem::take(&mut self.items).into_iter().partition(|w| matches!(w.what, For::Time { .. } | For::Every { .. }) || !(fresh || long && !w.then.is_empty()));
        for w in &mut kept {
            if let For::Every { every, next } = &mut w.what {
                *next = now + *every;
            }
        }
        // A notice that was up went with the Lens that showed it, so it comes again, from its start.
        kept.iter_mut().filter_map(|w| w.due.as_mut()).for_each(|d| d.at = None);
        self.items = kept;
        if left.is_empty() {
            return None;
        }
        let was: Vec<String> = left.iter().map(|w| w.what.label()).collect();
        let why = if fresh { "Windows was started again" } else { "Lens wasn't running for a while" };
        Some(told("Lens stopped waiting", format!("{why}, so this is over: {}.", list(&short(&was)))))
    }
}

impl For {
    /// Whether this is what somebody calls it: "blender", "download", "battery".
    fn goes_by(&self, said: &str) -> bool {
        let kinds: &[&str] = match self {
            For::Download { .. } => &["download", "downloads", "file", "steam", "game", "next download"],
            For::Copy { .. } => &["copy", "copying", "files", "file"],
            For::Battery { .. } | For::Full { .. } => &["battery", "charge", "charging"],
            For::Charger { .. } => &["charger", "battery", "power", "plug"],
            For::Online { .. } => &["internet", "wifi", "wi-fi", "connection", "network"],
            For::Song { .. } => &["song", "music", "track", "video", "episode", "podcast"],
            For::PcDone { .. } => &["pc", "computer", "laptop"],
            For::Time { .. } => &["time"],
            For::Every { .. } => &["reminder", "reminders", "reminding", "reminding me", "break", "breaks"],
            For::Here { .. } => &["me"],
            _ => &[],
        };
        kinds.contains(&said) || names_app(said, &self.label())
    }
}

/// One look at everything. Gives back what there is to say and to do, and leaves out what is over. `ms`
/// is how long ago the last look was.
pub fn look(items: &mut Vec<Wait>, pc: &mut dyn Pc, now: i64, ms: i64) -> Vec<News> {
    let mut news = Vec::new();
    items.retain_mut(|w| {
        let asked = format!("You asked {}.", ago(now - w.asked_at));
        if w.due.is_none() {
            let t = match w.what.look(pc, now, ms, &asked, then::gives_notice(&w.then)) {
                // It is said now, while there may be somebody who can ask for the rest.
                Look::Nothing => match w.what.cut_short().filter(|_| !w.then.is_empty()) {
                    Some(t) => {
                        news.push(News::Say(w.clone(), w.not("won't", t)));
                        return false;
                    }
                    None => return true,
                },
                Look::News(t) => {
                    news.push(News::Say(w.clone(), w.reminding(t)));
                    return true;
                }
                Look::Stopped(t) => {
                    news.push(News::Say(w.clone(), w.stopped(t)));
                    return false;
                }
                Look::Over(t) => w.reminding(t),
            };
            if w.then.is_empty() {
                news.push(News::Say(w.clone(), t));
                return false;
            }
            let late = match w.what {
                For::Time { at, .. } => now - at > LATE_MS,
                _ => ms > LATE_MS,
            };
            // One that comes again: this time's is done, or left out without a word, and the next is set.
            if let For::Time { at, days, minute, .. } = &mut w.what {
                if *days != 0 {
                    let (zone, _) = pc.clock();
                    *at = next_day(now, zone, *minute, *days);
                    if !late {
                        news.push(News::Do(w.clone(), t));
                    }
                    return true;
                }
            }
            if late {
                news.push(News::Say(w.clone(), w.left_out(&t.title)));
                return false;
            }
            if !then::gives_notice(&w.then) {
                news.push(News::Do(w.clone(), t));
                return false;
            }
            w.due = Some(Due { what: t.title, at: None });
        }
        w.count_down(pc, now, ms, &asked, &mut news)
    });
    news
}

#[cfg(test)]
mod tests;
