//! What a tab's page tells Lens while it is open:
//!
//! * a new window (a link with target=_blank, window.open, Ctrl or middle click) opens as a tab;
//! * a move inside the page (YouTube video to video, GitHub, any pushState app) updates the
//!   tab's address, title and history, which a full page load alone would miss;
//! * sound starting or stopping sets the tab's speaker mark and keeps a playing tab awake;
//! * mail and phone links go to the app the person chose in Windows.
//!
//! WebView2 raises these on the UI thread. Nothing here waits there: the state changes run on a
//! worker (in the order the engine reported them) or on a short-lived thread, as `host` does.

use std::sync::atomic::{AtomicBool, AtomicU64};
use std::sync::{mpsc, Arc, OnceLock};
use std::time::{Duration, Instant};

use tauri::AppHandle;

use super::filter;
use super::host::{emit_state, emit_tab, layout, now, rt, save};
use super::model::{hands_to_windows, is_web_url, opens_behind, real_title, spaced};

enum Event {
    Seen { app: AppHandle, tab: String, url: String, title: String, in_page: bool },
    Sound { app: AppHandle, tab: String, on: bool },
    /// Everything, with the next message (`state_soon`).
    State { app: AppHandle },
}

/// How often what pages do by themselves is sent to Lens's own pages. The first change goes at
/// once; a title that ticks, or ten tabs loading together, share the messages after it.
pub(super) const TELL_EVERY: Duration = Duration::from_millis(250);

/// What to send with the next message: some tabs, or everything (which has them in it).
#[derive(Debug, Default, PartialEq)]
pub(super) struct News {
    pub all: bool,
    pub tabs: Vec<String>,
}

impl News {
    fn none(&self) -> bool {
        !self.all && self.tabs.is_empty()
    }

    /// Adds what one event changed.
    pub(super) fn add(&mut self, more: News) {
        self.all |= more.all;
        for t in more.tabs {
            if !self.tabs.contains(&t) {
                self.tabs.push(t);
            }
        }
    }

    fn tab(id: String) -> Self {
        News { all: false, tabs: vec![id] }
    }

    fn all() -> Self {
        News { all: true, tabs: vec![] }
    }
}

fn tell(app: &AppHandle, news: News) {
    if news.all {
        return emit_state(app);
    }
    news.tabs.iter().for_each(|t| emit_tab(app, t));
}

/// One worker for every tab, so two quick moves can never land out of order.
fn worker() -> &'static mpsc::Sender<Event> {
    static TX: OnceLock<mpsc::Sender<Event>> = OnceLock::new();
    TX.get_or_init(|| {
        let (tx, rx) = mpsc::channel::<Event>();
        let _ = std::thread::Builder::new().name("lens-browser-pages".into()).spawn(move || {
            let (mut news, mut told): (News, Option<Instant>) = (News::default(), None);
            let mut app: Option<AppHandle> = None;
            loop {
                let wait = told.map_or(Duration::ZERO, |t| TELL_EVERY.saturating_sub(t.elapsed()));
                if let Some(app) = app.as_ref().filter(|_| wait.is_zero() && !news.none()) {
                    let news = std::mem::take(&mut news);
                    crate::failsafe::guard::ffi_guard("browser.page_tell", (), || tell(app, news));
                    told = Some(Instant::now());
                    continue;
                }
                let event = if news.none() {
                    let Ok(event) = rx.recv() else { return };
                    event
                } else {
                    match rx.recv_timeout(wait) {
                        Ok(event) => event,
                        Err(mpsc::RecvTimeoutError::Timeout) => continue,
                        Err(mpsc::RecvTimeoutError::Disconnected) => return,
                    }
                };
                app = Some(event.app().clone());
                news.add(crate::failsafe::guard::ffi_guard("browser.page_event", News::default(), || apply(event)));
            }
        });
        tx
    })
}

impl Event {
    fn app(&self) -> &AppHandle {
        match self {
            Event::Seen { app, .. } | Event::Sound { app, .. } | Event::State { app } => app,
        }
    }
}

/// Notes the change, and says what of it Lens's pages should hear.
fn apply(event: Event) -> News {
    match event {
        Event::State { .. } => News::all(),
        Event::Seen { app: _, tab, url, title, in_page } => {
            if tab == super::host::GLANCE_ID {
                if is_web_url(&url) && rt().glance.as_mut().is_some_and(|g| std::mem::replace(&mut g.0, url.clone()) != url) {
                    return News::all();
                }
                return News::default();
            }
            let changed = {
                let mut r = rt();
                let (moved, named) = r.state.page_seen(&tab, &url, &title);
                let title = real_title(&url, &title).unwrap_or("");
                // A full load records its visit when it finishes (`host::after_load`); a move
                // inside the page never gets there, so it is recorded here.
                let history = if moved && in_page {
                    r.history.visit(&url, title, now());
                    true
                } else {
                    named && r.history.retitle(&url, title)
                };
                if history {
                    r.history_dirty = true;
                }
                if moved {
                    save(&r);
                }
                moved || named
            };
            if changed { News::tab(tab) } else { News::default() }
        }
        Event::Sound { app: _, tab, on } => {
            let changed = match rt().state.tab_mut(&tab) {
                Some(t) if t.audible != on => {
                    t.audible = on;
                    true
                }
                _ => false,
            };
            if changed { News::tab(tab) } else { News::default() }
        }
    }
}

/// Everything changed enough to send, but not because of something the person just did: it goes
/// with the next message.
pub fn state_soon(app: &AppHandle) {
    let _ = worker().send(Event::State { app: app.clone() });
}

/// The engine reports the page a tab shows now. `in_page`: the address changed without a new
/// document (history.pushState, a #fragment).
pub fn seen(app: &AppHandle, tab_id: &str, url: String, title: String, in_page: bool) {
    let _ = worker().send(Event::Seen { app: app.clone(), tab: tab_id.to_string(), url, title, in_page });
}

/// The engine reports that a tab started or stopped playing sound.
pub fn sound(app: &AppHandle, tab_id: &str, on: bool) {
    let _ = worker().send(Event::Sound { app: app.clone(), tab: tab_id.to_string(), on });
}

/// A mail or phone link: Windows opens it with the app the person chose there. Returns true when
/// the link is one of those (even if this one was dropped for coming too soon after the last).
pub fn hand_off(url: &str) -> bool {
    if !hands_to_windows(url) {
        return false;
    }
    // A page can't open the mail app over and over.
    static LAST: AtomicU64 = AtomicU64::new(0);
    if spaced(&LAST, now(), 2_000) {
        let url = url.to_string();
        crate::failsafe::thread::spawn(move || {
            let _ = crate::win_windows::launch_path(&url);
        });
    }
    true
}

/// A page in tab `opener` asked for a new window. Lens opens it as a tab next to that tab; the
/// engine's own window is always refused by the caller. Same address rules as a navigation:
/// web pages only. An ad network's own address opens only from a click or key press.
pub fn new_window(app: &AppHandle, opener: &str, url: &str, user_initiated: bool) {
    if hand_off(url) || !is_web_url(url) {
        return;
    }
    // Windows a page opens by itself come one at a time.
    static LAST_UNASKED: AtomicU64 = AtomicU64::new(0);
    if !user_initiated && !spaced(&LAST_UNASKED, now(), 1_000) {
        return;
    }
    let (ctrl, shift) = keys_held();
    let (app, opener, url) = (app.clone(), opener.to_string(), url.to_string());
    crate::failsafe::thread::spawn(move || {
        let opened = {
            let mut r = rt();
            let refused = filter::is_pop_under(&url) || (!user_initiated && filter::is_blocked(&url, &r.extra_block));
            if refused && r.state.settings.block_trackers {
                return;
            }
            let active = r.state.active_tab.clone();
            let beside = active.as_deref().map(|a| r.state.split_mates(a)).unwrap_or_default();
            let on_screen = active.as_deref() == Some(opener.as_str()) || beside.contains(&opener);
            let behind = opens_behind(ctrl, shift, user_initiated, on_screen);
            r.state.open_from_page(&url, &opener, behind, now()).is_ok()
        };
        if opened {
            let _ = layout(&app);
            save(&rt());
            emit_state(&app);
        }
    });
}

/// (Ctrl, Shift) as they are held right now.
pub(crate) fn keys_held() -> (bool, bool) {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Input::KeyboardAndMouse::GetAsyncKeyState;
        let held = |k: i32| (unsafe { GetAsyncKeyState(k) } as u16 & 0x8000) != 0;
        (held(0x11), held(0x10))
    }
    #[cfg(not(windows))]
    {
        (false, false)
    }
}

/// Installs the watchers on a tab's webview. `by_person` is set on every new-window request, just
/// before the builder's `on_new_window` runs: whether a click or key press led to it.
/// WebView2's `COREWEBVIEW2_PROCESS_FAILED_KIND`: true when the tab's page itself is gone, the
/// browser process (0) or the page's renderer (1) exited. Unresponsive (2), a frame's renderer
/// (3) and the GPU or helper processes (4 and up) are left to the engine, which recovers them.
pub fn page_gone(kind: i32) -> bool {
    kind == 0 || kind == 1
}

pub fn attach(app: &AppHandle, view: &tauri::Webview, tab_id: String, by_person: Arc<AtomicBool>) {
    #[cfg(windows)]
    win::attach(app, view, tab_id, by_person);
    #[cfg(not(windows))]
    let _ = (app, view, tab_id, by_person);
}

#[cfg(windows)]
mod win {
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::Arc;
    use tauri::{AppHandle, Webview};
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2, ICoreWebView2_8, COREWEBVIEW2_PROCESS_FAILED_KIND};
    use webview2_com::{IsDocumentPlayingAudioChangedEventHandler, NewWindowRequestedEventHandler, ProcessFailedEventHandler, SourceChangedEventHandler};
    use webview2_com::Microsoft::Web::WebView2::Win32::{COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED, COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE};
    // `page_gone` reads the kinds as numbers: they must be the engine's.
    const _: () = assert!(COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED.0 == 0 && COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED.0 == 1 && COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_UNRESPONSIVE.0 == 2);
    use windows_core::Interface;

    /// (address, title) of the page as WebView2 itself reports them.
    fn read(core: &ICoreWebView2) -> Option<(String, String)> {
        let mut source = windows_core::PWSTR::null();
        unsafe { core.Source(&mut source) }.ok()?;
        let url = webview2_com::take_pwstr(source);
        let mut title = windows_core::PWSTR::null();
        unsafe { core.DocumentTitle(&mut title) }.ok()?;
        Some((url, webview2_com::take_pwstr(title)))
    }

    fn playing(core: &ICoreWebView2) -> Option<bool> {
        let core8 = core.cast::<ICoreWebView2_8>().ok()?;
        let mut on: windows_core::BOOL = false.into();
        unsafe { core8.IsDocumentPlayingAudio(&mut on) }.ok()?;
        Some(on.as_bool())
    }

    pub fn attach(app: &AppHandle, view: &Webview, tab_id: String, by_person: Arc<AtomicBool>) {
        let app = app.clone();
        let _ = view.with_webview(move |pv| {
            let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };

            // The address changed: a new document, or a move inside the page.
            let (app_src, tab_src) = (app.clone(), tab_id.clone());
            let handler = SourceChangedEventHandler::create(Box::new(move |sender, args| {
                crate::failsafe::guard::ffi_guard("browser.source_changed", Ok(()), || {
                    // Unknown counts as a new document: its visit is recorded when it has loaded.
                    let mut new_document: windows_core::BOOL = true.into();
                    if let Some(args) = args.as_ref() {
                        let _ = unsafe { args.IsNewDocument(&mut new_document) };
                    }
                    if let Some((url, title)) = sender.as_ref().and_then(read) {
                        super::seen(&app_src, &tab_src, url, title, !new_document.as_bool());
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_SourceChanged(&handler, &mut token) };

            // Sound started or stopped (an event, so nothing polls the page).
            if let Ok(core8) = core.cast::<ICoreWebView2_8>() {
                let (app_snd, tab_snd) = (app.clone(), tab_id.clone());
                let handler = IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |sender, _args| {
                    crate::failsafe::guard::ffi_guard("browser.audio_changed", Ok(()), || {
                        if let Some(on) = sender.as_ref().and_then(playing) {
                            super::sound(&app_snd, &tab_snd, on);
                        }
                        Ok(())
                    })
                }));
                let mut token = 0i64;
                let _ = unsafe { core8.add_IsDocumentPlayingAudioChanged(&handler, &mut token) };
            }

            // A new window is asked for. Tauri's own handler (registered first, when the webview
            // was built) decides what happens and runs `on_new_window` right after this event;
            // this one only notes whether the person asked for the window.
            let handler = NewWindowRequestedEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.new_window", Ok(()), || {
                    let mut asked: windows_core::BOOL = true.into();
                    if let Some(args) = args.as_ref() {
                        let _ = unsafe { args.IsUserInitiated(&mut asked) };
                    }
                    by_person.store(asked.as_bool(), Ordering::Relaxed);
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_NewWindowRequested(&handler, &mut token) };

            // The page's renderer or the browser process ended: say so at once (host::engine_failed).
            // A frame's own renderer, the GPU and helper processes come back by themselves.
            let (app_fail, tab_fail) = (app.clone(), tab_id.clone());
            let handler = ProcessFailedEventHandler::create(Box::new(move |_sender, args| {
                crate::failsafe::guard::ffi_guard("browser.process_failed", Ok(()), || {
                    let mut kind = COREWEBVIEW2_PROCESS_FAILED_KIND::default();
                    if let Some(args) = args.as_ref() {
                        let _ = unsafe { args.ProcessFailedKind(&mut kind) };
                    }
                    if super::page_gone(kind.0) {
                        crate::browser::host::engine_failed(&app_fail, &tab_fail, kind.0 == 0);
                    }
                    Ok(())
                })
            }));
            let mut token = 0i64;
            let _ = unsafe { core.add_ProcessFailed(&handler, &mut token) };
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_pages_do_shares_one_message() {
        let mut news = News::default();
        assert!(news.none());
        for t in ["a", "b", "a"] {
            news.add(News::tab(t.into()));
        }
        assert_eq!(news, News { all: false, tabs: vec!["a".into(), "b".into()] }, "a title that ticked twice is sent once");
        news.add(News::all());
        assert!(news.all, "everything has the tabs in it");
        news.add(News::default());
        assert!(!news.none());
    }
}
