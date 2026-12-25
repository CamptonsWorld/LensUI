//! What follows once it has happened: "when the download is done, shut down the PC"
//! (docs/plans/tell-me-when.md, "Then do something about it").
//!
//! Only a short list of things can be put off. None of them depends on which window is in front, and
//! each is checked again just before it runs. Whatever has a card of its own shows it when the person
//! asks, and gives a minute's notice when the time comes.

use super::*;
use crate::ai::tools;
use crate::ai::{everyday, several};

/// One thing to do: a tool of Lens's and its arguments.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Call {
    pub tool: String,
    pub args: Value,
}

/// Shows what came of it: the file that was downloaded, or the app's window.
pub const SHOW: &str = "show_it";

/// What Lens does without a card, now or later.
const LATER: &[&str] = &[
    SHOW, "launch_app", "focus_app", "open_site", "open_settings_page", "control_music", "app_volume", "switch_sound", "set_volume", "set_mute", "set_radio", "set_brightness", "set_night_light", "set_color_mode",
    "set_theme_pack", "set_accent", "set_dock_style", "set_wallpaper_scene", "next_wallpaper", "set_calm_mode", "set_focus_mode", "set_dnd", "change_setting", "desktop_icons", "show_taskbar", "switch_workspace",
    "start_timer", "take_screenshot", "desk_buddy",
];
/// What has a card of its own. The card shows when they ask, for the whole sentence.
const ASKS: &[&str] = &["power", "lock_screen", "close_app"];
/// Commands that end in words of the person's own, which can hold anything: "in 10 minutes" too.
pub const OWN_WORDS: &[&str] = &["web_search", "search_files", "create_note", "make_backdrop", "set_alarm", "tell_when"];

/// What Lens says to something it knows and won't do by itself later.
pub const CANT: &str = "Lens can't put that off. Ask it to tell you instead, and do it then.";
const NOT_AGREED: &str = "That one needs your OK when you ask for it.";
const NOT_EVERY_DAY: &str = "Lens asks before it does that, so it can't do it every day by itself. Ask for one day at a time.";
const MOST: usize = 6;

impl Call {
    fn arg(&self, k: &str) -> &str {
        self.args.get(k).and_then(Value::as_str).unwrap_or("")
    }

    /// Whether this can be done later, with nobody there.
    fn can_wait(&self) -> bool {
        let known = LATER.contains(&self.tool.as_str()) || ASKS.contains(&self.tool.as_str());
        // Lens Snip opens a window to draw in. Ending a recording needs nobody.
        let picture = self.tool == "take_screenshot" && self.arg("what") != "stop";
        known && !picture && self.arg("name") != "focused"
    }

    fn describe(&self) -> String {
        match self.tool.as_str() {
            SHOW => "Show it".into(),
            "next_wallpaper" => "Go to the next wallpaper".into(),
            tool @ ("launch_app" | "focus_app" | "close_app") => tools::describe(tool, &json!({ "name": everyday::shown(self.arg("name")) })),
            tool => tools::describe(tool, &self.args),
        }
    }
}

/// Whether one of them has a card of its own.
pub fn asks(calls: &[Call]) -> bool {
    calls.iter().any(|c| ASKS.contains(&c.tool.as_str()))
}

/// Locking the PC takes nothing away, so it needs no notice.
pub fn gives_notice(calls: &[Call]) -> bool {
    calls.iter().any(|c| c.tool != "lock_screen" && ASKS.contains(&c.tool.as_str()))
}

pub fn calls_in(args: &Value) -> Option<Vec<Call>> {
    serde_json::from_value(args.get("do")?.clone()).ok()
}

/// The command whose `name` is an app's, for a tool that has one.
fn about_app(tool: &str) -> Option<&'static str> {
    Some(match tool {
        "launch_app" => "open_app",
        "focus_app" => "switch_app",
        "close_app" => "close_app",
        "app_volume" => "app_volume",
        _ => return None,
    })
}

/// Every app a call names, and the command it is for. `None`: something in it can't be put off.
pub fn names(args: &Value) -> Option<Vec<(&'static str, String)>> {
    let mut out = Vec::new();
    let mut add = |action, name: &Value| out.extend(name.as_str().filter(|n| *n != "focused").map(|n| (action, n.to_string())));
    add("tell_when", &args["when"]["name"]);
    for c in calls_in(args)? {
        if !c.can_wait() {
            return None;
        }
        if let Some(action) = about_app(&c.tool) {
            add(action, &c.args["name"]);
        }
    }
    Some(out)
}

/// Changes the apps' names in a call: Voice puts right the ones it misheard.
pub fn rename(when: &mut Value, calls: &mut Value, better: &mut dyn FnMut(&str) -> Option<String>) {
    let mut fix = |name: &mut Value| {
        if let Some(new) = name.as_str().filter(|n| *n != "focused").and_then(&mut *better) {
            *name = json!(new);
        }
    };
    if when.get("name").is_some() {
        fix(&mut when["name"]);
    }
    for c in calls.as_array_mut().into_iter().flatten() {
        if c["tool"].as_str().is_some_and(|t| about_app(t).is_some()) && c["args"].get("name").is_some() {
            fix(&mut c["args"]["name"]);
        }
    }
}

/// Checks a call to `when_do` or `when_ask`, and gives back its arguments with nothing extra in them.
pub fn validate(tool: &str, m: &Map<String, Value>) -> Result<Value, String> {
    let when = validate_when(m.get("when").and_then(Value::as_object).ok_or("when is missing")?)?;
    let all: Vec<Call> = m.get("do").and_then(|d| serde_json::from_value(d.clone()).ok()).ok_or("do must be a list of steps")?;
    if all.is_empty() || all.len() > MOST {
        return Err(format!("Lens can put off {MOST} things at once."));
    }
    let checked = all.iter().map(check).collect::<Result<Vec<Call>, String>>()?;
    // The card goes by the tool's name, so what needs one can't come in under the other.
    if tool != "when_ask" && asks(&checked) {
        return Err(NOT_AGREED.into());
    }
    if when["what"] == "every" {
        return Err("Lens can do something at a time of day, or remind you every so often.".into());
    }
    // A yes covers one step (AGENTS.md section 5), not one for every evening to come.
    if when.get("days").is_some() && asks(&checked) {
        return Err(NOT_EVERY_DAY.into());
    }
    let shows = matches!(when["what"].as_str(), Some("download" | "done" | "opens" | "says"));
    if !shows && checked.iter().any(|c| c.tool == SHOW) {
        return Err(CANT.into());
    }
    Ok(json!({ "when": when, "do": checked }))
}

fn check(c: &Call) -> Result<Call, String> {
    if !c.can_wait() {
        return Err(CANT.into());
    }
    let args = if c.tool == SHOW { json!({}) } else { tools::validate(&c.tool, &c.args)? };
    Ok(Call { tool: c.tool.clone(), args })
}

/// "shut down the PC", "pause what's playing, then switch to dark mode".
pub fn words(calls: &[Call]) -> String {
    let all: Vec<String> = calls.iter().map(Call::describe).collect();
    let line = several::words(all.iter().map(String::as_str));
    let mut c = line.chars();
    // A name keeps its capital: nothing here starts with one.
    c.next().map_or(String::new(), |f| f.to_lowercase().collect::<String>() + c.as_str())
}

/// `shut down the PC at 11:00 pm`. More than one thing needs a comma, or only the last seems to wait.
pub fn at(will: &str, moment: &str) -> String {
    format!("{will}{} {moment}", if will.contains(", then ") { "," } else { "" })
}

/// What a call comes to: "Shut down the PC when the download is done".
pub fn describe(args: &Value) -> String {
    let line = at(&words(&calls_in(args).unwrap_or_default()), &when_words(&args["when"]));
    let mut c = line.chars();
    c.next().map_or(String::new(), |f| f.to_uppercase().collect::<String>() + c.as_str())
}

/// The minute's notice, and what goes with it.
pub fn notice(calls: &[Call]) -> (String, String) {
    const SAVED: &str = "An app with unsaved work asks you first.";
    let last = calls.iter().rev().find(|c| c.tool != "lock_screen" && ASKS.contains(&c.tool.as_str()));
    let (doing, hint) = match last {
        Some(c) if c.tool == "close_app" => (format!("Closing {}", everyday::shown(c.arg("name"))), "It asks you first if something isn't saved."),
        Some(c) => match c.arg("do") {
            "sleep" => ("Going to sleep".to_string(), "Press Stop to keep the PC on."),
            "restart" => ("Restarting".to_string(), SAVED),
            "signout" => ("Signing out".to_string(), SAVED),
            _ => ("Shutting down".to_string(), SAVED),
        },
        None => ("Locking the PC".to_string(), ""),
    };
    let all = if calls.len() > 1 { format!("Lens will {}. ", words(calls)) } else { String::new() };
    (format!("{doing} in a minute"), format!("{all}{hint}"))
}

/// Whether "stop waiting for …" means what follows: "the shutdown", "spotify".
pub fn goes_by(calls: &[Call], said: &str) -> bool {
    let kind = |c: &Call| match (c.tool.as_str(), c.arg("do")) {
        ("power", "shutdown") => &["shutdown", "shut down", "shutting down"][..],
        ("power", "restart") => &["restart", "reboot"],
        ("power", "sleep") => &["sleep", "going to sleep"],
        ("power", _) => &["sign out", "log out"],
        ("lock_screen", _) => &["lock", "locking"],
        _ => &[],
    };
    calls.iter().any(|c| kind(c).contains(&said) || names_app(said, c.arg("name")) || names_app(said, &c.describe()))
}

/// What Lens says once it is done. `did`: what each step said, in order.
pub fn outcome(w: &Wait, t: &Told, did: &[String], trouble: Option<&str>) -> Told {
    let mut lines: Vec<String> = did.to_vec();
    if let (Some(why), Some(c)) = (trouble, w.then.get(did.len())) {
        lines.push(format!("Lens couldn't {}.", words(std::slice::from_ref(c))));
        lines.push(why.into());
    }
    // At a time of day nothing has happened but this.
    let title = match (t.title.is_empty(), lines.is_empty()) {
        (false, _) | (_, true) => t.title.clone(),
        _ => lines.remove(0).trim_end_matches('.').to_string(),
    };
    lines.extend((!t.body.is_empty()).then(|| t.body.clone()));
    Told { title, body: lines.join(" "), show: t.show.clone() }
}

/// What to say at the next start, for something that ends Windows.
pub fn did(calls: &[Call], what: &str, at: &str) -> Option<Did> {
    let end = calls.iter().find(|c| c.tool == "power").map(|c| c.arg("do"))?;
    let title = match end {
        "shutdown" => format!("Lens shut down the PC at {at}"),
        "restart" => format!("Lens restarted the PC at {at}"),
        "signout" => format!("Lens signed you out at {at}"),
        _ => return None,
    };
    Some(Did { title, body: if what.is_empty() { "You asked it to.".into() } else { format!("{what}. You asked it to.") } })
}

pub mod host {
    //! Doing it, with Lens's own commands.

    use super::*;
    use crate::ai::tools::{lens::LensToolHost, ToolHost as _};
    use crate::presence::{pause::Origin, tool::with_origin};
    use tauri::AppHandle;

    /// One step: what to say, and the id that takes it back when there is one.
    fn step(app: &AppHandle, c: &Call, t: &Told) -> Result<(String, Option<String>), String> {
        let c = check(c)?;
        if c.tool == SHOW {
            return match &t.show {
                Some(Show::File(f)) => watch::tellme_show(f.clone()).map(|_| ("It is picked out in File Explorer.".into(), None)),
                Some(Show::Window(h)) => watch::tellme_front(*h).map(|_| ("Here it is.".into(), None)),
                None => Err("There is nothing to show.".into()),
            };
        }
        // The person asked for exactly this, in their own sentence.
        with_origin(Origin::Person, || LensToolHost { app: app.clone() }.run_undoable(&c.tool, &c.args))
    }

    /// What came of it: what to say, the ids that take it back, and whether all of it worked.
    pub struct Done {
        pub told: Told,
        /// The same without "you asked an hour ago", for saying aloud.
        pub aloud: String,
        pub undo: Vec<String>,
        pub ok: bool,
    }

    /// Does what follows, in order, and stops at the first thing that doesn't work.
    pub fn run(app: &AppHandle, w: &Wait, t: &Told) -> Done {
        let (mut did, mut undo, mut trouble) = (Vec::new(), Vec::new(), None);
        for c in &w.then {
            match step(app, c, t) {
                Ok((said, id)) => {
                    did.push(said);
                    undo.extend(id);
                }
                Err(why) => {
                    trouble = Some(why);
                    break;
                }
            }
        }
        let short = outcome(w, &Told { body: String::new(), ..t.clone() }, &did, trouble.as_deref());
        Done { told: outcome(w, t, &did, trouble.as_deref()), aloud: format!("{}. {}", short.title, short.body), undo, ok: trouble.is_none() }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call(tool: &str, args: Value) -> Call {
        Call { tool: tool.into(), args }
    }

    fn checked(tool: &str, when: Value, calls: Value) -> Result<Value, String> {
        validate(tool, json!({ "when": when, "do": calls }).as_object().unwrap())
    }

    #[test]
    fn only_a_short_list_can_be_put_off() {
        let download = || json!({ "what": "download" });
        let ok = checked("when_do", download(), json!([{ "tool": "control_music", "args": { "do": "pause", "extra": 1 } }])).unwrap();
        assert_eq!(ok, json!({ "when": { "what": "download" }, "do": [{ "tool": "control_music", "args": { "do": "pause" } }] }));
        for (tool, args) in [
            ("lens_pc_do", json!({})),
            ("lens_pc_show", json!({ "on": 1 })),
            ("create_note", json!({ "text": "x" })),
            ("snap_window", json!({ "slot": "left" })),
            ("type_text", json!({ "text": "x" })),
            ("delete_file", json!({ "name": "x" })),
            ("hide_taskbar", json!({})),
            ("web_search", json!({ "query": "x" })),
            ("when_do", json!({})),
            ("take_screenshot", json!({ "what": "any" })),
            ("close_app", json!({ "name": "focused" })),
            ("app_volume", json!({ "name": "focused", "muted": true })),
        ] {
            for asked in ["when_do", "when_ask"] {
                assert_eq!(checked(asked, download(), json!([{ "tool": tool, "args": args }])).unwrap_err(), CANT, "{tool}");
            }
        }
        // Its own rules hold as well.
        assert!(checked("when_ask", download(), json!([{ "tool": "power", "args": { "do": "hibernate" } }])).is_err());
        assert!(checked("when_do", download(), json!([])).is_err());
        assert!(checked("when_do", json!({ "what": "song" }), json!([{ "tool": SHOW, "args": {} }])).is_err());
    }

    #[test]
    fn what_has_a_card_cant_come_in_without_one() {
        let shutdown = json!([{ "tool": "control_music", "args": { "do": "pause" } }, { "tool": "power", "args": { "do": "shutdown" } }]);
        assert_eq!(checked("when_do", json!({ "what": "download" }), shutdown.clone()).unwrap_err(), NOT_AGREED);
        assert!(checked("when_ask", json!({ "what": "download" }), shutdown).is_ok());
        assert_eq!(tools::risk_of("when_ask"), tools::Risk::Confirm);
        assert_eq!(tools::risk_of("when_do"), tools::Risk::Low);
        // Everything on the list that a card guards is on the one that asks, and the other way round.
        for t in LATER.iter().filter(|t| **t != SHOW) {
            assert_eq!(tools::risk_of(t), tools::Risk::Low, "{t}");
        }
        for t in ASKS {
            assert_eq!(tools::risk_of(t), tools::Risk::Confirm, "{t}");
        }
    }

    #[test]
    fn it_reads_as_a_sentence() {
        let power = |todo: &str| call("power", json!({ "do": todo }));
        let pause = call("control_music", json!({ "do": "pause" }));
        assert_eq!(words(&[pause.clone(), power("shutdown")]), "pause what's playing, then shut down the PC");
        assert_eq!(at(&words(&[pause.clone(), power("shutdown")]), "when it is done"), "pause what's playing, then shut down the PC, when it is done");
        assert_eq!(at(&words(&[pause.clone()]), "at 8:00 pm"), "pause what's playing at 8:00 pm");
        assert_eq!(notice(&[power("shutdown")]), ("Shutting down in a minute".into(), "An app with unsaved work asks you first.".into()));
        assert_eq!(notice(&[pause, power("sleep")]), ("Going to sleep in a minute".into(), "Lens will pause what's playing, then put the PC to sleep. Press Stop to keep the PC on.".into()));
        assert_eq!(notice(&[call("close_app", json!({ "name": "spotify" }))]).0, "Closing Spotify in a minute");
        // Nothing on the list starts with a name, so a small letter is right after "Lens will".
        for t in LATER.iter().chain(ASKS) {
            let first = call(t, json!({ "do": "out", "name": "spotify", "to": "on", "setting": "" })).describe();
            assert!(first.starts_with(char::is_uppercase), "{t}: {first}");
        }
    }

    #[test]
    fn the_apps_it_names() {
        let mut when = json!({ "what": "closes", "name": "blenda" });
        let mut calls = json!([{ "tool": "app_volume", "args": { "name": "spot if i", "muted": true } }, { "tool": "switch_sound", "args": { "name": "headphones" } }, { "tool": "launch_app", "args": { "name": "slack" } }]);
        let whole = |when: &Value, calls: &Value| names(&json!({ "when": when, "do": calls }));
        let some = |all: &[(&'static str, &str)]| Some(all.iter().map(|(a, n)| (*a, n.to_string())).collect::<Vec<_>>());
        assert_eq!(whole(&when, &calls), some(&[("tell_when", "blenda"), ("app_volume", "spot if i"), ("open_app", "slack")]));
        rename(&mut when, &mut calls, &mut |n| match n {
            "blenda" => Some("Blender".into()),
            "spot if i" => Some("Spotify".into()),
            _ => None,
        });
        assert_eq!(whole(&when, &calls), some(&[("tell_when", "Blender"), ("app_volume", "Spotify"), ("open_app", "slack")]));
        assert_eq!(whole(&json!({ "what": "download" }), &json!([{ "tool": "power", "args": { "do": "sleep" } }])), some(&[]));
        // The window in front will be another one by then.
        assert_eq!(whole(&json!({ "what": "download" }), &json!([{ "tool": "close_app", "args": { "name": "focused" } }])), None);
    }

    #[test]
    fn it_goes_by_what_people_call_it() {
        let shutdown = [call("power", json!({ "do": "shutdown" }))];
        assert!(goes_by(&shutdown, "shutdown") && goes_by(&shutdown, "shut down") && !goes_by(&shutdown, "sleep"));
        let close = [call("close_app", json!({ "name": "spotify" }))];
        assert!(goes_by(&close, "spotify") && !goes_by(&close, "blender"));
    }

    #[test]
    fn what_it_says_once_it_is_done() {
        let pause = call("control_music", json!({ "do": "pause" }));
        let mut w = Wait::new(For::Copy { gone: 0 }, 0);
        w.then = vec![pause.clone(), call("set_color_mode", json!({ "mode": "dark" }))];
        let t = told("Blender has closed", "You asked 2 hours ago.");
        let both = outcome(&w, &t, &["Paused Spotify.".into(), "Switched to dark mode.".into()], None);
        assert_eq!((both.title.as_str(), both.body.as_str()), ("Blender has closed", "Paused Spotify. Switched to dark mode. You asked 2 hours ago."));
        let half = outcome(&w, &t, &["Paused Spotify.".into()], Some("Something went wrong."));
        assert_eq!(half.body, "Paused Spotify. Lens couldn't switch to dark mode. Something went wrong. You asked 2 hours ago.");
        // At a time of day, what it did is the news.
        let timed = outcome(&w, &told("", "You asked an hour ago."), &["Paused Spotify.".into(), "Switched to dark mode.".into()], None);
        assert_eq!((timed.title.as_str(), timed.body.as_str()), ("Paused Spotify", "Switched to dark mode. You asked an hour ago."));
        let none = outcome(&w, &told("", "You asked an hour ago."), &[], Some("Nothing is playing."));
        assert_eq!((none.title.as_str(), none.body.as_str()), ("Lens couldn't pause what's playing", "Nothing is playing. You asked an hour ago."));
        assert_eq!(did(&w.then, "x", "2:10 am"), None);
        let night = did(&[pause, call("power", json!({ "do": "shutdown" }))], "blender.zip has finished downloading", "2:10 am").unwrap();
        assert_eq!((night.title.as_str(), night.body.as_str()), ("Lens shut down the PC at 2:10 am", "blender.zip has finished downloading. You asked it to."));
    }
}
