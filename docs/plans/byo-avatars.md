# Bring your own 3D avatar: study plan

Status: **parked** (researched and planned; nothing is built until Campton says the Buddy is perfect) · Owner thread: "Plan bring-your-own 3D avatars" · Builds on [`lens-buddy.md`](lens-buddy.md) and [`pets.md`](pets.md) · Model makers' guide (draft): [`byo-avatars/AGENTS.md`](byo-avatars/AGENTS.md)

This plan grew out of `any-model-plan.md` (Campton's PC, `Desktop\LensUI-handoff\lens-buddy\`, 2026-12-16), which checked the Buddy code and the Lumine test model on CAMPTOP. Everything in it is kept here; the research gaps it left are filled.

## The ask

Campton, 2026-12-16, in the thread "Develop Buddy for Lens 0.7.5":

> lets expand this idea so anyone can use any 3d model they want with an agents md that explains how to rig it and animate it and work with the dektop so people can load a setup process very simple and user friendly and immediate for expample the new  lumina animated model in flint engine to the bigger idea deep research this plan and park till after we perfect buddy expreience

## What it's for

Lens Buddy gives Lens a body. Some people already have a body they love: a VRoid avatar they made, a character from their own game, a model they bought. This lets them drop that file into Lens and, within a minute, have it stand on the Dock, look at them, wave, and show what Lens is doing, moved by the same engine as the Buddy. When a model isn't ready (no skeleton, odd scale, no face), the person's own AI reads one guide and fixes it.

## Research

### What the Buddy is today (checked on the Buddy branch, 2026-12-16)

The Buddy is a hand-built figure, not a loaded model: its own WebGL 2 renderer (`src/buddy/render/`, SDF and mesh parts built in code in `body.ts` and `shape.ts`) and one engine (`engine.ts`). Every frame the engine produces a `PoseDelta` (`src/buddy/types.ts`):

- head: `yaw`, `pitch`, `roll`, `lift`, `lean`, plus a `look` target
- face: `blinkL`, `blinkR`, `smile`, `squint`, `wide`, `glow`, `iris`
- body: `armL`, `foreL`, `handL` and the right side, `hop`, `sway`, `crouch`, `energy`

Moves (`moves.ts`, 22 clips such as Wave hello, Nod, Dance, Sleep) and states (`states.ts`: loading, idle, searching, enter) are pure functions that add to that delta. Talk phases and the Lens Magic states drive it too. Pages outside the app mount it with `window.LensBuddy.mount` (`embed.ts`).

**That channel set is the key.** Any model the engine can drive through those channels gets every Buddy behaviour: moves, states, talk, look-at, the desk demo. The work is an adapter from channels to bones, not a second engine.

three.js and glTF loaders are not dependencies of LensUI `main` (the Zen scenes branch used three.js by dynamic import; check before adding it again).

### Formats

| Format | Role | What it gives |
|---|---|---|
| **VRM 1.0** (`.vrm`) | First class | glTF 2.0 plus `VRMC_vrm` (humanoid bone map, expressions, look-at, meta and licence), `VRMC_springBone` (hair and cloth wobble, capsule colliders), `VRMC_materials_mtoon` (toon shading) and `VRMC_node_constraint`. Released 2022; 0.x is deprecated but still everywhere. Required bones in 1.0: hips, spine, head, both upper arms, lower arms, hands, upper legs, lower legs, feet (neck and chest became optional). Expression presets include happy, angry, sad, relaxed, surprised, the vowels aa, ih, ou, ee, oh, and blink, blinkLeft, blinkRight, plus look directions. |
| **VRM 0.x** | Read, not written | Same idea, older names (BlendShape instead of Expression, neck and chest required). three-vrm reads both. |
| **glTF / GLB** | First class | The web's 3D format. Any rigged GLB works once its bones are mapped. |
| **VRMA** (`.vrma`) | First class for clips | glTF-based humanoid animation (`VRMC_vrm_animation`): bone rotations, expression weights and gaze, reusable across every VRM. Newly official; three-vrm reads it. |
| FBX, OBJ, Blend, USD | Converted, never loaded | Lens doesn't parse them. Setup offers a Blender export if Blender is installed, or the AGENTS.md walks an AI through it. |

### The open-source parts (all MIT unless noted)

- **three.js** and **@pixiv/three-vrm** (MIT, v3, also WebGPU): loads VRM 0.x and 1.0, expressions, look-at, spring bones, MToon. `@pixiv/three-vrm-animation` plays VRMA.
- **vrm-mixamo-retarget** (MIT): maps Mixamo FBX clips onto any VRM, scaled by height. The same mapping idea serves Biped and other families.
- **glTF Transform** (MIT): resize textures, simplify meshes, weld, prune, meshopt compression; runs in Node and in the browser.
- **Khronos glTF-Validator** (Apache-2.0): reports broken files with clear messages before anything renders.

### Rigging a model that has no skeleton

| Route | Cost | Where | Notes |
|---|---|---|---|
| **Mixamo** (Adobe) | Free, an Adobe ID | Web upload | Humanoids only, FBX out, the classic route; upload means the model leaves the PC. |
| **AccuRIG 2.0** (Reallusion) | Free | Windows app | OBJ or FBX in; a 19-joint body plus finger rig; FBX or USD out with presets for Blender, Unity and Unreal; 2.0 adds 32 free motions. Needs a free ActorCore account to export. Output licence terms weren't stated in coverage; read them before recommending it for shared packs. |
| **Blender Rigify** | Free, open source | Blender | Hand rigging, any shape; the scripted route an AI can drive headless. |
| **UniRig** (VAST, SIGGRAPH 2025) | Free, open source | Local, CUDA GPU with 8 GB VRAM | Predicts skeleton and skin weights for diverse shapes (humans, animals, objects); OBJ, FBX, GLB and VRM in, FBX then GLB out. CAMPTOP's RTX 3070 qualifies. The README doesn't state a licence; check the repo before bundling. |
| **RigAnything** (Adobe research, 2025) | Research | n/a | Template-free rigging; watch, don't depend on it. |

### Prior art

| Product | What it does | What we take |
|---|---|---|
| **Desktop Mate** (Steam) | A character on the desktop that sits on windows; official characters as DLC; custom VRMs only via a community mod. | People want their own character badly enough to mod it in. Make it a first-class door. |
| **MateEngine** (Steam, $5.49; AGPL-3.0 plus its own licence; Unity) | Desktop companion for any VRM 0.x: dances to music from listed apps, follows with head and eyes, touch regions, chibi mode, a small local AI. VRM 1.0 "coming soon". | The bar for "any VRM on the desktop". Its default avatar is all rights reserved, a reminder that the model's licence travels with it. |
| **VSeeFace / VRoid Studio** | Free VRM face tracking for VTubers; free VRM maker. | VRoid is the friendliest way to make an original avatar; we recommend it for anyone starting from nothing. |
| **Shimeji, Wallpaper Engine, VTube Studio (Live2D)** | 2D desktop pets, animated wallpapers, 2D avatars. | Sprite and Live2D characters are out of scope here; a later plan if asked. |

Lens's edge over all of them: the figure is Lens's body (it shows what Lens is doing and needs your OK), it's free and open source, and a guide lets the person's own AI do the fiddly part.

### The Lumine test model (CAMPTOP only, never public)

`Flint2\packs\genshin-library\characters\Avatar_Girl_Sword_PlayerGirl.glb`: a 3.2 MB GLB, 6 meshes, 1 skin, **122 bones** in a 3ds Max Biped skeleton (`Bip001 Pelvis`, `Bip001 L UpperArm`, twist bones like `+UpperArmTwist L A01`), **47 face morphs**, no clips inside. Clips live in `anims\Girl_All_Anims.glb`: **180 clips** on the same skeleton, shared by every "Girl" model.

It's the best private test of the hard parts: a non-standard skeleton, twist bones, a face made of morphs, and clips in a separate file.

> **Licence.** Lumine and everything in `genshin-library` is extracted from Genshin Impact (HoYoverse). It's fine as a private local test on Campton's PC. It must never appear in Lens's repo, the website, a demo video, a post, a shared Buddy or the store, and no test fixture may reference its path. Public demos use the CC0 models below.

## Gaps filled

- **Not a humanoid.** A cat, a robot ball, a logo: no arms to map. It gets *whole-body* mode: turn, bob, lean, hop, squash and stretch from the same channels, plus any clips it brings, matched by name. The check says what it can't do ("can't wave: no arms") rather than failing.
- **No face.** The Buddy's glowing eye decals float on the face, placed from the head bone, so a faceless model still blinks and smiles. A model with its own face keeps it (decision 2).
- **Licence travels with the model.** VRM meta fields are read and obeyed: `avatarPermission`, `commercialUsage`, `allowRedistribution`, `modification`, `creditNotation`, `licenseUrl` and the usage flags. A plain GLB asks the person once: my own work, CC0, CC-BY, or personal use only. Only shareable licences can be shared or listed in Lens Apps; credit shows where the licence asks for it.
- **Safety.** The file never leaves the PC. It's parsed off the UI thread with size caps; `data:` and embedded buffers only; any external URL, extension Lens doesn't know, or script-like payload is refused with a reason (glTF has no scripts, but extras can carry anything). Import changes nothing in Windows, so undo is deleting the pack (AGENTS §3: nothing to add to `remove_all_lens_changes`).
- **Budgets.** Triangles 60k on the desk, 20k for the corner and the phone; 160 bones (twist and helper bones fold into their parents); textures 2048², 4 maps; file 40 MB; about 150 MB of GPU memory per Buddy, shown in the check. Over budget: simplified on import with glTF Transform, or refused with a reason. Rendering pauses when hidden or behind a full-screen game, and keeps the 30 fps cap, as the Buddy does.
- **Reduced motion.** Clips are held at a calm frame, spring bones settle and stop, moves become poses, as the Buddy already does.
- **Multi-display and the desk.** Same anchors as the Buddy: feet for the Dock, head and eyes for the corner bust and the orb form, and a hit outline so clicks pass through everything but the figure.
- **Phones and the site.** `LensBuddy.mount` grows a `model` option; the phone gets the 20k version or falls back to the Buddy when WebGL 2 or memory is short.
- **Found where.** The studio's Shape panel gets one row: "Use your own model". Settings › Lens Buddy gets the same row under Your Buddy. Nothing new in Simple beyond that (DESIGN §4.3).
- **Hidden until ready.** Behind a build flag, `LENS_BUDDY_MODELS=1`, as Pets and the Buddy are (CLAUDE.md rule 5).
- **AI tiers.** Import, check and the automatic fixes need no AI. "Fix with my AI" hands the check report and AGENTS.md to the person's own AI (Claude app and connector, Codex, Gemini, a key) and says which one answered.
- **For agents.** MCP tools `lens_buddy_model_check`, `lens_buddy_model_import`, `lens_buddy_model_list`, and a `lens://buddy/model-spec` resource that is AGENTS.md. `LENS_FOR_AGENTS.md` gets them in the same PR as the code.

## Design

### How a model gets driven

1. **Skeleton map.** Bones match a humanoid set (hips, spine, chest, neck, head, shoulders, upper and lower arms, hands, upper and lower legs, feet). VRM brings the map. For GLB, Lens recognises the common naming families automatically: Mixamo (`mixamorig:`), 3ds Max Biped (`Bip001`, Lumine), Unreal Mannequin, Quaternius Universal, Blender Rigify, VRoid, AccuRIG/CC. For anything else, a short step: "Click the head. Click the left hand."
2. **Channels to bones.** The engine stays the same; an adapter turns channels into bone rotations: head channels split 30/70 between neck and head, `armL/R` and `foreL/R` to upper arm and forearm, `handL/R` to the hand, `hop`, `sway` and `crouch` to the hips, breathing to the chest. Springs stay in the engine, so an imported model moves with the Buddy's softness.
3. **Face.** VRM expressions map directly (`blinkL` to blinkLeft, `smile` to happy, `wide` to surprised, talk to the vowels). Plain GLB morphs are fuzzy-matched by name (`blink`, `eye_close`, `smile`, `joy`, `A`, `O`). No face: eye decals.
4. **Clips.** A model's clips named idle, walk, wave, dance, sit, sleep and so on are matched to the Buddy's moves and played under the live head and eyes. Missing moves fall back to the procedural ones. VRMA clips and the CC0 Quaternius Universal Animation Library retarget onto any mapped humanoid to fill gaps.
5. **Anchors.** Feet, head, eyes and the hit outline, measured once at import and saved in the pack.

**Renderer.** Keep the Buddy's own renderer for the Buddy. Imported models use three.js and three-vrm, loaded only when someone picks their own model, behind the flag. Teaching the Buddy's renderer glTF skinning is possible later; three-vrm already does look-at, expressions, spring bones and MToon.

### The setup: three steps, immediate

1. **Drop it in.** Drag a `.vrm`, `.glb` or a Buddy pack onto the studio, or "Choose a model". It stands on the stage within a couple of seconds, already looking at you.
2. **Check.** One screen of what works now: ✓ Looks at you · ✓ Waves · ✓ Blinks · ⚠ No walk, it will glide · ✗ Too detailed for the corner, Lens will simplify it. Each ⚠ or ✗ has one key: **Fix it** where Lens can, or **Fix with my AI**.
3. **Place it.** Name it, pick Dock, corner or orb. Done. It's saved as a Buddy pack.

Making it Lens's body everywhere (Top Bar orb, Chat, phone) is the "One body" setting the Buddy plan already has.

Words follow VOICE_AND_STYLE: plain, short, no exclamation marks. The check never says "error"; it says what the model can't do yet and what fixes it.

### The Buddy pack

```
my-buddy/                    (or my-buddy.lensbuddy, the same folder zipped)
  model.vrm | model.glb      the character
  clips/*.vrma | clips.glb   optional extra animations
  buddy.json                 bone map, face map, clip map, scale, anchors, eyes on or off, licence, budget report
  thumb.png                  picture for the picker
  LICENSE.txt                required to share
```

Saved under `%APPDATA%\LensUI\buddies\<id>\`. The schema of `buddy.json` is in [`byo-avatars/AGENTS.md`](byo-avatars/AGENTS.md) §4; a test will check every field is named there, as `ZEN_SCENE_FORMAT.md` does.

### Public examples (usable in the repo, site and videos)

- **Quaternius Universal Base Characters** and **Universal Animation Library 1 and 2**: CC0, glTF, one humanoid rig, many clips.
- **An original VRoid Studio avatar** made for Lens: VRM 1.0, ours to show.
- **A Flint Engine character** once Flint has its own original or CC0 characters (not Lumine).

## Waves

All after the Buddy is perfect.

| Wave | What | Done when |
|---|---|---|
| A. Spike | Load a Quaternius GLB with three.js and drive head and arms from the Buddy engine | It looks at the pointer and waves on the studio stage |
| B. VRM | three-vrm: expressions to blinks and smiles, look-at, spring bones, VRMA | A VRoid avatar blinks, smiles and shows the Lens states |
| C. Setup | Drop, Check, Place; Buddy pack; budgets; licence; `bun run buddy:check <folder>` | A new model works in under a minute with no AI |
| D. The guide | AGENTS.md final, recipes, "Fix with my AI", MCP tools | Claude takes an unrigged GLB to a passing pack |
| E. Desktop | Dock, corner, orb, Chat, phone, site mount for imported models | The same desk demo with someone else's character |
| F. Sharing | Licence-checked packs, Lens Apps listing | A CC0 pack installs from the store |
| Private test | Lumine on CAMPTOP: Biped map, twist bones, morph face, separate clip file | It passes locally and never ships |

Tests per wave: unit tests for the bone-family maps and the channel adapter (no canvas), the parity harness shooting the CC0 model in each shot, and `buddy:check` on a set of broken fixtures (no skin, too big, external URL, no licence).

## Decisions

Open, for Campton when this un-parks:

1. three.js and three-vrm for imported models (fast, proven), or grow the Buddy's own renderer (one engine, more work)? Recommended: three-vrm first.
2. Imported models: the Buddy's glowing eyes by default, or keep their own face? Recommended: their own face when it has one.
3. Lens Apps: allow CC-BY packs with credit shown, or CC0 and own work only?
4. UniRig as an optional local auto-rig download, or link out to Mixamo, AccuRIG and Blender only?

## Proof

Nothing yet: parked.

## Sources

- VRM 1.0: https://vrm.dev/vrm1/ · spec https://github.com/vrm-c/vrm-specification · VRMA https://vrm.dev/en/vrma/
- three-vrm: https://github.com/pixiv/three-vrm · vrm-mixamo-retarget: https://www.npmjs.com/package/vrm-mixamo-retarget
- glTF Transform: https://gltf-transform.dev/ · glTF-Validator: https://github.com/KhronosGroup/glTF-Validator
- UniRig: https://github.com/VAST-AI-Research/UniRig · https://arxiv.org/abs/2504.12451 · RigAnything: https://arxiv.org/abs/2502.09615
- AccuRIG 2.0: https://www.cgchannel.com/2025/07/rig-and-animate-3d-characters-for-free-with-accurig-2-0/
- MateEngine: https://store.steampowered.com/app/3625270/MateEngine/ · Desktop Mate: https://store.steampowered.com/app/3301060/Desktop_Mate/
- Quaternius (CC0): https://quaternius.com/packs/universalanimationlibrary.html · https://quaternius.com/packs/universalbasecharacters.html
