# Handoff: Lens films

**Where:** `tools/media/films` on branch `claude/project-thread-8yzpr2` (LensUI), PR 113. Plan: `docs/plans/commercials.md`.
**State (2026-12-07):** round 4. Five full-screen cuts in `src/cut` (tour, blocks, dock-themes,
browser, vertical) plus the older hero film. Previews: `/mnt/project-files/commercials/` (newest file
names win: `lens-cut-<id>-v4.mp4`).

**Run:** `npm install`, then `npm run sheet` (contact sheets), `npm run preview -- cut:<id>`, `npm run studio`.
In the cloud the scripts use `/opt/pw-browsers` Chromium (`scripts/browser.mjs`); on a PC Remotion fetches its own.

**Assets:** `npm run shoot` draws Dock styles and desks from the real frontend into `public/shots`
(run the robust, parity and backdrop builds first). Browser close-ups come from
`tools/parity/browser/shoot.mjs`; the Lens docs shot from PR 83. Store app screenshots in
`public/apps` come from the catalog. Galaxy clip in `public/lens` until PR 100 merges.

**Next:** Campton's pick of a lead cut and the line under the logo; swap in the photoreal city
wallpaper when its thread lands; music.
