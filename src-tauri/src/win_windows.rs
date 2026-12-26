use base64::Engine;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningWindow {
    pub hwnd: isize,
    pub title: String,
    pub process_name: String,
    pub exe_path: String,
    pub is_focused: bool,
    pub is_minimized: bool,
    pub is_maximized: bool,
    /// Inline icon. Empty in the keyed list (`list_running_windows_keyed`); pages fetch it once
    /// per `icon_key` with `get_window_icons_cmd` and keep it.
    pub icon_data_url: Option<String>,
    /// Names this window's icon; set only when Lens has one for it.
    pub icon_key: Option<String>,
    /// One of Lens's own app windows (Lens Browser, Lens Apps, Lens Music...). Only the lists
    /// pages show have these (`list_page_windows`): the Top Bar's window view, Quick Settings and
    /// Monitor list them like any app (0.7.3 clean-PC check: "0 windows" with Lens Browser open);
    /// the Dock leaves them to its own pins.
    pub lens: bool,
}

/// One cached icon read. Failures are kept too, so a window list (rebuilt up to ~8 times a
/// second) does not re-extract an icon that keeps failing; they are retried after a while.
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone)]
struct IconEntry {
    url: Option<String>,
    at: Instant,
    fails: u32,
}

/// A failed read is tried again soon twice (an app still starting, a file still being written,
/// so its icon is there within a couple of seconds as before), then after a while, then rarely.
#[cfg_attr(not(windows), allow(dead_code))]
const ICON_RETRY_SOON: Duration = Duration::from_secs(2);
#[cfg_attr(not(windows), allow(dead_code))]
const ICON_RETRY_FIRST: Duration = Duration::from_secs(20);
#[cfg_attr(not(windows), allow(dead_code))]
const ICON_RETRY_LATER: Duration = Duration::from_secs(600);

/// What the cache says about a path: `Some(Some(url))` a hit, `Some(None)` a recent failure
/// (don't try again yet), `None` read it now.
#[cfg_attr(not(windows), allow(dead_code))]
fn cached_icon(entry: Option<&IconEntry>, now: Instant) -> Option<Option<String>> {
    let e = entry?;
    if e.url.is_some() {
        return Some(e.url.clone());
    }
    let wait = match e.fails {
        0..=2 => ICON_RETRY_SOON,
        3..=4 => ICON_RETRY_FIRST,
        _ => ICON_RETRY_LATER,
    };
    if now.saturating_duration_since(e.at) < wait {
        Some(None)
    } else {
        None
    }
}

/// The most icons kept, and how many go when there are more. One that went is read again when a
/// window or a list needs it.
#[cfg_attr(not(windows), allow(dead_code))]
const ICONS_KEPT: usize = 400;
#[cfg_attr(not(windows), allow(dead_code))]
const ICONS_DROPPED: usize = 100;

/// Drops the oldest reads once there are [`ICONS_KEPT`]: every program ever opened or searched for
/// used to stay in memory until Lens quit.
#[cfg_attr(not(windows), allow(dead_code))]
fn make_room(cache: &mut HashMap<String, IconEntry>) {
    if cache.len() < ICONS_KEPT {
        return;
    }
    let mut by_age: Vec<(Instant, String)> = cache.iter().map(|(k, e)| (e.at, k.clone())).collect();
    by_age.sort_unstable();
    for (_, k) in by_age.into_iter().take(ICONS_DROPPED) {
        cache.remove(&k);
    }
}

/// The PC is short of memory: every kept icon goes.
pub(crate) fn forget_icons() {
    if let Ok(mut c) = icon_cache().lock() {
        c.clear();
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
static ICON_CACHE: OnceLock<Mutex<HashMap<String, IconEntry>>> = OnceLock::new();

#[cfg_attr(not(windows), allow(dead_code))]
fn icon_cache() -> &'static Mutex<HashMap<String, IconEntry>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Icon keys handed to pages, and the path each one names.
static ICON_KEYS: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();

fn icon_keys() -> &'static Mutex<HashMap<String, String>> {
    ICON_KEYS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// A short, stable key for a path's icon (FNV-1a over the lower-cased path; icon index 0, the
/// one every window icon uses).
pub fn icon_key_for(path: &str) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in path.to_lowercase().bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("i{:016x}-0", h)
}

fn register_icon_key(path: &str) -> String {
    let key = icon_key_for(path);
    if let Ok(mut keys) = icon_keys().lock() {
        keys.entry(key.clone()).or_insert_with(|| path.to_string());
    }
    key
}

/// The icon a key names, from the cache (read again only if it was dropped).
pub fn icon_for_key(key: &str) -> Option<String> {
    let path = icon_keys().lock().ok()?.get(key).cloned()?;
    extract_icon_for_path(&path)
}

/// The window list with icons by key instead of inline: what the pages receive.
pub fn list_running_windows_keyed() -> Vec<RunningWindow> {
    strip_icons(list_page_windows())
}

/// The windows of other apps: what Lens acts on (tiling, voice, Lens Magic, Lens Mobile).
pub fn list_running_windows() -> Vec<RunningWindow> {
    enumerate_windows(&[])
}

/// What pages list as open windows: other apps' windows and Lens's own app windows (`lens`).
pub fn list_page_windows() -> Vec<RunningWindow> {
    enumerate_windows(&crate::app::watcher::own_app_windows())
}

/// The open windows in the order they were used, as Windows' own Alt+Tab has them, and the one
/// Overview starts on. `start` is the window used before this one, or the first one when they are
/// all minimised.
#[derive(Debug, Clone, Default, PartialEq, Eq, serde::Serialize)]
pub struct SwitchOrder {
    pub order: Vec<isize>,
    pub start: usize,
}

/// Pure: [`SwitchOrder`] of a window list, which comes front to back. Lens's own bars and panels
/// are never in it; its app windows are. A window kept on top (`on_top`) is in front of the others
/// whether it was used or not, so it comes after them unless it is the one in use.
pub(crate) fn switch_order_of(list: &[RunningWindow], on_top: impl Fn(isize) -> bool) -> SwitchOrder {
    let mut wins: Vec<&RunningWindow> =
        list.iter().filter(|w| w.lens || !matches!(w.process_name.to_ascii_lowercase().as_str(), "lens-ui" | "lens-ui.exe")).collect();
    wins.sort_by_cached_key(|w| match w {
        w if w.is_focused => 0,
        w if w.is_minimized => 3,
        w if on_top(w.hwnd) => 2,
        _ => 1,
    });
    let in_front = wins.first().is_some_and(|w| !w.is_minimized);
    SwitchOrder { order: wins.iter().map(|w| w.hwnd).collect(), start: usize::from(in_front && wins.len() > 1) }
}

pub fn switch_order() -> SwitchOrder {
    switch_order_of(&list_page_windows(), kept_on_top)
}

/// "Always on top", set by the app itself or by Lens.
fn kept_on_top(hwnd: isize) -> bool {
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongW, GWL_EXSTYLE, WS_EX_TOPMOST};
        let hwnd = windows::Win32::Foundation::HWND(hwnd as *mut _);
        unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0 != 0 }
    }
    #[cfg(not(windows))]
    {
        let _ = hwnd;
        false
    }
}

fn strip_icons(mut list: Vec<RunningWindow>) -> Vec<RunningWindow> {
    for w in &mut list {
        w.icon_key = w.icon_data_url.take().map(|_| register_icon_key(&w.exe_path));
    }
    list
}

#[cfg(windows)]
fn hicon_to_png_data_url(hicon: windows::Win32::UI::WindowsAndMessaging::HICON) -> Option<String> {
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{GetIconInfo, ICONINFO};

    unsafe {
        let mut info = ICONINFO::default();
        if GetIconInfo(hicon, &mut info).is_err() {
            return None;
        }
        let hbm_color = info.hbmColor;
        let hbm_mask = info.hbmMask;
        if hbm_color.is_invalid() {
            if !hbm_mask.is_invalid() {
                let _ = DeleteObject(hbm_mask);
            }
            return None;
        }

        let mut bmp = BITMAP::default();
        GetObjectW(
            hbm_color,
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bmp as *mut BITMAP as *mut _),
        );
        let width = bmp.bmWidth.max(1) as u32;
        let height = bmp.bmHeight.max(1) as u32;

        let hdc = CreateCompatibleDC(None);
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width as i32,
                biHeight: -(height as i32), // top-down
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        let mut bgra = vec![0u8; (width * height * 4) as usize];
        let lines = GetDIBits(
            hdc,
            hbm_color,
            0,
            height,
            Some(bgra.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );

        let _ = DeleteDC(hdc);
        let _ = DeleteObject(hbm_color);
        if !hbm_mask.is_invalid() {
            let _ = DeleteObject(hbm_mask);
        }

        if lines == 0 {
            return None;
        }

        // Convert BGRA -> RGBA and ensure alpha exists if all-zero
        let mut any_alpha = false;
        for px in bgra.chunks_exact_mut(4) {
            px.swap(0, 2);
            if px[3] > 0 {
                any_alpha = true;
            }
        }
        if !any_alpha {
            for px in bgra.chunks_exact_mut(4) {
                px[3] = 255;
            }
        }

        let mut png_buf = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut png_buf, width, height);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            let mut writer = encoder.write_header().ok()?;
            writer.write_image_data(&bgra).ok()?;
        }

        let b64 = base64::engine::general_purpose::STANDARD.encode(&png_buf);
        Some(format!("data:image/png;base64,{}", b64))
    }
}

#[cfg(windows)]
fn expand_win_env(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut chars = raw.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '%' {
            let mut var_name = String::new();
            let mut closed = false;
            while let Some(&nc) = chars.peek() {
                chars.next();
                if nc == '%' {
                    closed = true;
                    break;
                }
                var_name.push(nc);
            }
            if closed && !var_name.is_empty() {
                if let Ok(val) = std::env::var(&var_name) {
                    out.push_str(&val);
                } else {
                    out.push('%');
                    out.push_str(&var_name);
                    out.push('%');
                }
            } else {
                out.push('%');
                out.push_str(&var_name);
            }
        } else {
            out.push(c);
        }
    }
    out
}

#[cfg(windows)]
pub(crate) fn resolve_lnk_icon_and_target(lnk_path: &str) -> (Option<(String, i32)>, Option<String>) {
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::System::Com::{
        CoCreateInstance, IPersistFile, CLSCTX_INPROC_SERVER, STGM_READ,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};

    unsafe {
        let Ok(link) = CoCreateInstance::<_, IShellLinkW>(&ShellLink, None, CLSCTX_INPROC_SERVER)
        else {
            return (None, None);
        };
        let Ok(persist) = link.cast::<IPersistFile>() else {
            return (None, None);
        };
        let wide: Vec<u16> = lnk_path.encode_utf16().chain(std::iter::once(0)).collect();
        if persist.Load(PCWSTR(wide.as_ptr()), STGM_READ).is_err() {
            return (None, None);
        }

        let mut icon_buf = [0u16; 520];
        let mut icon_idx: i32 = 0;
        let icon_loc = if link.GetIconLocation(&mut icon_buf, &mut icon_idx).is_ok() {
            let len = icon_buf.iter().position(|&c| c == 0).unwrap_or(0);
            if len > 0 {
                let s = expand_win_env(&String::from_utf16_lossy(&icon_buf[..len]));
                if !s.trim().is_empty() {
                    Some((s, icon_idx))
                } else {
                    None
                }
            } else {
                None
            }
        } else {
            None
        };

        let mut target_buf = [0u16; 520];
        let target_path = if link
            .GetPath(&mut target_buf, std::ptr::null_mut(), 0)
            .is_ok()
        {
            let len = target_buf.iter().position(|&c| c == 0).unwrap_or(0);
            if len > 0 {
                let s = expand_win_env(&String::from_utf16_lossy(&target_buf[..len]));
                if !s.trim().is_empty() {
                    Some(s)
                } else {
                    None
                }
            } else {
                None
            }
        } else {
            None
        };

        (icon_loc, target_path)
    }
}

#[cfg(windows)]
pub fn extract_icon_for_path(path: &str) -> Option<String> {
    if path.is_empty() {
        return None;
    }
    // Packaged (Store / MSIX) apps have no file to read an icon from; the shell draws theirs.
    if crate::shell_icons::is_apps_folder_item(path) {
        return crate::shell_icons::icon(path, 48, false);
    }
    if let Ok(cache) = icon_cache().lock() {
        if let Some(hit) = cached_icon(cache.get(path), Instant::now()) {
            return hit;
        }
    }

    use windows::core::PCWSTR;
    use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_NORMAL;
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::UI::Controls::{IImageList, ILD_TRANSPARENT};
    use windows::Win32::UI::Shell::{
        ExtractIconExW, SHGetFileInfoW, SHGetImageList, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
        SHGFI_SYSICONINDEX, SHIL_EXTRALARGE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{DestroyIcon, HICON};

    let result = unsafe {
        let com_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let com_init = com_hr.is_ok();

        let extract_from_file_index = |file_path: &str, idx: i32| -> Option<String> {
            let w: Vec<u16> = file_path.encode_utf16().chain(std::iter::once(0)).collect();
            let mut large_icon = HICON::default();
            let n = ExtractIconExW(PCWSTR(w.as_ptr()), idx, Some(&mut large_icon), None, 1);
            if n > 0 && !large_icon.is_invalid() {
                let out = hicon_to_png_data_url(large_icon);
                let _ = DestroyIcon(large_icon);
                return out;
            }
            None
        };

        let extract_via_shgfi = |file_path: &str, use_image_list: bool| -> Option<String> {
            let w: Vec<u16> = file_path.encode_utf16().chain(std::iter::once(0)).collect();
            if use_image_list {
                let mut shfi_idx = SHFILEINFOW::default();
                let ret_idx = SHGetFileInfoW(
                    PCWSTR(w.as_ptr()),
                    FILE_ATTRIBUTE_NORMAL,
                    Some(&mut shfi_idx),
                    std::mem::size_of::<SHFILEINFOW>() as u32,
                    SHGFI_SYSICONINDEX,
                );
                if ret_idx != 0 && shfi_idx.iIcon > 0 {
                    if let Ok(img_list) = SHGetImageList::<IImageList>(SHIL_EXTRALARGE as i32) {
                        if let Ok(hicon) = img_list.GetIcon(shfi_idx.iIcon, ILD_TRANSPARENT.0) {
                            if !hicon.is_invalid() {
                                let out = hicon_to_png_data_url(hicon);
                                let _ = DestroyIcon(hicon);
                                if out.is_some() {
                                    return out;
                                }
                            }
                        }
                    }
                }
            }
            let mut shfi = SHFILEINFOW::default();
            let ret = SHGetFileInfoW(
                PCWSTR(w.as_ptr()),
                FILE_ATTRIBUTE_NORMAL,
                Some(&mut shfi),
                std::mem::size_of::<SHFILEINFOW>() as u32,
                SHGFI_ICON | SHGFI_LARGEICON,
            );
            if ret != 0 && !shfi.hIcon.is_invalid() {
                let out = hicon_to_png_data_url(shfi.hIcon);
                let _ = DestroyIcon(shfi.hIcon);
                return out;
            }
            None
        };

        let mut url: Option<String> = None;

        // 1. For .lnk shortcuts: resolve exact icon location / target .exe via COM IShellLinkW
        //    so we ALWAYS get the crisp real app icon with ZERO Windows shortcut arrow badge!
        if path.to_lowercase().ends_with(".lnk") {
            let (icon_loc, target_exe) = resolve_lnk_icon_and_target(path);
            if let Some((icon_file, icon_idx)) = icon_loc {
                url = extract_from_file_index(&icon_file, icon_idx)
                    .or_else(|| extract_via_shgfi(&icon_file, true));
            }
            if url.is_none() {
                if let Some(target) = target_exe {
                    url = extract_from_file_index(&target, 0)
                        .or_else(|| extract_via_shgfi(&target, true));
                }
            }
        }

        // 2. Direct System Image List (SHIL_EXTRALARGE 48x48, ILD_TRANSPARENT = zero shortcut overlay)
        //    with guaranteed fallback to SHGFI_ICON | SHGFI_LARGEICON
        if url.is_none() {
            url = extract_via_shgfi(path, true);
        }

        if com_init {
            CoUninitialize();
        }
        url
    };

    // Failures are cached too and retried later (`cached_icon`), so they never stick for long.
    if let Ok(mut cache) = icon_cache().lock() {
        let fails = match (&result, cache.get(path)) {
            (Some(_), _) => 0,
            (None, Some(prev)) => prev.fails + 1,
            (None, None) => 1,
        };
        make_room(&mut cache);
        cache.insert(path.to_string(), IconEntry { url: result.clone(), at: Instant::now(), fails });
    }
    result
}

#[cfg(not(windows))]
pub fn extract_icon_for_path(_path: &str) -> Option<String> {
    None
}

#[cfg(windows)]
fn enumerate_windows(own_apps: &[isize]) -> Vec<RunningWindow> {
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetForegroundWindow, GetWindowLongW, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, InternalGetWindowText, IsIconic, IsWindowVisible, IsZoomed,
        GWL_EXSTYLE, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    struct EnumCtx<'a> {
        windows: Vec<RunningWindow>,
        fg_hwnd: isize,
        self_pid: u32,
        own_apps: &'a [isize],
        self_exe: String,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        // A panic must not cross into Windows (docs/FAILSAFE.md §3).
        crate::failsafe::guard::ffi_guard("windows.enum_proc", BOOL(1), || enum_proc_guarded(hwnd, lparam))
    }

    unsafe fn enum_proc_guarded(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut EnumCtx);

        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }

        // Skip cloaked UWP/virtual-desktop-hidden windows
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut _,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return BOOL(1);
        }

        let ex_style = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        if (ex_style & WS_EX_TOOLWINDOW.0) != 0 && (ex_style & WS_EX_APPWINDOW.0) == 0 {
            return BOOL(1);
        }
        if (ex_style & WS_EX_NOACTIVATE.0) != 0 {
            return BOOL(1);
        }

        // Lens's own windows first, before reading any title: for a window of this process
        // GetWindowText sends WM_GETTEXT to the thread that owns it (Lens's main thread) and
        // waits. While the main thread was busy (hovering a Settings or Search flyout), every
        // window-list refresh stalled here and the Dock stopped seeing new windows.
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == ctx.self_pid {
            // Lens's own app windows are listed when asked for, with their title read without a
            // message to the main thread (InternalGetWindowText).
            if !ctx.own_apps.contains(&(hwnd.0 as isize)) {
                return BOOL(1);
            }
            let mut buf = [0u16; 256];
            let n = InternalGetWindowText(hwnd, &mut buf).max(0) as usize;
            let title = String::from_utf16_lossy(&buf[..n.min(buf.len())]);
            if title.trim().is_empty() {
                return BOOL(1);
            }
            let exe_path = ctx.self_exe.clone();
            let process_name = std::path::Path::new(&exe_path).file_name().and_then(|s| s.to_str()).unwrap_or("lens-ui.exe").to_string();
            let icon_data_url = extract_icon_for_path(&exe_path);
            ctx.windows.push(RunningWindow {
                hwnd: hwnd.0 as isize,
                title,
                process_name,
                exe_path,
                is_focused: (hwnd.0 as isize) == ctx.fg_hwnd,
                is_minimized: IsIconic(hwnd).as_bool(),
                is_maximized: IsZoomed(hwnd).as_bool(),
                icon_data_url,
                icon_key: None,
                lens: true,
            });
            return BOOL(1);
        }

        let title_len = GetWindowTextLengthW(hwnd);
        if title_len == 0 {
            return BOOL(1);
        }
        let mut title_buf = vec![0u16; (title_len + 1) as usize];
        let copied = GetWindowTextW(hwnd, &mut title_buf);
        let title = String::from_utf16_lossy(&title_buf[..copied as usize]);
        if title.trim().is_empty() || title == "Program Manager" || title == "Windows Input Experience" {
            return BOOL(1);
        }

        let mut exe_path = String::new();
        if let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 512];
            let mut len = buf.len() as u32;
            if QueryFullProcessImageNameW(
                proc_handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok()
            {
                exe_path = String::from_utf16_lossy(&buf[..len as usize]);
            }
            let _ = CloseHandle(proc_handle);
        }

        let process_name = std::path::Path::new(&exe_path)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("app.exe")
            .to_string();

        // Filter system shell overlays
        if matches!(
            process_name.as_str(),
            "TextInputHost.exe" | "ApplicationFrameHost.exe" | "ShellExperienceHost.exe"
        ) && title == "Settings"
        {
            // allow Settings through, otherwise filter blank hosts
        }

        let icon_data_url = extract_icon_for_path(&exe_path);

        ctx.windows.push(RunningWindow {
            hwnd: hwnd.0 as isize,
            title,
            process_name,
            exe_path,
            is_focused: (hwnd.0 as isize) == ctx.fg_hwnd,
            is_minimized: IsIconic(hwnd).as_bool(),
            is_maximized: IsZoomed(hwnd).as_bool(),
            icon_data_url,
            icon_key: None,
            lens: false,
        });

        BOOL(1)
    }

    unsafe {
        let fg = GetForegroundWindow();
        let mut ctx = EnumCtx {
            windows: Vec::new(),
            fg_hwnd: fg.0 as isize,
            self_pid: std::process::id(),
            own_apps,
            self_exe: std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(),
        };
        let _ = EnumWindows(Some(enum_proc), LPARAM(&mut ctx as *mut EnumCtx as isize));
        ctx.windows
    }
}

#[cfg(not(windows))]
fn enumerate_windows(_own_apps: &[isize]) -> Vec<RunningWindow> {
    vec![]
}

/// A click on an app in the Dock: brings its window to the front, or minimises it if it is
/// already there, as the Windows taskbar does. Everything that means "show me this window" uses
/// [`focus_window`].
#[cfg(windows)]
pub fn focus_or_minimize(hwnd_raw: isize) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, IsIconic, ShowWindowAsync, SW_MINIMIZE};
    unsafe {
        let hwnd = HWND(hwnd_raw as *mut _);
        if GetForegroundWindow() == hwnd && !IsIconic(hwnd).as_bool() {
            // Asked, never waited for (docs/SAFETY_STANDARDS.md S3).
            let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
            return;
        }
    }
    focus_window(hwnd_raw);
}

/// Brings a window to the front, opening it if it was minimised. One already in front stays there.
#[cfg(windows)]
pub fn focus_window(hwnd_raw: isize) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::Threading::{AttachThreadInput, GetCurrentThreadId};
    use windows::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, GetForegroundWindow, GetWindowThreadProcessId, IsHungAppWindow, IsIconic,
        SetForegroundWindow, ShowWindowAsync, SW_RESTORE, SW_SHOW,
    };
    unsafe {
        let hwnd = HWND(hwnd_raw as *mut _);
        let fg = GetForegroundWindow();
        if fg == hwnd && !IsIconic(hwnd).as_bool() {
            return;
        }

        // These are other apps' windows: Lens asks and never waits for them (the async form,
        // docs/SAFETY_STANDARDS.md S3). A frozen app gets the request when it wakes up.
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindowAsync(hwnd, SW_RESTORE);
        } else {
            let _ = ShowWindowAsync(hwnd, SW_SHOW);
        }

        // Attach thread input briefly so Windows 11 foreground lock never silently blocks SetForegroundWindow.
        // Never when the window in front or the one asked for is not responding: sharing a frozen
        // app's input queue would freeze this thread with it.
        let cur_tid = GetCurrentThreadId();
        let fg_tid = if !fg.0.is_null() {
            GetWindowThreadProcessId(fg, None)
        } else {
            0
        };
        let target_hung = IsHungAppWindow(hwnd).as_bool();
        let fg_hung = !fg.0.is_null() && IsHungAppWindow(fg).as_bool();
        let attached = !target_hung
            && !fg_hung
            && fg_tid != 0
            && fg_tid != cur_tid
            && AttachThreadInput(cur_tid, fg_tid, true).as_bool();
        if !target_hung {
            let _ = BringWindowToTop(hwnd);
        }
        let _ = SetForegroundWindow(hwnd);
        if attached {
            let _ = AttachThreadInput(cur_tid, fg_tid, false);
        }
    }
}

#[cfg(windows)]
pub fn window_action(hwnd_raw: isize, action: &str) {
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongW, IsZoomed, PostMessageW, SetWindowPos, GWL_EXSTYLE, HWND_NOTOPMOST,
        HWND_TOPMOST, SC_CLOSE, SC_MAXIMIZE, SC_MINIMIZE, SC_RESTORE, SWP_ASYNCWINDOWPOS, SWP_NOMOVE, SWP_NOSIZE,
        WM_SYSCOMMAND, WS_EX_TOPMOST,
    };
    unsafe {
        let hwnd = HWND(hwnd_raw as *mut _);
        if action == "toggle_topmost" {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            let is_top = (ex & WS_EX_TOPMOST.0) != 0;
            let _ = SetWindowPos(
                hwnd,
                if is_top { HWND_NOTOPMOST } else { HWND_TOPMOST },
                0,
                0,
                0,
                0,
                // Queued to the app that owns the window, so a frozen app cannot hold Lens up.
                SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
            );
            return;
        }
        let cmd = match action {
            "close" => SC_CLOSE,
            "minimize" => SC_MINIMIZE,
            "maximize" => {
                if IsZoomed(hwnd).as_bool() {
                    SC_RESTORE
                } else {
                    SC_MAXIMIZE
                }
            }
            "restore" => SC_RESTORE,
            _ => return,
        };
        let _ = PostMessageW(hwnd, WM_SYSCOMMAND, WPARAM(cmd as usize), LPARAM(0));
    }
}

pub fn launch_path_advanced(path: &str, mode: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        match mode {
            "reveal" => {
                std::process::Command::new("explorer.exe")
                    .arg(format!("/select,{}", path))
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| e.to_string())?;
            }
            "admin" => {
                // Direct Win32 ShellExecuteW("runas") — zero PowerShell/cmd interpolation!
                let verb: Vec<u16> = "runas\0".encode_utf16().collect();
                let target: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
                let res = unsafe {
                    ShellExecuteW(
                        HWND::default(),
                        PCWSTR(verb.as_ptr()),
                        PCWSTR(target.as_ptr()),
                        PCWSTR::null(),
                        PCWSTR::null(),
                        SW_SHOWNORMAL,
                    )
                };
                if (res.0 as isize) <= 32 {
                    return Err(format!("ShellExecuteW(runas) failed with code {}", res.0 as isize));
                }
            }
            "force_quit" => {
                if let Some(exe) = std::path::Path::new(path).file_name().and_then(|s| s.to_str()) {
                    // Never Explorer, Windows itself or security software (docs/SAFETY_STANDARDS.md S3).
                    if crate::safety::is_protected_name(exe) {
                        return Err(format!("Lens doesn't force quit {exe}: Windows needs it. Close its windows instead."));
                    }
                    std::process::Command::new("taskkill")
                        .args(["/F", "/IM", exe])
                        .creation_flags(CREATE_NO_WINDOW)
                        .spawn()
                        .map_err(|e| e.to_string())?;
                }
            }
            _ => {
                return launch_path(path);
            }
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = (path, mode);
        Ok(())
    }
}

#[cfg(not(windows))]
pub fn focus_window(_hwnd_raw: isize) {}
#[cfg(not(windows))]
pub fn focus_or_minimize(_hwnd_raw: isize) {}
#[cfg(not(windows))]
pub fn window_action(_hwnd_raw: isize, _action: &str) {}

pub fn launch_path(path: &str) -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::{HANDLE, POINT};
        use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTONEAREST};
        use windows::Win32::UI::Shell::{
            ShellExecuteExW, SEE_MASK_FLAG_NO_UI, SEE_MASK_HMONITOR, SEE_MASK_NOASYNC, SHELLEXECUTEINFOW, SHELLEXECUTEINFOW_0,
        };
        use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, SW_SHOWNORMAL};

        // Direct Win32 ShellExecuteExW("open"): immune to cmd.exe metacharacter injection. It names
        // the screen with the pointer, where an app that leaves its spot to Windows then opens.
        let verb: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();
        let mut info = SHELLEXECUTEINFOW {
            cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_FLAG_NO_UI | SEE_MASK_NOASYNC,
            lpVerb: PCWSTR(verb.as_ptr()),
            lpFile: PCWSTR(target.as_ptr()),
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        // SAFETY: plain reads, then the call with strings that outlive it.
        unsafe {
            let mut p = POINT::default();
            if GetCursorPos(&mut p).is_ok() {
                info.fMask |= SEE_MASK_HMONITOR;
                info.Anonymous = SHELLEXECUTEINFOW_0 { hMonitor: HANDLE(MonitorFromPoint(p, MONITOR_DEFAULTTONEAREST).0) };
            }
            ShellExecuteExW(&mut info).map_err(|e| format!("ShellExecuteExW(open) failed: {e}"))
        }
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Ok(())
    }
}

/// Opens `files` with the app at `app_path` (an .exe or a Start-menu .lnk). Used by the Dock's
/// "drop files on an app" option (`dock.fileDropOpen`, off by default).
pub fn open_files_with_app(app_path: &str, files: &[String]) -> Result<(), String> {
    #[cfg(windows)]
    {
        use windows::core::PCWSTR;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::Shell::ShellExecuteW;
        use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
        if files.is_empty() {
            return Ok(());
        }
        // Quote every path; reject embedded quotes so a file name cannot inject arguments.
        if files.iter().any(|f| f.contains('"')) {
            return Err("file name contains a quote".into());
        }
        let params = files
            .iter()
            .map(|f| format!("\"{}\"", f))
            .collect::<Vec<_>>()
            .join(" ");
        let verb: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = app_path.encode_utf16().chain(std::iter::once(0)).collect();
        let args: Vec<u16> = params.encode_utf16().chain(std::iter::once(0)).collect();
        let res = unsafe {
            ShellExecuteW(
                HWND::default(),
                PCWSTR(verb.as_ptr()),
                PCWSTR(target.as_ptr()),
                PCWSTR(args.as_ptr()),
                PCWSTR::null(),
                SW_SHOWNORMAL,
            )
        };
        if (res.0 as isize) <= 32 {
            return Err(format!("ShellExecuteW failed ({})", res.0 as isize));
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = (app_path, files);
        Err("not supported on this platform".into())
    }
}

#[cfg(test)]
#[path = "tests/win_windows.rs"]
mod tests;
