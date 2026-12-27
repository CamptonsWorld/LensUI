//! Surface (window) commands: open / hide / toggle, Top Bar, palette, desktop folder.

use crate::app::fastwin::FastWin as _;
use crate::*;

#[tauri::command]
pub(crate) fn list_monitors_cmd() -> Vec<win_monitors::MonitorInfo> {
    win_monitors::list_monitors()
}

// Reads every item on both desktops (slow on a big or OneDrive-synced desktop) and the
// desktop row asks every 5 s: keep it off the main thread.
#[tauri::command(async)]
pub(crate) fn list_desktop_items_cmd() -> Vec<DesktopItem> {
    crate::blocking::block_here(|| {
        list_desktop_items()
    })
}

// Async: the change waits for Explorer (at most 1.5 s), which must never hold the main thread.
#[tauri::command(async)]
pub(crate) fn set_desktop_icons_hidden_cmd(hide: bool) -> bool {
    crate::blocking::block_here(|| {
        crate::app::desktop_folder::set_user_hidden(hide);
        set_desktop_icons_hidden(hide);
        is_desktop_icons_hidden()
    })
}

// Async so the desktop tab's poll never waits on the main thread (it reads one flag).
#[tauri::command]
pub(crate) async fn get_desktop_icons_hidden_cmd() -> bool {
    is_desktop_icons_hidden()
}

/// Dragging the Desktop tab: `phase` is "start", "move" (once per frame while held), "end" or
/// "cancel". The backend moves the window from the OS cursor; "end" snaps, saves and answers with
/// the edge the tab now sits on (app/desktop_folder.rs).
#[tauri::command]
pub(crate) fn desktop_folder_drag_cmd(
    app: AppHandle,
    phase: String,
    grab_x: Option<f64>,
    grab_y: Option<f64>,
    still: Option<bool>,
) -> Option<crate::app::desktop_folder::DesktopFolderLayout> {
    if let Some(still) = still {
        crate::app::desktop_folder::set_still(still);
    }
    crate::app::desktop_folder::drag(&app, &phase, grab_x.zip(grab_y))
}

/// Moves the Desktop tab without a mouse: `to` is "left" or "right" (stick to that side), "up" or
/// "down" (a step), "free" (off its side) or "home" (the default place, left edge, middle).
#[tauri::command]
pub(crate) fn desktop_folder_move_cmd(app: AppHandle, to: String, still: Option<bool>) -> Option<crate::app::desktop_folder::DesktopFolderLayout> {
    if let Some(still) = still {
        crate::app::desktop_folder::set_still(still);
    }
    crate::app::desktop_folder::move_to(&app, &to)
}

/// The way back: desktop icons shown, the Desktop tab back at the left edge and shown.
#[tauri::command]
pub(crate) fn desktop_folder_bring_back_cmd(app: AppHandle) {
    crate::app::desktop_folder::bring_back(&app)
}

/// Which screen edge the Desktop tab is flush with, so the page can round the right corners.
#[tauri::command]
pub(crate) fn desktop_folder_layout_cmd() -> crate::app::desktop_folder::DesktopFolderLayout {
    crate::app::desktop_folder::layout()
}

/// Windows' own show/hide animation fights the CSS glide on these see-through windows (a zoom
/// on top of our slide reads as a snap). Turn it off per window; harmless if it fails.
#[cfg(windows)]
fn disable_dwm_transitions(win: &tauri::WebviewWindow) {
    use windows::Win32::Foundation::{BOOL, HWND};
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_TRANSITIONS_FORCEDISABLED};
    if let Ok(raw) = win.fast_hwnd() {
        let on = BOOL(1);
        unsafe {
            let _ = DwmSetWindowAttribute(
                HWND(raw.0 as *mut _),
                DWMWA_TRANSITIONS_FORCEDISABLED,
                &on as *const BOOL as *const std::ffi::c_void,
                std::mem::size_of::<BOOL>() as u32,
            );
        }
    }
}

pub(crate) fn glide_show_surface(app: &AppHandle, label: &str, focus: bool) {
    use crate::app::surface_state::{self, Step};
    if crate::commands::power::quitting() {
        return; // Lens is leaving: nothing opens (a shortcut pressed during Quit)
    }
    // A show always wins: it takes a new generation, so a hide still in flight (the page's late
    // "exit done", or the fallback timer) can no longer hide this window.
    let Step::Show(generation) = surface_state::request_show(label) else {
        return;
    };
    // A page suspended while hidden wakes first, so it hears "pre" and its first frame is fresh.
    crate::app::suspend::wake(app, label);
    // Put the page in its start pose before the window appears, so the first visible frame is
    // never the old open (or closed) pose snapping into place.
    let _ = app.emit(
        "lens://surface-glide",
        serde_json::json!({ "label": label, "state": "pre" }),
    );
    // Things open where you invoked them (app/invoker.rs, DESIGN.md "Many displays"). Settings
    // was placed by its open (it joins that display's Dock); the rest are brought over here.
    match label {
        "settings" => {}
        "widgets" => place_widgets_on_invoker(app),
        "approval" => crate::app::notices::place_approval(app),
        _ => crate::app::invoker::carry_to_invoker(app, label),
    }
    // Lens's app windows (Lens Apps, Cleaner, Studio, Arcade) open clear of the Top Bar and Dock.
    crate::app::open_place::keep_clear(app, label);
    if let Some(win) = app.get_webview_window(label) {
        #[cfg(windows)]
        disable_dwm_transitions(&win);
        let _ = win.unminimize();
        if focus {
            if label == "approval" {
                crate::app::notices::remember_keyboard(&win);
            }
            let _ = win.show();
            let _ = win.set_focus();
        } else {
            #[cfg(windows)]
            {
                if let Ok(raw) = win.fast_hwnd() {
                    use windows::Win32::Foundation::HWND;
                    use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
                    unsafe {
                        let _ = ShowWindow(HWND(raw.0 as *mut _), SW_SHOWNOACTIVATE);
                    }
                } else {
                    let _ = win.show();
                }
            }
            #[cfg(not(windows))]
            {
                let _ = win.show();
            }
        }
    }
    let _ = app.emit(
        "lens://surface-glide",
        serde_json::json!({ "label": label, "state": "open" }),
    );
    surface_state::mark_shown(label, generation);
    note_shown(label);
    if label == "approval" {
        crate::app::notices::watch(app);
    }
}

/// The Widget drawer has a fixed spot on its display: it is placed there on the invoking display.
fn place_widgets_on_invoker(app: &AppHandle) {
    let (Some(win), Some(_)) = (app.get_webview_window("widgets"), app.try_state::<AppState>()) else {
        return;
    };
    let cfg = crate::config::snapshot();
    if let Some(mon) = crate::app::invoker::open_on_invoker(app, "widgets", &cfg.func.target_monitor) {
        crate::app::setup::place_by_rule(&cfg, "widgets", &win, &mon);
    }
}

/// When each surface was last shown by `glide_show_surface`. The watcher's click-outside rule for
/// the Launcher (B-128) waits a moment after the show so the click that opened it can't close it;
/// it used to time that from the first watcher pass that noticed the window, which on a busy pass
/// came 100 ms or more after the show, so a real click outside could be ignored (B-131).
static LAST_SHOW: std::sync::Mutex<Option<std::collections::HashMap<String, std::time::Instant>>> =
    std::sync::Mutex::new(None);

pub(crate) fn note_shown(label: &str) {
    let mut g = LAST_SHOW.lock().unwrap_or_else(|e| e.into_inner());
    g.get_or_insert_with(Default::default).insert(label.to_string(), std::time::Instant::now());
}

/// Milliseconds since `label` was last shown through `glide_show_surface`, if it ever was.
pub(crate) fn shown_for_ms(label: &str) -> Option<u128> {
    let g = LAST_SHOW.lock().unwrap_or_else(|e| e.into_inner());
    g.as_ref().and_then(|m| m.get(label)).map(|t| t.elapsed().as_millis())
}

/// When each flyout last started hiding. A flyout's own button blurs it first (which hides it),
/// then the click arrives and would open it again; a click that lands this soon after a hide is
/// the person closing it, so it stays closed (docs/DOCK_SMOOTHNESS.md › Toggles).
static LAST_HIDE: std::sync::Mutex<Option<std::collections::HashMap<String, std::time::Instant>>> =
    std::sync::Mutex::new(None);
pub(crate) const TOGGLE_CLOSE_MS: u128 = 400;

pub(crate) fn note_hidden(label: &str) {
    let mut g = LAST_HIDE.lock().unwrap_or_else(|e| e.into_inner());
    g.get_or_insert_with(Default::default).insert(label.to_string(), std::time::Instant::now());
}

/// Drops the hide time for `label`, so the next click opens it (a close the person didn't make).
pub(crate) fn forget_hidden(label: &str) {
    let mut g = LAST_HIDE.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(m) = g.as_mut() {
        m.remove(label);
    }
}

/// True when `label` started hiding within the last `TOGGLE_CLOSE_MS`.
pub(crate) fn hidden_just_now(label: &str) -> bool {
    let g = LAST_HIDE.lock().unwrap_or_else(|e| e.into_inner());
    g.as_ref()
        .and_then(|m| m.get(label))
        .map(|t| toggle_counts_as_close(t.elapsed().as_millis()))
        .unwrap_or(false)
}

pub(crate) fn toggle_counts_as_close(ms_since_hide: u128) -> bool {
    ms_since_hide < TOGGLE_CLOSE_MS
}

pub(crate) fn glide_hide_surface(app: &AppHandle, label: &str) {
    use crate::app::surface_state::{self, Step};
    let Some(win) = app.get_webview_window(label) else {
        return;
    };
    let visible = win.fast_is_visible().unwrap_or(false);
    if visible {
        note_hidden(label);
    }
    let Step::BeginHide(gen) = surface_state::request_hide(label, visible) else {
        // Not visible, or already closing: one exit is enough.
        return;
    };
    if label == "approval" {
        // Before the exit, not after it: what is typed next goes to the app it was meant for.
        crate::app::notices::return_keyboard(app);
    }
    // The page plays its exit and answers with surface_exit_done_cmd; the window is hidden then,
    // on a finished, see-through frame. The timer below only covers a page that never answers.
    let _ = app.emit(
        "lens://surface-glide",
        serde_json::json!({ "label": label, "state": "closing", "gen": gen }),
    );
    let app_clone = app.clone();
    let label_owned = label.to_string();
    let fallback_ms = exit_fallback_ms(label);
    crate::failsafe::thread::spawn(move || {
        thread::sleep(Duration::from_millis(fallback_ms));
        finish_hide(&app_clone, &label_owned, gen);
    });
}

/// Hides the window if `generation` is still the hide in progress (the page's acknowledgement
/// and the fallback timer both end here; whichever comes second finds nothing to do).
fn finish_hide(app: &AppHandle, label: &str, generation: u64) {
    use crate::app::surface_state::{self, Step};
    if surface_state::acknowledge_hidden(label, generation) == Step::HideNow {
        if let Some(w) = app.get_webview_window(label) {
            crate::app::place::hide_window(&w);
        }
    }
}

/// Surfaces whose page plays the shared glide and reports when its exit is done.
pub(crate) fn has_glide_page(label: &str) -> bool {
    matches!(label, "settings" | "quicksettings" | "palette" | "widgets" | "launcher" | "overview" | "approval" | "conversation")
}

/// How long to wait for a closing surface before hiding it anyway. A glide page normally answers
/// in about 210 ms (--lens-dur-close); other windows have no exit to wait for and keep the old fixed delay.
pub(crate) fn exit_fallback_ms(label: &str) -> u64 {
    if has_glide_page(label) {
        400
    } else {
        185
    }
}

/// The page finished its exit: hide the window now, unless it was reopened in the meantime
/// (`generation` no longer matches).
#[tauri::command]
pub(crate) fn surface_exit_done_cmd(app: AppHandle, label: String, generation: u64) {
    if !has_glide_page(&label) {
        return;
    }
    finish_hide(&app, &label, generation);
}

pub(crate) fn dismiss_other_surfaces(app: &AppHandle, keep: &str) {
    // The surface about to open wakes first if it was suspended, before any event is sent to it.
    crate::app::suspend::wake(app, keep);
    for other in ["palette", "quicksettings", "widgets", "settings", "launcher", "overview"] {
        if other != keep {
            glide_hide_surface(app, other);
            if other == "palette" {
                let _ = app.emit("lens://topbar-search-open", false);
                if keep != "dock" {
                    let _ = app.emit("lens://dock-search-open", false);
                }
            } else if other == "settings" {
                let _ = app.emit("lens://settings-open", false);
            }
        }
    }
    if keep != "desktopfolder" {
        let _ = app.emit("lens://desktopfolder-collapse", true);
    }
}

/// Sizes and places a window that positions itself from its page (the Command edge shelf) in one
/// native step (docs/SMOOTHNESS.md, G-12). The page used to call `setSize` and then
/// `setPosition`: two operations, with a torn frame between them on a see-through window.
/// Logical pixels, as the page measures them.
#[tauri::command]
pub(crate) fn place_surface_cmd(app: AppHandle, label: String, x: f64, y: f64, w: f64, h: f64) {
    // Only windows whose page owns their placement may use this.
    if label != "edgeshelf" {
        return;
    }
    if ![x, y, w, h].iter().all(|v| v.is_finite()) || w < 1.0 || h < 1.0 {
        return;
    }
    let Some(win) = app.get_webview_window(&label) else {
        return;
    };
    let scale = win.fast_scale_factor().unwrap_or(1.0);
    let px = |v: f64| (v * scale).round();
    crate::app::place::place_window(&win, px(x) as i32, px(y) as i32, px(w).max(1.0) as u32, px(h).max(1.0) as u32);
}

#[tauri::command]
pub(crate) fn set_desktop_folder_expanded_cmd(app: AppHandle, expanded: bool, wide: Option<bool>) -> Option<(f64, f64)> {
    let win = app.get_webview_window("desktopfolder")?;
    if expanded {
        dismiss_other_surfaces(&app, "desktopfolder");
    }
    // The tab sits wherever the person dragged it; the drawer grows out of it. The answer is the
    // tab's centre inside the window, where the drawer's items fly out from and back to.
    // `wide` is the Organise view: a bigger drawer with room for the preview next to the choices.
    let origin = crate::app::desktop_folder::place(&app, &win, expanded, wide.unwrap_or(false));
    {
        let _ = win.set_always_on_top(expanded);
        if expanded {
            let _ = win.set_focus();
        } else {
            #[cfg(windows)]
            if let Ok(raw) = win.fast_hwnd() {
                use windows::Win32::Foundation::HWND;
                use windows::Win32::UI::WindowsAndMessaging::{
                    SetWindowPos, HWND_BOTTOM, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
                };
                unsafe {
                    let _ = SetWindowPos(
                        HWND(raw.0 as *mut _),
                        HWND_BOTTOM,
                        0,
                        0,
                        0,
                        0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                    );
                }
            }
        }
    }
    origin
}

#[tauri::command]
pub(crate) fn get_topbar_visible_cmd(state: State<AppState>) -> bool {
    state.topbar_visible.load(std::sync::atomic::Ordering::Relaxed)
}

#[tauri::command]
pub(crate) fn sync_topbar_search_cmd(app: AppHandle, state: State<AppState>, query: String, open: bool) {
    state
        .topbar_search_open
        .store(open, std::sync::atomic::Ordering::Relaxed);
    let existing = if open {
        let retry_query = query.clone();
        ensure_window(&app, "palette", move |a| {
            let st = a.state::<AppState>();
            sync_topbar_search_cmd(a.clone(), st, retry_query, true)
        })
    } else {
        app.get_webview_window("palette")
    };
    let Some(win) = existing else {
        return;
    };
    if open {
        // Searching from the bar shows it. The shared flag says so too, so the auto-hide
        // watcher (the one owner) can hide it again once Search closes and the pointer leaves.
        state.topbar_visible.store(true, std::sync::atomic::Ordering::Relaxed);
        if let Some(tb) = app.get_webview_window("topbar") {
            crate::app::place::set_click_through(&tb, false);
            let _ = tb.show();
        }
        let _ = app.emit("lens://topbar-visible", true);
    }
    if !open {
        glide_hide_surface(&app, "palette");
        let _ = app.emit("lens://topbar-search-open", false);
        return;
    }
    let was_visible = win.fast_is_visible().unwrap_or(false) && !win.fast_is_minimized().unwrap_or(false);
    if !was_visible {
        dismiss_other_surfaces(&app, "palette");
        let cfg = crate::config::snapshot();
        if let Some(mon) = crate::app::invoker::open_on_invoker(&app, "palette", &cfg.func.target_monitor) {
            let pos = mon.position();
            let size = mon.size();
            let scale = mon.scale_factor();
            let pal_w = (640.0 * scale) as u32;
            let pal_h = (500.0 * scale) as u32;
            let bar_h = ((cfg.top_bar.height as f64) * scale) as i32
                + if cfg.top_bar.floating { (10.0 * scale) as i32 } else { 0 };
            let x = pos.x + size.width as i32 - pal_w as i32;
            let y = pos.y + bar_h;
            crate::app::place::place_window(&win, x, y, pal_w, pal_h);
        }
        glide_show_surface(&app, "palette", false);
        // The query is typed in the bar, so the bar takes the keyboard (0.7.3 clean-PC check: a
        // click opened Search, but typing went nowhere).
        if let Some(tb) = app.get_webview_window("topbar") {
            let _ = tb.set_focus();
            crate::app::renderer::focus_page(&tb);
        }
        let _ = app.emit("lens://topbar-search-open", true);
        let _ = app.emit("lens://palette-anchor", "top-right");
    }
    let _ = app.emit("lens://palette-query", &query);
}

/// Where Alt+Space (and the tray's and a hot corner's Search) sends you. Search is typed in the
/// Top Bar's pill or in the Dock's own search: with the pill off (the default since 0.7.3) the key
/// opens the Dock's search (0.7.3 clean-PC check: it showed the results panel with no field to
/// type in). Pressed again while search is open, it closes it.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum SearchKey {
    Close,
    TopBar,
    Dock,
    Launcher,
}

pub(crate) fn search_key_goes(palette_open: bool, bar_has_search: bool, dock: bool) -> SearchKey {
    if palette_open {
        SearchKey::Close
    } else if bar_has_search {
        SearchKey::TopBar
    } else if dock {
        SearchKey::Dock
    } else {
        SearchKey::Launcher
    }
}

pub(crate) fn search_key(app: AppHandle) {
    let cfg = crate::config::snapshot();
    let palette_open = app
        .get_webview_window("palette")
        .map(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false))
        .unwrap_or(false);
    let dock = app.get_webview_window("dock");
    match search_key_goes(palette_open, cfg.top_bar.enabled && cfg.top_bar.show_search, dock.is_some()) {
        SearchKey::Close => hide_surface(app.clone(), app.state::<AppState>(), "palette".into()),
        SearchKey::TopBar => sync_topbar_search_cmd(app.clone(), app.state::<AppState>(), String::new(), true),
        SearchKey::Dock => {
            let Some(dock) = dock else { return };
            // The Dock takes the keyboard first, and is held shown before its page opens search,
            // so the watcher neither hides it nor closes the search as a menu nobody points at.
            crate::app::place::set_click_through(&dock, false);
            let _ = dock.set_focus();
            crate::app::watcher::search_opened_by_key(true);
            *app.state::<AppState>().dock_menu_open.lock().unwrap_or_else(|e| e.into_inner()) = true;
            crate::app::watcher::nudge();
            let _ = app.emit_to("dock", "lens://dock-search-key", ());
        }
        SearchKey::Launcher => toggle_surface(app, "launcher".into()),
    }
}

/// Search from a button in a page (Lens Magic's quick actions): the same as Alt+Space.
#[tauri::command]
pub(crate) fn open_search_cmd(app: AppHandle) {
    search_key(app);
}

#[tauri::command]
pub(crate) fn submit_topbar_search_cmd(app: AppHandle) {
    let _ = app.emit("lens://palette-submit", true);
}

#[tauri::command]
pub(crate) fn toggle_palette_anchored(app: AppHandle, state: State<AppState>, anchor: String) {
    let retry_anchor = anchor.clone();
    let Some(win) = ensure_window(&app, "palette", move |a| {
        let st = a.state::<AppState>();
        toggle_palette_anchored(a.clone(), st, retry_anchor)
    }) else {
        return;
    };
    let visible = win.fast_is_visible().unwrap_or(false);
    let minimized = win.fast_is_minimized().unwrap_or(false);
    if visible && !minimized {
        crate::app::place::hide_window(&win);
        let _ = app.emit("lens://dock-search-open", false);
        return;
    }

    // Mutual exclusion across ALL surfaces (closes Control Center, Quick Settings, Widgets, Desktop Drawer cleanly)
    dismiss_other_surfaces(&app, "palette");

    let cfg = crate::config::snapshot();
    if let Some(mon) = crate::app::invoker::open_on_invoker(&app, "palette", &cfg.func.target_monitor) {
        let pos = mon.position();
        let size = mon.size();
        let work = mon.work_area();
        let scale = mon.scale_factor();
        let bar_h = ((cfg.top_bar.height as f64) * scale) as i32
            + if cfg.top_bar.floating { (10.0 * scale) as i32 } else { 0 };
        let bottom_edge = if cfg.func.hide_native_taskbar {
            pos.y + size.height as i32
        } else {
            work.position.y + work.size.height as i32
        };

        let main_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
        let (pill, dock_w) = dock_pill_on(&app, &mon, main_w);
        let (pal_w, pal_h, x, y) = if anchor == "bottom-dock" {
            // The search tray has its own width (app/flyout_geom.rs): a narrow Dock style never
            // squeezes it and the Taskbar style opens it where Windows Search opens.
            let dock_pill_h = ((win_previews::clamp_icon_size(cfg.dock.icon_size) + 19.0) * scale).round() as i32;
            let margin_bottom = (cfg.dock.grounded_margin_bottom as f64 * scale).round() as i32;
            let r = crate::app::flyout_geom::search_rect_bottom(
                &crate::app::flyout_geom::Monitor {
                    x: pos.x,
                    w: size.width as i32,
                    bottom: bottom_edge,
                    top: pos.y + bar_h + (6.0 * scale) as i32,
                    scale,
                },
                &crate::app::flyout_geom::DockInput {
                    style: &cfg.dock.style,
                    alignment: &cfg.dock.alignment,
                    pill_w_logical: dock_w,
                    pill_h: dock_pill_h,
                    margin_bottom,
                },
                412.0,
            );
            (r.w, r.h, r.x, r.y)
        } else {
            // "top-right" flush directly beneath Top Bar at the top-right corner (0px gap!)
            let w = (520.0 * scale) as u32;
            let h = (440.0 * scale) as u32;
            (w, h, pos.x + size.width as i32 - w as i32, pos.y + bar_h)
        };

        let (x, y) = if anchor == "bottom-dock" {
            crate::app::integration::side_dock_flyout(
                &cfg, &mon, pill, bar_h, bottom_edge, pal_w, pal_h,
                win_monitors::FlyoutAlign::Center,
            )
            .unwrap_or((x, y))
        } else {
            (x, y)
        };
        crate::app::place::place_window(&win, x, y, pal_w, pal_h);
    }

    let _ = win.unminimize();
    if anchor == "bottom-dock" {
        // Show popup WITHOUT stealing focus from the Dock's expanding-glide search bar!
        #[cfg(windows)]
        {
            if let Ok(raw) = win.fast_hwnd() {
                use windows::Win32::Foundation::HWND;
                use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_SHOWNOACTIVATE};
                unsafe {
                    let _ = ShowWindow(HWND(raw.0 as *mut _), SW_SHOWNOACTIVATE);
                }
            } else {
                let _ = win.show();
            }
        }
        #[cfg(not(windows))]
        {
            let _ = win.show();
        }
        let _ = app.emit("lens://dock-search-open", true);
    } else {
        let _ = win.show();
        let _ = win.set_focus();
        let _ = app.emit("lens://dock-search-open", false);
    }
    let _ = app.emit("lens://palette-anchor", &anchor);
}

static QS_LAST_TAB: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

/// Hover-to-open for the Top Bar's Volume and Quick settings buttons (DESIGN.md §5.0.3). The page
/// does the intent check (the pointer rests on the button) and reports here; Lens Core closes the
/// flyout once the real cursor has been off both the button and the flyout for `QS_HOVER_GRACE_MS`,
/// since the flyout is its own window and only Core sees the cursor over both.
pub(crate) struct QsHover {
    /// The open flyout came from a hover and hasn't been clicked: it closes when the pointer goes.
    pub active: bool,
    /// The pointer is on one of the hover buttons (as the Top Bar page reports).
    pub on_button: bool,
    /// Bumped by each hover open, so an older watcher stops.
    pub generation: u64,
    /// A click waits for the flyout to be built (start-up, first use): a hover never takes its place.
    pub click_waits: Option<std::time::Instant>,
}

/// A waiting click older than this was dropped (its window could not be built).
const QS_CLICK_WAIT_LIMIT: Duration = Duration::from_secs(35);

pub(crate) const QS_HOVER_GRACE_MS: u128 = 300;
const QS_HOVER_TICK_MS: u64 = 60;

static QS_HOVER: std::sync::Mutex<QsHover> =
    std::sync::Mutex::new(QsHover { active: false, on_button: false, generation: 0, click_waits: None });

pub(crate) fn qs_hover_state() -> std::sync::MutexGuard<'static, QsHover> {
    QS_HOVER.lock().unwrap_or_else(|e| e.into_inner())
}

/// True (and pins the flyout) when it is open from a hover.
fn qs_hover_take_pin() -> bool {
    let mut h = qs_hover_state();
    std::mem::replace(&mut h.active, false)
}

/// Whether the hover-opened flyout should close now: off the button and off the flyout for longer
/// than the grace period. `outside_ms` is how long the pointer has been off both.
pub(crate) fn qs_hover_should_close(on_button: bool, over_flyout: bool, outside_ms: u128) -> bool {
    !on_button && !over_flyout && outside_ms >= QS_HOVER_GRACE_MS
}

fn another_flyout_open(app: &AppHandle) -> bool {
    ["palette", "widgets", "settings", "launcher", "overview"].iter().any(|l| {
        app.get_webview_window(l)
            .map(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false))
            .unwrap_or(false)
    })
}

fn cursor_over(app: &AppHandle, win: &tauri::WebviewWindow) -> bool {
    let (Ok(c), Ok(p), Ok(sz)) = (app.cursor_position(), win.fast_outer_position(), win.fast_outer_size()) else {
        return false;
    };
    c.x >= p.x as f64 && c.y >= p.y as f64 && c.x < (p.x + sz.width as i32) as f64 && c.y < (p.y + sz.height as i32) as f64
}

/// Pure (tested): whether the pointer is on a hover button. The page says so (`reported`), and its
/// word stands only while the real cursor is on the bar: a bar that hides under the pointer may
/// never report "leave". `on_bar` is `None` when Windows doesn't say.
pub(crate) fn qs_hover_on_button(reported: bool, on_bar: Option<bool>) -> bool {
    reported && on_bar.unwrap_or(true)
}

/// Whether the pointer rests on one of the Top Bar's hover buttons right now.
fn qs_hover_still_on(app: &AppHandle) -> bool {
    let reported = qs_hover_state().on_button;
    let bars: Vec<tauri::WebviewWindow> =
        app.webview_windows().into_iter().filter(|(l, _)| l == "topbar" || l.starts_with("topbar-")).map(|(_, w)| w).collect();
    let on_bar = (reported && app.cursor_position().is_ok() && !bars.is_empty()).then(|| bars.iter().any(|b| cursor_over(app, b)));
    qs_hover_on_button(reported, on_bar)
}

/// Marks the flyout as hover-opened and watches the cursor until it closes, is clicked, or hides.
fn qs_hover_watch(app: &AppHandle) {
    let generation = {
        let mut h = qs_hover_state();
        h.active = true;
        h.generation = h.generation.wrapping_add(1);
        h.generation
    };
    let app = app.clone();
    crate::failsafe::thread::spawn(move || {
        let mut outside_since: Option<std::time::Instant> = None;
        loop {
            thread::sleep(Duration::from_millis(QS_HOVER_TICK_MS));
            {
                let h = qs_hover_state();
                if !h.active || h.generation != generation {
                    return;
                }
            }
            let on_button = qs_hover_still_on(&app);
            let Some(qs) = app.get_webview_window("quicksettings") else { return };
            if !qs.fast_is_visible().unwrap_or(false) || qs.fast_is_minimized().unwrap_or(false) {
                qs_hover_state().active = false;
                return;
            }
            let over = cursor_over(&app, &qs);
            let outside_ms = if on_button || over {
                outside_since = None;
                0
            } else {
                outside_since.get_or_insert_with(std::time::Instant::now).elapsed().as_millis()
            };
            if qs_hover_should_close(on_button, over, outside_ms) {
                {
                    let mut h = qs_hover_state();
                    if !h.active || h.generation != generation {
                        return;
                    }
                    h.active = false;
                }
                glide_hide_surface(&app, "quicksettings");
                // A hover close isn't the person closing it: a click right after opens it again.
                forget_hidden("quicksettings");
                return;
            }
        }
    });
}

/// From the Top Bar page: `over` when the pointer reaches a hover button, `open` once it has
/// rested there, `leave` when it goes. From the Quick settings page: `pin` on any press inside it,
/// so a flyout the person is using stays open like one they clicked open.
#[tauri::command]
pub(crate) fn qs_hover_cmd(
    app: AppHandle,
    state: State<AppState>,
    phase: String,
    tab: Option<String>,
    section: Option<String>,
) {
    match phase.as_str() {
        "over" => qs_hover_state().on_button = true,
        "leave" => qs_hover_state().on_button = false,
        "pin" => qs_hover_state().active = false,
        "open" => {
            let Some(tab) = tab.filter(|t| matches!(t.as_str(), "audio" | "quick")) else { return };
            qs_hover_state().on_button = true;
            open_quicksettings(app, state, tab, section, None, true);
        }
        _ => {}
    }
}

/// The pill (CSS px inside its window) and pill width (logical px) of the Dock on `mon`, for a
/// flyout that opens from it. Another display's own Dock reports its pill separately; the main
/// Dock (or no Dock on that display) uses the main Dock's measurements.
fn dock_pill_on(app: &AppHandle, mon: &tauri::window::Monitor, main_w: f64) -> ((i32, i32, i32, i32), f64) {
    match crate::app::invoker::dock_on(app, mon) {
        Some(d) if d.label != "dock" && d.pill_css.2 > 0 => (d.pill_css, d.pill_css.2 as f64),
        _ => (win_previews::pill_rect_css(), main_w),
    }
}

#[tauri::command]
pub(crate) fn open_quicksettings_tab_cmd(
    app: AppHandle,
    state: State<AppState>,
    tab: String,
    section: Option<String>,
    anchor: Option<String>,
) {
    open_quicksettings(app, state, tab, section, anchor, false);
}

/// Opens Quick settings on `tab`. A click (`hover` false) toggles: the same tab closes it. A rest
/// of the pointer on a Top Bar button (`hover` true, from `qs_hover_cmd`) only ever opens, without
/// taking focus from the app in front, and never replaces another open flyout.
fn open_quicksettings(
    app: AppHandle,
    state: State<AppState>,
    tab: String,
    section: Option<String>,
    anchor: Option<String>,
    hover: bool,
) {
    let anchor_mode = anchor.unwrap_or_else(|| "top-right".into());
    let (retry_tab, retry_section, retry_anchor) =
        (tab.clone(), section.clone(), anchor_mode.clone());
    {
        let mut h = qs_hover_state();
        if !hover {
            h.click_waits = Some(std::time::Instant::now());
        } else if h.click_waits.is_some_and(|at| at.elapsed() < QS_CLICK_WAIT_LIMIT) {
            return; // the click opens it, on its own tab, and keeps it open
        }
    }
    if let Some(qs) = ensure_window(&app, "quicksettings", move |a| {
        // The build took a moment (Lens starting, the first use). A hover opens the flyout only if
        // the pointer is still there: it used to pop up by itself, with nobody near the button.
        if hover && !qs_hover_still_on(&a) {
            return;
        }
        let st = a.state::<AppState>();
        open_quicksettings(a.clone(), st, retry_tab, retry_section, Some(retry_anchor), hover)
    }) {
        qs_hover_state().click_waits = None;
        let qs_open_now = qs.fast_is_visible().unwrap_or(false) && !qs.fast_is_minimized().unwrap_or(false);
        if hover {
            if qs_open_now {
                // Already open (by hover or by a click): resting on the other button switches
                // the tab in place; the same tab has nothing to do.
                let mut last = QS_LAST_TAB.lock().unwrap_or_else(|e| e.into_inner());
                if last.as_deref() != Some(tab.as_str()) {
                    *last = Some(tab.clone());
                    drop(last);
                    let _ = app.emit(
                        "lens://qs-tab",
                        serde_json::json!({ "tab": tab, "section": section, "anchor": anchor_mode }),
                    );
                }
                return;
            }
            if another_flyout_open(&app) {
                return;
            }
        } else if qs_open_now && qs_hover_take_pin() {
            // A click on the button of a flyout the hover just opened keeps it open (the person
            // reached for it); the next click closes it.
            *QS_LAST_TAB.lock().unwrap_or_else(|e| e.into_inner()) = Some(tab.clone());
            let _ = qs.set_focus();
            let _ = app.emit(
                "lens://qs-tab",
                serde_json::json!({ "tab": tab, "section": section, "anchor": anchor_mode }),
            );
            return;
        }
        // A press on the button of an open panel closes it (any anchor): same tab → close, another
        // tab → switch to it. A press right after the panel hid itself on blur (the same click)
        // also counts as closing it, so it doesn't come straight back.
        let qs_open = qs.fast_is_visible().unwrap_or(false) && !qs.fast_is_minimized().unwrap_or(false);
        let same_tab = {
            let mut last = QS_LAST_TAB.lock().unwrap_or_else(|e| e.into_inner());
            let same = last.as_deref() == Some(tab.as_str());
            *last = Some(tab.clone());
            same
        };
        if !hover
            && ((qs_open && (same_tab || anchor_mode == "bottom-right"))
                || (!qs_open && same_tab && hidden_just_now("quicksettings")))
        {
            if qs_open {
                glide_hide_surface(&app, "quicksettings");
            }
            // A press on the Quick Settings button never leaves another flyout behind, even when
            // it counts as closing the panel: "hidden just now" is also true when the panel was
            // just dismissed by the Launcher (or any flyout) opening, and this early return used
            // to skip the dismissal, leaving the Launcher open (B-131).
            dismiss_other_surfaces(&app, "quicksettings");
            return;
        }
        dismiss_other_surfaces(&app, "quicksettings");

        let cfg = crate::config::snapshot();
        let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
        // Opens on the display it was invoked from, by that display's Dock (app/invoker.rs).
        if let Some(mon) = crate::app::invoker::open_on_invoker(&app, "quicksettings", &cfg.func.target_monitor) {
            let (pill, dock_w) = dock_pill_on(&app, &mon, dock_w);
            let pos = mon.position();
            let size = mon.size();
            let work = mon.work_area();
            let scale = mon.scale_factor();
            let qs_w = (404.0 * scale) as u32;
            let qs_h = (580.0 * scale) as u32;
            let bar_h = ((cfg.top_bar.height as f64) * scale) as i32
                + if cfg.top_bar.floating { (10.0 * scale) as i32 } else { 0 };
            let bottom_edge = if cfg.func.hide_native_taskbar {
                pos.y + size.height as i32
            } else {
                work.position.y + work.size.height as i32
            };

            let (x, y) = if anchor_mode == "bottom-right" {
                let dock_pill_h = ((win_previews::clamp_icon_size(cfg.dock.icon_size) + 18.0) * scale) as i32;
                let margin_bottom = (cfg.dock.grounded_margin_bottom as f64 * scale) as i32;
                let dock_right = pos.x + ((size.width as i32 + (dock_w * scale) as i32) / 2);
                let target_x = (dock_right - qs_w as i32).max(pos.x + 8);
                let target_y =
                    (bottom_edge - dock_pill_h - margin_bottom - qs_h as i32 + 1).max(pos.y + bar_h + 6);
                (target_x, target_y)
            } else {
                (pos.x + size.width as i32 - qs_w as i32, pos.y + bar_h)
            };
            let (x, y) = if anchor_mode == "bottom-right" {
                crate::app::integration::side_dock_flyout(
                    &cfg, &mon, pill, bar_h, bottom_edge, qs_w, qs_h,
                    win_monitors::FlyoutAlign::End,
                )
                .unwrap_or((x, y))
            } else {
                (x, y)
            };
            crate::app::place::place_window(&qs, x, y, qs_w, qs_h);
        }

        // The tab goes to the page before the window is shown: events reach a page in order, so
        // it has switched (and asked for fresh values) by the time the open glide starts. Sent
        // after the show, the last tab used was on screen first and then slid to this one.
        let _ = app.emit(
            "lens://qs-tab",
            serde_json::json!({ "tab": tab, "section": section, "anchor": anchor_mode }),
        );
        if hover {
            qs_hover_watch(&app);
        } else {
            qs_hover_state().active = false;
        }
        glide_show_surface(&app, "quicksettings", !hover);
    }
    // Not built yet: the build replays this whole open (ensure_window), tab and all.
}

pub(crate) fn surface_ready_set() -> &'static Mutex<std::collections::HashSet<String>> {
    static SET: std::sync::OnceLock<Mutex<std::collections::HashSet<String>>> =
        std::sync::OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashSet::new()))
}

/// Called by each surface page once it has mounted and registered its event listeners.
#[tauri::command]
pub(crate) fn surface_ready_cmd(label: String) {
    crate::app::loadguard::beat(&label);
    // A window that stepped aside when its renderer failed comes back now (app/renderer.rs).
    crate::app::renderer::page_back(&label);
    surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).insert(label);
}

/// Pop-outs that only ever open through [`glide_show_surface`]. Not Search: from the Dock it is
/// shown without the glide, so its page has to stand in its open pose.
const GLIDE_ONLY: [&str; 5] = ["quicksettings", "settings", "widgets", "launcher", "overview"];

/// A pop-out's page has just begun to listen and asks how to stand. `true`: its window is hidden and
/// will glide in, so the page waits see-through. It used to wait fully drawn, and its first open
/// after a start flashed the finished panel before the glide began.
#[tauri::command]
pub(crate) async fn surface_rests_closed_cmd(app: AppHandle, label: String) -> bool {
    GLIDE_ONLY.contains(&label.as_str())
        && crate::app::surface_state::is_settled(&label)
        && app.get_webview_window(&label).is_some_and(|w| !w.fast_is_visible().unwrap_or(true))
}

/// The pointer reached a control that opens `label` (`data-opens`, src/ui/motion/origin.ts). A page
/// suspended while hidden wakes now, during the moment it takes to press or rest, so the pop-out
/// opens ready. Nothing is shown, and a page nobody opens goes back to sleep.
#[tauri::command]
pub(crate) async fn surface_warm_cmd(app: AppHandle, label: String) {
    if crate::app::suspend::SUSPENDABLE.contains(&label.as_str()) {
        crate::app::suspend::wake(&app, &label);
    }
}

/// The Settings page last asked for (`lens://settings-tab`, sent by any page or by Lens itself), and when.
struct SettingsAsk {
    target: String,
    at: std::time::Instant,
}

static SETTINGS_ASK: Mutex<Option<SettingsAsk>> = Mutex::new(None);

/// An ask older than this is over: the person has moved on.
const SETTINGS_ASK_FRESH: Duration = Duration::from_secs(30);

/// Notes every `lens://settings-tab`. Most ways into a page of Settings open the window and then
/// send this event at once; while the window was still being built (on first use, at start-up, or
/// again after Light closed it) no page was listening yet, and Settings opened on Quick settings
/// instead of the page asked for (ORION, 2026-12-14: "shows the wrong window"). So a Settings page
/// asks what it missed as soon as its own listener is in place ([`settings_asked_cmd`]). Sending the
/// event again when the page said it was ready was too early on a busy PC: that word overtakes a
/// listener on its way here, because one waits for the main thread and the other for a free worker
/// (seen on GitHub's Windows PC, 2026-12-24).
pub(crate) fn watch_settings_asks(app: &AppHandle) {
    use tauri::Listener as _;
    app.listen_any("lens://settings-tab", |e| {
        let Ok(target) = serde_json::from_str::<String>(e.payload()) else { return };
        if !target.is_empty() {
            *SETTINGS_ASK.lock().unwrap_or_else(|e| e.into_inner()) = Some(SettingsAsk { target, at: std::time::Instant::now() });
        }
    });
}

/// Pure (tested): an ask is given once, and only while it is fresh.
fn take_settings_ask(ask: &mut Option<SettingsAsk>, now: std::time::Instant) -> Option<String> {
    ask.take().filter(|a| now.saturating_duration_since(a.at) < SETTINGS_ASK_FRESH).map(|a| a.target)
}

/// The page Settings was asked for before this Settings page began to listen, or just before it was
/// loaded again. Told once, so a page that fails to draw is not opened over and over.
#[tauri::command]
pub(crate) fn settings_asked_cmd() -> Option<String> {
    let asked = take_settings_ask(&mut SETTINGS_ASK.lock().unwrap_or_else(|e| e.into_inner()), std::time::Instant::now());
    if let Some(target) = &asked {
        crate::tester::log("info", "surface", &format!("Settings is listening now, and was last asked for {target}"));
    }
    asked
}

/// Heartbeat from the always-on pages (Dock, Top Bar, desktop tab), every few seconds. A visible
/// window whose page stops sending it is reloaded (docs/FAILSAFE.md §1, `app::loadguard`).
#[tauri::command]
pub(crate) fn surface_alive_cmd(label: String) {
    crate::app::loadguard::heard(&label);
}

// Async: the Dock asks every few seconds, and the answer needs no main thread (FastWin).
#[tauri::command]
pub(crate) async fn is_surface_visible_cmd(app: AppHandle, label: String) -> bool {
    app.get_webview_window(&label)
        .map(|w| w.fast_is_visible().unwrap_or(false) && !w.fast_is_minimized().unwrap_or(false))
        .unwrap_or(false)
}

#[tauri::command]
pub(crate) fn toggle_surface(app: AppHandle, label: String) {
    let retry_label = label.clone();
    if let Some(win) = ensure_window(&app, &label, move |a| toggle_surface(a, retry_label)) {
        let visible = win.fast_is_visible().unwrap_or(false);
        let minimized = win.fast_is_minimized().unwrap_or(false);
        if visible && !minimized {
            if label == "settings" {
                let _ = app.emit("lens://settings-open", false);
            } else if label == "palette" {
                let _ = app.emit("lens://dock-search-open", false);
                let _ = app.emit("lens://topbar-search-open", false);
            }
            glide_hide_surface(&app, &label);
        } else {
            dismiss_other_surfaces(&app, &label);
            if label == "settings" {
                if let Some(state) = app.try_state::<AppState>() {
                    let cfg = crate::config::snapshot();
                    let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
                    open_settings_on_invoker(&app, &cfg, dock_w);
                }
            }
            glide_show_surface(&app, &label, true);
            if label == "settings" {
                let _ = app.emit("lens://settings-open", true);
            }
        }
    }
}

#[tauri::command]
pub(crate) fn set_settings_content_height_cmd(app: AppHandle, state: State<AppState>, height: f64) {
    let cfg = crate::config::snapshot();
    let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
    position_settings_docked_with_height(&app, &cfg, dock_w, Some(height));
}

#[tauri::command]
pub(crate) fn open_dock_popout_tab_cmd(app: AppHandle, state: State<AppState>, tab: String) {
    let retry_tab = tab.clone();
    let Some(win) = ensure_window(&app, "settings", move |a| {
        let st = a.state::<AppState>();
        open_dock_popout_tab_cmd(a.clone(), st, retry_tab)
    }) else {
        return;
    };
    // The gear's own click hid Settings on blur a moment ago: that click meant "close".
    let shown = win.fast_is_visible().unwrap_or(false) && !win.fast_is_minimized().unwrap_or(false);
    if !shown && hidden_just_now("settings") {
        let _ = app.emit("lens://settings-open", false);
        return;
    }
    dismiss_other_surfaces(&app, "settings");
    let cfg = crate::config::snapshot();
    let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
    // Already open on another display: a press here brings it here (app/invoker.rs).
    open_settings_on_invoker(&app, &cfg, dock_w);
    let _ = app.emit("lens://settings-open", true);
    let _ = app.emit("lens://settings-tab", &tab);

    if !win.fast_is_visible().unwrap_or(false) || win.fast_is_minimized().unwrap_or(false) {
        glide_show_surface(&app, "settings", true);
    } else {
        let _ = win.set_focus();
    }
}

#[tauri::command]
pub(crate) fn toggle_settings_docked(app: AppHandle, state: State<AppState>) {
    let Some(win) = ensure_window(&app, "settings", |a| {
        let st = a.state::<AppState>();
        toggle_settings_docked(a.clone(), st)
    }) else {
        return;
    };
    let visible = win.fast_is_visible().unwrap_or(false);
    let minimized = win.fast_is_minimized().unwrap_or(false);
    if visible && !minimized {
        let _ = app.emit("lens://settings-open", false);
        glide_hide_surface(&app, "settings");
        return;
    }
    // The gear's own click hid Settings on blur a moment ago: that click meant "close".
    if hidden_just_now("settings") {
        let _ = app.emit("lens://settings-open", false);
        return;
    }

    dismiss_other_surfaces(&app, "settings");
    let cfg = crate::config::snapshot();
    let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
    open_settings_on_invoker(&app, &cfg, dock_w);
    let _ = app.emit("lens://settings-open", true);
    // The settings wheel always opens on Quick settings; it doesn't reopen the page used last.
    let _ = app.emit("lens://settings-tab", "quick");

    glide_show_surface(&app, "settings", true);
}

#[tauri::command]
pub(crate) fn open_surface(app: AppHandle, state: State<AppState>, label: String) {
    // The Pet maker, pet chat and Pet lab stay shut while Pets are hidden (pets::available).
    if !crate::pets::available() && matches!(label.as_str(), "petmaker" | "petchat" | "petlab") {
        return;
    }
    // Lens Buddy's studio stays shut the same way while the Buddy is hidden: ensure_window
    // refuses to build it (buddy::shut), so this returns below without opening anything.
    {
        let retry_label = label.clone();
        let existing = ensure_window(&app, &label, move |a| {
            let st = a.state::<AppState>();
            open_surface(a.clone(), st, retry_label)
        });
        if existing.is_none() && LAZY_LABELS.contains(&label.as_str()) {
            return; // being built; open_surface runs again when it is ready
        }
    }
    dismiss_other_surfaces(&app, &label);
    if label == "setup" || label == "petmaker" || label == "featuresetup" {
        fit_setup_to_screen(&app, &label);
    }
    if label == "settings" {
        let cfg = crate::config::snapshot();
        let dock_w = *state.dock_pill_width.lock().unwrap_or_else(|e| e.into_inner());
        open_settings_on_invoker(&app, &cfg, dock_w);
    }
    glide_show_surface(&app, &label, true);
    if label == "settings" {
        let _ = app.emit("lens://settings-open", true);
    }
}

/// Settings opens on the display it was invoked from, joined to that display's Dock, and every
/// Dock page hears which Dock it now belongs to (app/invoker.rs, DESIGN.md "Many displays").
pub(crate) fn open_settings_on_invoker(app: &AppHandle, cfg: &LensConfig, dock_w: f64) {
    crate::app::invoker::open_on_invoker(app, "settings", &cfg.func.target_monitor);
    position_settings_docked(app, cfg, dock_w);
    crate::app::invoker::emit_settings_host(app);
}

/// Lens setup (and the Pet maker) fills the work area of the display it was invoked from, beside a Dock and
/// below a Top Bar that never hide; the others slide away from it (watcher::OWN_APP_LABELS). It is sized
/// here, not maximised: a maximised frameless window fed back into the work-area and window-placement
/// watchers and overflowed the main thread's stack in CI (the failsafe scenarios).
fn fit_setup_to_screen(app: &AppHandle, label: &str) {
    let Some(win) = app.get_webview_window(label) else { return };
    // Minimised by hand, it would come back where it was and not where it is put here. Maximised, it
    // would keep that mark at its new size.
    let _ = win.unminimize();
    if win.is_maximized().unwrap_or(false) {
        let _ = win.unmaximize();
    }
    let pref = crate::app::watcher::lens_monitor_pref(app);
    let mon = crate::app::invoker::open_on_invoker(app, label, &pref)
        .or_else(|| win.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    let Some(mon) = mon else { return };
    // The first-run setup (app::first_setup) is the whole screen, taskbar included: it sits above
    // the Windows taskbar while it is up, so nothing of Windows shows round it and nothing on
    // Windows changes. Sized to the whole screen without that, the always-on-top taskbar hid the
    // bottom of every page (Next, Back; 0.7.2 real-PC check). Every other setup: the work area less
    // the bars of Lens that never hide. They stay in front of it, and lay over What's new after an
    // update (0.7.7 update test); Windows knows nothing of the room they take.
    let cover = label == "setup" && crate::app::first_setup::holding();
    let work = mon.work_area();
    let (work_pos, work_size) = match crate::commands::workspaces::clear_area_at(app, (mon.position().x, mon.position().y)) {
        Some(r) => both_rects((work.position, work.size), (PhysicalPosition::new(r.x, r.y), PhysicalSize::new(r.w as u32, r.h as u32))),
        None => (work.position, work.size),
    };
    let (pos, size) = setup_rect(*mon.position(), *mon.size(), work_pos, work_size, cover);
    let _ = win.set_always_on_top(cover);
    // The page, not the window, fills the work area. A resizable Lens window keeps Windows'
    // invisible 8 px resize border round its page (app/frame_guard.rs), so the window itself goes
    // that far past the edges; placed at the corner, the page started 8 px in and a strip of
    // wallpaper showed down the left (Campton, 2026-12-09). Twice: a move onto a display with other
    // scaling is rescaled on the way (B-62), and the border has another width there.
    for _ in 0..2 {
        let (dx, dy) = page_offset(&win);
        crate::app::place::place_window(&win, pos.x - dx, pos.y - dy, size.width, size.height);
    }
}

/// Pure: what two areas of a display have in common, or `a` when that is nothing.
pub(crate) fn both_rects(
    a: (PhysicalPosition<i32>, PhysicalSize<u32>),
    b: (PhysicalPosition<i32>, PhysicalSize<u32>),
) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
    let (left, top) = (a.0.x.max(b.0.x), a.0.y.max(b.0.y));
    let right = (a.0.x + a.1.width as i32).min(b.0.x + b.1.width as i32);
    let bottom = (a.0.y + a.1.height as i32).min(b.0.y + b.1.height as i32);
    if right <= left || bottom <= top {
        return a;
    }
    (PhysicalPosition::new(left, top), PhysicalSize::new((right - left) as u32, (bottom - top) as u32))
}

/// Pure: where setup goes on a display. `cover` (the first-run setup, kept above the taskbar):
/// the whole display. Otherwise the room given, where nothing that stays in front of it covers its
/// pages; the whole display only when Windows reports no work area.
pub(crate) fn setup_rect(
    mon_pos: PhysicalPosition<i32>,
    mon_size: PhysicalSize<u32>,
    work_pos: PhysicalPosition<i32>,
    work_size: PhysicalSize<u32>,
    cover: bool,
) -> (PhysicalPosition<i32>, PhysicalSize<u32>) {
    if cover || work_size.width == 0 || work_size.height == 0 {
        (mon_pos, mon_size)
    } else {
        (work_pos, work_size)
    }
}

/// How far the page's top-left sits inside the window's (the left and top border), in physical px.
fn page_offset(win: &tauri::WebviewWindow) -> (i32, i32) {
    match (win.fast_outer_position(), win.fast_inner_position()) {
        (Ok(outer), Ok(inner)) => border_offset((outer.x, outer.y), (inner.x, inner.y)),
        _ => (0, 0),
    }
}

/// The left and top border from the window's and the page's top-left corners. Never negative,
/// and never more than a resize border could be, so an odd reading can't throw the window off.
pub(crate) fn border_offset(outer: (i32, i32), inner: (i32, i32)) -> (i32, i32) {
    let clamp = |v: i32| v.clamp(0, 32);
    (clamp(inner.0 - outer.0), clamp(inner.1 - outer.1))
}

#[tauri::command]
pub(crate) fn hide_surface(app: AppHandle, state: State<AppState>, label: String) {
    if label == "palette" {
        state
            .topbar_search_open
            .store(false, std::sync::atomic::Ordering::Relaxed);
        let _ = app.emit("lens://dock-search-open", false);
        let _ = app.emit("lens://topbar-search-open", false);
    } else if label == "settings" {
        let _ = app.emit("lens://settings-open", false);
    }
    glide_hide_surface(&app, &label);
}

pub(crate) static TASKBAR_PEEK_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// Temporarily shows the native Windows taskbar (for its system tray), then hides it again.
#[tauri::command]
pub(crate) fn peek_native_taskbar_cmd(seconds: u64) {
    use std::sync::atomic::Ordering;
    let gen = TASKBAR_PEEK_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    let shown_for = Duration::from_secs(seconds.clamp(2, 30));
    // Held a little past the timer, so the watcher (which hides a taskbar it finds visible)
    // cannot end the peek early; the timer below lets go itself.
    crate::win_taskbar::begin_peek(shown_for + Duration::from_secs(2));
    set_native_taskbar_hidden(false);
    crate::failsafe::thread::spawn(move || {
        thread::sleep(shown_for);
        // Only the most recent peek re-hides, and only if the user still wants the taskbar hidden.
        if TASKBAR_PEEK_GEN.load(Ordering::SeqCst) == gen {
            crate::win_taskbar::end_peek();
            if crate::config::snapshot().func.hide_native_taskbar {
                set_native_taskbar_hidden(true);
            }
        }
    });
}

#[cfg(test)]
mod search_key_tests {
    use super::*;

    #[test]
    fn alt_space_opens_a_search_you_can_type_in() {
        // The pill is off by default: the Dock's search, which has its own field.
        assert_eq!(search_key_goes(false, false, true), SearchKey::Dock);
        assert_eq!(search_key_goes(false, true, true), SearchKey::TopBar);
        assert_eq!(search_key_goes(true, false, true), SearchKey::Close, "a second press closes it");
        assert_eq!(search_key_goes(false, false, false), SearchKey::Launcher, "no Dock: the launcher's field");
        // Every way in uses it, never the bare results panel.
        let hotkeys = include_str!("../app/hotkeys.rs").replace("\r\n", "\n");
        let key = &hotkeys[hotkeys.find("if surface == \"palette\"").unwrap()..];
        assert!(key[..key.find("} else {").unwrap()].contains("crate::commands::surfaces::search_key(h.clone())"));
        let tray = include_str!("../app/tray.rs");
        assert!(tray.contains("\"open_palette\" => crate::commands::surfaces::search_key(app.clone())"));
        let shell = include_str!("shell.rs");
        assert!(shell.contains("\"palette\" => crate::commands::surfaces::search_key(app.clone())"));
    }
}

#[cfg(test)]
mod settings_first_open_tests {
    use super::*;

    #[test]
    fn a_page_asked_for_while_settings_builds_is_shown_once_it_listens() {
        let at = std::time::Instant::now();
        let asked = || Some(SettingsAsk { target: "buddy".into(), at });
        let mut ask = asked();
        assert_eq!(take_settings_ask(&mut ask, at + Duration::from_secs(8)).as_deref(), Some("buddy"), "a slow first build still gets its page");
        assert_eq!(take_settings_ask(&mut ask, at + Duration::from_secs(9)), None, "never twice");
        assert_eq!(take_settings_ask(&mut asked(), at + SETTINGS_ASK_FRESH), None, "stale: the person has moved on");
        // The page asks once its own listener is in place, and the asks are watched from the start.
        let page = include_str!("../../../src/surfaces/ControlCenterSurface.tsx").replace("\r\n", "\n");
        let listens = page.find("listen<string>(\"lens://settings-tab\"").unwrap();
        assert!(page[listens..].contains("unlistenTab\n      .then(() => invoke<string | null>(\"settings_asked_cmd\"))"));
        let setup = include_str!("../app/setup.rs").replace("\r\n", "\n");
        let live = &setup[setup.find("pub(crate) fn start_live(").unwrap()..];
        assert!(live.contains("watch_settings_asks(&handle)"));
    }

    #[test]
    fn the_tray_opens_settings_like_every_other_way_in() {
        // A plain show skipped the page's open pose: on screen but see-through, so the next press
        // of the gear "closed" it and the one after opened it.
        let tray = include_str!("../app/tray.rs").replace("\r\n", "\n");
        let menu = &tray[tray.find("\"open_settings\" => {").unwrap()..tray.find("\"open_palette\" =>").unwrap()];
        assert!(menu.contains("open_surface(app.clone(), st, \"settings\".into())"));
        let at = &tray[tray.find("pub(crate) fn open_settings_at(").unwrap()..];
        assert!(at.contains("open_surface(app.clone(), st, \"settings\".into())"));
        assert!(!tray.contains("win.show()"), "Settings is shown through glide_show_surface only");
    }
}

#[cfg(test)]
mod glide_tests {
    use super::*;

    #[test]
    fn glide_pages_get_time_to_finish_their_exit() {
        for label in ["settings", "quicksettings", "palette", "widgets", "launcher", "overview", "approval", "conversation"] {
            assert!(has_glide_page(label));
            assert!(exit_fallback_ms(label) >= 300, "{label} must outlast a slow exit");
        }
    }

    #[test]
    fn windows_without_an_exit_keep_the_short_delay() {
        for label in ["testerhub", "clipboard", "dock", ""] {
            assert!(!has_glide_page(label));
            assert_eq!(exit_fallback_ms(label), 185);
        }
    }
}

#[cfg(test)]
mod toggle_tests {
    use super::*;

    #[test]
    fn a_click_right_after_a_blur_hide_counts_as_close() {
        assert!(toggle_counts_as_close(0));
        assert!(toggle_counts_as_close(TOGGLE_CLOSE_MS - 1));
        assert!(!toggle_counts_as_close(TOGGLE_CLOSE_MS));
        assert!(!toggle_counts_as_close(5_000));
    }

    #[test]
    fn hover_flyout_closes_only_after_grace_off_button_and_flyout() {
        assert!(!qs_hover_should_close(true, false, 10_000));
        assert!(!qs_hover_should_close(false, true, 10_000));
        assert!(!qs_hover_should_close(false, false, QS_HOVER_GRACE_MS - 1));
        assert!(qs_hover_should_close(false, false, QS_HOVER_GRACE_MS));
    }

    #[test]
    fn a_hover_counts_only_while_the_pointer_is_on_the_bar() {
        assert!(qs_hover_on_button(true, Some(true)));
        assert!(!qs_hover_on_button(true, Some(false)), "the bar hid, or the pointer left while Lens was busy");
        assert!(!qs_hover_on_button(false, Some(true)), "on the bar, not on the button");
        assert!(qs_hover_on_button(true, None), "Windows doesn't say: the page's word stands");
    }

    #[test]
    fn a_hover_that_waited_for_the_build_asks_again_and_never_replaces_a_click() {
        let src = include_str!("surfaces.rs").replace("\r\n", "\n");
        let open = &src[src.find("\nfn open_quicksettings(").unwrap()..];
        let open = &open[..open.find("\n}\n").unwrap()];
        let build = open.find("ensure_window(&app, \"quicksettings\"").unwrap();
        assert!(open.find("h.click_waits.is_some_and").unwrap() < build);
        let again = open.find("if hover && !qs_hover_still_on(&a)").unwrap();
        assert!(build < again && again < open.find("Some(retry_anchor), hover)").unwrap());
    }

    #[test]
    fn only_pop_outs_that_always_glide_wait_see_through() {
        for label in GLIDE_ONLY {
            assert!(has_glide_page(label));
        }
        assert!(!GLIDE_ONLY.contains(&"palette"), "the Dock's search shows it without the glide");
    }

    #[test]
    fn forget_hidden_lets_the_next_click_open() {
        note_hidden("qs-hover-test");
        assert!(hidden_just_now("qs-hover-test"));
        forget_hidden("qs-hover-test");
        assert!(!hidden_just_now("qs-hover-test"));
    }

    #[test]
    fn hidden_just_now_tracks_each_label() {
        note_hidden("unit-test-flyout");
        assert!(hidden_just_now("unit-test-flyout"));
        assert!(!hidden_just_now("unit-test-other"));
    }
}

#[cfg(test)]
mod setup_fit_tests {
    use super::border_offset;

    #[test]
    fn the_page_lands_on_the_work_area_corner() {
        // CAMPTOP, 2026-12-09: window (0,0), page at (8,1): the window goes 8 px left, 1 px up.
        assert_eq!(border_offset((0, 0), (8, 1)), (8, 1));
        assert_eq!(border_offset((-2560, -517), (-2546, -515)), (14, 2), "175 % display");
        assert_eq!(border_offset((10, 10), (10, 10)), (0, 0), "no border");
        assert_eq!(border_offset((10, 10), (5, 5)), (0, 0), "never negative");
        assert_eq!(border_offset((0, 0), (500, 500)), (32, 32), "an odd reading stays small");
    }

    #[test]
    fn setup_fits_the_work_area_and_the_first_run_covers_the_screen() {
        use super::setup_rect;
        use tauri::{PhysicalPosition as P, PhysicalSize as S};
        let (pos, size) = setup_rect(P::new(0, 0), S::new(2560, 1600), P::new(0, 0), S::new(2560, 1516), false);
        assert_eq!((pos, size), (P::new(0, 0), S::new(2560, 1516)));
        let (pos, size) = setup_rect(P::new(-1920, 0), S::new(1920, 1080), P::new(-1920, 0), S::new(1920, 1040), false);
        assert_eq!((pos, size), (P::new(-1920, 0), S::new(1920, 1040)), "another display");
        let (_, size) = setup_rect(P::new(0, 0), S::new(1920, 1080), P::new(0, 0), S::new(0, 0), false);
        assert_eq!(size, S::new(1920, 1080), "no work area reported: the whole display");
        // The first run: the whole screen, taskbar included (clean-PC check, 0.7.3).
        let (pos, size) = setup_rect(P::new(0, 0), S::new(1280, 720), P::new(0, 0), S::new(1280, 672), true);
        assert_eq!((pos, size), (P::new(0, 0), S::new(1280, 720)));
        // After an update: the work area, less the Dock and Top Bar that never hide.
        use super::both_rects;
        let work = (P::new(0, 0), S::new(1920, 1040));
        assert_eq!(both_rects(work, (P::new(72, 40), S::new(1848, 1040))), (P::new(72, 40), S::new(1848, 1000)));
        assert_eq!(both_rects(work, (P::new(0, 0), S::new(1920, 1080))), work, "never more than the work area");
        assert_eq!(both_rects(work, (P::new(1920, 0), S::new(1920, 1080))), work, "another display: left alone");
        assert_eq!(both_rects((P::new(0, 0), S::new(0, 0)), work), (P::new(0, 0), S::new(0, 0)), "no work area reported");
        // The rule itself: covering the screen goes with staying above the taskbar, or the
        // always-on-top taskbar hides Next and Back again (0.7.2 real-PC check).
        let src = include_str!("surfaces.rs");
        let fit = &src[src.find("fn fit_setup_to_screen").unwrap()..src.find("pub(crate) fn setup_rect").unwrap()];
        assert!(fit.contains("set_always_on_top(cover)"), "a covering setup stays above the taskbar");
    }
}
