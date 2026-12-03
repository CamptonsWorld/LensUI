# Hand-off: Lens Chat

Updated 2026-12-03 (cloud thread "Build Lens Chat with AI agents"). Plan: [docs/plans/lens-chat.md](../plans/lens-chat.md).

## Where things are

- Branch: `claude/project-thread-51ncsb` on CamptonsWorld/LensUI. Commits as CamptonsWorld (noreply).
- Copies of this file and the plan: `C:\Users\campw\Desktop\LensUI-handoff\lens-chat\` on CAMPTOP.
- Reference images (not in the repo): project files `lens-chat/refs/`.

## Done

- Plan written (ask verbatim, audit, sign-in research, waves).
- Wave 1: `src/chat/` (model, Avatar, Bubble, Extras pop-outs, LensChat, BridgePane, AboutSheet, store, agents, primer). The Lens Messages core app is now Lens Chat (same id `messages`, window 900×640). Gallery `tools/parity/chat` with overlays; shots in project files `lens-chat/shots/` and on the Desktop copy.
- Wave 2 part: each character keeps its own AI (`AiRequest.cloud_preset`/`model`, Rust `AiRequest::apply_overrides`), character sheet, self face change + Undo, primer `docs/LENS_CHAT_AGENTS.md`.

## Next

1. Check the Windows CI build compiles the Rust change (not compilable in the cloud container).
2. Run Lens on CAMPTOP, open Lens Chat, make a character, talk to it (needs a key in Settings › Lens Magic for Claude/Gemini/OpenAI, or Ollama).
3. Wave 2 rest: chats on disk, key entry in the sheet, Sign in with ChatGPT (read OpenAI's UI/UX guidelines page first).
4. Wave 3: pets (needs PR 32 merged): "Give <name> a pet", pet chat = character chat.
5. Wave 4: theme setter; wave 5: TribeCode tribe as a group chat.

## Open decisions

- Agents talking to each other in a Lens group chat.
