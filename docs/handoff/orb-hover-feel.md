# Handoff: Lens orb hover feel

Branch `claude/project-thread-nzhomd`. Plan and findings: `docs/plans/orb-hover-feel.md`.

State: fix done and pushed; `bun test src/__tests__/lens-cloud.test.ts` passes. Needs the `ready`
checks (visual goldens may move slightly only if a state hovers an orb), then merge.

Files: `src/styles/lens-cloud.css` (+ its exact copy in `docs/site/css/site.css`),
`src/presence/cloudFeel.ts`, `docs/site/js/cloudfeel.js` (generated), `tools/site/cloudfeel.ts`,
`src/main.tsx`, `docs/site/js/site.js`.
