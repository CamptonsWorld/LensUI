//! Lens Browser commands (docs/LENS_BROWSER.md). Called by the browser UI ("browser-ui") and by
//! Lens Command ("Open in Lens Browser"). Pages never get IPC; they are reached only through the
//! page agent (`browser::host::eval_op`).
//!
//! Commands that create, move or evaluate webviews are `async`, so they run off the main thread
//! and can wait for page replies without blocking the UI.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::AppHandle;

use crate::browser::gating::{self, Capabilities, Decision, PageAction, Risk};
use crate::browser::host::{self, rt, BrowserView, Download, Viewport};
use crate::browser::model::{classify_address, Address, BrowserSettings, HistoryEntry};
use crate::browser::profiles;
use crate::keep::file::{self, Copies, Rule};

use crate::blocking::run_blocking_res as blocking;

fn changed(app: &AppHandle) -> Result<BrowserView, String> {
    host::layout(app)?;
    host::save(&rt());
    host::emit_state(app);
    Ok(host::view_of(&rt()))
}

/// Opens the Lens Browser window, optionally with a page in a new tab.
#[tauri::command]
pub async fn browser_open(app: AppHandle, url: Option<String>, source: Option<String>) -> Result<BrowserView, String> {
    // The app the link came from, for link rules: the caller says, or the window in front.
    let source = source.or_else(foreground_app);
    blocking(move || {
        host::ensure_window(&app)?;
        host::start_maintenance(app.clone());
        if let Some(u) = url.filter(|u| !u.trim().is_empty()) {
            let target = match classify_address(&u, &rt().state.settings.search_url) {
                Some(Address::Url(x)) | Some(Address::Search(x)) => x,
                _ => return Err("Lens Browser can only open web pages.".into()),
            };
            // Link rules: "links from Slack go to Work", "github.com goes to Code".
            let routed = {
                let r = rt();
                crate::browser::model::route_link(&r.state.settings.link_rules, &target, source.as_deref()).map(str::to_string)
            };
            match routed {
                Some(space) => {
                    rt().state.open_tab(&target, Some(&space), None, host::now())?;
                }
                None => {
                    let active = rt().state.active_tab.clone();
                    rt().state.open_tab(&target, None, active.as_deref(), host::now())?;
                }
            }
        } else if first_open_this_run() && apply_startup() {
            // Settings › Start-up: a new tab or chosen pages instead of where you left off.
        } else if rt().state.active_tab.is_none() {
            let t = rt().state.tabs.iter().max_by_key(|t| t.last_active_ms).map(|t| t.id.clone());
            if let Some(t) = t {
                rt().state.activate(&t, host::now())?;
            }
        }
        changed(&app)
    })
    .await
}

/// The Top Bar orb's click (Campton 2026-12-06): with Lens Browser in front, it goes back into the
/// orb (hidden, tabs kept); otherwise it opens, coming out of the orb when it was hidden. `orb_x`,
/// `orb_y` are the orb's centre in physical screen pixels. Returns whether it will be showing.
#[tauri::command]
pub async fn browser_orb_toggle(app: AppHandle, orb_x: Option<i32>, orb_y: Option<i32>) -> Result<bool, String> {
    use crate::browser::orb_motion;
    let orb = orb_x.zip(orb_y);
    let win = rt().window.clone();
    if let Some(w) = win.clone().filter(orb_motion::in_front) {
        orb_motion::suck_in(w, orb);
        return Ok(false);
    }
    let hidden = win.filter(|w| !w.is_visible().unwrap_or(true));
    if let Some(w) = &hidden {
        orb_motion::prepare_out(w, orb);
    }
    browser_open(app, None, None).await?;
    if let Some(w) = hidden {
        orb_motion::come_out(w, orb);
    }
    Ok(true)
}

/// Opens Lens Browser on its new-tab page, which is Home now: the old Dashboard window is retired
/// and every way of opening "the Dashboard" lands here (Campton 2026-12-06). Your tabs stay as
/// they are, in the sidebar; only the page in front becomes the new tab.
pub(crate) fn show_new_tab_page(app: &AppHandle) -> Result<BrowserView, String> {
    host::ensure_window(app)?;
    host::start_maintenance(app.clone());
    // Counts as this run's first open, so a later plain open doesn't re-apply Start-up over it.
    let _ = first_open_this_run();
    rt().state.active_tab = None;
    changed(app)
}

/// True once per run: the first time Lens Browser opens without a link.
fn first_open_this_run() -> bool {
    static DONE: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    !DONE.swap(true, std::sync::atomic::Ordering::Relaxed)
}

/// Settings › Start-up. Returns false for "continue where you left off" (nothing to do here).
fn apply_startup() -> bool {
    let (mode, pages) = {
        let r = rt();
        (r.state.settings.prefs.startup.clone(), r.state.settings.prefs.startup_pages.clone())
    };
    match mode.as_str() {
        "newtab" => {
            // No active tab: the frame shows the new-tab page. Your tabs stay in the sidebar.
            rt().state.active_tab = None;
            true
        }
        "pages" if !pages.is_empty() => {
            let mut first = None;
            for u in &pages {
                if let Ok(id) = rt().state.open_tab(u, None, None, host::now()) {
                    first.get_or_insert(id);
                }
            }
            if let Some(id) = first {
                let _ = rt().state.activate(&id, host::now());
            }
            true
        }
        _ => false,
    }
}

/// The program in front when a link arrives from outside (not Lens itself), lower-cased.
fn foreground_app() -> Option<String> {
    crate::win_windows::list_running_windows()
        .into_iter()
        .find(|w| w.is_focused)
        .map(|w| w.process_name.to_lowercase())
        .filter(|p| !p.is_empty() && !p.starts_with("lens-ui"))
}

/// Adds a link rule ("domain" | "contains" | "app" → space). Returns the browser view.
#[tauri::command]
pub async fn browser_link_rule_add(app: AppHandle, when: String, value: String, space: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.add_link_rule(&when, &value, &space)?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_link_rule_remove(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.settings.link_rules.retain(|r| r.id != id);
        changed(&app)
    })
    .await
}

/// The browser UI reports the colour its page ended up painting (and light or dark), so the next
/// window starts in it instead of WebView2's white (browser/boot_paint.rs). Anything that isn't
/// "#rrggbb" is ignored.
#[tauri::command]
pub fn browser_paint(page: String, tone: String) {
    if let Some(p) = crate::browser::boot_paint::clean(&page, &tone) {
        crate::browser::boot_paint::remember(p);
    }
}

/// The address Lens may hand to an outside AI app (Claude Code, through the chat's hand-off) for
/// a tab: nothing for banking pages, private Spaces or locked Spaces, under the same memory
/// settings as Lens Control's browser tools (`MemoryPolicy::may_share`). The title is never
/// handed over; it's the page's own words.
#[tauri::command]
pub fn browser_shareable_url(tab: String) -> Option<String> {
    let info = {
        let r = rt();
        r.state.tab(&tab).map(|t| {
            let space = r.state.spaces.iter().find(|s| s.id == t.space_id).map(|s| s.name.clone());
            (t.url.clone(), space, r.state.tab_locked(&t.id, &r.unlocked))
        })
    };
    let policy = crate::control::lens::grants().lock().unwrap_or_else(|e| e.into_inner()).memory.clone();
    shareable_url(info, &policy)
}

/// Pure: the tab's address when an AI app may see it. `info` is (address, Space name, locked).
pub fn shareable_url(info: Option<(String, Option<String>, bool)>, policy: &crate::control::grants::MemoryPolicy) -> Option<String> {
    let (url, space, locked) = info?;
    if locked || url.trim().is_empty() || !(url.starts_with("http://") || url.starts_with("https://")) {
        return None;
    }
    policy.may_share(&url, space.as_deref()).ok().map(|_| url)
}

#[tauri::command]
pub fn browser_state() -> BrowserView {
    host::view_of(&rt())
}

/// Whether the window is open, for a Dock that has just loaded; `lens://browser/open` tells it later.
#[tauri::command]
pub fn browser_is_open() -> bool {
    rt().window.is_some()
}

/// The UI reports where the page should be drawn (logical px inside the frame window).
#[tauri::command]
pub async fn browser_set_viewport(app: AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    blocking(move || {
        rt().viewport = Viewport { x: x.max(0.0), y: y.max(0.0), w: w.max(1.0), h: h.max(1.0) };
        host::layout(&app)
    })
    .await
}

/// Hides the page while a Lens menu or the address suggestions overlap it (child webviews
/// always draw above the frame UI).
#[tauri::command]
pub async fn browser_set_overlay(app: AppHandle, on: bool) -> Result<(), String> {
    blocking(move || {
        rt().overlay = on;
        host::layout(&app)
    })
    .await
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NavigateResult {
    pub view: Option<BrowserView>,
    /// Set when the input was an "ask": the UI routes it to the agent panel.
    pub ask: Option<String>,
}

/// Address bar: a URL, a search, or an "ask …" for the AI.
#[tauri::command]
pub async fn browser_navigate(app: AppHandle, input: String, new_tab: bool) -> Result<NavigateResult, String> {
    blocking(move || {
        let search = rt().state.settings.search_url.clone();
        let url = match classify_address(&input, &search) {
            None => return Ok(NavigateResult { view: None, ask: None }),
            Some(Address::Ask(q)) => {
                let ai = rt().state.settings.ai.clone();
                if ai.enabled && ai.ask_in_address_bar {
                    return Ok(NavigateResult { view: None, ask: Some(q) });
                }
                // AI is off: "ask …" is just a web search.
                search.replace("{q}", &crate::browser::model::urlencode(input.trim()))
            }
            Some(Address::Url(u)) | Some(Address::Search(u)) => u,
        };
        if !new_tab && host::revive(&app, None, Some(&url))? {
            return Ok(NavigateResult { view: Some(host::view_of(&rt())), ask: None });
        }
        let current = host::active_view();
        match current.filter(|_| !new_tab) {
            Some((id, view)) => {
                let parsed: tauri::Url = url.parse().map_err(|_| "That address isn't a valid URL.".to_string())?;
                view.navigate(parsed).map_err(|e| e.to_string())?;
                if let Some(t) = rt().state.tab_mut(&id) {
                    t.url = url.clone();
                }
            }
            None => {
                let active = rt().state.active_tab.clone();
                rt().state.open_tab(&url, None, active.as_deref(), host::now())?;
            }
        }
        Ok(NavigateResult { view: Some(changed(&app)?), ask: None })
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_activate(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.activate(&id, host::now())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_close(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        host::close_view(&id);
        rt().state.close_tab(&id);
        changed(&app)
    })
    .await
}

/// Opens a copy of a tab next to it.
#[tauri::command]
pub async fn browser_tab_duplicate(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.duplicate_tab(&id, host::now())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_move(app: AppHandle, id: String, index: usize, folder: Option<String>) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.move_tab(&id, index, folder.as_deref())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_pin(app: AppHandle, id: String, on: bool) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.set_pinned(&id, on)?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_mute(app: AppHandle, id: String, on: bool) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.tab_mut(&id).ok_or("Unknown tab.")?.muted = on;
        if let Ok((_, view)) = host::view_for(Some(&id)) {
            let _ = host::eval_op(&view, json!({ "op": "mute", "on": on }), Duration::from_secs(2));
        }
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_tab_sleep(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        if rt().state.active_tab.as_deref() == Some(id.as_str()) {
            return Err("The tab you're looking at can't sleep.".into());
        }
        if host::is_downloading(&rt().downloads, &id) {
            return Err("This tab is still downloading a file. It can sleep once that's done.".into());
        }
        host::sleep_tabs(&app, &[id]);
        Ok(host::view_of(&rt()))
    })
    .await
}

// ---- Tab tools (docs/plans/tab-tools.md): rename, reload one tab, volume, many tabs at once ----

/// Rename tab. An empty or missing name shows the page's own title again.
#[tauri::command]
pub async fn browser_tab_rename(app: AppHandle, id: String, name: Option<String>) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.rename_tab(&id, name.as_deref())?;
        changed(&app)
    })
    .await
}

/// Reloads one tab (the tab menu's Reload, and Reload every…). A sleeping tab is left asleep.
#[tauri::command]
pub async fn browser_tab_reload(app: AppHandle, id: String) -> Result<bool, String> {
    blocking(move || {
        let crashed = rt().crashed.contains(&id);
        if host::revive(&app, Some(&id), None)? {
            return Ok(true);
        }
        let Ok((_, view)) = host::view_for(Some(&id)) else { return Ok(false) };
        view.reload().map_err(|e| e.to_string())?;
        if crashed {
            host::emit_state(&app);
        }
        Ok(true)
    })
    .await
}

/// Sets a tab's volume, 0–300 %. Above 100 the page routes its sound through a gain stage.
#[tauri::command]
pub async fn browser_tab_volume(app: AppHandle, id: String, volume: u16) -> Result<BrowserView, String> {
    blocking(move || {
        let kept = rt().state.set_volume(&id, volume)?;
        if let Ok((_, view)) = host::view_for(Some(&id)) {
            let _ = host::eval_op(&view, json!({ "op": "volume", "pct": kept }), Duration::from_secs(2));
        }
        host::save(&rt());
        host::emit_state(&app);
        Ok(host::view_of(&rt()))
    })
    .await
}

/// Moves tabs to another space. Each sleeps first: a space has its own sign-ins, so the page
/// wakes in its new space's profile.
#[tauri::command]
pub async fn browser_tabs_to_space(app: AppHandle, ids: Vec<String>, space: String) -> Result<BrowserView, String> {
    blocking(move || {
        let moved = rt().state.move_to_space(&ids, &space)?;
        for id in &moved {
            host::close_view_now(&app, id);
        }
        changed(&app)
    })
    .await
}

/// Bookmarks several tabs at once. Returns how many were new.
#[tauri::command]
pub async fn browser_tabs_bookmark(app: AppHandle, ids: Vec<String>) -> Result<usize, String> {
    blocking(move || {
        let n = rt().state.bookmark_tabs(&ids, host::now());
        host::save(&rt());
        host::emit_state(&app);
        Ok(n)
    })
    .await
}

#[derive(Serialize)]
pub struct SavedFolder {
    view: BrowserView,
    folder: String,
    saved: usize,
}

/// "Save as a folder and close": the tabs go into a new folder, archived, in one step.
#[tauri::command]
pub async fn browser_tabs_save_folder(app: AppHandle, ids: Vec<String>, name: String) -> Result<SavedFolder, String> {
    blocking(move || {
        let (folder, saved) = {
            let mut r = rt();
            let space = ids.iter().find_map(|id| r.state.tab(id).map(|t| t.space_id.clone())).ok_or("No tabs to save.")?;
            r.state.save_as_folder(&space, &name, &ids, host::now())?
        };
        for id in &ids {
            host::close_view(id);
        }
        let view = changed(&app)?;
        Ok(SavedFolder { view, folder, saved })
    })
    .await
}

/// Brings a saved folder's tabs back into the pane, asleep.
#[tauri::command]
pub async fn browser_folder_reopen(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.reopen_folder(&id);
        changed(&app)
    })
    .await
}

/// Read aloud's page side: `readPrep` lists the readable blocks (from the selection when there
/// is one), `readMark` highlights one sentence with the CSS Custom Highlight API, `readClear`
/// removes it. Nothing in the page's DOM is changed.
#[tauri::command]
pub async fn browser_read_aloud(op: String, tab: Option<String>, block: Option<u32>, start: Option<u32>, end: Option<u32>) -> Result<Value, String> {
    blocking(move || {
        if !matches!(op.as_str(), "readPrep" | "readMark" | "readClear") {
            return Err("Unknown read aloud step.".into());
        }
        let (_, view) = host::view_for(tab.as_deref())?;
        host::eval_op(&view, json!({ "op": op, "block": block, "start": start, "end": end }), Duration::from_secs(4))
    })
    .await
}

/// back | forward | reload | stop, in the active tab unless `tab` names one.
#[tauri::command]
pub async fn browser_history_nav(app: AppHandle, action: String, tab: Option<String>) -> Result<(), String> {
    blocking(move || {
        if matches!(action.as_str(), "reload" | "hardReload") && host::revive(&app, tab.as_deref(), None)? {
            return Ok(());
        }
        let (_, view) = host::view_for(tab.as_deref())?;
        match action.as_str() {
            "reload" => view.reload().map_err(|e| e.to_string())?,
            // Ctrl+F5 and Ctrl+Shift+R: load again without the cache, as in Chrome.
            "hardReload" => hard_reload(&view)?,
            // F12, Ctrl+Shift+I/J/C pressed while the frame has focus.
            "devtools" => crate::browser::keys::open_devtools(&view),
            "back" | "forward" | "stop" => {
                host::eval_op(&view, json!({ "op": action }), Duration::from_secs(2))?;
            }
            _ => return Err("Unknown action.".into()),
        }
        host::emit_state(&app);
        Ok(())
    })
    .await
}

/// Reloads the page skipping the HTTP cache (the DevTools protocol works with the tools closed).
/// Also `lens_browser_reload` with `hard` (browser/agent_control.rs).
pub(crate) fn hard_reload(view: &tauri::Webview) -> Result<(), String> {
    #[cfg(windows)]
    {
        view.with_webview(|pv| {
            crate::failsafe::guard::ffi_guard("browser.hard_reload", (), || unsafe {
                use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;
                if let Ok(core) = pv.controller().CoreWebView2() {
                    let core: ICoreWebView2 = core;
                    let done = webview2_com::CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_r, _json| Ok(())));
                    let _ = core.CallDevToolsProtocolMethod(&windows_core::HSTRING::from("Page.reload"), &windows_core::HSTRING::from(r#"{"ignoreCache":true}"#), &done);
                }
            });
        })
        .map_err(|e| e.to_string())
    }
    #[cfg(not(windows))]
    view.reload().map_err(|e| e.to_string())
}

/// Sets the active tab's zoom (0.25–5).
#[tauri::command]
pub async fn browser_zoom(app: AppHandle, zoom: f64) -> Result<f64, String> {
    blocking(move || {
        let z = (zoom * 100.0).round().clamp(25.0, 500.0) / 100.0;
        let (id, view) = host::view_for(None)?;
        view.set_zoom(z).map_err(|e| e.to_string())?;
        {
            let mut r = rt();
            let url = r.state.tab(&id).map(|t| t.url.clone()).unwrap_or_default();
            if let Some(t) = r.state.tab_mut(&id) {
                t.zoom = z;
            }
            // Remembered for the whole site, so the next visit opens at this size.
            r.state.remember_zoom(&url, z);
        }
        host::save(&rt());
        host::emit_state(&app);
        Ok(z)
    })
    .await
}

/// Find in page (page_find.js + page_agent.js `find`): highlights every match and returns
/// `{ found, total, index, capped }`. `step` moves to the next (or, with `back`, previous) match;
/// without it the query is refined. `clear` removes the highlights (`select` leaves the current
/// match selected).
#[tauri::command]
pub async fn browser_find(
    text: String,
    back: bool,
    step: Option<bool>,
    match_case: Option<bool>,
    clear: Option<bool>,
    select: Option<bool>,
) -> Result<Value, String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        let op = json!({
            "op": "find",
            "text": text.chars().take(200).collect::<String>(),
            "back": back,
            "step": step.unwrap_or(false),
            "matchCase": match_case.unwrap_or(false),
            "clear": clear.unwrap_or(false),
            "select": select.unwrap_or(false),
        });
        host::eval_op(&view, op, Duration::from_secs(2))
    })
    .await
}

/// Ctrl+P while Lens's frame has the focus: the page prints (WebView2 shows its print preview).
#[tauri::command]
pub async fn browser_print() -> Result<(), String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        host::eval_op(&view, json!({ "op": "print" }), Duration::from_secs(2)).map(|_| ())
    })
    .await
}

#[tauri::command]
pub async fn browser_space_add(app: AppHandle, name: String) -> Result<BrowserView, String> {
    blocking(move || {
        let id = rt().state.add_space(if name.trim().is_empty() { "Space" } else { &name });
        rt().state.switch_space(&id, host::now())?;
        changed(&app)
    })
    .await
}

/// Settings › Profile: rename this space and set its colour.
#[tauri::command]
pub async fn browser_space_set(app: AppHandle, id: String, name: String, color: Option<String>) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.set_space(&id, &name, color.as_deref())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_space_remove(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        let (before, closed) = {
            let mut r = rt();
            (profiles::folders(&r.state), r.state.remove_space(&id)?)
        };
        for t in closed {
            host::close_view_now(&app, &t);
        }
        // Its cookies and sign-ins go too, once the engine has let go of them.
        profiles::retire(&before, &rt().state);
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_space_switch(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.switch_space(&id, host::now())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_folder_add(app: AppHandle, space: String, name: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.add_folder(&space, if name.trim().is_empty() { "Folder" } else { &name })?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_folder_remove(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.remove_folder(&id);
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_folder_toggle(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        if let Some(f) = rt().state.folders.iter_mut().find(|f| f.id == id) {
            f.collapsed = !f.collapsed;
        }
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_bookmark_toggle(app: AppHandle) -> Result<bool, String> {
    blocking(move || {
        let (url, title) = {
            let r = rt();
            let t = r.state.active_tab.as_deref().and_then(|t| r.state.tab(t)).filter(|t| !r.state.space_locked(&t.space_id, &r.unlocked)).ok_or("No page is open.")?;
            (t.url.clone(), t.title.clone())
        };
        let on = rt().state.toggle_bookmark(&url, &title, host::now());
        host::save(&rt());
        host::emit_state(&app);
        Ok(on)
    })
    .await
}

#[tauri::command]
pub fn browser_history_search(query: String, limit: Option<usize>) -> Vec<HistoryEntry> {
    rt().history.search(&query, host::now(), limit.unwrap_or(20).min(200))
}

/// Search suggestions for what is typed in the address bar, from the person's search engine.
/// Sends nothing (and returns nothing) unless they turned "Search suggestions" on, and only to
/// the engine they picked, through `browser::net` (HTTPS only, no cookies, listed in Settings ›
/// Lens Browser › Privacy), with a short timeout.
#[tauri::command]
pub async fn browser_search_suggest(query: String) -> Result<Vec<String>, String> {
    let (on, search_url) = {
        let r = rt();
        (r.state.settings.search_suggest, r.state.settings.search_url.clone())
    };
    let q = query.trim().to_string();
    if !on || q.chars().count() < 2 || q.len() > 200 {
        return Ok(vec![]);
    }
    let Some(endpoint) = crate::browser::model::suggest_endpoint(&search_url) else { return Ok(vec![]) };
    let url = endpoint.replace("{q}", &crate::browser::model::urlencode(&q));
    blocking(move || {
        use crate::browser::net::{fetch, Purpose};
        // A slow or failed reply just means no suggestions this keystroke.
        let Ok(got) = fetch(Purpose::SearchSuggest, &url, crate::browser::model::suggest_allowed, 64 * 1024, Duration::from_millis(1500)) else {
            return Ok(vec![]);
        };
        Ok(crate::browser::model::parse_suggestions(&String::from_utf8_lossy(&got.bytes), 6))
    })
    .await
}

/// Clears history visited at or after `since_ms` (0 = everything).
#[tauri::command]
pub fn browser_history_clear(since_ms: u64) -> Result<(), String> {
    let mut r = rt();
    r.history.clear_since(since_ms);
    crate::browser::store::save_history_to(&crate::browser::store::history_path(), &r.history)
}

/// Forgets one page from history.
#[tauri::command]
pub fn browser_history_remove(url: String) -> Result<(), String> {
    let mut r = rt();
    if r.history.remove(&url) {
        crate::browser::store::save_history_to(&crate::browser::store::history_path(), &r.history)?;
    }
    Ok(())
}

#[tauri::command]
pub fn browser_downloads() -> Vec<Download> {
    rt().downloads.clone()
}

/// Clears finished and failed downloads from the list (files stay where they are). With `id`,
/// removes just that one.
#[tauri::command]
pub fn browser_downloads_clear(app: AppHandle, id: Option<u64>) -> Vec<Download> {
    use tauri::Emitter;
    let list = {
        let mut r = rt();
        r.downloads.retain(|d| d.state == "downloading" || id.is_some_and(|want| d.id != want));
        host::save_downloads(&r);
        r.downloads.clone()
    };
    let _ = app.emit(host::EVT_DOWNLOADS, list.clone());
    list
}

/// One settings change at a time: the frame, Lens Settings' Lens Browser card and Saved themes can
/// all save, and each change's follow-up work (filters, engine switches, the page helper) must
/// land in the order the changes did.
static SETTINGS_APPLY: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Puts new settings in place and does only the work the change needs
/// (`settings_patch::effects`): a colour or layout change saves and tells the frame, nothing more.
/// `next` works the new settings out from the current ones, under the browser lock.
fn apply_settings(app: &AppHandle, next: impl FnOnce(&BrowserSettings) -> Result<BrowserSettings, String>) -> Result<BrowserView, String> {
    use crate::browser::settings_patch;
    let _one = SETTINGS_APPLY.lock().unwrap_or_else(|e| e.into_inner());
    let fx = {
        let mut r = rt();
        let old = r.state.settings.clone();
        r.state.settings = next(&old)?;
        r.state.repair_settings();
        r.state.repair_link_rules();
        let fx = settings_patch::effects(&old, &r.state.settings);
        if fx.blocking {
            crate::browser::blocklist::publish(r.state.settings.block_trackers, &r.state.settings.blocking_allow);
        }
        crate::browser::prefs::publish(&r.state.settings.prefs);
        fx
    };
    if fx.engine {
        apply_prefs_to_open_tabs();
    }
    if fx.blocking {
        crate::browser::host::refilter_open_tabs();
    }
    if fx.frame {
        // Make it yours › Window: the title bar comes and goes at once (lock released first).
        let (window, unified) = {
            let r = rt();
            (r.window.clone(), r.state.settings.appearance.frame != "windows")
        };
        if let Some(w) = window {
            host::apply_frame(&w, unified);
        }
    }
    if fx.menu {
        let op = host::menu_op();
        let views: Vec<_> = rt().views.values().cloned().collect();
        for v in views {
            let _ = host::eval_op(&v, op.clone(), Duration::from_secs(1));
        }
    }
    changed(app)
}

/// Saves a whole copy of the settings (setup's Done, Reset). Anything that changes a setting or
/// two uses `browser_settings_patch`, so an older copy can't put back what changed since.
#[tauri::command]
pub async fn browser_settings_set(app: AppHandle, settings: BrowserSettings) -> Result<BrowserView, String> {
    blocking(move || apply_settings(&app, |_| Ok(settings))).await
}

/// Saves one window's changes to the browser's settings: `patch` holds only the fields that
/// window changed and is merged into the current settings (`settings_patch::apply_patch`).
#[tauri::command]
pub async fn browser_settings_patch(app: AppHandle, patch: Value) -> Result<BrowserView, String> {
    blocking(move || apply_settings(&app, |current| crate::browser::settings_patch::apply_patch(current, &patch))).await
}

/// Hands the engine switches and the Accessibility page style to every open tab. Init scripts
/// only reach tabs opened later, so the style is also pushed into the pages already showing.
fn apply_prefs_to_open_tabs() {
    let prefs = rt().state.settings.prefs.clone();
    let engine = crate::browser::prefs::EnginePrefs::of(&prefs);
    let script = crate::browser::prefs::page_access_script(&prefs.page_access);
    let views: Vec<_> = rt().views.values().cloned().collect();
    for v in views {
        crate::browser::prefs::win::apply(&v, engine);
        let _ = v.eval(&script);
    }
}

/// Settings › Privacy › Clear browsing data. Engine data (cookies, cache, saved passwords and
/// forms) is cleared in every space, with or without a tab open, except locked ones; Lens's own
/// history, downloads list and site answers are cleared directly. Returns how many spaces are
/// clear, and the names of those that aren't, so the screen can say so.
#[tauri::command]
pub async fn browser_clear_data(app: AppHandle, kinds: crate::browser::prefs::ClearKinds, since_ms: u64) -> Result<host::ClearedSpaces, String> {
    blocking(move || {
        let cleared = if kinds.engine_any() { host::clear_spaces(kinds, since_ms) } else { host::ClearedSpaces::default() };
        {
            let mut r = rt();
            if kinds.history {
                r.history.clear_since(since_ms);
                crate::browser::store::save_history_to(&crate::browser::store::history_path(), &r.history)?;
            }
            if kinds.downloads {
                r.downloads.retain(|d| d.state == "downloading" || d.started_ms < since_ms);
                host::save_downloads(&r);
            }
            if kinds.passwords && since_ms == 0 {
                // Sign-ins brought over from another browser have no date, so they go with "All time".
                crate::browser::passwords::PasswordStore::system().clear()?;
            }
            if kinds.permissions {
                r.state.site_permissions.clear();
                crate::browser::permissions::publish(&r.state.site_permissions);
                host::save(&r);
            }
        }
        if kinds.downloads {
            use tauri::Emitter;
            let _ = app.emit(host::EVT_DOWNLOADS, rt().downloads.clone());
        }
        host::emit_state(&app);
        Ok(cleared)
    })
    .await
}

/// Settings › Reset: every browser setting back to its default. Tabs, spaces, bookmarks,
/// history, link rules, download rules and saved words stay (`settings_patch::reset`).
#[tauri::command]
pub async fn browser_settings_reset(app: AppHandle) -> Result<BrowserView, String> {
    blocking(move || apply_settings(&app, |current| Ok(crate::browser::settings_patch::reset(current)))).await
}

// ---- Saved sign-ins (browser/passwords.rs) ------------------------------------------------------

/// Setup's and Settings' "Pick the passwords file": Windows' Open box. Sync, so it runs on the
/// main thread. Only the path comes back; the file is read by `browser_passwords_import`.
#[tauri::command]
pub fn browser_passwords_pick() -> Option<String> {
    crate::browser::prefs::dialogs::pick_file("Your passwords file", &[("Passwords file (*.csv)", "*.csv")]).map(|p| p.display().to_string())
}

/// Seals a passwords file's sign-ins into Lens's store. Returns counts only.
#[tauri::command]
pub async fn browser_passwords_import(path: String) -> Result<crate::browser::passwords::ImportResult, String> {
    blocking(move || {
        let text = read_passwords_file(&path)?;
        crate::browser::passwords::PasswordStore::system().import_csv(text.expose())
    })
    .await
}

/// Setup: what a picked passwords file holds, before Done saves it. Counts only; nothing is kept.
#[tauri::command]
pub async fn browser_passwords_preview(path: String) -> Result<crate::browser::passwords::ImportResult, String> {
    blocking(move || {
        let text = read_passwords_file(&path)?;
        let p = crate::browser::passwords::parse_csv(text.expose())?;
        let mut hosts: Vec<&str> = p.logins.iter().map(|l| l.origin.split("://").nth(1).unwrap_or("").trim_start_matches("www.")).collect();
        hosts.sort_unstable();
        hosts.dedup();
        Ok(crate::browser::passwords::ImportResult { source: p.source.into(), added: p.logins.len(), updated: 0, skipped: p.skipped, total: p.logins.len(), sites: hosts.len() })
    })
    .await
}

/// "Open Chrome's passwords" (bring.rs): the browser opens on the page where it saves its
/// passwords as a file. `false`: that browser's program wasn't found; the written steps still help.
#[tauri::command]
pub async fn browser_passwords_open_export(browser: String) -> Result<bool, String> {
    blocking(move || crate::browser::bring::open_export(&browser)).await
}

/// While setup or Settings waits for the passwords file: the newest one saved to Downloads,
/// Documents or the Desktop since `since_ms`. Only the path; the file's first line is all that is read.
#[tauri::command]
pub async fn browser_passwords_watch(app: AppHandle, since_ms: u64) -> Option<String> {
    use tauri::Manager;
    let mut dirs = vec![crate::browser::media_dl::downloads_dir(&app)];
    dirs.extend([app.path().download_dir().ok(), app.path().document_dir().ok(), app.path().desktop_dir().ok()].into_iter().flatten());
    dirs.dedup();
    let since = std::time::UNIX_EPOCH + std::time::Duration::from_millis(since_ms);
    blocking(move || Ok::<_, String>(crate::browser::bring::newest_passwords_file(&dirs, since).map(|p| p.display().to_string()))).await.ok().flatten()
}

/// Deletes the passwords file once Lens has the sign-ins (anyone who opens it can read them).
/// Only a file previewed or imported in this run.
#[tauri::command]
pub async fn browser_passwords_remove_file(path: String) -> Result<(), String> {
    blocking(move || crate::browser::bring::remove_file(std::path::Path::new(&path))).await
}

fn read_passwords_file(path: &str) -> Result<crate::ai::secrets::Secret, String> {
    let path = std::path::PathBuf::from(path);
    crate::browser::bring::remember(&path);
    let size = std::fs::metadata(&path).map_err(|_| "Lens couldn't open that file.".to_string())?.len();
    if size > crate::browser::passwords::MAX_CSV_BYTES {
        return Err("That file is too big to be a passwords file.".into());
    }
    let bytes = std::fs::read(&path).map_err(|_| "Lens couldn't open that file.".to_string())?;
    Ok(crate::ai::secrets::Secret::new(String::from_utf8(bytes).map_err(|_| "That doesn't look like a passwords file.".to_string())?))
}

#[tauri::command]
pub async fn browser_passwords_summary() -> Result<crate::browser::passwords::Summary, String> {
    blocking(|| crate::browser::passwords::PasswordStore::system().summary()).await
}

/// The open tab's address, as Lens knows it (never what the page says about itself).
fn active_url() -> Result<String, String> {
    let r = rt();
    let id = r.state.active_tab.clone().ok_or("No page is open.")?;
    r.state.tabs.iter().find(|t| t.id == id).map(|t| t.url.clone()).ok_or_else(|| "No page is open.".into())
}

/// User names saved for the open page's site. Never a password.
#[tauri::command]
pub async fn browser_passwords_for() -> Result<Vec<String>, String> {
    blocking(|| {
        let url = active_url()?;
        crate::browser::passwords::PasswordStore::system().usernames_for(&url)
    })
    .await
}

/// Fills the picked sign-in into the open page. The password goes from the sealed store straight
/// into that page; it never reaches the frame UI. Returns "filled", "user" or "none".
#[tauri::command]
pub async fn browser_passwords_fill(username: String) -> Result<String, String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        let url = active_url()?;
        let host_name = tauri::Url::parse(&url).ok().and_then(|u| u.host_str().map(str::to_string)).ok_or("This page has no sign-in.")?;
        let Some(password) = crate::browser::passwords::PasswordStore::system().password_for(&url, &username)? else {
            return Err("No saved password for this site.".into());
        };
        let js = crate::ai::secrets::Secret::new(crate::browser::passwords::fill_script(&host_name, &username, password.expose()));
        drop(password);
        let (tx, rx) = std::sync::mpsc::channel::<String>();
        let tx = std::sync::Mutex::new(Some(tx));
        view.eval_with_callback(js.expose(), move |res| {
            if let Some(tx) = tx.lock().ok().and_then(|mut g| g.take()) {
                let _ = tx.send(res);
            }
        })
        .map_err(|_| "Lens couldn't reach the page.".to_string())?;
        let raw = rx.recv_timeout(Duration::from_secs(3)).unwrap_or_default();
        Ok(match raw.trim_matches('"') {
            "filled" => "filled",
            "user" => "user",
            _ => "none",
        }
        .to_string())
    })
    .await
}

/// Forgets one sign-in for the open page's site.
#[tauri::command]
pub async fn browser_passwords_remove(username: String) -> Result<usize, String> {
    blocking(move || {
        let url = active_url()?;
        crate::browser::passwords::PasswordStore::system().remove(&url, &username)
    })
    .await
}

/// Settings › Passwords › Remove all.
#[tauri::command]
pub async fn browser_passwords_clear() -> Result<(), String> {
    blocking(|| crate::browser::passwords::PasswordStore::system().clear()).await
}

/// Settings › Downloads › Change: Windows' folder picker. Sync, so it runs on the main thread.
#[tauri::command]
pub fn browser_pick_folder(start: Option<String>) -> Option<String> {
    let start = start.filter(|s| !s.trim().is_empty()).map(std::path::PathBuf::from);
    crate::browser::prefs::dialogs::pick_folder(start.as_deref()).map(|p| p.display().to_string())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserAbout {
    pub version: String,
    pub engine: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BrowserAccount {
    pub name: String,
    pub initials: String,
    /// The Windows account picture as a data URL, when Windows has one on disk.
    pub picture: Option<String>,
}

/// The profile row at the bottom of the left pane: the Windows account's name and picture.
/// Read once per run (finding the picture asks Windows who you are).
#[tauri::command]
pub async fn browser_account() -> BrowserAccount {
    static CACHE: std::sync::OnceLock<BrowserAccount> = std::sync::OnceLock::new();
    if let Some(a) = CACHE.get() {
        return a.clone();
    }
    let a = tauri::async_runtime::spawn_blocking(|| {
        let info = crate::win_system_modules::account_info();
        BrowserAccount { name: info.display_name, initials: info.initials, picture: account_picture() }
    })
    .await
    .unwrap_or(BrowserAccount { name: String::new(), initials: "?".into(), picture: None });
    CACHE.get_or_init(|| a).clone()
}

/// `C:\Users\Public\AccountPictures\<SID>\…Image192.jpg` (the largest picture Windows keeps).
fn account_picture() -> Option<String> {
    let sid = crate::cleaner::win::current_user_sid()?;
    let public = std::env::var("PUBLIC").unwrap_or_else(|_| "C:\\Users\\Public".into());
    let dir = std::path::Path::new(&public).join("AccountPictures").join(sid);
    let mut files: Vec<_> = std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).filter(|p| matches!(p.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).as_deref(), Some("jpg" | "jpeg" | "png"))).collect();
    files.sort_by_key(|p| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0));
    let best = files.iter().find(|p| p.to_string_lossy().contains("Image192")).or(files.last())?;
    let bytes = std::fs::read(best).ok()?;
    if bytes.len() > 2_000_000 {
        return None;
    }
    let mime = if best.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) { "image/png" } else { "image/jpeg" };
    use base64::Engine;
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

/// Settings › About: Lens's version and the page engine's.
#[tauri::command]
pub fn browser_about(app: AppHandle) -> BrowserAbout {
    BrowserAbout { version: app.package_info().version.to_string(), engine: engine_version() }
}

#[cfg(windows)]
fn engine_version() -> Option<String> {
    let mut v = windows_core::PWSTR::null();
    unsafe { webview2_com::Microsoft::Web::WebView2::Win32::GetAvailableCoreWebView2BrowserVersionString(windows_core::PCWSTR::null(), &mut v) }.ok()?;
    let s = webview2_com::take_pwstr(v);
    (!s.is_empty()).then_some(s)
}

#[cfg(not(windows))]
fn engine_version() -> Option<String> {
    None
}

/// Reads the page: `snapshot` (text + interactive elements), `readable` (reader view) or `status`;
/// `print` opens the page's own print dialog (the command palette's Print).
#[tauri::command]
pub async fn browser_page(op: String, tab: Option<String>) -> Result<Value, String> {
    blocking(move || {
        if !matches!(op.as_str(), "snapshot" | "readable" | "status" | "compact" | "print") {
            return Err("Unknown page op.".into());
        }
        let (_, view) = host::view_for(tab.as_deref())?;
        host::eval_op(&view, json!({ "op": op }), Duration::from_secs(5))
    })
    .await
}

/// Language learning (docs/plans/language-learning.md): hands a page a translation Lens Magic made
/// (`reply`: { id, texts } or { id, error }) or a page action ("translate", "original"). Only those
/// two keys go through, sized down, to the tab that asked (or the open one), with the key the page
/// agent needs to believe it came from Lens.
#[tauri::command]
pub async fn browser_learn(tab: Option<String>, reply: Option<Value>, act: Option<String>) -> Result<(), String> {
    blocking(move || {
        let (_, view) = host::view_for(tab.as_deref())?;
        let mut op = json!({ "op": "learn", "key": crate::browser::learn::page_key() });
        if let Some(r) = reply {
            if r.to_string().len() > 200_000 {
                return Err("That translation is too long for one page update.".into());
            }
            op["reply"] = r;
        }
        if let Some(a) = act.filter(|a| matches!(a.as_str(), "translate" | "original")) {
            op["act"] = Value::String(a);
        }
        host::eval_op(&view, op, Duration::from_secs(3)).map(|_| ())
    })
    .await
}

/// How often the page is asked while another app is in front. What it has for Lens (a key, a menu
/// choice) comes from a person at Lens Browser; anything else waits in the page until the next ask.
const AWAY_ASK: Duration = Duration::from_millis(1200);

/// Pure: whether to ask the page now, `since` the last ask.
fn asks_now(lens_in_front: bool, since: Option<Duration>) -> bool {
    lens_in_front || since.is_none_or(|s| s >= AWAY_ASK)
}

/// Context-menu choices made inside the active page since the last call. `null`: not asked this time.
#[tauri::command]
pub async fn browser_events(app: AppHandle) -> Result<Value, String> {
    blocking(move || {
        static ASKED: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
        {
            let mut asked = ASKED.lock().unwrap_or_else(|e| e.into_inner());
            if !asks_now(crate::commands::clip::foreground_is_lens(), asked.map(|a| a.elapsed())) {
                return Ok(Value::Null);
            }
            *asked = Some(std::time::Instant::now());
        }
        // A link preview covers the page: what the person does is in the preview.
        let glance = rt().glance.as_ref().map(|(_, v)| v.clone());
        if let Some(view) = glance {
            return host::eval_op(&view, json!({ "op": "events", "glance": true, "key": crate::browser::learn::page_key() }), Duration::from_millis(800)).or_else(|_| Ok(json!([])));
        }
        let active = host::active_view();
        // Split view: the page beside the active one is asked too. A press inside it makes it
        // the active tab, and its own events (a shortcut pressed there) count from then on.
        let mates: Vec<(String, _)> = {
            let r = rt();
            active.as_ref().map(|(id, _)| r.state.split_mates(id)).unwrap_or_default().into_iter().filter(|p| !r.crashed.contains(p)).filter_map(|p| r.views.get(&p).cloned().map(|v| (p, v))).collect()
        };
        for (pid, pview) in mates {
            if let Ok(Value::Array(evs)) = host::eval_op(&pview, json!({ "op": "events", "key": crate::browser::learn::page_key() }), Duration::from_millis(500)) {
                if evs.iter().any(|e| e.get("action").and_then(Value::as_str) == Some("focus")) {
                    let now = host::now();
                    let _ = rt().state.activate(&pid, now);
                    host::save(&rt());
                    host::emit_state(&app);
                    let rest: Vec<Value> = evs.into_iter().filter(|e| e.get("action").and_then(Value::as_str) != Some("focus")).collect();
                    return Ok(Value::Array(rest));
                }
            }
        }
        match active {
            Some((id, view)) => {
                let v = host::eval_op(&view, json!({ "op": "events", "key": crate::browser::learn::page_key() }), Duration::from_millis(800))?;
                // It answers, so it is back, whatever brought it.
                if rt().crashed.remove(&id) {
                    host::emit_state(&app);
                }
                Ok(match v {
                    Value::Array(evs) => Value::Array(evs.into_iter().filter(|e| e.get("action").and_then(Value::as_str) != Some("focus")).collect()),
                    other => other,
                })
            }
            None => Ok(json!([])),
        }
    })
    .await
}

/// The taint key for pages the browser agent has read (see `agentsafe::gate::taint_note`).
const AGENT_TAINT: &str = "browser-agent";

/// The browser's own classification, then the shared agent-safety gate on top of it: look-alike
/// sites, steps planned from a page that hides instructions, and the hard blocks. Returns the
/// combined decision and the gate's reasons for the card.
pub(crate) fn checked(action: &PageAction, caps: &Capabilities, page_url: Option<&str>) -> (Decision, Vec<crate::ai::SafetyNote>) {
    use crate::agentsafe::gate;
    let own = gating::classify(action, caps);
    let (word, field, target_url) = gating::gate_question(action, &own);
    let url = target_url.as_deref().or(page_url).filter(|u| !u.is_empty());
    let verdict = gate::decide(&gate::GateInput {
        client: "internal",
        action: word,
        // Every agent step is planned from what the page says.
        untrusted: true,
        granted: false,
        url,
        field,
        carries_user_data: matches!(action, PageAction::Type { .. } | PageAction::Select { .. } | PageAction::Submit { .. }),
        payments_ask_first: caps.payments,
        injection: gate::taint_for(AGENT_TAINT).map(|t| t.injection),
    });
    let notes = crate::ai::SafetyNote::from_reasons(verdict.reasons());
    (gating::with_gate(own, verdict.kind(), &verdict.text()), notes)
}

/// Classifies a proposed action without running it (for the agent timeline). `url` is the page
/// the action is on, when the caller knows it.
#[tauri::command]
pub fn browser_agent_check(action: PageAction, caps: Option<Capabilities>, url: Option<String>) -> Decision {
    checked(&action, &caps.unwrap_or_default(), url.as_deref()).0
}

/// Everything the "Needs your OK" card shows about one element (scrolls it into view).
#[tauri::command]
pub async fn browser_agent_describe(tab: Option<String>, element: u32) -> Result<Value, String> {
    blocking(move || {
        let (_, view) = host::view_for(tab.as_deref())?;
        host::eval_op(&view, json!({ "op": "describe", "ref": element }), Duration::from_secs(3))
    })
    .await
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActRequest {
    pub tab: Option<String>,
    /// Element number from the last snapshot (click/type/select/submit/scroll-to).
    pub element: Option<u32>,
    pub action: PageAction,
    #[serde(default)]
    pub caps: Option<Capabilities>,
    /// The one-time token Lens issued with the "Needs your OK" card for this exact step
    /// (`ActResult::approval_token`). There is no "approved" flag: a step that needs approval
    /// runs only when its own unused, unexpired token comes back with it.
    #[serde(default)]
    pub approval_token: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActResult {
    pub decision: Decision,
    pub ran: bool,
    pub needs_ok: bool,
    pub message: String,
    /// Why the agent-safety gate made the step wait or refused it (chips on the card).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub safety: Vec<crate::ai::SafetyNote>,
    /// With `needs_ok`: the token to send back once the person approves this step. Bound to the
    /// tab, element, action, the element as the page describes it now, and what would be typed.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub approval_token: Option<String>,
    /// With `needs_ok` after an approval that didn't count: missing | unknown | expired | mismatch.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub approval_refused: Option<String>,
}

/// Runs one agent action on the page after the approval rules. The element is re-described
/// from the page right before acting, and the rules run on what the page says now — not on
/// what the model claimed — so a stale or mislabelled target can't slip past.
#[tauri::command]
pub async fn browser_agent_act(app: AppHandle, req: ActRequest) -> Result<ActResult, String> {
    blocking(move || {
        if !rt().state.settings.ai.enabled {
            return Err("AI is turned off in Lens Browser.".into());
        }
        // The panel waits while agents are paused; this is the check that counts.
        crate::presence::may_act("internal", crate::presence::pause::Origin::Agent)?;
        // Settings › AI › Tasks on pages is the ceiling: a request can be stricter, never looser.
        let limit = rt().state.settings.ai.task_caps.clone();
        let caps = req.caps.unwrap_or_else(|| limit.clone()).within(&limit);
        let (tab_id, view) = host::view_for(req.tab.as_deref())?;
        // While the agent works on a tab, that tab's permission requests are denied unasked.
        crate::browser::permissions::note_agent_step(&tab_id, host::now());
        let mut action = req.action;
        if let Some(el) = req.element {
            let d = host::eval_op(&view, json!({ "op": "describe", "ref": el }), Duration::from_secs(3))?;
            if d.get("ok").and_then(Value::as_bool) != Some(true) {
                return Err(d.get("msg").and_then(Value::as_str).unwrap_or("That element is gone.").to_string());
            }
            let live: gating::Target = serde_json::from_value(d.get("target").cloned().unwrap_or(Value::Null)).unwrap_or_default();
            action = match action {
                PageAction::Click { .. } => PageAction::Click { target: live },
                PageAction::Submit { .. } => PageAction::Submit { target: live },
                PageAction::Type { text, .. } => PageAction::Type { target: live, text },
                PageAction::Select { value, .. } => PageAction::Select { target: live, value },
                other => other,
            };
        }
        let page_url = rt().state.tab(&tab_id).map(|t| t.url.clone());
        let own_risk = gating::classify(&action, &caps).risk;
        let (decision, safety) = checked(&action, &caps, page_url.as_deref());
        if decision.risk != own_risk {
            // The shared gate changed the answer: tell the browser so it shows the banner.
            use tauri::Emitter;
            let _ = app.emit(
                crate::ai::EVENT_SAFETY_FLAG,
                crate::ai::SafetyFlagEvent {
                    id: tab_id.clone(),
                    source: "browser".into(),
                    label: page_url.clone().unwrap_or_default(),
                    verdict: if decision.risk == Risk::Blocked { "block" } else { "ask" }.into(),
                    set_aside: 0,
                    reasons: safety.clone(),
                },
            );
        }
        match decision.risk {
            Risk::Blocked => {
                return Ok(ActResult { message: decision.reason.clone(), decision, ran: false, needs_ok: false, safety, approval_token: None, approval_refused: None })
            }
            Risk::AskFirst => {
                // The binding is built from the step as it is right now (the element was just
                // re-described), so an approval given for anything else doesn't count.
                use crate::agentsafe::step_token::{self, Outcome};
                let binding = gating::step_binding(&tab_id, req.element, &action, page_url.as_deref().unwrap_or(""));
                match step_token::store().check_or_issue(&binding, req.approval_token.as_deref(), step_token::now_ms())? {
                    Outcome::Run => {}
                    Outcome::Ask { token, refused } => {
                        if let Some(t) = rt().state.tab_mut(&tab_id) {
                            t.badge = Some("approve".into());
                        }
                        host::emit_state(&app);
                        let message = refused.map(|r| r.message().to_string()).unwrap_or_else(|| decision.reason.clone());
                        return Ok(ActResult {
                            message,
                            decision,
                            ran: false,
                            needs_ok: true,
                            safety,
                            approval_token: Some(token),
                            approval_refused: refused.map(|r| r.code().to_string()),
                        });
                    }
                }
            }
            Risk::Auto => {}
        }
        let safety = Vec::new();
        let cmd = match &action {
            PageAction::ReadPage => return Ok(ActResult { decision, ran: true, needs_ok: false, message: "Read the page.".into(), safety, approval_token: None, approval_refused: None }),
            PageAction::Scroll { dy } => json!({ "do": "scroll", "dy": dy, "ref": req.element }),
            PageAction::Click { .. } => json!({ "do": "click", "ref": req.element }),
            PageAction::Submit { .. } => json!({ "do": "submit", "ref": req.element }),
            PageAction::Type { text, .. } => json!({ "do": "type", "ref": req.element, "text": text }),
            PageAction::Select { value, .. } => json!({ "do": "select", "ref": req.element, "value": value }),
            PageAction::Navigate { url } => {
                let u: tauri::Url = url.parse().map_err(|_| "Bad URL.".to_string())?;
                view.navigate(u).map_err(|e| e.to_string())?;
                return Ok(ActResult { decision, ran: true, needs_ok: false, message: "Opened the page.".into(), safety, approval_token: None, approval_refused: None });
            }
            PageAction::Search { query } => {
                let url = rt().state.settings.search_url.replace("{q}", &crate::browser::model::urlencode(query));
                let u: tauri::Url = url.parse().map_err(|_| "Bad search URL.".to_string())?;
                view.navigate(u).map_err(|e| e.to_string())?;
                return Ok(ActResult { decision, ran: true, needs_ok: false, message: "Searched the web.".into(), safety, approval_token: None, approval_refused: None });
            }
        };
        if matches!(cmd.get("ref"), Some(Value::Null)) && !matches!(action, PageAction::Scroll { .. }) {
            return Err("Which element? Take a fresh look at the page first.".into());
        }
        let res = host::eval_op(&view, json!({ "op": "act", "action": cmd }), Duration::from_secs(5))?;
        if let Some(t) = rt().state.tab_mut(&tab_id) {
            t.badge = None;
        }
        host::emit_state(&app);
        Ok(ActResult {
            decision,
            ran: res.get("ok").and_then(Value::as_bool).unwrap_or(false),
            needs_ok: false,
            message: res.get("msg").and_then(Value::as_str).unwrap_or("").chars().take(200).collect(),
            safety,
            approval_token: None,
            approval_refused: None,
        })
    })
    .await
}

/// Wraps page text as untrusted data for a model prompt.
///
/// The text is scanned first: spans that hide or smuggle instructions are set aside (the model
/// never sees them; they are listed in Settings › Lens Magic › Agent safety), and what the
/// scan found is remembered so the agent's next steps on this page are checked against it.
#[tauri::command]
pub fn browser_untrusted(app: AppHandle, url: String, text: String) -> String {
    let text: String = text.chars().take(200_000).collect();
    let label = tauri::Url::parse(&url).ok().and_then(|u| u.host_str().map(str::to_string)).unwrap_or_else(|| "a web page".into());
    let scanned = crate::agentsafe::gate::scan_text(&text, "page", &label);
    // The agent's taint is the page it last read: a clean page lifts what an earlier one left.
    crate::agentsafe::gate::taint_clear(AGENT_TAINT);
    crate::agentsafe::gate::taint_note(AGENT_TAINT, &label, scanned.injection);
    if !scanned.reasons.is_empty() {
        use tauri::Emitter;
        let _ = app.emit(
            crate::ai::EVENT_SAFETY_FLAG,
            crate::ai::SafetyFlagEvent {
                id: String::new(),
                source: "browser".into(),
                label,
                verdict: if scanned.injection.high > 0 || scanned.injection.exfiltration { "block" } else { "ask" }.into(),
                set_aside: scanned.set_aside.len() as u32,
                reasons: crate::ai::SafetyNote::from_reasons(&scanned.reasons),
            },
        );
    }
    gating::untrusted_block(&url, &scanned.text)
}

/// Reads the YouTube caption track the page itself loads (json3). Returns the raw track for the
/// UI to parse, or `{ error: "no_captions" }` so the UI can offer local transcription instead.
#[tauri::command]
pub async fn browser_captions(tab: Option<String>, lang: Option<String>) -> Result<Value, String> {
    blocking(move || {
        let (_, view) = host::view_for(tab.as_deref())?;
        let job = format!("cap-{}", host::now());
        host::eval_op(&view, json!({ "op": "captionsStart", "job": job, "lang": lang.unwrap_or_else(|| "en".into()) }), Duration::from_secs(2))?;
        host::wait_job(&view, &job, Duration::from_secs(12))
    })
    .await
}

#[tauri::command]
pub async fn browser_seek(seconds: f64) -> Result<(), String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        host::eval_op(&view, json!({ "op": "seek", "t": seconds }), Duration::from_secs(2)).map(|_| ())
    })
    .await
}

#[tauri::command]
pub async fn browser_pip(tab: Option<String>) -> Result<bool, String> {
    blocking(move || {
        let (_, view) = host::view_for(tab.as_deref())?;
        // As if clicked inside the page, so the page's own "click first" rule is met.
        let (tx, rx) = std::sync::mpsc::channel();
        crate::browser::auto_pip::run_with_gesture(&view, crate::browser::auto_pip::pop_out_script(true), move |a| {
            let _ = tx.send(a);
        });
        let answer = rx.recv_timeout(Duration::from_secs(3)).ok().flatten();
        Ok(matches!(answer.as_deref(), Some("on") | Some("already")))
    })
    .await
}

/// An area of the page in the page's own CSS pixels (from the Magic snip flyout).
#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq)]
pub struct PageRect {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

/// Turns a page area into screen pixels: the page's top-left on screen (`origin`, physical px),
/// its size (`view`, physical px) and the page's `devicePixelRatio` (display scale × page zoom).
/// The result never leaves the page's own box, whatever the page reports, so a page can't make
/// Lens capture another window. `None` when nothing of it is on the page.
pub fn magic_screen_rect(origin: (i32, i32), view: (u32, u32), r: PageRect, dpr: f64) -> Option<crate::snip::geom::Rect> {
    let dpr = if dpr.is_finite() && dpr > 0.1 && dpr < 16.0 { dpr } else { 1.0 };
    if ![r.x, r.y, r.w, r.h].iter().all(|v| v.is_finite()) {
        return None;
    }
    let (vw, vh) = (view.0 as f64, view.1 as f64);
    let x0 = (r.x * dpr).floor().clamp(0.0, vw);
    let y0 = (r.y * dpr).floor().clamp(0.0, vh);
    let x1 = ((r.x + r.w.max(0.0)) * dpr).ceil().clamp(0.0, vw);
    let y1 = ((r.y + r.h.max(0.0)) * dpr).ceil().clamp(0.0, vh);
    let (w, h) = ((x1 - x0) as i32, (y1 - y0) as i32);
    if w < 2 || h < 2 {
        return None;
    }
    Some(crate::snip::geom::Rect::new(origin.0 + x0 as i32, origin.1 + y0 as i32, w, h))
}

/// Magic snip (hold the right button on a page, drag over anything): hands the area to Snip.
/// `action`: "studio" opens the Snip studio with it (annotate, copy, OCR, save, pin, Shelf),
/// "record" starts a region recording with Snip's own stop bar, "capture" returns the picture
/// for one action Lens runs itself (copy, Shelf, pin, OCR). Only ever runs for a choice the
/// person made in the flyout, after the flyout and its highlight are gone.
#[tauri::command]
pub async fn browser_magic_capture(app: AppHandle, rect: PageRect, dpr: f64, action: String) -> Result<Option<crate::commands::snip::SnipInfo>, String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        let window = rt().window.clone().ok_or("Lens Browser isn't open.")?;
        let inner = window.inner_position().map_err(|e| e.to_string())?;
        let pos = view.position().map_err(|e| e.to_string())?;
        let size = view.size().map_err(|e| e.to_string())?;
        let screen = magic_screen_rect((inner.x + pos.x, inner.y + pos.y), (size.width, size.height), rect, dpr).ok_or("That area isn't on the page any more.")?;
        let title = window.title().unwrap_or_default();
        let source = Some(("Lens Browser".to_string(), title));
        // The page just removed its highlight; give it a frame to repaint before the capture.
        std::thread::sleep(Duration::from_millis(80));
        let _ = crate::tester::log("info", "browser", &format!("magic snip {action} {}x{}", screen.w, screen.h));
        match action.as_str() {
            "studio" => crate::commands::snip::capture_into_studio(&app, screen, source).map(|_| None),
            "record" => crate::commands::snip::snip_record_start(app.clone(), screen).map(|_| None),
            "capture" => crate::commands::snip::capture_region(screen, source).map(Some),
            other => Err(format!("Unknown Magic snip action \"{other}\"")),
        }
    })
    .await
}

/// A still of the open page (a small PNG data URL), taken just before the left pane's hover
/// preview hides the live page, so the preview floats over a page that doesn't move. Kept nowhere.
#[tauri::command]
pub async fn browser_page_still() -> Result<Option<String>, String> {
    blocking(move || {
        let Ok((_, view)) = host::view_for(None) else { return Ok(None) };
        let window = rt().window.clone().ok_or("Lens Browser isn't open.")?;
        let inner = window.inner_position().map_err(|e| e.to_string())?;
        let pos = view.position().map_err(|e| e.to_string())?;
        let size = view.size().map_err(|e| e.to_string())?;
        if size.width < 2 || size.height < 2 {
            return Ok(None);
        }
        let r = crate::snip::geom::Rect::new(inner.x + pos.x, inner.y + pos.y, size.width as i32, size.height as i32);
        crate::commands::snip::still_of_region(r, 1600).map(Some)
    })
    .await
}

/// Saves text files (a YouTube transcript as .txt and .srt) into Downloads and lists them with
/// the downloads. `files` = [ext, text] pairs; only .txt, .srt, .md, .csv (saved words) and .svg (a QR code). Returns the paths.
#[tauri::command]
pub async fn browser_save_texts(app: AppHandle, stem: String, url: String, files: Vec<(String, String)>) -> Result<Vec<String>, String> {
    blocking(move || {
        let dir = crate::browser::media_dl::downloads_dir(&app);
        let paths = crate::browser::media_dl::write_texts(&dir, &stem, &files)?;
        let source = if url.starts_with("https://") || url.starts_with("http://") { crate::browser::model::clip(&url, 2000) } else { String::new() };
        Ok(paths
            .into_iter()
            .map(|p| {
                let shown = p.display().to_string();
                host::download_add(&app, if source.is_empty() { &shown } else { &source }, Some(shown.clone()));
                shown
            })
            .collect())
    })
    .await
}

/// Site studio's "Download .zip" (docs/plans/site-studio.md): the zip it made, base64, saved into
/// Downloads as `<stem>.zip` and listed with the downloads. Only ever runs from the person's press.
#[tauri::command]
pub async fn browser_save_site_zip(app: AppHandle, stem: String, b64: String) -> Result<String, String> {
    blocking(move || {
        use base64::Engine;
        if b64.len() > crate::browser::media_dl::MAX_SITE_ZIP / 3 * 4 + 8 {
            return Err("That site is too large to save as a zip. Download it as one HTML file instead.".into());
        }
        let bytes = base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()).map_err(|_| "That isn't a zip Lens can save.".to_string())?;
        let dir = crate::browser::media_dl::downloads_dir(&app);
        let path = crate::browser::media_dl::write_site_zip(&dir, &stem, &bytes)?;
        let shown = path.display().to_string();
        host::download_add(&app, &shown, Some(shown.clone()));
        Ok(shown)
    })
    .await
}

/// Saves the video of the open page, or of a post on it, into Downloads with yt-dlp (see
/// browser/media_dl.rs). Returns the download's id; progress arrives with the downloads event.
#[tauri::command]
pub async fn browser_media_download(app: AppHandle, url: String) -> Result<u64, String> {
    blocking(move || {
        let (id, view) = host::view_for(None)?;
        // Where the page really is now (sites like X change address without loading).
        let page = host::eval_op(&view, json!({ "op": "status" }), Duration::from_secs(2))
            .ok()
            .and_then(|v| v.get("url").and_then(Value::as_str).map(str::to_string))
            .or_else(|| rt().state.tab(&id).map(|t| t.url.clone()))
            .ok_or("Open the page with the video first.")?;
        crate::browser::media_dl::start(&app, &url, &page)
    })
    .await
}

/// Shows a finished download in File Explorer (selected). Never runs the file.
#[tauri::command]
pub fn browser_download_reveal(id: u64) -> Result<(), String> {
    let path = rt().downloads.iter().find(|d| d.id == id && d.state == "done").and_then(|d| d.path.clone()).ok_or("That download isn't finished.")?;
    if !std::path::Path::new(&path).exists() {
        return Err("The file has been moved or deleted.".into());
    }
    #[cfg(windows)]
    {
        std::process::Command::new("explorer.exe").arg(format!("/select,{path}")).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------------------------
// Import ("Bring everything with you")

pub const EVT_IMPORT: &str = "lens://browser/import";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProgress {
    pub browser: String,
    /// bookmarks | history | tabs | spaces | done
    pub step: String,
    /// running | done | skipped | failed
    pub state: String,
    pub count: usize,
    pub note: Option<String>,
}

/// Lists installed browsers and profiles. Only checks that folders exist; reads no files.
#[tauri::command]
pub fn browser_import_detect() -> Vec<crate::browser::import::Source> {
    crate::browser::import::detect()
}

/// Reads one profile after the user agreed, and returns counts only (nothing is imported).
#[tauri::command]
pub async fn browser_import_preview(browser: String, profile: String, kinds: crate::browser::import::Kinds) -> Result<crate::browser::import::Counts, String> {
    blocking(move || {
        let (src, prof) = crate::browser::import::find(&browser, &profile)?;
        Ok(crate::browser::import::read_profile(&src, &prof, &kinds).counts())
    })
    .await
}

/// Reads one profile after the user agreed and returns its bookmarks and tabs as rows to tick,
/// plus which of that browser's defaults can carry over. Nothing is imported.
#[tauri::command]
pub async fn browser_import_items(browser: String, profile: String) -> Result<crate::browser::import::receipt::Items, String> {
    use crate::browser::import::{find, read_defaults, read_profile, Kinds};
    blocking(move || {
        let (src, prof) = find(&browser, &profile)?;
        let data = read_profile(&src, &prof, &Kinds { bookmarks: true, history: false, tabs: true, spaces: true });
        let mut items = data.items();
        items.defaults = read_defaults(&src, &prof);
        Ok(items)
    })
    .await
}

fn load_receipts() -> Vec<crate::browser::import::receipt::Receipt> {
    std::fs::read(crate::browser::store::receipts_path()).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn save_receipts(list: &[crate::browser::import::receipt::Receipt]) -> Result<(), String> {
    let path = crate::browser::store::receipts_path();
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, serde_json::to_vec(list).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

/// Imports the chosen kinds, one step at a time, reporting progress on `lens://browser/import`.
/// `skip` holds the URLs of bookmarks and tabs the person unticked; `adopt_search` also switches
/// Lens to the other browser's search engine. Every import leaves a receipt (`browser_import_undo`).
#[tauri::command]
pub async fn browser_import_run(
    app: AppHandle,
    browser: String,
    profile: String,
    kinds: crate::browser::import::Kinds,
    skip: Option<Vec<String>>,
    adopt_search: Option<bool>,
) -> Result<crate::browser::import::Applied, String> {
    use crate::browser::import::{apply, find, read_defaults, read_profile, receipt, Applied, Kinds};
    use tauri::Emitter;
    blocking(move || {
        let (src, prof) = find(&browser, &profile)?;
        let skip: std::collections::HashSet<String> = skip.unwrap_or_default().into_iter().collect();
        let emit = |step: &str, state: &str, count: usize, note: Option<String>| {
            let _ = app.emit(EVT_IMPORT, ImportProgress { browser: browser.clone(), step: step.into(), state: state.into(), count, note });
        };
        let before = {
            let r = rt();
            receipt::snapshot(&r.state, &r.history)
        };
        let mut total = Applied::default();
        let steps: [(&str, bool, Kinds); 4] = [
            ("bookmarks", kinds.bookmarks, Kinds { bookmarks: true, ..Kinds::default() }),
            ("history", kinds.history, Kinds { history: true, ..Kinds::default() }),
            ("tabs", kinds.tabs, Kinds { tabs: true, ..Kinds::default() }),
            ("spaces", kinds.spaces, Kinds { spaces: true, ..Kinds::default() }),
        ];
        for (step, on, only) in steps {
            if !on {
                emit(step, "skipped", 0, None);
                continue;
            }
            emit(step, "running", 0, None);
            let mut data = read_profile(&src, &prof, &only);
            data.skip(&skip);
            let a = {
                let mut r = rt();
                let r = &mut *r;
                apply(&mut r.state, &mut r.history, &data, &src.label, host::now())
            };
            total.bookmarks += a.bookmarks;
            total.history += a.history;
            total.tabs += a.tabs;
            total.spaces += a.spaces;
            let count = a.bookmarks + a.history + a.tabs;
            let note = data.notes.first().cloned();
            emit(step, if note.is_some() && count == 0 { "failed" } else { "done" }, count, note);
        }
        if adopt_search == Some(true) {
            if let Some(url) = read_defaults(&src, &prof).search_url {
                let mut r = rt();
                r.state.settings.search_url = url;
                r.state.repair_settings();
            }
        }
        {
            let r = rt();
            host::save(&r);
            let _ = crate::browser::store::save_history_to(&crate::browser::store::history_path(), &r.history);
            let made = receipt::receipt(&before, &r.state, &r.history, &src.label, host::now());
            if !made.is_empty() {
                let mut all = load_receipts();
                all.insert(0, made);
                all.truncate(receipt::RECEIPTS_CAP);
                let _ = save_receipts(&all);
            }
        }
        emit("done", "done", 0, None);
        host::emit_state(&app);
        Ok(total)
    })
    .await
}

/// Past imports, newest first, as counts.
#[tauri::command]
pub fn browser_import_receipts() -> Vec<crate::browser::import::receipt::ReceiptSummary> {
    load_receipts().iter().map(|r| r.summary()).collect()
}

/// Removes everything one import added (bookmarks, tabs, spaces, history pages) and puts the
/// search engine back if that import changed it.
#[tauri::command]
pub async fn browser_import_undo(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        let mut all = load_receipts();
        let at = all.iter().position(|r| r.id == id).ok_or("That import was already removed.")?;
        let receipt = all.remove(at);
        let (before, closed) = {
            let mut r = rt();
            let r = &mut *r;
            (profiles::folders(&r.state), crate::browser::import::receipt::undo(&mut r.state, &mut r.history, &receipt))
        };
        for tab in &closed {
            host::close_view_now(&app, tab);
        }
        profiles::retire(&before, &rt().state);
        {
            let r = rt();
            let _ = crate::browser::store::save_history_to(&crate::browser::store::history_path(), &r.history);
        }
        save_receipts(&all)?;
        changed(&app)
    })
    .await
}

// ---------------------------------------------------------------------------------------------
// Sessions, tidy, archive, bookmarks, glance, media, space lock, notes

/// Reopens the most recently closed tab (Ctrl+Shift+T).
#[tauri::command]
pub async fn browser_reopen_closed(app: AppHandle) -> Result<BrowserView, String> {
    blocking(move || {
        {
            let r = &mut *rt();
            r.state.reopen_closed(host::now(), &r.unlocked).ok_or("Nothing to reopen.")?;
        }
        changed(&app)
    })
    .await
}

/// One-click Tidy for the active space: closes duplicates, archives tabs not opened today.
#[tauri::command]
pub async fn browser_tidy(app: AppHandle) -> Result<crate::browser::model::TidyReport, String> {
    blocking(move || {
        let (report, gone) = {
            let mut r = rt();
            let space = r.state.active_space.clone();
            let before: Vec<String> = r.state.tabs.iter().filter(|t| t.archived_ms.is_none()).map(|t| t.id.clone()).collect();
            let report = r.state.tidy(&space, host::now());
            let gone: Vec<String> = before.into_iter().filter(|id| r.state.tab(id).is_none_or(|t| t.archived_ms.is_some())).collect();
            (report, gone)
        };
        for id in gone {
            host::close_view(&id);
        }
        changed(&app)?;
        Ok(report)
    })
    .await
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchivedTab {
    pub id: String,
    pub url: String,
    pub title: String,
    pub archived_ms: u64,
    pub space: String,
}

/// Archived tabs, newest first, optionally filtered by text. None of a locked space.
#[tauri::command]
pub fn browser_archived(query: Option<String>) -> Vec<ArchivedTab> {
    let r = rt();
    let q = query.unwrap_or_default().to_lowercase();
    let mut v: Vec<ArchivedTab> = r
        .state
        .tabs
        .iter()
        .filter_map(|t| {
            let at = t.archived_ms.filter(|_| !r.state.space_locked(&t.space_id, &r.unlocked))?;
            (q.is_empty() || t.url.to_lowercase().contains(&q) || t.title.to_lowercase().contains(&q)).then(|| ArchivedTab {
                id: t.id.clone(),
                url: t.url.clone(),
                title: t.title.clone(),
                archived_ms: at,
                space: r.state.spaces.iter().find(|s| s.id == t.space_id).map(|s| s.name.clone()).unwrap_or_default(),
            })
        })
        .collect();
    v.sort_by_key(|a| std::cmp::Reverse(a.archived_ms));
    v.truncate(500);
    v
}

#[tauri::command]
pub async fn browser_unarchive(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.unarchive(&id, host::now())?;
        changed(&app)
    })
    .await
}

/// Ctrl/middle-click on a bookmark: opens it asleep, in the background.
#[tauri::command]
pub async fn browser_open_background(app: AppHandle, url: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.open_background(&url, host::now()).ok_or("Only web pages can be opened.")?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_bookmark_update(app: AppHandle, id: String, title: Option<String>, folder: Option<String>) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.bookmark_update(&id, title.as_deref(), folder.as_deref())?;
        changed(&app)
    })
    .await
}

#[tauri::command]
pub async fn browser_bookmark_remove(app: AppHandle, id: String) -> Result<BrowserView, String> {
    blocking(move || {
        rt().state.bookmark_remove(&id);
        changed(&app)
    })
    .await
}

/// Glance: open | close | promote (turn the preview into a tab).
#[tauri::command]
pub async fn browser_glance(app: AppHandle, action: String, url: Option<String>) -> Result<Option<String>, String> {
    blocking(move || match action.as_str() {
        "open" => {
            let u = url.filter(|u| crate::browser::model::is_web_url(u)).ok_or("Only web pages can be previewed.")?;
            host::open_glance(&app, &u)?;
            host::emit_state(&app);
            Ok(Some(u))
        }
        "close" => {
            host::close_glance();
            host::emit_state(&app);
            host::layout(&app)?;
            Ok(None)
        }
        "promote" => {
            let u = rt().glance.as_ref().map(|(u, _)| u.clone()).ok_or("Nothing to open.")?;
            host::close_glance();
            let active = rt().state.active_tab.clone();
            rt().state.open_tab(&u, None, active.as_deref(), host::now())?;
            changed(&app)?;
            Ok(Some(u))
        }
        "read" => {
            let v = rt().glance.as_ref().map(|(_, v)| v.clone()).ok_or("Nothing to read.")?;
            let page = host::eval_op(&v, json!({ "op": "readable" }), Duration::from_secs(5))?;
            Ok(page.get("text").and_then(Value::as_str).map(|t| t.chars().take(30_000).collect()))
        }
        _ => Err("Unknown action.".into()),
    })
    .await
}

/// Media in a tab (for the sidebar mini-player): `status` or `toggle`.
#[tauri::command]
pub async fn browser_media(tab: String, action: String) -> Result<Value, String> {
    blocking(move || {
        let (_, view) = host::view_for(Some(&tab))?;
        host::eval_op(&view, json!({ "op": "media", "action": action }), Duration::from_secs(2))
    })
    .await
}

/// Locks or unlocks a space. Locking closes its pages, and none is made again until it is
/// unlocked (`host::shown`). Unlocking asks Windows Hello when it's set up; without Hello a
/// locked space simply stays hidden until you unlock it here. Its page opens again right away.
#[tauri::command]
pub async fn browser_space_lock(app: AppHandle, id: String, lock: bool) -> Result<String, String> {
    blocking(move || {
        if lock {
            {
                let mut r = rt();
                let s = r.state.spaces.iter_mut().find(|s| s.id == id).ok_or("Unknown space.")?;
                s.locked = true;
                r.unlocked.remove(&id);
            }
            let ids: Vec<String> = rt().state.tabs.iter().filter(|t| t.space_id == id).map(|t| t.id.clone()).collect();
            for t in &ids {
                host::close_view_now(&app, t);
                rt().state.mark_sleeping(t, None);
            }
            // Its pages outside the tabs go too: the link preview and pop-up windows. Lens doesn't
            // keep which space those came from, so they close for every space.
            host::close_glance_now();
            use tauri::Manager;
            for (label, w) in app.webview_windows() {
                if label.starts_with(crate::browser::popup::LABEL_PREFIX) {
                    let _ = w.close();
                }
            }
            changed(&app)?;
            return Ok("locked".into());
        }
        let name = rt().state.spaces.iter().find(|s| s.id == id).map(|s| s.name.clone()).ok_or("Unknown space.")?;
        let how = hello::verify(&format!("Unlock the {name} space in Lens Browser"))?;
        rt().unlocked.insert(id.clone());
        changed(&app)?;
        Ok(how)
    })
    .await
}

/// Turns the lock off for a space (needs the same check as unlocking).
#[tauri::command]
pub async fn browser_space_unlock_forever(app: AppHandle, id: String) -> Result<(), String> {
    blocking(move || {
        hello::verify("Remove the lock from this space")?;
        {
            let mut r = rt();
            if let Some(s) = r.state.spaces.iter_mut().find(|s| s.id == id) {
                s.locked = false;
            }
        }
        changed(&app).map(|_| ())
    })
    .await
}

mod hello {
    /// Windows Hello via UserConsentVerifier. Returns "hello" when verified, "unavailable" when
    /// Hello isn't set up (the caller then unlocks on an explicit click only), or an error when
    /// the person cancels or verification fails.
    #[cfg(windows)]
    pub fn verify(message: &str) -> Result<String, String> {
        use windows::core::HSTRING;
        use windows::Security::Credentials::UI::{UserConsentVerificationResult, UserConsentVerifier, UserConsentVerifierAvailability};
        use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let available = UserConsentVerifier::CheckAvailabilityAsync().and_then(|op| op.get()).map_err(|e| e.to_string())?;
        if available != UserConsentVerifierAvailability::Available {
            return Ok("unavailable".into());
        }
        let result = UserConsentVerifier::RequestVerificationAsync(&HSTRING::from(message)).and_then(|op| op.get()).map_err(|e| e.to_string())?;
        if result == UserConsentVerificationResult::Verified {
            Ok("hello".into())
        } else {
            Err("Windows Hello didn't verify you, so the space stays locked.".into())
        }
    }

    #[cfg(not(windows))]
    pub fn verify(_message: &str) -> Result<String, String> {
        Ok("unavailable".into())
    }
}

/// Local notes for a page (any page, including PDFs), kept in %APPDATA%\LensUI\browser\notes.json.
#[tauri::command]
pub fn browser_notes_get(url: String) -> String {
    notes_load(&notes_path()).get(&notes_key(&url)).cloned().unwrap_or_default()
}

#[tauri::command]
pub fn browser_notes_set(url: String, text: String) -> Result<(), String> {
    note_save(&notes_path(), &url, &text)
}

/// Its copy holds the same notes: one that is deleted is gone from both.
const PAGE_NOTES: Rule = Rule { copies: Copies::Same, what: Some("your page notes") };

fn note_save(path: &std::path::Path, url: &str, text: &str) -> Result<(), String> {
    let mut all = notes_load(path);
    let key = notes_key(url);
    if text.trim().is_empty() {
        all.remove(&key);
    } else {
        all.insert(key, text.chars().take(20_000).collect());
    }
    if all.len() > 2000 {
        return Err("Too many page notes; remove some first.".into());
    }
    file::save(path, PAGE_NOTES, &serde_json::to_vec(&all).map_err(|e| e.to_string())?)
}

fn notes_path() -> std::path::PathBuf {
    crate::browser::store::dir().join("notes.json")
}

fn notes_key(url: &str) -> String {
    url.split('#').next().unwrap_or(url).chars().take(2048).collect()
}

fn notes_load(path: &std::path::Path) -> std::collections::BTreeMap<String, String> {
    file::load_json(path, PAGE_NOTES)
}

/// Moves keyboard focus into the page (Take over).
#[tauri::command]
pub async fn browser_focus_page() -> Result<(), String> {
    blocking(move || {
        let (_, view) = host::view_for(None)?;
        view.set_focus().map_err(|e| e.to_string())
    })
    .await
}

// ---- Site permissions (camera, microphone, location, notifications, clipboard, downloads) ----

/// Answers the bar under the address bar: "once", "site" (remember allow) or "block" (remember).
#[tauri::command]
pub fn browser_permission_answer(app: AppHandle, id: u64, answer: String) -> Result<(), String> {
    use crate::browser::permissions::{self, Answer, AnswerSink};
    let answer = Answer::parse(&answer).ok_or("Unknown answer.")?;
    let Some(ask) = AnswerSink::take(id) else { return Ok(()) };
    if answer.remembered() {
        let mut r = rt();
        if permissions::remember(&mut r.state.site_permissions, &ask.origin, &ask.kind, answer) {
            permissions::publish(&r.state.site_permissions);
            host::save(&r);
        }
    }
    let allow = answer.allows();
    let _ = &app;
    #[cfg(windows)]
    {
        let _ = crate::app::mainwatch::on_main(&app, "a site permission", move || {
            permissions::win::settle(id, allow);
        });
    }
    #[cfg(not(windows))]
    let _ = allow;
    Ok(())
}

// ---- Always use secure connections: a site with no working https ----

/// Sites waiting on the bar's answer (for a browser window that opens after they arrived).
#[tauri::command]
pub fn browser_insecure_waiting() -> Vec<crate::browser::secure::InsecureOffer> {
    crate::browser::secure::waiting()
}

/// Answers the bar: `open` goes to the site without a secure connection (and stops asking about
/// that site until Lens closes); otherwise the tab stays where it is.
#[tauri::command]
pub async fn browser_insecure_answer(app: AppHandle, tab: String, open: bool) -> Result<(), String> {
    blocking(move || {
        let Some(url) = crate::browser::secure::answer(&app, &tab, open) else { return Ok(()) };
        let (_, view) = host::view_for(Some(&tab))?;
        view.navigate(url.parse().map_err(|_| "That address isn't a valid URL.".to_string())?).map_err(|e| e.to_string())
    })
    .await
}

/// Requests still waiting for an answer (for a browser window that opens after they arrived).
#[tauri::command]
pub fn browser_permissions_waiting() -> Vec<crate::browser::permissions::PermissionAsk> {
    crate::browser::permissions::AnswerSink::waiting()
}

/// Every remembered answer: origin → kind → allowed.
#[tauri::command]
pub fn browser_permissions_list() -> std::collections::BTreeMap<String, std::collections::BTreeMap<String, bool>> {
    rt().state.site_permissions.clone()
}

/// Forgets one kind for a site, or the whole site when `kind` is null. The site asks again next time.
#[tauri::command]
pub fn browser_permission_forget(origin: String, kind: Option<String>) -> std::collections::BTreeMap<String, std::collections::BTreeMap<String, bool>> {
    use crate::browser::permissions;
    let mut r = rt();
    permissions::forget(&mut r.state.site_permissions, &origin, kind.as_deref());
    permissions::publish(&r.state.site_permissions);
    host::save(&r);
    r.state.site_permissions.clone()
}

// ---------------------------------------------------------------------------------------------
// Split view

/// Split view: `with` (put `other`, or the most recent other tab, beside `tab`), `close`,
/// `swap`, `ratio` (0.2–0.8). `tab` defaults to the active tab.
#[tauri::command]
pub async fn browser_split(app: AppHandle, action: String, tab: Option<String>, other: Option<String>, ratio: Option<f64>) -> Result<BrowserView, String> {
    blocking(move || {
        {
            let mut r = rt();
            let tab = tab.or_else(|| r.state.active_tab.clone()).ok_or("No tab is open.")?;
            match action.as_str() {
                "with" => {
                    let space = r.state.tab(&tab).map(|t| t.space_id.clone()).ok_or("That tab is closed.")?;
                    let other = match other {
                        Some(o) => o,
                        None => r
                            .state
                            .tabs
                            .iter()
                            .filter(|t| t.id != tab && t.space_id == space && t.archived_ms.is_none())
                            .max_by_key(|t| t.last_active_ms)
                            .map(|t| t.id.clone())
                            .ok_or("Open another tab to split with.")?,
                    };
                    r.state.split_with(&tab, &other)?;
                    let now = host::now();
                    if r.state.active_tab.as_deref() != Some(tab.as_str()) && r.state.active_tab.as_deref() != Some(other.as_str()) {
                        r.state.activate(&tab, now)?;
                    }
                }
                "close" => {
                    r.state.unsplit(&tab);
                }
                // Another tab joins the split on this page (up to four).
                "add" => {
                    let other = other.ok_or("Pick a tab to add.")?;
                    r.state.split_add(&tab, &other)?;
                    let now = host::now();
                    if !host::on_screen(&r.state, &tab) {
                        r.state.activate(&tab, now)?;
                    }
                }
                // One tab leaves; the others stay side by side.
                "leave" => {
                    r.state.leave_split(&tab);
                }
                "swap" => {
                    r.state.swap_split(&tab);
                }
                "ratio" => {
                    r.state.set_split_ratio(&tab, ratio.unwrap_or(0.5)).ok_or("That tab isn't in a split.")?;
                }
                _ => return Err("Unknown split action.".into()),
            }
        }
        changed(&app)
    })
    .await
}

// ---------------------------------------------------------------------------------------------
// Ads and trackers, favicons, privacy

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Shield {
    /// Blocking is on in settings.
    pub on: bool,
    /// The site of the tab's page (what the toggle applies to).
    pub site: String,
    /// The person turned blocking off on this site.
    pub allowed: bool,
    /// Requests blocked on this page since it started loading.
    pub blocked: u32,
}

/// The address bar's shield for a tab (default: the active one).
#[tauri::command]
pub fn browser_shield(tab: Option<String>) -> Shield {
    let r = rt();
    let id = tab.or_else(|| r.state.active_tab.clone()).unwrap_or_default();
    let url = r.state.tab(&id).map(|t| t.url.clone()).unwrap_or_default();
    let site = crate::browser::filter::host_of(&url).map(|h| crate::browser::blocklist::site_for(&h)).unwrap_or_default();
    Shield {
        on: r.state.settings.block_trackers,
        allowed: !site.is_empty() && r.state.settings.blocking_allow.contains(&site),
        site,
        blocked: crate::browser::blocklist::blocked_on(&id),
    }
}

/// Turns blocking off (`allow: true`) or back on for a site, then reloads the tab.
#[tauri::command]
pub async fn browser_shield_allow(app: AppHandle, site: String, allow: bool) -> Result<Shield, String> {
    blocking(move || {
        let site = crate::browser::blocklist::site_for(site.trim());
        if site.is_empty() {
            return Err("No site to change.".into());
        }
        {
            let mut r = rt();
            let list = &mut r.state.settings.blocking_allow;
            list.retain(|s| s != &site);
            if allow {
                list.push(site.clone());
            }
            r.state.repair_settings();
            crate::browser::blocklist::publish(r.state.settings.block_trackers, &r.state.settings.blocking_allow);
            host::save(&r);
        }
        if let Some((_, v)) = host::active_view() {
            let _ = v.reload();
        }
        host::emit_state(&app);
        Ok(browser_shield(None))
    })
    .await
}

/// Filter lists: what's loaded, when each list was fetched, their licences.
#[tauri::command]
pub fn browser_blocking_status() -> crate::browser::blocklist::BlockingStatus {
    crate::browser::blocklist::status()
}

/// Downloads the filter lists now (Settings › Browser › "Update lists").
#[tauri::command]
pub async fn browser_blocking_update() -> Result<crate::browser::blocklist::BlockingStatus, String> {
    blocking(move || {
        crate::browser::blocklist::update(true)?;
        Ok(crate::browser::blocklist::status())
    })
    .await
}

/// Site icons the core has fetched: host → data URL.
#[tauri::command]
pub fn browser_favicons() -> std::collections::BTreeMap<String, String> {
    crate::browser::icons::all()
}

/// Fetches the icons of pages that haven't been opened yet (bookmarks and pinned tiles), so they show
/// their real site icon instead of a letter. Same rules as after a page loads (`browser::icons`): only
/// when site icons are on, HTTPS only, at most 32 sites a call, one at a time on a worker thread; each
/// icon reaches the frame as a `lens://browser/icons` event.
#[tauri::command]
pub async fn browser_favicons_fetch(app: AppHandle, urls: Vec<String>) -> Result<(), String> {
    use tauri::Emitter;
    if !crate::browser::host::rt().state.settings.favicons {
        return Ok(());
    }
    let urls: Vec<String> = urls.into_iter().filter(|u| u.len() <= 2048 && u.starts_with("https://")).take(32).collect();
    tauri::async_runtime::spawn_blocking(move || {
        for u in urls {
            if let Some((host, data)) = crate::browser::icons::refresh(&u, None) {
                let mut m = serde_json::Map::new();
                m.insert(host, serde_json::Value::String(data));
                let _ = app.emit(crate::browser::icons::EVT_ICONS, serde_json::Value::Object(m));
            }
        }
    })
    .await
    .map_err(|e| e.to_string())
}

/// Forgets every fetched icon (Settings › Browser › Privacy).
#[tauri::command]
pub fn browser_favicons_clear() {
    crate::browser::icons::clear();
}

/// What Lens Browser itself sent this session (not the pages): newest first.
#[tauri::command]
pub fn browser_sent() -> Vec<crate::browser::net::Sent> {
    crate::browser::net::sent()
}

/// Whether Lens Browser is offered to Windows as a browser, and whether it is the default.
#[derive(Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DefaultBrowserStatus {
    pub registered: bool,
    pub is_default: bool,
}

#[tauri::command]
pub fn browser_default_status() -> DefaultBrowserStatus {
    use crate::browser::default_browser as d;
    DefaultBrowserStatus { registered: d::is_registered(&crate::bridge::exe_path()), is_default: d::is_default() }
}

/// "Make Lens Browser the default": registers it with Windows (HKCU only, undone by Remove all
/// Lens changes) and opens Windows' Default apps page on it, where the person picks it. Windows
/// never lets an app make itself the default.
#[tauri::command]
pub async fn browser_make_default() -> Result<DefaultBrowserStatus, String> {
    tauri::async_runtime::spawn_blocking(|| {
        use crate::browser::default_browser as d;
        let exe = crate::bridge::exe_path();
        if !d::is_registered(&exe) {
            d::register(&exe)?;
        }
        crate::win_quick_settings::open_windows_setting(&d::settings_uri())?;
        Ok(browser_default_status())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Takes Lens Browser out of Windows' list of browsers again.
#[tauri::command]
pub async fn browser_unregister_default() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(crate::browser::default_browser::unregister).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod page_note_tests {
    use super::*;

    #[test]
    fn a_page_note_never_costs_the_others() {
        let dir = std::env::temp_dir().join(format!("lens-page-notes-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("notes.json");
        note_save(&path, "https://a.test/#top", "one").unwrap();
        note_save(&path, "https://b.test/", "two").unwrap();
        // Something else wrote over the file: the copy has both, and so does the file after the next note.
        std::fs::write(&path, b"{ \"https://a").unwrap();
        note_save(&path, "https://c.test/", "three").unwrap();
        assert_eq!(notes_load(&path).into_values().collect::<Vec<_>>(), ["one", "two", "three"]);
        // A note that is deleted is in neither.
        note_save(&path, "https://b.test/", " ").unwrap();
        for file in std::fs::read_dir(&dir).unwrap().flatten().filter(|f| !f.file_name().to_string_lossy().contains(".unreadable-")) {
            assert!(!std::fs::read_to_string(file.path()).unwrap().contains("two"), "{:?}", file.file_name());
        }
        let _ = std::fs::remove_dir_all(&dir);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_is_asked_less_while_another_app_is_in_front() {
        let ms = |n| Some(Duration::from_millis(n));
        assert!(asks_now(true, ms(0)) && asks_now(true, None));
        assert!(asks_now(false, None));
        assert!(!asks_now(false, ms(300)));
        assert!(asks_now(false, ms(1200)));
    }
}
