/**
 * The colours of a world (docs/plans/splat-worlds.md): eight tones for each kind of surface, once
 * under the Moon or the Sun and once in lamplight. They come from the world's own colours, or from
 * the look behind it, so a world always belongs to its sky.
 */
import { clamp, gamutMapOklch, hexToRgb, mixHue, oklabToOklch, oklchToOklab, rgbToHex, sampleGradient, srgbToOklch, type Stop, type Vec3 } from "./color";
import { SURFACES, type Surface } from "./world-file";
import { WEATHER_ROWS } from "./world-weather";

/** Tones per surface, darkest first. */
export const PALETTE_TONES = 8;
/** Rows in the palette: every surface and what grass and trees wear in some weathers, then all of them
 *  again in lamplight. */
export const LAMPLIT_ROWS = SURFACES.length + WEATHER_ROWS;
export const PALETTE_ROWS = LAMPLIT_ROWS * 2;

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

/** The colour of mist in front of a look: one of the look's lighter ones, nearly grey, as light as the hour. */
export function mistColour(stops: Stop[], night: number): Vec3 {
  const [, c, h] = srgbToOklch(sampleGradient(stops, 0.8, { space: "oklab", bias: 0, sharpness: 0 }));
  return gamutMapOklch([0.88 - 0.4 * night, Math.min(c, 0.045), h]);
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
/** The same for the rows that only weather uses (world-weather.ts): grass, then three colours for trees. */
const WEATHER_FROM_LOOK = [
  { at: 0.56, lightest: 0.76 },
  { at: 0.84, lightest: 0.86 },
  { at: 0.96, lightest: 0.92 },
  { at: 0.72, lightest: 0.84 },
];

const GREY = 0.02;

/** A colour with some of another's hue and strength mixed in; as light as it was. */
function tinted(colour: Vec3, by: Vec3, share: number): Vec3 {
  const a = oklchToOklab(colour);
  const b = oklchToOklab([colour[0], by[1], by[2]]);
  return oklabToOklch([colour[0], a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share]);
}

/** What the colours of a sky turn to at each time of day: how light one is that was `l`, and the strength
 *  and hue it leans to. */
const SKIES: Record<Daylight, { light(l: number): number; lean(l: number): [number, number] }> = {
  night: { light: (l) => 0.12 + 0.34 * l ** 1.7, lean: (l) => [0.085 - 0.03 * l, 268] },
  dusk: { light: (l) => 0.24 + 0.58 * l, lean: (l) => [0.11, mixHue(300, 55, clamp((l - 0.25) * 1.9, 0, 1))] },
  day: { light: (l) => 0.6 + 0.37 * l ** 0.8, lean: (l) => [0.115 - 0.09 * l, 245] },
};
/** The last colour of a look is its brightest light, often a sun. By night it is the Moon: this much lighter. */
const MOONLIGHT = 0.24;

/** The colours of a sky at another time of day and under a haze: `haze` is a strength, a hue and how much
 *  of it there is. Null leaves that out. */
export function skyColours(stops: Stop[], to: Daylight | null, haze: [number, number, number] | null): Stop[] {
  return stops.map((stop, i) => {
    let colour = srgbToOklch(hexToRgb(stop.color));
    if (to) {
      const [was, c, h] = colour;
      const l = SKIES[to].light(was) + (to === "night" && i > 2 && i === stops.length - 1 ? MOONLIGHT : 0);
      const [strength, hue] = SKIES[to].lean(was);
      // Something of the sky's own colour stays. The more it differs from the new one the less, or the
      // two would mix to grey.
      const apart = (1 - Math.cos(((h - hue) * Math.PI) / 180)) / 2;
      colour = tinted([l, c, h], [l, strength, hue], 0.76 + 0.22 * apart);
    }
    if (haze) colour = tinted(colour, [colour[0], haze[0], haze[1]], haze[2]);
    return { ...stop, color: rgbToHex(gamutMapOklch(colour)) };
  });
}

/**
 * The palette as RGBA, one row of `PALETTE_TONES` per surface: first in moonlight or sunlight, then in
 * lamplight. Shadows lean to the look's darkest colour and highlights to its lightest. `season` holds
 * the colours of the rows that only weather uses, for a world with colours of its own.
 */
export function worldPalette(o: { stops: Stop[]; own: Record<Surface, string> | null; season?: string[] | null; lamp: string; night: number }): Uint8Array {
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
  const rows = [
    ...SURFACES.map((surface) => ({ ...FROM_LOOK[surface], own: o.own?.[surface] })),
    ...WEATHER_FROM_LOOK.map((share, i) => ({ ...share, own: o.own ? (o.season?.[i] ?? o.own.grass) : undefined })),
  ];
  rows.forEach(({ at: share, lightest: lightestTone, own }, row) => {
    const base = own ? srgbToOklch(hexToRgb(own)) : from(share);
    const hue = base[1] < 0.015 ? vivid[2] : base[2];
    // A grey look still gives its surfaces a little colour.
    const chroma = own ? base[1] * 0.86 : Math.max(base[1], Math.min(0.07, vivid[1] * 0.55));
    for (const inLamplight of [false, true]) {
      // A scene's own colour is its colour in good light, with a little room above it for a highlight.
      const brightest = own ? Math.min(lightestTone, base[0] + 0.2) : lightestTone;
      const top = SURFACES[row] === "light" ? lightestTone : brightest * (1 - o.night * 0.12) + (inLamplight ? 0.1 : 0);
      for (let j = 0; j < PALETTE_TONES; j++) {
        const u = j / (PALETTE_TONES - 1);
        const L = 0.13 + (top - 0.13) * Math.pow(u, 0.92);
        let c = chroma * (0.45 + 0.6 * Math.sin(Math.PI * Math.min(1, u * 0.74 + 0.12)));
        let h = hue;
        if (own) {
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
        const at = ((row + (inLamplight ? LAMPLIT_ROWS : 0)) * PALETTE_TONES + j) * 4;
        out.set([Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255), 255], at);
      }
    }
  });
  return out;
}
