"""Draws the film's calm sound effects from scratch (no samples, no licences to track).
Run: python3 scripts/sfx.py  -> public/sfx/*.wav (44.1 kHz mono). Tweak a recipe and re-run."""
import wave, os
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sfx")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)


def t(sec):
    return np.arange(int(SR * sec)) / SR


def lowpass(x, cutoff):
    # One-pole, run twice: soft and rounded, no ringing.
    a = np.exp(-2 * np.pi * cutoff / SR)
    for _ in range(2):
        y = np.empty_like(x)
        acc = 0.0
        for i, v in enumerate(x):
            acc = (1 - a) * v + a * acc
            y[i] = acc
        x = y
    return x


def save(name, x, peak):
    x = x / (np.max(np.abs(x)) + 1e-9) * peak
    fade = min(len(x), int(SR * 0.01))
    x[-fade:] *= np.linspace(1, 0, fade)
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())


# Chime: a soft glass bell for the open and the end card.
s = t(2.2)
bell = sum(a * np.sin(2 * np.pi * f * s) * np.exp(-s * d) for f, a, d in [(523.25, 1, 2.2), (784, 0.5, 2.8), (1046.5, 0.25, 3.6), (1568, 0.08, 5)])
bell *= np.minimum(1, s / 0.008)
save("chime", bell, 0.32)

# Whoosh: airy filtered noise that swells and settles (orb slide, scene moves).
s = t(0.7)
env = np.sin(np.pi * np.minimum(1, s / 0.7)) ** 2
save("whoosh", lowpass(rng.standard_normal(len(s)), 900) * env, 0.22)

# Tap: a small soft key press (keys and cards landing).
s = t(0.16)
tap = (np.sin(2 * np.pi * 880 * s) + 0.3 * np.sin(2 * np.pi * 1760 * s)) * np.exp(-s * 38) * np.minimum(1, s / 0.002)
save("tap", tap, 0.16)

# Pop: a low rounded bloop (frames opening).
s = t(0.22)
f = 420 - 140 * (s / 0.22)
pop = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-s * 18) * np.minimum(1, s / 0.004)
save("pop", pop, 0.24)

# Swell: a quiet warm pad under Lens Magic.
s = t(2.6)
pad = sum(np.sin(2 * np.pi * f * s + p) for f, p in [(196, 0), (293.66, 1.1), (392, 2.3), (493.88, 0.6)])
pad *= np.sin(np.pi * s / 2.6) ** 2
save("swell", lowpass(pad, 1600), 0.16)

print("sfx written to", os.path.normpath(OUT))
