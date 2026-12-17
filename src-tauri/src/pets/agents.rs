//! AI apps and their pets (docs/plans/pets.md §16): what each connected AI app says it is doing,
//! so the pet can act it out.
//!
//! An app connected over MCP calls `lens_pet_status` with a state from a short fixed list, an
//! optional few words and an optional progress amount. That is its lease: it lasts [`LEASE_MS`]
//! and every new status renews it, so an app that stops (or crashes) simply fades from the pet
//! with nothing to clean up. `lens_pet_release` ends it at once.
//!
//! Who the app is comes from the connection (the name Lens gave its token), never from what the
//! app says about itself, so one app can't speak as another. The few words are cleaned to one
//! safe line (no links, paths, code or anything that looks like a secret) before they are kept.
//!
//! Everything lives in memory. Nothing is written to disk and nothing leaves the PC.
//!
//! Event: `pet://agents` (the live list, most urgent first) to every window, on each change.

use serde::Serialize;
use std::sync::{Mutex, OnceLock};

pub const EVT_AGENTS: &str = "pet://agents";

/// How long a status stands without a new one.
pub const LEASE_MS: u64 = 30_000;
/// Apps shown at once. More than this and the least urgent, oldest ones are left out.
pub const MAX_AGENTS: usize = 8;
/// Longest "few words" line, in characters.
pub const MAX_DETAIL: usize = 60;
/// An app may change its status this often; faster calls are taken (the last one wins) but
/// windows are told at most this often per app.
pub const MIN_TELL_MS: u64 = 250;

/// The states an app may report, calmest first.
pub const STATES: &[&str] = &["idle", "thinking", "reading", "working", "editing", "testing", "waiting", "done", "error"];

/// The known state for a raw word, or None.
pub fn clean_state(raw: &str) -> Option<&'static str> {
    let s = raw.trim().to_ascii_lowercase();
    STATES.iter().copied().find(|k| *k == s)
}

/// Which app the pet shows when several report at once: needs you, then an error, then done,
/// then any kind of work, then idle.
pub fn urgency(state: &str) -> u8 {
    match state {
        "waiting" => 4,
        "error" => 3,
        "done" => 2,
        "idle" => 0,
        _ => 1,
    }
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStatus {
    /// The connection's own key (stable while the app stays connected). Never shown.
    pub id: String,
    /// The app's name as Lens knows it ("Claude Code").
    pub name: String,
    pub state: &'static str,
    /// A few safe words about what it is doing, or empty.
    pub detail: String,
    /// 0 to 1 when the app knows how far along it is.
    pub progress: Option<f64>,
    /// When this status arrived, Unix ms.
    pub at: u64,
    /// When it lapses without a new one, Unix ms.
    pub until: u64,
}

#[derive(Debug, Default)]
pub struct Agents {
    list: Vec<AgentStatus>,
}

impl Agents {
    /// Records a status (and renews the lease). Returns the live list when windows should be told.
    pub fn report(&mut self, id: &str, name: &str, state: &'static str, detail: &str, progress: Option<f64>, now: u64) -> Option<Vec<AgentStatus>> {
        self.prune(now);
        let progress = progress.filter(|p| p.is_finite()).map(|p| p.clamp(0.0, 1.0));
        let detail: String = detail.chars().take(MAX_DETAIL).collect();
        let next = AgentStatus { id: id.to_string(), name: name.to_string(), state, detail, progress, at: now, until: now + LEASE_MS };
        let tell = match self.list.iter_mut().find(|a| a.id == id) {
            Some(a) => {
                // The same thing said again only renews the lease; a real change is told, but not
                // more often than MIN_TELL_MS unless the state itself changed.
                let changed = a.state != next.state || a.detail != next.detail || a.progress != next.progress;
                let tell = changed && (a.state != next.state || now.saturating_sub(a.at) >= MIN_TELL_MS);
                let at = if tell { now } else { a.at };
                *a = AgentStatus { at, ..next };
                tell
            }
            None => {
                self.list.push(next);
                true
            }
        };
        tell.then(|| self.live(now))
    }

    /// Ends an app's lease. Returns the live list when it had one.
    pub fn release(&mut self, id: &str, now: u64) -> Option<Vec<AgentStatus>> {
        let before = self.list.len();
        self.list.retain(|a| a.id != id);
        (self.list.len() != before).then(|| self.live(now))
    }

    /// Drops lapsed leases. True when any were dropped.
    pub fn prune(&mut self, now: u64) -> bool {
        let before = self.list.len();
        self.list.retain(|a| a.until > now);
        self.list.len() != before
    }

    /// The apps reporting right now, most urgent first, newest first within the same urgency.
    pub fn live(&self, now: u64) -> Vec<AgentStatus> {
        let mut v: Vec<AgentStatus> = self.list.iter().filter(|a| a.until > now).cloned().collect();
        v.sort_by(|a, b| urgency(b.state).cmp(&urgency(a.state)).then(b.at.cmp(&a.at)));
        v.truncate(MAX_AGENTS);
        v
    }

    /// Forget everyone (Pets were switched off for AI apps).
    #[allow(dead_code)] // nothing calls it outside the tests yet
    pub fn clear(&mut self) -> bool {
        let had = !self.list.is_empty();
        self.list.clear();
        had
    }
}

static AGENTS: OnceLock<Mutex<Agents>> = OnceLock::new();

pub fn with_agents<R>(f: impl FnOnce(&mut Agents) -> R) -> R {
    let m = AGENTS.get_or_init(|| Mutex::new(Agents::default()));
    let mut g = m.lock().unwrap_or_else(|e| e.into_inner());
    f(&mut g)
}

/// What a pet can do, for `lens_pet_capabilities`: so an app reads the lists instead of guessing.
pub fn capabilities() -> serde_json::Value {
    serde_json::json!({
        "states": STATES,
        "stateMeaning": {
            "idle": "nothing to show", "thinking": "planning or waiting on a model", "reading": "reading or searching",
            "working": "running something", "editing": "changing files", "testing": "running tests or checks",
            "waiting": "blocked until the user answers (the one state that may catch the eye)",
            "done": "finished, plays once", "error": "something went wrong, plays once"
        },
        "moves": super::lab::MOVES,
        "poses": ["idle", "blink", "look", "lookUp", "walk", "run", "sit", "sleep", "jump", "fall", "land", "drag", "climb", "think", "work", "ask", "happy", "oops", "wave", "petted"],
        "limits": {
            "leaseSeconds": LEASE_MS / 1000,
            "detailChars": MAX_DETAIL,
            "sayChars": super::chat::MAX_TEXT,
            "bubbleChars": super::chat::MAX_BUBBLE,
            "sheetBytes": 2 * 1024 * 1024
        },
        "manners": "Report waiting, done and error; a few working states in between is plenty. Never put code, paths, links or secrets in detail or say."
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn states_are_a_closed_list_and_waiting_is_the_most_urgent() {
        assert_eq!(clean_state(" Waiting "), Some("waiting"));
        assert_eq!(clean_state("dancing"), None);
        assert_eq!(clean_state(""), None);
        let mut by: Vec<&str> = STATES.to_vec();
        by.sort_by_key(|s| std::cmp::Reverse(urgency(s)));
        assert_eq!(&by[..3], &["waiting", "error", "done"]);
        assert_eq!(urgency("idle"), 0);
    }

    #[test]
    fn a_status_is_a_lease_that_lapses_and_can_be_renewed_or_released() {
        let mut a = Agents::default();
        assert_eq!(a.report("c1", "Claude Code", "editing", "Tidying the tests", Some(0.25), 1_000).map(|l| l.len()), Some(1));
        // Said again: renewed, nobody told.
        assert!(a.report("c1", "Claude Code", "editing", "Tidying the tests", Some(0.25), 20_000).is_none());
        assert_eq!(a.live(49_999).len(), 1, "renewed at 20 s, so it stands until 50 s");
        assert!(a.live(50_000).is_empty(), "then it lapses by itself");
        assert!(a.prune(50_000));
        assert!(a.report("c1", "Claude Code", "done", "", None, 60_000).is_some());
        assert_eq!(a.release("c1", 60_100).map(|l| l.len()), Some(0));
        assert!(a.release("c1", 60_200).is_none(), "nothing left to release");
    }

    #[test]
    fn the_most_urgent_app_is_first_and_values_are_kept_in_range() {
        let mut a = Agents::default();
        a.report("c1", "Claude Code", "working", "", Some(7.0), 1_000);
        a.report("c2", "Codex", "waiting", "", Some(f64::NAN), 1_100);
        a.report("c3", "Claude", "error", &"x".repeat(200), Some(-1.0), 1_200);
        let live = a.live(2_000);
        assert_eq!(live.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Codex", "Claude", "Claude Code"]);
        assert_eq!(live[2].progress, Some(1.0));
        assert_eq!(live[0].progress, None);
        assert_eq!(live[1].progress, Some(0.0));
        assert_eq!(live[1].detail.chars().count(), MAX_DETAIL);
        for i in 0..20 {
            a.report(&format!("x{i}"), "Other", "working", "", None, 3_000 + i);
        }
        assert_eq!(a.live(4_000).len(), MAX_AGENTS);
        assert_eq!(a.live(4_000)[0].name, "Codex", "the one that needs you is never crowded out");
        assert!(a.clear());
        assert!(a.live(4_000).is_empty());
    }

    #[test]
    fn fast_progress_ticks_are_taken_but_told_at_most_every_quarter_second() {
        let mut a = Agents::default();
        a.report("c1", "Claude Code", "testing", "", Some(0.1), 1_000);
        assert!(a.report("c1", "Claude Code", "testing", "", Some(0.2), 1_050).is_none());
        assert_eq!(a.live(1_060)[0].progress, Some(0.2), "the newest value is kept");
        assert!(a.report("c1", "Claude Code", "testing", "", Some(0.3), 1_300).is_some());
        assert!(a.report("c1", "Claude Code", "waiting", "", None, 1_310).is_some(), "a new state is always told");
    }
}
