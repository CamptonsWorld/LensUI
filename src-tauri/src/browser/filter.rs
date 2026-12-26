//! A small, built-in block list for top-level navigations and pop-ups.
//!
//! This is deliberately modest. Without the native WebView2 `WebResourceRequested` hook
//! (see the `browser-native` notes in docs/LENS_BROWSER.md), Lens can only stop a *tab* from
//! navigating to a known ad or tracker host; it cannot filter a page's sub-resources. With the
//! native feature on, WebView2's own "strict" tracking prevention does that part.

/// Hosts (and their subdomains) a tab will never navigate to.
pub const BLOCKED_HOSTS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "adservice.google.com",
    "adnxs.com",
    "taboola.com",
    "outbrain.com",
    "criteo.com",
    "pubmatic.com",
    "rubiconproject.com",
    "scorecardresearch.com",
    "quantserve.com",
    "zedo.com",
    "popads.net",
    "popcash.net",
    "propellerads.com",
    "adsterra.com",
    "exoclick.com",
    "mgid.com",
    "revcontent.com",
];

/// Networks whose addresses are only ever opened over or under a page, never behind a link someone
/// means to follow. A new window for one of these stays shut, click or no click.
const POP_UNDER_HOSTS: &[&str] = &["popads.net", "popcash.net", "propellerads.com", "adsterra.com", "exoclick.com"];

pub fn is_pop_under(url: &str) -> bool {
    host_of(url).is_some_and(|h| POP_UNDER_HOSTS.iter().any(|r| host_matches(&h, r)))
}

/// Extracts the lower-cased host from an http(s) URL without pulling in a URL parser.
pub fn host_of(url: &str) -> Option<String> {
    let l = url.trim().to_ascii_lowercase();
    let rest = l.strip_prefix("https://").or_else(|| l.strip_prefix("http://"))?;
    let authority = rest.split(['/', '?', '#']).next()?;
    let host_port = authority.rsplit('@').next()?;
    let host = if host_port.starts_with('[') {
        host_port.split(']').next().map(|h| format!("{h}]"))?
    } else {
        host_port.split(':').next()?.to_string()
    };
    if host.is_empty() { None } else { Some(host.trim_end_matches('.').to_string()) }
}

pub fn host_matches(host: &str, rule: &str) -> bool {
    host == rule || host.ends_with(&format!(".{rule}"))
}

/// Names WebView2 serves Lens's own pages, files and IPC under (`tauri:`, `asset:` and `ipc:` as
/// `http(s)://<name>.localhost`). Tauri answers them in every webview it makes, tab pages too, and
/// counts a page loaded from the first as Lens itself, with every command open to it.
const LENS_HOSTS: &[&str] = &["tauri.localhost", "asset.localhost", "ipc.localhost"];

/// True for an address that would load Lens's own app, files or IPC inside a tab. Web pages must
/// never be able to send a tab there. Parsed the way the engine does (backslashes and `user@`
/// forms included), never by hand.
pub fn is_lens_internal(url: &str) -> bool {
    tauri::Url::parse(url.trim()).ok().and_then(|u| u.host_str().map(is_lens_host)).unwrap_or(false)
}

pub fn is_lens_host(host: &str) -> bool {
    let h = host.trim_end_matches('.').to_ascii_lowercase();
    LENS_HOSTS.iter().any(|l| h == *l)
}

/// A tab asked for one of Lens's own app files (a frame, script or fetch inside a web page).
/// Tauri has already built the answer; this empties it, so nothing of Lens loads inside a page.
pub fn refuse_lens_app(response: &mut tauri::http::Response<std::borrow::Cow<'static, [u8]>>) {
    *response.status_mut() = tauri::http::StatusCode::FORBIDDEN;
    response.headers_mut().clear();
    *response.body_mut() = std::borrow::Cow::Borrowed(&[]);
}

/// Tab webviews are labelled `tab-<id>` (browser/host.rs). No Lens page lives in one, so a
/// command that arrives from one is a web page (or Lens framed inside it) and is refused.
pub fn is_tab_webview(label: &str) -> bool {
    label.starts_with("tab-")
}

/// True if the built-in list (plus the user's extra rules) blocks this URL.
pub fn is_blocked(url: &str, extra: &[String]) -> bool {
    let Some(host) = host_of(url) else { return false };
    BLOCKED_HOSTS.iter().any(|r| host_matches(&host, r)) || extra.iter().any(|r| !r.is_empty() && host_matches(&host, &r.to_ascii_lowercase()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lens_app_files_are_emptied_for_tabs() {
        let mut r = tauri::http::Response::builder()
            .status(200)
            .header("Content-Type", "text/html")
            .header("Content-Security-Policy", "default-src 'self'")
            .body(std::borrow::Cow::Borrowed(&b"<html>Lens settings</html>"[..]))
            .unwrap();
        refuse_lens_app(&mut r);
        assert_eq!(r.status(), 403);
        assert!(r.headers().is_empty() && r.body().is_empty());
    }

    #[test]
    fn only_tab_webviews_are_tabs() {
        assert!(is_tab_webview("tab-t12"));
        for l in ["browser-ui", "settings", "main", "dock", "tabs", "Tab-1"] {
            assert!(!is_tab_webview(l), "{l}");
        }
    }

    /// No page but Lens's own may frame Lens (clickjacking): the header Tauri sends says so.
    #[test]
    fn lens_pages_cannot_be_framed_by_other_sites() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../../tauri.conf.json")).unwrap();
        for key in ["csp", "devCsp"] {
            assert_eq!(conf["app"]["security"][key]["frame-ancestors"], "'self'", "{key}");
        }
    }

    #[test]
    fn links_through_an_ad_network_are_not_pop_unders() {
        assert!(is_pop_under("https://serve.popads.net/x"));
        for u in ["https://www.googleadservices.com/pagead/aclk?x=1", "https://ad.doubleclick.net/clk", "https://trc.taboola.com/click"] {
            assert!(!is_pop_under(u), "{u}: shops and newsletters send their links through these");
        }
        assert!(POP_UNDER_HOSTS.iter().all(|h| BLOCKED_HOSTS.contains(h)));
    }

    #[test]
    fn hosts() {
        assert_eq!(host_of("https://Ads.DoubleClick.net/x?y").as_deref(), Some("ads.doubleclick.net"));
        assert_eq!(host_of("http://user:pw@example.com:8080/").as_deref(), Some("example.com"));
        assert_eq!(host_of("https://[::1]:3000/").as_deref(), Some("[::1]"));
        assert_eq!(host_of("file:///c:/x"), None);
    }

    #[test]
    fn lens_own_addresses_are_never_web_pages() {
        for u in [
            "http://tauri.localhost/index.html?surface=settings",
            "https://tauri.localhost/",
            "http://TAURI.localhost./",
            "http://asset.localhost/C%3A%5CUsers%5Cme%5CAppData%5CRoaming%5CLensUI%5Cwallpapers%5Ca.png",
            "http://ipc.localhost/browser_passwords_fill",
            "http://x:y@tauri.localhost/",
            "http://tauri.localhost:80/",
            r"http:\\tauri.localhost\@example.com/",
            "  http://tauri.localhost/  ",
        ] {
            assert!(is_lens_internal(u), "{u}");
        }
        for u in ["http://localhost:1420/", "https://example.com/?next=http://tauri.localhost/", "http://tauri.localhost.example.com/", "http://nottauri.localhost/", "https://tauri.localhost@example.com/", "not a url"] {
            assert!(!is_lens_internal(u), "{u}");
        }
    }

    #[test]
    fn blocking() {
        assert!(is_blocked("https://ads.doubleclick.net/pagead", &[]));
        assert!(is_blocked("https://doubleclick.net/", &[]));
        assert!(!is_blocked("https://notdoubleclick.net/", &[]));
        assert!(!is_blocked("https://www.youtube.com/watch?v=1", &[]));
        assert!(is_blocked("https://cdn.annoying.test/x", &["annoying.test".into()]));
    }
}
