//! Idle workers sleep until there is work instead of waking on a timer (docs/plans/performance.md,
//! Wave A). A worker registers itself, parks when it has nothing to do, and whoever gives it work
//! wakes it. A wake that arrives before the worker parks is kept (park/unpark token), so none is lost.

use std::sync::Mutex;
use std::thread::{self, Thread};

pub struct Sleeper {
    thread: Mutex<Option<Thread>>,
}

impl Sleeper {
    pub const fn new() -> Self {
        Self { thread: Mutex::new(None) }
    }

    /// Call from the worker thread before its loop (a later worker replaces an earlier one).
    pub fn register(&self) {
        *self.thread.lock().unwrap_or_else(|e| e.into_inner()) = Some(thread::current());
    }

    /// Wakes the worker (no-op before it registered: it checks for work before its first park).
    pub fn wake(&self) {
        if let Some(t) = self.thread.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
            t.unpark();
        }
    }
}

/// Parks the calling worker until woken (spurious returns are possible; callers re-check).
/// Each return counts as one wake-up of the idle workers (perf_counters). A worker with a
/// counter of its own parks with `std::thread::park` and counts there.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn park() {
    thread::park();
    crate::perf_counters::bump(crate::perf_counters::Counter::IdleWorkers);
}

/// Wakes a server thread blocked in `accept()` by connecting to it once; the accept loop then
/// sees its stop flag and ends. Servers use blocking accepts instead of polling with sleeps.
pub fn nudge_listener(addr: std::net::SocketAddr) {
    if addr.port() == 0 {
        return;
    }
    if let Err(e) = std::net::TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(1_000)) {
        eprintln!("[Lens UI] Could not wake the server on {addr} to stop it: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::Sleeper;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use std::time::Duration;

    #[test]
    fn a_nudge_unblocks_a_blocking_accept() {
        let l = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let addr = l.local_addr().unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let s2 = stop.clone();
        let h = std::thread::spawn(move || {
            while !s2.load(Ordering::SeqCst) {
                let _ = l.accept();
            }
        });
        std::thread::sleep(Duration::from_millis(20));
        stop.store(true, Ordering::SeqCst);
        super::nudge_listener(addr);
        h.join().unwrap();
    }

    #[test]
    fn a_wake_reaches_a_parked_worker() {
        static S: Sleeper = Sleeper::new();
        let done = Arc::new(AtomicBool::new(false));
        let d = done.clone();
        let (tx, rx) = std::sync::mpsc::channel();
        let h = std::thread::spawn(move || {
            S.register();
            tx.send(()).unwrap();
            while !d.load(Ordering::SeqCst) {
                super::park();
            }
        });
        rx.recv().unwrap();
        std::thread::sleep(Duration::from_millis(20));
        done.store(true, Ordering::SeqCst);
        S.wake();
        h.join().unwrap();
    }
}
