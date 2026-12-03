# Lens Pets

A small pixel pet that lives on your desktop. It sits on the Dock's rim, naps on the Top Bar and walks along the tops of windows. It can also show what Lens Magic is doing: it thinks while Magic works, looks up when Magic needs your OK, and is pleased when Magic is done. Pets are **off by default**. A pet stays on this PC. The only thing that can leave is the words you type in Describe, and only if you pick a cloud AI and press Send.

## Getting a pet

Settings › Pets:

1. Pick a pet in **Make a pet**. **Starters** has twelve ready-made pets. **Roll** makes a new one at random. **Describe** makes one from your words ("a sleepy moth with a teal scarf"): with an AI picked in Lens Magic, that AI designs it; without one, Lens makes it from the words it knows. **Tweak** changes anything: body, colours, ears, tail, markings, eyes, an accessory, its size, its name and its personality.
2. Press **Adopt**. Your pet appears on the desktop, and **Undo** sits next to the button.
3. Choose **How lively** it is.

## How lively

| Level | What the pet does |
|---|---|
| **Off** | No pet on the desktop. |
| **Resting** | Sits still in its spot, breathing and blinking. It wakes only when Lens Magic needs you. |
| **Passive** | Stays near its spot, looks around, naps, and reacts when Lens Magic is working. Steps aside when your pointer comes close. New pets start here. |
| **Lively** | Walks along the Dock, the Top Bar and the tops of windows, hops down, and waves when you come back. |
| **Showtime** | Roams, climbs the sides of windows and plays. It can visit your other displays if you allow it. |

Lens calms your pet down by itself. In a full-screen app, a game, a presentation or on the lock screen it hides. With Do Not Disturb on or in a meeting it rests. On battery it stays at Passive or below, unless you turn that off. When you are away it falls asleep. Settings › Pets says why, for example "Resting because Do Not Disturb is on."

## Using your pet

- **Drag** it anywhere. Let go and it falls to the nearest floor.
- **Double-click** it to pet it.
- **Click** it for its menu: pet it, **Settle down** (one level quieter for 30 minutes), **Put away**, **Pet studio**, and **Ask Lens Magic** when the pet shows what Lens Magic is doing.
- **Pet speech** (off by default) adds a one-line bubble for what Lens Magic is doing. It never shows file names, web addresses or code.

The pet only catches clicks on itself. Everywhere else your clicks go straight through. It never takes the keyboard focus, and it never appears in screenshots, recordings or screen shares.

## Your pets

Every pet you keep stays in **Your pets**. You can adopt one again, rename it, export it as a `.lenspet` file to share, or remove it. Removing moves it to a removed folder and doesn't delete it. **Import** reads a `.lenspet` file, or a Codex pet (its `pet.json` and sprite sheet chosen together).

Pets are saved in `%APPDATA%\LensUI\pets\`.

## Pets made by apps you've connected

Apps connected to Lens over MCP, such as Claude Desktop or Claude Code, can make a pet for you with the `lens_pet_create` tool ("make me a desktop pet that looks like my dog"). The pet waits in Settings › Pets as a preview until you press **Keep** or **Discard**. An app can never replace your pet by itself. The format is described to apps by the `lens://pet/spec` resource. See [MCP.md](MCP.md).

## Plan

The design study, the research behind it and the waves still to come are in [plans/pets.md](plans/pets.md).
