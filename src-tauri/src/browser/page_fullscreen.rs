//! A page's own full screen (a video's full-screen button, `element.requestFullscreen()`).
//!
//! WebView2 only tells the host that the page wants full screen
//! (`ContainsFullScreenElementChanged`); filling the screen is the host's job. Without this the
//! video filled only the tab's rectangle, and Lens Browser's own bar and window buttons stayed
//! round it. Now the tab's view takes the whole window, the window goes full screen, and nothing
//! of Lens's frame shows until the page leaves full screen (Esc, the video's button) or the tab
//! is no longer on screen.

use tauri::AppHandle;

use super::host::{layout, rt, Viewport};

/// Where the views go while `full` (a tab id) is full screen: that tab alone, over the whole
/// window (`window_w` × `window_h`, logical px). `None` when no tab is full screen, or the tab
/// isn't one of those `normal` places (a tab switch or a close ends its full screen).
pub fn full_placement(full: Option<&str>, normal: &[(String, Viewport)], window_w: f64, window_h: f64) -> Option<Vec<(String, Viewport)>> {
    let id = full?;
    normal.iter().any(|(t, _)| t == id).then(|| vec![(id.to_string(), Viewport { x: 0.0, y: 0.0, w: window_w.max(1.0), h: window_h.max(1.0) })])
}

/// The page in `tab_id` entered (`on`) or left full screen.
pub fn set_full(app: &AppHandle, tab_id: &str, on: bool) {
    let Some(window) = rt().window.clone() else { return };
    if on {
        let was = window.is_fullscreen().unwrap_or(false);
        {
            let mut r = rt();
            if r.full_tab.is_none() {
                r.full_was_fullscreen = was;
            }
            r.full_tab = Some(tab_id.to_string());
        }
        if !was {
            let _ = window.set_fullscreen(true);
        }
    } else {
        let was = {
            let mut r = rt();
            if r.full_tab.as_deref() != Some(tab_id) {
                return;
            }
            r.full_tab = None;
            r.full_was_fullscreen
        };
        if !was {
            let _ = window.set_fullscreen(false);
        }
    }
    let _ = layout(app);
    // The window's new size can arrive a moment after the switch: place once more then.
    let app2 = app.clone();
    let _ = std::thread::Builder::new().name("lens-browser-fullscreen".into()).spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(160));
        let _ = layout(&app2);
    });
}

pub fn attach(app: &AppHandle, view: &tauri::Webview, tab_id: String) {
    #[cfg(windows)]
    win::attach(app, view, tab_id);
    #[cfg(not(windows))]
    let _ = (app, view, tab_id);
}

#[cfg(windows)]
mod win {
    use tauri::{AppHandle, Webview};
    use webview2_com::ContainsFullScreenElementChangedEventHandler;

    pub fn attach(app: &AppHandle, view: &Webview, tab_id: String) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            let handler = ContainsFullScreenElementChangedEventHandler::create(Box::new(move |sender, _args| {
                crate::failsafe::guard::ffi_guard("browser.fullscreen_changed", Ok(()), || {
                    let mut on: windows_core::BOOL = false.into();
                    if let Some(core) = sender.as_ref() {
                        let _ = unsafe { core.ContainsFullScreenElement(&mut on) };
                    }
                    let on = on.as_bool();
                    // Off the engine's UI thread: resizing the window waits on it.
                    let (app, tab) = (app.clone(), tab_id.clone());
                    let _ = std::thread::Builder::new().name("lens-browser-fullscreen".into()).spawn(move || super::set_full(&app, &tab, on));
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_ContainsFullScreenElementChanged(&handler, &mut token) };
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn vp(x: f64, y: f64, w: f64, h: f64) -> Viewport {
        Viewport { x, y, w, h }
    }

    /// A full-screen video covers the whole window: nothing of Lens Browser's bar, side or
    /// window buttons is left beside it.
    #[test]
    fn a_full_screen_page_takes_the_whole_window() {
        let normal = vec![("a".to_string(), vp(264.0, 52.0, 900.0, 700.0))];
        let full = full_placement(Some("a"), &normal, 1920.0, 1080.0).unwrap();
        assert_eq!(full.len(), 1);
        assert_eq!(full[0].0, "a");
        let v = full[0].1;
        assert_eq!((v.x, v.y, v.w, v.h), (0.0, 0.0, 1920.0, 1080.0));
        // In a split, only the full-screen side shows.
        let split = vec![("a".to_string(), vp(264.0, 52.0, 450.0, 700.0)), ("b".to_string(), vp(714.0, 52.0, 450.0, 700.0))];
        let full = full_placement(Some("b"), &split, 1280.0, 800.0).unwrap();
        assert_eq!(full.iter().map(|(t, _)| t.as_str()).collect::<Vec<_>>(), vec!["b"]);
        // No full-screen tab, or one that is no longer on screen: the normal layout.
        assert!(full_placement(None, &normal, 1920.0, 1080.0).is_none());
        assert!(full_placement(Some("gone"), &normal, 1920.0, 1080.0).is_none());
    }
}
