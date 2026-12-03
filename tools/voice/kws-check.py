"""Checks Lens Voice's "Lens" detector (src-tauri/src/voice/wake.rs) on synthetic speech.

Not part of CI. Needs: pip install "sherpa-onnx==1.12.39" numpy (1.12 still has the Piper
frontend for TTS), the KWS model and a Piper voice from the sherpa-onnx releases:

  sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2   (kws-models release)
  vits-piper-en_US-amy-low.tar.bz2                                 (tts-models release)

  python -I tools/voice/kws-check.py <dir with both unpacked> <out dir for wavs>

It writes 16 kHz mono wavs named yes-*.wav (should wake), no-*.wav (the detector's gate stays
shut) and two-*.wav (the gate may open; stage two, the speech engine, must then find no "Lens"
at the start), runs the detector at each sensitivity, and prints hits and CPU time. Then the Rust side:

  LENS_KWS_LIB=<.../libsherpa-onnx-c-api.so from sherpa-onnx 2.0.x> LENS_KWS_MODEL=<model dir>
  LENS_KWS_WAVS=<out dir> cargo test --lib kws_on_real_audio -- --ignored --nocapture
"""
import os, sys, time, wave
import numpy as np
import sherpa_onnx as so

D, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
T = D + "/vits-piper-en_US-amy-low"
K = D + "/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"

PHRASES = {
    "yes-open-notepad": "Lens, open Notepad.",
    "yes-hey-lens-monad": "Hey Lens, what is a monad?",
    "yes-define": "Lens, define ephemeral.",
    "yes-weather": "Lens, what's the weather in Paris?",
    "no-camera": "My camera lens is dirty, I need to clean it.",
    "no-station": "Let's meet at the station at ten.",
    "no-list": "I need to make a list of things.",
    "two-lenses": "The lenses on these glasses are scratched.",
}
# Same numbers as wake.rs::tuning (threshold, score).
TUNING = {"strict": (0.28, 1.0), "balanced": (0.25, 1.0), "far": (0.18, 1.2)}

tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
    vits=so.OfflineTtsVitsModelConfig(model=T + "/en_US-amy-low.onnx", tokens=T + "/tokens.txt", data_dir=T + "/espeak-ng-data"))))

def synth(text):
    a = tts.generate(text, sid=0, speed=1.0)
    s = np.array(a.samples, dtype=np.float32)
    if a.sample_rate != 16000:
        x = np.linspace(0, len(s) - 1, int(len(s) * 16000 / a.sample_rate))
        s = np.interp(x, np.arange(len(s)), s).astype(np.float32)
    pad = np.zeros(8000, dtype=np.float32)
    return np.concatenate([pad, s, pad, pad])

waves = {}
for name, text in PHRASES.items():
    w = synth(text)
    waves[name] = w
    with wave.open(f"{OUT}/{name}.wav", "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(16000)
        f.writeframes((np.clip(w, -1, 1) * 32767).astype("<i2").tobytes())

for sens, (thr, score) in TUNING.items():
    kw = f"{OUT}/keywords.txt"
    open(kw, "w").write(f"▁LE N S :{score} #{thr} @LENS\n▁HE Y ▁LE N S :{score} #{thr} @HEY_LENS\n")
    ks = so.KeywordSpotter(tokens=K + "/tokens.txt", encoder=K + "/encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                           decoder=K + "/decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                           joiner=K + "/joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx",
                           num_threads=1, keywords_file=kw, keywords_score=score, keywords_threshold=thr,
                           num_trailing_blanks=1, max_active_paths=4)
    print(f"--- {sens} (threshold {thr}, score {score})")
    for name, w in waves.items():
        st = ks.create_stream(); hits = []; t0 = time.time()
        for i in range(0, len(w), 320):
            st.accept_waveform(16000, w[i:i + 320])
            while ks.is_ready(st):
                ks.decode_stream(st)
                r = ks.get_result(st)
                if r:
                    hits.append((r, round(i / 16000 - 0.5, 2))); ks.reset_stream(st)
        print(f"{name:22s} hits {hits}  {1000 * (time.time() - t0):.0f} ms CPU for {len(w) / 16000:.1f} s")
