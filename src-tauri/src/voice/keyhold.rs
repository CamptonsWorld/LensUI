//! Hold-to-talk on a single key (Right Ctrl / Right Alt), which global shortcuts can't do.
//!
//! A keyboard claim on the input service (`input.rs`), held only while voice is on with a
//! single-key hold, that:
//! * looks only at the chosen key, Esc (while listening) and "some other key went down while
//!   the hold key is held" (to tell chords like Right Ctrl+C apart). It never records or
//!   forwards which other key it was;
//! * never blocks or swallows a key (Right Ctrl still works as Ctrl);
//! * ignores injected keys (Lens's own typing);
//! * hands decisions to a worker thread, so the hook returns immediately: it never starts a
//!   thread itself (one long-lived timer thread waits out each press's start delay), and a
//!   poisoned lock can't switch the feature off until restart (stability audit H9).
//! No DLL is injected into any process.

use super::hold::{Hold, HoldOut};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

pub const VK_RCONTROL: u32 = 0xA3;
pub const VK_RMENU: u32 = 0xA5;
const VK_ESCAPE: u32 = 0x1B;

/// Hotkey names that mean "hold this one key".
pub fn single_key(name: &str) -> Option<u32> {
    match name.trim().to_lowercase().replace([' ', '-', '_'], "").as_str() {
        "rightctrl" | "rctrl" | "rightcontrol" => Some(VK_RCONTROL),
        "rightalt" | "ralt" | "altgr" => Some(VK_RMENU),
        _ => None,
    }
}

static TARGET: AtomicU32 = AtomicU32::new(0);

/// The press state. Never poisoned for good: a panic while it was held (the input guard catches
/// panics in the hook) used to make every later `lock()` fail, and hold-to-talk stayed dead.
fn hold() -> MutexGuard<'static, Hold> {
    hold_cell().lock().unwrap_or_else(|e| e.into_inner())
}

fn hold_cell() -> &'static Mutex<Hold> {
    static H: OnceLock<Mutex<Hold>> = OnceLock::new();
    H.get_or_init(|| Mutex::new(Hold::default()))
}

fn sink() -> MutexGuard<'static, Option<Sender<HoldOut>>> {
    static S: OnceLock<Mutex<Option<Sender<HoldOut>>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(None)).lock().unwrap_or_else(|e| e.into_inner())
}

/// The one timer thread's inbox: "look again at this moment". Set while watching.
fn timer() -> MutexGuard<'static, Option<Sender<Instant>>> {
    static T: OnceLock<Mutex<Option<Sender<Instant>>>> = OnceLock::new();
    T.get_or_init(|| Mutex::new(None)).lock().unwrap_or_else(|e| e.into_inner())
}

fn now_ms() -> u64 {
    static T0: OnceLock<std::time::Instant> = OnceLock::new();
    T0.get_or_init(std::time::Instant::now).elapsed().as_millis() as u64
}

fn send(outs: Vec<HoldOut>) {
    if outs.is_empty() {
        return;
    }
    if let Some(tx) = sink().as_ref() {
        for o in outs {
            let _ = tx.send(o);
        }
    }
}

/// Key event from the hook (also used by tests and the Dock button path).
pub fn on_key(vk: u32, down: bool) {
    let target = TARGET.load(Ordering::Relaxed);
    if target == 0 {
        return;
    }
    let t = now_ms();
    let mut wake_at = None;
    let outs = {
        let mut h = hold();
        if vk == target {
            if down {
                // One look per press. Windows repeats the key-down about 30 times a second while
                // the key is held; only the first press asks the timer thread to look again.
                if !h.is_down() {
                    wake_at = Some(Instant::now() + Duration::from_millis(h.start_delay_ms + 10));
                }
                h.key_down(t)
            } else {
                h.key_up(t)
            }
        } else if down && vk == VK_ESCAPE && h.is_active() {
            h.cancel()
        } else if down {
            h.other_key(t)
        } else {
            Vec::new()
        }
    };
    // Outside the press lock: a send never waits on anything.
    if let Some(at) = wake_at {
        if let Some(tx) = timer().as_ref() {
            let _ = tx.send(at);
        }
    }
    send(outs);
}

/// The keyboard hook had a gap (dropped, reinstalled, rested or replaced): a key-up may have gone
/// by unheard, which left hold-to-talk listening until the next press. Called by the input
/// service's watchdog (`input.rs` `ON_GAP`).
pub(crate) fn input_gap() {
    // `try_lock`, as every gap handler: the watchdog must never wait on a stuck hook thread.
    let outs = match hold_cell().try_lock() {
        Ok(mut h) => h.forget_press(),
        Err(std::sync::TryLockError::Poisoned(e)) => e.into_inner().forget_press(),
        Err(std::sync::TryLockError::WouldBlock) => return,
    };
    send(outs);
}

/// One long-lived thread waits out each press's start delay, then looks again. Ends when
/// [`stop`] drops its inbox.
fn timer_loop(rx: std::sync::mpsc::Receiver<Instant>) {
    for at in rx {
        let now = Instant::now();
        if at > now {
            std::thread::sleep(at - now);
        }
        let outs = hold().tick(now_ms());
        send(outs);
    }
}

/// The keyboard handler the input service dispatches to (`input.rs`, `KEY_TABLE`). It only
/// watches; it never swallows a key.
#[cfg(windows)]
pub(crate) fn input_key(ev: &crate::input::KeyEvent) -> bool {
    if !ev.injected() {
        match ev.msg {
            0x100 | 0x104 => on_key(ev.vk, true),  // WM_KEYDOWN, WM_SYSKEYDOWN
            0x101 | 0x105 => on_key(ev.vk, false), // WM_KEYUP, WM_SYSKEYUP
            _ => {}
        }
    }
    false
}

/// Starts watching `vk` (replacing any previous key). `on_out` runs on a worker thread.
pub fn start(vk: u32, on_out: fn(HoldOut)) {
    stop();
    *hold() = Hold::default();
    // Both threads start here, outside the hook. If Windows can't start one (out of memory),
    // hold-to-talk stays off and says so, instead of a hook panicking on every press.
    let (tx, rx) = channel::<HoldOut>();
    let worker = std::thread::Builder::new().name("lens-voice-hold".into()).spawn(move || {
        for o in rx {
            on_out(o);
        }
    });
    let (ttx, trx) = channel::<Instant>();
    let ticker = std::thread::Builder::new().name("lens-voice-hold-timer".into()).spawn(move || timer_loop(trx));
    if let Err(e) = worker.as_ref().and(ticker.as_ref()) {
        eprintln!("[Lens Voice] Hold-to-talk is off: Windows couldn't start its thread ({e}).");
        return; // the senders drop here, so a thread that did start ends at once
    }
    *sink() = Some(tx);
    *timer() = Some(ttx);
    TARGET.store(vk, Ordering::Relaxed);
    crate::input::claim_keyboard(crate::input::Feature::VoiceHold);
}

/// Stops watching (voice off, another hotkey chosen, exit).
pub fn stop() {
    crate::input::release_keyboard(crate::input::Feature::VoiceHold);
    TARGET.store(0, Ordering::Relaxed);
    *sink() = None; // ends the worker thread
    *timer() = None; // and the timer thread
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_hook_path_starts_no_thread_and_takes_no_failable_lock() {
        let src = include_str!("keyhold.rs").replace("\r\n", "\n");
        let on_key = &src[src.find("pub fn on_key(").unwrap()..src.find("pub(crate) fn input_gap(").unwrap()];
        assert!(!on_key.contains("thread::spawn") && !on_key.contains("Builder::new"), "{on_key}");
        assert!(!on_key.contains(".lock()"), "locks go through the poison-proof helpers");
        let input = include_str!("../input.rs");
        assert!(input.contains("crate::voice::keyhold::input_gap"), "the watchdog resets hold-to-talk on a gap");
    }

    #[test]
    fn key_names() {
        assert_eq!(single_key("RightCtrl"), Some(VK_RCONTROL));
        assert_eq!(single_key("right ctrl"), Some(VK_RCONTROL));
        assert_eq!(single_key("AltGr"), Some(VK_RMENU));
        assert_eq!(single_key("Ctrl+Alt+V"), None);
        assert_eq!(single_key(""), None);
    }
}
