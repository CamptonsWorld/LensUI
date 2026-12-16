# Lens Chat and Lens Forum for 0.7.5: plan and hand-off

Status: **wave 0 (playground) built** · Branch `claude/project-thread-uj1ir7` into `release/0.7.5` · Due with 0.7.5, Tuesday 2026-12-22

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

## Proposed 0.7.5 scope (waiting on Campton's pick)

Recommended: **Chat ships, Forum becomes an invited-tester preview.**

1. **Lens Chat, visible in 0.7.5:** chats saved on disk (`%APPDATA%\LensUI\chat\`, with the window-storage copy moved over once), key entry inside the character sheet, polls drawn in chats, and a real-PC pass of the chat looks.
2. **Lens Forum, still behind `COMMUNITY_ON`:** the parked full-page work finished on the playground, the moderator screen, and the Lens ID screens, so that the day the address is live, turning it on is a build setting. Going live needs Campton's DNS and go-live steps, which are not something a cloud thread can do.
3. **Chat between people:** stays hidden in 0.7.5. Sealing needs Rust on CAMPTOP and two real PCs; it's a 0.8 job.

## Waves after the pick

1. Chat on disk + key entry in the sheet (Rust command + migration, tests).
2. Polls drawn in chats; look pass with before/after shots from the playground.
3. Forum: moderator screen and Lens ID screens on the playground.
4. Forum full-page site: finish from PARKED.md, behind the site switch.
5. Voice check, `bun run lint:voice`, LENS_FOR_AGENTS.md, CHANGELOG, guide index.

## Decisions

- 2026-12-16: one branch for this thread, PR into `release/0.7.5`, so the release branch only takes finished waves.

## Hand-off

If this thread stops, start from here:

- Branch `claude/project-thread-uj1ir7`. Run `bun install`, then `bun run community:play`.
- Screens of each iteration: project files `chat-forum-075/`.
- Next step: the first wave in "Waves after the pick", once Campton picks a scope.
