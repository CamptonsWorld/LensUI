# Handoff: Lens Voice

_Last updated 3 December 2026. Keep this current; a new session should be able to pick up from here alone._

## State

- **Built, not yet run on a real PC:** Waves 1 and 2 of [docs/plans/lens-voice.md](../plans/lens-voice.md) (Campton chose
  "both together"): instant answers and the always-on "Lens" detector.
- **PR:** CamptonsWorld/LensUI PR 30, branch `claude/project-thread-os13nd`.
- **Voice check:** pass (lens-voice agent fixes applied, `lint:voice` clean). Rust 1648 and bun 2229 tests pass.
- **Contract and how it works:** [docs/VOICE.md](../VOICE.md) › "The "Lens" detector and instant answers".

## Map

| Piece | File |
|---|---|
| Answer router (pure, phrase table) | `src-tauri/src/voice/answers.rs` |
| Lookups: Wiktionary, Wikipedia, DuckDuckGo, Datamuse, Open-Meteo | `src-tauri/src/voice/lookup.rs` |
| Detector: sherpa-onnx C API via libloading, gate, wake history, pinned downloads | `src-tauri/src/voice/wake.rs` |
| Wiring: gate in `on_frame` / `StopAndRecognise` / partials, `run_answer`, `lookup_typed`, `show_answer_window` | `src-tauri/src/voice/mod.rs` |
| "Only while I'm at the PC" pause | `voice/safety.rs` (`wake_pause_reason_when`, `AWAY_MS`), `winops::env().idle_ms` |
| Shared pinned downloader | `src-tauri/src/media/setup.rs::fetch_pinned` |
| Commands | `src-tauri/src/commands/voice.rs` (`voice_lookup`, `voice_detector_*`, `voice_wake_history*`, `voice_show_answer`) |
| Answer card + window | `src/voice/AnswerCard.tsx/.css`, `src/voice/answerState.ts`, `src/surfaces/VoiceAnswerSurface.tsx`, `voiceanswer` in `tauri.conf.json` + capabilities |
| Command palette card | `src/surfaces/CommandPaletteSurface.tsx` (`typedAnswer`) |
| Settings | `src/components/VoiceWakeAnswers.tsx` (mounted in `VoiceCard.tsx`) |
| Setup step | `src/components/VoiceSetup.tsx` (`wake` step), `src/voice/setupFlow.ts` (`calibration`) |
| Detector check script | `tools/voice/kws-check.py` |

## Next steps

1. **Real-PC test on CAMPTOP** (needs Campton or a Remote Control thread): turn on voice with the wake phrase, press
   Download for the detector, say "Hey Lens" three times in setup, then "Lens, define ephemeral", "Lens, who was Ada
   Lovelace", "Lens, google flights to Lisbon", "Lens, weather in Paris". Leave it on for an hour with talk or TV and
   read the wake history. Check Task Manager CPU while idle.
2. If the Windows CI build flags the loader (`libloading::os::windows::Library::load_with_flags`), fix there; it
   wasn't compiled for Windows in the cloud (no MSVC for `ring`).
3. Wave 3 (streaming speed: Moonshine through the same sherpa-onnx library, smart end-of-speech, guess-early lookups)
   and Wave 4 (optional Kokoro voice) per the plan.

## Things to know

- Voice already had a lot: read `docs/VOICE.md` first.
- Nothing about audio or models can run in CI; the detector check is `cargo test kws_on_real_audio -- --ignored` with
  the env vars in `wake.rs`.
- CI must stay frugal (DESIGN.md §9.6): unit tests; `ready` label only for the Windows e2e at the very end.
- Commit as `CamptonsWorld <14542623+CamptonsWorld@users.noreply.github.com>`.
- Copies of the plan, this file and `lens-voice.bundle` (all branch commits up to 622a1a9) are on Campton's PC in
  `C:\Users\campw\Desktop\LensUI-handoff\lens-voice\`. To get the code with no cloud: in `Desktop\LensUI`, run
  `git fetch ..\LensUI-handoff\lens-voice\lens-voice.bundle claude/project-thread-os13nd:lens-voice` then `git checkout lens-voice`.
- Weekly limits are tight (Campton, 3 Dec): keep this file current after every step and prefer work on the PC over long cloud runs.
