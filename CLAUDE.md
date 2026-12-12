# Notes for Claude sessions working on Lens

Lens is "the everything open-source desktop" for Windows 10 and 11: its own Dock, Top Bar, launcher, Settings, Lens Browser, Lens Magic, Voice, Lens Mobile and Backdrop Lab, on top of Explorer, in one design language. Tauri v2 (Rust in `src-tauri/`, React 19 + TypeScript in `src/`, built and tested with bun). MIT, beta, made by Campton.

## Read before changing anything

The living docs, in the order they win a conflict:

| Doc | What it decides |
|---|---|
| [`docs/brain/IDENTITY.md`](docs/brain/IDENTITY.md) | What Lens stands for: mission, promises, naming, the look on one page. It wins any conflict. |
| [`AGENTS.md`](AGENTS.md) | The binding safety contract for agents, MCP clients and automation. |
| [`DESIGN.md`](DESIGN.md) | How Lens looks, moves and behaves. §1 principles decide anything unspecified; §8 is the check before you ship, §9 the quality gate. |
| [`docs/VOICE_AND_STYLE.md`](docs/VOICE_AND_STYLE.md) | How Lens sounds and the style every page keeps. |
| [`CAMPTON_PHILOSOPHY.md`](CAMPTON_PHILOSOPHY.md) | Campton's philosophy and workflow across all their products, including the study plan rule. |
| [`LENS_FOR_AGENTS.md`](LENS_FOR_AGENTS.md) | Everything Lens does, written for agents. Lens Magic and MCP clients guide people from it. |
| [`docs/SAFETY_PROTOCOL.md`](docs/SAFETY_PROTOCOL.md) | The six safety segments: what each part owns, the start and quit order, and what happens however Lens ends. With [`docs/FAILSAFE.md`](docs/FAILSAFE.md) it decides any change to start-up, Quit or the guardian. |
| [`docs/brain/`](docs/brain/README.md) | The fastest way to understand `main`: architecture, features, bugs, flows, scope. [`docs/brain/DOCS.md`](docs/brain/DOCS.md) maps every doc in the repo and says which are living, reference or history. |

When two docs disagree, fix the lower one in the same PR.

## Rules for every change

1. **Study plan first.** Every feature Campton suggests gets `docs/plans/<feature>.md` before code, and it stays current until the feature is live (CAMPTON_PHILOSOPHY §12).
2. **Simple first, depth on demand.** A new setting goes in Simple only if most people need it on day one; everything else sits under **More options** on the same page (DESIGN §4.3).
3. **Hidden stays hidden, with a way back.** Anything a person hides or dismisses stays hidden across restarts and remounts, and has a findable way back (DESIGN P12).
4. **Reversible.** A new change to Windows adds its undo to `win_uninstall::remove_all_lens_changes` in the same PR (AGENTS §3).
5. **Not ready means not shown.** A feature that isn't finished and tested hides behind a build flag, as Pets does (`LENS_PETS=1`, `src/features.ts`, `docs/plans/pets.md` §7.3). Don't re-expose a hidden feature in other work.
6. **Docs move with the code.** A change that sets a new rule updates the living doc that owns it. A change to what Lens can do updates `LENS_FOR_AGENTS.md` and the feature's doc in the same PR.

## Every change that touches words or screens

1. Read `docs/VOICE_AND_STYLE.md` (at least §2, §3 and §6) before writing copy or UI.
2. Follow its change flow (§10): research and plan for new surfaces, design iterations with before/after screenshots, copy last.
3. Before opening the PR, run the `lens-voice` agent (`.claude/agents/lens-voice.md`) on your diff and apply its fixes, and run `bun run lint:voice`.
4. Say in the PR body: "Voice check: pass" or what was left and why.

Never describe Lens's AI as "an AI beside the page that asks before it acts" or anything like it. Lead with what the person gets; call the helper Lens.

## Working in this repo

- The canonical repo is `CamptonsWorld/LensUI`. The old `orionopenwow/LensUI` is frozen: never push or merge there.
- Commit as the CamptonsWorld identity (`14542623+CamptonsWorld@users.noreply.github.com`), never the PC's global git identity. PRs are opened under CamptonsWorld.
- Keep CI frugal (DESIGN §9.6): targeted tests, heavy Windows runs only with the `ready` label.
- Generated files conflict on merge: take either side and regenerate. IPC types: `python3 tools/gen-types/gen_types.py`. Guide index: `node tools/guide/build-index.mjs` (top-level `docs/*.md` feeds in-app Help, so rerun it after changing those). Brain inventories: `node tools/brain/refresh.mjs`.
- Campton runs Lens Live ([docs/plans/lens-live.md](docs/plans/lens-live.md)): a push to the current release branch shows up in Campton's Lens within a minute. Push only work that is ready to use.
- On Campton's PC, build worktrees with `CARGO_TARGET_DIR=%USERPROFILE%\.lens-target` (one shared Rust build folder; only folders that make a Lens exe keep their own `src-tauri\target`), and remove your worktree once its work lands. `tools/dev/rust-cleanup.ps1` clears the rest (docs/plans/lens-live.md §7).
- Merges, tags, releases and anything published need Campton's yes. Don't restart the running Lens on Campton's PC without asking.
