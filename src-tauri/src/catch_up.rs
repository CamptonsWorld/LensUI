//! "What did I miss" and "what's my day like" (docs/plans/what-did-i-miss.md).
//!
//! The words are written in the notification window (src/utils/catchUp.ts), which always runs and is where
//! the calendar's reminders are. Lens Core knows when the PC was last left alone, puts the question to that
//! page and waits for its line. Nothing is written down.

use std::sync::{mpsc, Mutex, MutexGuard};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter};

/// Left alone this long, and nobody is there.
const AWAY_MS: i64 = 5 * 60_000;
/// The weather may have to be fetched for the answer.
const PATIENCE: Duration = Duration::from_secs(6);
/// The longest line taken from the page.
const MAX_LINE: usize = 1200;
const EV_ASK: &str = "lens://catch-up";

/// From when to when nobody was at the PC, in Unix ms.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Away {
    pub from: i64,
    pub to: i64,
}

#[derive(Debug, Default)]
struct Watch {
    /// They left then and aren't back yet, as far as the last look knows.
    left: Option<i64>,
    last: Option<Away>,
    looked: i64,
}

impl Watch {
    /// One look. `idle`: how long nothing was pressed or moved. `busy`: a game or a film is up, so
    /// somebody is there all the same.
    fn look(&mut self, idle: i64, busy: bool, now: i64) {
        let slept = self.looked > 0 && now - self.looked >= AWAY_MS;
        if slept {
            self.left.get_or_insert(self.looked);
        }
        if idle >= AWAY_MS && !busy {
            // Back for a moment and gone again is one time away.
            self.left.get_or_insert(now - idle);
        } else if let Some(from) = self.left.take() {
            let to = if busy { now } else { now - idle };
            self.last = Some(Away { from, to: to.max(from) });
        }
        self.looked = now;
    }
}

static WATCH: Mutex<Watch> = Mutex::new(Watch { left: None, last: None, looked: 0 });
/// Who waits for the page's line, by the number of the question.
static ASKED: Mutex<(u32, Option<(u32, mpsc::Sender<String>)>)> = Mutex::new((0, None));

fn lock<T>(m: &'static Mutex<T>) -> MutexGuard<'static, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Once a minute (`app::setup::spawn_window_reaper`), and when somebody asks.
pub fn tick() {
    let idle = crate::input::keyboard_mouse_idle_ms() as i64;
    let busy = idle >= AWAY_MS && crate::app::game_guard::game_in_front();
    lock(&WATCH).look(idle, busy, crate::tellme::watch::now_ms());
}

/// When the PC was last left alone, and until when.
#[tauri::command]
pub fn catch_up_away() -> Option<Away> {
    tick();
    lock(&WATCH).last
}

/// Puts the question to the page and waits for its line. Never on the main thread: the page needs that one.
pub fn say(app: &AppHandle, what: &str) -> Result<String, String> {
    const NO_ANSWER: &str = "Lens couldn't look that up just now.";
    if crate::app::setup::on_main_thread() {
        return Err(NO_ANSWER.into());
    }
    let (tx, rx) = mpsc::channel();
    let id = {
        let mut asked = lock(&ASKED);
        asked.0 = asked.0.wrapping_add(1);
        asked.1 = Some((asked.0, tx));
        asked.0
    };
    app.emit_to("notifications", EV_ASK, serde_json::json!({ "id": id, "what": what })).map_err(|e| e.to_string())?;
    let line = rx.recv_timeout(PATIENCE).map_err(|_| NO_ANSWER.to_string())?;
    (!line.is_empty()).then_some(line).ok_or_else(|| NO_ANSWER.into())
}

/// The page's line for the question with that number.
#[tauri::command]
pub fn catch_up_said(id: u32, line: String) {
    let mut asked = lock(&ASKED);
    if asked.1.as_ref().is_some_and(|(n, _)| *n == id) {
        let (_, tx) = asked.1.take().expect("just seen");
        let _ = tx.send(line.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(MAX_LINE).collect());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MIN: i64 = 60_000;

    /// Looks once a minute, from minute 0; `idle(minute)` is what Windows says then, in minutes.
    fn day(minutes: i64, idle: impl Fn(i64) -> i64, busy: impl Fn(i64) -> bool) -> Watch {
        let mut w = Watch::default();
        for m in 0..=minutes {
            w.look(idle(m) * MIN, busy(m), (1000 + m) * MIN);
        }
        w
    }

    #[test]
    fn a_break_is_from_the_last_key_to_the_first_one_after_it() {
        let at = |from: i64, to: i64| Some(Away { from: (1000 + from) * MIN, to: (1000 + to) * MIN });
        // Gone from minute 3 to 28.
        let w = day(30, |m| if (3..28).contains(&m) { m - 3 } else { 0 }, |_| false);
        assert_eq!((w.last, w.left), (at(3, 28), None));
        // Four minutes is no break.
        assert_eq!(day(30, |m| if (3..7).contains(&m) { m - 3 } else { 0 }, |_| false).last, None);
        // Still gone: nothing to say yet.
        let w = day(30, |m| (m - 3).max(0), |_| false);
        assert_eq!((w.last, w.left), (None, Some(1003 * MIN)));
        // The last one counts.
        let twice = |m| match m {
            3..=12 => m - 3,
            20..=26 => m - 20,
            _ => 0,
        };
        assert_eq!(day(30, twice, |_| false).last, at(20, 27));
    }

    #[test]
    fn a_film_or_a_game_is_not_a_break() {
        assert_eq!(day(60, |m| if m < 50 { m } else { 0 }, |_| true).last, None);
        // They left, and a film was put on when they were back.
        let w = day(60, |m| (m - 3).max(0), |m| m >= 20);
        assert_eq!(w.last, Some(Away { from: 1003 * MIN, to: 1020 * MIN }));
    }

    #[test]
    fn a_pc_that_slept_was_left_alone_too() {
        let mut w = Watch::default();
        w.look(0, false, 1000 * MIN);
        w.look(MIN, false, 1001 * MIN);
        // Closed the lid, and opened it 90 minutes later.
        w.look(200, false, 1091 * MIN);
        assert_eq!(w.last, Some(Away { from: 1001 * MIN, to: 1091 * MIN - 200 }));
        // Lens has just started: that is no break.
        let mut w = Watch::default();
        w.look(0, false, 5000 * MIN);
        assert_eq!(w.last, None);
    }

    #[test]
    fn only_the_question_that_was_asked_is_answered() {
        let (tx, rx) = mpsc::channel();
        lock(&ASKED).1 = Some((7, tx));
        catch_up_said(6, "too late".into());
        assert!(rx.try_recv().is_err());
        catch_up_said(7, "  You were away\n for 5 minutes. ".into());
        assert_eq!(rx.try_recv().unwrap(), "You were away for 5 minutes.");
        catch_up_said(7, "twice".into());
        assert!(rx.try_recv().is_err());
    }
}
