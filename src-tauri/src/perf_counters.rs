//! Wake-up counters for Lens's long-lived threads (docs/plans/performance.md, Wave B).
//!
//! Each thread bumps its own counter once per wake-up (a pass, a message, a hook callback). The
//! window-state thread writes the totals and the rate since the last line to lens.log every 60 s,
//! and the Tester's environment report carries them, so traces from a PC can compare builds.

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

/// One counter per long-lived thread. Add a variant and a name to count another one.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Counter {
    /// The 65 ms Dock and Top Bar watcher (app/watcher.rs): one per pass.
    Watcher,
    /// The window-state thread (window_store.rs): one per WinEvent callback or message.
    WindowStore,
    /// The window list's debounce worker (win_events.rs): one per wake.
    WindowList,
    /// The tiler's event and re-tile workers (win_tiler.rs): one per event or wake.
    Tiler,
    /// The window buttons engine's message loop (win_caption_engine.rs): one per message.
    CaptionEngine,
    /// The watcher's stall supervisor (app/watcher.rs): one per check.
    StallSupervisor,
    /// The other workers that sleep until there is work (`wake::park`: the key and input
    /// watchers, Lens Magic's ticker, the styling refresh, hot corners, pets) and the desktop row
    /// and widgets, together: one per wake. The window list and the tiler count their own.
    IdleWorkers,
    /// Lens's own safety checks, together: the load guard, the hang cloak, the main-thread and
    /// compositor watches and the wallpaper watch. One per look.
    SafetyChecks,
}

const NAMES: [&str; 8] =
    ["watcher", "window-store", "window-list", "tiler", "caption-engine", "stall-supervisor", "idle-workers", "safety-checks"];

static COUNTS: [AtomicU64; 8] = [
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
    AtomicU64::new(0),
];

/// Counts one wake-up of `c`'s thread. One relaxed atomic add: cheap enough for a hook callback.
#[inline]
pub(crate) fn bump(c: Counter) {
    COUNTS[c as usize].fetch_add(1, Ordering::Relaxed);
}

/// Every counter by name, totals since Lens started.
pub(crate) fn totals() -> Vec<(&'static str, u64)> {
    NAMES.iter().zip(COUNTS.iter()).map(|(n, c)| (*n, c.load(Ordering::Relaxed))).collect()
}

/// Pure: one log line from two readings `secs` apart: "name total (rate/s)" per counter.
pub(crate) fn line(prev: &[(&'static str, u64)], now: &[(&'static str, u64)], secs: f64) -> String {
    let secs = if secs > 0.0 { secs } else { 1.0 };
    now.iter()
        .map(|(name, total)| {
            let before = prev.iter().find(|(n, _)| n == name).map(|(_, v)| *v).unwrap_or(0);
            format!("{} {} ({:.1}/s)", name, total, total.saturating_sub(before) as f64 / secs)
        })
        .collect::<Vec<_>>()
        .join(", ")
}

/// Why a watcher pass didn't park (app/watcher.rs, `park_blocker`), in the order it checks.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Held {
    /// A mouse button went down or is held.
    Clicked,
    /// Something inside the pass is open, moving or waiting out a delay.
    Busy,
    /// One of the loop's own delays (reveal, leave, idle, away) is running.
    Timers,
    /// The pointer rests near a screen edge.
    Edge,
    /// The pointer moved in the last 250 ms.
    Moving,
}

const HELD_NAMES: [&str; 5] = ["clicked", "busy", "timers", "edge", "moving"];

static HELD: [AtomicU64; 5] = [AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0), AtomicU64::new(0)];

/// Counts one watcher pass that couldn't park, and why.
#[inline]
pub(crate) fn held(why: Held) {
    HELD[why as usize].fetch_add(1, Ordering::Relaxed);
}

/// Pure: " · watcher held: busy 12, edge 700" from two readings (the passes in between), or ""
/// when every pass in between could park.
pub(crate) fn held_line(prev: &[u64; 5], now: &[u64; 5]) -> String {
    let parts: Vec<String> = HELD_NAMES
        .iter()
        .zip(prev.iter().zip(now.iter()))
        .filter_map(|(name, (a, b))| (b > a).then(|| format!("{} {}", name, b - a)))
        .collect();
    if parts.is_empty() {
        String::new()
    } else {
        format!(" · watcher held: {}", parts.join(", "))
    }
}

fn held_totals() -> [u64; 5] {
    std::array::from_fn(|i| HELD[i].load(Ordering::Relaxed))
}

/// When the counting began, so the first line's rate covers the time it counted.
static BEGAN: OnceLock<Instant> = OnceLock::new();

/// The window-state thread is up: the first line counts from here.
pub(crate) fn begin() {
    let _ = BEGAN.set(Instant::now());
}

/// Writes one line to lens.log (stderr) and the Tester log at debug level. Called every 60 s;
/// `more` goes at the end of it.
pub(crate) fn log_now(more: &str) {
    static LAST: Mutex<Option<(Instant, Vec<(&'static str, u64)>)>> = Mutex::new(None);
    let now = totals();
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    let (secs, prev) = match last.as_ref() {
        Some((at, prev)) => (at.elapsed().as_secs_f64(), prev.clone()),
        None => (BEGAN.get().map_or(0.0, |t| t.elapsed().as_secs_f64()), Vec::new()),
    };
    static LAST_HELD: Mutex<[u64; 5]> = Mutex::new([0; 5]);
    let held_now = held_totals();
    let mut held_prev = LAST_HELD.lock().unwrap_or_else(|e| e.into_inner());
    let text = format!("{}{}{more}", line(&prev, &now, secs), held_line(&held_prev, &held_now));
    *held_prev = held_now;
    eprintln!("[Lens Perf] wake-ups: {}", text);
    crate::tester::log("debug", "perf", &format!("Wake-ups: {}", text));
    *last = Some((Instant::now(), now));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_gives_totals_and_the_rate_since_the_last_one() {
        let prev = vec![("watcher", 100), ("tiler", 0)];
        let now = vec![("watcher", 1_000), ("tiler", 30)];
        assert_eq!(line(&prev, &now, 60.0), "watcher 1000 (15.0/s), tiler 30 (0.5/s)");
    }

    #[test]
    fn the_first_line_covers_the_time_since_counting_began() {
        // A minute of counting, with no line before it: a rate, not the whole total as one.
        let now = vec![("watcher", 900)];
        assert_eq!(line(&[], &now, 60.0), "watcher 900 (15.0/s)");
        begin();
        assert!(BEGAN.get().is_some());
    }

    #[test]
    fn every_counter_has_a_name() {
        assert_eq!(NAMES[Counter::IdleWorkers as usize], "idle-workers");
        assert_eq!(NAMES[Counter::StallSupervisor as usize], "stall-supervisor");
        assert_eq!(NAMES[Counter::SafetyChecks as usize], "safety-checks");
        assert_eq!(totals().len(), COUNTS.len());
    }

    #[test]
    fn the_held_line_names_only_what_held_the_watcher_since_the_last_line() {
        assert_eq!(held_line(&[0; 5], &[0; 5]), "");
        assert_eq!(held_line(&[3, 10, 0, 5, 1], &[3, 22, 0, 705, 1]), " · watcher held: busy 12, edge 700");
        assert_eq!(held_line(&[0; 5], &[1, 0, 0, 0, 2]), " · watcher held: clicked 1, moving 2");
        assert_eq!(HELD_NAMES[Held::Edge as usize], "edge");
        assert_eq!(HELD_NAMES[Held::Moving as usize], "moving");
    }

    #[test]
    fn bumps_add_up() {
        let before = totals().iter().find(|(n, _)| *n == "stall-supervisor").unwrap().1;
        bump(Counter::StallSupervisor);
        bump(Counter::StallSupervisor);
        let after = totals().iter().find(|(n, _)| *n == "stall-supervisor").unwrap().1;
        assert!(after >= before + 2);
    }
}
