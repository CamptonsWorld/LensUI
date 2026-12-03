# Zen scene format

A Zen scene is a small 3D world of floating islands that Lens plays as your live wallpaper. Every scene is one short
text file in this format, so you can copy it, share it, or ask any AI you use to write one for you. Open
**Lens Studio › 3D scenes**, press **Paste scene**, and it's ready to try. **Set as live wallpaper** puts it on your
desktop, and the toast's **Undo** puts your old wallpaper back.

This page is the stable description of format `lens-scene/1`. It is written for people and for AI makers alike:
fields here won't change meaning within version 1, and new optional fields only ever get added with safe defaults.
Plan and history: [docs/plans/zen-creator.md](plans/zen-creator.md).

## For AI makers: the short version

- Reply with **one JSON object** (a Markdown code fence around it is fine). Nothing else is read.
- Set `"format": "lens-scene/1"`. Colours are `#rrggbb`. Numbers outside a range are clamped to it, and unknown
  fields are dropped, so a slightly wrong file still makes a scene.
- Keep it under 16 KB. Aim for 1 to 5 islands; the first island is the hero, the rest are smaller and around it.
- Art direction: calm, low-poly, flat-shaded, like a small diorama. Soft skies, gentle haze, one key light. No
  text, logos or real places. Pick colours that belong together (a sky and its haze, grass a little warmer in
  warm light). Night scenes: a dark sky, `stars` 0.6 to 1, a pale blue key light at 30 to 45 degrees.
- Lens draws everything itself from these numbers. There are no model files, images or links.

## A complete example

```json
{
  "format": "lens-scene/1",
  "name": "Floating isles",
  "seed": 7,
  "sky": { "top": "#5d8fd6", "horizon": "#f3d9b8", "bottom": "#a9c3e0", "stars": 0 },
  "sun": { "elevation": 24, "azimuth": 220, "color": "#fff1d6", "intensity": 1.6, "size": 1, "glow": 0.5, "visible": true },
  "ambient": 0.9,
  "fog": 0.35,
  "camera": { "distance": 34, "height": 7, "fov": 40, "orbit": 0.25, "sway": 0.4, "angle": 20 },
  "sea": { "visible": true, "color": "#e8eef7", "level": -24 },
  "clouds": { "count": 14, "color": "#ffffff", "size": 1, "speed": 0.4, "spread": 40, "low": -14, "high": 6 },
  "islands": [
    {
      "x": 0, "y": 0, "z": 0, "radius": 7, "depth": 1.2, "lumpy": 0.5,
      "grass": "#79b35c", "soil": "#8c6a4a", "rock": "#7d6b60", "snow": 0,
      "trees": { "count": 12, "style": "pine", "color": "#3f7d4c", "trunk": "#6b4a33", "size": 1 },
      "rocks": 4, "waterfall": true, "water": "#9fd6ff", "pond": true
    },
    {
      "x": -15, "y": 4, "z": -8, "radius": 3.4, "depth": 1.3, "lumpy": 0.5,
      "grass": "#79b35c", "soil": "#8c6a4a", "rock": "#7d6b60", "snow": 0,
      "trees": { "count": 4, "style": "round", "color": "#4f9a52", "trunk": "#6b4a33", "size": 1 },
      "rocks": 1, "waterfall": false, "water": "#9fd6ff", "pond": false
    }
  ],
  "particles": { "kind": "none", "count": 0, "color": "#ffffff" },
  "motion": { "speed": 1, "bob": 1 }
}
```

## Every field

Units: 1 unit is about the height of a tree. Angles are degrees. Anything missing takes the default shown.

### The scene

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `format` | `"lens-scene/1"` | | The version. A file with another value is refused. |
| `name` | up to 60 characters | `"Floating isles"` | Shown in Lens Studio. Plain words only. |
| `seed` | 0 to 2147483647 | `7` | Picks every random detail: rim shapes, where trees stand, cloud puffs. Same seed, same scene. |
| `ambient` | 0 to 2 | `0.9` | Fill light from the sky above and the sea below. Lower is moodier. |
| `fog` | 0 to 1 | `0.35` | Haze towards the horizon, in the `sky.horizon` colour. |

### `sky`

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `top` | colour | `#5d8fd6` | Straight up. |
| `horizon` | colour | `#f3d9b8` | At the horizon, and the colour of the haze. |
| `bottom` | colour | `#a9c3e0` | Below the horizon (seen when there is no sea). |
| `stars` | 0 to 1 | `0` | Stars in the upper sky. |

### `sun` (the key light: the sun by day, the moon by night)

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `elevation` | -30 to 90 | `24` | Height above the horizon. Low means long, warm light. |
| `azimuth` | 0 to 360 | `220` | Direction around the scene. |
| `color` | colour | `#fff1d6` | Light colour, and the disc's colour. |
| `intensity` | 0 to 4 | `1.6` | Brightness. |
| `size` | 0 to 3 | `1` | Size of the disc in the sky (0 hides the disc but keeps the light). |
| `glow` | 0 to 1 | `0.5` | Halo around the disc. |
| `visible` | true or false | `true` | Draw the disc and its glow. |

### `camera` (it drifts by itself; people can also drag to look around in Lens Studio)

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `distance` | 8 to 120 | `34` | How far from the middle of the islands. A portrait screen steps back on its own. |
| `height` | -30 to 60 | `7` | Above (or below) the middle of the islands. |
| `fov` | 20 to 75 | `40` | Field of view. Lower looks flatter and calmer. |
| `orbit` | -1 to 1 | `0.25` | Slow turn around the scene; 0 holds still, negative turns the other way. |
| `sway` | 0 to 1 | `0.4` | Gentle up-and-down drift. |
| `angle` | -360 to 360 | `20` | Where around the scene the camera starts. |

### `sea` (water or cloud far below)

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `visible` | true or false | `true` | Draw it. |
| `color` | colour | `#e8eef7` | A pale colour reads as a sea of cloud, a strong one as water. |
| `level` | -80 to 0 | `-24` | Height. Keep it below the lowest island tip. |

### `clouds`

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `count` | 0 to 40 | `14` | Cloud clusters, 3 to 6 puffs each. |
| `color` | colour | `#ffffff` | |
| `size` | 0.2 to 3 | `1` | Puff size. |
| `speed` | 0 to 2 | `0.4` | How fast they drift round the islands. |
| `spread` | 5 to 100 | `40` | How far out they reach. |
| `low`, `high` | -40 to 40 | `-14`, `6` | Height band. Clouds near the islands always float below them, and none cross the camera's path. |

### `islands` (up to 12; the first is the hero)

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `x`, `y`, `z` | -60 to 60 (y: -30 to 30) | `0` | Centre of the grassy top. y is up. |
| `radius` | 1 to 20 | `6` | Size of the top. |
| `depth` | 0.4 to 3 | `1.1` | How far the rocky underside hangs, times the radius. |
| `lumpy` | 0 to 1 | `0.5` | How uneven the rim and the top are. |
| `grass` | colour | `#79b35c` | The top. Sand, moss or stone work too. |
| `soil` | colour | `#8c6a4a` | The band just under the rim. |
| `rock` | colour | `#7d6b60` | The underside, darker towards the tip. |
| `snow` | 0 to 1 | `0` | Blends the top (and the leaves, half as much) to white. |
| `rocks` | 0 to 20 | `3` | Boulders near the rim. |
| `waterfall` | true or false | `false` | A thin waterfall off the rim. |
| `water` | colour | `#9fd6ff` | Waterfall and pond colour. |
| `pond` | true or false | `false` | A small pond on the top. |

`trees` inside an island:

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `count` | 0 to 40 | `8` | Trees on this island (fewer if they don't fit). |
| `style` | `pine`, `round`, `blossom`, `palm` | `pine` | Shape. |
| `color` | colour | `#3f7d4c` | Leaves. |
| `trunk` | colour | `#6b4a33` | Trunk. |
| `size` | 0.3 to 3 | `1` | Height. Each tree varies a little around it. |

### `particles` (something in the air)

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `kind` | `none`, `fireflies`, `petals`, `snow`, `dust` | `none` | Fireflies glow and blink; petals and snow fall; dust drifts. |
| `count` | 0 to 200 | `0` (60 when a kind is set) | How many. |
| `color` | colour | `#ffffff` | |

### `motion`

| Field | Range | Default | What it does |
| --- | --- | --- | --- |
| `speed` | 0 to 2 | `1` | Everything at once: clouds, water, particles, the camera. 0 is a still scene. |
| `bob` | 0 to 2 | `1` | How much the islands float up and down. |

## What Lens does with a scene

- **Never trusts it.** Every field is clamped or replaced by its default before anything is drawn.
- **Keeps your PC free.** The scene draws at up to 30 frames a second, lowers its resolution on a slower GPU, and
  stops completely while a maximised window, a full-screen app or a game covers your main screen, and on battery or
  battery saver (Settings › Appearance › Wallpaper). Side screens learn to pause on their own in a later update. With reduced motion on, it shows one still frame.
- **Leaves Windows alone.** The Windows wallpaper is never changed; turning the Lens wallpaper off shows it again.
