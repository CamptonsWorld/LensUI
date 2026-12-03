# Handoff: QA crawl, languages and autocorrect

Thread: "Run full QA pass, autocorrect and languages" (Lens Desktop project, started 2026-12-03).
Branch: `claude/project-thread-kwhj4s` on CamptonsWorld/LensUI. Plan and status per wave:
[`docs/plans/qa-languages-autocorrect.md`](../plans/qa-languages-autocorrect.md).

## State (keep this section current)

Last updated: 2026-12-03.

- Done: plan; `tools/qa/crawl.mjs` (presses every control in every window in the robustness
  harness, reports crashes, errors, harness gaps, dead and unnamed controls); autocorrect engine
  (`src/autocorrect/engine.ts`, `lists.ts`, tests in `src/__tests__/autocorrect.test.ts`), page
  listener (`attach.ts`), settings shape (`settings.ts`, config field `typing` in
  `src-tauri/src/config.rs`), wired into every window (`live.ts`, `src/main.tsx`,
  `src/hooks/useLensState.ts`).
- In flight: first full crawl triage; fixing the Settings errors it found (TilingCard,
  PerAppRulesCard, ConnectionsCard planText, Lens Apps AppsCard read null when a command answers
  nothing; confirm each is a harness gap or a real missing guard).
- Next: Typing settings page; Lens Browser tab script; CI step for the crawl; languages wave.

## How to run

```
bun install --frozen-lockfile
node tools/robust/build.mjs
# In the cloud container Playwright lives outside the repo:
ROBUST_PLAYWRIGHT=/opt/node-tools/node_modules/playwright/index.js node tools/qa/crawl.mjs --max 600 --workers 6
bun test src/__tests__/autocorrect.test.ts
```

The full crawl takes about 10 minutes with 6 workers. `--surface settings,setup` limits it.

## Gotchas

- `tools/parity/mock/core.ts` answers null for commands with no mock and lists them in
  `window.__lensUnmocked`; the crawl reports errors right after such a command as harness gaps.
- Settings patches replace arrays whole, so `typing.custom` is saved as `[from, to]` pairs.
- Commit as CamptonsWorld (repo-local git config), never the PC's global identity.
