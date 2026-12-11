//! Lens's own pages share renderer processes (docs/plans/performance.md, "0.7.3: fix 1").
//!
//! Every Lens window is a WebView2 page from one site (`http://tauri.localhost`), and WebView2
//! gives each page a renderer process of its own: 17 of them on CAMPTOP on 2026-12-11, 942 MB
//! committed between them. With `--process-per-site` Chromium keeps every page of one site in one
//! renderer. Seelen UI, the closest app to Lens (Tauri + WebView2), measured nine renderers at
//! 555 MB become one at 132 MB that way (eythaann/Seelen-UI#1827).
//!
//! All of Lens's webviews share one WebView2 environment (the default data folder), and WebView2
//! refuses a webview whose browser arguments differ from the environment's (0x8007139F). So the
//! arguments are decided once, before the first window: [`apply`] writes them into every window
//! of the Tauri config (the config windows and every `from_config` build use them), and the few
//! windows built in code take them through [`LensArgs::lens_args`]. Lens Browser's tabs live in
//! environments of their own (a profile folder each) and keep one renderer per site, as Chrome
//! does.
//!
//! What sharing changes: one renderer runs the script of every Lens page, so a page that holds its
//! script thread for long holds the others too, and a renderer crash takes every Lens page with it
//! (the renderer watchdog, app/renderer.rs, reloads each one; the load guard brings the Dock, Top
//! Bar and desktop tab back within a second). Hidden pages are already suspended (app/suspend.rs),
//! so they run no script.
//!
//! Off with Settings › Windows & Keys "Lens pages share one engine" (`func.sharePages`), in Safe Mode
//! (failsafe switch "sharedPages"), or with `LENS_SEPARATE_PAGES=1`. A change applies at the next
//! start: the environment is made once per run.

use std::sync::OnceLock;

/// What wry passes to WebView2 when a window sets no arguments of its own. Whoever sets arguments
/// must repeat these (wry's own note), or the mini menu and SmartScreen come back.
pub(crate) const WRY_DEFAULT: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
/// The Chromium switch that keeps every page of one site in one renderer process.
pub(crate) const SHARE_ARG: &str = "--process-per-site";
/// `LENS_SEPARATE_PAGES=1`: one renderer per page for this run, whatever the setting says.
pub(crate) const SEPARATE_ENV: &str = "LENS_SEPARATE_PAGES";

/// The arguments every Lens window is built with this run (`None`: wry's defaults). Set once by
/// [`apply`], before the first window.
static ARGS: OnceLock<Option<String>> = OnceLock::new();

/// Pure: whether Lens's pages share renderers this run. `held_off`: Safe Mode or `features.json`
/// names "sharedPages". Checked here as well as through the config, because a config saved before
/// 0.7.3 has no `func.sharePages` for Safe Mode to set to false.
pub(crate) fn wanted(setting_on: bool, held_off: bool, separate_env: Option<&str>) -> bool {
    setting_on && !held_off && separate_env.map(str::trim) != Some("1")
}

/// Whether Safe Mode or `features.json` holds sharing off this run.
pub(crate) fn held_off() -> bool {
    crate::failsafe::features::safe_mode()
        || crate::failsafe::features::killed().iter().any(|k| k == SWITCH_ID)
}

/// The failsafe switch id (failsafe/features.rs) that turns sharing off.
pub(crate) const SWITCH_ID: &str = "sharedPages";

/// Pure: the browser arguments for Lens's own pages, from what the config already sets (`None`:
/// wry's defaults; the E2E build adds a DevTools port) and whether pages share renderers. Every
/// window gets the result, so all of them match the one environment.
pub(crate) fn args_for(existing: Option<&str>, share: bool) -> Option<String> {
    let base = existing.map(str::trim).filter(|a| !a.is_empty());
    if !share {
        return base.map(str::to_string);
    }
    let mut out = base.unwrap_or(WRY_DEFAULT).to_string();
    if !out.split_whitespace().any(|a| a == SHARE_ARG) {
        out.push(' ');
        out.push_str(SHARE_ARG);
    }
    Some(out)
}

/// Writes this run's arguments into every window of the Tauri config, before the app is built.
/// The first window that sets arguments decides the base (the E2E overlay sets the same on all).
pub(crate) fn apply<R: tauri::Runtime>(ctx: &mut tauri::Context<R>, share: bool) {
    let windows = &mut ctx.config_mut().app.windows;
    let existing = windows.iter().find_map(|w| w.additional_browser_args.clone());
    let args = args_for(existing.as_deref(), share);
    for w in windows.iter_mut() {
        w.additional_browser_args = args.clone();
    }
    let _ = ARGS.set(args);
    eprintln!(
        "[Lens UI] Lens pages {}.",
        if share { "share renderers (--process-per-site)" } else { "each have their own renderer" }
    );
}

/// The arguments every Lens window must be built with (`None`: wry's defaults).
pub(crate) fn args() -> Option<String> {
    ARGS.get().cloned().flatten()
}

/// True when Lens's pages share renderers this run.
pub(crate) fn sharing() -> bool {
    args().is_some_and(|a| a.split_whitespace().any(|x| x == SHARE_ARG))
}

/// Gives a window built in code the same browser arguments as every other Lens window.
pub(crate) trait LensArgs: Sized {
    fn lens_args(self) -> Self;
}

impl<'a, R: tauri::Runtime, M: tauri::Manager<R>> LensArgs for tauri::WebviewWindowBuilder<'a, R, M> {
    fn lens_args(self) -> Self {
        match args() {
            Some(a) => self.additional_browser_args(&a),
            None => self,
        }
    }
}

impl<R: tauri::Runtime> LensArgs for tauri::webview::WebviewBuilder<R> {
    fn lens_args(self) -> Self {
        match args() {
            Some(a) => self.additional_browser_args(&a),
            None => self,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sharing_adds_the_switch_to_wrys_defaults() {
        assert_eq!(args_for(None, true).as_deref(), Some("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --process-per-site"));
    }

    #[test]
    fn not_sharing_leaves_the_arguments_as_they_were() {
        assert_eq!(args_for(None, false), None);
        assert_eq!(args_for(Some("  "), false), None);
        assert_eq!(args_for(Some("--x"), false).as_deref(), Some("--x"));
    }

    #[test]
    fn the_test_builds_devtools_port_is_kept() {
        let e2e = format!("{WRY_DEFAULT} --remote-debugging-port=9222");
        let out = args_for(Some(&e2e), true).unwrap();
        assert!(out.contains("--remote-debugging-port=9222"));
        assert!(out.contains(WRY_DEFAULT));
        assert!(out.ends_with(SHARE_ARG));
    }

    #[test]
    fn the_switch_is_never_added_twice() {
        let once = args_for(None, true).unwrap();
        assert_eq!(args_for(Some(&once), true).unwrap(), once);
    }

    #[test]
    fn the_setting_and_the_escape_hatch_decide() {
        assert!(wanted(true, false, None));
        assert!(crate::failsafe::features::switch_list().iter().any(|(id, _)| id == SWITCH_ID));
        assert!(wanted(true, false, Some("0")));
        assert!(!wanted(true, false, Some("1")));
        assert!(!wanted(true, false, Some(" 1 ")));
        assert!(!wanted(false, false, None));
        // Safe Mode holds it off even when the saved config predates the setting.
        assert!(!wanted(true, true, None));
    }

    #[test]
    fn every_window_built_in_code_takes_lens_arguments() {
        // A webview built in code without them would be refused by WebView2 (0x8007139F) once the
        // config windows carry arguments. Lens Browser's tabs and pop-ups are the only exception:
        // they live in a profile folder of their own.
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
        let mut missing = Vec::new();
        let mut stack = vec![root];
        while let Some(dir) = stack.pop() {
            for entry in std::fs::read_dir(&dir).unwrap().flatten() {
                let path = entry.path();
                if path.is_dir() {
                    stack.push(path);
                    continue;
                }
                if path.extension().and_then(|e| e.to_str()) != Some("rs") {
                    continue;
                }
                let name = path.to_string_lossy().replace('\\', "/");
                if name.ends_with("app/page_share.rs") || name.contains("/tests/") {
                    continue;
                }
                let text = std::fs::read_to_string(&path).unwrap();
                for (i, _) in text.match_indices("Builder::new(") {
                    let before = &text[..i];
                    if !(before.ends_with("WebviewWindow") || before.ends_with("Webview")) {
                        continue;
                    }
                    let line = before.lines().last().unwrap_or("");
                    if line.trim_start().starts_with("//") {
                        continue;
                    }
                    // The builder chain, up to its `.build()`.
                    let chain = &text[i..];
                    let end = chain.find(".build()").unwrap_or(chain.len());
                    let chain = &chain[..end];
                    let own_profile = chain.contains("data_directory(") || chain.contains("about:blank");
                    if !own_profile && !chain.contains(".lens_args()") {
                        missing.push(format!("{}:{}", name, before.lines().count()));
                    }
                }
            }
        }
        assert!(missing.is_empty(), "webviews built without lens_args(): {missing:?}");
    }
}
