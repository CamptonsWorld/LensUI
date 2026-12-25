//! Fast PC control: seeing and using the controls inside other apps, for Lens Magic and for AI
//! apps over MCP (docs/plans/fast-pc-control.md).
//!
//! * `model`: one look at a window as numbered controls, what changed, finding a control by name.
//! * `risk`: what a step may do: run, wait for a card, or never.
//! * `keys`: the key presses an AI may ask for.
//! * `instant`: "click Save" as steps, with no model.
//! * `win`: UI Automation, input and pictures on Windows.
//!
//! This file reads the arguments, works out what a call needs before anything happens
//! ([`needs`]), and keeps the last looks so a card can say what a number stands for.
//! Permissions, cards and Stop are Lens Control's (`control::lens`).

pub mod clicks;
pub mod instant;
pub mod keys;
pub mod model;
pub mod pointing;
pub mod risk;
pub mod show;
pub mod showing;
pub mod watch;
#[cfg(windows)]
pub mod win;

use crate::control::grants::MemoryPolicy;
use crate::control::{Capability, Risk};
use model::{Elem, View, Win};
use risk::Risk as StepRisk;
use serde_json::{json, Map, Value};
use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Whether this build of Lens offers fast PC control at all. It is built but hidden until Pause
/// agents and Undo work with it and it has passed a try on a real PC (docs/plans/fast-pc-control.md,
/// "Release gate"): the two tools aren't listed and are refused, the permission isn't shown, and no
/// prompt mentions them. Build with `LENS_PC_CONTROL=1` to turn it on. To ship it, make this default
/// to on, and `PC_CONTROL_ON` in src/features.ts.
pub fn available() -> bool {
    matches!(option_env!("LENS_PC_CONTROL"), Some("1"))
}

/// What a caller hears when it asks for this in a build that hides it.
pub const HIDDEN: &str = "Using other apps isn't in this version of Lens yet.";

/// True for the tools here (`lens_pc_look`, `lens_pc_do`, `lens_pc_show`).
pub fn is_tool(name: &str) -> bool {
    name.starts_with("lens_pc_")
}

pub const MAX_STEPS: usize = 20;
/// Longest one wait step may take.
pub const WAIT_MAX_MS: u64 = 5_000;
/// Longest a whole batch may take; what's left is reported as not done.
pub const BATCH_MAX: Duration = Duration::from_secs(20);
/// Looks kept for numbers and pictures, and for how long.
const VIEWS_KEPT: usize = 12;
const VIEW_TTL: Duration = Duration::from_secs(600);
/// Characters of a window read aloud at a time.
pub const READ_MAX: usize = 2_400;
/// The seconds that an AI may ask Lens to wait for the person to do a step it shows.
pub const SHOW_WAIT: std::ops::RangeInclusive<u64> = 5..=180;
/// The wide side of a picture, at most.
pub const PICTURE_MAX_W: u32 = 1280;

#[derive(Debug, Clone, PartialEq)]
pub enum On {
    Number(u32),
    Name(String),
    /// The second of that name, or the last (-1), where a window has several.
    Nth(String, i32),
    Spot(i32, i32),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Press {
    Left,
    Right,
    Double,
    /// A tick box or a switch that has to be on, or off, afterwards. One that is so already is left alone.
    Set(bool),
}

#[derive(Debug, Clone, PartialEq)]
pub enum Step {
    Click { on: On, press: Press },
    Type { on: Option<On>, text: String, replace: bool },
    Key(keys::Chord),
    /// Wheel notches; down is positive.
    Scroll { on: Option<On>, by: i32 },
    Wait { ms: u64, name: Option<String> },
}

#[derive(Debug, Clone, PartialEq)]
pub enum Target {
    View(String),
    /// A window id, or an app's name. None: the app in front (looking only).
    Window(Option<String>),
}

#[derive(Debug, Clone, PartialEq)]
pub enum PcCall {
    Look { window: Option<String>, find: Option<String>, picture: bool, since: Option<String> },
    Do { target: Target, steps: Vec<Step>, look: bool },
    /// Rings one control for the person, with what to do there, and waits until they have. `wait`: for how many seconds.
    Show { target: Target, on: On, say: Option<String>, wait: Option<u64> },
}

// ------------------------------------------------------------------------------------- arguments

fn s(m: &Map<String, Value>, k: &str, max: usize) -> Option<String> {
    m.get(k).and_then(Value::as_str).map(|v| crate::win_mcp::clean_text(v, max)).filter(|v| !v.is_empty())
}

fn window(m: &Map<String, Value>) -> Option<String> {
    m.get("window").and_then(Value::as_i64).map(|n| n.to_string()).or_else(|| s(m, "window", 80))
}

fn on(m: &Map<String, Value>) -> Result<Option<On>, String> {
    let at = |k: &str| m.get(k).and_then(Value::as_i64).and_then(|n| i32::try_from(n).ok());
    match (m.get("on"), at("x"), at("y")) {
        (Some(Value::Number(n)), _, _) => match n.as_u64().filter(|n| (1..1_000_000).contains(n)) {
            Some(n) => Ok(Some(On::Number(n as u32))),
            None => Err("on must be a control's number from the last look, or its name".into()),
        },
        (Some(Value::String(t)), _, _) if !t.trim().is_empty() => {
            // "7" and "#7" are numbers: a control called 7 is reached as "=7".
            let t = t.trim();
            let name = || crate::win_mcp::clean_text(t.strip_prefix('=').unwrap_or(t), 200);
            Ok(Some(match (t.trim_start_matches('#').parse::<u32>(), at("nth")) {
                (Ok(n), _) if n > 0 => On::Number(n),
                (_, Some(nth)) if nth != 0 => On::Nth(name(), nth),
                _ => On::Name(name()),
            }))
        }
        (None | Some(Value::Null), Some(x), Some(y)) => Ok(Some(On::Spot(x, y))),
        (None | Some(Value::Null), None, None) => Ok(None),
        _ => Err("Say where: on (a number or a name), or x and y in the picture".into()),
    }
}

fn step(v: &Value) -> Result<Step, String> {
    let m = v.as_object().ok_or("each step is an object such as {\"do\": \"click\", \"on\": 7}")?;
    let where_ = on(m)?;
    match m.get("do").and_then(Value::as_str) {
        Some("click") => Ok(Step::Click {
            on: where_.ok_or("click needs on (a number or a name), or x and y")?,
            press: match (s(m, "button", 10).as_deref(), m.get("set").and_then(Value::as_bool)) {
                (None | Some("left"), Some(set)) => Press::Set(set),
                (None | Some("left"), None) => Press::Left,
                (Some("right"), _) => Press::Right,
                (Some("double"), _) => Press::Double,
                _ => return Err("button must be left, right or double".into()),
            },
        }),
        Some("type") => {
            let text: String = m.get("text").and_then(Value::as_str).unwrap_or("").replace("\r\n", "\n");
            let replace = m.get("replace").and_then(Value::as_bool).unwrap_or(false);
            if (text.is_empty() && !replace) || text.chars().count() > 5_000 {
                return Err("type needs text, up to 5,000 characters".into());
            }
            Ok(Step::Type { on: where_, text, replace })
        }
        Some("key") => Ok(Step::Key(keys::parse(m.get("keys").and_then(Value::as_str).unwrap_or(""))?)),
        Some("scroll") => match m.get("by").and_then(Value::as_i64) {
            Some(by) if by != 0 && (-50..=50).contains(&by) => Ok(Step::Scroll { on: where_, by: by as i32 }),
            _ => Err("scroll needs by, wheel steps from -50 (up) to 50 (down)".into()),
        },
        Some("wait") => {
            let name = s(m, "for", 200);
            let ms = m.get("ms").and_then(Value::as_u64).unwrap_or(if name.is_some() { 3_000 } else { 300 });
            Ok(Step::Wait { ms: ms.min(WAIT_MAX_MS), name })
        }
        _ => Err("do must be click, type, key, scroll or wait".into()),
    }
}

pub fn parse(tool: &str, m: &Map<String, Value>) -> Result<PcCall, String> {
    match tool {
        "lens_pc_look" => Ok(PcCall::Look {
            window: window(m),
            find: s(m, "find", 120),
            picture: m.get("picture").and_then(Value::as_bool).unwrap_or(false),
            since: s(m, "since", 20),
        }),
        "lens_pc_do" => {
            let target = match (s(m, "view", 20), window(m)) {
                (Some(v), _) => Target::View(v),
                (None, Some(w)) => Target::Window(Some(w)),
                _ => return Err("Say where: view (from lens_pc_look) or window (an id or an app's name)".into()),
            };
            let list = m.get("steps").and_then(Value::as_array).filter(|a| (1..=MAX_STEPS).contains(&a.len())).ok_or("steps must be a list of 1 to 20 steps")?;
            let steps = list.iter().enumerate().map(|(i, v)| step(v).map_err(|e| format!("Step {}: {e}", i + 1))).collect::<Result<Vec<_>, _>>()?;
            Ok(PcCall::Do { target, steps, look: m.get("look").and_then(Value::as_bool).unwrap_or(true) })
        }
        "lens_pc_show" => Ok(PcCall::Show {
            // Nothing is pressed, so the app in front will do when they don't say which.
            target: s(m, "view", 20).map_or_else(|| Target::Window(window(m)), Target::View),
            on: on(m)?.filter(|o| !matches!(o, On::Spot(..))).ok_or("Say what to show: on, a control's number from lens_pc_look or its name")?,
            say: s(m, "say", show::SAY_MAX),
            wait: m.get("wait").and_then(Value::as_u64).map(|s| s.clamp(*SHOW_WAIT.start(), *SHOW_WAIT.end())),
        }),
        _ => Err("Unknown tool.".into()),
    }
}

pub fn schema(tool: &str) -> (Value, &'static [&'static str]) {
    let window = json!({ "type": ["integer", "string"], "description": "A window id from lens_windows, or an app's name such as \"notepad\"." });
    if tool == "lens_pc_look" {
        return (
            json!({
                "window": window,
                "find": { "type": "string", "maxLength": 120, "description": "Only show lines that hold one of these words." },
                "picture": { "type": "boolean", "description": "Add a picture of the window. Only when names aren't enough: it's slower to read." },
                "since": { "type": "string", "maxLength": 20, "description": "A view you have. The answer then says only what changed." }
            }),
            &[],
        );
    }
    if tool == "lens_pc_show" {
        return (
            json!({
                "view": { "type": "string", "maxLength": 20, "description": "The view your number comes from." },
                "window": window,
                "on": { "type": ["integer", "string"], "description": "The control's number, or its name." },
                "say": { "type": "string", "maxLength": show::SAY_MAX, "description": "What the user should do there, in one short sentence: \"Press Insert, at the top.\"" },
                "wait": { "type": "integer", "minimum": SHOW_WAIT.start(), "maximum": SHOW_WAIT.end(), "description": "Seconds to wait for them (default 45)." }
            }),
            &["on"],
        );
    }
    (
        json!({
            "view": { "type": "string", "maxLength": 20, "description": "The view your numbers come from." },
            "window": window,
            "steps": { "type": "array", "minItems": 1, "maxItems": MAX_STEPS, "items": {
                "type": "object",
                "properties": {
                    "do": { "type": "string", "enum": ["click", "type", "key", "scroll", "wait"] },
                    "on": { "type": ["integer", "string"], "description": "The control's number, or its name." },
                    "x": { "type": "integer", "description": "A spot in the picture, across." },
                    "y": { "type": "integer", "description": "A spot in the picture, down." },
                    "button": { "type": "string", "enum": ["left", "right", "double"] },
                    "set": { "type": "boolean", "description": "For a tick box or switch: click it only if it isn't on (true) or off (false) yet." },
                    "text": { "type": "string", "maxLength": 5000 },
                    "replace": { "type": "boolean", "description": "Clear the field first." },
                    "keys": { "type": "string", "maxLength": 40, "description": "Such as enter, tab, esc or ctrl+s." },
                    "by": { "type": "integer", "minimum": -50, "maximum": 50, "description": "Wheel steps; down is positive." },
                    "for": { "type": "string", "maxLength": 200, "description": "Wait until a control or text with this name shows." },
                    "ms": { "type": "integer", "minimum": 0, "maximum": WAIT_MAX_MS }
                },
                "required": ["do"],
                "additionalProperties": false
            } },
            "look": { "type": "boolean", "description": "Answer with what changed (default true)." }
        }),
        &["steps"],
    )
}

// ----------------------------------------------------------------------------------- the last looks

static VIEWS: Mutex<VecDeque<(Instant, Arc<View>)>> = Mutex::new(VecDeque::new());

fn views() -> std::sync::MutexGuard<'static, VecDeque<(Instant, Arc<View>)>> {
    let mut v = VIEWS.lock().unwrap_or_else(|e| e.into_inner());
    v.retain(|(t, _)| t.elapsed() < VIEW_TTL);
    v
}

#[cfg_attr(not(windows), allow(dead_code))] // filled by the Windows engine and tests
pub fn keep_view(v: Arc<View>) {
    let mut q = views();
    q.retain(|(_, x)| x.id != v.id);
    q.push_back((Instant::now(), v));
    while q.len() > VIEWS_KEPT {
        q.pop_front();
    }
}

pub fn view(id: &str) -> Option<Arc<View>> {
    views().iter().find(|(_, v)| v.id == id).map(|(_, v)| v.clone())
}

pub const VIEW_GONE: &str = "That view is too old or never was. Call lens_pc_look again.";

// ------------------------------------------------------------------------- what a call needs, up front

/// The app's name for a person: "Notepad" for "notepad.exe".
pub fn app_name(exe: &str) -> String {
    let n = exe.trim_end_matches(".exe");
    let known = match n {
        "msedge" => "Edge",
        "winword" => "Word",
        "powerpnt" => "PowerPoint",
        "code" => "VS Code",
        "explorer" => "File Explorer",
        "systemsettings" => "Windows Settings",
        "windowsterminal" => "Terminal",
        "powershell" | "pwsh" => "PowerShell",
        "cmd" => "Command Prompt",
        "taskmgr" => "Task Manager",
        "mspaint" => "Paint",
        "olk" => "Outlook",
        "ms-teams" => "Teams",
        "devenv" => "Visual Studio",
        "obs64" => "OBS",
        "vlc" => "VLC",
        "afterfx" => "After Effects",
        "resolve" => "DaVinci Resolve",
        "3dsmax" => "3ds Max",
        "unrealeditor" => "Unreal Editor",
        // Apps from the Store have a file with another name than the one people see.
        "calculatorapp" | "calc" => "Calculator",
        "snippingtool" => "Snipping Tool",
        "photos" | "microsoft.photos" => "Photos",
        "windowscamera" => "Camera",
        "time" => "Clock",
        "microsoft.media.player" => "Media Player",
        "microsoft.notes" => "Sticky Notes",
        "winstore.app" => "Microsoft Store",
        "hxoutlook" => "Mail",
        "hxcalendarappimm" => "Calendar",
        "whatsapp.root" => "WhatsApp",
        _ => "",
    };
    if !known.is_empty() {
        return known.into();
    }
    let mut c = n.chars();
    c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

/// The control a step names, as far as the last look can tell.
fn known<'a>(v: Option<&'a View>, on: &On, to_type: bool) -> Option<&'a Elem> {
    let v = v?;
    match on {
        On::Number(n) => v.elems.iter().find(|e| e.id == *n),
        On::Name(n) => model::find(&v.elems, n, to_type).ok(),
        On::Nth(n, nth) => model::nth(&v.elems, n, *nth, to_type).ok(),
        On::Spot(x, y) => model::spot(v, *x, *y).ok().and_then(|(x, y)| model::at(&v.elems, x, y)),
    }
}

fn on_words(v: Option<&View>, on: &On) -> String {
    match (known(v, on, false), on) {
        (_, On::Nth(n, nth)) => format!("the {} \"{}\"", nth_word(*nth), crate::win_mcp::clean_text(n, 60)),
        (Some(e), _) if !e.name.trim().is_empty() => format!("\"{}\"", crate::win_mcp::clean_text(&e.name, 60)),
        (Some(e), _) => format!("a {} with no name", e.kind),
        (None, On::Name(n)) => format!("\"{}\"", crate::win_mcp::clean_text(n, 60)),
        (None, On::Number(n)) => format!("control {n}"),
        (None, On::Spot(..)) => "a spot in the window".into(),
    }
}

/// What is typed, with the spaces at its ends: they are typed too.
fn typed_words(text: &str) -> String {
    text.chars().filter(|c| !c.is_control()).take(120).collect()
}

/// Which one of several, in a sentence. `instant` reads it back.
pub(crate) const NTH: [&str; 10] = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];

/// "second", "12th", and "last" for -1.
pub(crate) fn nth_word(nth: i32) -> String {
    match nth {
        i32::MIN..=-1 => "last".into(),
        1..=10 => NTH[nth as usize - 1].into(),
        n => format!("{n}{}", match (n % 10, n % 100) { (1, h) if h != 11 => "st", (2, h) if h != 12 => "nd", (3, h) if h != 13 => "rd", _ => "th" }),
    }
}

/// One step in plain words, for the card. Typed text shows, so the person sees what goes in.
pub fn step_words(st: &Step, v: Option<&View>) -> String {
    match st {
        Step::Click { on, press } => format!(
            "{} {}",
            match press {
                Press::Left => "Click",
                Press::Right => "Right-click",
                Press::Double => "Double-click",
                Press::Set(true) => "Turn on",
                Press::Set(false) => "Turn off",
            },
            on_words(v, on)
        ),
        Step::Type { on: Some(on), text, replace: true } if text.is_empty() => format!("Clear {}", on_words(v, on)),
        Step::Type { on: Some(on), text, replace: true } => format!("Fill in {} with \"{}\"", on_words(v, on), typed_words(text)),
        Step::Type { on, text, .. } => {
            let into = on.as_ref().map(|o| format!(" into {}", on_words(v, o))).unwrap_or_default();
            if text.is_empty() {
                format!("Clear the text{into}")
            } else {
                format!("Type \"{}\"{into}", typed_words(text))
            }
        }
        Step::Key(c) => format!("Press {}", c.words()),
        Step::Scroll { by, .. } => format!("Scroll {}", if *by > 0 { "down" } else { "up" }),
        Step::Wait { name: Some(n), .. } => format!("Wait for \"{}\"", crate::win_mcp::clean_text(n, 60)),
        Step::Wait { .. } => "Wait a moment".into(),
    }
}

/// What each step may do, worked out from the last look. The engine works it out again from the
/// live window and stops where a step turns out riskier than this ([`exceeds`]).
pub fn plan(steps: &[Step], exe: &str, v: Option<&View>) -> Vec<StepRisk> {
    let mut field: Option<String> = v.and_then(|v| v.elems.iter().find(|e| e.focused && model::editable(e))).map(|e| e.name.clone());
    steps
        .iter()
        .map(|st| match st {
            Step::Click { on, press } => {
                let e = known(v, on, false);
                field = e.filter(|e| model::editable(e)).map(|e| e.name.clone());
                match (e, on) {
                    (Some(e), _) => risk::click(e, exe, *press == Press::Double),
                    (None, On::Name(n) | On::Nth(n, _)) => risk::named(n),
                    _ => StepRisk::Free,
                }
            }
            Step::Type { on, text, .. } => {
                if let Some(o) = on {
                    field = match (known(v, o, true), o) {
                        (Some(e), _) if e.password => return StepRisk::Never("Lens never uses password fields.".into()),
                        (Some(e), _) => Some(e.name.clone()),
                        (None, On::Name(n) | On::Nth(n, _)) => Some(n.clone()),
                        _ => None,
                    };
                }
                risk::text(text, exe, field.as_deref())
            }
            Step::Key(c) => risk::key(c, exe, field.as_deref()),
            Step::Scroll { .. } | Step::Wait { .. } => StepRisk::Free,
        })
        .collect()
}

/// A live step needs more than its plan showed.
pub fn exceeds(live: &StepRisk, planned: &StepRisk) -> Option<String> {
    match live {
        StepRisk::Never(why) => Some(why.clone()),
        StepRisk::Ask(what) if planned.rank() < 1 => {
            Some(format!("{what} needs the person's OK, and this plan didn't show it. Look again, then send that step on its own by its number."))
        }
        _ => None,
    }
}

/// "1 step", "4 steps".
fn steps_n(n: usize) -> String {
    if n == 1 {
        "1 step".into()
    } else {
        format!("{n} steps")
    }
}

pub struct Needs {
    pub risk: Risk,
    pub summary: String,
    pub question: String,
    pub details: Vec<Value>,
    pub similar: Option<Value>,
}

pub fn needs(call: &PcCall, win: &Win, v: Option<&View>) -> Needs {
    let app = app_name(&win.exe);
    let similar = Some(json!({ "capability": Capability::UseApps.id(), "site": win.exe, "label": format!("see and use {app}") }));
    let mut details = vec![json!({ "label": "App", "value": app }), json!({ "label": "Window", "value": crate::win_mcp::clean_text(&win.title, 80) })];
    match call {
        PcCall::Look { picture, .. } => {
            let summary = format!("{} {app}", if *picture { "Read and take a picture of" } else { "Read" });
            Needs { risk: Risk::Low, question: format!("{summary}?"), summary, details, similar }
        }
        PcCall::Show { on, say, .. } => {
            details.push(json!({ "label": "Show", "value": on_words(v, on) }));
            if let Some(say) = say {
                details.push(json!({ "label": "It says", "value": say }));
            }
            // For the log too, so it doesn't name the control.
            let summary = format!("Show you something in {app}");
            Needs { risk: Risk::Low, question: format!("Show you {} in {app}?", on_words(v, on)), summary, details, similar }
        }
        PcCall::Do { steps, .. } => {
            let risks = plan(steps, &win.exe, v);
            for (i, st) in steps.iter().enumerate().take(8) {
                details.push(json!({ "label": format!("{}", i + 1), "value": step_words(st, v) }));
            }
            if steps.len() > 8 {
                details.push(json!({ "label": "And", "value": if steps.len() == 9 { "1 more step".to_string() } else { format!("{} more steps", steps.len() - 8) } }));
            }
            // A risky step past the eighth still shows.
            for (i, r) in risks.iter().enumerate().skip(8) {
                if r.rank() > 0 {
                    details.push(json!({ "label": format!("{}", i + 1), "value": step_words(&steps[i], v) }));
                }
            }
            let blocked = risks.iter().find_map(|r| match r {
                StepRisk::Never(w) => Some(w.clone()),
                _ => None,
            });
            if let Some(w) = &blocked {
                details.push(json!({ "label": "Why not", "value": w }));
            }
            let asks: Vec<&String> = risks
                .iter()
                .filter_map(|r| match r {
                    StepRisk::Ask(w) => Some(w),
                    _ => None,
                })
                .collect();
            let confirm = !asks.is_empty() || risk::careful(&win.exe);
            let question = match (asks.as_slice(), steps.as_slice()) {
                ([one], _) => format!("{one} in {app}?"),
                (_, [one]) => format!("{} in {app}?", step_words(one, v)),
                _ => format!("Do {} steps in {app}?", steps.len()),
            };
            // For the log and the banner: what kind of steps, never what is typed or what a control is
            // called (that can be a mail's subject). The card's question and lines say those.
            let summary = match steps.as_slice() {
                [Step::Click { .. }] => format!("Click in {app}"),
                [Step::Type { .. }] => format!("Type in {app}"),
                [Step::Key(_)] => format!("Press a key in {app}"),
                [Step::Scroll { .. }] => format!("Scroll in {app}"),
                [Step::Wait { .. }] => format!("Wait in {app}"),
                _ => format!("Do {} steps in {app}", steps.len()),
            };
            Needs {
                risk: if blocked.is_some() {
                    Risk::Blocked
                } else if confirm {
                    Risk::Confirm
                } else {
                    Risk::Low
                },
                similar: similar.filter(|_| blocked.is_none() && !confirm),
                summary,
                question,
                details,
            }
        }
    }
}

/// "The app in front" and "notepad" as the window they mean now, so the window a person sees on a
/// card is the one that is used, whatever is in front by the time they answer.
pub fn settle(tool: &str, mut args: Value) -> Value {
    if !is_tool(tool) {
        return args;
    }
    if args.is_null() {
        args = json!({});
    }
    let Some(Ok(call)) = args.as_object().map(|m| parse(tool, m)) else { return args };
    let open = matches!(call, PcCall::Look { .. } | PcCall::Do { target: Target::Window(_), .. } | PcCall::Show { target: Target::Window(_), .. });
    if let (true, Ok(w)) = (open, target(&call)) {
        args["window"] = json!(w.hwnd);
    }
    args
}

/// Whether an app of this name has a window open, by its name only (never a title, which a page can
/// set). An app Lens stays out of counts as open, so the person hears why.
pub fn is_open(app: &str) -> bool {
    !matches!(target(&PcCall::Do { target: Target::Window(Some(app.into())), steps: Vec::new(), look: false }), Err(e) if e.starts_with(NOT_OPEN) || cfg!(not(windows)))
}

/// How long a step waits for what the one before it opens. A big app takes its time over a dialog.
const PATIENCE: std::time::Duration = std::time::Duration::from_secs(8);

/// Between two windows there is none in front for a moment, no longer than this.
const NONE_FOR: std::time::Duration = std::time::Duration::from_secs(2);

/// Waits until the window has what `there` looks for, but no longer than an app usually takes. A window that comes
/// meanwhile is looked at too.
pub fn wait_for(look: &PcCall, there: impl Fn(&View) -> bool) {
    let started = std::time::Instant::now();
    let mut seen = started;
    while started.elapsed() < PATIENCE && seen.elapsed() < NONE_FOR {
        if let Ok(r) = run(look.clone(), Guard { pages: None, go: Box::new(|| Ok(())) }) {
            seen = std::time::Instant::now();
            if r.view.and_then(|id| view(&id)).is_some_and(|v| there(&v)) {
                return;
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(120));
    }
}

/// Whether a window is of the app a person means by a name ("notepad", "File Explorer").
pub fn is_named(win: &Win, name: &str) -> bool {
    let q = name.trim().to_lowercase();
    win.exe.trim_end_matches(".exe") == q.trim_end_matches(".exe") || app_name(&win.exe).to_lowercase() == q
}

/// What there is to see of an app that was just opened or switched to.
#[derive(Debug, Clone, Copy)]
pub struct Seen {
    /// It was opened, so a window that wasn't there before should come.
    pub opened: bool,
    /// Another window is in front than before.
    pub changed: bool,
    /// The window in front is the app's, by its name.
    pub named: bool,
    /// The app has a window somewhere, by its name. A few are called something else by Windows.
    pub open: bool,
    pub ms: u64,
}

/// Whether the app is in front, so that what comes next can be done in it. Typing waits for this:
/// nothing may land in the app that was there before.
pub fn arrived(s: Seen) -> bool {
    if s.named {
        // Opened again while in front, some apps show no new window.
        return !s.opened || s.changed || s.ms >= 1200;
    }
    !s.open && (s.changed || (!s.opened && s.ms >= 400))
}

/// How the engine says that no window fits an app's name.
pub const NOT_OPEN: &str = "No open window for";

/// The call in words without looking at the desktop (logs, before anything is known).
pub fn describe(call: &PcCall) -> String {
    match call {
        PcCall::Look { window: Some(w), .. } => format!("Read the window {}", crate::win_mcp::clean_text(w, 40)),
        PcCall::Look { .. } => "Read the app in front".into(),
        PcCall::Do { target, steps, .. } => format!("Do {} in {}", steps_n(steps.len()), target_words(target, "an app")),
        PcCall::Show { target, .. } => format!("Show you something in {}", target_words(target, "the app in front")),
    }
}

/// The app a call names, or `none`.
fn target_words(target: &Target, none: &str) -> String {
    let named = match target {
        Target::View(id) => view(id).map(|v| app_name(&v.win.exe)),
        Target::Window(w) => w.clone(),
    };
    named.map_or_else(|| none.to_string(), |n| crate::win_mcp::clean_text(&n, 40))
}

/// Where the call acts first, for the ring on screen: (window, place).
pub fn place(call: &PcCall) -> Option<[i32; 4]> {
    let PcCall::Do { target: Target::View(id), steps, .. } = call else { return None };
    let v = view(id)?;
    let first = steps.iter().find_map(|s| match s {
        Step::Click { on, .. } => known(Some(&v), on, false),
        Step::Type { on: Some(on), .. } => known(Some(&v), on, true),
        _ => None,
    });
    Some(first.map(|e| e.rect).unwrap_or(v.win.rect))
}

// ------------------------------------------------------------------------------------------ running

/// What the engine must respect while it runs, besides the plan.
pub struct Guard {
    /// The person's rules for pages an outside app may see; None for Lens's own assistant.
    pub pages: Option<MemoryPolicy>,
    /// Err, with what to say, once the person pressed Stop. Asked before every step, inside waits
    /// and between typed chunks.
    pub go: Box<dyn Fn() -> Result<(), String> + Send>,
}

impl Guard {
    /// The page in a browser's address bar: may it be read, and may it be acted on.
    pub fn page(&self, url: Option<&str>, title: &str, acting: bool) -> Result<(), String> {
        if let Some(p) = &self.pages {
            if let Some(u) = url {
                p.may_share(u, None)?;
            } else if p.exclude_banks && crate::control::grants::is_bank_site(&title.to_lowercase().replace(' ', "")) {
                return Err("Lens doesn't share banking or payment pages with AI apps.".into());
            }
        }
        match url.and_then(crate::control::browser::sensitive_page) {
            Some(why) if acting => Err(why.into()),
            _ => Ok(()),
        }
    }
}

/// Address-bar text as an address ("example.com/login" gets its https://, this PC's own pages http://).
pub fn as_url(text: &str) -> Option<String> {
    let t = text.trim();
    if t.is_empty() || t.contains(char::is_whitespace) || !(t.contains('.') || t.contains("://") || t.starts_with("localhost")) {
        return None;
    }
    let scheme = if t.starts_with("localhost") || t.starts_with("127.") { "http" } else { "https" };
    Some(if t.contains("://") { t.to_string() } else { format!("{scheme}://{t}") })
}

#[derive(Debug, Clone, Default)]
pub struct Reply {
    pub text: String,
    /// JPEG bytes.
    pub picture: Option<Vec<u8>>,
    pub view: Option<String>,
    pub url: Option<String>,
    /// Steps done; None for a look.
    pub done: Option<usize>,
    pub ms: u64,
    /// What each step that acted can be taken back with; None for a look or when nothing acted.
    pub undo: Option<Undo>,
}

/// How a batch can be taken back. The old text itself stays with the engine, in memory only: this
/// part may be written to a journal, so it never says what was typed or what a control is called.
#[derive(Debug, Clone, PartialEq)]
pub struct Undo {
    pub id: String,
    /// One per step that acted: what kind of step, and whether it can go back.
    pub steps: Vec<(&'static str, bool)>,
}

/// How long a window may stay as it was before "nothing changed" is the answer. An app can take a
/// moment to show what a press did.
const QUIET: Duration = Duration::from_millis(220);

/// Whether a window has settled after a press: two reads agree, and it either shows a change or had
/// long enough to.
fn settled(agree: bool, changed: bool, waited: Duration) -> bool {
    agree && (changed || waited >= QUIET)
}

/// How undoing a batch went, with why the rest stayed. `steps` is every step that acted, newest
/// first. An error means nothing went back.
fn undone_words(steps: &[(&'static str, Result<(), String>)]) -> Result<String, String> {
    let ok = steps.iter().filter(|(_, r)| r.is_ok()).count();
    let mut out = match (ok, steps.len()) {
        (0, _) => "Nothing was undone.".to_string(),
        (1, 1) => "Undid the step in that app.".to_string(),
        (n, of) if n == of => format!("Undid all {of} steps in that app."),
        (n, of) => format!("Undid part of it: {n} of {of} steps."),
    };
    let mut said: Vec<String> = Vec::new();
    for (kind, r) in steps {
        if let Err(why) = r {
            let line = format!(" {kind}: {why}");
            if !said.contains(&line) {
                out.push_str(&line);
                said.push(line);
            }
        }
    }
    if ok == 0 {
        Err(out)
    } else {
        Ok(out)
    }
}

/// What the undo list calls a batch's own undo ([`crate::control::undo::Foreign`]).
pub const UNDO_KIND: &str = "pc";

/// Takes back what a batch changed, where that is possible: text Lens set in a field and tick
/// boxes, and only while they still hold what Lens put there. The undo list keeps the
/// id (`control/undo.rs`).
pub fn undo(id: &str) -> Result<String, String> {
    #[cfg(windows)]
    return win::undo(id);
    #[cfg(not(windows))]
    Err(format!("{id} is too old to undo."))
}

#[cfg(windows)]
pub fn target(call: &PcCall) -> Result<Win, String> {
    win::target(call)
}

#[cfg(windows)]
pub fn run(call: PcCall, guard: Guard) -> Result<Reply, String> {
    win::run(call, guard)
}

/// The app window in front, whichever it is: only to tell that another one came.
#[cfg(windows)]
pub fn front() -> Option<Win> {
    win::front()
}

static ACTING: AtomicUsize = AtomicUsize::new(0);

/// Whether steps are being done in an app right now, pauses between them included.
pub fn acting() -> bool {
    ACTING.load(Ordering::Relaxed) > 0
}

/// Counts as acting for as long as it is held, however the steps end.
pub struct Acting(());

impl Acting {
    pub fn start() -> Acting {
        ACTING.fetch_add(1, Ordering::Relaxed);
        Acting(())
    }
}

impl Drop for Acting {
    fn drop(&mut self) {
        ACTING.fetch_sub(1, Ordering::Relaxed);
    }
}

/// Whether some words show in a window now. For waiting until they do ("tell me when it says ready"):
/// it keeps no look, so the control numbers an AI is working with stay good.
#[cfg(windows)]
pub fn shows(window: i64, words: &str) -> Result<bool, String> {
    win::shows(window, words)
}

#[cfg(not(windows))]
pub fn shows(_window: i64, _words: &str) -> Result<bool, String> {
    Err("Using other apps needs Lens on Windows.".into())
}

#[cfg(not(windows))]
pub fn front() -> Option<Win> {
    None
}

#[cfg(not(windows))]
pub fn target(_call: &PcCall) -> Result<Win, String> {
    Err("Using other apps needs Lens on Windows.".into())
}

#[cfg(not(windows))]
pub fn run(_call: PcCall, _guard: Guard) -> Result<Reply, String> {
    Err("Using other apps needs Lens on Windows.".into())
}

#[cfg(test)]
mod tests;
