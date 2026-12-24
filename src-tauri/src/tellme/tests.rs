//! "Tell me when", with a stand-in for the PC and a clock.

use super::*;

/// A PC that is as the test says it is.
#[derive(Default)]
struct Fake {
    open: Vec<Open>,
    front: Option<Open>,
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
}

impl Pc for Fake {
    fn windows(&mut self) -> Vec<Open> {
        self.open.clone()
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
        match begin(&args, &mut self.pc, self.now)? {
            Begun::Already(line) => Ok(line),
            Begun::Waits(what) => {
                let line = what.promise(&mut self.pc);
                self.items.push(Wait { id: self.items.len() as u64 + 1, asked_at: self.now, aloud: false, what });
                Ok(line)
            }
        }
    }

    /// Looks for so many seconds, until there is something to say.
    fn wait(&mut self, secs: i64) -> Option<Told> {
        for _ in 0..secs / 2 {
            self.now += 2_000;
            if let Some((_, t)) = look(&mut self.items, &mut self.pc, self.now, 2_000).into_iter().next() {
                return Some(t);
            }
        }
        None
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

#[test]
fn a_game_is_ready_in_steam() {
    let mut r = Run::new(Fake { games: vec![Game { id: "1091500".into(), name: "Cyberpunk 2077".into() }], whole: Some(false), ..Default::default() });
    assert_eq!(r.ask(json!({ "what": "download" })).unwrap(), "Lens will tell you when Cyberpunk 2077 has finished downloading.");
    assert_eq!(r.wait(3_600), None);
    r.pc.whole = Some(true);
    let t = r.wait(2).unwrap();
    assert_eq!((t.title.as_str(), t.show), ("Cyberpunk 2077 is ready in Steam", None));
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
    let closes = |app: &str| For::Closes { app: app.into(), exe: format!("{app}.exe"), hwnd: None, gone: 0 };
    let one = w.add(closes("Blender"), false, 5).unwrap();
    w.add(For::Battery { at: 80, up: true }, false, 5).unwrap();
    w.add(For::Download { files: Vec::new(), games: Vec::new(), done: Vec::new(), ready: Vec::new(), stopped: 0, stalled: false, since: 5 }, false, 5).unwrap();
    assert_eq!(w.words(), "Lens is waiting for Blender to close, the battery to reach 80% and the next download.");
    // The same thing again is still one, from now on.
    assert_eq!(w.add(closes("Blender"), true, 9).unwrap(), one);
    assert_eq!((w.items.len(), w.items[0].asked_at, w.items[0].aloud), (3, 9, true));
    assert_eq!(w.meant("blender"), vec![one]);
    assert_eq!(w.meant("the download"), vec![3]);
    assert_eq!(w.meant("battery"), vec![2]);
    assert_eq!(w.meant("photoshop"), Vec::<u64>::new());
    assert_eq!(w.meant("everything").len(), 3);
    assert_eq!(w.meant("").len(), 3);
    for i in 0..MOST - 3 {
        w.add(closes(&format!("App{i}")), false, 1).unwrap();
    }
    assert!(w.add(closes("One more"), false, 1).unwrap_err().starts_with("Lens is waiting for 20 things already."));
}

#[test]
fn it_is_kept_through_a_restart_of_lens_and_ends_with_windows() {
    let mut w = Waits { session: "1".into(), ..Default::default() };
    w.add(For::Done { app: "Blender".into(), exe: "b.exe".into(), work: Work { busy_ms: 9, quiet_ms: 2, level: 0.5, most: 3.0 }, gone: 0 }, true, 5).unwrap();
    w.add(For::Says { app: "Edge".into(), hwnd: 4, words: "ready".into(), gone: false, held: 0 }, false, 5).unwrap();
    let mut back: Waits = serde_json::from_str(&serde_json::to_string(&w).unwrap()).unwrap();
    assert_eq!(back, w);
    assert_eq!(back.new_session("1"), None);
    assert_eq!(back.items.len(), 2);
    let t = back.new_session("2").unwrap();
    assert_eq!((t.title.as_str(), t.body.as_str()), ("Lens stopped waiting", "Windows was started again, so this is over: Blender to go quiet and \"ready\" in Edge."));
    assert!(back.items.is_empty());
    assert_eq!(back.new_session("3"), None, "nothing to say about an empty list");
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
    ] {
        assert!(is_half(file), "{file}");
        assert_eq!(whole_name(file).as_deref(), whole, "{file}");
    }
    for file in ["tool.zip", "part", ".part", "a.partner", "crdownload"] {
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
        assert_eq!(arrived_in(&d, coming[0].made - 1).as_deref(), Some("tool.zip"));
        assert_eq!(arrived_in(&d, coming[0].made + 1), None);
        // Firefox keeps the name with an empty file.
        std::fs::write(d.join("later.exe"), "").unwrap();
        assert_eq!(landed_in(&d, &Coming { file: "later.exe.part".into(), size: 1, made: 2 }), None);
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
        assert_eq!(games_in(&libs), vec![Game { id: "1091500".into(), name: "Cyberpunk 2077".into() }]);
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
