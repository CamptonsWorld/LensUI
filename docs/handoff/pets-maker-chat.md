# Hand-off: Pet maker, pet.md and pet chat

Keep this current as work lands, so another session (or Campton's PC) can pick it up mid-way.

| | |
|---|---|
| Ask | Campton's 12/3 notes, "Desktop Pets": a pet creation mode, a pet.md for people's agents, a pet chat window |
| Plan | [docs/plans/pets.md §10](../plans/pets.md#10-pet-maker-petmd-and-pet-chat) |
| Branch | `claude/project-thread-ls09qb` (CamptonsWorld/LensUI), from `main` at `05bde66` |
| Thread | "Add pet creation mode and pet chat" in the Lens Desktop project |

## State

- [x] Plan written (pets.md §10, decisions D4-D6, study log)
- [x] `docs/pet.md` written; `lens://pet/spec` serves it (spec_resource.md removed)
- [x] Painted sheets on the pet's grid drawn crisp (render.ts)
- [x] Rust: `pets/chat.rs` (log, per-app cursors), commands, `lens_pet_say` / `lens_pet_listen`
- [x] Windows `petmaker` and `petchat` (tauri.conf, LAZY_LABELS, capabilities, main.tsx)
- [x] Pet maker UI (`src/pets/maker/`), Save the set
- [x] Pet chat UI (`src/pets/chat/`), pet menu rows, bubbles
- [x] Docs: PETS.md, MCP.md, LENS_FOR_AGENTS.md, catalogue
- [x] Tests (bun: full suite green locally), voice check (lens-voice + lint:voice), screenshots (tools/parity/pets/maker.mjs)
- [x] PR 32 open; Rust compiles in CI (Windows build, cargo check, IPC types, frontend tests, visual parity, install all green on 55a9380)
- [ ] Merged (waits for Campton's ask). Two red checks aren't from this PR: Fluidity fails on 13 stale Lens Browser goldens (same on `fable/a1`, fixed on `fable/b1`), and Windows E2E failed on Dock search open and VS Code maximise timing. Merge main into this branch once the Fable pass lands, then re-run.
- [ ] Tried on a real PC

## How to test (once built)

1. Settings › Pets › Make a pet › Open Pet maker. Walk all six steps; Adopt at the end.
2. On the last step press Save the set: a PNG with 20 rows and a .lenspet land in Downloads.
3. Click the pet › Chat with <name>. Ask Lens something; the pet thinks, then is pleased.
4. Turn on MCP (Settings › Lens Magic), connect Claude Code, switch the chat to Connected apps, type a message, and
   ask Claude Code to call `lens_pet_listen` then `lens_pet_say`. The answer shows in the chat and as a bubble.

## Next steps / notes

- Rust could not be compiled in the cloud container (no GTK); `pets/chat.rs`'s pure parts were tested in a scratch crate. Watch the first CI run for compile errors in `pets/chat.rs` (Tauri commands), `control/tools.rs` and `control/lens.rs`.
- Not done yet: a control catalogue entry to open the Pet maker; a "keep chats" switch; Lens doing things from the pet chat (D6).
- Screenshots: /mnt/project-files/pets-maker-chat/ (project files), made with `node tools/parity/build.mjs && node tools/parity/pets/maker.mjs`.
