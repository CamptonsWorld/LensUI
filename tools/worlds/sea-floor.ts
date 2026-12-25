/**
 * The bottom of the sea across several screens (line.ts). A whale and her calf swim to the left in the
 * open water behind every place, a submarine goes to the right in front, along a row of lights, and a
 * dolphin with a ball swims to the pointer (leads.ts).
 */
import type { WorldAct } from "../../src/studio/backdrop/engine/world-file";
import { leaning, upright } from "./extras";
import type { Kit } from "./kit";
import { ballDolphin } from "./leads";
import { LINE, land, stage, type LandOptions } from "./line";
import { act, type Scene, Thing } from "./sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the line is made of. A place may give `grass`, `pine`, `roof`, `wood` and `bloom` other
 *  colours: neither the sand nor what swims past has any of those. */
export const COLOURS = { rock: "#8791C6", grass: "#A8BE48", wall: "#F6DFB6", roof: "#FF8B52", wood: "#9C6B52", water: "#5F97DC", light: "#FFD873", pine: "#1E8D7E", cloth: "#F05C49", bloom: "#FF8DBE", metal: "#93A6CC", snow: "#F0FBFA" } as const;

/** How high and how far back the whale and the submarine pass. Leave the submarine's way free from 0.15 up. */
export const LANE = { whale: { y: 1.42, z: -1.28 }, sub: { y: 0.5, z: 1.0 } } as const;
/** They start and stop this far from the middle, out of sight. */
const OUT = 7.9;
const WHALE_S = 19;
const SUB_S = 10.5;
/** Half the length of each. */
const HALF = { whale: 1.6, sub: 0.75 };

const HULL = { surface: "cloth", gain: 1.02, glow: 0.3, grain: 0.04 } as const;
const BELLY = { surface: "snow", gain: 0.92, glow: 0.4, grain: 0.05 } as const;

/** Where the tail of a whale begins to swing. */
const JOINT = 0.98;
const ROLL = -0.34;

/** A whale, 3.2 long, heading for -x: her body, and her tail to swing around (JOINT, 0, 0). */
function whale(kit: Kit): { body: Thing; tail: Thing } {
  const [blue, pale, black] = [kit.mat("whale", { surface: "water", gain: 0.72, glow: 0.3, grain: 0.1 }), kit.mat("belly", BELLY), kit.mat("black")];
  const girth = (x: number) => (x < -1.55 ? -1.55 - x - 0.02 - 2 * (-1.55 - x) : x < -0.5 ? 0.37 * Math.sqrt(Math.max(0, 1 - Math.abs((x + 0.5) / 1.06) ** 2.3)) : 0.055 + 0.315 * (0.5 + 0.5 * Math.cos(Math.PI * clamp((x + 0.5) / 1.95, 0, 1))) ** 0.9);
  const middle = (x: number) => 0.07 * clamp((x + 0.4) / 1.6, 0, 1) - 0.05 * clamp((-0.7 - x) / 0.8, 0, 1);
  const trunk = shape((x, y, z) => (flat(y - middle(x), z * 1.04) - girth(x)) * 0.72, [-0.1, 0, 0], 1.75);
  /** How far down the blue goes: low along her side, high where her mouth is. */
  const line = (x: number) => (x < -0.75 ? mix(-0.3, 0.06, clamp((-0.75 - x) / 0.7, 0, 1)) : -0.3 - 0.5 * clamp((x + 0.2) / 1.1, 0, 1));
  const skin = (x: number, y: number, z: number) => {
    const down = (y - middle(x)) / Math.max(0.05, girth(x));
    if (x < -0.72 && Math.abs(down - line(x)) < 0.07) return { mat: blue, tone: 0.5 };
    if (down < line(x)) return { mat: pale, tone: x < 0.35 && fract((Math.atan2(z, -(y - middle(x))) / Math.PI) * 9 + 0.2) < 0.28 ? 0.74 : 1 };
    return { mat: blue, tone: (noise(x * 9, y * 9, z * 9) > 0.42 ? 1.3 : 1) + 0.1 * noise(x * 3, y * 3, z * 3) };
  };
  const flipper = (side: number) => tipped(tipped(ellipsoid(-0.32, -0.2, side * 0.27, 0.35, 0.03, 0.1), [-0.62, -0.2, side * 0.27], [0, 0, 1], -0.5), [-0.62, -0.2, side * 0.27], [0, 1, 0], -side * 0.55);
  const body = new Thing()
    .add(shape((x, y, z) => Math.max(trunk.dist(x, y, z), x - JOINT - 0.07), trunk.centre, trunk.reach), skin)
    .add(tipped(ellipsoid(0.5, 0.27, 0, 0.1, 0.075, 0.022), [0.5, 0.27, 0], [0, 0, 1], -0.4), blue)
    .add(flipper(1), (_x, _y, _z, _nx, ny) => ({ mat: ny > 0 ? blue : pale, tone: ny > 0 ? 1.12 : 0.9 }))
    .add(sphere(-0.93, -0.045, 0.312, 0.027), black, { shadow: false })
    .disc({ at: [-0.94, -0.032, 0.342], faces: [-0.2, 0.2, 1], r: 0.0105, mat: pale });
  for (const [x, y] of [[-1.44, 0.1], [-1.34, 0.17], [-1.22, 0.2], [-1.36, 0.08], [-1.1, 0.24]]) body.disc({ at: [x, y, Math.sqrt(Math.max(0, girth(x) ** 2 - (y - middle(x)) ** 2)) + 0.012], faces: [-0.3, 0.4, 1], r: 0.019, mat: pale, tone: 0.9 });
  const lobe = (side: number) => tipped(ellipsoid(1.52, 0.07, side * 0.22, 0.115, 0.024, 0.27), [1.45, 0.07, 0], [0, 1, 0], -side * 0.42);
  const tail = new Thing()
    .add(shape((x, y, z) => Math.max(trunk.dist(x, y, z), JOINT - 0.06 - x, x - 1.42), [1.2, 0.05, 0], 0.4), skin)
    .add(tipped(melted(0.04, lobe(1), lobe(-1)), [1.45, 0.07, 0], [1, 0, 0], 0.62), (x) => ({ mat: blue, tone: x > 1.6 ? 1.25 : 1.04 }));
  // She rolls a little to this side, which shows her white throat.
  return { body: leaning(body, [1, 0, 0], ROLL), tail: leaning(tail, [1, 0, 0], ROLL) };
}

/** A small submarine, heading for +x, with a cat at the wheel behind its glass nose. */
function submarine(kit: Kit): Thing {
  const t = new Thing();
  const [red, cream, brass, lit, black, iron, glass, ginger, bubble] = [
    kit.mat("hull", HULL),
    kit.mat("trim", { gain: 1.04, glow: 0.4 }),
    kit.mat("brass", { gain: 0.74, glow: 0.3 }),
    kit.mat("lit"),
    kit.mat("black"),
    kit.mat("iron"),
    kit.mat("glass", { surface: "water", gain: 1.5, glow: 0.5, grain: 0.02, soft: true }),
    kit.mat("ginger", { gain: 0.66, glow: 0.4 }),
    kit.mat("splash"),
  ];
  const NOSE = 0.34;
  const hull = melted(0.06, ellipsoid(0, 0, 0, 0.6, 0.245, 0.22), pole([-0.3, 0.01, 0], [-0.64, 0.03, 0], 0.13, 0.05));
  t.add(without(shape((x, y, z) => Math.max(hull.dist(x, y, z), x - NOSE), hull.centre, hull.reach), sphere(0.42, 0, 0, 0.19)), (x, y, _z, nx) => {
    if (x > NOSE - 0.012 || (nx > 0.3 && x > 0.2)) return { mat: iron, tone: 1.1 };
    if (Math.abs(y + 0.055) < 0.022) return { mat: brass, tone: 1.05 };
    return y < -0.055 ? { mat: cream, tone: 1 } : { mat: red, tone: fract(x / 0.2 + 0.1) < 0.07 ? 0.8 : 1.02 };
  });
  t.add(shape((x, y, z) => flat(x - NOSE, flat(y, z) - 0.208) - 0.022, [NOSE, 0, 0], 0.25), brass);
  for (const x of [-0.3, -0.09, 0.12]) {
    const out = 0.22 * Math.sqrt(1 - (x / 0.6) ** 2 - (0.07 / 0.245) ** 2);
    t.add(tipped(cylinder(x, 0.07, out, 0.062, 0.016, 0.005), [x, 0.07, out], [1, 0, 0], Math.PI / 2 - 0.22), (X, y) => (flat(X - x, y - 0.07) > 0.042 ? brass : lit));
  }
  // The cat behind the glass: its edge and one bright arc are all that shows of the nose.
  t.with(
    new Thing()
      .add(melted(0.03, sphere(0, 0, 0, 0.082), ellipsoid(0, -0.13, -0.02, 0.08, 0.09, 0.06)), (_x, y) => (y < -0.07 ? { mat: iron, tone: 1.6 } : ginger))
      .add(together(...[-1, 1].map((s) => tipped(shape((x, y, z) => Math.max(Math.abs(x - s * 0.05) + (y - 0.06) * 0.55 - 0.034, 0.05 - y, Math.abs(z) - 0.018) * 0.8, [s * 0.05, 0.08, 0], 0.07), [s * 0.05, 0.06, 0], [0, 0, 1], -s * 0.25))), { mat: ginger, tone: 0.92 })
      .add(ellipsoid(0, -0.03, 0.068, 0.036, 0.026, 0.026), { mat: cream, tone: 1 })
      .add(together(sphere(-0.034, 0.012, 0.074, 0.0135), sphere(0.034, 0.012, 0.074, 0.0135)), black, { shadow: false }),
    [0.41, 0.03, 0.03],
    0.62
  );
  for (let k = 0; k < 40; k++) {
    const a = -1.45 + (k / 39) * 2.9;
    t.disc({ at: [NOSE + 0.02 + 0.24 * Math.cos(a), 0.215 * Math.sin(a), 0.06], faces: [0.2, 0.1, 1], r: 0.0135, mat: glass, tone: a > 0 ? 1.1 : 0.7 });
    if (k < 12) t.disc({ at: [NOSE + 0.02 + 0.185 * Math.cos(0.45 + k * 0.055), 0.165 * Math.sin(0.45 + k * 0.055), 0.12], faces: [0.2, 0.2, 1], r: 0.014, mat: glass, tone: 1.25 });
  }
  // Tower with its periscope, fins, screw and skids.
  t.add(box(-0.08, 0.27, 0, 0.15, 0.085, 0.085, 0.04), (x, y, _z, _nx, _ny, nz) => (nz > 0.6 && y > 0.25 && y < 0.31 && Math.abs(x + 0.08) < 0.09 && Math.abs(fract((x + 0.08) / 0.09) - 0.5) > 0.14 ? lit : y > 0.335 ? { mat: cream, tone: 1 } : red))
    .add(together(pole([-0.12, 0.34, 0], [-0.12, 0.52, 0], 0.016), pole([-0.12, 0.52, 0], [-0.05, 0.52, 0], 0.02, 0.026)), brass)
    .add(together(box(-0.6, 0.15, 0, 0.07, 0.11, 0.016, 0.006), box(-0.6, -0.1, 0, 0.07, 0.1, 0.016, 0.006), box(-0.6, 0.03, 0.13, 0.07, 0.016, 0.1, 0.006)), red)
    .add(shape((x, y, z) => Math.max(Math.abs(flat(y - 0.03, z) - 0.15) - 0.014, Math.abs(x + 0.71) - 0.035), [-0.71, 0.03, 0], 0.18), brass)
    .add(upright(-0.72, 0.03, 0, 0.05, 0.02), iron)
    .add(together(pole([-0.34, -0.31, 0.12], [0.3, -0.31, 0.12], 0.018), pole([-0.22, -0.31, 0.12], [-0.2, -0.18, 0.1], 0.014), pole([0.16, -0.31, 0.12], [0.14, -0.18, 0.1], 0.014)), iron)
    .add(sphere(0.36, -0.235, 0.07, 0.045), { mat: lit, tone: 1.05 }, { shadow: false })
    .lamp([0.42, -0.23, 0.08], { reach: 0.5, power: 0.7, halo: 0.16 })
    .with(leaning(kit.beam(1.05, 0.035, 0.2, { count: 150, group: 0, r: 0.016 }), [1, 0, 0], 0.16), [0.4, -0.23, 0.08], Math.PI / 2);
  for (let k = 0; k < 22; k++) t.disc({ at: [-0.82 - 0.045 * k - 0.03 * kit.rnd(), 0.03 + kit.between(-0.05, 0.05) + 0.012 * k, kit.between(-0.08, 0.08)], faces: [0, 0.3, 1], r: kit.between(0.016, 0.034), mat: bubble, light: [1, 0.8, 0, 0] });
  return t;
}

/** What a place needs to know of the two that pass, and where somebody touches the water to call them. */
export interface Swimmers {
  /** Seconds after the whale sets off until her nose is at `x`, and until her calf has left there. She comes from the right. */
  whaleAt(x: number): number;
  whaleGone(x: number): number;
  /** The same for the submarine, which comes from the left. */
  subAt(x: number): number;
  subGone(x: number): number;
  /** The white of the whale's belly and the red of the submarine, for a place to use as well. */
  pale: number;
  red: number;
  /** The two things to touch that call them. What goes with each of them at this place comes along. */
  calls(whale: WorldAct[], sub: WorldAct[]): void;
}

/** Lays the line through a scene: its camera, its water, a row of lights to steer by, and the two that pass. */
export function seaway(scene: Scene, kit: Kit): Swimmers {
  stage(scene, 0.27);
  scene.key = [-0.22, 0.86, 0.46];
  scene.light = "dusk";
  scene.lampColour = "#FFE09A";
  scene.air.rise = [1.25, 0.62, 2.4, 1.4];
  scene.sky = skyLike("light-cathedral", { stops: ["#083C68", "#0C6492", "#1B9CB6", "#7BE6D8", "#F2FFF0"], handles: [{ x: 0.5, y: -0.5 }], params: { a: 16, b: 1 }, softness: 0.9 });
  const [light, iron, pale] = [kit.mat("lit"), kit.mat("iron"), kit.mat("belly", BELLY)];
  for (let x = -5.25; x < LINE.half; x += 1.5) {
    scene.add(pole([x, -0.02, 1.36], [x, 0.3, 1.36], 0.009), iron, { sway: (_x, y) => clamp(y * 1.4, 0, 0.5), shadow: false });
    scene.add(sphere(x, 0.34, 1.36, 0.042), light, { sway: () => 0.5, shadow: false });
  }
  kit.falling(90, [LINE.half, 1.6], () => 0.02, [pale], { r: 0.0115, height: 3.1, sway: 0.16, wind: 0.15, times: 1 });

  const [body, tail, calf, sub] = [
    scene.part({ away: true, move: [0, 0.045, 0], beats: 5 }),
    scene.part({ away: true, pivot: [JOINT, LANE.whale.y, LANE.whale.z], axis: [0, 0, 1], swing: 0.2, move: [0, 0.045, 0], beats: 5 }),
    scene.part({ away: true, pivot: [0.7, LANE.whale.y + 0.57, LANE.whale.z], axis: [0, 0, 1], swing: 0.07, move: [0, 0.03, 0], beats: 8, start: 1 }),
    scene.part({ away: true, move: [0, 0.03, 0], beats: 6 }),
  ];
  const her = whale(kit);
  scene.put(her.body, [0, LANE.whale.y, LANE.whale.z], { part: body });
  scene.put(her.tail, [0, LANE.whale.y, LANE.whale.z], { part: tail });
  scene.put(new Thing().with(her.body).with(her.tail), [0.7, LANE.whale.y + 0.57, LANE.whale.z], { size: 0.4, part: calf });
  scene.put(submarine(kit), [0, LANE.sub.y, LANE.sub.z], { part: sub });
  const red = kit.mat("hull", HULL);
  const dolphin = ballDolphin(scene, kit, { pale, red });
  const pace = { whale: (2 * OUT) / WHALE_S, sub: (2 * OUT) / SUB_S };
  return {
    whaleAt: (x) => (OUT - HALF.whale - x) / pace.whale,
    whaleGone: (x) => (OUT + HALF.whale - x) / pace.whale,
    subAt: (x) => (x + OUT - HALF.sub) / pace.sub,
    subGone: (x) => (x + OUT + HALF.sub) / pace.sub,
    pale,
    red,
    calls(whales, subs) {
      const way = (y: number, z: number): [Vec3, Vec3] => [[-LINE.half, y, z], [LINE.half, y, z]];
      dolphin();
      scene.spot("Send the submarine through", way(LANE.sub.y - 0.1, LANE.sub.z), 0.34, act.pass(sub, SUB_S, [OUT, 0, 0]), ...subs.map(act.late));
      scene.spot("Call the whale and her calf", way(LANE.whale.y + 0.1, LANE.whale.z), 0.5, ...[body, tail, calf].map((part) => act.pass(part, WHALE_S, [-OUT, 0, 0])), ...whales.map(act.late));
    },
  };
}

/** The sea floor of a place: sand in ripples, with light dancing on it. `paint` covers what is something else. */
export function seabed(scene: Scene, kit: Kit, o: Omit<LandOptions, "paint"> & { paint?: LandOptions["paint"] } = {}): (x: number, z: number) => number {
  const [sand, stone] = [kit.mat("sand", { gain: 1.04, glow: 0.42 }), kit.mat("stone", { gain: 1.1, glow: 0.26 })];
  const web = (x: number, z: number) => (Math.min(Math.abs(noise(x * 1.9 + 3, 1, z * 1.9)), Math.abs(noise(x * 2.3, 7, z * 2.3 + 5))) < 0.055 ? 1.2 : 1);
  return land(scene, {
    ...o,
    paint: (x, y, z, up, below) => {
      const own = o.paint?.(x, y, z, up, below);
      if (own) return own;
      if (up > 0.45 && below < 0.1) return { mat: sand, tone: (0.86 + 0.07 * Math.sin((z + 0.24 * noise(x * 1.1, 3, z * 1.1)) * 30 + x * 2)) * web(x, z) };
      if (below < 0.13 + 0.05 * noise(x * 3, 1, z * 3)) return { mat: sand, tone: 0.8 };
      return { mat: stone, tone: (fract((y + 0.08 * noise(x * 1.2, y, 4)) / 0.17) < 0.45 ? 0.98 : 0.72) + 0.12 * noise(x * 7, y * 7, 2) };
    },
  });
}

/** An octopus sitting down, 0.4 tall, its arms spread to the front. */
export function octopus(kit: Kit, mat: number, dots: number): Thing {
  const [white, black] = [kit.mat("belly", BELLY), kit.mat("black")];
  const t = new Thing()
    .add(melted(0.05, ellipsoid(0, 0.25, -0.02, 0.112, 0.135, 0.105), ellipsoid(0, 0.12, 0.02, 0.1, 0.075, 0.09)), (x, y, z) => (y > 0.2 && noise(x * 19, y * 19, z * 19) > 0.34 ? dots : { mat, tone: 1 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.05, 0.165, 0.088, 0.036))), { mat: white, tone: 1.05 }, { shadow: false })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.047, 0.162, 0.119, 0.0165))), black, { shadow: false });
  for (let k = 0; k < 7; k++) {
    const a = -0.5 + (k / 6) * (Math.PI + 1);
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    t.add(melted(0.012, pole([cx * 0.06, 0.09, cz * 0.06], [cx * 0.17, 0.03, cz * 0.15], 0.036, 0.027), pole([cx * 0.17, 0.03, cz * 0.15], [cx * 0.26 + 0.02 * cz, 0.06, cz * 0.22], 0.027, 0.014)), { mat, tone: k % 2 ? 0.94 : 1.08 });
  }
  return t;
}

/** Coral in one of three ways of growing, `h` high. */
export function coral(kit: Kit, kind: "branches" | "fan" | "brain", h: number, mat: number): Thing {
  const t = new Thing();
  if (kind === "brain") return t.add(ellipsoid(0, h * 0.4, 0, h * 0.72, h * 0.6, h * 0.66), (x, y, z) => ({ mat, tone: Math.abs(noise(x * 9 / h, y * 9 / h, z * 9 / h)) < 0.14 ? 0.7 : 1.08 }));
  const grow = (from: Vec3, way: Vec3, long: number, r: number, left: number) => {
    const to: Vec3 = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
    t.add(capsule(from, to, r), (_x, y) => ({ mat, tone: 0.78 + (0.42 * y) / h }));
    if (!left) return;
    for (const side of left > 1 ? [-1, 0, 1] : [-1, 1]) {
      const [a, b] = [side * kit.between(0.45, 0.8), kind === "fan" ? 0 : kit.between(-0.7, 0.7)];
      const [x, y, z] = [way[0] + a, Math.max(0.35, way[1]), way[2] + b];
      const l = Math.hypot(x, y, z);
      grow(to, [x / l, y / l, z / l], long * 0.72, r * 0.78, left - 1);
    }
  };
  grow([0, -0.02, 0], [0, 1, 0], h * 0.36, h * 0.085, 3);
  return t;
}
