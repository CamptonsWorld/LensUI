//! Going back to the version before an update that doesn't start (docs/FAILSAFE.md §6).
//!
//! An update replaces `lens-ui.exe`, and until now a new version that couldn't start on this PC
//! left Safe Mode as the only choice, with the same exe. Restart to update now keeps a copy of the
//! exe it replaces ([`keep`]). When the new version fails to start twice, the crash-loop question
//! (app/safe_start.rs) offers that version again: [`go_back`] puts the copy back where Lens is
//! installed and starts it. Settings stay: an older Lens keeps settings it doesn't know
//! (config.rs `keep_newer_fields`). The version that didn't start is not downloaded or announced
//! by itself again ([`skipped`]); Check now still offers it.
//!
//! Once the new version has come up, the copy is deleted ([`forget`]).
//!
//! Versions here are the ones updates go by, from tauri.conf.json as built: on the main channel every
//! build has a number of its own, which `CARGO_PKG_VERSION` doesn't.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

const EXE: &str = "lens-ui.exe";
const NOTE: &str = "previous.json";
const SKIPPED: &str = "skipped.txt";

/// The version an update replaced, and what it was replaced with.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Previous {
    pub version: String,
    pub updated_to: String,
}

/// `%LOCALAPPDATA%\LensUI\previous`.
fn dir() -> PathBuf {
    let guardian = crate::guardian::guardian_dir();
    guardian.parent().unwrap_or(&guardian).join("previous")
}

/// Copies `from` to `to` whole: beside it first, then renamed over it.
fn copy_whole(from: &Path, to: &Path) -> std::io::Result<()> {
    let tmp = to.with_extension("exe.tmp");
    std::fs::copy(from, &tmp)?;
    std::fs::rename(&tmp, to).inspect_err(|_| {
        let _ = std::fs::remove_file(&tmp);
    })
}

/// Before an update to `updated_to` is installed: keeps a copy of this exe, which is `version`.
pub(crate) fn keep(version: &str, updated_to: &str) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    keep_in(&dir(), &exe, version, updated_to)
}

fn keep_in(dir: &Path, exe: &Path, version: &str, updated_to: &str) -> Result<(), String> {
    // The note last: with no note there is nothing to go back to.
    let _ = std::fs::remove_file(dir.join(NOTE));
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    copy_whole(exe, &dir.join(EXE)).map_err(|e| e.to_string())?;
    let note = Previous { version: version.into(), updated_to: updated_to.into() };
    let text = serde_json::to_string(&note).map_err(|e| e.to_string())?;
    std::fs::write(dir.join(NOTE), text).map_err(|e| e.to_string())
}

/// The version `running` replaced, while its copy is still there.
pub(crate) fn previous(running: &str) -> Option<Previous> {
    previous_in(&dir(), running)
}

fn previous_in(dir: &Path, running: &str) -> Option<Previous> {
    let note: Previous = serde_json::from_str(&std::fs::read_to_string(dir.join(NOTE)).ok()?).ok()?;
    // Only for the update it was kept for: a Lens installed by hand since is nobody's update.
    (note.updated_to == running && note.version != running && dir.join(EXE).is_file()).then_some(note)
}

/// This version came up: the copy of the one before it can go.
pub(crate) fn forget() {
    forget_in(&dir());
}

fn forget_in(dir: &Path) {
    let _ = std::fs::remove_file(dir.join(NOTE));
    let _ = std::fs::remove_file(dir.join(EXE));
}

/// The version that didn't start here, which updates don't offer by themselves again.
pub(crate) fn skipped() -> Option<String> {
    skipped_in(&dir())
}

fn skipped_in(dir: &Path) -> Option<String> {
    std::fs::read_to_string(dir.join(SKIPPED)).ok().map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

/// Puts the kept version back in place of this one and starts it. It waits for this Lens to end
/// (app/single_shell.rs). On an error nothing has changed.
pub(crate) fn go_back(running: &str) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    swap_in(&dir(), &exe, running)?;
    crate::guardian::relaunch::start_beside_from(&exe, crate::guardian::relaunch::Why::Hand).map(|_| ())
}

fn swap_in(dir: &Path, exe: &Path, running: &str) -> Result<(), String> {
    // A running exe can be renamed, not overwritten.
    let aside = exe.with_extension("exe.failed");
    let _ = std::fs::remove_file(&aside);
    std::fs::rename(exe, &aside).map_err(|e| e.to_string())?;
    if let Err(e) = copy_whole(&dir.join(EXE), exe) {
        let _ = std::fs::rename(&aside, exe);
        return Err(e.to_string());
    }
    let _ = std::fs::write(dir.join(SKIPPED), running);
    forget_in(dir);
    Ok(())
}

/// The exe [`swap_in`] moved aside goes at a later start, once nothing runs from it.
pub(crate) fn clean_up() {
    if let Ok(exe) = std::env::current_exe() {
        let _ = std::fs::remove_file(exe.with_extension("exe.failed"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("lens-go-back-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn the_version_before_an_update_is_kept_and_put_back() {
        let d = folder("swap");
        let kept = d.join("previous");
        let exe = d.join("lens-ui.exe");
        std::fs::write(&exe, b"old").unwrap();
        keep_in(&kept, &exe, "1.0.0", "1.0.1").unwrap();
        // The installer replaces it.
        std::fs::write(&exe, b"new").unwrap();
        assert_eq!(previous_in(&kept, "1.0.1").map(|p| p.version).as_deref(), Some("1.0.0"));
        assert_eq!(previous_in(&kept, "1.0.0"), None, "still the old version: nothing to go back to");
        assert_eq!(previous_in(&kept, "1.0.2"), None, "a later version, installed another way");

        swap_in(&kept, &exe, "1.0.1").unwrap();
        assert_eq!(std::fs::read(&exe).unwrap(), b"old");
        assert_eq!(skipped_in(&kept).as_deref(), Some("1.0.1"));
        assert_eq!(previous_in(&kept, "1.0.1"), None, "offered once");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn a_failed_swap_leaves_the_installed_version_in_place() {
        let d = folder("fail");
        let exe = d.join("lens-ui.exe");
        std::fs::write(&exe, b"new").unwrap();
        assert!(swap_in(&d.join("previous"), &exe, "1.0.1").is_err(), "no copy was kept");
        assert_eq!(std::fs::read(&exe).unwrap(), b"new");
        assert_eq!(skipped_in(&d.join("previous")), None);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn the_copy_goes_once_the_new_version_is_up() {
        let d = folder("forget");
        let exe = d.join("lens-ui.exe");
        std::fs::write(&exe, b"old").unwrap();
        keep_in(&d.join("previous"), &exe, "1.0.0", "1.0.1").unwrap();
        forget_in(&d.join("previous"));
        assert_eq!(previous_in(&d.join("previous"), "1.0.1"), None);
        let safe = include_str!("safe_start.rs").replace("\r\n", "\n");
        let up = &safe[safe.find("fn mark_started_when_up()").unwrap()..];
        assert!(up[..up.find("\n}\n").unwrap()].contains("go_back::forget()"));
        // A clean quit is not proof that the new version comes up.
        let quit = &safe[safe.find("fn mark_started()").unwrap()..];
        assert!(!quit[..quit.find("\n}\n").unwrap()].contains("forget"));
        let update = include_str!("../win_update.rs");
        assert!(update.find("go_back::keep(").unwrap() < update.find("p.update.install(").unwrap());
        assert!(!include_str!("go_back.rs").contains(concat!("env!(\"CARGO", "_PKG_VERSION")), "main channel builds share that one");
        let _ = std::fs::remove_dir_all(&d);
    }
}
