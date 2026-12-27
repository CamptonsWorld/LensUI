//! The two windows that put a notification on screen: the toasts (`notifications`) and "Needs your
//! OK" (`approval`). Plan: docs/plans/notifications.md. And Lens Voice's floating panel
//! (`voicehud`): what it hears and asks while no Dock shows it, and the list of what to say.
//!
//! All are see-through windows larger than what they draw, so a card can slide, grow and make
//! room without the window itself being resized (a resized see-through window tears for a frame).
//! The empty part must never be felt: the page reports the box its cards fill
//! (`notice_area_cmd`), and while a notice is up a small loop lets every click outside that box
//! through to the app underneath. The notifications sit in the bottom-right corner, the toasts
//! above the card. The voice panel sits in the middle, above the Dock or under the Top Bar, and is
//! there for as long as its page draws something.

use crate::app::conversation;
use crate::app::fastwin::FastWin as _;
use crate::app::keyboard::Borrowed;
use crate::app::open_place::Rect;
use crate::*;
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};

const TOASTS: &str = "notifications";
const APPROVAL: &str = "approval";
pub(crate) const VOICE: &str = "voicehud";
const LABELS: [&str; 3] = [TOASTS, APPROVAL, VOICE];

/// Window sizes in logical px. The page pads its cards by 18 px on the right and
/// bottom (`--notice-pad`), which is also the room their shadow has.
const TOASTS_SIZE: (f64, f64) = (398.0, 480.0);
const APPROVAL_SIZE: (f64, f64) = (462.0, 800.0);
/// Its cards are 440 px wide, with 20 px for their shadow all around (`VoiceHud.css`).
const VOICE_SIZE: (f64, f64) = (480.0, 560.0);
/// Space between a toast and the approval card under it.
const GAP: f64 = 10.0;
/// How often the pointer is checked while a notice is on screen.
const POLL: Duration = Duration::from_millis(40);

/// What each page draws right now: x, y, width, height in CSS px inside its window.
static AREAS: Mutex<BTreeMap<String, [f64; 4]>> = Mutex::new(BTreeMap::new());
static WATCHING: AtomicBool = AtomicBool::new(false);

fn area(label: &str) -> Option<[f64; 4]> {
    AREAS.lock().unwrap_or_else(|e| e.into_inner()).get(label).copied()
}

/// "Needs your OK" slides into the corner without taking the keyboard from the app in front
/// (docs/CLAUDE_CONTROL.md). Built on first use: build it, then show it.
pub(crate) fn show_approval(app: &AppHandle) {
    if crate::app::setup::ensure_window(app, APPROVAL, |a| glide_show_surface(&a, APPROVAL, false)).is_some() {
        glide_show_surface(app, APPROVAL, false);
    }
}

/// Pure (tested): the window rect (x, y, w, h, physical px) in the bottom-right corner of a display.
/// `lift` is how far above the corner the window ends; it never starts above the display's top.
fn corner_rect(pos: (i32, i32), width: i32, bottom: i32, scale: f64, size: (f64, f64), lift: i32) -> (i32, i32, u32, u32) {
    let w = ((size.0 * scale) as i32).min(width).max(1);
    let end = bottom - lift;
    let h = ((size.1 * scale) as i32).min(end - pos.1).max(1);
    (pos.0 + width - w, end - h, w as u32, h as u32)
}

/// Pure (tested): the voice panel's window in the middle of the free space of a display, at its top
/// or its bottom edge. Beside `talk`, the window of a talk that is going on, when there is one: on
/// the side with more room.
fn voice_rect(area: Rect, scale: f64, top: bool, talk: Option<Rect>) -> (i32, i32, u32, u32) {
    let (ax, ay, aw, ah) = area;
    let (w, h) = (((VOICE_SIZE.0 * scale) as i32).min(aw).max(1), ((VOICE_SIZE.1 * scale) as i32).min(ah).max(1));
    let x = match talk {
        Some((tx, _, tw, _)) if ax + aw - (tx + tw) >= tx - ax => (tx + tw).min(ax + aw - w),
        Some((tx, ..)) => (tx - w).max(ax),
        None => ax + (aw - w) / 2,
    };
    (x, if top { ay } else { ay + ah - h }, w as u32, h as u32)
}

/// Pure (tested): is the pointer (physical px) on what the page draws? `None` (nothing reported):
/// no, so an empty window never takes a click.
fn on_cards(cursor: (i32, i32), origin: (i32, i32), scale: f64, area: Option<[f64; 4]>) -> bool {
    let Some([x, y, w, h]) = area else { return false };
    let (cx, cy) = ((cursor.0 - origin.0) as f64 / scale, (cursor.1 - origin.1) as f64 / scale);
    w > 0.0 && h > 0.0 && cx >= x && cy >= y && cx < x + w && cy < y + h
}

fn bottom_of(mon: &tauri::window::Monitor) -> i32 {
    let work = mon.work_area();
    if crate::config::snapshot().func.hide_native_taskbar {
        mon.position().y + mon.size().height as i32
    } else {
        work.position.y + work.size.height as i32
    }
}

fn place(win: &tauri::WebviewWindow, mon: &tauri::window::Monitor, size: (f64, f64), lift: i32) {
    let p = mon.position();
    let (x, y, w, h) = corner_rect((p.x, p.y), mon.size().width as i32, bottom_of(mon), mon.scale_factor(), size, lift);
    crate::app::place::place_window(win, x, y, w, h);
}

fn visible(app: &AppHandle, label: &str) -> bool {
    app.get_webview_window(label).and_then(|w| w.fast_is_visible().ok()).unwrap_or(false)
}

/// Puts the toast window in its corner on Lens's display, above the approval card if that is there.
pub(crate) fn place_toasts(app: &AppHandle) {
    let Some(win) = app.get_webview_window(TOASTS) else { return };
    let pref = crate::config::snapshot().func.target_monitor.clone();
    let Ok(Some(mon)) = crate::app::watcher::lens_monitor(app, &pref) else { return };
    let card = area(APPROVAL).filter(|_| visible(app, APPROVAL)).filter(|_| {
        crate::app::invoker::surface_monitor(app, APPROVAL, &pref).is_some_and(|m| m.position() == mon.position())
    });
    let lift = card.map(|[_, _, _, h]| ((h + GAP) * mon.scale_factor()) as i32).unwrap_or(0);
    place(&win, &mon, TOASTS_SIZE, lift);
}

/// Before "Needs your OK" shows: the corner of the same display as the toasts, wherever the pointer
/// is (DESIGN.md §6.5). A card that is already up stays where it is.
pub(crate) fn place_approval(app: &AppHandle) {
    let Some(win) = app.get_webview_window(APPROVAL) else { return };
    if visible(app, APPROVAL) {
        return;
    }
    crate::app::place::set_click_through(&win, true);
    let pref = crate::config::snapshot().func.target_monitor.clone();
    if let Some(mon) = crate::app::invoker::open_at_home(app, APPROVAL, &pref) {
        place(&win, &mon, APPROVAL_SIZE, 0);
    }
}

/// Who had the keyboard before the approval card took it.
static KEYBOARD: Borrowed = Borrowed::new();

/// Notes whose keyboard it is, unless the card has it.
pub(crate) fn remember_keyboard(card: &tauri::WebviewWindow) {
    KEYBOARD.note(card);
}

/// The card was answered: if it still has the keyboard, the window that had it gets it back.
pub(crate) fn return_keyboard(app: &AppHandle) {
    if let Some(card) = app.get_webview_window(APPROVAL) {
        KEYBOARD.give_back(&card);
    }
}

/// Shows the toast window without taking the focus. Goes through the shared state machine, so a
/// toast that arrives while the last one is closing keeps the window.
pub(crate) fn show_toasts(app: &AppHandle) {
    show(app, TOASTS, place_toasts);
}

fn show(app: &AppHandle, label: &str, place: fn(&AppHandle)) {
    use crate::app::surface_state::{self, Step};
    let Some(win) = app.get_webview_window(label) else { return };
    let Step::Show(generation) = surface_state::request_show(label) else { return };
    if !visible(app, label) {
        crate::app::place::set_click_through(&win, true);
        place(app);
    }
    #[cfg(windows)]
    if let Ok(raw) = win.fast_hwnd() {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
        // SAFETY: a live window handle of ours; the call has no other preconditions.
        unsafe {
            let _ = ShowWindow(HWND(raw.0 as *mut _), SW_SHOWNOACTIVATE);
        }
    } else {
        let _ = win.show();
    }
    #[cfg(not(windows))]
    let _ = win.show();
    surface_state::mark_shown(label, generation);
    watch(app);
}

/// Puts the voice panel on the display the person is on, where the Voice setting has it.
fn place_voice(app: &AppHandle) {
    let Some(win) = app.get_webview_window(VOICE) else { return };
    let pref = crate::config::snapshot().func.target_monitor.clone();
    let talk = conversation::panel_now(app);
    let mon = match talk {
        Some(_) => crate::app::invoker::surface_monitor(app, conversation::LABEL, &pref),
        None => crate::app::invoker::open_on_invoker(app, VOICE, &pref),
    };
    let Some(mon) = mon else { return };
    let (area, scale) = crate::app::open_place::free_area_on(&mon);
    let (x, y, w, h) = voice_rect(area, scale, crate::voice::panel_is_on_top(), talk);
    crate::app::place::place_window(&win, x, y, w, h);
}

/// Who had the keyboard before a click on the voice panel took it.
static VOICE_KEYBOARD: Borrowed = Borrowed::new();

/// The voice panel's page draws something, or nothing: its window is there, or gone. Never over a
/// game or a full-screen app.
fn follow_voice(app: &AppHandle) {
    static ONE_AT_A_TIME: Mutex<()> = Mutex::new(());
    let _one = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if area(VOICE).is_none() {
        if let Some(win) = app.get_webview_window(VOICE) {
            VOICE_KEYBOARD.give_back(&win);
        }
        crate::commands::surfaces::glide_hide_surface(app, VOICE);
    } else if !voice_is_up(app) && !conversation::in_the_way(&crate::voice::winops::front()) {
        show(app, VOICE, place_voice);
    }
}

pub(crate) fn voice_is_up(app: &AppHandle) -> bool {
    visible(app, VOICE) && crate::app::surface_state::is_settled(VOICE)
}

/// Waits a moment for the voice panel, which its page brings up by drawing something in it.
pub(crate) fn voice_shows(app: &AppHandle) -> bool {
    for _ in 0..30 {
        if voice_is_up(app) {
            return true;
        }
        thread::sleep(Duration::from_millis(100));
    }
    false
}

/// Takes the voice panel away, whatever is in it. False when it wasn't there.
pub(crate) fn hide_voice(app: &AppHandle) -> bool {
    let up = voice_is_up(app);
    if up {
        crate::commands::surfaces::glide_hide_surface(app, VOICE);
    }
    up
}

#[cfg(windows)]
fn cursor() -> Option<(i32, i32)> {
    let mut p = windows::Win32::Foundation::POINT::default();
    // SAFETY: `p` is a valid out pointer for the length of the call.
    unsafe { windows::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut p) }.ok().map(|_| (p.x, p.y))
}

#[cfg(not(windows))]
fn cursor() -> Option<(i32, i32)> {
    None
}

/// Lets clicks through everywhere but the cards, for as long as a notice is on screen.
pub(crate) fn watch(app: &AppHandle) {
    if WATCHING.swap(true, Ordering::AcqRel) {
        return;
    }
    let app = app.clone();
    crate::failsafe::thread::spawn_marked(&WATCHING, move || {
        let mut was: BTreeMap<&str, bool> = BTreeMap::new();
        loop {
            let mut up = false;
            for label in LABELS {
                let Some(win) = app.get_webview_window(label) else { continue };
                if !win.fast_is_visible().unwrap_or(false) {
                    was.remove(label);
                    continue;
                }
                up = true;
                match label {
                    APPROVAL => remember_keyboard(&win), // a click on the card takes the keyboard too
                    VOICE => VOICE_KEYBOARD.note(&win),
                    _ => {}
                }
                let (Some(at), Ok(origin)) = (cursor(), win.fast_outer_position()) else { continue };
                let scale = win.fast_scale_factor().unwrap_or(1.0);
                let on = on_cards(at, (origin.x, origin.y), scale, area(label));
                crate::app::place::set_click_through(&win, !on);
                // A page whose window stops taking the pointer may never hear it leave.
                if was.insert(label, on) != Some(on) {
                    let _ = app.emit_to(label, "lens://notice-pointer", on);
                }
            }
            if !up {
                WATCHING.store(false, Ordering::Release);
                // Shown between the check above and the line before: carry on.
                if !LABELS.iter().any(|l| visible(&app, l)) || WATCHING.swap(true, Ordering::AcqRel) {
                    return;
                }
            }
            thread::sleep(POLL);
        }
    });
}

/// The page's cards changed place or size (`None`: nothing is drawn).
#[tauri::command]
pub(crate) fn notice_area_cmd(app: AppHandle, label: String, area: Option<[f64; 4]>) {
    if !LABELS.contains(&label.as_str()) {
        return;
    }
    {
        let mut all = AREAS.lock().unwrap_or_else(|e| e.into_inner());
        match area {
            Some(a) if a.iter().all(|v| v.is_finite()) => all.insert(label.clone(), a),
            _ => all.remove(&label),
        };
    }
    // The toasts sit above the approval card: they follow its height.
    if label == APPROVAL && visible(&app, TOASTS) {
        place_toasts(&app);
    }
    if label == VOICE {
        // On a thread of its own: it looks at the app in front first.
        crate::failsafe::thread::spawn(move || follow_voice(&app));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sits_in_the_corner_of_its_display() {
        assert_eq!(corner_rect((0, 0), 1920, 1080, 1.0, TOASTS_SIZE, 0), (1522, 600, 398, 480));
        // A display up and to the left, at 150 %.
        assert_eq!(corner_rect((-2560, -400), 2560, 1040, 1.5, TOASTS_SIZE, 0), (-597, 320, 597, 720));
    }

    #[test]
    fn stays_on_a_short_display_and_above_the_card() {
        let (_, y, _, h) = corner_rect((0, 0), 1366, 768, 1.0, APPROVAL_SIZE, 0);
        assert_eq!((y, h), (0, 768));
        let (_, y, _, h) = corner_rect((0, 0), 1920, 1080, 1.0, TOASTS_SIZE, 260);
        assert_eq!(y + h as i32, 820);
    }

    #[test]
    fn the_voice_panel_sits_above_the_dock_or_under_the_top_bar() {
        // 1920x1080 with a 34 px Top Bar and a 92 px Dock.
        let area = (0, 34, 1920, 954);
        assert_eq!(voice_rect(area, 1.0, false, None), (720, 428, 480, 560));
        assert_eq!(voice_rect(area, 1.0, true, None), (720, 34, 480, 560));
        // A small display at 150 %: as large as the space there is.
        assert_eq!(voice_rect((0, 51, 1366, 580), 1.5, false, None), (323, 51, 720, 580));
        // The list of what to say, asked for in a talk: beside it, on the side with more room.
        assert_eq!(voice_rect(area, 1.0, false, Some((720, 111, 480, 800))).0, 1200);
        assert_eq!(voice_rect(area, 1.0, false, Some((1300, 111, 480, 800))).0, 820);
        assert_eq!(voice_rect((0, 34, 1000, 700), 1.0, false, Some((260, 34, 480, 700))).0, 520, "no room: it stays on the display");
    }

    #[test]
    fn its_window_is_as_large_as_it_is_placed_from_the_start() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let w = conf["app"]["windows"].as_array().unwrap().iter().find(|w| w["label"] == VOICE).unwrap();
        assert_eq!((w["width"].as_f64(), w["height"].as_f64()), (Some(VOICE_SIZE.0), Some(VOICE_SIZE.1)));
        assert_eq!((&w["shadow"], &w["resizable"], &w["transparent"], &w["focus"]), (&false.into(), &false.into(), &true.into(), &false.into()));
    }

    #[test]
    fn only_the_cards_take_clicks() {
        let card = Some([24.0, 300.0, 356.0, 100.0]);
        assert!(on_cards((1600, 950), (1522, 600), 1.0, card));
        assert!(!on_cards((1600, 700), (1522, 600), 1.0, card), "the empty part above the card");
        assert!(on_cards((150, 700), (0, 0), 1.5, Some([24.0, 400.0, 356.0, 100.0])));
        assert!(!on_cards((1600, 950), (1522, 600), 1.0, None), "an empty window takes nothing");
    }
}
