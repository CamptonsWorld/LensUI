//! The Lens notification-area icon and the tray-host bridge for other apps' tray icons.

use crate::*;

pub(crate) fn start_tray_host_with_events(app: &AppHandle) {
    let h = app.clone();
    win_tray::start_tray_host(move || {
        let _ = h.emit("lens://tray-changed", win_tray::list_tray_icons());
    });
}

/// The id of Lens's notification-area icon (Quit hides it with the windows).
pub(crate) const TRAY_ID: &str = "lens";

/// The notification-area icon and its menu. A missing icon or tray failure is logged, never fatal.
pub(crate) fn build_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_settings =
        MenuItem::with_id(app, "open_settings", "Lens Control Center", true, None::<&str>)?;
    let open_palette =
        MenuItem::with_id(app, "open_palette", "Command Palette (Alt+Space)", true, None::<&str>)?;
    let open_widgets =
        MenuItem::with_id(app, "open_widgets", "Widget Drawer", true, None::<&str>)?;
    let next_wallpaper =
        MenuItem::with_id(app, "next_wallpaper", "Next wallpaper", true, None::<&str>)?;
    let open_tester =
        MenuItem::with_id(app, "open_tester_hub", "Tester Hub…", true, None::<&str>)?;
    let desktop_back = MenuItem::with_id(
        app,
        "desktop_bring_back",
        "Show desktop icons and Desktop tab",
        true,
        None::<&str>,
    )?;
    let check_updates =
        MenuItem::with_id(app, "check_updates", "Check for updates…", true, None::<&str>)?;
    let report_problem =
        MenuItem::with_id(app, "report_problem", "Report a problem…", true, None::<&str>)?;
    // Native, so it works when every Lens page is down (docs/FAILSAFE.md §14).
    let restart_item = MenuItem::with_id(app, "restart_lens", "Restart Lens", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit Lens", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open_settings,
            &open_palette,
            &open_widgets,
            &next_wallpaper,
            &desktop_back,
            &check_updates,
            &report_problem,
            &open_tester,
            &restart_item,
            &quit_item,
        ],
    )?;
    // Dev builds with Mission Control (docs/MISSION_CONTROL.md) get its entry above Quit.
    #[cfg(feature = "admin")]
    {
        let mission = MenuItem::with_id(app, crate::mission::TRAY_ID, crate::mission::TRAY_LABEL, true, None::<&str>)?;
        menu.insert(&mission, 9)?;
    }

    // No bundled icon (or a tray failure) must never take the whole shell down.
    let mut tray_builder = TrayIconBuilder::with_id(TRAY_ID);
    if let Some(icon) = app.default_window_icon().cloned() {
        tray_builder = tray_builder.icon(icon);
    }
    let _tray = tray_builder
        .tooltip("Lens")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open_settings" => {
                let st = app.state::<AppState>();
                crate::commands::surfaces::open_surface(app.clone(), st, "settings".into());
            }
            "open_palette" => crate::commands::surfaces::search_key(app.clone()),
            "open_tester_hub" => toggle_surface(app.clone(), "testerhub".into()),
            "open_widgets" => toggle_surface(app.clone(), "widgets".into()),
            // Wallpaper Switcher: the next one from the library, through the Lens wallpaper host.
            "next_wallpaper" => crate::commands::wallpapers::step_from_menu(app.clone()),
            // The way back if the Desktop tab ever goes missing or the icons stay tucked away.
            "desktop_bring_back" => crate::app::desktop_folder::bring_back(app),
            // Settings › Help & Feedback, at the updates card (which checks on open) or the
            // "Report a problem" sheet.
            "check_updates" => open_settings_at(app, "about#updates", Some("lens://update-check-now")),
            "report_problem" => open_settings_at(app, "about#report", None),
            #[cfg(feature = "admin")]
            crate::mission::TRAY_ID => crate::mission::open(app),
            // A fresh Lens, the safe way: this one quits and puts everything back first.
            "restart_lens" => crate::app::fresh_start::restart_by_hand(app),
            "quit" => {
                // Off the main thread: putting things back takes seconds.
                crate::commands::power::quit_in_background(app);
            }
            _ => {}
        })
        .build(app);
    if let Err(e) = &_tray {
        eprintln!("[Lens UI] System tray icon unavailable: {}", e);
    }
    Ok(())
}

/// Opens Settings at `target` ("page#section") and optionally sends one more event once it is up.
///
/// Through `open_surface`, like every other way in: the window is shown with its open pose
/// ("pre", "open"). A plain show here left a page that last closed in its see-through exit pose
/// on screen but invisible, so the next press of the gear "closed" it and the one after opened it.
/// The page asked for reaches a Settings page that is still being built once it listens
/// (`surfaces::watch_settings_asks`); `then` waits for that page too.
pub(crate) fn open_settings_at(app: &AppHandle, target: &str, then: Option<&str>) {
    let st = app.state::<AppState>();
    crate::commands::surfaces::open_surface(app.clone(), st, "settings".into());
    let _ = app.emit("lens://settings-tab", target.to_string());
    if let Some(ev) = then.map(str::to_string) {
        let app2 = app.clone();
        crate::failsafe::thread::spawn(move || {
            let started = std::time::Instant::now();
            while started.elapsed() < std::time::Duration::from_secs(15)
                && !crate::commands::surfaces::surface_ready_set().lock().unwrap_or_else(|e| e.into_inner()).contains("settings")
            {
                std::thread::sleep(std::time::Duration::from_millis(50));
            }
            let _ = app2.emit(&ev, ());
        });
    }
}
