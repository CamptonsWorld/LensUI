//! Games open on the screen you opened them from (docs/plans/games-on-the-clicked-screen.md).
//!
//! A game usually ignores where it was started: it opens on the main screen or on the one it used
//! last, and one in full screen at another resolution then switches that screen too. So Lens
//! remembers the screen of the click that opened a game (or Steam, Epic and the like), and places
//! the game's window there once, when it first shows. A minimised game brought back from a Dock
//! comes back on that Dock's screen.
//!
//! This is a plain window move, asked for by the click: no hooks, nothing loaded into the game,
//! nothing drawn over it (AGENTS.md §3.4). Anti-cheat programs are never moved, an app set to
//! "leave alone" is left alone, and a game that already holds a screen in exclusive full screen
//! isn't touched: moving it then would minimise it.

use std::sync::Mutex;
use std::time::{Duration, Instant};

/// `(left, top, right, bottom)`, physical px.
pub(crate) type Bounds = (i32, i32, i32, i32);

/// How long a click on a game or a game launcher counts: Steam opens, the person presses Play, and
/// the game takes half a minute to show a window (Rocket League on CAMPTOP: 26 s).
const LAUNCHER_FOR: Duration = Duration::from_secs(180);
/// How long opening anything else counts: a shortcut can be a game's without saying so.
const APP_FOR: Duration = Duration::from_secs(60);

/// The last click that opened something: the screen it was on, when, and whether it was a game
/// or a launcher.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Click {
    screen: Bounds,
    at: Instant,
    launcher: bool,
}

static LAST: Mutex<Option<Click>> = Mutex::new(None);

impl Click {
    fn live(&self, now: Instant) -> bool {
        now.saturating_duration_since(self.at) < if self.launcher { LAUNCHER_FOR } else { APP_FOR }
    }
}

/// Pure: the click to remember. Opening Notepad while a game loads doesn't move the game.
fn newer(old: Option<Click>, new: Click) -> Click {
    match old {
        Some(o) if o.launcher && !new.launcher && o.live(new.at) => o,
        _ => new,
    }
}

/// Pure: `path` (an exe, a shortcut or a link) opens a game launcher, or a game through one.
pub(crate) fn is_launcher(path: &str) -> bool {
    let lower = path.trim().to_lowercase();
    if ["steam://", "com.epicgames.launcher://", "battlenet://", "uplay://", "origin2://", "goggalaxy://"].iter().any(|p| lower.starts_with(p)) {
        return true;
    }
    let file = lower.rsplit(['\\', '/']).next().unwrap_or("");
    let stem = file.rsplit_once('.').filter(|(_, e)| matches!(*e, "exe" | "lnk" | "url")).map_or(file, |(s, _)| s);
    let name: String = stem.chars().filter(|c| c.is_alphanumeric()).collect();
    matches!(
        name.as_str(),
        "steam" | "steamwebhelper" | "epicgameslauncher" | "battlenet" | "battlenetlauncher" | "galaxyclient" | "goggalaxy"
            | "eadesktop" | "eaapp" | "ea" | "ubisoftconnect" | "upc" | "xboxpcapp" | "xbox" | "playnitedesktopapp" | "playnite"
            | "rockstargameslauncher" | "launcher"
    ) || name.starts_with("riotclient")
}

/// Pure: the program at `exe` is a game: it lives in a game library, or it is on the shared list.
/// Never a launcher and never an anti-cheat program, wherever they live.
pub(crate) fn is_game(exe: &str) -> bool {
    if crate::win_rules::is_anti_cheat_system(exe) || is_launcher(exe) {
        return false;
    }
    let lower = exe.to_lowercase().replace('/', "\\");
    if lower.contains("\\epic games\\launcher\\") {
        return false; // the Epic launcher's own helpers
    }
    const LIBRARIES: [&str; 8] = [
        "\\steamapps\\common\\",
        "\\epic games\\",
        "\\xboxgames\\",
        "\\gog games\\",
        "\\gog galaxy\\games\\",
        "\\riot games\\",
        "\\games\\",
        "\\world of warcraft",
    ];
    LIBRARIES.iter().any(|l| lower.contains(l)) || crate::win_rules::is_anti_cheat_process(exe)
}

fn covers(r: Bounds, s: Bounds) -> bool {
    r.0 <= s.0 && r.1 <= s.1 && r.2 >= s.2 && r.3 >= s.3
}

/// Pure: where a game's window at `rect` on `from` goes on `to`. One that fills its screen fills
/// the new one; any other keeps its size in pixels (it is the resolution picked in the game) and
/// its place, and stays inside.
pub(crate) fn place_on(rect: Bounds, from: Bounds, to: Bounds) -> Bounds {
    if covers(rect, from) {
        return to;
    }
    let (tw, th) = (to.2 - to.0, to.3 - to.1);
    let (w, h) = ((rect.2 - rect.0).clamp(1, tw.max(1)), (rect.3 - rect.1).clamp(1, th.max(1)));
    let x = to.0 + (rect.0 - from.0).clamp(0, tw - w);
    let y = to.1 + (rect.1 - from.1).clamp(0, th - h);
    (x, y, x + w, y + h)
}

/// What a look at the game's window says to do.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Next {
    Move,
    Wait,
    Stop,
}

/// How often a starting game is looked at, for how long, and how often it may be moved: many games
/// place themselves once more while they load.
const LOOK_EVERY: Duration = Duration::from_millis(250);
const LOOKS: u32 = 60;
const MOVES: u32 = 3;
/// Looks in a row on the right screen that settle it. After that the person's own moves stand.
const SETTLED: u32 = 12;

/// Pure: `on_target`: its window is on the clicked screen; `settled`: looks in a row it has been;
/// `still`: minimised or maximised, so it can't be moved now; `exclusive`: it holds a screen.
fn next(on_target: bool, settled: u32, still: bool, exclusive: bool, moves: u32) -> Next {
    if on_target {
        return if settled >= SETTLED { Next::Stop } else { Next::Wait };
    }
    if exclusive || moves >= MOVES {
        return Next::Stop;
    }
    if still {
        Next::Wait
    } else {
        Next::Move
    }
}

/// Remembers the screen under the pointer for the game `path` may open. Call it first thing in
/// the command, before the pointer moves on.
pub(crate) fn note_open(path: &str) {
    if let Some(screen) = win::pointer_screen() {
        let click = Click { screen, at: Instant::now(), launcher: is_launcher(path) || is_game(path) };
        let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
        *last = Some(newer(*last, click));
    }
}

/// The screen a new game window belongs on, while a click still counts.
fn clicked_screen() -> Option<Bounds> {
    let last = *LAST.lock().unwrap_or_else(|e| e.into_inner());
    last.filter(|c| c.live(Instant::now())).map(|c| c.screen)
}

pub(crate) use win::{on_dock_focus, on_new_window};

#[cfg(windows)]
mod win {
    use super::*;
    use windows::Win32::Foundation::{CloseHandle, HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromPoint, MonitorFromRect, MonitorFromWindow, HMONITOR, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, GetForegroundWindow, GetWindowPlacement, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow,
        IsWindowVisible, IsZoomed, SetWindowPlacement, SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOOWNERZORDER,
        SWP_NOZORDER, SW_SHOWMINNOACTIVE, WINDOWPLACEMENT, WPF_ASYNCWINDOWPLACEMENT,
    };

    fn bounds_of(m: HMONITOR) -> Option<Bounds> {
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        // SAFETY: a plain read into a struct of the size it names.
        unsafe { GetMonitorInfoW(m, &mut mi).as_bool() }.then_some((mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right, mi.rcMonitor.bottom))
    }

    pub(super) fn pointer_screen() -> Option<Bounds> {
        let mut p = POINT::default();
        // SAFETY: plain reads.
        unsafe {
            GetCursorPos(&mut p).ok()?;
            bounds_of(MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST))
        }
    }

    fn exe_of(h: HWND) -> Option<String> {
        // SAFETY: the process is opened for its name only and closed again.
        unsafe {
            let mut pid = 0u32;
            GetWindowThreadProcessId(h, Some(&mut pid));
            let ph = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
            let mut buf = [0u16; 520];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(ph, PROCESS_NAME_WIN32, windows::core::PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
            let _ = CloseHandle(ph);
            ok.then(|| String::from_utf16_lossy(&buf[..len as usize]))
        }
    }

    /// A game's window Lens may place: not one the person told Lens to leave alone.
    fn may_place(exe: &str) -> bool {
        is_game(exe) && !crate::win_rules::resolve_for_path(exe).exclude
    }

    /// A window was shown for the first time. True when it is a game's and goes to the clicked screen.
    pub(crate) fn on_new_window(hwnd: isize) -> bool {
        let Some(target) = clicked_screen() else { return false };
        let Some(exe) = exe_of(HWND(hwnd as *mut _)) else { return false };
        if !may_place(&exe) {
            return false;
        }
        follow(hwnd, target, exe);
        true
    }

    /// A Dock icon was clicked for an open window: a minimised game gets its spot on the clicked
    /// screen before it comes back, and a launcher counts as the click that opens the next game.
    pub(crate) fn on_dock_focus(hwnd: isize) {
        let h = HWND(hwnd as *mut _);
        let Some(target) = pointer_screen() else { return };
        let Some(exe) = exe_of(h) else { return };
        if is_launcher(&exe) {
            note_open(&exe);
            return;
        }
        // SAFETY: reads of another app's window, and one request it handles in its own time.
        unsafe {
            if !IsIconic(h).as_bool() || !may_place(&exe) {
                return;
            }
            let mut wp = WINDOWPLACEMENT { length: std::mem::size_of::<WINDOWPLACEMENT>() as u32, ..Default::default() };
            if GetWindowPlacement(h, &mut wp).is_err() {
                return;
            }
            let Some(from) = bounds_of(MonitorFromRect(&wp.rcNormalPosition, MONITOR_DEFAULTTONEAREST)) else { return };
            if from != target {
                let r = wp.rcNormalPosition;
                let (left, top, right, bottom) = place_on((r.left, r.top, r.right, r.bottom), from, target);
                wp.rcNormalPosition = RECT { left, top, right, bottom };
                wp.showCmd = SW_SHOWMINNOACTIVE.0 as u32; // still minimised; the click restores it next
                wp.flags |= WPF_ASYNCWINDOWPLACEMENT;
                let _ = SetWindowPlacement(h, &wp);
                log(&exe, "comes back on the clicked screen", target);
            }
        }
        follow(hwnd, target, exe);
    }

    fn log(exe: &str, what: &str, s: Bounds) {
        let name = exe.rsplit('\\').next().unwrap_or(exe);
        eprintln!("[Lens UI] Game {name}: {what} ({}, {}) {}x{}", s.0, s.1, s.2 - s.0, s.3 - s.1);
    }

    /// Keeps an eye on a starting game until it has settled on `target`.
    fn follow(hwnd: isize, target: Bounds, exe: String) {
        let _ = std::thread::Builder::new().name("lens-game-screen".into()).spawn(move || {
            crate::failsafe::guard::ffi_guard("launch_screen.follow", (), || {
                let (mut settled, mut moves) = (0, 0);
                for _ in 0..LOOKS {
                    let h = HWND(hwnd as *mut _);
                    // SAFETY: reads of another app's window, and one asynchronous move (never waits on it).
                    unsafe {
                        if !IsWindow(h).as_bool() {
                            return;
                        }
                        let Some(from) = bounds_of(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST)) else { return };
                        // A game that changed the resolution changed its screen's size, not its corner.
                        let here = (from.0, from.1) == (target.0, target.1);
                        let still = !IsWindowVisible(h).as_bool() || IsIconic(h).as_bool() || IsZoomed(h).as_bool();
                        let on_target = here && !still;
                        settled = if on_target { settled + 1 } else { 0 };
                        let exclusive = GetForegroundWindow() == h
                            && matches!(SHQueryUserNotificationState(), Ok(s) if s == QUNS_RUNNING_D3D_FULL_SCREEN);
                        match next(on_target, settled, still, exclusive, moves) {
                            Next::Stop => {
                                if !on_target {
                                    log(&exe, if exclusive { "left where it is, it holds the screen" } else { "left where it is" }, from);
                                }
                                return;
                            }
                            Next::Move => {
                                let mut r = RECT::default();
                                if GetWindowRect(h, &mut r).is_err() {
                                    return;
                                }
                                let (x, y, right, bottom) = place_on((r.left, r.top, r.right, r.bottom), from, target);
                                let flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
                                let _ = SetWindowPos(h, None, x, y, right - x, bottom - y, flags);
                                moves += 1;
                                log(&exe, "moved to the clicked screen", target);
                            }
                            Next::Wait => {}
                        }
                    }
                    std::thread::sleep(LOOK_EVERY);
                }
            })
        });
    }
}

#[cfg(not(windows))]
mod win {
    pub(super) fn pointer_screen() -> Option<super::Bounds> {
        None
    }
    pub(crate) fn on_dock_focus(_hwnd: isize) {}
    #[allow(dead_code)]
    pub(crate) fn on_new_window(_hwnd: isize) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // CAMPTOP: the laptop panel on the left, two 1080p screens beside it.
    const PANEL: Bounds = (-2560, -517, 0, 1083);
    const MAIN: Bounds = (0, 0, 1920, 1080);
    const RIGHT: Bounds = (1920, 0, 3840, 1080);

    #[test]
    fn a_game_lands_on_the_clicked_screen() {
        // Filling its screen: fills the new one, whatever its size.
        assert_eq!(place_on(MAIN, MAIN, RIGHT), RIGHT);
        assert_eq!(place_on(PANEL, PANEL, MAIN), MAIN);
        assert_eq!(place_on(MAIN, MAIN, PANEL), PANEL);
        // Rocket League at 1920x1080 on the panel's corner: exactly over the 1080p screen.
        assert_eq!(place_on((-2560, -517, -640, 563), PANEL, RIGHT), RIGHT);
        // A window keeps its size and place, and never hangs off the edge.
        assert_eq!(place_on((100, 50, 1380, 770), MAIN, RIGHT), (2020, 50, 3300, 770));
        assert_eq!(place_on((-1000, 300, 280, 1020), PANEL, MAIN), (640, 360, 1920, 1080));
    }

    #[test]
    fn games_are_told_from_launchers_and_anti_cheat() {
        for g in [
            r"C:\Program Files (x86)\Steam\steamapps\common\rocketleague\Binaries\Win64\RocketLeague.exe",
            r"D:\SteamLibrary\steamapps\common\Terraria\Terraria.exe",
            r"C:\Program Files\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe",
            r"C:\XboxGames\Forza\Content\forza.exe",
        ] {
            assert!(is_game(g), "{g}");
            assert!(!is_launcher(g), "{g}");
        }
        for no in [
            r"C:\Program Files (x86)\Steam\steam.exe",
            r"C:\Program Files (x86)\Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe",
            r"C:\Program Files (x86)\Steam\steamapps\common\rocketleague\EasyAntiCheat\EasyAntiCheat_EOS_Setup.exe",
            r"C:\Program Files\Riot Vanguard\vgc.exe",
            r"C:\Program Files (x86)\Epic Games\Launcher\Engine\Binaries\Win64\EpicWebHelper.exe",
            r"C:\Windows\System32\notepad.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        ] {
            assert!(!is_game(no), "{no}");
        }
        // The Dock's own pins on CAMPTOP, and links.
        for l in [r"C:\x\TaskBar\Steam.lnk", "C:\\x\\TaskBar\\Battle\u{2024}net.lnk", "steam://rungameid/252950", r"C:\Riot Games\Riot Client\RiotClientServices.exe", r"C:\Program Files (x86)\Steam\bin\cef\steamwebhelper.exe"] {
            assert!(is_launcher(l), "{l}");
        }
        assert!(!is_launcher(r"C:\x\TaskBar\Discord.lnk"));
    }

    #[test]
    fn the_click_that_counts_is_the_games() {
        let t = Instant::now();
        let steam = Click { screen: RIGHT, at: t, launcher: true };
        let notepad = Click { screen: MAIN, at: t + Duration::from_secs(20), launcher: false };
        assert_eq!(newer(Some(steam), notepad), steam, "Notepad opened while the game loads");
        assert_eq!(newer(Some(steam), Click { at: t + Duration::from_secs(200), ..notepad }).screen, MAIN, "Steam's click has run out");
        assert_eq!(newer(Some(notepad), Click { at: notepad.at, ..steam }).screen, RIGHT);
        assert!(steam.live(t + Duration::from_secs(179)) && !steam.live(t + Duration::from_secs(181)));
        assert!(!notepad.live(notepad.at + Duration::from_secs(61)));
    }

    #[test]
    fn a_starting_game_is_moved_a_few_times_at_most_and_never_in_exclusive_full_screen() {
        assert_eq!(next(false, 0, false, false, 0), Next::Move);
        assert_eq!(next(false, 0, false, false, MOVES), Next::Stop);
        assert_eq!(next(false, 0, false, true, 0), Next::Stop);
        assert_eq!(next(false, 0, true, false, 0), Next::Wait);
        assert_eq!(next(true, 1, false, true, 0), Next::Wait);
        assert_eq!(next(true, SETTLED, false, false, 1), Next::Stop);
    }

    #[test]
    fn the_dock_and_new_windows_use_it() {
        let dock = include_str!("../commands/dock.rs").replace("\r\n", "\n");
        assert!(dock.matches("launch_screen::note_open(&path)").count() >= 2);
        assert!(dock.contains("launch_screen::on_dock_focus(hwnd)"));
        let ev = include_str!("../win_events.rs").replace("\r\n", "\n");
        assert!(ev.contains("launch_screen::on_new_window(key)"));
    }
}
