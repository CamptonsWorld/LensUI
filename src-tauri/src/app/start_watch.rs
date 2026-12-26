//! A start that gets stuck doesn't stay stuck (docs/FAILSAFE.md §6).
//!
//! Setup builds the Dock, the Top Bar, the desktop tab and the loading bar one after the other on
//! Lens's main thread, and each build waits inside WebView2 with no time limit. Every other watch
//! (main-thread watch, hang cloak, load guard, the `--quit` listener) starts after those builds,
//! and the guardian's hang check needs a window on screen. So a build that never came back left a
//! Lens with no Dock, no tray icon and no message, which still counted as "Lens is running" for
//! the next launch (CAMPTOP, 2026-12-22: nothing in the log after the first page watchers, and the
//! process was still there two hours later).
//!
//! [`arm`] starts one small thread before the first window. [`step`] names what setup is doing and
//! [`finished`] ends the watch. A start that takes longer than [`START_LIMIT`] (or
//! [`START_LIMIT_LOW_MEMORY`] while Windows is short of memory) is logged with the step it is stuck
//! on, a snapshot goes in the crashes folder, and the process ends with a request for a fresh
//! start: the guardian starts Lens again (within its limits, guardian/relaunch.rs), and after two
//! unfinished starts Lens offers Safe Mode (failsafe/boot.rs).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// The longest a start may take before Lens starts over.
pub(crate) const START_LIMIT: Duration = Duration::from_secs(90);
/// The same while Windows has almost no memory left: everything is slow then, and starting over
/// would not help.
pub(crate) const START_LIMIT_LOW_MEMORY: Duration = Duration::from_secs(240);
/// A start step that took this long gets a line in the log.
const SLOW_STEP: Duration = Duration::from_secs(3);
const TICK: Duration = Duration::from_secs(1);

static FINISHED: AtomicBool = AtomicBool::new(false);
static STEP: Mutex<Option<(String, Instant)>> = Mutex::new(None);

fn swap_step(next: Option<(String, Instant)>) -> Option<(String, Instant)> {
    std::mem::replace(&mut *STEP.lock().unwrap_or_else(|e| e.into_inner()), next)
}

fn log_if_slow(last: Option<(String, Instant)>) {
    if let Some((name, since)) = last.filter(|(_, t)| t.elapsed() >= SLOW_STEP) {
        eprintln!("[Lens UI] Start: {name} took {:.1}s.", since.elapsed().as_secs_f64());
    }
}

/// Setup is about to do `name` (what the log says if it never comes back).
pub(crate) fn step(name: &str) {
    if !FINISHED.load(Ordering::SeqCst) {
        log_if_slow(swap_step(Some((name.to_string(), Instant::now()))));
    }
}

/// Setup is done: the other watches have it from here.
pub(crate) fn finished() {
    FINISHED.store(true, Ordering::SeqCst);
    log_if_slow(swap_step(None));
}

/// Pure: whether a start that has taken `spent` is stuck. `was_short`: Windows was short of memory at
/// some point past the first limit, so this start keeps the longer one: memory that has just come back
/// is what it was waiting for.
pub(crate) fn stuck(spent: Duration, was_short: bool) -> bool {
    spent >= if was_short { START_LIMIT_LOW_MEMORY } else { START_LIMIT }
}

/// Pure: how much of `passed` counts towards the limit. A PC that slept in the middle of a start
/// wakes with a long gap behind it, which says nothing about the start.
pub(crate) fn counted(passed: Duration) -> Duration {
    passed.min(TICK * 3)
}

/// Watches this start. Called once, before the first window is built.
pub(crate) fn arm() {
    step("creating the app");
    let _ = std::thread::Builder::new().name("lens-start-watch".into()).spawn(|| {
        let mut spent = Duration::ZERO;
        let mut last = Instant::now();
        let mut was_short = false;
        loop {
            std::thread::sleep(TICK);
            if FINISHED.load(Ordering::SeqCst) || crate::commands::power::quitting() {
                return;
            }
            spent += counted(last.elapsed());
            last = Instant::now();
            // Memory is only read once the shorter limit has passed.
            if spent >= START_LIMIT {
                was_short |= crate::guardian::relaunch::wait_for_memory(crate::backdrop_guard::commit_free_mb());
                if stuck(spent, was_short) {
                    start_over(spent);
                }
            }
        }
    });
}

/// Ends this Lens so a fresh one can start. Nothing here may wait on the main thread, which is the
/// one that is stuck.
fn start_over(spent: Duration) {
    let on = STEP.lock().unwrap_or_else(|e| e.into_inner()).as_ref().map(|(n, t)| (n.clone(), t.elapsed()));
    let what = on.map_or_else(|| "an unnamed step".to_string(), |(n, d)| format!("{n}, for {}s", d.as_secs()));
    let line = format!("Lens was still starting after {}s (it was {what})", spent.as_secs());
    // It came up at the last moment after all.
    if FINISHED.load(Ordering::SeqCst) {
        return;
    }
    eprintln!("[Lens UI] {line}; starting over.");
    crate::tester::log("error", "start", &line);
    crate::guardian::log(&format!("{line}; ending it so a fresh Lens can start"));
    // Word first: a fresh Lens follows however this one ends.
    crate::app::fresh_start::hand_over(crate::guardian::relaunch::Why::Stuck);
    // A snapshot shows which call it waits in, the only way to find out why. Another process takes it
    // and ends this one: taking it stops every thread here, so from inside it could wait for ever on
    // a lock one of them holds. A normal exit could too.
    let _ = crate::failsafe::call::with_timeout("Ending a stuck start", Duration::from_secs(10), crate::guardian::end_from_outside);
    crate::guardian::end_self();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_start_gets_its_time_and_more_when_memory_is_short() {
        assert!(!stuck(Duration::from_secs(60), false));
        assert!(stuck(START_LIMIT, false));
        assert!(!stuck(START_LIMIT, true));
        assert!(stuck(START_LIMIT_LOW_MEMORY, true));
        assert!(!crate::guardian::relaunch::wait_for_memory(None), "memory that can't be read is no reason to wait longer");
    }

    #[test]
    fn a_pc_that_slept_during_the_start_is_not_a_stuck_start() {
        assert_eq!(counted(Duration::from_millis(1002)), Duration::from_millis(1002));
        assert!(counted(Duration::from_secs(8 * 3600)) <= Duration::from_secs(3));
    }

    #[test]
    fn the_watch_runs_from_before_the_first_window_until_setup_is_done() {
        let lib = include_str!("../lib.rs").replace("\r\n", "\n");
        let at = |s: &str| lib.find(s).unwrap_or_else(|| panic!("{s} not in lib.rs"));
        assert!(at("app::safe_start::begin(") < at("start_watch::arm()"), "never while the Safe Mode question is open");
        assert!(at("start_watch::arm()") < at("tauri::Builder::default()"), "before any window is built");
        assert!(at("page_share::build_desktop_windows(") < at("start_watch::finished()"));
        let me = include_str!("start_watch.rs").replace("\r\n", "\n");
        let over = &me[me.find("fn start_over(").unwrap()..];
        let over = &over[..over.find("\n}\n").unwrap()];
        assert!(!over.contains("process::exit") && !over.contains("run_on_main_thread"));
        assert!(over.find("hand_over(").unwrap() < over.find("end_from_outside").unwrap(), "a fresh Lens follows even if the snapshot hangs");
        assert!(!over.contains("write_minidump"), "never of itself");
    }
}
