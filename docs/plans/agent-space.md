# Lens Magic's Agent Space: study and plan

> Campton's rule: every feature like this keeps a study and plan section in a .md, kept up to date.
> This is that file for the Agent Space, its harness, the Workroom skin and living notes. Update the
> **Status** table and **Waves** in the same PR as any change to `src/lensmagic/agent/`.

Requested 2026-12-03 by Campton: learn from Flint (TribeCode's built-in helper) and use him as the
design source for Lens Magic; give the agentic AI a sleek, contained space instead of something loose
and scattered over the page with the wrong font; offer TribeCode's office space as a customisation;
add optional living context; build it bottom up, in waves.

## Status

| Piece | Where | State |
|---|---|---|
| Harness (one run model for desktop, routine and browser runs) | `src/lensmagic/agent/harness.ts` | Built, tested (`agentSpace.test.ts`) |
| Presence event for pets and the orb | `src/lensmagic/agent/presence.ts` (`lens-magic:presence`) | Built; contract agreed with `src/pets` |
| Agent Space panel | `src/lensmagic/agent/AgentSpace.tsx`, `agentSpace.css` | Built |
| Workroom skin (the office option) | `src/lensmagic/agent/workroom.ts`, `data-as-skin="workroom"` | Built; the person's pet takes the helper's seat (`workroomPet.ts`, poses via `PET_POSE_FOR`) |
| In the Lens Magic flyout | Routines run in the Agent Space (`LensMagicSurface.tsx`) | Built |
| Teach me as I go | `teachFor()` lines per desktop tool, chip in the panel | Built |
| Living notes (off by default) | `src-tauri/src/ai/living.rs`, Settings › Lens Magic | Built |
| In Lens Browser chats | `AgentPanel` renders each run with steps as one `AgentSpace` (`fromBrowser`, split per turn); answers, result cards, injection notes, Take over and Retry ride in `extra`; the approval sits in the panel while the chat is in front and floats over the page only while it is away | Built (wave 3) |
| Desktop asks run in place (not handed to Command) | flyout `askHere()` with `surfaceApi` `useAiRequest` + `fromSurface`; Open in Command (which now takes the finished run along, `src/command/handover.ts`) and Clear after a run; a finished run, its answer and its Undo stay for 10 minutes when the flyout is closed and opened again; Claude through its own app, or Magic switched off, still go to Command | Built (Campton chose it, 2026-12-03) |
| Undo wired to Lens Control | `ai/tools.rs` results carry `undo_id`; panel calls `control_undo` | Built in 0.7.6 (`control/undo.rs`, `lensmagic/agent/useRunUndo.ts`); a step with no record shows no Undo |
| Keep this in mind? | `notesSuggest.ts` (rules only) + `KeepInMind.tsx`, under a finished ask while living notes are on; Add saves one line, Undo takes it back | Built (Campton chose it, 2026-12-03) |
| Skin picker in Settings | Settings › Lens Magic › Make it yours › How Lens shows its work (`ai.agent_skin`, default Matte) | Built |

Gallery: `node tools/parity/agentspace/build.mjs && node tools/parity/agentspace/shoot.mjs` renders
every phase in both skins, dark and light, and fails on a missing part or overflow.

## 1. What we learned from Flint

Full notes from the study of `TribeCode` (paths there): Flint is not a model. He is a rules-first
helper with optional model levels stacked on top, and every model's output is turned back into the
same commands the rules run.

| Flint does | Where in TribeCode | What Lens Magic takes from it |
|---|---|---|
| Rules first, models only choose commands, output re-checked before it runs | `app/ui/flintnlu.js`, `app/ui/flintllm.js` `validate` | Lens already has this shape (offline intent engine, tool registry, safety gate). The harness never runs or approves anything; it only reads the run. |
| A NEVER list and a CONFIRM-as-a-button list | `flintllm.js` | Lens's risk levels (`low` / `confirm` / `blocked`) map onto the panel: a confirm step becomes the one "Needs your OK" card; blocked steps show as Skipped with the reason. |
| Every reply says who answered and where the words went | `server/flint.js`, level badge | `AgentRun.by` and the `privacy` line ("Answered by Ollama · llama3.2. Stayed on this PC") under every finished run. |
| One chat component, many places | `TribeFlint.mount(el, { ctx })` | One `AgentSpace` for the flyout, Lens Browser chats and later Command. Nothing else draws an agent's work. |
| Goals become a plan you can skip, stop and undo; several steps undo together | `flintplan.js`, `flintlocal.js` 25-step stack | Steps list with state glyphs, Pause / Go on / Stop always in the header, Undo per step and Undo all. |
| One clarifying question with tappable answers | `clarify` in `flintlocal.js` | The steer box ("Change the plan, or add a detail") while a run is live; later, tappable answers (Wave 6). |
| Honest "this one needs an AI", free ways out first | `app/ui/aiboost.js` | Already in Lens's Connect AI sheet; the panel shows the plain error instead of pretending. |
| Teaching: Show me opens the real control; teach in the person's style | `flintlessons.js`, `flintmem.js` | Teach me as I go: each step says how to do it by hand (Win + ←, the Top Bar's Quick settings…). |
| The flier follows the work, never blocks clicks, waits ~380 ms so the move reads, jumps under reduced motion | `flintfly.js` | Presence event so the orb, a pet or the Workroom helper follows the run; motion is CSS only and stops under reduced motion. |
| Restraint: a greeting at most daily, back off after two dismissals | `flintgreet.js` | The panel only exists while a run does. No idle chatter, no badges. |
| Office: characters show real state; a raised hand means "needs your OK" | `app/ui/officespace.js`, `officespace-art.js` | The Workroom skin: Magic's helper types while acting, raises a hand when waiting, shows a check when done. |
| Customisation stored as data | `officelooks-core.js` | Skins are a data attribute that changes paint, never layout. |
| Memory is visible, editable, scoped, local; TRIBE_CONTEXT.md rewritten only on change | `flintfacts.js`, `server/context.js` | Living notes: one file the person writes; Lens reads it only when on; never writes to it silently. |
| Proof of work timeline | `flintrun.js` TIMELINE.md | Planned: Save this run (Wave 7). |

Two things we deliberately do differently:

- **Material.** TribeCode bans glass; Campton asked for "glassmorphic flat matte". In Lens that means
  the existing matte plate: a solid base under a faint luminance step, hairline border, no blur,
  no glow, no gradients (DESIGN.md §2.1, §3.9). The panel is `--lens-bg-elevated` on the host's
  finish, so it reads as glass-like depth while staying readable over any wallpaper.
- **Memory.** Flint learns a person's style and facts. Lens Magic's brand says learning from the
  person is not the core, so living notes are written by the person, and Magic may only propose an
  addition that the person accepts.

## 2. The design

### 2.1 Anatomy (one column, top to bottom)

1. **Header.** The Lens orb (matte skin) or the Workroom strip (workroom skin); the goal (13/600, two
   lines max); one plain status line from `narrate()` ("Step 2 of 3: Snap VS Code to the right",
   "Needs your OK to go on" in amber); elapsed time in tabular numbers; Pause / Go on and Stop.
2. **Progress line.** 3 px track, accent fill on `transform: scaleX`, a slow drift while thinking.
3. **Steps.** A glyph tile per step (dashed circle up next, spinner working, hand needs you, check
   done in emerald, cross didn't work in rose, minus skipped), the label, a detail line, an optional
   teach line, Undo where the change can be taken back. The current step is washed and kept in view.
4. **Needs your OK.** One amber-edged card: kicker, the step, Not now and Allow (the one primary,
   heavy press). Hosts with their own approval (Lens Browser's hold-to-approve) pass it in instead.
5. **Answer.** Plain text, then "Answered by … . Stayed on this PC".
6. **Footer.** The steer box while live; Undo all after; the Teach me as I go chip.

### 2.2 Rules

- Contained: the panel is the only place an agent's work is drawn. No floating chips over the page,
  no second timeline. Lens Browser's floating OK card (`.lb-ok-float`) stays only while the chat is
  off screen, and it is the same approval.
- Lens fonts and sizes (§2.2), kit buttons with press weights (§5.2), no native tooltips.
- Colour is earned: accent on the progress fill and the one primary button; amber only on "needs
  you"; semantic colours only on glyphs.
- Motion: the panel opens on `--lens-ease-open` / `--lens-dur-open`, steps arrive on
  `--lens-dur-pop`, the OK card pops; transform and opacity only; all of it stops under reduced
  motion (`prefers-reduced-motion` and `data-motion="reduce"`). Guarded by `agentSpace.test.ts`.
- Skins change paint, never layout.

### 2.3 Skins

- **Matte** (default): the orb and the plate.
- **Workroom**: TribeCode's office space made small: a 128 × 36 pixel room (window, shelf, plant,
  desk, monitor) where Magic's helper sits. The monitor and the helper follow the presence state:
  lines scroll while acting, dots while thinking, an amber mark and a raised hand while waiting, an
  emerald check and a little bob when done, a rose cross on error. Four frames per pose are painted
  once to a canvas strip and slid with CSS `steps()` on transform, so nothing animates from
  JavaScript. "Workroom" because "Lens Office" is already the docs/sheets/slides suite
  (`docs/plans/office-0.6.md`).
- The person's pet takes the helper's seat when pets are on and one is chosen. The room is painted
  at 2 canvas pixels per room pixel so a 32 px pet fits by the chair, drawn by `drawPet` from
  `src/pets/art/render.ts` at whole-pixel size.

### 2.4 Presence (contract with pets)

`lens-magic:presence` carries `{ state: "idle" | "thinking" | "acting" | "waiting" | "done" | "error"; step?: string; at: number }`.
The host that owns a run passes `broadcast` to `AgentSpace` (one per window); duplicates are dropped.
Pets, the Top Bar orb and anything else listen to the Tauri event and never import the panel.

### 2.5 Living notes

A short note in the person's own words (`%APPDATA%\LensUI\living.md`, 8 KB cap) that Lens Magic reads
before it answers when **Keep my notes in mind** is on (off by default). It is named in the cloud
consent when it goes along, never written to the usage log, cleared by Clear notes (with Undo), and
Lens never adds to it without asking. Settings › Lens Magic › Living notes.

## 3. Waves

- **Wave 1 (done):** harness, presence, panel, gallery, tests.
- **Wave 2 (done):** Workroom skin; routines in the flyout run in the Agent Space; Teach me as I go;
  living notes.
- **Wave 3 (done):** Lens Browser chats use the Agent Space (`fromBrowser` is ready): replace AgentPanel's
  timeline in the `chatPanels` slot with the same `seed` / `onItems` / `floatOk` contract, once the
  layout PR merges.
- **Wave 4 (done):** desktop asks run in place in the flyout, with Open in Command as the way out.
  Still open: Command's own cards adopt the compact panel.
- **Wave 5 (done, 0.7.6):** Undo for real. Lens looks before and after a step and records what changed;
  the panel gets the undo id with the result ([conduct-lens.md](conduct-lens.md) §4).
- **Wave 6:** Flint's "did you mean" and one-question clarify as tappable chips in the steer area;
  "Make this a routine?" after the same ask twice (Flint's skills from repeats, opt-in).
- **Save as routine (built, 0.7.6, behind `LENS_SAVE_RUN`):** a finished ask becomes a routine
  ([conduct-lens.md](conduct-lens.md) §5).
- **Wave 7:** Export a run: a plain timeline (goal, each step, who answered, what changed) to a
  file, Flint's proof of work.
- **Wave 8 (done):** Settings › Lens Magic › Make it yours › How Lens shows its work: Matte or
  Workroom. With pets on and a pet chosen (`docs/plans/pets.md` D3), the pet sits in the Workroom:
  sit when idle, think, work while acting, ask when it needs you, happy when done, oops on error.

## 4. Gaps filled and open questions

Filled, beyond the ask:

- One run model for three different loops, so every surface tells the same story and pets can follow.
- Teach me as I go, so using Magic also teaches the desktop (Flint's best habit).
- "Who answered and where the words went" on every run, which backs the no-telemetry promise.
- Stop is always one click away, and Pause never lets anything happen in the background.

Campton's answers (2026-12-03, "your suggestion"): Matte stays the default and Workroom is the
opt-in look; desktop asks move into the Agent Space; Lens may suggest a line for living notes, only
as a card the person accepts. All three are built.

The questions as asked:

1. Should the Workroom be the default look for new installs, or stay an option under Matte?
2. Should desktop asks move from Lens Command into the flyout's Agent Space (Wave 4), or should
   Command stay the home of longer chats?
3. Living notes: should Magic be allowed to *suggest* an addition after a run ("Keep this in mind?"),
   always as a card you accept?

## 5. Hand-off (for the next session)

Read this section, then the Status table. Everything above is on main unless the table says otherwise.

- **Code map.** `src/lensmagic/agent/`: `harness.ts` (run model and adapters: `fromDesktop`,
  `fromSurface`, `fromBrowser`; `narrate`, `presenceOf`, teach lines, undoable tools),
  `AgentSpace.tsx` + `agentSpace.css` (the panel; header has Teach, Pause / Go on, Stop),
  `presence.ts` (`lens-magic:presence`, the pets' contract), `workroom.ts` (pixel strip, `ROOM_K` = 2,
  `PET_POSE_FOR`), `workroomPet.ts` (which pet sits in), `notesSuggest.ts` + `KeepInMind.tsx` (the
  living-notes suggestion). Hosts: `src/lensmagic/LensMagicSurface.tsx` (asks and routines). Settings:
  `AgentLook` and `LivingNotes` in `src/lensmagic/MagicStudio.tsx`. Rust: `ai/living.rs`,
  `AiConfig.living_context` and `AiConfig.agent_skin`.
- **Checks.** `bun test src/__tests__/agentSpace.test.ts src/__tests__/livingContext.test.ts`;
  gallery `node tools/parity/agentspace/build.mjs && node tools/parity/agentspace/shoot.mjs` (in the
  cloud set `ROBUST_PLAYWRIGHT=$(npm root -g)/playwright/index.mjs`); `cargo test --lib ai::living`.
- **Next, in order.** (1) Lens Browser chats are done (wave 3). (2) Undo for real is done (Wave 5). (3) Command's cards adopt the
  compact panel. (4) Did-you-mean and one-question clarify chips (Wave 6). (5) Save this run (Wave 7).
- **Don'ts.** Never let Lens write living notes without a tap. Never add a second place that draws an
  agent's steps (DESIGN.md §3.8). Skins change paint, never layout. Keep Matte the default.
- **Releases.** Merging to main does not ship by itself: the main-channel build is nightly or manual
  (DESIGN.md §9.6). Installed copies on the main channel pick it up through Restart to update.
