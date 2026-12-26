//! Coalesced, off-thread theme writes to Windows.
//!
//! Applying a theme used to run every OS write inline in `save_config_cmd`, which Tauri runs on the
//! main thread: the Windows accent (three registry writes plus a `WM_SETTINGCHANGE` broadcast that
//! makes every app on the PC repaint), the Windhawk mod source (Windhawk recompiles the mod and
//! reloads it in every process on each write) and a DWM restyle of every window. Clicking through
//! the theme gallery or dragging a colour slider queued that work dozens of times and froze the PC.
//!
//! Now `schedule` only records the latest config. A worker applies it once things are quiet:
//! the window-frame colours after a short pause, the heavy system-wide writes (accent broadcast,
//! Windhawk) after a longer one, and only when what they would write has actually changed.

use crate::config::LensConfig;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// Quiet time before window frames are recoloured.
pub(crate) const FRAME_DELAY: Duration = Duration::from_millis(140);
/// Quiet time before system-wide writes (Windows accent broadcast, Windhawk mod).
pub(crate) const SYSTEM_DELAY: Duration = Duration::from_millis(1200);

struct Pending {
    cfg: LensConfig,
    write_accent: bool,
    /// `ACCENT_EPOCH` when this write was queued; a "Remove all" in between cancels it.
    epoch: u64,
    since: Instant,
    frames_done: bool,
}

static PENDING: OnceLock<Mutex<Option<Pending>>> = OnceLock::new();
static WORKER: AtomicBool = AtomicBool::new(false);
/// Bumped by "Remove all Lens changes" before it restores the Windows accent, so an accent write
/// that was queued (or about to run) before it can't land afterwards and undo the restore.
static ACCENT_EPOCH: AtomicU64 = AtomicU64::new(0);
/// Held around every Windows accent write and the restore, so they never interleave.
pub(crate) static ACCENT_IO: Mutex<()> = Mutex::new(());

/// "Remove all": cancel any queued Windows accent write. Returns the guard the caller holds while
/// restoring, so a write already in progress finishes first and none starts until it's done.
pub(crate) fn cancel_accent_writes() -> std::sync::MutexGuard<'static, ()> {
    let io = ACCENT_IO.lock().unwrap_or_else(|e| e.into_inner());
    ACCENT_EPOCH.fetch_add(1, Ordering::SeqCst);
    if let Some(p) = slot().lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        p.write_accent = false;
    }
    io
}

/// "Also use this accent in Windows" was turned off: Windows' own accent comes back on a thread of
/// its own. The restore tells every open window about it and waits up to 200 ms for each one that
/// is slow, which the settings save (on the main thread) must never do. A write still queued is
/// cancelled here and now, so nothing of Lens's lands after this.
pub(crate) fn restore_accent_soon() {
    let mine = ACCENT_EPOCH.fetch_add(1, Ordering::SeqCst) + 1;
    if let Some(p) = slot().lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        p.write_accent = false;
    }
    let restore = move || {
        // Waits for a write already in progress.
        let _io = ACCENT_IO.lock().unwrap_or_else(|e| e.into_inner());
        if turned_on_again_since(mine) {
            return; // the accent on screen, or about to be, is the wanted one
        }
        let _ = crate::win_theme::restore_windows_accent();
        forget_written_accent();
    };
    if std::thread::Builder::new().name("lens-accent-back".into()).spawn(restore).is_err() {
        restore();
    }
}

/// The epoch of the last accent write that landed.
static WRITTEN_FOR: AtomicU64 = AtomicU64::new(0);

/// An accent write queued at `epoch` landed (called under [`ACCENT_IO`]).
pub(crate) fn note_accent_written(epoch: u64) {
    WRITTEN_FOR.store(epoch, Ordering::SeqCst);
}

/// True when "Also use this accent in Windows" was turned on again after the restore of `epoch`
/// was asked for: a write queued since then is waiting, or has landed.
fn turned_on_again_since(epoch: u64) -> bool {
    WRITTEN_FOR.load(Ordering::SeqCst) >= epoch
        || slot()
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .as_ref()
            .is_some_and(|p| p.epoch >= epoch && p.write_accent && p.cfg.theme.write_windows_accent)
}

/// After Windows' accent was put back: forget the last value Lens wrote, so turning the
/// setting on again writes the accent even if it's the same colour as before.
pub(crate) fn forget_written_accent() {
    LAST_ACCENT.lock().unwrap_or_else(|e| e.into_inner()).clear();
}

/// True when an accent write queued at `epoch` may still run.
pub(crate) fn accent_write_current(epoch: u64) -> bool {
    ACCENT_EPOCH.load(Ordering::SeqCst) == epoch
}

fn slot() -> &'static Mutex<Option<Pending>> {
    PENDING.get_or_init(|| Mutex::new(None))
}

/// Queue a theme apply. Calls within the delay window merge: the newest config wins and an accent
/// write requested by any of them is kept.
pub(crate) fn schedule(cfg: &LensConfig, write_accent: bool) {
    {
        let mut g = slot().lock().unwrap_or_else(|e| e.into_inner());
        let accent = write_accent || g.as_ref().map(|p| p.write_accent).unwrap_or(false);
        let epoch = ACCENT_EPOCH.load(Ordering::SeqCst);
        *g = Some(Pending { cfg: cfg.clone(), write_accent: accent, epoch, since: Instant::now(), frames_done: false });
    }
    if !WORKER.swap(true, Ordering::SeqCst) {
        std::thread::Builder::new()
            .name("lens-theme-apply".into())
            .spawn(worker)
            .ok();
    }
}

fn worker() {
    loop {
        std::thread::sleep(Duration::from_millis(40));
        let mut g = slot().lock().unwrap_or_else(|e| e.into_inner());
        let Some(p) = g.as_mut() else { continue };
        let quiet = p.since.elapsed();
        if !p.frames_done && quiet >= FRAME_DELAY {
            p.frames_done = true;
            let cfg = p.cfg.clone();
            drop(g);
            crate::commands::theme::apply_frames(&cfg);
            continue;
        }
        if p.frames_done && quiet >= SYSTEM_DELAY {
            let done = g.take().unwrap();
            drop(g);
            crate::commands::theme::apply_system_wide(&done.cfg, done.write_accent, done.epoch);
        }
    }
}

/// Last values written system-wide, so an unchanged theme writes nothing.
static LAST_ACCENT: Mutex<String> = Mutex::new(String::new());
static LAST_WINDHAWK: Mutex<String> = Mutex::new(String::new());

/// True when `value` differs from the last one recorded under `which` (and records it).
pub(crate) fn changed(which: &str, value: &str) -> bool {
    let m = if which == "accent" { &LAST_ACCENT } else { &LAST_WINDHAWK };
    let mut g = m.lock().unwrap_or_else(|e| e.into_inner());
    if *g == value {
        false
    } else {
        *g = value.to_string();
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changed_only_reports_new_values() {
        assert!(changed("windhawk-test", "a"));
        assert!(!changed("windhawk-test", "a"));
        assert!(changed("windhawk-test", "b"));
    }

    #[test]
    fn a_restore_gives_way_to_an_accent_turned_on_after_it() {
        // Epochs no other test or worker uses, so only this test's own write counts.
        let far = u64::MAX - 10;
        assert!(!turned_on_again_since(far));
        let before = WRITTEN_FOR.load(Ordering::SeqCst);
        note_accent_written(far);
        assert!(turned_on_again_since(far) && !turned_on_again_since(far + 1));
        WRITTEN_FOR.store(before, Ordering::SeqCst);
    }

    #[test]
    fn delays_are_ordered() {
        assert!(FRAME_DELAY < SYSTEM_DELAY);
    }
}
