# Living docs upgrade: study plan

Status: building wave 1 · Owner thread: "Upgrade Lens philosophy and design docs" (Lens Desktop project)

## The ask

Campton, 8 December 2026:

> So within the feature audit, make certain settings simpler if they seem too advanced, using our design principles for layout in simple and advanced. And also at this point, upgrade our .md documents, our living philosophy and design outlets to our current level of standard. […] making sure our docs are the most advanced and versatile product out there.

(The same message also asked for the feature audit, Liquid Glass and true OS themes, a daily cloud audit, a feature-suite document and marketing; those run in their own threads.)

## What it's for

The living docs are what every person and agent reads before changing Lens. Since they were last reviewed (3–6 December) Lens gained rules that lived only in chat and project notes: hidden things keep a way back, unfinished features stay hidden, Simple and Advanced as a layout rule, glass and layouts as theme choices, reporting without a GitHub account, PRs under CamptonsWorld. Several docs still described an older Lens (`0.1.x`, "LensUI", Settings tabs that no longer exist, stats from 22 November). This pass brings them to the standard of the product today, and makes the set easy to navigate.

## Research

- Read every living doc against `main` at `94c8f12`: `CLAUDE.md`, `AGENTS.md`, `DESIGN.md`, `CAMPTON_PHILOSOPHY.md`, `docs/VOICE_AND_STYLE.md`, `docs/brain/IDENTITY.md`, `docs/brain/README.md`, `CONTRIBUTING.md`, `SECURITY.md`.
- Checked claims against code: the Settings groups and pages (`src/settings/registry.ts`), the Simple/Advanced implementation (`src/settings/simple/`, `src/__tests__/settings-simple.test.ts`), setup (`src/setup/`, `docs/SETUP.md`), the step-token approval (`docs/AGENT_SAFETY.md`), the Pets build flag (`src/features.ts`), and code that cites `AGENTS.md` sections (§1, §3, §3.1–§3.4; numbering kept).
- Reran `node tools/brain/refresh.mjs` for current inventories (893 IPC commands in 70 modules, 43 windows, 49 routes, ~525k lines).
- Relative links across all 284 docs: none broken (two hits are examples inside quoted text, not links).

## Gaps filled

| Gap | Where it's fixed |
|---|---|
| Simple and Advanced had a decision (concept B) but no general layout rule | DESIGN.md §4.3: hero, cards, More options, Advanced = open; four tests for what earns a place in Simple; simplify by moving, not removing |
| "Hidden stays hidden, with a way back" was a chat rule | DESIGN.md P12, IDENTITY promise 9, AGENTS §3.2, VOICE §5, CAMPTON_PHILOSOPHY §3 |
| "Not ready, not shown" (Pets) was a chat decision | IDENTITY promise 10, CLAUDE.md, CAMPTON_PHILOSOPHY §3 |
| Liquid Glass contradicted "no blur, no see-through" | DESIGN §2.1, IDENTITY §3.1, CAMPTON_PHILOSOPHY §4: Obsidian stays matte by default; glass is a chosen material from a still, no live blur, contrast floor and matte fallback |
| Mac, Windows and Linux layouts contradicted "themes never change layout" | Same places: Layout is its own choice, previewed with Undo; a theme that imitates a system must be faithful and may only offer its layout |
| AGENTS.md was a short list missing injection, step tokens, presence, coding-agent rules | Rewritten with stable section numbers |
| SECURITY.md said `0.1.x` and "zero outbound requests" | Rewritten against network.md, AGENT_SAFETY and the update channel |
| CONTRIBUTING.md called the product "LensUI" and had no change flow | Rewritten |
| DESIGN §3.6 described Settings tabs and a 5-step wizard that no longer exist | Rewritten from the registry and SETUP.md |
| No map of 284 docs or which to trust | `docs/brain/DOCS.md` with Living / Spec / Plan / Reference / History / Generated |
| IDENTITY promise 2 said bug reports open a GitHub issue | Reworded to the promise itself (nothing sent without your step), so it holds with the no-sign-in Send |

## Design

Docs follow VOICE_AND_STYLE §6: plain words, one idea per line, tables for lookups. Section numbers that code cites stay stable.

## Waves

- **Wave 1 (this PR):** the living docs above, DOCS.md, refreshed brain inventories.
- **Wave 2:** once the themes thread lands `docs/LIQUID_GLASS.md` and `docs/DESKTOP_LAYOUTS.md`, check the forward links resolve and the wording matches; once the feature audit lands, fold any new Simple/Advanced moves into `docs/SETTINGS_SIMPLE.md`'s tables.
- **Wave 3:** bring History docs' headers in line (a one-line "History: true on <date>" banner) and sweep "Lens UI" from Spec docs people still read.

## Decisions

- 2026-12-08: Liquid Glass is a material a theme chooses; Obsidian matte stays the default (wording agreed with the themes thread).
- 2026-12-08: Layouts are separate from themes; a theme may offer, never apply, its layout.
- 2026-12-08: README.md, CHANGELOG.md, LENS_FOR_AGENTS.md, PRIVACY.md, docs/claims.md, RELEASING.md and TESTING.md are left to the 0.7 release PR.
- **Open:** the security reply time to promise in SECURITY.md (none is promised yet).

## Proof

- `bun run lint:voice` on the changed docs.
- The relative-link check across all docs (only the two forward links to the themes docs are expected to fail until that PR lands).
- No code changed, so no build or test run is needed beyond the generated brain tables.
