# Reports without a GitHub account

**Why:** most people who hit a bug have no GitHub account and won't make one to tell us. The old
sheet asked them to pick a kind, fill two boxes, set five switches and then sign in to GitHub.
Campton asked (2026-12-08) for it to be drastically simpler and to reach him without a sign-in.

**Decision (2026-12-08):** Send goes through a tiny relay to a **private** inbox repo, so logs never
become public, Claude still sorts every report, and nobody needs an account. Picked over public
issues (logs would be public), a form-to-email service (no Claude sorting, no dashboard) and no
server at all (still needs GitHub or a mail app).

## Wave 1 (this change)

- Help & Feedback › Report: one box, an optional reply address, one *Include details* switch, Send.
  The fine switches and the exact text sit under *See exactly what's sent*. GitHub, Copy and Save
  are quiet links.
- `bug_report_send` (Rust) posts the redacted preview to `report.lensdesktop.com/v1/report`.
- `tools/report-relay` (Cloudflare Worker, free tier): checks shape and size, rate-limits, files an
  issue in `CamptonsWorld/LensUI-reports` with a fine-grained token that can only touch that repo.
- Privacy docs and the network inventory name the new host.

**Before it ships:** the inbox repo, the token and the Worker must exist (setup in
`tools/report-relay/README.md`). Until then Send answers "Couldn't reach the report service" and
points to Copy or Save; nothing else breaks.

## Wave 2 (next)

- **Replies in Lens.** The relay answers with a reference and a private receipt; Lens keeps it and
  shows Campton's or Claude's public reply on that issue in Help & Feedback, so people hear back
  without leaving an email. Needs a `GET /v1/report/<id>?receipt=` on the relay.
- **Mission Control › Feedback** reads the inbox repo beside LensUI's issues
  (`src/missioncontrol/api.ts` `REPO` is LensUI only today).
- Promote an inbox report to a public LensUI issue (without the log) in one press.
