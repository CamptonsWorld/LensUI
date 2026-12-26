//! Night light: warms every screen through its colour table (the gamma ramp), at once, with nothing
//! drawn over the desktop.
//!
//! The table belongs to Windows and outlives the program that set it, so this file owns the whole
//! story:
//! * it goes back to normal on Quit, after a crash (the guardian, `Journal::night_light`) and with
//!   Remove all Lens changes;
//! * Windows drops it when a PC wakes, when a display is plugged in or out, and when a game sets its
//!   own. One thread puts it back, asleep unless Night light is on or on a schedule;
//! * the warmth is one value, for the switch, the slider and the schedule. It, the switch and the
//!   schedule are kept in `%APPDATA%\LensUI\night-light.json`.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Condvar, Mutex, MutexGuard};
use std::time::Duration;

const DEFAULT_WARMTH: u32 = 40;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct NightLightSchedule {
    /// "off" | "custom"
    pub mode: String,
    /// "HH:MM", local time.
    pub from: String,
    pub to: String,
    pub warmth: u32,
}

impl Default for NightLightSchedule {
    fn default() -> Self {
        Self { mode: "off".into(), from: "21:00".into(), to: "07:00".into(), warmth: DEFAULT_WARMTH }
    }
}

/// What is kept: the schedule (its `warmth` is Night light's), and whether it was on.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
struct Saved {
    #[serde(flatten)]
    schedule: NightLightSchedule,
    on: bool,
}

struct Night {
    saved: Saved,
    /// Read from the disk yet.
    loaded: bool,
    /// Changed since it was last written.
    unsaved: bool,
    /// Displays came, went or woke: the colour table has to be set again.
    screens: bool,
    /// What the schedule last asked for, so a person who flips the switch by hand keeps their choice
    /// until its next change.
    asked: Option<bool>,
}

static NIGHT: Mutex<Night> = Mutex::new(Night {
    saved: Saved { schedule: NightLightSchedule { mode: String::new(), from: String::new(), to: String::new(), warmth: DEFAULT_WARMTH }, on: false },
    loaded: false,
    unsaved: false,
    screens: false,
    asked: None,
});
static BELL: Condvar = Condvar::new();
/// The screens are warm right now because of Lens.
static WARM: AtomicBool = AtomicBool::new(false);
/// Lens is leaving: nothing warms a screen again.
static LEAVING: AtomicBool = AtomicBool::new(false);

fn path() -> std::path::PathBuf {
    crate::config::config_dir().join("night-light.json")
}

fn night() -> MutexGuard<'static, Night> {
    let mut n = NIGHT.lock().unwrap_or_else(|e| e.into_inner());
    if !n.loaded {
        n.saved = crate::keep::load(&path());
        n.saved.schedule.warmth = n.saved.schedule.warmth.clamp(1, 100);
        n.loaded = true;
    }
    n
}

/// (on, warmth 1 to 100).
pub fn state() -> (bool, u32) {
    let n = night();
    (n.saved.on, n.saved.schedule.warmth)
}

/// Whether a screen would stay warm if Lens ended now (the guardian's journal).
pub fn is_warm() -> bool {
    WARM.load(Ordering::SeqCst)
}

/// Turns Night light on or off. A `warmth` of 0 keeps the one chosen before.
pub fn set_night_light(enabled: bool, warmth: u32) -> Result<(), String> {
    let warmth = {
        let mut n = night();
        if warmth > 0 {
            n.saved.schedule.warmth = warmth.min(100);
        }
        n.saved.on = enabled;
        n.unsaved = true;
        n.saved.schedule.warmth
    };
    BELL.notify_all();
    if !paint(enabled.then_some(warmth)) && enabled {
        night().saved.on = false;
        return Err("Your screens don't take Night light from Lens. HDR and remote desktops don't allow it.".into());
    }
    Ok(())
}

/// A backup put its file back: Night light follows that one from now on.
pub fn reload() {
    {
        let mut n = NIGHT.lock().unwrap_or_else(|e| e.into_inner());
        (n.loaded, n.unsaved, n.asked) = (false, false, None);
        // The thread looks at once, also when it is busy right now.
        n.screens = true;
    }
    BELL.notify_all();
}

pub fn get_night_light_schedule() -> NightLightSchedule {
    night().saved.schedule.clone()
}

/// Sets when Night light comes on by itself. How warm is the slider's.
pub fn set_night_light_schedule(s: NightLightSchedule) -> Result<(), String> {
    if s.mode == "custom" && (hhmm(&s.from).is_none() || hhmm(&s.to).is_none()) {
        return Err("Times must look like 21:00.".into());
    }
    let saved = {
        let mut n = night();
        n.saved.schedule = NightLightSchedule { warmth: n.saved.schedule.warmth, ..s };
        n.asked = None;
        n.unsaved = false;
        n.saved.clone()
    };
    crate::keep::save(&path(), &saved)?;
    follow_schedule();
    BELL.notify_all();
    Ok(())
}

/// Minutes since midnight for "HH:MM".
pub fn hhmm(s: &str) -> Option<u32> {
    let (h, m) = s.trim().split_once(':')?;
    let (h, m): (u32, u32) = (h.parse().ok()?, m.parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

/// Whether the schedule wants night light on at `now` (minutes since midnight).
pub fn schedule_active(s: &NightLightSchedule, now: u32) -> bool {
    if s.mode != "custom" {
        return false;
    }
    let (Some(a), Some(b)) = (hhmm(&s.from), hhmm(&s.to)) else { return false };
    match a.cmp(&b) {
        std::cmp::Ordering::Equal => false,
        std::cmp::Ordering::Less => now >= a && now < b,
        std::cmp::Ordering::Greater => now >= a || now < b,
    }
}

fn local_minutes() -> u32 {
    #[cfg(windows)]
    {
        let t = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
        t.wHour as u32 * 60 + t.wMinute as u32
    }
    #[cfg(not(windows))]
    {
        0
    }
}

/// Pure: what the schedule changes now, if anything. Remembers what it asked for.
fn schedule_step(s: &NightLightSchedule, asked: &mut Option<bool>, now: u32) -> Option<bool> {
    if s.mode != "custom" {
        *asked = None;
        return None;
    }
    let want = schedule_active(s, now);
    (asked.replace(want) != Some(want)).then_some(want)
}

/// Pure: turns `n` on or off when the schedule says so, and returns what to paint then.
fn scheduled(n: &mut Night, now: u32) -> Option<Option<u32>> {
    let s = n.saved.schedule.clone();
    let on = schedule_step(&s, &mut n.asked, now).filter(|want| *want != n.saved.on)?;
    n.saved.on = on;
    n.unsaved = true;
    Some(on.then_some(s.warmth))
}

fn follow_schedule() {
    let change = scheduled(&mut night(), local_minutes());
    if let Some(warmth) = change {
        // No screen may take it right now (they are all off, or this is a remote desktop). The
        // choice stands, and the thread tries again each time it looks.
        paint(warmth);
    }
}

/// Displays were plugged in or out, or the PC woke: Windows has put the normal colours back.
/// Called from a window's message handler, so it only leaves a note.
pub fn screens_changed() {
    if let Ok(mut n) = NIGHT.try_lock() {
        n.screens = true;
    }
    BELL.notify_all();
}

/// Starts the one Night light thread. Once, at start-up.
pub fn start() {
    crate::failsafe::thread::spawn(|| {
        let (on, warmth) = state();
        if on {
            paint(Some(warmth)); // as it was left; the schedule has the last word below
        }
        loop {
            follow_schedule();
            let screens = {
                let n = night();
                // Only a schedule, a game that may set its own colours, or a screen that is still
                // to be put right needs a look now and then.
                let watch = n.saved.on || n.saved.schedule.mode == "custom" || is_warm();
                let mut n = if n.unsaved || n.screens {
                    n
                } else if watch {
                    BELL.wait_timeout(n, Duration::from_secs(60)).unwrap_or_else(|e| e.into_inner()).0
                } else {
                    BELL.wait(n).unwrap_or_else(|e| e.into_inner())
                };
                std::mem::take(&mut n.screens)
            };
            if LEAVING.load(Ordering::SeqCst) {
                return;
            }
            // A dragged slider sends many values and a display settles in steps: once, after them.
            std::thread::sleep(Duration::from_millis(1_200));
            save_if_needed();
            let (on, warmth) = state();
            if on && !is_painted(warmth) {
                paint(Some(warmth));
            } else if !on && is_warm() {
                paint(None);
            }
            if screens && on {
                std::thread::sleep(Duration::from_secs(4)); // some drivers set theirs late
                let (on, warmth) = state();
                if on && !is_painted(warmth) {
                    paint(Some(warmth));
                }
            }
        }
    });
}

fn save_if_needed() {
    let saved = {
        let mut n = night();
        if !std::mem::take(&mut n.unsaved) {
            return;
        }
        n.saved.clone()
    };
    let _ = crate::keep::save(&path(), &saved);
}

/// Lens is leaving, or crashed: normal colours on every screen Lens warmed. Night light is still on
/// for the next start, like Windows' own.
pub fn shutdown() {
    LEAVING.store(true, Ordering::SeqCst);
    BELL.notify_all();
    if is_warm() {
        put_back();
    }
    // Never waits here: a crashed thread may hold the lock.
    let saved = NIGHT.try_lock().ok().filter(|n| n.loaded && n.unsaved).map(|n| n.saved.clone());
    if let Some(saved) = saved {
        let _ = crate::keep::save(&path(), &saved);
    }
}

/// Remove all Lens changes: normal colours, off, and no schedule.
pub fn remove() -> Result<String, String> {
    let was = {
        let mut n = night();
        let was = std::mem::take(&mut n.saved.on);
        n.saved.schedule.mode = "off".into();
        n.unsaved = false;
        n.asked = None;
        if path().exists() {
            crate::keep::save(&path(), &n.saved)?;
        }
        was
    };
    if was || is_warm() {
        put_back();
        return Ok("Off, and the screens are back to their normal colours.".into());
    }
    Ok("Night light was off.".into())
}

// ------------------------------------------------------------------------------- the colour table

type Ramp = [[u16; 256]; 3];

/// Red, green and blue at `warmth` percent (0 is Windows' normal table). Blue never drops by more
/// than half: Windows refuses a table further than that from normal, and shows no change at all.
fn ramp(warmth: u32) -> Ramp {
    let f = warmth.min(100) as f32 / 100.0;
    let keep = [1.0, 1.0 - f * 0.22, 1.0 - f * 0.5];
    std::array::from_fn(|c| std::array::from_fn(|i| (i as f32 * 256.0 * keep[c]) as u16))
}

/// `Some(warmth)` warms every screen, `None` puts the normal table back. Returns whether a screen
/// took it (none does while they are all off).
fn paint(warmth: Option<u32>) -> bool {
    if warmth.is_some() && LEAVING.load(Ordering::SeqCst) {
        return true;
    }
    let before = is_warm();
    // Before the screens change, so a crash in between is still put right.
    if warmth.is_some() {
        WARM.store(true, Ordering::SeqCst);
        crate::guardian::poke();
    }
    let took = set_ramps(&ramp(warmth.unwrap_or(0)));
    WARM.store(warm_after(before, warmth.is_some(), took), Ordering::SeqCst);
    crate::guardian::poke();
    took
}

/// Pure: whether the screens are warm because of Lens after a try at warming them (`warm`) or at
/// the normal colours. A try no screen took changes nothing.
fn warm_after(before: bool, warm: bool, took: bool) -> bool {
    if took { warm } else { before }
}

/// The normal colour table on every screen. Also run by the guardian, for a Lens that crashed.
pub fn put_back() {
    set_ramps(&ramp(0));
    WARM.store(false, Ordering::SeqCst);
}

/// Whether every screen that takes a colour table still has Lens's.
fn is_painted(warmth: u32) -> bool {
    #[cfg(windows)]
    {
        let want = ramp(warmth);
        // Drivers round the values: compare the end of the blue curve, where warmth shows most.
        let near = |a: u16, b: u16| a.abs_diff(b) < 0x400;
        let mut same = true;
        win::each_screen(|dc| {
            if let Some(now) = win::read(dc) {
                same &= near(now[2][255], want[2][255]) && near(now[2][128], want[2][128]);
            }
        });
        same
    }
    #[cfg(not(windows))]
    {
        let _ = warmth;
        true
    }
}

/// Returns whether at least one screen took it.
fn set_ramps(r: &Ramp) -> bool {
    #[cfg(windows)]
    {
        let mut any = false;
        win::each_screen(|dc| any |= win::write(dc, r));
        any
    }
    #[cfg(not(windows))]
    {
        let _ = r;
        true
    }
}

#[cfg(windows)]
mod win {
    use super::Ramp;
    use windows::core::{w, PCWSTR};
    use windows::Win32::Graphics::Gdi::{CreateDCW, DeleteDC, EnumDisplayDevicesW, DISPLAY_DEVICEW, DISPLAY_DEVICE_ATTACHED_TO_DESKTOP, HDC};
    use windows::Win32::UI::ColorSystem::{GetDeviceGammaRamp, SetDeviceGammaRamp};

    /// Each display has a table of its own: `GetDC(None)` reaches the main one only.
    pub fn each_screen(mut f: impl FnMut(HDC)) {
        for i in 0..32 {
            let mut d = DISPLAY_DEVICEW { cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
            if !unsafe { EnumDisplayDevicesW(PCWSTR::null(), i, &mut d, 0) }.as_bool() {
                break;
            }
            if d.StateFlags & DISPLAY_DEVICE_ATTACHED_TO_DESKTOP == 0 {
                continue;
            }
            let dc = unsafe { CreateDCW(w!("DISPLAY"), PCWSTR(d.DeviceName.as_ptr()), PCWSTR::null(), None) };
            if !dc.is_invalid() {
                f(dc);
                let _ = unsafe { DeleteDC(dc) };
            }
        }
    }

    pub fn write(dc: HDC, r: &Ramp) -> bool {
        unsafe { SetDeviceGammaRamp(dc, r.as_ptr().cast()) }.as_bool()
    }

    pub fn read(dc: HDC) -> Option<Ramp> {
        let mut r: Ramp = [[0; 256]; 3];
        unsafe { GetDeviceGammaRamp(dc, r.as_mut_ptr().cast()) }.as_bool().then_some(r)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sched(from: &str, to: &str) -> NightLightSchedule {
        NightLightSchedule { mode: "custom".into(), from: from.into(), to: to.into(), warmth: 50 }
    }

    #[test]
    fn schedule_windows() {
        let s = sched("21:00", "07:00");
        assert!(schedule_active(&s, 22 * 60));
        assert!(schedule_active(&s, 3 * 60));
        assert!(!schedule_active(&s, 12 * 60));
        assert!(!schedule_active(&s, 7 * 60));
        let d = sched("13:30", "14:00");
        assert!(schedule_active(&d, 13 * 60 + 45));
        assert!(!schedule_active(&d, 14 * 60));
        assert!(!schedule_active(&NightLightSchedule::default(), 22 * 60));
        assert!(!schedule_active(&sched("x", "07:00"), 22 * 60));
        assert_eq!(hhmm("07:05"), Some(425));
        assert_eq!(hhmm("24:00"), None);
    }

    #[test]
    fn the_schedule_acts_on_its_own_changes_only() {
        let (s, mut asked) = (sched("21:00", "07:00"), None);
        assert_eq!(schedule_step(&s, &mut asked, 20 * 60), Some(false), "the first look");
        assert_eq!(schedule_step(&s, &mut asked, 20 * 60 + 30), None);
        assert_eq!(schedule_step(&s, &mut asked, 21 * 60), Some(true));
        assert_eq!(schedule_step(&s, &mut asked, 22 * 60), None, "switched off by hand at ten: it stays off");
        assert_eq!(schedule_step(&s, &mut asked, 7 * 60), Some(false));
        assert_eq!(schedule_step(&NightLightSchedule::default(), &mut asked, 22 * 60), None);
        assert_eq!(asked, None);
    }

    #[test]
    fn a_schedule_no_screen_takes_yet_is_tried_again() {
        let saved = Saved { schedule: sched("21:00", "07:00"), on: false };
        let mut n = Night { saved, loaded: true, unsaved: false, screens: false, asked: Some(false) };
        assert_eq!(scheduled(&mut n, 21 * 60), Some(Some(50)));
        assert!(n.saved.on && n.unsaved, "on for the night, whatever the screens say at nine");
        assert_eq!(scheduled(&mut n, 21 * 60 + 1), None, "from here on the thread paints what is on");
        assert_eq!(scheduled(&mut n, 7 * 60), Some(None));
        assert!(!n.saved.on);
        // Asleep at seven: the screens are still warm, so the thread looks again.
        assert!(warm_after(true, false, false));
        assert!(!warm_after(true, false, true));
        assert!(!warm_after(false, true, false), "a screen that never takes it isn't waited for");
        assert!(warm_after(false, true, true));
    }

    #[test]
    fn every_warmth_is_one_windows_accepts() {
        assert_eq!(ramp(0)[2][255], 255 * 256, "0 is the normal table");
        for w in 0..=100 {
            for (c, line) in ramp(w).iter().enumerate() {
                for (i, v) in line.iter().enumerate() {
                    assert!((i as i32 * 256 - i32::from(*v)).abs() <= 0x8000, "{w}% channel {c} at {i}");
                }
            }
        }
        assert!(ramp(80)[2][200] < ramp(20)[2][200], "warmer means less blue");
        assert_eq!(ramp(80)[0], ramp(0)[0], "red stays");
    }

    #[test]
    fn a_file_from_before_still_reads_and_the_warmth_is_one_value() {
        let old: Saved = serde_json::from_str(r#"{ "mode": "custom", "from": "20:00", "to": "06:00", "warmth": 50 }"#).unwrap();
        assert_eq!((old.on, old.schedule.warmth, old.schedule.from.as_str()), (false, 50, "20:00"));
        let text = serde_json::to_string(&Saved { on: true, ..old.clone() }).unwrap();
        assert!(text.contains(r#""on":true"#) && text.contains(r#""warmth":50"#), "{text}");
        // The page's schedule type reads the same file (settings backups do too).
        assert_eq!(serde_json::from_str::<NightLightSchedule>(&text).unwrap(), old.schedule);
    }

    #[test]
    fn it_is_put_back_however_lens_ends() {
        let power = include_str!("commands/power.rs").replace("\r\n", "\n");
        for f in ["pub(crate) fn restore_before_exit", "fn short_restore_steps"] {
            let body = &power[power.find(f).unwrap()..];
            assert!(body[..body.find("\n}\n").unwrap()].contains("win_night_light::shutdown"), "{f}");
        }
        assert!(include_str!("guardian/win.rs").contains("win_night_light::put_back()"));
        assert!(include_str!("changes.rs").contains("win_night_light::remove()"));
        assert!(include_str!("window_store.rs").contains("win_night_light::screens_changed()"));
    }
}
