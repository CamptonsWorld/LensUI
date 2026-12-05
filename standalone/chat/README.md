# Lens Chat

Your people, your messengers and the characters you make, in one chat list on your PC. Name a character, give it a face, and talk to it through the AI you picked.

This repo is Lens Chat on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **One list.** Characters, your desktop pet, your messengers and Matrix rooms side by side, with unread and mention badges. Narrow windows show one pane at a time.
- **Characters with their own model.** Make Lumina on Claude and Christopher on ChatGPT, or use Gemini or a model on this PC. Each one keeps its own AI, model, name, face and personality.
- **Faces that change.** Initials, an icon, a photo you added, or a pet. A character can change its own name or face, and you get an Undo.
- **A chat that feels like texting.** Reactions, quoted replies, day chips, receipts, an emoji picker and a voice recorder. Ask Lens to suggest a reply or sum up a chat.
- **Your messengers, as they are.** Slack, Discord, WhatsApp and the rest stay their own web apps. Lens reads only the unread count in the page title, and Matrix replies wait for you.
- **Your PC, no telemetry.** Chats stay on this PC. A character's messages go only to the AI you picked for it.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/chat/` | The chat window: chat list, conversation, bubbles, the character sheet, the pop-outs around the composer |
| `src-tauri/src/messages/` | The Rust side of your messengers: which apps, unread from page titles, focus, Matrix |
| `docs/` | Lens Chat's own docs: the plan, the page every character reads first, and how messengers are reached |
| everything else | Shared Lens pieces Lens Chat imports (buttons, motion, the Lens orb, the AI client, pet faces, the Lens Messages inbox), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Chat runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases) and open Lens Chat from the Dock.

Running this repo as its own app is the next step: a small host that opens only the chat window. It's wave 3 of Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

Lens Chat is new and hasn't been checked in the real Lens window on a PC yet. Sign in with ChatGPT isn't built: a ChatGPT character uses an OpenAI key for now.

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
