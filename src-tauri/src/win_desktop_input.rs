//! Desktop input for wallpaper scenes that react to the pointer: a world in Backdrop Lab, and the
//! older Playground scenes.
//!
//! The wallpaper windows live behind the desktop icons (re-parented into WorkerW), so they never
//! receive mouse input of their own. While a scene that reacts is showing, one thread looks where
//! the pointer is and which buttons are down, and tells the wallpaper of that screen what happens
//! over the bare desktop, as `lens://desktop-input` events.
//!
//! Safety rules, in order of importance:
//! 1. No hook. Lens only looks (`GetCursorPos`, `GetAsyncKeyState`), so nothing here can slow the
//!    pointer down or keep a click from an app, whatever state this thread is in.
//! 2. Only the desktop: an event is sent only while the window under the pointer is the desktop
//!    (`Progman` / `WorkerW` / `SHELLDLL_DefView` / `SysListView32`, or a Lens wallpaper inside
//!    WorkerW). A press counts only when it began there with no desktop icon under the pointer, so
//!    icons keep working exactly as before.
//! 3. Cheap: Lens looks as often as the scene draws while the pointer moves over the desktop, 16
//!    times a second while it rests there and 8 times a second elsewhere. It doesn't look at all
//!    while a game, a fullscreen video or a presentation is in front, or once nothing on show
//!    reacts (`start` / `stop`).
//!
//! Each screen has its own wallpaper window. Places are 0..1 of that screen, so the page needs no
//! DPI or window-position maths.

use serde::Serialize;

/// One forwarded event. Mirrors `DesktopInputEvent` in src/playground/types.ts.
#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopInput {
    /// "move" | "down" | "up" | "leave"
    pub kind: &'static str,
    /// 0..1 across the wallpaper's own screen.
    pub x: f32,
    pub y: f32,
    /// 0 = left, 1 = middle, 2 = right (DOM numbering). -1 for move/leave.
    pub button: i8,
    /// Bitmask of held buttons: 1 = left, 2 = right, 4 = middle (DOM numbering).
    pub buttons: u8,
    pub alt: bool,
    pub ctrl: bool,
    pub shift: bool,
}

/// One screen with a wallpaper that reacts, in physical px.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Screen {
    /// Its wallpaper window: "wallpaper", or "wallpaper-<key>" for another screen.
    pub label: String,
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

/// What to tell which screen, worked out from one look at the pointer to the next. No Win32 here,
/// so it is unit-tested on any platform (`cargo test`).
pub mod logic {
    use super::{DesktopInput, Screen};

    /// Window classes that make up the desktop.
    pub const DESKTOP_CLASSES: [&str; 4] =
        ["Progman", "WorkerW", "SHELLDLL_DefView", "SysListView32"];

    /// Is the window under the cursor part of the desktop?
    /// `hit_class`: class of the deepest window under the cursor; `root_class`: class of its
    /// top-level ancestor; `hit_is_ours`: the hit window belongs to the Lens process (our
    /// wallpaper inside WorkerW).
    pub fn is_desktop_target(hit_class: &str, root_class: &str, hit_is_ours: bool) -> bool {
        let root_ok = root_class == "Progman" || root_class == "WorkerW";
        if !root_ok {
            return false;
        }
        hit_is_ours || DESKTOP_CLASSES.contains(&hit_class)
    }

    /// Button bits in DOM numbering: 0 = left -> 1, 1 = middle -> 4, 2 = right -> 2.
    pub fn button_bit(button: u8) -> u8 {
        match button {
            0 => 1,
            1 => 4,
            2 => 2,
            _ => 0,
        }
    }

    /// How long Lens waits before it looks again: while the pointer rests over the desktop, and
    /// while it is anywhere else. A press lasts about 0.1 s, so a look every 60 ms sees it.
    const RESTING_MS: u64 = 60;
    const ELSEWHERE_MS: u64 = 125;
    /// The pointer rests when it hasn't moved for this long.
    const RESTS_AFTER_MS: u64 = 1500;

    /// What one look at the pointer found.
    #[derive(Debug, Clone, Copy, Default, PartialEq)]
    pub struct Look {
        pub at_ms: u64,
        /// Where the pointer is, in physical px.
        pub x: i32,
        pub y: i32,
        /// The window under it is the desktop.
        pub on_desktop: bool,
        /// Buttons down now, and buttons that went down and up again since the last look (bits as
        /// in [`button_bit`]).
        pub down: u8,
        pub tapped: u8,
        pub alt: bool,
        pub ctrl: bool,
        pub shift: bool,
    }

    /// Follows the pointer from one look to the next. Every press it reports gets its release (no
    /// "stuck" paint brush), even when the button comes up over another window or screen.
    #[derive(Debug, Default, Clone)]
    pub struct Follower {
        /// The screen whose scene has the pointer, and the last place that scene was told.
        on: Option<(usize, f32, f32)>,
        /// Buttons whose press that scene was told about.
        pressed: u8,
        /// From the look before this one: the pointer was over the bare desktop, and what was down.
        was_on_desktop: bool,
        was_down: u8,
        moved_ms: u64,
    }

    impl Follower {
        /// What to tell which of `screens` after this look. `over_icon` (a desktop icon is under
        /// the pointer) is asked only when a press would count.
        pub fn step(
            &mut self,
            look: &Look,
            screens: &[Screen],
            over_icon: impl FnOnce() -> bool,
        ) -> Vec<(usize, DesktopInput)> {
            let mut told = Vec::new();
            let under = screens
                .iter()
                .position(|s| look.on_desktop && place(s, look.x, look.y).is_some());
            // A drag stays with the screen it began on until the button comes up.
            let screen = if self.pressed != 0 { self.on.map(|(i, ..)| i) } else { under };
            if self.on.is_some_and(|(i, ..)| screen != Some(i)) {
                told.extend(self.leave());
            }
            if let Some((i, s)) = screen.and_then(|i| Some((i, screens.get(i)?))) {
                let (x, y) = nearest_place(s, look.x, look.y);
                let event = |kind, button, buttons| DesktopInput {
                    kind,
                    x,
                    y,
                    button,
                    buttons,
                    alt: look.alt,
                    ctrl: look.ctrl,
                    shift: look.shift,
                };
                if self.on != Some((i, x, y)) {
                    self.on = Some((i, x, y));
                    self.moved_ms = look.at_ms;
                    told.push((i, event("move", -1, self.pressed)));
                }
                // A press counts when the pointer was already over the desktop: a button that is
                // down as it arrives belongs to a window, or to one that has just closed.
                let began = (look.down | look.tapped) & !self.was_down;
                if began != 0 && self.was_on_desktop && under == Some(i) && !over_icon() {
                    for button in 0..3 {
                        if began & button_bit(button) != 0 {
                            self.pressed |= button_bit(button);
                            told.push((i, event("down", button as i8, self.pressed)));
                        }
                    }
                }
                for button in 0..3 {
                    if self.pressed & !look.down & button_bit(button) != 0 {
                        self.pressed &= !button_bit(button);
                        told.push((i, event("up", button as i8, self.pressed)));
                    }
                }
            }
            self.was_on_desktop = under.is_some();
            self.was_down = look.down;
            told
        }

        /// The scene that has the pointer loses it (Lens stops looking, or the screens changed).
        pub fn leave(&mut self) -> Option<(usize, DesktopInput)> {
            self.pressed = 0;
            self.was_on_desktop = false;
            self.on.take().map(|(i, x, y)| {
                let (button, buttons) = (-1, 0);
                (i, DesktopInput { kind: "leave", x, y, button, buttons, alt: false, ctrl: false, shift: false })
            })
        }

        /// How long to wait before the next look: `fps` looks a second while the pointer moves over
        /// the desktop or holds a button there, fewer once it rests, fewest elsewhere.
        pub fn wait_ms(&self, now_ms: u64, fps: u32) -> u64 {
            let rests = self.pressed == 0 && now_ms.saturating_sub(self.moved_ms) >= RESTS_AFTER_MS;
            match self.on {
                None => ELSEWHERE_MS,
                Some(_) if rests => RESTING_MS,
                Some(_) => 1000 / u64::from(fps.clamp(30, 60)),
            }
        }
    }

    /// A point as 0..1 of `screen`. None when it is outside.
    pub fn place(screen: &Screen, x: i32, y: i32) -> Option<(f32, f32)> {
        let inside = (screen.left..screen.left.saturating_add(screen.width)).contains(&x)
            && (screen.top..screen.top.saturating_add(screen.height)).contains(&y);
        inside.then(|| nearest_place(screen, x, y))
    }

    /// [`place`], held to the edge of the screen.
    fn nearest_place(screen: &Screen, x: i32, y: i32) -> (f32, f32) {
        let along = |at: i32, from: i32, size: i32| {
            (at as f32 - from as f32).clamp(0.0, (size - 1).max(0) as f32) / size.max(1) as f32
        };
        (along(x, screen.left, screen.width), along(y, screen.top, screen.height))
    }

    /// Foreground apps that usually mean "in a call / presenting": idle mode stays away.
    pub const MEETING_PROCESSES: [&str; 12] = [
        "teams.exe",
        "ms-teams.exe",
        "zoom.exe",
        "cpthost.exe",
        "webex.exe",
        "ciscocollabhost.exe",
        "webexmta.exe",
        "slack.exe",
        "discord.exe",
        "skype.exe",
        "gotomeeting.exe",
        "powerpnt.exe",
    ];

    pub fn is_meeting_process(exe_name: &str) -> bool {
        let lower = exe_name.to_ascii_lowercase();
        let base = lower.rsplit(['\\', '/']).next().unwrap_or(&lower);
        MEETING_PROCESSES.contains(&base)
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum IdleAction {
        Nothing,
        Show,
        Hide,
    }

    /// Idle-mode state machine. `idle_ms`: time since the last keyboard/mouse input.
    /// `blocked`: fullscreen app, presentation, call or microphone in use (only checked before
    /// showing — once shown, our own window is the fullscreen one).
    #[derive(Debug, Default, Clone)]
    pub struct IdleGate {
        pub showing: bool,
    }

    impl IdleGate {
        pub fn decide(
            &mut self,
            enabled: bool,
            idle_ms: u64,
            threshold_ms: u64,
            blocked: impl FnOnce() -> bool,
        ) -> IdleAction {
            if self.showing {
                // Any input (idle time dropped below the threshold) or turned off: hide at once.
                if !enabled || idle_ms < threshold_ms {
                    self.showing = false;
                    return IdleAction::Hide;
                }
                return IdleAction::Nothing;
            }
            if enabled && idle_ms >= threshold_ms && !blocked() {
                self.showing = true;
                return IdleAction::Show;
            }
            IdleAction::Nothing
        }

        /// The idle window was dismissed from the page (pointer / key event).
        pub fn dismissed(&mut self) {
            self.showing = false;
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn desktop_classes() {
            assert!(is_desktop_target("SysListView32", "Progman", false));
            assert!(is_desktop_target("SHELLDLL_DefView", "WorkerW", false));
            assert!(is_desktop_target("WorkerW", "WorkerW", false));
            assert!(is_desktop_target(
                "Chrome_RenderWidgetHostHWND",
                "WorkerW",
                true
            ));
            assert!(!is_desktop_target(
                "Chrome_RenderWidgetHostHWND",
                "WorkerW",
                false
            ));
            assert!(!is_desktop_target("SysListView32", "CabinetWClass", false));
            assert!(!is_desktop_target("Notepad", "Notepad", false));
            assert!(!is_desktop_target("Shell_TrayWnd", "Shell_TrayWnd", false));
        }

        /// Three screens as on a real desk: one at 2560x1600 up and to the left of the main one.
        fn desk() -> Vec<Screen> {
            let screen = |label: &str, left, top, width, height| Screen { label: label.into(), left, top, width, height };
            vec![
                screen("wallpaper", 0, 0, 1920, 1080),
                screen("wallpaper-1920_0", 1920, 0, 1920, 1080),
                screen("wallpaper-m2560_m517", -2560, -517, 2560, 1600),
            ]
        }

        /// The pointer over the desktop at (`x`, `y`) with these buttons down.
        fn at(x: i32, y: i32, down: u8) -> Look {
            Look { x, y, down, on_desktop: true, ..Default::default() }
        }

        /// What a look led to, in short: (screen, kind, button).
        fn steps(f: &mut Follower, look: Look, icon: bool) -> Vec<(usize, &'static str, i8)> {
            f.step(&look, &desk(), || icon).into_iter().map(|(i, e)| (i, e.kind, e.button)).collect()
        }

        #[test]
        fn a_click_on_the_bare_desktop_is_told_in_order() {
            let mut f = Follower::default();
            assert_eq!(steps(&mut f, at(960, 540, 0), false), [(0, "move", -1)]);
            assert_eq!(steps(&mut f, at(960, 540, 0), false), [], "nothing moved");
            // The pointer reaches the place of the press before the press does.
            let look = at(480, 270, 1);
            let told = f.step(&look, &desk(), || false);
            assert_eq!(told.iter().map(|(_, e)| (e.kind, e.x, e.y, e.buttons)).collect::<Vec<_>>(), [("move", 0.25, 0.25, 0), ("down", 0.25, 0.25, 1)]);
            assert_eq!(steps(&mut f, at(480, 270, 1), false), []);
            assert_eq!(steps(&mut f, at(480, 270, 0), false), [(0, "up", 0)]);
        }

        #[test]
        fn a_tap_between_two_looks_is_still_a_click() {
            let mut f = Follower::default();
            steps(&mut f, at(10, 10, 0), false);
            let tap = Look { tapped: button_bit(2), ..at(10, 10, 0) };
            assert_eq!(steps(&mut f, tap, false), [(0, "down", 2), (0, "up", 2)]);
        }

        #[test]
        fn presses_skip_icons_and_other_windows() {
            let mut f = Follower::default();
            steps(&mut f, at(10, 10, 0), false);
            assert_eq!(steps(&mut f, at(10, 10, 1), true), [], "an icon keeps its press");
            assert_eq!(steps(&mut f, at(10, 10, 0), false), [], "and its release");
            let window = |down| Look { on_desktop: false, ..at(10, 10, down) };
            assert_eq!(steps(&mut f, window(1), false), [(0, "leave", -1)]);
            assert_eq!(steps(&mut f, window(0), false), []);
        }

        #[test]
        fn a_button_held_on_arrival_is_not_a_press() {
            // A window dragged by its title bar, a menu that closed on the press, the first look.
            let mut f = Follower::default();
            assert_eq!(steps(&mut f, at(10, 10, 1), false), [(0, "move", -1)]);
            assert_eq!(steps(&mut f, at(12, 10, 1), false), [(0, "move", -1)]);
            assert_eq!(steps(&mut f, at(12, 10, 0), false), []);
            // The desktop is under the pointer because a click closed the window that was there.
            steps(&mut f, Look { on_desktop: false, ..at(12, 10, 0) }, false);
            let closed = Look { tapped: 1, ..at(12, 10, 0) };
            assert_eq!(steps(&mut f, closed, false), [(0, "move", -1)]);
        }

        #[test]
        fn release_always_follows_forwarded_press() {
            let mut f = Follower::default();
            steps(&mut f, at(1900, 500, 0), false);
            assert_eq!(steps(&mut f, at(1900, 500, 1), false), [(0, "down", 0)]);
            // Dragged over another window and on to the next screen: the first one keeps the
            // drag, held to its edge, and hears the release.
            let off = Look { on_desktop: false, ..at(1910, 500, 1) };
            assert_eq!(steps(&mut f, off, false), [(0, "move", -1)]);
            let told = f.step(&at(2500, 500, 1), &desk(), || false);
            assert!(told.len() == 1 && told[0].0 == 0 && told[0].1.x < 1.0 && told[0].1.x > 0.99);
            assert_eq!(steps(&mut f, at(2500, 500, 0), false), [(0, "up", 0)]);
            assert_eq!(steps(&mut f, at(2500, 500, 0), false), [(0, "leave", -1), (1, "move", -1)]);
        }

        #[test]
        fn leave_once() {
            let mut f = Follower::default();
            let off = Look { on_desktop: false, ..at(10, 10, 0) };
            assert_eq!(steps(&mut f, off, false), []);
            assert_eq!(steps(&mut f, at(10, 10, 0), false), [(0, "move", -1)]);
            assert_eq!(steps(&mut f, off, false), [(0, "leave", -1)]);
            assert_eq!(steps(&mut f, off, false), []);
            // The same when Lens stops looking with a button down.
            steps(&mut f, at(10, 10, 0), false);
            steps(&mut f, at(10, 10, 1), false);
            assert_eq!(f.leave().map(|(i, e)| (i, e.kind, e.buttons)), Some((0, "leave", 0)));
            assert_eq!(f.leave(), None);
        }

        #[test]
        fn a_screen_without_a_scene_that_reacts_hears_nothing() {
            let mut f = Follower::default();
            let only_main = &desk()[..1];
            assert_eq!(f.step(&at(2500, 500, 0), only_main, || false), []);
            assert_eq!(f.step(&at(2500, 500, 1), only_main, || panic!("nobody to press")), []);
        }

        #[test]
        fn it_looks_less_often_when_nothing_moves() {
            let mut f = Follower::default();
            assert_eq!(f.wait_ms(0, 30), 125);
            steps(&mut f, Look { at_ms: 1000, ..at(10, 10, 0) }, false);
            assert_eq!(f.wait_ms(1033, 30), 33);
            assert_eq!(f.wait_ms(1033, 60), 16);
            assert_eq!(f.wait_ms(1033, 144), 16);
            assert_eq!(f.wait_ms(2600, 30), 60);
            steps(&mut f, Look { at_ms: 2600, ..at(10, 10, 1) }, false);
            assert_eq!(f.wait_ms(9000, 30), 33, "a button is held");
        }

        #[test]
        fn button_bits() {
            assert_eq!(button_bit(0), 1);
            assert_eq!(button_bit(1), 4);
            assert_eq!(button_bit(2), 2);
            assert_eq!(button_bit(9), 0);
        }

        #[test]
        fn places() {
            let desk = desk();
            assert_eq!(place(&desk[0], 0, 0), Some((0.0, 0.0)));
            assert_eq!(place(&desk[0], 960, 540), Some((0.5, 0.5)));
            assert_eq!(place(&desk[0], 1920, 10), None);
            assert_eq!(place(&desk[0], -1, 10), None);
            assert_eq!(place(&desk[1], 1920, 0), Some((0.0, 0.0)));
            assert_eq!(place(&desk[2], -1280, 283), Some((0.5, 0.5)));
            assert_eq!(place(&Screen { width: 0, ..desk[0].clone() }, 0, 0), None);
        }

        #[test]
        fn meeting_apps() {
            assert!(is_meeting_process("Zoom.exe"));
            assert!(is_meeting_process("C:\\Program Files\\Teams\\ms-teams.exe"));
            assert!(is_meeting_process("POWERPNT.EXE"));
            assert!(!is_meeting_process("notepad.exe"));
            assert!(!is_meeting_process("zoomit.exe"));
        }

        #[test]
        fn idle_gate() {
            let mut g = IdleGate::default();
            let t = 600_000;
            assert_eq!(g.decide(true, 10_000, t, || false), IdleAction::Nothing);
            assert_eq!(g.decide(false, 900_000, t, || false), IdleAction::Nothing);
            assert_eq!(
                g.decide(true, 900_000, t, || true),
                IdleAction::Nothing,
                "blocked by fullscreen/call"
            );
            assert_eq!(g.decide(true, 900_000, t, || false), IdleAction::Show);
            assert_eq!(
                g.decide(true, 901_000, t, || panic!("not asked while showing")),
                IdleAction::Nothing
            );
            assert_eq!(
                g.decide(true, 5, t, || false),
                IdleAction::Hide,
                "any input hides"
            );
            assert_eq!(g.decide(true, 900_000, t, || false), IdleAction::Show);
            assert_eq!(
                g.decide(false, 900_000, t, || false),
                IdleAction::Hide,
                "turned off"
            );
            g.decide(true, 900_000, t, || false);
            g.dismissed();
            assert!(!g.showing);
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Windows implementation
// ---------------------------------------------------------------------------------------------

#[cfg(windows)]
mod imp {
    use super::logic::{button_bit, is_desktop_target, Follower, Look};
    use super::{DesktopInput, Screen};
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    #[allow(non_snake_case, non_camel_case_types, clippy::upper_case_acronyms)]
    mod ffi {
        use std::ffi::c_void;
        pub type HWND = isize;
        pub type HANDLE = isize;
        pub type WPARAM = usize;
        pub type LPARAM = isize;

        #[repr(C)]
        #[derive(Default, Clone, Copy)]
        pub struct POINT {
            pub x: i32,
            pub y: i32,
        }
        /// LVHITTESTINFO (comctl32 v6): POINT pt; UINT flags; int iItem; int iSubItem; int iGroup.
        #[repr(C)]
        #[derive(Default, Clone, Copy)]
        pub struct LVHITTESTINFO {
            pub pt: POINT,
            pub flags: u32,
            pub iItem: i32,
            pub iSubItem: i32,
            pub iGroup: i32,
        }

        pub const LVM_HITTEST: u32 = 0x1000 + 18;
        pub const SMTO_ABORTIFHUNG: u32 = 0x0002;
        pub const GA_ROOT: u32 = 2;
        pub const SM_SWAPBUTTON: i32 = 23;
        pub const VK_LBUTTON: i32 = 0x01;
        pub const VK_RBUTTON: i32 = 0x02;
        pub const VK_MBUTTON: i32 = 0x04;
        pub const VK_SHIFT: i32 = 0x10;
        pub const VK_CONTROL: i32 = 0x11;
        pub const VK_MENU: i32 = 0x12;
        pub const PROCESS_VM_OPERATION: u32 = 0x0008;
        pub const PROCESS_VM_READ: u32 = 0x0010;
        pub const PROCESS_VM_WRITE: u32 = 0x0020;
        pub const MEM_COMMIT: u32 = 0x1000;
        pub const MEM_RESERVE: u32 = 0x2000;
        pub const PAGE_READWRITE: u32 = 0x04;

        #[link(name = "user32")]
        extern "system" {
            pub fn GetCursorPos(pt: *mut POINT) -> i32;
            pub fn WindowFromPoint(pt: POINT) -> HWND;
            pub fn GetAncestor(hwnd: HWND, flags: u32) -> HWND;
            pub fn GetClassNameW(hwnd: HWND, buf: *mut u16, len: i32) -> i32;
            pub fn GetWindowThreadProcessId(hwnd: HWND, pid: *mut u32) -> u32;
            pub fn GetSystemMetrics(i: i32) -> i32;
            pub fn GetAsyncKeyState(vk: i32) -> i16;
            pub fn ScreenToClient(hwnd: HWND, pt: *mut POINT) -> i32;
            pub fn SendMessageTimeoutW(
                hwnd: HWND,
                msg: u32,
                w: WPARAM,
                l: LPARAM,
                flags: u32,
                timeout: u32,
                result: *mut usize,
            ) -> isize;
        }
        #[link(name = "kernel32")]
        extern "system" {
            pub fn GetCurrentProcessId() -> u32;
            pub fn OpenProcess(access: u32, inherit: i32, pid: u32) -> HANDLE;
            pub fn CloseHandle(h: HANDLE) -> i32;
            pub fn VirtualAllocEx(
                p: HANDLE,
                addr: *mut c_void,
                size: usize,
                ty: u32,
                prot: u32,
            ) -> *mut c_void;
            pub fn WriteProcessMemory(
                p: HANDLE,
                addr: *mut c_void,
                buf: *const c_void,
                n: usize,
                w: *mut usize,
            ) -> i32;
            pub fn ReadProcessMemory(
                p: HANDLE,
                addr: *const c_void,
                buf: *mut c_void,
                n: usize,
                r: *mut usize,
            ) -> i32;
        }
    }

    fn class_of(hwnd: ffi::HWND) -> String {
        let mut buf = [0u16; 64];
        let n = unsafe { ffi::GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
        String::from_utf16_lossy(&buf[..n.max(0) as usize])
    }

    fn pid_of(hwnd: ffi::HWND) -> u32 {
        let mut pid = 0u32;
        unsafe { ffi::GetWindowThreadProcessId(hwnd, &mut pid) };
        pid
    }

    /// The buffer Lens keeps inside Explorer for [`icon_under`]: (Explorer's pid, its address).
    ///
    /// It is allocated once per Explorer process and never freed. `SendMessageTimeoutW` gives up
    /// after 50 ms, but the message is still queued: a busy Explorer handles the LVM_HITTEST
    /// later and writes its answer into the buffer. When each call freed its buffer straight
    /// away, that late write landed in freed memory and could crash explorer.exe (the taskbar and
    /// desktop with it) on a PC already short of memory. One page per Explorer is the cost.
    static REMOTE_HIT: Mutex<Option<(u32, usize)>> = Mutex::new(None);

    /// Asks the desktop list view (in Explorer's process) whether an icon is under `pt`.
    /// Any failure counts as "icon" so we err on the side of leaving the desktop alone.
    fn icon_under(list: ffi::HWND, pt: ffi::POINT) -> bool {
        unsafe {
            let mut client = pt;
            if ffi::ScreenToClient(list, &mut client) == 0 {
                return true;
            }
            let pid = pid_of(list);
            let proc = ffi::OpenProcess(
                ffi::PROCESS_VM_OPERATION | ffi::PROCESS_VM_READ | ffi::PROCESS_VM_WRITE,
                0,
                pid,
            );
            if proc == 0 {
                return true;
            }
            let size = std::mem::size_of::<ffi::LVHITTESTINFO>();
            let mut cached = REMOTE_HIT.lock().unwrap_or_else(|e| e.into_inner());
            let remote = match *cached {
                Some((owner, addr)) if owner == pid => addr as *mut c_void,
                _ => {
                    // A new Explorer (or the first look): the old buffer went with the old process.
                    let addr = ffi::VirtualAllocEx(
                        proc,
                        std::ptr::null_mut(),
                        size,
                        ffi::MEM_COMMIT | ffi::MEM_RESERVE,
                        ffi::PAGE_READWRITE,
                    );
                    if !addr.is_null() {
                        *cached = Some((pid, addr as usize));
                    }
                    addr
                }
            };
            drop(cached);
            let mut hit = true;
            if !remote.is_null() {
                let mut info = ffi::LVHITTESTINFO {
                    pt: client,
                    iItem: -1,
                    ..Default::default()
                };
                let mut n = 0usize;
                if ffi::WriteProcessMemory(
                    proc,
                    remote,
                    &info as *const _ as *const c_void,
                    size,
                    &mut n,
                ) != 0
                {
                    let mut result = 0usize;
                    let ok = ffi::SendMessageTimeoutW(
                        list,
                        ffi::LVM_HITTEST,
                        0,
                        remote as isize,
                        ffi::SMTO_ABORTIFHUNG,
                        50,
                        &mut result,
                    );
                    if ok != 0
                        && ffi::ReadProcessMemory(
                            proc,
                            remote,
                            &mut info as *mut _ as *mut c_void,
                            size,
                            &mut n,
                        ) != 0
                    {
                        hit = info.iItem >= 0;
                    }
                }
                // Never freed: see REMOTE_HIT.
            }
            ffi::CloseHandle(proc);
            hit
        }
    }

    fn key_down(vk: i32) -> bool {
        unsafe { (ffi::GetAsyncKeyState(vk) as u16 & 0x8000) != 0 }
    }

    type Emit = Arc<dyn Fn(&str, DesktopInput) + Send + Sync + 'static>;

    /// What the thread works with: set by `start`, taken away by `stop`.
    struct Wanted {
        run: u32,
        fps: u32,
        screens: Vec<Screen>,
        emit: Emit,
    }

    static WANTED: Mutex<Option<Arc<Wanted>>> = Mutex::new(None);
    /// The run that counts. A thread with an older number ends at its next look, so a stop with a
    /// start right behind it never leaves Lens without one.
    static RUN: AtomicU32 = AtomicU32::new(0);

    /// The pointer, what is under it and the buttons, and the window itself for [`icon_under`].
    fn look(started: Instant) -> (Look, ffi::HWND, ffi::POINT) {
        let mut look = Look { at_ms: started.elapsed().as_millis() as u64, ..Default::default() };
        let mut pt = ffi::POINT::default();
        // The buttons are read wherever the pointer is: Windows keeps "pressed since you last
        // asked" for each of them, and a click elsewhere must not count here later.
        let swapped = unsafe { ffi::GetSystemMetrics(ffi::SM_SWAPBUTTON) } != 0;
        let (left, right) = if swapped { (ffi::VK_RBUTTON, ffi::VK_LBUTTON) } else { (ffi::VK_LBUTTON, ffi::VK_RBUTTON) };
        for (button, vk) in [(0, left), (1, ffi::VK_MBUTTON), (2, right)] {
            let state = unsafe { ffi::GetAsyncKeyState(vk) } as u16;
            if state & 0x8000 != 0 {
                look.down |= button_bit(button);
            } else if state & 1 != 0 {
                look.tapped |= button_bit(button);
            }
        }
        // No answer while the lock screen or a permission prompt has the pointer.
        if unsafe { ffi::GetCursorPos(&mut pt) } == 0 {
            return (look, 0, pt);
        }
        (look.x, look.y) = (pt.x, pt.y);
        let hit = unsafe { ffi::WindowFromPoint(pt) };
        if hit != 0 {
            let root = unsafe { ffi::GetAncestor(hit, ffi::GA_ROOT) };
            let ours = pid_of(hit) == unsafe { ffi::GetCurrentProcessId() };
            look.on_desktop = is_desktop_target(&class_of(hit), &class_of(root), ours);
        }
        look.alt = key_down(ffi::VK_MENU);
        look.ctrl = key_down(ffi::VK_CONTROL);
        look.shift = key_down(ffi::VK_SHIFT);
        (look, hit, pt)
    }

    /// Looks at the pointer again and again until `run` is over.
    fn follow_pointer(run: u32) {
        let started = Instant::now();
        let mut pointer = Follower::default();
        let mut last: Option<Arc<Wanted>> = None;
        let mut busy = super::idle_imp::shell_busy();
        let mut busy_asked = started;
        loop {
            let wanted = WANTED.lock().unwrap_or_else(|e| e.into_inner()).clone();
            let wanted = wanted.filter(|w| w.run == run && run == RUN.load(Ordering::SeqCst));
            // A game, a fullscreen video or a presentation in front: Lens doesn't look at all.
            if busy_asked.elapsed() >= Duration::from_secs(1) {
                (busy, busy_asked) = (super::idle_imp::shell_busy(), Instant::now());
            }
            let same_screens = match (&last, &wanted) {
                (Some(a), Some(b)) => a.screens == b.screens,
                _ => false,
            };
            if busy || !same_screens {
                if let (Some(w), Some((i, ev))) = (&last, pointer.leave()) {
                    (w.emit)(&w.screens[i].label, ev);
                }
            }
            let Some(wanted) = wanted else { return };
            let wait = if busy {
                1000
            } else {
                let (now, hit, pt) = look(started);
                let over_icon = || class_of(hit) == "SysListView32" && icon_under(hit, pt);
                for (i, ev) in pointer.step(&now, &wanted.screens, over_icon) {
                    (wanted.emit)(&wanted.screens[i].label, ev);
                }
                pointer.wait_ms(now.at_ms, wanted.fps)
            };
            last = Some(wanted);
            std::thread::sleep(Duration::from_millis(wait));
        }
    }

    pub fn start(fps: u32, screens: Vec<Screen>, emit: Emit) -> Result<(), String> {
        let mut wanted = WANTED.lock().unwrap_or_else(|e| e.into_inner());
        let run = RUN.load(Ordering::SeqCst);
        if wanted.as_ref().is_some_and(|w| w.run == run) {
            // Running already: it goes on with these from its next look.
            *wanted = Some(Arc::new(Wanted { run, fps, screens, emit }));
            return Ok(());
        }
        let run = RUN.fetch_add(1, Ordering::SeqCst).wrapping_add(1);
        std::thread::Builder::new()
            .name("lens-desktop-input".into())
            .spawn(move || follow_pointer(run))
            .map_err(|e| e.to_string())?;
        *wanted = Some(Arc::new(Wanted { run, fps, screens, emit }));
        Ok(())
    }

    pub fn stop() {
        RUN.fetch_add(1, Ordering::SeqCst);
        // try_lock: this also runs from the panic hook, which must never block.
        if let Ok(mut wanted) = WANTED.try_lock() {
            *wanted = None;
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::{DesktopInput, Screen};
    pub fn start(_fps: u32, _screens: Vec<Screen>, _emit: std::sync::Arc<dyn Fn(&str, DesktopInput) + Send + Sync>) -> Result<(), String> {
        Ok(())
    }
    pub fn stop() {}
}

// ---------------------------------------------------------------------------------------------
// Idle mode (Playground scene full screen after N minutes without input)
// ---------------------------------------------------------------------------------------------

#[cfg(windows)]
mod idle_imp {
    use super::logic::is_meeting_process;

    #[allow(non_snake_case, clippy::upper_case_acronyms)]
    mod ffi {
        #[repr(C)]
        pub struct LASTINPUTINFO {
            pub cbSize: u32,
            pub dwTime: u32,
        }
        pub const HKEY_CURRENT_USER: isize = 0x8000_0001u32 as i32 as isize;
        pub const KEY_READ: u32 = 0x20019;
        pub const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
        #[link(name = "user32")]
        extern "system" {
            pub fn GetLastInputInfo(plii: *mut LASTINPUTINFO) -> i32;
            pub fn GetForegroundWindow() -> isize;
            pub fn GetWindowThreadProcessId(hwnd: isize, pid: *mut u32) -> u32;
        }
        #[link(name = "kernel32")]
        extern "system" {
            pub fn GetTickCount() -> u32;
            pub fn OpenProcess(access: u32, inherit: i32, pid: u32) -> isize;
            pub fn CloseHandle(h: isize) -> i32;
            pub fn QueryFullProcessImageNameW(
                p: isize,
                flags: u32,
                buf: *mut u16,
                size: *mut u32,
            ) -> i32;
        }
        #[link(name = "shell32")]
        extern "system" {
            pub fn SHQueryUserNotificationState(state: *mut i32) -> i32;
        }
        #[link(name = "advapi32")]
        extern "system" {
            pub fn RegOpenKeyExW(
                key: isize,
                sub: *const u16,
                opts: u32,
                sam: u32,
                out: *mut isize,
            ) -> i32;
            pub fn RegEnumKeyExW(
                key: isize,
                index: u32,
                name: *mut u16,
                name_len: *mut u32,
                reserved: *mut u32,
                class: *mut u16,
                class_len: *mut u32,
                time: *mut core::ffi::c_void,
            ) -> i32;
            pub fn RegQueryValueExW(
                key: isize,
                name: *const u16,
                reserved: *mut u32,
                ty: *mut u32,
                data: *mut u8,
                len: *mut u32,
            ) -> i32;
            pub fn RegCloseKey(key: isize) -> i32;
        }
    }

    fn wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Milliseconds since the last keyboard or mouse input (any app).
    pub fn idle_ms() -> u64 {
        let mut li = ffi::LASTINPUTINFO {
            cbSize: 8,
            dwTime: 0,
        };
        unsafe {
            if ffi::GetLastInputInfo(&mut li) == 0 {
                return 0;
            }
            ffi::GetTickCount().wrapping_sub(li.dwTime) as u64
        }
    }

    /// Fullscreen game / D3D app, presentation mode or "busy" (Windows' own quiet-hours signal).
    pub fn shell_busy() -> bool {
        let mut st = 0i32;
        // QUNS_BUSY = 2, QUNS_RUNNING_D3D_FULL_SCREEN = 3, QUNS_PRESENTATION_MODE = 4
        unsafe { ffi::SHQueryUserNotificationState(&mut st) == 0 && (2..=4).contains(&st) }
    }

    fn foreground_exe() -> Option<String> {
        unsafe {
            let fg = ffi::GetForegroundWindow();
            if fg == 0 {
                return None;
            }
            let mut pid = 0u32;
            ffi::GetWindowThreadProcessId(fg, &mut pid);
            let h = ffi::OpenProcess(ffi::PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if h == 0 {
                return None;
            }
            let mut buf = [0u16; 520];
            let mut len = buf.len() as u32;
            let ok = ffi::QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut len);
            ffi::CloseHandle(h);
            (ok != 0).then(|| String::from_utf16_lossy(&buf[..len as usize]))
        }
    }

    /// True when any app is using the microphone right now (Windows privacy consent store:
    /// an app entry with LastUsedTimeStop == 0 is recording). Read-only registry access.
    fn microphone_in_use() -> bool {
        const ROOT: &str = r"Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\microphone";
        fn scan(path: &str, depth: u32) -> bool {
            unsafe {
                let mut key = 0isize;
                if ffi::RegOpenKeyExW(
                    ffi::HKEY_CURRENT_USER,
                    wide(path).as_ptr(),
                    0,
                    ffi::KEY_READ,
                    &mut key,
                ) != 0
                {
                    return false;
                }
                let mut found = false;
                let mut i = 0u32;
                while !found && i < 512 {
                    let mut name = [0u16; 512];
                    let mut len = name.len() as u32;
                    let r = ffi::RegEnumKeyExW(
                        key,
                        i,
                        name.as_mut_ptr(),
                        &mut len,
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                        std::ptr::null_mut(),
                    );
                    if r != 0 {
                        break;
                    }
                    let sub = String::from_utf16_lossy(&name[..len as usize]);
                    let full = format!("{}\\{}", path, sub);
                    if sub == "NonPackaged" && depth == 0 {
                        found = scan(&full, 1);
                    } else {
                        let mut k2 = 0isize;
                        if ffi::RegOpenKeyExW(
                            ffi::HKEY_CURRENT_USER,
                            wide(&full).as_ptr(),
                            0,
                            ffi::KEY_READ,
                            &mut k2,
                        ) == 0
                        {
                            let read = |n: &str| -> Option<u64> {
                                let mut v = 0u64;
                                let mut l = 8u32;
                                let mut ty = 0u32;
                                let r = ffi::RegQueryValueExW(
                                    k2,
                                    wide(n).as_ptr(),
                                    std::ptr::null_mut(),
                                    &mut ty,
                                    &mut v as *mut u64 as *mut u8,
                                    &mut l,
                                );
                                (r == 0).then_some(v)
                            };
                            if let (Some(start), Some(stop)) =
                                (read("LastUsedTimeStart"), read("LastUsedTimeStop"))
                            {
                                found = start != 0 && stop == 0;
                            }
                            ffi::RegCloseKey(k2);
                        }
                    }
                    i += 1;
                }
                ffi::RegCloseKey(key);
                found
            }
        }
        scan(ROOT, 0)
    }

    /// Everything that keeps idle mode away. Called only when the idle threshold is reached.
    pub fn blocked() -> bool {
        shell_busy()
            || crate::win_wallpaper::foreground_covers_primary()
            || foreground_exe()
                .map(|e| is_meeting_process(&e))
                .unwrap_or(false)
            || microphone_in_use()
    }
}

#[cfg(not(windows))]
mod idle_imp {
    pub fn idle_ms() -> u64 {
        0
    }
    pub fn blocked() -> bool {
        true
    }
}

/// Milliseconds since the last keyboard or mouse input in any app (0 where Lens can't tell).
pub fn idle_ms() -> u64 {
    idle_imp::idle_ms()
}

static IDLE_GATE: std::sync::Mutex<logic::IdleGate> =
    std::sync::Mutex::new(logic::IdleGate { showing: false });
static IDLE_STARTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Starts the idle-mode monitor once. `threshold_ms()` returns the idle time that shows the
/// scene, or None when idle mode is off. `on_change(true)` = show the idle window, `false` =
/// hide it. Polls once a second (every 100 ms while showing, so any input hides it at once).
pub fn start_idle_monitor<T, F>(threshold_ms: T, on_change: F)
where
    T: Fn() -> Option<u64> + Send + 'static,
    F: Fn(bool) + Send + 'static,
{
    use std::sync::atomic::Ordering;
    if IDLE_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::Builder::new()
        .name("lens-idle-monitor".into())
        .spawn(move || loop {
            let showing = IDLE_GATE.lock().map(|g| g.showing).unwrap_or(false);
            std::thread::sleep(std::time::Duration::from_millis(if showing {
                100
            } else {
                1000
            }));
            let limit = threshold_ms();
            let idle = idle_imp::idle_ms();
            let action = match IDLE_GATE.lock() {
                Ok(mut g) => g.decide(
                    limit.is_some(),
                    idle,
                    limit.unwrap_or(u64::MAX),
                    idle_imp::blocked,
                ),
                Err(_) => continue,
            };
            match action {
                logic::IdleAction::Show => on_change(true),
                logic::IdleAction::Hide => on_change(false),
                logic::IdleAction::Nothing => {}
            }
        })
        .ok();
}

/// The idle window saw input first (pointer / key in the page): forget that it is showing.
pub fn idle_dismissed() {
    if let Ok(mut g) = IDLE_GATE.lock() {
        g.dismissed();
    }
}

/// Tells the wallpaper of each of `screens` what the pointer does over its bare desktop, through
/// `emit(label, event)`. Safe to call again: the newest `fps`, screens and `emit` count.
pub fn start<F>(fps: u32, screens: Vec<Screen>, emit: F) -> Result<(), String>
where
    F: Fn(&str, DesktopInput) + Send + Sync + 'static,
{
    imp::start(fps, screens, std::sync::Arc::new(emit))
}

/// Stops looking (idempotent, never blocks: safe from panic and exit paths). The scene that had the
/// pointer is told it left.
pub fn stop() {
    imp::stop()
}
