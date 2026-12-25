use super::*;
use std::collections::HashMap;

/// A window with things in it that a test moves about.
struct Desk {
    frame: Frame,
    hand: Hand,
    things: HashMap<&'static str, Thing>,
    /// The one that is looked at.
    on: &'static str,
    hidden: bool,
    looks: usize,
}

const FILE: Thing = Thing { rect: [100, 100, 40, 20], state: State { on: None, open: Some(false), selected: false, focused: false, text: 0 }, types: false };
const SAVE: Thing = Thing { rect: [100, 140, 200, 24], state: State { on: None, open: None, selected: false, focused: false, text: 0 }, types: false };

impl Desk {
    fn new() -> Desk {
        Desk { frame: Frame::Open([50, 50, 800, 600]), hand: Hand { x: 700, y: 500, over: true, ..Hand::default() }, things: HashMap::from([("File", FILE)]), on: "File", hidden: false, looks: 0 }
    }
    fn point(&mut self, name: &str) {
        let r = self.things[name].rect;
        (self.hand.x, self.hand.y) = (r[0] + r[2] / 2, r[1] + r[3] / 2);
    }
}

impl Eyes for Desk {
    fn window(&mut self) -> Frame {
        self.frame
    }
    fn hand(&mut self) -> Hand {
        let h = self.hand;
        (self.hand.up, self.hand.tapped, self.hand.enter) = (false, false, false);
        h
    }
    fn look(&mut self) -> Sight {
        self.looks += 1;
        match self.things.get(self.on) {
            Some(_) if self.hidden => Sight::Hidden,
            Some(t) => Sight::Here { rect: t.rect, state: t.state },
            None => Sight::Gone,
        }
    }
    fn turn_to(&mut self, name: &str) -> Option<Thing> {
        let (name, thing) = self.things.iter().find(|(n, _)| **n == name)?;
        self.on = name;
        Some(*thing)
    }
}

/// Goes on for `ms` and gives what it came to, with the time then.
fn run(s: &mut Showing, desk: &mut Desk, from: u64, ms: u64) -> (Tick, u64) {
    let mut last = (Tick::default(), from);
    for i in 0..=ms / 40 {
        let now = from + i * 40;
        last = (s.tick(now, desk), now);
        if last.0.end.is_some() || last.0.turned.is_some() {
            break;
        }
    }
    last
}

fn one() -> Showing {
    Showing::new(FILE, vec!["File".into()], false, 0, 60_000)
}

#[test]
fn it_stays_round_the_thing_until_that_is_pressed() {
    let (mut s, mut d) = (one(), Desk::new());
    let (t, now) = run(&mut s, &mut d, 0, 5_000);
    assert_eq!(t, Tick { ring: Some(FILE.rect), turned: None, end: None });
    assert!((18..=30).contains(&d.looks), "{} looks in 5 s", d.looks);
    // A click somewhere else is nothing.
    d.hand.down = true;
    assert_eq!(s.tick(now + 40, &mut d).end, None);
    d.hand.down = false;
    assert_eq!(s.tick(now + 80, &mut d).end, None);
    d.point("File");
    d.hand.down = true;
    assert_eq!(s.tick(now + 120, &mut d).ring, Some(FILE.rect), "down on it, and still there");
    d.hand.down = false;
    assert_eq!(s.tick(now + 160, &mut d), Tick { ring: None, turned: None, end: Some(End::Used) });
}

#[test]
fn a_click_on_what_covers_it_is_no_press() {
    let (mut s, mut d) = (one(), Desk::new());
    d.point("File");
    (d.hand.over, d.hand.down) = (false, true);
    s.tick(40, &mut d);
    d.hand.down = false;
    assert_eq!(s.tick(80, &mut d).end, None);
}

#[test]
fn it_goes_along_with_its_window_and_waits_while_that_moves() {
    let (mut s, mut d) = (one(), Desk::new());
    run(&mut s, &mut d, 0, 400);
    d.frame = Frame::Open([150, 80, 800, 600]);
    assert_eq!(s.tick(480, &mut d).ring, None, "not on its way");
    d.frame = Frame::Open([250, 90, 800, 600]);
    d.things.insert("File", Thing { rect: [300, 140, 40, 20], ..FILE });
    assert_eq!(s.tick(520, &mut d).ring, None);
    let (t, now) = run(&mut s, &mut d, 560, 200);
    assert_eq!(t.ring, Some([300, 140, 40, 20]));
    // Its app scrolls it away and back.
    d.hidden = true;
    assert_eq!(run(&mut s, &mut d, now, 400).0, Tick::default());
    d.hidden = false;
    assert_eq!(run(&mut s, &mut d, now + 440, 400).0.ring, Some([300, 140, 40, 20]));
}

#[test]
fn a_minimised_window_keeps_its_ring_for_later_and_a_closed_one_ends_it() {
    let (mut s, mut d) = (one(), Desk::new());
    run(&mut s, &mut d, 0, 400);
    d.frame = Frame::Minimised;
    assert_eq!(run(&mut s, &mut d, 440, 2_000).0, Tick::default());
    d.frame = Frame::Open([50, 50, 800, 600]);
    assert_eq!(run(&mut s, &mut d, 2_480, 400).0.ring, Some(FILE.rect));
    d.frame = Frame::Closed;
    assert_eq!(s.tick(2_920, &mut d).end, Some(End::Closed));
    // Pressed, and the window went with it: a dialog's OK.
    let (mut s, mut d) = (one(), Desk::new());
    d.hand.enter = true;
    s.tick(0, &mut d);
    d.frame = Frame::Closed;
    assert_eq!(s.tick(300, &mut d).end, Some(End::Used));
}

fn two() -> Showing {
    Showing::new(FILE, vec!["File".into(), "Save".into()], false, 0, 60_000)
}

fn press(s: &mut Showing, d: &mut Desk, name: &str, now: u64) -> Tick {
    d.point(name);
    d.hand.down = true;
    s.tick(now, d);
    d.hand.down = false;
    s.tick(now + 40, d)
}

/// Down and up between two looks: a touchpad does that, and a quick finger.
fn tap(s: &mut Showing, d: &mut Desk, name: &str, now: u64) -> Tick {
    d.point(name);
    (d.hand.up, d.hand.tapped) = (true, true);
    s.tick(now, d)
}

#[test]
fn a_quick_click_on_a_line_in_a_menu_is_no_menu_that_closed_again() {
    let there = || {
        let (mut s, mut d) = (two(), Desk::new());
        assert_eq!(tap(&mut s, &mut d, "File", 100), Tick::default(), "waits for the menu");
        d.things.insert("Save", SAVE);
        let (t, now) = run(&mut s, &mut d, 140, 1_000);
        assert_eq!((t.ring, t.turned), (Some(SAVE.rect), Some(1)));
        (s, d, now + 40)
    };
    // By the next look the menu is closed, and there is their app behind it.
    let (mut s, mut d, now) = there();
    d.point("Save");
    (d.hand.up, d.hand.tapped) = (true, true);
    d.things.remove("Save");
    assert_eq!(s.tick(now, &mut d).end, Some(End::Used));
    // A long menu goes past its window, and then something else is behind it.
    let (mut s, mut d, now) = there();
    d.point("Save");
    (d.hand.up, d.hand.tapped, d.hand.over) = (true, true, false);
    d.things.remove("Save");
    assert_eq!(run(&mut s, &mut d, now, 1_000).0.end, Some(End::Used));
    // Held on "File" and let go on "Save".
    let (mut s, mut d, now) = there();
    d.point("Save");
    (d.hand.up, d.hand.over) = (true, false);
    d.things.remove("Save");
    assert_eq!(run(&mut s, &mut d, now, 1_000).0.end, Some(End::Used));
    // A click somewhere else closes the menu too, and that is another matter.
    let (mut s, mut d, now) = there();
    (d.hand.x, d.hand.y, d.hand.up, d.hand.tapped) = (600, 500, true, true);
    d.things.remove("Save");
    assert_eq!(run(&mut s, &mut d, now, 2_000).0.turned, Some(0), "from the beginning");
}

#[test]
fn a_click_that_takes_the_window_away_was_the_one() {
    for (frame, end) in [(Frame::Closed, End::Used), (Frame::Minimised, End::Used)] {
        let (mut s, mut d) = (one(), Desk::new());
        run(&mut s, &mut d, 0, 400);
        d.frame = frame;
        assert_eq!(tap(&mut s, &mut d, "File", 440).end, Some(end));
        // Closed or minimised in some other way, it wasn't.
        let (mut s, mut d) = (one(), Desk::new());
        run(&mut s, &mut d, 0, 400);
        d.frame = frame;
        (d.hand.up, d.hand.tapped) = (true, true);
        assert_eq!(s.tick(440, &mut d).end, (frame == Frame::Closed).then_some(End::Closed));
    }
    // Only pointed out, it is over with that.
    let (mut s, mut d) = (Showing::glance(FILE.rect, false, 0, 5_000), Desk::new());
    assert_eq!(tap(&mut s, &mut d, "File", 40).end, Some(End::Seen));
}

#[test]
fn it_goes_on_to_what_the_menu_holds() {
    let (mut s, mut d) = (two(), Desk::new());
    assert_eq!((s.name(), s.opened()), (Some("File"), Some("File")));
    assert_eq!(press(&mut s, &mut d, "File", 100), Tick::default(), "waits for the menu");
    // The menu takes a moment.
    assert_eq!(run(&mut s, &mut d, 180, 400).0, Tick::default());
    d.things.insert("Save", SAVE);
    let (t, now) = run(&mut s, &mut d, 600, 400);
    assert_eq!(t, Tick { ring: Some(SAVE.rect), turned: Some(1), end: None });
    assert_eq!((s.name(), s.opened()), (Some("Save"), Some("File")));
    assert_eq!(press(&mut s, &mut d, "Save", now + 40).end, Some(End::Used));
}

#[test]
fn a_menu_opened_with_the_keyboard_counts_and_so_does_enter_in_it() {
    let (mut s, mut d) = (two(), Desk::new());
    d.things.insert("File", Thing { state: State { open: Some(true), ..FILE.state }, ..FILE });
    d.things.insert("Save", SAVE);
    let (t, now) = run(&mut s, &mut d, 0, 1_000);
    assert_eq!(t.turned, Some(1));
    d.hand.enter = true;
    s.tick(now + 40, &mut d);
    d.things.remove("Save");
    assert_eq!(run(&mut s, &mut d, now + 80, 1_000).0.end, Some(End::Used));
}

#[test]
fn a_menu_that_is_closed_again_is_shown_again() {
    let (mut s, mut d) = (two(), Desk::new());
    d.things.insert("Save", SAVE);
    press(&mut s, &mut d, "File", 0);
    let (t, now) = run(&mut s, &mut d, 80, 1_000);
    assert_eq!(t.turned, Some(1));
    // Closed by a click beside it, much later than any press.
    d.things.remove("Save");
    let (t, now) = run(&mut s, &mut d, now + 3_000, 3_000);
    assert_eq!((t.turned, t.ring), (Some(0), Some(FILE.rect)));
    d.things.insert("Save", SAVE);
    press(&mut s, &mut d, "File", now + 40);
    assert_eq!(run(&mut s, &mut d, now + 120, 1_000).0.turned, Some(1));
}

#[test]
fn a_menu_without_it_says_so() {
    let (mut s, mut d) = (two(), Desk::new());
    press(&mut s, &mut d, "File", 0);
    let (t, now) = run(&mut s, &mut d, 80, 10_000);
    assert_eq!(t.end, Some(End::NotThere("Save".into())));
    assert!((3_900..5_000).contains(&now), "{now}");
}

#[test]
fn nothing_waits_for_ever() {
    let (mut s, mut d) = (one(), Desk::new());
    let (t, now) = run(&mut s, &mut d, 0, 90_000);
    assert_eq!((t.end, now), (Some(End::Late), 60_000));
    // Something only to be seen is over after its moment, or as soon as it is pressed.
    let glance = || Showing::glance(FILE.rect, false, 0, 3_000);
    assert_eq!(run(&mut glance(), &mut Desk::new(), 0, 9_000).0.end, Some(End::Seen));
    let (mut s, mut d) = (glance(), Desk::new());
    assert_eq!(press(&mut s, &mut d, "File", 400).end, Some(End::Seen));
    d.things.clear();
    assert_eq!(run(&mut glance(), &mut d, 0, 9_000).0.end, Some(End::Seen));
}

#[test]
fn what_is_only_pointed_out_is_not_used_by_a_look_at_it() {
    let plain = State::default();
    // A menu, a tick box with its tick, a tab that is the open one, a list that is open.
    for state in [State { open: Some(false), ..plain }, State { on: Some(true), ..plain }, State { selected: true, ..plain }, State { open: Some(true), focused: true, ..plain }] {
        let (mut s, mut d) = (Showing::glance(FILE.rect, false, 0, 3_000), Desk::new());
        d.things.insert("File", Thing { state, ..FILE });
        let (t, now) = run(&mut s, &mut d, 0, 9_000);
        assert_eq!(t.end, Some(End::Seen));
        assert!(now >= 3_000, "{state:?}: the ring was gone after {now} ms");
    }
    // Used by its keys meanwhile, it needs no ring.
    let (mut s, mut d) = (Showing::glance(FILE.rect, false, 0, 3_000), Desk::new());
    run(&mut s, &mut d, 0, 800);
    d.things.insert("File", Thing { state: State { open: Some(true), ..plain }, ..FILE });
    assert!(run(&mut s, &mut d, 840, 9_000).1 < 1_400);
}

#[test]
fn a_ring_that_took_a_while_to_come_up_is_seen_for_as_long_as_any() {
    let (mut s, mut d) = (Showing::glance(FILE.rect, false, 0, 3_000), Desk::new());
    assert_eq!(run(&mut s, &mut d, 0, 2_900).0.end, None);
    s.seen_from(2_900);
    let (t, now) = run(&mut s, &mut d, 2_920, 9_000);
    assert_eq!(t.end, Some(End::Seen));
    assert!((5_900..5_960).contains(&now), "{now}");
    // One that waits for them does so from when they asked.
    let (mut s, mut d) = (one(), Desk::new());
    s.seen_from(30_000);
    assert_eq!(run(&mut s, &mut d, 30_000, 90_000).1, 60_000);
}

#[test]
fn a_thing_that_goes_away_by_itself() {
    let (mut s, mut d) = (one(), Desk::new());
    run(&mut s, &mut d, 0, 800);
    d.things.clear();
    let (t, now) = run(&mut s, &mut d, 840, 5_000);
    assert_eq!(t.end, Some(End::Gone));
    assert!((1_700..2_400).contains(&now), "{now}");
    // Back within the moment: an app drew its list again.
    let (mut s, mut d) = (one(), Desk::new());
    run(&mut s, &mut d, 0, 800);
    d.things.clear();
    assert_eq!(run(&mut s, &mut d, 840, 500).0, Tick::default());
    d.things.insert("File", FILE);
    assert_eq!(run(&mut s, &mut d, 1_380, 600).0.ring, Some(FILE.rect));
}

#[test]
fn a_field_waits_for_words() {
    let field = Thing { rect: [300, 300, 200, 30], state: State::default(), types: true };
    let (mut s, mut d) = (Showing::new(field, vec!["Name".into()], false, 0, 60_000), Desk::new());
    d.things.insert("Name", field);
    d.on = "Name";
    assert_eq!(press(&mut s, &mut d, "Name", 100).end, None);
    d.things.insert("Name", Thing { state: State { text: 7, focused: true, ..State::default() }, ..field });
    assert_eq!(run(&mut s, &mut d, 180, 1_000).0.ring, Some(field.rect));
    assert_eq!(run(&mut s, &mut d, 1_200, 2_000).0.end, Some(End::Used));
}

#[test]
fn what_is_only_asked_about_stays_as_long_as_it_takes_to_read() {
    assert_eq!(glance_ms("Here's your pointer."), 4_000);
    assert_eq!(glance_ms(&"word ".repeat(20)), 8_100);
    assert_eq!(glance_ms(&"word ".repeat(200)), 12_000);
}

#[test]
fn one_ring_is_up_at_a_time_and_only_that_one_hears() {
    let ((a, first), (b, second)) = (mpsc::channel(), mpsc::channel());
    assert!(!say(None, ShowWord::Stop), "nothing is up");
    begin(9_001, a);
    assert!(say(Some(9_001), ShowWord::Done));
    assert_eq!(first.try_recv(), Ok(ShowWord::Done));
    assert!(!say(Some(9_000), ShowWord::Stop), "that one is long gone");
    begin(9_002, b);
    assert_eq!(first.try_recv(), Err(mpsc::TryRecvError::Disconnected), "the one before hears that it is over");
    finish(9_001);
    assert!(say(None, ShowWord::Stop), "and doesn't take the new one with it");
    assert_eq!(second.try_recv(), Ok(ShowWord::Stop));
    finish(9_002);
    assert!(!say(None, ShowWord::Stop));
    assert!(next_id() < next_id());
}

#[test]
fn what_an_ai_hears_about_a_step() {
    let told = |o: Over, types: bool| o.told("Save \"it\"", types, Duration::from_secs(45));
    let went = [
        (told(Over::End(End::Used), false), "The user pressed \"Save 'it'\"."),
        (told(Over::End(End::Used), true), "The user typed in \"Save 'it'\"."),
        (told(Over::Said(ShowWord::Done), false), "The user says that step is done."),
        (format!("{HAD_DONE} Done: 1 step."), "The user had Lens do that step. Done: 1 step."),
    ];
    for (text, says) in went {
        assert_eq!(text, says);
        assert!(went_on(&format!("{text}\nNotepad (v3)")), "{text}");
    }
    let stayed = [Over::End(End::Late), Over::End(End::Seen), Over::End(End::Gone), Over::End(End::NotThere("Save".into())), Over::End(End::Closed), Over::Said(ShowWord::DoIt), Over::Said(ShowWord::Stop), Over::Stopped("Paused.".into())];
    for o in stayed {
        let text = told(o.clone(), false);
        assert!(!went_on(&text) && text.ends_with('.'), "{o:?}: {text}");
    }
    // Nobody is there: showing it once more is no help.
    let late = |s: u64| Over::End(End::Late).told("Save", false, Duration::from_secs(s));
    assert!(late(45).contains("Show it again") && late(180).contains("waited for 3 minutes") && !late(180).contains("again"));
}

#[test]
fn how_it_ended_for_whoever_asked() {
    for (end, how) in [(End::Used, ShowHow::Used), (End::Seen, ShowHow::Seen), (End::Late, ShowHow::Late), (End::Gone, ShowHow::Gone), (End::Closed, ShowHow::Gone), (End::NotThere("Save".into()), ShowHow::Lost)] {
        assert_eq!(end.how(), how);
        assert!(how.is_over());
        assert_eq!(end.words("File").is_empty(), how != ShowHow::Lost, "a ring that is done needs no words");
    }
    assert_eq!(End::NotThere("Save".into()).words("File"), "\"Save\" isn't in \"File\".");
    assert!(ShowHow::Stopped.is_over() && [ShowHow::Waits, ShowHow::On, ShowHow::Next].iter().all(|h| !h.is_over()));
}

#[test]
fn what_was_asked_goes_along_with_the_answer() {
    for (say, asked) in [("what's this", ShowAsked::This), ("tell me as I point", ShowAsked::Each), ("whose window is this", ShowAsked::Whose), ("where's my pointer", ShowAsked::Pointer), ("where's Save", ShowAsked::Place), ("the next one", ShowAsked::Place), ("what's the shortcut for Save", ShowAsked::Keys)] {
        assert_eq!(super::super::show::read(say, &|_| false).map(|a| ShowAsked::of(&a)), Some(asked), "{say}");
    }
}

#[test]
fn it_knows_whether_there_is_more_to_press() {
    let (mut s, mut d) = (two(), Desk::new());
    assert!(s.goes_on() && !one().goes_on());
    d.things.insert("Save", SAVE);
    press(&mut s, &mut d, "File", 0);
    run(&mut s, &mut d, 80, 1_000);
    assert!(!s.goes_on());
}

#[test]
fn what_the_pages_hear_has_the_names_they_know() {
    let news = ShowNews { id: 3, asked: ShowAsked::Place, how: ShowHow::On, words: "Here's \"Save\".".into(), name: "Save".into(), kind: "button".into(), app: "Word".into(), at: Some([1, 2, 3, 4]), press: None, never: false, more: true, steps: false };
    let as_sent = serde_json::to_value(&news).unwrap();
    assert_eq!(as_sent, serde_json::json!({ "id": 3, "asked": "place", "how": "on", "words": "Here's \"Save\".", "name": "Save", "kind": "button", "app": "Word", "at": [1, 2, 3, 4], "press": null, "never": false, "more": true, "steps": false }));
    let word = |s: &str| serde_json::from_value::<ShowWord>(serde_json::json!(s)).ok();
    assert_eq!((word("stop"), word("done"), word("doIt"), word("allow")), (Some(ShowWord::Stop), Some(ShowWord::Done), Some(ShowWord::DoIt), None));
}
