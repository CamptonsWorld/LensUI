//! What one look at a window is: a list of controls with lasting numbers, the outline an AI reads,
//! what changed between two looks, and finding a control by its name. Pure and unit-tested.

use std::collections::HashMap;
use std::fmt::Write;

/// Characters of outline one reply hands back, at most.
pub const OUTLINE_MAX: usize = 24_000;
/// Changed lines a "what changed" reply may hold before the whole outline is shorter to read.
const CHANGES_MAX: usize = 60;

/// Accessibility patterns the control offers.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash)]
pub struct Can {
    pub invoke: bool,
    pub toggle: bool,
    pub select: bool,
    pub expand: bool,
    pub value: bool,
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Elem {
    /// The number an AI uses. 0 for plain text, which can be read but not used.
    pub id: u32,
    pub kind: &'static str,
    pub name: String,
    pub auto_id: String,
    pub class: String,
    pub value: Option<String>,
    /// Left, top, width, height on the screen.
    pub rect: [i32; 4],
    pub enabled: bool,
    pub password: bool,
    pub focused: bool,
    pub can: Can,
    pub on: Option<bool>,
    pub selected: bool,
    pub open: Option<bool>,
    /// Where the control was in the read it came from (the Windows engine's own index).
    pub src: usize,
}

/// The window a call is about.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Win {
    pub hwnd: i64,
    /// Exe file name, lower case ("notepad.exe").
    pub exe: String,
    pub title: String,
    pub rect: [i32; 4],
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct View {
    pub id: String,
    pub win: Win,
    pub elems: Vec<Elem>,
    /// The address in a browser's address bar, when Lens could read it.
    pub url: Option<String>,
    /// Size of the picture handed out with this view, for steps given as a spot in it.
    pub picture: Option<[u32; 2]>,
    /// The next unused number.
    pub next: u32,
    /// How long reading it took.
    pub took: std::time::Duration,
}

/// The word for a UI Automation control type; None for what an outline leaves out (panes, bars and
/// groups that do nothing themselves). `read_only`: its value can't be typed over.
pub fn kind(control_type: i32, can: Can, read_only: bool) -> Option<&'static str> {
    let acts = can.invoke || can.toggle || can.select || can.expand;
    Some(match control_type {
        50000 => "button",
        50002 => "tick box",
        50003 => "list box",
        50004 if read_only => "text",
        50004 => "field",
        50005 => "link",
        50006 if acts => "picture",
        50007 => "item",
        50011 => "menu item",
        50013 => "choice",
        50015 => "slider",
        50016 => "number",
        50019 => "tab",
        50020 if acts => "item",
        50020 => "text",
        50024 => "tree item",
        50029 => "row",
        50031 => "split button",
        50035 => "column",
        // A page in a browser is a read-only document; a letter in Word is one you type in.
        50030 if !(can.value && read_only) => "text area",
        50022 | 50025 | 50026 | 50033 if acts => "group",
        _ => return None,
    })
}

/// Whether text can be typed into this kind of control.
pub fn editable(e: &Elem) -> bool {
    matches!(e.kind, "field" | "text area") || (matches!(e.kind, "list box" | "number") && e.can.value)
}

/// Controls whose name is their content (a mail, a file, a tab), not a verb.
pub fn is_content(kind: &str) -> bool {
    matches!(kind, "item" | "tree item" | "row" | "tab" | "link" | "picture" | "group")
}

fn key(e: &Elem) -> (&'static str, &str, &str, &str) {
    (e.kind, e.name.as_str(), e.auto_id.as_str(), e.class.as_str())
}

fn count<'a>(elems: &'a [Elem]) -> HashMap<(&'static str, &'a str, &'a str, &'a str), usize> {
    let mut m = HashMap::new();
    for e in elems.iter().filter(|e| e.kind != "text") {
        *m.entry(key(e)).or_insert(0) += 1;
    }
    m
}

/// Numbers the controls. One that was in the last look of the same window keeps its number, so an
/// AI's plan survives a small change. Look-alikes (three "Delete" buttons in a list) keep theirs
/// only while there are as many as before: when a row goes, none of them can be told apart.
pub fn number(elems: &mut [Elem], prev: Option<&View>) -> u32 {
    let mut next = prev.map(|p| p.next).unwrap_or(1).max(1);
    let mut old: HashMap<_, std::collections::VecDeque<u32>> = HashMap::new();
    if let Some(p) = prev {
        let (was, now) = (count(&p.elems), count(elems));
        for e in p.elems.iter().filter(|e| e.id > 0) {
            if was.get(&key(e)) == now.get(&key(e)) {
                old.entry(key(e)).or_default().push_back(e.id);
            }
        }
    }
    let ids: Vec<u32> = elems
        .iter()
        .map(|e| {
            if e.kind == "text" {
                return 0;
            }
            old.get_mut(&key(e)).and_then(|q| q.pop_front()).unwrap_or_else(|| {
                next += 1;
                next - 1
            })
        })
        .collect();
    for (e, id) in elems.iter_mut().zip(ids) {
        e.id = id;
    }
    next
}

fn quoted(s: &str, max: usize) -> String {
    format!("\"{}\"", crate::win_mcp::clean_text(s, max).replace('"', "'"))
}

/// One control as one line: `7 button "Save" (off)`.
pub fn line(e: &Elem) -> String {
    if e.kind == "text" {
        return format!("- {}", crate::win_mcp::clean_text(&e.name, 300));
    }
    format!("{} {}", e.id, words(e, true))
}

/// What a control says about itself; `focus` adds whether typing goes there.
fn words(e: &Elem, focus: bool) -> String {
    let mut s = e.kind.to_string();
    if e.name.trim().is_empty() {
        s.push_str(" (no name)");
    } else {
        let _ = write!(s, " {}", quoted(&e.name, 120));
    }
    if e.password {
        s.push_str(" (password: Lens never reads or types here)");
        return s;
    }
    if let Some(v) = e.value.as_deref().filter(|v| !v.trim().is_empty() && *v != e.name) {
        let _ = write!(s, " = {}", quoted(v, 500));
    }
    let mut state = Vec::new();
    match e.on {
        Some(true) => state.push("on"),
        Some(false) => state.push("off"),
        None => {}
    }
    match e.open {
        Some(true) => state.push("open"),
        Some(false) => state.push("closed"),
        None => {}
    }
    if e.selected {
        state.push("selected");
    }
    if e.focused && focus {
        state.push("typing goes here");
    }
    if !e.enabled {
        state.push("can't be used now");
    }
    if !state.is_empty() {
        let _ = write!(s, " ({})", state.join(", "));
    }
    s
}

pub fn head(v: &View) -> String {
    let mut s = format!("{} · {} · view {}", v.win.exe, quoted(&v.win.title, 120), v.id);
    if let Some(u) = &v.url {
        let _ = write!(s, " · {}", crate::win_mcp::clean_text(u, 200));
    }
    s
}

/// The whole outline, or only the lines that hold one of the words in `find`.
pub fn outline(v: &View, find: Option<&str>) -> String {
    let words: Vec<String> = find.unwrap_or("").to_lowercase().split_whitespace().map(str::to_string).collect();
    let lines: Vec<String> = v
        .elems
        .iter()
        .map(line)
        .filter(|l| {
            let l = l.to_lowercase();
            words.is_empty() || words.iter().any(|w| l.contains(w))
        })
        .collect();
    let mut s = head(v);
    if lines.is_empty() {
        s.push_str(if words.is_empty() {
            "\nThis window gives no control names. Ask for a picture (picture: true) and use x and y."
        } else {
            "\nNothing here matches. Look again without find."
        });
        return s;
    }
    let total = lines.len();
    let mut size = s.chars().count();
    for (i, l) in lines.into_iter().enumerate() {
        size += l.chars().count() + 1;
        if size > OUTLINE_MAX {
            let _ = write!(s, "\n({} more. Use find to narrow it down.)", total - i);
            break;
        }
        s.push('\n');
        s.push_str(&l);
    }
    s
}

/// Two looks show the same thing (places don't count).
pub fn same(a: &View, b: &View) -> bool {
    a.win.hwnd == b.win.hwnd && a.win.title == b.win.title && a.url == b.url && a.elems.len() == b.elems.len() && a.elems.iter().zip(&b.elems).all(|(x, y)| line(x) == line(y))
}

/// Whether the window shows something else than before. Where typing goes doesn't count: a press
/// moves that at once, and the app's own answer may still be coming.
pub fn moved(a: &View, b: &View) -> bool {
    a.win.title != b.win.title
        || a.url != b.url
        || a.elems.len() != b.elems.len()
        || a.elems.iter().zip(&b.elems).any(|(x, y)| x.kind != y.kind || x.name != y.name || words(x, false) != words(y, false))
}

/// What a look answers: for someone who has seen this window before only what changed since, and otherwise all of it.
pub fn answer(prev: Option<&View>, v: &View, find: Option<&str>) -> String {
    match prev.filter(|_| find.is_none()) {
        Some(p) if p.id == v.id => format!("{}\nNothing changed since {}.", head(v), v.id),
        Some(p) => changes(p, v).unwrap_or_else(|| outline(v, None)),
        None => outline(v, find),
    }
}

/// What changed, in a few lines; None when the whole outline is the clearer answer: too much
/// changed, or there are look-alike controls that only make sense beside the text around them.
pub fn changes(old: &View, new: &View) -> Option<String> {
    if old.win.hwnd != new.win.hwnd {
        return None;
    }
    if count(&new.elems).iter().any(|(k, n)| *n > 1 && !k.1.trim().is_empty()) {
        return None;
    }
    let was: HashMap<u32, String> = old.elems.iter().filter(|e| e.id > 0).map(|e| (e.id, line(e))).collect();
    let is: HashMap<u32, String> = new.elems.iter().filter(|e| e.id > 0).map(|e| (e.id, line(e))).collect();
    let mut out: Vec<String> = Vec::new();
    for e in new.elems.iter().filter(|e| e.id > 0) {
        match was.get(&e.id) {
            None => out.push(format!("new: {}", is[&e.id])),
            Some(w) if *w != is[&e.id] => out.push(format!("now: {}", is[&e.id])),
            _ => {}
        }
    }
    let gone: Vec<String> = old.elems.iter().filter(|e| e.id > 0 && !is.contains_key(&e.id)).map(|e| e.id.to_string()).collect();
    if !gone.is_empty() {
        out.push(format!("gone: {}", gone.join(", ")));
    }
    let texts = |v: &View| -> HashMap<String, i32> {
        let mut m = HashMap::new();
        for e in v.elems.iter().filter(|e| e.id == 0) {
            *m.entry(line(e)).or_insert(0) += 1;
        }
        m
    };
    let mut left = texts(old);
    for e in new.elems.iter().filter(|e| e.id == 0) {
        let l = line(e);
        match left.get_mut(&l) {
            Some(n) if *n > 0 => *n -= 1,
            _ => out.push(format!("new text: {}", &l[2..])),
        }
    }
    let lost: i32 = left.values().sum();
    if lost > 0 {
        out.push(format!("{lost} line(s) of text gone"));
    }
    let touched = out.len() + gone.len();
    if touched > CHANGES_MAX || touched * 5 > new.elems.len().max(10) * 2 {
        return None;
    }
    let mut s = head(new);
    if out.is_empty() {
        s.push_str("\nNothing visible changed. Numbers from before still work.");
    } else {
        s.push_str("\nWhat changed (other numbers from before still work):\n");
        s.push_str(&out.join("\n"));
    }
    Some(s)
}

/// Quotes go too: a sentence has a name in quotes, so it can't have any in it.
fn plain(s: &str) -> String {
    s.to_lowercase().replace(['&', '…', '\u{200b}', '"', '“', '”'], "").replace("...", "").split_whitespace().collect::<Vec<_>>().join(" ")
}

/// Everything that goes by this name, in the order it is read: those with the exact name, or else those that have it and
/// their keys behind it ("Save\tCtrl+S"), or start with it, or hold it.
pub fn fits<'a>(elems: &'a [Elem], name: &str, to_type: bool) -> Vec<&'a Elem> {
    let want = plain(name);
    if want.is_empty() {
        return Vec::new();
    }
    let pool: Vec<(&Elem, String)> = elems.iter().filter(|e| e.id > 0 && (!to_type || editable(e) || e.password)).map(|e| (e, plain(&e.name))).filter(|(_, n)| !n.is_empty()).collect();
    let of = |t: &dyn Fn(&Elem, &str) -> bool| -> Vec<&'a Elem> { pool.iter().filter(|(e, n)| t(e, n)).map(|(e, _)| *e).collect() };
    let tries: [&dyn Fn(&Elem, &str) -> bool; 4] = [&|_, n| n == want, &|e, n| n.starts_with(&want) && plain(&super::show::split_keys(&e.name).0) == want, &|_, n| n.starts_with(&want), &|_, n| n.contains(&want)];
    tries.iter().map(|t| one_a_place(of(t))).find(|hits| !hits.is_empty()).unwrap_or_default()
}

/// Two things that fill the same place are one to a person: a tab, and the button inside it. The one that does something when
/// it is pressed stands for both.
fn one_a_place(hits: Vec<&Elem>) -> Vec<&Elem> {
    let size = |r: &[i32; 4]| r[2] as i64 * r[3] as i64;
    let fills = |a: &[i32; 4], b: &[i32; 4]| inside(a, b) && size(a) * 10 >= size(b) * 6;
    let does = |e: &Elem| e.can.invoke || e.can.toggle || e.can.expand;
    let mut out: Vec<&Elem> = Vec::with_capacity(hits.len());
    for e in hits {
        match out.iter_mut().find(|o| fills(&e.rect, &o.rect) || fills(&o.rect, &e.rect)) {
            Some(o) if does(e) && !does(o) => *o = e,
            Some(_) => {}
            None => out.push(e),
        }
    }
    out
}

/// Finds a control by its name. Two that fit equally well is an error that lists them, never a guess.
pub fn find<'a>(elems: &'a [Elem], name: &str, to_type: bool) -> Result<&'a Elem, String> {
    if plain(name).is_empty() {
        return Err("Give the control's name or number.".into());
    }
    match fits(elems, name, to_type).as_slice() {
        [] => Err(format!("Nothing called \"{}\" is showing.", crate::win_mcp::clean_text(name, 60))),
        [one] => Ok(one),
        many => {
            let list: Vec<String> = many.iter().take(6).map(|e| line(e)).collect();
            Err(format!("{} things fit \"{}\". Use a number: {}", many.len(), crate::win_mcp::clean_text(name, 60), list.join("; ")))
        }
    }
}

/// The second of that name, or the last (-1).
pub fn nth<'a>(elems: &'a [Elem], name: &str, nth: i32, to_type: bool) -> Result<&'a Elem, String> {
    let all = fits(elems, name, to_type);
    let name = crate::win_mcp::clean_text(name, 60);
    if all.is_empty() {
        return Err(format!("Nothing called \"{name}\" is showing."));
    }
    let at = if nth < 0 { all.len() as i64 + nth as i64 } else { nth as i64 - 1 };
    usize::try_from(at).ok().and_then(|i| all.get(i).copied()).ok_or_else(|| match all.len() {
        1 => format!("Only one thing called \"{name}\" is showing."),
        n => format!("Only {n} things called \"{name}\" are showing."),
    })
}

/// The smallest control under a point on the screen.
pub fn at(elems: &[Elem], x: i32, y: i32) -> Option<&Elem> {
    elems
        .iter()
        .filter(|e| e.id > 0 && x >= e.rect[0] && y >= e.rect[1] && x < e.rect[0] + e.rect[2] && y < e.rect[1] + e.rect[3])
        .min_by_key(|e| e.rect[2] as i64 * e.rect[3] as i64)
}

/// A spot in the view's picture as a point on the screen.
pub fn spot(v: &View, x: i32, y: i32) -> Result<(i32, i32), String> {
    let [pw, ph] = v.picture.ok_or("x and y are spots in a picture. Look with picture: true first.")?;
    if x < 0 || y < 0 || x >= pw as i32 || y >= ph as i32 {
        return Err(format!("That spot is outside the picture ({pw} by {ph})."));
    }
    let [l, t, w, h] = v.win.rect;
    let on = |p: i32, pic: u32, from: i32, size: i32| from + ((p as f64 + 0.5) * size as f64 / pic.max(1) as f64) as i32;
    Ok((on(x, pw, l, w), on(y, ph, t, h)))
}

/// Whether a window shows some words, in one place or run on from one piece of text to the next. Big
/// and small letters are the same, and a password never counts.
pub fn shows(view: &View, words: &str) -> bool {
    let even = |s: &str| s.to_lowercase().split_whitespace().collect::<Vec<_>>().join(" ");
    let words = even(words);
    let mut all = String::new();
    for e in view.elems.iter().filter(|e| !e.password) {
        for text in [Some(e.name.as_str()), e.value.as_deref()].into_iter().flatten().filter(|t| !t.trim().is_empty()) {
            all.push_str(&even(text));
            all.push(' ');
        }
    }
    !words.is_empty() && all.contains(&words)
}

/// The words a person would read in a window, in order: the document on its own when a text box
/// takes up a good part of the window or holds a lot of text, otherwise the text on show. Buttons,
/// menus and password fields are left out. A link counts only inside a line of text, so a page's
/// menu isn't read out. Ends at a sentence where it can.
pub fn readable(view: &View, max: usize) -> String {
    let elems = &view.elems;
    let area = |r: &[i32; 4]| r[2].max(0) as i64 * r[3].max(0) as i64;
    let boxes = || elems.iter().filter(|e| matches!(e.kind, "text area" | "field") && !e.password && e.value.is_some());
    // What the window is for, however little is in it: a page with one line on it is that line,
    // not the words in the bar below it.
    let page = boxes().filter(|e| area(&e.rect) * 3 >= area(&view.win.rect).max(1)).max_by_key(|e| area(&e.rect)).and_then(|e| e.value.as_deref());
    let doc = boxes().filter(|e| e.kind == "text area").filter_map(|e| e.value.as_deref()).map(str::trim).max_by_key(|v| v.len());
    let mut out = String::new();
    if let Some(d) = page.or(doc.filter(|d| d.chars().count() >= 40)) {
        out.push_str(d);
    } else {
        let mut line: Option<[i32; 4]> = None;
        for e in elems.iter().filter(|e| !e.password) {
            let words = e.name.trim();
            let middle = e.rect[1] + e.rect[3] / 2;
            let in_line = e.kind == "link" && line.is_some_and(|l| middle >= l[1] && middle < l[1] + l[3]);
            if words.is_empty() || !(e.kind == "text" || in_line) {
                continue;
            }
            if !out.is_empty() {
                let same = line.is_some_and(|l| middle >= l[1] && middle < l[1] + l[3]);
                out.push_str(if same || out.ends_with(['.', '!', '?', ':', ',', ';']) { " " } else { ". " });
            }
            out.push_str(words);
            line = Some(e.rect);
        }
        if out.is_empty() {
            out.push_str(doc.unwrap_or(""));
        }
    }
    let out = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if out.chars().count() <= max {
        return out;
    }
    let cut: String = out.chars().take(max).collect();
    let end = [". ", "! ", "? "].iter().filter_map(|m| cut.rfind(m)).max().map(|i| i + 1).filter(|i| *i > cut.len() / 2);
    match end {
        Some(i) => cut[..i].to_string(),
        None => format!("{}…", cut.rsplit_once(' ').map(|(a, _)| a).unwrap_or(&cut)),
    }
}

pub fn inside(a: &[i32; 4], b: &[i32; 4]) -> bool {
    a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3]
}

/// Leaves out what only repeats something: text that says the name of the control it sits in
/// ("Save" inside the Save button), a list row that only holds a link of the same name, and the
/// name cell of a file in File Explorer (which would also rename the file). Anything inside a
/// password field goes too. An open menu can come twice, as a window of its own and as a part of
/// the one it opened from: its lines count once.
pub fn tidy(elems: Vec<Elem>) -> Vec<Elem> {
    let secret: Vec<[i32; 4]> = elems.iter().filter(|e| e.password).map(|e| e.rect).collect();
    let mut had = std::collections::HashSet::with_capacity(elems.len());
    let mut out: Vec<Elem> = Vec::with_capacity(elems.len());
    for e in elems {
        if !e.password && (secret.iter().any(|r| inside(&e.rect, r)) || e.auto_id == "System.ItemNameDisplay") {
            continue;
        }
        if !had.insert((e.kind, e.name.clone(), e.auto_id.clone(), e.rect, e.can)) {
            continue;
        }
        if out.last().is_some_and(|p| p.kind == "item" && p.can == Can::default() && e.kind != "text" && p.name == e.name && inside(&e.rect, &p.rect)) {
            out.pop();
        }
        if e.kind == "text" {
            if e.name.trim().is_empty() {
                continue;
            }
            let repeats = out.iter().rev().take(6).any(|p| (p.name == e.name || p.value.as_deref() == Some(e.name.as_str())) && inside(&e.rect, &p.rect));
            if repeats {
                continue;
            }
        }
        out.push(e);
    }
    out
}
