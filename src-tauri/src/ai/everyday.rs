//! Everyday things by saying so: music, one app's sound, headphones, Bluetooth, an alarm, a website,
//! a screenshot, the Dock's pins, the power menu. With `said` (Lens's own settings) these are the
//! tools only the person's own sentence runs. No AI is given them, in Lens or through MCP, and one
//! that names one is turned down (`prepare_step`, and [`host::run`] again). docs/plans/fast-pc-control.md.
//!
//! Sentences are written the way `said` writes them, and `*` stands for a name.

use super::intent::{ArgV, RawIntent};
use super::said::{self, fits, left, plain, way, Way};
use super::tools::{Risk, ToolSpec};
use crate::browser::model::{classify_address, urlencode, Address};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

/// The tools only the person's own sentence runs. Never in `tools::REGISTRY`, which is what an AI
/// is shown.
pub const TOOLS: &[ToolSpec] = &[
    ToolSpec { name: "change_setting", risk: Risk::Low, description: "Changes one of Lens's own settings (ai/said.rs)." },
    ToolSpec { name: "control_music", risk: Risk::Low, description: "Plays, pauses or skips what is playing." },
    ToolSpec { name: "app_volume", risk: Risk::Low, description: "Mutes one app, or changes how loud it is." },
    ToolSpec { name: "switch_sound", risk: Risk::Low, description: "Plays sound through another speaker or headset." },
    ToolSpec { name: "set_radio", risk: Risk::Low, description: "Turns Wi-Fi or Bluetooth on or off." },
    ToolSpec { name: "desktop_icons", risk: Risk::Low, description: "Shows or hides the icons on the desktop." },
    ToolSpec { name: "show_taskbar", risk: Risk::Low, description: "Brings the Windows taskbar back." },
    ToolSpec { name: "hide_taskbar", risk: Risk::Confirm, description: "Hides the Windows taskbar while Lens runs." },
    ToolSpec { name: "pin_app", risk: Risk::Low, description: "Pins an app to the Dock, or takes it off." },
    ToolSpec { name: "take_screenshot", risk: Risk::Low, description: "Starts Lens Snip or a screen recording, or ends the recording." },
    ToolSpec { name: "web_search", risk: Risk::Low, description: "Searches the web in the person's own browser." },
    ToolSpec { name: "open_site", risk: Risk::Low, description: "Opens a website in the person's own browser." },
    ToolSpec { name: "set_alarm", risk: Risk::Low, description: "Sets an alarm in Lens Timer." },
    ToolSpec { name: "change_timer", risk: Risk::Low, description: "Pauses, resumes or cancels a timer or an alarm." },
    ToolSpec { name: "tell_when", risk: Risk::Low, description: "Says once something has happened: an app closed, a download is done (tellme)." },
    ToolSpec { name: "when_do", risk: Risk::Low, description: "Does something once something else has happened, or at a time (tellme::then)." },
    ToolSpec { name: "when_ask", risk: Risk::Confirm, description: "The same for what has a card of its own: shutting down, closing an app." },
    ToolSpec { name: "waiting", risk: Risk::Low, description: "Says what Lens is waiting for, or stops waiting for it." },
    ToolSpec { name: "catch_up", risk: Risk::Low, description: "Says what came in while the person was away, or what today or tomorrow holds." },
    ToolSpec { name: "virtual_desktop", risk: Risk::Low, description: "Opens a new Windows desktop, or closes the one in front." },
    ToolSpec { name: "desk_buddy", risk: Risk::Low, description: "Puts Lens Buddy on the desktop, or away." },
    ToolSpec { name: "ask_buddy", risk: Risk::Low, description: "Passes on what the person said to Lens Buddy by name." },
    ToolSpec { name: "power", risk: Risk::Confirm, description: "Puts the PC to sleep, restarts it, shuts it down or signs out." },
];

/// What a model hears when it names one of these.
pub const NOT_FOR_AI: &str = "Only the person can ask Lens for that, in their own words. Tell them what to say.";

pub fn spec(name: &str) -> Option<&'static ToolSpec> {
    TOOLS.iter().find(|t| t.name == name)
}

/// What the card says under its question: what to know before agreeing.
pub fn beforehand(tool: &str, args: &Value) -> Option<&'static str> {
    match (tool, args["do"].as_str().unwrap_or("")) {
        ("power", "restart" | "shutdown" | "signout") => Some("An app with unsaved work asks you first."),
        ("when_ask", _) if crate::tellme::then::calls_in(args).is_some_and(|c| crate::tellme::then::gives_notice(&c)) => Some("When the time comes there is a minute's notice first, with Stop on it."),
        _ => None,
    }
}

/// The arguments each tool takes.
pub fn keys(tool: &str) -> &'static [&'static str] {
    match tool {
        "change_setting" => &["setting", "to", "by"],
        "control_music" => &["do", "app"],
        "power" | "virtual_desktop" | "desk_buddy" => &["do"],
        "app_volume" => &["name", "muted", "level", "delta"],
        "switch_sound" => &["name"],
        "set_radio" => &["kind", "on"],
        "desktop_icons" => &["shown"],
        "pin_app" => &["name", "on"],
        "take_screenshot" => &["what"],
        "web_search" => &["query", "where"],
        "open_site" => &["site"],
        "set_alarm" => &["hour", "minute", "either", "days", "day", "label"],
        "change_timer" => &["do", "what"],
        "tell_when" => &["what", "name", "level", "way", "words", "secs", "label"],
        "when_do" | "when_ask" => &["when", "do"],
        "waiting" => &["do", "for"],
        "catch_up" => &["what"],
        "ask_buddy" => &["say", "make", "aloud"],
        _ => &[],
    }
}

pub fn schema(tool: &str) -> Value {
    let props: Map<String, Value> = keys(tool).iter().map(|k| (k.to_string(), json!({}))).collect();
    json!({ "type": "object", "properties": props, "additionalProperties": false })
}

// ---------------------------------------------------------------------------------------------
// Where a search goes, and the websites and folders people ask for by name
// ---------------------------------------------------------------------------------------------

/// A search: its id, what people call the place, its name, and the address the words go after.
const SEARCHES: &[(&str, &[&str], &str, &str)] = &[
    // The same search as Lens search's own web row (WEB_SEARCH_URL in src/search/engine.ts).
    ("web", &["the web", "the internet", "the net", "online", "google", "web", "internet"], "the web", "https://www.google.com/search?q="),
    ("images", &["images", "google images", "pictures"], "Google Images", "https://www.google.com/search?udm=2&q="),
    ("youtube", &["youtube", "you tube"], "YouTube", "https://www.youtube.com/results?search_query="),
    ("wikipedia", &["wikipedia", "wiki"], "Wikipedia", "https://en.wikipedia.org/w/index.php?search="),
    ("maps", &["maps", "google maps", "the map", "a map"], "Google Maps", "https://www.google.com/maps/search/?api=1&query="),
    ("directions", &[], "Google Maps", "https://www.google.com/maps/dir/?api=1&destination="),
    ("amazon", &["amazon"], "Amazon", "https://www.amazon.com/s?k="),
    ("reddit", &["reddit"], "Reddit", "https://www.reddit.com/search/?q="),
    ("github", &["github", "git hub"], "GitHub", "https://github.com/search?q="),
];

/// Websites people open by name, for when no app of that name is installed.
const SITES: &[(&[&str], &str, &str)] = &[
    (&["youtube", "you tube"], "https://www.youtube.com", "YouTube"),
    (&["google"], "https://www.google.com", "Google"),
    (&["gmail", "google mail"], "https://mail.google.com", "Gmail"),
    (&["google maps", "maps"], "https://www.google.com/maps", "Google Maps"),
    (&["google drive"], "https://drive.google.com", "Google Drive"),
    (&["google docs"], "https://docs.google.com", "Google Docs"),
    (&["google calendar"], "https://calendar.google.com", "Google Calendar"),
    (&["google photos"], "https://photos.google.com", "Google Photos"),
    (&["google translate"], "https://translate.google.com", "Google Translate"),
    (&["wikipedia"], "https://www.wikipedia.org", "Wikipedia"),
    (&["reddit"], "https://www.reddit.com", "Reddit"),
    (&["amazon"], "https://www.amazon.com", "Amazon"),
    (&["ebay"], "https://www.ebay.com", "eBay"),
    (&["netflix"], "https://www.netflix.com", "Netflix"),
    (&["prime video"], "https://www.primevideo.com", "Prime Video"),
    (&["disney plus", "disney+"], "https://www.disneyplus.com", "Disney+"),
    (&["twitch"], "https://www.twitch.tv", "Twitch"),
    (&["spotify"], "https://open.spotify.com", "Spotify"),
    (&["github", "git hub"], "https://github.com", "GitHub"),
    (&["stack overflow"], "https://stackoverflow.com", "Stack Overflow"),
    (&["claude"], "https://claude.ai", "Claude"),
    (&["chatgpt", "chat gpt"], "https://chatgpt.com", "ChatGPT"),
    (&["x", "twitter"], "https://x.com", "X"),
    (&["instagram"], "https://www.instagram.com", "Instagram"),
    (&["facebook"], "https://www.facebook.com", "Facebook"),
    (&["whatsapp"], "https://web.whatsapp.com", "WhatsApp"),
    (&["discord"], "https://discord.com/app", "Discord"),
    (&["linkedin", "linked in"], "https://www.linkedin.com", "LinkedIn"),
    (&["pinterest"], "https://www.pinterest.com", "Pinterest"),
    (&["tiktok", "tik tok"], "https://www.tiktok.com", "TikTok"),
    (&["hacker news"], "https://news.ycombinator.com", "Hacker News"),
    (&["lens website", "lens desktop website", "lens site"], "https://lensdesktop.com", "Lens's website"),
];

/// Folders and parts of Windows people open by name. `folder:` is one of the person's own folders.
const PLACES: &[(&[&str], &str, &str)] = &[
    (&["downloads", "download"], "folder:downloads", "Downloads"),
    (&["documents", "my documents"], "folder:documents", "Documents"),
    (&["pictures"], "folder:pictures", "Pictures"),
    (&["videos"], "folder:videos", "Videos"),
    (&["desktop folder"], "folder:desktop", "your Desktop folder"),
    (&["music folder"], "folder:music", "your Music folder"),
    (&["file explorer", "windows explorer", "explorer", "files"], "explorer.exe", "File Explorer"),
    (&["recycle bin", "trash", "rubbish bin"], "shell:RecycleBinFolder", "the Recycle Bin"),
    (&["this pc", "computer", "my pc"], "shell:MyComputerFolder", "This PC"),
    (&["task manager"], "taskmgr.exe", "Task Manager"),
    (&["control panel"], "control.exe", "Control Panel"),
    (&["device manager"], "devmgmt.msc", "Device Manager"),
    (&["windows settings"], "ms-settings:", "Windows Settings"),
];

/// Apps that play things: what people call them, part of the name Windows gives the one playing, and
/// the name to show. A website plays in whichever browser it is open in.
const PLAYERS: &[(&[&str], &[&str], &str)] = &[
    (&["spotify"], &["spotify"], "Spotify"),
    (&["apple music", "itunes"], &["applemusic", "itunes"], "Apple Music"),
    (&["amazon music"], &["amazonmusic", "amazonmobilellc"], "Amazon Music"),
    (&["tidal"], &["tidal"], "TIDAL"),
    (&["deezer"], &["deezer"], "Deezer"),
    (&["vlc", "vlc media player"], &["vlc"], "VLC"),
    (&["media player", "windows media player"], &["zunemusic", "wmplayer"], "Media Player"),
    (&["foobar", "foobar2000"], &["foobar"], "foobar2000"),
    (&["musicbee"], &["musicbee"], "MusicBee"),
    (&["plex", "plexamp"], &["plex"], "Plex"),
    (&["chrome", "google chrome"], &["chrome"], "Chrome"),
    (&["edge", "microsoft edge"], &["msedge", "microsoftedge"], "Edge"),
    (&["firefox"], &["firefox", "308046b0af4a39cb"], "Firefox"),
    (&["brave"], &["brave"], "Brave"),
    (&["opera"], &["opera"], "Opera"),
    (&["youtube", "you tube"], BROWSERS, "YouTube"),
    (&["youtube music"], BROWSERS, "YouTube Music"),
    (&["soundcloud"], BROWSERS, "SoundCloud"),
    (&["netflix"], BROWSERS, "Netflix"),
    (&["twitch"], BROWSERS, "Twitch"),
];
const BROWSERS: &[&str] = &["chrome", "msedge", "microsoftedge", "firefox", "308046b0af4a39cb", "brave", "opera", "vivaldi", "lens"];

/// The app or website that plays things a name means: how Windows names it, and what to call it.
pub fn player(name: &str) -> Option<(&'static [&'static str], &'static str)> {
    let n = name.trim().trim_start_matches("the ").trim_end_matches(" app");
    PLAYERS.iter().find(|(names, ..)| names.contains(&n)).map(|(_, ids, shown)| (*ids, *shown))
}

/// Lens's own windows by name. The core apps (Timer, Notes…) are in `coreapps`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LensWindow {
    Surface(&'static str),
    /// A side of the panel under the Top Bar's clock.
    Panel(&'static str),
    Search,
    Command,
    Magic,
    Browser,
    Snip,
    BackdropLab,
    /// What the person kept, in Lens Command.
    Shelf,
    /// Lens Home, which used to be the Dashboard: Lens Browser's new tab.
    Home,
}

const LENS_WINDOWS: &[(&[&str], LensWindow, &str)] = &[
    (&["lens music", "music player", "now playing"], LensWindow::Surface("nowplaying"), "Lens Music"),
    (&["lens apps", "lens store", "lens app store"], LensWindow::Surface("apps"), "Lens Apps"),
    (&["lens studio"], LensWindow::Surface("studio"), "Lens Studio"),
    (&["backdrop lab", "the backdrop lab"], LensWindow::BackdropLab, "Backdrop Lab"),
    (&["cleaner", "lens cleaner"], LensWindow::Surface("cleaner"), "Lens Cleaner"),
    (&["launcher", "lens launcher", "app launcher", "start menu"], LensWindow::Surface("launcher"), "the Launcher"),
    (&["widgets", "widget drawer", "lens widgets"], LensWindow::Surface("widgets"), "the widget drawer"),
    (&["lens search", "search"], LensWindow::Search, "Lens search"),
    (&["lens command"], LensWindow::Command, "Lens Command"),
    (&["lens magic"], LensWindow::Magic, "Lens Magic"),
    (&["lens browser"], LensWindow::Browser, "Lens Browser"),
    (&["lens snip"], LensWindow::Snip, "Lens Snip"),
    (&["shelf", "lens shelf"], LensWindow::Shelf, "the Shelf"),
    (&["dashboard", "lens dashboard", "lens home"], LensWindow::Home, "Lens Home"),
    (&["quick settings", "action centre", "action center"], LensWindow::Panel("quick"), "Quick Settings"),
    (&["notifications", "notification centre", "notification center"], LensWindow::Panel("notifications"), "your notifications"),
    (&["calendar", "calendar and clock"], LensWindow::Panel("calendar"), "the calendar"),
    (&["volume mixer", "sound mixer", "mixer"], LensWindow::Panel("audio"), "the volume mixer"),
    (&["wifi networks", "wi-fi networks", "wifi list", "available networks"], LensWindow::Panel("network"), "the Wi-Fi networks"),
    (&["buddy", "lens buddy", "buddy studio"], LensWindow::Surface(crate::buddy::LABEL), "Lens Buddy"),
];

/// The Lens window a name means, and what to call it.
pub fn lens_window(name: &str) -> Option<(LensWindow, &'static str)> {
    let n = crate::coreapps::normalise_name(name);
    let (_, w, shown) = LENS_WINDOWS.iter().find(|(names, ..)| names.contains(&n.as_str()))?;
    (*w != LensWindow::Surface(crate::buddy::LABEL) || crate::buddy::available()).then_some((*w, *shown))
}

/// The folder or part of Windows a name means: what to open, and what to call it.
pub fn place(name: &str) -> Option<(&'static str, &'static str)> {
    let n = crate::coreapps::normalise_name(name);
    let short = n.trim_end_matches(" folder");
    PLACES.iter().find(|(names, ..)| names.contains(&n.as_str()) || names.contains(&short)).map(|(_, target, shown)| (*target, *shown))
}

/// The website a name means: its address, and what to call it.
pub fn site(name: &str) -> Option<(&'static str, &'static str)> {
    let n = name.trim().to_lowercase();
    let n = n.trim_start_matches("the ");
    SITES.iter().find(|(names, ..)| names.contains(&n)).map(|(_, url, shown)| (*url, *shown))
}

/// Every name [`lens_window`], [`place`] and [`site`] know, for matching what the microphone heard.
pub fn names() -> impl Iterator<Item = &'static str> {
    let lens = LENS_WINDOWS.iter().filter(|(_, w, _)| *w != LensWindow::Surface(crate::buddy::LABEL) || crate::buddy::available()).map(|(n, ..)| *n);
    lens.chain(PLACES.iter().map(|(n, ..)| *n)).chain(SITES.iter().map(|(n, ..)| *n)).flatten().copied().filter(|n| n.len() > 2)
}

// ---------------------------------------------------------------------------------------------
// Reading a sentence
// ---------------------------------------------------------------------------------------------

/// A way of saying something with a name in it.
pub(super) struct Around(Way, Way);

/// The name in `say`. The shortest that fits, so "pin the notepad app to the dock" is about Notepad.
pub(super) fn name_in<'a>(ways: &[Around], say: &'a str) -> Option<&'a str> {
    ways.iter().find_map(|Around(head, tail)| {
        left(head, say).into_iter().find_map(|rest| {
            let ends = rest.char_indices().map(|(i, _)| i).skip(1).chain([rest.len()]);
            ends.filter(|i| *i > 0).find(|i| left(tail, &rest[*i..]).contains(&"")).map(|i| rest[..i].trim()).filter(|n| !n.is_empty())
        })
    })
}

/// One thing people ask for: the ways to say it, and what it comes to. A way without `*` is
/// compared after `said::plain`; one with `*` as typed, so a name keeps its hyphens.
pub(super) struct Ask {
    pub(super) whole: Vec<Way>,
    pub(super) named: Vec<Around>,
    pub(super) make: fn(&str) -> Option<RawIntent>,
}

pub(super) fn ask(says: &[&str], make: fn(&str) -> Option<RawIntent>) -> Ask {
    let mut a = Ask { whole: Vec::new(), named: Vec::new(), make };
    for s in says {
        let s = s.replace("{pc}", "{the}[pc|computer|laptop|machine]").replace("{song}", "[song|track|tune|one|video|episode]").replace("{sound}", "{the}[sound|audio|output|sound output|audio output]");
        match s.split_once('*') {
            Some((head, tail)) => a.named.push(Around(way(head), way(tail))),
            None => a.whole.push(way(&s)),
        }
    }
    a
}

pub(crate) fn intent(tool: &'static str, args: &[(&'static str, ArgV)], confidence: f32) -> RawIntent {
    let shown: Map<String, Value> = args
        .iter()
        .map(|(k, v)| {
            let v = match v {
                ArgV::S(s) => json!(s),
                ArgV::N(n) => json!(*n as i64),
                ArgV::B(b) => json!(b),
                ArgV::J(j) => j.clone(),
            };
            (k.to_string(), v)
        })
        .collect();
    RawIntent { action: tool, args: args.to_vec(), confidence, summary: super::tools::describe(tool, &Value::Object(shown)) }
}

pub(super) fn say(text: &str) -> ArgV {
    ArgV::S(text.into())
}

/// Things that are louder, quieter or set to a number and aren't an app.
const NOT_APPS: &[&str] = &[
    "sound", "sounds", "audio", "volume", "everything", "all", "system", "windows", "notifications", "notification", "mic", "microphone", "me", "myself", "lens", "music", "brightness", "screen", "display",
    "light", "lights", "alarm", "timer", "heat", "heating", "text", "font", "pc", "computer", "opacity", "transparency", "blur", "warmth", "tv", "much", "way", "far", "slightly",
];

/// An app's name as a person says it: a few words, and none of the things that aren't an app.
fn app_named(name: &str) -> Option<String> {
    let mut n = name.trim();
    for lead in ["the ", "volume of ", "volume on ", "volume for ", "volume in ", "sound of ", "sound on ", "sound from ", "the ", "my "] {
        n = n.strip_prefix(lead).unwrap_or(n).trim();
    }
    for tail in [" app", " window", "'s", " sound", " volume"] {
        n = n.strip_suffix(tail).unwrap_or(n).trim();
    }
    let vague = ["a ", "an ", "some ", "another ", "more ", "new ", "this ", "that ", "it ", "all ", "your ", "of ", "in ", "on ", "at ", "for ", "from ", "with "].iter().any(|w| n.starts_with(w));
    // "Turn the volume up", "lower the": the rest of a sentence, not a name.
    let vague = vague || [" the", " my", " up", " down"].iter().any(|w| n.ends_with(w)) || ["up ", "down "].iter().any(|w| n.starts_with(w));
    let words = n.split_whitespace().count();
    (!n.is_empty() && !vague && words <= 5 && n.len() <= 60 && !NOT_APPS.contains(&n) && !n.contains(['\\', '/', ':', '%', '"', '<', '>', '|', '*', '?'])).then(|| n.to_string())
}

/// `None` for "this", which is the app in front.
pub(super) fn app_or_front(name: &str) -> Option<String> {
    if ["this", "it", "this app", "this window", "the app", "this one"].contains(&name) {
        return Some("focused".into());
    }
    app_named(name)
}

fn sound_of(name: &str, key: &'static str, v: ArgV) -> Option<RawIntent> {
    let name = if ["this app", "this window"].contains(&name) { "focused".to_string() } else { app_named(name).filter(|n| !["it", "this", "that"].contains(&n.as_str()))? };
    Some(intent("app_volume", &[("name", say(&name)), (key, v)], 0.88))
}

/// Something to switch on, off, or (`None`) to whichever it isn't.
fn mode(tool: &'static str, on: Option<bool>, confidence: f32) -> Option<RawIntent> {
    Some(intent(tool, &on.map(|on| ("enabled", ArgV::B(on))).into_iter().collect::<Vec<_>>(), confidence))
}

fn layout(id: &str, confidence: f32) -> Option<RawIntent> {
    Some(intent("arrange_windows", &[("layout", say(id))], confidence))
}

fn workspace(target: &str) -> Option<RawIntent> {
    Some(intent("switch_workspace", &[("target", say(target))], 0.93))
}

/// "pause spotify", "next song on youtube": only an app that plays things.
fn player_do(todo: &str, name: &str) -> Option<RawIntent> {
    player(name)?;
    let name = name.trim().trim_start_matches("the ").trim_end_matches(" app");
    Some(intent("control_music", &[("do", say(todo)), ("app", say(name))], 0.92))
}

fn pin(name: &str, on: bool) -> Option<RawIntent> {
    Some(intent("pin_app", &[("name", say(&app_or_front(name)?)), ("on", ArgV::B(on))], 0.92))
}

/// "pin notepad": an app, where "pin this" is about the window in front staying on top.
fn pin_bare(name: &str, on: bool) -> Option<RawIntent> {
    let n = app_named(name)?;
    let window = ["it", "this", "that", "window", "ning"].contains(&n.as_str()) || n.ends_with("on top");
    (!window).then(|| intent("pin_app", &[("name", say(&n)), ("on", ArgV::B(on))], 0.85))
}

fn search_in(place: &'static str, query: &str) -> Option<RawIntent> {
    let q = query.trim().trim_matches('"').trim();
    let vague = ["it", "this", "that", "something", "for"].contains(&q);
    (!q.is_empty() && !vague && q.chars().count() <= 200).then(|| intent("web_search", &[("query", say(q)), ("where", say(place))], 0.93))
}

/// "google maps" is a place to go, not something to look up.
const GOOGLES: &[&str] = &["chrome", "maps", "drive", "docs", "sheets", "slides", "calendar", "earth", "photos", "play", "meet", "translate", "keep", "mail", "home", "images", "it", "this", "that"];

fn table() -> &'static Vec<Ask> {
    static TABLE: OnceLock<Vec<Ask>> = OnceLock::new();
    TABLE.get_or_init(|| {
        let music: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (
                &["[pause|stop|hold] {the}[music|song|track|video|playback|podcast|audio|player]", "[pause|stop] what[s| is] playing", "stop playing", "{the}music off", "[turn|switch] {the}music off", "[turn|switch] off {the}music", "press pause"],
                |_| Some(intent("control_music", &[("do", say("pause"))], 0.95)),
            ),
            (
                &[
                    "[play|resume|unpause|continue|carry on with|start] {the}[music|song|track|video|playback|podcast|audio|player]",
                    "play [some |my |]music",
                    "keep playing",
                    "carry on playing",
                    "{the}music on",
                    "[turn|switch] {the}music [back |]on",
                    "[turn|switch] on {the}music",
                    "press play",
                ],
                |_| Some(intent("control_music", &[("do", say("play"))], 0.95)),
            ),
            (
                &["[play |skip to |go to |][the |]next {song}", "skip [this|the|that] {song}", "skip [this|that]", "skip song", "skip"],
                |_| Some(intent("control_music", &[("do", say("next"))], 0.93)),
            ),
            (
                &["[play |go back to |go to |][the |][previous|last] {song}[ again|]", "go back [a|one] {song}", "back [a|one] {song}", "play [that|the last] {song} again"],
                |_| Some(intent("control_music", &[("do", say("previous"))], 0.93)),
            ),
            (&["pause"], |_| Some(intent("control_music", &[("do", say("pause"))], 0.82))),
            (&["[play|resume|unpause]"], |_| Some(intent("control_music", &[("do", say("play"))], 0.82))),
            (&["[pause|stop] [[{the}[music|song|video|sound] |][on|in] |]*"], |n| player_do("pause", n)),
            (&["[play|resume|unpause|start playing] [[[some |my |]music|something|{the}[music|song|video]] [on|in|with|from] |]*"], |n| player_do("play", n)),
            (&["[play |][the |]next {song} [on|in] *", "skip [[this|the|that] {song} |][on|in] *"], |n| player_do("next", n)),
            (&["[play |][the |][previous|last] {song} [on|in] *"], |n| player_do("previous", n)),
        ];
        let sound: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (&["[mute|silence] {all}"], |_| Some(intent("set_mute", &[("muted", ArgV::B(true))], 0.95))),
            (&["[unmute|unsilence] {all}"], |_| Some(intent("set_mute", &[("muted", ArgV::B(false))], 0.95))),
            (&["[mute|silence] [it|this|that]", "[turn|switch] off {the}[sound|audio]", "[turn|switch] {the}[sound|audio] off", "no sound"], |_| Some(intent("set_mute", &[("muted", ArgV::B(true))], 0.85))),
            (&["unmute [it|this|that]", "[turn|switch] {the}[sound|audio] [back |]on", "[turn|switch] [on|back on] {the}[sound|audio]"], |_| Some(intent("set_mute", &[("muted", ArgV::B(false))], 0.85))),
            (&["[mute|silence] *"], |n| sound_of(n, "muted", ArgV::B(true))),
            (&["unmute *"], |n| sound_of(n, "muted", ArgV::B(false))),
            (&["turn {the}[volume|sound] up [on|of|for|in] *", "turn up {the}[volume|sound] [on|of|for|in] *", "[raise|increase] {the}volume [on|of|for|in] *", "turn up *", "turn * up", "make * louder", "* louder"], |n| sound_of(n, "delta", ArgV::N(20.0))),
            (&["turn {the}[volume|sound] down [on|of|for|in] *", "turn down {the}[volume|sound] [on|of|for|in] *", "[lower|decrease|reduce] {the}volume [on|of|for|in] *", "turn down *", "turn * down", "make * [quieter|softer]", "* quieter"], |n| sound_of(n, "delta", ArgV::N(-20.0))),
            (
                &["[switch|change|move|send|route|put] {sound} [to|over to|onto|through] {the}*", "play [sound|audio|everything|music|it|this] [through|on|from|over|out of] {the}*", "[use|switch to|change to] {the}* for [sound|audio|music]"],
                |n| app_named(n).map(|n| intent("switch_sound", &[("name", say(&n))], 0.92)),
            ),
            (&["[use|switch to|change to] {the}[headphones|headset|earphones|earbuds|airpods|buds]"], |_| Some(intent("switch_sound", &[("name", say("headphones"))], 0.92))),
            (&["[use|switch to|change to] {the}[speaker|speakers|soundbar]"], |_| Some(intent("switch_sound", &[("name", say("speakers"))], 0.92))),
        ];
        let pc: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (&["{on} {the}[wifi|wi fi|wireless]", "[turn|switch] {the}[wifi|wi fi|wireless] [back |]on", "{the}[wifi|wi fi] on", "[turn|switch] back on {the}[wifi|wi fi]"], |_| Some(intent("set_radio", &[("kind", say("wifi")), ("on", ArgV::B(true))], 0.95))),
            (&["{off} {the}[wifi|wi fi|wireless]", "[turn|switch] {the}[wifi|wi fi|wireless] off", "{the}[wifi|wi fi] off"], |_| Some(intent("set_radio", &[("kind", say("wifi")), ("on", ArgV::B(false))], 0.95))),
            (&["{on} {the}bluetooth", "[turn|switch] {the}bluetooth [back |]on", "{the}bluetooth on", "[turn|switch] back on {the}bluetooth"], |_| Some(intent("set_radio", &[("kind", say("bluetooth")), ("on", ArgV::B(true))], 0.95))),
            (&["{off} {the}bluetooth", "[turn|switch] {the}bluetooth off", "{the}bluetooth off"], |_| Some(intent("set_radio", &[("kind", say("bluetooth")), ("on", ArgV::B(false))], 0.95))),
            (&["[hide|clear|remove|take away] {the}[desktop icons|icons on {the}desktop|desktop files|files on {the}desktop]", "hide everything on {the}desktop", "make {the}desktop icons [go away|disappear|vanish]", "{the}desktop icons off", "{off} {the}desktop icons"], |_| Some(intent("desktop_icons", &[("shown", ArgV::B(false))], 0.95))),
            (&["[show|show me|unhide|bring back|restore] {the}[desktop icons|icons on {the}desktop|desktop files|files on {the}desktop]", "bring {the}desktop icons back", "{the}desktop icons on", "{on} {the}desktop icons"], |_| Some(intent("desktop_icons", &[("shown", ArgV::B(true))], 0.95))),
            (&["[hide|remove|get rid of|take away] {the}[taskbar|windows taskbar|task bar|windows task bar]", "{off} {the}[taskbar|windows taskbar]"], |_| Some(intent("hide_taskbar", &[], 0.95))),
            (&["[show|show me|unhide|bring back|restore] {the}[taskbar|windows taskbar|task bar|windows task bar]", "bring {the}[taskbar|windows taskbar] back", "[get |]{the}[old |][windows |]taskbar back", "{on} {the}[taskbar|windows taskbar]"], |_| Some(intent("show_taskbar", &[], 0.95))),
            (&["[put|send] {pc} to sleep", "let {pc} sleep", "sleep {the}[pc|computer|laptop]"], |_| Some(intent("power", &[("do", say("sleep"))], 0.95))),
            (&["[restart|reboot] {pc}", "[restart|reboot] windows", "reboot"], |_| Some(intent("power", &[("do", say("restart"))], 0.95))),
            (&["[shut down|shutdown|power off|power down|turn off|switch off] {pc}", "[shut|power] {pc} down", "[turn|switch|power] {pc} off", "[shut down|shutdown] windows", "shut down", "shutdown", "power off"], |_| Some(intent("power", &[("do", say("shutdown"))], 0.95))),
            (&["[sign out|log out|log off|sign off][ of [windows|{pc}|my account]|]", "[sign|log] me [out|off][ of [windows|{pc}]|]"], |_| Some(intent("power", &[("do", say("signout"))], 0.93))),
            (
                &["[pin|add|put|keep|stick] * [to|in|on|into|onto] {dock}"],
                |n| pin(n, true),
            ),
            (&["unpin * from {dock}", "[take|remove|drop|get rid of|delete] * [off|from|out of] {dock}"], |n| pin(n, false)),
            (&["pin *"], |n| pin_bare(n, true)),
            (&["unpin *"], |n| pin_bare(n, false)),
        ];
        // Focus mode, the night light and calm mode. Whole sentences, so "what is focus mode" and
        // "focus mode keeps turning off" don't switch it.
        let modes: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (
                &["focus mode[ on|]", "focus", "{on} {the}focus mode", "[turn|switch] {the}focus mode [back |]on", "[go into|go in|enter|begin|use|set] {the}focus mode", "put [lens|me|{pc}] [in|into] focus mode", "[start focusing|help me focus|let me focus|i need to focus|time to focus]"],
                |_| mode("set_focus_mode", Some(true), 0.95),
            ),
            (&["focus mode off", "{off} {the}focus mode", "[turn|switch] {the}focus mode off", "[exit|leave|end|quit|get out of|come out of] {the}focus mode", "no [more |]focus mode", "[stop focusing|im done focusing|done focusing]"], |_| mode("set_focus_mode", Some(false), 0.95)),
            (&["toggle {the}focus mode"], |_| mode("set_focus_mode", None, 0.9)),
            (&["{the}{night} [back |]on", "{on} {the}{night}", "[turn|switch] {the}{night} [back |]on", "use {the}{night}", "[less|no|reduce|cut|cut down on|filter|remove|block|turn off] {the}blue light"], |_| mode("set_night_light", Some(true), 0.95)),
            (&["{the}{night} off", "{off} {the}{night}", "[turn|switch] {the}{night} off", "no [more |]{night}"], |_| mode("set_night_light", Some(false), 0.95)),
            (&["toggle {the}{night}"], |_| mode("set_night_light", None, 0.9)),
            (&["{the}{night}"], |_| mode("set_night_light", None, 0.85)),
            (&["calm mode[ on|]", "{on} {the}calm mode", "[turn|switch] {the}calm mode on", "[go into|enter|use] {the}calm mode", "[freeze|pause|stop] {papers}", "[stop|freeze] {papers} moving", "keep {papers} still"], |_| mode("set_calm_mode", Some(true), 0.93)),
            (&["calm mode off", "{off} {the}calm mode", "[turn|switch] {the}calm mode off", "[exit|leave|end] {the}calm mode", "[unfreeze|unpause|resume] {papers}", "let {papers} move"], |_| mode("set_calm_mode", Some(false), 0.93)),
            (&["toggle {the}calm mode"], |_| mode("set_calm_mode", None, 0.9)),
        ];
        let places: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (
                &["[tile|arrange|organise|organize|tidy|tidy up|sort|sort out|line up|lay out|group] {the}[open |][windows|apps]", "tidy {the}[open |]windows up", "sort {the}[open |]windows out", "[tile|arrange] [all |]my [open |]windows"],
                |_| layout("smart-group", 0.92),
            ),
            (&["split {the}[screen|windows|window]", "[put |]{the}[two |2 |]windows side by side", "[two|2] windows side by side"], |_| layout("split", 0.92)),
            (&["[tile|arrange|put|split] [{the}[windows|screen] |][in|into|as] [three|3] columns", "[tile|arrange] {the}[windows |]in columns", "tile [three |3 |]columns", "[three|3] columns"], |_| layout("thirds", 0.92)),
            (&["[tile|arrange|put|lay out] [{the}windows |][in|into|as] a grid", "{the}windows in a grid"], |_| layout("grid", 0.92)),
            (&["focus stack"], |_| layout("focus-stack", 0.92)),
            (&["[new|add a|add a new|make a|make a new|create a|create a new|open a new|another] {vd}"], |_| Some(intent("virtual_desktop", &[("do", say("new"))], 0.95))),
            (&["close [this |the |that |]{vd}", "[remove|delete] this {vd}", "remove the virtual desktop"], |_| Some(intent("virtual_desktop", &[("do", say("close"))], 0.93))),
            (&["[{vd}|workspace] right", "[go|move|switch] [to the |][one |a |]{space} [to the |]right", "[go|move|switch] right [a|one] {space}", "[go|move|switch] to [the |my |]next {space}", "[go|move] forward [a|one] {space}"], |_| workspace("next")),
            (&["[{vd}|workspace] left", "[prev|last] {vd}", "[go|move|switch] left [a|one] {space}", "[go|move|switch] to [the |my |][previous|last] {space}", "[go|move] back [a|one] {space}"], |_| workspace("prev")),
        ];
        let snip: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (&["[screenshot|capture|snip] [this|the|that|a|my] window", "[take |grab |get |][a |]{shot} of [this|the|that|a|my] window", "[take |][a |]window {shot}"], |_| Some(intent("take_screenshot", &[("what", say("window"))], 0.95))),
            (&["[screenshot|capture|snip] [the |my |][whole|entire|full] screen", "[take |grab |get |][a |]{shot} of [the |my |][whole|entire|full] screen", "[take |][a |][full screen|whole screen|fullscreen] {shot}"], |_| Some(intent("take_screenshot", &[("what", say("monitor"))], 0.95))),
            (&["[screenshot|capture|snip] {screens}", "[take |grab |get |][a |]{shot} of {screens}"], |_| Some(intent("take_screenshot", &[("what", say("all"))], 0.95))),
            (&["[repeat|redo] {the}[last |]{shot}", "{shot} the same [area|part|place|region|bit][ again|]", "[take |][the |]same {shot}[ again|]"], |_| Some(intent("take_screenshot", &[("what", say("last"))], 0.95))),
            (&["[take |][a |][freeform|free form] {shot}"], |_| Some(intent("take_screenshot", &[("what", say("freeform"))], 0.95))),
            (&["[record|film] {the}screen", "[start |make |take |][a |]screen recording", "start recording[ {the}screen|]", "[record|make|take] a video of {the}screen"], |_| Some(intent("take_screenshot", &[("what", say("record"))], 0.95))),
            (&["[stop|end|finish] [the |my |][recording|screen recording]", "[stop|end|finish] recording {the}screen", "stop filming[ {the}screen|]"], |_| Some(intent("take_screenshot", &[("what", say("stop"))], 0.95))),
            (&["[take |grab |get |make |do |][a |the |]{shot}", "[screenshot|capture|snip] [this|it|part of {the}screen|{the}screen]", "[take |][a |]picture of {the}screen"], |_| Some(intent("take_screenshot", &[("what", say("any"))], 0.95))),
        ];
        let timers: &[(&[&str], fn(&str) -> Option<RawIntent>)] = &[
            (&["[cancel|stop|end|remove|delete|clear|turn off|dismiss|kill] {the}{timer}", "{the}{timer} off"], |_| Some(intent("change_timer", &[("do", say("cancel")), ("what", say("timer"))], 0.95))),
            (&["[pause|hold|freeze] {the}{timer}"], |_| Some(intent("change_timer", &[("do", say("pause")), ("what", say("timer"))], 0.95))),
            (&["[resume|unpause|continue|carry on with] {the}{timer}"], |_| Some(intent("change_timer", &[("do", say("resume")), ("what", say("timer"))], 0.95))),
            (&["[restart|reset|start over] {the}{timer}"], |_| Some(intent("change_timer", &[("do", say("restart")), ("what", say("timer"))], 0.95))),
            (&["[cancel|stop|end|remove|delete|clear|turn off|switch off|dismiss|kill|silence] {the}alarm", "[turn|switch] {the}alarm off", "{the}alarm off"], |_| Some(intent("change_timer", &[("do", say("cancel")), ("what", say("alarm"))], 0.95))),
            (&["snooze[ {the}alarm| it|]", "[five|ten|5|10] more minutes"], |_| Some(intent("start_timer", &[("seconds", ArgV::N(600.0)), ("label", say("Snoozed alarm"))], 0.93))),
        ];
        let expand = |s: &str| {
            [
                ("{shot}", "[screenshot|screen shot|screengrab|screen grab|screen capture|snip|snapshot]"),
                ("{timer}", "[timer|countdown|pomodoro|focus timer|egg timer]"),
                ("{all}", "{the}[volume|sound|sounds|audio|system|system sound|system sounds|system volume|master|master volume|speaker|speakers|pc|computer|laptop|whole pc|everything|all|all sound|all sounds]"),
                ("{vd}", "[virtual |windows |][desktop]"),
                ("{space}", "[desktop|workspace|virtual desktop]"),
            ]
            .iter()
            .fold(s.to_string(), |s, (part, words)| s.replace(part, words))
        };
        [modes, places, music, sound, pc, snip, timers]
            .into_iter()
            .flatten()
            .map(|(says, make)| {
                let says: Vec<String> = says.iter().map(|s| expand(s)).collect();
                ask(&says.iter().map(String::as_str).collect::<Vec<_>>(), *make)
            })
            .collect()
    })
}

/// How big Buddy is to be on the desktop, from what follows "make Buddy".
fn buddy_size(to: &str) -> Option<&'static str> {
    let bare = |s: &str, all: &[&str]| all.iter().find_map(|p| s.strip_prefix(p)).unwrap_or(s).to_string();
    let to = bare(&bare(to, &["be ", "get ", "go back to "]), &["a bit ", "a little ", "a lot ", "much ", "even ", "its ", "the ", "your "]);
    Some(match to.as_str() {
        "bigger" | "larger" | "grow" => "bigger",
        "smaller" | "tinier" | "shrink" => "smaller",
        "small" | "little" | "tiny" => "small",
        "usual size" | "normal size" | "own size" => "usual",
        "big" | "large" => "large",
        "huge" | "massive" => "huge",
        "giant" | "gigantic" | "enormous" => "giant",
        _ => return None,
    })
}

/// "hide Buddy", "bring Buddy back", "show Buddy in recordings", "make Buddy peek over the Dock", "make
/// Buddy bigger": Lens Buddy on the desktop, in a Lens that has one.
fn buddy(t: &str) -> Option<RawIntent> {
    static WAYS: OnceLock<Vec<Ask>> = OnceLock::new();
    let ways = WAYS.get_or_init(|| {
        let words = |s: &&str| {
            s.replace("{b}", "[my |the |lens |desk |]buddy")
                .replace("{film}", "{the}[screenshots|screenshot|recordings|recording|screen recordings|screen recording|screen captures|videos|screenshots and recordings|recordings and screenshots|screen sharing]")
        };
        let one = |says: &[&str], make: fn(&str) -> Option<RawIntent>| ask(&says.iter().map(words).collect::<Vec<_>>().iter().map(String::as_str).collect::<Vec<_>>(), make);
        vec![
            one(
                &["[let |make |get |]{b}[ to|] [peek|peep|hide|peek out|peep out] [over|behind|under|from behind] {the}dock", "[hide|put|send|move] {b} [behind|under] {the}dock"],
                |_| Some(intent("desk_buddy", &[("do", say("dock"))], 0.95)),
            ),
            one(
                &["[let |make |get |]{b}[ to|] [peek|peep|hide|peek out|peep out] [from|at|on|behind|in from] {the}left[ side| edge| corner|][ of the screen| of my screen|]", "hide {b} [on|at|behind] {the}left[ side| edge|][ of the screen| of my screen|]"],
                |_| Some(intent("desk_buddy", &[("do", say("left"))], 0.95)),
            ),
            one(
                &["[let |make |get |]{b}[ to|] [peek|peep|hide|peek out|peep out] [from|at|on|behind|in from] {the}right[ side| edge| corner|][ of the screen| of my screen|]", "hide {b} [on|at|behind] {the}right[ side| edge|][ of the screen| of my screen|]"],
                |_| Some(intent("desk_buddy", &[("do", say("right"))], 0.95)),
            ),
            one(&["[make|let] {b} *", "{b} [be|get|go back to] *"], |to| buddy_size(to).map(|size| intent("desk_buddy", &[("do", say(size))], 0.95))),
            one(&["[hide|put away|dismiss] {b} for [an|one|1] hour", "[put|send] {b} away for [an|one|1] hour"], |_| Some(intent("desk_buddy", &[("do", say("hour"))], 0.95))),
            one(&["[show|include|put|have] {b} in {film}", "let {film} [show|see|include] {b}", "let {b} [be|show] in {film}"], |_| Some(intent("desk_buddy", &[("do", say("filmed"))], 0.95))),
            one(&["[hide|keep|leave|take] {b} [from|in|out of] {film}", "[dont|do not] [show|include|put] {b} in {film}", "[dont|do not] [record|film] {b}"], |_| Some(intent("desk_buddy", &[("do", say("unfilmed"))], 0.95))),
            one(&["[hide|put away|dismiss|send away] {b}", "[put|send] {b} away", "[take|get] {b} off {the}[desktop|screen]", "{b} go away", "make {b} go away"], |_| Some(intent("desk_buddy", &[("do", say("away"))], 0.95))),
            one(
                &["[show|show me|bring out|bring back|let out|unhide|get] {b}[ back|]", "[put|show|stand] {b} on {the}desktop", "[bring|let|call] {b} [out|back]", "{b} [come|come on] [out|back]", "[tell |]{b}[ to|] stop [peeking|peeping|hiding]"],
                |_| Some(intent("desk_buddy", &[("do", say("out"))], 0.95)),
            ),
        ]
    });
    let said = plain(t);
    ways.iter().find_map(|a| if fits(&a.whole, &said) { (a.make)("") } else { name_in(&a.named, &said).and_then(a.make) })
}

/// Reads one sentence (already through `intent::normalize`).
pub fn parse(t: &str) -> Option<RawIntent> {
    if crate::buddy::available() {
        if let Some(i) = buddy(t) {
            return Some(i);
        }
    }
    if let Some(i) = alarm(t).or_else(|| quiet(t, crate::feeds::local_minutes() as i64)).or_else(|| search(t)).or_else(|| go_to(t)).or_else(|| show(t)).or_else(|| level(t)) {
        return Some(i);
    }
    if let Some(i) = nudged(t) {
        return Some(i);
    }
    let said = plain(t);
    table().iter().find_map(|a| {
        if fits(&a.whole, &said) {
            return (a.make)("");
        }
        name_in(&a.named, t).and_then(a.make)
    })
}

/// "turn chrome down a bit", "make spotify a lot louder".
fn nudged(t: &str) -> Option<RawIntent> {
    let (say, notches) = said::notches(t);
    if say == t {
        return None;
    }
    let mut i = table().iter().find_map(|a| name_in(&a.named, &say).and_then(a.make)).filter(|i| i.action == "app_volume")?;
    let (_, by) = i.args.iter_mut().find(|(k, _)| *k == "delta")?;
    if let ArgV::N(n) = by {
        *n = *n / 2.0 * notches as f64;
    }
    Some(i)
}

/// Do Not Disturb: "mute notifications", "do not disturb for an hour", "no notifications until 5".
/// `now` is the minute of the day. Whole sentences, so "stop notifications from Slack" isn't one.
fn quiet(t: &str, now: i64) -> Option<RawIntent> {
    static WAYS: OnceLock<[Vec<Way>; 2]> = OnceLock::new();
    let [on, off] = WAYS.get_or_init(|| {
        let ways = |says: &[&str]| says.iter().map(|s| way(&s.replace("{dnd}", "[do not disturb|dont disturb|dnd|do not disturb mode|dnd mode]").replace("{notes}", "[all |all my |all the |my |the |]notifications"))).collect::<Vec<_>>();
        [
            ways(&[
                "{dnd}[ on|]",
                "[dont|do not] disturb me",
                "[go|go on|go into|go to|enter|i need|put on|set|use] {the}{dnd}",
                "{on} {the}{dnd}",
                "[turn|switch] {the}{dnd} [back |]on",
                "[mute|silence|hide|pause|block|stop|turn off|switch off|disable|hold|snooze] {notes}",
                "[turn|switch] {notes} off",
                "{notes} off",
                "no [more |]notifications",
            ]),
            ways(&[
                "{dnd} off",
                "{off} {the}{dnd}",
                "[turn|switch] {the}{dnd} off",
                "[exit|leave|end|come off] {the}{dnd}",
                "[unmute|unsilence|resume|allow|unpause|turn on|turn back on|switch on|enable|bring back] {notes}",
                "[turn|switch] {notes} [back |]on",
                "{notes} [back |]on",
                "disturb me",
            ]),
        ]
    });
    let said = plain(t);
    let dnd = |on: bool| intent("set_dnd", &[("enabled", ArgV::B(on))], 0.95);
    if fits(off, &said) {
        return Some(dnd(false));
    }
    if fits(on, &said) {
        return Some(dnd(true));
    }
    let after = |link: &str| t.rsplit_once(link).filter(|(what, _)| fits(on, &plain(what))).map(|(_, when)| when);
    let (minutes, until) = match after(" for ") {
        Some(long) => ((super::calc::parse_duration_secs(long)? as f64 / 60.0).round() as i64, None),
        None => {
            let when = after(" until ").or_else(|| after(" till ")).or_else(|| after(" til "))?;
            if let Some(early) = when.trim_end_matches(" morning").strip_suffix(" tomorrow") {
                let (h, m, either) = time_of(early)?;
                let (h, m) = (if either { h % 12 } else { h } as i64, m as i64);
                (1440 - now + h * 60 + m, Some(format!("{} tomorrow", clock(h, m, false))))
            } else {
                let (h, m, either) = time_of(when)?;
                let h = if either { next_half(h as i64, m as i64, now) } else { h as i64 };
                ((h * 60 + m as i64 - now - 1).rem_euclid(1440) + 1, Some(clock(h, m as i64, false)))
            }
        }
    };
    // Lens holds them back for 12 hours at the most.
    if !(1..=720).contains(&minutes) {
        return None;
    }
    let mut i = intent("set_dnd", &[("enabled", ArgV::B(true)), ("minutes", ArgV::N(minutes as f64))], 0.95);
    if let Some(at) = until {
        i.summary = format!("Turn on Do Not Disturb until {at}");
    }
    Some(i)
}

/// "where are my downloads", "where is the recycle bin": the way to say where something is, is to
/// open it.
pub fn whereabouts(name: &str) -> Option<RawIntent> {
    show(&format!("show {name}"))
}

/// "set spotify to 40%", "spotify volume 40".
fn level(t: &str) -> Option<RawIntent> {
    static WAYS: OnceLock<[Vec<Around>; 2]> = OnceLock::new();
    let [to, bare] = WAYS.get_or_init(|| [ask(&["[set|turn|put|change|make] {the}[volume|sound] [of|for|on|in] *", "[set|turn|put|change|make] *", "* volume"], |_| None).named, ask(&["* volume"], |_| None).named]);
    let (rest, there, n) = super::intent::out_of_100(t)?;
    // "turn spotify down to 20%", "make chrome louder by 10"
    if let Some(i) = table().iter().find_map(|a| name_in(&a.named, rest).and_then(a.make)).filter(|i| i.action == "app_volume" && i.arg_num("delta").is_some()) {
        let v = if there { ("level", n) } else { ("delta", if i.arg_num("delta") < Some(0.0) { -n } else { n }) };
        return (there || n > 0.0).then(|| intent("app_volume", &[("name", say(i.arg_str("name").unwrap_or_default())), (v.0, ArgV::N(v.1))], 0.88));
    }
    // "set the oven to 40" is about something else; "set spotify to 40%" can only be this.
    let sure = t.ends_with('%') || t.ends_with(" percent") || t.contains("volume");
    sound_of(name_in(if there { to } else { bare }, rest)?, "level", ArgV::N(n)).map(|i| RawIntent { confidence: if sure { i.confidence } else { 0.7 }, ..i })
}

/// "search the web for tide times", "search youtube for cat videos", "google banana bread".
fn search(t: &str) -> Option<RawIntent> {
    if ["search the web", "search the internet", "search online", "search google"].contains(&t) {
        return Some(intent("open_site", &[("site", say("google.com"))], 0.9));
    }
    if let Some(q) = t.strip_prefix("google ").filter(|q| !GOOGLES.contains(q)) {
        return search_in("web", q.trim_start_matches("for "));
    }
    if let Some(q) = t.strip_prefix("youtube ").filter(|q| !["music", "studio", "tv", "kids", "shorts", "premium"].contains(q)) {
        return search_in("youtube", q.trim_start_matches("for "));
    }
    if let Some(q) = ["map of ", "show me a map of ", "open a map of ", "find a map of "].iter().find_map(|p| t.strip_prefix(p)) {
        return search_in("maps", q);
    }
    let on = |rest: &str, link: &str| {
        let (q, at) = rest.rsplit_once(link)?;
        SEARCHES.iter().find(|(_, names, ..)| names.contains(&at.trim())).and_then(|(id, ..)| search_in(id, q))
    };
    for (id, names, ..) in SEARCHES {
        for name in *names {
            for lead in ["search ", "search on ", "search in "] {
                if let Some(q) = t.strip_prefix(lead).and_then(|r| r.strip_prefix(name)).and_then(|r| r.strip_prefix(" for ")) {
                    return search_in(id, q);
                }
            }
        }
    }
    if let Some(q) = t.strip_prefix("directions to ").or_else(|| t.strip_prefix("get directions to ")) {
        return search_in("directions", q);
    }
    if let Some(q) = ["show me pictures of ", "show me images of ", "show me photos of "].iter().find_map(|p| t.strip_prefix(p)) {
        return search_in("images", q);
    }
    let asked = ["search for ", "search ", "find ", "look up ", "look for ", "play ", "watch ", "show me ", "find me "].iter().find_map(|p| t.strip_prefix(p))?;
    // "find budget online", "play lo-fi on youtube", "find a chemist on the map".
    if let Some(i) = on(asked, " on ").or_else(|| on(asked, " in ").filter(|i| i.arg_str("where") == Some("maps"))) {
        return Some(i);
    }
    if let Some(q) = asked.strip_suffix(" online") {
        return search_in("web", q);
    }
    t.strip_prefix("look up ").filter(|q| !q.starts_with("the word")).and_then(|q| search_in("web", q))
}

/// "go to wikipedia.org", "open github.com/lens". Never a file name or a plain word.
fn go_to(t: &str) -> Option<RawIntent> {
    let to = ["go to ", "open ", "visit ", "take me to ", "browse to ", "navigate to ", "show me ", "open up "].iter().find_map(|p| t.strip_prefix(p)).unwrap_or(t);
    let to = to.trim_start_matches("the website ").trim_start_matches("the site ").replace(" dot ", ".");
    address(&to).map(|_| intent("open_site", &[("site", say(&to))], 0.95))
}

/// "show me my downloads", "go to lens apps", "show notifications": Lens's own windows and the
/// person's folders open, where "show me spotify" means a window that is open already.
fn show(t: &str) -> Option<RawIntent> {
    // No time given: Lens Timer opens, ready for one.
    if ["timer", "set a timer", "start a timer", "new timer", "alarm", "set an alarm", "new alarm", "add an alarm"].contains(&t) {
        return Some(RawIntent { action: "open_app", args: vec![("name", say("timer"))], confidence: 0.93, summary: "Open Lens Timer".into() });
    }
    let name = ["open up ", "open ", "show me ", "show ", "go to ", "bring up ", "pull up ", "take me to ", "launch "].iter().find_map(|p| t.strip_prefix(p))?;
    let name = name.trim_start_matches("the ").trim_start_matches("my ");
    let shown = match (lens_window(name), place(name)) {
        (Some((_, shown)), _) => shown,
        (_, Some((target, shown))) if target.starts_with("folder:") || target.starts_with("shell:") => shown,
        _ => return None,
    };
    Some(RawIntent { action: "open_app", args: vec![("name", say(name))], confidence: 0.93, summary: format!("Open {shown}") })
}

/// The web address something typed or said is, or `None` when it isn't one.
fn address(site: &str) -> Option<String> {
    let site = site.trim();
    if site.contains(char::is_whitespace) || site.contains(['@', '\\', '"', '<', '>']) || site.len() > 300 {
        return None;
    }
    match classify_address(site, "{q}") {
        Some(Address::Url(url)) if url.starts_with("https://") || url.starts_with("http://") => Some(url),
        _ => None,
    }
}

// --- Times of day

/// A time as people say it: hour, minute, and whether it could be either half of the day.
pub(super) fn time_of(text: &str) -> Option<(u8, u8, bool)> {
    let mut t = text.trim().trim_start_matches("at ").trim_start_matches("for ").trim().to_string();
    for w in [" sharp", " o'clock", " oclock", " exactly"] {
        t = t.trim_end_matches(w).to_string();
    }
    match t.as_str() {
        "noon" | "midday" | "12 noon" => return Some((12, 0, false)),
        "midnight" | "12 midnight" => return Some((0, 0, false)),
        _ => {}
    }
    // Which half of the day, when they say. "12 tonight" is midnight and "1 at night" is after it.
    let mut half = None;
    let night = t.trim_end_matches('.').ends_with(" tonight") || t.trim_end_matches('.').ends_with(" at night");
    let ends: &[(&str, bool)] = &[
        (" in the morning", false), (" this morning", false), (" in the afternoon", true), (" this afternoon", true), (" in the evening", true), (" this evening", true),
        (" tonight", true), (" at night", true), (" a.m", false), (" p.m", true), (" am", false), (" pm", true), ("am", false), ("pm", true),
    ];
    if let Some((rest, pm)) = ends.iter().find_map(|(e, pm)| t.trim_end_matches('.').strip_suffix(e).map(|r| (r.trim().to_string(), *pm))) {
        half = Some(pm);
        t = rest;
    }
    let t = t.trim_end_matches(" o'clock").trim_end_matches(" oclock").trim().to_string();
    let small = |w: &str| -> Option<i32> {
        match w {
            "half" => Some(30),
            "quarter" | "a quarter" => Some(15),
            w => w.trim_end_matches(" minutes").parse().ok().filter(|n| (1..60).contains(n)),
        }
    };
    let (mut h, m, padded) = if let Some((n, hour)) = t.split_once(" past ") {
        (hour.trim().parse::<i32>().ok()?, small(n.trim())?, false)
    } else if let Some((n, hour)) = t.split_once(" to ") {
        // Quarter to one is 12:45, by day or by night.
        let hour = hour.trim().parse::<i32>().ok()?;
        (if hour == 1 { 12 } else { hour - 1 }, 60 - small(n.trim()).filter(|n| *n < 60)?, hour > 12)
    } else {
        let mut parts = t.split([':', '.', ' ']);
        let (h, m) = (parts.next()?, parts.next());
        let plain = |s: &str| (!s.is_empty() && s.len() <= 2 && s.bytes().all(|b| b.is_ascii_digit())).then(|| s.parse::<i32>().ok()).flatten();
        if parts.next().is_some() || m.is_some_and(|m| m.len() != 2) {
            return None;
        }
        (plain(h)?, m.map_or(Some(0), plain)?, h.starts_with('0'))
    };
    if !(0..=23).contains(&h) || !(0..=59).contains(&m) || (half.is_some() && h > 12) {
        return None;
    }
    match half {
        Some(true) if night => h = in_half(h as i64, "night") as i32,
        Some(true) if h < 12 => h += 12,
        Some(false) if h == 12 => h = 0,
        _ => {}
    }
    Some((h as u8, m as u8, half.is_none() && !padded && (1..=12).contains(&h)))
}

const DAYS: [&str; 7] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const HALVES: &[&str] = &["morning", "afternoon", "evening", "night"];

/// Takes "every day", "on weekdays" or "on mondays and fridays" off a sentence: what is left, the days as
/// Lens Timer keeps them (bit 0 is Monday), and the half of the day said with them: "evening" for "every
/// evening" and "on monday evenings".
pub(super) fn take_days(t: &str) -> Option<(String, u8, &'static str)> {
    const NAMED: [(&str, u8); 8] =
        [(" at weekends", 0x60), (" at the weekend", 0x60), (" every morning", 0x7F), (" every afternoon", 0x7F), (" every evening", 0x7F), (" every night", 0x7F), (" every day", 0x7F), (" daily", 0x7F)];
    // "Each morning" is every morning. In "an outfit for each day" and "each day of the trip" it says nothing of when.
    let words: Vec<&str> = t.split(' ').collect();
    let every = |i: usize| {
        let day = words.get(i + 1).map_or("", |d| d.trim_end_matches(['s', ',']));
        let last = if i == 0 { "me" } else { words[i - 1] };
        let asked = ["me", "up", "alarm"].contains(&last) || last == "for" && i > 1 && words[i - 2] == "alarm";
        words[i] == "each" && DAYS.iter().chain(HALVES).chain(&["day", "weekday", "weekend"]).any(|d| *d == day) && (asked || last != "for" && words.get(i + 2) != Some(&"of"))
    };
    let spaced = format!(" {} ", (0..words.len()).map(|i| if every(i) { "every" } else { words[i] }).collect::<Vec<_>>().join(" "));
    let listed = [" every ", " on "].iter().flat_map(|lead| spaced.match_indices(lead).filter_map(|(i, w)| week_days(&spaced[i + w.len()..], *lead == " on ").map(|(to, days)| (i, i + w.len() + to, days))));
    let named = NAMED.iter().flat_map(|(words, days)| spaced.match_indices(words).map(|(i, w)| (i, i + w.len(), *days)));
    let (from, to, days) = listed.chain(named).find(|(from, to, _)| {
        let (before, after) = (&spaced[..*from], &spaced[*to..]);
        // "The daily report" says nothing of when, and after a comma something else has to begin: "at 7 every
        // weekday, set an alarm", "to take my pills every morning, at 9".
        let a_thing = after.starts_with(' ') && spaced[*from..].starts_with(" daily") && [" the", " my", " a", " our", " your"].iter().any(|w| before.ends_with(w));
        let begins = after.starts_with(',') && (before.trim().is_empty() || time_of(before).is_some() || after.starts_with(", at ") || after.starts_with(", to "));
        !a_thing && (after.starts_with(' ') || begins)
    })?;
    let said = |text: &str| HALVES.iter().copied().find(|h| text.contains(h));
    // "Every monday" goes on in "evening at 9".
    let next = spaced[to..].split([' ', ',']).nth(1).filter(|w| HALVES.contains(&w.trim_end_matches('s'))).unwrap_or("");
    let to = if next.is_empty() { to } else { to + 1 + next.len() };
    let to = to + spaced[to..].strip_prefix(" of the week").map_or(0, |after| if after.starts_with([' ', ',']) { 12 } else { 0 });
    let rest = format!("{} {}", &spaced[..from], spaced[to..].trim_start_matches(','));
    Some((rest.split_whitespace().collect::<Vec<_>>().join(" "), days, said(&spaced[from..to]).unwrap_or("")))
}

/// The days of the week a text begins with, where they end and which: "monday", "mondays, wednesdays and
/// fridays", "weekdays". `each`: said with "on", where "monday" is one day and "mondays" or "monday
/// evenings" are all of them.
fn week_days(text: &str, each: bool) -> Option<(usize, u8)> {
    let names = || DAYS.iter().enumerate().map(|(i, d)| (*d, 1 << i)).chain([("weekday", 0x1F), ("weekend", 0x60)]);
    let (mut to, mut days) = (0, 0u8);
    loop {
        // What Lens hears has no commas.
        let next = if to == 0 { Some(text) } else { [", and ", " and ", ", ", " "].iter().find_map(|s| text[to..].strip_prefix(s)) };
        let next = next.map(|r| r.strip_prefix("every ").or_else(|| r.strip_prefix("on ")).unwrap_or(r));
        let day = next.and_then(|r| {
            let (day, rest) = names().find_map(|(d, day)| r.strip_prefix(d).map(|rest| (day, rest)))?;
            let all = !each || to > 0 || [" mornings", " afternoons", " evenings", " nights"].iter().any(|h| rest.starts_with(h));
            let end = rest.strip_prefix('s').or(all.then_some(rest))?;
            end.starts_with([' ', ',']).then_some((day, text.len() - end.len()))
        });
        let Some((day, end)) = day else { break };
        (to, days) = (end, days | day);
    }
    (days != 0).then_some((to, days))
}

/// Whether words end in a day that an alarm can't be set for: "december 28", "the 28th", "next week", "in 3
/// days", "monday and friday". One that rings at the next 5 o'clock is not what they asked for. In "book a
/// table for next week" and "finish it by the end of the month" the day belongs to what they want to do.
fn far_day(words: &str) -> bool {
    far_words(words) > 0
}

/// How many words that day is, from the last.
fn far_words(words: &str) -> usize {
    use crate::voice::numbers::{nth, small};
    let begins = begins(words);
    const MONTHS: [&str; 12] = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    // The last word first.
    let words: Vec<&str> = words.split([' ', ',']).filter(|w| !w.is_empty()).rev().collect();
    // "Next monday morning" is next monday.
    let half = (HALVES.contains(words.first().unwrap_or(&"")) && words.get(1).is_some_and(|d| DAYS.contains(d))) as usize;
    let words = &words[half..];
    let w = |i: usize| words.get(i).copied().unwrap_or("");
    let is = |i: usize, of: &[&str]| of.contains(&w(i));
    let month = |i: usize| MONTHS.iter().any(|m| w(i) == *m || w(i) == &m[..3]);
    // "Twenty eighth" is two words.
    let numbers = |from: usize| (from..from + 2).take_while(|i| nth(w(*i)) || small(w(*i))).count();
    let day = |i: usize| DAYS.contains(&w(i).trim_end_matches('s'));
    let long = |i: usize| ["day", "week", "fortnight", "month", "year"].contains(&w(i).trim_end_matches(['s', '\'']));
    // How many words "3" or "a couple of" is, before the one at `i`.
    let many = |i: usize| (i + 1..i + 5).take_while(|i| small(w(*i)) || nth(w(*i)) || w(*i).parse::<u32>().is_ok() || is(*i, &["a", "few", "couple", "of", "other"])).count();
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
        if nth(w(0)) && is(n, &["the"]) { n + 1 } else { w(0).split_once('/').is_some_and(|(a, b)| small(a) && small(b.split('/').next().unwrap_or(""))) as usize }
    };
    let from_now = || match w(0) {
        "tomorrow" if is(1, &["after"]) => 2 + is(2, &["day"]) as usize + is(3, &["the"]) as usize,
        "tomorrow" if is(1, &["and", "or"]) && is(2, &["today", "tonight"]) => 3,
        // "Starting tomorrow", and nothing before it.
        "tomorrow" if words.len() < 4 && is(words.len() - 1, &["from", "starting", "beginning"]) => words.len(),
        "weekly" | "monthly" | "yearly" if !is(1, &["the", "my", "our"]) => 1,
        "weekend" if is(1, &["this", "next", "on"]) => 2,
        "weekend" if is(2, &["on", "over"]) => 3,
        // "On the first of the month", "on the last friday of the month", "at the end of every month".
        "month" if is(1, &["the", "each", "every"]) && is(2, &["of"]) && (nth(w(3)) || day(3) || is(3, &["start", "beginning", "middle", "end", "day"])) => (4..7).find(|i| is(*i, &["the"])).map_or(4, |i| i + 1),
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
        _ if day(0) => 1 + is(1, &["next", "this", "on"]) as usize,
        // "In march to renew the passport at 9".
        _ if month(0) && is(1, &["in"]) && words.len() == 2 => 2,
        _ => 0,
    };
    // "On christmas day", "on her birthday". The "at" in "look at flights for christmas" isn't the day's.
    let feast = || {
        // "To reflect on my day" and "to look back on the day" are about today.
        let this = is(0, &["day"]) && (is(1, &["my", "our"]) || is(1, &["the"]) && is(3, &["back", "reflect"]));
        let named = is(0, &["christmas", "easter", "halloween", "thanksgiving", "eve"]) || w(0).ends_with("day") && !this && !is(0, &["holiday", "today", "everyday"]);
        let stop = (1..5).find(|i| words.len() > i + 1 && is(*i, &["for", "from", "about"])).unwrap_or(5);
        // "To buy a cake on friday for tom's birthday" is for Friday.
        if named && stop < 5 && day(stop + 1) {
            return stop + 2;
        }
        // "After christmas" and "after mother's day" are days. "After a long day" is this evening.
        let after = !w(0).ends_with("day") || is(0, &["birthday"]) || w(1).ends_with("'s") || is(1, &["christmas", "easter", "boxing"]);
        (1..stop).find(|i| named && (is(*i, &["on", "at", "for"]) || after && is(*i, &["after"]))).map_or(0, |i| i + 1)
    };
    let Some(n) = [date(), from_now(), feast()].into_iter().find(|n| *n > 0) else { return 0 };
    let the_tasks = match w(n) {
        "about" | "by" | "plan" => true,
        // "The plan for next week" and "a budget for each month", but not "for every other week".
        "for" => n == 2 || !is(n - 1, &["every", "each"]),
        // "The photos of the 28th" and "the plan for the morning of the 28th", but not "the morning of the 28th".
        "of" => !is(n + 1, HALVES) || is(n + 3, &["for", "about"]),
        // "Pay the rent before the 28th", but not "a week before the 28th" or "the friday before christmas".
        "before" => !long(n + 1) && !day(n + 1) && !is(n + 1, HALVES) && !is(n + 1, &["hour", "hours", "weekend"]),
        // "The notes from monday" or "from this week", but not "to start my diet from monday" or "to take my pills
        // from the 28th".
        "from" => !begins && (n == 1 && day(0) || long(0) && is(n - 1, &["this"])),
        // "The email from last friday", but not "on the last friday".
        "last" => n == 1 && day(0) && !is(2, &["every", "each", "the"]),
        // "To pack my bag for the next day".
        "the" => n == 2 && is(0, &["day"]) && is(3, &["for"]),
        _ => false,
    };
    if the_tasks && words.len() > n + 1 { 0 } else { n + half }
}

/// "To start my diet from monday" begins on Monday. In "to read the notes from monday" it is the notes' day.
fn begins(words: &str) -> bool {
    let words = words.trim_start().trim_start_matches("remind me ");
    ["to start ", "to begin ", "to stop ", "to quit ", "to resume "].iter().any(|w| words.starts_with(w)) || ["starting from", "beginning from"].iter().any(|w| words.contains(w))
}

/// Words that make a day after them say when: "from next week", "until friday", "for a week", "except friday".
fn says_when(word: &str) -> bool {
    const WHEN: [&str; 17] = ["from", "starting", "beginning", "until", "till", "after", "since", "for", "in", "of", "within", "during", "over", "through", "throughout", "and", "or"];
    const NOT: [&str; 14] = ["except", "excluding", "including", "besides", "but", "not", "than", "minus", "plus", "also", "only", "just", "it's", "is"];
    WHEN.contains(&word) || NOT.contains(&word)
}

/// Whether the day at the end of what to do is a part of it, in a reminder that comes back: "to plan tomorrow every
/// evening", "to read 10 pages a day every night", "to study for the test on friday every evening". Later than its
/// days it says for how long or which not: "every day this week", "every day but sunday". Beside more than one day,
/// "this week" could always say how long.
fn of_the_habit(asked: &str, left: &str, days: u8) -> bool {
    let time = left.rmatch_indices(" at ").find(|(i, w)| time_of(&left[i + w.len()..]).is_some());
    let Some(task) = time.map(|(i, _)| &left[..i]).filter(|task| task.starts_with("remind me to ") && !begins(task)) else { return false };
    let its_days = asked.split(' ').zip(left.split(' ')).take_while(|(a, b)| a == b).count();
    if its_days != 2 && its_days < task.split(' ').count() {
        return false;
    }
    let n = days.count_ones();
    // "On monday every wednesday and friday" could be three days.
    let named = |d: &str| (2..5).contains(&n) && DAYS.iter().any(|day| d.starts_with(day));
    let weeks = [" this week", " next week", " this weekend", " next weekend"].iter().filter(|_| n == 1);
    let mut ends = [" today", " tomorrow", " a day", " a week"].iter().chain(weeks);
    let weekday = || DAYS.iter().filter(|d| !named(d)).find_map(|d| task.strip_suffix(d)?.strip_suffix(' ')).map(|w| [" on", " this", " next"].iter().find_map(|lead| w.strip_suffix(lead)).unwrap_or(w));
    // "On the 28th", "on christmas eve", "on the day".
    let date = || task.rsplit_once(" on ").filter(|(_, d)| !named(d) && far_words(&format!("on {d}")) >= d.split(' ').count()).map(|(what, _)| what);
    let what = ends.find_map(|w| task.strip_suffix(w)).or_else(weekday).or_else(date);
    what.is_some_and(|what| !says_when(what.rsplit(' ').next().unwrap_or("")))
}

/// "every evening at 9" is 21, and "every night at 1" is after midnight.
pub(super) fn in_half(hour: i64, half: &str) -> i64 {
    let h = hour % 12;
    let early = half == "morning" || h == 0 && half != "afternoon" || half == "night" && h < 5;
    if early { h } else { h + 12 }
}

/// The one day an alarm is for ("today", "tomorrow" or a weekday), and the half of it when they say.
type OneDay = (&'static str, Option<bool>);

/// Takes "tomorrow", "on friday" or "tomorrow evening" off a sentence: what is left, and the day.
/// It has to stand by the time or right after the asking: "remind me at 9 to plan tomorrow" and "to pack
/// for tomorrow at 9" are about tomorrow, not for it. In "next friday" and "monday and friday" it is part
/// of something else.
fn day_of(t: &str) -> (String, Option<OneDay>) {
    const HALVES: [(&str, Option<bool>); 5] = [(" morning", Some(false)), (" afternoon", Some(true)), (" evening", Some(true)), (" night", Some(true)), ("", None)];
    let asking = [" me", " me up", " alarm", " alarm for", " alarm to", " alarm on"];
    // `bare`: a weekday said without "on". What Lens hears has no commas: "monday wednesday friday".
    let of_more = |before: &str, after: &str, bare: bool| {
        let last = before.rsplit([' ', ',']).find(|w| !w.is_empty()).unwrap_or("");
        let next = after.split([' ', ',']).find(|w| !w.is_empty() && *w != "and" && *w != "or").unwrap_or("");
        let to_do = ["for", "about", "of"].contains(&last) && !before.strip_suffix(" for").is_some_and(|b| asking.iter().any(|w| b.ends_with(w)));
        // "Monday to friday" is five days, and "every second friday" isn't the next one.
        let to_day = |a: &str| DAYS.contains(&a.trim_start().split([' ', ',']).next().unwrap_or(""));
        let run = [" to", " through"].iter().any(|w| before.strip_suffix(w).is_some_and(|b| DAYS.iter().any(|d| b.ends_with(d))) || after.strip_prefix(w).is_some_and(to_day));
        let run = run || ["until", "till"].contains(&last) && before.contains(" from ");
        let nth = bare && (["last", "alternate"].contains(&last) || crate::voice::numbers::nth(last));
        to_do || run || nth || bare && DAYS.contains(&last) || DAYS.contains(&next) || next == "tomorrow" || ["and", "or", "next", "after", "other", "from"].contains(&last)
    };
    let spaced = format!(" {t} ");
    for day in ["today", "tomorrow"].iter().chain(&DAYS) {
        for lead in [" on ", " this ", " "] {
            for (part, half) in HALVES {
                let words = format!("{lead}{day}{part}");
                // "Tomorrow, at 9", "tomorrow, to call mum at 9".
                let Some(i) = [" ", ", at ", ", to "].iter().find_map(|next| spaced.find(&format!("{words}{next}"))) else {
                    continue;
                };
                let (before, after) = (&spaced[..i], spaced[i + words.len()..].trim_start_matches(','));
                // "To take my pills from tomorrow" says when. "A week from tomorrow" says something else, and "wake me
                // up at 7 from tomorrow" means every day.
                let from = before.strip_suffix(" from").filter(|b| b.starts_with(" remind me to ") && after.starts_with(" at ") && (*day == "tomorrow" || begins(before)) && !far_day(&format!("{before} now")));
                if from.is_none() && of_more(before, after, lead == " " && DAYS.contains(day)) {
                    continue;
                }
                let before = from.unwrap_or(before);
                // "Starting monday" by itself is every day from then on.
                let what = [" starting", " beginning"].iter().find_map(|w| before.strip_suffix(w)).unwrap_or(before);
                if what != before && asking.iter().any(|w| what.ends_with(w)) {
                    continue;
                }
                let timed = [" at ", " for ", " alarm "].iter().any(|w| before.rsplit_once(w).is_some_and(|(_, time)| time_of(time).is_some()));
                if timed || after.starts_with(" at ") || asking.iter().any(|w| before.ends_with(w)) {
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
/// pack for tomorrow at 5" is about packing for tomorrow.
pub(super) fn reminding(t: &str) -> String {
    const WAYS: [&str; 6] = ["set a reminder ", "set reminders ", "set up a reminder ", "create a reminder ", "make a reminder ", "give me a reminder "];
    let Some(rest) = WAYS.iter().find_map(|p| t.strip_prefix(p)) else { return t.to_string() };
    let day = |r: &str| match r.split([' ', ',']).next()? {
        "today" | "tonight" | "tomorrow" | "this" | "every" | "each" => Some(r.to_string()),
        d if ["weekday", "weekend"].iter().chain(&DAYS).any(|day| d.trim_end_matches('s') == *day) => Some(format!("on {r}")),
        _ => None,
    };
    let last = || {
        let (what, when) = rest.rsplit_once(" for ").filter(|_| ["to ", "for ", "about "].iter().any(|w| rest.starts_with(w)))?;
        let (d, time) = when.split_once(" at ")?;
        let (d, (hour, _, either)) = (d.trim_end_matches(','), time_of(time)?);
        // "Snacks for tonight" at 4 and "my bag for tomorrow morning" at 10pm: the day is what they are for.
        let past = |d: &str| match hour % 12 {
            _ if d.starts_with("every") || d.starts_with("each") => false,
            _ if d.contains("morning") => !either && hour > 11,
            h if d.contains("afternoon") => if either { h > 7 } else { !(12..19).contains(&hour) },
            h if d.contains("evening") || d.contains("night") => if either { (1..5).contains(&h) } else { (4..16).contains(&hour) },
            _ => false,
        };
        // "Set a reminder to pay the rent for december 28 at 9" and "for every month" are for days Lens can't set.
        // "The plan for next week" is what it is about.
        let each = d.starts_with("every ") || d.starts_with("each ");
        let far = || far_words(d) == d.split(' ').count() && (each || !["week", "month", "year", "weekend"].iter().any(|w| d.ends_with(w)));
        let d = match day(d).filter(|d| only_a_day(d)) {
            Some(d) => Some(d).filter(|d| !past(d))?,
            None => far().then(|| format!("on {d}"))?,
        };
        Some(format!("{what} {d} at {time}"))
    };
    let said = rest.strip_prefix("for ").and_then(day).or_else(last);
    format!("remind me {}", said.as_deref().unwrap_or(rest))
}

/// Whether words say a day and nothing more: "tomorrow", "on friday evening", "tonight", "every weekday".
fn only_a_day(d: &str) -> bool {
    let said = format!("remind me {d}");
    ["tonight", "this morning", "this afternoon", "this evening"].contains(&d) || day_of(&said).0 == "remind me" || take_days(&said).is_some_and(|(left, ..)| left == "remind me")
}

/// "5pm to call mum" is a time and what it is for. In "10 to 5 to call mum" and "10 to 5 for work" the time
/// goes on past the first "to", and "10 to 5" is all time.
fn time_and_label<'a>(text: &'a str, word: &str) -> Option<(&'a str, &'a str)> {
    if time_of(text).is_some() {
        return None;
    }
    let goes_on = |time: &str, label: &str| word == " to " && label.split(' ').next().is_some_and(|hour| time_of(&format!("{time} to {hour}")).is_some());
    text.rmatch_indices(word).map(|(i, w)| (&text[..i], &text[i + w.len()..])).find(|(time, label)| time_of(time).is_some() && !goes_on(time, label))
}

/// "set an alarm for 7:30", "wake me up at 6 tomorrow", "remind me on friday at 5pm to pay the rent".
pub(super) fn alarm(t: &str) -> Option<RawIntent> {
    let asked = reminding(t);
    // "Every monday" comes off first, or its Monday is taken for the one day it is for.
    let (t, days, each) = take_days(&asked).unwrap_or((asked.clone(), 0, ""));
    // "Remind me on friday to plan next week" says which Friday. "To call mum next week on friday" doesn't.
    let first = t.strip_prefix("remind me ").is_some_and(|r| DAYS.iter().any(|d| r.trim_start_matches("on ").trim_start_matches("this ").starts_with(d)));
    let habit = days != 0 && of_the_habit(&asked, &t, days);
    let (t, day) = if habit { (t, None) } else { day_of(&t) };
    // "An alarm for 6" gets somebody up; "remind me at 6" is after work.
    let dawn = if t.starts_with("remind me") { 7 } else { 5 };
    let make = |time: &str, label: &str| {
        let (mut h, m, mut either) = time_of(time)?;
        if days != 0 && day.is_some() {
            return None;
        }
        if either && !each.is_empty() {
            (h, either) = (in_half(h as i64, each) as u8, false);
        }
        // On another day, or on every one, the next 7 o'clock to come doesn't say which half: 7 is
        // the morning, 3 is not.
        let (usual, half) = day.map_or((days != 0, None), |(d, half)| (d != "today" || half.is_some(), half));
        if either && usual {
            h = h % 12 + if half.unwrap_or(h < dawn || h == 12) { 12 } else { 0 };
            either = false;
        }
        let mut args = vec![("hour", ArgV::N(h as f64)), ("minute", ArgV::N(m as f64)), ("either", ArgV::B(either))];
        if days != 0 {
            args.push(("days", ArgV::N(days as f64)));
        }
        if let Some((day, _)) = day {
            args.push(("day", say(day)));
        }
        let label = label.trim();
        if !label.is_empty() {
            args.push(("label", say(label)));
        }
        Some(intent("set_alarm", &args, 0.95))
    };
    if !(t.contains("alarm") || t.starts_with("wake me") || t.starts_with("remind me")) {
        return None;
    }
    if let Some(rest) = ["wake me up at ", "wake me at ", "wake me up for ", "get me up at "].iter().find_map(|p| t.strip_prefix(p)) {
        // The morning, unless they say. 12 is noon.
        let (h, m, either) = time_of(rest)?;
        let half = if h == 12 { "pm" } else { "am" };
        return if either && each.is_empty() { make(&format!("{h}:{m:02} {half}"), "Wake up") } else { make(rest, "Wake up") };
    }
    if let Some(rest) = ["set an alarm for ", "set an alarm at ", "set the alarm for ", "set the alarm to ", "set my alarm for ", "set my alarm to ", "set alarm for ", "set alarm ", "set an alarm ", "alarm for ", "alarm at ", "alarm ", "add an alarm for ", "add an alarm at ", "make an alarm for ", "create an alarm for ", "new alarm for ", "new alarm at "].iter().find_map(|p| t.strip_prefix(p)) {
        return match [" called ", " named ", " labelled ", " to ", " for "].iter().find_map(|w| time_and_label(rest, w)) {
            Some((time, label)) => make(time, label),
            None => make(rest, ""),
        };
    }
    let rest = t.strip_prefix("remind me ")?;
    // "Tonight to call mum at 9" and "to call mum tonight at 9" are at 9 tonight.
    const PARTS: [&str; 7] = ["tonight", "this morning", "this afternoon", "this evening", "in the morning", "in the afternoon", "in the evening"];
    let today = |part: &str| part == "tonight" || part.starts_with("this ");
    let make = |time: &str, part: &str, label: &str| {
        // "Tonight to call mum tomorrow at 9" names two days.
        if PARTS.iter().any(|p| today(p) && (part == *p || time.ends_with(p))) && day.is_some_and(|(d, _)| d != "today") {
            return None;
        }
        if time_of(time)?.2 { make(format!("{time} {part}").trim(), label) } else { make(time, label) }
    };
    let (rest, part) = PARTS.iter().find_map(|p| rest.strip_prefix(p)?.trim_start_matches(',').strip_prefix(' ').map(|r| (r, *p))).unwrap_or((rest, ""));
    if let Some((time, label)) = rest.strip_prefix("at ").or_else(|| rest.strip_prefix("for ")).and_then(|r| time_and_label(r, " to ")) {
        return make(time, part, label);
    }
    // "To take my pills at 9 at night" has an "at" in its time.
    let (about, time) = rest.rmatch_indices(" at ").map(|(i, w)| (&rest[..i], &rest[i + w.len()..])).find(|(_, time)| time_of(time).is_some())?;
    let ends = PARTS.iter().find_map(|p| about.trim_end_matches(',').strip_suffix(p)?.strip_suffix(' ').map(|a| (a, *p))).filter(|(a, p)| part.is_empty() && ![" for", " about", " of", if *p == "tonight" { " of" } else { " from" }].iter().any(|w| a.ends_with(w)));
    let (about, part) = ends.unwrap_or((about, part));
    // "The email from this afternoon at 7" is in the evening too.
    let part = if day.is_none() && [" from this afternoon", " from this evening"].iter().any(|w| about.ends_with(w)) { "this evening" } else { part };
    // "To call the bank on december 28 at 5", "december 28 to call the bank at 5".
    let when = if about.starts_with("to ") { about } else { about.split(" to ").next().unwrap_or("") };
    // "Every evening to plan the next day" and "tomorrow to buy a gift for the party on saturday" say when, so the
    // next day and Saturday are part of what to do. "To put the bins out every other week on fridays" doesn't.
    let word = |t: &str| t.split(' ').nth(2).map(str::to_string);
    let repeats = habit || days != 0 && (word(&asked) != word(&t) || [" every week", " each week", " weekly", " the next day"].iter().any(|w| about.ends_with(w)));
    // "On weekdays from january 4" doesn't begin with the next one. "Every tuesday from ballet" does.
    let begins_on = |from: &str| {
        let words: Vec<&str> = from.split([' ', ',']).filter(|w| !w.is_empty()).skip(1).filter(|w| *w != "from" && *w != "in").collect();
        let ends = |n: usize| words.get(n).is_none_or(|w| ["at", "to", "on", "onwards", "until", "till"].contains(w));
        (1..=words.len().min(4)).any(|n| ends(n) && ["from", "on", "in"].iter().any(|w| far_day(&format!("{w} {}", words[..n].join(" ")))))
    };
    let later = days != 0 && [" from ", " starting ", " beginning "].iter().flat_map(|w| asked.match_indices(w)).any(|(i, _)| {
        let day = asked[..i].rsplit(' ').next().unwrap_or("").trim_end_matches('s');
        DAYS.iter().chain(HALVES).chain(&["day", "daily", "weekday", "weekend"]).any(|d| *d == day) && begins_on(&asked[i + 1..])
    });
    // "To move the meeting to friday on monday" and "to check in for the flight on monday on sunday": the first
    // day is the meeting's, and the flight's.
    let the_tasks = day.is_some_and(|(own, _)| DAYS.iter().any(|d| [" to ", " from "].iter().any(|w| about.ends_with(&format!("{w}{d}"))) || about.ends_with(&format!(" on {d}")) && asked.contains(&format!(" on {d} on {own}"))));
    // "To call the bank this week on friday" and "to check the weather this weekend on thursday" are for that day.
    let this = day.is_some() && [" this week", " this weekend"].iter().any(|w| about.strip_suffix(w).is_some_and(|a| !says_when(a.rsplit(' ').next().unwrap_or(""))));
    let its_own = repeats || the_tasks || this || today(part) || day.is_some_and(|(d, _)| first || d == "today" || d == "tomorrow");
    // "To ring the vet tomorrow at 9 about the appointment on friday at 3" is at 9, and the 3 is the appointment's.
    let hour = |t: &str| t.split(' ').next().filter(|w| time_of(w).is_some()).map(str::to_string);
    let left: Vec<String> = about.split(" at ").skip(1).filter_map(hour).collect();
    let own = day.and_then(|(d, _)| {
        let after = asked.split_once(d)?.1.trim_start_matches(',');
        hour(HALVES.iter().find_map(|h| after.strip_prefix(' ')?.strip_prefix(h)).unwrap_or(after).strip_prefix(" at ")?)
    });
    let the_appointments = own.is_some_and(|h| left.contains(&h)) || !left.is_empty() && far_day(about);
    // "Just before the 5th to call the caterer" says when, so no part of it is the task's.
    let far_off = when != about && (far_day(when) || when.match_indices(' ').any(|(i, _)| far_day(&when[i + 1..])));
    if later || the_appointments || !its_own && far_day(about) || far_off {
        return None;
    }
    let about = if days == 0 { about } else { about.trim_end_matches(" starting").trim_end_matches(" beginning") };
    make(time, part, about.strip_prefix("to ").or_else(|| about.strip_prefix("for ")).unwrap_or(about))
}

// ---------------------------------------------------------------------------------------------
// Checking and describing a call
// ---------------------------------------------------------------------------------------------

const NAMES: &str = "name must be an app name";

/// Checks a call and gives back its arguments with nothing extra in them.
pub fn validate(tool: &str, m: &Map<String, Value>) -> Result<Value, String> {
    let text = |k: &str| m.get(k).and_then(Value::as_str).unwrap_or("").trim().to_string();
    let flag = |k: &str| m.get(k).and_then(Value::as_bool).ok_or_else(|| format!("{k} must be true or false"));
    let int = |k: &str| m.get(k).and_then(Value::as_i64);
    let one_of = |k: &str, of: &[&str]| -> Result<String, String> {
        let v = text(k);
        if of.contains(&v.as_str()) { Ok(v) } else { Err(format!("{k} must be one of: {}", of.join(", "))) }
    };
    let name = || {
        let n = text("name");
        let bad = n.is_empty() || n.chars().count() > 60 || n.chars().any(char::is_control) || n.contains(['\\', '/', ':', '%', '"', '<', '>', '|', '*', '?']);
        if bad { Err(NAMES.to_string()) } else { Ok(n) }
    };
    Ok(match tool {
        "change_setting" => return said::validate(&Value::Object(m.clone())),
        "control_music" => {
            let mut out = json!({ "do": one_of("do", &["play", "pause", "next", "previous"])? });
            if m.contains_key("app") {
                player(&text("app")).ok_or("app must be an app that plays music or videos")?;
                out["app"] = json!(text("app"));
            }
            out
        }
        "app_volume" => match (m.get("muted"), int("level"), int("delta")) {
            (Some(Value::Bool(b)), ..) => json!({ "name": name()?, "muted": b }),
            (_, Some(l), _) if (0..=100).contains(&l) => json!({ "name": name()?, "level": l }),
            (_, _, Some(d)) if d != 0 && d.abs() <= 100 => json!({ "name": name()?, "delta": d }),
            _ => return Err("say how loud, or mute".into()),
        },
        "switch_sound" => json!({ "name": name()? }),
        "set_radio" => json!({ "kind": one_of("kind", &["wifi", "bluetooth"])?, "on": flag("on")? }),
        "desktop_icons" => json!({ "shown": flag("shown")? }),
        "show_taskbar" | "hide_taskbar" => json!({}),
        "pin_app" => json!({ "name": name()?, "on": flag("on")? }),
        "take_screenshot" => json!({ "what": one_of("what", &["any", "window", "monitor", "all", "last", "freeform", "record", "stop"])? }),
        "web_search" => {
            let q: String = text("query").chars().filter(|c| !c.is_control()).take(200).collect();
            let at = if text("where").is_empty() { "web".to_string() } else { text("where") };
            if q.is_empty() || !SEARCHES.iter().any(|(id, ..)| *id == at) {
                return Err("query must not be empty".into());
            }
            json!({ "query": q, "where": at })
        }
        "open_site" => {
            address(&text("site")).ok_or("site must be a website such as wikipedia.org")?;
            json!({ "site": text("site") })
        }
        "set_alarm" => {
            let (h, min, days) = (int("hour").unwrap_or(-1), int("minute").unwrap_or(-1), int("days").unwrap_or(0));
            if !(0..=23).contains(&h) || !(0..=59).contains(&min) || !(0..=0x7F).contains(&days) {
                return Err("That isn't a time of day.".into());
            }
            let mut out = json!({ "hour": h, "minute": min, "either": m.get("either") == Some(&json!(true)) });
            let label: String = text("label").chars().filter(|c| !c.is_control()).take(60).collect();
            if days != 0 {
                out["days"] = json!(days);
            }
            if m.contains_key("day") {
                let mut named = vec!["today", "tomorrow"];
                named.extend(DAYS);
                out["day"] = json!(one_of("day", &named)?);
            }
            if !label.is_empty() {
                out["label"] = json!(label);
            }
            out
        }
        "change_timer" => json!({ "do": one_of("do", &["cancel", "pause", "resume", "restart"])?, "what": one_of("what", &["timer", "alarm"])? }),
        "tell_when" => crate::tellme::validate(m)?,
        "when_do" | "when_ask" => crate::tellme::then::validate(tool, m)?,
        "waiting" => {
            let mut out = json!({ "do": one_of("do", &["list", "stop"])? });
            let by: String = text("for").chars().filter(|c| !c.is_control()).take(80).collect();
            if !by.is_empty() {
                out["for"] = json!(by);
            }
            out
        }
        "catch_up" => json!({ "what": one_of("what", &["missed", "today", "tomorrow"])? }),
        "virtual_desktop" => json!({ "do": one_of("do", &["new", "close"])? }),
        "desk_buddy" => json!({ "do": one_of("do", &["out", "away", "hour", "filmed", "unfilmed", "dock", "left", "right", "bigger", "smaller", "small", "usual", "large", "huge", "giant"])? }),
        "ask_buddy" => {
            let say: String = text("say").chars().filter(|c| !c.is_control()).take(crate::buddy::called::MAX).collect();
            if say.is_empty() {
                return Err("say must not be empty".into());
            }
            json!({ "say": say, "make": m.get("make") == Some(&json!(true)), "aloud": m.get("aloud") == Some(&json!(true)) })
        }
        "power" => json!({ "do": one_of("do", &["sleep", "restart", "shutdown", "signout"])? }),
        _ => return Err("unknown tool".into()),
    })
}

/// "spotify" as "Spotify"; a name with a capital already keeps its own.
pub fn shown(name: &str) -> String {
    if name.chars().any(char::is_uppercase) {
        return name.to_string();
    }
    let words = name.split(' ').map(|w| {
        let mut c = w.chars();
        c.next().map_or(String::new(), |f| f.to_uppercase().collect::<String>() + c.as_str())
    });
    words.collect::<Vec<_>>().join(" ")
}

fn capital(text: &str) -> String {
    let mut c = text.chars();
    c.next().map_or(String::new(), |f| f.to_uppercase().collect::<String>() + c.as_str())
}

fn the_app(name: &str) -> String {
    if name == "focused" { "this app".into() } else { shown(name) }
}

/// "7:30 am", or "07:30" for a 24-hour clock.
pub fn clock(hour: i64, minute: i64, day24: bool) -> String {
    if day24 {
        return format!("{hour:02}:{minute:02}");
    }
    format!("{}:{minute:02} {}", if hour % 12 == 0 { 12 } else { hour % 12 }, if hour < 12 { "am" } else { "pm" })
}

/// " every day", " on weekdays", or nothing.
pub fn days_words(days: i64) -> String {
    match days {
        0 => String::new(),
        0x7F => " every day".into(),
        0x1F => " on weekdays".into(),
        0x60 => " at weekends".into(),
        d => {
            let on: Vec<String> = DAYS.iter().enumerate().filter(|(i, _)| d & (1 << i) != 0).map(|(_, n)| format!("{}s", capital(n))).collect();
            match on.split_last() {
                Some((last, rest)) if !rest.is_empty() => format!(" on {} and {last}", rest.join(", ")),
                _ => format!(" on {}", on.concat()),
            }
        }
    }
}

/// " tomorrow", " on Friday", or nothing.
fn day_words(day: &str) -> String {
    match day {
        "" => String::new(),
        "today" | "tomorrow" => format!(" {day}"),
        d => format!(" on {}", capital(d)),
    }
}

fn searched(id: &str) -> &'static (&'static str, &'static [&'static str], &'static str, &'static str) {
    SEARCHES.iter().find(|(i, ..)| *i == id).unwrap_or(&SEARCHES[0])
}

pub fn describe(tool: &str, args: &Value) -> String {
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    let n = |k: &str| args.get(k).and_then(Value::as_i64);
    let b = |k: &str| args.get(k).and_then(Value::as_bool);
    match tool {
        "change_setting" => said::describe(args),
        "control_music" if !s("app").is_empty() => {
            let app = player(&s("app")).map_or_else(|| shown(&s("app")), |(_, n)| n.to_string());
            match s("do").as_str() {
                "pause" => format!("Pause {app}"),
                "next" => format!("Play the next song on {app}"),
                "previous" => format!("Play the previous song on {app}"),
                _ => format!("Play {app}"),
            }
        }
        "control_music" => match s("do").as_str() {
            "pause" => "Pause what's playing",
            "next" => "Play the next song",
            "previous" => "Play the previous song",
            _ => "Play",
        }
        .into(),
        "app_volume" => {
            let app = the_app(&s("name"));
            match (b("muted"), n("level"), n("delta")) {
                (Some(true), ..) => format!("Mute {app}"),
                (Some(false), ..) => format!("Unmute {app}"),
                (_, Some(l), _) => format!("Set {app} to {l}%"),
                (_, _, Some(d)) if d < 0 => format!("Turn {app} down"),
                _ => format!("Turn {app} up"),
            }
        }
        "switch_sound" => format!("Play sound through {}", s("name")),
        "set_radio" => format!("Turn {} {}", if b("on") == Some(true) { "on" } else { "off" }, if s("kind") == "wifi" { "Wi-Fi" } else { "Bluetooth" }),
        "desktop_icons" => if b("shown") == Some(true) { "Show your desktop icons" } else { "Hide your desktop icons" }.into(),
        "show_taskbar" => "Show the Windows taskbar".into(),
        "hide_taskbar" => "Hide the Windows taskbar while Lens runs".into(),
        "pin_app" if b("on") == Some(false) => format!("Take {} off the Dock", the_app(&s("name"))),
        "pin_app" => format!("Pin {} to the Dock", the_app(&s("name"))),
        "take_screenshot" => match s("what").as_str() {
            "window" => "Snip a window",
            "monitor" | "all" => "Snip the screen",
            "last" => "Snip the same place again",
            "freeform" => "Snip a freeform shape",
            "record" => "Record the screen",
            "stop" => "Stop recording",
            _ => "Take a screenshot",
        }
        .into(),
        "web_search" if s("where") == "directions" => format!("Get directions to {}", s("query")),
        "web_search" => format!("Search {} for \"{}\"", searched(&s("where")).2, s("query")),
        "open_site" => format!("Open {}", s("site")),
        "set_alarm" => {
            let (h, m) = (n("hour").unwrap_or(0), n("minute").unwrap_or(0));
            let at = if b("either") == Some(true) { format!("{h}:{m:02}") } else { clock(h, m, false) };
            let when = format!("{at}{}{}", days_words(n("days").unwrap_or(0)), day_words(&s("day")));
            if s("label").is_empty() { format!("Set an alarm for {when}") } else { format!("Set an alarm for {when}: {}", s("label")) }
        }
        "change_timer" => {
            let what = if s("what") == "alarm" { "alarm" } else { "timer" };
            format!("{} the {what}", capital(&s("do")))
        }
        "tell_when" => crate::tellme::describe(args),
        "when_do" | "when_ask" => crate::tellme::then::describe(args),
        "catch_up" => match s("what").as_str() {
            "missed" => "Say what you missed".into(),
            day => format!("Say what {day} looks like"),
        },
        "waiting" => match (s("do").as_str(), s("for").as_str()) {
            ("list", _) => "Say what Lens is waiting for".into(),
            (_, "") => "Stop waiting".into(),
            (_, by) => format!("Stop waiting for {by}"),
        },
        "virtual_desktop" => if s("do") == "close" { "Close this desktop" } else { "Open a new desktop" }.into(),
        "desk_buddy" => match s("do").as_str() {
            "out" => "Put Buddy on your desktop",
            "hour" => "Hide Buddy for an hour",
            "filmed" => "Show Buddy in screenshots and recordings",
            "unfilmed" => "Keep Buddy out of screenshots and recordings",
            "dock" => "Have Buddy peek over the Dock",
            "left" => "Have Buddy peek out from the left",
            "right" => "Have Buddy peek out from the right",
            "bigger" => "Make Buddy bigger",
            "smaller" => "Make Buddy smaller",
            "usual" => "Put Buddy back to its usual size",
            size @ ("small" | "large" | "huge" | "giant") => return format!("Make Buddy {size}"),
            _ => "Put Buddy away",
        }
        .into(),
        "ask_buddy" if args["make"] == json!(true) => format!("Make Buddy {}", super::privacy::cap(&s("say"), 60)),
        "ask_buddy" => format!("Ask Buddy \"{}\"", super::privacy::cap(&s("say"), 60)),
        "power" => match s("do").as_str() {
            "sleep" => "Put the PC to sleep",
            "restart" => "Restart the PC",
            "shutdown" => "Shut down the PC",
            _ => "Sign out of Windows",
        }
        .into(),
        other => format!("Run {other}"),
    }
}

/// The address a call opens, for the safety check that knows look-alike sites.
pub fn url(tool: &str, args: &Value) -> Option<String> {
    let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("");
    match tool {
        "open_site" => address(s("site")),
        "web_search" => Some(format!("{}{}", searched(s("where")).3, urlencode(s("query")))),
        _ => None,
    }
}

// ---------------------------------------------------------------------------------------------
// Choosing (pure, so it can be tested)
// ---------------------------------------------------------------------------------------------

/// The hour an alarm rings at when they didn't say which half of the day: the next one to come.
pub fn next_half(hour: i64, minute: i64, now_min: i64) -> i64 {
    let wait = |h: i64| (h * 60 + minute - now_min - 1).rem_euclid(1440);
    let (a, b) = (hour % 12, hour % 12 + 12);
    if wait(a) <= wait(b) { a } else { b }
}

/// How many days it is until the day somebody named. `today` counts Monday as 0; `ahead`: the time is
/// still to come today, so on a Friday "on Friday" can mean now.
pub fn days_until(day: &str, today: i64, ahead: bool) -> i64 {
    match DAYS.iter().position(|d| *d == day) {
        Some(i) => match (i as i64 - today).rem_euclid(7) {
            0 if !ahead => 7,
            days => days,
        },
        None => i64::from(day == "tomorrow"),
    }
}

/// Which timer (or alarm) is meant: one that is ringing, else the next to ring. For Resume, one
/// that is paused.
pub fn which_timer<'a>(items: &'a [crate::coreapps::timers::TimerItem], what: &str, todo: &str) -> Option<&'a crate::coreapps::timers::TimerItem> {
    use crate::coreapps::timers::TimerKind;
    items
        .iter()
        .filter(|t| (t.kind == TimerKind::Alarm) == (what == "alarm"))
        .filter(|t| match todo {
            "pause" => t.ends_at_ms.is_some(),
            "resume" => t.paused && !t.done,
            _ => true,
        })
        .min_by_key(|t| (!t.done, t.ends_at_ms.unwrap_or(i64::MAX), t.id))
}

/// The speaker or headset a name means. People say "headphones" for a headset with a maker's name.
pub fn which_sound<'a, T>(name: &str, devices: &'a [(String, T)]) -> Option<&'a (String, T)> {
    const KINDS: [&[&str]; 3] = [
        &["headphone", "headset", "earphone", "earbud", "airpod", "buds", "hands-free", "wh-", "wf-"],
        &["speaker", "soundbar"],
        &["tv", "television", "hdmi", "monitor", "display", "nvidia", "high definition"],
    ];
    if let Some(d) = super::tools::lens::best_match(name, devices) {
        return Some(d);
    }
    let q = name.to_lowercase();
    let kind = KINDS.iter().find(|k| k.iter().any(|w| q.contains(w)))?;
    devices.iter().find(|(n, _)| kind.iter().any(|w| n.to_lowercase().contains(w)))
}

/// The sound of an app: every session of it. "google chrome" is the session called Chrome.
pub fn which_sessions(name: &str, sessions: &[(String, u32)]) -> Vec<u32> {
    let q = name.to_lowercase();
    let found = super::tools::lens::best_match(name, sessions).or_else(|| sessions.iter().find(|(n, _)| n.len() > 2 && q.split(' ').any(|w| w == n.to_lowercase())));
    found.map(|(n, _)| sessions.iter().filter(|(m, _)| m.eq_ignore_ascii_case(n)).map(|(_, pid)| *pid).collect()).unwrap_or_default()
}

/// What a name opens when it isn't an app in the Start menu.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Named {
    Lens(LensWindow, &'static str),
    Place(&'static str, &'static str),
    Site(&'static str, &'static str),
}

/// An app with exactly this name comes before a folder or a website ("Files", "Spotify"), and a
/// website before an app that only starts with it ("youtube" isn't YouTube Music).
pub fn named(name: &str, apps: &[(String, String)]) -> Option<Named> {
    if let Some((w, shown)) = lens_window(name) {
        return Some(Named::Lens(w, shown));
    }
    let q = name.trim().to_lowercase();
    if apps.iter().any(|(n, _)| n.to_lowercase().trim_end_matches(" desktop") == q) {
        return None;
    }
    if let Some((target, shown)) = place(name) {
        return Some(Named::Place(target, shown));
    }
    if let Some((address, shown)) = site(name) {
        return Some(Named::Site(address, shown));
    }
    let player = q == "music" && super::tools::lens::best_match(name, apps).is_none();
    player.then_some(Named::Lens(LensWindow::Surface("nowplaying"), "Lens Music"))
}

pub mod host {
    //! Doing it, with Lens's own commands.

    use super::*;
    use crate::ai::calc::describe_duration;
    use crate::ai::tools::lens::best_match;
    use crate::commands;
    use crate::config::PinnedApp;
    use crate::control::lens::{engine, run_internal, LensDesktop};
    use crate::control::tools::Desktop as _;
    use crate::presence::{pause::Origin, tool::current_origin};
    use tauri::{AppHandle, Manager};

    type Did = Result<(String, Option<String>), String>;

    /// Runs one (already checked). Gives back what to say, and the undo id when there is one.
    pub fn run(app: &AppHandle, tool: &str, args: &Value) -> Did {
        if current_origin() != Origin::Person {
            return Err(NOT_FOR_AI.into());
        }
        match tool {
            // These go through `lens_set`, which shows the step and keeps its undo.
            "change_setting" => return change_setting(app, args),
            "pin_app" => return pin_app(app, args["name"].as_str().unwrap_or(""), args["on"] == json!(true)),
            "show_taskbar" | "hide_taskbar" => return taskbar(app, tool == "hide_taskbar"),
            // Showing the step would put it in the picture.
            "take_screenshot" => {}
            _ => crate::presence::before_tool(app, tool, args, &describe(tool, args))?,
        }
        act(app, tool, args).map(|said| (said, None))
    }

    fn values(app: &AppHandle, paths: &[String]) -> Result<Value, String> {
        let d = LensDesktop::new(app, "internal");
        engine().get(d.as_stores(), paths).map(|v| v["values"].clone())
    }

    fn set(app: &AppHandle, changes: Map<String, Value>) -> Result<Option<String>, String> {
        run_internal(app, "internal", "lens_set", &json!({ "changes": changes })).map(|o| o.undo_id)
    }

    fn change_setting(app: &AppHandle, args: &Value) -> Did {
        let now = values(app, &said::reads(args))?;
        let (changes, line) = said::change(args, &|path| now[path].clone())?;
        let undo = if changes.is_empty() { None } else { set(app, changes)? };
        Ok((line, undo))
    }

    fn taskbar(app: &AppHandle, hide: bool) -> Did {
        const PATH: &str = "func.hideNativeTaskbar";
        if values(app, &[PATH.into()])?[PATH] == json!(hide) {
            return Ok((if hide { "The Windows taskbar is hidden already." } else { "The Windows taskbar isn't hidden." }.into(), None));
        }
        let undo = set(app, Map::from_iter([(PATH.to_string(), json!(hide))]))?;
        Ok((if hide { "The Windows taskbar is hidden while Lens runs. Say \"show the taskbar\" to have it back." } else { "The Windows taskbar is back." }.into(), undo))
    }

    /// The app in front, or the one behind Lens's own window when this was typed in one.
    fn front_app() -> Option<crate::win_windows::RunningWindow> {
        let front = crate::voice::winops::resolve_window("focused").ok()?;
        crate::win_windows::list_running_windows().into_iter().find(|w| w.hwnd == front)
    }

    /// The app to pin: its name, and what to open. Only something Windows lists as an app, or one
    /// of Lens's own.
    fn to_pin(name: &str) -> Result<(String, String), String> {
        if name == "focused" {
            let front = front_app().filter(|w| !w.exe_path.is_empty()).ok_or("Open the app first, then ask again.")?;
            return Ok((capital(front.process_name.trim_end_matches(".exe")), front.exe_path));
        }
        if let Some(a) = crate::coreapps::voice_target(name).and_then(crate::coreapps::by_id) {
            return Ok((a.title.to_string(), format!("{}{}", crate::coreapps::PIN_PREFIX, a.id)));
        }
        match lens_window(name) {
            Some((LensWindow::Browser, shown)) => return Ok((shown.into(), crate::coreapps::BROWSER_PIN.into())),
            Some((LensWindow::Surface("apps"), shown)) => return Ok((shown.into(), crate::coreapps::STORE_PIN.into())),
            _ => {}
        }
        let apps: Vec<(String, String)> = crate::sys_telemetry::scan_start_menu_apps().into_iter().map(|a| (a.name, a.path)).collect();
        best_match(name, &apps).cloned().ok_or_else(|| format!("No installed app called \"{}\".", shown(name)))
    }

    fn pin_app(app: &AppHandle, name: &str, on: bool) -> Did {
        const PATH: &str = "dock.pinnedApps";
        let mut pins: Vec<PinnedApp> = serde_json::from_value(values(app, &[PATH.into()])?[PATH].clone()).map_err(|_| "Lens couldn't read the Dock's apps.")?;
        let line = if on {
            let (name, path) = to_pin(name)?;
            if pins.iter().any(|p| p.path.eq_ignore_ascii_case(&path) || p.name.eq_ignore_ascii_case(&name)) {
                return Ok((format!("{name} is in the Dock already."), None));
            }
            pins.push(PinnedApp { id: format!("said-{}", crate::coreapps::now_ms()), name: name.clone(), path, icon_hint: None });
            format!("{name} is in the Dock now.")
        } else {
            let wanted = if name == "focused" { to_pin(name)?.0 } else { name.to_string() };
            let names: Vec<(String, usize)> = pins.iter().enumerate().map(|(i, p)| (p.name.clone(), i)).collect();
            let (_, at) = best_match(&wanted, &names).ok_or_else(|| format!("The Dock has no app called \"{}\".", shown(&wanted)))?;
            format!("{} is off the Dock now.", pins.remove(*at).name)
        };
        let undo = set(app, Map::from_iter([(PATH.to_string(), json!(pins))]))?;
        Ok((line, undo))
    }

    fn desk_buddy(app: &AppHandle, todo: &str) -> Result<String, String> {
        use crate::buddy::desk;
        use crate::buddy::edge::{step, Side, STEPS};
        let now = desk::buddy_desk().ok_or("This Lens has no Buddy.")?;
        let side = match todo {
            "dock" => Some(Side::Bottom),
            "left" => Some(Side::Left),
            "right" => Some(Side::Right),
            _ => None,
        };
        if side.is_some() {
            let went = desk::buddy_desk_peek(app.clone(), side);
            return if went { Ok("Buddy is peeking out from there.".into()) } else { Err("There's nothing there for Buddy to hide behind.".into()) };
        }
        Ok(match (todo, now.on) {
            ("filmed", _) => {
                desk::buddy_desk_film(app.clone(), true);
                "Screenshots and recordings show Buddy now."
            }
            ("unfilmed", _) => {
                desk::buddy_desk_film(app.clone(), false);
                "Buddy is left out of screenshots and recordings now."
            }
            ("bigger" | "smaller" | "small" | "usual" | "large" | "huge" | "giant", true) => {
                let size = STEPS.iter().find(|(name, _)| *name == todo).map_or_else(|| step(now.big, todo == "bigger"), |(_, big)| *big);
                if (size - now.big).abs() < 0.01 {
                    match todo {
                        "bigger" | "giant" => "That's as big as Buddy gets.",
                        "smaller" | "small" => "That's as small as Buddy gets.",
                        _ => "Buddy is that size already.",
                    }
                } else {
                    desk::buddy_desk_size(app.clone(), size);
                    if size > now.big { "Buddy is bigger now." } else { "Buddy is smaller now." }
                }
            }
            ("out", true) if desk::buddy_desk_peek(app.clone(), None) => "Buddy is out in the open.",
            ("out", true) => "Buddy is on your desktop already.",
            ("out", false) => {
                desk::buddy_desk_set(app.clone(), true);
                "Buddy is on your desktop."
            }
            (_, false) => "Buddy isn't on your desktop.",
            ("hour", true) => {
                desk::buddy_desk_rest(app.clone());
                "Buddy is hidden for an hour. Say \"show Buddy\" to have it back sooner."
            }
            (_, true) => {
                desk::buddy_desk_set(app.clone(), false);
                "Buddy is put away. Say \"show Buddy\" to have it back."
            }
        }
        .into())
    }

    fn act(app: &AppHandle, tool: &str, args: &Value) -> Result<String, String> {
        let s = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or("").to_string();
        let n = |k: &str| args.get(k).and_then(Value::as_i64);
        let b = |k: &str| args.get(k).and_then(Value::as_bool).unwrap_or(false);
        match tool {
            "control_music" => match player(&s("app")) {
                Some((ids, shown)) => music_in(app, &s("do"), &s("app"), ids, shown),
                None => music(&s("do")),
            },
            "app_volume" => app_volume(&s("name"), args.get("muted").and_then(Value::as_bool), n("level"), n("delta")),
            "switch_sound" => {
                let devices: Vec<(String, String)> = crate::win_system_modules::list_audio_devices("render").devices.into_iter().map(|d| (d.name, d.id)).collect();
                let (name, id) = which_sound(&s("name"), &devices).ok_or_else(|| format!("Lens can't find \"{}\" among your sound devices.", s("name")))?;
                crate::win_system_modules::set_default_audio_device(id)?;
                Ok(format!("Sound plays through {name} now."))
            }
            "set_radio" => {
                crate::win_system_modules::set_radio(&s("kind"), b("on"))?;
                Ok(format!("{} is {}.", if s("kind") == "wifi" { "Wi-Fi" } else { "Bluetooth" }, if b("on") { "on" } else { "off" }))
            }
            "desktop_icons" => {
                let hidden = commands::surfaces::set_desktop_icons_hidden_cmd(!b("shown"));
                Ok(if hidden { "Your desktop icons are hidden. Nothing was moved or deleted. Say \"show the desktop icons\" to have them back." } else { "Your desktop icons are showing." }.into())
            }
            "take_screenshot" => snip(app, &s("what")),
            "web_search" | "open_site" => {
                let address = url(tool, args).ok_or("That isn't a website.")?;
                crate::win_windows::launch_path(&address)?;
                Ok(match tool {
                    "open_site" => format!("Opened {}.", s("site")),
                    _ if s("where") == "directions" => format!("Directions to {} are open in your browser.", s("query")),
                    _ => format!("Searching {} for \"{}\".", searched(&s("where")).2, s("query")),
                })
            }
            "set_alarm" => set_alarm(app, args),
            "change_timer" => change_timer(app, &s("do"), &s("what")),
            "tell_when" => crate::tellme::watch::ask(app, args),
            "when_do" | "when_ask" => crate::tellme::watch::put_off(app, args),
            "waiting" if s("do") == "list" => Ok(crate::tellme::watch::words()),
            "waiting" => Ok(crate::tellme::watch::stop(app, &s("for"))),
            "catch_up" => crate::catch_up::say(app, &s("what")),
            "virtual_desktop" if s("do") == "close" => {
                let before = crate::win_workspaces::read_virtual_desktops().map_or(1, |d| d.ids.len());
                if before < 2 {
                    return Err("This is the only desktop, so it stays.".into());
                }
                commands::workspaces::switch_virtual_desktop_cmd("close".into());
                Ok("Closed this desktop. Its windows moved to the one beside it.".into())
            }
            "virtual_desktop" => {
                commands::workspaces::switch_virtual_desktop_cmd("new".into());
                Ok("Here is a new desktop. Say \"close this desktop\" when you're done with it.".into())
            }
            "desk_buddy" => desk_buddy(app, &s("do")),
            "ask_buddy" => crate::buddy::called::tell(app, crate::buddy::called::Called { say: s("say"), make: b("make"), aloud: b("aloud") }).map(str::to_string),
            "power" => {
                commands::power::power_action_cmd(s("do"))?;
                Ok(match s("do").as_str() {
                    "sleep" => "Good night.",
                    "restart" => "Restarting. An app with unsaved work asks you first.",
                    "shutdown" => "Shutting down. An app with unsaved work asks you first.",
                    _ => "Signing out. An app with unsaved work asks you first.",
                }
                .into())
            }
            other => Err(format!("Lens can't run \"{other}\".")),
        }
    }

    fn song(m: &crate::win_media::MediaNowPlaying) -> String {
        match (m.title.trim(), m.artist.trim()) {
            ("", _) => "it".to_string(),
            (t, "") => t.to_string(),
            (t, a) => format!("{t} by {a}"),
        }
    }

    /// Plays, pauses or skips in one app, whatever else is playing.
    fn music_in(app: &AppHandle, todo: &str, name: &str, ids: &[&str], shown: &str) -> Result<String, String> {
        use crate::win_media::{app_now_playing, app_media_control};
        let Some(before) = app_now_playing(ids) else {
            if todo != "play" {
                return Err(format!("{shown} isn't playing anything."));
            }
            use crate::ai::tools::{lens::LensToolHost, ToolHost as _};
            LensToolHost { app: app.clone() }.run("launch_app", &json!({ "name": name }))?;
            return Ok(format!("{shown} had nothing playing, so Lens opened it. Pick something there."));
        };
        let did = match todo {
            "play" if before.is_playing => return Ok(format!("{shown} is playing {}.", song(&before))),
            "pause" if !before.is_playing => return Ok(format!("{shown} is paused.")),
            "play" | "pause" => app_media_control(ids, "play_pause"),
            "next" => app_media_control(ids, "next"),
            _ => app_media_control(ids, "prev"),
        };
        if !did {
            return Err(format!("{shown} didn't take that."));
        }
        Ok(match todo {
            "play" => format!("Playing {} on {shown}.", song(&before)),
            "pause" => format!("Paused {shown}."),
            "next" => format!("Skipped on {shown}."),
            _ => format!("Back a song on {shown}."),
        })
    }

    fn music(todo: &str) -> Result<String, String> {
        use crate::win_media::{get_media_now_playing as now, media_control_action};
        let before = now();
        if !before.has_session {
            return Err("Nothing is playing. Start something first, then Lens can pause and skip it.".into());
        }
        match todo {
            "play" if before.is_playing => return Ok(format!("{} is playing.", capital(&song(&before)))),
            "pause" if !before.is_playing => return Ok("It's paused.".into()),
            "play" | "pause" => {
                media_control_action("play_pause", None);
                return Ok(if todo == "play" { format!("Playing {}.", song(&before)) } else { "Paused.".into() });
            }
            _ => media_control_action(if todo == "next" { "next" } else { "prev" }, None),
        }
        // Say the new song once the player has it.
        for _ in 0..10 {
            std::thread::sleep(std::time::Duration::from_millis(150));
            let m = now();
            if !m.title.is_empty() && m.title != before.title {
                return Ok(format!("Playing {}.", song(&m)));
            }
        }
        Ok(if todo == "next" { "Skipped." } else { "Back to the start." }.into())
    }

    fn app_volume(name: &str, muted: Option<bool>, level: Option<i64>, delta: Option<i64>) -> Result<String, String> {
        let name = if name == "focused" {
            front_app().ok_or("No app is in front.")?.process_name.trim_end_matches(".exe").to_string()
        } else {
            name.to_string()
        };
        let sessions = crate::win_quick_settings::list_audio_sessions();
        let named: Vec<(String, u32)> = sessions.iter().filter(|s| s.pid != 0).map(|s| (s.name.clone(), s.pid)).collect();
        let pids = which_sessions(&name, &named);
        let app = sessions.iter().find(|s| pids.contains(&s.pid)).ok_or_else(|| format!("{} isn't making any sound right now.", shown(&name)))?;
        let to = level.or_else(|| delta.map(|d| app.volume as i64 + d)).map(|v| v.clamp(0, 100) as u32);
        for pid in &pids {
            // Turning an app up also unmutes it.
            crate::win_quick_settings::set_app_audio(*pid, to, muted.or((to > Some(app.volume)).then_some(false)))?;
        }
        Ok(match (muted, to) {
            (Some(true), _) => format!("{} is muted.", app.name),
            (Some(false), _) => format!("{} isn't muted now.", app.name),
            (_, Some(v)) => format!("{} is at {v}% now.", app.name),
            _ => format!("{} is the same.", app.name),
        })
    }

    fn snip(app: &AppHandle, what: &str) -> Result<String, String> {
        if what == "stop" {
            let was_on = commands::snip::snip_record_state().recording;
            return recording_stopped(was_on, &commands::snip::snip_record_stop(app.clone()).map_err(|_| "Nothing is being recorded.")?);
        }
        let mode = (what != "any").then(|| what.to_string());
        commands::snip::snip_start(app.clone(), mode, None)?;
        Ok(match what {
            "window" => "Click the window you want.",
            "monitor" | "all" => "Click the screen you want.",
            "last" => "Snipped the same place again.",
            "record" => "Pick what to record. Say \"stop recording\" when you're done.",
            _ => "Drag over what you want.",
        }
        .into())
    }

    fn set_alarm(app: &AppHandle, args: &Value) -> Result<String, String> {
        let int = |k: &str| args.get(k).and_then(Value::as_i64).unwrap_or(0);
        let label = args.get("label").and_then(Value::as_str).unwrap_or("");
        let now = crate::feeds::local_minutes() as i64;
        let (minute, days) = (int("minute"), int("days"));
        let hour = if args["either"] == json!(true) { next_half(int("hour"), minute, now) } else { int("hour") };
        let zone = crate::coreapps::local_offset_min().unwrap_or(0);
        let at = clock(hour, minute, crate::config::snapshot().top_bar.clock_hours == "24");
        let day = args.get("day").and_then(Value::as_str).unwrap_or("");
        let when = if day.is_empty() {
            commands::coreapps::coreapp_alarm_add(app.clone(), capital(label), hour as u8, minute as u8, days as u8, zone)?;
            if days != 0 { days_words(days) } else { format!(", {} from now", describe_duration((hour * 60 + minute - now - 1).rem_euclid(1440) as u64 * 60 + 60)) }
        } else {
            let in_days = days_until(day, crate::coreapps::timers::weekday(crate::coreapps::now_ms(), zone), hour * 60 + minute > now);
            commands::coreapps::alarm_on(app.clone(), capital(label), hour as u8, minute as u8, in_days, zone).map_err(|e| if day == "today" { format!("{at} has gone by today.") } else { e })?;
            day_words(day)
        };
        Ok(if label.is_empty() || label == "Wake up" { format!("Your alarm is set for {at}{when}.") } else { format!("Lens will remind you at {at}{when}: {label}.") })
    }

    fn change_timer(app: &AppHandle, todo: &str, what: &str) -> Result<String, String> {
        let items = commands::coreapps::coreapp_timers(app.clone());
        let Some(t) = which_timer(&items, what, todo) else {
            return Err(match (what, todo) {
                ("alarm", _) => "You have no alarm set.",
                (_, "resume") => "No timer is paused.",
                (_, "pause") => "No timer is running.",
                _ => "You have no timer.",
            }
            .into());
        };
        let repeats = t.weekdays != 0;
        // A repeating alarm is switched off, never deleted: they set it up once for every week.
        let action = match todo {
            "cancel" if repeats => "pause",
            "cancel" => "remove",
            other => other,
        };
        let day24 = crate::config::snapshot().top_bar.clock_hours == "24";
        let mut name = if what == "alarm" { format!("the {} alarm", clock(t.hour as i64, t.minute as i64, day24)) } else { format!("the {} timer", describe_duration((t.duration_ms / 1000).max(0) as u64)) };
        if !["", "Timer", "Alarm", "Focus", "Wake up"].contains(&t.label.as_str()) {
            name.push_str(&format!(", {}", t.label));
        }
        let id = t.id;
        commands::coreapps::coreapp_timer_action(app.clone(), id, action.into())?;
        Ok(match (todo, repeats) {
            ("cancel", true) => format!("{} is off. Turn it back on in Lens Timer.", capital(&name)),
            ("cancel", _) => format!("Cancelled {name}."),
            ("pause", _) => format!("Paused {name}."),
            ("resume", _) => format!("{} is running again.", capital(&name)),
            _ => format!("{} started over.", capital(&name)),
        })
    }

    /// Opens one of Lens's own windows.
    pub fn open_lens(app: &AppHandle, w: LensWindow) -> Result<(), String> {
        let surface = |label: &'static str| {
            let h = app.clone();
            crate::app::mainwatch::on_main(app, "a plain command", move || commands::surfaces::open_surface(h.clone(), h.state(), label.into())).map_err(|e| e.to_string())
        };
        match w {
            LensWindow::Surface(label) => surface(label),
            LensWindow::Panel(tab) => {
                let h = app.clone();
                let section = (tab == "calendar").then(|| tab.to_string());
                crate::app::mainwatch::on_main(app, "a plain command", move || commands::surfaces::open_quicksettings_tab_cmd(h.clone(), h.state(), tab.into(), section, None)).map_err(|e| e.to_string())
            }
            LensWindow::Search => {
                let h = app.clone();
                crate::app::mainwatch::on_main(app, "a plain command", move || commands::surfaces::search_key(h)).map_err(|e| e.to_string())
            }
            LensWindow::Command | LensWindow::Shelf => {
                let h = app.clone();
                let open = if w == LensWindow::Shelf { json!({ "layout": "full", "mode": "shelf" }) } else { json!({ "layout": "full" }) };
                crate::app::mainwatch::on_main(app, "a plain command", move || crate::app::integration::show_command(&h, open)).map_err(|e| e.to_string())
            }
            LensWindow::Home => commands::dashboard::open_dashboard(app.clone()),
            LensWindow::Magic => commands::lens_magic::open_lens_magic(app),
            LensWindow::Browser => {
                let h = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = commands::browser::browser_open(h, None, Some("lens".into())).await {
                        eprintln!("[Lens UI] Lens Browser: {e}");
                    }
                });
                Ok(())
            }
            LensWindow::Snip => commands::snip::snip_start(app.clone(), None, None),
            LensWindow::BackdropLab => {
                let h = app.clone();
                crate::app::mainwatch::on_main(app, "a plain command", move || {
                    if let Err(e) = commands::studio::open(&h, Some("backdrop")) {
                        eprintln!("[Lens UI] Backdrop Lab: {e}");
                    }
                })
                .map_err(|e| e.to_string())
            }
        }
    }

    /// Opens what a name means where the Start menu isn't the answer: one of Lens's own windows, one
    /// of the person's folders, a part of Windows, or a website. `None`: it's an app in the Start
    /// menu (`apps`), or nothing Lens knows.
    pub fn open_named(app: &AppHandle, name: &str, apps: &[(String, String)]) -> Option<Result<String, String>> {
        Some(match named(name, apps)? {
            Named::Lens(w, shown) => open_lens(app, w).map(|_| format!("Opened {shown}.")),
            Named::Site(address, shown) => crate::win_windows::launch_path(address).map(|_| format!("Opened {shown} in your browser.")),
            Named::Place(target, shown) => {
                let path = match target.strip_prefix("folder:") {
                    Some(folder) => crate::desktop_shortcut::known_folder(folder).map(|p| p.to_string_lossy().to_string()),
                    None => Some(target.to_string()),
                };
                match path {
                    Some(p) => crate::win_windows::launch_path(&p).map(|_| format!("Opened {shown}.")),
                    None => Err(format!("Windows doesn't say where {shown} is.")),
                }
            }
        })
    }
}

/// What Lens says after "stop recording": `was_on`, whether one was going when it was said, and what became of it.
fn recording_stopped(was_on: bool, end: &crate::commands::snip::RecordState) -> Result<String, String> {
    match (&end.path, end.message.as_str()) {
        (None, "Saving…") => Ok("Lens is still saving the recording.".into()),
        (Some(_), _) if !was_on => Err("Nothing is being recorded. The last recording is saved.".into()),
        _ if !was_on => Err("Nothing is being recorded.".into()),
        (Some(_), "Saved") => Ok("The recording is saved.".into()),
        (Some(_), crate::snip::record::MAY_NOT_OPEN) => Err(crate::snip::record::MAY_NOT_OPEN.into()),
        (Some(_), said) => Ok(format!("The recording is saved. {said}")),
        (None, said) => Err(said.into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::{intent::normalize, tools};

    #[test]
    fn a_stopped_recording_is_called_saved_only_when_it_was() {
        let end = |was_on: bool, path: Option<&str>, message: &str| {
            recording_stopped(was_on, &crate::commands::snip::RecordState { recording: false, elapsed_ms: 0, path: path.map(String::from), message: message.into(), mic: None, needs_ffmpeg: false })
        };
        assert_eq!(end(true, Some("a.mp4"), "Saved"), Ok("The recording is saved.".into()));
        assert_eq!(end(true, Some("a.mp4"), "The end may be missing."), Ok("The recording is saved. The end may be missing.".into()));
        assert_eq!(end(true, Some("a.mp4"), crate::snip::record::MAY_NOT_OPEN), Err("This recording may not open. Try recording again.".into()));
        assert_eq!(end(true, None, "Nothing was saved. Try recording again."), Err("Nothing was saved. Try recording again.".into()));
        assert_eq!(end(false, None, "Saving…"), Ok("Lens is still saving the recording.".into()));
        // Said again, or long after the last one.
        assert_eq!(end(false, Some("a.mp4"), "Saved"), Err("Nothing is being recorded. The last recording is saved.".into()));
        assert_eq!(end(false, None, "Recording needs ffmpeg"), Err("Nothing is being recorded.".into()));
    }

    /// What people say, the tool it means, and one of its arguments ("" for none).
    const SAID: &[(&str, &str, &str)] = &[
        // Music
        ("pause the music", "control_music", "do=pause"),
        ("stop the music", "control_music", "do=pause"),
        ("Pause.", "control_music", "do=pause"),
        ("play some music", "control_music", "do=play"),
        ("resume the podcast", "control_music", "do=play"),
        ("next song", "control_music", "do=next"),
        ("skip this song", "control_music", "do=next"),
        ("Hey Lens, play the next track please", "control_music", "do=next"),
        ("previous song", "control_music", "do=previous"),
        ("go back a song", "control_music", "do=previous"),
        ("resume", "control_music", "do=play"),
        ("pause spotify", "control_music", "app=spotify"),
        ("play spotify", "control_music", "do=play"),
        ("play some music on spotify", "control_music", "app=spotify"),
        ("pause the video on youtube", "control_music", "app=youtube"),
        ("next song on spotify", "control_music", "do=next"),
        // Focus mode, Do Not Disturb, the night light and calm mode
        ("put me in focus mode", "set_focus_mode", "enabled=true"),
        ("get out of focus mode", "set_focus_mode", "enabled=false"),
        ("no more notifications", "set_dnd", "enabled=true"),
        ("don't disturb me", "set_dnd", "enabled=true"),
        ("mute notifications for an hour", "set_dnd", "minutes=60"),
        ("turn my notifications back on", "set_dnd", "enabled=false"),
        ("night shift on", "set_night_light", "enabled=true"),
        ("turn off the blue light", "set_night_light", "enabled=true"),
        ("turn off the blue light filter", "set_night_light", "enabled=false"),
        ("freeze my wallpaper", "set_calm_mode", "enabled=true"),
        ("let the wallpaper move", "set_calm_mode", "enabled=false"),
        // Windows and desktops
        ("tidy up my windows", "arrange_windows", "layout=smart-group"),
        ("split the screen", "arrange_windows", "layout=split"),
        ("put my windows side by side", "arrange_windows", "layout=split"),
        ("tile the windows in three columns", "arrange_windows", "layout=thirds"),
        ("put the windows in a grid", "arrange_windows", "layout=grid"),
        ("new desktop", "virtual_desktop", "do=new"),
        ("add a virtual desktop", "virtual_desktop", "do=new"),
        ("close this desktop", "virtual_desktop", "do=close"),
        ("desktop right", "switch_workspace", "target=next"),
        ("go to the previous desktop", "switch_workspace", "target=prev"),
        // Everything's sound
        ("mute everything", "set_mute", "muted=true"),
        ("mute the volume", "set_mute", "muted=true"),
        ("unmute the pc", "set_mute", "muted=false"),
        // One app's sound
        ("mute spotify", "app_volume", "name=spotify"),
        ("unmute the discord app", "app_volume", "name=discord"),
        ("mute this app", "app_volume", "name=focused"),
        ("turn chrome down", "app_volume", "delta=-20"),
        ("turn up spotify", "app_volume", "delta=20"),
        ("turn the volume down on chrome", "app_volume", "name=chrome"),
        ("make discord louder", "app_volume", "name=discord"),
        ("turn chrome down a bit", "app_volume", "delta=-10"),
        ("make spotify a lot louder", "app_volume", "delta=40"),
        ("set spotify to 40%", "app_volume", "level=40"),
        ("turn off the sound", "set_mute", "muted=true"),
        ("set the volume of chrome to 25 percent", "app_volume", "level=25"),
        ("spotify volume 60", "app_volume", "level=60"),
        ("turn spotify down to 20%", "app_volume", "level=20"),
        ("turn up chrome by 15", "app_volume", "delta=15"),
        ("turn the volume up to 40", "set_volume", "level=40"),
        ("lower the volume to 20", "set_volume", "level=20"),
        ("turn the volume of chrome down to 10", "app_volume", "name=chrome"),
        ("mute it", "set_mute", "muted=true"),
        // Where sound plays
        ("switch the sound to my headphones", "switch_sound", "name=headphones"),
        ("use the speakers", "switch_sound", "name=speakers"),
        ("play sound through the tv speakers", "switch_sound", "name=tv speakers"),
        ("change the audio output to realtek", "switch_sound", "name=realtek"),
        // Wi-Fi and Bluetooth
        ("turn on bluetooth", "set_radio", "kind=bluetooth"),
        ("turn bluetooth off", "set_radio", "on=false"),
        ("turn off wi-fi", "set_radio", "kind=wifi"),
        ("wifi on", "set_radio", "on=true"),
        // The desktop and the taskbar
        ("hide the desktop icons", "desktop_icons", "shown=false"),
        ("hide the icons on my desktop", "desktop_icons", "shown=false"),
        ("show desktop icons", "desktop_icons", "shown=true"),
        ("make my desktop icons go away", "desktop_icons", "shown=false"),
        ("get my old taskbar back", "show_taskbar", ""),
        ("hide the taskbar", "hide_taskbar", ""),
        ("get rid of the Windows taskbar", "hide_taskbar", ""),
        ("bring back the taskbar", "show_taskbar", ""),
        // Pins
        ("pin spotify to the dock", "pin_app", "name=spotify"),
        ("put chrome in the dock", "pin_app", "on=true"),
        ("pin the notepad app to the dock", "pin_app", "name=notepad"),
        ("keep this in the dock", "pin_app", "name=focused"),
        ("pin notepad", "pin_app", "name=notepad"),
        ("take word off the dock", "pin_app", "on=false"),
        ("remove spotify from the dock", "pin_app", "name=spotify"),
        ("unpin edge", "pin_app", "on=false"),
        // Screenshots
        ("take a screenshot", "take_screenshot", "what=any"),
        ("screenshot", "take_screenshot", "what=any"),
        ("snip part of the screen", "take_screenshot", "what=any"),
        ("screenshot this window", "take_screenshot", "what=window"),
        ("take a screenshot of the whole screen", "take_screenshot", "what=monitor"),
        ("take a screenshot of all my screens", "take_screenshot", "what=all"),
        ("screenshot the same area again", "take_screenshot", "what=last"),
        ("record my screen", "take_screenshot", "what=record"),
        ("start a screen recording", "take_screenshot", "what=record"),
        ("stop recording", "take_screenshot", "what=stop"),
        // The web
        ("search the web for tide times", "web_search", "query=tide times"),
        ("google banana bread", "web_search", "query=banana bread"),
        ("search youtube for cat videos", "web_search", "where=youtube"),
        ("play lo-fi beats on youtube", "web_search", "query=lo-fi beats"),
        ("find a birthday card online", "web_search", "query=a birthday card"),
        ("look up the tallest building", "web_search", "query=the tallest building"),
        ("search wikipedia for color theory", "web_search", "query=color theory"),
        ("directions to the airport", "web_search", "where=directions"),
        ("show me pictures of otters", "web_search", "where=images"),
        ("youtube cat videos", "web_search", "where=youtube"),
        ("show me a map of lisbon", "web_search", "where=maps"),
        ("search the web", "open_site", "site=google.com"),
        ("go to wikipedia.org", "open_site", "site=wikipedia.org"),
        ("open github.com/tauri-apps", "open_site", "site=github.com/tauri-apps"),
        ("go to wikipedia dot org", "open_site", "site=wikipedia.org"),
        // Alarms and timers
        ("set an alarm for 7", "set_alarm", "either=true"),
        ("set an alarm for 7:30 pm", "set_alarm", "hour=19"),
        ("set an alarm for 7 30", "set_alarm", "minute=30"),
        ("alarm at 18:45", "set_alarm", "hour=18"),
        ("wake me up at 6", "set_alarm", "hour=6"),
        ("wake me up at half past 6 tomorrow", "set_alarm", "day=tomorrow"),
        ("wake me up at 7 on saturday", "set_alarm", "day=saturday"),
        ("remind me tomorrow at 9 to call mum", "set_alarm", "label=call mum"),
        ("set an alarm for tomorrow at 3", "set_alarm", "hour=15"),
        ("remind me to pay rent on friday at 5pm", "set_alarm", "day=friday"),
        ("remind me at 9 to plan tomorrow", "set_alarm", "label=plan tomorrow"),
        ("remind me today at 5 to ring the vet", "set_alarm", "day=today"),
        ("set an alarm for quarter to 8 in the morning", "set_alarm", "minute=45"),
        ("set an alarm for 9am called gym", "set_alarm", "label=gym"),
        ("set an alarm for 7 on weekdays", "set_alarm", "days=31"),
        ("wake me up at 7 every day", "set_alarm", "days=127"),
        ("remind me to call mum at 5pm", "set_alarm", "label=call mum"),
        ("remind me at noon to eat", "set_alarm", "hour=12"),
        ("cancel the timer", "change_timer", "do=cancel"),
        ("pause my timer", "change_timer", "do=pause"),
        ("resume the timer", "change_timer", "do=resume"),
        ("turn off the alarm", "change_timer", "what=alarm"),
        // Tell me when (ai/tell.rs has the rest)
        ("tell me when the download is done", "tell_when", "what=download"),
        ("what are you waiting for", "waiting", "do=list"),
        ("stop waiting", "waiting", "do=stop"),
        // What did I miss (ai/day.rs has the rest)
        ("what did i miss while i was away", "catch_up", "what=missed"),
        ("what's my day like", "catch_up", "what=today"),
        ("what's on tomorrow", "catch_up", "what=tomorrow"),
        ("keep the pc on", "waiting", "for=shutdown"),
        // And what follows then (ai/once.rs has the rest)
        ("pause the music when blender closes", "when_do", ""),
        ("when the download is done, shut down my pc", "when_ask", ""),
        ("snooze", "start_timer", "seconds=600"),
        // Power
        ("put the computer to sleep", "power", "do=sleep"),
        ("restart my pc", "power", "do=restart"),
        ("shut down my pc", "power", "do=shutdown"),
        ("turn off the computer", "power", "do=shutdown"),
        ("shut the pc down", "power", "do=shutdown"),
        ("log out", "power", "do=signout"),
    ];

    fn said(text: &str) -> Option<RawIntent> {
        crate::ai::intent::parse(text)
    }

    fn arg(i: &RawIntent, spec: &str) -> bool {
        let Some((k, want)) = spec.split_once('=') else { return true };
        i.args.iter().find(|(n, _)| *n == k).is_some_and(|(_, v)| match v {
            ArgV::S(s) => s == want,
            ArgV::N(n) => (*n as i64).to_string() == want,
            ArgV::B(b) => b.to_string() == want,
            ArgV::J(j) => j.to_string().contains(want),
        })
    }

    #[test]
    fn what_people_say_is_what_they_mean() {
        let wrong: Vec<String> = SAID
            .iter()
            .filter(|(text, tool, spec)| !said(text).is_some_and(|i| i.action == *tool && arg(&i, spec)))
            .map(|(text, tool, spec)| format!("{text:?}: wanted {tool} {spec}, got {:?}", said(text).map(|i| (i.action, i.args))))
            .collect();
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
        for t in TOOLS.iter().filter(|t| !["change_setting", "desk_buddy", "ask_buddy"].contains(&t.name)) {
            assert!(SAID.iter().any(|(_, tool, _)| *tool == t.name), "nothing in SAID asks for {}", t.name);
        }
    }

    #[test]
    fn everything_said_is_a_call_that_runs() {
        for (text, ..) in SAID {
            let i = said(text).unwrap();
            let (tool, args) = tools::tool_for_intent(&i).unwrap_or_else(|| panic!("no tool for {text:?}"));
            let checked = tools::validate(tool, &args).unwrap_or_else(|e| panic!("{text:?}: {e}"));
            assert_eq!(checked, tools::validate(tool, &checked).unwrap(), "{text:?}");
            assert_eq!(tools::describe(tool, &checked), i.summary, "{text:?}");
            assert!(i.summary.starts_with(char::is_uppercase) && !i.summary.ends_with('.'), "{}", i.summary);
            assert!((0.8..=1.0).contains(&i.confidence));
            for k in checked.as_object().unwrap().keys() {
                assert!(tools::schema(tool)["properties"].get(k).is_some(), "{tool} is missing {k}");
            }
        }
    }

    #[test]
    fn other_things_stay_what_they_are() {
        // (what was said, the action it has always been, or "" for no command)
        for (text, action) in [
            ("mute", "set_mute"),
            ("mute notifications", "set_dnd"),
            ("mute the sound", "set_mute"),
            ("volume 40", "set_volume"),
            ("set volume to 75%", "set_volume"),
            ("turn it down", "change_volume"),
            ("turn down the volume", "change_volume"),
            ("much quieter", "change_volume"),
            ("set brightness to 60", "set_brightness"),
            ("pin this on top", "window_action"),
            ("pin this", "window_action"),
            ("unpin this window", "window_action"),
            ("open budget.xlsx", "open_app"),
            ("find budget.xlsx", "search_files"),
            ("search for tax return", "search_files"),
            ("find my resume", "search_files"),
            ("timer 5 minutes", "start_timer"),
            ("remind me in 20 minutes to stretch", "start_timer"),
            ("play the lagoon backdrop", "set_wallpaper_scene"),
            ("google chrome", ""),
            ("play rain sounds", ""),
            ("remind me why i did that", ""),
            ("wake me up when september ends", ""),
            ("sign out of gmail", ""),
            ("restart", ""),
            ("set an alarm", "open_app"),
            ("open my downloads", "open_app"),
            ("show me my notifications", "open_app"),
            ("open the calendar", "open_app"),
            ("show me spotify", "switch_app"),
            ("youtube music", ""),
            ("play chess", ""),
            ("make music", ""),
            ("set an alarm for 25:00", ""),
            ("pin a picture to the dock", ""),
        ] {
            assert_eq!(said(text).map_or("", |i| i.action), action, "{text:?}");
        }
    }

    #[test]
    fn no_notifications_until() {
        let at = |t: &str, now: i64| quiet(t, now).map(|i| (i.arg_num("minutes").unwrap_or(0.0) as i64, i.summary));
        // At 3 in the afternoon.
        assert_eq!(at("no notifications until 5", 15 * 60), Some((120, "Turn on Do Not Disturb until 5:00 pm".into())));
        assert_eq!(at("do not disturb till 9:30 tonight", 15 * 60).unwrap().0, 390);
        assert_eq!(at("no notifications until 7 tomorrow", 22 * 60), Some((540, "Turn on Do Not Disturb until 7:00 am tomorrow".into())));
        assert_eq!(at("no notifications until 7 tomorrow", 15 * 60), None);
        assert_eq!(at("do not disturb for 45 minutes", 0), Some((45, "Turn on Do Not Disturb for 45 min".into())));
        assert_eq!(at("do not disturb", 0).unwrap().0, 0);
        for no in ["do not disturb until tomorrow", "do not disturb until i say so", "mute notifications from slack", "do not disturb for a while", "do not disturb for 20 hours", "do not disturb until 4 am"] {
            assert_eq!(at(no, 15 * 60), None, "{no:?}");
        }
    }

    #[test]
    fn buddy_on_the_desktop_only_where_lens_has_one() {
        let to = |t: &str| said(t).filter(|i| i.action == "desk_buddy").and_then(|i| i.arg_str("do").map(str::to_string)).unwrap_or_default();
        for (text, want) in [
            ("hide Buddy", "away"),
            ("put my buddy away", "away"),
            ("get buddy off my screen", "away"),
            ("hide buddy for an hour", "hour"),
            ("show Buddy", "out"),
            ("bring buddy back", "out"),
            ("put Lens Buddy on the desktop", "out"),
            ("show Buddy in recordings", "filmed"),
            ("let screenshots show my buddy", "filmed"),
            ("keep Buddy out of my screenshots", "unfilmed"),
            ("hide buddy from recordings", "unfilmed"),
            ("don't record Buddy", "unfilmed"),
            ("make Buddy peek over the Dock", "dock"),
            ("hide buddy behind the dock", "dock"),
            ("Buddy, peek out from the left", "left"),
            ("let my buddy hide on the right side of the screen", "right"),
            ("tell Buddy to stop hiding", "out"),
            ("make Buddy bigger", "bigger"),
            ("make my buddy a bit smaller", "smaller"),
            ("Buddy, be huge", "huge"),
            ("Buddy, go back to your normal size", "usual"),
            ("make buddy tiny", "small"),
        ] {
            assert_eq!(to(text), if crate::buddy::available() { want } else { "" }, "{text:?}");
        }
        for other in ["hide my buddy list", "what is buddy", "open buddy", "show me the buddy movie", "make buddy a sandwich", "make the buddy list bigger", "make the text bigger"] {
            assert_eq!(to(other), "", "{other:?}");
        }
    }

    #[test]
    fn players_people_name() {
        assert_eq!(player("the spotify app").map(|(_, n)| n), Some("Spotify"));
        assert!(player("youtube").unwrap().0.contains(&"msedge"));
        assert_eq!(player("notepad"), None);
        assert!(tools::validate("control_music", &json!({ "do": "pause", "app": "notepad" })).is_err());
        assert_eq!(tools::describe("control_music", &json!({ "do": "pause", "app": "youtube music" })), "Pause YouTube Music");
        for (names, ids, _) in PLAYERS {
            assert!(!names.is_empty() && ids.iter().all(|id| *id == id.to_lowercase()));
        }
    }

    #[test]
    fn times_of_day() {
        let t = |s: &str| time_of(s);
        assert_eq!(t("7"), Some((7, 0, true)));
        assert_eq!(t("07:00"), Some((7, 0, false)));
        assert_eq!(t("7.30"), Some((7, 30, true)));
        assert_eq!(t("12 am"), Some((0, 0, false)));
        assert_eq!(t("12pm"), Some((12, 0, false)));
        assert_eq!(t("7 p.m."), Some((19, 0, false)));
        assert_eq!(t("9 tonight"), Some((21, 0, false)));
        assert_eq!((t("12 tonight"), t("1 at night"), t("12 in the afternoon")), (Some((0, 0, false)), Some((1, 0, false)), Some((12, 0, false))));
        assert_eq!(t("7 o'clock"), Some((7, 0, true)));
        assert_eq!(t("quarter past 4"), Some((4, 15, true)));
        assert_eq!(t("10 to 7 in the evening"), Some((18, 50, false)));
        assert_eq!((t("quarter to 1"), t("10 to 13")), (Some((12, 45, true)), Some((12, 50, false))));
        assert_eq!((t("quarter to 1 pm"), t("10 to 1 am"), t("10 to 1 at night")), (Some((12, 45, false)), Some((0, 50, false)), Some((0, 50, false))));
        assert_eq!(t("23:59"), Some((23, 59, false)));
        for no in ["", "7:5", "7:60", "24:00", "13 pm", "seven", "7:30:15", "5 minutes", "2 times"] {
            assert_eq!(t(no), None, "{no:?}");
        }
        // Said with a day, the half of it is the usual one, or the one they say.
        let day = |s: &str| alarm(s).map(|i| (i.arg_num("hour").unwrap() as i64, i.arg_str("day").unwrap_or("").to_string(), i.arg_str("label").unwrap_or("").to_string()));
        let is = |h: i64, d: &str, l: &str| Some((h, d.to_string(), l.to_string()));
        assert_eq!(day("set an alarm for 7 tomorrow"), is(7, "tomorrow", ""));
        assert_eq!(day("set an alarm for tomorrow at 7"), is(7, "tomorrow", ""));
        assert_eq!(day("set an alarm for tomorrow morning at 5"), is(5, "tomorrow", ""));
        assert_eq!(day("set an alarm for 8 tomorrow evening"), is(20, "tomorrow", ""));
        assert_eq!(day("alarm friday 7am"), is(7, "friday", ""));
        assert_eq!(day("set an alarm for 12 tomorrow"), is(12, "tomorrow", ""));
        assert_eq!(day("set an alarm for 6 on friday"), is(6, "friday", ""));
        assert_eq!(day("remind me on friday at 6 to call mum"), is(18, "friday", "call mum"));
        assert_eq!(day("remind me tomorrow to call mum at 5pm"), is(17, "tomorrow", "call mum"));
        assert_eq!(day("remind me at 5pm to pack for tomorrow"), is(17, "", "pack for tomorrow"));
        assert_eq!(day("set an alarm for 7 tomorrow every day"), None);
        // So is one that rings every week.
        let each = |s: &str| alarm(s).map(|i| (i.arg_num("hour").unwrap() as i64, i.arg_num("days").unwrap_or(0.0) as i64, i.args.contains(&("either", ArgV::B(true)))));
        assert_eq!(each("set an alarm for 7 on weekdays"), Some((7, 0x1F, false)));
        assert_eq!(each("set an alarm for 6 every day"), Some((6, 0x7F, false)));
        assert_eq!(each("remind me every evening at 9 to take my pills"), Some((21, 0x7F, false)));
        assert_eq!(each("remind me at 9 every evening to take my pills"), Some((21, 0x7F, false)));
        assert_eq!(each("remind me at 1 every night to go to bed"), Some((1, 0x7F, false)));
        assert_eq!(alarm("remind me at 9 every evening to take my pills").unwrap().arg_str("label"), Some("take my pills"));
        assert_eq!(each("remind me at 5 on weekdays to stretch"), Some((17, 0x1F, false)));
        assert_eq!(each("set an alarm for 7"), Some((7, 0, true)));
        // Wherever the day of the week stands, "every Monday" is every one of them.
        for said in ["remind me to take the bins out every monday at 9", "remind me every monday at 9 to take the bins out", "remind me at 9 every monday to take the bins out", "remind me to take the bins out on mondays at 9", "set a reminder to take the bins out every monday at 9"] {
            assert_eq!((each(said), alarm(said).unwrap().arg_str("label")), (Some((9, 1, false)), Some("take the bins out")), "{said}");
        }
        // More than one of them: typed with commas, and heard without.
        for said in ["remind me to water the plants on mondays, wednesdays and fridays at 9", "remind me every monday, wednesday and friday at 9 to water the plants", "remind me every monday wednesday and friday at 9 to water the plants", "every monday, every wednesday and every friday at 9 remind me to water the plants"] {
            assert_eq!((each(said).or_else(|| super::super::intent::parse(said).map(|i| (i.arg_num("hour").unwrap() as i64, i.arg_num("days").unwrap() as i64, false))), said), (Some((9, 0b10101, false)), said));
        }
        assert_eq!(each("set an alarm for 7 on weekdays and saturdays"), Some((7, 0x3F, false)));
        assert_eq!(alarm("remind me to water the plants on mondays and fridays at 9").unwrap().arg_str("label"), Some("water the plants"));
        assert_eq!((days_words(0b10001), days_words(0b10101), days_words(1)), (" on Mondays and Fridays".into(), " on Mondays, Wednesdays and Fridays".into(), " on Mondays".into()));
        // And the half of the day said with them.
        for said in ["remind me to take the bins out every monday evening at 9", "remind me on monday evenings at 9 to take the bins out"] {
            assert_eq!((each(said), alarm(said).unwrap().arg_str("label")), (Some((21, 1, false)), Some("take the bins out")), "{said}");
        }
        assert_eq!((each("wake me up on weekday mornings at 7"), each("remind me every afternoon at 12 to eat")), (Some((7, 0x1F, false)), Some((12, 0x7F, false))));
        // "Daily" is also a name for things.
        for said in ["remind me at 9 to send the daily report", "remind me at 9 to send the daily, weekly and monthly numbers"] {
            assert_eq!(each(said), Some((9, 0, true)), "{said}");
        }
        assert_eq!(each("remind me every sunday at 10 to water the plants"), Some((10, 1 << 6, false)));
        assert_eq!(each("wake me up every monday at 6"), Some((6, 1, false)));
        assert_eq!(each("set an alarm every weekday at 7"), Some((7, 0x1F, false)));
        // "Set a reminder" is asked the same way.
        assert_eq!(day("set a reminder to call mum at 5pm"), is(17, "", "call mum"));
        assert_eq!(day("set a reminder for 5pm to call mum"), is(17, "", "call mum"));
        assert_eq!(day("set a reminder for 9 tomorrow to pay the rent"), is(9, "tomorrow", "pay the rent"));
        assert_eq!(day("set a reminder for tomorrow to call mum at 5"), is(17, "tomorrow", "call mum"));
        assert_eq!(day("set a reminder for this friday to pay the rent at 5"), is(17, "friday", "pay the rent"));
        assert_eq!(day("set a reminder for my dentist appointment tomorrow at 3pm"), is(15, "tomorrow", "my dentist appointment"));
        assert_eq!(each("set a reminder for weekdays to stretch at 9"), Some((9, 0x1F, false)));
        // The day it is for can come last. It was taken for a part of what to do, and the reminder came today.
        assert_eq!(day("set a reminder to call mum for tomorrow at 5pm"), is(17, "tomorrow", "call mum"));
        assert_eq!(day("set a reminder to call mum for tomorrow morning at 9"), is(9, "tomorrow", "call mum"));
        assert_eq!(day("create a reminder to pay the rent for friday at 9am"), is(9, "friday", "pay the rent"));
        assert_eq!(day("set a reminder for my dentist appointment for tomorrow at 3pm"), is(15, "tomorrow", "my dentist appointment"));
        assert_eq!(day("set a reminder to call mum for tonight at 9"), is(21, "", "call mum"));
        assert_eq!(each("set a reminder to take my pills for every day at 9"), Some((9, 0x7F, false)));
        assert_eq!(day("set a reminder for friday to prepare for monday at 9"), is(9, "friday", "prepare for monday"));
        assert_eq!(day("set a reminder to call mum for tomorrow, at 5pm"), is(17, "tomorrow", "call mum"));
        // Not where the time can't be in it. The bag is for tomorrow morning.
        for (said, h) in [
            ("pack my bag for tomorrow morning at 10pm", 22), ("buy snacks for tonight at 4", 4), ("print the agenda for this afternoon at 11", 11), ("print the slides for monday morning at 4pm", 16),
            ("order pizza for this afternoon at 11am", 11), ("defrost the chicken for tonight at noon", 12), ("book a table for friday night at 10am", 10),
        ] {
            assert_eq!(day(&format!("set a reminder to {said}")), is(h, "", said.rsplit_once(" at ").unwrap().0), "{said}");
        }
        for said in ["call mum for december 28", "call mum for next friday", "call mum for next monday morning", "call mum for every other week on fridays", "call mum for every month"] {
            assert_eq!(alarm(&format!("set a reminder to {said} at 9")), None, "{said}");
        }
        for said in ["look at the plan for next week", "print the slides for this meeting", "walk the dog for a week", "book flights for march", "buy a card for mother's day"] {
            assert_eq!(day(&format!("set a reminder to {said} at 5pm")), is(17, "", said), "{said}");
        }
        // Tonight, wherever it stands.
        for said in ["remind me tonight at 9 to call mum", "remind me to call mum tonight at 9", "remind me to call mum tonight, at 9", "remind me to call mum this evening at 9pm", "set a reminder for tonight to call mum at 9"] {
            assert_eq!(day(said), is(21, "", "call mum"), "{said}");
        }
        assert_eq!(day("remind me in the morning to call mum at 9"), is(9, "", "call mum"));
        assert_eq!(day("remind me in the morning to call mum tomorrow at 9"), is(9, "tomorrow", "call mum"));
        // Two days in one sentence, and only one of them can be meant.
        for said in ["remind me tonight to call mum tomorrow at 9", "remind me this evening to call mum on friday at 9", "remind me to move the meeting to friday at 9 tonight", "remind me to buy a cake on friday for tom's birthday at 9"] {
            assert_eq!(alarm(said), None, "{said}");
        }
        // A day in what to do says nothing of when.
        for (said, what) in [("pack for tomorrow", "pack for tomorrow"), ("pack for friday", "pack for friday"), ("book a table for december 28", "book a table for december 28"), ("plan next week", "plan next week"), ("set the table for tonight", "set the table for tonight")] {
            assert_eq!(day(&format!("remind me to {said} at 5pm")), is(17, "", what), "{said}");
        }
        for what in [
            "read chapter 5", "send the 2024 report", "march", "call may", "read the second chapter", "go on holiday", "buy milk, eggs and bread", "write to 45 people", "read the book of the month", "finish the report by the end of the month", "look at flights for christmas", "turn on the lights for halloween",
            "look at the photos from yesterday", "read the notes from monday", "wish tom a happy new year", "give each child a gift", "pack an outfit for each day of the trip", "pay the rent before the 28th", "answer the email from last friday",
            "look at the photos from this morning", "look at the emails from this week", "relax after a long day", "set a budget for each month", "write a list for each day", "go over the plan for the morning of the 28th",
        ] {
            assert_eq!(day(&format!("remind me to {what} at 5pm")), is(17, "", what), "{what}");
        }
        // Nor does one beside the day it is for.
        assert_eq!(day("remind me to email tom about friday tomorrow at 5pm"), is(17, "tomorrow", "email tom about friday"));
        assert_eq!(day("remind me to prepare for monday on sunday at 9"), is(9, "sunday", "prepare for monday"));
        assert_eq!(day("remind me tomorrow to buy a gift for the party on saturday at 5pm"), is(17, "tomorrow", "buy a gift for the party on saturday"));
        assert_eq!(day("remind me on friday to plan the next week at 4"), is(16, "friday", "plan the next week"));
        assert_eq!(day("remind me on friday to plan each day of the trip at 9"), is(9, "friday", "plan each day of the trip"));
        assert_eq!(day("remind me to move the meeting to friday on monday at 9"), is(9, "monday", "move the meeting to friday"));
        assert_eq!(day("remind me to log the hours from monday to friday on saturday at 9"), is(9, "saturday", "log the hours from monday to friday"));
        assert_eq!(day("remind me to check in for the flight on monday on sunday at 9"), is(9, "sunday", "check in for the flight on monday"));
        assert_eq!(day("remind me to pack clothes for each day tomorrow at 8pm"), is(20, "tomorrow", "pack clothes for each day"));
        assert_eq!(day("remind me to reply to the email from this afternoon at 7"), is(19, "", "reply to the email from this afternoon"));
        // Two times, and the reminder's is the one said with its day.
        for said in ["ring the vet tomorrow at 9 about the appointment on friday at 3", "call mum tomorrow at 9 and dad on friday at 10", "leave on monday at 8 for the interview at 9"] {
            assert_eq!(alarm(&format!("remind me to {said}")), None, "{said}");
        }
        assert_eq!(day("remind me to set off at 7 tomorrow at 6am"), is(6, "tomorrow", "set off at 7"));
        for said in ["remind me every evening to plan the next day at 9", "remind me to plan the next day every evening at 9"] {
            assert_eq!((each(said), alarm(said).unwrap().arg_str("label")), (Some((21, 0x7F, false)), Some("plan the next day")), "{said}");
        }
        assert_eq!(each("remind me to put the bins out every week on tuesdays at 8pm"), Some((20, 2, false)));
        // From a place, or from now on. A day further off is in the list below.
        for (said, h, days, label) in [
            ("to pick up the kids every day from school at 3pm", 15, 0x7F, "pick up the kids from school"), ("to pick emma up every tuesday from ballet at 6", 18, 2, "pick emma up from ballet"),
            ("to take my vitamins every day from now on at 9", 9, 0x7F, "take my vitamins from now on"), ("about football practice every tuesday starting at 6", 18, 2, "about football practice"),
        ] {
            let said = format!("remind me {said}");
            assert_eq!((each(&said), alarm(&said).unwrap().arg_str("label")), (Some((h, days, false)), Some(label)), "{said}");
        }
        // It comes back on its own days, so a day said before them is part of what to do.
        for (said, h, days, label) in [
            ("to plan tomorrow every evening at 9", 21, 0x7F, "plan tomorrow"), ("every evening to write down what i did today at 9", 21, 0x7F, "write down what i did today"),
            ("to read 10 pages a day every night at 9", 21, 0x7F, "read 10 pages a day"), ("to water the plants once a week on sundays at 9", 9, 0x40, "water the plants once a week"),
            ("to go to the gym three times a week on mondays, wednesdays and fridays at 6", 18, 0x15, "go to the gym three times a week"), ("to review this week every friday at 4", 16, 0x10, "review this week"),
            ("to study for the test on friday every evening at 7", 19, 0x7F, "study for the test on friday"), ("to study for the exam on the 28th every evening at 7", 19, 0x7F, "study for the exam on the 28th"),
        ] {
            let said = format!("remind me {said}");
            assert_eq!((each(&said), alarm(&said).unwrap().arg_str("label")), (Some((h, days, false)), Some(label)), "{said}");
        }
        // How long it goes on, or a day it leaves out, isn't. "This week" beside every day could be how long.
        for said in ["take my pills every day this week", "take my pills this week every day", "swim every day but sunday", "take my pills starting on the 28th every day", "go to yoga on monday every wednesday and friday", "put the bins out once a month on fridays", "start my course tomorrow every day"] {
            assert_eq!(alarm(&format!("remind me to {said} at 9")), None, "{said}");
        }
        for (said, h, d, label) in [
            ("call the bank this week on friday at 9", 9, "friday", "call the bank this week"), ("reflect on my day at 9pm", 21, "", "reflect on my day"),
            ("pack my bag for the next day at 9pm", 21, "", "pack my bag for the next day"), ("join the weekly on tuesday at 10", 10, "tuesday", "join the weekly"),
        ] {
            assert_eq!(day(&format!("remind me to {said}")), is(h, d, label), "{said}");
        }
        // From then on, where the task is to start.
        assert_eq!(day("remind me to start my diet from monday at 8am"), is(8, "monday", "start my diet"));
        assert_eq!(day("remind me to take my pills from tomorrow at 9"), is(9, "tomorrow", "take my pills"));
        for said in ["starting monday at 9 to take my pills", "just before the 5th to call the caterer at 10"] {
            assert_eq!(alarm(&format!("remind me {said}")), None, "{said}");
        }
        // Typed with a comma after the day.
        for said in ["remind me to call mum tomorrow, at 9", "remind me tomorrow, to call mum at 9"] {
            assert_eq!(day(said), is(9, "tomorrow", "call mum"), "{said}");
        }
        for said in ["remind me to take my pills every morning, at 9", "remind me every morning, to take my pills at 9", "remind me to take my pills each morning at 9", "remind me each day at 9 in the morning to take my pills"] {
            assert_eq!((each(said), alarm(said).unwrap().arg_str("label")), (Some((9, 0x7F, false)), Some("take my pills")), "{said}");
        }
        for said in ["wake me up every weekday, at 7", "set an alarm every weekday, at 7", "wake me up each weekday at 7", "set a reminder for each weekday to call mum at 7", "remind me to call mum each weekday at 7"] {
            assert_eq!(each(said), Some((7, 0x1F, false)), "{said}");
        }
        // The time's own "at".
        assert_eq!(day("remind me to take my pills at 9 at night"), is(21, "", "take my pills"));
        assert_eq!((day("wake me up at 12"), day("wake me up at 6")), (is(12, "", "Wake up"), is(6, "", "Wake up")));
        // Lens Timer rings within a week or every week. A day further off, or one of several, isn't today.
        for when in [
            "on december 28", "december 28th", "on 28 december", "on the 28th", "on december twenty eighth", "on the twenty eighth of december", "on december 28, 2026", "on 12/28", "next week", "next friday", "this weekend", "on the weekend",
            "the day after tomorrow", "in 3 days", "in a couple of days", "in a week", "every week", "every other day", "every other monday", "once a month", "weekly", "on friday and saturday", "on christmas day", "on her birthday", "at easter",
            "on the first of the month", "on the 1st of every month", "at the end of the month", "each month", "every fortnight", "in 45 days", "in 2 weeks time", "a week from now", "2 weeks from friday", "in the new year",
            "a week before march 3", "the night before the 28th", "on the morning of the 28th", "next monday morning", "on the last friday of the month", "every second friday", "every third day", "today and tomorrow", "monday to friday", "after christmas",
            "from next week", "from the 1st of january", "every other week on tuesdays", "every weekday next week", "every evening until the 5th", "every monday or friday", "on weekdays from january 4", "every day from monday", "every day starting tomorrow", "every day from christmas", "every weekday starting in march",
            "on the friday before the 28th", "a day after christmas",
        ] {
            for said in [format!("remind me to call mum {when} at 9"), format!("remind me {when} to call mum at 9"), format!("remind me {when} at 9 to call mum")] {
                assert_eq!(alarm(&said), None, "{said}");
            }
        }
        for said in ["set a reminder for december 28 at 5pm", "set a reminder for the day after tomorrow at 9", "set a reminder for monday, wednesday and friday at 9", "set a reminder for christmas at 9", "set an alarm for 7 on friday and saturday", "wake me up at 7 the day after tomorrow"] {
            assert_eq!(alarm(said), None, "{said}");
        }
        // "Ten to five" is a time with a "to" in it.
        let at = |s: &str| alarm(s).map(|i| (i.arg_num("hour").unwrap() as i64, i.arg_num("minute").unwrap() as i64, i.arg_str("label").unwrap_or("").to_string()));
        for said in ["set a reminder for 10 to 5 to call mum", "remind me at 10 to 5 to call mum", "remind me to call mum at 10 to 5", "set an alarm for 10 to 5 to call mum", "set an alarm for 10 to 5 called call mum"] {
            assert_eq!(at(said), Some((4, 50, "call mum".into())), "{said}");
        }
        assert_eq!(at("set an alarm for 10 to 5 for work"), Some((4, 50, "work".into())));
        assert_eq!(at("remind me at quarter to 1 to have lunch"), Some((12, 45, "have lunch".into())));
        // Not for 10, about "5 about the meeting".
        assert_eq!(at("remind me at 10 to 5 about the meeting"), None);
        assert_eq!(at("set an alarm for quarter to 8"), Some((7, 45, String::new())));
        assert_eq!(at("remind me at 5 to get ready for 10 to 7"), Some((5, 0, "get ready for 10 to 7".into())));
        for nothing_to_say in ["set a reminder for 10 to 5", "remind me at 10 to 5", "set a reminder for 5"] {
            assert_eq!(at(nothing_to_say), None, "{nothing_to_say}");
        }
        assert_eq!(days_until("tomorrow", 2, false), 1);
        assert_eq!(days_until("today", 2, true), 0);
        assert_eq!((days_until("friday", 0, true), days_until("monday", 4, false)), (4, 3));
        assert_eq!((days_until("friday", 4, true), days_until("friday", 4, false)), (0, 7));
        // The next 7 to come: at 8 in the evening it is the morning, at 3 in the afternoon this evening.
        assert_eq!(next_half(7, 0, 20 * 60), 7);
        assert_eq!(next_half(7, 0, 15 * 60), 19);
        assert_eq!(next_half(7, 0, 7 * 60), 19);
        assert_eq!(next_half(12, 30, 0), 0);
        assert_eq!(clock(0, 5, false), "12:05 am");
        assert_eq!(clock(12, 0, false), "12:00 pm");
        assert_eq!(clock(7, 0, true), "07:00");
    }

    #[test]
    fn only_web_addresses_open() {
        for bad in ["budget.xlsx", "file:///c:/x", "javascript:alert(1)", "ms-settings:display", "user@evil.example", "spotify", "c:\\windows", "a b.com", ""] {
            assert!(tools::validate("open_site", &json!({ "site": bad })).is_err(), "{bad:?}");
        }
        assert_eq!(url("open_site", &json!({ "site": "wikipedia.org" })).as_deref(), Some("https://wikipedia.org"));
        assert_eq!(url("web_search", &json!({ "query": "a&b c", "where": "web" })).as_deref(), Some("https://www.google.com/search?q=a%26b+c"));
        for (.., address) in SEARCHES {
            assert!(address.starts_with("https://") && address.ends_with('='));
        }
        for (_, address, _) in SITES {
            assert!(address.starts_with("https://") && !address.contains(' '));
        }
        // A look-alike asks first, like any other step that opens one.
        let asks = |site: &str| {
            let g = crate::ai::step_gate("open_site", &json!({ "site": site }), &crate::ai::StepSafety::person());
            g.is_ask() || g.is_block()
        };
        assert!(!asks("wikipedia.org"));
        assert!(asks("paypa1.com"));
    }

    #[test]
    fn names_people_use() {
        assert_eq!(lens_window("the notification centre").map(|(w, _)| w), Some(LensWindow::Panel("notifications")));
        assert_eq!(lens_window("Lens Music").map(|(w, _)| w), Some(LensWindow::Surface("nowplaying")));
        assert_eq!(lens_window("the Shelf"), Some((LensWindow::Shelf, "the Shelf")));
        assert_eq!(lens_window("the dashboard"), Some((LensWindow::Home, "Lens Home")), "its name before 0.7.5");
        assert_eq!(lens_window("lens home"), lens_window("dashboard"));
        assert_eq!(lens_window("spotify"), None);
        assert_eq!(lens_window("lens buddy").is_some(), crate::buddy::available());
        assert_eq!(place("my downloads folder").map(|(t, _)| t), Some("folder:downloads"));
        assert_eq!(place("music"), None, "an app called Music opens first");
        assert_eq!(site("YouTube").map(|(u, _)| u), Some("https://www.youtube.com"));
        for (names, ..) in LENS_WINDOWS {
            for n in *names {
                assert_eq!(crate::coreapps::voice_target(n), None, "{n} is a core app's name");
            }
        }
    }

    #[test]
    fn which_one_is_meant() {
        let devices: Vec<(String, u8)> = vec![("Speakers (Realtek(R) Audio)".into(), 1), ("Headset (WH-1000XM4 Hands-Free)".into(), 2), ("LG ULTRAWIDE (NVIDIA High Definition Audio)".into(), 3)];
        let sound = |n: &str| which_sound(n, &devices).map(|d| d.1);
        assert_eq!(sound("headphones"), Some(2));
        assert_eq!(sound("speakers"), Some(1));
        assert_eq!(sound("monitor"), Some(3));
        assert_eq!(sound("realtek"), Some(1));
        assert_eq!(sound("kitchen"), None);
        let sessions = [("Chrome".to_string(), 10), ("Spotify".to_string(), 11), ("Chrome".to_string(), 12)];
        assert_eq!(which_sessions("google chrome", &sessions), [10, 12]);
        assert_eq!(which_sessions("spotify", &sessions), [11]);
        assert!(which_sessions("word", &sessions).is_empty());
    }

    #[test]
    fn the_timer_meant_is_the_one_ringing_then_the_next() {
        use crate::coreapps::timers::TimerStore;
        let mut store = TimerStore::default();
        let tea = store.add_timer("Tea", 60, 0).unwrap();
        let long = store.add_timer("Long", 600, 0).unwrap();
        let wake = store.add_alarm("Wake up", 7, 0, 0x1F, 0, 0).unwrap();
        assert_eq!(which_timer(&store.items, "timer", "cancel").unwrap().id, tea);
        assert_eq!(which_timer(&store.items, "alarm", "cancel").unwrap().id, wake);
        assert_eq!(which_timer(&store.items, "timer", "resume"), None);
        store.pause(tea, 1000).unwrap();
        assert_eq!(which_timer(&store.items, "timer", "pause").unwrap().id, long);
        assert_eq!(which_timer(&store.items, "timer", "resume").unwrap().id, tea);
        store.tick(700_000);
        assert_eq!(which_timer(&store.items, "timer", "cancel").unwrap().id, long, "the one that rang");
    }

    #[test]
    fn no_ai_can_use_them() {
        for t in TOOLS {
            assert!(tools::REGISTRY.iter().all(|r| r.name != t.name), "{}", t.name);
            assert!(tools::said_only(t.name));
            assert_ne!(tools::risk_of(t.name), Risk::Blocked);
        }
        let shown = [tools::anthropic_tools(), tools::openai_tools(), tools::mcp_tool_defs()].concat();
        let shown = serde_json::to_string(&shown).unwrap();
        for t in TOOLS {
            assert!(!shown.contains(&format!("\"{}\"", t.name)), "{} is shown to an AI", t.name);
            assert!(t.name == "power" || !super::super::system_prompt(true, "").contains(t.name), "{}", t.name);
        }
        assert_eq!(tools::risk_of("power"), Risk::Confirm);
        assert_eq!(tools::risk_of("hide_taskbar"), Risk::Confirm);
        assert_eq!(normalize("Shut down my PC."), "shut down my pc");
    }
}
