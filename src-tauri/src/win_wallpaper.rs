//! Lens wallpaper engine.
//!
//! A Lens surface ("wallpaper") is re-parented behind the desktop icons using the WorkerW
//! technique, so image, video and HTML wallpapers render where the Windows wallpaper normally
//! draws. Everything here is opt-in (`WallpaperSettings::enabled`, default off) and fully
//! reversible: `detach_wallpaper_window` un-parents and hides the surface and asks Explorer to
//! repaint the user's real wallpaper, which is never modified.
//!
//! Settings live in %APPDATA%\LensUI\wallpaper.json; wallpaper files in %APPDATA%\LensUI\wallpapers.
//! All Win32 calls are declared raw below (no `windows` crate signatures to guess).

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};

// ---------------------------------------------------------------------------------------------
// Settings (pure, unit-tested)
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct WallpaperSettings {
    /// Draw the Lens wallpaper behind the desktop icons. OFF by default.
    pub enabled: bool,
    /// File name inside the wallpapers folder ("" = none chosen yet).
    pub file: String,
    /// "cover" | "contain" | "fill" | "center"
    pub fit: String,
    /// 0–40 px
    pub blur: u32,
    /// 0–80 % darkening overlay
    pub dim: u32,
    /// 0–200 %
    pub saturation: u32,
    /// Pause video / HTML while a maximised or fullscreen window covers the monitor.
    pub pause_when_covered: bool,
    /// Pause video / HTML while running on battery.
    pub pause_on_battery: bool,
    /// Last dominant colour the surface measured from the displayed wallpaper ("" = unknown).
    pub accent_hex: String,
    /// Apply `accent_hex` as the Lens accent whenever the wallpaper changes.
    pub follow_accent: bool,
    /// Playground scene id ("" = show `file` instead). See src/playground/.
    pub scene: String,
    /// Per-scene settings, owned by the frontend (validated: a JSON object, at most 32 KB).
    pub scene_options: serde_json::Value,
    /// Frame cap for Playground scenes: 30 or 60.
    pub fps: u32,
    /// "Calm": freeze the scene into a still frame that doesn't react. Wins over everything.
    pub calm: bool,
    /// The chosen scene reacts to the pointer over the desktop (Lens follows it: win_desktop_input).
    pub interactive: bool,
    /// Ripples where you click empty desktop (drawn in the wallpaper only).
    pub ripples: bool,
    /// Scene per Lens workspace id (used while Lens workspaces are on; missing = `scene`).
    pub workspace_scenes: std::collections::BTreeMap<String, String>,
    /// Idle mode: show a scene full screen above windows after `idle_minutes` without input.
    pub idle_enabled: bool,
    pub idle_minutes: u32,
    /// Scene for idle mode ("" = the wallpaper scene, or Aurora when there is none).
    pub idle_scene: String,
    /// Which Backdrop Lab migration has run (backdrop_migration.rs; 0 = before 0.6).
    pub backdrops_version: u32,
    /// "Undo for now" after the 0.6 migration: retired scenes stay until the next update.
    pub keep_retired: bool,
    /// How the wallpaper covers several screens: "same" (every screen shows it, the default),
    /// "span" (one picture stretched across all screens) or "each" (a choice per screen).
    pub screens: String,
    /// "each": what the other screens show, by screen key (`screen_key`, the screen's corner).
    /// The main screen always shows `file` / `scene`.
    pub per_screen: std::collections::BTreeMap<String, ScreenChoice>,
    /// The scenes shown before `scene`, newest first (at most `RECENT_SCENES`). A Lens that
    /// doesn't have `scene` (a stable build after a dev build that added one) shows the first of
    /// these it has, so the person still sees their own wallpaper (docs/plans/follow-through.md).
    pub recent_scenes: Vec<String>,
}

/// How many earlier scenes `recent_scenes` remembers.
pub const RECENT_SCENES: usize = 4;

/// `recent_scenes` after a save from `prev` (on disk) to `next`: the scene being left goes first.
/// Built from what is on disk, so a window holding an old copy can't roll it back.
pub fn remember_scene(prev: &WallpaperSettings, next: &WallpaperSettings) -> Vec<String> {
    let mut out = prev.recent_scenes.clone();
    if !prev.scene.is_empty() && prev.scene != next.scene {
        out.retain(|s| s != &prev.scene);
        out.insert(0, prev.scene.clone());
    }
    out.retain(|s| s != &next.scene && is_scene_id(s));
    out.truncate(RECENT_SCENES);
    out
}

/// What one screen shows while `screens` is "each".
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ScreenChoice {
    /// "main" (the same as the main screen), "file" (`file` below) or "windows" (leave the
    /// Windows wallpaper on this screen).
    pub show: String,
    /// File name inside the wallpapers folder, for "file".
    pub file: String,
    /// "cover" | "contain" | "fill" | "center"
    pub fit: String,
}

impl Default for ScreenChoice {
    fn default() -> Self {
        Self { show: "main".into(), file: String::new(), fit: "cover".into() }
    }
}

impl Default for WallpaperSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            file: String::new(),
            fit: "cover".into(),
            blur: 0,
            dim: 0,
            saturation: 100,
            pause_when_covered: true,
            pause_on_battery: true,
            accent_hex: String::new(),
            follow_accent: false,
            scene: String::new(),
            scene_options: serde_json::Value::Object(Default::default()),
            fps: 30,
            calm: false,
            interactive: false,
            ripples: false,
            workspace_scenes: Default::default(),
            idle_enabled: false,
            idle_minutes: 10,
            idle_scene: String::new(),
            backdrops_version: 0,
            keep_retired: false,
            screens: "same".into(),
            per_screen: Default::default(),
            recent_scenes: Vec::new(),
        }
    }
}

fn is_hex_color(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 7 && b[0] == b'#' && b[1..].iter().all(|c| c.is_ascii_hexdigit())
}

/// A bare file name inside the wallpapers folder: no separators, no "..", no drive letters.
pub fn is_safe_file_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 200
        && !name.contains(['/', '\\', ':', '\0'])
        && name != "."
        && name != ".."
        && !name.starts_with('.')
}

/// Clamps every field into its allowed range; unknown values fall back to defaults.
pub fn sanitize_settings(mut s: WallpaperSettings) -> WallpaperSettings {
    let d = WallpaperSettings::default();
    if !matches!(s.fit.as_str(), "cover" | "contain" | "fill" | "center") {
        s.fit = d.fit;
    }
    s.blur = s.blur.min(40);
    s.dim = s.dim.min(80);
    s.saturation = s.saturation.min(200);
    if !s.file.is_empty() && !is_safe_file_name(&s.file) {
        s.file.clear();
    }
    if !s.accent_hex.is_empty() && !is_hex_color(&s.accent_hex) {
        s.accent_hex.clear();
    }
    s.accent_hex = s.accent_hex.to_uppercase();
    if !s.scene.is_empty() && !is_scene_id(&s.scene) {
        s.scene.clear();
    }
    s.workspace_scenes = std::mem::take(&mut s.workspace_scenes)
        .into_iter()
        .filter(|(k, v)| is_workspace_key(k) && is_scene_id(v))
        .take(9)
        .collect();
    if s.scene.is_empty() && s.workspace_scenes.is_empty() {
        s.interactive = false;
        s.ripples = false;
    }
    s.idle_minutes = s.idle_minutes.clamp(1, 120);
    if !s.idle_scene.is_empty() && !is_scene_id(&s.idle_scene) {
        s.idle_scene.clear();
    }
    if s.fps != 60 {
        s.fps = 30;
    }
    s.recent_scenes.retain(|id| is_scene_id(id));
    s.recent_scenes.truncate(RECENT_SCENES);
    if !matches!(s.screens.as_str(), "same" | "span" | "each") {
        s.screens = d.screens;
    }
    s.per_screen = std::mem::take(&mut s.per_screen)
        .into_iter()
        .filter(|(k, _)| is_screen_key(k))
        .map(|(k, mut c)| {
            if !matches!(c.show.as_str(), "main" | "file" | "windows") {
                c.show = "main".into();
            }
            if !c.file.is_empty() && !is_safe_file_name(&c.file) {
                c.file.clear();
            }
            if c.show == "file" && c.file.is_empty() {
                c.show = "main".into();
            }
            if !matches!(c.fit.as_str(), "cover" | "contain" | "fill" | "center") {
                c.fit = "cover".into();
            }
            (k, c)
        })
        .take(16)
        .collect();
    let options_ok = s.scene_options.is_object()
        && serde_json::to_string(&s.scene_options)
            // 32 KB: room for Backdrop Lab codes and time-of-day keyframes (docs/BACKDROP_LAB.md).
            .map(|t| t.len() <= 32 * 1024)
            .unwrap_or(false);
    if !options_ok {
        s.scene_options = serde_json::Value::Object(Default::default());
    }
    s
}

/// The key a screen goes by in `per_screen`: its top-left corner in physical px, "1920_0" or
/// "m2560_m517" for (-2560, -517). The corner survives re-plugging, like the extra Docks' labels.
pub fn screen_key(x: i32, y: i32) -> String {
    let part = |v: i32| if v < 0 { format!("m{}", v.unsigned_abs()) } else { v.to_string() };
    format!("{}_{}", part(x), part(y))
}

/// A key `screen_key` could have made.
pub fn is_screen_key(k: &str) -> bool {
    let num = |p: &str| {
        let d = p.strip_prefix('m').unwrap_or(p);
        !d.is_empty() && d.len() <= 6 && d.bytes().all(|b| b.is_ascii_digit())
    };
    match k.split_once('_') {
        Some((a, b)) => num(a) && num(b),
        None => false,
    }
}

/// Where one screen sits inside the box around all screens (physical px), for "span": the page
/// draws the picture over the whole box and shows only its own part.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpanSlice {
    /// This screen's offset inside the box.
    pub x: i32,
    pub y: i32,
    /// This screen's size.
    pub w: i32,
    pub h: i32,
    /// The box around every screen.
    pub box_w: i32,
    pub box_h: i32,
}

/// Pure: `screen`'s part of the box around `all` (which should include `screen`).
pub fn span_slice(screen: Rect, all: &[Rect]) -> SpanSlice {
    let left = all.iter().map(|r| r.left).chain([screen.left]).min().unwrap_or(screen.left);
    let top = all.iter().map(|r| r.top).chain([screen.top]).min().unwrap_or(screen.top);
    let right = all.iter().map(|r| r.right).chain([screen.right]).max().unwrap_or(screen.right);
    let bottom = all.iter().map(|r| r.bottom).chain([screen.bottom]).max().unwrap_or(screen.bottom);
    SpanSlice {
        x: screen.left - left,
        y: screen.top - top,
        w: screen.right - screen.left,
        h: screen.bottom - screen.top,
        box_w: right - left,
        box_h: bottom - top,
    }
}

/// Pure: the state one screen's wallpaper window shows. The main screen shows `base` as it is.
/// With "each", another screen shows its own picture (`resolve` finds the file; a missing one
/// falls back to the main wallpaper) or nothing at all ("windows": Windows' own wallpaper shows).
/// With "span", every screen gets its slice of the box around `all`.
pub fn screen_state(
    base: &WallpaperState,
    key: &str,
    is_main: bool,
    rect: Rect,
    all: &[Rect],
    resolve: impl Fn(&str) -> Option<String>,
) -> WallpaperState {
    let mut st = base.clone();
    st.screen = key.to_string();
    let s = &base.settings;
    match s.screens.as_str() {
        "span" if all.len() > 1 => st.span = Some(span_slice(rect, all)),
        "each" if !is_main => {
            let choice = s.per_screen.get(key).cloned().unwrap_or_default();
            match choice.show.as_str() {
                "windows" => {
                    st.settings.file.clear();
                    st.settings.scene.clear();
                    st.settings.workspace_scenes.clear();
                    st.path = None;
                    st.kind = None;
                }
                "file" => {
                    if let Some(path) = resolve(&choice.file) {
                        st.kind = kind_for_file(&choice.file);
                        st.path = Some(path);
                        st.settings.file = choice.file.clone();
                        st.settings.fit = choice.fit.clone();
                        st.settings.scene.clear();
                        st.settings.workspace_scenes.clear();
                    }
                }
                _ => {}
            }
        }
        _ => {}
    }
    st
}

/// Workspace ids as Lens writes them ("ws-1"): ASCII letters, digits, '-' and '_', 1–32 chars.
fn is_workspace_key(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 32
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Playground scene ids: lowercase letters, digits and '-', 1–32 characters.
pub fn is_scene_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 32
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum WallpaperKind {
    Image,
    Video,
    Html,
}

pub fn kind_for_file(name: &str) -> Option<WallpaperKind> {
    let ext = Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "jpg" | "jpeg" | "png" | "webp" | "bmp" | "gif" | "avif" => Some(WallpaperKind::Image),
        "mp4" | "webm" | "mov" | "m4v" => Some(WallpaperKind::Video),
        "html" | "htm" => Some(WallpaperKind::Html),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperFile {
    pub name: String,
    pub path: String,
    pub kind: WallpaperKind,
    pub bytes: u64,
}

/// Why the wallpaper should be paused right now, if at all (without battery saver). Pure; tests only,
/// the monitor uses `pause_reason_at_rest`.
#[cfg(test)]
pub fn pause_reason(
    s: &WallpaperSettings,
    covered: bool,
    on_battery: bool,
) -> Option<&'static str> {
    pause_reason_with_saver(s, covered, on_battery, false)
}

/// Like `pause_reason`, plus Windows battery saver: animated wallpapers and ambient backdrops
/// always rest while battery saver is on (see docs/AMBIENT.md). Pure; tests only, the monitor uses
/// `pause_reason_at_rest`.
#[cfg(test)]
pub fn pause_reason_with_saver(
    s: &WallpaperSettings,
    covered: bool,
    on_battery: bool,
    battery_saver: bool,
) -> Option<&'static str> {
    pause_reason_at_rest(s, covered, on_battery, battery_saver, false, false)
}

/// Like `pause_reason_with_saver`, plus the two times nobody can see the wallpaper move: the
/// screen is locked (or on another secure desktop), and no keyboard or mouse input for the tier's
/// idle time (app/perf_tier.rs; never on Full). Pure.
pub fn pause_reason_at_rest(
    s: &WallpaperSettings,
    covered: bool,
    on_battery: bool,
    battery_saver: bool,
    locked: bool,
    idle: bool,
) -> Option<&'static str> {
    if !s.enabled {
        return None;
    }
    if locked {
        return Some("locked");
    }
    if s.pause_when_covered && covered {
        return Some("covered");
    }
    if idle {
        return Some("idle");
    }
    if battery_saver {
        return Some("battery-saver");
    }
    if s.pause_on_battery && on_battery {
        return Some("battery");
    }
    None
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Rect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// True when `win` covers the whole `monitor` rect (maximised windows overhang by their
/// invisible borders, so "covers" = contains the monitor work area or monitor area).
pub fn covers(win: Rect, area: Rect) -> bool {
    win.left <= area.left
        && win.top <= area.top
        && win.right >= area.right
        && win.bottom >= area.bottom
}

/// A screen counts as covered when windows hide at least this share of it, together (Lively's
/// rule: two windows side by side cover a screen as well as one maximised window does).
pub const COVERED_SHARE: f32 = 0.95;

/// Pure: the share (0 to 1) of `area` that `windows` cover between them, sampled at the middle of
/// each cell of a 32 x 18 grid. Overlapping windows count once.
pub fn coverage(area: Rect, windows: &[Rect]) -> f32 {
    const COLS: i32 = 32;
    const ROWS: i32 = 18;
    let w = (area.right - area.left).max(0) as i64;
    let h = (area.bottom - area.top).max(0) as i64;
    if w == 0 || h == 0 {
        return 0.0;
    }
    let mut hit = 0u32;
    for row in 0..ROWS {
        let y = area.top as i64 + (2 * row as i64 + 1) * h / (2 * ROWS as i64);
        for col in 0..COLS {
            let x = area.left as i64 + (2 * col as i64 + 1) * w / (2 * COLS as i64);
            if windows.iter().any(|r| (r.left as i64) <= x && x < r.right as i64 && (r.top as i64) <= y && y < r.bottom as i64) {
                hit += 1;
            }
        }
    }
    hit as f32 / (COLS * ROWS) as f32
}

/// Pure: the frame rate a wallpaper window draws at, under the tier's cap (app/perf_tier.rs).
pub fn capped_fps(fps: u32, cap: Option<u32>) -> u32 {
    cap.map_or(fps, |c| fps.min(c))
}

/// Position of a monitor rect inside a parent window whose top-left is `parent`.
pub fn relative_to_parent(monitor: Rect, parent: Rect) -> (i32, i32, i32, i32) {
    (
        monitor.left - parent.left,
        monitor.top - parent.top,
        monitor.right - monitor.left,
        monitor.bottom - monitor.top,
    )
}

/// Image format from magic bytes (Windows' TranscodedWallpaper has no extension).
pub fn sniff_image_ext(head: &[u8]) -> Option<&'static str> {
    if head.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("jpg")
    } else if head.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some("png")
    } else if head.starts_with(b"BM") {
        Some("bmp")
    } else if head.len() >= 12 && &head[0..4] == b"RIFF" && &head[8..12] == b"WEBP" {
        Some("webp")
    } else if head.starts_with(b"GIF8") {
        Some("gif")
    } else {
        None
    }
}

// ---------------------------------------------------------------------------------------------
// Files and persistence
// ---------------------------------------------------------------------------------------------

fn lens_dir() -> PathBuf {
    crate::config::config_dir()
}

pub fn wallpapers_dir() -> PathBuf {
    let dir = lens_dir().join("wallpapers");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn settings_path() -> PathBuf {
    lens_dir().join("wallpaper.json")
}

pub fn load_settings() -> WallpaperSettings {
    sanitize_settings(crate::keep::load(&settings_path()))
}

pub fn save_settings(mut s: WallpaperSettings) -> Result<WallpaperSettings, String> {
    // The migration marks are Lens's own; a window that sends settings without them keeps them.
    let prev = load_settings();
    s.backdrops_version = s.backdrops_version.max(prev.backdrops_version);
    s.keep_retired = s.keep_retired || prev.keep_retired;
    crate::backdrop_migration::map_on_save(&mut s);
    s.recent_scenes = remember_scene(&prev, &s);
    let clean = sanitize_settings(s);
    crate::keep::save(&settings_path(), &clean)?;
    Ok(clean)
}

/// Wallpapers the user dropped into %APPDATA%\LensUI\wallpapers (top level only; a folder
/// named `<name>` containing index.html counts as an HTML wallpaper "<name>/index.html" is
/// deliberately not supported — HTML wallpapers are single files so their scope stays small).
pub fn list_wallpapers() -> Vec<WallpaperFile> {
    let mut out = Vec::new();
    let Ok(entries) = fs::read_dir(wallpapers_dir()) else {
        return out;
    };
    for e in entries.flatten() {
        let p = e.path();
        if !p.is_file() {
            continue;
        }
        let Some(name) = p.file_name().and_then(|n| n.to_str()).map(str::to_string) else {
            continue;
        };
        if !is_safe_file_name(&name) {
            continue;
        }
        if let Some(kind) = kind_for_file(&name) {
            out.push(WallpaperFile {
                bytes: e.metadata().map(|m| m.len()).unwrap_or(0),
                path: p.to_string_lossy().to_string(),
                name,
                kind,
            });
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

/// Absolute path of a wallpaper by file name, only if it exists inside the wallpapers folder.
pub fn resolve_wallpaper(name: &str) -> Option<String> {
    if !is_safe_file_name(name) {
        return None;
    }
    let p = wallpapers_dir().join(name);
    if p.is_file() && kind_for_file(name).is_some() {
        Some(p.to_string_lossy().to_string())
    } else {
        None
    }
}

// ---------------------------------------------------------------------------------------------
// Win32 (raw declarations)
// ---------------------------------------------------------------------------------------------

#[cfg(windows)]
#[allow(non_snake_case, clippy::upper_case_acronyms)]
mod ffi {
    pub type HWND = isize;

    #[repr(C)]
    #[derive(Default, Clone, Copy)]
    pub struct RECT {
        pub left: i32,
        pub top: i32,
        pub right: i32,
        pub bottom: i32,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    pub struct POINT {
        pub x: i32,
        pub y: i32,
    }

    #[repr(C)]
    pub struct MONITORINFO {
        pub cbSize: u32,
        pub rcMonitor: RECT,
        pub rcWork: RECT,
        pub dwFlags: u32,
    }

    #[repr(C)]
    #[derive(Default)]
    pub struct SYSTEM_POWER_STATUS {
        pub ACLineStatus: u8,
        pub BatteryFlag: u8,
        pub BatteryLifePercent: u8,
        pub SystemStatusFlag: u8,
        pub BatteryLifeTime: u32,
        pub BatteryFullLifeTime: u32,
    }

    pub type WNDENUMPROC = unsafe extern "system" fn(HWND, isize) -> i32;

    #[link(name = "user32")]
    extern "system" {
        pub fn FindWindowW(class: *const u16, title: *const u16) -> HWND;
        pub fn FindWindowExW(
            parent: HWND,
            after: HWND,
            class: *const u16,
            title: *const u16,
        ) -> HWND;
        pub fn SendMessageTimeoutW(
            hwnd: HWND,
            msg: u32,
            wparam: usize,
            lparam: isize,
            flags: u32,
            timeout_ms: u32,
            result: *mut usize,
        ) -> isize;
        pub fn EnumWindows(cb: WNDENUMPROC, lparam: isize) -> i32;
        pub fn SetParent(child: HWND, parent: HWND) -> HWND;
        pub fn SetWindowPos(
            hwnd: HWND,
            after: HWND,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            flags: u32,
        ) -> i32;
        pub fn GetWindowRect(hwnd: HWND, rect: *mut RECT) -> i32;
        pub fn ShowWindow(hwnd: HWND, cmd: i32) -> i32;
        pub fn ShowWindowAsync(hwnd: HWND, cmd: i32) -> i32;
        pub fn IsHungAppWindow(hwnd: HWND) -> i32;
        pub fn IsWindow(hwnd: HWND) -> i32;
        pub fn IsWindowVisible(hwnd: HWND) -> i32;
        pub fn IsIconic(hwnd: HWND) -> i32;
        pub fn GetParent(hwnd: HWND) -> HWND;
        pub fn GetForegroundWindow() -> HWND;
        pub fn GetWindowThreadProcessId(hwnd: HWND, pid: *mut u32) -> u32;
        pub fn GetClassNameW(hwnd: HWND, buf: *mut u16, len: i32) -> i32;
        pub fn GetWindowLongPtrW(hwnd: HWND, index: i32) -> isize;
        pub fn SetWindowLongPtrW(hwnd: HWND, index: i32, value: isize) -> isize;
        pub fn MonitorFromPoint(pt: POINT, flags: u32) -> isize;
        pub fn GetMonitorInfoW(monitor: isize, info: *mut MONITORINFO) -> i32;
        pub fn SystemParametersInfoW(
            action: u32,
            uparam: u32,
            pvparam: *mut core::ffi::c_void,
            winini: u32,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        pub fn GetSystemPowerStatus(status: *mut SYSTEM_POWER_STATUS) -> i32;
    }

    pub const SMTO_NORMAL: u32 = 0x0000;
    pub const SMTO_ABORTIFHUNG: u32 = 0x0002;
    pub const WM_NULL: u32 = 0x0000;
    pub const SW_HIDE: i32 = 0;
    pub const SW_SHOWNOACTIVATE: i32 = 4;
    pub const SWP_NOACTIVATE: u32 = 0x0010;
    pub const SWP_NOZORDER: u32 = 0x0004;
    pub const SWP_SHOWWINDOW: u32 = 0x0040;
    pub const SWP_FRAMECHANGED: u32 = 0x0020;
    pub const GWL_STYLE: i32 = -16;
    pub const GWL_EXSTYLE: i32 = -20;
    pub const WS_CHILD: u32 = 0x4000_0000;
    pub const WS_CAPTION: u32 = 0x00C0_0000;
    pub const WS_THICKFRAME: u32 = 0x0004_0000;
    pub const WS_SYSMENU: u32 = 0x0008_0000;
    pub const WS_MINIMIZEBOX: u32 = 0x0002_0000;
    pub const WS_MAXIMIZEBOX: u32 = 0x0001_0000;
    pub const WS_POPUP: u32 = 0x8000_0000;
    pub const WS_EX_NOACTIVATE: u32 = 0x0800_0000;
    pub const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
    pub const MONITOR_DEFAULTTOPRIMARY: u32 = 1;
    pub const SPI_GETDESKWALLPAPER: u32 = 0x0073;
    pub const SPI_SETDESKWALLPAPER: u32 = 0x0014;
}

#[cfg(windows)]
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn class_name(hwnd: isize) -> String {
    let mut buf = [0u16; 128];
    let n = unsafe { ffi::GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

#[cfg(windows)]
fn to_rect(r: ffi::RECT) -> Rect {
    Rect {
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
    }
}

/// What the desktop layer looks like right now, as far as picking the wallpaper's host goes.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct HostSeen {
    /// The desktop icons (SHELLDLL_DefView) are a child of Progman: the Windows 11 24H2+ layout.
    pub icons_in_progman: bool,
    /// The WorkerW that is a child of Progman (24H2+), below the icons.
    pub progman_workerw: Option<isize>,
    /// Classic layout: the top-level WorkerW right after the window holding the icons, and
    /// whether it is visible.
    pub classic_workerw: Option<(isize, bool)>,
}

/// Pure: the window to parent the wallpaper to, and how it was found.
///
/// On 24H2+ the icons live in Progman and Explorer also keeps a pile of empty, hidden top-level
/// WorkerW windows (13 on CAMPTOP, 2026-12-14). The classic search ("the WorkerW after the
/// window with the icons") can land on one of those when one sits behind Progman, and a wallpaper
/// parented into a hidden window is not drawn at all: the Windows wallpaper shows on every screen
/// until the next sync. So the 24H2 layout is checked first, and a classic WorkerW must be visible.
pub fn pick_host(seen: &HostSeen) -> Option<(isize, &'static str)> {
    if seen.icons_in_progman {
        if let Some(w) = seen.progman_workerw {
            return Some((w, "progman-workerw"));
        }
    }
    if let Some((w, true)) = seen.classic_workerw {
        return Some((w, "workerw"));
    }
    seen.progman_workerw.map(|w| (w, "progman-workerw"))
}

/// Looks at the desktop layer without asking Explorer for anything (cheap: no messages), so the
/// once-a-second check can call it.
#[cfg(windows)]
fn current_host() -> Option<(isize, &'static str)> {
    unsafe {
        let progman = ffi::FindWindowW(wide("Progman").as_ptr(), std::ptr::null());
        if progman == 0 {
            return None;
        }
        let defview = wide("SHELLDLL_DefView");
        let workerw = wide("WorkerW");
        let icons_in_progman = ffi::FindWindowExW(progman, 0, defview.as_ptr(), std::ptr::null()) != 0;
        let child = ffi::FindWindowExW(progman, 0, workerw.as_ptr(), std::ptr::null());
        let progman_workerw = (child != 0).then_some(child);

        // Classic layout (Windows 10 / 11 before 24H2): the top-level window that owns
        // SHELLDLL_DefView is followed by a sibling WorkerW that draws the wallpaper.
        let mut classic_workerw = None;
        if !icons_in_progman {
            struct Ctx {
                defview: Vec<u16>,
                workerw: Vec<u16>,
                found: isize,
            }
            unsafe extern "system" fn cb(hwnd: isize, lparam: isize) -> i32 {
                // A panic must not cross into Windows (docs/FAILSAFE.md §3).
                crate::failsafe::guard::ffi_guard("wallpaper.cb", 1, || cb_guarded(hwnd, lparam))
            }

            unsafe fn cb_guarded(hwnd: isize, lparam: isize) -> i32 {
                let ctx = &mut *(lparam as *mut Ctx);
                let dv = ffi::FindWindowExW(hwnd, 0, ctx.defview.as_ptr(), std::ptr::null());
                if dv != 0 {
                    let w = ffi::FindWindowExW(0, hwnd, ctx.workerw.as_ptr(), std::ptr::null());
                    if w != 0 {
                        ctx.found = w;
                        return 0;
                    }
                }
                1
            }
            let mut ctx = Ctx { defview, workerw, found: 0 };
            ffi::EnumWindows(cb, &mut ctx as *mut Ctx as isize);
            if ctx.found != 0 {
                classic_workerw = Some((ctx.found, ffi::IsWindowVisible(ctx.found) != 0));
            }
        }
        pick_host(&HostSeen { icons_in_progman, progman_workerw, classic_workerw })
    }
}

/// How long the Windows desktop may take to answer before Backdrop lets go of it.
#[cfg_attr(not(windows), allow(dead_code))]
const DESKTOP_ANSWER_MS: u32 = 2000;

/// Backdrop let go of the desktop because it stopped answering, or was refused a place in it for
/// that reason. It goes back once the desktop answers ([`DesktopWatch`]).
static DESKTOP_SILENT: AtomicBool = AtomicBool::new(false);

/// What the once-a-second check does about the Windows desktop.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DesktopStep {
    Nothing,
    /// It stopped answering: take Backdrop out of it.
    LetGo,
    /// It answers again: put Backdrop back.
    TakeBack,
}

/// Pure. Backdrop's windows live inside Explorer's desktop, and Windows then ties the input of the
/// two programs together: an Explorer that freezes can freeze the Dock and every other Lens window
/// with it (CAMPTOP, freezes when a game changed the resolution). `answers`: the desktop answered
/// just now (None: not asked); `silent`: Backdrop has let go of it.
pub fn desktop_step(answers: Option<bool>, attached: bool, silent: bool, wanted: bool) -> DesktopStep {
    match answers {
        // Also when a sync was refused first and marked it silent: Backdrop is in there still.
        Some(false) if attached => DesktopStep::LetGo,
        Some(true) if silent && wanted => DesktopStep::TakeBack,
        _ => DesktopStep::Nothing,
    }
}

/// Whether Explorer's desktop answers within `wait_ms`. `gone`: what a desktop that is not there
/// counts as. That is an Explorer that restarts, which has its own path ([`forget_lost_windows`])
/// for windows still in it.
#[cfg(windows)]
fn desktop_answers(wait_ms: u32, gone: bool) -> bool {
    unsafe {
        let progman = ffi::FindWindowW(wide("Progman").as_ptr(), std::ptr::null());
        if progman == 0 {
            return gone;
        }
        if ffi::IsHungAppWindow(progman) != 0 {
            return false;
        }
        let mut res = 0usize;
        ffi::SendMessageTimeoutW(progman, ffi::WM_NULL, 0, 0, ffi::SMTO_ABORTIFHUNG, wait_ms, &mut res) != 0
            || ffi::IsWindow(progman) == 0
    }
}

/// The desktop's part of the once-a-second check. True when Backdrop should be synced (put back).
/// The question is a message to Explorer, so it is asked only while someone uses the PC: that is
/// when a tied input queue can be felt, and an idle PC is left alone.
#[cfg(windows)]
fn watch_desktop(wanted: bool) -> bool {
    let silent = DESKTOP_SILENT.load(Ordering::SeqCst);
    let attached = is_attached();
    let ask = silent || (attached && crate::input::keyboard_mouse_idle_ms() < 10_000);
    // Out of it already: an Explorer that restarts has no desktop to go back to yet.
    let answers = ask.then(|| desktop_answers(DESKTOP_ANSWER_MS, !silent));
    match desktop_step(answers, attached, silent, wanted) {
        DesktopStep::Nothing => {
            if silent && !wanted {
                DESKTOP_SILENT.store(false, Ordering::SeqCst); // off: turning it on syncs by itself
            }
            false
        }
        DesktopStep::LetGo => {
            DESKTOP_SILENT.store(true, Ordering::SeqCst);
            let line = "the Windows desktop has not answered for 2 s; Backdrop lets go of it until it does";
            eprintln!("[Lens Wallpaper] {line}");
            crate::tester::log("warn", "wallpaper", line);
            // Taking a window out of a frozen program's window can wait on that program.
            let _ = crate::failsafe::call::with_timeout("Backdrop", std::time::Duration::from_secs(2), || let_go(false).into_iter().for_each(unparent));
            false
        }
        DesktopStep::TakeBack => {
            DESKTOP_SILENT.store(false, Ordering::SeqCst);
            eprintln!("[Lens Wallpaper] the Windows desktop answers again; Backdrop goes back.");
            true
        }
    }
}

/// Backdrop's page failed: its window goes at once, before WebView2 draws its error page in it.
/// It is a window inside Explorer's desktop, so it can't be cloaked like Lens's others; the hide
/// is posted, never waited for. `inner`: the window WebView2 fills, Backdrop's own or one in it.
#[cfg(windows)]
pub fn hide_failed_window(inner: isize) {
    let placed: Vec<isize> = PLACED.lock().unwrap_or_else(|e| e.into_inner()).iter().map(|(h, _)| *h).collect();
    let mut h = inner;
    for _ in 0..4 {
        if h == 0 {
            return;
        }
        if placed.contains(&h) {
            unsafe { ffi::ShowWindowAsync(h, ffi::SW_HIDE) };
            return;
        }
        h = unsafe { ffi::GetParent(h) };
    }
}

/// The window the wallpaper must be parented to, and how it was found. Asks Explorer to make the
/// WorkerW first (two messages, up to a second each), so it is for attaching, not for checks.
#[cfg(windows)]
fn find_wallpaper_host() -> Option<(isize, &'static str)> {
    unsafe {
        let progman = ffi::FindWindowW(wide("Progman").as_ptr(), std::ptr::null());
        if progman == 0 {
            return None;
        }
        // Ask Explorer to create the WorkerW that sits between the wallpaper and the icons.
        let mut res = 0usize;
        ffi::SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, ffi::SMTO_NORMAL, 1000, &mut res);
        ffi::SendMessageTimeoutW(progman, 0x052C, 0, 0, ffi::SMTO_NORMAL, 1000, &mut res);
    }
    current_host()
}

static ATTACHED_HWND: AtomicIsize = AtomicIsize::new(0);
static ATTACHED: AtomicBool = AtomicBool::new(false);

/// Every attached wallpaper window and the screen (physical px) it was placed on, so the
/// once-a-second check can tell when Explorer moved it, swapped its host or hid the host.
static PLACED: std::sync::Mutex<Vec<(isize, Rect)>> = std::sync::Mutex::new(Vec::new());

fn remember_placed(hwnd: isize, monitor: Rect) {
    let mut list = PLACED.lock().unwrap_or_else(|e| e.into_inner());
    list.retain(|(h, _)| *h != hwnd);
    list.push((hwnd, monitor));
}

fn forget_placed(hwnd: isize) {
    PLACED.lock().unwrap_or_else(|e| e.into_inner()).retain(|(h, _)| *h != hwnd);
}

/// The top-left corner of the screen the main wallpaper is on (None: not attached).
pub fn main_origin() -> Option<(i32, i32)> {
    let main = ATTACHED_HWND.load(Ordering::SeqCst);
    if main == 0 || !ATTACHED.load(Ordering::SeqCst) {
        return None;
    }
    PLACED
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .iter()
        .find(|(h, _)| *h == main)
        .map(|(_, r)| (r.left, r.top))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AttachResult {
    pub attached: bool,
    pub method: String,
    pub detail: String,
}

/// Re-parents the Lens wallpaper window (`hwnd`, a Tauri window) behind the desktop icons and
/// sizes it to `monitor` (screen coordinates). Safe to call again: it re-finds the host.
pub fn attach_wallpaper_window(hwnd: isize, monitor: Rect) -> AttachResult {
    let r = attach_raw(hwnd, monitor);
    if r.attached {
        let before = ATTACHED_HWND.swap(hwnd, Ordering::SeqCst);
        if before != 0 && before != hwnd {
            forget_placed(before);
        }
        ATTACHED.store(true, Ordering::SeqCst);
        remember_placed(hwnd, monitor);
    }
    r
}

/// The wallpaper windows of the other screens (one per screen, "wallpaper-<corner>").
static EXTRA_HWNDS: std::sync::Mutex<Vec<isize>> = std::sync::Mutex::new(Vec::new());

/// Like `attach_wallpaper_window`, for another screen's wallpaper window.
pub fn attach_extra_window(hwnd: isize, monitor: Rect) -> AttachResult {
    let r = attach_raw(hwnd, monitor);
    if r.attached {
        let mut list = EXTRA_HWNDS.lock().unwrap_or_else(|e| e.into_inner());
        if !list.contains(&hwnd) {
            list.push(hwnd);
        }
        drop(list);
        remember_placed(hwnd, monitor);
    }
    r
}

/// Lets go of one other screen's wallpaper window (before it is closed) and shows the Windows
/// wallpaper there again.
pub fn detach_extra_window(hwnd: isize) {
    let had = {
        let mut list = EXTRA_HWNDS.lock().unwrap_or_else(|e| e.into_inner());
        let n = list.len();
        list.retain(|h| *h != hwnd);
        list.len() != n
    };
    forget_placed(hwnd);
    if had {
        hide_windows(&[hwnd]);
        unparent(hwnd);
        repaint_windows_wallpaper();
    }
}

#[cfg(windows)]
fn attach_raw(hwnd: isize, monitor: Rect) -> AttachResult {
    unsafe {
        if hwnd == 0 || ffi::IsWindow(hwnd) == 0 {
            return AttachResult {
                attached: false,
                method: "none".into(),
                detail: "Wallpaper window not found.".into(),
            };
        }
    }
    // Never tied to a desktop that is frozen: the once-a-second check puts it in when it answers.
    if !desktop_answers(DESKTOP_ANSWER_MS / 2, true) {
        DESKTOP_SILENT.store(true, Ordering::SeqCst);
        return AttachResult {
            attached: false,
            method: "none".into(),
            detail: "The Windows desktop isn't answering; trying again when it does.".into(),
        };
    }
    // Already in place in a drawn host: nothing to do. Every sync used to ask Explorer for its
    // WorkerW again (two messages per screen) and move each window onto itself with a frame
    // change, which repainted every screen's wallpaper on any settings change.
    if let Some((host, method)) = current_host() {
        let in_place = unsafe {
            let mut wr = ffi::RECT::default();
            ffi::GetWindowRect(hwnd, &mut wr);
            ffi::IsWindowVisible(hwnd) != 0
                && misplaced(ffi::GetParent(hwnd), host, ffi::IsWindowVisible(host) != 0, to_rect(wr), monitor).is_none()
        };
        if in_place {
            return AttachResult { attached: true, method: method.into(), detail: format!("host={host:#x}, already in place") };
        }
    }
    let Some((host, method)) = find_wallpaper_host() else {
        return AttachResult {
            attached: false,
            method: "none".into(),
            detail: "Could not find the desktop wallpaper layer (is Explorer running?).".into(),
        };
    };
    place_in(hwnd, monitor, host, method)
}

/// Parents `hwnd` into `host` and lays it over `monitor` (screen coordinates).
#[cfg(windows)]
fn place_in(hwnd: isize, monitor: Rect, host: isize, method: &str) -> AttachResult {
    unsafe {
        // Child-window style so it moves with the host and never takes focus.
        // Styles are 32-bit values; work on the low DWORD so the sign of WS_POPUP can't leak.
        let style = ffi::GetWindowLongPtrW(hwnd, ffi::GWL_STYLE) as u32;
        // A child window keeping a caption style gets Windows' old classic frame drawn around it
        // (seen as an empty framed window with the Lens icon on a side screen): drop the frame
        // bits, and the minimise/maximise boxes the other screens' windows were built with.
        let frame = ffi::WS_CAPTION | ffi::WS_THICKFRAME | ffi::WS_SYSMENU | ffi::WS_MINIMIZEBOX | ffi::WS_MAXIMIZEBOX;
        let child_style = (style & !ffi::WS_POPUP & !frame) | ffi::WS_CHILD;
        if child_style != style {
            ffi::SetWindowLongPtrW(hwnd, ffi::GWL_STYLE, child_style as isize);
        }
        let ex = ffi::GetWindowLongPtrW(hwnd, ffi::GWL_EXSTYLE) as u32;
        let ex_style = ex | ffi::WS_EX_NOACTIVATE | ffi::WS_EX_TOOLWINDOW;
        if ex_style != ex {
            ffi::SetWindowLongPtrW(hwnd, ffi::GWL_EXSTYLE, ex_style as isize);
        }
        if ffi::GetParent(hwnd) != host {
            ffi::SetParent(hwnd, host);
        }

        let mut pr = ffi::RECT::default();
        ffi::GetWindowRect(host, &mut pr);
        let (x, y, w, h) = relative_to_parent(monitor, to_rect(pr));
        ffi::SetWindowPos(
            hwnd,
            0,
            x,
            y,
            w,
            h,
            ffi::SWP_NOACTIVATE | ffi::SWP_NOZORDER | ffi::SWP_SHOWWINDOW | ffi::SWP_FRAMECHANGED,
        );
        ffi::ShowWindow(hwnd, ffi::SW_SHOWNOACTIVATE);
        AttachResult {
            attached: true,
            method: method.into(),
            detail: format!("host={:#x} at {},{} {}x{}", host, x, y, w, h),
        }
    }
}

#[cfg(not(windows))]
fn attach_raw(_hwnd: isize, _monitor: Rect) -> AttachResult {
    AttachResult {
        attached: false,
        method: "none".into(),
        detail: "Windows only.".into(),
    }
}

/// Makes Explorer repaint the user's own wallpaper by re-applying the current path in memory
/// only (fWinIni = 0: nothing written to the registry or user profile).
#[cfg(windows)]
fn repaint_windows_wallpaper() {
    unsafe {
        let mut buf = [0u16; 1024];
        if ffi::SystemParametersInfoW(
            ffi::SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            buf.as_mut_ptr() as *mut _,
            0,
        ) != 0
        {
            ffi::SystemParametersInfoW(ffi::SPI_SETDESKWALLPAPER, 0, buf.as_mut_ptr() as *mut _, 0);
        }
    }
}

/// Hides wallpaper windows, and waits only a moment for it: their thread may be the one that
/// crashed, and it is then waiting for this.
#[cfg(windows)]
fn hide_windows(list: &[isize]) {
    let mut asked = Vec::new();
    for h in list.iter().copied().filter(|h| *h != 0) {
        unsafe {
            if ffi::IsWindow(h) == 0 {
                continue;
            }
            if ffi::GetWindowThreadProcessId(h, std::ptr::null_mut()) == windows::Win32::System::Threading::GetCurrentThreadId() {
                ffi::ShowWindow(h, ffi::SW_HIDE);
            } else {
                ffi::ShowWindowAsync(h, ffi::SW_HIDE);
                asked.push(h);
            }
        }
    }
    let until = std::time::Instant::now() + std::time::Duration::from_millis(200);
    while asked.iter().any(|h| unsafe { ffi::IsWindowVisible(*h) } != 0) && std::time::Instant::now() < until {
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
}

#[cfg(not(windows))]
fn hide_windows(_list: &[isize]) {}

/// Takes one hidden wallpaper window out of the desktop and gives it back its own top-level style.
/// It waits for the window's thread.
#[cfg(windows)]
fn unparent(hwnd: isize) {
    unsafe {
        if hwnd != 0 && ffi::IsWindow(hwnd) != 0 {
            ffi::SetParent(hwnd, 0);
            let style = ffi::GetWindowLongPtrW(hwnd, ffi::GWL_STYLE) as u32;
            let popup_style = (style & !ffi::WS_CHILD) | ffi::WS_POPUP;
            ffi::SetWindowLongPtrW(hwnd, ffi::GWL_STYLE, popup_style as isize);
        }
    }
}

#[cfg(not(windows))]
fn unparent(_hwnd: isize) {}

#[cfg(not(windows))]
fn repaint_windows_wallpaper() {}

/// Un-parents and hides the Lens wallpaper on every screen and restores the normal desktop.
/// Idempotent; safe from the panic hook and the quit paths.
pub fn detach_wallpaper_window() {
    for h in let_go(true) {
        unparent(h);
    }
}

/// The same for an exit with little time (a crash, the end of the Windows session): the windows
/// are hidden and Windows' own wallpaper is painted, but they stay where they are. Taking one out
/// of the desktop waits for the main thread, which may be the one that crashed, and they go with
/// the process anyway.
pub fn release_wallpaper_now() {
    let_go(true);
}

/// Hides the wallpaper's windows and forgets them, without waiting for their thread. Hands them
/// back, for [`unparent`] to take them out of the desktop. `repaint`: ask Explorer to draw the
/// Windows wallpaper again (not when it is Explorer that doesn't answer).
fn let_go(repaint: bool) -> Vec<isize> {
    let extras: Vec<isize> = std::mem::take(&mut *EXTRA_HWNDS.lock().unwrap_or_else(|e| e.into_inner()));
    let main = is_attached();
    if !main && extras.is_empty() {
        return extras;
    }
    let hwnd = ATTACHED_HWND.load(Ordering::SeqCst);
    let mut all = extras;
    if main {
        all.push(hwnd);
    }
    // try_lock: this runs from the panic hook too, and must never wait on a lock.
    match PLACED.try_lock() {
        Ok(mut l) => l.clear(),
        Err(std::sync::TryLockError::Poisoned(p)) => p.into_inner().clear(),
        Err(std::sync::TryLockError::WouldBlock) => {}
    }
    hide_windows(&all);
    // Painted before the mark goes, and before anything here can wait: the guardian paints it when
    // Lens ends with the mark still on (guardian::journal).
    if repaint {
        repaint_windows_wallpaper();
    }
    // Only if it is still the one hidden: a sync may have attached a new window meanwhile.
    if main && ATTACHED_HWND.compare_exchange(hwnd, 0, Ordering::SeqCst, Ordering::SeqCst).is_ok() {
        ATTACHED.store(false, Ordering::SeqCst);
    }
    all
}

pub fn is_attached() -> bool {
    ATTACHED.load(Ordering::SeqCst)
}

/// True when a wallpaper window Lens attached no longer exists. Explorer restarting destroys its
/// desktop layer and every window under it, Lens's wallpaper included, and nothing put it back
/// until a display changed or a setting was saved. The lost windows are forgotten here so the
/// next sync builds and attaches them again.
#[cfg(windows)]
pub fn forget_lost_windows() -> bool {
    let mut lost = false;
    let main = ATTACHED_HWND.load(Ordering::SeqCst);
    if ATTACHED.load(Ordering::SeqCst) && main != 0 && unsafe { ffi::IsWindow(main) } == 0 {
        // Only if it is still the one looked at: a sync may have attached a new window meanwhile.
        if ATTACHED_HWND.compare_exchange(main, 0, Ordering::SeqCst, Ordering::SeqCst).is_ok() {
            ATTACHED.store(false, Ordering::SeqCst);
            lost = true;
        }
    }
    PLACED.lock().unwrap_or_else(|e| e.into_inner()).retain(|(h, _)| unsafe { ffi::IsWindow(*h) } != 0);
    let mut list = EXTRA_HWNDS.lock().unwrap_or_else(|e| e.into_inner());
    let before = list.len();
    list.retain(|h| unsafe { ffi::IsWindow(*h) } != 0);
    lost || list.len() != before
}

#[cfg(not(windows))]
pub fn forget_lost_windows() -> bool {
    false
}

/// Seconds between two tries to get a lost wallpaper back, and how many tries (a minute in all:
/// Explorer can take a while to come back up).
pub const REATTACH_EVERY_S: u32 = 3;
pub const REATTACH_TRIES: u32 = 20;

/// Pure: when to sync the wallpaper again after its window was lost. Fed once a second.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Reattach {
    tries_left: u32,
    wait: u32,
}

impl Reattach {
    /// `lost`: a wallpaper window just went missing. `attached`: the main wallpaper is attached.
    /// `wanted`: a Lens wallpaper is on. True: sync now.
    pub fn tick(&mut self, lost: bool, attached: bool, wanted: bool) -> bool {
        if !wanted {
            *self = Reattach::default(); // off: turning it on again is the sync's own job
            return false;
        }
        if lost {
            *self = Reattach { tries_left: REATTACH_TRIES, wait: 0 };
        } else if attached {
            *self = Reattach::default(); // it is back
        }
        if self.tries_left == 0 {
            return false;
        }
        if self.wait > 0 {
            self.wait -= 1;
            return false;
        }
        self.tries_left -= 1;
        self.wait = REATTACH_EVERY_S - 1;
        true
    }
}

/// Why an attached wallpaper window is not where it was put, if it isn't. Pure.
///
/// Explorer re-lays its desktop layer out when the screens change (a game switching to 800x600,
/// a laptop panel waking at another size): the host WorkerW changed eight times in one CAMPTOP
/// run (2026-12-14). Each wallpaper is placed relative to its host's corner, so a host that moved
/// after the attach shifts every screen's wallpaper, and a new or hidden host leaves it unseen.
pub fn misplaced(parent: isize, host: isize, host_visible: bool, actual: Rect, want: Rect) -> Option<&'static str> {
    if parent != host {
        Some("its desktop layer was replaced")
    } else if !host_visible {
        Some("its desktop layer was hidden")
    } else if actual != want {
        Some("it was moved off its screen")
    } else {
        None
    }
}

/// Pure: how often one window may be put back in place. At once the first time, then waiting
/// 2, 4, 8 … up to [`MEND_MAX_WAIT_S`] seconds between tries while it keeps slipping, so a fight
/// with Explorer can never turn into a loop. A window found in place starts over.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Mend {
    streak: u32,
    wait: u32,
}

pub const MEND_MAX_WAIT_S: u32 = 60;

impl Mend {
    /// Fed once a second. `off`: the window is not where it was put. True: put it back now.
    pub fn tick(&mut self, off: bool) -> bool {
        if !off {
            *self = Mend::default();
            return false;
        }
        if self.wait > 0 {
            self.wait -= 1;
            return false;
        }
        self.streak = self.streak.saturating_add(1);
        self.wait = (1u32 << self.streak.min(6)).min(MEND_MAX_WAIT_S);
        true
    }
}

/// Checks every attached wallpaper window against where it was put and puts back the ones that
/// slipped (same host found again, no messages to Explorer). Returns one line per window put back,
/// for the log, and whether a full sync should follow (the host is hidden: only asking Explorer
/// again finds a drawn one). `mends` keeps each window's [`Mend`] between calls. Cheap: a few
/// Win32 reads.
#[cfg(windows)]
pub fn keep_in_place(mends: &mut std::collections::HashMap<isize, Mend>) -> (Vec<String>, bool) {
    let placed: Vec<(isize, Rect)> = PLACED.lock().unwrap_or_else(|e| e.into_inner()).clone();
    mends.retain(|h, _| placed.iter().any(|(p, _)| p == h));
    if placed.is_empty() {
        return (Vec::new(), false);
    }
    let Some((host, method)) = current_host() else { return (Vec::new(), false) };
    let host_visible = unsafe { ffi::IsWindowVisible(host) } != 0;
    let mut out = Vec::new();
    let mut resync = false;
    for (hwnd, want) in placed {
        if unsafe { ffi::IsWindow(hwnd) } == 0 {
            continue; // forget_lost_windows deals with it
        }
        let parent = unsafe { ffi::GetParent(hwnd) };
        let mut wr = ffi::RECT::default();
        unsafe { ffi::GetWindowRect(hwnd, &mut wr) };
        let why = misplaced(parent, host, host_visible, to_rect(wr), want);
        let mend = mends.entry(hwnd).or_default();
        if !mend.tick(why.is_some()) {
            continue;
        }
        // A hidden host is no place to put it back into: a full sync asks Explorer again.
        if !host_visible {
            out.push(format!("{hwnd:#x}: {}; syncing again", why.unwrap_or("")));
            resync = true;
            continue;
        }
        // The sync thread may have placed it on a new screen meanwhile: put it where it is wanted now.
        let want = PLACED
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .iter()
            .find(|(h, _)| *h == hwnd)
            .map(|(_, r)| *r);
        let Some(want) = want else { continue };
        let r = place_in(hwnd, want, host, method);
        out.push(format!("{hwnd:#x}: {}; put back ({})", why.unwrap_or(""), r.detail));
    }
    (out, resync)
}

/// Copies the user's current Windows wallpaper into the wallpapers cache with the right
/// extension (TranscodedWallpaper has none), so the frontend can sample its accent colour
/// through the asset protocol without widening the asset scope. Returns the copied path.
#[cfg(windows)]
pub fn snapshot_windows_wallpaper() -> Option<String> {
    let mut buf = [0u16; 1024];
    let ok = unsafe {
        ffi::SystemParametersInfoW(
            ffi::SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            buf.as_mut_ptr() as *mut _,
            0,
        )
    };
    let mut src = if ok != 0 {
        let n = buf.iter().position(|&c| c == 0).unwrap_or(0);
        String::from_utf16_lossy(&buf[..n])
    } else {
        String::new()
    };
    if src.is_empty() || !Path::new(&src).is_file() {
        let t = lens_dir()
            .parent()
            .map(|p| p.join("Microsoft\\Windows\\Themes\\TranscodedWallpaper"));
        src = t
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
    }
    copy_to_cache(&src)
}

#[cfg(not(windows))]
pub fn snapshot_windows_wallpaper() -> Option<String> {
    None
}

fn copy_to_cache(src: &str) -> Option<String> {
    let bytes = fs::read(src).ok()?;
    if bytes.len() > 64 * 1024 * 1024 {
        return None;
    }
    let ext = sniff_image_ext(&bytes[..bytes.len().min(16)])?;
    let cache = wallpapers_dir().join(".cache");
    fs::create_dir_all(&cache).ok()?;
    // Old snapshots are ours to replace (only ever inside .cache).
    for old in ["jpg", "png", "bmp", "webp", "gif"] {
        let _ = fs::remove_file(cache.join(format!("windows-wallpaper.{}", old)));
    }
    let dest = cache.join(format!("windows-wallpaper.{}", ext));
    fs::write(&dest, &bytes).ok()?;
    Some(dest.to_string_lossy().to_string())
}

// ---------------------------------------------------------------------------------------------
// Pause monitor
// ---------------------------------------------------------------------------------------------

#[cfg(windows)]
pub fn foreground_covers_primary() -> bool {
    foreground_cover_rect().map(|fg| screen_covered(None, fg)).unwrap_or(false)
}

/// The rect of the app window in front, when it is one that can cover a screen (visible, not
/// minimised, not Lens itself, not the desktop or a taskbar).
#[cfg(windows)]
pub fn foreground_cover_rect() -> Option<Rect> {
    unsafe {
        let fg = ffi::GetForegroundWindow();
        if fg == 0 || ffi::IsWindowVisible(fg) == 0 || ffi::IsIconic(fg) != 0 {
            return None;
        }
        let mut pid = 0u32;
        ffi::GetWindowThreadProcessId(fg, &mut pid);
        if pid == std::process::id() {
            return None;
        }
        let cls = class_name(fg);
        if matches!(
            cls.as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
        ) {
            return None;
        }
        let mut wr = ffi::RECT::default();
        ffi::GetWindowRect(fg, &mut wr);
        Some(to_rect(wr))
    }
}

/// True when `fg` covers the screen whose top-left is `origin` (None: the main screen), all of
/// it or its work area (a maximised window).
#[cfg(windows)]
pub fn screen_covered(origin: Option<(i32, i32)>, fg: Rect) -> bool {
    match screen_rects(origin) {
        Some((work, full)) => covers(fg, work) || covers(fg, full),
        None => false,
    }
}

/// (work area, whole screen) of the screen whose top-left is `origin` (None: the main screen).
#[cfg(windows)]
fn screen_rects(origin: Option<(i32, i32)>) -> Option<(Rect, Rect)> {
    unsafe {
        let (x, y) = origin.unwrap_or((0, 0));
        let mon = ffi::MonitorFromPoint(ffi::POINT { x, y }, ffi::MONITOR_DEFAULTTOPRIMARY);
        let mut mi = ffi::MONITORINFO {
            cbSize: std::mem::size_of::<ffi::MONITORINFO>() as u32,
            rcMonitor: Default::default(),
            rcWork: Default::default(),
            dwFlags: 0,
        };
        if ffi::GetMonitorInfoW(mon, &mut mi) == 0 {
            return None;
        }
        Some((to_rect(mi.rcWork), to_rect(mi.rcMonitor)))
    }
}

/// True when app windows (not Lens's own, not tool windows, not minimised or cloaked) hide at
/// least [`COVERED_SHARE`] of that screen's work area between them. `windows` comes from the
/// window store once per look, for every screen.
#[cfg(windows)]
pub fn screen_mostly_covered(origin: Option<(i32, i32)>, windows: &[Rect]) -> bool {
    !windows.is_empty() && screen_rects(origin).is_some_and(|(work, _)| coverage(work, windows) >= COVERED_SHARE)
}

/// The screen origin in another screen's wallpaper label ("wallpaper-1920_0", "wallpaper-m1080_0").
pub fn screen_origin_of_label(label: &str) -> Option<(i32, i32)> {
    let key = label.strip_prefix("wallpaper-")?;
    let (x, y) = key.split_once('_')?;
    let num = |v: &str| -> Option<i32> {
        match v.strip_prefix('m') {
            Some(rest) => rest.parse::<i32>().ok().map(|n| -n),
            None => v.parse::<i32>().ok(),
        }
    };
    Some((num(x)?, num(y)?))
}

#[cfg(windows)]
pub(crate) fn on_battery() -> bool {
    let mut st = ffi::SYSTEM_POWER_STATUS::default();
    unsafe { ffi::GetSystemPowerStatus(&mut st) != 0 && st.ACLineStatus == 0 }
}

/// Windows battery saver is on (SYSTEM_POWER_STATUS.SystemStatusFlag bit 0).
#[cfg(windows)]
pub(crate) fn battery_saver_on() -> bool {
    let mut st = ffi::SYSTEM_POWER_STATUS::default();
    unsafe { ffi::GetSystemPowerStatus(&mut st) != 0 && st.SystemStatusFlag & 1 != 0 }
}

static MONITOR_STARTED: AtomicBool = AtomicBool::new(false);

/// The pause last sent to each wallpaper window ("wallpaper" for the main screen), so a window
/// built after the monitor sent it (another screen's, or the main one turned on again) can ask.
/// Without this a new window drew on under a maximised app, or while locked or idle, until the
/// reason changed.
static LAST_PAUSE: std::sync::Mutex<Vec<(String, Option<&'static str>)>> = std::sync::Mutex::new(Vec::new());

fn note_pause(label: &str, reason: Option<&'static str>) {
    let mut list = LAST_PAUSE.lock().unwrap_or_else(|e| e.into_inner());
    match list.iter_mut().find(|(l, _)| l == label) {
        Some(e) => e.1 = reason,
        None => list.push((label.to_string(), reason)),
    }
}

/// Why the wallpaper window `label` should be paused right now (None: play, or not known yet).
pub fn pause_now(label: &str) -> Option<&'static str> {
    LAST_PAUSE.lock().unwrap_or_else(|e| e.into_inner()).iter().find(|(l, _)| l == label).and_then(|(_, r)| *r)
}

/// Polls once a second and calls `on_change(reason)` when the main screen's pause state changes
/// (`None` = play), and `on_screen(label, reason)` when another screen's does. Each screen pauses
/// when a window covers *that* screen: the other screens' wallpapers used to keep drawing under a
/// maximised app because only the main screen was checked. `screens` lists the other screens'
/// wallpaper labels. Cheap: a few Win32 queries per second, no hooks; the settings file is read
/// again only when it changed. `on_lost` runs when a wallpaper window went missing (Explorer
/// restarted) and should sync the wallpaper again; it is retried until the wallpaper is back.
pub fn start_pause_monitor<F, G, L, R>(on_change: F, on_screen: G, screens: L, on_lost: R)
where
    F: Fn(Option<&'static str>) + Send + 'static,
    G: Fn(&str, Option<&'static str>) + Send + 'static,
    L: Fn() -> Vec<String> + Send + 'static,
    R: Fn() + Send + 'static,
{
    if MONITOR_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    crate::failsafe::thread::spawn_marked(&MONITOR_STARTED, move || {
        let mut last: Option<&'static str> = None;
        let mut last_screens: std::collections::HashMap<String, Option<&'static str>> = Default::default();
        let mut first = true;
        let mut settings: Option<(Option<std::time::SystemTime>, WallpaperSettings)> = None;
        let mut reattach = Reattach::default();
        #[cfg(windows)]
        let mut mends: std::collections::HashMap<isize, Mend> = Default::default();
        loop {
            std::thread::sleep(std::time::Duration::from_millis(1000));
            crate::perf_counters::bump(crate::perf_counters::Counter::SafetyChecks);
            let stamp = fs::metadata(settings_path()).and_then(|m| m.modified()).ok();
            if settings.as_ref().map(|(t, _)| *t != stamp || stamp.is_none()).unwrap_or(true) {
                settings = Some((stamp, load_settings()));
            }
            let s = &settings.as_ref().expect("just set").1;
            if !crate::win_taskbar::exiting() {
                let lost = forget_lost_windows();
                if lost {
                    crate::tester::log("warn", "wallpaper", "the wallpaper window is gone (Explorer restarted?); putting it back");
                }
                // Backdrop held off (its page failed, or the PC is short of memory):
                // backdrop_guard.rs. A change closes or builds it again through the same sync.
                let held = crate::backdrop_guard::held();
                #[cfg(windows)]
                let back = watch_desktop(s.enabled && !held);
                #[cfg(not(windows))]
                let back = false;
                // Back after a silence, the desktop's layers may not be up yet: the same tries.
                if reattach.tick(lost || back, is_attached(), s.enabled && !held) {
                    on_lost();
                }
                if crate::backdrop_guard::tick(s.enabled) {
                    on_lost();
                }
            }
            let active = s.enabled && is_attached();
            // Every screen's wallpaper still where it was put (Explorer re-lays its desktop layer
            // out on screen changes, sometimes after Lens already attached).
            #[cfg(windows)]
            if active && !crate::win_taskbar::exiting() {
                let (fixed, resync) = keep_in_place(&mut mends);
                for line in &fixed {
                    crate::tester::log("warn", "wallpaper", &format!("wallpaper window {line}"));
                }
                if resync {
                    on_lost();
                }
            }
            #[cfg(windows)]
            let (fg, windows, battery, saver) = if active {
                (
                    if s.pause_when_covered { foreground_cover_rect() } else { None },
                    // Every app window's rect, read once for all screens (window store, no hooks).
                    if s.pause_when_covered {
                        crate::window_store::overlap_rects_live()
                            .unwrap_or_default()
                            .into_iter()
                            .map(|(left, top, right, bottom)| Rect { left, top, right, bottom })
                            .collect::<Vec<_>>()
                    } else {
                        Vec::new()
                    },
                    s.pause_on_battery && on_battery(),
                    battery_saver_on(),
                )
            } else {
                (None, Vec::new(), false, false)
            };
            #[cfg(windows)]
            let covered_at = |origin: Option<(i32, i32)>| {
                fg.map(|r| screen_covered(origin, r)).unwrap_or(false) || screen_mostly_covered(origin, &windows)
            };
            #[cfg(not(windows))]
            let (battery, saver) = (false, false);
            #[cfg(not(windows))]
            let covered_at = |_origin: Option<(i32, i32)>| false;
            // Nobody sees it move: the lock screen, or no keyboard or mouse use for the tier's idle
            // time (a game controller left plugged in does not count: input::person_idle_ms).
            #[cfg(windows)]
            let locked = active && !crate::app::signin_gate::input_desktop_is_default();
            #[cfg(not(windows))]
            let locked = false;
            let idle = active
                && crate::app::perf_tier::current()
                    .backdrop_rests_after_idle()
                    .is_some_and(|after| crate::input::keyboard_mouse_idle_ms() >= after.as_millis() as u64);
            // The main wallpaper's own screen (it follows func.targetMonitor, not always the
            // primary one); None before it is attached: the primary.
            let now = pause_reason_at_rest(s, covered_at(main_origin()), battery, saver, locked, idle);
            if first || now != last {
                last = now;
                note_pause("wallpaper", now);
                on_change(now);
            }
            let labels = screens();
            last_screens.retain(|k, _| labels.contains(k));
            LAST_PAUSE.lock().unwrap_or_else(|e| e.into_inner()).retain(|(l, _)| l == "wallpaper" || labels.contains(l));
            for label in labels {
                let Some(origin) = screen_origin_of_label(&label) else { continue };
                let r = pause_reason_at_rest(s, covered_at(Some(origin)), battery, saver, locked, idle);
                if first || last_screens.get(&label) != Some(&r) {
                    last_screens.insert(label.clone(), r);
                    note_pause(&label, r);
                    on_screen(&label, r);
                }
            }
            first = false;
        }
    });
}

// ---------------------------------------------------------------------------------------------
// State for the UI (get_wallpaper_state_cmd) — mirrors src/surfaces/wallpaperTypes.ts
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperState {
    pub settings: WallpaperSettings,
    pub path: Option<String>,
    pub kind: Option<WallpaperKind>,
    pub attached: bool,
    pub folder: String,
    /// The screen this state is for (`screen_key`; "" = not asked for one screen).
    pub screen: String,
    /// "span": this screen's part of the box around every screen.
    pub span: Option<SpanSlice>,
}

pub fn current_state() -> WallpaperState {
    let settings = load_settings();
    let path = if settings.file.is_empty() {
        None
    } else {
        resolve_wallpaper(&settings.file)
    };
    let kind = path.as_ref().and_then(|_| kind_for_file(&settings.file));
    WallpaperState {
        attached: is_attached(),
        folder: wallpapers_dir().to_string_lossy().to_string(),
        settings,
        path,
        kind,
        screen: String::new(),
        span: None,
    }
}

/// Attach only when the user turned it on AND a wallpaper file or Playground scene is chosen.
/// Calm keeps the wallpaper attached (as a still frame); it only stops animation and input.
pub fn should_attach(state: &WallpaperState) -> bool {
    let s = &state.settings;
    s.enabled && (state.path.is_some() || !s.scene.is_empty() || !s.workspace_scenes.is_empty())
}

/// Lens follows the pointer over the desktop only while a scene that reacts to it is showing.
pub fn wants_desktop_input(state: &WallpaperState) -> bool {
    should_attach(state)
        && !state.settings.calm
        && (!state.settings.scene.is_empty() || !state.settings.workspace_scenes.is_empty())
        && (state.settings.interactive || state.settings.ripples)
}

// ---------------------------------------------------------------------------------------------
// Playground persistence (e.g. the falling-sand canvas survives restarts)
// ---------------------------------------------------------------------------------------------

/// Largest saved scene state, in base64 characters (~6 MB of data).
pub const MAX_PLAYGROUND_BLOB: usize = 8 * 1024 * 1024;

fn playground_dir() -> PathBuf {
    lens_dir().join("playground")
}

fn is_base64(s: &str) -> bool {
    s.bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'+' || b == b'/' || b == b'=')
}

/// Stores a scene's state (base64 text) as %APPDATA%\LensUI\playground\<scene>.b64.
/// Written to a temp file and renamed, so a crash never leaves a half-written save.
pub fn save_playground_blob(scene: &str, data_b64: &str) -> Result<(), String> {
    if !is_scene_id(scene) {
        return Err("Unknown scene.".into());
    }
    if data_b64.len() > MAX_PLAYGROUND_BLOB || !is_base64(data_b64) {
        return Err("Scene state is too large or not base64.".into());
    }
    let dir = playground_dir();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let target = dir.join(format!("{}.b64", scene));
    let tmp = dir.join(format!("{}.b64.tmp", scene));
    fs::write(&tmp, data_b64).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &target).map_err(|e| e.to_string())
}

pub fn load_playground_blob(scene: &str) -> Option<String> {
    if !is_scene_id(scene) {
        return None;
    }
    let text = fs::read_to_string(playground_dir().join(format!("{}.b64", scene))).ok()?;
    if text.len() > MAX_PLAYGROUND_BLOB || !is_base64(&text) {
        return None;
    }
    Some(text)
}

pub fn clear_playground_blob(scene: &str) -> Result<(), String> {
    if !is_scene_id(scene) {
        return Err("Unknown scene.".into());
    }
    let p = playground_dir().join(format!("{}.b64", scene));
    if p.exists() {
        fs::remove_file(p).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Remembers the dominant colour the surface measured from the displayed wallpaper.
pub fn set_measured_accent(hex: &str) -> Result<(), String> {
    if !is_hex_color(hex) {
        return Err("Not a #RRGGBB colour.".into());
    }
    let mut s = load_settings();
    if s.accent_hex.eq_ignore_ascii_case(hex) {
        return Ok(());
    }
    s.accent_hex = hex.to_uppercase();
    save_settings(s).map(|_| ())
}

#[cfg(test)]
#[path = "tests/win_wallpaper.rs"]
mod tests;

#[cfg(test)]
mod reattach_tests {
    use super::*;

    #[test]
    fn backdrop_lets_go_of_a_frozen_desktop_and_goes_back() {
        use DesktopStep::*;
        assert_eq!(desktop_step(Some(true), true, false, true), Nothing);
        assert_eq!(desktop_step(None, true, false, true), Nothing, "nobody at the PC: not asked");
        assert_eq!(desktop_step(Some(false), true, false, true), LetGo);
        assert_eq!(desktop_step(Some(false), true, true, true), LetGo, "a sync was refused before the check saw it");
        assert_eq!(desktop_step(Some(false), false, true, true), Nothing, "still frozen, already let go");
        assert_eq!(desktop_step(Some(true), false, true, true), TakeBack);
        assert_eq!(desktop_step(Some(true), false, true, false), Nothing, "turned off meanwhile");
        assert_eq!(desktop_step(Some(false), false, false, true), Nothing, "nothing of Lens's is in it");
        // Every way into the desktop asks first whether it answers.
        let me = include_str!("win_wallpaper.rs").replace("\r\n", "\n");
        let attach = &me[me.find("#[cfg(windows)]\nfn attach_raw(").unwrap()..];
        assert!(attach.find("desktop_answers(").unwrap() < attach.find("find_wallpaper_host()").unwrap());
    }

    #[test]
    fn a_lost_wallpaper_is_put_back_and_retried_until_it_is() {
        let mut r = Reattach::default();
        assert!(!r.tick(false, true, true), "nothing lost: nothing to do");
        assert!(r.tick(true, false, true), "lost: sync at once");
        assert!(!r.tick(false, false, true) && !r.tick(false, false, true), "then wait");
        assert!(r.tick(false, false, true), "Explorer was not back yet: try again");
        assert!(!r.tick(false, true, true), "attached again: done");
        assert_eq!(r, Reattach::default());
        // Only another screen's window was lost: one sync, the main one is still attached.
        assert!(r.tick(true, true, true));
        assert!(!r.tick(false, true, true));
    }

    #[test]
    fn it_gives_up_after_a_minute_and_never_runs_with_the_wallpaper_off() {
        let mut r = Reattach::default();
        let syncs = (0..600).filter(|i| r.tick(*i == 0, false, true)).count();
        assert_eq!(syncs as u32, REATTACH_TRIES);
        let mut r = Reattach::default();
        assert!(!r.tick(true, false, false), "the wallpaper is off");
        assert!(!r.tick(false, false, true), "and turning it on later is the sync's own job");
    }
}

#[cfg(test)]
mod playground_tests {
    use super::*;

    #[test]
    fn scene_settings_are_sanitised() {
        let mut s = WallpaperSettings {
            scene: "Bad Scene!".into(),
            fps: 144,
            interactive: true,
            idle_minutes: 0,
            idle_scene: "../x".into(),
            scene_options: serde_json::json!([1, 2]),
            ..Default::default()
        };
        s.workspace_scenes.insert("ws-1".into(), "sand".into());
        s.workspace_scenes.insert("bad key".into(), "sand".into());
        s.workspace_scenes.insert("ws-2".into(), "NOPE".into());
        let c = sanitize_settings(s);
        assert_eq!(c.scene, "");
        assert_eq!(c.fps, 30);
        assert_eq!(c.idle_minutes, 1);
        assert_eq!(c.idle_scene, "");
        assert!(c.scene_options.is_object());
        assert_eq!(c.workspace_scenes.len(), 1);
        assert!(c.interactive, "kept: a workspace scene is set");
    }

    #[test]
    fn scene_options_size_cap_fits_backdrop_codes() {
        let keep = WallpaperSettings {
            scene_options: serde_json::json!({ "backdrop": { "code": "x".repeat(20 * 1024) } }),
            ..Default::default()
        };
        assert!(sanitize_settings(keep).scene_options["backdrop"]["code"].is_string());
        let drop = WallpaperSettings {
            scene_options: serde_json::json!({ "backdrop": { "code": "x".repeat(40 * 1024) } }),
            ..Default::default()
        };
        assert_eq!(sanitize_settings(drop).scene_options, serde_json::json!({}));
    }

    #[test]
    fn scene_ids() {
        assert!(is_scene_id("sand"));
        assert!(is_scene_id("sky-clock"));
        assert!(!is_scene_id(""));
        assert!(!is_scene_id("Sand"));
        assert!(!is_scene_id("../evil"));
        assert!(!is_scene_id(&"a".repeat(33)));
    }

    #[test]
    fn calm_detaches_and_scene_attaches() {
        let mut st = current_state_for_test();
        assert!(!should_attach(&st));
        st.settings.enabled = true;
        st.settings.scene = "aurora".into();
        assert!(should_attach(&st));
        assert!(!wants_desktop_input(&st));
        st.settings.interactive = true;
        assert!(wants_desktop_input(&st));
        st.settings.calm = true;
        assert!(
            should_attach(&st),
            "calm keeps a still frame on the desktop"
        );
        assert!(!wants_desktop_input(&st));
    }

    fn current_state_for_test() -> WallpaperState {
        WallpaperState {
            settings: WallpaperSettings::default(),
            path: None,
            kind: None,
            attached: false,
            folder: String::new(),
            screen: String::new(),
            span: None,
        }
    }

    #[test]
    fn blob_validation() {
        assert!(is_base64("U05EMQ=="));
        assert!(!is_base64("not base64!"));
        assert!(save_playground_blob("../x", "AAAA").is_err());
        assert!(load_playground_blob("../x").is_none());
    }
}
