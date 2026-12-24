/**
 * The colours of a world (docs/plans/splat-worlds.md): eight tones for each kind of surface, once
 * under the Moon or the Sun and once in lamplight. They come from the world's own colours, or from
 * the look behind it, so a world always belongs to its sky.
 */
import { gamutMapOklch, hexToRgb, mixHue, oklabToOklch, oklchToOklab, sampleGradient, srgbToOklch, type Stop, type Vec3 } from "./color";
import { SURFACES, type Surface } from "./world-file";

/** Tones per surface, darkest first. */
export const PALETTE_TONES = 8;
/** Rows in the palette: every surface, then every surface again in lamplight. */
export const PALETTE_ROWS = SURFACES.length * 2;

export type Daylight = "night" | "dusk" | "day";

/** How a world is lit at each time of day. */
export const LIGHTS: Record<Daylight, { night: number; key: number; soft: number; lamps: [number, number]; sky: number }> = {
  // night: how far the colours lean to night. key: Moon or Sun. soft: light from all around.
  // lamps: how bright each group is. sky: how much of the look's brightness is kept behind it.
  night: { night: 1, key: 0.62, soft: 0.3, lamps: [1, 1], sky: 0.8 },
  dusk: { night: 0.4, key: 0.62, soft: 0.42, lamps: [0.6, 0.8], sky: 0.95 },
  day: { night: 0, key: 0.74, soft: 0.42, lamps: [0, 0.35], sky: 1 },
};

/** Which light suits a sky, from its average brightness (0 black, 1 white). */
export function daylightFor(brightness: number): Daylight {
  return brightness < 0.3 ? "night" : brightness < 0.52 ? "dusk" : "day";
}

/** Where on the look's gradient a surface takes its colour, and how light its lightest tone may be. */
const FROM_LOOK: Record<Surface, { at: number; lightest: number }> = {
  rock: { at: 0.3, lightest: 0.62 },
  grass: { at: 0.52, lightest: 0.72 },
  wall: { at: 0.74, lightest: 0.9 },
  roof: { at: 0.62, lightest: 0.76 },
  wood: { at: 0.4, lightest: 0.62 },
  water: { at: 0.58, lightest: 0.84 },
  light: { at: 1, lightest: 0.97 },
  pine: { at: 0.44, lightest: 0.58 },
  cloth: { at: 0.84, lightest: 0.82 },
  bloom: { at: 0.92, lightest: 0.9 },
  metal: { at: 0.22, lightest: 0.74 },
  snow: { at: 1, lightest: 0.96 },
};

const GREY = 0.02;

/** A colour with some of another's hue and strength mixed in; as light as it was. */
function tinted(colour: Vec3, by: Vec3, share: number): Vec3 {
  const a = oklchToOklab(colour);
  const b = oklchToOklab([colour[0], by[1], by[2]]);
  return oklabToOklch([colour[0], a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share]);
}

/**
 * The palette as RGBA, one row of `PALETTE_TONES` per surface: first in moonlight or sunlight, then in
 * lamplight. Shadows lean to the look's darkest colour and highlights to its lightest.
 */
export function worldPalette(o: { stops: Stop[]; own: Record<Surface, string> | null; lamp: string; night: number }): Uint8Array {
  const plain = { space: "oklab" as const, bias: 0, sharpness: 0 };
  const from = (at: number) => srgbToOklch(sampleGradient(o.stops, at, plain));
  const look = Array.from({ length: 33 }, (_, i) => from(i / 32));
  const most = (better: (a: Vec3, b: Vec3) => boolean) => look.reduce((a, b) => (better(b, a) ? b : a));
  const darkest = most((a, b) => a[0] < b[0]);
  const lightest = most((a, b) => a[0] > b[0]);
  const vivid = most((a, b) => a[1] > b[1]);
  const lamp = srgbToOklch(hexToRgb(o.lamp));
  // What shadows lean to. Under a black sky that is still a colour: blue if the look has no other.
  const shade: Vec3 = [darkest[0], Math.min(Math.max(darkest[1], 0.05 + 0.05 * o.night), 0.07 + 0.05 * o.night), darkest[1] > GREY ? darkest[2] : vivid[1] > GREY ? vivid[2] : 265];

  const out = new Uint8Array(PALETTE_TONES * PALETTE_ROWS * 4);
  SURFACES.forEach((surface, row) => {
    const base = o.own ? srgbToOklch(hexToRgb(o.own[surface])) : from(FROM_LOOK[surface].at);
    const hue = base[1] < 0.015 ? vivid[2] : base[2];
    // A grey look still gives its surfaces a little colour.
    const chroma = o.own ? base[1] * 0.86 : Math.max(base[1], Math.min(0.07, vivid[1] * 0.55));
    for (const inLamplight of [false, true]) {
      // A scene's own colour is its colour in good light, with a little room above it for a highlight.
      const brightest = o.own ? Math.min(FROM_LOOK[surface].lightest, base[0] + 0.2) : FROM_LOOK[surface].lightest;
      const top = surface === "light" ? FROM_LOOK.light.lightest : brightest * (1 - o.night * 0.12) + (inLamplight ? 0.1 : 0);
      for (let j = 0; j < PALETTE_TONES; j++) {
        const u = j / (PALETTE_TONES - 1);
        const L = 0.13 + (top - 0.13) * Math.pow(u, 0.92);
        let c = chroma * (0.45 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 0.74 + 0.12)));
        let h = hue;
        if (o.own) {
          // A little of the sky's colour in the shadows, and less in the light. The colour is mixed in,
          // not turned: red in front of a green sky gets duller, never orange. White takes the most,
          // so snow in the moonlight is blue and not grey.
          const pale = 1 - Math.min(1, base[1] / 0.08);
          [, c, h] = tinted([L, c, h], shade, (1 - u) * (0.3 + (0.15 + 0.35 * o.night) * pale));
          [, c, h] = tinted([L, c, h], lightest, u * u * 0.12);
        } else {
          h = mixHue(h, darkest[1] > GREY ? darkest[2] : h, (1 - u) * 0.45);
          h = mixHue(h, lightest[1] > GREY ? lightest[2] : h, u * u * 0.35);
        }
        if (inLamplight) {
          const lampChroma = lamp[1] * (0.5 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.15)));
          // A colour keeps some of itself in lamplight, so a red roof by a lamp is still red.
          [, c, h] = tinted([L, c, h], [L, lampChroma, mixHue(lamp[2], 35, (1 - u) * 0.55)], 0.55 + 0.27 * u);
        }
        const rgb = gamutMapOklch([Math.min(0.985, L), c, h]);
        const at = ((row + (inLamplight ? SURFACES.length : 0)) * PALETTE_TONES + j) * 4;
        out.set([Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255), 255], at);
      }
    }
  });
  return out;
}
