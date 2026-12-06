//! Power commands: battery, power mode, power actions, quitting Lens.

use crate::*;
use std::sync::atomic::{AtomicBool, Ordering};

// ===== Power actions (Launcher, Search, Quick Settings) =====
/// Lock / sleep / sign out / restart / shut down, through the documented Win32 calls
/// (LockWorkStation, SetSuspendState, ExitWindowsEx). No shutdown.exe, rundll32 or registry.
/// Every surface asks for a second click before restart, shut down and sign out. ExitWindowsEx
/// is not forced, so apps with unsaved work still get to ask the user first.
#[tauri::command(async)]
pub(crate) fn power_action_cmd(action: String) -> Result<(), String> {
    let action = parse_power_action(&action)?;
    #[cfg(windows)]
    {
        if action.leaves_session() {
            // Leaving the session: put the native taskbar / desktop icons back first.
            win_dwm_engine::revert_dwm_theme();
            restore_taskbar_if_hidden();
        }
        win_power::run(action)
    }
    #[cfg(not(windows))]
    {
        let _ = action.leaves_session();
        Ok(())
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum PowerAction {
    Lock,
    Sleep,
    SignOut,
    Restart,
    ShutDown,
}

impl PowerAction {
    pub(crate) fn leaves_session(self) -> bool {
        matches!(self, PowerAction::SignOut | PowerAction::Restart | PowerAction::ShutDown)
    }
}

pub(crate) fn parse_power_action(action: &str) -> Result<PowerAction, String> {
    match action {
        "lock" => Ok(PowerAction::Lock),
        "sleep" => Ok(PowerAction::Sleep),
        "signout" => Ok(PowerAction::SignOut),
        "restart" => Ok(PowerAction::Restart),
        "shutdown" => Ok(PowerAction::ShutDown),
        other => Err(format!("Unknown power action: {}", other)),
    }
}

#[cfg(windows)]
mod win_power {
    use super::PowerAction;
    use std::ffi::c_void;

    #[repr(C)]
    #[derive(Clone, Copy, Default)]
    struct Luid {
        low: u32,
        high: i32,
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    struct LuidAndAttributes {
        luid: Luid,
        attributes: u32,
    }
    #[repr(C)]
    struct TokenPrivileges {
        count: u32,
        privileges: [LuidAndAttributes; 1],
    }

    #[link(name = "advapi32")]
    extern "system" {
        fn OpenProcessToken(process: isize, access: u32, token: *mut isize) -> i32;
        fn LookupPrivilegeValueW(system: *const u16, name: *const u16, luid: *mut Luid) -> i32;
        fn AdjustTokenPrivileges(
            token: isize,
            disable_all: i32,
            new_state: *const TokenPrivileges,
            buffer_len: u32,
            previous: *mut TokenPrivileges,
            return_len: *mut u32,
        ) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn CloseHandle(h: isize) -> i32;
        fn GetLastError() -> u32;
        fn LoadLibraryW(name: *const u16) -> isize;
        fn GetProcAddress(module: isize, name: *const u8) -> *const c_void;
    }
    #[link(name = "user32")]
    extern "system" {
        fn ExitWindowsEx(flags: u32, reason: u32) -> i32;
        fn LockWorkStation() -> i32;
    }

    const TOKEN_ADJUST_PRIVILEGES: u32 = 0x0020;
    const TOKEN_QUERY: u32 = 0x0008;
    const SE_PRIVILEGE_ENABLED: u32 = 0x0002;
    const ERROR_NOT_ALL_ASSIGNED: u32 = 1300;
    const EWX_LOGOFF: u32 = 0x0000;
    const EWX_REBOOT: u32 = 0x0002;
    const EWX_POWEROFF: u32 = 0x0008;
    /// SHTDN_REASON_MAJOR_OTHER | SHTDN_REASON_MINOR_OTHER | SHTDN_REASON_FLAG_PLANNED
    const REASON_PLANNED_OTHER: u32 = 0x8000_0000;

    type SetSuspendStateFn = unsafe extern "system" fn(hibernate: u8, force: u8, wake_events_disabled: u8) -> u8;

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn last_error(what: &str) -> String {
        format!("{} failed (Windows error {})", what, unsafe { GetLastError() })
    }

    /// Restart, shut down and sleep need SeShutdownPrivilege switched on in our own token
    /// (every interactive user holds it, disabled). Nothing outside this process changes.
    fn enable_shutdown_privilege() -> Result<(), String> {
        unsafe {
            let mut token: isize = 0;
            if OpenProcessToken(GetCurrentProcess(), TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY, &mut token) == 0 {
                return Err(last_error("OpenProcessToken"));
            }
            let mut luid = Luid::default();
            let name = wide("SeShutdownPrivilege");
            if LookupPrivilegeValueW(std::ptr::null(), name.as_ptr(), &mut luid) == 0 {
                let e = last_error("LookupPrivilegeValue");
                CloseHandle(token);
                return Err(e);
            }
            let tp = TokenPrivileges {
                count: 1,
                privileges: [LuidAndAttributes { luid, attributes: SE_PRIVILEGE_ENABLED }],
            };
            let ok = AdjustTokenPrivileges(token, 0, &tp, 0, std::ptr::null_mut(), std::ptr::null_mut());
            let err = GetLastError();
            CloseHandle(token);
            if ok == 0 {
                return Err(format!("AdjustTokenPrivileges failed (Windows error {})", err));
            }
            if err == ERROR_NOT_ALL_ASSIGNED {
                return Err("This account isn't allowed to shut down or restart this PC".into());
            }
            Ok(())
        }
    }

    fn exit_windows(flags: u32, what: &str) -> Result<(), String> {
        if unsafe { ExitWindowsEx(flags, REASON_PLANNED_OTHER) } == 0 {
            return Err(last_error(what));
        }
        Ok(())
    }

    fn sleep() -> Result<(), String> {
        enable_shutdown_privilege()?;
        let f: SetSuspendStateFn = unsafe {
            let module = LoadLibraryW(wide("powrprof.dll").as_ptr());
            if module == 0 {
                return Err(last_error("Loading powrprof.dll"));
            }
            let p = GetProcAddress(module, c"SetSuspendState".as_ptr().cast());
            if p.is_null() {
                return Err("SetSuspendState is not available on this PC".into());
            }
            std::mem::transmute::<*const c_void, SetSuspendStateFn>(p)
        };
        // SetSuspendState returns only after the PC wakes up, so it runs off the command thread.
        // Sleep (not hibernate), not forced, wake timers left alone.
        std::thread::spawn(move || {
            if unsafe { f(0, 0, 0) } == 0 {
                eprintln!("[Lens] {}", last_error("SetSuspendState"));
            }
        });
        Ok(())
    }

    pub(super) fn run(action: PowerAction) -> Result<(), String> {
        match action {
            PowerAction::Lock => {
                if unsafe { LockWorkStation() } == 0 {
                    return Err(last_error("LockWorkStation"));
                }
                Ok(())
            }
            PowerAction::Sleep => sleep(),
            PowerAction::SignOut => exit_windows(EWX_LOGOFF, "Sign out"),
            PowerAction::Restart => {
                enable_shutdown_privilege()?;
                exit_windows(EWX_REBOOT, "Restart")
            }
            PowerAction::ShutDown => {
                enable_shutdown_privilege()?;
                exit_windows(EWX_POWEROFF, "Shut down")
            }
        }
    }
}

#[cfg(test)]
mod power_action_tests {
    use super::*;

    #[test]
    fn parses_every_action_the_ui_sends() {
        assert_eq!(parse_power_action("lock"), Ok(PowerAction::Lock));
        assert_eq!(parse_power_action("sleep"), Ok(PowerAction::Sleep));
        assert_eq!(parse_power_action("signout"), Ok(PowerAction::SignOut));
        assert_eq!(parse_power_action("restart"), Ok(PowerAction::Restart));
        assert_eq!(parse_power_action("shutdown"), Ok(PowerAction::ShutDown));
        assert!(parse_power_action("hibernate").is_err());
        assert!(parse_power_action("").is_err());
    }

    #[test]
    fn only_session_ending_actions_restore_the_taskbar() {
        assert!(!PowerAction::Lock.leaves_session());
        assert!(!PowerAction::Sleep.leaves_session());
        assert!(PowerAction::SignOut.leaves_session());
        assert!(PowerAction::Restart.leaves_session());
        assert!(PowerAction::ShutDown.leaves_session());
    }
}

// ===== System modules (battery, Wi-Fi, Bluetooth, keyboard, account, audio devices) =====
#[tauri::command]
pub(crate) async fn get_battery_cmd() -> win_system_modules::BatteryStatus {
    tauri::async_runtime::spawn_blocking(win_system_modules::battery_status).await.unwrap_or_default()
}
#[tauri::command]
pub(crate) async fn set_power_mode_cmd(mode: String) -> Result<win_system_modules::BatteryStatus, String> {
    tauri::async_runtime::spawn_blocking(move || win_system_modules::set_power_mode(&mode)).await.map_err(|e| e.to_string())?
}

// ===== Quitting Lens =====

/// Set by the first Quit: a second click while things are being put back does nothing.
static QUITTING: AtomicBool = AtomicBool::new(false);
/// Set once `restore_before_exit` (or the session-end restore) has put everything back, so
/// `RunEvent::Exit` does not do the slow parts a second time on the main thread.
static RESTORED: AtomicBool = AtomicBool::new(false);

/// True once everything is back for exit: `RunEvent::Exit` then only marks the exit clean.
pub(crate) fn restored_before_exit() -> bool {
    RESTORED.load(Ordering::SeqCst)
}

/// Quit, from Settings and the backup card. Async: putting things back takes seconds (it waits
/// for hooks to leave other apps and for the desktop icons to go back), and on the main thread
/// that froze every Lens window until it was done.
#[tauri::command(async)]
pub(crate) fn quit_lens(app: AppHandle) {
    quit(&app);
}

/// Quit from the tray menu, whose handler runs on the main thread: the same quit, on a thread
/// of its own.
pub(crate) fn quit_in_background(app: &AppHandle) {
    let bg = app.clone();
    if std::thread::Builder::new().name("lens-quit".into()).spawn(move || quit(&bg)).is_err() {
        quit(app);
    }
}

fn quit(app: &AppHandle) {
    if QUITTING.swap(true, Ordering::SeqCst) {
        return;
    }
    restore_before_exit(app);
    app.exit(0);
}

/// A restore step that takes this long gets a line in the log.
pub(crate) const SLOW_STEP: Duration = Duration::from_millis(200);

/// Pure: the log line for a restore step, or None when it was quick.
pub(crate) fn slow_step_line(step: &str, elapsed: Duration) -> Option<String> {
    (elapsed > SLOW_STEP).then(|| format!("[Lens] Putting things back on exit: {step} took {}ms.", elapsed.as_millis()))
}

/// Runs one restore step and logs it when it was slow, so the log names the step that makes
/// Quit slow. Written as soon as the step ends: a Lens that is ended mid-restore still says how
/// far it got.
pub(crate) fn timed_step<T>(step: &str, f: impl FnOnce() -> T) -> T {
    let started = std::time::Instant::now();
    let out = f();
    if let Some(line) = slow_step_line(step, started.elapsed()) {
        eprintln!("{line}");
        crate::tester::log("warn", "exit", &line);
    }
    out
}

/// Everything Lens puts back before it exits: hooks and overlays off, windows restored, the
/// wallpaper host detached, the tray host gone, window styling reverted, the taskbar shown and,
/// if Lens is the shell, Explorer back. One list for Quit (here and in the tray menu) and for
/// "Restart to update" (win_update). Runs off the main thread: every step is a Win32 call that
/// works from any thread or a request the main thread answers, and the main thread stays free
/// to answer.
pub(crate) fn restore_before_exit(app: &AppHandle) {
    let started = std::time::Instant::now();
    crate::app::safe_start::mark_started(); // a clean exit is never a failed start
    timed_step("hooks and overlays off", || crate::app::integration::shutdown(Some(app)));
    timed_step("the MCP server", win_mcp::stop_server);
    timed_step("window previews", win_previews::hide_previews);
    timed_step("Alt-drag", win_altdrag::stop_alt_drag);
    timed_step("workspace windows", win_workspaces::restore_all_windows);
    timed_step("the wallpaper", win_wallpaper::detach_wallpaper_window);
    timed_step("the tray host", win_tray::stop_tray_host);
    // Handing over to an updated Lens: its windows keep their styling (the new Lens applies the
    // same), so no window repaints twice across the switch.
    if !crate::win_taskbar::held_for_update() {
        timed_step("window styling", win_dwm_engine::revert_dwm_theme);
    }
    // And nothing may hide it again (B-132).
    timed_step("the taskbar and desktop icons", crate::win_taskbar::restore_taskbar_for_exit);
    // If Lens is the shell: bring Explorer back first.
    timed_step("Explorer", win_shell::on_quit_restore_desktop);
    RESTORED.store(true, Ordering::SeqCst);
    crate::guardian::mark_clean(); // everything is back: the guardian has nothing to do
    if let Some(line) = slow_step_line("all of it", started.elapsed()) {
        eprintln!("{line}");
    }
}

/// Windows is signing out, shutting down or restarting (`guardian::session`), or the console of
/// a development build was closed: Lens has a few seconds, on a thread that is not the main
/// thread, and no exit path of its own will run. The taskbar comes first (its auto-hide is the
/// one change that outlasts the session), then the same non-blocking steps as the panic hook.
pub(crate) fn restore_for_session_end(why: &str) {
    static ONCE: AtomicBool = AtomicBool::new(false);
    if ONCE.swap(true, Ordering::SeqCst) || restored_before_exit() {
        return; // Quit already put everything back
    }
    let started = std::time::Instant::now();
    crate::app::safe_start::mark_started(); // the person ending the session is not a failed start
    // With Explorer already gone there is no taskbar to take out of auto-hide: the journal then
    // stays as it is, and the sign-in restore entry repairs it at the next sign-in.
    let taskbar_back = !crate::win_taskbar::taskbar_hidden_by_lens() || win_tray::real_shell_tray_hwnd() != 0;
    crate::win_taskbar::restore_taskbar_for_exit();
    crate::app::integration::panic_shutdown();
    win_workspaces::restore_all_windows();
    win_wallpaper::detach_wallpaper_window();
    win_focus_dim::shutdown();
    // Other apps' windows Lens made see-through or recoloured (no messages sent: cannot hang).
    win_dwm_engine::release_tracked_now();
    if taskbar_back {
        RESTORED.store(true, Ordering::SeqCst);
        crate::guardian::mark_clean();
    }
    let note = if taskbar_back { "" } else { " (the taskbar was already gone; the next sign-in shows it)" };
    eprintln!("[Lens] {why}: put things back in {}ms{note}.", started.elapsed().as_millis());
}

/// The callback of the session-end listener (`guardian::session::watch`).
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn session_ended() {
    restore_for_session_end("Windows is ending the session");
}

#[cfg(test)]
mod quit_tests {
    use super::*;

    #[test]
    fn only_slow_restore_steps_are_logged() {
        assert_eq!(slow_step_line("the tray host", Duration::from_millis(40)), None);
        assert_eq!(slow_step_line("the tray host", SLOW_STEP), None, "200 ms is still quick");
        assert_eq!(
            slow_step_line("window styling", Duration::from_millis(2010)).as_deref(),
            Some("[Lens] Putting things back on exit: window styling took 2010ms.")
        );
    }

    #[test]
    fn a_timed_step_returns_what_the_step_returns() {
        assert_eq!(timed_step("nothing", || 7), 7);
    }

    #[test]
    fn quit_never_runs_on_the_main_thread() {
        // quit_lens held the main thread for up to 5.4 s (every Lens window froze). The command
        // is async, the tray's Quit hands over to a thread, and RunEvent::Exit does not repeat
        // the restore on the main thread once it is done.
        // Windows checkouts may have CRLF line ends, so compare with them taken out.
        let me = include_str!("power.rs").replace("\r\n", "\n");
        let me = me.as_str();
        assert!(me.contains("#[tauri::command(async)]\npub(crate) fn quit_lens(app: AppHandle)"));
        let tray = include_str!("../app/tray.rs");
        let quit = &tray[tray.find("\"quit\" =>").unwrap()..];
        let quit = &quit[..quit.find("_ =>").unwrap()];
        assert!(quit.contains("quit_in_background(app)") && !quit.contains("restore_before_exit"));
        let lib = include_str!("../lib.rs");
        let exit = &lib[lib.find("tauri::RunEvent::Exit = event").unwrap()..];
        let exit = &exit[..exit.find("});").unwrap()];
        let skip = exit.find("restored_before_exit()").expect("Exit asks whether the restore already ran");
        assert!(skip < exit.find("restore_taskbar_for_exit()").unwrap());
        // Every step of the list is timed, in the order it always had.
        let list = &me[me.find("pub(crate) fn restore_before_exit").unwrap()..];
        let list = &list[..list.find("\n}").unwrap()];
        let order = [
            "integration::shutdown",
            "stop_server",
            "hide_previews",
            "stop_alt_drag",
            "restore_all_windows",
            "detach_wallpaper_window",
            "stop_tray_host",
            "revert_dwm_theme",
            "restore_taskbar_for_exit",
            "on_quit_restore_desktop",
            "guardian::mark_clean()",
        ];
        let at: Vec<usize> = order.iter().map(|s| list.find(s).unwrap_or_else(|| panic!("{s} is in the list"))).collect();
        assert!(at.windows(2).all(|w| w[0] < w[1]), "the order of the restore steps is unchanged");
        assert_eq!(list.matches("timed_step(").count(), 10);
    }
}

/// Swapping straight into an updated Lens (source_update::restart_into_build): let go of what
/// only one Lens can hold (hooks, hotkeys, tray, the MCP server, pointer, hidden workspaces), but
/// leave the Dock, the bars, the wallpaper and every window's styling on screen and the taskbar
/// hidden, so nothing flashes or repaints while the new one loads hidden. The new Lens takes over
/// the window styling only when it takes over the desktop (DESIGN.md §9.4).
pub(crate) fn release_for_update_swap(app: &AppHandle) {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    crate::win_taskbar::hold_taskbar_for_update(); // every later exit step leaves it hidden
    crate::app::safe_start::mark_started(); // a clean exit is never a failed start
    crate::app::integration::shutdown(Some(app));
    crate::voice::shutdown();
    let _ = app.global_shortcut().unregister_all();
    win_mcp::stop_server();
    win_previews::hide_previews();
    win_altdrag::stop_alt_drag();
    win_workspaces::restore_all_windows();
    win_tray::stop_tray_host();
}

/// The new Lens didn't start: put back what the swap kept (taskbar, wallpaper, Explorer if Lens
/// was the shell).
pub(crate) fn finish_failed_update_swap(_app: &AppHandle) {
    crate::guardian::cancel_handover(); // this Lens is in charge again
    crate::win_taskbar::release_taskbar_hold();
    crate::win_taskbar::restore_taskbar_for_exit();
    win_wallpaper::detach_wallpaper_window();
    win_shell::on_quit_restore_desktop();
}
