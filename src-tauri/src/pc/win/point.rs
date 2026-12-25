//! The Windows side of showing somebody something (docs/plans/buddy-shows-you.md): what is under the pointer, which
//! control goes by a name, in menus that aren't open too, whose window it is, and a ring that stays with it. Nothing here
//! presses or types anything, and the pointer stays where the person has it. The most that happens to a window is that it
//! comes to the front, when what was asked for is behind another one.
//!
//! Each question has a thread of its own for as long as its ring is up, with its own way into UI Automation, so an app that
//! is slow to answer holds up nothing else.

use super::super::show::{self, About, Ask, Found, MenuLine, ShowNeed, Owner, Place};
use super::super::clicks::{self, Ear};
use super::super::pointing::{Due, Pointing, Told};
use super::super::showing::{self, End, Eyes, Frame, Hand, Over, Ring, ShowAsked, ShowHow, ShowNews, ShowWord, Showing, Shown, Sight, Stage, Thing, Want};
use super::super::{app_name, On};
pub(super) use crate::buddy::desk::TITLE as BUDDY;
use super::*;
use std::ffi::c_void;
use std::hash::{Hash, Hasher};
use windows::core::{w, PCWSTR};
use windows::Win32::Foundation::RECT;
use windows::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW};

/// How long the ring round the pointer stays when that is all they asked for.
const POINTER: Duration = Duration::from_millis(2_400);
/// Half the side of the ring round the pointer.
const ROUND: i32 = 32;
/// How often the ring looks where it belongs, and how often it says that it is still there.
const TICK: Duration = Duration::from_millis(40);
/// Round the pointer it goes along with that, so it looks at every picture of the screen.
const ALONG: Duration = Duration::from_millis(16);
const STILL_THERE: Duration = Duration::from_millis(400);
/// The pointer rests once it hasn't moved for this long. Lens waits for that this long at most.
const RESTS: Duration = Duration::from_millis(700);
const RESTS_MAX: Duration = Duration::from_secs(15);
const REST_SAYS: &str = "Rest your pointer on it.";
/// For one thing after the other, and what stands at the pointer until the first.
const EACH_SAYS: &str = "Rest your pointer on anything, and I'll say what it is. Esc stops it.";
const EACH_HERE: &str = "Rest your pointer on anything.";
/// How often a thing that was told is looked at again: it can scroll away, or be switched on.
const EACH_LOOKS: Duration = Duration::from_millis(250);
/// How long an app may take until there is something to say.
const ANSWER_MAX: Duration = Duration::from_secs(12);
/// "The next one" is about what was shown this lately.
const OTHER_TTL: Duration = Duration::from_secs(180);
/// The first ring since Lens started needs a window of its own. That is there after this many ms, or won't come.
const COMES_UP: u64 = 10_000;
/// How long a window may take to come to the front.
const FRONT: Duration = Duration::from_millis(600);
const UIA_E_ELEMENTNOTAVAILABLE: u32 = 0x8004_0201;

/// What was shown last, for "the next one": what they asked for, the window, and which one it was.
static LAST: Mutex<Option<(Instant, show::Thing, i64, usize)>> = Mutex::new(None);

/// Shows somebody something. `None`: Lens isn't as sure as it has to be that this is what they mean.
pub fn show(want: Want, stage: Box<dyn Stage>) -> Result<Option<Shown>, String> {
    let (answer, first) = mpsc::channel();
    let (done, over) = mpsc::channel();
    std::thread::Builder::new()
        .name("lens-pc-show".into())
        .spawn(move || {
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            let how = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| match Point::new(stage, ShowAsked::of(&want.ask)) {
                Ok(p) => p.run(&want, &answer),
                Err(e) => {
                    let _ = answer.send(Err(e));
                    None
                }
            }));
            if let Ok(Some(how)) = how {
                let _ = done.send(how);
            }
        })
        .map_err(|e| e.to_string())?;
    let news = first.recv_timeout(ANSWER_MAX).map_err(|_| "That app isn't answering. Try again in a moment.".to_string())??;
    Ok(news.map(|news| Shown { news, over }))
}

// ------------------------------------------------------------------------------------ windows and files

pub(super) fn frame_of(h: HWND) -> [i32; 4] {
    let mut r = RECT::default();
    let size = std::mem::size_of::<RECT>() as u32;
    unsafe {
        let seen = windows::Win32::Graphics::Dwm::DwmGetWindowAttribute(h, windows::Win32::Graphics::Dwm::DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut _ as *mut c_void, size);
        if seen.is_err() || r.right <= r.left {
            let _ = GetWindowRect(h, &mut r);
        }
    }
    [r.left, r.top, r.right - r.left, r.bottom - r.top]
}

/// The window a spot on the screen belongs to.
pub(super) fn root_at(at: POINT) -> Option<HWND> {
    let h = unsafe { GetAncestor(WindowFromPoint(at), GA_ROOT) };
    (!h.0.is_null()).then_some(h)
}

pub(super) fn ours(h: HWND) -> bool {
    pid_of(h) == std::process::id()
}

/// Whether somebody who typed a question has their pointer where they typed it, and not on what they mean.
fn asks_here(at: POINT) -> bool {
    root_at(at).is_some_and(|h| ours(h) && (title(h) == BUDDY || h == unsafe { GetForegroundWindow() }))
}

/// The windows that are the taskbar, and those that are the desktop.
pub(super) const TASKBAR: [&str; 4] = ["Shell_TrayWnd", "Shell_SecondaryTrayWnd", "TopLevelWindowForOverflowXamlIsland", "NotifyIconOverflowWindow"];
pub(super) const DESKTOP: [&str; 2] = ["Progman", "WorkerW"];

/// What a person calls the place a window is: an app, or a part of the screen.
fn place_of(h: HWND, win: &Win) -> String {
    let named = title(h);
    match class_of(h).as_str() {
        c if TASKBAR.contains(&c) => show::ON_TASKBAR.into(),
        c if DESKTOP.contains(&c) => show::ON_DESKTOP.into(),
        _ if ours(h) && named.starts_with("Lens Dock") => show::ON_DOCK.into(),
        _ if ours(h) && named.starts_with("Lens Top Bar") => show::ON_TOP_BAR.into(),
        _ if ours(h) => "Lens".into(),
        _ => calls_itself(&win.exe, &app_of(h).1),
    }
}

/// An app's name: the one Lens knows, or else what its file says, when that is a name and not a sentence.
fn calls_itself(exe: &str, path: &str) -> String {
    let name = app_name(exe);
    if !name.eq_ignore_ascii_case(exe.trim_end_matches(".exe")) {
        return name;
    }
    let [says] = file_says(path, ["FileDescription"]);
    says.filter(|s| s.chars().count() <= 32 && !s.to_lowercase().ends_with(".exe")).unwrap_or(name)
}

/// What a program's file says about itself, under these names.
fn file_says<const N: usize>(path: &str, names: [&str; N]) -> [Option<String>; N] {
    let wide = |s: &str| s.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let file = wide(path);
    let mut out = [const { None }; N];
    unsafe {
        let size = GetFileVersionInfoSizeW(PCWSTR(file.as_ptr()), None);
        if path.is_empty() || size == 0 || size > 4_000_000 {
            return out;
        }
        // Words in it stand on even places: u32 keeps them there.
        let mut all = vec![0u32; size as usize / 4 + 1];
        if GetFileVersionInfoW(PCWSTR(file.as_ptr()), 0, size, all.as_mut_ptr() as *mut c_void).is_err() {
            return out;
        }
        let part = |what: &str| -> Option<&[u16]> {
            let what = wide(what);
            let (mut at, mut len) = (std::ptr::null_mut::<c_void>(), 0u32);
            let there = VerQueryValueW(all.as_ptr() as *const c_void, PCWSTR(what.as_ptr()), &mut at, &mut len).as_bool() && !at.is_null() && len > 0;
            there.then(|| std::slice::from_raw_parts(at as *const u16, len as usize))
        };
        // The languages it has, and the two most have. The first length is in bytes, the others are in letters.
        let mut spoken: Vec<String> = part("\\VarFileInfo\\Translation").map(|l| l[..l.len() / 2].chunks_exact(2).take(6).map(|l| format!("{:04x}{:04x}", l[0], l[1])).collect()).unwrap_or_default();
        spoken.extend(["040904b0", "040904e4", "000004b0"].map(String::from));
        for (says, name) in out.iter_mut().zip(names) {
            *says = spoken.iter().find_map(|l| {
                let words = String::from_utf16_lossy(part(&format!("\\StringFileInfo\\{l}\\{name}"))?);
                let words = crate::win_mcp::clean_text(words.split('\0').next()?, 100);
                (!words.is_empty()).then_some(words)
            });
        }
    }
    out
}

/// The lines of a window's menus that aren't open, as Windows has them, and whether each has a tick. Most newer apps draw
/// their own menus, and have none here.
pub(super) fn menus(h: HWND) -> Vec<(MenuLine, bool)> {
    fn walk(menu: HMENU, path: &mut Vec<String>, out: &mut Vec<(MenuLine, bool)>) {
        let lines = unsafe { GetMenuItemCount(menu) }.clamp(0, 120);
        for i in 0..lines {
            if out.len() >= 600 {
                return;
            }
            let mut buf = [0u16; 160];
            let n = unsafe { GetMenuStringW(menu, i as u32, Some(&mut buf), MF_BYPOSITION) }.clamp(0, buf.len() as i32) as usize;
            let text = String::from_utf16_lossy(&buf[..n]);
            if text.trim().is_empty() {
                continue;
            }
            if !path.is_empty() {
                let state = unsafe { GetMenuState(menu, i as u32, MF_BYPOSITION) };
                out.push((MenuLine { path: path.clone(), text: text.clone() }, state != u32::MAX && state & MF_CHECKED.0 != 0));
            }
            let sub = unsafe { GetSubMenu(menu, i) };
            if !sub.is_invalid() && path.len() < 3 {
                path.push(show::split_keys(&text).0);
                walk(sub, path, out);
                path.pop();
            }
        }
    }
    let mut out = Vec::new();
    let bar = unsafe { GetMenu(h) };
    if !bar.is_invalid() {
        walk(bar, &mut Vec::new(), &mut out);
    }
    out
}

/// Lens's own buttons in the corner of an app's window: the app's window, the name of the one there, and where that is.
pub(super) fn lens_button(over: HWND, at: POINT) -> Option<(HWND, &'static str, [i32; 4])> {
    if class_of(over) != "LensNativeCaptionOverlay" {
        return None;
    }
    let main = HWND(unsafe { GetPropW(over, w!("LensCaptionTarget")) }.0);
    if main.0.is_null() || !unsafe { IsWindow(main) }.as_bool() {
        return None;
    }
    let (all, f) = (frame_of(over), frame_of(main));
    let left = all[0] + all[2] / 2 < f[0] + f[2] / 2;
    let scale = unsafe { windows::Win32::UI::HiDpi::GetDpiForWindow(main) }.max(96) as f32 / 96.0;
    let from_edge = if left { at.x - all[0] } else { all[0] + all[2] - 1 - at.x };
    let (which, near, far) = crate::caption_paint::button_from_edge(from_edge, scale, left, crate::win_caption_engine::order());
    let name = match which {
        0 if unsafe { IsZoomed(main) }.as_bool() => "Restore",
        0 => "Maximise",
        1 => "Minimise",
        _ => "Close",
    };
    let x = if left { all[0] + near } else { all[0] + all[2] - far };
    Some((main, name, [x, all[1], far - near, all[3]]))
}

/// No ring shows now: the PC is locked, or an app fills the screen.
fn unseen() -> bool {
    let env = crate::presence::win::env();
    env.locked || env.fullscreen
}

/// Pressed, or pressed since the last time this was asked.
fn struck(vk: u16) -> bool {
    (unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8001) != 0
}

// -------------------------------------------------------------------------------------- one question

struct Point {
    id: u64,
    asked: ShowAsked,
    read: Reader,
    stage: Box<dyn Stage>,
    began: Instant,
}

/// Reads one thing at a time: what an outline needs, and what a person would like to know.
pub(super) struct Reader {
    pub(super) eng: Engine,
    near: IUIAutomationCacheRequest,
    up: IUIAutomationTreeWalker,
}

/// Something to say, and what to ring for it.
struct Out<'a> {
    news: ShowNews,
    ring: Option<(Showing, Watch<'a>)>,
}

/// The thing in the ring.
enum What {
    Elem(IUIAutomationElement),
    /// The whole window.
    Window,
    /// A spot in it, and where the window was then.
    Spot([i32; 4], [i32; 4]),
}

impl Reader {
    pub(super) fn new() -> Result<Reader, String> {
        let eng = Engine::new()?;
        unsafe {
            let near = eng.auto.CreateCacheRequest().map_err(|e| text_of(&e))?;
            for id in CACHED {
                near.AddProperty(id).map_err(|e| text_of(&e))?;
            }
            for id in [
                UIA_HelpTextPropertyId,
                UIA_FullDescriptionPropertyId,
                UIA_LegacyIAccessibleDescriptionPropertyId,
                UIA_LegacyIAccessibleHelpPropertyId,
                UIA_AcceleratorKeyPropertyId,
                UIA_IsOffscreenPropertyId,
                UIA_RangeValueValuePropertyId,
                UIA_RangeValueMinimumPropertyId,
                UIA_RangeValueMaximumPropertyId,
            ] {
                // An older Windows doesn't know all of them, and can do without.
                let _ = near.AddProperty(id);
            }
            let up = eng.auto.ControlViewWalker().map_err(|e| text_of(&e))?;
            Ok(Reader { eng, near, up })
        }
    }

    /// One thing as an outline has it, also what an outline leaves out.
    pub(super) fn any(e: &IUIAutomationElement, i: usize) -> Elem {
        elem(e, i).unwrap_or_else(|| {
            let text = |s: windows::core::Result<BSTR>| s.map(|s| s.to_string()).unwrap_or_default();
            unsafe {
                let r = e.CachedBoundingRectangle().unwrap_or_default();
                Elem {
                    kind: show::other_kind(e.CachedControlType().map(|c| c.0).unwrap_or(0)).unwrap_or("group"),
                    name: text(e.CachedName()),
                    auto_id: text(e.CachedAutomationId()),
                    class: text(e.CachedClassName()),
                    rect: [r.left, r.top, r.right - r.left, r.bottom - r.top],
                    enabled: e.CachedIsEnabled().map(|b| b.as_bool()).unwrap_or(true),
                    can: Can { invoke: flag(e, UIA_IsInvokePatternAvailablePropertyId), ..Can::default() },
                    src: i,
                    ..Elem::default()
                }
            }
        })
    }

    /// What is under a spot, from the smallest thing up to its window.
    pub(super) fn under(&self, at: POINT) -> (Vec<Elem>, Vec<IUIAutomationElement>) {
        let (mut elems, mut all) = (Vec::new(), Vec::new());
        let mut next = unsafe { self.eng.auto.ElementFromPointBuildCache(at, &self.near) }.ok();
        while let Some(e) = next.take() {
            let x = Reader::any(&e, elems.len());
            if x.kind != "window" && elems.len() < 9 {
                next = unsafe { self.up.GetParentElementBuildCache(&e, &self.near) }.ok();
            }
            elems.push(x);
            all.push(e);
        }
        (elems, all)
    }

    /// What has the keyboard.
    pub(super) fn focused(&self) -> Option<IUIAutomationElement> {
        unsafe { self.eng.auto.GetFocusedElementBuildCache(&self.near) }.ok()
    }
}

/// The words in a button that its app gave no name. `elems` go from the smallest thing up, and `i` is the button.
pub(super) fn named(elems: &[Elem], i: usize) -> String {
    let own = elems[i].name.trim();
    if own.is_empty() { elems[..i].iter().rev().map(|x| x.name.trim()).find(|n| !n.is_empty()).unwrap_or_default().into() } else { own.into() }
}

/// Whether a button is one of those in the corner of a window, as Windows or the app itself draws them.
pub(super) fn in_corner(elems: &[Elem], i: usize) -> bool {
    elems[i].kind == "button" && elems[i + 1..].iter().take(2).any(|x| x.kind == "title bar")
}

impl Point {
    fn new(stage: Box<dyn Stage>, asked: ShowAsked) -> Result<Point, String> {
        Ok(Point { id: showing::next_id(), asked, read: Reader::new()?, stage, began: Instant::now() })
    }

    /// Milliseconds, never 0.
    fn now(&self) -> u64 {
        self.began.elapsed().as_millis() as u64 + 1
    }

    fn news(&self, how: ShowHow, words: impl Into<String>) -> ShowNews {
        ShowNews { id: self.id, asked: self.asked, how, words: words.into(), name: String::new(), kind: String::new(), app: String::new(), at: None, press: None, never: false, more: false, steps: false }
    }

    fn run(&self, want: &Want, answer: &mpsc::Sender<Result<Option<ShowNews>, String>>) -> Option<Over> {
        let (say, heard) = mpsc::channel();
        let at = cursor();
        if want.ask == Ask::This && want.typed && asks_here(at) {
            showing::begin(self.id, say);
            answer.send(Ok(Some(self.news(ShowHow::Waits, REST_SAYS)))).ok()?;
            let over = self.once_it_rests(want, &heard);
            self.stage.ring(self.id, None);
            showing::finish(self.id);
            return over;
        }
        if want.ask == Ask::Each {
            showing::begin(self.id, say);
            let news = self.news(ShowHow::Waits, EACH_SAYS);
            answer.send(Ok(Some(news.clone()))).ok()?;
            let over = self.each(news, &heard);
            self.stage.ring(self.id, None);
            showing::finish(self.id);
            return Some(over);
        }
        let out = match self.look(want, at) {
            Ok(Some(out)) => out,
            Ok(None) => {
                let _ = answer.send(Ok(None));
                return None;
            }
            Err(why) => {
                let _ = answer.send(Err(why));
                return None;
            }
        };
        let rings = out.ring.is_some() || want.ask == Ask::Pointer;
        if rings {
            // The ring that is up goes when this one comes, and not for something that has only words.
            showing::begin(self.id, say);
        }
        if answer.send(Ok(Some(out.news.clone()))).is_err() {
            // Nobody waits for it any more.
            showing::finish(self.id);
            return None;
        }
        let over = match out.ring {
            Some((show, eyes)) => self.follow(want, show, eyes, &out.news, 0, &heard),
            None if rings => self.round(&out.news, POINTER, true, &heard),
            None => return None,
        };
        self.stage.ring(self.id, None);
        showing::finish(self.id);
        over
    }

    /// Their pointer was where they typed: what it rests on next is what they mean. Whoever asked has its answer already
    /// ("Rest your pointer on it"), so all there is to say from here on is told.
    fn once_it_rests(&self, want: &Want, heard: &mpsc::Receiver<ShowWord>) -> Option<Over> {
        let Some(at) = self.rests(heard) else {
            self.stage.tell(&self.news(ShowHow::Late, ""));
            return Some(Over::End(End::Late));
        };
        let (news, ring) = match self.look(want, at) {
            Ok(Some(out)) => (ShowNews { id: self.id, ..out.news }, out.ring),
            Ok(None) => (self.news(ShowHow::On, "There is nothing under your pointer."), None),
            Err(why) => (self.news(ShowHow::On, why), None),
        };
        self.stage.tell(&news);
        match ring {
            Some((show, eyes)) => self.follow(want, show, eyes, &news, 1, heard),
            // Words only: they stand at the pointer until they are read.
            None => self.round(&news, Duration::from_millis(showing::glance_ms(&news.words)), false, heard),
        }
    }

    /// The ring round the pointer.
    fn around(&self, at: POINT, words: &str, goes: bool) -> Ring {
        Ring { id: self.id, step: 0, rect: [at.x - ROUND, at.y - ROUND, 2 * ROUND, 2 * ROUND], words: words.into(), round: true, goes, opens: false, many: false }
    }

    /// Waits until the pointer rests on something other than where it was typed. The ring goes along with it meanwhile.
    fn rests(&self, heard: &mpsc::Receiver<ShowWord>) -> Option<POINT> {
        let (began, mut at, mut since) = (Instant::now(), cursor(), Instant::now());
        let mut drawn = None;
        let _ = struck(keys::ESC);
        while began.elapsed() < RESTS_MAX {
            let now = cursor();
            if drawn != Some((now.x, now.y)) {
                drawn = Some((now.x, now.y));
                self.stage.ring(self.id, Some(&self.around(now, REST_SAYS, false)));
            }
            if (now.x - at.x).abs() > 3 || (now.y - at.y).abs() > 3 {
                (at, since) = (now, Instant::now());
            } else if since.elapsed() >= RESTS && !asks_here(now) {
                return Some(now);
            }
            if !matches!(heard.recv_timeout(ALONG), Err(mpsc::RecvTimeoutError::Timeout)) || struck(keys::ESC) {
                return None;
            }
        }
        None
    }

    fn look(&self, want: &Want, at: POINT) -> Result<Option<Out<'_>>, String> {
        match &want.ask {
            Ask::Pointer => {
                let screens: Vec<[i32; 4]> = crate::presence::win::monitors().iter().map(|m| [m.rect.x, m.rect.y, m.rect.w, m.rect.h]).collect();
                let news = ShowNews { at: Some([at.x - ROUND, at.y - ROUND, 2 * ROUND, 2 * ROUND]), kind: "pointer".into(), ..self.news(ShowHow::On, show::pointer_words(&screens, (at.x, at.y))) };
                Ok(Some(Out { news, ring: None }))
            }
            Ask::This | Ask::Each => self.this(at, want.typed, "").map(Some),
            Ask::Whose => self.whose(at, want.typed).map(Some),
            Ask::Where(thing) => self.place(want, thing, None, false),
            Ask::Keys(thing) => self.place(want, thing, None, true),
            Ask::Other => {
                let last = LAST.lock().unwrap_or_else(|e| e.into_inner()).clone().filter(|(when, ..)| when.elapsed() < OTHER_TTL);
                match last {
                    Some((_, thing, window, at)) => self.place(want, &show::Thing { window: Some(window.to_string()), ..thing }, Some(at + 1), false),
                    None if want.need == ShowNeed::Any => Err("Lens hasn't shown you anything in the last minutes.".into()),
                    None => Ok(None),
                }
            }
            Ask::Step { window, view, on } => self.step(want, window.clone(), view.as_deref(), on).map(Some),
        }
    }

    // ---------------------------------------------------------------------------- what is under the pointer

    /// Whose window is asked about: the one under the pointer, or the one in front when they typed that here.
    fn asked_about(&self, at: POINT, typed: bool) -> Result<(HWND, Win), String> {
        let h = if typed && asks_here(at) { front().map(|w| hwnd(w.hwnd)) } else { root_at(at) }.ok_or("There is no window under your pointer.")?;
        let win = win_of(h, title(h), frame_of(h));
        if ours(h) {
            if crate::presence::win::env().locked {
                return Err("The PC is locked or showing a security prompt.".into());
            }
        } else {
            allowed(&win)?;
        }
        Ok((h, win))
    }

    /// What is under a spot, and a ring for it. `said`: the app they were told about last, which needn't be said again.
    fn this(&self, at: POINT, typed: bool, said: &str) -> Result<Out<'_>, String> {
        let over = root_at(at).ok_or("There is nothing under your pointer.")?;
        if let Some((main, name, rect)) = lens_button(over, at) {
            let win = win_of(main, title(main), frame_of(main));
            allowed(&win)?;
            let elem = Elem { kind: "button", name: name.into(), rect, enabled: true, ..Elem::default() };
            let about = About { app: place_of(main, &win), elem, caption: true, ..About::default() };
            let eyes = Watch::new(self, win, What::Spot(rect, frame_of(main)), rect);
            return Ok(self.glance(about, eyes, said));
        }
        let (h, win) = self.asked_about(at, false)?;
        if ours(h) && title(h) == BUDDY && !typed {
            return Ok(Out { news: ShowNews { id: 0, kind: "buddy".into(), name: "Buddy".into(), ..self.news(ShowHow::On, "That's Buddy.") }, ring: None });
        }
        let app = place_of(h, &win);
        let (mut elems, mut all) = self.read.under(at);
        // Chrome and Electron apps build their list only once someone asks: at first there is a page and no more.
        let class = class_of(h);
        if ours(h) || class.starts_with("Chrome_WidgetWin") || class.starts_with("Mozilla") {
            let mut tries = 0;
            while tries < 5 && show::meant(&elems).is_none_or(|i| elems[i].name.trim().is_empty() || matches!(elems[i].kind, "page" | "window" | "group")) {
                tries += 1;
                std::thread::sleep(Duration::from_millis(120));
                (elems, all) = self.read.under(at);
            }
        }
        let Some(i) = show::meant(&elems) else {
            return Ok(Out { news: ShowNews { id: 0, app: app.clone(), ..self.news(ShowHow::On, format!("That's part of {app}. The app says no more about it.")) }, ring: None });
        };
        let e = Elem { name: named(&elems, i), ..elems[i].clone() };
        let caption = in_corner(&elems, i);
        let about = self.about(&all[i], e, app, caption);
        let eyes = Watch::of(self, win, &all[i], &elems[i], false);
        Ok(self.glance(about, eyes, said))
    }

    /// Says what a thing is, with a ring round it for a moment.
    fn glance<'a>(&'a self, about: About, eyes: Watch<'a>, said: &str) -> Out<'a> {
        let rect = about.elem.rect;
        let news = ShowNews { name: about.name(), kind: about.elem.kind.into(), app: about.app.clone(), at: Some(rect), ..self.news(ShowHow::On, about.words_after(said)) };
        let show = Showing::glance(rect, false, self.now(), showing::glance_ms(&news.words));
        Out { news, ring: Some((show, eyes)) }
    }

    fn whose(&self, at: POINT, typed: bool) -> Result<Out<'_>, String> {
        let over = root_at(at).and_then(|h| lens_button(h, at));
        let (h, win) = match over {
            Some((main, ..)) => {
                let win = win_of(main, title(main), frame_of(main));
                allowed(&win)?;
                (main, win)
            }
            None => self.asked_about(at, typed)?,
        };
        let place = place_of(h, &win);
        let owner = if ours(h) || matches!(place.as_str(), show::ON_TASKBAR | show::ON_DESKTOP) {
            Owner { app: place.clone(), maker: Some(if ours(h) { "Campton".into() } else { "Microsoft Corporation".into() }), file: None }
        } else {
            let path = app_of(h).1;
            let [app, maker] = file_says(&path, ["FileDescription", "CompanyName"]);
            let mut parts = path.rsplit(['\\', '/']);
            let file = parts.next().zip(parts.next()).map(|(file, folder)| (file.to_string(), folder.to_string()));
            Owner { app: app.unwrap_or_else(|| place.clone()), maker, file }
        };
        let rect = frame_of(h);
        let news = ShowNews { name: owner.app.clone(), kind: "window".into(), app: place, at: Some(rect), ..self.news(ShowHow::On, owner.words()) };
        let show = Showing::glance(rect, false, self.now(), showing::glance_ms(&news.words));
        Ok(Out { news, ring: Some((show, Watch::new(self, win, What::Window, rect))) })
    }

    /// All there is to say about one thing.
    fn about(&self, e: &IUIAutomationElement, elem: Elem, app: String, caption: bool) -> About {
        let e = unsafe { e.BuildUpdatedCache(&self.read.near) }.unwrap_or_else(|_| e.clone());
        let text = |id| unsafe { e.GetCachedPropertyValue(id) }.ok().and_then(|v| BSTR::try_from(&v).ok()).map(|s| s.to_string()).unwrap_or_default();
        let number = |id| unsafe { e.GetCachedPropertyValue(id) }.ok().and_then(|v| f64::try_from(&v).ok());
        let mut help = String::new();
        if !elem.password {
            for id in [UIA_FullDescriptionPropertyId, UIA_HelpTextPropertyId, UIA_LegacyIAccessibleDescriptionPropertyId, UIA_LegacyIAccessibleHelpPropertyId] {
                let more = text(id);
                if !more.trim().is_empty() && !help.contains(more.trim()) {
                    help.push_str(more.trim());
                    help.push('\n');
                }
            }
        }
        let level = match (elem.kind, number(UIA_RangeValueValuePropertyId), number(UIA_RangeValueMinimumPropertyId), number(UIA_RangeValueMaximumPropertyId)) {
            ("slider" | "progress bar" | "number", Some(v), Some(min), Some(max)) => show::level(v, min, max),
            _ => None,
        };
        About { app, elem, help, keys: text(UIA_AcceleratorKeyPropertyId), level, caption }
    }

    // --------------------------------------------------------------------------------- where something is

    /// Finds what they asked for and puts the ring round it, or round the menu that it is in. `nth`: not that one, the one after.
    fn place(&self, want: &Want, thing: &show::Thing, nth: Option<usize>, keys: bool) -> Result<Option<Out<'_>>, String> {
        let maybe = want.need != ShowNeed::Any;
        let win = match target(&PcCall::Look { window: thing.window.clone(), find: None, picture: false, since: None }) {
            Ok(w) => w,
            // It may not be about an app at all.
            Err(_) if maybe => return Ok(None),
            Err(e) => return Err(e),
        };
        let h = hwnd(win.hwnd);
        let (mut elems, all) = match self.read.eng.list(&win) {
            Ok(found) => found,
            Err(_) if maybe => return Ok(None),
            Err(e) => return Err(e),
        };
        model::number(&mut elems, None);
        let lines: Vec<MenuLine> = menus(h).into_iter().map(|(line, _)| line).collect();
        let place = show::seek(&elems, &lines, &win.exe, thing);
        if !want.need.met(place.as_ref()) {
            return Ok(None);
        }
        let (app, known) = (place_of(h, &win), show::known_keys(&thing.names));
        // "Add a page break" is about the page break.
        let name = thing.names.last().cloned().unwrap_or_default();
        Ok(Some(match place {
            None => {
                let words = if keys { show::keys_words(&name, &app, None, known) } else { Found::Nowhere { name: name.clone(), app: app.clone(), keys: known }.words() };
                Out { news: ShowNews { id: 0, name, app, ..self.news(ShowHow::On, words) }, ring: None }
            }
            Some(Place::Here(_, hits)) => {
                let at = nth.unwrap_or(0) % hits.len();
                let e = hits[at];
                let about = self.about(&all[e.src], e.clone(), app.clone(), false);
                let words = if keys {
                    show::keys_words(&about.name(), &app, Some(about.all_keys().as_str()).filter(|k| !k.is_empty()), known)
                } else if nth.is_some() && hits.len() < 2 {
                    show::only_words(&about.name())
                } else {
                    Found::Here { about: Box::new(about.clone()), many: hits.len(), at }.words()
                };
                *LAST.lock().unwrap_or_else(|e| e.into_inner()) = Some((Instant::now(), thing.clone(), win.hwnd, at));
                let press = (hits.len() == 1).then(|| show::press_say(&elems, e, &[], &app_name(&win.exe))).flatten();
                let news = ShowNews { name: about.name(), kind: e.kind.into(), app, press, never: show::never(e), more: hits.len() > 1, ..self.news(ShowHow::On, words) };
                let way = vec![about.name()];
                self.up_with(want, win, &all[e.src], e, news, way, keys)
            }
            Some(Place::Inside { opener, then, keys: own, sure }) => {
                let last = then.last().cloned().unwrap_or_default();
                let menu = show::split_keys(&opener.name).0;
                let own = own.or_else(|| known.filter(|_| !sure).map(str::to_string));
                if keys {
                    let words = show::keys_words(&last, &app, own.as_deref().filter(|_| sure), known);
                    return Ok(Some(Out { news: ShowNews { id: 0, name: last, app, ..self.news(ShowHow::On, words) }, ring: None }));
                }
                let words = Found::Inside { menu: menu.clone(), name: last.clone(), keys: own, sure }.words();
                let press = show::press_say(&elems, opener, &then, &app_name(&win.exe));
                let news = ShowNews { name: last, kind: "menu item".into(), app, press, ..self.news(ShowHow::On, words) };
                let way = [menu].into_iter().chain(then).collect();
                self.up_with(want, win, &all[opener.src], opener, news, way, false)
            }
        }))
    }

    /// A step that an AI shows: a control by its number or its name, as in `lens_pc_do`.
    fn step(&self, want: &Want, window: Option<String>, view: Option<&str>, on: &On) -> Result<Out<'_>, String> {
        let prev = view.map(|id| super::super::view(id).ok_or(VIEW_GONE)).transpose()?;
        let window = prev.as_ref().map(|v| v.win.hwnd.to_string()).or(window);
        let win = target(&PcCall::Look { window, find: None, picture: false, since: None })?;
        let (v, live) = self.read.eng.read(&win, prev.as_deref())?;
        if let Some(g) = want.guard.as_ref().filter(|_| risk::is_browser(&win.exe)) {
            g.page(v.url.as_deref(), &win.title, false)?;
        }
        let e = match on {
            On::Number(n) => v.elems.iter().find(|e| e.id == *n).ok_or_else(|| format!("Control {n} isn't there any more. Call lens_pc_look again."))?,
            On::Name(n) => model::find(&v.elems, n, false)?,
            On::Nth(n, nth) => model::nth(&v.elems, n, *nth, false)?,
            On::Spot(..) => return Err("Say what to show by its number or its name.".into()),
        };
        let ui = live.by_id.get(&e.id).ok_or("That control isn't there any more. Call lens_pc_look again.")?;
        let name = show::split_keys(&e.name).0;
        let app = place_of(hwnd(win.hwnd), &win);
        let news = ShowNews { name: name.clone(), kind: e.kind.into(), app, never: show::never(e), ..self.news(ShowHow::On, show::step_line(want.say.as_deref(), e)) };
        Ok(self.up_with(want, win, ui, e, news, vec![name], false))
    }

    /// Puts the ring on a control, and its window in front when something covers it.
    fn up_with<'a>(&'a self, want: &Want, win: Win, ui: &IUIAutomationElement, e: &Elem, mut news: ShowNews, way: Vec<String>, glance: bool) -> Out<'a> {
        let mut eyes = Watch::of(self, win, ui, e, model::editable(e) && !e.password);
        if !eyes.shows(&e.rect) {
            crate::win_windows::bring_forward(eyes.win.hwnd as isize);
            let began = Instant::now();
            while !eyes.shows(&eyes.rect_now().unwrap_or(e.rect)) && began.elapsed() < FRONT {
                std::thread::sleep(Duration::from_millis(15));
            }
        }
        let (rect, state) = match eyes.look() {
            Sight::Here { rect, state } => (rect, state),
            _ => match eyes.last {
                Sight::Here { rect, state } => (rect, state),
                _ => (e.rect, show::State::default()),
            },
        };
        news.at = Some(rect);
        let thing = Thing { rect, state, types: eyes.types };
        // What was pressed until now was the question.
        let held = eyes.hand().down;
        let show = if glance { Showing::glance(rect, held, self.now(), showing::glance_ms(&news.words)) } else { Showing::new(thing, way, held, self.now(), want.wait.as_millis() as u64) };
        Out { news, ring: Some((show, eyes)) }
    }

    // -------------------------------------------------------------------------- one thing after the other

    /// "Tell me as I point": whatever their pointer rests on, until they say that it is enough. The ring goes along with the
    /// pointer, and stands round each thing for as long as the pointer is on it.
    fn each(&self, mut news: ShowNews, heard: &mpsc::Receiver<ShowWord>) -> Over {
        let spot = |at: POINT| (at.x, at.y);
        let mut now = Pointing::new(spot(cursor()), self.now());
        let mut eyes: Option<Watch> = None;
        // How it was at the last look at it.
        let mut state: Option<show::State> = None;
        // What there is to say about a spot with nothing to ring, for as long as the pointer rests there.
        let (mut aside, mut app): (Option<((i32, i32), String)>, String) = (None, String::new());
        let (mut step, mut looked) = (0, Instant::now());
        let mut drawn: Option<(Ring, Instant)> = None;
        let _ = struck(keys::ESC);
        let over = loop {
            let at = cursor();
            match now.tick(self.now(), spot(at)) {
                Due::End => break Over::End(End::Seen),
                Due::Nothing => {}
                // On the Buddy, or on the window they typed it in: that isn't what they mean. And where the ring can't show,
                // Lens doesn't look.
                Due::Look if asks_here(at) || unseen() => {}
                Due::Look => match self.this(at, false, &app) {
                    Ok(Out { news: found, ring: Some((_, watch)) }) => {
                        let told = Told { rect: found.at.unwrap_or_default(), words: format!("{} {} {}", found.app, found.name, found.words) };
                        if now.found(told, spot(cursor()), self.now()) {
                            step += 1;
                            app = found.app.clone();
                            news = ShowNews { id: self.id, how: if step == 1 { ShowHow::On } else { ShowHow::Next }, ..found };
                            self.stage.tell(&news);
                        }
                        (eyes, looked, state) = (Some(watch), Instant::now(), None);
                    }
                    Ok(Out { news, .. }) => aside = Some((spot(at), news.words)),
                    Err(why) => aside = Some((spot(at), why)),
                },
            }
            aside = aside.filter(|(was, _)| now.rests_at(*was));
            if let Some(e) = eyes.as_mut().filter(|_| now.on().is_some() && looked.elapsed() >= EACH_LOOKS) {
                looked = Instant::now();
                match (e.window(), e.look()) {
                    (Frame::Open(_), Sight::Here { rect, state: s }) => {
                        now.moved(Some(rect), self.now());
                        if state.replace(s).is_some_and(|was| was != s) {
                            now.changed();
                        }
                    }
                    _ => now.moved(None, self.now()),
                }
            }
            let ring = match now.on() {
                Some(t) => Ring { step, rect: t.rect, words: news.words.clone(), round: false, many: true, ..self.around(at, "", false) },
                None => Ring { many: step > 0, ..self.around(at, aside.as_ref().map_or(if step == 0 { EACH_HERE } else { "" }, |(_, words)| words), false) },
            };
            if drawn.as_ref().is_none_or(|(was, when)| *was != ring || when.elapsed() >= STILL_THERE) {
                self.stage.ring(self.id, Some(&ring));
                drawn = Some((ring, Instant::now()));
            }
            if struck(keys::ESC) {
                break Over::Said(ShowWord::Stop);
            }
            match heard.recv_timeout(ALONG) {
                Ok(word) => break Over::Said(word),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => break Over::Said(ShowWord::Stop),
            }
        };
        self.stage.tell(&self.told(&news, if over == Over::End(End::Seen) { ShowHow::Seen } else { ShowHow::Stopped }, String::new(), news.name.clone()));
        over
    }

    // -------------------------------------------------------------------------------------- the ring

    /// Keeps the ring on it until that is over. `step`: which ring of this question it is.
    fn follow(&self, want: &Want, mut show: Showing, mut eyes: Watch, news: &ShowNews, step: usize, heard: &mpsc::Receiver<ShowWord>) -> Option<Over> {
        let mut ring = Ring { id: self.id, step, rect: news.at.unwrap_or_default(), words: news.words.clone(), round: false, goes: matches!(want.ask, Ask::Where(_) | Ask::Other | Ask::Step { .. }), opens: show.goes_on() || eyes.opens(), many: false };
        let mut drawn: Option<(Option<[i32; 4]>, Instant)> = None;
        let mut asked = Instant::now();
        let mut unseen = true;
        let _ = struck(keys::ESC);
        let over = loop {
            if unseen {
                unseen = self.comes_up();
                show.seen_from(self.now());
            }
            let tick = show.tick(self.now(), &mut eyes);
            if let Some(end) = tick.end {
                break Over::End(end);
            }
            if tick.turned.is_some() {
                let name = show.name().unwrap_or_default().to_string();
                (ring.step, ring.words, ring.opens) = (ring.step + 1, show::next_words(&name), show.goes_on() || eyes.opens());
                self.stage.tell(&ShowNews { at: tick.ring, ..self.told(news, ShowHow::Next, ring.words.clone(), name) });
            }
            if drawn.is_none_or(|(r, at)| r != tick.ring || at.elapsed() >= STILL_THERE) {
                if let Some(r) = tick.ring {
                    ring.rect = r;
                }
                self.stage.ring(self.id, tick.ring.is_some().then_some(&ring));
                drawn = Some((tick.ring, Instant::now()));
            }
            if struck(keys::ESC) {
                self.stage.esc();
                break Over::Said(ShowWord::Stop);
            }
            if let Some(g) = want.guard.as_ref().filter(|_| asked.elapsed() >= Duration::from_millis(200)) {
                asked = Instant::now();
                if let Err(why) = (g.go)() {
                    break Over::Stopped(why);
                }
            }
            match heard.recv_timeout(TICK) {
                Ok(word) => break Over::Said(word),
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                // Another one is shown now.
                Err(mpsc::RecvTimeoutError::Disconnected) => break Over::Said(ShowWord::Stop),
            }
        };
        let (how, words) = match &over {
            Over::End(end) => (end.how(), end.words(show.opened().unwrap_or_default())),
            Over::Said(ShowWord::Done) => (ShowHow::Used, String::new()),
            Over::Said(_) | Over::Stopped(_) => (ShowHow::Stopped, String::new()),
        };
        let name = show.name().map(str::to_string).filter(|n| !n.is_empty()).unwrap_or_else(|| news.name.clone());
        self.stage.tell(&self.told(news, how, words, name));
        Some(over)
    }

    /// The ring is on its way up still.
    fn comes_up(&self) -> bool {
        self.now() < COMES_UP && !self.stage.seen()
    }

    fn told(&self, news: &ShowNews, how: ShowHow, words: String, name: String) -> ShowNews {
        ShowNews { how, words, name, at: None, press: None, ..news.clone() }
    }

    /// The ring that closes in on the pointer, and goes along with it for as long as that takes to see or to read.
    fn round(&self, news: &ShowNews, stays: Duration, goes: bool, heard: &mpsc::Receiver<ShowWord>) -> Option<Over> {
        let (mut began, mut unseen) = (Instant::now(), true);
        let mut over = Over::End(End::Seen);
        let _ = struck(keys::ESC);
        while began.elapsed() < stays {
            self.stage.ring(self.id, Some(&self.around(cursor(), &news.words, goes)));
            if unseen {
                (began, unseen) = (Instant::now(), self.comes_up());
            }
            if !matches!(heard.recv_timeout(ALONG), Err(mpsc::RecvTimeoutError::Timeout)) || struck(keys::ESC) {
                over = Over::Said(ShowWord::Stop);
                break;
            }
        }
        self.stage.tell(&self.told(news, ShowHow::Seen, String::new(), news.name.clone()));
        Some(over)
    }
}

// ----------------------------------------------------------------------------------------- the eyes

struct Watch<'a> {
    p: &'a Point,
    win: Win,
    main: HWND,
    pids: Vec<u32>,
    on: What,
    types: bool,
    last: Sight,
    /// The mouse button that picks things: the right one for who has them the other way round.
    pick: u16,
    /// Hears the clicks once the ring is up.
    ear: Option<Ear>,
}

/// The input service's handler while a ring is up. What Lens itself presses is no click of theirs.
pub(crate) fn input_mouse(e: &crate::input::MouseEvent) -> bool {
    if e.extra != crate::clip::uia::LENS_EXTRA_INFO {
        clicks::note(e.msg, e.x, e.y);
    }
    false
}

impl<'a> Watch<'a> {
    fn new(p: &'a Point, win: Win, on: What, rect: [i32; 4]) -> Watch<'a> {
        let main = hwnd(win.hwnd);
        let pick = if unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0 { 0x02 } else { 0x01 };
        Watch { p, pids: pids(main), main, win, on, types: false, last: Sight::Here { rect, state: show::State::default() }, pick, ear: None }
    }

    /// `e`: how `ui` was a moment ago, for when its app is too busy to say how it is now.
    fn of(p: &'a Point, win: Win, ui: &IUIAutomationElement, e: &Elem, types: bool) -> Watch<'a> {
        let mut w = Watch { types, ..Watch::new(p, win, What::Elem(ui.clone()), e.rect) };
        w.last = Sight::Here { rect: e.rect, state: w.state(e, ui) };
        w
    }

    fn mine(&self, h: HWND) -> bool {
        !h.0.is_null() && (self.pids.contains(&pid_of(h)) || unsafe { GetAncestor(h, GA_ROOT) } == self.main)
    }

    /// It has a list or a menu that isn't open yet.
    fn opens(&self) -> bool {
        matches!(self.last, Sight::Here { state: show::State { open: Some(false), .. }, .. })
    }

    /// Whether some of it can be seen: its middle, or a spot nearer to one of its corners.
    fn shows(&self, r: &[i32; 4]) -> bool {
        let spots = [(2, 2), (1, 1), (3, 1), (1, 3), (3, 3)];
        r[2] > 0 && r[3] > 0 && spots.iter().any(|(x, y)| self.mine(unsafe { WindowFromPoint(POINT { x: r[0] + r[2] * x / 4, y: r[1] + r[3] * y / 4 }) }))
    }

    fn rect_now(&self) -> Option<[i32; 4]> {
        let What::Elem(e) = &self.on else { return None };
        let r = unsafe { e.CurrentBoundingRectangle() }.ok()?;
        (r.right > r.left).then_some([r.left, r.top, r.right - r.left, r.bottom - r.top])
    }

    /// How the thing is. What is typed in it is only ever a number here, so that Lens can tell that it changed.
    fn state(&self, x: &Elem, e: &IUIAutomationElement) -> show::State {
        let text = self.types.then(|| value(e)).flatten().map(|t| {
            let mut h = std::hash::DefaultHasher::new();
            t.hash(&mut h);
            h.finish()
        });
        show::State { on: x.on, open: x.open, selected: x.selected, focused: x.focused, text: text.unwrap_or(0) }
    }
}

impl Eyes for Watch<'_> {
    fn window(&mut self) -> Frame {
        unsafe {
            // Some apps only hide their window when it is closed.
            if !IsWindow(self.main).as_bool() || !IsWindowVisible(self.main).as_bool() {
                return Frame::Closed;
            }
            if IsIconic(self.main).as_bool() {
                return Frame::Minimised;
            }
            let mut r = RECT::default();
            match GetWindowRect(self.main, &mut r) {
                Ok(()) => Frame::Open([r.left, r.top, r.right - r.left, r.bottom - r.top]),
                Err(_) => Frame::Closed,
            }
        }
    }

    fn hand(&mut self) -> Hand {
        let up = self.ear.get_or_insert_with(Ear::new).since();
        let at = up.map_or_else(cursor, |u| POINT { x: u.x, y: u.y });
        // What Windows says counts too: the hook can be gone for a moment.
        let button = unsafe { GetAsyncKeyState(self.pick as i32) } as u16;
        let enter = [keys::ENTER, 0x20].map(struck).contains(&true);
        let tapped = up.map_or(button & 1 != 0, |u| u.click);
        Hand { x: at.x, y: at.y, down: button & 0x8000 != 0, up: up.is_some(), tapped, over: self.mine(unsafe { WindowFromPoint(at) }), enter }
    }

    fn look(&mut self) -> Sight {
        let e = match &self.on {
            What::Window => return Sight::Here { rect: frame_of(self.main), state: show::State::default() },
            What::Spot(r, was) => {
                let now = frame_of(self.main);
                // Buttons in the right corner stay in it when the window gets another width.
                let right = r[0] + r[2] / 2 > was[0] + was[2] / 2;
                let dx = if right { now[0] + now[2] - was[0] - was[2] } else { now[0] - was[0] };
                return Sight::Here { rect: [r[0] + dx, r[1] + now[1] - was[1], r[2], r[3]], state: show::State::default() };
            }
            What::Elem(e) => e,
        };
        let fresh = match unsafe { e.BuildUpdatedCache(&self.p.read.near) } {
            Ok(e) => e,
            Err(e) if e.code().0 as u32 == UIA_E_ELEMENTNOTAVAILABLE => return Sight::Gone,
            // Too busy to answer: it is as it was.
            Err(_) => return self.last,
        };
        let x = Reader::any(&fresh, 0);
        if x.rect[2] <= 0 || x.rect[3] <= 0 || flag(&fresh, UIA_IsOffscreenPropertyId) || !self.shows(&x.rect) {
            return Sight::Hidden;
        }
        self.last = Sight::Here { rect: x.rect, state: self.state(&x, &fresh) };
        self.last
    }

    fn turn_to(&mut self, name: &str) -> Option<Thing> {
        let (mut elems, all) = self.p.read.eng.list(&self.win).ok()?;
        model::number(&mut elems, None);
        let (fit, hits) = show::fitting(&elems, name)?;
        if fit == show::Fit::Holds {
            return None;
        }
        // What has opened comes first in the list. One that can't be seen isn't in a menu that is open.
        let e = hits.into_iter().find(|e| e.id > 0 && self.shows(&e.rect))?;
        self.on = What::Elem(all[e.src].clone());
        self.types = model::editable(e) && !e.password;
        let state = self.state(e, &all[e.src]);
        self.last = Sight::Here { rect: e.rect, state };
        Some(Thing { rect: e.rect, state, types: self.types })
    }
}
