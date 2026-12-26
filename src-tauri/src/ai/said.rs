//! Changing Lens by saying so: "hide the Dock", "bigger text", "turn off animations".
//!
//! A table of the settings people reach for, each with the sentences that mean it. Whole sentences
//! only, so nothing else is ever read as one, and no model and no network. The change itself goes
//! through `lens_set` (`control`), so the settings catalogue checks it and it has an Undo. Only
//! low-risk settings are here (tested); docs/plans/fast-pc-control.md says how it is used.
//!
//! How a sentence is written in the table: `[a|b]` is either, `[a|]` is maybe, `#` is a number, and
//! `{dock}` and the other [`PARTS`] are words the table uses all over. A sentence is compared after
//! [`plain`], so the table has no apostrophes, hyphens or American spellings.

use super::intent::{ArgV, RawIntent};
use serde_json::{json, Map, Value};
use std::sync::OnceLock;

/// Words used all over the table.
const PARTS: &[(&str, &str)] = &[
    ("{dockicons}", "[{the}dock icons|{the}docks icons|{the}icons in {dock}|{the}icons on {dock}|{the}apps in {dock}|{the}dock apps]"),
    ("{dock}", "{the}dock"),
    ("{bar}", "{the}[top bar|topbar|menu bar]"),
    ("{buttons}", "{the}[window buttons|window controls|title bar buttons|traffic lights]"),
    ("{frames}", "{the}window [borders|frames|outlines|border|frame]"),
    ("{covered}", "[its covered|its in the way|a window covers it|a window is over it|a window overlaps it|a window needs the space|windows cover it|windows are over it|windows overlap it|something covers it|something is over it|an app covers it|im using the space]"),
    ("{showing}", "[showing|visible|shown|open|out|on screen|on the screen|in sight|there]"),
    ("{screens}", "[every|each|all|all my|all the|both|both my] [screen|display|monitor][s|]"),
    ("{mouse}", "{the}[pointer|cursor|mouse]"),
    ("{fullscreen}", "[full screen|full screen apps|full screen games|fullscreen|fullscreen apps|fullscreen games|games|a game|videos|a video|presentations|a presentation]"),
    ("{night}", "[night light|nightlight|blue light filter|night shift]"),
    ("{papers}", "{the}[wallpaper|background|backdrop|desktop background]"),
    ("{on}", "[turn on|switch on|enable|activate|start]"),
    ("{off}", "[turn off|switch off|disable|deactivate|stop]"),
    ("{the}", "[the |my |the lens |lenss |all the |]"),
];

/// One piece of a sentence in the table: some words, or one of several ways to go on.
pub(crate) enum Bit {
    Words(String),
    Either(Vec<Way>),
}
pub(crate) type Way = Vec<Bit>;

pub(super) fn way(text: &str) -> Way {
    let mut text = text.to_string();
    for (part, words) in PARTS {
        text = text.replace(part, words);
    }
    read_way(&text)
}

/// A way of saying something, written the same way, without the words of this table.
pub(crate) fn pattern(text: &str) -> Way {
    read_way(text)
}

fn read_way(text: &str) -> Way {
    let mut bits = Vec::new();
    let mut words = String::new();
    let mut rest = text;
    while let Some(c) = rest.chars().next() {
        if c != '[' {
            words.push(c);
            rest = &rest[c.len_utf8()..];
            continue;
        }
        if !words.is_empty() {
            bits.push(Bit::Words(std::mem::take(&mut words)));
        }
        // The group's end, and the `|`s that are its own.
        let (mut depth, mut from, mut ways, mut end) = (0, 1, Vec::new(), rest.len());
        for (i, c) in rest.char_indices() {
            match c {
                '[' => depth += 1,
                ']' => depth -= 1,
                _ => {}
            }
            if (c == '|' && depth == 1) || depth == 0 {
                ways.push(read_way(&rest[from..i]));
                from = i + 1;
            }
            if depth == 0 {
                end = i + 1;
                break;
            }
        }
        bits.push(Bit::Either(ways));
        rest = &rest[end..];
    }
    if !words.is_empty() {
        bits.push(Bit::Words(words));
    }
    bits
}

/// What can be left of `say` once a way of saying it has been said.
pub(crate) fn left<'a>(way: &[Bit], say: &'a str) -> Vec<&'a str> {
    let mut says = vec![say];
    for bit in way {
        says = match bit {
            Bit::Words(w) => says.into_iter().filter_map(|s| s.strip_prefix(w.as_str())).collect(),
            Bit::Either(ways) => says.iter().flat_map(|s| ways.iter().flat_map(|w| left(w, s))).collect(),
        };
        if says.is_empty() {
            break;
        }
    }
    says
}

pub(crate) fn fits(ways: &[Way], say: &str) -> bool {
    ways.iter().any(|w| left(w, say).contains(&""))
}

/// A value a setting can have, and the sentences that ask for it.
struct Choice {
    value: String,
    /// Other settings that change with it.
    also: &'static [(&'static str, &'static str)],
    says: Vec<Way>,
    /// "Hide the Dock until you point at its edge".
    does: String,
    /// What Lens says once it's done.
    done: String,
}

/// A number that can be nudged ("a bit bigger") or given ("48 pixels").
struct Dial {
    step: f64,
    lo: f64,
    hi: f64,
    /// 100 where people say a share as a percentage.
    per: f64,
    more: Vec<Way>,
    less: Vec<Way>,
    exact: Vec<Way>,
    more_does: &'static str,
    less_does: &'static str,
    exact_does: &'static str,
    done: &'static str,
}

struct Setting {
    path: &'static str,
    choices: Vec<Choice>,
    dial: Option<Dial>,
    /// Switched on with it: the night light, when they ask how strong it should be.
    turns_on: Option<&'static str>,
    /// A setting that has to be on for this one to do anything, and what to say when it isn't.
    needs: Option<(&'static str, &'static str)>,
}

fn setting(path: &'static str, choices: Vec<Choice>) -> Setting {
    Setting { path, choices, dial: None, turns_on: None, needs: None }
}

fn pick(value: &str, does: &str, done: &str, says: &[&str]) -> Choice {
    Choice { value: value.into(), also: &[], says: says.iter().map(|s| way(s)).collect(), does: does.into(), done: done.into() }
}

impl Choice {
    fn also(mut self, also: &'static [(&'static str, &'static str)]) -> Choice {
        self.also = also;
        self
    }
}

/// Something that is on or off. `shown` when people also say show and hide.
fn switch(path: &'static str, name: &str, shown: bool, on: (&str, &str), off: (&str, &str)) -> Setting {
    let ways = |plain: &[&str], showing: &[&str]| -> Vec<Way> {
        plain.iter().chain(if shown { showing } else { &[] }).map(|w| way(&w.replace("{it}", name))).collect()
    };
    let mut yes = pick("true", on.0, on.1, &[]);
    yes.says = ways(&["{on} {it}", "[turn|switch] {it} on", "{it} on", "use {it}"], &["[show|show me|add|bring back|put back] {it}"]);
    let mut no = pick("false", off.0, off.1, &[]);
    no.says = ways(&["{off} {it}", "[turn|switch] {it} off", "{it} off", "[no|stop using|dont use|get rid of|remove] {it}"], &["[hide|stop showing|dont show|take away] {it}"]);
    setting(path, vec![yes, no])
}

impl Setting {
    fn or_on(mut self, says: &[&str]) -> Setting {
        self.choices[0].says.extend(says.iter().map(|s| way(s)));
        self
    }
    fn or_off(mut self, says: &[&str]) -> Setting {
        self.choices[1].says.extend(says.iter().map(|s| way(s)));
        self
    }
    fn needs(mut self, path: &'static str, otherwise: &'static str) -> Setting {
        self.needs = Some((path, otherwise));
        self
    }
    fn dial(mut self, dial: Dial) -> Setting {
        self.dial = Some(dial);
        self
    }
}

/// One choice for each (value, name to show, ways to call it): `{it}` is the name.
fn named(list: &[(&str, &str, &str)], does: &str, done: &str, says: &[&str]) -> Vec<Choice> {
    list.iter()
        .map(|(value, shown, names)| {
            let says: Vec<String> = says.iter().map(|s| s.replace("{it}", names)).collect();
            pick(value, &does.replace("{it}", shown), &done.replace("{it}", shown), &says.iter().map(String::as_str).collect::<Vec<_>>())
        })
        .collect()
}

fn ways(says: &[&str]) -> Vec<Way> {
    says.iter().map(|s| way(s)).collect()
}

/// What the Dock and the Top Bar can be made of: the ids of src/dock/finishes.ts, how a sentence
/// names one, and the words for it. Words that also name a Dock style ("thin") stay out.
const FINISHES: &[(&str, &str, &str)] = &[
    ("matte", "matte", "[matte|flat|plain]"),
    ("classic", "classic and glossy", "[classic|glossy|classic and glossy]"),
    ("paper", "paper", "[paper|white]"),
    ("slate", "slate", "[slate|grey|stone]"),
    ("navy", "navy", "[navy|navy blue|dark blue|blue]"),
    ("plum", "plum", "[plum|purple]"),
    ("liquid", "liquid glass", "[liquid|liquid glass|glass|clear glass|see through|frosted|frosted glass]"),
    ("shelf", "smoked glass", "[smoked glass|dark glass|black glass]"),
    ("bare", "just the icons", "[bare|transparent|invisible|just the icons]"),
    ("hairline", "a thin outline", "[outlined|just an outline|wireframe|hairline]"),
    ("daylight", "sky blue", "[sky|sky blue|light blue]"),
    ("prism", "a pastel rainbow", "[prism|rainbow|pastel]"),
    ("neon", "neon", "[neon|cyberpunk]"),
    ("pods", "pods", "[pods|separate pods]"),
    ("bezel", "a metal-rimmed panel", "[bezel|metal rimmed]"),
    ("clay", "soft clay", "[clay|soft clay|puffy|mint]"),
    ("tint", "your accent colour", "[tinted|tint|accent coloured|the accent colour|my accent colour]"),
    ("gel", "candy gel", "[gel|candy|orange]"),
    ("brushed", "brushed metal", "[brushed|brushed metal|metal|metallic|aluminium|brushed aluminium|steel|silver]"),
    ("carbon", "carbon fibre", "[carbon|carbon fibre]"),
    ("grove", "oak", "[oak|wood|wooden]"),
    ("saddle", "leather", "[leather|saddle]"),
    ("porcelain", "porcelain", "[porcelain|ceramic|white and gold]"),
    ("enamel", "pink enamel", "[enamel|pink]"),
];

const LANGUAGES: &[(&str, &str, &str)] = &[
    ("en", "English", "english"),
    ("es", "Spanish", "[spanish|español|espanol]"),
    ("fr", "French", "[french|français|francais]"),
    ("de", "German", "[german|deutsch]"),
    ("pt-BR", "Brazilian Portuguese", "[portuguese|brazilian portuguese|português|portugues]"),
    ("it", "Italian", "[italian|italiano]"),
    ("nl", "Dutch", "[dutch|nederlands]"),
    ("pl", "Polish", "[polish|polski]"),
    ("tr", "Turkish", "[turkish|türkçe|turkce]"),
    ("ja", "Japanese", "[japanese|日本語]"),
    ("ko", "Korean", "[korean|한국어]"),
    ("zh-CN", "Chinese", "[chinese|simplified chinese|mandarin|中文]"),
];

fn table() -> &'static Vec<Setting> {
    static TABLE: OnceLock<Vec<Setting>> = OnceLock::new();
    TABLE.get_or_init(|| [dock(), top_bar(), look(), windows(), desktop()].into_iter().flatten().collect())
}

fn dock() -> Vec<Setting> {
    vec![
        setting(
            "dock.autoHide",
            vec![
                pick("always", "Hide the Dock until you point at its edge", "The Dock hides itself now. Point at its edge and it comes back.", &[
                    "[hide|auto hide|autohide|always hide|tuck away] {dock}",
                    "[tuck|put] {dock} away",
                    "[keep|leave] {dock} hidden",
                    "make {dock} [hide|hide itself|auto hide|autohide|disappear|go away]",
                    "get {dock} out of [the|my] way",
                    "{on} [{dock} |][auto hide|autohide|auto hiding]",
                    "[{dock} |][auto hide|autohide] on",
                ]),
                pick("smart", "Hide the Dock only while a window covers it", "The Dock steps aside while a window covers it, and comes back after.", &[
                    "[only |][hide|auto hide] {dock} [only |][when|if|while] {covered}",
                    "[only |]hide {dock} behind windows",
                    "[smart|smartly] hide {dock}",
                ]),
                pick("never", "Keep the Dock in sight", "The Dock stays in sight now.", &[
                    "[show|show me|always show|unhide|bring back|keep showing] {dock}",
                    "bring {dock} back",
                    "[keep|leave] {dock} {showing}",
                    "[stop hiding|dont hide|never hide|dont auto hide|stop auto hiding] {dock}",
                    "{off} [{dock} |][auto hide|autohide|auto hiding]",
                    "[{dock} |][auto hide|autohide] off",
                ]),
            ],
        ),
        setting(
            "dock.position",
            named(
                &[
                    ("left", "on the left", "[the |]left[ side| edge| hand side|][ of {the}[screen|display|monitor]|]"),
                    ("right", "on the right", "[the |]right[ side| edge| hand side|][ of {the}[screen|display|monitor]|]"),
                    ("top", "at the top", "[the |]top[ edge|][ of {the}[screen|display|monitor]|]"),
                    ("bottom", "at the bottom", "[the |]bottom[ edge|][ of {the}[screen|display|monitor]|]"),
                ],
                "Put the Dock {it}",
                "The Dock is {it} now.",
                &["[move|put|send|place|stick|set|have|keep] {dock} [back |over |][to |on |at |onto |along |down |]{it}", "{dock} [to |on |at |along |]{it}"],
            ),
        ),
        setting("dock.iconSize", vec![]).dial(Dial {
            step: 3.0,
            lo: 24.0,
            hi: 64.0,
            per: 1.0,
            more: ways(&[
                "make [{dock}|{dockicons}] [bigger|larger]",
                "[bigger|larger] [{dockicons}|dock]",
                "[{dock}|{dockicons}] [bigger|larger]",
                "[increase|raise|turn up] {dock} [icon |]size",
                "[increase|raise] the size of [{dock}|{dockicons}]",
                "[enlarge|grow] [{dock}|{dockicons}]",
                "[{dock} is|{dockicons} are] too small",
            ]),
            less: ways(&[
                "make [{dock}|{dockicons}] smaller",
                "smaller [{dockicons}|dock]",
                "[{dock}|{dockicons}] smaller",
                "[decrease|reduce|lower|turn down] {dock} [icon |]size",
                "[decrease|reduce] the size of [{dock}|{dockicons}]",
                "shrink [{dock}|{dockicons}]",
                "[{dock} is|{dockicons} are] too big",
            ]),
            exact: ways(&["[make|set] [{dock}|{dockicons}|{dock} icon size|{dock} size] [to |at |]#[ px| pixels| pixel|]", "{the}dock [icon size|icons|size] [to |at |]#[ px| pixels| pixel|]"]),
            more_does: "Make the Dock's icons bigger",
            less_does: "Make the Dock's icons smaller",
            exact_does: "Make the Dock's icons # pixels",
            done: "The Dock's icons are # pixels now.",
        }),
        setting(
            "dock.iconSpacing",
            vec![
                pick("compact", "Bring the Dock's icons closer together", "The Dock's icons sit closer together now.", &[
                    "[move|bring|put|push|squeeze] {dockicons} [closer|closer together|together]",
                    "less [space|room] between {dockicons}",
                    "[compact|tighter|tight] dock [spacing|icons|icon spacing]",
                    "make {dock} [compact|more compact|tighter]",
                ]),
                pick("roomy", "Give the Dock's icons more room", "The Dock's icons have more room now.", &[
                    "[more|add|add more] [space|room] between {dockicons}",
                    "give {dockicons} more [space|room]",
                    "spread {dockicons} [out|apart]",
                    "spread out {dockicons}",
                    "[roomy|roomier|wide|wider] dock [spacing|icons|icon spacing]",
                    "make {dock} [roomy|roomier]",
                ]),
                pick("normal", "Put the Dock's icons back to normal spacing", "The Dock's icons are back to normal spacing.", &["[normal|default|regular] dock [spacing|icon spacing]", "[normal|default] space between {dockicons}"]),
            ],
        ),
        setting(
            "dock.magnification",
            vec![
                pick("classic", "Make the Dock's icons grow under the pointer", "The Dock's icons grow under the pointer now.", &[
                    "{on} [{dock} |]magnification",
                    "[{dock} |]magnification on",
                    "[magnify|zoom] {dockicons}",
                    "make {dockicons} [grow|zoom|magnify|get bigger][ when i [point at|hover over] them| when i hover| on hover| under {mouse}|]",
                    "[mac|macos] [style |][dock |]magnification",
                ]),
                pick("subtle", "Make the Dock's icons grow a little under the pointer", "The Dock's icons grow a little under the pointer now.", &["[subtle|gentle|less|a little] [dock |]magnification", "make {dockicons} grow [a little|slightly]"]),
                pick("off", "Keep the Dock's icons one size under the pointer", "The Dock's icons stay one size under the pointer now.", &[
                    "{off} [{dock} |]magnification",
                    "[{dock} |]magnification off",
                    "no [dock |]magnification",
                    "stop {dockicons} [growing|zooming|getting bigger]",
                    "stop [magnifying|zooming] {dockicons}",
                ]),
            ],
        ),
        setting(
            "dock.launchAnimation",
            vec![
                pick("bounce", "Make the Dock's icons bounce when you open an app", "The Dock's icons bounce when you open an app now.", &["make {dockicons} [bounce|jump|hop][ when i [open|click|launch] [them|it|one|apps|an app]|]", "bouncy [dock |]icons"]),
                pick("jelly", "Make the Dock's icons squash like jelly when you open an app", "The Dock's icons squash and stretch when you open an app now.", &["make {dockicons} [wobble|squash|squish|jelly|like jelly][ when i [open|click|launch] [them|it|one|apps|an app]|]", "jelly [dock |]icons"]),
                pick("none", "Keep the Dock's icons still when you open an app", "The Dock's icons stay still when you open an app now.", &["stop {dockicons} [bouncing|jumping|hopping|wobbling|moving]", "{off} {the}[launch|dock launch] animation", "no launch animation"]),
            ],
        ),
        switch(
            "dock.showLabels",
            "[{the}[dock labels|dock names|app names|app labels]|{the}[labels|names|app names] [under|on|below|in] [{dockicons}|{dock}|{the}icons]|app names in {dock}]",
            true,
            ("Show app names in the Dock", "The Dock shows app names now."),
            ("Hide app names in the Dock", "The Dock doesn't show app names now."),
        ),
        switch(
            "dock.livePreviews",
            "{the}[window previews|dock previews|live previews|live window previews|dock window previews]",
            true,
            ("Show a window's picture when you point at its app in the Dock", "Point at an open app in the Dock to see its windows."),
            ("Hide window previews in the Dock", "The Dock doesn't show window previews now."),
        ),
        setting(
            "dock.locked",
            vec![
                pick("true", "Lock the Dock so its apps stay put", "The Dock is locked. Its apps can't be dragged or unpinned by accident.", &["lock {dock}", "lock {dockicons}", "{on} the dock lock", "stop [me |]moving {dockicons}"]),
                pick("false", "Unlock the Dock", "The Dock is unlocked. Drag its apps where you like.", &["unlock {dock}", "unlock {dockicons}", "{off} the dock lock", "let me move {dockicons}"]),
            ],
        ),
        setting(
            "dock.indicator",
            vec![
                pick("dot", "Mark open apps with a dot", "Open apps have a dot under them now.", &["mark [open|running] apps with [a dot|dots]", "[use |show |put |][a dot|dots] under [{dockicons}|open apps|running apps]"]),
                pick("line", "Mark open apps with a line", "Open apps have a line under them now.", &["mark [open|running] apps with [a line|lines]", "[use |show |put |][a line|lines] under [{dockicons}|open apps|running apps]"]),
                pick("none", "Hide the marks under open apps", "Open apps have no mark now.", &[
                    "[hide|remove|no|get rid of|take away] {the}[dots|lines|marks|dot|line] under [{dockicons}|open apps|running apps|{the}icons]",
                    "[dont mark|stop marking] [open|running] apps",
                ]),
            ],
        ),
        setting(
            "dock.systemArea",
            vec![
                pick("dock", "Put the clock and system icons in the Dock", "The clock and system icons are in the Dock now.", &["[move|put|show|have] {the}[clock|system icons|clock and system icons] [to|in|on|into] {dock}", "{the}clock in {dock}"]),
                pick("topbar", "Put the clock and system icons in the Top Bar", "The clock and system icons are in the Top Bar now.", &["[move|put|show|have] {the}[clock|system icons|clock and system icons] [to|in|on|into] {bar}", "{the}clock in {bar}"]),
            ],
        ),
        setting(
            "dock.finish",
            named(
                FINISHES,
                "Make the Dock {it}",
                "The Dock is {it} now.",
                &[
                    "make {dock} [look like |look |out of |][a |an |]{it}",
                    "[a |an |]{it} dock",
                    "[use|try|put on|show me] [a |an |the |]{it} dock[ finish| look|]",
                    "[change|switch|set|turn] {dock}[ finish| look| material| colour|] [to|into] [a |an |]{it}",
                ],
            ),
        ),
    ]
}

fn top_bar() -> Vec<Setting> {
    vec![
        setting(
            "topBar.autoHide",
            vec![
                pick("always", "Hide the Top Bar until you point at the top", "The Top Bar hides itself now. Point at the top of the screen and it comes back.", &[
                    "[hide|auto hide|autohide|always hide|tuck away] {bar}",
                    "[tuck|put] {bar} away",
                    "[keep|leave] {bar} hidden",
                    "make {bar} [hide|hide itself|auto hide|autohide|disappear|go away]",
                    "get {bar} out of [the|my] way",
                    "{on} {bar} [auto hide|autohide]",
                    "{bar} [auto hide|autohide] on",
                ]),
                pick("overlap", "Hide the Top Bar only while a window covers it", "The Top Bar steps aside while a window covers it, and comes back after.", &["[only |][hide|auto hide] {bar} [only |][when|if|while] {covered}", "[only |]hide {bar} behind windows"]),
                pick("never", "Keep the Top Bar in sight", "The Top Bar stays in sight now.", &[
                    "[show|show me|always show|unhide|bring back|keep showing] {bar}",
                    "bring {bar} back",
                    "[keep|leave] {bar} {showing}",
                    "[stop hiding|dont hide|never hide|dont auto hide|stop auto hiding] {bar}",
                    "{off} {bar} [auto hide|autohide]",
                    "{bar} [auto hide|autohide] off",
                ])
                .also(&[("topBar.enabled", "true")]),
            ],
        ),
        setting(
            "topBar.enabled",
            vec![
                pick("true", "Turn on the Top Bar", "The Top Bar is on.", &["{on} {bar}", "[turn|switch] {bar} on", "{bar} on", "[add|use|open] {bar}"]),
                pick("false", "Turn off the Top Bar", "The Top Bar is off. Say \"turn on the Top Bar\" to have it back.", &["{off} {bar}", "[turn|switch] {bar} off", "{bar} off", "[remove|get rid of|take away|close|no|dont use|stop using] {bar}"]),
            ],
        ),
        switch(
            "topBar.showSearch",
            "[{the}search[ box| pill| button| key|] [in|on] {bar}|{the}[top bar|topbar] search[ box| pill| button|]]",
            true,
            ("Show search in the Top Bar", "Search is in the Top Bar now."),
            ("Take search out of the Top Bar", "Search is out of the Top Bar now. Its shortcut still works."),
        )
        .or_on(&["put {the}search[ box| pill| button|] in {bar}"]),
        switch(
            "topBar.showMediaControls",
            "[{the}[music|media|song][ controls| player| buttons|] [in|on] {bar}|{the}[top bar|topbar] [music|media][ controls| player| buttons|]]",
            true,
            ("Show music controls in the Top Bar", "Music controls show in the Top Bar while something plays."),
            ("Take the music controls out of the Top Bar", "The music controls are out of the Top Bar now."),
        )
        .or_on(&["put {the}[music|media][ controls| player|] in {bar}"]),
        switch(
            "topBar.showTrayKey",
            "{the}tray [key|button|arrow][ [in|on] {bar}|]",
            true,
            ("Show the Tray key in the Top Bar", "The Tray key is at the right of the Top Bar. It shows your tray icons for a few seconds."),
            ("Hide the Tray key", "The Tray key is hidden now."),
        ),
        switch(
            "topBar.pointerHalo",
            "{the}[pointer halo|cursor halo|mouse halo|halo]",
            true,
            ("Show a ring where clicks pass through the Top Bar", "A ring shows where clicks pass through the Top Bar now."),
            ("Hide the ring where clicks pass through the Top Bar", "The ring at the pointer is off now."),
        ),
        setting(
            "topBar.clockHours",
            vec![
                pick("24", "Show the time in 24 hours", "The clock uses 24-hour time now.", &["[use |show |switch to |set |][the |a |][24 hour|24 hours|military] [clock|time|format]", "[show|set] {the}[clock|time] [in|to] [24 hour[s|]|24 hour time|military time]", "make {the}clock 24 hour[s|]"]),
                pick("12", "Show the time with AM and PM", "The clock uses AM and PM now.", &["[use |show |switch to |set |][the |a |][12 hour|12 hours|am pm|am/pm] [clock|time|format]", "[show|set] {the}[clock|time] [in|to|with] [12 hour[s|]|12 hour time|am pm|am/pm|am and pm]", "use am and pm", "make {the}clock 12 hour[s|]"]),
            ],
        ),
        setting(
            "topBar.clockFormat",
            vec![
                pick("datetime", "Show the date with the time", "The clock shows the date as well now.", &["[show|add|bring back] {the}date[ [in|on] {bar}| [by|next to|with|in] {the}[clock|time]|]", "show the date and time", "show the time and date"]),
                pick("time", "Show only the time", "The clock shows only the time now.", &["[hide|remove|dont show|stop showing] {the}date[ [in|on|from] {bar}| [by|next to|with|in] {the}[clock|time]|]", "[only|just] show the time", "show [only|just] the time"]),
            ],
        ),
        setting(
            "topBar.clockPosition",
            vec![
                pick("center", "Put the clock in the middle of the Top Bar", "The clock is in the middle of the Top Bar now.", &["[move|put|show|have] {the}clock [in|to|at|on] the [middle|centre][ of {bar}| of the screen|]", "[centre|middle] {the}clock"]),
                pick("right", "Put the clock on the right of the Top Bar", "The clock is on the right of the Top Bar now.", &["[move|put|show|have] {the}clock [back |][in|to|at|on] the right[ side|][ of {bar}| of the screen|]"]),
            ],
        ),
        setting(
            "topBar.finish",
            named(
                FINISHES,
                "Make the Top Bar {it}",
                "The Top Bar is {it} now.",
                &[
                    "make {bar} [look like |look |out of |][a |an |]{it}",
                    "[a |an |]{it} [top bar|topbar]",
                    "[use|try|put on|show me] [a |an |the |]{it} [top bar|topbar][ finish| look|]",
                    "[change|switch|set|turn] {bar}[ finish| look| material| colour|] [to|into] [a |an |]{it}",
                ],
            )
            .into_iter()
            .chain([pick("", "Make the Top Bar match the Dock", "The Top Bar matches the Dock now.", &["make {bar} [match|look like|the same as] {dock}", "match {bar} [to|with] {dock}", "[give|use] {bar} the [same look|same finish] as {dock}"])])
            .collect(),
        ),
    ]
}

fn look() -> Vec<Setting> {
    vec![
        setting("theme.uiScale", vec![pick("100", "Put Lens's text back to normal size", "Lens's text and buttons are back to normal size.", &["[normal|regular|default|standard] [text|font] size", "make {the}[text|font|letters|everything] [normal|normal size|normal again|the normal size]", "reset {the}[text|font] size", "[normal|regular] size text"])]).dial(Dial {
            step: 5.0,
            lo: 90.0,
            hi: 125.0,
            per: 1.0,
            more: ways(&[
                "[bigger|larger] [text|font|fonts|letters|writing|words|buttons|everything]",
                "make {the}[text|font|fonts|letters|writing|words|buttons|interface|text and buttons] [bigger|larger]",
                "make [lens|everything|things|all of lens] [bigger|larger]",
                "[increase|raise|turn up] {the}[text|font|interface] size",
                "{the}[text|font] size up",
                "scale [lens|everything] up",
                "scale up [lens|everything]",
                "[{the}[text|font|writing|interface] is|everything is|the letters are|the words are] too small",
            ]),
            less: ways(&[
                "smaller [text|font|fonts|letters|writing|words|buttons|everything]",
                "make {the}[text|font|fonts|letters|writing|words|buttons|interface|text and buttons] smaller",
                "make [lens|everything|things|all of lens] smaller",
                "[decrease|reduce|lower|turn down] {the}[text|font|interface] size",
                "{the}[text|font] size down",
                "scale [lens|everything] down",
                "scale down [lens|everything]",
                "[{the}[text|font|writing|interface] is|everything is|the letters are|the words are] too big",
            ]),
            exact: ways(&["[set |make |change |]{the}[text size|font size|text|interface size|interface scale|ui scale|text scale] [to |at |]#[ percent|]", "scale [lens|everything] to #[ percent|]"]),
            more_does: "Make Lens's text and buttons bigger",
            less_does: "Make Lens's text and buttons smaller",
            exact_does: "Set Lens's text and buttons to #%",
            done: "Lens's text and buttons are at #% now.",
        }),
        setting(
            "theme.fontFamily",
            named(
                &[
                    ("rounded-arial", "Rounded", "[rounded|round|default|normal]"),
                    ("inter-sans", "Modern", "[modern|inter|sans|sans serif]"),
                    ("tech-mono", "Monospace", "[monospace|mono|typewriter|coding|code]"),
                    ("editorial-serif", "Serif", "[serif|editorial|bookish]"),
                    ("pixel", "Pixel", "[pixel|pixelated|8 bit|retro]"),
                    ("classic-ui", "Classic", "[classic|segoe|windows]"),
                    ("tahoma", "Tahoma", "tahoma"),
                    ("lucida", "Lucida", "lucida"),
                    ("trebuchet", "Trebuchet", "trebuchet"),
                ],
                "Use the {it} font in Lens",
                "Lens's text is in the {it} font now.",
                &["[use |try |switch to |change to |][a |the |]{it} font", "[change|set|switch] {the}font to [a |the |]{it}[ font| one|]", "make {the}font {it}"],
            ),
        ),
        setting(
            "theme.motion",
            vec![
                pick("reduce", "Keep movement in Lens to a minimum", "Lens keeps movement to a minimum now.", &[
                    "{off} {the}[animations|animation|motion|movement]",
                    "[no|no more|remove|get rid of|less|fewer|reduce|cut down on|cut] {the}[animations|animation|motion|movement]",
                    "[{the}animations|{the}animation|motion] off",
                    "[turn|switch] {the}[animations|motion] off",
                    "{on} [reduced|reduce] motion",
                    "[use |]reduced motion",
                    "stop [everything|things|lens|it all] moving",
                ]),
                pick("full", "Turn on all of Lens's animations", "Lens moves in full now.", &[
                    "{on} {the}[animations|animation|motion]",
                    "[{the}animations|{the}animation|motion] on",
                    "[turn|switch] {the}[animations|motion] on",
                    "[more|full|bring back|all] {the}[animations|animation|motion|movement]",
                ]),
                pick("system", "Move as much as Windows is set to", "Lens moves as much as Windows is set to now.", &["{off} [reduced|reduce] motion", "[normal|default|regular] [motion|animations]", "follow windows for [motion|animations]"]),
            ],
        ),
        setting(
            "theme.contrast",
            vec![
                pick("high", "Make every edge and label in Lens stronger", "High contrast is on: panels are solid, and edges and labels are stronger.", &["{on} high contrast[ mode|]", "[use |]high contrast[ mode|][ on|]", "[more|higher|increase|increase the|raise the] contrast", "make {the}[contrast|text contrast] [higher|stronger]"]),
                pick("system", "Go back to standard contrast", "Contrast is back to standard.", &["{off} high contrast[ mode|]", "high contrast[ mode|] off", "[no|stop using] high contrast", "[normal|standard|less|lower|reduce|reduce the|lower the] contrast"]),
            ],
        ),
        setting("theme.glassOpacity", vec![]).dial(Dial {
            step: 0.05,
            lo: 0.4,
            hi: 1.0,
            per: 100.0,
            more: ways(&[
                "make [lens|{the}glass|{the}panels] [more solid|less see through|less transparent|less glassy]",
                "[less|reduce|reduce the|lower|lower the|turn down the|decrease|decrease the] [transparency|transparent|see through]",
                "more [solid|opaque|opacity]",
                "[increase|raise|turn up] {the}[glass |]opacity",
                "[lens is|{the}panels are] too [see through|transparent]",
            ]),
            less: ways(&[
                "make [lens|{the}glass|{the}panels] [more see through|more transparent|more glassy|see through|transparent|less solid]",
                "[more|increase|increase the|raise|raise the|turn up the] [transparency|transparent|see through|glassy]",
                "less [solid|opaque|opacity]",
                "[decrease|reduce|lower|turn down] {the}[glass |]opacity",
                "[lens is|{the}panels are] too solid",
            ]),
            exact: ways(&["[set |make |change |]{the}[glass opacity|opacity|panel opacity] [to |at |]#[ percent|]", "# percent [opacity|glass|solid|solid glass]", "[set |make |]{the}[glass|panels] [to |at |]# percent[ solid|]"]),
            more_does: "Make Lens's glass more solid",
            less_does: "Make Lens's glass more see-through",
            exact_does: "Set Lens's glass to #% solid",
            done: "Lens's glass is #% solid now.",
        }),
        setting("theme.blurPx", vec![pick("0", "Turn off the blur behind Lens's glass", "Lens's glass doesn't blur what's behind it now.", &["{off} {the}[glass |]blur", "no [glass |]blur", "{the}[glass |]blur off", "stop blurring[ behind {the}glass| the background|]"])]).dial(Dial {
            step: 4.0,
            lo: 0.0,
            hi: 40.0,
            per: 1.0,
            more: ways(&["[more|increase|increase the|raise the|turn up the] [glass |]blur", "make {the}[glass|panels] [blurrier|more blurry|more blurred]", "blur [more|the glass more]"]),
            less: ways(&["[less|decrease|decrease the|reduce|reduce the|lower the|turn down the] [glass |]blur", "make {the}[glass|panels] [less blurry|less blurred|clearer]", "blur [less|the glass less]"]),
            exact: ways(&["[set |]{the}[glass blur|blur] [to |at |]#[ px| pixels|]"]),
            more_does: "Blur more behind Lens's glass",
            less_does: "Blur less behind Lens's glass",
            exact_does: "Blur # pixels behind Lens's glass",
            done: "Lens's glass blurs # pixels now.",
        }),
        setting(
            "theme.borderRadius",
            vec![
                pick("0", "Make Lens's corners square", "Lens's corners are square now.", &["[square|sharp|straight|no round|no rounded] corners", "make {the}corners [square|sharp|straight]", "{off} rounded corners"]),
                pick("12", "Make Lens's corners round", "Lens's corners are round now.", &["[use |][round|rounded] corners", "make {the}corners [round|rounded]", "{on} rounded corners", "round {the}corners"]),
            ],
        )
        .dial(Dial {
            step: 3.0,
            lo: 0.0,
            hi: 20.0,
            per: 1.0,
            more: ways(&["[rounder|more rounded|more round|softer] corners", "make {the}corners [rounder|more rounded|more round|softer]", "round {the}corners more"]),
            less: ways(&["[sharper|squarer|less rounded|less round] corners", "make {the}corners [sharper|squarer|less rounded|less round]", "round {the}corners less"]),
            exact: ways(&["[set |make |]{the}[corner radius|corners|roundness] [to |at |]#[ px| pixels|]", "# [px|pixel|pixels] corners", "round {the}corners by #[ px| pixels|]"]),
            more_does: "Make Lens's corners rounder",
            less_does: "Make Lens's corners sharper",
            exact_does: "Round Lens's corners by # pixels",
            done: "Lens's corners are rounded by # pixels now.",
        }),
        Setting { turns_on: Some("live.nightLight"), ..setting("live.nightLightWarmth", vec![]) }.dial(Dial {
            step: 10.0,
            lo: 10.0,
            hi: 100.0,
            per: 1.0,
            more: ways(&["[stronger|warmer|more] {night}", "make {the}{night} [stronger|warmer|more orange]", "{the}{night} [stronger|warmer|up]", "[increase|raise|turn up] {the}{night}[ strength| warmth|]", "turn {the}{night} up"]),
            less: ways(&["[weaker|cooler|softer|less] {night}", "make {the}{night} [weaker|cooler|softer|less strong|less warm|less orange]", "{the}{night} [weaker|cooler|softer|down]", "[decrease|reduce|lower|turn down] {the}{night}[ strength| warmth|]", "turn {the}{night} down"]),
            exact: ways(&["[set |make |change |put |turn |]{the}{night}[ strength| warmth|] [to |at |on |]# percent", "set {the}{night}[ strength| warmth|] to #", "{the}{night}[ strength| warmth|] #", "# percent {night}", "[screen |]warmth [to |at |]# percent"]),
            more_does: "Make the night light warmer",
            less_does: "Make the night light cooler",
            exact_does: "Set the night light to #%",
            done: "The night light is on, at #%.",
        }),
        setting("theme.accentMode", vec![pick("windows", "Use the accent colour from Windows", "Lens uses your Windows accent colour now.", &["[use|match|follow|copy] [the |my |]windows accent[ colour|]", "[use|get|take] {the}accent[ colour|] from windows", "match windows[ colours| colour|]"])]),
        setting(
            "theme.accentStrength",
            vec![
                pick("vivid", "Show more of your accent colour", "Lens shows more of your accent colour now.", &["[more|stronger|bolder|brighter|vivid] accent[ colour|]", "make {the}accent[ colour|] [stronger|bolder|brighter|vivid|more vivid|pop]", "more of {the}accent[ colour|]"]),
                pick("subtle", "Show less of your accent colour", "Lens shows less of your accent colour now.", &["[less|softer|subtler|weaker|subtle] accent[ colour|]", "make {the}accent[ colour|] [softer|subtler|weaker|subtle|less vivid]", "less of {the}accent[ colour|]"]),
                pick("balanced", "Show your accent colour the usual amount", "Your accent colour is back to the usual amount.", &["[normal|balanced|default] accent strength", "make {the}accent[ colour|] [balanced|normal]"]),
            ],
        ),
        setting(
            "theme.locale",
            named(
                LANGUAGES,
                "Switch Lens to {it}",
                "Lens is set to {it}. Only Settings is translated so far.",
                &["[change|switch|set|put] {the}language to {it}", "[change|switch|put|turn|set|have] lens [to|into|in] {it}", "{the}language {it}", "[use|speak] {it} in lens", "in {it}"],
            )
            .into_iter()
            .chain([pick("auto", "Use the language Windows uses", "Lens follows Windows' language now.", &["[use|follow|match] windows language", "[change|switch|set] {the}language to [automatic|auto|windows language]"])])
            .collect(),
        ),
        setting(
            "iconStyle.theme",
            named(
                &[
                    ("obsidian-squircle", "dark", "[dark|black]"),
                    ("frosted-glass", "frosted", "[frosted|frosted glass|glass]"),
                    ("monochrome", "matte", "[matte|monochrome|black and white|one colour]"),
                    ("accent-duotone", "two-tone", "[two tone|duotone|accent coloured]"),
                ],
                "Make icon tiles {it}",
                "Icon tiles are {it} now.",
                &["[use |try |][the |]{it} [icons|icon tiles|app icons]", "make {the}[icons|icon tiles|app icons] {it}", "[change|switch|set] {the}[icons|icon tiles|app icons|icon style] to {it}"],
            )
            .into_iter()
            .chain([pick("native", "Show icons in full colour with no tile", "Icons are in full colour with no tile now.", &["[use |show |][full colour|normal|original|real|plain] [icons|app icons]", "[no|remove {the}|hide {the}|get rid of {the}] icon tiles", "make {the}[icons|app icons] [full colour|normal|normal again]"])])
            .collect(),
        ),
        setting(
            "iconStyle.shape",
            named(
                &[("squircle", "soft squares", "[soft square|soft squares|squircle|squircles]"), ("rounded", "rounded squares", "[square|squares|rounded square|rounded squares]"), ("circle", "circles", "[round|circle|circles|circular]")],
                "Make icon tiles {it}",
                "Icon tiles are {it} now.",
                &["[use |try |][the |]{it} [icons|icon tiles|app icons]", "make {the}[icons|icon tiles|app icons] {it}", "[change|switch|set] {the}[icons|icon tiles|app icons|icon shape] to {it}"],
            ),
        ),
    ]
}

fn windows() -> Vec<Setting> {
    vec![
        switch("windowControls.enabled", "{buttons}", true, ("Put Lens's window buttons on your apps", "Lens's window buttons are on your apps now."), ("Leave window buttons to Windows", "Windows draws its own buttons again."))
            .or_off(&["use windows own [window |]buttons", "[use|bring back|show] [the |][normal|windows|original] window buttons"]),
        setting(
            "windowControls.position",
            named(&[("top-left", "left", "left"), ("top-right", "right", "right")], "Put window buttons on the {it}", "Window buttons are on the {it} now, where a title bar has room.", &["[move|put|have|show|set] {buttons} [back |][on|to|at] the {it}[ side|]", "{buttons} on the {it}"]),
        ),
        setting(
            "windowControls.style",
            named(
                &[
                    ("traffic-classic", "Classic", "[classic|mac|mac style|macos|coloured|traffic light]"),
                    ("traffic-muted", "Soft", "[soft|muted|softer]"),
                    ("minimal-dots", "Small dots", "[small dot|small dots|dot|dots|tiny]"),
                    ("accent-pills", "Pill", "[pill|pills]"),
                    ("caption", "Windows-style", "[windows style|windows 11|windows 11 style|windows 10]"),
                ],
                "Use {it} window buttons",
                "Window buttons are {it} now.",
                &["[use |try |switch to |][the |]{it} window buttons", "make {buttons} {it}", "[change|switch|set] {buttons} to {it}"],
            )
            .into_iter()
            .map(|c| c.also(&[("windowControls.enabled", "true")]))
            .collect(),
        ),
        setting(
            "windowControls.frameStyle",
            named(
                &[("obsidian-hairline", "a thin border", "[thin|plain|normal]"), ("accent-glow", "a border in your accent colour", "[accent|accent coloured|glowing|coloured]"), ("neon", "a neon border", "neon")],
                "Give windows {it}",
                "Windows have {it} now.",
                &["[use |show |add |try |give me |put |][a |the |][{it}] window [border|borders|frame|frames|outlines][ on windows|]", "make {frames} {it}"],
            )
            .into_iter()
            .map(|c| c.also(&[("windowControls.frameBorderEnabled", "true")]))
            .chain([pick("none", "Take the borders off windows", "Windows have no Lens border now.", &["{off} {frames}", "[no|hide|remove|get rid of|take away] {frames}", "{frames} off"]).also(&[("windowControls.frameBorderEnabled", "false")])])
            .chain([pick("windows", "Give windows their own frames back", "Windows have Windows' own frames now.", &["[use |go back to |switch to |bring back |put back ][windows|the original|the normal windows] window [borders|frames]", "give windows their own [frames|borders] back"]).also(&[("windowControls.frameBorderEnabled", "true")])])
            .collect(),
        ),
        setting(
            "windowStyling.dimInactive",
            vec![
                pick("20", "Dim the windows you aren't using", "Windows you aren't using are dimmed now.", &[
                    "[dim|darken|fade] {the}[other|inactive|unused|background|unfocused] windows",
                    "[dim|darken|fade] [the |][windows|apps] [im not using|behind this|behind this one|in the background]",
                    "[dim|darken|fade] everything [else|but this|except this|but this window|except this window]",
                ]),
                pick("0", "Stop dimming windows", "Windows you aren't using aren't dimmed now.", &["[stop dimming|dont dim|undim|stop darkening|stop fading] {the}[other |inactive |unused |background |unfocused |]windows"]),
            ],
        ),
        switch("tiling.enabled", "{the}[automatic tiling|auto tiling|window tiling|tiling]", false, ("Tile new windows by themselves", "New windows tile themselves now."), ("Stop tiling new windows", "New windows open where they like now."))
            .or_on(&["tile {the}[new windows|windows] [automatically|by themselves|for me]", "[automatically|auto] tile {the}[new |]windows"])
            .or_off(&["stop [auto |automatically |]tiling {the}[new |]windows", "dont tile {the}[new |]windows"]),
        switch("altDrag.enabled", "{the}[alt drag|alt dragging|alt and drag]", false, ("Move windows by holding a key and dragging anywhere in them", "Hold Alt and drag anywhere in a window to move it."), ("Turn off Alt and drag", "Holding Alt and dragging is back to what each app does."))
            .or_on(&["let me [drag|move] windows [with|by holding] alt"]),
        switch("func.altTabOverview", "[lens|the overview|overview] for alt tab", false, ("Open Lens Overview with Alt+Tab", "Alt+Tab opens Lens Overview now."), ("Give Alt+Tab back to Windows", "Alt+Tab is Windows' own again."))
            .or_on(&["open [the |lens |]overview with alt tab", "make alt tab open [the |lens |]overview", "alt tab [opens |][the |lens |]overview"])
            .or_off(&["use windows[ own|] alt tab", "[normal|windows] alt tab", "give alt tab back to windows"]),
    ]
}

const WALLPAPER_OFF: &str = "That works on Lens's own wallpaper, and it's off. Turn it on in Settings › Appearance › Lens Wallpaper.";

fn desktop() -> Vec<Setting> {
    vec![
        setting(
            "func.targetMonitor",
            vec![
                pick("cursor", "Show the Dock on every display", "Every display has the Dock now.", &["[show|put|have|use] {dock} on {screens}", "{dock} on {screens}"]),
                pick("primary", "Show the Dock only on your main display", "The Dock is only on your main display now.", &["[show|put|have|use|keep] {dock} [only |just |]on [the |my |][main|primary] [screen|display|monitor][ only|]", "[only|just] show {dock} on [the |my |][main|primary] [screen|display|monitor]"]),
            ],
        ),
        switch("func.desktopRow", "{the}desktop row", true, ("Show your desktop as one tidy row", "Your desktop is one row at the top left now. No file moved."), ("Put your desktop icons back", "Your desktop icons are back where they were."))
            .or_on(&["show {the}desktop [as|in] [a|one] row"]),
        switch("func.keepIconsClear", "icons clear of {dock}", false, ("Move desktop icons out from under the Dock", "Desktop icons move out from under the Dock now, and go back when it moves."), ("Leave desktop icons where they are", "Desktop icons stay where they are now."))
            .or_on(&["keep {the}[desktop |][icons|files] clear of {dock}", "[move|get] {the}[desktop |][icons|files] out from [under|behind] {dock}", "stop {dock} covering {the}[desktop |][icons|files]"]),
        switch("hotCorners.enabled", "{the}hot corners", false, ("Turn on hot corners", "Hot corners are on. Push the pointer into a corner to use one."), ("Turn off hot corners", "Hot corners are off.")),
        switch("dndSchedule.enabled", "{the}[quiet hours|do not disturb schedule]", false, ("Turn on quiet hours", "Quiet hours are on."), ("Turn off quiet hours", "Quiet hours are off.")),
        setting(
            "dndSchedule.autoFullscreen",
            vec![
                pick("true", "Hold notifications while something is full screen", "Notifications wait while a game, video or presentation is full screen.", &[
                    "[mute|silence|hide|pause|hold|no|stop|dont show|block] [notifications|notification] [in|during|while im in|when im in|while im playing|when im playing|while i play|when i play] {fullscreen}",
                ]),
                pick("false", "Show notifications in full screen too", "Notifications show in full screen too now.", &["[show|allow] [notifications|notification] [in|during|while im in|when im in|while im playing|when im playing] {fullscreen}"]),
            ],
        ),
        switch("cursorFx.spotlight", "{the}[pointer spotlight|cursor spotlight|mouse spotlight|spotlight|presenter mode]", false, ("Turn on the pointer spotlight", "The spotlight is on. Ctrl+Shift+F8 shows and hides it."), ("Turn off the pointer spotlight", "The spotlight is off.")),
        switch("cursorFx.ripples", "{the}[click ripples|pointer ripples|cursor ripples|mouse ripples|ripples][ when i click|]", true, ("Show rings where you click", "Rings show where you click now."), ("Stop showing rings where you click", "Clicks have no rings now.")),
        switch("cursorFx.glowTrail", "{the}[glow trail|pointer glow|cursor glow|mouse glow|pointer trail|cursor trail|mouse trail]", true, ("Give the pointer a soft glow", "A soft glow follows the pointer now."), ("Take the glow off the pointer", "The pointer has no glow now.")),
        switch("cursorFx.cometTrail", "{the}[comet trail|pointer comet|cursor comet|comet]", true, ("Give the pointer a comet trail", "The pointer has a comet trail now."), ("Take the comet trail off the pointer", "The pointer has no comet trail now.")),
        switch("cursorFx.shakeToFind", "shake to find[ {mouse}|]", false, ("Shake the mouse to find the pointer", "Shake the mouse side to side to see where the pointer is."), ("Turn off shaking the mouse to find the pointer", "Shaking the mouse does nothing special now."))
            .or_on(&["[find|show|show me] {mouse} when i shake [it|the mouse]", "let me shake [it|the mouse] to find [it|{mouse}]"]),
        setting("wallpaper.dim", vec![pick("0", "Stop dimming the wallpaper", "The wallpaper isn't dimmed now.", &["[stop dimming|dont dim|undim] {papers}", "[normal|full] wallpaper brightness"])]).needs("wallpaper.enabled", WALLPAPER_OFF).dial(Dial {
            step: 10.0,
            lo: 0.0,
            hi: 80.0,
            per: 1.0,
            more: ways(&["[dim|darken|dim down] {papers}[ more|]", "make {papers} [darker|dimmer]", "[darker|dimmer] [wallpaper|background]", "{papers} is too bright"]),
            less: ways(&["[brighten|lighten] {papers}[ up|]", "make {papers} [brighter|lighter]", "[brighter|lighter] [wallpaper|background]", "{papers} is too dark"]),
            exact: ways(&["dim {papers} [to|by] #[ percent|]"]),
            more_does: "Dim the wallpaper",
            less_does: "Brighten the wallpaper",
            exact_does: "Dim the wallpaper by #%",
            done: "The wallpaper is dimmed by #% now.",
        }),
        setting("wallpaper.blur", vec![pick("0", "Stop blurring the wallpaper", "The wallpaper isn't blurred now.", &["[stop blurring|dont blur|unblur|sharpen] {papers}", "{papers} blur off"])]).needs("wallpaper.enabled", WALLPAPER_OFF).dial(Dial {
            step: 6.0,
            lo: 0.0,
            hi: 40.0,
            per: 1.0,
            more: ways(&["blur {papers}[ more|]", "make {papers} [blurry|blurrier|blurred|more blurry]", "[blurrier|blurry|blurred] [wallpaper|background]"]),
            less: ways(&["blur {papers} less", "make {papers} [less blurry|clearer|sharper]"]),
            exact: ways(&["blur {papers} [to|by] #[ px| pixels|]"]),
            more_does: "Blur the wallpaper",
            less_does: "Blur the wallpaper less",
            exact_does: "Blur the wallpaper by # pixels",
            done: "The wallpaper is blurred by # pixels now.",
        }),
        setting(
            "settingsMode",
            vec![
                pick("advanced", "Show every option in Settings", "Settings shows every option now.", &["[show|show me] [all|all the|every|every single] [settings|setting|options|option][ in settings|]", "[use |switch to |turn on |][advanced|full] settings", "advanced mode in settings"]),
                pick("simple", "Show the everyday options in Settings", "Settings shows the everyday options now. The rest is under More options.", &["[use |switch to |turn on |show |][simple|basic] settings", "[make settings simple|simple mode in settings|show fewer settings]"]),
            ],
        ),
    ]
}

/// The sentence as the table spells it: no apostrophes, hyphens or American spellings, and without
/// the words that only lead into a wish.
pub(super) fn plain(t: &str) -> String {
    let mut s = String::with_capacity(t.len() + 8);
    for c in t.chars() {
        match c {
            '\'' | '"' => {}
            '-' | '+' | ',' => s.push(' '),
            '%' => s.push_str(" percent"),
            // "48px" is "48 px".
            c if c.is_alphabetic() && s.ends_with(|p: char| p.is_ascii_digit()) => {
                s.push(' ');
                s.push(c);
            }
            c => s.push(c),
        }
    }
    let words = s.split_whitespace().map(|w| match w {
        "color" => "colour",
        "colors" => "colours",
        "colored" => "coloured",
        "center" => "centre",
        "gray" => "grey",
        "fiber" => "fibre",
        "aluminum" => "aluminium",
        "h" => "hour",
        w => w,
    });
    let mut s = words.collect::<Vec<_>>().join(" ");
    for (lead, becomes) in [("i dont want any ", "no "), ("i dont want ", "no "), ("i want ", ""), ("i would like ", ""), ("id like ", ""), ("i prefer ", ""), ("id prefer ", ""), ("give me ", ""), ("can i have ", ""), ("set it so ", "")] {
        if let Some(rest) = s.strip_prefix(lead) {
            s = format!("{becomes}{rest}");
            break;
        }
    }
    for tail in [" in lens", " for lens", " on lens", " again", " instead", " too"] {
        if let Some(rest) = s.strip_suffix(tail).filter(|r| r.contains(' ')) {
            s = rest.to_string();
        }
    }
    s
}

/// The sentence without "a bit" or "a lot", and how many notches that is.
pub(super) fn notches(say: &str) -> (String, i64) {
    for (words, n) in [("a little bit", 1), ("a bit", 1), ("a little", 1), ("a touch", 1), ("a tad", 1), ("slightly", 1), ("a lot", 4), ("much", 4), ("way", 4), ("far", 4), ("loads", 4)] {
        let spaced = format!(" {say} ");
        if let Some(i) = spaced.find(&format!(" {words} ")) {
            return (format!("{}{}", &spaced[..i], &spaced[i + words.len() + 1..]).split_whitespace().collect::<Vec<_>>().join(" "), n);
        }
    }
    (say.to_string(), 2)
}

/// The sentence with its number as `#`, and the number.
fn numbered(say: &str) -> Option<(String, f64)> {
    let words: Vec<&str> = say.split(' ').collect();
    let i = words.iter().position(|w| w.starts_with(|c: char| c.is_ascii_digit()) && w.parse::<f64>().is_ok())?;
    let n = words[i].parse().ok()?;
    Some((words.iter().enumerate().map(|(j, w)| if j == i { "#" } else { w }).collect::<Vec<_>>().join(" "), n))
}

/// What was asked of a setting.
#[derive(Debug, Clone, PartialEq)]
enum Ask {
    To(String),
    /// Notches up or down.
    By(i64),
}

/// Reads one sentence (already through `intent::normalize`).
pub fn parse(t: &str) -> Option<RawIntent> {
    let say = plain(t);
    let (nudge, by) = notches(&say);
    let number = numbered(&say);
    table().iter().find_map(|s| Some(intent(s, asked(s, &say, &nudge, by, number.as_ref())?)))
}

fn asked(s: &Setting, say: &str, nudge: &str, by: i64, number: Option<&(String, f64)>) -> Option<Ask> {
    if let Some(c) = s.choices.iter().find(|c| fits(&c.says, say)) {
        return Some(Ask::To(c.value.clone()));
    }
    let d = s.dial.as_ref()?;
    if fits(&d.more, nudge) {
        return Some(Ask::By(by));
    }
    if fits(&d.less, nudge) {
        return Some(Ask::By(-by));
    }
    let (said, n) = number?;
    // "text size 12" means points, not 12 per cent: a number far from the scale isn't one.
    let near = *n >= d.lo * d.per / 2.0 && *n <= d.hi * d.per * 2.0;
    (near && fits(&d.exact, said)).then(|| Ask::To(n.to_string()))
}

fn intent(s: &Setting, ask: Ask) -> RawIntent {
    let summary = says(s, &ask);
    let (key, value) = match ask {
        Ask::To(v) => ("to", ArgV::S(v)),
        Ask::By(n) => ("by", ArgV::N(n as f64)),
    };
    RawIntent { action: "change_setting", args: vec![("setting", ArgV::S(s.path.into())), (key, value)], confidence: 0.95, summary }
}

/// What an ask does, in words.
fn says(s: &Setting, ask: &Ask) -> String {
    match (ask, &s.dial) {
        (Ask::To(v), dial) => match (s.choices.iter().find(|c| c.value == *v), dial) {
            (Some(c), _) => c.does.clone(),
            (None, Some(d)) => d.exact_does.replace('#', v),
            (None, None) => format!("Change {}", s.path),
        },
        (Ask::By(n), Some(d)) => if *n > 0 { d.more_does } else { d.less_does }.to_string(),
        (Ask::By(_), None) => format!("Change {}", s.path),
    }
}

/// The setting and the ask in a tool call's arguments. Nothing outside the table gets through.
fn read(args: &Value) -> Result<(&'static Setting, Ask), String> {
    let path = args.get("setting").and_then(Value::as_str).unwrap_or("");
    let s = table().iter().find(|s| s.path == path).ok_or("That isn't a setting you can change by saying so.")?;
    if let Some(to) = args.get("to").and_then(Value::as_str) {
        let known = s.choices.iter().any(|c| c.value == to) || (s.dial.is_some() && to.parse::<f64>().is_ok_and(f64::is_finite));
        return if known { Ok((s, Ask::To(to.into()))) } else { Err(format!("{path} can't be set to that.")) };
    }
    match args.get("by").and_then(Value::as_i64) {
        Some(n) if s.dial.is_some() && n != 0 && n.abs() <= 10 => Ok((s, Ask::By(n))),
        _ => Err("Say what to change it to.".into()),
    }
}

/// Checks a call's arguments and gives them back with nothing extra in them.
pub fn validate(args: &Value) -> Result<Value, String> {
    let (s, ask) = read(args)?;
    Ok(match ask {
        Ask::To(v) => json!({ "setting": s.path, "to": v }),
        Ask::By(n) => json!({ "setting": s.path, "by": n }),
    })
}

pub fn describe(args: &Value) -> String {
    read(args).map(|(s, ask)| says(s, &ask)).unwrap_or_else(|_| "Change a setting".into())
}

/// The values [`change`] looks at.
pub fn reads(args: &Value) -> Vec<String> {
    let Ok((s, _)) = read(args) else { return Vec::new() };
    let also = s.choices.iter().flat_map(|c| c.also.iter().map(|(p, _)| *p));
    let more: &[&str] = if s.path == ICON_SIZE { &["dock.style", ICON_SIZES] } else { &[] };
    let mut paths: Vec<String> = std::iter::once(s.path).chain(also).chain(s.turns_on).chain(s.needs.map(|(p, _)| p)).chain(more.iter().copied()).map(String::from).collect();
    paths.sort();
    paths.dedup();
    paths
}

/// The changes for `lens_set` and what to say after, from the values now. No changes when it is
/// that way already, with what to say about that.
pub fn change(args: &Value, now: &dyn Fn(&str) -> Value) -> Result<(Map<String, Value>, String), String> {
    let (s, ask) = read(args)?;
    if let Some((path, otherwise)) = s.needs {
        if now(path) != json!(true) {
            return Err(otherwise.into());
        }
    }
    let mut changes = Map::new();
    // Windows' own frames have no border of Lens's to take off, and Lens's frame without one still has Lens's colours.
    if s.path == "windowControls.frameStyle" && matches!(&ask, Ask::To(v) if v == "none") && now(s.path) == json!("windows") {
        return Ok((changes, "Your windows have Windows' own frames. Lens puts no border on them.".into()));
    }
    let choice = match &ask {
        Ask::To(v) => s.choices.iter().find(|c| c.value == *v),
        Ask::By(_) => None,
    };
    if let Some(c) = choice {
        for (path, value) in std::iter::once((s.path, c.value.as_str())).chain(c.also.iter().copied()) {
            let before = now(path);
            let after = typed(value, &before);
            if before != after {
                changes.insert(path.into(), after);
            }
        }
        let say = if changes.is_empty() { "It's like that already.".to_string() } else { c.done.clone() };
        return Ok((changes, say));
    }
    let d = s.dial.as_ref().ok_or("Say what to change it to.")?;
    let size = (s.path == ICON_SIZE).then(|| IconSize::of(now));
    let before = size.as_ref().map(|i| i.now).or_else(|| now(s.path).as_f64()).ok_or("Lens couldn't read that setting.")?;
    let want = match ask {
        Ask::By(n) => before + n as f64 * d.step,
        Ask::To(v) => v.parse::<f64>().map_err(|_| "Say a number.")? / d.per,
    };
    let after = (want.clamp(d.lo, d.hi) * 100.0).round() / 100.0;
    // Lens keeps some of these as f32, so 0.86 comes back as 0.8599999.
    let past = want < d.lo - 0.005 || want > d.hi + 0.005;
    let shown = d.done.replace('#', &super::calc::format_number((after * d.per).round()));
    if let Some(path) = s.turns_on.filter(|p| now(p) == json!(false)) {
        changes.insert(path.into(), json!(true));
    }
    if (after - before).abs() < 0.005 && changes.is_empty() {
        return Ok((changes, if past { "That's as far as it goes.".into() } else { "It's like that already.".into() }));
    }
    match size {
        _ if (after - before).abs() < 0.005 => {}
        Some(i) => i.set(after, &mut changes),
        None => {
            changes.insert(s.path.into(), if now(s.path).is_f64() { json!(after) } else { json!(after as i64) });
        }
    }
    let zero = s.choices.iter().find(|c| after == 0.0 && c.value == "0");
    let say = zero.map_or(shown, |c| c.done.clone());
    Ok((changes, if past && zero.is_none() { format!("{say} That's as far as it goes.") } else { say }))
}

/// A value from the table as the type the setting has.
fn typed(value: &str, like: &Value) -> Value {
    match like {
        Value::Bool(_) => json!(value == "true"),
        Value::Number(n) if n.is_f64() => value.parse::<f64>().map_or(Value::Null, |v| json!(v)),
        Value::Number(_) => value.parse::<i64>().map_or(Value::Null, |v| json!(v)),
        _ => json!(value),
    }
}

const ICON_SIZE: &str = "dock.iconSize";
const ICON_SIZES: &str = "dock.iconSizes";
/// The biggest shared icon size a Dock style shows (`dockStyleIconSize` in src/dock/styles.ts).
const STYLE_CAPS: &[(&str, f64)] = &[("slim", 32.0), ("taskbar", 36.0), ("studio", 36.0), ("islands", 34.0), ("unified", 40.0)];

/// The Dock's icon size as people see it: a style can have a size of its own, or cap the shared
/// one. A change goes where the Dock's own menu puts it (`pickMenuIconSize` in src/dock/advanced.ts).
struct IconSize {
    now: f64,
    style: String,
    own: Map<String, Value>,
}

impl IconSize {
    fn of(now: &dyn Fn(&str) -> Value) -> IconSize {
        let style = now("dock.style").as_str().unwrap_or("floating").to_string();
        let own = now(ICON_SIZES).as_object().cloned().unwrap_or_default();
        let shared = now(ICON_SIZE).as_f64().unwrap_or(44.0);
        let size = IconSize { now: 0.0, style, own };
        IconSize { now: size.mine().unwrap_or_else(|| shared.min(size.cap())), ..size }
    }
    fn mine(&self) -> Option<f64> {
        self.own.get(&self.style).and_then(Value::as_f64).filter(|n| (16.0..=96.0).contains(n))
    }
    fn cap(&self) -> f64 {
        STYLE_CAPS.iter().find(|(s, _)| *s == self.style).map_or(96.0, |(_, cap)| *cap)
    }
    fn set(mut self, px: f64, changes: &mut Map<String, Value>) {
        if self.mine().is_none() && px <= self.cap() {
            changes.insert(ICON_SIZE.into(), json!(px as i64));
        } else {
            self.own.insert(self.style.clone(), json!(px as i64));
            changes.insert(ICON_SIZES.into(), Value::Object(self.own));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::control::{catalogue, Risk};

    /// What people say, the setting it means, and what it asks for ("=value", or notches).
    const SAID: &[(&str, &str, &str)] = &[
        ("hide the dock", "dock.autoHide", "=always"),
        ("Hey Lens, please hide my dock", "dock.autoHide", "=always"),
        ("make the dock hide itself", "dock.autoHide", "=always"),
        ("turn on auto-hide", "dock.autoHide", "=always"),
        ("get the dock out of my way", "dock.autoHide", "=always"),
        ("hide the dock when it's covered", "dock.autoHide", "=smart"),
        ("only hide the dock when a window covers it", "dock.autoHide", "=smart"),
        ("show the dock", "dock.autoHide", "=never"),
        ("bring back the dock", "dock.autoHide", "=never"),
        ("don't hide the dock", "dock.autoHide", "=never"),
        ("keep the dock visible", "dock.autoHide", "=never"),
        ("turn off the dock auto-hide", "dock.autoHide", "=never"),
        ("move the dock to the left", "dock.position", "=left"),
        ("put the dock on the right side of the screen", "dock.position", "=right"),
        ("I want the dock at the top", "dock.position", "=top"),
        ("move the dock back to the bottom", "dock.position", "=bottom"),
        ("dock on the left", "dock.position", "=left"),
        ("make the dock bigger", "dock.iconSize", "2"),
        ("make the dock a bit bigger", "dock.iconSize", "1"),
        ("make the dock icons a lot bigger", "dock.iconSize", "4"),
        ("bigger dock icons", "dock.iconSize", "2"),
        ("the dock is too small", "dock.iconSize", "2"),
        ("shrink the dock", "dock.iconSize", "-2"),
        ("make the icons in the dock slightly smaller", "dock.iconSize", "-1"),
        ("make the dock 48px", "dock.iconSize", "=48"),
        ("dock icon size 40", "dock.iconSize", "=40"),
        ("more space between the dock icons", "dock.iconSpacing", "=roomy"),
        ("spread the dock icons out", "dock.iconSpacing", "=roomy"),
        ("bring the dock icons closer together", "dock.iconSpacing", "=compact"),
        ("make the dock icons grow when I point at them", "dock.magnification", "=classic"),
        ("turn off magnification", "dock.magnification", "=off"),
        ("make the dock icons bounce", "dock.launchAnimation", "=bounce"),
        ("make the dock icons bounce when I open apps", "dock.launchAnimation", "=bounce"),
        ("stop the dock icons bouncing", "dock.launchAnimation", "=none"),
        ("show app names in the dock", "dock.showLabels", "=true"),
        ("hide the names under the icons", "dock.showLabels", "=false"),
        ("turn off window previews", "dock.livePreviews", "=false"),
        ("lock the dock", "dock.locked", "=true"),
        ("unlock the dock", "dock.locked", "=false"),
        ("mark open apps with a dot", "dock.indicator", "=dot"),
        ("hide the lines under the dock icons", "dock.indicator", "=none"),
        ("put the clock in the dock", "dock.systemArea", "=dock"),
        ("move the clock to the top bar", "dock.systemArea", "=topbar"),
        ("make the dock wooden", "dock.finish", "=grove"),
        ("give me a leather dock", "dock.finish", "=saddle"),
        ("make the dock liquid glass", "dock.finish", "=liquid"),
        ("neon dock", "dock.finish", "=neon"),
        ("change the dock to carbon fiber", "dock.finish", "=carbon"),
        ("make the dock out of metal", "dock.finish", "=brushed"),
        ("hide the top bar", "topBar.autoHide", "=always"),
        ("show the top bar", "topBar.autoHide", "=never"),
        ("hide the top bar when a window covers it", "topBar.autoHide", "=overlap"),
        ("turn off the top bar", "topBar.enabled", "=false"),
        ("get rid of the topbar", "topBar.enabled", "=false"),
        ("turn the top bar on", "topBar.enabled", "=true"),
        ("put search in the top bar", "topBar.showSearch", "=true"),
        ("hide the music controls in the top bar", "topBar.showMediaControls", "=false"),
        ("show the tray key", "topBar.showTrayKey", "=true"),
        ("turn off the pointer halo", "topBar.pointerHalo", "=false"),
        ("use a 24-hour clock", "topBar.clockHours", "=24"),
        ("24h clock", "topBar.clockHours", "=24"),
        ("12 hour time", "topBar.clockHours", "=12"),
        ("use AM and PM", "topBar.clockHours", "=12"),
        ("hide the date", "topBar.clockFormat", "=time"),
        ("show the date in the top bar", "topBar.clockFormat", "=datetime"),
        ("move the clock to the middle", "topBar.clockPosition", "=center"),
        ("move the clock to the right", "topBar.clockPosition", "=right"),
        ("make the top bar match the dock", "topBar.finish", "="),
        ("make the top bar oak", "topBar.finish", "=grove"),
        ("bigger text", "theme.uiScale", "2"),
        ("make the text a bit bigger", "theme.uiScale", "1"),
        ("make everything much bigger", "theme.uiScale", "4"),
        ("the text is too small", "theme.uiScale", "2"),
        ("smaller font", "theme.uiScale", "-2"),
        ("text size 110%", "theme.uiScale", "=110"),
        ("normal text size", "theme.uiScale", "=100"),
        ("use a typewriter font", "theme.fontFamily", "=tech-mono"),
        ("change the font to serif", "theme.fontFamily", "=editorial-serif"),
        ("turn off animations", "theme.motion", "=reduce"),
        ("turn off the animations in Lens", "theme.motion", "=reduce"),
        ("I don't want any animations", "theme.motion", "=reduce"),
        ("less motion", "theme.motion", "=reduce"),
        ("animations on", "theme.motion", "=full"),
        ("turn off reduced motion", "theme.motion", "=system"),
        ("high contrast", "theme.contrast", "=high"),
        ("turn off high contrast", "theme.contrast", "=system"),
        ("make Lens more see-through", "theme.glassOpacity", "-2"),
        ("less transparency", "theme.glassOpacity", "2"),
        ("opacity 80%", "theme.glassOpacity", "=80"),
        ("80% opacity", "theme.glassOpacity", "=80"),
        ("glass 60%", "theme.glassOpacity", "=60"),
        ("12px corners", "theme.borderRadius", "=12"),
        ("night light 60%", "live.nightLightWarmth", "=60"),
        ("set the night light to 30", "live.nightLightWarmth", "=30"),
        ("make the night light warmer", "live.nightLightWarmth", "2"),
        ("turn the night light down a bit", "live.nightLightWarmth", "-1"),
        ("more blur", "theme.blurPx", "2"),
        ("turn off blur", "theme.blurPx", "=0"),
        ("square corners", "theme.borderRadius", "=0"),
        ("rounder corners", "theme.borderRadius", "2"),
        ("use my Windows accent colour", "theme.accentMode", "=windows"),
        ("less accent color", "theme.accentStrength", "=subtle"),
        ("change the language to Spanish", "theme.locale", "=es"),
        ("switch lens to japanese", "theme.locale", "=ja"),
        ("frosted icons", "iconStyle.theme", "=frosted-glass"),
        ("make my icons black and white", "iconStyle.theme", "=monochrome"),
        ("round icons", "iconStyle.shape", "=circle"),
        ("turn off the window buttons", "windowControls.enabled", "=false"),
        ("use Windows' own buttons", "windowControls.enabled", "=false"),
        ("put the window buttons on the left", "windowControls.position", "=top-left"),
        ("mac style window buttons", "windowControls.style", "=traffic-classic"),
        ("neon window borders", "windowControls.frameStyle", "=neon"),
        ("turn off window borders", "windowControls.frameStyle", "=none"),
        ("give windows their own frames back", "windowControls.frameStyle", "=windows"),
        ("go back to windows window borders", "windowControls.frameStyle", "=windows"),
        ("dim the other windows", "windowStyling.dimInactive", "=20"),
        ("dim everything but this window", "windowStyling.dimInactive", "=20"),
        ("stop dimming windows", "windowStyling.dimInactive", "=0"),
        ("turn on automatic tiling", "tiling.enabled", "=true"),
        ("stop tiling my windows", "tiling.enabled", "=false"),
        ("turn on alt drag", "altDrag.enabled", "=true"),
        ("make alt+tab open the overview", "func.altTabOverview", "=true"),
        ("show the dock on every screen", "func.targetMonitor", "=cursor"),
        ("show the dock on all my monitors", "func.targetMonitor", "=cursor"),
        ("only show the dock on my main monitor", "func.targetMonitor", "=primary"),
        ("show my desktop as a row", "func.desktopRow", "=true"),
        ("move my icons out from under the dock", "func.keepIconsClear", "=true"),
        ("turn on hot corners", "hotCorners.enabled", "=true"),
        ("quiet hours off", "dndSchedule.enabled", "=false"),
        ("mute notifications in games", "dndSchedule.autoFullscreen", "=true"),
        ("turn on the spotlight", "cursorFx.spotlight", "=true"),
        ("show ripples when I click", "cursorFx.ripples", "=true"),
        ("comet trail", "", ""),
        ("turn on the comet trail", "cursorFx.cometTrail", "=true"),
        ("turn off the mouse trail", "cursorFx.glowTrail", "=false"),
        ("show me my mouse when I shake it", "cursorFx.shakeToFind", "=true"),
        ("dim the wallpaper", "wallpaper.dim", "2"),
        ("make my background brighter", "wallpaper.dim", "-2"),
        ("blur the wallpaper a little", "wallpaper.blur", "1"),
        ("show me all the settings", "settingsMode", "=advanced"),
        ("simple settings", "settingsMode", "=simple"),
        // Not a setting: another command, an app, or a question.
        ("make the dock slim", "", ""),
        ("make the dock minimal", "", ""),
        ("dim the screen", "", ""),
        ("make it bigger", "", ""),
        ("text size 12", "", ""),
        ("hide notepad", "", ""),
        ("show desktop", "", ""),
        ("move this to the left", "", ""),
        ("open the dock settings", "", ""),
        ("hide the dock icon", "", ""),
        ("why does the dock hide", "", ""),
        ("mute notifications", "", ""),
        ("turn on the lights", "", ""),
        ("dark mode", "", ""),
        ("high", "", ""),
        ("", "", ""),
    ];

    fn read_back(say: &str) -> Option<(String, String)> {
        let i = parse(&crate::ai::intent::normalize(say))?;
        let what = match (i.arg_str("to"), i.arg_num("by")) {
            (Some(v), _) => format!("={v}"),
            (_, Some(n)) => (n as i64).to_string(),
            _ => String::new(),
        };
        Some((i.arg_str("setting").unwrap_or("").to_string(), what))
    }

    #[test]
    fn what_people_say_is_the_setting_they_mean() {
        let wrong: Vec<String> = SAID
            .iter()
            .filter_map(|(say, path, what)| {
                let got = read_back(say).unwrap_or_default();
                (got != (path.to_string(), what.to_string())).then(|| format!("{say:?}: wanted {path} {what}, got {got:?}"))
            })
            .collect();
        assert!(wrong.is_empty(), "{}", wrong.join("\n"));
        for s in table() {
            assert!(SAID.iter().any(|(_, path, _)| *path == s.path), "nothing in SAID asks for {}", s.path);
        }
    }

    fn entry(path: &str) -> catalogue::Entry {
        let e = crate::control::lens::engine().entry(path).unwrap_or_else(|| panic!("{path} isn't a setting"));
        catalogue::Entry { ..e.clone() }
    }

    #[test]
    fn every_setting_is_low_risk_and_every_value_is_allowed() {
        for s in table() {
            let mut values: Vec<(&str, &str)> = Vec::new();
            for c in &s.choices {
                values.push((s.path, &c.value));
                values.extend(c.also);
                assert!(c.does.starts_with(char::is_uppercase) && !c.does.ends_with('.'), "{}", c.does);
                assert!(c.done.ends_with('.'), "{}", c.done);
            }
            for (path, value) in values {
                let e = entry(path);
                assert_eq!(e.risk, Risk::Low, "{path} asks first, so it can't change on a sentence");
                assert!(e.reversible, "{path} has no undo");
                catalogue::validate_value(&e, &typed(value, &e.default)).unwrap_or_else(|why| panic!("{path} = {value}: {why}"));
            }
            if let Some(d) = &s.dial {
                let e = entry(s.path);
                assert_eq!(e.risk, Risk::Low, "{}", s.path);
                for n in [d.lo, d.hi] {
                    let v = if e.default.is_f64() { json!(n) } else { json!(n as i64) };
                    catalogue::validate_value(&e, &v).unwrap_or_else(|why| panic!("{}: {why}", s.path));
                }
            }
            if let Some((path, _)) = s.needs {
                assert!(entry(path).default.is_boolean());
            }
            assert!(!s.choices.is_empty() || s.dial.is_some());
        }
        let mut paths: Vec<&str> = table().iter().map(|s| s.path).collect();
        paths.sort();
        paths.dedup();
        assert_eq!(paths.len(), table().len(), "a setting is in the table twice");
    }

    #[test]
    fn the_table_is_spelled_the_way_sentences_are_compared() {
        fn words(way: &Way, out: &mut String) {
            for bit in way {
                match bit {
                    Bit::Words(w) => out.push_str(w),
                    Bit::Either(ways) => ways.iter().for_each(|w| {
                        words(w, out);
                        out.push(' ');
                    }),
                }
            }
        }
        for s in table() {
            let dial = s.dial.iter().flat_map(|d| [&d.more, &d.less, &d.exact]);
            for way in s.choices.iter().map(|c| &c.says).chain(dial).flatten() {
                let mut all = String::new();
                words(way, &mut all);
                let all = all.split_whitespace().collect::<Vec<_>>().join(" ");
                assert_eq!(plain(&format!("x {all} x")), format!("x {all} x"), "{}", s.path);
                assert!(!all.contains(['{', '}', '[', ']', '|']), "{}: {all}", s.path);
            }
        }
    }

    /// The values now, from each setting's default and what a test puts over them.
    fn now(over: &Value) -> impl Fn(&str) -> Value + '_ {
        move |path| over.get(path).cloned().unwrap_or_else(|| entry(path).default)
    }
    fn ask(say: &str, over: Value) -> Result<(Value, String), String> {
        let i = parse(&crate::ai::intent::normalize(say)).unwrap_or_else(|| panic!("{say:?} isn't a setting"));
        let (tool, args) = crate::ai::tools::tool_for_intent(&i).unwrap();
        assert_eq!(tool, "change_setting");
        let args = crate::ai::tools::validate(tool, &args).unwrap();
        for path in reads(&args) {
            entry(&path);
        }
        change(&args, &now(&over)).map(|(changes, done)| (Value::Object(changes), done))
    }

    #[test]
    fn changes_follow_what_is_set_now() {
        let ok = |say: &str, over: Value| ask(say, over).unwrap();
        assert_eq!(ok("hide the dock", json!({})), (json!({ "dock.autoHide": "always" }), "The Dock hides itself now. Point at its edge and it comes back.".into()));
        assert_eq!(ok("hide the dock", json!({ "dock.autoHide": "always" })), (json!({}), "It's like that already.".into()));
        // Showing the Top Bar also turns it on, and only what isn't so already is written.
        assert_eq!(ok("show the top bar", json!({ "topBar.enabled": false })).0, json!({ "topBar.autoHide": "never", "topBar.enabled": true }));
        assert_eq!(ok("show the top bar", json!({ "topBar.enabled": true })).0, json!({ "topBar.autoHide": "never" }));
        assert_eq!(ok("turn off window borders", json!({})).0, json!({ "windowControls.frameStyle": "none", "windowControls.frameBorderEnabled": false }));
        // On Windows' own frames there is none to turn off, and Lens doesn't bring its own for it.
        assert_eq!(ok("turn off window borders", json!({ "windowControls.frameStyle": "windows" })), (json!({}), "Your windows have Windows' own frames. Lens puts no border on them.".into()));
        // The type of the value is the setting's own: a clock of "24" is text, dimming is a number.
        assert_eq!(ok("24 hour clock", json!({})).0, json!({ "topBar.clockHours": "24" }));
        assert_eq!(ok("dim the other windows", json!({})).0, json!({ "windowStyling.dimInactive": 20 }));
        // Numbers: nudged, given, and stopped at the ends.
        assert_eq!(ok("bigger text", json!({})), (json!({ "theme.uiScale": 110 }), "Lens's text and buttons are at 110% now.".into()));
        assert_eq!(ok("bigger text", json!({ "theme.uiScale": 120 })), (json!({ "theme.uiScale": 125 }), "Lens's text and buttons are at 125% now. That's as far as it goes.".into()));
        assert_eq!(ok("bigger text", json!({ "theme.uiScale": 125 })), (json!({}), "That's as far as it goes.".into()));
        assert_eq!(ok("text size 100%", json!({})), (json!({}), "It's like that already.".into()));
        assert_eq!(ok("make lens more see-through", json!({ "theme.glassOpacity": 0.9599999785423279 })), (json!({ "theme.glassOpacity": 0.86 }), "Lens's glass is 86% solid now.".into()));
        assert_eq!(ok("opacity 80%", json!({})).0, json!({ "theme.glassOpacity": 0.8 }));
        // Asking how strong the night light is also turns it on.
        assert_eq!(ok("night light 60%", json!({ "live.nightLight": false })), (json!({ "live.nightLight": true, "live.nightLightWarmth": 60 }), "The night light is on, at 60%.".into()));
        assert_eq!(ok("night light 40%", json!({ "live.nightLight": false })), (json!({ "live.nightLight": true }), "The night light is on, at 40%.".into()));
        assert_eq!(ok("night light 40%", json!({ "live.nightLight": true })), (json!({}), "It's like that already.".into()));
        assert_eq!(ok("less blur", json!({ "theme.blurPx": 4 })), (json!({ "theme.blurPx": 0 }), "Lens's glass doesn't blur what's behind it now.".into()));
        // Lens dims only its own wallpaper, and says so when that is off.
        assert_eq!(ask("dim the wallpaper", json!({ "wallpaper.enabled": false })), Err(WALLPAPER_OFF.into()));
        assert_eq!(ok("dim the wallpaper", json!({ "wallpaper.enabled": true })).0, json!({ "wallpaper.dim": 20 }));
    }

    #[test]
    fn the_dock_icon_size_goes_where_the_dock_reads_it() {
        let size = |say: &str, over: Value| ask(say, over).unwrap();
        // The shared size, for a style that shows it as it is.
        assert_eq!(size("make the dock bigger", json!({ "dock.style": "floating", "dock.iconSize": 34 })), (json!({ "dock.iconSize": 40 }), "The Dock's icons are 40 pixels now.".into()));
        // A style with a size of its own keeps it, and the others stay as they are.
        let own = json!({ "dock.style": "minimal", "dock.iconSize": 34, "dock.iconSizes": { "minimal": 50, "slim": 28 } });
        assert_eq!(size("make the dock smaller", own).0, json!({ "dock.iconSizes": { "minimal": 44, "slim": 28 } }));
        // Slim stops at 32 of the shared size, so bigger than that becomes its own.
        let slim = json!({ "dock.style": "slim", "dock.iconSize": 46 });
        assert_eq!(size("make the dock bigger", slim.clone()).0, json!({ "dock.iconSizes": { "slim": 38 } }));
        assert_eq!(size("make the dock smaller", slim).0, json!({ "dock.iconSize": 26 }));
    }

    #[test]
    fn only_the_table_gets_through() {
        for args in [
            json!({ "setting": "func.runOnStartup", "to": "true" }),
            json!({ "setting": "dock.autoHide", "to": "gone" }),
            json!({ "setting": "dock.autoHide", "by": 2 }),
            json!({ "setting": "theme.uiScale", "by": 99 }),
            json!({ "setting": "theme.uiScale", "to": "NaN" }),
            json!({ "setting": "theme.uiScale" }),
            json!({}),
        ] {
            assert!(validate(&args).is_err(), "{args}");
        }
        assert_eq!(validate(&json!({ "setting": "dock.autoHide", "to": "always", "say": "x" })).unwrap(), json!({ "setting": "dock.autoHide", "to": "always" }));
        assert_eq!(describe(&json!({ "setting": "theme.uiScale", "to": "110" })), "Set Lens's text and buttons to 110%");
    }
}
