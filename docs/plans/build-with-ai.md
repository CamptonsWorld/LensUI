# Build Lens with your AI: study plan

Status: building waves 1-2 (scaffold, README and site page)   ·   Owner thread: Plan community AI contributions (Lens Desktop project)

## The ask

Campton, 2026-12-09:

> Let's understand and develop some sort of collaboration where people can use their own AI to add features to Lens and submit it as a change to the site somehow, or instantly, either through our Lens instant messaging forum, Lens Friends, Lens ID, or GitHub fork, and let's make sure we have a system set up to inform people that we can do this. We give credit. Everything becomes open source, collaborative, and then suggest and think this part out, and then let me know what the plan is before we build.

Campton, 2026-12-09, on the plan (all ten recommendations): "yep lets scaffold this build and tuck it away for a later version bump".

Campton, 2026-12-09, later the same day, on merging it now with the 0.7 work: "yep add that too".

## What it's for

Someone using Lens wants it to do one more thing. They already have an AI that writes code. This gives them a clear path from "ask your AI to change Lens" to a change that ships, with their name on it, without the change putting anyone else's PC at risk.

## Research

- Lens already carries the rules an agent needs: `AGENTS.md` (safety), `LENS_FOR_AGENTS.md` (what Lens is and does), `CLAUDE.md`, `DESIGN.md`, `docs/VOICE_AND_STYLE.md`, `CAMPTON_PHILOSOPHY.md` §12 (this study plan rule). Most coding agents read `AGENTS.md` on their own.
- Shareable looks exist: `.lenstheme` (`src/themes/lenstheme.ts`) is type-checked and clamped on import and carries no custom CSS. A gallery index format exists (`src/plugins/gallery.ts`, `ThemeSharingCard`), loaded from disk only.
- Plugins are sandboxed HTML with listed permissions (`docs/PLUGINS.md`), switched off when added.
- CI: the `contract` job (types, tests, motion and voice lint) already runs on every PR, forks included; the heavy Windows job waits for the `ready` label (DESIGN §9.6).
- Many open-source projects publish AI contribution rules: [policy list](https://github.com/melissawm/open-source-ai-contribution-policies), [Drupal](https://www.drupal.org/docs/develop/issues/issue-procedures-and-etiquette/policy-on-the-use-of-ai-when-contributing-to-drupal). Common threads: disclose AI use, a human answers for the change, keep PRs small.
- Sign-off: the [Developer Certificate of Origin](https://en.wikipedia.org/wiki/Developer_Certificate_of_Origin) (`git commit -s`) over a CLA, as [Spring](https://spring.io/blog/2025/01/06/hello-dco-goodbye-cla-simplifying-contributions-to-spring) and others moved to.

Plan doc with the full reasoning: https://claude.ai/artifact/P61rtV9hSpsg6TJzYsD7JD

## Gaps filled

- **Two lanes.** Share (looks, desks, Dock styles, chat looks, plugins, later pets) can spread at once because it is data or sandboxed. Change Lens (anything in `src/` or `src-tauri/`) is always reviewed.
- **Nobody runs a stranger's code** before it is merged and released. No workflow runs PR code with secrets.
- **Credit** for makers in commits (`Co-authored-by`), `CONTRIBUTORS.md`, release notes, About Lens and the site; and in shared files (`by`, `licence`, `madeWith`).
- **Volume:** small PRs, plan first for features, AI disclosure, a person answers review questions.
- **Telling people:** README, CONTRIBUTING, the site's Build page, in-app cards, Lens Magic (LENS_FOR_AGENTS §7).

## Design

No screens in wave 1. Later in-app parts follow DESIGN.md: an "Improve Lens with your AI" card in Help & Feedback (Simple), "Share this look" beside Save in Lens Studio, and the maker's name and licence on any imported look or plugin.

## Waves

- [x] **Wave 1, scaffold.** `docs/BUILD_WITH_AI.md`, CONTRIBUTING and AGENTS updates, LENS_FOR_AGENTS §7 row, PR template, CODEOWNERS, `contribution` workflow (sign-off, size, dependencies, binaries, sensitive paths, plan doc), `bun run contrib:check`, `CONTRIBUTORS.md` generator, maker credit parsing (`src/contrib/credit.ts`) for looks, gallery entries and plugin manifests. Done when: tests pass, nothing visible in the app changes.
- [x] **Wave 2a, tell people.** README "Build Lens with your AI" section (in `tools/site/gen-readme.mjs` too), site page `build.html` (`tools/site/content/build.mjs`, footer link "Build Lens", contributors from the history).
- [ ] **Wave 2b, repo settings (Campton's own yes).** "Require approval for first-time contributors", labels (`good first change`, `needs plan`, `share-lane`, `ai-assisted`), release-notes thanks from `tools/contrib/contributors.mjs --since <last tag>`.
- [ ] **Wave 3, Share lane.** Credit fields written by Studio's Share and by export, Lens ID signing of shared files, import shows the maker, `lens-gallery` repo with a validator, gallery on the site, in-app cards.
- [ ] **Wave 4, Send to Lens.** After the Lens server is live: send a patch, plan and screenshots from Lens signed by Lens ID; a relay opens the PR; a forum topic per submission; status back in Lens.
- [ ] **Wave 5, friends.** Send a look or plugin to a contact in Lens Chat (after people chat with E2EE).

## Decisions

Decided 2026-12-09 (Campton took all ten recommendations):

1. Sign-off: **DCO** (`Signed-off-by:`), no CLA.
2. **Two lanes**: code always reviewed; only data and sandboxed items are instant.
3. Code merges: **Campton only** for now; Claude reviews first, advisory.
4. AI disclosure: **required** line in the PR, `Assisted-by:` trailer.
5. Light checks on fork PRs: **yes**; heavy Windows CI stays behind `ready`.
6. Credit name: **contributor's choice** (handle, real name or Lens ID name).
7. Gallery: **new `lens-gallery` repo**.
8. Site page: **/build**.
9. Send to Lens without GitHub: **wave 4**, after the server is live.
10. Timing: first **after 0.7.1**; then (same day) Campton said to add it now, merging after 0.7.0 publishes.

Open: repo settings in wave 2b. The site page sits in the footer only, not the header (the header gains Forum and Chat).

## Proof

- `bun test src/__tests__/contribCredit.test.ts src/__tests__/contribCheck.test.ts`
- `node tools/contrib/check.mjs --base origin/main` on a clean branch
- `node tools/site/build.mjs --no-live`, then `build.html` screenshotted at 1280 and 390 px wide (no console errors)
- Not run in a real Lens window (wave 1 has no screens).
