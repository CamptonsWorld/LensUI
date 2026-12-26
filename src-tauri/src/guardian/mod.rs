//! The guardian: a tiny separate process that hands Windows back the moment Lens ends, however
//! it ends (docs/FAILSAFE.md §11).
//!
//! Lens's own exit paths (Quit, the panic hook, closing the console) already put everything back,
//! but a process that is killed (Task Manager, `taskkill /F`), crashes in native code, overflows
//! its stack or loses its session runs none of them, and the person was left with no taskbar,
//! see-through windows and apps stuck on top. So:
//!
//! 1. **Journal.** Lens keeps `lens-<pid>.json` in `%LOCALAPPDATA%\LensUI\guardian` up to date
//!    (within a second, and at once when the taskbar is hidden or shown): what it has changed
//!    outside itself right now (`journal.rs`).
//! 2. **Guardian.** At start-up Lens starts `lens-guardian-….exe --lens-guardian <pid>`, a copy
//!    of its own exe that never opens a window or loads a web view. It is started through a
//!    short-lived launcher, so it is not Lens's child: "End process tree" and `taskkill /T` leave
//!    it running. It waits on the Lens process. When Lens ends without saying it put things back,
//!    the guardian reads the journal and restores the taskbar, the desktop icons, every window
//!    Lens made see-through, recoloured, pinned on top or minimised, the wallpaper and the tray
//!    icons, then exits. If the guardian itself is killed, Lens starts a new one.
//! 3. **Hangs.** While Lens is alive, the guardian pings Lens's UI thread every second or two.
//!    After 6 s without an answer it brings the taskbar and desktop icons back (Lens hides them
//!    again when it recovers); after 20 s it asks once whether to close Lens.
//! 4. **Next sign-in.** While the taskbar is hidden, Lens keeps a per-user RunOnce entry
//!    (`--restore-windows`, run from the guardian's copy of the exe). A clean exit removes it. If the PC lost power or
//!    the session ended with Lens and its guardian gone, the entry runs once at the next sign-in
//!    and takes the taskbar out of auto-hide. Every Lens start does the same sweep first.
//! 5. **Updates.** The instant-swap update marks the journal as a handover to the new Lens's
//!    process: the old guardian then leaves the taskbar hidden for as long as the new Lens runs.
//!    The guardian runs from its own copy of the exe, so the installer and the source-folder
//!    update can always replace `lens-ui.exe`.
//!
//! 6. **Sign-out, shut down, restart.** Windows ends Lens without running its exit paths, so a
//!    hidden window listens for the end of the session and puts things back first
//!    (`session.rs`).
//!
//! Nothing here touches Shell, Winlogon, ProfileList or any sign-in setting. The only registry
//! value is the RunOnce entry above (change registry row `crash-guardian`).

pub mod autohide;
pub mod exits;
pub mod handback;
pub mod journal;
pub mod relaunch;
pub mod session;
#[cfg(windows)]
pub mod win;

use journal::{Journal, LensState};
use std::path::PathBuf;

/// `lens-guardian.exe --lens-guardian <pid> <created>`: be the guardian of that Lens.
pub const GUARDIAN_FLAG: &str = "--lens-guardian";
/// `--lens-guardian-launch <pid> <created>`: start the guardian detached and exit with its pid.
pub const LAUNCH_FLAG: &str = "--lens-guardian-launch";
/// `--lens-guardian-end <pid>`: keep a snapshot of that Lens, then end it ([`end_from_outside`]).
const END_FLAG: &str = "--lens-guardian-end";
/// Where the guardian's copy of the exe `current` lives, and the size it must have.
#[cfg_attr(not(windows), allow(dead_code))]
fn guardian_copy_path(current: &std::path::Path) -> Option<(PathBuf, u64)> {
    let meta = std::fs::metadata(current).ok()?;
    let modified = meta.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    Some((guardian_dir().join(journal::guardian_exe_name(meta.len(), modified)), meta.len()))
}

/// The copy is there and whole.
#[cfg_attr(not(windows), allow(dead_code))]
fn copy_ready(target: &std::path::Path, len: u64) -> bool {
    std::fs::metadata(target).map(|m| m.len() == len).unwrap_or(false)
}

/// The guardian's copy of this exe, when it has been made.
#[cfg_attr(not(windows), allow(dead_code))]
fn guardian_copy() -> Option<PathBuf> {
    let current = std::env::current_exe().ok()?;
    let (target, len) = guardian_copy_path(&current)?;
    copy_ready(&target, len).then_some(target)
}

/// The sign-in restore command line for `exe`.
#[cfg_attr(not(windows), allow(dead_code))]
fn signin_command_for(exe: &std::path::Path) -> String {
    format!("\"{}\" {}", exe.display(), RESTORE_FLAG)
}

/// `lens-ui.exe --restore-windows`: put back what a Lens that is gone left behind, then exit.
pub const RESTORE_FLAG: &str = "--restore-windows";
/// Set to 1 to start Lens without a guardian (debugging only).
pub const NO_GUARDIAN_ENV: &str = "LENS_NO_GUARDIAN";

/// `%LOCALAPPDATA%\LensUI\guardian`: journals and the guardian's copy of the exe. Local, not
/// roaming: window handles and process ids mean nothing on another PC.
pub fn guardian_dir() -> PathBuf {
    #[cfg(test)]
    {
        std::env::temp_dir().join(format!("lensui-test-{}", std::process::id())).join("guardian")
    }
    #[cfg(not(test))]
    {
        let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
        base.join("LensUI").join("guardian")
    }
}

fn journal_path(pid: u32) -> PathBuf {
    guardian_dir().join(journal::file_name(pid))
}

fn hang_marker_path(pid: u32) -> PathBuf {
    guardian_dir().join(journal::hang_marker_name(pid))
}

pub fn read_journal(pid: u32) -> Option<Journal> {
    journal::parse(&std::fs::read_to_string(journal_path(pid)).ok()?)
}

/// Every readable journal in the folder.
pub fn read_all() -> Vec<Journal> {
    let Ok(rd) = std::fs::read_dir(guardian_dir()) else { return Vec::new() };
    rd.flatten()
        .filter_map(|e| journal::pid_from_file_name(&e.file_name().to_string_lossy()))
        .filter_map(read_journal)
        .collect()
}

/// Written whole and renamed into place, so the guardian never reads half a file.
pub fn write_journal(j: &Journal) -> std::io::Result<()> {
    let dir = guardian_dir();
    std::fs::create_dir_all(&dir)?;
    let tmp = dir.join(format!("{}.tmp", journal::file_name(j.pid)));
    std::fs::write(&tmp, serde_json::to_vec(j).unwrap_or_default())?;
    std::fs::rename(&tmp, journal_path(j.pid))
}

/// Runs `write` up to `tries` times, `pause` apart, until it succeeds. A journal write can lose
/// to the guardian reading the file or to a virus scanner holding it for a moment.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn write_with_retries<E>(tries: u32, pause: std::time::Duration, mut write: impl FnMut() -> Result<(), E>) -> Result<(), E> {
    let mut last = write();
    for _ in 1..tries {
        if last.is_ok() {
            break;
        }
        std::thread::sleep(pause);
        last = write();
    }
    last
}

pub fn remove_journal(pid: u32) {
    let _ = std::fs::remove_file(journal_path(pid));
    let _ = std::fs::remove_file(hang_marker_path(pid));
}

const LOG_MAX_BYTES: u64 = 256 * 1024;

/// One line in `%APPDATA%\LensUI\logs\guardian.log` (kept under 256 KB, one older file kept).
pub fn log(line: &str) {
    use std::io::Write;
    let dir = crate::config::config_dir().join("logs");
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("guardian.log");
    if std::fs::metadata(&path).map(|m| m.len() > LOG_MAX_BYTES).unwrap_or(false) {
        let _ = std::fs::rename(&path, dir.join("guardian.old.log"));
    }
    let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "{secs} [{}] {line}", std::process::id());
    }
}

// ================================================================================ Lens's side

#[cfg(windows)]
mod live {
    use super::journal::{self, Journal, LensState};
    use super::*;
    use std::sync::{Condvar, Mutex, OnceLock};
    use std::time::{Duration, Instant};

    pub(super) struct Live {
        pub journal: Journal,
        /// Flags taken over from the Lens this one replaced in an update swap, until this Lens
        /// has hidden the taskbar itself (or a minute has passed).
        pub inherited: Option<Journal>,
        pub started: Instant,
        pub signin_entry: bool,
        pub written: bool,
        /// When the sign-in entry was last checked for in the registry.
        pub checked: Instant,
    }

    /// How often the sign-in entry is checked for.
    pub(super) const ENTRY_CHECK: Duration = Duration::from_secs(15);

    pub(super) fn live() -> &'static (Mutex<Option<Live>>, Condvar) {
        static L: OnceLock<(Mutex<Option<Live>>, Condvar)> = OnceLock::new();
        L.get_or_init(|| (Mutex::new(None), Condvar::new()))
    }

    /// What Lens has changed outside itself right now, read from the modules that change it.
    fn snapshot(l: &Live) -> Journal {
        let mut j = l.journal.clone();
        j.taskbar_hidden = crate::win_taskbar::taskbar_hidden_by_lens();
        j.taskbar_autohide = crate::win_taskbar::user_autohide();
        j.desktop_icons_hidden = crate::win_taskbar::is_desktop_icons_hidden();
        let (layered, styled) = crate::win_dwm_engine::tracked_windows();
        j.layered = journal::tidy(layered);
        j.styled = journal::tidy(styled);
        j.pinned = journal::tidy(crate::win_focus_dim::pinned_hwnds());
        j.minimized = journal::tidy(crate::win_workspaces::lens_minimized_windows());
        // Windows that have closed since are dropped: the lists hold only what still exists.
        j.keep_windows(&win::is_window);
        j.wallpaper_attached = crate::win_wallpaper::is_attached();
        j.tray_host = crate::win_tray::tray_host_hwnd() != 0;
        j.night_light = crate::win_night_light::is_warm();
        j.safe_mode = crate::failsafe::features::safe_mode();
        if let Some(prev) = &l.inherited {
            j.inherit_from(prev);
        }
        j
    }

    /// The RunOnce entry exists only in release builds and while Lens has changed anything
    /// outside itself (journal::needs_signin_entry).
    fn want_signin_entry(j: &Journal) -> bool {
        journal::needs_signin_entry(j, super::autohide::lens_turned_on(), cfg!(not(debug_assertions)))
    }

    /// Runs the guardian's copy of the exe when there is one: it lives in Lens's data folder, so
    /// it is still there at the next sign-in when the folder Lens was started from (a download,
    /// a build folder, a USB stick) is gone (docs/SAFETY_STANDARDS.md S4). It is the same exe and
    /// handles `--restore-windows` the same way.
    fn signin_command() -> Option<String> {
        let exe = super::guardian_copy().or_else(|| std::env::current_exe().ok())?;
        Some(super::signin_command_for(&exe))
    }

    pub(super) fn sync_signin_entry(l: &mut Live) {
        let want = want_signin_entry(&l.journal);
        if want == l.signin_entry {
            return;
        }
        let r = if want {
            match signin_command() {
                Some(c) => win::set_restore_at_signin(Some(&c)),
                None => Err("could not find this Lens's own exe".to_string()),
            }
        } else {
            win::set_restore_at_signin(None)
        };
        match r {
            Ok(()) => {
                l.signin_entry = want;
                log(if want { "sign-in restore entry set" } else { "sign-in restore entry removed (nothing left to put back)" });
            }
            Err(e) => {
                log(&format!("sign-in restore entry: {e}"));
                l.signin_entry = want; // do not retry every second
            }
        }
    }

    /// Keeps the journal current: at most once a second, at once after `poke`.
    pub(super) fn journal_thread() {
        let (lock, wake) = live();
        let mut guard = lock.lock().unwrap_or_else(|e| e.into_inner());
        loop {
            let Some(l) = guard.as_mut() else { return };
            if l.journal.state == LensState::Clean {
                return;
            }
            if l.inherited.is_some() && (crate::win_taskbar::taskbar_hidden_by_lens() || l.started.elapsed() > Duration::from_secs(60)) {
                l.inherited = None;
            }
            // The entry is checked now and then: something outside Lens may have removed it
            // (CAMPTOP, 2026-12-10: missing while the taskbar was hidden). Written again if so.
            if l.signin_entry && l.checked.elapsed() > ENTRY_CHECK {
                l.checked = Instant::now();
                if !win::restore_at_signin_present() {
                    log("the sign-in restore entry was gone; writing it again");
                    l.signin_entry = false;
                    sync_signin_entry(l);
                }
            }
            let snap = snapshot(l);
            if !l.written || !snap.same_changes(&l.journal) {
                l.journal = snap;
                l.written = write_journal(&l.journal).is_ok();
                sync_signin_entry(l);
            }
            guard = wake.wait_timeout(guard, Duration::from_millis(1000)).map(|(g, _)| g).unwrap_or_else(|e| e.into_inner().0);
        }
    }

    /// Whether this Lens is done with its guardian (it exited cleanly or handed over).
    pub(super) fn stopping() -> bool {
        crate::win_taskbar::exiting()
            || live().0.lock().map(|g| g.as_ref().map(|l| l.journal.state != LensState::Running).unwrap_or(true)).unwrap_or(true)
    }
}

#[cfg(windows)]
mod keeper {
    use super::*;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    /// Starts `exe args` hidden, out of Lens's job when the job allows it, with no inherited
    /// standard handles.
    pub(super) fn spawn_hidden(exe: &std::path::Path, args: &[String]) -> std::io::Result<std::process::Child> {
        let base = CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP;
        let run = |flags: u32| {
            Command::new(exe).args(args).creation_flags(flags).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()
        };
        // A job that does not allow breakaway refuses the flag: start inside it instead.
        run(base | CREATE_BREAKAWAY_FROM_JOB).or_else(|_| run(base))
    }

    /// How the launcher got the guardian going.
    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub(super) enum Started {
        /// Out of Lens's job (or Lens is in none).
        BrokeAway,
        /// Lens's job forbids leaving it (`cargo run`, `tauri dev`, some launchers), so Explorer
        /// started it: the guardian then belongs to Explorer's job, not Lens's.
        ThroughExplorer,
        /// Inside Lens's job: it ends if that job is closed.
        InsideJob,
    }

    /// Starts the guardian so that whatever ends Lens does not end it too. A job that kills
    /// everything in it when it closes (cargo's, for one) would otherwise take the guardian with
    /// Lens, and nothing would put Windows back.
    pub(super) fn start_guardian(exe: &std::path::Path, args: &[String]) -> std::io::Result<(u32, Started)> {
        let base = CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP;
        let run = |flags: u32| {
            Command::new(exe).args(args).creation_flags(flags).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn()
        };
        if let Ok(c) = run(base | CREATE_BREAKAWAY_FROM_JOB) {
            return Ok((c.id(), Started::BrokeAway));
        }
        if let Some(pid) = spawn_under_shell(exe, args) {
            return Ok((pid, Started::ThroughExplorer));
        }
        run(base).map(|c| (c.id(), Started::InsideJob))
    }

    /// Starts `exe args` with Explorer as its parent process, so it takes Explorer's job instead
    /// of this one (PROC_THREAD_ATTRIBUTE_PARENT_PROCESS). None if there is no Explorer or Windows
    /// refuses.
    fn spawn_under_shell(exe: &std::path::Path, args: &[String]) -> Option<u32> {
        use windows::core::{PCWSTR, PWSTR};
        use windows::Win32::Foundation::{CloseHandle, HANDLE};
        use windows::Win32::System::Threading::{
            CreateProcessW, DeleteProcThreadAttributeList, InitializeProcThreadAttributeList, OpenProcess,
            UpdateProcThreadAttribute, EXTENDED_STARTUPINFO_PRESENT, LPPROC_THREAD_ATTRIBUTE_LIST, PROCESS_CREATE_PROCESS,
            PROCESS_CREATION_FLAGS, PROCESS_INFORMATION, STARTUPINFOEXW,
        };
        use windows::Win32::UI::WindowsAndMessaging::{GetShellWindow, GetWindowThreadProcessId};
        const PARENT_PROCESS: usize = 0x0002_0000;

        let mut shell_pid = 0u32;
        // SAFETY: plain Win32 calls on values this function owns; every handle is closed and the
        // attribute list freed before returning.
        unsafe {
            let shell = GetShellWindow();
            if shell.0.is_null() {
                return None;
            }
            GetWindowThreadProcessId(shell, Some(&mut shell_pid));
            if shell_pid == 0 {
                return None;
            }
            let parent: HANDLE = OpenProcess(PROCESS_CREATE_PROCESS, false, shell_pid).ok()?;
            let mut size = 0usize;
            let _ = InitializeProcThreadAttributeList(LPPROC_THREAD_ATTRIBUTE_LIST(std::ptr::null_mut()), 1, 0, &mut size);
            let mut buf = vec![0u8; size.max(64)];
            let list = LPPROC_THREAD_ATTRIBUTE_LIST(buf.as_mut_ptr().cast());
            let mut pid = None;
            if InitializeProcThreadAttributeList(list, 1, 0, &mut size).is_ok() {
                let parent_value = parent;
                if UpdateProcThreadAttribute(
                    list,
                    0,
                    PARENT_PROCESS,
                    Some(&parent_value as *const HANDLE as *const std::ffi::c_void),
                    std::mem::size_of::<HANDLE>(),
                    None,
                    None,
                )
                .is_ok()
                {
                    let mut si = STARTUPINFOEXW::default();
                    si.StartupInfo.cb = std::mem::size_of::<STARTUPINFOEXW>() as u32;
                    si.lpAttributeList = list;
                    let mut line: Vec<u16> = command_line(exe, args).encode_utf16().chain(std::iter::once(0)).collect();
                    let app: Vec<u16> = exe.as_os_str().to_string_lossy().encode_utf16().chain(std::iter::once(0)).collect();
                    let mut pi = PROCESS_INFORMATION::default();
                    let flags = PROCESS_CREATION_FLAGS(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP) | EXTENDED_STARTUPINFO_PRESENT;
                    if CreateProcessW(
                        PCWSTR(app.as_ptr()),
                        PWSTR(line.as_mut_ptr()),
                        None,
                        None,
                        false,
                        flags,
                        None,
                        PCWSTR::null(),
                        &si.StartupInfo,
                        &mut pi,
                    )
                    .is_ok()
                    {
                        pid = Some(pi.dwProcessId);
                        let _ = CloseHandle(pi.hThread);
                        let _ = CloseHandle(pi.hProcess);
                    }
                }
                DeleteProcThreadAttributeList(list);
            }
            let _ = CloseHandle(parent);
            pid
        }
    }

    /// `"exe" arg arg`: the guardian's arguments are flags and numbers, never with spaces.
    pub(super) fn command_line(exe: &std::path::Path, args: &[String]) -> String {
        let mut s = format!("\"{}\"", exe.display());
        for a in args {
            s.push(' ');
            s.push_str(a);
        }
        s
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn the_guardian_command_line_quotes_the_exe() {
            let exe = std::path::Path::new(r"C:\Program Files\Lens UI\lens-guardian.exe");
            assert_eq!(
                command_line(exe, &["--lens-guardian".into(), "12".into(), "34".into()]),
                r#""C:\Program Files\Lens UI\lens-guardian.exe" --lens-guardian 12 34"#
            );
        }

        #[test]
        fn explorer_can_start_a_program_for_lens() {
            use windows::Win32::UI::WindowsAndMessaging::GetShellWindow;
            // SAFETY: a read-only Win32 call.
            if unsafe { GetShellWindow() }.0.is_null() {
                return; // no Explorer (CI service session)
            }
            let cmd = std::path::PathBuf::from(std::env::var("ComSpec").unwrap_or_else(|_| r"C:\Windows\System32\cmd.exe".into()));
            let pid = spawn_under_shell(&cmd, &["/c".into(), "exit".into()]);
            assert!(pid.is_some_and(|p| p > 0));
        }

        #[test]
        fn the_launcher_tries_to_leave_the_job_before_staying_in_it() {
            let src = include_str!("mod.rs");
            let body = &src[src.find("fn start_guardian").unwrap()..src.find("fn spawn_under_shell").unwrap()];
            let away = body.find("CREATE_BREAKAWAY_FROM_JOB").unwrap();
            let shell = body.find("spawn_under_shell(").unwrap();
            let inside = body.find("run(base).map").unwrap();
            assert!(away < shell && shell < inside);
            assert!(src.contains("keeper::start_guardian(&exe, &[GUARDIAN_FLAG.into()"));
        }
    }

    /// The exe the guardian runs from: a copy of this one in the guardian folder (made once per
    /// build), or this exe itself if the copy cannot be made.
    fn guardian_exe() -> PathBuf {
        let Ok(current) = std::env::current_exe() else { return PathBuf::from("lens-ui.exe") };
        let Some((target, len)) = guardian_copy_path(&current) else { return current };
        let dir = guardian_dir();
        let name = target.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
        if !copy_ready(&target, len) {
            let tmp = dir.join(format!("{name}.{}.tmp", std::process::id()));
            let copied = std::fs::create_dir_all(&dir).is_ok() && std::fs::copy(&current, &tmp).is_ok() && std::fs::rename(&tmp, &target).is_ok();
            if !copied {
                let _ = std::fs::remove_file(&tmp);
                log("could not copy the guardian exe; running it from the Lens exe");
                return current;
            }
        }
        // Older copies (a guardian still running from one keeps it; it goes next time).
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                if n != name && (journal::is_guardian_exe_name(&n) || (n.starts_with("lens-guardian-") && n.ends_with(".tmp"))) {
                    let _ = std::fs::remove_file(e.path());
                }
            }
        }
        target
    }

    /// Starts the guardian through the launcher, so it is not Lens's child. Returns its pid.
    fn launch(exe: &std::path::Path, pid: u32, created: u64) -> Option<u32> {
        let mut child = spawn_hidden(exe, &[LAUNCH_FLAG.into(), pid.to_string(), created.to_string()]).ok()?;
        let status = child.wait().ok()?;
        status.code().filter(|c| *c > 0).map(|c| c as u32)
    }

    /// Starts the guardian and starts it again whenever it ends, for as long as Lens runs. It
    /// never gives up: a guardian that keeps ending is started again 2 s, 5 s, 15 s and then
    /// every 60 s later (journal::keeper_backoff), and each end is logged with its exit code.
    pub(super) fn run(pid: u32, created: u64) {
        let copy = guardian_exe();
        let mut exe = copy.clone();
        let mut failures = 0u32;
        while !live::stopping() {
            if failures >= 2 && exe == copy {
                // Antivirus can block a fresh copy of an unsigned exe: after two failed starts in
                // a row, run the guardian from the Lens exe itself.
                if let Ok(current) = std::env::current_exe() {
                    log("the guardian copy keeps failing; running it from the Lens exe");
                    exe = current;
                }
            } else if !exe.exists() {
                // The copy was removed (an antivirus, a clean-up): make it again.
                log("the guardian exe copy is gone; making it again");
                exe = guardian_exe();
            }
            let Some(gpid) = launch(&exe, pid, created) else {
                let wait = journal::keeper_backoff(failures);
                failures += 1;
                log(&format!("could not start the guardian; trying again in {} s", wait.as_secs()));
                std::thread::sleep(wait);
                continue;
            };
            eprintln!("[Lens] Guardian {gpid} is watching this Lens.");
            let Some(watched) = win::Watched::open(gpid, 0) else {
                // Gone already, or Windows won't let Lens watch it: never a tight loop of starts.
                let wait = journal::keeper_backoff(failures);
                failures += 1;
                log(&format!("guardian {gpid} ended at once or can't be watched; starting another in {} s", wait.as_secs()));
                std::thread::sleep(wait);
                continue;
            };
            let up = std::time::Instant::now();
            super::WATCHING.store(true, std::sync::atomic::Ordering::SeqCst);
            while !watched.ended_within(1000) {
                if live::stopping() {
                    return;
                }
            }
            super::WATCHING.store(false, std::sync::atomic::Ordering::SeqCst);
            if live::stopping() {
                return;
            }
            let code = watched.exit_code().unwrap_or(0);
            // One that ran a while before it ended starts the backoff over.
            if up.elapsed() > std::time::Duration::from_secs(300) {
                failures = 0;
            }
            let wait = journal::keeper_backoff(failures);
            failures += 1;
            log(&format!(
                "guardian {gpid} ended while Lens runs ({}); starting another in {} s",
                exits::describe(code),
                wait.as_secs()
            ));
            std::thread::sleep(wait);
        }
    }
}

/// Whether a guardian is confirmed watching this Lens. The taskbar is hidden only while it is
/// (win_taskbar::set_native_taskbar_hidden). With `LENS_NO_GUARDIAN=1` (a deliberate developer
/// choice) this is always true; off Windows there is no taskbar to hide.
static WATCHING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static NO_GUARDIAN_CHOSEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

pub fn watching() -> bool {
    use std::sync::atomic::Ordering;
    !cfg!(windows) || WATCHING.load(Ordering::SeqCst) || NO_GUARDIAN_CHOSEN.load(Ordering::SeqCst)
}

/// Logs (once a run) that a taskbar hide waited for the guardian.
pub fn note_hide_refused() {
    static TOLD: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    if !TOLD.swap(true, std::sync::atomic::Ordering::SeqCst) {
        log("taskbar kept: no guardian is watching yet");
    }
}

/// Called early in `run()`, after the sign-in gate and before anything is hidden: puts back what
/// a Lens that is gone left behind, starts this Lens's journal and its guardian.
pub fn start() {
    #[cfg(windows)]
    {
        use std::time::Instant;
        let pid = std::process::id();
        let created = win::current_process_created();
        let swept = sweep(pid);
        if swept > 0 {
            eprintln!("[Lens] Put back what {swept} earlier Lens run(s) left behind.");
        }
        let mut j = Journal::new(pid, created, win::current_thread_id());
        let inherited = std::env::var(crate::source_update::SWAP_FROM_PID_ENV).ok().and_then(|p| p.parse::<u32>().ok()).and_then(read_journal);
        if let Some(prev) = &inherited {
            j.inherit_from(prev);
            // The taskbar is handed over hidden: what the person had is only in the journal.
            if prev.taskbar_autohide {
                crate::win_taskbar::note_user_autohide(true);
            }
        }
        let l = live::Live { journal: j, inherited, started: Instant::now(), signin_entry: false, written: false, checked: Instant::now() };
        *live::live().0.lock().unwrap_or_else(|e| e.into_inner()) = Some(l);
        std::thread::Builder::new().name("lens-journal".into()).spawn(live::journal_thread).ok();
        // Sign-out, shut down and restart run none of Lens's exit paths: listen for them.
        session::watch(crate::commands::power::session_ended);
        if std::env::var(NO_GUARDIAN_ENV).map(|v| v == "1").unwrap_or(false) {
            NO_GUARDIAN_CHOSEN.store(true, std::sync::atomic::Ordering::SeqCst);
            eprintln!("[Lens] {NO_GUARDIAN_ENV}=1: no guardian this run.");
            return;
        }
        std::thread::Builder::new().name("lens-guardian-keeper".into()).spawn(move || keeper::run(pid, created)).ok();
    }
}

/// Something worth journaling changed (the taskbar or the desktop icons): write it now.
pub fn poke() {
    #[cfg(windows)]
    live::live().1.notify_all();
}

fn set_state(state: LensState, handover_to: Option<u32>) {
    #[cfg(windows)]
    {
        let mut g = live::live().0.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(l) = g.as_mut() {
            l.journal.state = state;
            l.journal.handover_to = handover_to;
            // The journal thread stops once the state is Clean, so this write is the only one
            // that tells the guardian: a write that fails once is tried again, and one that
            // keeps failing is in the log (the guardian then puts things back a second time).
            let wrote = write_with_retries(5, std::time::Duration::from_millis(20), || write_journal(&l.journal));
            l.written = wrote.is_ok();
            if let Err(e) = wrote {
                log(&format!("could not write the journal as {state:?}: {e}"));
            }
            live::sync_signin_entry(l);
        }
        drop(g);
        poke();
    }
    #[cfg(not(windows))]
    let _ = (state, handover_to);
}

/// Lens put everything back itself (Quit, Restart to update): the guardian has nothing to do,
/// and the sign-in entry goes. Ignored while an update swap holds the taskbar for the new Lens.
pub fn mark_clean() {
    if crate::win_taskbar::held_for_update() {
        return;
    }
    if crate::win_taskbar::taskbar_hidden_by_lens() {
        // Explorer was not answering when Lens asked for the taskbar back (win_taskbar.rs): the
        // guardian and the sign-in entry finish it, so the journal must not say all is back.
        log("the taskbar is not confirmed back; left to the guardian");
        return;
    }
    set_state(LensState::Clean, None);
}

/// Swapping into the updated Lens `pid`: the guardian leaves the taskbar hidden while it runs.
pub fn handover_to(pid: u32) {
    set_state(LensState::Handover, Some(pid));
}

/// The swap failed: this Lens is in charge again.
pub fn cancel_handover() {
    set_state(LensState::Running, None);
}

/// "Remove all Lens changes": the sign-in restore entry goes (the taskbar is shown by then).
pub fn remove_signin_entry() -> Result<String, String> {
    #[cfg(windows)]
    {
        if let Some(l) = live::live().0.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
            l.signin_entry = false;
        }
        win::set_restore_at_signin(None)?;
    }
    Ok("No restore entry at sign-in.".to_string())
}

/// True while the guardian has brought the taskbar back because Lens stopped responding: Lens's
/// watcher must not hide it again until the guardian takes the marker away.
pub fn hang_restore_active() -> bool {
    hang_marker_path(std::process::id()).exists()
}

/// The guardian's sweep runs for the Lens it watches: while that Lens is running, its taskbar
/// and auto-hide are its own.
#[cfg(windows)]
fn own_lens_hides_taskbar(own_pid: u32) -> bool {
    own_pid != std::process::id() && win::alive(own_pid, 0)
}

/// Puts back what every Lens that is gone (and whose guardian is gone too) left behind.
/// Returns how many it handled. `own_pid` is skipped.
#[cfg(windows)]
pub fn sweep(own_pid: u32) -> usize {
    let all = read_all();
    let alive = |p: u32, c: u64| win::alive(p, c);
    let mut n = 0;
    for j in journal::leftovers(&all, own_pid, &alive) {
        let handover_alive = j.handover_to.is_some_and(|p| win::alive(p, 0));
        let other = journal::live_lens_hides_taskbar(&all, j.pid, &alive);
        if let journal::OnExit::Restore(plan) = journal::on_exit(Some(j), handover_alive, other) {
            win::apply(&plan, 0);
            log(&format!("Lens {} was gone without its guardian; put back: {}", j.pid, plan.summary()));
        }
        remove_journal(j.pid);
        n += 1;
    }
    // Lens's auto-hide left on with no Lens running to own it: off, and the taskbar on screen.
    if autohide::lens_turned_on() && !journal::live_lens_hides_taskbar(&read_all(), own_pid, &alive) && !own_lens_hides_taskbar(own_pid) {
        win::ensure_taskbar(0);
        log("Lens's taskbar auto-hide was still on with no Lens running; turned it off");
    }
    // Stray temporary files and markers of processes that are gone.
    if let Ok(rd) = std::fs::read_dir(guardian_dir()) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let stray_pid = name.strip_prefix("hung-").and_then(|p| p.parse::<u32>().ok()).or_else(|| {
                name.strip_suffix(".json.tmp").and_then(|s| s.strip_prefix("lens-")).and_then(|p| p.parse::<u32>().ok())
            });
            if stray_pid.is_some_and(|p| p != own_pid && !win::alive(p, 0)) {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
    n
}

/// The running Lens of this session whose windows have stopped answering, if there is one.
pub fn frozen_lens() -> Option<u32> {
    #[cfg(windows)]
    {
        let own = std::process::id();
        return read_all()
            .into_iter()
            .filter(|j| j.pid != own && j.state == LensState::Running && win::alive(j.pid, j.created))
            .find(|j| win::lens_not_responding(j.pid, j.main_thread))
            .map(|j| j.pid);
    }
    #[cfg(not(windows))]
    None
}

/// Closes a frozen Lens the person agreed to close, after keeping a snapshot of it. Its guardian puts
/// back what it had changed.
pub fn end_lens(pid: u32) {
    if let Some(name) = exits::write_minidump(pid) {
        log(&format!("kept a snapshot of the frozen Lens: crashes\\{name}"));
    }
    #[cfg(windows)]
    win::terminate(pid);
}

/// Has another process keep a snapshot of this Lens and end it. Returns only if that didn't work.
pub fn end_from_outside() {
    let Ok(exe) = std::env::current_exe() else { return };
    let mut cmd = std::process::Command::new(exe);
    cmd.args([END_FLAG, &std::process::id().to_string()])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    if let Ok(mut child) = cmd.spawn() {
        let _ = child.wait();
    }
}

/// Ends this process at once, whatever its threads are doing: a normal exit can wait for ever on a
/// lock a stuck thread holds. The guardian puts back what is left.
pub fn end_self() -> ! {
    #[cfg(windows)]
    win::terminate(std::process::id());
    std::process::exit(3)
}

// ============================================================================ the guardian side

/// Checked first thing in `run()`: the guardian, its launcher and the sign-in restore are this
/// same exe with a flag, and exit here without starting any of Lens.
pub fn early_exit_code() -> Option<i32> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let flag = args.first()?.as_str();
    let num = |i: usize| args.get(i).and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
    match flag {
        GUARDIAN_FLAG => Some(run_guardian(num(1) as u32, num(2))),
        LAUNCH_FLAG => Some(run_launcher(num(1) as u32, num(2))),
        END_FLAG => {
            // Only ever another process of this same program.
            let name = |p: PathBuf| p.file_name().map(|n| n.to_string_lossy().to_lowercase());
            let pid = num(1) as u32;
            let me = std::env::current_exe().ok().and_then(name);
            if me.is_some() && relaunch::exe_of(pid).and_then(name) == me {
                end_lens(pid);
            }
            Some(0)
        }
        RESTORE_FLAG => Some(run_signin_restore()),
        handback::QUIT_FLAG => Some(handback::run_quit()),
        handback::GIVE_BACK_FLAG => Some(handback::run_give_back()),
        _ => None,
    }
}

#[cfg(windows)]
fn run_launcher(pid: u32, created: u64) -> i32 {
    let Ok(exe) = std::env::current_exe() else { return 0 };
    match keeper::start_guardian(&exe, &[GUARDIAN_FLAG.into(), pid.to_string(), created.to_string()]) {
        // The guardian's pid is the exit code; the launcher ends now so the guardian is nobody's child.
        Ok((gpid, how)) => {
            match how {
                keeper::Started::BrokeAway => {}
                keeper::Started::ThroughExplorer => log(&format!(
                    "guardian {gpid} started through Explorer: Lens {pid} runs in a job that would end it with Lens"
                )),
                keeper::Started::InsideJob => log(&format!(
                    "guardian {gpid} shares Lens {pid}'s job and ends if that job is closed; the next Lens puts back what is left"
                )),
            }
            gpid as i32
        }
        Err(e) => {
            log(&format!("launcher: could not start the guardian: {e}"));
            0
        }
    }
}

#[cfg(windows)]
fn run_guardian(pid: u32, created: u64) -> i32 {
    use journal::{HangStep, HangTracker};
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    if pid == 0 {
        return 2;
    }
    log(&format!("watching Lens {pid}"));
    // Read while Lens runs: after a crash it is started again from here (relaunch.rs).
    let lens_exe = relaunch::exe_of(pid);
    // A Lens that ended while no guardian watched it (this one is new: the last one was killed
    // or Lens is starting) is put back now, not at the next start.
    let swept = sweep(pid);
    if swept > 0 {
        log(&format!("put back what {swept} earlier Lens run(s) left behind"));
    }
    let mut exit_code = None;
    if let Some(watched) = win::Watched::open(pid, created) {
        let mut hang = HangTracker::default();
        let clock = std::time::Instant::now();
        let asking = Arc::new(AtomicBool::new(false));
        while !watched.ended_within(1000) {
            let j = read_journal(pid);
            if j.as_ref().is_some_and(|j| j.state != LensState::Running) {
                continue; // quitting or handing over: no hang checks
            }
            let main_thread = j.as_ref().map(|j| j.main_thread).unwrap_or(0);
            let hung = win::lens_not_responding(pid, main_thread);
            match hang.feed(hung, clock.elapsed().as_millis() as u64) {
                HangStep::RestoreShell => {
                    let _ = std::fs::write(hang_marker_path(pid), b"");
                    if let Some(j) = &j {
                        let plan = journal::hang_plan(j);
                        win::apply(&plan, pid);
                        log(&format!("Lens {pid} is not responding; brought back: {}", plan.summary()));
                    }
                }
                HangStep::Ask => {
                    if !asking.swap(true, Ordering::SeqCst) {
                        let mark = asking.clone();
                        let started = crate::failsafe::thread::spawn(move || {
                            // Still not responding when the person answers: then close it.
                            if win::ask_close_lens() && win::lens_not_responding(pid, main_thread) {
                                log(&format!("closing Lens {pid}, which stopped responding (the person said yes)"));
                                end_lens(pid);
                            }
                            mark.store(false, Ordering::SeqCst);
                        });
                        if !started {
                            asking.store(false, Ordering::SeqCst);
                        }
                    }
                }
                HangStep::Recovered => {
                    let _ = std::fs::remove_file(hang_marker_path(pid));
                    win::close_question();
                    log(&format!("Lens {pid} is responding again"));
                }
                HangStep::Nothing => {}
            }
        }
        win::close_question();
        exit_code = watched.exit_code();
    }
    let _ = std::fs::remove_file(hang_marker_path(pid));
    // Read before its journal goes: a Lens started again stays in Safe Mode.
    let safe_mode = read_journal(pid).is_some_and(|j| j.safe_mode);
    let quit_clean = after_lens_ended(pid, exit_code);
    relaunch::after_exit(&relaunch::Ended { pid, code: exit_code, exe: lens_exe, quit_clean, safe_mode });
    0
}

/// The Lens `pid` has ended: put back what it left, unless it did that itself or handed over.
/// `exit_code`: how its process ended, when the guardian could read it. True when its journal
/// says it had already quit cleanly or handed over (relaunch.rs then leaves it closed).
#[cfg(windows)]
fn after_lens_ended(pid: u32, exit_code: Option<u32>) -> bool {
    let all = read_all();
    let alive = |p: u32, c: u64| win::alive(p, c);
    let j = all.iter().find(|j| j.pid == pid);
    let handover_alive = j.and_then(|j| j.handover_to).is_some_and(|p| win::alive(p, 0));
    let other = journal::live_lens_hides_taskbar(&all, pid, &alive);
    let outcome = journal::on_exit(j, handover_alive, other);
    let clean = outcome == journal::OnExit::Nothing;
    if let Some(code) = exit_code {
        exits::record(pid, code, clean);
    }
    match outcome {
        journal::OnExit::Nothing => {
            let how = if j.is_some_and(|j| j.state == LensState::Handover) { "handed over to the updated Lens" } else { "quit cleanly" };
            log(&format!("Lens {pid} {how}"));
        }
        journal::OnExit::Restore(plan) if plan.is_empty() => {
            log(&format!("Lens {pid} ended; it had nothing changed"));
        }
        journal::OnExit::Restore(plan) => {
            win::apply(&plan, pid);
            log(&format!("Lens {pid} ended without putting things back; put back: {}", plan.summary()));
            if !other {
                let _ = win::set_restore_at_signin(None);
            }
        }
    }
    remove_journal(pid);
    clean
}

/// `lens-ui.exe --restore-windows`, run once at sign-in by the RunOnce entry: Lens did not get
/// to put the taskbar back before the session ended.
#[cfg(windows)]
fn run_signin_restore() -> i32 {
    // Explorer creates the taskbar shortly after sign-in; wait for it (up to a minute).
    for _ in 0..120 {
        if win::taskbar_exists() {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
    let own = std::process::id();
    // Read before the sweep removes the journals: the person's own auto-hide stays on (never
    // Lens's: autohide.rs).
    let keep_autohide = read_all().iter().any(|j| autohide::keep_on_restore(j.taskbar_autohide, j.version, j.taskbar_hidden, false));
    let n = sweep(own);
    let all = read_all();
    if !journal::live_lens_hides_taskbar(&all, own, &|p, c| win::alive(p, c)) {
        win::show_taskbar(0, keep_autohide);
    }
    log(&format!("sign-in restore: taskbar shown, {n} journal(s) handled"));
    0
}

#[cfg(not(windows))]
fn run_launcher(_pid: u32, _created: u64) -> i32 {
    0
}
#[cfg(not(windows))]
fn run_guardian(_pid: u32, _created: u64) -> i32 {
    0
}
#[cfg(not(windows))]
fn run_signin_restore() -> i32 {
    0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn journals_are_written_whole_and_read_back() {
        let mut j = Journal::new(4242, 99, 1);
        j.taskbar_hidden = true;
        j.styled = vec![7, 8];
        write_journal(&j).unwrap();
        assert_eq!(read_journal(4242), Some(j.clone()));
        assert!(read_all().iter().any(|x| x.pid == 4242));
        assert!(!guardian_dir().join("lens-4242.json.tmp").exists(), "the temporary file is renamed into place");
        remove_journal(4242);
        assert_eq!(read_journal(4242), None);
    }

    #[test]
    fn a_journal_write_that_fails_is_tried_again() {
        use std::time::Duration;
        let mut calls = 0;
        let r = write_with_retries(5, Duration::ZERO, || {
            calls += 1;
            if calls < 3 { Err("busy") } else { Ok(()) }
        });
        assert_eq!((r, calls), (Ok(()), 3), "stops at the first success");
        let mut calls = 0;
        let r = write_with_retries(5, Duration::ZERO, || {
            calls += 1;
            Err::<(), _>("locked")
        });
        assert_eq!((r, calls), (Err("locked"), 5), "gives up after the last try and says why");
    }

    #[test]
    fn a_clean_journal_on_disk_leaves_the_guardian_nothing_to_do() {
        // What mark_clean leaves on disk: the last changes Lens journaled, with the state Clean.
        let mut j = Journal::new(4343, 99, 1);
        j.taskbar_hidden = true;
        j.desktop_icons_hidden = true;
        j.styled = vec![7, 8];
        j.wallpaper_attached = true;
        j.tray_host = true;
        write_journal(&j).unwrap();
        let running = read_journal(4343);
        assert!(matches!(journal::on_exit(running.as_ref(), false, false), journal::OnExit::Restore(p) if !p.is_empty()));
        j.state = LensState::Clean;
        write_journal(&j).unwrap();
        let clean = read_journal(4343);
        assert_eq!(journal::on_exit(clean.as_ref(), false, false), journal::OnExit::Nothing);
        remove_journal(4343);
    }

    #[test]
    fn every_exit_path_tells_the_guardian() {
        // A clean Quit and Restart to update mark the journal clean; the swap marks a handover and
        // takes it back when the new Lens doesn't start; the watcher respects the hang marker.
        let power = include_str!("../commands/power.rs");
        let quit = &power[power.find("fn restore_before_exit").unwrap()..];
        assert!(quit[..quit.find("\n}").unwrap()].contains("guardian::mark_clean()"));
        let failed = &power[power.find("fn finish_failed_update_swap").unwrap()..];
        assert!(failed[..failed.find("\n}").unwrap()].contains("guardian::cancel_handover()"));
        let swap = include_str!("../source_update.rs");
        let swap = &swap[swap.find("pub fn restart_into_build").unwrap()..];
        assert!(swap[..swap.find("\n}").unwrap()].contains("guardian::handover_to("));
        let lib = include_str!("../lib.rs");
        let run = &lib[lib.find("pub fn run()").unwrap()..];
        let early = run.find("guardian::early_exit_code()").expect("the guardian flags are handled in run()");
        assert!(early < run.find("win_mcp::is_stdio_invocation()").unwrap(), "before anything else starts");
        assert!(run.find("guardian::start()").unwrap() < run.find("tauri::Builder::default()").unwrap());
        // Any other exit (the run loop ending) says so too, after the taskbar is back.
        let exit = &lib[lib.find("tauri::RunEvent::Exit = event").unwrap()..];
        let back = exit.find("restore_taskbar_for_exit()").unwrap();
        assert!(exit[back..].contains("guardian::mark_clean()"));
        // Sign-out, shut down and restart: the session-end listener is started with the journal,
        // and its restore (also the console close handler's) marks the journal clean only when
        // the taskbar really came back.
        let me = include_str!("mod.rs");
        let start = &me[me.find("pub fn start()").unwrap()..];
        assert!(start[..start.find("\n}").unwrap()].contains("session::watch(crate::commands::power::session_ended)"));
        let end = &power[power.find("fn restore_for_session_end").unwrap()..];
        let end = &end[..end.find("\n}").unwrap()];
        assert!(end.find("short_restore_steps()").unwrap() < end.find("guardian::mark_clean()").unwrap());
        assert!(end.contains("if taskbar_back"));
        let steps = &power[power.find("fn short_restore_steps").unwrap()..];
        assert!(steps[..steps.find("\n}").unwrap()].contains("restore_taskbar_for_exit()"));
        let taskbar_rs = include_str!("../win_taskbar.rs");
        let ctrl = &taskbar_rs[taskbar_rs.find("fn ctrl_handler").unwrap()..];
        assert!(ctrl[..ctrl.find("BOOL(0)").unwrap()].contains("restore_for_session_end("));
        let watcher = include_str!("../app/watcher.rs");
        let rehide = &watcher[watcher.find("Continuously enforce native Windows taskbar hide").unwrap()..];
        // Near the top of that loop (CRLF checkouts count the line ends too).
        assert!(rehide.find("guardian::hang_restore_active()").is_some_and(|i| i < 1200));
        let taskbar = include_str!("../win_taskbar.rs");
        let hide = &taskbar[taskbar.find("pub fn set_native_taskbar_hidden(hide: bool)").unwrap()..];
        assert!(hide[..hide.find("\n}").unwrap()].contains("guardian::poke()"));
    }
}
