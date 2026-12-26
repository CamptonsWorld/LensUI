//! A fresh Lens when its windows can't be trusted any more (docs/FAILSAFE.md §14).
//!
//! CAMPTOP, 2026-12-16: the PC ran out of memory, and Windows' desktop compositor (dwm.exe)
//! crashed twice (12:24 and 13:42, `0xC00001AD`, no memory). Windows starts a new compositor, but
//! Lens's see-through windows (the Dock, which spans the bottom of each screen, the Top Bar, the
//! desktop layer) came back dead: the bottom of every screen stopped drawing and taking clicks,
//! and the only way out was ending Lens in Task Manager. Lens never noticed.
//!
//! The same morning WebView2's own browser process ended (12:35). Lens tried the update swap
//! (`restart_into_build`: a second Lens next to the first one, in a PC already out of memory); it
//! didn't come up, and the person was on bare Windows for ten minutes.
//!
//! Now both go one way, [`restart`]:
//!   1. tell the guardian to start Lens again once this one is gone (`guardian::relaunch`),
//!   2. quit the normal way (everything put back, see commands/power.rs),
//!   3. if Quit can't finish (dead pages, a stuck main thread), end the process after
//!      [`QUIT_LIMIT`]: the guardian puts back whatever was left, then starts the new Lens.
//!
//! The new Lens starts only after the old one is gone, so two never share a squeezed PC. The
//! guardian's limit (two automatic starts in ten minutes) keeps it from looping.
//!
//! [`watch_compositor`] notices a new dwm.exe within [`CHECK_EVERY`] and calls [`restart`] once
//! the new compositor has had [`SETTLE`] to come up.
//!
//! Stability pass (docs/plans/stability-pass.md, wave 1):
//! * dwm.exe runs as its own account (`DWM-1`), so a Lens that isn't elevated may not be allowed
//!   to open it and read its session. The session now also comes from the session list
//!   (`WTSEnumerateProcessesW`, which opens nothing), and a PC with one compositor needs no
//!   session at all. If Lens still can't see dwm.exe, the log says so once.
//! * Only a different compositor seen on two reads in a row counts as a restart. A failed read
//!   (a snapshot refused when the PC is out of memory) used to count as "gone", and the next
//!   good read of the SAME compositor restarted Lens.
//! * A Quit already under way is never turned into a fresh start.
//! * A development build (Lens Live) is never started again by the guardian. It still quits, so
//!   the dead strip goes and Windows is put back, and it leaves a `dev-restart` note so
//!   tools/live/Lens-Live.bat starts it again.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use crate::guardian::relaunch::Why;

/// How often the compositor's process id is read.
pub(crate) const CHECK_EVERY: Duration = Duration::from_secs(2);
/// How long the new compositor gets before Lens starts again on it.
pub(crate) const SETTLE: Duration = Duration::from_secs(3);
/// The longest a normal Quit may take before the process is ended.
pub(crate) const QUIT_LIMIT: Duration = Duration::from_secs(15);

static RESTARTING: AtomicBool = AtomicBool::new(false);

/// What a compositor check found. Pure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Compositor {
    Same,
    /// It is gone and no new one is up yet.
    Down,
    /// A different dwm.exe than the one seen before: it restarted.
    Restarted,
}

/// Pure: `seen` is the dwm.exe id seen last (0: none yet), `now` the one read now (0: none, or
/// the read failed).
pub(crate) fn compositor_step(seen: u32, now: u32) -> Compositor {
    match (seen, now) {
        (_, 0) => Compositor::Down,
        (0, _) => Compositor::Same, // the first look: the caller learns the id
        (a, b) if a == b => Compositor::Same,
        _ => Compositor::Restarted,
    }
}

/// What the watch does after one read. Pure, so the rules are tested.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum WatchStep {
    /// Nothing changed (or nothing can be told yet).
    Wait,
    /// The first compositor seen: remember it.
    Learn(u32),
    /// A different compositor than the one remembered, seen once: look again before acting.
    Suspect(u32),
    /// The same different compositor seen twice in a row: it really restarted.
    Restart,
}

/// Pure: one watch step. `seen`: the compositor remembered (0: none yet); `suspect`: a new one
/// seen on the previous read (0: none); `now`: this read (0: none found or the read failed). A
/// failed read never counts as a change, so the next good read of the same compositor is not a
/// restart.
pub(crate) fn watch_step(seen: u32, suspect: u32, now: u32) -> WatchStep {
    match compositor_step(seen, now) {
        Compositor::Down => WatchStep::Wait,
        Compositor::Same if seen == 0 => WatchStep::Learn(now),
        Compositor::Same => WatchStep::Wait,
        Compositor::Restarted if suspect == now => WatchStep::Restart,
        Compositor::Restarted => WatchStep::Suspect(now),
    }
}

/// The note a development build leaves for tools/live/Lens-Live.bat: start Lens Live again.
pub(crate) fn dev_restart_note() -> std::path::PathBuf {
    crate::guardian::guardian_dir().join("dev-restart")
}

/// Starts a fresh Lens because this one can't be trusted any more: the guardian starts it once this
/// one is gone. `why` goes to the logs. Once per run; safe from any thread.
pub(crate) fn restart(app: &tauri::AppHandle, why: &str) {
    restart_as(app, why, Why::Fresh);
}

fn restart_as(app: &tauri::AppHandle, why: &str, kind: Why) {
    // A Quit, sign-out or update already under way finishes as it is: never a restart.
    if leaving() || RESTARTING.swap(true, Ordering::SeqCst) {
        return;
    }
    eprintln!("[Lens UI] {why}; starting a fresh Lens.");
    crate::guardian::log(&format!("{why}; starting a fresh Lens"));
    hand_over(kind);
    // A Quit that can't finish (its pages are dead, or the main thread is stuck) must not leave
    // Lens's windows on screen: end the process, and the guardian puts back what is left.
    let _ = std::thread::Builder::new().name("lens-fresh-start".into()).spawn(|| {
        std::thread::sleep(QUIT_LIMIT);
        eprintln!("[Lens UI] Quit didn't finish in {} s; ending Lens so the guardian can start a fresh one.", QUIT_LIMIT.as_secs());
        crate::guardian::log("quit didn't finish; ending Lens so the guardian starts a fresh one");
        crate::guardian::end_self();
    });
    crate::commands::power::quit_in_background(app);
}

/// Lens is on its way out already: a Quit, or an update whose installer is about to run.
fn leaving() -> bool {
    crate::commands::power::quitting() || crate::commands::power::restored_before_exit()
}

/// Leaves word for whatever starts Lens again once this one is gone: the guardian, or Lens-Live.bat
/// for a development build. With neither, the new Lens is started now and waits for this one to end.
pub(crate) fn hand_over(kind: Why) {
    let dev = std::env::current_exe().is_ok_and(|exe| crate::guardian::relaunch::is_dev_build(&exe));
    if dev {
        // The guardian never starts a development build again (Lens Live runs it from the dev
        // server, which ends with it). Quit anyway: dead windows over the desktop are worse
        // than none, and Lens-Live.bat reads this note and starts Lens Live again.
        let _ = std::fs::create_dir_all(crate::guardian::guardian_dir());
        let _ = std::fs::write(dev_restart_note(), kind.word());
        eprintln!("[Lens UI] This development build quits so Windows is put back. Lens-Live.bat starts it again; otherwise start it by hand.");
        crate::guardian::log("a development build quits (Lens-Live.bat starts it again)");
    }
    if dev || crate::guardian::watching() {
        crate::guardian::relaunch::request(std::process::id(), kind);
        return;
    }
    let said = match crate::guardian::relaunch::start_beside(kind) {
        Ok(pid) => format!("no guardian is watching, so the new Lens ({pid}) was started now and waits for this one"),
        Err(e) => format!("no guardian is watching and a new Lens was not started ({e}); start Lens by hand"),
    };
    eprintln!("[Lens UI] {said}");
    crate::guardian::log(&said);
}

/// Restart Lens, asked for by the person (the tray icon's Restart Lens). When something will start
/// Lens again (the guardian, or Lens-Live.bat for Lens Live), this is [`restart`]: quit first,
/// then a fresh Lens. Without a guardian, quitting would leave Lens closed, so it is the update
/// swap instead (a new Lens takes over from this one).
pub(crate) fn restart_by_hand(app: &tauri::AppHandle) {
    let dev = std::env::current_exe().is_ok_and(|exe| crate::guardian::relaunch::is_dev_build(&exe));
    if dev || crate::guardian::watching() {
        restart_as(app, "Restart Lens (asked for from the tray)", Why::Hand);
        return;
    }
    let app = app.clone();
    let _ = std::thread::Builder::new().name("lens-restart-by-hand".into()).spawn(move || {
        if let Err(e) = crate::source_update::restart_into_build(&app) {
            eprintln!("[Lens UI] Restart Lens: {e}");
        }
    });
}

/// Pure: which of the compositors found is this session's. `session_of` may not know (Lens was
/// not allowed to ask); one compositor on the PC is then this session's.
pub(crate) fn pick_compositor(dwms: &[u32], mine: u32, session_of: impl Fn(u32) -> Option<u32>) -> u32 {
    if let Some(&pid) = dwms.iter().find(|p| session_of(**p) == Some(mine)) {
        return pid;
    }
    if let [only] = dwms {
        if session_of(*only).is_none() {
            return *only;
        }
    }
    0
}

/// The id of this session's dwm.exe (0: none running, or it can't be told).
#[cfg(windows)]
fn compositor_pid() -> u32 {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "ProcessIdToSessionId"]
        fn fs_ProcessIdToSessionId(pid: u32, session: *mut u32) -> i32;
    }
    let opened = |pid: u32| {
        let mut s = u32::MAX;
        // SAFETY: writes one u32.
        (unsafe { fs_ProcessIdToSessionId(pid, &mut s) } != 0).then_some(s)
    };
    let Some(mine) = opened(std::process::id()) else { return 0 };
    // SAFETY: a process snapshot walked with a correctly sized entry, closed before returning.
    let dwms: Vec<u32> = unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return 0 };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut found = Vec::new();
        let mut ok = Process32FirstW(snap, &mut e).is_ok();
        while ok {
            let len = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(e.szExeFile.len());
            if String::from_utf16_lossy(&e.szExeFile[..len]).eq_ignore_ascii_case("dwm.exe") {
                found.push(e.th32ProcessID);
            }
            ok = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
        found
    };
    if dwms.is_empty() {
        return 0;
    }
    // Asking dwm.exe itself needs a handle a Lens that isn't elevated may not get (it runs as
    // its own DWM-n account). The session list answers without opening anything.
    let listed = wts_sessions();
    pick_compositor(&dwms, mine, |pid| opened(pid).or_else(|| listed.iter().find(|(p, _)| *p == pid).map(|(_, s)| *s)))
}

/// Whether process `pid` still runs. Asks about that one id, so it costs next to nothing beside
/// listing every process on the PC. Not being allowed to open it (dwm.exe has its own account)
/// means it is there.
#[cfg(windows)]
fn still_runs(pid: u32) -> bool {
    use windows::Win32::Foundation::{CloseHandle, E_ACCESSDENIED, WAIT_TIMEOUT};
    use windows::Win32::System::Threading::{OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE};
    // SAFETY: a handle opened here is closed here.
    match unsafe { OpenProcess(PROCESS_SYNCHRONIZE, false, pid) } {
        Ok(h) => unsafe {
            let runs = WaitForSingleObject(h, 0) == WAIT_TIMEOUT;
            let _ = CloseHandle(h);
            runs
        },
        Err(e) => e.code() == E_ACCESSDENIED,
    }
}

/// How often every process is listed anyway: the id could have gone to another program.
#[cfg(windows)]
const LIST_EVERY: Duration = Duration::from_secs(60);

/// Every process's (id, session) from the session list, read without opening any of them.
#[cfg(windows)]
fn wts_sessions() -> Vec<(u32, u32)> {
    use std::ffi::c_void;
    #[repr(C)]
    struct WtsProcessInfoW {
        session_id: u32,
        process_id: u32,
        process_name: *mut u16,
        user_sid: *mut c_void,
    }
    #[link(name = "wtsapi32")]
    extern "system" {
        #[link_name = "WTSEnumerateProcessesW"]
        fn fs_WTSEnumerateProcessesW(server: isize, reserved: u32, version: u32, info: *mut *mut WtsProcessInfoW, count: *mut u32) -> i32;
        #[link_name = "WTSFreeMemory"]
        fn fs_WTSFreeMemory(memory: *mut c_void);
    }
    const WTS_CURRENT_SERVER_HANDLE: isize = 0;
    let mut info: *mut WtsProcessInfoW = std::ptr::null_mut();
    let mut count = 0u32;
    // SAFETY: on success Windows hands back `count` entries at `info`, read once and freed with
    // WTSFreeMemory before returning.
    unsafe {
        if fs_WTSEnumerateProcessesW(WTS_CURRENT_SERVER_HANDLE, 0, 1, &mut info, &mut count) == 0 || info.is_null() {
            return Vec::new();
        }
        let out = std::slice::from_raw_parts(info, count as usize).iter().map(|p| (p.process_id, p.session_id)).collect();
        fs_WTSFreeMemory(info.cast());
        out
    }
}

/// Watches for the desktop compositor restarting, and starts a fresh Lens when it does. Once.
pub(crate) fn watch_compositor(app: &tauri::AppHandle) {
    static STARTED: AtomicBool = AtomicBool::new(false);
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    #[cfg(windows)]
    {
        let app = app.clone();
        let _ = std::thread::Builder::new().name("lens-compositor-watch".into()).spawn(move || {
            let mut seen = compositor_pid();
            if seen != 0 {
                eprintln!("[Lens UI] Watching the desktop compositor (dwm.exe {seen}).");
            }
            let mut suspect = 0u32;
            let mut misses = 0u32;
            let mut listed = std::time::Instant::now();
            loop {
                std::thread::sleep(CHECK_EVERY);
                crate::perf_counters::bump(crate::perf_counters::Counter::SafetyChecks);
                if crate::commands::power::quitting() {
                    return;
                }
                if seen != 0 && suspect == 0 && listed.elapsed() < LIST_EVERY && still_runs(seen) {
                    continue;
                }
                listed = std::time::Instant::now();
                let now = compositor_pid();
                if now == 0 {
                    misses += 1;
                    // About a minute without seeing it: say so once, so the log shows this watch
                    // can't help on this PC.
                    if misses == 30 {
                        eprintln!("[Lens UI] Lens can't see the desktop compositor (dwm.exe); it won't notice if the compositor restarts.");
                    }
                    continue;
                }
                misses = 0;
                match watch_step(seen, suspect, now) {
                    WatchStep::Wait => suspect = 0,
                    WatchStep::Learn(pid) => {
                        seen = pid;
                        suspect = 0;
                        eprintln!("[Lens UI] Watching the desktop compositor (dwm.exe {seen}).");
                    }
                    WatchStep::Suspect(pid) => suspect = pid,
                    WatchStep::Restart => {
                        eprintln!("[Lens UI] The desktop compositor restarted (dwm.exe {seen} -> {now}); Lens's windows can't be trusted to draw.");
                        std::thread::sleep(SETTLE);
                        if crate::commands::power::quitting() {
                            return;
                        }
                        restart(&app, "the desktop compositor (dwm.exe) restarted");
                        return;
                    }
                }
            }
        });
    }
    #[cfg(not(windows))]
    let _ = app;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_different_compositor_seen_twice_is_a_restart() {
        assert_eq!(watch_step(0, 0, 240), WatchStep::Learn(240));
        assert_eq!(watch_step(100, 0, 100), WatchStep::Wait);
        assert_eq!(watch_step(100, 0, 0), WatchStep::Wait, "a failed read is not a change");
        assert_eq!(watch_step(100, 0, 240), WatchStep::Suspect(240));
        assert_eq!(watch_step(100, 240, 240), WatchStep::Restart);
        assert_eq!(watch_step(100, 240, 100), WatchStep::Wait, "back to the one we knew: no restart");
        // 2026-12 audit: one failed read, then the same compositor, used to restart Lens.
        let mut seen = 100;
        let mut suspect = 0;
        for now in [100, 0, 100, 100] {
            match watch_step(seen, suspect, now) {
                WatchStep::Restart => panic!("restarted on a failed read"),
                WatchStep::Suspect(p) => suspect = p,
                WatchStep::Learn(p) => seen = p,
                WatchStep::Wait => suspect = 0,
            }
        }
    }

    #[test]
    fn the_session_s_compositor_is_found_even_when_dwm_exe_cant_be_opened() {
        let unknown = |_: u32| None;
        assert_eq!(pick_compositor(&[812], 1, unknown), 812, "one compositor on the PC is ours");
        assert_eq!(pick_compositor(&[812, 990], 1, unknown), 0, "two and no sessions known: can't tell");
        let known = |pid: u32| Some(if pid == 990 { 1 } else { 2 });
        assert_eq!(pick_compositor(&[812, 990], 1, known), 990);
        assert_eq!(pick_compositor(&[812], 1, |_| Some(2)), 0, "another session's compositor");
        assert_eq!(pick_compositor(&[], 1, unknown), 0);
    }

    #[test]
    fn a_new_compositor_is_noticed() {
        assert_eq!(compositor_step(100, 100), Compositor::Same);
        assert_eq!(compositor_step(100, 0), Compositor::Down);
        assert_eq!(compositor_step(100, 240), Compositor::Restarted);
        assert_eq!(compositor_step(0, 240), Compositor::Same, "the first look only learns the id");
    }

    #[test]
    fn a_fresh_lens_goes_through_the_guardian_never_the_update_swap() {
        let me = include_str!("fresh_start.rs").replace("\r\n", "\n");
        let body = &me[me.find("fn restart_as(").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let at = |s: &str| body.find(s).unwrap_or_else(|| panic!("{s} is in restart_as"));
        assert!(at("hand_over(kind)") < at("quit_in_background(app)"), "the guardian knows before Lens goes");
        assert!(at("guardian::end_self()") < at("quit_in_background(app)"), "a stuck Quit can't keep the windows up");
        assert!(at("leaving()") < at("hand_over(kind)"), "a Quit or an update under way finishes as it is");
        let over = &me[me.find("pub(crate) fn hand_over(").unwrap()..];
        let over = &over[..over.find("\n}\n").unwrap()];
        // The guardian starts the new Lens; with no guardian, this one does.
        assert!(over.find("relaunch::request(").unwrap() < over.find("relaunch::start_beside(").unwrap());
        let guard = include_str!("loadguard.rs").replace("\r\n", "\n");
        let gone = &guard[guard.find("pub(crate) fn browser_gone()").unwrap()..];
        let gone = &gone[..gone.find("\n}\n").unwrap()];
        assert!(gone.contains("fresh_start::restart(") && !gone.contains("restart_into_build"));
        let setup = include_str!("setup.rs");
        assert!(setup.contains("crate::app::fresh_start::watch_compositor(&handle);"));
    }
}
