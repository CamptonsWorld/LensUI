/** More to set down in a world: people, beasts, crystals, clouds, wheels. Each stands at (0, 0, 0) and faces +z, as in kit.ts. */
import { DISC, type WorldAct, type WorldFollower, type WorldNear } from "../../src/studio/backdrop/engine/world-file";
import { Followers } from "../../src/studio/backdrop/engine/world-follow";
import { Rails } from "../../src/studio/backdrop/engine/world-rails";
import { actAt } from "../../src/studio/backdrop/engine/world-touch";
import type { Colour, Kit } from "./kit";
import { act, Thing, type Paint, type Painter, type Scene } from "./sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, mix, noise, pole, shape, sphere, tipped, together, turning, uneven, unit, type Shape, type Vec3 } from "./shapes";

/** Somebody who finds the way alone, not one who goes after another. */
type Leader = Extract<WorldFollower, { from: unknown }>;
type Tail = Extract<WorldFollower, { after: unknown }>;
/** How somebody comes to the pointer, or goes after whoever does. */
export type Comes = Omit<Leader, "home" | "front"> | Pick<Tail, "after">;

/** A thing turned around any line through (0, 0, 0): a mast that leans, a house that stands on a round planet. */
export function leaning(t: Thing, axis: Vec3, angle: number): Thing {
  const there = turning(axis, angle);
  const back = turning(axis, -angle);
  const out = new Thing();
  for (const { shape: s, paint, how } of t.solids) {
    const { sway } = how;
    out.add(tipped(s, [0, 0, 0], axis, angle), typeof paint === "function" ? (x, y, z, nx, ny, nz) => paint(...back(x, y, z), ...back(nx, ny, nz)) : paint, {
      ...how,
      ...(sway ? { sway: (x: number, y: number, z: number) => sway(...back(x, y, z)) } : {}),
    });
  }
  for (const d of t.discs) out.disc({ ...d, at: there(...d.at), faces: there(...d.faces) });
  for (const [at, lamp] of t.lamps) out.lamp(there(...at), lamp);
  return out;
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const along = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The turn that takes "up" to a direction `n`. */
export const tilt = (n: Vec3): [Vec3, number] => {
  const across = flat(n[0], n[2]);
  return [across < 0.001 ? [1, 0, 0] : [n[2] / across, 0, -n[0] / across], Math.acos(clamp(n[1], -1, 1))];
};

/** A thing that stands on a ball: its up points away from the middle, along `n`, and `ahead`, if given, is where its front points. */
export function standing(t: Thing, n: Vec3, o: { yaw?: number; ahead?: Vec3 } = {}): Thing {
  const [axis, angle] = tilt(n);
  const there = turning(axis, angle);
  const yaw = o.ahead ? Math.atan2(along(o.ahead, there(1, 0, 0)), along(o.ahead, there(0, 0, 1))) : (o.yaw ?? 0);
  return leaning(new Thing().with(t, [0, 0, 0], yaw), axis, angle);
}

/** A shape turned on a lathe: its radius at each height, from the bottom up. */
export function lathe(at: Vec3, profile: [number, number][]): Shape {
  const [y0, y1] = [profile[0][0], profile[profile.length - 1][0]];
  const outside = (r: number, y: number) => {
    const i = Math.max(1, profile.findIndex(([up]) => up >= y));
    const [a, b] = [profile[i - 1], profile[i]];
    // Where the side runs almost level, the skin is much nearer than it is straight out.
    return ((r - mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]), 0, 1))) * 0.8) / Math.hypot(1, (b[1] - a[1]) / (b[0] - a[0]));
  };
  const wide = Math.max(...profile.map(([, r]) => r));
  return shape((x, y, z) => Math.max(outside(flat(x - at[0], z - at[2]), clamp(y - at[1], y0, y1)), y - at[1] - y1, at[1] + y0 - y), [at[0], at[1] + (y0 + y1) / 2, at[2]], Math.hypot(wide, (y1 - y0) / 2));
}

/** A disc standing upright, turning around x: a wheel, a clock face, a coin. */
export const upright = (x: number, y: number, z: number, r: number, h: number): Shape => tipped(cylinder(x, y, z, r, h, Math.min(0.01, h / 2)), [x, y, z], [0, 0, 1], Math.PI / 2);

/** A gear with spokes, lying flat around (0, 0, 0). */
export const gear = (r: number, teeth: number, thick = 0.022): Shape =>
  shape((x, y, z) => {
    const [d, a] = [flat(x, z), Math.atan2(z, x)];
    const rim = Math.max(d - r - 0.026 * clamp(Math.cos(a * teeth) * 2.4, -1, 1), r * 0.72 - d);
    const spoke = Math.max(Math.abs(Math.sin(a * 2)) * d * 0.5 - 0.024, d - r * 0.8);
    return Math.max(Math.min(rim, spoke, d - r * 0.32), Math.abs(y) - thick) * 0.7;
  }, [0, 0, 0], r + 0.06);

/** Someone small, about 0.44 tall. */
export function person(kit: Kit, o: { coat?: Colour; legs?: Colour; skin?: Colour; hat?: "cap" | "straw" | "hood" | "none"; hatMat?: Colour; wave?: boolean; sits?: boolean } = {}): Thing {
  const t = new Thing();
  const [coat, legs, skin, hat] = [kit.mat(o.coat ?? "cloth"), kit.mat(o.legs ?? "dark"), kit.mat(o.skin ?? "sand"), kit.mat(o.hatMat ?? o.coat ?? "cloth")];
  const up = o.sits ? -0.13 : 0;
  if (o.sits) t.add(together(capsule([-0.035, 0.06, 0], [-0.04, 0.06, 0.12], 0.028), capsule([0.035, 0.06, 0], [0.04, 0.06, 0.12], 0.028)), legs);
  else t.add(together(capsule([-0.035, 0.02, 0], [-0.03, 0.15, 0], 0.028), capsule([0.035, 0.02, 0], [0.03, 0.15, 0], 0.028)), legs);
  t.add(melted(0.03, cone(0, 0.215 + up, 0, 0.082, 0.045, 0.085), sphere(0, 0.29 + up, 0, 0.045)), coat);
  t.add(capsule([-0.06, 0.275 + up, 0.005], [-0.1, 0.17 + up, 0.03], 0.022), coat);
  t.add(o.wave ? capsule([0.06, 0.28 + up, 0], [0.13, 0.4 + up, 0.02], 0.022) : capsule([0.06, 0.275 + up, 0.005], [0.1, 0.17 + up, 0.03], 0.022), coat);
  t.add(sphere(0, 0.37 + up, 0.005, 0.058), skin);
  if (o.hat === "straw") t.add(together(cylinder(0, 0.4 + up, 0, 0.11, 0.01, 0.008), cone(0, 0.43 + up, 0, 0.055, 0.03, 0.03)), hat);
  else if (o.hat === "hood") t.add(melted(0.03, sphere(0, 0.385 + up, -0.015, 0.064), cone(0, 0.45 + up, -0.02, 0.045, 0.005, 0.05)), hat);
  else if (o.hat !== "none") t.add(melted(0.02, ellipsoid(0, 0.405 + up, -0.004, 0.061, 0.035, 0.061), box(0, 0.398 + up, 0.055, 0.04, 0.007, 0.03, 0.006)), hat);
  return t;
}

/** A garden gnome with a beard and one arm up, about 0.5 tall with his hat. */
export function gnome(kit: Kit, coat: Colour, hat: Colour = "cloth"): Thing {
  const [jacket, cap, belt] = [kit.mat(coat), kit.mat(hat), kit.mat("iron")];
  return new Thing()
    .add(together(ellipsoid(-0.045, 0.03, 0.03, 0.036, 0.03, 0.055), ellipsoid(0.045, 0.03, 0.03, 0.036, 0.03, 0.055)), belt)
    .add(melted(0.03, cone(0, 0.13, 0, 0.1, 0.06, 0.09), capsule([-0.075, 0.2, 0], [-0.13, 0.13, 0.05], 0.026), capsule([0.075, 0.2, 0], [0.14, 0.27, 0.03], 0.026)), (_x, y) => (Math.abs(y - 0.11) < 0.016 ? belt : { mat: jacket, tone: 0.85 }))
    .add(sphere(0, 0.265, 0.01, 0.07), kit.mat("sand"))
    .add(melted(0.02, ellipsoid(0, 0.215, 0.055, 0.058, 0.07, 0.03), sphere(0, 0.262, 0.078, 0.02)), (_x, y, z) => (y > 0.25 && z > 0.07 ? kit.mat("bloom") : kit.mat("white")))
    .add(cone(0, 0.4, -0.005, 0.082, 0.006, 0.12), cap);
}

export interface BeastOptions {
  coat: Colour;
  /** Half its length, half its width, half its body's height, and how high its belly is. */
  long: number;
  wide?: number;
  deep?: number;
  legs: number;
  /** How far its head is forward and up from its shoulders. */
  neck?: [number, number];
  head?: number;
  snout?: Colour;
  tail?: "short" | "long" | "bushy" | "none";
  ears?: "up" | "side" | "none";
  thick?: number;
  /** A fleece, or a smooth coat with a painter of its own. */
  wool?: boolean;
  paint?: (x: number, y: number, z: number) => Paint;
}

/** Any four-legged animal, by its measures: a sheep, a cow, a fox, a camel. */
export function beast(kit: Kit, o: BeastOptions): Thing {
  const { long, legs, thick = 0.03 } = o;
  const wide = o.wide ?? long * 0.45;
  const deep = o.deep ?? long * 0.45;
  const mat = kit.mat(o.coat);
  const face = kit.mat(o.snout ?? o.coat);
  const back = legs + deep;
  const [ahead, up] = o.neck ?? [0.1, 0.1];
  const head = o.head ?? long * 0.32;
  const nose: Vec3 = [0, back + deep * 0.4 + up, long * 0.8 + ahead];
  const t = new Thing();
  const paint = o.paint ?? mat;
  const body = ellipsoid(0, back, 0, wide, deep, long);
  const feet = [-1, 1].flatMap((x) => [-1, 1].map((z) => capsule([x * wide * 0.55, back - deep * 0.3, z * long * 0.62], [x * wide * 0.6, thick * 0.5, z * long * 0.64], thick)));
  t.add(together(...feet), o.wool ? face : paint);
  t.add(o.wool ? uneven(body, 0.05, 9, 3) : melted(0.05, body, capsule([0, back + deep * 0.2, long * 0.7], [0, nose[1] - head * 0.2, nose[2] - head * 0.6], thick * 1.6)), paint);
  t.add(ellipsoid(nose[0], nose[1], nose[2], head * 0.62, head * 0.66, head), o.wool ? face : paint);
  if (o.snout) t.add(ellipsoid(nose[0], nose[1] - head * 0.15, nose[2] + head * 0.72, head * 0.42, head * 0.36, head * 0.42), face);
  for (const side of [-1, 1]) {
    const at: Vec3 = [side * head * 0.42, nose[1] + head * 0.55, nose[2] - head * 0.35];
    if (o.ears === "up") t.add(cone(at[0], at[1] + head * 0.25, at[2], head * 0.26, 0.004, head * 0.38), paint);
    else if (o.ears !== "none") t.add(ellipsoid(side * head * 0.8, nose[1] + head * 0.3, at[2], head * 0.4, head * 0.14, head * 0.2), o.wool ? face : paint);
    t.add(sphere(side * head * 0.5, nose[1] + head * 0.16, nose[2] + head * 0.42, Math.max(0.012, head * 0.12)), kit.mat("black"), { shadow: false });
  }
  const rump: Vec3 = [0, back + deep * 0.35, -long * 0.92];
  if (o.tail === "bushy") t.add(uneven(capsule(rump, [0.03, back + deep * 0.9, -long * 1.75], thick * 2.1), 0.02, 12, 2), paint);
  else if (o.tail === "long") t.add(capsule(rump, [0.02, back - deep * 0.8, -long * 1.12], thick * 0.5), paint);
  else if (o.tail !== "none") t.add(sphere(rump[0], rump[1], rump[2] - thick * 0.5, thick * 1.2), paint);
  return t;
}

/** A pointed crystal with six sides. */
export function crystal(kit: Kit, h: number, r: number, mat: Colour, o: { lean?: [number, number]; glow?: number; group?: 0 | 1 } = {}): Thing {
  const m = kit.mat(mat);
  const side = (x: number, z: number) => Math.max(...[0, 1, 2].map((i) => Math.abs(x * Math.cos(i * 1.0472) + z * Math.sin(i * 1.0472))));
  const [lx, lz] = o.lean ?? [0, 0];
  const s = shape((x, y, z) => {
    const across = side(x - lx * y, z - lz * y);
    return Math.max(across - r, across - (h - y) * 0.62, -0.08 - y) * 0.75;
  }, [lx * h * 0.5, h / 2, lz * h * 0.5], h * 0.62 + r);
  const t = new Thing().add(s, (x, y, z, nx) => ({ mat: m, tone: 0.72 + 0.34 * (y / h) + 0.16 * Math.sign(nx) + 0.12 * noise(x * 6, y * 3, z * 6) }));
  if (o.glow) t.lamp([lx * h, h * 0.7, lz * h], { reach: h * 1.7, power: o.glow, group: o.group ?? 0, halo: 0.4 });
  return t;
}

/** A cloud, `w` wide. It has no outline. */
export function cloud(kit: Kit, w: number, seed = 1): Thing {
  const mat = kit.mat("cloud", { surface: "snow", gain: 1.15, grain: 0.05, soft: true });
  const puffs = Array.from({ length: 6 }, (_, i) => {
    const x = (i / 5 - 0.5) * w * 0.8;
    const r = w * (0.13 + 0.13 * Math.sin(Math.PI * (i / 5) + 0.2) * (0.7 + 0.5 * fract(Math.sin(i * 7 + seed) * 91)));
    return ellipsoid(x, r * 0.55, (fract(Math.sin(i * 3 + seed) * 47) - 0.5) * w * 0.18, r, r * 0.8, r * 0.85);
  });
  return new Thing().add(uneven(melted(0.08, ...puffs), 0.03, 6, seed), (_x, y, _z, _nx, ny) => ({ mat, tone: 0.82 + 0.2 * ny + 0.1 * clamp(y / (w * 0.3), 0, 1) }), { shadow: false });
}

/** Lightning from one place to another with one fork, there all at once. It gives a burst for `act.burst`. */
export function lightning(kit: Kit, from: Vec3, to: Vec3, o: { seed?: number; r?: number } = {}): number {
  const { seed = 1, r = 0.05 } = o;
  const { scene } = kit;
  const mat = kit.mat("lightning", { surface: "light", gain: 1.2, glow: 1, soft: true });
  const bolt = scene.burst({ at: from, count: 0, mat, r, speed: 0.05, gravity: 0, seconds: 0.62 });
  const jag = (i: number) => (fract(Math.sin((i + seed) * 12.9898) * 43758.5) - 0.5) * 0.44;
  const stroke = (a: Vec3, b: Vec3, bends: number, thick: number, first: number) => {
    const at = (i: number): Vec3 => [mix(a[0], b[0], i / bends) + (i % bends ? jag(i + first) : 0), mix(a[1], b[1], i / bends), mix(a[2], b[2], i / bends)];
    for (let i = 0; i < bends; i++) {
      const [p, q] = [at(i), at(i + 1)];
      const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / (thick * 0.55));
      for (let k = 0; k < n; k++) scene.disc({ at: [mix(p[0], q[0], k / n), mix(p[1], q[1], k / n), mix(p[2], q[2], k / n)], faces: [0, 0, 1], r: thick * mix(1, 0.6, (i + k / n) / bends), mat, moves: DISC.burst + bolt, start: (0.3 * (i + k / n)) / bends, light: [1, 1, 0, 0] });
    }
    return at;
  };
  const main = stroke(from, to, 6, r, 0);
  const fork = main(3);
  stroke(fork, [fork[0] + (jag(3) > 0 ? -0.42 : 0.42), mix(fork[1], to[1], 0.6), fork[2]], 3, r * 0.6, 7);
  return bolt;
}

/** A burst whose discs have places of their own, such as a ring of smoke or a rainbow. Each goes where it faces. */
export function burstOf(scene: Scene, b: { speed: number; gravity: number; seconds: number; whole?: true; /** The follower it goes with, and where that one's burst starts. */ who?: number; at?: Vec3 }, discs: Omit<Parameters<Scene["disc"]>[0], "moves">[]): number {
  const burst = scene.burst({ at: [0, 0, 0], count: 0, mat: 0, r: 0, ...b });
  for (const d of discs) scene.disc({ light: [1, 0.9, 0.2, 0], ...d, moves: DISC.burst + burst });
  return burst;
}

/** Pixel pictures for `burstOf`, such as hearts or notes: each keeps together on its way. A letter in `rows` is a pixel in one of `mats`. */
export function pictures(rows: string[], mats: Record<string, number>, of: { at: Vec3; way: Vec3; start: number }[], size = 0.026): Omit<Parameters<Scene["disc"]>[0], "moves">[] {
  return of.flatMap(({ at, way, start }) =>
    rows.flatMap((row, j) => [...row].flatMap((c, i) => (c in mats ? [{ at: [at[0] + (i - (row.length - 1) / 2) * size, at[1] + (rows.length / 2 - j) * size, at[2]] as Vec3, faces: way, r: size * 0.84, mat: mats[c], start }] : [])))
  );
}
export const HEART = ["xx.xx", "xxxxx", "xxxxx", ".xxx.", "..x.."];
export const NOTE = ["..xxx", "..x.x", "..x..", "xxx..", "xxx.."];

/** Something that crosses the sky with a glowing tail: a shooting star, a meteor. It gives a burst for `act.burst`, and is there after 0.22 of its seconds. */
export const streak = (scene: Scene, from: Vec3, to: Vec3, mats: number[], o: { seconds?: number; count?: number; r?: number } = {}): number =>
  burstOf(scene, { speed: 0, gravity: 0, seconds: o.seconds ?? 2.4 }, Array.from({ length: o.count ?? 110 }, (_, k) => {
    const u = k / (o.count ?? 110);
    return { at: [mix(from[0], to[0], u), mix(from[1], to[1], u), mix(from[2], to[2], u)] as Vec3, faces: [0, 0, 1] as Vec3, r: (o.r ?? 0.045) * mix(0.3, 1, u * u), mat: mats[k % mats.length], start: u, light: [1, 1, 0, 0] as [number, number, number, number] };
  }));

/** There and back again, facing the way it goes: it turns round out there, and once more when it is home. */
export const roundTrip = (part: number, seconds: number, move: Vec3, after = 0): WorldAct[] => [act.go(part, seconds, { move, after }), act.go(part, seconds * 0.79, { turn: Math.PI, after: after + seconds * 0.345 })];

/** Something that comes to the pointer in one piece, or after whoever does: a gull, a boat, a cloud. It rocks a little
 *  by itself, around the way it goes; with `hops` it goes in leaps instead, so high and so long. With `turns: false` it
 *  always looks the same way, and with `waddles` it goes sideways like that, from foot to foot: how far it leans, and
 *  how long two steps are. Gives who it is, and its part for the touches. */
export function comes(scene: Scene, thing: Thing, at: Vec3, o: Comes & { yaw?: number; size?: number; rocks?: number; bobs?: number; beats?: number; hops?: [number, number]; leaps?: [number, number]; waddles?: [number, number]; turns?: false; near?: WorldNear }): { who: number; part: number } {
  const { yaw = 0, size, rocks = 0.05, bobs = 0, beats = 5, hops, leaps, waddles, turns, near, ...goes } = o;
  const ahead: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
  const who = scene.follower({ home: at, ...(turns !== false && { front: ahead }), ...goes });
  const across: Vec3 = [ahead[2], 0, -ahead[0]];
  const trots = hops && { axis: across, swing: 0.16, move: [0, hops[0], 0] as Vec3, start: 1.6, with: { who, pace: TAU / hops[1] } };
  const jumps = leaps && { axis: across, swing: -0.24, move: [0, leaps[0], 0] as Vec3, with: { who, pace: Math.PI / leaps[1], leaps: true as const } };
  const steps = waddles && { axis: ahead, swing: waddles[0], with: { who, pace: TAU / waddles[1] } };
  const moves = jumps ?? trots ?? steps ?? { axis: ahead, swing: rocks, move: [0, bobs, 0] as Vec3, beats, with: { who } };
  const part = scene.part({ pivot: at, near, ...moves });
  scene.put(thing, at, { yaw, size, part });
  return { who, part };
}

/** Places on a level circle around `at`, for the round of somebody who comes. It starts in front of it and goes
 *  off to +x; with `wave` it rises and sinks on the way. */
export const ringOf = ([x, y, z]: Vec3, r: number, wave = 0, n = 12): Vec3[] =>
  Array.from({ length: n }, (_, k): Vec3 => [x + r * Math.sin((k * TAU) / n), y + wave * Math.sin((k * 2 * TAU) / n), z + r * Math.cos((k * TAU) / n)]);

/**
 * Rails through some places for somebody who stays on them (`rails` in world-file.ts), and for whoever is coupled
 * on so far behind (`gaps`): a train, a cart in a mine, a marble in its groove. Gives for each of them its number
 * and where to set it down: its place at home and the way it looks there, seen from above. Uphill it leans by itself.
 */
export function onRails(scene: Scene, through: Vec3[], o: { speed: number; starts?: number; ring?: true; laps?: number; onward?: true; hidden?: [number, number]; turns?: false }, gaps: number[] = []): { who: number; at: Vec3; yaw: number }[] {
  const { speed, turns, ...rest } = o;
  const line = new Rails(through, !!o.ring);
  const corner = (most: (...v: number[]) => number) => [0, 1, 2].map((k) => most(...through.map((p) => p[k]))) as Vec3;
  const first = scene.followers.length;
  return [0, ...gaps].map((gap) => {
    const { at, way } = line.at((o.starts ?? 0) - gap);
    const yaw = Math.atan2(way[0], way[2]);
    const home = { home: at, ...(turns !== false && { front: [Math.sin(yaw), 0, Math.cos(yaw)] as Vec3 }) };
    return { who: scene.follower(gap ? { ...home, after: { who: first, gap } } : { ...home, from: corner(Math.min), to: corner(Math.max), speed, rails: { through, ...rest } }), at, yaw };
  });
}

/** The way of a marble, or of anybody who runs from place to place without stopping: one act for every place,
 *  each a little before it would slow down there. Gives when it is where, for what it sets off on its way. */
export function route(scene: Scene, who: number, places: Vec3[], after = 0): { acts: WorldAct[]; at: number[] } {
  const leader = scene.followers[who] as Leader;
  const walk = new Followers([{ home: leader.home, from: leader.from, to: leader.to, speed: leader.speed, shy: { near: 0.05 }, ...(leader.slope && { slope: leader.slope }) }]);
  const acts: WorldAct[] = [];
  const at: number[] = [];
  let [t, from] = [0, leader.home];
  for (const [i, to] of places.entries()) {
    const long = length(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const last = i === places.length - 1;
    // It aims a little further than it has to go, so it is still fast when it gets there.
    const aim = last ? to : (to.map((v, k) => v + ((v - from[k]) / long) * 0.24) as Vec3);
    acts.push(act.send(who, aim, 9, after + t));
    walk.send(0, aim, 9);
    for (let gone = 0; gone < long - (last ? 0.03 : 0.005) && t < 20; t += 1 / 120) {
      walk.step({ dt: 1 / 120, phase: 0, loop: 20, pointer: null });
      const here = walk.carrier(0).place(leader.home);
      gone = length(here[0] - from[0], here[1] - from[1], here[2] - from[2]);
    }
    at.push(after + t);
    from = to;
  }
  return { acts, at };
}

/** A flag on a pole, blowing to +x. */
export function flag(kit: Kit, h: number, mats: Colour[], o: { w?: number; tall?: number } = {}): Thing {
  const t = new Thing().add(pole([0, -0.05, 0], [0, h, 0], 0.018, 0.012), kit.mat("metal")).add(sphere(0, h + 0.015, 0, 0.022), kit.mat("brass"));
  const [w, tall] = [o.w ?? 0.4, o.tall ?? 0.24];
  const step = 0.032;
  for (let x = 0; x < w; x += step)
    for (let y = 0; y < tall; y += step) {
      const u = x / w;
      const mat = kit.mat(mats[Math.min(mats.length - 1, Math.floor((y / tall) * mats.length))]);
      for (const face of [-1, 1]) t.disc({ at: [0.02 + x, h - 0.03 - y, 0.05 * Math.sin(u * 7) * u], faces: [-0.35 * Math.cos(u * 7), 0.15, face], r: 0.024, mat, moves: 1, start: u, tone: 1 + 0.16 * Math.cos(u * 7) * face });
    }
  return t;
}

/** A tent: two slopes and an open front. */
export function tent(kit: Kit, w: number, d: number, h: number, cloth: Colour, o: { stripe?: Colour; lit?: number } = {}): Thing {
  const [m, stripe, dark] = [kit.mat(cloth), kit.mat(o.stripe ?? cloth), kit.mat("dark")];
  const slope = (x: number, y: number) => (Math.abs(x) * h + (y - h) * w) / Math.hypot(h, w);
  const t = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(slope(x, y)) - 0.018, Math.abs(z) - d, -y, y - h - 0.02), [0, h / 2, 0], Math.hypot(w, h / 2, d) + 0.05), (x, y, z) => ({ mat: fract(z / 0.24) < 0.5 ? stripe : m, tone: 1 + 0.08 * noise(x * 6, y * 6, z * 3) }))
    .add(shape((x, y, z) => Math.max(slope(x, y), Math.abs(z + d - 0.03) - 0.015, -y), [0, h / 2, -d], Math.hypot(w, h / 2) + 0.05), { mat: m, tone: 0.8 })
    .add(together(pole([0, 0, d - 0.02], [0, h + 0.08, d - 0.02], 0.02), pole([0, 0, -d + 0.02], [0, h + 0.08, -d + 0.02], 0.02)), dark);
  if (o.lit) t.lamp([0, h * 0.4, 0], { reach: d * 1.6, power: o.lit });
  return t;
}

/** A wheel with spokes, standing upright and turning around x. */
export function wheel(kit: Kit, r: number, thick: number, tyre: Colour, hub: Colour): Thing {
  const [a, b] = [kit.mat(tyre), kit.mat(hub)];
  return new Thing().add(upright(0, r, 0, r, thick), (_x, y, z) => (flat(y - r, z) > r * 0.68 ? a : { mat: b, tone: flat(y - r, z) < r * 0.25 ? 0.7 : 1.1 }));
}

export interface ShipOptions {
  hull?: Colour;
  /** The band along her side. */
  stripe?: Colour;
  sail?: Colour;
  /** Each mast as [how far ahead, how high its top is, how large its sails are]. */
  masts?: [number, number, number][];
  /** Sails rolled up on their yards. */
  furled?: boolean;
  /** How far the yards are turned from square. */
  brace?: number;
  /** Guns on each side, from this far back to this far ahead. */
  guns?: number[];
  /** Thicker poles for a ship that is set down small. */
  thick?: number;
  /** What her windows and her lantern shine with. */
  lit?: Colour;
}

/**
 * A sailing ship, 3 long without her bowsprit, floating at y = 0 with her bow at +z. Set her down with
 * a `size`. `side` and `deck` say how wide she is and how high her deck lies, so a crew finds its place.
 */
export function ship(kit: Kit, o: ShipOptions = {}): { hull: Thing; rig: Thing; side: (z: number) => number; deck: (z: number) => number } {
  const L = 1.5;
  const { thick = 1, brace = 0.72 } = o;
  const [wood, dark, sail, band, brass, iron, lit] = [kit.mat(o.hull ?? "wood"), kit.mat("dark"), kit.mat(o.sail ?? "wall"), kit.mat(o.stripe ?? "cloth"), kit.mat("brass"), kit.mat("iron"), kit.mat(o.lit ?? "lit")];
  const side = (z: number) => (z > L ? 0.05 - 0.5 * (z - L) : 0.05 + 0.39 * (z > 0 ? 1 - (z / L) ** 2.6 : 1 - 0.22 * (z / L) ** 2));
  const rail = (z: number) => 0.5 + 0.2 * Math.max(0, z / L) ** 2 + (z < -0.72 ? 0.34 : z < -0.62 ? 3.4 * (-0.62 - z) : 0) + (z > 0.86 ? 0.13 : 0);
  const deck = (z: number) => rail(z) - 0.1;
  const hull = new Thing().add(
    shape(
      (x, y, z) => {
        const low = clamp((0.35 - y) / 0.8, 0, 1);
        const wide = side(z / (1 - 0.12 * low)) * (1 - 0.62 * low ** 1.8);
        const outer = Math.max((Math.abs(x) - wide) * 0.8, -0.42 - y, y - rail(z), -L - z);
        // Solid at the very bow, where she is too narrow to stand in.
        const inner = Math.max((Math.abs(x) - side(z) + 0.06 * thick) * 0.8, deck(z) - y, z - 1.12);
        return Math.max(outer, -inner) * 0.85;
      },
      [0, 0.2, 0],
      1.75
    ),
    (x, y, z, _nx, ny) => {
      if (ny > 0.6 && y < rail(z) - 0.05) return { mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.66 : 1.08 + 0.1 * noise(x * 4, 1, z * 2) };
      const strake = rail(z) - y;
      if (strake < 0.05) return brass;
      if (strake > 0.15 && strake < 0.23) return band;
      return { mat: strake > 0.42 ? dark : wood, tone: fract(y / 0.09) < 0.16 ? 0.66 : 0.92 + 0.08 * noise(x * 4, y * 14, z * 2) };
    }
  );
  for (const z of o.guns ?? []) for (const s of [-1, 1]) hull.add(pole([s * 0.34, 0.24, z], [s * (side(z) + 0.1), 0.25, z], 0.035 * thick, 0.042 * thick), iron);
  // Lit windows and a lantern at the stern.
  for (const [y, w, h] of [[0.52, 0.27, 0.085], [0.3, 0.22, 0.06]]) hull.add(box(0, y, -1.51, w, h, 0.02, 0.005), (x) => (fract((x + 1) / 0.13) < 0.2 ? brass : lit), { shadow: false });
  hull.add(pole([0, 0.8, -1.45], [0, 1.06, -1.52], 0.016 * thick), brass).add(sphere(0, 1.12, -1.52, 0.066 * thick), lit, { shadow: false });
  hull.add(pole([0, 0.68, 1.2], [0, 1.0, 2.0], 0.036 * thick, 0.02 * thick), wood);

  const rig = new Thing();
  for (const [z, top, size] of o.masts ?? [[-0.95, 2.35, 0.75], [-0.05, 3, 1], [0.85, 2.6, 0.85]]) {
    rig.add(pole([0, 0.2, z], [0, top, z], 0.044 * thick, 0.024 * thick), wood);
    const yards = new Thing();
    for (const [y, w, h] of [[0.95, 0.62, 0.58], [1.68, 0.5, 0.46], [2.28, 0.34, 0.32]]) {
      const at = 0.35 + (y - 0.35) * (top / 3);
      const [W, H] = [w * size, h * size];
      if (at + H > top + 0.12) continue;
      const yard = at + H * 0.98;
      yards.add(pole([-W * 1.1, yard, 0.03], [W * 1.1, yard, 0.03], 0.02 * thick), wood);
      if (o.furled) {
        yards.add(uneven(capsule([-W * 0.94, yard - 0.05 * thick, 0.05], [W * 0.94, yard - 0.05 * thick, 0.05], 0.055 * thick), 0.02, 9, z), (x) => ({ mat: sail, tone: fract((x + 5) / 0.2) < 0.18 ? 0.62 : 1 }));
        continue;
      }
      // Bellied forward, narrower at the top.
      const belly = (x: number, Y: number) => 0.2 * size * (1 - (x / W) ** 2) * Math.sin(Math.PI * clamp((Y - at + H) / (2 * H), 0, 1)) ** 0.8;
      yards.add(
        shape((x, Y, Z) => Math.max(Math.abs(Z - 0.05 - belly(x, Y)) - 0.026 * thick, Math.abs(x) - W * (1.02 - 0.12 * ((Y - at + H) / (2 * H))), Math.abs(Y - at) - H + 0.05 * (1 - (x / W) ** 2) * (Y < at ? 1 : 0)) * 0.75, [0, at, 0.12], Math.hypot(W, H) + 0.2),
        (x, Y) => ({ mat: sail, tone: (fract((x + 5) / 0.18) < 0.1 ? 0.84 : 0.98) + 0.05 * noise(x * 4, Y * 4, 1) })
      );
    }
    rig.with(yards, [0, 0, z], brace);
  }
  return { hull, rig, side, deck };
}

/** Letters for signs, five rows high. */
const LETTERS: Record<string, string[]> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["#", "#", "#", "#", "#"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  L: ["#..", "#..", "#..", "#..", "###"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: ["###", "#..", "###", "..#", "###"],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  W: ["#...#", "#...#", "#.#.#", "#.#.#", ".#.#."],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
};

/** The squares a word is made of, counted from its lower left corner, and how many it is wide. */
export function spelt(word: string): { cells: [number, number][]; across: number } {
  const cells: [number, number][] = [];
  let from = 0;
  for (const c of word) {
    LETTERS[c].forEach((row, j) => [...row].forEach((v, i) => v === "#" && cells.push([from + i, 4 - j])));
    from += LETTERS[c][0].length + 1;
  }
  return { cells, across: from - 1 };
}

/** A word on a wall that faces +z, its squares filled with small discs so that the corners stay sharp. `at` is the middle of its lower edge. */
export function written(scene: Scene, word: string, o: { at: Vec3; size: number; mat: number }): void {
  const { cells, across } = spelt(word);
  const n = Math.max(2, Math.round(o.size / 0.02));
  const step = o.size / n;
  for (const [i, j] of cells)
    for (let k = 0; k < n * n; k++) scene.disc({ at: [o.at[0] + (i - across / 2) * o.size + ((k % n) + 0.5) * step, o.at[1] + j * o.size + (Math.floor(k / n) + 0.5) * step, o.at[2]], faces: [0, 0, 1], r: step * 0.74, mat: o.mat });
}

/** The signs of a display, five points high. A space is a point that stays dark. */
const POINTS: Record<string, string[]> = {
  "0": ["xxx", "x x", "x x", "x x", "xxx"], "1": [" x ", "xx ", " x ", " x ", "xxx"], "2": ["xxx", "  x", "xxx", "x  ", "xxx"], "3": ["xxx", "  x", " xx", "  x", "xxx"], "4": ["x x", "x x", "xxx", "  x", "  x"],
  "5": ["xxx", "x  ", "xxx", "  x", "xxx"], "6": ["xxx", "x  ", "xxx", "x x", "xxx"], "7": ["xxx", "  x", "  x", " x ", " x "], "8": ["xxx", "x x", "xxx", "x x", "xxx"], "9": ["xxx", "x x", "xxx", "  x", "xxx"],
  S: ["xxx", "x  ", "xxx", "  x", "xxx"], C: ["xxx", "x  ", "x  ", "x  ", "xxx"], O: ["xxx", "x x", "x x", "x x", "xxx"], R: ["xx ", "x x", "xx ", "x x", "x x"], E: ["xxx", "x  ", "xx ", "x  ", "xxx"], ":": ["   ", " x ", "   ", " x ", "   "],
};
const TAU = Math.PI * 2;

/** Writes on a display, four points from sign to sign, from the middle of the first one: a disc for every quarter of a point. On a drum the signs are bent around it. */
export function display(scene: Scene, text: string, at: Vec3, size: number, mat: number, drum?: { part: number; r: number; turn: number }): void {
  [...text].forEach((c, k) => POINTS[c]?.forEach((row, j) => [...row].forEach((x, i) => {
    if (x === " ") return;
    for (const a of [-0.25, 0.25]) for (const b of [-0.25, 0.25]) {
      const [dx, dy] = [(k * 4 + i - 1 + a) * size, (2 - j + b) * size];
      const lean = drum ? drum.turn + dx / drum.r : 0;
      const p: Vec3 = drum ? [at[0] + Math.sin(lean) * drum.r, at[1] + dy, at[2] - drum.r + Math.cos(lean) * drum.r] : [at[0] + dx, at[1] + dy, at[2]];
      scene.disc({ at: p, faces: [Math.sin(lean), 0, Math.cos(lean)], r: size * 0.36, mat, light: [1, 0.6, 0, 0], part: drum?.part });
    }
  })));
}

/**
 * A number that goes on by one, and starts again after 9: ten of them stand around a drum, and it turns behind the window (`gap`) of whatever is in front of it.
 * `at` is the middle of the number you see. `goesOn` is the act that turns the drum.
 */
export function counter(scene: Scene, at: Vec3, size: number, mats: { number: number; drum: number }): { gap: Shape; goesOn: (after?: number) => WorldAct } {
  const r = size * 6.9;
  const part = scene.part({ pivot: [at[0], at[1], at[2] - r], axis: [0, 1, 0] });
  scene.add(cylinder(at[0], at[1], at[2] - r, r - 0.008, size * 2.9), mats.drum, { part });
  for (let k = 0; k < 10; k++) display(scene, String(k), at, size, mats.number, { part, r, turn: (-k * TAU) / 10 });
  return { gap: box(at[0], at[1], at[2], size * 2.2, size * 3, r * 0.75), goesOn: (after = 0) => act.flip(part, 0.3, { turn: TAU / 10, steps: 9, after }) };
}

/**
 * Where a point of a part is, moment by moment, while these acts run. Lay a track, a groove or a chute
 * along it and whatever rides there never leaves it. `seconds` counts from the touch.
 */
export function pathOf(scene: Scene, part: number, from: Vec3, acts: WorldAct[], seconds: [number, number], count: number): Vec3[] {
  const { pivot, axis } = scene.parts[part];
  return Array.from({ length: count + 1 }, (_, i) => {
    const t = mix(seconds[0], seconds[1], i / count);
    let angle = 0;
    const at: Vec3 = [...pivot];
    for (const a of acts) {
      if (!("part" in a) || a.part !== part) continue;
      const now = actAt(a, t - a.after);
      if (!now) continue;
      angle += a.turn * now.turn;
      for (const k of [0, 1, 2] as const) at[k] += a.move[k] * now.move;
    }
    const off = turning(axis, angle)(from[0] - pivot[0], from[1] - pivot[1], from[2] - pivot[2]);
    return [at[0] + off[0], at[1] + off[1], at[2] + off[2]];
  });
}

/** Two rails along a way, `wide` apart and `under` it, with a sleeper every `apart`. `up` says which way is up at each point, for a way that loops. */
export function rails(scene: Scene, way: Vec3[], o: { wide: number; under: number; mat: number; ties?: number; apart?: number; up?: (at: Vec3) => Vec3; r?: number }): void {
  const { r = 0.025, apart = 0.16 } = o;
  let since = apart;
  for (let i = 1; i < way.length; i++) {
    const [a, b] = [way[i - 1], way[i]];
    const along: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(...along);
    if (long < 1e-6) continue;
    const steps = Math.max(1, Math.ceil(long / (r * 0.85)));
    for (let k = 0; k < steps; k++) {
      const at = a.map((v, n) => v + (along[n] * k) / steps) as Vec3;
      const up = o.up ? unit(o.up(at)) : ([0, 1, 0] as Vec3);
      const side = unit([along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]]);
      const put = (aside: number, down: number, faces: Vec3, mat: number, tone: number) => scene.disc({ at: at.map((v, n) => v + side[n] * aside - up[n] * down) as Vec3, faces, r, mat, tone });
      for (const s of [-1, 1]) {
        put((s * o.wide) / 2, o.under, up, o.mat, 1.05);
        put((s * (o.wide + r)) / 2, o.under + r * 0.8, side.map((v) => v * s) as Vec3, o.mat, 0.85);
        put((s * (o.wide - r)) / 2, o.under + r * 0.8, up.map((v) => -v) as Vec3, o.mat, 0.7);
      }
      since += long / steps;
      if (o.ties === undefined || since < apart) continue;
      since = 0;
      for (let w = -o.wide / 2; w <= o.wide / 2; w += r * 1.2) for (const f of [1, -1]) put(w, o.under + r * 1.4, up.map((v) => v * f) as Vec3, o.ties, f > 0 ? 1 : 0.7);
    }
  }
}

/** How far a place on the ground is from a way: for a lane, a road or a river that follows it. Looked up in a table, so a shape can ask as often as it likes. */
export function awayFrom(way: Vec3[], reach: number): (x: number, z: number) => number {
  const step = 0.02;
  const low = [0, 2].map((k) => Math.min(...way.map((p) => p[k])) - reach);
  const [w, d] = [0, 2].map((k, n) => Math.ceil((Math.max(...way.map((p) => p[k])) + reach - low[n]) / step) + 1);
  const table = new Float32Array(w * d).fill(reach);
  for (let i = 1; i < way.length; i++) {
    const [ax, az] = [way[i - 1][0], way[i - 1][2]];
    const [ex, ez] = [way[i][0] - ax, way[i][2] - az];
    const long = ex * ex + ez * ez || 1;
    const from = [Math.min(ax, ax + ex) - reach, Math.min(az, az + ez) - reach].map((v, n) => Math.max(0, Math.floor((v - low[n]) / step)));
    const to = [Math.max(ax, ax + ex) + reach, Math.max(az, az + ez) + reach].map((v, n) => Math.min([w, d][n] - 1, Math.ceil((v - low[n]) / step)));
    for (let k = from[1]; k <= to[1]; k++)
      for (let j = from[0]; j <= to[0]; j++) {
        const [px, pz] = [low[0] + j * step - ax, low[1] + k * step - az];
        const u = clamp((px * ex + pz * ez) / long, 0, 1);
        const away = flat(px - ex * u, pz - ez * u);
        if (away < table[k * w + j]) table[k * w + j] = away;
      }
  }
  return (x, z) => {
    const [fx, fz] = [(x - low[0]) / step, (z - low[1]) / step];
    if (fx < 0 || fz < 0 || fx >= w - 1 || fz >= d - 1) return reach;
    const [j, k] = [Math.floor(fx), Math.floor(fz)];
    const [u, v] = [fx - j, fz - k];
    const at = (a: number, b: number) => table[(k + b) * w + j + a];
    return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
  };
}

export interface GabledOptions {
  /** Half its width and depth, how high its walls are, and how much higher its ridge is. */
  w: number;
  d: number;
  h: number;
  up: number;
  walls: Painter | number;
  roof: Painter | number;
  /** How far the roof stands out, and how thick it is. */
  eave?: number;
  thick?: number;
}

/** A small house with its gable to the front. Its windows and doors are for the scene to add. */
export function gabled({ w, d, h, up, walls, roof, eave = 0.09, thick = 0.035 }: GabledOptions): Thing {
  const under = (x: number, y: number) => (Math.abs(x) * up + (y - h - up) * w) / flat(up, w);
  return new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - w, Math.abs(z) - d, under(x, y), -0.2 - y), [0, h / 2, 0], flat(w, h) + d), walls)
    .add(shape((x, y, z) => Math.max(Math.abs(under(x, y) - thick) - thick, Math.abs(x) - w - eave, Math.abs(z) - d - eave * 0.8), [0, h + up / 2, 0], flat(w, d) + 0.2), roof);
}

/** Stone or brick walls: `long` and `tall` is one stone. */
export const courses = (mat: number, long: number, tall: number, tone = 1): Painter => (x, y, z) => {
  const row = Math.floor(y / tall);
  const at = (x + z) / long + (row & 1) * 0.5;
  return { mat, tone: tone * (fract(y / tall) < 0.17 || fract(at) < 0.11 ? 0.8 : 0.98 + 0.12 * fract(Math.sin(row * 7.1 + Math.floor(at) * 3.7) * 43)) };
};
