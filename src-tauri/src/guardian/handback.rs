//! Asking a running Lens to quit, and giving Windows back from outside Lens
//! (docs/FAILSAFE.md §11, "A way out").
//!
//! * `lens-ui.exe --quit`: asks the running Lens to run its own Quit (everything faded, hidden
//!   and put back), and waits up to 5 s for it to end. Exit code 0 when no Lens is running any
//!   more, 1 when one still is (a script then ends it by force, and the guardian puts back what
//!   it left). Scripts and the build use this before `taskkill /F`, so Lens is never killed
//!   while it could have quit.
//! * `lens-ui.exe --give-windows-back`: the same ask, then Lens is ended if it did not quit, then
//!   everything is put back: what every journal of a Lens that is gone lists, the taskbar on
//!   screen (auto-hide off unless it was the person's own), the desktop icons (unless Windows'
//!   own "Show desktop icons" is off), the wallpaper, and Explorer if no taskbar exists at all.
//!   The Start menu has it as **Give Windows back**, beside **Lens in Safe Mode**.
//!
//! The running Lens listens on a named event (`Local\LensUI.Quit.v1`, this session only).

use std::time::Duration;

pub const QUIT_FLAG: &str = "--quit";
pub const GIVE_BACK_FLAG: &str = "--give-windows-back";
pub const QUIT_EVENT: &str = "Local\\LensUI.Quit.v1";
/// How long `--quit` waits for Lens to finish its own Quit.
pub const QUIT_WAIT: Duration = Duration::from_secs(12);

/// The Start menu folder and its two shortcuts (per user).
pub const START_MENU_FOLDER: &str = "Lens";
pub const GIVE_BACK_LINK: &str = "Give Windows back.lnk";
pub const SAFE_MODE_LINK: &str = "Lens in Safe Mode.lnk";

/// What asking Lens to quit came to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum QuitOutcome {
    /// No Lens was running.
    NoneRunning,
    /// Lens quit by itself.
    Quit,
    /// Lens is still running (it did not hear the ask, or did not finish in time).
    StillRunning,
}

impl QuitOutcome {
    pub fn exit_code(self) -> i32 {
        match self {
            QuitOutcome::NoneRunning | QuitOutcome::Quit => 0,
            QuitOutcome::StillRunning => 1,
        }
    }
}

/// Pure: the outcome from what was running before and after the wait.
pub fn outcome(running_before: usize, running_after: usize) -> QuitOutcome {
    match (running_before, running_after) {
        (0, _) => QuitOutcome::NoneRunning,
        (_, 0) => QuitOutcome::Quit,
        _ => QuitOutcome::StillRunning,
    }
}

#[cfg(windows)]
mod win {
    #![allow(non_snake_case)]
    use std::ffi::c_void;

    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "CreateEventW"]
        fn hb_CreateEventW(security: *const c_void, manual: i32, initial: i32, name: *const u16) -> isize;
        #[link_name = "OpenEventW"]
        fn hb_OpenEventW(access: u32, inherit: i32, name: *const u16) -> isize;
        #[link_name = "SetEvent"]
        fn hb_SetEvent(h: isize) -> i32;
        #[link_name = "CloseHandle"]
        fn hb_CloseHandle(h: isize) -> i32;
        #[link_name = "WaitForSingleObject"]
        fn hb_WaitForSingleObject(h: isize, ms: u32) -> u32;
    }
    #[link(name = "advapi32")]
    extern "system" {
        #[link_name = "RegGetValueW"]
        fn hb_RegGetValueW(key: isize, sub: *const u16, value: *const u16, flags: u32, kind: *mut u32, data: *mut c_void, len: *mut u32) -> i32;
    }
    #[link(name = "user32")]
    extern "system" {
        #[link_name = "MessageBoxW"]
        fn hb_MessageBoxW(owner: isize, text: *const u16, caption: *const u16, kind: u32) -> i32;
    }
    const EVENT_MODIFY_STATE: u32 = 0x0002;
    const INFINITE: u32 = 0xFFFF_FFFF;
    const HKEY_CURRENT_USER: isize = 0x8000_0001u32 as i32 as isize;
    const RRF_RT_REG_DWORD: u32 = 0x10;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Creates the quit event and calls `on_quit` each time it is set.
    pub(super) fn listen(on_quit: impl Fn() + Send + 'static) {
        let h = unsafe { hb_CreateEventW(std::ptr::null(), 0, 0, wide(super::QUIT_EVENT).as_ptr()) };
        if h == 0 {
            eprintln!("[Lens] Could not listen for `lens-ui.exe --quit`.");
            return;
        }
        let _ = std::thread::Builder::new().name("lens-quit-listener".into()).spawn(move || loop {
            if unsafe { hb_WaitForSingleObject(h, INFINITE) } != 0 {
                return;
            }
            on_quit();
        });
    }

    /// Sets the quit event of the running Lens. False when no Lens listens.
    pub(super) fn signal_quit() -> bool {
        unsafe {
            let h = hb_OpenEventW(EVENT_MODIFY_STATE, 0, wide(super::QUIT_EVENT).as_ptr());
            if h == 0 {
                return false;
            }
            let ok = hb_SetEvent(h) != 0;
            hb_CloseHandle(h);
            ok
        }
    }

    /// Windows' own "Show desktop icons" (Explorer\Advanced HideIcons = 0).
    pub(super) fn desktop_icons_setting_on() -> bool {
        let mut v = 0u32;
        let mut len = 4u32;
        let rc = unsafe {
            hb_RegGetValueW(
                HKEY_CURRENT_USER,
                wide("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced").as_ptr(),
                wide("HideIcons").as_ptr(),
                RRF_RT_REG_DWORD,
                std::ptr::null_mut(),
                &mut v as *mut u32 as *mut c_void,
                &mut len,
            )
        };
        rc != 0 || v == 0
    }

    pub(super) fn tell(text: &str) {
        let (t, c) = (wide(text), wide("Lens"));
        unsafe {
            hb_MessageBoxW(0, t.as_ptr(), c.as_ptr(), 0x0000_0040 /* MB_ICONINFORMATION */ | 0x0004_0000 /* MB_TOPMOST */);
        }
    }
}

/// Called once the app is up: `lens-ui.exe --quit` runs this Lens's normal Quit.
pub fn listen(app: &tauri::AppHandle) {
    #[cfg(windows)]
    {
        let app = app.clone();
        win::listen(move || {
            eprintln!("[Lens] Asked to quit (lens-ui.exe --quit).");
            crate::commands::power::quit_in_background(&app);
        });
    }
    #[cfg(not(windows))]
    let _ = app;
}

/// Lens processes running right now, from their journals.
#[cfg(windows)]
fn running_lenses(own: u32) -> Vec<u32> {
    super::read_all()
        .into_iter()
        .filter(|j| j.pid != own && j.state != super::journal::LensState::Clean && super::win::alive(j.pid, j.created))
        .map(|j| j.pid)
        .collect()
}

/// Asks the running Lens to quit and waits up to `wait` for every Lens to end.
#[cfg(windows)]
pub fn request_quit(wait: Duration) -> QuitOutcome {
    let own = std::process::id();
    let before = running_lenses(own);
    if before.is_empty() {
        return QuitOutcome::NoneRunning;
    }
    if !win::signal_quit() {
        super::log("asked Lens to quit, but no Lens listens (an older Lens)");
        return QuitOutcome::StillRunning;
    }
    let until = std::time::Instant::now() + wait;
    while std::time::Instant::now() < until {
        if running_lenses(own).is_empty() {
            return QuitOutcome::Quit;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    outcome(before.len(), running_lenses(own).len())
}

/// `lens-ui.exe --quit`.
#[cfg(windows)]
pub fn run_quit() -> i32 {
    let o = request_quit(QUIT_WAIT);
    super::log(&format!("--quit: {o:?}"));
    o.exit_code()
}

/// `lens-ui.exe --give-windows-back`.
#[cfg(windows)]
pub fn run_give_back() -> i32 {
    give_back(true);
    0
}

/// Gives Windows back (see `run_give_back`). False when a Lens is still running and has the
/// taskbar, so nothing was put back. `tell` shows the closing message; "Uninstall Lens
/// completely" goes on without it.
#[cfg(windows)]
pub fn give_back(tell: bool) -> bool {
    use super::{autohide, journal, win as gw};
    let own = std::process::id();
    let asked = request_quit(QUIT_WAIT);
    let mut ended = 0;
    if asked == QuitOutcome::StillRunning {
        for pid in running_lenses(own) {
            if gw::terminate(pid) {
                ended += 1;
            }
        }
        // Give each Lens's guardian a moment to start putting things back.
        std::thread::sleep(Duration::from_millis(1500));
    }
    // Read before the sweep removes the journals.
    let all = super::read_all();
    let had_hidden = all.iter().any(|j| j.taskbar_hidden);
    let keep_autohide = all.iter().any(|j| autohide::keep_on_restore(j.taskbar_autohide, j.version, j.taskbar_hidden, false));
    let swept = super::sweep(own);
    let still = journal::live_lens_hides_taskbar(&super::read_all(), own, &|p, c| gw::alive(p, c));
    if !still {
        if had_hidden || autohide::lens_turned_on() {
            gw::show_taskbar(0, keep_autohide);
        } else {
            gw::ensure_taskbar(0);
        }
        if win::desktop_icons_setting_on() {
            gw::show_desktop_icons();
        }
        gw::apply(&journal::Plan { repaint_wallpaper: true, announce_taskbar: true, ..journal::Plan::default() }, 0);
    }
    // No taskbar at all: Explorer is gone. Start it again.
    let mut explorer = false;
    for _ in 0..10 {
        if gw::taskbar_exists() {
            break;
        }
        std::thread::sleep(Duration::from_millis(300));
    }
    if !gw::taskbar_exists() && !explorer_running() {
        explorer = std::process::Command::new("explorer.exe").spawn().is_ok();
    }
    super::log(&format!(
        "give Windows back: Lens {asked:?}, ended {ended}, {swept} journal(s) put back, taskbar {}, Explorer {}",
        if still { "left to a running Lens" } else { "shown" },
        if explorer { "started again" } else { "left as it was" }
    ));
    if tell {
        let text = if still {
            "Lens is still running and has the taskbar, so it was left alone. Close Lens from Task Manager, then try Give Windows back again."
        } else {
            "Windows is back the way you had it: the taskbar, your desktop icons and your wallpaper. Start Lens again any time."
        };
        win::tell(text);
    }
    !still
}

#[cfg(windows)]
fn explorer_running() -> bool {
    std::process::Command::new("tasklist")
        .args(["/FI", "IMAGENAME eq explorer.exe", "/NH"])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_ascii_lowercase().contains("explorer.exe"))
        .unwrap_or(true)
}

/// Pure: the Start menu shortcuts: file name, arguments, description.
pub fn start_menu_links() -> [(&'static str, &'static str, &'static str); 3] {
    [
        (GIVE_BACK_LINK, GIVE_BACK_FLAG, "Close Lens and put the Windows taskbar, icons and wallpaper back"),
        (SAFE_MODE_LINK, "--safe-mode", "Start Lens with its hooks and extras off"),
        (crate::full_uninstall::LINK_NAME, crate::full_uninstall::FLAG, crate::full_uninstall::LINK_DESCRIPTION),
    ]
}

/// `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Lens`.
pub fn start_menu_dir() -> Option<std::path::PathBuf> {
    let appdata = std::env::var_os("APPDATA")?;
    Some(std::path::PathBuf::from(appdata).join("Microsoft\\Windows\\Start Menu\\Programs").join(START_MENU_FOLDER))
}

/// Adds the two shortcuts if they are missing (release builds only: a development build's exe
/// moves with every rebuild).
pub fn ensure_start_menu_links() {
    if cfg!(debug_assertions) {
        return;
    }
    let Some(dir) = start_menu_dir() else { return };
    for (name, args, desc) in start_menu_links() {
        let path = dir.join(name);
        if path.exists() {
            continue;
        }
        if let Err(e) = std::fs::create_dir_all(&dir).map_err(|e| e.to_string()).and_then(|_| crate::desktop_shortcut::write_link(&path, args, desc)) {
            eprintln!("[Lens] Could not add \"{name}\" to the Start menu: {e}");
        }
    }
    // The same way out beside lens-ui.exe, for someone who goes looking in the install folder.
    if let Some(path) = crate::full_uninstall::install_folder_link() {
        if !path.exists() {
            if let Err(e) = crate::desktop_shortcut::write_link(&path, crate::full_uninstall::FLAG, crate::full_uninstall::LINK_DESCRIPTION) {
                eprintln!("[Lens] Could not add \"{}\" to the install folder: {e}", crate::full_uninstall::LINK_NAME);
            }
        }
    }
}

/// "Remove all Lens changes" and the uninstaller: the two shortcuts and their folder go.
pub fn remove_start_menu_links() -> Result<String, String> {
    let Some(dir) = start_menu_dir() else { return Ok("No Start menu folder.".into()) };
    for (name, _, _) in start_menu_links() {
        let _ = std::fs::remove_file(dir.join(name));
    }
    let _ = std::fs::remove_dir(&dir); // only when empty
    if let Some(path) = crate::full_uninstall::install_folder_link() {
        let _ = std::fs::remove_file(path);
    }
    Ok("Give Windows back, Lens in Safe Mode and Uninstall Lens completely are no longer in the Start menu or the install folder.".into())
}

#[cfg(not(windows))]
pub fn run_quit() -> i32 {
    0
}
#[cfg(not(windows))]
pub fn run_give_back() -> i32 {
    0
}
/// Off Windows there is no other Lens to ask (single_shell calls this for a second copy).
#[cfg(not(windows))]
pub fn request_quit(_wait: Duration) -> QuitOutcome {
    QuitOutcome::NoneRunning
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quit_outcomes() {
        assert_eq!(outcome(0, 0), QuitOutcome::NoneRunning);
        assert_eq!(outcome(1, 0), QuitOutcome::Quit);
        assert_eq!(outcome(1, 1), QuitOutcome::StillRunning);
        assert_eq!(QuitOutcome::StillRunning.exit_code(), 1);
        assert_eq!(QuitOutcome::Quit.exit_code(), 0);
        assert_eq!(QuitOutcome::NoneRunning.exit_code(), 0);
    }

    #[test]
    fn the_start_menu_offers_a_way_out_and_safe_mode() {
        let links = start_menu_links();
        assert_eq!(links[0].1, GIVE_BACK_FLAG);
        assert_eq!(links[1].1, "--safe-mode");
        assert_eq!(links[2].1, crate::full_uninstall::FLAG);
        assert!(links.iter().all(|(n, _, _)| n.ends_with(".lnk")));
        // The flags are handled before anything of Lens starts, and the listener starts with Lens.
        let me = include_str!("mod.rs");
        let early = &me[me.find("pub fn early_exit_code()").unwrap()..];
        assert!(early.contains("handback::QUIT_FLAG") && early.contains("handback::GIVE_BACK_FLAG"));
        let setup = include_str!("../app/setup.rs");
        assert!(setup.contains("crate::guardian::handback::listen(&handle);"));
    }

    #[test]
    fn the_quit_event_is_per_session() {
        assert!(QUIT_EVENT.starts_with("Local\\"));
    }
}
