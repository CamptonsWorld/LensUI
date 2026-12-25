// Lens Buddy: the looks. A look is two choices: what the Buddy is made of, and its colours.
//
//   Made of   glass (a cloud of colour floating inside it), matte, clay (soft and lit), chrome,
//             hologram (see-through, with scan lines) and line (only its outline, drawn in light).
//             Three are drawn by hand (render/byHand.ts): cartoon (flat colour in a bold line), pencil
//             (coloured strokes on paper, chalk on a dark desktop) and pixel (big squares).
//   Colours   ten sets of six hues. "lens" is the Lens cloud itself, hue for hue what the orb shows
//             (src/styles/lens-cloud.css); "accent" is built around the person's accent colour; "mono"
//             has no colour at all. An eleventh, "own", is six the person picked (src/buddy/own.ts).
//
// The ready-made looks (LOOKS) are named pairs of the two. Nebula is the Lens look: the logo's
// rainbow nebula inside dark glass with a silver rim, as if the Lens orb had grown a body. On light
// themes the same nebula sits in frosted glass. Obsidian is matte and monochrome, for a desktop with
// no colour in it at all.
//
// A look changes colour and material only. It never moves or reshapes anything (IDENTITY §3.1).
import type { BuddyEyes, BuddyMaterial, BuddyPalette, OwnColours, WearColour } from "./types";

/** Red, green, blue, each 0…1. */
export type RGB = readonly [number, number, number];

/** h in degrees, s and l in percent, as CSS writes hsl(). */
export function hsl(h: number, s: number, l: number): RGB {
  const sat = s / 100, lig = l / 100;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return lig - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/**
 * "#rgb", "#rrggbb", "rgb(r g b)", "rgb(r, g, b)" or "color(srgb r g b)" (how a browser reports a
 * mixed colour) to RGB, or null when it is none of those.
 */
export function parseColour(text: string): RGB | null {
  const t = text.trim();
  const srgb = /^color\(\s*srgb\s+(-?\d*\.?\d+(?:e-?\d+)?)\s+(-?\d*\.?\d+(?:e-?\d+)?)\s+(-?\d*\.?\d+(?:e-?\d+)?)/i.exec(t);
  if (srgb) {
    const unit = (v: string) => Math.min(1, Math.max(0, Number(v)));
    return [unit(srgb[1]), unit(srgb[2]), unit(srgb[3])];
  }
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, "$&$&") : hex[1];
    return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(t);
  if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255];
  return null;
}

const lerp = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const grey = (v: number): RGB => [v, v, v];

/** How bright a colour reads, 0…1 (the weights WCAG uses, on the encoded values: close enough for picking ink). */
export const brightness = (c: RGB): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** How far a colour is from grey, 0…1. */
export const colourfulness = (c: RGB): number => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]);

/** One blob of the Lens cloud, in the numbers src/styles/lens-cloud.css gives it. */
export interface CloudBlob {
  /** h in degrees, s and l in percent. */
  hsl: readonly [number, number, number];
  /** Where it rests, from the middle of the lens, in percent of the lens's width (+x right, +y down). */
  seat: readonly [number, number];
  /** Where it drifts from and to, in percent of its own size (half the lens's width). */
  from: readonly [number, number];
  to: readonly [number, number];
  /** How much it grows on the way. */
  grow: readonly [number, number];
  /** Seconds to drift one way. It then drifts back. */
  loop: number;
}

/**
 * The Lens cloud, blob by blob, in the order lens-cloud.css paints it: red, gold, green, cyan, violet,
 * magenta. A test keeps the hues, seats and loops equal to that file, so the Buddy and the orb can
 * never drift apart.
 */
export const LENS_CLOUD_BLOBS: readonly CloudBlob[] = [
  { hsl: [0, 95, 60], seat: [14, 0], from: [-22, -18], to: [14, 8], grow: [0.9, 1.2], loop: 7 },
  { hsl: [45, 95, 58], seat: [8, 14], from: [20, -16], to: [-10, 18], grow: [1.15, 0.88], loop: 11 },
  { hsl: [140, 90, 52], seat: [-8, 14], from: [-14, 22], to: [18, -12], grow: [0.95, 1.25], loop: 13 },
  { hsl: [195, 95, 58], seat: [-16, 0], from: [22, 18], to: [-20, -8], grow: [1.05, 0.85], loop: 9 },
  { hsl: [255, 95, 66], seat: [-8, -14], from: [0, -24], to: [-4, 20], grow: [1.2, 0.9], loop: 12 },
  { hsl: [306, 95, 62], seat: [8, -14], from: [-6, 6], to: [8, -10], grow: [0.85, 1.1], loop: 8 },
];

/** h in degrees, s and l in percent. */
export type HSL = readonly [number, number, number];
export const LENS_CLOUD_HSL: readonly HSL[] = LENS_CLOUD_BLOBS.map((b) => b.hsl);
export const LENS_CLOUD: readonly RGB[] = LENS_CLOUD_HSL.map(([h, s, l]) => hsl(h, s, l));
export const LENS_CLOUD_LOOPS: readonly number[] = LENS_CLOUD_BLOBS.map((b) => b.loop);

/** The whole cloud leans a few degrees of hue one way, then the other (`lc-hue` in lens-cloud.css). */
const HUE_SWAY_DEG = 12;
const HUE_SWAY_S = 17;
/**
 * A blob's colour has faded out this far from its middle, in lens radii: 62 % of the way to the
 * corner of a square one radius wide.
 */
const BLOB_REACH = 0.62 * Math.SQRT1_2;

export interface CloudBlobNow {
  /** Middle of the blob, in lens radii from the middle of the lens (+x right, +y down). */
  x: number;
  y: number;
  /** How far its colour reaches, in lens radii. */
  reach: number;
  colour: RGB;
}

/**
 * Where every blob is after `seconds` of billowing. The same paths the orb's CSS runs: each blob
 * eases out along its own line and back, on a loop of its own length, so it is most of a day before
 * all six line up again. It drifts and breathes. It never spins. `hues` recolours the six blobs for
 * another set of colours; the paths are always the Lens cloud's.
 */
export function cloudAt(seconds: number, hues: readonly HSL[] = LENS_CLOUD_HSL): CloudBlobNow[] {
  const sway = -HUE_SWAY_DEG * Math.cos((Math.PI * seconds) / HUE_SWAY_S);
  return LENS_CLOUD_BLOBS.map((b, i) => {
    const [h, sat, lig] = hues[i] ?? b.hsl;
    const u = 0.5 - 0.5 * Math.cos((Math.PI * seconds) / b.loop);
    const dx = b.from[0] + (b.to[0] - b.from[0]) * u;
    const dy = b.from[1] + (b.to[1] - b.from[1]) * u;
    const grow = b.grow[0] + (b.grow[1] - b.grow[0]) * u;
    return {
      // A blob is half the lens wide, so its own percent is worth half as much of the lens.
      x: (b.seat[0] + dx * 0.5) / 50,
      y: (b.seat[1] + dy * 0.5) / 50,
      reach: BLOB_REACH * grow,
      colour: hsl((h + sway + 360) % 360, sat, lig),
    };
  });
}

/** The dark the nebula floats in, and the logo's silver. */
export const LENS_BLACK: RGB = [5 / 255, 5 / 255, 7 / 255];
export const LENS_SILVER: RGB = [232 / 255, 233 / 255, 238 / 255];


/** RGB back to h (degrees), s and l (percent). */
export function toHsl(c: RGB): HSL {
  const max = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]);
  const l = (max + min) / 2, d = max - min;
  if (d < 1e-6) return [0, 0, l * 100];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
  return [h * 60, Math.min(100, s * 100), l * 100];
}

// ── The colours ────────────────────────────────────────────────────────────────────────────────

export interface PaletteCopy {
  label: string;
  line: string;
}

export const PALETTE_COPY: Record<BuddyPalette, PaletteCopy> = {
  lens: { label: "Lens", line: "The Lens cloud: every colour." },
  aurora: { label: "Aurora", line: "Greens into violet." },
  tide: { label: "Tide", line: "Deep water blues." },
  dusk: { label: "Dusk", line: "Indigo into pink." },
  rose: { label: "Rose", line: "Pinks and peach." },
  ember: { label: "Ember", line: "Reds and oranges." },
  gold: { label: "Gold", line: "Warm ambers." },
  moss: { label: "Moss", line: "Greens and lime." },
  mono: { label: "Mono", line: "No colour at all." },
  accent: { label: "Accent", line: "Your accent colour, from Settings." },
  own: { label: "Your own", line: "Six colours you picked." },
};

const row = (hues: readonly number[], s: number, l: number): readonly HSL[] => hues.map((h) => [h, s, l] as const);

/** Six hues for each set, in the order the cloud's blobs wear them. */
const PALETTE_HUES: Record<Exclude<BuddyPalette, "lens" | "accent" | "own">, readonly HSL[]> = {
  aurora: [[158, 88, 54], [176, 86, 52], [132, 80, 54], [196, 92, 58], [268, 90, 68], [288, 84, 66]],
  tide: row([200, 186, 172, 214, 228, 244], 92, 60),
  dusk: row([322, 338, 286, 232, 250, 268], 90, 66),
  rose: row([346, 10, 24, 300, 322, 334], 92, 70),
  ember: row([4, 18, 34, 46, 352, 338], 96, 58),
  gold: row([36, 44, 52, 28, 40, 48], 96, 60),
  moss: row([96, 76, 58, 122, 144, 162], 78, 52),
  mono: [[0, 0, 78], [0, 0, 62], [0, 0, 70], [0, 0, 86], [0, 0, 94], [0, 0, 82]],
};

/** An accent with less spread than this between its channels is a grey: it has no hue to build on. */
const ACCENT_GREY = 0.08;
/** How much of its light the grey cloud keeps in dark glass. */
const MIST = 0.64;

/**
 * The person's own six as the cloud's blobs wear them. They are kept with the main colour first, and
 * the cloud keeps it last: the ring of blobs is the same one, walked the other way.
 */
const ownHues = (own: OwnColours): readonly HSL[] => own.map((c) => toHsl(parseColour(c) ?? grey(0.6))).reverse();

/** The six hues of a set. `accent` is the person's accent as the theme resolved it, `own` their own six. */
export function paletteHues(palette: BuddyPalette, accent: RGB = [0.98, 0.98, 0.98], own: OwnColours | null = null): readonly HSL[] {
  if (palette === "own") return own ? ownHues(own) : LENS_CLOUD_HSL;
  if (palette === "lens") return LENS_CLOUD_HSL;
  if (palette !== "accent") return PALETTE_HUES[palette];
  // A white, black or grey accent shows no colour at all, exactly as it does on a switch.
  if (colourfulness(accent) < ACCENT_GREY) return PALETTE_HUES.mono;
  const [h, s, l] = toHsl(accent);
  const sat = Math.max(62, Math.min(96, s)), lig = Math.max(50, Math.min(68, l));
  return [-22, -10, 8, 20, 0, 0].map((turn, i) => [(h + turn + 360) % 360, sat, lig + (i === 4 ? 0 : i === 5 ? 6 : 0)] as const);
}

/**
 * The four colours a solid Buddy wears from crown to chest. The fifth and sixth blobs sit at the top
 * of the cloud and the third and fourth lower down, so a solid look runs through the set the same
 * way the glass one does. For "accent" the crown and the face are the accent itself.
 */
export function paletteStops(palette: BuddyPalette, accent: RGB = [0.98, 0.98, 0.98], own: OwnColours | null = null): readonly [RGB, RGB, RGB, RGB] {
  const hues = paletteHues(palette, accent, own);
  const at = (i: number): RGB => hsl(hues[i][0], hues[i][1], hues[i][2]);
  if (palette === "accent") return [accent, accent, accent, accent];
  return [at(4), at(5), at(3), at(2)];
}

// ── The paint ──────────────────────────────────────────────────────────────────────────────────

/** Everything the renderer needs to know about a look. */
export interface LookPaint {
  /** 0…1: how much of the nebula shows. */
  nebula: number;
  /** The six hues of the nebula. */
  hues: readonly HSL[];
  /** The body's own colour at the crown, the face, the throat and the chest. */
  tint: readonly [RGB, RGB, RGB, RGB];
  rim: RGB;
  /** 0…1: how strongly the edge catches the light. */
  rimStrength: number;
  eye: RGB;
  halo: RGB;
  /** 0…1: how much light the eyes throw on the face. */
  haloStrength: number;
  /** How softly the outline melts into what is behind it: small is crisp, large is soft. */
  edge: number;
  /** A few small stars in the nebula. */
  stars: number;
  /** 0…1: a mirror finish. */
  chrome: number;
  /** 0…1: see-through, with scan lines. */
  holo: number;
  /** 0…1: only the outline is drawn. Over 1: that outline that much wider, round a solid figure. */
  line: number;
  /** 0…1: light and shade in two flat steps, the way a cartoon is coloured. */
  cel: number;
  /** 0…1: pencil strokes on paper in place of flat colour, drawn again a few times a second. */
  pencil: number;
  /** The line goes round its hair and what it wears as well. */
  inked: boolean;
  /** 0…1: a small white light in each eye. */
  glint: number;
  /** How many squares it is drawn in to one block unit (render/layout.ts), or 0 for as fine as the screen. */
  squares: number;
  /** How many pictures a second it is drawn, or 0 for as many as the screen shows: a sketch and an old game move in steps. */
  fps: number;
  /** What it wears is all in one colour, whatever colours the person gave each thing (a contrast theme). */
  plain: boolean;
  /** 0…1: a soft highlight where the light lands. */
  gloss: number;
  /** 0…1: soft light from the upper left that this material always has (added to the Shading knob). */
  shade: number;
  /** What it wears: the main colour, the metal, the dark parts and the parts that glow. */
  wear: readonly [RGB, RGB, RGB, RGB];
  /** The few colours a thing has whatever the look: white cloth, wood and leaves. A look with no colour in it has none here either. */
  natural: readonly [RGB, RGB, RGB];
  /** Hair: its colour, and how much of that colour covers the body's own (0…1). */
  hair: RGB;
  hairCover: number;
  /** The pool of light (dark themes) or shadow (light themes) under its feet, and how strong it is. */
  floor: RGB;
  floorStrength: number;
}

/** The looks that are drawn by hand (render/byHand.ts): in flat colour, with a colour for its hair and one for its clothes. */
export const drawnByHand = (material: BuddyMaterial): boolean => material === "cartoon" || material === "pencil" || material === "pixel";
/** The size of the pixel look's squares: a head about this many tall, times 0.4. */
const PIXEL_SQUARES = 60;
/** Which of a set's six the looks that are drawn by hand put on what it wears: one that is not the body's own. */
const SECOND: Record<Exclude<BuddyPalette, "accent" | "own">, number> = { lens: 1, aurora: 1, tide: 1, dusk: 1, rose: 2, ember: 3, gold: 3, moss: 2, mono: 0 };

const WHITE: RGB = [1, 1, 1];
const BLACK: RGB = [0, 0, 0];
const INK: RGB = [0.09, 0.09, 0.11];

/**
 * A colour a person picked, far enough from the desktop to be seen on it: black lifts off a dark one
 * and white comes down on a pale one. A look that is only a line or a glow needs to stand further off,
 * and so does white with no shading to show its shape. Everything in between is left as it was picked.
 */
function stands(c: RGB, light: boolean, material: BuddyMaterial): RGB {
  const b = brightness(c);
  // A line in ink shows where a white one ends.
  if (light && (material === "cartoon" || material === "pixel")) return c;
  const thin = material === "line" || material === "hologram";
  if (light) {
    // A pale pink on a pale page is seen by its pink; a white needs to be a grey.
    const most = thin ? 0.56 : material === "matte" ? Math.min(0.9, 0.7 + colourfulness(c) * 1.2) : 0.9;
    return b > most ? lerp(c, BLACK, 1 - most / b) : c;
  }
  const least = thin ? 0.42 : 0.2;
  return b < least ? lerp(c, WHITE, (least - b) / (1 - b)) : c;
}

/** Eyes that can be seen on a face of this colour: lit ones on a dark face, ink on a pale one (ink throws no light). */
function eyesOn(face: RGB, halo: RGB, strength: number): Pick<LookPaint, "eye" | "halo" | "haloStrength"> {
  return brightness(face) > 0.6 ? { eye: INK, halo: BLACK, haloStrength: 0 } : { eye: WHITE, halo, haloStrength: strength };
}

/** What a look is painted from. Two styles with these the same are painted the same. */
export interface PaintedFrom {
  material: BuddyMaterial;
  palette: BuddyPalette;
  own?: OwnColours | null;
  hairColour?: WearColour;
}
export const samePaint = (a: PaintedFrom, b: PaintedFrom): boolean =>
  a.material === b.material && a.palette === b.palette && a.own === b.own && a.hairColour === b.hairColour;

/** Hair in a colour of its own: what grows on heads, and what comes out of a bottle. */
export const HAIR_COLOUR: Record<Exclude<WearColour, "look">, RGB> = {
  ink: [0.085, 0.08, 0.095], silver: [0.62, 0.635, 0.67], snow: [0.93, 0.935, 0.95], brown: [0.33, 0.2, 0.125], red: [0.62, 0.13, 0.12], orange: [0.83, 0.41, 0.15],
  gold: [0.9, 0.73, 0.4], green: [0.25, 0.62, 0.4], blue: [0.2, 0.42, 0.92], violet: [0.47, 0.3, 0.86], pink: [0.95, 0.46, 0.69],
};
/** How much of the body's own colour hair of its own colour covers: nearly all of it, with a little of what it is made of left. */
const OWN_HAIR_COVER = 0.9;

/**
 * The paint for a look. `light` is the theme's scheme; `accent` is the person's accent as the theme
 * resolved it (`--lens-accent-ui`), used by the "accent" colours only.
 */
export function paintFor(look: PaintedFrom, light: boolean, accent: RGB = grey(0.98)): LookPaint {
  const { material, palette, own = null, hairColour = "look" } = look;
  const theirs = palette === "own" && own !== null;
  const hues = theirs && !light ? paletteHues(palette, accent, own).map(([h, s, l]) => [h, s, Math.max(l, 14)] as const) : paletteHues(palette, accent, own);
  const stops = theirs ? (paletteStops(palette, accent, own).map((c) => stands(c, light, material)) as unknown as ReturnType<typeof paletteStops>) : paletteStops(palette, accent, own);
  const mono = palette === "mono" || (palette === "accent" && colourfulness(accent) < ACCENT_GREY);
  // The one colour that stands for the set: what it wears takes it, and so do the line and the hologram.
  const key: RGB = mono ? (light ? grey(0.3) : LENS_SILVER) : palette === "accent" ? accent : stops[1];
  const wear: LookPaint["wear"] = [
    mono ? (light ? grey(0.34) : grey(0.86)) : light ? lerp(key, BLACK, 0.08) : lerp(key, WHITE, 0.08),
    light ? grey(0.66) : LENS_SILVER,
    light ? grey(0.17) : grey(0.11),
    mono ? WHITE : lerp(key, WHITE, 0.55),
  ];
  const natural: LookPaint["natural"] = mono
    ? [grey(light ? 0.96 : 0.93), grey(light ? 0.46 : 0.4), grey(light ? 0.56 : 0.52)]
    : [[0.95, 0.955, 0.97], [0.6, 0.41, 0.26], [0.3, 0.6, 0.34]];
  const base = {
    hues, stars: 0, chrome: 0, holo: 0, line: 0, cel: 0, pencil: 0, inked: false, glint: 0, squares: 0, fps: 0, plain: false, gloss: 0, shade: 0, wear, natural,
    // Dark hair on a pale desktop; on a dark one it has to be seen against black, so it keeps its colour.
    hair: hairColour !== "look" ? HAIR_COLOUR[hairColour] : mono ? grey(light ? 0.28 : 0.5) : lerp(stops[0], BLACK, light ? 0.42 : 0.38),
    hairCover: hairColour !== "look" ? OWN_HAIR_COVER : light ? 0.62 : 0.56,
    floor: light ? BLACK : mono ? LENS_SILVER : lerp(key, WHITE, 0.25),
    floorStrength: light ? 0.14 : 0.2,
  };

  if (material === "glass") {
    // The two colours over the face, when the person picked them: a pale one needs eyes in ink.
    const pale = theirs && (brightness(stops[0]) + brightness(stops[1])) / 2 > (light ? 0.66 : 0.86);
    return light
      ? {
          ...base, nebula: 1,
          tint: [[0.9, 0.905, 0.925], [0.915, 0.92, 0.94], [0.93, 0.935, 0.95], [0.945, 0.95, 0.96]],
          rim: WHITE, rimStrength: 0.7,
          // A grey cloud in frosted glass leaves the face pale, so the eyes turn to ink there.
          ...(mono || pale ? { eye: INK, halo: BLACK, haloStrength: 0 } : { eye: WHITE, halo: [1, 0.98, 0.95] as RGB, haloStrength: 0.9 }),
          edge: 0.26,
        }
      : {
          ...base, nebula: 1, stars: 1,
          // Grey light on grey light is white, and so are the eyes. A darker mist leaves them to be seen, also in the middle of a dance.
          ...(mono ? { hues: hues.map(([h, s, l]) => [h, s, l * MIST] as const) } : null),
          tint: [LENS_BLACK, LENS_BLACK, LENS_BLACK, LENS_BLACK],
          rim: LENS_SILVER, rimStrength: 0.85,
          ...(pale ? { eye: INK, halo: BLACK, haloStrength: 0 } : { eye: WHITE, halo: [0.9, 0.93, 1] as RGB, haloStrength: 0.62 }),
          edge: 0.05,
        };
  }

  // A solid body (matte, clay, metal) is one colour from the neck down, lighter or darker by a step,
  // with the set's first hue only touching the crown. At full spread a solid body read as a head, a
  // chest and legs of three different things, and two far-apart hues mixed in a line met in grey.
  // Where the person picked the crown's colour themselves, it is there to be seen.
  const crown = palette === "own" ? 0.2 : 0.7;
  const solid = [lerp(stops[0], stops[1], crown), stops[1], stops[1], stops[1]] as unknown as typeof stops;

  if (material === "matte" || material === "clay") {
    const clay = material === "clay";
    const stops_ = solid;
    let tint: [RGB, RGB, RGB, RGB];
    if (mono) {
      tint = clay
        ? light ? [grey(0.9), grey(0.94), grey(0.97), grey(0.99)] : [grey(0.8), grey(0.86), grey(0.9), grey(0.7)]
        : light ? [grey(0.7), grey(0.77), grey(0.8), grey(0.72)] : [grey(0.3), grey(0.235), grey(0.175), grey(0.12)];
    } else if (clay) {
      tint = light
        ? [lerp(stops_[0], WHITE, 0.3), lerp(stops_[1], WHITE, 0.4), lerp(stops_[2], WHITE, 0.45), lerp(stops_[3], WHITE, 0.4)]
        : [lerp(stops_[0], WHITE, 0.06), lerp(stops_[1], WHITE, 0.14), lerp(stops_[2], WHITE, 0.16), lerp(stops_[3], BLACK, 0.12)];
    } else if (light) {
      // One soft step lighter than the colour, head to toe: a darker, stronger head over a pale body
      // read as two figures stacked on a light page.
      tint = [lerp(stops_[0], WHITE, 0.22), lerp(stops_[1], WHITE, 0.28), lerp(stops_[2], WHITE, 0.36), lerp(stops_[3], WHITE, 0.36)];
    } else {
      // A pale colour at full strength glares on a dark desktop, so it is turned down a step.
      const pale = brightness(stops[1]) > 0.82;
      const dim = (c: RGB): RGB => (pale ? lerp(c, BLACK, 0.2) : c);
      tint = [
        dim(lerp(stops_[0], BLACK, 0.4)), dim(lerp(stops_[1], BLACK, 0.3)),
        dim(lerp(stops_[2], WHITE, 0.12)), dim(lerp(stops_[3], BLACK, 0.38)),
      ];
    }
    const face = tint[1];
    const bright = brightness(face) > 0.6;
    return {
      ...base, nebula: 0, tint,
      rim: mono ? (light ? WHITE : LENS_SILVER) : light ? WHITE : lerp(key, WHITE, 0.7),
      rimStrength: clay ? 0.3 : mono ? 0.5 : light ? 0.25 : 0.6,
      ...eyesOn(face, mono ? [0.92, 0.94, 1] : lerp(key, WHITE, 0.8), mono ? 0.55 : light ? 0.8 : 0.7),
      edge: clay ? (light ? 0.12 : 0.07) : mono ? (light ? 0.16 : 0.06) : light ? 0.24 : 0.06,
      gloss: clay ? 0.55 : 0,
      shade: clay ? 0.8 : 0,
      // Ink eyes on a pale body: what it wears keeps to ink and silver too.
      wear: bright && mono ? [grey(0.3), grey(0.62), grey(0.16), WHITE] : wear,
    };
  }

  if (material === "chrome") {
    // The tint is what the mirror shows: the edge of the sky, the sky, the horizon and the ground.
    const tint: [RGB, RGB, RGB, RGB] = mono
      ? [grey(0.62), grey(0.97), grey(0.5), grey(0.1)]
      : [lerp(solid[0], WHITE, 0.2), lerp(solid[1], WHITE, 0.78), lerp(solid[2], BLACK, 0.3), lerp(solid[3], BLACK, 0.8)];
    return {
      ...base, nebula: 0, tint, chrome: 1, gloss: 0.9, shade: 0.25,
      rim: WHITE, rimStrength: 0.75,
      // A polished face is bright whatever the theme, so the eyes are ink on it.
      eye: INK, halo: BLACK, haloStrength: 0,
      edge: light ? 0.08 : 0.05,
    };
  }

  if (material === "hologram") {
    const body = light ? lerp(key, BLACK, mono ? 0 : 0.28) : lerp(key, WHITE, mono ? 0 : 0.12);
    return {
      ...base, nebula: mono ? 0 : 0.45, holo: 1,
      tint: [lerp(body, light ? BLACK : WHITE, 0.2), body, body, lerp(body, light ? WHITE : BLACK, 0.3)],
      rim: light ? lerp(key, BLACK, 0.2) : lerp(key, WHITE, 0.55), rimStrength: 1,
      ...(light ? { eye: INK, halo: BLACK, haloStrength: 0 } : { eye: WHITE, halo: lerp(key, WHITE, 0.4), haloStrength: 0.9 }),
      edge: 0.1,
    };
  }

  if (drawnByHand(material)) {
    // One colour from head to toe, and what it wears in another of the set, so a hat is told from the
    // head it is on. With no colour at all, a white figure in a black hat. The person's own three are
    // the body's, the hair's and the clothes', as they picked them.
    const pencil = material === "pencil", chalk = pencil && !light;
    // Paint and pencils are not lit from behind: the sets' colours, a little quieter.
    const quiet = ([h, s, l]: HSL): RGB => hsl(h, s * 0.86, l + 3);
    const set = palette === "accent" || theirs ? null : { body: quiet(hues[5]), other: quiet(hues[SECOND[palette === "own" ? "lens" : palette]]) };
    const body = mono ? grey(chalk ? 0.72 : pencil ? 0.5 : 0.95) : lerp(set?.body ?? stops[1], WHITE, chalk ? 0.04 : pencil || theirs ? 0 : 0.08);
    const ink: RGB = mono ? grey(chalk ? 0.86 : pencil ? 0.2 : 0.07) : chalk ? lerp(body, WHITE, 0.4) : lerp(body, BLACK, pencil ? 0.5 : light ? 0.84 : 0.7);
    const other: RGB = mono ? grey(chalk ? 0.97 : 0.26) : set?.other ?? (theirs ? stops[2] : lerp(accent, WHITE, 0.72));
    return {
      ...base, nebula: 0, cel: 1, pencil: pencil ? 1 : 0, inked: material !== "pixel",
      line: pencil ? 1.05 : material === "cartoon" ? 1.4 : 0,
      squares: material === "pixel" ? PIXEL_SQUARES : 0,
      fps: pencil ? 12 : material === "pixel" ? 15 : 0,
      tint: [body, body, body, body],
      rim: ink, rimStrength: 0,
      ...(chalk || (!pencil && brightness(body) < 0.34) ? { eye: WHITE, glint: 0 } : { eye: pencil ? lerp(ink, BLACK, 0.3) : ink, glint: pencil ? 0 : 1 }),
      halo: BLACK, haloStrength: 0,
      edge: 0.02, gloss: pencil ? 0 : 0.8, shade: pencil ? 0 : 0.85,
      wear: [other, grey(chalk ? 0.6 : 0.78), grey(chalk ? 0.5 : 0.2), mono ? WHITE : lerp(other, WHITE, 0.6)],
      hair: hairColour !== "look" ? base.hair : mono ? grey(chalk ? 0.6 : 0.16) : lerp(stops[0], BLACK, chalk || theirs ? 0 : 0.4), hairCover: 1,
    };
  }

  // Line: only the outline, in light on a dark desktop and in ink on a pale one.
  const stroke = light ? (mono ? INK : lerp(key, BLACK, 0.3)) : mono ? LENS_SILVER : lerp(key, WHITE, 0.3);
  const fill = light ? lerp(stroke, WHITE, 0.8) : lerp(stroke, BLACK, 0.82);
  return {
    ...base, nebula: 0, line: 1,
    tint: [fill, fill, fill, fill],
    rim: stroke, rimStrength: 1,
    eye: light ? stroke : WHITE, halo: stroke, haloStrength: light ? 0 : 0.75,
    edge: 0.05,
  };
}

/** The colours a Windows contrast theme draws everything in: the page, the words on it, and what is picked. */
export interface ContrastColours {
  back: RGB;
  text: RGB;
  mark: RGB;
}

/**
 * The figure in a contrast theme's colours, whatever look it has on: the page's colour inside a wide
 * line in the colour of words, with its eyes and its hair in that colour too, and what it wears in
 * the colour of things that are picked. Nothing about it is told by a glow, a tint or a soft edge.
 */
export function contrastPaint({ back, text, mark }: ContrastColours): LookPaint {
  const pale = brightness(back) > 0.5;
  return {
    nebula: 0, hues: PALETTE_HUES.mono, stars: 0, chrome: 0, holo: 0, line: 1.6, cel: 0, pencil: 0, inked: false, glint: 0, squares: 0, fps: 0, plain: true, gloss: 0, shade: 0,
    tint: [back, back, back, back],
    rim: text, rimStrength: 0,
    eye: text, halo: back, haloStrength: 0,
    edge: 0.02,
    // The dark parts of a thing are half way between the two, so they are seen on both.
    wear: [mark, text, lerp(back, text, 0.6), text],
    natural: [pale ? lerp(back, text, 0.12) : text, lerp(text, back, 0.45), lerp(text, back, 0.35)],
    hair: text, hairCover: 1,
    floor: text, floorStrength: 0,
  };
}

// ── The ready-made looks ───────────────────────────────────────────────────────────────────────

export interface LookPreset {
  id: string;
  label: string;
  line: string;
  material: BuddyMaterial;
  palette: BuddyPalette;
  eyes?: BuddyEyes;
}

export const MATERIAL_COPY: Record<BuddyMaterial, { label: string; line: string }> = {
  glass: { label: "Glass", line: "Colour floating inside." },
  matte: { label: "Matte", line: "Flat and quiet." },
  clay: { label: "Clay", line: "Soft, with a little light." },
  chrome: { label: "Chrome", line: "A mirror finish." },
  hologram: { label: "Hologram", line: "See-through, with scan lines." },
  line: { label: "Line", line: "Only its outline." },
  cartoon: { label: "Cartoon", line: "Flat colour inside a bold line." },
  pencil: { label: "Pencil", line: "Sketched, and drawn again as it moves." },
  pixel: { label: "Pixel", line: "Big squares, like an old game." },
};

/** Named pairs of a material and a set of colours. The first three are the looks wave 1 shipped. Twenty-five, so the panel's rows of five are full. */
export const LOOKS: readonly LookPreset[] = [
  { id: "nebula", label: "Nebula", line: "The Lens cloud, in the shape of a body.", material: "glass", palette: "lens" },
  { id: "obsidian", label: "Obsidian", line: "Matte and monochrome. Only the eyes are lit.", material: "matte", palette: "mono" },
  { id: "accent", label: "Accent", line: "Your accent colour, from Settings.", material: "matte", palette: "accent" },
  { id: "aurora", label: "Aurora", line: "Northern lights in glass.", material: "glass", palette: "aurora" },
  { id: "tide", label: "Tide", line: "Deep water in glass.", material: "glass", palette: "tide" },
  { id: "ember", label: "Ember", line: "A slow fire in glass.", material: "glass", palette: "ember" },
  { id: "dusk", label: "Dusk", line: "The sky after sunset.", material: "glass", palette: "dusk" },
  { id: "blossom", label: "Blossom", line: "Petals in glass.", material: "glass", palette: "rose" },
  { id: "smoke", label: "Smoke", line: "Grey mist in glass.", material: "glass", palette: "mono" },
  { id: "chrome", label: "Chrome", line: "Polished silver.", material: "chrome", palette: "mono" },
  { id: "gilded", label: "Gilded", line: "Polished gold.", material: "chrome", palette: "gold" },
  { id: "rosegold", label: "Rose gold", line: "Polished, with a blush.", material: "chrome", palette: "rose" },
  { id: "porcelain", label: "Porcelain", line: "Soft white clay.", material: "clay", palette: "mono" },
  { id: "petal", label: "Petal", line: "Soft pink clay.", material: "clay", palette: "rose", eyes: "round" },
  { id: "fern", label: "Fern", line: "Soft green clay.", material: "clay", palette: "moss", eyes: "round" },
  { id: "honey", label: "Honey", line: "Soft golden clay.", material: "clay", palette: "gold", eyes: "round" },
  { id: "hologram", label: "Hologram", line: "A projection, in blue.", material: "hologram", palette: "tide" },
  { id: "ghost", label: "Ghost", line: "A projection, in white.", material: "hologram", palette: "mono" },
  { id: "blueprint", label: "Blueprint", line: "Drawn in one blue line.", material: "line", palette: "tide" },
  { id: "neon", label: "Neon", line: "Drawn in one pink line.", material: "line", palette: "dusk", eyes: "wide" },
  { id: "comic", label: "Comic", line: "Flat blue in a bold line.", material: "cartoon", palette: "tide", eyes: "round" },
  { id: "candy", label: "Candy", line: "A pink cartoon.", material: "cartoon", palette: "rose", eyes: "round" },
  { id: "sketch", label: "Sketch", line: "Pencil on paper, or chalk in the dark.", material: "pencil", palette: "mono" },
  { id: "crayon", label: "Crayon", line: "Coloured in by hand.", material: "pencil", palette: "gold", eyes: "round" },
  { id: "retro", label: "Retro", line: "Green squares, from an old game.", material: "pixel", palette: "moss" },
];

export const lookById = (id: string): LookPreset | null => LOOKS.find((l) => l.id === id) ?? null;

/** The ready-made look a material and a set of colours make, if they make one. */
export const lookFor = (material: BuddyMaterial, palette: BuddyPalette): LookPreset | null =>
  LOOKS.find((l) => l.material === material && l.palette === palette) ?? null;
