use std::sync::atomic::{AtomicBool, Ordering};

static TASKBAR_HIDDEN_BY_LENS: AtomicBool = AtomicBool::new(false);
static DESKTOP_ICONS_HIDDEN_BY_LENS: AtomicBool = AtomicBool::new(false);
/// The person had Windows' own "Automatically hide the taskbar" on before Lens hid it. Hiding
/// uses that same switch, so giving the taskbar back used to turn the person's setting off.
static USER_AUTOHIDE: AtomicBool = AtomicBool::new(false);

/// True when the taskbar goes back to auto-hide (the person's own setting) once Lens lets go.
pub fn user_autohide() -> bool {
    USER_AUTOHIDE.load(Ordering::SeqCst)
}

/// An updated Lens takes this over from the Lens it replaces (the taskbar is handed over hidden,
/// so the new Lens can no longer see what the person had).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn note_user_autohide(on: bool) {
    // Never while the marker says the auto-hide is Lens's (guardian/autohide.rs).
    let on = crate::guardian::autohide::person_autohide(on, crate::guardian::autohide::lens_turned_on());
    USER_AUTOHIDE.store(on, Ordering::SeqCst);
}

/// Pure: Windows' auto-hide switch after Lens changes the taskbar. Hiding turns it on (so the
/// work area is given back); showing puts back what the person had.
pub fn autohide_to_set(hide: bool, user_autohide: bool) -> bool {
    hide || user_autohide
}
/// Set once Lens starts handing Windows back on exit. From then on nothing may hide the taskbar
/// again: the watcher re-hides a taskbar it finds visible while "hide the Windows taskbar" is on,
/// and the tray peek re-hides after its timer, and both kept running between Quit's restore and the
/// end of the process, so the taskbar could be hidden again after Lens had restored it (B-132).
static EXITING: AtomicBool = AtomicBool::new(false);

/// True once `restore_taskbar_for_exit` ran: hiding the taskbar is refused from then on.
pub fn exiting() -> bool {
    EXITING.load(Ordering::SeqCst)
}

/// Restores the taskbar and desktop icons for good: every exit path (Quit, the tray's Quit,
/// `RunEvent::Exit`, the panic hook, closing the console) calls this, never the plain restore.
pub fn restore_taskbar_for_exit() {
    EXITING.store(true, Ordering::SeqCst);
    // Desktop icons Lens moved clear of the bars go back where the person had them (it skips
    // this itself while swapping into an update, and waits at most this long).
    crate::commands::power::timed_step("desktop icons back where they were", || {
        crate::icon_room::put_back_for_exit(std::time::Duration::from_millis(2500))
    });
    if HELD_FOR_UPDATE.load(Ordering::SeqCst) {
        return; // swapping into an updated Lens, which keeps it hidden (hold_taskbar_for_update)
    }
    restore_taskbar_if_hidden();
}

/// Set by `hold_taskbar_for_update`: every exit path still latches, but leaves the taskbar as is.
static HELD_FOR_UPDATE: AtomicBool = AtomicBool::new(false);

/// Exiting to swap straight into an updated Lens (source_update::restart_into_build): nothing
/// may hide or show the taskbar any more, and it stays as it is, so it doesn't flash up for the
/// second between this Lens and the next. The relaunch helper puts it back if the new Lens
/// doesn't come up.
pub fn hold_taskbar_for_update() {
    HELD_FOR_UPDATE.store(true, Ordering::SeqCst);
    EXITING.store(true, Ordering::SeqCst);
}

/// True while this Lens is handing over to an updated one (see `hold_taskbar_for_update`).
pub fn held_for_update() -> bool {
    HELD_FOR_UPDATE.load(Ordering::SeqCst)
}

/// The swap failed: the next `restore_taskbar_for_exit` shows the taskbar again.
pub fn release_taskbar_hold() {
    HELD_FOR_UPDATE.store(false, Ordering::SeqCst);
}

/// Until when (ms on `peek_clock_ms`) the taskbar stays shown for a peek; 0 = no peek.
static PEEK_UNTIL_MS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn peek_clock_ms() -> u64 {
    static EPOCH: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    EPOCH.get_or_init(std::time::Instant::now).elapsed().as_millis() as u64 + 1
}

/// Pure: a peek that ends at `until_ms` (0 = none) still holds the taskbar shown at `now_ms`.
pub fn peek_holds(now_ms: u64, until_ms: u64) -> bool {
    until_ms != 0 && now_ms < until_ms
}

/// "Show system tray for a few seconds": nothing hides the taskbar for `hold`. The watcher
/// re-hides a taskbar it finds visible about twice a second, so a peek used to last half a
/// second whatever was asked. A later peek replaces an earlier one's hold.
pub fn begin_peek(hold: std::time::Duration) {
    PEEK_UNTIL_MS.store(peek_clock_ms() + hold.as_millis() as u64, Ordering::SeqCst);
}

/// The peek is over (its timer hides the taskbar next).
pub fn end_peek() {
    PEEK_UNTIL_MS.store(0, Ordering::SeqCst);
}

#[cfg_attr(not(windows), allow(dead_code))]
fn peeking() -> bool {
    peek_holds(peek_clock_ms(), PEEK_UNTIL_MS.load(Ordering::SeqCst))
}

/// How long one question to Explorer's taskbar may take before Lens stops waiting for it.
#[cfg(windows)]
const APPBAR_WAIT: std::time::Duration = std::time::Duration::from_millis(1500);

/// `SHAppBarMessage` (ABM_GETSTATE / ABM_SETSTATE) to Explorer's taskbar `tray`, waiting at most
/// [`APPBAR_WAIT`]. The call is a synchronous message into Explorer and has no async form, so it
/// runs on its own thread: an Explorer that stops answering can never hold the caller (or the
/// taskbar's one-at-a-time lock) for good (docs/SAFETY_STANDARDS.md S3). `None`: no answer in time.
#[cfg(windows)]
fn appbar_message(msg: u32, tray: isize, lparam: isize) -> Option<usize> {
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::Shell::{SHAppBarMessage, APPBARDATA};
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::Builder::new()
        .name("lens-appbar".into())
        .spawn(move || {
            let mut abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: HWND(tray as *mut _),
                lParam: LPARAM(lparam),
                ..Default::default()
            };
            let r = unsafe { SHAppBarMessage(msg, &mut abd) };
            let _ = tx.send(r);
        })
        .ok()?;
    rx.recv_timeout(APPBAR_WAIT).ok()
}

/// Asks Explorer to show its taskbar windows without waiting for it: used when Explorer is not
/// answering, so the taskbar is back as soon as it wakes up. Auto-hide is left for the next try.
#[cfg(windows)]
fn post_taskbar_show(tray: isize) {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, ShowWindowAsync, SW_SHOW};
    let secondary_class: Vec<u16> = "Shell_SecondaryTrayWnd\0".encode_utf16().collect();
    unsafe {
        if tray != 0 {
            let _ = ShowWindowAsync(HWND(tray as *mut _), SW_SHOW);
        }
        let mut prev = HWND::default();
        while let Ok(hwnd) = FindWindowExW(HWND::default(), prev, PCWSTR(secondary_class.as_ptr()), PCWSTR::null()) {
            if hwnd.0.is_null() {
                break;
            }
            let _ = ShowWindowAsync(hwnd, SW_SHOW);
            prev = hwnd;
        }
    }
}

/// Says once per episode that Explorer stopped answering (the watcher tries twice a second).
#[cfg(windows)]
fn note_explorer_answering(answering: bool) {
    static SILENT: AtomicBool = AtomicBool::new(false);
    if SILENT.swap(!answering, Ordering::SeqCst) == answering {
        let line = if answering { "Explorer answers again" } else { "Explorer is not answering; the taskbar change waits" };
        crate::tester::log("warn", "taskbar", line);
    }
}

/// Held for one whole taskbar change (`set_native_taskbar_hidden`).
static ONE_AT_A_TIME: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// How long an exit waits for a taskbar change that is still running.
const CHANGE_LIMIT: std::time::Duration = std::time::Duration::from_millis(1500);

/// Waits for a taskbar change in flight, never longer than `limit` (the panic hook gets here too,
/// and the thread that panicked may be the one holding the lock). True when none is running.
fn wait_for_change(lock: &std::sync::Mutex<()>, limit: std::time::Duration) -> bool {
    let started = std::time::Instant::now();
    loop {
        match lock.try_lock() {
            Err(std::sync::TryLockError::WouldBlock) => {}
            _ => return true,
        }
        if started.elapsed() >= limit {
            return false;
        }
        std::thread::sleep(std::time::Duration::from_millis(5));
    }
}

#[cfg(windows)]
pub fn set_native_taskbar_hidden(hide: bool) {
    // One change at a time, and the exit check inside the lock: a hide that already passed the
    // check finishes before the exit's restore starts, so the restore always comes last (B-132).
    // Nothing below waits on Explorer without a limit, so the lock is never held for good.
    let _turn = ONE_AT_A_TIME.lock().unwrap_or_else(|e| e.into_inner());
    if hide && exiting() {
        return; // Lens is exiting and has given the taskbar back
    }
    if hide && peeking() {
        return; // "Show system tray for a few seconds" is on: its own timer hides it again
    }
    if hide && !crate::guardian::watching() {
        // No guardian is confirmed running, so nothing could bring the taskbar back if Lens were
        // killed or crashed: keep it (docs/SAFETY_STANDARDS.md S4). The watcher hides it once
        // the guardian is up.
        crate::guardian::note_hide_refused();
        return;
    }
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Shell::{ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE};
    use windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow;

    // Only touch the taskbar when it is not already as asked. Every ABM_SETSTATE makes Windows
    // recompute the work area and re-lay-out every maximised window, even when nothing changes:
    // that was the "windows jump everywhere" on start-up, on every settings save and across an
    // update switch, where the new Lens re-hid a taskbar the old one had left hidden.
    {
        let real = crate::win_tray::real_shell_tray_hwnd();
        if real != 0 {
            // Explorer is not answering (docs/SAFETY_STANDARDS.md S3): a hide waits for the
            // watcher's next try; a show is posted without waiting, and TASKBAR_HIDDEN_BY_LENS
            // stays set so the next call, the guardian or the sign-in restore finishes it.
            let hung = unsafe { IsHungAppWindow(HWND(real as *mut _)) }.as_bool();
            // Leaving, with the taskbar Lens's to put back: a change is needed whatever Explorer
            // says, so the question (up to APPBAR_WAIT) is skipped. "Auto-hide on" is what Lens
            // left it at.
            let leaving = !hide && exiting() && TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst);
            let state = if hung {
                None
            } else if leaving {
                Some(ABS_AUTOHIDE as usize)
            } else {
                appbar_message(ABM_GETSTATE, real, 0)
            };
            note_explorer_answering(state.is_some());
            let Some(state) = state else {
                if !hide {
                    post_taskbar_show(real);
                }
                return;
            };
            let state = state as u32;
            let is_auto = state & (ABS_AUTOHIDE as u32) != 0;
            let by_lens = TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst);
            // Auto-hide that is the person's own is not Lens's to undo when showing.
            let lens_auto = if hide { by_lens } else { by_lens && !user_autohide() };
            if !taskbar_change_needed(hide, is_auto, native_taskbar_visible(), lens_auto) {
                // Hidden already (an update switch hands it over hidden): ours to restore. Shown
                // already and as the person had it: nothing of Lens's is left on it, so Quit can
                // mark the journal clean (guardian::mark_clean).
                TASKBAR_HIDDEN_BY_LENS.store(hide, Ordering::SeqCst);
                return;
            }
            if hide && !by_lens {
                // First hide since the taskbar was last the person's: remember their auto-hide,
                // unless a Lens that ended without putting things back left its own on.
                let mine = crate::guardian::autohide::lens_turned_on();
                USER_AUTOHIDE.store(crate::guardian::autohide::person_autohide(is_auto, mine), Ordering::SeqCst);
            }
        }
    }
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowExW, FindWindowW, SetWindowPos, ShowWindowAsync, HWND_BOTTOM, SWP_ASYNCWINDOWPOS,
        SWP_HIDEWINDOW, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOW,
    };

    let primary_class: Vec<u16> = "Shell_TrayWnd\0".encode_utf16().collect();
    let secondary_class: Vec<u16> = "Shell_SecondaryTrayWnd\0".encode_utf16().collect();

    unsafe {
        // Explorer's real taskbar — never Lens' own tray-host window, which shares the class name.
        let _ = (FindWindowW(PCWSTR(primary_class.as_ptr()), PCWSTR::null()), 0);
        {
            let hwnd = HWND(crate::win_tray::real_shell_tray_hwnd() as *mut _);
            if hwnd.0.is_null() && !hide && TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst) {
                // No taskbar to show (Explorer is gone, or the session is ending): it is still
                // Lens's to put back, so the journal keeps saying so and the guardian, the next
                // start or the sign-in entry finishes it (docs/FAILSAFE.md §11).
                return;
            }
            if !hwnd.0.is_null() {
                let mut turn_on = autohide_to_set(hide, user_autohide());
                // Lens turns auto-hide on: say so before it happens (guardian/autohide.rs). If
                // that can't be saved, auto-hide stays off: nothing could undo it otherwise.
                if turn_on && !user_autohide() && !crate::guardian::autohide::mark_lens_turned_on() {
                    turn_on = false;
                }
                // Toggle Windows Shell Auto-Hide state so the 48px work area is actually reclaimed on Win11
                let auto = if turn_on { ABS_AUTOHIDE as isize } else { 0 };
                if !hide {
                    // Shown first: Explorer can take a second or more over the auto-hide change
                    // below, and that was time with no bar on the screen at all.
                    post_taskbar_show(hwnd.0 as isize);
                }
                let asked = std::time::Instant::now();
                let answer = appbar_message(ABM_SETSTATE, hwnd.0 as isize, auto);
                if exiting() {
                    eprintln!("[Lens UI] The taskbar was shown; Explorer took {} ms over its auto-hide.", asked.elapsed().as_millis());
                }
                if answer.is_none() {
                    // Explorer stopped answering just now and may still apply this when it wakes.
                    note_explorer_answering(false);
                    if hide {
                        // Counted as hidden, so every way back (exit, guardian, sign-in) undoes it.
                        TASKBAR_HIDDEN_BY_LENS.store(true, Ordering::SeqCst);
                        crate::guardian::poke();
                    } else {
                        post_taskbar_show(hwnd.0 as isize);
                    }
                    return;
                }
                if !turn_on {
                    crate::guardian::autohide::clear();
                }

                if hide {
                    let _ = ShowWindowAsync(hwnd, SW_HIDE);
                    let _ = SetWindowPos(
                        hwnd,
                        HWND_BOTTOM,
                        0,
                        0,
                        0,
                        0,
                        SWP_HIDEWINDOW | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
                    );
                } else {
                    let _ = ShowWindowAsync(hwnd, SW_SHOW);
                    let _ = SetWindowPos(
                        hwnd,
                        HWND::default(),
                        0,
                        0,
                        0,
                        0,
                        SWP_SHOWWINDOW | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNCWINDOWPOS,
                    );
                }
            }
        }

        let mut prev = HWND::default();
        loop {
            match FindWindowExW(
                HWND::default(),
                prev,
                PCWSTR(secondary_class.as_ptr()),
                PCWSTR::null(),
            ) {
                Ok(hwnd) if !hwnd.0.is_null() => {
                    let _ = ShowWindowAsync(hwnd, if hide { SW_HIDE } else { SW_SHOW });
                    prev = hwnd;
                }
                _ => break,
            }
        }
    }
    TASKBAR_HIDDEN_BY_LENS.store(hide, Ordering::SeqCst);
    // The guardian's journal says so at once, so a Lens killed a moment later still gets its
    // taskbar back (guardian/mod.rs).
    crate::guardian::poke();
}

#[cfg(not(windows))]
pub fn set_native_taskbar_hidden(_hide: bool) {}

/// How long hiding or showing the desktop icons may take before Lens stops waiting for Explorer.
const ICONS_WAIT: std::time::Duration = std::time::Duration::from_millis(1500);

/// What happened to a desktop icon change.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(not(windows), allow(dead_code))]
enum IconsChange {
    /// Explorer did it.
    Done,
    /// Explorer was already not answering (or its icon view is gone): nothing was asked of it.
    NotAsked,
    /// Asked, and no answer in time: Explorer may still do it when it wakes up.
    MayStillHappen,
}

/// Pure: whether the icons count as hidden by Lens after a change. A hide that may still happen
/// counts, so every way back undoes it; a show that didn't happen leaves them Lens's to put back
/// (the desktop's own watch, the guardian or the next start does it).
fn icons_mark_after(hide: bool, was_hidden: bool, change: IconsChange) -> bool {
    match change {
        IconsChange::Done => hide,
        IconsChange::NotAsked => was_hidden,
        IconsChange::MayStillHappen => hide || was_hidden,
    }
}

/// Explorer's view of the desktop icons (`SHELLDLL_DefView`), 0 when there is none. Sends nothing.
#[cfg(windows)]
fn desktop_icon_view() -> isize {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, FindWindowExW, FindWindowW};

    let defview_cls: Vec<u16> = "SHELLDLL_DefView\0".encode_utf16().collect();
    let progman_cls: Vec<u16> = "Progman\0".encode_utf16().collect();
    unsafe {
        if let Ok(progman) = FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null()) {
            if !progman.0.is_null() {
                if let Ok(dv) = FindWindowExW(progman, HWND::default(), PCWSTR(defview_cls.as_ptr()), PCWSTR::null()) {
                    if !dv.0.is_null() {
                        return dv.0 as isize;
                    }
                }
            }
        }
        struct FindCtx {
            defview_ptr: *const u16,
            found: HWND,
        }
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            // A panic must not cross into Windows (docs/FAILSAFE.md §3).
            crate::failsafe::guard::ffi_guard("taskbar.cb", BOOL(1), || cb_guarded(hwnd, lparam))
        }

        unsafe fn cb_guarded(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut FindCtx);
            if let Ok(dv) = FindWindowExW(hwnd, HWND::default(), PCWSTR(ctx.defview_ptr), PCWSTR::null()) {
                if !dv.0.is_null() {
                    ctx.found = dv;
                    return BOOL(0);
                }
            }
            BOOL(1)
        }
        let mut ctx = FindCtx { defview_ptr: defview_cls.as_ptr(), found: HWND::default() };
        let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut _ as isize));
        ctx.found.0 as isize
    }
}

/// Hides or shows the icon list inside Explorer's view and repaints what is under it. Every call
/// waits for Explorer, so this only ever runs on a thread nobody needs
/// (`change_desktop_icons`), never on the caller's.
#[cfg(windows)]
fn change_icons_and_wait(view: isize, hide: bool) {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Gdi::{RedrawWindow, HRGN, RDW_ALLCHILDREN, RDW_ERASE, RDW_INVALIDATE, RDW_UPDATENOW};
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetAncestor, ShowWindow, GA_PARENT, SW_HIDE, SW_SHOW};
    let view = HWND(view as *mut _);
    unsafe {
        // Only the icon list (SysListView32) goes, as Windows' own "Show desktop icons" does.
        // On Windows 11 24H2 the wallpaper is drawn through SHELLDLL_DefView, so hiding the
        // whole view turned the desktop black (0.7.3 clean-PC check, Tidy desktop and Tuck
        // away). Showing puts back the view too, for one an older Lens hid.
        if !hide {
            let _ = ShowWindow(view, SW_SHOW);
        }
        let listview_cls: Vec<u16> = "SysListView32\0".encode_utf16().collect();
        if let Ok(lv) = FindWindowExW(view, HWND::default(), PCWSTR(listview_cls.as_ptr()), PCWSTR::null()) {
            if !lv.0.is_null() {
                let _ = ShowWindow(lv, if hide { SW_HIDE } else { SW_SHOW });
            }
        }
        // The view doesn't repaint the spot the list leaves by itself: a still picture of the
        // icons stayed, dead to clicks (0.7.3 clean-PC check, Tuck away). Repaint the view and
        // the window holding it (Progman or a WorkerW), wallpaper first, once the list has gone:
        // that order is why the calls wait instead of being posted.
        let repaint = RDW_INVALIDATE | RDW_ERASE | RDW_ALLCHILDREN | RDW_UPDATENOW;
        let holder = GetAncestor(view, GA_PARENT);
        if !holder.0.is_null() {
            let _ = RedrawWindow(holder, None, HRGN::default(), repaint);
        }
        let _ = RedrawWindow(view, None, HRGN::default(), repaint);
    }
}

/// Asks Explorer to hide or show the icons, waiting at most [`ICONS_WAIT`]. An Explorer that has
/// stopped answering is not asked at all (docs/SAFETY_STANDARDS.md S3).
#[cfg(windows)]
fn change_desktop_icons(hide: bool) -> IconsChange {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::IsHungAppWindow;
    let view = desktop_icon_view();
    if view == 0 || unsafe { IsHungAppWindow(HWND(view as *mut _)) }.as_bool() {
        return IconsChange::NotAsked;
    }
    match crate::failsafe::call::with_timeout("The desktop", ICONS_WAIT, move || change_icons_and_wait(view, hide)) {
        Ok(()) => IconsChange::Done,
        Err(crate::failsafe::call::CallError::Busy { .. }) => IconsChange::NotAsked,
        Err(_) => IconsChange::MayStillHappen,
    }
}

/// One desktop icon change at a time.
static ICONS_TURN: std::sync::Mutex<()> = std::sync::Mutex::new(());
/// Counts the changes asked for, so one that waited its turn gives way to a newer one.
static ICONS_ASKED: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn icons_ticket() -> u64 {
    ICONS_ASKED.fetch_add(1, Ordering::SeqCst) + 1
}

/// Hides or shows Windows' desktop icons. Never waits on Explorer for longer than [`ICONS_WAIT`].
pub fn set_desktop_icons_hidden(hide: bool) {
    change_icons_in_turn(hide, icons_ticket());
}

/// Shows them on a thread of its own. The ask counts from now: a hide asked for right after
/// still wins, whichever thread gets there first. None: no thread could start, so it ran here.
pub fn show_desktop_icons_beside() -> Option<std::thread::JoinHandle<()>> {
    let ticket = icons_ticket();
    let spawned = std::thread::Builder::new().name("lens-icons-show".into()).spawn(move || change_icons_in_turn(false, ticket));
    if spawned.is_err() {
        change_icons_in_turn(false, ticket);
    }
    spawned.ok()
}

fn change_icons_in_turn(hide: bool, ticket: u64) {
    // Bounded, like the taskbar's: a thread that panicked mid-change may still hold the turn.
    wait_for_change(&ICONS_TURN, ICONS_WAIT * 2);
    let _turn = ICONS_TURN.try_lock();
    if ICONS_ASKED.load(Ordering::SeqCst) != ticket {
        return; // a newer change was asked for and does it all
    }
    change_icons(hide);
}

#[cfg(not(windows))]
fn change_icons(_hide: bool) {}

#[cfg(windows)]
fn change_icons(hide: bool) {
    if hide && exiting() {
        return; // the desktop's watch still ticks while Lens hands everything back
    }
    let was = is_desktop_icons_hidden();
    let change = change_desktop_icons(hide);
    if change != IconsChange::Done {
        note_icons_waiting(hide, change);
    }
    let mark = icons_mark_after(hide, was, change);
    DESKTOP_ICONS_HIDDEN_BY_LENS.store(mark, Ordering::SeqCst);
    if change == IconsChange::Done || mark != was {
        crate::guardian::poke();
    }
}

/// Says at most once a minute that the desktop icons could not be changed (the desktop's own
/// watch tries twice a second).
#[cfg(windows)]
fn note_icons_waiting(hide: bool, change: IconsChange) {
    static LAST: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
    let mut last = LAST.lock().unwrap_or_else(|e| e.into_inner());
    if last.is_some_and(|t| t.elapsed() < std::time::Duration::from_secs(60)) {
        return;
    }
    *last = Some(std::time::Instant::now());
    let verb = if hide { "hide" } else { "show" };
    crate::tester::log("warn", "taskbar", &format!("the desktop icons did not {verb} yet ({change:?}): Explorer is not answering"));
}

pub fn is_desktop_icons_hidden() -> bool {
    DESKTOP_ICONS_HIDDEN_BY_LENS.load(Ordering::SeqCst)
}

/// Leaving: ask for the bar first, without waiting for anything. The screen is empty by then, and
/// each step that follows can take a second or more when Explorer is slow (5.2 s in all once on
/// CAMPTOP, 2026-12-18).
fn ask_for_taskbar_now() {
    #[cfg(windows)]
    if TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst) {
        post_taskbar_show(crate::win_tray::real_shell_tray_hwnd());
    }
}

fn restore_taskbar_if_hidden() {
    use crate::commands::power::timed_step;
    ask_for_taskbar_now();
    // The icons beside it: they never hold up the bar.
    let icons = is_desktop_icons_hidden().then(show_desktop_icons_beside).flatten();
    // A hide in flight marks the taskbar as Lens's only when it is done. Read before that, the
    // mark says "not hidden" and Quit leaves the PC without a taskbar (nightly, 2026-12-21).
    timed_step("a taskbar change under way", || wait_for_change(&ONE_AT_A_TIME, CHANGE_LIMIT));
    if TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst) {
        timed_step("the taskbar and its auto-hide", || set_native_taskbar_hidden(false));
    }
    if let Some(icons) = icons {
        // Bounded: the change itself gives up on Explorer after ICONS_WAIT.
        timed_step("the desktop icons", || drop(icons.join()));
    }
}

/// Registers a Win32 console control handler so closing the terminal or pressing Ctrl+C
/// ALWAYS restores the native Windows taskbar immediately before process termination.
#[cfg(windows)]
pub fn install_exit_restore_handler() {
    use windows::Win32::Foundation::BOOL;
    use windows::Win32::System::Console::SetConsoleCtrlHandler;

    unsafe extern "system" fn ctrl_handler(_ctrl_type: u32) -> BOOL {
        // Runs on a thread Windows creates; a panic here must not cross into it.
        crate::failsafe::guard::ffi_guard("taskbar.ctrl_handler", (), || {
            // Closing the console is the person stopping Lens, not a failed start. The taskbar
            // first, then the rest, and the guardian is told (it used to log a crash).
            crate::commands::power::restore_for_session_end("The console was closed");
        });
        BOOL(0) // allow default exit after restoring taskbar
    }

    unsafe {
        let _ = SetConsoleCtrlHandler(Some(ctrl_handler), true);
    }
}

#[cfg(not(windows))]
pub fn install_exit_restore_handler() {}

#[cfg(windows)]
pub fn set_run_on_startup(enabled: bool) -> Result<(), String> {
    use windows::core::PCWSTR;
    // A development build must never start at sign-in: it needs its dev server (B-21).
    if enabled {
        if let Some(reason) = crate::app::autostart_guard::startup_block_reason() {
            return Err(reason);
        }
    }
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegOpenKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_SET_VALUE, REG_SZ,
    };

    let subkey: Vec<u16> = "Software\\Microsoft\\Windows\\CurrentVersion\\Run\0"
        .encode_utf16()
        .collect();
    let val_name: Vec<u16> = "LensUI\0".encode_utf16().collect();

    unsafe {
        let mut hkey = HKEY::default();
        let rc = RegOpenKeyExW(
            HKEY_CURRENT_USER,
            PCWSTR(subkey.as_ptr()),
            0,
            KEY_SET_VALUE,
            &mut hkey,
        );
        if rc != windows::Win32::Foundation::ERROR_SUCCESS {
            // No Run key at all (a fresh profile) means there is nothing to remove: turning
            // startup off succeeds. Turning it on still needs the key and reports the error.
            if !enabled && rc == windows::Win32::Foundation::ERROR_FILE_NOT_FOUND {
                crate::app::autostart_guard::remove_run_entry();
                return Ok(());
            }
            return rc.ok().map_err(|e| e.to_string());
        }

        let result = if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let exe_str = format!(
                "{}\0",
                crate::app::autostart_guard::run_value_for(&exe.to_string_lossy())
            );
            let wide: Vec<u16> = exe_str.encode_utf16().collect();
            let bytes = std::slice::from_raw_parts(wide.as_ptr() as *const u8, wide.len() * 2);
            RegSetValueExW(hkey, PCWSTR(val_name.as_ptr()), 0, REG_SZ, Some(bytes))
                .ok()
                .map_err(|e| e.to_string())
        } else {
            let _ = RegDeleteValueW(hkey, PCWSTR(val_name.as_ptr()));
            Ok(())
        };

        let _ = RegCloseKey(hkey);
        if !enabled {
            // Also drop Task Manager's on/off switch for the entry.
            crate::app::autostart_guard::remove_run_entry();
        }
        result
    }
}

#[cfg(not(windows))]
pub fn set_run_on_startup(_enabled: bool) -> Result<(), String> {
    Ok(())
}

/// True when Explorer's real taskbar (primary or any secondary) is on screen.
/// Never looks at Lens's own tray-host window, which shares the primary class name.
#[cfg(windows)]
pub fn native_taskbar_visible() -> bool {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, IsWindowVisible};
    unsafe {
        let raw = crate::win_tray::real_shell_tray_hwnd();
        if raw != 0 && IsWindowVisible(HWND(raw as *mut _)).as_bool() {
            return true;
        }
        let secondary: Vec<u16> = "Shell_SecondaryTrayWnd\0".encode_utf16().collect();
        let mut prev = HWND::default();
        loop {
            match FindWindowExW(HWND::default(), prev, PCWSTR(secondary.as_ptr()), PCWSTR::null()) {
                Ok(h) if !h.0.is_null() => {
                    if IsWindowVisible(h).as_bool() {
                        return true;
                    }
                    prev = h;
                }
                _ => return false,
            }
        }
    }
}

#[cfg(not(windows))]
pub fn native_taskbar_visible() -> bool {
    false
}

/// Pure: whether the taskbar has to be changed to reach `hide`. `is_auto`: Windows' auto-hide is
/// on; `visible`: the taskbar window is shown; `by_lens`: Lens hid it in this run. A taskbar the
/// person set to auto-hide themselves is left alone when Lens shows it.
pub fn taskbar_change_needed(hide: bool, is_auto: bool, visible: bool, by_lens: bool) -> bool {
    if hide {
        !(is_auto && !visible)
    } else {
        !visible || (is_auto && by_lens)
    }
}

/// True while Lens has the native taskbar hidden (read-only; used by the self-test).
pub fn taskbar_hidden_by_lens() -> bool {
    TASKBAR_HIDDEN_BY_LENS.load(Ordering::SeqCst)
}

#[cfg(test)]
mod desktop_icons_tests {
    #[test]
    fn only_the_icon_list_is_hidden_never_the_view_that_draws_the_wallpaper() {
        // 0.7.3 clean-PC check: on Windows 11 24H2 hiding SHELLDLL_DefView blanked the wallpaper.
        let me = include_str!("win_taskbar.rs").replace("\r\n", "\n");
        let f = &me[me.find("fn change_icons_and_wait(view: isize, hide: bool)").unwrap()..];
        let f = &f[..f.find("\n}\n").unwrap()];
        assert_eq!(f.matches("ShowWindow(view,").count(), 1, "the view is never hidden");
        assert!(f.contains("if !hide {\n            let _ = ShowWindow(view, SW_SHOW);"));
        let list = "ShowWindow(lv, if hide { SW_HIDE } else { SW_SHOW })";
        // Then the desktop repaints where the icons were, or a still picture of them stays.
        let shown = f.find(list).unwrap();
        assert!(f[shown..].contains("RedrawWindow(view, None, HRGN::default(), repaint)"));
    }
}

#[cfg(test)]
mod change_tests {
    use super::taskbar_change_needed;

    #[test]
    fn an_already_hidden_taskbar_is_not_hidden_again() {
        assert!(!taskbar_change_needed(true, true, false, false), "handed over hidden by the old Lens");
        assert!(taskbar_change_needed(true, false, true, false));
        assert!(taskbar_change_needed(true, true, true, false), "auto-hide on but the bar showing");
    }

    #[test]
    fn a_shown_taskbar_is_left_alone_and_the_persons_auto_hide_kept() {
        assert!(!taskbar_change_needed(false, false, true, false));
        assert!(!taskbar_change_needed(false, true, true, false), "their own auto-hide setting");
        assert!(taskbar_change_needed(false, true, true, true), "Lens's auto-hide is undone");
        assert!(taskbar_change_needed(false, true, false, false), "hidden window: show it");
    }
}

#[cfg(test)]
mod autohide_tests {
    use super::*;

    #[test]
    fn the_persons_own_auto_hide_comes_back_with_the_taskbar() {
        assert!(autohide_to_set(true, false) && autohide_to_set(true, true), "hiding always uses auto-hide");
        assert!(!autohide_to_set(false, false), "Lens's auto-hide is undone");
        assert!(autohide_to_set(false, true), "the person's auto-hide is kept");
        // Remembered on the first hide only, and used when the taskbar is given back.
        let me = include_str!("win_taskbar.rs");
        let hide = &me[me.find("pub fn set_native_taskbar_hidden(hide: bool)").unwrap()..];
        let hide = &hide[..hide.find("pub fn set_desktop_icons_hidden").unwrap()];
        assert!(hide.contains("if hide && !by_lens {") && hide.contains("person_autohide(is_auto, mine)"));
        assert!(hide.contains("autohide_to_set(hide, user_autohide())"));
        // The marker: written before Lens turns auto-hide on, cleared when it turns it off, and
        // a taskbar that could not be shown stays Lens's to put back (guardian/autohide.rs).
        let mark = hide.find("mark_lens_turned_on()").unwrap();
        assert!(mark < hide.find("appbar_message(ABM_SETSTATE").unwrap());
        assert!(hide.contains("if !turn_on {") && hide.contains("autohide::clear()"));
        assert!(hide.find("hwnd.0.is_null() && !hide").unwrap() < hide.rfind("TASKBAR_HIDDEN_BY_LENS.store(hide").unwrap());
    }
}

#[cfg(test)]
mod peek_tests {
    use super::*;

    #[test]
    fn a_peek_keeps_the_taskbar_shown_for_as_long_as_asked() {
        assert!(!peek_holds(5, 0), "no peek");
        assert!(peek_holds(5, 8_000) && !peek_holds(8_000, 8_000), "held until its end, not after");
        // The hide refuses during a peek, and the peek command holds before it shows and lets
        // go before it hides.
        let me = include_str!("win_taskbar.rs");
        let hide = &me[me.find("pub fn set_native_taskbar_hidden(hide: bool)").unwrap()..];
        assert!(hide[..hide.find("unsafe {").unwrap()].contains("if hide && peeking()"));
        let cmd = include_str!("commands/surfaces.rs");
        let peek = &cmd[cmd.find("pub(crate) fn peek_native_taskbar_cmd").unwrap()..];
        let peek = &peek[..peek.find("\n}").unwrap()];
        let at = |s: &str| peek.find(s).unwrap_or_else(|| panic!("{s} is in the peek"));
        assert!(at("begin_peek(") < at("set_native_taskbar_hidden(false)"));
        assert!(at("end_peek()") < at("set_native_taskbar_hidden(true)"));
    }
}

#[cfg(test)]
mod exit_tests {
    #[test]
    fn an_exit_waits_for_a_hide_in_flight_but_not_for_good() {
        use std::time::Duration;
        let lock = std::sync::Arc::new(std::sync::Mutex::new(()));
        assert!(super::wait_for_change(&lock, Duration::ZERO), "nothing running: no wait");
        let held = lock.lock().unwrap();
        assert!(!super::wait_for_change(&lock, Duration::from_millis(20)), "never waits for good");
        let other = lock.clone();
        let waiter = std::thread::spawn(move || super::wait_for_change(&other, Duration::from_secs(10)));
        std::thread::sleep(Duration::from_millis(20));
        drop(held);
        assert!(waiter.join().unwrap(), "carries on once the change is done");
        // The exit latches first, then waits, then reads the mark: no later hide can start.
        let me = include_str!("win_taskbar.rs");
        let restore = &me[me.find("\nfn restore_taskbar_if_hidden").unwrap()..];
        let at = |s: &str| restore.find(s).unwrap();
        assert!(at("wait_for_change(&ONE_AT_A_TIME") < at("TASKBAR_HIDDEN_BY_LENS.load"));
    }

    #[test]
    fn icons_that_may_still_go_count_as_hidden() {
        use super::{icons_mark_after, IconsChange::*};
        assert!(icons_mark_after(true, false, Done) && !icons_mark_after(false, true, Done));
        // Explorer frozen: nothing was asked, so nothing changed.
        assert!(!icons_mark_after(true, false, NotAsked) && icons_mark_after(false, true, NotAsked));
        // Asked and no answer: a hide may still land, and a show is still owed.
        assert!(icons_mark_after(true, false, MayStillHappen) && icons_mark_after(false, true, MayStillHappen));
        assert!(!icons_mark_after(false, false, MayStillHappen));
    }

    #[test]
    fn nothing_waits_on_explorer_for_the_icons_without_a_limit() {
        // The calls that wait live in one function, reached only through the time limit.
        let me = include_str!("win_taskbar.rs").replace("\r\n", "\n");
        let code = &me[..me.find("mod desktop_icons_tests").unwrap()];
        let ask = &code[code.find("fn change_desktop_icons(hide: bool)").unwrap()..];
        let ask = &ask[..ask.find("\n}\n").unwrap()];
        assert!(ask.contains("IsHungAppWindow") && ask.contains("with_timeout(\"The desktop\", ICONS_WAIT"));
        assert_eq!(code.matches("change_icons_and_wait(").count(), 2, "its definition and the one bounded call");
    }

    #[test]
    fn every_exit_path_latches_the_restore() {
        // B-132: Quit restored the taskbar while the watcher (and the tray peek) could still hide it
        // again before the process ended. Every exit path must use the latching restore.
        let lib = include_str!("lib.rs");
        let power = include_str!("commands/power.rs");
        let me = include_str!("win_taskbar.rs");
        let exit = &lib[lib.find("RunEvent::Exit = event").unwrap()..];
        assert!(exit[..exit.find("});").unwrap()].contains("restore_taskbar_for_exit()"));
        let quit = &power[power.find("fn restore_before_exit").unwrap()..];
        assert!(quit[..quit.find("\n}").unwrap()].contains("win_taskbar::restore_taskbar_for_exit"));
        let end = &power[power.find("fn restore_for_session_end").unwrap()..];
        assert!(end[..end.find("\n}").unwrap()].contains("short_restore_steps()"));
        let short = &power[power.find("fn short_restore_steps").unwrap()..];
        assert!(short[..short.find("\n}").unwrap()].contains("win_taskbar::restore_taskbar_for_exit()"));
        let ctrl = &me[me.find("fn ctrl_handler").unwrap()..];
        assert!(ctrl[..ctrl.find("BOOL(0)").unwrap()].contains("restore_for_session_end("));
        let hide = &me[me.find("pub fn set_native_taskbar_hidden(hide: bool)").unwrap()..];
        assert!(hide[..hide.find("unsafe {").unwrap()].contains("if hide && exiting()"));
    }
}
