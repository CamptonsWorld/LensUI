//! Backdrop can't take the desktop down (docs/FAILSAFE.md §14, "Backdrop and crashes").
//!
//! Backdrop (the live wallpaper behind the desktop icons, win_wallpaper.rs) is the heaviest thing
//! Lens draws: a WebGL scene on every screen, all day. Two ways it took the visual desktop with it
//! on CAMPTOP:
//!
//! * **Its page crashed and came back, again and again.** Lens's pages shared one renderer,
//!   so a Backdrop page that brought its renderer down took the Dock, Top Bar and desktop tab
//!   with it (they have their own since, app/page_share.rs), and the renderer watchdog reloaded
//!   the Backdrop at once, into the same crash. Meanwhile the dead page stayed behind the icons as
//!   a blank layer.
//! * **The PC ran out of memory.** 2026-12-15 12:06: `memory allocation of 4429408 bytes failed`,
//!   and Lens aborted (0xC0000409) with Backdrop drawing on three screens.
//!
//! So Backdrop is *held* (taken off every screen, its windows closed so their memory goes back,
//! the Windows wallpaper showing) when:
//!
//! * a Backdrop page fails ([`page_failed`]). It comes back after [`RETRY_AFTER`]; a second
//!   failure within [`STRIKE_WINDOW`] waits longer; the third holds it for the rest of this run
//!   and says so once. The person's setting is never changed: the next start tries again.
//! * the PC is short of memory ([`memory_step`]): under [`DROP_BELOW_MB`] of commit left. It
//!   comes back once [`BACK_ABOVE_MB`] have been free for [`BACK_AFTER`].
//!
//! Everything here runs on the wallpaper pause monitor's thread (once a second) or in a
//! `ProcessFailed` handler; it only flips state. The sync that closes or builds the windows runs
//! on the wallpaper thread (`sync_wallpaper_soon`).

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;

/// How long a failed Backdrop stays off before it is built again (first, second failure).
pub(crate) const RETRY_AFTER: [Duration; 2] = [Duration::from_secs(10), Duration::from_secs(60)];
/// Failures this close together count toward holding Backdrop off for the run.
pub(crate) const STRIKE_WINDOW: Duration = Duration::from_secs(15 * 60);
/// The failure that holds Backdrop off for the rest of the run.
pub(crate) const STRIKES_OFF: usize = 3;
/// Commit left (MB) under which Backdrop's windows are closed.
pub(crate) const DROP_BELOW_MB: u64 = 1536;
/// Commit left (MB) that must be free, for [`BACK_AFTER`], before Backdrop comes back.
pub(crate) const BACK_ABOVE_MB: u64 = 3072;
pub(crate) const BACK_AFTER: Duration = Duration::from_secs(60);
/// How often memory is read (the monitor ticks every second).
const MEMORY_EVERY_TICKS: u32 = 5;

/// Why Backdrop is off right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Hold {
    /// A page failed; it comes back at `until_ms` (None: not this run).
    Crashed { until_ms: Option<u64> },
    /// The PC is short of memory.
    LowMemory,
}

/// What a Backdrop page failure leads to. Pure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CrashStep {
    RetryAfter(Duration),
    OffForThisRun,
}

/// Pure: `strikes` are the times (ms) of earlier failures, `now_ms` this one. Returns what to do
/// and the strikes to keep (the ones inside the window, this one included).
pub(crate) fn crash_step(strikes: &[u64], now_ms: u64) -> (CrashStep, Vec<u64>) {
    let window = STRIKE_WINDOW.as_millis() as u64;
    let mut kept: Vec<u64> = strikes.iter().copied().filter(|t| now_ms.saturating_sub(*t) < window).collect();
    kept.push(now_ms);
    let step = match kept.len() {
        n if n >= STRIKES_OFF => CrashStep::OffForThisRun,
        n => CrashStep::RetryAfter(RETRY_AFTER[(n - 1).min(RETRY_AFTER.len() - 1)]),
    };
    (step, kept)
}

/// What the memory check decides. Pure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum MemoryStep {
    Nothing,
    /// Close Backdrop now.
    Drop,
    /// Bring it back.
    Back,
}

/// Pure: `free_mb`: commit the PC has left; `held`: Backdrop is held for memory now;
/// `plenty_for`: how long `free_mb` has been over [`BACK_ABOVE_MB`] (None: it isn't now).
pub(crate) fn memory_step(free_mb: u64, held: bool, plenty_for: Option<Duration>) -> MemoryStep {
    if !held && free_mb < DROP_BELOW_MB {
        MemoryStep::Drop
    } else if held && free_mb >= BACK_ABOVE_MB && plenty_for.is_some_and(|d| d >= BACK_AFTER) {
        MemoryStep::Back
    } else {
        MemoryStep::Nothing
    }
}

/// Pure: whether a window label is one of Backdrop's ("wallpaper", "wallpaper-<screen>").
pub(crate) fn is_backdrop_label(label: &str) -> bool {
    label == "wallpaper" || crate::commands::wallpaper::is_extra_wallpaper(label)
}

/// Commit (MB) Backdrop needs before its windows are built. Pure.
///
/// A page or a picture is read whole into Lens's own memory once per screen, and copied on its way
/// to the page (`file_mb`: its size; a video is read in small parts and counts as 0). When such a
/// read fails Windows ends Lens, so there must be room for it on top of the everyday mark.
pub(crate) fn room_needed_mb(file_mb: u64, screens: usize) -> u64 {
    DROP_BELOW_MB + file_mb.saturating_mul(3).saturating_mul(screens.max(1) as u64)
}

/// Before Backdrop is built, or shows another file: holds it for memory when there isn't room.
/// The check in [`tick`] comes every few seconds and only after a first build.
pub(crate) fn check_room(file_bytes: u64, screens: usize) {
    let Some(free) = commit_free_mb() else { return };
    let need = room_needed_mb(file_bytes.div_ceil(1024 * 1024), screens);
    let mut s = state();
    if free >= need || s.hold.is_some() {
        return;
    }
    s.hold = Some(Hold::LowMemory);
    s.plenty_since_ms = None;
    drop(s);
    eprintln!("[Lens Wallpaper] The PC has {free} MB of memory left and this Backdrop needs {need} MB; it waits until more is free.");
    crate::tester::log("warn", "wallpaper", &format!("Backdrop not built: {free} MB of commit left, {need} MB needed"));
    say_low_memory();
}

fn say_low_memory() {
    crate::failsafe::notify_once(
        "backdrop-low-memory",
        "info",
        "Your PC is low on memory, so Backdrop is resting and the Windows wallpaper is showing. It comes back by itself when memory frees up.",
    );
}

/// Windows is short of memory right now (under [`DROP_BELOW_MB`], until [`BACK_ABOVE_MB`] is free).
static SHORT: AtomicBool = AtomicBool::new(false);

/// True while the PC is short of memory: Lens Browser rests its hidden tabs sooner.
pub(crate) fn memory_short() -> bool {
    SHORT.load(Ordering::SeqCst)
}

/// Pure: whether the PC counts as short of memory with `free_mb` left, given what it counted as
/// (`short`): the gap between the two marks keeps it from flipping back and forth.
pub(crate) fn still_short(short: bool, free_mb: u64) -> bool {
    if short { free_mb < BACK_ABOVE_MB } else { free_mb < DROP_BELOW_MB }
}

/// Memory just ran short: what Lens keeps only to be quick goes back to Windows. Everything here is
/// read or made again when it is needed. Off the monitor's thread: a big map takes a while to free.
fn give_memory_back(free_mb: u64) {
    let _ = std::thread::Builder::new().name("lens-memory-relief".into()).spawn(move || {
        crate::snip::service::trim_snips();
        crate::win_windows::forget_icons();
        if !crate::commands::cleaner::window_open() {
            crate::commands::cleaner::forget_maps();
        }
        eprintln!("[Lens UI] The PC has {free_mb} MB of memory left; Lens let go of older snips, icons and drive maps.");
    });
}

struct State {
    hold: Option<Hold>,
    strikes: Vec<u64>,
    plenty_since_ms: Option<u64>,
    ticks: u32,
}

static STATE: Mutex<State> = Mutex::new(State { hold: None, strikes: Vec::new(), plenty_since_ms: None, ticks: 0 });
/// The hold changed and the wallpaper must be synced (closed or built) on the next tick.
static CHANGED: AtomicBool = AtomicBool::new(false);

fn state() -> std::sync::MutexGuard<'static, State> {
    STATE.lock().unwrap_or_else(|e| e.into_inner())
}

fn now_ms() -> u64 {
    static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
    START.get_or_init(std::time::Instant::now).elapsed().as_millis() as u64
}

/// True while Backdrop is held off: no Backdrop window is built or attached.
pub(crate) fn held() -> bool {
    state().hold.is_some()
}

/// A Backdrop page's renderer failed (app/renderer.rs). Never reloads it in place: it is held,
/// and built again later by [`tick`]. Safe from a WebView2 event handler (it only flips state).
pub(crate) fn page_failed(label: &str, kind: i32) {
    let now = now_ms();
    let mut s = state();
    // Every Backdrop window reports the same failure (one renderer): count it once.
    if s.strikes.last().is_some_and(|t| now.saturating_sub(*t) < 2_000) {
        return;
    }
    let (step, kept) = crash_step(&s.strikes, now);
    s.strikes = kept;
    let strike = s.strikes.len();
    // A memory hold stays a memory hold (it is lifted by memory, not by time).
    if s.hold != Some(Hold::LowMemory) {
        s.hold = Some(Hold::Crashed {
            until_ms: match step {
                CrashStep::RetryAfter(d) => Some(now + d.as_millis() as u64),
                CrashStep::OffForThisRun => None,
            },
        });
    }
    drop(s);
    CHANGED.store(true, Ordering::SeqCst);
    match step {
        CrashStep::RetryAfter(d) => {
            eprintln!(
                "[Lens Wallpaper] The Backdrop page ({label}) failed (kind {kind}, {strike} in {} min); the Windows wallpaper shows and Backdrop comes back in {} s.",
                STRIKE_WINDOW.as_secs() / 60,
                d.as_secs()
            );
        }
        CrashStep::OffForThisRun => {
            eprintln!("[Lens Wallpaper] The Backdrop page ({label}) failed {strike} times in {} min; Backdrop stays off until Lens starts again.", STRIKE_WINDOW.as_secs() / 60);
            crate::failsafe::notify_once(
                "backdrop-off-crashes",
                "error",
                "Backdrop kept failing, so Lens turned it off until the next start and your Windows wallpaper is showing. Your Backdrop settings are unchanged.",
            );
        }
    }
    crate::tester::log("error", "wallpaper", &format!("Backdrop page {label} failed (kind {kind}), strike {strike}"));
}

/// Once a second, from the wallpaper pause monitor. Lifts a crash hold whose time is up and checks
/// memory every few ticks. True when Backdrop must be synced now (closed or built again).
pub(crate) fn tick(backdrop_on: bool) -> bool {
    let now = now_ms();
    let mut s = state();
    if let Some(Hold::Crashed { until_ms: Some(until) }) = s.hold {
        if now >= until {
            s.hold = None;
            eprintln!("[Lens Wallpaper] Bringing Backdrop back after its page failed.");
            CHANGED.store(true, Ordering::SeqCst);
        }
    }
    s.ticks = s.ticks.wrapping_add(1);
    let free = if s.ticks.is_multiple_of(MEMORY_EVERY_TICKS) { commit_free_mb() } else { None };
    if let Some(free) = free {
        let short = memory_short();
        SHORT.store(still_short(short, free), Ordering::SeqCst);
        if !short && memory_short() {
            give_memory_back(free);
        }
    }
    if backdrop_on || s.hold == Some(Hold::LowMemory) {
        if let Some(free) = free {
            let held_for_memory = s.hold == Some(Hold::LowMemory);
            if free >= BACK_ABOVE_MB {
                s.plenty_since_ms.get_or_insert(now);
            } else {
                s.plenty_since_ms = None;
            }
            let plenty_for = s.plenty_since_ms.map(|t| Duration::from_millis(now.saturating_sub(t)));
            match memory_step(free, held_for_memory, plenty_for) {
                MemoryStep::Drop => {
                    s.hold = Some(Hold::LowMemory);
                    CHANGED.store(true, Ordering::SeqCst);
                    eprintln!("[Lens Wallpaper] The PC has {free} MB of memory left; Backdrop is closed until more is free.");
                    crate::tester::log("warn", "wallpaper", &format!("Backdrop closed: {free} MB of commit left"));
                    say_low_memory();
                }
                MemoryStep::Back => {
                    // A crash hold that came meanwhile still waits for its own time.
                    s.hold = None;
                    CHANGED.store(true, Ordering::SeqCst);
                    eprintln!("[Lens Wallpaper] {free} MB of memory free again; Backdrop is back.");
                }
                MemoryStep::Nothing => {}
            }
        }
    }
    drop(s);
    CHANGED.swap(false, Ordering::SeqCst)
}

/// Commit the PC has left (MB): what a new allocation can still get, the limit Lens hit when it
/// aborted. None when Windows does not say.
/// Commit (memory Windows can still hand out, RAM plus page file) left, in MB. `None` when it
/// can't be read. Read by the renderer watchdog, the load guard and the guardian too.
#[cfg(windows)]
pub(crate) fn commit_free_mb() -> Option<u64> {
    #[repr(C)]
    struct MemoryStatusEx {
        length: u32,
        memory_load: u32,
        total_phys: u64,
        avail_phys: u64,
        total_page_file: u64,
        avail_page_file: u64,
        total_virtual: u64,
        avail_virtual: u64,
        avail_extended_virtual: u64,
    }
    #[link(name = "kernel32")]
    extern "system" {
        #[link_name = "GlobalMemoryStatusEx"]
        fn bg_GlobalMemoryStatusEx(status: *mut MemoryStatusEx) -> i32;
    }
    let mut m = MemoryStatusEx {
        length: std::mem::size_of::<MemoryStatusEx>() as u32,
        memory_load: 0,
        total_phys: 0,
        avail_phys: 0,
        total_page_file: 0,
        avail_page_file: 0,
        total_virtual: 0,
        avail_virtual: 0,
        avail_extended_virtual: 0,
    };
    // SAFETY: a plain query into a struct of the documented size.
    let ok = unsafe { bg_GlobalMemoryStatusEx(&mut m) } != 0;
    (ok && m.total_page_file > 0).then(|| m.avail_page_file / (1024 * 1024))
}

#[cfg(not(windows))]
pub(crate) fn commit_free_mb() -> Option<u64> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    const MIN: u64 = 60_000;

    #[test]
    fn a_failed_backdrop_comes_back_later_and_stays_off_after_three() {
        let (step, s) = crash_step(&[], 0);
        assert_eq!(step, CrashStep::RetryAfter(RETRY_AFTER[0]));
        let (step, s) = crash_step(&s, 2 * MIN);
        assert_eq!(step, CrashStep::RetryAfter(RETRY_AFTER[1]), "the second one waits longer");
        let (step, _) = crash_step(&s, 4 * MIN);
        assert_eq!(step, CrashStep::OffForThisRun);
    }

    #[test]
    fn short_of_memory_lasts_until_there_is_plenty() {
        assert!(!still_short(false, DROP_BELOW_MB));
        assert!(still_short(false, DROP_BELOW_MB - 1));
        assert!(still_short(true, DROP_BELOW_MB + 500), "a little more is not plenty");
        assert!(!still_short(true, BACK_ABOVE_MB));
    }

    #[test]
    fn failures_far_apart_never_hold_it_off_for_good() {
        let mut s = Vec::new();
        for i in 0..6u64 {
            let (step, kept) = crash_step(&s, i * 20 * MIN);
            assert_eq!(step, CrashStep::RetryAfter(RETRY_AFTER[0]), "failure {i}");
            s = kept;
        }
        assert_eq!(s.len(), 1, "old strikes are dropped");
    }

    #[test]
    fn low_memory_closes_backdrop_and_plenty_brings_it_back() {
        assert_eq!(memory_step(8000, false, None), MemoryStep::Nothing);
        assert_eq!(memory_step(DROP_BELOW_MB - 1, false, None), MemoryStep::Drop);
        assert_eq!(memory_step(500, true, None), MemoryStep::Nothing, "once held, not dropped again");
        assert_eq!(memory_step(2500, true, None), MemoryStep::Nothing, "between the marks: stays held");
        assert_eq!(memory_step(BACK_ABOVE_MB, true, Some(Duration::from_secs(10))), MemoryStep::Nothing, "plenty, but not for long");
        assert_eq!(memory_step(BACK_ABOVE_MB, true, Some(BACK_AFTER)), MemoryStep::Back);
        assert!(DROP_BELOW_MB < BACK_ABOVE_MB, "a gap, so it never flaps");
    }

    #[test]
    fn a_big_wallpaper_needs_more_room_on_more_screens() {
        assert_eq!(room_needed_mb(0, 3), DROP_BELOW_MB, "a scene or a video: the everyday mark");
        // CAMPTOP: a 43 MB page on three screens.
        assert_eq!(room_needed_mb(43, 3), DROP_BELOW_MB + 387);
        assert!(room_needed_mb(43, 1) < room_needed_mb(43, 2));
        assert_eq!(room_needed_mb(43, 0), room_needed_mb(43, 1));
        // Asked before the start-up build and before every sync.
        let sync = include_str!("commands/wallpaper.rs");
        let body = &sync[sync.find("pub(crate) fn sync_wallpaper(app").unwrap()..];
        assert!(body.find("has_room(app, &state)").unwrap() < body.find("build_main_wallpaper(app)").unwrap());
        assert!(include_str!("app/setup.rs").contains("commands::wallpaper::has_room(&handle"));
    }

    #[test]
    fn only_backdrop_windows_count() {
        assert!(is_backdrop_label("wallpaper"));
        assert!(is_backdrop_label("wallpaper-1920_0"));
        assert!(!is_backdrop_label("dock"));
        assert!(!is_backdrop_label("wallpaper-switcher"));
    }

    #[test]
    fn a_backdrop_failure_is_held_not_reloaded() {
        let renderer = include_str!("app/renderer.rs");
        let body = &renderer[renderer.find("pub(crate) fn on_failure").unwrap()..];
        let hook = body.find("backdrop_guard::page_failed").expect("Backdrop pages go to the guard");
        assert!(hook < body.find("loadguard::browser_gone").unwrap(), "before anything reloads");
        let sync = include_str!("commands/wallpaper.rs");
        assert!(sync.matches("backdrop_guard::held()").count() >= 2, "the main window and the other screens' both obey the hold");
        let monitor = include_str!("win_wallpaper.rs");
        assert!(monitor.contains("crate::backdrop_guard::tick("));
    }
}
