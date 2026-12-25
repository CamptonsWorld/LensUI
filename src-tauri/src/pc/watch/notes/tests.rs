use super::*;
use crate::ai::magic::{MagicStore, Routine};

fn thing(app: &str, kind: &'static str, name: &str) -> Thing {
    Thing { app: app.into(), window: 1, name: name.into(), kind, types: matches!(kind, "field" | "text area"), ..Default::default() }
}
fn opens(app: &str, kind: &'static str, name: &str) -> Thing {
    Thing { opens: true, ..thing(app, kind, name) }
}
fn is_on(on: bool, t: Thing) -> Thing {
    Thing { on: Some(on), ..t }
}
fn chord(s: &str) -> Chord {
    keys::parse(s).unwrap_or(Chord { ctrl: false, alt: true, shift: false, vk: F4 })
}
fn press(t: Thing) -> Did {
    Did::Press(t, Press::Left)
}
fn key(s: &str, at: Thing) -> Did {
    Did::Key(chord(s), at)
}
fn text(field: Thing, had: &str, has: &str) -> Did {
    Did::Text { field, had: had.into(), has: has.into() }
}

/// One thing a second, and what was heard of each.
fn watch(did: Vec<Did>) -> (Notes, Vec<Heard>) {
    let mut n = Notes::default();
    let heard = did.into_iter().enumerate().map(|(i, d)| n.hear(d, 1_000 * (i as u64 + 1))).collect();
    (n, heard)
}

/// What it comes to, once Lens has read every line of it back the way a routine does.
fn learned(did: Vec<Did>) -> Vec<String> {
    let (n, _) = watch(did);
    let (steps, _) = n.finish(60_000);
    let kept = MagicStore { routines: vec![Routine { id: "r-1".into(), name: "It".into(), steps: steps.clone() }], ..Default::default() }.sanitized();
    assert_eq!(kept.routines[0].steps, steps, "a routine keeps every line as it is");
    for s in &steps {
        let read = crate::ai::pc_intent_for(s, &|app| ["notepad", "word", "edge", "outlook", "file explorer", "paint"].contains(&app.to_lowercase().as_str()));
        let does = read.map(|i| i.action).or_else(|| crate::ai::intent::parse(s).map(|i| i.action.to_string()));
        let told = matches!(does.as_deref(), Some("set_color_mode" | "read_app"));
        assert!(told || matches!(does.as_deref(), Some("use_app" | "switch_app" | "open_app" | "close_app" | "window_action" | "snap_window")), "{s}: {does:?}");
    }
    steps
}

#[test]
fn a_menu_and_what_is_chosen_in_it_are_one_line() {
    let menu = |name: &str| opens("Notepad", "menu item", name);
    assert_eq!(
        learned(vec![press(menu("Format")), press(is_on(false, Thing { window: 2, ..thing("Notepad", "menu item", "Word Wrap") }))]),
        ["go to Notepad", "click \"Format\" in Notepad, then turn on \"Word Wrap\""]
    );
    // It was on, so they turned it off.
    assert_eq!(
        learned(vec![press(menu("Format")), press(is_on(true, Thing { window: 2, ..thing("Notepad", "menu item", "Word Wrap") }))])[1],
        "click \"Format\" in Notepad, then turn off \"Word Wrap\""
    );
    // The keys that stand beside a name are no part of it.
    assert_eq!(learned(vec![press(menu("File")), press(Thing { window: 2, ..thing("Notepad", "menu item", "Save\tCtrl+S") })])[1], "click \"File\" in Notepad, then click \"Save\"");
}

#[test]
fn a_menu_that_led_to_nothing_is_no_step() {
    let menu = |name: &str| opens("Notepad", "menu item", name);
    assert!(learned(vec![press(menu("Format"))]).iter().all(|s| !s.contains("Format")));
    assert_eq!(learned(vec![press(menu("Format")), key("esc", thing("Notepad", "menu item", "Format")), press(thing("Notepad", "button", "Go"))]), ["go to Notepad", "click \"Go\" in Notepad"]);
    // Going along the bar: only the last one is what they wanted.
    assert_eq!(
        learned(vec![press(menu("File")), press(menu("Edit")), press(Thing { window: 2, ..thing("Notepad", "menu item", "Time/Date\tF5") })]),
        ["go to Notepad", "click \"Edit\" in Notepad, then click \"Time/Date\""]
    );
    // Opened, and then they went for something else.
    assert_eq!(learned(vec![press(menu("File")), press(thing("Notepad", "button", "Close tab"))]), ["go to Notepad", "click \"Close tab\" in Notepad"]);
}

#[test]
fn a_menu_that_opens_by_itself_has_to_be_opened_too() {
    let new = Thing { within: vec!["New".into()], window: 3, ..thing("Notepad", "menu item", "Window") };
    assert_eq!(learned(vec![press(opens("Notepad", "menu item", "File")), press(new)])[1], "click \"File\" in Notepad, then click \"New\", then click \"Window\"");
    // Pressed, not only gone over.
    assert_eq!(
        learned(vec![
            press(opens("Notepad", "menu item", "File")),
            press(Thing { window: 2, ..opens("Notepad", "menu item", "New") }),
            press(Thing { window: 3, ..thing("Notepad", "menu item", "Window") }),
        ])[1],
        "click \"File\" in Notepad, then click \"New\", then click \"Window\""
    );
}

#[test]
fn the_right_button_and_what_it_opens() {
    let row = thing("File Explorer", "item", "Trip notes");
    let did = vec![Did::Press(row.clone(), Press::Right), press(Thing { window: 2, ..thing("File Explorer", "menu item", "Rename") })];
    assert_eq!(learned(did), ["go to File Explorer", "right-click \"Trip notes\" in File Explorer, then click \"Rename\""]);
    // Two quick presses on a file open it, and on a button they are two presses.
    let twice = |t: Thing| vec![press(t.clone()), Did::Press(t, Press::Double)];
    assert_eq!(learned(twice(row)), ["go to File Explorer", "double-click \"Trip notes\" in File Explorer"]);
    assert_eq!(learned(twice(thing("Word", "button", "Next"))), ["go to Word", "click \"Next\" twice in Word"]);
}

#[test]
fn what_they_typed_comes_from_the_field() {
    let name = thing("Edge", "field", "Name");
    assert_eq!(learned(vec![press(name.clone()), text(name.clone(), "", "Ada"), key("enter", name.clone())]), ["go to Edge", "fill in \"Name\" with \"Ada\" in Edge, then press Enter"]);
    assert_eq!(learned(vec![text(name.clone(), "Bob", "Ada")])[1], "fill in \"Name\" with \"Ada\" in Edge");
    assert_eq!(learned(vec![text(name.clone(), "Ada", "Ada Lovelace")])[1], "type \" Lovelace\" into \"Name\" in Edge");
    assert_eq!(learned(vec![text(name.clone(), "Ada", "")])[1], "clear \"Name\" in Edge");
    assert!(learned(vec![text(name.clone(), "Ada", "Ada")]).is_empty(), "nothing changed");
    // Marking it all and going on with Tab are how they got there, and the names say that already.
    let mail = thing("Edge", "field", "Mail");
    let did = vec![key("ctrl+a", name.clone()), text(name.clone(), "Bob", "Ada"), key("tab", name), text(mail.clone(), "", "ada@example.com"), key("tab", mail)];
    assert_eq!(learned(did), ["go to Edge", "fill in \"Name\" with \"Ada\" in Edge", "fill in \"Mail\" with \"ada@example.com\" in Edge"]);
    // A field with no name is found by going there.
    let bare = thing("Edge", "field", "");
    assert_eq!(learned(vec![key("tab", thing("Edge", "field", "Name")), text(bare, "", "hello")])[1..], ["press Tab in Edge", "type \"hello\" in Edge"]);
}

#[test]
fn text_in_a_document() {
    let page = thing("Notepad", "text area", "Text Editor");
    let type_ = |had: &str, has: &str| learned(vec![text(page.clone(), had, has)]);
    assert_eq!(type_("", "Hello"), ["go to Notepad", "type \"Hello\" into \"Text Editor\" in Notepad"]);
    assert_eq!(type_("Dear", "Dear Ada,\r\n\r\nHello")[1], "type \" Ada,\" into \"Text Editor\" in Notepad, then press Enter twice, then type \"Hello\"");
    assert_eq!(type_("One", "One\nTwo")[1], "click \"Text Editor\" in Notepad, then press Ctrl+End, then press Enter, then type \"Two\"");
    assert_eq!(type_("Dear , hello", "Dear Ada, hello")[1], "type \"Ada\" in Notepad", "in the middle, so where the caret is");
    let (_, heard) = watch(vec![text(page.clone(), "One two", "One")]);
    assert_eq!(heard, [Heard::Not(TAKEN_AWAY)]);
    // A long line is cut between two words, and every piece fits into a line of a routine.
    let long = "The quick brown fox jumps over the lazy dog, and then it does the same thing once more because nobody was looking the first time, as is so often the case.";
    let steps = type_("", long);
    assert!(steps.len() > 2, "{steps:?}");
    let back: String = steps[1..].iter().flat_map(|s| s.split('"').skip(1).step_by(2).filter(|t| *t != "Text Editor").map(str::to_string).collect::<Vec<_>>()).collect();
    assert_eq!(back, long);
    let (_, heard) = watch(vec![text(page, "", &"word ".repeat(200))]);
    assert_eq!(heard, [Heard::Not(TOO_LONG)]);
}

#[test]
fn the_keys_that_count() {
    let page = thing("Notepad", "text area", "Text Editor");
    let list = thing("File Explorer", "item", "Trip notes");
    assert_eq!(learned(vec![key("ctrl+s", page.clone())]), ["go to Notepad", "press Ctrl+S in Notepad"]);
    let down = || key("down", list.clone());
    assert_eq!(learned(vec![down(), down(), down(), key("enter", list.clone())])[1], "press Down 3 times in File Explorer, then press Enter");
    // In a text these are part of writing it.
    for k in ["enter", "left", "backspace", "delete", "ctrl+right", "shift+home", "up", "pagedown"] {
        assert!(learned(vec![key(k, page.clone())]).is_empty(), "{k}");
    }
    // In a search box they aren't: the arrows go to what it suggests, and Enter searches.
    let find = thing("Edge", "field", "Search");
    assert_eq!(learned(vec![text(find.clone(), "", "lens"), key("down", find.clone()), key("enter", find.clone())])[1], "fill in \"Search\" with \"lens\" in Edge, then press Down, then press Enter");
    assert!(learned(vec![key("home", find)]).is_empty());
    // Everything marked, and then something done with it.
    assert_eq!(learned(vec![key("ctrl+a", page.clone()), key("ctrl+c", page.clone())])[1], "press Ctrl+A in Notepad, then press Ctrl+C");
    assert_eq!(learned(vec![key("ctrl+a", page.clone()), press(thing("Notepad", "button", "Bold"))])[1..], ["press Ctrl+A in Notepad", "click \"Bold\" in Notepad"]);
    assert_eq!(learned(vec![key("ctrl+a", page.clone())])[1], "press Ctrl+A in Notepad", "that is what they showed");
    // Lens doesn't press these for anybody.
    let alt_tab = Did::Key(Chord { ctrl: false, alt: true, shift: false, vk: TAB }, page.clone());
    assert!(learned(vec![alt_tab]).is_empty());
    assert_eq!(learned(vec![Did::Key(Chord { ctrl: false, alt: true, shift: false, vk: F4 }, page)]), ["go to Notepad", "close Notepad"]);
}

#[test]
fn from_one_app_to_the_other() {
    let did = vec![
        press(thing("Word", "button", "Copy")),
        press(thing("Outlook", "button", "New mail")),
        press(thing("Word", "button", "Paste")),
        Did::Press(Thing { corner: Some(Corner::Close), ..thing("Word", "button", "Close") }, Press::Left),
        press(thing("Word", "button", "Blank document")),
    ];
    assert_eq!(
        learned(did),
        ["go to Word", "click \"Copy\" in Word", "go to Outlook", "click \"New mail\" in Outlook", "click \"Paste\" in Word", "close Word", "go to Word", "click \"Blank document\" in Word"],
        "an app is opened once, and again after it was closed"
    );
    // Opened and left alone, on the way and at the end.
    let did = vec![Did::Front("Paint".into()), press(thing("Word", "button", "Copy")), Did::Front("Edge".into())];
    assert_eq!(learned(did), ["go to Paint", "go to Word", "click \"Copy\" in Word", "go to Edge"]);
    let did = vec![press(thing("Word", "button", "Copy")), Did::Front("Word".into()), Did::Front(String::new())];
    assert_eq!(learned(did), ["go to Word", "click \"Copy\" in Word"]);
    for c in [Corner::Minimise, Corner::Maximise, Corner::Restore] {
        learned(vec![Did::Press(Thing { corner: Some(c), ..thing("Word", "button", "x") }, Press::Left)]);
    }
}

#[test]
fn what_is_no_step_and_what_lens_says_about_it() {
    let heard = |d: Did| watch(vec![d]).1.remove(0);
    assert_eq!(heard(press(thing("Word", "button", ""))), Heard::Not(NO_NAME));
    assert_eq!(heard(Did::Drag(thing("File Explorer", "item", "Trip notes"))), Heard::Not(DRAGGED));
    assert_eq!(heard(Did::Letter), Heard::Not(LETTER));
    assert_eq!(heard(press(thing("Word", "slider", "Zoom"))), Heard::Not(HOW_FAR));
    // Nobody misses these.
    for d in [
        press(thing("", "button", "Start")),
        press(thing("Word", "text", "Some words")),
        press(thing("Word", "page", "Document1")),
        press(thing("Edge", "field", "Search")),
        press(Thing { name: String::new(), ..thing("Word", "group", "") }),
        Did::Drag(thing("Word", "text area", "Page 1")),
        Did::Drag(thing("Word", "title bar", "")),
        Did::Press(thing("Notepad", "text area", "Text Editor"), Press::Double),
        text(thing("", "field", "Search"), "", "notepad"),
    ] {
        assert_eq!(heard(d.clone()), Heard::Nothing, "{d:?}");
    }
    // Said once, however often it happens.
    let (_, heard) = watch(vec![Did::Letter, Did::Letter, Did::Letter]);
    assert_eq!(heard, [Heard::Not(LETTER), Heard::Nothing, Heard::Nothing]);
}

/// What is secret never gets into a line, whatever the field is called and whoever forgot to say what it is.
#[test]
fn secrets_stay_out() {
    let word = "hunter2 is the word";
    let fields = [
        Thing { password: true, ..thing("Edge", "field", "Password") },
        Thing { password: true, ..thing("Edge", "field", "") },
        thing("Edge", "field", "Your PIN"),
        thing("Edge", "field", "Security code"),
        thing("Edge", "field", "API key"),
    ];
    for f in fields {
        let (n, heard) = watch(vec![press(f.clone()), text(f.clone(), "", word), key("enter", f.clone())]);
        assert_eq!(heard[1], Heard::Not(PASSWORD), "{f:?}");
        assert!(!format!("{n:?}").contains("hunter2"), "nothing of it is kept anywhere: {n:?}");
        assert!(n.finish(9_000).0.iter().all(|s| !s.contains("hunter2")));
    }
    let (n, heard) = watch(vec![text(thing("Edge", "field", "Number"), "", "4111 1111 1111 1111")]);
    assert_eq!((heard, n.sentences().is_empty()), (vec![Heard::Not(PASSWORD)], true));
}

#[test]
fn not_that_one() {
    let menu = opens("Notepad", "menu item", "Format");
    let wrap = is_on(false, Thing { window: 2, ..thing("Notepad", "menu item", "Word Wrap") });
    let (mut n, _) = watch(vec![press(thing("Word", "button", "Copy")), press(menu), press(wrap)]);
    assert_eq!(n.back().as_deref(), Some("turn on \"Word Wrap\""), "and the menu it was in goes with it");
    assert_eq!(n.sentences(), ["go to Word", "click \"Copy\" in Word"]);
    assert_eq!(n.back().as_deref(), Some("click \"Copy\""));
    assert_eq!((n.sentences().len(), n.back()), (0, None));
    // The last of a row of keys.
    let list = thing("File Explorer", "item", "Trip notes");
    let (mut n, _) = watch(vec![key("down", list.clone()), key("enter", list)]);
    n.back();
    assert_eq!(n.sentences(), ["go to File Explorer", "press Down in File Explorer"]);
}

#[test]
fn names_are_said_so_that_lens_finds_them_again() {
    let say = |name: &str| learned(vec![press(thing("Word", "button", name))]).pop().unwrap();
    assert_eq!(say("Say \"hello\" twice"), "click \"Say hello twice\" in Word");
    assert_eq!(say("Bold (Ctrl+B)"), "click \"Bold\" in Word");
    assert_eq!(say("Save, then close"), "click \"Save, then close\" in Word");
    assert_eq!(say("Open in Notepad"), "click \"Open in Notepad\" in Word");
    assert_eq!(say("7"), "click \"7\" in Word", "a calculator's 7");
    assert_eq!(say("  Two   spaces "), "click \"Two spaces\" in Word");
    assert_eq!(say("Quarterly numbers for the whole of the northern region and what they mean"), "click \"Quarterly numbers for the whole of the northern\" in Word");
    assert_eq!(learned(vec![press(Thing { nth: Some(2), ..thing("Word", "button", "Open") })])[1], "click the second \"Open\" in Word");
    assert_eq!(learned(vec![press(Thing { nth: Some(14), ..thing("Word", "link", "Reply") })])[1], "click the 14th \"Reply\" in Word");
    // Two fields of that name.
    assert_eq!(learned(vec![text(Thing { nth: Some(2), ..thing("Word", "field", "Name") }, "", "Ada")])[1], "fill in the second \"Name\" with \"Ada\" in Word");
}

/// Words in a text that look like the end of a sentence, or like the start of another step, stay words.
#[test]
fn text_that_looks_like_a_step() {
    let page = thing("Notepad", "text area", "Text Editor");
    for t in ["click Save, then press enter", "see you in Edge", "and press tab", "put it into the box", "twice", "it's 5 o'clock"] {
        assert_eq!(learned(vec![text(page.clone(), "", t)])[1], format!("type \"{t}\" into \"Text Editor\" in Notepad"));
    }
    // Quotes inside, or two spaces, can't be said in a line. It says so, and doesn't note something else.
    for t in ["she said \"then\" and \"now\", then left", "two  spaces", "a\ttab"] {
        let (n, heard) = watch(vec![text(page.clone(), "", t)]);
        let (lines, _) = n.finish(9_000);
        match &heard[0] {
            Heard::Not(NO_WORDS) => assert!(lines.is_empty()),
            Heard::Noted(_) => assert_eq!(lines[1], format!("type \"{t}\" into \"Text Editor\" in Notepad")),
            other => panic!("{t}: {other:?}"),
        }
    }
}

#[test]
fn it_holds_as_much_as_a_routine() {
    let did: Vec<Did> = (0..40).map(|i| press(thing("Word", "button", &format!("Button {i}")))).collect();
    let (n, heard) = watch(did);
    assert_eq!(heard.iter().filter(|h| matches!(h, Heard::Noted(_))).count(), MOST - 1);
    assert_eq!(heard.last(), Some(&Heard::Full));
    assert_eq!(n.finish(99_000).0.len(), MOST);
}

/// Steps in another window of the same app, such as the box that asks for a file's name.
#[test]
fn a_box_that_opens_has_its_own_line() {
    let name = Thing { window: 7, ..thing("Notepad", "field", "File name:") };
    let did = vec![
        press(opens("Notepad", "menu item", "File")),
        press(Thing { window: 2, ..thing("Notepad", "menu item", "Save As...\tCtrl+Shift+S") }),
        text(name.clone(), "*.txt", "Weekly report"),
        press(Thing { window: 7, ..thing("Notepad", "button", "Save") }),
    ];
    assert_eq!(
        learned(did),
        ["go to Notepad", "click \"File\" in Notepad, then click \"Save As...\"", "fill in \"File name:\" with \"Weekly report\" in Notepad", "click \"Save\" in Notepad"]
    );
}

/// The name and the number that find it again, and no other.
#[test]
fn which_one_of_several_it_is() {
    let mut window: Vec<Elem> = [
        ("button", "Open", [0, 0, 60, 20]),
        ("button", "Open", [0, 30, 60, 20]),
        ("menu item", "Save\tCtrl+S", [0, 60, 200, 20]),
        ("menu item", "Save As...", [0, 90, 200, 20]),
        ("button", "", [300, 0, 80, 80]),
        ("text", "Trip notes", [310, 10, 60, 20]),
        ("text", "Trip notes", [310, 200, 60, 20]),
        ("field", "Name", [0, 200, 100, 20]),
        ("text", "Name", [0, 180, 100, 20]),
    ]
    .into_iter()
    .map(|(kind, name, rect)| Elem { kind, name: name.into(), rect, enabled: true, ..Elem::default() })
    .collect();
    model::number(&mut window, None);
    let at = |kind: &'static str, name: &str, rect: [i32; 4]| called(&window, &Thing { rect, ..thing("Word", kind, name) });
    let is = |name: &str, nth: Option<i32>| Some((name.to_string(), nth));
    assert_eq!(at("button", "Open", [0, 0, 60, 20]), is("Open", Some(1)));
    assert_eq!(at("button", "Open", [1, 29, 60, 21]), is("Open", Some(2)));
    assert_eq!(at("menu item", "Save\tCtrl+S", [0, 60, 200, 20]), is("Save\tCtrl+S", None));
    assert_eq!(at("menu item", "Save As...", [0, 90, 200, 20]), is("Save As...", None));
    assert_eq!(at("field", "Name", [0, 200, 100, 20]), is("Name", None), "only fields count where something is typed");
    // It moved, or went away with the press: nobody can tell which one it was.
    assert_eq!(at("button", "Open", [0, 400, 60, 20]), None);
    assert_eq!(at("button", "Gone", [0, 0, 60, 20]), None);
    // Text has no number, so a sentence can't find a thing by it.
    assert_eq!(at("button", "", [300, 0, 80, 80]), None);
}

/// What they tell Lens to do meanwhile is a step as they said it.
#[test]
fn what_they_told_lens() {
    let told = |s: &str| Did::Told(s.into());
    let copy = || press(thing("Word", "button", "Copy"));
    let (_, heard) = watch(vec![told("  turn on   dark mode ")]);
    assert_eq!(heard, [Heard::Noted("Noted: turn on dark mode".into())]);
    // An app that they asked Lens for needs no other line, whether it was there before Lens was done or after.
    assert_eq!(learned(vec![Did::Front("Word".into()), told("open word"), copy()]), ["open word", "click \"Copy\" in Word"]);
    assert_eq!(learned(vec![told("open word"), Did::Front("Word".into()), copy()]), ["open word", "click \"Copy\" in Word"]);
    // One that they brought up themselves after that does.
    assert_eq!(learned(vec![told("turn on dark mode"), Did::Front("Word".into()), copy()]), ["turn on dark mode", "go to Word", "click \"Copy\" in Word"]);
    // After "close Word" it has to be opened again.
    assert_eq!(learned(vec![copy(), told("close word"), copy()]), ["go to Word", "click \"Copy\" in Word", "close word", "go to Word", "click \"Copy\" in Word"]);
    assert_eq!(learned(vec![copy(), told("close this window"), copy()]).len(), 5);
    // Everything that was marked for it stays marked, and a menu that nothing was chosen in is none.
    let page = thing("Word", "text area", "Page 1");
    let did = vec![key("ctrl+a", page), press(opens("Word", "menu item", "File")), told("read this to me")];
    assert_eq!(learned(did), ["go to Word", "press Ctrl+A in Word", "read this to me"]);
    let (mut n, _) = watch(vec![copy(), told("turn on dark mode")]);
    assert_eq!((n.back().as_deref(), n.sentences().len()), (Some("turn on dark mode"), 2));
    // It's one line, like every step.
    assert_eq!(watch(vec![told(&"word ".repeat(60)), told(" ")]).1, [Heard::Nothing, Heard::Nothing]);
    let (_, heard) = watch((0..40).map(|i| told(&format!("set the volume to {i}"))).collect());
    assert_eq!(heard.iter().filter(|h| **h == Heard::Full).count(), 40 - MOST);
}

#[test]
fn lens_itself() {
    let (n, heard) = watch(vec![Did::Lens, Did::Lens, Did::Away]);
    assert_eq!((heard, n.sentences().len()), (vec![Heard::Not(LENS_ITSELF), Heard::Nothing, Heard::Not(AWAY)], 0));
}

/// The buttons in the corner of a window, as Windows, Store apps, browsers and other languages name them.
#[test]
fn the_corner_of_a_window() {
    let frame = [100, 50, 1200, 700];
    let at = |id: &str, name: &str, away: i32, in_bar: bool| {
        let e = Elem { kind: "button", auto_id: id.into(), name: name.into(), rect: [100 + 1200 - away - 46, 50, 46, 32], enabled: true, ..Elem::default() };
        corner(&e, in_bar, frame, false)
    };
    assert_eq!(at("Close", "Schließen", 0, true), Some(Corner::Close));
    assert_eq!(at("Minimize-Restore", "Minimieren", 92, true), Some(Corner::Minimise));
    assert_eq!(at("Maximize-Restore", "Maximieren", 46, true), Some(Corner::Maximise));
    assert_eq!(at("Close", "Close Calculator", 0, true), Some(Corner::Close));
    // Chrome gives them names only.
    assert_eq!(at("", "Close", 0, false), Some(Corner::Close));
    assert_eq!(at("", "Minimise", 92, false), Some(Corner::Minimise));
    assert_eq!(at("", "Restore", 46, false), Some(Corner::Maximise));
    // The button of a tab, one in the page, and one that is called something like it.
    assert_eq!(at("", "Close", 300, false), None);
    assert_eq!(at("", "Close tab", 0, false), None);
    let page = Elem { kind: "button", name: "Close".into(), rect: [1250, 400, 40, 30], ..Elem::default() };
    assert_eq!(corner(&page, false, frame, false), None);
    let tab = Elem { kind: "tab", name: "Close".into(), rect: [1250, 50, 40, 30], ..Elem::default() };
    assert_eq!(corner(&tab, false, frame, false), None);
    // One that fills the screen goes back from there.
    let bigger = Elem { kind: "button", name: "Restore Down".into(), rect: [1200, 50, 46, 32], ..Elem::default() };
    assert_eq!(corner(&bigger, false, frame, true), Some(Corner::Restore));
}

/// What to call it when they gave it no name.
#[test]
fn a_name_says_what_it_is_about() {
    let about = |did: Vec<Did>| watch(did).0.finish(60_000).1;
    let is = |name: &str| Some(name.to_string());
    let menu = opens("Notepad", "menu item", "Format");
    let wrap = is_on(false, Thing { window: 2, ..thing("Notepad", "menu item", "Word Wrap") });
    assert_eq!(about(vec![press(menu), press(wrap)]), is("Word Wrap in Notepad"));
    assert_eq!(about(vec![press(thing("Word", "button", "Save As...\tCtrl+Shift+S")), key("enter", thing("Word", "button", "Save"))]), is("Save As in Word"));
    assert_eq!(about(vec![press(thing("Outlook", "button", "Copy")), press(thing("Edge", "button", "New tab")), press(thing("Word", "button", "Paste"))]), is("Outlook and Word"));
    assert_eq!(about(vec![key("ctrl+s", thing("Word", "text area", "Page 1"))]), is("Steps in Word"));
    assert_eq!(about(vec![press(thing("Calculator", "button", "7"))]), is("Steps in Calculator"), "7 is no name");
    assert_eq!(about(vec![Did::Told("turn on dark mode".into())]), is("Turn on dark mode"));
    assert_eq!(about(vec![]), None);
}
