//! Settings › Privacy › Always use secure connections, without the loop.
//!
//! An `http://` address is tried over https once. When that fails (no https, a bad certificate)
//! or the site sends the tab straight back to http, Lens stops and asks under the address bar:
//! open the site without a secure connection, or leave it. "Open anyway" is remembered for that
//! site until Lens closes, so the question comes once.
//!
//! The decisions are plain data (`Upgrades`), tested below; `win` only feeds them what WebView2
//! reports. Nothing here takes the browser runtime lock: it runs on the UI thread.

use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, OnceLock};

use tauri::{AppHandle, Emitter};

/// The offers waiting for an answer, sent whole whenever the list changes.
pub const EVT_INSECURE: &str = "lens://browser/insecure";

/// A site that sends the tab back to http this soon after its https page loaded is bouncing it.
const BOUNCE_AFTER_LOAD_MS: u64 = 5_000;
/// An https try that never reported back is forgotten after this long.
const TRY_STALE_MS: u64 = 30_000;

/// What the bar under the address bar shows: this site has no working secure connection.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
pub struct InsecureOffer {
    pub tab: String,
    pub host: String,
    /// The `http://` address the person was going to.
    pub url: String,
}

/// What to do with a navigation.
#[derive(Debug, PartialEq)]
pub enum Step {
    /// Let it through as it is.
    Go,
    /// Stop it and open this https address instead.
    Upgrade(String),
    /// Stop it and ask (the offer is now waiting).
    Offer,
}

/// How a navigation ended.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Ended {
    Loaded,
    /// The secure connection itself failed: nothing answered on https, or the certificate is bad.
    NoSecureConnection,
    /// Anything else: cancelled, offline, a name that doesn't exist, an error page from the site.
    Other,
}

struct Try {
    host: String,
    /// The http address that was upgraded.
    http: String,
    at: u64,
    loaded_at: Option<u64>,
}

fn host_of(url: &str) -> Option<String> {
    tauri::Url::parse(url).ok()?.host_str().map(|h| h.to_ascii_lowercase())
}

#[derive(Default)]
pub struct Upgrades {
    /// Sites the person chose to open on http, until Lens closes.
    allowed: HashSet<String>,
    /// The https try in flight (or just landed) for a tab.
    tries: HashMap<String, Try>,
    offers: HashMap<String, InsecureOffer>,
}

impl Upgrades {
    /// A tab is about to go to `url`.
    pub fn step(&mut self, tab: &str, url: &str, now: u64) -> Step {
        let Some(secure) = super::prefs::https_upgrade(url) else { return Step::Go };
        let Some(host) = host_of(url) else { return Step::Go };
        if self.allowed.contains(&host) {
            return Step::Go;
        }
        // Already tried over https, and here is http again: the site sent the tab back.
        let bounced = self.tries.get(tab).is_some_and(|t| {
            t.host == host
                && match t.loaded_at {
                    Some(at) => now.saturating_sub(at) < BOUNCE_AFTER_LOAD_MS,
                    None => now.saturating_sub(t.at) < TRY_STALE_MS,
                }
        });
        if bounced {
            self.tries.remove(tab);
            self.offers.insert(tab.to_string(), InsecureOffer { tab: tab.to_string(), host, url: url.to_string() });
            return Step::Offer;
        }
        self.tries.insert(tab.to_string(), Try { host, http: url.to_string(), at: now, loaded_at: None });
        Step::Upgrade(secure)
    }

    /// A navigation to `url` ended in a tab. True when the waiting offers changed.
    pub fn ended(&mut self, tab: &str, url: &str, how: Ended, now: u64) -> bool {
        let host = host_of(url);
        // The tab shows a page that loaded: the question about the one that didn't no longer applies.
        let mut changed = how == Ended::Loaded && self.offers.remove(tab).is_some();
        // It landed somewhere (maybe after a redirect to another name): the try is over, bar a
        // quick jump back.
        if how == Ended::Loaded {
            if let Some(t) = self.tries.get_mut(tab) {
                t.loaded_at.get_or_insert(now);
            }
            return changed;
        }
        let ours = url.starts_with("https://") && self.tries.get(tab).is_some_and(|t| Some(&t.host) == host.as_ref() && t.loaded_at.is_none());
        if !ours {
            return changed;
        }
        if let Some(t) = self.tries.remove(tab) {
            if how == Ended::NoSecureConnection {
                self.offers.insert(tab.to_string(), InsecureOffer { tab: tab.to_string(), host: t.host, url: t.http });
                changed = true;
            }
        }
        changed
    }

    /// The person answered the bar. `open`: go to the site on http and stop asking about it.
    /// Returns the address to open, if any.
    pub fn answer(&mut self, tab: &str, open: bool) -> Option<String> {
        let offer = self.offers.remove(tab)?;
        if !open {
            return None;
        }
        self.allowed.insert(offer.host);
        Some(offer.url)
    }

    /// A tab closed or went to sleep. True when the waiting offers changed.
    pub fn gone(&mut self, tab: &str) -> bool {
        self.tries.remove(tab);
        self.offers.remove(tab).is_some()
    }

    pub fn waiting(&self) -> Vec<InsecureOffer> {
        let mut v: Vec<InsecureOffer> = self.offers.values().cloned().collect();
        v.sort_by(|a, b| a.tab.cmp(&b.tab));
        v
    }
}

fn state() -> std::sync::MutexGuard<'static, Upgrades> {
    static S: OnceLock<Mutex<Upgrades>> = OnceLock::new();
    S.get_or_init(Mutex::default).lock().unwrap_or_else(|e| e.into_inner())
}

fn publish(app: &AppHandle) {
    let list = state().waiting();
    let _ = app.emit(EVT_INSECURE, list);
}

/// A tab is about to go to `url` with "Always use secure connections" on.
pub fn step(app: &AppHandle, tab: &str, url: &str) -> Step {
    let step = state().step(tab, url, super::host::now());
    if step == Step::Offer {
        publish(app);
    }
    step
}

/// A navigation ended in a tab (from WebView2's NavigationCompleted).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn ended(app: &AppHandle, tab: &str, url: &str, how: Ended) {
    if state().ended(tab, url, how, super::host::now()) {
        publish(app);
    }
}

/// The bar's answer. Returns the http address to open when the person chose to.
pub fn answer(app: &AppHandle, tab: &str, open: bool) -> Option<String> {
    let to = state().answer(tab, open);
    publish(app);
    to
}

pub fn waiting() -> Vec<InsecureOffer> {
    state().waiting()
}

/// A tab's webview closed.
pub fn gone(tab: &str) {
    state().gone(tab);
}

/// Watches how a tab's navigations end.
pub fn attach(app: &AppHandle, view: &tauri::Webview, tab_id: String) {
    #[cfg(windows)]
    win::attach(app, view, tab_id);
    #[cfg(not(windows))]
    let _ = (app, view, tab_id);
}

#[cfg(windows)]
mod win {
    use super::Ended;
    use std::cell::RefCell;
    use std::rc::Rc;
    use tauri::{AppHandle, Webview};
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        COREWEBVIEW2_WEB_ERROR_STATUS, COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT, COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_COMMON_NAME_IS_INCORRECT,
        COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_EXPIRED, COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_IS_INVALID, COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_REVOKED,
        COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED, COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET, COREWEBVIEW2_WEB_ERROR_STATUS_ERROR_HTTP_INVALID_SERVER_RESPONSE,
        COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE, COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT, COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR,
    };
    use webview2_com::{NavigationCompletedEventHandler, NavigationStartingEventHandler};

    /// Failures that mean "https doesn't work here". Offline, an unknown name, a cancelled load
    /// and the site's own error pages (404, 500) are not: http would do no better.
    fn no_secure_connection(status: COREWEBVIEW2_WEB_ERROR_STATUS) -> bool {
        [
            COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT,
            COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE,
            COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT,
            COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED,
            COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET,
            COREWEBVIEW2_WEB_ERROR_STATUS_ERROR_HTTP_INVALID_SERVER_RESPONSE,
            COREWEBVIEW2_WEB_ERROR_STATUS_UNEXPECTED_ERROR,
            COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_COMMON_NAME_IS_INCORRECT,
            COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_EXPIRED,
            COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_IS_INVALID,
            COREWEBVIEW2_WEB_ERROR_STATUS_CERTIFICATE_REVOKED,
        ]
        .contains(&status)
    }

    pub fn attach(app: &AppHandle, view: &Webview, tab_id: String) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            // NavigationCompleted carries no address, so each start notes (navigation id, address).
            // A redirect starts again under the same id and replaces it. UI thread only.
            let started: Rc<RefCell<Vec<(u64, String)>>> = Rc::default();

            let noted = started.clone();
            let handler = NavigationStartingEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.secure_start", Ok(()), || {
                    let Some(args) = args.as_ref() else { return Ok(()) };
                    let mut id = 0u64;
                    let mut uri = windows_core::PWSTR::null();
                    if unsafe { args.NavigationId(&mut id) }.is_ok() && unsafe { args.Uri(&mut uri) }.is_ok() {
                        let url = webview2_com::take_pwstr(uri);
                        let mut list = noted.borrow_mut();
                        list.retain(|(i, _)| *i != id);
                        list.push((id, url));
                        if list.len() > 8 {
                            list.remove(0);
                        }
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_NavigationStarting(&handler, &mut token) };

            let handler = NavigationCompletedEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.secure_end", Ok(()), || {
                    let Some(args) = args.as_ref() else { return Ok(()) };
                    let mut id = 0u64;
                    if unsafe { args.NavigationId(&mut id) }.is_err() {
                        return Ok(());
                    }
                    let url = {
                        let mut list = started.borrow_mut();
                        let Some(at) = list.iter().position(|(i, _)| *i == id) else { return Ok(()) };
                        list.remove(at).1
                    };
                    let mut ok: windows_core::BOOL = false.into();
                    let _ = unsafe { args.IsSuccess(&mut ok) };
                    let how = if ok.as_bool() {
                        Ended::Loaded
                    } else {
                        let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                        let _ = unsafe { args.WebErrorStatus(&mut status) };
                        if no_secure_connection(status) {
                            Ended::NoSecureConnection
                        } else {
                            Ended::Other
                        }
                    };
                    super::ended(&app, &tab_id, &url, how);
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_NavigationCompleted(&handler, &mut token) };
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const HTTP: &str = "http://old.example/page";
    const HTTPS: &str = "https://old.example/page";

    #[test]
    fn http_is_tried_over_https_once() {
        let mut u = Upgrades::default();
        assert_eq!(u.step("t", HTTP, 0), Step::Upgrade(HTTPS.into()));
        assert_eq!(u.step("t", HTTPS, 1), Step::Go, "the https address itself goes through");
        assert_eq!(u.step("t", "http://localhost:3000/", 2), Step::Go, "local addresses are left alone");
        assert!(u.waiting().is_empty());
    }

    #[test]
    fn a_site_that_sends_the_tab_back_to_http_gets_an_offer_not_a_loop() {
        let mut u = Upgrades::default();
        assert_eq!(u.step("t", HTTP, 0), Step::Upgrade(HTTPS.into()));
        // The https address redirects to http before anything loads.
        assert_eq!(u.step("t", HTTP, 300), Step::Offer);
        assert_eq!(u.waiting(), vec![InsecureOffer { tab: "t".into(), host: "old.example".into(), url: HTTP.into() }]);
        // Another tab is not affected.
        assert_eq!(u.step("other", HTTP, 400), Step::Upgrade(HTTPS.into()));
    }

    #[test]
    fn a_page_that_loads_then_jumps_back_to_http_gets_an_offer() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        assert!(!u.ended("t", HTTPS, Ended::Loaded, 1_000));
        assert_eq!(u.step("t", HTTP, 1_500), Step::Offer, "a script sent it straight back");
    }

    #[test]
    fn a_later_http_link_on_a_working_https_site_is_just_upgraded() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        u.ended("t", HTTPS, Ended::Loaded, 1_000);
        assert_eq!(u.step("t", "http://old.example/other", 60_000), Step::Upgrade("https://old.example/other".into()));
    }

    #[test]
    fn a_failed_secure_connection_offers_http() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        assert!(u.ended("t", HTTPS, Ended::NoSecureConnection, 2_000));
        assert_eq!(u.waiting()[0].url, HTTP);
        // https that fails without an upgrade from http is not Lens's to offer on.
        assert!(!u.ended("x", "https://typed.example/", Ended::NoSecureConnection, 2_000));
    }

    #[test]
    fn other_endings_ask_nothing_and_let_the_next_try_start_fresh() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        assert!(!u.ended("t", HTTPS, Ended::Other, 500), "cancelled, offline or a 404");
        assert!(u.waiting().is_empty());
        assert_eq!(u.step("t", HTTP, 600), Step::Upgrade(HTTPS.into()));
        // A try that never reported back goes stale.
        assert_eq!(u.step("t", HTTP, 600 + TRY_STALE_MS), Step::Upgrade(HTTPS.into()));
    }

    #[test]
    fn open_anyway_is_remembered_for_the_site_until_lens_closes() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        u.step("t", HTTP, 100);
        assert_eq!(u.answer("t", true).as_deref(), Some(HTTP));
        assert!(u.waiting().is_empty());
        assert_eq!(u.step("t", HTTP, 200), Step::Go);
        assert_eq!(u.step("other", "http://old.example/else", 300), Step::Go, "the site, in any tab");
        assert_eq!(u.step("t", "http://another.example/", 400), Step::Upgrade("https://another.example/".into()));
        assert_eq!(u.answer("t", true), None, "nothing waiting");
    }

    #[test]
    fn not_now_asks_again_next_time() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        u.step("t", HTTP, 100);
        assert_eq!(u.answer("t", false), None);
        assert!(u.waiting().is_empty());
        assert_eq!(u.step("t", HTTP, 200), Step::Upgrade(HTTPS.into()));
    }

    #[test]
    fn the_offer_goes_when_the_tab_moves_on_or_closes() {
        let mut u = Upgrades::default();
        u.step("t", HTTP, 0);
        u.step("t", HTTP, 100);
        assert!(!u.ended("t", "https://old.example/", Ended::Other, 150), "its own site failing keeps it");
        assert!(u.ended("t", "https://elsewhere.example/", Ended::Loaded, 200));
        assert!(u.waiting().is_empty());
        u.step("t", HTTP, 300);
        u.step("t", HTTP, 400);
        assert!(u.gone("t"));
        assert!(u.waiting().is_empty());
    }
}
