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
//! * only web addresses (http, https, about); mail and phone links go to Windows like in a tab;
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

/// A new window from a page opens as a pop-up (not a tab) when the page gave it a size, it is a
/// web address, and the person isn't holding Ctrl or Shift (which ask for a tab).
pub fn wants_popup(has_size: bool, url: &str, ctrl_or_shift: bool) -> bool {
    has_size && !ctrl_or_shift && super::model::is_web_url(url)
}

/// Navigation inside a pop-up: web pages only, never Lens's own app.
pub fn allowed_in_popup(u: &Url) -> bool {
    matches!(u.scheme(), "https" | "http" | "about") && !u.host_str().is_some_and(filter::is_lens_host)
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
    let (w, h) = features.size().map(|s| fit_size(s.width, s.height)).unwrap_or((DEFAULT_W, DEFAULT_H));
    let had_position = features.position().is_some();
    let app_new = app.clone();
    let mut b = WebviewWindowBuilder::new(app, &label, WebviewUrl::External("about:blank".parse().ok()?))
        .window_features(features)
        .inner_size(w, h)
        .title(url.host_str().unwrap_or("Sign in"))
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
            if !matches!(u.scheme(), "https" | "http" | "about") {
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
        assert!(wants_popup(true, "https://accounts.google.com/o/oauth2/v2/auth?x=1", false));
        assert!(!wants_popup(false, "https://example.com", false), "a plain link opens a tab");
        assert!(!wants_popup(true, "https://example.com", true), "Ctrl/Shift ask for a tab");
        assert!(!wants_popup(true, "mailto:a@b.c", false));
        assert!(!wants_popup(true, "file:///C:/x", false));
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
