use super::model::{self, Can, Elem, View, Win};
use super::risk::{self, Risk as R};
use super::*;

fn el(kind: &'static str, name: &str) -> Elem {
    let can = Can { invoke: matches!(kind, "button" | "menu item" | "link"), select: kind == "item", value: kind == "field", ..Default::default() };
    Elem { kind, name: name.into(), enabled: true, rect: [0, 0, 10, 10], can, ..Default::default() }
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
fn a_long_outline_is_cut_and_says_so() {
    let v = view_of("app.exe", (0..2_000).map(|i| el("button", &format!("Button number {i}"))).collect(), None);
    let o = model::outline(&v, None);
    assert!(o.chars().count() < model::OUTLINE_MAX + 100 && o.ends_with("Use find to narrow it down.)"));
}

#[test]
fn a_name_finds_one_control_or_says_which() {
    let v = view_of("app.exe", vec![el("button", "Save"), el("button", "Save as…"), el("field", "Search"), el("button", "Search"), el("item", "One"), el("item", "One")], None);
    assert_eq!(model::find(&v.elems, "save", false).unwrap().id, 1);
    assert_eq!(model::find(&v.elems, "Save as", false).unwrap().id, 2);
    assert_eq!(model::find(&v.elems, "search", true).unwrap().kind, "field");
    assert!(model::find(&v.elems, "one", false).unwrap_err().contains("5 item"));
    assert!(model::find(&v.elems, "nope", false).is_err());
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
    let g = |pages: bool| Guard { pages: pages.then(MemoryPolicy::default), stopped: Box::new(|| false) };
    assert!(g(true).page(Some("https://www.mybank.com/"), "My Bank", false).is_err());
    assert!(g(true).page(None, "My Bank - Chrome", false).is_err());
    assert!(g(true).page(Some("https://example.com/login"), "", false).is_ok());
    assert!(g(true).page(Some("https://example.com/login"), "", true).is_err());
    assert!(g(false).page(Some("https://example.com/checkout"), "", true).is_err());
    assert_eq!(as_url("example.com/login").as_deref(), Some("https://example.com/login"));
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

/// Drives a real window on a real Windows desktop and prints how long Lens's own part took. It
/// opens a window and takes the keyboard for a second, so it only runs when asked for:
/// `cargo test --lib pc::tests::live -- --ignored --nocapture` (CI does, build.yml).
#[cfg(windows)]
#[test]
#[ignore]
fn live_a_real_window_is_read_and_used() {
    use std::os::windows::process::CommandExt;
    const FORM: &str = r#"
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Lens PC control test'; $f.Width = 420; $f.Height = 360; $f.TopMost = $true
$y = 10
function add($c, $name) { $c.Left = 10; $c.Top = $script:y; $c.Width = 300; $c.AccessibleName = $name; $script:y += 34; $f.Controls.Add($c) }
$note = New-Object Windows.Forms.TextBox; add $note 'Note'
$pw = New-Object Windows.Forms.TextBox; $pw.UseSystemPasswordChar = $true; $pw.Text = 'hunter2'; add $pw 'Password'
$bold = New-Object Windows.Forms.CheckBox; $bold.Text = 'Bold'; add $bold 'Bold'
$out = New-Object Windows.Forms.Label; $out.Text = 'Ready'
$save = New-Object Windows.Forms.Button; $save.Text = 'Save'; $save.Add_Click({ $out.Text = 'Saved ' + $note.Text + ' ' + $bold.Checked }); add $save 'Save'
$send = New-Object Windows.Forms.Button; $send.Text = 'Send'; $send.Add_Click({ $out.Text = 'It went out' }); add $send 'Send'
$out.Left = 10; $out.Top = $y; $out.Width = 300; $f.Controls.Add($out)
[void]$f.ShowDialog()
"#;
    struct Child(std::process::Child);
    impl Drop for Child {
        fn drop(&mut self) {
            let _ = self.0.kill();
        }
    }
    let _child = Child(std::process::Command::new("powershell").args(["-NoProfile", "-STA", "-Command", FORM]).creation_flags(0x0800_0000).spawn().expect("powershell"));

    let guard = |stop: bool| Guard { pages: None, stopped: Box::new(move || stop) };
    let look = |find: Option<&str>, picture: bool| run(PcCall::Look { window: Some("Lens PC control test".into()), find: find.map(str::to_string), picture, since: None }, guard(false));
    let started = Instant::now();
    let first = loop {
        match look(None, false) {
            Ok(r) if r.text.contains("Save") => break r,
            r if started.elapsed() > Duration::from_secs(40) => panic!("the window never showed: {:?}", r.map(|r| r.text)),
            _ => std::thread::sleep(Duration::from_millis(250)),
        }
    };
    println!("{}", first.text);
    assert!(!first.text.contains("hunter2"), "a password never comes back");
    let view_id = first.view.clone().unwrap();
    let act = |s: Value, stop: bool| run(PcCall::Do { target: Target::View(view_id.clone()), steps: steps(s), look: true }, guard(stop)).unwrap();

    // Values and patterns: no pointer, no keyboard.
    let r = act(json!([{ "do": "type", "on": "Note", "text": "hello" }, { "do": "click", "on": "Bold" }, { "do": "click", "on": "Save" }, { "do": "wait", "for": "Saved" }]), false);
    println!("4 steps in {} ms\n{}", r.ms, r.text);
    assert_eq!(r.done, Some(4), "{}", r.text);
    assert!(r.text.contains("Saved hello True"), "{}", r.text);
    let four_steps = r.ms;

    // The keyboard, at the end of what is there.
    let r = act(json!([{ "do": "type", "on": "Note", "text": " again" }, { "do": "click", "on": "Save" }, { "do": "wait", "for": "again" }]), false);
    println!("typing with keys in {} ms\n{}", r.ms, r.text);
    assert!(r.text.contains("Saved hello again True"), "{}", r.text);

    // Never a password field, and nothing at all once the person pressed Stop.
    let r = act(json!([{ "do": "type", "on": "Password", "text": "x" }, { "do": "click", "on": "Send" }]), false);
    assert!(r.done == Some(0) && !r.text.contains("It went out"), "{}", r.text);
    let r = act(json!([{ "do": "click", "on": "Send" }]), true);
    assert!(r.done == Some(0) && r.text.contains(crate::presence::STOPPED_MESSAGE) && !r.text.contains("It went out"), "{}", r.text);

    let r = look(None, true).unwrap();
    let jpg = r.picture.expect("a picture");
    assert!(jpg.starts_with(&[0xFF, 0xD8]) && jpg.len() < 125_000);
    println!("a look with a picture ({} bytes) in {} ms", jpg.len(), r.ms);

    let mut times: Vec<u64> = (0..15).map(|_| look(None, false).unwrap().ms).collect();
    times.sort_unstable();
    println!("PC CONTROL TIMES: look median {} ms, slowest {} ms; 4 steps and the answer {} ms", times[7], times[14], four_steps);
    assert!(times[7] < 1_000, "a look at a small window took {} ms", times[7]);
}
