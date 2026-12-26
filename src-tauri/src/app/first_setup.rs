//! A fresh Lens opens its full-screen setup first (docs/plans/clean-startup.md).
//!
//! On a first run nothing has been chosen yet, so Lens doesn't take over the desktop before the
//! person has seen what it is: the loading bar, then the setup filling the whole screen, and only
//! after Finish (or Skip) the Dock, Top Bar, wallpaper and the rest come on screen together, with
//! the choices just made. The Dock, Top Bar and desktop tab load hidden in the meantime, so the
//! take-over is instant.
//!
//! It never traps Lens: if the setup window never comes on screen, Lens starts as it would
//! without it after [`NEVER_SHOWN_LIMIT`]; closing or hiding the setup lets Lens start too.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager};

use crate::app::fastwin::FastWin as _;

const LABEL: &str = "setup";

/// Start anyway when the setup window hasn't come on screen by then.
pub(crate) const NEVER_SHOWN_LIMIT: Duration = Duration::from_secs(45);

static HOLD: AtomicBool = AtomicBool::new(false);

/// Pure: whether this start holds the take-over for the first-run setup.
pub(crate) fn wanted(onboarding_completed: bool, swapping: bool, as_shell: bool) -> bool {
    !onboarding_completed && !swapping && !as_shell
}

/// Decides once, at the start of setup. `automated`: a test build with a DevTools port, where
/// the tests drive every window themselves (app::integration::automated), so nothing is held.
pub(crate) fn begin(onboarding_completed: bool, as_shell: bool, automated: bool) -> bool {
    let swapping = std::env::var_os(crate::source_update::SWAP_READY_ENV).is_some();
    let hold = wanted(onboarding_completed, swapping, as_shell) && !automated;
    HOLD.store(hold, Ordering::SeqCst);
    if hold {
        eprintln!("[Lens UI] First run: the setup comes first; Lens takes over the desktop after Finish.");
    }
    hold
}

/// True while a first run waits for its setup.
pub(crate) fn holding() -> bool {
    HOLD.load(Ordering::SeqCst)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Step {
    Hold,
    Release,
}

/// Pure: one look while waiting. `done`: setup finished or skipped (onboarding completed).
pub(crate) fn decide(done: bool, shown_ever: bool, visible: bool, waited: Duration) -> Step {
    if done || (shown_ever && !visible) || (!shown_ever && waited >= NEVER_SHOWN_LIMIT) {
        Step::Release
    } else {
        Step::Hold
    }
}

/// Blocks the reveal (app::loadguard) until the first-run setup is done. The loading bar goes as
/// soon as the setup is on screen.
pub(crate) fn wait(app: &AppHandle) {
    if !holding() {
        return;
    }
    let started = Instant::now();
    let mut shown_ever = false;
    loop {
        let visible = app
            .get_webview_window(LABEL)
            .is_some_and(|w| w.fast_is_visible().unwrap_or(false));
        if visible && !shown_ever {
            shown_ever = true;
            crate::app::boot::finish(app);
            crate::tester::log("info", "startup", "first-run setup on screen");
        }
        let done = crate::config::snapshot().onboarding_completed;
        if decide(done, shown_ever, visible, started.elapsed()) == Step::Release {
            eprintln!(
                "[Lens UI] First run: {} after {:.1}s; taking over the desktop.",
                if done { "setup finished" } else if shown_ever { "setup closed" } else { "setup never came up" },
                started.elapsed().as_secs_f64()
            );
            break;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    HOLD.store(false, Ordering::SeqCst);
    // The setup sat above the Windows taskbar (commands::surfaces::fit_setup_to_screen); opened
    // again later from Settings it is an ordinary window.
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.set_always_on_top(false);
    }
}

// ---- Other apps' windows wait for setup too (docs/SAFETY_STANDARDS.md S4) ----
//
// The reveal above can go ahead without a finished setup (closed, or never on screen). Window
// styling still waits: until setup is finished or skipped, other apps' windows keep Windows' own
// frames, colours and buttons (no window styling, no caption engine, no injected hook), and no
// global shortcut takes keys away from other apps (app::hotkeys).

static STYLING_HELD: AtomicBool = AtomicBool::new(false);

/// Whether this config still waits for setup before Lens changes anything in Windows.
pub(crate) fn setup_pending(cfg: &crate::config::LensConfig) -> bool {
    !cfg.onboarding_completed
}

/// Starts window styling now, or holds it until setup is finished or skipped. It reads the settings as
/// they are by then: on a first run Finish or Skip has just saved what the person chose, long after Lens
/// read its settings at the start.
pub(crate) fn start_styling_or_hold() {
    // Held first and then looked at, so a Finish in between starts it once: here or in `on_config_saved`.
    STYLING_HELD.store(true, Ordering::SeqCst);
    if setup_pending(&crate::config::snapshot()) {
        crate::tester::log("info", "first-run", "other apps' windows are left alone until setup is done");
        return;
    }
    if STYLING_HELD.swap(false, Ordering::SeqCst) {
        start_styling(&crate::config::snapshot());
    }
}

/// Called on every settings save, once `new` is what `config::snapshot` gives: setup just finished (or was
/// skipped), so start what was held.
pub(crate) fn on_config_saved(prev: &crate::config::LensConfig, new: &crate::config::LensConfig) {
    if setup_pending(prev) && !setup_pending(new) && STYLING_HELD.swap(false, Ordering::SeqCst) {
        crate::tester::log("info", "first-run", "setup done: window styling starts");
        start_styling(new);
    }
}

fn start_styling(cfg: &crate::config::LensConfig) {
    // Lens DWM Hook Engine (retroactive + active Win32 borders/titlebars/roundness/opacity)
    crate::commands::theme::apply_theme_to_system(cfg, false);
    if cfg.func.injected_hook {
        crate::win_dwm_engine::start_dwm_hook_engine();
    }
    // Native Win32 pixel-matched Green·Yellow·Red Caption Engine (Chrome, Electron, Explorer…)
    #[cfg(windows)]
    {
        crate::win_caption_engine::set_caption_engine_config(&cfg.window_controls, cfg.theme.border_radius);
        crate::win_caption_engine::start_caption_engine();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_fresh_lens_holds() {
        assert!(wanted(false, false, false));
        assert!(!wanted(true, false, false), "set up already");
        assert!(!wanted(false, true, false), "an update switch");
        assert!(!wanted(false, false, true), "Lens as the shell");
    }

    #[test]
    fn the_hold_always_ends() {
        let s = Duration::from_secs(1);
        assert_eq!(decide(false, false, false, s), Step::Hold, "setup still building");
        assert_eq!(decide(false, true, true, s), Step::Hold, "setup on screen");
        assert_eq!(decide(true, true, true, s), Step::Release, "Finish or Skip");
        assert_eq!(decide(false, true, false, s), Step::Release, "setup closed");
        assert_eq!(decide(false, false, false, NEVER_SHOWN_LIMIT), Step::Release, "never trapped");
    }

    #[test]
    fn styling_waits_for_a_finished_setup() {
        let mut cfg = crate::config::LensConfig::default();
        assert!(setup_pending(&cfg), "fresh config");
        cfg.onboarding_completed = true;
        assert!(!setup_pending(&cfg));
    }

    /// With the settings read at the start, Lens's frames and buttons went on every other app moments after Skip.
    /// tests/e2e/failsafe.mjs looks at a real window (first-run-windows).
    #[test]
    fn the_take_over_goes_by_the_settings_of_that_moment() {
        assert!(include_str!("setup.rs").contains("on_reveal(&handle, |_| crate::app::first_setup::start_styling_or_hold())"));
    }

    #[test]
    fn the_taskbar_stays_by_default() {
        assert!(!crate::config::LensConfig::default().func.hide_native_taskbar, "hiding the taskbar is a choice in setup");
    }
}
