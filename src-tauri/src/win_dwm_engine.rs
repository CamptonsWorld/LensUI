use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU8, Ordering};
use std::sync::{Mutex, OnceLock};

pub const SHARED_MEM_MAGIC: u32 = 0x4C45_4E53; // "LENS"

#[repr(C)]
#[derive(Clone, Copy)]
struct SharedDwmTheme {
    magic: u32,
    version: u32,
    enabled: u32,
    caption_bgr: u32,
    border_bgr: u32,
    text_bgr: u32,
    corner_pref: u32,
}

static VERSION_COUNTER: AtomicU32 = AtomicU32::new(1);
static ENGINE_STARTED: AtomicBool = AtomicBool::new(false);
static REFRESH_WORKER_STARTED: AtomicBool = AtomicBool::new(false);
static REFRESH_PENDING: AtomicBool = AtomicBool::new(false);
#[cfg(windows)]
static REFRESH_WAKE: crate::wake::Sleeper = crate::wake::Sleeper::new();
static CURRENT_ALPHA: AtomicU8 = AtomicU8::new(255);
static CURRENT_CAPTION_BGR: AtomicU32 = AtomicU32::new(0x000F_0C0C);
static CURRENT_BORDER_BGR: AtomicU32 = AtomicU32::new(0x002C_2727);
static CURRENT_CORNER_PREF: AtomicU32 = AtomicU32::new(2);
static CURRENT_FRAMES: AtomicU8 = AtomicU8::new(AT_START as u8);
static CURRENT_TEXT_BGR: AtomicU32 = AtomicU32::new(0x00FA_FAFA);
static CURRENT_DARK: AtomicBool = AtomicBool::new(true);

/// Whose frames other apps' windows wear: title bar colours, corners and border.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum Frames {
    /// Windows' own. Lens touches a window only where one of the person's window rules, or the
    /// border round the active window, asks it to.
    Windows = 0,
    /// Lens's, on every window.
    Lens = 1,
    /// Lens is leaving: every window goes back to Windows' defaults.
    GivenBack = 2,
    /// Not known yet. Every window stays as it is, window rules or not: after an update in place the
    /// Lens before this one may still be dressing them.
    NotRead = 3,
}

/// Until Lens has read the settings, and on a first run until setup is done, every window is left
/// as it is (docs/SAFETY_STANDARDS.md S4).
const AT_START: Frames = Frames::NotRead;

fn current_frames() -> Frames {
    match CURRENT_FRAMES.load(Ordering::Relaxed) {
        0 => Frames::Windows,
        1 => Frames::Lens,
        2 => Frames::GivenBack,
        _ => Frames::NotRead,
    }
}

/// What Lens does to one window.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Does {
    /// Nothing, and whatever Lens did to it before is undone.
    Leaves,
    /// Puts Windows' defaults back even on a window Lens has no note of.
    GivesBack,
    Dresses,
}

/// Pure: `bordered` is whether the window is the active one and wears its border.
fn does(frames: Frames, rule: &crate::win_rules::ResolvedRule, bordered: bool) -> Does {
    match frames {
        Frames::GivenBack => Does::GivesBack,
        Frames::NotRead => Does::Leaves,
        _ if rule.exclude => Does::Leaves,
        Frames::Windows if !bordered && *rule == crate::win_rules::ResolvedRule::default() => Does::Leaves,
        _ => Does::Dresses,
    }
}

/// The corner preference Lens applies to windows (1 square, 3 small, 2 round), or `None` where
/// Windows draws its own default corners.
pub fn current_corner_pref() -> Option<u32> {
    (current_frames() == Frames::Lens).then(|| CURRENT_CORNER_PREF.load(Ordering::Relaxed))
}

/// Light theme packs need dark titlebar text and light-mode window chrome. Call before `update_dwm_theme`.
pub fn set_dwm_scheme(light: bool) {
    CURRENT_DARK.store(!light, Ordering::SeqCst);
    CURRENT_TEXT_BGR.store(
        if light { 0x001B_1818 } else { 0x00FA_FAFA },
        Ordering::SeqCst,
    );
}
static SHARED_MEM_HANDLE: OnceLock<Mutex<isize>> = OnceLock::new();
static LAYERED_BY_LENS: OnceLock<Mutex<HashSet<isize>>> = OnceLock::new();

fn layered_set() -> &'static Mutex<HashSet<isize>> {
    LAYERED_BY_LENS.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Windows whose DWM attributes Lens has set, so a later "exclude" rule can hand them back once.
static STYLED_BY_LENS: OnceLock<Mutex<HashSet<isize>>> = OnceLock::new();

fn styled_set() -> &'static Mutex<HashSet<isize>> {
    STYLED_BY_LENS.get_or_init(|| Mutex::new(HashSet::new()))
}

/// Other apps' windows Lens has made see-through and recoloured right now, for the guardian's
/// journal (guardian/mod.rs), which hands them back if Lens is killed.
pub fn tracked_windows() -> (Vec<isize>, Vec<isize>) {
    let layered = layered_set().lock().map(|s| s.iter().copied().collect()).unwrap_or_default();
    let styled = styled_set().lock().map(|s| s.iter().copied().collect()).unwrap_or_default();
    (layered, styled)
}

/// Panic path: hands back only the windows Lens styled, with calls that send no message to
/// another app (so a frozen app cannot stall the exit). A style change goes only to windows
/// that are responding. The guardian repeats this after the process is gone.
pub fn release_tracked_now() {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::Graphics::Dwm::{
            DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
            DWMWA_WINDOW_CORNER_PREFERENCE,
        };
        use windows::Win32::UI::WindowsAndMessaging::{IsHungAppWindow, IsWindow};
        let layered: Vec<isize> = layered_set().try_lock().map(|mut s| s.drain().collect()).unwrap_or_default();
        let styled: Vec<isize> = styled_set().try_lock().map(|mut s| s.drain().collect()).unwrap_or_default();
        let mut kept_dark: std::collections::HashMap<isize, i32> = dark_before().try_lock().map(|mut m| m.drain().collect()).unwrap_or_default();
        unsafe {
            for raw in layered {
                let hwnd = HWND(raw as *mut _);
                if IsWindow(hwnd).as_bool() && !IsHungAppWindow(hwnd).as_bool() {
                    unlayer(hwnd);
                }
            }
            let def_color: u32 = 0xFFFF_FFFF; // DWMWA_COLOR_DEFAULT
            let def_corner: u32 = 0; // DWMWCP_DEFAULT
            for raw in styled {
                let hwnd = HWND(raw as *mut _);
                if !IsWindow(hwnd).as_bool() {
                    continue;
                }
                give_back_dark(hwnd, kept_dark.remove(&raw));
                for attr in [DWMWA_CAPTION_COLOR, DWMWA_BORDER_COLOR, DWMWA_TEXT_COLOR] {
                    let _ = DwmSetWindowAttribute(hwnd, attr, &def_color as *const u32 as *const _, 4);
                }
                let _ = DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, &def_corner as *const u32 as *const _, 4);
            }
        }
    }
}

/// `WS_EX_NOREDIRECTIONBITMAP`: the app draws through DirectComposition (Chrome, Edge, Electron
/// apps such as Claude, VS Code, Discord; WinUI and Store apps).
const EX_NOREDIRECTIONBITMAP: u32 = 0x0020_0000;
const EX_LAYERED: u32 = 0x0008_0000;
/// `LWA_ALPHA`, the only flag Lens's opacity layer ever sets.
const LAYER_ALPHA_ONLY: u32 = 0x2;

/// Whether Lens may put its see-through layer (`WS_EX_LAYERED`) on another app's window with
/// extended style `ex`.
///
/// Never on a DirectComposition window: a layer there makes Windows stop drawing the app's frame
/// and fall back to the old Windows 7 Basic one (pale blue title bar, classic buttons), and the
/// app keeps that frame even after the layer comes off, until it is restarted. That is the frame
/// Campton saw around the Claude app on 2026-12-08 (EXSTYLE 0x00280100). And never on a window
/// the app layered itself: its alpha is the app's, and Lens could not give it back.
pub(crate) fn may_layer(ex: u32) -> bool {
    ex & EX_NOREDIRECTIONBITMAP == 0 && ex & EX_LAYERED == 0
}

/// Whether a window carries a layer an earlier Lens left on it: a DirectComposition window made
/// layered and fully opaque with Lens's exact settings (alpha 255, `LWA_ALPHA`, no colour key).
/// No app does that to itself, since it only costs it its frame.
pub(crate) fn is_left_over_layer(ex: u32, alpha: u8, flags: u32, key: u32) -> bool {
    ex & EX_NOREDIRECTIONBITMAP != 0 && ex & EX_LAYERED != 0 && alpha == 255 && flags == LAYER_ALPHA_ONLY && key == 0
}

#[cfg(windows)]
unsafe fn has_left_over_layer(hwnd: windows::Win32::Foundation::HWND, ex: u32) -> bool {
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::UI::WindowsAndMessaging::{GetLayeredWindowAttributes, LAYERED_WINDOW_ATTRIBUTES_FLAGS};
    if ex & EX_LAYERED == 0 || ex & EX_NOREDIRECTIONBITMAP == 0 {
        return false;
    }
    let (mut key, mut alpha, mut flags) = (COLORREF(0), 0u8, LAYERED_WINDOW_ATTRIBUTES_FLAGS(0));
    if GetLayeredWindowAttributes(hwnd, Some(&mut key), Some(&mut alpha), Some(&mut flags)).is_err() {
        return false;
    }
    is_left_over_layer(ex, alpha, flags.0, key.0)
}

/// Hands another app's window back fully opaque and without the layer, then asks it to measure
/// its frame again, so it draws its own title bar instead of a frame Windows fell back to. The
/// frame request is posted (`SWP_ASYNCWINDOWPOS`), so a busy app never holds Lens up. The only
/// way Lens takes its layer off a window; the guardian does the same after a crash.
#[cfg(windows)]
pub(crate) unsafe fn unlayer(hwnd: windows::Win32::Foundation::HWND) {
    use windows::Win32::Foundation::{COLORREF, HWND};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, SetLayeredWindowAttributes, SetWindowLongW, SetWindowPos, GWL_EXSTYLE, LWA_ALPHA,
        SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE,
        SWP_NOZORDER,
    };
    let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    if ex & EX_LAYERED == 0 {
        return;
    }
    let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
    SetWindowLongW(hwnd, GWL_EXSTYLE, (ex & !EX_LAYERED) as i32);
    let _ = SetWindowPos(
        hwnd,
        HWND::default(),
        0,
        0,
        0,
        0,
        SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS,
    );
}

fn parse_hex_bgr(hex: &str, fallback: u32) -> u32 {
    let clean = hex.trim_start_matches('#');
    if clean.len() != 6 || !clean.is_ascii() {
        return fallback;
    }
    let r = u8::from_str_radix(&clean[0..2], 16).unwrap_or(12) as u32;
    let g = u8::from_str_radix(&clean[2..4], 16).unwrap_or(12) as u32;
    let b = u8::from_str_radix(&clean[4..6], 16).unwrap_or(15) as u32;
    (b << 16) | (g << 8) | r
}

static EMBEDDED_HOOK_DLL: &[u8] = include_bytes!("../lens_dwm_hook.dll");

/// Puts the DLL built into this version of Lens on disk and returns its path, or `None` when
/// a copy that matches it byte for byte can't be guaranteed (then the hook is not installed).
///
/// The file is named after its content (`win_hook_guard::dll_file_name`), so a newer Lens never
/// keeps loading an older copy, and an older copy that an app still has open never blocks the
/// update. A copy whose bytes differ (older build, partial write, tampering) is rewritten.
fn find_hook_dll() -> Option<PathBuf> {
    use crate::win_hook_guard as guard;
    let dest_dir = crate::config::config_dir();
    let _ = std::fs::create_dir_all(&dest_dir);
    let name = guard::dll_file_name(EMBEDDED_HOOK_DLL);
    let dest = dest_dir.join(&name);
    if guard::needs_write(std::fs::read(&dest).ok().as_deref(), EMBEDDED_HOOK_DLL) {
        let tmp = dest_dir.join(format!("{}.tmp", name));
        let wrote = std::fs::write(&tmp, EMBEDDED_HOOK_DLL).and_then(|_| std::fs::rename(&tmp, &dest));
        if wrote.is_err() {
            let _ = std::fs::remove_file(&tmp);
            // In use by another app right now: fall back to writing in place.
            let _ = std::fs::write(&dest, EMBEDDED_HOOK_DLL);
        }
    }
    if guard::needs_write(std::fs::read(&dest).ok().as_deref(), EMBEDDED_HOOK_DLL) {
        eprintln!("[Lens DWM Engine] The hook DLL on disk doesn't match this build; not loading it.");
        return None;
    }
    // Older copies (including the fixed-name one earlier versions wrote): delete what isn't in use.
    if let Ok(dir) = std::fs::read_dir(&dest_dir) {
        let names: Vec<String> = dir.flatten().map(|e| e.file_name().to_string_lossy().to_string()).collect();
        for old in guard::stale_copies(&names, &name) {
            let _ = std::fs::remove_file(dest_dir.join(old));
        }
    }
    Some(dest)
}

/// Lower-cased full exe path of the window's process, or `None` for windows Lens never styles
/// (tool windows, its own windows, shell hosts, anti-cheat protected games, unreadable processes).
#[cfg(windows)]
fn styleable_process_path(hwnd: windows::Win32::Foundation::HWND) -> Option<String> {
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, GetWindowThreadProcessId, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    unsafe {
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex & WS_EX_TOOLWINDOW.0) != 0 || (ex & WS_EX_NOACTIVATE.0) != 0 {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 || pid == std::process::id() {
            return None;
        }
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return None;
        };
        let mut buf = [0u16; 512];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            windows::core::PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = windows::Win32::Foundation::CloseHandle(handle);
        if !ok {
            return None;
        }
        let path = String::from_utf16_lossy(&buf[..len as usize]).to_lowercase();
        if crate::win_rules::is_protected_process(&path) {
            None
        } else {
            Some(path)
        }
    }
}

/// Applies live Lens DWM dark titlebar, border, corner roundness, and window opacity
/// directly to a third-party top-level window (including conhost/cmd.exe windows!).
#[cfg(windows)]
pub fn apply_opacity_to_hwnd(hwnd: windows::Win32::Foundation::HWND) {
    let _ = style_hwnd(hwnd);
}

/// The title-bar colour Lens set on `hwnd`, as 0x00RRGGBB, for Lens's window buttons
/// (`caption_known`): sets `DWMWA_CAPTION_COLOR` to the theme's caption colour (the same value
/// `style_hwnd` applies to every window) and records the window so quitting gives it back.
/// `None` where Lens doesn't colour title bars: Windows 10, or Windows' own frames.
#[cfg(windows)]
pub fn overlay_caption_rgb(hwnd: windows::Win32::Foundation::HWND) -> Option<u32> {
    if current_frames() != Frames::Lens {
        return None;
    }
    if !crate::win_theme::features_for_build(crate::win_theme::windows_build()).frame_colors {
        return None;
    }
    let cap = CURRENT_CAPTION_BGR.load(Ordering::Relaxed);
    let key = hwnd.0 as isize;
    let already = caption_set()
        .lock()
        .map(|m| m.get(&key) == Some(&cap))
        .unwrap_or(false);
    if !already {
        // Set on the colouring thread and waited for briefly: the call goes to the app's window,
        // and a busy app must never hold the window buttons engine (which asks for every window).
        // Not done in time: no colour this pass, so the engine reads the screen instead; the
        // colouring thread records the colour once it lands and the next pass uses it.
        if !set_caption_soon(key, cap) {
            return None;
        }
    }
    Some(crate::caption_known::bgr_to_rgb(cap))
}

/// How long `overlay_caption_rgb` waits for the colouring thread.
#[cfg(windows)]
const CAPTION_WAIT: std::time::Duration = std::time::Duration::from_millis(40);

#[cfg(windows)]
type CaptionJob = (isize, u32, std::sync::mpsc::Sender<bool>);

/// Sets `DWMWA_CAPTION_COLOR` on the colouring thread and waits up to [`CAPTION_WAIT`] for it.
/// True once the colour is set (and recorded).
#[cfg(windows)]
fn set_caption_soon(key: isize, cap: u32) -> bool {
    static TX: OnceLock<Mutex<std::sync::mpsc::Sender<CaptionJob>>> = OnceLock::new();
    let tx = TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel::<CaptionJob>();
        let _ = std::thread::Builder::new().name("lens-caption-colour".into()).spawn(move || {
            use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CAPTION_COLOR};
            while let Ok((key, cap, reply)) = rx.recv() {
                let ok = crate::failsafe::guard::ffi_guard("dwm_engine.caption_colour", false, || unsafe {
                    let hwnd = windows::Win32::Foundation::HWND(key as *mut _);
                    DwmSetWindowAttribute(hwnd, DWMWA_CAPTION_COLOR, &cap as *const u32 as *const _, std::mem::size_of::<u32>() as u32).is_ok()
                });
                if ok {
                    if let Ok(mut m) = caption_set().lock() {
                        if m.len() > 4096 {
                            m.clear();
                        }
                        m.insert(key, cap);
                    }
                    if let Ok(mut set) = styled_set().lock() {
                        set.insert(key);
                    }
                }
                let _ = reply.send(ok);
            }
        });
        Mutex::new(tx)
    });
    let (reply_tx, reply_rx) = std::sync::mpsc::channel();
    let sent = tx.lock().map(|t| t.send((key, cap, reply_tx)).is_ok()).unwrap_or(false);
    sent && reply_rx.recv_timeout(CAPTION_WAIT).unwrap_or(false)
}

/// Which caption colour `overlay_caption_rgb` last set per window (so it is set once, not on
/// every tick).
#[cfg(windows)]
fn caption_set() -> &'static Mutex<std::collections::HashMap<isize, u32>> {
    static SET: OnceLock<Mutex<std::collections::HashMap<isize, u32>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

/// Each window's dark title bar setting from before Lens first set it, to give back when Lens
/// lets the window go (stability pass, H4). The other attributes Lens sets have a "default"
/// value to go back to; this one doesn't, so it used to stay as Lens's theme after Quit: dark
/// title bars on a light PC, and light ones on apps that chose dark themselves.
#[cfg(windows)]
fn dark_before() -> &'static Mutex<std::collections::HashMap<isize, i32>> {
    static SET: OnceLock<Mutex<std::collections::HashMap<isize, i32>>> = OnceLock::new();
    SET.get_or_init(|| Mutex::new(std::collections::HashMap::new()))
}

/// Pure: what to keep for a window the first time Lens sets its dark mode. `read`: what the
/// window had (None when Windows wouldn't say); `system_dark`: Windows' own app theme.
#[cfg_attr(not(windows), allow(dead_code))]
pub(crate) fn dark_to_keep(read: Option<i32>, system_dark: bool) -> i32 {
    read.unwrap_or(i32::from(system_dark))
}

/// Notes the window's own dark mode before Lens writes its first value. Once per window.
#[cfg(windows)]
unsafe fn remember_dark(hwnd: windows::Win32::Foundation::HWND, attr: i32) {
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWINDOWATTRIBUTE};
    use windows::Win32::UI::WindowsAndMessaging::IsWindow;
    let key = hwnd.0 as isize;
    let Ok(mut kept) = dark_before().lock() else { return };
    if kept.contains_key(&key) {
        return;
    }
    if kept.len() > 2048 {
        kept.retain(|k, _| IsWindow(windows::Win32::Foundation::HWND(*k as *mut _)).as_bool());
    }
    let mut value: i32 = 0;
    let read = DwmGetWindowAttribute(hwnd, DWMWINDOWATTRIBUTE(attr), &mut value as *mut i32 as *mut _, std::mem::size_of::<i32>() as u32)
        .is_ok()
        .then_some(value);
    let system_dark = !crate::win_theme::read_windows_theme().apps_use_light_theme;
    kept.insert(key, dark_to_keep(read, system_dark));
}

/// Gives a window back the dark mode it had before Lens, if Lens ever set it.
#[cfg(windows)]
unsafe fn give_back_dark(hwnd: windows::Win32::Foundation::HWND, kept: Option<i32>) {
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
    let (Some(value), Some(attr)) = (kept, crate::win_theme::dark_mode_attribute_for_build(crate::win_theme::windows_build())) else {
        return;
    };
    let _ = DwmSetWindowAttribute(hwnd, DWMWINDOWATTRIBUTE(attr), &value as *const i32 as *const _, std::mem::size_of::<i32>() as u32);
}

/// DWMWA_COLOR_DEFAULT and DWMWCP_DEFAULT: what a window has when nobody set anything.
#[cfg(windows)]
const WINDOWS_COLOUR: u32 = 0xFFFF_FFFF;
#[cfg(windows)]
const WINDOWS_CORNER: u32 = 0;

/// Hands a window back to Windows: removes Lens' opacity layer and resets the titlebar / border /
/// corner attributes. Used when an "exclude" rule starts matching (only windows Lens styled this
/// run are reset, once) and when styling is switched off or Lens quits (`force`: every window).
#[cfg(windows)]
unsafe fn release_hwnd(hwnd: windows::Win32::Foundation::HWND, force: bool) {
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
        DWMWA_WINDOW_CORNER_PREFERENCE,
    };

    let key = hwnd.0 as isize;
    let was_layered = layered_set()
        .lock()
        .map(|mut s| s.remove(&key))
        .unwrap_or(false);
    if was_layered {
        unlayer(hwnd);
    }
    let was_styled = styled_set()
        .lock()
        .map(|mut s| s.remove(&key))
        .unwrap_or(false);
    if let Ok(mut m) = caption_set().lock() {
        m.remove(&key);
    }
    let kept_dark = dark_before().lock().ok().and_then(|mut m| m.remove(&key));
    if was_styled || force {
        give_back_dark(hwnd, kept_dark);
        let def_color = WINDOWS_COLOUR;
        let def_corner = WINDOWS_CORNER;
        for attr in [DWMWA_CAPTION_COLOR, DWMWA_BORDER_COLOR, DWMWA_TEXT_COLOR] {
            let _ = DwmSetWindowAttribute(
                hwnd,
                attr,
                &def_color as *const u32 as *const _,
                std::mem::size_of::<u32>() as u32,
            );
        }
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &def_corner as *const u32 as *const _,
            std::mem::size_of::<u32>() as u32,
        );
    }
}

/// Styles one window and reports whether it is a window Lens manages. The process is resolved
/// once and per-app rules (win_rules.rs) are layered over the global theme. With no rules this
/// is exactly the previous behaviour.
#[cfg(windows)]
fn style_hwnd(hwnd: windows::Win32::Foundation::HWND) -> bool {
    use windows::Win32::Foundation::COLORREF;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWINDOWATTRIBUTE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, IsWindowVisible, SetLayeredWindowAttributes, SetWindowLongW, GWL_EXSTYLE,
        LWA_ALPHA, WS_EX_LAYERED,
    };

    // Windows 10 has no titlebar/border colours or corner control; only dark mode applies there.
    let build = crate::win_theme::windows_build();
    let features = crate::win_theme::features_for_build(build);
    let dark_attr = crate::win_theme::dark_mode_attribute_for_build(build);

    unsafe {
        if hwnd.0.is_null() || !IsWindowVisible(hwnd).as_bool() {
            return false;
        }
        // Styling waits on the app (a style change sends it WM_STYLECHANGING), so an app that has
        // stopped answering is left as it is until it answers; a later pass styles it.
        if windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow(hwnd).as_bool() {
            return false;
        }
        let Some(process_path) = styleable_process_path(hwnd) else {
            return false;
        };

        let frames = current_frames();
        // Per-app rules and the active border only apply while Lens runs, so quitting restores
        // every window. Native active border (Windows 11): the focused window's DWM border takes
        // the border colour; every other window keeps its theme / rule border, so losing focus
        // restores it the next time the window is styled.
        let (rule, active) = if matches!(frames, Frames::GivenBack | Frames::NotRead) {
            Default::default()
        } else {
            (crate::win_rules::resolve_for_path(&process_path), native_active_border(hwnd, &process_path))
        };
        match does(frames, &rule, active.is_some()) {
            Does::Leaves => {
                release_hwnd(hwnd, false);
                return false;
            }
            // Even when the legacy hook DLL (which used to do this reset in-process) is not loaded.
            Does::GivesBack => {
                release_hwnd(hwnd, true);
                return true;
            }
            Does::Dresses => {}
        }

        // Cross-process DWM dark titlebar & border styling (covers cmd.exe/conhost & legacy Win32 windows too!)
        {
            let dark: i32 = if CURRENT_DARK.load(Ordering::Relaxed) {
                1
            } else {
                0
            };
            // With Windows' own frames, everything a rule doesn't name is Windows' default.
            let lens = frames == Frames::Lens;
            let colour = |of: &AtomicU32| if lens { of.load(Ordering::Relaxed) } else { WINDOWS_COLOUR };
            let cap = colour(&CURRENT_CAPTION_BGR);
            let txt = colour(&CURRENT_TEXT_BGR);
            let brd = active.or(rule.border_bgr).unwrap_or_else(|| colour(&CURRENT_BORDER_BGR));
            let crn = rule.corner_pref.unwrap_or_else(|| if lens { CURRENT_CORNER_PREF.load(Ordering::Relaxed) } else { WINDOWS_CORNER });
            if !lens {
                let kept = dark_before().lock().ok().and_then(|mut m| m.remove(&(hwnd.0 as isize)));
                give_back_dark(hwnd, kept);
            } else if let Some(attr) = dark_attr {
                remember_dark(hwnd, attr);
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWINDOWATTRIBUTE(attr),
                    &dark as *const i32 as *const _,
                    std::mem::size_of::<i32>() as u32,
                );
            }
            if !features.frame_colors {
                // Windows 10: nothing else to set; colours and corners need Windows 11.
                let _ = (cap, brd, txt, crn);
            } else {
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_CAPTION_COLOR,
                    &cap as *const u32 as *const _,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_TEXT_COLOR,
                    &txt as *const u32 as *const _,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_BORDER_COLOR,
                    &brd as *const u32 as *const _,
                    std::mem::size_of::<u32>() as u32,
                );
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE,
                    &crn as *const u32 as *const _,
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }

        let key = hwnd.0 as isize;
        if let Ok(mut set) = styled_set().lock() {
            if set.len() > 4096 {
                set.clear();
            }
            set.insert(key);
        }

        let theme_alpha = CURRENT_ALPHA.load(Ordering::Relaxed);
        let alpha = if rule.inactive_alpha.is_some() {
            let focused = windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() == hwnd;
            let fullscreen = !focused && crate::win_focus_dim::is_window_fullscreen(hwnd);
            crate::win_rules::effective_alpha(&rule, theme_alpha, focused, fullscreen)
        } else {
            rule.alpha.unwrap_or(theme_alpha)
        };
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        let ours = layered_set().lock().map(|s| s.contains(&key)).unwrap_or(false);
        if !ours && has_left_over_layer(hwnd, ex) {
            // An older Lens made this window see-through and never gave it back: hand it back now,
            // so the app draws its own title bar again instead of the Windows 7 frame.
            unlayer(hwnd);
        }
        if alpha < 252 && (ours || may_layer(ex)) {
            if !ours {
                // In the set, and the guardian's journal told, before the window changes: a Lens
                // killed a moment later still gets this window given back (nightly
                // guardian-killed, 2026-12-21: the journal is otherwise written once a second).
                if let Ok(mut set) = layered_set().lock() {
                    set.insert(key);
                }
                crate::guardian::poke();
                SetWindowLongW(hwnd, GWL_EXSTYLE, (ex | WS_EX_LAYERED.0) as i32);
            }
            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA);
        } else if ours {
            if let Ok(mut set) = layered_set().lock() {
                set.remove(&key);
            }
            unlayer(hwnd);
        }
        true
    }
}

/// The native-mode active border colour for `hwnd`, when it is the focused window and may be
/// decorated. `None` keeps the theme / rule border.
#[cfg(windows)]
fn native_active_border(hwnd: windows::Win32::Foundation::HWND, process_path: &str) -> Option<u32> {
    let styling = crate::win_rules::get_window_styling();
    if styling.active_border.mode != "native" {
        return None;
    }
    if unsafe { windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow() } != hwnd {
        return None;
    }
    let fullscreen = crate::win_focus_dim::is_window_fullscreen(hwnd);
    if crate::win_rules::decorate_decision_for(process_path, fullscreen).is_some() {
        return None;
    }
    Some(crate::win_rules::native_border_bgr(&styling.active_border))
}

#[cfg(not(windows))]
pub fn refresh_all_windows() {}

/// Re-applies theme and per-app rules to every open window (debounced). Call after rules change.
#[cfg(windows)]
pub fn refresh_all_windows() {
    REFRESH_PENDING.store(true, Ordering::SeqCst);
    ensure_refresh_worker();
    REFRESH_WAKE.wake();
}

#[cfg(windows)]
fn ensure_refresh_worker() {
    if !REFRESH_WORKER_STARTED.swap(true, Ordering::SeqCst) {
        // Sleeps until asked, then waits 75 ms so a burst of changes is one refresh.
        crate::failsafe::thread::spawn_marked(&REFRESH_WORKER_STARTED, || {
            REFRESH_WAKE.register();
            loop {
                while !REFRESH_PENDING.load(Ordering::SeqCst) {
                    crate::wake::park();
                }
                std::thread::sleep(std::time::Duration::from_millis(75));
                if REFRESH_PENDING.swap(false, Ordering::SeqCst) {
                    broadcast_refresh();
                }
            }
        });
    }
}

#[cfg(windows)]
fn write_shared_theme(theme: SharedDwmTheme) {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HANDLE, INVALID_HANDLE_VALUE};
    use windows::Win32::System::Memory::{
        CreateFileMappingW, MapViewOfFile, UnmapViewOfFile, FILE_MAP_WRITE, PAGE_READWRITE,
    };

    let guard_lock = SHARED_MEM_HANDLE.get_or_init(|| Mutex::new(0));
    let mut handle_raw = guard_lock.lock().unwrap_or_else(|e| e.into_inner());

    unsafe {
        let handle = if *handle_raw == 0 {
            let name: Vec<u16> = "Local\\LensUIDwmThemeV1\0".encode_utf16().collect();
            match CreateFileMappingW(
                INVALID_HANDLE_VALUE,
                None,
                PAGE_READWRITE,
                0,
                std::mem::size_of::<SharedDwmTheme>() as u32,
                PCWSTR(name.as_ptr()),
            ) {
                Ok(h) if !h.is_invalid() => {
                    *handle_raw = h.0 as isize;
                    h
                }
                _ => return,
            }
        } else {
            HANDLE(*handle_raw as *mut _)
        };

        let view = MapViewOfFile(
            handle,
            FILE_MAP_WRITE,
            0,
            0,
            std::mem::size_of::<SharedDwmTheme>(),
        );
        if !view.Value.is_null() {
            *(view.Value as *mut SharedDwmTheme) = theme;
            let _ = UnmapViewOfFile(view);
        }
    }
}

#[cfg(windows)]
fn broadcast_refresh() {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, IsWindowVisible, SendMessageTimeoutW, SMTO_ABORTIFHUNG, WM_NULL,
    };

    unsafe extern "system" fn enum_apply_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        // A panic must not cross into Windows (docs/FAILSAFE.md §3); the walk carries on.
        crate::failsafe::guard::ffi_guard("dwm_engine.enum_apply_cb", BOOL(1), || enum_apply_cb_guarded(hwnd, lparam))
    }

    unsafe fn enum_apply_cb_guarded(hwnd: HWND, _lparam: LPARAM) -> BOOL {
        // Apply live styling + opacity FIRST (instant non-blocking Win32 calls); skipped,
        // excluded and rule-excluded windows are not messaged at all.
        if IsWindowVisible(hwnd).as_bool() && style_hwnd(hwnd) {
            // Wake up lens_dwm_hook.dll inside this process retroactively
            let _ = SendMessageTimeoutW(
                hwnd,
                WM_NULL,
                WPARAM(0),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                25,
                None,
            );
        }
        BOOL(1)
    }

    unsafe {
        let _ = EnumWindows(Some(enum_apply_cb), LPARAM(0));
    }
}

/// The hook thread's id while it runs (0 otherwise); `stop_dwm_hook_engine` posts WM_QUIT to it.
static HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
/// The experimental switch as the engine sees it. Cleared by `stop_dwm_hook_engine`.
static HOOK_WANTED: AtomicBool = AtomicBool::new(false);
/// Whether the global hook is installed right now (it is paused around games and fullscreen apps).
static HOOK_INSTALLED: AtomicBool = AtomicBool::new(false);

/// True while the legacy in-app hook is actually installed (for Settings and tests).
pub fn hook_installed() -> bool {
    HOOK_INSTALLED.load(Ordering::SeqCst)
}

/// What the hook guard checks about the PC right now.
#[cfg(windows)]
fn hook_facts(sys: &mut sysinfo::System) -> crate::win_hook_guard::Facts {
    use windows::Win32::UI::WindowsAndMessaging::GetForegroundWindow;
    let wanted = HOOK_WANTED.load(Ordering::SeqCst);
    if !wanted {
        return crate::win_hook_guard::Facts::default();
    }
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    let protected_running = sys.processes().values().any(|p| {
        let name = p.name().to_string_lossy().to_lowercase();
        let path = p.exe().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
        crate::win_rules::is_anti_cheat_process(&name) || crate::win_rules::is_anti_cheat_process(&path)
    });
    let fullscreen_front = crate::win_focus_dim::is_window_fullscreen(unsafe { GetForegroundWindow() });
    crate::win_hook_guard::Facts { wanted, protected_running, fullscreen_front }
}

/// After the hook is removed Windows unloads the DLL from each app the next time that app
/// handles a message; a harmless WM_NULL to every top-level window makes that happen now.
#[cfg(windows)]
fn nudge_unload() {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, SendMessageTimeoutW, SMTO_ABORTIFHUNG, WM_NULL};
    unsafe extern "system" fn cb(hwnd: HWND, _l: LPARAM) -> BOOL {
        // A panic must not cross into Windows (docs/FAILSAFE.md §3).
        crate::failsafe::guard::ffi_guard("dwm_engine.nudge_cb", BOOL(1), || {
            let _ = SendMessageTimeoutW(hwnd, WM_NULL, WPARAM(0), LPARAM(0), SMTO_ABORTIFHUNG, 25, None);
            BOOL(1)
        })
    }
    unsafe {
        let _ = EnumWindows(Some(cb), LPARAM(0));
    }
}

/// Starts the legacy in-app styling engine (experimental; `func.injected_hook`, off by default).
///
/// The global hook is only installed while `win_hook_guard` says it is safe: not while an
/// anti-cheat service or protected game is running, not while a fullscreen app is in front.
/// It is removed the moment that changes, when the switch goes off, on "Remove all" and on quit
/// (`stop_dwm_hook_engine`). Windows are styled from outside their process either way.
#[cfg(windows)]
pub fn start_dwm_hook_engine() {
    HOOK_WANTED.store(true, Ordering::SeqCst);
    if ENGINE_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }

    let Some(dll_path) = find_hook_dll() else {
        eprintln!("[Lens DWM Engine] lens_dwm_hook.dll not available — skipping in-process DWM hook.");
        ENGINE_STARTED.store(false, Ordering::SeqCst);
        return;
    };
    eprintln!("[Lens DWM Engine] Hook DLL ready: {}", dll_path.display());

    crate::failsafe::thread::spawn_marked(&ENGINE_STARTED, move || {
        use crate::win_hook_guard::{Action, Guard, POLL_MS};
        use windows::core::{PCSTR, PCWSTR};
        use windows::Win32::Foundation::FreeLibrary;
        use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
        use windows::Win32::System::Threading::GetCurrentThreadId;
        use windows::Win32::UI::WindowsAndMessaging::{
            DispatchMessageW, GetMessageW, KillTimer, PeekMessageW, SetTimer, SetWindowsHookExW, TranslateMessage,
            UnhookWindowsHookEx, HHOOK, HOOKPROC, MSG, PM_NOREMOVE, WH_CALLWNDPROC, WM_TIMER, WM_USER,
        };

        let wide: Vec<u16> = dll_path
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        unsafe {
            // Give this thread a message queue before its id is published, so a stop request
            // posted right away is not lost.
            let mut msg = MSG::default();
            let _ = PeekMessageW(&mut msg, None, WM_USER, WM_USER, PM_NOREMOVE);
            HOOK_THREAD_ID.store(GetCurrentThreadId(), Ordering::SeqCst);

            'engine: {
                let Ok(hmod) = LoadLibraryW(PCWSTR(wide.as_ptr())) else {
                    eprintln!("[Lens DWM Engine] LoadLibraryW failed.");
                    break 'engine;
                };
                let Some(func) = GetProcAddress(hmod, PCSTR(b"lens_hook_proc\0".as_ptr())) else {
                    eprintln!("[Lens DWM Engine] GetProcAddress(lens_hook_proc) failed.");
                    let _ = FreeLibrary(hmod);
                    break 'engine;
                };
                // `func` is lens_hook_proc's address, exported from lens_dwm_hook.dll with exactly the HOOKPROC signature.
                let hook_proc: HOOKPROC = Some(std::mem::transmute::<
                    unsafe extern "system" fn() -> isize,
                    unsafe extern "system" fn(
                        i32,
                        windows::Win32::Foundation::WPARAM,
                        windows::Win32::Foundation::LPARAM,
                    ) -> windows::Win32::Foundation::LRESULT,
                >(func));

                let mut sys = sysinfo::System::new();
                let mut guard = Guard::default();
                let mut hhook: Option<HHOOK> = None;
                let timer = SetTimer(None, 0, POLL_MS, None);
                let mut check = true;
                loop {
                    if check {
                        match guard.step(&hook_facts(&mut sys)) {
                            Action::Install => match SetWindowsHookExW(WH_CALLWNDPROC, hook_proc, hmod, 0) {
                                Ok(h) => {
                                    hhook = Some(h);
                                    HOOK_INSTALLED.store(true, Ordering::SeqCst);
                                    eprintln!("[Lens DWM Engine] In-app styling hook installed.");
                                    broadcast_refresh();
                                }
                                Err(e) => eprintln!("[Lens DWM Engine] SetWindowsHookExW failed: {:?}", e),
                            },
                            Action::Remove => {
                                if let Some(h) = hhook.take() {
                                    let _ = UnhookWindowsHookEx(h);
                                    HOOK_INSTALLED.store(false, Ordering::SeqCst);
                                    nudge_unload();
                                    eprintln!("[Lens DWM Engine] In-app styling hook removed (paused or switched off).");
                                }
                            }
                            Action::Keep => {}
                        }
                        HOOK_INSTALLED.store(guard.installed() && hhook.is_some(), Ordering::SeqCst);
                    }
                    if !HOOK_WANTED.load(Ordering::SeqCst) {
                        break;
                    }
                    // > 0: a message; 0: WM_QUIT; -1: error. Stop on anything but a message.
                    if GetMessageW(&mut msg, None, 0, 0).0 <= 0 {
                        break;
                    }
                    check = msg.message == WM_TIMER;
                    if !check {
                        let _ = TranslateMessage(&msg);
                        DispatchMessageW(&msg);
                    }
                }
                if let Some(h) = hhook.take() {
                    let _ = UnhookWindowsHookEx(h);
                    nudge_unload();
                }
                HOOK_INSTALLED.store(false, Ordering::SeqCst);
                if timer != 0 {
                    let _ = KillTimer(None, timer);
                }
                let _ = FreeLibrary(hmod);
            }
        }
        HOOK_THREAD_ID.store(0, Ordering::SeqCst);
        ENGINE_STARTED.store(false, Ordering::SeqCst);
        // Switched back on while this thread was winding down: start a fresh one.
        if HOOK_WANTED.load(Ordering::SeqCst) {
            start_dwm_hook_engine();
        }
    });
}

#[cfg(not(windows))]
pub fn start_dwm_hook_engine() {}

/// Removes the hook and ends its thread: the switch went off, "Remove all", or Lens is quitting.
/// Safe to call when the engine never started. Returns once the hook is gone (or after 2 s).
#[cfg(windows)]
pub fn stop_dwm_hook_engine() {
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{PostThreadMessageW, WM_QUIT};
    HOOK_WANTED.store(false, Ordering::SeqCst);
    let tid = HOOK_THREAD_ID.load(Ordering::SeqCst);
    if tid != 0 {
        unsafe {
            let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
        }
    }
    for _ in 0..100 {
        if !ENGINE_STARTED.load(Ordering::SeqCst) {
            break;
        }
        // The thread may not have published its id when we first looked.
        let tid = HOOK_THREAD_ID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
}

#[cfg(not(windows))]
pub fn stop_dwm_hook_engine() {
    HOOK_WANTED.store(false, Ordering::SeqCst);
}

pub fn update_dwm_theme(
    frames: Frames,
    caption_hex: &str,
    border_hex: &str,
    border_radius: u32,
    glass_opacity: f64,
) {
    let ver = VERSION_COUNTER.fetch_add(1, Ordering::SeqCst) + 1;
    let corner_pref = if border_radius <= 2 {
        1 // DWMWCP_DONOTROUND (0px)
    } else if border_radius <= 6 {
        3 // DWMWCP_ROUNDSMALL (4px)
    } else {
        2 // DWMWCP_ROUND (8px)
    };

    // Only apply WS_EX_LAYERED alpha to third-party GPU windows when user explicitly lowers opacity below 95%
    // (keeps default 96% obsidian glass 100% stutter-free on Chrome/Electron/Explorer!)
    let alpha_u8: u8 = if frames != Frames::Lens || glass_opacity >= 0.95 {
        255
    } else {
        (glass_opacity.clamp(0.40, 0.94) * 255.0).round() as u8
    };
    CURRENT_ALPHA.store(alpha_u8, Ordering::SeqCst);

    let caption_bgr = parse_hex_bgr(caption_hex, 0x000F_0C0C);
    // "none" = DWMWA_COLOR_NONE: DWM draws no window border at all (borderless frame style)
    let border_bgr = if border_hex.eq_ignore_ascii_case("none") {
        0xFFFF_FFFE
    } else {
        parse_hex_bgr(border_hex, 0x002C_2727)
    };
    CURRENT_FRAMES.store(frames as u8, Ordering::SeqCst);
    CURRENT_CAPTION_BGR.store(caption_bgr, Ordering::SeqCst);
    CURRENT_BORDER_BGR.store(border_bgr, Ordering::SeqCst);
    CURRENT_CORNER_PREF.store(corner_pref, Ordering::SeqCst);

    let theme = SharedDwmTheme {
        magic: SHARED_MEM_MAGIC,
        version: ver,
        enabled: u32::from(frames == Frames::Lens),
        caption_bgr,
        border_bgr,
        text_bgr: CURRENT_TEXT_BGR.load(Ordering::SeqCst),
        corner_pref,
    };

    #[cfg(windows)]
    {
        write_shared_theme(theme);
        refresh_all_windows();
    }
    #[cfg(not(windows))]
    {
        let _ = theme;
    }
}

pub fn revert_dwm_theme() {
    // Overlays (focus dim, active border, peek) and windows Lens pinned on top go first.
    crate::win_focus_dim::shutdown();
    CURRENT_ALPHA.store(255, Ordering::SeqCst);
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::{COLORREF, HWND};
        use windows::Win32::UI::WindowsAndMessaging::{IsHungAppWindow, IsWindow, SetLayeredWindowAttributes, LWA_ALPHA};
        if let Ok(mut set) = layered_set().lock() {
            for raw in set.drain() {
                let hwnd = HWND(raw as *mut _);
                unsafe {
                    if IsWindow(hwnd).as_bool() {
                        // A frozen app only gets the call that sends it nothing (solid again); the
                        // style change waits on the app, so it is skipped and cannot hold up Quit.
                        if IsHungAppWindow(hwnd).as_bool() {
                            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 255, LWA_ALPHA);
                        } else {
                            unlayer(hwnd);
                        }
                    }
                }
            }
        }
    }
    update_dwm_theme(Frames::GivenBack, "#0C0C0F", "#27272C", 16, 1.0);
    // Restore every window now: callers exit right after this, before the debounced worker runs.
    #[cfg(windows)]
    {
        REFRESH_PENDING.store(false, Ordering::SeqCst);
        broadcast_refresh();
    }
    // Remove all, quit and tray exit all come through here: take the in-app hook out too, so
    // no app is left with Lens code loaded after Lens is gone (B-05).
    stop_dwm_hook_engine();
}

#[cfg(test)]
mod layer_tests {
    use super::*;

    // Extended styles read on Campton's PC, 2026-12-08.
    const CLAUDE_BEFORE: u32 = 0x0020_0100; // NOREDIRECTIONBITMAP | WINDOWEDGE (Electron)
    const CLAUDE_BROKEN: u32 = 0x0028_0100; // the same with a layer: the Windows 7 frame
    const CHROME: u32 = 0x0020_0100;
    const NOTEPAD: u32 = 0x0000_0100;

    #[test]
    fn directcomposition_windows_never_get_a_layer() {
        assert!(!may_layer(CLAUDE_BEFORE), "Electron apps keep their own frame");
        assert!(!may_layer(CHROME));
        assert!(may_layer(NOTEPAD), "classic windows can still be see-through");
    }

    #[test]
    fn a_window_the_app_layered_itself_is_left_alone() {
        assert!(!may_layer(NOTEPAD | 0x0008_0000));
    }

    #[test]
    fn only_lens_exact_left_over_layer_is_taken_off() {
        assert!(is_left_over_layer(CLAUDE_BROKEN, 255, 0x2, 0), "what the Claude app carried");
        assert!(!is_left_over_layer(CLAUDE_BROKEN, 200, 0x2, 0), "see-through on purpose");
        assert!(!is_left_over_layer(CLAUDE_BROKEN, 255, 0x1, 0x00FF_00FF), "the app's colour key");
        assert!(!is_left_over_layer(NOTEPAD | 0x0008_0000, 255, 0x2, 0), "not DirectComposition");
        assert!(!is_left_over_layer(CLAUDE_BEFORE, 255, 0x2, 0), "no layer");
    }

    #[test]
    fn layers_go_on_and_come_off_in_one_place_each() {
        // A Windows checkout may carry CRLF: compare on LF.
        let src = include_str!("win_dwm_engine.rs").replace('\r', "");
        let code: String = src.split("#[cfg(test)]\nmod layer_tests").next().unwrap_or(&src).to_string();
        assert_eq!(code.matches("| WS_EX_LAYERED").count(), 1, "a layer goes on only in style_hwnd, after may_layer");
        assert!(code.contains("alpha < 252 && (ours || may_layer(ex))"));
        assert_eq!(code.matches("& !EX_LAYERED").count() + code.matches("& !WS_EX_LAYERED").count(), 1, "a layer comes off only in unlayer");
    }
}

#[cfg(test)]
mod frames_tests {
    use super::*;
    use crate::win_rules::ResolvedRule;

    #[test]
    fn windows_own_frames_are_left_alone_unless_a_rule_asks() {
        let none = ResolvedRule::default();
        let see_through = ResolvedRule { alpha: Some(200), ..none };
        let out = ResolvedRule { exclude: true, ..none };
        assert_eq!(does(Frames::Windows, &none, false), Does::Leaves);
        assert_eq!(does(Frames::Windows, &see_through, false), Does::Dresses, "their own rule still works");
        assert_eq!(does(Frames::Windows, &none, true), Does::Dresses, "and so does the active border");
        assert_eq!(does(Frames::Lens, &none, false), Does::Dresses);
        assert_eq!(does(Frames::Lens, &out, true), Does::Leaves);
        assert_eq!(does(Frames::GivenBack, &none, false), Does::GivesBack);
        for (rule, bordered) in [(&none, false), (&see_through, false), (&none, true)] {
            assert_eq!(does(AT_START, rule, bordered), Does::Leaves, "before the settings are read, and until setup is done");
        }
    }

    #[test]
    fn the_settings_choose_whose_frames() {
        let mut cfg = crate::config::LensConfig::default();
        assert_eq!(crate::commands::theme::frames_of(&cfg), Frames::Lens);
        cfg.window_controls.frame_style = "none".into();
        assert_eq!(crate::commands::theme::frames_of(&cfg), Frames::Lens, "Lens's colours, without a border");
        cfg.window_controls.frame_style = "windows".into();
        assert_eq!(crate::commands::theme::frames_of(&cfg), Frames::Windows);
    }
}

#[cfg(test)]
mod dark_tests {
    #[test]
    fn a_window_gets_back_its_own_dark_mode_or_the_system_one() {
        assert_eq!(super::dark_to_keep(Some(1), false), 1, "an app that chose dark keeps dark");
        assert_eq!(super::dark_to_keep(Some(0), true), 0, "an app that chose light keeps light");
        assert_eq!(super::dark_to_keep(None, true), 1, "unknown: Windows' own app theme");
        assert_eq!(super::dark_to_keep(None, false), 0);
    }
}
