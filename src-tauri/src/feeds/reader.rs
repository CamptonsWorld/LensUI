//! Read from my own tabs (docs/plans/social-feed-inbox.md, rung 4). For a site the person
//! switched on in Settings › Feeds, Lens lists the posts the page has already drawn in the tab
//! they are looking at, and shows them in Lens Feeds.
//!
//! Passive by construction:
//! * only the tab in front is read, and only while its address is on a switched-on site;
//! * the page script (`browser/feed_reader.js`) only reads: it sends the site nothing, changes
//!   nothing and leaves nothing behind; Lens never scrolls, reloads or clicks for it;
//! * what is read stays in this PC's memory and is gone when Lens closes.
//! Most of these sites' terms don't allow it, which is why it is off until asked for, one site
//! at a time, and marked Experimental. Everything here but `watch` is pure and unit-tested.

use super::model::{clip, safe_url, FeedItem, Kind, Media, Source};
use super::SourceCfg;
use serde_json::Value;

/// The page script: one expression, a function of (site, max) that returns a JSON string.
pub const SCRIPT: &str = include_str!("../browser/feed_reader.js");
/// Posts taken from one read, and posts kept for one site.
pub const MAX_READ: usize = 40;
pub const KEEP: usize = 300;
/// How often the tab in front is read while it is on a switched-on site.
pub const EVERY: std::time::Duration = std::time::Duration::from_secs(20);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Site {
    pub id: &'static str,
    pub source: Source,
    pub label: &'static str,
    /// The only hosts the site's posts may link to, and the only hosts it is read on.
    pub hosts: &'static [&'static str],
}

/// LinkedIn and TikTok are left out on purpose (plan, "Decided").
pub const SITES: &[Site] = &[
    Site { id: "x", source: Source::X, label: "X", hosts: &["x.com", "twitter.com"] },
    Site { id: "instagram", source: Source::Instagram, label: "Instagram", hosts: &["www.instagram.com"] },
    Site { id: "facebook", source: Source::Facebook, label: "Facebook", hosts: &["www.facebook.com"] },
    Site { id: "reddit", source: Source::Reddit, label: "Reddit", hosts: &["www.reddit.com"] },
    Site { id: "threads", source: Source::Threads, label: "Threads", hosts: &["www.threads.com", "www.threads.net"] },
];

pub fn site(id: &str) -> Option<&'static Site> {
    SITES.iter().find(|s| s.id == id)
}

fn host_of(url: &str) -> Option<String> {
    let rest = url.strip_prefix("https://")?;
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    // A name before '@' or a port is never part of these sites' addresses.
    if authority.is_empty() || authority.contains('@') || authority.contains(':') {
        return None;
    }
    Some(authority.to_ascii_lowercase())
}

/// The site a page belongs to: https, and exactly one of the site's own hosts.
pub fn site_for_url(url: &str) -> Option<&'static Site> {
    let host = host_of(url)?;
    SITES.iter().find(|s| s.hosts.iter().any(|h| *h == host))
}

/// The id of the Lens Feeds source that holds a site's read posts.
pub fn source_id(site: &Site) -> String {
    format!("reader:{}", site.id)
}

pub fn site_of_source(source_id: &str) -> Option<&'static Site> {
    source_id.strip_prefix("reader:").and_then(site)
}

pub fn source_cfg(site: &Site) -> SourceCfg {
    SourceCfg {
        id: source_id(site),
        kind: site.source.id().to_string(),
        label: format!("{} · from your tab", site.label),
        enabled: true,
        url: None,
        host: None,
        account: None,
        vault_key: None,
        kind_override: None,
        daily_cap: None,
        folder: None,
    }
}

/// Keeps only known sites, each once, in the list's own order.
pub fn clean(ids: Vec<String>) -> Vec<String> {
    SITES.iter().filter(|s| ids.iter().any(|i| i == s.id)).map(|s| s.id.to_string()).collect()
}

/// The script call for one site. The id comes from `SITES`, never from a page.
pub fn call(site: &Site) -> String {
    format!("({})(\"{}\",{})", SCRIPT.trim_end(), site.id, MAX_READ)
}

/// Turns the page's answer into feed items. The page is not trusted: the envelope must name the
/// site that was asked, every link must be https on the site's own hosts, text is clipped, and
/// anything else is dropped. `now_ms` stands in for a post with no time of its own.
pub fn parse_read(site: &Site, raw: &str, now_ms: i64) -> Result<Vec<FeedItem>, String> {
    if raw.len() > 2_000_000 {
        return Err("The page sent back too much.".into());
    }
    let mut v: Value = serde_json::from_str(raw).map_err(|_| "Unreadable reply from the page.".to_string())?;
    // The script returns a JSON string, so the engine hands it over encoded twice.
    if let Value::String(s) = &v {
        v = serde_json::from_str(s).map_err(|_| "Unreadable reply from the page.".to_string())?;
    }
    if v.get("v").and_then(Value::as_u64) != Some(1) || v.get("site").and_then(Value::as_str) != Some(site.id) {
        return Err("The page's reply didn't match the request.".into());
    }
    let feed = source_id(site);
    let text_of = |p: &Value, k: &str, max: usize| clip(p.get(k).and_then(Value::as_str).unwrap_or("").trim(), max);
    let mut out: Vec<FeedItem> = Vec::new();
    for p in v.get("posts").and_then(Value::as_array).into_iter().flatten().take(MAX_READ) {
        let id = text_of(p, "id", 200);
        let Some(url) = p.get("url").and_then(Value::as_str).and_then(safe_url).filter(|u| site_for_url(u) == Some(site)) else { continue };
        let text = text_of(p, "text", 1200);
        let title = Some(text_of(p, "title", 300)).filter(|t| !t.is_empty());
        let image = p.get("image").and_then(Value::as_str).and_then(safe_url).filter(|u| u.starts_with("https://"));
        if id.is_empty() || out.iter().any(|o| o.id == id) || (text.is_empty() && title.is_none() && image.is_none()) {
            continue;
        }
        let ts = p.get("ts").and_then(Value::as_f64).map(|t| t as i64).filter(|t| *t > 0 && *t <= now_ms + 86_400_000).unwrap_or(now_ms);
        out.push(FeedItem {
            id,
            source: site.source,
            kind: if site.source == Source::Reddit { Kind::News } else { Kind::People },
            author: Some(text_of(p, "author", 80)).filter(|a| !a.is_empty()).unwrap_or_else(|| site.label.to_string()),
            author_handle: Some(text_of(p, "handle", 80)).filter(|h| !h.is_empty()),
            title,
            text,
            media: image.map(|url| Media { url, kind: "image".into(), alt: None }).into_iter().collect(),
            url,
            ts,
            reply_to: None,
            metrics: None,
            reposted_by: Some(text_of(p, "repostedBy", 80)).filter(|r| !r.is_empty()),
            feed: feed.clone(),
        });
    }
    Ok(out)
}

/// Adds a read to what is kept for the site: a post seen before keeps its first time (so posts
/// with no time of their own don't jump to the top on every read), newest first, at most `KEEP`.
/// Returns the new list and how many posts were new.
pub fn merge_read(mut kept: Vec<FeedItem>, fresh: Vec<FeedItem>) -> (Vec<FeedItem>, usize) {
    let mut added = 0;
    for it in fresh {
        if let Some(old) = kept.iter_mut().find(|k| k.id == it.id) {
            let ts = old.ts;
            *old = it;
            old.ts = ts;
        } else {
            kept.push(it);
            added += 1;
        }
    }
    kept.sort_by(|a, b| b.ts.cmp(&a.ts));
    kept.truncate(KEEP);
    (kept, added)
}

// ------------------------------------------------------------------------------ the watcher

/// Sites switched on right now.
fn on_sites() -> Vec<String> {
    super::state().lock().map(|s| if s.settings.enabled { s.settings.readers.clone() } else { Vec::new() }).unwrap_or_default()
}

/// Reads the tab in front once, if it is on a switched-on site. Returns how many posts were new.
fn read_front(app: &tauri::AppHandle) -> usize {
    use tauri::Emitter;
    let on = on_sites();
    if on.is_empty() {
        return 0;
    }
    let Some((_tab, view)) = crate::browser::host::active_view() else { return 0 };
    let Some(site) = view.url().ok().and_then(|u| site_for_url(u.as_str())).filter(|s| on.iter().any(|i| i == s.id)) else { return 0 };
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    let tx = std::sync::Mutex::new(Some(tx));
    let sent = view.eval_with_callback(call(site), move |res| {
        if let Some(tx) = tx.lock().ok().and_then(|mut g| g.take()) {
            let _ = tx.send(res);
        }
    });
    if sent.is_err() {
        return 0;
    }
    let Ok(raw) = rx.recv_timeout(std::time::Duration::from_secs(3)) else { return 0 };
    let Ok(fresh) = parse_read(site, &raw, super::now_ms()) else { return 0 };
    let id = source_id(site);
    let added = {
        let Ok(mut st) = super::state().lock() else { return 0 };
        // Switched off while the page was answering: keep nothing.
        if !st.settings.readers.iter().any(|i| i == site.id) {
            return 0;
        }
        let (kept, added) = merge_read(st.items.remove(&id).unwrap_or_default(), fresh);
        let n = kept.len();
        st.items.insert(id.clone(), kept);
        st.status.insert(id.clone(), super::SourceStatus { id, ok: true, items: n, message: None, next_ms: 0 });
        added
    };
    if added > 0 {
        let _ = app.emit(crate::commands::feeds::EVT_UPDATED, ());
    }
    added
}

/// Starts the one watcher thread (the first call wins; later calls do nothing). It sleeps unless
/// a site is switched on, and then looks at the tab in front every `EVERY`.
pub fn watch(app: &tauri::AppHandle) {
    static STARTED: std::sync::Once = std::sync::Once::new();
    let app = app.clone();
    STARTED.call_once(move || {
        let _ = std::thread::Builder::new().name("lens-feed-reader".into()).spawn(move || loop {
            std::thread::sleep(EVERY);
            crate::failsafe::guard::ffi_guard("feeds.reader", 0, || read_front(&app));
        });
    });
}
