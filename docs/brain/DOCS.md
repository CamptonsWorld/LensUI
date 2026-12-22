# Map of the Lens docs

Every Markdown doc in the repo (284 on 8 December 2026), grouped by what it is for, with its status. Read this when you need to find a doc or know whether to trust it.

| Status | Means | Rule |
|---|---|---|
| **Living** | Decides how Lens is built today. | Change it in the same PR as the decision. If code disagrees, one of them is a bug. |
| **Spec** | The current design of one feature or system. | Kept true by the PR that changes the feature. |
| **Plan** | A study plan (`docs/plans/`) for a feature from ask to live. | Stays current until the feature is live, then becomes the record. |
| **Reference** | Research, audits, measurements. True when written; dated. | Don't edit to match today; write a new dated one. |
| **History** | Handoffs, wave notes, old plans. | Read for context only; never follow as instructions. |
| **Generated** | Written by a tool. | Never edit by hand; rerun the tool. |

Where the words people read come from: top-level `docs/*.md` (except the dev docs listed in `tools/guide/extract.mjs` `DEV_DOCS`) and `guide/` feed the in-app Guide, so rerun `node tools/guide/build-index.mjs` after changing them. `docs/brain/`, `docs/plans/` and the subfolders are not shown in the app.

## 1. Living: read before changing anything

In the order they win a conflict.

| Doc | What it decides |
|---|---|
| [`IDENTITY.md`](IDENTITY.md) | Mission, the promises, naming, brand and the look on one page. Wins any conflict. |
| [`../../AGENTS.md`](../../AGENTS.md) | The binding safety contract for agents, MCP clients, automation and coding agents. |
| [`../../DESIGN.md`](../../DESIGN.md) | How Lens looks, moves and behaves: principles P1–P12, surfaces, controls, Simple and Advanced (§4.3), motion, many displays, the ship check, QA and CI budget. |
| [`../VOICE_AND_STYLE.md`](../VOICE_AND_STYLE.md) | How Lens sounds; banned and preferred words; copy patterns per surface; the voice check. |
| [`../../CAMPTON_PHILOSOPHY.md`](../../CAMPTON_PHILOSOPHY.md) | The philosophy and workflow shared by all of Campton's products; the study plan rule (§12). |
| [`../../CLAUDE.md`](../../CLAUDE.md) | The short brief every Claude session reads first. |
| [`../../LENS_FOR_AGENTS.md`](../../LENS_FOR_AGENTS.md) | Everything Lens can do, written for agents; Lens Magic and MCP clients guide people from it. |
| [`../../CONTRIBUTING.md`](../../CONTRIBUTING.md), [`../../SECURITY.md`](../../SECURITY.md), [`../../PRIVACY.md`](../../PRIVACY.md) | How to contribute; the security promises and how to report; privacy in plain words. |
| [`../network.md`](../network.md) | **Generated** from `tools/privacy/hosts.json`: every internet host Lens names, and when it is contacted. |
| [`../claims.md`](../claims.md) | Every public claim and the proof behind it. |
| [`../VISION.md`](../VISION.md), [`../ROADMAP.md`](../ROADMAP.md) | The unified-desktop thesis; what is next. |

## 2. The brain (this folder)

[README](README.md) (start here), [ARCHITECTURE](ARCHITECTURE.md), [FEATURES](FEATURES.md), [SCOPE](SCOPE.md), [BUGS](BUGS.md), [FLOWS](FLOWS.md), [LANDSCAPE](LANDSCAPE.md), [MODULES](MODULES.md), [COMBINATOR](COMBINATOR.md) (catalogue in [`../combinator/`](../combinator/)), [FABLE_BRIEF](FABLE_BRIEF.md), [FABLE_NEXT](FABLE_NEXT.md). `generated/` is **Generated** by `node tools/brain/refresh.mjs`.

## 3. Specs: one per feature or system

| Area | Docs |
|---|---|
| Desktop shell | [`DOCK_STYLES`](../DOCK_STYLES.md), [`DOCK_SMOOTHNESS`](../DOCK_SMOOTHNESS.md), [`KEYHOOK`](../KEYHOOK.md) (Win key, Alt+Tab, monitors), [`SHELL_MODE`](../SHELL_MODE.md), [`WINDOW_STYLING`](../WINDOW_STYLING.md), [`WINDHAWK_REPLACEMENT`](../WINDHAWK_REPLACEMENT.md), [`SMOOTHNESS`](../SMOOTHNESS.md), [`FAILSAFE`](../FAILSAFE.md), [`SAFETY_PROTOCOL`](../SAFETY_PROTOCOL.md) (start and quit order, every way Lens ends), [`CURSORS`](../CURSORS.md), [`DASHBOARD`](../DASHBOARD.md) |
| Looks | [`THEME_LOOKS`](../THEME_LOOKS.md), [`THEMES_ROADMAP`](../THEMES_ROADMAP.md) (pack format), [`THEMES_CLAUDE`](../THEMES_CLAUDE.md), [`PACK_EXPRESSIVE`](../PACK_EXPRESSIVE.md), [`DITHER`](../DITHER.md), [`LIVING_THEMES`](../LIVING_THEMES.md), [`BACKDROP_LAB`](../BACKDROP_LAB.md), [`AMBIENT`](../AMBIENT.md), [`PLAYGROUND`](../PLAYGROUND.md), [`WALLPAPER_SWITCHER`](../WALLPAPER_SWITCHER.md). Coming with the themes work: `LIQUID_GLASS`, `DESKTOP_LAYOUTS`. |
| Settings and setup | [`SETTINGS_SIMPLE`](../SETTINGS_SIMPLE.md), [`SETTINGS_HUB`](../SETTINGS_HUB.md), [`SETUP`](../SETUP.md), [`GUIDE`](../GUIDE.md) |
| Lens Magic and agents | [`LENS_MAGIC`](../LENS_MAGIC.md), [`AI`](../AI.md) (AI core), [`AI_SURFACES`](../AI_SURFACES.md), [`AGENT_SAFETY`](../AGENT_SAFETY.md), [`PRESENCE`](../PRESENCE.md), [`CLAUDE_CONTROL`](../CLAUDE_CONTROL.md), [`MCP`](../MCP.md), [`AGENT_CLI`](../AGENT_CLI.md), [`LENS_CHAT_AGENTS`](../LENS_CHAT_AGENTS.md), [`COMMAND`](../COMMAND.md), [`SHELF`](../SHELF.md), [`MAGIC`](../MAGIC.md), [`RIGHTCLICK`](../RIGHTCLICK.md), [`IN_PAGE_LENS`](../IN_PAGE_LENS.md), [`BROWSER_BRIDGE`](../BROWSER_BRIDGE.md) |
| Voice, camera and phone | [`VOICE`](../VOICE.md), [`TRANSCRIPTION`](../TRANSCRIPTION.md), [`GESTURES`](../GESTURES.md), [`MOBILE`](../MOBILE.md) |
| Lens apps | [`LENS_BROWSER`](../LENS_BROWSER.md), [`MUSIC`](../MUSIC.md), [`SNIP`](../SNIP.md), [`CLEANER`](../CLEANER.md), [`LENS_APPS`](../LENS_APPS.md), [`CORE_APPS`](../CORE_APPS.md), [`FEEDS`](../FEEDS.md), [`MESSAGES`](../MESSAGES.md), [`SEARCH`](../SEARCH.md), [`PLUGINS`](../PLUGINS.md), [`PETS`](../PETS.md) and [`pet.md`](../pet.md) (Pets are hidden until tested), [`apps/`](../apps/) |
| Feedback and testing | [`REPORTING`](../REPORTING.md), [`TESTER_HUB`](../TESTER_HUB.md), [`MISSION_CONTROL`](../MISSION_CONTROL.md), [`TESTING`](../TESTING.md), [`RELEASING`](../RELEASING.md), [`BENCHMARKS`](../BENCHMARKS.md) |
| Licences | [`THIRD_PARTY_NOTICES`](../THIRD_PARTY_NOTICES.md) |
| Per-area summaries | [`../features/`](../features/README.md): one page per area (dock, topbar, themes, browser, magic, settings…) for people and the site. |

## 4. For people using Lens

[`../guide-for-users/`](../guide-for-users/README.md) is the user guide (first five minutes, make it yours, keyboard map, undo anything, voice, phone and gestures…). [`../../guide/`](../../guide/) holds the in-app lessons with the same topics, numbered, plus `features.json`. When one changes, change the other.

## 5. Plans

[`../plans/`](../plans/) holds the study plans, one per feature (CAMPTON_PHILOSOPHY §12): status, the ask in Campton's words, research, gaps, design, waves, decisions and proof. Plans whose name ends in `-0.6` are the 0.6 release record; `release-0.7.md` is the 0.7 plan, `release-0.7.5.md` the current release and `release-0.7.6.md` the next one. [`../vision/`](../vision/) holds the vision research behind VISION.md.

## 6. Reference (dated; true when written)

Research: [`FEATURE_RESEARCH`](../FEATURE_RESEARCH.md), [`BROWSER_RESEARCH`](../BROWSER_RESEARCH.md), [`APPS_RESEARCH`](../APPS_RESEARCH.md), [`COMMAND_RESEARCH`](../COMMAND_RESEARCH.md), [`CLEANER_RESEARCH`](../CLEANER_RESEARCH.md), [`FEEDS_RESEARCH`](../FEEDS_RESEARCH.md), [`MUSIC_RESEARCH`](../MUSIC_RESEARCH.md), [`SNIP_RESEARCH`](../SNIP_RESEARCH.md), [`VOICE_RESEARCH`](../VOICE_RESEARCH.md), [`research/`](../research/). Audits: [`THEMES_AUDIT`](../THEMES_AUDIT.md), [`audit/`](../audit/README.md), [`polish/`](../polish/), [`reviews/`](../reviews/), [`ROBUSTNESS`](../ROBUSTNESS.md). Strategy: [`COMPETITIVE_STRATEGY`](../COMPETITIVE_STRATEGY.md). Media rules: [`media/`](../media/README.md).

## 7. History (context only)

[`MASTERPLAN`](../MASTERPLAN.md), [`CORE_PATCH_PLAN`](../CORE_PATCH_PLAN.md), [`NEXT_STEPS`](../NEXT_STEPS.md), [`INTEGRATION_NOTES`](../INTEGRATION_NOTES.md), [`BUG_REPORT`](../BUG_REPORT.md), [`DESIGN_AUDIT`](../DESIGN_AUDIT.md), [`PERF_REPORT`](../PERF_REPORT.md), [`PRODUCTIVITY`](../PRODUCTIVITY.md), [`BROWSER_AAA`](../BROWSER_AAA.md), [`handoff/`](../handoff/), [`fable-pass/`](../fable-pass/), [`browser-plan/`](../browser-plan/). Some still say "Lens UI" or name the old `orionopenwow/LensUI` repo: that was true then. The product is **Lens** and the repo is `CamptonsWorld/LensUI`.

## Keeping this map true

Add a row when you add a doc. When a doc stops deciding anything, move it to Reference or History here rather than deleting it.
