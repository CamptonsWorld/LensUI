//! Window facts without a trip through the main thread.
//!
//! Every Tauri window getter (`outer_position`, `outer_size`, `inner_size`, `is_visible`,
//! `is_minimized`, `scale_factor`, even `hwnd`) is answered by the main thread: called from any
//! other thread it posts a message to the event loop and blocks until the main thread gets to it
//! (tauri-runtime-wry's `window_getter!`). The watcher asks dozens of these every 65 ms, the
//! extra Docks and pets more, so the main thread was woken hundreds of times a second for answers
//! Windows gives any thread directly, and whenever the main thread was busy the watcher stopped
//! with it.
//!
//! [`FastWin`] answers the same questions with the same Win32 calls tao makes (GetWindowRect,
//! GetClientRect, IsWindowVisible, IsIconic, GetDpiForWindow), none of which sends a message to
//! the window's thread. The handle is fetched once per window (one main-thread trip) and kept
//! until the window is destroyed. Off Windows the methods fall back to Tauri's own getters.

use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow};

#[cfg(windows)]
mod imp {
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::Graphics::Gdi::{ClientToScreen, GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
    use windows::Win32::UI::HiDpi::GetDpiForWindow;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClientRect, GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible,
    };

    fn handles() -> &'static Mutex<HashMap<String, isize>> {
        static M: OnceLock<Mutex<HashMap<String, isize>>> = OnceLock::new();
        M.get_or_init(|| Mutex::new(HashMap::new()))
    }

    /// Still a live window of this process (a destroyed window's handle can be reused).
    fn alive(h: isize) -> bool {
        let hwnd = HWND(h as _);
        if !unsafe { IsWindow(hwnd) }.as_bool() {
            return false;
        }
        let mut pid = 0u32;
        unsafe { GetWindowThreadProcessId(hwnd, Some(&mut pid)) };
        pid == std::process::id()
    }

    pub(super) fn hwnd(w: &tauri::WebviewWindow) -> tauri::Result<HWND> {
        let label = w.label();
        let cached = handles().lock().ok().and_then(|m| m.get(label).copied());
        if let Some(h) = cached {
            if alive(h) {
                return Ok(HWND(h as _));
            }
        }
        let h = HWND(w.hwnd()?.0 as _);
        if let Ok(mut m) = handles().lock() {
            m.insert(label.to_string(), h.0 as isize);
        }
        Ok(h)
    }

    pub(super) fn forget(label: &str) {
        if let Ok(mut m) = handles().lock() {
            m.remove(label);
        }
    }

    pub(super) fn window_rect(h: HWND) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe { GetWindowRect(h, &mut r) }.ok().map(|_| r)
    }

    pub(super) fn client_rect(h: HWND) -> Option<RECT> {
        let mut r = RECT::default();
        unsafe { GetClientRect(h, &mut r) }.ok().map(|_| r)
    }

    /// The client area's top-left on screen.
    pub(super) fn client_origin(h: HWND) -> Option<(i32, i32)> {
        let mut p = POINT { x: 0, y: 0 };
        unsafe { ClientToScreen(h, &mut p) }.as_bool().then_some((p.x, p.y))
    }

    /// The top-left of the screen the window is mostly on (Windows' own choice, nearest if none).
    pub(super) fn monitor_origin(h: HWND) -> Option<(i32, i32)> {
        let hmon = unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) };
        let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
        unsafe { GetMonitorInfoW(hmon, &mut mi) }.as_bool().then_some((mi.rcMonitor.left, mi.rcMonitor.top))
    }

    pub(super) fn visible(h: HWND) -> bool {
        unsafe { IsWindowVisible(h) }.as_bool()
    }

    pub(super) fn minimized(h: HWND) -> bool {
        unsafe { IsIconic(h) }.as_bool()
    }

    pub(super) fn scale(h: HWND) -> Option<f64> {
        let dpi = unsafe { GetDpiForWindow(h) };
        (dpi > 0).then(|| dpi as f64 / 96.0)
    }
}

/// Drops the remembered handle of a destroyed window (called from the app's window events).
pub(crate) fn forget(label: &str) {
    #[cfg(windows)]
    imp::forget(label);
    #[cfg(not(windows))]
    let _ = label;
}

fn failed() -> tauri::Error {
    tauri::Error::WindowNotFound
}

/// Same answers as Tauri's getters, read straight from Windows on the calling thread.
pub(crate) trait FastWin {
    fn fast_hwnd(&self) -> tauri::Result<windows_hwnd::Hwnd>;
    fn fast_outer_position(&self) -> tauri::Result<PhysicalPosition<i32>>;
    fn fast_outer_size(&self) -> tauri::Result<PhysicalSize<u32>>;
    fn fast_inner_size(&self) -> tauri::Result<PhysicalSize<u32>>;
    fn fast_is_visible(&self) -> tauri::Result<bool>;
    fn fast_is_minimized(&self) -> tauri::Result<bool>;
    fn fast_scale_factor(&self) -> tauri::Result<f64>;
    fn fast_inner_position(&self) -> tauri::Result<PhysicalPosition<i32>>;
    /// `current_monitor()`: the screen from the display list (reused for [`MONITORS_FOR`]) whose
    /// top-left matches the one Windows says the window is on.
    fn fast_current_monitor(&self) -> tauri::Result<Option<tauri::window::Monitor>>;
}

/// The handle type `fast_hwnd` returns: the same HWND Tauri's `hwnd()` gives on Windows.
pub(crate) mod windows_hwnd {
    #[cfg(windows)]
    pub(crate) type Hwnd = windows::Win32::Foundation::HWND;
    #[cfg(not(windows))]
    pub(crate) type Hwnd = isize;

    /// The handle as a plain number on every OS (Windows wraps it; elsewhere it already is one).
    #[cfg(windows)]
    pub(crate) fn as_isize(h: Hwnd) -> isize {
        h.0 as isize
    }
    #[cfg(not(windows))]
    pub(crate) fn as_isize(h: Hwnd) -> isize {
        h
    }
}

#[cfg(windows)]
impl FastWin for WebviewWindow {
    fn fast_hwnd(&self) -> tauri::Result<windows_hwnd::Hwnd> {
        imp::hwnd(self)
    }
    fn fast_outer_position(&self) -> tauri::Result<PhysicalPosition<i32>> {
        let r = imp::window_rect(imp::hwnd(self)?).ok_or_else(failed)?;
        Ok(PhysicalPosition::new(r.left, r.top))
    }
    fn fast_outer_size(&self) -> tauri::Result<PhysicalSize<u32>> {
        let r = imp::window_rect(imp::hwnd(self)?).ok_or_else(failed)?;
        Ok(PhysicalSize::new((r.right - r.left).max(0) as u32, (r.bottom - r.top).max(0) as u32))
    }
    fn fast_inner_size(&self) -> tauri::Result<PhysicalSize<u32>> {
        let r = imp::client_rect(imp::hwnd(self)?).ok_or_else(failed)?;
        Ok(PhysicalSize::new((r.right - r.left).max(0) as u32, (r.bottom - r.top).max(0) as u32))
    }
    fn fast_is_visible(&self) -> tauri::Result<bool> {
        Ok(imp::visible(imp::hwnd(self)?))
    }
    fn fast_is_minimized(&self) -> tauri::Result<bool> {
        Ok(imp::minimized(imp::hwnd(self)?))
    }
    fn fast_scale_factor(&self) -> tauri::Result<f64> {
        match imp::scale(imp::hwnd(self)?) {
            Some(s) => Ok(s),
            None => self.scale_factor(),
        }
    }
    fn fast_inner_position(&self) -> tauri::Result<PhysicalPosition<i32>> {
        let (x, y) = imp::client_origin(imp::hwnd(self)?).ok_or_else(failed)?;
        Ok(PhysicalPosition::new(x, y))
    }
    fn fast_current_monitor(&self) -> tauri::Result<Option<tauri::window::Monitor>> {
        use tauri::Manager as _;
        let Some((x, y)) = imp::monitor_origin(imp::hwnd(self)?) else { return self.current_monitor() };
        let all = monitors(self.app_handle())?;
        match all.into_iter().find(|m| m.position().x == x && m.position().y == y) {
            Some(m) => Ok(Some(m)),
            // A screen the reused list doesn't have yet (just plugged in): ask Tauri.
            None => self.current_monitor(),
        }
    }
}

#[cfg(not(windows))]
impl FastWin for WebviewWindow {
    fn fast_hwnd(&self) -> tauri::Result<windows_hwnd::Hwnd> {
        Err(failed())
    }
    fn fast_outer_position(&self) -> tauri::Result<PhysicalPosition<i32>> {
        self.outer_position()
    }
    fn fast_outer_size(&self) -> tauri::Result<PhysicalSize<u32>> {
        self.outer_size()
    }
    fn fast_inner_size(&self) -> tauri::Result<PhysicalSize<u32>> {
        self.inner_size()
    }
    fn fast_is_visible(&self) -> tauri::Result<bool> {
        self.is_visible()
    }
    fn fast_is_minimized(&self) -> tauri::Result<bool> {
        self.is_minimized()
    }
    fn fast_scale_factor(&self) -> tauri::Result<f64> {
        self.scale_factor()
    }
    fn fast_inner_position(&self) -> tauri::Result<PhysicalPosition<i32>> {
        self.inner_position()
    }
    fn fast_current_monitor(&self) -> tauri::Result<Option<tauri::window::Monitor>> {
        self.current_monitor()
    }
}

/// How long a read of the display list is reused when display changes can't be heard (before the
/// window-state thread is up). The watcher, the extra Docks, pets and the icon-room check each
/// asked the main thread for the list every pass (15+ times a second).
const MONITORS_FOR: std::time::Duration = std::time::Duration::from_millis(750);
/// With the window-state thread listening (window_store.rs: WM_DISPLAYCHANGE, WM_DPICHANGED,
/// WM_SETTINGCHANGE), a change re-reads the list at once; this is only the safety net.
const MONITORS_FOR_HEARD: std::time::Duration = std::time::Duration::from_millis(2000);

/// When the list was read, the display version it was read at, the list and the primary display.
type MonitorRead = (std::time::Instant, u64, Vec<tauri::window::Monitor>, Option<tauri::window::Monitor>);

fn monitor_cache() -> &'static std::sync::Mutex<Option<MonitorRead>> {
    static M: std::sync::OnceLock<std::sync::Mutex<Option<MonitorRead>>> = std::sync::OnceLock::new();
    M.get_or_init(|| std::sync::Mutex::new(None))
}

/// Pure: may a read made `age` ago at display version `read_at` still be used?
pub(crate) fn monitor_read_fresh(age: std::time::Duration, read_at: u64, now_version: u64, heard: bool) -> bool {
    if heard {
        read_at == now_version && age < MONITORS_FOR_HEARD
    } else {
        age < MONITORS_FOR
    }
}

fn monitor_read(app: &tauri::AppHandle) -> tauri::Result<(Vec<tauri::window::Monitor>, Option<tauri::window::Monitor>)> {
    let version = crate::window_store::display_version();
    let heard = crate::window_store::display_events_live();
    if let Ok(c) = monitor_cache().lock() {
        if let Some((at, read_at, all, primary)) = c.as_ref() {
            if monitor_read_fresh(at.elapsed(), *read_at, version, heard) {
                return Ok((all.clone(), primary.clone()));
            }
        }
    }
    let all = app.available_monitors()?;
    let primary = app.primary_monitor()?;
    if let Ok(mut c) = monitor_cache().lock() {
        *c = Some((std::time::Instant::now(), version, all.clone(), primary.clone()));
    }
    Ok((all, primary))
}

/// `app.available_monitors()`, reused until the displays change (see [`monitor_read_fresh`]).
pub(crate) fn monitors(app: &tauri::AppHandle) -> tauri::Result<Vec<tauri::window::Monitor>> {
    monitor_read(app).map(|(all, _)| all)
}

/// `app.primary_monitor()`, reused until the displays change (see [`monitor_read_fresh`]).
pub(crate) fn primary_monitor(app: &tauri::AppHandle) -> tauri::Result<Option<tauri::window::Monitor>> {
    monitor_read(app).map(|(_, p)| p)
}

#[cfg(test)]
mod tests {
    use super::monitor_read_fresh;
    use std::time::Duration;

    #[test]
    fn a_heard_display_change_re_reads_the_list_at_once() {
        assert!(monitor_read_fresh(Duration::from_millis(1900), 4, 4, true));
        assert!(!monitor_read_fresh(Duration::from_millis(10), 4, 5, true));
        // Safety net: re-read now and then even when nothing was heard.
        assert!(!monitor_read_fresh(Duration::from_millis(2000), 4, 4, true));
    }

    #[test]
    fn without_the_listener_the_short_timer_stands() {
        assert!(monitor_read_fresh(Duration::from_millis(700), 0, 9, false));
        assert!(!monitor_read_fresh(Duration::from_millis(750), 0, 0, false));
    }
}
