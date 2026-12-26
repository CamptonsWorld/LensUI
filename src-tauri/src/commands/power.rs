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
    crate::blocking::block_here(|| {
        let action = parse_power_action(&action)?;
        #[cfg(windows)]
        {
            // Nothing is put back here: any app may still stop a restart or a shut down (unsaved
            // work, Cancel), and Lens then carries on as it was. When the session really ends,
            // Windows says so and `restore_for_session_end` hands everything back.
            win_power::run(action)
        }
        #[cfg(not(windows))]
        {
            let _ = action;
            Ok(())
        }
    })
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum PowerAction {
    Lock,
    Sleep,
    SignOut,
    Restart,
    ShutDown,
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
        crate::failsafe::thread::spawn(move || {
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
    fn asking_for_a_restart_puts_nothing_back_yet() {
        // An app with unsaved work can stop it, and Lens carries on: the restore belongs to the
        // session really ending (guardian::session).
        let me = include_str!("power.rs").replace("\r\n", "\n");
        let cmd = &me[me.find("fn power_action_cmd").unwrap()..];
        let cmd = &cmd[..cmd.find("\n}\n").unwrap()];
        for step in ["revert_dwm_theme", "restore_taskbar", "detach_wallpaper"] {
            assert!(!cmd.contains(step), "{step} waits for the end of the session");
        }
        assert!(me.contains("fn session_ended() {\n    restore_for_session_end("));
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

/// Quit, from Settings, the backup card and "Start Lens?". Hands over to a thread of its own and
/// returns at once: Quit fades Lens out, hides it and then puts things back, and none of that may
/// wait on (or hold) the main thread, which "Start Lens?" calls this from.
#[tauri::command(async)]
pub(crate) fn quit_lens(app: AppHandle) {
    quit_in_background(&app);
}

/// Quit from the tray menu, whose handler runs on the main thread: the same quit, on a thread
/// of its own.
pub(crate) fn quit_in_background(app: &AppHandle) {
    let bg = app.clone();
    if std::thread::Builder::new().name("lens-quit".into()).spawn(move || quit(&bg)).is_err() {
        quit(app);
    }
}

/// True from the first Quit on: the watcher stops its placing, showing and click-through passes,
/// so nothing comes back on screen while Lens leaves.
pub(crate) fn quitting() -> bool {
    QUITTING.load(Ordering::SeqCst)
}

/// Lens is about to hand over to an update's installer: like Quit, nothing may start a fresh Lens or
/// show, place or style a window from here on.
pub(crate) fn leaving_for_an_update() {
    QUITTING.store(true, Ordering::SeqCst);
}

/// Every Lens page fades out on this (`src/ui/motion/leaving.ts`), except the wallpaper, which
/// goes with the taskbar swap.
pub(crate) const LEAVING_EVENT: &str = "lens://leaving";
/// How long the pages take to fade (`--lens-dur-exit`, 150 ms, plus a frame) before Lens hides
/// its windows.
pub(crate) const FADE: Duration = Duration::from_millis(170);
/// The longest Lens waits for the steps that run together before it brings the taskbar back.
pub(crate) const TOGETHER_LIMIT: Duration = Duration::from_millis(2500);
/// How long Quit waits for queued settings saves, inside [`TOGETHER_LIMIT`].
const SAVES_LIMIT: Duration = Duration::from_millis(2000);
/// The second, short wait at the end of the restore, for a save a restore step asked for.
const LATE_SAVES_LIMIT: Duration = Duration::from_millis(300);
/// The longest the desktop icons may take to go back, counted from the start of Quit. Lens is
/// already hidden by then: this wait is never seen.
pub(crate) const ICONS_LIMIT: Duration = Duration::from_millis(2500);
/// How long Lens gives the main thread to tear down its hidden pages before it exits.
const TEARDOWN_LIMIT: Duration = Duration::from_millis(600);

/// Quit, smooth (docs/plans/architecture-assessment.md, "Smoother Quit"): every page fades, Lens
/// hides, the rest is put back with nothing of Lens on screen, the hidden pages are torn down
/// and only then does the process end.
fn quit(app: &AppHandle) {
    if QUITTING.swap(true, Ordering::SeqCst) {
        return;
    }
    let started = std::time::Instant::now();
    // Fade first: one event, every page fades on the soft exit curve, then Lens hides.
    let _ = app.emit(LEAVING_EVENT, ());
    // Sound goes first (docs/SAFETY_PROTOCOL.md, quit order): the pages fade and close their
    // audio on the leaving event, and the microphone closes now, inside the fade.
    crate::voice::shutdown();
    std::thread::sleep(FADE);
    timed_step("hiding Lens", || hide_lens_windows(app));
    eprintln!("[Lens] Quit: Lens hidden after {}ms.", started.elapsed().as_millis());
    // The desktop icons go back on their own thread while everything else is put back; Lens
    // waits for them only at the very end, when nothing of it is on screen.
    crate::icon_room::start_put_back_for_exit();
    // The steps that don't depend on each other together, then the one swap.
    restore_before_exit(app);
    eprintln!("[Lens] Quit: the desktop is back after {}ms.", started.elapsed().as_millis());
    let keep = tear_down_hidden_pages(app);
    if !crate::icon_room::finish_put_back_for_exit(started + ICONS_LIMIT) {
        let line = "[Lens] Putting things back on exit: the desktop icons were still moving when Lens ended.";
        eprintln!("{line}");
        crate::tester::log("warn", "exit", line);
    }
    wait_for_teardown(app, keep.as_deref(), started);
    if let Some(line) = slow_step_line("Quit, end to end", started.elapsed()) {
        eprintln!("{line}");
    }
    app.exit(0);
}

/// Pure: the labels of the windows Quit hides once the pages have faded. The wallpaper stays
/// until the swap (`detach_wallpaper_window` hides it as the taskbar comes back), so the desktop
/// changes once, not twice.
pub(crate) fn labels_to_hide<'a>(labels: impl IntoIterator<Item = &'a str>) -> Vec<&'a str> {
    labels.into_iter().filter(|l| !is_wallpaper_label(l)).collect()
}

fn is_wallpaper_label(label: &str) -> bool {
    label == "wallpaper" || label.starts_with(crate::commands::wallpaper::EXTRA_PREFIX)
}

/// Hides every Lens window but the wallpaper, and Lens's own tray icon.
fn hide_lens_windows(app: &AppHandle) {
    let windows = app.windows();
    for label in labels_to_hide(windows.keys().map(String::as_str)) {
        if let Some(w) = windows.get(label) {
            let _ = w.hide();
        }
    }
    if let Some(tray) = app.tray_by_id(crate::app::tray::TRAY_ID) {
        let _ = tray.set_visible(false);
    }
}

/// Pure: the window that stays until `app.exit` (Tauri ends the app by itself once the last
/// window is gone, which would cut the icon put-back short). The Dock when there is one.
pub(crate) fn window_kept_for_exit<'a>(labels: impl IntoIterator<Item = &'a str>) -> Option<&'a str> {
    let mut labels: Vec<&str> = labels.into_iter().collect();
    labels.sort_unstable();
    labels.iter().copied().find(|l| *l == "dock").or_else(|| labels.first().copied())
}

/// Tears down the hidden pages before exit, so the main thread does it while nothing is on
/// screen instead of as 14+ teardowns inside `RunEvent::Exit`. Returns the window kept.
fn tear_down_hidden_pages(app: &AppHandle) -> Option<String> {
    let windows = app.windows();
    let keep = window_kept_for_exit(windows.keys().map(String::as_str)).map(str::to_string);
    for (label, w) in windows {
        if Some(&label) != keep.as_ref() {
            let _ = w.destroy();
        }
    }
    keep
}

/// Gives the main thread a moment to finish the teardowns (they run there), bounded.
fn wait_for_teardown(app: &AppHandle, keep: Option<&str>, started: std::time::Instant) {
    let until = std::time::Instant::now() + TEARDOWN_LIMIT;
    while std::time::Instant::now() < until {
        if app.windows().keys().all(|l| Some(l.as_str()) == keep) {
            return;
        }
        std::thread::sleep(Duration::from_millis(15));
    }
    eprintln!("[Lens] Quit: some pages were still closing after {}ms; exiting anyway.", started.elapsed().as_millis());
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

/// One restore step that runs beside the others.
pub(crate) type TogetherStep = (&'static str, Box<dyn FnOnce() + Send + 'static>);

/// Restore steps running at the same time, each on a thread of its own and timed like any step.
/// Plain threads, not scoped ones: a step stuck on another app must not hold Quit past its limit.
pub(crate) struct Together {
    done: std::sync::mpsc::Receiver<&'static str>,
    pending: Vec<&'static str>,
}

impl Together {
    pub(crate) fn start(steps: Vec<TogetherStep>) -> Together {
        let (tx, done) = std::sync::mpsc::channel();
        let mut pending = Vec::with_capacity(steps.len());
        for (name, f) in steps {
            pending.push(name);
            // Kept outside the thread too, so a thread that can't start runs its step here.
            let job = Arc::new(Mutex::new(Some(f)));
            let run_job = {
                let job = job.clone();
                let tx = tx.clone();
                move || {
                    let f = job.lock().unwrap_or_else(|e| e.into_inner()).take();
                    if let Some(f) = f {
                        // A step that panics counts as done: the panic is reported (it is caught
                        // here, so the panic hook only writes it down) and the others go on.
                        let _ = crate::failsafe::guard::guard(name, || timed_step(name, f));
                    }
                    let _ = tx.send(name);
                }
            };
            if std::thread::Builder::new().name(format!("lens-quit: {name}")).spawn(run_job).is_err() {
                let f = job.lock().unwrap_or_else(|e| e.into_inner()).take();
                if let Some(f) = f {
                    timed_step(name, f);
                }
                let _ = tx.send(name);
            }
        }
        Together { done, pending }
    }

    /// Waits until every step is done or `deadline` passes, and returns the steps still running.
    pub(crate) fn wait_until(&mut self, deadline: std::time::Instant) -> Vec<&'static str> {
        while !self.pending.is_empty() {
            let left = deadline.saturating_duration_since(std::time::Instant::now());
            match self.done.recv_timeout(left) {
                Ok(name) => self.pending.retain(|p| *p != name),
                Err(_) => break,
            }
        }
        self.pending.clone()
    }
}

/// Set when the restore gave up waiting on a step: the guardian is then not told the exit was
/// clean, so it puts back whatever that step left once Lens has gone.
static LEFT_SOMETHING: AtomicBool = AtomicBool::new(false);

/// True when the restore gave up on a step: `RunEvent::Exit` then leaves the journal as it is.
pub(crate) fn restore_left_something() -> bool {
    LEFT_SOMETHING.load(Ordering::SeqCst)
}

/// The steps that don't depend on each other, run together on threads of their own.
pub(crate) const TOGETHER_STEPS: [&str; 9] = [
    "settings saved",
    "hooks and overlays off",
    "voice",
    "the MCP server",
    "window previews",
    "Alt-drag",
    "workspace windows",
    "the tray host",
    "night light",
];
/// Then, on the quit thread: the styling revert (while the steps above run), and once they are
/// done the one swap, the taskbar and the wallpaper back to back (the mirror of the start-up "one
/// switch", DESIGN.md §9.4), then Explorer if Lens is the shell.
pub(crate) const IN_TURN_STEPS: [&str; 4] = ["window styling", "the taskbar", "the wallpaper", "Explorer"];

/// Everything Lens puts back before it exits: hooks and overlays off, windows restored, the tray
/// host gone, window styling reverted, the taskbar shown, the wallpaper host detached and, if Lens
/// is the shell, Explorer back. One list for Quit (here and in the tray menu) and for "Restart to
/// update" (win_update). Runs off the main thread: every step is a Win32 call that works from any
/// thread or a request the main thread answers, and the main thread stays free to answer.
pub(crate) fn restore_before_exit(app: &AppHandle) {
    let started = std::time::Instant::now();
    crate::app::safe_start::mark_started(); // a clean exit is never a failed start
    let hooks_app = app.clone();
    let steps: Vec<TogetherStep> = vec![
        // Settings still queued for the disk (config_store) are written before Lens goes.
        (TOGETHER_STEPS[0], Box::new(|| {
            crate::config::flush_saves(SAVES_LIMIT);
            // Lens Browser's tabs and spaces, if a change is still waiting for its write.
            crate::browser::host::flush_state();
        })),
        (TOGETHER_STEPS[1], Box::new(move || crate::app::integration::shutdown(Some(&hooks_app)))),
        (TOGETHER_STEPS[2], Box::new(crate::voice::shutdown)),
        (TOGETHER_STEPS[3], Box::new(win_mcp::stop_server)),
        (TOGETHER_STEPS[4], Box::new(win_previews::hide_previews)),
        (TOGETHER_STEPS[5], Box::new(win_altdrag::stop_alt_drag)),
        (TOGETHER_STEPS[6], Box::new(win_workspaces::restore_all_windows)),
        // Done before the taskbar: the next FindWindow("Shell_TrayWnd") must be Explorer's.
        (TOGETHER_STEPS[7], Box::new(win_tray::stop_tray_host)),
        // An updated Lens takes over with the same colours, so the screens don't flash.
        (TOGETHER_STEPS[8], Box::new(|| {
            if !crate::win_taskbar::held_for_update() {
                crate::win_night_light::shutdown();
            }
        })),
    ];
    let mut together = Together::start(steps);
    // Handing over to an updated Lens: its windows keep their styling (the new Lens applies the
    // same), so no window repaints twice across the switch. Otherwise just before the taskbar.
    if !crate::win_taskbar::held_for_update() {
        timed_step(IN_TURN_STEPS[0], win_dwm_engine::revert_dwm_theme);
    }
    let stuck = together.wait_until(started + TOGETHER_LIMIT);
    // The one swap. And nothing may hide the taskbar again (B-132).
    timed_step(IN_TURN_STEPS[1], crate::win_taskbar::restore_taskbar_for_exit);
    timed_step(IN_TURN_STEPS[2], win_wallpaper::detach_wallpaper_window);
    // If Lens is the shell: bring Explorer back.
    timed_step(IN_TURN_STEPS[3], win_shell::on_quit_restore_desktop);
    // A step above may have asked for one more save after the first wait began. Returns at once
    // when nothing is queued.
    crate::config::flush_saves(LATE_SAVES_LIMIT);
    RESTORED.store(true, Ordering::SeqCst);
    // A step that was still running may have finished while the taskbar came back.
    let stuck = if stuck.is_empty() { stuck } else { together.wait_until(std::time::Instant::now()) };
    if stuck.is_empty() {
        crate::guardian::mark_clean(); // everything is back: the guardian has nothing to do
    } else {
        // The guardian puts back what the stuck steps left, once Lens has gone.
        LEFT_SOMETHING.store(true, Ordering::SeqCst);
        let line = format!("[Lens] Putting things back on exit: gave up waiting on {}; the guardian finishes it.", stuck.join(", "));
        eprintln!("{line}");
        crate::tester::log("warn", "exit", &line);
    }
    if let Some(line) = slow_step_line("all of it", started.elapsed()) {
        eprintln!("{line}");
    }
}

/// The restore steps of an exit with little time: a crash, or the end of the Windows session.
/// They all start at once, the taskbar first, and whoever asked waits for them only so long: one
/// step stuck on another app (or on a lock the thread that crashed still holds) keeps none of the
/// others from finishing.
fn short_restore_steps() -> Vec<TogetherStep> {
    vec![
        // Its auto-hide is the one change that outlasts the session.
        (IN_TURN_STEPS[1], Box::new(|| {
            crate::icon_room::start_put_back_for_exit(); // beside it, never before it
            crate::win_taskbar::restore_taskbar_for_exit();
        })),
        (TOGETHER_STEPS[1], Box::new(crate::app::integration::panic_shutdown)),
        (TOGETHER_STEPS[6], Box::new(win_workspaces::restore_all_windows)),
        // Not taken out of the desktop first: that waits for the main thread.
        (IN_TURN_STEPS[2], Box::new(win_wallpaper::release_wallpaper_now)),
        // Other apps' windows Lens made see-through or recoloured (no messages sent: cannot hang).
        (IN_TURN_STEPS[0], Box::new(win_dwm_engine::release_tracked_now)),
        ("dimming and pinned windows", Box::new(win_focus_dim::shutdown)),
        (TOGETHER_STEPS[8], Box::new(crate::win_night_light::shutdown)),
    ]
}

/// The longest a crash waits for its restore steps before the process ends anyway. The guardian
/// sees it go and puts back whatever is left.
pub(crate) const CRASH_LIMIT: Duration = Duration::from_millis(4000);
/// The same at the end of the session: Windows ends a program that answers later than about 5 s.
pub(crate) const SESSION_END_LIMIT: Duration = Duration::from_millis(3500);

/// The panic hook: everything back, within [`CRASH_LIMIT`]. A second thread that crashes
/// meanwhile waits for the first one's restore instead of ending the process under it.
pub(crate) fn restore_for_crash() {
    static ONCE: AtomicBool = AtomicBool::new(false);
    static DONE: AtomicBool = AtomicBool::new(false);
    let deadline = std::time::Instant::now() + CRASH_LIMIT;
    if ONCE.swap(true, Ordering::SeqCst) {
        while !DONE.load(Ordering::SeqCst) && std::time::Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        return;
    }
    let mut steps = short_restore_steps();
    steps.push((TOGETHER_STEPS[2], Box::new(crate::voice::shutdown)));
    steps.push((TOGETHER_STEPS[3], Box::new(win_mcp::stop_server)));
    steps.push((IN_TURN_STEPS[3], Box::new(|| {
        win_shell::emergency_restore_explorer("Lens crashed while it was the Windows shell.")
    })));
    let stuck = Together::start(steps).wait_until(deadline);
    if !stuck.is_empty() {
        eprintln!("[Lens] Crash: gave up waiting on {}; the guardian finishes it.", stuck.join(", "));
    }
    let _ = crate::icon_room::finish_put_back_for_exit(deadline);
    DONE.store(true, Ordering::SeqCst);
}

/// Windows is signing out, shutting down or restarting (`guardian::session`), or the console of
/// a development build was closed: Lens has a few seconds, on a thread that is not the main
/// thread, and no exit path of its own will run.
pub(crate) fn restore_for_session_end(why: &str) {
    static ONCE: AtomicBool = AtomicBool::new(false);
    if ONCE.swap(true, Ordering::SeqCst) || restored_before_exit() {
        return; // Quit already put everything back
    }
    let started = std::time::Instant::now();
    crate::app::safe_start::mark_started(); // the person ending the session is not a failed start
    // With Explorer already gone there is no taskbar to take out of auto-hide: the journal then
    // stays as it is, and the sign-in restore entry repairs it at the next sign-in.
    let taskbar_there = !crate::win_taskbar::taskbar_hidden_by_lens() || win_tray::real_shell_tray_hwnd() != 0;
    let mut steps = short_restore_steps();
    // A settings change still queued for the disk (config_store): a short wait, it takes ms.
    steps.push((TOGETHER_STEPS[0], Box::new(|| {
        crate::config::flush_saves(Duration::from_millis(800));
    })));
    let deadline = started + SESSION_END_LIMIT;
    let stuck = Together::start(steps).wait_until(deadline);
    let _ = crate::icon_room::finish_put_back_for_exit(deadline);
    // `mark_clean` itself leaves the journal alone when Explorer never confirmed the taskbar.
    let taskbar_back = taskbar_there && !stuck.contains(&IN_TURN_STEPS[1]);
    if taskbar_back {
        RESTORED.store(true, Ordering::SeqCst);
        if stuck.is_empty() {
            crate::guardian::mark_clean();
        }
    }
    if !stuck.is_empty() {
        // Closing a console doesn't end the session: the guardian puts back what is left.
        LEFT_SOMETHING.store(true, Ordering::SeqCst);
        eprintln!("[Lens] {why}: gave up waiting on {}.", stuck.join(", "));
    }
    let note = if taskbar_back { "" } else { " (the taskbar is not confirmed back; the next sign-in shows it)" };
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
    fn quit_keeps_the_safety_protocol_order() {
        // docs/SAFETY_PROTOCOL.md, "Quit order": sound, then Lens's surfaces leave the screen,
        // then hooks, services and window styling, then the Windows changes (taskbar, wallpaper,
        // Explorer), and the journal is marked clean last.
        let me = include_str!("power.rs").replace("\r\n", "\n");
        let quit = &me[me.find("\nfn quit(app: &AppHandle)").unwrap()..];
        let quit = &quit[..quit.find("\n}\n").unwrap()];
        let at = |s: &str| quit.find(s).unwrap_or_else(|| panic!("{s} is in quit"));
        assert!(at("app.emit(LEAVING_EVENT") < at("crate::voice::shutdown()"));
        assert!(at("crate::voice::shutdown()") < at("std::thread::sleep(FADE)"));
        assert!(at("std::thread::sleep(FADE)") < at("hide_lens_windows(app)"));
        assert!(at("hide_lens_windows(app)") < at("restore_before_exit(app)"));
        assert!(at("restore_before_exit(app)") < at("tear_down_hidden_pages(app)"));
        let restore = &me[me.find("pub(crate) fn restore_before_exit").unwrap()..];
        let restore = &restore[..restore.find("\n}\n").unwrap()];
        let at = |s: &str| restore.find(s).unwrap_or_else(|| panic!("{s} is in restore_before_exit"));
        assert!(at("Together::start(steps)") < at("together.wait_until(started + TOGETHER_LIMIT)"));
        assert!(at("together.wait_until(started + TOGETHER_LIMIT)") < at("restore_taskbar_for_exit"));
        assert!(at("restore_taskbar_for_exit") < at("detach_wallpaper_window"));
        assert!(at("detach_wallpaper_window") < at("on_quit_restore_desktop"));
        assert!(at("on_quit_restore_desktop") < at("crate::guardian::mark_clean()"));
        // The microphone stays shut while Lens quits, and until it has taken over the desktop.
        assert!(!crate::voice::mic_allowed(false, false) && !crate::voice::mic_allowed(true, true));
        assert!(crate::voice::mic_allowed(true, false));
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
        // The restore order (changed by the smooth Quit, docs/plans/architecture-assessment.md):
        // the steps that don't depend on each other start together; the styling revert runs
        // meanwhile and stays just before the taskbar; the tray host is gone before the taskbar
        // comes back (the group is waited for first); the taskbar and the wallpaper then switch
        // back to back, the mirror of the start-up "one switch"; the journal is marked clean last.
        let list = &me[me.find("pub(crate) fn restore_before_exit").unwrap()..];
        let list = &list[..list.find("\n}").unwrap()];
        let order = [
            "integration::shutdown",
            "voice::shutdown",
            "stop_server",
            "hide_previews",
            "stop_alt_drag",
            "restore_all_windows",
            "stop_tray_host",
            "Together::start(steps)",
            "revert_dwm_theme",
            "together.wait_until(",
            "restore_taskbar_for_exit",
            "detach_wallpaper_window",
            "on_quit_restore_desktop",
            "guardian::mark_clean()",
        ];
        let at: Vec<usize> = order.iter().map(|s| list.find(s).unwrap_or_else(|| panic!("{s} is in the list"))).collect();
        assert!(at.windows(2).all(|w| w[0] < w[1]), "the restore steps run in this order");
        // Every in-turn step is timed; the together ones are timed by `Together`.
        assert_eq!(list.matches("timed_step(").count(), IN_TURN_STEPS.len());
        assert_eq!(list.matches("(TOGETHER_STEPS[").count(), TOGETHER_STEPS.len());
        // Nothing comes between the taskbar and the wallpaper.
        let swap = &list[list.find("restore_taskbar_for_exit").unwrap()..list.find("detach_wallpaper_window").unwrap()];
        assert_eq!(swap.lines().count(), 2, "the taskbar and the wallpaper switch back to back");
        // voice::shutdown left the main-thread exit path: there only when the restore didn't run.
        let voice = exit.find("voice::shutdown()").expect("Exit still stops voice when nothing else did");
        assert!(exit[..voice].contains("if !restored"));
        assert!(exit.contains("restore_left_something()"), "a restore that gave up leaves the journal to the guardian");
    }

    #[test]
    fn quit_fades_hides_then_puts_back() {
        let me = include_str!("power.rs").replace("\r\n", "\n");
        let quit = &me[me.find("\nfn quit(app: &AppHandle)").unwrap()..];
        let quit = &quit[..quit.find("\n}").unwrap()];
        let order = [
            "QUITTING.swap(true",
            "app.emit(LEAVING_EVENT",
            "sleep(FADE)",
            "hide_lens_windows(app)",
            "icon_room::start_put_back_for_exit()",
            "restore_before_exit(app)",
            "tear_down_hidden_pages(app)",
            "icon_room::finish_put_back_for_exit(",
            "app.exit(0)",
        ];
        let at: Vec<usize> = order.iter().map(|s| quit.find(s).unwrap_or_else(|| panic!("{s} is in quit"))).collect();
        assert!(at.windows(2).all(|w| w[0] < w[1]), "fade, hide, put back, tidy up, exit");
        // The pages listen for the same event.
        let leaving = include_str!("../../../src/ui/motion/leaving.ts");
        assert!(leaving.contains(&format!("\"{LEAVING_EVENT}\"")));
        // Lens is gone well inside 300 ms: the fade is the soft exit (150 ms) and a frame.
        assert!(FADE >= Duration::from_millis(150) && FADE < Duration::from_millis(200));
        // The watcher stops placing while Lens leaves.
        let watcher = include_str!("../app/watcher.rs");
        assert!(watcher.contains("crate::commands::power::quitting()"));
    }

    #[test]
    fn the_wallpaper_stays_until_the_swap() {
        let hide = labels_to_hide(["dock", "topbar", "wallpaper", "wallpaper-2560_0", "settings", "browser-1"]);
        assert_eq!(hide, vec!["dock", "topbar", "settings", "browser-1"]);
    }

    #[test]
    fn one_window_stays_until_exit() {
        assert_eq!(window_kept_for_exit(["topbar", "settings", "dock"]), Some("dock"));
        assert_eq!(window_kept_for_exit(["topbar", "settings"]), Some("settings"));
        assert_eq!(window_kept_for_exit(std::iter::empty::<&str>()), None);
    }

    #[test]
    fn steps_run_together_and_a_stuck_one_never_holds_quit() {
        let started = std::time::Instant::now();
        let steps: Vec<TogetherStep> = vec![
            ("a", Box::new(|| std::thread::sleep(Duration::from_millis(60)))),
            ("b", Box::new(|| std::thread::sleep(Duration::from_millis(60)))),
            ("c", Box::new(|| std::thread::sleep(Duration::from_millis(60)))),
        ];
        let mut t = Together::start(steps);
        assert!(t.wait_until(started + Duration::from_secs(5)).is_empty());
        assert!(started.elapsed() < Duration::from_millis(170), "together, not one after another");

        let started = std::time::Instant::now();
        let steps: Vec<TogetherStep> = vec![
            ("quick", Box::new(|| {})),
            ("stuck", Box::new(|| std::thread::sleep(Duration::from_millis(150)))),
        ];
        let mut t = Together::start(steps);
        assert_eq!(t.wait_until(started + Duration::from_millis(30)), vec!["stuck"]);
        assert!(started.elapsed() < Duration::from_millis(120), "bounded by the limit");
        // Asked again later, the step that finished in the meantime counts as done.
        assert!(t.wait_until(std::time::Instant::now() + Duration::from_secs(5)).is_empty());
    }

    #[test]
    fn a_step_that_panics_holds_up_nothing() {
        let steps: Vec<TogetherStep> = vec![
            ("breaks", Box::new(|| panic!("boom"))),
            ("fine", Box::new(|| {})),
        ];
        let started = std::time::Instant::now();
        assert!(Together::start(steps).wait_until(started + Duration::from_secs(5)).is_empty());
        assert!(started.elapsed() < Duration::from_secs(4));
    }

    #[test]
    fn a_crash_and_a_sign_out_have_a_time_limit() {
        // The taskbar starts first, everything runs together, and Windows' own 5 s are never used up.
        let names: Vec<&str> = short_restore_steps().iter().map(|(n, _)| *n).collect();
        assert_eq!(names[0], "the taskbar");
        for step in ["the wallpaper", "window styling", "workspace windows", "hooks and overlays off"] {
            assert!(names.contains(&step), "{step}");
        }
        // The wallpaper's windows belong to the main thread, which may be the one that crashed.
        let me = include_str!("power.rs").replace("\r\n", "\n");
        let steps = &me[me.find("fn short_restore_steps").unwrap()..];
        assert!(steps[..steps.find("\n}\n").unwrap()].contains("win_wallpaper::release_wallpaper_now"));
        let wp = include_str!("../win_wallpaper.rs").replace("\r\n", "\n");
        let now = &wp[wp.find("pub fn release_wallpaper_now").unwrap()..];
        assert!(!now[..now.find("\n}\n").unwrap()].contains("unparent"));
        assert!(SESSION_END_LIMIT < Duration::from_millis(4500) && CRASH_LIMIT <= Duration::from_secs(4));
        let lib = include_str!("../lib.rs").replace("\r\n", "\n");
        let hook = &lib[lib.find("std::panic::set_hook").unwrap()..];
        let hook = &hook[..hook.find("std::process::abort()").unwrap()];
        assert!(hook.contains("restore_for_crash()"));
        assert!(!hook.contains("detach_wallpaper_window"), "no step runs outside the limit");
        for f in ["fn restore_for_crash", "fn restore_for_session_end"] {
            let body = &me[me.find(f).unwrap()..];
            let body = &body[..body.find("\n}\n").unwrap()];
            assert!(body.contains("short_restore_steps()") && body.contains(".wait_until(deadline)"), "{f}");
        }
    }

    #[test]
    fn every_restore_step_is_in_the_plan_once() {
        let mut all: Vec<&str> = TOGETHER_STEPS.iter().chain(IN_TURN_STEPS.iter()).copied().collect();
        let n = all.len();
        all.sort_unstable();
        all.dedup();
        assert_eq!(all.len(), n);
        assert_eq!(IN_TURN_STEPS, ["window styling", "the taskbar", "the wallpaper", "Explorer"]);
        assert!(TOGETHER_STEPS.contains(&"the tray host") && TOGETHER_STEPS.contains(&"voice"));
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
