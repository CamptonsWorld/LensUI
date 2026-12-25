/**
 * The weather a person gives a world (docs/plans/splat-worlds.md, Weather and seasons): what falls or
 * flies in it, its light, and the colours of its trees and grass.
 *
 * Nothing of this is in a world's file. The discs in the air are made here from the world seen from
 * above, so a drop lands on the roof or the road under it. The shaders put snow on what faces the sky.
 */
import { hexToRgb, mixIn, rgbToHex, type Vec3 } from "./color";
import type { WorldState, WorldWeather } from "./state";
import type { Daylight } from "./world-colours";
import { DISC, DISC_BYTES, SURFACES, WORLDS, WORLD_LIMITS, type Surface, type World, type WorldHeader } from "./world-file";

/** Rows of the palette that only weather uses, after the twelve kinds of surface: grass, then what trees
 *  wear, three colours that a tree takes one or two of. */
export const GRASS_ROW = SURFACES.length;
export const TREE_ROW = GRASS_ROW + 1;
export const WEATHER_ROWS = 4;

/** Weather that can be drawn: "outside" has been looked up by then (../outside.ts). */
export type Weather = Exclude<WorldWeather, "outside">;

const OPEN = new Set(WORLDS.filter((w) => w.open).map((w) => w.id));
/** Whether rain and snow can reach a world. */
export const openToSky = (id: string): boolean => OPEN.has(id);
/** The weather a world is drawn in. A room or a cave has none but its own. */
export const weatherIn = ({ id, weather }: WorldState): Weather => (weather === "outside" || !openToSky(id) ? "own" : weather);

interface Climate {
  /** Shares of the light there would be without it: Moon or Sun, light from all around, the sky behind. */
  key: number;
  soft: number;
  sky: number;
  /** Lamps are at least this bright, so a street lights up in the rain. */
  lamps: number;
  /** How much of what faces up is covered with snow. */
  cover: number;
  mist: number;
  /** What the colours of the sky lean to: strength, hue and how far. */
  haze: [number, number, number] | null;
  /** The colours of grass and of trees, each with how much of the world's own green stays in it. */
  leaves: { grass: [string, number]; trees: [string, string, string] } | null;
}

const PLAIN: Climate = { key: 1, soft: 1, sky: 1, lamps: 0, cover: 0, mist: 0, haze: null, leaves: null };
export const CLIMATES: Record<Weather, Climate> = {
  own: PLAIN,
  rain: { ...PLAIN, key: 0.35, soft: 0.95, sky: 0.8, lamps: 0.7, haze: [0.025, 250, 0.6] },
  snow: { ...PLAIN, key: 0.7, soft: 1.15, sky: 0.95, lamps: 0.5, cover: 1, haze: [0.03, 250, 0.5] },
  mist: { ...PLAIN, key: 0.45, soft: 1.1, sky: 0.9, lamps: 0.6, mist: 1, haze: [0.02, 240, 0.6] },
  blossom: { ...PLAIN, soft: 1.05, leaves: { grass: ["#9AD65C", 0.5], trees: ["#F79CC0", "#FFD9E6", "#FFB3CE"] } },
  autumn: { ...PLAIN, leaves: { grass: ["#C6A24A", 0.4], trees: ["#E58A2C", "#CF4B2E", "#EDBB3E"] } },
  fireflies: { ...PLAIN, sky: 0.72 },
};

/** The light a weather needs: fireflies only come out when the day is over. */
export const lightWith = (weather: Weather, light: Daylight): Daylight => (weather === "fireflies" && light === "day" ? "dusk" : light);

/** The colours of a world's grass and trees in this weather, or null when it leaves them alone. */
export function seasonColours(weather: Weather, own: Record<Surface, string>): string[] | null {
  const { leaves } = CLIMATES[weather];
  if (!leaves) return null;
  const [grass, stays] = leaves.grass;
  return [rgbToHex(mixIn("oklab", hexToRgb(grass), hexToRgb(own.grass), stays)), ...leaves.trees];
}

/** What a disc of the weather is made of: kind of surface (+16 without an outline), gain, glow, no lamp group. */
const made = (row: number, gain: number, glow = 0) => [row + 16, gain, glow, -1];
const row = (surface: Surface) => SURFACES.indexOf(surface);
const MATERIALS = {
  drop: made(row("water"), 1.7),
  ring: made(row("snow"), 1),
  flake: made(row("snow"), 1.4, 0.2),
  first: made(TREE_ROW, 1.25, 0.1),
  second: made(TREE_ROW + 1, 1.25, 0.1),
  third: made(TREE_ROW + 2, 1.25, 0.1),
  firefly: made(row("light"), 1, 1),
};
type MaterialName = keyof typeof MATERIALS;
const NAMES = Object.keys(MATERIALS) as MaterialName[];

/** What the weather has in the air, ready for the graphics card. */
export interface Air {
  discs: Uint8Array;
  count: number;
  /** The box its places are measured in, and the radius of its largest disc. */
  low: Vec3;
  size: Vec3;
  disc: number;
  materials: Float32Array;
  /** How rain and flakes come down (WorldAir's `rain` and `drift`). */
  rain: number;
  drift: WorldHeader["air"]["drift"];
}

/** Squares a world is looked at in from above, in the world's own units. */
const SQUARE = 0.1;

interface Top {
  x: number;
  y: number;
  z: number;
  /** How much it faces up, 1 for flat ground, and whether it is water. */
  up: number;
  water: boolean;
  /** Light from the two groups of lamps that falls there. */
  lamps: [number, number];
}

/** The way a disc faces, up only: the middle number of a direction folded into two bytes (world-glsl.ts, unfold). */
function facesUp(a: number, b: number): number {
  let x = (a / 255) * 2 - 1;
  let y = (b / 255) * 2 - 1;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)];
  return y / Math.hypot(x, y, z);
}

/** The world from above: the highest surface in every square that has one. Things that move are left out. */
export function fromAbove({ header, discs }: World): Top[] {
  const { low, size, materials } = header;
  const across = Math.ceil(size[0] / SQUARE) + 1;
  const deep = Math.ceil(size[2] / SQUARE) + 1;
  const best = new Int32Array(across * deep).fill(-1);
  const view = new DataView(discs.buffer, discs.byteOffset, discs.byteLength);
  const place = (i: number, k: number) => low[k] + (view.getUint16(i * DISC_BYTES + k * 2, true) / 65535) * size[k];
  for (let i = 0; i < header.count; i++) {
    const moves = discs[i * DISC_BYTES + 14];
    if (moves !== DISC.still && moves !== DISC.sway && moves !== DISC.glint && moves !== DISC.wave) continue;
    const at = Math.floor((place(i, 0) - low[0]) / SQUARE) + across * Math.floor((place(i, 2) - low[2]) / SQUARE);
    if (best[at] < 0 || view.getUint16(i * DISC_BYTES + 2, true) > view.getUint16(best[at] * DISC_BYTES + 2, true)) best[at] = i;
  }
  const tops: Top[] = [];
  for (const i of best) {
    if (i < 0) continue;
    const o = i * DISC_BYTES;
    const surface = materials[discs[o + 9]].surface;
    tops.push({ x: place(i, 0), y: place(i, 1), z: place(i, 2), up: facesUp(discs[o + 6], discs[o + 7]), water: surface === "water", lamps: [discs[o + 12], discs[o + 13]] });
  }
  return tops;
}

/** The same numbers in the same order every time, so two screens and an export show the same rain. */
function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP: [number, number] = [128, 255];

/** What falls or flies in a world in this weather, or null when nothing does. */
export function airOf(world: World, weather: Weather): Air | null {
  if (weather === "own" || weather === "mist") return null;
  const tops = fromAbove(world);
  if (!tops.length) return null;
  const rnd = chance(world.header.count + 77);
  const area = tops.length * SQUARE * SQUARE;
  const { low, size } = world.header;
  // Room above for what flies, and a height to fall from that clears a tower.
  const box = { low, size: [size[0], size[1] + 1.5, size[2]] as Vec3, disc: 0.06 };
  const height = Math.max(2.6, Math.min(4.6, size[1] * 0.9));
  const bytes: number[] = [];
  const add = (at: Vec3, r: number, material: MaterialName, moves: number, start: number, lamps: [number, number] = [0, 0]) => {
    for (let k = 0; k < 3; k++) {
      const v = Math.round(Math.max(0, Math.min(1, (at[k] - box.low[k]) / box.size[k])) * 65535);
      bytes.push(v & 255, v >> 8);
    }
    bytes.push(...UP, Math.round((r / box.disc) * 255), NAMES.indexOf(material), 255, 150, ...lamps, moves, Math.round(start * 255));
  };
  /** `n` places somewhere on the world, each with the surface that is highest there. */
  const somewhere = (n: number, use: (t: Top, at: Vec3) => void) => {
    for (let i = 0; i < n; i++) {
      const t = tops[Math.floor(rnd() * tops.length)];
      use(t, [t.x + (rnd() - 0.5) * SQUARE, t.y + 0.012, t.z + (rnd() - 0.5) * SQUARE]);
    }
  };
  const share = (perUnit: number, most: number) => Math.round(Math.min(most, area * perUnit));
  if (weather === "rain") {
    somewhere(share(15, 520), (t, at) => {
      const start = rnd();
      add(at, 0.0105, "drop", DISC.rain, start, t.lamps);
      if (t.up > 0.8) add([at[0], at[1] + 0.012, at[2]], t.water ? 0.052 : 0.036, "ring", DISC.ripple, start, t.lamps);
    });
  } else if (weather === "snow") {
    somewhere(share(16, 560), (t, at) => add(at, 0.013 + 0.012 * rnd(), "flake", DISC.drift, rnd(), t.lamps));
  } else if (weather === "fireflies") {
    somewhere(share(3, 90), (_, at) => add([at[0], at[1] + 0.15 + 1.1 * rnd(), at[2]], 0.024, "firefly", DISC.firefly, rnd()));
  } else {
    const wears = () => (["first", "second", "third"] as const)[Math.floor(rnd() * 3)];
    somewhere(share(5, 160), (t, at) => add(at, 0.026, wears(), DISC.drift, rnd(), t.lamps));
    // And some that have come down.
    somewhere(share(9, 420), (t, at) => {
      if (t.up > 0.85 && !t.water) add(at, 0.022 + 0.008 * rnd(), wears(), DISC.still, 0, t.lamps);
    });
  }
  const materials = new Float32Array(WORLD_LIMITS.materials * 4);
  NAMES.forEach((name, i) => materials.set(MATERIALS[name], i * 4));
  const snow = weather === "snow";
  return { ...box, discs: new Uint8Array(bytes), count: bytes.length / DISC_BYTES, materials, rain: height, drift: [height, snow ? 0.08 : 0.24, snow ? 0.35 : 0.6, 2] };
}
