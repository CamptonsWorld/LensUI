//! Settings › Downloads › Ask where to save each file, without stalling the engine.
//!
//! WebView2 raises DownloadStarting on the UI thread and expects the handler to return at once.
//! A Save dialog opened inside it kept the engine waiting for as long as the dialog was up. Here
//! the handler takes the event's deferral and returns; the dialog opens on the next turn of the
//! UI loop, then the download gets its place (or is cancelled) and the deferral is completed.
//!
//! Two handlers see each download, in the order they were registered: Tauri's (the builder's
//! `on_download` in `host`), then this one. `AskGate` is how the first hands a download over.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::AppHandle;

/// One per tab webview, shared by `on_download` and the handler here.
#[derive(Default)]
pub struct AskGate {
    /// The handler here is installed, so `on_download` may leave the asking to it.
    ready: AtomicBool,
    /// The download `on_download` just handed over (its address).
    pending: Mutex<Option<String>>,
}

impl AskGate {
    /// `on_download` hands a download over. False when nothing is installed to take it, so the
    /// caller asks itself.
    pub fn hand_over(&self, url: &str) -> bool {
        if !self.ready.load(Ordering::Acquire) {
            return false;
        }
        *self.pending.lock().unwrap_or_else(|e| e.into_inner()) = Some(url.to_string());
        true
    }

    /// The download handed over just now, once.
    pub fn take(&self) -> Option<String> {
        self.pending.lock().unwrap_or_else(|e| e.into_inner()).take()
    }

    pub fn set_ready(&self) {
        self.ready.store(true, Ordering::Release);
    }
}

/// Installs the handler on a tab's webview.
pub fn attach(app: &AppHandle, view: &tauri::Webview, tab: String, gate: std::sync::Arc<AskGate>) {
    #[cfg(windows)]
    win::attach(app, view, tab, gate);
    #[cfg(not(windows))]
    let _ = (app, view, tab, gate);
}

#[cfg(windows)]
mod win {
    use super::AskGate;
    use std::cell::RefCell;
    use std::collections::HashMap;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::Arc;
    use tauri::{AppHandle, Webview};
    use webview2_com::DownloadStartingEventHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Deferral, ICoreWebView2DownloadStartingEventArgs, ICoreWebView2_4};
    use windows_core::Interface;

    /// A download waiting for the Save dialog. Dropping it lets the engine carry on, whatever
    /// happened in between, so a download can never be left held.
    struct Held {
        args: ICoreWebView2DownloadStartingEventArgs,
        deferral: ICoreWebView2Deferral,
    }

    impl Drop for Held {
        fn drop(&mut self) {
            let _ = unsafe { self.deferral.Complete() };
        }
    }

    thread_local! {
        // COM objects stay on the UI thread that raised the event.
        static HELD: RefCell<HashMap<u64, Held>> = RefCell::new(HashMap::new());
    }
    static NEXT: AtomicU64 = AtomicU64::new(1);

    pub fn attach(app: &AppHandle, view: &Webview, tab: String, gate: Arc<AskGate>) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            let Ok(core4) = core.cast::<ICoreWebView2_4>() else { return };
            let taken = gate.clone();
            let handler = DownloadStartingEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.save_ask", Ok(()), || {
                    if let (Some(url), Some(args)) = (taken.take(), args) {
                        on_download(&app, &tab, url, args);
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            if unsafe { core4.add_DownloadStarting(&handler, &mut token) }.is_ok() {
                gate.set_ready();
            }
        });
    }

    /// In the engine's handler: hold the download and return.
    fn on_download(app: &AppHandle, tab: &str, url: String, args: ICoreWebView2DownloadStartingEventArgs) {
        let mut cancelled: windows_core::BOOL = false.into();
        let _ = unsafe { args.Cancel(&mut cancelled) };
        if cancelled.as_bool() {
            return;
        }
        // Where it would go without asking (a download rule, the chosen folder, or Downloads).
        let mut path = windows_core::PWSTR::null();
        let suggested = if unsafe { args.ResultFilePath(&mut path) }.is_ok() { PathBuf::from(webview2_com::take_pwstr(path)) } else { PathBuf::new() };
        let Ok(deferral) = (unsafe { args.GetDeferral() }) else {
            // Can't hold it: it saves where it would have gone, and is listed.
            crate::browser::host::record_download(app, tab, &url, &suggested);
            return;
        };
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        HELD.with(|h| h.borrow_mut().insert(id, Held { args, deferral }));
        // From this (the UI) thread `run_on_main_thread` would run the dialog right here, inside
        // the handler. Posted from another thread it runs on a later turn of the UI loop.
        let (app, tab) = (app.clone(), tab.to_string());
        crate::failsafe::thread::spawn(move || {
            let app2 = app.clone();
            let _ = crate::app::mainwatch::on_main(&app, "the Save as window", move || {
                crate::failsafe::guard::ffi_guard("browser.save_ask_dialog", (), || ask(&app2, &tab, id, &url, &suggested));
            });
        });
    }

    /// On the UI thread, outside the handler: ask, then let the download go or cancel it.
    fn ask(app: &AppHandle, tab: &str, id: u64, url: &str, suggested: &std::path::Path) {
        let Some(held) = HELD.with(|h| h.borrow_mut().remove(&id)) else { return };
        match crate::browser::prefs::dialogs::save_as(suggested) {
            Some(picked) => {
                let to = windows_core::HSTRING::from(picked.as_os_str());
                if unsafe { held.args.SetResultFilePath(&to) }.is_ok() {
                    crate::browser::host::record_download(app, tab, url, &picked);
                } else {
                    let _ = unsafe { held.args.SetCancel(true) };
                }
            }
            // Dialog closed: no file, and nothing in the list.
            None => {
                let _ = unsafe { held.args.SetCancel(true) };
            }
        }
        // `held` drops here and completes the deferral.
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_download_is_handed_over_only_once_the_handler_is_installed() {
        let gate = AskGate::default();
        assert!(!gate.hand_over("https://a.test/file.zip"), "nothing to take it: the caller asks");
        assert_eq!(gate.take(), None);
        gate.set_ready();
        assert!(gate.hand_over("https://a.test/file.zip"));
        assert_eq!(gate.take().as_deref(), Some("https://a.test/file.zip"));
        assert_eq!(gate.take(), None, "taken once");
    }
}
