# Handoff: Lens films

**Where:** `tools/media/films` on branch `claude/project-thread-8yzpr2` (LensUI). Plan: `docs/plans/commercials.md`.
**State (2026-12-07):** film 1 ("Lens" hero, ~38 s, 8 scenes) builds and renders. Preview:
`/mnt/project-files/commercials/lens-hero-preview.mp4` (+ .gif).

**Run:** `npm install`, then `npm run stills` / `npm run preview` / `npm run studio`. In the cloud the
scripts use `/opt/pw-browsers` Chromium (`scripts/browser.mjs`); on a PC Remotion fetches its own.

**Assets:** repo clips are copied from `docs/media` by `scripts/assets.mjs` (git-ignored `public/media`).
Non-repo assets are committed in `public/lens` (orb png + billow, Nunito, galaxy clip from PR 100's
thread, Studio and Magic flyout stills).

**Next:** Campton's notes on words and pacing; then waves 3–6 in the plan.
