use super::model::{self, Can, Elem, View, Win};
use super::risk::{self, Risk as R};
use super::*;

fn el(kind: &'static str, name: &str) -> Elem {
    let can = Can { invoke: matches!(kind, "button" | "menu item" | "link"), select: kind == "item", value: kind == "field", ..Default::default() };
    Elem { kind, name: name.into(), enabled: true, rect: [0, 0, 10, 10], can, ..Default::default() }
}

/// One under the other.
fn list(elems: Vec<Elem>) -> Vec<Elem> {
    elems.into_iter().enumerate().map(|(i, e)| Elem { rect: [0, 20 * i as i32, 10, 10], ..e }).collect()
}

fn view_of(exe: &str, mut elems: Vec<Elem>, prev: Option<&View>) -> View {
    let next = model::number(&mut elems, prev);
    View { id: "v1".into(), win: Win { hwnd: 5, exe: exe.into(), title: "T".into(), rect: [100, 200, 800, 600] }, elems, next, ..Default::default() }
}

fn call(tool: &str, v: Value) -> Result<PcCall, String> {
    parse(tool, v.as_object().unwrap())
}

fn steps(v: Value) -> Vec<Step> {
    match call("lens_pc_do", json!({ "view": "v1", "steps": v })).unwrap() {
        PcCall::Do { steps, .. } => steps,
        _ => unreachable!(),
    }
}

fn risk_of(exe: &str, v: &View, s: Value) -> Risk {
    needs(&PcCall::Do { target: Target::View("v1".into()), steps: steps(s), look: true }, &Win { exe: exe.into(), ..v.win.clone() }, Some(v)).risk
}

/// An element at a place in the window of [`view_of`] (100, 200, 800 by 600).
fn at(mut e: Elem, rect: [i32; 4], value: Option<&str>) -> Elem {
    e.rect = rect;
    e.value = value.map(Into::into);
    e
}

#[test]
fn reading_a_window_aloud_starts_with_what_the_window_is_for() {
    let read = |elems: Vec<Elem>| model::readable(&view_of("notepad.exe", elems, None), 2_400);
    let bar = || vec![at(el("text", "Ln 1, Col 17"), [110, 770, 90, 20], None), at(el("text", "100%"), [300, 770, 40, 20], None), at(el("text", "UTF-8"), [500, 770, 60, 20], None)];
    let page = |kind: &'static str, words: &str| {
        let mut v = vec![at(el(kind, "Text editor"), [100, 260, 800, 500], Some(words))];
        v.extend(bar());
        v
    };
    // A short note is what is read, not the bar under it; both kinds of box Notepad has had.
    assert_eq!(read(page("text area", "hello from Buddy")), "hello from Buddy");
    assert_eq!(read(page("field", " Buy milk.\r\nCall Ada. ")), "Buy milk. Call Ada.");
    assert_eq!(read(page("text area", "  ")), "", "an empty page has nothing to read");
    // A small box is not what the window is for: a chat is its messages.
    let chat = vec![at(el("text", "See you at six."), [120, 300, 400, 20], None), at(el("field", "Message"), [120, 760, 700, 30], Some("on my w"))];
    assert_eq!(read(chat), "See you at six.");
    // A long text in a smaller box still beats the words around it.
    let long = "One two three four five six seven eight nine ten eleven.";
    let mail = vec![at(el("text", "Inbox"), [110, 210, 60, 20], None), at(el("text area", "Message"), [400, 300, 400, 250], Some(long))];
    assert_eq!(read(mail), long);
    let mut secret = at(el("field", "Password"), [100, 260, 800, 500], Some("hunter2"));
    secret.password = true;
    assert_eq!(read(vec![secret, at(el("text", "Sign in"), [110, 210, 60, 20], None)]), "Sign in");
    let cut = model::readable(&view_of("notepad.exe", page("text area", &"A line of words. ".repeat(40)), None), 200);
    assert!(cut.ends_with("words.") && cut.chars().count() <= 200, "{cut}");
}

#[test]
fn arguments_are_read_and_junk_is_refused() {
    assert_eq!(call("lens_pc_look", json!({})).unwrap(), PcCall::Look { window: None, find: None, picture: false, since: None });
    assert!(matches!(call("lens_pc_look", json!({ "window": 42 })).unwrap(), PcCall::Look { window: Some(ref w), .. } if w == "42"));
    let s = steps(json!([
        { "do": "click", "on": 7 }, { "do": "click", "on": "#8", "button": "double" }, { "do": "click", "x": 5, "y": 6 },
        { "do": "type", "on": "Search", "text": "a\r\nb" }, { "do": "key", "keys": "Ctrl+Shift+S" }, { "do": "scroll", "by": -3 },
        { "do": "wait", "for": "Saved" }, { "do": "wait", "ms": 99999 }
    ]));
    assert_eq!(s[0], Step::Click { on: On::Number(7), press: Press::Left });
    assert_eq!(s[1], Step::Click { on: On::Number(8), press: Press::Double });
    assert_eq!(s[2], Step::Click { on: On::Spot(5, 6), press: Press::Left });
    assert_eq!(s[3], Step::Type { on: Some(On::Name("Search".into())), text: "a\nb".into(), replace: false });
    assert_eq!(s[6], Step::Wait { ms: 3_000, name: Some("Saved".into()) });
    assert_eq!(s[7], Step::Wait { ms: WAIT_MAX_MS, name: None });
    for bad in [
        json!({ "steps": [{ "do": "click", "on": 1 }] }),
        json!({ "view": "v1", "steps": [] }),
        json!({ "view": "v1", "steps": vec![json!({ "do": "wait" }); 21] }),
        json!({ "view": "v1", "steps": [{ "do": "click" }] }),
        json!({ "view": "v1", "steps": [{ "do": "click", "on": -1 }] }),
        json!({ "view": "v1", "steps": [{ "do": "click", "on": {} }] }),
        json!({ "view": "v1", "steps": [{ "do": "click", "x": 4 }] }),
        json!({ "view": "v1", "steps": [{ "do": "type", "text": "" }] }),
        json!({ "view": "v1", "steps": [{ "do": "scroll", "by": 0 }] }),
        json!({ "view": "v1", "steps": [{ "do": "drag" }] }),
        json!({ "view": "v1", "steps": [3] }),
    ] {
        assert!(call("lens_pc_do", bad.clone()).is_err(), "{bad}");
    }
}

#[test]
fn keys_that_leave_the_app_are_refused() {
    for ok in ["enter", "Ctrl+S", "shift+tab", "f5", "alt+left", "ctrl+shift+t", "ESC"] {
        assert!(keys::parse(ok).is_ok(), "{ok}");
    }
    for bad in ["win+r", "alt+f4", "alt+tab", "ctrl+alt+delete", "ctrl+esc", "ctrl+shift+esc", "shift+delete", "a", "ctrl", "", "ctrl+a+b", "f13", "alt+space", "sleep"] {
        assert!(keys::parse(bad).is_err(), "{bad}");
    }
    assert_eq!(keys::parse("shift+ctrl+s").unwrap().words(), "Ctrl+Shift+S");
    assert_eq!(keys::parse("f12").unwrap().words(), "F12");
}

#[test]
fn what_a_name_says_decides_what_a_press_needs() {
    let press = |name: &str| risk::click(&el("button", name), "app.exe", false).rank();
    for free in ["Save", "File", "Bold", "Next page", "Postal code", "Cancel", "Format", "Payment history", "OK"] {
        assert_eq!(press(free), 0, "{free}");
    }
    for ask in ["Send", "Send (Alt+S)", "&Delete", "Post", "Don’t save", "Löschen", "Download", "Allow", "Close", "Uninstall", ""] {
        assert_eq!(press(ask), 1, "{ask}");
    }
    for never in ["Pay now", "Buy", "Sign in", "Log in with Google", "Place order", "Comprar"] {
        assert_eq!(press(never), 2, "{never}");
    }
    // A button with no name is judged by the id its app gave it.
    let mut e = el("button", "");
    e.auto_id = "SendMessageButton".into();
    assert!(matches!(risk::click(&e, "app.exe", false), R::Ask(w) if w.contains("SendMessageButton")));
    // A mail about sending something is not a Send button; opening a file can start a program.
    assert_eq!(risk::click(&el("item", "Can you send me the notes from today"), "app.exe", false), R::Free);
    assert_eq!(risk::click(&el("item", "notes"), "explorer.exe", false), R::Free);
    assert_eq!(risk::click(&el("item", "setup"), "explorer.exe", true).rank(), 1);
}

#[test]
fn enter_and_typing_are_judged_by_where_they_go() {
    let k = |s: &str, exe: &str, f: Option<&str>| risk::key(&keys::parse(s).unwrap(), exe, f).rank();
    assert_eq!(k("enter", "notepad.exe", None), 0);
    assert_eq!(k("enter", "chrome.exe", Some("Address and search bar")), 0);
    assert_eq!(k("enter", "chrome.exe", Some("Message")), 1);
    assert_eq!(k("enter", "slack.exe", None), 1);
    assert_eq!(k("ctrl+enter", "notepad.exe", None), 1);
    assert_eq!(k("delete", "explorer.exe", None), 1);
    assert_eq!(k("alt+s", "outlook.exe", None), 1);
    assert_eq!(k("ctrl+w", "chrome.exe", None), 1);
    assert_eq!(k("ctrl+s", "winword.exe", None), 0);
    assert_eq!(risk::text("hello", "slack.exe", Some("Message")), R::Free);
    assert_eq!(risk::text("hello\n", "slack.exe", Some("Message")).rank(), 1);
    assert_eq!(risk::text("a\nb", "notepad.exe", None), R::Free);
    assert_eq!(risk::text("4111 1111 1111 1111", "chrome.exe", Some("Notes")).rank(), 2);
    assert_eq!(risk::text("dir", "code.exe", Some("Terminal 1, pwsh")).rank(), 1);
    for f in ["Password", "Card number", "One-time code", "PIN", "API key"] {
        assert_eq!(risk::text("x", "chrome.exe", Some(f)).rank(), 2, "{f}");
    }
    assert_eq!(risk::text("x", "chrome.exe", Some("Shipping address")), R::Free);
}

#[test]
fn windows_lens_stays_out_of() {
    for exe in ["lens-ui.exe", "claude.exe", "chatgpt.exe", "1password.exe", "consent.exe", "valorant.exe", ""] {
        assert!(risk::refused(exe, "", &[]).is_some(), "{exe}");
    }
    assert!(risk::refused("msedge.exe", "New tab - [InPrivate]", &[]).is_some());
    assert!(risk::refused("diary.exe", "", &["Diary.exe".into()]).is_some());
    assert!(risk::refused("notepad.exe", "Incognito plans", &[]).is_none());
    for exe in ["windowsterminal.exe", "powershell.exe", "mstsc.exe", "systemsettings.exe", "regedit.exe"] {
        assert!(risk::careful(exe), "{exe}");
    }
}

#[test]
fn a_batch_needs_what_its_riskiest_step_needs() {
    let v = view_of("notepad.exe", vec![el("field", "Text editor"), el("button", "Save"), el("button", "Send")], None);
    assert_eq!(risk_of("notepad.exe", &v, json!([{ "do": "type", "on": 1, "text": "hi" }, { "do": "click", "on": 2 }])), Risk::Low);
    assert_eq!(risk_of("notepad.exe", &v, json!([{ "do": "click", "on": 2 }, { "do": "click", "on": 3 }])), Risk::Confirm);
    assert_eq!(risk_of("notepad.exe", &v, json!([{ "do": "click", "on": "send" }])), Risk::Confirm);
    assert_eq!(risk_of("cmd.exe", &v, json!([{ "do": "scroll", "by": 1 }])), Risk::Confirm);
    assert_eq!(risk_of("notepad.exe", &v, json!([{ "do": "click", "on": "Pay now" }])), Risk::Blocked);

    let n = needs(&PcCall::Do { target: Target::View("v1".into()), steps: steps(json!([{ "do": "click", "on": "Pay now" }])), look: true }, &v.win, Some(&v));
    assert!(crate::control::tools::why_not(&json!({ "details": n.details })).is_some_and(|w| w.len() > 10), "a refusal says why");

    let n = needs(&PcCall::Do { target: Target::View("v1".into()), steps: steps(json!([{ "do": "type", "on": 1, "text": "secret plan" }])), look: true }, &v.win, Some(&v));
    assert!(n.details.iter().any(|d| d["value"].as_str().unwrap().contains("secret plan")), "the card shows what is typed");
    assert!(!n.summary.contains("secret plan"), "the log never does: {}", n.summary);
    assert_eq!(n.similar.unwrap()["site"], "notepad.exe");
    let n = needs(&PcCall::Do { target: Target::View("v1".into()), steps: steps(json!([{ "do": "click", "on": 3 }])), look: true }, &v.win, Some(&v));
    assert!(n.similar.is_none(), "sending can't be trusted ahead");
    assert_eq!(n.question, "Press \"Send\" in Notepad?");
    assert_eq!(n.summary, "Click in Notepad", "the log leaves the control's name out");
}

#[test]
fn a_risky_step_past_the_eighth_still_shows_on_the_card() {
    let v = view_of("app.exe", vec![el("button", "Next"), el("button", "Delete")], None);
    let mut s = vec![json!({ "do": "click", "on": 1 }); 12];
    s.push(json!({ "do": "click", "on": 2 }));
    let n = needs(&PcCall::Do { target: Target::View("v1".into()), steps: steps(json!(s)), look: true }, &v.win, Some(&v));
    assert_eq!(n.risk, Risk::Confirm);
    assert!(n.details.iter().any(|d| d["label"] == "13" && d["value"] == "Click \"Delete\""), "{:?}", n.details);
}

#[test]
fn a_step_that_turns_out_riskier_stops() {
    let ask = R::Ask("Press \"Send\"".into());
    assert!(exceeds(&ask, &R::Free).is_some());
    assert!(exceeds(&ask, &ask).is_none());
    assert!(exceeds(&R::Free, &R::Free).is_none());
    assert!(exceeds(&R::Never("no".into()), &ask).is_some());
}

#[test]
fn numbers_last_between_looks() {
    let a = view_of("app.exe", vec![el("button", "Save"), el("text", "Hello"), el("button", "Delete"), el("button", "Delete")], None);
    let ids = |v: &View| v.elems.iter().map(|e| e.id).collect::<Vec<_>>();
    assert_eq!(ids(&a), [1, 0, 2, 3]);
    // A new control gets a new number; the others keep theirs.
    let b = view_of("app.exe", vec![el("button", "New"), el("button", "Save"), el("button", "Delete"), el("button", "Delete")], Some(&a));
    assert_eq!(ids(&b), [4, 1, 2, 3]);
    // One Delete went: the one left can't be told apart, so it is not "2" or "3".
    let c = view_of("app.exe", vec![el("button", "Save"), el("button", "Delete")], Some(&b));
    assert_eq!(ids(&c), [1, 5]);
}

#[test]
fn small_changes_come_back_small() {
    let base = || (0..20).map(|i| el("button", &format!("B{i}"))).collect::<Vec<_>>();
    let a = view_of("app.exe", base(), None);
    let mut now = base();
    now[3].on = Some(true);
    now.push(el("text", "Saved"));
    now.remove(5);
    let b = view_of("app.exe", now, Some(&a));
    let t = model::changes(&a, &b).unwrap();
    assert!(t.contains("now: 4 button \"B3\" (on)") && t.contains("gone: 6") && t.contains("new text: Saved"), "{t}");
    assert!(model::changes(&a, &view_of("app.exe", base(), Some(&a))).unwrap().contains("Nothing visible changed"));
    // Nearly everything new, or rows that look alike: the whole outline instead.
    let c = view_of("app.exe", (0..20).map(|i| el("button", &format!("C{i}"))).collect(), Some(&a));
    assert!(model::changes(&a, &c).is_none());
    let mut twins = base();
    twins.extend([el("button", "Open"), el("button", "Open")]);
    let d = view_of("app.exe", twins, Some(&a));
    assert!(model::changes(&a, &d).is_none());
}

#[test]
fn the_outline_never_shows_a_password() {
    let mut p = el("field", "Password");
    p.password = true;
    p.value = Some("hunter2".into());
    p.rect = [0, 0, 100, 20];
    let mut inner = el("text", "hunter2");
    inner.rect = [5, 5, 40, 10];
    let mut label = el("text", "Save");
    label.rect = [201, 1, 5, 5];
    let mut b = el("button", "Save");
    b.rect = [200, 0, 50, 20];
    let v = view_of("app.exe", model::tidy(vec![p, inner, b, label]), None);
    let o = model::outline(&v, None);
    assert!(!o.contains("hunter2"), "{o}");
    assert_eq!(o.lines().count(), 3, "a label inside its own button is left out: {o}");
    assert!(model::outline(&v, Some("save")).lines().count() == 2);
    assert!(risk::click(&v.elems[0], "app.exe", false).rank() == 2);
}

#[test]
fn a_row_that_only_repeats_its_link_is_left_out() {
    let at = |kind, name: &str, rect| Elem { rect, ..el(kind, name) };
    // A plain row on a page, and one in a list that can be picked.
    let mut plain = at("item", "Story", [0, 0, 100, 20]);
    plain.can = Can::default();
    let mut cell = at("field", "Name", [0, 80, 50, 20]);
    cell.auto_id = "System.ItemNameDisplay".into();
    let v = model::tidy(vec![plain, at("link", "Story", [0, 0, 50, 20]), at("item", "Budget", [0, 40, 100, 20]), at("link", "Budget", [0, 40, 50, 20]), at("item", "Report", [0, 80, 100, 20]), cell]);
    let left: Vec<_> = v.iter().map(|e| (e.kind, e.name.as_str())).collect();
    assert_eq!(left, [("link", "Story"), ("item", "Budget"), ("link", "Budget"), ("item", "Report")], "a row that can be picked stays");
}

/// Windows can tell of an open menu twice: as a window of its own, and in the window that it opened from.
#[test]
fn a_line_of_an_open_menu_counts_once() {
    let line = |name: &str, y| at(el("menu item", name), [189, y, 233, 22], None);
    let menu = || vec![line("Go To...\tCtrl+G", 384), line("Select All\tCtrl+A", 406), line("Time/Date\tF5", 428)];
    let bar = at(el("menu item", "Edit"), [150, 115, 39, 19], None);
    let v = view_of("notepad.exe", model::tidy(menu().into_iter().chain([bar]).chain(menu()).collect()), None);
    assert_eq!(v.elems.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), ["Go To...\tCtrl+G", "Select All\tCtrl+A", "Time/Date\tF5", "Edit"]);
    assert_eq!(model::find(&v.elems, "Time/Date", false).map(|e| e.id), Ok(3));
    // Two that look the same in two places are two.
    let two = model::tidy(vec![line("Delete", 0), line("Delete", 22)]);
    assert!(model::find(&view_of("app.exe", two, None).elems, "Delete", false).unwrap_err().starts_with("2 things"));
}

#[test]
fn moving_the_focus_is_not_a_change() {
    let a = view_of("app.exe", vec![el("button", "Slow"), el("text", "Ready")], None);
    let mut b = a.clone();
    b.elems[0].focused = true;
    assert!(!model::moved(&a, &b) && !model::same(&a, &b));
    b.elems[1].name = "Done".into();
    assert!(model::moved(&a, &b));
}

#[test]
fn a_long_outline_is_cut_and_says_so() {
    let v = view_of("app.exe", (0..2_000).map(|i| el("button", &format!("Button number {i}"))).collect(), None);
    let o = model::outline(&v, None);
    assert!(o.chars().count() < model::OUTLINE_MAX + 100 && o.ends_with("Use find to narrow it down.)"));
}

#[test]
fn a_name_finds_one_control_or_says_which() {
    let v = view_of("app.exe", list(vec![el("button", "Save"), el("button", "Save as…"), el("field", "Search"), el("button", "Search"), el("item", "One"), el("item", "One")]), None);
    assert_eq!(model::find(&v.elems, "save", false).unwrap().id, 1);
    assert_eq!(model::find(&v.elems, "Save as", false).unwrap().id, 2);
    assert_eq!(model::find(&v.elems, "search", true).unwrap().kind, "field");
    assert!(model::find(&v.elems, "one", false).unwrap_err().contains("5 item"));
    assert!(model::find(&v.elems, "nope", false).is_err());
}

#[test]
fn a_line_in_a_menu_is_found_beside_one_that_starts_like_it() {
    let v = view_of("app.exe", vec![el("menu item", "Save\tCtrl+S"), el("menu item", "Save As...\tCtrl+Shift+S"), el("menu item", "Page &Setup..."), el("button", "Say \"hello\" twice")], None);
    assert_eq!(model::find(&v.elems, "Save", false).unwrap().id, 1);
    assert_eq!(model::find(&v.elems, "Save As", false).unwrap().id, 2);
    assert_eq!(model::find(&v.elems, "Page Setup", false).unwrap().id, 3);
    assert_eq!(model::find(&v.elems, "Say hello twice", false).unwrap().id, 4, "a sentence has no quotes inside a name");
    // A tab and the button that fills it are one thing, and it is the button that can be pressed. A row and a link in it aren't.
    let there = |kind, name, rect| at(el(kind, name), rect, None);
    let v = view_of("app.exe", vec![there("tab", "Home", [0, 0, 100, 30]), there("button", "Home", [4, 2, 90, 26]), there("row", "Budget", [0, 40, 800, 20]), there("link", "Budget", [0, 40, 60, 20])], None);
    assert_eq!(model::find(&v.elems, "Home", false).unwrap().kind, "button");
    assert!(model::find(&v.elems, "Budget", false).unwrap_err().starts_with("2 things"));
}

#[test]
fn one_of_several_by_its_place() {
    let v = view_of("app.exe", list(vec![el("button", "Open"), el("button", "Open"), el("button", "Open file"), el("button", "Open")]), None);
    let nth = |n| model::nth(&v.elems, "open", n, false).map(|e| e.id);
    assert_eq!([nth(1), nth(2), nth(3), nth(-1), nth(-3)], [Ok(1), Ok(2), Ok(4), Ok(4), Ok(1)]);
    assert_eq!(nth(4), Err("Only 3 things called \"open\" are showing.".into()));
    assert_eq!(model::nth(&v.elems, "Open file", 2, false).unwrap_err(), "Only one thing called \"Open file\" is showing.");
    assert!(model::nth(&v.elems, "Close", 1, false).unwrap_err().starts_with("Nothing called"));
    let s = steps(json!([{ "do": "click", "on": "=Open", "nth": 2 }, { "do": "click", "on": "Word Wrap", "set": false }, { "do": "type", "on": "Name", "text": "Ada", "replace": true }]));
    assert_eq!(s[0], Step::Click { on: On::Nth("Open".into(), 2), press: Press::Left });
    let words: Vec<String> = s.iter().map(|s| step_words(s, Some(&v))).collect();
    assert_eq!(words, ["Click the second \"Open\"", "Turn off \"Word Wrap\"", "Fill in \"Name\" with \"Ada\""]);
    // "Delete" asks, whichever of them it is.
    let gone = steps(json!([{ "do": "click", "on": "Delete", "nth": 3 }]));
    assert_eq!(plan(&gone, "app.exe", None)[0].rank(), 1);
    assert_eq!([nth_word(3), nth_word(11), nth_word(21), nth_word(42), nth_word(-1)], ["third", "11th", "21st", "42nd", "last"]);
}

#[test]
fn a_spot_in_the_picture_lands_on_the_window() {
    let mut v = view_of("app.exe", vec![], None);
    assert!(model::spot(&v, 1, 1).is_err(), "no picture yet");
    v.picture = Some([400, 300]);
    assert_eq!(model::spot(&v, 0, 0).unwrap(), (101, 201));
    assert_eq!(model::spot(&v, 399, 299).unwrap(), (899, 799));
    assert!(model::spot(&v, 400, 0).is_err());
}

#[test]
fn pages_follow_the_persons_rules() {
    let g = |pages: bool| Guard { pages: pages.then(MemoryPolicy::default), go: Box::new(|| Ok(())) };
    assert!(g(true).page(Some("https://www.mybank.com/"), "My Bank", false).is_err());
    assert!(g(true).page(None, "My Bank - Chrome", false).is_err());
    assert!(g(true).page(Some("https://example.com/login"), "", false).is_ok());
    assert!(g(true).page(Some("https://example.com/login"), "", true).is_err());
    assert!(g(false).page(Some("https://example.com/checkout"), "", true).is_err());
    assert_eq!(as_url("example.com/login").as_deref(), Some("https://example.com/login"));
    assert_eq!(as_url("localhost:3000").as_deref(), Some("http://localhost:3000"));
    assert_eq!(as_url("cats and dogs"), None);
}

#[test]
fn kinds_leave_out_what_does_nothing() {
    let (none, inv) = (Can::default(), Can { invoke: true, ..Default::default() });
    let val = Can { value: true, ..Default::default() };
    assert_eq!(model::kind(50000, none, false), Some("button"));
    assert_eq!(model::kind(50033, none, false), None);
    assert_eq!(model::kind(50026, inv, false), Some("group"));
    assert_eq!(model::kind(50030, val, true), None, "a web page isn't a text area");
    assert_eq!(model::kind(50030, none, false), Some("text area"));
    assert_eq!(model::kind(50004, val, true), Some("text"));
}

#[test]
fn a_window_has_settled_when_it_changed_and_held_still() {
    let ms = Duration::from_millis;
    assert!(settled(true, true, ms(50)), "a change that holds is the answer at once");
    assert!(!settled(true, false, ms(50)), "a slow app may not have shown it yet");
    assert!(settled(true, false, QUIET), "nothing changed, and it had its time");
    assert!(!settled(false, true, ms(500)), "still moving");
}

#[test]
fn undo_says_what_stayed_and_why() {
    let no = |s: &str| Err(s.to_string());
    let words = undone_words(&[("Click", no("can't be undone.")), ("Tick box", Ok(())), ("Click", no("can't be undone.")), ("Text in a field", no("it was changed since, so Lens left it."))]);
    assert_eq!(words.unwrap(), "Undid part of it: 1 of 4 steps. Click: can't be undone. Text in a field: it was changed since, so Lens left it.");
    assert_eq!(undone_words(&[("Tick box", Ok(()))]).unwrap(), "Undid the step in that app.");
    assert_eq!(undone_words(&[("Click", no("can't be undone."))]).unwrap_err(), "Nothing was undone. Click: can't be undone.");
    assert!(undo("pc-never-was").unwrap_err().contains("too old to undo"));
}

/// Drives real windows on a real Windows desktop and prints how long Lens's own part took. They
/// open windows and take the keyboard for a moment, so they only run when asked for:
/// `cargo test --lib pc::tests::live -- --ignored --nocapture --test-threads 1` (CI does, build.yml).
#[cfg(windows)]
mod live {
    use super::*;
    use std::os::windows::process::CommandExt;
    use std::process::{Child, Command};

    struct App(Child);
    impl Drop for App {
        fn drop(&mut self) {
            // The whole tree: a browser is many processes.
            let _ = Command::new("taskkill").args(["/T", "/F", "/PID", &self.0.id().to_string()]).creation_flags(0x0800_0000).output();
            let _ = self.0.kill();
        }
    }

    fn free() -> Guard {
        Guard { pages: None, go: Box::new(|| Ok(())) }
    }

    fn look(window: &str, picture: bool) -> Result<Reply, String> {
        run(PcCall::Look { window: Some(window.into()), find: None, picture, since: None }, free())
    }

    fn act(view_id: &str, s: Value, guard: Guard) -> Reply {
        run(PcCall::Do { target: Target::View(view_id.into()), steps: steps(s), look: true }, guard).unwrap()
    }

    /// Looks until the window is there and says `has`.
    fn wait_for(window: &str, has: &str) -> Reply {
        let started = Instant::now();
        loop {
            match look(window, false) {
                Ok(r) if r.text.contains(has) => return r,
                r if started.elapsed() > Duration::from_secs(40) => panic!("{window} never showed \"{has}\": {:?}", r.map(|r| r.text)),
                _ => std::thread::sleep(Duration::from_millis(250)),
            }
        }
    }

    /// Prints one line of times for a window, and where they go.
    fn times(name: &str, window: &str) -> u64 {
        let mut t: Vec<u64> = (0..9).map(|_| look(window, false).unwrap().ms).collect();
        t.sort_unstable();
        let v = view(look(window, false).unwrap().view.as_deref().unwrap()).unwrap();
        let shot = look(window, true).unwrap();
        println!("PC CONTROL TIMES {name}: {} controls and texts, a look {} ms (slowest {}), with a picture {} ms", v.elems.len(), t[4], t[8], shot.ms);
        // The quick way to read a window leaves nothing out. A clock may tick in between.
        let same = (0..3).any(|_| {
            let [tree, list] = super::super::win::both_ways(&v.win);
            if tree != list {
                println!("only in one: {:?}", tree.iter().filter(|x| !list.contains(x)).chain(list.iter().filter(|x| !tree.contains(x))).collect::<Vec<_>>());
            }
            tree == list
        });
        assert!(same, "{name}: the two ways to read a window disagree");
        for (part, ms) in super::super::win::profile(&v.win) {
            println!("    {part}: {ms:.1} ms");
        }
        t[4]
    }

    #[test]
    #[ignore]
    fn live_a_real_window_is_read_and_used() {
        const FORM: &str = r#"
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Lens PC control test'; $f.Width = 420; $f.Height = 400; $f.TopMost = $true
$y = 10
function add($c, $name) { $c.Left = 10; $c.Top = $script:y; $c.Width = 300; $c.AccessibleName = $name; $script:y += 34; $f.Controls.Add($c) }
$note = New-Object Windows.Forms.TextBox; add $note 'Note'
$pw = New-Object Windows.Forms.TextBox; $pw.UseSystemPasswordChar = $true; $pw.Text = 'hunter2'; add $pw 'Password'
$bold = New-Object Windows.Forms.CheckBox; $bold.Text = 'Bold'; add $bold 'Bold'
$out = New-Object Windows.Forms.Label; $out.Text = 'Ready'
$save = New-Object Windows.Forms.Button; $save.Text = 'Save'; $save.Add_Click({ $out.Text = 'Saved ' + $note.Text + ' ' + $bold.Checked }); add $save 'Save'
$send = New-Object Windows.Forms.Button; $send.Text = 'Send'; $send.Add_Click({ $out.Text = 'It went out' }); add $send 'Send'
$slow = New-Object Windows.Forms.Button; $slow.Text = 'Slow'; $t = New-Object Windows.Forms.Timer; $t.Interval = 120
$t.Add_Tick({ $t.Stop(); $out.Text = 'Slow is done' }); $slow.Add_Click({ $t.Start() }); add $slow 'Slow'
$out.Left = 10; $out.Top = $y; $out.Width = 300; $f.Controls.Add($out)
[void]$f.ShowDialog()
"#;
        const NAME: &str = "Lens PC control test";
        let _app = App(Command::new("powershell").args(["-NoProfile", "-STA", "-Command", FORM]).creation_flags(0x0800_0000).spawn().expect("powershell"));
        let first = wait_for(NAME, "Slow");
        println!("{}", first.text);
        assert!(!first.text.contains("hunter2"), "a password never comes back");
        let id = first.view.clone().unwrap();

        // Values and patterns: no pointer, no keyboard.
        let r = act(&id, json!([{ "do": "type", "on": "Note", "text": "hello" }, { "do": "click", "on": "Bold" }, { "do": "click", "on": "Save" }, { "do": "wait", "for": "Saved" }]), free());
        println!("PC CONTROL TIMES form: 4 steps and the answer {} ms\n{}", r.ms, r.text);
        assert_eq!(r.done, Some(4), "{}", r.text);
        assert!(r.text.contains("Saved hello True"), "{}", r.text);

        // Two of the three that acted go back, and the button says it can't.
        let u = r.undo.expect("something to take back");
        assert_eq!(u.steps, [("Text in a field", true), ("Tick box", true), ("Click", false)]);
        let said = undo(&u.id).unwrap();
        assert!(said.starts_with("Undid part of it: 2 of 3 steps."), "{said}");
        let now = look(NAME, false).unwrap().text;
        assert!(!now.contains("\"Note\" = \"hello\"") && now.contains("\"Bold\" (off)"), "{now}");
        assert!(undo(&u.id).is_err(), "once is once");

        // What the person changed afterwards stays theirs.
        let r = act(&id, json!([{ "do": "type", "on": "Note", "text": "mine", "replace": true }]), free());
        let before = r.undo.unwrap().id;
        act(&id, json!([{ "do": "type", "on": "Note", "text": "changed", "replace": true }]), free());
        assert!(undo(&before).unwrap_err().contains("changed since"));

        // The keyboard, at the end of what is there.
        let r = act(&id, json!([{ "do": "type", "on": "Note", "text": " again" }, { "do": "click", "on": "Save" }, { "do": "wait", "for": "again" }]), free());
        println!("PC CONTROL TIMES form: typing with keys, 3 steps {} ms", r.ms);
        assert!(r.text.contains("Saved changed again"), "{}", r.text);

        // An app that takes a moment: the answer waits for it instead of saying nothing changed.
        let r = act(&id, json!([{ "do": "click", "on": "Slow" }]), free());
        println!("PC CONTROL TIMES form: a press that shows after 120 ms, {} ms", r.ms);
        assert!(r.text.contains("Slow is done"), "{}", r.text);

        // Never a password field, and nothing at all once the person pressed Stop.
        let r = act(&id, json!([{ "do": "type", "on": "Password", "text": "x" }, { "do": "click", "on": "Send" }]), free());
        assert!(r.done == Some(0) && r.undo.is_none() && !r.text.contains("It went out"), "{}", r.text);
        let stop = Guard { pages: None, go: Box::new(|| Err(crate::presence::STOPPED_MESSAGE.into())) };
        let r = act(&id, json!([{ "do": "click", "on": "Send" }]), stop);
        assert!(r.done == Some(0) && r.text.contains(crate::presence::STOPPED_MESSAGE) && !r.text.contains("It went out"), "{}", r.text);

        let jpg = look(NAME, true).unwrap().picture.expect("a picture");
        assert!(jpg.starts_with(&[0xFF, 0xD8]) && jpg.len() < 125_000);
        let ms = times("form", NAME);
        assert!(ms < 1_000, "a look at a small window took {ms} ms");
    }

    #[test]
    #[ignore]
    fn live_notepad_takes_text() {
        let _app = App(Command::new("notepad.exe").spawn().expect("notepad"));
        let first = wait_for("notepad", "Text ");
        println!("{}", first.text);
        let v = view(first.view.as_deref().unwrap()).unwrap();
        let field = v.elems.iter().find(|e| model::editable(e)).expect("somewhere to type").id;
        let r = act(&v.id, json!([{ "do": "type", "on": field, "text": "Lens was here" }]), free());
        println!("PC CONTROL TIMES notepad: typing {} ms\n{}", r.ms, r.text);
        assert!(r.text.contains("Lens was here"), "{}", r.text);
        times("notepad", "notepad");
    }

    #[test]
    #[ignore]
    fn live_file_explorer_is_read() {
        let dir = std::env::temp_dir().join("lens-pc-files");
        std::fs::create_dir_all(&dir).unwrap();
        for n in 0..60 {
            std::fs::write(dir.join(format!("Report {n:02}.txt")), "x").unwrap();
        }
        // Explorer hands the window to the one that is running and ends, so it closes with the PC.
        let _ = Command::new("explorer.exe").arg(&dir).status();
        let first = wait_for("lens-pc-files", "Report 05");
        println!("{}", first.text.chars().take(1_500).collect::<String>());
        times("file explorer", "lens-pc-files");
    }

    /// A page with a form and 150 links, served from this PC.
    #[test]
    #[ignore]
    fn live_a_page_in_edge_is_read_and_filled() {
        use std::io::{Read, Write};
        let Some(edge) = ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"].into_iter().find(|p| std::path::Path::new(p).exists()) else {
            println!("PC CONTROL TIMES edge: Edge isn't on this PC, so nothing was measured");
            return;
        };
        let links: String = (0..150).map(|i| format!("<li><a href=\"#p{i}\">Story number {i}</a></li>")).collect();
        let page = format!(
            "<!doctype html><title>Lens page test</title><label>Your name <input id=n></label> <label>City <input id=c></label> <label><input type=checkbox id=k> Window seat</label> \
             <button onclick=\"o.textContent='Hello '+n.value+' from '+c.value+' '+k.checked\">Greet</button><p id=o>Nothing yet</p><ul>{links}</ul>"
        );
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = server.local_addr().unwrap().port();
        crate::failsafe::thread::spawn(move || {
            for s in server.incoming() {
                let Ok(mut s) = s else { continue };
                let _ = s.set_read_timeout(Some(Duration::from_millis(500)));
                let _ = s.read(&mut [0u8; 4_096]);
                let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}", page.len());
            }
        });
        let profile = std::env::temp_dir().join(format!("lens-pc-edge-{}", std::process::id()));
        let _app = App(
            Command::new(edge)
                .args([format!("--user-data-dir={}", profile.display()), "--no-first-run".into(), "--no-default-browser-check".into(), "--new-window".into(), format!("http://localhost:{port}/")])
                .spawn()
                .expect("edge"),
        );
        let first = wait_for("Lens page test", "Greet");
        println!("{}", first.text.chars().take(2_500).collect::<String>());
        assert_eq!(first.url.as_deref().map(|u| u.contains(&format!("localhost:{port}"))), Some(true), "{:?}", first.url);
        let r = act(
            first.view.as_deref().unwrap(),
            json!([{ "do": "type", "on": "Your name", "text": "Ada" }, { "do": "type", "on": "City", "text": "Phoenix" }, { "do": "click", "on": "Window seat" }, { "do": "click", "on": "Greet" }, { "do": "wait", "for": "Hello" }]),
            free(),
        );
        println!("PC CONTROL TIMES edge: a form in 5 steps {} ms\n{}", r.ms, r.text.chars().take(1_200).collect::<String>());
        assert!(r.text.contains("Hello Ada from Phoenix true"), "{}", r.text);
        let said = undo(&r.undo.unwrap().id).unwrap();
        assert!(said.starts_with("Undid part of it: 3 of 4 steps."), "{said}");
        let now = look("Lens page test", false).unwrap().text;
        assert!(!now.contains("= \"Ada\"") && !now.contains("= \"Phoenix\"") && now.contains("\"Window seat\" (off)"), "{now}");
        times("edge", "Lens page test");
    }
}

#[test]
fn a_step_is_shown_and_presses_nothing() {
    let show = |v: Value| call("lens_pc_show", v);
    let full = PcCall::Show { target: Target::View("v1".into()), on: On::Number(2), say: Some("Now press Send.".into()), wait: Some(180) };
    assert_eq!(show(json!({ "view": "v1", "on": 2, "say": " Now press Send. ", "wait": 9_999 })).unwrap(), full);
    assert_eq!(show(json!({ "on": "Save", "wait": 1 })).unwrap(), PcCall::Show { target: Target::Window(None), on: On::Name("Save".into()), say: None, wait: Some(5) }, "in the app in front");
    for bad in [json!({}), json!({ "view": "v1" }), json!({ "view": "v1", "x": 4, "y": 5 }), json!({ "view": "v1", "on": 0 })] {
        assert!(show(bad.clone()).is_err(), "{bad}");
    }

    let v = view_of("winword.exe", vec![el("tab", "Insert"), el("button", "Send")], None);
    let n = needs(&full, &v.win, Some(&v));
    assert_eq!((n.risk, n.question.as_str(), n.summary.as_str()), (Risk::Low, "Show you \"Send\" in Word?", "Show you something in Word"), "the log leaves the control's name out");
    assert!(n.details.iter().any(|d| d["label"] == "It says" && d["value"] == "Now press Send."), "the card has what will stand there: {:?}", n.details);
    assert_eq!(n.similar.unwrap()["site"], "winword.exe");
    assert_eq!(place(&full), None, "the ring is its own");
    assert_eq!(describe(&show(json!({ "window": "notepad", "on": 1 })).unwrap()), "Show you something in notepad");
    assert_eq!(describe(&show(json!({ "on": 1 })).unwrap()), "Show you something in the app in front");
    let (props, required) = schema("lens_pc_show");
    let mut names: Vec<_> = props.as_object().unwrap().keys().map(String::as_str).collect();
    names.sort_unstable();
    assert_eq!((names, required), (vec!["on", "say", "view", "wait", "window"], &["on"][..]));
}

#[test]
fn whoever_has_seen_a_window_hears_only_what_changed() {
    let base = || (0..20).map(|i| el("button", &format!("B{i}"))).collect::<Vec<_>>();
    let a = view_of("app.exe", base(), None);
    assert!(model::answer(Some(&a), &a, None).ends_with("Nothing changed since v1."));
    let mut now = base();
    now[3].on = Some(true);
    let b = View { id: "v2".into(), ..view_of("app.exe", now, Some(&a)) };
    let t = model::answer(Some(&a), &b, None);
    assert!(t.contains("now: 4 button \"B3\" (on)") && !t.contains("B7"), "{t}");
    // Asked for something by its name, or never seen before: what there is.
    assert!(model::answer(Some(&a), &b, Some("b7")).contains("B7"));
    assert_eq!(model::answer(None, &b, None), model::outline(&b, None));
    // Too much changed to say it in a few lines.
    let c = View { id: "v3".into(), ..view_of("app.exe", (0..20).map(|i| el("button", &format!("C{i}"))).collect(), Some(&a)) };
    assert_eq!(model::answer(Some(&a), &c, None), model::outline(&c, None));
}

/// A step of a routine waits for its app, and only for the first thing it is about: the rest may show once that was pressed.
#[test]
fn a_step_can_begin_once_its_first_thing_is_there() {
    let here = |elems: Vec<Elem>| view_of("notepad.exe", elems, None);
    let can = |say: &str, v: &View| instant::read(say, &|_| false).unwrap_or_else(|| panic!("{say}")).can_begin(v);
    let (empty, bar) = (here(vec![]), here(vec![el("menu item", "Format"), el("field", "Subject")]));
    for (say, before, after) in [
        ("click \"Format\"", false, true),
        ("click \"Format\", then click \"Word Wrap\"", false, true),
        ("click \"Save\"", false, false),
        ("type \"Hello\" into \"Subject\"", false, true),
        // Goes to whatever has the keyboard, whether that has a name or not.
        ("type \"Hello\"", true, true),
        ("press Ctrl+S", true, true),
        ("scroll down", true, true),
    ] {
        assert_eq!((can(say, &empty), can(say, &bar)), (before, after), "{say}");
    }
}
