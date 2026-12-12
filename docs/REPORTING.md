# Reporting a problem, sharing an idea, exporting logs

**Where:** Settings › Help & Feedback › Report a problem or share an idea, one press away from any Settings page through the bug button at the top right (beside the Guide's ?). Also: the tray menu
("Report a problem…"), `/report` and `/feedback` in Command, and the "Report a problem" button on
the card a crashed window shows. On the website, the [feedback page](https://camptonsworld.github.io/LensUI/feedback.html)
(in the nav, and every footer's Report a bug and Suggest an idea) writes the same report in the
browser, looks for a matching issue when asked, and shows what's being fixed.

**What the person sees:** one box, one switch and one Send button.

- **The box** asks what happened (or, opened from *Share an idea* / `/feedback`, what would make
  Lens better). A few words are needed before anything can be sent. The kind (`problem`, `idea`,
  `feedback`) comes from where the sheet was opened and sets the label (`bug`, `enhancement`,
  `feedback`); Claude's sorting fixes it if it's wrong. `report::kind_info` maps it.
- **Your email, if you'd like a reply (optional).** Sent beside the report, never inside it (the
  report's redaction would remove it).
- **Include details that help fix it** (one switch, on for a problem, off for an idea): Lens and
  Windows versions, the recent log and the latest crash.
- **See exactly what's sent** (closed by default) holds the finer switches and the exact text:

| Attachment | Default | Source |
|---|---|---|
| Lens and Windows versions | on | `report::system_text` (Lens, Windows build, WebView2) |
| Recent log | on (problem) | last 200 lines of the session log (`tester::ring`) |
| Latest crash report | on (problem) | newest file in `%APPDATA%\LensUI\crashes` |
| Self-test | off | the read-only `run_self_test_cmd` |
| Which features are on | off | `config.json` reduced to switches and short choices (`report::settings_summary`): no free text, paths, names, lists, or anything secret-looking |

**Privacy:** the report is built and redacted in Rust (`src-tauri/src/report.rs`) with the Tester
Hub's redaction (`tester::redact_text`): the user profile path, other `C:\Users\<name>` paths,
e-mail addresses, API keys and tokens, and `password=`-style values. The preview is exactly the
text that leaves the PC.

- **Send** (`bug_report_send`): no account, no sign-in. Lens rebuilds the report from the same
  request (so it is the preview, word for word) and posts it with the reply address and Lens
  version to `https://lens-report-relay.lensdesktop.workers.dev/v1/report` (`report::RELAY_URL`). The relay
  (`tools/report-relay`, a Cloudflare Worker) files it as an issue in the private repo
  `CamptonsWorld/LensUI-reports` with the labels `from-lens` and `needs-triage`, and answers with a
  reference like `LR-12`. Claude sorts it there like any other report. The relay keeps no copy, logs
  no text and takes at most 5 reports a minute from one address. Lens contacts it only when Send is
  pressed. Over 60,000 characters, Send asks to trim or save instead.
- **Open on GitHub** (a quiet link): opens `github.com/CamptonsWorld/LensUI/issues/new` with the
  title and the report in the URL. Reports over 5,000 characters don't fit in a URL: Lens copies the
  whole report to the clipboard first and the issue body asks to paste it. Only links to this repo's
  "new issue" page can be opened from here (`report::is_issue_url`).
- **Copy** and **Save** (`Lens problem report <date>.md` in Downloads, shown in Explorer).

The GitHub forms (`.github/ISSUE_TEMPLATE/bug_report.yml` and `idea.yml`) have the same fields for
people reporting from the website.

## Troubleshoot › Export logs

Settings › Help & Feedback › Troubleshoot gathers what someone helping you will ask for:

- **Export logs** (`troubleshoot_export_logs`) writes `Lens logs <date>.zip` to Downloads and shows
  it in Explorer: `system.txt`, `session-log.txt` (the in-memory session log), `lens.log` (the last
  5,000 lines of `%APPDATA%\LensUI\logs\lens.log`), `settings.txt` (the same switches-only summary
  as above), up to five crash reports under `crashes/`, and a `README.txt`. Every file goes through
  `tester::redact_text` (`report::log_bundle`, unit-tested). Nothing is uploaded.
- **Open the logs folder** (`troubleshoot_open_logs_folder`).
- **Run self-test** (moved here from its own section).

Safe Mode stays in the Safety net section and Remove all Lens changes in Back up & restore; the
Troubleshoot section points to both.

## About Lens

The last section of Help & Feedback shows the version and the founder's line with a campton.live
button (`src/report/founder.ts`). The website's home page closes with the same line and button
(`tools/site/pages.mjs`, `FOUNDER_LINE`).

## The feedback hub (website, triage, daily dashboard)

How reports are sorted and shown once they're on GitHub. Plan and waves: [plans/feedback-hub.md](plans/feedback-hub.md).

- **Feedback page** (`feedback.html`, `tools/site/content/feedback.mjs`, `docs/site/js/feedback.js`): Bug or Idea, one box, and *Send on GitHub* (a prefilled issue; nothing is sent before). "What gets sent" shows the exact text. "Lately" below lists what's being fixed and fixed this week; it's a build-time snapshot that refreshes from GitHub's public API on load.
- **Claude's verdict**: Claude labels every new report `approved` or `declined` with a one-line reason, and tells the sender. Campton agrees or overrules in Mission Control › Feedback (`docs/MISSION_CONTROL.md`).
- **Areas** (`.github/feedback/areas.json`): one list for the three issue forms' Area dropdown, the site's menu and the `area:<id>` labels. `src/__tests__/feedbackHub.test.ts` fails if a form drifts.
- **Triage** (`.github/workflows/feedback-triage.yml`): on a new issue, adds one `area:` label (from the form's Area, else whole-word keywords) and `needs-triage`. It never removes labels, never comments, and an edit doesn't put `needs-triage` back. Run it by hand with backfill to sort old issues.
- **Daily dashboard** (`.github/workflows/feedback-digest.yml`, 6:07 AM Phoenix): rewrites the open issue labelled `dashboard` with what came in, what's open, the suggested next fix round (open bugs ranked by 👍, comments and age; `fix-round` locks one in; `needs-info` waits), being fixed, fixed this week and the most-wanted ideas. The daily briefing reads it.
- **Claude sorting** (`.github/workflows/feedback-claude.yml`, off until `CLAUDE_CODE_OAUTH_TOKEN` or `ANTHROPIC_API_KEY` is set): on every new issue, Claude adds the area, a severity for bugs (`sev:high`, `sev:medium`, `sev:low`), `possible-duplicate` or `needs-info`, and posts one short note to the reporter. It sees only the issue number in its prompt, reads through `scripts/feedback/gh.sh` (read-only) and writes only through `scripts/feedback/triage.sh` (hub labels, one note). The dashboard also refreshes when an issue is opened, closed or reopened.
- **Labels:** `bug`, `enhancement`, `feedback`, `needs-triage`, `needs-info`, `fixing`, `fix-round`, `dashboard`, `area:*`, `sev:*`, `possible-duplicate`. All logic is in `tools/feedback/lib.cjs` (pure, tested).
