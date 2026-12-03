# Handoff: Lens Voice

_Last updated 3 December 2026. Keep this current; a new session should be able to pick up from here alone._

## State

- **Phase:** research and plan done; no code yet.
- **Plan:** [docs/plans/lens-voice.md](../plans/lens-voice.md) (the ask, research, recommendations, waves, open decisions).
- **Branch:** `claude/project-thread-os13nd` on CamptonsWorld/LensUI (plan + this file only).
- **Waiting on:** Campton's choice of the first wave (decision card in the "Build Lens Voice" thread). Recommended
  is Wave 1, instant answers.

## Next steps (Wave 1, instant answers)

1. `src-tauri/src/voice/answers.rs` (new): pure answer router. Input: cleaned transcript. Output:
   `Calc | Define{word} | Summary{topic} | Search{query} | Weather{place} | Explain | NotAQuestion`. Phrase table tests
   like `grammar.rs`'s 158-phrase table.
2. Hook it in `voice/grammar.rs` before the `Ask` fallback (line ~409) and in `voice_run_text`, so typed and spoken go
   the same way.
3. Dictionary: bundle Open English WordNet (CC BY 4.0) as a small SQLite (check size; strip to lemmas, senses,
   examples). Wiktionary REST on a miss.
4. Fetchers: reuse `magic_search.rs` (DuckDuckGo html, Wikipedia search) and add the Wikipedia page-summary call
   through the same `magic_waves::widgets::fetch_checked` path (https only, fixed host, limits, stub in debug).
5. Answer card above the Dock: reuse the voice morph chip / confirm-card placement in `src/dock/voice/VoiceDock.tsx`.
6. Setting "Answers can use the web" in `voice.json` (`voice/config.rs`), default yes for questions.
7. Update `LENS_FOR_AGENTS.md`, `docs/VOICE.md`, run `lens-voice` agent and `bun run lint:voice`; PR says "Voice check".

## Things to know

- Voice already has a lot: read `docs/VOICE.md` first. Wake mode today = energy VAD + Whisper per segment + text
  match (`voice/state.rs`, `grammar.rs`).
- Nothing about audio or models can run in CI or the cloud sandbox; the real latency bench is a manual Windows run.
- CI must stay frugal (DESIGN.md §9.6): unit tests only; `ready` label for the Windows e2e at the very end.
- Commit as `CamptonsWorld <14542623+CamptonsWorld@users.noreply.github.com>`.
- A copy of this file and the plan is on Campton's PC at `C:\Users\campw\Desktop\LensUI-handoff\lens-voice\`.
