//! Who turned the taskbar's auto-hide on: the person or Lens (docs/FAILSAFE.md §11).
//!
//! Lens hides the taskbar with Windows' own "Automatically hide the taskbar" switch, so the work
//! area is given back. The first hide remembers whether that switch was already on (the person's
//! own setting) and puts it back that way. But a Lens that ended without putting things back
//! left Lens's auto-hide on, and the next Lens read it as the person's choice: from then on every
//! restore "kept" it (CAMPTOP, 2026-12-10). So Lens writes a marker file before it turns auto-hide
//! on, and deletes it when it turns it off again. While the marker exists, auto-hide is Lens's,
//! never the person's, and every restore path turns it off.
//!
//! `%APPDATA%\LensUI\taskbar-autohide.json` = `{"lensTurnedOn":true}`. Written whole and
//! renamed into place. Change registry row `taskbar` (it is part of hiding the taskbar).

use std::path::PathBuf;

pub const FILE_NAME: &str = "taskbar-autohide.json";

pub fn marker_path() -> PathBuf {
    #[cfg(test)]
    {
        std::env::temp_dir().join(format!("lensui-test-{}", std::process::id())).join(FILE_NAME)
    }
    #[cfg(not(test))]
    {
        crate::config::config_dir().join(FILE_NAME)
    }
}

/// True while Lens has auto-hide on that the person did not turn on.
pub fn lens_turned_on() -> bool {
    std::fs::read_to_string(marker_path())
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.get("lensTurnedOn").and_then(|b| b.as_bool()))
        .unwrap_or(false)
}

/// Lens is about to turn auto-hide on (it was off): say so first, so a Lens that dies a moment
/// later still has its auto-hide undone. Written whole and flushed. `false` when it couldn't be
/// saved: then Lens leaves auto-hide as the person had it (stability audit R3).
pub fn mark_lens_turned_on() -> bool {
    if lens_turned_on() {
        return true;
    }
    let path = marker_path();
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    match crate::win_backup::write_atomic(&path, br#"{"lensTurnedOn":true}"#) {
        Ok(()) => true,
        Err(e) => {
            super::log(&format!("could not write the taskbar auto-hide marker ({e}); auto-hide left as it was"));
            false
        }
    }
}

/// Auto-hide is off again (or the person's own): the marker goes.
pub fn clear() {
    let _ = std::fs::remove_file(marker_path());
}

/// Pure: whether the auto-hide Lens sees on its first hide is the person's own. Never while the
/// marker says Lens turned it on.
pub fn person_autohide(observed_on: bool, lens_marker: bool) -> bool {
    observed_on && !lens_marker
}

/// Pure: whether a restore keeps auto-hide on. Only when the journal says it was the person's,
/// the marker does not say it is Lens's, and the journal was written by a Lens that knew about
/// the marker. A journal from an older Lens (version 1) that also had the taskbar hidden is
/// treated as Lens's auto-hide: those builds recorded a dead Lens's auto-hide as the person's.
/// That heals the case once; a person whose own auto-hide was on turns it on again once.
pub fn keep_on_restore(journal_says_person: bool, journal_version: u32, taskbar_hidden: bool, lens_marker: bool) -> bool {
    if lens_marker || !journal_says_person {
        return false;
    }
    !(journal_version < super::journal::JOURNAL_VERSION && taskbar_hidden)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_marker_is_written_read_and_cleared() {
        clear();
        assert!(!lens_turned_on());
        mark_lens_turned_on();
        assert!(lens_turned_on());
        assert!(!marker_path().with_extension("json.tmp").exists(), "renamed into place");
        mark_lens_turned_on(); // a second write changes nothing
        assert!(lens_turned_on());
        clear();
        assert!(!lens_turned_on());
    }

    #[test]
    fn lens_auto_hide_is_never_the_persons() {
        assert!(person_autohide(true, false));
        assert!(!person_autohide(true, true), "a dead Lens left its own auto-hide on");
        assert!(!person_autohide(false, false));
    }

    #[test]
    fn a_restore_keeps_auto_hide_only_when_it_is_really_the_persons() {
        let v = super::super::journal::JOURNAL_VERSION;
        assert!(keep_on_restore(true, v, true, false));
        assert!(!keep_on_restore(true, v, true, true), "the marker wins");
        assert!(!keep_on_restore(false, v, true, false));
        // An older journal with the taskbar hidden: its "person's auto-hide" can't be trusted.
        assert!(!keep_on_restore(true, 1, true, false));
        assert!(keep_on_restore(true, 1, false, false), "nothing hidden: nothing to heal");
    }
}
