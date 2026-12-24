//! "Tell me when": Lens waits for something and says so once it has happened, "when Blender closes",
//! "when the download is done" (docs/plans/tell-me-when.md).
//!
//! This file is the thinking: what is waited for, one look at a time. It is given the PC as a
//! [`Pc`] and the time as a number, so all of it is tested with a stand-in and a clock. `ai/tell.rs`
//! reads the sentence, `pc.rs` is the real PC, and `watch.rs` owns the list and the thread.
//!
//! It only looks, at names, sizes and numbers, and none of it leaves the PC.

pub mod pc;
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

/// A game Steam is downloading.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Game {
    pub id: String,
    pub name: String,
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

/// The PC, as much of it as waiting needs. One look asks for each thing at most once per wait.
pub trait Pc {
    fn windows(&mut self) -> Vec<Open>;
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
    Closes { app: String, exe: String, hwnd: Option<i64>, gone: u8 },
    /// `were`: the windows that were open when they asked.
    Opens { app: String, name: String, were: Vec<i64> },
    Done { app: String, exe: String, work: Work, gone: u8 },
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
}

/// What Lens says when it has happened.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Told {
    pub title: String,
    pub body: String,
    pub show: Option<Show>,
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
pub const WHAT: &[&str] =
    &["closes", "opens", "done", "pc_done", "download", "copy", "battery", "full", "plugged", "unplugged", "online", "offline", "song", "says", "says_no_more"];

/// Which of them are about an app with a name.
fn wants_name(what: &str) -> bool {
    matches!(what, "closes" | "opens" | "done")
}

/// Checks a call to `tell_when` and gives back its arguments with nothing extra in them.
pub fn validate(m: &Map<String, Value>) -> Result<Value, String> {
    let text = |k: &str| m.get(k).and_then(Value::as_str).unwrap_or("").trim().to_string();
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
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("");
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
        "says" => format!("it says \"{}\"", s("words")),
        _ => format!("\"{}\" is gone", s("words")),
    };
    format!("Tell you when {when}")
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

/// The app a call is about: what to call it, its program and, where the program could be anyone's,
/// its window.
fn app_for(name: &str, pc: &mut dyn Pc) -> Result<(String, String, Option<i64>), String> {
    let said = name.split(' ').map(capital).collect::<Vec<_>>().join(" ");
    let (w, by_title) = match name {
        "focused" => (pc.front().ok_or("Open the app first, then ask again.")?, false),
        _ => find(name, &pc.windows()).ok_or_else(|| format!("{said} isn't open."))?,
    };
    // Windows draws every Store app from one program.
    let shared = w.exe.is_empty() || file_name(&w.exe) == "applicationframehost.exe";
    let shown = match (by_title, shared) {
        (true, _) => said,
        (_, true) => crate::win_mcp::clean_text(&w.title, 40),
        _ => app_of(&w.exe),
    };
    Ok((shown, w.exe, shared.then_some(w.hwnd)))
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
            let (app, exe, hwnd) = app_for(s("name"), pc)?;
            waits(For::Closes { app, exe, hwnd, gone: 0 })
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
            let (app, exe, hwnd) = app_for(s("name"), pc)?;
            // Its program could be anyone's, so what it uses can't be told apart.
            if hwnd.is_some() {
                return waits(For::Closes { app, exe, hwnd, gone: 0 });
            }
            pc.work(Some(&exe));
            waits(For::Done { app, exe, work: Work::default(), gone: 0 })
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
        _ => Err("Lens can't wait for that.".into()),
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
        }
    }

    /// What Lens promises when it is asked.
    pub fn promise(&self, pc: &mut dyn Pc) -> String {
        let when = |what: String| format!("Lens will tell you when {what}.");
        match self {
            For::Closes { app, .. } => when(format!("{app} closes")),
            For::Opens { app, .. } => when(format!("{app} opens")),
            For::Done { app, .. } => when(format!("{app} has worked and gone quiet")),
            For::PcDone { .. } => when("the PC has worked and gone quiet".into()),
            For::Download { files, games, .. } => match files.len() + games.len() {
                0 => "Nothing is coming into your Downloads folder yet. Lens will tell you when the next download there is done.".into(),
                1 => {
                    let name = games.first().map(|g| g.name.clone()).or_else(|| files.first().and_then(|f| whole_name(&f.was.file)));
                    when(format!("{} has finished downloading", name.unwrap_or_else(|| "it".into())))
                }
                n => when(format!("all {n} downloads are done")),
            },
            For::Copy { .. } => when("Windows is done with your files".into()),
            For::Battery { at, up } => {
                let line = when(if *up { format!("your battery is at {at}%") } else { format!("your battery is down to {at}%") });
                if *up { charging(line, pc) } else { line }
            }
            For::Full { .. } => charging(when("your battery is full".into()), pc),
            For::Charger { on: true, .. } => when("your PC is plugged in".into()),
            For::Charger { .. } => when("your PC is unplugged".into()),
            For::Online { on: true, .. } => when("the internet is back".into()),
            For::Online { .. } => when("the internet goes out".into()),
            For::Song { title, .. } => when(format!("{title} is over")),
            For::Says { app, words, gone: false, .. } => format!("Lens will tell you when {app} says \"{words}\". Leave that window open: Lens can't read a minimised one."),
            For::Says { app, words, .. } => when(format!("\"{words}\" is gone from {app}")),
        }
    }

    /// One look at the PC, `ms` after the last one.
    fn look(&mut self, pc: &mut dyn Pc, now: i64, ms: i64, asked: &str) -> Look {
        let over = |title: String| Look::Over(told(title, asked));
        // The PC slept in between, or Lens has just started: what is measured starts afresh.
        let joined = ms <= GAP_MS;
        match self {
            For::Closes { app, exe, hwnd, gone } => {
                if closed(pc, exe, *hwnd, gone) {
                    return over(format!("{app} has closed"));
                }
            }
            For::Opens { app, name, were } => {
                let open = pc.windows();
                let new = |w: &&Open| !were.contains(&w.hwnd) && !borrowed_title(&w.exe) && names_app(name, &w.title);
                if let Some(w) = open.iter().find(|w| is_app(name, w)).or_else(|| open.iter().find(new)) {
                    return Look::Over(told(format!("{app} is open"), asked).window(Some(w.hwnd)));
                }
            }
            For::Done { app, exe, work, gone } => {
                if closed(pc, exe, None, gone) {
                    return over(format!("{app} has closed"));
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
            For::Download { .. } => return self.download(pc, now, joined, asked),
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
        }
        Look::Nothing
    }

    fn download(&mut self, pc: &mut dyn Pc, now: i64, joined: bool, asked: &str) -> Look {
        let For::Download { files, games, done, ready, stopped, stalled, since } = self else { return Look::Nothing };
        let coming = pc.coming();
        files.retain_mut(|f| {
            let Some(c) = coming.iter().find(|c| c.made == f.was.made || c.file == f.was.file) else {
                // Its last step is a change of name, which can fall between two looks.
                f.gone += 1;
                match pc.landed(&f.was) {
                    Some(name) => done.push(name),
                    None if f.gone < SURE => return true,
                    None => *stopped += 1,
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
        games.retain(|g| match pc.game_ready(&g.id) {
            Some(false) => true,
            Some(true) => {
                ready.push(g.name.clone());
                false
            }
            None => {
                *stopped += 1;
                false
            }
        });
        let over = |done: &[String], ready: &[String], stopped: usize| !done.is_empty() || !ready.is_empty() || stopped > 0;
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
        Look::Over(match (all.as_slice(), *stopped) {
            ([one], 0) if file.is_none() => told(format!("{one} is ready in Steam"), format!("{rest}{asked}")),
            ([one], 0) => Told { title: format!("{one} has finished downloading"), body: format!("{rest}{asked}"), show: file },
            ([], 1) => told("The download was stopped", format!("It ended without a finished file. {rest}{asked}")),
            ([], n) => told(format!("{n} downloads were stopped"), format!("They ended without a finished file. {rest}{asked}")),
            (all, 0) => told(format!("{} downloads are done", all.len()), format!("{}. {rest}{asked}", list(&short(all)))),
            (all, n) => told(
                format!("{} is done, {n} {} stopped", if all.len() == 1 { all[0].clone() } else { format!("{} downloads", all.len()) }, if n == 1 { "was" } else { "were" }),
                format!("{rest}{asked}"),
            ),
        })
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

/// Whether the app's last window is gone (or its one window).
fn closed(pc: &mut dyn Pc, exe: &str, hwnd: Option<i64>, gone: &mut u8) -> bool {
    let there = pc.windows().iter().any(|w| match hwnd {
        Some(h) => w.hwnd == h,
        None => same_exe(&w.exe, exe),
    });
    held(gone, !there)
}

/// The endings of a file that is still coming in.
const HALF: &[&str] = &[".crdownload", ".part", ".partial", ".opdownload", ".download"];

/// Whether a file name is a half-finished download's.
pub fn is_half(file: &str) -> bool {
    let f = file.to_lowercase();
    HALF.iter().any(|h| f.ends_with(h) && f.len() > h.len())
}

/// The name a half-finished file is going to have, where it says: "tool.zip.crdownload" is tool.zip,
/// "Unconfirmed 5821.crdownload" doesn't say. Firefox puts eight letters in the middle.
pub fn whole_name(file: &str) -> Option<String> {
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
    pub next_id: u64,
    pub items: Vec<Wait>,
}

impl Waits {
    /// Adds one, or says why not. Gives back its id.
    pub fn add(&mut self, what: For, aloud: bool, now: i64) -> Result<u64, String> {
        if let Some(w) = self.items.iter_mut().find(|w| w.what.same(&what)) {
            // Asked again: from now on, and in the way it was asked now.
            (w.what, w.asked_at, w.aloud) = (what, now, aloud);
            return Ok(w.id);
        }
        if self.items.len() >= MOST {
            return Err(format!("Lens is waiting for {MOST} things already. Remove one in Lens Timer first."));
        }
        self.next_id += 1;
        self.items.push(Wait { id: self.next_id, asked_at: now, aloud, what });
        Ok(self.next_id)
    }

    /// The ones a person means by "stop waiting for …", or all of them.
    pub fn meant(&self, by: &str) -> Vec<u64> {
        let said = by.trim().to_lowercase();
        let said = ["the ", "my ", "that ", "this "].iter().find_map(|p| said.strip_prefix(p)).unwrap_or(&said).to_string();
        let all = matches!(said.as_str(), "" | "it" | "all" | "everything" | "anything" | "me");
        self.items.iter().filter(|w| all || w.what.goes_by(&said)).map(|w| w.id).collect()
    }

    pub fn labels(&self) -> Vec<String> {
        self.items.iter().map(|w| w.what.label()).collect()
    }

    /// "Lens is waiting for Blender to close and the battery to be full."
    pub fn words(&self) -> String {
        if self.items.is_empty() {
            return "Lens isn't waiting for anything. Say \"tell me when the download is done\" and it will.".into();
        }
        format!("Lens is waiting for {}.", list(&self.labels()))
    }

    /// Takes the ones from another sign-in to Windows off the list. Gives back what to say about it.
    pub fn new_session(&mut self, session: &str) -> Option<Told> {
        if self.session == session {
            return None;
        }
        self.session = session.to_string();
        let left = std::mem::take(&mut self.items);
        if left.is_empty() {
            return None;
        }
        let was: Vec<String> = left.iter().map(|w| w.what.label()).collect();
        Some(told("Lens stopped waiting", format!("Windows was started again, so this is over: {}.", list(&short(&was)))))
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
            _ => &[],
        };
        kinds.contains(&said) || names_app(said, &self.label())
    }
}

/// One look at everything. Gives back what there is to say, and leaves out what is over. `ms` is how
/// long ago the last look was.
pub fn look(items: &mut Vec<Wait>, pc: &mut dyn Pc, now: i64, ms: i64) -> Vec<(Wait, Told)> {
    let mut say = Vec::new();
    items.retain_mut(|w| {
        let asked = format!("You asked {}.", ago(now - w.asked_at));
        match w.what.look(pc, now, ms, &asked) {
            Look::Nothing => true,
            Look::News(t) => {
                say.push((w.clone(), t));
                true
            }
            Look::Over(t) => {
                say.push((w.clone(), t));
                false
            }
        }
    });
    say
}

#[cfg(test)]
mod tests;
