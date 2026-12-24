// Lens Buddy: six colours of the person's own. They start from the set that is on, and from there a
// colour is changed on the Color Wheel, six new ones are mixed, or six are taken from a picture.
//
// They are kept as six "#rrggbb", the main one first: a solid body wears the first, with the second on
// its crown and in its hair (and, drawn by hand, the third on its clothes), and glass shows all six,
// side by side round the cloud in this order (looks.ts). Everything here is pure: a picture is read on
// this PC and only its six colours are kept.
import { brightness, colourfulness, drawnByHand, hsl, paintFor, paletteHues, parseColour, toHsl, type HSL, type RGB } from "./looks";
import type { BuddyMaterial, BuddyPalette, OwnColours } from "./types";

export const OWN_COUNT = 6;

const HEX = /^#[0-9a-f]{6}$/i;

/** Six colours from anything (a stored value, a shared file), or null when it is not six colours. */
export function readOwn(value: unknown): OwnColours | null {
  if (!Array.isArray(value) || value.length !== OWN_COUNT) return null;
  return value.every((c) => typeof c === "string" && HEX.test(c)) ? value.map((c: string) => c.toLowerCase()) : null;
}

export const hexOf = (c: RGB): string => `#${c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
const hexHsl = ([h, s, l]: HSL): string => hexOf(hsl(((h % 360) + 360) % 360, Math.min(100, Math.max(0, s)), Math.min(100, Math.max(0, l))));
/** One of the six as red, green and blue. */
export const rgbOf = (hex: string): RGB => parseColour(hex) ?? [0.6, 0.6, 0.6];

/** The six colours of any set on a material, the main one first: where the person's own start from. */
export function sixOf(palette: BuddyPalette, accent: RGB, own: OwnColours | null = null, material: BuddyMaterial = "glass"): OwnColours {
  if (palette === "own" && own) return own;
  const six = [...paletteHues(palette, accent, own)].reverse().map(hexHsl);
  if (drawnByHand(material)) {
    // Its hair and its clothes have a colour of their own there: the dots show the ones it has on.
    const { tint, hair, wear } = paintFor({ material, palette }, true, accent);
    return [hexOf(tint[1]), hexOf(hair), hexOf(wear[0]), ...six.slice(3)];
  }
  // A solid body wears the accent itself, not the step beside it.
  if (palette === "accent") six[0] = hexOf(accent);
  return six;
}

/** What each of the six colours that show on a material is, for its dot. A solid body shows two, and one that is drawn by hand three. */
export function ownParts(material: BuddyMaterial): readonly string[] {
  if (material === "glass") return ["First colour", "Second colour", "Third colour", "Fourth colour", "Fifth colour", "Sixth colour"];
  // A hologram is one colour with the cloud drifting through it.
  if (material === "hologram") return ["Body", "Second colour", "Third colour", "Fourth colour", "Fifth colour", "Sixth colour"];
  if (drawnByHand(material)) return ["Body", "Hair", "Clothes"];
  return material === "line" ? ["Outline", "Hair"] : ["Body", "Crown and hair"];
}

// ── A colour in words ──────────────────────────────────────────────────────────────────────────

/** Where each name for a hue ends, in degrees. */
const HUE_NAMES: readonly (readonly [number, string])[] = [
  [14, "red"], [40, "orange"], [66, "yellow"], [88, "lime"], [158, "green"], [184, "teal"], [205, "sky blue"], [250, "blue"], [288, "violet"], [320, "magenta"], [347, "pink"], [360, "red"],
];

/** What a colour is called: "blue", "pale pink", "dark grey". */
export function colourWords(c: RGB): string {
  const [h, s, l] = toHsl(c);
  if (l < 9) return "black";
  if (l > 95) return "white";
  if (s < 10 || colourfulness(c) < 0.06) return l < 35 ? "dark grey" : l > 74 ? "pale grey" : "grey";
  const name = HUE_NAMES.find(([end]) => h <= end)?.[1] ?? "red";
  if (name === "orange" && l < 40) return "brown";
  if (name === "red" && l > 72) return "pale pink";
  return l < 37 ? `dark ${name}` : l > 73 ? `pale ${name}` : name;
}

// ── Six that go together ───────────────────────────────────────────────────────────────────────

/** In the order they stand round the cloud: the main one, then the others by hue, so neighbours are near each other. */
function round(main: HSL, others: readonly HSL[]): OwnColours {
  const from = (c: HSL): number => (c[0] - main[0] + 360) % 360;
  return [main, ...[...others].sort((a, b) => from(a) - from(b))].map(hexHsl);
}

/**
 * Six new colours by chance that go together: neighbours on the wheel, two sides of it, three corners
 * of it, or all the way round, in one strength and one lightness with a little play in each.
 */
export function mixSix(rand: () => number = Math.random): OwnColours {
  const base = rand() * 360;
  const plan = Math.floor(rand() * 4);
  const turns = [
    [0, 14, 30, 48, 66, -16],
    [0, 16, -14, 180, 196, 164],
    [0, 12, 120, 134, 240, 226],
    [0, 60, 120, 180, 240, 300],
  ][plan];
  // Bright, deep or pastel.
  const [s, l] = [[92, 60], [84, 50], [82, 72]][Math.floor(rand() * 3)];
  const near = (v: number, by: number): number => v + (rand() * 2 - 1) * by;
  const six = turns.map((t): HSL => [base + t, Math.min(97, near(s, 5)), near(l, 5)]);
  return round(six[0], six.slice(1).map(([h, a, b]): HSL => [(h + 360) % 360, a, b]));
}

/** Six from one, two or three colours a person named: each with a neighbour or two of its own. */
export function sixAround(named: readonly RGB[]): OwnColours {
  const all = named.slice(0, 3).map(toHsl);
  const step = (c: HSL, turn: number, lighter: number): HSL => (c[1] < 10 ? [c[0], c[1], c[2] + lighter * 1.6] : [(c[0] + turn + 360) % 360, c[1], c[2] + lighter]);
  const clamp = (c: HSL): HSL => [c[0], c[1], Math.min(94, Math.max(8, c[2]))];
  const [a, b = a, c = b] = all;
  const six: HSL[] =
    all.length === 1 ? [a, step(a, 8, 4), step(a, 20, -4), step(a, -10, 6), step(a, -22, -2), step(a, 12, 9)]
    : all.length === 2 ? [a, step(a, 10, 5), step(a, -10, -3), b, step(b, 10, 5), step(b, -10, -3)]
    : [a, step(a, 10, 5), b, step(b, 10, 5), c, step(c, 10, 5)];
  return six.map((x) => hexHsl(clamp(x)));
}

// ── Six from a picture ─────────────────────────────────────────────────────────────────────────

/**
 * A colour as a place, so that how far apart two colours look is how far apart their places are: about
 * 0.6 from black to white. OKLab, with hue counting for more than light: two greens are one colour,
 * light or dark.
 */
function placeOf(c: RGB): RGB {
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.6 * (0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s),
    1.6 * (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s),
    1.6 * (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s),
  ];
}
const apart = (a: RGB, b: RGB): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A colour from a picture, strong and light enough to be seen on a Buddy. A grey stays grey. */
function lively(c: RGB): HSL {
  const [h, s, l] = toHsl(c);
  if (colourfulness(c) < 0.07) return [h, 0, Math.min(88, Math.max(26, l))];
  return [h, Math.min(95, Math.max(46, s * 1.2)), Math.min(76, Math.max(40, l))];
}

/** Colours nearer than this in a picture are parts of one: a sky from blue to paler blue. */
const ONE_COLOUR = 0.07;

/**
 * Six colours from a picture: `rgba` is its pixels, already made small. The ones there is most of,
 * strong ones counting for more, and none too like another. Null when there is nothing to read.
 */
export function sixFrom(rgba: ArrayLike<number>): OwnColours | null {
  // Alike pixels are counted together, sixteen steps to a channel.
  const heaps = new Map<number, [number, number, number, number]>();
  let seen = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    seen++;
    const key = ((rgba[i] >> 4) << 8) | ((rgba[i + 1] >> 4) << 4) | (rgba[i + 2] >> 4);
    const heap = heaps.get(key) ?? [0, 0, 0, 0];
    heap[0] += rgba[i];
    heap[1] += rgba[i + 1];
    heap[2] += rgba[i + 2];
    heap[3]++;
    heaps.set(key, heap);
  }
  if (!seen) return null;
  // The largest few hundred say everything a picture's colours can.
  const found = [...heaps.values()]
    .sort((a, b) => b[3] - a[3])
    .slice(0, 400)
    .map(([r, g, b, n]) => {
      const c: RGB = [r / n / 255, g / n / 255, b / n / 255];
      return { c, at: placeOf(c), share: n / seen };
    });
  const weighed = found.map(({ c, at }) => {
    // How much of the picture is about this colour, not only exactly it: a sunset is many colours,
    // a wall is one, and neither should win for that.
    const about = found.reduce((sum, f) => sum + f.share * Math.exp(-((apart(at, f.at) / ONE_COLOUR) ** 2)), 0);
    // Nearly black and nearly white say little about a picture, however much of it they are.
    const plain = brightness(c) < 0.07 || brightness(c) > 0.95 ? 0.25 : 1;
    return { c, at, weight: about ** 0.7 * (0.12 + colourfulness(c)) * plain };
  });
  const picked: { c: RGB; at: RGB }[] = [];
  while (picked.length < OWN_COUNT) {
    let best: { c: RGB; at: RGB } | null = null, most = 0;
    for (const f of weighed) {
      const alone = picked.length ? Math.min(...picked.map((p) => apart(p.at, f.at))) : 1;
      if (alone < ONE_COLOUR * 0.8) continue;
      const score = f.weight * Math.min(1, alone / 0.28);
      if (score > most) [best, most] = [f, score];
    }
    if (!best) break;
    picked.push(best);
  }
  const strong = picked.map((p) => lively(p.c));
  // A picture of one or two colours: the rest are lighter and darker steps of them.
  for (let i = 0; strong.length < OWN_COUNT; i++) {
    const [h, s, l] = strong[i % picked.length];
    const by = 9 * (1 + Math.floor(i / 2)) * (i % 2 ? -1 : 1);
    strong.push([h, s, Math.min(88, Math.max(24, l + by))]);
  }
  return round(strong[0], strong.slice(1));
}
