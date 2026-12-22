# Lens Pets: a desktop pet that is also Lens Magic's body

A study and build plan for desktop pets in Lens. It is written to be built in waves (engine, then the desktop, then
customising and generating, then polish), and this page is kept current as each wave lands.

| | |
|---|---|
| Status | **Waves 8-11 (feel, controls, Lens apps, AI apps) built 2026-12-09, hidden, not yet on a real PC** (§13 to §17). Waves 0-3 built in PR 22, the pet in the Workroom in PR 27. **Wave 5 (Pet maker, pet.md, pet chat) in progress** on `claude/project-thread-ls09qb`, see [§10](#10-pet-maker-petmd-and-pet-chat) and [docs/handoff/pets-maker-chat.md](../handoff/pets-maker-chat.md). Not yet run on a real PC. Off by default. |
| Owner | Campton decides; agents keep this page current |
| Written | 3 December 2026, on `main` at `1013919` |
| Branch | `claude/project-thread-e3jask` |
| Related | [DESIGN.md](../../DESIGN.md) (§1 principles, §2.4 Magic's mark, §3.8 Magic's three doors, §5 motion, §9.6 CI), [LENS_MAGIC.md](../LENS_MAGIC.md), [PRESENCE.md](../PRESENCE.md), [MCP.md](../MCP.md), [MAGIC_WAVES.md](MAGIC_WAVES.md), CAMPTON_PHILOSOPHY.md §7.3 (one presence ladder for Magic and pets), the Agent Space plan (Lens Magic's harness and Office skin) |

**How to keep this page current.** Campton's rule: every time a pet idea comes up, in this thread or anywhere else, it
goes into [§9 Study log](#9-study-log) with the date, and the plan below is updated to match. When a wave starts, link
its PR next to the wave in §7. Decisions go in §8 with Campton's answer, never silently into a spec.

---

## 1. Vision (five lines)

1. A small pixel creature lives on your desktop: it sits on the Dock's rim, naps on the Top Bar, walks along window
   edges, and gets out of the way the moment you need the screen.
2. It is **Lens Magic made visible**: when Magic thinks, it thinks; when Magic needs your OK, it looks up at you; when
   Magic is done, it is pleased. You can see what your AI is doing without opening anything.
3. **You decide how much of it you see**, from Off to Showtime, and Lens calms it down by itself in games, full
   screen, meetings and Do Not Disturb.
4. **Anyone can make one**: pick, tweak or roll a pet with no AI at all; or describe one in words and let the AI you
   already have (Claude, a local model, any MCP client) design it. Making a pet is the friendliest first use of AI in
   Lens, and it costs nothing if you have no AI.
5. Local, private, no telemetry, matte and calm like the rest of Lens. A pet is a little JSON file you can share.

## 2. Principles (DESIGN.md applied to pets)

| Principle | What it means for pets |
|---|---|
| **Calm by default (P2)** | Off until you adopt a pet. A new pet starts on **Passive**. Nothing about the pet asks for attention unless Magic needs you. No needs meters that guilt you, no "your pet is hungry" notifications, no sounds unless you turn them on. |
| **Never in the way (P10)** | The pet's window is click-through everywhere except the pet's own pixels. It never takes focus, never covers what you click, hides from screenshots and screen shares (`WDA_EXCLUDEFROMCAPTURE`), and steps aside when the pointer comes near (Passive and up). |
| **Games left alone** | Full screen, anti-cheat processes, the locked screen and presentations hide it entirely. |
| **Robust (P9)** | One owner for the pet's state: the pet surface. The behaviour model is a pure step function (seeded, testable without a canvas). Every level and calm-down rule is a pure function with tests. |
| **Light to look at (P6)** | Pixel art drawn at a whole-number zoom, so it is always crisp at 100/125/150/200 % scaling. It moves with weight (squash on landing, anticipation before a jump), never jitters. |
| **Show, then ask; undo (P7)** | The Pet studio previews every change live. A generated pet is a preview until you keep it. Every pet you replace stays in your shelf of pets. |
| **Simple first (P8)** | Simple: pick a pet, pick how lively. Advanced: body, palette, parts, personality, behaviours, where it may walk. |
| **Magic has three doors (§3.8)** | The pet is not a fourth door to Lens Magic by default. It *shows* Magic's state. Clicking the pet opens the pet's own small menu (pet it, settle down, put away, Pet studio). When the pet is Magic's body, that menu also offers **Ask Lens Magic** (decision D1, §8). |
| **Local, no telemetry** | Pets, their memories and their moods live in `%APPDATA%\LensUI\pets\`. Nothing leaves the PC. A generated pet's description goes only to the AI the person chose. |

## 3. The presence ladder (visibility levels)

One ladder for Lens Magic and pets (shared with CAMPTON_PHILOSOPHY.md §7.3).

| Level | What the pet does | CPU budget |
|---|---|---|
| **Off** | No pet window at all. | 0 |
| **Resting** | Sits still in its home spot (Dock rim, Top Bar, a screen corner). Breathes and blinks slowly. Wakes only when Magic needs you, then settles again. | ≤ 2 fps redraw, ~0 % |
| **Passive** (default once adopted) | Idles in its home spot with small life: looks at the pointer, stretches, naps. Reacts to Lens Magic (thinking, needs you, done). Shuffles a few steps now and then. Steps aside when the pointer comes near. | ≤ 8 fps, < 0.5 % |
| **Lively** | Walks along the Dock and Top Bar and the tops of windows, sits on window edges, falls and lands with gravity, chases a dragged file, waves when you come back from being away. One emote at a time. | ≤ 15 fps while moving, < 1 % |
| **Showtime** (opt-in) | Roams every display, climbs window sides, plays with the pointer, little scenes (juggling, reading, building with Magic), a friend pet can visit. Still pauses in games, full screen, meetings and battery saver. | ≤ 30 fps while moving, < 2 % |

**Calm down by itself** (pure function `effectiveLevel(chosen, env)` in `src/pets/life/visibility.ts`):

| Condition | Effect |
|---|---|
| Locked screen, full screen app, anti-cheat game, presenting | Hidden |
| Do Not Disturb, a meeting (camera or mic in use), Focus session | At most Resting |
| Battery saver or on battery with "pause on battery" | At most Passive |
| Windows "Animation effects" off / Lens reduced motion | At most Resting, no walking; poses still change |
| Away (idle > 5 min) | Falls asleep (any level) |
| Lens Magic needs your OK | Lifts Resting to a visible "look up" pose even in DND (not in full screen) |

## 4. The art: generated pixel pets that don't look cheap

Goal: at a glance a Lens pet should sit beside hand-made pixel pets (VPet, the Pixel Agents office pets, Shimeji
packs) without looking like a procedural toy.

**Size and scale.** Sprites are drawn on a 32×32 grid (Tiny, Small) or 48×48 (Large), always shown at a whole-number
zoom picked from the display's scale (2× at 100 %, 3× at 150 %, 4× at 200 %). Never smoothed.

**What makes it look good (rules the generator follows):**

1. **Ramps, not flat fills.** Every material has a 4-step ramp (shadow, base, light, highlight) with **hue shifting**
   (shadows lean cool and saturated, lights lean warm), built from one base colour in OKLCH.
2. **Selective outline (sel-out).** Outline is a darker shade of the neighbouring colour, not black; it is broken
   where light hits the top edge, darker on the shadow side.
3. **Light from the top left**, consistently: one pass of form shading on a signed-distance body, plus a rim light.
4. **Shapes from parts, not noise.** A body plan (blob, cat, fox, bird, bunny, dragon, robot, ghost, slime, axolotl,
   moth, frog...) built from rounded primitives (ellipses, capsules, tapered tails), mirrored where living things are
   symmetric, with parts (ears, horns, antennae, tails, wings, fins, spots, stripes, a scarf or hat). Geometry is
   never "random pixels"; it is primitives rasterised with anti-alias-free rules (no jaggies, no orphan pixels,
   clean 1-pixel lines).
5. **Big readable eyes,** 2-3 pixels with a highlight pixel; eyes carry most of the emotion.
6. **Life in the idle.** Breathing (1-pixel body squash over 4 frames), blinking (random 2-6 s), ear/tail sway.
7. **Weight in motion.** Anticipation before a jump, squash on landing, a 4-6 frame walk with a bob, a lean when
   turning.
8. **Limited palette per pet** (≤ 16 colours including outline), dithering only on big shaded areas at 48×48.

**Poses** (each a short loop): idle, blink, look (left, right, up at you), walk, run, sit, sleep, jump, fall, land,
drag (dangling), climb, think (Magic thinking), work (Magic acting), ask (Magic needs you), happy (done), oops
(error), wave, pet (being petted).

## 5. Behaviour: what the pet does, and how Lens Magic drives it

- **A pure step function** `step(state, inputs, dt, rng) -> state` (`src/pets/life/behaviour.ts`) decides the pose,
  position and facing. Inputs: the level, the world (floors: the Dock's rim, the Top Bar, window tops; walls: window
  sides, display edges), the pointer, idle time, and Lens Magic's presence.
- **Gravity and floors.** The pet stands on the nearest floor below it. If a window it sits on moves or closes, it
  falls and lands. Drag it anywhere; drop it and it falls to the nearest floor.
- **Personality** (five sliders, 0-1): energy, curiosity, shyness, playfulness, sleepiness. They weight what the pet
  picks next (wander, sit, nap, look around, follow the pointer).
- **Lens Magic link.** Lens Magic's harness emits presence (`lens-magic:presence`: idle, thinking, acting, waiting,
  done, error, plus the step's label). The pet maps it to poses: thinking → think (a small pixel thought loop),
  acting → work, waiting → ask (looks up, a small "needs you" mark, the only time a pet tries to catch your eye),
  done → happy, error → oops. Today's AI events (`lens://ai/delta`, `lens://ai/done`, `lens://ai/tool-proposal`) feed
  the same mapping until the harness lands.
- **Speech is its own switch** (presence and voice are two axes). With Speech on, the pet shows a one-line bubble
  only for Lens Magic (what it is doing, "Needs your OK"), in Lens type. The OpenPets rules apply: bubbles are one
  line, picked from Lens's own words plus Magic's step label, and never show code, file paths, web addresses, logs
  or anything secret. No unprompted advice, ever (the Clippy lesson).
- **Reactions are decorative.** Nothing the pet does gates or slows Lens Magic. Hiding the pet changes nothing about
  what Magic does.
- **"Needs you" is the one nudge.** Codex users valued a glanceable "waiting on you" across monitors above everything
  else, so that is the most legible pose, and the only one allowed to catch the eye.

## 6. Making pets: no AI, your AI, any MCP client

**A pet is a small JSON file** (`PetSpec`, `src/pets/art/spec.ts`): name, body plan, size, palette (base colours),
parts, markings, eyes, accessory, personality, and a seed. The generator turns it into every pose. Because the AI
fills in a spec rather than painting pixels, every generated pet keeps Lens's quality bar, and specs stay tiny,
shareable and safe (no code, no web addresses).

1. **No AI (always works).** The Pet studio: pick a starter pet, or **Roll** (seeded random within tasteful rules),
   then tweak body, colours, parts, eyes and personality with live preview. "Surprise me, but keep it cute."
2. **Describe it.** "A sleepy moth with a teal scarf." Lens Magic asks the AI the person already chose (local model,
   Claude, cloud) to fill in a `PetSpec` against a JSON schema; Lens validates it, previews it, and keeps it only on
   Keep. With the built-in script (no AI), simple words still work: a keyword map turns colours, animals and moods
   into a spec, so the box never feels dead.
3. **Any MCP client.** Lens's MCP server adds `lens_pet_list`, `lens_pet_get`, `lens_pet_create` (a spec, or a spec
   plus a hand-painted sprite sheet for advanced makers) and `lens_pet_set_level`, plus a `lens://pet/spec` resource
   that teaches the format. "Claude, make me a desktop pet that looks like my dog" works from Claude Desktop or
   Claude Code with Lens connected. A pet made over MCP lands as a preview the person keeps or discards.
4. **Share.** Export a `.lenspet` (the JSON) and import one. A painted sheet is a PNG inside it, size-checked.
5. **Bring a Codex pet.** Lens reads the Codex pet format (`pet.json` + an 8×9 sheet of 192×208 cells, in
   `~/.codex/pets/<name>/`), so the many community pets made for Codex (Petdex lists 70-99+) work in Lens on day one.
   They are drawn smoothly scaled down, since they are not on Lens's pixel grid; Lens's own pets stay crisp pixels.

**Bones and soul** (the Claude Code buddy split): the *bones* (body, colours, parts, markings) come from the spec and
seed, cost nothing and work offline; the *soul* (name, one-line personality) may be written once by the person's AI
when the pet hatches, then stored. The pet never calls an AI to exist or move.

**Never lose a pet.** Pets are user-owned files in `%APPDATA%\LensUI\pets\`, the format is versioned, and a pet you
replace stays on your shelf. People bond with these (Claude Code's buddy was removed after a week and users petitioned
for it back).

## 7. Waves

| Wave | What | PR |
|---|---|---|
| **0. Study and plan** | This page, research (§9). | PR 22 (done) |
| **1. Engine** | `src/pets/art` (spec, palette ramps, generator, renderer, starter pets) and `src/pets/life` (behaviour step, visibility ladder, Magic link), with tests and a contact sheet of every starter pet in every pose. | PR 22 (done: 12 starters, 14 body plans, 20 poses) |
| **2. On the desktop** | Rust: `PetConfig` in config.rs (off by default), the pet window (transparent, click-through except the pet, never focused, hidden from capture, per display), the calm-down environment (full screen, games, DND, battery, idle), floors from the Dock and Top Bar rects and window tops, capability and invoker entries. Frontend: `PetSurface`. | PR 22 (done; Rust feeds the pointer only near the pet) |
| **3. Studio and making** | Settings › Pets (Simple and Advanced), the Pet studio, Describe it (Lens Magic + keyword fallback), MCP tools and resource, `.lenspet` import/export, the control catalogue entries. | PR 22 (done) |
| **4. Polish and QA** | Art pass on every starter, perf rig numbers per level, multi-display, light and dark, reduced motion, finishes, a real-PC test list for Campton. | |
| **6. Pet lab and roaming** | A Pet lab window to test the pet on a display you pick (map of floors and walls, every move on a button, the pet shows in screenshots while it is open), layers (in front of the Dock, behind it, over everything), new moves (tuck behind the Dock, pop up onto it), the Lens orb as a roamer, `lens_pet_do` for agents. See §11. | In progress (branch `claude/project-thread-ls09qb`) |
| **5. Pet maker, pet.md, pet chat** | A full-screen Pet maker (step by step, ends on the full set of poses, Save the set), `docs/pet.md` for anyone's agent (also served as `lens://pet/spec`), and a pet chat window (talk to Lens Magic or to an app connected over MCP, through the pet). See §10. | PR 32 (merged 2026-12-04) |

### 7.1 Test on a real PC (Campton)

Nothing here has run on Windows yet. With the PR 22 build:

1. Settings › Pets: adopt Ember, switch on Desktop pet. Ember sits on the Dock's rim and breathes. Clicks next to it reach the desktop.
2. Try each level. Lively walks along window tops; Showtime climbs window sides. Resting doesn't move.
3. Drag Ember onto a window and let go: it lands. Move the window: it falls to the next floor.
4. Open a full-screen video or a game: the pet disappears, and comes back after.
5. Turn on Do Not Disturb: Settings › Pets says "Resting because Do Not Disturb is on."
6. Ask Lens Magic something with the pet as Magic's body: it thinks, looks up for an OK, is pleased when done. Click it: Ask Lens Magic is in its menu; the menu closes when you click elsewhere.
7. Take a screenshot (Win+Shift+S): the pet is not in it.
8. Describe a pet with no AI connected, then with one. Export it, remove it, import it again.
9. From Claude Desktop with Lens connected: "make me a desktop pet that looks like a sleepy moth". It waits in Settings › Pets for Keep or Discard.
10. Leave it on for an hour at Passive: Task Manager shows Lens's CPU unchanged within 1 %.

### 7.2 Known gaps

- The meeting signal is "another app is using the microphone"; Focus sessions aren't read yet.
- Climbing for four-legged pets reads weakly at 32 px; fox and cat look alike front-on.
- Codex `pet.json` field names were guessed from the hatch-pet skill (rows confirmed, fields not).
- The pet menu doesn't wear the Dock's finish yet (DESIGN.md §3.9); it uses matte Obsidian tokens.
- Settle down resets if the pet window reloads.

### 7.3 Release gate (2026-12-08)

Pets are hidden in every build until the feature is complete and tested on a real PC (asked for
on 2026-12-08, ahead of 0.7.0 "first strangers"). All the code still builds and its tests still
run; only the ways in are closed:

- No Settings › Pets page, no Settings search result and no `lens://settings/pets` deep link
  (`ALL_PAGES` keeps it; `PAGES` leaves it out, src/settings/registry.ts).
- No pet window, Pet maker, Pet lab or pet chat opens (`pets::available` in
  src-tauri/src/pets/mod.rs; `open_surface` refuses `petmaker`, `petchat` and `petlab`).
- AI apps and Lens Magic don't see the `lens_pet_*` tools, the `lens://pet/spec` resource, the
  `pet.*` settings or the pet lines of the MCP instructions, the feature map and the Lens Chat
  agent primer. A call to a pet tool answers "Desktop pets aren't in this version of Lens yet."
- The Guide and Lens Magic's offline answers leave out the Pets tab, Desktop pet and docs/PETS.md
  and docs/pet.md (src/guide/hidden.ts).
- Lens Magic's Workroom keeps its own helper in the seat.

A pet someone already adopted stays on disk with its settings; it comes back when Pets do.

**To test Pets:** set `LENS_PETS=1` before building or before `Launch-Lens-UI.bat`. Vite turns it
into `__LENS_PETS__` (src/features.ts) and Rust reads it at compile time (`pets::available`), so
one variable switches both sides. Rebuild after changing it.

**To ship Pets:** make `PETS_ON` in src/features.ts and `pets::available` default to on, drop
the "Pets stay hidden" tests, and add Pets back to the changelog.

## 8. Decisions

| # | Question | Recommendation | Answer |
|---|---|---|---|
| D1 | May the pet's menu offer "Ask Lens Magic" (a fourth door, §3.8)? | Yes, but only when the pet is chosen as Magic's body, and only in its own click menu. | **Yes** (Campton, 2026-12-03): the pet's click menu offers Ask Lens Magic when the pet is Magic's body. DESIGN.md §3.8 gets this as the one named exception. |
| D2 | Default level once a pet is adopted | Passive | Passive (agreed with CAMPTON_PHILOSOPHY.md §7.3) |
| D4 | Who answers in the pet chat? | Two choices in the chat: **Lens** (the AI picked in Lens Magic, words only, no actions) and **Connected apps** (Claude Code, Claude Desktop, Codex or any MCP client reads with `lens_pet_listen` and answers with `lens_pet_say`). | Confirmed by Campton 2026-12-03 |
| D5 | Where does the Pet maker live? | Its own full-screen window (like Lens setup and Lens Browser's first run), opened from Settings › Pets and the pet's menu. The inline studio in Settings stays for quick tweaks. | Confirmed by Campton 2026-12-03 |
| D6 | May Lens in the pet chat change things (tools)? | Not in the first cut: the pet chat answers in words. Doing things stays in the Lens Magic pop-out (one home for agent work, DESIGN.md §3.8). Revisit once the chat is used. | Confirmed by Campton 2026-12-03 |
| D3 | Does the Office skin of the Agent Space show the pet as Magic's avatar? | Yes when a pet is chosen | Planned by the Agent Space thread (Workroom skin, its wave 8) once PR 22 is on main |

## 9. Study log

Every pet idea, with its date and where it came from.

- **2026-12-09, Campton:** "even though pets, desktop pets is hidden for now, let's build it out with complete
  custom functionality, a deep research phase of repos, and suggested ways that it functions with a complete set of
  controls and more, and the ability for AI to plug in and create its own pet, and a pet MD to understand the
  complete functioning, how the pixels are created, how it moves around and everything." And: "maybe they interact
  with our apps like this too if they have that setting on" (a character on a music player bar). Waves 8 to 11
  (§13 to §16); docs/pet.md became the whole-system page.

- **2026-12-04, Campton:** "a pet testing environment. We can use one of my desktops to test it on, and tightening its UI and environment and what it can do on the screen. It should be able to jump on the dock, behind the dock, around everything, over any overlay if the user chooses ... in addition to lens jumping all over the place." Also: pet creation should be intuitive, and making your AI is part of Lens setup (bring your own AI). Setup and AI sign-in went to their own planning thread; the rest is wave 6 (§11).

- **2026-12-03, Campton (12/3 notes, "Desktop Pets"):** "Desktop pet creation mode"; "pet.md for peoples agents to
  read / create the full set of their custom desktop pet in the same style as our other options"; "Desktop Pet Chat
  Window needs creation, directly chat with your mcp in a different way". Planned and started as wave 5 (§10).

- **2026-12-03, Campton (project chat):** a robust agentic desktop pet system with visibility levels "inactive,
  passive, extremely animated, and then something beyond that"; a generated pixel look, not too simple in geometry,
  matching the level of art others already make, with deep customisation and sensible automatic defaults; let Claude
  subscriptions or any MCP create pets dynamically; a hype feature that makes AI useful to people who don't pay for
  tokens or understand them. Pets tie in with Lens Magic "jumping around the page, doing everything", and with the
  Office space concept from TribeCode as a customisation of the agent area.
- **2026-12-03, TribeCode study:** TribeCode's Office Space already has two office pets (Claudio and Gitcat, 16×32
  frames, 6 columns walk/rest × 3 directions, Pixel Agents art, MIT) and Flint as a pixel flame by the coffee; office
  characters act out what agents are really doing (typing when writing, reading when searching, a bubble when they
  need permission). Lens takes the idea of "acting out real agent state" and the per-state table, not the art.
- **2026-12-03, landscape research** (sources in the PR description and below):
  - *Shimeji / Shimeji-ee*: actions + behaviours in XML, weighted `Frequency` and `NextBehavior` chains, four
    mandatory behaviours (chase mouse, fall, dragged, thrown), climbs window edges; unbounded "call another" was its
    memory problem. Shijima-Qt (modern runner) adds click-through and a local HTTP API.
  - *eSheep*: weighted next-animation choices filtered by what the pet stands on (`only=taskbar|window|vertical`); pets
    walked off screen when borders were missing. Lens: the same idea as a bounded, validated step function.
  - *Neko/Oneko*: a whole personality from four behaviours. *Desktop Goose*: chaos as the upper bound, a prank.
  - *Clippy / Microsoft Agent*: hated for interrupting with advice that didn't fit; design for the 100th use.
    *BonziBuddy*: spyware, FTC fine; why "cute assistant" makes people suspicious. Lens: open, local, no network.
  - *VPet-Simulator*: stats map to mood modes that pick animation sets; mods with a manifest. Lens borrows mood →
    animation set, not hunger guilt.
  - *Bongo Cat* (100k+ concurrent on Steam): one input, one reaction, endlessly satisfying. *RunCat*: a pet as a
    gauge (runs faster with CPU). *Rusty's Retirement*, *Tiny Pasture*: cosy strips along the bottom of the screen.
  - *Desktop Mate*: sits on windows, idles at the screen edge; adult-content tags hurt it. Lens ships cosy originals.
  - *WindowPet* (Tauri + React, MIT): the same stack as Lens; click-through, many pets.
  - *Codex Pets* (May 2026): overlay pets with running / waiting for input / ready for review; `hatch-pet` makes
    custom ones (8×9 atlas of 192×208 cells, base image first, then rows, identity-drift QA); Petdex registry. Users
    split between "useful across monitors" and "Clippy junk"; a Windows drag bug. Lens: read the format, test drag on
    Windows.
  - *Claude Code /buddy* (April 2026): bones from the user id, soul from an LLM once; mute separate from off;
    removed after about a week, users asked for it back. Lens: never take a pet away.
  - *OpenPets*: MCP tools `status / react / say`, agent hooks → states, decorative reactions, one-line bubbles that
    never show code or paths, local IPC with a per-run token. The best privacy model found; Lens follows it.
  - *Codogotchi*: 19 agent states, health with weekend grace; agents draw the sheet row by row.
  - *Pixel art quality*: sel-out outlines (outline is a darker shade of the area, checked on light and dark
    wallpapers), hue-shifted 3-5 step ramps, sub-pixel breathing (shift colours, not whole pixels), hold frames,
    idle 4-8 frames at 100-200 ms, walk 6-8 frames, integer nearest-neighbour scaling only. PixelLab (API + MCP:
    outline / shading / detail controls) and Retro Diffusion for people who have keys; a Bollinger-style procedural
    generator for everyone else.
  - *Gap nobody fills*: fullscreen, game, presentation and Do Not Disturb awareness. Lens leads here (§3).

- **2026-12-04, Campton (on the lab screenshots):** "orb looks very low quality, spend time on matching visual quality to hero image" and "pet lab needs design polish and more feel but its close, it should be more user friendly". Done in PR 55: the orb is the hero art; the lab got the pet in its header and grouped moves.
- **2026-12-04, Campton:** "Have the lab be a mini demonstration of how it works on the dock instead of all of these overwhelming options, and then have 2 or 3 things that the user clicks for levels of invasiveness on the UI desktop. It should basically jump around on the dock if chosen, hide with the dock when the dock hides on overlap if they have that setting, or travel around simply the bottom of the desktop and sitting down can idle at times, and then a message bubble can pop up if there's a notification, if they choose for their pet to have even increased levels of notification ability across everything. So suggest features to this and round this out, polish it, do it in waves." Plan: §12.

### Ideas to consider later (from the research, not in a wave yet)

- **Pet as a gauge** (opt-in): walk tempo follows CPU, or Lens Magic's queue; a "typing drummer" mode à la Bongo Cat
  using Lens's existing key hook (counts only, no keys stored).
- **Sub-agent pets:** when Lens Magic runs helpers in parallel, each shows as a small friend in the Agent Space's
  Office skin; per-project pets for Claude Code / Codex sessions connected over MCP.
- **Mood from agent health** (VPet's mood sets): many failed runs make the pet look tired, a good day makes it bouncy.
- **Local event API** (Shijima's HTTP API, token-gated): streamers and scripts trigger a reaction.
- **Gentle care, opt-in only:** a small "pet it" streak with weekend grace and a vacation mode; never a guilt
  notification.

## 10. Pet maker, pet.md and pet chat

Wave 5, from Campton's 12/3 notes (§9). Branch `claude/project-thread-ls09qb`; hand-off in
[docs/handoff/pets-maker-chat.md](../handoff/pets-maker-chat.md).

### 10.1 Pet maker (creation mode)

**Gap it fills.** The inline studio in Settings › Pets works, but it is a dense panel squeezed into a settings page:
every part at once, a small stage, and no way to see the whole pet. Making a pet is the friendliest first use of AI in
Lens (§1.4), so it deserves the same full-screen, one-idea-per-step treatment as Lens setup and Lens Browser's first
run (VOICE_AND_STYLE §6, "Simple first runs").

**Design.**

- Its own window, `petmaker` (lazy, built on first use), filling the work area of the display it was opened from.
  Opened from Settings › Pets (Make a pet › Open Pet maker), the pet's menu (Make a pet…) and the control
  catalogue. `Esc` or × closes it; nothing is saved until Adopt or Keep.
- A big stage on the left: the pet at a whole-number zoom, on a strip of matte desk, cycling idle, walk and sit. Every
  change shows at once (P7).
- Six steps on the right, one idea each, with Back and Next and the step dots at the top:
  1. **Start**: a starter, Roll, or Describe it (the AI picked in Lens Magic, falling back to the keyword map, the
     same path as the studio).
  2. **Shape**: the 14 body plans drawn in the pet's own colours, Small or Large, rounder or taller.
  3. **Colours**: body, accent, belly and accessory, from Lens's swatches or any colour.
  4. **Details**: ears, tail, head, back, marking, eyes, accessory, each as a row of chips.
  5. **Personality**: the five sliders, with the stage showing what it will do (walks more, naps more).
  6. **Meet**: the name, then **the full set**: every pose, animated, in one sheet. Adopt (heavy press, with Undo), Keep it, Save the set (`<name>-set.png` in the layout of docs/pet.md §4.1 plus
     `<name>.lenspet`).
- Code: `src/pets/maker/` (pure step model `maker.ts`, `PetMaker.tsx`, `maker.css`), surface
  `src/surfaces/PetMakerSurface.tsx`, sheet export `src/pets/art/sheetPng.ts`.

### 10.2 pet.md

`docs/pet.md`: one page an agent can follow to make a pet "in the same style as our other options". Route A (a
PetSpec, Lens draws the full set) and Route B (a painted full set on Lens's grid: rows, frame counts and holds per
pose, the style rules from §4, a QA checklist), a matching-family section, and the pet chat tools. It replaces
`src-tauri/src/pets/spec_resource.md`: the MCP resource `lens://pet/spec` now serves docs/pet.md itself, so there is
one source. A painted sheet drawn at exactly the pet's grid is now drawn crisp (nearest-neighbour), so painted sets
match the built-ins.

### 10.3 Pet chat

**What Campton asked.** "Directly chat with your mcp in a different way": a small chat window that belongs to the pet.

**Design.**

- Its own small window, `petchat` (lazy, focusable, frameless, matte), opened beside the pet from the pet's menu
  (**Chat with <name>**). `Esc` or × closes it. The pet's face sits in the header with its name.
- **Talking to** (decision D4): **Lens** answers with the AI picked in Lens Magic (words only, D6; cloud AIs on "Ask
  each time" show the usual send card inside the chat). **Connected apps** sends what you type to the apps connected
  to Lens over MCP: they read it with `lens_pet_listen` and answer with `lens_pet_say`. The choice only shows when
  Lens's MCP connection is on.
- While Lens answers, the pet thinks; when an answer arrives it is pleased. A message from a connected app pops a
  one-line bubble over the pet (the OpenPets rules in §5: no code, paths or links in the bubble; the full text is in
  the chat) and the pet waves.
- The conversation lives in memory in Lens (last 100 messages, `src-tauri/src/pets/chat.rs`), so it survives closing
  the window but not a restart. Nothing is written to disk and nothing leaves the PC unless you picked a cloud AI.
- MCP: `lens_pet_say` (ReadSettings capability, text up to 600 characters, cleaned) and `lens_pet_listen` (per-app
  read cursor, optional wait up to 20 s). Events: `pet://chat` (a message), `pet://say` (the bubble line).

### 10.4 Known gaps (wave 5)

- Not run on a real PC yet; the chat window's placement beside the pet on a second display needs checking.
- The pet chat forgets on restart (by design for now; a "keep chats" switch is a later idea).
- Lens in the pet chat can't do things yet (D6).

## 11. Pet lab and roaming (wave 6)

From Campton's note of 2026-12-04 (§9). Lean: one new window, one new setting row group, no new art.

### 11.1 Pet lab (the testing environment)

- **What:** a small panel window (`petlab`, Settings › Pets › Open Pet lab) that takes the pet to the display you pick
  (one of your desktops' monitors) and lets you put it through everything: every move on a button, the level and
  layer one tap away, and a **map** drawn over the display (the floors it can stand on, the walls it can climb, its
  home). The panel is an ordinary window, so it is furniture too: the pet can stand on it and climb its sides.
- **Screenshots:** the pet is normally left out of every capture (§2). While the lab is open it shows in them, so a
  screenshot, a recording or an agent driving Remote Control sees what you see. Closing the lab puts that back.
- **Agents:** `lens_pet_do` (MCP) asks for the same moves, so Claude Code on the PC can run the test list and take
  screenshots without anyone clicking.
- Leaving the lab sends the pet home to its own display and level.

### 11.2 Layers: where the pet sits among windows

Settings › Pets › **Layer**, three choices:

| Choice | What it does |
|---|---|
| **Free** (default) | In front of apps. It can tuck behind the Dock and pop up onto it; standing on the Dock it is in front. |
| **In front** | Always in front of apps and the Dock. Never goes behind. |
| **Over everything** | Also over Lens's pop-outs and other always-on-top overlays (re-raised every 2 s and when a pop-out opens). |

Windows: the pet window stays topmost; "behind the Dock" places it just under the Dock's window in the topmost
band (`SetWindowPos` after the Dock's HWND), so it is still above every app. Lens's own pop-outs are above it
unless the layer is Over everything. Games and full screen still hide it (§3).

### 11.3 Moves

- **Tuck** (Lively and up, layer Free, Dock on screen, pet on the ground): walks under the Dock, goes behind it, waits
  a moment, then pops up onto the Dock's rim. Uses the existing hop.
- **On demand** (lab and `lens_pet_do`): hop onto the Dock, tuck behind it, climb the nearest window, walk across,
  run, fall from the top, sleep, wave, go home. These skip the level's limits for one move, then the level rules again.
- Around everything: window tops and sides were already floors and walls (§5); the map makes them visible.

### 11.4 The Lens orb roams

Settings › Pets › **Who roams**: your pet, or the Lens orb. The orb is the same `.lens-cloud` used everywhere, driven
by the same engine (it walks as a roll, hops, tucks behind the Dock), with squash on landing and a slow pulse when
Lens Magic is thinking. It wears no sprite, so it needs no art.

### 11.5 Known gaps (wave 6)

- Behind the Dock and Over everything are Windows only; other systems keep the pet in front.
- Third-party overlays that re-raise themselves (some game overlays) can still sit above Over everything.
- Not run on a real PC yet. The lab is the place to check it (Campton's second monitor).
- Intuitive creation: the Pet maker (§10.1) already starts on "Roll one / Describe it / Pick a starter"; the
  setup flow that makes your pet during Lens setup belongs to the onboarding plan.

## 12. Where it roams and what it tells you (wave 7)

From Campton's note of 2026-12-04 (§9). The lab stops being a control panel. It becomes a small live demo of the pet
on a Dock, with two simple choices under it. Every move button, the map and the layer move to a folded "More"
part at the bottom, which the screenshots and agents still use.

### 12.1 Where it roams (three cards, the one setting that matters)

`pet.reach`, picked from three cards in the lab and in Settings › Pets. Each card shows the same mini demo, in a different mode, so
you see what you get before you pick it.

| Card | `reach` | What the pet does | Level it sets |
|---|---|---|---|
| **On the Dock** (default) | `dock` | Lives on the Dock's rim: walks it, sits, naps, hops. Never leaves it on its own. When the Dock hides (auto-hide on overlap), the pet slides down with it and comes back when it does. Dropped elsewhere, it hops back to the Dock. | Lively |
| **Along the bottom** | `bottom` | Walks the bottom of the desktop and the Dock, hops on and off it, sits and idles for a while, tucks behind the Dock (layer Free). No windows, no Top Bar. | Lively |
| **Everywhere** | `everywhere` | What Showtime did before: window tops, climbing window sides, the Top Bar, every display it may visit. | Showtime |

- Moves on demand (`lens_pet_do`, the testing part) still go anywhere for one move, then the card's rules again.
- Resting and Passive stay in Settings › Pets › How lively, for people who want it still. Picking a card in the lab
  sets the level shown in the table; the Settings row changes only where it roams (one setting per row, so Undo
  and going back are exact).
- Old configs have no `reach`: `everywhere` when walkOn has windows on and the level is Showtime, else `dock`.

### 12.2 Hides with the Dock

The watcher already tells the Dock `lens://dock-visible`. It now tells the pet windows the same thing (`pet://dock`).
When the Dock slides away and the pet is on it (or reach is On the Dock), the pet sinks with it, the same distance, in the
Dock's own timing (`--lens-dur-*`). It rises again with the Dock. On the ground (Along the bottom) it stays, because only
the Dock moved.

### 12.3 What it tells you (bubbles)

`pet.notify`, three choices under the cards:

| Choice | What shows a bubble |
|---|---|
| **Nothing** | No bubbles. Lens Magic still shows on the pet's face (§4). |
| **From Lens** (default) | Lens's own notifications: timers, calendar, Lens Magic waiting for your OK, updates ready. |
| **Everything** | Also apps asking for attention (the flashing taskbar button the Dock already shows, `lens://dock-attention`), and other apps' Windows notifications when the Notification Center has access to them. |

- A bubble is one line: the app's name and the title ("Discord · New message"), for 7 s. Bodies never show on the
  pet. (Later: a click on the bubble opens the app or the Notification Center; the pet window is click-through
  outside the pet today.)
- Quiet rules win: Do Not Disturb, full screen, games and meetings show no bubble (they still land in the
  Notification Center). At most one bubble every 20 s; more wait in line, and three or more become "3 new".
- While a bubble shows, the pet stops, faces you and waves once (On the Dock and Along the bottom) or hops (Everywhere).
- Windows notifications from other apps need `UserNotificationListener`, which wants package identity and your OK. Lens
  already asks for it in the Notification Center; without it, Everything means Lens plus apps asking for attention, and
  the card says so.

### 12.4 The lab as a demo

- Top: a live mini scene inside the panel (a strip of desktop with a Dock), with your pet (or the orb) running the
  real engine on that small world, in the mode of the card you're on. The Dock in the scene hides and comes back every
  few seconds in On the Dock, so you see the pet go with it.
- Under it: the three cards, then the three bubble choices, with "Show me" sending a sample bubble to the real pet.
- Folded at the bottom: "More" (display, map, layer, every move).

### 12.5 Ideas for later (suggested, not in a wave yet)

- **Bedtime:** the pet naps on the Dock outside your working hours (DND schedule) and wakes with a stretch.
- **Remind me:** the pet holds a sign for a timer or a calendar event a minute early, instead of a bubble.
- **Follow the mouse to the Dock:** when you move toward the Dock, the pet steps aside so it never covers an icon.
- **Per-app quiet:** "Never bubble for this app" from a bubble's right-click.
- **Sound:** a soft chirp with a bubble, off by default (the pet sound setting exists).

### 12.6 Waves

- **7a:** `reach` and `notify` settings, the engine rules for On the Dock and Along the bottom, hides with the Dock,
  the lab as a demo. Tests in petsRoam.test.ts.
- **7b:** bubbles from Lens notifications and apps asking for attention; Windows notifications when access exists.
- **7c:** PC test on Campton's second monitor, then polish from what we see.

Status (2026-12-04): 7a and 7b are in PR 55. Done: `pet.reach` and `pet.notify` (config, catalogue, Settings,
lab), the engine rules (src/pets/life/behaviour.ts `reach`), hides with the Dock (watcher → `pet://dock`, controller
`sink`), bubbles (src/pets/life/notices.ts: Lens notifications, apps asking for attention, the lab's sample), the lab
as a demo (src/pets/lab/LabDemo.tsx runs the real controller on a small world). Tests: petsReach.test.ts. Not yet:
other apps' Windows notifications in Everything, clicking a bubble, old configs keep reach On the Dock.

## 13. Feel (wave 8)

From the 2026-12-09 build-out (§9). Pure engine work in `src/pets/life/behaviour.ts`, tests in petsFeel.test.ts.

- **Throw:** the hand's speed, smoothed over the last ticks, is what the pet leaves with (cap 1.6 px/ms). Air drag
  0.0007 per ms, half-speed bounce off the screen's sides. A still hand drops it straight down.
- **Landings:** faster than 0.9 px/ms is a hard landing (a 420 ms squash; 160 ms otherwise).
- **Carried:** the feet trail the hand (Shimeji's sway) and the sprite leans; not with reduced motion.
- **Rides windows:** remembers the window top it stands on (left edge, width) and goes with it up to 160 px a tick.
- **Touch:** head pat, body poke (`touchZone`, upper 55 % is the head); past 5 touches it steps away.
- **Night:** 22:00 to 06:00 naps weigh 3x, wandering 0.4x.
- **Sit here:** in the pet's menu and as the move `sit` (10 minutes).

Not built: edge peek, eyes that track the pointer pixel by pixel (a curious idle pet turns to face it), ceiling
crawl.

## 14. Controls (wave 9)

Fourteen settings, each with a default that leaves the pet as it was: opacity, hideOnHover, throwStrength, gravity,
rideWindows, dayNight, touchZones, fpsCap, off (behaviours), bubblesPerHour, bubbleSeconds, apps, agentPets. The
full table is docs/pet.md §14. Settings › Pets: **Lens apps** and **AI apps** sections for everyone; **How it feels**,
**How it is drawn** and **Bubbles** under More options.

Not built: a hide key, hide for chosen apps, per-app quiet for bubbles, bubbles you can click, sound volume and
per-event sounds, a live reading of what the pet costs, still mode beyond reduced motion.

## 15. Lens apps (wave 10)

Campton, 2026-12-09, with a picture of a character standing on a music player: "maybe they interact with our apps
like this too if they have that setting on". `pet.apps` (off as a whole), `src/pets/life/apps.ts` (`appCue`),
tests in petsApps.test.ts. What each app does and reads: docs/pet.md §13. The Dock tells the pet windows where the
mini player sits (`pet://perch`, two fractions of the Dock's width) only in a `LENS_PETS=1` build.

Not built: Calendar, Quick Settings and Lens Snip (no signal the pet may read; the snip begin event is no longer
sent), the sound level, perching on the Top Bar's mini player, drag onto any window to sit (use Sit here).

## 16. AI apps on the pet (wave 11)

`pet.agentPets` (off; blocked for AI apps in the catalogue, so only the person switches it on). Tools:
`lens_pet_status`, `lens_pet_release`, `lens_pet_capabilities`, `lens_pet_get`, `lens_pet_validate`. Rust keeps the
statuses in memory (`src-tauri/src/pets/agents.rs`: a 30 second lease per connection, most urgent first, at most
8) and sends `pet://agents`; `src/pets/life/agentLink.ts` turns the lead app into the presence Lens Magic uses.
Lens Magic wins while it is busy. The agent-facing guide is docs/pet.md §8.

Changed from the first plan: there is no register or heartbeat call (the status is the lease, and the app's name
comes from its connection), and consent is one switch for all connected apps, not a card per app.

Not built: a pet of its own per app ("a pet each"), an app wearing a pet it made, emotes, custom animations as
data, a check that returns a picture (frames are drawn in the page, not in Rust), a ready-made Claude Code hook
file (the mapping is in docs/pet.md §8.1).

## 17. Still to come

- **Run it on a real PC** (§7.1 plus the lists above). Nothing here has run on Windows.
- **Creator (wave 12):** several accessories with draw order, expressions, palette tools, per-pixel touch-ups,
  custom animations, GIF and sticker export, Aseprite and GIF import.
- **Company (wave 13):** a focus timer with the pet working beside you, a second pet, keepsakes with no decay.
- Research and licences: the plan doc from 2026-12-09 (25 projects read; ideas only, no code or art taken).
