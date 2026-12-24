//! The camera and the microphone in Lens's own windows. WebView2 asks before a page may open one;
//! Lens answers for its own pages, because the person already said yes in Lens, and no other window
//! gets an answer from here (Lens Browser keeps its own prompt for each site).

use serde::Deserialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Sensor {
    Camera,
    Microphone,
}

/// Answers WebView2 for one of Lens's windows. `may` is asked each time the page wants something:
/// the camera, the microphone, or `None` for anything else. Its `Some` is the answer, which is never
/// saved, so the next time it is asked again; its `None` leaves the question to WebView2. `ready`
/// runs once the answers are in place: a page that asks before that gets WebView2's own prompt,
/// which in a window nobody can see hangs for good.
#[cfg(windows)]
pub fn answer_for(win: &tauri::WebviewWindow, may: fn(Option<Sensor>) -> Option<bool>, ready: fn()) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2PermissionRequestedEventArgs3, COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CAMERA,
        COREWEBVIEW2_PERMISSION_KIND_MICROPHONE, COREWEBVIEW2_PERMISSION_STATE_ALLOW, COREWEBVIEW2_PERMISSION_STATE_DENY,
    };
    use webview2_com::PermissionRequestedEventHandler;
    use windows_core::Interface;
    let _ = win.with_webview(move |pv| {
        let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
        let handler = PermissionRequestedEventHandler::create(Box::new(move |_sender, args| {
            crate::failsafe::guard::ffi_guard("sensors.permission_requested", Ok(()), || {
                let Some(args) = args else { return Ok(()) };
                let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
                let sensor = match unsafe { args.PermissionKind(&mut kind) } {
                    Ok(()) if kind == COREWEBVIEW2_PERMISSION_KIND_CAMERA => Some(Sensor::Camera),
                    Ok(()) if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE => Some(Sensor::Microphone),
                    _ => None,
                };
                let Some(yes) = may(sensor) else { return Ok(()) };
                if let Ok(a3) = args.cast::<ICoreWebView2PermissionRequestedEventArgs3>() {
                    let _ = unsafe { a3.SetSavesInProfile(false.into()) };
                }
                let _ = unsafe { args.SetState(if yes { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY }) };
                Ok(())
            })
        }));
        let mut token = 0i64;
        if unsafe { core.add_PermissionRequested(&handler, &mut token) }.is_ok() {
            ready();
        }
    });
}

#[cfg(not(windows))]
pub fn answer_for(_win: &tauri::WebviewWindow, _may: fn(Option<Sensor>) -> Option<bool>, ready: fn()) {
    ready();
}
