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

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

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

/// Pure: `seen` is the dwm.exe id seen last (0: none yet), `now` the one running now (0: none).
pub(crate) fn compositor_step(seen: u32, now: u32) -> Compositor {
    match (seen, now) {
        (_, 0) => Compositor::Down,
        (0, _) => Compositor::Same, // the first look, or back from Down: handled by the caller
        (a, b) if a == b => Compositor::Same,
        _ => Compositor::Restarted,
    }
}

/// Starts a fresh Lens: the guardian starts it once this one is gone. `why` goes to the logs.
/// Once per run; safe from any thread.
pub(crate) fn restart(app: &tauri::AppHandle, why: &str) {
    if RESTARTING.swap(true, Ordering::SeqCst) {
        return;
    }
    eprintln!("[Lens UI] {why}; starting a fresh Lens.");
    crate::guardian::log(&format!("{why}; starting a fresh Lens"));
    crate::guardian::relaunch::request(std::process::id());
    // A Quit that can't finish (its pages are dead, or the main thread is stuck) must not leave
    // Lens's windows on screen: end the process, and the guardian puts back what is left.
    let _ = std::thread::Builder::new().name("lens-fresh-start".into()).spawn(|| {
        std::thread::sleep(QUIT_LIMIT);
        eprintln!("[Lens UI] Quit didn't finish in {} s; ending Lens so the guardian can start a fresh one.", QUIT_LIMIT.as_secs());
        crate::guardian::log("quit didn't finish; ending Lens so the guardian starts a fresh one");
        std::process::exit(3);
    });
    crate::commands::power::quit_in_background(app);
}

/// The id of this session's dwm.exe (0: none running).
#[cfg(windows)]
fn compositor_pid() -> u32 {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "ProcessIdToSessionId"]
        fn fs_ProcessIdToSessionId(pid: u32, session: *mut u32) -> i32;
    }
    let session_of = |pid: u32| {
        let mut s = u32::MAX;
        // SAFETY: writes one u32.
        (unsafe { fs_ProcessIdToSessionId(pid, &mut s) } != 0).then_some(s)
    };
    let Some(mine) = session_of(std::process::id()) else { return 0 };
    // SAFETY: a process snapshot walked with a correctly sized entry, closed before returning.
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else { return 0 };
        let mut e = PROCESSENTRY32W { dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32, ..Default::default() };
        let mut found = 0;
        let mut ok = Process32FirstW(snap, &mut e).is_ok();
        while ok {
            let len = e.szExeFile.iter().position(|c| *c == 0).unwrap_or(e.szExeFile.len());
            if String::from_utf16_lossy(&e.szExeFile[..len]).eq_ignore_ascii_case("dwm.exe") && session_of(e.th32ProcessID) == Some(mine) {
                found = e.th32ProcessID;
                break;
            }
            ok = Process32NextW(snap, &mut e).is_ok();
        }
        let _ = CloseHandle(snap);
        found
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
            let mut was_down = false;
            loop {
                std::thread::sleep(CHECK_EVERY);
                if crate::commands::power::quitting() {
                    return;
                }
                let now = compositor_pid();
                match compositor_step(seen, now) {
                    Compositor::Same if !(was_down && now != 0) => {
                        if seen == 0 {
                            seen = now;
                        }
                    }
                    Compositor::Down => {
                        if !was_down {
                            eprintln!("[Lens UI] The desktop compositor (dwm.exe) is gone; waiting for Windows to start it again.");
                        }
                        was_down = true;
                    }
                    _ => {
                        eprintln!("[Lens UI] The desktop compositor restarted (dwm.exe {seen} -> {now}); Lens's windows can't be trusted to draw.");
                        std::thread::sleep(SETTLE);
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
    fn a_new_compositor_is_noticed() {
        assert_eq!(compositor_step(100, 100), Compositor::Same);
        assert_eq!(compositor_step(100, 0), Compositor::Down);
        assert_eq!(compositor_step(100, 240), Compositor::Restarted);
        assert_eq!(compositor_step(0, 240), Compositor::Same, "the first look only learns the id");
    }

    #[test]
    fn a_fresh_lens_goes_through_the_guardian_never_the_update_swap() {
        let me = include_str!("fresh_start.rs").replace("\r\n", "\n");
        let body = &me[me.find("pub(crate) fn restart(").unwrap()..];
        let body = &body[..body.find("\n}\n").unwrap()];
        let at = |s: &str| body.find(s).unwrap_or_else(|| panic!("{s} is in restart"));
        assert!(at("relaunch::request(") < at("quit_in_background(app)"), "the guardian knows before Lens goes");
        assert!(at("std::process::exit(") < at("quit_in_background(app)"), "a stuck Quit can't keep the windows up");
        let guard = include_str!("loadguard.rs").replace("\r\n", "\n");
        let gone = &guard[guard.find("pub(crate) fn browser_gone()").unwrap()..];
        let gone = &gone[..gone.find("\n}\n").unwrap()];
        assert!(gone.contains("fresh_start::restart(") && !gone.contains("restart_into_build"));
        let setup = include_str!("setup.rs");
        assert!(setup.contains("crate::app::fresh_start::watch_compositor(&handle);"));
    }
}
