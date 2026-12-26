//! Lens voice control: "Lens, minimise this".
//!
//! Pipeline: push-to-talk key (or the opt-in wake phrase) → microphone (WASAPI, 16 kHz mono) →
//! local speech recognition (whisper.cpp's whisper-server on 127.0.0.1) → `grammar::interpret`
//! (voice-only commands, then the shared script intent engine) → the AI tool registry with its
//! risk gating (confirm-risk commands wait for a spoken or clicked "yes"). Audio never leaves
//! the PC and is never stored. See docs/VOICE.md.
//!
//! Pure, unit-tested parts: `grammar`, `numbers`, `fuzzy`, `catalog`, `state`, `audio`,
//! `safety`, `geometry`. Windows glue: `capture`, `winops`, `whisper`.

pub mod audio;
pub mod capture;
pub mod catalog;
pub mod config;
pub mod converse;
pub mod dictate;
pub mod early;
mod elsewhere;
pub mod fuzzy;
pub mod geometry;
pub mod grammar;
pub mod hold;
pub mod keyhold;
pub mod mic_retry;
pub mod numbers;
pub mod safety;
pub mod say;
pub mod state;
pub mod whisper;
pub mod winops;

use crate::ai::tools::{self, Risk, ToolHost};
use crate::app::conversation;
use config::VoiceConfig;
use grammar::{Interpretation, VoiceCommand};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use state::{Activation, Effect, Input, Machine, Phase, PttStyle};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

pub const EV_STATE: &str = "lens://voice/state";
pub const EV_LEVEL: &str = "lens://voice/level";
pub const EV_HEARD: &str = "lens://voice/heard";
pub const EV_RESULT: &str = "lens://voice/result";
pub const EV_APPLY: &str = "lens://voice/apply";
pub const EV_SPEECH: &str = "lens://voice/speech";

/// Longest command kept in memory (15 s).
const MAX_SAMPLES: usize = 16_000 * 15;
/// Longest sentence for a window (29 s): the recogniser reads 30 s at a time.
const MAX_WINDOW_SAMPLES: usize = 16_000 * 29;

#[derive(Debug, Clone, Serialize)]
pub struct StateEvent {
    pub phase: &'static str,
    pub enabled: bool,
    pub muted: bool,
    pub listening: bool,
    pub by_ptt: bool,
    pub activation: String,
    pub paused_reason: Option<&'static str>,
    pub hud_position: String,
    pub sounds: bool,
    /// Conversation mode is on.
    pub conversation: bool,
    /// "off" | "panel" | "fullscreen"
    pub conversation_view: String,
    /// Lens is speaking an answer aloud.
    pub speaking: bool,
    /// The utterance is for Lens (push-to-talk, wake word heard, conversation, an answer):
    /// the Dock morphs only when this is true, so ignored speech never shows.
    pub armed: bool,
    /// A Dock is showing the voice UI (the floating HUD then stays out of the way).
    pub dock_ui: bool,
    /// The words go to a window of Lens that asked for them and shows them itself (Lens Buddy).
    pub for_window: bool,
    /// The microphone stays open with no key held (a double tap, or the setting that a press starts
    /// and a press ends): the key sends when it is pressed again.
    pub hands_free: bool,
    /// Lens reads out something the person asked to hear (`read_out`), and Esc stops it.
    pub reading: bool,
}

/// Progress of a spoken answer (conversation mode reveals words in sync).
#[derive(Debug, Clone, Serialize)]
pub struct SpeechEvent {
    pub id: u64,
    /// Index of the word being spoken (whitespace-separated words).
    pub word: usize,
    pub done: bool,
    /// Stopped early (barge-in, Stop, Esc).
    pub interrupted: bool,
    /// How loud the voice is from now on: a mouth moves with it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sound: Option<Loudness>,
}

/// How loud a voice is, moment by moment. No sound can be made from it.
#[derive(Debug, Clone, Serialize)]
pub struct Loudness {
    /// Milliseconds from one number to the next.
    pub step: u32,
    /// 0 (silent) to 100 (as loud as this voice gets).
    pub levels: Vec<u8>,
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct ResultEvent {
    /// "done" | "failed" | "confirm" | "suggest" | "refused" | "info" | "hint"
    pub status: &'static str,
    pub heard: String,
    pub command: Option<String>,
    pub label: String,
    pub message: String,
    pub confidence: f32,
    /// Label of the undo step, if the action can be undone.
    pub undo: Option<String>,
    pub suggestion: Option<String>,
    /// End of speech → action done, when measured (ms).
    pub latency_ms: Option<u64>,
    /// The command ran from the partial transcript, before the final pass.
    pub early: bool,
    /// What the person asked for is shown and spoken by itself (an answer, a window read out), so a
    /// talk leaves this line out.
    pub unspoken: bool,
    /// `message` is what the person asked to hear ("what did I miss"), not what Lens did.
    pub answer: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct VoiceStatus {
    pub config: VoiceConfig,
    pub phase: &'static str,
    pub muted: bool,
    pub paused_reason: Option<&'static str>,
    pub engine_ready: bool,
    pub engine_error: Option<String>,
    pub hotkey_error: Option<String>,
    pub mic_error: Option<String>,
    /// A talk out loud is going on, in its window or without one.
    pub conversation: bool,
}

/// What waits for a yes. `answer`: it ends in something the person asked to hear ([`answers`]).
enum Pending {
    Tool { name: &'static str, args: Value, label: String, answer: bool },
    Command(Box<VoiceCommand>),
    ShelfClear,
    Chain { calls: Vec<(&'static str, Value)>, label: String, answer: bool },
}

struct Inner {
    app: Option<AppHandle>,
    cfg: VoiceConfig,
    machine: Machine,
    capture_stop: Option<Arc<AtomicBool>>,
    /// The microphone the running capture opened, so picking another one reopens it.
    capture_mic: String,
    utterance: Option<Vec<i16>>,
    preroll: audio::Ring,
    vad: audio::Vad,
    last_frame_ms: u64,
    last_level_ms: u64,
    last_partial_ms: u64,
    pending: Option<Pending>,
    /// What "undo" takes back, newest last: the undo ids of one command (`control::undo`) and its
    /// label.
    undo: Vec<(Vec<String>, String)>,
    /// Latest partial reading of the current utterance, and the one before it.
    partial: Option<early::Candidate>,
    prev_key: Option<String>,
    partial_busy: bool,
    /// Sample index where speech was last heard in this utterance.
    last_loud: usize,
    heard_speech: bool,
    silence_ms: u64,
    /// When the current silence began (end of speech), for latency.
    speech_end_at: u64,
    early_fired: bool,
    /// The wake word was recognised in this utterance's partials.
    utt_woke: bool,
    /// This utterance began right after "Hey Lens" on its own, so it needs no wake phrase however
    /// long it takes to say.
    after_wake: bool,
    /// Double-tapped: listening with no key held.
    latched: bool,
    dock_ui: bool,
    /// The current command was typed (no wake word or prefix needed).
    typed: bool,
    /// Bumped to drop stale recognitions and commands.
    generation: u64,
    paused_reason: Option<safety::PauseReason>,
    hotkeys: Vec<String>,
    hotkey_error: Option<String>,
    mic_error: Option<String>,
    mic_retry: mic_retry::MicRetry,
    engine_error: Option<String>,
    test_mic_until: u64,
    /// "Hey Lens" alone opens a short window where the next utterance needs no wake phrase.
    woke_until: u64,
    mic_restarts: u32,
    apps: (u64, Vec<String>),
    last_phase: Phase,
    /// The window this utterance is for, as words (`dictate.rs`). None: it is a command.
    dictation: Option<dictate::Dictation>,
    /// What Lens said last, for "read that back". Kept in memory only.
    said: String,
}

static START: OnceLock<Instant> = OnceLock::new();
static VOICE: OnceLock<Mutex<Inner>> = OnceLock::new();
static ENGINE: OnceLock<Mutex<Option<whisper::Server>>> = OnceLock::new();
static TICKER: OnceLock<()> = OnceLock::new();

thread_local! {
    /// The sentence whose command this thread is carrying out (`Inner::generation`).
    static WORK: std::cell::Cell<Option<u64>> = const { std::cell::Cell::new(None) };
}

/// Carries out a command on a thread of its own.
fn work(generation: u64, job: impl FnOnce() + Send + 'static) {
    crate::failsafe::thread::spawn(move || {
        WORK.set(Some(generation));
        job();
    });
}

fn now() -> u64 {
    START.get_or_init(Instant::now).elapsed().as_millis() as u64
}

fn activation_of(cfg: &VoiceConfig) -> Activation {
    match cfg.activation.as_str() {
        "wake" => Activation::Wake,
        "both" => Activation::Both,
        _ => Activation::PushToTalk,
    }
}

fn style_of(cfg: &VoiceConfig) -> PttStyle {
    if cfg.ptt_style == "toggle" {
        PttStyle::Toggle
    } else {
        PttStyle::Hold
    }
}

fn voice() -> MutexGuard<'static, Inner> {
    VOICE
        .get_or_init(|| {
            let cfg = VoiceConfig::load();
            Mutex::new(Inner {
                app: None,
                machine: Machine::new(activation_of(&cfg), style_of(&cfg)),
                vad: audio::Vad::new(cfg.sensitivity),
                cfg,
                capture_stop: None,
                capture_mic: String::new(),
                utterance: None,
                preroll: audio::Ring::new(16_000 * 3 / 10),
                last_frame_ms: 0,
                last_level_ms: 0,
                last_partial_ms: 0,
                pending: None,
                undo: Vec::new(),
                partial: None,
                prev_key: None,
                partial_busy: false,
                last_loud: 0,
                heard_speech: false,
                silence_ms: 0,
                speech_end_at: 0,
                early_fired: false,
                utt_woke: false,
                after_wake: false,
                latched: false,
                dock_ui: false,
                typed: false,
                generation: 0,
                paused_reason: None,
                hotkeys: Vec::new(),
                hotkey_error: None,
                mic_error: None,
                mic_retry: mic_retry::MicRetry::default(),
                engine_error: None,
                test_mic_until: 0,
                woke_until: 0,
                mic_restarts: 0,
                apps: (0, Vec::new()),
                last_phase: Phase::Off,
                dictation: None,
                said: String::new(),
            })
        })
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

fn engine() -> MutexGuard<'static, Option<whisper::Server>> {
    ENGINE.get_or_init(|| Mutex::new(None)).lock().unwrap_or_else(|e| e.into_inner())
}

fn phase_name(p: Phase) -> &'static str {
    match p {
        Phase::Off => "off",
        Phase::Idle => "idle",
        Phase::Listening => "listening",
        Phase::Thinking => "thinking",
        Phase::Confirming => "confirming",
        Phase::Done => "done",
        Phase::Error => "error",
        Phase::Muted => "muted",
        Phase::Paused => "paused",
    }
}

/// Pure on `v`: what is being said is meant for Lens. Other speech in the room never shows.
fn armed(v: &Inner) -> bool {
    v.machine.by_ptt() || v.utt_woke || v.after_wake || v.machine.in_conversation() || v.machine.expects_answer()
}

/// A Dock on screen shows the voice UI. Its last word doesn't count while its page is down.
fn dock_shows(v: &Inner) -> bool {
    v.dock_ui && !crate::app::renderer::is_down("dock")
}

fn state_event(v: &Inner) -> StateEvent {
    StateEvent {
        phase: phase_name(v.machine.phase),
        enabled: v.cfg.enabled,
        muted: v.machine.is_muted(),
        listening: v.capture_stop.is_some(),
        by_ptt: v.machine.by_ptt(),
        activation: v.cfg.activation.clone(),
        paused_reason: v.paused_reason.map(|r| r.label()),
        hud_position: v.cfg.hud_position.clone(),
        sounds: v.cfg.sounds,
        conversation: v.machine.in_conversation(),
        conversation_view: v.cfg.conversation.clone(),
        speaking: converse::is_speaking(),
        armed: armed(v),
        dock_ui: dock_shows(v),
        for_window: v.dictation.is_some(),
        hands_free: v.machine.phase == Phase::Listening && v.machine.by_ptt() && (v.latched || v.cfg.ptt_style == "toggle"),
        reading: converse::speaking().is_some_and(|id| id == READING.load(Ordering::Relaxed)),
    }
}

fn emit<S: Serialize + Clone>(app: &Option<AppHandle>, event: &str, payload: S) {
    if let Some(a) = app {
        let _ = a.emit(event, payload);
    }
}

fn app() -> Option<AppHandle> {
    voice().app.clone()
}

fn result(mut ev: ResultEvent) {
    let (app, speak) = {
        let mut v = voice();
        if matches!(ev.status, "done" | "confirm") && v.speech_end_at > 0 {
            ev.latency_ms = Some(now().saturating_sub(v.speech_end_at));
            ev.early = v.early_fired;
            v.speech_end_at = 0;
        }
        // In a talk its own page says the line; a second voice would talk over it.
        (v.app.clone(), v.cfg.tts_enabled && !v.machine.in_conversation())
    };
    if ev.status == "done" {
        for step in crate::ai::steps_told(&ev.heard) {
            crate::pc::watch::session::told(Some(&step));
        }
    }
    // Read aloud only what the user needs to hear (questions, answers, refusals).
    let (sum, answer) = (ev.command.as_deref() == Some("calculate"), ev.answer);
    if speak && (matches!(ev.status, "confirm" | "suggest" | "refused") || sum || answer) {
        let text = if ev.status == "confirm" { format!("{} Say yes or no.", ev.label) } else { ev.message.clone() };
        crate::failsafe::thread::spawn(move || {
            // An answer can be long, so there is a key that stops it. "Read that back" is for sums and
            // answers: a question or a refusal doesn't take their place.
            let said = if answer { read_out(&text) } else { say_line(&text, &AskedManner::default(), sum) };
            if let Err(e) = said {
                crate::tester::log("warn", "voice", &format!("Not read aloud: {e}"));
            }
        });
    }
    emit(&app, EV_RESULT, ev);
}

// ---------------------------------------------------------------------------------------------
// Setup and configuration
// ---------------------------------------------------------------------------------------------

/// Called once at startup (and lazily by any voice command): remembers the app, registers the
/// hotkeys and starts the background ticker.
pub fn init(app: &AppHandle) {
    let first = {
        let mut v = voice();
        let first = v.app.is_none();
        if first {
            v.app = Some(app.clone());
        }
        first
    };
    if first {
        let cfg = voice().cfg.clone();
        let _ = apply(cfg, false);
    }
    TICKER.get_or_init(|| {
        let _ = std::thread::Builder::new().name("lens-voice-tick".into()).spawn(tick_loop);
    });
}

/// Applies (and optionally saves) a new configuration.
pub fn apply(cfg: VoiceConfig, save: bool) -> Result<(), String> {
    let cfg = cfg.sanitized();
    if save {
        cfg.save()?;
    }
    let view = conversation::View::of(&cfg.conversation);
    let (talking, other_view) = {
        let v = voice();
        (v.machine.in_conversation(), conversation::View::of(&v.cfg.conversation) != view)
    };
    if talking && (!cfg.enabled || (other_view && view.is_none())) {
        end_talk();
    }
    let (enabled_now, was_enabled, app, engine_stale) = {
        let mut v = voice();
        let was = v.cfg.enabled;
        let stale = engine_settings_changed(&v.cfg, &cfg);
        if cfg.enabled && !was || cfg.mic_id != v.cfg.mic_id {
            v.mic_retry.try_now();
        }
        v.cfg = cfg.clone();
        v.machine.activation = activation_of(&cfg);
        v.machine.style = style_of(&cfg);
        v.vad = audio::Vad::new(cfg.sensitivity);
        (cfg.enabled, was, v.app.clone(), stale)
    };
    if enabled_now && !was_enabled || enabled_now && voice().machine.phase == Phase::Off {
        feed(Input::Enable);
    } else if !enabled_now && was_enabled {
        feed(Input::Disable);
    }
    if let Some(app) = app {
        register_hotkeys(&app, &cfg);
        if let (true, Some(view)) = (talking && enabled_now && other_view, view) {
            conversation::show(&app, view, || {}); // the talk goes on in the view just picked
        }
    }
    // The recogniser's lock is held while a model loads (up to 20 s) and while an utterance is
    // recognised, and Settings calls this directly: everything that takes it runs on its own thread.
    crate::failsafe::thread::spawn(move || {
        if enabled_now {
            if engine_stale {
                // Another program, model, language or thread count: the one that is running was
                // started with the old ones and would be used until Lens restarted.
                *engine() = None;
            }
            // Warm the recogniser so the first command is quick.
            let _ = ensure_engine();
        }
        // Checked after the wait, so a quick off-and-on never leaves it running while voice is off.
        let mut e = engine();
        if !voice().cfg.enabled {
            *e = None;
        }
    });
    sync_capture();
    emit_state();
    Ok(())
}

/// Whether the recogniser has to be started again for the new settings (pure): it is started once
/// with the program, the model, the language and the thread count, and kept loaded.
pub(crate) fn engine_settings_changed(old: &VoiceConfig, new: &VoiceConfig) -> bool {
    old.whisper_server_path != new.whisper_server_path || old.whisper_model_path != new.whisper_model_path || old.language != new.language || old.threads != new.threads
}

fn register_hotkeys(app: &AppHandle, cfg: &VoiceConfig) {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
    let gs = app.global_shortcut();
    let old: Vec<String> = std::mem::take(&mut voice().hotkeys);
    for k in old {
        if let Ok(sc) = k.parse::<Shortcut>() {
            let _ = gs.unregister(sc);
        }
    }
    let mut registered = Vec::new();
    let mut errors = Vec::new();
    keyhold::stop();
    if cfg.enabled {
        if let Some(vk) = keyhold::single_key(&cfg.ptt_hotkey) {
            // Hold Right Ctrl / Right Alt: a keyboard hook (global shortcuts need a key).
            keyhold::start(vk, on_hold);
        } else if cfg.wants_ptt() || cfg.activation == "wake" {
            // Even in wake mode the key works, so there's always an explicit way in.
            match cfg.ptt_hotkey.parse::<Shortcut>() {
                Ok(sc) => match gs.on_shortcut(sc, |_app, _s, ev| {
                    if key_for_window(if ev.state == ShortcutState::Pressed { hold::HoldOut::Start } else { hold::HoldOut::Send }) {
                        return;
                    }
                    if ev.state == ShortcutState::Pressed {
                        feed(Input::PttDown);
                    } else {
                        feed(Input::PttUp);
                    }
                }) {
                    Ok(()) => registered.push(cfg.ptt_hotkey.clone()),
                    Err(_) => errors.push(format!("{} is already used by another app or Lens feature.", cfg.ptt_hotkey)),
                },
                Err(_) => errors.push(format!("\"{}\" isn't a valid key combination.", cfg.ptt_hotkey)),
            }
        }
        if !cfg.mute_hotkey.is_empty() {
            match cfg.mute_hotkey.parse::<Shortcut>() {
                Ok(sc) => match gs.on_shortcut(sc, |_app, _s, ev| {
                    if ev.state == ShortcutState::Pressed {
                        let muted = voice().machine.is_muted();
                        set_muted(!muted);
                    }
                }) {
                    Ok(()) => registered.push(cfg.mute_hotkey.clone()),
                    Err(_) => errors.push(format!("{} is already used.", cfg.mute_hotkey)),
                },
                Err(_) => errors.push(format!("\"{}\" isn't a valid key combination.", cfg.mute_hotkey)),
            }
        }
    }
    let mut v = voice();
    v.hotkeys = registered;
    v.hotkey_error = if errors.is_empty() { None } else { Some(errors.join(" ")) };
}

/// Hold-to-talk decisions from the single-key hook (and the Dock button via `hold_button`).
fn on_hold(o: hold::HoldOut) {
    if key_for_window(o) {
        return;
    }
    match o {
        hold::HoldOut::Start => feed(Input::PttDown),
        hold::HoldOut::Send => feed(Input::PttUp),
        hold::HoldOut::Cancel => feed(Input::Cancel),
        hold::HoldOut::Latched => {
            voice().latched = true;
            emit_state(); // the Dock and the panel say that the key sends now
        }
    }
}

pub(crate) fn is_on() -> bool {
    voice().cfg.enabled
}

/// The floating panel sits under the Top Bar, not above the Dock.
pub(crate) fn panel_is_on_top() -> bool {
    voice().cfg.hud_position == "top"
}

/// The Dock / Mini shows the voice UI (`true`) or not; the floating HUD steps aside for it.
pub fn set_dock_ui(active: bool) {
    voice().dock_ui = active;
    emit_state();
}

pub fn status() -> VoiceStatus {
    // The recogniser may be busy with an utterance; busy counts as ready.
    let engine_ready = match ENGINE.get_or_init(|| Mutex::new(None)).try_lock() {
        Ok(mut e) => e.as_mut().map(|s| s.alive()).unwrap_or(false),
        Err(_) => true,
    };
    let v = voice();
    VoiceStatus {
        config: v.cfg.clone(),
        phase: phase_name(v.machine.phase),
        muted: v.machine.is_muted(),
        paused_reason: v.paused_reason.map(|r| r.label()),
        engine_ready,
        engine_error: v.engine_error.clone(),
        hotkey_error: v.hotkey_error.clone(),
        mic_error: v.mic_error.clone(),
        conversation: v.machine.in_conversation() || conversation::up(),
    }
}

fn emit_state() {
    let (app, ev) = {
        let mut v = voice();
        v.last_phase = v.machine.phase;
        (v.app.clone(), state_event(&v))
    };
    emit(&app, EV_STATE, ev);
}

// ---------------------------------------------------------------------------------------------
// The state machine driver
// ---------------------------------------------------------------------------------------------

/// Feeds one input to the state machine and performs the effects.
pub fn feed(input: Input) {
    let (effects, changed, left) = {
        let mut v = voice();
        // A command that ends after the person has begun the next one no longer counts.
        if matches!(input, Input::ActionDone | Input::ActionFailed) && WORK.get().is_some_and(|g| g != v.generation) {
            return;
        }
        let t = now();
        let given_up = dictate::gives_up(&input);
        let starts = input == Input::Dictate;
        let pressed = input == Input::PttDown;
        let fx = v.machine.step(input, t);
        if pressed && fx.contains(&Effect::StartCapture) && converse::is_speaking() {
            // The key was pressed to talk: Lens stops, whatever it was reading out. Off this
            // thread, because ending the voice takes a moment and the microphone opens now.
            crate::failsafe::thread::spawn(stop_speaking);
        }
        let changed = v.machine.phase != v.last_phase;
        // Something else took the microphone or closed it: the window gets back what was heard.
        let over = given_up || fx.contains(&Effect::StartCapture) || !matches!(v.machine.phase, Phase::Listening | Phase::Thinking);
        let left = if over && !starts { v.dictation.take() } else { None };
        (fx, changed, left)
    };
    if let Some(d) = left {
        tell(&d, d.kept());
    }
    for fx in effects {
        perform(fx);
    }
    sync_capture();
    if changed {
        emit_state();
    }
}

fn perform(fx: Effect) {
    match fx {
        Effect::StartCapture => {
            let mut v = voice();
            let pre = v.preroll.take();
            v.utterance = Some(pre);
            v.last_partial_ms = now();
            v.partial = None;
            v.prev_key = None;
            v.last_loud = 0;
            v.heard_speech = false;
            v.silence_ms = 0;
            v.speech_end_at = 0;
            v.early_fired = false;
            v.utt_woke = false;
            v.after_wake = now() <= v.woke_until;
            v.latched = false;
            v.typed = false;
            if v.machine.by_ptt() {
                v.mic_retry.try_now(); // the person pressed the key: no waiting after an error
            }
        }
        Effect::StopAndRecognise => {
            let (samples, generation, ready) = {
                let mut v = voice();
                v.generation += 1;
                if v.speech_end_at == 0 {
                    v.speech_end_at = now();
                }
                let for_window = v.dictation.is_some();
                let recorded = v.utterance.as_ref().map_or(0, Vec::len);
                let words = v.dictation.as_ref().filter(|_| v.heard_speech).and_then(|d| d.covering(v.last_loud, recorded));
                // A partial that already covers everything said is as good as a final pass.
                let ready = v
                    .partial
                    .as_ref()
                    .filter(|c| !for_window && v.heard_speech && c.covered >= v.last_loud && !c.interp.heard.is_empty())
                    .map(|c| c.interp.heard.clone())
                    .or(words);
                (v.utterance.take().unwrap_or_default(), v.generation, ready)
            };
            match ready {
                Some(text) => {
                    if finish_dictation(Ok(text.clone())) {
                        return;
                    }
                    emit(&app(), EV_HEARD, json!({ "text": text, "partial": false }));
                    feed(Input::Transcript(text));
                }
                None => {
                    crate::failsafe::thread::spawn(move || recognise(samples, generation));
                }
            }
        }
        Effect::StopAndDiscard => {
            voice().utterance = None;
        }
        Effect::Interpret(text) => {
            let generation = voice().generation;
            work(generation, move || handle_text(&text, generation));
        }
        Effect::AbortWork => {
            voice().generation += 1;
        }
        Effect::Approve => {
            let (pending, generation) = {
                let mut v = voice();
                (v.pending.take(), v.generation)
            };
            if let Some(p) = pending {
                work(generation, move || run_pending(p));
            } else {
                feed(Input::ActionDone);
            }
        }
        Effect::Deny => {
            if voice().pending.take().is_some() {
                result(ResultEvent { status: "info", label: "Cancelled".into(), message: "Cancelled.".into(), ..Default::default() });
            }
        }
        Effect::HintMuted => {
            let key = voice().cfg.mute_hotkey.clone();
            result(ResultEvent {
                status: "hint",
                label: "Voice is muted".into(),
                message: format!("Voice is muted. Press {} to unmute.", key),
                ..Default::default()
            });
        }
        Effect::HintTooShort => result(ResultEvent {
            status: "hint",
            label: "That was too short".into(),
            message: "Hold the key while you speak, then let go.".into(),
            ..Default::default()
        }),
    }
}

/// Pure: the microphone may open for voice (the settings test aside).
pub(crate) fn mic_allowed(revealed: bool, quitting: bool) -> bool {
    revealed && !quitting
}

fn mic_allowed_now() -> bool {
    mic_allowed(crate::app::loadguard::revealed(), crate::commands::power::quitting())
}

/// Starts or stops the microphone to match what the state needs: the wake listener, an
/// utterance, a spoken yes/no, or the settings mic test. Nothing else keeps the mic open.
fn sync_capture() {
    let mut v = voice();
    let t = now();
    let wake = v.machine.listens_hands_free();
    let locked = v.paused_reason == Some(safety::PauseReason::Locked);
    let answer = v.cfg.enabled && v.cfg.confirm_by_voice && v.machine.expects_answer() && !v.machine.is_muted() && !locked;
    // The microphone opens only once Lens has taken over the desktop and while it is not quitting:
    // never during start-up, where a Bluetooth headset would switch to its hands-free mode and
    // Windows could turn other sound down (docs/SAFETY_PROTOCOL.md, segment 4). The settings mic
    // test is the person's own click on a page they opened, so it may open it at any time.
    let need = v.cfg.enabled && (wake || answer || v.utterance.is_some()) && mic_allowed_now() || v.test_mic_until > t;
    // Another microphone was picked (Settings or the voice setup) while one is open: close it, and
    // the new one opens below. Before, the old one kept listening until voice was switched off.
    if need && v.capture_mic != v.cfg.mic_id {
        if let Some(stop) = v.capture_stop.take() {
            stop.store(true, Ordering::Relaxed);
        }
    }
    // After a microphone error it waits before trying again, longer each time (mic_retry.rs).
    if need && v.capture_stop.is_none() && v.mic_retry.may_try(t) {
        let stop = Arc::new(AtomicBool::new(false));
        v.capture_stop = Some(stop.clone());
        v.last_frame_ms = t;
        v.vad.recalibrate();
        let mic = v.cfg.mic_id.clone();
        v.capture_mic = mic.clone();
        let _ = std::thread::Builder::new().name("lens-voice-mic".into()).spawn(move || {
            let r = capture::run(&mic, &stop, &mut |f: &[i16]| on_frame(f));
            if let Err(e) = r {
                on_capture_error(&stop, e);
            }
        });
    } else if !need {
        if let Some(stop) = v.capture_stop.take() {
            stop.store(true, Ordering::Relaxed);
        }
    }
}

fn on_capture_error(stop: &Arc<AtomicBool>, e: String) {
    {
        let mut v = voice();
        // One that was closed already, or replaced by another microphone, has nothing to say about
        // what is being heard now.
        if !v.capture_stop.as_ref().is_some_and(|s| Arc::ptr_eq(s, stop)) {
            return;
        }
        v.capture_stop = None;
    }
    mic_failed(e);
}

/// The microphone couldn't open, or stopped. It is said once, then tried again quietly
/// (mic_retry.rs); Settings shows the error for as long as it lasts. A window that was being
/// spoken to always hears of it.
fn mic_failed(e: String) {
    let (tell, capturing) = {
        let mut v = voice();
        v.mic_error = Some(e.clone());
        (v.mic_retry.failed(now()), v.utterance.is_some())
    };
    if fail_dictation(&e) {
        return;
    }
    if tell {
        result(ResultEvent { status: "failed", label: "Microphone".into(), message: e, ..Default::default() });
    }
    // What was being said is lost. Anything else (a typed command, an open question) carries on.
    if capturing {
        feed(Input::Cancel);
    }
}

fn on_frame(frame: &[i16]) {
    let db = audio::dbfs(frame);
    let mut inputs = Vec::new();
    let mut barge_in = false;
    let level = {
        let mut v = voice();
        let t = now();
        v.last_frame_ms = t;
        v.mic_error = None;
        v.mic_retry.works(t);
        v.mic_restarts = 0;
        let show_level = v.utterance.is_some() || v.test_mic_until > t;
        let longest = if v.dictation.is_some() { MAX_WINDOW_SAMPLES } else { MAX_SAMPLES };
        if let Some(u) = v.utterance.as_mut() {
            if u.len() < longest {
                u.extend_from_slice(frame);
            }
            let len = u.len();
            if v.vad.loud(db) {
                v.heard_speech = true;
                v.last_loud = len;
                v.silence_ms = 0;
                v.speech_end_at = 0;
            } else if v.heard_speech {
                if v.silence_ms == 0 {
                    v.speech_end_at = t;
                }
                v.silence_ms += 20;
            }
        } else {
            v.preroll.push(frame);
        }
        let listening_for_speech = v.cfg.enabled && v.machine.listens_hands_free() || v.machine.expects_answer();
        if listening_for_speech {
            // While Lens speaks, its own voice reaches the mic: only clearly louder speech
            // barges in.
            let speaking = converse::is_speaking();
            match v.vad.push(if speaking { db - 8.0 } else { db }) {
                Some(audio::VadEvent::SpeechStart) => {
                    barge_in = speaking;
                    inputs.push(Input::SpeechStart)
                }
                Some(audio::VadEvent::SpeechEnd) => inputs.push(Input::SpeechEnd),
                None => {}
            }
        } else if v.dictation.is_some() {
            // Only to learn how loud the room is: with a quiet microphone nothing would count as
            // speech, and a follow-up would close on someone who is talking.
            v.vad.push(db);
        }
        if show_level && t.saturating_sub(v.last_level_ms) >= 50 {
            v.last_level_ms = t;
            Some((v.app.clone(), audio::meter(db)))
        } else {
            None
        }
    };
    if let Some((app, level)) = level {
        emit(&app, EV_LEVEL, json!({ "level": level }));
    }
    maybe_fire_early();
    if barge_in {
        // Barge-in: the user talks over the answer, so stop speaking and listen.
        stop_speaking();
    }
    for i in inputs {
        feed(i);
    }
}

// ---------------------------------------------------------------------------------------------
// Recognition
// ---------------------------------------------------------------------------------------------

fn ensure_engine() -> Result<(), String> {
    let (server, model, threads, lang) = {
        let v = voice();
        (v.cfg.whisper_server_path.clone(), v.cfg.whisper_model_path.clone(), v.cfg.threads, v.cfg.language.clone())
    };
    let mut e = engine();
    if let Some(s) = e.as_mut() {
        if s.alive() {
            return Ok(());
        }
    }
    *e = None;
    match whisper::Server::start(&server, &model, threads, &lang) {
        Ok(s) => {
            *e = Some(s);
            voice().engine_error = None;
            Ok(())
        }
        Err(err) => {
            voice().engine_error = Some(err.clone());
            Err(err)
        }
    }
}

fn transcribe(samples: &[i16]) -> Result<String, String> {
    if samples.len() < 16_000 * 3 / 10 {
        return Ok(String::new()); // < 300 ms: nothing said
    }
    ensure_engine()?;
    let wav = audio::wav(samples, audio::SAMPLE_RATE);
    let e = engine();
    let s = e.as_ref().ok_or("Speech recognition isn't running.")?;
    s.transcribe(&wav, whisper::BIAS)
}

fn recognise(samples: Vec<i16>, generation: u64) {
    let started = Instant::now();
    let r = transcribe(&samples);
    if voice().generation != generation {
        return; // cancelled or superseded
    }
    if finish_dictation(r.clone()) {
        return;
    }
    match r {
        Ok(text) => {
            emit(&app(), EV_HEARD, json!({ "text": text, "partial": false, "ms": started.elapsed().as_millis() as u64 }));
            if text.trim().is_empty() && voice().machine.by_ptt() {
                result(ResultEvent {
                    status: "failed",
                    label: "Didn't catch that".into(),
                    message: "Didn't catch that. Try again, or say \"Lens, help\".".into(),
                    ..Default::default()
                });
            }
            feed(Input::Transcript(text));
        }
        Err(e) => {
            result(ResultEvent { status: "failed", label: "Speech recognition".into(), message: e, ..Default::default() });
            feed(Input::Transcript(String::new()));
        }
    }
}

/// Live words while a push-to-talk utterance is still going (only when the recogniser is free).
/// Streaming: re-recognises the utterance so far (at most the last 6 s) every ~350 ms while
/// the user talks, shows the live words, wakes the Dock when "Lens" is heard, and lets safe
/// commands fire the moment speech ends. Runs only when the recogniser is free.
///
/// A sentence for a window (`for_window`) is shown whole; a command is short, so its last 6 s are
/// enough.
fn partial_transcript(samples: Vec<i16>, covered: usize, generation: u64, for_window: bool) {
    let window = if for_window { &samples[..] } else { &samples[samples.len().saturating_sub(16_000 * 6)..] };
    let wav = audio::wav(window, audio::SAMPLE_RATE);
    let text = {
        let Some(Ok(guard)) = ENGINE.get().map(|m| m.try_lock()) else {
            voice().partial_busy = false;
            return;
        };
        let r = guard.as_ref().map(|s| s.transcribe(&wav, whisper::BIAS));
        drop(guard);
        match r {
            Some(Ok(t)) => t,
            _ => {
                voice().partial_busy = false;
                return;
            }
        }
    };
    if for_window {
        let ev = {
            let mut v = voice();
            v.partial_busy = false;
            if v.generation != generation || v.utterance.is_none() {
                return;
            }
            let text = grammar::for_a_window(&text, v.heard_speech);
            v.dictation.as_mut().and_then(|d| d.heard(&text, covered).map(|ev| (d.clone(), ev)))
        };
        if let Some((d, ev)) = ev {
            tell(&d, ev);
        }
        return;
    }
    let opts = options_for_next();
    let interp = grammar::interpret(&text, &opts);
    let key = interp.command.as_ref().and_then(early::intent_key);
    let (app, armed_now, show, ignore) = {
        let mut v = voice();
        v.partial_busy = false;
        if v.generation != generation || v.utterance.is_none() {
            return;
        }
        let was = v.utt_woke;
        if interp.woke && opts.require_wake && !interp.heard.is_empty() {
            v.utt_woke = true;
        }
        // Wake mode: three words in and no "Lens" → not for us; drop it silently.
        let ignore = opts.require_wake && !interp.woke && text.split_whitespace().count() >= 3;
        let armed = armed(&v);
        v.prev_key = v.partial.as_ref().and_then(|c| c.key.clone());
        v.partial = Some(early::Candidate { interp, key, covered });
        (v.app.clone(), !was && v.utt_woke, armed && !text.trim().is_empty(), ignore)
    };
    if ignore {
        feed(Input::Cancel);
        return;
    }
    if armed_now {
        emit_state();
    }
    if show {
        emit(&app, EV_HEARD, json!({ "text": text, "partial": true }));
    }
    maybe_fire_early();
}

fn risk3(r: &crate::ai::intent::RawIntent) -> early::Risk3 {
    match tools::tool_for_intent(r).map(|(t, _)| tools::risk_of(t)) {
        Some(Risk::Low) => early::Risk3::Low,
        Some(Risk::Confirm) => early::Risk3::Confirm,
        _ => early::Risk3::Blocked,
    }
}

/// Fires a safe, complete command from the partial transcript once speech has ended.
fn maybe_fire_early() {
    let text = {
        let mut v = voice();
        if v.dictation.is_some() {
            return; // words for a window: never a command
        }
        if v.early_fired || v.machine.phase != Phase::Listening || v.machine.expects_answer() {
            return;
        }
        let decision = v.partial.as_ref().and_then(|c| {
            let ok = early::can_fire(c, v.prev_key.as_deref(), v.last_loud, v.silence_ms, &risk3)
                && c.interp.command.as_ref().map(|cmd| !v.cfg.disabled_commands.iter().any(|d| d == cmd.id())).unwrap_or(false);
            ok.then(|| c.interp.heard.clone())
        });
        let Some(text) = decision else { return };
        v.early_fired = true;
        text
    };
    feed(Input::EarlyFire(text));
}

// ---------------------------------------------------------------------------------------------
// Interpreting and running commands
// ---------------------------------------------------------------------------------------------

fn app_names() -> Vec<String> {
    {
        let v = voice();
        if now().saturating_sub(v.apps.0) < 60_000 && !v.apps.1.is_empty() {
            return v.apps.1.clone();
        }
    }
    let mut names: Vec<String> = crate::sys_telemetry::scan_start_menu_apps().into_iter().map(|a| a.name).collect();
    for w in crate::win_windows::list_running_windows() {
        names.push(w.process_name.trim_end_matches(".exe").to_string());
    }
    // Lens's own windows, folders and websites by name, so "downloads" isn't heard as an app.
    names.extend(crate::ai::everyday::names().map(str::to_string));
    names.sort();
    names.dedup();
    names.truncate(2000);
    voice().apps = (now(), names.clone());
    names
}

/// Pure (tested): must what is said begin with the wake phrase? Never when Lens `asked` for it: a
/// yes or no, a talk, a typed command, or what follows "Hey Lens" on its own.
fn needs_phrase(cfg: &VoiceConfig, by_ptt: bool, asked: bool) -> bool {
    !asked && if by_ptt { cfg.require_prefix } else { cfg.wants_wake() }
}

fn options_for_next() -> grammar::Options {
    let (cfg, by_ptt, asked) = {
        let v = voice();
        let asked = v.machine.expects_answer() || v.machine.in_conversation() || v.typed || v.after_wake;
        (v.cfg.clone(), v.machine.by_ptt(), asked)
    };
    grammar::Options {
        wake_phrases: cfg.wake_phrases(),
        require_wake: needs_phrase(&cfg, by_ptt, asked),
        aliases: cfg.aliases.iter().map(|a| (a.phrase.clone(), a.means.clone())).collect(),
        app_names: app_names(),
        asr_confidence: 1.0,
    }
}

fn handle_text(text: &str, generation: u64) {
    let opts = options_for_next();
    let interp = grammar::interpret(text, &opts);
    if voice().generation != generation {
        return;
    }
    decide(interp, generation);
}

/// One of their routines, by its name. What was heard may have that a little wrong, but then only where it is no other command.
fn a_routine(i: &Interpretation) -> Option<crate::ai::Intent> {
    if !i.woke || i.heard.is_empty() || voice().machine.expects_answer() {
        return None;
    }
    crate::ai::routine_intent(&i.heard, matches!(&i.command, None | Some(VoiceCommand::Ask(_))))
}

/// A command for another app ("click Save", "type hello in Notepad"), where Lens's own grammar has
/// nothing better: it knows no such command, or it would type an app's name as if it were text.
/// Never while a yes or no is waited for: "press OK" is no answer, and must not press anything.
fn for_an_app(i: &Interpretation) -> Option<crate::ai::Intent> {
    if !crate::pc::available() || !i.woke || i.heard.is_empty() || voice().machine.expects_answer() {
        return None;
    }
    // "Buddy, open Notepad and type hello" is the Buddy's to do.
    if matches!(&i.command, Some(VoiceCommand::Intent(r)) if r.action == "ask_buddy") {
        return None;
    }
    // "Watch me", and while Lens does, "done" and "stop" are about that.
    if let Some(about) = crate::ai::watch_intent(&i.heard) {
        return Some(about);
    }
    // "Open Notepad and type hello": Lens's own grammar can only have half of it.
    if let Some(row) = crate::ai::several_now(&i.heard).filter(|r| steps_of(r).contains(&crate::ai::USE_APP)) {
        return Some(row);
    }
    let intent = crate::ai::pc_intent_for(&i.heard, &crate::pc::is_open)?;
    let named = intent.args.get("app").is_some_and(|a| a.is_string());
    match &i.command {
        None => Some(intent),
        Some(VoiceCommand::Dictate(_)) if named => Some(intent),
        Some(VoiceCommand::Ask(_)) if matches!(intent.action.as_str(), crate::ai::READ_APP | crate::ai::SHOW_APP) => Some(intent),
        Some(_) => None,
    }
}

/// "Where's Save?", which can be about anything: shown when the window in front has a thing of that very name. `false`: it goes
/// on as what it was heard as.
fn shown_in_app(i: &Interpretation) -> bool {
    use crate::pc::show;
    if !crate::pc::available() || !i.woke || i.heard.is_empty() || !matches!(&i.command, None | Some(VoiceCommand::Ask(_))) {
        return false;
    }
    let held = {
        let v = voice();
        v.machine.expects_answer() || v.cfg.disabled_commands.iter().any(|d| d == crate::ai::SHOW_APP)
    };
    if held || show::read(&i.heard, &crate::pc::is_open).is_none_or(|a| a.is_loose()) {
        return false;
    }
    let shown = app().and_then(|app| as_voice(|| tools::lens::LensToolHost { app }.show(&i.heard, false, show::ShowNeed::Exact)).ok()).flatten();
    let Some(news) = shown else { return false };
    result(ResultEvent { status: "done", heard: i.heard.clone(), command: Some(crate::ai::SHOW_APP.into()), label: news.words.clone(), message: news.words, confidence: 1.0, ..Default::default() });
    feed(Input::ActionDone);
    true
}

/// What an intent does: one action, or each of several asked in one sentence.
fn steps_of(i: &crate::ai::Intent) -> Vec<&str> {
    match i.args.get("steps").and_then(Value::as_array).filter(|_| i.action == crate::ai::SEVERAL) {
        Some(steps) => steps.iter().filter_map(Value::as_str).collect(),
        None => vec![i.action.as_str()],
    }
}

/// Runs one of those. A step that needs the person's OK goes to the approval card, which shows
/// exactly what will happen: a "yes" heard in the room is not enough to send or delete something.
fn use_app(intent: crate::ai::Intent, heard: String) {
    crate::presence::person_starts();
    let Some(app) = app() else {
        feed(Input::ActionFailed);
        return;
    };
    let host = tools::lens::LensToolHost { app: app.clone() };
    let base = ResultEvent { heard: heard.clone(), command: Some(intent.action.clone()), label: intent.summary.clone(), confidence: 1.0, ..Default::default() };
    if intent.action == crate::ai::READ_APP {
        match as_voice(|| host.read_window(&heard)) {
            Ok(text) => {
                result(ResultEvent { status: "done", message: "Reading it to you. Press Esc to stop.".into(), unspoken: true, ..base });
                feed(Input::ActionDone);
                if let Err(e) = read_out(&text) {
                    result(ResultEvent { status: "failed", label: "Reading aloud".into(), message: e, ..Default::default() });
                }
            }
            Err(e) => {
                result(ResultEvent { status: "failed", message: e, ..base });
                feed(Input::ActionFailed);
            }
        }
        return;
    }
    if intent.action == crate::ai::SHOW_APP {
        let shown = as_voice(|| host.show(&heard, false, crate::pc::show::ShowNeed::Any)).and_then(|n| n.ok_or_else(|| "I didn't understand that.".to_string()));
        let (status, message) = match shown {
            Ok(news) => ("done", news.words),
            Err(e) => ("failed", e),
        };
        result(ResultEvent { status, message, ..base });
        feed(if status == "done" { Input::ActionDone } else { Input::ActionFailed });
        return;
    }
    if [crate::ai::SEVERAL, crate::ai::WATCH, crate::ai::ROUTINE].contains(&intent.action.as_str()) {
        // While a step waits on its card, Voice is ready for the next thing.
        let waiting = AtomicBool::new(false);
        let waits = || {
            if !waiting.swap(true, Ordering::Relaxed) {
                result(ResultEvent { status: "info", message: "One of these needs your OK. Look at the card.".into(), ..base.clone() });
                feed(Input::ActionDone);
            }
        };
        let ran = as_voice(|| crate::commands::ai::run_here(&app, &intent, &waits));
        let (failed, message, undo) = match ran {
            Ok(said) => (said.error.is_some(), crate::ai::ran_line(&said.text).or(said.error).unwrap_or(said.text), said.undo),
            Err(e) => (true, e, Vec::new()),
        };
        let label = (!undo.is_empty()).then(|| intent.summary.clone());
        push_undo(undo, intent.summary.clone());
        result(ResultEvent { status: if failed { "failed" } else { "done" }, message, undo: label, ..base });
        if !waiting.load(Ordering::Relaxed) {
            feed(if failed { Input::ActionFailed } else { Input::ActionDone });
        }
        return;
    }
    let direct = match as_voice(|| host.direct(&heard, false)) {
        Ok(d) => d,
        Err(e) => {
            result(ResultEvent { status: "failed", message: e, ..base });
            feed(Input::ActionFailed);
            return;
        }
    };
    if direct.ask {
        let asked = crate::commands::ai::ai_run_intent(app, intent);
        let (status, message) = match asked {
            Ok(_) => ("info", "This one needs your OK. Look at the card.".to_string()),
            Err(e) => ("failed", e),
        };
        result(ResultEvent { status, message, ..base });
        feed(Input::ActionDone);
        return;
    }
    let several = direct.args["steps"].as_array().is_some_and(|s| s.len() > 1);
    let _batch = several.then(crate::presence::a_batch);
    let ran = as_voice(|| host.run_undoable("lens_pc_do", &direct.args)).and_then(|(text, undo)| crate::pc::instant::outcome(&text, &direct.did).map(|line| (line, undo)));
    match ran {
        Ok((message, undo)) => {
            let label = undo.is_some().then(|| intent.summary.clone());
            push_undo(undo.into_iter().collect(), intent.summary.clone());
            result(ResultEvent { status: "done", message, undo: label, ..base });
            feed(Input::ActionDone);
        }
        Err(e) => {
            result(ResultEvent { status: "failed", message: e, ..base });
            feed(Input::ActionFailed);
        }
    }
}

/// The person switched this command off in the Voice list.
fn turned_off(about: ResultEvent) {
    result(ResultEvent { status: "refused", message: "That voice command is turned off in Voice settings.".into(), ..about });
    feed(Input::ActionFailed);
}

/// Asks a yes-or-no question and waits for the answer. The question shows only once the state
/// machine is waiting, so no surface is ever left with one that nothing will settle.
fn ask(p: Pending, question: ResultEvent) {
    voice().pending = Some(p);
    feed(Input::NeedsConfirm);
    let (waiting, off) = {
        let mut v = voice();
        let waiting = v.machine.is_confirming();
        if !waiting {
            v.pending = None;
        }
        (waiting, v.machine.phase == Phase::Off)
    };
    if waiting {
        result(question);
    } else if off {
        // Typed with voice turned off: there is nobody to hear the yes.
        result(ResultEvent { status: "refused", message: "That needs a yes or a no first. Turn on voice, then try again.".into(), ..question });
    } else {
        result(ResultEvent { status: "info", label: "Cancelled".into(), message: "Cancelled.".into(), ..Default::default() });
    }
}

/// What was said while a yes or no was waited for starts no routine and presses nothing in another app, also when it is no answer:
/// "press OK" to Lens's own question must not press the OK of the window in front. Lens's own commands, "type" and "paste" among
/// them, still run.
fn may_act_elsewhere(dropped: bool, i: &Interpretation) -> Option<&Interpretation> {
    (!dropped).then_some(i)
}

fn decide(i: Interpretation, generation: u64) {
    let heard = i.heard.clone();
    // A cough or "um" while a yes or no is waited for says nothing about the question: it stays open.
    if heard.trim().is_empty() && voice().machine.is_confirming() {
        feed(Input::Transcript(String::new()));
        return;
    }
    // A question is open and something else was said: the question is dropped, not left waiting
    // behind whatever this turns out to be.
    let dropped = voice().machine.is_confirming() && !matches!(i.command, Some(VoiceCommand::Confirm(_)));
    if dropped {
        voice().pending = None;
        feed(Input::DropQuestion);
    }
    // While Lens watches what they do, what they tell it is part of that (pc/watch.rs). What came of it is in `result`.
    crate::pc::watch::session::told(None);
    if let Some(intent) = may_act_elsewhere(dropped, &i).and_then(|i| a_routine(i).or_else(|| for_an_app(i))) {
        if voice().generation != generation {
            return;
        }
        let off = &voice().cfg.disabled_commands.clone();
        if steps_of(&intent).iter().any(|a| off.iter().any(|d| d == catalog::id_for_action(a))) {
            turned_off(ResultEvent { heard, command: Some(intent.action), label: intent.summary, ..Default::default() });
            return;
        }
        use_app(intent, heard);
        return;
    }
    if may_act_elsewhere(dropped, &i).is_some_and(shown_in_app) {
        return;
    }
    let Some(cmd) = i.command.clone() else {
        if !i.woke {
            feed(Input::Cancel); // not for Lens
            return;
        }
        if heard.is_empty() || i.confidence >= 1.0 {
            // "Hey Lens" on its own: listen for the command without the wake phrase.
            voice().woke_until = now() + 6_000;
            result(ResultEvent { status: "info", heard, label: "I'm listening".into(), message: "I'm listening.".into(), ..Default::default() });
            feed(Input::Cancel);
            return;
        }
        if let Some(s) = i.suggestion.clone() {
            let again = grammar::interpret(&s, &grammar::Options { app_names: Vec::new(), ..options_for_next() });
            if let Some(c) = again.command {
                ask(Pending::Command(Box::new(c)), ResultEvent {
                    status: "suggest",
                    heard,
                    label: format!("Did you mean \"{}\"?", s),
                    message: format!("Did you mean \"{}\"?", s),
                    suggestion: Some(s),
                    ..Default::default()
                });
                return;
            }
        }
        result(ResultEvent {
            status: "failed",
            heard,
            label: "Didn't catch that".into(),
            message: if dropped {
                "That wasn't a yes or a no, so nothing was done.".into()
            } else {
                "I didn't understand that. Say \"Lens, help\" to see what you can say.".into()
            },
            ..Default::default()
        });
        feed(Input::ActionFailed);
        return;
    };

    // Answers are handled even below the confidence threshold ("yeah" vs "yes").
    if let VoiceCommand::Confirm(yes) = cmd {
        if voice().machine.is_confirming() {
            feed(Input::Answer(yes));
        } else {
            if !yes {
                // "Stop", with nothing to say no to: what Lens is about to do ("Shutting down in a
                // minute"), what it is reading out, or the list of commands.
                let stopped = app().and_then(|app| crate::tellme::watch::stop_notice(&app));
                stop_speaking();
                help(false);
                if let Some(message) = stopped {
                    done(heard, &cmd, i.confidence, message, None);
                    return;
                }
            }
            feed(Input::Cancel);
        }
        return;
    }

    if i.confidence < grammar::MIN_CONFIDENCE {
        let label = cmd.label();
        ask(Pending::Command(Box::new(cmd)), ResultEvent {
            status: "suggest",
            heard,
            label: format!("Did you mean \"{}\"?", label),
            message: format!("Did you mean \"{}\"?", label),
            suggestion: Some(label),
            confidence: i.confidence,
            ..Default::default()
        });
        return;
    }

    let ids: Vec<String> = match &cmd {
        VoiceCommand::Chain(list) => list.iter().map(|r| catalog::id_for_action(r.action).to_string()).collect(),
        other => vec![other.id().to_string()],
    };
    if voice().cfg.disabled_commands.iter().any(|d| ids.contains(d)) {
        turned_off(ResultEvent { heard, command: Some(cmd.id().to_string()), label: cmd.label(), ..Default::default() });
        return;
    }
    if voice().generation != generation {
        return;
    }
    execute(cmd, heard, i.confidence);
}

fn apply_ui(action: &str, args: Value) {
    emit(&app(), EV_APPLY, json!({ "action": action, "args": args }));
}

/// The list of what to say, in the voice panel: there, or gone.
fn help(open: bool) {
    apply_ui("help", json!({ "open": open }));
}

/// Pure: whether a command is a question Lens answers itself: "what did I miss", "what's on tomorrow",
/// "what are you waiting for". (A sum is its own label: "12 × 7 = 84".)
fn answers(cmd: &VoiceCommand) -> bool {
    let asks = |i: &crate::ai::intent::RawIntent| i.action == "catch_up" || i.action == "waiting" && i.arg_str("do") == Some("list");
    match cmd {
        VoiceCommand::Intent(i) => asks(i),
        VoiceCommand::Chain(all) => all.iter().any(asks),
        _ => false,
    }
}

fn done(heard: String, cmd: &VoiceCommand, confidence: f32, message: String, undo: Option<String>) {
    use VoiceCommand::*;
    tell_done(ResultEvent {
        heard,
        command: Some(cmd.id().to_string()),
        label: cmd.label(),
        message,
        confidence,
        undo,
        unspoken: matches!(cmd, Ask(_) | Summarize(_) | ReadBack | Converse(_)),
        answer: answers(cmd),
        ..Default::default()
    });
}

/// Says that a command is done. The Dock has room for a few words of an answer, and the voice panel for a
/// line or two, so all of it is in a notification, as when it is asked in search. A talk shows it in its
/// own window.
fn tell_done(r: ResultEvent) {
    if let Some(app) = app().filter(|_| r.answer && !voice().machine.in_conversation()) {
        crate::commands::notifications::push_with(&app, "Lens", &r.message, "Lens", crate::win_notifications::ANSWER, Vec::new());
    }
    result(ResultEvent { status: "done", ..r });
    feed(Input::ActionDone);
}

/// How a command ended, in the words of what carried it out.
fn ended(heard: String, cmd: &VoiceCommand, confidence: f32, how: Result<String, String>) {
    match how {
        Ok(said) => done(heard, cmd, confidence, said, None),
        Err(why) => failed(heard, cmd, why),
    }
}

fn with_app(job: impl FnOnce(&AppHandle) -> Result<String, String>) -> Result<String, String> {
    job(&app().ok_or("Lens isn't ready yet.")?)
}

/// Puts a question to the AI. It is answered in a talk, which the question opens and which hears
/// follow-ups without the wake phrase; or in Lens Command, for a person who turned that view off.
/// Over a game nothing opens: the answer is only spoken, and the microphone isn't left open where
/// nothing on screen would show it.
fn ask_ai(app: &AppHandle, q: elsewhere::Question) -> Result<String, String> {
    let (view, talking) = {
        let v = voice();
        (conversation::View::of(&v.cfg.conversation), v.machine.in_conversation())
    };
    if view.is_none() && !talking {
        return elsewhere::ask_in_command(app, q).map(|_| "Asking in Lens Command.".into());
    }
    let unseen = !talking && conversation::in_the_way(&winops::front());
    let ask = json!({ "text": q.text, "conversation": true, "about": q.about, "source": q.source, "unseen": unseen });
    let ask = move || apply_ui("ask", ask.clone());
    if talking || unseen {
        conversation::when_ready(app, ask);
    } else {
        talk(true, ask);
    }
    Ok("Thinking…".into())
}

fn refused(heard: String, cmd: &VoiceCommand, message: String) {
    result(ResultEvent { status: "refused", heard, command: Some(cmd.id().to_string()), label: cmd.label(), message, ..Default::default() });
    feed(Input::ActionFailed);
}

fn failed(heard: String, cmd: &VoiceCommand, message: String) {
    result(ResultEvent { status: "failed", heard, command: Some(cmd.id().to_string()), label: cmd.label(), message, ..Default::default() });
    feed(Input::ActionFailed);
}

fn execute(cmd: VoiceCommand, heard: String, confidence: f32) {
    crate::presence::person_starts();
    match &cmd {
        VoiceCommand::Confirm(_) => {}
        VoiceCommand::Undo => match run_undo() {
            Ok(msg) => done(heard, &cmd, confidence, msg, None),
            Err(e) => failed(heard, &cmd, e),
        },
        VoiceCommand::StopListening => {
            let key = voice().cfg.mute_hotkey.clone();
            set_muted(true);
            result(ResultEvent {
                status: "info",
                heard,
                command: Some(cmd.id().to_string()),
                label: "Voice is muted".into(),
                message: format!("Voice is muted. Press {} to turn it back on.", key),
                ..Default::default()
            });
            feed(Input::ActionDone);
        }
        VoiceCommand::PauseAgents => {
            let Some(app) = app() else {
                failed(heard, &cmd, "Lens isn't ready yet.".into());
                return;
            };
            if let Err(e) = crate::presence::set_paused(&app, true) {
                eprintln!("[Lens voice] saving Pause agents: {e}");
            }
            done(heard, &cmd, confidence, "Agents are paused. They can't use Lens until you resume.".into(), None);
        }
        VoiceCommand::ResumeAgents => {
            refused(heard, &cmd, "Agents only resume with a press. Right-click the Lens orb and choose Resume agents.".into());
        }
        VoiceCommand::Help => ended(heard, &cmd, confidence, with_app(elsewhere::show_help)),
        VoiceCommand::ShelfOpen => ended(heard, &cmd, confidence, with_app(elsewhere::open_shelf)),
        VoiceCommand::ShelfAddSelection => ended(heard, &cmd, confidence, with_app(elsewhere::selection_to_shelf)),
        VoiceCommand::ShelfClear => {
            ask(Pending::ShelfClear, ResultEvent {
                status: "confirm",
                heard,
                command: Some(cmd.id().to_string()),
                label: "Clear the Shelf?".into(),
                message: "Clear everything on the Shelf?".into(),
                confidence,
                ..Default::default()
            });
        }
        VoiceCommand::Summarize(what) => {
            let asked = with_app(|app| as_voice(|| elsewhere::to_summarise(app, what.clone())).and_then(|q| ask_ai(app, q)));
            ended(heard, &cmd, confidence, asked);
        }
        VoiceCommand::Ask(q) => {
            let asked = with_app(|app| ask_ai(app, elsewhere::Question::plain(q)));
            ended(heard, &cmd, confidence, asked);
        }
        VoiceCommand::Converse(on) => {
            let on = *on;
            talk(on, move || apply_ui("conversation", json!({ "open": on })));
            done(heard, &cmd, confidence, if on { "I'm listening.".into() } else { "Conversation ended.".into() }, None);
        }
        VoiceCommand::ReadBack => {
            let last = voice().said.clone();
            if last.is_empty() {
                failed(heard, &cmd, "Lens hasn't said anything yet.".into());
                return;
            }
            done(heard, &cmd, confidence, "Reading it again.".into(), None);
            if let Err(e) = read_out(&last) {
                result(ResultEvent { status: "failed", label: "Reading aloud".into(), message: e, ..Default::default() });
            }
        }
        VoiceCommand::Dictate(_) | VoiceCommand::PasteLastClip => {
            if !voice().cfg.allow_typing {
                refused(heard, &cmd, "Typing by voice is turned off in Voice settings.".into());
                return;
            }
            let target = winops::focused_target();
            if let Err(r) = safety::dictation_allowed(&target) {
                refused(heard, &cmd, r.message().into());
                return;
            }
            let r = match &cmd {
                VoiceCommand::Dictate(text) => winops::type_text(text),
                _ => winops::paste(),
            };
            match r {
                Ok(()) => done(heard, &cmd, confidence, if matches!(cmd, VoiceCommand::Dictate(_)) { "Typed.".into() } else { "Pasted.".into() }, None),
                Err(e) => failed(heard, &cmd, e),
            }
        }
        VoiceCommand::Chain(list) => {
            let mut calls: Vec<(&'static str, Value)> = Vec::new();
            for raw in list {
                let Some((tool, args)) = tools::tool_for_intent(raw) else {
                    failed(heard, &cmd, format!("\"{}\" can't be part of a chain.", raw.summary));
                    return;
                };
                match tools::validate(tool, &args) {
                    Ok(a) => calls.push((tool, a)),
                    Err(e) => {
                        failed(heard, &cmd, e);
                        return;
                    }
                }
            }
            if calls.iter().any(|(t, _)| tools::risk_of(t) == Risk::Blocked) {
                refused(heard, &cmd, "Lens doesn't allow one of those.".into());
                return;
            }
            // The shared safety gate sees every step, the same way it sees MCP and the assistant.
            let gate = gate_tools(calls.iter().map(|(t, _)| *t));
            if gate.is_block() {
                refused(heard, &cmd, gate_refusal(&gate));
                return;
            }
            let label = cmd.label();
            if gate.is_ask() || calls.iter().any(|(t, _)| tools::risk_of(t) == Risk::Confirm) {
                ask(Pending::Chain { calls, label: label.clone(), answer: answers(&cmd) }, ResultEvent {
                    status: "confirm",
                    heard,
                    command: Some("chain".into()),
                    label: format!("{}?", label),
                    message: confirm_line(&label, &gate),
                    confidence,
                    ..Default::default()
                });
                return;
            }
            match run_chain(&calls) {
                Ok((msg, undo)) => done(heard, &cmd, confidence, msg, undo),
                Err(e) => failed(heard, &cmd, e),
            }
        }
        VoiceCommand::Intent(raw) => {
            let Some((tool, args)) = tools::tool_for_intent(raw) else {
                // Maths and conversions answer in words.
                done(heard, &cmd, confidence, raw.summary.clone(), None);
                return;
            };
            let args = match tools::validate(tool, &args) {
                Ok(a) => a,
                Err(e) => {
                    failed(heard, &cmd, e);
                    return;
                }
            };
            let gate = gate_tools([tool]);
            if gate.is_block() {
                refused(heard, &cmd, gate_refusal(&gate));
                return;
            }
            let risk = match tools::risk_of(tool) {
                Risk::Low if gate.is_ask() => Risk::Confirm,
                r => r,
            };
            match risk {
                Risk::Blocked => refused(heard, &cmd, "Lens doesn't allow that.".into()),
                Risk::Confirm => {
                    let label = tools::describe(tool, &args);
                    ask(Pending::Tool { name: tool, args, label: label.clone(), answer: answers(&cmd) }, ResultEvent {
                        status: "confirm",
                        heard,
                        command: Some(cmd.id().to_string()),
                        label: format!("{}?", label),
                        message: confirm_line(&label, &gate),
                        confidence,
                        ..Default::default()
                    });
                }
                Risk::Low => match run_tool(tool, &args) {
                    Ok((msg, undo)) => done(heard, &cmd, confidence, msg, undo),
                    Err(e) => failed(heard, &cmd, e),
                },
            }
        }
    }
}

/// Asks the shared safety gate (`agentsafe`) about every tool a spoken command would run, as the
/// "voice" client. The worst answer wins: one block refuses the whole command, one ask turns it
/// into a "say yes or no" confirmation.
fn gate_tools<'a>(tools: impl IntoIterator<Item = &'a str>) -> crate::agentsafe::gate::GateDecision {
    worst_of(tools.into_iter().map(|t| crate::control::safety::check_legacy("voice", t, true)))
}

/// Pure: the strictest of several gate answers (block > ask > allow; first of each kind kept).
pub(crate) fn worst_of(ds: impl IntoIterator<Item = crate::agentsafe::gate::GateDecision>) -> crate::agentsafe::gate::GateDecision {
    let mut worst = crate::agentsafe::gate::GateDecision::allow();
    for d in ds {
        if d.is_block() {
            return d;
        }
        if d.is_ask() && !worst.is_ask() {
            worst = d;
        }
    }
    worst
}

fn gate_refusal(d: &crate::agentsafe::gate::GateDecision) -> String {
    let why = d.text();
    if why.is_empty() {
        "Lens's safety check stopped that.".into()
    } else {
        format!("Lens's safety check stopped that: {}.", why)
    }
}

/// "Close Notepad? Say yes or no." plus the gate's reasons when it asked.
pub(crate) fn confirm_line(label: &str, d: &crate::agentsafe::gate::GateDecision) -> String {
    let why = if d.is_ask() { crate::control::safety::reasons_json(d).iter().filter_map(|r| r.get("detail").and_then(Value::as_str).map(str::to_string)).collect::<Vec<_>>().join(" · ") } else { String::new() };
    if why.is_empty() {
        format!("{}? Say yes or no.", label)
    } else {
        format!("{}? {}. Say yes or no.", label, why)
    }
}

fn run_pending(p: Pending) {
    match p {
        Pending::Tool { name, args, label, answer } => {
            let cmd_id = name.to_string();
            match run_tool(name, &args) {
                Ok((msg, undo)) => tell_done(ResultEvent { command: Some(cmd_id), label, message: msg, undo, answer, ..Default::default() }),
                Err(e) => {
                    result(ResultEvent { status: "failed", command: Some(cmd_id), label, message: e, ..Default::default() });
                    feed(Input::ActionFailed);
                }
            }
        }
        Pending::ShelfClear => ended(String::new(), &VoiceCommand::ShelfClear, 1.0, with_app(elsewhere::clear_shelf)),
        Pending::Command(cmd) => execute(*cmd, String::new(), 1.0),
        Pending::Chain { calls, label, answer } => match run_chain(&calls) {
            Ok((msg, undo)) => tell_done(ResultEvent { command: Some("chain".into()), label, message: msg, undo, answer, ..Default::default() }),
            Err(e) => {
                result(ResultEvent { status: "failed", command: Some("chain".into()), label, message: e, ..Default::default() });
                feed(Input::ActionFailed);
            }
        },
    }
}

/// Runs `f` as the person's own voice: shown as Voice, and never held by Pause agents (a question
/// that goes to an AI runs through `ai::run_request`, which is).
fn as_voice<R>(f: impl FnOnce() -> R) -> R {
    use crate::presence::{pause::Origin, tool, Actor};
    tool::with_actor(Actor::of_kind("voice"), || tool::with_origin(Origin::Person, f))
}

/// Runs a validated registry tool (same host the AI and MCP use); returns what it did and its undo id.
fn run_tool_raw(tool: &'static str, args: &Value) -> Result<(String, Option<String>), String> {
    let app = app().ok_or("Lens isn't ready yet.")?;
    let host = tools::lens::LensToolHost { app };
    as_voice(|| host.run_undoable(tool, args))
}

fn push_undo(ids: Vec<String>, label: String) {
    if ids.is_empty() {
        return;
    }
    let mut v = voice();
    v.undo.push((ids, label));
    if v.undo.len() > 5 {
        v.undo.remove(0);
    }
}

fn run_tool(tool: &'static str, args: &Value) -> Result<(String, Option<String>), String> {
    let (msg, id) = run_tool_raw(tool, args)?;
    let label = id.is_some().then(|| tools::describe(tool, args));
    if let (Some(id), Some(l)) = (id, label.clone()) {
        push_undo(vec![id], l);
    }
    Ok((msg, label))
}

/// Runs a chain in order; one undo puts all of it back. Stops at the first failure.
fn run_chain(calls: &[(&'static str, Value)]) -> Result<(String, Option<String>), String> {
    use crate::ai::several::{acts_in_front, Row};
    let host = tools::lens::LensToolHost { app: app().ok_or("Lens isn't ready yet.")? };
    let mut row = Row::new(&host);
    let (ids, outcome) = chain_steps(calls, |tool, args| {
        // "Open Notepad and snap it left": Notepad has to be in front first.
        if acts_in_front(tool, args) {
            row.settle();
            if let Some(why) = row.left_out(&tools::describe(tool, args), |_| 0) {
                return Err(why);
            }
        }
        let opening = row.opening(tool, args);
        let did = run_tool_raw(tool, args);
        row.went(opening, did.is_ok(), did.as_ref().map_or("", |(m, _)| m.as_str()));
        did
    });
    let label = (!ids.is_empty()).then(|| if ids.len() == 1 { "Undo that change".to_string() } else { format!("Undo all {} changes", ids.len()) });
    // Kept when a later step failed too: what already changed can still be put back with "undo".
    if let Some(l) = label.clone() {
        push_undo(ids, l);
    }
    outcome.map(|msgs| (msgs.join(" "), label))
}

/// Runs each step with `run` until one fails. Returns the undo ids of everything that did run
/// (also when a later step failed) and either every message or the first error.
pub(crate) fn chain_steps(
    calls: &[(&'static str, Value)],
    mut run: impl FnMut(&'static str, &Value) -> Result<(String, Option<String>), String>,
) -> (Vec<String>, Result<Vec<String>, String>) {
    let mut steps = Vec::new();
    let mut msgs = Vec::new();
    for (tool, args) in calls {
        match run(*tool, args) {
            Ok((msg, step)) => {
                msgs.push(msg);
                steps.extend(step);
            }
            Err(e) => return (steps, Err(e)),
        }
    }
    (steps, Ok(msgs))
}

/// Takes back the last command. A setting or window changed again since then stays as it is, and
/// the answer says so.
fn run_undo() -> Result<String, String> {
    let app = app().ok_or("Lens isn't ready yet.")?;
    let (ids, _) = voice().undo.pop().ok_or("Nothing to undo.")?;
    let out = crate::control::lens::undo_steps(&app, &ids);
    if out.undone.is_empty() {
        Err(out.text)
    } else {
        Ok(out.text)
    }
}

// ---------------------------------------------------------------------------------------------
// Public controls (commands, Dock mic, HUD)
// ---------------------------------------------------------------------------------------------

pub fn set_muted(muted: bool) {
    feed(if muted { Input::Mute } else { Input::Unmute });
    emit_state();
}

/// Runs a typed command through the same pipeline (HUD text box, settings "Try it").
pub fn run_typed(text: &str) -> Result<(), String> {
    let text: String = text.chars().take(400).collect();
    if text.trim().is_empty() {
        return Err("Type a command.".into());
    }
    if voice().machine.phase == Phase::Off {
        // Typed commands work even with the microphone side switched off.
        let mut i = grammar::interpret(&text, &grammar::Options { require_wake: false, ..options_for_next() });
        i.woke = true;
        if let Some(cmd) = i.command.clone() {
            if i.confidence >= grammar::MIN_CONFIDENCE {
                crate::failsafe::thread::spawn(move || execute(cmd, i.heard.clone(), i.confidence));
                return Ok(());
            }
        }
        return Err(i.suggestion.map(|s| format!("Did you mean \"{}\"?", s)).unwrap_or_else(|| "Lens didn't understand that.".into()));
    }
    voice().typed = true;
    feed(Input::Typed);
    feed(Input::Transcript(text));
    Ok(())
}

/// Conversation mode on/off. Off also stops any spoken answer.
pub fn set_conversation(on: bool) {
    talk(on, || {});
}

/// A talk out loud begins or ends, and its window with it. `then` runs once the window's page
/// hears what is sent to it.
fn talk(on: bool, then: impl Fn() + Clone + Send + 'static) {
    if on {
        refresh_pause(&winops::env(), true); // a talk that starts during a call never listens to it
    }
    feed(Input::Converse(on));
    if !on {
        stop_speaking();
    }
    sync_capture();
    emit_state();
    let (app, view) = {
        let v = voice();
        // "Let's talk" opens the panel with the view turned off as well: only questions go elsewhere then.
        (v.app.clone(), conversation::View::of(&v.cfg.conversation).unwrap_or(conversation::View::Panel))
    };
    match app {
        Some(app) if on => conversation::show(&app, view, move || {
            emit_state(); // for a page that was only just built
            then();
        }),
        app => {
            if let Some(app) = app {
                conversation::hide(&app);
            }
            then();
        }
    }
}

/// Ends a talk the person didn't end with a word or a click: Voice or its view was turned off, or
/// the window went.
fn end_talk() {
    talk(false, || apply_ui("conversation", json!({ "open": false })));
}

/// How a line is said where that isn't as in Settings: Lens Buddy has a voice of its own.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct AskedManner {
    pub voice: Option<String>,
    /// Times the speed in Settings, so whoever listens fast hears a slow talker fast too.
    pub speed: Option<f64>,
    pub pitch: Option<f64>,
}

impl AskedManner {
    fn over(&self, cfg: &VoiceConfig) -> say::Manner {
        say::Manner::new(self.voice.as_deref().unwrap_or(&cfg.tts_voice), cfg.tts_speed * self.speed.unwrap_or(1.0), self.pitch.unwrap_or(1.0))
    }
}

/// Speaks an answer, emitting word progress for the conversation view.
pub fn speak_answer(text: &str, how: &AskedManner) -> Result<u64, String> {
    say_line(text, how, true)
}

/// Says something the person asked for aloud a while ago ("tell me when the download is done"), when
/// Read answers aloud is on. In a spoken talk it stays quiet: a second voice would talk over it.
pub fn tell_aloud(text: &str) {
    let on = {
        let v = voice();
        v.cfg.enabled && v.cfg.tts_enabled && !v.machine.in_conversation()
    };
    if !on {
        return;
    }
    let text = text.to_string();
    crate::failsafe::thread::spawn(move || {
        if let Err(e) = say_line(&text, &AskedManner::default(), true) {
            crate::tester::log("warn", "voice", &format!("Not read aloud: {e}"));
        }
    });
}

/// `kept`: "read that back" says it again.
fn say_line(text: &str, how: &AskedManner, kept: bool) -> Result<u64, String> {
    let how = {
        let mut v = voice();
        if kept {
            v.said = text.to_string();
        }
        how.over(&v.cfg)
    };
    let owned = text.to_string();
    // The word it is on: loudness comes in between words.
    let on = AtomicUsize::new(0);
    let cb: Arc<dyn Fn(u64, converse::Progress) + Send + Sync> = Arc::new(move |id, p| {
        let mut ev = SpeechEvent { id, word: on.load(Ordering::Relaxed), done: false, interrupted: false, sound: None };
        match p {
            converse::Progress::Started => emit_state(),
            converse::Progress::Word(pos) => {
                ev.word = converse::word_index(&owned, pos);
                on.store(ev.word, Ordering::Relaxed);
            }
            converse::Progress::Sound(levels) => ev.sound = Some(Loudness { step: say::STEP_MS, levels }),
            converse::Progress::Done => (ev.word, ev.done) = (usize::MAX, true),
        }
        let finished = ev.done;
        emit(&app(), EV_SPEECH, ev);
        if finished {
            emit_state();
        }
    });
    converse::speak(text, &how, cb)
}

/// A line made into sound and not played, for a clip Lens Buddy speaks in.
pub fn sound_of(text: &str, how: &AskedManner) -> Result<say::SpokenSound, String> {
    let text: String = text.chars().filter(|c| !c.is_control() || *c == '\n').take(LONGEST_CLIP).collect();
    if text.trim().is_empty() {
        return Err("Nothing to say.".into());
    }
    let how = how.over(&voice().cfg);
    say::sound_of(&text, &how)
}

/// As much as fits a clip of half a minute.
const LONGEST_CLIP: usize = 500;

/// The line `read_out` is saying, by its number.
static READING: AtomicU64 = AtomicU64::new(0);

/// Reads out what the person asked to hear, until it ends or they press Esc in whichever app they
/// are. In a talk the words show in its window as they are said; otherwise the voice panel has a
/// key that stops it, also with Voice turned off (Lens search can ask for a reading too).
pub fn read_out(text: &str) -> Result<u64, String> {
    let id = speak_answer(text, &AskedManner::default())?;
    READING.store(id, Ordering::Relaxed);
    if voice().machine.in_conversation() {
        apply_ui("read_back", json!({ "text": text, "id": id }));
    } else if let Some(app) = app() {
        crate::app::setup::when_page_ready(&app, crate::app::notices::VOICE, emit_state);
    }
    crate::failsafe::thread::spawn(move || {
        if crate::presence::esc::pressed_while(|| converse::speaking() == Some(id)) {
            stop_speaking();
        }
    });
    Ok(id)
}

/// Stops the spoken answer (Stop button, Esc, barge-in).
pub fn stop_speaking() {
    if converse::stop() {
        emit(&app(), EV_SPEECH, SpeechEvent { id: 0, word: 0, done: true, interrupted: true, sound: None });
        emit_state();
    }
}

pub fn answer(yes: bool) {
    feed(Input::Answer(yes));
}

pub fn cancel() {
    feed(Input::Cancel);
}

// ---------------------------------------------------------------------------------------------
// One sentence for a window, as words (`dictate.rs`)
// ---------------------------------------------------------------------------------------------

fn tell(d: &dictate::Dictation, ev: dictate::DictationEvent) {
    if let Some(app) = app() {
        let _ = app.emit_to(d.window.as_str(), dictate::EV_DICTATION, ev);
    }
}

/// Opens the microphone for `window`, or closes it and sends or drops what was heard. Shares
/// Lens Voice's microphone, switch, mute and recogniser. Nothing it hears is run as a command.
pub fn dictate(window: &str, turn: u32, step: dictate::Step) -> Result<(), String> {
    let mine = |v: &Inner| v.dictation.as_ref().is_some_and(|d| d.is(window, turn));
    match step {
        dictate::Step::Start | dictate::Step::Follow => {
            let before = {
                let mut v = voice();
                dictate::may_start(v.cfg.enabled, v.machine.is_muted(), v.machine.expects_answer(), mic_allowed_now())?;
                if let Some(e) = v.engine_error.clone() {
                    // Said now, not after a whole sentence. The next press finds out if it is fixed.
                    crate::failsafe::thread::spawn(|| {
                        let _ = ensure_engine();
                    });
                    return Err(e);
                }
                v.generation += 1; // a guess still running belongs to what came before
                v.mic_error = None;
                v.mic_retry.try_now(); // the person pressed again: no waiting after an error
                v.dictation.replace(match step {
                    dictate::Step::Follow => dictate::Dictation::follow(window, turn, now()),
                    _ => dictate::Dictation::new(window, turn),
                })
            };
            if let Some(d) = before {
                tell(&d, d.kept()); // another window was listening: it gets back what it had
            }
            feed(Input::Dictate);
            let mut v = voice();
            if v.machine.phase != Phase::Listening && mine(&v) {
                v.dictation = None;
                return Err("Lens Voice isn't ready yet. Try again in a moment.".into());
            }
        }
        dictate::Step::Send => {
            let ours = {
                let mut v = voice();
                let ours = mine(&v);
                if let Some(d) = v.dictation.as_mut().filter(|_| ours) {
                    d.sent = true;
                }
                ours
            };
            if ours {
                feed(Input::DictateDone);
            }
        }
        dictate::Step::Drop => {
            let ours = {
                let mut v = voice();
                let ours = mine(&v);
                if ours {
                    v.dictation = None;
                }
                ours
            };
            if ours {
                feed(Input::Cancel);
            }
        }
    }
    Ok(())
}

/// Ends a follow-up nobody is holding a key for: sent once the person stops talking, closed when
/// they said nothing.
fn end_a_follow_up() {
    let over = {
        let mut v = voice();
        if v.utterance.is_none() {
            return;
        }
        let (spoke, silence) = (v.heard_speech, v.silence_ms);
        let over = v.dictation.as_ref().and_then(|d| d.over(spoke, silence, now()));
        match over {
            Some(dictate::Over::Send) => {
                if let Some(d) = v.dictation.as_mut() {
                    d.sent = true;
                }
                None
            }
            Some(dictate::Over::Quiet) => v.dictation.take(),
            None => return,
        }
    };
    match over {
        None => feed(Input::DictateDone),
        Some(d) => {
            tell(&d, d.kept());
            feed(Input::Cancel);
        }
    }
}

/// Hands the recognised words to the window that asked. False when this was a command.
fn finish_dictation(r: Result<String, String>) -> bool {
    let (d, spoke) = {
        let mut v = voice();
        let Some(d) = v.dictation.take() else { return false };
        (d, v.heard_speech)
    };
    tell(&d, d.ended(r.map(|text| grammar::for_a_window(&text, spoke))));
    feed(Input::Dictated);
    true
}

/// The microphone failed during a sentence for a window: that window says so, not the HUD.
fn fail_dictation(line: &str) -> bool {
    let Some(d) = voice().dictation.take() else { return false };
    tell(&d, d.ended(Err(line.to_string())));
    feed(Input::Cancel);
    true
}

/// The microphone never stays open for a window that has gone.
fn end_dictation_of_a_closed_window() {
    use crate::app::fastwin::FastWin as _;
    let Some((app, window)) = ({
        let v = voice();
        v.app.clone().zip(v.dictation.as_ref().map(|d| d.window.clone()))
    }) else {
        return;
    };
    let on_screen = app.get_webview_window(&window).is_some_and(|w| w.fast_is_visible().unwrap_or(true));
    if !on_screen {
        // Hidden, for a game say, it is still there to take back what it had.
        let left = voice().dictation.take();
        if let Some(d) = left {
            tell(&d, d.kept());
        }
        feed(Input::Cancel);
    }
}

/// The voice key talks to Lens Buddy while its window is in front, and to Lens everywhere else.
/// Where a press goes is settled as it starts, so its release goes to the same place.
fn key_for_window(o: hold::HoldOut) -> bool {
    static TO_WINDOW: Mutex<Option<&str>> = Mutex::new(None);
    let Some(app) = app() else { return false };
    let mut to = TO_WINDOW.lock().unwrap_or_else(|e| e.into_inner());
    if o == hold::HoldOut::Start {
        let front = |l: &&str| app.get_webview_window(l).is_some_and(|w| crate::app::watcher::is_foreground(&w));
        *to = crate::buddy::available().then(|| crate::buddy::WINDOWS.into_iter().find(front)).flatten();
    }
    let Some(label) = *to else { return false };
    let _ = app.emit_to(label, dictate::EV_KEY, dictate::key_word(o));
    true
}

pub fn undo_last() -> Result<String, String> {
    run_undo()
}

pub fn test_mic(on: bool) {
    {
        let mut v = voice();
        v.test_mic_until = if on { now() + 8_000 } else { 0 };
        if on {
            v.mic_retry.try_now();
        }
    }
    sync_capture();
}

pub fn shutdown() {
    converse::stop();
    {
        let mut v = voice();
        if let Some(stop) = v.capture_stop.take() {
            stop.store(true, Ordering::Relaxed);
        }
    }
    keyhold::stop();
    if let Ok(mut e) = ENGINE.get_or_init(|| Mutex::new(None)).try_lock() {
        *e = None;
    }
}

/// Pauses hands-free listening (the wake phrase and a talk) while the PC is locked, a call or a game
/// is on, or an app is full screen, as Settings has it. `starting`: a talk is about to start.
fn refresh_pause(env: &safety::Env, starting: bool) {
    // One at a time: the state machine always ends on the reason that was read last.
    static ONE: Mutex<()> = Mutex::new(());
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let changed = {
        let mut v = voice();
        if v.machine.phase == Phase::Off {
            return; // nothing listens, and nothing would take the pause back
        }
        let hands_free = v.cfg.wants_wake() || starting || v.machine.in_conversation();
        let reason = if hands_free { safety::wake_pause_reason(env, v.cfg.pause_in_meetings, v.cfg.pause_in_fullscreen) } else { safety::ptt_allowed(env).err() };
        (v.paused_reason != reason).then(|| {
            v.paused_reason = reason;
            reason.is_some()
        })
    };
    if let Some(paused) = changed {
        feed(if paused { Input::Pause } else { Input::Resume });
        emit_state();
    }
}

// ---------------------------------------------------------------------------------------------
// Background: timeouts, auto-pause, watchdog, live words
// ---------------------------------------------------------------------------------------------

fn tick_loop() {
    let mut last_env = 0u64;
    let mut locked_for = 0u32;
    let mut wait = 100;
    loop {
        std::thread::sleep(Duration::from_millis(wait));
        let t = now();
        let (enabled, testing) = {
            let v = voice();
            (v.cfg.enabled, v.test_mic_until != 0)
        };
        wait = tick_wait_ms(enabled, testing);
        if !enabled {
            // The microphone test in Settings works with voice off, and has to end on its own
            // then too: it used to keep the microphone open until Settings said stop.
            if testing {
                end_mic_test(t);
            }
            continue;
        }
        feed(Input::Tick);
        end_a_follow_up();

        // Auto-pause always-listening (locked, fullscreen, games, calls, mic busy).
        if t.saturating_sub(last_env) >= 1_000 {
            last_env = t;
            end_dictation_of_a_closed_window();
            let env = winops::env();
            locked_for = if env.locked { locked_for + 1 } else { 0 };
            // With the PC locked nobody sees the window that says the microphone is open.
            let talking = voice().machine.in_conversation();
            if app().is_some_and(|a| conversation::lost(&a)) || talking && safety::left_the_pc(&env, locked_for) {
                end_talk();
            }
            if conversation::in_the_way(&env) && app().is_some_and(|a| crate::app::notices::hide_voice(&a)) {
                help(false); // a game or a full-screen app came in front of the list
            }
            refresh_pause(&env, false);
        }

        // Watchdog: restart a microphone that stopped delivering audio.
        let stalled = {
            let v = voice();
            v.capture_stop.is_some() && t.saturating_sub(v.last_frame_ms) > 2_000
        };
        if stalled {
            let give_up = {
                let mut v = voice();
                if let Some(stop) = v.capture_stop.take() {
                    stop.store(true, Ordering::Relaxed);
                }
                v.mic_restarts += 1;
                v.mic_restarts > 3
            };
            if give_up {
                mic_failed("The microphone stopped responding.".into());
            } else {
                sync_capture();
            }
        }

        // Streaming partials (live words, wake detection, early fire).
        let partial = {
            let mut v = voice();
            let enough = v.utterance.as_ref().map(|u| u.len() >= 16_000 / 2).unwrap_or(false);
            if enough && !v.partial_busy && v.machine.phase == Phase::Listening && t.saturating_sub(v.last_partial_ms) >= 350 {
                v.last_partial_ms = t;
                v.partial_busy = true;
                v.utterance.clone().map(|u| {
                    let covered = u.len();
                    (u, covered, v.generation, v.dictation.is_some())
                })
            } else {
                None
            }
        };
        if let Some((samples, covered, generation, for_window)) = partial {
            crate::failsafe::thread::spawn(move || partial_transcript(samples, covered, generation, for_window));
        }

        // Re-sync the microphone (retries after an error back-off).
        if t % 1_000 < 100 {
            sync_capture();
        }

        // Settings mic test ends on its own.
        end_mic_test(t);
    }
}

/// How long the ticker sleeps (pure). Voice off and no microphone test: nothing to time, so it
/// looks once a second instead of ten times.
pub(crate) fn tick_wait_ms(enabled: bool, testing_mic: bool) -> u64 {
    if enabled || testing_mic {
        100
    } else {
        1_000
    }
}

/// Whether the Settings microphone test has run its time (pure). 0 means no test is running.
pub(crate) fn mic_test_over(until: u64, now: u64) -> bool {
    until != 0 && now > until
}

/// Closes the microphone once the Settings test has run its time.
fn end_mic_test(t: u64) {
    let over = {
        let mut v = voice();
        let over = mic_test_over(v.test_mic_until, t);
        if over {
            v.test_mic_until = 0;
        }
        over
    };
    if over {
        sync_capture();
    }
}

/// The command catalog for help and settings.
pub fn catalog_json() -> Value {
    Value::Array(
        catalog::commands()
            .map(|c| json!({ "id": c.id, "group": c.group, "title": c.title, "examples": c.examples, "risk": c.risk }))
            .collect(),
    )
}

#[cfg(test)]
mod bench {
    //! End-to-end latency on real hardware (Windows, whisper.cpp installed). Run with:
    //!   set LENS_WHISPER_SERVER=C:\\…\\whisper-server.exe
    //!   set LENS_WHISPER_MODEL=C:\\…\\ggml-base.en.bin
    //!   set LENS_VOICE_FIXTURES=C:\\…\\fixtures   (WAVs from scripts/voice/make-fixtures.ps1)
    //!   cargo test --lib voice::bench -- --ignored --nocapture
    //! Each fixture is named after its expected command id, e.g. "window_action--minimise-this.wav".
    use super::*;

    #[test]
    #[ignore]
    fn end_of_speech_to_action() {
        let (Ok(server), Ok(model), Ok(dir)) =
            (std::env::var("LENS_WHISPER_SERVER"), std::env::var("LENS_WHISPER_MODEL"), std::env::var("LENS_VOICE_FIXTURES"))
        else {
            eprintln!("set LENS_WHISPER_SERVER, LENS_WHISPER_MODEL and LENS_VOICE_FIXTURES");
            return;
        };
        let srv = whisper::Server::start(&server, &model, 4, "en").expect("whisper-server");
        let mut times = Vec::new();
        let mut wrong = Vec::new();
        let opts = grammar::Options { wake_phrases: vec!["hey lens".into(), "lens".into()], ..Default::default() };
        for entry in std::fs::read_dir(&dir).expect("fixtures dir").flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("wav") {
                continue;
            }
            let want = path.file_stem().and_then(|s| s.to_str()).unwrap_or("").split("--").next().unwrap_or("").to_string();
            let (_, samples) = audio::read_wav(&std::fs::read(&path).unwrap()).expect("16-bit mono WAV");
            let t0 = Instant::now();
            let text = srv.transcribe(&audio::wav(&samples, audio::SAMPLE_RATE), whisper::BIAS).unwrap_or_default();
            let i = grammar::interpret(&text, &opts);
            let ms = t0.elapsed().as_secs_f64() * 1000.0;
            times.push(ms);
            let got = i.command.as_ref().map(|c| c.id().to_string()).unwrap_or_default();
            if got != want {
                wrong.push(format!("{:?}: heard {:?} → {:?}", path.file_name().unwrap_or_default(), text, got));
            }
        }
        assert!(!times.is_empty(), "no fixtures found");
        times.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let p = |q: f64| times[((times.len() as f64 - 1.0) * q).round() as usize];
        eprintln!("fixtures: {}  p50: {:.0} ms  p95: {:.0} ms  max: {:.0} ms  misrecognised: {}", times.len(), p(0.5), p(0.95), p(1.0), wrong.len());
        for w in &wrong {
            eprintln!("  {}", w);
        }
        assert!(p(0.95) < 400.0, "p95 {:.0} ms is over the 400 ms budget", p(0.95));
    }

    /// Streaming: partials every 350 ms of audio; how long after the end of speech does a safe
    /// command fire from a partial (early fire), versus waiting for a final pass?
    #[test]
    #[ignore]
    fn partial_to_action() {
        let (Ok(server), Ok(model), Ok(dir)) =
            (std::env::var("LENS_WHISPER_SERVER"), std::env::var("LENS_WHISPER_MODEL"), std::env::var("LENS_VOICE_FIXTURES"))
        else {
            eprintln!("set LENS_WHISPER_SERVER, LENS_WHISPER_MODEL and LENS_VOICE_FIXTURES");
            return;
        };
        let srv = whisper::Server::start(&server, &model, 4, "en").expect("whisper-server");
        let opts = grammar::Options { wake_phrases: vec!["hey lens".into(), "lens".into()], ..Default::default() };
        let risk = |r: &crate::ai::intent::RawIntent| match tools::tool_for_intent(r).map(|(t, _)| tools::risk_of(t)) {
            Some(Risk::Low) => early::Risk3::Low,
            Some(Risk::Confirm) => early::Risk3::Confirm,
            _ => early::Risk3::Blocked,
        };
        let (mut early_ms, mut final_ms, mut fired, mut total) = (Vec::new(), Vec::new(), 0, 0);
        for entry in std::fs::read_dir(&dir).expect("fixtures dir").flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("wav") {
                continue;
            }
            let (_, mut samples) = audio::read_wav(&std::fs::read(&path).unwrap()).expect("16-bit mono WAV");
            samples.extend(std::iter::repeat(0).take(16_000 / 2)); // 500 ms of silence after speech
            // Where speech ends (energy VAD, as at runtime).
            let mut vad = audio::Vad::new(0.5);
            let mut last_loud = 0;
            for (i, f) in samples.chunks(audio::FRAME).enumerate() {
                let db = audio::dbfs(f);
                if vad.loud(db) {
                    last_loud = (i + 1) * audio::FRAME;
                }
                vad.push(db);
            }
            total += 1;
            let mut prev: Option<String> = None;
            let mut done = false;
            let mut end = 16_000 / 2;
            while end <= samples.len() && !done {
                let t0 = Instant::now();
                let text = srv.transcribe(&audio::wav(&samples[..end], audio::SAMPLE_RATE), whisper::BIAS).unwrap_or_default();
                let infer_ms = t0.elapsed().as_secs_f64() * 1000.0;
                let interp = grammar::interpret(&text, &opts);
                let key = interp.command.as_ref().and_then(early::intent_key);
                let silence_ms = (end.saturating_sub(last_loud) as u64 * 1000) / 16_000;
                let cand = early::Candidate { interp, key: key.clone(), covered: end };
                if early::can_fire(&cand, prev.as_deref(), last_loud, silence_ms, &risk) {
                    // Audio time from end of speech to this partial, plus recognising it.
                    early_ms.push(((end - last_loud) as f64 * 1000.0 / 16_000.0) + infer_ms);
                    fired += 1;
                    done = true;
                }
                prev = key;
                end += 16_000 * 35 / 100;
            }
            // The non-streaming path: wait for 700 ms of silence, then one final pass.
            let t0 = Instant::now();
            let _ = srv.transcribe(&audio::wav(&samples[..last_loud.min(samples.len())], audio::SAMPLE_RATE), whisper::BIAS);
            final_ms.push(700.0 + t0.elapsed().as_secs_f64() * 1000.0);
        }
        let pct = |v: &mut Vec<f64>, q: f64| {
            v.sort_by(|a, b| a.partial_cmp(b).unwrap());
            if v.is_empty() { f64::NAN } else { v[((v.len() as f64 - 1.0) * q).round() as usize] }
        };
        eprintln!(
            "early fire: {}/{} fixtures · p50 {:.0} ms · p95 {:.0} ms after end of speech  |  final-pass path: p50 {:.0} ms · p95 {:.0} ms",
            fired, total, pct(&mut early_ms, 0.5), pct(&mut early_ms, 0.95), pct(&mut final_ms, 0.5), pct(&mut final_ms, 0.95)
        );
        assert!(early_ms.is_empty() || pct(&mut early_ms, 0.95) < 700.0);
    }
}

#[cfg(test)]
mod upkeep_tests {
    use super::*;

    #[test]
    fn a_question_lens_answers_gives_its_answer() {
        let asks = |say: &str| grammar::interpret(say, &grammar::Options::default()).command.map(|c| answers(&c));
        for say in ["What did I miss?", "What's my day like?", "What's on tomorrow?", "What are you waiting for?", "Open Notepad and tell me what I missed", "Close Notepad and tell me what I missed"] {
            assert_eq!(asks(say), Some(true), "{say}");
        }
        // Closing an app needs a yes first. What runs after it ends the same way as what runs at once.
        let me = include_str!("mod.rs");
        let after_yes = &me[me.find("fn run_pending(").unwrap()..me.find("/// Runs `f` as the person's own voice").unwrap()];
        assert_eq!(after_yes.matches("tell_done(").count(), 2);
        assert!(!after_yes.contains("\"done\""), "each of them would leave the answer out again");
        for say in ["Mute Spotify.", "Stop waiting.", "Tell me when the download is done.", "What's twelve times seven?", "Set an alarm for seven."] {
            assert_eq!(asks(say), Some(false), "{say}");
        }
    }

    #[test]
    fn what_follows_hey_lens_on_its_own_needs_no_wake_phrase() {
        let with = |activation: &str, require_prefix: bool| VoiceConfig { enabled: true, activation: activation.into(), require_prefix, ..Default::default() };
        assert!(needs_phrase(&with("wake", false), false, false));
        assert!(!needs_phrase(&with("wake", false), false, true));
        assert!(!needs_phrase(&with("both", false), true, false), "the key is held: it is for Lens");
        assert!(needs_phrase(&with("ptt", true), true, false));
        // Settled when the sentence begins. It was asked again once the words were recognised, and a
        // sentence that took longer to say than the six seconds Lens waits for it was dropped.
        let me = include_str!("mod.rs");
        let start = &me[me.find("Effect::StartCapture => {").unwrap()..me.find("Effect::StopAndRecognise => {").unwrap()];
        assert!(start.contains("v.after_wake = now() <= v.woke_until;"));
    }

    #[test]
    fn a_new_model_or_language_restarts_the_recogniser() {
        let old = VoiceConfig::default();
        assert!(!engine_settings_changed(&old, &old.clone()));
        // Settings that the recogniser never sees leave it loaded.
        assert!(!engine_settings_changed(&old, &VoiceConfig { enabled: true, sounds: false, sensitivity: 0.9, ..old.clone() }));
        assert!(engine_settings_changed(&old, &VoiceConfig { whisper_model_path: "C:\\m\\ggml-small.bin".into(), ..old.clone() }));
        assert!(engine_settings_changed(&old, &VoiceConfig { whisper_server_path: "C:\\w\\whisper-server.exe".into(), ..old.clone() }));
        assert!(engine_settings_changed(&old, &VoiceConfig { language: "de".into(), ..old.clone() }));
        assert!(engine_settings_changed(&old, &VoiceConfig { threads: 8, ..old.clone() }));
    }

    #[test]
    fn the_microphone_test_ends_with_voice_off_too() {
        // Voice off and nothing to time: once a second. A running test is timed ten times a
        // second whether voice is on or not, so it always closes the microphone.
        assert_eq!(tick_wait_ms(false, false), 1_000);
        assert_eq!(tick_wait_ms(false, true), 100);
        assert_eq!(tick_wait_ms(true, false), 100);
        assert!(!mic_test_over(0, 99_999), "no test running");
        assert!(!mic_test_over(8_000, 7_999));
        assert!(mic_test_over(8_000, 8_001));
    }

    #[test]
    fn a_chain_that_fails_part_way_can_still_be_undone() {
        let calls: Vec<(&'static str, Value)> = vec![("set_volume", json!({ "level": 30 })), ("set_dnd", json!({ "enabled": true })), ("set_mute", json!({ "muted": true }))];
        let mut ran = Vec::new();
        let (steps, outcome) = chain_steps(&calls, |tool, _| {
            ran.push(tool);
            if tool == "set_dnd" {
                return Err("Windows refused that.".to_string());
            }
            Ok((format!("{tool} done."), Some(format!("undo {tool}"))))
        });
        assert_eq!(outcome, Err("Windows refused that.".to_string()));
        assert_eq!(ran, vec!["set_volume", "set_dnd"], "stops at the first failure");
        assert_eq!(steps, vec!["undo set_volume".to_string()], "the volume change is still on the undo list");
        // All fine: every message, every undo step, in order.
        let (steps, outcome) = chain_steps(&calls, |tool, _| Ok((format!("{tool} done."), Some(format!("undo {tool}")))));
        assert_eq!(outcome.map(|m| m.len()), Ok(3));
        assert_eq!(steps.len(), 3);
    }
}

#[cfg(test)]
mod gate_tests {
    //! Voice goes through the shared safety gate (gaps-0.6 G1).
    use super::*;
    use crate::agentsafe::gate::{decide_with, GateDecision, GateInput};
    use crate::agentsafe::profile::Grants;
    use crate::agentsafe::state::Settings;
    use crate::agentsafe::{Reason, Severity, Verdict};

    fn ask() -> GateDecision {
        GateDecision { verdict: Verdict::Ask(vec![Reason::new("x.ask", Severity::Medium, "Waits for you")]), hold_to_confirm: false }
    }
    fn block() -> GateDecision {
        GateDecision { verdict: Verdict::Block(vec![Reason::new("x.block", Severity::Critical, "Never")]), hold_to_confirm: false }
    }

    #[test]
    fn the_strictest_answer_wins() {
        assert_eq!(worst_of([]).kind(), "allow");
        assert_eq!(worst_of([GateDecision::allow(), ask()]).kind(), "ask");
        assert_eq!(worst_of([ask(), block(), GateDecision::allow()]).kind(), "block");
    }

    #[test]
    fn confirm_line_carries_the_gate_reasons() {
        assert_eq!(confirm_line("Close Notepad", &GateDecision::allow()), "Close Notepad? Say yes or no.");
        assert_eq!(confirm_line("Close Notepad", &ask()), "Close Notepad? Waits for you. Say yes or no.");
    }

    fn voice_says(action: &str, untrusted: bool) -> GateDecision {
        let i = GateInput { client: "voice", action, granted: true, untrusted, ..Default::default() };
        decide_with(&Settings::default(), &Grants::default(), &i, 1_000)
    }

    #[test]
    fn what_the_person_says_runs_and_risky_steps_still_wait() {
        assert_eq!(voice_says("window", false).kind(), "allow");
        assert_eq!(voice_says("settings_write", false).kind(), "allow");
        assert_eq!(voice_says("close_app", false).kind(), "ask", "closing an app waits for a yes");
        assert_eq!(voice_says("login", false).kind(), "block", "voice never signs in");
        assert_eq!(voice_says("pay", false).kind(), "block");
    }
}
