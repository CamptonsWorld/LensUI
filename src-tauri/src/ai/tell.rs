//! "Tell me when the download is done", "let me know once Blender closes": reading the sentence. What is
//! waited for, and how, is `crate::tellme` (docs/plans/tell-me-when.md).
//!
//! Whole sentences only, like the other everyday commands. A condition Lens can't watch (a meeting, a
//! war, a bus) is no command at all, so a model gets the question.

use super::everyday::{app_or_front, ask, intent, name_in, say, time_of, Ask};
use super::intent::{ArgV, RawIntent};
use super::said::{fits, left, plain, way, Way};
use std::sync::OnceLock;

/// Words used all over the table below, on top of `said`'s own.
const PARTS: &[(&str, &str)] = &[
    ("{tell}", "[[tell|notify|alert|warn|ping|remind|message|nudge|inform] me|let me know|give me a [shout|nudge|ping|heads up]|say so|say something|shout]"),
    ("{when}", "[when|once|if|as soon as|the moment|the minute|after]"),
    ("{stop}", "[finishes|finish|completes|complete|ends|stops|is done|is finished|is complete|is completed|is over|is ready|is through|is all done|has finished|has completed|has ended|has stopped|are done|are finished|are complete|are ready|are over|have finished|have completed|gets done|done|finished|over|ready|to finish|to be done|to complete|to end|to be over|to be ready|to stop]"),
    ("{working}", "[rendering|exporting|building|compiling|encoding|converting|working|processing|importing|installing|updating|scanning|training|baking|loading|running|simulating|its work|the work|its job|the job|its thing]"),
    ("{work}", "[render|rendering|export|exporting|build|compile|compilation|encode|encoding|conversion|scan|simulation|bake|baking|job|task|script|process|test run|tests|training|backup|install|installation|installer|update|import|calculation|command]"),
    ("{file}", "[file|files|folder|folders|photo|photos|picture|pictures|video|videos|document|documents|it|they|this|these|everything|stuff|things]"),
    ("{pc}", "{the}[pc|computer|laptop|machine]"),
    ("{net}", "{the}[internet|net|wifi|wi fi|connection|network|internet connection|wifi connection]"),
    ("{song}", "[this|the|that|the current|this current] [song|track|tune|video|episode|podcast|clip|film|movie|one]"),
    ("{me}", "[im|i am|we are|were|{the}pc is|{the}computer is|{the}laptop is]"),
    ("{span}", "[hour|half hour|half an hour|few minutes|day|time]"),
];

fn spell(text: &str) -> String {
    // Twice, because a part can hold another.
    (0..2).fold(text.to_string(), |s, _| PARTS.iter().fold(s, |s, (part, words)| s.replace(part, words)))
}

fn ways(says: &[&str]) -> Vec<Way> {
    says.iter().map(|s| way(&spell(s))).collect()
}

fn tell(what: &'static str, more: &[(&'static str, ArgV)]) -> Option<RawIntent> {
    Some(intent("tell_when", &[&[("what", say(what))], more].concat(), 0.93))
}

/// "blender", or `None` for something that can't be an app's name.
fn about(what: &'static str, name: &str) -> Option<RawIntent> {
    // "tell me when the render in blender is done", "blender's export"
    let name = name.trim().trim_end_matches("'s").trim();
    let named = app_or_front(name).filter(|n| n == "focused" || !NOT_ONE.iter().any(|w| n.split(' ').any(|x| x == *w)))?;
    tell(what, &[("name", say(&named))])
}

/// Words that no app's name has, and that turn up in questions: "tell me when the next bus starts".
const NOT_ONE: &[&str] = &[
    "who", "what", "someone", "anyone", "somebody", "everyone", "people", "next", "last", "world", "war", "shop", "sun", "moon", "meeting", "season", "you", "i", "we", "he", "she", "they", "you're", "i'm", "we're", "he's",
    "she's", "they're", "dinner", "lunch", "movie", "match", "sale",
];

/// "it's done", "blender's finished" with the word written out.
fn written_out(c: &str) -> String {
    const AFTER: [&str; 26] = [
        "done", "finished", "complete", "completed", "over", "ready", "closed", "open", "opened", "up", "running", "back", "full", "fully", "charged", "charging", "downloaded", "copied", "moved", "idle", "quiet", "gone", "down",
        "out", "online", "offline",
    ];
    let words: Vec<&str> = c.split(' ').collect();
    let out: Vec<String> = words
        .iter()
        .enumerate()
        .map(|(i, w)| match w.strip_suffix("'s") {
            Some(w) if words.get(i + 1).is_some_and(|n| AFTER.contains(n)) => format!("{w} is"),
            _ => w.to_string(),
        })
        .collect();
    out.join(" ")
}

struct Table {
    /// Leads into the condition: "tell me when ".
    lead: Vec<Way>,
    /// "wait until ", "wait for " (and then "blender to close").
    wait: Vec<Way>,
    asks: Vec<Ask>,
    stop: Vec<Ask>,
    list: Vec<Way>,
}

fn table() -> &'static Table {
    static T: OnceLock<Table> = OnceLock::new();
    T.get_or_init(|| {
        let one = |says: &[&str], make: fn(&str) -> Option<RawIntent>| ask(&says.iter().map(|s| spell(s)).collect::<Vec<_>>().iter().map(String::as_str).collect::<Vec<_>>(), make);
        Table {
            lead: ways(&["{tell} {when} ", "[make sure |][to |]{tell} {when} ", "know {when} ", "[send me|show me] [a|an] [message|notification|alert] {when} "]),
            wait: ways(&["wait [until|till|til|for] ", "[watch|watch out|look out|keep a lookout|keep an eye out] for "]),
            asks: vec![
                // ── Downloads ──
                one(
                    &[
                        "{the}[current |steam |game |file |browser |big |last |][download|downloads][s|] {stop}",
                        "[downloading|all downloads|every download|all my downloads] {stop}",
                        "{the}[download|downloads] [comes|come] in",
                        "[steam|chrome|edge|firefox|it|{the}browser] [finishes|is done with|has finished|is finished with|to finish] [its download|its downloads|the download|the downloads]",
                    ],
                    |_| tell("download", &[]),
                ),
                one(&["* [is|are|has|have|has been|have been|gets|to be] downloaded", "* [is|are|has|have] [done|finished] downloading", "* [finishes|finish|to finish|stops] downloading"], |_| tell("download", &[])),
                // ── Copying ──
                one(
                    &[
                        "{the}[copy|copying|file copy|transfer|file transfer|move|moving|deleting] {stop}",
                        "{the}{file} [is|are|has|have|has been|have been|gets|get|to be] [copied|moved|transferred|deleted|copied over|moved over]",
                        "{the}{file} [is|are|has|have] [done|finished] [copying|moving|transferring]",
                        "[windows|explorer|file explorer|it] [is done|has finished|finishes|is finished|to finish] [copying|moving|transferring|deleting][ {the}{file}|]",
                    ],
                    |_| tell("copy", &[]),
                ),
                // ── The battery ──
                one(
                    &[
                        "{the}[battery|laptop|pc|computer|charge] [is|gets|to be|s] [full|fully charged|charged|charged up|all charged|topped up|at full|completely charged|done charging|finished charging|at 100 percent|100 percent]",
                        "{the}[battery|laptop|pc|computer] [finishes|has finished|to finish|stops|is done|is finished] charging",
                        "{the}[battery|charge] [reaches|hits|gets to] [100 percent|100|full]",
                        "it is [fully |]charged[ up|]",
                    ],
                    |_| tell("full", &[]),
                ),
                one(&["{the}battery [is|gets|is getting|runs|is running|to get] low", "{the}battery is running out"], |_| tell("battery", &[("level", ArgV::N(20.0)), ("way", say("down"))])),
                one(
                    &["{the}battery is [nearly|almost|about to be] [empty|dead|flat|gone|out]", "{the}battery is [dying|about to die|about to run out|on its last legs]"],
                    |_| tell("battery", &[("level", ArgV::N(10.0)), ("way", say("down"))]),
                ),
                one(
                    &[
                        "{the}[charger|plug|cable|power cable|charging cable] [comes out|falls out|is out|is unplugged|gets unplugged|is disconnected|comes loose|goes out]",
                        "[{pc}|it] [is|gets|becomes] unplugged",
                        "[{pc}|it] [stops charging|isnt charging|is not charging|is on battery|is running on battery|is on its battery|goes on battery|switches to battery]",
                        "{the}power [goes out|cuts out|goes|fails|goes off|is out|is cut]",
                    ],
                    |_| tell("unplugged", &[]),
                ),
                one(
                    &[
                        "{the}[charger|plug|cable|power cable|charging cable] [goes in|is in|is back in|is plugged in|gets plugged in|is connected|is back]",
                        "[{pc}|it] [is plugged in|gets plugged in|is charging|starts charging|is back on power|is on power]",
                        "{the}power [is back|comes back|is back on|comes back on|returns|is restored]",
                    ],
                    |_| tell("plugged", &[]),
                ),
                // ── The internet ──
                one(
                    &[
                        "{net} [is back|comes back|is back on|is back up|is working|works|is up|returns|reconnects|is connected|is on|is online|is fixed|is there|comes on|to come back|to be back|to work]",
                        "{me} [back |]online",
                        "[i|we] [get|have|have got] {net}[ back|]",
                    ],
                    |_| tell("online", &[]),
                ),
                one(
                    &[
                        "{net} [goes|goes out|goes down|goes off|drops|drops out|disconnects|is down|is out|is gone|is off|cuts out|fails|stops|stops working|breaks|dies|is lost|goes away]",
                        "{me} offline",
                        "[i|we] [lose|lost] {net}",
                    ],
                    |_| tell("offline", &[]),
                ),
                // ── The person ──
                one(
                    &[
                        "[im|i am|we are|were] [back|home|here again|back at [my|the] desk|back at {pc}|back at work|back home]",
                        "i [come|get] back[ to {pc}| to my desk| home|]",
                        "i return[ to {pc}| to my desk|]",
                        "i sit [back |]down[ again|]",
                    ],
                    |_| tell("back", &[]),
                ),
                one(
                    &[
                        "i [leave|go away|walk away|step away|step out|get up|go out|leave {pc}|leave my desk|stop using {pc}|walk away from {pc}|step away from {pc}]",
                        "[im|i am] [away|gone|out|not here|not there|not around|away from {pc}|away from my desk|not at {pc}|not using {pc}]",
                        "ive [left|gone|walked away|stepped away]",
                        "i have [left|gone|walked away|stepped away]",
                        "nobody [is|has been] [here|there|around|at {pc}|using {pc}]",
                        "[nobodys|no one is|no ones] [here|there|around|at {pc}|using {pc}]",
                    ],
                    |_| tell("away", &[]),
                ),
                // ── What is playing ──
                one(&["{song} {stop}", "[the music|the video] [ends|is over|stops|finishes]", "the next [song|track|video|episode] [starts|comes on|is on|plays|begins]", "the song changes"], |_| tell("song", &[])),
                // ── The whole PC ──
                one(
                    &[
                        "{pc} {stop}",
                        "{pc} [is idle|calms down|has calmed down|is quiet|goes quiet|is free|settles down|is no longer busy|isnt busy|is not busy|stops being busy|slows down|to calm down]",
                        "{the}[processor|cpu] [is idle|calms down|has calmed down|is quiet|goes quiet|is free|settles down|goes down|drops]",
                    ],
                    |_| tell("pc_done", &[]),
                ),
                // ── An app ──
                one(&["{the}{work} [in|from|on|by|of] * {stop}"], |n| about("done", n)),
                one(&["{the}{work} {stop}", "[this|it|that|this app|this program|the app|the program] {stop}"], |_| tell("done", &[("name", say("focused"))])),
                one(
                    &["* [is done|has finished|finishes|is finished|stops|has stopped|to finish|to stop|are done|is through|is done with|has finished with] {working}", "* [goes quiet|calms down|settles down|goes idle|is idle|is quiet|isn't busy|is not busy|is no longer busy|to calm down]"],
                    |n| about("done", n),
                ),
                one(
                    &["* [closes|quits|exits|is closed|has closed|has quit|shuts down|shuts|gets closed|crashes|has crashed|stops running|isn't running|is not running|isn't open|is no longer open|is gone|to close|to quit|to exit|to shut down]"],
                    |n| about("closes", n),
                ),
                one(
                    &["* [opens|launches|is open|has opened|has started|is running|starts up|has launched|is up|is up and running|is loaded|has loaded|finishes loading|loads|starts|to open|to start|to load|to launch]"],
                    |n| about("opens", n),
                ),
                one(&["*'s {work} {stop}", "{the}* {work} {stop}", "* {stop}"], |n| about("done", n)),
            ],
            stop: vec![
                one(&["[stop|quit|cancel] [waiting|watching|looking out|watching out|waiting for me][ for anything| for everything| for it| for that| for all of them|]", "[stop|cancel] all [the |my |][waits|alerts|watches]", "you can stop waiting", "no need to wait[ any more| anymore|]"], |_| {
                    Some(intent("waiting", &[("do", say("stop"))], 0.95))
                }),
                // "Shut down the PC when it's done" was asked before.
                one(
                    &[
                        "[cancel|stop|call off|abort] {the}[shutdown|shut down|shutting down]",
                        "[dont|do not] [shut down|shutdown|turn off|switch off] {pc}[ after all|]",
                        "[dont|do not] shut {pc} down[ after all|]",
                        "[dont|do not] turn {pc} off[ after all|]",
                        "[dont|do not] shut down[ after all|]",
                        "keep {pc} on",
                    ],
                    |_| Some(intent("waiting", &[("do", say("stop")), ("for", say("shutdown"))], 0.95)),
                ),
                one(&["[cancel|stop|call off|abort] {the}[restart|reboot]", "[dont|do not] [restart|reboot][ {pc}|][ after all|]"], |_| {
                    Some(intent("waiting", &[("do", say("stop")), ("for", say("restart"))], 0.95))
                }),
                one(&["[dont|do not] [put {pc} to sleep|go to sleep|sleep {pc}][ after all|]", "keep {pc} awake after all"], |_| {
                    Some(intent("waiting", &[("do", say("stop")), ("for", say("sleep"))], 0.95))
                }),
                one(
                    &[
                        "[stop|quit|cancel] [reminding|telling|nagging|bugging] me[ all the time| every {span}| so often|]",
                        "[no more |stop {the}|stop all |cancel {the}|cancel all |turn off {the}|turn off all ][hourly |][reminders|break reminders|breaks]",
                        "[don't|do not|dont] remind me [any more|anymore|again|every {span}]",
                    ],
                    |_| Some(intent("waiting", &[("do", say("stop")), ("for", say("reminders"))], 0.95)),
                ),
                one(&["[stop|quit] [reminding|telling|nagging] me [to|about|that] *", "[don't|do not|dont] remind me [to|about] * [any more|anymore]", "[stop|cancel|turn off] {the}[hourly |]* reminders", "no more * reminders"], |n| {
                    Some(intent("waiting", &[("do", say("stop")), ("for", say(n.trim()))], 0.95))
                }),
                one(&["[stop|quit|cancel] [waiting|watching|looking out|watching out] for *", "[stop|quit] watching *", "[never mind|nevermind] [about |]the *", "no need to wait for *"], |n| {
                    Some(intent("waiting", &[("do", say("stop")), ("for", say(n.trim()))], 0.95))
                }),
            ],
            list: ways(&[
                "what [are you|is lens|am i|are we] [waiting|watching|watching out|looking out|looking] for",
                "what [are you|is lens] [watching|waiting on|keeping an eye on]",
                "whats lens waiting for",
                "[are you|is lens] [waiting|watching] for [anything|something]",
                "[show|show me|list] what [youre|lens is|you are|im] waiting for",
                "what are you going to tell me[ about|]",
            ]),
        }
    })
}

/// Reads one sentence (already through `intent::normalize`).
pub fn parse(t: &str) -> Option<RawIntent> {
    // Nothing else on earth is asked like this, so the rest of Lens isn't slowed down by the table.
    if !["when", "once", "if", "soon as", "moment", "minute", "after", "wait", "watch", "never mind", "nevermind", "look out", "looking out", "going to tell", "cancel ", "abort ", "call off ", "don't ", "do not ", "dont ", "stop ", "keep ", "reminders"]
        .iter()
        .any(|w| t.contains(w))
    {
        return None;
    }
    let table = table();
    let said = plain(t);
    if fits(&table.list, &said) {
        return Some(intent("waiting", &[("do", say("list"))], 0.95));
    }
    if let Some(i) = first(&table.stop, t) {
        return Some(i);
    }
    // "You don't need to tell me when Blender closes."
    if let Some(c) = ["don't tell me when ", "dont tell me when ", "stop telling me when ", "you don't need to tell me when ", "no need to tell me when "].iter().find_map(|p| t.strip_prefix(p)) {
        let i = holds(c)?;
        let by = i.arg_str("name").filter(|n| *n != "focused").or(i.arg_str("words")).unwrap_or(kind_word(i.arg_str("what")?)).to_string();
        return Some(intent("waiting", &[("do", say("stop")), ("for", say(&by))], 0.93));
    }
    holds(condition(t)?.as_str())
}

/// What somebody calls each kind of thing, for "don't tell me when …".
fn kind_word(what: &str) -> &'static str {
    match what {
        "download" => "download",
        "copy" => "files",
        "battery" | "full" => "battery",
        "plugged" | "unplugged" => "charger",
        "online" | "offline" => "internet",
        "song" => "song",
        "pc_done" => "pc",
        "back" | "away" => "me",
        _ => "it",
    }
}

/// What comes after "tell me when", the shortest way to read it.
pub(super) fn after_asking(t: &str) -> Option<&str> {
    table().lead.iter().flat_map(|w| left(w, t)).filter(|r| !r.trim().is_empty()).min_by_key(|r| r.len())
}

fn first(asks: &[Ask], t: &str) -> Option<RawIntent> {
    let said = plain(t);
    asks.iter().find_map(|a| if fits(&a.whole, &said) { (a.make)("") } else { name_in(&a.named, t).and_then(a.make) })
}

/// The condition in "tell me when …", "when …, let me know", "wait until …", "watch the download and
/// tell me when it's done".
fn condition(t: &str) -> Option<String> {
    let table = table();
    let after = |ways: &[Way], t: &str| ways.iter().flat_map(|w| left(w, t)).filter(|r| !r.trim().is_empty()).min_by_key(|r| r.len()).map(str::to_string);
    if let Some(c) = after(&table.lead, t) {
        // "tell me when it's done with the download": nothing after "it" to go on.
        return Some(c);
    }
    static ENDS: OnceLock<[Vec<Way>; 2]> = OnceLock::new();
    let [tell, when] = ENDS.get_or_init(|| [ways(&["[then |and |and then |][please |]{tell}"]), ways(&["{when} "])]);
    // "When the download is done, let me know."
    if let Some(c) = after(when, t) {
        let end = c.char_indices().filter(|(_, ch)| matches!(ch, ' ' | ',')).map(|(i, _)| i).find(|i| tell.iter().any(|w| left(w, c[*i..].trim_start_matches([',', ' '])).contains(&"")));
        return end.map(|i| c[..i].trim_end_matches([',', ' ']).to_string());
    }
    // "Keep an eye on the download and tell me when it's done."
    for (watch, join) in [("keep an eye on ", " and "), ("watch ", " and "), ("wait for ", " and "), ("monitor ", " and "), ("keep watching ", " and "), ("keep an eye on ", ", then "), ("keep an eye on ", ", ")] {
        let Some((what, rest)) = t.strip_prefix(watch).and_then(|r| r.split_once(join)) else { continue };
        if let Some(c) = after(&table.lead, rest) {
            let is = ["it's ", "it is ", "it has ", "it "].iter().find_map(|p| c.strip_prefix(p).map(|r| (*p, r)))?;
            let verb = match is.0 {
                "it " => "",
                "it has " => "has ",
                _ => "is ",
            };
            return Some(format!("{what} {verb}{}", is.1));
        }
        // "Wait for Blender to close and tell me" says when by itself.
        if watch != "wait for " && tell.iter().any(|w| left(w, rest).contains(&"")) {
            return Some(format!("{what} is done"));
        }
    }
    // "Wait for Blender to close."
    let c = after(&table.wait, t)?;
    let told = c.char_indices().filter(|(_, ch)| *ch == ' ').map(|(i, _)| i).find(|i| tell.iter().any(|w| left(w, c[*i..].trim_start()).contains(&"")));
    let c = told.map_or(c.as_str(), |i| c[..i].trim_end_matches([',', ' ']));
    Some(match c.trim_start_matches("the ") {
        "download" | "downloads" | "copy" | "transfer" | "render" | "build" | "export" => format!("{c} is done"),
        _ => c.to_string(),
    })
}

/// What a condition comes to, if it is one Lens can watch.
pub(super) fn holds(c: &str) -> Option<RawIntent> {
    let c = c.trim().trim_end_matches(" for me").trim_end_matches(" please");
    if let Some(i) = words(c) {
        return Some(i);
    }
    let c = written_out(c);
    level(&c).or_else(|| time(&c)).or_else(|| first(&table().asks, &c))
}

/// "the battery is at 80%", "the battery drops below 20".
fn level(c: &str) -> Option<RawIntent> {
    static WAYS: OnceLock<[Vec<Way>; 3]> = OnceLock::new();
    let [up, down, at] = WAYS.get_or_init(|| {
        [
            ways(&["{the}[battery|laptop|charge|battery level] [gets above|gets over|gets up to|is above|is over|goes over|goes above|goes past|is charged to|charges to|is up to|is more than|rises above|rises to|gets past|is at least|to charge to|has charged to] #[ percent|]"]),
            ways(&["{the}[battery|laptop|charge|battery level] [drops to|drops below|drops under|falls to|falls below|falls under|goes below|goes under|gets below|gets under|gets down to|goes down to|is below|is under|is down to|is less than|dips below|sinks below|to drop to|to drop below] #[ percent|]"]),
            ways(&["{the}[battery|laptop|charge|battery level] [is at|is on|is|hits|reaches|gets to|goes to|to reach|to get to|to hit] #[ percent|]"]),
        ]
    });
    let said = plain(c);
    let from = said.find(|ch: char| ch.is_ascii_digit())?;
    let to = from + said[from..].find(|ch: char| !ch.is_ascii_digit()).unwrap_or(said.len() - from);
    let n: f64 = said[from..to].parse().ok().filter(|n| (1.0..=99.0).contains(n))?;
    let shape = format!("{}#{}", &said[..from], &said[to..]);
    let n = ("level", ArgV::N(n));
    if fits(up, &shape) {
        return tell("battery", &[n, ("way", say("up"))]);
    }
    if fits(down, &shape) {
        return tell("battery", &[n, ("way", say("down"))]);
    }
    fits(at, &shape).then(|| tell("battery", &[n])).flatten()
}

/// The time in "it's 5" and "the clock says 11:30".
pub(super) fn time_said(c: &str) -> Option<&str> {
    let at = ["it's ", "it is ", "its ", "the clock says ", "the time is ", "it gets to ", "it turns "].iter().find_map(|p| c.strip_prefix(p))?;
    time_of(at).map(|_| at)
}

/// The length of time in "10 minutes are up" and "an hour has passed".
pub(super) fn length_said(c: &str) -> Option<&str> {
    let long = [" are up", " is up", " have passed", " has passed", " have gone by", " are over", " have gone"].iter().find_map(|e| c.strip_suffix(e))?;
    super::calc::parse_duration_secs(long).map(|_| long)
}

/// "it's 5", "10 minutes are up": an alarm or a timer, as always.
fn time(c: &str) -> Option<RawIntent> {
    if let Some(at) = time_said(c) {
        return super::intent::parse(&format!("set an alarm for {at}"));
    }
    length_said(c).and_then(|long| super::intent::parse(&format!("set a timer for {long}")))
}

/// Words in the window in front: "it says ready", "this page says in stock", "\"done\" shows up here".
fn words(c: &str) -> Option<RawIntent> {
    if !crate::pc::available() {
        return None;
    }
    static WAYS: OnceLock<[Vec<Way>; 4]> = OnceLock::new();
    let [says, no_more, comes, goes] = WAYS.get_or_init(|| {
        let here = "[it|this|this [page|window|app|tab|site|screen]|the [page|window|app|tab|site|screen|terminal]]";
        let there = "[[ in| on] [this|the] [page|window|app|tab|site|screen]| here| there|]";
        [
            ways(&[&format!("{here} [says|shows|reads|displays|has] "), "you see ", "it changes to "]),
            ways(&[&format!("{here} [no longer|doesnt|does not|stops|doesn't] [says|say|saying|shows|show|showing] ")]),
            ways(&[&format!(" [appears|shows up|pops up|comes up|is there|turns up|is shown|is on screen]{there}")]),
            ways(&[&format!(" [disappears|is gone|goes away|goes|vanishes|isn't there|is no longer there]{there}")]),
        ]
    });
    const MARKS: [char; 4] = ['"', '“', '”', '\''];
    let tidy = |w: &str| w.trim().trim_matches(MARKS).trim().to_string();
    let as_words = |what: &'static str, w: String| (!w.is_empty() && w.chars().count() <= 80).then(|| tell(what, &[("words", say(&w))])).flatten();
    let after = |ways: &[Way]| ways.iter().flat_map(|w| left(w, c)).min_by_key(|r| r.len()).map(tidy);
    if let Some(w) = after(no_more) {
        return as_words("says_no_more", w);
    }
    if let Some(w) = after(says) {
        // "it has finished" is about the work, not about the word.
        let verb = ["finished", "stopped", "ended", "completed", "loaded", "opened", "closed", "crashed", "downloaded", "started"].contains(&w.as_str()) && c.contains(" has ");
        return if verb { None } else { as_words("says", w) };
    }
    // The words come first, so they have to be in quotes or be called words.
    let quoted = c.strip_prefix(['"', '“', '”']).and_then(|r| r.split_once(['"', '“', '”'])).or_else(|| ["the word ", "the words "].iter().find_map(|p| c.strip_prefix(p)).and_then(|r| r.char_indices().filter(|(_, ch)| *ch == ' ').map(|(i, _)| r.split_at(i)).find(|(_, end)| fits(comes, end) || fits(goes, end))))?;
    let (w, end) = quoted;
    if fits(comes, end) {
        return as_words("says", tidy(w));
    }
    fits(goes, end).then(|| as_words("says_no_more", tidy(w))).flatten()
}

#[cfg(test)]
mod tests {
    use super::super::intent;
    use super::*;

    /// "closes blender", "battery 80 up": what a sentence comes to, short enough for a table.
    fn read(text: &str) -> String {
        let Some(i) = intent::parse(text) else { return "nothing".into() };
        let mut out: Vec<String> = Vec::new();
        match i.action {
            "tell_when" => {}
            "waiting" => out.push("waiting".into()),
            other => out.push(format!("{other}:")),
        }
        for (_, v) in &i.args {
            out.push(match v {
                ArgV::S(s) => s.clone(),
                ArgV::N(n) => n.to_string(),
                ArgV::B(b) => b.to_string(),
                ArgV::J(j) => j.to_string(),
            });
        }
        out.join(" ")
    }

    fn all(rows: &[(&str, &str)]) {
        let wrong: Vec<String> = rows.iter().filter(|(say, want)| read(say) != *want).map(|(say, want)| format!("{say:?}: {:?}, not {want:?}", read(say))).collect();
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    #[test]
    fn apps() {
        all(&[
            ("Tell me when Blender closes", "closes blender"),
            ("let me know when photoshop has closed", "closes photoshop"),
            ("Can you tell me when Spotify quits?", "closes spotify"),
            ("notify me when the game launcher shuts down", "closes game launcher"),
            ("tell me when this closes", "closes focused"),
            ("tell me when this app closes", "closes focused"),
            ("let me know if Discord crashes", "closes discord"),
            ("tell me if chrome isn't running", "closes chrome"),
            ("tell me when Photoshop opens", "opens photoshop"),
            ("let me know once photoshop has started", "opens photoshop"),
            ("ping me when premiere pro is up and running", "opens premiere pro"),
            ("tell me as soon as outlook is open", "opens outlook"),
            ("tell me when Blender is done", "done blender"),
            ("Let me know when Blender finishes.", "done blender"),
            ("tell me when blender has finished rendering", "done blender"),
            ("tell me when premiere is done exporting", "done premiere"),
            ("notify me once handbrake is finished", "done handbrake"),
            ("tell me when vs code goes quiet", "done vs code"),
            ("tell me when blender's render is done", "done blender"),
            ("tell me when the render in blender is done", "done blender"),
            ("tell me when the blender render is done", "done blender"),
            ("tell me when the export from premiere pro finishes", "done premiere pro"),
            ("wait for blender to close", "closes blender"),
            ("wait until blender closes and tell me", "closes blender"),
            ("wait for blender to finish and let me know", "done blender"),
            ("tell me when blender's done", "done blender"),
            ("tell me when blender's closed", "closes blender"),
            ("keep an eye on blender and tell me when it closes", "closes blender"),
            ("keep an eye on blender and tell me when it's done", "done blender"),
            ("when blender closes, let me know", "closes blender"),
            ("when blender is done tell me", "done blender"),
            ("once photoshop opens, ping me please", "opens photoshop"),
        ]);
    }

    #[test]
    fn what_is_in_front() {
        all(&[
            ("tell me when it's done", "done focused"),
            ("tell me when this is done", "done focused"),
            ("let me know when the render is done", "done focused"),
            ("tell me when the build finishes", "done focused"),
            ("tell me when my export is finished", "done focused"),
            ("let me know when the tests are done", "done focused"),
            ("give me a shout when the script is over", "done focused"),
            ("tell me when the installation is complete", "done focused"),
            ("when it's done, tell me", "done focused"),
            ("tell me when it finishes", "done focused"),
            ("tell me when it's done rendering", "done focused"),
        ]);
    }

    #[test]
    fn downloads_and_copying() {
        all(&[
            ("tell me when the download is done", "download"),
            ("Tell me when my download's finished", "download"),
            ("let me know when the downloads are done", "download"),
            ("tell me when it has downloaded", "download"),
            ("tell me when it's downloaded", "download"),
            ("tell me when it's done downloading", "download"),
            ("tell me when the file has finished downloading", "download"),
            ("tell me when the download's complete", "download"),
            ("tell me when chrome is done with the download", "download"),
            ("tell me when the game is downloaded", "download"),
            ("tell me when blender finishes downloading", "download"),
            ("tell me when steam is done downloading", "download"),
            ("let me know when everything has downloaded", "download"),
            ("ping me when the steam download finishes", "download"),
            ("when the download is done, let me know", "download"),
            ("wait for the download and tell me", "download"),
            ("wait for the download", "download"),
            ("keep an eye on the download and tell me when it's done", "download"),
            ("watch the download and let me know", "download"),
            ("tell me when the files are copied", "copy"),
            ("tell me when the copy is done", "copy"),
            ("let me know when my photos have been moved", "copy"),
            ("tell me when it's done copying", "copy"),
            ("tell me when windows finishes copying the files", "copy"),
        ]);
    }

    #[test]
    fn power_and_the_internet() {
        all(&[
            ("tell me when the battery is full", "full"),
            ("tell me when my laptop is charged", "full"),
            ("let me know when it's fully charged", "full"),
            ("tell me when the battery reaches 100%", "full"),
            ("tell me when the battery is at 80%", "battery 80"),
            ("tell me when the battery hits 20", "battery 20"),
            ("tell me when the battery drops below 30%", "battery 30 down"),
            ("warn me when the battery is under 15 percent", "battery 15 down"),
            ("let me know when the battery is above 60%", "battery 60 up"),
            ("tell me when the battery is low", "battery 20 down"),
            ("tell me if the battery is almost empty", "battery 10 down"),
            ("tell me if the charger comes out", "unplugged"),
            ("warn me if the laptop gets unplugged", "unplugged"),
            ("tell me if it stops charging", "unplugged"),
            ("tell me when the power is back", "plugged"),
            ("tell me when the internet is back", "online"),
            ("let me know when the wi-fi comes back", "online"),
            ("tell me when I'm back online", "online"),
            ("tell me when we're online", "online"),
            ("tell me when the wifi works again", "online"),
            ("tell me if the internet goes out", "offline"),
            ("alert me if the wifi drops", "offline"),
        ]);
    }

    #[test]
    fn music_the_pc_and_the_clock() {
        all(&[
            ("tell me when this song ends", "song"),
            ("let me know when the video is over", "song"),
            ("tell me when this podcast is done", "song"),
            ("tell me when the music stops", "song"),
            ("tell me when the computer is done", "pc_done"),
            ("tell me when the pc calms down", "pc_done"),
            ("tell me when the processor goes quiet", "pc_done"),
            ("tell me when it's 5pm", "set_alarm: 17 0 false"),
            ("tell me when 10 minutes are up", "start_timer: 600"),
            ("let me know when half an hour has passed", "start_timer: 1800"),
        ]);
    }

    #[test]
    fn the_way_back() {
        all(&[
            ("stop waiting", "waiting stop"),
            ("you can stop waiting", "waiting stop"),
            ("stop reminding me", "waiting stop reminders"),
            ("stop reminding me every hour", "waiting stop reminders"),
            ("no more reminders", "waiting stop reminders"),
            ("stop the hourly reminders", "waiting stop reminders"),
            ("don't remind me anymore", "waiting stop reminders"),
            ("stop reminding me to stretch", "waiting stop stretch"),
            ("don't remind me to stretch anymore", "waiting stop stretch"),
            ("no more stretch reminders", "waiting stop stretch"),
            ("stop waiting for blender", "waiting stop blender"),
            ("stop waiting for the download", "waiting stop the download"),
            ("never mind the download", "waiting stop download"),
            ("don't tell me when blender closes", "waiting stop blender"),
            ("no need to tell me when the battery is full", "waiting stop battery"),
            ("what are you waiting for", "waiting list"),
            ("What is Lens waiting for?", "waiting list"),
            ("are you waiting for anything", "waiting list"),
        ]);
    }

    #[test]
    fn words_in_the_window_in_front() {
        if !crate::pc::available() {
            assert_eq!(read("tell me when it says ready"), "nothing");
            return;
        }
        all(&[
            ("tell me when it says ready", "says ready"),
            ("tell me when this page says \"in stock\"", "says in stock"),
            ("let me know when the terminal shows build succeeded", "says build succeeded"),
            ("tell me when \"it's your turn\" shows up", "says it's your turn"),
            ("tell me when \"done\" appears on this page", "says done"),
            ("tell me when the word error shows up", "says error"),
            ("tell me when \"sold out\" is gone", "says_no_more sold out"),
            ("tell me when this page no longer says sold out", "says_no_more sold out"),
        ]);
    }

    #[test]
    fn it_stands_with_other_commands() {
        let several = |t: &str| crate::ai::parts_of(t, &|_| false, &|n| n.eq_ignore_ascii_case("blender")).map(|p| p.into_iter().map(|p| p.action).collect::<Vec<_>>());
        assert_eq!(several("open blender and tell me when it closes"), Some(vec!["open_app".into(), "tell_when".into()]));
        assert_eq!(several("mute spotify and tell me when the download is done"), Some(vec!["app_volume".into(), "tell_when".into()]));
        // Once it is done, not now. It is one command (`once`).
        assert_eq!(several("tell me when the download is done and open blender"), None);
        assert_eq!(intent::parse("tell me when the download is done and open blender").map(|i| i.action), Some("when_do"));
        // One whole sentence, though it has a comma or an "and" in it.
        for t in ["When the download is done, let me know", "keep an eye on the download and tell me when it's done"] {
            let i = crate::ai::intent_for(t).unwrap();
            assert_eq!((i.action.as_str(), i.confidence > 0.9), ("tell_when", true), "{t}");
        }
    }

    #[test]
    fn a_question_that_only_sounds_like_it_isnt_one() {
        for t in [
            "tell me when the second world war ended",
            "tell me when blender 5 was released",
            "tell me when the next bus leaves",
            "tell me when to stop",
            "tell me when christmas is",
            "tell me when you're ready",
            "tell me when you are done",
            "tell me when he's done",
            "tell me when dinner is ready",
            "tell me what happens when a star dies",
            "let me know if you need anything",
            "tell me if it will rain tomorrow",
            "tell me a story",
            "tell me about the battery",
            "tell me how downloads work",
            "remind me to call mum",
            "when does the shop close",
            "when is the download done",
            "wait",
            "watch netflix",
            "watch the news on youtube",
            "if i close blender will i lose my work",
            "never mind",
        ] {
            assert!(!matches!(intent::parse(t), Some(i) if matches!(i.action, "tell_when" | "waiting")), "{t}: {}", read(t));
        }
    }
}
