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
- [ ] Painted sheets on the pet's grid drawn crisp (render.ts)
- [ ] Rust: `pets/chat.rs` (log, per-app cursors), commands, `lens_pet_say` / `lens_pet_listen`
- [ ] Windows `petmaker` and `petchat` (tauri.conf, LAZY_LABELS, capabilities, main.tsx)
- [ ] Pet maker UI (`src/pets/maker/`), Save the full set
- [ ] Pet chat UI (`src/pets/chat/`), pet menu rows, bubbles
- [ ] Docs: PETS.md, MCP.md, LENS_FOR_AGENTS.md, catalogue
- [ ] Tests, voice check, PR

## How to test (once built)

1. Settings › Pets › Make a pet › Open the Pet maker. Walk all six steps; Adopt at the end.
2. On the last step press Save the full set: a PNG with 20 rows and a .lenspet land in Downloads.
3. Click the pet › Chat with <name>. Ask Lens something; the pet thinks, then is pleased.
4. Turn on MCP (Settings › Lens Magic), connect Claude Code, switch the chat to Connected apps, type a message, and
   ask Claude Code to call `lens_pet_listen` then `lens_pet_say`. The answer shows in the chat and as a bubble.

## Next steps / notes

- (filled in as work lands)
