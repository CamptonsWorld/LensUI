//! Lens holds still while a game is in front (0.7.4, Rocket League on CAMPTOP).
//!
//! A game in exclusive full screen sets its own resolution: on CAMPTOP, Rocket League at
//! 1920x1080 switched the 2560x1600 laptop panel each time it came to the front or left it, and
//! once put the main screen into 800x600. Every switch moved the screens' corners, so Lens closed
//! and built Docks for "new" displays, re-placed its Dock and Top Bar and re-attached the
//! wallpaper while the game ran. A Dock built then is shown with a plain show, which takes the
//! front, and a game in exclusive full screen that loses the front minimises; Windows then brought
//! it back on whichever screen the half-changed layout gave it. The rebuilds also froze Lens's
//! main thread for 2 to 6.5 s each time.
//!
//! So a display change seen while a game is in front waits: Lens re-places its bars and Docks
//! only once no game is in front and the displays have held still for [`SETTLE`]. By then a
//! game that switched the resolution back on its way out has left the layout as it was, and
//! nothing needs rebuilding at all. Lens also never re-shows its own hidden bars over a game.
//!
//! Over a game, a Dock or Top Bar on the game's screen stays hidden and its edge does not bring it
//! out: shown on top of the game, one click on it took the front and the game minimised (0.7.4
//! re-check on CAMPTOP, the Dock on the laptop panel under Rocket League).

use std::time::Duration;

/// How long the displays must hold still before Lens follows a change.
pub(crate) const SETTLE: Duration = Duration::from_millis(1500);

/// Pure: follow a display change now? `changed`: the displays differ from the ones Lens placed
/// its windows for; `quiet`: how long since they last changed; `game`: a game is in front.
pub(crate) fn follow_display_change(changed: bool, quiet: Duration, game: bool) -> bool {
    changed && !game && quiet >= SETTLE
}

/// Pure: what counts as a game in front. `d3d`: Windows reports a Direct3D full-screen app
/// (`QUNS_RUNNING_D3D_FULL_SCREEN`); `protected`: the app in front is a game or anti-cheat
/// process from `win_rules`; `covers` / `captioned`: its window covers its whole monitor, and
/// has a title bar (a maximised app with the taskbar hidden covers it too, and is not a game).
pub(crate) fn is_game(d3d: bool, protected: bool, covers: bool, captioned: bool) -> bool {
    d3d || protected || (covers && !captioned)
}

/// A game (or another full-screen app with no title bar) is in front.
pub(crate) fn game_in_front() -> bool {
    game_screen().is_some()
}

/// The screen (left, top, right, bottom, physical px) of the game in front, if one is. Read at
/// most every [`GAME_CHECK`]; the Docks ask on every pass.
pub(crate) fn game_screen() -> Option<(i32, i32, i32, i32)> {
    use std::sync::Mutex;
    use std::time::Instant;
    type Screen = Option<(i32, i32, i32, i32)>;
    static LAST: Mutex<Option<(Instant, Screen)>> = Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if let Some((at, v)) = *last {
        if at.elapsed() < GAME_CHECK {
            return v;
        }
    }
    let v = probe();
    *last = Some((Instant::now(), v));
    v
}

/// How long a "game in front" answer is kept.
pub(crate) const GAME_CHECK: Duration = Duration::from_millis(250);

/// Pure: a Dock on `screen` (left, top, right, bottom) while `game` is the game's screen: it stays
/// hidden and the pointer at its edge does not bring it out. Over a game it would sit on top, and
/// a click on it takes the front, which minimises a game in exclusive full screen (CAMPTOP,
/// Rocket League on the laptop panel, 2026-12-14). Returns (should_hide, over_or_keep, at_edge).
pub(crate) fn dock_under_game(
    screen: (i32, i32, i32, i32),
    game: Option<(i32, i32, i32, i32)>,
    should_hide: bool,
    over_or_keep: bool,
    at_edge: bool,
) -> (bool, bool, bool) {
    if game == Some(screen) {
        (true, false, false)
    } else {
        (should_hide, over_or_keep, at_edge)
    }
}

/// Pure: a bar's or Dock's reveal edge at `point` is live, unless that point is on the game's screen.
pub(crate) fn edge_live(at_edge: bool, point: Option<(i32, i32)>, game: Option<(i32, i32, i32, i32)>) -> bool {
    match (point, game) {
        (Some((x, y)), Some((l, t, r, b))) if x >= l && x < r && y >= t && y < b => false,
        _ => at_edge,
    }
}

#[cfg(windows)]
fn probe() -> Option<(i32, i32, i32, i32)> {
    use windows::Win32::Foundation::{CloseHandle, RECT};
    use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION};
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsIconic, GWL_STYLE, WS_CAPTION,
    };
    // SAFETY: plain reads of the foreground window's state.
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || IsIconic(fg).as_bool() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(fg, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return None;
        }
        let mut cls = [0u16; 64];
        let n = GetClassNameW(fg, &mut cls);
        let class = String::from_utf16_lossy(&cls[..n.max(0) as usize]);
        if matches!(class.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
            return None;
        }
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        if !GetMonitorInfoW(MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST), &mut mi).as_bool() {
            return None;
        }
        let m = mi.rcMonitor;
        let d3d = matches!(SHQueryUserNotificationState(), Ok(s) if s == QUNS_RUNNING_D3D_FULL_SCREEN);
        let protected = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
            .ok()
            .map(|h| {
                let mut buf = [0u16; 520];
                let mut len = buf.len() as u32;
                let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
                let _ = CloseHandle(h);
                ok && crate::win_rules::is_anti_cheat_process(&String::from_utf16_lossy(&buf[..len as usize]))
            })
            .unwrap_or(false);
        let captioned = (GetWindowLongW(fg, GWL_STYLE) as u32 & WS_CAPTION.0) == WS_CAPTION.0;
        let mut wr = RECT::default();
        let covers = GetWindowRect(fg, &mut wr).is_ok()
            && crate::win_keyhook::covers_monitor((wr.left, wr.top, wr.right, wr.bottom), (m.left, m.top, m.right, m.bottom));
        is_game(d3d, protected, covers, captioned).then_some((m.left, m.top, m.right, m.bottom))
    }
}

#[cfg(not(windows))]
fn probe() -> Option<(i32, i32, i32, i32)> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_display_change_under_a_game_waits_for_the_game_and_for_the_screens_to_settle() {
        // CAMPTOP: Rocket League in front switched the panel 2560 -> 1920 -> 2560 within seconds.
        assert!(!follow_display_change(true, Duration::from_secs(30), true), "game in front: wait");
        assert!(!follow_display_change(true, Duration::from_millis(400), false), "screens still changing");
        assert!(follow_display_change(true, SETTLE, false));
        assert!(!follow_display_change(false, Duration::from_secs(30), false), "nothing changed");
    }

    #[test]
    fn games_count_but_a_maximised_app_does_not() {
        assert!(is_game(true, false, false, true), "Direct3D full screen");
        assert!(is_game(false, true, false, true), "Rocket League, even windowed");
        assert!(is_game(false, false, true, false), "borderless full screen");
        assert!(!is_game(false, false, true, true), "a maximised app with the taskbar hidden");
        assert!(!is_game(false, false, false, false));
    }

    #[test]
    fn a_dock_on_the_games_screen_stays_hidden_and_others_carry_on() {
        let panel = (-2560, -517, 0, 1083);
        let main = (0, 0, 1920, 1080);
        // Rocket League on the panel: the panel's Dock stays hidden, even with the pointer on its edge.
        assert_eq!(dock_under_game(panel, Some(panel), false, true, true), (true, false, false));
        // The main screen's Dock behaves as usual.
        assert_eq!(dock_under_game(main, Some(panel), false, true, true), (false, true, true));
        assert_eq!(dock_under_game(panel, None, false, false, true), (false, false, true));
        // Top Bar edges: dead on the game's screen only.
        assert!(!edge_live(true, Some((-1000, -517)), Some(panel)));
        assert!(edge_live(true, Some((500, 0)), Some(panel)));
        assert!(edge_live(true, Some((500, 0)), None));
    }

    #[test]
    fn rocket_league_is_a_protected_game() {
        let rl = "C:\\Program Files (x86)\\Steam\\steamapps\\common\\rocketleague\\Binaries\\Win64\\RocketLeague.exe";
        assert!(crate::win_rules::is_anti_cheat_process(rl));
    }

    #[test]
    fn the_watcher_and_the_docks_hold_still_under_a_game() {
        let w = include_str!("watcher.rs").replace("\r\n", "\n");
        assert!(w.contains("game_guard::follow_display_change("), "display changes wait for the game");
        assert!(w.matches("game_guard::game_in_front()").count() >= 2, "re-place and re-show both check");
        let d = include_str!("extra_docks.rs").replace("\r\n", "\n");
        assert!(d.contains("game_guard::game_in_front()"), "extra Docks are not re-shown over a game");
        assert!(d.contains("game_guard::dock_under_game("), "an extra Dock on the game's screen stays hidden");
        assert!(w.contains("game_guard::dock_under_game("), "so does the main Dock");
        assert_eq!(w.matches("a game is in front on this screen").count(), 1, "the Top Bar steps aside for a game even with auto-hide off");
        assert!(w.contains("!under_game"), "so do the Top Bars on other screens");
        assert!(w.matches("game_guard::edge_live(").count() >= 2, "Top Bar edges are dead over a game");
    }
}
