//! Lens Browser's browser-grade settings: privacy, site defaults, passwords and forms, downloads,
//! start-up, address bar and accessibility (docs/plans/browser-settings.md).
//!
//! They sit flat inside `BrowserSettings` (`#[serde(flatten)]`), so `state.json` and the TS
//! `BrowserSettings` see plain fields and older files load with the defaults below.
//!
//! Everything here except the `win` module is pure and unit-tested. `win` hands the switches to
//! each tab's engine: the per-tab settings and the per-space (profile) ones.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::sync::atomic::{AtomicBool, Ordering};

/// Tracking prevention levels, weakest first.
pub const TRACKING_LEVELS: [&str; 4] = ["off", "basic", "balanced", "strict"];
/// What happens when Lens Browser opens for the first time in a run.
pub const STARTUP: [&str; 3] = ["continue", "newtab", "pages"];
/// Most start-up pages.
pub const STARTUP_PAGES_CAP: usize = 10;
/// What a site permission does by default when a site has no saved answer.
pub const PERMISSION_DEFAULTS: [&str; 2] = ["ask", "block"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct PageAccess {
    /// Always show a clear outline around the focused link, button or field.
    pub focus_rings: bool,
    /// Underline every link.
    pub underline_links: bool,
    /// Stop page animations and smooth scrolling.
    pub calm_motion: bool,
}

impl PageAccess {
    pub fn any(&self) -> bool {
        self.focus_rings || self.underline_links || self.calm_motion
    }
}

/// The Google apps a tile can be (mirrors `GOOGLE_APPS` in src/browser/googleApps.ts).
pub const GOOGLE_APPS: [&str; 10] = ["docs", "sheets", "slides", "forms", "drive", "gmail", "calendar", "meet", "keep", "photos"];
/// Google numbers signed-in accounts 0, 1, 2… in sign-in order; the picker offers this many.
pub const GOOGLE_ACCOUNTS: u8 = 5;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct GoogleAppsPrefs {
    /// The Google tiles show in the + list.
    pub on: bool,
    /// Which apps, in the catalogue's order.
    pub apps: Vec<String>,
    /// "home" (the app's own list of your files) or "new" (a new blank file).
    pub opens: String,
    /// Recent Google files, from Lens's history on this PC.
    pub recent: bool,
    /// Which signed-in Google account (0 = the first).
    pub account: u8,
}

impl Default for GoogleAppsPrefs {
    fn default() -> Self {
        Self {
            on: false,
            apps: ["docs", "sheets", "slides", "drive", "gmail", "calendar"].iter().map(|s| s.to_string()).collect(),
            opens: "home".into(),
            recent: true,
            account: 0,
        }
    }
}

impl GoogleAppsPrefs {
    /// Unknown apps out, nothing twice, values in range.
    pub fn repair(&mut self) {
        let mut seen = std::collections::HashSet::new();
        self.apps.retain(|a| GOOGLE_APPS.contains(&a.as_str()) && seen.insert(a.clone()));
        if self.opens != "home" && self.opens != "new" {
            self.opens = "home".into();
        }
        self.account = self.account.min(GOOGLE_ACCOUNTS - 1);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct BrowserPrefs {
    /// Engine tracking prevention: off, basic, balanced (default) or strict (also blocks most
    /// third-party cookies).
    pub tracking_level: String,
    /// Send "Do Not Track" and "Global Privacy Control" with every request.
    pub do_not_track: bool,
    /// Open `http://` addresses over `https://` (not localhost or the local network).
    pub https_first: bool,
    /// Check pages and downloads against the unsafe-site list.
    pub safe_browsing: bool,
    /// Let sites run JavaScript. Lens's own page helpers keep working either way.
    pub javascript: bool,
    /// Offer to save passwords.
    pub save_passwords: bool,
    /// Fill in addresses and other forms.
    pub autofill: bool,
    /// Where downloads go when no rule fits ("" = the Windows Downloads folder).
    pub download_folder: String,
    /// Ask where to save each file.
    pub ask_where_to_save: bool,
    /// Open the Downloads list when a download starts.
    pub downloads_open_panel: bool,
    /// continue (default), newtab or pages.
    pub startup: String,
    pub startup_pages: Vec<String>,
    /// Suggestions in the address bar from your history, bookmarks and open tabs.
    pub suggestions: bool,
    pub page_access: PageAccess,
    /// Show a link's address at the bottom of the page when you point at it.
    pub status_bar: bool,
    pub pinch_zoom: bool,
    pub swipe_nav: bool,
    /// Site permission kind → "ask" or "block" (missing = ask).
    pub permission_defaults: BTreeMap<String, String>,
    /// Settings › Languages: learning words while you browse and translating pages (learn.rs).
    pub learn: super::learn::LearnPrefs,
    /// Settings › Profile › Google apps: Google tiles and recent Google files in the + list
    /// (src/browser/googleApps.ts). Off by default; Lens never contacts Google for it.
    pub google_apps: GoogleAppsPrefs,
}

impl Default for BrowserPrefs {
    fn default() -> Self {
        Self {
            tracking_level: "balanced".into(),
            do_not_track: true,
            https_first: false,
            safe_browsing: true,
            javascript: true,
            save_passwords: true,
            autofill: true,
            download_folder: String::new(),
            ask_where_to_save: false,
            downloads_open_panel: true,
            startup: "continue".into(),
            startup_pages: vec![],
            suggestions: true,
            page_access: PageAccess::default(),
            status_bar: true,
            pinch_zoom: true,
            swipe_nav: true,
            permission_defaults: BTreeMap::new(),
            learn: super::learn::LearnPrefs::default(),
            google_apps: GoogleAppsPrefs::default(),
        }
    }
}

impl BrowserPrefs {
    /// Puts anything a hand-edited or older file got wrong back in range.
    pub fn repair(&mut self) {
        let d = BrowserPrefs::default();
        self.learn.repair();
        self.google_apps.repair();
        if !TRACKING_LEVELS.contains(&self.tracking_level.as_str()) {
            self.tracking_level = d.tracking_level;
        }
        if !STARTUP.contains(&self.startup.as_str()) {
            self.startup = d.startup;
        }
        let mut seen = std::collections::HashSet::new();
        self.startup_pages.retain(|u| super::model::is_web_url(u) && u.len() <= super::model::MAX_URL && seen.insert(u.clone()));
        self.startup_pages.truncate(STARTUP_PAGES_CAP);
        if self.download_folder.len() > 1024 {
            self.download_folder.clear();
        }
        self.permission_defaults.retain(|k, v| super::permissions::is_kind(k) && PERMISSION_DEFAULTS.contains(&v.as_str()) && v != "ask");
    }

    /// Kinds sites may not ask for at all.
    pub fn blocked_kinds(&self) -> Vec<String> {
        self.permission_defaults.iter().filter(|(_, v)| v.as_str() == "block").map(|(k, _)| k.clone()).collect()
    }
}

/// Where an `http://` address goes when "Always use secure connections" is on: the same address
/// over https, unless it is local (localhost, a bare name, a private or loopback IP).
pub fn https_upgrade(url: &str) -> Option<String> {
    let u = tauri::Url::parse(url).ok()?;
    if u.scheme() != "http" {
        return None;
    }
    let host = u.host_str()?.trim_matches(|c| c == '[' || c == ']').to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") || host.ends_with(".lan") || host.ends_with(".internal") || (!host.contains('.') && !host.contains(':')) {
        return None;
    }
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        let local = match ip {
            std::net::IpAddr::V4(v) => v.is_private() || v.is_loopback() || v.is_link_local() || v.is_unspecified(),
            std::net::IpAddr::V6(v) => v.is_loopback() || v.is_unspecified() || (v.segments()[0] & 0xfe00) == 0xfc00 || (v.segments()[0] & 0xffc0) == 0xfe80,
        };
        if local {
            return None;
        }
    }
    // An explicit port other than 80 usually means a dev server or appliance: leave it alone.
    if u.port().is_some_and(|p| p != 80) {
        return None;
    }
    let mut up = u.clone();
    up.set_scheme("https").ok()?;
    let _ = up.set_port(None);
    Some(up.to_string())
}

/// The page style behind Accessibility's page switches (empty when all are off).
pub fn page_access_css(a: &PageAccess) -> String {
    let mut css = String::new();
    if a.focus_rings {
        css.push_str(":focus-visible,a:focus,button:focus,input:focus,select:focus,textarea:focus{outline:3px solid #1a73e8 !important;outline-offset:2px !important}");
    }
    if a.underline_links {
        css.push_str("a[href]{text-decoration:underline !important;text-underline-offset:2px !important}");
    }
    if a.calm_motion {
        css.push_str("*,*::before,*::after{animation-duration:0.001s !important;animation-iteration-count:1 !important;transition-duration:0.001s !important;scroll-behavior:auto !important}");
    }
    css
}

/// A script that sets (or clears) the Accessibility page style. Safe to run again on a live page.
pub fn page_access_script(a: &PageAccess) -> String {
    let css = serde_json::to_string(&page_access_css(a)).unwrap_or_else(|_| "\"\"".into());
    format!(
        "(()=>{{const css={css};const id='lens-page-access';const put=()=>{{let s=document.getElementById(id);if(!css){{s&&s.remove();return}}if(!s){{s=document.createElement('style');s.id=id;(document.head||document.documentElement).appendChild(s)}}s.textContent=css}};if(document.documentElement)put();else document.addEventListener('DOMContentLoaded',put,{{once:true}})}})();"
    )
}

/// Tells pages that "Global Privacy Control" is on (the header alone doesn't reach scripts).
pub const GPC_SCRIPT: &str = "try{Object.defineProperty(Navigator.prototype,'globalPrivacyControl',{get:()=>true,configurable:true})}catch(e){}";

static DNT: AtomicBool = AtomicBool::new(true);

/// Publishes the Do Not Track switch for the request handler (it runs on the UI thread and must
/// not wait on the browser lock).
pub fn publish(p: &BrowserPrefs) {
    DNT.store(p.do_not_track, Ordering::Relaxed);
    super::permissions::publish_blocked(p.blocked_kinds());
}

pub fn dnt_on() -> bool {
    DNT.load(Ordering::Relaxed)
}

/// The engine switches one tab needs, copied out of the settings so the UI-thread closure owns them.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct EnginePrefs {
    pub javascript: bool,
    pub status_bar: bool,
    pub save_passwords: bool,
    pub autofill: bool,
    pub pinch_zoom: bool,
    pub swipe_nav: bool,
    pub safe_browsing: bool,
    /// Index into TRACKING_LEVELS.
    pub tracking: usize,
}

impl EnginePrefs {
    pub fn of(p: &BrowserPrefs) -> Self {
        Self {
            javascript: p.javascript,
            status_bar: p.status_bar,
            save_passwords: p.save_passwords,
            autofill: p.autofill,
            pinch_zoom: p.pinch_zoom,
            swipe_nav: p.swipe_nav,
            safe_browsing: p.safe_browsing,
            tracking: TRACKING_LEVELS.iter().position(|l| *l == p.tracking_level).unwrap_or(2),
        }
    }

    /// The engine starts with scripts and the unsafe-site check on, and a switch counts from the
    /// next page. With one of them off, a new page view must be told before it opens its first page.
    pub fn before_first_page(&self) -> bool {
        !self.javascript || !self.safe_browsing
    }
}

/// What "Clear browsing data" can clear. The engine kinds go to every space (`host::clear_spaces`);
/// history, downloads and permissions are Lens's own lists.
#[derive(Debug, Clone, Copy, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct ClearKinds {
    pub history: bool,
    pub cookies: bool,
    pub cache: bool,
    pub downloads: bool,
    pub passwords: bool,
    pub autofill: bool,
    pub permissions: bool,
}

impl ClearKinds {
    pub fn engine_any(&self) -> bool {
        self.cookies || self.cache || self.passwords || self.autofill || self.history
    }
}

/// The folder downloads go to with no rule: the chosen folder if it still exists.
pub fn download_dir(p: &BrowserPrefs) -> Option<std::path::PathBuf> {
    let d = p.download_folder.trim();
    if d.is_empty() {
        return None;
    }
    let path = std::path::PathBuf::from(d);
    path.is_dir().then_some(path)
}

#[cfg(windows)]
pub mod win {
    //! The engine side. Every call is best effort: an older runtime without an interface keeps
    //! its default for that one switch.
    use super::{ClearKinds, EnginePrefs};
    use tauri::Webview;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::ClearBrowsingDataCompletedHandler;
    use windows_core::Interface;

    fn level(i: usize) -> COREWEBVIEW2_TRACKING_PREVENTION_LEVEL {
        match i {
            0 => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_NONE,
            1 => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BASIC,
            3 => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_STRICT,
            _ => COREWEBVIEW2_TRACKING_PREVENTION_LEVEL_BALANCED,
        }
    }

    /// Applies the switches to one tab and its space's profile.
    pub fn apply(view: &Webview, p: EnginePrefs) {
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            if let Ok(s) = unsafe { core.Settings() } {
                unsafe {
                    let _ = s.SetIsScriptEnabled(p.javascript);
                    let _ = s.SetIsStatusBarEnabled(p.status_bar);
                }
                if let Ok(s4) = s.cast::<ICoreWebView2Settings4>() {
                    unsafe {
                        let _ = s4.SetIsPasswordAutosaveEnabled(p.save_passwords);
                        let _ = s4.SetIsGeneralAutofillEnabled(p.autofill);
                    }
                }
                if let Ok(s5) = s.cast::<ICoreWebView2Settings5>() {
                    let _ = unsafe { s5.SetIsPinchZoomEnabled(p.pinch_zoom) };
                }
                if let Ok(s6) = s.cast::<ICoreWebView2Settings6>() {
                    let _ = unsafe { s6.SetIsSwipeNavigationEnabled(p.swipe_nav) };
                }
                // Works because the engine starts with the check available (host.rs `SPACE_ARGS`).
                // From the page's next navigation; the check runs while any page of the space asks.
                if let Ok(s8) = s.cast::<ICoreWebView2Settings8>() {
                    let _ = unsafe { s8.SetIsReputationCheckingRequired(p.safe_browsing) };
                }
            }
            let Ok(c13) = core.cast::<ICoreWebView2_13>() else { return };
            let Ok(profile) = (unsafe { c13.Profile() }) else { return };
            if let Ok(p3) = profile.cast::<ICoreWebView2Profile3>() {
                let _ = unsafe { p3.SetPreferredTrackingPreventionLevel(level(p.tracking)) };
            }
            if let Ok(p6) = profile.cast::<ICoreWebView2Profile6>() {
                unsafe {
                    let _ = p6.SetIsPasswordAutosaveEnabled(p.save_passwords);
                    let _ = p6.SetIsGeneralAutofillEnabled(p.autofill);
                }
            }
        });
    }

    /// The longest Lens waits for the engine to clear one space (a big cache takes seconds).
    const CLEAR_WAIT: std::time::Duration = std::time::Duration::from_secs(30);

    /// Clears engine data in this page's space since `since_ms` (0 = all time) and waits for the
    /// engine's answer. True only when it says the data is gone. Never on the main thread: the
    /// answer arrives there.
    pub fn clear(view: &Webview, kinds: ClearKinds, since_ms: u64) -> bool {
        let mut k = 0i32;
        if kinds.cookies {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_SITE.0;
        }
        if kinds.cache {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE.0 | COREWEBVIEW2_BROWSING_DATA_KINDS_CACHE_STORAGE.0;
        }
        if kinds.history {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_BROWSING_HISTORY.0;
        }
        if kinds.downloads {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_DOWNLOAD_HISTORY.0;
        }
        if kinds.passwords {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_PASSWORD_AUTOSAVE.0;
        }
        if kinds.autofill {
            k |= COREWEBVIEW2_BROWSING_DATA_KINDS_GENERAL_AUTOFILL.0;
        }
        if k == 0 {
            return true;
        }
        let start = since_ms as f64 / 1000.0;
        let end = super::super::host::now() as f64 / 1000.0 + 60.0;
        // Every early return below drops `tx`, which ends the wait at once.
        let (tx, rx) = std::sync::mpsc::channel::<bool>();
        let asked = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            let Ok(c13) = core.cast::<ICoreWebView2_13>() else { return };
            let Ok(profile) = (unsafe { c13.Profile() }) else { return };
            let Ok(p2) = profile.cast::<ICoreWebView2Profile2>() else { return };
            let done = ClearBrowsingDataCompletedHandler::create(Box::new(move |hr| {
                let _ = tx.send(hr.is_ok());
                Ok(())
            }));
            let _ = unsafe { p2.ClearBrowsingDataInTimeRange(COREWEBVIEW2_BROWSING_DATA_KINDS(k), start, end, &done) };
        });
        asked.is_ok() && rx.recv_timeout(CLEAR_WAIT).unwrap_or(false)
    }
}

#[cfg(not(windows))]
pub mod win {
    use super::{ClearKinds, EnginePrefs};
    use tauri::Webview;
    pub fn apply(_view: &Webview, _p: EnginePrefs) {}
    pub fn clear(_view: &Webview, _kinds: ClearKinds, _since_ms: u64) -> bool {
        false
    }
}

/// Windows' own file dialogs for Downloads (pick a folder, save a file as).
#[cfg(windows)]
pub mod dialogs {
    use std::path::{Path, PathBuf};
    use windows::core::{HSTRING, PWSTR};
    use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_INPROC_SERVER};
    use windows::Win32::UI::Shell::{FileOpenDialog, FileSaveDialog, IFileOpenDialog, IFileSaveDialog, IShellItem, SHCreateItemFromParsingName, FOS_PICKFOLDERS, SIGDN_FILESYSPATH};

    fn item_path(item: &IShellItem) -> Option<PathBuf> {
        unsafe {
            let p: PWSTR = item.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
            let s = p.to_string().ok();
            CoTaskMemFree(Some(p.0 as _));
            s.map(PathBuf::from)
        }
    }

    fn folder_item(dir: &Path) -> Option<IShellItem> {
        unsafe { SHCreateItemFromParsingName(&HSTRING::from(dir.as_os_str()), None).ok() }
    }

    /// "Choose a folder". Must run on a thread with COM (the UI thread is).
    pub fn pick_folder(start: Option<&Path>) -> Option<PathBuf> {
        unsafe {
            let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
            let opts = d.GetOptions().ok()?;
            d.SetOptions(opts | FOS_PICKFOLDERS).ok()?;
            let _ = d.SetTitle(&HSTRING::from("Where downloads go"));
            if let Some(item) = start.and_then(folder_item) {
                let _ = d.SetFolder(&item);
            }
            d.Show(None).ok()?;
            item_path(&d.GetResult().ok()?)
        }
    }

    /// "Open a file" with one or more filters, like ("Passwords file (*.csv)", "*.csv").
    pub fn pick_file(title: &str, filters: &[(&str, &str)]) -> Option<PathBuf> {
        use windows::Win32::UI::Shell::Common::COMDLG_FILTERSPEC;
        unsafe {
            let d: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
            let _ = d.SetTitle(&HSTRING::from(title));
            let names: Vec<HSTRING> = filters.iter().map(|(n, _)| HSTRING::from(*n)).collect();
            let specs: Vec<HSTRING> = filters.iter().map(|(_, s)| HSTRING::from(*s)).collect();
            let list: Vec<COMDLG_FILTERSPEC> = names
                .iter()
                .zip(&specs)
                .map(|(n, s)| COMDLG_FILTERSPEC { pszName: windows::core::PCWSTR(n.as_ptr()), pszSpec: windows::core::PCWSTR(s.as_ptr()) })
                .collect();
            if !list.is_empty() {
                let _ = d.SetFileTypes(&list);
            }
            d.Show(None).ok()?;
            item_path(&d.GetResult().ok()?)
        }
    }

    /// "Save as", starting at `suggested`. None when cancelled.
    pub fn save_as(suggested: &Path) -> Option<PathBuf> {
        unsafe {
            let d: IFileSaveDialog = CoCreateInstance(&FileSaveDialog, None, CLSCTX_INPROC_SERVER).ok()?;
            if let Some(name) = suggested.file_name() {
                let _ = d.SetFileName(&HSTRING::from(name));
            }
            if let Some(item) = suggested.parent().and_then(folder_item) {
                let _ = d.SetFolder(&item);
            }
            d.Show(None).ok()?;
            item_path(&d.GetResult().ok()?)
        }
    }
}

#[cfg(not(windows))]
pub mod dialogs {
    use std::path::{Path, PathBuf};
    pub fn pick_folder(_start: Option<&Path>) -> Option<PathBuf> {
        None
    }
    pub fn save_as(_suggested: &Path) -> Option<PathBuf> {
        None
    }
    pub fn pick_file(_title: &str, _filters: &[(&str, &str)]) -> Option<PathBuf> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn google_apps_start_off_and_repair() {
        let p: BrowserPrefs = serde_json::from_str("{}").unwrap();
        assert!(!p.google_apps.on, "Google apps are off until the person turns them on");
        assert_eq!(p.google_apps.apps.len(), 6);
        let mut p: BrowserPrefs = serde_json::from_str(r#"{"googleApps":{"on":true,"apps":["docs","docs","nope","gmail"],"opens":"odd","account":40}}"#).unwrap();
        p.repair();
        assert!(p.google_apps.on);
        assert_eq!(p.google_apps.apps, vec!["docs", "gmail"]);
        assert_eq!(p.google_apps.opens, "home");
        assert_eq!(p.google_apps.account, GOOGLE_ACCOUNTS - 1);
        assert!(p.google_apps.recent, "a missing field takes its default");
        let back = serde_json::to_value(&p).unwrap();
        assert_eq!(back["googleApps"]["apps"][1], "gmail");
    }

    #[test]
    fn old_files_load_with_the_defaults() {
        let p: BrowserPrefs = serde_json::from_str("{}").unwrap();
        assert_eq!(p, BrowserPrefs::default());
        assert_eq!(p.tracking_level, "balanced");
        assert!(p.do_not_track && p.javascript && p.safe_browsing && !p.https_first);
    }

    #[test]
    fn repair_puts_bad_values_back() {
        let mut p = BrowserPrefs { tracking_level: "max".into(), startup: "x".into(), ..Default::default() };
        p.startup_pages = vec!["https://a.com".into(), "https://a.com".into(), "file:///c:/x".into()];
        p.permission_defaults.insert("camera".into(), "block".into());
        p.permission_defaults.insert("microphone".into(), "ask".into());
        p.permission_defaults.insert("teleport".into(), "block".into());
        p.repair();
        assert_eq!(p.tracking_level, "balanced");
        assert_eq!(p.startup, "continue");
        assert_eq!(p.startup_pages, vec!["https://a.com".to_string()]);
        assert_eq!(p.blocked_kinds(), vec!["camera".to_string()]);
        assert_eq!(p.permission_defaults.len(), 1);
    }

    #[test]
    fn https_upgrade_skips_local_addresses() {
        assert_eq!(https_upgrade("http://example.com/a?b=1").as_deref(), Some("https://example.com/a?b=1"));
        assert_eq!(https_upgrade("http://example.com:80/").as_deref(), Some("https://example.com/"));
        assert_eq!(https_upgrade("https://example.com/"), None);
        for local in ["http://localhost:3000/", "http://192.168.1.1/", "http://10.0.0.5/", "http://127.0.0.1/", "http://router/", "http://nas.local/", "http://example.com:8080/", "http://[::1]/"] {
            assert_eq!(https_upgrade(local), None, "{local}");
        }
    }

    #[test]
    fn page_access_css_follows_the_switches() {
        assert!(page_access_css(&PageAccess::default()).is_empty());
        let css = page_access_css(&PageAccess { underline_links: true, ..Default::default() });
        assert!(css.contains("text-decoration:underline") && !css.contains("outline"));
        let js = page_access_script(&PageAccess { calm_motion: true, ..Default::default() });
        assert!(js.contains("lens-page-access") && js.contains("animation-duration"));
    }

    #[test]
    fn engine_prefs_map_the_tracking_level() {
        let p = BrowserPrefs { tracking_level: "strict".into(), ..Default::default() };
        assert_eq!(EnginePrefs::of(&p).tracking, 3);
        assert_eq!(EnginePrefs::of(&BrowserPrefs::default()).tracking, 2);
    }

    #[test]
    fn a_switch_that_is_off_is_off_for_the_first_page_too() {
        let of = |p: BrowserPrefs| EnginePrefs::of(&p).before_first_page();
        assert!(!of(BrowserPrefs::default()), "nothing to wait for");
        assert!(of(BrowserPrefs { safe_browsing: false, ..Default::default() }));
        assert!(of(BrowserPrefs { javascript: false, ..Default::default() }));
    }
}
