//! Lens's always-on global shortcuts: the launcher palette, the widgets, the Launcher (Alt+A) and
//! Overview (Alt+`).
//!
//! A global shortcut takes its keys away from every other app, so none is registered until setup
//! is finished or skipped (docs/SAFETY_STANDARDS.md S4). The palette and widgets keys come from
//! `func.paletteHotkey` / `func.widgetsHotkey`, which the cheat sheet in Settings can rebind.

use crate::config::LensConfig;
use crate::*;
use std::sync::OnceLock;

const PALETTE_DEFAULT: &str = "Alt+Space";
const WIDGETS_DEFAULT: &str = "Ctrl+Alt+W";
const LAUNCHER: &str = "Alt+A";
const OVERVIEW: &str = "Alt+`";

/// "ctrl+alt+KeyW" for the text in the config, or for `fallback` when the text is empty or not a
/// usable combination.
fn canonical(text: &str, fallback: &str) -> String {
    win_summon::parse_hotkey(text)
        .or_else(|| win_summon::parse_hotkey(fallback))
        .map(|s| s.canonical())
        .unwrap_or_default()
}

/// The shortcuts this config asks for, as (canonical keys, surface). Empty until setup is done.
/// A combination used twice keeps its first surface.
pub(crate) fn wanted(cfg: &LensConfig) -> Vec<(String, &'static str)> {
    if crate::app::first_setup::setup_pending(cfg) {
        return Vec::new();
    }
    let all = [
        (canonical(&cfg.func.palette_hotkey, PALETTE_DEFAULT), "palette"),
        (canonical(&cfg.func.widgets_hotkey, WIDGETS_DEFAULT), "widgets"),
        (canonical(LAUNCHER, LAUNCHER), "launcher"),
        (canonical(OVERVIEW, OVERVIEW), "overview"),
    ];
    let mut out: Vec<(String, &'static str)> = Vec::new();
    for (keys, surface) in all {
        if !keys.is_empty() && !out.iter().any(|(k, _)| *k == keys) {
            out.push((keys, surface));
        }
    }
    out
}

fn registry() -> &'static Mutex<Vec<Shortcut>> {
    static REG: OnceLock<Mutex<Vec<Shortcut>>> = OnceLock::new();
    REG.get_or_init(|| Mutex::new(Vec::new()))
}

/// Registers what [`wanted`] lists and drops what this module registered before. Safe to call
/// again whenever the config changes.
pub(crate) fn sync(app: &AppHandle, cfg: &LensConfig) {
    let mut reg = registry().lock().unwrap_or_else(|e| e.into_inner());
    for s in reg.drain(..) {
        let _ = app.global_shortcut().unregister(s);
    }
    for (keys, surface) in wanted(cfg) {
        let Ok(shortcut) = keys.parse::<Shortcut>() else {
            continue;
        };
        let h = app.clone();
        let res = app.global_shortcut().on_shortcut(shortcut, move |_app, _s, ev| {
            if ev.state == ShortcutState::Pressed {
                if surface == "palette" {
                    // The palette key opens search the way the Dock's search does.
                    crate::commands::surfaces::search_key(h.clone());
                } else {
                    toggle_surface(h.clone(), surface.into());
                }
            }
        });
        if res.is_ok() {
            reg.push(shortcut);
        } else {
            crate::tester::log("warn", "hotkeys", &format!("{} is taken by another app; the {} shortcut is off", keys, surface));
        }
    }
}

/// Called on every settings save: setup just finished (or was skipped), or a key was rebound.
pub(crate) fn on_config_saved(app: &AppHandle, prev: &LensConfig, new: &LensConfig) {
    if wanted(prev) != wanted(new) {
        sync(app, new);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn done() -> LensConfig {
        LensConfig { onboarding_completed: true, ..LensConfig::default() }
    }

    #[test]
    fn nothing_is_registered_before_setup_is_done() {
        assert!(wanted(&LensConfig::default()).is_empty());
    }

    #[test]
    fn the_defaults_after_setup() {
        let keys: Vec<(String, &str)> = wanted(&done());
        assert_eq!(
            keys,
            vec![
                ("alt+Space".to_string(), "palette"),
                ("ctrl+alt+KeyW".to_string(), "widgets"),
                ("alt+KeyA".to_string(), "launcher"),
                ("alt+Backquote".to_string(), "overview"),
            ]
        );
        for (k, _) in keys {
            assert!(k.parse::<Shortcut>().is_ok(), "{k} parses");
        }
    }

    #[test]
    fn rebound_keys_come_from_the_config_and_bad_text_falls_back() {
        let mut cfg = done();
        cfg.func.palette_hotkey = "Ctrl+Alt+P".into();
        cfg.func.widgets_hotkey = "nonsense".into();
        let keys = wanted(&cfg);
        assert_eq!(keys[0], ("ctrl+alt+KeyP".to_string(), "palette"));
        assert_eq!(keys[1], ("ctrl+alt+KeyW".to_string(), "widgets"));
    }

    #[test]
    fn a_key_used_twice_is_registered_once() {
        let mut cfg = done();
        cfg.func.widgets_hotkey = "Alt+Space".into();
        let keys = wanted(&cfg);
        assert_eq!(keys.iter().filter(|(k, _)| k == "alt+Space").count(), 1);
        assert_eq!(keys[0].1, "palette");
    }

    #[test]
    fn finishing_setup_changes_what_is_wanted() {
        assert_ne!(wanted(&LensConfig::default()), wanted(&done()));
    }
}
