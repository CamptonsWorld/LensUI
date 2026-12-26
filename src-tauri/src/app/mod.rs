//! Process-wide state and the startup / background machinery behind `run()`.

pub(crate) mod setup;
pub(crate) mod tray;
pub(crate) mod integration;
pub(crate) mod watcher;
pub(crate) mod loadguard;
pub(crate) mod renderer;
pub(crate) mod autostart_guard;
pub(crate) mod theme_apply;
pub(crate) mod command_link;
pub(crate) mod conversation;
pub(crate) mod place;
pub(crate) mod keyboard;
pub(crate) mod frame_guard;
pub(crate) mod flyout_geom;
pub(crate) mod safe_start;
pub(crate) mod signin_gate;
pub(crate) mod single_shell;
pub(crate) mod surface_state;
pub(crate) mod suspend;
pub(crate) mod page_share;
pub(crate) mod sensors;
pub(crate) mod perf_tier;
pub(crate) mod topbar_hit;
pub(crate) mod outside_click;
pub(crate) mod desktop_folder;
pub(crate) mod webview_check;
pub(crate) mod dropped_files;
pub(crate) mod extra_docks;
pub(crate) mod invoker;
pub(crate) mod fresh_start;
pub(crate) mod hang_cloak;
pub(crate) mod mainwatch;
pub(crate) mod fastwin;
pub(crate) mod boot;
pub(crate) mod start_ask;
pub(crate) mod start_watch;
pub(crate) mod go_back;
pub(crate) mod first_setup;
pub(crate) mod open_place;
pub(crate) mod game_guard;
pub(crate) mod launch_screen;
pub(crate) mod hotkeys;
pub(crate) mod notices;

use crate::*;

pub(crate) struct AppState {
    pub(crate) config: Arc<Mutex<LensConfig>>,
    pub(crate) dock_pill_width: Arc<Mutex<f64>>,
    pub(crate) dock_menu_open: Arc<Mutex<bool>>,
    pub(crate) topbar_visible: Arc<std::sync::atomic::AtomicBool>,
    pub(crate) topbar_search_open: Arc<std::sync::atomic::AtomicBool>,
}
