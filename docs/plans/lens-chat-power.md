# Lens chat that does what it says (study plan)

Campton, 2026-12-07 (verbatim): "ensure that lens chat is fully functional, can do what it says and impress, easy hitch with their own a.i to power it and giving that access over browser and computer too if we can to be imporessive and standout within the browser"

## Audit (2026-12-07, code read, main f905751)

Really built: streamed answers with the conversation, @ tabs / files / History, skills (/summarise … /code /fix /review), Notes for Lens, /organise (plan, then Make folders), /export (no AI), projects, Files, page tasks (read, click, type, select, submit, navigate, search) with OK cards from Lens Core.

Gaps found:
1. "Ready" could be wrong: with the browser's own AI picked, the chat said ready while Lens Magic was off or set to Local only (cloud AI), and the first ask was refused with a settings error.
2. Tasks ran on the page hidden behind the chat tab: nothing to watch.
3. Tasks work on one page only: no opening, switching or reading across tabs.
4. No computer access from chat: every ask sent `allow_tools: false`, though Lens Magic has ~30 actions (apps, windows, sound, display, focus, notes) with never / ask / undo rules.
5. The free path needed a terminal (`ollama pull`).
6. Nothing had been tried with a real model: parity uses mock answers.

## Wave 1 (this PR)

- brain.ts: Magic off → `magic-off`, cloud AI under Local only → `local-only`. The set-up slides open on that AI's card, where Use turns the setting on (magicPatch, said under the button).
- A page task started from the chat tab brings the page to the front; OK cards float over it; the chat waits in its tab.
- Answers send `allow_tools: true`: Lens Magic's actions run under its own rules (low-impact steps run, others wait for an OK card, anything planned after reading a page waits too: ai/mod.rs scan_context). Steps show as rows in the chat while running and stay in the thread after. The same tool list carries Lens's control catalogue, so the chat's AI can also list, read, open and act in Lens Browser tabs (`lens_browser_tabs/read/navigate/act`, control/tools.rs), each gated by the catalogue's grants and cards: this covers gap 3.
- `ai_local_pull`: one click gets Lens's suggested model (qwen3:4b, about 2.5 GB) through Ollama on this PC (127.0.0.1 only), with progress.

## Wave 2

- Check on CAMPTOP that the tab tools and PC actions read well in the chat rows (summaries, cards) with a real model.
- Real-model run on CAMPTOP: every claim on the chat page, with the person's own key or Ollama. Screens of each.
- Undo for PC steps in the chat row where Lens Core keeps one.
