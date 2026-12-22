//! "Pause agents": one switch that holds every agent until the person resumes
//! (docs/plans/conduct-lens.md §3, docs/PRESENCE.md).
//!
//! Held: steps a model planned, outside apps (reads too), Lens Browser tasks. Not held: what the
//! person does themself, including typed and spoken commands and a routine they start by hand. So
//! every check takes an [`Origin`], and a path that doesn't say counts as an agent.
//!
//! The pause is kept in its own small file, so a restart or a crash never lets an agent loose. A
//! file that is there but can't be read counts as paused. Only the person resumes: no tool, no MCP
//! call and no spoken command does ([`set`] is reached from the PC's own windows, the hotkey and
//! a phone paired at Everything).

use std::path::Path;
use std::sync::{Mutex, OnceLock};

use serde::{Deserialize, Serialize};

/// Who decided on a step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Origin {
    /// The person asked for exactly this: typed, spoken, pressed, or a routine they started.
    Person,
    /// A model or another app planned it. The default, so a path that forgets is held.
    #[default]
    Agent,
}

/// What an outside app is told. It says what to do, so an agent doesn't keep knocking.
pub const PAUSED_MESSAGE: &str = "Paused in Lens by the person. Don't retry until they say so.";
/// What the person reads when they press Allow on an agent's request while paused.
pub const PAUSED_FOR_YOU: &str = "Agents are paused. Resume agents first, then allow this.";

/// The rule: a paused Lens holds agents and never the person. An outside app is always an agent,
/// whatever the step claims.
pub fn holds(paused: bool, origin: Origin, external: bool) -> bool {
    paused && (external || origin == Origin::Agent)
}

/// The switch and its clock. Pure: time is passed in.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Switch {
    /// When the current pause began.
    since: Option<u64>,
}

impl Switch {
    pub fn paused(&self) -> bool {
        self.since.is_some()
    }

    /// Turns it on or off. `Some(ms)` when this ended a pause: how long it lasted. A clock that
    /// went backwards counts as no time.
    pub fn set(&mut self, on: bool, now: u64) -> Option<u64> {
        match (on, self.since) {
            (true, None) => {
                self.since = Some(now);
                None
            }
            (false, Some(t)) => {
                self.since = None;
                Some(now.saturating_sub(t))
            }
            _ => None,
        }
    }

    pub fn since(&self) -> Option<u64> {
        self.since
    }
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Saved {
    paused: bool,
}

/// Whether the saved file says paused. No file: not paused. A file that can't be read or parsed:
/// paused, because the last thing the person did may have been to pause.
pub fn read(path: &Path) -> bool {
    match std::fs::read(path) {
        Ok(b) => serde_json::from_slice::<Saved>(&b).map(|s| s.paused).unwrap_or(true),
        Err(e) => e.kind() != std::io::ErrorKind::NotFound,
    }
}

/// Saves the switch. Resuming removes the file, so there is nothing left to misread.
pub fn write(path: &Path, paused: bool) -> Result<(), String> {
    if !paused {
        return match std::fs::remove_file(path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        };
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string(&Saved { paused }).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())
}

// --------------------------------------------------------------------------------------- runtime

static SWITCH: OnceLock<Mutex<Switch>> = OnceLock::new();

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("agents-paused.json")
}

fn switch() -> &'static Mutex<Switch> {
    SWITCH.get_or_init(|| {
        let mut s = Switch::default();
        // Unit tests share this process-wide switch and must not read the real settings folder.
        if !cfg!(test) && read(&path()) {
            s.set(true, super::now_ms());
        }
        Mutex::new(s)
    })
}

fn current() -> Switch {
    *switch().lock().unwrap_or_else(|e| e.into_inner())
}

pub fn paused() -> bool {
    current().paused()
}

pub fn since() -> Option<u64> {
    current().since()
}

/// Pauses or resumes, on the person's word. Returns whether that changed anything. The switch
/// itself always moves; an error only means the choice could not be saved for the next start.
pub fn set(on: bool) -> (bool, Result<(), String>) {
    // One change at a time. The switch's own lock is never held while the cards are touched: the
    // request queue asks `paused()` with its lock held.
    static CHANGE: Mutex<()> = Mutex::new(());
    let _turn = CHANGE.lock().unwrap_or_else(|e| e.into_inner());
    let before = current();
    if before.paused() == on {
        return (false, Ok(()));
    }
    let now = super::now_ms();
    let flip = || switch().lock().unwrap_or_else(|e| e.into_inner()).set(on, now);
    // Cards that wait for the person keep their time: their clocks stop with the agents.
    let stores = [crate::agentsafe::step_token::store(), &crate::ai::runtime().approvals.tokens];
    if on {
        flip();
        stores.iter().for_each(|t| t.hold(now));
    } else {
        stores.iter().for_each(|t| t.release(now));
        crate::win_mcp::shift_waiting(before.since().unwrap_or(now), now);
        flip();
    }
    let saved = if cfg!(test) { Ok(()) } else { write(&path(), on) };
    (true, saved)
}

#[cfg(test)]
mod tests {
    use super::*;
    use proptest::prelude::*;

    fn dir(name: &str) -> std::path::PathBuf {
        let d = std::env::temp_dir().join(format!("lens-pause-{}-{}", name, std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn the_person_is_never_held_and_an_outside_app_always_is() {
        assert!(!holds(true, Origin::Person, false));
        assert!(holds(true, Origin::Agent, false));
        assert!(holds(true, Origin::Person, true), "an outside app can't claim to be the person");
        assert!(holds(true, Origin::default(), false), "a path that doesn't say is held");
    }

    #[test]
    fn a_pause_survives_a_restart_and_resume_ends_it() {
        let f = dir("restart").join("agents-paused.json");
        assert!(!read(&f), "no file: not paused");
        write(&f, true).unwrap();
        assert!(read(&f));
        write(&f, true).unwrap();
        assert!(read(&f), "pausing twice is still one pause");
        write(&f, false).unwrap();
        assert!(!read(&f));
        write(&f, false).unwrap();
    }

    #[test]
    fn an_unreadable_file_stays_paused() {
        let d = dir("damaged");
        let f = d.join("agents-paused.json");
        for bad in [&b""[..], b"{", b"{}", b"null", b"\xff\xfe", b"{\"paused\":\"no\"}"] {
            std::fs::write(&f, bad).unwrap();
            assert!(read(&f), "{bad:?}");
        }
        std::fs::write(&f, b"{\"paused\":false}").unwrap();
        assert!(!read(&f));
        // Not a file at all (a folder with its name): it is there and can't be read.
        std::fs::remove_file(&f).unwrap();
        std::fs::create_dir(&f).unwrap();
        assert!(read(&f));
    }

    proptest! {
        /// Whatever order the presses come in, the switch says what the last press said, the
        /// person is never held, and an agent runs only when the last press was Resume.
        #[test]
        fn the_last_press_wins(presses in proptest::collection::vec((any::<bool>(), 0u64..1_000_000), 0..40)) {
            let mut s = Switch::default();
            for (on, now) in &presses {
                let was = s.paused();
                let ended = s.set(*on, *now);
                prop_assert_eq!(ended.is_some(), was && !*on);
            }
            let last = presses.last().map(|p| p.0).unwrap_or(false);
            prop_assert_eq!(s.paused(), last);
            prop_assert!(!holds(s.paused(), Origin::Person, false));
            prop_assert_eq!(holds(s.paused(), Origin::Agent, false), last);
            prop_assert_eq!(holds(s.paused(), Origin::Person, true), last);
        }
    }
}
