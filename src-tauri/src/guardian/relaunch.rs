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
//! * it already did this [`MAX_RELAUNCHES`] times in [`RELAUNCH_WINDOW`] or [`MAX_PER_HOUR`]
//!   times in an hour: then it is left closed, so a Lens that keeps crashing can't loop (Lens's
//!   own boot guard starts in Safe Mode after failed starts too), and the guardian says so and
//!   offers to start it. If the count can't be read or saved, nothing is started: a limit that
//!   can't be kept must not turn into no limit. Restart Lens, chosen by the person, is never
//!   counted.
//!
//! The new Lens is told why it started ([`RELAUNCHED_ENV`]), stays in Safe Mode if the last one
//! was, and starts once Lens's WebView2 processes have gone ([`clear_webviews`]): a new Lens joins
//! a browser process that is still up, and one that is stuck would hold it too.
//!
//! A Lens started into a PC with no memory left doesn't come up (2026-12-22 23:17 on CAMPTOP:
//! `memory allocation of 45042732 bytes failed`, eight seconds in). So the guardian first waits,
//! up to [`MEMORY_WAIT`], while Windows has under [`START_MIN_FREE_MB`] left to hand out.

use std::path::{Path, PathBuf};

/// The most automatic starts in [`RELAUNCH_WINDOW`].
pub const MAX_RELAUNCHES: usize = 2;
pub const RELAUNCH_WINDOW: std::time::Duration = std::time::Duration::from_secs(10 * 60);
/// The most automatic starts in an hour: a crash every few minutes slips under the shorter limit.
pub const MAX_PER_HOUR: usize = 4;
pub const HOUR: std::time::Duration = std::time::Duration::from_secs(60 * 60);
/// How long the WebView2 processes of a Lens that is gone get to end by themselves.
pub const WEBVIEW_WAIT: std::time::Duration = std::time::Duration::from_secs(10);
/// Memory (MB of commit) a fresh Lens needs to come up; under it the guardian waits.
pub const START_MIN_FREE_MB: u64 = 1024;
/// The longest the guardian waits for memory before starting Lens anyway.
pub const MEMORY_WAIT: std::time::Duration = std::time::Duration::from_secs(3 * 60);

/// Pure: whether to wait before starting Lens, with `free_mb` of commit left (`None`: unknown, so
/// no reason to wait).
pub fn wait_for_memory(free_mb: Option<u64>) -> bool {
    free_mb.is_some_and(|mb| mb < START_MIN_FREE_MB)
}

/// Set on a Lens that was started again: why ([`Why::word`]). Read once at start ([`take_why`]).
pub const RELAUNCHED_ENV: &str = "LENS_RELAUNCHED_AFTER_CRASH";
/// What a Lens started again must not inherit: the guardian's own environment comes from the Lens
/// it watches, and one that took over in an update swap still has these.
const NOT_INHERITED: [&str; 3] = [
    crate::source_update::SWAP_READY_ENV,
    crate::source_update::SWAP_FROM_PID_ENV,
    crate::source_update::SWAP_CATCH_UP_ENV,
];

/// Why Lens is started again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Why {
    /// It crashed.
    Crash,
    /// Its windows couldn't be trusted any more (app/fresh_start.rs).
    Fresh,
    /// It got stuck while starting (app/start_watch.rs).
    Stuck,
    /// The person chose Restart Lens, or Start on the guardian's question.
    Hand,
}

impl Why {
    pub fn word(self) -> &'static str {
        match self {
            Why::Crash => "crash",
            Why::Fresh => "fresh",
            Why::Stuck => "stuck",
            Why::Hand => "hand",
        }
    }

    /// The word back. An older Lens wrote nothing in its request and "1" in the variable.
    pub fn from_word(word: &str, unknown: Why) -> Why {
        [Why::Crash, Why::Fresh, Why::Stuck, Why::Hand].into_iter().find(|w| w.word() == word.trim()).unwrap_or(unknown)
    }

    /// Whether this start counts towards the limits: every one Lens decides on by itself.
    pub fn counts(self) -> bool {
        self != Why::Hand
    }

    /// What the new Lens says about it, once (`None`: the person asked for it).
    pub fn notice(self) -> Option<&'static str> {
        match self {
            Why::Crash => Some("Lens stopped working and started again. The crash report is in Settings › Help & Feedback."),
            Why::Fresh => Some("Lens started again because some of its windows had stopped working."),
            Why::Stuck => Some("Lens got stuck while starting, so it started again."),
            Why::Hand => None,
        }
    }
}

/// Why this Lens was started again, if it was. Takes the variable away, so nothing Lens starts
/// inherits it. Called once, early in `run()`.
pub fn take_why() -> Option<Why> {
    let word = std::env::var(RELAUNCHED_ENV).ok()?;
    std::env::remove_var(RELAUNCHED_ENV);
    Some(Why::from_word(&word, Why::Crash))
}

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

/// Pure: the automatic starts (unix seconds) that still count at `now`.
pub fn recent(starts: &[u64], now: u64) -> Vec<u64> {
    starts.iter().copied().filter(|t| now.saturating_sub(*t) < HOUR.as_secs()).collect()
}

/// Pure: whether the automatic starts are used up at `now`: (how many, in how many minutes).
pub fn used_up(starts: &[u64], now: u64) -> Option<(usize, u64)> {
    [(RELAUNCH_WINDOW, MAX_RELAUNCHES), (HOUR, MAX_PER_HOUR)].into_iter().find_map(|(window, max)| {
        let n = starts.iter().filter(|t| now.saturating_sub(**t) < window.as_secs()).count();
        (n >= max).then_some((n, window.as_secs() / 60))
    })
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
/// a crash code at the very end is not a crash worth a restart. `used_up`: the limit is reached
/// ([`used_up`]).
pub fn decide(code: Option<u32>, requested: Option<Why>, quit_clean: bool, exe: Option<&Path>, exe_exists: bool, other_running: bool, used_up: bool) -> Decision {
    if requested.is_none() && (quit_clean || !code.is_some_and(is_crash)) {
        return Decision::NotACrash;
    }
    let Some(exe) = exe.filter(|_| exe_exists) else { return Decision::NoExe };
    if is_dev_build(exe) {
        Decision::DevBuild
    } else if other_running {
        Decision::OtherLensRunning
    } else if used_up && requested.map_or(true, Why::counts) {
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
pub fn request(pid: u32, why: Why) {
    let dir = super::guardian_dir();
    let _ = std::fs::create_dir_all(&dir);
    let _ = std::fs::write(request_path(pid), why.word());
}

/// Why Lens `pid` asked for a fresh start, if it did; the ask is used up.
fn take_request(pid: u32) -> Option<Why> {
    let path = request_path(pid);
    let word = std::fs::read_to_string(&path).unwrap_or_default();
    std::fs::remove_file(&path).ok().map(|()| Why::from_word(&word, Why::Fresh))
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

/// The Lens that has ended, as its guardian knew it.
#[cfg_attr(not(windows), allow(dead_code))]
pub struct Ended {
    pub pid: u32,
    /// Its exit code, when it could be read.
    pub code: Option<u32>,
    /// What [`exe_of`] read while it ran.
    pub exe: Option<PathBuf>,
    /// Its journal says it had already quit cleanly (or handed over to an update).
    pub quit_clean: bool,
    /// It ran in Safe Mode.
    pub safe_mode: bool,
}

/// Pure: whether the Lens started after one that ended stays in Safe Mode. That lasts "until you
/// restart Lens", so only a restart the person didn't choose keeps it.
pub fn stays_in_safe_mode(safe_mode: bool, why: Why) -> bool {
    safe_mode && why.counts()
}

/// Starts `exe` as a Lens of its own: out of this process's job when it can be (the guardian ends
/// when Lens ends; Lens must not), with nothing left over from an update swap. `safe_mode`: the last
/// one ran in it. That is asked for in the start record, for one start, not with an argument: an
/// update starts the new version with the arguments of the old one.
#[cfg(windows)]
fn start(exe: &Path, safe_mode: bool, why: Why) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
    if stays_in_safe_mode(safe_mode, why) {
        crate::failsafe::boot::request_safe_next(&crate::config::config_dir(), true);
    }
    let run = |flags: u32| {
        let mut cmd = std::process::Command::new(exe);
        for name in NOT_INHERITED {
            cmd.env_remove(name);
        }
        cmd.env(RELAUNCHED_ENV, why.word())
            .creation_flags(flags)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .spawn()
    };
    run(CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB).or_else(|_| run(CREATE_NEW_PROCESS_GROUP))
}

/// Writes one more automatic start down. An error means the limit can't be kept.
fn count_start(starts: &[u64], now: u64) -> Result<(), String> {
    let mut starts = starts.to_vec();
    starts.push(now);
    write_starts(&starts).map_err(|e| format!("its restart count can't be saved: {e}"))
}

/// This Lens has to go and no guardian is watching that could start a new one: starts it now. The
/// new one waits for this one to end before it does anything (app/single_shell.rs). Under the
/// same limits.
pub fn start_beside(why: Why) -> Result<u32, String> {
    start_beside_from(&std::env::current_exe().map_err(|e| e.to_string())?, why)
}

/// [`start_beside`], from the exe at `exe`.
#[cfg(windows)]
pub fn start_beside_from(exe: &Path, why: Why) -> Result<u32, String> {
    if is_dev_build(exe) {
        return Err("a development build".into());
    }
    if why.counts() {
        let now = now_secs();
        let starts = recent(&read_starts().ok_or("its restart count can't be read")?, now);
        if let Some((n, minutes)) = used_up(&starts, now) {
            return Err(format!("it was started again {n} times in {minutes} min"));
        }
        count_start(&starts, now)?;
    }
    start(exe, crate::failsafe::features::safe_mode(), why).map(|c| c.id()).map_err(|e| e.to_string())
}

#[cfg(not(windows))]
pub fn start_beside_from(_exe: &Path, _why: Why) -> Result<u32, String> {
    Err("Windows only".into())
}

/// Pure: a WebView2 browser process Lens left behind, from its command line. WebView2 writes the
/// program it serves there, so one an earlier Lens started and a later one joined is known too.
/// `parent_runs`: the program that started it is still there. `by_the_last_one`: the Lens that has
/// just gone started it, which decides when Windows won't show the command line.
#[cfg_attr(not(windows), allow(dead_code))]
fn left_over(cmd: &[String], parent_runs: bool, by_the_last_one: bool) -> bool {
    if parent_runs || cmd.iter().any(|a| a.starts_with("--type=")) {
        return false;
    }
    if cmd.is_empty() {
        return by_the_last_one;
    }
    cmd.iter().any(|a| a.strip_prefix("--webview-exe-name=").is_some_and(|n| n.trim_matches('"').eq_ignore_ascii_case("lens-ui.exe")))
}

/// Pure: the program `parent` still runs, for a WebView2 process it started. `gone`: the Lens that is
/// known to have ended, which Windows may still list for a moment. `listed`: `parent` is in the
/// process list and older than its child (a younger one is another program with the same id).
#[cfg_attr(not(windows), allow(dead_code))]
fn still_has_it(parent: u32, gone: u32, listed: bool, ended: impl Fn(u32) -> bool) -> bool {
    parent != gone && listed && !ended(parent)
}

/// Lens's WebView2 browser processes that no running program has ([`left_over`]).
#[cfg(windows)]
fn webviews_left(pid: u32) -> Vec<u32> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing().with_cmd(UpdateKind::Always));
    sys.processes()
        .iter()
        .filter(|(_, p)| p.name().to_string_lossy().eq_ignore_ascii_case("msedgewebview2.exe"))
        .filter(|(_, p)| {
            let parent = p.parent();
            let parent_runs = parent.is_some_and(|id| {
                let listed = sys.process(id).is_some_and(|q| q.start_time() <= p.start_time());
                still_has_it(id.as_u32(), pid, listed, super::win::ended)
            });
            let cmd: Vec<String> = p.cmd().iter().map(|a| a.to_string_lossy().into_owned()).collect();
            left_over(&cmd, parent_runs, parent.is_some_and(|id| id.as_u32() == pid))
        })
        .map(|(id, _)| id.as_u32())
        .collect()
}

/// A Lens other than `pid` and this process is running.
#[cfg(windows)]
fn another_lens(pid: u32) -> bool {
    let me = std::process::id();
    super::read_all().iter().any(|j| j.pid != pid && j.pid != me && super::win::alive(j.pid, j.created))
}

/// The program that started this Lens: the last Lens itself when no guardian was there to do it
/// ([`start_beside`]).
#[cfg(windows)]
pub(crate) fn started_by() -> u32 {
    use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System};
    let me = Pid::from_u32(std::process::id());
    let mut sys = System::new();
    sys.refresh_processes_specifics(ProcessesToUpdate::Some(&[me]), true, ProcessRefreshKind::nothing());
    sys.process(me).and_then(|p| p.parent()).map_or(0, |p| p.as_u32())
}

#[cfg(not(windows))]
pub(crate) fn started_by() -> u32 {
    0
}

/// The Lens `pid` has ended, or is just being taken down. Waits for the WebView2 processes Lens left, and
/// ends the ones that don't go by themselves ([`WEBVIEW_WAIT`]). Never while another Lens runs: it
/// may have joined them.
#[cfg(windows)]
pub(crate) fn clear_webviews(pid: u32) {
    let started = std::time::Instant::now();
    loop {
        let left = webviews_left(pid);
        if left.is_empty() || another_lens(pid) {
            return;
        }
        if started.elapsed() >= WEBVIEW_WAIT {
            let ended = left.iter().filter(|p| super::win::terminate(**p)).count();
            super::log(&format!("ended {ended} WebView2 process(es) Lens left running"));
            return;
        }
        std::thread::sleep(std::time::Duration::from_millis(500));
    }
}

#[cfg(not(windows))]
pub(crate) fn clear_webviews(_pid: u32) {}

/// After the guardian put back what a Lens left: starts it again if it crashed or asked for it
/// ([`decide`]).
#[cfg(windows)]
pub fn after_exit(lens: &Ended) {
    let Ended { pid, code, quit_clean, safe_mode, .. } = *lens;
    let exe = lens.exe.as_deref();
    let requested = take_request(pid);
    if shutting_down() {
        super::log(&format!("Lens {pid} ended while Windows is shutting down; not starting it again"));
        return;
    }
    let other_running = another_lens(pid);
    let now = now_secs();
    let Some(starts) = read_starts() else {
        super::log(&format!("Lens {pid} ended; not starting it again (its restart count can't be read)"));
        return;
    };
    let kept = recent(&starts, now);
    let limit = used_up(&kept, now);
    let decision = decide(code, requested, quit_clean, exe, exe.is_some_and(Path::exists), other_running, limit.is_some());
    let mut why = requested.unwrap_or(Why::Crash);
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
            let (n, minutes) = limit.unwrap_or((kept.len(), HOUR.as_secs() / 60));
            super::log(&format!("Lens {pid} ended again; it was started again {n} times in {minutes} min, so it stays closed"));
            if !super::win::ask_start_lens() {
                return;
            }
            // The person may have started Lens themselves while the question was open.
            if another_lens(pid) {
                return;
            }
            why = Why::Hand;
        }
    }
    let Some(exe) = exe else { return };
    if why.counts() {
        if let Err(e) = count_start(&kept, now) {
            super::log(&format!("Lens {pid} ended; not starting it again ({e})"));
            return;
        }
    }
    // Not into a PC with no memory left: wait for some to come back (or start anyway after a while).
    if let Some(mb) = crate::backdrop_guard::commit_free_mb().filter(|mb| wait_for_memory(Some(*mb))) {
        super::log(&format!("Lens {pid}: Windows has {mb} MB of memory left; waiting for more before starting Lens again"));
        let waited = std::time::Instant::now();
        while waited.elapsed() < MEMORY_WAIT && wait_for_memory(crate::backdrop_guard::commit_free_mb()) {
            std::thread::sleep(std::time::Duration::from_secs(5));
        }
    }
    clear_webviews(pid);
    // The person may have started Lens themselves while this waited.
    if another_lens(pid) {
        super::log(&format!("Lens {pid} ended; another Lens is running by now"));
        return;
    }
    match start(exe, safe_mode, why) {
        Ok(child) => {
            let what = match why {
                Why::Crash => "crashed",
                Why::Fresh => "asked for a fresh start",
                Why::Stuck => "got stuck while starting",
                Why::Hand => "was restarted by the person",
            };
            super::log(&format!("Lens {pid} {what}; started it again (Lens {})", child.id()));
        }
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
pub fn after_exit(_lens: &Ended) {}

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
        assert_eq!(decide(crash, None, false, Some(installed), true, false, false), Decision::Start);
        assert_eq!(decide(Some(0), None, false, Some(installed), true, false, false), Decision::NotACrash);
        assert_eq!(decide(None, None, false, Some(installed), true, false, false), Decision::NotACrash, "no exit code: unknown, leave it");
        assert_eq!(decide(crash, None, false, Some(dev), true, false, false), Decision::DevBuild);
        assert_eq!(decide(crash, None, false, Some(installed), false, false, false), Decision::NoExe);
        assert_eq!(decide(crash, None, false, None, true, false, false), Decision::NoExe);
        assert_eq!(decide(crash, None, false, Some(installed), true, true, false), Decision::OtherLensRunning);
        let shared = Path::new(r"C:\Users\you\.lens-target\release\lens-ui.exe");
        assert_eq!(decide(crash, None, false, Some(shared), true, false, false), Decision::DevBuild, "the shared build folder");
    }

    #[test]
    fn a_lens_that_had_already_quit_cleanly_is_left_closed() {
        let installed = Path::new(r"D:\Apps\Lens UI\lens-ui.exe");
        // Quit, an update or sign-out marked the journal clean, then the process ended with a
        // crash code on its way out: that is not a crash to start again for.
        assert_eq!(decide(Some(0xC000_0409), None, true, Some(installed), true, false, false), Decision::NotACrash);
        // A fresh start Lens asked for still happens (it quits cleanly on purpose).
        assert_eq!(decide(Some(0), Some(Why::Fresh), true, Some(installed), true, false, false), Decision::Start);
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
            assert_eq!(decide(code, Some(Why::Stuck), false, Some(installed), true, false, false), Decision::Start, "{code:?}");
        }
        assert_eq!(decide(Some(0), Some(Why::Fresh), false, Some(installed), true, false, true), Decision::TooMany, "the same limit");
        request(4242, Why::Stuck);
        assert_eq!(take_request(4242), Some(Why::Stuck));
        assert_eq!(take_request(4242), None, "used once");
        // An older Lens leaves an empty request.
        std::fs::write(request_path(4243), b"").unwrap();
        assert_eq!(take_request(4243), Some(Why::Fresh));
    }

    #[test]
    fn a_restart_the_person_chose_always_happens() {
        let installed = Path::new(r"D:\Apps\Lens UI\lens-ui.exe");
        assert_eq!(decide(Some(0), Some(Why::Hand), true, Some(installed), true, false, true), Decision::Start);
        assert!(!Why::Hand.counts() && Why::Hand.notice().is_none());
        for why in [Why::Crash, Why::Fresh, Why::Stuck] {
            assert!(why.counts() && why.notice().is_some(), "{why:?}");
            assert_eq!(Why::from_word(why.word(), Why::Hand), why);
        }
        assert_eq!(Why::from_word("1", Why::Crash), Why::Crash, "what an older guardian set");
    }

    #[test]
    fn safe_mode_lasts_until_the_person_restarts_lens() {
        assert!(stays_in_safe_mode(true, Why::Crash) && stays_in_safe_mode(true, Why::Stuck));
        assert!(!stays_in_safe_mode(true, Why::Hand));
        assert!(!stays_in_safe_mode(false, Why::Crash));
    }

    #[test]
    fn only_a_webview_engine_no_running_lens_has_is_cleared() {
        let engine = |name: &str| vec!["msedgewebview2.exe".to_string(), "--embedded-browser-webview=1".into(), format!("--webview-exe-name={name}")];
        assert!(left_over(&engine("lens-ui.exe"), false, false), "of a Lens before the last one, which it joined");
        assert!(left_over(&engine("Lens-UI.exe"), false, true));
        assert!(!left_over(&engine("lens-ui.exe"), true, false), "the program it serves still runs");
        assert!(!left_over(&engine("Teams.exe"), false, true), "another app's, with a process id Lens had once");
        let mut page = engine("lens-ui.exe");
        page.push("--type=renderer".into());
        assert!(!left_over(&page, false, false), "a page's process goes with its engine");
        assert!(left_over(&[], false, true) && !left_over(&[], false, false), "a command line Windows won't show");
        // The Lens that was just ended is still in the process list while Windows takes it down.
        assert!(!still_has_it(40, 40, true, |_| false), "the one known to be gone");
        assert!(!still_has_it(41, 40, true, |_| true), "any other that has ended");
        assert!(still_has_it(41, 40, true, |_| false));
        assert!(!still_has_it(41, 40, false, |_| false));
        // Whoever starts beside the last Lens names it.
        let shell = include_str!("../app/single_shell.rs");
        assert!(shell.contains("clear_webviews(crate::guardian::relaunch::started_by())") && shell.contains("clear_webviews(pid)"));
    }

    #[test]
    fn a_crash_every_few_minutes_is_limited_too() {
        let now = 10_000_000;
        // One every 11 minutes never reaches two in ten.
        let starts: Vec<u64> = (1..=4).map(|i| now - i * 11 * 60).collect();
        assert_eq!(used_up(&starts[..3], now), None);
        assert_eq!(used_up(&starts, now), Some((4, 60)));
        assert_eq!(used_up(&[now - 60, now - 120], now), Some((2, 10)));
        assert_eq!(recent(&[now - 2 * 3600, now - 1800], now), [now - 1800], "only the last hour is kept");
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
        assert_eq!(used_up(&[now - 900, now - 60], now), None, "the one 15 min ago no longer counts");
        let limit = used_up(&[now - 900, now - 300, now - 60], now).is_some();
        assert_eq!(decide(Some(0xC000_0409), None, false, Some(installed), true, false, limit), Decision::TooMany);
        assert_eq!(decide(Some(0xC000_0409), None, false, Some(installed), true, false, false), Decision::Start);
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
