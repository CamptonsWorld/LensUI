//! The voice state machine: push-to-talk and wake-phrase activation, debouncing, barge-in,
//! confirmations and timeouts. Pure and clock-free (callers pass `now_ms`), so every rule is
//! unit-tested. The runtime turns `Effect`s into audio and UI work.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Phase {
    /// Voice is turned off.
    Off,
    /// Ready: waiting for push-to-talk or (wake mode) speech.
    Idle,
    /// Capturing speech.
    Listening,
    /// Recognising and running the command.
    Thinking,
    /// Waiting for a spoken (or clicked) yes / no.
    Confirming,
    /// A command ran; the HUD shows the chip briefly.
    Done,
    /// Something went wrong ("didn't catch that"); shown briefly.
    Error,
    /// The user muted voice.
    Muted,
    /// Auto-paused (fullscreen, meeting, locked…); push-to-talk may still work.
    Paused,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Activation {
    PushToTalk,
    Wake,
    Both,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PttStyle {
    Hold,
    Toggle,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Input {
    Enable,
    Disable,
    PttDown,
    PttUp,
    /// VAD heard speech start / end (wake mode and push-to-talk trimming).
    SpeechStart,
    SpeechEnd,
    /// Recognised text for the current utterance (may be empty).
    Transcript(String),
    /// The runtime ran the command.
    ActionDone,
    ActionFailed,
    /// The command needs a yes/no.
    NeedsConfirm,
    /// A yes/no arrived (spoken or clicked).
    Answer(bool),
    Mute,
    Unmute,
    Pause,
    Resume,
    /// Cancel whatever is happening (Esc in the HUD).
    Cancel,
    /// A typed command (the HUD's text box, settings "Try it"): skip the microphone.
    Typed,
    /// Conversation mode on/off: while on, speech needs no wake phrase or key.
    Converse(bool),
    /// The open question was let go of (the person said something else instead of yes or no).
    DropQuestion,
    /// A safe, complete command was recognised from the partial transcript and speech has
    /// ended: act on it now instead of waiting for the final recognition pass.
    EarlyFire(String),
    /// A window asked for one sentence as words (`dictate.rs`): the microphone opens for it,
    /// whichever way the voice key is set to work.
    Dictate,
    /// That sentence is over: write down what was heard.
    DictateDone,
    /// The words went to the window that asked. Nothing runs here.
    Dictated,
    Tick,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Effect {
    StartCapture,
    /// Stop capturing and recognise what was heard.
    StopAndRecognise,
    /// Stop capturing and throw the audio away.
    StopAndDiscard,
    /// Interpret and run this text.
    Interpret(String),
    /// Abandon the in-flight recognition / command.
    AbortWork,
    /// Deny the pending confirmation (timeout or "no").
    Deny,
    /// Approve the pending confirmation.
    Approve,
    /// Tell the user voice is muted (they pressed push-to-talk).
    HintMuted,
    /// Tell the user the press was too short.
    HintTooShort,
}

/// A question let go by sounds that say nothing waits this many times `confirm_timeout_ms` in all.
const QUESTION_ROUNDS: u64 = 3;

#[derive(Debug, Clone)]
pub struct Timing {
    /// Presses closer than this to the last release are key bounce.
    pub debounce_ms: u64,
    /// Hold presses shorter than this are accidental taps.
    pub min_hold_ms: u64,
    /// Longest push-to-talk utterance.
    pub max_ptt_ms: u64,
    /// Longest wake-mode utterance.
    pub max_wake_ms: u64,
    /// The same transcript again within this window is a double trigger.
    pub repeat_window_ms: u64,
    /// How long a confirmation waits before it is denied.
    pub confirm_timeout_ms: u64,
    /// How long the Done / Error states show.
    pub done_ms: u64,
    pub error_ms: u64,
    /// Longest Thinking before giving up (recogniser stuck).
    pub max_thinking_ms: u64,
    /// Longest sentence for a window: the recogniser reads 30 s at a time.
    pub max_window_ms: u64,
    /// And the longest wait for its words. The recogniser may still be starting.
    pub max_window_thinking_ms: u64,
}

impl Default for Timing {
    fn default() -> Self {
        Timing {
            debounce_ms: 120,
            min_hold_ms: 220,
            max_ptt_ms: 15_000,
            max_wake_ms: 6_000,
            repeat_window_ms: 1_500,
            confirm_timeout_ms: 8_000,
            done_ms: 1_600,
            error_ms: 2_500,
            max_thinking_ms: 10_000,
            max_window_ms: 29_000,
            max_window_thinking_ms: 35_000,
        }
    }
}

#[derive(Debug, Clone)]
pub struct Machine {
    pub phase: Phase,
    pub activation: Activation,
    pub style: PttStyle,
    pub timing: Timing,
    /// Phase entered at.
    since: u64,
    /// Current utterance came from push-to-talk (not the wake detector).
    by_ptt: bool,
    /// Current utterance is a sentence for a window, not a command.
    for_window: bool,
    ptt_down_at: Option<u64>,
    last_ptt_up: Option<u64>,
    last_transcript: Option<(String, u64)>,
    /// Paused but still enabled (resume returns to Idle).
    paused: bool,
    muted: bool,
    /// A confirmation is pending (survives Listening for the spoken answer).
    confirm_pending: bool,
    /// When that question was asked: sounds that say nothing keep it open, but not for ever.
    asked_at: u64,
    /// Conversation mode: follow-ups and barge-in without the wake phrase.
    conversation: bool,
}

impl Machine {
    pub fn new(activation: Activation, style: PttStyle) -> Self {
        Machine {
            phase: Phase::Off,
            activation,
            style,
            timing: Timing::default(),
            since: 0,
            by_ptt: false,
            for_window: false,
            ptt_down_at: None,
            last_ptt_up: None,
            last_transcript: None,
            paused: false,
            muted: false,
            confirm_pending: false,
            asked_at: 0,
            conversation: false,
        }
    }

    fn go(&mut self, p: Phase, now: u64) {
        self.phase = p;
        self.since = now;
    }

    fn rest_phase(&self) -> Phase {
        if self.confirm_pending {
            Phase::Confirming
        } else if self.muted {
            Phase::Muted
        } else if self.paused {
            Phase::Paused
        } else {
            Phase::Idle
        }
    }

    /// The microphone may stay open for speech nobody pressed a key for: the wake phrase or a talk,
    /// and never while voice is paused or muted.
    pub fn listens_hands_free(&self) -> bool {
        (matches!(self.activation, Activation::Wake | Activation::Both) || self.conversation) && !self.paused && !self.muted
    }

    pub fn in_conversation(&self) -> bool {
        self.conversation
    }

    pub fn is_confirming(&self) -> bool {
        self.confirm_pending
    }

    pub fn is_muted(&self) -> bool {
        self.muted
    }

    /// The current utterance came from push-to-talk (or was typed).
    pub fn by_ptt(&self) -> bool {
        self.by_ptt
    }

    /// True while a spoken yes/no is expected (wake mode then accepts it without the wake phrase).
    pub fn expects_answer(&self) -> bool {
        self.confirm_pending
    }

    /// Feeds one input; returns the effects to perform, in order.
    pub fn step(&mut self, input: Input, now: u64) -> Vec<Effect> {
        use Effect::*;
        let mut fx = Vec::new();
        if self.phase == Phase::Off && input != Input::Enable {
            return fx;
        }
        match input {
            Input::Enable => {
                if self.phase == Phase::Off {
                    self.go(self.rest_phase(), now);
                }
            }
            Input::Disable => {
                if self.phase == Phase::Listening {
                    fx.push(StopAndDiscard);
                }
                if self.phase == Phase::Thinking {
                    fx.push(AbortWork);
                }
                if self.confirm_pending {
                    fx.push(Deny);
                    self.confirm_pending = false;
                }
                // Turned on again, Voice waits for the key or the wake phrase like any other day.
                self.conversation = false;
                self.ptt_down_at = None;
                self.go(Phase::Off, now);
            }
            Input::PttDown => {
                if self.muted {
                    fx.push(HintMuted);
                    return fx;
                }
                if self.last_ptt_up.map(|t| now.saturating_sub(t) < self.timing.debounce_ms).unwrap_or(false) {
                    return fx; // key bounce
                }
                if self.style == PttStyle::Toggle && self.phase == Phase::Listening && self.by_ptt {
                    // Second press ends a toggled utterance.
                    self.ptt_down_at = None;
                    fx.push(StopAndRecognise);
                    self.go(Phase::Thinking, now);
                    return fx;
                }
                if self.ptt_down_at.is_some() {
                    return fx; // auto-repeat
                }
                match self.phase {
                    Phase::Thinking => fx.push(AbortWork), // explicit barge-in: the user wants to talk again
                    Phase::Listening => fx.push(StopAndDiscard), // wake utterance in progress: PTT takes over
                    _ => {}
                }
                self.ptt_down_at = Some(now);
                self.by_ptt = true;
                self.for_window = false;
                fx.push(StartCapture);
                self.go(Phase::Listening, now);
            }
            Input::PttUp => {
                self.last_ptt_up = Some(now);
                let Some(down) = self.ptt_down_at else { return fx };
                if self.style == PttStyle::Toggle {
                    // Release does nothing in toggle style; keep the press marker cleared so the
                    // next press (the stop press) is accepted.
                    self.ptt_down_at = None;
                    return fx;
                }
                self.ptt_down_at = None;
                if self.phase != Phase::Listening || !self.by_ptt {
                    return fx;
                }
                if now.saturating_sub(down) < self.timing.min_hold_ms {
                    fx.push(StopAndDiscard);
                    fx.push(HintTooShort);
                    self.go(self.rest_phase(), now);
                } else {
                    fx.push(StopAndRecognise);
                    self.go(Phase::Thinking, now);
                }
            }
            Input::SpeechStart => {
                // Wake-mode utterance (or the yes/no for a pending confirmation).
                let can = self.listens_hands_free() || (self.confirm_pending && !self.muted);
                let ready = matches!(self.phase, Phase::Idle | Phase::Confirming | Phase::Done | Phase::Error);
                if can && ready {
                    self.by_ptt = false;
                    self.for_window = false;
                    fx.push(StartCapture);
                    self.go(Phase::Listening, now);
                }
                // While Listening (already capturing) or Thinking: ignore (barge-in guard).
            }
            Input::SpeechEnd => {
                if self.phase == Phase::Listening && !self.by_ptt {
                    fx.push(StopAndRecognise);
                    self.go(Phase::Thinking, now);
                }
            }
            Input::Transcript(text) => {
                if self.phase != Phase::Thinking {
                    return fx;
                }
                let t = text.trim().to_lowercase();
                if t.is_empty() {
                    if self.by_ptt {
                        self.go(Phase::Error, now);
                    } else {
                        self.go(self.rest_phase(), now);
                    }
                    return fx;
                }
                if let Some((last, at)) = &self.last_transcript {
                    if *last == t && now.saturating_sub(*at) < self.timing.repeat_window_ms && !self.confirm_pending {
                        self.go(self.rest_phase(), now);
                        return fx; // double trigger (echo, bounce, two detectors)
                    }
                }
                self.last_transcript = Some((t, now));
                fx.push(Interpret(text));
            }
            Input::NeedsConfirm => {
                if matches!(self.phase, Phase::Thinking | Phase::Listening) {
                    if self.phase == Phase::Listening {
                        fx.push(StopAndDiscard); // the question comes first; the next words answer it
                    }
                    self.confirm_pending = true;
                    self.asked_at = now;
                    self.go(Phase::Confirming, now);
                }
            }
            Input::Answer(yes) => {
                if self.confirm_pending {
                    self.confirm_pending = false;
                    fx.push(if yes { Approve } else { Deny });
                    if yes {
                        self.go(Phase::Thinking, now);
                    } else {
                        self.go(self.rest_phase(), now);
                    }
                }
            }
            // While Listening it is an older command that ended. It has no say in the sentence the
            // person is in the middle of, and none in one that a window is waiting for.
            Input::ActionDone | Input::ActionFailed => {
                if matches!(self.phase, Phase::Thinking | Phase::Confirming) && !self.confirm_pending && !self.for_window {
                    self.go(if input == Input::ActionDone { Phase::Done } else { Phase::Error }, now);
                }
            }
            Input::Mute => {
                if self.phase == Phase::Listening {
                    fx.push(StopAndDiscard);
                }
                self.muted = true;
                self.ptt_down_at = None;
                if !matches!(self.phase, Phase::Thinking) {
                    self.go(self.rest_phase(), now);
                }
            }
            Input::Unmute => {
                self.muted = false;
                if self.phase == Phase::Muted {
                    self.go(self.rest_phase(), now);
                }
            }
            Input::Pause => {
                self.paused = true;
                if self.phase == Phase::Listening && !self.by_ptt {
                    fx.push(StopAndDiscard);
                    self.go(self.rest_phase(), now);
                } else if self.phase == Phase::Idle {
                    self.go(Phase::Paused, now);
                }
            }
            Input::Resume => {
                self.paused = false;
                if self.phase == Phase::Paused {
                    self.go(self.rest_phase(), now);
                }
            }
            Input::Cancel => {
                match self.phase {
                    Phase::Listening => fx.push(StopAndDiscard),
                    Phase::Thinking => fx.push(AbortWork),
                    _ => {}
                }
                if self.confirm_pending {
                    self.confirm_pending = false;
                    fx.push(Deny);
                }
                self.ptt_down_at = None;
                self.go(self.rest_phase(), now);
            }
            Input::EarlyFire(text) => {
                if self.phase == Phase::Listening && !self.confirm_pending {
                    self.ptt_down_at = None;
                    self.last_transcript = Some((text.trim().to_lowercase(), now));
                    fx.push(StopAndDiscard);
                    fx.push(Interpret(text));
                    self.go(Phase::Thinking, now);
                }
            }
            Input::Converse(on) => {
                self.conversation = on;
                if !on && self.phase == Phase::Listening && !self.by_ptt {
                    fx.push(StopAndDiscard);
                    self.go(self.rest_phase(), now);
                }
            }
            Input::DropQuestion => {
                // The phase stays: what was said instead is being worked on.
                self.confirm_pending = false;
            }
            Input::Dictate => {
                if self.muted || self.confirm_pending {
                    return fx;
                }
                match self.phase {
                    Phase::Thinking => fx.push(AbortWork),
                    Phase::Listening => fx.push(StopAndDiscard),
                    _ => {}
                }
                self.ptt_down_at = None;
                self.by_ptt = true;
                self.for_window = true;
                fx.push(StartCapture);
                self.go(Phase::Listening, now);
            }
            Input::DictateDone => {
                if self.phase == Phase::Listening && self.by_ptt {
                    self.ptt_down_at = None;
                    fx.push(StopAndRecognise);
                    self.go(Phase::Thinking, now);
                }
            }
            Input::Dictated => {
                if self.phase == Phase::Thinking {
                    self.go(self.rest_phase(), now);
                }
            }
            Input::Typed => {
                match self.phase {
                    Phase::Listening => fx.push(StopAndDiscard),
                    Phase::Thinking => fx.push(AbortWork),
                    _ => {}
                }
                self.ptt_down_at = None;
                self.by_ptt = true;
                self.for_window = false;
                self.go(Phase::Thinking, now);
            }
            Input::Tick => {
                let age = now.saturating_sub(self.since);
                match self.phase {
                    Phase::Listening => {
                        let max = match (self.for_window, self.by_ptt) {
                            (true, _) => self.timing.max_window_ms,
                            (_, true) => self.timing.max_ptt_ms,
                            _ => self.timing.max_wake_ms,
                        };
                        if age >= max {
                            self.ptt_down_at = None;
                            fx.push(StopAndRecognise);
                            self.go(Phase::Thinking, now);
                        }
                    }
                    Phase::Thinking if age >= if self.for_window { self.timing.max_window_thinking_ms } else { self.timing.max_thinking_ms } => {
                        fx.push(AbortWork);
                        self.go(Phase::Error, now);
                    }
                    Phase::Confirming if age >= self.timing.confirm_timeout_ms || now.saturating_sub(self.asked_at) >= self.timing.confirm_timeout_ms * QUESTION_ROUNDS => {
                        self.confirm_pending = false;
                        fx.push(Deny);
                        self.go(self.rest_phase(), now);
                    }
                    Phase::Done if age >= self.timing.done_ms => self.go(self.rest_phase(), now),
                    Phase::Error if age >= self.timing.error_ms => self.go(self.rest_phase(), now),
                    _ => {}
                }
            }
        }
        fx
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use Effect::*;

    fn on(a: Activation, s: PttStyle) -> Machine {
        let mut m = Machine::new(a, s);
        m.step(Input::Enable, 0);
        m
    }

    #[test]
    fn a_sentence_for_a_window_opens_and_closes_in_either_key_style() {
        for style in [PttStyle::Hold, PttStyle::Toggle] {
            let mut m = on(Activation::PushToTalk, style);
            assert_eq!(m.step(Input::Dictate, 1000), vec![StartCapture]);
            assert_eq!(m.phase, Phase::Listening);
            assert_eq!(m.step(Input::PttUp, 1010), vec![], "a stray key-up doesn't end it");
            assert_eq!(m.step(Input::DictateDone, 1020), vec![StopAndRecognise]);
            assert_eq!(m.step(Input::Dictated, 1500), vec![], "nothing is interpreted or run");
            assert_eq!(m.phase, Phase::Idle);
        }
    }

    #[test]
    fn a_sentence_for_a_window_never_opens_a_muted_microphone_or_answers_a_question() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Mute, 0);
        assert_eq!(m.step(Input::Dictate, 1000), vec![]);
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Typed, 0);
        m.step(Input::NeedsConfirm, 1);
        assert_eq!(m.step(Input::Dictate, 1000), vec![]);
        assert_eq!(m.phase, Phase::Confirming);
    }

    #[test]
    fn a_sentence_for_a_window_may_be_longer_and_its_words_may_take_longer() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Dictate, 0);
        assert_eq!(m.step(Input::Tick, 28_900), vec![]);
        assert_eq!(m.step(Input::Tick, 29_000), vec![StopAndRecognise]);
        assert_eq!(m.step(Input::Tick, 29_000 + 34_900), vec![], "the recogniser is still starting");
        assert_eq!(m.step(Input::Tick, 29_000 + 35_000), vec![AbortWork]);
        // A command after it has a command's limits again.
        m.step(Input::Tick, 70_000);
        m.step(Input::PttDown, 100_000);
        assert_eq!(m.step(Input::Tick, 115_000), vec![StopAndRecognise]);
        assert_eq!(m.step(Input::Tick, 125_000), vec![AbortWork]);
    }

    #[test]
    fn a_command_that_ends_late_has_no_say_in_the_next_sentence() {
        for (next, done) in [(Input::PttDown, Input::PttUp), (Input::Dictate, Input::DictateDone)] {
            for ended in [Input::ActionDone, Input::ActionFailed] {
                let mut m = on(Activation::PushToTalk, PttStyle::Hold);
                m.step(Input::Typed, 0);
                m.step(Input::Transcript("open notepad".into()), 10);
                assert_eq!(m.step(next.clone(), 500), vec![AbortWork, StartCapture]);
                m.step(ended.clone(), 900);
                assert_eq!(m.phase, Phase::Listening, "the microphone stays with the person");
                assert_eq!(m.step(done.clone(), 2_000), vec![StopAndRecognise]);
            }
        }
        // Nor in the words a window is waiting for.
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Dictate, 0);
        m.step(Input::DictateDone, 1_000);
        m.step(Input::ActionDone, 1_100);
        assert_eq!(m.phase, Phase::Thinking);
        // A question it still has comes first, and what was being said is let go.
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::PttDown, 0);
        assert_eq!(m.step(Input::NeedsConfirm, 100), vec![StopAndDiscard]);
        assert!(m.is_confirming());
    }

    #[test]
    fn push_to_talk_hold() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        assert_eq!(m.phase, Phase::Idle);
        assert_eq!(m.step(Input::PttDown, 1000), vec![StartCapture]);
        assert_eq!(m.phase, Phase::Listening);
        assert_eq!(m.step(Input::PttDown, 1050), vec![]); // auto-repeat
        assert_eq!(m.step(Input::PttUp, 2000), vec![StopAndRecognise]);
        assert_eq!(m.phase, Phase::Thinking);
        assert_eq!(m.step(Input::Transcript("minimise this".into()), 2200), vec![Interpret("minimise this".into())]);
        m.step(Input::ActionDone, 2300);
        assert_eq!(m.phase, Phase::Done);
        m.step(Input::Tick, 3000);
        assert_eq!(m.phase, Phase::Done);
        m.step(Input::Tick, 4000);
        assert_eq!(m.phase, Phase::Idle);
    }

    #[test]
    fn short_taps_and_bounce_are_ignored() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::PttDown, 1000);
        assert_eq!(m.step(Input::PttUp, 1100), vec![StopAndDiscard, HintTooShort]);
        assert_eq!(m.phase, Phase::Idle);
        // Bounce right after release.
        assert_eq!(m.step(Input::PttDown, 1150), vec![]);
        assert_eq!(m.phase, Phase::Idle);
        assert_eq!(m.step(Input::PttDown, 1400), vec![StartCapture]);
    }

    #[test]
    fn toggle_style() {
        let mut m = on(Activation::PushToTalk, PttStyle::Toggle);
        assert_eq!(m.step(Input::PttDown, 1000), vec![StartCapture]);
        assert_eq!(m.step(Input::PttUp, 1100), vec![]);
        assert_eq!(m.phase, Phase::Listening);
        assert_eq!(m.step(Input::PttDown, 3000), vec![StopAndRecognise]);
        assert_eq!(m.phase, Phase::Thinking);
    }

    #[test]
    fn wake_mode_and_barge_in_guard() {
        let mut m = on(Activation::Wake, PttStyle::Hold);
        assert_eq!(m.step(Input::SpeechStart, 1000), vec![StartCapture]);
        assert_eq!(m.step(Input::SpeechStart, 1100), vec![]); // already listening
        assert_eq!(m.step(Input::SpeechEnd, 2000), vec![StopAndRecognise]);
        // Speech while thinking (the HUD speaking, a TV) doesn't start a new utterance.
        assert_eq!(m.step(Input::SpeechStart, 2100), vec![]);
        assert_eq!(m.phase, Phase::Thinking);
        // A push-to-talk press does barge in, explicitly.
        let mut b = on(Activation::Both, PttStyle::Hold);
        b.step(Input::SpeechStart, 0);
        b.step(Input::SpeechEnd, 500);
        assert_eq!(b.step(Input::PttDown, 600), vec![AbortWork, StartCapture]);
    }

    #[test]
    fn double_triggers_are_dropped() {
        let mut m = on(Activation::Wake, PttStyle::Hold);
        for (t0, expect_interpret) in [(1000u64, true), (1600, false), (5000, true)] {
            m.step(Input::SpeechStart, t0);
            m.step(Input::SpeechEnd, t0 + 100);
            let fx = m.step(Input::Transcript("Lens, mute".into()), t0 + 200);
            assert_eq!(fx.contains(&Interpret("Lens, mute".into())), expect_interpret, "at {}", t0);
            m.step(Input::ActionDone, t0 + 300);
            m.step(Input::Tick, t0 + 3000);
        }
    }

    #[test]
    fn confirmations_by_voice_and_timeout() {
        let mut m = on(Activation::Wake, PttStyle::Hold);
        m.step(Input::SpeechStart, 0);
        m.step(Input::SpeechEnd, 100);
        m.step(Input::Transcript("close notepad".into()), 200);
        m.step(Input::NeedsConfirm, 250);
        assert_eq!(m.phase, Phase::Confirming);
        assert!(m.expects_answer());
        // The spoken "yes" is captured even though it has no wake phrase.
        assert_eq!(m.step(Input::SpeechStart, 1000), vec![StartCapture]);
        m.step(Input::SpeechEnd, 1300);
        assert_eq!(m.step(Input::Transcript("yes".into()), 1400), vec![Interpret("yes".into())]);
        assert_eq!(m.step(Input::Answer(true), 1450), vec![Approve]);
        m.step(Input::ActionDone, 1500);
        assert_eq!(m.phase, Phase::Done);

        // A TV in the room keeps the question open for a while, never for as long as it plays.
        let mut n = on(Activation::Wake, PttStyle::Hold);
        n.step(Input::SpeechStart, 0);
        n.step(Input::SpeechEnd, 100);
        n.step(Input::Transcript("close notepad".into()), 200);
        n.step(Input::NeedsConfirm, 250);
        let mut at = 1000;
        while n.is_confirming() && at < 60_000 {
            n.step(Input::SpeechStart, at);
            n.step(Input::SpeechEnd, at + 1000);
            n.step(Input::Transcript(String::new()), at + 1500);
            n.step(Input::Tick, at + 1600);
            at += 2000;
        }
        assert!(!n.is_confirming() && (20_000..30_000).contains(&at), "asked at 250, let go by {at}");

        // Timeout denies.
        let mut t = on(Activation::PushToTalk, PttStyle::Hold);
        t.step(Input::PttDown, 0);
        t.step(Input::PttUp, 500);
        t.step(Input::Transcript("lock the screen".into()), 600);
        t.step(Input::NeedsConfirm, 650);
        assert_eq!(t.step(Input::Tick, 5000), vec![]);
        assert_eq!(t.step(Input::Tick, 9000), vec![Deny]);
        assert_eq!(t.phase, Phase::Idle);
    }

    #[test]
    fn mute_pause_and_cancel() {
        let mut m = on(Activation::Both, PttStyle::Hold);
        m.step(Input::Mute, 0);
        assert_eq!(m.phase, Phase::Muted);
        assert_eq!(m.step(Input::PttDown, 100), vec![HintMuted]);
        assert_eq!(m.step(Input::SpeechStart, 200), vec![]);
        m.step(Input::Unmute, 300);
        assert_eq!(m.phase, Phase::Idle);

        m.step(Input::Pause, 400);
        assert_eq!(m.phase, Phase::Paused);
        assert_eq!(m.step(Input::SpeechStart, 500), vec![]); // wake listening paused
        assert_eq!(m.step(Input::PttDown, 600), vec![StartCapture]); // explicit PTT still works
        assert_eq!(m.step(Input::Cancel, 700), vec![StopAndDiscard]);
        assert_eq!(m.phase, Phase::Paused);
        m.step(Input::Resume, 800);
        assert_eq!(m.phase, Phase::Idle);

        // Pausing mid wake-utterance discards it.
        m.step(Input::SpeechStart, 900);
        assert_eq!(m.step(Input::Pause, 950), vec![StopAndDiscard]);
    }

    #[test]
    fn stuck_states_recover() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::PttDown, 0);
        assert_eq!(m.step(Input::Tick, 15_000), vec![StopAndRecognise]); // max utterance
        assert_eq!(m.step(Input::Tick, 25_000), vec![AbortWork]); // recogniser stuck
        assert_eq!(m.phase, Phase::Error);
        m.step(Input::Tick, 28_000);
        assert_eq!(m.phase, Phase::Idle);
        // Empty transcript from push-to-talk = "didn't catch that".
        m.step(Input::PttDown, 30_000);
        m.step(Input::PttUp, 31_000);
        m.step(Input::Transcript("  ".into()), 31_100);
        assert_eq!(m.phase, Phase::Error);
    }

    #[test]
    fn conversation_listens_without_wake_and_barges_in() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        // Push-to-talk only: speech alone does nothing…
        assert_eq!(m.step(Input::SpeechStart, 0), vec![]);
        // …until conversation mode is on.
        m.step(Input::Converse(true), 20);
        assert_eq!(m.step(Input::SpeechStart, 100), vec![StartCapture]);
        assert_eq!(m.step(Input::SpeechEnd, 900), vec![StopAndRecognise]);
        m.step(Input::Transcript("why is the sky blue".into()), 1000);
        m.step(Input::ActionDone, 1100);
        // A follow-up question (or barging in over the spoken answer) starts a new utterance.
        assert_eq!(m.step(Input::SpeechStart, 1500), vec![StartCapture]);
        // Leaving conversation mode drops a speech-started utterance.
        assert_eq!(m.step(Input::Converse(false), 1600), vec![StopAndDiscard]);
        assert_eq!(m.step(Input::SpeechStart, 1700), vec![]);
        // Muted means no listening even in conversation mode.
        m.step(Input::Converse(true), 1800);
        m.step(Input::Mute, 1900);
        assert_eq!(m.step(Input::SpeechStart, 2000), vec![]);
    }

    #[test]
    fn a_pause_closes_the_microphone_in_a_talk_too() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Converse(true), 0);
        assert!(m.listens_hands_free());
        // The PC is locked, or a call starts, in the middle of a sentence.
        m.step(Input::SpeechStart, 100);
        assert_eq!(m.step(Input::Pause, 200), vec![StopAndDiscard]);
        assert!(!m.listens_hands_free());
        assert_eq!(m.step(Input::SpeechStart, 300), vec![]);
        // The key still works: that is the person's own press.
        assert_eq!(m.step(Input::PttDown, 400), vec![StartCapture]);
        m.step(Input::Cancel, 500);
        // Afterwards the talk goes on.
        m.step(Input::Resume, 600);
        assert_eq!(m.step(Input::SpeechStart, 700), vec![StartCapture]);
        // One that starts during a call doesn't listen either.
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Pause, 0);
        m.step(Input::Converse(true), 10);
        assert_eq!(m.step(Input::SpeechStart, 100), vec![]);
    }

    #[test]
    fn a_dropped_question_lets_the_next_command_finish() {
        let mut m = on(Activation::Wake, PttStyle::Hold);
        m.step(Input::SpeechStart, 0);
        m.step(Input::SpeechEnd, 100);
        m.step(Input::Transcript("close notepad".into()), 200);
        m.step(Input::NeedsConfirm, 250);
        // Something else is said instead of yes or no.
        m.step(Input::SpeechStart, 1000);
        m.step(Input::SpeechEnd, 1300);
        m.step(Input::Transcript("dark mode".into()), 1400);
        assert_eq!(m.step(Input::DropQuestion, 1410), vec![]);
        assert!(!m.is_confirming());
        m.step(Input::ActionDone, 1500);
        assert_eq!(m.phase, Phase::Done);
        m.step(Input::Tick, 5000);
        assert_eq!(m.phase, Phase::Idle);
    }

    #[test]
    fn turning_voice_off_ends_the_conversation_for_good() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::Converse(true), 0);
        m.step(Input::Disable, 100);
        assert!(!m.in_conversation());
        // Turned on again, the microphone waits for the key: it used to open at the first sound.
        m.step(Input::Enable, 200);
        assert_eq!(m.step(Input::SpeechStart, 300), vec![]);
    }

    #[test]
    fn early_fire_skips_the_final_pass() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        m.step(Input::PttDown, 0);
        assert_eq!(m.step(Input::EarlyFire("Lens minimise this".into()), 900), vec![StopAndDiscard, Interpret("Lens minimise this".into())]);
        assert_eq!(m.phase, Phase::Thinking);
        // Releasing the key afterwards does nothing more.
        assert_eq!(m.step(Input::PttUp, 1000), vec![]);
        m.step(Input::ActionDone, 1100);
        assert_eq!(m.phase, Phase::Done);
        // Never while a confirmation is open, never outside Listening.
        assert_eq!(m.step(Input::EarlyFire("x".into()), 1200), vec![]);
        let mut c = on(Activation::Wake, PttStyle::Hold);
        c.step(Input::SpeechStart, 0);
        c.step(Input::SpeechEnd, 100);
        c.step(Input::Transcript("close notepad".into()), 200);
        c.step(Input::NeedsConfirm, 210);
        c.step(Input::SpeechStart, 300);
        assert_eq!(c.step(Input::EarlyFire("yes".into()), 600), vec![]);
    }

    #[test]
    fn typed_commands_skip_the_mic() {
        let mut m = on(Activation::PushToTalk, PttStyle::Hold);
        assert_eq!(m.step(Input::Typed, 0), vec![]);
        assert_eq!(m.phase, Phase::Thinking);
        assert_eq!(m.step(Input::Transcript("dark mode".into()), 10), vec![Interpret("dark mode".into())]);
        m.step(Input::PttDown, 1000);
        assert_eq!(m.step(Input::Typed, 1100), vec![StopAndDiscard]);
    }

    #[test]
    fn off_ignores_everything_and_disable_cleans_up() {
        let mut m = Machine::new(Activation::Both, PttStyle::Hold);
        assert_eq!(m.step(Input::PttDown, 0), vec![]);
        m.step(Input::Enable, 0);
        m.step(Input::PttDown, 10);
        assert_eq!(m.step(Input::Disable, 20), vec![StopAndDiscard]);
        assert_eq!(m.phase, Phase::Off);
    }
}
