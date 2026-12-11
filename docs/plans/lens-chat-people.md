# Lens Chat with people: plan

Status: **model, mailbox and looks built; sealing and transport not built** · Owner thread: "Build Lens forum and messaging" · References: [CHAT_PEOPLE.md](../CHAT_PEOPLE.md), [CHAT_THEMES.md](../CHAT_THEMES.md), [LENS_SERVER.md](../LENS_SERVER.md)

The ask is quoted in [lens-forum.md](lens-forum.md). This plan builds on the 2026-12-08 assessment (plan doc: https://claude.ai/artifact/4JTWM3vdtWPHy7RyaC8SjH).

## Decided

- **Where it runs:** Lens's own server on Cloudflare (Campton, 2026-12-09). The mailbox is part of the same Worker as the forum.
- **Chat looks** are part of `.lenstheme` as an optional `chat` part (agreed with the Lens Studio work).

## Built in this wave

- The blind mailbox: key packages, contacts, message requests with proof of work, block at the server, 30-day expiry, leave.
- The conversation model: every message feature as an event, applied in any order, with receipts, typing, disappearing timers, groups, polls and an outgoing queue.
- Safety words for checking a contact.
- Chat looks: 25 themes, the look page, per-chat looks, save and share.

## "Every requested feature", and where each stands

| Asked for in messengers everywhere | Model | On screen | Travels between PCs |
|---|---|---|---|
| Text, replies, mentions, edit, delete, reactions, pins | Yes | Yes (Lens Chat's existing UI) | No |
| Read and delivered receipts, typing | Yes | Yes | No |
| Voice messages, pictures, files, stickers | Yes | Yes | No (needs file storage too) |
| Groups, admins, polls | Yes | Partly (polls not drawn yet) | No |
| Disappearing messages | Yes | No | No |
| End-to-end encryption, verification | Safety words | No | No |
| Message requests, block, report | Server | No | n/a |
| Themes and a theme maker | Yes | Yes | n/a |
| Voice and video calls | Not planned for the first version | | |

The last column is one piece of work: MLS sealing in Rust (OpenMLS), keys kept beside the Lens ID keys, and the send and collect loop. It needs CAMPTOP to build and two PCs to prove.

## Release gate

People chat stays hidden until:

1. Sealing is built, and a message goes between two real PCs and survives one being offline for a day.
2. A wrong safety word, a changed ID and a blocked sender each behave as the reference says, on real PCs.
3. Contacts screens exist: add by card, link or QR; requests; block list.
4. The forum's gate is met (same server, same rules).
5. An outside review of the sealing code before the public can use it.

## Still open from the earlier plan (Campton's to decide)

1. First version scope: 1:1 text only, or groups from day one.
2. First users: invited 18+ testers before anyone else.
3. Reports from chat: go through the existing report relay to the private repo, with the reporter choosing which messages to include.
4. A lawyer's read of terms, privacy and what must be kept or handed over, before public launch.
5. Whether a Lens ID can be found by its short ID, or only by card, link and QR (recommended: only those).
6. Backups: chats live on the PC. Offer an export, or sync between a person's own devices.
7. Phones: Lens Mobile as a second device on the same ID, later.
8. Bridges to other messengers stay in Lens Messages and are not mixed into people chat.
