//! Whether a program runs with more rights than Lens (as administrator).
//!
//! Windows refuses what Lens sends a window like that: a click passed on, a move, a resize, a
//! minimise. So a feature that would act on one leaves it alone instead of looking broken: window
//! buttons, Alt+drag, Lens Magic and Show desktop all ask here.

use std::sync::OnceLock;
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND};
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::WindowsAndMessaging::GetWindowThreadProcessId;

unsafe fn elevated(process: HANDLE) -> Option<bool> {
    let mut token = HANDLE::default();
    OpenProcessToken(process, TOKEN_QUERY, &mut token).ok()?;
    let mut elev = TOKEN_ELEVATION::default();
    let mut len = 0u32;
    let ok = GetTokenInformation(token, TokenElevation, Some(&mut elev as *mut _ as *mut _), std::mem::size_of::<TOKEN_ELEVATION>() as u32, &mut len).is_ok();
    let _ = CloseHandle(token);
    ok.then_some(elev.TokenIsElevated != 0)
}

/// Lens itself runs as administrator, so nothing it meets has more rights.
pub(crate) fn lens_is_admin() -> bool {
    static ADMIN: OnceLock<bool> = OnceLock::new();
    *ADMIN.get_or_init(|| unsafe { elevated(GetCurrentProcess()).unwrap_or(false) })
}

/// `process` (an open handle with query rights) runs as administrator and Lens doesn't. `None`:
/// Windows won't say.
pub(crate) unsafe fn outranks(process: HANDLE) -> Option<bool> {
    if lens_is_admin() {
        return Some(false);
    }
    elevated(process)
}

/// The same for the program behind a window. A program Windows won't let Lens look at counts as
/// having more rights.
pub(crate) fn window_outranks(hwnd: isize) -> bool {
    if lens_is_admin() {
        return false;
    }
    unsafe {
        let mut pid = 0u32;
        GetWindowThreadProcessId(HWND(hwnd as *mut _), Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return false;
        }
        let Ok(process) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return true;
        };
        let answer = outranks(process).unwrap_or(true);
        let _ = CloseHandle(process);
        answer
    }
}
