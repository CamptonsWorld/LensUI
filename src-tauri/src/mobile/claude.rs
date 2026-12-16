//! Claude mode: when the Claude app (Claude for Windows) is open on this PC, a phone in Lens
//! Mobile can show it as an app of its own: your chats and projects, the chat that is open with
//! its replies as they come in, the Claude/Code switch, Stop, and the answers Claude is waiting
//! for (Allow, Deny, and the choices on a question card).
//!
//! Honest by construction: everything here is read from what the Claude app itself shows, through
//! Windows UI Automation (the same accessibility tree a screen reader uses). Lens doesn't sign in
//! to Claude, doesn't read Claude's files or its network traffic, and shows nothing the app isn't
//! showing on screen right now. If the app moves things around in an update, items simply stop
//! appearing; nothing is made up to fill the gap.
//!
//! Acting is pressing the app's own controls: Invoke on a link or button, Select on the
//! Claude/Code switch, and typing into Claude's own message box. Every command needs the
//! Everything level (it is acting as the person at the PC), except opening Claude.
//!
//! The reading half is pure (a plain tree in, a view out) and unit-tested here. The Windows half
//! (`win`) walks the app's tree once per look, in one cross-process call (a cache request).

use serde_json::{json, Value};

/// UI Automation control types the view uses (UIA_*ControlTypeId).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Button,
    Edit,
    Link,
    ListItem,
    Radio,
    Text,
    Group,
    Document,
    TabItem,
    Other,
}

impl Kind {
    #[cfg_attr(test, allow(dead_code))]
    pub fn from_uia(id: i32) -> Kind {
        match id {
            50000 => Kind::Button,
            50004 => Kind::Edit,
            50005 => Kind::Link,
            50007 => Kind::ListItem,
            50013 => Kind::Radio,
            50020 => Kind::Text,
            50026 => Kind::Group,
            50030 => Kind::Document,
            50019 => Kind::TabItem,
            _ => Kind::Other,
        }
    }
    fn tag(self) -> u8 {
        self as u8
    }
}

/// One element of the Claude app's accessibility tree.
#[derive(Debug, Clone, PartialEq)]
pub struct Node {
    pub kind: Kind,
    pub name: String,
    /// Selected, for the Claude/Code switch and the side panel's tabs.
    pub on: bool,
    pub kids: Vec<Node>,
}

impl Node {
    /// Builds a tree by hand; the tests use it.
    #[cfg_attr(not(test), allow(dead_code))]
    pub fn new(kind: Kind, name: &str, kids: Vec<Node>) -> Node {
        Node { kind, name: name.to_string(), on: false, kids }
    }
}

/// Most messages sent to the phone, newest last, and how long one may be.
const MAX_MSGS: usize = 30;
const MAX_MSG_CHARS: usize = 3000;
const MAX_CHATS: usize = 40;

/// A stable id for an element: its kind, its name and which one of that kind and name it is, in
/// document order. The phone sends it back; Lens looks again and presses the element with the
/// same id, so a list that changed in between can't make it press something else.
pub fn id_for(kind: Kind, name: &str, nth: usize) -> String {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in std::iter::once(kind.tag()).chain(name.bytes()).chain((nth as u32).to_le_bytes()) {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("{:012x}", h & 0xffff_ffff_ffff)
}

/// Every element in document order with its id.
pub fn ids(root: &Node) -> Vec<(&Node, String)> {
    let mut seen: std::collections::HashMap<(u8, &str), usize> = std::collections::HashMap::new();
    let mut out = Vec::new();
    fn go<'a>(n: &'a Node, seen: &mut std::collections::HashMap<(u8, &'a str), usize>, out: &mut Vec<(&'a Node, String)>) {
        let k = seen.entry((n.kind.tag(), n.name.as_str())).or_insert(0);
        out.push((n, id_for(n.kind, &n.name, *k)));
        *k += 1;
        for c in &n.kids {
            go(c, seen, out);
        }
    }
    go(root, &mut seen, &mut out);
    out
}

/// Where the element with this id is, counted in document order (the Windows half keeps the live
/// elements in the same order).
pub fn find(root: &Node, id: &str) -> Option<usize> {
    ids(root).iter().position(|(_, i)| i == id)
}

/// The answers Claude can wait on: permission prompts. A question card's own choices are found by
/// where they sit (a group whose name is the question), not by their words.
pub fn is_answer(name: &str) -> bool {
    let n = name.trim().to_lowercase();
    ["allow", "always allow", "approve", "accept", "deny", "don't allow", "do not allow", "decline", "reject"]
        .iter()
        .any(|p| n == *p || n.starts_with(&format!("{p} ")) || n.starts_with(&format!("{p},")))
}

fn is_stop(name: &str) -> bool {
    let n = name.trim().to_lowercase();
    n == "stop" || n == "stop response" || n == "stop generating" || n == "stop claude"
}

pub fn is_send(name: &str) -> bool {
    let n = name.trim().to_lowercase();
    n == "send" || n == "send message" || n == "send prompt" || n == "submit"
}

fn is_message_group(n: &Node) -> bool {
    n.kind == Kind::Group && n.name.strip_prefix("Message ").is_some_and(|d| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit()))
}

/// The words of a message: runs of text under one parent join as they are; different parents
/// (paragraphs, list items, code blocks) go on lines of their own.
fn message_text(n: &Node, lines: &mut Vec<String>) {
    let mut run = String::new();
    for k in &n.kids {
        if k.kind == Kind::Text && k.kids.is_empty() {
            run.push_str(&k.name);
        } else {
            if !run.trim().is_empty() {
                lines.push(std::mem::take(&mut run));
            }
            run.clear();
            // A text node that also has text children names itself the same: keep one.
            if k.kind == Kind::Text && !k.name.trim().is_empty() && k.kids.iter().all(|c| c.kind == Kind::Text) {
                let inner: String = k.kids.iter().map(|c| c.name.as_str()).collect();
                lines.push(if inner.trim().is_empty() { k.name.clone() } else { inner });
                continue;
            }
            // Buttons and toolbars are the message's own actions, not its words.
            if matches!(k.kind, Kind::Button | Kind::Edit | Kind::Radio | Kind::TabItem) {
                continue;
            }
            message_text(k, lines);
        }
    }
    if !run.trim().is_empty() {
        lines.push(run);
    }
}

fn clip(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut t: String = s.chars().take(max).collect();
    t.push_str("...");
    t
}

/// What the app adds after a comma to say how a project or chat is doing ("Lens Desktop, Running").
const STATES: [&str; 8] = ["Running", "Unread messages", "Unread", "Needs input", "Needs your input", "Waiting", "Waiting for you", "Done"];

/// "Lens Desktop, Running" -> ("Lens Desktop", "Running"); a title with a comma of its own stays whole.
fn split_state(name: &str) -> (&str, &str) {
    match name.rsplit_once(", ") {
        Some((base, st)) if STATES.iter().any(|s| s.eq_ignore_ascii_case(st)) => (base, st),
        _ => (name, ""),
    }
}

/// The label Chromium reads out before a message ("Claude responded: ...", "You said: ...").
fn strip_label(s: &str) -> (&str, Option<bool>) {
    for (p, me) in [("You said: ", true), ("You said:", true), ("Claude responded: ", false), ("Claude responded:", false)] {
        if let Some(r) = s.strip_prefix(p) {
            return (r.trim_start(), Some(me));
        }
    }
    (s, None)
}

/// "Lens Desktop, Unread messages" with project "Lens Desktop" -> "Unread messages".
fn project_state<'a>(name: &'a str, projects: &[String]) -> Option<(String, &'a str)> {
    projects.iter().filter(|p| !p.is_empty()).find_map(|p| {
        if name == p {
            Some((p.clone(), ""))
        } else {
            name.strip_prefix(p.as_str()).and_then(|r| r.strip_prefix(", ")).map(|r| (p.clone(), r))
        }
    })
}

#[derive(Default)]
struct Acc {
    modes: Vec<Value>,
    projects: Vec<Value>,
    chats: Vec<Value>,
    nav: Vec<Value>,
    new_id: Option<String>,
    msgs: Vec<Value>,
    thread: Vec<Value>,
    stop: Option<String>,
    asks: Vec<Value>,
    can_type: bool,
    can_reply: bool,
    model: String,
    usage: String,
    note: String,
    tabs: Vec<Value>,
    title: String,
}

#[derive(Clone, Copy, PartialEq)]
enum Area {
    Main,
    Thread,
}

#[derive(Clone, Copy, Default, PartialEq)]
enum Section {
    #[default]
    Top,
    Pinned,
    Recents,
}

struct Ctx<'a> {
    sidebar: bool,
    mode: bool,
    area: Option<Area>,
    question: Option<&'a str>,
}

/// What the phone shows: read from the tree, nothing else.
pub fn view(root: &Node) -> Value {
    let all = ids(root);
    let id_of = |n: &Node| all.iter().find(|(m, _)| std::ptr::eq(*m, n)).map(|(_, i)| i.clone()).unwrap_or_default();
    // Projects are the sidebar links that have their own "Toggle sessions for <name>" button.
    let projects: Vec<String> = all
        .iter()
        .filter(|(n, _)| n.kind == Kind::Button)
        .filter_map(|(n, _)| n.name.strip_prefix("Toggle sessions for ").map(|s| s.trim().to_string()))
        .collect();
    let mut acc = Acc::default();
    let mut section = Section::Top;
    let mut last_text = String::new();

    #[allow(clippy::too_many_arguments)]
    fn walk<'a>(
        n: &'a Node,
        ctx: &Ctx<'a>,
        acc: &mut Acc,
        section: &mut Section,
        projects: &[String],
        id_of: &dyn Fn(&Node) -> String,
        last_text: &mut String,
    ) {
        let name = n.name.trim();
        match n.kind {
            Kind::Document if acc.title.is_empty() && !name.is_empty() => {
                acc.title = name.trim_end_matches(" - Claude Code").trim_end_matches(" - Claude").to_string();
            }
            Kind::Radio if ctx.mode => acc.modes.push(json!({ "id": id_of(n), "name": name, "on": n.on })),
            Kind::TabItem if !ctx.sidebar && !name.is_empty() => acc.tabs.push(json!({ "id": id_of(n), "name": name, "on": n.on })),
            Kind::Button if ctx.sidebar && (name == "Recents" || name == "Pinned") => {
                *section = if name == "Pinned" { Section::Pinned } else { Section::Recents };
            }
            Kind::Link if ctx.sidebar && !name.is_empty() => {
                if let Some((p, state)) = project_state(name, projects) {
                    // The same project can be listed twice (pinned and in the list): once on the phone.
                    if !acc.projects.iter().any(|x| x["name"] == p.as_str()) {
                        acc.projects.push(json!({ "id": id_of(n), "name": p, "state": state }));
                    }
                } else if *section != Section::Top {
                    let (base, state) = split_state(name);
                    if acc.chats.len() < MAX_CHATS && !acc.chats.iter().any(|x| x["name"] == base) {
                        acc.chats.push(json!({ "id": id_of(n), "name": base, "state": state, "pinned": *section == Section::Pinned }));
                    }
                } else {
                    if name == "New" || name == "New chat" || name == "New session" {
                        acc.new_id.get_or_insert_with(|| id_of(n));
                    }
                    acc.nav.push(json!({ "id": id_of(n), "name": name }));
                }
            }
            Kind::Button if !ctx.sidebar && is_stop(name) => {
                acc.stop.get_or_insert_with(|| id_of(n));
            }
            Kind::Button if !ctx.sidebar && ((ctx.question.is_some() && ctx.area.is_some()) || is_answer(name)) && !name.is_empty() => {
                let q = ctx.question.map(|q| q.to_string()).unwrap_or_else(|| clip(last_text, 200));
                acc.asks.push(json!({ "id": id_of(n), "label": name, "q": q }));
            }
            Kind::Button if name.starts_with("Model: ") && acc.model.is_empty() => acc.model = name["Model: ".len()..].to_string(),
            Kind::Button if name.starts_with("Usage: ") && acc.usage.is_empty() => acc.usage = name["Usage: ".len()..].to_string(),
            Kind::Button if name.contains("waiting on") && acc.note.is_empty() => acc.note = name.to_string(),
            Kind::Edit if name.starts_with("Write your prompt") => acc.can_type = true,
            Kind::Edit if name.starts_with("Write your reply") => acc.can_reply = true,
            _ => {}
        }
        if is_message_group(n) {
            if let Some(area) = ctx.area {
                let mut lines = Vec::new();
                message_text(n, &mut lines);
                let mut out: Vec<String> = Vec::new();
                for l in lines {
                    let l = l.trim().to_string();
                    if !l.is_empty() && out.last() != Some(&l) {
                        out.push(l);
                    }
                }
                let mut me = has_button(n, "Show message actions for You said");
                if let Some(first) = out.first_mut() {
                    let (rest, who) = strip_label(first);
                    if let Some(w) = who {
                        me = w;
                        *first = rest.to_string();
                    }
                }
                out.retain(|l| !l.is_empty());
                let text = clip(&out.join("\n"), MAX_MSG_CHARS);
                if !text.is_empty() {
                    *last_text = text.clone();
                    let m = json!({ "id": id_of(n), "me": me, "text": text });
                    if area == Area::Main { acc.msgs.push(m) } else { acc.thread.push(m) }
                }
            }
        }
        let sidebar = ctx.sidebar || (matches!(n.kind, Kind::Group | Kind::Other) && name == "Sidebar");
        let mode = ctx.mode || (n.kind == Kind::Group && name == "Mode");
        let area = match name {
            "Chat messages" => Some(Area::Main),
            "Thread messages" => Some(Area::Thread),
            _ => ctx.area,
        };
        // A question card: a group named with the question, holding its choices.
        // A card offers at least two choices; a single button under a heading is a link or a chip.
        let question = if n.kind == Kind::Group && name.ends_with('?') && !sidebar && choices(n) >= 2 { Some(name) } else { ctx.question };
        let next = Ctx { sidebar, mode, area, question };
        for k in &n.kids {
            walk(k, &next, acc, section, projects, id_of, last_text);
        }
    }

    fn choices(n: &Node) -> usize {
        n.kids
            .iter()
            .map(|k| usize::from(k.kind == Kind::Button && !k.name.trim().is_empty() && !k.name.starts_with("Show message actions")) + if k.kind == Kind::Button { 0 } else { choices(k) })
            .sum()
    }

    fn has_button(n: &Node, prefix: &str) -> bool {
        n.kids.iter().any(|k| (k.kind == Kind::Button && k.name.starts_with(prefix)) || has_button(k, prefix))
    }

    let ctx = Ctx { sidebar: false, mode: false, area: None, question: None };
    walk(root, &ctx, &mut acc, &mut section, &projects, &id_of, &mut last_text);

    let tail = |v: Vec<Value>| -> Vec<Value> { let s = v.len().saturating_sub(MAX_MSGS); v.into_iter().skip(s).collect() };
    let mode = acc.modes.iter().find(|m| m["on"] == true).and_then(|m| m["name"].as_str()).unwrap_or("").to_string();
    json!({
        "t": "claudeview",
        "title": acc.title,
        "mode": mode,
        "modes": acc.modes,
        "tabs": acc.tabs,
        "projects": acc.projects,
        "chats": acc.chats,
        "nav": acc.nav,
        "newId": acc.new_id,
        "msgs": tail(acc.msgs),
        "thread": tail(acc.thread),
        "stop": acc.stop,
        "asks": acc.asks,
        "canType": acc.can_type,
        "canReply": acc.can_reply,
        "model": acc.model,
        "usage": acc.usage,
        "note": acc.note,
    })
}

/// Whether Claude is open, and whether it is the window in front.
pub fn presence_json(open: bool, front: bool) -> String {
    json!({ "t": "claude", "open": open, "front": front }).to_string()
}

// ------------------------------------------------------------------------------- Windows

// Unit tests stub the Claude mode calls (mobile/mod.rs), so the reader is unused there.
#[cfg(windows)]
#[cfg_attr(test, allow(dead_code))]
pub mod win {
    use super::{find, Kind, Node};
    use std::sync::mpsc;
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    use windows::core::w;
    use windows::Win32::Foundation::{CloseHandle, HWND};
    use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::Accessibility::{
        AutomationElementMode_Full, CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationInvokePattern,
        IUIAutomationSelectionItemPattern, TreeScope_Subtree, UIA_ControlTypePropertyId, UIA_InvokePatternId, UIA_NamePropertyId,
        UIA_SelectionItemPatternId,
    };
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetAncestor, GetForegroundWindow, GetWindowThreadProcessId, IsWindowVisible, GA_ROOTOWNER};

    /// The most elements read in one look (the app shows about 550 with a long chat open).
    const MAX_NODES: usize = 8000;

    fn is_claude_exe(pid: u32) -> bool {
        unsafe {
            let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return false };
            let mut buf = [0u16; 520];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(h);
            if !ok {
                return false;
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
            // Claude for Windows (Store or direct install), never the Claude Code command line.
            path.ends_with("\\claude.exe") && !path.contains("claude-code") && !path.contains("\\.local\\")
        }
    }

    /// Claude's main window: a top-level Chromium window titled "Claude" that belongs to
    /// Claude.exe. Cheap enough to run every second and a half.
    pub fn window() -> Option<HWND> {
        unsafe {
            let mut after = HWND::default();
            for _ in 0..16 {
                let h = FindWindowExW(HWND::default(), after, w!("Chrome_WidgetWin_1"), w!("Claude")).ok()?;
                if h.0.is_null() {
                    return None;
                }
                let mut pid = 0u32;
                GetWindowThreadProcessId(h, Some(&mut pid));
                if IsWindowVisible(h).as_bool() && is_claude_exe(pid) {
                    return Some(h);
                }
                after = h;
            }
            None
        }
    }

    pub fn presence() -> (bool, bool) {
        match window() {
            None => (false, false),
            Some(h) => unsafe {
                let fg = GetForegroundWindow();
                let front = !fg.0.is_null() && (fg == h || GetAncestor(fg, GA_ROOTOWNER) == h);
                (true, front)
            },
        }
    }

    type Job = Box<dyn FnOnce(&IUIAutomation) + Send>;

    /// One thread owns UI Automation (COM, multithreaded); looks and presses queue on it.
    fn worker() -> &'static Mutex<mpsc::Sender<Job>> {
        static W: OnceLock<Mutex<mpsc::Sender<Job>>> = OnceLock::new();
        W.get_or_init(|| {
            let (tx, rx) = mpsc::channel::<Job>();
            std::thread::Builder::new()
                .name("lens-mobile-claude".into())
                .spawn(move || unsafe {
                    let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                    let created: windows::core::Result<IUIAutomation> = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER);
                    let Ok(uia) = created else { return };
                    for job in rx {
                        job(&uia);
                    }
                })
                .ok();
            Mutex::new(tx)
        })
    }

    fn on_uia<R: Send + 'static>(f: impl FnOnce(&IUIAutomation) -> R + Send + 'static) -> Option<R> {
        let (tx, rx) = mpsc::channel();
        let job: Job = Box::new(move |u| {
            let _ = tx.send(f(u));
        });
        worker().lock().ok()?.send(job).ok()?;
        rx.recv_timeout(Duration::from_secs(4)).ok()
    }

    /// Reads the whole tree in one call and keeps the live elements in document order.
    unsafe fn read(uia: &IUIAutomation, hwnd: HWND) -> Option<(Node, Vec<IUIAutomationElement>)> {
        let root = uia.ElementFromHandle(hwnd).ok()?;
        let req = uia.CreateCacheRequest().ok()?;
        req.AddProperty(UIA_NamePropertyId).ok()?;
        req.AddProperty(UIA_ControlTypePropertyId).ok()?;
        req.SetTreeScope(TreeScope_Subtree).ok()?;
        req.SetTreeFilter(&uia.ControlViewCondition().ok()?).ok()?;
        req.SetAutomationElementMode(AutomationElementMode_Full).ok()?;
        let root = root.BuildUpdatedCache(&req).ok()?;
        let mut els = Vec::new();
        let started = Instant::now();
        let node = conv(&root, &mut els, started, 0)?;
        Some((node, els))
    }

    unsafe fn conv(e: &IUIAutomationElement, els: &mut Vec<IUIAutomationElement>, started: Instant, depth: usize) -> Option<Node> {
        if els.len() >= MAX_NODES || depth > 60 || started.elapsed() > Duration::from_millis(2500) {
            return None;
        }
        let kind = Kind::from_uia(e.CachedControlType().map(|t| t.0).unwrap_or(0));
        let name = e.CachedName().map(|b| b.to_string()).unwrap_or_default();
        let on = matches!(kind, Kind::Radio | Kind::TabItem)
            && e.GetCurrentPatternAs::<IUIAutomationSelectionItemPattern>(UIA_SelectionItemPatternId)
                .and_then(|p| p.CurrentIsSelected())
                .is_ok_and(|b| b.as_bool());
        els.push(e.clone());
        let mut kids = Vec::new();
        if let Ok(arr) = e.GetCachedChildren() {
            let n = arr.Length().unwrap_or(0);
            for i in 0..n {
                if let Ok(c) = arr.GetElement(i) {
                    match conv(&c, els, started, depth + 1) {
                        Some(k) => kids.push(k),
                        None => break,
                    }
                }
            }
        }
        Some(Node { kind, name, on, kids })
    }

    /// One look at Claude: the tree, or None when it's closed or doesn't answer.
    pub fn look() -> Option<Node> {
        let h = window()?.0 as isize;
        on_uia(move |u| unsafe { read(u, HWND(h as *mut _)).map(|(n, _)| n) }).flatten()
    }

    /// Presses (or selects) the element with this id. False when it's gone.
    pub fn press(id: String) -> bool {
        let Some(h) = window() else { return false };
        let h = h.0 as isize;
        on_uia(move |u| unsafe {
            let Some((node, els)) = read(u, HWND(h as *mut _)) else { return false };
            let Some(i) = find(&node, &id) else { return false };
            let Some(e) = els.get(i) else { return false };
            if let Ok(p) = e.GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId) {
                if p.Invoke().is_ok() {
                    return true;
                }
            }
            if let Ok(p) = e.GetCurrentPatternAs::<IUIAutomationSelectionItemPattern>(UIA_SelectionItemPatternId) {
                return p.Select().is_ok();
            }
            false
        })
        .unwrap_or(false)
    }

    /// Puts the keyboard in Claude's message box (the main one, or the side panel's reply box).
    /// The window comes to the front first, as it would for a person typing.
    pub fn focus_box(reply: bool) -> bool {
        let Some(h) = window() else { return false };
        unsafe {
            if GetForegroundWindow() != h {
                crate::win_windows::focus_window(h.0 as isize);
            }
        }
        let h = h.0 as isize;
        on_uia(move |u| unsafe {
            let Some((node, els)) = read(u, HWND(h as *mut _)) else { return false };
            let want = if reply { "Write your reply" } else { "Write your prompt" };
            let Some(i) = super::ids(&node).iter().position(|(n, _)| n.kind == Kind::Edit && n.name.starts_with(want)) else { return false };
            els.get(i).is_some_and(|e| e.SetFocus().is_ok())
        })
        .unwrap_or(false)
    }

    /// Claude's own Send button, when it shows one.
    pub fn send_button() -> Option<String> {
        let node = look()?;
        super::ids(&node).into_iter().find(|(n, _)| n.kind == Kind::Button && super::is_send(&n.name)).map(|(_, i)| i)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn t(s: &str) -> Node {
        Node::new(Kind::Text, s, vec![])
    }
    fn b(s: &str) -> Node {
        Node::new(Kind::Button, s, vec![])
    }
    fn g(s: &str, kids: Vec<Node>) -> Node {
        Node::new(Kind::Group, s, kids)
    }
    fn link(s: &str) -> Node {
        Node::new(Kind::Link, s, vec![])
    }

    /// The shape the Claude app showed on CAMPTOP (Dec 15): sidebar with projects and recents,
    /// the Claude/Code switch, a chat with messages, a question card and a side panel.
    fn sample() -> Node {
        let mut claude = Node::new(Kind::Radio, "Claude", vec![]);
        let mut code = Node::new(Kind::Radio, "Code", vec![]);
        code.on = true;
        claude.on = false;
        let mut threads = Node::new(Kind::TabItem, "Threads", vec![]);
        threads.on = true;
        Node::new(
            Kind::Other,
            "Claude",
            vec![Node::new(
                Kind::Document,
                "Lifeboard - Claude Code",
                vec![
                    g(
                        "Sidebar",
                        vec![
                            g("Mode", vec![claude, code]),
                            g(
                                "Navigation",
                                vec![
                                    link("New"),
                                    link("Projects"),
                                    link("Scheduled"),
                                    Node::new(Kind::ListItem, "", vec![link("Lens Desktop, Unread messages"), b("More options for Lens Desktop"), b("Toggle sessions for Lens Desktop")]),
                                    Node::new(Kind::ListItem, "", vec![link("Lifeboard, Running"), b("Toggle sessions for Lifeboard")]),
                                    b("Recents"),
                                    link("RAM usage breakdown"),
                                    link("Lens daily research, lookout and tester"),
                                ],
                            ),
                        ],
                    ),
                    g(
                        "Primary pane",
                        vec![
                            g(
                                "Chat messages",
                                vec![
                                    g("Message 1", vec![b("Show message actions for You said: set up the repo"), g("", vec![t("Set up the "), t("Lifeboard"), t(" repo.")])]),
                                    g(
                                        "Message 2",
                                        vec![
                                            b("Show message actions for Claude responded"),
                                            g("", vec![t("Sure. First a question.")]),
                                            g("", vec![t("Two ways to start:")]),
                                            g("Where should the Lifeboard repo start from?", vec![b("A fresh repo"), b("A fork of Lens")]),
                                        ],
                                    ),
                                ],
                            ),
                            Node::new(Kind::Edit, "Write your prompt to Claude", vec![]),
                            b("Model: Opus 5.5"),
                            b("Stop"),
                            b("Allow once"),
                            b("Usage: Weekly - all models: 91%"),
                        ],
                    ),
                    g("Pane tabs", vec![threads, Node::new(Kind::TabItem, "Context", vec![])]),
                    g("Thread messages", vec![g("Message 1", vec![t("Thread reply")])]),
                    Node::new(Kind::Edit, "Write your reply to Claude", vec![]),
                ],
            )],
        )
    }

    #[test]
    fn the_view_reads_what_the_app_shows() {
        let v = view(&sample());
        assert_eq!(v["t"], "claudeview");
        assert_eq!(v["title"], "Lifeboard");
        assert_eq!(v["mode"], "Code");
        assert_eq!(v["modes"].as_array().unwrap().len(), 2);
        let projects = v["projects"].as_array().unwrap();
        assert_eq!(projects.len(), 2);
        assert_eq!(projects[0]["name"], "Lens Desktop");
        assert_eq!(projects[0]["state"], "Unread messages");
        assert_eq!(projects[1]["state"], "Running");
        // A chat title with a comma in it is still a chat, not a project.
        let chats: Vec<&str> = v["chats"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
        assert_eq!(chats, vec!["RAM usage breakdown", "Lens daily research, lookout and tester"]);
        assert!(v["newId"].is_string());
        let msgs = v["msgs"].as_array().unwrap();
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0]["me"], true);
        assert_eq!(msgs[0]["text"], "Set up the Lifeboard repo.");
        assert_eq!(msgs[1]["me"], false);
        assert_eq!(msgs[1]["text"], "Sure. First a question.\nTwo ways to start:");
        assert_eq!(v["thread"][0]["text"], "Thread reply");
        assert!(v["stop"].is_string());
        assert_eq!(v["model"], "Opus 5.5");
        assert_eq!(v["usage"], "Weekly - all models: 91%");
        assert_eq!(v["canType"], true);
        assert_eq!(v["canReply"], true);
        let asks = v["asks"].as_array().unwrap();
        let labels: Vec<&str> = asks.iter().map(|a| a["label"].as_str().unwrap()).collect();
        assert_eq!(labels, vec!["A fresh repo", "A fork of Lens", "Allow once"]);
        assert_eq!(asks[0]["q"], "Where should the Lifeboard repo start from?");
        assert_eq!(v["tabs"][0]["on"], true);
    }

    #[test]
    fn ids_find_the_same_element_again() {
        let n = sample();
        let v = view(&n);
        let id = v["chats"][1]["id"].as_str().unwrap();
        let i = find(&n, id).unwrap();
        assert_eq!(ids(&n)[i].0.name, "Lens daily research, lookout and tester");
        // Same name twice: each has its own id.
        let twice = g("", vec![b("Copy"), b("Copy")]);
        let all = ids(&twice);
        assert_ne!(all[1].1, all[2].1);
        assert_eq!(find(&twice, &all[2].1), Some(2));
        assert_eq!(find(&n, "000000000000"), None);
    }

    #[test]
    fn what_camptop_showed() {
        // Dec 15 live check: states on recents, a project listed twice, the read-out label on
        // messages, and a suggestion chip under a question-like heading outside the chat.
        let n = g(
            "",
            vec![
                g(
                    "Sidebar",
                    vec![
                        link("TribeCode"),
                        b("Toggle sessions for TribeCode"),
                        link("TribeCode"),
                        b("Recents"),
                        link("Lens Desktop, Running"),
                        link("Plans, notes, ideas"),
                    ],
                ),
                g("What should we work on?", vec![b("Get Lens Mobile on my phone and test it")]),
                g("Chat messages", vec![g("Message 1", vec![t("You said: hi")]), g("Message 235", vec![g("Which thread?", vec![b("Get Lens Mobile on my phone and test it")])]), g("Message 2", vec![g("", vec![t("Claude responded: Hello there.")])])]),
            ],
        );
        let v = view(&n);
        assert_eq!(v["projects"].as_array().unwrap().len(), 1);
        assert_eq!(v["chats"][0]["name"], "Lens Desktop");
        assert_eq!(v["chats"][0]["state"], "Running");
        assert_eq!(v["chats"][1]["name"], "Plans, notes, ideas");
        assert_eq!(v["msgs"][0]["me"], true);
        assert_eq!(v["msgs"][0]["text"], "hi");
        assert_eq!(v["msgs"][1]["me"], false);
        assert_eq!(v["msgs"][1]["text"], "Hello there.");
        assert_eq!(v["asks"].as_array().unwrap().len(), 0);
    }

    #[test]
    fn only_real_answers_count() {
        for yes in ["Allow", "Allow once", "Always allow", "Deny", "Don't allow", "Approve", "Allow for this chat"] {
            assert!(is_answer(yes), "{yes}");
        }
        for no in ["Allowance", "Copy", "Stop", "Denyse", ""] {
            assert!(!is_answer(no), "{no}");
        }
        assert!(is_send("Send message"));
        assert!(!is_send("Send feedback"));
    }

    #[test]
    fn a_closed_app_has_an_empty_view() {
        let v = view(&Node::new(Kind::Other, "Claude", vec![]));
        assert_eq!(v["msgs"].as_array().unwrap().len(), 0);
        assert!(v["stop"].is_null());
        assert_eq!(presence_json(true, false), r#"{"front":false,"open":true,"t":"claude"}"#);
    }

    #[test]
    fn long_chats_send_the_newest_messages() {
        let msgs: Vec<Node> = (1..=50).map(|i| g(&format!("Message {i}"), vec![t(&format!("m{i}"))])).collect();
        let v = view(&g("Chat messages", msgs));
        let m = v["msgs"].as_array().unwrap();
        assert_eq!(m.len(), MAX_MSGS);
        assert_eq!(m.last().unwrap()["text"], "m50");
    }
}
