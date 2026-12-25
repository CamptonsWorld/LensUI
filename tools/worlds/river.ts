/**
 * A river in autumn across several screens (line.ts), cut open in front so that the fish show. A paddle
 * steamer goes down it to the right, wild geese fly over it to the left, and a canoe with a bear at the
 * paddle comes to the pointer, from one screen to the next.
 */
import { DISC, type WorldAct } from "../../src/studio/backdrop/engine/world-file";
import { critterOf, whole } from "./critters";
import { upright } from "./extras";
import { shadeOf, type Kit } from "./kit";
import { LINE, land, stage } from "./line";
import { act, type Paint, type Scene, Thing } from "./sculpt";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, tipped, together, unit, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the river is made of. A place may give `rock`, `roof`, `pine`, `metal` and `bloom`
 *  other colours: only stones, leaves and the geese have any of those, and they lie next to none of the same. */
export const COLOURS = { rock: "#8F8A9C", grass: "#A6A23C", wall: "#F8E6C4", roof: "#C4543A", wood: "#9A6440", water: "#3BA3A6", light: "#FFC94F", pine: "#33795C", cloth: "#D8463C", bloom: "#F28B2E", metal: "#8E99AE", snow: "#FAF6EC" } as const;

/** Where the water begins and ends, how high its bank is, and how far down its bed lies. What passes needs all of the water, so a place stays behind `shore`. */
export const RIVER = { shore: -0.3, front: 1.0, bed: -0.8, bank: 0.12 } as const;
const STEAMER = { z: 0.24, out: 7.9, seconds: 15, half: 1.6 };
const GEESE = { y: 1.92, z: -1.6, out: 7.7, seconds: 9.5, half: 1.65 };
/** The canoe goes this far to both sides of a screen, and has a fish under it that waits to leap. */
const CANOE = { z: 0.74, reach: 3.3, home: 1.2, leap: 0.64 };

/** What the banks and those who pass are made of, for a place to use as well. */
const stuff = (kit: Kit) => ({
  turf: kit.mat("grass", { gain: 0.92, grain: 0.24 }),
  soil: kit.mat("soil", { gain: 0.84, glow: 0.14 }),
  stone: kit.mat("stone", { gain: 1, glow: 0.16 }),
  river: kit.mat("river", { surface: "water", gain: 0.98, glow: 0.36, grain: 0.05 }),
  foam: kit.mat("foam", { gain: 0.98, glow: 0.5 }),
  white: kit.mat("white", { gain: 0.98, glow: 0.3 }),
  gold: kit.mat("gold leaves", { surface: "light", gain: 0.66, glow: 0.2, grain: 0.22 }),
  orange: kit.mat("orange leaves", { surface: "bloom", gain: 0.88, glow: 0.2, grain: 0.22 }),
  red: kit.mat("red leaves", { surface: "cloth", gain: 0.92, glow: 0.2, grain: 0.16 }),
  wood: kit.mat("wood", { gain: 1.04, glow: 0.18 }),
  dark: kit.mat("dark", { gain: 0.66, glow: 0.14 }),
  fur: kit.mat("fur", { surface: "wood", gain: 1.16, glow: 0.28, grain: 0.1 }),
  fox: kit.mat("fox", { surface: "bloom", gain: 0.98, glow: 0.3, grain: 0.08 }),
  cream: kit.mat("cream", { surface: "wall", gain: 1.02, glow: 0.36, grain: 0.05 }),
  brass: kit.mat("brass", { gain: 0.76, glow: 0.3 }),
  black: kit.mat("black"),
  lit: kit.mat("lit"),
  lit2: kit.mat("lit2"),
});
export type Stuff = ReturnType<typeof stuff>;

/** A paddle steamer, 2.9 long with her wheel, heading for +x with her waterline at y = 0. Her wheel turns around WHEEL. */
const WHEEL: Vec3 = [-1.27, 0.17, 0];
function steamer(kit: Kit, made: Stuff): { ship: Thing; wheel: Thing } {
  const { white, red, wood, dark, brass, black, lit2, foam, fur, fox, cream, stone } = made;
  const t = new Thing();
  const beam = (x: number) => 0.25 * Math.sqrt(Math.max(0.0004, 1 - clamp((x - 0.62) / 0.74, 0, 1) ** 2.2));
  const deck = (x: number) => 0.15 + 0.07 * clamp((x - 0.7) / 0.6, 0, 1) ** 2;
  t.add(shape((x, y, z) => Math.max(Math.abs(z) - beam(x), y - deck(x), -0.09 - y, -1.08 - x, x - 1.34 - y * 0.3) * 0.7, [0.1, 0.04, 0], 1.35), (x, y, _z, _nx, up) => (up > 0.6 ? { mat: wood, tone: fract(x / 0.085) < 0.14 ? 0.7 : 1.05 } : y > deck(x) - 0.03 ? brass : y < 0.035 ? { mat: red, tone: 0.92 } : { mat: white, tone: 1.04 }));
  // Two decks of cabins with their windows lit, a rail around the upper one, and the wheelhouse on top.
  const cabin = (x: number, w: number, y: number, h: number, d: number, [up, tall]: [number, number], apart: number) => {
    t.add(box(x, y, 0, w, h, d, 0.006), (X, Y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(Y - up) < tall && Math.abs(fract((X - x) / apart) - 0.5) < 0.27 && Math.abs(X - x) < w - 0.05 ? lit2 : { mat: white, tone: 0.98 }));
  };
  const floor = (x: number, w: number, y: number, d: number) => {
    t.add(box(x, y, 0, w, 0.02, d, 0.006), (X, _y, _z, _nx, up) => (up > 0.6 ? { mat: wood, tone: fract(X / 0.085) < 0.14 ? 0.74 : 1.06 } : { mat: red, tone: 1.05 }));
  };
  cabin(-0.12, 0.72, 0.25, 0.1, 0.165, [0.25, 0.055], 0.15);
  floor(-0.04, 0.98, 0.37, 0.25);
  for (const x of [-0.99, -0.49, 0.01, 0.51, 0.91]) for (let y = 0.16; y < 0.355; y += 0.0132) for (const r of [-0.006, 0.006]) t.disc({ at: [x + r, y, 0.238], faces: [0, 0, 1], r: 0.0098, mat: white, tone: 0.94 });
  for (let X = -0.99, i = 0; X <= 0.91; X += 0.0132, i++) {
    t.disc({ at: [X, 0.47, 0.238], faces: [0, 0.1, 1], r: 0.0098, mat: white });
    if (i % 12 === 0) for (let k = 0; k < 6; k++) t.disc({ at: [X, 0.398 + k * 0.0132, 0.238], faces: [0, 0.1, 1], r: 0.0092, mat: white, tone: 0.9 });
  }
  cabin(-0.2, 0.56, 0.515, 0.135, 0.13, [0.595, 0.03], 0.1);
  floor(-0.16, 0.7, 0.66, 0.2);
  cabin(0.12, 0.16, 0.75, 0.08, 0.1, [0.76, 0.034], 0.107);
  t.add(shape((x, y, z) => Math.max(flat((x - 0.12) / 1.25, z) - 0.17 * (1 - clamp((y - 0.83) / 0.11, 0, 1) ** 0.7), 0.83 - y, y - 0.945) * 0.6, [0.12, 0.87, 0], 0.24), (_x, y) => ({ mat: red, tone: fract((y - 0.83) / 0.03) < 0.3 ? 0.8 : 1.05 }))
    .add(sphere(0.12, 0.955, 0, 0.024), brass);
  // Two funnels with crowns, and their smoke, which lies in the air behind her.
  for (const z of [-0.09, 0.09]) {
    t.add(cylinder(0.56, 0.82, z, 0.042, 0.4, 0.006), (_x, y) => (Math.abs(y - 1.08) < 0.026 ? red : { mat: black, tone: 1.7 }))
      .add(shape((x, y, Z) => Math.max(flat(x - 0.56, Z - z) - 0.042 - 0.05 * clamp((y - 1.19) / 0.06, 0, 1), 1.18 - y, y - 1.25) * 0.7, [0.56, 1.22, z], 0.13), { mat: black, tone: 1.9 });
    for (let k = 0; k < 34; k++) t.disc({ at: [0.54 - k * 0.06 - 0.03 * kit.rnd(), 1.27 + 0.3 * (1 - Math.exp(-k / 9)) + kit.between(-0.03, 0.03), z + kit.between(-0.02, 0.02)], faces: [0, 0.4, 1], r: 0.03 + 0.05 * Math.sin((k / 34) * Math.PI) ** 0.7, mat: foam, tone: 0.86 + 0.16 * kit.rnd(), light: [0.95, 0.5, 0, 0] });
  }
  // Flags from bow to stern over the funnels.
  const line = (x: number) => (x > 0.56 ? mix(1.16, 0.42, (x - 0.56) / 0.7) : mix(1.16, 0.72, (0.56 - x) / 1.52)) - 0.06 * Math.sin(Math.PI * fract(x > 0.56 ? (x - 0.56) / 0.7 : (0.56 - x) / 1.52));
  for (let i = 0, x = -0.94; x < 1.24; x += 0.075, i++) {
    if (Math.abs(x - 0.56) < 0.06) continue;
    for (let k = 0; k < 3; k++) for (let j = -(2 - k); j <= 2 - k; j += 2) t.disc({ at: [x + j * 0.0065, line(x) - 0.01 - k * 0.0135, 0.02], faces: [0, 0.1, 1], r: 0.0096, mat: [red, brass, white][i % 3], light: [1, 0.7, 0, 0] });
  }
  // Those aboard: the captain, a band on the front deck, and heads along the rail.
  t.with(whole(critterOf(kit, "duck", { fur: white, coat: black, hat: ["cap", white] })), [0.38, 0.68, 0.1], 0.5, 0.56);
  t.with(whole(critterOf(kit, "bear", { fur, pale: cream, coat: red, left: "front", right: "front", hat: ["straw", brass] })), [0.78, 0.15, 0.11], 0.2, 0.66)
    .add(together(tipped(cylinder(0.79, 0.265, 0.215, 0.05, 0.012, 0.005), [0.79, 0.265, 0.215], [1, 0, 0], Math.PI / 2), pole([0.75, 0.27, 0.215], [0.63, 0.33, 0.2], 0.014)), (x) => (x > 0.735 ? cream : dark));
  t.with(whole(critterOf(kit, "rabbit", { fur: cream, pale: white, coat: brass, left: "up", right: "side" })), [1.02, 0.17, 0.06], -0.2, 0.62);
  ([["fox", fox], ["frog", made.turf], ["mouse", stone], ["pig", made.orange]] as const).forEach(([kind, coat], i) => t.with(whole(critterOf(kit, kind, { fur: coat, pale: cream, coat: i % 2 ? red : made.river, left: i % 2 ? "down" : "up" })), [-0.84 + i * 0.44, 0.39, 0.185], 0.1, 0.56));
  // The frame of the wheel, and the white water behind it.
  t.add(together(box(-1.17, 0.19, 0.235, 0.2, 0.022, 0.012, 0.004), box(-1.17, 0.19, -0.235, 0.2, 0.022, 0.012, 0.004)), white);
  for (let k = 0; k < 90; k++) { const u = kit.rnd() ** 0.7; t.disc({ at: [-1.42 - u * 1.3, 0.02 + 0.05 * (1 - u) * kit.rnd(), kit.between(-0.2, 0.24) * (1 + 0.5 * u)], faces: [0, 0.8, 0.6], r: kit.between(0.014, 0.032) * (1.1 - 0.5 * u), mat: foam, light: [1, 0.8, 0, 0] }); }
  for (let k = 0; k < 36; k++) t.disc({ at: [1.36 - k * 0.022, 0.012, beam(1.34 - k * 0.02) + 0.025 + 0.0016 * k], faces: [0, 0.8, 0.6], r: 0.02 - 0.0003 * k, mat: foam, light: [1, 0.8, 0, 0] });

  // The wheel: eight paddles between two rims.
  const wheel = new Thing();
  for (const z of [-0.18, 0.18]) wheel.add(shape((x, y, Z) => { const [r, a] = [flat(x, y), Math.atan2(y, x)]; return Math.max(Math.min(Math.abs(r - 0.24) - 0.018, Math.max(Math.abs(Math.sin(a * 4)) * r * 0.25 - 0.012, r - 0.25)), Math.abs(Z - z) - 0.014) * 0.8; }, [0, 0, z], 0.3), { mat: red, tone: 1 });
  for (let k = 0; k < 8; k++) wheel.add(tipped(box(0.25, 0, 0, 0.055, 0.012, 0.17, 0.004), [0, 0, 0], [0, 0, 1], (k * Math.PI) / 4), { mat: red, tone: k % 2 ? 0.86 : 1.14 });
  wheel.add(tipped(cylinder(0, 0, 0, 0.026, 0.2, 0.004), [0, 0, 0], [1, 0, 0], Math.PI / 2), black);
  return { ship: t, wheel };
}

/** Six wild geese in a slanting row, heading for -x, the row's middle at (0, 0, 0): what they are, and the wings on each side of the row. */
const ROW = unit([0.42, -0.09, 0]);
function geese(made: Stuff): { bodies: Thing; near: Thing; far: Thing } {
  const { stone, black, white, fur } = made;
  const [bodies, near, far] = [new Thing(), new Thing(), new Thing()];
  for (let k = 0; k < 6; k++) {
    const by = (k - 2.5) * 0.57;
    const at: Vec3 = [ROW[0] * by, ROW[1] * by, 0];
    bodies.with(
      new Thing()
        .add(melted(0.02, ellipsoid(0.02, 0, 0, 0.125, 0.05, 0.046), ellipsoid(0.13, 0.008, 0, 0.045, 0.02, 0.03)), (x, y) => (x > 0.1 ? white : y < -0.015 ? { mat: white, tone: 0.9 } : fur))
        .add(melted(0.012, pole([-0.08, 0.01, 0], [-0.22, 0.03, 0], 0.024, 0.018), ellipsoid(-0.24, 0.034, 0, 0.032, 0.024, 0.021), ellipsoid(-0.28, 0.028, 0, 0.022, 0.011, 0.012)), (x, y) => (x > -0.255 && x < -0.228 && y < 0.036 ? white : { mat: black, tone: 1.4 })),
      at,
      0,
      1.2
    );
    for (const [wing, s] of [[near, 1], [far, -1]] as const) wing.with(new Thing().add(melted(0.02, tipped(ellipsoid(0.0, 0.012, s * 0.11, 0.062, 0.013, 0.11), [0, 0, 0], [0, 1, 0], -s * 0.14), tipped(ellipsoid(0.055, 0.012, s * 0.25, 0.04, 0.011, 0.1), [0.02, 0, s * 0.17], [0, 1, 0], -s * 0.3)), (_x, _y, z) => (Math.abs(z) > 0.23 ? { mat: black, tone: 1.7 } : { mat: stone, tone: 1.1 })), at, 0, 1.25);
  }
  return { bodies, near, far };
}

/** A red canoe, the same at both ends, 1.1 long and floating at y = 0. */
function canoe({ red, wood, brass, cream }: Stuff): Thing {
  const rim = (x: number) => 0.125 + 0.15 * Math.abs(x / 0.56) ** 3.2;
  const beam = (x: number, y: number) => 0.036 + 0.108 * Math.sqrt(Math.max(0, 1 - (Math.abs(x) / 0.5) ** 2.4)) * (1 - 0.35 * clamp((0.03 - y) / 0.12, 0, 1));
  const inside = (x: number, y: number, z: number) => Math.max(Math.abs(z) - beam(x, y) + 0.024, 0.03 - y, Math.abs(x) - 0.45);
  return new Thing().add(shape((x, y, z) => Math.max(Math.abs(z) - beam(x, y), Math.abs(x) - 0.55 - 0.16 * y, y - rim(x), -0.09 - y, -inside(x, y, z)) * 0.66, [0, 0.07, 0], 0.62), (x, y, z) => {
    if (inside(x, y, z) < 0.012) return { mat: wood, tone: fract(x / 0.075) < 0.2 ? 0.74 : 1.05 };
    if (rim(x) - y < 0.014) return brass;
    return Math.abs(Math.abs(x) - 0.42) < 0.02 ? cream : { mat: red, tone: 1 };
  });
}

/** What a place needs to know of those who pass, and what the river is made of. */
export interface Traffic extends Stuff {
  /** How high the bank is. */
  ground(x: number, z: number): number;
  /** Seconds after the steamer sets off until she is at `x`, and until she has left. From the left. */
  steamerAt(x: number): number;
  steamerGone(x: number): number;
  /** The same for the geese, which come from the right. */
  geeseAt(x: number): number;
  geeseGone(x: number): number;
  /** The things to touch that send them, and the fish that leaps over the canoe. What goes with each of them at this place comes along. */
  calls(steamer: WorldAct[], geese: WorldAct[]): void;
}

export interface BankOptions {
  /** How much higher than usual the bank is. Nothing at both ends of a place. */
  hill?: (x: number, z: number) => number;
  /** How far the water reaches into the bank. */
  bay?: (x: number) => number;
  /** What is taken out of the bank: below 0 there is nothing. */
  cut?: (x: number, y: number, z: number) => number;
  /** What the bank is, where it isn't grass. */
  paint?: (x: number, y: number, z: number, up: number, below: number) => Paint | null;
  /** What lies mirrored in the water: where, how wide to each side, and its colour. */
  mirrors: [number, number, keyof Stuff][];
  /** Trees on the bank, each with its place, its height, its width and its two colours. */
  trees: [number, number, number, number, "gold" | "orange" | "red" | "pine", ("gold" | "orange" | "red")?][];
  /** Weed on the river bed and stones between it: where, and how large. */
  weed: [number, number][];
  stones: [number, number][];
}

/** Lays the river in a scene: its camera, the hills behind it, its bank, its water and its bed, and those who pass. */
export function river(scene: Scene, kit: Kit, o: BankOptions): Traffic {
  stage(scene, 0.34);
  scene.key = [-0.5, 0.72, 0.52];
  scene.light = "day";
  scene.lampColour = "#FFDCA0";
  scene.air.rise = [1.1, 0.5, 0.66, 0.9];
  // Hills in three colours, then the sky from high up to where it meets them, then the Sun.
  const sky: [number, string][] = [[0, "#A2573C"], [0.25, "#CE8644"], [0.5, "#EDBE78"], [0.6, "#7FBDC9"], [0.86, "#FCE6B8"], [1, "#FFF7DC"]];
  scene.sky = skyLike("look-dune-dusk", { stops: sky.map(([pos, color]) => ({ pos, color })), handles: [{ x: 0.24, y: 0.25 }, { x: 0.5, y: 0.35 }], params: { a: 6, b: 0.3, c: 0.75, d: 0.5 }, loop: 60 });
  const made = stuff(kit);
  const { turf, soil, stone, river: water, foam, gold, orange, red, cream, fur, fox } = made;
  const { half } = LINE;
  const { bed, front, bank } = RIVER;
  // Both ends of a place are the same, so that the next one fits.
  const inside = (x: number) => step(half, half - 0.7, Math.abs(x));
  const shore = (x: number) => RIVER.shore + inside(x) * (0.05 * noise(x * 1.7, 4, 1) - (o.bay?.(x) ?? 0));
  const ground = (x: number, z: number) => bank + 0.1 * step(-0.5, -1.9, z) + inside(x) * ((o.hill?.(x, z) ?? 0) + 0.03 * noise(x * 1.4, 2, z * 1.4));
  const leaf = (x: number, z: number) => shadeOf(Math.floor(x / 0.042), Math.floor(z / 0.05));
  land(scene, {
    hill: ground,
    deep: () => -bed + 0.26,
    cut: (x, y, z) => Math.min(o.cut?.(x, y, z) ?? 9, Math.max(shore(x) - z, bed - y)),
    paint: (x, y, z, up, below) => {
      if (z > shore(x) - 0.02 && y < bed + 0.03) {
        // The bed: pebbles, with sand between them.
        const [i, j] = [Math.floor(x / 0.11 + (Math.floor(z / 0.085) % 2) * 0.5), Math.floor(z / 0.085)];
        if (up > 0.5 || y > bed - 0.05) return z < front - 0.05 ? null : shadeOf(i, j) > 0.72 ? { mat: stone, tone: 0.7 + 0.3 * shadeOf(i, j + 3) } : { mat: cream, tone: 0.6 + 0.06 * noise(x * 3, 1, z * 9) };
        return { mat: soil, tone: 0.66 + 0.2 * noise(x * 6, y * 9, z * 6) + (shadeOf(Math.floor(x / 0.09), Math.floor(y / 0.06)) > 0.86 ? 0.4 : 0) };
      }
      const own = o.paint?.(x, y, z, up, below);
      if (own) return own;
      if (up > 0.45 && below < 0.09) {
        const fallen = leaf(x, z);
        if (fallen > 0.915) return { mat: [gold, orange, red][Math.floor(fallen * 1000) % 3], tone: 1.05 };
        return { mat: turf, tone: 0.9 + 0.26 * noise(x * 1.8, 0, z * 1.8) + 0.12 * noise(x * 8, 3, z * 8) };
      }
      return below < 0.06 ? { mat: turf, tone: 0.72 } : { mat: soil, tone: 0.8 + 0.2 * noise(x * 6, y * 6, z * 6) };
    },
  });
  // Grass hangs over the edge of the bank.
  for (let x = -half + 0.03; x < half; x += 0.031) if ((o.cut?.(x, bank, shore(x)) ?? 9) > 0.05) for (let k = 0; k < 1 + Math.floor(shadeOf(x * 31) * 2.6); k++) scene.disc({ at: [x, ground(x, shore(x)) - 0.012 - k * 0.032, shore(x) + 0.016], faces: [0, 0.4, 1], r: 0.024, mat: turf, tone: 1 - 0.14 * k });

  // The water: its top goes up and down with the waves, and what stands on the bank lies in it as short strokes.
  scene.air.wave = 0.02;
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - half, shore(x) - 0.05 - z, z - front, y, -0.16 - y) * 0.9, [0, 0, 0.35], half + 1),
    (x, _y, z, _nx, up) => {
      if (up < -0.2) return null;
      if (up < 0.5) return { mat: water, tone: 1.2 };
      const near = z - shore(x);
      if (near < 0.035 + 0.03 * noise(x * 5, 2, z * 5)) return { mat: foam, tone: 0.94 };
      const stroke = noise(x * 2.8, 9, z * 23);
      if (near < 0.66 && stroke > near * 1.5 - 0.42) for (const [at, wide, mat] of o.mirrors) if (Math.abs(x - at + 0.1 * stroke) < wide * (1 - near * 0.35)) return { mat: made[mat], tone: 0.8 - 0.1 * near };
      return { mat: water, tone: fract(z / 0.15 + 0.7 * noise(x * 0.7, 1, z * 1.6)) < 0.17 ? 1.24 : 0.88 + 0.1 * noise(x * 1.2, 3, z * 4) };
    },
    { moves: DISC.wave, shadow: false }
  );
  // Seen from the side it gets darker towards the bed, and the Sun shines down into it.
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - half, shore(x) - 0.05 - z, z - front + 0.015, y + 0.06, bed - y) * 0.9, [0, bed / 2, 0.35], half + 1),
    (x, y, z, _nx, up, ahead) => {
      if (Math.abs(up) > 0.5 || ahead < -0.4) return null;
      const down = clamp(y / bed, 0, 1);
      const shaft = step(0.24, 0.1, Math.abs(fract((x + y * 0.5) / 1.24 + 0.16 * noise(x * 0.8, 1, 1)) - 0.5));
      return { mat: water, tone: 1.12 - 0.66 * down + 0.2 * shaft * (1 - down) + 0.05 * noise(x * 3, y * 14, z) };
    },
    { shadow: false }
  );
  for (let x = -half + 0.006; x < half; x += 0.0134) for (const y of [0.003, -0.008]) scene.disc({ at: [x, y, front + 0.004], faces: [0, 0.3, 1], r: 0.0116, mat: water, tone: 1.9, moves: DISC.wave, light: [1, 0.6, 0, 0] });
  for (let k = 0; k < 46; k++) scene.disc({ at: [kit.between(-half, half), 0.012, kit.between(-0.15, front - 0.03)], faces: [0, 1, 0.5], r: 0.0125, mat: foam, moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  const leaves = { gold, orange, red };
  for (const [x, z, h, r, mat, other] of o.trees) scene.put(mat === "pine" ? kit.pine(h, r, { tiers: 5 }) : kit.tree(h, r, { mat: leaves[mat], with: leaves[other ?? mat], bark: "dark" }), [x, ground(x, z) - 0.02, z]);
  for (const [x, h] of o.weed) scene.put(kit.weed(h, { mat: "pine", blades: 4, wide: 0.7 }), [x, bed, 1.22 + 0.1 * shadeOf(x)]);
  for (const [x, r] of o.stones) scene.put(kit.boulder(r, Math.round(x * 10) + 70, { mat: stone, moss: turf }), [x, bed - 0.01, 1.18 + 0.14 * shadeOf(x, 2)]);
  kit.falling(64, [half, 1.7], (x, z) => (z > shore(x) ? 0.01 : ground(x, z)), [gold, orange, red], { r: 0.017, height: 2.9, sway: 0.2, wind: 0.6, times: 1, inside: (_x, z) => z < front - 0.05 });

  // The canoe, with a bear at the paddle, a fox cub, a rabbit, and a fish that waits in the dark water below.
  const [X, Z] = [CANOE.home, CANOE.z];
  const who = scene.follower({ home: [X, 0, Z], from: [-CANOE.reach, 0, Z], to: [CANOE.reach, 0, Z], speed: 1.5, strolls: 70, line: true });
  const bobs = { move: [0, 0.009, 0] as Vec3, beats: 9, with: { who } };
  const hull = scene.part(bobs);
  scene.put(new Thing()
    .with(canoe(made))
    .with(whole(critterOf(kit, "fox", { fur: fox, pale: cream, sits: true, scarf: made.white })), [0.27, 0.045, 0.012], -0.1, 0.7)
    .with(whole(critterOf(kit, "rabbit", { fur: cream, pale: made.white, sits: true, coat: made.brass })), [-0.27, 0.045, 0.012], 0.1, 0.7), [X, 0, Z], { part: hull });
  const bear = critterOf(kit, "bear", { fur, pale: cream, coat: made.turf, sits: true, left: "front", right: "front", hat: ["straw", made.brass] });
  scene.put(bear.body, [X, 0.055, Z], { part: hull });
  scene.put(bear.head, [X, 0.055 + bear.neck[1], Z], { part: scene.part({ ...bobs, pivot: [X, 0.055 + bear.neck[1], Z], watch: { front: [0, 0, 1], most: 0.8 } }) });
  const paddle = new Thing().add(tipped(together(...[-1, 1].map((s) => ellipsoid(s * 0.36, 0, 0, 0.07, 0.036, 0.014))), [0, 0, 0], [0, 0, 1], -0.3), made.white);
  for (let u = -0.32; u < 0.32; u += 0.0125) paddle.disc({ at: [u, -0.3 * u, 0], faces: [0, 0.2, 1], r: 0.0108, mat: made.dark, tone: 1.2 });
  scene.put(paddle, [X, 0.21, Z + 0.155], { part: scene.part({ ...bobs, pivot: [X, 0.21, Z + 0.155], axis: [0, 0, 1], swing: 0.5, beats: 0, with: { who, pace: 4.2 } }) });
  const wake = scene.part({ with: { who, when: "goes" } });
  for (let k = 0; k < 44; k++) scene.disc({ at: [X + (k % 2 ? 1 : -1) * (0.5 + 0.012 * k * kit.rnd()), 0.022, Z + kit.between(-0.12, 0.13)], faces: [0, 0.8, 0.6], r: kit.between(0.012, 0.024), mat: foam, moves: DISC.part + wake, light: [1, 0.8, 0, 0] });
  const over: Vec3 = [X, -0.12, Z];
  const leaps = scene.part({ pivot: over, axis: [0, 0, 1], shown: [0, CANOE.leap * 2, 0], with: { who } });
  scene.put(trout(made), [over[0], over[1] - CANOE.leap, over[2]], { part: leaps });
  const plop = scene.burst({ who, at: [X - CANOE.leap + 0.02, 0.02, Z], count: 30, mat: foam, r: 0.02, speed: 0.95, gravity: 3.4, seconds: 0.9, spread: 0.5, wide: 0.04 });

  // Those who pass.
  const [ship, wheel] = [scene.part({ away: true, move: [0, 0.008, 0], beats: 7 }), scene.part({ away: true, pivot: [WHEEL[0], WHEEL[1], STEAMER.z], axis: [0, 0, 1], turns: -11 })];
  const her = steamer(kit, made);
  scene.put(her.ship, [0, 0, STEAMER.z], { part: ship });
  scene.put(her.wheel, [WHEEL[0], WHEEL[1], STEAMER.z], { part: wheel });
  const flock = geese(made);
  const G: Vec3 = [0, GEESE.y, GEESE.z];
  const wings = [
    [flock.bodies, scene.part({ away: true, move: [0, -0.014, 0], beats: 25 })],
    [flock.near, scene.part({ away: true, pivot: G, axis: ROW, swing: 0.62, beats: 25 })],
    [flock.far, scene.part({ away: true, pivot: G, axis: ROW, swing: -0.62, beats: 25 })],
  ] as const;
  for (const [thing, part] of wings) scene.put(thing, G, { part });
  const pace = { steamer: (2 * STEAMER.out) / STEAMER.seconds, geese: (2 * GEESE.out) / GEESE.seconds };
  return {
    ...made,
    ground,
    steamerAt: (x) => (x + STEAMER.out - STEAMER.half) / pace.steamer,
    steamerGone: (x) => (x + STEAMER.out + STEAMER.half) / pace.steamer,
    geeseAt: (x) => (GEESE.out - GEESE.half - x) / pace.geese,
    geeseGone: (x) => (GEESE.out + GEESE.half - x) / pace.geese,
    calls(steamers, flocks) {
      const way = (y: number, z: number): [Vec3, Vec3] => [[-half, y, z], [half, y, z]];
      scene.spot("Let a fish leap the canoe", { who, at: [X, 0.16, Z] }, 0.42, act.spin(leaps, 1.5, 1), act.burst(plop, 0.92));
      scene.spot("Send the steamer down the river", way(0.1, STEAMER.z), 0.3, ...[ship, wheel].map((part) => act.pass(part, STEAMER.seconds, [STEAMER.out, 0, 0])), ...steamers.map(act.late));
      scene.spot("Send the wild geese south", way(GEESE.y, GEESE.z), 0.36, ...wings.map(([, part]) => act.pass(part, GEESE.seconds, [-GEESE.out, 0, 0])), ...flocks.map(act.late));
    },
  };
}

/** A trout on its back that heads for +x: it waits at the bottom of the circle it leaps along. */
function trout({ stone, white, fox, black }: Stuff): Thing {
  return new Thing()
    .add(melted(0.02, ellipsoid(0, 0, 0, 0.14, 0.056, 0.04), ellipsoid(0.1, 0.004, 0, 0.055, 0.04, 0.034)), (x, y) => (y > 0.02 ? white : Math.abs(y) < 0.012 && x < 0.1 ? fox : { mat: stone, tone: noise(x * 40, y * 40, 1) > 0.3 ? 0.6 : 1.1 }))
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.012, Math.abs(y) - (-x - 0.1) * 0.75, x + 0.11, -x - 0.2), [-0.16, 0, 0], 0.1), { mat: stone, tone: 0.9 })
    .add(tipped(ellipsoid(0, -0.06, 0, 0.034, 0.03, 0.01), [0, -0.06, 0], [0, 0, 1], 0.5), fox)
    .add(upright(0.1, -0.012, 0.034, 0.012, 0.008), black);
}

export interface ShoalOptions {
  /** The places it swims through while nobody points: x and y, before the front of the water. */
  through: [number, number][];
  /** What it is, heading for +x. */
  fish: Thing[];
  /** How far one is behind the other. */
  gap: number;
  speed?: number;
  laps?: number;
}

/** Fish that swim along the front of the river in a row, and come to the pointer. Gives the first one's number. */
export function shoal(scene: Scene, { through, fish, gap, speed = 1.1, laps = 1 }: ShoalOptions): number {
  const Z = RIVER.front + 0.2;
  const at = ([x, y]: [number, number]): Vec3 => [x, y, Z];
  const box = { from: [-3.5, -0.62, Z] as Vec3, to: [3.5, -0.16, Z] as Vec3 };
  const first = scene.followers.length;
  fish.forEach((one, k) => {
    const home: Vec3 = [through[0][0] - k * gap, through[0][1], Z];
    const who = k ? scene.follower({ home, front: [1, 0, 0], after: { who: first, gap: gap * k } }) : scene.follower({ home, front: [1, 0, 0], ...box, speed, circles: 0.16, round: { through: through.map(at), laps } });
    scene.put(one, home, { part: scene.part({ pivot: home, swing: 0.16, beats: 0, start: k * 1.7, with: { who, pace: 16 } }) });
  });
  return first;
}
