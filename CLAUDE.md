# Notes for Claude sessions working on Lens

Read before changing anything:

- [`docs/brain/IDENTITY.md`](docs/brain/IDENTITY.md): what Lens stands for. It wins any conflict.
- [`DESIGN.md`](DESIGN.md): how Lens looks, moves and behaves. §8 is the check before you ship, §9 the quality gate.
- [`docs/VOICE_AND_STYLE.md`](docs/VOICE_AND_STYLE.md): how Lens sounds and the style every page keeps.
- [`docs/BEAUTY_STANDARDS.md`](docs/BEAUTY_STANDARDS.md): the bar for anything Lens draws (wallpapers, looks, 3D scenes, finishes).
- [`AGENTS.md`](AGENTS.md): the binding safety contract for agents and automation.
- [`CAMPTON_PHILOSOPHY.md`](CAMPTON_PHILOSOPHY.md): Campton's philosophy and workflow across all their products, including the study plan rule (every suggested feature gets `docs/plans/<feature>.md`).
- [`LENS_FOR_AGENTS.md`](LENS_FOR_AGENTS.md): everything Lens does, written for agents. Lens Magic and MCP clients guide people from it.

## Every change that touches words or screens

1. Read `docs/VOICE_AND_STYLE.md` (at least §2, §3 and §6) before writing copy or UI.
2. Follow its change flow (§10): research and plan for new surfaces, design iterations with before/after screenshots, copy last.
3. Before opening the PR, run the `lens-voice` agent (`.claude/agents/lens-voice.md`) on your diff and apply its fixes, and run `bun run lint:voice`.
4. Say in the PR body: "Voice check: pass" or what was left and why.

Never describe Lens's AI as "an AI beside the page that asks before it acts" or anything like it. Lead with what the person gets; call the helper Lens.

## Working in this repo

- Commit as the CamptonsWorld identity (noreply email), never the PC's global git identity.
- Keep CI frugal (DESIGN.md §9.6): targeted tests, heavy Windows runs only with the `ready` label.
