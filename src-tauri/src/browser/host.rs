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
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Webview, WebviewBuilder, WebviewUrl, Window, WindowEvent};

use super::filter;
use super::model::{clip, BrowserState, History, Tab, TabLife};
use super::store;

pub const FRAME_LABEL: &str = "browser";
pub const UI_LABEL: &str = "browser-ui";
/// The Glance preview borrows a tab id for its webview and its per-tab notes.
const GLANCE_ID: &str = "glance";
pub const EVT_STATE: &str = "lens://browser/state";
pub const EVT_DOWNLOADS: &str = "lens://browser/downloads";
/// The engine says the page in a tab on screen has gone (its renderer or the browser process
/// ended): the frame shows its crashed-tab page at once instead of guessing from failed polls.
pub const EVT_TAB_CRASHED: &str = "lens://browser/tab-crashed";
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
        "window.__LENS_MARKS_HOST = {{ settings: {{ on: true, adapters: [\"x\", \"youtube\", \"github\", \"reddit\", \"hn\", \"media\", \"images\", \"models\", \"code\", \"files\"] }} }};\n{MARKS_LOGIC}\n{MARKS_SCRIPT}"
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

/// A rounded hole in the page, in frame coordinates: what the frame draws there shows through.
#[derive(Debug, Clone, Copy, Serialize, serde::Deserialize, PartialEq)]
pub struct Hole {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    /// Corner radius.
    pub r: f64,
}

/// The most downloads the list keeps.
pub const DOWNLOADS_CAP: usize = 200;

#[derive(Debug, Clone, Default, Serialize, serde::Deserialize, PartialEq)]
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
    /// Bytes on this PC so far, and in all when the site said.
    #[serde(default)]
    pub received: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total: Option<u64>,
    /// Bytes a second while it runs.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub speed: Option<f64>,
    /// Waiting for the person to resume it (`state` stays "downloading").
    #[serde(default)]
    pub paused: bool,
    /// Pause works on it (the engine runs it, not Lens).
    #[serde(default)]
    pub pausable: bool,
    /// Stopped by the person (`state` is "failed").
    #[serde(default)]
    pub canceled: bool,
    /// Stopped by itself, and can carry on from where it was.
    #[serde(default)]
    pub resumable: bool,
    /// Open it once it is in.
    #[serde(default)]
    pub open_when_done: bool,
    /// Lens fetched it itself: "link" (Save link as, Save image) or "video". Empty: the engine did.
    #[serde(default)]
    pub by: String,
    /// When it finished or stopped.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_ms: Option<u64>,
}

pub struct Runtime {
    pub state: BrowserState,
    pub history: History,
    pub history_dirty: bool,
    pub views: HashMap<String, Webview>,
    pub window: Option<Window>,
    pub viewport: Viewport,
    pub overlay: bool,
    /// Where a frame pop-out shows through the page (downloads). The page stays live around it.
    pub holes: Vec<Hole>,
    pub downloads: Vec<Download>,
    pub extra_block: Vec<String>,
    /// The Glance preview (a link opened over the page), if one is showing.
    pub glance: Option<(String, Webview)>,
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
    next_nonce: u64,
    next_download: u64,
}

static RT: OnceLock<Mutex<Runtime>> = OnceLock::new();

pub fn rt() -> MutexGuard<'static, Runtime> {
    RT.get_or_init(|| {
        let state = store::load_state_from(&store::state_path());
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
            holes: vec![],
            downloads: store::load_downloads_from(&store::downloads_path()),
            extra_block: vec![],
            glance: None,
            unlocked: Default::default(),
            placed: vec![],
            pip_tab: None,
            full_tab: None,
            full_was_fullscreen: false,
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
    /// The Lens Browser window is open (its Dock pin shows the running mark; DESIGN.md §3.8).
    pub open: bool,
}

pub fn view_of(r: &Runtime) -> BrowserView {
    let active_url = r.state.active_tab.as_deref().and_then(|t| r.state.tab(t)).map(|t| t.url.clone()).unwrap_or_default();
    BrowserView {
        bookmarked: r.state.is_bookmarked(&active_url),
        live: r.views.keys().cloned().collect(),
        downloads: r.downloads.clone(),
        unlocked: r.unlocked.iter().cloned().collect(),
        glance: r.glance.as_ref().map(|(u, _)| u.clone()),
        pip: r.pip_tab.clone(),
        open: r.window.is_some(),
        state: r.state.clone(),
    }
}

pub fn emit_state(app: &AppHandle) {
    let v = {
        let mut r = rt();
        r.state.settle();
        view_of(&r)
    };
    let _ = app.emit(EVT_STATE, v);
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
    let size = path.as_deref().and_then(|p| std::fs::metadata(p).ok()).map(|m| m.len());
    let ended_ms = path.is_some().then(now);
    r.downloads.insert(0, Download { id, url: url.to_string(), path, state: state.into(), started_ms: now(), received: size.unwrap_or(0), total: size, ended_ms, ..Default::default() });
    r.downloads.truncate(DOWNLOADS_CAP);
    save_downloads(&r);
    let list = r.downloads.clone();
    drop(r);
    let _ = app.emit(EVT_DOWNLOADS, list);
    id
}

/// Changes one download in the list and tells the UI.
pub fn download_update(app: &AppHandle, id: u64, f: impl FnOnce(&mut Download)) {
    let mut r = rt();
    let Some(d) = r.downloads.iter_mut().find(|d| d.id == id) else { return };
    f(d);
    // Lens's own downloads say only how they went; the list also shows when, and how big.
    if d.state != "downloading" && d.ended_ms.is_none() {
        d.ended_ms = Some(now());
        if let (0, Some(m)) = (d.received, d.path.as_deref().and_then(|p| std::fs::metadata(p).ok()).filter(|_| d.state == "done")) {
            d.received = m.len();
            d.total = Some(m.len());
        }
    }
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
    if let Some(w) = rt().window.clone() {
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
    window.on_window_event(move |e| {
        // Closing the window stops its downloads: the person says first, as in Chrome.
        if let WindowEvent::CloseRequested { api, .. } = e {
            if !super::downloads::may_close() {
                api.prevent_close();
                let _ = app2.emit(super::downloads::EVT_LEAVING, super::downloads::at_stake());
            }
        }
        if matches!(e, WindowEvent::Destroyed) {
            crate::app::watcher::set_own_app_window(frame_hwnd, false);
            on_frame_closed(&app2);
        }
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
    super::downloads::window_gone(&mut r.downloads);
    save_downloads(&r);
    save(&r);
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
pub(super) fn adopt<V>(views: &mut HashMap<String, V>, state: &mut BrowserState, tab_id: &str, view: V) -> Option<V> {
    match state.tab_mut(tab_id) {
        Some(t) => {
            t.life = TabLife::Live;
            views.insert(tab_id.to_string(), view);
            None
        }
        None => Some(view),
    }
}

/// A page's process ended. On screen (None): the tab stays, for the crashed-tab page. Out of
/// sight: the tab is marked asleep and its dead webview handed back, for the caller to close
/// once the runtime lock is released (closing waits for the main thread, and the main thread's
/// page callbacks and sync commands wait for this lock).
pub(super) fn failed_out_of_sight<V>(views: &mut HashMap<String, V>, state: &mut BrowserState, tab_id: &str) -> Option<Option<V>> {
    if on_screen(state, tab_id) {
        return None;
    }
    let dead = views.remove(tab_id);
    if dead.is_some() {
        state.mark_sleeping(tab_id, None);
    }
    Some(dead)
}

/// WebView2's switches for tab pages when `LENS_BENCH_CDP` names a port: the engine's usual ones
/// (what Tauri passes when nothing is set) plus a DevTools port. None otherwise, so ordinary runs
/// keep Tauri's defaults byte for byte.
pub fn bench_browser_args(port: Option<&str>) -> Option<String> {
    let port: u16 = port?.trim().parse().ok().filter(|p| *p >= 1024)?;
    Some(format!("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --remote-debugging-port={port}"))
}

fn view_label(tab_id: &str) -> String {
    format!("tab-{tab_id}")
}

fn spawn_view(app: &AppHandle, window: &Window, tab: &Tab, profile: &str, vp: Viewport, hidden: bool) -> Result<Webview, String> {
    let url: tauri::Url = tab.url.parse().map_err(|_| "That address isn't a valid URL.".to_string())?;
    let extra = rt().extra_block.clone();
    let block_on = rt().state.settings.block_trackers;
    let tab_id = tab.id.clone();
    let app_load = app.clone();
    let tab_load = tab_id.clone();
    let marks_on = rt().state.settings.page_marks;
    let prefs = rt().state.settings.prefs.clone();
    let mut builder = WebviewBuilder::new(view_label(&tab.id), WebviewUrl::External(url))
        .data_directory(store::profile_dir(profile))
        .initialization_script(page_agent_script());
    // The head-to-head test against Chrome (tools/perf/vs-chrome.mjs) reads pages over the
    // DevTools protocol, the same way it reads Chrome. Only when Lens was started for it.
    if let Some(args) = bench_browser_args(std::env::var("LENS_BENCH_CDP").ok().as_deref()) {
        builder = builder.additional_browser_args(&args);
    }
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
    let builder = builder
        // target=_blank, window.open, Ctrl or middle click: a Lens tab, never the engine's window.
        // A window the page gives a size ("Sign in with Google", PayPal…) opens as a real
        // pop-up that stays connected to the page, so the sign-in reaches the site (popup.rs).
        .on_new_window(move |u, features| {
            let (ctrl, shift) = super::page_events::keys_held();
            if super::popup::wants_popup(features.size().is_some(), u.as_str(), ctrl || shift) {
                if let Some(window) = super::popup::open(&app_new, &u, features) {
                    return tauri::webview::NewWindowResponse::Create { window };
                }
            }
            super::page_events::new_window(&app_new, &tab_new, u.as_str(), by_person_new.load(std::sync::atomic::Ordering::Relaxed));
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
                        std::thread::spawn(move || {
                            if let (Some(view), Ok(to)) = (app.get_webview(&label), secure.parse::<tauri::Url>()) {
                                let _ = view.navigate(to);
                            }
                        });
                        return false;
                    }
                }
            }
            let ok = !(block_on && filter::is_blocked(u.as_str(), &extra));
            if ok {
                // The page's own requests are judged against this page from now on.
                super::blocklist::page_started(&tab_nav, u.as_str());
            }
            ok
        })
        .on_page_load(move |view, payload| match payload.event() {
            // A new document (WebView2 ContentLoading): hide ad boxes before the page paints much.
            PageLoadEvent::Started => {
                let url = payload.url().to_string();
                std::thread::spawn(move || {
                    if let Some(css) = super::blocklist::cosmetic_for(&url) {
                        let _ = eval_op(&view, json!({ "op": "cosmetic", "css": css }), Duration::from_secs(2));
                    }
                });
            }
            PageLoadEvent::Finished => {
                let url = payload.url().to_string();
                let app = app_load.clone();
                let tab = tab_load.clone();
                std::thread::spawn(move || after_load(&app, &tab, &url, view));
            }
        });
    let (pos, size) = if hidden { (LogicalPosition::new(-20000.0, 0.0), LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0))) } else { (LogicalPosition::new(vp.x, vp.y), LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0))) };
    let view = window.add_child(builder, pos, size).map_err(|e| e.to_string())?;
    // Settings: JavaScript, passwords and forms, pinch and swipe, unsafe-site check, tracking level.
    super::prefs::win::apply(&view, super::prefs::EnginePrefs::of(&prefs));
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
    // Where each download goes, how far along it is, and "Ask where to save each file".
    super::downloads::attach(app, &view, tab_id.clone());
    if (tab.zoom - 1.0).abs() > 0.001 {
        let _ = view.set_zoom(tab.zoom);
    }
    raise_resize_borders(window);
    Ok(view)
}

/// Lists a download that has just started. Returns its id.
#[cfg_attr(not(windows), allow(dead_code))]
pub(super) fn record_download(app: &AppHandle, url: &str, path: &std::path::Path) -> u64 {
    let mut r = rt();
    let id = r.next_download;
    r.next_download += 1;
    r.downloads.insert(0, Download { id, url: url.to_string(), path: Some(path.display().to_string()), state: "downloading".into(), started_ms: now(), pausable: true, ..Default::default() });
    r.downloads.truncate(DOWNLOADS_CAP);
    save_downloads(&r);
    let list = r.downloads.clone();
    drop(r);
    let _ = app.emit(EVT_DOWNLOADS, list);
    id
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
    emit_state(app);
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
    let locked = r.state.spaces.iter().any(|s| s.id == r.state.active_space && s.locked && !r.unlocked.contains(&s.id));
    let place = placements(&r.state, r.viewport);
    let full = r.full_tab.clone().filter(|t| r.views.contains_key(t));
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
    let Some(first) = plan() else { return Ok(()) };
    // 1. Create the webviews the placement needs. Creating one waits for WebView2 (tens to
    //    hundreds of ms), so the frame UI may change the overlay or the area meanwhile.
    let need_spawn: Vec<(Tab, String)> = {
        let r = rt();
        first
            .place
            .iter()
            .filter(|(id, _)| !r.views.contains_key(id))
            .filter_map(|(id, _)| r.state.tab(id).cloned())
            .map(|t| {
                let profile = r.state.spaces.iter().find(|s| s.id == t.space_id).map(|s| s.profile.clone()).unwrap_or_else(|| "default".into());
                (t, profile)
            })
            .collect()
    };
    let mut spawn_err = None;
    for (tab, profile) in need_spawn {
        // Reopened while it was still downloading: its page never went away.
        if let Some(view) = super::downloads::unpark(&tab.id) {
            let orphan = {
                let mut r = rt();
                let r = &mut *r;
                adopt(&mut r.views, &mut r.state, &tab.id, view)
            };
            if let Some(view) = orphan {
                let _ = view.close();
            }
            continue;
        }
        let at = first.place.iter().find(|(id, _)| *id == tab.id).map(|(_, v)| *v).unwrap_or(first.vp);
        let hidden = rt().overlay || first.locked;
        let started = std::time::Instant::now();
        match spawn_view(app, &first.window, &tab, &profile, at, hidden) {
            Ok(view) => {
                // New-tab cost Lens adds before the engine starts loading (docs/BENCHMARKS.md).
                eprintln!("[Lens UI] browser: tab {} webview ready in {} ms", tab.id, started.elapsed().as_millis());
                let orphan = {
                    let mut r = rt();
                    let r = &mut *r;
                    adopt(&mut r.views, &mut r.state, &tab.id, view)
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
    // A page in its own full screen covers the frame, pop-outs included: nothing is cut out of it.
    let holes = {
        let r = rt();
        if r.full_tab.is_some() { Vec::new() } else { r.holes.clone() }
    };
    if let Some(g) = &glance {
        if overlay || locked {
            let _ = g.hide();
        } else {
            let _ = g.set_position(LogicalPosition::new(vp.x, vp.y));
            let _ = g.set_size(LogicalSize::new(vp.w.max(1.0), vp.h.max(1.0)));
            pierce(g, vp, &holes);
            let _ = g.show();
        }
    }
    // Move and size before showing, so a page never flashes at its old place.
    for (id, view) in views {
        match place.iter().find(|(p, _)| *p == id) {
            Some((_, at)) if !overlay && glance.is_none() && !locked => {
                // A frozen tab gets its memory back before it shows (showing resumes it).
                super::freeze::thaw(&id, &view);
                let _ = view.set_position(LogicalPosition::new(at.x, at.y));
                let _ = view.set_size(LogicalSize::new(at.w.max(1.0), at.h.max(1.0)));
                pierce(&view, *at, &holes);
                let _ = view.show();
            }
            _ => {
                let _ = view.hide();
            }
        }
    }
    spawn_err.map_or(Ok(()), Err)
}

/// `holes` as they fall on a page placed at `at`: left, top, right, bottom and corner size in the
/// page window's own physical pixels. Holes that miss the page are left out.
pub fn holes_in(at: Viewport, holes: &[Hole], scale: f64) -> Vec<(i32, i32, i32, i32, i32)> {
    let px = |v: f64| (v * scale).round() as i32;
    holes
        .iter()
        .filter(|h| h.w > 0.0 && h.h > 0.0 && h.x < at.x + at.w && h.x + h.w > at.x && h.y < at.y + at.h && h.y + h.h > at.y)
        .map(|h| (px(h.x - at.x), px(h.y - at.y), px(h.x - at.x + h.w), px(h.y - at.y + h.h), px(h.r * 2.0)))
        .collect()
}

/// Cuts `holes` out of a page's window, so a pop-out the frame draws there shows and takes clicks
/// while the page keeps playing and scrolling around it (hiding the page under a still froze it).
#[cfg(windows)]
fn pierce(view: &Webview, at: Viewport, holes: &[Hole]) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, SetWindowRgn, HRGN, RGN_DIFF};
    static PIERCED: Mutex<Vec<String>> = Mutex::new(Vec::new());
    let label = view.label().to_string();
    {
        // A page that was never cut has nothing to mend.
        let mut p = PIERCED.lock().unwrap_or_else(|e| e.into_inner());
        let was = p.contains(&label);
        if holes.is_empty() {
            if !was {
                return;
            }
            p.retain(|l| *l != label);
        } else if !was {
            p.push(label);
        }
    }
    let scale = view.window().scale_factor().unwrap_or(1.0);
    let cuts = holes_in(at, holes, scale);
    let _ = view.with_webview(move |pv| {
        let mut parent = Default::default();
        // SAFETY: plain Win32 calls on this page's own window. Windows owns a region once it is set.
        unsafe {
            if pv.controller().ParentWindow(&mut parent).is_err() {
                return;
            }
            let hwnd = HWND(parent.0 as _);
            if cuts.is_empty() {
                let _ = SetWindowRgn(hwnd, HRGN::default(), true);
                return;
            }
            // Far larger than any page, so it needs no change when the page grows.
            let page = CreateRectRgn(0, 0, 32_000, 32_000);
            for (l, t, r, b, round) in cuts {
                let hole = CreateRoundRectRgn(l, t, r + 1, b + 1, round, round);
                let _ = CombineRgn(page, page, hole, RGN_DIFF);
                let _ = DeleteObject(hole);
            }
            if SetWindowRgn(hwnd, page, true) == 0 {
                let _ = DeleteObject(page);
            }
        }
    });
}
#[cfg(not(windows))]
fn pierce(_view: &Webview, _at: Viewport, _holes: &[Hole]) {}

/// True while a tab is in the content area: the active tab, or the other side of its split.
pub fn on_screen(state: &BrowserState, tab_id: &str) -> bool {
    state.active_tab.as_deref() == Some(tab_id) || state.active_tab.as_deref().is_some_and(|a| state.split_mates(a).iter().any(|m| m == tab_id))
}

/// Closes the webviews of tabs that should sleep (keeps URL, title, zoom and scroll).
pub fn sleep_tabs(app: &AppHandle, ids: &[String]) {
    let views: Vec<(String, Webview)> = {
        let r = rt();
        // The tab playing in the mini player stays awake (even muted).
        ids.iter().filter(|id| r.pip_tab.as_deref() != Some(id.as_str())).filter_map(|id| r.views.get(id).map(|v| (id.clone(), v.clone()))).collect()
    };
    if views.is_empty() {
        return;
    }
    for (id, view) in views {
        // Its file is still coming in: sleep would stop it.
        if super::downloads::busy(&id) {
            continue;
        }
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
/// * On screen: the frame shows its crashed-tab page now (it used to wait for eight failed
///   300 ms polls, 2.4 s or more, and a busy page could look dead).
/// * Out of sight: the dead webview is closed and the tab marked asleep, keeping its address and
///   title, so picking it later opens the page fresh, like Chrome's reload of a crashed
///   background tab. Nothing shows.
pub fn engine_failed(app: &AppHandle, tab_id: &str) {
    let app = app.clone();
    let id = tab_id.to_string();
    std::thread::spawn(move || {
        let shown = {
            let _one = LAYOUT.lock().unwrap_or_else(|e| e.into_inner());
            let dead = {
                let mut r = rt();
                if r.window.is_none() {
                    return;
                }
                let r = &mut *r;
                failed_out_of_sight(&mut r.views, &mut r.state, &id)
            };
            // The runtime lock is released here (the locking rule at the top of this file).
            match dead {
                None => true,
                Some(view) => {
                    if let Some(view) = view {
                        let _ = view.close();
                    }
                    false
                }
            }
        };
        if shown {
            crate::tester::log("warn", "browser", &format!("tab {id}: the page's process ended (shown)"));
            let _ = app.emit(EVT_TAB_CRASHED, json!({ "tab": id }));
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
                    let archive = r.state.archive_candidates(now());
                    if !archive.is_empty() {
                        r.state.archive(&archive, now());
                        save(&r);
                        archived = true;
                    }
                    let live: Vec<String> = r.views.keys().cloned().collect();
                    let mut ids: Vec<String> = r.state.sleep_candidates(now()).into_iter().filter(|i| live.contains(i)).collect();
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
    let view = spawn_view(app, &window, &tab, &profile, vp, false)?;
    rt().glance = Some((url.to_string(), view));
    layout(app)
}

pub fn close_glance() {
    let g = rt().glance.take();
    if let Some((_, v)) = g {
        let _ = v.close();
        super::titles::gone(GLANCE_ID);
        super::secure::gone(GLANCE_ID);
        super::blocklist::tab_gone(GLANCE_ID);
    }
}

pub fn close_view(tab_id: &str) {
    let view = rt().views.remove(tab_id);
    if let Some(v) = view {
        // Still downloading: the page waits out of sight until the file is in.
        if !super::downloads::park(tab_id, &v) {
            let _ = v.close();
        }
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
    std::thread::spawn(move || {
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
        "(function(){{try{{return window.__lensAgent?window.__lensAgent.run({nonce},{cmd}):JSON.stringify({{nonce:{nonce},ok:false,error:'agent_missing'}});}}catch(e){{return JSON.stringify({{nonce:{nonce},ok:false,error:String(e)}});}}}})()"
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
    fn holes_are_measured_from_the_page_in_physical_pixels() {
        let page = Viewport { x: 200.0, y: 100.0, w: 800.0, h: 600.0 };
        let hole = |x: f64, y: f64| Hole { x, y, w: 360.0, h: 400.0, r: 12.0 };
        assert_eq!(holes_in(page, &[hole(600.0, 80.0)], 1.0), [(400, -20, 760, 380, 24)]);
        assert_eq!(holes_in(page, &[hole(600.0, 80.0)], 1.5), [(600, -30, 1140, 570, 36)]);
        // Beside the page, touching its edge, or empty: nothing to cut.
        assert!(holes_in(page, &[hole(1000.0, 100.0), hole(-160.0, 100.0), Hole { w: 0.0, ..hole(600.0, 100.0) }], 1.0).is_empty());
    }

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
        assert_eq!(bench_browser_args(None), None);
        assert_eq!(bench_browser_args(Some("")), None);
        assert_eq!(bench_browser_args(Some("80")), None, "privileged ports are refused");
        assert_eq!(bench_browser_args(Some("x")), None);
        let a = bench_browser_args(Some("9340")).unwrap();
        assert!(a.ends_with("--remote-debugging-port=9340") && a.contains("msSmartScreenProtection"));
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
            holes: vec![],
            downloads: vec![],
            extra_block: vec![],
            glance: None,
            unlocked: Default::default(),
            placed: vec![],
            pip_tab: None,
            full_tab: None,
            full_was_fullscreen: false,
            next_nonce: 1,
            next_download: 1,
        }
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
        assert_eq!(adopt(&mut views, &mut st, &a, 1), None);
        assert!(views.contains_key(&a) && st.tab(&a).unwrap().life == TabLife::Live);
        // Closed (Ctrl+W right after Ctrl+T) before WebView2 had finished making its page.
        st.close_tab(&b);
        assert_eq!(adopt(&mut views, &mut st, &b, 2), Some(2), "handed back to be closed");
        assert!(!views.contains_key(&b), "no page left running without a tab");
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
        assert_eq!(failed_out_of_sight(&mut views, &mut st, &a), None);
        assert!(views.contains_key(&a) && st.tab(&a).unwrap().life == TabLife::Live);
        // Out of sight: asleep (address and title kept), and the dead webview comes back.
        assert_eq!(failed_out_of_sight(&mut views, &mut st, &b), Some(Some(2)));
        assert!(!views.contains_key(&b) && st.tab(&b).unwrap().life == TabLife::Sleeping);
        assert!(st.tab(&b).unwrap().url.starts_with("https://b.test"));
        // Already gone (it went to sleep meanwhile): nothing to close.
        assert_eq!(failed_out_of_sight(&mut views, &mut st, &b), Some(None));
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
        assert!(PAGE_AGENT.contains("attachShadow({ mode: \"closed\" })"));
        assert!(PAGE_AGENT.contains("Lens never types passwords"));
    }
}
