//! Minimum WebView2 version (docs/plans/gaps-0.6.md G12). Every Lens window is a WebView2 page,
//! and Windows keeps the Evergreen runtime up to date by itself, so an old one usually means
//! updates are blocked on this PC. Lens still starts; one notice says what to do.

/// The oldest WebView2 runtime Lens is built and tested against (Chromium 120, December 2023).
pub(crate) const MIN_MAJOR: u32 = 120;

/// Where the person gets the current runtime from Microsoft.
pub(crate) const DOWNLOAD_URL: &str = "https://developer.microsoft.com/microsoft-edge/webview2/";

/// Pure: the major version of a WebView2 version string ("131.0.2903.70" → 131).
pub(crate) fn major(version: &str) -> Option<u32> {
    version.trim().split('.').next()?.parse().ok()
}

/// Pure: true only when the version is readable and older than `MIN_MAJOR` (an unreadable
/// version is not reported: there is nothing useful to tell the person).
pub(crate) fn too_old(version: &str) -> bool {
    major(version).is_some_and(|m| m < MIN_MAJOR)
}

/// The notice text for an old runtime.
pub(crate) fn notice(version: &str) -> String {
    format!(
        "Lens needs Microsoft Edge WebView2 {MIN_MAJOR} or later and this PC has {version}. Some windows may look wrong or not open. Windows Update normally keeps it current; you can also install it from {DOWNLOAD_URL}"
    )
}

/// Before anything starts: with no WebView2 runtime at all (a raw exe on a debloated or LTSC
/// Windows), no Lens window can open. Say so in a plain Windows message with the fix and exit
/// cleanly, instead of dying silently (docs/SAFETY_STANDARDS.md S1). The installer bootstraps the
/// runtime, so this is for copies run without it.
pub(crate) fn missing_runtime_exit() -> Option<i32> {
    if tauri::webview_version().is_ok() {
        return None;
    }
    eprintln!("[Lens] Microsoft Edge WebView2 isn't on this PC, so Lens can't open its windows.");
    #[cfg(windows)]
    {
        #[link(name = "user32")]
        extern "system" {
            fn MessageBoxW(hwnd: isize, text: *const u16, caption: *const u16, flags: u32) -> i32;
        }
        // MB_OK | MB_ICONINFORMATION | MB_SETFOREGROUND
        const FLAGS: u32 = 0x0000_0040 | 0x0001_0000;
        let text = format!(
            "Lens needs Microsoft Edge WebView2, which isn't on this PC, so it can't open its windows. Nothing was changed.\n\nInstall Lens with its installer (it adds WebView2 for you), or get WebView2 from Microsoft:\n{DOWNLOAD_URL}"
        );
        let text: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let title: Vec<u16> = "Lens".encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            MessageBoxW(0, text.as_ptr(), title.as_ptr(), FLAGS);
        }
    }
    Some(0)
}

/// Start-up: queues one notice when the installed runtime is too old.
pub(crate) fn check(app: &tauri::AppHandle) {
    use tauri::Emitter;
    let Ok(version) = tauri::webview_version() else { return };
    if !too_old(&version) {
        return;
    }
    eprintln!("[Lens UI] WebView2 {version} is older than {MIN_MAJOR}");
    crate::tester::log("warn", "webview", &format!("WebView2 {version} is older than the minimum {MIN_MAJOR}"));
    crate::failsafe::notify_once("webview2-old", "warn", &notice(&version));
    let _ = app.emit(crate::commands::failsafe::NOTICE_EVENT, ());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_major_version() {
        assert_eq!(major("131.0.2903.70"), Some(131));
        assert_eq!(major(" 120.0.1 "), Some(120));
        assert_eq!(major("unknown"), None);
        assert_eq!(major(""), None);
    }

    #[test]
    fn only_a_readable_old_runtime_is_too_old() {
        assert!(too_old("109.0.1518.140"));
        assert!(!too_old("120.0.2210.91"));
        assert!(!too_old("131.0.2903.70"));
        assert!(!too_old("garbage"));
    }

    #[test]
    fn the_notice_names_both_versions_and_where_to_get_it() {
        let n = notice("109.0.1518.140");
        assert!(n.contains("109.0.1518.140") && n.contains("120") && n.contains(DOWNLOAD_URL));
    }
}
