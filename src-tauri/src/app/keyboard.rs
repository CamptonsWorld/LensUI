//! Whose keyboard it is while a Lens window that normally never takes it has it: the approval card
//! ("Needs your OK"), and the talk box of the Buddy on the desktop. What the person types next must
//! land in the app they were in, so that app gets the keyboard back.

use crate::app::fastwin::FastWin as _;
use std::sync::atomic::{AtomicIsize, Ordering};
use tauri::WebviewWindow;

/// The window that had the keyboard before a Lens window took it (0: none).
pub(crate) struct Borrowed(AtomicIsize);

impl Borrowed {
    pub(crate) const fn new() -> Self {
        Borrowed(AtomicIsize::new(0))
    }

    /// Notes whose keyboard it is, unless `ours` has it already.
    pub(crate) fn note(&self, ours: &WebviewWindow) {
        #[cfg(windows)]
        {
            // SAFETY: a plain read of the foreground window.
            let front = unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() }.0 as isize;
            if ours.fast_hwnd().is_ok_and(|h| h.0 as isize != front) {
                self.0.store(front, Ordering::Release);
            }
        }
        #[cfg(not(windows))]
        let _ = ours;
    }

    /// If `ours` still has the keyboard, the window that had it before gets it back.
    pub(crate) fn give_back(&self, ours: &WebviewWindow) {
        let from = self.0.swap(0, Ordering::AcqRel);
        #[cfg(windows)]
        if let Ok(ours) = ours.fast_hwnd() {
            use windows::Win32::Foundation::HWND;
            use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsIconic, IsWindowVisible, SetForegroundWindow};
            let back = HWND(from as *mut _);
            // SAFETY: Windows checks the handle; one that is gone is reported as not visible.
            unsafe {
                if from != 0 && GetForegroundWindow().0 as isize == ours.0 as isize && IsWindowVisible(back).as_bool() && !IsIconic(back).as_bool() {
                    let _ = SetForegroundWindow(back);
                }
            }
        }
        #[cfg(not(windows))]
        let _ = (ours, from);
    }
}

/// Gives `win` the keyboard, and its page inside it. Tauri's `set_focus()` does nothing for a window
/// that was shown without activation: it never saw it become visible.
///
/// The click that asked for this landed in WebView2's process, not in Lens, so Windows may refuse
/// at first. An empty mouse event makes Lens the last to have sent input, which is what Windows
/// asks for (PowerToys does the same); no app sees it.
pub(crate) fn take(win: &WebviewWindow) {
    #[cfg(windows)]
    if let Ok(raw) = win.fast_hwnd() {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Input::KeyboardAndMouse::{SendInput, INPUT, INPUT_MOUSE};
        use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, SetForegroundWindow};
        let ours = HWND(raw.0 as *mut _);
        // SAFETY: a live window of ours, and one zeroed input record for the length of the call.
        unsafe {
            if GetForegroundWindow() != ours {
                let _ = SetForegroundWindow(ours);
            }
            if GetForegroundWindow() != ours {
                SendInput(&[INPUT { r#type: INPUT_MOUSE, ..Default::default() }], std::mem::size_of::<INPUT>() as i32);
                let _ = SetForegroundWindow(ours);
            }
            if GetForegroundWindow() != ours {
                eprintln!("[Lens UI] {}: Windows didn't give it the keyboard", win.label());
            }
        }
    }
    #[cfg(not(windows))]
    let _ = win.set_focus();
    crate::app::renderer::focus_page(win);
}
