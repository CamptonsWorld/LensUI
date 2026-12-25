# Lens Buddy: study plan

Status: on `release/0.7.7`, hidden behind `LENS_BUDDY=1`; Lens Live is built with it on. Built: the Buddy, its studio, its page in Settings, its talk, what it does on the PC, and a small one on the desktop ([the newest ask](#everything-on-the-list-and-more-the-thirteenth-ask-2026-12-23)). What it does on a PC has only been tested without one   ·   Owner thread: [Rewrite broski for Lens with full UI](https://claude.ai/code/project/chan_01HLVpUzJ5GB8u2ryMr5GWR9?thread=cmsg_01HLVpUzJ5GB8u2ryMr5GWR9STMxREH3PrqLencbezgFMq)

This file is also the handoff. "Where it stands" at the end is kept current after every wave.

## The ask

Asked in the Lens Buddy project thread, 2026-12-09, in full:

> https://github.com/joeblau/broski
>
> this comes from MIT code, let's do a re-write for our purposes with Lens, which you can understand
>
> and a full u.i build out in Lens' aesthetic, buttons, features, and suggested features for him, and our unique lens look

Later the same day, with a 12 second video attached:

> reference video for qualiy and shots

How this thread reads it:

- **"A re-write for our purposes with Lens."** Not a port of the Swift app. The same idea (a soft figure with two bright eyes that looks at you and reacts), written again in Lens's stack (TypeScript, React, WebGL 2), under Lens's rules, and useful to Lens: it shows what Lens is doing, the way the pet does.
- **"A full UI build out in Lens' aesthetic, buttons, features."** A complete window around it, built from Lens's own controls: raised keys, fill bars, knobs, the segmented picker, switches, the window buttons.
- **"Suggested features for him."** "Him" is the Buddy. The list is in [Gaps filled](#gaps-filled) and is long on purpose.
- **"Our unique Lens look."** The Buddy should not look like broski with a new coat. It wears the one thing that is only Lens's: the Lens cloud.
- **"Reference video for quality and shots."** The video sets how good it has to look and which views it needs. What the thread could see of it is in [Research](#the-reference-video).

### The second ask (wave 2)

Asked in the same thread, 2026-12-09, after trying the wave 1 preview, in full:

> Let's give him a full body, a more smooth UI, more colors, a better look section, more look ways, make sure the preview themes work for the color layout of the studio, make sure we have a lens buddy area within settings, a pop-out studio for this. Let's give him a whole host of accessories as well that make sense for him. And a female version, and all suggested features based on essentially what we're trying out here, and then a plan for the integration of Lens Buddy, which you can name, by the way, into Lens as a functional feature somehow, wherever it makes sense. Keep building it out strong. Allow us to talk to it, have a listening feature, have a response feature, have a brain feature where we can choose Claude to talk within the app itself. Headless. Continue to build this out.

How this thread reads it:

- **"A full body."** The whole figure, head to feet, that can wave, shrug, point, cheer, dance and bow. The bust stays as a closer shot of the same figure.
- **"A female version."** A second body with its own outline, hair and lashes. Since the seventh ask the two are one Buddy's Body choice, Broad and Slender (see [The name](#the-name)).
- **"More colors, a better look section, more look ways."** A look is now two choices, what it is made of and its colours, with sixteen ready-made looks on top, four eye shapes, hair and lashes. The Look section shows each ready-made look as a small picture of your own Buddy wearing it.
- **"A whole host of accessories that make sense for him."** Twenty-six things to wear and hold, many tied to something Lens does: headphones for Lens Music, a magnifier for searching, a wand for Lens Magic, a book for the Guide, a monocle because it is a lens.
- **"A more smooth UI", "preview themes work for the color layout of the studio."** The studio is rebuilt as a stage and five panels, moves between them softly, and takes its colours from the theme pack and the accent the way Lens's own windows do. Checked in all 22 packs.
- **"A Lens Buddy area within settings, a pop-out studio."** A Lens Buddy page in Settings for the everyday choices, and a key there that opens the studio in a window of its own.
- **"Talk to it, a listening feature, a response feature, a brain feature where we can choose Claude ... headless."** You type or speak, it listens, thinks and answers in a bubble and out loud. The brain is whichever AI you pick. "Headless" is read as Claude Code's own headless mode: Claude answers inside the Buddy, on your Claude plan, through your own Claude Code, with no Claude window. Lens's `main` gained that way of reaching Claude the same day, so the Buddy offers it as its **Claude plan** brain, beside Claude on a key: see [Claude, and what "headless" means](#claude-and-what-headless-means).
- **"A plan for the integration ... wherever it makes sense", "which you can name."** [Where the Buddy lives in Lens](#where-the-buddy-lives-in-lens) and [The name](#the-name).
- **"All suggested features."** The list in [Suggested features](#suggested-features) is rewritten around what this wave tried.

### The third ask (a body like the picture)

Sent in the same thread, 2026-12-09, after trying the wave 2 preview: one picture, and no words.

The picture is a whole figure standing on a dark stage. It has the same soft head and the same two bright pill eyes, on a taller and more human body. It is a little under six heads tall, where the wave 2 body was four and a quarter. The neck is short and the shoulders are wide and round. The arms hang a little out from the sides, with a dark gap between each arm and the body, and end in mitten hands with a thumb that reach the middle of the thigh. The waist is a touch narrower than the hips. The legs are long, part at a small flat notch, and end in feet that turn out. The Lens cloud runs through all of it (a purple head, a blue arm, a pink shoulder, green legs) with small stars, and a soft glow lies on the floor under the feet.

How this thread reads it:

- **The picture is the body the Buddy should have.** The broad body is rebuilt to its measurements, taken from the picture row by row (see [Design](#design)). The head and the eyes were already the picture's, to within two hundredths of a head.
- **The slender body gets the same change in its own outline:** the same height, hands and feet, with narrower shoulders, more of a waist and finer limbs.
- **Everything that hangs on the body moves with it:** things to wear, the moves, the three shots, and the lens the cloud is seen through.
- **The picture itself is not kept in the repository.** It came with no word on where it is from, so only its measurements are used (`src/buddy/render/body.ts`).

### The fourth ask (the slender body's hair and lashes)

Asked in the same thread, 2026-12-09, with a picture attached, in full:

> give iris a better default hairstyle  and 3 eyelashes atop each eye

The picture is a head and shoulders with no face, seen from the front, with wavy hair that reaches the shoulders. The hair is parted to one side, lifted where it sweeps away from the parting, and full at the sides. It falls in loose layered waves, and its ends turn in and out where they meet the shoulders. It is brown with lighter streaks.

How this thread reads it:

- **"A better default hairstyle."** A seventh hairstyle drawn from the picture, called Waves, and the slender body starts with it in place of the bob. The bob stays in the list, and the broad body can wear Waves too.
- **"3 eyelashes atop each eye."** Three lashes on the top edge of each eye, fanned towards its outer corner. Wave 2 drew two, at the corner, under a line in the studio that already said three.
- **The colour is the look's.** The Buddy's hair takes its colour from the look it wears, as all its hair does, so Waves is not brown. Hair with a colour of its own, and streaks, was suggestion 42, and is built since ([Made yours](#made-yours)).
- **A Buddy that is already set up.** The remembered note cannot say whether the slender body's bob was chosen or was only how it came. A note written before this change that still has it in the bob gets Waves, once. Any other hair in it is left alone, and a bob picked from now on is kept.
- **This picture is not kept in the repository either,** for the same reason.

## What it's for

Lens has a voice, an orb and a pet, but no face and nobody to talk to. Lens Buddy is a small figure that keeps the person company on their desktop: it looks at them, shows what Lens is doing (it thinks when Lens thinks, looks straight at them when Lens needs an OK, smiles when the job is done), wears what they dress it in, and answers when they talk to it, in the voice and with the AI they picked. It is for the person who wants Lens to feel present and a little personal. It is company with a job: it shows state and it talks, and it never does anything on the PC by itself.

## Research

### broski

[joeblau/broski](https://github.com/joeblau/broski) is a persona for iPhone, iPad and Mac in Swift, SwiftUI and Metal. Read on 2026-12-09 at its only commit (`3639914`, 2026-12-08).

- **How it draws.** A 3D head (a `Head.usdz` mesh) over a 2D body (a soft shape worked out per pixel) in one Metal pass. The eyes are shapes drawn on the face, so they can blink, wink, smile, squint and glow without any new mesh. A warm gradient on light backgrounds, a blue glow on dark.
- **How it behaves.** One engine: springs for every value, idle life (breathing, blinks, small eye darts, wandering), an attention system (eyes lead, the head follows, the body trails) and short clips layered on top: blink, double blink, wink left and right, smile, tilt, nod, shake, look around, surprised, squint, think, listen, sleep and wake.
- **What it senses.** The pointer or a finger; the front camera for eye contact (opt-in, on the device); the microphone for reactions to a voice.
- **Its UI.** A bar of moves, a menu with one key for each, and a tuning panel that mirrors the inputs of the Rive rig it follows: a joystick, and sliders for each lid, the smile, the glow and its width, shading, perspective and size.

What Lens Buddy keeps is the design: the head in 3D over a body drawn per pixel, eyes drawn on the face, the engine's layers, the list of moves with a key each, and a tuning panel with a pad and inputs.

What is Lens's own:

| | broski | Lens Buddy |
|---|---|---|
| Stack | Swift, SwiftUI, Metal | TypeScript, React 19, WebGL 2, no new dependency |
| Figure | a bust: a mesh file for the head, a soft shape for the shoulders | a whole figure, head to feet, in two bodies (broad and slender). The head is made from maths at start-up (`src/buddy/render/head.ts`), the body is a soft shape with arms and legs that move (`render/body.ts`). No asset file. |
| Look | warm gradient, blue glow | the Lens cloud in dark glass with a silver rim, and fifteen more looks from six materials and ten colour sets |
| Dressing | none | hair, lashes, and 26 things to wear in five places |
| What it is for | a persona to drop into an app | Lens's face and company: it mirrors Lens Magic through the same reading the pet uses, and it talks |
| Talking | none | type or speak; it answers in a bubble and aloud, through the AI the person picks |
| How lively | one behaviour | Lens's ladder: Resting, Passive, Lively, Showtime |
| Views | one | Full body, Bust, Close-up, eased; a scripted reel |
| Senses | pointer, camera, microphone | pointer, and the microphone under the sensing rules; camera is a later wave |
| Reduced motion | not handled | nothing loops, views cut, it still blinks and looks |
| Tests | none in the repo | 327, all without a canvas |

**Licence: not confirmed.** The ask says broski is MIT. The repository has no licence file, no licence header and no licence field (its `package.json` says `"private": true`). With no licence, the default is that all rights are kept by the author. Lens Buddy shares no source text and no asset with broski: it was written from scratch in another language, and its head is generated, not copied. It is still openly a rewrite of broski's design, so this is treated as an open decision, not a settled fact: see [Decisions](#decisions). The credit is in [`docs/THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

**The original persona.** broski's code says it follows "the original Rive rig", and its `references/` folder keeps a clip of that persona under the name alanomrv. The soft bust with two pill eyes comes from there. Lens Buddy's figure is in that family, with its own proportions, a whole body and its own material. Worth a credit and a word with the artist before anything ships.

### The reference video

12 seconds, 532 × 360. This thread could look at still frames from it, not play it. The frames show the original persona on white:

1. It rises into the frame from below, small and out of focus, then sharpens.
2. The bust, centred. It blinks, then winks (one eye becomes a dash).
3. Pulled back, inside the rig editor: the head tilts and looks around as a joystick dot moves.
4. A close-up of the face, the lids held half shut from the rig's inputs.

What "quality" means there: no hard edge anywhere, a body that melts away at the bottom instead of being cut off, eyes that glow from inside the face. What "shots" means: an entrance, the bust, a close-up and a pulled-back view.

What Lens Buddy does with it: the entrance is `presence` (it rises, grows a touch and comes into focus); the views are the three shots; the reel plays them in the video's order and then goes on to the body's moves. The pulled-back editor view became the studio itself.

### What Lens already has

- **The Lens cloud** (`src/styles/lens-cloud.css`): six hues on loops of 7, 11, 13, 9, 12 and 8 seconds, in a lens of `#050507` with a silver bezel. It billows and never spins (IDENTITY §3.1). The Buddy uses those numbers exactly, and a test fails if the two ever differ.
- **One reading of what Lens is doing** (`src/pets/life/magicLink.ts`): the pet turns Lens's events into Thinking, Working on it, Needs your OK, Done and Hit a snag. The Buddy imports that reading instead of writing a second one, so the two can never disagree.
- **The presence ladder** (CAMPTON_PHILOSOPHY §7.3) and **the sensing rules** (§7.4). Both apply as written.
- **The controls** (DESIGN §4): `Button`, `IconButton`, `Segmented`, `Toggle`, `Chip`, `KeyChip`, the raised `.lens-key`, the recessed pill input, `PillFillBar`, `RotaryDial`, `WindowButtons`, `LensOrb`. The studio adds no new control except the look pad.
- **One way to pick an AI** (`src/chat/model.ts`, `src/chat/agents.ts`): Lens Chat gives an agent one of five AIs (Lens, Claude, ChatGPT, Gemini, On this PC) and maps each onto Lens Magic's providers. The Buddy's brain uses the same five and the same map, so Lens has one picker and one set of keys. Its sixth, Claude on a Claude plan, is reached the way the chat in Lens Browser reaches it (`src/browser/hookups.ts`, `engineRequest`). Tests keep the maps equal.
- **Lens Magic's way of asking** (`src/ai/client.ts`): `ai_ask` starts a request, `lens://ai/delta` streams it, `lens://ai/done` ends it, `ai_cancel` stops it. A request can turn tools off and refuse a hand-off, which is how the Buddy only talks when it may not do things on the PC.
- **Lens Voice** (`src/voice/contract.ts`, `docs/VOICE.md`): `voice_say` speaks a line through Windows and `lens://voice/speech` reports each word as it is said. It hears through its own microphone and turns what it hears into commands.
- **Settings and windows.** The Settings hub's registry (`src/settings/registry.ts`), and windows that are declared with `"create": false` and built the first time they are opened (`src-tauri/src/app/setup.rs`). Lens Pets (`docs/plans/pets.md`) is the model for the build flag and for the desktop window a later wave needs.

### Claude, and what "headless" means

Lens reaches Claude four ways (`claude_via` in Lens Core, `src-tauri/src/ai/mod.rs`). The fourth, `"plan"`, landed on Lens's `main` on 2026-12-09, the day of this ask, from another thread of the same person's. Its plan, `docs/plans/claude-plan-chat.md`, quotes the ask ("claude chat not working in-line inside of lens chat still, it weirdly pastes it into claude and not actually work. make user setup simple and in-line.") and the choice made on its decision card: **Your Claude plan, via Claude Code**.

| `claude_via` | What happens | Where the answer appears |
|---|---|---|
| `"key"` (the default) | Lens calls the Claude API with the person's own Anthropic API key. | Inside Lens, streamed. |
| `"plan"` | Lens Core runs the person's own signed-in Claude Code in print mode, with none of its own tools, and shows what it writes (`src-tauri/src/ai/providers/claude_plan.rs`). For a talk with the Buddy it stays open and can use Lens's tools (`claude_talk.rs`). The usage counts on their Claude plan. | Inside Lens, streamed. |
| `"app"` | Lens opens Claude Desktop with the question typed in. Nothing is sent until the person presses Enter there. | In Claude Desktop. |
| `"code"` | Lens opens Claude Code the same way. | In Claude Code. |

**What "headless" is read as.** Anthropic's own name for running Claude Code with no window is headless: `claude -p`, its non-interactive mode ([Run Claude Code programmatically](https://code.claude.com/docs/en/headless)). That is what the `"plan"` route does, and the person chose it for the chat in Lens Browser on the day they asked for this. So "choose Claude to talk within the app itself. Headless." is read as: Claude answers in the Buddy's own bubble, on your Claude plan, through your own Claude Code, and no Claude window opens. A first draft of this plan held that reading back as an open decision, because Lens then had a rule against it (`claude_app.rs`: Lens never routes a request through a Claude plan). The rule changed upstream before this wave was handed over, and the Buddy follows it.

**What is built.** Two Claude brains, and both answer inside the Buddy:

- **Claude plan** (`claude_via: "plan"`). It needs Claude Code on the PC and a sign-in, so the Talk panel and the Settings page show those two steps under the picker and tick each off as Lens finds it done. Lens Core answers the question (`claude_plan_status`, which runs `claude auth status`); the Sign in key opens Claude Code's own sign-in in a window of its own (`claude_plan_sign_in`); the install command has a Copy key. Lens looks again whenever the window comes back to the front, which is where the person returns from Terminal or from the sign-in. The words and their order are the same as in the chat's own setup for this route (`src/browser/ChatPage.tsx`, `PlanSetup`), and a test keeps the install command equal. With a step still missing, an ask gets Lens Core's own plain line in the bubble and the question goes back in the box.
- **Claude** (`claude_via: "key"`). The person's own Anthropic API key.

Each is set on the request itself, so the Buddy answers in place whatever Lens Magic is set to, and neither ever opens another app with the question typed.

**What the route lets Claude do.** It began as talk only, which the paragraph below describes and which the chat in Lens Browser still is. Since 2026-12-24 a talk with the Buddy keeps one Claude Code open and offers it Lens's tools, and Lens runs every step under its own rules ([claude-plan-chat.md](claude-plan-chat.md#a-talk-that-stays-open-and-that-can-act-2026-12-24)). The limits are Lens Core's and are not repeated in the Buddy (`claude_plan.rs`, `docs/plans/claude-plan-chat.md`): only `claude.exe` from PATH or Claude Code's own folder, started directly and never through a shell; fixed arguments (`-p`, `--tools ""`, `--disallowedTools "*"`, `--strict-mcp-config`, `--disable-slash-commands`, `--permission-mode dontAsk`, `--max-turns 1`, `--no-session-persistence`); the question on stdin, never on the command line; an empty folder of Lens's own, so no project's hooks or MCP servers load; Lens Magic's privacy setting applies as it does to any cloud AI (Local only refuses). Lens never sees a sign-in or a token. The Buddy adds one thing on top, as it does for every brain: its ask goes out with tools off and hand-off refused. A test holds that the Buddy's own code starts no program, reads no clipboard and holds no key.

**Anthropic's terms, as read on 2026-12-09** ([Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)). Kept here because the Buddy makes this route easier to see than a chat tab does:

- "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users." Developers building products "should use API key authentication".
- The same page says this does not "prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription", and lets a product preinstall or run Claude Code if it agrees to Anthropic's Commercial Terms, leaves the binary unmodified, removes no sign-in method, and never pays for or passes on the usage: each person signs in themselves and is billed themselves.
- Usage on this route counts on the plan: "the Claude Agent SDK and `claude -p` still draw from your subscription limits" ([Use the Claude Agent SDK with your Claude plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)).
- The page ends: "For questions about permitted authentication methods for your use case, please contact sales."

Lens's route stands on the second passage. Whether a product that starts Claude Code for its users needs anything more from Anthropic is that page's own open question, and it is listed under [Decisions](#decisions) so it is asked once, for the chat and the Buddy together.

### Platform notes

- WebView2 is Chromium, so WebGL 2 is there on nearly every PC Lens supports. Where it isn't (a virtual machine, a remote session, an old driver), the processor draws the same Buddy ([For every PC, and everyone](#for-every-pc-and-everyone)). The canvas asks for `powerPreference: "low-power"` so it never wakes a second graphics card, and is see-through around the Buddy (premultiplied alpha), so a frameless window can show the desktop behind it later.
- A graphics driver can take a canvas away (a driver update, the PC waking). The renderer handles the loss and rebuilds when the canvas comes back.
- `getUserMedia` in a Lens window raises WebView2's `PermissionRequested`. Lens answers it per window in Rust for the gestures camera (`src-tauri/src/gestures.rs`). The Buddy's window will need the same for the microphone; until then WebView2 shows its own prompt.
- Speech to text is not something a Lens window can do by itself: WebView2 has no usable speech recognition. Listening has to come from Lens Voice (see [Where the Buddy lives in Lens](#where-the-buddy-lives-in-lens)).
- Hair and hats are built from the head's own maths, once per head, and shared by every picture of it (the stage, the small pictures of the looks, Settings). The first build of a hairstyle takes 16 to 50 ms in this container and a hat about 2 ms; before that was fixed, changing a hat stalled the window for up to a third of a second.
- Frame rate on a real graphics card is not measured yet. Headless Chrome with software rendering is far slower than any PC and says nothing about it.

No market research was done for this plan. Two lessons the thread already had: a face that interrupts gets switched off (the paper clip), so the Buddy never speaks first and never covers work; and an abstract orb says "something is here" but not "it is looking at you", which is the one thing a face adds.

## Gaps filled

What the asks didn't say that the feature needs. Each line says whether it is built or suggested.

### Built in wave 1

- **States.** Awake, asleep, arriving, leaving; five Lens states; four levels of liveliness; a graphics failure (a plain message in place of the Buddy, never a blank box).
- **What Lens is doing.** Thinking: the Lens cloud shows in its eyes and it looks up and away. Working on it: its head goes down over the work, its eyes move across it, and the cloud brightens and billows faster. Needs your OK: it looks straight at you with wide eyes and stays there, and wakes if it was asleep. Done: a smile and a small nod, then back. Hit a snag: a small shake and a squint, no smile. A stuck "thinking" lets go after a minute, as the pet's does; "Needs your OK" never times out.
- **Safety.** (Wave 1; it acts since the twelfth ask.) The Buddy shows; it does not act. It is not a door to Lens Magic (there are three, DESIGN §3.8), and an approval is still a press on the approval card.
- **Sensing.** The microphone is off until the person turns it on, is never remembered, and shows a chip while it is on. No camera.
- **Reduced motion.** The cloud holds still, nothing loops, shots cut instead of gliding. It still blinks and still looks, because those are what it is.
- **Power.** It draws only while it can be seen (a hidden window or a scrolled-away card stops the loop), caps sharpness at two device pixels per pixel, and has a frame cap for each level ready for the desktop (15, 30, 60, 60).
- **Themes.** Dark and light schemes, any theme pack, any accent. On a pale face the eyes turn to ink so they can always be seen.
- **Keyboard and screen readers.** Every move has a key on screen and a key on the keyboard. The look pad works with the arrow keys. The picture has a label that says what it is doing; the status line is announced.

### Built in wave 2

- **Two bodies.** Each a whole figure. (Until the seventh ask each kept its own look and name; now the body is one choice of one Buddy.) Each can be renamed (20 characters).
- **Three shots.** Full body, Bust and Close-up. Hair and a hat always stay in the picture: the view rises to make room for a top hat and never loses the chin.
- **Looks.** Six materials (Glass, Matte, Clay, Chrome, Hologram, Line) by ten colour sets (Lens, Aurora, Tide, Dusk, Rose, Ember, Gold, Moss, Mono, and Accent, which follows the person's accent colour), sixteen ready-made looks, four eye shapes (Pill, Round, Wide, Dot), five hairstyles and none, lashes on or off. Every look is checked in dark and light.
- **Things to wear.** Twenty-six, one in each of five places: on the head (cap, beanie, top hat, crown, party hat, halo, headphones, bow, antenna, flower), on the face (glasses, shades, monocle), at the neck (scarf, bow tie, tie, pendant), on the back (cape, backpack, wings) and in the hand (magnifier, mug, balloon, wand, lantern, book). They take their colours from the look, so nothing clashes with a theme. A hat sits on top of the hair, lifted by it, and a bun tucks under a hat that covers the crown. "Follows Lens" puts a magnifier in its hand while Lens thinks and a wand while it works.
- **Moves.** Twenty-two, in five groups (Eyes, Face, Head, Body, Rest), each with a key: the wave 1 moves plus Wave hello, Point, Shrug, Cheer, Dance, Bow, Jump and Stretch. An arm that holds something keeps holding it through a move. A 33 second reel plays them as a show.
- **The studio.** A stage with the talk box under it, and five panels: Look, Wear, Moves, Talk, More. In a narrow window it becomes one column and the stage and the tabs stay at the top while the panel scrolls under them.
- **The Lens Buddy page in Settings.** Your Buddy (which one, and Open the studio), Look (the sixteen ready-made looks as pictures), How lively (the ladder, Follow the pointer) and Talk (the brain, Say answers aloud, the name). The brains are keys under their description, each with the one line that says what it needs, as many to a row as fit: six of them beside their own description squeezed it to a word a line at the width the Settings window opens at. The page and the studio read and write the same remembered note, so a change in one shows in the other at once.
- **A window of its own.** `buddy` is declared in `tauri.conf.json`, built the first time it is opened, closed again after ten idle minutes, and never built while the Buddy is hidden (`src-tauri/src/buddy.rs`).
- **Talk.** Type into the box, or press the microphone key and speak. It listens, thinks and answers in a bubble on the stage, a word at a time, and aloud if "Say answers aloud" is on. Stop ends either at once; Escape does too. The talk is one small state machine with three swappable ports (a brain, a voice, a microphone), so the same code runs in Lens and in the browser preview.
- **The brain.** Lens (built in, no setup), Claude on your Claude plan, Claude on your key, ChatGPT, Gemini, or a model on this PC, through Lens Magic with no hand-off, and with tools off unless the person lets it do things. The persona and the last twelve turns go with each ask, because a brain forgets between asks; Claude on a Claude plan remembers the talk and gets only what is new. The persona asks for one to three short sentences, for a plain "I don't know" when that is the truth, never for passwords or keys, and, when the person wants something done, for a line that says Lens Magic can do it and where the orb is.
- **Claude, headless.** The Claude plan brain: your own Claude Code answers inside the Buddy, on your Claude plan, with no window. Under the picker, two steps that tick themselves off (Get Claude Code, with the command and a Copy key; Sign in with your Claude plan, with a key that opens Claude Code's own sign-in), then one line that says answers count toward the plan. See [Claude, and what "headless" means](#claude-and-what-headless-means).
- **What is kept.** The choices above, in one note in the window's own storage. Never the talk itself (it is gone when the window closes, and "Forget this talk" clears it sooner), never the microphone's state, never anything about the person. Wave 1's smaller note carries over.
- **What is not there yet, said plainly on screen.** Inside Lens the microphone key is not shown, because Lens Voice cannot yet hand a sentence to a window (see below). The Talk panel says where the voice is chosen.
- **Failures.** A brain that cannot answer gives one plain line in the bubble, and the question goes back in the box, marked, to be asked again, changed or typed over (it also leaves the talk, so the brain never sees it twice). A voice that cannot speak still shows the words at a reading pace. A microphone that fails part-way hands back what it heard and sends nothing.
- **Reduced motion, again.** Checked on screen this wave: with motion reduced the picture does not change at all between blinks. That check found the head still rocking by a third of a degree, which is fixed and now tested.

### Built after wave 2 (the third and fourth asks)

- **The body from the picture.** Both Buddies stand a little under six heads tall, where they stood four and a quarter. A short neck, round shoulders, then a chest, a waist and hips that melt into one trunk. The arms hang a little out from the sides and the legs part at a small flat notch. The slender body has the same change in its own outline.
- **Hands.** A mitten with a thumb, where there was a ball. A hand turns as a person's does: the thumb is towards the body while the arm hangs, and uppermost when the hand is held up or comes in front. The left hand closes into a fist round a handle or a string (the magnifier, the wand, the lantern, the balloon) and stays open under a mug or a book.
- **Feet.** Turned out, and flat on the ground from the ball forward, with the heel under the ankle.
- **Knees.** A crouch bends the knees towards the viewer, so the legs are seen shorter and the knees part only a little. Before, legs of their full length bowed out.
- **Everything refitted.** The thirteen things worn at the neck, on the back and in the hand are redrawn for the new shoulders, chest and hands. The moves keep their names and keys and are retuned: a wave is an elbow out and a hand up beside the head, a shrug keeps its elbows in, a jump goes higher, and the hand that thinks comes up to the chin. The full shot stands further back, so the taller figure has room to jump, and the lens the cloud is seen through is larger over the whole figure.
- **Waves.** A seventh hairstyle: wavy, to the shoulders, parted to one side. Over the head it is a shell like the other styles, lifted on the side the hair sweeps to. Below the ears it is a curtain of sixteen locks that swings in and out as it falls. One sheet of it lies over each shoulder, in front of the body, and one goes down the back, behind it. The slender body starts with it.
- **Hats over Waves.** A cap, a beanie and a top hat press the lift flat, the way they tuck a bun away. A crown rests on the hair and tips a little towards its lower side, so its band shows all the way round.
- **Three lashes.** On top of each eye, fanned towards its outer corner. They follow the eye: down with a lid that squints or shuts, up on the arch of a smile, further apart on a wider eye. The line beside the switch now says where they are.
- **An older note.** The remembered note says which starting looks it was written against (`SETTINGS_EDITION` in `src/buddy/store.ts`), so a starting look can change without undoing a choice.
- **Two slips the new tests caught.** The hand at the chin asked its elbow to fold further than the engine lets one fold, so it stopped at the collarbone. It now tucks the elbow in front of the chest and the fingertips reach the chin. And the top of a jump was held a little under the height it was written to reach.

### Suggested features

Rewritten around what this wave tried: a whole figure that is dressed, lives in Settings and a studio, and talks. Numbered so they can be picked by number. The waves they fall into are under [Waves](#waves).

**Built since.** With the fifth ask ([Built for 0.7.2](#built-for-072-the-fifth-ask)): 26, 27, 29 and 31, and saving a picture from 33. On 2026-12-23 ([Hold a key and talk](#hold-a-key-and-talk-2026-12-23) and [Everything on the list, and more](#everything-on-the-list-and-more-the-thirteenth-ask-2026-12-23)): 1, 2, 4, 8, 10, 12, 14, 17, 20, 21, 23, 34 and 36 as written; 5 for a voice each kept Buddy has; 19 for music, 22 for "hide Buddy" and "show Buddy", and 25 for timers. 9 gave way to [It does things](#it-does-things-the-twelfth-ask). In round three of the same ask ([Made yours](#made-yours)): 6, 11, 28, 30, 32 and 42 as written; the rest of 19 but for the lantern and the locked PC; and the short loop from 33, as a clip. In round four ([For every PC, and everyone](#for-every-pc-and-everyone)): 37, 38, 40 and 41, each further than it was written. In round five ([Drawn by hand, and things to play](#drawn-by-hand-and-things-to-play)): 15, 24 and 33 as written, and 39 but for the battery.

Talking, which this wave started:

1. **Listening inside Lens.** One addition to Lens Voice: hand the next sentence to a window as words instead of running it as a command. The Buddy's microphone key then works in Lens exactly as it does in the preview. Push to talk first.
2. **Hands-free talk.** After it answers, it listens again for a few seconds. It ends on silence, on Escape or on "that's all", and the microphone chip shows the whole time.
3. **Speak over it to stop it.** Talking while it talks stops its voice and listens.
4. **"Hey Lens" turns its head.** With Lens Voice's wake word on, the Buddy looks up and listens when it hears it.
5. **A voice for each kept Buddy.** Each picks one of the voices Windows has, with speed and pitch. Better voices later, on the PC first.
6. **A brain for each kept Buddy**, if that is how the person likes them.
7. **A Claude that stays warm.** Claude on your plan is built ([Claude, and what "headless" means](#claude-and-what-headless-means)), and each answer starts Claude Code afresh, which costs a second or two. One Claude Code kept open for the length of a talk would answer sooner. It belongs to the route in Lens Core, and the chat in Lens Browser would gain it too (`docs/plans/claude-plan-chat.md`, "Not done yet").
8. **It knows Lens.** A "how do I" question is answered from the Guide, with a "Show me" key that opens the right page in Settings.
9. **Hand it to Lens Magic.** When the person asks it to do something, a key under the bubble opens Lens Magic with the ask already typed. The person presses, and the approval card still decides. The Buddy stays out of the three doors; it points at one.
10. **It remembers, if you ask it to.** A short list of things the person told it to keep (what to call them, what they like), on this PC only, shown and editable in Settings, with Forget everything. Off until the person turns it on.
11. **Keep a talk.** Save a talk or copy it as text. Off by default: a talk is gone when the window closes.
12. **Read to me.** It reads the selection or the page aloud through Lens Voice, as the face of "read back".
13. **Your language.** It answers in the language it is spoken to in, and its own words are in Lens's translation table.

Into Lens:

14. **Settings in Lens Core**, beside the pet's, so they survive a reinstall, sync with Settings and have Undo. They live in the window's own storage today.
15. **The face of a spoken talk.** In Lens Voice's conversation panel, a choice of the orb or the Buddy.
16. **A body for a Lens Chat agent.** Any agent in Lens Chat can wear a Buddy: its picture in the list, its figure in the header, moving while it types.
17. **Desk Buddy.** A small Buddy on the desktop, in a corner or standing on the Dock's rim. See-through window, clicks pass through everywhere but the Buddy, drag to move it, it remembers where. Left out of screenshots and screen sharing unless the person says otherwise.
18. **One body at a time.** A single choice, "Lens's body": the orb only, a pet, or the Buddy.
19. **Follows Lens, all the way.** Headphones while Lens Music plays, the book while the Guide is open, the mug through a Focus session, a party hat when a long job ends, the lantern in Night Mode, asleep when the PC is locked.
20. **It looks at what matters.** A glance at the corner a notification arrives in, a turn towards the approval card, a look at the Dock when a download ends. Each a glance, then back.
21. **Calm-down.** Resting, or hidden, for fullscreen apps, games, meetings, Do Not Disturb and battery saver, then back. The pet already has the signals.
22. **Ask Lens to change it.** `lens_buddy_set_look`, `lens_buddy_wear`, `lens_buddy_do` and `lens_buddy_set_level` in the Control catalogue, so "put the top hat on the broad body" works. Never a tool that turns the microphone on (§7.4 rule 1).
23. **Hover to wake, click for a menu** on the desktop: how lively, sleep, hide for an hour, open the studio.
24. **A hello at the end of setup.** Once, on the last page: it rises, waves and says nothing.
25. **Timers and focus.** It looks up when a Lens Timer ends and sleeps through a Focus session.
26. **Lens Mobile.** The Buddy as the face on the phone while the phone controls the PC.

Make it yours:

27. **Outfits.** Save the look, the hair and everything worn under a name, and switch between a few. One per theme pack if the person likes: "Follows the theme".
28. **Your own colours.** A colour set made of six hues picked on the Color Wheel.
29. **More bodies.** A third, smaller and rounder, and two fill bars for height and shoulders.
30. **More to wear.** A camera for Lens Snip, a phone for Lens Mobile, a broom for Lens Cleaner, an umbrella for the weather, shoes, and a seasonal set that is off unless asked for.
31. **Share a Buddy.** A small plain-text `.lensbuddy` file, as pets have `pet.md`.
32. **Temperaments.** Calm, Curious, Sleepy, Playful: how often it blinks, how far it wanders and which small things it does by itself, on top of the ladder.
33. **Backdrops and pictures.** A choice of what is behind it on the stage, "Save a picture" with a clear background for an avatar, and a short loop made from the reel for the site.
34. **Dances to music.** With Lens Music playing, a nod on the beat, and the dance at Showtime. A switch, off by default.
35. **Eye contact.** With the camera on, it looks at you when you look at it. On the device only, off by default, with the camera chip, on the gestures camera Lens already has (§7.4).

Craft still owed:

36. **Keys for the knobs.** `RotaryDial` has no keyboard support today. The three Shape knobs need arrow keys before the studio is called accessible.
37. **High contrast and forced colours.** Force the Obsidian look and draw the eyes in the system's own text colour.
38. **A still for PCs without WebGL 2.** A drawn Buddy in place of the message.
39. **Measured power.** Graphics time per frame and battery draw at each level on a real laptop, and a pause when another window covers it.
40. **A screen reader pass.** The roles and labels are there; nobody has listened to them.
41. **Cloth and hair that move.** The cape, the scarf, long hair and the lengths of Waves move a little with the body. (Hands and feet had their second pass with the third ask.)
42. **Hair with a colour of its own.** Hair takes the look's colour today. A choice of hair colour apart from the look, with lighter streaks through it, as the picture Waves was drawn from has.

## Design

Checked against DESIGN.md §1, §2, §4 and §5 and VOICE_AND_STYLE §2 to §6.

**The Buddy.** A soft figure with no hard edge, a little under six heads tall: a head taller than wide, a short neck, round shoulders, two arms that hang a little out from the sides and end in mitten hands, a chest, a waist a touch narrower than the hips, and two legs that stand on turned-out feet. The outline melts into what is behind it and a soft pool of light sits under the feet (a shadow on a pale theme). Two bright eyes sit on the front of the face. There is no mouth; the eyes do everything. Lids shut to a line, a smile arches them, a squint narrows them, surprise widens them. The broad body has the wider shoulders and no hair to start with. The slender body has its own outline, wavy hair to the shoulders and three lashes on top of each eye.

**The body, measured.** The body is the third ask's picture, measured. The head is the ruler: the picture's outline was read row by row in heads, which gave where each part sits and how wide it is (the neck, the slope of the shoulders, the chest, the waist, the hips, an arm at the shoulder, the elbow and the wrist, a leg at the hip, the knee, the calf and the ankle, a hand and a foot). Those are the numbers in `BUILDS.ray` (`src/buddy/render/body.ts`). The broad body's standing outline was then drawn at the picture's size and laid over it, and the numbers were adjusted until the two matched: see [Proof](#proof) for how closely. The slender body's numbers are the broad body's with narrower shoulders, more of a waist, finer limbs and smaller hands and feet. Her legs are as long as his, so she is as tall but for her feet.

**Hair.** Seven choices: none, Crop, Bob, Waves, Ponytail, Bun and Long, each in the look's own colour or in one of ten. Each is a soft shape round the head, cut where the hair ends and opened for the face. Waves is the one that leaves the head: below the ears it is a curtain of locks that widens as it falls, swings in and out in slow waves, and ends in tips of differing lengths that turn out and in on the shoulders. Hair is drawn in the body's own material with the look's hair colour over it, so glass hair is darker glass and clay hair is clay.

**The looks.** A look changes colour and material only. It never moves or reshapes anything (IDENTITY §3.1).

| Material | What it is |
|---|---|
| **Glass** | Colour floating inside dark glass with a silver rim and a few stars. On light themes the glass is frosted. |
| **Matte** | Flat and quiet. Only the eyes are lit. |
| **Clay** | Soft and solid, lit from above. |
| **Chrome** | Polished metal that mirrors a studio. |
| **Hologram** | A projection in fine lines that drift. |
| **Line** | Drawn in one glowing line, with nothing inside. |
| **Cartoon** | Flat colour with one step of shade, in a bold line. |
| **Pencil** | Strokes that follow the form: pencil on a light page, chalk on a dark one. |
| **Pixel** | Large squares, a few colours, and an outline one square wide. |

**Nebula** (Glass with the Lens colour set) is the default: the Lens cloud in the shape of a body, Lens's one colour moment worn by its figure, and the reason the studio around it is monochrome. Whether twenty-five looks sit well with "colour is earned" is an open decision; every one of them stays inside the Buddy's outline and none colours the window.

**Things to wear** are small models, drawn in the look's own colours until a colour is picked for one. A thing never changes how the Buddy moves, except that a hand holding something keeps hold of it.

**Motion.** Every value is a spring that settles and never rings (DESIGN §5: settle, don't bounce). The eyes move first, the head follows, the shoulders trail. A gaze that jumps gets a blink, as eyes do. It arrives by rising into focus and leaves by sinking out. The shot changes by gliding. In the studio's chrome, only transform and opacity move, on the motion tokens.

**The studio.** One window, two columns under one header.

- Header: the Lens orb, "Lens Buddy", one line that says who it is and what it is doing now, the Buddy's name, which can be changed there, the microphone chip while a microphone is on, and the window buttons directly on the title bar.
- Left, the stage: the Buddy in a recessed well with one hint line, and its speech bubble when it has something to say. Under it the shot picker and Play the reel, then the talk box: a microphone key where one can be used, a recessed pill to type in, and one round key that is Send, or Stop while it thinks or speaks. While it listens the microphone key is the one accent-filled key in the window.
- Right, one panel at a time, changed with a segmented picker: **Look** (ready-made looks as pictures, Made of, Colours, Eyes, Hair), **Wear** (the five places), **Moves** (the five groups and what it does while Lens works), **Talk** (Brain, Voice, Name, This talk) and **More** (How lively, Senses, Steer, Face, Shape).
- Under 900 px wide it is one column. The stage stays at the top and the picker stays under it, so the Buddy is in view while it is dressed and a panel can be changed from anywhere. Choosing Talk brings the talk box back into view.

Every colour in the studio is a theme token. What is chosen carries the accent the way Lens's own controls do: a ring in the accent, and a wash of it where the pack allows one.

**The Lens Buddy page in Settings.** Lens › Lens Buddy, after Hands-free (and after Pets, once Pets is shown) and before Lens Apps. Four sections, each a card that folds: Your Buddy, Look, How lively, Talk. It holds what most people change; hair, eyes, things to wear and the moves are in the studio, one key away (DESIGN §4.3: simple first, depth on demand).

**Talking.** The Buddy never speaks first. A talk has four moments, and its body shows each: listening (it leans in with a hand to its ear), thinking (Lens's own thinking look, hand to chin), speaking (an open hand that moves as it talks, and a small nod on each word), and idle. The answer is in a bubble on the stage, never over the Buddy's face, with keys to hear it again or hide it.

**Words.** Plain, short, no exclamation marks. The Lens states use the pet's words and the approval card's own title ("Needs your OK"). The ladder uses its own names. The one that thinks is called Lens; "Lens Buddy" names the figure and the feature, never the helper.

**Screenshots.** `bun run parity:buddy` builds the harness and shoots 31 scenes in each of three theme packs, plus 15 sheets of Buddies side by side in one dark and one light pack, into `tools/parity/buddy/shots/`, with a contact sheet for each pack. It fails on any page or console error. `node tools/parity/buddy/build.mjs --preview` builds a page that runs in any browser, with a strip that switches between every theme pack and between the studio and the Settings page. In that page the brain, the voice and the microphone are stand-ins (`tools/parity/buddy/previewPorts.ts`): where the page's host offers Claude, a voice and dictation it uses those, and otherwise Lens's stock lines. The Claude plan brain is the one thing a browser page can't stand in for, because it is a program on the person's PC: the preview lists it with its setup steps, says under its name that a browser can't start it, and gives that same line back if it is asked. `?plan=` shows each step of the setup for the screenshots.

## Where the Buddy lives in Lens

The plan for making Lens Buddy a working part of Lens, place by place.

| Place | What the Buddy is there | State |
|---|---|---|
| **Settings › Lens Buddy** | The everyday choices, and the way in to the studio. | Built, hidden behind the flag. |
| **The studio**, a window of its own | Where it is dressed, moved and talked to. | Built, hidden. Opens from Settings. |
| **Lens Magic** | The Buddy mirrors what Lens is doing, and does what it is asked through the same tools, checks and approval card ([It does things](#it-does-things-the-twelfth-ask)). | Built, not yet run on a real PC. |
| **Lens Voice** | Its voice and its ears, "hide Buddy" from anywhere, and the face of the conversation panel (15). | Built. Not yet run on a real PC. |
| **Lens Chat** | A body for an agent (16). The Buddy's brain already uses Lens Chat's picker and keys. | Planned. |
| **The chat in Lens Browser** | Nothing of the Buddy's shows there. The two share one way onto a Claude plan (`claude_via: "plan"`) and one setup for it, so a person who has set Claude up in either has it in both. | Built. |
| **The Guide** | It answers how to do something in Lens, with Show me and Do it for me ([more](#it-knows-lens-and-your-pc)). | Built. |
| **The desktop** | Desk Buddy (17), with the calm-down (21) and its menu (23): [the small one on the desktop](#the-small-one-on-the-desktop). One body at a time (18) is open. | Built, off until switched on. Not yet run on a real PC. |
| **Setup** | It looks over the last page and waves, once (24). | Built. |
| **Focus, Lens Mobile** | A mug through a Focus session (25), and in the phone's chat with Lens (26). | Built, but for the nap in a Focus session. |

**How a talk runs inside Lens today.** The person types. The studio sends one request through Lens Magic's `ai_ask`, routed to the brain they picked (`src/buddy/talk/brains.ts`), with hand-off refused. A plain command runs before any of that, and the brains that can use tools have them while Do things on this PC is on. For the Claude plan brain, Lens Core starts the person's own Claude Code for that one answer and ends it on Stop. The answer streams into the bubble. If "Say answers aloud" is on, Lens Voice says it and reports each word, and the Buddy moves on each one. Stop cancels the request in Lens Core or stops the voice. Nothing about the talk is stored, but for a line the person asks it to remember.

**What listening needed** (built on 2026-12-23, [Hold a key and talk](#hold-a-key-and-talk-2026-12-23)). Lens Voice turned what it heard into commands and had no way to give one sentence to a window as plain words. The addition is small and belongs in Lens Core, where it can be built and tested on a PC: a command (say `voice_dictate`) that opens the microphone for one utterance on behalf of a window, sends that window the words as they are heard and the final sentence, and runs no command. It goes through the same switch, the same chip and the same pauses (calls, games, the lock screen) as the rest of Lens Voice, and it shares Lens Voice's microphone instead of opening a second one. The studio's side is already written against that shape: `TalkPorts.listen` in `src/buddy/talk/ports.ts`, filled in by `lensPorts.ts`.

**Where the settings go.** One note, kept twice. The windows' own storage has it for speed, and Lens Core keeps the same note in `%APPDATA%\LensUI\buddy.json` (`src-tauri/src/buddy/keep.rs`, `src/buddy/keepNote.ts`), so it survives when that storage is cleared. Lens Core treats it as text and never reads it. The desktop switch and the place the small one stands are beside it.

**Rules the integration keeps.**

- Off until the person opens it. It never speaks first and never covers work.
- One way to act. The Buddy uses Lens Magic's tools and rules and adds none of its own, and the approval card decides.
- The microphone and the camera only when the person turns them on, each with its chip, neither remembered (§7.4).
- One reading of what Lens is doing, shared with the pet.
- Nothing about a talk or the person is kept, but for the lines they ask it to remember ("remember that I like tea"). Those stay on this PC, are on show with a key to forget each, go to an AI brain with the question, and never travel with a Buddy that is shared.
- No change to Windows, so nothing to undo in `win_uninstall` (AGENTS §3). Desk Buddy is a window of Lens's own and starts with Lens only if it was left out.

**Before it ships** (the flag defaults to on):

1. Run it on a real PC: the window from Settings, a real Lens Magic run mirrored, a talk with each brain (the Claude plan brain from a PC with no Claude Code, through both steps, to an answer), the voice, a real graphics card.
2. Hold a key and talk to it with a real microphone, with each recogniser.
3. Leave Desk Buddy out for a working day: games, full screen, two displays, a locked screen, screen sharing.
4. Settle the licence, the artist and the name ([Decisions](#decisions)).
5. Docs: write `docs/BUDDY.md`, take "hidden until it ships" off Lens Buddy's two lines in `LENS_FOR_AGENTS.md` (it is listed there now the way Pets is, so no agent offers it), move the page and the window from `internal` to a feature in `guide/features.json`, and rebuild the Guide index and the feature map.
6. Run the `lens-voice` agent on the words, and a screen reader over the studio and the page.

## The name

The ask leaves the name to this thread: "Lens Buddy, which you can name, by the way".

- **The feature stays Lens Buddy.** Family members keep the prefix (IDENTITY §2), and it says what it is in two words. The voice guide's banned phrase is about describing the AI ("your AI buddy"); "Lens Buddy" names a figure, and the plan and the product never call it an AI.
- **One Buddy, named by the person.** There were two named figures at first. Since the seventh ask there is one Buddy, called "Buddy" until the person names it, and the name is theirs: it answers to it in the talk box, on the phone and in a shared file. The broad and the slender body are a choice in the Shape panel.
- **The one that thinks is still Lens.** The name is what the figure answers to. The brain behind an answer is named in the picker (Lens, Claude and so on), and the persona says which one it is talking through.

IDENTITY §2 says Lens's AI has no persona name. Lens gives the figure none: "Buddy" is a placeholder, and any name is the person's own.

Two names nearby are new on Lens's `main` (2026-12-09). **Lens Studio** is now the editor for Lens's whole look, so the Buddy's window is "the Lens Buddy studio" or "its studio" in copy and never "Lens Studio". The word is kept because it is the ask's own ("a pop-out studio"). And Lens Chat has a look called **Buddy list**, a 2003 messenger window, which has nothing to do with this.

### Built for 0.7.2 (the fifth ask)

Asked on 2026-12-10: more in the editor, turning the figure by hand, better-looking things with a picture each, a sleeker editor with icons, shape and size, export and share, an optional part of Lens setup, the figure in the camera gestures setup, a part of Lens Studio, the phone, the site, and voices from Voicebox.

- **Turn it by hand.** Drag the stage and the figure turns, and a little up and down. At first it turned about sixty degrees each way, because the body was a flat soft shape; since the ninth ask it turns all the way round (below). The wheel moves the view in and out, and three keys under the stage pick the bust, the half figure and the whole figure.
- **Shape.** A seventh look for the body: nine nudges (height, head, shoulders, chest, waist, hips, arms, legs, hands and feet) and six ready shapes. `render/shape.ts`. The things it wears follow the shape.
- **A picture for each thing.** Every hat, pair of glasses, scarf, bag and thing in the hand has its own small picture in the Wear panel, drawn by the same renderer, and a colour of its own for the neck, the back and the hand.
- **The editor.** Seven panels on an icon rail: Look, Shape, Wear, Moves, Talk, Share, More.
- **Keep and share.** Keep up to twelve Buddies. Save one as a `.lensbuddy` file, or copy it as one line of text that starts `lensbuddy:`. Both carry the name and the look and nothing else. Save a picture. Roll a new one, with an undo. `share.ts`.
- **Lens setup.** A Lens Buddy choice in the first run's list. Choosing it opens the studio once setup is done. `setup/catalogue.ts`, `setup/queue.ts`.
- **The camera gestures setup.** The Buddy stands in the corner of the camera view and copies you: arms from your shoulders, elbows and wrists, the tilt of your head, where you look. It cheers when a step ticks. `mirror.ts`, `SetupBuddy.tsx`.
- **Lens Studio.** A Lens Buddy part with the look, the shape and what it wears, and a key that opens its own studio. `studio/editor/BuddyPane.tsx`.
- **Voicebox.** If Voicebox ([jamiepine/voicebox](https://github.com/jamiepine/voicebox), MIT) is running on this PC, its voices are in the Talk panel. Lens talks to it on this PC only (`127.0.0.1:17493`) and takes no code from it. If it is not running, the Buddy speaks with Lens Voice as before. `talk/voicebox.ts`.
- **The phone.** In Lens Mobile's Chat tab the Buddy's bust sits with the chat (laid out again in the sixth ask, below), thinks while an answer is on its way, and the box says "Message" and its name. Lens hands the phone the same one line a shared Buddy uses (`buddy_share` in `buddy.rs`, `phoneLink.ts`). The phone forgets it when Lens restarts until the Buddy is opened again.
- **One figure everywhere.** `tools/buddy/build.mjs` builds the figure as one plain script (`src/buddy/embed.ts`, about 112 KB) for the phone page and the site. `--check` fails if the built copies are stale.
- **The site.** A Lens Buddy page (`buddy.html`, "Buddy" in the top links) with the Buddy running live: pick a body, hair, a look, a shape, things to wear, a move, or roll one. Note: the site is not behind the release gate, so this page is public as soon as the site is published. Leave `buddy.html` and its link out of the site build until the Buddy ships if that is too soon.
- **Not built.** A hand-off from the Buddy to Lens Magic that acts on the PC (it still says where the orb is), tools an AI can call to dress or move the Buddy, a spoken talk inside Lens, new styles of movement, and its own repository (waiting on Campton's yes).
- Tests: `src/__tests__/buddyWave3.test.ts`, and two more in `buddy.rs`. The Rust for the phone was written without a compiler and is checked on the PC.

### The phone and the playground (the sixth ask)

Asked on 2026-12-10: work on the Buddy without a copy of Lens, and on the phone make the Buddy's bust the whole bottom half of the screen with the talk above it, with a full pass over how it works.

- **The playground.** `bun run buddy:play` (`tools/buddy/play.mjs`) serves `http://127.0.0.1:5180/play` on this machine: the Lens Mobile phone page on a stand-in PC (`tools/buddy/play/fakepc.js`, which speaks the real sealed protocol), the Lens Buddy studio on mocked Lens Core, and a few switches: which Buddy the PC hands the phone (the studio's, as it comes, none, or a pasted `lensbuddy:` line), what the PC lets the phone do, how fast Lens answers, the phone's size and tab, and questions to ask (one steps through its work, one waits for an OK in Agents, one is long, one fails). Edits to `src/buddy`, the phone page, the studio and the playground rebuild and reload by themselves, and the phone keeps Lens's own Content-Security-Policy. `-- --lan` also serves it on this PC's Wi-Fi address, to open the phone page on a real phone. Nothing in it is shipped, and nothing in it reaches Lens, a PC or the internet.
- **The phone, with a Buddy.** The Chat tab is the Buddy's. Its bust fills the bottom half on a matte stage, and follows a finger, turns when dragged, and answers a tap on its head. What it says sits right above it as speech, and the newest line has a tail down to it. The first thing it says is its hello. Its name and what it is doing sit in the stage's corner; while it waits for an OK that line is a key to Agents. The box to talk to it sits on the stage. While you type, the stage steps back to a third and the tabs go, so the talk and the keyboard fit, and Send keeps the keyboard up. Sideways, the Buddy is on the left and the talk on the right. Without a Buddy, the Chat tab is as it was.

### Lens Buddy on its own (the seventh ask)

Asked on 2026-12-10: "have this as an isolated tauri for now we can quick edit then add as feature later".

- **The app.** `apps/buddy` is a small Tauri app of its own, "Lens Buddy" (`app.lens.buddy.studio`, with its own data folder), one window with the studio and a third view beside Studio and Settings page, **Phone**, that shows the playground's switches and Lens Mobile's Chat on the stand-in PC. `bun run buddy:app` runs it with every edit rebuilt and reloaded (it starts the playground's server with `--app` on port 5181); `bun run buddy:app:build` makes the exe. Its Rust is a window and nothing else (`apps/buddy/src-tauri`).
- **One copy of the Buddy.** The app is built from `src/buddy`, the parity preview (`tools/parity/buddy/entry.tsx` with `__BUDDY_APP__`) and the phone page, the same files Lens uses, so folding it back into Lens means turning `LENS_BUDDY` on and deleting `apps/buddy`. Nothing about what Lens ships changes.
- **Real and sample.** The figure and its studio are all real, and so is the voice: Voicebox at 127.0.0.1 when it runs, and otherwise Windows' own voice, as Lens Voice is inside Lens (`tools/parity/buddy/appPorts.ts`). The brain is samples, and the Talk panel says so under its name; the Claude plan brain shows its setup and says the app can't start it. No microphone. `apps/buddy/README.md` has the list.

### Startup and the four states (the eighth ask)

Asked on 2026-12-10: the Buddy had "extreme lag and an intense startup freeze", and a reference video showed four states to add, with a mouth.

- **The freeze.** On Windows the body shader took 84 s to compile on Campton's GPU (the D3D compiler unrolled every sample of the figure), the window froze meanwhile, and WebView2 killed the page at about 90 s. Its loops now count to a uniform the compiler can't see (`uOne`), the slopes are walked in one loop, and the figure and the hands in front are two programs from one source (`bodyFragment`): about 3 s each, compiled in the background (`KHR_parallel_shader_compile`), with the window answering throughout. The studio's small pictures wait for the first figure frame and come one per idle moment. Measured in the Lens Buddy app: first figure 4.9 s after the page starts (cold), 2 to 3.5 s warm; 60 fps on every panel and while turning it.
- **The states** (`src/buddy/states.ts`, the engine's `state`). Loading: the eyes close to lines, the face fades, and light drifts inside the head. Idle: blinks, glances, a wink now and then. Searching: the head looks around, tilting and rolling, the eyes leading. Enter: small, low and out of focus, it grows into place, a touch past it, and settles. Enter plays when the Buddy first appears; Searching while the talk is thinking; Loading while a brain other than Lens's own is starting, until its first word. With motion reduced each still shows, held still.
- **The mouth.** A small thin smile under the eyes, in their light. It rides with the face, fades with it, curves more on a smile and opens with each word. A style switch, Mouth, in the Look panel: on for every Buddy, and for looks kept before it existed, which otherwise read back unchanged.
- **The tester.** The Lens Buddy app has a States key in its top bar (a row under the studio until the ninth ask); pressed, a strip on the stage can hold any state (Enter plays again each time), Play them all in the video's order, and a Caption under the figure with a loop or an arrow and the state's name.

### All the way round, one Buddy, a tidier app (the ninth ask)

Asked on 2026-12-10: "Allow full rotation of the buddy. You need to render an entire 3D model of him because when turning to the side, it makes him disappear. Clean up the UI." A design and function pass, the mouth optional, and then: "instead of Ray and Iris, just have hairstyles, and then allow the person to name their own thing". (The plan for the Buddy in Lens setup, across Lens and with a voice is written in the owner thread, not here.)

- **A round body.** Turned more than about three degrees from the front, the body is drawn as a solid: capsules for the arms and legs, rounded ellipsoids for the chest, waist and hips, melted together, ray-marched in its own shader (`roundFragment()` in `render/shaders.ts`). Its depths are `DEPTH` and `jointDepths()` in `render/body.ts`: an elbow, wrist or knee that the flat pose foreshortens comes forward by what it lost, so a held mug is in front of the chest. It uses the same `paint()` as the flat figure, so every look and material is the same from any side. Things worn on the back and at the neck sit on curved sheets round the body, the thing in the hand on a flat one at the hand; the body and the three are drawn far to near. Straight on, the flat figure is drawn as before, so the front view and the thumbnails do not change.
- **Turning.** Drag sideways for all the way round, as many times as you like; up and down stays a small tilt. A key under the stage turns it slowly round (once in twelve seconds) until pressed again, and Face front takes the shortest way back. The face shows only from the front: the head's back is hair or the head itself, and hair behind is drawn over the body when it faces away.
- **Cost.** The round shader is compiled after everything else, only where the Buddy can be turned (not for thumbnails or the phone), and if it fails the flat figure is used. About 4 s on this PC, cold; it does not hold up the first figure. Turned, it draws at 60 fps like the front (16.7 ms median, under 21 ms worst in every shot).
- **Not right yet from behind** (fixed in the tenth ask). A thing in the hand faded as it went exactly edge-on. A monocle's cord could show behind the head in the bust. The round shoulders were a little squarer than the flat ones, so there was a small change at the moment it switched.
- **One Buddy you name.** No more two named figures. A name field at the top of the studio, on the Lens Buddy page and in Lens Studio's Buddy part; "Buddy" until it is named. The broad and slender bodies are the Body choice at the top of the Shape panel; hair and lashes were already for any body. Internally the bodies keep the ids `ray` and `iris`, so old notes and shared files still read. The note is edition 3: a note of two Buddies keeps the one that was out, with its name (the two first names become "Buddy"), and the other, if it was changed, goes into the kept Buddies under its name.
- **The mouth is optional.** The Mouth switch sits under Lashes in the Look panel, per Buddy, kept and shared. Off, nothing of it is drawn and the eyes' halo is as it was before there was a mouth.
- **The app's bar.** One slim bar: Show (Studio, Settings page, Phone), a States key and the theme as one dropdown. Nothing scrolls sideways at the app's size or at 1100 by 700.
- **The function pass.** Every control in every panel clicked through at 1100 by 700 with no errors. Fixed: the Shape panel's part icons were read out as "Toggle Shoulders" but put that part back as drawn, and now say so; the torso slider is "Torso", so the panel has one "Body".

### Five steps, the site's studio, and the form again (the tenth ask)

Asked on 2026-12-10, with the Buddy held for 0.7.3: "buddy's form sometimes glitches, head disconnects, customization flow is weak, theme picker is weak design, the tabs are vague and redundant, clean up it's flow and u.i design again", "buddy's shoulder joints and pits are wonky", a page to fix the site's Buddy demo on this PC, and then "the site demo for buddy needs to match the u.i for lens buddy 1:1".

- **The head stays on.** The round body's neck pointed at the body's sway (`at.headX`), not at the head's own neck point, so a head that turned or leaned while the body was turned stood beside its neck with a dark wedge between. The neck now ends where the head is drawn, at every turn.
- **Shoulders and armpits.** The flat body melted every upper arm into the chest; raised, that made a web in the armpit. Now only a hanging arm melts in, and the round body melts each upper arm by how near the shoulder it is. Side-on, the inside edge of an arm no longer fades, so there is no ring round the shoulder. Close-ups of six poses from the front, side and back are in the handoff folder.
- **No jump off the front.** The flat and round bodies crossfade between about 3 and 8 degrees, so the switch is gone.
- **Rough edges.** A held thing is on a card that always faces you, so it never vanishes edge-on. Head and face wear is drawn before the body when it faces away, so a monocle's cord no longer shows from behind.
- **Five steps.** The seven tabs are five numbered steps in the order a Buddy is made: Body, Face (its hair too), Colour, Outfit, Voice. The names stay on one line. Each is a key, with Back and Next under the panel and Done at the end (it opens Share). Body keeps its part-by-part bars under More. Colour has Match my Lens colours. An old remembered panel opens the step it went into.
- **Off the steps.** Moves are a Try a move strip under the stage (five moves, More moves for the rest and the Lens states, and the reel). How close and the turn and zoom keys share one row. Share and the studio's own settings (how lively, follow the pointer, steering) open from the header beside Surprise me and Start over; Undo puts back what either replaced.
- **The tester's theme picker.** A key with the theme's swatch and name, opening a grid of swatch cards, Dark then Light, that arrow keys move through and a pick closes.
- **The site runs the studio.** `buddy.html` runs `BuddyStudio` itself, built for the site (`tools/buddy/site`, `js/buddystudio.js`, about 153 KB gzip, and its styles, about 11 KB gzip), not a page written to look like it. Its talk is sample lines that say so, spoken by the browser's voice or by Voicebox on the visitor's own computer; it has no microphone and sends nothing anywhere; the choices are kept in the visitor's browser. Its styles are scoped to the studio's box. The page draws the studio's frame at once with the Buddy in its stage (drawn by `lensbuddy.js`), and the studio takes its place with nothing moving. The site build builds the studio files itself, and a test fails if they are stale. While the studio is on screen the guide's orb steps aside. On a phone the studio's header keys are pictures only, in one row. `bun run buddy:site` serves the page from source on 127.0.0.1 and reloads it on any change, for fixing it without building or publishing the site.
- **The sweep.** `tools/parity/buddy/sweep.mjs` turns the Buddy through every move, Lens state and pointer look at six turns, counts the figure's pieces in every frame, and fails if it ever comes apart.

### The whole window, icons back, fewer things (the eleventh ask)

Asked on 2026-12-10: "I miss being able to look at the colors on the first screen to change him, and certain features are redundant or useless, and there's too many, so parts of the older UI were better, like the iconography and the more full screen aspect." The five steps above are replaced.

- **The stage is the window.** The Buddy stands on a stage edge to edge, in the middle of what the panel leaves. The name sits at the top left over it, How close and the turn and zoom keys are one small column on the left edge, and the talk box is in the middle at the bottom.
- **One panel, with its icons.** A docked panel on the right with a rail of icons over short names: Look (it opens first), Body, Face, Outfit, Moves, Voice. It folds to its rail. Look shows the ready looks five across, what it is made of and the colours together, without scrolling at the default size. Body shows its part-by-part bars again. Moves is the whole pad of moves and Lens states, with the reel at its top. An older remembered panel opens the one it went into.
- **Just the Buddy.** A header key, or a double click on the stage, hides everything but the Buddy; one quiet key or Escape brings the studio back.
- **One control per job.** Gone: the stepper and its Back, Next and Done; the Try a move strip (the Moves panel does it); Roll and Put the last one back in Share (Surprise me and Undo do them); the More key hiding Body's bars. Start over moved in with the kept Buddies, in the Share popover. The site's studio is the same component, so it changed with it.
- **It notices being made.** It glances at the panel when one opens, smiles at a new look, colour, hair or thing to wear, spins once for Surprise me, shakes its head at Start over and nods at its name. Keys lift under the pointer and give when pressed. Reduced motion keeps it all still: Surprise me just says hello.
- **On a phone** the panel is a sheet at the bottom with the icons across its top, and the view keys stand on the right.

### It does things (the twelfth ask)

Asked on 2026-12-23: round the Buddy out with the fast PC control (`docs/plans/fast-pc-control.md`), so it can be used while Lens is being developed.

What was in the way: every talk went out with tools off, so the Buddy could only point at Lens Magic. The brain it starts with, Lens, answered every sentence with the same help text. And a step that ran at once still showed as "Needs your OK".

- **A plain command runs at once, with no AI.** "open Notepad", "click Save", "type hello in Notepad", "scroll down", "dark mode", and several joined with "then". The order is: one of its own moves ("dance"), then a command Lens can read (`ai_pc_intent` and the commands Lens Magic already knew), then the brain. It works with every brain, the Claude plan too.
- **Longer asks go to the brain, with Lens's tools.** Claude on a key, ChatGPT, Gemini and a model on this PC can use them, and since 2026-12-24 Claude on a Claude plan can too.
- **What waits.** Sending, deleting, installing and the rest of the risk list always show the approval card, whoever asked. A step a model thought of asks by the same rules as in Lens Magic. Only the person's own sentence, read again in Lens Core, runs without a card.
- **The bubble says what is happening:** the step while it runs, "Needs your OK" only when it does, and an Undo key when something can go back.
- **The switch** is Do things on this PC, in the studio under Voice and in Settings › Lens Buddy › Talk. It is on to begin with. Off, the Buddy only talks.
- **Code.** `src/buddy/talk/act.ts` and `quick.ts`, `runner.ts`, `lensPorts.ts`; in Lens Core `pc/instant.rs`, `ToolHost::direct` in `ai/tools.rs` and `use_app` in `ai/mod.rs`.
- **Not done.** It has not run on a real PC.

### Hold a key and talk (2026-12-23)

- **Two ways to talk.** Hold the key Lens Voice uses (Right Ctrl to begin with) while the Buddy's window is in front, or hold the microphone key beside the talk box. Letting go sends. Tapping the microphone key listens until the next tap. Escape forgets it.
- **It is Lens Voice's microphone.** The same switch, mute, key, recogniser and Dock indicator. With Lens Voice off, the Buddy says where to turn it on. In front of any other window the key gives Lens a command, as before.
- **Words, not commands.** `voice_dictate` (`src-tauri/src/voice/dictate.rs`) opens the microphone for one sentence and gives the words to the Buddy's window alone. Lens Voice never reads them as a command and shows them nowhere else. What the Buddy then does with them follows the same rules as typing.
- **Only words the person sent are sent.** After 29 seconds, or when something else takes the microphone, what was heard goes back in the talk box. The microphone closes when the window is hidden. The studio and the Buddy on the desktop each hear only their own.
- **What the recogniser writes for silence is left out**: "[BLANK_AUDIO]", "(clicking)", and "Thank you." when nobody was heard speaking.
- **Not done.** It has not run on a real PC with a real microphone.

### Everything on the list, and more (the thirteenth ask, 2026-12-23)

Asked on 2026-12-23: "build everything you suggest and plenty more".

- **The same commands everywhere.** Lens search, Lens Command, Lens Voice, routines and the Buddy read a sentence with the same code in Lens Core, with no AI and with Lens Magic off too ([fast-pc-control.md](fast-pc-control.md#waves), wave 2, has what they can do).
- **Keep talking.** With Keep listening after it answers on, a spoken answer to something spoken opens the microphone once more. It sends when the person stops talking and closes after 7 seconds of nothing. It starts off.
- **Words about the talk.** "undo that", "say that again", "stop" and "that's all" need no AI. "Pip, open Notepad" is the same as "open Notepad".
- **Dressed by saying so.** "wear a red scarf", "take off the hat", "look like chrome", "call yourself Pip". "Change to Obsidian" is left to Lens, because that is a theme.
- **More than one, each with its own voice.** "keep yourself" or "save this look as Party Kit" keeps the one that is out: its name, its look and the voice it speaks in. "be Pip" brings that one out, and "who else can you be" names them. Undo takes any of it back. What goes to someone else is still only the name and the look (`share.ts`).
- **"Read this window to me."** Also "read Notepad to me" and "what does this say". Lens reads the words in the window, not its buttons and menus, and never a password. It is read out loud and nothing is sent anywhere: the talk keeps only "Read this window to you.", so the next question to a brain doesn't carry the text along.
- **Routines by name.** Do a few things, then say "remember that as morning". It is an ordinary Lens Magic routine, so it shows in Settings › Lens Magic and runs from Lens Command as well. Say its name to run it. "What are my routines" lists them. A routine's steps can now use other apps, and a step after "open Notepad" waits for Notepad's window. Every step still follows the usual rules when it runs.

#### It knows Lens, and your PC

- **"How do I hide the Dock?"** is answered from Lens's own Guide (`talk/guide.ts`, `talk/lensGuide.ts`): where the setting is, in one line. **Show me** opens the page and puts the Guide's ring round it, and the small Buddy on the desktop points at it. **Do it for me** is there only when Lens can read the question as a command, and runs it as if the person had said it. An AI brain gets the Guide's notes with the question, so it names real settings. Where a setting has words of its own, the answer gives them: "Say "night light on" and I'll do it."
- **Show me after it changed something.** "Hide the Dock" is done, and Show me beside the answer rings the setting it changed (`src/guide/settingPlaces.ts`), so the person learns where it lives. Everyday things (volume, brightness, mute) don't have it.
- **Asking about right now** (`talk/tell.ts`, `talk/lensTell.ts`): the time, what's playing, the battery, timers, notifications, disk space, what's using the memory and what's slowing the PC. Each only reads.
- **It remembers what it is told** (`talk/remember.ts`): "remember that I like tea", "call me Sam", "forget that", "what do you know about me", "forget everything". Up to 20 lines, on show under What it remembers, each with a key to take it out. It turns away passwords, card numbers and codes, and that sentence leaves the talk as well.

#### The small one on the desktop

- **On** from Stand on my desktop (Settings › Lens Buddy, or the studio's settings key), or by saying "come out" to the Buddy or "show Buddy" to Lens. **Off** from the same switch, Put away in its menu, "go away" or "hide Buddy". "Hide for an hour" comes back by itself.
- **A click** opens its talk box over its head, with the same talk, voice and keys as the studio. Closing the box gives the keyboard back to the app that had it. A right click, or the key beside the box, opens its menu: the studio, peeking, its size, recordings, an hour off, and Put away. Talk is not in it, because a click does that.
- **Drag it anywhere.** It stays there, on that display, across restarts, and comes back to it when the display does. Lens Core moves the window under the pointer itself: Windows' own way of moving a window that never takes the keyboard looks frozen until the button is let go. Between two displays with different scaling it changes size once and stays with the pointer (`held_at`). It starts at the bottom left, because notifications and "Needs your OK" have the bottom right.
- **It peeks out from an edge.** Dragged half off the side of the screen, off its foot or behind the Dock, it stays there: its head round the side, or both hands on the Dock's rim. Peek over the Dock in its menu does the same, and so do "peek over the Dock", "hide on the left" and "peek round the corner". It ducks now and then. For a hand near it, a talk, something to say and while Lens works it comes all the way out, and goes back by itself. "Come out", or another drag, has it stand in the open. Where another display begins it walks over instead. Its window never leaves the screen: it stands flush with the edge, and the page moves the figure so that the edge cuts it (`src-tauri/src/buddy/edge.rs`, `deskBuddy.css`).
- **Five sizes.** Small, usual, large, huge and giant: "bigger", "be huge", "go back to your usual size", the − and + in its menu, Ctrl and the wheel over it, or Stand on my desktop in the studio's settings. "Make Buddy bigger" does it from Lens search and Lens Voice. It grows from its feet, and on a small screen only as far as there is room for its talk box. "Be small" alone is still its build, as before. Its page fades it out, its window changes size, and it is back within a third of a second, because a window must not change size while its page moves (DESIGN §5.0).
- **In recordings, when you ask.** Screenshots, recordings and screen sharing leave it out until Show it in recordings is on: in its own menu, in the studio's settings key, or by saying "show Buddy in recordings". "Keep Buddy out of recordings" takes it back.
- **It points** at the control Lens is pressing in another app, and at what Show me opened. Lens's own clicks go through it.
- **Its life.** It nods to music and wears its headphones, looks up at a notification, jumps when a Lens Timer ends and says which, sleeps after five minutes with nobody there and waves when they are back, and holds on when it is picked up. How lively sets how much of that shows. Do Not Disturb, a meeting and Battery saver keep it still.
- **Out of the way.** Clicks pass through everywhere but the figure and its box. It hides over full screen apps, games, presentations and the locked screen, and never takes the keyboard except while its box is open. It is drawn at up to 30 frames a second when Passive, and 15 when it is keeping still.
- **Code.** `src/surfaces/DeskBuddySurface.tsx`, `src/buddy/deskLife.ts`, `src/buddy/pointing.ts`, `src/buddy/useDesk.ts`; `src-tauri/src/buddy/desk.rs`, on the pets' window code.

#### Made yours

Round three, the evening of the same day. All of it is in the window itself, so it needs no new Lens Core.

- **92 things to wear, and 26 outfits.** Hats, glasses, things for the back, the neck and the hand, each a small model (`render/hats.ts`, `faceWear.ts`, `bodyWear.ts`). An outfit fills several places at once, and the ones for the time of year come first (`outfits.ts`). The Outfit panel shows one place at a time, with what is on kept at its foot and a colour for each thing. "dress up", "wear the winter outfit", "make your hat red".
- **Colours of its own.** Up to six, changed on the Color Wheel, taken from a picture or the wallpaper (a Backdrop Lab scene too), or mixed by chance (`own.ts`). "turn blue and pink", "match my wallpaper".
- **Hair in eleven colours**, the look's own among them, with lighter streaks through it. "dye your hair red".
- **A personality.** Calm, Curious, Sleepy or Playful (`temper.ts`): how far its eyes roam, how quickly it moves, which small things it does by itself, and the manner an AI answers in. The facts and the rules stay the same for all four. It is the person's, like the voice, and never goes out with a Buddy they share.
- **Each kept Buddy has its own AI**, and says who answers when that changes. It never changes brains without saying so.
- **Seven new moves.** Yawn, laugh, clap, salute, peek, doze off and Head pat.
- **It follows Lens further.** A book while the Guide is open, a mug in a Focus session, headphones with music, a nightcap asleep, and a party hat for a while once something long is done. Each place on it follows Lens until the person puts something there (`around.ts`, `wear.ts` `wearNow`). One thing shrinks away before the next grows in (`changing.ts`). Notes from before this (edition 3 and older) had the head and the hand empty because nothing was picked, so those two follow Lens from now on (edition 4 in `store.ts`).
- **Keep a talk.** Copy and Save as text under This talk, or "copy this talk" and "copy your answer". Only when asked, and only the words: nothing is kept by itself.
- **A clip to post** (`clip.ts`, `mp4.ts`, `studio/ClipMaker.tsx`). Share › Make a clip, or "make a clip of you dancing": eight acts, on its colours, dark, light or the wallpaper out of focus, square, tall or wide, with up to 60 letters over it. It plays beside the choices, and what plays is what is saved. An H.264 MP4 with no sound, made in the window with WebCodecs; the end melts into the beginning, so it loops without a jump. Nothing leaves the PC.
- **Stroke its head** (`petting.ts`). A pointer that goes back and forth over the head is a hand on it: it closes its eyes, smiles and leans into the hand. For a long while, a playful one laughs, a curious one opens an eye, a sleepy one falls asleep. Head pat does the same from a key.
- **Hands in front of the body** have a clean edge and a soft shadow. The outline of an arm was taken for the figure's own, so the stage showed through it as a dotted line (`render/shaders.ts`).

**Not done.** None of round three has been looked at on a real graphics card or timed on one. The clip needs an H.264 encoder in WebView2, which Windows has; where there is none, the panel says so. The page Lens Mobile shows and the small figure on the site came along in round five.

#### For every PC, and everyone

Round four, the night of the same day. Interface only again.

- **Hair, capes, scarves, tails and balloons come after it** (`render/loose.ts`). When it turns, jumps, dances or is carried across the desktop, the loose end of a thing follows late and settles once. Hair hangs straight down when the head tips over. Nothing swings with reduced motion on.
- **A tour, and lessons, in the talk** (`talk/walk.ts`, `talk/lensWalk.ts`). "show me around", "teach me voice control", "what can you teach me". The steps, the ring and the record of what is done are the Guide's own, so a lesson begun here goes on in the Guide. One step at a time: Skip, Back and Next are in the bubble and beside the ring, "next", "back" and "skip" work in words, and a step ticks itself off when Lens says it is done. Ask something else in between and "go on" picks the lesson up.
- **A contrast theme of Windows** (`looks.ts` `contrastPaint`, `useLensLook.ts`). It is drawn in that theme's own colours: a wide line in the colour of words round the page's colour, eyes and hair in that colour, and what it wears in the colour of picked things. **Match your contrast theme**, in the Look panel only while one is on, turns that off. The line is now as wide on a finger as on the chest, which Blueprint and Neon gained too.
- **Drawn by the processor where no graphics card will** (`render/paper.ts`, `drawn.ts`, `drawer.ts`). The same figure from the same joints, meshes and paint, at every turn and in everything it wears: on the stage, on the desktop, in the small pictures and in clips. It takes at most about a fifth of the processor, so how finely it draws and how often follow how long a picture takes (6 to 24 a second). For the first moments the studio says why it moves less smoothly. `render/arrange.ts` says where everything goes for both ways of drawing, so a new thing to wear is made once.
- **With a screen reader** (`studio/TalkNews.tsx`, `model.ts` `newsOf`). One line, always there and never seen, tells it about the talk: that Buddy is thinking, each step, then the whole answer with the keys under it. It is not told half an answer, one that Buddy's own voice is saying, or anything while the microphone is open, which would hear it. The panels are tabs, and the page is written in the order it is read.
- **Without a mouse.** `/` jumps to the talk box. Shift+Tab from the box reaches the keys of the answer, and pressing Next keeps the keyboard on Next. When a bubble goes, the keyboard goes to the talk box.

**Not done.** Nobody has listened to it with NVDA or Narrator on a real PC, or seen it in a real contrast theme. The phone's figure still needs WebGL 2 (`embed.ts`).

#### Drawn by hand, and things to play

Round five, the night into 2026-12-24. Lens Core changed with it, so it goes out as a program push.

- **Cartoon, Pencil and Pixel** (`render/byHand.ts`), with five ready looks: Comic, Candy, Sketch, Crayon and Retro. Pencil turns to chalk on a dark desktop. Both ways of drawing have them, and each of its own colours can go to the body, the hair or the clothes. "look like a pencil drawing".
- **Dressed for the weather** (`outside.ts`, `useOutside.ts`). An umbrella in the rain, a scarf and a beanie in the cold, shades and a straw hat in the heat. It goes by the place and the source of the Weather widget on the Dashboard. The switch in the Outfit panel is off until it is turned on, there or with "dress for the weather", because it looks things up by itself then (`WidgetsLane.tsx`). Asked "do I need an umbrella", it looks once and answers with no AI.
- **Birthdays** (`days.ts`, `useWish.ts`). "My birthday is 5 March" is remembered without the year. On the day, and at New Year, it puts a party hat on and says so once. "How long until Christmas" is counted, not guessed.
- **Small games** (`talk/games.ts`, `render/props.ts`), with no AI: a coin and dice that go up, round and back into its hand before it says the answer, rock, paper, scissors, guess the number both ways, Simon says, a pick between things, counting and a few jokes. Anything else that is said ends the game.
- **A picture, and everyone in it** (`group.ts`, `clip.ts`). The clip panel makes a picture too, twice as large each way, taken at the best moment of the move with every eye open. Up to thirteen kept Buddies stand in rows with every face in view, still or moving. "take a group picture", "take a selfie", "make a clip of everyone dancing".
- **How fast it is drawn on this PC** (`render/card.ts`, `drawing.ts`). The graphics card times its own pictures. A slow one draws less finely instead of stuttering, a program standing in for a card gives way to the processor's drawing, and fewer pictures are made while Buddy only breathes or its window is behind another. The studio's settings say what draws it and how fast, and one line goes in the log on this PC.
- **The face of a spoken talk** (`SpokenTalk.tsx`). In the panel Lens Voice opens for a question, it listens, thinks and moves with each word. A key in the corner of the panel, or the switch in Settings › Lens Buddy, puts the panel back to words alone. That panel had never been shown to anyone: what was wrong with it, and with seven spoken commands, is fixed for everybody and is in [VOICE.md](../VOICE.md#conversation-mode).
- **A hello at the end of setup** (`SetupBuddy.tsx`). It looks over the first card of the last page and waves once.
- **The phone and the site** have today's figure. On the phone it follows the page's own dark or light look and "Less motion". The site's page opens the studio in a browser without WebGL 2 too.

**Not done.** None of it has run on a real PC or a real graphics card. What the drawing costs in battery is not measured (39).

#### A voice of its own, and eyes

Round six, begun on 2026-12-24. It starts with what the first runs on a Windows desktop showed (`tests/e2e/buddy.mjs`, [TESTING.md](../TESTING.md)).

- **What those runs found.** The "Needs your OK" card waited out of sight until something else opened it. The Buddy on the desktop could not be clicked while a step waited. "Read Notepad to me" read the status bar too. The studio opened under the Dock. The card for shutting down, restarting or locking the PC had no Allow key, so none of them could be done. All five are fixed.
- **Claude on your plan stays open through a talk, and can do things** (7, `docs/plans/claude-plan-chat.md`). One Claude Code for the length of a talk, ready before the first question is typed. It has Lens Magic's tools and nothing of its own, and each step stops where it would for any other AI.
- **A voice of its own** (the rest of 5, [spoken-answers.md](spoken-answers.md)). Lens speaks by itself, so an answer is heard sooner and the mouth opens as far as the voice is loud. Each kept Buddy has its speed and its pitch, and the voices Windows has stand beside Voicebox's. "talk slower", "use a deeper voice".
- **Its senses end by themselves** (`src-tauri/src/buddy/sense.rs`, `src/buddy/sense.ts`). The studio's microphone, which only measures how loud the room is, could stay open behind a closed studio. Lens Core now has to say yes to it first, and ends it when nobody can see the studio, a call begins, a game comes up, the PC is locked or Battery saver comes on. The row says why. The camera keeps the same rules.
- **It looks at you, and copies you** (35, and further; [buddy-copies-you.md](buddy-copies-you.md)). Copy me, at the top of Moves, opens the camera, which stays off until then and is off again when the studio closes or the key is pressed. A chip says that it is on the whole time. Two models on this PC find the face and the arms; no picture is kept, shown or sent. The Buddy's head, eyes, brows, mouth, arms and lean copy the person's as a mirror does. "copy me", "stop copying me", "can you see me?". **Teach it a move:** four seconds of copying are kept as a move of its own, as the angles of its joints and nothing else, with a name, a key in Moves and its words ("do the floss").
- **A sign with your words** ([buddy-sign.md](buddy-sign.md)). A card in both its hands with up to 60 letters on it, the time, or what is left on the next Lens Timer: "hold a sign that says back in five", "hold up a ten minute timer", "make the sign say thanks", "put the sign down". "Going to lunch" or "I'll be back in ten minutes" puts one up that says so, and it comes down by itself when the person is back after two minutes or more. In clips, pictures and stickers the words go on the picture or On a sign. The words never go along with a Buddy that is shared.
- **Stickers and moving emoji** ([buddy-stickers.md](buddy-stickers.md)). The clip panel's third kind: a move with nothing behind it, cut out with a white or a black edge and words on it if you like, in the file and the size a chat, Discord's stickers or an emoji take. **Copy** puts it on the clipboard, and pasted in a chat it moves. "make a sticker that says thanks", "make an emoji of you waving", "make a gif of you dancing". Clips and pictures have Copy too, and a picture can have nothing behind it.
- **Legs, hands and real moves** ([buddy-legs-and-hands.md](buddy-legs-and-hands.md)). Its feet leave the floor and its hands close, so it has 24 more moves: Backflip, Moonwalk, Robot, Air guitar, Floss, Squats, Thumbs up, Heart, Facepalm and others. "do a backflip then bow", "do ten jumping jacks", "dance for a minute", "stand still". The Moves panel shows them as pictures of the person's own Buddy, one part of it at a time. Clips and stickers have 42 of them, and an outfit makes an entrance: the Astronaut moonwalks.
- **A body pass** ([buddy-body-pass.md](buddy-body-pass.md)). The light round it is a hair's breadth at every size, arms have a shoulder and an elbow that bend every way, all 39 moves with arms or legs were redone, and a turned Buddy on the desktop has the same body as in the studio.
- **Wrists, a spine, and one move into the next** (same plan). Hands trail their arms and are held the way each move needs: a clap is palm to palm, a heart is made with two hands. Hips lead a dance, a stretch bends to both sides, and it changes feet as it stands there. In a row its arms go straight from one move to the next.
- **Breathe with me, stretch with me** ([buddy-breathe-and-stretch.md](buddy-breathe-and-stretch.md)). It crosses its legs, floats up and breathes at a pace to follow, goes through eleven stretches, or looks away from the screen with the person: "breathe with me for five minutes", "box breathing", "stretch my neck", "rest my eyes with me". The bubble has the one thing to do now and a bar that goes along with it, its voice says each part as it begins, and "slower", "next", "pause" or a question in between are fine. A reminder to stretch has a key that starts it. Someone who says that they want to die is told who can help, before anything else.
- **Sit down, and a high five** ([buddy-comes-here.md](buddy-comes-here.md)). "sit down" and it sits on the floor with its legs crossed, and still waves, talks, holds up its sign and falls asleep there. Its bubble comes down to its head, its cape lies on the floor, and a move that needs its legs gets it up. "high five", "fist bump" and "down low" hold up a hand that waits: a click on it, the key in its bubble or the same words again and they meet. A lesson ends with one.
- **Come here, follow me, sit on the Dock** (same plan). "come here" and it walks or runs over to the pointer, each foot standing still on the screen while it stands, and leaps the last bit. "go to the top left", "go to my other screen", "go for a walk", "go left, then come back and bow". "follow me" and it comes along whenever the pointer comes to rest, until "stay here". "sit on the Dock" and it sits on its edge with its legs over the front, which clicks go through, and goes down and up with a Dock that hides. It never goes anywhere by itself. Four pictures under On the desktop in Moves do the same, and so do "bring Buddy here" and "put Buddy on the Dock" in Lens search and Lens Voice.
- **It shows things in any app** ([buddy-shows-you.md](buddy-shows-you.md)). "What's this button?" names what the pointer is on, says what the app says about it and which keys do the same. "Where's Save?" puts a ring round it, or round the menu it is in and then round it, and the Buddy walks there and points without covering it. Neither needs an AI, and Lens search, Lens Command and Lens Voice read them too. "How do I add a page break in Word?" takes the person there one step at a time with an AI brain, with **Next**, **Do it for me** and **Stop** in the bubble. The keys "Press it for me", "Tell me more" and "The next one" go with an answer.
- **It learns by watching you** ([buddy-watches-you.md](buddy-watches-you.md)). "Tell me as I point": whatever the pointer rests on, it says what that is, until you say stop. "Watch me", you do something once, "done": it has the steps in words, tries them when asked, and keeps them as a routine. "Do the weekly report" does it again, from the Buddy, Lens search or Lens Voice. It wears its glasses and holds a pencil meanwhile, and a bar says that Lens is watching. No AI and no recording of the screen, passwords are left out, and only the person's own sentence starts it. "Show me the weekly report", one ring at a time, is next.
- **A click is one on it only where it is drawn.** Its head, its body, each arm and leg and what it holds take clicks, and they go along with every move (`deskSpots` in `src/buddy/deskSize.ts`). What is behind it beside its legs or under its arm can be pressed. Before, the whole box round it took the clicks, and at the largest size that is 375 by 510 pixels.
- **In a backup** (`src-tauri/src/buddy/keep.rs`). Settings › Back up & restore takes it along: its name, its look, every kept Buddy, its voice, its size and whether it is out. Two things stay behind: where it stands, which belongs to those screens, and what it was told about the person, because a line it was told to forget would live on in the file. A Buddy that is open changes at once when a backup is put back.
- **A reminder shows at once.** A line of its own, for a timer that rang or a reminder, comes over an older answer. Before, it waited behind it and was often gone by then.
- **Called by name** (`src-tauri/src/buddy/called.rs`). "Buddy, tell me a joke" in Lens search, or "hey Buddy, what time is it" to Lens Voice, goes to the Buddy on the desktop, and its own name works as well. So do "ask Buddy to dance" and "make Buddy laugh". It answers in its own talk, with its own voice, brain and cards, and aloud what was asked aloud. While only the studio is open the studio answers, and with neither showing it comes out on the desktop for it. Lens Core only finds the name: it keeps what follows in memory, for 20 seconds at most, until the Buddy's window takes it. Only a sentence the person typed or said gets there, never one from an AI. Coming out, going away and its size stay commands of Lens's own, because those have to work while it is away. Over a full-screen app it stays out of sight and Lens says so.
- **"Stop" is to what is coming, first.** Typed or said to Buddy while a notice counts down ("Closing Notepad in a minute"), it calls that off, even when Buddy may not do things on the PC. With nothing coming it ends what Buddy is doing, as before.
- **What did I miss, and what is my day like.** Answered from this PC with no AI: notifications, what is on in the calendar, the weather where the person lets it look, timers.
- **It follows Lens a little further.** The lantern in Night Mode, and a nap while a Focus session runs.

**Not done, for the whole ask.** Nothing has been tried with a real microphone. Sentences are read in English only.

## Waves

**Release gate.** Lens Buddy is not ready, so it is not shown (CLAUDE.md rule 5). `LENS_BUDDY=1` at build or dev-server time sets `__LENS_BUDDY__` (`src/features.ts`, `BUDDY_ON`) and is read by Rust too (`buddy::available`). Without it: `src/main.tsx` leaves the `buddy` surface out and `src/settings/pages/index.ts` leaves its page out, so neither chunk is in the bundle; the Lens Buddy page is not in Settings, its search or the Guide; the feature map Lens Magic reads does not mention it (`guide/features.json` lists the window and the page under `internal`, with the reason); and Lens Core refuses to build the window whatever asks for it (`buddy::shut`, checked in `ensure_window`). Tests hold each of those. Checked by building both ways: a plain `vite build` has no chunk of the Buddy's and none of its drawing code or styles (what is left is the page's row in the Settings registry and the broski credit in the Guide's index, both filtered out when Lens runs, as Pets' are), and a build with the flag adds three chunks: the Buddy and its drawing (129 KB of script), the studio window (36 KB) and the Settings page (8 KB), with 15 KB of styles. To try it on a PC: set `LENS_BUDDY=1` before building or before `Launch-Lens-UI.bat`, as for Pets (`docs/plans/pets.md` §7.3), rebuild, then open Settings › Lens Buddy and press Open the studio. To ship: the list under [Before it ships](#where-the-buddy-lives-in-lens), then default the flag to on in `src/features.ts` and `src-tauri/src/buddy.rs`.

- [ ] **Wave 1: the Buddy and its studio.** Built, handed over as a patch, not merged. Frontend only: the bust, three looks, the moves, the mirror of Lens Magic, the studio.
- [ ] **Wave 2: a whole Buddy that talks.** Built, handed over as one patch with wave 1, not merged.
  - `src/buddy/`: `types`, `style`, `looks`, `wear`, `store`, `useBuddySettings`, `moves`, `engine`, `reel`, `voice`, `lensLink`, `useLensLook`, `BuddyView`; `render/` (`head`, `hair`, `body`, `wearMeshes`, `mesh`, `layout`, `mat4`, `shaders`, `renderer`); `talk/` (`machine`, `runner`, `useTalk`, `ports`, `lensPorts`, `brains`, `persona`, `plan`, `planPort`); `studio/` (`BuddyStudio`, `LookTab`, `WearTab`, `MovesTab`, `TalkTab`, `PlanSteps`, `MoreTab`, `Choices`, `Swatch`, `LookPad`, `thumbs`, `model`).
  - `src/surfaces/BuddySurface.tsx`, `src/settings/pages/BuddyPage.tsx`, and one entry each in `src/settings/registry.ts`, `SettingsNav.tsx` and `src/guide/hidden.ts`.
  - Rust: `src-tauri/src/buddy.rs`, the window in `tauri.conf.json`, its capability, and its place in `LAZY_LABELS`, `FIRST_USE_ONLY` and `REAPABLE`.
  - `tools/parity/buddy/`: the harness, the sheets, the screenshots and the browser preview. `tools/guide/` learns about hidden Settings pages.
  - Tests: `src/__tests__/buddy.test.ts` (75), `buddyStudio.test.ts` (122) and `buddyTalk.test.ts` (114); two in `buddy.rs`.
  - Docs: this plan, the broski credit in `docs/THIRD_PARTY_NOTICES.md`, and Lens Buddy's two lines in `LENS_FOR_AGENTS.md`, marked hidden.
  - Done when it opens from Settings on a real PC with `LENS_BUDDY=1`, mirrors a real Lens Magic run and holds a typed talk with each brain. Everything short of the PC is done.
- [ ] **After wave 2: the picture's body, and the slender body's hair and lashes** (the third and fourth asks). Built, handed over in the same patch, not merged. No new file under `src/`.
  - The body: `render/body.ts` (the two builds, the hands, the feet, the knees), `render/shaders.ts` and `render/renderer.ts` (the outline, a hand that closes, the lens the cloud is seen through), `render/layout.ts` (the shot of the whole figure), `moves.ts` and `engine.ts` (reaches written as a place for the hand; the limits), `wear.ts` and `render/wearMeshes.ts` (each thing held with a grip, everything refitted).
  - Hair and lashes: `render/hair.ts` (Waves, and how it lies under a hat), `render/head.ts` (three lashes), `types.ts`, `style.ts` and `studio/model.ts` (the seventh style, what the slender body starts with), `store.ts` (an older note), `studio/LookTab.tsx` (the Lashes line).
  - `tools/parity/buddy/`: Waves on the hair sheet, one more sheet of every hat over Waves, and two new URL options: any move part way through (`scene=move:jump@0.7`) and `run`, which lets the cloud drift on before the picture.
  - Tests: `src/__tests__/buddy.test.ts` (80) and `buddyStudio.test.ts` (133); `buddyTalk.test.ts` is as it was (114).
- [ ] **Wave 3: ears, and into Lens Core.** Suggestions 1, 2, 4, 6, 8, 14, 36 and 40 are built, and 5 but for speed and pitch; 3 is left. Docs: `docs/BUDDY.md`, `guide/features.json`. Done when a spoken talk works end to end on a real PC with a real microphone (§7.4 rule 8). This is the wave that can ship.
- [ ] **Wave 4: around Lens.** Suggestions 15, 20, 24 and 26 are built, with most of 19 and parts of 22 and 25; 16 is left.
- [ ] **Wave 5: Desk Buddy.** Suggestions 17, 21 and 23 are built, with 39 but for the battery; 18 is open. Done when it stands on a real desktop for a working day without getting in the way, inside the frame budget.
- [ ] **Wave 6: make it yours.** Suggestions 10, 11, 12, 27, 28, 29, 30, 31, 32, 33, 34, 37, 38, 41 and 42 are built; 13 and 35 are left.
- Suggestion 7 rides with the Claude plan route's own plan (`docs/plans/claude-plan-chat.md`) and is not in any wave here.

## Decisions

Decided (2026-12-09, in the owner thread unless noted):

- **A rewrite, not a port.** TypeScript and WebGL 2, no new dependency, no asset file.
- **It mirrors Lens Magic through the pet's own reading.** One source of truth for what Lens is doing.
- **Nebula is the default look.** The Lens cloud is the unique Lens look the ask wants.
- **It acts, and never approves.** It first only talked; since 2026-12-23 it does what the person asks, through Lens Magic's tools ([It does things](#it-does-things-the-twelfth-ask)). An approval is still a press on the card.
- **The brain is Lens Chat's picker, and one more.** The same five AIs, the same map, the same keys, and Claude on a Claude plan, reached the way the chat in Lens Browser reaches it. Lens is the default, so a talk works with no setup.
- **Headless Claude is the person's own Claude Code.** Decided upstream on 2026-12-09 for the chat in Lens Browser (`docs/plans/claude-plan-chat.md`: "Your Claude plan, via Claude Code") and followed here: the Claude plan brain asks with `claude_via: "plan"`, and Claude on a key (`"key"`) stays beside it. Both answer inside the Buddy, whatever Lens Magic is set to.
- **Nothing about a talk is kept.** Not the words, not the microphone's state. Since 2026-12-23, with two exceptions the person makes each time: a line they ask it to remember, and a talk they copy or save as text.
- **Two bodies, one out at a time,** each with its own look and name.
- **Things to wear take the look's colours** until a colour is picked for one, so nothing clashes by itself.
- **Hidden until it is ready.** The flag covers the window, the Settings page, the Guide and Lens Core.
- **Microphone: only when the person turns it on, never remembered, always a chip.** Since 2026-12-24 the camera too, for "Copy me" in the studio and nothing else ([buddy-copies-you.md](buddy-copies-you.md)).
- **Left and right mean the screen's.** "Wink left" shuts the eye on the left of the screen.
- **The body is the picture's** (the third ask). Its proportions are measured from it; the picture is not in the repository.
- **The slender body starts with Waves** (the fourth ask). An older note's bob becomes Waves once; nothing else in a note is touched.
- **Hair takes the look's colour** until one of its own is picked. So Waves is not the brown of its picture unless the person makes it so.
- **Lashes are three, on top of the eye.** One switch, on for the slender body and off for the broad body to start with; either can change it.
- **Canonical repo.** `CamptonsWorld/LensUI`, as CLAUDE.md says. The asker confirmed it on 2026-12-09.

**Open**, for Campton:

- **The names.** Lens Buddy for the feature, and a name the person gives it ([The name](#the-name)). IDENTITY §2 says the AI has no persona name, so this needs a yes or other names.
- **The licence.** broski has no licence file. Before the flag defaults to on: get MIT in writing (a LICENSE file in broski, or a line from its author), or decide that an independent rewrite with credit is enough. Until then the notice says "to be confirmed".
- **The original artist.** Credit the Rive persona's artist by name, and ask first?
- **One question for Anthropic about the Claude plan route.** Lens now starts the person's own Claude Code for an answer. Anthropic's page allows a person to sign in to the unmodified Claude Code with their own plan, sets conditions for a product that runs Claude Code for its users, and sends questions to its sales team ([Claude, and what "headless" means](#claude-and-what-headless-means)). The route is the chat's and was decided there; a talking figure makes it more visible, so one message to Anthropic before the flag defaults to on would settle it for both.
- **The studio's name.** "Lens Studio" now names the editor for Lens's whole look. The Buddy's window is called its studio because the ask called it that; say if it should be called something else (the Buddy room, the dressing room) so the two are never mixed up.
- **Where it sits in Settings.** Its own page (built), or a section of a page shared with Pets, since both are bodies for Lens.
- **Pet and Buddy together?** Suggested: one body at a time.
- **How much colour.** Twenty-five looks, ten colour sets and colours of one's own stretch "colour is earned". Keep them all, or ship Nebula, Obsidian and a few.
- **"A female version."** The slender body is built as a second body with its own outline, hair and lashes, and either body can wear anything. Say if that is the idea, or if the two should differ more or less.
- **The two pictures.** The figure and the hairstyle each came as a picture with no word on where it is from. Only measurements and a description were taken from them, and neither is in the repository. Say if either is someone's work that should be credited or asked about, as with broski's artist.
- **An older note's bob.** A Buddy set up before Waves that still has the slender body's bob gets Waves once, because the note cannot say whether the bob was chosen. Lens Buddy has not shipped, so the only such notes are in previews. Say if a bob should have been kept.

## Proof

Checked on 2026-12-09, in a Linux container, on `main` at `b438404`:

- `bun test src/__tests__/buddy.test.ts src/__tests__/buddyStudio.test.ts src/__tests__/buddyTalk.test.ts`: 327 pass. They cover the springs, every move and mood, the engine (attention, the ladder, sleep, Lens's states, holding things, reduced motion with nothing drifting, five minutes of anything staying finite), the Lens cloud against `lens-cloud.css`, every look in both schemes with six accents, the head, hair, hats and glasses (a hat over every hairstyle, never buried, always in the picture), the body (its height in heads, the hands beside the thighs, the slender body's outline against the broad body's, feet flat and turned out, knees that bend towards the viewer, a hand that turns and closes), every reach landing where it was asked for and inside what the engine lets a joint do, Waves (to the shoulders, parted, wavy, sixteen locks of differing lengths, the face left open, pressed flat under a hat), the three lashes, the shaders and the renderer agreeing on their inputs, framing, the reel, the remembered note (old notes, damaged notes, a note from before Waves), the studio's choices and words, the talk (every path through listening, thinking, speaking, stopping and failing, in both orders a failure can arrive in), the brain's map against Lens Chat's, the Claude plan brain (what it asks against what the chat asks, Lens Core's two refusals read from its Rust source and shown whole with the question handed back, what Lens Core reports read safely, every step of the setup, one check at a time, the command against the chat's, Copy refusing cleanly in a window with no clipboard), the persona, the sensing rules and the release gate.
- `bun test src/__tests__`: all 3,825 of Lens's tests pass with the Buddy in the tree, in 260 files, the feel, motion, voice, i18n and feature-map guardrails included.
- `tsc`, `bun run lint:motion`, `bun run lint:voice`, `node tools/guide/features.mjs --check`, `node tools/i18n/extract.mjs --check`, `node tools/guide/build-index.mjs --check`: clean.
- `vite build` with and without `LENS_BUDDY=1`: the gate holds, with the sizes given under [Waves](#waves).
- The body against the picture: the broad body, standing, drawn in the shot of the whole figure and laid over the third ask's picture at the same size. Of the area inside either outline, 97% is inside both (97.1% for the whole figure, 97.1% below the chin, 96.9% for the head). What differs is a thin line round the edge.
- The harness: 31 scenes in each of three theme packs and 15 sheets in two, 123 pictures, no page or console error, looked at. Time is held when a picture is taken, so the same code gives the same picture twice. The whole Obsidian set was shot from two builds: of the 45 pictures both have, 42 are the same byte for byte and one is the hair sheet, which changed on purpose. The other two (the studio with a custom accent, and the Settings page) differ between any two runs by at most 6 levels in 255, in the small look pictures and across the Settings window's background. The Buddy itself is the same in every one.
- On screen again after the body changed: the studio in all 22 theme packs with the slender body on the stage, reduced motion with the broad body and with the slender body (the stage compared pixel by pixel over 1.6 seconds: nothing changes, and a move still changes the pose), and the Look panel with the Lashes line and the seven hairstyles.
- From wave 2 and not repeated since: the Claude plan brain's setup in all 22 packs, and the Settings page at four widths in dark and light themes.
- The preview page in a real headless browser, with and without a stand-in for its host, 16 checks: the Buddy is drawn, the strip lists every theme pack and changes the theme, Lens answers a typed hello, and the Settings page shows its six brains.
- The preview's talk, end to end in a real headless browser against a stand-in for its host, 19 checks: Claude asked once and answered, the answer said aloud, Escape stopping the voice, the microphone opening and closing once, heard words sent, a stopped microphone handing its words back, Claude refused with one plain line, the question back in the box, and Lens answering it on the next press.
- The Claude plan brain in the same browser, against a stand-in for Lens Core, 23 checks: the preview lists it last and says a browser can't start it; its setup in every state Lens Core can report (not on the PC, from npm, not signed in, signed in with a plan, signed in another way, no answer); Copy putting the command on the clipboard; an ask refused in one plain line, the question back in the box and answered by the next brain picked; and the same setup on the Settings page.
- `src-tauri/src/buddy.rs` compiled by itself against the three window lists in `setup.rs`, with and without `LENS_BUDDY=1`, and its two tests pass both ways.
- A voice pass by hand against `.claude/agents/lens-voice.md`. The agent itself was not run.

Not checked:

- **A real Windows PC.** Not run inside Tauri or WebView2, and not on a real graphics card. The pictures above are from headless Chrome with software rendering.
- **Lens Core as a whole.** The container cannot build Lens's Rust (no WebKitGTK, no crate registry). The edits to `setup.rs`, `surfaces.rs`, `lib.rs`, `tauri.conf.json` and the capability file are small and follow the pet windows line for line, but they have not been compiled together.
- **A live talk inside Lens.** `ai_ask` with each brain, Lens Voice saying an answer, and the word events are written against Lens's own contracts and tested against stand-ins, not against Lens.
- **The Claude plan brain, end to end.** No Claude Code was started. Lens Core's side of it (`claude_plan.rs`) is the chat's and is new on `main`, and its own plan says it has not run on Windows yet. The Buddy's side (what it asks, the setup's steps, the two refusals) is tested against stand-ins and against Lens Core's source, not against a running Lens with a signed-in Claude Code.
- **The preview's real host.** Claude, the voice and the microphone in the hosted preview were tested against a stand-in shaped as the host's documentation says, not against the host itself.
- **A real microphone.** Listening is not wired inside Lens at all yet.
- **A real Lens Magic run.** The mapping from events to states is the pet's and is tested; the window listening to live events is not.
- **A screen reader.** The roles and labels are there; nobody has listened to them.
- **Frame time and power** on any real hardware.

## Where it stands

2026-12-24. The twelfth and thirteenth asks are on `release/0.7.7`, behind the flags, and the program that has them runs on Campton's PC as Lens Live. Rounds three ([Made yours](#made-yours)) and four ([For every PC, and everyone](#for-every-pc-and-everyone)) went on top as interface-only changes, and round five ([Drawn by hand, and things to play](#drawn-by-hand-and-things-to-play)) with the program. Checked in a Linux container: the tests with the flags on and off, Clippy for Windows, and pictures in a dark and a light theme. Next: a first day with it on a real PC, what turns up there, then [Before it ships](#where-the-buddy-lives-in-lens). The paragraphs below are the state before it.

2026-12-10. The 0.7.2 work above is on one branch for release 0.7.2, on top of waves 1 and 2 carried onto 0.7.1. Not merged. The paragraphs below are the state before it.

2026-12-09. Waves 1 and 2, and the body, the hair and the lashes asked for after them, are written and pass everything above. They are handed over as one patch against `main` at `b438404`, not as a pull request: the owner thread could not push to `CamptonsWorld/LensUI`. Nothing is merged.

`main` moved twice while this was being built, and the work was carried onto it both times. The first time (from `fd8cb77` to `f8867f6`, with the Hands-free page, the Community flag, Lens Studio and the Claude plan route among what arrived), four files both sides had touched (`src/features.ts`, `src/types/features.d.ts`, `vite.config.ts`, `tools/polish/feel-migrated.txt`) were settled by keeping both sides' lines, the Buddy's copy took the new Settings paths, and the Claude plan brain was added on top of the new route. The second time (to `b438404`: the Lens orb in YouTube's player, tours and tips in the Dock finish, and a fix to the input hooks), nothing of the Buddy's was touched. `LENS_FOR_AGENTS.md` merged by itself and the Guide index was built again. Everything under [Proof](#proof) was run again each time, but for the two checks it marks as wave 2's. `main` moves fast, so expect to do the same once more before this merges.

The patch leaves the generated Guide index out so it stays small and keeps applying: after applying it, run `node tools/guide/build-index.mjs` (the broski credit is in a doc the Guide reads, and a test fails until the index is rebuilt) and `node tools/brain/refresh.mjs`.

Next: Campton's answers to the open decisions, a first run on a real PC with `LENS_BUDDY=1` (the studio from Settings, the new body and the slender body's hair on a real graphics card, a typed talk with each brain, the Claude plan brain's two steps with a real Claude Code), then wave 3 in a thread that has the repository attached.
