# Lens Forum and the Lens server: plan

Status: **wave 1 built, hidden, not live** · Owner thread: "Build Lens forum and messaging" · References: [FORUM.md](../FORUM.md), [LENS_SERVER.md](../LENS_SERVER.md)

## The ask

Campton, 2026-12-09:

> Let's consider a deep-level build-out of a forum and instant messaging system as well that comes with Lens and works with Lens ID, again in our streamline aesthetic with our documentations and reference MDs for these new product creations. Build them out, make them special, add every requested instant messaging feature and forum feature, and make the forum look slick, and do a design mock-up for me as we build the ins and outs of these things with Fable.

Then: "add sweeping host of themes and theme creator for the lens chat and instant messaging too, as replete as our other programs", the choice "Own Lens server on Cloudflare", and "build it".

Design mock-up (forum home, a topic, chat with people, chat themes): https://claude.ai/artifact/5eLxrnB4CLrS2G2rRkT3UN

## What makes it Lens's own

- **No sign-up.** The Lens ID is the account. Reading is open; the first post signs in with one key press and no form.
- **It lives in Lens.** A core app with the Lens frame, the Lens theme, links that open in Lens Browser, and looks shared as `.lenstheme` files in the Themes board.
- **Calm by design.** Word reactions instead of emoji walls, one level of reply nesting, an answer at the top of a question, a "Waiting for you" card instead of a red badge count.
- **Honest about privacy.** One table in the server doc says what the server knows and doesn't.

## "Every requested feature", and where each stands

| Asked for in forums everywhere | Wave 1 (built) | Later |
|---|---|---|
| Boards, tags, search, sort | Yes | Full-text search |
| Topics, replies, quotes, mentions | Yes | |
| Rich text, code blocks | Yes, safe subset | Pictures, link previews |
| Reactions, accepted answers | Yes | |
| Polls | Yes | Multi-choice polls |
| Follow, notifications, saved, drafts | Yes | Bar notifications, email is never planned |
| Profiles, trust levels, roles | Server yes | Profile page, badges |
| Reports, auto-hide, mute, moderator tools | Server yes, report and mute in app | Moderator screen in the app |
| Edit history | Server yes | Shown to readers |
| Private messages | That is Lens Chat ([lens-chat-people.md](lens-chat-people.md)) | |

## Release gate

Lens Forum stays hidden until every line below is true: no window, Dock pin or name to open it by, nothing about it in Help, and Lens Magic doesn't know it. One switch, `LENS_COMMUNITY=1`, shows it everywhere (`COMMUNITY_ON` in `src/features.ts`, `community_available` in `src-tauri/src/coreapps/mod.rs`, `LENS_COMMUNITY` in `tools/guide/hidden.mjs`).

1. Rust builds and `cargo test identity` passes on CAMPTOP (the new `identity_sign_in` command has not been compiled).
2. The forum is run on a real PC against `bun tools/lens-server/local.mjs`: make a Lens ID, post, reply, react, vote, report.
3. Campton has said yes to each "Going live" step in `tools/lens-server/README.md` (Cloudflare Worker, D1, the address, the secret).
4. House rules and a privacy note exist and are linked from the forum (wording is Campton's, with a lawyer before the public can post).
5. At least two moderators besides Campton, or posting limited to invited testers.
6. The feature is added to setup's catalogue and the Guide lesson list.
7. The privacy policy and README are reworded first. Today they say Lens has no account and sends nothing to its makers, which is true while the forum is hidden. A live forum is the makers' own server and a Lens ID is a kind of account, so those sentences (listed in `docs/claims.md`) must change before the switch is on.

## Waves

1. **Built:** server, sign-in, forum screens, tests, screenshots, docs.
2. Real-PC pass, Lens ID screens (make, export, move to a new PC), moderator screen.
3. Go live for invited testers.
4. Pictures, profile pages, Bar notifications, `lens://forum` links.

## Open questions for Campton

1. The address. Proposed `community.lensdesktop.com`; it is compiled into the app as the only server Lens will sign in to.
2. Who moderates at the start, and is the first group invited 18+ testers (as the chat plan recommended)?
3. House rules, and what happens to someone's posts when they leave (kept without the name is what the server does today).
4. ~~Should the website show the forum read-only?~~ Decided 2026-12-09 by Campton: the forum works on the website as well as in the app, posting included. Built as the site's Forum page (`tools/site/live/surfaces/forum.tsx`); it turns on with step 9 of `tools/lens-server/README.md`. Still open here: topic pages a search engine can read (the page is one window today, so topics have no address of their own beyond `forum.html#topic/<n>`).
