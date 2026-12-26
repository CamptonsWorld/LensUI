//! Sign-in pop-ups that keep working (2026-12-10, ORION: logins must be "solid and effortless and
//! seamless").
//!
//! "Sign in with Google / Apple / Microsoft / GitHub", PayPal and many single-sign-on buttons open
//! a small window with `window.open(url, name, "width=…,height=…")`, then talk back to the page
//! that opened it (`window.opener.postMessage`) and close themselves. Lens used to turn every new
//! window into a tab with no opener: the sign-in finished in that tab, the site never heard about
//! it, and the person was left on "you can close this window" with the site still signed out.
//!
//! Now a window the page asks for *with a size* (what Chrome and Edge also open as a pop-up
//! rather than a tab) opens as a real small window over Lens Browser:
//! * same WebView2 environment as the tab, so the same Space's cookies and sign-ins, and
//!   `window.opener` stays connected;
//! * labelled `tab-popup-<n>`, so lib.rs refuses every Lens command from it exactly as from a
//!   tab, and Lens's own app files come back empty (`filter::refuse_lens_app`);
//! * only web addresses (http, https, about, and a page's own `blob:` files); mail and phone links
//!   go to Windows like in a tab;
//! * a window a click opens empty (`window.open('')`, then the address a moment later: many
//!   sign-in, payment, invoice and print buttons) is one too, sized or not;
//! * closes when the page closes it (wry: WindowCloseRequested -> DestroyWindow).
//! Ctrl or Shift held, or a plain link (no size), still opens a tab as before.

use std::sync::atomic::{AtomicU64, Ordering};

use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

use super::filter;

/// Labels start with "tab-" on purpose: `filter::is_tab_webview` then refuses Lens commands.
pub const LABEL_PREFIX: &str = "tab-popup-";

/// Size for a pop-up that asked for none or for something unusable.
const DEFAULT_W: f64 = 500.0;
const DEFAULT_H: f64 = 640.0;

/// For a window with no size of its own: what the page fills in is often a whole page (a PDF).
const PAGE_W: f64 = 1000.0;
const PAGE_H: f64 = 760.0;

/// A new window from a page opens as a pop-up (not a tab) when the page gave it a size, it is a
/// web address, and the person isn't holding Ctrl or Shift (which ask for a tab). A window the
/// page fills in itself (empty at first, or a file it made) can only work linked to that page, so
/// it is a pop-up whatever its size, but only after a click or key press.
pub fn wants_popup(has_size: bool, url: &str, ctrl_or_shift: bool, by_person: bool) -> bool {
    if super::model::is_web_url(url) {
        return has_size && !ctrl_or_shift;
    }
    by_person && url.parse::<Url>().is_ok_and(|u| matches!(u.scheme(), "about" | "blob") && allowed_in_popup(&u))
}

/// Navigation inside a pop-up: web pages and files a page made itself, never Lens's own app.
pub fn allowed_in_popup(u: &Url) -> bool {
    match u.scheme() {
        "https" | "http" => !u.host_str().is_some_and(filter::is_lens_host),
        "about" => matches!(u.path(), "blank" | "srcdoc"),
        "blob" => u.path().parse::<Url>().is_ok_and(|from| matches!(from.scheme(), "https" | "http") && allowed_in_popup(&from)),
        _ => false,
    }
}

/// Clamps a page's requested size to something that fits and can be used.
pub fn fit_size(w: f64, h: f64) -> (f64, f64) {
    let ok = |v: f64, d: f64| if v.is_finite() && v >= 200.0 { v.min(1600.0) } else { d };
    (ok(w, DEFAULT_W), ok(h, DEFAULT_H))
}

/// Opens the pop-up the page asked for. `None` if it couldn't be made (the caller opens a tab).
pub fn open(app: &AppHandle, url: &Url, features: NewWindowFeatures) -> Option<WebviewWindow> {
    static NEXT: AtomicU64 = AtomicU64::new(1);
    let label = format!("{LABEL_PREFIX}{}", NEXT.fetch_add(1, Ordering::Relaxed));
    let (w, h) = features.size().map(|s| fit_size(s.width, s.height)).unwrap_or((PAGE_W, PAGE_H));
    let had_position = features.position().is_some();
    let app_new = app.clone();
    let mut b = WebviewWindowBuilder::new(app, &label, WebviewUrl::External("about:blank".parse().ok()?))
        .window_features(features)
        .inner_size(w, h)
        .title(url.host_str().unwrap_or("Lens Browser"))
        .resizable(true)
        .focused(true)
        .on_document_title_changed(|win, title| {
            let _ = win.set_title(&title);
        })
        .on_web_resource_request(|_request, response| filter::refuse_lens_app(response))
        .on_navigation(|u| {
            if allowed_in_popup(u) {
                return true;
            }
            if !matches!(u.scheme(), "https" | "http" | "about" | "blob") {
                super::page_events::hand_off(u.as_str());
            }
            false
        })
        // A pop-up that opens yet another window: that one goes to a tab, like any link.
        .on_new_window(move |u, _| {
            let active = super::host::rt().state.active_tab.clone().unwrap_or_default();
            super::page_events::new_window(&app_new, &active, u.as_str(), true);
            NewWindowResponse::Deny
        });
    if !had_position {
        b = b.center();
    }
    // Owned by Lens Browser's window: stays over it, and closes with it.
    #[cfg(windows)]
    if let Some(owner) = app.get_window(super::host::FRAME_LABEL).and_then(|w| w.hwnd().ok()) {
        b = b.parent_raw(owner);
    }
    let engine = super::prefs::EnginePrefs::of(&super::host::rt().state.settings.prefs);
    let window = b.build().ok()?;
    // The page comes after this returns, so the switches in Settings hold for it too.
    super::prefs::win::apply(window.as_ref(), engine);
    Some(window)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sized_web_windows_become_popups() {
        assert!(wants_popup(true, "https://accounts.google.com/o/oauth2/v2/auth?x=1", false, true));
        assert!(!wants_popup(false, "https://example.com", false, true), "a plain link opens a tab");
        assert!(!wants_popup(true, "https://example.com", true, true), "Ctrl/Shift ask for a tab");
        assert!(!wants_popup(true, "mailto:a@b.c", false, true));
        assert!(!wants_popup(true, "file:///C:/x", false, true));
    }

    #[test]
    fn a_window_the_page_fills_in_itself_opens_after_a_click() {
        for u in ["about:blank", "about:blank#blocked", "blob:https://shop.example/3f2a"] {
            assert!(wants_popup(true, u, false, true), "{u}");
            assert!(wants_popup(false, u, false, true), "{u} with no size");
            assert!(!wants_popup(true, u, false, false), "{u}: nobody asked for it");
        }
        for u in ["about:settings", "blob:http://tauri.localhost/1", "blob:null/1", "data:text/html,x", "edge://settings", ""] {
            assert!(!wants_popup(true, u, false, true), "{u}");
        }
    }

    #[test]
    fn popup_labels_are_refused_like_tabs() {
        assert!(filter::is_tab_webview(&format!("{LABEL_PREFIX}1")));
    }

    #[test]
    fn popup_sizes_are_usable() {
        assert_eq!(fit_size(450.0, 600.0), (450.0, 600.0));
        assert_eq!(fit_size(1.0, 0.0), (DEFAULT_W, DEFAULT_H));
        assert_eq!(fit_size(f64::NAN, 9000.0), (DEFAULT_W, 1600.0));
    }

    #[test]
    fn popups_only_go_to_web_pages() {
        assert!(allowed_in_popup(&"https://appleid.apple.com/auth".parse().unwrap()));
        assert!(allowed_in_popup(&"about:blank".parse().unwrap()));
        assert!(!allowed_in_popup(&"file:///C:/Windows".parse().unwrap()));
        assert!(!allowed_in_popup(&"ms-settings:privacy".parse().unwrap()));
    }
}
