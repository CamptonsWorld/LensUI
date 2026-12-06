# Feedback hub: study plan

Status: building wave 1 · Owner thread: "Build the Lens feedback and bug hub" (Lens Desktop project)

## The ask

Campton, 2026-12-05:

> As a standard, have each individual part of Lens be its own standalone repo as well, in case anyone wants to yoke out the most of each, including the doc, which comes with the top doc and bottom doc. And adjacent features include all adjacent features that matter for each aspect of the repo, have the browser be its own thing, for example, and then a full, well-created, crafted system for bug reports and feedback on the website as well, with planned custom domain for lensdesktop.com. So basically a living server and chat on the fly. Feedback bug update zone collected here as automatic as possible within Claude, and then presented in a daily dashboard of assumed updates, bug fix rounds, and so on when we launch. That is, make sure that we keep all of our docs, readmes, and website up to date. We're eventually going to need to create a robust Lens mobile testing plan to make sure everything works out on all local servers so that people can interact with their desktop in a user-friendly way. Study GitHub repos for this, do it in waves with agents, as well as everything else.

Campton, 2026-12-05, 7:37 PM UTC: "claude for sorting feedback so we're instant and users can send bugs instantly to our panel"

Campton, 2026-12-05 (later):

> Bug report system should also be in a small little bug icon that people can click in the top right of the settings flyout from the dock.

This plan covers the feedback and bug hub, the daily dashboard, lensdesktop.com and keeping the docs current. The standalone repos per part and the Lens Mobile testing plan are separate threads (see Decisions).

## What it's for

Someone hits a bug or has an idea, on the site or in Lens. In under a minute they can say it, see whether someone already did, and later watch it get fixed. Campton opens one page each morning and sees what came in, what's broken most, and the suggested next fix round, without reading every issue. Nothing about this breaks Lens's promise: Lens sends nothing by itself, and every report is written and sent by the person.

## Research

What exists in Lens already:
- Settings › Help & Feedback (PR 17): the report sheet (Something's wrong / An idea / Feedback, labels `bug` / `enhancement` / `feedback`), redacted in Rust, opens a prefilled GitHub issue, copies, or saves to a file. Troubleshoot › Export logs. See [REPORTING.md](../REPORTING.md).
- Tester Hub and the site's Testers page (daily checklist from `research/daily`).
- Issue forms `bug_report.yml` and `idea.yml`, the site footer's Help & feedback row.
- Lens's daily 8:40 AM briefing (a Claude scheduled task) already reads the repo.

What respected projects do (checked 2026-12-05):
- **Zed**: issue forms with a needs-triage label, required repro "from a clean install", a palette action that copies system specs, logs in a `<details>` block, feature requests in Discussions.
- **Ghostty, Renovate**: Discussions first; maintainers promote a report to an issue once it's actionable (they say 80 to 90 % of "bugs" are setup problems).
- **VS Code**: Help › Report Issue searches for duplicates as you type, then files a prefilled issue. Our site's "Find a match" is the same idea.
- **No-account reporting**: BugDrop (mean-weasel/bugdrop, MIT) and the appfeedback relay post through a Cloudflare Worker that holds a GitHub App token, with an allowlist and rate limits. Neither filters spam by itself: put Cloudflare Turnstile in front.
- **Triage**: `actions/labeler` only labels pull requests by path, so issues need their own labeller. GitHub Models powers `github/ai-assessment-comment-labeler` and `github/ai-moderator` with only `permissions: models: read` (no API key). `anthropics/claude-code-action` v1 runs triage on `issues: opened` with an `ANTHROPIC_API_KEY`, passes only the issue number (never the untrusted body) and locks tools to read-only `gh` plus "apply existing labels". GitHub's own duplicate suggestions inside issue forms are in public preview (2026-06), and agent label suggestions with confidence levels are in preview (2026-07).
- **Public boards**: a scheduled Action reads issues and writes JSON a static site shows (ethomson/issue-dashboard, Simon Willison's daily planner TIL).
- **Custom domain on Pages, Actions-deployed**: verify the domain on the account first (TXT `_github-pages-challenge-<owner>`), enter it in Settings › Pages before touching DNS, apex A records `185.199.108.153`, `.109`, `.110`, `.111` (AAAA `2606:50c0:8000::153` to `8003::153`), `www` CNAME to `camptonsworld.github.io`, then Enforce HTTPS. A `CNAME` file is ignored for Actions deploys.

## Gaps filled

- **No telemetry.** The site sends nothing until a button is pressed. The board reads only public issues from GitHub's public API, the same company that already serves the site.
- **Duplicates.** Claude looks for a match when the report lands and tells the sender to add a 👍 there; 👍 count feeds the fix round. (Wave 1's "Find a match" button went in wave 3.)
- **Long reports.** Over 5,000 characters the text goes to the clipboard and the issue asks to paste it (as the app does).
- **Security problems** point to SECURITY.md, never a public issue.
- **Accounts.** Posting needs a free GitHub account in wave 1. Wave 3b adds a no-account path.
- **Edits don't fight people.** Triage adds labels and never removes them. After someone takes `needs-triage` off, an edit doesn't put it back.
- **One list of areas.** `.github/feedback/areas.json` feeds the three forms, the site's Area menu and the triage labels (`area:<id>`). A test fails if a form drifts.
- **Rate limits.** The board makes 2 unauthenticated API calls per page load (60 an hour per visitor). If GitHub says no, the build-time snapshot stays.
- **Phones.** The page is one column under 860 px, with no sideways scroll at 390 px (checked).

## Design

Feedback page (`feedback.html`, in the site nav and footer), since wave 3: "Bug or idea? Tell us.", a Bug / Idea switch, one box, and *Send on GitHub*. The title is the first sentence; Claude adds the area and severity, so the form asks for nothing else. "What gets sent" folds open to show the exact issue text. Below, "Lately" lists what's being fixed and what was fixed this week. (Wave 1 had Title, Area, Steps, versions, Find a match, Copy and a four-column board; Campton asked for "way simpler".)

Mission Control › Feedback (dev build only): "Needs you" lists every report Claude said yes or no to, its no's first (a wrong no loses a report), then by severity. Each shows Claude's reason and what it told the sender, with two buttons: agree or overrule. A yes puts a bug on the fix round (`fix-round`) or an idea on the plan (`planned`); a no closes it as not planned with a kind note (the reason stays in Mission Control). Both go through the usual confirm sheet. "Being read" holds reports Claude hasn't finished, "Decided" the last 30 Campton acted on, and "Everything" the old inbox (BUGS.md rows, crash reports).

Labels: `bug`, `enhancement`, `feedback`, `needs-triage`, `needs-info`, `fixing`, `fix-round`, `dashboard`, `area:*`, `sev:*`, `possible-duplicate`, and from wave 3 `approved`, `declined` (Claude's verdict) and `planned` (an idea Campton said yes to). The digest ranks open bugs by 👍 × 3 + comments (up to 10) + age (up to 3 points), skips `needs-info`, and always puts `fix-round` first.

Daily dashboard: the open issue labelled `dashboard`, titled "Feedback dashboard", rewritten every morning at 6:07 AM Phoenix by `feedback-digest.yml`. The 8:40 briefing reads it, so Campton gets it in the briefing without opening GitHub.

Files: `tools/feedback/lib.cjs` (all logic, pure), `.github/workflows/feedback-triage.yml`, `.github/workflows/feedback-digest.yml`, `tools/site/content/feedback.mjs` + `feedback-board.mjs`, `docs/site/js/feedback.js`, `src/__tests__/feedbackHub.test.ts`.

## Waves

- **Wave 1 (this PR):** the site page, `feedback.yml` and an Area dropdown on every form, triage labels on arrival, the daily dashboard issue, the live board, tests, docs. Done when merged and Pages deploys.
- **Wave 1b (this PR):** a bug button at the top right of Settings (the Dock's gear flyout and the window), beside the Guide's ?, opens Help & Feedback › Report a problem. Guide anchor `settings.report`.
- **Wave 2 (this PR): Claude sorts every report.** `feedback-claude.yml` runs on `issues: opened` with `anthropics/claude-code-action@v1`, `claude-haiku-5-5`, at most 8 turns. The prompt carries only the issue number. Claude reads the issue through `scripts/feedback/gh.sh` (read-only, this repo only), then adds labels through `scripts/feedback/triage.sh`: one area, `sev:high`/`sev:medium`/`sev:low` for bugs, `possible-duplicate`, `needs-info`, and a kind if the report has none. It also posts one short note to the reporter ("Thanks for this. Sorted as Dock bug. It looks like #12…"), at most once per issue. It can't close, assign, edit text or mention anyone. Severity feeds the fix round (`sev:high` +8, `sev:medium` +3). The dashboard issue now also refreshes on every opened, closed or reopened issue, and the website's board is live, so a new report shows up on the panel within about a minute. The workflow does nothing until a secret is set (see Setup).
- **Later in wave 2:** `actions/stale` for `needs-info` only (30 days), and GitHub's duplicate suggestions in issue forms.
- **Wave 3 (this PR): simpler page, Claude says yes or no, Campton decides in Mission Control.** Campton: "make the feedback area way simpler... a way to report the bug or suggest a feature all in one kind of simple way, and then have it instantly be sent to Claude for approval or disapproval in an organic control panel". The site page is one box (see Design). `feedback-claude.yml` now also decides: yes to a real bug or an idea that fits Lens, no to duplicates, spam, things outside Lens or ideas that break its promises (ads, telemetry), yes when unsure. `triage.sh comment <approved|declined> "<reason>"` posts the note, adds the label and keeps the reason in a hidden `<!-- lens-verdict: … -->` line. Mission Control's Bugs page became Feedback (`src/missioncontrol/model/verdict.ts`, `pages/Bugs.tsx`). Shots: `/mnt/project-files/feedback-hub/wave3-*.png`.
- **Fable pass (end of wave 3 or 4):** one polish pass over the site page and the Feedback panel together once real reports have flowed for a few days, so it's tuned on real data rather than samples.
- **Wave 3b: no-account reports.** A Cloudflare Worker at `feedback.lensdesktop.com`: Turnstile check, per-IP rate limit without storing the IP, GitHub App token scoped to LensUI issues only, label `via-web`, optional e-mail never put in the issue. The site's form gets a "Send without GitHub" button once it's live. Needs Campton's Cloudflare account.
- **Wave 4: in Lens.** Help & Feedback shows "What's being fixed" (the same board, opened on click) and "Your reports" (issues you opened, from a link you paste, no sign-in).
- **Wave 5: lensdesktop.com.** Buy and verify the domain, point DNS, set it in Settings › Pages, then switch `SITE_URL` in `tools/site/lib/layout.mjs` and the links in the forms and docs in one PR.
- **Wave 6: launch-day dashboard.** A Claude Docs or Artifact dashboard fed by the digest (trend over 7 and 30 days, fix rounds shipped per release, "assumed updates": what the next build will probably include, from `fixing` + `fix-round`).

## Setup (Campton, one time)

1. On your PC, in a terminal: `claude setup-token`. It signs in with your Claude subscription and prints a token. Alternatively, use an Anthropic API key from console.anthropic.com, which is billed per use; Haiku keeps it to cents a day.
2. Go to github.com/CamptonsWorld/LensUI › Settings › Secrets and variables › Actions › New repository secret. Name it `CLAUDE_CODE_OAUTH_TOKEN` and paste the token, or name it `ANTHROPIC_API_KEY` for an API key.
3. That's all. The next new issue is sorted within about a minute. To test it, open an issue, or run Actions › Feedback sorting (Claude) › Run workflow with an issue number.

## Decisions

- 2026-12-05: GitHub Issues stay the one backend. No server in wave 1. (Claude, from Lens's no-telemetry rule and zero running cost.)
- 2026-12-05: the board refreshes live from GitHub on page load; there's no site rebuild per day, so CI stays frugal.
- 2026-12-05: blank issues stay on, because the app's report sheet opens a prefilled issue without a template.
- 2026-12-05 Campton: Claude sorts the feedback, "so we're instant and users can send bugs instantly to our panel". Built as wave 2.
- 2026-12-05 Campton: the page should be way simpler, and Claude approves or declines each report in a control panel. Built as wave 3 in Mission Control (the control UI Lens already has) rather than a new app. When unsure, Claude says yes. (Claude)
- **Open:** buying lensdesktop.com and who holds the DNS (wave 5).
- **Open:** the Cloudflare account for the no-account Worker (wave 3b).
- **Split out:** standalone repos for each part of Lens (the browser first, each with its top and bottom docs) and the Lens Mobile testing plan get their own threads.

## Proof

- Wave 3: `bun test src/__tests__/feedbackHub.test.ts src/__tests__/missionControl.test.ts`: 23 pass, including the Feedback queue order, what each button writes, and reading Claude's hidden reason. Mission Control shot with sample data (`mcmock=1`) in Obsidian and Alabaster Daylight, no page errors.
- Wave 1: `bun test src/__tests__/feedbackHub.test.ts`: 6 pass (forms match the areas, form answer beats words, whole-word matching, no re-adding needs-triage after an edit, digest counts and fix-round ranking, label colours).
- Site built locally, page shot in dark, light and at 390 px: no console errors, no sideways scroll, the board filled live from GitHub.
- `node tools/site/check.mjs` with feedback.html added to its pages: see the PR.
- Not yet run for real: the two workflows only run on the default branch. After merge, run "Feedback triage" once with backfill, then "Feedback digest" once, and pin the dashboard issue.
