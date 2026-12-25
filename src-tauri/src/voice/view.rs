//! The two voice windows: the conversation window and the voice HUD (docs/VOICE.md). Both are
//! built hidden and shown from here, on the display with the pointer, without taking the keyboard
//! from the app in front and never over a game.
//!
//! The conversation window is the sign that Lens is listening, so `conversation_on_screen` is what
//! the microphone goes by: no window the person can see, no conversation.
//!
//! Showing waits for the window (built on first use, off the main thread): never call it from a
//! sync command or while holding the voice lock.

use super::state::Phase;
use crate::app::fastwin::FastWin as _;
use crate::app::{game_guard, invoker, open_place, place, renderer, setup, watcher};
use crate::commands::surfaces::{glide_hide_surface, glide_show_surface, surface_ready_set};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewWindow};

const CONVERSATION: &str = "conversation";
const HUD: &str = crate::app::notices::VOICE_HUD;

/// The conversation panel and the voice HUD, in logical px (their pages centre a card in it).
const PANEL_SIZE: (f64, f64) = (520.0, 820.0);
const HUD_SIZE: (f64, f64) = (480.0, 560.0);
/// How long a window may take to be built and its page to listen.
const READY_LIMIT: Duration = Duration::from_secs(8);

type Rect = (i32, i32, i32, i32);

/// The page behind `label` is running and listens.
fn page_up(label: &str) -> bool {
    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).contains(label) && !renderer::is_down(label)
}

/// The window once its page listens, built first when it isn't there yet.
fn ready(app: &AppHandle, label: &str) -> Option<WebviewWindow> {
    let _ = setup::ensure_window(app, label, |_| {});
    let started = Instant::now();
    loop {
        if let Some(win) = app.get_webview_window(label).filter(|_| page_up(label)) {
            return Some(win);
        }
        if started.elapsed() > READY_LIMIT || crate::commands::power::quitting() {
            return None;
        }
        std::thread::sleep(Duration::from_millis(40));
    }
}

/// A display as (left, top, right, bottom), the way `game_guard` names the game's screen.
fn screen(mon: &tauri::window::Monitor) -> Rect {
    let (p, s) = (mon.position(), mon.size());
    (p.x, p.y, p.x + s.width as i32, p.y + s.height as i32)
}

/// The display with the pointer, unless a game has it.
fn display_for(app: &AppHandle, label: &str) -> Result<tauri::window::Monitor, String> {
    let mon = invoker::open_on_invoker(app, label, &watcher::lens_monitor_pref(app)).ok_or("Lens found no display for the conversation, so it isn't listening.")?;
    if game_guard::game_screen() == Some(screen(&mon)) {
        return Err("A conversation can't open over a game or a full-screen app, so Lens isn't listening. Leave full screen and ask again.".into());
    }
    Ok(mon)
}

/// Shows the conversation window and checks that it really is on screen. The error is for the person.
pub(super) fn show_conversation(app: &AppHandle, fullscreen: bool) -> Result<(), String> {
    if conversation_on_screen(app) {
        return Ok(());
    }
    let win = ready(app, CONVERSATION).ok_or("The conversation window didn't open, so Lens isn't listening. Try again.")?;
    let mon = display_for(app, CONVERSATION)?;
    let (x, y, w, h) = if fullscreen {
        let (l, t, r, b) = screen(&mon);
        (l, t, r - l, b - t)
    } else {
        let (area, scale) = open_place::free_area_on(&mon);
        open_place::browser_rect(area, 0, ((PANEL_SIZE.0 * scale) as i32, (PANEL_SIZE.1 * scale) as i32))
    };
    place::place_window(&win, x, y, w as u32, h as u32);
    glide_show_surface(app, CONVERSATION, false);
    if conversation_on_screen(app) {
        Ok(())
    } else {
        hide_conversation(app);
        Err("The conversation window didn't open, so Lens isn't listening. Try again.".into())
    }
}

pub(super) fn hide_conversation(app: &AppHandle) {
    glide_hide_surface(app, CONVERSATION);
}

/// What decides whether a window can be seen.
#[derive(Debug, Clone, Copy)]
struct Look {
    visible: bool,
    minimized: bool,
    /// Taken off screen by the compositor (another virtual desktop, a page that is down).
    cloaked: bool,
    page_up: bool,
    under_game: bool,
}

/// Pure: the person can see this window.
fn seen(l: Look) -> bool {
    l.visible && !l.minimized && !l.cloaked && l.page_up && !l.under_game
}

/// The person can see the conversation window right now.
pub(super) fn conversation_on_screen(app: &AppHandle) -> bool {
    let Some(win) = app.get_webview_window(CONVERSATION) else { return false };
    let game = game_guard::game_screen();
    seen(Look {
        visible: win.fast_is_visible().unwrap_or(false),
        minimized: win.fast_is_minimized().unwrap_or(false),
        cloaked: cloaked(&win),
        page_up: page_up(CONVERSATION),
        under_game: game.is_some() && win.fast_current_monitor().ok().flatten().map(|m| screen(&m)) == game,
    })
}

#[cfg(windows)]
fn cloaked(win: &WebviewWindow) -> bool {
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    let Ok(hwnd) = win.fast_hwnd() else { return true };
    let mut c: u32 = 0;
    // SAFETY: a plain read into a value of the size the attribute has.
    let _ = unsafe { DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, &mut c as *mut u32 as *mut _, std::mem::size_of::<u32>() as u32) };
    c != 0
}

#[cfg(not(windows))]
fn cloaked(_win: &WebviewWindow) -> bool {
    false
}

/// What decides whether the voice HUD is needed.
#[derive(Debug, Clone, Copy)]
pub(super) struct HudNeed {
    pub enabled: bool,
    /// A Dock on screen shows the same thing.
    pub dock_shows: bool,
    pub conversing: bool,
    pub phase: Phase,
    /// What is being said is for Lens.
    pub armed: bool,
    /// A result or a hint is still being shown.
    pub result: bool,
}

/// Pure: the voice HUD shows only while voice has something to say and nothing else says it.
pub(super) fn hud_wanted(n: HudNeed) -> bool {
    if !n.enabled || n.dock_shows || n.conversing {
        return false;
    }
    match n.phase {
        Phase::Listening | Phase::Thinking => n.armed || n.result,
        Phase::Confirming => true,
        Phase::Off => false,
        _ => n.result,
    }
}

/// How long a result stays up: a little longer than the HUD's page shows it (useVoiceHud.ts, whose
/// wait starts again when the phase settles), so the window never goes before its card does.
pub(super) fn hud_result_ms(status: &str, has_undo: bool, help: bool) -> u64 {
    match status {
        _ if help => 22_000,
        _ if has_undo => 7_900,
        "done" => 2_500,
        _ => 6_800,
    }
}

/// Shows the HUD above the Dock's place, or under the Top Bar. Only its card takes clicks.
pub(super) fn show_hud(app: &AppHandle, top: bool) {
    let Some(win) = ready(app, HUD) else { return };
    let Ok(mon) = display_for(app, HUD) else { return };
    let (area, scale) = open_place::free_area_on(&mon);
    let (x, y, w, h) = hud_rect(area, scale, top);
    place::set_click_through(&win, true);
    place::place_window(&win, x, y, w as u32, h as u32);
    glide_show_surface(app, HUD, false);
    crate::app::notices::watch(app);
}

pub(super) fn hide_hud(app: &AppHandle) {
    glide_hide_surface(app, HUD);
}

/// Pure: the HUD's window in the free space of a display, centred at its bottom or top edge.
fn hud_rect(area: Rect, scale: f64, top: bool) -> Rect {
    let (x, _, w, h) = open_place::browser_rect(area, 0, ((HUD_SIZE.0 * scale) as i32, (HUD_SIZE.1 * scale) as i32));
    (x, if top { area.1 } else { area.1 + area.3 - h }, w, h)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_window_counts_only_when_the_person_can_see_it() {
        let up = Look { visible: true, minimized: false, cloaked: false, page_up: true, under_game: false };
        assert!(seen(up));
        assert!(!seen(Look { visible: false, ..up }));
        assert!(!seen(Look { minimized: true, ..up }));
        assert!(!seen(Look { cloaked: true, ..up }), "on another virtual desktop");
        assert!(!seen(Look { page_up: false, ..up }), "an empty see-through window");
        assert!(!seen(Look { under_game: true, ..up }));
    }

    #[test]
    fn the_hud_shows_only_what_the_dock_cannot() {
        let n = HudNeed { enabled: true, dock_shows: false, conversing: false, phase: Phase::Listening, armed: true, result: false };
        assert!(hud_wanted(n));
        assert!(!hud_wanted(HudNeed { dock_shows: true, ..n }), "the Dock shows it");
        assert!(!hud_wanted(HudNeed { conversing: true, ..n }), "the conversation window shows it");
        assert!(!hud_wanted(HudNeed { enabled: false, ..n }));
        assert!(!hud_wanted(HudNeed { armed: false, ..n }), "speech that isn't for Lens");
        assert!(hud_wanted(HudNeed { phase: Phase::Thinking, ..n }));
        // A question waits until it is answered; a result shows for a moment.
        assert!(hud_wanted(HudNeed { phase: Phase::Confirming, armed: false, ..n }));
        for phase in [Phase::Done, Phase::Error, Phase::Idle, Phase::Muted, Phase::Paused] {
            assert!(!hud_wanted(HudNeed { phase, ..n }));
            assert!(hud_wanted(HudNeed { phase, result: true, ..n }));
        }
        assert!(!hud_wanted(HudNeed { phase: Phase::Off, result: true, ..n }));
    }

    #[test]
    fn the_hud_stays_inside_the_free_space() {
        // 1920x1080 at 100 %, a 40 px Top Bar and 70 px kept for the Dock.
        assert_eq!(hud_rect((0, 40, 1920, 970), 1.0, false), (720, 450, 480, 560));
        assert_eq!(hud_rect((0, 40, 1920, 970), 1.0, true), (720, 40, 480, 560));
        // A short display at 150 % gets a shorter window, never one off screen.
        assert_eq!(hud_rect((-1366, 0, 1366, 700), 1.5, false), (-1043, 0, 720, 700));
    }
}
