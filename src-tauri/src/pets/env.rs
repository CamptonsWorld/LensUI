//! What the pet calms down for, and what it can stand on, read from Windows. Signals Lens can't
//! read stay false; nothing here hooks, injects or touches the network.

use super::{PetEnv, ScreenRect};

/// The calm-down facts right now. Cheap enough for every 1-2 s: a few Win32 queries plus the
/// microphone consent keys (a meeting is "another app is using the microphone").
#[cfg(windows)]
pub fn sample() -> PetEnv {
    use windows::Win32::UI::Shell::{SHQueryUserNotificationState, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN};
    let p = crate::presence::win::env();
    let v = crate::voice::winops::env();
    let fg = v.foreground_process.to_ascii_lowercase();
    let notif = unsafe { SHQueryUserNotificationState() }.ok();
    let game = !fg.is_empty() && (crate::win_rules::is_anti_cheat_process(&fg) || crate::voice::safety::GAMES.contains(&fg.as_str()));
    PetEnv {
        fullscreen: p.fullscreen || notif == Some(QUNS_RUNNING_D3D_FULL_SCREEN),
        game,
        locked: p.locked || v.locked,
        presenting: notif == Some(QUNS_PRESENTATION_MODE),
        dnd: crate::win_notifications::is_dnd(),
        meeting: v.mic_in_use_by_other,
        // No Windows Focus session reading yet.
        focus: false,
        on_battery: crate::win_wallpaper::on_battery(),
        battery_saver: crate::win_wallpaper::battery_saver_on(),
        reduced_motion: p.reduced_motion,
        idle_ms: crate::win_desktop_input::idle_ms(),
    }
}

#[cfg(not(windows))]
pub fn sample() -> PetEnv {
    PetEnv { dnd: crate::win_notifications::is_dnd(), idle_ms: crate::win_desktop_input::idle_ms(), ..PetEnv::default() }
}

/// Something fills the screen, or the PC is locked. Two questions to Windows, so it can be asked often.
#[cfg(windows)]
pub fn covered() -> bool {
    let p = crate::presence::win::env();
    p.fullscreen || p.locked
}

#[cfg(not(windows))]
pub fn covered() -> bool {
    false
}

/// Visible app windows (not Lens's own), front to back, in physical screen px.
pub fn app_windows() -> Vec<ScreenRect> {
    crate::app::watcher::collect_overlap_rects()
}

/// The cursor in physical screen px.
#[cfg(windows)]
pub fn cursor() -> Option<(i32, i32)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::UI::WindowsAndMessaging::GetCursorPos;
    let mut p = POINT::default();
    unsafe { GetCursorPos(&mut p).ok().map(|_| (p.x, p.y)) }
}

#[cfg(not(windows))]
pub fn cursor() -> Option<(i32, i32)> {
    None
}

/// The primary mouse button is physically down (swapped buttons respected).
#[cfg(windows)]
pub fn button_down() -> bool {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SWAPBUTTON};
    let vk = if unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0 { VK_RBUTTON } else { VK_LBUTTON };
    (unsafe { GetAsyncKeyState(vk.0 as i32) } as u16 & 0x8000) != 0
}

#[cfg(not(windows))]
pub fn button_down() -> bool {
    false
}
