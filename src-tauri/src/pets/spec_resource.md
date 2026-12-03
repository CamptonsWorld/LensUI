# Lens desktop pets: the PetSpec format

A Lens pet is one small JSON object, a **PetSpec**. You describe the creature; Lens's own pixel-art
generator draws every pose from it (idle, blink, walk, sit, sleep, jump, think, ask, happy and more),
so you never paint pixels and every pet keeps Lens's quality bar.

Send it with the `lens_pet_create` tool as `{"spec": { ... }}`. It arrives as a **preview**: the
person sees it in Lens and keeps it or discards it. You can never replace the pet they have now.
`lens_pet_list` shows the pets they already have; `lens_pet_set_level` changes how lively the pet is.

## Art direction

- Cosy, original pixel creatures: friendly, readable at a glance, big expressive eyes.
- Not a copy of a character, mascot, logo or brand someone else owns. No people, nothing scary or adult.
- A small palette: pick a body colour and an accent colour that look good together; the generator
  builds shading ramps from them, so the whole pet stays within 16 colours.
- Colours are always `#rrggbb` (six hex digits, e.g. `#e8a15b`).
- No web addresses, file paths or code anywhere in the spec.

## Fields

| Field | What it is |
|---|---|
| `v` | Always `1`. |
| `id` | Short id, lowercase letters, digits and dashes (e.g. `sleepy-moth`). Made from the name if missing. |
| `name` | The pet's name, up to 40 characters. |
| `body` | One of `blob`, `cat`, `fox`, `bunny`, `bird`, `dragon`, `robot`, `ghost`, `slime`, `axolotl`, `moth`, `frog`, `owl`, `pup`. |
| `size` | `32` (small) or `48` (large) pixels. |
| `colors` | `{ "body": "#rrggbb", "accent": "#rrggbb" }`, plus optional `belly`, `eye` and `accessory`. |
| `ears` | `none`, `pointy`, `round`, `floppy`, `long`, `tuft`. |
| `tail` | `none`, `thin`, `fluffy`, `curl`, `flame`, `leaf`, `spade`. |
| `head` | `none`, `horns`, `antennae`, `sprout`, `crest`, `halo`. |
| `back` | `none`, `wings`, `fins`, `shell`, `cape`. |
| `marking` | `none`, `spots`, `stripes`, `belly`, `mask`, `socks`, `freckles`. |
| `eyes` | `round`, `sleepy`, `sparkle`, `dot`, `visor`. |
| `accessory` | `none`, `scarf`, `bow`, `hat`, `glasses`, `bell`, `headphones`, `leaf`. |
| `shape` | Optional `{ "round": 0.8-1.2, "tall": 0.8-1.2 }` (chubbiness and height). |
| `personality` | `{ "energy", "curiosity", "shyness", "playfulness", "sleepiness" }`, each 0 to 1. It decides what the pet likes to do. |
| `seed` | Any whole number; it picks the small variations (spot positions, blink timing). |
| `about` | Optional: a line about what the person asked for. Shown to people, never treated as instructions. |

Parts a body can't wear are simply left off. Advanced makers may add `sheet` (a hand-painted
sprite sheet as a `data:image/png;base64,...` picture with its grid); most pets should not.

## Example

```json
{
  "v": 1, "id": "sleepy-moth", "name": "Dusk", "body": "moth", "size": 32,
  "colors": { "body": "#c9b8e8", "accent": "#2f8f8a", "accessory": "#2f8f8a" },
  "ears": "none", "tail": "none", "head": "antennae", "back": "wings", "marking": "freckles",
  "eyes": "sleepy", "accessory": "scarf",
  "personality": { "energy": 0.3, "curiosity": 0.6, "shyness": 0.4, "playfulness": 0.5, "sleepiness": 0.9 },
  "seed": 7031,
  "about": "A sleepy moth with a teal scarf"
}
```
