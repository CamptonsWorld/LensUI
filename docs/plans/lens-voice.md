# Lens Voice: study plan

| | |
|---|---|
| Status | **Waves 1 and 2 built together** (Campton's pick, 3 December 2026) in PR 30: instant answers and the "Lens" detector. Not yet run on a real PC. Waves 3–4 planned. |
| Owner thread | "Build Lens Voice" in the Lens Desktop project |
| Written | 3 December 2026, on `main` at `05bde66` |
| Branch | `claude/project-thread-os13nd` |
| Handoff | [docs/handoff/lens-voice.md](../handoff/lens-voice.md) |
| Related | [docs/VOICE.md](../VOICE.md) (what voice does today), [docs/VOICE_RESEARCH.md](../VOICE_RESEARCH.md) (the 2025 engine choice), [voice-setup.md](voice-setup.md) (the front door plan), [SELECTION_BAR.md](SELECTION_BAR.md) §3.4 (Magic Search's web results), [DESIGN.md](../../DESIGN.md) §9.6 (frugal CI), [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md) |

**Keeping this page current.** Every new Lens Voice idea goes into §9 with its date. When a wave starts, link its PR
in §7. Decisions go in §8 with Campton's answer.

---

## 1. The ask

Campton, 3 December 2026 (12/3 notes, "Lens Voice"):

> - Lens, insert command here (always listening, privacy options, run user through this in setup if they want it)
> - Should be able to instantly google things, search dictionary, give summaries of concepts instantly, lets program
>   this very cleverly to be shockingly good and quick, think it out and recommend things to me

## 2. What it's for

You're mid-task and a word, a name or an idea stops you. Today you open a browser, type, skim, close. With Lens Voice
you say "Lens, what's a monad?" without touching anything, and before you've finished breathing out, a short answer is
on the Dock and Lens is reading the first line aloud. "Lens, define ephemeral." "Lens, google flights to Lisbon." "Lens,
dark mode." It should feel faster than reaching for the mouse, and it should never feel like the PC is listening to
you when you didn't ask it to.

## 3. Where Lens already is

A lot of this exists ([VOICE.md](../VOICE.md)). Lens Voice is not a rewrite; it fills three gaps.

**Already built:** local whisper.cpp recognition, hold Right Ctrl, the Dock morphing into the voice UI, early firing
on partials (target under 400 ms), chains ("dark mode and mute"), undo, password-field and elevated-window safety,
always-listening auto-pause, a "Lens…" wake phrase, conversation mode with spoken answers and barge-in, the voice
grammar shared with Command and AI tools, and Magic Search's DuckDuckGo and Wikipedia fetchers
(`src-tauri/src/magic_search.rs`).

**The three gaps:**

1. **The wake phrase is expensive and leaky.** Wake mode runs a full Whisper pass on every speech segment the energy
   meter hears and then checks whether the text starts with "Lens". That burns CPU whenever anyone talks or the TV is
   on, and Whisper's guesses on noise make false wakes likely. VOICE.md lists "false accepts over an hour" and CPU use
   as never measured.
2. **Questions go to a model, slowly.** "What is X?" falls through to `Ask`, which needs an AI connected and waits for
   a whole reply. There is no dictionary, no instant web lookup, no "google this".
3. **Speed is bounded by re-running Whisper.** Partials come from re-recognising the last 6 s every ~350 ms. That's
   clever, but Whisper is not a streaming model, so each partial costs a full pass and the final words land late.

## 4. Research

### 4.1 Wake word engines (always listening, on this PC)

| Engine | Licence | Custom phrase | Cost and accuracy | Fit |
|---|---|---|---|---|
| **sherpa-onnx keyword spotting** (k2-fsa) | Apache 2.0 | **Any phrase, no training**: keywords are a text file of tokens with a boost and a threshold | Models around 3.3M parameters (English gigaspeech, Chinese and English); built for phones | **Recommended first stage.** We can ship "Lens" today and let people add their own name later. C API, so Rust bindings work (the `sherpa-rs` crate wraps it). |
| **LiveKit wakeword** | Apache 2.0 (code); a Rust crate exists | Needs training (TTS-generated samples, tens of thousands of steps, GPU) | Their published numbers on 25 h of audio: 0.08 false accepts per hour, 86% recall (default model), against openWakeWord's 8.5 per hour and 69% | **Best accuracy later.** Train one "Lens" model ourselves once, ship it. Worth it if sherpa's open vocabulary proves noisy. |
| openWakeWord | Code Apache 2.0, **pre-trained models CC BY-NC-SA** | Needs training | Light; ~0.5 false accepts per hour target | Licence on bundled models rules it out; superseded by LiveKit's results. |
| microWakeWord (Home Assistant) | Apache 2.0 | Needs training | Built for ESP32 microcontrollers | Possible, but tooling targets devices, not Windows. |
| Porcupine (Picovoice) | Proprietary; free keys stopped working after 30 June 2026 | No training | Excellent | **Rejected** (already in VOICE_RESEARCH.md). |
| Today's Lens: energy meter + Whisper + text match | MIT (whisper.cpp) | Any phrase | One Whisper run per speech segment; false wakes unmeasured | Keep only as the second check, not the first. |

**Lesson:** a two-stage design is how phones do it. A tiny detector runs all the time on 10 ms frames and does
nothing but say "maybe Lens". Only then does the bigger recogniser wake, read the last second of audio from a small
in-memory ring, and confirm.

### 4.2 Speech recognition (what was said)

| Model | Licence | Streaming | Accuracy (Open ASR average WER) | Notes |
|---|---|---|---|---|
| Whisper (whisper.cpp), base.en today | MIT | No (30 s windows) | large-v3 ≈ 7.4%; base.en much worse | What Lens ships. Great for dictation and accents; slow to give partials. |
| **Moonshine v2 streaming** (Tiny 34M, Small 123M, Medium 245M) | MIT | **Yes** (80 ms lookahead) | Tiny 12.0%, Small 7.8%, Medium 6.7% | English only. Built for short commands on small CPUs; the authors report it matches models 4× its size at 3–8× the speed. ONNX exports exist; sherpa-onnx can run Moonshine. |
| NVIDIA Nemotron Speech Streaming EN 0.6B | OpenMDW (open) | Yes (80 ms – 1.1 s chunks) | 6.9% streaming | Bigger (~600 MB INT8); runs on CPU via sherpa-onnx. |
| NVIDIA Parakeet TDT 0.6B v3 | CC BY 4.0 | No (batch) | 6.3%, 25 languages | Extremely fast batch model; ~680 MB INT8. A good "final pass" for non-English later. |
| Vosk small | Apache 2.0 | Yes | Weaker on free speech | Already noted as an alternative. |

**Lesson:** for "Lens, define ephemeral" the right tool is a small streaming model (Moonshine Small through
sherpa-onnx): words arrive while you're still talking, so the answer can start when you stop. Whisper stays for
dictation and as an accuracy fallback. One runtime (sherpa-onnx) then covers wake word, streaming recognition and
voice output (it also runs Kokoro), so Lens adds one native library instead of three.

### 4.3 Voice output

| Engine | Licence | Notes |
|---|---|---|
| Windows voices (SAPI, today) | Built in | Instant, robotic. Keep as the default and fallback. |
| **Kokoro 82M** | Apache 2.0 (weights) | Natural voices, 8 languages and 54 voices in v1.0; small enough for CPU; runs in sherpa-onnx. An optional download. |
| Piper | The maintained fork moved to GPL-3.0 | Avoid bundling for licence reasons. |

### 4.4 Answer sources (instant, free, no account)

| Need | Source | Cost |
|---|---|---|
| Sums, units, dates, time zones | `ai/calc.rs` (exists) plus a small time-zone table | On this PC, under 1 ms |
| Dictionary | **Open English WordNet** (CC BY 4.0) bundled as a small SQLite file, with Wiktionary's REST definition endpoint for words it lacks | On this PC, under 5 ms; web only on a miss |
| "What is / who is" | Wikipedia's REST page summary (one call, returns a short extract and an image) | One request, typically 100–300 ms |
| "Google X" / search | DuckDuckGo's JavaScript-free results page and Wikipedia search (already in `magic_search.rs`), or open the person's own engine in Lens Browser | One request |
| Weather | Open-Meteo (free, no key) | One request |
| Explain more, compare, "why" | The person's chosen model (local or cloud), given the fetched snippets so it answers from sources | Streams; first words in about a second on a good local model |

Wikimedia asks for a descriptive User-Agent and modest request rates; Lens sends one request per spoken question,
so it stays far inside that. No source needs a key, an account or a server of ours.

## 5. Recommendations (the clever part)

### 5.1 Two-stage wake word: "Lens, …"

1. **Stage 1, always on:** sherpa-onnx keyword spotting listens for "Lens" (and "Hey Lens") on 10 ms frames. Target
   under 2% of one CPU core. Audio lives only in a 2-second ring in memory that is overwritten continuously; nothing
   is written to disk, ever.
2. **Stage 2, on a hit:** the streaming recogniser reads the ring from just before "Lens" and keeps listening. Lens
   only reacts if what follows is shaped like a command or a question within about 1.5 s. "My camera lens is dirty"
   wakes stage 2 for a moment, finds no command, and is dropped without anything appearing on screen.
3. **What you see:** nothing until stage 2 is sure. Then the Dock morphs as it does today, so a false wake is
   invisible and a real one feels instant.

This keeps Campton's exact phrase, "Lens, …", instead of forcing "Hey Lens". One syllable is harder for a detector
than two, and stage 2 is what makes it safe.

### 5.2 Privacy options (one page, plain words)

- **How Lens hears you:** Off · Hold a key (default when voice is on) · Say "Lens" · Both.
- **When "Lens" listens:** always · only while I'm at the PC (pauses after 5 minutes idle and when locked) · on a
  schedule. Always pauses during calls (mic in use by another app, which `winops.rs` already detects), in full-screen
  games, and on battery saver.
- **Answers can use the web:** yes · ask each time · never (on-PC answers only).
- **A visible mic dot** on the Top Bar whenever stage 2 is listening, and a "Stop listening" voice phrase and key.
- **Wake history:** a list of times Lens woke and what it heard after "Lens" (text only, kept for 24 hours, one
  Clear button), so people can see false wakes and turn sensitivity down. No audio is ever kept.
- **Sensitivity:** a three-step slider (fewer false wakes · balanced · hears me from across the room).

### 5.3 The setup step (optional)

A "Talk to Lens" slide in setup, skippable, also reachable from Settings › Voice. It reuses the
[voice-setup.md](voice-setup.md) flow and adds:

1. One download line listing everything (wake model ~3 MB, Moonshine Small ~120 MB, optional natural voice ~90 MB),
   checked against pinned SHA-256s like today.
2. "Say 'Lens, what time is it?' three times." Lens learns the right threshold for this mic and room (no training,
   just calibration) and shows a green tick for each.
3. The privacy choices from §5.2, with the safest options pre-picked.

### 5.4 Shockingly quick: the latency budget

Goal: **the answer is on screen within 300 ms of the end of speech** for on-PC answers, and **within 700 ms** for web
answers. Tricks, in order of payoff:

1. **Streaming recognition** (Moonshine via sherpa-onnx). Words are ready as you speak, so there's no end-of-speech
   recognition pass.
2. **Smart end-of-speech.** Today Lens waits 280 ms of silence. With a phrase that's clearly complete ("define
   ephemeral") it can fire at ~150 ms; with one that's clearly unfinished ("what is the") it waits longer. The
   existing early-fire rules in `voice/early.rs` already do half of this.
3. **Guess early, show late.** As soon as a partial reads "define ephem…", Lens looks up the dictionary; "what is a
   mon…" fires the Wikipedia request. If the final words differ, the guess is thrown away. Network results are often
   back before you stop talking.
4. **Warm everything on stage 1.** The moment "Lens" is detected, Lens opens a connection to the likely hosts and
   wakes the model, so the first request skips the handshake.
5. **Fastest source wins.** On-PC answers race web answers; the first good one is shown, and a richer one can
   replace it quietly.
6. **Speak the first sentence first.** The answer card shows text at once; speech starts with the first sentence while
   the rest is prepared. With a model, its first sentence goes to the voice as soon as it streams.
7. **Cache.** Recent definitions and summaries are kept on disk (text only) for a week, so a repeat is instant.

### 5.5 What Lens answers, and how it looks

An **answer router** (pure Rust, tested with a phrase table like the existing 158-phrase one) sorts every question:

| You say | Lens does | Shows |
|---|---|---|
| "Lens, what's 18% of 240" / "in euros" / "time in Tokyo" | On-PC calculator and clock | The answer in the Dock chip, spoken in one line |
| "Lens, define ephemeral" / "spell necessary" / "synonym for quick" | WordNet on this PC, Wiktionary on a miss | A small card above the Dock: word, pronunciation, two senses, an example |
| "Lens, what's a monad" / "who was Ada Lovelace" | Wikipedia summary, then the person's model if they asked for more | A card with three sentences, the source, and "Tell me more" |
| "Lens, google flights to Lisbon" / "search for…" | DuckDuckGo results in the card, or opens their own engine in Lens Browser | Top three results with real site icons, and "Open all results" |
| "Lens, explain that simpler" / "why" | Their chosen model, given the previous answer | Opens conversation mode (already built) |
| "Lens, dark mode" | Today's command grammar, unchanged | Today's chip and Undo |

The card follows DESIGN.md: it grows from the Dock with the spring open, sits on the Dock's finish, one source line in
monospace ("From Wikipedia" / "From this PC"), Esc or "thanks" closes it. Reduced motion shows it at once.

### 5.6 How it fits Lens Magic

Local-first: wake word, recognition, dictionary, calculator and voice output all run on this PC. Only the questions
that need the web go out, only to the named host, and the person can say never. Any model: "tell me more" uses
whatever model they picked in Lens Magic, local or cloud, and works with none (the router covers most questions
without a model). No telemetry: nothing about wakes, questions or answers leaves the PC except the lookup itself.

## 6. Gaps filled

- **No AI connected:** the router answers sums, words, facts and searches without a model. Only "explain" needs one,
  and it says how to connect one.
- **Multi-display:** the answer card appears on the Dock of the display the mouse is on (app/invoker.rs rule).
- **Typing instead:** every answer type works typed in Command and in the Search bubble ("define ephemeral"), so
  people who never talk still get it.
- **Languages:** wake word and Moonshine are English first. Non-English falls back to Whisper (multilingual models)
  and keeps "Lens" as the wake word. Parakeet v3 (25 languages) is a later option.
- **Noise and echo:** Lens's own voice raises the threshold (already built for barge-in).
- **Accessibility:** answers are also text; every card is reachable by keyboard; screen readers get the answer as a
  live region.
- **Download size:** about 125 MB on top of nothing (wake model and Moonshine Small), or keep Whisper only and skip
  streaming. Said up front.
- **CI:** all pure logic (router, wake-history store, latency guesser, privacy rules) is unit-tested on Linux. Audio
  and models are never in CI; a manual Windows bench measures real numbers (DESIGN.md §9.6).

## 7. Waves

| Wave | Ships | Done when |
|---|---|---|
| **1. Instant answers** ✓ built (PR 30) | Answer router; WordNet dictionary; Wikipedia summaries; "google this" card; Open-Meteo weather; answer card above the Dock; works typed in Command and Search too; "Answers can use the web" setting. Uses today's Whisper. | "Lens, define ephemeral" and "Lens, what's a monad" show a card in under a second on CAMPTOP, and typed in Command too. |
| **2. Real wake word** ✓ built (PR 30) | sherpa-onnx in the Rust backend (loaded at run time, not linked); two-stage "Lens"; privacy page (§5.2); wake history; setup step with calibration. | One hour of normal room audio with the TV on gives at most one visible false wake; idle CPU under 2%. |
| **3. Streaming speed** | Moonshine streaming as the command and question recogniser; smart end-of-speech; guess-early lookups; warm-on-wake. Whisper stays for dictation. | p50 under 300 ms from end of speech to card for on-PC answers on CAMPTOP. |
| **4. A voice worth hearing** | Optional Kokoro voice; first-sentence-first speech; voice picker. | Campton picks a voice they'd keep on. |

Each wave is one PR, its own tests in `src-tauri` and `src/__tests__`, the `ready` label only for the Windows e2e
run at the end.

## 8. Decisions

| Date | Question | Answer |
|---|---|---|
| 2026-12-03 | Wake phrase: "Lens" (Campton's words) or "Hey Lens"? | Recommended: "Lens", made safe by the two-stage check. Both are accepted. **Open** until Campton objects. |
| 2026-12-03 | Which wave first? | **Decided by Campton: both together** (Waves 1 and 2 in one PR). |
| 2026-12-03 | Can answers use the web by default? | Recommended: yes, for questions only, with the source shown on every card and "never" one tap away. **Open**. |
| 2026-12-03 | Engine runtime | sherpa-onnx (Apache 2.0) for the wake word, downloaded on request and loaded at run time so Lens's own build and CI don't change. Streaming recognition and Kokoro can reuse the same library in Waves 3–4. |
| 2026-12-03 | Dictionary | Wiktionary's REST definitions (one request) instead of a bundled WordNet for now: no 30 MB in the installer. An offline pack stays an option. Synonyms from Datamuse. |
| 2026-12-03 | "What's the weather" with no city | Uses "Your city" on the Voice page; Lens doesn't guess a location. °F by default for US places, °C elsewhere, or the person's pick. |

## 9. Study log

- 2026-12-03: Campton's ask captured; research on wake engines, streaming recognition, voice output and free answer
  sources; plan written.
- 2026-12-03: Campton chose "both together". Built in PR 30: answer router and lookups, the answer card and the same
  card in Command, the detector with its gate, "while I'm at the PC" pause, wake history, Voice settings and setup's
  "Hey Lens" step. Details and the contract in [docs/VOICE.md](../VOICE.md) › "The "Lens" detector and instant answers".

## 10. Proof

Research numbers come from the projects' own pages (sherpa-onnx docs, LiveKit wakeword README, Moonshine model card,
Kokoro model card) and a vendor comparison for Parakeet and Nemotron.

Checked in the cloud sandbox (PR 30):

- **The detector on synthetic speech** (`tools/voice/kws-check.py`, Piper voice): "Lens, open Notepad", "Hey Lens,
  what is a monad?", "Lens, define ephemeral", "Lens, what's the weather in Paris?" all woke it at "balanced";
  "Let's meet at the station at ten" and "I need to make a list of things" didn't. "My camera lens is dirty" fired
  1.5 s in, so the gate kept it shut. "The lenses on these glasses are scratched" opened the gate; stage two turns it
  away (no "Lens" at the start). "Fewer false wakes" missed "Lens, open Notepad", so it is a real trade-off.
- **Cost:** about 90–150 ms of CPU per 3.2–4.5 s of speech on one thread.
- **The Rust loader against the real sherpa-onnx 2.0.3 library** (`cargo test kws_on_real_audio -- --ignored`, Linux
  build of the same C API): same results as above, so the struct layout matches.
- **Unit tests:** answer phrase table, parsers for every source, gate, history, download finder, card placement,
  wake pause; `bun test` for the card view, Command's lookup filter and setup's ticks. Full `cargo test --lib`:
  1648 passed.

Not checked yet: a real microphone and room on CAMPTOP (false wakes over an hour, idle CPU), the Windows build of the
loader (`LoadLibraryExW` with the altered search path), the download and unpack with curl.exe and tar.exe, and the
answer card window's placement on a real Dock.
