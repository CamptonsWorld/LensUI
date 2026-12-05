# Lens Pets: how it works

The bottom doc. [README.md](README.md) says what Lens Pets is; this says how it's built, where each piece lives, and how it plugs into the rest of Lens. Written for builders and for AI agents working on the code.

## Shape

```
pet-main, pet-<n>    one transparent, click-through window per display     the pet, drawn on a canvas
petmaker             the full-screen Pet maker                             six steps, nothing saved before Adopt
petlab               the Pet lab                                           a live scene, every move on a button
petchat              the pet chat                                          Lens, or connected apps over MCP
host loop            one Rust thread while a pet is wanted                 placement 2 s · env 1 s · world 0.5 s or 5 s · hit test ~30/s
```

- **A pet is a small JSON file.** `PetSpec` in `src/pets/types.ts`: body plan, size, two to five colours, parts, eyes, an accessory, five personality sliders and a seed. The generator draws every pose from it, so an AI or an MCP client fills in a spec and never paints pixels. 14 body plans, 20 poses, 12 starters.
- **One gate for every pet from outside.** AI replies, `lens_pet_create`, `.lenspet` and Codex imports all pass `sanitizePetSpec` (`src/pets/art/validate.ts`); Rust checks MCP specs again with `check_ai_spec`. Colours only as `#rrggbb`, a painted sheet only as an inline PNG, never a web address.
- **Pure engine, thin surfaces.** The behaviour (`step`), the calm-down rules (`effectiveLevel`) and the world geometry are seeded pure functions with no DOM. The windows only draw what the controller says.
- **Click-through except the pet.** The page reports the pet's rectangle (`pet_set_hit_rect`); the host loop reads the real cursor and toggles click-through. The windows never take focus and are excluded from capture (`WDA_EXCLUDEFROMCAPTURE`), except while the Pet lab is open.
- **Decorative only.** Nothing the pet does gates or slows Lens Magic. Bubbles are one line and never show code, file paths or web addresses.
- **Files.** Pets are `%APPDATA%\LensUI\pets\<id>.json`, written atomically. Removing a pet moves it to `removed\`; nothing is deleted. The chat lives in memory and is gone after a restart.

The full design, the waves and the known gaps are in [`docs/plans/pets.md`](docs/plans/pets.md); the person's guide is [`docs/PETS.md`](docs/PETS.md). None of it has run on a real PC yet (§7.1 of the plan is the first-run checklist).

## Map of the code

### Art (`src/pets/art/`)

| File | Job |
|---|---|
| `generate.ts` | The pixel generator: a `PetSpec` to every pose as palette-indexed frames, built from rounded primitives with form shading |
| `palette.ts` | Four-step hue-shifted ramps from one base colour in OKLCH |
| `render.ts` | Draws frames nearest-neighbour at a whole-number zoom; draws a painted sheet smoothly scaled |
| `starters.ts` | The 12 starter pets, picked to read on dark and light desktops |
| `roll.ts` | Roll: a seeded random pet within taste rules (at most two extras) |
| `describe.ts` | Describe: a keyword map from words to a spec with no AI, and the prompt the person's AI gets |
| `validate.ts` | `sanitizePetSpec`, the gate every outside pet passes |
| `codex.ts` | Reads a Codex pet (`pet.json` plus an 8 × 9 sheet) and maps its rows onto Lens poses |
| `sheetPng.ts` | The full set as one PNG, the atlas a painter can paint over and hand back |

### Life (`src/pets/life/`)

| File | Job |
|---|---|
| `behaviour.ts` | The state machine: a pure, seeded `step` with weighted intents, gravity, floors, walls and where it roams |
| `visibility.ts` | The presence ladder and `effectiveLevel`: hides in full screen and games, rests in meetings and Do Not Disturb, sleeps when you're away |
| `world.ts` | The surfaces a pet can stand on and climb, from the Dock, the Top Bar and window rects |
| `magicLink.ts` | Lens Magic's state (thinking, acting, waiting, done, error) as poses and one-line bubbles |
| `notices.ts` | What the pet tells you: one bubble at a time, the app's name and title only, "3 new" when they pile up |

### On the desktop, making and chatting

| File | Job |
|---|---|
| `types.ts` | The shared contract: `PetSpec`, poses, levels, world, settings and their defaults |
| `desk/controller.ts` | Glue between Rust's events, Lens Magic's presence, the pointer and the engine: what to draw, the hit rect, the frame rate |
| `desk/PetMenu.tsx`, `desk/PetMenu.css` | The pet's own menu: Chat, Pet it, Settle down, Put away, Pet maker, Ask Lens Magic |
| `studio/PetStudio.tsx`, `studio/studio.ts`, `studio/studio.css` | Make a pet in Settings › Pets: starters, Roll, Describe, Tweak, Adopt and Undo, `.lenspet` export and import |
| `studio/PetCanvas.tsx` | A live pet on a canvas, one shared frame clock, a still frame with reduced motion |
| `studio/askAi.ts` | One text answer from the AI picked in Lens Magic, with a fallback to the keyword map |
| `maker/PetMaker.tsx`, `maker/maker.ts`, `maker/maker.css` | The full-screen Pet maker: six steps, the full set, Save the set |
| `lab/LabDemo.tsx` | The Pet lab's live demo: the real controller on a small strip of desktop |
| `chat/chat.ts` | The pet chat's pure parts: messages, the words Lens is asked with, what it says when nobody can answer |

### Host (`src-tauri/src/pets/`)

| File | Job |
|---|---|
| `mod.rs` | Window planning, hit testing, the pet shelf (save, list, remove, previews), `check_ai_spec`, the commands and events |
| `win.rs` | The host loop: places one window per display, sends `pet://env` and `pet://world`, toggles click-through over the pet |
| `env.rs` | Reads the calm-down facts from Windows: full screen, games, Do Not Disturb, the microphone in use, battery, idle time |
| `lab.rs` | The Pet lab, the pet's layer in front of or behind the Dock, and one move on demand (`pet_do`, `lens_pet_do`) |
| `chat.rs` | The pet chat: talk to Lens, or leave messages for connected apps (`lens_pet_listen`, `lens_pet_say`) with a read cursor per app |
| `tests.rs` | Rust unit tests: defaults match the frontend, hiding rules, window plans, hit rects, ids, sizes, the shelf, AI-made previews |

## Seams: where the pets meet the rest of Lens

Lens Pets imports a few things that belong to all of Lens. They are copied into this repo exactly, so nothing dangles, but they are Lens's to change:

| Seam | From | Why the pets need it |
|---|---|---|
| Buttons, motion, toasts | `src/ui/` | The shared look and the open/close glide of the pet's menu |
| The Lens orb | `src/presence/`, `src/browser/heroLogo.ts` | The orb can roam instead of a pet; the Pet lab shows it |
| The AI client | `src/ai/` | Describe and naming ask the AI the person picked; today's AI events drive Magic's state |
| Crash safety | `src/failsafe/` | The call logging the shared buttons and hints use |
| Rust core | `src-tauri/src/{app,commands,config,presence,voice,win_mcp,...}` | Window placement and click-through, the settings, game and meeting signals, cleaning MCP text |
| Windows helpers | `src-tauri/src/{win_notifications,win_wallpaper,win_desktop_input,win_rules,win_backup,win_previews}.rs` | Do Not Disturb, battery, idle time, anti-cheat games, atomic writes, the Dock pill's rect |

The pet format for agents ([`docs/pet.md`](docs/pet.md), which `mod.rs` serves as `lens://pet/spec`) is carried. Some pieces that use the pets stay in Lens and aren't carried, because the pets don't import them: the windows that host the engine (`src/surfaces/PetSurface.tsx`, `PetMakerSurface.tsx`, `PetLabSurface.tsx`, `PetChatSurface.tsx`), Settings › Pets (`src/settings/pages/PetsPage.tsx`), the MCP tools (`src-tauri/src/control/`), and the places that wear pet art: Lens Chat's characters and the Workroom in Agent Space.

`MIRROR.json` lists every carried file and the Rust modules the host reaches. The Rust host is part of Lens's single crate today, so the copy here reads correctly but doesn't build on its own yet. Turning these seams into a small shared kit and a host that opens only the pet is wave 3 of the [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md).

## Tests

The pets' tests live in Lens (`src/__tests__/pets*`: art, life, desk, roam, reach, studio, maker and chat), plus the Rust tests in `src-tauri/src/pets/tests.rs`, which are carried here. They run on every Lens change before this repo is rebuilt. Nothing has run on a real PC yet.

## For AI agents

Work in [Lens](https://github.com/CamptonsWorld/LensUI), not here. Read its `AGENTS.md` (the safety contract), `DESIGN.md` and `docs/VOICE_AND_STYLE.md` before changing a screen. `LENS_FOR_AGENTS.md` describes everything Lens does.

- Keep the engine pure: `life/*.ts`, `desk/controller.ts`, `studio/studio.ts`, `maker/maker.ts` and `chat/chat.ts` have no DOM and no Tauri, so every rule is a test.
- Every pet from outside goes through `sanitizePetSpec`; never add a field that can hold a web address or code.
- An app can only make a preview pet; the person keeps or discards it. Pets don't build a profile of the person.
- New ideas for pets go in the study log of `docs/plans/pets.md` with the date.
