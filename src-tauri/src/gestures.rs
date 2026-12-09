//! Camera gestures (preview, off by default; docs/plans/gestures.md, docs/GESTURES.md).
//!
//! The camera and the hand tracking live in the hidden `gestures` window (MediaPipe Hand
//! Landmarker, bundled with Lens, running on this PC). Frames never leave that window's memory:
//! nothing is written to disk or sent anywhere, and only gesture *names* cross to Rust. This
//! module decides when the camera may be on, and turns a gesture into a low-risk Lens action.

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct GesturesConfig {
    /// Off by default. Turned on only in Settings › Lens Mobile › Camera gestures.
    pub enabled: bool,
    /// When the camera may be on: "media" (only while music or a video is playing), "games"
    /// (only in the Lens Arcade and the practice view) or "always" (while you're signed in and the
    /// PC is unlocked).
    pub when: String,
    /// 1 (fewer false triggers) – 5 (reacts to smaller moves).
    pub sensitivity: u8,
    /// Gestures that are switched off, by name.
    pub off: Vec<String>,
    /// Gesture name to the action the person chose. Empty means the defaults. Only remappable
    /// gestures and actions from `LOW_RISK` count; anything else falls back to the default.
    pub map: BTreeMap<String, String>,
    /// Swaps what swipe left and swipe right do.
    pub flip: bool,
    /// The Top Bar chip may show what a hand can do after a pause.
    pub hints: bool,
    /// The person finished the camera gestures setup (src/setup/feature/GesturesFlow.tsx) once.
    /// Turning gestures on before that opens the setup instead of switching straight on.
    pub setup_done: bool,
    /// The camera to use, as the browser's device id (empty: automatic, a USB webcam over the
    /// built-in camera and never a virtual one). Picked in the setup's camera page or Settings.
    pub camera: String,
    /// Where the person sits, from the setup's calibration page (Settings › Recalibrate): the
    /// hand's usual size and the part of the picture it uses. Moves count only from a hand that
    /// fits it, so someone walking past (or toward the camera) does nothing. None: not calibrated,
    /// and only the walking-past checks apply.
    pub calibration: Option<GestureCalibration>,
    /// "Always looking": no open-palm wake; a hand where the person sits works at once. Off by
    /// default.
    pub always_looking: bool,
}

/// The hand at rest where the person sits, in the camera's own picture (0–1).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct GestureCalibration {
    /// Wrist to middle knuckle, as a share of the picture's width.
    pub size: f32,
    /// The middle of the palm.
    pub x: f32,
    pub y: f32,
    /// How far from (x, y) a hand may be and still count, as a share of the picture.
    pub spread: f32,
}

impl Default for GestureCalibration {
    fn default() -> Self {
        GestureCalibration { size: 0.15, x: 0.5, y: 0.5, spread: 0.35 }
    }
}

impl Default for GesturesConfig {
    fn default() -> Self {
        GesturesConfig {
            enabled: false,
            when: "media".into(),
            sensitivity: 3,
            off: Vec::new(),
            map: BTreeMap::new(),
            flip: false,
            hints: true,
            setup_done: false,
            camera: String::new(),
            calibration: None,
            always_looking: false,
        }
    }
}

/// The gestures the classifier (src/gestures/classify.ts) can report, and what each does by default.
pub const GESTURES: [(&str, &str); 6] = [
    ("swipe_left", "desktop_next"),
    ("swipe_right", "desktop_prev"),
    ("swipe_up", "overview"),
    ("swipe_down", "show_desktop"),
    ("pinch", "play_pause"),
    ("point", "voice"),
];

/// The only actions a gesture may run. A gesture can't click, type, approve or run commands.
pub const LOW_RISK: [&str; 13] = [
    "overview",
    "show_desktop",
    "desktop_next",
    "desktop_prev",
    "play_pause",
    "next_track",
    "prev_track",
    "mute",
    "search",
    "launcher",
    "snip",
    "voice",
    "none",
];

/// Gestures the person may point at another action.
pub const REMAPPABLE: [&str; 6] = ["swipe_left", "swipe_right", "swipe_up", "swipe_down", "pinch", "point"];

/// The action for a gesture, or `None` when it's unknown, switched off or set to nothing.
pub fn action_for(cfg: &GesturesConfig, gesture: &str) -> Option<&'static str> {
    if !cfg.enabled || cfg.off.iter().any(|g| g == gesture) {
        return None;
    }
    let gesture = match (cfg.flip, gesture) {
        (true, "swipe_left") => "swipe_right",
        (true, "swipe_right") => "swipe_left",
        (_, g) => g,
    };
    let default = GESTURES.iter().find(|(g, _)| *g == gesture).map(|(_, a)| *a)?;
    let chosen = cfg
        .map
        .get(gesture)
        .filter(|_| REMAPPABLE.contains(&gesture))
        .and_then(|a| LOW_RISK.iter().find(|l| **l == a.as_str()).copied());
    match chosen.unwrap_or(default) {
        "none" => None,
        a => Some(a),
    }
}

/// Why "next/previous desktop" would do nothing on Windows' own desktops, in words for the
/// gesture HUD (`None` when it can go). `count` and `current` come from the registry.
pub fn desktop_blocked(next: bool, count: usize, current: usize) -> Option<&'static str> {
    if count <= 1 {
        Some("There's only one desktop. Add one with Win + Ctrl + D.")
    } else if next && current + 1 >= count {
        Some("You're on the last desktop.")
    } else if !next && current == 0 {
        Some("You're on the first desktop.")
    } else {
        None
    }
}

/// Volume after a pinch-and-slide: each step is 2 %, at most 10 steps a call, kept to 0..=100.
pub fn adjust_level(current: u32, steps: i32) -> u32 {
    let steps = steps.clamp(-10, 10);
    (current.min(100) as i32 + steps * 2).clamp(0, 100) as u32
}

/// A trace of what the gestures window sees and does, for tuning moves on a real desk: only when
/// Lens was started with `LENS_GESTURE_TRACE=1` (never in a normal run). One line per check and
/// per event, appended to `gesture-trace.log` next to the exe. Hand points as numbers only; no
/// picture is ever written.
pub fn trace_path() -> Option<&'static std::path::Path> {
    static PATH: std::sync::OnceLock<Option<std::path::PathBuf>> = std::sync::OnceLock::new();
    PATH.get_or_init(|| {
        if std::env::var("LENS_GESTURE_TRACE").ok().as_deref() != Some("1") {
            return None;
        }
        let exe = std::env::current_exe().ok()?;
        Some(exe.parent()?.join("gesture-trace.log"))
    })
    .as_deref()
}

/// Appends lines to the trace (does nothing unless tracing is on).
pub fn trace(lines: &[String]) {
    use std::io::Write;
    let Some(path) = trace_path() else { return };
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let ms = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        for l in lines.iter().take(400) {
            let l: String = l.chars().take(600).collect();
            let _ = writeln!(f, "{ms} {l}");
        }
    }
}

/// Whether the camera may be on right now. Practice (Settings or the gestures setup open and on
/// screen) may use the camera before gestures are switched on; nothing runs from it there. Never
/// while the PC is locked.
pub fn should_watch(cfg: &GesturesConfig, media_playing: bool, games_open: bool, locked: bool, practice: bool) -> bool {
    if locked {
        return false;
    }
    if practice {
        return true;
    }
    if !cfg.enabled {
        return false;
    }
    match cfg.when.as_str() {
        "always" => true,
        "games" => games_open,
        _ => media_playing || games_open,
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn desktop_moves_say_why_they_cant_go() {
        use super::desktop_blocked;
        assert!(desktop_blocked(true, 1, 0).unwrap().contains("only one desktop"));
        assert_eq!(desktop_blocked(true, 3, 2), Some("You're on the last desktop."));
        assert_eq!(desktop_blocked(false, 3, 0), Some("You're on the first desktop."));
        assert_eq!(desktop_blocked(true, 3, 1), None);
        assert_eq!(desktop_blocked(false, 3, 1), None);
    }

    use super::*;

    #[test]
    fn off_by_default_and_never_on_while_locked() {
        let c = GesturesConfig::default();
        assert!(!c.enabled);
        assert!(!should_watch(&c, true, true, false, false));
        let on = GesturesConfig { enabled: true, ..Default::default() };
        assert!(should_watch(&on, true, false, false, false));
        assert!(!should_watch(&on, false, false, false, false));
        assert!(!should_watch(&on, true, true, true, false));
        let games = GesturesConfig { enabled: true, when: "games".into(), ..Default::default() };
        assert!(!should_watch(&games, true, false, false, false));
        assert!(should_watch(&games, false, true, false, false));
    }

    #[test]
    fn practice_may_use_the_camera_before_gestures_are_on_but_never_while_locked() {
        let off = GesturesConfig::default();
        assert!(should_watch(&off, false, false, false, true));
        assert!(!should_watch(&off, false, false, true, true));
        // Practice never runs an action: action_for still needs gestures switched on.
        assert_eq!(action_for(&off, "pinch"), None);
    }

    #[test]
    fn gestures_map_to_low_risk_actions_only() {
        let on = GesturesConfig { enabled: true, off: vec!["point".into()], ..Default::default() };
        assert_eq!(action_for(&on, "pinch"), Some("play_pause"));
        assert_eq!(action_for(&on, "point"), None);
        assert_eq!(action_for(&on, "delete_everything"), None);
        assert_eq!(action_for(&GesturesConfig::default(), "pinch"), None);
        for (_, a) in GESTURES {
            assert!(LOW_RISK.contains(&a));
        }
    }

    fn on() -> GesturesConfig {
        GesturesConfig { enabled: true, ..Default::default() }
    }

    #[test]
    fn defaults_stay_as_before() {
        let c = on();
        assert!(c.hints && !c.flip && c.map.is_empty());
        assert_eq!(action_for(&c, "swipe_left"), Some("desktop_next"));
        assert_eq!(action_for(&c, "swipe_right"), Some("desktop_prev"));
        assert_eq!(action_for(&c, "swipe_up"), Some("overview"));
        assert_eq!(action_for(&c, "swipe_down"), Some("show_desktop"));
        assert_eq!(action_for(&c, "pinch"), Some("play_pause"));
        assert_eq!(action_for(&c, "point"), Some("voice"));
        assert_eq!(action_for(&c, "fist"), None);
    }

    #[test]
    fn map_picks_from_the_low_risk_list_only() {
        let mut c = on();
        c.map.insert("pinch".into(), "mute".into());
        c.map.insert("swipe_up".into(), "lock".into());
        c.map.insert("point".into(), "none".into());
        c.map.insert("fist".into(), "search".into());
        assert_eq!(action_for(&c, "pinch"), Some("mute"));
        // A hand-edited config can't smuggle in another action.
        assert_eq!(action_for(&c, "swipe_up"), Some("overview"));
        assert_eq!(action_for(&c, "point"), None);
        assert_eq!(action_for(&c, "fist"), None);
        c.off.push("pinch".into());
        assert_eq!(action_for(&c, "pinch"), None);
        c.enabled = false;
        assert_eq!(action_for(&c, "swipe_up"), None);
    }

    #[test]
    fn flip_swaps_left_and_right() {
        let mut c = on();
        c.flip = true;
        assert_eq!(action_for(&c, "swipe_left"), Some("desktop_prev"));
        assert_eq!(action_for(&c, "swipe_right"), Some("desktop_next"));
        c.map.insert("swipe_right".into(), "next_track".into());
        assert_eq!(action_for(&c, "swipe_left"), Some("next_track"));
        assert_eq!(action_for(&c, "swipe_up"), Some("overview"));
    }

    #[test]
    fn old_configs_keep_loading() {
        let c: GesturesConfig = serde_json::from_str(r#"{"enabled":true,"when":"always","sensitivity":2,"off":[]}"#).unwrap();
        assert!(c.hints && !c.flip && c.map.is_empty() && !c.setup_done && c.camera.is_empty());
        let done: GesturesConfig = serde_json::from_str(r#"{"enabled":true,"setupDone":true}"#).unwrap();
        assert!(done.setup_done);
    }

    #[test]
    fn volume_steps_are_two_percent_and_clamped() {
        assert_eq!(adjust_level(50, 1), 52);
        assert_eq!(adjust_level(50, -3), 44);
        assert_eq!(adjust_level(50, 40), 70);
        assert_eq!(adjust_level(50, -40), 30);
        assert_eq!(adjust_level(99, 2), 100);
        assert_eq!(adjust_level(1, -2), 0);
        assert_eq!(adjust_level(250, 0), 100);
    }
}

/// Camera permission for Lens's own gestures window only: WebView2 asks, Lens answers yes for the
/// camera (the person turned gestures on) and no for everything else. No other Lens window gets
/// this handler, so the camera stays refused everywhere else (Lens Browser keeps its own per-site
/// prompt).
#[cfg(windows)]
pub fn allow_camera_for(win: &tauri::WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2PermissionRequestedEventArgs3, COREWEBVIEW2_PERMISSION_KIND, COREWEBVIEW2_PERMISSION_KIND_CAMERA, COREWEBVIEW2_PERMISSION_STATE_ALLOW,
        COREWEBVIEW2_PERMISSION_STATE_DENY,
    };
    use webview2_com::PermissionRequestedEventHandler;
    use windows_core::Interface;
    let _ = win.with_webview(move |pv| {
        let Ok(core) = (unsafe { pv.controller().CoreWebView2() }) else { return };
        let handler = PermissionRequestedEventHandler::create(Box::new(move |_sender, args| {
            crate::failsafe::guard::ffi_guard("gestures.permission_requested", Ok(()), || {
                if let Some(args) = args {
                    let mut k = COREWEBVIEW2_PERMISSION_KIND::default();
                    let camera = unsafe { args.PermissionKind(&mut k) }.is_ok() && k == COREWEBVIEW2_PERMISSION_KIND_CAMERA;
                    let on = crate::config::snapshot().gestures.enabled || crate::commands::mobile::practice_on();
                    if let Ok(a3) = args.cast::<ICoreWebView2PermissionRequestedEventArgs3>() {
                        let _ = unsafe { a3.SetSavesInProfile(false.into()) };
                    }
                    let state = if camera && on { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY };
                    let _ = unsafe { args.SetState(state) };
                }
                Ok(())
            })
        }));
        let mut token = 0i64;
        if unsafe { core.add_PermissionRequested(&handler, &mut token) }.is_ok() {
            // Only now may the page ask for the camera: before this, WebView2 would try to show
            // its own prompt in a window nobody can see, and the request would hang.
            crate::commands::mobile::camera_answered(true);
        }
    });
}

#[cfg(not(windows))]
pub fn allow_camera_for(_win: &tauri::WebviewWindow) {
    crate::commands::mobile::camera_answered(true);
}

/// The PC is locked (lock screen, sign-in, UAC or Ctrl+Alt+Del showing). The camera closes then.
#[cfg(windows)]
pub fn locked_now() -> bool {
    !crate::presence::win::input_desktop_is_default()
}

#[cfg(not(windows))]
pub fn locked_now() -> bool {
    false
}
