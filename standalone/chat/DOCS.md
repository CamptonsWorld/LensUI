# Lens Chat: how it works

The bottom doc. [README.md](README.md) says what Lens Chat is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
Lens Chat (core app "messages")                    the Lens core-app window
 ├─ chat list    React                              characters, pet, messengers, Matrix rooms
 └─ right pane   React                              a character's chat (LensChat) or a messenger (BridgePane)
```

- **One app, old id.** Lens Chat replaced Lens Messages and kept the `messages` core-app id, so settings and the Dock pin carry over. The window itself is `src/coreapps/apps/Messages.tsx` in Lens (a seam, not in this repo).
- **Characters bring their own model.** Each ask carries the character's persona, the primer and its AI and model (`AiRequest.cloud_preset`, `model`) through Lens Magic's client. ChatGPT maps to the OpenAI preset until Sign in with ChatGPT lands; Claude, Gemini and local use Lens Magic's own routes.
- **Messengers are read, not scraped.** Web-app messengers run in Lens Browser spaces; the Rust side parses the unread count from the page title and drops the title. Matrix is a real client for the person's own homeserver; sending goes through the approval card shared with Feeds.
- **Files.** Characters' chats live in the window's storage (`lens.chat.v1`) today; moving them to `%APPDATA%\LensUI\chat\` is still to do (wave 2 of the plan). Matrix keeps only its access token, in the vault.

The plan, the research on each AI's sign-in and the honest limits are in [`docs/plans/lens-chat.md`](docs/plans/lens-chat.md). How each messenger is reached is in [`docs/MESSAGES.md`](docs/MESSAGES.md).

## Map of the code

### Window (`src/chat/`)

| File | Job |
|---|---|
| `LensChat.tsx` | The window: chat list, search, conversation, composer, the + menu for new characters |
| `model.ts` | The pure model: contacts, messages, list order, previews, times, day chips, reactions, receipts, Lens Messages rows |
| `Bubble.tsx` | One message: text, quoted reply, media grid, voice message, translation, time, receipt, reactions |
| `Extras.tsx` | The pop-outs: emoji picker, voice recorder, the Lens menu (suggest a reply, sum it up), quick reactions, message info |
| `Avatar.tsx` | Faces: photo, initials, icon or a pet drawn by Lens's pet renderer, with a presence dot |
| `AboutSheet.tsx` | The character sheet: name, face, AI and personality; for people and groups, who they are |
| `agents.ts` | Characters: each AI's connect route, `newAgent`, the persona text, `readSelfChange` (a character changing its own face), `askAgent` (streams one reply) |
| `primer.ts` | What every character reads first; kept in step with `docs/LENS_CHAT_AGENTS.md` |
| `store.ts` | The starter chat with Lens, and loading and saving chats from the window's storage |
| `BridgePane.tsx` | A Lens Messages conversation in the right pane: open the app, catch up, reply through the approval card |
| `chat.css` | The look: Obsidian by default, luminance steps, 1 px hairlines, the open and close motion |

### Host (`src-tauri/src/messages/`)

| File | Job |
|---|---|
| `mod.rs` | `Conversation`, settings, state and `inbox()` |
| `catalogue.rs` | The messengers Lens can host, each one's honest route, hosts and toast names |
| `badges.rs` | Unread from a page title, keyword mentions, the badge label |
| `spaces.rs` | Which messenger a browser tab belongs to, and unread summed over its open tabs |
| `focus.rs` | Focus modes (All, VIP and mentions, Snooze) and when to alert |
| `matrix.rs` | Matrix login, light sync, send, room merge; encrypted rooms show a note, not text |
| `tests.rs` | Unit tests for titles, each app's hosts, focus, Matrix parsing, inbox order and per-tab sums |

## Seams: where Lens Chat meets the rest of Lens

Lens Chat imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why Lens Chat needs it |
|---|---|---|
| Buttons, motion, toasts | `src/ui/` | The shared look, presses and error toasts |
| The AI client | `src/ai/` | One ask path for every character, streamed replies |
| Lens orb | `src/presence/`, `src/styles/` | The orb on the Lens menu |
| Pet faces | `src/pets/` | Starter pets and the renderer behind pet avatars |
| Lens Messages | `src/messages/`, `src/feeds/` | The inbox model, the conversation view and the shared approval flow for Matrix replies |
| Opening apps | `src/browser/api.ts` | Opens a messenger's space in Lens Browser |
| Crash safety, guide | `src/failsafe/`, `src/guide/`, `src/snip/api.ts` | Pulled in by the pieces above |
| Rust core | `src-tauri/src/{feeds,coreapps,failsafe,media,...}` | Approvals shared with Feeds, the core-app window, crash safety |

Not carried, because the mirror stops at Lens's hubs (`rustSeams` in `standalone/parts.json` in Lens): the commands in `src-tauri/src/commands/messages.rs`, the title watcher in `src-tauri/src/browser/titles.rs`, and Lens Magic's per-ask overrides in `src-tauri/src/ai/`.

`MIRROR.json` lists every carried file and the Rust modules it reaches. The Rust side is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only Lens Chat is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

Lens Chat's tests live in Lens: `src/__tests__/chatModel.test.ts` (9 tests: list order, previews, times, Lens Messages rows, day chips, reactions, receipts, a character's face change refused for web pictures, the primer and the agent page in step), `src-tauri/src/messages/tests.rs` (`cargo test messages::`), and the parity gallery in `tools/parity/chat/` (screenshots on two looks, page errors, overflow). They run on every Lens change before this repo is rebuilt.

Not checked yet: Lens Chat in the real Lens window on a PC, microphone recording, and title badges with signed-in Slack or Discord tabs. The per-ask AI override wasn't compiled where it was written; Lens's Windows CI build is the check.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. Characters are contacts the person named, so their names may show; Lens's own chrome still says Lens (VOICE_AND_STYLE §3.2, plan §5). If you change `src/chat/primer.ts`, change `docs/LENS_CHAT_AGENTS.md` with it. `LENS_FOR_AGENTS.md` describes everything Lens does.
