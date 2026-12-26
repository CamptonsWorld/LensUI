//! Starting a thread without risking Lens (docs/FAILSAFE.md §3).
//!
//! `std::thread::spawn` panics when Windows won't give the process another thread (a PC out of
//! memory, a process at its limit), and a panic on the main thread or in a Windows callback ends
//! Lens. Most of Lens's threads are small jobs: an open, a refresh, a sound. One of those not
//! running is a job that didn't happen, not a reason to lose the Dock.

use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::thread::JoinHandle;

static REFUSED: AtomicU32 = AtomicU32::new(0);

/// Runs `f` on a thread of its own and says whether it started. When Windows refuses the thread the
/// job is dropped, with a line in the log that says where it was asked for. Use this instead of
/// `std::thread::spawn`; [`start`] when the job's answer is wanted.
#[track_caller]
pub(crate) fn spawn<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> bool {
    start(f).is_some()
}

/// [`spawn`] for a job with a mark that says one is running, set by the caller just before. When
/// Windows refuses the thread the mark comes off again, or the job could never be started again.
#[track_caller]
pub(crate) fn spawn_marked<T: Send + 'static>(mark: &'static AtomicBool, f: impl FnOnce() -> T + Send + 'static) -> bool {
    let started = start(f).is_some();
    if !started {
        mark.store(false, Ordering::SeqCst);
    }
    started
}

/// Like [`spawn`], with the handle to wait on. None when Windows refused the thread.
#[track_caller]
pub(crate) fn start<T: Send + 'static>(f: impl FnOnce() -> T + Send + 'static) -> Option<JoinHandle<T>> {
    match std::thread::Builder::new().spawn(f) {
        Ok(h) => Some(h),
        Err(e) => {
            // Said a few times, not for every one: a PC in this state refuses many.
            if REFUSED.fetch_add(1, Ordering::Relaxed) < 20 {
                let at = std::panic::Location::caller();
                eprintln!("[Lens failsafe] Windows wouldn't start a thread ({e}); skipped the job at {}:{}.", at.file(), at.line());
            }
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_job_runs_on_its_own_thread() {
        let (tx, rx) = std::sync::mpsc::channel();
        let here = std::thread::current().id();
        assert!(spawn(move || tx.send(std::thread::current().id()).unwrap()));
        assert_ne!(rx.recv_timeout(std::time::Duration::from_secs(5)).unwrap(), here);
    }

    #[test]
    fn no_job_is_started_in_a_way_that_can_end_lens() {
        fn walk(dir: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
            for e in std::fs::read_dir(dir).unwrap().flatten() {
                let p = e.path();
                if p.is_dir() {
                    if p.file_name().is_some_and(|n| n != "tests") {
                        walk(&p, out);
                    }
                } else if p.extension().is_some_and(|x| x == "rs") {
                    out.push(p);
                }
            }
        }
        let mut files = Vec::new();
        walk(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut files);
        let mut offenders = Vec::new();
        for p in files {
            let text = std::fs::read_to_string(&p).unwrap_or_default().replace("\r\n", "\n");
            // Test modules may start plain threads. Each runs from its `mod` line to the next `}` in
            // the first column.
            let (mut in_tests, mut marked) = (false, false);
            for (i, l) in text.lines().enumerate() {
                if in_tests {
                    in_tests = l != "}";
                    continue;
                }
                in_tests = marked && l.starts_with("mod ") && l.ends_with('{');
                marked = l == "#[cfg(test)]" || (marked && l.starts_with("#["));
                let plain = l.replace(concat!("failsafe::thread::", "spawn("), "").contains(concat!("thread::", "spawn("));
                if plain && !l.trim_start().starts_with("//") {
                    offenders.push(format!("{}:{}", p.display(), i + 1));
                }
            }
        }
        assert!(offenders.is_empty(), "use crate::failsafe::thread::spawn: {offenders:#?}");
    }
}
