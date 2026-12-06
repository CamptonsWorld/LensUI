//! The end of the Windows session: sign-out, shut down, restart.
//!
//! Windows runs none of Lens's exit paths then. It asks every top-level window
//! (`WM_QUERYENDSESSION`), tells it the session is ending (`WM_ENDSESSION`) and ends the process.
//! Nothing in Lens listened, so every sign-out, shut down and restart left the taskbar in
//! auto-hide for the next sign-in to repair, and the guardian logged the exit as a Lens that
//! "ended without putting things back".
//!
//! So Lens keeps one hidden window on a thread of its own, only to hear those two messages. The
//! question is always answered yes (Lens never holds up a shut down). When the session really
//! ends, the thread runs the short restore it was given
//! (`commands::power::restore_for_session_end`) before it lets Windows carry on. A shut down
//! that another app cancels (`WM_ENDSESSION` with wParam 0) changes nothing.
//!
//! Raw FFI with local names, like `win.rs`: no `windows` crate types, no Cargo features.

pub const WM_QUERYENDSESSION: u32 = 0x0011;
pub const WM_ENDSESSION: u32 = 0x0016;

/// What the hidden window does with a message.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SessionStep {
    /// Not about the session: the default handling.
    Pass,
    /// "May the session end?" Yes, and nothing is put back yet: another app may still cancel.
    Agree,
    /// The session is ending now: put everything back before answering.
    Restore,
    /// The shut down was cancelled: Lens carries on as it was.
    Cancelled,
}

/// Pure: the step for a window message.
pub fn step_for(msg: u32, wparam: usize) -> SessionStep {
    match msg {
        WM_QUERYENDSESSION => SessionStep::Agree,
        WM_ENDSESSION if wparam != 0 => SessionStep::Restore,
        WM_ENDSESSION => SessionStep::Cancelled,
        _ => SessionStep::Pass,
    }
}

#[cfg(windows)]
static ON_END: std::sync::OnceLock<fn()> = std::sync::OnceLock::new();

/// Starts the listener thread once. `on_end` runs on that thread when the session ends.
#[cfg(windows)]
pub fn watch(on_end: fn()) {
    if ON_END.set(on_end).is_err() {
        return; // already listening
    }
    let spawned = std::thread::Builder::new().name("lens-session-end".into()).spawn(win::run);
    if spawned.is_err() {
        super::log("could not start the session-end listener; the sign-in restore covers a shut down");
    }
}

#[cfg(windows)]
#[allow(non_snake_case)]
mod win {
    use super::{step_for, SessionStep, ON_END};
    use std::ffi::c_void;
    use std::ptr::null;

    type WndProc = unsafe extern "system" fn(isize, u32, usize, isize) -> isize;

    #[repr(C)]
    #[allow(dead_code)]
    struct WndClassW {
        style: u32,
        wnd_proc: Option<WndProc>,
        cls_extra: i32,
        wnd_extra: i32,
        instance: isize,
        icon: isize,
        cursor: isize,
        background: isize,
        menu_name: *const u16,
        class_name: *const u16,
    }

    #[repr(C)]
    #[derive(Default)]
    #[allow(dead_code)]
    struct Msg {
        hwnd: isize,
        message: u32,
        wparam: usize,
        lparam: isize,
        time: u32,
        pt_x: i32,
        pt_y: i32,
        private: u32,
    }

    #[link(name = "user32")]
    extern "system" {
        #[link_name = "RegisterClassW"]
        fn session_RegisterClassW(class: *const WndClassW) -> u16;
        #[link_name = "CreateWindowExW"]
        fn session_CreateWindowExW(
            ex_style: u32,
            class: *const u16,
            title: *const u16,
            style: u32,
            x: i32,
            y: i32,
            w: i32,
            h: i32,
            parent: isize,
            menu: isize,
            instance: isize,
            param: *mut c_void,
        ) -> isize;
        #[link_name = "DefWindowProcW"]
        fn session_DefWindowProcW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
        #[link_name = "GetMessageW"]
        fn session_GetMessageW(msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
        #[link_name = "DispatchMessageW"]
        fn session_DispatchMessageW(msg: *const Msg) -> isize;
    }
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "GetModuleHandleW"]
        fn session_GetModuleHandleW(name: *const u16) -> isize;
        #[link_name = "SetProcessShutdownParameters"]
        fn session_SetProcessShutdownParameters(level: u32, flags: u32) -> i32;
    }

    const WS_POPUP: u32 = 0x8000_0000;
    const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
    /// The highest level an app may ask for (apps default to 0x280): Lens hears about the end of
    /// the session before the other apps, while Explorer's taskbar is still there to put back.
    const SHUTDOWN_LEVEL_FIRST: u32 = 0x3FF;

    unsafe extern "system" fn wnd_proc(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize {
        match step_for(msg, wparam) {
            SessionStep::Pass => session_DefWindowProcW(hwnd, msg, wparam, lparam),
            SessionStep::Agree => 1,
            SessionStep::Cancelled => 0,
            SessionStep::Restore => {
                // A panic must not cross into Windows (docs/FAILSAFE.md §3).
                crate::failsafe::guard::ffi_guard("guardian.session_end", (), || {
                    if let Some(on_end) = ON_END.get() {
                        on_end();
                    }
                });
                0
            }
        }
    }

    pub(super) fn run() {
        unsafe {
            let _ = session_SetProcessShutdownParameters(SHUTDOWN_LEVEL_FIRST, 0);
            let class: Vec<u16> = "LensSessionEnd\0".encode_utf16().collect();
            let instance = session_GetModuleHandleW(null());
            let wc = WndClassW {
                style: 0,
                wnd_proc: Some(wnd_proc),
                cls_extra: 0,
                wnd_extra: 0,
                instance,
                icon: 0,
                cursor: 0,
                background: 0,
                menu_name: null(),
                class_name: class.as_ptr(),
            };
            session_RegisterClassW(&wc);
            // A top-level window (a message-only window is never asked), never shown, kept out
            // of Alt+Tab and the taskbar.
            let hwnd = session_CreateWindowExW(WS_EX_TOOLWINDOW, class.as_ptr(), null(), WS_POPUP, 0, 0, 0, 0, 0, 0, instance, std::ptr::null_mut());
            if hwnd == 0 {
                crate::guardian::log("could not create the session-end window; the sign-in restore covers a shut down");
                return;
            }
            let mut msg = Msg::default();
            while session_GetMessageW(&mut msg, 0, 0, 0) > 0 {
                session_DispatchMessageW(&msg);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_session_that_really_ends_runs_the_restore() {
        assert_eq!(step_for(WM_QUERYENDSESSION, 0), SessionStep::Agree, "asked: yes, nothing put back yet");
        assert_eq!(step_for(WM_QUERYENDSESSION, 1), SessionStep::Agree);
        assert_eq!(step_for(WM_ENDSESSION, 1), SessionStep::Restore);
        assert_eq!(step_for(WM_ENDSESSION, 0), SessionStep::Cancelled, "another app cancelled the shut down");
        assert_eq!(step_for(0x0010, 0), SessionStep::Pass, "WM_CLOSE is not the end of the session");
        assert_eq!(step_for(0, 0), SessionStep::Pass);
    }
}
