# Reporting a problem, sharing an idea, exporting logs

**Where:** Settings › Help & Feedback › Report a problem or share an idea. Also: the tray menu
("Report a problem…"), `/report` and `/feedback` in Command, and the "Report a problem" button on
the card a crashed window shows. On the website, every footer has Report a bug and Suggest an idea,
and the home page ends with the same links under the founder's note.

**What kind:** a switch at the top picks *Something's wrong* (label `bug`), *An idea* (label
`enhancement`) or *Feedback* (label `feedback`). The kind changes the question, the heading in the
report, the issue label and the attachment defaults: an idea or feedback attaches only the versions.
`report::kind_info` maps it; anything unknown is a problem report.

**What the person fills in:** what happened, the idea or the feedback (required, a few words) and,
for a problem, optionally the steps.

**What can be attached** (each a switch, defaults in brackets):

| Attachment | Default | Source |
|---|---|---|
| Lens and Windows versions | on | `report::system_text` (Lens, Windows build, WebView2) |
| Recent log | on | last 200 lines of the session log (`tester::ring`) |
| Latest crash report | on | newest file in `%APPDATA%\LensUI\crashes` |
| Self-test | off | the read-only `run_self_test_cmd` |
| Which features are on | off | `config.json` reduced to switches and short choices (`report::settings_summary`): no free text, paths, names, lists, or anything secret-looking |

**Privacy:** the report is built and redacted in Rust (`src-tauri/src/report.rs`) with the Tester
Hub's redaction (`tester::redact_text`): the user profile path, other `C:\Users\<name>` paths,
e-mail addresses, API keys and tokens, and `password=`-style values. The preview in the sheet is
exactly the text that leaves the PC. **Lens uploads nothing.** The person chooses one of:

- **Open on GitHub:** opens `github.com/CamptonsWorld/LensUI/issues/new` with the title and the
  report in the URL. Reports over 5,000 characters don't fit in a URL: Lens copies the whole
  report to the clipboard first and the issue body asks to paste it. Only links to this repo's
  "new issue" page can be opened from here (`report::is_issue_url`).
- **Copy report.**
- **Save to file:** `Lens problem report <date>.md` in Downloads, shown in Explorer.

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

The last section of Help & Feedback shows the version and the founder's note
(`src/report/founder.ts`). The website's home page closes with a longer copy of the same note
(`tools/site/pages.mjs`, `FOUNDER_LINES`).

Tests: `src-tauri/src/report.rs` (redaction of the preview, which parts are included, URL
building and trimming, the settings summary) and `src/__tests__/report.test.ts`.
