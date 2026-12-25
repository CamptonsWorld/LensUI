//! What the Buddy's studio may sense (docs/plans/buddy-copies-you.md, CAMPTON_PHILOSOPHY §7.4): the
//! camera, so the Buddy can copy the person, and the microphone, for how loud the room is.
//!
//! The studio's page asks for one after the person pressed a key for it or told the Buddy to. Only
//! while one is on does Lens answer yes when WebView2 asks (`app/sensors.rs`). A thread then looks
//! around once a second and ends it when nobody can see the studio, the PC is locked, a call begins,
//! a game or something full screen comes up, or Battery saver comes on. The page closes it and says
//! why. A page that hasn't after `LET_GO` loses its window, and the camera with it.

use crate::app::fastwin::FastWin as _;
use crate::app::sensors::Sensor;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// Lens ends what the studio has on: the payload is why (`Why::code`). Sent to its window.
const EVT_SENSE: &str = "lens://buddy/sense";
const LOOK: Duration = Duration::from_secs(1);
/// The page has this long to close what Lens ended.
const LET_GO: Duration = Duration::from_secs(4);
/// WebView2 takes Lens's answer from a moment after the window is built.
const ANSWER_LIMIT: Duration = Duration::from_secs(3);
/// Alt+Tab, a menu or a card may cover the studio for a moment.
const COVERED_LOOKS: u8 = 3;

/// Why a sense isn't on. Its page has the words (src/buddy/sense.ts).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Why {
    Hidden,
    Locked,
    Call,
    Busy,
    Saver,
}

impl Why {
    fn code(self) -> &'static str {
        match self {
            Why::Hidden => "hidden",
            Why::Locked => "locked",
            Why::Call => "call",
            Why::Busy => "busy",
            Why::Saver => "saver",
        }
    }
}

struct On {
    camera: bool,
    microphone: bool,
    /// Goes up each time one is turned on: the watch starts afresh for it.
    turn: u64,
    watched: bool,
}

static ON: Mutex<On> = Mutex::new(On { camera: false, microphone: false, turn: 0, watched: false });
/// The studio's window has Lens's answer to WebView2 in place.
static ANSWERS: AtomicBool = AtomicBool::new(false);

fn on() -> MutexGuard<'static, On> {
    ON.lock().unwrap_or_else(|e| e.into_inner())
}

impl On {
    fn set(&mut self, what: Sensor, to: bool) {
        match what {
            Sensor::Camera => self.camera = to,
            Sensor::Microphone => self.microphone = to,
        }
    }

    fn none(&self) -> bool {
        !self.camera && !self.microphone
    }

    fn all_off(&mut self) {
        (self.camera, self.microphone) = (false, false);
    }
}

fn may(what: Sensor) -> bool {
    let o = on();
    match what {
        Sensor::Camera => o.camera,
        Sensor::Microphone => o.microphone,
    }
}

/// The studio hears how loud the room is. Windows counts that as another app on the microphone.
pub fn hears() -> bool {
    may(Sensor::Microphone)
}

/// Puts Lens's answer in the studio's window. Called each time that window is built.
pub fn answer_for(win: &tauri::WebviewWindow) {
    win.on_window_event(|e| {
        if matches!(e, tauri::WindowEvent::Destroyed) {
            ANSWERS.store(false, Ordering::SeqCst);
            on().all_off();
        }
    });
    crate::app::sensors::answer_for(win, |what| what.map(may), || ANSWERS.store(true, Ordering::SeqCst));
}

/// How things are around the studio.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
struct Around {
    /// Its window is hidden or minimised.
    hidden: bool,
    /// Its window is up, but something else is over all of it.
    covered: bool,
    locked: bool,
    /// A game, a presentation, or something full screen on its display.
    busy: bool,
    saver: bool,
}

fn against(a: &Around, call: bool) -> Option<Why> {
    let all = [(a.locked, Why::Locked), (a.hidden, Why::Hidden), (call, Why::Call), (a.busy, Why::Busy), (a.saver, Why::Saver)];
    all.into_iter().find(|(is, _)| *is).map(|(_, why)| why)
}

#[derive(Debug, PartialEq)]
enum Next {
    Stay,
    End(Why),
    CloseWindow,
}

/// The looks since one was last turned on.
struct Watch {
    turn: u64,
    /// Who already had a camera or a microphone: a call the person was in may go on.
    before: Vec<String>,
    covered: u8,
    told: Option<Instant>,
}

impl Watch {
    fn new(turn: u64, users: &[String]) -> Self {
        Watch { turn, before: users.to_vec(), covered: 0, told: None }
    }

    fn look(&mut self, now: Instant, users: &[String], a: Around) -> Next {
        if let Some(told) = self.told {
            return if now.duration_since(told) >= LET_GO { Next::CloseWindow } else { Next::Stay };
        }
        // Once over, the same app starting again is a new call.
        self.before.retain(|u| users.contains(u));
        let call = users.iter().any(|u| !self.before.contains(u));
        self.covered = if a.covered { self.covered.saturating_add(1) } else { 0 };
        let Some(why) = against(&Around { hidden: a.hidden || self.covered >= COVERED_LOOKS, ..a }, call) else { return Next::Stay };
        self.told = Some(now);
        Next::End(why)
    }
}

/// Everyone else with a camera or a microphone open. Windows lists the studio's own use under
/// WebView2's name.
fn users() -> Vec<String> {
    let mut all: Vec<String> = ["microphone", "webcam"].into_iter().flat_map(crate::voice::winops::others_using).collect();
    all.retain(|name| !name.to_ascii_lowercase().ends_with("msedgewebview2.exe"));
    all
}

/// Whether any of the window can be seen: one point of nine that nothing else covers.
#[cfg(windows)]
fn in_sight(win: &tauri::WebviewWindow) -> bool {
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{GetAncestor, GetWindowRect, WindowFromPoint, GA_ROOT};
    let Ok(raw) = win.fast_hwnd() else { return true };
    let h = HWND(raw.0 as _);
    let mut r = RECT::default();
    // SAFETY: plain reads of a window's place and of what is at a point of the screen.
    unsafe {
        if GetWindowRect(h, &mut r).is_err() {
            return true;
        }
        let at = |from: i32, to: i32, i: i32| from + (to - from) * (1 + 4 * i) / 10;
        (0..9).any(|i| GetAncestor(WindowFromPoint(POINT { x: at(r.left, r.right, i % 3), y: at(r.top, r.bottom, i / 3) }), GA_ROOT) == h)
    }
}

/// The window in front is on the studio's display.
#[cfg(windows)]
fn shares_display(win: &tauri::WebviewWindow) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    let Ok(raw) = win.fast_hwnd() else { return true };
    // SAFETY: both only look up which display a window is on.
    unsafe { MonitorFromWindow(HWND(raw.0 as _), MONITOR_DEFAULTTONEAREST) == MonitorFromWindow(GetForegroundWindow(), MONITOR_DEFAULTTONEAREST) }
}

#[cfg(windows)]
fn around(win: &tauri::WebviewWindow) -> Around {
    let pc = crate::pets::env::sample();
    let front = crate::voice::winops::front().foreground_process;
    // The studio itself can fill the screen.
    let ours = std::env::current_exe().ok().and_then(|p| p.file_name().map(|n| n.eq_ignore_ascii_case(front.as_str()))).unwrap_or(false);
    let hidden = !win.fast_is_visible().unwrap_or(true) || win.fast_is_minimized().unwrap_or(false);
    Around {
        hidden,
        covered: !hidden && !in_sight(win),
        locked: pc.locked,
        busy: pc.presenting || (!ours && (pc.game || (pc.fullscreen && shares_display(win)))),
        saver: pc.battery_saver,
    }
}

#[cfg(not(windows))]
fn around(win: &tauri::WebviewWindow) -> Around {
    Around { hidden: !win.fast_is_visible().unwrap_or(true) || win.fast_is_minimized().unwrap_or(false), ..Around::default() }
}

fn watch(app: &AppHandle) {
    let mut looks: Option<Watch> = None;
    loop {
        std::thread::sleep(LOOK);
        let win = app.get_webview_window(super::LABEL);
        let turn = {
            let mut o = on();
            if win.is_none() || crate::commands::power::quitting() {
                o.all_off();
            }
            if o.none() {
                o.watched = false;
                return;
            }
            o.turn
        };
        let Some(win) = win else { continue };
        let users = users();
        let looks = match &mut looks {
            Some(w) if w.turn == turn => w,
            other => other.insert(Watch::new(turn, &users)),
        };
        match looks.look(Instant::now(), &users, around(&win)) {
            Next::Stay => {}
            Next::End(why) => {
                crate::tester::log("info", "buddy", &format!("the studio's camera or microphone ends: {}", why.code()));
                let _ = app.emit_to(super::LABEL, EVT_SENSE, why.code());
            }
            Next::CloseWindow => {
                crate::tester::log("warn", "buddy", "the studio didn't let go of the camera or microphone; its window was closed");
                on().all_off();
                let _ = win.destroy();
            }
        }
    }
}

/// The studio's page turns the camera or the microphone on, because the person asked for it, or off.
/// Refused, the error says why: a `Why`, "late" when WebView2 isn't ready, "off" from anywhere else.
#[tauri::command(async)]
pub(crate) fn buddy_sense(window: tauri::WebviewWindow, what: Sensor, on: bool) -> Result<(), String> {
    if !super::available() || window.label() != super::LABEL {
        return Err("off".into());
    }
    if !on {
        self::on().set(what, false);
        return Ok(());
    }
    if let Some(why) = against(&around(&window), false) {
        return Err(why.code().into());
    }
    let asked = Instant::now();
    while !ANSWERS.load(Ordering::SeqCst) {
        if asked.elapsed() >= ANSWER_LIMIT {
            return Err("late".into());
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    let mut o = self::on();
    o.set(what, true);
    o.turn += 1;
    if !o.watched {
        let app = window.app_handle().clone();
        // Nothing may be on that nobody watches.
        if std::thread::Builder::new().name("lens-buddy-sense".into()).spawn(move || watch(&app)).is_err() {
            o.all_off();
            return Err("late".into());
        }
        o.watched = true;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const FINE: Around = Around { hidden: false, covered: false, locked: false, busy: false, saver: false };

    fn names(all: &[&str]) -> Vec<String> {
        all.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn webview2_gets_a_yes_only_while_it_is_on() {
        assert!(!may(Sensor::Camera) && !may(Sensor::Microphone), "off until the person turns it on");
        on().set(Sensor::Camera, true);
        assert!(may(Sensor::Camera) && !may(Sensor::Microphone) && !hears());
        on().set(Sensor::Microphone, true);
        assert!(hears());
        on().all_off();
        assert!(on().none() && !may(Sensor::Camera));
    }

    #[test]
    fn it_ends_by_itself_and_says_why() {
        let now = Instant::now();
        for (a, why) in [
            (Around { hidden: true, ..FINE }, Why::Hidden),
            (Around { locked: true, ..FINE }, Why::Locked),
            (Around { busy: true, ..FINE }, Why::Busy),
            (Around { saver: true, ..FINE }, Why::Saver),
            (Around { locked: true, hidden: true, busy: true, ..FINE }, Why::Locked),
        ] {
            assert_eq!(Watch::new(1, &[]).look(now, &[], a), Next::End(why));
            assert_eq!(against(&a, false), Some(why), "and it can't be turned on then");
        }
        assert_eq!(Watch::new(1, &[]).look(now, &[], FINE), Next::Stay);
    }

    #[test]
    fn a_call_that_begins_ends_it_and_one_from_before_may_go_on() {
        let now = Instant::now();
        let zoom = names(&["C:#Zoom#zoom.exe"]);
        let mut w = Watch::new(1, &[]);
        assert_eq!(w.look(now, &[], FINE), Next::Stay);
        assert_eq!(w.look(now, &zoom, FINE), Next::End(Why::Call));
        let mut w = Watch::new(2, &zoom);
        assert_eq!(w.look(now, &zoom, FINE), Next::Stay);
        assert_eq!(w.look(now, &[], FINE), Next::Stay);
        assert_eq!(w.look(now, &zoom, FINE), Next::End(Why::Call), "hung up, and called again");
    }

    #[test]
    fn covered_for_a_moment_it_stays_and_for_longer_nobody_can_see_that_it_is_on() {
        let (now, under) = (Instant::now(), Around { covered: true, ..FINE });
        let mut w = Watch::new(1, &[]);
        assert_eq!([w.look(now, &[], under), w.look(now, &[], under), w.look(now, &[], FINE)], [Next::Stay, Next::Stay, Next::Stay]);
        assert_eq!([w.look(now, &[], under), w.look(now, &[], under), w.look(now, &[], under)], [Next::Stay, Next::Stay, Next::End(Why::Hidden)]);
    }

    #[test]
    fn a_page_that_doesnt_let_go_loses_its_window() {
        let now = Instant::now();
        let mut w = Watch::new(1, &[]);
        assert_eq!(w.look(now, &[], Around { locked: true, ..FINE }), Next::End(Why::Locked));
        assert_eq!(w.look(now + LET_GO / 2, &[], FINE), Next::Stay, "said once");
        assert_eq!(w.look(now + LET_GO, &[], FINE), Next::CloseWindow);
    }
}
