//! When Lens's main thread stops answering, every Lens window gets out of the way
//! (docs/FAILSAFE.md §11, "When Lens freezes").
//!
//! Every Lens window belongs to the main thread, so a frozen main thread leaves the Dock, the
//! Top Bar, the caption buttons and the desktop widgets on screen, frozen, over other apps. The
//! guardian brings the taskbar back after 6 s but cannot move another process's windows: a show
//! or hide is a message to the frozen thread. This thread is not the main thread. It reads the
//! main-thread watch (`mainwatch`, a ping every half second) and, after [`CLOAK_AFTER`] (12 s in
//! the first 90 s, while start-up pages are built) without
//! an answer, cloaks every visible Lens top-level window (`DwmSetWindowAttribute(DWMWA_CLOAK)`,
//! a call to the compositor, not to the window, and allowed for this process's own windows).
//! When the main thread answers again the same windows are uncloaked. Nothing is sent to the
//! frozen thread.
//!
//! `LENS_TEST_FREEZE_UI_SECS=<n>` (tests only, read in any build but set by nobody else): 100 s
//! after start the main thread is held for n seconds, once.

use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

/// How long the main thread may go without answering before Lens's windows are cloaked. Was 3 s:
/// on CAMPTOP (2026-12-12 logs, 23 starts) most freezes were 2.5 to 5.6 s, nearly all while the
/// start-up pages were being built, and each one made the Dock, Top Bar and Settings vanish and
/// come back a second later, which reads as the Dock flashing and breaking. A short freeze now
/// leaves them where they are; a real hang still gets them out of the way.
pub(crate) const CLOAK_AFTER: Duration = Duration::from_secs(6);
/// The same, while Lens is starting (WebView2 builds its pages on the main thread then).
pub(crate) const CLOAK_AFTER_STARTING: Duration = Duration::from_secs(12);
/// How long "starting" lasts for the rule above.
pub(crate) const STARTING_FOR: Duration = Duration::from_secs(90);
const CHECK_EVERY: Duration = Duration::from_millis(250);
/// ... and while the main thread answers. A stall counts from 2 s (`mainwatch::STALL`) and is acted
/// on after [`CLOAK_AFTER`], so the slower look never makes the first one late.
const LOOK_EVERY: Duration = Duration::from_secs(1);
pub(crate) const TEST_FREEZE_ENV: &str = "LENS_TEST_FREEZE_UI_SECS";
// After the start-up window (STARTING_FOR), so the test sees the everyday rule.
const TEST_FREEZE_AFTER: Duration = Duration::from_secs(100);

static STARTED: AtomicBool = AtomicBool::new(false);
static CLOAKED: AtomicBool = AtomicBool::new(false);

/// What the sentinel does on one check.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Step {
    Nothing,
    Cloak,
    /// Still frozen: the windows that refused, or came up since, are asked again.
    CloakRest,
    Uncloak,
}

/// Pure: `stalled`: how long the main thread has not answered (None: it answers); `up`: how long
/// Lens has been running.
pub(crate) fn step(stalled: Option<Duration>, cloaked: bool, quitting: bool, up: Duration) -> Step {
    let after = if up < STARTING_FOR { CLOAK_AFTER_STARTING } else { CLOAK_AFTER };
    match (stalled, cloaked) {
        (Some(d), false) if d >= after && !quitting => Step::Cloak,
        (Some(_), true) if !quitting => Step::CloakRest,
        (None, true) => Step::Uncloak,
        _ => Step::Nothing,
    }
}

/// True while Lens's windows are cloaked because the main thread is frozen.
pub(crate) fn cloaked() -> bool {
    CLOAKED.load(Ordering::SeqCst)
}

/// Pure: the test freeze, if the variable asks for one (1..=600 s).
pub(crate) fn test_freeze_secs(value: Option<&str>) -> Option<u64> {
    value?.trim().parse::<u64>().ok().filter(|s| (1..=600).contains(s))
}

#[cfg(windows)]
mod win {
    #![allow(non_snake_case)]
    use std::ffi::c_void;
    type HWND = isize;
    type BOOL = i32;
    type EnumProc = unsafe extern "system" fn(HWND, isize) -> BOOL;

    #[link(name = "user32")]
    extern "system" {
        #[link_name = "EnumWindows"]
        fn cloak_EnumWindows(cb: EnumProc, lparam: isize) -> BOOL;
        #[link_name = "GetWindowThreadProcessId"]
        fn cloak_GetWindowThreadProcessId(hwnd: HWND, pid: *mut u32) -> u32;
        #[link_name = "IsWindowVisible"]
        fn cloak_IsWindowVisible(hwnd: HWND) -> BOOL;
        #[link_name = "IsWindow"]
        fn cloak_IsWindow(hwnd: HWND) -> BOOL;
    }
    #[link(name = "dwmapi")]
    extern "system" {
        #[link_name = "DwmSetWindowAttribute"]
        fn cloak_DwmSetWindowAttribute(hwnd: HWND, attr: u32, value: *const c_void, size: u32) -> i32;
    }
    const DWMWA_CLOAK: u32 = 13;

    struct Ctx {
        pid: u32,
        found: Vec<HWND>,
    }

    unsafe extern "system" fn cb(hwnd: HWND, lparam: isize) -> BOOL {
        crate::failsafe::guard::ffi_guard("hang_cloak.cb", 1, || {
            let ctx = &mut *(lparam as *mut Ctx);
            let mut pid = 0u32;
            cloak_GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == ctx.pid && cloak_IsWindowVisible(hwnd) != 0 {
                ctx.found.push(hwnd);
            }
            1
        })
    }

    /// Every visible top-level window of this process.
    pub(super) fn own_visible_windows() -> Vec<isize> {
        let mut ctx = Ctx { pid: std::process::id(), found: Vec::new() };
        unsafe {
            cloak_EnumWindows(cb, &mut ctx as *mut Ctx as isize);
        }
        ctx.found
    }

    /// Cloaks (true) or uncloaks a window. True when the compositor took it.
    pub(super) fn set_cloak(hwnd: isize, on: bool) -> bool {
        unsafe {
            if cloak_IsWindow(hwnd) == 0 {
                return false;
            }
            let v: BOOL = on as BOOL;
            cloak_DwmSetWindowAttribute(hwnd, DWMWA_CLOAK, &v as *const BOOL as *const c_void, 4) >= 0
        }
    }
}

/// Cloaks (true) or uncloaks one of Lens's own top-level windows through the compositor: no
/// message goes to the window, so this is safe from any thread, in any handler. True when the
/// compositor took it. Used here and by the renderer watchdog (app/renderer.rs).
#[cfg(windows)]
pub(crate) fn set_cloak(hwnd: isize, on: bool) -> bool {
    win::set_cloak(hwnd, on)
}

#[cfg(not(windows))]
pub(crate) fn set_cloak(_hwnd: isize, _on: bool) -> bool {
    false
}

/// Starts the sentinel once (after the main-thread watch).
pub(crate) fn start(app: &tauri::AppHandle) {
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    #[cfg(windows)]
    {
        let _ = std::thread::Builder::new().name("lens-hang-cloak".into()).spawn(|| {
            let born = std::time::Instant::now();
            let mut cloaked_windows: Vec<isize> = Vec::new();
            loop {
                let calm = !cloaked() && crate::app::mainwatch::stalled_for().is_none();
                std::thread::sleep(if calm { LOOK_EVERY } else { CHECK_EVERY });
                crate::perf_counters::bump(crate::perf_counters::Counter::SafetyChecks);
                let quitting = crate::commands::power::quitting();
                match step(crate::app::mainwatch::stalled_for(), cloaked(), quitting, born.elapsed()) {
                    Step::Cloak => {
                        cloaked_windows = win::own_visible_windows().into_iter().filter(|h| win::set_cloak(*h, true)).collect();
                        CLOAKED.store(true, Ordering::SeqCst);
                        eprintln!(
                            "[Lens UI] The main thread is frozen; {} Lens window(s) stepped out of the way until it answers.",
                            cloaked_windows.len()
                        );
                    }
                    Step::CloakRest => {
                        let left: Vec<isize> = win::own_visible_windows()
                            .into_iter()
                            .filter(|h| !cloaked_windows.contains(h) && win::set_cloak(*h, true))
                            .collect();
                        if !left.is_empty() {
                            eprintln!("[Lens UI] {} more Lens window(s) stepped out of the way.", left.len());
                            cloaked_windows.extend(left);
                        }
                    }
                    Step::Uncloak => {
                        for h in cloaked_windows.drain(..) {
                            // A window whose page is down stays out of the way until the page is
                            // back (app/renderer.rs): the main thread answering doesn't bring it back.
                            if !crate::app::renderer::is_down_window(h) {
                                win::set_cloak(h, false);
                            }
                        }
                        CLOAKED.store(false, Ordering::SeqCst);
                        eprintln!("[Lens UI] The main thread answers again; Lens's windows are back.");
                    }
                    Step::Nothing => {}
                }
            }
        });
    }
    if let Some(secs) = test_freeze_secs(std::env::var(TEST_FREEZE_ENV).ok().as_deref()) {
        let app = app.clone();
        let _ = std::thread::Builder::new().name("lens-test-freeze".into()).spawn(move || {
            std::thread::sleep(TEST_FREEZE_AFTER);
            eprintln!("[Lens UI] {TEST_FREEZE_ENV}: holding the main thread for {secs} s (test).");
            let _ = app.run_on_main_thread(move || std::thread::sleep(Duration::from_secs(secs)));
        });
    }
    #[cfg(not(windows))]
    let _ = app;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn windows_step_aside_after_a_real_hang_and_come_back() {
        let up = Duration::from_secs(600);
        assert_eq!(step(None, false, false, up), Step::Nothing);
        assert_eq!(step(Some(Duration::from_millis(5999)), false, false, up), Step::Nothing);
        assert_eq!(step(Some(CLOAK_AFTER), false, false, up), Step::Cloak);
        assert_eq!(step(Some(Duration::from_secs(9)), true, false, up), Step::CloakRest, "one that refused is asked again");
        assert_eq!(step(Some(Duration::from_secs(9)), true, true, up), Step::Nothing);
        assert_eq!(step(None, true, false, up), Step::Uncloak);
        assert_eq!(step(Some(Duration::from_secs(9)), false, true, up), Step::Nothing, "Quit hides them itself");
    }

    #[test]
    fn the_short_freezes_seen_on_camptop_leave_the_dock_alone() {
        // CAMPTOP, 2026-12-12: freezes of 2.5 to 5.6 s, mostly while start-up pages were built.
        for ms in [2500, 3400, 4800, 5600] {
            assert_eq!(step(Some(Duration::from_millis(ms)), false, false, Duration::from_secs(600)), Step::Nothing, "{ms} ms");
            assert_eq!(step(Some(Duration::from_millis(ms)), false, false, Duration::from_secs(10)), Step::Nothing, "{ms} ms while starting");
        }
        assert_eq!(step(Some(Duration::from_secs(8)), false, false, Duration::from_secs(10)), Step::Nothing, "still starting");
        assert_eq!(step(Some(CLOAK_AFTER_STARTING), false, false, Duration::from_secs(10)), Step::Cloak, "a real hang at start");
    }

    #[test]
    fn the_test_freeze_is_only_on_when_asked() {
        assert_eq!(test_freeze_secs(None), None);
        assert_eq!(test_freeze_secs(Some("40")), Some(40));
        assert_eq!(test_freeze_secs(Some("0")), None);
        assert_eq!(test_freeze_secs(Some("lots")), None);
        assert_eq!(test_freeze_secs(Some("9999")), None);
    }

    #[test]
    fn it_starts_with_the_main_thread_watch() {
        let setup = include_str!("setup.rs");
        let watch = setup.find("crate::app::mainwatch::start(&handle);").unwrap();
        assert!(setup[watch..].contains("crate::app::hang_cloak::start(&handle);"));
    }
}
