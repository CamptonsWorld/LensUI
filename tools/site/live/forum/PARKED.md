# Full-page Lens Forum site (parked)

Parked on Dec 10, 2026 at ORION's word: "Let's tuck away forum for a later version cant do dns right now".
The forum stays hidden (LENS_SITE_COMMUNITY off, LENS_COMMUNITY off). Nothing here is wired into the site build.

## Done (with tests)
- Lens server: POST /forum/leave (posts stay as "Former member"; follows, saved, reads, mutes, notifications cleared).
- Lens server: "This is a bug" on a new topic copies it to the bug relay (RELAY_URL + FORUM_KEY, source "forum").
- local.mjs reads LENS_SERVER_ORIGINS.
- `bun test src/__tests__/lensServer.test.ts`: 20 pass.

## Started (not built or run yet)
- tools/site/live/forum/data.ts: server/preview data, sign-in, moderator calls, leave.
- tools/site/live/forum/parts.tsx: faces, badges, icons, sheets, house rules, make-a-Lens-ID form.
- tools/site/live/forum/app.tsx: full-page forum (boards, topic page, compose with bug box, member page, my page, moderator page).

## Left to do
- main.tsx entry and forum.css (from the mock-up: https://claude.ai/artifact/AbKidnFSN2hmJ3enPbpoDp).
- build-live.mjs entry, community.mjs/build.mjs wiring, split LENS_SITE_COMMUNITY into forum and chat switches.
- Docs, CHANGELOG, PRIVACY.md/README wording, guide index regen, site build + check.mjs.
- Go-live: DNS for lensdesktop.com on Cloudflare (or another address), setup-cloudflare.ps1, ORIGINS/MAKERS, house rules OK.

Plan: https://claude.ai/artifact/DSZ3gmRxYTzBnd67SmwCgr
