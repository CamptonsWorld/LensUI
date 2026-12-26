//! The live side of Lens Browser: one frame window ("browser") whose Lens webview
//! ("browser-ui") draws the sidebar, top bar and panels, plus one WebView2 child webview per
//! live tab, positioned over the content area the UI reports.
//!
//! Locking rule: the runtime mutex is never held while calling a webview API that waits for the
//! main thread (creating, moving, evaluating, closing), because page-load and download callbacks
//! run on the main thread and take the same lock.

use crate::app::page_share::LensArgs;
use std::collections::HashMap;
use std::sync::{mpsc, Mutex, MutexGuard, OnceLock};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::webview::{DownloadEvent, PageLoadEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Webview, WebviewBuilder, WebviewUrl, Window, WindowEvent};

use super::filter;
use super::model::{clip, BrowserState, History, Tab, TabLife};
use super::store;

pub const FRAME_LABEL: &str = "browser";
pub const UI_LABEL: &str = "browser-ui";
/// Said when something would open a page in a locked space.
const LOCKED_SPACE: &str = "This space is locked. Unlock it first.";
/// The Glance preview borrows a tab id for its webview and its per-tab notes.
pub(super) const GLANCE_ID: &str = "glance";
pub const EVT_STATE: &str = "lens://browser/state";
/// One tab changed (its title, address or sound) and nothing else did: [`TabChange`].
pub const EVT_TAB: &str = "lens://browser/tab";
/// The window opened or closed: all the Dock wants to know (`src/dock/browserPin.ts`).
pub const EVT_OPEN: &str = "lens://browser/open";
pub const EVT_DOWNLOADS: &str = "lens://browser/downloads";
pub const PAGE_AGENT: &str = include_str!("page_agent.js");
/// The pure Magic snip logic the page agent draws from (gesture, what an area is, its actions).
pub const MAGIC_SNIP_LOGIC: &str = include_str!("magic_snip.js");
const CURSOR_SLOT: &str = "[] /*__LENS_MAGIC_CURSORS__*/";
/// Which right-click menu rows fit what was clicked (docs/plans/context-menu.md).
pub const PAGE_MENU_LOGIC: &str = include_str!("page_menu.js");
/// Find in page: the matcher the page agent paints from (docs/plans/find-and-share.md).
pub const PAGE_FIND_LOGIC: &str = include_str!("page_find.js");
/// The Lens mark at the head of the menu's Lens section: the hero master art, as vector (DESIGN.md P11).
const LENS_MARK_SVG: &str = include_str!("../../../docs/brand/lens-logo.svg");
const MARK_SLOT: &str = "\"\" /*__LENS_MARK__*/";
/// Where the page agent gets the key that language learning's settings, replies and actions must
/// carry (learn.rs `page_key`), so a page can't send them to itself.
const LEARN_KEY_SLOT: &str = "\"\" /*__LENS_LEARN_KEY__*/";

/// The Lens mark as a data URL the page menu can draw (`<img src>`), base64 so no character in the
/// art can end the string.
pub fn lens_mark_url() -> String {
    format!("data:image/svg+xml;base64,{}", crate::win_cursors::base64(LENS_MARK_SVG.as_bytes()))
}

/// CSS `cursor` values for the Magic pointer, one per animation frame: the same pixels Windows
/// shows for Magic Mouse (`cursor_art`), at 1x and 2x so it stays crisp on high-DPI screens.
pub fn magic_cursor_css(frames: usize) -> Vec<String> {
    use crate::magic_waves::cursor_art;
    let png = |size: u32, phase: f32| {
        let f = cursor_art::render(size, phase, true, false);
        let url = format!("data:image/png;base64,{}", crate::win_cursors::base64(&crate::win_cursors::encode_png(f.size, f.size, &f.rgba)));
        (url, f.hot_x, f.hot_y)
    };
    let n = frames.clamp(1, cursor_art::FRAMES);
    (0..n)
        .map(|i| {
            let phase = i as f32 / n as f32;
            let (one, hx, hy) = png(32, phase);
            let (two, _, _) = png(64, phase);
            format!("-webkit-image-set(url(\"{one}\") 1x, url(\"{two}\") 2x) {hx} {hy}, crosshair")
        })
        .collect()
}

/// The site buttons on YouTube, X and Reddit (site_actions.js). They draw from the marks' pure
/// logic and queue their clicks through the page agent's one-time port.
pub const SITE_ACTIONS: &str = include_str!("site_actions.js");

/// Language learning (docs/plans/language-learning.md): the pure logic and the page part, which
/// takes the agent's learn port. The starter word list doesn't ride on every page: the words of
/// the language being learnt arrive with the settings when learning is on (learn.rs `page_words`).
pub const LEARN_LOGIC: &str = include_str!("learn_logic.js");
pub const LEARN_PAGE: &str = include_str!("learn_page.js");

/// The script injected into every tab: the Magic snip and right-click menu logic, the page agent with the Magic
/// pointer frames filled in, then the shared marks logic and the site buttons. One script, so the
/// site buttons take the page agent's port before any page script can run. Built once.
pub fn page_agent_script() -> &'static str {
    static S: OnceLock<String> = OnceLock::new();
    S.get_or_init(|| {
        let cursors = serde_json::to_string(&magic_cursor_css(4)).unwrap_or_else(|_| "[]".into());
        let mark = serde_json::to_string(&lens_mark_url()).unwrap_or_else(|_| "\"\"".into());
        let learn_key = serde_json::to_string(super::learn::page_key()).unwrap_or_else(|_| "\"\"".into());
        let agent = PAGE_AGENT.replacen(CURSOR_SLOT, &cursors, 1).replacen(MARK_SLOT, &mark, 1).replacen(LEARN_KEY_SLOT, &learn_key, 1);
        // A Windows checkout may carry CRLF in the .js files: send LF only, the same bytes as CI's.
        format!("{MAGIC_SNIP_LOGIC}\n{PAGE_MENU_LOGIC}\n{PAGE_FIND_LOGIC}\n{agent}\n{MARKS_LOGIC}\n{SITE_ACTIONS}\n{LEARN_LOGIC}\n{LEARN_PAGE}").replace('\r', "")
    })
}
/// In-page Lens marks: the same scripts the browser extension uses, with Lens Browser's host
/// settings in front (placements on by default here: X, YouTube, GitHub, media, code).
pub const MARKS_LOGIC: &str = include_str!("../../../extensions/browser/src/content/marksLogic.js");
pub const MARKS_SCRIPT: &str = include_str!("../../../extensions/browser/src/content/marks.js");

pub fn marks_bootstrap() -> String {
    format!(
        "window.__LENS_MARKS_HOST = {{ settings: {{ on: true, adapters: [\"x\", \"youtube\", \"github\", \"reddit\", \"hn\", \"media\", \"images\", \"models\", \"code\", \"files\"] }}, key: {:?} }};\n{MARKS_LOGIC}\n{MARKS_SCRIPT}",
        super::learn::page_key()
    )
}

/// Autocorrect for web pages (docs/plans/qa-languages-autocorrect.md §3), built from
/// src/autocorrect/ by tools/autocorrect/build-page.mjs.
pub const AUTOCORRECT_PAGE: &str = include_str!("autocorrect_page.js");

/// The autocorrect script with the person's typing settings in front, or None when it is off
/// for web pages. `typing` is config.typing (null until Settings › Typing is touched: on).
pub fn autocorrect_bootstrap(typing: &Value) -> Option<String> {
    let flag = |k: &str| typing.get(k).and_then(Value::as_bool).unwrap_or(true);
    if !flag("on") || !flag("browser") {
        return None;
    }
    let settings = if typing.is_object() { typing.to_string() } else { "null".into() };
    Some(format!("window.__LENS_TYPING = {settings};\n{AUTOCORRECT_PAGE}"))
}

#[derive(Debug, Clone, Copy, Serialize, serde::Deserialize, PartialEq)]
pub struct Viewport {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, serde::Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Download {
    pub id: u64,
    pub url: String,
    pub path: Option<String>,
    pub state: String,
    pub started_ms: u64,
    /// 0.0–1.0 while Lens knows how far along it is (video saves through yt-dlp).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub progress: Option<f64>,
    /// Why it failed, when the tool said.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// The tab whose page is fetching it. The engine stops a download when that page closes, so
    /// Lens keeps the page until it is done (`Runtime::finishing`). None for Lens's own saves.
    #[serde(skip)]
    pub tab: Option<String>,
}

pub struct Runtime {
    pub state: BrowserState,
    pub history: History,
    pub history_dirty: bool,
    pub views: HashMap<String, Webview>,
    pub window: Option<Window>,
    pub viewport: Viewport,
    pub overlay: bool,
    pub downloads: Vec<Download>,
    pub extra_block: Vec<String>,
    /// The Glance preview (a link opened over the page), if one is showing.
    pub glance: Option<(String, Webview)>,
    /// The folder of cookies and sign-ins the last preview used.
    pub glance_profile: String,
    /// Locked spaces unlocked for this session.
    pub unlocked: std::collections::HashSet<String>,
    /// The tabs placed in the content area by the last layout (to spot a tab switch).
    pub placed: Vec<String>,
    /// The tab whose video is in the mini player because Lens popped it out (auto_pip).
    pub pip_tab: Option<String>,
    /// The tab whose page is in its own full screen (a video's full-screen button), and whether
    /// the window was already full screen before (`page_fullscreen`).
    pub full_tab: Option<String>,
    pub full_was_fullscreen: bool,
    /// Tabs on screen whose page has gone (`engine_failed`). The frame shows its crashed-tab page
    /// for them, and nothing opens them again until the person does (`revive`) or leaves the tab.
    pub crashed: std::collections::HashSet<String>,
    /// Pages of tabs that closed while they were still downloading: hidden, and closed once done.
    pub finishing: HashMap<String, Webview>,
    /// The window was closed with downloads running: it is hidden, and closes once they are done.
    pub closing: bool,
    next_nonce: u64,
    next_download: u64,
}

static RT: OnceLock<Mutex<Runtime>> = OnceLock::new();

pub fn rt() -> MutexGuard<'static, Runtime> {
    RT.get_or_init(|| {
        let mut state = store::load_state_from(&store::state_path());
        // A new space never gets the folder (cookies, sign-ins) an earlier one left behind.
        state.next_id = state.next_id.max(super::profiles::first_free_id(&super::profiles::root()));
        super::permissions::publish(&state.site_permissions);
        super::blocklist::publish(state.settings.block_trackers, &state.settings.blocking_allow);
        super::prefs::publish(&state.settings.prefs);
        Mutex::new(Runtime {
            state,
            history: store::load_history_from(&store::history_path()),
            history_dirty: false,
            views: HashMap::new(),
            window: None,
            viewport: Viewport { x: 264.0, y: 52.0, w: 900.0, h: 700.0 },
            overlay: false,
            downloads: store::load_downloads_from(&store::downloads_path()),
            extra_block: vec![],
            glance: None,
            glance_profile: String::new(),
            unlocked: Default::default(),
            placed: vec![],
            pip_tab: None,
            full_tab: None,
            full_was_fullscreen: false,
            crashed: Default::default(),
            finishing: HashMap::new(),
            closing: false,
            next_nonce: 1,
            // Ids keep counting past the downloads restored from disk.
            next_download: store::load_downloads_from(&store::downloads_path()).iter().map(|d| d.id).max().unwrap_or(0) + 1,
        })
    })
    .lock()
    .unwrap_or_else(|e| e.into_inner())
}

pub fn now() -> u64 {
    crate::clip::service::now_ms()
}

/// What the browser UI renders.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserView {
    pub state: BrowserState,
    pub bookmarked: bool,
    pub live: Vec<String>,
    pub downloads: Vec<Download>,
    /// Locked spaces unlocked for this session.
    pub unlocked: Vec<String>,
    /// URL of the Glance preview, when one is open.
    pub glance: Option<String>,
    /// The tab playing in the mini player, if Lens popped one out.
    pub pip: Option<String>,
    /// Tabs on screen whose page has gone and waits for Reload.
    pub crashed: Vec<String>,
    /// The Lens Browser window is open (its Dock pin shows the running mark; DESIGN.md §3.8).
    pub open: bool,
}

/// Archived tabs stay out of what the pages get, except those a folder keeps: History asks for its
/// own list (`browser_archived`), and a year of them made every message heavier.
pub fn view_of(r: &Runtime) -> BrowserView {
    let active_url = r.state.active_tab.as_deref().and_then(|t| r.state.tab(t)).map(|t| t.url.clone()).unwrap_or_default();
    BrowserView {
        bookmarked: r.state.is_bookmarked(&active_url),
        live: r.views.keys().cloned().collect(),
        downloads: r.downloads.clone(),
        unlocked: r.unlocked.iter().cloned().collect(),
        glance: r.glance.as_ref().map(|(u, _)| u.clone()),
        pip: r.pip_tab.clone(),
        crashed: r.crashed.iter().cloned().collect(),
        open: r.window.is_some(),
        state: for_pages(&r.state),
    }
}

fn for_pages(state: &BrowserState) -> BrowserState {
    let mut state = state.clone();
    state.tabs.retain(|t| t.archived_ms.is_none() || t.folder_id.is_some());
    state
}

/// Held from reading the state until it is sent, so an older copy never arrives after a newer one.
/// Taken before the runtime lock. Sending doesn't wait for the pages.
static SENDING: Mutex<()> = Mutex::new(());

/// Sends the pages everything: something the person did, or a change to more than one tab. What a
/// page does by itself goes through [`super::page_events`], which sends less and less often.
pub fn emit_state(app: &AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static OPEN: AtomicBool = AtomicBool::new(false);
    let _turn = SENDING.lock().unwrap_or_else(|e| e.into_inner());
    let v = {
        let mut r = rt();
        r.state.settle();
        view_of(&r)
    };
    let open = v.open;
    let _ = app.emit(EVT_STATE, v);
    if OPEN.swap(open, Ordering::SeqCst) != open {
        let _ = app.emit(EVT_OPEN, open);
    }
}

/// What a page changed in its own tab.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TabChange {
    pub tab: super::model::Tab,
    /// Whether its address is bookmarked, for the tab in front.
    pub bookmarked: Option<bool>,
}

fn change_of(state: &BrowserState, tab: &str) -> Option<TabChange> {
    let t = state.tab(tab)?;
    let front = state.active_tab.as_deref() == Some(tab);
    Some(TabChange { bookmarked: front.then(|| state.is_bookmarked(&t.url)), tab: t.clone() })
}

/// Sends the pages one tab. A title that ticks used to send every tab, bookmark and setting.
pub fn emit_tab(app: &AppHandle, tab: &str) {
    let _turn = SENDING.lock().unwrap_or_else(|e| e.into_inner());
    let Some(change) = change_of(&rt().state, tab) else { return };
    let _ = app.emit(EVT_TAB, change);
}

/// Saves `state.json` soon, off the caller's thread (docs/audit/browser.md, Found 15).
///
/// Callers hold the runtime lock, and some run on the engine's UI thread (downloads, navigation).
/// Pretty-printing and writing the whole state there made every page event wait on the disk.
/// Now the caller only copies the state; one writer thread waits [`SAVE_SETTLE`] for more changes
/// and writes the newest copy once. [`flush_state`] writes at once (window closed, Quit).
pub fn save(r: &Runtime) {
    #[cfg(test)]
    {
        let _ = store::save_state_to(&store::state_path(), &r.state);
    }
    #[cfg(not(test))]
    {
        let w = writer();
        *w.0.lock().unwrap_or_else(|e| e.into_inner()) = Some(r.state.clone());
        w.1.notify_one();
    }
}

/// How long the writer waits for more changes before it writes (a burst of moves inside a page,
/// a tab dragged through a list) — short enough that a crash loses almost nothing.
pub const SAVE_SETTLE: Duration = Duration::from_millis(250);

type Pending = (Mutex<Option<BrowserState>>, std::sync::Condvar);

#[cfg_attr(test, allow(dead_code))]
fn writer() -> &'static Pending {
    static W: OnceLock<Pending> = OnceLock::new();
    static STARTED: OnceLock<()> = OnceLock::new();
    let w = W.get_or_init(|| (Mutex::new(None), std::sync::Condvar::new()));
    if STARTED.set(()).is_ok() {
        let _ = std::thread::Builder::new().name("lens-browser-save".into()).spawn(move || loop {
            {
                let mut g = w.0.lock().unwrap_or_else(|e| e.into_inner());
                while g.is_none() {
                    g = w.1.wait(g).unwrap_or_else(|e| e.into_inner());
                }
            }
            std::thread::sleep(SAVE_SETTLE);
            write_pending();
        });
    }
    w
}

/// Writes the newest unsaved state, if any. One writer at a time.
fn write_pending() {
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let next = writer().0.lock().unwrap_or_else(|e| e.into_inner()).take();
    if let Some(state) = next {
        let _ = store::save_state_to(&store::state_path(), &state);
    }
}

/// Writes any state still waiting, now. The frame closing and Quit call it.
pub fn flush_state() {
    #[cfg(not(test))]
    write_pending();
}

/// Adds a download Lens itself runs (a saved transcript, a video through yt-dlp) to the list.
/// `path` = Some(..) for a file already written (listed as done); None while it is running.
pub fn download_add(app: &AppHandle, url: &str, path: Option<String>) -> u64 {
    let mut r = rt();
    let id = r.next_download;
    r.next_download += 1;
    let state = if path.is_some() { "done" } else { "downloading" };
    r.downloads.insert(0, Download { id, url: url.to_string(), path, state: state.into(), started_ms: now(), progress: None, error: None, tab: None });
    r.downloads.truncate(50);
    save_downloads(&r);
    let list = r.downloads.clone();
    drop(r);
    let _ = app.emit(EVT_DOWNLOADS, list);
    id
}

/// True while this tab's page is downloading a file.
pub fn is_downloading(downloads: &[Download], tab_id: &str) -> bool {
    downloads.iter().any(|d| d.state == "downloading" && d.tab.as_deref() == Some(tab_id))
}

/// Pages that ended took their downloads with them: the list says so instead of "Downloading" for
/// good. Returns whether anything changed.
fn downloads_ended(downloads: &mut [Download], gone: impl Fn(&str) -> bool) -> bool {
    let mut any = false;
    for d in downloads.iter_mut().filter(|d| d.state == "downloading" && d.tab.as_deref().is_some_and(&gone)) {
        d.state = "failed".into();
        any = true;
    }
    any
}

/// Sends a page that is kept for its download to `url`, unless it is there already. The download
/// goes on whatever page is showing.
fn go_to(view: &Webview, url: &str) {
    if let Ok(to) = url.parse::<tauri::Url>() {
        if view.url().ok().as_ref() != Some(&to) {
            let _ = view.navigate(to);
        }
    }
}

/// Stops what a page is playing. It goes on downloading out of sight, never out loud.
fn hush(view: &Webview) {
    let _ = view.eval("document.querySelectorAll('video,audio').forEach((m) => m.pause())");
}

/// A download ended: closes the pages, and the window, that were only waiting for it.
fn after_download() {
    crate::failsafe::thread::spawn(move || {
        let (done, window) = {
            let mut r = rt();
            let r = &mut *r;
            let done: Vec<String> = r.finishing.keys().filter(|id| !is_downloading(&r.downloads, id)).cloned().collect();
            let views: Vec<Webview> = done.iter().filter_map(|id| r.finishing.remove(id)).collect();
            let busy = r.downloads.iter().any(|d| d.state == "downloading" && d.tab.is_some());
            (views, r.window.clone().filter(|_| r.closing && !busy))
        };
        for view in done {
            let _ = view.close();
        }
        if let Some(w) = window.filter(|_| rt().closing) {
            let _ = w.destroy();
        }
    });
}

/// The person closed the window. With pages still downloading it hides instead, everything else in
/// it closes, and it goes for good once they are done. Returns whether it stays for them.
fn stays_for_downloads(app: &AppHandle) -> bool {
    let (n, window) = {
        let mut r = rt();
        let n = r.downloads.iter().filter(|d| d.state == "downloading" && d.tab.as_ref().is_some_and(|t| r.views.contains_key(t) || r.finishing.contains_key(t) || (t == GLANCE_ID && r.glance.is_some()))).count();
        if n == 0 {
            return false;
        }
        r.closing = true;
        (n, r.window.clone())
    };
    if let Some(w) = window {
        let _ = w.hide();
    }
    let app = app.clone();
    crate::failsafe::thread::spawn(move || {
        close_glance();
        let (rest, kept) = {
            let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
            let mut r = rt();
            let r = &mut *r;
            r.pip_tab = None;
            let rest: Vec<String> = r.views.keys().filter(|id| !is_downloading(&r.downloads, id)).cloned().collect();
            for id in &rest {
                r.state.mark_sleeping(id, None);
            }
            let rest: Vec<(String, Webview)> = rest.into_iter().filter_map(|id| r.views.remove(&id).map(|v| (id, v))).collect();
            (rest, r.views.values().cloned().collect::<Vec<_>>())
        };
        for (id, view) in rest {
            let _ = view.close();
            forget_tab(&id);
        }
        kept.iter().for_each(hush);
        save(&rt());
        flush_state();
        emit_state(&app);
        let files = if n == 1 { "a download".to_string() } else { format!("{n} downloads") };
        crate::failsafe::notify_once("browser-downloads", "info", &format!("Lens Browser is finishing {files}, then it closes. Open it to see how far it is."));
        let _ = app.emit(crate::commands::failsafe::NOTICE_EVENT, ());
        // One may have ended while the window was on its way out.
        after_download();
    });
    true
}

/// Changes one download in the list and tells the UI.
pub fn download_update(app: &AppHandle, id: u64, f: impl FnOnce(&mut Download)) {
    let mut r = rt();
    let Some(d) = r.downloads.iter_mut().find(|d| d.id == id) else { return };
    f(d);
    // Progress ticks aren't worth a disk write; state changes are.
    if r.downloads.iter().find(|d| d.id == id).is_some_and(|d| d.state != "downloading") {
        save_downloads(&r);
    }
    let list = r.downloads.clone();
    drop(r);
    let _ = app.emit(EVT_DOWNLOADS, list);
}

/// Writes the downloads list so it is still there after a restart.
pub fn save_downloads(r: &Runtime) {
    let _ = store::save_downloads_to(&store::downloads_path(), &r.downloads);
}

// ---------------------------------------------------------------------------------------------
// Frame window

/// Opens (or focuses) the Lens Browser window.
pub fn open_frame(app: &AppHandle) -> Result<Window, String> {
    let up = {
        let mut r = rt();
        r.closing = false; // it was only waiting for downloads; the person wants it back
        r.window.clone()
    };
    if let Some(w) = up {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return Ok(w);
    }
    // The colour the page last painted (or the browser's Light/Dark), for everything drawn before
    // the page's first frame: WebView2 and the window are white until then (browser/boot_paint.rs).
    let paint = first_paint();
    let window = tauri::window::WindowBuilder::new(app, FRAME_LABEL)
        .title("Lens Browser")
        .inner_size(1280.0, 820.0)
        .min_inner_size(720.0, 480.0)
        .background_color(super::boot_paint::color(&paint))
        // Hidden until its UI is inside and the frame is set: shown at once, Windows draws an
        // empty framed window (Lens icon, nothing in it) that stayed for good when the UI failed.
        .visible(false)
        .build()
        .map_err(|e| e.to_string())?;
    let scale = window.scale_factor().unwrap_or(1.0);
    let size = window.inner_size().map_err(|e| e.to_string())?.to_logical::<f64>(scale);
    // Tauri's own file-drop handler swallows HTML drag and drop on Windows (WebView2), so tabs could
    // not be dragged into folders, reordered or split. The frame uses the web's drag events instead.
    // The frame UI shares Lens's WebView2 environment (default data folder), so it must use the
    // same browser arguments as Lens's own windows: WebView2 refuses a second environment on one
    // folder with different arguments (0x8007139F). Test builds add a DevTools port there, and
    // Lens's pages share renderers (app/page_share.rs).
    let url = format!("index.html?surface=browser{}", super::boot_paint::query(&paint));
    let ui = WebviewBuilder::new(UI_LABEL, WebviewUrl::App(url.into()))
        .background_color(super::boot_paint::color(&paint))
        .auto_resize()
        .disable_drag_drop_handler()
        .lens_args();
    if let Err(e) = window.add_child(ui, LogicalPosition::new(0.0, 0.0), LogicalSize::new(size.width, size.height)) {
        eprintln!("[Lens UI] browser: the window's page didn't start: {e}");
        let _ = window.destroy();
        return Err(e.to_string());
    }
    // The frame (Make it yours › Window): Lens's own buttons in the top row by default. Turned
    // off after the UI webview exists, because Tauri only adds the resize borders of a frameless
    // window when its decorations change (or with a window-content webview, which this isn't).
    let unified = rt().state.settings.appearance.frame != "windows";
    apply_frame(&window, unified);
    // Lens Browser is an app window to the person: a maximised or full-screen browser hides an
    // "overlap" Dock and Top Bar like any other app (app/watcher.rs skips Lens's own windows).
    // Hidden into the orb it is not visible, so it stops covering until it comes back.
    let frame_hwnd = frame_hwnd(&window);
    crate::app::watcher::set_own_app_window(frame_hwnd, true);
    place_fresh_frame(app, &window);
    let _ = window.show();
    let _ = window.set_focus();
    let app2 = app.clone();
    window.on_window_event(move |e| match e {
        WindowEvent::CloseRequested { api, .. } if !crate::commands::power::quitting() => {
            if stays_for_downloads(&app2) {
                api.prevent_close();
            }
        }
        WindowEvent::Destroyed => {
            crate::app::watcher::set_own_app_window(frame_hwnd, false);
            on_frame_closed(&app2);
        }
        _ => {}
    });
    rt().window = Some(window.clone());
    // Tell the Dock (Lens Browser's pin) the window is open, also when it opened by itself.
    emit_state(app);
    Ok(window)
}

/// What the window is painted with until its page draws: what the page last reported, else the
/// browser's own Light or Dark ("auto" follows Windows apps' light or dark).
fn first_paint() -> super::boot_paint::Paint {
    if let Some(p) = super::boot_paint::remembered() {
        return p;
    }
    let scheme = rt().state.settings.appearance.scheme.clone();
    let apps_light = scheme == "auto" && crate::commands::theme::get_windows_theme().apps_use_light_theme;
    super::boot_paint::fallback(&scheme, apps_light)
}

/// A new Lens Browser window opens on the display it was opened from, filling the space the Top
/// Bar and Dock leave (up to 1600 x 1000), centred (app/open_place.rs). Windows' own default spot
/// was the top-left corner, under the Top Bar (0.7.3 clean-PC check). Placed after the frame is
/// set, so the size is the size on screen.
fn place_fresh_frame(app: &AppHandle, window: &Window) {
    let pref = crate::app::watcher::lens_monitor_pref(app);
    let Some(mon) = crate::app::invoker::invoking_monitor(app, &pref) else { return };
    let (area, scale) = crate::app::open_place::free_area_on(&mon);
    let max = ((1600.0 * scale).round() as i32, (1000.0 * scale).round() as i32);
    let (x, y, w, h) = crate::app::open_place::browser_rect(area, (24.0 * scale).round() as i32, max);
    // Onto the display first (Windows rescales a window crossing to other scaling), then sized.
    let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
    let _ = window.set_size(tauri::PhysicalSize::new(w as u32, h as u32));
    let _ = window.set_position(tauri::PhysicalPosition::new(x, y));
}

#[cfg(windows)]
fn frame_hwnd(window: &Window) -> isize {
    window.hwnd().map(|h| h.0 as isize).unwrap_or(0)
}
#[cfg(not(windows))]
fn frame_hwnd(_window: &Window) -> isize {
    0
}

/// Shows or hides the Windows title bar. Without it, the UI draws the traffic lights and the top
/// row is the drag area (data-tauri-drag-region): moving, Aero Snap, double-click to maximise and
/// Windows 11's rounded corners and shadow all stay, since the window keeps its resize frame.
pub fn apply_frame(window: &Window, unified: bool) {
    if window.is_decorated().ok() == Some(!unified) {
        return;
    }
    crate::app::frame_guard::set_framed(window, !unified);
    raise_resize_borders(window);
}

/// Tauri resizes a frameless window through a thin child window along its edges. Tab webviews
/// are created later and would sit above it, so a page touching the right or bottom edge would
/// swallow the resize cursor: lift the borders back on top after each new webview.
#[cfg(windows)]
pub fn raise_resize_borders(window: &Window) {
    use windows::core::w;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, SetWindowPos, HWND_TOP, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE};
    let Ok(raw) = window.hwnd() else { return };
    let parent = HWND(raw.0 as _);
    // SAFETY: plain Win32 calls on a window this process owns; a missing child is an Err.
    unsafe {
        if let Ok(borders) = FindWindowExW(parent, HWND::default(), w!("TAURI_DRAG_RESIZE_BORDERS"), w!("TAURI_DRAG_RESIZE_WINDOW")) {
            let _ = SetWindowPos(borders, HWND_TOP, 0, 0, 0, 0, SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE);
        }
    }
}
#[cfg(not(windows))]
pub fn raise_resize_borders(_window: &Window) {}

/// The frame window is gone, and every webview in it. Forgets all that pointed into it, so the
/// next window starts clean: an open Glance used to stay "open" and hid every page of the new
/// window. Returns the ids whose per-tab notes (titles, https tries, blocked counts) must go.
fn forget_window(r: &mut Runtime) -> Vec<String> {
    r.window = None;
    let mut closed: Vec<String> = r.views.drain().map(|(id, _)| id).collect();
    if r.glance.take().is_some() {
        closed.push(GLANCE_ID.into());
    }
    r.placed.clear();
    r.pip_tab = None;
    r.crashed.clear();
    r.finishing.clear();
    r.closing = false;
    downloads_ended(&mut r.downloads, |_| true);
    for t in r.state.tabs.iter_mut() {
        t.life = TabLife::Sleeping;
        // A page that is closed plays nothing.
        t.audible = false;
    }
    closed
}

fn on_frame_closed(app: &AppHandle) {
    let mut r = rt();
    let closed = forget_window(&mut r);
    save(&r);
    save_downloads(&r);
    drop(r);
    flush_state();
    let mut r = rt();
    let _ = store::save_history_to(&store::history_path(), &r.history);
    r.history_dirty = false;
    drop(r);
    for id in &closed {
        forget_tab(id);
    }
    emit_state(app);
}

// ---------------------------------------------------------------------------------------------
// Tab webviews

/// A tab's webview is gone (closed, asleep, crashed out of sight, or its window closed): drops
/// what Lens kept about that page (frozen state, unread count, https tries, blocked counts).
fn forget_tab(tab_id: &str) {
    super::freeze::gone(tab_id);
    super::titles::gone(tab_id);
    super::secure::gone(tab_id);
    super::blocklist::tab_gone(tab_id);
}

/// Keeps the webview just made for a tab, unless the tab was closed while it was being made
/// (creating one takes tens to hundreds of ms): then it comes back to be closed. It used to be
/// kept anyway, a page left loaded and playing with no tab to reach it until the window closed.
/// The same goes for a tab whose space was locked meanwhile (`locked`).
pub(super) fn adopt<V>(views: &mut HashMap<String, V>, state: &mut BrowserState, tab_id: &str, locked: bool, view: V) -> Option<V> {
    match state.tab_mut(tab_id).filter(|_| !locked) {
        Some(t) => {
            t.life = TabLife::Live;
            views.insert(tab_id.to_string(), view);
            None
        }
        None => Some(view),
    }
}

/// A page's process ended. Returns whether the tab is on screen, for the crashed-tab page, and
/// the webview to close once the runtime lock is released (closing waits for the main thread, and
/// the main thread's page callbacks and sync commands wait for this lock).
///
/// The webview of a page on screen is kept when only the page's own process ended: Reload works
/// on it, and it still knows the pages before this one. When the engine's main process ended the
/// webview can never load anything again, so it goes and a new one is made. Out of sight it goes
/// either way, and the tab is marked asleep.
pub(super) fn page_ended<V>(views: &mut HashMap<String, V>, state: &mut BrowserState, tab_id: &str, engine_gone: bool) -> (bool, Option<V>) {
    let shown = on_screen(state, tab_id);
    if shown && !engine_gone {
        return (true, None);
    }
    let dead = views.remove(tab_id);
    if dead.is_some() {
        state.mark_sleeping(tab_id, None);
    }
    (shown, dead)
}

/// Opens a page again after it crashed: at `url` when given, otherwise where it was. False when
/// the tab still has a webview that can do it itself, or hadn't crashed.
pub fn revive(app: &AppHandle, tab: Option<&str>, url: Option<&str>) -> Result<bool, String> {
    let (id, before) = {
        let mut r = rt();
        let Some(id) = tab.map(str::to_string).or_else(|| r.state.active_tab.clone()) else { return Ok(false) };
        if !r.crashed.remove(&id) || r.views.contains_key(&id) {
            return Ok(false);
        }
        let before = url.zip(r.state.tab_mut(&id)).map(|(url, t)| std::mem::replace(&mut t.url, url.to_string()));
        (id, before)
    };
    let made = layout(app);
    let failed = {
        let mut r = rt();
        let r = &mut *r;
        // Still no page on screen for it (the PC is short of memory, say): as it was, so the next
        // Reload tries again.
        let failed = made.is_err() && !r.views.contains_key(&id) && on_screen(&r.state, &id);
        if failed {
            r.crashed.insert(id.clone());
            if let (Some(before), Some(t)) = (before, r.state.tab_mut(&id)) {
                t.url = before;
            }
        }
        failed
    };
    save(&rt());
    emit_state(app);
    made.map(|_| true).or_else(|e| if failed { Err(e) } else { Ok(true) })
}

/// WebView2's switches for pages in a space's folder: what wry passes when nothing is set, except
/// that the unsafe-site check stays available. Settings › Privacy turns that check on and off in
/// each page (prefs.rs `win::apply`), which does nothing while the engine runs without it.
const SPACE_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI --autoplay-policy=no-user-gesture-required";

/// The switches for every page in a space's folder, plus a DevTools port when `LENS_BENCH_CDP`
/// names one. WebView2 refuses a second page in one folder whose switches differ (0x8007139F), so
/// they never depend on a setting: nothing here may change while Lens runs.
pub fn space_browser_args(bench_port: Option<&str>) -> String {
    match bench_port.and_then(|p| p.trim().parse::<u16>().ok()).filter(|p| *p >= 1024) {
        Some(port) => format!("{SPACE_ARGS} --remote-debugging-port={port}"),
        None => SPACE_ARGS.to_string(),
    }
}

/// The start of every webview that runs in a space's folder (a tab, the link preview, the blank
/// page that clears a space). The only place that names the folder, so the switches always match.
/// A pop-up needs none: it runs in the engine of the page that opened it (popup.rs).
fn space_webview(label: String, url: tauri::Url, profile: &str) -> WebviewBuilder<tauri::Wry> {
    // The head-to-head test against Chrome (tools/perf/vs-chrome.mjs) reads pages over the
    // DevTools protocol, the same way it reads Chrome. Only when Lens was started for it.
    let args = space_browser_args(std::env::var("LENS_BENCH_CDP").ok().as_deref());
    WebviewBuilder::new(label, WebviewUrl::External(url)).data_directory(store::profile_dir(profile)).additional_browser_args(&args)
}

fn view_label(tab_id: &str) -> String {
    format!("tab-{tab_id}")
}

fn spawn_view(app: &AppHandle, window: &Window, tab: &Tab, profile: &str, vp: Viewport, hidden: bool) -> Result<Webview, String> {
    let url: tauri::Url = tab.url.parse().map_err(|_| "That address isn't a valid URL.".to_string())?;
    let tab_id = tab.id.clone();
    let app_load = app.clone();
    let tab_load = tab_id.clone();
    let app_dl = app.clone();
    let tab_dl = tab_id.clone();
    let marks_on = rt().state.settings.page_marks;
    let prefs = rt().state.settings.prefs.clone();
    let engine = super::prefs::EnginePrefs::of(&prefs);
    // A blank view opens nothing by itself, so the switches below are in place for the first page.
    let (start, first_page) = if engine.before_first_page() { ("about:blank".parse().map_err(|_| "No blank page.".to_string())?, Some(url)) } else { (url, None) };
    let blank_behind = std::sync::atomic::AtomicBool::new(first_page.is_some());
    let mut builder = space_webview(view_label(&tab.id), start, profile).initialization_script(page_agent_script());
    if marks_on {
        builder = builder.initialization_script(&marks_bootstrap());
    }
    // Settings › Privacy: pages can read Global Privacy Control too, not only the header.
    if prefs.do_not_track {
        builder = builder.initialization_script(super::prefs::GPC_SCRIPT);
    }
    // Settings › Accessibility: focus rings, underlined links, calmer pages.
    if prefs.page_access.any() {
        builder = builder.initialization_script(&super::prefs::page_access_script(&prefs.page_access));
    }
    let typing = crate::config::snapshot().typing.clone();
    if let Some(script) = autocorrect_bootstrap(&typing) {
        builder = builder.initialization_script(&script);
    }
    let tab_nav = tab_id.clone();
    let app_nav = app.clone();
    let label_nav = view_label(&tab.id);
    let https_first = prefs.https_first;
    // Whether the person asked for the new window (page_events notes it on each request).
    let by_person = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(true));
    let by_person_new = by_person.clone();
    let app_new = app.clone();
    let tab_new = tab_id.clone();
    let ask_gate = std::sync::Arc::new(super::save_ask::AskGate::default());
    let ask_gate_dl = ask_gate.clone();
    let builder = builder
        // target=_blank, window.open, Ctrl or middle click: a Lens tab, never the engine's window.
        // A window the page gives a size ("Sign in with Google", PayPal…) opens as a real
        // pop-up that stays connected to the page, so the sign-in reaches the site (popup.rs).
        .on_new_window(move |u, features| {
            let (ctrl, shift) = super::page_events::keys_held();
            let asked = by_person_new.load(std::sync::atomic::Ordering::Relaxed);
            if super::popup::wants_popup(features.size().is_some(), u.as_str(), ctrl || shift, asked) {
                if let Some(window) = super::popup::open(&app_new, &u, features) {
                    return tauri::webview::NewWindowResponse::Create { window };
                }
            }
            super::page_events::new_window(&app_new, &tab_new, u.as_str(), asked);
            tauri::webview::NewWindowResponse::Deny
        })
        // Lens's own app answers in every webview: inside a tab (a frame, a script, a fetch) it
        // gets an empty 403, so a page can't put Lens inside itself. Navigation is refused below.
        .on_web_resource_request(|_request, response| filter::refuse_lens_app(response))
        .on_navigation(move |u| {
            let scheme = u.scheme();
            if !(scheme == "https" || scheme == "http" || scheme == "about") {
                // Mail and phone links open in the app chosen in Windows; the rest are refused.
                super::page_events::hand_off(u.as_str());
                return false;
            }
            // Lens's own app, files and IPC answer in every webview: a page must not send a tab there.
            if u.host_str().is_some_and(filter::is_lens_host) {
                return false;
            }
            // Settings › Privacy › Always use secure connections: http is tried over https once.
            // A site without https gets a question under the address bar, never a loop.
            if https_first {
                match super::secure::step(&app_nav, &tab_nav, u.as_str()) {
                    super::secure::Step::Go => {}
                    super::secure::Step::Offer => return false,
                    super::secure::Step::Upgrade(secure) => {
                        let app = app_nav.clone();
                        let label = label_nav.clone();
                        crate::failsafe::thread::spawn(move || {
                            if let (Some(view), Ok(to)) = (app.get_webview(&label), secure.parse::<tauri::Url>()) {
                                let _ = view.navigate(to);
                            }
                        });
                        return false;
                    }
                }
            }
            // The filter lists act inside pages. A whole page is where the person is going: a shop,
            // search or newsletter link often passes through an ad network's address first.
            // The page's own requests are judged against this page from now on.
            super::blocklist::page_started(&tab_nav, u.as_str());
            true
        })
        .on_page_load(move |view, payload| match payload.event() {
            // A new document (WebView2 ContentLoading): hide ad boxes before the page paints much.
            PageLoadEvent::Started => {
                let url = payload.url().to_string();
                crate::failsafe::thread::spawn(move || {
                    if let Some(css) = super::blocklist::cosmetic_for(&url) {
                        let _ = eval_op(&view, json!({ "op": "cosmetic", "css": css }), Duration::from_secs(2));
                    }
                });
            }
            PageLoadEvent::Finished => {
                let url = payload.url().to_string();
                // The blank start is no page of the tab: its address, title and scroll stay as they were.
                if !super::model::is_web_url(&url) {
                    return;
                }
                if blank_behind.swap(false, std::sync::atomic::Ordering::Relaxed) {
                    forget_the_way_here(&view);
                }
                let app = app_load.clone();
                let tab = tab_load.clone();
                crate::failsafe::thread::spawn(move || after_load(&app, &tab, &url, view));
            }
        })
        .on_download(move |_view, mut event| {
            if let DownloadEvent::Requested { url, destination } = &mut event {
                let (rules, dl_prefs) = {
                    let r = rt();
                    (r.state.settings.download_rules.clone(), r.state.settings.prefs.clone())
                };
                let file = destination.file_name().map(|f| f.to_os_string());
                let ruled = file.as_ref().and_then(|f| super::model::rule_for(&rules, &f.to_string_lossy())).map(|rule| std::path::PathBuf::from(&rule.folder)).filter(|d| d.is_dir());
                // A rule wins; then Settings › Downloads' folder; then the engine's (Windows Downloads).
                if let (Some(dir), Some(file)) = (ruled.or_else(|| super::prefs::download_dir(&dl_prefs)), file.as_ref()) {
                    **destination = dir.join(file);
                }
                // Settings › Downloads › Ask where to save each file. The dialog opens after this
                // handler has returned (`save_ask` holds the download meanwhile), so the engine is
                // never kept waiting on it; the download is listed once a place is picked.
                if dl_prefs.ask_where_to_save {
                    if ask_gate_dl.hand_over(url.as_str()) {
                        return true;
                    }
                    match super::prefs::dialogs::save_as(destination) {
                        Some(p) => **destination = p,
                        None => return false,
                    }
                }
                record_download(&app_dl, &tab_dl, url.as_str(), destination.as_path());
            } else if let DownloadEvent::Finished { url, path, success } = event {
                let mut r = rt();
                if let Some(d) = r.downloads.iter_mut().find(|d| d.url == url.as_str() && d.state == "downloading") {
                    d.state = if success { "done".into() } else { "failed".into() };
                    if let Some(p) = path {
                        d.path = Some(p.display().to_string());
                    }
                }
                save_downloads(&r);
                drop(r);
                let _ = app_dl.emit(EVT_DOWNLOADS, rt().downloads.clone());
                after_download();
            }
            true
        });
    let (pos, size) = if hidden { (LogicalPosition::new(-20000.0, 0.0), LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0))) } else { (LogicalPosition::new(vp.x, vp.y), LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0))) };
    let view = window.add_child(builder, pos, size).map_err(|e| e.to_string())?;
    // Settings: JavaScript, passwords and forms, pinch and swipe, unsafe-site check, tracking level.
    super::prefs::win::apply(&view, engine);
    // Camera, microphone, location…: Lens asks under the address bar instead of WebView2's prompt.
    #[cfg(windows)]
    super::permissions::win::attach(app, &view, tab_id.clone());
    // Ads and trackers inside the page (scripts, images, frames…), from the filter lists.
    #[cfg(windows)]
    super::blocklist::win::attach(&view, tab_id.clone());
    super::blocklist::start();
    // Lens Messages: unread badges from the page title of messenger web apps (count only).
    super::titles::attach(app, &view, tab_id.clone());
    // Chrome's shortcuts while the page (or a frame inside it) has focus, before the page sees them.
    #[cfg(windows)]
    super::keys::win::attach(app, &view, tab_id.clone());
    // Moves inside a page, sound starting and stopping, who asked for a new window.
    super::page_events::attach(app, &view, tab_id.clone(), by_person);
    // A video's full-screen button fills the screen, not just the tab's rectangle.
    super::page_fullscreen::attach(app, &view, tab_id.clone());
    // How navigations end, for "Always use secure connections".
    if https_first {
        super::secure::attach(app, &view, tab_id.clone());
    }
    // "Ask where to save each file": the dialog opens off the engine's download handler.
    super::save_ask::attach(app, &view, tab_id.clone(), ask_gate);
    if let Some(url) = first_page {
        view.navigate(url).map_err(|e| e.to_string())?;
    }
    if (tab.zoom - 1.0).abs() > 0.001 {
        let _ = view.set_zoom(tab.zoom);
    }
    raise_resize_borders(window);
    Ok(view)
}

/// Drops what came before the page in view from the tab's history, so Back never leads to the blank
/// start `spawn_view` opened it from.
fn forget_the_way_here(view: &Webview) {
    #[cfg(windows)]
    let _ = view.with_webview(|pv| {
        crate::failsafe::guard::ffi_guard("browser.first_page", (), || unsafe {
            if let Ok(core) = pv.controller().CoreWebView2() {
                let done = webview2_com::CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_r, _json| Ok(())));
                let _ = core.CallDevToolsProtocolMethod(&windows_core::HSTRING::from("Page.resetNavigationHistory"), &windows_core::HSTRING::from("{}"), &done);
            }
        });
    });
    #[cfg(not(windows))]
    let _ = view;
}

/// Lists a download that a tab's page has just started.
pub(super) fn record_download(app: &AppHandle, tab_id: &str, url: &str, path: &std::path::Path) {
    let mut r = rt();
    let id = r.next_download;
    r.next_download += 1;
    r.downloads.insert(0, Download { id, url: url.to_string(), path: Some(path.display().to_string()), state: "downloading".into(), started_ms: now(), progress: None, error: None, tab: Some(tab_id.to_string()) });
    r.downloads.truncate(50);
    save_downloads(&r);
    let list = r.downloads.clone();
    drop(r);
    let _ = app.emit(EVT_DOWNLOADS, list);
}

fn after_load(app: &AppHandle, tab_id: &str, url: &str, view: Webview) {
    // A page on a site whose tab reader is switched on (Settings › Feeds): make sure the reader
    // is watching. It does nothing for any other page.
    if crate::feeds::reader::site_for_url(url).is_some() {
        crate::feeds::reader::watch(app);
    }
    // One round trip for the menu settings, the element-hiding check and the page's status
    // (was three, each up to 2 s and a turn of the engine's UI thread).
    let mut menu = menu_op();
    if let Some(m) = menu.as_object_mut() {
        m.remove("op");
    }
    let first = eval_op(&view, json!({ "op": "afterLoad", "menu": menu }), Duration::from_secs(2)).unwrap_or(Value::Null);
    // Element hiding, if the early injection at page start didn't take.
    let hiding = first.pointer("/cosmetic/on").and_then(Value::as_bool).unwrap_or(false);
    if !hiding {
        if let Some(css) = super::blocklist::cosmetic_for(url) {
            let _ = eval_op(&view, json!({ "op": "cosmetic", "css": css }), Duration::from_secs(2));
        }
    }
    let status = first.get("status").cloned().unwrap_or(Value::Null);
    let title = status.get("title").and_then(Value::as_str).unwrap_or("").to_string();
    let favicon = status.get("favicon").and_then(Value::as_str).filter(|f| f.starts_with("https://") || f.starts_with("http://")).map(str::to_string);
    let url = status.get("url").and_then(Value::as_str).filter(|u| super::model::is_web_url(u)).unwrap_or(url).to_string();
    let mut apply_zoom: Option<f64> = None;
    let restore_scroll = {
        let mut r = rt();
        let default_zoom = r.state.settings.default_zoom;
        let t = now();
        r.history.visit(&url, &title, t);
        r.history_dirty = true;
        let mut y = 0.0;
        let site_zoom = r.state.zoom_for(&url);
        if let Some(tab) = r.state.tab_mut(tab_id) {
            // A site opens at the size it was last given; other sites fall back to the default.
            let want = site_zoom.unwrap_or(default_zoom);
            if (tab.zoom - want).abs() > 0.001 {
                tab.zoom = want;
                apply_zoom = Some(want);
            }
            if tab.scroll_y > 0.0 && tab.url == url {
                y = tab.scroll_y;
            }
            tab.url = url.clone();
            tab.title = clip(&title, super::model::MAX_TITLE);
            tab.favicon = favicon;
            tab.scroll_y = 0.0;
        }
        save(&r);
        y
    };
    if let Some(z) = apply_zoom {
        let _ = view.set_zoom(z);
    }
    // A tab's own volume (the tab menu's slider) carries over to each page it opens; the scroll
    // it had comes back. Both in one round trip, and none when neither applies.
    let volume = rt().state.tab(tab_id).map(|t| t.volume).unwrap_or(100);
    if let Some(op) = settle_op(volume, restore_scroll) {
        let _ = eval_op(&view, op, Duration::from_secs(2));
    }
    if rt().state.settings.favicons {
        let declared = status.get("favicon").and_then(Value::as_str).map(str::to_string);
        if let Some((host, data)) = super::icons::refresh(&url, declared.as_deref()) {
            let mut m = serde_json::Map::new();
            m.insert(host, Value::String(data));
            let _ = app.emit(super::icons::EVT_ICONS, Value::Object(m));
        }
    }
    super::page_events::state_soon(app);
}

/// The second after-load op, when the tab has its own volume or a scroll to come back to.
pub fn settle_op(volume: u16, scroll_y: f64) -> Option<Value> {
    if volume == 100 && scroll_y <= 0.0 {
        return None;
    }
    let mut op = json!({ "op": "settle" });
    if volume != 100 {
        op["volume"] = json!(volume);
    }
    if scroll_y > 0.0 {
        op["y"] = json!(scroll_y);
    }
    Some(op)
}

/// The page agent's menu settings: Lens menu on/off, and whether AI and transcript items show.
pub fn menu_op() -> Value {
    let r = rt();
    let s = &r.state.settings;
    // Magic snip uses Magic Mouse's hold time, so one setting covers both gestures.
    let hold = crate::magic_waves::mouse::hold_ms(crate::config::snapshot().magic_waves.mouse_hold_ms);
    // YouTube's Download button shows only once the person has read the note about sites' terms
    // in Settings › Transcription (the same switch yt-dlp link transcription uses).
    let video_saves = super::media_dl::saves_allowed(&crate::media::setup::load_settings());
    json!({ "op": "menu", "on": s.lens_context_menu, "ai": s.ai.enabled, "transcripts": s.ai.enabled && s.ai.transcripts, "magic": s.magic_hold, "holdMs": hold, "site": s.site_buttons, "videoSaves": video_saves, "learn": super::learn::page_settings(&s.prefs.learn, s.ai.enabled, s.appearance.accent.as_deref()), "learnKey": super::learn::page_key() })
}

/// Where each visible tab goes: the active tab fills the content area, or the active split's
/// two tabs share it. Pure, so the maths is tested without a window.
pub fn placements(state: &BrowserState, vp: Viewport) -> Vec<(String, Viewport)> {
    let Some(active) = state.active_tab.clone() else { return vec![] };
    match state.split_of(&active) {
        Some(sp) => {
            let members = sp.members();
            let tiles = super::model::split_tiles(vp.x, vp.y, vp.w, vp.h, sp.ratio, members.len());
            members.into_iter().zip(tiles).map(|(id, (x, y, w, h))| (id.clone(), Viewport { x, y, w, h })).collect()
        }
        None => vec![(active, Viewport { x: vp.x, y: vp.y, w: vp.w.max(1.0), h: vp.h.max(1.0) })],
    }
}

/// What the content area shows: the placements, or nothing while the space in front is locked. A
/// locked space's pages are not made at all, so no site runs behind the lock screen; unlocking
/// lays the window out again and the page opens then.
pub fn shown(state: &BrowserState, unlocked: &std::collections::HashSet<String>, vp: Viewport) -> Vec<(String, Viewport)> {
    if state.front_locked(unlocked) {
        return vec![];
    }
    placements(state, vp)
}

/// One layout at a time. Two passes used to overlap (the address bar's Enter and the new-tab
/// page closing both ask for one): the second tried to create the same tab's webview again,
/// failed on the duplicate label and returned early, and the first then hid the new page with the
/// overlay flag it had read before it started. The page loaded but stayed invisible until the
/// next tab switch. Every caller runs off the main thread, so waiting here never blocks a webview
/// callback.
static LAYOUT: Mutex<()> = Mutex::new(());

/// What a layout pass places, read fresh from the runtime.
struct Plan {
    window: Window,
    vp: Viewport,
    overlay: bool,
    locked: bool,
    place: Vec<(String, Viewport)>,
}

fn plan() -> Option<Plan> {
    let r = rt();
    let window = r.window.clone()?;
    let locked = r.state.front_locked(&r.unlocked);
    let place = shown(&r.state, &r.unlocked, r.viewport);
    // A locked space shows nothing, full screen or not.
    let full = r.full_tab.clone().filter(|t| !locked && r.views.contains_key(t));
    let normal = Plan { window, vp: r.viewport, overlay: r.overlay, locked, place };
    // The window's size comes from the main thread, which may itself be waiting for this lock:
    // asking with it held freezes Lens. Let go first, and ask only when a page is full screen.
    drop(r);
    let Some(full) = full else { return Some(normal) };
    // A page in its own full screen takes the whole window, over Lens Browser's bar and buttons.
    let size = normal.window.inner_size().ok().zip(normal.window.scale_factor().ok()).map(|(s, f)| (s.width as f64 / f, s.height as f64 / f));
    match size.and_then(|(w, h)| super::page_fullscreen::full_placement(Some(&full), &normal.place, w, h)) {
        Some(place) => Some(Plan { vp: place[0].1, overlay: false, locked: false, place, ..normal }),
        None => Some(normal),
    }
}

/// Shows the active tab (or the active split) in the content area and hides the others.
pub fn layout(app: &AppHandle) -> Result<(), String> {
    let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
    // A tab in its own full screen that is no longer on screen (switched away, closed, put to
    // sleep) ends its full screen, and the window comes back as it was.
    let ended = {
        let mut r = rt();
        match r.full_tab.clone() {
            Some(t) if !on_screen(&r.state, &t) || !r.views.contains_key(&t) => {
                r.full_tab = None;
                Some((r.full_was_fullscreen, r.window.clone()))
            }
            _ => None,
        }
    };
    if let Some((false, Some(w))) = ended {
        let _ = w.set_fullscreen(false);
    }
    // A crashed tab that left the screen opens fresh when it is picked again.
    let (left, dead): (Vec<String>, Vec<Webview>) = {
        let mut r = rt();
        let r = &mut *r;
        let left: Vec<String> = r.crashed.iter().filter(|id| !on_screen(&r.state, id)).cloned().collect();
        let dead = left
            .iter()
            .filter_map(|id| {
                r.crashed.remove(id);
                page_ended(&mut r.views, &mut r.state, id, true).1
            })
            .collect();
        (left, dead)
    };
    for view in dead {
        let _ = view.close();
    }
    for id in &left {
        forget_tab(id);
    }
    let Some(first) = plan() else { return Ok(()) };
    // 1. Create the webviews the placement needs. Creating one waits for WebView2 (tens to
    //    hundreds of ms), so the frame UI may change the overlay or the area meanwhile.
    let need_spawn: Vec<(Tab, String)> = {
        let r = rt();
        first
            .place
            .iter()
            .filter(|(id, _)| !r.views.contains_key(id) && !r.crashed.contains(id))
            .filter_map(|(id, _)| r.state.tab(id).cloned())
            .map(|t| {
                let profile = r.state.spaces.iter().find(|s| s.id == t.space_id).map(|s| s.profile.clone()).unwrap_or_else(|| "default".into());
                (t, profile)
            })
            .collect()
    };
    let mut spawn_err = None;
    for (tab, profile) in need_spawn {
        let at = first.place.iter().find(|(id, _)| *id == tab.id).map(|(_, v)| *v).unwrap_or(first.vp);
        let hidden = rt().overlay;
        let started = std::time::Instant::now();
        // A tab reopened while its old page still finishes a download gets that page back.
        let kept = rt().finishing.remove(&tab.id);
        let made = match kept {
            Some(view) => {
                go_to(&view, &tab.url);
                Ok(view)
            }
            None => spawn_view(app, &first.window, &tab, &profile, at, hidden),
        };
        match made {
            Ok(view) => {
                // New-tab cost Lens adds before the engine starts loading (docs/BENCHMARKS.md).
                eprintln!("[Lens UI] browser: tab {} webview ready in {} ms", tab.id, started.elapsed().as_millis());
                let orphan = {
                    let mut r = rt();
                    let r = &mut *r;
                    let locked = r.state.tab_locked(&tab.id, &r.unlocked);
                    adopt(&mut r.views, &mut r.state, &tab.id, locked, view)
                };
                if let Some(view) = orphan {
                    let _ = view.close();
                    forget_tab(&tab.id);
                }
            }
            // One page that can't open (a bad address) must not leave the others misplaced.
            Err(e) => spawn_err = Some(e),
        }
    }
    // 2. Place everything from the state as it is now, not as it was before step 1.
    let Some(Plan { vp, overlay, locked, place, .. }) = plan() else { return Ok(()) };
    let views = rt().views.clone();
    // A tab switch: the tab you left may pop its video out, the one you came back to takes it home.
    let (left, back) = {
        let mut r = rt();
        let now_placed: Vec<String> = place.iter().map(|(id, _)| id.clone()).collect();
        let (l, b) = super::auto_pip::plan(&r.placed, &now_placed, |id| views.contains_key(id));
        super::freeze::on_screen(&now_placed);
        r.placed = now_placed;
        let pick = |ids: Vec<String>| ids.into_iter().filter_map(|id| views.get(&id).map(|v| (id, v.clone()))).collect::<Vec<_>>();
        (pick(l), pick(b))
    };
    if !left.is_empty() || !back.is_empty() {
        // Before the views are hidden, so the page is still on screen when it asks.
        super::auto_pip::on_switch(app, left, back);
    }
    let glance = rt().glance.as_ref().map(|(_, v)| v.clone());
    if let Some(g) = &glance {
        if overlay || locked {
            let _ = g.hide();
        } else {
            let _ = g.set_position(LogicalPosition::new(vp.x, vp.y));
            let _ = g.set_size(LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0)));
            let _ = g.show();
        }
    }
    // Move and size before showing, so a page never flashes at its old place.
    for (id, view) in views {
        match place.iter().find(|(p, _)| *p == id) {
            Some((_, at)) if !overlay && glance.is_none() => {
                // A frozen tab gets its memory back before it shows (showing resumes it).
                super::freeze::thaw(&id, &view);
                let _ = view.set_position(LogicalPosition::new(at.x, at.y));
                let _ = view.set_size(LogicalSize::new(at.w.max(1.0), at.h.max(1.0)));
                let _ = view.show();
            }
            _ => {
                let _ = view.hide();
            }
        }
    }
    spawn_err.map_or(Ok(()), Err)
}

/// True while a tab is in the content area: the active tab, or the other side of its split.
pub fn on_screen(state: &BrowserState, tab_id: &str) -> bool {
    state.active_tab.as_deref() == Some(tab_id) || state.active_tab.as_deref().is_some_and(|a| state.split_mates(a).iter().any(|m| m == tab_id))
}

/// Closes the webviews of tabs that should sleep (keeps URL, title, zoom and scroll).
pub fn sleep_tabs(app: &AppHandle, ids: &[String]) {
    let views: Vec<(String, Webview)> = {
        let r = rt();
        // The tab playing in the mini player stays awake (even muted), and so does one that is
        // still downloading a file: the download would end with the page.
        ids.iter().filter(|id| r.pip_tab.as_deref() != Some(id.as_str()) && !is_downloading(&r.downloads, id)).filter_map(|id| r.views.get(id).map(|v| (id.clone(), v.clone()))).collect()
    };
    if views.is_empty() {
        return;
    }
    for (id, view) in views {
        let status = eval_op(&view, json!({ "op": "status" }), Duration::from_millis(800)).ok();
        if status.as_ref().and_then(|s| s.get("busy")).and_then(Value::as_bool) == Some(true) {
            // Unsaved form input or a chosen upload: keep it awake and remember why.
            if let Some(t) = rt().state.tab_mut(&id) {
                t.busy = true;
            }
            continue;
        }
        // Sound the person can hear keeps a tab awake. The page's word counts here too, in case
        // the engine's own signal was missed; a muted tab may sleep.
        let heard = status.as_ref().and_then(|s| s.get("audible")).and_then(Value::as_bool) == Some(true);
        let keep = match rt().state.tab_mut(&id) {
            Some(t) => {
                t.audible = t.audible || heard;
                t.audible && !t.muted
            }
            None => false,
        };
        if keep {
            continue;
        }
        let scroll = status.and_then(|s| s.get("scrollY").and_then(Value::as_f64));
        {
            // The page was asked how it is (up to 800 ms a tab), and the person may have picked
            // this tab meanwhile. Closing it then left the tab they were looking at blank. No
            // layout runs between this check and the close.
            let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
            if on_screen(&rt().state, &id) {
                continue;
            }
            let _ = view.close();
            let mut r = rt();
            r.views.remove(&id);
            r.state.mark_sleeping(&id, scroll);
        }
        forget_tab(&id);
    }
    save(&rt());
    emit_state(app);
}

/// The engine reported that a tab's page has gone (WebView2 `ProcessFailed`: its renderer or the
/// whole browser process exited). Runs off the engine's thread.
///
/// * On screen: the frame shows its crashed-tab page now. This is the only thing that counts as a
///   crash; a page that is busy, or waiting in a box of its own, is left alone.
/// * Out of sight: the dead webview is closed and the tab marked asleep, keeping its address and
///   title, so picking it later opens the page fresh, like Chrome's reload of a crashed
///   background tab. Nothing shows.
pub fn engine_failed(app: &AppHandle, tab_id: &str, engine_gone: bool) {
    let app = app.clone();
    let id = tab_id.to_string();
    crate::failsafe::thread::spawn(move || {
        if id == GLANCE_ID {
            // A link preview has nothing to lose: it closes, and the page under it is back.
            close_glance_now();
            let _ = layout(&app);
            emit_state(&app);
            return;
        }
        let shown = {
            let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
            let (shown, dead) = {
                let mut r = rt();
                if r.window.is_none() {
                    return;
                }
                let r = &mut *r;
                let (shown, view) = page_ended(&mut r.views, &mut r.state, &id, engine_gone);
                // A closed tab's page, kept for its download, ends with the engine too.
                let kept = if engine_gone { r.finishing.remove(&id) } else { None };
                let dead: Vec<Webview> = [view, kept].into_iter().flatten().collect();
                if !dead.is_empty() && downloads_ended(&mut r.downloads, |t| t == id) {
                    save_downloads(r);
                    let _ = app.emit(EVT_DOWNLOADS, r.downloads.clone());
                }
                if shown {
                    r.crashed.insert(id.clone());
                }
                (shown, dead)
            };
            // The runtime lock is released here (the locking rule at the top of this file).
            if !dead.is_empty() {
                for view in dead {
                    let _ = view.close();
                }
                forget_tab(&id);
                after_download(); // a window that was only waiting for it closes
            }
            shown
        };
        if shown {
            crate::tester::log("warn", "browser", &format!("tab {id}: the page's process ended (shown)"));
            emit_state(&app);
            return;
        }
        crate::tester::log("info", "browser", &format!("tab {id}: the page's process ended out of sight; it opens fresh when picked"));
        forget_tab(&id);
        save(&rt());
        emit_state(&app);
    });
}

/// Freezes the live tabs that have been out of sight for a while (`freeze`).
fn freeze_hidden() {
    let live: Vec<(String, super::freeze::Facts)> = {
        let r = rt();
        if r.window.is_none() {
            return;
        }
        r.views
            .keys()
            .filter_map(|id| r.state.tab(id).map(|t| (id, t)))
            .map(|(id, t)| {
                let facts = super::freeze::Facts {
                    on_screen: on_screen(&r.state, id),
                    audible: t.audible,
                    muted: t.muted,
                    pip: r.pip_tab.as_deref() == Some(id.as_str()),
                    busy: t.busy,
                    messenger: crate::messages::spaces::app_for_url(&t.url).is_some(),
                    ..Default::default()
                };
                (id.clone(), facts)
            })
            .collect()
    };
    for id in super::freeze::candidates(&live) {
        // No layout between the check and the freeze, so the tab in front is never frozen.
        let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
        let view = {
            let r = rt();
            if on_screen(&r.state, &id) {
                continue;
            }
            r.views.get(&id).cloned()
        };
        if let Some(view) = view {
            super::freeze::freeze(&id, &view);
        }
    }
}

/// Runs every 30 s while the browser window exists: sleeps idle tabs, saves history.
pub fn start_maintenance(app: AppHandle) {
    static STARTED: OnceLock<()> = OnceLock::new();
    if STARTED.set(()).is_err() {
        return;
    }
    std::thread::Builder::new()
        .name("lens-browser-maint".into())
        .spawn(move || loop {
            std::thread::sleep(Duration::from_secs(30));
            let mut archived = false;
            let (ids, history) = {
                let mut r = rt();
                if r.window.is_none() {
                    (vec![], None)
                } else {
                    r.state.touch_shown(now());
                    let archive = r.state.archive_candidates(now());
                    if !archive.is_empty() {
                        r.state.archive(&archive, now());
                        save(&r);
                        archived = true;
                    }
                    let live: Vec<String> = r.views.keys().cloned().collect();
                    let mut ids: Vec<String> = r.state.sleep_candidates(now(), crate::backdrop_guard::memory_short()).into_iter().filter(|i| live.contains(i)).collect();
                    ids.extend(archive.into_iter().filter(|i| live.contains(i)));
                    let h = if r.history_dirty {
                        r.history_dirty = false;
                        Some(r.history.clone())
                    } else {
                        None
                    };
                    (ids, h)
                }
            };
            if let Some(h) = history {
                let _ = store::save_history_to(&store::history_path(), &h);
            }
            super::auto_pip::forget_if_closed(&app);
            super::profiles::sweep_removed();
            if rt().closing {
                after_download();
            }
            if !ids.is_empty() {
                sleep_tabs(&app, &ids);
            }
            freeze_hidden();
            // The pane must drop archived tabs now, not on the next unrelated change.
            if archived {
                emit_state(&app);
            }
        })
        .ok();
}

/// Opens a link as a Glance preview over the page (same space profile, no tab yet).
pub fn open_glance(app: &AppHandle, url: &str) -> Result<(), String> {
    close_glance();
    let (window, vp, profile) = {
        let r = rt();
        let w = r.window.clone().ok_or("Lens Browser isn't open.")?;
        if r.state.front_locked(&r.unlocked) {
            return Err(LOCKED_SPACE.into());
        }
        let p = r.state.spaces.iter().find(|s| s.id == r.state.active_space).map(|s| s.profile.clone()).unwrap_or_else(|| "default".into());
        (w, r.viewport, p)
    };
    let tab = Tab {
        id: GLANCE_ID.into(),
        space_id: String::new(),
        folder_id: None,
        url: url.into(),
        title: String::new(),
        favicon: None,
        pinned: false,
        muted: false,
        audible: false,
        life: TabLife::Live,
        last_active_ms: 0,
        order: 0,
        zoom: 1.0,
        scroll_y: 0.0,
        badge: None,
        archived_ms: None,
        busy: false,
        custom_title: None,
        pin_url: None,
        pin_title: None,
        volume: 100,
    };
    // The last preview may still be finishing a download: that page takes the new link, unless it
    // belongs to another space's sign-ins.
    let (kept, same) = {
        let mut r = rt();
        (r.finishing.remove(GLANCE_ID), r.glance_profile == profile)
    };
    let view = match kept {
        Some(view) if same => {
            go_to(&view, url);
            view
        }
        other => {
            if let Some(view) = other {
                let _ = view.close();
                downloads_ended(&mut rt().downloads, |t| t == GLANCE_ID);
            }
            spawn_view(app, &window, &tab, &profile, vp, false)?
        }
    };
    let locked = {
        let mut r = rt();
        r.glance_profile = profile;
        r.glance = Some((url.to_string(), view));
        r.state.front_locked(&r.unlocked)
    };
    // Locked while the preview was being made.
    if locked {
        close_glance_now();
        return Err(LOCKED_SPACE.into());
    }
    layout(app)
}

/// Closes the link preview. One that is downloading a file goes on out of sight until it is done.
pub fn close_glance() {
    let kept = {
        let mut r = rt();
        let r = &mut *r;
        match r.glance.take() {
            Some((_, v)) if is_downloading(&r.downloads, GLANCE_ID) => {
                r.finishing.insert(GLANCE_ID.into(), v.clone());
                (v, true)
            }
            Some((_, v)) => (v, false),
            None => return,
        }
    };
    match kept {
        (v, true) => {
            let _ = v.hide();
            hush(&v);
        }
        (v, false) => {
            let _ = v.close();
        }
    }
    forget_glance();
}

/// Closes the preview's page now, downloads or not (its space is being locked, or it crashed).
pub fn close_glance_now() {
    let views: Vec<Webview> = {
        let mut r = rt();
        let r = &mut *r;
        if downloads_ended(&mut r.downloads, |t| t == GLANCE_ID) {
            save_downloads(r);
        }
        [r.glance.take().map(|(_, v)| v), r.finishing.remove(GLANCE_ID)].into_iter().flatten().collect()
    };
    for v in views {
        let _ = v.close();
    }
    forget_glance();
}

fn forget_glance() {
    super::titles::gone(GLANCE_ID);
    super::secure::gone(GLANCE_ID);
    super::blocklist::tab_gone(GLANCE_ID);
}

/// What "Clear browsing data" did in each space (cookies, cache, saved passwords and forms).
#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClearedSpaces {
    /// How many spaces are clear now.
    pub spaces: usize,
    /// Names of the locked spaces, left as they are until the person unlocks them.
    pub locked: Vec<String>,
    /// Names of the spaces the engine didn't clear.
    pub missed: Vec<String>,
}

/// How the engine data of one space is reached.
#[derive(Debug, Clone, PartialEq)]
pub enum ClearBy {
    /// Through this tab's page, which is open.
    Page(String),
    /// No page is open there: through a blank one.
    Blank,
    /// Never opened, so there is nothing to clear.
    Nothing,
    Locked,
}

/// Every space, and how to clear it. `live`: the tab has a page open. `used`: the space's folder
/// is on disk.
pub fn clear_plan(state: &BrowserState, unlocked: &std::collections::HashSet<String>, live: impl Fn(&str) -> bool, used: impl Fn(&str) -> bool) -> Vec<(super::model::Space, ClearBy)> {
    let by = |s: &super::model::Space| {
        if state.space_locked(&s.id, unlocked) {
            return ClearBy::Locked;
        }
        match state.tabs.iter().find(|t| t.space_id == s.id && live(&t.id)) {
            Some(t) => ClearBy::Page(t.id.clone()),
            None if used(&s.profile) => ClearBy::Blank,
            None => ClearBy::Nothing,
        }
    };
    state.spaces.iter().map(|s| (s.clone(), by(s))).collect()
}

/// Clears engine data in every space, open or not, and waits for the engine each time. Never on
/// the main thread (the engine answers there).
pub fn clear_spaces(kinds: super::prefs::ClearKinds, since_ms: u64) -> ClearedSpaces {
    let (plan, window) = {
        let r = rt();
        (clear_plan(&r.state, &r.unlocked, |t| r.views.contains_key(t), |p| store::profile_dir(p).is_dir()), r.window.clone())
    };
    let mut out = ClearedSpaces::default();
    for (space, by) in plan {
        let page = match &by {
            ClearBy::Locked => {
                out.locked.push(space.name);
                continue;
            }
            ClearBy::Nothing => {
                out.spaces += 1;
                continue;
            }
            ClearBy::Page(tab) => rt().views.get(tab).cloned(),
            ClearBy::Blank => None,
        };
        let done = match (page, &window) {
            (Some(view), _) => super::prefs::win::clear(&view, kinds, since_ms),
            // Also when the tab was closed since the plan was made.
            (None, Some(w)) => clear_through_blank(w, &space.profile, kinds, since_ms),
            (None, None) => false,
        };
        if done {
            out.spaces += 1;
        } else {
            out.missed.push(space.name);
        }
    }
    out
}

/// Clears a space with no page open, through a blank page off screen that closes again. No site
/// loads.
fn clear_through_blank(window: &Window, profile: &str, kinds: super::prefs::ClearKinds, since_ms: u64) -> bool {
    static NEXT: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let Ok(blank) = "about:blank".parse::<tauri::Url>() else { return false };
    let label = view_label(&format!("clear-{}", NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)));
    let builder = space_webview(label, blank, profile).focused(false);
    let Ok(view) = window.add_child(builder, LogicalPosition::new(-20000.0, 0.0), LogicalSize::new(1.0, 1.0)) else { return false };
    let _ = view.hide();
    let done = super::prefs::win::clear(&view, kinds, since_ms);
    let _ = view.close();
    done
}

/// Closes a tab's page. One that is still downloading a file goes out of sight and closes when the
/// file is done (`after_download`).
pub fn close_view(tab_id: &str) {
    let view = {
        let mut r = rt();
        let r = &mut *r;
        r.crashed.remove(tab_id);
        let view = r.views.remove(tab_id);
        match view {
            Some(v) if is_downloading(&r.downloads, tab_id) => {
                r.finishing.insert(tab_id.to_string(), v.clone());
                Some((v, true))
            }
            other => other.map(|v| (v, false)),
        }
    };
    match view {
        Some((v, true)) => {
            let _ = v.hide();
            hush(&v);
        }
        Some((v, false)) => {
            let _ = v.close();
        }
        None => {}
    }
    forget_tab(tab_id);
}

/// Closes a tab's page now, downloads or not: its space is being locked or removed, or the tab
/// moves to a space with other sign-ins.
pub fn close_view_now(app: &AppHandle, tab_id: &str) {
    let (views, list) = {
        let mut r = rt();
        let r = &mut *r;
        r.crashed.remove(tab_id);
        let views: Vec<Webview> = [r.views.remove(tab_id), r.finishing.remove(tab_id)].into_iter().flatten().collect();
        let ended = downloads_ended(&mut r.downloads, |t| t == tab_id);
        if ended {
            save_downloads(r);
        }
        (views, ended.then(|| r.downloads.clone()))
    };
    for v in views {
        let _ = v.close();
    }
    if let Some(list) = list {
        let _ = app.emit(EVT_DOWNLOADS, list);
    }
    forget_tab(tab_id);
}

/// Blocking or "Ask sites not to track you" changed: every open tab's request filter follows now,
/// with no reload (`blocklist::win::refilter`).
pub fn refilter_open_tabs() {
    #[cfg(windows)]
    {
        let views: Vec<(String, Webview)> = rt().views.iter().map(|(id, v)| (id.clone(), v.clone())).collect();
        for (id, view) in views {
            super::blocklist::win::refilter(&view, id);
        }
    }
}

/// Reads the title of every open tab once, off the calling thread (Messages settings changed).
pub fn report_space_titles(app: &AppHandle) {
    let app = app.clone();
    crate::failsafe::thread::spawn(move || {
        let views: Vec<(String, Webview)> = rt().views.iter().map(|(id, v)| (id.clone(), v.clone())).collect();
        for (id, view) in views {
            super::titles::report(&app, &view, id);
        }
    });
}

pub fn active_view() -> Option<(String, Webview)> {
    let r = rt();
    let id = r.state.active_tab.clone()?;
    r.views.get(&id).map(|v| (id, v.clone()))
}

pub fn view_for(tab: Option<&str>) -> Result<(String, Webview), String> {
    match tab {
        Some(id) => rt().views.get(id).map(|v| (id.to_string(), v.clone())).ok_or_else(|| "That tab is asleep or closed.".into()),
        None => active_view().ok_or_else(|| "No page is open.".into()),
    }
}

// ---------------------------------------------------------------------------------------------
// Talking to the page agent

/// Runs one page-agent op and returns its `data`. Must not be called on the main thread.
pub fn eval_op(view: &Webview, op: Value, timeout: Duration) -> Result<Value, String> {
    // A frozen tab runs no script: wake it first, so it can answer.
    if let Some(id) = view.label().strip_prefix("tab-") {
        super::freeze::thaw(id, view);
    }
    let nonce = {
        let mut r = rt();
        r.next_nonce += 1;
        r.next_nonce
    };
    let cmd = serde_json::to_string(&op.to_string()).map_err(|e| e.to_string())?;
    let js = format!(
        "(function(){{try{{return window.__lensAgent&&location.href!=='about:blank'?window.__lensAgent.run({nonce},{cmd}):JSON.stringify({{nonce:{nonce},ok:false,error:'agent_missing'}});}}catch(e){{return JSON.stringify({{nonce:{nonce},ok:false,error:String(e)}});}}}})()"
    );
    let (tx, rx) = mpsc::channel::<String>();
    let tx = Mutex::new(Some(tx));
    view.eval_with_callback(js, move |res| {
        if let Some(tx) = tx.lock().ok().and_then(|mut g| g.take()) {
            let _ = tx.send(res);
        }
    })
    .map_err(|e| e.to_string())?;
    let raw = rx.recv_timeout(timeout).map_err(|_| "The page didn't answer in time.".to_string())?;
    parse_reply(&raw, nonce)
}

/// The callback gets the script's return value serialised as JSON; our script returns a JSON
/// string, so it's usually double-encoded.
pub fn parse_reply(raw: &str, nonce: u64) -> Result<Value, String> {
    if raw.len() > 8_000_000 {
        return Err("The page sent back too much data.".into());
    }
    let mut v: Value = serde_json::from_str(raw).map_err(|_| "Unreadable reply from the page.".to_string())?;
    if let Value::String(s) = &v {
        v = serde_json::from_str(s).map_err(|_| "Unreadable reply from the page.".to_string())?;
    }
    if v.get("nonce").and_then(Value::as_u64) != Some(nonce) {
        return Err("The page's reply didn't match the request.".into());
    }
    if v.get("ok").and_then(Value::as_bool) != Some(true) {
        let e = v.get("error").and_then(Value::as_str).unwrap_or("error");
        return Err(match e {
            "agent_missing" => "This page isn't ready yet.".to_string(),
            other => clip(other, 200),
        });
    }
    Ok(v.get("data").cloned().unwrap_or(Value::Null))
}

/// Polls an async page job (captions) until it finishes.
pub fn wait_job(view: &Webview, job: &str, timeout: Duration) -> Result<Value, String> {
    let start = std::time::Instant::now();
    loop {
        let v = eval_op(view, json!({ "op": "job", "job": job }), Duration::from_secs(2))?;
        if v.get("done").and_then(Value::as_bool) == Some(true) {
            return Ok(v);
        }
        if start.elapsed() > timeout {
            return Err("Timed out waiting for the page.".into());
        }
        std::thread::sleep(Duration::from_millis(150));
    }
}

pub fn ensure_window(app: &AppHandle) -> Result<(), String> {
    if app.get_window(FRAME_LABEL).is_none() {
        rt().window = None;
    }
    open_frame(app).map(|_| ())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn autocorrect_follows_the_typing_settings() {
        // Never touched: on, with the page's defaults.
        let s = autocorrect_bootstrap(&Value::Null).expect("on by default");
        assert!(s.starts_with("window.__LENS_TYPING = null;"));
        assert!(s.contains("__lensAutocorrect"));
        assert!(autocorrect_bootstrap(&json!({ "on": false })).is_none());
        assert!(autocorrect_bootstrap(&json!({ "on": true, "browser": false })).is_none());
        let s = autocorrect_bootstrap(&json!({ "on": true, "custom": [["cmp", "Campton"]] })).unwrap();
        assert!(s.contains("\"cmp\""));
    }

    #[test]
    fn page_marks_bootstrap_carries_both_scripts_and_the_bridge() {
        let b = marks_bootstrap();
        assert!(b.starts_with("window.__LENS_MARKS_HOST = { settings: { on: true"));
        assert!(b.contains("root.LensMarks"));
        assert!(b.contains("__lensMarksLoaded"));
        assert!(PAGE_AGENT.contains("__lensMarkEvent"));
        assert!(!super::super::model::BrowserSettings::default().page_marks, "off until the person turns it on");
        assert!(super::super::model::BrowserSettings::default().site_buttons, "site buttons are on until the person turns them off");
    }

    #[test]
    fn bench_port_only_when_asked() {
        for no in [None, Some(""), Some("80"), Some("x")] {
            assert_eq!(space_browser_args(no), SPACE_ARGS, "{no:?}: privileged and unreadable ports are refused");
        }
        assert_eq!(space_browser_args(Some("9340")), format!("{SPACE_ARGS} --remote-debugging-port=9340"));
    }

    #[test]
    fn pages_keep_the_unsafe_site_check_available() {
        let a = space_browser_args(None);
        assert!(!a.contains("msSmartScreenProtection"), "the switch in Settings needs it: {a}");
        // Everything else stays as wry has it.
        assert!(a.contains("msWebOOUI,msPdfOOUI") && a.contains("--autoplay-policy=no-user-gesture-required"));
    }

    #[test]
    fn one_function_names_a_spaces_folder_for_every_webview() {
        // WebView2 refuses pages in one folder with different switches, so no webview may pick the
        // folder without going through `space_webview`.
        let mut stack = vec![std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src")];
        let needle = concat!(".data_", "directory(");
        let mut found = vec![];
        while let Some(dir) = stack.pop() {
            for path in std::fs::read_dir(&dir).unwrap().flatten().map(|e| e.path()) {
                if path.is_dir() {
                    stack.push(path);
                } else if path.extension().is_some_and(|e| e == "rs") {
                    let text = std::fs::read_to_string(&path).unwrap();
                    found.extend(text.lines().filter(|l| l.contains(needle)).map(|l| (path.file_name().unwrap().to_string_lossy().into_owned(), l.trim().to_string())));
                }
            }
        }
        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].0 == "host.rs" && found[0].1.contains(".additional_browser_args("), "{found:?}");
    }

    #[test]
    fn replies_must_match_the_nonce() {
        let raw = serde_json::to_string(&json!({ "nonce": 7, "ok": true, "data": { "a": 1 } }).to_string()).unwrap();
        assert_eq!(parse_reply(&raw, 7).unwrap(), json!({ "a": 1 }));
        assert!(parse_reply(&raw, 8).is_err());
        let single = json!({ "nonce": 3, "ok": false, "error": "agent_missing" }).to_string();
        assert_eq!(parse_reply(&single, 3).unwrap_err(), "This page isn't ready yet.");
        assert!(parse_reply("not json", 1).is_err());
    }

    #[test]
    fn placements_fill_the_area_or_share_it_in_a_split() {
        let mut st = BrowserState::default();
        let vp = Viewport { x: 264.0, y: 52.0, w: 1000.0, h: 700.0 };
        assert!(placements(&st, vp).is_empty());
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        let b = st.open_tab("https://b.test", None, None, 2).unwrap();
        st.activate(&a, 3).unwrap();
        assert_eq!(placements(&st, vp), vec![(a.clone(), vp)]);
        st.split_with(&a, &b).unwrap();
        let p = placements(&st, vp);
        assert_eq!(p.len(), 2);
        assert_eq!(p[0].0, a);
        assert_eq!(p[1].0, b);
        assert!(p[0].1.x + p[0].1.w < p[1].1.x, "a gap for the divider");
        assert!((p[1].1.x + p[1].1.w - 1264.0).abs() < 1.0);
        // Activating the right side keeps the same arrangement.
        st.activate(&b, 4).unwrap();
        assert_eq!(placements(&st, vp)[0].0, a);
    }

    /// Two spaces with a page each: ("Personal" and its tab, "Work" and its tab). Work is locked.
    fn with_locked_work() -> (BrowserState, String, String, String) {
        let mut st = BrowserState::default();
        let home = st.open_tab("https://home.test", None, None, 1).unwrap();
        let work = st.add_space("Work");
        let desk = st.open_tab("https://desk.test", Some(&work), None, 2).unwrap();
        st.spaces.iter_mut().find(|s| s.id == work).unwrap().locked = true;
        (st, work, home, desk)
    }

    #[test]
    fn a_locked_space_shows_no_page_until_it_is_unlocked() {
        let vp = Viewport { x: 0.0, y: 0.0, w: 1000.0, h: 700.0 };
        let (mut st, work, home, desk) = with_locked_work();
        let mut unlocked = std::collections::HashSet::new();
        // As it is right after locking, and when Lens starts with that space in front.
        assert!(shown(&st, &unlocked, vp).is_empty());
        let mate = st.open_tab("https://mate.test", Some(&work), None, 3).unwrap();
        st.split_with(&desk, &mate).unwrap();
        assert!(shown(&st, &unlocked, vp).is_empty(), "a split makes no page either");
        // With the new-tab page in front there is no tab, but the space is still locked.
        st.active_tab = None;
        assert!(st.front_locked(&unlocked));
        // Another space is not affected.
        st.activate(&home, 4).unwrap();
        assert_eq!(shown(&st, &unlocked, vp), vec![(home, vp)]);
        // Unlocked: the same tabs come back.
        st.activate(&desk, 5).unwrap();
        unlocked.insert(work);
        assert_eq!(shown(&st, &unlocked, vp).len(), 2);
    }

    #[test]
    fn clearing_covers_every_space_and_names_the_locked_ones() {
        let (mut st, work, home, _) = with_locked_work();
        st.add_space("Asleep");
        st.add_space("Never opened");
        let used = |p: &str| p != st.spaces[3].profile;
        let by = |unlocked: &std::collections::HashSet<String>| clear_plan(&st, unlocked, |t| t == home, used).into_iter().map(|(s, b)| (s.name, b)).collect::<Vec<_>>();
        let mut unlocked = std::collections::HashSet::new();
        let plan = by(&unlocked);
        assert_eq!(plan[0], ("Personal".into(), ClearBy::Page(home.clone())));
        assert_eq!(plan[1], ("Work".into(), ClearBy::Locked));
        assert_eq!(plan[2], ("Asleep".into(), ClearBy::Blank));
        assert_eq!(plan[3], ("Never opened".into(), ClearBy::Nothing));
        unlocked.insert(work);
        assert_eq!(by(&unlocked)[1].1, ClearBy::Blank);
    }

    #[test]
    fn a_tab_on_screen_is_never_put_to_sleep() {
        let mut st = BrowserState::default();
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        let b = st.open_tab("https://b.test", None, None, 2).unwrap();
        let c = st.open_tab("https://c.test", None, None, 3).unwrap();
        st.activate(&a, 4).unwrap();
        assert!(on_screen(&st, &a));
        assert!(!on_screen(&st, &b) && !on_screen(&st, &c));
        // Picked while the sleep pass was still asking the page: it is on screen now.
        st.activate(&b, 5).unwrap();
        assert!(on_screen(&st, &b) && !on_screen(&st, &a));
        st.split_with(&b, &c).unwrap();
        assert!(on_screen(&st, &c), "the other side of the split shows too");
        st.active_tab = None;
        assert!(!on_screen(&st, &b));
    }

    fn runtime(state: BrowserState) -> Runtime {
        Runtime {
            state,
            history: History::default(),
            history_dirty: false,
            views: HashMap::new(),
            window: None,
            viewport: Viewport { x: 0.0, y: 0.0, w: 1.0, h: 1.0 },
            overlay: false,
            downloads: vec![],
            extra_block: vec![],
            glance: None,
            glance_profile: String::new(),
            unlocked: Default::default(),
            placed: vec![],
            pip_tab: None,
            full_tab: None,
            full_was_fullscreen: false,
            crashed: Default::default(),
            finishing: HashMap::new(),
            closing: false,
            next_nonce: 1,
            next_download: 1,
        }
    }

    fn file(id: u64, tab: Option<&str>, state: &str) -> Download {
        Download { id, url: format!("https://a.test/{id}.zip"), path: None, state: state.into(), started_ms: 1, progress: None, error: None, tab: tab.map(str::to_string) }
    }

    #[test]
    fn a_download_belongs_to_the_page_that_started_it() {
        let mut list = vec![file(1, Some("t1"), "downloading"), file(2, Some("t2"), "done"), file(3, None, "downloading"), file(4, Some("t4"), "downloading")];
        assert!(is_downloading(&list, "t1") && is_downloading(&list, "t4"));
        assert!(!is_downloading(&list, "t2"), "finished");
        assert!(downloads_ended(&mut list, |t| t == "t1"));
        assert!(!downloads_ended(&mut list, |t| t == "t1"), "said once");
        assert_eq!(list.iter().map(|d| d.state.as_str()).collect::<Vec<_>>(), ["failed", "done", "downloading", "downloading"]);
        // Lens's own saves (a video, a transcript) don't live in the window.
        let mut r = runtime(BrowserState::default());
        r.downloads = list;
        r.closing = true;
        forget_window(&mut r);
        assert!(!r.closing);
        assert_eq!(r.downloads.iter().map(|d| d.state.as_str()).collect::<Vec<_>>(), ["failed", "done", "downloading", "failed"]);
        // The page's id is only for this run: it is never written or sent.
        assert!(!serde_json::to_string(&r.downloads).unwrap().contains("t4"));
    }

    #[test]
    fn the_pages_get_one_tab_for_one_tab_and_no_loose_archive() {
        let mut st = BrowserState::default();
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        let b = st.open_tab("https://b.test", None, None, 2).unwrap();
        let (loose, kept) = (st.open_tab("https://c.test", None, None, 3).unwrap(), st.open_tab("https://d.test", None, None, 4).unwrap());
        for t in [&loose, &kept] {
            st.tab_mut(t).unwrap().archived_ms = Some(5);
        }
        st.tab_mut(&kept).unwrap().folder_id = Some("f".into());
        st.active_tab = Some(b.clone());
        let ids: Vec<String> = for_pages(&st).tabs.iter().map(|t| t.id.clone()).collect();
        assert_eq!(ids, [a.clone(), b.clone(), kept], "an archived tab goes only when a folder keeps it");
        assert_eq!(st.tabs.len(), 4, "nothing is forgotten");
        assert_eq!(change_of(&st, &a).unwrap().bookmarked, None, "a tab behind says nothing about the star");
        let front = change_of(&st, &b).unwrap();
        assert_eq!((front.tab.id, front.bookmarked), (b, Some(false)));
        assert!(change_of(&st, "gone").is_none());
    }

    #[test]
    fn a_closed_window_leaves_nothing_pointing_into_it() {
        let mut st = BrowserState::default();
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        st.tab_mut(&a).unwrap().audible = true;
        let mut r = runtime(st);
        r.placed = vec![a.clone()];
        r.pip_tab = Some(a.clone());
        let closed = forget_window(&mut r);
        assert!(closed.is_empty(), "no webviews were open");
        assert!(r.placed.is_empty() && r.pip_tab.is_none() && r.glance.is_none() && r.window.is_none());
        let v = view_of(&r);
        assert!(!v.open && v.glance.is_none() && v.pip.is_none() && v.live.is_empty());
        let t = r.state.tab(&a).unwrap();
        assert!(t.life == TabLife::Sleeping && !t.audible);
    }

    #[test]
    fn a_tab_closed_while_its_page_was_being_made_keeps_no_webview() {
        let mut st = BrowserState::default();
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        let b = st.open_tab("https://b.test", None, None, 2).unwrap();
        let mut views: HashMap<String, u8> = HashMap::new();
        assert_eq!(adopt(&mut views, &mut st, &a, false, 1), None);
        assert!(views.contains_key(&a) && st.tab(&a).unwrap().life == TabLife::Live);
        // Closed (Ctrl+W right after Ctrl+T) before WebView2 had finished making its page.
        st.close_tab(&b);
        assert_eq!(adopt(&mut views, &mut st, &b, false, 2), Some(2), "handed back to be closed");
        assert!(!views.contains_key(&b), "no page left running without a tab");
        // Its space was locked meanwhile: the page goes, the tab stays.
        let c = st.open_tab("https://c.test", None, None, 3).unwrap();
        assert_eq!(adopt(&mut views, &mut st, &c, true, 3), Some(3));
        assert!(!views.contains_key(&c) && st.tab(&c).is_some());
    }

    #[test]
    fn a_page_that_died_out_of_sight_is_handed_back_to_close_outside_the_lock() {
        let mut st = BrowserState::default();
        let a = st.open_tab("https://a.test", None, None, 1).unwrap();
        let b = st.open_tab("https://b.test", None, None, 2).unwrap();
        st.activate(&a, 3).unwrap();
        let mut views: HashMap<String, u8> = HashMap::from([(a.clone(), 1), (b.clone(), 2)]);
        st.tab_mut(&a).unwrap().life = TabLife::Live;
        st.tab_mut(&b).unwrap().life = TabLife::Live;
        // On screen: nothing closes; the frame shows its crashed-tab page.
        assert_eq!(page_ended(&mut views, &mut st, &a, false), (true, None));
        assert!(views.contains_key(&a) && st.tab(&a).unwrap().life == TabLife::Live);
        // Out of sight: asleep (address and title kept), and the dead webview comes back.
        assert_eq!(page_ended(&mut views, &mut st, &b, false), (false, Some(2)));
        assert!(!views.contains_key(&b) && st.tab(&b).unwrap().life == TabLife::Sleeping);
        assert!(st.tab(&b).unwrap().url.starts_with("https://b.test"));
        // Already gone (it went to sleep meanwhile): nothing to close.
        assert_eq!(page_ended(&mut views, &mut st, &b, false), (false, None));
        // The whole engine ended: the webview on screen can't load anything again, so it goes too.
        assert_eq!(page_ended(&mut views, &mut st, &a, true), (true, Some(1)));
        assert!(!views.contains_key(&a) && st.tab(&a).unwrap().url.starts_with("https://a.test"));
    }

    #[test]
    fn a_crashed_tab_waits_for_the_person() {
        let me = include_str!("host.rs");
        let layout = &me[me.find("\npub fn layout(").unwrap()..me.find("\npub fn on_screen(").unwrap()];
        assert!(layout.contains("!r.crashed.contains(id)"), "a page that ends its engine every time can't loop");
        let nav = include_str!("../commands/browser.rs");
        let first = |of: &str, a: &str, b: &str| {
            let body = &nav[nav.find(of).unwrap()..];
            body.find(a).unwrap_or(usize::MAX) < body.find(b).unwrap()
        };
        assert!(first("fn browser_history_nav(", "host::revive(&app, tab.as_deref(), None)", "view.reload()"), "Reload makes a new page when the old one can't load");
        assert!(first("fn browser_navigate(", "host::revive(&app, None, Some(&url))", "view.navigate(parsed)"), "so does a new address");
    }

    #[test]
    fn site_buttons_ride_in_the_page_agent_script() {
        assert!(SITE_ACTIONS.contains("window.__lensSitePort"));
        assert!(SITE_ACTIONS.contains("{ mode: \"closed\" }"));
        assert!(!SITE_ACTIONS.contains("title="), "tooltips are pills, never native titles");
        assert!(PAGE_AGENT.contains("delete W.__lensSitePort"));
        assert!(MARKS_LOGIC.contains("siteButtons"));
    }

    #[test]
    fn after_load_is_one_round_trip_and_settle_only_when_needed() {
        // The page agent answers the combined ops (one script round trip after each load).
        let agent = page_agent_script();
        assert!(agent.contains("handlers.afterLoad") && agent.contains("handlers.settle"));
        assert_eq!(settle_op(100, 0.0), None, "nothing to set: no second trip");
        assert_eq!(settle_op(150, 0.0), Some(json!({ "op": "settle", "volume": 150 })));
        assert_eq!(settle_op(100, 420.0), Some(json!({ "op": "settle", "y": 420.0 })));
        assert_eq!(settle_op(0, 10.0), Some(json!({ "op": "settle", "volume": 0, "y": 10.0 })));
    }

    #[test]
    fn only_the_tabs_own_page_ending_counts_as_a_crash() {
        use super::super::page_events::page_gone;
        assert!(page_gone(0), "browser process exited");
        assert!(page_gone(1), "the page's renderer exited");
        assert!(!page_gone(2), "unresponsive: may come back");
        assert!(!page_gone(3), "a frame's renderer: the engine shows its own sad frame");
        assert!(!page_gone(6), "GPU: the engine restarts it");
    }

    #[test]
    fn page_agent_is_bundled_and_hardened() {
        assert!(PAGE_AGENT.contains("configurable: false"));
        assert!(PAGE_AGENT.contains("{ __proto__: null, mode: \"closed\" }"));
        assert!(PAGE_AGENT.contains("Lens never types passwords"));
    }
}
