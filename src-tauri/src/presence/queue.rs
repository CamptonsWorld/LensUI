//! Ordering, timing and stop state for presence steps. Pure (time is passed in).
//!
//! - Steps are numbered in order (`seq`) and grouped into runs per actor; a run ends after
//!   `RUN_IDLE_MS` without steps or an explicit `end_run`.
//! - Each shown step gets `wait_ms ≤ LEAD_MS`: the caller waits that long so the visual leads the
//!   action. If the overlay is still busy with an earlier step, the new step is marked `catch_up`
//!   (no travel, short animation) instead of making the action wait longer.
//! - `stop_all` cancels active runs; that actor's further steps return Stopped for `STOP_HOLD_MS`.
//! - An outside app that is thinking has no active run, so Stop also reaches every outside app
//!   heard from in the last `HEARD_MS`: its next call is refused whenever it comes (within the same
//!   time), and the hold starts from there. The app always hears "stopped" at least once.

use std::collections::HashMap;

use super::StepKind;

pub const LEAD_MS: u32 = 150;
pub const STEP_MS: u32 = 450;
pub const CATCH_UP_MS: u32 = 160;
pub const RUN_IDLE_MS: u64 = 5_000;
pub const STOP_HOLD_MS: u64 = 10_000;
/// How long an outside app that has gone quiet still counts as at work, for Stop.
pub const HEARD_MS: u64 = 10 * 60_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Slot {
    pub wait_ms: u32,
    pub catch_up: bool,
}

#[derive(Debug, Default)]
struct RunState {
    run: u64,
    steps: u32,
    last_ms: u64,
    /// When its last step was announced. [`Queue::touch`] leaves this as it is.
    stepped_ms: u64,
}

#[derive(Debug, Default)]
pub struct Queue {
    seq: u64,
    next_run: u64,
    busy_until: u64,
    runs: HashMap<String, RunState>,
    stopped_until: HashMap<String, u64>,
    /// When each outside app last called Lens.
    heard: HashMap<String, u64>,
    /// Outside apps stopped but not told yet, and until when that still counts.
    untold: HashMap<String, u64>,
}

impl Queue {
    pub fn next_seq(&mut self) -> u64 {
        self.seq += 1;
        self.seq
    }

    /// Starts or continues `kind`'s run. Returns (run id, 1-based step index).
    pub fn begin_step(&mut self, kind: &str, now: u64, explicit_index: Option<u32>) -> (u64, u32) {
        let fresh = self.runs.get(kind).map(|r| now.saturating_sub(r.last_ms) > RUN_IDLE_MS).unwrap_or(true);
        if fresh {
            self.next_run += 1;
            self.runs.insert(kind.to_string(), RunState { run: self.next_run, steps: 0, last_ms: now, stepped_ms: now });
        }
        let r = self.runs.get_mut(kind).expect("inserted above");
        r.steps = explicit_index.unwrap_or(r.steps + 1).max(1);
        (r.last_ms, r.stepped_ms) = (now, now);
        (r.run, r.steps)
    }

    pub fn end_run(&mut self, kind: &str) {
        self.runs.remove(kind);
    }

    pub fn active_kinds(&self, now: u64) -> Vec<String> {
        let mut v: Vec<String> = self.runs.iter().filter(|(_, r)| now.saturating_sub(r.last_ms) <= RUN_IDLE_MS).map(|(k, _)| k.clone()).collect();
        v.sort();
        v
    }

    /// Time slot for a step starting now.
    pub fn schedule(&mut self, now: u64, kind: StepKind) -> Slot {
        let catch_up = self.busy_until > now;
        let dur = match kind {
            StepKind::Wait | StepKind::Done | StepKind::Error => 0,
            _ if catch_up => CATCH_UP_MS as u64,
            _ => STEP_MS as u64,
        };
        self.busy_until = now + dur;
        let wait_ms = match kind {
            StepKind::Wait | StepKind::Done | StepKind::Error => 0,
            _ => LEAD_MS,
        };
        Slot { wait_ms, catch_up }
    }

    /// Stops every active run. Returns the kinds stopped (always includes outside apps that are
    /// active).
    pub fn stop_all(&mut self, now: u64) -> Vec<String> {
        let mut kinds = self.active_kinds(now);
        for k in &kinds {
            self.stopped_until.insert(k.clone(), now + STOP_HOLD_MS);
        }
        for (k, at) in self.heard.drain() {
            if now.saturating_sub(at) <= HEARD_MS {
                self.untold.insert(k.clone(), now + HEARD_MS);
                if !kinds.contains(&k) {
                    kinds.push(k);
                }
            }
        }
        kinds.sort();
        self.runs.clear();
        self.busy_until = 0;
        kinds
    }

    pub fn is_stopped(&self, kind: &str, now: u64) -> bool {
        self.stopped_until.get(kind).is_some_and(|t| now < *t) || self.untold.get(kind).is_some_and(|t| now < *t)
    }

    /// An outside app calls Lens. True when it was stopped: it is told now, and the hold runs
    /// from this moment.
    pub fn call_from(&mut self, kind: &str, now: u64) -> bool {
        if self.untold.remove(kind).is_some_and(|t| now < t) {
            self.stopped_until.insert(kind.to_string(), now + STOP_HOLD_MS);
        }
        if self.is_stopped(kind, now) {
            return true;
        }
        self.heard.insert(kind.to_string(), now);
        false
    }

    /// Outside apps that called Lens a short while ago and weren't stopped since.
    pub fn heard_kinds(&self, now: u64) -> Vec<String> {
        let mut v: Vec<String> = self.heard.iter().filter(|(_, at)| now.saturating_sub(**at) <= HEARD_MS).map(|(k, _)| k.clone()).collect();
        v.sort();
        v
    }

    /// Keeps a run alive while one long step works (a batch in an app), so Stop and Esc still
    /// reach it.
    pub fn touch(&mut self, kind: &str, now: u64) {
        if let Some(r) = self.runs.get_mut(kind) {
            r.last_ms = now;
        }
    }

    /// Whether `kind` took a step in the last `within` ms, even if its run has gone idle.
    pub fn stepped_within(&self, kind: &str, now: u64, within: u64) -> bool {
        self.runs.get(kind).is_some_and(|r| now.saturating_sub(r.last_ms) <= within)
    }

    /// Whether anybody announced a step in the last `within` ms. A run that only waits for the person didn't.
    pub fn announced(&self, now: u64, within: u64) -> bool {
        self.runs.values().any(|r| now.saturating_sub(r.stepped_ms) <= within)
    }

    /// Lets an actor run again before the hold expires (the user started something new).
    #[allow(dead_code)] // lets a new user-started run skip the stop hold
    pub fn clear_stop(&mut self, kind: &str) {
        self.stopped_until.remove(kind);
        self.untold.remove(kind);
    }
}
