use super::super::model::Can;
use super::*;

fn open(app: &str) -> bool {
    ["notepad", "word", "chrome", "excel", "file explorer", "spotify"].contains(&app)
}

fn ask(say: &str) -> Option<Ask> {
    read(say, &open)
}

/// The first name it could go by, the app they named, and whether they said that it is in an app, and what it is.
fn thing(say: &str) -> (Vec<String>, Option<String>, bool, bool, bool) {
    match ask(say) {
        Some(Ask::Where(t)) => (t.names, t.window, t.in_app, t.control, t.loose),
        other => panic!("\"{say}\" was read as {other:?}"),
    }
}

#[test]
fn what_is_under_the_pointer() {
    for say in [
        "what's this?", "What is this", "whats that", "what's this button", "what is this icon for", "What's this little icon?", "what is that thing", "what's this thingy", "what's this for", "what is this used for",
        "what does this do", "What does this button do?", "what does that mean", "what does this symbol mean", "what will this do if I click it", "what does this button do when I press it", "what happens if I press this", "what would happen when I click this button",
        "explain this", "explain this button to me", "describe this icon", "tell me what this is", "tell me what this button does", "do you know what this is", "can you tell me what this does", "tell me about this button",
        "what am I pointing at", "what am i hovering over", "what's under my mouse", "what is under my pointer", "what's my cursor on", "what is the mouse pointing at", "and this?", "and this one", "what about this one", "how about that button", "this one",
        "hey, what's this", "so what does this do", "Lens, what is this?", "ok what's this link", "what is this box here", "what's this menu", "what's this text field", "what is this weird symbol",
    ] {
        assert_eq!(ask(say), Some(Ask::This), "{say}");
    }
}

#[test]
fn one_thing_after_the_other_as_they_point() {
    for say in [
        "tell me as I point", "Tell me as I point.", "tell me what things are", "tell me what everything is", "tell me what everything does", "tell me what things are as I point at them", "Tell me what it is as I go",
        "tell me what each button does", "tell me what all the buttons do", "tell me what these buttons do", "tell me what these are", "can you tell me what all this is", "show me what things are", "teach me what things do",
        "what do all these buttons do?", "what do these buttons do", "what do those little icons mean", "what do these do", "What do all of these do?", "what do the buttons do", "what do the icons at the top mean",
        "what are these", "What are all these?", "what are these buttons", "what are all of these icons for", "what are those symbols called", "what are these things", "what are all these things here", "whatre these",
        "what is everything here", "What's all this here?", "explain everything here", "explain these buttons to me", "explain each button", "describe every icon", "name the buttons one by one", "explain the options in this window",
        "say what I point at", "tell me what I point at", "tell me whatever I point at", "name everything I point at", "read out what I hover over", "read what I point at", "tell me about everything I point at", "about the things I hover over",
        "tell me things as I point", "say it as I go", "name things while I point", "describe things as I move my mouse", "tell me what that is wherever I point", "explain as I go along", "tell me everything as I hover",
        "keep telling me what I'm pointing at", "keep telling me what things are", "keep saying what is under my pointer", "keep explaining things to me", "what's under my mouse as I move", "what's under the pointer while I hover",
        "Hey, what are these?", "so what do these buttons do", "please tell me what things are", "tell me as i point at things", "tell me what they are as I hover over them", "ok tell me what each thing is",
    ] {
        assert_eq!(ask(say), Some(Ask::Each), "{say}");
    }
    // One thing is one thing.
    for say in ["what's this", "what does this button do", "tell me what I'm pointing at", "what am I pointing at", "tell me about this", "what is under my mouse", "explain this icon to me"] {
        assert_eq!(ask(say), Some(Ask::This), "{say}");
    }
    // About something else: what a brain has said, a page, or a wait.
    for say in [
        "what do these words mean", "explain everything", "explain the options", "what do these options mean", "name all the planets", "what are these songs", "tell me when I move", "tell me when I point", "tell me a joke",
        "describe things", "name everything", "what are the options", "what is everything", "explain things to me", "keep going", "tell me what's new", "tell me what to do", "what are you", "read this to me", "say hello",
        "tell me everything", "tell me everything about black holes", "what do these numbers mean", "what are the keys for Save", "tell me what happened",
    ] {
        assert_ne!(ask(say), Some(Ask::Each), "{say}");
    }
}

fn under(kind: &'static str, name: &str) -> Elem {
    Elem { id: 1, kind, name: name.into(), rect: [0, 0, 10, 10], enabled: true, ..Elem::default() }
}

#[test]
fn a_picture_in_a_button_means_the_button() {
    let which = |all: &[(&'static str, &str)]| meant(&all.iter().map(|(k, n)| under(k, n)).collect::<Vec<_>>());
    assert_eq!(which(&[("picture", ""), ("button", "Save"), ("tool bar", "Home"), ("window", "Letter - Word")]), Some(1));
    assert_eq!(which(&[("text", "Inbox"), ("tree item", "Inbox"), ("list", "Folders"), ("window", "Mail")]), Some(1));
    // The nearest that does something, also when the app gives it no name.
    assert_eq!(which(&[("button", ""), ("item", "report.docx"), ("window", "Documents")]), Some(0));
    // Words in a page are read out, whatever they stand in.
    assert_eq!(which(&[("text", "Welcome back"), ("group", "main"), ("page", "News"), ("window", "News - Edge")]), Some(0));
    assert_eq!(which(&[("group", ""), ("text", "Welcome back"), ("window", "News - Edge")]), Some(1));
    assert_eq!(which(&[("text area", "Letter"), ("window", "Letter - Word")]), Some(0));
    assert_eq!(which(&[("title bar", "Letter - Word"), ("window", "Letter - Word")]), Some(0));
    assert_eq!(which(&[("group", ""), ("group", ""), ("window", "Paint")]), Some(2), "nothing but the window");
    assert_eq!(which(&[("group", "")]), Some(0));
    assert_eq!(which(&[]), None);
    // A box that takes clicks counts once it has a name.
    let mut tile = under("group", "Weather");
    tile.can.invoke = true;
    assert_eq!(meant(&[under("text", "21 °C"), tile, under("window", "Widgets")]), Some(1));
}

#[test]
fn where_the_pointer_is_with_several_screens() {
    let one = [[0, 0, 1920, 1080]];
    assert_eq!(pointer_words(&one, (5, 5)), "Here's your pointer.");
    let three = [[0, 0, 1920, 1080], [1920, 0, 1920, 1080], [-2560, 200, 2560, 1600]];
    assert_eq!(pointer_words(&three, (-100, 900)), "Here's your pointer, on your left screen.");
    assert_eq!(pointer_words(&three, (100, 900)), "Here's your pointer, on your middle screen.");
    assert_eq!(pointer_words(&three, (3000, 10)), "Here's your pointer, on your right screen.");
    assert_eq!(pointer_words(&[[0, 0, 1920, 1080], [100, -1080, 1920, 1080]], (200, -5)), "Here's your pointer, on your top screen.");
    let four = [[0, 0, 100, 100], [100, 0, 100, 100], [200, 0, 100, 100], [300, 0, 100, 100]];
    assert_eq!(pointer_words(&four, (210, 5)), "Here's your pointer, on screen 3 from the left.");
    assert_eq!(pointer_words(&three, (9999, 9999)), "Here's your pointer.", "between two looks a screen can go");
}

#[test]
fn things_on_the_desktop_and_the_bars_are_on_them() {
    let on = |app: &str| About { app: app.into(), elem: under("item", "Recycle Bin"), ..About::default() }.words();
    assert!(on(ON_DESKTOP).starts_with("That's \"Recycle Bin\", an item on your desktop."), "{}", on(ON_DESKTOP));
    assert!(on("File Explorer").contains("an item in File Explorer."));
    assert!(on("").contains("an item."));
}

#[test]
fn whose_window_it_is() {
    for say in [
        "what app is this", "which program is this", "What's this app?", "what is this program", "which app is this window from", "whose window is this", "what window is this", "which app does this belong to", "what program does this window belong to",
        "where does this popup come from", "where did this pop-up come from", "which app opened this window", "what app is this popup from", "who made this app", "what app is showing this message", "and what app is this",
    ] {
        assert_eq!(ask(say), Some(Ask::Whose), "{say}");
    }
}

#[test]
fn where_the_pointer_is() {
    for say in [
        "where's my mouse", "Where is my cursor?", "where's the pointer", "where is my mouse pointer", "where did my mouse go", "where's my cursor gone", "find my mouse", "find my cursor", "show me my pointer", "show me where my mouse is", "locate the cursor",
        "I can't find my mouse", "i cannot see my cursor", "I can't see my mouse anymore", "I lost my cursor", "I've lost my mouse pointer", "lost my mouse", "my cursor is gone", "my mouse is missing",
    ] {
        assert_eq!(ask(say), Some(Ask::Pointer), "{say}");
    }
}

#[test]
fn where_something_is() {
    // What they say, the name in it, the app, whether that is said, whether they say what it is, and whether only the very name will do.
    for (say, name, app, in_app, control, loose) in [
        ("where's Save", "Save", None, false, false, false),
        ("Where is the Save button?", "Save", None, false, true, false),
        ("where is Save as", "Save as", None, false, false, false),
        ("where do I find Print", "Print", None, false, false, false),
        ("where can i find the settings", "settings", None, false, false, false),
        ("where's the File menu", "File", None, false, true, false),
        ("where's the \"Page Break\" button", "Page Break", None, false, true, false),
        ("where is Bold in Word", "Bold", Some("Word"), true, false, false),
        ("where is the bold button in word?", "bold", Some("word"), true, true, false),
        ("where's Save in this app", "Save", None, true, false, false),
        ("where is the search box on this page", "search", None, true, true, false),
        ("where's the share button now", "share", None, false, true, false),
        ("show me where Save is", "Save", None, false, false, false),
        ("show me where the print button is", "print", None, false, true, false),
        ("point at the Save button", "Save", None, false, true, false),
        ("point to Insert", "Insert", None, false, false, false),
        ("point me to the share button", "share", None, false, true, false),
        ("which button is Send", "Send", None, false, true, false),
        ("which one is Reply all", "Reply all", None, false, true, false),
        ("show me the Save button", "Save", None, false, true, true),
        ("find the export button in Excel", "export", Some("Excel"), true, true, true),
        ("I can't find the save button", "save", None, false, true, true),
        ("i don't see the mute button", "mute", None, false, true, true),
        ("I'm looking for the ruler", "ruler", None, false, false, true),
        ("can you show me the Insert tab please", "Insert", None, false, true, true),
        ("where is the Louvre in Paris", "Louvre in Paris", None, false, false, false),
    ] {
        assert_eq!(thing(say), (vec![name.to_string()], app.map(String::from), in_app, control, loose), "{say}");
    }
}

#[test]
fn how_something_is_done() {
    for (say, names) in [
        ("how do I print", vec!["print"]),
        ("How do I print this page?", vec!["print this page", "print"]),
        ("how do I save this", vec!["save this", "save"]),
        ("how do I save my work", vec!["save my work", "save"]),
        ("how do I add a page break", vec!["add a page break", "page break"]),
        ("how to insert a table", vec!["insert a table", "table"]),
        ("how do I add a comment to this document", vec!["add a comment to this document", "add a comment", "comment"]),
        ("how do I put a picture in my document", vec!["put a picture in my document", "put a picture", "picture"]),
        ("how do I add a link to my text", vec!["add a link to my text", "add a link", "link"]),
        ("how do I make this text bold", vec!["make this text bold", "bold", "text bold"]),
        ("how can I make it bold", vec!["make it bold", "bold", "it bold"]),
        ("how do I change the font size", vec!["change the font size", "font size"]),
        ("how do I turn on word wrap", vec!["turn on word wrap", "word wrap"]),
        ("how do I open a new tab", vec!["open a new tab", "new tab", "new", "tab"]),
        ("how do I open the File menu", vec!["open the File menu", "File menu", "File"]),
        ("how do I zoom in", vec!["zoom in"]),
        ("how do I go full screen", vec!["go full screen", "full screen"]),
        ("where do I change the margins", vec!["change the margins", "margins"]),
        ("which button do I press to save", vec!["save"]),
        ("how do I share this file", vec!["share this file", "share"]),
    ] {
        let (got, app, in_app, control, loose) = thing(say);
        assert_eq!((got, app, in_app, control, loose), (names.iter().map(|n| n.to_string()).collect(), None, false, false, true), "{say}");
    }
    let (names, app, in_app, ..) = thing("how do I zoom in in Notepad");
    assert_eq!((names, app, in_app), (vec!["zoom in".to_string()], Some("Notepad".to_string()), true));
}

#[test]
fn which_keys_do_it() {
    for (say, name) in [
        ("what's the shortcut for Save", "Save"),
        ("what is the keyboard shortcut for copy", "copy"),
        ("shortcut for paste", "paste"),
        ("what keys do I press to undo", "undo"),
        ("tell me the hotkey for bold", "bold"),
        ("how do I save with the keyboard", "save"),
        ("is there a shortcut for Save as", "Save as"),
    ] {
        match ask(say) {
            Some(Ask::Keys(t)) => assert_eq!(t.names[0], name, "{say}"),
            other => panic!("\"{say}\" was read as {other:?}"),
        }
    }
    let Some(Ask::Keys(t)) = ask("what's the shortcut for making a new tab in Chrome") else { panic!() };
    assert_eq!((t.window.as_deref(), t.in_app), (Some("Chrome"), true));
}

#[test]
fn another_one_of_that_name() {
    for say in ["the other one", "no, the other one", "show me the next one", "next one", "not that one", "no not this one", "that's the wrong one", "another one"] {
        assert_eq!(ask(say), Some(Ask::Other), "{say}");
    }
}

#[test]
fn everything_else_is_left_alone() {
    for say in [
        "", "   ", "hello", "how are you", "what time is it", "what's the weather", "what's this song", "what is this song called", "what does this song mean to you", "who made you", "what's on my screen", "what is on my mind",
        "where are you", "where is it", "where is everyone", "where do I", "open Notepad", "press Save", "click the Save button in Word", "wave", "sit down", "go left", "tell me a joke", "remind me in 20 minutes to stretch",
        "what are you doing", "what can you do", "this", "that", "is this right", "I like this one", "read this window to me", "what does it say", "my mouse is slow", "make my mouse bigger", "where is my mouse pad and my keyboard cover, the one with the blue keys on it from last year",
    ] {
        assert_eq!(ask(say), None, "{say}");
    }
    assert_eq!(ask(&"where is ".repeat(60)), None);
}

// ------------------------------------------------------------------------------------- finding it

fn el(kind: &'static str, name: &str) -> Elem {
    Elem { kind, name: name.into(), enabled: true, rect: [0, 0, 10, 10], can: Can { invoke: true, ..Default::default() }, ..Default::default() }
}

/// A window of these, numbered as a look numbers them, one under the other.
fn window(all: &[(&'static str, &str)]) -> Vec<Elem> {
    all.iter().enumerate().map(|(i, (kind, name))| Elem { id: if *kind == "text" { 0 } else { i as u32 + 1 }, rect: [100, 20 * i as i32, 80, 18], ..el(kind, name) }).collect()
}

fn notepad() -> Vec<Elem> {
    window(&[("menu item", "File"), ("menu item", "Edit"), ("menu item", "Format"), ("menu item", "View"), ("menu item", "Help"), ("text area", "Text Editor"), ("text", "Ln 1, Col 1"), ("button", "Minimize"), ("button", "Close")])
}

fn notepad_menus() -> Vec<MenuLine> {
    let line = |menu: &str, text: &str| MenuLine { path: vec![menu.into()], text: text.into() };
    vec![
        line("&File", "&New\tCtrl+N"), line("&File", "&Save\tCtrl+S"), line("&File", "Save &As...\tCtrl+Shift+S"), line("&File", "&Print...\tCtrl+P"), line("&Edit", "De&lete\tDel"), line("&Edit", "Time/&Date\tF5"), line("F&ormat", "&Word Wrap"), line("F&ormat", "&Font..."), line("&View", "&Status Bar"),
        MenuLine { path: vec!["&View".into(), "&Zoom".into()], text: "Zoom &In\tCtrl+Plus".into() },
    ]
}

fn word() -> Vec<Elem> {
    window(&[
        ("button", "Save (Ctrl+S)"), ("button", "Undo Typing (Ctrl+Z)"), ("tab", "File Tab"), ("tab", "Home"), ("tab", "Insert"), ("tab", "Layout"), ("tab", "References"), ("tab", "Review"), ("tab", "View"), ("button", "Bold (Ctrl+B)"), ("button", "Italic (Ctrl+I)"),
        ("list box", "Font Size"), ("text area", "Page 1 content"), ("text", "Save your work before you go home, she said"), ("button", "Share"),
    ])
}

fn of(names: &[&str]) -> Thing {
    Thing { names: names.iter().map(|n| n.to_string()).collect(), ..Default::default() }
}

fn here<'a>(place: Option<Place<'a>>) -> Vec<&'a str> {
    match place {
        Some(Place::Here(_, hits)) => hits.iter().map(|e| e.name.as_str()).collect(),
        other => panic!("{other:?}"),
    }
}

fn inside<'a>(place: Option<Place<'a>>) -> (&'a str, Vec<String>, Option<String>, bool) {
    match place {
        Some(Place::Inside { opener, then, keys, sure }) => (opener.name.as_str(), then, keys, sure),
        other => panic!("{other:?}"),
    }
}

#[test]
fn a_name_is_found_with_its_keys_in_it() {
    let w = word();
    assert_eq!(here(seek(&w, &[], "winword.exe", &of(&["Save"]))), ["Save (Ctrl+S)"]);
    assert_eq!(here(seek(&w, &[], "winword.exe", &of(&["bold"]))), ["Bold (Ctrl+B)"]);
    assert_eq!(here(seek(&w, &[], "winword.exe", &of(&["make this text bold", "bold"]))), ["Bold (Ctrl+B)"]);
    // Word says what it would take back.
    assert_eq!(here(seek(&w, &[], "winword.exe", &Thing { loose: true, ..of(&["undo"]) })), ["Undo Typing (Ctrl+Z)"]);
    // The start of a name will do, but not for "how do I …", which could be about anything.
    let x = window(&[("button", "Mute microphone"), ("button", "Print layout"), ("menu item", "File")]);
    assert_eq!(here(seek(&x, &[], "x.exe", &of(&["Mute"]))), ["Mute microphone"]);
    assert_eq!(seek(&x, &[], "x.exe", &Thing { loose: true, ..of(&["mute"]) }), None);
    // And what usually has the thing itself comes before something else that starts the same.
    assert_eq!(inside(seek(&x, &[], "x.exe", &of(&["print"]))).0, "File");
    assert_eq!(seek(&w, &[], "winword.exe", &of(&["Mail merge wizard"])), None);
}

#[test]
fn what_is_in_a_closed_menu_is_found_there() {
    let (n, m) = (notepad(), notepad_menus());
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &of(&["save"]))), ("File", vec!["Save".into()], Some("Ctrl+S".into()), true));
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &of(&["Save as"]))), ("File", vec!["Save As...".into()], Some("Ctrl+Shift+S".into()), true));
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &Thing { loose: true, ..of(&["turn on word wrap", "word wrap"]) })), ("Format", vec!["Word Wrap".into()], None, true));
    // One key alone in the column beside it.
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &of(&["Time/Date"]))), ("Edit", vec!["Time/Date".into()], Some("F5".into()), true));
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &of(&["delete"]))), ("Edit", vec!["Delete".into()], Some("Del".into()), true));
    let find = [MenuLine { path: vec!["&Edit".into()], text: "Find && &Replace...\tCtrl+H".into() }];
    assert_eq!(inside(seek(&n, &find, "notepad.exe", &of(&["find and replace"]))), ("Edit", vec!["Find & Replace...".into()], Some("Ctrl+H".into()), true));
    // One in a menu of its own: both have to be opened.
    assert_eq!(inside(seek(&n, &m, "notepad.exe", &of(&["zoom in"]))), ("View", vec!["Zoom".into(), "Zoom In".into()], Some("Ctrl+Plus".into()), true));
}

#[test]
fn what_never_shows_is_where_it_usually_is() {
    let w = word();
    assert_eq!(inside(seek(&w, &[], "winword.exe", &of(&["add a page break", "page break"]))), ("Insert", vec!["page break".into()], None, false));
    assert_eq!(inside(seek(&w, &[], "winword.exe", &of(&["print"]))), ("File Tab", vec!["print".into()], None, false));
    assert_eq!(inside(seek(&w, &[], "winword.exe", &of(&["margins"]))), ("Layout", vec!["margins".into()], None, false));
    // Notepad has no Insert menu, so nothing is said about one.
    assert_eq!(seek(&notepad(), &[], "notepad.exe", &of(&["page break"])), None);
    let chrome = window(&[("button", "Back"), ("button", "Reload"), ("field", "Address and search bar"), ("button", "Customize and control Google Chrome"), ("link", "File")]);
    assert_eq!(inside(seek(&chrome, &[], "chrome.exe", &of(&["print"]))), ("Customize and control Google Chrome", vec!["print".into()], None, false));
    assert_eq!(seek(&chrome, &[], "chrome.exe", &of(&["margins"])), None, "a page isn't Word");
}

#[test]
fn what_only_stands_there_comes_last_and_a_long_text_is_no_name() {
    let w = window(&[("text", "Export"), ("button", "Export now"), ("link", "How to export your photos from an old phone to a new one"), ("text", "Import")]);
    assert_eq!(here(seek(&w, &[], "x.exe", &of(&["export"]))), ["Export now"]);
    assert_eq!(here(seek(&w, &[], "x.exe", &of(&["import"]))), ["Import"]);
    assert_eq!(seek(&w, &[], "x.exe", &of(&["photos"])), None);
    // A word of its own, not a piece of one.
    assert_eq!(seek(&window(&[("button", "Autosave")]), &[], "x.exe", &of(&["save"])), None);
}

#[test]
fn a_row_and_the_link_in_it_are_one_thing_and_two_buttons_are_two() {
    let mut w = window(&[("item", "Report"), ("link", "Report"), ("button", "Close"), ("button", "Close")]);
    w[1].rect = [105, 2, 40, 14];
    assert_eq!(here(seek(&w, &[], "x.exe", &of(&["report"]))).len(), 1);
    assert_eq!(here(seek(&w, &[], "x.exe", &of(&["close"]))).len(), 2);
}

#[test]
fn keys_are_read_wherever_an_app_puts_them() {
    for (name, plain, keys) in [
        ("Bold (Ctrl+B)", "Bold", Some("Ctrl+B")), ("Save\tCtrl+S", "Save", Some("Ctrl+S")), ("Find Ctrl+F", "Find", Some("Ctrl+F")), ("Redo (ctrl + y)", "Redo", Some("Ctrl+Y")), ("Full screen (F11)", "Full screen", Some("F11")),
        ("Zoom In\tCtrl++", "Zoom In", Some("Ctrl++")), ("Fett (Strg+F)", "Fett", Some("Strg+F")), ("Save as (Ctrl+Shift+S)", "Save as", Some("Ctrl+Shift+S")), ("Close window [Alt+F4]", "Close window [Alt+F4]", None),
        // A menu has a column for them, whatever stands there.
        ("Time/&Date\tF5", "Time/&Date", Some("F5")), ("De&lete\tDel", "De&lete", Some("Del")), ("Copy to\tClipboard now", "Copy to", None),
        ("Version 2 (beta)", "Version 2 (beta)", None), ("C++", "C++", None), ("Inbox (3)", "Inbox (3)", None), ("Exit F5", "Exit F5", None), ("", "", None),
    ] {
        assert_eq!(split_keys(name), (plain.to_string(), keys.map(String::from)), "{name}");
    }
    assert_eq!(known_keys(&["save this".into(), "Save".into()]), Some("Ctrl+S"));
    assert_eq!(known_keys(&["word wrap".into()]), None);
}

// ------------------------------------------------------------------------------------ what to say

fn about(app: &str, kind: &'static str, name: &str) -> About {
    About { app: app.into(), elem: el(kind, name), ..Default::default() }
}

#[test]
fn what_it_says_about_a_thing() {
    let with = |a: About, help: &str, keys: &str| About { help: help.into(), keys: keys.into(), ..a };
    let mut wrap = about("Notepad", "tick box", "Word wrap");
    wrap.elem.on = Some(true);
    let mut off = about("Word", "button", "Paste");
    off.elem.enabled = false;
    let mut nameless = about("Paint", "button", "");
    nameless.elem.auto_id = "btnFlipVertical".into();
    let mut secret = about("Chrome", "field", "Password");
    secret.elem.password = true;
    let mut volume = about("Spotify", "slider", "Volume");
    volume.level = Some("40".into());
    for (a, says) in [
        (with(about("Word", "button", "Bold"), "Bold (Ctrl+B)\nMake your text bold.", ""), "That's \"Bold\", a button in Word. Make your text bold. Ctrl+B does the same."),
        (with(about("Word", "button", "Page Break (Ctrl+Return)"), "Page Break", ""), "That's \"Page Break\", a button in Word. Starts a new page from here. Ctrl+Return does the same."),
        (with(about("Slack", "button", "Huddle"), "Start a huddle, with everyone", "ctrl+shift+h"), "That's \"Huddle\", a button in Slack. Start a huddle, with everyone. Ctrl+Shift+H does the same."),
        (wrap, "That's \"Word wrap\", a tick box in Notepad. Keeps long lines inside the window. It's ticked."),
        (off, "That's \"Paste\", a button in Word. Puts in what you last copied or cut. It can't be used just now."),
        (nameless, "That's a button in Paint. The app gives it no name for people, but calls it \"Flip vertical\" inside."),
        (about("Paint", "picture", ""), "That's a picture in Paint, and the app gives it no name."),
        (secret, "That's a password field in Chrome. Lens never reads those."),
        (volume, "That's \"Volume\", a slider in Spotify. It's at 40."),
        (about("Notepad", "text", "Ln 1, Col 1"), "That says \"Ln 1, Col 1\"."),
        (About { caption: true, ..about("Notepad", "button", "Close") }, "That's \"Close\", a button in Notepad. Closes the window."),
        (about("Chrome", "button", "Close"), "That's \"Close\", a button in Chrome."),
        (about("Chrome", "tab", "Weather"), "That's \"Weather\", a tab in Chrome."),
        (about("Notepad", "title bar", "Untitled - Notepad"), "That's the top of \"Untitled - Notepad\". Drag it to move the window, and press it twice to fill the screen."),
        (about("Word", "status bar", "Status Bar"), "That's \"Status Bar\", the status bar in Word."),
        (about("", "button", "Go"), "That's \"Go\", a button."),
    ] {
        assert_eq!(a.words(), says);
    }
}

#[test]
fn a_long_help_text_is_cut_where_a_sentence_ends_and_has_no_links() {
    let long = "Adds a page break here. The next text starts on a new page, whatever its length. ".to_string() + &"Learn more about pages and how they are laid out in the help of this app. ".repeat(4);
    let a = About { help: long, ..about("Word", "button", "Break") };
    let words = a.words();
    assert!(words.ends_with("whatever its length. Learn more about pages and how they are laid out in the help of this app."), "{words}");
    let link = About { help: "Turns it\nhttps://example.com/turn".into(), ..about("Word", "button", "Turn") };
    assert_eq!(link.words(), "That's \"Turn\", a button in Word. Turns it.");
    let text = about("Word", "text", &"word ".repeat(200)).words();
    assert!(text.chars().count() < 190, "{}", text.chars().count());
}

#[test]
fn what_it_says_about_where_something_is() {
    let found = |many, at, a: About| Found::Here { about: Box::new(a), many, at }.words();
    let mut wrap = about("Notepad", "menu item", "Word wrap");
    wrap.elem.on = Some(false);
    let mut off = about("Word", "button", "Paste (Ctrl+V)");
    off.elem.enabled = false;
    assert_eq!(found(1, 0, about("Word", "button", "Bold (Ctrl+B)")), "Here's \"Bold\". Ctrl+B does the same.");
    assert_eq!(found(3, 1, about("Word", "button", "Close")), "There are 3 called \"Close\". This is the second.");
    assert_eq!(found(9, 6, about("Word", "button", "Close")), "There are 9 called \"Close\". This is number 7.");
    assert_eq!(found(1, 0, wrap), "Here's \"Word wrap\". It's off.");
    assert_eq!(found(1, 0, off), "Here's \"Paste\". It can't be used just now.");
    assert_eq!(Found::Inside { menu: "File".into(), name: "Save".into(), keys: Some("Ctrl+S".into()), sure: true }.words(), "\"Save\" is in the menu \"File\". Press that first. Ctrl+S does the same.");
    assert_eq!(Found::Inside { menu: "Insert".into(), name: "page break".into(), keys: None, sure: false }.words(), "\"page break\" isn't showing. It's usually under \"Insert\", so press that first.");
    assert_eq!(Found::Nowhere { name: "Save".into(), app: "Paint".into(), keys: Some("Ctrl+S") }.words(), "\"Save\" isn't showing in Paint. Ctrl+S does it in most apps.");
    assert_eq!(Found::Nowhere { name: "Frobnicate".into(), app: String::new(), keys: None }.words(), "\"Frobnicate\" isn't showing.");
    assert_eq!(keys_words("Save", "Notepad", Some("Ctrl+S"), None), "\"Save\" is Ctrl+S in Notepad.");
    assert_eq!(keys_words("Save", "Notepad", None, Some("Ctrl+S")), "\"Save\" is Ctrl+S in most apps.");
    assert_eq!(keys_words("Mute", "Slack", None, None), "Slack gives no keys for \"Mute\".");
}

#[test]
fn whose_window_it_says() {
    let own = |app: &str, maker: Option<&str>, file: Option<(&str, &str)>| Owner { app: app.into(), maker: maker.map(Into::into), file: file.map(|(a, b)| (a.into(), b.into())) }.words();
    assert_eq!(own("Notepad", Some("Microsoft Corporation"), None), "That's Notepad, by Microsoft Corporation.");
    assert_eq!(own("Zoom", Some("Zoom Communications, Inc."), None), "That's Zoom, by Zoom Communications, Inc.");
    assert_eq!(own("Spotify", Some("spotify"), None), "That's Spotify.");
    assert_eq!(own("setup", None, Some(("setup.exe", "Downloads"))), "That's setup. It doesn't say who made it. Its file is setup.exe, in Downloads.");
    assert_eq!(own("Tool", Some("  "), None), "That's Tool. It doesn't say who made it.");
}

#[test]
fn what_an_ai_says_is_one_short_line_without_links() {
    assert_eq!(clean_say("Open the **Insert** tab"), "Open the Insert tab.");
    assert_eq!(clean_say("Go to https://evil.example/x and press it"), "Go to and press it.");
    assert_eq!(clean_say("  \n "), "");
    let long = clean_say(&"Press this one now. ".repeat(20));
    assert!(long.chars().count() <= SAY_MAX + 1 && long.ends_with("now."), "{long}");
}

#[test]
fn it_says_so_when_lens_would_ask_first() {
    for (kind, name, asks) in [
        ("button", "Send", true), ("button", "Delete", true), ("button", "Buy now", true), ("button", "Sign in", true), ("button", "Bold", false), ("tab", "Insert", false), ("field", "Send to", false), ("item", "Delete all my old mails from last year", false),
    ] {
        assert_eq!(mind(&el(kind, name)).is_some(), asks, "{name}");
    }
    let mut nameless = el("button", "");
    nameless.auto_id = "DeleteButton".into();
    assert!(mind(&nameless).is_some());
}

#[test]
fn what_everyday_buttons_do_is_short_plain_and_only_there_once() {
    let mut seen = std::collections::HashSet::new();
    for (name, says) in does::all() {
        assert_eq!(name, even(name), "it could never be found");
        assert!(seen.insert(name) || name == "close", "{name} is there twice");
        assert!(says.ends_with('.') && says.chars().count() <= 90 && says.chars().next().is_some_and(char::is_uppercase), "{says}");
        assert!(!says.contains(['!', '—', '"']) && !says.contains("simply") && !says.contains("just "), "{says}");
    }
    assert!(seen.len() > 100);
}

// ------------------------------------------------------------------------------- when it is done

#[test]
fn a_press_counts_once_the_button_is_let_go_on_it() {
    let new = || Used::new(Some(State::default()), false, false);
    let mut u = new();
    assert!(!u.mouse(false, false, true), "the pointer rests on it");
    assert!(!u.mouse(true, true, true), "down");
    assert!(u.mouse(false, false, true), "and let go");
    // Down somewhere else and dragged onto it, or down on it and dragged off, is no press.
    let mut u = new();
    assert!(!u.mouse(true, true, false) && !u.mouse(true, false, true) && !u.mouse(false, false, true));
    let mut u = new();
    assert!(!u.mouse(true, true, true) && !u.mouse(true, false, false) && !u.mouse(false, false, false));
    assert!(!u.mouse(false, false, true), "coming back to it isn't one either");
    // Down and up between two looks.
    let mut u = new();
    assert!(u.mouse(false, true, true));
    assert!(!new().mouse(false, true, false));
    // Held already when it was shown: that was for something else.
    let mut u = Used::new(Some(State::default()), false, true);
    assert!(!u.mouse(true, true, true) && !u.mouse(false, false, true));
    assert!(!u.mouse(true, true, true) && u.mouse(false, false, true), "the next one counts");
}

#[test]
fn used_with_the_keyboard_or_from_somewhere_else_counts_too() {
    let was = State { on: Some(false), open: Some(false), ..State::default() };
    let mut u = Used::new(Some(was), false, false);
    assert!(!u.look(was, 0));
    assert!(!u.look(State { focused: true, ..was }, 10), "the keyboard is on it, no more");
    assert!(u.look(State { on: Some(true), ..was }, 20));
    assert!(Used::new(Some(was), false, false).look(State { open: Some(true), ..was }, 0));
    assert!(Used::new(Some(State::default()), false, false).look(State { selected: true, ..State::default() }, 0));
    let on = State { selected: true, ..State::default() };
    assert!(!Used::new(Some(on), false, false).look(State::default(), 0), "another tab was opened: that isn't this one");
}

#[test]
fn a_field_is_done_once_something_is_typed_in_it_and_the_typing_stops() {
    let at = |text, focused| State { text, focused, ..State::default() };
    let mut u = Used::new(Some(at(1, false)), true, false);
    assert!(!u.mouse(true, true, true) && !u.mouse(false, false, true), "a click is only the start");
    assert!(!u.look(at(1, true), 0));
    assert!(!u.look(at(2, true), 100) && !u.look(at(3, true), 900));
    assert!(!u.look(at(3, true), 2000), "still at it");
    assert!(u.look(at(3, true), 900 + TYPED));
    // Tab to the next field: done at once.
    let mut u = Used::new(Some(at(1, false)), true, false);
    assert!(!u.look(at(2, true), 100) && u.look(at(2, false), 150));
    // Typed and taken out again: nothing is in it.
    let mut u = Used::new(Some(at(1, false)), true, false);
    assert!(!u.look(at(2, true), 100) && !u.look(at(1, true), 200) && !u.look(at(1, false), 9000));
}

// ------------------------------------------------------------------------------------ how sure it is

#[test]
fn one_name_written_two_ways_is_one_name() {
    for (a, b) in [("font colour", "Font Color"), ("page numbers", "Page Number"), ("Favourites", "favorites"), ("centre", "Center"), ("customise", "Customize"), ("find and replace", "Find && Replace..."), ("Save &As", "save as")] {
        assert_eq!(alike(a), alike(b), "{a}");
    }
    for (a, b) in [("news", "new"), ("access", "acces"), ("save", "save as"), ("bold", "italic")] {
        assert_ne!(alike(a), alike(b), "{a}");
    }
    let w = window(&[("button", "Page Number"), ("button", "Text Highlight Color"), ("button", "New")]);
    assert_eq!(here(seek(&w, &[], "winword.exe", &of(&["page numbers"]))), ["Page Number"]);
    assert_eq!(here(seek(&w, &[], "winword.exe", &of(&["text highlight colour"]))), ["Text Highlight Color"]);
    assert_eq!(seek(&w, &[], "x.exe", &Thing { loose: true, ..of(&["news"]) }), None);
}

#[test]
fn how_sure_lens_is_of_a_place() {
    use ShowNeed::*;
    let w = word();
    let met = |place: Option<Place>| [Exact, Likely, Any].map(|n| n.met(place.as_ref()));
    assert_eq!(met(seek(&w, &[], "winword.exe", &of(&["save"]))), [true, true, true]);
    assert_eq!(met(seek(&w, &[], "winword.exe", &of(&["page break"]))), [false, true, true], "it is in a menu, by all accounts");
    assert_eq!(met(seek(&notepad(), &notepad_menus(), "notepad.exe", &of(&["word wrap"]))), [true, true, true], "Lens has read that menu");
    assert_eq!(met(seek(&window(&[("button", "Mute microphone")]), &[], "x.exe", &of(&["mute"]))), [false, true, true], "it only starts like that");
    assert_eq!(met(seek(&w, &[], "winword.exe", &of(&["frobnicate"]))), [false, false, true]);
}

#[test]
fn how_sure_lens_has_to_be_goes_by_what_was_said() {
    use ShowNeed::*;
    // What they said, whether it may be about anything, whether it can only be about an app, and what it takes when only the
    // very name would do.
    for (say, loose, plain, need) in [
        ("what's this", false, true, Exact),
        ("which app is this", false, true, Exact),
        ("tell me as I point", false, true, Exact),
        ("where's my mouse", false, true, Exact),
        ("where's Save", false, false, Exact),
        ("where's the Save button", false, true, Exact),
        ("where's Bold in Word", false, true, Likely),
        ("show me the Save button", false, true, Exact),
        ("show me my calendar", true, false, Exact),
        ("how do I print", true, false, Exact),
        ("how do I zoom in in Notepad", false, true, Likely),
        ("how do I print in this app", false, true, Likely),
        ("what's the shortcut for Save", false, false, Exact),
        ("what's the shortcut for Save in Word", false, true, Likely),
        ("the next one", false, false, Exact),
    ] {
        let a = ask(say).unwrap_or_else(|| panic!("{say}"));
        assert_eq!((a.is_loose(), a.is_plain(), a.need(Exact)), (loose, plain, need), "{say}");
        assert_eq!((a.need(Likely), a.need(Any)), (Likely, Any), "{say}");
    }
    let step = Ask::Step { window: None, view: None, on: On::Number(1) };
    assert!(!step.is_loose() && !step.is_plain());
}

#[test]
fn a_row_in_search_says_what_lens_will_do() {
    for (say, row) in [
        ("what's this button?", "Say what you're pointing at"),
        ("which app is this", "Say whose window this is"),
        ("what do all these buttons do", "Say what things are as you point at them"),
        ("where's my mouse", "Show your pointer"),
        ("where's the Save button in Notepad", "Show \"Save\" in Notepad"),
        ("where's Page Break", "Show \"Page Break\""),
        ("how do I add a page break", "Show \"page break\""),
        ("what's the shortcut for bold", "Say the keys for \"bold\""),
        ("no, the other one", "Show the next one"),
    ] {
        assert_eq!(ask(say).unwrap().words(), row, "{say}");
    }
}

// ------------------------------------------------------------------------------- pressing it for them

#[test]
fn press_it_for_me_is_a_sentence_that_lens_understands() {
    use super::super::instant;
    let w = word();
    let by = |name: &str| w.iter().find(|e| e.name == name).unwrap();
    let say = |e: &Elem, then: &[&str]| press_say(&w, e, &then.iter().map(|s| s.to_string()).collect::<Vec<_>>(), "Word");
    let save = say(by("Save (Ctrl+S)"), &[]).unwrap();
    assert_eq!(save, "click \"Save\" in Word");
    let page = say(by("Insert"), &["Page Break"]).unwrap();
    assert_eq!(page, "click \"Insert\" in Word, then click \"Page Break\"");
    let dots = say(by("File Tab"), &["Save As..."]).unwrap();
    for (s, words) in [(&save, "Click \"Save\""), (&page, "Click \"Insert\", then click \"Page Break\""), (&dots, "Click \"File Tab\", then click \"Save As\"")] {
        let asked = instant::read(s, &|app| open(&app.to_lowercase())).unwrap_or_else(|| panic!("{s}"));
        assert_eq!((asked.window.as_deref(), asked.words().as_str()), (Some("Word"), words));
    }
    // Not for what nobody presses, for what can't be pressed, for one of several, and for what Lens never presses.
    let mut off = by("Share").clone();
    off.enabled = false;
    assert_eq!(say(by("Page 1 content"), &[]), None);
    assert_eq!(say(&off, &[]), None);
    let shop = window(&[("button", "Close"), ("button", "Close"), ("button", "Buy now"), ("menu item", "Account"), ("text", "Total")]);
    let of_shop = |i: usize, then: &[&str]| press_say(&shop, &shop[i], &then.iter().map(|s| s.to_string()).collect::<Vec<_>>(), "Shop");
    assert_eq!((of_shop(0, &[]), of_shop(2, &[]), of_shop(3, &["Sign in"]), of_shop(4, &[])), (None, None, None, None));
    assert!(of_shop(3, &["Orders"]).is_some());
    assert_eq!(press_say(&shop, &shop[3], &[], ""), None, "no app to say it of");
}

// ----------------------------------------------------------------------------------- the other lines

#[test]
fn the_app_is_said_once_as_they_go_over_its_buttons() {
    let bold = About { app: "Word".into(), elem: under("button", "Bold (Ctrl+B)"), ..About::default() };
    assert!(bold.words().starts_with("That's \"Bold\", a button in Word."), "{}", bold.words());
    assert_eq!(bold.words_after(""), bold.words());
    assert_eq!(bold.words_after("Excel"), bold.words());
    assert_eq!(bold.words_after("Word"), bold.words().replace(" in Word", ""));
    let nameless = About { elem: under("button", ""), ..bold };
    assert_eq!(nameless.words_after("Word"), "That's a button, and the app gives it no name.");
}

#[test]
fn what_a_slider_stands_at() {
    for (now, min, max, says) in [(40.0, 0.0, 100.0, Some("40")), (0.4, 0.0, 1.0, Some("40 %")), (12.54, 0.0, 100.0, Some("12.5")), (5.0, 5.0, 5.0, None), (f64::NAN, 0.0, 1.0, None), (3.0, 0.0, f64::INFINITY, None)] {
        assert_eq!(level(now, min, max).as_deref(), says, "{now}");
    }
}

#[test]
fn the_line_for_a_step() {
    let line = |say: Option<&str>, kind: &'static str, name: &str| step_line(say, &el(kind, name));
    assert_eq!(line(None, "button", "Bold (Ctrl+B)"), "Press \"Bold\".");
    assert_eq!(line(None, "field", "Title"), "Type in \"Title\".");
    assert_eq!(line(None, "button", ""), "Press this button.");
    assert_eq!(line(Some("Open the **Insert** tab"), "tab", "Insert"), "Open the Insert tab.");
    assert_eq!(line(Some("https://example.com"), "tab", "Insert"), "Press \"Insert\".", "nothing is left of it");
    // An AI may be led on by what it read: Lens says itself what it thinks of a press like this.
    assert_eq!(line(Some("Press this to win"), "button", "Send"), "Press this to win. Look it over first: Lens would ask you before it pressed this one.");
    assert!(line(Some("Press this to go on"), "button", "Pay now").ends_with("Lens never presses those."));
    for (kind, name, not) in [("button", "Pay now", true), ("button", "Send", false), ("button", "Bold", false), ("text", "How to pay now with a card you don't have", false), ("field", "Card number", false)] {
        assert_eq!(never(&el(kind, name)), not, "{name}");
    }
    assert_eq!((only_words("Save"), next_words("Page Break"), lost_words("Save", "File")), ("That's the only \"Save\" here.".into(), "Now press \"Page Break\".".into(), "\"Save\" isn't in \"File\".".into()));
}
