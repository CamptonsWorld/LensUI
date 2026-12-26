//! "Tell me when", with a stand-in for the PC and a clock.

use super::*;

/// A PC that is as the test says it is.
#[derive(Default)]
struct Fake {
    open: Vec<Open>,
    front: Option<Open>,
    /// Running programs with no window of their own.
    programs: Vec<String>,
    /// Cores in use, or the share of the whole processor.
    used: f32,
    coming: Vec<Coming>,
    /// What a half file turned into, by when it was made.
    landed: Vec<(i64, String)>,
    arrived: Option<String>,
    games: Vec<Game>,
    whole: Option<bool>,
    copying: bool,
    power: Option<Power>,
    online: Option<bool>,
    playing: Option<Playing>,
    reads: Option<Reading>,
    /// Since when nobody has touched the keyboard or the mouse, by the test's clock. 0: they are at it.
    still: i64,
    cover: Option<Cover>,
}

impl Pc for Fake {
    fn windows(&mut self) -> Vec<Open> {
        self.open.clone()
    }
    fn program(&mut self, name: &str) -> Option<String> {
        self.programs.iter().find(|p| names_app(name, &app_of(p)) || names_app(name, file_name(p).trim_end_matches(".exe"))).cloned()
    }
    fn runs(&mut self, exe: &str) -> bool {
        self.programs.iter().any(|p| p == exe)
    }
    fn front(&mut self) -> Option<Open> {
        self.front.clone()
    }
    fn work(&mut self, _exe: Option<&str>) -> Option<f32> {
        Some(self.used)
    }
    fn coming(&mut self) -> Vec<Coming> {
        self.coming.clone()
    }
    fn landed(&mut self, was: &Coming) -> Option<String> {
        self.landed.iter().find(|(made, _)| *made == was.made).map(|(_, n)| n.clone())
    }
    fn arrived(&mut self, _since: i64) -> Option<String> {
        self.arrived.clone()
    }
    fn games(&mut self) -> Vec<Game> {
        self.games.clone()
    }
    fn game_ready(&mut self, _id: &str) -> Option<bool> {
        self.whole
    }
    fn copying(&mut self) -> bool {
        self.copying
    }
    fn power(&mut self) -> Option<Power> {
        self.power
    }
    fn online(&mut self) -> Option<bool> {
        self.online
    }
    fn playing(&mut self) -> Option<Playing> {
        self.playing.clone()
    }
    fn reads(&mut self, _hwnd: i64, _words: &str) -> Reading {
        self.reads.unwrap_or(Reading::Unseen)
    }
    fn still_ms(&mut self) -> i64 {
        self.still
    }
    fn covered(&mut self) -> Option<Cover> {
        self.cover
    }
    fn clock(&mut self) -> (i32, bool) {
        (0, false)
    }
}

fn open(hwnd: i64, exe: &str, title: &str) -> Open {
    Open { hwnd, exe: format!("C:\\Program Files\\App\\{exe}"), title: title.into() }
}

/// A clock and a list, looked at every two seconds.
struct Run {
    pc: Fake,
    items: Vec<Wait>,
    now: i64,
}

const T0: i64 = 1_800_000_000_000;

impl Run {
    fn new(pc: Fake) -> Run {
        Run { pc, items: Vec::new(), now: T0 }
    }

    /// Asks, as the checked call would. Gives back what Lens says at once.
    fn ask(&mut self, args: Value) -> Result<String, String> {
        let args = validate(args.as_object().unwrap()).unwrap();
        self.begin(&args, args["label"].as_str().unwrap_or(""), Vec::new())
    }

    /// The same with something to do then, through the card or not as it has to be.
    fn put_off(&mut self, when: Value, calls: Value) -> Result<String, String> {
        let args = then::validate("when_ask", json!({ "when": when, "do": calls }).as_object().unwrap())?;
        self.begin(&args["when"], "", then::calls_in(&args).unwrap())
    }

    fn begin(&mut self, when: &Value, remind: &str, then: Vec<then::Call>) -> Result<String, String> {
        match begin(when, &mut self.pc, self.now)? {
            Begun::Already(line) => Ok(line),
            Begun::Waits(what) => {
                let new = Wait { id: self.items.len() as u64 + 1, remind: remind.into(), then, ..Wait::new(what, self.now) };
                let line = new.promise(&mut self.pc);
                self.items.push(new);
                Ok(line)
            }
        }
    }

    /// One look, so long after the last.
    fn look(&mut self, ms: i64) -> Option<News> {
        self.now += ms;
        look(&mut self.items, &mut self.pc, self.now, ms).into_iter().next()
    }

    /// Looks for so many seconds, until there is something to say or to do.
    fn news(&mut self, secs: i64) -> Option<News> {
        (0..secs / 2).find_map(|_| self.look(2_000))
    }

    fn wait(&mut self, secs: i64) -> Option<Told> {
        self.news(secs).map(|n| match n {
            News::Say(_, t) => t,
            n => panic!("only to be told: {n:?}"),
        })
    }

    fn title(&mut self, secs: i64) -> String {
        self.wait(secs).map(|t| t.title).unwrap_or_default()
    }
}

#[test]
fn an_app_closes() {
    let blender = open(1, "blender.exe", "Untitled - Blender 5.0");
    let mut r = Run::new(Fake { open: vec![blender.clone(), open(2, "chrome.exe", "blender.org - Download - Google Chrome")], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "closes", "name": "blender" })).unwrap(), "Lens will tell you when Blender closes.");
    assert_eq!(r.wait(600), None);
    // It swaps its first window for another.
    r.pc.open.remove(0);
    assert_eq!(r.wait(2), None);
    r.pc.open.insert(0, Open { hwnd: 9, ..blender });
    assert_eq!(r.wait(60), None);
    r.pc.open.remove(0);
    let t = r.wait(10).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Blender has closed", "You asked 11 minutes ago."));
    assert!(r.items.is_empty(), "told once");
}

#[test]
fn an_app_that_isnt_open_has_nothing_to_close() {
    // A page about it isn't it.
    let mut r = Run::new(Fake { open: vec![open(2, "chrome.exe", "Blender - Download - Google Chrome"), open(3, "explorer.exe", "Blender")], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "closes", "name": "blender" })).unwrap_err(), "Blender isn't open.");
    assert_eq!(r.ask(json!({ "what": "done", "name": "blender" })).unwrap_err(), "Blender isn't open.");
}

#[test]
fn an_app_known_by_its_title_and_the_one_in_front() {
    let game = open(5, "Cyberpunk2077.exe", "Cyberpunk 2077 (C) 2020 by CD Projekt RED");
    let calc = Open { hwnd: 6, exe: "C:\\Windows\\System32\\ApplicationFrameHost.exe".into(), title: "Calculator".into() };
    let settings = Open { hwnd: 7, title: "Settings".into(), ..calc.clone() };
    let mut r = Run::new(Fake { open: vec![game, calc.clone(), settings], front: Some(calc), ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "closes", "name": "cyberpunk" })).unwrap(), "Lens will tell you when Cyberpunk closes.");
    // Windows draws every Store app from one program: only the window that was meant counts.
    assert_eq!(r.ask(json!({ "what": "closes", "name": "focused" })).unwrap(), "Lens will tell you when Calculator closes.");
    r.pc.open.remove(1);
    assert_eq!(r.title(10), "Calculator has closed");
    assert_eq!(r.wait(60), None);
    r.pc.open.remove(0);
    assert_eq!(r.title(10), "Cyberpunk has closed");
}

#[test]
fn an_app_opens() {
    let mut r = Run::new(Fake { open: vec![open(2, "chrome.exe", "Photoshop tutorials - Google Chrome")], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "opens", "name": "photoshop" })).unwrap(), "Lens will tell you when Photoshop opens.");
    r.pc.open.push(open(3, "chrome.exe", "Adobe Photoshop - Google Chrome"));
    assert_eq!(r.wait(60), None, "a page about it isn't it");
    r.pc.open.push(open(4, "Photoshop.exe", "Adobe Photoshop 2027"));
    let t = r.wait(4).unwrap();
    assert_eq!((t.title.as_str(), t.show), ("Photoshop is open", Some(Show::Window(4))));
    assert_eq!(r.ask(json!({ "what": "opens", "name": "photoshop" })).unwrap(), "Photoshop is open already.");
}

#[test]
fn a_render_is_done_once_the_app_has_worked_and_gone_quiet() {
    let mut r = Run::new(Fake { open: vec![open(1, "blender.exe", "Blender")], used: 0.05, ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "done", "name": "blender" })).unwrap(), "Lens will tell you when Blender has worked and gone quiet.");
    // Not begun yet: being quiet means nothing.
    assert_eq!(r.wait(120), None);
    // It renders on six cores, with a pause between two pictures.
    r.pc.used = 6.0;
    assert_eq!(r.wait(120), None);
    r.pc.used = 0.1;
    assert_eq!(r.wait(12), None);
    r.pc.used = 5.0;
    assert_eq!(r.wait(60), None);
    // Done. A big app is never quite still, and that isn't work.
    r.pc.used = 0.3;
    let t = r.wait(30).unwrap();
    assert_eq!(t.title, "Blender looks done");
    assert!(t.body.starts_with("It has hardly used the processor for 20 seconds. You asked "), "{}", t.body);
    assert_eq!(t.show, Some(Show::Window(1)));
}

#[test]
fn a_moment_of_work_isnt_work_and_a_closed_app_is_done() {
    let mut r = Run::new(Fake { open: vec![open(1, "WindowsTerminal.exe", "bash")], used: 0.0, ..Default::default() });
    r.ask(json!({ "what": "done", "name": "terminal" })).unwrap();
    // Somebody clicked in it.
    r.pc.used = 0.8;
    assert_eq!(r.wait(2), None);
    r.pc.used = 0.0;
    assert_eq!(r.wait(120), None);
    r.pc.open.clear();
    assert_eq!(r.title(10), "Terminal has closed");
}

#[test]
fn a_program_inside_terminal_is_watched_itself() {
    let shell = "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe".to_string();
    let mut r = Run::new(Fake {
        open: vec![open(1, "WindowsTerminal.exe", "Administrator: Windows PowerShell")],
        programs: vec![shell.clone(), "C:\\cargo\\bin\\cargo.exe".into()],
        ..Default::default()
    });
    assert_eq!(r.ask(json!({ "what": "done", "name": "powershell" })).unwrap(), "Lens will tell you when PowerShell has worked and gone quiet.");
    assert!(matches!(&r.items[0].what, For::Done { exe, alone: true, .. } if *exe == shell));
    r.pc.used = 1.0;
    assert_eq!(r.wait(30), None);
    r.pc.used = 0.0;
    assert_eq!(r.title(40), "PowerShell looks done");
    // One with no window at all, which ends.
    assert_eq!(r.ask(json!({ "what": "closes", "name": "cargo" })).unwrap(), "Lens will tell you when Cargo closes.");
    assert_eq!(r.wait(30), None);
    r.pc.programs.pop();
    assert_eq!(r.title(10), "Cargo has ended");
    assert_eq!(r.ask(json!({ "what": "closes", "name": "cargo" })).unwrap_err(), "Cargo isn't open.");
    // What was kept before there was such a thing is read as it was.
    let old: For = serde_json::from_value(json!({ "kind": "closes", "app": "Notepad", "exe": "n.exe", "hwnd": null, "gone": 0 })).unwrap();
    assert!(matches!(old, For::Closes { alone: false, .. }));
}

#[test]
fn a_night_asleep_isnt_a_quiet_twenty_seconds() {
    let mut r = Run::new(Fake { open: vec![open(1, "blender.exe", "Blender")], used: 4.0, ..Default::default() });
    r.ask(json!({ "what": "done", "name": "blender" })).unwrap();
    assert_eq!(r.wait(60), None);
    // The PC slept for eight hours in the middle of it.
    r.now += 8 * 3_600_000;
    r.pc.used = 0.001;
    assert!(look(&mut r.items, &mut r.pc, r.now, 8 * 3_600_000).is_empty());
    r.pc.used = 4.0;
    assert_eq!(r.wait(60), None);
}

#[test]
fn the_whole_pc_is_done() {
    let mut r = Run::new(Fake { used: 0.9, ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "pc_done" })).unwrap(), "Lens will tell you when the PC has worked and gone quiet.");
    assert_eq!(r.wait(60), None);
    r.pc.used = 0.05;
    assert_eq!(r.wait(20), None);
    assert_eq!(r.title(20), "Your PC looks done");
}

fn half(file: &str, size: u64, made: i64) -> Coming {
    Coming { file: file.into(), size, made }
}

#[test]
fn a_download_is_done() {
    let mut r = Run::new(Fake { coming: vec![half("blender-5.0.msi.crdownload", 10, T0 - 9_000)], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "download" })).unwrap(), "Lens will tell you when blender-5.0.msi has finished downloading.");
    for i in 0..30 {
        r.pc.coming[0].size += 100 + i;
        assert_eq!(r.wait(2), None);
    }
    r.pc.coming.clear();
    r.pc.landed.push((T0 - 9_000, "blender-5.0.msi".into()));
    let t = r.wait(4).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("blender-5.0.msi has finished downloading", "You asked a minute ago."));
    assert_eq!(t.show, Some(Show::File("blender-5.0.msi".into())));
    assert!(r.items.is_empty());
}

#[test]
fn a_download_that_was_stopped_is_said_to_be() {
    let mut r = Run::new(Fake { coming: vec![half("Unconfirmed 5821.crdownload", 10, T0)], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "download" })).unwrap(), "Lens will tell you when it has finished downloading.");
    r.pc.coming.clear();
    let t = r.wait(10).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("The download was stopped", "It ended without a finished file. You asked a moment ago."));
}

#[test]
fn a_change_of_name_in_the_middle_is_the_same_download() {
    let mut r = Run::new(Fake { coming: vec![half("Unconfirmed 5821.crdownload", 10, T0)], ..Default::default() });
    r.ask(json!({ "what": "download" })).unwrap();
    r.pc.coming = vec![half("song.flac.crdownload", 20, T0)];
    assert_eq!(r.wait(10), None);
    assert_eq!(r.items[0].what.label(), "song.flac to download");
}

#[test]
fn several_downloads_are_told_together_and_a_dead_one_holds_nothing_up() {
    // One of them was left behind by a browser that crashed this morning.
    let (a, b, dead) = (half("a.zip.crdownload", 1, T0 - 5), half("b.zip.part", 1, T0 - 4), half("old.iso.crdownload", 7, T0 - 3_600_000));
    let mut r = Run::new(Fake { coming: vec![a, b, dead], ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "download" })).unwrap(), "Lens will tell you when all 3 downloads are done.");
    let grow = |r: &mut Run, looks: i64| {
        for _ in 0..looks {
            for c in r.pc.coming.iter_mut().filter(|c| c.file != "old.iso.crdownload") {
                c.size += 5;
            }
            assert_eq!(r.wait(2), None);
        }
    };
    grow(&mut r, 20);
    r.pc.coming.remove(0);
    r.pc.landed.push((T0 - 5, "a.zip".into()));
    grow(&mut r, 5);
    r.pc.coming.remove(0);
    r.pc.landed.push((T0 - 4, "b.zip".into()));
    let t = r.wait(4).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("2 downloads are done", "a.zip and b.zip. Another one isn't moving. You asked a minute ago."));
}

#[test]
fn a_download_that_stands_still_is_said_once_and_waited_for() {
    let mut r = Run::new(Fake { coming: vec![half("big.iso.crdownload", 1, T0)], ..Default::default() });
    r.ask(json!({ "what": "download" })).unwrap();
    r.pc.coming[0].size = 50;
    let t = r.wait(700).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("The download has stalled", "big.iso hasn't grown for 10 minutes. Lens is still waiting for it."));
    assert_eq!(r.wait(3_600), None, "once");
    r.pc.coming.clear();
    r.pc.landed.push((T0, "big.iso".into()));
    assert_eq!(r.title(4), "big.iso has finished downloading");
}

#[test]
fn asked_before_it_began() {
    let mut r = Run::new(Fake { coming: vec![half("last-week.zip.crdownload", 1, T0 - 7 * DAY_MS)], ..Default::default() });
    let line = r.ask(json!({ "what": "download" })).unwrap();
    assert_eq!(line, "Nothing is coming into your Downloads folder yet. Lens will tell you when the next download there is done.");
    assert_eq!(r.wait(60), None);
    r.pc.coming.push(half("new.zip.crdownload", 1, r.now));
    assert_eq!(r.wait(4), None);
    r.pc.coming.pop();
    r.pc.landed.push((r.items[0].asked_at + 60_000, "new.zip".into()));
    assert_eq!(r.title(4), "new.zip has finished downloading");
    // A small one comes and goes between two looks.
    r.ask(json!({ "what": "download" })).unwrap();
    r.pc.arrived = Some("tiny.pdf".into());
    assert_eq!(r.title(2), "tiny.pdf has finished downloading");
}

fn cyberpunk() -> Game {
    Game { id: "1091500".into(), name: "Cyberpunk 2077".into(), ..Default::default() }
}

#[test]
fn a_game_is_ready_in_steam() {
    let mut r = Run::new(Fake { games: vec![cyberpunk()], whole: Some(false), ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "download" })).unwrap(), "Lens will tell you when Cyberpunk 2077 has finished downloading.");
    assert_eq!(r.wait(3_600), None);
    r.pc.whole = Some(true);
    let t = r.wait(2).unwrap();
    assert_eq!((t.title.as_str(), t.show), ("Cyberpunk 2077 is ready in Steam", None));
}

/// Steam writes its own file about a game anew while it is downloading.
#[test]
fn one_look_that_finds_nothing_about_a_game_stops_nothing() {
    let mut r = Run::new(Fake { games: vec![cyberpunk()], whole: Some(false), ..Default::default() });
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    for whole in [None, Some(false), None, Some(false)] {
        r.pc.whole = whole;
        assert_eq!(r.news(2), None);
    }
    r.pc.whole = None;
    assert!(matches!(r.news(4), Some(News::Say(_, t)) if t.title == "Lens didn't shut down the PC"), "taken off the PC");
}

#[test]
fn files_are_copied() {
    let mut r = Run::new(Fake::default());
    assert_eq!(r.ask(json!({ "what": "copy" })).unwrap_err(), "Windows isn't copying any files right now.");
    r.pc.copying = true;
    assert_eq!(r.ask(json!({ "what": "copy" })).unwrap(), "Lens will tell you when Windows is done with your files.");
    assert_eq!(r.wait(60), None);
    r.pc.copying = false;
    assert_eq!(r.title(4), "Windows is done with your files");
}

fn power(percent: u8, charging: bool, plugged: bool) -> Option<Power> {
    Some(Power { percent, charging, plugged })
}

#[test]
fn the_battery() {
    let mut r = Run::new(Fake::default());
    assert_eq!(r.ask(json!({ "what": "full" })).unwrap_err(), "This PC has no battery.");
    r.pc.power = power(50, false, false);
    assert_eq!(r.ask(json!({ "what": "battery", "level": 80 })).unwrap(), "Lens will tell you when your battery is at 80%. It isn't charging right now.");
    assert_eq!(r.ask(json!({ "what": "battery", "level": 20 })).unwrap(), "Lens will tell you when your battery is down to 20%.");
    assert_eq!(r.ask(json!({ "what": "battery", "level": 50 })).unwrap(), "Your battery is at 50% now.");
    assert_eq!(r.ask(json!({ "what": "battery", "level": 60, "way": "down" })).unwrap(), "Your battery is at 50% now.");
    r.pc.power = power(81, true, true);
    assert_eq!(r.title(2), "Your battery is at 81%");
    r.pc.power = power(20, false, false);
    assert_eq!(r.title(2), "Your battery is down to 20%");
}

#[test]
fn a_battery_is_full_or_stops_before() {
    let mut r = Run::new(Fake { power: power(60, true, true), ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "full" })).unwrap(), "Lens will tell you when your battery is full.");
    // Off the charger for a while: nothing to say.
    r.pc.power = power(70, false, false);
    assert_eq!(r.wait(600), None);
    r.pc.power = power(80, false, true);
    let t = r.wait(300).unwrap();
    assert_eq!(t.title, "Your battery stopped charging at 80%");
    assert!(t.body.starts_with("Some PCs stop there to look after the battery."));
    r.pc.power = power(99, true, true);
    r.ask(json!({ "what": "full" })).unwrap();
    r.pc.power = power(100, false, true);
    assert_eq!(r.title(2), "Your battery is full");
    assert_eq!(r.ask(json!({ "what": "full" })).unwrap(), "Your battery is full.");
}

#[test]
fn the_charger_and_the_internet() {
    let mut r = Run::new(Fake { power: power(60, true, true), online: Some(true), ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "plugged" })).unwrap(), "Your PC is plugged in already.");
    assert_eq!(r.ask(json!({ "what": "online" })).unwrap(), "You're online already.");
    r.ask(json!({ "what": "unplugged" })).unwrap();
    r.ask(json!({ "what": "offline" })).unwrap();
    // The connection drops for a moment.
    r.pc.online = Some(false);
    assert_eq!(r.wait(2), None);
    r.pc.online = Some(true);
    assert_eq!(r.wait(20), None);
    r.pc.online = Some(false);
    assert_eq!(r.title(6), "The internet is out");
    r.pc.power = power(60, false, false);
    assert_eq!(r.title(6), "Your PC is on its battery");
    r.ask(json!({ "what": "online" })).unwrap();
    r.pc.online = Some(true);
    assert_eq!(r.title(6), "The internet is back");
}

#[test]
fn a_song_is_over() {
    let song = |title: &str, on: bool, left: i64| Some(Playing { title: title.into(), artist: "The Beatles".into(), on, left_ms: Some(left) });
    let mut r = Run::new(Fake::default());
    assert_eq!(r.ask(json!({ "what": "song" })).unwrap_err(), "Nothing is playing.");
    r.pc.playing = song("Hey Jude", true, 100_000);
    assert_eq!(r.ask(json!({ "what": "song" })).unwrap(), "Lens will tell you when Hey Jude is over.");
    // Paused half way isn't over.
    r.pc.playing = song("Hey Jude", false, 50_000);
    assert_eq!(r.wait(60), None);
    r.pc.playing = song("Let It Be", true, 200_000);
    let t = r.wait(2).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Hey Jude is over", "Next is Let It Be by The Beatles. You asked a minute ago."));
    // A video stops at its end.
    r.ask(json!({ "what": "song" })).unwrap();
    r.pc.playing = song("Let It Be", false, 400);
    assert_eq!(r.title(6), "Let It Be is over");
}

#[test]
fn words_in_a_window() {
    let edge = open(8, "msedge.exe", "Queue");
    let mut r = Run::new(Fake { open: vec![edge.clone()], front: Some(edge), reads: Some(Reading::Missing), ..Default::default() });
    let line = r.ask(json!({ "what": "says", "words": "you're next" })).unwrap();
    assert_eq!(line, "Lens will tell you when Edge says \"you're next\". Leave that window open: Lens can't read a minimised one.");
    r.pc.reads = Some(Reading::Unseen);
    assert_eq!(r.wait(60), None);
    r.pc.reads = Some(Reading::There);
    assert_eq!(r.title(2), "Edge says \"you're next\"");
    assert_eq!(r.ask(json!({ "what": "says", "words": "you're next" })).unwrap(), "It says \"you're next\" already.");
    r.ask(json!({ "what": "says_no_more", "words": "sold out" })).unwrap();
    // A page that is drawn again is empty for a moment.
    r.pc.reads = Some(Reading::Missing);
    assert_eq!(r.wait(2), None);
    r.pc.reads = Some(Reading::There);
    assert_eq!(r.wait(10), None);
    r.pc.reads = Some(Reading::Missing);
    assert_eq!(r.title(6), "\"sold out\" is gone from Edge");
    r.ask(json!({ "what": "says", "words": "ready" })).unwrap();
    r.pc.reads = Some(Reading::Closed);
    assert_eq!(r.title(2), "Edge's window closed before it said \"ready\"");
}

#[test]
fn the_list_says_what_it_holds_and_lets_go_of_what_is_meant() {
    let mut w = Waits::default();
    assert_eq!(w.words(), "Lens isn't waiting for anything. Say \"tell me when the download is done\" and it will.");
    let closes = |app: &str, now: i64| Wait::new(For::Closes { app: app.into(), exe: format!("{app}.exe"), hwnd: None, gone: 0, alone: false }, now);
    let one = w.add(closes("Blender", 5)).unwrap();
    w.add(Wait::new(For::Battery { at: 80, up: true }, 5)).unwrap();
    w.add(Wait::new(next_download(), 5)).unwrap();
    assert_eq!(w.words(), "Lens is waiting for Blender to close, the battery to reach 80% and the next download.");
    // The same thing again is still one, from now on.
    assert_eq!(w.add(Wait { aloud: true, ..closes("Blender", 9) }).unwrap(), one);
    assert_eq!((w.items.len(), w.items[0].asked_at, w.items[0].aloud), (3, 9, true));
    assert_eq!(w.meant("blender"), vec![one]);
    assert_eq!(w.meant("the download"), vec![3]);
    assert_eq!(w.meant("battery"), vec![2]);
    assert_eq!(w.meant("photoshop"), Vec::<u64>::new());
    assert_eq!(w.meant("everything").len(), 3);
    assert_eq!(w.meant("").len(), 3);
    for i in 0..MOST - 3 {
        w.add(closes(&format!("App{i}"), 1)).unwrap();
    }
    assert!(w.add(closes("One more", 1)).unwrap_err().starts_with("Lens is waiting for 20 things already."));
}

fn next_download() -> For {
    For::Download { files: Vec::new(), games: Vec::new(), done: Vec::new(), ready: Vec::new(), stopped: 0, stalled: false, since: 5 }
}

#[test]
fn it_is_kept_through_a_restart_of_lens_and_ends_with_windows() {
    let mut w = Waits { session: "1".into(), looked: 5, ..Default::default() };
    let work = Work { busy_ms: 9, quiet_ms: 2, level: 0.5, most: 3.0 };
    w.add(Wait { aloud: true, ..Wait::new(For::Done { app: "Blender".into(), exe: "b.exe".into(), work, gone: 0, alone: false }, 5) }).unwrap();
    w.add(Wait::new(For::Says { app: "Edge".into(), hwnd: 4, words: "ready".into(), gone: false, held: 0 }, 5)).unwrap();
    let mut back: Waits = serde_json::from_str(&serde_json::to_string(&w).unwrap()).unwrap();
    assert_eq!(back, w);
    assert_eq!(back.resume("1", 9), None);
    assert_eq!(back.items.len(), 2);
    let t = back.resume("2", 9).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens stopped waiting", "Windows was started again, so this is over: Blender to go quiet and \"ready\" in Edge."));
    assert!(back.items.is_empty());
    assert_eq!(back.resume("3", 9), None, "nothing to say about an empty list");
}

#[test]
fn what_was_to_follow_ends_with_a_while_without_lens() {
    let shutdown = || vec![then::Call { tool: "power".into(), args: json!({ "do": "shutdown" }) }];
    let mut w = Waits { session: "1".into(), looked: T0, ..Default::default() };
    w.add(Wait { then: shutdown(), ..Wait::new(next_download(), T0) }).unwrap();
    w.add(Wait { then: shutdown(), due: Some(Due { what: String::new(), at: Some(T0) }), ..Wait::new(For::Time { at: T0, shown: "at 11:00 pm".into(), days: 0, minute: 0 }, T0) }).unwrap();
    w.add(Wait::new(For::Copy { gone: 0 }, T0)).unwrap();
    // An update takes a moment. A notice that was up begins again.
    assert_eq!(w.resume("1", T0 + 20_000), None);
    assert_eq!((w.items.len(), w.items[1].due.as_ref().unwrap().at), (3, None));
    // Windows doesn't say which sign-in it is: as if it were the same.
    let t = w.resume("", T0 + LATE_MS + 1).unwrap();
    assert_eq!(t.body, "Lens wasn't running for a while, so this is over: the next download.");
    assert_eq!(w.items.iter().map(|w| w.what.kind()).collect::<Vec<_>>(), ["time", "copy"]);
}

fn power_call(todo: &str) -> Value {
    json!([{ "tool": "power", "args": { "do": todo } }])
}

#[test]
fn something_follows_once_it_has_happened() {
    let blender = open(1, "blender.exe", "Blender");
    let mut r = Run::new(Fake { open: vec![blender], ..Default::default() });
    let pause = json!([{ "tool": "control_music", "args": { "do": "pause" } }, { "tool": "set_color_mode", "args": { "mode": "dark" } }]);
    assert_eq!(r.put_off(json!({ "what": "closes", "name": "blender" }), pause).unwrap(), "Lens will pause what's playing, then switch to dark mode, when Blender closes.");
    assert_eq!(r.news(60), None);
    r.pc.open.clear();
    match r.news(6) {
        Some(News::Do(w, t)) => {
            assert_eq!((w.then.len(), t.title.as_str(), t.body.as_str()), (2, "Blender has closed", "You asked a minute ago."));
        }
        n => panic!("{n:?}"),
    }
    assert!(r.items.is_empty(), "done once");
}

#[test]
fn what_has_a_card_gives_a_minutes_notice() {
    let mut r = Run::new(Fake { copying: true, ..Default::default() });
    assert_eq!(r.put_off(json!({ "what": "copy" }), power_call("shutdown")).unwrap(), "Lens will shut down the PC when Windows is done with your files. There is a minute's notice first.");
    r.pc.copying = false;
    match r.news(6) {
        Some(News::Notice(_, t)) => assert_eq!((t.title.as_str(), t.body.as_str()), ("Shutting down in a minute", "Windows is done with your files. An app with unsaved work asks you first.")),
        n => panic!("{n:?}"),
    }
    assert_eq!(r.news(56), None);
    assert!(matches!(r.news(4), Some(News::Do(_, t)) if t.title == "Windows is done with your files"));
    assert!(r.items.is_empty());
    // Locking takes nothing away.
    r.pc.copying = true;
    assert_eq!(r.put_off(json!({ "what": "copy" }), json!([{ "tool": "lock_screen", "args": {} }])).unwrap(), "Lens will lock the PC when Windows is done with your files.");
    r.pc.copying = false;
    assert!(matches!(r.news(6), Some(News::Do(..))));
}

/// Somebody who went to bed finds the PC on, and why.
#[test]
fn nothing_follows_a_download_that_was_stopped() {
    let landed = |r: &mut Run, made: i64, name: &str| r.pc.landed.push((made, name.into()));
    // Cancelled, or broken off with the browser clearing away what there was of it.
    let mut r = Run::new(Fake { coming: vec![half("film.mkv.crdownload", 10, T0)], ..Default::default() });
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    r.pc.coming.clear();
    let Some(News::Say(_, t)) = r.news(10) else { panic!("said, not done") };
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens didn't shut down the PC", "The download was stopped. It ended without a finished file. You asked a moment ago."));
    assert!(r.items.is_empty());
    // One is done, and the other stood still on the way.
    let mut r = Run::new(Fake { coming: vec![half("a.zip.crdownload", 1, T0 - 5), half("film.mkv.crdownload", 1, T0 - 4)], ..Default::default() });
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    r.pc.coming[1].size += 5;
    assert_eq!(r.news(2), None);
    r.pc.coming.remove(0);
    landed(&mut r, T0 - 5, "a.zip");
    let Some(News::Say(_, t)) = r.news(3 * 60) else { panic!("said, not done") };
    assert_eq!(t.title, "Lens didn't shut down the PC");
    assert!(t.body.starts_with("a.zip has finished downloading. Another one isn't moving. "), "{}", t.body);
    // What a browser left behind this morning, and which never moved since, holds nothing up. Nor does
    // it when somebody clears it away.
    for cleared in [false, true] {
        let mut r = Run::new(Fake { coming: vec![half("a.zip.crdownload", 1, T0 - 5), half("old.iso.crdownload", 7, T0 - 3_600_000)], ..Default::default() });
        r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
        r.pc.coming[0].size += 5;
        assert_eq!(r.news(2), None);
        if cleared {
            r.pc.coming.remove(1);
            assert_eq!(r.news(10), None);
        }
        r.pc.coming.remove(0);
        landed(&mut r, T0 - 5, "a.zip");
        assert!(matches!(r.news(3 * 60), Some(News::Notice(_, t)) if t.body.starts_with("a.zip has finished downloading. ")), "{cleared}");
    }
    // Unless it is all there was.
    let mut r = Run::new(Fake { coming: vec![half("a.zip.crdownload", 1, T0 - 5), half("b.zip.crdownload", 1, T0 - 4)], ..Default::default() });
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    r.pc.coming.clear();
    assert!(matches!(r.news(10), Some(News::Say(_, t)) if t.title == "Lens didn't shut down the PC"));
}

/// They started one more and went to bed. Steam begins the next game in its queue by itself.
#[test]
fn a_shutdown_waits_for_a_download_that_began_later() {
    let one = || Fake { coming: vec![half("a.iso.crdownload", 1, T0 - 5)], ..Default::default() };
    let grow = |r: &mut Run, looks: i64| {
        for _ in 0..looks {
            r.pc.coming.iter_mut().for_each(|c| c.size += 5);
            assert_eq!(r.news(2), None);
        }
    };
    let begins = |r: &mut Run, file: &str| r.pc.coming.push(half(file, 1, r.now + 1));
    let lands = |r: &mut Run, name: &str| {
        let c = r.pc.coming.remove(0);
        r.pc.landed.push((c.made, name.into()));
    };
    let mut r = Run::new(one());
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    grow(&mut r, 3);
    begins(&mut r, "b.mkv.crdownload");
    grow(&mut r, 1);
    assert_eq!(r.items[0].what.label(), "2 downloads");
    lands(&mut r, "a.iso");
    grow(&mut r, 60);
    lands(&mut r, "b.mkv");
    assert!(matches!(r.news(4), Some(News::Notice(_, t)) if t.body.starts_with("2 downloads are done. ")));
    // Another one begins while the notice is up.
    begins(&mut r, "c.zip.crdownload");
    let Some(News::Say(_, t)) = r.news(2) else { panic!("said, not done") };
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens is waiting for another download", "Lens will shut down the PC when c.zip has finished downloading."));
    grow(&mut r, 60);
    // They never asked about this one, so stopping it stops nothing.
    r.pc.coming.clear();
    assert!(matches!(r.news(4), Some(News::Notice(_, t)) if t.body.starts_with("2 downloads are done. ")));
    assert!(matches!(r.news(62), Some(News::Do(..))));
    // The next game in the queue.
    let mut r = Run::new(Fake { games: vec![cyberpunk()], whole: Some(false), ..Default::default() });
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    assert_eq!(r.news(60), None);
    (r.pc.games, r.pc.whole) = (Vec::new(), Some(true));
    assert!(matches!(r.news(2), Some(News::Notice(..))));
    (r.pc.games, r.pc.whole) = (vec![Game { id: "620".into(), name: "Portal 2".into(), ..Default::default() }], Some(false));
    assert!(matches!(r.news(2), Some(News::Say(_, t)) if t.body == "Lens will shut down the PC when Portal 2 has finished downloading."));
    assert_eq!(r.news(600), None);
    (r.pc.games, r.pc.whole) = (Vec::new(), Some(true));
    assert!(matches!(r.news(2), Some(News::Notice(_, t)) if t.body.starts_with("2 downloads are done. ")));
    // Being told is about the ones that were running.
    let mut r = Run::new(one());
    r.ask(json!({ "what": "download" })).unwrap();
    grow(&mut r, 3);
    begins(&mut r, "b.mkv.crdownload");
    grow(&mut r, 3);
    lands(&mut r, "a.iso");
    assert_eq!(r.title(4), "a.iso has finished downloading");
}

/// One begun later is waited for too. How that one goes changes nothing for the one they asked about.
#[test]
fn a_later_download_takes_no_shutdown_away() {
    let grow = |r: &mut Run, file: &str, looks: i64| {
        for _ in 0..looks {
            r.pc.coming.iter_mut().filter(|c| c.file.starts_with(file)).for_each(|c| c.size += 5);
            assert_eq!(r.news(2), None);
        }
    };
    let begins = |r: &mut Run, file: &str| r.pc.coming.push(half(file, 1, r.now + 1));
    let lands = |r: &mut Run, file: &str, name: &str| {
        let i = r.pc.coming.iter().position(|c| c.file == file).unwrap();
        let c = r.pc.coming.remove(i);
        r.pc.landed.push((c.made, name.into()));
    };
    let gone = |r: &mut Run, file: &str| r.pc.coming.retain(|c| c.file != file);
    let asked = |file: &str| {
        let mut r = Run::new(Fake { coming: vec![half(file, 1, T0 - 5)], ..Default::default() });
        r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
        r
    };
    let notice = |r: &mut Run, secs: i64, first: &str| {
        let n = r.news(secs);
        assert!(matches!(&n, Some(News::Notice(_, t)) if t.body.starts_with(first)), "{first}: {n:?}");
    };
    // It is done first, and then the one they asked about stands still for three minutes.
    let mut r = asked("a.iso.crdownload");
    grow(&mut r, "a.iso", 3);
    begins(&mut r, "b.mkv.crdownload");
    grow(&mut r, "", 3);
    lands(&mut r, "b.mkv.crdownload", "b.mkv");
    grow(&mut r, "a.iso", 3);
    assert_eq!(r.news(3 * 60), None);
    grow(&mut r, "a.iso", 3);
    lands(&mut r, "a.iso.crdownload", "a.iso");
    notice(&mut r, 4, "a.iso has finished downloading. ");
    // It is paused, or waits for somebody to press Keep.
    let mut r = asked("a.iso.crdownload");
    begins(&mut r, "b.mkv.crdownload");
    grow(&mut r, "", 3);
    grow(&mut r, "a.iso", 90);
    lands(&mut r, "a.iso.crdownload", "a.iso");
    notice(&mut r, 4, "a.iso has finished downloading. ");
    // It goes on again while the notice is up, or while a game in front holds the notice back.
    for cover in [None, Some(Cover::Game)] {
        let mut r = asked("a.iso.crdownload");
        begins(&mut r, "b.mkv.crdownload");
        grow(&mut r, "", 3);
        grow(&mut r, "a.iso", 90);
        r.pc.cover = cover;
        lands(&mut r, "a.iso.crdownload", "a.iso");
        if cover.is_none() {
            notice(&mut r, 4, "a.iso has finished downloading. ");
            r.pc.coming[0].size += 5;
            assert!(matches!(r.news(2), Some(News::Say(_, t)) if t.title == "Lens is waiting for another download" && t.body == "Lens will shut down the PC when b.mkv has finished downloading."));
        }
        assert_eq!(r.news(10), None);
        grow(&mut r, "b.mkv", 60);
        r.pc.cover = None;
        grow(&mut r, "b.mkv", 60);
        lands(&mut r, "b.mkv.crdownload", "b.mkv");
        notice(&mut r, 4, "2 downloads are done. ");
    }
    // It is another game, and ready first.
    let mut r = asked("a.iso.crdownload");
    grow(&mut r, "a.iso", 3);
    (r.pc.games, r.pc.whole) = (vec![cyberpunk()], Some(false));
    grow(&mut r, "a.iso", 3);
    (r.pc.games, r.pc.whole) = (Vec::new(), Some(true));
    grow(&mut r, "a.iso", 3);
    assert_eq!(r.news(3 * 60), None);
    grow(&mut r, "a.iso", 1);
    lands(&mut r, "a.iso.crdownload", "a.iso");
    notice(&mut r, 4, "a.iso has finished downloading. ");
    // What they asked about never moved: it is an old one, and the later one is meant.
    let mut r = asked("old.iso.crdownload");
    assert_eq!(r.news(60), None);
    begins(&mut r, "b.mkv.crdownload");
    grow(&mut r, "b.mkv", 3);
    lands(&mut r, "b.mkv.crdownload", "b.mkv");
    notice(&mut r, 4, "b.mkv has finished downloading. ");
    // They began it anew and then gave it up: no other file, whenever it comes, is what they meant.
    let mut r = asked("a.iso.crdownload");
    begins(&mut r, "a (1).iso.crdownload");
    grow(&mut r, "a (1)", 3);
    gone(&mut r, "a.iso.crdownload");
    grow(&mut r, "a (1)", 10);
    gone(&mut r, "a (1).iso.crdownload");
    assert!(matches!(r.news(10), Some(News::Say(_, t)) if t.title == "Lens didn't shut down the PC"));
    assert!(r.items.is_empty());
    // yt-dlp writes a repaired copy over the video it saved. That is one video.
    let mut r = asked("Clip [a].mp4.part");
    grow(&mut r, "Clip", 3);
    begins(&mut r, "Clip [a].temp.mp4");
    lands(&mut r, "Clip [a].mp4.part", "Clip [a].mp4");
    grow(&mut r, "Clip", 3);
    lands(&mut r, "Clip [a].temp.mp4", "Clip [a].mp4");
    notice(&mut r, 4, "Clip [a].mp4 has finished downloading. ");
}

/// They cancelled one of two and went to bed, with Lens still saying that it would shut down the PC.
#[test]
fn what_cant_follow_any_more_is_said_at_once() {
    let two = || Fake { coming: vec![half("a.zip.crdownload", 1, T0 - 5), half("b.zip.crdownload", 1, T0 - 4)], ..Default::default() };
    let grow = |r: &mut Run| r.pc.coming.iter_mut().for_each(|c| c.size += 5);
    let mut r = Run::new(two());
    r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap();
    grow(&mut r);
    assert_eq!(r.news(2), None);
    r.pc.coming.remove(0);
    let said = (0..5).find_map(|_| {
        grow(&mut r);
        r.news(2)
    });
    let Some(News::Say(_, t)) = said else { panic!("{said:?}") };
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens won't shut down the PC", "A download was stopped. b.zip is still coming in. Ask again to wait for it."));
    assert!(r.items.is_empty());
    // Asked again, it waits for the one that is left.
    assert_eq!(r.put_off(json!({ "what": "download" }), power_call("shutdown")).unwrap(), "Lens will shut down the PC when b.zip has finished downloading. There is a minute's notice first.");
    // With nothing to follow, all of it is told at the end, as before.
    let mut r = Run::new(two());
    r.ask(json!({ "what": "download" })).unwrap();
    grow(&mut r);
    assert_eq!(r.news(2), None);
    r.pc.coming.remove(0);
    for _ in 0..30 {
        grow(&mut r);
        assert_eq!(r.news(2), None);
    }
    r.pc.coming.clear();
    r.pc.landed.push((T0 - 4, "b.zip".into()));
    assert_eq!(r.title(4), "b.zip is done, 1 was stopped");
}

/// Its name has what yt-dlp puts into the name of a piece.
#[test]
fn a_browsers_file_can_be_called_like_a_piece_of_a_video() {
    let mut r = Run::new(Fake { coming: vec![half("monaco.f1.mp4.crdownload", 10, T0)], ..Default::default() });
    r.ask(json!({ "what": "download" })).unwrap();
    r.pc.coming = vec![half("monaco.f1.mp4", 90, T0)];
    r.pc.landed.push((T0, "monaco.f1.mp4".into()));
    assert_eq!(r.title(4), "monaco.f1.mp4 has finished downloading");
}

#[test]
fn the_minute_begins_when_a_game_or_a_film_is_over() {
    let mut r = Run::new(Fake { copying: true, cover: Some(Cover::Game), ..Default::default() });
    r.put_off(json!({ "what": "copy" }), power_call("shutdown")).unwrap();
    r.pc.copying = false;
    r.pc.still = 3 * 3_600_000;
    assert_eq!(r.news(3_600), None, "a gamepad doesn't count as the keyboard");
    r.pc.cover = None;
    assert!(matches!(r.news(2), Some(News::Notice(..))));
    assert!(matches!(r.news(60), Some(News::Do(..))));
    // They fell asleep in front of it.
    let mut r = Run::new(Fake { copying: true, cover: Some(Cover::Film), ..Default::default() });
    r.put_off(json!({ "what": "copy" }), power_call("sleep")).unwrap();
    r.pc.copying = false;
    r.pc.still = FILM_MS - 1;
    assert_eq!(r.news(60), None);
    r.pc.still = FILM_MS;
    assert!(matches!(r.news(2), Some(News::Notice(..))));
}

#[test]
fn it_never_comes_late() {
    let at = |secs: i64| json!({ "what": "in", "secs": secs });
    // The PC was asleep when the time came.
    let mut r = Run::new(Fake::default());
    r.put_off(at(3_600), power_call("shutdown")).unwrap();
    let Some(News::Say(_, t)) = r.look(8 * 3_600_000) else { panic!("said, not done") };
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens didn't shut down the PC", "The PC was asleep, or Lens wasn't running, at 9:00 am."));
    assert!(r.items.is_empty());
    // It went to sleep with the notice up.
    r.put_off(at(60), power_call("restart")).unwrap();
    assert!(matches!(r.news(60), Some(News::Notice(..))));
    assert!(matches!(r.look(40_000), Some(News::Say(_, t)) if t.title == "Lens didn't restart the PC"));
    assert!(r.items.is_empty());
    // A few minutes late is still in time.
    r.put_off(at(60), json!([{ "tool": "control_music", "args": { "do": "pause" } }])).unwrap();
    assert!(matches!(r.look(4 * 60_000), Some(News::Do(..))));
}

#[test]
fn at_a_time_of_day() {
    // T0 is 8:00 in the morning.
    let mut r = Run::new(Fake::default());
    let sleep = || power_call("sleep");
    let mut said = |when: Value| r.put_off(when, sleep()).map(|l| l.replace(" There is a minute's notice first.", ""));
    assert_eq!(said(json!({ "what": "in", "secs": 1_200 })).unwrap(), "Lens will put the PC to sleep at 8:20 am.");
    assert_eq!(said(json!({ "what": "at", "hour": 11, "minute": 0, "either": true })).unwrap(), "Lens will put the PC to sleep at 11:00 am.");
    assert_eq!(said(json!({ "what": "at", "hour": 7, "minute": 30, "either": true })).unwrap(), "Lens will put the PC to sleep at 7:30 pm.");
    assert_eq!(said(json!({ "what": "at", "hour": 7, "minute": 30, "either": false })).unwrap(), "Lens will put the PC to sleep at 7:30 am tomorrow.");
    assert_eq!(said(json!({ "what": "at", "hour": 9, "minute": 0, "either": false, "day": "tomorrow" })).unwrap(), "Lens will put the PC to sleep at 9:00 am tomorrow.");
    assert_eq!(said(json!({ "what": "at", "hour": 6, "minute": 0, "either": false, "day": "today" })).unwrap_err(), "6:00 am has gone by today.");
    assert!(matches!(r.news(20 * 60), Some(News::Notice(_, t)) if t.title == "Going to sleep in a minute" && t.body == "Press Stop to keep the PC on."));
    // Being told at a time is an alarm.
    assert!(validate(json!({ "what": "in", "secs": 5 }).as_object().unwrap()).is_err());
}

#[test]
fn they_leave_and_come_back() {
    let mut r = Run::new(Fake::default());
    assert_eq!(r.ask(json!({ "what": "away" })).unwrap(), "Lens will tell you when nobody has touched this PC for 5 minutes.");
    // Asked aloud, a good while after the last touch: they are there.
    r.pc.still = AWAY_MS;
    assert_eq!(r.wait(200), None);
    r.pc.cover = Some(Cover::Film);
    assert_eq!(r.wait(200), None, "a film is watched without touching anything");
    r.pc.cover = None;
    assert_eq!(r.title(2), "You stepped away");
    assert_eq!(r.ask(json!({ "what": "back", "label": "to call my mum" })).unwrap(), "Lens will remind you to call your mum when you're back.");
    // They were there all along, and then away for five minutes.
    r.pc.still = 0;
    assert_eq!(r.wait(600), None);
    r.pc.still = BACK_MS;
    assert_eq!(r.wait(120), None);
    r.pc.still = 1_000;
    let t = r.wait(2).unwrap();
    assert!(t.title == "Call my mum" && t.body.starts_with("Welcome back. You asked "), "{t:?}");
    // The PC went to sleep meanwhile: nobody was there.
    r.ask(json!({ "what": "back" })).unwrap();
    r.pc.still = 0;
    assert_eq!(r.look(3_600_000), None);
    assert_eq!(r.title(2), "Welcome back");
}

#[test]
fn the_list_says_what_follows_and_lets_go_of_it() {
    let mut r = Run::new(Fake { copying: true, ..Default::default() });
    r.put_off(json!({ "what": "copy" }), power_call("shutdown")).unwrap();
    r.put_off(json!({ "what": "in", "secs": 600 }), json!([{ "tool": "control_music", "args": { "do": "pause" } }, { "tool": "close_app", "args": { "name": "spotify" } }])).unwrap();
    r.ask(json!({ "what": "back", "label": "that it is my turn" })).unwrap();
    r.ask(json!({ "what": "download" })).unwrap();
    let mut w = Waits { items: r.items.clone(), ..Default::default() };
    assert_eq!(
        w.words(),
        "Lens is waiting for the next download. Lens will shut down the PC when Windows is done with your files. Lens will pause what's playing, then close Spotify, at 8:10 am. Lens will remind you that it is your turn when you're back."
    );
    // "Stop" is about a notice only while one is up.
    assert_eq!((w.stop_words(), w.meant(NOTICE)), (None, vec![]));
    let mut soon = w.clone();
    soon.items[0].due = Some(Due { what: String::new(), at: None });
    assert_eq!(soon.stop_words(), None);
    soon.items[0].due = Some(Due { what: String::new(), at: Some(T0) });
    assert_eq!((soon.stop_words().as_deref(), soon.meant(NOTICE)), (Some("Don't shut down the PC"), vec![1]));
    assert_eq!(soon.stop(NOTICE), "Lens won't shut down the PC when Windows is done with your files.");
    assert_eq!(soon.items.len(), 3);
    assert_eq!(w.meant("shutdown"), vec![1]);
    assert_eq!(w.meant("spotify"), vec![2]);
    assert_eq!(w.stop("the shutdown"), "Lens won't shut down the PC when Windows is done with your files.");
    assert_eq!(w.stop("shutdown").split(". ").next(), Some("Lens isn't waiting for that"));
    assert_eq!(w.stop(""), "Lens has stopped waiting for you to come back and the next download. Lens won't pause what's playing, then close Spotify, at 8:10 am.");
    assert_eq!(w.stop(""), "Lens isn't waiting for anything.");
}

#[test]
fn being_told_is_part_of_what_follows() {
    let mut w = Waits::default();
    let dark = vec![then::Call { tool: "set_color_mode".into(), args: json!({ "mode": "dark" }) }];
    let one = w.add(Wait::new(For::Copy { gone: 0 }, 5)).unwrap();
    // "And then turn on dark mode": it tells as well, so one is enough.
    assert_eq!(w.add(Wait { then: dark.clone(), ..Wait::new(For::Copy { gone: 0 }, 9) }).unwrap(), one);
    assert_eq!(w.items.len(), 1);
    // Something else after the same thing is another.
    let shutdown = vec![then::Call { tool: "power".into(), args: json!({ "do": "shutdown" }) }];
    assert_ne!(w.add(Wait { then: shutdown, ..Wait::new(For::Copy { gone: 0 }, 9) }).unwrap(), one);
    assert_ne!(w.add(Wait { remind: "to call mum".into(), ..Wait::new(For::Copy { gone: 0 }, 9) }).unwrap(), one);
    assert_eq!(w.items.len(), 3);
}

#[test]
fn half_files_and_their_names() {
    for (file, whole) in [
        ("blender-5.0.msi.crdownload", Some("blender-5.0.msi")),
        ("Unconfirmed 5821.crdownload", None),
        ("setup.k3Jd9x-Q.exe.part", Some("setup.exe")),
        ("notes.pdf.part", Some("notes.pdf")),
        ("film.2026.1080p.mkv.part", Some("film.2026.1080p.mkv")),
        ("photo.jpg.opdownload", Some("photo.jpg")),
        ("9f3c.crdownload", None),
        // yt-dlp's pieces of one video, and a video it gets whole.
        ("Clip [a.b].f137.mp4.part", Some("Clip [a.b]")),
        ("Clip [a.b].f251-drc.webm", Some("Clip [a.b]")),
        ("Clip [a.b].fhls-audio-128000-Audio.mp4.part", Some("Clip [a.b]")),
        ("Show [m1].fmf_akamai-video=5070016.mp4.part", Some("Show [m1]")),
        ("Un film [105].fVOF-2204.mp4", Some("Un film [105]")),
        ("Cats [1abc].ffallback.mp4", Some("Cats [1abc]")),
        ("Bird's Opening 1.f4 explained [abc].mp4.part", Some("Bird's Opening 1.f4 explained [abc].mp4")),
        ("Clip [a.b].temp.mp4", Some("Clip [a.b]")),
        ("Clip [a.b].mp4.part", Some("Clip [a.b].mp4")),
    ] {
        assert!(is_half(file), "{file}");
        assert_eq!(whole_name(file).as_deref(), whole, "{file}");
    }
    for file in [
        "tool.zip", "part", ".part", "a.partner", "crdownload", "Clip.mp4", "my.final.mp4", "llama.f16.gguf", "Clip.mp4.part-Frag12", "Clip.mp4.part-Frag12.part", "Clip.mp4.ytdl",
        "Bird's Opening 1.f4 explained [abc].mp4", "Un film [2010].fr.mkv",
        // What Lens Browser calls a program saved with "Save link as" (commands/browser_menu.rs).
        "setup.exe.download",
    ] {
        assert!(!is_half(file), "{file}");
    }
}

#[test]
fn how_long_ago() {
    let min = 60_000;
    for (ms, said) in [
        (5_000, "a moment ago"),
        (45_000, "a minute ago"),
        (12 * min, "12 minutes ago"),
        (89 * min, "89 minutes ago"),
        (95 * min, "2 hours ago"),
        (5 * 60 * min, "5 hours ago"),
        (25 * 60 * min, "a day ago"),
        (3 * 1440 * min, "3 days ago"),
    ] {
        assert_eq!(ago(ms), said);
    }
}

#[test]
fn a_call_is_checked() {
    let v = |j: Value| validate(j.as_object().unwrap());
    assert_eq!(v(json!({ "what": "closes", "name": "blender", "extra": 1 })).unwrap(), json!({ "what": "closes", "name": "blender" }));
    assert_eq!(v(json!({ "what": "battery", "level": 80, "way": "up" })).unwrap(), json!({ "what": "battery", "level": 80, "way": "up" }));
    for bad in [json!({}), json!({ "what": "explodes" }), json!({ "what": "closes" }), json!({ "what": "battery" }), json!({ "what": "battery", "level": 0 }), json!({ "what": "battery", "level": 101 }), json!({ "what": "says", "words": " " })] {
        assert!(v(bad.clone()).is_err(), "{bad}");
    }
    assert_eq!(describe(&json!({ "what": "closes", "name": "file explorer" })), "Tell you when File Explorer closes");
    assert_eq!(describe(&json!({ "what": "done", "name": "focused" })), "Tell you when this app is done");
    // Everything it can wait for has words for the card and for the row in search.
    for what in WHAT {
        assert!(describe(&json!({ "what": what, "name": "x", "level": 5, "words": "y" })).len() > "Tell you when ".len(), "{what}");
    }
}

mod files {
    use super::super::pc::*;
    use super::*;

    fn folder(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("lens-tellme-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn a_half_file_turns_into_a_whole_one() {
        let d = folder("downloads");
        std::fs::write(d.join("desktop.ini"), "x").unwrap();
        std::fs::write(d.join("tool.zip.crdownload"), "12345").unwrap();
        let coming = coming_in(&d);
        assert_eq!(coming.len(), 1);
        assert_eq!((coming[0].file.as_str(), coming[0].size), ("tool.zip.crdownload", 5));
        assert_eq!(landed_in(&d, &coming[0]), None);
        std::fs::rename(d.join("tool.zip.crdownload"), d.join("tool.zip")).unwrap();
        assert_eq!(landed_in(&d, &coming[0]).as_deref(), Some("tool.zip"));
        assert!(coming_in(&d).is_empty());
        // One whose name said nothing is known by when it was made.
        let unnamed = Coming { file: "Unconfirmed 12.crdownload".into(), ..coming[0].clone() };
        assert_eq!(landed_in(&d, &unnamed).as_deref(), Some("tool.zip"));
        assert_eq!(landed_in(&d, &Coming { made: 1, ..unnamed }), None);
        // Come between two looks, or filled under its last name: it counts once it has stopped growing.
        let mut was = None;
        let mut arrived = |since: i64| arrived_in(&d, since, &mut was);
        assert_eq!(arrived(coming[0].made - 1), None);
        std::fs::write(d.join("tool.zip"), "123456789").unwrap();
        assert_eq!(arrived(coming[0].made - 1), None);
        assert_eq!(arrived(coming[0].made - 1).as_deref(), Some("tool.zip"));
        assert_eq!(arrived(coming[0].made + 1), None);
        // Firefox keeps the name with an empty file.
        std::fs::write(d.join("later.exe"), "").unwrap();
        assert_eq!(landed_in(&d, &Coming { file: "later.exe.part".into(), size: 1, made: 2 }), None);
        let _ = std::fs::remove_dir_all(&d);
    }

    /// Lens Browser's "Download video", from the first bit to the last.
    #[test]
    fn the_pieces_of_a_video_are_one_download() {
        let d = folder("video");
        let write = |file: &str, bytes: usize| std::fs::write(d.join(file), vec![b'x'; bytes]).unwrap();
        let sizes = || coming_in(&d).iter().map(|c| c.size).collect::<Vec<_>>();
        write("Clip [a].f137.mp4.part", 10);
        write("Clip [a].f137.mp4.part-Frag3.part", 4);
        write("Clip [a].f137.mp4.ytdl", 2);
        let first = coming_in(&d).remove(0);
        assert_eq!((sizes(), whole_name(&first.file).as_deref()), (vec![10], Some("Clip [a]")));
        let mut was = None;
        assert!((0..2).all(|_| arrived_in(&d, 0, &mut was).is_none()), "none of it is a finished file");
        // The picture is here, and its sound is not.
        std::fs::remove_file(d.join("Clip [a].f137.mp4.part-Frag3.part")).unwrap();
        std::fs::rename(d.join("Clip [a].f137.mp4.part"), d.join("Clip [a].f137.mp4")).unwrap();
        assert_eq!((sizes(), landed_in(&d, &first)), (vec![10], None));
        write("Clip [a].f251.webm.part", 5);
        let both = coming_in(&d);
        assert_eq!((both.len(), both[0].size, both[0].made), (1, 15, first.made));
        // One is made of the two, and then they go.
        std::fs::rename(d.join("Clip [a].f251.webm.part"), d.join("Clip [a].f251.webm")).unwrap();
        write("Clip [a].temp.mp4", 14);
        assert_eq!((sizes(), landed_in(&d, &first)), (vec![29], None));
        std::fs::rename(d.join("Clip [a].temp.mp4"), d.join("Clip [a].mp4")).unwrap();
        std::fs::remove_file(d.join("Clip [a].f137.mp4")).unwrap();
        std::fs::remove_file(d.join("Clip [a].f251.webm")).unwrap();
        write("Clip [a].jpg", 3);
        assert!(sizes().is_empty());
        assert_eq!(landed_in(&d, &first).as_deref(), Some("Clip [a].mp4"));
        // A title can begin with a ~, as Windows' own scrap does.
        write("~ Clip [a].mp4", 3);
        assert_eq!(landed_in(&d, &Coming { file: "~ Clip [a].f137.mp4".into(), ..first }).as_deref(), Some("~ Clip [a].mp4"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn the_older_file_it_was_to_replace_isnt_the_finished_one() {
        let d = folder("replace");
        std::fs::write(d.join("film.mkv"), "last year's").unwrap();
        let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() as i64;
        let later = |ms: i64| Coming { file: "film.mkv.crdownload".into(), size: 5, made: now + ms };
        assert_eq!(landed_in(&d, &later(3_600_000)), None);
        // Firefox makes an empty file of that name a moment before.
        assert_eq!(landed_in(&d, &later(2_000)).as_deref(), Some("film.mkv"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn steams_own_files_say_which_games_are_coming() {
        let d = folder("steam");
        let apps = d.join("steamapps");
        std::fs::create_dir_all(apps.join("downloading").join("1091500")).unwrap();
        std::fs::create_dir_all(apps.join("downloading").join("state_1091500")).unwrap();
        let acf = |flags: u32| format!("\"AppState\"\n{{\n\t\"appid\"\t\t\"1091500\"\n\t\"name\"\t\t\"Cyberpunk 2077\"\n\t\"StateFlags\"\t\t\"{flags}\"\n}}\n");
        std::fs::write(apps.join("appmanifest_1091500.acf"), acf(1026)).unwrap();
        let libs = vec![d.clone()];
        assert_eq!(games_in(&libs), vec![cyberpunk()]);
        assert_eq!(ready_in(&libs, "1091500"), Some(false));
        std::fs::write(apps.join("appmanifest_1091500.acf"), acf(4)).unwrap();
        assert!(games_in(&libs).is_empty(), "a folder left behind isn't a download");
        assert_eq!(ready_in(&libs, "1091500"), Some(true));
        assert_eq!(ready_in(&libs, "7"), None);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn work_counts_what_an_app_started_and_not_what_was_there_before() {
        let was = std::collections::HashMap::from([((1, 10), 100), ((2, 20), 50)]);
        let now = std::collections::HashMap::from([
            ((1, 10), 160),
            // Began since the last look: all of it counts.
            ((3, 1_005), 40),
            // Began long ago and only now belongs here (its id was given out again): from now on.
            ((4, 500), 9_000),
        ]);
        assert_eq!(between(&was, &now, 1_000), 100);
    }
}

/// Something without a card, to do at a time.
fn dark() -> Value {
    json!([{ "tool": "set_color_mode", "args": { "mode": "dark" } }])
}

#[test]
fn a_reminder_comes_again_and_again() {
    let hour = 3600;
    let mut r = Run::new(Fake::default());
    assert_eq!(r.ask(json!({ "what": "every", "secs": hour, "label": "to stretch my legs" })).unwrap(), "Lens will remind you to stretch your legs every hour.");
    assert_eq!(r.wait(hour - 10), None);
    let t = r.wait(20).unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Time to stretch your legs", "You asked for this every hour."));
    assert_eq!(r.items.len(), 1, "and the next one comes");
    assert_eq!(r.wait(hour - 10), None);
    assert_eq!(r.title(20), "Time to stretch your legs");
    // Five minutes away are the break it was for: the hour starts when they are back.
    r.wait(hour - 60);
    r.pc.still = AWAY_MS;
    assert_eq!(r.wait(20 * 60), None);
    r.pc.still = 0;
    assert_eq!(r.wait(hour - 10), None);
    assert_eq!(r.title(20), "Time to stretch your legs");
    // Not over a game, and once when it is over, however long it took.
    r.pc.cover = Some(Cover::Game);
    assert_eq!(r.wait(3 * hour), None);
    r.pc.cover = None;
    assert_eq!(r.title(4), "Time to stretch your legs");
    assert_eq!(r.wait(60), None);
    // Nor over a film that nobody touches the PC during.
    (r.pc.cover, r.pc.still) = (Some(Cover::Film), FILM_MS * 2);
    assert_eq!(r.wait(2 * hour), None);
    // After a night asleep it starts afresh.
    (r.pc.cover, r.pc.still) = (None, 0);
    assert_eq!(r.look(8 * 3_600_000), None);
    assert_eq!(r.wait(hour - 10), None);
    assert_eq!(r.title(20), "Time to stretch your legs");
}

#[test]
fn how_often_and_of_what() {
    let ask = |args: Value| validate(args.as_object().unwrap());
    assert!(ask(json!({ "what": "every", "secs": 60, "label": "to blink" })).is_err());
    assert!(ask(json!({ "what": "every", "secs": 90_000, "label": "to blink" })).is_err());
    assert_eq!(ask(json!({ "what": "every", "secs": 3600 })).unwrap_err(), "Say what to remind you of.");
    let words = |secs: i64| when_words(&json!({ "what": "every", "secs": secs }));
    assert_eq!([1200, 1800, 3600, 5400, 7200].map(words), ["every 20 minutes", "every half hour", "every hour", "every 90 minutes", "every 2 hours"]);
    let hourly = |label: &str| Wait { remind: label.into(), ..Wait::new(For::Every { every: 3_600_000, next: T0 }, T0) };
    let mut w = Waits::default();
    w.add(hourly("to stretch")).unwrap();
    w.add(hourly("about the oven")).unwrap();
    assert_eq!(w.words(), "Lens will remind you to stretch every hour. Lens will remind you about the oven every hour.");
    assert_eq!(w.clone().stop("reminders"), "Lens won't remind you to stretch any more. Lens won't remind you about the oven any more.");
    assert_eq!(w.stop("stretch"), "Lens won't remind you to stretch any more.");
    assert_eq!(w.items.len(), 1);
    let t = w.items[0].reminding(told("", "You asked for this every hour."));
    assert_eq!((t.title.as_str(), t.body.as_str()), ("The oven", "You asked for this every hour."));
}

#[test]
fn the_same_time_every_day() {
    // T0 is a Friday, 8 in the morning.
    assert_eq!((day_of(T0, 0) + 3).rem_euclid(7), 4);
    let mut r = Run::new(Fake::default());
    let at = |hour: i64, days: i64| json!({ "what": "at", "hour": hour, "minute": 0, "either": false, "days": days });
    assert_eq!(r.put_off(at(20, 127), dark()).unwrap(), "Lens will switch to dark mode at 8:00 pm every day.");
    r.now = T0 + 12 * 3_600_000 - 1_000;
    let Some(News::Do(w, t)) = r.look(2_000) else { panic!("at 8 in the evening") };
    assert_eq!((w.id, t.title.as_str(), t.body.as_str()), (1, "", "You asked for this every day."));
    assert_eq!(r.look(2_000), None, "once an evening");
    // The PC slept through the next one. Nobody hears of it, and the one after that comes.
    assert_eq!(r.look(25 * 3_600_000), None);
    assert_eq!(r.items.len(), 1);
    r.now = T0 + 60 * 3_600_000 - 1_000;
    assert!(matches!(r.look(2_000), Some(News::Do(..))));
    // On weekdays, a Friday's next is Monday.
    let For::Time { at: monday, .. } = (match begin(&at(7, 0x1F), &mut Fake::default(), T0).unwrap() {
        Begun::Waits(w) => w,
        b => panic!("{b:?}"),
    }) else {
        panic!()
    };
    assert_eq!(monday, T0 + 3 * DAY_MS - 3_600_000);
    // One yes isn't a yes for every evening to come.
    let shutdown = json!([{ "tool": "power", "args": { "do": "shutdown" } }]);
    assert!(r.put_off(at(23, 127), shutdown).unwrap_err().starts_with("Lens asks before it does that"));
}

#[test]
fn what_comes_again_outlasts_a_restart() {
    let mut w = Waits { session: "one".into(), looked: T0, ..Default::default() };
    w.add(Wait { remind: "to stretch".into(), ..Wait::new(For::Every { every: 3_600_000, next: T0 + 5 }, T0) }).unwrap();
    w.add(Wait { then: serde_json::from_value(dark()).unwrap(), ..Wait::new(For::Time { at: T0 + 9, shown: "at 8:00 pm every day".into(), days: 127, minute: 1200 }, T0) }).unwrap();
    assert_eq!(w.resume("two", T0 + 10 * 3_600_000), None);
    assert_eq!(w.items.len(), 2);
    assert_eq!(w.items[0].what, For::Every { every: 3_600_000, next: T0 + 11 * 3_600_000 });
    // One from a Lens that knew nothing of days reads as it was.
    let old: For = serde_json::from_value(json!({ "kind": "time", "at": 5, "shown": "at 8:00 pm" })).unwrap();
    assert_eq!(old, For::Time { at: 5, shown: "at 8:00 pm".into(), days: 0, minute: 0 });
}
