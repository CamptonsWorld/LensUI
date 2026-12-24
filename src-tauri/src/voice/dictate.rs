//! One sentence for a window, as plain words. Lens Buddy asks for it (src/buddy/talk): the
//! microphone, the switch, mute and the recogniser are Lens Voice's own, but what is heard goes to
//! that window and is never read as a command here. Pure; `voice/mod.rs` drives it.

use super::hold::HoldOut;
use super::state::Input;
use serde::{Deserialize, Serialize};

/// What was heard, sent to the asking window only.
pub const EV_DICTATION: &str = "lens://voice/dictation";
/// The voice key, sent to the window in front that talks for itself: "start", "send", "cancel"
/// or "latched".
pub const EV_KEY: &str = "lens://voice/key";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Step {
    /// Open the microphone.
    Start,
    /// Open it for a follow-up with nothing held down: it ends by itself ([`Dictation::over`]).
    Follow,
    /// Close it and hand over the words.
    Send,
    /// Close it and forget them.
    Drop,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct DictationEvent {
    /// The number the window gave when it asked, so a late word never lands in the next sentence.
    pub turn: u32,
    /// "partial" | "final" | "kept" | "trouble"
    pub kind: &'static str,
    pub text: String,
    /// Why, for "trouble": one plain line.
    pub line: String,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Dictation {
    pub window: String,
    turn: u32,
    /// The person closed the microphone in that window, so the words are meant to be sent.
    pub sent: bool,
    words: String,
    covered: usize,
    /// When it opened, for one that ends by itself.
    follow: Option<u64>,
}

/// The live guess stands for the whole sentence when at most this much came after it (0.75 s): a
/// word said quietly at the end may not have been loud enough to count as speech.
const TAIL: usize = 12_000;
/// A follow-up is over once the person has been quiet this long.
const FOLLOW_SILENCE_MS: u64 = 1_200;
/// And closes, with nothing sent, when nobody has spoken for this long.
const FOLLOW_WAIT_MS: u64 = 7_000;

/// How a follow-up ends.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Over {
    Send,
    Quiet,
}

impl Dictation {
    pub fn new(window: &str, turn: u32) -> Self {
        Dictation { window: window.into(), turn, sent: false, words: String::new(), covered: 0, follow: None }
    }

    /// One that ends by itself, opened at `now`.
    pub fn follow(window: &str, turn: u32, now: u64) -> Self {
        Dictation { follow: Some(now), ..Self::new(window, turn) }
    }

    /// Whether a follow-up has ended, and how. Never for one the person opened.
    pub fn over(&self, spoke: bool, silence_ms: u64, now: u64) -> Option<Over> {
        let opened = self.follow?;
        if spoke {
            return (silence_ms >= FOLLOW_SILENCE_MS).then_some(Over::Send);
        }
        (now.saturating_sub(opened) >= FOLLOW_WAIT_MS).then_some(Over::Quiet)
    }

    pub fn is(&self, window: &str, turn: u32) -> bool {
        self.window == window && self.turn == turn
    }

    fn event(&self, kind: &'static str, text: &str, line: &str) -> DictationEvent {
        DictationEvent { turn: self.turn, kind, text: text.trim().into(), line: line.into() }
    }

    /// A live guess that covers the first `covered` samples. None when there is nothing to show.
    pub fn heard(&mut self, text: &str, covered: usize) -> Option<DictationEvent> {
        let text = text.trim();
        if text.is_empty() {
            return None;
        }
        self.words = text.into();
        self.covered = covered;
        Some(self.event("partial", text, ""))
    }

    /// The live guess, when it already covers everything said in the `recorded` samples: no second
    /// pass is needed.
    pub fn covering(&self, last_loud: usize, recorded: usize) -> Option<String> {
        (!self.words.is_empty() && self.covered >= last_loud && self.covered + TAIL >= recorded).then(|| self.words.clone())
    }

    /// Something else closed the microphone. What was heard goes back, and nothing is sent.
    pub fn kept(&self) -> DictationEvent {
        self.event("kept", &self.words, "")
    }

    /// The recogniser finished, or couldn't. Words the person didn't send are only handed back.
    pub fn ended(&self, r: Result<String, String>) -> DictationEvent {
        match r {
            Ok(text) => self.event(if self.sent { "final" } else { "kept" }, &text, ""),
            Err(line) => self.event("trouble", &self.words, &line),
        }
    }
}

/// Whether a window may open the microphone now, or one plain line that says why not.
pub fn may_start(enabled: bool, muted: bool, asking: bool, mic_allowed: bool) -> Result<(), String> {
    let line = if !enabled {
        "Lens Voice is off. Turn it on in Settings › Hands-free › Voice."
    } else if muted {
        "Voice is muted. Unmute it to talk."
    } else if asking {
        "Lens Voice is waiting for your yes or no. Answer that first."
    } else if !mic_allowed {
        "Lens is still starting. Try again in a moment."
    } else {
        return Ok(());
    };
    Err(line.into())
}

/// Inputs that give the microphone to something else even though the machine stays busy.
pub fn gives_up(input: &Input) -> bool {
    matches!(input, Input::Typed)
}

pub fn key_word(o: HoldOut) -> &'static str {
    match o {
        HoldOut::Start => "start",
        HoldOut::Send => "send",
        HoldOut::Cancel => "cancel",
        HoldOut::Latched => "latched",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_words_the_person_sent_are_final() {
        let mut d = Dictation::new("buddy", 3);
        assert_eq!(d.heard("  open note", 100).unwrap().text, "open note");
        assert_eq!(d.ended(Ok(" open notepad ".into())).kind, "kept", "the time ran out: handed back, not sent");
        d.sent = true;
        let ev = d.ended(Ok(" open notepad ".into()));
        assert_eq!((ev.kind, ev.text.as_str(), ev.turn), ("final", "open notepad", 3));
    }

    #[test]
    fn what_was_heard_survives_trouble() {
        let mut d = Dictation::new("buddy", 1);
        d.heard("open note", 100);
        let ev = d.ended(Err("The microphone stopped responding.".into()));
        assert_eq!((ev.kind, ev.text.as_str()), ("trouble", "open note"));
        assert_eq!(d.kept().text, "open note");
    }

    #[test]
    fn a_live_guess_is_used_only_when_it_covers_everything_said() {
        let mut d = Dictation::new("buddy", 1);
        assert_eq!(d.covering(0, 0), None);
        assert!(d.heard("   ", 500).is_none());
        d.heard("open notepad", 500);
        assert_eq!(d.covering(500, 500).as_deref(), Some("open notepad"));
        assert_eq!(d.covering(501, 501), None);
        assert_eq!(d.covering(500, 500 + TAIL).as_deref(), Some("open notepad"));
        assert_eq!(d.covering(500, 501 + TAIL), None, "a quiet last word may be in there");
    }

    #[test]
    fn the_microphone_stays_shut_when_voice_is_off_muted_or_asking() {
        assert!(may_start(true, false, false, true).is_ok());
        for (e, m, a, ok) in [(false, false, false, true), (true, true, false, true), (true, false, true, true), (true, false, false, false)] {
            assert!(may_start(e, m, a, ok).is_err());
        }
    }

    #[test]
    fn a_follow_up_ends_by_itself_and_one_you_opened_never_does() {
        let d = Dictation::follow("buddy", 4, 1_000);
        assert_eq!(d.over(false, 0, 7_900), None);
        assert_eq!(d.over(false, 0, 8_000), Some(Over::Quiet));
        assert_eq!(d.over(true, 900, 60_000), None, "a breath isn't the end");
        assert_eq!(d.over(true, 1_200, 9_000), Some(Over::Send));
        assert_eq!(Dictation::new("buddy", 5).over(true, 9_000, 90_000), None);
    }

    #[test]
    fn a_window_has_its_own_turns() {
        let d = Dictation::new("buddy", 2);
        assert!(d.is("buddy", 2) && !d.is("buddy", 1) && !d.is("dock", 2));
    }
}
