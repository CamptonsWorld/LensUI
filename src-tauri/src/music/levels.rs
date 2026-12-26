//! Speaker peak level for the audio-reactive Now Playing scene: one number between 0 and 1
//! from Windows' endpoint meter (`IAudioMeterInformation`). No samples are captured,
//! recorded or stored, and it's only read while that scene is visible with the option on.

/// Smooths a raw peak into a calm 0..1 level (fast attack, slow release).
pub fn smooth(previous: f32, raw: f32) -> f32 {
    let raw = if raw.is_finite() { raw.clamp(0.0, 1.0) } else { 0.0 };
    if raw > previous {
        previous + (raw - previous) * 0.6
    } else {
        previous + (raw - previous) * 0.12
    }
}

/// How long the reader keeps the meter after the last question.
const KEEP: std::time::Duration = std::time::Duration::from_secs(3);
/// How often it looks whether the sound goes to another device now. A meter made for the speakers
/// keeps answering zero, without an error, after a switch to a headset.
const DEVICE_EVERY: std::time::Duration = std::time::Duration::from_secs(1);

/// The level now, 0 to 1. Answers at once with the last reading and has the next one taken on the
/// reader's own thread, so a sound device that takes a moment never holds up Lens.
pub fn peak() -> f32 {
    use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
    use std::sync::{Mutex, OnceLock};
    static LEVEL: AtomicU32 = AtomicU32::new(0);
    static ASKED: AtomicBool = AtomicBool::new(false);
    static READER: OnceLock<Mutex<Option<std::thread::Thread>>> = OnceLock::new();
    ASKED.store(true, Ordering::SeqCst);
    let mut reader = READER.get_or_init(Default::default).lock().unwrap_or_else(|e| e.into_inner());
    match reader.as_ref() {
        Some(t) => t.unpark(),
        None => {
            *reader = crate::failsafe::thread::start(|| {
                let mut meter = Meter::default();
                loop {
                    if ASKED.swap(false, Ordering::SeqCst) {
                        LEVEL.store(meter.read().to_bits(), Ordering::Relaxed);
                        std::thread::park_timeout(KEEP);
                    } else {
                        // Nobody has asked for a while: let the device go and wait.
                        LEVEL.store(0, Ordering::Relaxed);
                        meter = Meter::default();
                        std::thread::park();
                    }
                }
            })
            .map(|h| h.thread().clone());
        }
    }
    f32::from_bits(LEVEL.load(Ordering::Relaxed))
}

/// Windows' meter for the device the sound goes to. Lives on the reader's thread.
#[cfg(windows)]
#[derive(Default)]
struct Meter {
    device: String,
    meter: Option<windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation>,
    looked: Option<std::time::Instant>,
}

#[cfg(windows)]
impl Meter {
    fn read(&mut self) -> f32 {
        if self.meter.is_none() || self.looked.is_none_or(|t| t.elapsed() >= DEVICE_EVERY) {
            self.follow();
        }
        match self.meter.as_ref().map(|m| unsafe { m.GetPeakValue() }) {
            Some(Ok(v)) => v,
            Some(Err(_)) => {
                self.meter = None; // the device went away: the next look finds the new one
                0.0
            }
            None => 0.0,
        }
    }

    /// Makes the meter again when the default device is another one than before.
    fn follow(&mut self) {
        use windows::Win32::Media::Audio::Endpoints::IAudioMeterInformation;
        use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
        use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED};
        if self.looked.replace(std::time::Instant::now()).is_none() {
            // SAFETY: this thread is only ever the reader's. A second call changes nothing.
            let _ = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        }
        // SAFETY: plain COM calls; the id string is freed after it is copied.
        let found = unsafe {
            CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .and_then(|e| e.GetDefaultAudioEndpoint(eRender, eMultimedia))
                .and_then(|d| {
                    let raw = d.GetId()?;
                    let id = raw.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(raw.0 as *const _));
                    Ok((id, d))
                })
        };
        match found {
            Ok((id, _)) if id == self.device && self.meter.is_some() => {}
            Ok((id, d)) => {
                // SAFETY: as above.
                self.meter = unsafe { d.Activate::<IAudioMeterInformation>(CLSCTX_ALL, None) }.ok();
                self.device = id;
            }
            Err(_) => self.meter = None,
        }
    }
}

#[cfg(not(windows))]
#[derive(Default)]
struct Meter;

#[cfg(not(windows))]
impl Meter {
    fn read(&mut self) -> f32 {
        let _ = DEVICE_EVERY;
        0.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smoothing_attacks_fast_and_releases_slow() {
        let up = smooth(0.0, 1.0);
        assert!(up > 0.5);
        let down = smooth(1.0, 0.0);
        assert!(down > 0.8);
        assert_eq!(smooth(0.3, f32::NAN), 0.3 - 0.3 * 0.12);
        assert!(smooth(0.0, 5.0) <= 1.0);
    }

    #[test]
    fn asking_for_the_level_never_waits() {
        let t = std::time::Instant::now();
        for _ in 0..200 {
            assert!((0.0..=1.0).contains(&peak()));
        }
        assert!(t.elapsed() < std::time::Duration::from_secs(1));
    }
}
