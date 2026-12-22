# Lens Pets

> **Not in Lens yet.** Pets are hidden in every build until they are complete and tested
> (docs/plans/pets.md §7.3). Developers can build with `LENS_PETS=1` to try them.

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

- **Drag** it anywhere. Let go and it falls to the nearest floor. Let go while your hand is moving and it flies, bounces off the side of the screen and lands.
- **Double-click** its head to pat it, or its body to poke it. After a few in a row it steps away for a moment.
- Put it on a window and it rides along when you move the window.
- **Click** it for its menu: **Chat with <name>**, pet it, **Sit here**, **Settle down** (one level quieter for 30 minutes), **Put away**, **Pet maker**, and **Ask Lens Magic** when the pet shows what Lens Magic is doing.
- **Pet speech** (off by default) adds a one-line bubble for what Lens Magic is doing. It never shows file names, web addresses or code.

The pet only catches clicks on itself. Everywhere else your clicks go straight through. It never takes the keyboard focus, and it never appears in screenshots, recordings or screen shares (except while the Pet lab is open).

## Where it goes

- **Where it roams** (Settings › Pets, or the Pet lab), from least to most on your screen:
  - **On the Dock** (the default): it walks the Dock, naps on it and hops about. When the Dock hides because a window covers it, your pet goes down with it and comes back when the Dock does. Put it down somewhere else and it finds its way back.
  - **Along the bottom**: it wanders the bottom of your desktop, hops on and off the Dock, and sits for a while.
  - **Everywhere**: it climbs your windows, walks the Top Bar and plays all over.
- **What it tells you**: **Nothing**, **From Lens** (the default: a one-line bubble for timers, your calendar and Lens Magic waiting for your OK) or **Everything** (also apps asking for attention, like a new chat message). A bubble shows the app's name and the title, never the message itself. Nothing shows during Do Not Disturb, games or meetings, and you get one bubble at a time.
- **Who roams**: your pet, or the **Lens orb**. The orb is Lens's own logo, and it bobs, hops and squashes when it lands.
- **Layer**: **Free** (the default) keeps it in front of your apps, and now and then it slips behind the Dock, peeks over the edge and pops up onto it. **In front** keeps it in front of the Dock too. **Over everything** puts it over Lens's pop-outs and other always-on-top overlays as well. Games and full screen apps still hide it.

## Lens apps

**Settings › Pets › Lens apps › Pets join in with Lens apps** is off until you turn it on. Then your pet walks to the Lens Music player on the Dock when a song starts, hops up and dances for a bit, and sits there listening after that. It looks up for the last minute of a timer and is pleased when it rings, is pleased when a Lens Browser download finishes, and looks up while Lens Voice is listening. Each app has its own switch. Your pet only knows what Lens already knows, like playing or paused; it never reads a song's name, a file's name or any sound.

## AI apps

**Settings › Pets › AI apps › AI apps may show on your pet** (off until you turn it on) lets apps you connected to Lens, such as Claude Code, show what they are doing through your pet: it thinks and works with them, looks up when one needs you, and is pleased when one is done. With Pet speech on, a bubble says who ("Claude Code: needs you"). An app sends a state and a few plain words; Lens removes anything that looks like a file name, a link or code. When an app stops, it fades from your pet within 30 seconds.

## More options

Under **More options**: how far a throw carries and how heavy your pet is, whether it rides windows, naps more at night, and tells a pat from a poke; a switch for each thing it may do on its own; how solid it is drawn and whether it fades under your pointer; and how many bubbles an hour it may show and for how long.

## Pet lab

**Settings › Pets › Open Pet lab** shows your pet in a small live scene with a Dock, doing what it would do on your desktop. Pick **Where it roams** and **What it tells you** under it; **Preview** puts a sample bubble over your pet.

**More**, folded at the bottom, has every move on a button, the display the lab uses (a second monitor works well), **Show the map** (lines for everything the pet can stand on and climb) and the layer. While the lab is open the pet shows in screenshots and recordings. Close the lab and the pet goes back to its own display and out of screenshots again.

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
