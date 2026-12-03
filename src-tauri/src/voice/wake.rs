//! The always-on "Lens" detector (docs/plans/lens-voice.md §5.1): stage one of a two-stage wake.
//!
//! A 3.3M-parameter streaming keyword spotter (sherpa-onnx, Apache 2.0, the English gigaspeech
//! KWS model) listens for "Lens" / "Hey Lens" on the microphone frames wake mode already reads.
//! It only says "maybe": the speech engine (stage two, `whisper.rs` + `grammar.rs`) then has to
//! hear "Lens" at the start of a command before anything shows. Without the detector, wake mode
//! runs the speech engine on every speech segment, as it always did.
//!
//! * **Loading.** sherpa-onnx is not linked into Lens. It is a pinned download (like whisper.cpp,
//!   `DOWNLOADS` below) in `%APPDATA%\LensUI\tools\wake`, loaded at run time through its C API
//!   (`sherpa-onnx-c-api.dll`, v2.0.x). The structs below mirror `c-api.h` at v2.0.3 and the
//!   version string is checked before use, so a different build is refused rather than misread.
//! * **Privacy.** Audio stays in memory: the detector keeps its own few frames of state, and the
//!   wake history (`History`) holds text and times only, for 24 hours, never audio.
//! * **Cost.** On this sandbox's CPU the detector decoded 3.3 s of speech in about 90 ms on one
//!   thread (≈ 3% of a core while someone talks; less in silence). Measured with
//!   `tools/voice/kws-check.py`; not yet measured on CAMPTOP.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};

use serde::Serialize;

// ---------------------------------------------------------------------------------------------
// Keywords and sensitivity (pure)
// ---------------------------------------------------------------------------------------------

/// "Lens" and "Hey Lens" in the model's BPE pieces (checked with its `bpe.model`).
pub const KEYWORDS: [(&str, &str); 2] = [("▁LE N S", "LENS"), ("▁HE Y ▁LE N S", "HEY_LENS")];

/// (trigger threshold, boost score) per sensitivity. Larger thresholds are more conservative.
/// "balanced" caught every test phrase in `tools/voice/kws-check.py`; the other two bracket it.
pub fn tuning(sensitivity: &str) -> (f32, f32) {
    match sensitivity {
        "strict" => (0.28, 1.0),
        "far" => (0.18, 1.2),
        _ => (0.25, 1.0),
    }
}

/// The keywords buffer sherpa-onnx reads: `tokens :score #threshold @name` per line.
pub fn keywords_text(sensitivity: &str) -> String {
    let (thr, score) = tuning(sensitivity);
    KEYWORDS.iter().map(|(tokens, name)| format!("{tokens} :{score} #{thr} @{name}\n")).collect()
}

/// The detector's JSON result → the keyword's name, if one fired.
pub fn keyword_of(json: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    let k = v.get("keyword")?.as_str()?.trim();
    (!k.is_empty()).then(|| k.to_string())
}

/// How long after speech starts a hit still opens the utterance: "Lens" comes first, so a hit
/// deep into a sentence ("…my camera lens is dirty") doesn't count. Hey Lens, said slowly,
/// fired 1.2 s in during testing.
pub const HIT_WINDOW_MS: u64 = 1_400;

/// Stage one's verdict for one speech segment.
#[derive(Debug, Default, Clone)]
pub struct Gate {
    speech_start: Option<u64>,
    hit_at: Option<u64>,
}

impl Gate {
    pub fn speech_start(&mut self, now: u64) {
        self.speech_start = Some(now);
        // A hit just before the energy meter noticed speech (quiet "Lens") still counts.
        if self.hit_at.map(|h| now.saturating_sub(h) > 600).unwrap_or(false) {
            self.hit_at = None;
        }
    }

    pub fn hit(&mut self, now: u64) {
        let in_window = match self.speech_start {
            Some(s) => now.saturating_sub(s) <= HIT_WINDOW_MS,
            None => true, // before the segment began: speech_start decides
        };
        if in_window && self.hit_at.is_none() {
            self.hit_at = Some(now);
        }
    }

    /// Stage two (the speech engine) should run on this segment.
    pub fn open(&self) -> bool {
        self.hit_at.is_some()
    }

    pub fn reset(&mut self) {
        *self = Gate::default();
    }
}

// ---------------------------------------------------------------------------------------------
// Wake history (text and times only, 24 hours)
// ---------------------------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Wake {
    /// Unix ms.
    pub at: u64,
    /// What the speech engine heard after the detector fired ("" if nothing).
    pub heard: String,
    /// "acted" (a command or answer ran) | "ignored" (no "Lens" at the start, or no command).
    pub outcome: String,
}

#[derive(Debug, Default)]
pub struct History {
    items: VecDeque<Wake>,
}

pub const HISTORY_MS: u64 = 24 * 60 * 60 * 1000;
pub const HISTORY_MAX: usize = 200;

impl History {
    pub fn push(&mut self, w: Wake) {
        let heard: String = w.heard.chars().take(160).collect();
        self.items.push_back(Wake { heard, ..w });
        while self.items.len() > HISTORY_MAX {
            self.items.pop_front();
        }
    }
    pub fn list(&mut self, now: u64) -> Vec<Wake> {
        self.items.retain(|w| now.saturating_sub(w.at) < HISTORY_MS);
        self.items.iter().rev().cloned().collect()
    }
    pub fn clear(&mut self) {
        self.items.clear();
    }
}

// ---------------------------------------------------------------------------------------------
// Files: the pinned download and where it lands
// ---------------------------------------------------------------------------------------------

pub fn wake_dir() -> PathBuf {
    crate::media::lens_dir().join("tools").join("wake")
}

/// What `find` looks for under the wake folder.
pub const LIB_NAME: &str = if cfg!(windows) { "sherpa-onnx-c-api.dll" } else { "libsherpa-onnx-c-api.so" };
pub const MODEL_DIR: &str = "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01";
pub const ENCODER: &str = "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx";
pub const DECODER: &str = "decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx";
pub const JOINER: &str = "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx";

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Found {
    pub lib: String,
    pub model_dir: String,
}

impl Found {
    pub fn ready(&self) -> bool {
        !self.lib.is_empty() && !self.model_dir.is_empty()
    }
}

fn find_file(root: &Path, name: &str, depth: u32) -> Option<PathBuf> {
    let rd = std::fs::read_dir(root).ok()?;
    let mut dirs = Vec::new();
    for e in rd.flatten() {
        let p = e.path();
        if p.is_file() && p.file_name().map(|f| f.eq_ignore_ascii_case(name)).unwrap_or(false) {
            return Some(p);
        }
        if p.is_dir() {
            dirs.push(p);
        }
    }
    if depth == 0 {
        return None;
    }
    dirs.into_iter().find_map(|d| find_file(&d, name, depth - 1))
}

/// Looks for the library and model in `root` (the wake folder by default).
pub fn find_in(root: &Path) -> Found {
    let lib = find_file(root, LIB_NAME, 4).map(|p| p.to_string_lossy().into_owned()).unwrap_or_default();
    let model_dir = find_file(root, ENCODER, 3)
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .filter(|d| d.join("tokens.txt").is_file() && d.join(DECODER).is_file() && d.join(JOINER).is_file())
        .map(|d| d.to_string_lossy().into_owned())
        .unwrap_or_default();
    Found { lib, model_dir }
}

pub fn find() -> Found {
    find_in(&wake_dir())
}

/// The two pinned downloads (about 50 MB together), unpacked into `wake_dir()`.
pub const DOWNLOADS: [crate::media::setup::PinnedDownload; 2] = [
    crate::media::setup::PinnedDownload {
        id: "sherpa-onnx",
        label: "Speech toolkit (sherpa-onnx 2.0.3, Windows)",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v2.0.3/sherpa-onnx-v2.0.3-win-x64-shared-MT-Release.tar.bz2",
        approx_mb: 31,
        sha256: "1d2414ac8921f718ba3188782f80475f525a3d82eeb59cef75ceb9360fbf8182",
        file_name: "sherpa-onnx-v2.0.3-win-x64-shared-MT-Release.tar.bz2",
        is_zip: true,
        license: "Apache 2.0",
    },
    crate::media::setup::PinnedDownload {
        id: "wake-model",
        label: "“Lens” detector model (English)",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2",
        approx_mb: 17,
        sha256: "f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a",
        file_name: "sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2",
        is_zip: true,
        license: "Apache 2.0",
    },
];

// ---------------------------------------------------------------------------------------------
// The detector (sherpa-onnx C API, loaded at run time)
// ---------------------------------------------------------------------------------------------

mod ffi {
    use std::os::raw::{c_char, c_float, c_void};

    #[repr(C)]
    pub struct Transducer {
        pub encoder: *const c_char,
        pub decoder: *const c_char,
        pub joiner: *const c_char,
    }
    #[repr(C)]
    pub struct Paraformer {
        pub encoder: *const c_char,
        pub decoder: *const c_char,
    }
    #[repr(C)]
    pub struct OneModel {
        pub model: *const c_char,
    }
    #[repr(C)]
    pub struct OnlineModel {
        pub transducer: Transducer,
        pub paraformer: Paraformer,
        pub zipformer2_ctc: OneModel,
        pub tokens: *const c_char,
        pub num_threads: i32,
        pub provider: *const c_char,
        pub debug: i32,
        pub model_type: *const c_char,
        pub modeling_unit: *const c_char,
        pub bpe_vocab: *const c_char,
        pub tokens_buf: *const c_char,
        pub tokens_buf_size: i32,
        pub nemo_ctc: OneModel,
        pub t_one_ctc: OneModel,
    }
    #[repr(C)]
    pub struct Feature {
        pub sample_rate: i32,
        pub feature_dim: i32,
    }
    #[repr(C)]
    pub struct KwsConfig {
        pub feat_config: Feature,
        pub model_config: OnlineModel,
        pub max_active_paths: i32,
        pub num_trailing_blanks: i32,
        pub keywords_score: c_float,
        pub keywords_threshold: c_float,
        pub keywords_file: *const c_char,
        pub keywords_buf: *const c_char,
        pub keywords_buf_size: i32,
    }

    pub type Version = unsafe extern "C" fn() -> *const c_char;
    pub type Create = unsafe extern "C" fn(*const KwsConfig) -> *const c_void;
    pub type Destroy = unsafe extern "C" fn(*const c_void);
    pub type CreateStream = unsafe extern "C" fn(*const c_void) -> *const c_void;
    pub type DestroyStream = unsafe extern "C" fn(*const c_void);
    pub type Accept = unsafe extern "C" fn(*const c_void, i32, *const c_float, i32);
    pub type IsReady = unsafe extern "C" fn(*const c_void, *const c_void) -> i32;
    pub type Decode = unsafe extern "C" fn(*const c_void, *const c_void);
    pub type Reset = unsafe extern "C" fn(*const c_void, *const c_void);
    pub type ResultJson = unsafe extern "C" fn(*const c_void, *const c_void) -> *const c_char;
    pub type FreeJson = unsafe extern "C" fn(*const c_char);
}

/// The library versions whose struct layout `ffi` matches.
pub fn version_supported(v: &str) -> bool {
    v.starts_with("2.0.")
}

pub struct Spotter {
    // Field order matters: the library must outlive every pointer below.
    spotter: *const std::os::raw::c_void,
    stream: *const std::os::raw::c_void,
    accept: ffi::Accept,
    is_ready: ffi::IsReady,
    decode: ffi::Decode,
    reset: ffi::Reset,
    result_json: ffi::ResultJson,
    free_json: ffi::FreeJson,
    destroy: ffi::Destroy,
    destroy_stream: ffi::DestroyStream,
    _lib: libloading::Library,
    buf: Vec<f32>,
}

// The detector is only ever used behind one mutex, from one thread at a time.
unsafe impl Send for Spotter {}

fn load_lib(path: &Path) -> Result<libloading::Library, String> {
    #[cfg(windows)]
    {
        // Let Windows find onnxruntime.dll next to the C API library.
        const LOAD_WITH_ALTERED_SEARCH_PATH: u32 = 0x0000_0008;
        unsafe { libloading::os::windows::Library::load_with_flags(path, LOAD_WITH_ALTERED_SEARCH_PATH) }
            .map(libloading::Library::from)
            .map_err(|e| {
                eprintln!("lens voice: detector library failed to load: {e}");
                "Lens couldn't load the “Lens” detector. Download it again in Settings › Voice.".to_string()
            })
    }
    #[cfg(not(windows))]
    {
        unsafe { libloading::Library::new(path) }.map_err(|e| {
                eprintln!("lens voice: detector library failed to load: {e}");
                "Lens couldn't load the “Lens” detector. Download it again in Settings › Voice.".to_string()
            })
    }
}

impl Spotter {
    pub fn load(found: &Found, sensitivity: &str) -> Result<Spotter, String> {
        use std::ffi::{CStr, CString};
        if !found.ready() {
            return Err("The “Lens” detector isn't downloaded yet. Get it in Settings › Voice.".into());
        }
        let lib = load_lib(Path::new(&found.lib))?;
        unsafe {
            macro_rules! sym {
                ($name:literal, $t:ty) => {
                    *lib.get::<$t>(concat!($name, "\0").as_bytes()).map_err(|_| "The detector's files are damaged. Download it again in Settings › Voice.".to_string())?
                };
            }
            let version: ffi::Version = sym!("SherpaOnnxGetVersionStr", ffi::Version);
            let v = CStr::from_ptr(version()).to_string_lossy().into_owned();
            if !version_supported(&v) {
                eprintln!("lens voice: detector library is version {v}, need 2.0.x");
                return Err("Lens needs a different version of the detector. Download it again in Settings › Voice.".into());
            }
            let create: ffi::Create = sym!("SherpaOnnxCreateKeywordSpotter", ffi::Create);
            let destroy: ffi::Destroy = sym!("SherpaOnnxDestroyKeywordSpotter", ffi::Destroy);
            let create_stream: ffi::CreateStream = sym!("SherpaOnnxCreateKeywordStream", ffi::CreateStream);
            let destroy_stream: ffi::DestroyStream = sym!("SherpaOnnxDestroyOnlineStream", ffi::DestroyStream);
            let accept: ffi::Accept = sym!("SherpaOnnxOnlineStreamAcceptWaveform", ffi::Accept);
            let is_ready: ffi::IsReady = sym!("SherpaOnnxIsKeywordStreamReady", ffi::IsReady);
            let decode: ffi::Decode = sym!("SherpaOnnxDecodeKeywordStream", ffi::Decode);
            let reset: ffi::Reset = sym!("SherpaOnnxResetKeywordStream", ffi::Reset);
            let result_json: ffi::ResultJson = sym!("SherpaOnnxGetKeywordResultAsJson", ffi::ResultJson);
            let free_json: ffi::FreeJson = sym!("SherpaOnnxFreeKeywordResultJson", ffi::FreeJson);

            let dir = Path::new(&found.model_dir);
            let c = |p: PathBuf| CString::new(p.to_string_lossy().into_owned()).map_err(|_| "Lens couldn't open the detector's folder.".to_string());
            let encoder = c(dir.join(ENCODER))?;
            let decoder = c(dir.join(DECODER))?;
            let joiner = c(dir.join(JOINER))?;
            let tokens = c(dir.join("tokens.txt"))?;
            let provider = CString::new("cpu").unwrap();
            let empty = CString::new("").unwrap();
            let keywords = CString::new(keywords_text(sensitivity)).unwrap();
            let (thr, score) = tuning(sensitivity);
            let null = std::ptr::null();
            let cfg = ffi::KwsConfig {
                feat_config: ffi::Feature { sample_rate: 16_000, feature_dim: 80 },
                model_config: ffi::OnlineModel {
                    transducer: ffi::Transducer { encoder: encoder.as_ptr(), decoder: decoder.as_ptr(), joiner: joiner.as_ptr() },
                    paraformer: ffi::Paraformer { encoder: null, decoder: null },
                    zipformer2_ctc: ffi::OneModel { model: null },
                    tokens: tokens.as_ptr(),
                    num_threads: 1,
                    provider: provider.as_ptr(),
                    debug: 0,
                    model_type: empty.as_ptr(),
                    modeling_unit: empty.as_ptr(),
                    bpe_vocab: empty.as_ptr(),
                    tokens_buf: null,
                    tokens_buf_size: 0,
                    nemo_ctc: ffi::OneModel { model: null },
                    t_one_ctc: ffi::OneModel { model: null },
                },
                max_active_paths: 4,
                num_trailing_blanks: 1,
                keywords_score: score,
                keywords_threshold: thr,
                keywords_file: null,
                keywords_buf: keywords.as_ptr(),
                keywords_buf_size: keywords.as_bytes().len() as i32,
            };
            let spotter = create(&cfg);
            if spotter.is_null() {
                return Err("Lens couldn't start the detector. Its files may be damaged, so download it again in Settings › Voice.".into());
            }
            let stream = create_stream(spotter);
            if stream.is_null() {
                destroy(spotter);
                return Err("Lens couldn't start listening for “Lens”. Try turning it off and on in Settings › Voice.".into());
            }
            Ok(Spotter { spotter, stream, accept, is_ready, decode, reset, result_json, free_json, destroy, destroy_stream, _lib: lib, buf: Vec::with_capacity(1600) })
        }
    }

    /// Feeds 16 kHz mono frames; returns the keyword's name when "Lens" was heard.
    pub fn feed(&mut self, frame: &[i16]) -> Option<String> {
        self.buf.clear();
        self.buf.extend(frame.iter().map(|s| *s as f32 / 32768.0));
        let mut hit = None;
        unsafe {
            (self.accept)(self.stream, 16_000, self.buf.as_ptr(), self.buf.len() as i32);
            while (self.is_ready)(self.spotter, self.stream) != 0 {
                (self.decode)(self.spotter, self.stream);
                let j = (self.result_json)(self.spotter, self.stream);
                if !j.is_null() {
                    let s = std::ffi::CStr::from_ptr(j).to_string_lossy().into_owned();
                    (self.free_json)(j);
                    if let Some(k) = keyword_of(&s) {
                        hit = Some(k);
                        (self.reset)(self.spotter, self.stream);
                    }
                }
            }
        }
        hit
    }
}

impl Drop for Spotter {
    fn drop(&mut self) {
        unsafe {
            (self.destroy_stream)(self.stream);
            (self.destroy)(self.spotter);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keywords_and_tuning() {
        let k = keywords_text("balanced");
        assert_eq!(k, "▁LE N S :1 #0.25 @LENS\n▁HE Y ▁LE N S :1 #0.25 @HEY_LENS\n");
        assert!(tuning("strict").0 > tuning("balanced").0 && tuning("balanced").0 > tuning("far").0);
        assert_eq!(tuning("nonsense"), tuning("balanced"));
        assert_eq!(keyword_of(r#"{"keyword":"LENS","start_time":1.2}"#), Some("LENS".into()));
        assert_eq!(keyword_of(r#"{"keyword":""}"#), None);
        assert_eq!(keyword_of("not json"), None);
        assert!(version_supported("2.0.3") && !version_supported("1.12.39"));
    }

    #[test]
    fn the_gate_opens_only_for_lens_first() {
        let mut g = Gate::default();
        g.speech_start(1_000);
        assert!(!g.open());
        g.hit(1_700); // "Lens, open Notepad": fires 0.7 s in
        assert!(g.open());

        g.reset();
        g.speech_start(1_000);
        g.hit(3_000); // "…my camera lens is dirty": 2 s in
        assert!(!g.open());

        g.reset();
        g.hit(900); // a quiet "Lens" just before the meter noticed speech
        g.speech_start(1_000);
        assert!(g.open());

        g.reset();
        g.hit(100); // a stale hit long before this segment
        g.speech_start(5_000);
        assert!(!g.open());
    }

    #[test]
    fn history_is_text_only_and_expires() {
        let mut h = History::default();
        h.push(Wake { at: 1_000, heard: "x".repeat(500), outcome: "ignored".into() });
        h.push(Wake { at: 2_000, heard: "open notepad".into(), outcome: "acted".into() });
        let l = h.list(3_000);
        assert_eq!(l.len(), 2);
        assert_eq!(l[0].heard, "open notepad"); // newest first
        assert_eq!(l[1].heard.chars().count(), 160);
        assert!(h.list(1_000 + HISTORY_MS + 1).len() == 1);
        h.clear();
        assert!(h.list(0).is_empty());
    }

    #[test]
    fn finds_the_unpacked_downloads() {
        let root = std::env::temp_dir().join(format!("lens-wake-find-{}", std::process::id()));
        let lib_dir = root.join("sherpa-onnx").join("sherpa-onnx-v2.0.3-win-x64-shared-MT-Release").join("lib");
        let model = root.join("wake-model").join(MODEL_DIR);
        std::fs::create_dir_all(&lib_dir).unwrap();
        std::fs::create_dir_all(&model).unwrap();
        assert!(!find_in(&root).ready());
        std::fs::write(lib_dir.join(LIB_NAME), b"").unwrap();
        for f in [ENCODER, DECODER, JOINER, "tokens.txt"] {
            std::fs::write(model.join(f), b"").unwrap();
        }
        let f = find_in(&root);
        assert!(f.ready(), "{f:?}");
        assert!(f.model_dir.ends_with(MODEL_DIR));
        let _ = std::fs::remove_dir_all(&root);
    }

    /// Runs the real detector on speech files. Needs the sherpa-onnx 2.0.x C API library and the
    /// model: `LENS_KWS_LIB=…/libsherpa-onnx-c-api.so LENS_KWS_MODEL=…/<model dir>
    /// LENS_KWS_WAVS=<dir of 16 kHz mono wavs named "yes-…", "no-…" or "two-…"> cargo test kws_on_real_audio -- --ignored`.
    /// `tools/voice/kws-check.py` makes such files.
    #[test]
    #[ignore]
    fn kws_on_real_audio() {
        let found = Found { lib: std::env::var("LENS_KWS_LIB").unwrap(), model_dir: std::env::var("LENS_KWS_MODEL").unwrap() };
        let dir = std::env::var("LENS_KWS_WAVS").unwrap();
        let mut wrong = Vec::new();
        let mut n = 0;
        for e in std::fs::read_dir(&dir).unwrap().flatten() {
            let p = e.path();
            let name = p.file_name().unwrap().to_string_lossy().into_owned();
            if !name.ends_with(".wav") {
                continue;
            }
            let bytes = std::fs::read(&p).unwrap();
            let samples: Vec<i16> = bytes[44..].chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]])).collect();
            let mut s = Spotter::load(&found, "balanced").unwrap();
            let mut gate = Gate::default();
            gate.speech_start(0);
            let mut hits = Vec::new();
            for (i, f) in samples.chunks(320).enumerate() {
                if let Some(k) = s.feed(f) {
                    let ms = i as u64 * 20;
                    hits.push((k, ms));
                    gate.hit(ms.saturating_sub(500)); // the files start with 0.5 s of silence
                }
            }
            n += 1;
            println!("{name}: hits {hits:?} gate {}", gate.open());
            // "two-…" files may open the gate; stage two has to turn them away.
            if !name.starts_with("two-") && gate.open() != name.starts_with("yes-") {
                wrong.push(name);
            }
        }
        assert!(n > 0);
        assert!(wrong.is_empty(), "wrong: {wrong:?}");
    }
}
