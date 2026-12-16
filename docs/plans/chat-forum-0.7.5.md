# Lens Chat and Lens Forum for 0.7.5: plan and hand-off

Status: **wave 0 (playground) built, waves 1-2 (chats on disk, key entry) in review** · Branch `claude/project-thread-uj1ir7` into `release/0.7.5` · Due with 0.7.5, Tuesday 2026-12-22

## The ask

Campton, 2026-12-16: "bring up buddy work in a new thread and chat and forum in a new thread so that we can begin developmental work ... development work to keep it organized today."

This plan sits on top of the earlier ones and doesn't repeat them:

- [lens-chat.md](lens-chat.md): Lens Chat with named characters, each with its own AI (shipped in 0.7).
- [lens-chat-power.md](lens-chat-power.md): chat that does what it says (tabs, PC actions, one-click local model).
- [lens-chat-people.md](lens-chat-people.md): chat between people (model, mailbox and looks built; sealing not built).
- [lens-forum.md](lens-forum.md): Lens Forum and the Lens server (wave 1 built, hidden).
- `tools/site/live/forum/PARKED.md`: the full-page website forum, parked on Dec 10 because the DNS wasn't ready.

## Where things stand on `release/0.7.5` (2026-12-16)

| Part | State | Shown to people? |
|---|---|---|
| Lens Chat, characters with their own AI | Built, shipped in 0.7 | Yes |
| Chat looks (25 themes, look page, per-chat looks) | Built | Yes, not yet checked on a real PC |
| Chats saved on disk | Not built: chats live in the window's storage (`src/chat/store.ts`) | n/a |
| Chat between people | Model, mailbox, safety words built; sealing (OpenMLS) and sending not built | No (`COMMUNITY_ON`) |
| Lens Forum window | Built against the real server code, with tests and screenshots | No (`COMMUNITY_ON`) |
| Lens server (Cloudflare Worker + D1) | Built and tested locally | Not online: needs DNS and Campton's go-live steps |
| Website Forum and Chat pages | Built, then taken off the site | No (`LENS_SITE_COMMUNITY`) |
| Full-page website forum | Started, parked | No |

The forum's release gate (lens-forum.md) still has every line open: a CAMPTOP Rust build of `identity_sign_in`, a real-PC run, the go-live steps, house rules and privacy wording, moderators, setup and Guide entries, and the privacy policy and README reworded.

## Wave 0: a living mock-up (built)

`bun run community:play` opens http://127.0.0.1:5190/play: Lens Chat (every gallery scene) and Lens Forum (against the real Lens server code on an in-memory database, the same sample forum the screenshots use) side by side, in Obsidian or Alabaster Daylight. Any edit under `src/` rebuilds and reloads the window it touches, with no Tauri build. A build error keeps the last good build on screen and is reported in the terminal.

Files: `tools/community/play.mjs`, `tools/community/play/` (hub page, reload script). It reuses `tools/parity/chat/entry.tsx` and `tools/parity/forum/{entry.tsx,seed.mjs}`, so a new scene added for the screenshot rigs appears in the playground too.

## 0.7.5 scope

Campton picked on 2026-12-16: **Chat ships, and the Forum goes live too** (Campton sets up the DNS and Cloudflare steps this week; invited testers can post).

1. **Lens Chat, visible in 0.7.5:** chats saved on disk (`%APPDATA%\LensUI\chat\`, with the window-storage copy moved over once), key entry inside the character sheet, polls drawn in chats, and a real-PC pass of the chat looks.
2. **Lens Forum, live for invited testers:** the parked full-page work finished on the playground, the moderator screen, the Lens ID screens, house rules and privacy wording (drafted here, worded finally by Campton), then the go-live steps in `tools/lens-server/README.md`. The DNS, Cloudflare account, `wrangler` steps and secret are Campton's; the app ships with `LENS_COMMUNITY=1` only once `/forum/boards` answers at the live address.
3. **Chat between people:** stays hidden in 0.7.5. Sealing needs Rust on CAMPTOP and two real PCs; it's a 0.8 job.

## Waves

1. Chat on disk (built: `lens_chat_load`/`lens_chat_save` in `src-tauri/src/commands/lens_chat.rs`, `src/chat/disk.ts`, `chooseChats` in `src/chat/store.ts`, tests `chatStore.test.ts` and Rust `lens_chat_*`; the window's copy still draws the list at once and moves to disk the first time). 
2. Key entry in the character sheet (built: `src/chat/keys.ts` pure checks, `keysLive.ts` on Lens Core's `ai_set_secret`, the row in `AboutSheet.tsx`; playground scene `key`; shots in project files `chat-forum-075/key-entry-*`).
3. Polls drawn in chats; look pass with before/after shots from the playground.
4. Forum: moderator screen and Lens ID screens on the playground.
5. Forum full-page site: finish from PARKED.md, behind the site switch.
6. Voice check, `bun run lint:voice`, LENS_FOR_AGENTS.md, CHANGELOG, guide index.

## Decisions

- 2026-12-16: Campton chose "Also take the Forum live" for 0.7.5.
- 2026-12-16: one branch for this thread, PR into `release/0.7.5`, so the release branch only takes finished waves.

## Hand-off

If this thread stops, start from here:

- Branch `claude/project-thread-uj1ir7`. Run `bun install`, then `bun run community:play`.
- Screens of each iteration: project files `chat-forum-075/`.
- Next step: polls drawn in chats, then the forum's house rules, privacy wording and moderator screen. Rust for wave 1 has not been compiled here (no GTK in the cloud); Windows CI or CAMPTOP is the check.

## Go-live wording (draft, for Campton's OK)

House rules: already written (`RULES` in `tools/site/live/forum/parts.tsx`, seven rules, 18+). The app's forum shows the same list. They need Campton's yes, and a lawyer's read before the public can post. Invited testers can post sooner.

Privacy policy and README: these three sentences stop being true once the forum is live, and `claims.test.ts` holds them. Proposed replacements, made in the same PR that turns on `LENS_COMMUNITY=1`:

| Today | Proposed |
|---|---|
| PRIVACY: "It has no account, no telemetry, no analytics and no ads, and the people who make it receive nothing from your copy of Lens." | "It has no telemetry, no analytics and no ads. The only thing its makers receive is what you choose to post in Lens Forum, under your Lens ID, which is a key on your PC with no email or password." |
| README: "No telemetry and no account" | "No telemetry, and no email or password: your Lens ID is a key on your PC" |
| claims.md rows `receive nothing from your copy of Lens`, `nothing is sent to its makers`, `No telemetry and no account` | Reworded to match, each pointing at `lensServer.test.ts` (reads carry no identity; posting sends only the ID card, the name and the post). |

PRIVACY also gets a "Lens Forum" section: what the server keeps (posts, ID, name, picture, reactions, reports), how long, what Leave does (posts stay as "Former member"), and who can see reports (moderators only).
