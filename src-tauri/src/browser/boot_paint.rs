//! The colour Lens Browser's window wears before its page has drawn anything
//! (docs/plans/smooth-first-open.md).
//!
//! WebView2 paints white until the first frame of the page, and the window's own background is
//! white too. On a slow first open (WebView2 starting, the browser code loading) that white showed
//! as a flash, and as a white band around the page while the window was resized to its spot.
//!
//! The page tells Lens the colour it ended up painting (`browser_paint_cmd`), and Lens keeps it in
//! `browser\boot-paint.json`. The next window starts in that colour: the window, the web view
//! behind the page, and the loading placeholder the page shows first (`?paint=...&tone=...`).
//! Before the page has ever reported one, the browser's own Light or Dark is used.

use std::sync::Mutex;

use serde::{Deserialize, Serialize};

/// What the window is painted with before the page draws.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Paint {
    /// "#rrggbb", the page behind everything.
    pub page: String,
    /// "light" | "dark": the placeholder's lines and loading bar.
    pub tone: String,
}

const DARK_PAGE: &str = "#0a0a0b";
const LIGHT_PAGE: &str = "#f5f5f3";

/// "#rrggbb" (any case) as its three channels. Nothing else is accepted.
pub fn parse_hex(s: &str) -> Option<(u8, u8, u8)> {
    let h = s.trim().strip_prefix('#')?;
    if h.len() != 6 || !h.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let ch = |i: usize| u8::from_str_radix(&h[i..i + 2], 16).ok();
    Some((ch(0)?, ch(2)?, ch(4)?))
}

/// A reported paint, cleaned: a real "#rrggbb" in lower case and a known tone, or nothing.
pub fn clean(page: &str, tone: &str) -> Option<Paint> {
    let (r, g, b) = parse_hex(page)?;
    let tone = match tone {
        "light" | "dark" => tone.to_string(),
        // The page didn't say: judge it from the colour (relative luminance, sRGB weights).
        _ => tone_of(r, g, b).to_string(),
    };
    Some(Paint { page: format!("#{r:02x}{g:02x}{b:02x}"), tone })
}

/// Light or dark for a colour: dark words go on a light page.
pub fn tone_of(r: u8, g: u8, b: u8) -> &'static str {
    let l = 0.2126 * r as f64 + 0.7152 * g as f64 + 0.0722 * b as f64;
    if l >= 140.0 { "light" } else { "dark" }
}

/// Before the page has ever said: the browser's own Light or Dark. "auto" wears Lens's theme,
/// which is dark unless Windows apps are set to light.
pub fn fallback(scheme: &str, apps_light: bool) -> Paint {
    let light = match scheme {
        "light" => true,
        "dark" => false,
        _ => apps_light,
    };
    Paint {
        page: if light { LIGHT_PAGE } else { DARK_PAGE }.to_string(),
        tone: if light { "light" } else { "dark" }.to_string(),
    }
}

/// The query the page URL carries, so the placeholder paints in the same colour at once.
pub fn query(p: &Paint) -> String {
    format!("&paint={}&tone={}", p.page.trim_start_matches('#'), p.tone)
}

/// The colour as Tauri's, fully opaque.
pub fn color(p: &Paint) -> tauri::window::Color {
    let (r, g, b) = parse_hex(&p.page).unwrap_or((10, 10, 11));
    tauri::window::Color(r, g, b, 255)
}

fn cache() -> &'static Mutex<Option<Paint>> {
    static C: Mutex<Option<Paint>> = Mutex::new(None);
    &C
}

fn path() -> std::path::PathBuf {
    super::store::dir().join("boot-paint.json")
}

/// The last colour the page reported, if any (read from disk once).
pub fn remembered() -> Option<Paint> {
    let mut c = cache().lock().unwrap_or_else(|e| e.into_inner());
    if c.is_none() {
        *c = std::fs::read(path())
            .ok()
            .and_then(|b| serde_json::from_slice::<Paint>(&b).ok())
            .and_then(|p| clean(&p.page, &p.tone));
    }
    c.clone()
}

/// Keeps what the page painted. Written only when it changed.
pub fn remember(p: Paint) {
    let mut c = cache().lock().unwrap_or_else(|e| e.into_inner());
    if c.as_ref() == Some(&p) {
        return;
    }
    let file = path();
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    if let Ok(bytes) = serde_json::to_vec(&p) {
        let tmp = file.with_extension("tmp");
        if std::fs::write(&tmp, bytes).is_ok() {
            let _ = std::fs::rename(&tmp, &file);
        }
    }
    *c = Some(p);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_real_colours_are_kept() {
        assert_eq!(parse_hex("#0A0a0b"), Some((10, 10, 11)));
        assert_eq!(parse_hex("0a0a0b"), None);
        assert_eq!(parse_hex("#0a0a0"), None);
        assert_eq!(parse_hex("#0a0a0g"), None);
        assert_eq!(parse_hex("rgba(0,0,0,1)"), None);
        assert_eq!(clean("#FFFFFF", "light"), Some(Paint { page: "#ffffff".into(), tone: "light".into() }));
        assert_eq!(clean("#ffffff", "weird").unwrap().tone, "light", "an unknown tone is judged from the colour");
        assert_eq!(clean("#101014", "").unwrap().tone, "dark");
        assert!(clean("url(x)", "dark").is_none());
    }

    #[test]
    fn before_the_page_reports_the_browser_scheme_decides() {
        assert_eq!(fallback("light", false).page, LIGHT_PAGE);
        assert_eq!(fallback("dark", true).page, DARK_PAGE);
        assert_eq!(fallback("auto", false).tone, "dark");
        assert_eq!(fallback("auto", true).tone, "light");
    }

    #[test]
    fn the_page_url_carries_the_colour_without_its_hash() {
        let q = query(&Paint { page: "#0a0a0b".into(), tone: "dark".into() });
        assert_eq!(q, "&paint=0a0a0b&tone=dark");
        assert!(!q.contains('#'), "a # would end the query");
        assert_eq!(color(&Paint { page: "#f5f5f3".into(), tone: "light".into() }), tauri::window::Color(245, 245, 243, 255));
    }
}
