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

/// True if the built-in list (plus the user's extra rules) blocks this URL.
pub fn is_blocked(url: &str, extra: &[String]) -> bool {
    let Some(host) = host_of(url) else { return false };
    BLOCKED_HOSTS.iter().any(|r| host_matches(&host, r)) || extra.iter().any(|r| !r.is_empty() && host_matches(&host, &r.to_ascii_lowercase()))
}

#[cfg(test)]
mod tests {
    use super::*;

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
