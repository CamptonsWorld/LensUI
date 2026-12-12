# The feedback loop (beta)

**Why:** for the public beta (soft launch 2026-12-12) Campton asked that anyone can send a bug or an
idea with no effort, and that every report comes back to him assessed, with duplicates grouped and
fixes and build-outs suggested, as a running loop.

## How a report travels

1. **Sent.** In Lens, Settings › Help & Feedback › Send (`bug_report_send`). On the website, the
   Feedback page's Send. Neither needs an account. Both go to the report relay (`tools/report-relay`).
2. **Filed privately.** The relay checks the report and files it as an issue in the private inbox
   repo, labelled `bug`/`enhancement`/`feedback`, `from-lens` or `from-site`, and `needs-triage`.
   The website may send only from the origins in `SITE_ORIGINS`; a hidden spam-trap field and the
   rate limit (5 a minute from one address) keep bots out. The relay keeps nothing.
3. **Sorted on arrival (optional).** `feedback-claude.yml`, copied into the inbox, labels area and
   severity within a minute once a Claude token secret is set there.
4. **Assessed twice a day.** A scheduled Claude task in the Lens project reads what's new, checks
   each report against the code, groups duplicates, answers anyone who left an address through
   the issue, and posts Campton a digest: what's broken (ranked), what people ask for, and a
   suggested fix or build-out for each. What he says yes to becomes work for the next weekly drop.
5. **Closed.** Fixed reports are closed with the version that fixed them; the website's "Lately"
   list keeps showing public progress.

Nothing in the loop collects usage data. Only what a person chose to send travels.

## Going live

- Inbox repo + fine-grained token (Issues: read and write, that repo only).
- `tools/report-relay`: `wrangler secret put GITHUB_TOKEN`, `wrangler deploy`. It runs on the
  account's `workers.dev` address until lensdesktop.com's DNS is on Cloudflare; then the
  `report.lensdesktop.com` route goes back in and Lens's `RELAY_URL` works unchanged.
- Repo variable `LENS_REPORT_RELAY` = the relay's `/v1/report` address, so the website's Send
  goes direct. Without it the page keeps opening a prefilled GitHub issue.

## Later

- Replies inside Lens through a receipt (wave 2 in `no-login-reports.md`).
- Forum posts tagged as bugs feed the same inbox once the forum opens (`lens-forum.md`).
