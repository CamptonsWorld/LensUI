//! The window of a talk out loud with Lens Voice (docs/VOICE.md › Conversation mode).
//!
//! A question asked by voice opens it on the display the person is on: a panel in the middle of
//! the space the Top Bar and the Dock leave free, or the whole display. The panel never takes the
//! keyboard from the app the person is typing in, and one that was moved stays where it was put
//! until Lens restarts. Over a game or a full-screen app a question opens nothing (`in_the_way`).
//!
//! While a talk is going on the microphone needs no key and no wake phrase, so the window is also
//! the sign that it is open: when the window goes, whatever took it, the talk ends (`lost`).

use crate::app::fastwin::FastWin as _;
use crate::app::keyboard::Borrowed;
use crate::app::open_place::Rect;
use crate::voice::safety::{Env, GAMES};
use crate::*;
use std::sync::atomic::{AtomicBool, Ordering};

pub(crate) const LABEL: &str = "conversation";

/// The panel and the room its shadow has, in logical px (`.lc-panel` in `Conversation.css`).
const PANEL: (f64, f64) = (480.0, 800.0);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum View {
    Panel,
    FullScreen,
}

impl View {
    /// From the Voice setting; "off" is no view.
    pub(crate) fn of(setting: &str) -> Option<View> {
        match setting {
            "panel" => Some(View::Panel),
            "fullscreen" => Some(View::FullScreen),
            _ => None,
        }
    }
}

/// What the window was last sized for. A panel is placed once: after that it is the person's.
static PLACED: Mutex<Option<View>> = Mutex::new(None);
/// Shown for a talk, and not hidden by it since.
static UP: AtomicBool = AtomicBool::new(false);
/// Who had the keyboard before the talk.
static KEYBOARD: Borrowed = Borrowed::new();

/// Pure: the panel in the middle of the free space of a display, never larger than it.
pub(crate) fn panel_rect(area: Rect, scale: f64) -> Rect {
    let (ax, ay, aw, ah) = area;
    let side = |logical: f64, room: i32| ((logical * scale).round() as i32).min(room).max(1);
    let (w, h) = (side(PANEL.0, aw), side(PANEL.1, ah));
    (ax + (aw - w) / 2, ay + (ah - h) / 2, w, h)
}

/// Pure: a question alone puts no window over a game or a full-screen app. The answer is spoken,
/// and the microphone closes after it.
pub(crate) fn in_the_way(env: &Env) -> bool {
    env.fullscreen || GAMES.contains(&env.foreground_process.to_lowercase().as_str())
}

/// Runs `then` once the window's page hears what is sent to it: now, or when it is built.
pub(crate) fn when_ready(app: &AppHandle, then: impl Fn() + Clone + Send + 'static) {
    crate::app::setup::when_page_ready(app, LABEL, then);
}

/// Shows it, building it first if need be, and then runs `then` (see [`when_ready`]).
pub(crate) fn show(app: &AppHandle, view: View, then: impl Fn() + Clone + Send + 'static) {
    let later = then.clone();
    let Some(win) = crate::app::setup::ensure_window(app, LABEL, move |a| show(&a, view, later)) else { return };
    let as_asked = *PLACED.lock().unwrap_or_else(|e| e.into_inner()) == Some(view);
    let there = win.fast_is_visible().unwrap_or(false) && crate::app::surface_state::is_settled(LABEL);
    if !there || !as_asked {
        KEYBOARD.note(&win);
        place(app, &win, view);
        crate::commands::surfaces::glide_show_surface(app, LABEL, view == View::FullScreen);
        UP.store(true, Ordering::Release);
    }
    then();
}

fn place(app: &AppHandle, win: &tauri::WebviewWindow, view: View) {
    let mut placed = PLACED.lock().unwrap_or_else(|e| e.into_inner());
    if view == View::Panel && *placed == Some(View::Panel) {
        return; // where it was left; `glide_show_surface` brings it to the display the person is on
    }
    let preference = crate::app::watcher::lens_monitor_pref(app);
    let Some(mon) = crate::app::invoker::open_on_invoker(app, LABEL, &preference) else { return };
    let (x, y, w, h) = match view {
        View::Panel => {
            let (area, scale) = crate::app::open_place::free_area_on(&mon);
            panel_rect(area, scale)
        }
        View::FullScreen => {
            let (p, s) = (mon.position(), mon.size());
            (p.x, p.y, s.width as i32, s.height as i32)
        }
    };
    crate::app::place::place_window(win, x, y, w as u32, h as u32);
    *placed = Some(view);
}

/// The talk is over: the page fades, then the window goes, and the keyboard with it to the app
/// that had it.
pub(crate) fn hide(app: &AppHandle) {
    UP.store(false, Ordering::Release);
    if let Some(win) = app.get_webview_window(LABEL) {
        KEYBOARD.give_back(&win);
    }
    crate::commands::surfaces::glide_hide_surface(app, LABEL);
}

/// Shown for a talk that is still going on. A page that starts over asks, so that the window is
/// never there with nothing in it.
pub(crate) fn up() -> bool {
    UP.load(Ordering::Acquire)
}

/// Where the panel of a talk is now (x, y, width, height in physical px), for what opens beside it.
/// A talk that fills its display has no beside.
pub(crate) fn panel_now(app: &AppHandle) -> Option<Rect> {
    if !up() || *PLACED.lock().unwrap_or_else(|e| e.into_inner()) != Some(View::Panel) {
        return None;
    }
    let win = app.get_webview_window(LABEL)?;
    let (at, size) = (win.fast_outer_position().ok()?, win.fast_outer_size().ok()?);
    Some((at.x, at.y, size.width as i32, size.height as i32))
}

/// The window went without its talk ending (Alt+F4, or something else that hid it), or its page
/// did: with nothing in it, the window no longer says that the microphone is open.
pub(crate) fn lost(app: &AppHandle) -> bool {
    let there = || app.get_webview_window(LABEL).is_some_and(|w| w.fast_is_visible().unwrap_or(true));
    up() && (crate::app::renderer::is_down(LABEL) || !there())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_panel_sits_in_the_middle_of_the_free_space_and_fits_in_it() {
        // 1920x1080 with a 34 px Top Bar and a 92 px Dock.
        assert_eq!(panel_rect((0, 34, 1920, 954), 1.0), (720, 111, 480, 800));
        // 4K at 200 %, on a display to the right of the main one.
        assert_eq!(panel_rect((1920, 68, 3840, 1908), 2.0), (3360, 222, 960, 1600));
        // A small laptop: as tall as the space there is, still in the middle.
        assert_eq!(panel_rect((0, 34, 1366, 642), 1.0), (443, 34, 480, 642));
        assert_eq!(panel_rect((0, 0, 0, 0), 1.0), (0, 0, 1, 1), "a display that is going away");
    }

    #[test]
    fn a_question_puts_nothing_over_a_game_or_a_full_screen_app() {
        let front = |exe: &str, fullscreen: bool| Env { foreground_process: exe.into(), fullscreen, ..Default::default() };
        assert!(!in_the_way(&front("chrome.exe", false)));
        assert!(in_the_way(&front("chrome.exe", true)));
        assert!(in_the_way(&front("Minecraft.exe", false)), "a game in a window");
        // A call is no reason to stay away: the wake phrase is what waits there.
        assert!(!in_the_way(&front("zoom.exe", false)));
    }

    #[test]
    fn the_setting_names_the_view() {
        assert_eq!(View::of("panel"), Some(View::Panel));
        assert_eq!(View::of("fullscreen"), Some(View::FullScreen));
        assert_eq!(View::of("off"), None);
        // Every value the setting can hold says one or the other.
        let config = include_str!("../voice/config.rs");
        assert!(config.contains(r#""off" | "panel" | "fullscreen""#));
    }

    #[test]
    fn the_window_is_as_large_as_the_panel_from_the_start() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        let w = conf["app"]["windows"].as_array().unwrap().iter().find(|w| w["label"] == LABEL).unwrap();
        assert_eq!((w["width"].as_f64(), w["height"].as_f64()), (Some(PANEL.0), Some(PANEL.1)));
        // See-through, so Windows must draw no edge or shadow of its own around it, and it can't be
        // pulled larger than what it draws: the empty part would take clicks.
        assert_eq!((&w["shadow"], &w["resizable"], &w["transparent"]), (&false.into(), &false.into(), &true.into()));
    }
}
