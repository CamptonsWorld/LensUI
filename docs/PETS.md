# Lens Pets

A small pixel pet that lives on your desktop. It sits on the Dock's rim, naps on the Top Bar and walks along the tops of windows. It can also show what Lens Magic is doing: it thinks while Magic works, looks up when Magic needs your OK, and is pleased when Magic is done. Pets are **off by default**. A pet stays on this PC. The only thing that can leave is the words you type in Describe, and only if you pick a cloud AI and press Send.

## Getting a pet

Settings › Pets:

1. Pick a pet in **Make a pet**. **Starters** has twelve ready-made pets. **Roll** makes a new one at random. **Describe** makes one from your words ("a sleepy moth with a teal scarf"): with an AI picked in Lens Magic, that AI designs it; without one, Lens makes it from the words it knows. **Tweak** changes anything: body, colours, ears, tail, markings, eyes, an accessory, its size, its name and its personality.
2. Press **Adopt**. Your pet appears on the desktop, and **Undo** sits next to the button.
3. Choose **How lively** it is.

### The Pet maker

For more room, press **Open Pet maker** in Make a pet (or **Pet maker** in your pet's menu). It fills the screen and takes you through six steps, one at a time: **Start** (a starter, a roll, or your words), **Shape**, **Colours**, **Details**, **Personality** (the big preview shows what it will like to do) and **Meet**, where you name it and see every pose Lens draws for it. Press **Adopt** or **Keep it**; nothing is saved before that. **Save the set** puts a picture of every pose and the pet's file in your downloads, ready to paint over or hand to another app (see [pet.md](pet.md)).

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
- **Click** it for its menu: **Chat with <name>**, pet it, **Settle down** (one level quieter for 30 minutes), **Put away**, **Pet maker**, and **Ask Lens Magic** when the pet shows what Lens Magic is doing.
- **Pet speech** (off by default) adds a one-line bubble for what Lens Magic is doing. It never shows file names, web addresses or code.

The pet only catches clicks on itself. Everywhere else your clicks go straight through. It never takes the keyboard focus, and it never appears in screenshots, recordings or screen shares (except while the Pet lab is open).

## Where it goes

- **Who roams** (Settings › Pets › How lively): your pet, or the **Lens orb**. The orb rolls along, hops onto windows, squashes when it lands and tucks behind the Dock like a pet does.
- **Layer**: **Free** (the default) keeps it in front of your apps, and now and then it slips behind the Dock, peeks over the edge and pops up onto it. **In front** keeps it in front of the Dock too. **Over everything** puts it over Lens's pop-outs and other always-on-top overlays as well. Games and full screen apps still hide it.

## Pet lab

**Settings › Pets › Open Pet lab** takes your pet to a display you pick (a second monitor works well) and lets you try everything:

- every move on a button: **Hop on the Dock**, **Behind the Dock**, **Climb a window**, **Walk across**, **Run across**, **Drop from the top**, **Nap**, **Wave**, **Go home**;
- **Who roams**, **Layer** and **How lively**, one tap each;
- **Show the map**: lines for everything the pet can stand on (the Dock, the Top Bar, window tops, the ground) and the window sides it can climb.

The lab panel is a window too, so your pet can stand on it and climb it. While the lab is open the pet shows in screenshots and recordings, so you can capture what it does. Close the lab and the pet goes back to its own display and out of screenshots again. Moves play out at any level, then the pet's level takes over again.

## Chat with your pet

**Chat with <name>** in the pet's menu opens a small chat beside it. Lens answers there, using the AI you picked in Lens Magic, while the pet thinks. The chat answers in words; to have something done on your PC, ask Lens Magic from the orb.

With **Allow AI apps to connect** on (Settings › Lens Magic › AI apps), the chat can also talk to the apps you connected, such as Claude Code: switch **Talking to** to **Connected apps**. What you write waits until an app checks in, and its answers show in the chat and as a one-line bubble over your pet. The bubble never shows code, file names or web addresses; the full message is in the chat.

The conversation stays in Lens's memory while Lens runs and is gone after a restart. Nothing is saved to disk.

## Your pets

Every pet you keep stays in **Your pets**. You can adopt one again, rename it, export it as a `.lenspet` file to share, or remove it. Removing moves it to a removed folder and doesn't delete it. **Import** reads a `.lenspet` file, or a Codex pet (its `pet.json` and sprite sheet chosen together).

Pets are saved in `%APPDATA%\LensUI\pets\`.

## Pets made by apps you've connected

Apps connected to Lens over MCP, such as Claude Desktop or Claude Code, can make a pet for you with the `lens_pet_create` tool ("make me a desktop pet that looks like my dog"). The pet waits in Settings › Pets as a preview until you press **Keep** or **Discard**. An app can never replace your pet by itself. Apps learn the format, and how to make a whole set of poses in Lens's style, from [pet.md](pet.md), which Lens also serves as the `lens://pet/spec` resource. You can paste pet.md into any chat and ask for a pet. Apps can also talk to you through the pet chat with `lens_pet_say` and read your answers with `lens_pet_listen`, and ask the pet for one move with `lens_pet_do`. See [MCP.md](MCP.md).

## Plan

The design study, the research behind it and the waves still to come are in [plans/pets.md](plans/pets.md).
