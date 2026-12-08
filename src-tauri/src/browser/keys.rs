//! Chrome's keyboard shortcuts while a page has focus (docs/plans/browser-performance.md, P7).
//!
//! WebView2 tells the app about every shortcut-like key press (Ctrl or Alt held, or a key that
//! types nothing, such as F5) before the page sees it: `AcceleratorKeyPressed` on the tab's
//! controller. That covers frames inside the page too (a video player, a sign-in box, an editor),
//! where the page agent's own key listener never runs and Lens's shortcuts used to be swallowed.
//! The keys Lens owns are marked handled, so neither the page nor the engine acts on them twice,
//! and the frame is told at once (no 300 ms poll). Every other key goes to the page as before.
//!
//! The page agent's listener (`page_agent.js`, `LENS_KEYS`) stays as the fallback for runtimes
//! without this event; it forwards the same set.

/// Shortcuts the frame runs (BrowserSurface `combo`), as the page agent names them.
pub const FRAME_COMBOS: &[&str] = &[
    // Tabs and windows
    "ctrl+t", "ctrl+n", "ctrl+w", "ctrl+shift+t", "ctrl+shift+w", "ctrl+tab", "ctrl+shift+tab", "ctrl+pageup", "ctrl+pagedown",
    "ctrl+1", "ctrl+2", "ctrl+3", "ctrl+4", "ctrl+5", "ctrl+6", "ctrl+7", "ctrl+8", "ctrl+9",
    // Address bar, reload, full screen, home
    "ctrl+l", "alt+d", "f6", "f5", "ctrl+r", "ctrl+f5", "ctrl+shift+r", "f11", "alt+home",
    // Find
    "ctrl+f", "f3", "shift+f3", "ctrl+g", "ctrl+shift+g",
    // Zoom (the engine's own zoom keys are off; Lens remembers the size per site)
    "ctrl+=", "ctrl+-", "ctrl+0",
    // Lists, bookmarks, data
    "ctrl+h", "ctrl+j", "ctrl+d", "ctrl+shift+o", "ctrl+shift+delete",
    // Lens's own
    "ctrl+k", "ctrl+e", "ctrl+/", "ctrl+shift+k", "ctrl+shift+a", "ctrl+shift+s", "ctrl+shift+x", "ctrl+shift+l", "ctrl+shift+u",
];

/// Developer tools (F12, Ctrl+Shift+I, J and C), opened right where the key was pressed.
pub const DEVTOOLS_COMBOS: &[&str] = &["f12", "ctrl+shift+i", "ctrl+shift+j", "ctrl+shift+c"];

/// Left to the page and the engine on purpose, as in Chrome: Back and Forward (Alt+Left/Right,
/// the mouse's side buttons), Print (Ctrl+P shows the engine's print preview), Save as (Ctrl+S),
/// Esc, and every key a page uses for itself.
#[cfg_attr(not(test), allow(dead_code))]
pub const ENGINE_COMBOS: &[&str] = &["alt+left", "alt+right", "ctrl+p", "ctrl+s"];

/// Windows virtual-key codes this module reads.
pub mod vk {
    pub const TAB: u32 = 0x09;
    pub const CONTROL: u32 = 0x11;
    pub const PRIOR: u32 = 0x21;
    pub const NEXT: u32 = 0x22;
    pub const HOME: u32 = 0x24;
    pub const LEFT: u32 = 0x25;
    pub const RIGHT: u32 = 0x27;
    pub const DELETE: u32 = 0x2E;
    pub const F1: u32 = 0x70;
    pub const ADD: u32 = 0x6B;
    pub const SUBTRACT: u32 = 0x6D;
    pub const NUMPAD0: u32 = 0x60;
    pub const OEM_PLUS: u32 = 0xBB;
    pub const OEM_MINUS: u32 = 0xBD;
    pub const OEM_2: u32 = 0xBF;
}

/// The name of a key press, in the page agent's spelling ("ctrl+shift+t", "f5", "alt+d").
/// Pure, so the table is tested without Windows. None for keys with no name here.
pub fn name_of(key: u32, ctrl: bool, shift: bool, alt: bool) -> Option<String> {
    let base: String = match key {
        0x41..=0x5A => ((key as u8) as char).to_ascii_lowercase().to_string(),
        0x30..=0x39 => ((key as u8) as char).to_string(),
        k if (vk::NUMPAD0..=vk::NUMPAD0 + 9).contains(&k) => (k - vk::NUMPAD0).to_string(),
        k if (vk::F1..vk::F1 + 12).contains(&k) => format!("f{}", k - vk::F1 + 1),
        vk::TAB => "tab".into(),
        vk::PRIOR => "pageup".into(),
        vk::NEXT => "pagedown".into(),
        vk::HOME => "home".into(),
        vk::LEFT => "left".into(),
        vk::RIGHT => "right".into(),
        vk::DELETE => "delete".into(),
        // Zoom keys read the same with or without Shift, on the main row and the number pad.
        vk::OEM_PLUS | vk::ADD => return ctrl.then(|| "ctrl+=".into()),
        vk::OEM_MINUS | vk::SUBTRACT => return ctrl.then(|| "ctrl+-".into()),
        vk::OEM_2 => "/".into(),
        _ => return None,
    };
    let mut out = String::new();
    if ctrl {
        out.push_str("ctrl+");
    }
    if alt {
        out.push_str("alt+");
    }
    if shift {
        out.push_str("shift+");
    }
    out.push_str(&base);
    Some(out)
}

/// What Lens does with a key pressed in a page.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Action {
    /// The frame runs it (`combo`).
    Frame(String),
    /// Developer tools for this page.
    DevTools,
    /// The page and the engine get it, untouched.
    Pass,
}

pub fn action_for(key: u32, ctrl: bool, shift: bool, alt: bool) -> Action {
    let Some(name) = name_of(key, ctrl, shift, alt) else { return Action::Pass };
    if DEVTOOLS_COMBOS.contains(&name.as_str()) {
        return Action::DevTools;
    }
    if FRAME_COMBOS.contains(&name.as_str()) {
        return Action::Frame(name);
    }
    Action::Pass
}

/// The frame hears a key pressed in a page: `{ tab, key }`.
pub const EVT_KEY: &str = "lens://browser/key";

/// Opens the developer tools for a tab's page (F12 pressed in the frame, or from the page).
pub fn open_devtools(view: &tauri::Webview) {
    #[cfg(windows)]
    {
        let _ = view.with_webview(|pv| {
            crate::failsafe::guard::ffi_guard("browser.devtools", (), || {
                if let Ok(core) = unsafe { pv.controller().CoreWebView2() } {
                    win::devtools(&core);
                }
            });
        });
    }
    #[cfg(not(windows))]
    let _ = view;
}

#[cfg(windows)]
pub mod win {
    use super::{action_for, vk, Action, EVT_KEY};
    use tauri::{AppHandle, Emitter, Webview};
    use webview2_com::AcceleratorKeyPressedEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows::Win32::UI::Input::KeyboardAndMouse::GetKeyState;

    fn held(key: i32) -> bool {
        (unsafe { GetKeyState(key) }) < 0
    }

    /// Developer tools, as in Chrome. They stay off until asked for (the "Inspect" route stays
    /// closed otherwise), then open in their own window for this page only.
    pub fn devtools(core: &ICoreWebView2) {
        unsafe {
            if let Ok(settings) = core.Settings() {
                let _ = settings.SetAreDevToolsEnabled(true);
            }
            let _ = core.OpenDevToolsWindow();
        }
    }

    pub fn attach(app: &AppHandle, view: &Webview, tab_id: String) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let controller = pv.controller();
            let ctl = controller.clone();
            let handler = AcceleratorKeyPressedEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.accelerator_key", Ok(()), || {
                    let Some(args) = args else { return Ok(()) };
                    let mut kind = COREWEBVIEW2_KEY_EVENT_KIND::default();
                    let mut key = 0u32;
                    unsafe {
                        args.KeyEventKind(&mut kind)?;
                        args.VirtualKey(&mut key)?;
                    }
                    // Letting go of Ctrl ends a Ctrl+Tab run; the page still hears the release.
                    if (kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_UP || kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_UP) && key == vk::CONTROL {
                        let _ = app.emit(EVT_KEY, serde_json::json!({ "tab": tab_id, "key": "ctrl-up" }));
                        return Ok(());
                    }
                    if !(kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN || kind == COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN) {
                        return Ok(());
                    }
                    let mut status = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                    let _ = unsafe { args.PhysicalKeyStatus(&mut status) };
                    let repeat = status.WasKeyDown.as_bool();
                    match action_for(key, held(0x11), held(0x10), held(0x12)) {
                        Action::Pass => {}
                        Action::DevTools => {
                            unsafe { args.SetHandled(true)? };
                            if !repeat {
                                if let Ok(core) = unsafe { ctl.CoreWebView2() } {
                                    devtools(&core);
                                }
                            }
                        }
                        Action::Frame(name) => {
                            unsafe { args.SetHandled(true)? };
                            // A held Ctrl+Tab steps on through the tabs; other keys act once.
                            if !repeat || name.ends_with("tab") {
                                let _ = app.emit(EVT_KEY, serde_json::json!({ "tab": tab_id, "key": name }));
                            }
                        }
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { controller.add_AcceleratorKeyPressed(&handler, &mut token) };
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chrome_keys_get_their_names() {
        assert_eq!(name_of(0x54, true, false, false).as_deref(), Some("ctrl+t"));
        assert_eq!(name_of(0x54, true, true, false).as_deref(), Some("ctrl+shift+t"));
        assert_eq!(name_of(vk::F1 + 4, false, false, false).as_deref(), Some("f5"));
        assert_eq!(name_of(vk::F1 + 4, true, false, false).as_deref(), Some("ctrl+f5"));
        assert_eq!(name_of(0x44, false, false, true).as_deref(), Some("alt+d"));
        assert_eq!(name_of(vk::HOME, false, false, true).as_deref(), Some("alt+home"));
        assert_eq!(name_of(0x39, true, false, false).as_deref(), Some("ctrl+9"));
        assert_eq!(name_of(vk::NUMPAD0 + 3, true, false, false).as_deref(), Some("ctrl+3"));
        assert_eq!(name_of(vk::OEM_PLUS, true, true, false).as_deref(), Some("ctrl+="), "Ctrl+Shift+= is Ctrl++ on most layouts");
        assert_eq!(name_of(vk::ADD, true, false, false).as_deref(), Some("ctrl+="));
        assert_eq!(name_of(vk::SUBTRACT, true, false, false).as_deref(), Some("ctrl+-"));
        assert_eq!(name_of(vk::OEM_PLUS, false, false, false), None, "a plain = types a character");
        assert_eq!(name_of(vk::TAB, true, true, false).as_deref(), Some("ctrl+shift+tab"));
    }

    #[test]
    fn lens_takes_its_keys_and_leaves_the_rest_to_the_page() {
        let f = |k, c, s, a| action_for(k, c, s, a);
        assert_eq!(f(vk::F1 + 4, false, false, false), Action::Frame("f5".into()));
        assert_eq!(f(vk::F1 + 11, false, false, false), Action::DevTools, "F12");
        assert_eq!(f(0x49, true, true, false), Action::DevTools, "Ctrl+Shift+I");
        assert_eq!(f(vk::LEFT, false, false, true), Action::Pass, "Alt+Left: the engine goes back");
        assert_eq!(f(0x50, true, false, false), Action::Pass, "Ctrl+P: the engine's print preview");
        assert_eq!(f(0x43, true, false, false), Action::Pass, "Ctrl+C is the page's");
        assert_eq!(f(0x41, true, false, false), Action::Pass, "Ctrl+A is the page's");
        assert_eq!(f(vk::F1 + 6, false, false, false), Action::Pass, "F7 (caret browsing) isn't in WebView2");
        assert_eq!(f(0x54, true, false, true), Action::Pass, "Ctrl+Alt+T is not Ctrl+T");
    }

    #[test]
    fn every_frame_key_has_a_name_this_module_can_produce() {
        // Each combo Lens claims must be reachable from some key press, or it is dead weight.
        let mut made = std::collections::HashSet::new();
        for key in 0u32..=0xFE {
            for m in 0..8 {
                if let Some(n) = name_of(key, m & 1 != 0, m & 2 != 0, m & 4 != 0) {
                    made.insert(n);
                }
            }
        }
        for k in FRAME_COMBOS.iter().chain(DEVTOOLS_COMBOS).chain(ENGINE_COMBOS) {
            assert!(made.contains(*k), "{k} can't be produced");
        }
    }
}
