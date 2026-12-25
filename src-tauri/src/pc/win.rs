//! The Windows side of fast PC control: UI Automation on one worker thread, input, pictures.
//!
//! Reading asks UI Automation for a window's visible controls with everything the outline needs in
//! one cached request, so a window costs one round trip to its app and not one per control. Acting
//! goes through the control's own patterns (Invoke, Toggle, Select, Expand, SetValue), which leave
//! the pointer and the front window alone; the pointer and the keyboard are the fallback.
//!
//! Before each step the live control is read again and judged again (`risk`), so a window that
//! changed under a plan stops the batch. The order of patterns, and never asking a password field
//! for its value, follow freefall (MIT); batching follows opensky (MIT).

pub mod point;
pub mod watch;

use super::keys::{self, Chord};
use super::model::{self, Can, Elem, View, Win};
use super::risk::{self, Risk};
use super::{Guard, On, PcCall, Press, Reply, Step, Target, BATCH_MAX, NOT_OPEN, PICTURE_MAX_W, VIEW_GONE};
use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, Instant};
use windows::core::{Interface, BSTR, VARIANT};
use windows::Win32::Foundation::{HWND, LPARAM, POINT, WPARAM};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::UI::Accessibility::*;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP,
    KEYEVENTF_UNICODE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_WHEEL, MOUSEINPUT,
    MOUSE_EVENT_FLAGS, VIRTUAL_KEY,
};
use windows::Win32::UI::WindowsAndMessaging::*;

/// Controls taken from one read, at most.
const MAX_ELEMS: usize = 2_500;
/// A window read faster than this is read once more right before the last press.
const QUICK_READ: Duration = Duration::from_millis(80);
/// Fields whose text is read, at most (each is a question of its own to the app).
const MAX_VALUES: usize = 120;
/// How long an app may take to answer one UI Automation request.
const UIA_TIMEOUT_MS: u32 = 2_000;
/// How long the caller waits for the worker: a full batch, its settling and a slow app.
const REPLY_MAX: Duration = Duration::from_secs(40);
/// Pauses between reads while a window settles after a step (about 0.6 s in all). Each read takes
/// time of its own, so two that agree are further apart than the pause.
const SETTLE_MS: [u64; 9] = [10, 20, 30, 45, 60, 80, 100, 120, 150];
/// Batches that can be taken back, and for how long.
const UNDOS_KEPT: usize = 20;
const UNDO_TTL: Duration = Duration::from_secs(3_600);
/// Longest old text kept for that.
const UNDO_TEXT_MAX: usize = 100_000;
/// A picture's bytes, at most: a reply line to an AI app holds 256 KB and base64 adds a third.
const PICTURE_MAX_BYTES: usize = 120_000;
/// How far the mouse may drift before Lens takes it as the person using it.
const MOUSE_DRIFT: i32 = 120;

// ------------------------------------------------------------------------------------- the window

fn hwnd(v: i64) -> HWND {
    crate::snip::win::hwnd_from(v)
}

fn file_name(path: &str) -> String {
    path.rsplit(['\\', '/']).next().unwrap_or(path).trim().to_lowercase()
}

fn pid_of(h: HWND) -> u32 {
    let mut pid = 0u32;
    unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
    pid
}

fn class_of(h: HWND) -> String {
    let mut buf = [0u16; 128];
    let n = unsafe { GetClassNameW(h, &mut buf) }.max(0) as usize;
    String::from_utf16_lossy(&buf[..n.min(buf.len())])
}

/// The processes a window belongs to: its own and, for a Store app, the app drawn inside the
/// frame Windows gives every Store app. The last one is the app itself.
fn pids(h: HWND) -> Vec<u32> {
    let mut v = vec![pid_of(h)];
    if class_of(h) == "ApplicationFrameWindow" {
        if let Ok(core) = unsafe { FindWindowExW(h, HWND::default(), windows::core::w!("Windows.UI.Core.CoreWindow"), None) } {
            v.push(pid_of(core));
        }
    }
    v
}

/// (exe file name, full path) of the app a window belongs to.
fn app_of(h: HWND) -> (String, String) {
    let path = pids(h).last().map(|p| crate::snip::win::process_exe(*p)).unwrap_or_default();
    (file_name(&path), path)
}

fn excluded() -> Vec<String> {
    crate::clip::service::with(|_, s| s.excluded_apps.clone())
}

fn win_of(h: HWND, title: String, rect: [i32; 4]) -> Win {
    Win { hwnd: h.0 as isize as i64, exe: app_of(h).0, title, rect }
}

fn listed(w: &crate::snip::service::WindowInfo) -> Win {
    win_of(hwnd(w.hwnd), w.title.clone(), [w.rect.x, w.rect.y, w.rect.w, w.rect.h])
}

pub fn front() -> Option<Win> {
    let f = crate::clip::uia::front_app_window()?;
    Some(win_of(hwnd(f.hwnd as i64), f.title, [0; 4]))
}

/// Finds the window a call is about and refuses the ones Lens stays out of. Quick: no UI
/// Automation, so it can run before the card.
pub fn target(call: &PcCall) -> Result<Win, String> {
    let (want, titles) = match call {
        PcCall::Look { window, .. } => (window.clone(), true),
        PcCall::Do { target: Target::Window(w), .. } => (w.clone(), false),
        PcCall::Show { target: Target::Window(w), .. } => (w.clone(), true),
        PcCall::Do { target: Target::View(id), .. } | PcCall::Show { target: Target::View(id), .. } => (Some(super::view(id).ok_or(VIEW_GONE)?.win.hwnd.to_string()), false),
    };
    let list = crate::snip::win::windows_list();
    let win = match want {
        None => {
            let front = crate::clip::uia::front_app_window().ok_or("No app window is open.")?;
            list.iter().find(|w| w.hwnd == front.hwnd as i64).map(listed).ok_or("The app in front has no window Lens can use. Give one from lens_windows.")?
        }
        Some(w) => match w.parse::<i64>() {
            Ok(id) => match list.iter().find(|w| w.hwnd == id) {
                Some(w) => listed(w),
                None if unsafe { IsIconic(hwnd(id)) }.as_bool() => return Err("That window is minimised. Bring it back with lens_window_action first.".into()),
                None => return Err("No open window with that id. Call lens_windows again.".into()),
            },
            Err(_) => {
                let q = w.to_lowercase();
                let all: Vec<Win> = list.iter().filter(|w| !w.title.is_empty()).map(listed).collect();
                all.iter()
                    .find(|w| super::is_named(w, &q))
                    .or_else(|| all.iter().filter(|_| titles).find(|w| w.title.to_lowercase().contains(&q)))
                    .cloned()
                    .ok_or_else(|| format!("{NOT_OPEN} \"{}\". Open it with lens_app, or pick one from lens_windows.", crate::win_mcp::clean_text(&w, 40)))?
            }
        },
    };
    allowed(&win)?;
    Ok(win)
}

/// The rules for which windows Lens uses at all; checked before the card and again before acting.
fn allowed(w: &Win) -> Result<(), String> {
    let h = hwnd(w.hwnd);
    if pids(h).contains(&std::process::id()) {
        return Err(risk::refused("lens", "", &[]).unwrap_or_default().into());
    }
    if let Some(why) = risk::refused(&w.exe, &w.title, &excluded()) {
        return Err(why.into());
    }
    if crate::win_rules::is_anti_cheat_process(&app_of(h).1) {
        return Err("Lens stays out of games with anti-cheat.".into());
    }
    let env = crate::presence::win::env();
    if env.locked {
        return Err("The PC is locked or showing a security prompt.".into());
    }
    if env.fullscreen || crate::clip::uia::is_fullscreen(h) {
        return Err("A full-screen app is in front, where the person couldn't see Lens at work. Try again when it isn't.".into());
    }
    Ok(())
}

/// The window and what it has open above it (menus, drop-downs, dialogs), top-most first.
fn surfaces(main: HWND) -> Vec<HWND> {
    let (own, thread) = (pids(main), unsafe { GetWindowThreadProcessId(main, None) });
    let mut out = Vec::new();
    unsafe {
        let mut h = GetTopWindow(None).unwrap_or_default();
        let mut steps = 0;
        while !h.0.is_null() && steps < 500 && out.len() < 4 {
            steps += 1;
            if h == main {
                break;
            }
            if IsWindowVisible(h).as_bool() && own.contains(&pid_of(h)) {
                let owned = GetAncestor(h, GA_ROOTOWNER) == main && h != main;
                let menu = class_of(h) == "#32768" && GetWindowThreadProcessId(h, None) == thread;
                let mut cloaked = 0u32;
                let _ = windows::Win32::Graphics::Dwm::DwmGetWindowAttribute(h, windows::Win32::Graphics::Dwm::DWMWA_CLOAKED, &mut cloaked as *mut _ as *mut _, 4);
                if (owned || menu) && cloaked == 0 {
                    out.push(h);
                }
            }
            h = GetWindow(h, GW_HWNDNEXT).unwrap_or_default();
        }
    }
    out.push(main);
    out
}

// ------------------------------------------------------------------------------------- the worker

type Job = Box<dyn FnOnce(&Result<Engine, String>, &mut Live) + Send>;

/// The live controls behind the last looks, by view. Only the worker touches them.
#[derive(Default)]
struct Live {
    views: VecDeque<(String, LiveView)>,
    /// What batches changed, newest last. A field's old text lives here and nowhere else.
    undos: VecDeque<(String, Instant, Vec<Acted>)>,
}

/// A step that did something: what kind, and the way back when there is one.
type Acted = (&'static str, Option<Back>);

/// The way back for one step. `set` is what Lens left there: when it isn't there any more, the
/// person or the app changed it since, and that wins.
struct Back {
    ui: IUIAutomationElement,
    was: Was,
}

enum Was {
    Text { had: String, set: String },
    Tick { had: i32, set: i32 },
}

impl Back {
    fn apply(&self) -> Result<(), String> {
        const CHANGED: &str = "it was changed since, so Lens left it.";
        let gone = |_| "it isn't there any more.".to_string();
        unsafe {
            match &self.was {
                Was::Text { had, set } => {
                    if self.ui.CurrentIsPassword().map_err(gone)?.as_bool() {
                        return Err("Lens never uses password fields.".into());
                    }
                    let p = self.ui.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).map_err(gone)?;
                    if p.CurrentValue().map_err(gone)?.to_string() != *set {
                        return Err(CHANGED.into());
                    }
                    p.SetValue(&BSTR::from(had.as_str())).map_err(|_| "the app didn't take it back.".to_string())?;
                    match soon(TAKES, || value(&self.ui), |v| v.as_deref() == Some(had)) {
                        Some(v) if v != *set || had == set => Ok(()),
                        _ => Err("the app didn't take it back.".into()),
                    }
                }
                Was::Tick { had, set } => {
                    let p = self.ui.GetCurrentPatternAs::<IUIAutomationTogglePattern>(UIA_TogglePatternId).map_err(gone)?;
                    let mut at = p.CurrentToggleState().map_err(gone)?.0;
                    if at != *set {
                        return Err(CHANGED.into());
                    }
                    // A box with three states takes two presses.
                    for _ in 0..2 {
                        p.Toggle().map_err(|_| "the app didn't take it back.".to_string())?;
                        at = soon(TAKES, || p.CurrentToggleState(), |s| s.as_ref().map_or(true, |s| s.0 != at)).map_err(gone)?.0;
                        if at == *had {
                            return Ok(());
                        }
                    }
                    Err("the app didn't take it back.".into())
                }
            }
        }
    }
}

/// How long an app may take to show a value it accepted. Browsers answer first and show it a
/// moment later.
const TAKES: Duration = Duration::from_millis(300);

/// Reads until `ok`, or the time is up; the last answer either way.
fn soon<T>(max: Duration, read: impl Fn() -> T, ok: impl Fn(&T) -> bool) -> T {
    let started = Instant::now();
    let mut wait = 3;
    loop {
        let now = read();
        if ok(&now) || started.elapsed() >= max {
            return now;
        }
        std::thread::sleep(Duration::from_millis(wait));
        wait = (wait * 2).min(30);
    }
}

#[derive(Default, Clone)]
struct LiveView {
    by_id: HashMap<u32, IUIAutomationElement>,
    address: Option<IUIAutomationElement>,
}

impl Live {
    fn keep(&mut self, id: &str, v: LiveView) {
        self.views.retain(|(k, _)| k != id);
        self.views.push_back((id.to_string(), v));
        while self.views.len() > super::VIEWS_KEPT {
            self.views.pop_front();
        }
    }
    fn keep_undo(&mut self, id: &str, steps: Vec<Acted>) {
        self.undos.retain(|(_, at, _)| at.elapsed() < UNDO_TTL);
        self.undos.push_back((id.to_string(), Instant::now(), steps));
        while self.undos.len() > UNDOS_KEPT {
            self.undos.pop_front();
        }
    }
    fn undo(&mut self, id: &str) -> Result<String, String> {
        self.undos.retain(|(_, at, _)| at.elapsed() < UNDO_TTL);
        let i = self.undos.iter().position(|(k, _, _)| k == id).ok_or("That is too old to undo.")?;
        let steps = &self.undos[i].2;
        let out: Vec<(&'static str, Result<(), String>)> =
            steps.iter().rev().map(|(kind, back)| (*kind, back.as_ref().map_or_else(|| Err("can't be undone.".into()), Back::apply))).collect();
        let said = super::undone_words(&out);
        if said.is_ok() {
            self.undos.remove(i);
        }
        said
    }
    fn get(&self, id: &str) -> Option<LiveView> {
        self.views.iter().find(|(k, _)| k == id).map(|(_, v)| v.clone())
    }
}

static BUSY: AtomicBool = AtomicBool::new(false);
static NEXT_VIEW: AtomicU64 = AtomicU64::new(1);

fn worker() -> Result<mpsc::Sender<Job>, String> {
    static W: Mutex<Option<mpsc::Sender<Job>>> = Mutex::new(None);
    let mut slot = W.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(tx) = slot.as_ref() {
        return Ok(tx.clone());
    }
    let (tx, rx) = mpsc::channel::<Job>();
    std::thread::Builder::new()
        .name("lens-pc-control".into())
        .spawn(move || {
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
            let engine = Engine::new();
            let mut live = Live::default();
            while let Ok(job) = rx.recv() {
                // A panic in one job must not leave every later call without an answer.
                let _ = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| job(&engine, &mut live)));
                BUSY.store(false, Ordering::SeqCst);
            }
        })
        .map_err(|e| e.to_string())?;
    *slot = Some(tx.clone());
    Ok(tx)
}

/// One at a time: two agents must not press keys at once. The next waits a little, then says so.
fn wait_turn() -> Result<(), String> {
    let started = Instant::now();
    while BUSY.swap(true, Ordering::SeqCst) {
        if started.elapsed() > Duration::from_secs(5) {
            return Err("Lens is still busy with another request on this PC. Try again in a moment.".into());
        }
        std::thread::sleep(Duration::from_millis(15));
    }
    Ok(())
}

/// Hands a job to the worker once it is this call's turn, and waits for the answer.
fn ask<T: Send + 'static>(job: impl FnOnce(&Result<Engine, String>, &mut Live) -> Result<T, String> + Send + 'static) -> Result<T, String> {
    let (tx, rx) = mpsc::channel();
    let job: Job = Box::new(move |engine, live| {
        let _ = tx.send(job(engine, live));
    });
    if let Err(e) = worker().and_then(|w| w.send(job).map_err(|_| "Lens can't use other apps right now. Restart Lens to try again.".to_string())) {
        BUSY.store(false, Ordering::SeqCst);
        return Err(e);
    }
    rx.recv_timeout(REPLY_MAX).map_err(|_| "That app isn't answering. Try again, or pick another window.".to_string())?
}

pub fn undo(id: &str) -> Result<String, String> {
    let id = id.to_string();
    wait_turn()?;
    ask(move |_, live| live.undo(&id))
}

pub fn run(call: PcCall, guard: Guard) -> Result<Reply, String> {
    let started = Instant::now();
    wait_turn()?;
    let win = match target(&call) {
        Ok(w) => w,
        Err(e) => {
            BUSY.store(false, Ordering::SeqCst);
            return Err(e);
        }
    };
    let mut r = ask(move |engine, live| match engine {
        Ok(e) => e.handle(live, &win, call, &guard),
        Err(e) => Err(e.clone()),
    })?;
    r.ms = started.elapsed().as_millis() as u64;
    Ok(r)
}

/// Whether some words show in a window ([`super::shows`]).
pub fn shows(window: i64, words: &str) -> Result<bool, String> {
    wait_turn()?;
    let win = match target(&PcCall::Look { window: Some(window.to_string()), find: None, picture: false, since: None }) {
        Ok(w) => w,
        Err(e) => {
            BUSY.store(false, Ordering::SeqCst);
            return Err(e);
        }
    };
    let words = words.to_string();
    ask(move |engine, _| match engine {
        Ok(e) => e.read(&win, None).map(|(v, _)| model::shows(&v, &words)),
        Err(e) => Err(e.clone()),
    })
}

struct Engine {
    auto: IUIAutomation,
    cache: IUIAutomationCacheRequest,
    /// The same for a whole window at once, only what shows. A search for each control
    /// (`FindAllBuildCache`) took half as long again in File Explorer.
    tree: IUIAutomationCacheRequest,
}

const CACHED: [UIA_PROPERTY_ID; 17] = [
    UIA_NamePropertyId,
    UIA_ControlTypePropertyId,
    UIA_AutomationIdPropertyId,
    UIA_ClassNamePropertyId,
    UIA_BoundingRectanglePropertyId,
    UIA_IsEnabledPropertyId,
    UIA_IsPasswordPropertyId,
    UIA_HasKeyboardFocusPropertyId,
    UIA_IsInvokePatternAvailablePropertyId,
    UIA_IsTogglePatternAvailablePropertyId,
    UIA_IsSelectionItemPatternAvailablePropertyId,
    UIA_IsExpandCollapsePatternAvailablePropertyId,
    UIA_IsValuePatternAvailablePropertyId,
    UIA_ToggleToggleStatePropertyId,
    UIA_SelectionItemIsSelectedPropertyId,
    UIA_ExpandCollapseExpandCollapseStatePropertyId,
    UIA_ValueIsReadOnlyPropertyId,
];

fn text_of(e: &windows::core::Error) -> String {
    format!("Windows said no: {}", e.message())
}

fn flag(e: &IUIAutomationElement, id: UIA_PROPERTY_ID) -> bool {
    unsafe { e.GetCachedPropertyValue(id) }.ok().and_then(|v| bool::try_from(&v).ok()).unwrap_or(false)
}

fn number(e: &IUIAutomationElement, id: UIA_PROPERTY_ID) -> i32 {
    unsafe { e.GetCachedPropertyValue(id) }.ok().and_then(|v| i32::try_from(&v).ok()).unwrap_or(-1)
}

/// Every control of a window read as one tree, in reading order.
fn flat(root: IUIAutomationElement) -> Vec<IUIAutomationElement> {
    let mut out = Vec::new();
    let mut next = vec![root];
    while let Some(e) = next.pop() {
        if out.len() >= MAX_ELEMS {
            break;
        }
        if let Ok(list) = unsafe { e.GetCachedChildren() } {
            let n = unsafe { list.Length() }.unwrap_or(0);
            next.extend((0..n).rev().filter_map(|i| unsafe { list.GetElement(i) }.ok()));
        }
        out.push(e);
    }
    out
}

/// One control from a cached read; None for what the outline leaves out.
fn elem(e: &IUIAutomationElement, src: usize) -> Option<Elem> {
    unsafe {
        let can = Can {
            invoke: flag(e, UIA_IsInvokePatternAvailablePropertyId),
            toggle: flag(e, UIA_IsTogglePatternAvailablePropertyId),
            select: flag(e, UIA_IsSelectionItemPatternAvailablePropertyId),
            expand: flag(e, UIA_IsExpandCollapsePatternAvailablePropertyId),
            value: flag(e, UIA_IsValuePatternAvailablePropertyId),
        };
        let password = e.CachedIsPassword().map(|b| b.as_bool()).unwrap_or(true); // unknown: treat as secret
        let kind = model::kind(e.CachedControlType().map(|c| c.0).unwrap_or(0), can, can.value && flag(e, UIA_ValueIsReadOnlyPropertyId));
        let kind = kind.or(password.then_some("field"))?;
        let r = e.CachedBoundingRectangle().unwrap_or_default();
        let rect = [r.left, r.top, r.right - r.left, r.bottom - r.top];
        if rect[2] <= 0 || rect[3] <= 0 {
            return None;
        }
        Some(Elem {
            id: 0,
            kind: if password { "field" } else { kind },
            name: e.CachedName().map(|s| s.to_string()).unwrap_or_default(),
            auto_id: e.CachedAutomationId().map(|s| s.to_string()).unwrap_or_default(),
            class: e.CachedClassName().map(|s| s.to_string()).unwrap_or_default(),
            value: None,
            rect,
            enabled: e.CachedIsEnabled().map(|b| b.as_bool()).unwrap_or(false),
            password,
            focused: e.CachedHasKeyboardFocus().map(|b| b.as_bool()).unwrap_or(false),
            can,
            on: can.toggle.then(|| number(e, UIA_ToggleToggleStatePropertyId) == 1),
            selected: can.select && flag(e, UIA_SelectionItemIsSelectedPropertyId),
            open: match number(e, UIA_ExpandCollapseExpandCollapseStatePropertyId) {
                0 if can.expand => Some(false),
                1 | 2 if can.expand => Some(true),
                _ => None,
            },
            src,
        })
    }
}

/// The text in a field. Never called for a password field.
fn value(e: &IUIAutomationElement) -> Option<String> {
    unsafe {
        // One question to the app. A field without a value of its own answers with something else.
        if let Some(v) = e.GetCurrentPropertyValueEx(UIA_ValueValuePropertyId, true).ok().and_then(|v| BSTR::try_from(&v).ok()) {
            return Some(v.to_string());
        }
        let p = e.GetCurrentPatternAs::<IUIAutomationTextPattern>(UIA_TextPatternId).ok()?;
        p.DocumentRange().ok()?.GetText(4_000).ok().map(|v| v.to_string())
    }
}

// ----------------------------------------------------------------------------------------- acting

/// What a running batch keeps track of.
struct Batch<'a> {
    win: &'a Win,
    guard: &'a Guard,
    pids: Vec<u32>,
    /// The latest read, whose numbers steps use. The first view's picture stays valid for spots.
    view: Arc<View>,
    live: LiveView,
    picture_view: Arc<View>,
    /// What the window showed right before the last press. None when nobody looked: an older view
    /// can't tell what the press changed from what changed before it.
    before: Option<Arc<View>>,
    /// This step is the last one and the answer describes the window.
    last: bool,
    /// Others come after this step.
    more: bool,
    /// Something was pressed since `view` was read.
    dirty: bool,
    /// Only text was set since then: the controls themselves are still the ones in `view`.
    typed: bool,
    /// When the last press since `view` was read happened.
    pressed: Option<Instant>,
    /// The steps that did something, and the way back for each.
    acted: Vec<Acted>,
    /// Lens brought the window forward already: if another is in front now, the person did that.
    fronted: bool,
    mouse: POINT,
}

fn cursor() -> POINT {
    let mut p = POINT::default();
    let _ = unsafe { GetCursorPos(&mut p) };
    p
}

fn held(vk: u16) -> bool {
    (unsafe { GetAsyncKeyState(vk as i32) } as u16 & 0x8000) != 0
}

fn send(inputs: &[INPUT]) -> Result<(), String> {
    let n = unsafe { SendInput(inputs, std::mem::size_of::<INPUT>() as i32) } as usize;
    if n == inputs.len() {
        Ok(())
    } else {
        Err("Windows blocked the input. The app may be running as administrator.".into())
    }
}

fn key_event(vk: u16, scan: u16, flags: KEYBD_EVENT_FLAGS) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: crate::clip::uia::LENS_EXTRA_INFO } },
    }
}

fn mouse_event(flags: MOUSE_EVENT_FLAGS, data: i32) -> INPUT {
    INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: 0, dy: 0, mouseData: data as u32, dwFlags: flags, time: 0, dwExtraInfo: crate::clip::uia::LENS_EXTRA_INFO } },
    }
}

fn chord(c: &Chord) -> Result<(), String> {
    // Arrows, Home, End, Page keys, Insert and Delete are "extended" keys.
    let ext = if (0x21..=0x28).contains(&c.vk) || matches!(c.vk, 0x2D | 0x2E) { KEYEVENTF_EXTENDEDKEY } else { KEYBD_EVENT_FLAGS(0) };
    let mods: Vec<u16> = [(c.ctrl, 0x11u16), (c.alt, 0x12), (c.shift, 0x10)].iter().filter(|(on, _)| *on).map(|(_, vk)| *vk).collect();
    let mut v: Vec<INPUT> = mods.iter().map(|vk| key_event(*vk, 0, KEYBD_EVENT_FLAGS(0))).collect();
    v.push(key_event(c.vk, 0, ext));
    v.push(key_event(c.vk, 0, ext | KEYEVENTF_KEYUP));
    v.extend(mods.iter().rev().map(|vk| key_event(*vk, 0, KEYEVENTF_KEYUP)));
    let sent = send(&v);
    if sent.is_err() {
        // Never leave a modifier down.
        let _ = send(&mods.iter().map(|vk| key_event(*vk, 0, KEYEVENTF_KEYUP)).collect::<Vec<_>>());
    }
    sent
}

/// Whether a tick box, a switch or a line in a menu is on. An older menu only says so of a line that has its tick.
fn ticked(e: &Elem, ui: &IUIAutomationElement) -> bool {
    const CHECKED: i32 = 0x10;
    let old = || unsafe { ui.GetCurrentPropertyValue(UIA_LegacyIAccessibleStatePropertyId) }.ok().and_then(|v| i32::try_from(&v).ok()).unwrap_or(0) & CHECKED != 0;
    e.on.unwrap_or_else(|| e.kind == "menu item" && old())
}

/// Esc goes to the focused window as a message: Lens watches the real key as the person's Stop.
fn escape(h: HWND) -> Result<(), String> {
    unsafe {
        let mut gi = GUITHREADINFO { cbSize: std::mem::size_of::<GUITHREADINFO>() as u32, ..Default::default() };
        let to = if GetGUIThreadInfo(GetWindowThreadProcessId(h, None), &mut gi).is_ok() {
            [gi.hwndMenuOwner, gi.hwndFocus].into_iter().find(|h| !h.0.is_null()).unwrap_or(h)
        } else {
            h
        };
        PostMessageW(to, WM_KEYDOWN, WPARAM(keys::ESC as usize), LPARAM(0x0001_0001)).map_err(|e| text_of(&e))?;
        PostMessageW(to, WM_KEYUP, WPARAM(keys::ESC as usize), LPARAM(0xC001_0001u32 as i32 as isize)).map_err(|e| text_of(&e))
    }
}

/// Whether an older menu is open in the window's app.
fn in_menu(h: HWND) -> bool {
    let mut gi = GUITHREADINFO { cbSize: std::mem::size_of::<GUITHREADINFO>() as u32, ..Default::default() };
    unsafe { GetGUIThreadInfo(GetWindowThreadProcessId(h, None), &mut gi) }.is_ok() && gi.flags.0 & (GUI_INMENUMODE.0 | GUI_POPUPMENUMODE.0) != 0
}

/// Closes the older menus that are open there, from the innermost out.
fn close_menus(h: HWND) {
    for _ in 0..4 {
        if !in_menu(h) || escape(h).is_err() {
            return;
        }
        soon(Duration::from_millis(80), || in_menu(h), |open| !open);
    }
}

impl Batch<'_> {
    fn check_stop(&self) -> Result<(), String> {
        (self.guard.go)()
    }

    /// The step just noted can be taken back, and how.
    fn can_go_back(&mut self, kind: &'static str, back: Back) {
        if let Some(last) = self.acted.last_mut() {
            *last = (kind, Some(back));
        }
    }

    fn in_front(&self) -> bool {
        let fg = unsafe { GetForegroundWindow() };
        !fg.0.is_null() && (fg == hwnd(self.win.hwnd) || self.pids.contains(&pid_of(fg)))
    }

    /// Ready for the pointer or the keyboard: the window in front, and the person's hands off.
    fn take_input(&mut self) -> Result<(), String> {
        let started = Instant::now();
        while [0x01u16, 0x02, 0x10, 0x11, 0x12, 0x5B, 0x5C].iter().any(|vk| held(*vk)) {
            if started.elapsed() > Duration::from_millis(1_200) {
                return Err("The person is holding a key or a mouse button, so Lens stopped.".into());
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        let now = cursor();
        if (now.x - self.mouse.x).abs() > MOUSE_DRIFT || (now.y - self.mouse.y).abs() > MOUSE_DRIFT {
            return Err("The person moved the mouse, so Lens stopped.".into());
        }
        if self.in_front() {
            self.fronted = true;
            return Ok(());
        }
        if self.fronted {
            return Err("The person switched to another window, so Lens stopped.".into());
        }
        crate::win_windows::bring_forward(self.win.hwnd as isize);
        let started = Instant::now();
        while !self.in_front() {
            if started.elapsed() > Duration::from_millis(600) {
                return Err("Windows didn't let Lens bring that window forward. Ask the person to click it once.".into());
            }
            std::thread::sleep(Duration::from_millis(10));
        }
        self.fronted = true;
        Ok(())
    }

    fn over(&self, x: i32, y: i32) -> Result<HWND, String> {
        let at = unsafe { WindowFromPoint(POINT { x, y }) };
        if at.0.is_null() || !(self.pids.contains(&pid_of(at)) || unsafe { GetAncestor(at, GA_ROOT) } == hwnd(self.win.hwnd)) {
            return Err("Something else covers that spot, so Lens didn't click it.".into());
        }
        Ok(at)
    }

    /// A real click, with the pointer put back where the person had it.
    fn pointer(&mut self, x: i32, y: i32, press: Press) -> Result<(), String> {
        self.take_input()?;
        self.over(x, y)?;
        let back = cursor();
        let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
        let (down, up) = if (press == Press::Right) != swapped { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) };
        let mut v = vec![mouse_event(down, 0), mouse_event(up, 0)];
        if press == Press::Double {
            v.extend([mouse_event(down, 0), mouse_event(up, 0)]);
        }
        unsafe { SetCursorPos(x, y) }.map_err(|e| text_of(&e))?;
        let sent = send(&v);
        // Long enough for the app to see the pointer where the click was.
        std::thread::sleep(Duration::from_millis(12));
        unsafe {
            let _ = SetCursorPos(back.x, back.y);
        }
        self.mouse = back;
        sent
    }

    /// Types as Unicode keys, checking between chunks that the window is still the one in front.
    fn keys(&mut self, text: &str) -> Result<(), String> {
        let chars: Vec<char> = text.chars().collect();
        for part in chars.chunks(32) {
            self.check_stop()?;
            self.take_input()?;
            let mut v = Vec::with_capacity(part.len() * 2);
            for c in part {
                if *c == '\n' || *c == '\t' {
                    let vk = if *c == '\n' { keys::ENTER } else { 0x09 };
                    v.push(key_event(vk, 0, KEYBD_EVENT_FLAGS(0)));
                    v.push(key_event(vk, 0, KEYEVENTF_KEYUP));
                    continue;
                }
                if c.is_control() {
                    continue;
                }
                for u in c.encode_utf16(&mut [0u16; 2]) {
                    v.push(key_event(0, *u, KEYEVENTF_UNICODE));
                    v.push(key_event(0, *u, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP));
                }
            }
            send(&v)?;
            std::thread::sleep(Duration::from_millis(3));
        }
        Ok(())
    }
}

fn middle(r: [i32; 4]) -> (i32, i32) {
    (r[0] + r[2] / 2, r[1] + r[3] / 2)
}

impl Engine {
    fn new() -> Result<Engine, String> {
        unsafe {
            let auto: IUIAutomation = CoCreateInstance(&CUIAutomation8, None, CLSCTX_INPROC_SERVER)
                .or_else(|_| CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER))
                .map_err(|e| format!("Windows accessibility isn't available: {}", e.message()))?;
            // A frozen app must not hold Lens for the default 20 seconds.
            if let Ok(two) = auto.cast::<IUIAutomation2>() {
                let _ = two.SetConnectionTimeout(UIA_TIMEOUT_MS);
                let _ = two.SetTransactionTimeout(UIA_TIMEOUT_MS);
            }
            let cache = auto.CreateCacheRequest().map_err(|e| text_of(&e))?;
            let tree = auto.CreateCacheRequest().map_err(|e| text_of(&e))?;
            for id in CACHED {
                cache.AddProperty(id).map_err(|e| text_of(&e))?;
                tree.AddProperty(id).map_err(|e| text_of(&e))?;
            }
            let on_screen = auto.CreatePropertyCondition(UIA_IsOffscreenPropertyId, &VARIANT::from(false)).map_err(|e| text_of(&e))?;
            let controls = auto.ControlViewCondition().map_err(|e| text_of(&e))?;
            let showing = auto.CreateAndCondition(&controls, &on_screen).map_err(|e| text_of(&e))?;
            tree.SetTreeScope(TreeScope_Subtree).map_err(|e| text_of(&e))?;
            tree.SetTreeFilter(&showing).map_err(|e| text_of(&e))?;
            Ok(Engine { auto, cache, tree })
        }
    }

    fn handle(&self, live: &mut Live, win: &Win, call: PcCall, guard: &Guard) -> Result<Reply, String> {
        match call {
            PcCall::Look { find, picture, since, .. } => self.look(live, win, find.as_deref(), picture, since.as_deref(), guard),
            PcCall::Do { target, steps, look } => self.act(live, win, target, &steps, look, guard),
            // It has a thread of its own ([`point`]): the person may take minutes over it.
            PcCall::Show { .. } => Err("That is shown, not looked at.".into()),
        }
    }

    // ------------------------------------------------------------------------------------ reading

    fn elems(&self, win: &Win) -> Result<(Vec<Elem>, Vec<IUIAutomationElement>), String> {
        let mut all: Vec<IUIAutomationElement> = Vec::new();
        let mut elems: Vec<Elem> = Vec::new();
        let mut last = None;
        let mut bars = Vec::new();
        for h in surfaces(hwnd(win.hwnd)) {
            let root = match unsafe { self.auto.ElementFromHandleBuildCache(h, &self.tree) } {
                Ok(e) => e,
                Err(e) => {
                    last = Some(e);
                    continue;
                }
            };
            for e in flat(root) {
                if unsafe { e.CachedControlType() }.is_ok_and(|c| c == UIA_ScrollBarControlTypeId) {
                    let r = unsafe { e.CachedBoundingRectangle() }.unwrap_or_default();
                    bars.push([r.left, r.top, r.right - r.left, r.bottom - r.top]);
                } else if let Some(x) = elem(&e, all.len()) {
                    elems.push(x);
                    all.push(e);
                }
            }
        }
        // The arrows of a scroll bar: `scroll` does that without them.
        elems.retain(|e| e.kind != "button" || !bars.iter().any(|b| model::inside(&e.rect, b)));
        match last {
            Some(e) if elems.is_empty() => Err(format!("That app didn't answer in time. {}", e.message())),
            _ => Ok((elems, all)),
        }
    }

    /// The controls of a window without what only repeats something, and Windows' own hold on each (`Elem::src`).
    fn list(&self, win: &Win) -> Result<(Vec<Elem>, Vec<IUIAutomationElement>), String> {
        let (mut elems, mut all) = self.elems(win)?;
        // Chrome and Electron apps build their list only once someone asks: the first answer is
        // nearly empty.
        let class = class_of(hwnd(win.hwnd));
        if class.starts_with("Chrome_WidgetWin") || class.starts_with("Mozilla") {
            let mut tries = 0;
            while elems.len() < 12 && tries < 6 {
                tries += 1;
                std::thread::sleep(Duration::from_millis(120));
                (elems, all) = self.elems(win)?;
            }
        }
        Ok((model::tidy(elems), all))
    }

    /// Reads the window into a numbered view.
    fn read(&self, win: &Win, prev: Option<&View>) -> Result<(View, LiveView), String> {
        let started = Instant::now();
        let (mut elems, all) = self.list(win)?;
        for e in elems.iter_mut().filter(|e| (model::editable(e) || e.kind == "text" && e.can.value) && !e.password).take(MAX_VALUES) {
            e.value = value(&all[e.src]).map(|v| v.chars().take(4_000).collect());
            if e.kind == "text" {
                // A field that can't be typed in reads as text.
                e.name = [e.name.as_str(), e.value.as_deref().unwrap_or("")].iter().filter(|s| !s.trim().is_empty()).copied().collect::<Vec<_>>().join(": ");
            }
        }
        let next = model::number(&mut elems, prev);
        let mut live = LiveView { by_id: elems.iter().filter(|e| e.id > 0).map(|e| (e.id, all[e.src].clone())).collect(), address: None };
        let mut url = None;
        if risk::is_browser(&win.exe) {
            let top = win.rect[1] + 170;
            let bar = elems.iter().filter(|e| model::editable(e) && e.rect[1] < top).find(|e| {
                let n = e.name.to_lowercase();
                n.contains("address") || e.auto_id == "urlbar-input" || e.value.as_deref().and_then(super::as_url).is_some()
            });
            if let Some(b) = bar {
                url = b.value.as_deref().and_then(super::as_url);
                live.address = live.by_id.get(&b.id).cloned();
            }
        }
        Ok((View { id: String::new(), win: win.clone(), elems, url, picture: prev.and_then(|p| p.picture), next, took: started.elapsed() }, live))
    }

    /// Gives a view its id and keeps it for later calls; the old one when nothing changed.
    fn keep(&self, live: &mut Live, mut v: View, l: LiveView, prev: Option<&Arc<View>>) -> (Arc<View>, bool) {
        if let Some(p) = prev.filter(|p| model::same(p, &v)) {
            v.id = p.id.clone();
            let v = Arc::new(v);
            live.keep(&v.id, l);
            super::keep_view(v.clone());
            return (v, true);
        }
        v.id = format!("v{}", NEXT_VIEW.fetch_add(1, Ordering::Relaxed));
        let v = Arc::new(v);
        live.keep(&v.id, l);
        super::keep_view(v.clone());
        (v, false)
    }

    fn look(&self, live: &mut Live, win: &Win, find: Option<&str>, picture: bool, since: Option<&str>, guard: &Guard) -> Result<Reply, String> {
        let prev = since.and_then(super::view).filter(|p| p.win.hwnd == win.hwnd);
        let (mut v, l) = self.read(win, prev.as_deref())?;
        if risk::is_browser(&win.exe) {
            guard.page(v.url.as_deref(), &win.title, false)?;
        }
        let mut jpg = None;
        if picture {
            let (bytes, size, frame) = shoot(win)?;
            v.picture = Some(size);
            v.win.rect = frame;
            jpg = Some(bytes);
        }
        let (v, _) = self.keep(live, v, l, prev.as_ref());
        let text = model::answer(prev.as_deref(), &v, find);
        Ok(Reply { text, picture: jpg, view: Some(v.id.clone()), url: v.url.clone(), ..Default::default() })
    }

    /// Reads until the window has settled ([`super::settled`]), or the time is up. With nothing
    /// pressed since the last read, one read is enough.
    fn settle(&self, b: &Batch) -> Result<(View, LiveView), String> {
        let (win, prev) = (b.win, &*b.view);
        let Some(pressed) = b.pressed else {
            return self.read(win, Some(prev));
        };
        let mut last: Option<(View, LiveView)> = None;
        for ms in SETTLE_MS {
            std::thread::sleep(Duration::from_millis(ms));
            if !unsafe { IsWindow(hwnd(win.hwnd)) }.as_bool() {
                return Err("The window closed.".into());
            }
            let now = self.read(win, Some(prev))?;
            let agree = last.as_ref().is_some_and(|(v, _)| model::same(v, &now.0));
            let done = super::settled(agree, agree && b.before.as_ref().is_some_and(|w| model::moved(w, &now.0)), pressed.elapsed());
            last = Some(now);
            if done {
                break;
            }
        }
        last.ok_or_else(|| "The window closed.".to_string())
    }

    // ------------------------------------------------------------------------------------- acting

    fn act(&self, live: &mut Live, win: &Win, target: Target, steps: &[Step], look: bool, guard: &Guard) -> Result<Reply, String> {
        let first: Arc<View> = match &target {
            Target::View(id) => super::view(id).ok_or(VIEW_GONE)?,
            Target::Window(_) => {
                let (v, l) = self.read(win, None)?;
                self.keep(live, v, l, None).0
            }
        };
        if first.win.exe != win.exe {
            return Err(VIEW_GONE.into());
        }
        let l = live.get(&first.id).ok_or(VIEW_GONE)?;
        // The same plan the card was worked out from: with a view when the call gave one.
        let planned = super::plan(steps, &win.exe, matches!(target, Target::View(_)).then_some(&*first));
        let mut b =
            Batch { win, guard, pids: pids(hwnd(win.hwnd)), view: first.clone(), live: l, picture_view: first.clone(), before: matches!(target, Target::Window(_)).then(|| first.clone()), last: false, more: false, dirty: false, typed: false, pressed: None, acted: Vec::new(), fronted: false, mouse: cursor() };
        let started = Instant::now();
        let mut done = 0;
        let mut stop = None;
        let acting = super::Acting::start();
        for (i, st) in steps.iter().enumerate() {
            b.more = i + 1 < steps.len();
            b.last = look && !b.more;
            let step = b
                .check_stop()
                .and_then(|_| if started.elapsed() > BATCH_MAX { Err("Out of time for one request; send the rest in another.".into()) } else { Ok(()) })
                .and_then(|_| allowed(win))
                .and_then(|_| self.page_ok(&b))
                .and_then(|_| self.step(&mut b, st, &planned[i], started));
            match step {
                Ok(()) => done = i + 1,
                Err(e) => {
                    stop = Some(e);
                    break;
                }
            }
        }
        drop(acting);
        if stop.is_some() && !look && !b.acted.is_empty() {
            // Nobody goes on from here, and an open menu would take their next press.
            close_menus(hwnd(win.hwnd));
        }
        let mut text = match &stop {
            None => format!("Done: {}.", super::steps_n(steps.len())),
            Some(why) => format!("Did {done} of {} steps. Stopped at step {}: {why}", steps.len(), done + 1),
        };
        let mut reply = Reply { done: Some(done), ..Default::default() };
        if !b.acted.is_empty() {
            let id = format!("pc{}", NEXT_VIEW.fetch_add(1, Ordering::Relaxed));
            reply.undo = Some(super::Undo { id: id.clone(), steps: b.acted.iter().map(|(kind, back)| (*kind, back.is_some())).collect() });
            live.keep_undo(&id, std::mem::take(&mut b.acted));
        }
        if look || stop.is_some() {
            match self.settle(&b) {
                Ok((mut v, l)) => {
                    // A title can change with the page or the file.
                    v.win.title = title(hwnd(win.hwnd));
                    if risk::is_browser(&win.exe) {
                        if let Err(e) = guard.page(v.url.as_deref(), &v.win.title, false) {
                            reply.text = format!("{text}\n{e}");
                            return Ok(reply);
                        }
                    }
                    let (v, _) = self.keep(live, v, l, Some(&first));
                    text.push('\n');
                    text.push_str(&match &target {
                        Target::View(_) => model::changes(&first, &v).unwrap_or_else(|| model::outline(&v, None)),
                        // The client has never seen this window: give it all of it.
                        Target::Window(_) => model::outline(&v, None),
                    });
                    reply.view = Some(v.id.clone());
                    reply.url = v.url.clone();
                }
                Err(e) => {
                    text.push('\n');
                    text.push_str(&e);
                }
            }
        }
        reply.text = text;
        Ok(reply)
    }

    /// The page in the address bar right now: a step may have opened a bank or a sign-in page.
    fn page_ok(&self, b: &Batch) -> Result<(), String> {
        if !risk::is_browser(&b.win.exe) {
            return Ok(());
        }
        let url = match &b.live.address {
            Some(a) => value(a).as_deref().and_then(super::as_url),
            None => b.view.url.clone(),
        };
        b.guard.page(url.as_deref(), &title(hwnd(b.win.hwnd)), true)
    }

    fn refresh(&self, b: &mut Batch) -> Result<(), String> {
        let (mut v, l) = self.read(b.win, Some(&b.view))?;
        v.id = b.view.id.clone();
        b.view = Arc::new(v);
        b.before = Some(b.view.clone());
        b.live = l;
        b.dirty = false;
        b.typed = false;
        b.pressed = None;
        Ok(())
    }

    /// Notes a step that is about to act, before it does: one that fails halfway still counts.
    fn pressing(&self, b: &mut Batch, kind: &'static str) {
        if b.dirty || b.before.is_none() {
            // Only to compare with: the numbers stay those of the view the call named. A window
            // that is slow to read has had its time by the second read after the press anyway.
            let quick = b.last && b.view.took < QUICK_READ;
            b.before = if quick { self.read(b.win, Some(&b.view)).ok().map(|(v, _)| Arc::new(v)) } else { None };
        }
        b.dirty = true;
        b.typed = false;
        b.pressed = Some(Instant::now());
        b.acted.push((kind, None));
    }

    fn step(&self, b: &mut Batch, st: &Step, planned: &Risk, started: Instant) -> Result<(), String> {
        match st {
            Step::Wait { ms, name: None } => {
                self.pause(b, Duration::from_millis(*ms))?;
                b.dirty = true;
                Ok(())
            }
            Step::Wait { ms, name: Some(n) } => {
                let until = Instant::now() + Duration::from_millis(*ms);
                let want = n.to_lowercase();
                loop {
                    self.refresh(b)?;
                    if b.view.elems.iter().any(|e| e.name.to_lowercase().contains(&want)) {
                        return Ok(());
                    }
                    if Instant::now() >= until || started.elapsed() > BATCH_MAX {
                        return Err(format!("\"{}\" didn't show up in time.", crate::win_mcp::clean_text(n, 60)));
                    }
                    self.pause(b, Duration::from_millis(80))?;
                }
            }
            Step::Click { on: On::Spot(x, y), press } => {
                let (x, y) = self.spot(b, *x, *y)?;
                b.over(x, y).or_else(|_| b.take_input().and_then(|_| b.over(x, y)))?;
                let hit = unsafe { self.auto.ElementFromPointBuildCache(POINT { x, y }, &self.cache) }.ok().and_then(|e| elem(&e, 0));
                let live = hit.as_ref().map(|e| risk::click(e, &b.win.exe, *press == Press::Double)).unwrap_or(Risk::Free);
                exceeds(&live, planned)?;
                self.pressing(b, "Click");
                b.pointer(x, y, *press)
            }
            Step::Click { on, press } => {
                let (e, ui) = self.find(b, on, false)?;
                if let Press::Set(want) = press {
                    if ticked(&e, &ui) == *want {
                        // As it should be already. A menu that was opened for it closes again.
                        if e.kind == "menu item" {
                            close_menus(hwnd(b.win.hwnd));
                            b.dirty = true;
                        }
                        return Ok(());
                    }
                }
                if b.more && *press == Press::Left && e.kind == "menu item" && e.open == Some(true) {
                    // It is open, and the next step is in it. Pressing it would close it.
                    return Ok(());
                }
                exceeds(&risk::click(&e, &b.win.exe, *press == Press::Double), planned)?;
                self.pressing(b, "Click");
                self.press(b, &e, &ui, *press)
            }
            Step::Type { on: None, text, replace } => {
                b.take_input()?;
                let (e, _) = self.focused(b)?;
                if !model::editable(&e) {
                    return Err("Nothing there takes text. Say where with on.".into());
                }
                exceeds(&risk::text(text, &b.win.exe, Some(&e.name)), planned)?;
                self.pressing(b, "Typed text");
                self.write(b, text, *replace, false)
            }
            Step::Type { on: Some(on), text, replace } => {
                let (e, ui) = match on {
                    On::Spot(x, y) => {
                        let (x, y) = self.spot(b, *x, *y)?;
                        let e = unsafe { self.auto.ElementFromPointBuildCache(POINT { x, y }, &self.cache) }.map_err(|e| text_of(&e))?;
                        (elem(&e, 0).ok_or("There's no field at that spot.")?, e)
                    }
                    _ => self.find(b, on, true)?,
                };
                if e.password {
                    return Err("Lens never uses password fields.".into());
                }
                if !model::editable(&e) {
                    return Err(format!("\"{}\" doesn't take text.", crate::win_mcp::clean_text(&e.name, 60)));
                }
                exceeds(&risk::text(text, &b.win.exe, Some(&e.name)), planned)?;
                self.fill(b, &e, &ui, text, *replace)
            }
            Step::Key(c) => {
                b.take_input()?;
                let at = self.focused(b).ok().map(|(e, _)| e);
                if at.as_ref().is_some_and(|e| e.password) && c.vk != 0x09 && c.vk != keys::ESC {
                    return Err("Lens never uses password fields.".into());
                }
                let field = at.as_ref().filter(|e| model::editable(e));
                let mut live = risk::key(c, &b.win.exe, field.map(|e| e.name.as_str()));
                // Enter and Space press the button that has the focus.
                if let (Some(e), true) = (at.as_ref().filter(|e| !model::editable(e)), matches!(c.vk, keys::ENTER | keys::SPACE)) {
                    live = live.max_by_rank(risk::click(e, &b.win.exe, true));
                }
                exceeds(&live, planned)?;
                self.pressing(b, "Key press");
                if c.vk == keys::ESC {
                    escape(hwnd(b.win.hwnd))
                } else {
                    chord(c)
                }
            }
            Step::Scroll { on, by } => {
                let (x, y) = match on {
                    Some(On::Spot(x, y)) => self.spot(b, *x, *y)?,
                    Some(on) => middle(self.find(b, on, false)?.0.rect),
                    None => middle(b.win.rect),
                };
                b.dirty = true;
                // Modern app frames ignore a posted wheel, so those get a real one.
                let class = class_of(hwnd(b.win.hwnd));
                if class == "ApplicationFrameWindow" || class.starts_with("WinUI") {
                    b.take_input()?;
                    b.over(x, y)?;
                    let back = cursor();
                    unsafe { SetCursorPos(x, y) }.map_err(|e| text_of(&e))?;
                    let sent = send(&[mouse_event(MOUSEEVENTF_WHEEL, -by * WHEEL_DELTA as i32)]);
                    std::thread::sleep(Duration::from_millis(12));
                    let _ = unsafe { SetCursorPos(back.x, back.y) };
                    return sent;
                }
                let at = b.over(x, y)?;
                crate::snip::win::wheel(at.0 as isize as i64, x, y, -by)
            }
        }
    }

    fn pause(&self, b: &Batch, d: Duration) -> Result<(), String> {
        let until = Instant::now() + d;
        loop {
            b.check_stop()?;
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Ok(());
            }
            std::thread::sleep(left.min(Duration::from_millis(40)));
        }
    }

    /// A spot in the picture on the screen now; the window may have moved, not changed size.
    fn spot(&self, b: &Batch, x: i32, y: i32) -> Result<(i32, i32), String> {
        let [_, _, w, h] = b.picture_view.win.rect;
        if (w - b.win.rect[2]).abs() > 2 || (h - b.win.rect[3]).abs() > 2 {
            return Err("The window changed size since that picture. Look again.".into());
        }
        let mut v = View { win: b.win.clone(), picture: b.picture_view.picture, ..Default::default() };
        v.win.rect = b.win.rect;
        model::spot(&v, x, y)
    }

    /// The live control a step means, checked to still be what its number stood for.
    fn find(&self, b: &mut Batch, on: &On, to_type: bool) -> Result<(Elem, IUIAutomationElement), String> {
        let started = Instant::now();
        if b.dirty && matches!(on, On::Name(_) | On::Nth(..)) {
            // After setting text the controls are still the same ones, so a form is filled without
            // reading the window again; `check` asks the control itself either way.
            if b.typed {
                if let On::Name(n) = on {
                    if let Some(x) = model::find(&b.view.elems, n, to_type).cloned().ok().and_then(|e| self.check(b, e).ok()) {
                        return Ok(x);
                    }
                }
            }
            self.refresh(b)?;
        }
        loop {
            b.check_stop()?;
            let found = match on {
                On::Number(n) => b.view.elems.iter().find(|e| e.id == *n).cloned().ok_or_else(|| format!("Control {n} isn't there any more. Look again.")),
                On::Name(n) => model::find(&b.view.elems, n, to_type).cloned(),
                On::Nth(n, nth) => model::nth(&b.view.elems, n, *nth, to_type).cloned(),
                On::Spot(..) => Err("Not a control.".into()),
            };
            let why = match found.and_then(|e| self.check(b, e)) {
                Ok(x) => return Ok(x),
                Err(e) => e,
            };
            // A step before this one may still be opening it: give it a moment.
            if !b.dirty && started.elapsed() > Duration::from_millis(if matches!(on, On::Name(_) | On::Nth(..)) { 1_500 } else { 400 }) {
                return Err(why);
            }
            std::thread::sleep(Duration::from_millis(60));
            self.refresh(b)?;
        }
    }

    fn check(&self, b: &Batch, e: Elem) -> Result<(Elem, IUIAutomationElement), String> {
        let ui = b.live.by_id.get(&e.id).ok_or(VIEW_GONE)?.clone();
        unsafe {
            let now = ui.CurrentName().map_err(|_| "That control is gone. Look again.".to_string())?.to_string();
            if now != e.name {
                return Err(format!("That control is \"{}\" now. Look again.", crate::win_mcp::clean_text(&now, 60)));
            }
            if ui.CurrentIsPassword().map(|p| p.as_bool()).unwrap_or(true) && !e.password {
                return Err("Lens never uses password fields.".into());
            }
            if !ui.CurrentIsEnabled().map(|p| p.as_bool()).unwrap_or(false) {
                return Err(format!("\"{}\" can't be used right now.", crate::win_mcp::clean_text(&e.name, 60)));
            }
        }
        Ok((e, ui))
    }

    /// The control that gets the keyboard, when it belongs to this window's app.
    fn focused(&self, b: &Batch) -> Result<(Elem, IUIAutomationElement), String> {
        let e = unsafe { self.auto.GetFocusedElementBuildCache(&self.cache) }.map_err(|_| "Lens can't tell where typing would go. Say where with on.".to_string())?;
        let pid = unsafe { e.CurrentProcessId() }.unwrap_or(0) as u32;
        let known = elem(&e, 0).ok_or("Nothing there takes text. Say where with on.")?;
        if !b.pids.contains(&pid) && !(risk::is_browser(&b.win.exe) && file_name(&crate::snip::win::process_exe(pid)) == b.win.exe) {
            return Err("Typing would go to another app, so Lens stopped.".into());
        }
        Ok((known, e))
    }

    /// Presses a control: through its own pattern when it has one, with the pointer when it doesn't.
    fn press(&self, b: &mut Batch, e: &Elem, ui: &IUIAutomationElement, press: Press) -> Result<(), String> {
        let content = matches!(e.kind, "item" | "tree item" | "row" | "tab" | "choice");
        let press = if matches!(press, Press::Set(_)) { Press::Left } else { press };
        let done = unsafe {
            match press {
                Press::Left if model::editable(e) => {
                    b.take_input()?;
                    Some(ui.SetFocus())
                }
                Press::Left if content && e.can.select => Some(ui.GetCurrentPatternAs::<IUIAutomationSelectionItemPattern>(UIA_SelectionItemPatternId).and_then(|p| p.Select())),
                Press::Left if e.can.toggle && e.kind != "menu item" => Some(ui.GetCurrentPatternAs::<IUIAutomationTogglePattern>(UIA_TogglePatternId).and_then(|p| {
                    let had = p.CurrentToggleState();
                    p.Toggle()?;
                    if let Ok(had) = had {
                        let set = soon(TAKES, || p.CurrentToggleState().unwrap_or(had), |s| *s != had);
                        if had != set {
                            b.can_go_back("Tick box", Back { ui: ui.clone(), was: Was::Tick { had: had.0, set: set.0 } });
                        }
                    }
                    Ok(())
                })),
                Press::Left if e.can.expand && matches!(e.kind, "menu item" | "list box") || press == Press::Left && e.can.expand && !e.can.invoke => {
                    let p = ui.GetCurrentPatternAs::<IUIAutomationExpandCollapsePattern>(UIA_ExpandCollapsePatternId);
                    Some(p.and_then(|p| if e.open == Some(true) { p.Collapse() } else { p.Expand() }))
                }
                Press::Left if e.can.invoke => Some(ui.GetCurrentPatternAs::<IUIAutomationInvokePattern>(UIA_InvokePatternId).and_then(|p| p.Invoke())),
                _ => None,
            }
        };
        match done {
            Some(Ok(())) => return Ok(()),
            // Pressed, but the app is busy showing what it opened (a dialog holds the answer back).
            Some(Err(err)) if err.code().0 as u32 == UIA_E_TIMEOUT => return Ok(()),
            _ => {}
        }
        // A control scrolled out of sight is brought in first.
        if let Ok(p) = unsafe { ui.GetCurrentPatternAs::<IUIAutomationScrollItemPattern>(UIA_ScrollItemPatternId) } {
            let _ = unsafe { p.ScrollIntoView() };
        }
        let r = unsafe { ui.CurrentBoundingRectangle() }.map_err(|_| "That control is gone. Look again.".to_string())?;
        if r.right <= r.left || r.bottom <= r.top {
            return Err("That control isn't showing, so Lens can't click it.".into());
        }
        b.pointer((r.left + r.right) / 2, (r.top + r.bottom) / 2, press)
    }

    fn fill(&self, b: &mut Batch, e: &Elem, ui: &IUIAutomationElement, text: &str, replace: bool) -> Result<(), String> {
        // None: the field doesn't say what it holds, so nothing in it is written over unasked.
        let had = if e.can.value { value(ui) } else { None };
        let whole = replace || had.as_deref() == Some("");
        // Setting the value in one go: no keys, no focus, whole at once.
        if e.can.value && whole && !text.contains('\n') {
            let (dirty, typed) = (b.dirty, b.typed);
            self.pressing(b, "Typed text");
            let set = unsafe { ui.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).and_then(|p| p.SetValue(&BSTR::from(text))) };
            if set.is_ok() {
                // Typing it too while the app is still taking it would put it there twice.
                let now = soon(TAKES, || value(ui), |v| v.as_deref() == Some(text));
                // A field can also put it in its own shape: "5551234" comes back as "555-1234".
                if now.as_deref() == Some(text) || now.is_some() && now != had {
                    // Nothing but this field changed, as far as Lens can tell without reading it all.
                    b.typed = !dirty || typed;
                    // Text with its own fonts and colours would come back plain, so that stays.
                    if let (Some(had), Some(set)) = (had, now) {
                        if (e.kind == "field" || had.is_empty()) && had.len() <= UNDO_TEXT_MAX {
                            b.can_go_back("Text in a field", Back { ui: ui.clone(), was: Was::Text { had, set } });
                        }
                    }
                    return Ok(());
                }
            }
            b.acted.pop();
        }
        self.pressing(b, "Typed text");
        b.take_input()?;
        unsafe { ui.SetFocus() }.map_err(|e| text_of(&e))?;
        std::thread::sleep(Duration::from_millis(15));
        // The focus has to be in the field Lens checked, never beside it.
        let (at, _) = self.focused(b)?;
        if at.password || !model::editable(&at) {
            return Err("The field didn't take the focus, so Lens typed nothing.".into());
        }
        if at.name != e.name && at.auto_id != e.auto_id {
            return Err("Typing would go to another field, so Lens stopped.".into());
        }
        // An empty field is written over as well: a value the app took late must not end up beside it.
        self.write(b, text, whole, true)
    }

    /// Types where the focus is: over everything, at the end, or at the caret.
    fn write(&self, b: &mut Batch, text: &str, replace: bool, end: bool) -> Result<(), String> {
        let ctrl = |vk| Chord { ctrl: true, alt: false, shift: false, vk };
        if replace {
            chord(&ctrl(0x41))?;
            if text.is_empty() {
                return chord(&Chord { ctrl: false, alt: false, shift: false, vk: 0x08 });
            }
        } else if end {
            chord(&ctrl(0x23))?;
        }
        b.keys(text)
    }
}

const UIA_E_TIMEOUT: u32 = 0x8013_1505;

fn exceeds(live: &Risk, planned: &Risk) -> Result<(), String> {
    super::exceeds(live, planned).map_or(Ok(()), Err)
}

fn title(h: HWND) -> String {
    let mut buf = [0u16; 256];
    let n = unsafe { InternalGetWindowText(h, &mut buf) }.max(0) as usize;
    String::from_utf16_lossy(&buf[..n.min(buf.len())])
}

/// A JPEG of the window, small enough for one reply: (bytes, its size, where the window is).
fn shoot(win: &Win) -> Result<(Vec<u8>, [u32; 2], [i32; 4]), String> {
    let (img, r) = crate::snip::win::capture_window(win.hwnd)?;
    for (w, q) in [(PICTURE_MAX_W, 72), (PICTURE_MAX_W, 50), (960, 50), (720, 40)] {
        let (rgb, pw, ph) = crate::mobile::screen::shrink(&img.px, img.w, img.h, w);
        let jpg = crate::mobile::screen::jpeg(&rgb, pw, ph, q)?;
        if jpg.len() <= PICTURE_MAX_BYTES {
            return Ok((jpg, [pw, ph], [r.x, r.y, r.w, r.h]));
        }
    }
    Err("The picture came out too big to send. Look without one.".into())
}

/// Where one look's time goes, in milliseconds (the middle of five), for the live tests.
#[cfg(test)]
pub fn profile(w: &Win) -> Vec<(&'static str, f64)> {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let e = Engine::new().expect("accessibility");
    let mid = |f: &dyn Fn()| {
        let mut t: Vec<f64> = (0..5)
            .map(|_| {
                let s = Instant::now();
                f();
                s.elapsed().as_secs_f64() * 1_000.0
            })
            .collect();
        t.sort_by(f64::total_cmp);
        t[2]
    };
    let h = hwnd(w.hwnd);
    let (elems, all) = e.elems(w).expect("a read");
    let field = elems.iter().find(|e| e.can.value && !e.password);
    let showing = unsafe { e.tree.TreeFilter().unwrap() };
    let picture = crate::snip::win::capture_window(w.hwnd).expect("a picture").0;
    vec![
        ("list windows", mid(&|| drop(crate::snip::win::windows_list()))),
        ("rules", mid(&|| drop(allowed(w)))),
        ("find menus", mid(&|| drop(surfaces(h)))),
        ("find and copy controls", mid(&|| drop(unsafe { e.auto.ElementFromHandleBuildCache(h, &e.tree) }))),
        ("  the slower way, one by one", mid(&|| drop(unsafe { e.auto.ElementFromHandle(h).and_then(|r| r.FindAllBuildCache(TreeScope_Subtree, &showing, &e.cache)) }))),
        ("the same, unpacked", mid(&|| drop(e.elems(w)))),
        ("one field's text", mid(&|| drop(field.map(|e| value(&all[e.src]))))),
        ("whole read", mid(&|| drop(e.read(w, None)))),
        ("take a picture", mid(&|| drop(crate::snip::win::capture_window(w.hwnd)))),
        ("make it small", mid(&|| drop(crate::mobile::screen::shrink(&picture.px, picture.w, picture.h, PICTURE_MAX_W)))),
        ("take one and make it a JPEG", mid(&|| drop(shoot(w)))),
    ]
}

/// The names in a window, read as one tree and searched for one by one. Both must agree.
#[cfg(test)]
pub fn both_ways(w: &Win) -> [Vec<String>; 2] {
    let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
    let e = Engine::new().expect("accessibility");
    let h = hwnd(w.hwnd);
    let name = |x: &IUIAutomationElement| unsafe { format!("{} {}", x.CachedControlType().map(|c| c.0).unwrap_or(0), x.CachedName().unwrap_or_default()) };
    unsafe {
        let tree = flat(e.auto.ElementFromHandleBuildCache(h, &e.tree).expect("a tree"));
        let list = e.auto.ElementFromHandle(h).and_then(|r| r.FindAllBuildCache(TreeScope_Subtree, &e.tree.TreeFilter()?, &e.cache)).expect("a list");
        [tree.iter().map(name).collect(), (0..list.Length().unwrap_or(0)).filter_map(|i| list.GetElement(i).ok()).map(|x| name(&x)).collect()]
    }
}
