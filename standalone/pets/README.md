# Lens Pets

A small pixel pet you design yourself. It sits on your Dock, naps on the Top Bar, walks along your windows, and shows what Lens is doing.

This repo is Lens Pets on its own, cut from [Lens](https://github.com/CamptonsWorld/LensUI) so you can read it, fork it and take the most out of it without the rest of the desktop. It's kept in step with Lens automatically after every change there.

## What you get

- **A pet that's yours.** Pick one of 12 starters, roll a new one at random, describe one in your own words ("a sleepy moth with a teal scarf"), or tweak every part: body, colours, ears, tail, markings, eyes, an accessory and its personality.
- **The Pet maker.** A full-screen flow, one step at a time, that ends on every pose Lens draws for your pet. Save the set as a picture to paint over.
- **As lively as you like.** Five levels from Off to Showtime. It rests in a game, a meeting or full screen, and falls asleep when you're away.
- **It shows what Lens is doing.** It thinks while Lens works, looks up when Lens needs you, and is pleased when Lens is done.
- **Chat with your pet.** Lens answers beside it, using the AI you picked. Apps you've connected, like Claude Code, can talk to you there too.
- **Share and bring pets.** Export a `.lenspet` file, import one from a friend, or bring a Codex pet. Apps connected to Lens can make a pet for you, and it waits until you keep it.
- **Never in your way.** Your clicks go straight through everywhere but the pet, it never takes the keyboard, and it stays out of screenshots and screen shares.

## What's in this repo

| Folder | What it is |
|---|---|
| `src/pets/` | The pet: the pixel art engine, how it moves, the Pet studio and Pet maker, its menu, the Pet lab demo and the chat |
| `src-tauri/src/pets/` | The Rust host: one see-through window per display, what the pet calms down for, saving pets, the pet chat |
| `docs/` | The pets' own docs and plan |
| everything else | Shared Lens pieces the pets use (buttons, motion, the Lens orb, the link to the AI you picked), copied exactly |

Every file sits at the same path it has in Lens, so a diff against Lens reads cleanly. `MIRROR.json` lists each file and the Lens commit it came from.

## Run it

Today Lens Pets runs inside Lens. Install Lens from the [releases page](https://github.com/CamptonsWorld/LensUI/releases), then open Settings › Pets and adopt a pet.

Lens Pets hasn't been run on a real PC yet. The engine, the rules for how lively it is and the pet files are covered by tests, and the checklist for a first run on Windows is in [`docs/plans/pets.md`](docs/plans/pets.md) (§7.1).

Running this repo as its own app is the next step: a small host that opens only the pet. Its progress is tracked in Lens's [standalone repos plan](https://github.com/CamptonsWorld/LensUI/blob/main/docs/plans/standalone-repos.md) (wave 3).

## Contributing

Make changes in [Lens](https://github.com/CamptonsWorld/LensUI): this repo is rebuilt from there, so a pull request here would be overwritten. Issues are welcome in either place.

How it works, file by file, is in [DOCS.md](DOCS.md).

MIT licensed.
