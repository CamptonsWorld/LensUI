# Lens Buddy: a character you can talk to, dress, share and see on every screen

A study and build plan for Lens Buddy, the 0.7.2 batch. It is written to be built in waves, and this page stays
current until Buddy ships (CAMPTON_PHILOSOPHY §12).

| | |
|---|---|
| Status | **Plan, waiting on Campton's answers in [§9 Decisions](#9-decisions).** Nothing built yet. |
| Owner | Campton decides; agents keep this page current |
| Written | 10 December 2026, on `main` at `57e91bf` (Lens 0.7.1) |
| Branch | `release/0.7.2` (one branch for the whole 0.7.2 batch, by Campton's rule "way less mess / branches") |
| Related | [pets.md](pets.md) (desktop pets, hidden; presence ladder, pet tools, pet chat), [gestures.md](gestures.md) (camera gestures), [LENS_MAGIC.md](../LENS_MAGIC.md), [PRESENCE.md](../PRESENCE.md), Lens Mobile, Lens Studio, Lens Chat looks, the website |

---

## 1. What Campton asked for (2026-12-10)

In Campton's words, gathered from the thread:

1. **Lens Buddy** as the figure in the webcam gestures setup (today a stick figure mirrors your hand).
2. Built out as **another mascot of the site**, with **its own section** on the site.
3. A name: **Ray and Iris**, or its own name.
4. **Share it, program it.**
5. **Any voice**, from the voice-creator ("voicebox") repo on GitHub; **any animation style**.
6. A **mobile version / pane**: the bust of the character on the phone screen; you talk to it and see your chats
   with it, in Lens's look.
7. It can **control the computer**, using **any brain** you have running or subscribe to.
8. **Clothes and accessories**, refined, each with **its own picture** in the pane instead of raw text, and other
   quality-of-life UI in a **Buddy editor**, also part of **Lens Studio**, meshing with everything and with AI.
9. **More customisation of the figure**: shape, size and more.
10. **Rigged fully**, so it works with Lens camera gestures and anything else it should mesh with.
11. **Its own repo.**
12. Think out more features and suggest them ([§7](#7-suggestions-beyond-the-ask)).

> The linked thread in the other project (chan_01HLVp…) is not readable from this PC. Anything decided there
> (look, name, an existing model or sketches) should be pasted into §10 so this plan matches it.

## 2. Vision (five lines)

1. Lens Buddy is **Lens with a face**: the one character that speaks for Lens Magic, Voice and Lens Chat, on the
   desktop, in the gestures setup, on the phone and on the website.
2. **It mirrors you**: raise a hand and Buddy raises its hand; the gestures setup teaches each move by doing it.
3. **It is yours**: body, face, size, clothes, accessories, voice and personality, edited in a Buddy editor that
   lives in Lens Studio, with a picture for every choice.
4. **It can act**, through Lens Magic's existing approvals and risk gate, with whichever AI you already use.
5. **Local and calm** like the rest of Lens: off until you meet it, quiet by default, no camera frame or voice
   ever leaves the PC unless you send it to your own AI.

## 3. How Buddy relates to what Lens already has

| Lens today | What Buddy does with it |
|---|---|
| **Pets** (pixel desktop pets, hidden behind `LENS_PETS`) | Buddy is a different thing: one rigged character, not a pixel creature. It reuses the pets' **presence ladder** (Off to Showtime), calm-down rules (games, full screen, meetings, DND), click-through window, `lens_pet_say` / `lens_pet_listen`-style MCP tools and chat. Pets stay as they are. |
| **Camera gestures** | Buddy replaces the stick figure in setup and Practice, and mirrors your hand and head live. Same on-PC tracking, same frames-never-leave rule. |
| **Lens Magic** | Buddy is Magic's body when you choose it (pets D1): thinking, waiting for your OK, done. Asking Buddy to do something goes through Magic, so every action keeps its approval card. |
| **Voice** | Buddy speaks with the voice you pick and lip-syncs to it; push-to-talk and the hands-free latch talk to Buddy. |
| **Lens Chat** | Chats with Buddy are Lens Chat chats, in Lens Chat looks. The phone shows the same chats. |
| **Lens Mobile** | A Buddy pane: the bust, talk, your chats. |
| **Lens Studio** | A Buddy part in the rail: body, face, wardrobe, voice, personality, motion. |
| **Website** | A Buddy section and Buddy as a second mascot beside the Lens mark. |

## 4. The character: format, rig and look

**Recommendation: VRM 1.0** (the open humanoid avatar format built on glTF), drawn with three.js and
`@pixiv/three-vrm` (MIT).

- A **standard humanoid rig** (every bone named), so one retargeting step drives any Buddy from camera tracking,
  animations or AI.
- **Expressions** (blend shapes): happy, sad, surprised, blink, look, and the visemes for lip-sync.
- **Spring bones** for hair, ears and clothes that move with weight.
- **Clothes and accessories as separate meshes** on the same skeleton, so a wardrobe item is a small file.
- **Shape and size**: height, head size, proportions and body shape through bone scales and shape keys,
  clamped so every Buddy still looks right.
- **Any animation style** through materials: toon (MToon, the VRM default), flat matte (Lens's look), pixel
  (rendered small and scaled up whole-number), sketch, and glass. Same rig under all of them.
- Runs in a WebView2 window, on the website and in Lens Mobile's page with no native code.

Alternatives considered: Live2D (2D, beautiful, but its SDK licence doesn't fit an MIT app); Spine (paid
runtime licence); our own 2D rig (lighter, but no ecosystem). VRM also lets people bring a Buddy made in VRoid
Studio or Blender, which is the "share it" half of the ask.

**Two starter Buddies**, original to Lens: **Ray** and **Iris** (if Campton keeps the names), each with a
starter wardrobe. Their art is ours, made for Lens, MIT or CC BY.

## 5. Surfaces

### 5.1 Desktop
A small click-through window like the pets', on the presence ladder. Buddy sits by the Dock or the Top Bar,
reacts to Lens Magic's state, waves when you raise a hand, and hides in games and full screen.

### 5.2 Gestures setup and Practice
Buddy replaces the stick figure. Each move page shows Buddy doing the move, then mirrors you as you try it.

### 5.3 Buddy editor (in Lens Studio)
Simple: pick Ray or Iris, a colour, an outfit, a voice. Advanced (More options): body and face sliders,
wardrobe, accessories, voice, personality, motion style, animation style. **Every choice is a picture**: Lens
renders a thumbnail of each wardrobe item, accessory, face and style on your Buddy, cached on disk, so the
pane is a grid of pictures, never a list of names. Live preview; nothing changes until Apply; Undo.

### 5.4 Lens Mobile
A Buddy tab: the bust, talk (hold to speak), your chats with Buddy, in the phone's Lens look.

### 5.5 Website
A **Buddy section** (`buddy.html`) where Buddy greets you, shows outfits and styles, and mirrors your hand
if you allow the camera on that page. Buddy joins the Lens mark as a second mascot on the home page, within
the home page's 2.3 MB budget (the model loads only when scrolled to).

## 6. Brains, voice and control

- **Brain**: the AI chosen in Lens Magic (Claude, a local model, any MCP client). Buddy's personality is a
  short `buddy.md`, like `pet.md`.
- **Voice**: Lens Voice's speech, plus any voice from the voice-creator repo Campton named ("voicebox"),
  run on the PC. The exact repo and its licence go into §10 before code. Lip-sync from the audio's visemes.
- **Control**: Buddy asks Lens Magic. Low-risk actions run; anything that needs an OK shows the usual card,
  and Buddy looks up at you while it waits. No new path around the risk gate.

## 7. Suggestions beyond the ask

1. **Buddy points at what it means**: it walks to the window or Dock icon it is talking about.
2. **Presenter mode**: Buddy as your on-screen avatar in calls and recordings (a virtual camera), with your
   face and hands driving it. Off by default.
3. **Moods from your day**: calm in focus mode, sleepy late at night, cheers when a long task finishes.
4. **Outfits that follow the theme**: a Lens Studio look can carry a Buddy outfit, and seasons add one.
5. **Share card**: export a Buddy as one `.vrm` plus a small `buddy.json`; import from a file or a link.
6. **Buddy in Lens Chat looks**: the chat header shows Buddy's bust, reacting as it types.
7. **Accessibility**: sign-language-friendly hand poses, captions under everything Buddy says, and a still
   portrait instead of motion when Reduce motion is on.

## 8. Repo, waves and release gate

**Its own repo**: `CamptonsWorld/LensBuddy` (MIT): the character format, starter Buddies, wardrobe, the
renderer, retargeting from camera tracking, and the editor's pure logic, published as a package. Lens, the
website and Lens Mobile use it. Lens holds only the windows, settings and Magic wiring.

**Waves** (all on `release/0.7.2`, behind a `LENS_BUDDY` build flag like Pets until tested on a real PC):

| Wave | What | Done when |
|---|---|---|
| 0 | Repo, renderer, one starter Buddy rendering in a Lens window | Buddy idles crisply at 100–200 % scaling |
| 1 | Gestures: retargeting from hand and face tracking; Buddy in gestures setup and Practice | Raise, swipe, pinch and point mirrored live |
| 2 | Buddy editor in Lens Studio: body, face, size, wardrobe with pictures, styles | Every choice is a thumbnail; Apply and Undo |
| 3 | Voice and lip-sync; Buddy as Magic's body; talking to Buddy | Ask, see the card, Buddy reacts |
| 4 | Lens Mobile Buddy tab; website Buddy section and mascot | Phone bust talks; `buddy.html` within budget |
| 5 | Sharing (import/export), suggestions from §7 Campton picks | |

## 9. Decisions

| # | Question | Recommendation | Answer |
|---|---|---|---|
| B1 | Name: Ray and Iris as two starter Buddies, or one Buddy with its own name? | Two starters, Ray and Iris; you can rename yours | |
| B2 | Character format | VRM 1.0 with three-vrm (§4) | |
| B3 | Look of the starters | Matte, soft-toon, in Lens's palette; not anime-glossy | |
| B4 | Which voice repo ("voicebox")? | Paste its link; we check its licence and run it on the PC | |
| B5 | New repo `CamptonsWorld/LensBuddy`, public, MIT | Yes | |
| B6 | Ship hidden behind `LENS_BUDDY` until tested on your PC | Yes, like Pets | |
| B7 | Does Buddy replace the pet as Magic's body when both are on? | Buddy wins; the pet stays a pet | |

## 10. Study log

- 2026-12-10: Campton's two messages (§1). Plan written. The linked Lens Buddy thread in the other project is
  not readable here; its decisions to be pasted in.
