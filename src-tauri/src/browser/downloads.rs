//! Downloads the way Chrome does them (docs/plans/browser-downloads.md): real progress, speed and
//! size, pause, resume and cancel, and a file that carries on when its tab closes.
//!
//! WebView2 raises DownloadStarting on the UI thread. One handler here sees every download: it
//! picks the place (a download rule, the chosen folder, or Downloads), hides the engine's own
//! dialog, lists the download and follows it through its `DownloadOperation`.
//!
//! "Ask where to save each file" must not stall the engine: the handler takes the event's deferral
//! and returns; the Save dialog opens on the next turn of the UI loop, then the download gets its
//! place (or is cancelled) and the deferral is completed.
//!
//! The engine's objects never leave the UI thread. Everything else asks [`control`].

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, OnceLock};

use tauri::{AppHandle, Webview};

use super::host::{self, Download};

/// Asks the person before a window with running downloads closes. Payload: how many.
pub const EVT_LEAVING: &str = "lens://browser/downloads-leaving";

/// What a person can do to a running (or stopped) download.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Act {
    Pause,
    Resume,
    Cancel,
}

// ---------------------------------------------------------------------------------------------
// Pure parts

/// How fast a download is going, smoothed so the time left doesn't jump about.
#[derive(Debug, Clone, Copy, Default)]
pub struct Meter {
    at_ms: u64,
    bytes: u64,
    speed: Option<f64>,
}

impl Meter {
    /// Takes a reading; bytes a second, once there is enough to tell.
    pub fn read(&mut self, now_ms: u64, bytes: u64) -> Option<f64> {
        if self.at_ms == 0 || bytes < self.bytes {
            *self = Meter { at_ms: now_ms, bytes, speed: None };
            return None;
        }
        let took = now_ms.saturating_sub(self.at_ms);
        if took >= 500 {
            let now = (bytes - self.bytes) as f64 * 1000.0 / took as f64;
            self.speed = Some(self.speed.map_or(now, |was| was * 0.7 + now * 0.3));
            self.at_ms = now_ms;
            self.bytes = bytes;
        }
        self.speed
    }
    /// Paused or stopped: the time spent waiting isn't slowness.
    pub fn rest(&mut self) {
        *self = Meter::default();
    }
}

/// `dir\file`, or Chrome's `file (1).ext` when that name is taken.
pub fn free_name(path: &Path, taken: &dyn Fn(&Path) -> bool) -> PathBuf {
    if !taken(path) {
        return path.to_path_buf();
    }
    let dir = path.parent().unwrap_or(Path::new(""));
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let (stem, ext) = match name.rsplit_once('.') {
        Some((s, e)) if !s.is_empty() => (s.to_string(), format!(".{e}")),
        _ => (name, String::new()),
    };
    (1..1000).map(|n| dir.join(format!("{stem} ({n}){ext}"))).find(|p| !taken(p)).unwrap_or_else(|| path.to_path_buf())
}

/// The file's type in lower case, without the dot.
pub fn ext_of(path: &str) -> String {
    Path::new(path).extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default()
}

/// Kinds that run, install or change Windows when opened. A person can open one with a click, as
/// anywhere in Windows; Lens never opens one by itself (Open when done, Always open).
pub fn opens_by_itself(ext: &str) -> bool {
    const RUNS: &[&str] = &[
        "", "action", "ade", "adp", "app", "appinstaller", "application", "appref-ms", "appx", "appxbundle", "asp", "bas", "bat", "chm", "cmd", "com", "cpl", "crt", "csh", "diagcab", "dll", "drv", "exe", "gadget", "hlp", "hta", "htm",
        "html", "img", "inf", "ins", "iso", "isp", "jar", "jnlp", "js", "jse", "library-ms", "lnk", "mad", "maf", "mam", "mda", "mdb", "mde", "mht", "mhtml", "msc", "msh", "msi", "msix", "msixbundle", "msp", "mst", "ocx", "one", "pif",
        "ps1", "ps1xml", "ps2", "psc1", "psd1", "psm1", "py", "pyw", "rdp", "reg", "scf", "scr", "sct", "search-ms", "settingcontent-ms", "sh", "shb", "shs", "svg", "sys", "theme", "themepack", "url", "vb", "vbe", "vbs", "vhd", "vhdx",
        "website", "ws", "wsc", "wsf", "wsh", "xbap", "xht", "xhtml", "xll", "xrm-ms", "docm", "dotm", "xlsm", "xltm", "xlam", "pptm", "potm", "ppam", "ppsm", "sldm", "xlsb", "slk", "iqy",
    ];
    !RUNS.contains(&ext)
}

/// Why the engine stopped, in words. The numbers are WebView2's
/// `COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON`.
pub fn why(reason: i32) -> &'static str {
    match reason {
        2 => "Windows wouldn't let Lens save there",
        3 => "Not enough disk space",
        4 => "The file name is too long",
        5 => "The file is too big for this disk",
        6 => "Blocked: this file is dangerous",
        8 => "Blocked by a rule on this PC",
        9 => "Blocked: Windows couldn't check this file",
        12..=14 => "Check your internet connection",
        15 | 17 | 23 | 24 => "The site stopped sending the file",
        19 => "The file isn't on the site",
        20 | 22 => "You need to be signed in to get this file",
        21 => "The site's certificate isn't valid",
        _ => "Couldn't finish downloading",
    }
}

// ---------------------------------------------------------------------------------------------
// What is running, for everything off the UI thread

#[derive(Default)]
struct Book {
    /// Engine download → the tab it came from.
    running: HashMap<u64, String>,
    /// Lens's own downloads (a video, Save link as): how to stop each.
    own: HashMap<u64, Box<dyn Fn() + Send>>,
    /// Closed tabs kept, muted and out of sight, until their downloads finish.
    parked: HashMap<String, Webview>,
    /// The person said to close the window anyway.
    leaving: bool,
}

fn book() -> MutexGuard<'static, Book> {
    static B: OnceLock<Mutex<Book>> = OnceLock::new();
    B.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner())
}

/// This tab is still downloading: it mustn't sleep.
pub fn busy(tab_id: &str) -> bool {
    book().running.values().any(|t| t == tab_id)
}

/// Downloads that would stop if the window closed.
pub fn at_stake() -> usize {
    book().running.len()
}

/// A tab closed while it was downloading: WebView2 would stop the file with it, so the page is
/// kept, silent and out of sight, until the file is in. False: nothing to wait for, close it.
pub fn park(tab_id: &str, view: &Webview) -> bool {
    {
        let mut b = book();
        if !b.running.values().any(|t| t == tab_id) {
            return false;
        }
        b.parked.insert(tab_id.to_string(), view.clone());
    }
    let _ = view.hide();
    hush(view, true);
    true
}

/// A parked tab was reopened (Ctrl+Shift+T): it comes back as it was.
pub fn unpark(tab_id: &str) -> Option<Webview> {
    let view = book().parked.remove(tab_id)?;
    hush(&view, false);
    Some(view)
}

/// The window is gone, and every page in it: whatever was running has stopped.
pub fn window_gone(list: &mut [Download]) {
    let ids: Vec<u64> = {
        let mut b = book();
        b.parked.clear();
        b.leaving = false;
        b.running.drain().map(|(id, _)| id).collect()
    };
    for d in list.iter_mut().filter(|d| ids.contains(&d.id) && d.state == "downloading") {
        stopped(d, None);
    }
}

/// The window may close now. False: it still has downloads, and the person hasn't said.
pub fn may_close() -> bool {
    let b = book();
    b.leaving || b.running.is_empty()
}

pub fn leave_anyway() {
    book().leaving = true;
}

/// Lens's own download `id` can be stopped with `stop`.
pub fn own(id: u64, stop: impl Fn() + Send + 'static) {
    book().own.insert(id, Box::new(stop));
}

/// Lens's own download `id` is over: there is nothing left to stop.
pub fn disown(id: u64) {
    book().own.remove(&id);
}

/// An engine download ended. The last one of a closed tab lets its page go (true: it did).
#[cfg_attr(not(windows), allow(dead_code))]
fn ended(id: u64) -> bool {
    let done_with = {
        let mut b = book();
        let Some(tab) = b.running.remove(&id) else { return false };
        if b.running.values().any(|t| *t == tab) {
            None
        } else {
            b.parked.remove(&tab)
        }
    };
    let Some(view) = done_with else { return false };
    // Never inside the engine's own callback.
    std::thread::spawn(move || {
        let _ = view.close();
    });
    true
}

fn hush(view: &Webview, on: bool) {
    #[cfg(windows)]
    win::hush(view, on);
    #[cfg(not(windows))]
    let _ = (view, on);
}

/// Marks `d` as ended without its file.
fn stopped(d: &mut Download, error: Option<&str>) {
    d.state = "failed".into();
    d.error = error.map(str::to_string);
    d.paused = false;
    d.pausable = false;
    d.speed = None;
    d.progress = None;
    d.ended_ms = Some(host::now());
}

/// Pause, resume or cancel.
pub fn control(app: &AppHandle, id: u64, act: Act) -> Result<(), String> {
    let known = host::rt().downloads.iter().find(|d| d.id == id).cloned().ok_or("That download isn't in the list any more.")?;
    let own = book().own.remove(&id);
    if let Some(stop) = own {
        if act != Act::Cancel {
            book().own.insert(id, stop);
            return Err("This one can't be paused.".into());
        }
        stop();
        host::download_update(app, id, |d| {
            stopped(d, None);
            d.canceled = true;
        });
        return Ok(());
    }
    if known.state == "done" {
        return Ok(());
    }
    #[cfg(windows)]
    {
        let app2 = app.clone();
        app.run_on_main_thread(move || crate::failsafe::guard::ffi_guard("browser.download_control", (), || win::control(&app2, id, act))).map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    Err("That download has already stopped.".into())
}

/// A finished file is in: open it when the person asked for that.
fn arrived(app: &AppHandle, id: u64) {
    let open = {
        let r = host::rt();
        r.downloads.iter().find(|d| d.id == id).and_then(|d| {
            let path = d.path.clone()?;
            let ext = ext_of(&path);
            let wanted = d.open_when_done || r.state.settings.prefs.auto_open_types.contains(&ext);
            (wanted && opens_by_itself(&ext)).then_some(path)
        })
    };
    if let Some(path) = open {
        let app = app.clone();
        std::thread::spawn(move || {
            let _ = open_file(&path);
            host::download_update(&app, id, |d| d.open_when_done = false);
        });
    }
}

/// Opens a file with its own app. Windows still checks files that came from the internet (their
/// mark of the web is left in place), so its own warning shows for a program it doesn't know.
pub fn open_file(path: &str) -> Result<(), String> {
    if !Path::new(path).exists() {
        return Err("The file has been moved or deleted.".into());
    }
    #[cfg(windows)]
    {
        win::open(path)
    }
    #[cfg(not(windows))]
    Ok(())
}

/// Follows every download of a page's webview.
pub fn attach(app: &AppHandle, view: &Webview, tab_id: String) {
    #[cfg(windows)]
    win::attach(app, view, tab_id);
    #[cfg(not(windows))]
    let _ = (app, view, tab_id);
}

/// Starts dragging a finished file out of Lens (to a folder, a mail, a page). UI thread only.
pub fn drag_out(app: &AppHandle, path: String) {
    #[cfg(windows)]
    {
        let app2 = app.clone();
        let _ = app.run_on_main_thread(move || crate::failsafe::guard::ffi_guard("browser.download_drag", (), || win::drag(&app2, &path)));
    }
    #[cfg(not(windows))]
    let _ = (app, path);
}

/// A tab that opened only for its download (a "Download" link that asks for a new tab) has no
/// page to show: it goes, and you are back where you were, as in Chrome.
#[cfg_attr(not(windows), allow(dead_code))]
fn close_empty_tab(app: &AppHandle, tab_id: &str) {
    let (app, id) = (app.clone(), tab_id.to_string());
    std::thread::spawn(move || {
        if host::rt().state.tab(&id).is_none_or(|t| t.pinned) {
            return;
        }
        host::close_view(&id);
        {
            let mut r = host::rt();
            r.state.close_tab(&id);
            // Reopening it (Ctrl+Shift+T) would only download the file again.
            r.state.closed.retain(|c| c.tab.id != id);
            host::save(&r);
        }
        let _ = host::layout(&app);
        host::emit_state(&app);
    });
}

#[cfg(windows)]
mod win {
    use super::*;
    use std::cell::RefCell;
    use std::sync::atomic::{AtomicU64, Ordering};
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::{BytesReceivedChangedEventHandler, DownloadStartingEventHandler, StateChangedEventHandler};
    use windows_core::{Interface, BOOL, HSTRING, PWSTR};

    /// The list follows a running download at most this often.
    const TICK_MS: u64 = 250;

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

    struct Live {
        op: ICoreWebView2DownloadOperation,
        tab: String,
        meter: Meter,
        told_ms: u64,
    }

    thread_local! {
        // COM objects stay on the UI thread that raised the event.
        static HELD: RefCell<HashMap<u64, Held>> = RefCell::new(HashMap::new());
        static LIVE: RefCell<HashMap<u64, Live>> = RefCell::new(HashMap::new());
    }
    static NEXT: AtomicU64 = AtomicU64::new(1);

    fn text(get: impl FnOnce(*mut PWSTR) -> windows_core::Result<()>) -> String {
        let mut p = PWSTR::null();
        if get(&mut p).is_ok() {
            webview2_com::take_pwstr(p)
        } else {
            String::new()
        }
    }

    pub fn attach(app: &AppHandle, view: &Webview, tab_id: String) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            let Ok(core4) = core.cast::<ICoreWebView2_4>() else { return };
            let handler = DownloadStartingEventHandler::create(Box::new(move |sender, args| {
                crate::failsafe::guard::ffi_guard("browser.download_starting", Ok(()), || {
                    if let Some(args) = args {
                        // Nothing was ever shown in this tab: it was opened for the file alone.
                        let empty = sender.is_some_and(|c| {
                            let mut back = BOOL(0);
                            let at = text(|p| unsafe { c.Source(p) });
                            (at.is_empty() || at == "about:blank") && unsafe { c.CanGoBack(&mut back) }.is_ok() && !back.as_bool()
                        });
                        starting(&app, &tab_id, args, empty);
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core4.add_DownloadStarting(&handler, &mut token) };
        });
    }

    fn starting(app: &AppHandle, tab: &str, args: ICoreWebView2DownloadStartingEventArgs, empty: bool) {
        // Lens shows the download itself.
        let _ = unsafe { args.SetHandled(true) };
        let engine = PathBuf::from(text(|p| unsafe { args.ResultFilePath(p) }));
        let (rules, prefs) = {
            let r = host::rt();
            (r.state.settings.download_rules.clone(), r.state.settings.prefs.clone())
        };
        let mut to = engine.clone();
        if let Some(file) = engine.file_name() {
            // A rule wins; then Settings › Downloads' folder; then the engine's (Windows Downloads).
            let ruled = crate::browser::model::rule_for(&rules, &file.to_string_lossy()).map(|r| PathBuf::from(&r.folder)).filter(|d| d.is_dir());
            if let Some(dir) = ruled.or_else(|| crate::browser::prefs::download_dir(&prefs)) {
                to = free_name(&dir.join(file), &|p| p.exists());
            }
        }
        if !prefs.ask_where_to_save {
            if to != engine {
                let _ = unsafe { args.SetResultFilePath(&HSTRING::from(to.as_os_str())) };
            }
            follow(app, tab, &args, &to, empty);
            return;
        }
        let Ok(deferral) = (unsafe { args.GetDeferral() }) else {
            // Can't hold it: it saves where it would have gone, and is listed.
            follow(app, tab, &args, &engine, empty);
            return;
        };
        let id = NEXT.fetch_add(1, Ordering::Relaxed);
        HELD.with(|h| h.borrow_mut().insert(id, Held { args, deferral }));
        // From this (the UI) thread `run_on_main_thread` would run the dialog right here, inside
        // the handler. Posted from another thread it runs on a later turn of the UI loop.
        let (app, tab) = (app.clone(), tab.to_string());
        std::thread::spawn(move || {
            let app2 = app.clone();
            let _ = app.run_on_main_thread(move || {
                crate::failsafe::guard::ffi_guard("browser.save_ask_dialog", (), || ask(&app2, id, &tab, &to, empty));
            });
        });
    }

    /// On the UI thread, outside the handler: ask, then let the download go or cancel it.
    fn ask(app: &AppHandle, id: u64, tab: &str, suggested: &Path, empty: bool) {
        let Some(held) = HELD.with(|h| h.borrow_mut().remove(&id)) else { return };
        let picked = crate::browser::prefs::dialogs::save_as(suggested).filter(|p| unsafe { held.args.SetResultFilePath(&HSTRING::from(p.as_os_str())) }.is_ok());
        match picked {
            Some(p) => follow(app, tab, &held.args, &p, empty),
            // Dialog closed: no file, and nothing in the list.
            None => {
                let _ = unsafe { held.args.SetCancel(true) };
                if empty {
                    close_empty_tab(app, tab);
                }
            }
        }
        // `held` drops here and completes the deferral.
    }

    /// Lists the download and listens to it.
    fn follow(app: &AppHandle, tab: &str, args: &ICoreWebView2DownloadStartingEventArgs, to: &Path, empty: bool) {
        let Ok(op) = (unsafe { args.DownloadOperation() }) else { return };
        let url = text(|p| unsafe { op.Uri(p) });
        let id = host::record_download(app, &url, to);
        book().running.insert(id, tab.to_string());
        let mut token = 0i64;
        let app2 = app.clone();
        let bytes = BytesReceivedChangedEventHandler::create(Box::new(move |_, _| {
            crate::failsafe::guard::ffi_guard("browser.download_bytes", Ok(()), || {
                sync(&app2, id, false);
                Ok(())
            })
        }));
        let _ = unsafe { op.add_BytesReceivedChanged(&bytes, &mut token) };
        let app2 = app.clone();
        let state = StateChangedEventHandler::create(Box::new(move |_, _| {
            crate::failsafe::guard::ffi_guard("browser.download_state", Ok(()), || {
                sync(&app2, id, true);
                Ok(())
            })
        }));
        let _ = unsafe { op.add_StateChanged(&state, &mut token) };
        LIVE.with(|l| l.borrow_mut().insert(id, Live { op, tab: tab.to_string(), meter: Meter::default(), told_ms: 0 }));
        if empty {
            close_empty_tab(app, tab);
        }
    }

    /// Reads the engine's side of download `id` into the list. `turn`: its state changed.
    fn sync(app: &AppHandle, id: u64, turn: bool) {
        let now = host::now();
        let Some(op) = LIVE.with(|l| {
            let mut l = l.borrow_mut();
            let d = l.get_mut(&id)?;
            if !turn && now.saturating_sub(d.told_ms) < TICK_MS {
                return None;
            }
            d.told_ms = now;
            Some(d.op.clone())
        }) else {
            return;
        };
        let mut state = COREWEBVIEW2_DOWNLOAD_STATE::default();
        let mut reason = COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON::default();
        let (mut got, mut total) = (0i64, 0i64);
        let mut again = BOOL(0);
        unsafe {
            if op.State(&mut state).is_err() {
                return;
            }
            let _ = op.InterruptReason(&mut reason);
            let _ = op.BytesReceived(&mut got);
            let _ = op.TotalBytesToReceive(&mut total);
            let _ = op.CanResume(&mut again);
        }
        let got = got.max(0) as u64;
        let running = state == COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS;
        let done = state == COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED;
        let paused = !running && !done && reason == COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_PAUSED;
        let speed = LIVE.with(|l| {
            let mut l = l.borrow_mut();
            let m = &mut l.get_mut(&id)?.meter;
            if running {
                m.read(now, got)
            } else {
                m.rest();
                None
            }
        });
        let path = if done { text(|p| unsafe { op.ResultFilePath(p) }) } else { String::new() };
        host::download_update(app, id, |d| {
            d.received = got;
            d.total = (total > 0).then_some(total as u64);
            d.speed = speed;
            d.paused = paused;
            d.pausable = running || paused;
            if running || paused {
                d.state = "downloading".into();
                d.error = None;
                d.ended_ms = None;
                d.resumable = false;
            } else if done {
                d.state = "done".into();
                d.total = Some(got.max(d.total.unwrap_or(0)));
                d.error = None;
                d.resumable = false;
                d.ended_ms = Some(now);
                if !path.is_empty() {
                    d.path = Some(path.clone());
                }
            } else {
                let by_you = reason == COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_CANCELED;
                stopped(d, (!by_you).then(|| why(reason.0)));
                d.canceled = by_you;
                d.resumable = !by_you && again.as_bool();
            }
        });
        if running || paused {
            return;
        }
        // One that can carry on later keeps its engine side; a closed tab's is gone with it.
        let page_gone = ended(id);
        if page_gone && !done {
            host::download_update(app, id, |d| d.resumable = false);
        }
        if page_gone || done || !again.as_bool() || reason == COREWEBVIEW2_DOWNLOAD_INTERRUPT_REASON_USER_CANCELED {
            LIVE.with(|l| l.borrow_mut().remove(&id));
        }
        if done {
            arrived(app, id);
        }
    }

    pub fn control(app: &AppHandle, id: u64, act: Act) {
        let live = LIVE.with(|l| l.borrow().get(&id).map(|d| (d.op.clone(), d.tab.clone())));
        let Some((op, tab)) = live else {
            // Its page is gone: the list says so instead of leaving a dead button.
            host::download_update(app, id, |d| {
                if d.state == "downloading" {
                    stopped(d, None);
                }
                d.canceled = act == Act::Cancel;
                d.resumable = false;
            });
            return;
        };
        let went = unsafe {
            match act {
                Act::Pause => op.Pause(),
                Act::Resume => {
                    book().running.insert(id, tab);
                    op.Resume()
                }
                Act::Cancel => op.Cancel(),
            }
        };
        if went.is_err() && act == Act::Resume {
            ended(id);
            LIVE.with(|l| l.borrow_mut().remove(&id));
            host::download_update(app, id, |d| d.resumable = false);
            return;
        }
        sync(app, id, true);
    }

    pub fn hush(view: &Webview, on: bool) {
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
            if let Ok(c) = core.cast::<ICoreWebView2_8>() {
                let _ = unsafe { c.SetIsMuted(on) };
            }
        });
    }

    pub fn open(path: &str) -> Result<(), String> {
        use windows::core::PCWSTR;
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
        use windows::Win32::UI::Shell::{ShellExecuteExW, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW};
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let file = wide(path);
        let dir = wide(&Path::new(path).parent().map(|p| p.display().to_string()).unwrap_or_default());
        // No verb: the kind's own default, as a double-click in Explorer does it.
        let mut info = SHELLEXECUTEINFOW {
            cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOASYNC,
            lpFile: PCWSTR(file.as_ptr()),
            lpDirectory: PCWSTR(dir.as_ptr()),
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        // SAFETY: a plain shell call with strings that outlive it; COM is paired on this thread.
        unsafe {
            let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let went = ShellExecuteExW(&mut info);
            if com.is_ok() {
                CoUninitialize();
            }
            went.map_err(|_| "Windows couldn't open that file. Try Show in folder.".to_string())
        }
    }

    pub fn drag(app: &AppHandle, path: &str) {
        use tauri::Manager;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::System::Com::IDataObject;
        use windows::Win32::System::Ole::{DROPEFFECT_COPY, DROPEFFECT_LINK};
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
        use windows::Win32::UI::Shell::{BHID_DataObject, IShellItem, SHCreateItemFromParsingName, SHDoDragDrop};
        let Some(owner) = app.get_window(host::FRAME_LABEL).and_then(|w| w.hwnd().ok()) else { return };
        // SAFETY: shell calls on the UI thread, where Tauri has already set up OLE.
        unsafe {
            // Let go before the drag could start: nothing to drag.
            if GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000 == 0 {
                return;
            }
            let Ok(item) = SHCreateItemFromParsingName::<_, _, IShellItem>(&windows::core::HSTRING::from(path), None) else { return };
            let Ok(data) = item.BindToHandler::<_, IDataObject>(None, &BHID_DataObject) else { return };
            let _ = SHDoDragDrop(HWND(owner.0 as _), &data, None, DROPEFFECT_COPY | DROPEFFECT_LINK);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn speed_settles_and_starts_again_after_a_pause() {
        let mut m = Meter::default();
        assert_eq!(m.read(1_000, 0), None, "one reading says nothing");
        assert_eq!(m.read(1_200, 200_000), None, "too soon to tell");
        assert_eq!(m.read(2_000, 1_000_000), Some(1_000_000.0));
        let slower = m.read(3_000, 1_000_000).unwrap();
        assert!(slower > 600_000.0 && slower < 800_000.0, "eases down, not to nothing: {slower}");
        m.rest();
        assert_eq!(m.read(60_000, 1_000_000), None, "the time paused isn't counted");
        assert_eq!(m.read(61_000, 2_000_000), Some(1_000_000.0));
    }

    #[test]
    fn a_taken_name_gets_chromes_number() {
        let taken = |p: &Path| ["report.pdf", "report (1).pdf", "LICENSE", ".env"].contains(&p.file_name().unwrap().to_str().unwrap());
        let name = |s: &str| free_name(&Path::new("d").join(s), &taken).file_name().unwrap().to_str().unwrap().to_string();
        assert_eq!(name("new.pdf"), "new.pdf");
        assert_eq!(name("report.pdf"), "report (2).pdf");
        assert_eq!(name("LICENSE"), "LICENSE (1)");
        assert_eq!(name(".env"), ".env (1)");
    }

    #[test]
    fn nothing_that_runs_opens_by_itself() {
        for e in ["exe", "msi", "bat", "ps1", "js", "lnk", "iso", "reg", "docm", "html", ""] {
            assert!(!opens_by_itself(e), "{e}");
        }
        for e in ["pdf", "png", "docx", "mp4", "txt", "zip"] {
            assert!(opens_by_itself(e), "{e}");
        }
        assert_eq!(ext_of("C:/dl/Setup.EXE"), "exe");
        assert_eq!(ext_of("C:/dl/LICENSE"), "");
    }

    #[test]
    fn a_window_closing_ends_what_was_running() {
        let run = |id| Download { id, state: "downloading".into(), paused: true, ..Default::default() };
        let mut list = vec![run(900_001), run(900_002)];
        book().running.insert(900_001, "t-gone".into());
        assert!(busy("t-gone") && !may_close());
        window_gone(&mut list);
        assert_eq!(list[0].state, "failed");
        assert!(!list[0].paused);
        assert_eq!(list[1].state, "downloading", "Lens's own downloads carry on");
        assert!(may_close() && !busy("t-gone"));
    }
}
