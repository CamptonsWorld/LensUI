# Lens report relay

Lets people send a report from Lens › Help & Feedback, or from the website's Feedback page, with no
GitHub account or sign-in. Lens posts
the report (exactly the preview the person saw) to `https://report.lensdesktop.com/v1/report`; this
Worker files it as an issue in a **private** repository, where Claude sorts it and Campton reads it.
The relay keeps nothing and logs no report text. Plan: [docs/plans/no-login-reports.md](../../docs/plans/no-login-reports.md).

## Set it up (about 15 minutes, free)

1. **Inbox repo.** Create a private repository `CamptonsWorld/LensUI-reports`. Copy in
   `.github/workflows/feedback-claude.yml` and `scripts/feedback/` from LensUI, and add the
   `CLAUDE_CODE_OAUTH_TOKEN` (or `ANTHROPIC_API_KEY`) secret there, so Claude sorts every report.
   Create the labels `bug`, `enhancement`, `feedback`, `from-lens`, `needs-triage`.
2. **Token.** GitHub › Settings › Developer settings › Fine-grained tokens: repository access
   *only* `LensUI-reports`, permission *Issues: Read and write*, nothing else.
3. **Worker.** In this folder: `npx wrangler login`, `npx wrangler secret put GITHUB_TOKEN`
   (paste the token), `npx wrangler deploy`. `wrangler.toml` puts it on `report.lensdesktop.com`,
   which needs lensdesktop.com on Cloudflare DNS. If it isn't, set `workers_dev = true`, drop
   `routes`, and change `RELAY_URL` in `src-tauri/src/report.rs` (and `tools/privacy/hosts.json`)
   to the `*.workers.dev` address. (Today `wrangler.toml` ships with `workers_dev = true` and the
   route commented out, because lensdesktop.com's DNS is not on Cloudflare yet.)
4. **Website.** Set the repo variable `LENS_REPORT_RELAY` to the relay's `/v1/report` address and
   rebuild the site: the Feedback page then sends with no account. `SITE_ORIGINS` in `wrangler.toml`
   lists the pages allowed to send.
5. **Try it.** `curl -X POST https://report.lensdesktop.com/v1/report -H 'content-type: application/json' -d '{"label":"bug","title":"Relay test","text":"Testing the relay"}'`
   should answer `{"id":"LR-1"}` and the issue should appear in the inbox.

## What it accepts

`POST /v1/report` with JSON `{ label: "bug"|"enhancement"|"feedback", title, text, contact?, version?, source?: "lens"|"site"|"forum", topic?, member? }`,
at most 64 KB, at most 5 a minute from one address. `contact` is an optional reply address the
person typed; it goes at the top of the issue so you can write back. @-mentions in the text are
broken up so a report can't ping anyone. A website request must come from a `SITE_ORIGINS` page and
say `source: "site"`. The Lens server copies a forum topic marked *This is a bug* with
`source: "forum"`, `topic` (its https link) and `member` (the poster's short Lens ID, no email), and
the header `x-relay-key` = the `FORUM_KEY` secret. One with the hidden `website` field filled in is answered but never filed. Tests: `src/__tests__/reportRelay.test.ts`.
