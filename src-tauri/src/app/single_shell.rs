//! One Lens shell per Windows session.
//!
//! Nothing stopped a second `lens-ui.exe` from starting a whole second shell: on CAMPTOP
//! (2026-12-05) Explorer restarted, the person opened Lens, and "Start with Windows" started
//! another copy 88 seconds later. Two Top Bars, two Docks on every display, and each copy's Dock
//! hid behind the other copy's windows (its overlap check skips only its own process), so the
//! Dock "disappeared while Lens Browser was open".
//!
//! The first shell holds a named mutex for its whole life. A later launch waits a few seconds
//! for it (a restart starts the new Lens while the old one is still closing) and, if the first
//! is still there, hands over and exits: a launch the person made asks the running Lens to
//! bring Lens Browser forward; "Start with Windows" just exits.

/// The mutex name, per session (`Local\`), so two people signed in each get their own Lens.
pub(crate) const MUTEX_NAME: &str = "Local\\LensUI.Shell.v1";

/// How long a new launch waits for an older Lens to finish closing (a restart or an update).
pub(crate) const HANDOVER_WAIT_MS: u32 = 12_000;

/// What a launch does once it knows whether another shell holds the mutex.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Verdict {
    /// No other shell (or it closed while we waited): carry on starting Lens.
    Start,
    /// Another shell is running: exit, after asking it to come forward if `wake` is set.
    Exit { wake: bool },
}

/// Pure: the decision, from what the mutex said and how Lens was started.
pub(crate) fn verdict(other_shell_still_running: bool, autostart: bool, bypass: bool) -> Verdict {
    if bypass || !other_shell_still_running {
        Verdict::Start
    } else {
        Verdict::Exit { wake: !autostart }
    }
}

/// `LENS_ALLOW_SECOND_SHELL=1` lets test rigs run two copies on purpose.
fn bypassed() -> bool {
    std::env::var("LENS_ALLOW_SECOND_SHELL").map(|v| v == "1").unwrap_or(false)
}

/// This Lens was started by a running Lens to replace it (Restart, Restart to update).
fn swapping_in() -> bool {
    std::env::var_os(crate::source_update::SWAP_FROM_PID_ENV).is_some()
}

fn started_by_windows() -> bool {
    std::env::args().skip(1).any(|a| a.eq_ignore_ascii_case("--autostart"))
}

/// Called in `run()` before anything touches the desktop. Returns an exit code when this copy
/// must not start a second shell.
pub(crate) fn early_exit_code() -> Option<i32> {
    let other = !claim();
    match verdict(other, started_by_windows(), bypassed()) {
        Verdict::Start => None,
        Verdict::Exit { wake } => {
            eprintln!("[Lens UI] Lens is already running in this session; this copy exits (wake: {wake}).");
            if wake {
                // Bring Lens Browser forward in the running Lens, like its Start menu shortcut.
                let req = serde_json::json!({ "v": 1, "action": "browser_open" });
                let _ = crate::bridge::ipc::send(crate::bridge::protocol::Origin::Cli, &req);
            }
            Some(0)
        }
    }
}

/// Takes the mutex for this process's life. False when another shell keeps it past the wait.
#[cfg(windows)]
fn claim() -> bool {
    use windows::core::HSTRING;
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS, WAIT_ABANDONED, WAIT_OBJECT_0};
    use windows::Win32::System::Threading::{CreateMutexW, WaitForSingleObject};
    let name = HSTRING::from(MUTEX_NAME);
    let Ok(handle) = (unsafe { CreateMutexW(None, true, &name) }) else {
        // No mutex at all (should not happen): never block Lens from starting.
        return true;
    };
    let existed = unsafe { GetLastError() } == ERROR_ALREADY_EXISTS;
    if existed && swapping_in() {
        // Restart and Restart to update start this Lens while the old one is still up: the old
        // one waits for this one to be ready before it exits (source_update::restart_into_build).
        // Start now and take the mutex over in the background once the old Lens has gone.
        let raw = handle.0 as isize;
        std::thread::spawn(move || {
            let h = windows::Win32::Foundation::HANDLE(raw as *mut _);
            let _ = unsafe { WaitForSingleObject(h, windows::Win32::System::Threading::INFINITE) };
            // A mutex belongs to the thread that took it, and is let go when that thread ends:
            // this one stays (parked) for the life of Lens.
            loop {
                std::thread::park();
            }
        });
        return true;
    }
    let owned = if existed {
        // Another shell made it: wait for it to close (a restart), or give up.
        let r = unsafe { WaitForSingleObject(handle, HANDOVER_WAIT_MS) };
        r == WAIT_OBJECT_0 || r == WAIT_ABANDONED
    } else {
        true
    };
    // The handle is never closed: the mutex is held until this process ends, and Windows
    // releases it then, even after a crash.
    let _ = handle;
    owned
}

#[cfg(not(windows))]
fn claim() -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_shell_starts() {
        assert_eq!(verdict(false, false, false), Verdict::Start);
        assert_eq!(verdict(false, true, false), Verdict::Start);
    }

    #[test]
    fn a_second_shell_exits_and_a_manual_launch_wakes_the_first() {
        assert_eq!(verdict(true, false, false), Verdict::Exit { wake: true });
        assert_eq!(verdict(true, true, false), Verdict::Exit { wake: false });
    }

    #[test]
    fn test_rigs_may_run_two() {
        assert_eq!(verdict(true, true, true), Verdict::Start);
    }

    #[test]
    fn the_name_is_per_session() {
        assert!(MUTEX_NAME.starts_with("Local\\"));
    }
}
