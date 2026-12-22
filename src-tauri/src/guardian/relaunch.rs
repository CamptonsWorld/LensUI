//! Lens starts again by itself after a crash (docs/FAILSAFE.md §14).
//!
//! The guardian already puts Windows back when Lens crashes (taskbar, icons, wallpaper, windows
//! it recoloured). Until now that left the person on bare Windows until they started Lens again:
//! on 2026-12-15 Lens aborted at 12:06 when the PC ran out of memory and was only started again
//! by hand four minutes later. Now, once everything is put back, the guardian starts the same
//! Lens exe again, unless:
//!
//! * Lens did not crash (it quit, was updated, or was ended from Task Manager or by the person)
//!   and did not ask for it ([`request`]: app/fresh_start.rs, when its windows can't be trusted
//!   after the desktop compositor or WebView2 restarted). A Lens whose journal says it already
//!   quit cleanly (Quit, an update, sign-out) did not crash, whatever its exit code says, and
//!   nothing is started while Windows is shutting down,
//! * it is a development build (an exe under a `target` or `*-target` build folder: `cargo run`
//!   / Lens Live own it),
//! * another Lens is already running, or
//! * it already did this [`MAX_RELAUNCHES`] times in [`RELAUNCH_WINDOW`]: then it is left
//!   closed, so a Lens that crashes at once can't loop (Lens's own boot guard starts in Safe Mode
//!   after failed starts too). If the count can't be read or saved, nothing is started: a limit
//!   that can't be kept must not turn into no limit.
//!
//! A Lens started into a PC with no memory left doesn't come up (2026-12-22 23:17 on CAMPTOP:
//! `memory allocation of 45042732 bytes failed`, eight seconds in). So the guardian first waits,
//! up to [`MEMORY_WAIT`], while Windows has under [`START_MIN_FREE_MB`] left to hand out.

use std::path::{Path, PathBuf};

/// The most automatic starts in [`RELAUNCH_WINDOW`].
pub const MAX_RELAUNCHES: usize = 2;
pub const RELAUNCH_WINDOW: std::time::Duration = std::time::Duration::from_secs(10 * 60);
/// Memory (MB of commit) a fresh Lens needs to come up; under it the guardian waits.
pub const START_MIN_FREE_MB: u64 = 1024;
/// The longest the guardian waits for memory before starting Lens anyway.
pub const MEMORY_WAIT: std::time::Duration = std::time::Duration::from_secs(3 * 60);

/// Pure: whether to wait before starting Lens, with `free_mb` of commit left (`None`: unknown, so
/// no reason to wait).
pub fn wait_for_memory(free_mb: Option<u64>) -> bool {
    free_mb.is_some_and(|mb| mb < START_MIN_FREE_MB)
}

/// Set on the Lens the guardian starts, so its log says why it started.
pub const RELAUNCHED_ENV: &str = "LENS_RELAUNCHED_AFTER_CRASH";

/// Pure: whether an exit code is a crash worth starting Lens again for.
pub fn is_crash(code: u32) -> bool {
    match code {
        // Normal end, ended from outside (Task Manager, taskkill, the guardian after a freeze the
        // person agreed to close), Ctrl+C or its console closing, a start that failed outright.
        0 | 1 | 0xC000_013A | 0xC000_0142 => false,
        // PowerShell's Stop-Process and .NET's Process.Kill end a process with -1. It has the bits
        // of a Windows exception, so Lens used to come back while a script was removing it.
        0xFFFF_FFFF => false,
        // Aborted itself, out of memory, or Windows closed it as not responding.
        0x4000_0015 | 0xC000_0017 | 0xC000_009A | 0xCFFF_FFFF => true,
        // Any other Windows exception (access violation, fail-fast, stack overflow, ...).
        c => c & 0xC000_0000 == 0xC000_0000,
    }
}

/// Pure: a development build (`...\target\release\lens-ui.exe`, `...\target\debug\...`, or a
/// shared build folder such as `%USERPROFILE%\.lens-target`, docs/plans/lens-live.md §7).
pub fn is_dev_build(exe: &Path) -> bool {
    // Split on both separators, so the rule reads the same whatever OS the tests run on.
    exe.to_string_lossy().split(['\\', '/']).any(|part| {
        let part = part.to_ascii_lowercase();
        part == "target" || part.ends_with("-target")
    })
}

/// Pure: the automatic starts (unix seconds) still inside the window at `now`.
pub fn recent(starts: &[u64], now: u64) -> Vec<u64> {
    let window = RELAUNCH_WINDOW.as_secs();
    starts.iter().copied().filter(|t| now.saturating_sub(*t) < window).collect()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Start,
    NotACrash,
    DevBuild,
    NoExe,
    OtherLensRunning,
    TooMany,
}

/// Pure: whether to start Lens again. `requested`: Lens asked for it before it went ([`request`]).
/// `quit_clean`: its journal says it had already quit cleanly (or handed over to an update), so
/// a crash code at the very end is not a crash worth a restart.
pub fn decide(code: Option<u32>, requested: bool, quit_clean: bool, exe: Option<&Path>, exe_exists: bool, other_running: bool, recent_starts: usize) -> Decision {
    if !requested && (quit_clean || !code.is_some_and(is_crash)) {
        return Decision::NotACrash;
    }
    let Some(exe) = exe.filter(|_| exe_exists) else { return Decision::NoExe };
    if is_dev_build(exe) {
        Decision::DevBuild
    } else if other_running {
        Decision::OtherLensRunning
    } else if recent_starts >= MAX_RELAUNCHES {
        Decision::TooMany
    } else {
        Decision::Start
    }
}

fn request_path(pid: u32) -> PathBuf {
    super::guardian_dir().join(format!("restart-{pid}"))
}

/// Lens `pid` is about to quit (or end) so a fresh Lens can start: the guardian starts it once
/// this one is gone, crash or not.
pub fn request(pid: u32) {
    let dir = super::guardian_dir();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(request_path(pid), b"");
}

/// Whether Lens `pid` asked for a fresh start; the ask is used up.
fn take_request(pid: u32) -> bool {
    std::fs::remove_file(request_path(pid)).is_ok()
}

fn starts_path() -> PathBuf {
    super::guardian_dir().join("relaunches.txt")
}

fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// The automatic starts on record. `None`: the record is there but can't be read, so the limit
/// can't be checked.
fn read_starts() -> Option<Vec<u64>> {
    match std::fs::read_to_string(starts_path()) {
        Ok(text) => Some(text.lines().filter_map(|l| l.trim().parse().ok()).collect()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Some(Vec::new()),
        Err(_) => None,
    }
}

/// Saves the record whole (a temporary file, flushed, then renamed over it), so a full disk or a
/// power cut can't leave it empty and reset the limit.
fn write_starts(starts: &[u64]) -> std::io::Result<()> {
    use std::io::Write;
    let path = starts_path();
    let tmp = path.with_extension("txt.tmp");
    let mut f = std::fs::File::create(&tmp)?;
    f.write_all(starts.iter().map(|t| format!("{t}\n")).collect::<String>().as_bytes())?;
    f.sync_all()?;
    drop(f);
    std::fs::rename(&tmp, &path).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })
}

/// The full path of the exe `pid` runs, read while it still runs (the guardian is a copy of the
/// Lens exe somewhere else, so its own path is not Lens's).
#[cfg(windows)]
pub fn exe_of(pid: u32) -> Option<PathBuf> {
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "OpenProcess"]
        fn rl_OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
        #[link_name = "QueryFullProcessImageNameW"]
        fn rl_QueryFullProcessImageNameW(process: isize, flags: u32, name: *mut u16, size: *mut u32) -> i32;
        #[link_name = "CloseHandle"]
        fn rl_CloseHandle(h: isize) -> i32;
    }
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    // SAFETY: the handle is closed before returning; the buffer outlives the call.
    unsafe {
        let h = rl_OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h == 0 {
            return None;
        }
        let mut buf = vec![0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = rl_QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len) != 0;
        rl_CloseHandle(h);
        ok.then(|| PathBuf::from(String::from_utf16_lossy(&buf[..len as usize])))
    }
}

#[cfg(not(windows))]
pub fn exe_of(_pid: u32) -> Option<PathBuf> {
    None
}

/// After the guardian put back what the Lens `pid` left: starts it again if it crashed
/// ([`decide`]). `exe`: what [`exe_of`] read while it ran.
#[cfg(windows)]
pub fn after_exit(pid: u32, code: Option<u32>, exe: Option<&Path>, quit_clean: bool) {
    use std::os::windows::process::CommandExt;
    let requested = take_request(pid);
    if shutting_down() {
        super::log(&format!("Lens {pid} ended while Windows is shutting down; not starting it again"));
        return;
    }
    let all = super::read_all();
    let other_running = all.iter().any(|j| j.pid != pid && super::win::alive(j.pid, j.created));
    let now = now_secs();
    let Some(starts) = read_starts() else {
        super::log(&format!("Lens {pid} ended; not starting it again (its restart count can't be read)"));
        return;
    };
    let kept = recent(&starts, now);
    let decision = decide(code, requested, quit_clean, exe, exe.is_some_and(Path::exists), other_running, kept.len());
    match decision {
        Decision::Start => {}
        Decision::NotACrash => return,
        Decision::DevBuild => {
            super::log(&format!("Lens {pid} crashed; not starting it again (a development build)"));
            return;
        }
        Decision::NoExe => {
            super::log(&format!("Lens {pid} crashed; not starting it again (its exe is gone)"));
            return;
        }
        Decision::OtherLensRunning => {
            super::log(&format!("Lens {pid} crashed; another Lens is already running"));
            return;
        }
        Decision::TooMany => {
            super::log(&format!(
                "Lens {pid} crashed again; it was started again {} times in {} min, so it stays closed",
                kept.len(),
                RELAUNCH_WINDOW.as_secs() / 60
            ));
            return;
        }
    }
    let Some(exe) = exe else { return };
    let mut starts = kept;
    starts.push(now);
    if let Err(e) = write_starts(&starts) {
        super::log(&format!("Lens {pid} ended; not starting it again (its restart count can't be saved: {e})"));
        return;
    }
    // Not into a PC with no memory left: wait for some to come back (or start anyway after a while).
    if let Some(mb) = crate::backdrop_guard::commit_free_mb().filter(|mb| wait_for_memory(Some(*mb))) {
        super::log(&format!("Lens {pid}: Windows has {mb} MB of memory left; waiting for more before starting Lens again"));
        let waited = std::time::Instant::now();
        while waited.elapsed() < MEMORY_WAIT && wait_for_memory(crate::backdrop_guard::commit_free_mb()) {
            std::thread::sleep(std::time::Duration::from_secs(5));
        }
    }
    // Out of the guardian's job when it can be (the guardian ends when Lens ends; Lens must not).
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    let run = |flags: u32| {
        std::process::Command::new(exe)
            .env(RELAUNCHED_ENV, "1")
            .creation_flags(flags)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
    };
    match run(CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB).or_else(|_| run(CREATE_NEW_PROCESS_GROUP)) {
        Ok(child) => super::log(&format!("Lens {pid} {}; started it again (Lens {})", if requested { "asked for a fresh start" } else { "crashed" }, child.id())),
        Err(e) => super::log(&format!("Lens {pid} ended; could not start it again ({e})")),
    }
}

/// Windows is shutting down or restarting: a Lens started now would be ended half-way.
#[cfg(windows)]
fn shutting_down() -> bool {
    #[link(name = "user32")]
    extern "system" {
        #[link_name = "GetSystemMetrics"]
        fn rl_GetSystemMetrics(index: i32) -> i32;
    }
    const SM_SHUTTINGDOWN: i32 = 0x2000;
    // SAFETY: reads one system metric.
    unsafe { rl_GetSystemMetrics(SM_SHUTTINGDOWN) != 0 }
}

#[cfg(not(windows))]
pub fn after_exit(_pid: u32, _code: Option<u32>, _exe: Option<&Path>, _quit_clean: bool) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn crashes_start_lens_again_and_ordinary_ends_do_not() {
        for code in [0xC000_0409u32, 0xC000_0005, 0xC000_00FD, 0xC000_0374, 0x4000_0015, 0xC000_0017, 0xCFFF_FFFF] {
            assert!(is_crash(code), "{code:#x}");
        }
        for code in [0u32, 1, 0xC000_013A, 0xC000_0142, 0xFFFF_FFFF, 2, 259] {
            assert!(!is_crash(code), "{code:#x}");
        }
    }

    #[test]
    fn only_an_installed_lens_that_crashed_is_started_again() {
        let installed = Path::new(r"D:\Apps\Lens UI\lens-ui.exe");
        let dev = Path::new(r"C:\code\LensUI\src-tauri\target\release\lens-ui.exe");
        let crash = Some(0xC000_0409);
        assert_eq!(decide(crash, false, false, Some(installed), true, false, 0), Decision::Start);
        assert_eq!(decide(Some(0), false, false, Some(installed), true, false, 0), Decision::NotACrash);
        assert_eq!(decide(None, false, false, Some(installed), true, false, 0), Decision::NotACrash, "no exit code: unknown, leave it");
        assert_eq!(decide(crash, false, false, Some(dev), true, false, 0), Decision::DevBuild);
        assert_eq!(decide(crash, false, false, Some(installed), false, false, 0), Decision::NoExe);
        assert_eq!(decide(crash, false, false, None, true, false, 0), Decision::NoExe);
        assert_eq!(decide(crash, false, false, Some(installed), true, true, 0), Decision::OtherLensRunning);
        let shared = Path::new(r"C:\Users\you\.lens-target\release\lens-ui.exe");
        assert_eq!(decide(crash, false, false, Some(shared), true, false, 0), Decision::DevBuild, "the shared build folder");
    }

    #[test]
    fn a_lens_that_had_already_quit_cleanly_is_left_closed() {
        let installed = Path::new(r"D:\Apps\Lens UI\lens-ui.exe");
        // Quit, an update or sign-out marked the journal clean, then the process ended with a
        // crash code on its way out: that is not a crash to start again for.
        assert_eq!(decide(Some(0xC000_0409), false, true, Some(installed), true, false, 0), Decision::NotACrash);
        // A fresh start Lens asked for still happens (it quits cleanly on purpose).
        assert_eq!(decide(Some(0), true, true, Some(installed), true, false, 0), Decision::Start);
    }

    #[test]
    fn the_restart_count_is_saved_whole() {
        let _ = std::fs::create_dir_all(super::super::guardian_dir());
        write_starts(&[5, 6]).unwrap();
        assert_eq!(read_starts(), Some(vec![5, 6]));
        assert!(!starts_path().with_extension("txt.tmp").exists(), "no temporary file left behind");
    }

    #[test]
    fn a_lens_that_asked_for_a_fresh_start_gets_one_however_it_ended() {
        let installed = Path::new(r"D:\Apps\Lens UI\lens-ui.exe");
        for code in [Some(0u32), Some(1), Some(3), None] {
            assert_eq!(decide(code, true, false, Some(installed), true, false, 0), Decision::Start, "{code:?}");
        }
        assert_eq!(decide(Some(0), true, false, Some(installed), true, false, MAX_RELAUNCHES), Decision::TooMany, "the same limit");
        request(4242);
        assert!(take_request(4242));
        assert!(!take_request(4242), "used once");
    }

    #[test]
    fn a_pc_out_of_memory_gets_a_moment_before_lens_starts_again() {
        assert!(wait_for_memory(Some(300)));
        assert!(wait_for_memory(Some(START_MIN_FREE_MB - 1)));
        assert!(!wait_for_memory(Some(START_MIN_FREE_MB)));
        assert!(!wait_for_memory(None), "memory that can't be read is no reason to wait");
        assert!(MEMORY_WAIT <= std::time::Duration::from_secs(5 * 60), "never an endless wait");
    }

    #[test]
    fn a_lens_that_keeps_crashing_is_left_closed() {
        let installed = Path::new(r"C:\Lens UI\lens-ui.exe");
        let now = 10_000_000;
        let starts = [now - 900, now - 300, now - 60];
        let kept = recent(&starts, now);
        assert_eq!(kept.len(), 2, "the one 15 min ago no longer counts");
        assert_eq!(decide(Some(0xC000_0409), false, false, Some(installed), true, false, kept.len()), Decision::TooMany);
        assert_eq!(decide(Some(0xC000_0409), false, false, Some(installed), true, false, 1), Decision::Start);
    }

    #[test]
    fn the_guardian_starts_lens_again_after_putting_things_back() {
        let me = include_str!("mod.rs").replace("\r\n", "\n");
        let body = &me[me.find("fn run_guardian(pid: u32, created: u64) -> i32 {").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let exe = body.find("relaunch::exe_of(pid)").expect("the exe is read while Lens runs");
        let put_back = body.find("let quit_clean = after_lens_ended(pid, exit_code);").unwrap();
        let again = body.find("relaunch::after_exit(").expect("Lens is started again");
        assert!(exe < put_back && put_back < again, "read the exe, put things back, then start it");
    }
}
