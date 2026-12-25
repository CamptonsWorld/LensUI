//! When to try the microphone again after it failed, and when to say so. Pure (callers pass
//! `now_ms`), so the rules are unit-tested.
//!
//! No microphone is a state, not an event: it is said once, then Lens tries again quietly with
//! longer and longer waits. When the person asks for the microphone (the key, the settings test,
//! picking another one) it is tried at once and they always get an answer.

/// The waits after the first, second and every later failure in a row.
const WAITS_MS: [u64; 3] = [5_000, 30_000, 120_000];
/// A microphone that has worked this long is fine again: its next failure is news.
const STEADY_MS: u64 = 10_000;

#[derive(Debug, Clone, Default)]
pub struct MicRetry {
    /// Failures since the microphone last worked.
    failures: usize,
    next_try: u64,
    /// The person asked for the microphone since the last failure.
    asked: bool,
    /// Audio has been arriving since.
    good_since: Option<u64>,
}

impl MicRetry {
    /// The wait after the last failure is over (or nothing failed).
    pub fn may_try(&self, now: u64) -> bool {
        self.failures == 0 || now >= self.next_try
    }

    /// The person asked for the microphone: no more waiting.
    pub fn try_now(&mut self) {
        self.next_try = 0;
        self.asked = true;
    }

    /// It could not be opened, or stopped. True when the person should be told.
    pub fn failed(&mut self, now: u64) -> bool {
        let tell = self.failures == 0 || self.asked;
        self.next_try = now + WAITS_MS[self.failures.min(WAITS_MS.len() - 1)];
        self.failures += 1;
        self.asked = false;
        self.good_since = None;
        tell
    }

    /// Audio arrived.
    pub fn works(&mut self, now: u64) {
        self.asked = false;
        if self.failures > 0 && now.saturating_sub(*self.good_since.get_or_insert(now)) >= STEADY_MS {
            *self = MicRetry::default();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Runs `ms` of trying whenever it is allowed, with every try failing: (tries, times told).
    fn without_a_microphone(r: &mut MicRetry, from: u64, ms: u64) -> (u32, u32) {
        let (mut tries, mut told) = (0, 0);
        for t in (from..from + ms).step_by(100) {
            if r.may_try(t) {
                tries += 1;
                told += r.failed(t) as u32;
            }
        }
        (tries, told)
    }

    #[test]
    fn a_missing_microphone_is_said_once_and_tried_less_and_less() {
        let mut r = MicRetry::default();
        // 0 s, 5 s, 35 s, then every 2 minutes: 7 tries in 10 minutes, one message.
        assert_eq!(without_a_microphone(&mut r, 0, 600_000), (7, 1));
        // And it stays that way, an hour later too.
        assert_eq!(without_a_microphone(&mut r, 600_000, 3_600_000), (30, 0));
    }

    #[test]
    fn asking_for_the_microphone_tries_at_once_and_always_answers() {
        let mut r = MicRetry::default();
        without_a_microphone(&mut r, 0, 60_000);
        assert!(!r.may_try(60_000));
        r.try_now();
        assert!(r.may_try(60_000));
        assert!(r.failed(60_000), "the person pressed the key, so they hear why nothing happens");
        assert!(!r.may_try(60_100), "one press, one try");
        assert!(!r.failed(180_000), "back to quiet");
    }

    #[test]
    fn a_microphone_that_came_back_is_news_again_when_it_goes() {
        let mut r = MicRetry::default();
        assert!(r.failed(0));
        r.works(5_000);
        r.works(5_020);
        assert!(!r.failed(5_100), "it only came back for a moment");
        r.works(40_000);
        r.works(40_000 + STEADY_MS);
        assert!(r.may_try(40_000 + STEADY_MS));
        assert!(r.failed(900_000), "a new outage");
        assert!(r.may_try(905_000), "with the short wait first");
    }
}
