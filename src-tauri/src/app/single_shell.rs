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
/// The same for a Lens that was started to replace one on its way out (guardian::relaunch): longer
/// than the longest that one may take to quit (fresh_start::QUIT_LIMIT).
pub(crate) const RESTART_WAIT_MS: u32 = 40_000;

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

/// This Lens was started because the last one stopped or had to go.
fn started_again() -> bool {
    std::env::var_os(crate::guardian::relaunch::RELAUNCHED_ENV).is_some()
}

/// Called in `run()` before anything touches the desktop. Returns an exit code when this copy
/// must not start a second shell.
pub(crate) fn early_exit_code() -> Option<i32> {
    let other = !claim();
    match verdict(other, started_by_windows() || started_again(), bypassed()) {
        Verdict::Start => {
            // The guardian has seen to this for the Lens it starts; a Lens started without one, or by
            // Lens Live, does it here.
            if started_again() {
                crate::guardian::relaunch::clear_webviews(crate::guardian::relaunch::started_by());
            }
            None
        }
        Verdict::Exit { wake } => {
            // A launch the person made of a *different* Lens (a second install, a test copy, a
            // build) while another runs: handing over would open the running Lens's Browser and
            // this copy would seem to do nothing (CAMPTOP 2026-12-12: "Run Lens UI" after a test
            // install did not open the first-run setup). Say which Lens runs and offer to switch.
            if wake {
                if let Some(other) = other_copy(&running_lens_paths()) {
                    if ask_to_switch(&other) {
                        let o = crate::guardian::handback::request_quit(crate::guardian::handback::QUIT_WAIT);
                        eprintln!("[Lens UI] Switching from the Lens at {}: {o:?}", other.display());
                        if claim() {
                            return None;
                        }
                        eprintln!("[Lens UI] The other Lens did not close in time; this copy exits.");
                    }
                    return Some(0);
                }
                // The same Lens, and it has stopped answering: opening it again used to do nothing
                // at all. Offer to close it and start this one.
                if let Some(pid) = frozen_lens() {
                    if ask_to_close_frozen() && frozen_lens() == Some(pid) {
                        crate::guardian::log(&format!("closing Lens {pid}, which stopped responding (the person started Lens again and said yes)"));
                        crate::guardian::end_lens(pid);
                        if claim() {
                            // What it hung on may be WebView2, and this Lens would join it.
                            crate::guardian::relaunch::clear_webviews(pid);
                            return None;
                        }
                        eprintln!("[Lens UI] The Lens that stopped responding could not be closed; this copy exits.");
                    }
                    return Some(0);
                }
            }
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

/// Pure: the running Lens lives in another folder than this copy. `running` holds the exe paths
/// of the other lens-ui.exe processes, this copy's own path first.
pub(crate) fn other_copy(running: &(Option<std::path::PathBuf>, Vec<std::path::PathBuf>)) -> Option<std::path::PathBuf> {
    let (own, others) = running;
    let own = own.as_ref()?;
    let same = |p: &std::path::PathBuf| p.to_string_lossy().eq_ignore_ascii_case(&own.to_string_lossy());
    if others.is_empty() || others.iter().any(same) {
        // The same Lens (a second click on its shortcut): hand over as before.
        return None;
    }
    others.first().cloned()
}

/// This copy's exe, and every other lens-ui.exe running for anyone this process can see.
fn running_lens_paths() -> (Option<std::path::PathBuf>, Vec<std::path::PathBuf>) {
    let own = std::env::current_exe().ok();
    let me = sysinfo::Pid::from_u32(std::process::id());
    let mut sys = sysinfo::System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    let others = sys
        .processes()
        .iter()
        .filter(|(pid, p)| **pid != me && p.name().to_string_lossy().eq_ignore_ascii_case("lens-ui.exe"))
        .filter_map(|(_, p)| p.exe().map(|e| e.to_path_buf()))
        .collect();
    (own, others)
}

/// The running Lens, if its windows have stopped answering. Asked twice, so one slow moment is not a
/// freeze.
fn frozen_lens() -> Option<u32> {
    let pid = crate::guardian::frozen_lens()?;
    std::thread::sleep(std::time::Duration::from_millis(500));
    (crate::guardian::frozen_lens() == Some(pid)).then_some(pid)
}

/// Asks whether to close the other Lens and start this one. Yes = switch.
fn ask_to_switch(other: &std::path::Path) -> bool {
    ask(&format!(
        "Another Lens is already running, from\n{}\n\nOnly one Lens runs at a time. Close that Lens and start this one?\n\nIt puts Windows back as it closes; your settings stay.",
        other.display()
    ))
}

/// Asks whether to close a Lens that has stopped answering, so this one can start.
fn ask_to_close_frozen() -> bool {
    ask("Lens is running but isn't responding.\n\nClose it and start Lens again? Every window it changed goes back to normal; your settings stay.")
}

/// A Yes or No question in a Windows message box. True = Yes.
#[cfg(windows)]
fn ask(text: &str) -> bool {
    use windows::core::HSTRING;
    use windows::Win32::UI::WindowsAndMessaging::{
        MessageBoxW, IDYES, MB_ICONQUESTION, MB_SETFOREGROUND, MB_TOPMOST, MB_YESNO,
    };
    let r = unsafe {
        MessageBoxW(None, &HSTRING::from(text), &HSTRING::from("Lens"), MB_YESNO | MB_ICONQUESTION | MB_TOPMOST | MB_SETFOREGROUND)
    };
    r == IDYES
}

#[cfg(not(windows))]
fn ask(_text: &str) -> bool {
    false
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
        crate::failsafe::thread::spawn(move || {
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
        let r = unsafe { WaitForSingleObject(handle, if started_again() { RESTART_WAIT_MS } else { HANDOVER_WAIT_MS }) };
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
    fn a_lens_from_another_folder_is_named_and_the_same_lens_is_not() {
        use std::path::PathBuf;
        let me = PathBuf::from(r"C:\Users\you\AppData\Local\Lens UI\Test\lens-ui.exe");
        let live = PathBuf::from(r"C:\dev\LensUI\target\release\lens-ui.exe");
        assert_eq!(other_copy(&(Some(me.clone()), vec![live.clone()])), Some(live.clone()));
        // A second click on the same Lens's shortcut: hand over quietly, as before.
        let same = PathBuf::from(r"c:\users\you\appdata\local\lens ui\test\LENS-UI.EXE");
        assert_eq!(other_copy(&(Some(me.clone()), vec![same])), None);
        // Nothing found (the running Lens's path could not be read): as before.
        assert_eq!(other_copy(&(Some(me), vec![])), None);
        assert_eq!(other_copy(&(None, vec![live])), None);
    }

    #[test]
    fn a_lens_started_to_replace_another_waits_out_its_quit() {
        assert!(u128::from(RESTART_WAIT_MS) > crate::app::fresh_start::QUIT_LIMIT.as_millis() * 2);
        let me = include_str!("single_shell.rs").replace("\r\n", "\n");
        let early = &me[me.find("fn early_exit_code()").unwrap()..];
        let early = &early[..early.find("\n}\n").unwrap()];
        // The variable is read here and taken away later in run(), so the order matters.
        let lib = include_str!("../lib.rs");
        assert!(lib.find("single_shell::early_exit_code()").unwrap() < lib.find("relaunch::take_why()").unwrap());
        // A frozen Lens is offered before this copy hands over and exits.
        assert!(early.find("frozen_lens()").unwrap() < early.find("browser_open").unwrap());
    }

    #[test]
    fn the_name_is_per_session() {
        assert!(MUTEX_NAME.starts_with("Local\\"));
    }
}
