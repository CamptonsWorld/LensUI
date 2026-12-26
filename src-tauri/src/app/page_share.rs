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
//! What sharing changes: a page that holds its script thread holds the pages it shares with, and a
//! renderer crash takes all of them. So Lens runs **two** shared renderers, not one
//! (docs/plans/engine-split.md): the *desktop* engine for the Dock, Top Bar and desktop tab (every
//! display's copy too), and the *rest* engine for Backdrop and every other page. A Backdrop that
//! brings its renderer down leaves the Dock alone.
//!
//! How the two are kept apart: the desktop pages are served with
//! `Document-Isolation-Policy: isolate-and-credentialless`. Chromium never puts such a page in a
//! process with pages that lack it, and `--process-per-site` then keeps one renderer for each kind.
//! The address stays the same, so both halves still share `localStorage`, permissions and IPC. A
//! WebView2 too old to know the header (before 137) ignores it and runs one renderer, as before.
//! Both renderers still belong to one WebView2 browser process: if that ends, both go.
//!
//! `LENS_ONE_ENGINE=1` puts every page back in one renderer for a run (tests/e2e/failsafe.mjs uses
//! it to prove its freeze check can fail).
//!
//! Off with Settings › Windows & Keys "Lens pages share engines" (`func.sharePages`), in Safe Mode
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

/// `LENS_ONE_ENGINE=1`: the desktop pages share the one renderer with everything else this run.
pub(crate) const ONE_ENGINE_ENV: &str = "LENS_ONE_ENGINE";
/// The response header that keeps the desktop pages out of the other pages' renderer.
const ISOLATION_HEADER: &str = "document-isolation-policy";
const ISOLATION_VALUE: &str = "isolate-and-credentialless";

/// Which shared renderer a Lens page lives in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Engine {
    /// The Dock, Top Bar and desktop tab: what the person needs to use the PC.
    Desktop,
    /// Backdrop and every other Lens page.
    Rest,
}

/// Pure: the engine a window belongs to, by label.
pub(crate) fn engine_of(label: &str) -> Engine {
    let desktop = matches!(label, "dock" | "topbar" | "desktopfolder")
        || label.starts_with(crate::app::extra_docks::PREFIX)
        || label.starts_with("topbar-");
    if desktop { Engine::Desktop } else { Engine::Rest }
}

/// Pure: the engine a page's address belongs to (`...?surface=dock`). `None` for anything that is
/// not one of Lens's own surfaces: a plug-in's frame, the start-up bar, a blank page.
pub(crate) fn engine_of_url(url: &str) -> Option<Engine> {
    let u = tauri::Url::parse(url).ok()?;
    if !matches!(u.host_str(), Some("tauri.localhost" | "localhost")) {
        return None;
    }
    let surface = u.query_pairs().find(|(k, _)| k == "surface")?.1.into_owned();
    Some(engine_of(&surface))
}

/// Pure: of a WebView2 environment's renderers (process id, the addresses of its pages), the ones
/// to end when `engine` hangs. With one engine a renderer holds pages of both, and matches either.
/// If no renderer can be told apart at all (a WebView2 that lists no pages), every one.
pub(crate) fn renderers_of(engine: Engine, renderers: &[(u32, Vec<String>)]) -> Vec<u32> {
    let holds = |urls: &[String], e: Option<Engine>| urls.iter().filter_map(|u| engine_of_url(u)).any(|x| e.is_none_or(|e| e == x));
    if !renderers.iter().any(|(_, urls)| holds(urls, None)) {
        return renderers.iter().map(|(pid, _)| *pid).collect();
    }
    renderers.iter().filter(|(_, urls)| holds(urls, Some(engine))).map(|(pid, _)| *pid).collect()
}

/// Whether the two engines are apart this run. Set once by [`apply`].
static SPLIT: OnceLock<bool> = OnceLock::new();

/// True when the desktop pages run in a renderer of their own this run.
pub(crate) fn split() -> bool {
    SPLIT.get().copied().unwrap_or(false)
}

/// Pure: apart only while pages share renderers at all (otherwise every page has its own).
pub(crate) fn split_wanted(share: bool, one_engine_env: Option<&str>) -> bool {
    share && one_engine_env.map(str::trim) != Some("1")
}

/// Adds the header to a page's answer. Only documents need it.
fn isolate(headers: &mut tauri::http::HeaderMap) {
    use tauri::http::{header::CONTENT_TYPE, HeaderName, HeaderValue};
    let is_page = headers.get(CONTENT_TYPE).and_then(|v| v.to_str().ok()).is_some_and(|v| v.starts_with("text/html"));
    if is_page {
        headers.insert(HeaderName::from_static(ISOLATION_HEADER), HeaderValue::from_static(ISOLATION_VALUE));
    }
}

/// Puts a window built from the Tauri config in its engine. Every `from_config` build of a Dock,
/// Top Bar or desktop tab must go through this, or that page lands with the rest.
pub(crate) trait LensEngine: Sized {
    fn lens_engine(self, label: &str) -> Self;
}

impl<'a, R: tauri::Runtime, M: tauri::Manager<R>> LensEngine for tauri::WebviewWindowBuilder<'a, R, M> {
    fn lens_engine(self, label: &str) -> Self {
        if !split() || engine_of(label) != Engine::Desktop {
            return self;
        }
        self.on_web_resource_request(|_, response| isolate(response.headers_mut()))
    }
}

/// Builds the desktop windows [`apply`] took over from Tauri. Called first thing in setup, which
/// is when Tauri would have built them itself.
pub(crate) fn build_desktop_windows<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> tauri::Result<()> {
    if !split() {
        return Ok(());
    }
    for w in app.config().app.windows.iter().filter(|w| engine_of(&w.label) == Engine::Desktop) {
        super::start_watch::step(&format!("building the {} window", w.label));
        tauri::WebviewWindowBuilder::from_config(app, w)?.lens_engine(&w.label).build()?;
    }
    Ok(())
}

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
    let split = split_wanted(share, std::env::var(ONE_ENGINE_ENV).ok().as_deref());
    let windows = &mut ctx.config_mut().app.windows;
    let existing = windows.iter().find_map(|w| w.additional_browser_args.clone());
    let args = args_for(existing.as_deref(), share);
    for w in windows.iter_mut() {
        w.additional_browser_args = args.clone();
        // Tauri builds these itself without a chance to add the header: Lens does it instead.
        if split && engine_of(&w.label) == Engine::Desktop {
            w.create = false;
        }
    }
    let _ = ARGS.set(args);
    let _ = SPLIT.set(split);
    eprintln!(
        "[Lens UI] Lens pages {}.",
        match (share, split) {
            (true, true) => "share two renderers: the Dock, Top Bar and desktop tab, and the rest (--process-per-site)",
            (true, false) => "share one renderer (--process-per-site)",
            _ => "each have their own renderer",
        }
    );
}

/// The arguments every Lens window must be built with (`None`: wry's defaults).
pub(crate) fn args() -> Option<String> {
    ARGS.get().cloned().flatten()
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
    fn the_desktop_engine_holds_only_what_the_desktop_needs() {
        for l in ["dock", "dock-2", "topbar", "topbar-1", "desktopfolder"] {
            assert_eq!(engine_of(l), Engine::Desktop, "{l}");
        }
        for l in ["wallpaper", "wallpaper-1", "settings", "notifications", "deskwidgets", "browser-ui", "boot", "cursorfx"] {
            assert_eq!(engine_of(l), Engine::Rest, "{l}");
        }
        // The pages the load guard brings back are the ones kept apart.
        for l in crate::app::loadguard::GUARDED {
            assert_eq!(engine_of(l), Engine::Desktop, "{l}");
        }
    }

    #[test]
    fn a_hung_engine_is_told_apart_by_its_pages() {
        let url = |s: &str| format!("http://tauri.localhost/index.html?surface={s}");
        assert_eq!(engine_of_url(&url("dock")), Some(Engine::Desktop));
        assert_eq!(engine_of_url(&url("wallpaper&idle=1")), Some(Engine::Rest));
        assert_eq!(engine_of_url("http://tauri.localhost/boot.html"), None);
        assert_eq!(engine_of_url("https://example.com/?surface=dock"), None);
        assert_eq!(engine_of_url("about:blank"), None);

        let two = vec![(10, vec![url("dock"), url("topbar")]), (20, vec![url("wallpaper"), url("settings")]), (30, vec!["http://asset.localhost/plugin".into()])];
        assert_eq!(renderers_of(Engine::Desktop, &two), [10]);
        assert_eq!(renderers_of(Engine::Rest, &two), [20]);
        let one = vec![(10, vec![url("dock"), url("wallpaper")])];
        assert_eq!(renderers_of(Engine::Desktop, &one), [10]);
        assert_eq!(renderers_of(Engine::Rest, &one), [10]);
        // The engine is not there: leave the other one alone.
        assert_eq!(renderers_of(Engine::Rest, &two[..1]), Vec::<u32>::new());
        // No addresses to go by.
        assert_eq!(renderers_of(Engine::Rest, &[(10, vec![]), (20, vec![])]), [10, 20]);
    }

    #[test]
    fn two_engines_only_while_pages_share() {
        assert!(split_wanted(true, None));
        assert!(split_wanted(true, Some("0")));
        assert!(!split_wanted(true, Some("1")));
        assert!(!split_wanted(false, None));
    }

    #[test]
    fn only_documents_carry_the_isolation_header() {
        use tauri::http::{header::CONTENT_TYPE, HeaderMap, HeaderValue};
        let mut page = HeaderMap::new();
        page.insert(CONTENT_TYPE, HeaderValue::from_static("text/html"));
        isolate(&mut page);
        assert_eq!(page.get(ISOLATION_HEADER).unwrap(), ISOLATION_VALUE);
        let mut script = HeaderMap::new();
        script.insert(CONTENT_TYPE, HeaderValue::from_static("text/javascript"));
        isolate(&mut script);
        assert!(script.get(ISOLATION_HEADER).is_none());
    }

    #[test]
    fn every_config_build_of_a_desktop_page_picks_its_engine() {
        // Without `.lens_engine(` a rebuilt or extra Dock would land in Backdrop's renderer.
        for (name, src) in [
            ("extra_docks.rs", include_str!("extra_docks.rs")),
            ("integration.rs", include_str!("integration.rs")),
            ("setup.rs", include_str!("setup.rs")),
        ] {
            for (i, _) in src.match_indices("WebviewWindowBuilder::from_config(") {
                let chain = &src[i..];
                let end = chain.find(".build()").unwrap_or(chain.len());
                assert!(chain[..end].contains(".lens_engine("), "{name}: a from_config build without lens_engine()");
            }
        }
        let lib = include_str!("../lib.rs");
        let setup = &lib[lib.find(".setup(move |app| {").unwrap()..];
        assert!(setup.find("build_desktop_windows(").unwrap() < setup.find("start_ask::begin(").unwrap());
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
