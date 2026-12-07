# Lens Apps refresh: showcase, thumbnails, Submit and requests

| | |
|---|---|
| Status | **Wave 1 built** on `claude/project-thread-ows41l`, in review. Shown in the parity gallery; not yet tried on a real PC. |
| Owner | Campton decides; the thread "Upgrade the Lens App Store look and submissions" keeps this page current |
| Written | 7 December 2026, on `main` at `cddc65b` |
| Related | [plugins.md](plugins.md) (the store's own plan, §5.4 layout), [feedback-hub.md](feedback-hub.md) (the dashboard requests join), [DESIGN.md](../../DESIGN.md) §2.1, §4.2, §5, [VOICE_AND_STYLE.md](../VOICE_AND_STYLE.md) |
| Handoff | [§9](#9-handoff) on this page |

How to keep it current: every new store idea goes into [§8 Study log](#8-study-log) with its date, then the plan
changes to match. Decisions go in §7 with Campton's answer.

---

## 1. The ask

Campton, 7 December 2026:

> do a refresh and upgrade of the app store functionality and look it lacks thumbnails, colors, pop, visual cues,
> people need a submit things area and better showcases of things, set up simple system to catalog user requests
> ... and show screenshots of design iterations so we can comment do that for everything here forward too

## 2. What it's for

Someone opens Lens Apps and, before reading a word, can tell what each thing is and where it goes: a program, a
widget on the Top Bar, a game, a wallpaper. The front page shows off a few things worth having. Anyone who made
something can send it in, and anyone who wants something can ask, without an account on a Lens server (there isn't
one) and without Lens sending anything on its own.

## 3. What was there (found on `main` at `cddc65b`)

Shots: project files `store-refresh/before/`.

- **Apps** already showed real screenshots from each project's repo (44 of 53 apps) through `apps_media`.
- **Overview** had one ThumbDesk card. Everything else was grey: plugins as dense rows with a white glyph tile,
  games as one icon each, living wallpapers as an icon and a sentence, Backdrop presets as five flat stripes.
- **No way to submit anything** and no place for requests. Ideas reached GitHub only through Help & Feedback.

## 4. Research

| Store | What it does | What we take |
|---|---|---|
| Apple App Store (Today, Mac App Store) | One big editorial story at the top, then rows; every item has art | A showcase that turns, picked by hand, art on every card |
| Microsoft Store | Hero carousel, coloured tiles per collection | Each slide in its own colour |
| Raycast Store | Screenshot per extension; "Submit extension" leads to a reviewed PR | A Submit door; review in public on GitHub |
| Obsidian community plugins | Submission is a PR to a registry file, checked by a bot then a person | Every submission gets a yes or no with the reason |
| Linear / Canny-style request boards | Requests ranked by votes, merged when duplicate | A 👍 on a GitHub issue is the vote; the dashboard ranks by it |
| VS Code Marketplace | Category colour, badges for verified publishers | Category hues for plugins; a badge only when it says something (On, From a file) |

## 5. Design

### 5.1 The showcase

`src/apps/Showcase.tsx`. The Overview's first block: five slides (ThumbDesk, ArtCraft credited to storytold, the
plugins made by Campton, Lens Arcade, "Put it in Lens Apps"). App slides use the app's real screenshot and the
catalogue's own pitch, so the showcase never claims more than the listing. It turns every 8 s, holds while the
pointer or focus is on it, never turns with reduced motion. Dots and arrows are keys; Left and Right work with focus.
Picked by hand, never ranked (no telemetry).

### 5.2 Thumbnails and colour

`src/apps/thumbs.tsx`, styles in `src/apps/showcase.css`.

- The little Top Bar wears the real Lens orb (`LensOrb`), never a gradient stand-in.
- **Plugins** show where they live: their chip on a little Top Bar (Clock 10:24:36, CPU sparkline, Now Playing,
  Day Progress bar) or their card on the Widget Drawer (Pomodoro ring, Quick Note, World Clock, Countdown).
- **One hue per plugin category** (Time amber, Focus rose, System green, Media violet, Notes blue), keyed on
  `data-cat` in CSS so a card and its thumb agree and nothing is styled inline.
- **Games** get a drawn scene each (star field, the court, the four pads); the Overview's Arcade card uses them small.
- **Living wallpapers** show their sky in the painter's own colours; **Backdrop presets** show their blend.
- **Badges** only where they say something: **On** (accent fill) and **From a file**. "Ours" was tried and dropped:
  every plugin today is Campton's, so it said nothing.
- Plugins are **cards** on the Plugins page and the Overview (thumb, icon, name, where, what it reaches, pill).
  Search results use the same cards. The Library keeps the dense rows.

Colour rule (DESIGN.md §2.1, "colour is earned"): the chrome stays flat matte. Colour lives inside pictures (a
thumbnail is the thing's picture, like an app's screenshot) and in one tint per card or slide. Campton asked for
colour and pop on 7 December 2026; this is how it fits the rule.

### 5.3 Submit

A new last section in the rail, `submit` (`src/apps/Submit.tsx`, data in `src/store/submit.ts`).

- One form at a time: a switch picks **Share yours** or **Ask for one** (DESIGN.md P8), and keeps what's typed in both.
  The card is neutral matte; only the picked kind chip carries colour (voice check, 7 December).
- **Put it in Lens Apps:** kind (App, Plugin, Theme, Wallpaper, Game), name, where it lives (https only), what it
  does. **Send on GitHub** opens `.github/ISSUE_TEMPLATE/store-submission.yml` prefilled. The person checks it and
  presses Submit there. The form asks them to confirm it's theirs to share.
- **Ask for it:** kind, what they'd like, an optional "like something you've seen". **Ask on GitHub** opens
  `store-request.yml`. **See requests** opens the list sorted by 👍.
- **How it's listed:** three steps (you send it, Campton reads it, it joins the store with your name).
- Deep link: `view=submit` (also `share`, `request`, `requests`).

### 5.4 The request catalogue

Reuses the feedback hub, no new backend (`tools/feedback/lib.cjs`):

- Labels `submission`, `request`, `listed`, and `store:<kind>` (from the form's Kind).
- Triage adds `area:apps`, `store:<kind>` and `needs-triage`. Store issues are not bugs or ideas, so those counts
  don't move. Claude's sorting (feedback-claude.yml) gives each a yes or no like any report.
- The daily Feedback dashboard gains **Lens Apps: submissions and requests**: submissions newest first, how many
  wait for a yes or no, and the most-wanted requests ranked by 👍, then comments, then age. `board.json` carries the
  top 6 requests for the website.
- Listing a submission: add `listed` and close it.

## 6. Waves

| Wave | Scope | State |
|---|---|---|
| **1** | Showcase, plugin/game/wallpaper thumbnails, category colour, plugin cards, badges, Submit section, two issue forms, dashboard block, tests, parity scenes (`submit`, `showcase-2…5`) | built, in review |
| 2 | Campton's comments on iteration 1. A "Wanted" row on the Overview from `board.json` (needs a fetch policy decision: Lens makes no network calls it doesn't need). Real screenshots for the 9 apps without one. | planned |
| 3 | Listed submissions flow into `catalog/` from the issue (a bot drafts the catalogue PR from an approved submission). Site page for Submit. | planned |

## 7. Decisions

| Date | Question | Answer |
|---|---|---|
| 2026-12-07 | Where do submissions and requests live? | GitHub issues through the feedback hub (no Lens server). Recommended, built. |
| 2026-12-07 | Drawn Top Bar and widget mocks in plugin thumbs, or the real plugins rendered on sample data? | Drawn for wave 1 (static, no iframes per card). The voice check flagged it; Campton to say on iteration 1. |
| 2026-12-07 | "Load the Lens chat once it finishes" | Read as: post in the project chat when done. Asked Campton to say if a Lens Chat store listing was meant. |

## 8. Study log

- 2026-12-07: wave 1 built from Campton's ask. Before and iteration-1 shots in project files `store-refresh/`.

## 9. Handoff

- Branch `claude/project-thread-ows41l`. Code: `src/apps/Showcase.tsx`, `thumbs.tsx`, `Submit.tsx`, `showcase.css`,
  `src/store/submit.ts`, `src/store/sections.ts` (`submit`), `tools/feedback/lib.cjs` (store block),
  `.github/ISSUE_TEMPLATE/store-*.yml`. Tests: `src/__tests__/storeSubmit.test.ts`, `storeSections.test.ts`,
  `storeUi.test.ts`, `feedbackHub.test.ts`.
- See it: `node tools/parity/apps/build.mjs` then `node tools/parity/apps/shoot.mjs` with
  `PARITY_SCENES=overview,plugins,games,wallpapers,submit,showcase-3`. Real screenshots need the media cache in
  `tools/apps/.media-cache/` (gitignored; each file saved as `<app id>/<last URL segment>`).
- Not tried on a real PC: Send on GitHub opening the browser (`openExternal`), the showcase timer in the window.

## 10. Proof

- `bun test src/__tests__`: 2893 pass, 0 fail (7 December 2026).
- Parity gallery: every Lens Apps scene renders cleanly in Obsidian and Alabaster Daylight.
