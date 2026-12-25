//! Watching on Windows (docs/plans/buddy-watches-you.md, "How"). Lens's hooks say that a button or a key went down, UI
//! Automation says what was there, and `pc::watch` makes steps of the two. The hooks are in place for as long as the bar that
//! says so shows, and which letter was typed never leaves them.

use super::point::{frame_of, in_corner, lens_button, menus, named, ours, root_at, Reader, BUDDY, DESKTOP, TASKBAR};
use super::*;
use crate::input::{self, Feature, KeyEvent, MouseEvent};
use crate::pc::watch::hands::{act_of, Act, Eyes, Seen, Spot, Text};
use crate::pc::watch::notes::{called, corner, Thing};
use crate::pc::watch::session::{self, Around, Bar, Session, Told, WatchNews};
use crate::pc::watch::{of_windows, BAR_TITLE, LENS};
use crate::pc::{app_name, show};
use std::collections::HashSet;
use std::hash::{Hash, Hasher};
use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::Ole::SafeArrayDestroy;
use windows::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;

/// How often Lens looks at what they did, and at the screen as a whole.
const TICK: Duration = Duration::from_millis(15);
const AROUND: Duration = Duration::from_millis(200);
/// The bar has a window of its own. That is up after this long, or won't come.
const COMES_UP: Duration = Duration::from_secs(10);
/// The bar and the hooks may be gone for a moment, when Windows or Lens puts them up anew.
const AGAIN: Duration = Duration::from_millis(1_500);
/// Something can fill the screen for a moment, such as Windows' own snipping. Lens looks at nothing meanwhile.
const FILLS: Duration = Duration::from_secs(3);
/// How much of a field Lens reads.
const READS: usize = 20_000;
/// So many things are known again once they were seen.
const KEPT: usize = 24;

const ALREADY: &str = "I'm watching already. Say done when that's all.";
const LOCKED: &str = "The PC is locked, so there's nothing to watch.";
const FILLED: &str = "Something fills the whole screen, so you couldn't see that I'm watching. Ask me again when it doesn't.";
const NOT_UP: &str = "The bar that says I'm watching didn't come up, so I'm not watching.";
const HEARS_NOTHING: &str = "Windows doesn't tell me what you press just now, so I can't watch. Try again in a moment.";

/// Watches what they do until they say that they are done. The answer comes once Lens does watch: the bar is up by then.
pub fn watch(name: Option<String>, bar: Box<dyn Bar>) -> Result<WatchNews, String> {
    let env = crate::presence::win::env();
    if env.locked || env.fullscreen {
        return Err(if env.locked { LOCKED } else { FILLED }.into());
    }
    let (say, says) = mpsc::channel();
    let (id, twice) = (session::next_id(), unsafe { GetDoubleClickTime() } as u64);
    let watch = Session::new(id, name, twice);
    if !session::begin(watch.news(), say) {
        return Err(ALREADY.into());
    }
    let (answer, first) = mpsc::channel();
    let started = std::thread::Builder::new().name("lens-pc-watch".into()).spawn(move || {
        let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        let done = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| run(watch, &says, &*bar, &answer)));
        session::finish(id);
        if !matches!(done, Ok(true)) {
            bar.gone();
        }
    });
    if let Err(e) = started {
        session::finish(id);
        return Err(e.to_string());
    }
    first.recv_timeout(COMES_UP + AGAIN * 2).map_err(|_| NOT_UP.to_string())?
}

/// True: whoever started it has heard how it ended.
fn run(mut watch: Session, says: &mpsc::Receiver<Told>, bar: &dyn Bar, answer: &mpsc::Sender<Result<WatchNews, String>>) -> bool {
    let not = |why: String| {
        let _ = answer.send(Err(why));
        false
    };
    let mut eyes = match Sees::new() {
        Ok(e) => e,
        Err(why) => return not(why),
    };
    // They see that Lens watches before it does.
    bar.up(&watch.news());
    if !soon(COMES_UP, || bar.shows(), |up| *up) {
        return not(NOT_UP.into());
    }
    eyes.wake();
    let (to, acts) = mpsc::channel();
    let hooks = Hooks::on(to);
    if !soon(AGAIN, || hooks.live(), |live| *live) {
        return not(HEARS_NOTHING.into());
    }
    let clock = Instant::now();
    bar.tell(&watch.news());
    if answer.send(Ok(watch.news())).is_err() {
        // Nobody waits for it any more.
        return false;
    }
    let now = || clock.elapsed().as_millis() as u64 + 1;
    let (mut bar_up, mut live, mut free) = (Instant::now(), Instant::now(), Instant::now());
    let (mut around, mut looked) = (None, Instant::now());
    let mut done: Vec<Act> = Vec::new();
    loop {
        done.extend(acts.recv_timeout(TICK).ok().into_iter().chain(acts.try_iter()));
        if around.is_none() || looked.elapsed() >= AROUND {
            looked = Instant::now();
            let env = crate::presence::win::env();
            let since = |so: bool, at: &mut Instant| {
                if so {
                    *at = Instant::now();
                }
                at.elapsed()
            };
            let (no_bar, no_hooks, filled) = (since(bar.shows(), &mut bar_up), since(hooks.live(), &mut live), since(!env.fullscreen, &mut free));
            around = Some(Around { locked: env.locked, fullscreen: filled >= FILLS, bar: no_bar < AGAIN, hears: no_hooks < AGAIN });
        }
        let all = around.expect("it was looked at just now");
        let hidden = free.elapsed() > AROUND * 2 || bar_up.elapsed() > AROUND * 2;
        if hidden && !all.locked && !all.fullscreen && all.bar {
            // The bar can't be seen right now, so nothing counts until it can.
            done = vec![Act::Gap];
            continue;
        }
        let at = cursor();
        let (say, back) = says.try_recv().map_or((None, None), |(say, back)| (Some(say), back));
        // Whatever a key of Lens's own brings up, the app in front never got it.
        let hands: Vec<Act> = done.drain(..).map(|act| if matches!(&act, Act::Key(c) if bar.takes(c)) { Act::Switch } else { act }).collect();
        let over = watch.tick(now(), (at.x, at.y), &hands, say, all, &mut eyes, bar);
        if let Some(back) = back {
            let _ = back.send(watch.news());
        }
        if over {
            return true;
        }
    }
}

// ----------------------------------------------------------------------------------------- the hooks

/// Where the hooks put what they hear. None: nobody watches.
static TO: Mutex<Option<mpsc::Sender<Act>>> = Mutex::new(None);

/// Lens's place among the hooks, for as long as it watches.
struct Hooks;

impl Hooks {
    fn on(to: mpsc::Sender<Act>) -> Hooks {
        *TO.lock().unwrap_or_else(|e| e.into_inner()) = Some(to);
        input::claim_keyboard(Feature::WatchMe);
        input::claim_mouse(Feature::WatchMe);
        Hooks
    }
    fn live(&self) -> bool {
        input::keyboard_live(Feature::WatchMe) && input::mouse_live(Feature::WatchMe)
    }
}

impl Drop for Hooks {
    fn drop(&mut self) {
        input::release_keyboard(Feature::WatchMe);
        input::release_mouse(Feature::WatchMe);
        *TO.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
}

/// Windows holds the key or the click until this is back, so it never waits. It never swallows either.
fn heard(act: Act) {
    if let Some(to) = TO.try_lock().ok().as_ref().and_then(|to| to.as_ref()) {
        let _ = to.send(act);
    }
}

pub(crate) fn input_key(e: &KeyEvent) -> bool {
    // What Lens types itself is nothing that they did.
    if e.down() && e.extra != crate::clip::uia::LENS_EXTRA_INFO {
        let keys = [held(0x11), held(0x12), held(0x10), held(0x5B) || held(0x5C)];
        if let Some(act) = act_of(e.vk, keys, held(0xA5)) {
            heard(act);
        }
    }
    false
}

pub(crate) fn input_mouse(e: &MouseEvent) -> bool {
    let at = (e.x, e.y);
    let act = match e.msg {
        _ if e.extra == crate::clip::uia::LENS_EXTRA_INFO => return false,
        WM_LBUTTONDOWN => Act::Down { at, right: false },
        WM_LBUTTONUP => Act::Up { at, right: false },
        WM_RBUTTONDOWN => Act::Down { at, right: true },
        WM_RBUTTONUP => Act::Up { at, right: true },
        _ => return false,
    };
    heard(act);
    false
}

pub(crate) fn input_gap() {
    heard(Act::Gap);
}

// ------------------------------------------------------------------------------------------ the eyes

/// The window that something is done in.
struct Place {
    /// Right there: for a menu that is the menu.
    here: HWND,
    /// The window it belongs to.
    main: HWND,
    /// What a sentence calls the app. Empty: the taskbar, the desktop, the Dock.
    app: String,
    /// Lens stays out of it.
    away: bool,
}

/// The window that another one belongs to: a menu or a drop-down is part of the one it opened from.
fn main_of(h: HWND) -> HWND {
    let top = |h: HWND| Some(unsafe { GetAncestor(h, GA_ROOTOWNER) }).filter(|t| !t.0.is_null()).unwrap_or(h);
    let (own, front) = (top(h), unsafe { GetForegroundWindow() });
    // Some popups have no owner. The window they opened from keeps the keyboard, so it is the one in front.
    let popup = unsafe { GetWindowLongPtrW(h, GWL_STYLE) } as u32 & (WS_POPUP.0 | WS_CAPTION.0) == WS_POPUP.0;
    if own == h && popup && !front.0.is_null() && front != h && pid_of(front) == pid_of(h) { top(front) } else { own }
}

/// Windows of Lens's own that are like an app: what is pressed there is nothing that opens another one.
const LENS_APPS: [&str; 6] = ["Lens Control Center", "Lens Buddy", "Lens Magic", "Lens Command", "Lens Apps", "Lens Studio"];

/// None: a Buddy, the bar or the card for an OK, which are no part of what they show.
fn place(h: HWND) -> Option<Place> {
    let main = main_of(h);
    if ours(h) {
        let named = title(h);
        if [BUDDY, BAR_TITLE, "Lens: Needs your OK"].contains(&named.as_str()) {
            return None;
        }
        let small = crate::coreapps::APPS.iter().any(|a| a.title == named);
        let away = small || LENS_APPS.contains(&named.as_str()) || crate::app::watcher::own_app_windows().contains(&(h.0 as isize));
        return Some(Place { here: h, main, app: if away { LENS.into() } else { String::new() }, away });
    }
    let (class, win) = (class_of(main), win_of(main, title(main), frame_of(main)));
    if [class.as_str(), class_of(h).as_str()].iter().any(|c| TASKBAR.contains(c) || DESKTOP.contains(c)) || of_windows(&win.exe, &class) {
        return Some(Place { here: h, main, app: String::new(), away: false });
    }
    Some(Place { here: h, main, app: app_name(&win.exe), away: allowed(&win).is_err() })
}

struct Sees {
    read: Reader,
    /// What was seen lately, to read it again.
    things: VecDeque<(u64, IUIAutomationElement)>,
    /// Windows of Chrome and Electron apps that were asked for their list.
    woken: HashSet<isize>,
    front: (isize, String),
}

impl Sees {
    fn new() -> Result<Sees, String> {
        Ok(Sees { read: Reader::new()?, things: VecDeque::new(), woken: HashSet::new(), front: (0, String::new()) })
    }

    /// The number that Windows has for a thing, the same whenever it is asked.
    fn id(&self, e: &IUIAutomationElement) -> Option<u64> {
        unsafe {
            let ids = e.GetRuntimeId().ok().filter(|a| !a.is_null())?;
            let mut at = std::ptr::null_mut::<i32>();
            let n = self.read.eng.auto.IntSafeArrayToNativeArray(ids, &mut at);
            let _ = SafeArrayDestroy(ids);
            let n = n.ok().filter(|n| *n > 0 && !at.is_null())?;
            let mut h = std::hash::DefaultHasher::new();
            std::slice::from_raw_parts(at, n as usize).hash(&mut h);
            CoTaskMemFree(Some(at as *const _));
            Some(h.finish())
        }
    }

    fn keep(&mut self, e: &IUIAutomationElement) -> u64 {
        static NEXT: AtomicU64 = AtomicU64::new(1);
        let id = self.id(e).unwrap_or_else(|| NEXT.fetch_add(1, Ordering::Relaxed));
        self.things.retain(|(was, _)| *was != id);
        self.things.push_back((id, e.clone()));
        if self.things.len() > KEPT {
            self.things.pop_front();
        }
        id
    }

    /// The first look at an app takes longest, so that comes before they are told to go ahead.
    fn wake(&mut self) {
        if let Some(p) = Some(unsafe { GetForegroundWindow() }).filter(|h| !h.0.is_null()).and_then(place).filter(|p| !p.away && !p.app.is_empty()) {
            let _ = self.read.eng.list(&win_of(p.main, title(p.main), frame_of(p.main)));
            self.focus();
        }
    }

    fn thing(&self, id: u64) -> Option<IUIAutomationElement> {
        self.things.iter().find(|(was, _)| *was == id).map(|(_, e)| e.clone())
    }

    /// All that is known of a window that Lens looks no further into.
    fn whole(p: &Place) -> Seen {
        Seen { id: p.here.0 as usize as u64, away: p.away, thing: Thing { app: p.app.clone(), window: p.here.0 as isize as i64, rect: frame_of(p.here), ..Thing::default() } }
    }

    /// `elems` go from the smallest thing up, and `i` is the one that is meant.
    fn seen(&mut self, p: &Place, elems: &[Elem], all: &[IUIAutomationElement], i: usize) -> Seen {
        let e = &elems[i];
        let thing = Thing {
            app: p.app.clone(),
            window: p.here.0 as isize as i64,
            name: named(elems, i),
            kind: e.kind,
            rect: e.rect,
            types: model::editable(e),
            password: e.password,
            on: e.on,
            opens: e.can.expand && e.open != Some(true) && matches!(e.kind, "menu item" | "list box" | "split button" | "button"),
            corner: corner(e, in_corner(elems, i), frame_of(p.main), unsafe { IsZoomed(p.main) }.as_bool()),
            ..Thing::default()
        };
        Seen { id: self.keep(&all[i]), thing, away: false }
    }
}

impl Eyes for Sees {
    fn under(&mut self, at: Spot) -> Option<Seen> {
        let at = POINT { x: at.0, y: at.1 };
        let Some(h) = root_at(at) else { return Some(Seen::default()) };
        if let Some((main, name, rect)) = lens_button(h, at) {
            let mut seen = Sees::whole(&place(main)?);
            let button = Elem { kind: "button", name: name.into(), rect, ..Elem::default() };
            seen.id ^= name.len() as u64;
            seen.thing = Thing { name: name.into(), kind: "button", rect, corner: corner(&button, true, rect, name == "Restore"), ..seen.thing };
            return Some(seen);
        }
        let p = place(h)?;
        if p.away || p.app.is_empty() {
            return Some(Sees::whole(&p));
        }
        let (mut elems, mut all) = self.read.under(at);
        // Chrome and Electron apps build their list only once someone asks: at first there is a page and no more.
        let class = class_of(h);
        if (class.starts_with("Chrome_WidgetWin") || class.starts_with("Mozilla")) && self.woken.insert(h.0 as isize) {
            for _ in 0..5 {
                if show::meant(&elems).is_some_and(|i| !elems[i].name.trim().is_empty() && !matches!(elems[i].kind, "page" | "window" | "group")) {
                    break;
                }
                std::thread::sleep(Duration::from_millis(120));
                (elems, all) = self.read.under(at);
            }
        }
        Some(match show::meant(&elems) {
            Some(i) => self.seen(&p, &elems, &all, i),
            None => Seen { thing: Thing { rect: [at.x, at.y, 1, 1], ..Sees::whole(&p).thing }, ..Seen::default() },
        })
    }

    fn which(&mut self, seen: &mut Seen) {
        let main = main_of(hwnd(seen.thing.window));
        let Ok((mut elems, _)) = self.read.eng.list(&win_of(main, title(main), frame_of(main))) else { return };
        model::number(&mut elems, None);
        if let Some((name, nth)) = called(&elems, &seen.thing) {
            (seen.thing.name, seen.thing.nth) = (name, nth);
        }
    }

    fn focus(&mut self) -> Option<Seen> {
        let h = unsafe { GetForegroundWindow() };
        if h.0.is_null() {
            return Some(Seen::default());
        }
        let p = place(h)?;
        if p.away || p.app.is_empty() {
            return Some(Sees::whole(&p));
        }
        let Some(e) = self.read.focused() else { return Some(Sees::whole(&p)) };
        let x = Reader::any(&e, 0);
        Some(self.seen(&p, &[x], &[e], 0))
    }

    fn text(&mut self, id: u64) -> Option<Text> {
        let e = self.thing(id)?;
        let has = unsafe {
            let own = e.GetCurrentPropertyValueEx(UIA_ValueValuePropertyId, true).ok().and_then(|v| BSTR::try_from(&v).ok());
            own.or_else(|| e.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId).ok()?.DocumentRange().ok()?.GetText(READS as i32 + 1).ok())?
        };
        // Two bytes a letter, or four for some.
        Some(if has.len() > READS { Text::Long } else { Text::Is(has.to_string()) })
    }

    fn tick(&mut self, thing: &Thing) -> Option<bool> {
        let named = |s: &str| show::split_keys(s).0.replace('&', "").trim_end_matches(['.', '…']).to_lowercase();
        let want = named(&thing.name);
        menus(main_of(hwnd(thing.window))).into_iter().find(|(line, _)| named(&line.text) == want).map(|(_, on)| on)
    }

    fn on(&mut self, id: u64) -> Option<bool> {
        let e = self.thing(id)?;
        let is = unsafe { e.GetCurrentPatternAs::<IUIAutomationTogglePattern>(UIA_TogglePatternId).ok()?.CurrentToggleState() };
        is.ok().map(|is| is == ToggleState_On)
    }

    fn front(&mut self) -> String {
        let h = unsafe { GetForegroundWindow() };
        if self.front.0 != h.0 as isize {
            let app = Some(h).filter(|h| !h.0.is_null()).and_then(place).filter(|p| !p.away).map(|p| p.app).unwrap_or_default();
            if !app.is_empty() {
                // Those that build their list only once someone asks begin now.
                let _ = unsafe { self.read.eng.auto.ElementFromHandle(h) };
            }
            self.front = (h.0 as isize, app);
        }
        self.front.1.clone()
    }
}
