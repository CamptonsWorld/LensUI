//! First run on a PC: Lens changes nothing in Windows until setup is finished or skipped
//! (docs/SAFETY_STANDARDS.md S4).
//!
//! Until then the Dock, Top Bar and setup run, but other apps' windows keep Windows' own frames,
//! colours and buttons: no window styling, no caption engine, no injected hook. The taskbar's own
//! switch (`func.hideNativeTaskbar`) is off by default and is offered in setup's extras.
//! [`release`] turns the held parts on the moment setup marks onboarding complete.

use crate::config::LensConfig;
use std::sync::atomic::{AtomicBool, Ordering};

static HELD: AtomicBool = AtomicBool::new(false);

/// Whether the desktop take-over waits for setup in this run.
pub(crate) fn should_hold(cfg: &LensConfig) -> bool {
    !cfg.onboarding_completed
}

/// Starts window styling now, or holds it until setup when this is a first run.
pub(crate) fn start_or_hold(cfg: &LensConfig) {
    let live = crate::config::snapshot();
    if should_hold(&live) {
        HELD.store(true, Ordering::SeqCst);
        crate::tester::log("info", "first-run", "first run: other apps' windows are left alone until setup is done");
        return;
    }
    start_styling(cfg);
}

/// True while a first run is holding window styling back.
pub(crate) fn held() -> bool {
    HELD.load(Ordering::SeqCst)
}

/// Called on every settings save: setup just finished (or was skipped), so start what was held.
pub(crate) fn on_config_saved(prev: &LensConfig, new: &LensConfig) {
    if !prev.onboarding_completed && new.onboarding_completed && HELD.swap(false, Ordering::SeqCst) {
        crate::tester::log("info", "first-run", "setup done: window styling starts");
        start_styling(new);
    }
}

fn start_styling(cfg: &LensConfig) {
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
    fn a_fresh_pc_holds_and_a_finished_setup_does_not() {
        let mut cfg = LensConfig::default();
        assert!(should_hold(&cfg), "fresh config");
        cfg.onboarding_completed = true;
        assert!(!should_hold(&cfg));
    }

    #[test]
    fn the_taskbar_stays_by_default() {
        assert!(!LensConfig::default().func.hide_native_taskbar, "hiding the taskbar is an opt-in in setup");
    }
}
