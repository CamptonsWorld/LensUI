//! One guard that keeps Windows from drawing a frame on a frameless Lens window.
//!
//! The glitch: an empty Windows 7-style frame (or a title bar strip, or a coloured outline)
//! around the Dock, the Top Bar or another Lens window. It was fixed five times for one window
//! at a time (Dec 5 to Dec 7: re-measure after moves, re-measure on a timer, take the caption
//! bits off the extra Docks on a tick, a caption subclass on four windows). Every other Lens
//! window stayed open to it, and each fix raced the window library instead of stopping it.
//!
//! Why it happens. The window library (tao) keeps `WS_CAPTION` on frameless windows and makes
//! them frameless only by answering `WM_NCCALCSIZE` with "no frame". Windows still draws a frame
//! on its own whenever:
//!
//! 1. `WM_NCCALCSIZE` is answered by `DefWindowProc` instead (while the window is being built,
//!    before tao's data is attached, or in a rescale between two displays). The window then gets
//!    a classic caption and border as its non-client area. Lens windows are see-through, so DWM
//!    does not draw that frame and Windows paints the old Windows 7-style one into it.
//! 2. `WM_NCACTIVATE`, `WM_SETTEXT` and `WM_SETICON` reach `DefWindowProc`, which paints the
//!    caption straight onto the window even when it has no non-client area (the light-blue
//!    "Lens Dock" strip of 2026-12-07).
//! 3. The theme engine sends the undocumented `WM_NCUAHDRAWCAPTION` / `WM_NCUAHDRAWFRAME`,
//!    which paint the classic caption and frame (Chromium swallows them for the same reason).
//! 4. Windows 11 draws its 1 px window border (in the accent colour when "Show accent colour on
//!    title bars and window borders" is on) around the window.
//!
//! The fix, in one place for every Lens window: [`plugin`] puts a subclass on each window the
//! moment it is created, whoever builds it. The subclass sits in front of tao, so it sees every
//! one of those messages first:
//!
//! - `WM_NCCALCSIZE`: tao's answer is kept only when it is "no frame", or tao's own thin shadow
//!   border while DWM draws it ([`keeps_border`]); anything else (a caption, a classic border, a
//!   border nobody paints) becomes no frame. Maximised and minimised windows are left to tao. No
//!   race: Windows asks on every resize, and again when DWM starts or stops drawing the border.
//! - With no border: `WM_NCPAINT`, `WM_NCUAHDRAWCAPTION`, `WM_NCUAHDRAWFRAME` draw nothing, and
//!   `WM_NCACTIVATE` activates without a caption repaint (lParam -1). A border DWM draws is left to
//!   Windows, as Chromium does.
//! - `WM_SETTEXT`, `WM_SETICON`: the title and icon change without painting a caption.
//! - Windows 11's border colour is set to none.
//! - Desktop surfaces (no resize, no shadow: Dock, Top Bar, flyouts) also lose the caption bits
//!   for good: `WM_STYLECHANGING` takes them out of every style change, so tao can't put them
//!   back when it re-applies its flags. Windows that resize or have a shadow keep their bits,
//!   because Aero Snap, the taskbar's minimise and the drop shadow need them.
//!
//! Windows with a real Windows title bar (Lens Browser with "Windows title bar") are left alone;
//! Lens Browser switches through [`set_framed`] so the guard knows.
//!
//! The guard that keeps it from coming back is in the tests below: no code may change a window's
//! decorations except through [`set_framed`], no window in `tauri.conf.json` may be decorated, the
//! plugin must stay registered, and the old per-window patches must not return.

use tauri::Runtime;

/// How the guard treats a window. Stored as the subclass's reference data, so the window
/// procedure reads it without a lock.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    /// Has a real Windows title bar: the guard passes everything through.
    Framed = 1,
    /// Frameless and resizable or with a shadow: never a frame, style bits kept.
    Frameless = 2,
    /// Frameless desktop surface: never a frame, and no caption bits either.
    Surface = 3,
}

impl Kind {
    fn from_data(data: usize) -> Kind {
        match data {
            1 => Kind::Framed,
            3 => Kind::Surface,
            _ => Kind::Frameless,
        }
    }
}

/// Windows whose shadow Lens switches on at run time (Lens Home's panel). They keep the caption
/// bits, because the drop shadow needs them.
const RUNTIME_SHADOW: &[&str] = &["dashboard"];

/// The guard's kind for a window, from what it was built with. `shadow` is the configured drop
/// shadow; a window not in `tauri.conf.json` is assumed to have one (Tauri's default), so it is
/// never treated as a surface by mistake.
pub(crate) fn kind_for(label: &str, decorated: bool, resizable: bool, shadow: bool) -> Kind {
    if decorated {
        Kind::Framed
    } else if !resizable && !shadow && !RUNTIME_SHADOW.contains(&label) {
        Kind::Surface
    } else {
        Kind::Frameless
    }
}

/// Caption, window menu, minimise / maximise boxes and the sizing frame: the bits that let
/// Windows draw a classic frame.
pub(crate) const FRAME_BITS: u32 = 0x00C0_0000 | 0x0008_0000 | 0x0002_0000 | 0x0001_0000 | 0x0004_0000;
const WS_POPUP: u32 = 0x8000_0000;

/// The style a window of `kind` may have: a surface is a plain popup, others are left as asked.
pub(crate) fn allowed_style(kind: Kind, style: u32) -> u32 {
    match kind {
        Kind::Surface if style & FRAME_BITS != 0 => (style & !FRAME_BITS) | WS_POPUP,
        _ => style,
    }
}

/// Whether the non-client insets tao asked for (left, top, right, bottom, in px) are fine to keep
/// on a frameless window: none, or tao's own thin shadow border (sides and bottom up to the resize
/// border, top up to one scaled pixel). A caption or a classic border is bigger than that.
pub(crate) fn keeps_insets(insets: [i32; 4], resize_border: i32, top_max: i32) -> bool {
    let [l, t, r, b] = insets;
    l >= 0 && t >= 0 && r >= 0 && b >= 0 && l <= resize_border && r <= resize_border && b <= resize_border && t <= top_max
}

/// Whether a frameless window keeps the border tao asked for. Only while Windows draws it (DWM
/// non-client rendering on): then it is the invisible area that carries the shadow. With DWM's
/// rendering off nobody paints it, and Lens Browser showed it as an 8 px white frame all round
/// (Campton, 2026-12-09: insets 8/1/8/8, DWMWA_NCRENDERING_ENABLED 0). Then the window has none.
pub(crate) fn keeps_border(insets: [i32; 4], resize_border: i32, top_max: i32, dwm_draws_it: bool) -> bool {
    insets == [0, 0, 0, 0] || (dwm_draws_it && keeps_insets(insets, resize_border, top_max))
}

/// The guard on every Lens window, including windows built later (extra Docks, Lens Browser,
/// snips, lyrics). Registered once in `lib.rs`.
pub(crate) fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::<R>::new("lens-frame-guard").on_window_ready(|window| guard(&window)).build()
}

/// Puts the guard on `window` (idempotent; a second call only updates its kind).
pub(crate) fn guard<R: Runtime>(window: &tauri::Window<R>) {
    let label = window.label().to_string();
    let decorated = window.is_decorated().unwrap_or(false);
    let resizable = window.is_resizable().unwrap_or(true);
    let shadow = configured_shadow(window, &label);
    apply(window, kind_for(&label, decorated, resizable, shadow));
}

/// Switches `window` between a real Windows title bar (`framed`) and none, and tells the guard.
/// The only place in Lens that changes a window's decorations (see the tests).
pub(crate) fn set_framed<R: Runtime>(window: &tauri::Window<R>, framed: bool) {
    let label = window.label().to_string();
    let resizable = window.is_resizable().unwrap_or(true);
    let shadow = configured_shadow(window, &label);
    if framed {
        // Pass-through first, so Windows' own frame is measured by tao as usual.
        apply(window, Kind::Framed);
        let _ = window.set_decorations(true);
    } else {
        let _ = window.set_decorations(false);
        apply(window, kind_for(&label, false, resizable, shadow));
    }
}

/// The drop shadow `label` is configured with: extra Docks use the Dock's entry, and a window not
/// in `tauri.conf.json` counts as having one.
fn configured_shadow<R: Runtime>(window: &tauri::Window<R>, label: &str) -> bool {
    use tauri::Manager;
    let base = if crate::app::extra_docks::is_extra(label) { "dock" } else { label };
    window.app_handle().config().app.windows.iter().find(|w| w.label == base).map(|w| w.shadow).unwrap_or(true)
}

#[cfg(windows)]
fn apply<R: Runtime>(window: &tauri::Window<R>, kind: Kind) {
    let Ok(raw) = window.hwnd() else { return };
    let h = raw.0 as isize;
    // A subclass has to be set on the thread that owns the window.
    let _ = window.run_on_main_thread(move || {
        crate::failsafe::guard::ffi_guard("frame-guard.install", (), || unsafe { imp::install(h, kind) });
    });
}

#[cfg(not(windows))]
fn apply<R: Runtime>(_window: &tauri::Window<R>, _kind: Kind) {}

#[cfg(windows)]
mod imp {
    use super::{allowed_style, keeps_border, Kind};
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_NCRENDERING_ENABLED};
    use windows::Win32::Graphics::Gdi::{RedrawWindow, HRGN, RDW_ALLCHILDREN, RDW_ERASE, RDW_FRAME, RDW_INVALIDATE};
    use windows::Win32::UI::HiDpi::{GetDpiForWindow, GetSystemMetricsForDpi};
    use windows::Win32::UI::WindowsAndMessaging::{
        DefWindowProcW, GetClientRect, GetWindowLongPtrW, GetWindowRect, IsIconic, IsZoomed, SetWindowLongPtrW, SetWindowPos, GWL_STYLE,
        NCCALCSIZE_PARAMS, SM_CXPADDEDBORDER, SM_CXSIZEFRAME, STYLESTRUCT, SWP_FRAMECHANGED, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE,
        SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCDESTROY,
        WM_NCPAINT, WM_SETICON, WM_SETTEXT, WM_STYLECHANGING, WM_DWMCOMPOSITIONCHANGED, WM_THEMECHANGED,
    };

    /// Undocumented theme messages that paint the classic caption and frame.
    const WM_NCUAHDRAWCAPTION: u32 = 0x00AE;
    const WM_NCUAHDRAWFRAME: u32 = 0x00AF;
    const WS_CAPTION: u32 = 0x00C0_0000;
    /// Sent when DWM starts or stops drawing a window's non-client area.
    const WM_DWMNCRENDERINGCHANGED: u32 = 0x031F;
    const WS_VISIBLE: u32 = 0x1000_0000;
    /// Windows 11: draw no window border.
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;
    /// Windows 11: draw the default border again.
    const DWMWA_COLOR_DEFAULT: u32 = 0xFFFF_FFFF;

    type SubclassProc = unsafe extern "system" fn(HWND, u32, WPARAM, LPARAM, usize, usize) -> LRESULT;
    type SetFn = unsafe extern "system" fn(HWND, Option<SubclassProc>, usize, usize) -> i32;
    type RemoveFn = unsafe extern "system" fn(HWND, Option<SubclassProc>, usize) -> i32;
    type DefFn = unsafe extern "system" fn(HWND, u32, WPARAM, LPARAM) -> LRESULT;
    type RawFn = unsafe extern "system" fn() -> isize;

    /// Its own id, beside the page-suspend subclass (app/suspend.rs) on the same window.
    const ID: usize = 0x4C46_5247; // "LFRG"

    /// comctl32's subclass functions, looked up at run time as app/suspend.rs does.
    fn fns() -> Option<&'static (SetFn, RemoveFn, DefFn)> {
        static F: std::sync::OnceLock<Option<(SetFn, RemoveFn, DefFn)>> = std::sync::OnceLock::new();
        F.get_or_init(|| unsafe {
            use windows::core::{s, w};
            use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
            let lib = LoadLibraryW(w!("comctl32.dll")).ok()?;
            let set = GetProcAddress(lib, s!("SetWindowSubclass"))?;
            let remove = GetProcAddress(lib, s!("RemoveWindowSubclass"))?;
            let def = GetProcAddress(lib, s!("DefSubclassProc"))?;
            Some((
                std::mem::transmute::<RawFn, SetFn>(set),
                std::mem::transmute::<RawFn, RemoveFn>(remove),
                std::mem::transmute::<RawFn, DefFn>(def),
            ))
        })
        .as_ref()
    }

    /// The next window procedure (tao's).
    unsafe fn next(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
        match fns() {
            Some((_, _, d)) => d(h, m, w, l),
            None => DefWindowProcW(h, m, w, l),
        }
    }

    unsafe extern "system" fn proc(h: HWND, m: u32, w: WPARAM, l: LPARAM, _id: usize, data: usize) -> LRESULT {
        crate::failsafe::guard::ffi_guard_else("frame-guard", || unsafe { next(h, m, w, l) }, || unsafe {
            guarded(h, m, w, l, Kind::from_data(data))
        })
    }

    unsafe fn guarded(h: HWND, m: u32, w: WPARAM, l: LPARAM, kind: Kind) -> LRESULT {
        if m == WM_NCDESTROY {
            if let Some((_, remove, _)) = fns() {
                remove(h, Some(proc), ID);
            }
            return next(h, m, w, l);
        }
        if kind == Kind::Framed {
            return next(h, m, w, l);
        }
        match m {
            WM_NCCALCSIZE => calc_size(h, w, l),
            // With a border Windows draws (the shadow area), Windows paints it as usual; with none,
            // nothing is drawn, so no caption can be painted over the window's content.
            WM_NCPAINT | WM_NCUAHDRAWCAPTION | WM_NCUAHDRAWFRAME if !has_border(h) => LRESULT(0),
            WM_NCACTIVATE if !has_border(h) => next(h, m, w, LPARAM(-1)),
            WM_DWMNCRENDERINGCHANGED => {
                // Windows started or stopped drawing the border: measure it again (posted).
                let r = next(h, m, w, l);
                reframe(h);
                r
            }
            WM_SETTEXT | WM_SETICON => without_redraw(h, || next(h, m, w, l)),
            WM_STYLECHANGING if w.0 as i32 == GWL_STYLE.0 && l.0 != 0 => {
                let st = &mut *(l.0 as *mut STYLESTRUCT);
                st.styleNew = allowed_style(kind, st.styleNew);
                next(h, m, w, l)
            }
            WM_THEMECHANGED | WM_DWMCOMPOSITIONCHANGED => {
                let r = next(h, m, w, l);
                border(h, DWMWA_COLOR_NONE);
                r
            }
            _ => next(h, m, w, l),
        }
    }

    /// tao answers first; its answer stays only when it is no frame or its thin shadow border.
    unsafe fn calc_size(h: HWND, w: WPARAM, l: LPARAM) -> LRESULT {
        if l.0 == 0 || IsZoomed(h).as_bool() || IsIconic(h).as_bool() {
            return next(h, WM_NCCALCSIZE, w, l);
        }
        let rect: *mut RECT = if w.0 != 0 { &mut (*(l.0 as *mut NCCALCSIZE_PARAMS)).rgrc[0] } else { l.0 as *mut RECT };
        let proposed = *rect;
        let r = next(h, WM_NCCALCSIZE, w, l);
        let got = *rect;
        let insets = [got.left - proposed.left, got.top - proposed.top, proposed.right - got.right, proposed.bottom - got.bottom];
        let dpi = GetDpiForWindow(h).max(96);
        let border = GetSystemMetricsForDpi(SM_CXSIZEFRAME, dpi) + GetSystemMetricsForDpi(SM_CXPADDEDBORDER, dpi);
        let top_max = ((dpi as f32 / 96.0).round() as i32).max(1);
        if keeps_border(insets, border, top_max, dwm_draws_border(h)) {
            return r;
        }
        // A caption or a classic border: the client area is the whole window.
        *rect = proposed;
        LRESULT(0)
    }

    /// Whether the window has a non-client area right now.
    unsafe fn has_border(h: HWND) -> bool {
        let (mut wr, mut cr) = (RECT::default(), RECT::default());
        if GetWindowRect(h, &mut wr).is_err() || GetClientRect(h, &mut cr).is_err() {
            return false;
        }
        wr.right - wr.left != cr.right - cr.left || wr.bottom - wr.top != cr.bottom - cr.top
    }

    /// Whether DWM draws the window's non-client area.
    unsafe fn dwm_draws_border(h: HWND) -> bool {
        let mut on = BOOL(0);
        DwmGetWindowAttribute(h, DWMWA_NCRENDERING_ENABLED, &mut on as *mut BOOL as *mut _, std::mem::size_of::<BOOL>() as u32).is_ok()
            && on.as_bool()
    }

    /// Asks Windows to measure the frame again, posted so nothing waits on it.
    unsafe fn reframe(h: HWND) {
        let _ = SetWindowPos(
            h,
            HWND::default(),
            0,
            0,
            0,
            0,
            SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS,
        );
    }

    /// Runs `f` with the window marked hidden for a moment, so `DefWindowProc` can't paint a
    /// caption while it stores a new title or icon (what Chromium does). Nothing is shown,
    /// hidden or repainted on screen.
    unsafe fn without_redraw(h: HWND, f: impl FnOnce() -> LRESULT) -> LRESULT {
        let style = GetWindowLongPtrW(h, GWL_STYLE) as u32;
        if style & WS_VISIBLE == 0 || style & WS_CAPTION == 0 {
            return f();
        }
        SetWindowLongPtrW(h, GWL_STYLE, (style & !WS_VISIBLE) as i32 as isize);
        let r = f();
        let now = GetWindowLongPtrW(h, GWL_STYLE) as u32;
        SetWindowLongPtrW(h, GWL_STYLE, (now | WS_VISIBLE) as i32 as isize);
        r
    }

    /// Windows 11's window border colour (fails quietly on Windows 10, which draws none).
    unsafe fn border(h: HWND, color: u32) {
        let _ = DwmSetWindowAttribute(h, DWMWA_BORDER_COLOR, &color as *const u32 as *const _, std::mem::size_of::<u32>() as u32);
    }

    pub(super) unsafe fn install(h: isize, kind: Kind) {
        let hwnd = HWND(h as _);
        let Some((set, _, _)) = fns() else { return };
        // Setting it again with the same id only updates the kind.
        if set(hwnd, Some(proc), ID, kind as usize) == 0 {
            return;
        }
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
        let want = allowed_style(kind, style);
        if want != style {
            SetWindowLongPtrW(hwnd, GWL_STYLE, want as i32 as isize);
        }
        border(hwnd, if kind == Kind::Framed { DWMWA_COLOR_DEFAULT } else { DWMWA_COLOR_NONE });
        // Measure the frame again through the guard, then clear anything Windows already drew.
        let _ = SetWindowPos(
            hwnd,
            HWND::default(),
            0,
            0,
            0,
            0,
            SWP_FRAMECHANGED | SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER,
        );
        let _ = RedrawWindow(hwnd, None, HRGN::default(), RDW_INVALIDATE | RDW_ERASE | RDW_FRAME | RDW_ALLCHILDREN);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn surfaces_are_the_frameless_windows_without_resize_or_shadow() {
        assert_eq!(kind_for("dock", false, false, false), Kind::Surface);
        assert_eq!(kind_for("dock-2", false, false, false), Kind::Surface);
        assert_eq!(kind_for("settings", false, true, false), Kind::Frameless);
        assert_eq!(kind_for("snip", false, false, true), Kind::Frameless);
        assert_eq!(kind_for("dashboard", false, false, false), Kind::Frameless, "Home switches its shadow on");
        assert_eq!(kind_for("lens-browser", true, true, true), Kind::Framed);
    }

    #[test]
    fn a_surface_loses_its_caption_bits_and_others_keep_theirs() {
        // The third Dock on the 175 % display (2026-12-07): caption, window menu, min/max boxes.
        let seen = 0x14CB_0000;
        let next = allowed_style(Kind::Surface, seen);
        assert_eq!(next & FRAME_BITS, 0);
        assert_eq!(next & 0x1000_0000, 0x1000_0000, "still visible");
        assert_eq!(next & 0x8000_0000, 0x8000_0000, "a plain popup");
        assert_eq!(allowed_style(Kind::Surface, next), next, "nothing to do the second time");
        assert_eq!(allowed_style(Kind::Frameless, seen), seen, "snap and the shadow need the bits");
        assert_eq!(allowed_style(Kind::Framed, seen), seen);
    }

    #[test]
    fn only_no_frame_or_the_thin_shadow_border_is_kept() {
        // 100 %: resize border 8 px, top 1 px.
        assert!(keeps_insets([0, 0, 0, 0], 8, 1), "no frame");
        assert!(keeps_insets([8, 1, 8, 8], 8, 1), "tao's shadow border on Windows 11");
        assert!(keeps_insets([8, 0, 8, 8], 8, 1), "tao's shadow border on Windows 10");
        assert!(!keeps_insets([8, 31, 8, 8], 8, 1), "a classic caption");
        assert!(!keeps_insets([3, 26, 3, 3], 8, 1), "a dialog frame");
        // 175 %: resize border 14 px, top 2 px; the empty Windows 7 frame on Campton's left screen.
        assert!(keeps_insets([14, 2, 14, 14], 14, 2));
        assert!(!keeps_insets([14, 54, 14, 14], 14, 2));
        assert!(!keeps_insets([20, 0, 20, 20], 14, 2), "wider than any resize border");
        assert!(!keeps_insets([-1, 0, 0, 0], 8, 1));
    }

    #[test]
    fn a_border_windows_does_not_draw_is_dropped() {
        // Lens Browser, 2026-12-09: 8/1/8/8 with DWM's rendering off showed as a white frame.
        assert!(!keeps_border([8, 1, 8, 8], 8, 1, false));
        assert!(keeps_border([8, 1, 8, 8], 8, 1, true), "Now Playing: DWM draws it, the shadow stays");
        assert!(keeps_border([0, 0, 0, 0], 8, 1, false), "no border is always fine");
        assert!(!keeps_border([8, 31, 8, 8], 8, 1, true), "a caption never stays");
    }

    // The guard that keeps the frame from coming back.

    fn rust_sources() -> Vec<(String, String)> {
        fn walk(dir: &std::path::Path, out: &mut Vec<(String, String)>) {
            for e in std::fs::read_dir(dir).expect("src-tauri/src is readable").flatten() {
                let p = e.path();
                if p.is_dir() {
                    walk(&p, out);
                } else if p.extension().map(|x| x == "rs").unwrap_or(false) {
                    let rel = p.strip_prefix(env!("CARGO_MANIFEST_DIR")).unwrap_or(&p).to_string_lossy().replace('\\', "/");
                    out.push((rel, std::fs::read_to_string(&p).unwrap_or_default()));
                }
            }
        }
        let mut out = Vec::new();
        walk(&std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut out);
        out
    }

    #[test]
    fn every_window_gets_the_guard() {
        let lib = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src/lib.rs")).unwrap();
        assert!(lib.contains("app::frame_guard::plugin()"), "lib.rs must register the frame guard plugin");
    }

    #[test]
    fn decorations_change_only_through_the_guard() {
        let me = "src/app/frame_guard.rs";
        let bad: Vec<String> = rust_sources()
            .into_iter()
            .filter(|(path, _)| path != me)
            .flat_map(|(path, text)| {
                text.lines()
                    .enumerate()
                    .filter(|(_, l)| !l.trim_start().starts_with("//"))
                    .filter(|(_, l)| l.contains("set_decorations(") || l.contains(".decorations(true)"))
                    .map(|(i, l)| format!("{path}:{}: {}", i + 1, l.trim()))
                    .collect::<Vec<_>>()
            })
            .collect();
        assert!(bad.is_empty(), "use app::frame_guard::set_framed so the frame guard knows:\n{}", bad.join("\n"));
    }

    #[test]
    fn no_configured_window_has_a_windows_frame() {
        let conf = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tauri.conf.json")).unwrap();
        let v: serde_json::Value = serde_json::from_str(&conf).unwrap();
        for w in v["app"]["windows"].as_array().unwrap() {
            assert_eq!(w.get("decorations").and_then(|d| d.as_bool()), Some(false), "{} must say \"decorations\": false", w["label"]);
        }
    }

    #[test]
    fn the_desktop_tab_is_a_surface_with_no_frame() {
        // The Desktop tab is dragged across screens and resized into its drawer all day: each of
        // those is a WM_NCCALCSIZE where the old Windows 7 frame showed round its rounded corner
        // (12-08 screenshot). As a surface it never gets caption bits or a border back.
        let conf = std::fs::read_to_string(std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("tauri.conf.json")).unwrap();
        let v: serde_json::Value = serde_json::from_str(&conf).unwrap();
        let w = v["app"]["windows"].as_array().unwrap().iter().find(|w| w["label"] == "desktopfolder").expect("desktopfolder window");
        let flag = |k: &str, d: bool| w.get(k).and_then(|x| x.as_bool()).unwrap_or(d);
        assert_eq!(kind_for("desktopfolder", flag("decorations", true), flag("resizable", true), flag("shadow", true)), Kind::Surface);
    }

    #[test]
    fn the_old_one_window_patches_stay_gone() {
        // Each one raced the window library for one window; the guard covers all of them.
        for (path, text) in rust_sources() {
            if path.ends_with("frame_guard.rs") {
                continue;
            }
            for old in ["fn drop_frame", "fn guard_caption", "fn keep_frameless", "fn recheck_frame_soon", "FRAME_RECHECK_MS"] {
                assert!(!text.contains(old), "{path} brings back `{old}`; put frame handling in app/frame_guard.rs");
            }
        }
    }
}
