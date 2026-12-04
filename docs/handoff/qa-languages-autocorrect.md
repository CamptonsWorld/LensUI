# Handoff: QA crawl, languages and autocorrect

Thread: "Run full QA pass, autocorrect and languages" (Lens Desktop project, started 2026-12-03).
Branch: `claude/project-thread-kwhj4s` on CamptonsWorld/LensUI. Plan and status per wave:
[`docs/plans/qa-languages-autocorrect.md`](../plans/qa-languages-autocorrect.md).

## State (keep this section current)

Last updated: 2026-12-04, 00:30 UTC. PR 35 open with `ready`. Every check passes except two robustness steps
(Visual regression: dock-search and browser-tabs goldens; Dock layout: `unified-bottom-icons34-search` seam).
Those come from main: PR 39 fails them the same way without this branch (see the PR comment). Ready to merge
once Campton says so. Golden refresh and the seam belong on main, not here.

- Done: plan; QA crawl + CI step (first full run clean after two mocks); autocorrect engine,
  Lens windows, Settings › Time & Language › Typing, Lens Browser tabs (`autocorrect_page.js`,
  rebuild with `node tools/autocorrect/build-page.mjs`); 12 languages with Settings translated.
- Next: PR and merge; then wire setup, Top Bar, Dock, Quick Settings to `t()`; translate the
  Settings cards in `src/components`; website languages after the website thread merges;
  right-click spelling suggestions; seed state so empty-at-rest windows get crawled.
- Translators' open questions (for a native-speaker pass): "Warmth" (night light), "Voice" page,
  Starters/Roll/Describe/Tweak kept in English, "Setup" vs "Settings" in Korean (now 초기 설정),
  "Agents"/"Proxy" both 代理 in Chinese, day names in the Typing page for es/it.

## How to run

```
bun install --frozen-lockfile
node tools/robust/build.mjs
# In the cloud container Playwright lives outside the repo:
ROBUST_PLAYWRIGHT=/opt/node-tools/node_modules/playwright/index.js node tools/qa/crawl.mjs --max 600 --workers 6
ROBUST_PLAYWRIGHT=... node tools/robust/autocorrect.mjs
bun test src/__tests__/autocorrect.test.ts src/__tests__/i18n.test.ts
node tools/i18n/extract.mjs && node tools/i18n/check.mjs   # after adding t("…") strings
```

The full crawl takes about 10 minutes with 6 workers. `--surface settings,setup` limits it.

## Gotchas

- `tools/parity/mock/core.ts` answers null for commands with no mock and lists them in
  `window.__lensUnmocked`; the crawl reports errors right after such a command as harness gaps.
- A new config field needs a `control/catalogue.rs` RULES entry and `src/control/catalogue.json` (take it from the CATALOGUE-BEGIN print in the Windows build log; local cargo test can't build on Linux without GTK).
- Settings patches replace arrays whole, so `typing.custom` is saved as `[from, to]` pairs.
- Commit as CamptonsWorld (repo-local git config), never the PC's global identity.
