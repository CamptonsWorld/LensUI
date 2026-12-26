//! Lens Mobile, the Lens Arcade and camera gestures (docs/MOBILE.md, docs/GESTURES.md). Every
//! feature here is off by default; nothing is served, opened or watched until the person turns
//! it on in Settings › Lens Mobile.

use crate::app::fastwin::FastWin as _;
use crate::mobile::{self, MobileInfo};
use crate::AppState;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter, Manager, State};

pub(crate) const ARCADE: &str = "arcade";
pub(crate) const GESTURES: &str = "gestures";
/// Sent to the Arcade when it opens: `{ game, player }`.
pub(crate) const EVT_ARCADE_OPEN: &str = "lens://arcade/open";
/// From the gestures window: `{ watching, awake, label, note, level, hint }` for the Top Bar chip and Settings.
pub(crate) const EVT_GESTURE_STATE: &str = "lens://gestures/state";
/// A recognised gesture, for the Arcade and the practice view.
pub(crate) const EVT_GESTURE: &str = "lens://gestures/fired";

fn cfg(_state: &State<AppState>) -> crate::config::LensConfig {
    (*crate::config::snapshot()).clone()
}

#[tauri::command]
pub(crate) fn mobile_status() -> MobileInfo {
    mobile::info()
}

/// Turns Lens Mobile on or off (the setting itself is saved by Settings with the config).
#[tauri::command]
pub(crate) fn mobile_set_on(app: AppHandle, state: State<AppState>, on: bool) -> Result<MobileInfo, String> {
    if on {
        let level = cfg(&state).mobile.level;
        mobile::start(&app, &level)?;
        mobile::keep_reachable(&app);
        mobile::new_pairing()
    } else {
        mobile::stop();
        Ok(MobileInfo { on: false, ..mobile::info() })
    }
}

#[tauri::command]
pub(crate) fn mobile_pair() -> Result<MobileInfo, String> {
    mobile::new_pairing()
}

#[tauri::command]
pub(crate) fn mobile_cancel_pair() -> MobileInfo {
    mobile::cancel_pairing();
    mobile::info()
}

#[tauri::command]
pub(crate) fn mobile_remove_device(id: String) -> Result<MobileInfo, String> {
    mobile::remove_device(&id)
}

#[tauri::command]
pub(crate) fn mobile_set_level(level: String) -> MobileInfo {
    mobile::set_level(&level);
    mobile::info()
}

/// Connected phones as Arcade players: `[{ player, name }]`.
#[tauri::command]
pub(crate) fn mobile_players() -> Vec<serde_json::Value> {
    mobile::players().into_iter().map(|(p, n)| serde_json::json!({ "player": p, "name": n })).collect()
}

/// The Arcade tells phones the score, a buzz, or that a game ended. Only `t: "game"` messages.
#[tauri::command]
pub(crate) fn mobile_game_push(msg: serde_json::Value, player: Option<u64>) -> Result<(), String> {
    let mut m = msg;
    let obj = m.as_object_mut().ok_or("not an object")?;
    obj.insert("t".into(), "game".into());
    let s = serde_json::to_string(&m).map_err(|e| e.to_string())?;
    if s.len() > 2048 {
        return Err("too big".into());
    }
    match player {
        Some(p) => mobile::send_to(p, &s),
        None => mobile::broadcast(&s),
    }
    Ok(())
}

// ------------------------------------------------------------------------------- Arcade

static ARCADE_BUILD: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn ensure(app: &AppHandle, label: &str) -> Result<tauri::WebviewWindow, String> {
    if let Some(w) = app.get_webview_window(label) {
        return Ok(w);
    }
    let _one = ARCADE_BUILD.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(w) = app.get_webview_window(label) {
        return Ok(w);
    }
    crate::app::setup::build_window_from_config(app, label).ok_or_else(|| format!("the {label} window could not be created"))
}

/// Whether this build offers the Lens Arcade. Hidden for now (Campton, 2026-12-09): build with
/// `LENS_ARCADE=1` (the same variable Vite reads for `__LENS_ARCADE__`, src/features.ts) to turn it
/// on. To ship it again, make this and src/features.ts default to on.
pub fn arcade_available() -> bool {
    matches!(option_env!("LENS_ARCADE"), Some("1"))
}

/// Opens the Lens Arcade with a game (from Settings, Command, or a phone's Play tab). Does nothing
/// in a build that hides the Arcade ([`arcade_available`]).
pub(crate) fn open_arcade(app: &AppHandle, game: &str, player: Option<u64>) {
    if !arcade_available() {
        return;
    }
    let app = app.clone();
    let game = game.to_string();
    crate::failsafe::thread::spawn(move || {
        let fresh = app.get_webview_window(ARCADE).is_none();
        match ensure(&app, ARCADE) {
            Ok(w) => {
                // On the display it was invoked from (app/invoker.rs).
                crate::app::invoker::carry_to_invoker(&app, ARCADE);
                let _ = w.show();
                let _ = w.set_focus();
                // A new window needs a moment before it listens.
                if fresh {
                    std::thread::sleep(std::time::Duration::from_millis(900));
                }
                let _ = app.emit_to(ARCADE, EVT_ARCADE_OPEN, serde_json::json!({ "game": game, "player": player }));
                mobile::broadcast(&serde_json::json!({ "t": "game", "game": game }).to_string());
                watch_gestures(&app);
            }
            Err(e) => eprintln!("[Lens UI] arcade: {e}"),
        }
    });
}

#[tauri::command]
pub(crate) fn open_arcade_cmd(app: AppHandle, game: Option<String>) {
    open_arcade(&app, game.as_deref().unwrap_or(""), None);
}

#[tauri::command]
pub(crate) fn arcade_close(app: AppHandle) {
    if let Some(w) = app.get_webview_window(ARCADE) {
        let _ = w.hide();
    }
    mobile::broadcast(r#"{"t":"game","ended":true,"text":"The Arcade was closed on your PC"}"#);
    watch_gestures(&app);
}

// ------------------------------------------------------------------------------- gestures

fn arcade_open(app: &AppHandle) -> bool {
    app.get_webview_window(ARCADE).and_then(|w| w.fast_is_visible().ok()).unwrap_or(false)
}

static PRACTICE: AtomicBool = AtomicBool::new(false);
/// The camera permission handler is on the gestures window (gestures::allow_camera_for).
static CAMERA_ANSWERED: AtomicBool = AtomicBool::new(false);
/// The camera the gestures setup is trying right now (before Finish saves it).
static CAMERA_TRY: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
/// The plan pusher thread is running.
static PUSHING: AtomicBool = AtomicBool::new(false);

/// Windows that host Practice: Settings › Hands-free and the gestures setup.
pub(crate) const PRACTICE_HOSTS: [&str; 2] = ["settings", "featuresetup"];

/// Practice is on (Settings' Practice or the gestures setup has the camera).
pub(crate) fn practice_on() -> bool {
    PRACTICE.load(Ordering::SeqCst)
}

pub(crate) fn camera_answered(on: bool) {
    CAMERA_ANSWERED.store(on, Ordering::SeqCst);
}

#[derive(serde::Serialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct WatchPlan {
    /// The camera may be on.
    pub watch: bool,
    /// A game or the practice view is open: no wake step, and the hand position is streamed.
    pub games: bool,
    pub sensitivity: u8,
    /// The Top Bar chip may show hints.
    pub hints: bool,
    /// Practice (Settings or the gestures setup) is on: the page sends hand points. Sent here too,
    /// because a gestures window built for Practice misses the practice event sent before it existed.
    pub practice: bool,
    /// The camera's device id ("" for Windows' default): the one being tried in the setup, or the
    /// saved one.
    pub camera: String,
    /// The test trace is on (`LENS_GESTURE_TRACE=1`): the window sends what it sees to `gestures_trace`.
    pub trace: bool,
    /// Where the person sits (moves count only from a hand that fits it); None: not calibrated.
    pub calibration: Option<crate::gestures::GestureCalibration>,
    /// No open-palm wake: a hand where the person sits works at once.
    pub always_looking: bool,
}

/// Practice only counts while the window that asked for it is on screen. Settings can be hidden
/// (and then suspended, so its page never says "stop"), and the camera must not stay on behind it.
fn practice_live(app: &AppHandle) -> bool {
    if !practice_on() {
        return false;
    }
    let shown = PRACTICE_HOSTS.iter().any(|l| app.get_webview_window(l).and_then(|w| w.fast_is_visible().ok()).unwrap_or(false));
    if !shown {
        PRACTICE.store(false, Ordering::SeqCst);
    }
    shown
}

fn plan(app: &AppHandle) -> WatchPlan {
    let g = crate::config::snapshot().gestures.clone();
    let practice = practice_live(app);
    let arcade = g.enabled && arcade_open(app);
    let games = arcade || practice;
    // Media is only asked about when it matters ("While media plays").
    let media = g.enabled && g.when == "media" && !games && crate::win_media::get_media_now_playing().is_playing;
    let watch = CAMERA_ANSWERED.load(Ordering::SeqCst) && crate::gestures::should_watch(&g, media, arcade, crate::gestures::locked_now(), practice);
    let trying = if practice { CAMERA_TRY.lock().unwrap_or_else(|e| e.into_inner()).clone() } else { None };
    WatchPlan { watch, games, sensitivity: g.sensitivity, hints: g.hints, practice, camera: trying.unwrap_or(g.camera), trace: crate::gestures::trace_path().is_some(), calibration: g.calibration, always_looking: g.always_looking }
}

/// Whether the camera may be on now (the gestures window asks every couple of seconds, and Lens
/// also tells it at once when the answer changes, since a hidden window's timers run late).
#[tauri::command]
pub(crate) fn gestures_should_watch(app: AppHandle) -> WatchPlan {
    plan(&app)
}

/// While the gestures window exists, sends it the plan whenever it changes. A hidden WebView2
/// page's timers can slow to once a minute, so the page can't be left to poll by itself.
fn push_plans(app: &AppHandle) {
    if PUSHING.swap(true, Ordering::SeqCst) {
        return;
    }
    let app = app.clone();
    let spawned = std::thread::Builder::new().name("lens-gestures-plan".into()).spawn(move || {
        let mut last: Option<WatchPlan> = None;
        while app.get_webview_window(GESTURES).is_some() {
            let p = plan(&app);
            if last.as_ref() != Some(&p) {
                let _ = app.emit_to(GESTURES, "lens://gestures/plan", p.clone());
                last = Some(p);
            }
            std::thread::sleep(std::time::Duration::from_millis(1500));
        }
        PUSHING.store(false, Ordering::SeqCst);
    });
    if spawned.is_err() {
        PUSHING.store(false, Ordering::SeqCst);
    }
}

/// Builds (or closes) the hidden gestures window to match the setting and Practice.
pub(crate) fn watch_gestures(app: &AppHandle) {
    let on = crate::config::snapshot().gestures.enabled || practice_on();
    if on {
        if app.get_webview_window(GESTURES).is_none() {
            camera_answered(false);
            if let Ok(w) = ensure(app, GESTURES) {
                crate::gestures::allow_camera_for(&w);
            }
        }
        push_plans(app);
    } else if let Some(w) = app.get_webview_window(GESTURES) {
        // Closing the window ends the camera stream at once.
        let _ = w.destroy();
        camera_answered(false);
        let _ = app.emit(EVT_GESTURE_STATE, serde_json::json!({ "watching": false, "awake": false }));
    }
}

/// Settings calls this after turning gestures on or off (the setting is saved with the config).
#[tauri::command]
pub(crate) fn gestures_apply(app: AppHandle) {
    crate::failsafe::thread::spawn(move || watch_gestures(&app));
}

/// Practice is open in Settings or the gestures setup: the camera may run while it is on screen,
/// even before gestures are switched on. Moves do nothing there.
#[tauri::command]
pub(crate) fn gestures_practice(app: AppHandle, on: bool) {
    PRACTICE.store(on, Ordering::SeqCst);
    if !on {
        *CAMERA_TRY.lock().unwrap_or_else(|e| e.into_inner()) = None;
    }
    let _ = app.emit_to(GESTURES, "lens://gestures/practice", on);
    crate::failsafe::thread::spawn(move || watch_gestures(&app));
}

/// The gestures setup (or Practice) tries a camera before Finish saves it. `None` goes back to
/// the saved one. Only a device id string reaches the gestures window; nothing else changes.
#[tauri::command]
pub(crate) fn gestures_try_camera(id: Option<String>) {
    *CAMERA_TRY.lock().unwrap_or_else(|e| e.into_inner()) = id.filter(|s| s.len() <= 256);
}

/// From the gestures window: the cameras it can see (`[{ id, label }]`), for the camera pickers.
#[tauri::command]
pub(crate) fn gestures_cameras(app: AppHandle, cameras: Vec<serde_json::Value>) {
    let list: Vec<serde_json::Value> = cameras.into_iter().take(16).collect();
    let _ = app.emit("lens://gestures/cameras", list);
}

/// From the gestures window: the camera/wake state, passed on to the Top Bar and Settings.
/// `level` is the volume while a pinch slides; `hint` asks the chip to show the moves now; `rate`
/// is how many checks a second the camera really gets (Practice and the setup show it).
#[tauri::command]
pub(crate) fn gestures_state(
    app: AppHandle,
    watching: bool,
    awake: bool,
    label: Option<String>,
    note: Option<String>,
    level: Option<u32>,
    hint: Option<bool>,
    rate: Option<u32>,
    cost: Option<u32>,
    cue: Option<serde_json::Value>,
    fired: Option<serde_json::Value>,
) {
    // `cue`: a move under way or one that didn't count; `fired`: the gesture that just ran.
    // Both are small fixed-shape objects from the gestures window, passed on for the chip.
    let v = serde_json::json!({ "watching": watching, "awake": awake, "label": label, "note": note, "level": level, "hint": hint, "rate": rate, "cost": cost, "cue": cue, "fired": fired });
    let _ = app.emit(EVT_GESTURE_STATE, v);
}

/// From the gestures window while a game or the practice view is open: where the hand is
/// (0–1, the person's own left/right) and whether it's pinching. Never stored.
#[tauri::command]
pub(crate) fn gestures_hand(app: AppHandle, x: f32, y: f32, pinch: bool, present: bool) {
    let v = serde_json::json!({ "x": x, "y": y, "pinch": pinch, "present": present });
    if arcade_open(&app) {
        let _ = app.emit_to(ARCADE, "lens://gestures/hand", v);
    }
}

/// What a gesture did: its action, whether it went, and why not when it didn't.
#[derive(serde::Serialize, Clone, Debug)]
pub(crate) struct Fired {
    pub action: String,
    pub ok: bool,
    pub note: Option<String>,
}

/// From the gestures window: a recognised gesture. In a game it goes to the Arcade only;
/// otherwise it runs its low-risk action. Returns what it did, for the gesture HUD and the chip.
#[tauri::command]
pub(crate) fn gestures_fire(app: AppHandle, state: State<AppState>, gesture: String) -> Option<Fired> {
    let _ = app.emit(EVT_GESTURE, serde_json::json!({ "gesture": gesture }));
    if arcade_open(&app) || practice_on() {
        return None;
    }
    let g = cfg(&state).gestures;
    let Some(action) = crate::gestures::action_for(&g, &gesture) else {
        crate::gestures::trace(&[format!("FIRE {gesture} -> none (off or unmapped)")]);
        return None;
    };
    let note = run_gesture_action(&app, action).err();
    crate::gestures::trace(&[format!("FIRE {gesture} -> {action} ok={} note={:?}", note.is_none(), note)]);
    Some(Fired { action: action.to_string(), ok: note.is_none(), note })
}

/// Lines from the gestures window for the test trace (ignored unless `LENS_GESTURE_TRACE=1`).
#[tauri::command]
pub(crate) fn gestures_trace(lines: Vec<String>) {
    crate::gestures::trace(&lines);
}

/// Runs a gesture's action without waiting on any page: each one goes straight to Windows or to
/// the Lens window it opens, so it works whether or not the Dock is on screen. `Err` says, in
/// words, why it can't go right now.
fn run_gesture_action(app: &AppHandle, action: &str) -> Result<(), String> {
    match action {
        "overview" => {
            let h = app.clone();
            crate::app::mainwatch::on_main(&app, "opening Overview from the phone", move || crate::commands::surfaces::toggle_surface(h, "overview".into())).map_err(|_| "Overview couldn't open.".to_string())?;
        }
        "show_desktop" => {
            crate::failsafe::thread::spawn(crate::win_hotcorners::toggle_show_desktop);
        }
        "desktop_next" | "desktop_prev" => {
            let next = action == "desktop_next";
            // Lens workspaces switch (and add desktops) themselves; Windows' own desktops only
            // move between the ones there are, so say so instead of doing nothing.
            if !crate::win_workspaces::get_workspace_status().enabled {
                if let Some(vd) = crate::win_workspaces::read_virtual_desktops() {
                    if let Some(why) = crate::gestures::desktop_blocked(next, vd.ids.len(), vd.current) {
                        return Err(why.to_string());
                    }
                }
            }
            mobile::lens_action(app, action);
        }
        "play_pause" | "next_track" | "prev_track" if !crate::win_media::get_media_now_playing().has_session => {
            // No player Windows knows about: the media key would go nowhere, so say so.
            return Err("Nothing is playing. Start music or a video first.".to_string());
        }
        other => run_simple_action(app, other),
    }
    Ok(())
}

fn run_simple_action(app: &AppHandle, action: &str) {
    match action {
        "play_pause" => crate::win_media::media_control_action("play_pause", None),
        "next_track" => crate::win_media::media_control_action("next", None),
        "prev_track" => crate::win_media::media_control_action("prev", None),
        "mute" => {
            tauri::async_runtime::spawn(async {
                let (_, muted) = crate::commands::system::get_volume_cmd().await;
                let _ = crate::commands::system::set_mute_cmd(!muted).await;
            });
        }
        "voice" => {
            let a = app.clone();
            crate::failsafe::thread::spawn(move || {
                crate::commands::voice::voice_ptt(a.clone(), true);
                std::thread::sleep(std::time::Duration::from_secs(5));
                crate::commands::voice::voice_ptt(a, false);
            });
        }
        a => mobile::lens_action(app, a),
    }
}

/// Live volume from pinch-and-slide: each step is 2 %, at most 10 steps a call. Returns the new
/// level, or `None` when gestures or the pinch are off, or a game or Practice is open.
#[tauri::command]
pub(crate) async fn gestures_adjust(app: AppHandle, steps: i32) -> Option<u32> {
    let g = cfg(&app.state::<AppState>()).gestures;
    // In the setup and Practice the volume really moves too: it's safe, visible and easy to undo,
    // and it's the one move whose result you can't judge from a tick.
    let practice = practice_on();
    if arcade_open(&app) || (!practice && (!g.enabled || g.off.iter().any(|o| o == "pinch"))) {
        crate::gestures::trace(&[format!("ADJUST steps={steps} -> refused (enabled={} practice={practice})", g.enabled)]);
        return None;
    }
    // One at a time: two steps read at once would both start from the same level.
    static ONE: tauri::async_runtime::Mutex<()> = tauri::async_runtime::Mutex::const_new(());
    let _one = ONE.lock().await;
    let (now, _) = crate::commands::system::get_volume_cmd().await;
    let level = crate::gestures::adjust_level(now, steps);
    let res = crate::commands::system::set_volume_cmd(level).await;
    let (after, _) = crate::commands::system::get_volume_cmd().await;
    crate::gestures::trace(&[format!("ADJUST steps={steps} from={now} to={level} read_back={after} err={:?}", res.as_ref().err())]);
    res.ok()?;
    Some(after)
}

/// Hand points for the practice view (only while it's open; never stored).
#[tauri::command]
pub(crate) fn gestures_points(app: AppHandle, points: Vec<f32>) {
    if practice_on() && points.len() <= 63 {
        for host in PRACTICE_HOSTS {
            let _ = app.emit_to(host, "lens://gestures/points", points.clone());
        }
    }
}

/// Body points for the stick figure in the setup and Practice (33 points of x, y and how sure the
/// model is; only while one is open; never stored).
#[tauri::command]
pub(crate) fn gestures_body(app: AppHandle, points: Vec<f32>) {
    if practice_on() && points.len() <= 99 {
        for host in PRACTICE_HOSTS {
            let _ = app.emit_to(host, "lens://gestures/body", points.clone());
        }
    }
}
