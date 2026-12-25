//! Lens's own voice (docs/plans/spoken-answers.md). A line is made into sound with Windows' newer
//! voices and played by Lens itself: it starts at once, Lens knows which word it is on and how loud
//! it is, and a stop is heard right away. A voice only Windows' older speech has goes the older way
//! (`converse.rs`).
//!
//! What is worked out here (where a line is cut, which word is on, how loud it is, which voice reads
//! which language) needs no Windows and is tested without it.

use super::converse::Progress;
use serde::Serialize;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::time::Duration;

/// How a line is said.
#[derive(Debug, Clone, PartialEq)]
pub struct Manner {
    /// A Windows voice by its name; empty is Windows' own choice.
    pub voice: String,
    /// 1 is the voice's own speed.
    pub speed: f64,
    /// 1 is the voice's own pitch.
    pub pitch: f64,
}

impl Manner {
    /// Slower or faster than this nobody follows.
    pub const SPEED: (f64, f64) = (0.5, 3.0);
    /// Further off than this it stops sounding like a voice.
    pub const PITCH: (f64, f64) = (0.4, 1.8);

    pub fn new(voice: &str, speed: f64, pitch: f64) -> Self {
        let within = |v: f64, (low, high): (f64, f64)| if v.is_finite() && v > 0.0 { v.clamp(low, high) } else { 1.0 };
        Manner { voice: voice.trim().chars().take(80).collect(), speed: within(speed, Self::SPEED), pitch: within(pitch, Self::PITCH) }
    }

    /// The older voices count speed from -10 (a third) to 10 (three times).
    pub fn older_rate(&self) -> i32 {
        (10.0 * self.speed.ln() / 3f64.ln()).round().clamp(-10.0, 10.0) as i32
    }
}

/// Why Lens can't say a line itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Trouble {
    /// There is nothing to hear it on. No other way would do better.
    NoSound(String),
    /// None of the newer voices will do. The older way may.
    NoVoice(String),
}

pub const NOTHING_TO_PLAY_ON: &str = "This PC has nothing to play sound on.";

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

/// Part of a line, made into sound in one go.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Piece {
    /// Where it begins in the line, in UTF-16 units.
    pub at: usize,
    pub text: String,
}

/// The first piece is one sentence, so it is heard soon. The later ones are made while the one
/// before them plays, and sound better with more than one sentence to go by.
const LATER: usize = 120;
/// A sentence that goes on for longer is cut at a comma or a space.
const LONGEST: usize = 400;

/// A full stop after one of these ends no sentence.
const SHORTENED: [&str; 14] = ["mr", "mrs", "ms", "dr", "prof", "st", "vs", "e.g", "i.e", "approx", "jr", "sr", "fig", "z.b"];
const CLOSING: [char; 7] = ['"', '\'', '”', '’', ')', ']', '»'];

/// Whether the full stop after `before` ends a sentence, with `next` coming after it.
fn full_stop(before: &str, next: Option<char>) -> bool {
    let word = before.rsplit(|c: char| c.is_whitespace() || c == '(').next().unwrap_or("").to_lowercase();
    let initial = word.chars().count() == 1 && word.chars().all(char::is_alphabetic) && word != "i";
    let numbered = word == "no" && next.is_some_and(|c| c.is_ascii_digit());
    !(initial || numbered || SHORTENED.contains(&word.as_str()) || next.is_some_and(char::is_lowercase))
}

/// The sentences of a line, each with where it begins (bytes). A line break ends one too.
fn sentences(line: &str) -> Vec<(usize, &str)> {
    let mut out = Vec::new();
    let mut from = 0;
    let mut marks = line.char_indices().peekable();
    while let Some((i, c)) = marks.next() {
        let after = &line[i + c.len_utf8()..];
        let closed = after.trim_start_matches(CLOSING);
        let ends = match c {
            '\n' | '。' | '！' | '？' => true,
            '.' | '!' | '?' | '…' => {
                (closed.is_empty() || closed.starts_with(char::is_whitespace)) && (c != '.' || full_stop(&line[from..i], closed.trim_start().chars().next()))
            }
            _ => false,
        };
        if !ends {
            continue;
        }
        let end = line.len() - if c == '\n' { after.len() } else { closed.len() };
        while marks.peek().is_some_and(|(at, _)| *at < end) {
            marks.next();
        }
        out.push((from, &line[from..end]));
        from = end;
    }
    out.push((from, &line[from..]));
    out
}

/// Where to cut `text`, which is too long to be made in one go: after a comma, or at a space.
fn cut(text: &str) -> usize {
    let most = text.char_indices().nth(LONGEST).map_or(text.len(), |(i, _)| i);
    let part = &text[..most];
    let comma = part.rfind([',', ';', ':', '、', '，']).map(|i| i + part[i..].chars().next().map_or(1, char::len_utf8));
    let space = part.rfind(char::is_whitespace);
    match (comma, space) {
        (Some(c), _) if c * 3 > most => c,
        (_, Some(s)) if s > 0 => s,
        _ => most,
    }
}

/// Cuts a line into the pieces it is made in.
pub fn pieces(line: &str) -> Vec<Piece> {
    let mut parts: Vec<(usize, usize)> = Vec::new();
    for (from, text) in sentences(line) {
        if text.trim().is_empty() {
            continue;
        }
        let end = from + text.len();
        // Joined to the one before it while that one is short; the first stands alone.
        let first = parts.len() < 2;
        match parts.last_mut() {
            Some(last) if !first && line[last.0..last.1].chars().count() < LATER && line[last.0..end].chars().count() <= LONGEST => last.1 = end,
            _ => parts.push((from, end)),
        }
    }
    let mut out = Vec::new();
    for (mut from, end) in parts {
        while from < end {
            let rest = &line[from..end];
            let to = from + if rest.chars().count() > LONGEST { cut(rest) } else { rest.len() };
            let whole = &line[from..to];
            let text = whole.trim();
            if !text.is_empty() {
                let begins = from + (whole.len() - whole.trim_start().len());
                out.push(Piece { at: line[..begins].encode_utf16().count(), text: text.to_string() });
            }
            from = to;
        }
    }
    out
}

// ---------------------------------------------------------------------------------------------
// Sound
// ---------------------------------------------------------------------------------------------

/// A piece as sound.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Made {
    pub rate: u32,
    pub channels: u16,
    /// 16-bit samples, one after the other for each channel.
    pub sound: Vec<i16>,
    /// The frame each word begins at, and where that word is in the line (UTF-16 units).
    pub words: Vec<(u64, usize)>,
}

impl Made {
    fn frames(&self) -> u64 {
        (self.sound.len() / self.channels.max(1) as usize) as u64
    }
    fn frames_in(&self, ms: u32) -> u64 {
        self.rate as u64 * ms as u64 / 1000
    }
}

/// The 16-bit sound in a WAV file: its rate, its channels and its samples.
pub fn read_wav(file: &[u8]) -> Option<(u32, u16, Vec<i16>)> {
    let word = |at: usize| file.get(at..at + 2).map(|b| u16::from_le_bytes([b[0], b[1]]));
    let long = |at: usize| file.get(at..at + 4).map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]));
    if file.get(0..4)? != b"RIFF" || file.get(8..12)? != b"WAVE" {
        return None;
    }
    let mut at = 12;
    let mut shape = None;
    while let Some(size) = long(at + 4) {
        let body = at + 8;
        match file.get(at..at + 4)? {
            b"fmt " => {
                let (channels, rate, bits) = (word(body + 2)?, long(body + 4)?, word(body + 14)?);
                if bits != 16 || !(1..=2).contains(&channels) || !(4_000..=192_000).contains(&rate) {
                    return None;
                }
                shape = Some((rate, channels));
            }
            b"data" => {
                let (rate, channels) = shape?;
                // Sound written as it was made can say it is longer than it is.
                let end = body.saturating_add(size as usize).min(file.len());
                let sound = file.get(body..end)?.chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])).collect();
                return Some((rate, channels, sound));
            }
            _ => {}
        }
        at = body.saturating_add(size as usize).saturating_add(size as usize % 2);
    }
    None
}

/// Quieter than this is silence.
const SILENT: u16 = 60;
/// What is kept before the first sound of a piece and after its last one: words fade in and out.
const FADE_MS: u32 = 40;
/// Between two pieces.
const PAUSE_MS: u32 = 180;
/// After the last word. What is played last must not be cut off with the end of the line.
const END_MS: u32 = 120;

/// Takes the silence off both ends of a piece and puts `pause_ms` after it.
fn trim(made: &mut Made, pause_ms: u32) {
    let channels = made.channels.max(1) as usize;
    let fade = made.frames_in(FADE_MS) as usize;
    let loud = |f: &[i16]| f.iter().any(|s| s.unsigned_abs() > SILENT);
    let frames = made.sound.chunks_exact(channels);
    let total = frames.len();
    let (Some(first), Some(last)) = (frames.clone().position(loud), frames.rev().position(loud)) else {
        made.sound.clear();
        made.words.clear();
        return;
    };
    let from = first.saturating_sub(fade);
    let to = (total - last + fade).min(total);
    made.sound.truncate(to * channels);
    made.sound.drain(..from * channels);
    for w in &mut made.words {
        w.0 = w.0.saturating_sub(from as u64);
    }
    let pause = made.frames_in(pause_ms) as usize * channels;
    made.sound.resize(made.sound.len() + pause, 0);
}

/// The loudness is told this often.
pub const STEP_MS: u32 = 40;
/// This much quieter than the loudest moment, a mouth is shut.
const RANGE_DB: f64 = 30.0;
const NOTHING_DB: f64 = -60.0;

/// How loud each `STEP_MS` of it is, 0 to 100, with its own loudest moment as 100: a soft voice
/// moves a mouth as far as a loud one.
pub fn levels(sound: &[i16], rate: u32, channels: u16) -> Vec<u8> {
    let step = (rate as usize * STEP_MS as usize / 1000).max(1) * channels.max(1) as usize;
    let db: Vec<f64> = sound
        .chunks(step)
        .map(|part| {
            let power = part.iter().map(|&s| (s as f64 / 32768.0).powi(2)).sum::<f64>() / part.len() as f64;
            10.0 * power.max(1e-12).log10()
        })
        .collect();
    let top = db.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    if top < NOTHING_DB {
        return vec![0; db.len()];
    }
    db.iter().map(|d| (((d - top + RANGE_DB) / RANGE_DB).clamp(0.0, 1.0) * 100.0).round() as u8).collect()
}

/// Where each word of a piece begins when the voice doesn't say: by how long the words are.
fn guess_words(piece: &Piece, frames: u64) -> Vec<(u64, usize)> {
    let mut words = Vec::new();
    let (mut at, mut inside, mut sum) = (piece.at, false, 0u64);
    for c in piece.text.chars() {
        if c.is_whitespace() {
            inside = false;
        } else {
            if !inside {
                words.push((sum, at));
                sum += 2;
            }
            inside = true;
            sum += match c {
                ',' | ';' | ':' => 4,
                '.' | '!' | '?' => 6,
                _ => 1,
            };
        }
        at += c.len_utf16();
    }
    words.into_iter().map(|(share, at)| (frames * share / sum.max(1), at)).collect()
}

/// A piece ready to play: `told` is where the voice says its words begin, if it said so.
fn finish(piece: &Piece, (rate, channels, sound): (u32, u16, Vec<i16>), told: Vec<(u64, usize)>, last: bool) -> Made {
    let mut made = Made { rate, channels, sound, words: Vec::new() };
    let length = piece.text.encode_utf16().count();
    let fits = !told.is_empty() && told.iter().all(|w| w.0 <= made.frames() && w.1 < length) && told.windows(2).all(|w| w[0].0 <= w[1].0);
    if fits {
        made.words = told.into_iter().map(|(frame, at)| (frame, piece.at + at)).collect();
    }
    trim(&mut made, 0);
    if !fits {
        made.words = guess_words(piece, made.frames());
    }
    let pause = made.frames_in(if last { END_MS } else { PAUSE_MS }) as usize * made.channels.max(1) as usize;
    made.sound.resize(made.sound.len() + pause, 0);
    made
}

// ---------------------------------------------------------------------------------------------
// Which voice
// ---------------------------------------------------------------------------------------------

/// A voice this PC has.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Voice {
    pub name: String,
    /// "en-US"
    pub language: String,
}

/// A voice has one name in the newer speech and the same with "Desktop" after it in the older one.
fn same_voice(a: &str, b: &str) -> bool {
    let short = |name: &str| {
        let name = name.trim().to_lowercase();
        name.strip_suffix(" desktop").map(str::to_string).unwrap_or(name)
    };
    short(a) == short(b)
}

fn speaks(voice: &Voice, language: &str) -> bool {
    voice.language.split('-').next().is_some_and(|l| l.eq_ignore_ascii_case(language))
}

/// Which of `voices` says a line, or None when the wanted one is not among them. `usual` is
/// Windows' own choice, `language` what the line is clearly in. A voice the person picked still
/// reads English: that is what Lens itself speaks.
pub fn pick(voices: &[Voice], wanted: &str, usual: Option<&str>, language: Option<&str>) -> Option<usize> {
    let named = |name: &str| voices.iter().position(|v| same_voice(&v.name, name));
    let picked = !wanted.trim().is_empty();
    let base = if picked { named(wanted)? } else { usual.and_then(named).unwrap_or(0) };
    voices.get(base)?;
    let Some(language) = language else { return Some(base) };
    if speaks(&voices[base], language) || (picked && language == "en") {
        return Some(base);
    }
    voices.iter().position(|v| speaks(v, language)).or(Some(base))
}

/// Everyday words that tell a language, for the ones written in the same letters.
const COMMON: [(&str, &str); 12] = [
    ("en", "the and is of to you that it for with are this have your not was on in be what from at"),
    ("de", "der die das und ist nicht ein eine ich sie mit auf für von den dem zu es auch wird im sind"),
    ("fr", "le la les et est une des que pas pour dans vous je il elle sur avec ce du qui sont en"),
    ("es", "el los las que es una por para con está su del se lo como más pero y la en son"),
    ("it", "il che è di non una per sono con gli della le si anche questo come più la nel"),
    ("pt", "o que não uma para com os é do da em por mais você seu dos um são na"),
    ("nl", "de het een en van ik is niet dat op te zijn voor met je maar ook aan"),
    ("sv", "och att det är en som på för inte med jag den har av till ett"),
    ("da", "og at det er en som på for ikke med jeg den har af til et"),
    ("nb", "og å det er en som på for ikke med jeg den har av til et"),
    ("pl", "nie się jest na do że to w z jak co dla i są od"),
    ("tr", "bir ve bu için ile çok değil ne var daha olarak gibi"),
];

/// The language a line is clearly in ("de"), or None. Told by its letters, or by a few everyday
/// words where several languages share theirs.
pub fn language_of(line: &str) -> Option<&'static str> {
    let (mut letters, mut kana, mut han, mut hangul, mut cyrillic, mut greek, mut hebrew, mut arabic, mut thai, mut hindi) = (0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    let mut ukrainian = false;
    for c in line.chars().filter(|c| c.is_alphabetic()) {
        letters += 1;
        match c as u32 {
            0x3040..=0x30FF => kana += 1,
            0x3400..=0x9FFF => han += 1,
            0x1100..=0x11FF | 0xAC00..=0xD7AF => hangul += 1,
            0x0400..=0x04FF => {
                cyrillic += 1;
                ukrainian |= "іїєґІЇЄҐ".contains(c);
            }
            0x0370..=0x03FF => greek += 1,
            0x0590..=0x05FF => hebrew += 1,
            0x0600..=0x06FF => arabic += 1,
            0x0E00..=0x0E7F => thai += 1,
            0x0900..=0x097F => hindi += 1,
            _ => {}
        }
    }
    let most = |n: i32| n * 2 > letters;
    if letters == 0 {
        return None;
    }
    if kana > 0 && most(kana + han) {
        return Some("ja");
    }
    let by_letters = [(han, "zh"), (hangul, "ko"), (cyrillic, if ukrainian { "uk" } else { "ru" }), (greek, "el"), (hebrew, "he"), (arabic, "ar"), (thai, "th"), (hindi, "hi")];
    if let Some((_, l)) = by_letters.into_iter().find(|(n, _)| most(*n)) {
        return Some(l);
    }
    let words: Vec<String> = line.split(|c: char| !c.is_alphabetic()).filter(|w| !w.is_empty()).map(str::to_lowercase).collect();
    let mut best = (0, "", 0); // how many, which, and the next one's
    for (language, common) in COMMON {
        let hits = words.iter().filter(|w| common.split(' ').any(|c| c == w.as_str())).count();
        if hits > best.0 {
            best = (hits, language, best.0);
        } else {
            best.2 = best.2.max(hits);
        }
    }
    (best.0 >= 2 && best.0 > best.2).then_some(best.1)
}

// ---------------------------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------------------------

/// Where sound goes: this PC's speakers, or a stand-in in the tests.
pub trait Speaker {
    /// Takes sound to play after what it already has.
    fn queue(&mut self, sound: Vec<i16>) -> Result<(), String>;
    /// How many frames have been heard, and whether it has played all it was given.
    fn heard(&mut self) -> (u64, bool);
    /// Silence, now.
    fn hush(&mut self);
}

/// The next piece is taken once less than this is left to play, so a long line doesn't fill memory.
const AHEAD_S: u64 = 8;
/// How often Lens looks where the sound is: a stop is heard this soon.
const LOOK: Duration = Duration::from_millis(15);
/// With nothing moving for this many looks (2 s), the speakers are gone.
const STUCK: u32 = 130;
/// A piece that isn't there this many looks (15 s) after the one before it ended never comes.
const LATE: u32 = 1000;

/// What to tell once a frame is heard.
enum Told {
    Word(usize),
    Sound(Vec<u8>),
}

/// A line on its way to the speakers.
struct Line<'a> {
    speaker: &'a mut dyn Speaker,
    /// The frames given to the speakers so far.
    given: u64,
    due: VecDeque<(u64, Told)>,
}

impl Line<'_> {
    fn give(&mut self, piece: Made) -> Result<(), String> {
        let from = self.given;
        self.due.push_back((from, Told::Sound(levels(&piece.sound, piece.rate, piece.channels))));
        self.due.extend(piece.words.iter().map(|&(frame, place)| (from + frame, Told::Word(place))));
        self.given += piece.frames();
        self.speaker.queue(piece.sound)
    }

    /// Tells what has been heard by now. Of several words, only the one it is on.
    fn tell(&mut self, at: u64, tell: &dyn Fn(Progress)) {
        let mut on = None;
        while self.due.front().is_some_and(|d| d.0 <= at) {
            match self.due.pop_front() {
                Some((_, Told::Word(place))) => on = Some(place),
                Some((_, Told::Sound(levels))) => tell(Progress::Sound(levels)),
                None => break,
            }
        }
        if let Some(place) = on {
            tell(Progress::Word(place));
        }
    }
}

/// Plays `first` and then what `rest` brings, and tells where it is as it is heard. `look` waits
/// until it is time to look again. Ok(false) when it was hushed.
pub fn play(
    speaker: &mut dyn Speaker,
    first: Made,
    rest: &mpsc::Receiver<Made>,
    hush: &AtomicBool,
    tell: &dyn Fn(Progress),
    look: &dyn Fn(),
) -> Result<bool, String> {
    let ahead = first.rate as u64 * AHEAD_S;
    let mut line = Line { speaker, given: 0, due: VecDeque::new() };
    line.give(first)?;
    tell(Progress::Started);
    let (mut more, mut was, mut still) = (true, 0u64, 0u32);
    loop {
        if hush.load(Ordering::Relaxed) {
            line.speaker.hush();
            return Ok(false);
        }
        let (at, through) = line.speaker.heard();
        line.tell(at, tell);
        if more && line.given.saturating_sub(at) < ahead {
            match rest.try_recv() {
                Ok(piece) => {
                    line.give(piece)?;
                    still = 0;
                    continue;
                }
                Err(mpsc::TryRecvError::Disconnected) => more = false,
                Err(mpsc::TryRecvError::Empty) => {}
            }
        }
        if through && !more {
            return Ok(true);
        }
        still = if at == was { still + 1 } else { 0 };
        was = at;
        if still > if through { LATE } else { STUCK } {
            line.speaker.hush();
            return Err("The sound stopped before the end.".into());
        }
        look();
    }
}

/// A line as sound, for a clip: nothing is played.
#[derive(Debug, Clone, Serialize)]
pub struct SpokenSound {
    pub voice: String,
    pub rate: u32,
    /// One channel of 16-bit samples, low byte first, as base64.
    pub sound: String,
    /// Which word begins when: (milliseconds, index of the word).
    pub words: Vec<(u32, usize)>,
    /// How loud each `step` milliseconds are, 0 to 100.
    pub step: u32,
    pub levels: Vec<u8>,
}

/// One channel out of however many.
fn one_channel(sound: &[i16], channels: u16) -> Vec<i16> {
    let n = channels.max(1) as usize;
    sound.chunks_exact(n).map(|f| (f.iter().map(|&s| s as i32).sum::<i32>() / n as i32) as i16).collect()
}

/// The pieces of a line put together.
fn joined(line: &str, voice: String, made: Vec<Made>) -> Option<SpokenSound> {
    use base64::Engine;
    let rate = made.first()?.rate;
    let (mut sound, mut words) = (Vec::new(), Vec::new());
    for piece in made.iter().filter(|m| m.rate == rate) {
        let from = sound.len() as u64;
        words.extend(piece.words.iter().map(|&(frame, place)| (((from + frame) * 1000 / rate.max(1) as u64) as u32, super::converse::word_index(line, place))));
        sound.extend(one_channel(&piece.sound, piece.channels));
    }
    words.dedup_by_key(|w: &mut (u32, usize)| w.1);
    let levels = levels(&sound, rate, 1);
    let bytes: Vec<u8> = sound.iter().flat_map(|s| s.to_le_bytes()).collect();
    Some(SpokenSound { voice, rate, sound: base64::engine::general_purpose::STANDARD.encode(bytes), words, step: STEP_MS, levels })
}

// ---------------------------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------------------------

#[cfg(windows)]
mod newer {
    use super::*;
    use windows::core::{Interface, HSTRING};
    use windows::Foundation::TimeSpan;
    use windows::Media::Core::SpeechCue;
    use windows::Media::SpeechSynthesis::{SpeechAppendedSilence, SpeechSynthesizer, VoiceInformation};
    use windows::Storage::Streams::DataReader;

    fn why(e: windows::core::Error) -> String {
        format!("Windows' voices didn't answer: {}", e.message())
    }

    fn all() -> Result<Vec<(Voice, VoiceInformation)>, String> {
        let list = SpeechSynthesizer::AllVoices().map_err(why)?;
        Ok(list
            .into_iter()
            .filter_map(|v| Some((Voice { name: v.DisplayName().ok()?.to_string(), language: v.Language().ok()?.to_string() }, v)))
            .collect())
    }

    pub fn voices() -> Vec<Voice> {
        all().map(|l| l.into_iter().map(|(v, _)| v).collect()).unwrap_or_default()
    }

    /// Makes the pieces of one line, all in the same voice.
    pub struct Maker {
        voice: SpeechSynthesizer,
        pub name: String,
    }

    impl Maker {
        pub fn new(line: &str, how: &Manner) -> Result<Maker, Trouble> {
            let none = Trouble::NoVoice;
            let list = all().map_err(none)?;
            let names: Vec<Voice> = list.iter().map(|(v, _)| v.clone()).collect();
            let usual = SpeechSynthesizer::DefaultVoice().and_then(|v| v.DisplayName()).map(|n| n.to_string()).ok();
            let at = pick(&names, &how.voice, usual.as_deref(), language_of(line)).ok_or_else(|| none("The newer voices don't have this one.".into()))?;
            let voice = SpeechSynthesizer::new().map_err(why).map_err(none)?;
            voice.SetVoice(&list[at].1).map_err(why).map_err(none)?;
            let how_to = voice.Options().map_err(why).map_err(none)?;
            // Windows before the spring of 2018 lacks some of these. Its voices still speak.
            let _ = how_to.SetIncludeWordBoundaryMetadata(true);
            let _ = how_to.SetAppendedSilence(SpeechAppendedSilence::Min);
            if how.speed != 1.0 {
                let _ = how_to.SetSpeakingRate(how.speed);
            }
            if how.pitch != 1.0 {
                let _ = how_to.SetAudioPitch(how.pitch);
            }
            Ok(Maker { voice, name: names[at].name.clone() })
        }

        pub fn make(&self, piece: &Piece, last: bool) -> Result<Made, String> {
            let stream = self.voice.SynthesizeTextToStreamAsync(&HSTRING::from(&piece.text)).map_err(why)?.get().map_err(why)?;
            let size = u32::try_from(stream.Size().map_err(why)?).map_err(|_| "That is too long to say.".to_string())?;
            let reader = DataReader::CreateDataReader(&stream.GetInputStreamAt(0).map_err(why)?).map_err(why)?;
            let got = reader.LoadAsync(size).map_err(why)?.get().map_err(why)?;
            let mut file = vec![0u8; got as usize];
            reader.ReadBytes(&mut file).map_err(why)?;
            let sound = read_wav(&file).ok_or("Windows made a sound Lens can't play.")?;
            let mut told = Vec::new();
            for track in stream.TimedMetadataTracks().map_err(why)? {
                if track.Id().map(|id| id != "SpeechWord").unwrap_or(true) {
                    continue;
                }
                for cue in track.Cues().map_err(why)? {
                    let Ok(cue) = cue.cast::<SpeechCue>() else { continue };
                    let (Ok(TimeSpan { Duration: begins }), Ok(place)) = (cue.StartTime(), cue.StartPositionInInput().and_then(|p| p.Value())) else { continue };
                    if begins >= 0 && place >= 0 {
                        told.push((begins as u64 * sound.0 as u64 / 10_000_000, place as usize));
                    }
                }
            }
            Ok(finish(piece, sound, told, last))
        }
    }
}

#[cfg(windows)]
mod speakers {
    use super::Speaker;
    use windows::Win32::Media::Audio::{
        waveOutClose, waveOutGetNumDevs, waveOutGetPosition, waveOutOpen, waveOutPrepareHeader, waveOutReset, waveOutUnprepareHeader, waveOutWrite, CALLBACK_NULL,
        HWAVEOUT, WAVEFORMATEX, WAVEHDR, WAVE_FORMAT_PCM, WAVE_MAPPER, WHDR_DONE,
    };
    use windows::Win32::Media::{MMTIME, TIME_BYTES, TIME_SAMPLES};

    const HEADER: u32 = std::mem::size_of::<WAVEHDR>() as u32;

    pub fn any() -> bool {
        unsafe { waveOutGetNumDevs() > 0 }
    }

    /// Sound the speakers are reading. Windows writes into the header, so neither may move.
    #[repr(align(16))]
    struct Header(WAVEHDR);
    struct Given {
        header: Box<Header>,
        _sound: Vec<i16>,
    }

    impl Given {
        fn done(&self) -> bool {
            unsafe { std::ptr::read_volatile(std::ptr::addr_of!(self.header.0.dwFlags)) & WHDR_DONE != 0 }
        }
    }

    pub struct Speakers {
        out: HWAVEOUT,
        channels: u16,
        given: Vec<Given>,
    }

    impl Speakers {
        pub fn open(rate: u32, channels: u16) -> Result<Speakers, String> {
            let frame = channels * 2;
            let shape = WAVEFORMATEX {
                wFormatTag: WAVE_FORMAT_PCM as u16,
                nChannels: channels,
                nSamplesPerSec: rate,
                nAvgBytesPerSec: rate * frame as u32,
                nBlockAlign: frame,
                wBitsPerSample: 16,
                cbSize: 0,
            };
            let mut out = HWAVEOUT::default();
            let said = unsafe { waveOutOpen(Some(&mut out), WAVE_MAPPER, &shape, 0, 0, CALLBACK_NULL) };
            if said != 0 {
                return Err(format!("Windows wouldn't play the voice (sound error {said})."));
            }
            Ok(Speakers { out, channels, given: Vec::new() })
        }

        fn let_go(&mut self, all: bool) {
            let out = self.out;
            self.given.retain_mut(|g| {
                if !all && !g.done() {
                    return true;
                }
                unsafe { waveOutUnprepareHeader(out, &mut g.header.0, HEADER) };
                false
            });
        }
    }

    impl Speaker for Speakers {
        fn queue(&mut self, sound: Vec<i16>) -> Result<(), String> {
            self.let_go(false);
            if sound.is_empty() {
                return Ok(());
            }
            let header = WAVEHDR { lpData: windows::core::PSTR(sound.as_ptr() as *mut u8), dwBufferLength: (sound.len() * 2) as u32, ..Default::default() };
            let mut next = Given { header: Box::new(Header(header)), _sound: sound };
            let said = unsafe {
                match waveOutPrepareHeader(self.out, &mut next.header.0, HEADER) {
                    0 => waveOutWrite(self.out, &mut next.header.0, HEADER),
                    e => e,
                }
            };
            self.given.push(next);
            if said == 0 {
                Ok(())
            } else {
                Err(format!("Windows stopped playing the voice (sound error {said})."))
            }
        }

        fn heard(&mut self) -> (u64, bool) {
            let mut time = MMTIME { wType: TIME_SAMPLES, ..Default::default() };
            let said = unsafe { waveOutGetPosition(self.out, &mut time, std::mem::size_of::<MMTIME>() as u32) };
            let kind = time.wType;
            // Speakers that can't count frames count bytes instead, and say so.
            let at = match (said, kind) {
                (0, TIME_SAMPLES) => unsafe { time.u.sample as u64 },
                (0, TIME_BYTES) => unsafe { time.u.cb as u64 / (self.channels as u64 * 2) },
                _ => 0,
            };
            (at, self.given.iter().all(Given::done))
        }

        fn hush(&mut self) {
            unsafe { waveOutReset(self.out) };
        }
    }

    impl Drop for Speakers {
        fn drop(&mut self) {
            self.hush();
            self.let_go(true);
            unsafe { waveOutClose(self.out) };
        }
    }
}

/// Every voice to choose from: the newer ones, and with `older` those only the older speech has.
pub fn all_voices(older: bool) -> Vec<Voice> {
    let mut all = voices();
    if older {
        let extra = only_older(&all, super::winops::older_voices());
        all.extend(extra);
    }
    all
}

/// The older voices that aren't a newer one under its other name.
fn only_older(newer: &[Voice], older: Vec<Voice>) -> Vec<Voice> {
    older.into_iter().filter(|o| !newer.iter().any(|n| same_voice(&n.name, &o.name))).collect()
}

/// The newer voices this PC has.
fn voices() -> Vec<Voice> {
    #[cfg(windows)]
    {
        com();
        newer::voices()
    }
    #[cfg(not(windows))]
    Vec::new()
}

#[cfg(windows)]
fn com() {
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }
}

/// Whether there is anything to hear a voice on.
pub fn can_be_heard() -> bool {
    #[cfg(windows)]
    {
        speakers::any()
    }
    #[cfg(not(windows))]
    true
}

/// Makes a line into sound without playing it.
pub fn sound_of(line: &str, how: &Manner) -> Result<SpokenSound, String> {
    #[cfg(windows)]
    {
        com();
        let maker = newer::Maker::new(line, how).map_err(|t| match t {
            Trouble::NoSound(why) | Trouble::NoVoice(why) => why,
        })?;
        let parts = pieces(line);
        let made = parts.iter().enumerate().map(|(i, p)| maker.make(p, i + 1 == parts.len())).collect::<Result<Vec<_>, _>>()?;
        joined(line, maker.name.clone(), made).ok_or_else(|| "Nothing to say.".to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = (line, how, joined(line, String::new(), Vec::new()));
        Err("Lens's voices need Windows.".into())
    }
}

/// Says a line on a thread of its own and tells how far it is, until it ends or `hush` is set.
/// Comes back once it can be heard, or with what is in the way. `over` hears how it ended: true at
/// the end of the line, false when it was hushed or the sound broke off.
pub fn say(line: String, how: Manner, hush: Arc<AtomicBool>, tell: impl Fn(Progress) + Send + 'static, over: impl FnOnce(bool) + Send + 'static) -> Result<(), Trouble> {
    #[cfg(windows)]
    {
        let (ready, began) = mpsc::channel::<Result<(), Trouble>>();
        std::thread::Builder::new()
            .name("lens-voice".into())
            .spawn(move || {
                com();
                let begin = || -> Result<_, Trouble> {
                    let maker = newer::Maker::new(&line, &how)?;
                    let parts = pieces(&line);
                    let first = parts.first().ok_or_else(|| Trouble::NoVoice("Nothing to say.".into()))?;
                    let made = maker.make(first, parts.len() == 1).map_err(Trouble::NoVoice)?;
                    let speakers = speakers::Speakers::open(made.rate, made.channels).map_err(Trouble::NoSound)?;
                    Ok((maker, parts, made, speakers))
                };
                let (maker, parts, first, mut speakers) = match begin() {
                    Ok(all) => all,
                    Err(trouble) => {
                        let _ = ready.send(Err(trouble));
                        return;
                    }
                };
                // The rest is made while the first plays, one piece ahead of what is asked for.
                let (made, rest) = mpsc::sync_channel::<Made>(1);
                let maker = std::thread::Builder::new().name("lens-voice-next".into()).spawn(move || {
                    com();
                    for (i, piece) in parts.iter().enumerate().skip(1) {
                        match maker.make(piece, i + 1 == parts.len()) {
                            Ok(next) => {
                                if made.send(next).is_err() {
                                    return; // hushed
                                }
                            }
                            Err(e) => {
                                crate::tester::log("warn", "voice", &e);
                                return;
                            }
                        }
                    }
                });
                if let Err(e) = maker {
                    crate::tester::log("warn", "voice", &format!("Only the first sentence can be said: {e}"));
                }
                let _ = ready.send(Ok(()));
                let ended = play(&mut speakers, first, &rest, &hush, &tell, &|| std::thread::sleep(LOOK));
                drop(speakers);
                if let Err(e) = &ended {
                    crate::tester::log("warn", "voice", e);
                }
                over(ended == Ok(true));
            })
            .map_err(|e| Trouble::NoVoice(e.to_string()))?;
        began.recv().unwrap_or_else(|_| Err(Trouble::NoVoice("The voice didn't start.".into())))
    }
    #[cfg(not(windows))]
    {
        let _ = (line, how, hush, tell, over, LOOK);
        Err(Trouble::NoVoice("Lens's voices need Windows.".into()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    fn texts(line: &str) -> Vec<String> {
        pieces(line).into_iter().map(|p| p.text).collect()
    }

    #[test]
    fn a_line_is_cut_at_its_sentences() {
        assert_eq!(texts("It is seven."), ["It is seven."]);
        // The first sentence alone, so it is heard soon. The rest together.
        assert_eq!(texts("Hello there. It is seven. Dinner is at eight."), ["Hello there.", "It is seven. Dinner is at eight."]);
        assert_eq!(texts("One\nTwo\n\nThree"), ["One", "Two\n\nThree"]);
        assert_eq!(texts("Really?! \"Yes.\" Good"), ["Really?!", "\"Yes.\" Good"]);
        assert_eq!(texts("今日は。元気ですか？はい"), ["今日は。", "元気ですか？はい"]);
        assert!(pieces("").is_empty() && pieces(" \n \n").is_empty());
    }

    #[test]
    fn not_every_full_stop_ends_a_sentence() {
        for whole in [
            "Ask Mr. Smith about it",
            "It costs 3.50 today",
            "Bring fruit, e.g. apples",
            "J. Smith wrote no. 5 there",
            "Open lens.exe now",
            "He paused... then left",
        ] {
            assert_eq!(texts(whole), [whole], "{whole}");
        }
        assert_eq!(texts("So did I. Then no. That was all."), ["So did I.", "Then no. That was all."]);
    }

    #[test]
    fn a_piece_knows_where_it_is() {
        // An emoji is two units, é one.
        let line = "Café 😀 is open.  It shuts at six.";
        let units: Vec<u16> = line.encode_utf16().collect();
        for p in pieces(line) {
            let end = p.at + p.text.encode_utf16().count();
            assert_eq!(String::from_utf16_lossy(&units[p.at..end]), p.text);
        }
        assert_eq!(pieces(line)[1].at, 18);
    }

    #[test]
    fn long_lines_come_in_several_pieces() {
        let sentence = "This is one more sentence of an answer that goes on for a while. ";
        let list = pieces(&sentence.repeat(20));
        assert!(list.len() > 4, "{}", list.len());
        assert!(list.iter().all(|p| p.text.chars().count() <= LONGEST));
        assert!(list[1..list.len() - 1].iter().all(|p| p.text.chars().count() >= LATER));
        // Nothing is lost, and nothing is said twice.
        let said: String = list.iter().map(|p| p.text.as_str()).collect::<Vec<_>>().join(" ");
        assert_eq!(said, sentence.repeat(20).trim());
        // One sentence without an end is cut at a comma, and without one at a space.
        let endless = "and then some more, ".repeat(60);
        assert!(texts(&endless).iter().all(|t| t.ends_with(',') && t.chars().count() <= LONGEST));
        let wall = "é".repeat(1000);
        assert_eq!(texts(&wall).iter().map(|t| t.chars().count()).collect::<Vec<_>>(), [400, 400, 200]);
    }

    fn wav(rate: u32, channels: u16, bits: u16, sound: &[i16]) -> Vec<u8> {
        let mut f = b"RIFF\0\0\0\0WAVE".to_vec();
        f.extend(b"LIST\x03\0\0\0abc\0"); // a part Lens has no use for, with an odd length
        f.extend(b"fmt \x10\0\0\0\x01\0");
        f.extend(channels.to_le_bytes());
        f.extend(rate.to_le_bytes());
        f.extend((rate * channels as u32 * 2).to_le_bytes());
        f.extend((channels * 2).to_le_bytes());
        f.extend(bits.to_le_bytes());
        f.extend(b"data");
        f.extend(((sound.len() * 2) as u32).to_le_bytes());
        f.extend(sound.iter().flat_map(|s| s.to_le_bytes()));
        f
    }

    #[test]
    fn reads_the_sound_windows_makes() {
        assert_eq!(read_wav(&wav(16_000, 1, 16, &[1, -2, 300])), Some((16_000, 1, vec![1, -2, 300])));
        assert_eq!(read_wav(&wav(22_050, 2, 16, &[1, -2])).unwrap().1, 2);
        assert_eq!(read_wav(&wav(16_000, 1, 8, &[1])), None);
        assert_eq!(read_wav(&wav(0, 1, 16, &[1])), None);
        assert_eq!(read_wav(b"not a sound"), None);
        // Said to be longer than it is.
        let mut open = wav(16_000, 1, 16, &[7, 8]);
        let at = open.len() - 8;
        open[at..at + 4].copy_from_slice(&u32::MAX.to_le_bytes());
        assert_eq!(read_wav(&open).unwrap().2, [7, 8]);
        // However broken a file is, it is only refused.
        let whole = wav(16_000, 1, 16, &[1, 2, 3, 4]);
        for cut in 0..whole.len() {
            let _ = read_wav(&whole[..cut]);
            let mut odd = whole.clone();
            odd[cut] ^= 0xff;
            let _ = read_wav(&odd);
        }
    }

    /// `ms` of a voice at 1000 frames a second, so a frame is a millisecond.
    fn hum(ms: usize, loud: i16) -> Vec<i16> {
        (0..ms).map(|i| if i % 2 == 0 { loud } else { -loud }).collect()
    }

    #[test]
    fn silence_around_a_piece_goes() {
        let piece = Piece { at: 10, text: "Hello you".into() };
        let sound = [vec![0; 300], hum(500, 9000), vec![0; 750]].concat();
        let made = finish(&piece, (1000, 1, sound.clone()), vec![(300, 0), (600, 6)], false);
        assert_eq!(made.frames(), 40 + 500 + 40 + 180);
        assert_eq!(made.words, [(40, 10), (340, 16)], "the words move with the sound");
        assert_eq!(finish(&piece, (1000, 1, sound), vec![], true).frames(), 40 + 500 + 40 + 120);
        // Nothing but silence is nothing to wait for.
        let quiet = finish(&piece, (1000, 1, vec![3; 400]), vec![(0, 0)], true);
        assert_eq!((quiet.frames(), quiet.words.len()), (120, 0));
    }

    #[test]
    fn words_are_guessed_when_the_voice_says_nothing_of_them() {
        let piece = Piece { at: 4, text: "I see, a rhinoceros".into() };
        let made = finish(&piece, (1000, 1, hum(1000, 9000)), vec![], true);
        assert_eq!(made.words.iter().map(|w| w.1).collect::<Vec<_>>(), [4, 6, 11, 13]);
        assert!(made.words.windows(2).all(|w| w[0].0 < w[1].0) && made.words[0].0 == 0 && made.words[3].0 < 700);
        // Places that can't be right are not believed.
        for wrong in [vec![(0, 0), (90, 400)], vec![(500, 2), (90, 0)], vec![(5_000, 0)]] {
            assert_eq!(finish(&piece, (1000, 1, hum(1000, 9000)), wrong, true).words, made.words);
        }
    }

    #[test]
    fn a_soft_voice_opens_the_mouth_as_far_as_a_loud_one() {
        let speech = |loud: i16| [hum(80, loud), hum(80, loud / 6), vec![0; 80]].concat();
        let l = levels(&speech(20_000), 1000, 1);
        assert_eq!(l.len(), 6);
        assert_eq!((l[0], l[1], l[4], l[5]), (100, 100, 0, 0));
        assert!((30..70).contains(&l[2]), "{l:?}");
        let soft = levels(&speech(1_200), 1000, 1);
        assert!(l.iter().zip(&soft).all(|(a, b)| a.abs_diff(*b) <= 1), "{l:?} {soft:?}");
        assert_eq!(levels(&[2; 400], 1000, 1), [0; 10]);
        // Two channels are half as long.
        assert_eq!(levels(&hum(400, 9000), 1000, 2).len(), 5);
        assert!(levels(&[], 16_000, 1).is_empty());
    }

    fn voices() -> Vec<Voice> {
        [("Microsoft David", "en-US"), ("Microsoft Zira", "en-US"), ("Microsoft Hedda", "de-DE"), ("Microsoft Paul", "fr-FR")]
            .map(|(name, language)| Voice { name: name.into(), language: language.into() })
            .into()
    }

    #[test]
    fn the_voice_that_reads_a_line() {
        let v = voices();
        let zira = Some("Microsoft Zira");
        assert_eq!(pick(&v, "", zira, None), Some(1));
        assert_eq!(pick(&v, "", None, None), Some(0));
        assert_eq!(pick(&v, "Microsoft Hedda", zira, None), Some(2));
        // The older name of the same voice, and one only the older speech has.
        assert_eq!(pick(&v, "microsoft david desktop", zira, None), Some(0));
        assert_eq!(pick(&v, "Eva of Someone", zira, Some("de")), None);
        // Another language takes a voice of that language, where there is one.
        assert_eq!(pick(&v, "", zira, Some("de")), Some(2));
        assert_eq!(pick(&v, "Microsoft Zira", None, Some("fr")), Some(3));
        assert_eq!(pick(&v, "", zira, Some("ja")), Some(1));
        // English goes to an English voice, unless the person picked the other one.
        assert_eq!(pick(&v, "", Some("Microsoft Hedda"), Some("en")), Some(0));
        assert_eq!(pick(&v, "Microsoft Hedda", zira, Some("en")), Some(2));
        assert_eq!(pick(&[], "", None, None), None);
    }

    #[test]
    fn a_voice_under_two_names_is_listed_once() {
        let older = [("Microsoft Zira Desktop", "en-US"), ("Eva of Someone", "de-DE")].map(|(n, l)| Voice { name: n.into(), language: l.into() });
        let extra = only_older(&voices(), older.into());
        assert_eq!(extra.iter().map(|v| v.name.as_str()).collect::<Vec<_>>(), ["Eva of Someone"]);
    }

    #[test]
    fn tells_a_language() {
        for (line, language) in [
            ("The weather is fine and you don't need a coat.", Some("en")),
            ("Das Wetter ist schön und du brauchst keinen Mantel.", Some("de")),
            ("Il fait beau et vous ne prenez pas de manteau dans la rue.", Some("fr")),
            ("Hace buen tiempo y no necesitas el abrigo para salir con los perros.", Some("es")),
            ("Non serve il cappotto, che è una bella giornata.", Some("it")),
            ("Não precisa de casaco, o dia está bom para uma volta.", Some("pt")),
            ("Het is mooi weer en je hebt geen jas nodig.", Some("nl")),
            ("Nie potrzebujesz płaszcza, bo jest ciepło na dworze.", Some("pl")),
            ("今日はいい天気です。", Some("ja")),
            ("今天天气很好", Some("zh")),
            ("오늘은 날씨가 좋아요", Some("ko")),
            ("Сегодня хорошая погода", Some("ru")),
            ("Сьогодні гарна погода, її видно", Some("uk")),
            ("Σήμερα έχει καλό καιρό", Some("el")),
            // Too little to go by, or two languages at once.
            ("Danke", None),
            ("OK, 5 GB", None),
            ("42", None),
            ("", None),
        ] {
            assert_eq!(language_of(line), language, "{line}");
        }
        // A foreign name or a quote doesn't turn an English answer.
        assert_eq!(language_of("The film is called Das Boot and it is from 1981."), Some("en"));
        assert_eq!(language_of("In Japanese you say ありがとう for thanks, and it is polite."), Some("en"));
    }

    #[test]
    fn speed_and_pitch_stay_within_reason() {
        let how = |speed, pitch| Manner::new(" Microsoft Zira ", speed, pitch);
        assert_eq!(how(1.0, 1.0), Manner { voice: "Microsoft Zira".into(), speed: 1.0, pitch: 1.0 });
        assert_eq!((how(99.0, 99.0).speed, how(99.0, 99.0).pitch), (3.0, 1.8));
        assert_eq!((how(0.1, 0.1).speed, how(0.1, 0.1).pitch), (0.5, 0.4));
        assert_eq!((how(f64::NAN, 0.0).speed, how(-3.0, f64::NAN).pitch), (1.0, 1.0));
        assert_eq!([0.5, 0.8, 1.0, 1.3, 1.7, 3.0].map(|s| how(s, 1.0).older_rate()), [-6, -2, 0, 2, 5, 10]);
    }

    /// Speakers that play `step` frames each time Lens looks.
    struct Stand {
        step: u64,
        given: u64,
        at: u64,
        hushed: bool,
    }
    impl Stand {
        fn new(step: u64) -> Self {
            Stand { step, given: 0, at: 0, hushed: false }
        }
    }
    impl Speaker for Stand {
        fn queue(&mut self, sound: Vec<i16>) -> Result<(), String> {
            self.given += sound.len() as u64;
            Ok(())
        }
        fn heard(&mut self) -> (u64, bool) {
            self.at = (self.at + self.step).min(self.given);
            (self.at, self.at == self.given)
        }
        fn hush(&mut self) {
            self.hushed = true;
        }
    }

    fn piece(ms: usize, words: &[(u64, usize)]) -> Made {
        Made { rate: 1000, channels: 1, sound: hum(ms, 9000), words: words.to_vec() }
    }

    #[test]
    fn plays_a_line_and_tells_each_word_as_it_is_heard() {
        let (send, rest) = mpsc::sync_channel(4);
        send.send(piece(200, &[(0, 6), (150, 9)])).unwrap();
        drop(send);
        let mut out = Stand::new(50);
        let told = RefCell::new(Vec::new());
        let ended = play(&mut out, piece(300, &[(0, 0), (100, 3)]), &rest, &AtomicBool::new(false), &|p| told.borrow_mut().push(p), &|| {});
        assert_eq!(ended, Ok(true));
        assert_eq!((out.at, out.hushed), (500, false));
        let told = told.into_inner();
        assert_eq!(told[0], Progress::Started);
        // Each piece's loudness comes as the piece begins.
        assert!(matches!(&told[1], Progress::Sound(l) if l.len() == 8));
        let words: Vec<usize> = told.iter().filter_map(|p| if let Progress::Word(w) = p { Some(*w) } else { None }).collect();
        assert_eq!(words, [0, 3, 6, 9]);
        assert!(matches!(&told[4], Progress::Sound(l) if l.len() == 5), "{told:?}");
    }

    #[test]
    fn of_several_words_at_once_only_the_last_is_told() {
        let (_send, rest) = mpsc::sync_channel::<Made>(1);
        drop(_send);
        let told = RefCell::new(Vec::new());
        let quick = piece(300, &[(0, 0), (10, 2), (20, 4), (30, 6)]);
        play(&mut Stand::new(100), quick, &rest, &AtomicBool::new(false), &|p| told.borrow_mut().push(p), &|| {}).unwrap();
        assert_eq!(told.into_inner().iter().filter(|p| matches!(p, Progress::Word(_))).count(), 1);
    }

    #[test]
    fn a_stop_is_silence_at_once() {
        let (send, rest) = mpsc::sync_channel(1);
        let hush = AtomicBool::new(false);
        let mut out = Stand::new(10);
        let looks = RefCell::new(0);
        let look = || {
            *looks.borrow_mut() += 1;
            if *looks.borrow() == 5 {
                hush.store(true, Ordering::Relaxed);
            }
        };
        assert_eq!(play(&mut out, piece(1000, &[(0, 0)]), &rest, &hush, &|_| {}, &look), Ok(false));
        assert!(out.hushed && out.at <= 60);
        assert_eq!(looks.into_inner(), 5);
        // Whoever makes the next piece hears that nobody wants it.
        drop(rest);
        assert!(send.send(piece(10, &[])).is_err());
    }

    #[test]
    fn it_waits_for_a_late_piece_and_not_for_dead_speakers() {
        // The next piece comes 200 looks after the first one ended.
        let (send, rest) = mpsc::sync_channel(1);
        let looks = RefCell::new(0);
        let send = RefCell::new(Some(send));
        let look = || {
            *looks.borrow_mut() += 1;
            if *looks.borrow() == 200 {
                if let Some(s) = send.borrow_mut().take() {
                    s.send(piece(50, &[(0, 9)])).unwrap();
                }
            }
        };
        let told = RefCell::new(Vec::new());
        assert_eq!(play(&mut Stand::new(50), piece(100, &[(0, 0)]), &rest, &AtomicBool::new(false), &|p| told.borrow_mut().push(p), &look), Ok(true));
        assert!(told.into_inner().contains(&Progress::Word(9)));
        // Speakers that were pulled out never get further.
        let (send, rest) = mpsc::sync_channel::<Made>(1);
        drop(send);
        let mut gone = Stand::new(0);
        assert!(play(&mut gone, piece(100, &[]), &rest, &AtomicBool::new(false), &|_| {}, &|| {}).is_err());
        assert!(gone.hushed);
    }

    #[test]
    fn a_long_line_is_not_all_kept_ready() {
        let (send, rest) = mpsc::channel();
        for _ in 0..60 {
            send.send(piece(1000, &[])).unwrap();
        }
        drop(send);
        let most = RefCell::new(0u64);
        struct Watched<'a>(Stand, &'a RefCell<u64>);
        impl Speaker for Watched<'_> {
            fn queue(&mut self, sound: Vec<i16>) -> Result<(), String> {
                self.0.queue(sound)?;
                let ahead = self.0.given - self.0.at;
                let most = (*self.1.borrow()).max(ahead);
                *self.1.borrow_mut() = most;
                Ok(())
            }
            fn heard(&mut self) -> (u64, bool) {
                self.0.heard()
            }
            fn hush(&mut self) {
                self.0.hush();
            }
        }
        let mut out = Watched(Stand::new(100), &most);
        assert_eq!(play(&mut out, piece(1000, &[]), &rest, &AtomicBool::new(false), &|_| {}, &|| {}), Ok(true));
        assert_eq!(out.0.at, 61_000);
        assert!(*most.borrow() <= 9_000, "{}", most.borrow());
    }

    #[test]
    fn a_line_as_sound_for_a_clip() {
        use base64::Engine;
        let line = "Hello you. Bye";
        let made = vec![piece(100, &[(0, 0), (60, 6)]), Made { channels: 2, ..piece(100, &[(10, 11)]) }];
        let all = joined(line, "Microsoft Zira".into(), made).unwrap();
        assert_eq!(all.words, [(0, 0), (60, 1), (110, 2)]);
        let bytes = base64::engine::general_purpose::STANDARD.decode(&all.sound).unwrap();
        assert_eq!((bytes.len(), all.rate, all.step), (300, 1000, STEP_MS), "two channels become one");
        assert_eq!(all.levels.len(), 4);
        assert!(joined(line, String::new(), vec![]).is_none());
    }
}
