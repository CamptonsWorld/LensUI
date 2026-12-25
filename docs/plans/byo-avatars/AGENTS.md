# Making a Lens Buddy from any 3D model: a guide for AI agents

**Draft, parked.** Nothing in Lens reads this yet. It becomes the `lens://buddy/model-spec` resource and moves to `docs/buddy/AGENTS.md` when the feature is built ([plan](../byo-avatars.md)). Until then, names and limits may change.

You're helping a person turn a 3D model into their Lens Buddy: a figure that stands on their desktop, looks at them, moves, and shows what Lens is doing. Your job is to take "a file I found" to a **Buddy pack** that passes `bun run buddy:check <folder>`. Work on the person's PC; never upload their model anywhere without asking.

## 1. Licence first

Before touching the file, find out where it came from and what it allows. Write it in `buddy.json` (`licence`, `author`, `source`).

- A **VRM** carries its licence in its meta: read `avatarPermission`, `commercialUsage`, `allowRedistribution`, `modification`, `creditNotation`, `licenseUrl`. Obey them; don't edit them.
- **Own work, CC0, CC-BY:** fine to share (CC-BY needs `author` and `source` for the credit).
- **Personal use only, or unknown:** the pack works on this PC but can't be shared or listed.
- **Ripped from a game** (for example anything extracted from Genshin Impact): personal tests on the person's own PC only. Never put it in a shared pack, a repo, a video or a post, and tell the person why.

If you can't find a licence, ask the person. Don't guess.

## 2. What Lens can load

| File | What to do |
|---|---|
| `.vrm` (0.x or 1.0) | Nothing. It's ready; go to §5. |
| `.glb` / `.gltf` with a skeleton | Check the scale and facing (§3), then §4. |
| `.vrma` | Extra clips for any humanoid. Put them in `clips/`. |
| FBX, OBJ, Blend, USD | Convert to GLB in Blender (§3). Lens never opens these. |
| A model with no skeleton | Rig it first (below). |

### Is it rigged?

Look for a skin and bones (a glTF `skins` entry, or an Armature in Blender). If there's none:

| Route | Use when |
|---|---|
| **AccuRIG 2.0** (free, Windows) | A humanoid; the person is fine with a free ActorCore account. OBJ or FBX in, FBX out (Blender preset). |
| **Mixamo** (free, Adobe ID, web) | A humanoid, and the person agrees to upload it. |
| **UniRig** (free, local, CUDA GPU with 8 GB) | Not a humanoid (an animal, a robot), or nothing may leave the PC. Outputs a GLB with skeleton and weights. |
| **Blender Rigify** | Anything, by hand or by script. |

Not a humanoid at all? That's fine: Lens drives it in whole-body mode (turn, bob, lean, hop, squash). Rig what you can and say so in `buddy.json` (`"kind": "creature"` or `"object"`).

## 3. Clean-up in Blender (scripted)

Run Blender headless (`blender -b -P fix.py -- in.fbx out.glb`). The script should:

1. Apply all transforms. Units in metres; a person-sized model is about 1.6 m tall.
2. Face **+Z forward** (glTF's front), **+Y up**, feet on the floor at Y = 0.
3. Rest pose: arms out in a T or A pose; say which in `buddy.json` (`restPose`).
4. Join meshes that share a material; delete hidden and helper meshes.
5. Fit the budget (§6): decimate, and bake or resize textures to 2048² or less.
6. Name clips with the Buddy's move names where they match (§5).
7. Export GLB: `+Y up`, apply modifiers, include skins and shape keys, embed textures. No external files, no URLs.

## 4. `buddy.json`

```json
{
  "format": "lens-buddy/1",
  "name": "Pip",
  "kind": "humanoid",
  "model": "model.glb",
  "clips": ["clips/wave.vrma"],
  "author": "Sam Lee",
  "source": "https://example.com/pip",
  "licence": "cc-by-4.0",
  "restPose": "a",
  "scale": 1,
  "bones": {
    "hips": "Bip001 Pelvis",
    "spine": "Bip001 Spine1",
    "head": "Bip001 Head",
    "leftUpperArm": "Bip001 L UpperArm"
  },
  "face": {
    "blinkLeft": "Eye_Close_L",
    "blinkRight": "Eye_Close_R",
    "happy": "Mouth_Smile",
    "aa": "Mouth_A"
  },
  "moves": { "hello": "Wave_01", "dance": "Dance_Loop", "idle": "Idle_Breathe" },
  "eyes": "own"
}
```

- `licence`: `own`, `cc0`, `cc-by-4.0`, `personal`, or `vrm` (use the VRM's own meta).
- `bones`: VRM humanoid names on the left, the model's bone names on the right. Leave it out for a VRM or a known family (Mixamo `mixamorig:`, Biped `Bip001`, Unreal Mannequin, Quaternius, Rigify, AccuRIG/CC); `buddy:check` maps those itself. Required: hips, spine, head, both upper arms, lower arms, hands, upper legs, lower legs, feet. Twist and helper bones need no entry.
- `face`: VRM expression names to morph target names. Leave it out for a VRM. No face at all: set `"eyes": "lens"` and Lens draws its glowing eyes on the head.
- `moves`: Buddy move ids to clip names. Unmatched moves are done by Lens.

## 5. Moves and clips

Lens moves every Buddy live (head, eyes, arms, breathing) and plays clips underneath. Clips worth bringing, by Buddy move id: `idle`, `hello` (wave), `nod`, `shake`, `point`, `shrug`, `cheer`, `dance`, `bow`, `jump`, `stretch`, `sleep`, `think`, `listen`, plus `walk` and `sit` for the desk. Loops should loop cleanly; one-shots should start and end near the rest pose.

Missing clips: retarget from the CC0 Quaternius Universal Animation Library, or VRMA files, onto the model's humanoid bones. Never retarget clips from a source whose licence the pack can't carry.

## 6. Budgets

| Thing | Limit |
|---|---|
| File | 40 MB |
| Triangles | 60k (desk); Lens makes a 20k copy for the corner and the phone |
| Bones | 160 |
| Textures | 2048², up to 4 maps per material |
| GPU memory | about 150 MB |

## 7. Check and hand back

Run `bun run buddy:check <folder>` (once it exists). Fix every ✗; tell the person about every ⚠ in one line each. Then tell them to drop the folder on the Lens Buddy studio, or call `lens_buddy_model_import`.

Never: upload the model without asking, change the licence fields, add network URLs or external textures, or ship a pack built from someone else's game.

## Recipes

- **VRoid Studio:** export VRM 1.0. Done.
- **Mixamo character:** download FBX with skin, convert in Blender (§3); bones map automatically.
- **Quaternius Universal:** GLB is ready; bones map automatically; the animation library fills moves.
- **Ready-made game rig (Biped, Unreal):** bones map automatically; check twist bones fold in and the face morphs map (§4).
- **Flint Engine characters:** GLB with clips in a separate file; point `clips` at it and map `moves`. Mind the licence: characters extracted from other games stay private.
