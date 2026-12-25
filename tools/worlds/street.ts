/**
 * A street at night with neon signs, across several screens (line.ts). A train that hangs from a rail goes
 * over it to the right, and a parade of paper lanterns walks through it to the left. A cat on a scooter
 * comes to the pointer (leads.ts).
 */
import { DISC, type WorldAct } from "../../src/studio/backdrop/engine/world-file";
import { shadeOf, type Colour, type Kit } from "./kit";
import { scooterCat } from "./leads";
import { LINE, land, stage } from "./line";
import { pane } from "./railway";
import { act, type Scene, Thing } from "./sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Shape, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the street is made of. A place may give `grass`, `roof`, `wood` and `pine` other colours:
 *  neither the street nor what passes has any of those. */
export const COLOURS = { rock: "#474A88", grass: "#46C08C", wall: "#F8DCCB", roof: "#E8703C", wood: "#94604E", water: "#3ECBF0", light: "#FFCF78", pine: "#6E4FD8", cloth: "#EC3F5A", bloom: "#FF66BE", metal: "#7681C6", snow: "#F4F1FF" } as const;

/** Where the road lies, how high the pavement is, and where the parade walks and the train hangs. */
export const ROAD = { back: 0.28, front: 1.16, kerb: 0.05 } as const;
const PARADE = { z: 0.72, out: 8.1, seconds: 21, half: 2.0 };
const TRAIN = { y: 2.22, z: 0.34, out: 7.9, seconds: 6.4, half: 1.78 };

/** What the street and the two that pass are made of, for a place to use as well. */
const stuff = (kit: Kit) => ({
  asphalt: kit.mat("asphalt", { surface: "rock", gain: 0.86, glow: 0.26, grain: 0.14 }),
  paving: kit.mat("paving", { surface: "metal", gain: 0.8, glow: 0.34, grain: 0.08 }),
  iron: kit.mat("iron", { glow: 0.24 }),
  black: kit.mat("black"),
  pale: kit.mat("pale", { surface: "snow", gain: 0.96, glow: 0.62, grain: 0.04 }),
  red: kit.mat("red", { surface: "cloth", gain: 1.02, glow: 0.5, grain: 0.05 }),
  skin: kit.mat("skin", { surface: "wall", gain: 0.98, glow: 0.84, grain: 0.03 }),
  tan: kit.mat("tan", { surface: "light", gain: 0.64, glow: 0.66, grain: 0.03 }),
  /** Paper with a light in it. */
  paper: kit.mat("paper", { surface: "snow", gain: 0.98, glow: 0.86, grain: 0.05 }),
  amber: kit.mat("amber paper", { surface: "light", gain: 0.98, glow: 0.86, grain: 0.06 }),
  scarlet: kit.mat("red paper", { surface: "cloth", gain: 1.02, glow: 0.78, grain: 0.06 }),
  /** Signs, and how they lie in the wet road. */
  pink: kit.mat("neon pink", { surface: "bloom", gain: 1.06, glow: 0.96, group: 0, grain: 0.02, soft: true }),
  cyan: kit.mat("neon blue", { surface: "water", gain: 1.12, glow: 0.96, group: 0, grain: 0.02, soft: true }),
  pinkWet: kit.mat("wet pink", { surface: "bloom", gain: 0.72, glow: 0.62, group: 0, soft: true }),
  cyanWet: kit.mat("wet blue", { surface: "water", gain: 0.72, glow: 0.62, group: 0, soft: true }),
  amberWet: kit.mat("wet amber", { surface: "light", gain: 0.62, glow: 0.56, group: 1, soft: true }),
  /** A window with somebody at home. */
  room: kit.mat("room", { surface: "light", gain: 0.7, glow: 0.68, group: 1, grain: 0.03, soft: true }),
});
export type Stuff = ReturnType<typeof stuff>;

type Arm = "down" | "up" | "front" | "side";
export interface FolkOptions {
  coat: Colour;
  legs?: Colour;
  skin?: Colour;
  hair?: Colour;
  /** Where each arm is, as they have it. */
  left?: Arm;
  right?: Arm;
  /** Sits down: the seat is at (0, 0, 0). */
  sits?: boolean;
  hat?: Colour;
}

/** Somebody 0.53 tall with a face, looking to +z. */
export function folk(kit: Kit, { skin, black }: Pick<Stuff, "skin" | "black">, o: FolkOptions): Thing {
  const [coat, legs, face, hair] = [kit.mat(o.coat), kit.mat(o.legs ?? "iron"), kit.mat(o.skin ?? skin), kit.mat(o.hair ?? "black")];
  const up = o.sits ? -0.14 : 0;
  const t = new Thing();
  if (o.sits) t.add(together(capsule([-0.04, 0.04, 0], [-0.045, 0.045, 0.14], 0.032), capsule([0.04, 0.04, 0], [0.045, 0.045, 0.14], 0.032), capsule([-0.045, 0.04, 0.14], [-0.045, -0.07, 0.145], 0.028), capsule([0.045, 0.04, 0.14], [0.045, -0.07, 0.145], 0.028)), legs);
  else t.add(together(capsule([-0.042, 0.03, 0.004], [-0.036, 0.17, 0], 0.031), capsule([0.042, 0.03, 0.004], [0.036, 0.17, 0], 0.031)), legs);
  t.add(melted(0.035, cone(0, 0.25 + up, 0, 0.098, 0.058, 0.09), sphere(0, 0.335 + up, 0, 0.056)), coat);
  const arm = (s: number, how: Arm = "down") => {
    const from: Vec3 = [s * 0.072, 0.325 + up, 0.004];
    const to: Vec3 = how === "up" ? [s * 0.15, 0.49 + up, 0.03] : how === "front" ? [s * 0.075, 0.27 + up, 0.14] : how === "side" ? [s * 0.2, 0.31 + up, 0.03] : [s * 0.115, 0.2 + up, 0.035];
    t.add(capsule(from, to, 0.026), coat).add(sphere(...to, 0.027), face);
  };
  arm(1, o.left);
  arm(-1, o.right);
  t.add(sphere(0, 0.455 + up, 0.004, 0.079), (x, y, z) => (y > 0.5 + up || (z < 0.02 && y > 0.43 + up) || (z < 0.045 && Math.abs(x) > 0.062) ? hair : face));
  for (const s of [-1, 1]) for (const dy of [0, 0.012]) t.disc({ at: [s * 0.03, 0.455 + up + dy, 0.0835], faces: [0, 0, 1], r: 0.0115, mat: black, light: [1, 1, 0, 0] });
  for (const x of [-0.012, 0.006]) t.disc({ at: [x + 0.003, 0.418 + up, 0.079], faces: [0, 0, 1], r: 0.0085, mat: black, light: [1, 1, 0, 0] });
  if (o.hat !== undefined) t.add(melted(0.015, ellipsoid(0, 0.506 + up, 0, 0.084, 0.044, 0.084), box(0, 0.497 + up, 0.08, 0.05, 0.007, 0.035, 0.006)), kit.mat(o.hat));
  return t;
}

/** A line of neon along these points, `r` thick, which faces +z. */
export function neon(t: Thing | Scene, mat: number, points: Vec3[], r = 0.0145): void {
  points.slice(1).forEach((to, i) => {
    const from = points[i];
    const n = Math.max(1, Math.round(Math.hypot(...to.map((v, k) => v - from[k])) / 0.0125));
    for (let k = i ? 1 : 0; k <= n; k++) t.disc({ at: from.map((v, j) => v + ((to[j] - v) * k) / n) as Vec3, faces: [0, 0.08, 1], r, mat, light: [1, 0.4, 0, 0] });
  });
}
/** Points on an oval, or on a part of one, for a line of neon. */
export const oval = (x: number, y: number, z: number, a: number, b = a, from = 0, to = Math.PI * 2): Vec3[] => Array.from({ length: 33 }, (_, i) => { const w = from + ((to - from) * i) / 32; return [x + Math.cos(w) * a, y + Math.sin(w) * b, z]; });

/** Two cars that hang from the rail at (0, 0, 0), heading for +x. */
function hangingTrain(kit: Kit, { pale, red, iron, black, amber, paper }: Stuff): Thing {
  const t = new Thing();
  const LOW = -0.27;
  const car = (x: number, end: number) => {
    const hull = melted(0.05, box(x, LOW, 0, 0.7, 0.155, 0.13, 0.05), ellipsoid(x + end * 0.68, LOW - 0.01, 0, 0.17, 0.15, 0.125));
    t.add(hull, (X, y, _z, nx, ny) => {
      const u = (X - x) * end;
      if (u > 0.71 && y > LOW - 0.02 && y < LOW + 0.1 && Math.abs(nx) > 0.25) return { mat: black, tone: 1.8 };
      if (ny > 0.75) return { mat: pale, tone: 0.8 };
      return y < LOW - 0.06 && y > LOW - 0.11 ? red : y < LOW - 0.135 ? { mat: iron, tone: 1.2 } : pale;
    });
    for (let k = 0; k < 6; k++) {
      const at = x - end * 0.03 + (k - 2.5) * 0.215;
      pane(t, kit, at, LOW + 0.035, 0.137, 0.15, 0.11, amber);
      // Somebody at the window.
      if (shadeOf(k, x * 7) > 0.35) for (const [dx, dy, r] of [[0, 0.012, 0.027], [-0.012, -0.034, 0.022], [0.014, -0.034, 0.022]]) t.disc({ at: [at + dx + 0.02 * (shadeOf(k, 4) - 0.5), LOW + 0.03 + dy, 0.142], faces: [0, 0, 1], r, mat: black, tone: 1.6, light: [1, 0.4, 0, 0] });
    }
    for (const s of [-0.42, 0.42]) t.add(together(box(x + s, -0.075, 0, 0.05, 0.05, 0.03, 0.01), box(x + s, 0.0, 0, 0.13, 0.036, 0.056, 0.012)), iron);
    t.add(sphere(x + end * 0.835, LOW - 0.075, 0.05, 0.026), end > 0 ? paper : { mat: red, tone: 1.3 }, { shadow: false });
  };
  car(0.8, 1);
  car(-0.8, -1);
  t.add(box(0, LOW, 0, 0.12, 0.11, 0.09, 0.01), (x) => ({ mat: black, tone: fract(x / 0.05) < 0.5 ? 2.2 : 1.4 }));
  for (let x = -1.5; x < 1.55; x += 0.022) t.disc({ at: [x, LOW - 0.165, 0.05], faces: [0, -1, 0.4], r: 0.013, mat: amber, light: [1, 0.5, 0, 0] });
  return t;
}

/** Ribs of wire under paper: a little darker where one runs. */
const ribs = (v: number, apart: number) => (fract(v / apart) < 0.2 ? 0.8 : 1);

/** The parade, heading for -x: those who walk with what they pull on carts, and the fish in two halves around FISH. */
const FISH: Vec3 = [0.42, 0.98, 0];
function lanternParade(kit: Kit, made: Stuff): { walkers: Thing; head: Thing; tail: Thing } {
  const { paper, amber, scarlet, red, black, iron, pale, tan, pink } = made;
  const rolls = (t: Thing, x: number, half: number) => {
    t.add(box(x, 0.17, 0, half, 0.025, 0.2, 0.01), { mat: red, tone: 0.9 });
    for (const dx of [-half + 0.08, half - 0.08]) for (const z of [-0.17, 0.17]) t.add(reel(x + dx, 0.08, z, 0.08, 0.018), (X, y) => ({ mat: flat(X - x - dx, y - 0.08) < 0.028 ? amber : black, tone: 1.2 }));
    for (let k = 0; k < half * 2; k += 0.075) t.add(sphere(x - half + 0.03 + k, 0.125, 0.205, 0.024), Math.round(k / 0.075) % 2 ? amber : scarlet, { shadow: false });
  };
  // A rabbit of paper on a cart, and a drum with its drummer on another.
  const carts = new Thing();
  const R = -1.25;
  rolls(carts, R, 0.33);
  carts
    .add(melted(0.05, ellipsoid(R + 0.06, 0.45, 0, 0.27, 0.26, 0.2), ellipsoid(R - 0.14, 0.74, 0, 0.18, 0.165, 0.16)), (_x, y, z) => ({ mat: paper, tone: ribs(y, 0.11) * (Math.abs(z) < 0.012 ? 0.86 : 1) }))
    .add(together(tipped(ellipsoid(R - 0.1, 1.02, 0.07, 0.05, 0.2, 0.034), [R - 0.1, 0.86, 0.07], [0, 0, 1], -0.16), tipped(ellipsoid(R - 0.08, 1.0, -0.07, 0.05, 0.19, 0.034), [R - 0.08, 0.86, -0.07], [0, 0, 1], -0.5)), (_x, y, z) => ({ mat: z > 0.085 && y > 0.9 ? pink : paper, tone: 1 }))
    .add(together(ellipsoid(R - 0.17, 0.27, 0.13, 0.12, 0.07, 0.07), ellipsoid(R + 0.2, 0.27, 0.13, 0.13, 0.075, 0.07), sphere(R + 0.33, 0.45, 0, 0.075)), { mat: paper, tone: 0.94 });
  for (const [dx, dy, r] of [[0, 0, 0.026], [0, 0.017, 0.022]]) carts.disc({ at: [R - 0.2 + dx, 0.775 + dy, 0.153], faces: [-0.3, 0, 1], r, mat: black, light: [1, 1, 0, 0] });
  for (const [dx, dy] of [[0, 0], [0.014, 0.003], [0.007, -0.01]]) carts.disc({ at: [R - 0.312 + dx, 0.735 + dy, 0.07], faces: [-0.8, 0, 0.6], r: 0.014, mat: scarlet, light: [1, 1, 0, 0] });
  for (let k = 0; k < 14; k++) carts.disc({ at: [R - 0.21 + k * 0.012, 0.7 - 0.012 * Math.sin((k / 13) * Math.PI), 0.158 - k * 0.0008], faces: [-0.2, 0, 1], r: 0.0085, mat: scarlet, light: [1, 1, 0, 0] });
  const D = 1.62;
  rolls(carts, D, 0.24);
  carts
    .add(reel(D - 0.02, 0.45, 0, 0.215, 0.12), (x, y, z) => (Math.abs(z) > 0.105 ? { mat: paper, tone: Math.abs(flat(x - D + 0.02, y - 0.45) - 0.12) < 0.018 ? 0.6 : 0.94 } : { mat: red, tone: fract(Math.atan2(y - 0.45, x - D) * 3) < 0.18 ? 1.4 : 0.95 }))
    .add(together(box(D - 0.17, 0.23, 0, 0.025, 0.06, 0.13, 0.006), box(D + 0.13, 0.23, 0, 0.025, 0.06, 0.13, 0.006)), iron);
  const walkers = new Thing();
  const walks = (x: number, z: number, o: FolkOptions, yaw = -1.15, size = 1) => walkers.with(folk(kit, made, o), [x, 0, z], yaw, size);
  // The drummer walks behind the drum with both sticks up.
  walks(D + 0.32, 0.06, { coat: red, left: "front", right: "up" }, -1.3);
  walkers.add(together(pole([D + 0.14, 0.62, 0.17], [D + 0.27, 0.5, 0.16], 0.012), pole([D + 0.1, 0.34, 0.17], [D + 0.2, 0.28, 0.17], 0.012)), pale);
  // Those who push and pull, and those who carry the fish on poles.
  walks(R + 0.5, 0.04, { coat: pale, legs: red, left: "front", right: "front", skin: tan });
  for (const [x, coat, skin] of [[FISH[0] - 0.62, red, undefined], [FISH[0] - 0.02, pale, tan], [FISH[0] + 0.6, red, undefined]] as const) {
    walks(x, 0.03, { coat, legs: coat === pale ? red : iron, skin, left: "front", right: "front" });
    walkers.add(pole([x - 0.075, 0.18, 0.085], [x - 0.075, FISH[1] - 0.1, 0.02], 0.0135), amber);
  }
  // Two children with small lanterns go in front.
  for (const [x, z, coat, lamp] of [[-1.82, 0.1, pale, scarlet], [-2.06, -0.06, red, amber]] as const) {
    walks(x, z, { coat, legs: coat === pale ? red : iron, left: "up", hair: coat === pale ? undefined : tan, skin: coat === pale ? tan : undefined }, -1.0, 0.74);
    walkers.add(pole([x + 0.0, 0.36, z + 0.1], [x - 0.12, 0.52, z + 0.12], 0.011), iron).add(ellipsoid(x - 0.125, 0.45, z + 0.12, 0.055, 0.062, 0.055), (_x, y) => ({ mat: lamp, tone: ribs(y, 0.036) }), { shadow: false });
  }
  // The fish: white, with red and amber patches, and two long whiskers.
  const patch = (x: number, y: number, z: number) => {
    const spots = noise(x * 2.7 + 4, y * 2.2, z * 1.5);
    const scales = fract(x / 0.078 + (Math.round(y / 0.06) % 2) * 0.5) < 0.2 || fract(y / 0.06) < 0.16 ? 0.84 : 1;
    return { mat: spots > 0.16 && y > -0.05 ? scarlet : spots < -0.34 ? amber : paper, tone: scales };
  };
  const round = (x: number) => 0.2 * Math.pow(clamp((0.66 - Math.abs(x + 0.06)) / 0.66, 0, 1), 0.52);
  const body = shape((x, y, z) => { const r = Math.max(0.02, round(x)); return Math.max(flat(y / 0.95, z / 0.8) - r, Math.abs(x + 0.06) - 0.64) * 0.62; }, [-0.06, 0, 0], 0.72);
  const half = (s: number): Shape => shape((x, y, z) => Math.max(body.dist(x, y, z), s * x - 0.02), body.centre, body.reach);
  const head = new Thing().add(half(1), (x, y, z) => (x < -0.62 && Math.abs(y + 0.03) < 0.05 ? { mat: scarlet, tone: 0.8 } : patch(x, y, z)));
  for (const [dx, dy, r, mat] of [[0, 0, 0.044, amber], [-0.004, 0, 0.026, black], [0.002, 0.012, 0.022, black]] as const) head.disc({ at: [-0.5 + dx, 0.045 + dy, 0.112 + (mat === black ? 0.008 : 0)], faces: [-0.3, 0, 1], r, mat, light: [1, 1, 0, 0] });
  for (const s of [-1, 1]) for (let k = 0; k < 16; k++) head.disc({ at: [-0.66 - k * 0.011, -0.05 - 0.05 * Math.sin(k * 0.2) * (s > 0 ? 1.3 : 0.5), s * 0.05 + s * k * 0.004], faces: [0, 0.3, 1], r: 0.0105, mat: amber, light: [1, 0.5, 0, 0] });
  head.add(together(tipped(ellipsoid(-0.2, -0.13, 0.15, 0.13, 0.016, 0.06), [-0.2, -0.13, 0.15], [0, 0, 1], 0.5), tipped(ellipsoid(-0.2, -0.13, -0.15, 0.13, 0.016, 0.06), [-0.2, -0.13, -0.15], [0, 0, 1], 0.5)), { mat: scarlet, tone: 1.05 }, { shadow: false });
  const tail = new Thing()
    .add(half(-1), patch)
    .add(shape((x, y, z) => { const u = x - 0.5; return Math.max(Math.abs(y) - 0.05 - u * 0.62, -0.03 - u, u - 0.36 - 0.12 * Math.cos(y * 14) + 0.9 * Math.max(0, 0.06 - Math.abs(y)), Math.abs(z - 0.05 * Math.sin(u * 9)) - 0.016) * 0.7; }, [0.68, 0, 0], 0.42), (x, y) => ({ mat: x > 0.72 ? scarlet : amber, tone: fract(Math.atan2(y, x - 0.42) * 7) < 0.22 ? 0.82 : 1.03 }))
    .add(shape((x, y, z) => Math.max(y - 0.31 + 0.55 * Math.abs(x + 0.02), 0.08 - y, Math.abs(z) - 0.014) * 0.8, [0, 0.2, 0], 0.4), (x) => ({ mat: scarlet, tone: fract(x / 0.05) < 0.25 ? 0.82 : 1.02 }));
  return { walkers: walkers.with(carts), head, tail };
}

/** How far down the front of the street goes at both ends of a place. */
export const DEEP = 0.78;

export interface StreetOptions {
  /** What lies mirrored in the wet road: where, how wide to each side, and the light of a sign or a room. */
  mirrors: [number, number, "pink" | "cyan" | "amber"][];
  /** A room under the road: below 0 there is nothing. What the ground looks like where the room ends. */
  cut?: (x: number, y: number, z: number) => number;
  lining?: (x: number, y: number, z: number, up: number) => number | { mat: number; tone?: number };
  /** How far down the front goes, DEEP at both ends. */
  deep?: (x: number) => number;
  /** Where the drain covers are in the road. */
  covers?: [number, number][];
}

/** What a place needs to know of the two that pass, and what the street is made of. */
export interface Passers extends Stuff {
  /** Seconds after the train sets off until it is over `x`, and until it has left. From the left. */
  trainAt(x: number): number;
  trainGone(x: number): number;
  /** The same for the parade, which comes from the right. */
  paradeAt(x: number): number;
  paradeGone(x: number): number;
  /** The two things to touch that send them. What goes with each of them at this place comes along. */
  calls(train: WorldAct[], parade: WorldAct[]): void;
}

/** Lays the street in a scene: its camera, the sky over a city, the wet road, the rail above it, and the two that pass. */
export function neonStreet(scene: Scene, kit: Kit, o: StreetOptions): Passers {
  stage(scene, 0.27);
  scene.key = [-0.35, 0.7, 0.62];
  scene.light = "night";
  scene.lampColour = "#FFCBA6";
  scene.sky = skyLike("look-neon-haze", { stops: ["#0A0A26", "#1B1650", "#43298A", "#A2449F", "#F2799A"], loop: 40, brightness: 0.86 });
  const made = stuff(kit);
  const { asphalt, paving, iron, pale } = made;
  const { half, front } = LINE;
  // Lights lie in the wet road as short strokes, fewer to the sides and towards the near kerb.
  const wet = { pink: made.pinkWet, cyan: made.cyanWet, amber: made.amberWet };
  for (const [at, wide, light] of o.mirrors)
    for (let row = 0; row < 7; row++)
      for (let x = at - wide; x < at + wide; x += 0.0136) {
        const z = ROAD.back + 0.07 + row * 0.118;
        const off = Math.abs(x - at) / wide;
        if (Math.abs(x) < half && noise(x * 5.2, row * 5.3, at) > off * off * 1.1 - 0.5 + row * 0.085) scene.disc({ at: [x, 0.005, z], faces: [0, 1, 0.4], r: 0.0125, mat: wet[light], light: [1, 0.3, 0, 0] });
      }
  for (let x = -half + 0.05; x < half; x += 0.0136) if (fract(x / 0.58) < 0.5) for (const dz of [0, 0.03]) scene.disc({ at: [x, 0.004, 0.71 + dz], faces: [0, 1, 0.3], r: 0.0125, mat: pale, tone: 0.66 });
  const cut = o.cut ?? (() => 9);
  land(scene, {
    // The kerbs slope a little: an upright edge as low as that shows as dots.
    hill: (_x, z) => ROAD.kerb * clamp(Math.max(ROAD.back - z, z - ROAD.front) / 0.045 + 0.5, 0, 1),
    deep: o.deep ?? (() => DEEP),
    // Nobody sees the ground behind the houses.
    cut: (x, y, z) => Math.min(cut(x, y, z), z + 1),
    paint: (x, y, z, up, below) => {
      if (up > 0.45 && below < 0.03) {
        if (z > ROAD.back + 0.02 && z < ROAD.front - 0.02) {
          const cover = o.covers?.find(([cx, cz]) => flat(x - cx, z - cz) < 0.13);
          if (cover) return { mat: iron, tone: flat(x - cover[0], z - cover[1]) > 0.108 ? 1.6 : fract((x - cover[0]) / 0.05) < 0.4 ? 0.7 : 1.2 };
          return { mat: asphalt, tone: 0.95 + 0.2 * noise(x * 2.2, 0, z * 5) };
        }
        if (Math.abs(z - (z < 0.7 ? ROAD.back - 0.03 : ROAD.front + 0.03)) < 0.034) return { mat: paving, tone: fract(x / 0.29) < 0.07 ? 0.9 : 1.42 };
        const [i, j] = [Math.floor(x / 0.29), Math.floor(z / 0.17)];
        return { mat: paving, tone: fract(x / 0.29) < 0.07 || fract(z / 0.17) < 0.1 ? 0.74 : 0.98 + 0.16 * shadeOf(i, j) };
      }
      if (z < front - 0.04 && cut(x, y, z) < 0.05 && o.lining) return o.lining(x, y, z, up);
      if (below < 0.09) return { mat: paving, tone: 0.7 };
      // Under the road: gravel, then earth with stones in it.
      const stone = noise(x * 5.5, y * 7, z * 5.5);
      return below < 0.17 ? { mat: paving, tone: 0.42 + 0.2 * shadeOf(Math.floor(x / 0.045), Math.floor(y / 0.04)) } : { mat: asphalt, tone: stone > 0.32 ? 1.05 : 0.62 + 0.1 * stone };
    },
  });
  // A pipe runs through the earth from one place to the next, where there is no room.
  const PIPE = -0.3;
  scene.add(shape((x, y, z) => Math.max(flat(y - PIPE, z - front) - 0.042, Math.abs(x) - half, cut(x, PIPE, front - 0.02) > 0.06 ? -9 : 0.05), [0, PIPE, front], half), (x) => ({ mat: iron, tone: fract(x / 0.58) < 0.1 ? 1.75 : 1.3 }), { shadow: false });
  // The rail, on masts that reach over the road.
  const RAIL = TRAIN.y + 0.075;
  scene.add(together(box(0, RAIL, TRAIN.z, half, 0.035, 0.062, 0.006), box(0, RAIL - 0.055, TRAIN.z, half, 0.022, 0.032, 0.004)), (x, y) => ({ mat: iron, tone: (y < RAIL - 0.03 ? 0.8 : 1.25) * (fract(x / 0.29) < 0.06 ? 0.7 : 1) }), { shadow: false });
  for (const x of [-2.9, 2.9]) {
    scene.add(melted(0.05, box(x, 1.1, -0.14, 0.045, 1.12, 0.045, 0.01), pole([x, 1.95, -0.14], [x, 2.17, TRAIN.z], 0.05, 0.036)), (_x, y) => ({ mat: iron, tone: y < 0.34 && fract((y + _x) / 0.11) < 0.5 ? 1.9 : 1.15 }));
    scene.add(box(x, 0.07, -0.14, 0.085, 0.03, 0.085, 0.01), { mat: iron, tone: 1.4 });
  }
  const [train, walkers, head, tail] = [
    scene.part({ away: true, pivot: [0, TRAIN.y, TRAIN.z], axis: [1, 0, 0], swing: 0.05, beats: 9 }),
    scene.part({ away: true, move: [0, 0.012, 0], beats: 32 }),
    scene.part({ away: true, pivot: [FISH[0], FISH[1], PARADE.z], swing: 0.17, beats: 11, move: [0, 0.02, 0] }),
    scene.part({ away: true, pivot: [FISH[0], FISH[1], PARADE.z], swing: -0.3, beats: 11, move: [0, 0.02, 0] }),
  ];
  scene.put(hangingTrain(kit, made), [0, TRAIN.y, TRAIN.z], { part: train });
  const parade = lanternParade(kit, made);
  for (const [thing, part, at] of [[parade.walkers, walkers, [0, 0, 0]], [parade.head, head, FISH], [parade.tail, tail, FISH]] as [Thing, number, Vec3][]) scene.put(thing, [at[0], at[1], PARADE.z + at[2]], { part });
  const scooter = scooterCat(scene, kit, made);
  const pace = { train: (2 * TRAIN.out) / TRAIN.seconds, parade: (2 * PARADE.out) / PARADE.seconds };
  return {
    trainAt: (x) => (x + TRAIN.out - TRAIN.half) / pace.train,
    trainGone: (x) => (x + TRAIN.out + TRAIN.half) / pace.train,
    paradeAt: (x) => (PARADE.out - PARADE.half - x) / pace.parade,
    paradeGone: (x) => (PARADE.out + PARADE.half - x) / pace.parade,
    ...made,
    calls(trains, parades) {
      const way = (y: number, z: number): [Vec3, Vec3] => [[-half, y, z], [half, y, z]];
      scooter();
      scene.spot("Send the lantern parade through", way(0.3, PARADE.z), 0.42, ...[walkers, head, tail].map((part) => act.pass(part, PARADE.seconds, [-PARADE.out, 0, 0])), ...parades.map(act.late));
      scene.spot("Send the hanging train over", way(TRAIN.y - 0.24, TRAIN.z), 0.3, act.pass(train, TRAIN.seconds, [TRAIN.out, 0, 0]), ...trains.map(act.late));
    },
  };
}

/** A picture made of squares that faces +z, `at` its middle: one letter for each square, a space for none. `n` discs side by side fill a square. */
export function picture(t: Thing | Scene, rows: string[], at: Vec3, mats: Record<string, number>, o: { size?: number; n?: number; tone?: number; part?: number } = {}): void {
  const { size = 0.0152, n = 1 } = o;
  const step = size / n;
  const moves = o.part === undefined ? DISC.still : DISC.part + o.part;
  rows.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === " ") return;
      for (let k = 0; k < n * n; k++) t.disc({ at: [at[0] + (i - row.length / 2) * size + ((k % n) + 0.5) * step, at[1] + (rows.length / 2 - j) * size - (Math.floor(k / n) + 0.5) * step, at[2]], faces: [0, 0.1, 1], r: step * 0.8, mat: mats[c], tone: o.tone ?? 1, moves, light: [1, 0.4, 0, 0] });
    })
  );
}

/** A window: light with a curtain or a plant in it, or dark. `which` decides, from 0 to 1. */
function windowOf({ room, black }: Stuff, wide: number, tall: number, which: number, lit: boolean): Thing {
  const t = new Thing();
  const [across, up] = [Math.round(wide / 0.0156), Math.round(tall / 0.0156)];
  for (let i = 0; i < across; i++)
    for (let j = 0; j < up; j++) {
      const [u, v] = [(i + 0.5) / across, (j + 0.5) / up];
      const plant = which > 0.66 && flat(u - 0.68, (v - 0.2) * 1.3) < 0.2 + 0.06 * Math.sin(i * 3 + j);
      const drawn = which < 0.33 && u < 0.36;
      t.disc({ at: [(u - 0.5) * wide, (v - 0.5) * tall, 0], faces: [0, 0.1, 1], r: 0.0125, mat: lit && !plant ? room : black, tone: lit && !plant ? (drawn ? 0.7 : 1) : 2, light: [1, 0.2, 0, 0] });
    }
  return t;
}

/** A house front with rows of windows, some of them lit. (x, z) is the middle of its front. */
export function block(scene: Scene, made: Stuff, o: { x: number; z: number; w: number; from?: number; high: number; deep?: number; mat: number; rows: number[]; across: number; lit?: number; wide?: number; tall?: number }): void {
  const { x, z, w, from = 0, high, deep = 0.14, mat } = o;
  scene.add(box(x, (from + high) / 2, z - deep, w, (high - from) / 2, deep, 0.008), (X, y, _z, _nx, up, front) => {
    if (up > 0.6) return { mat: made.iron, tone: 0.6 };
    return front > 0.6 && (Math.abs(X - x) > w - 0.03 || y > high - 0.05) ? { mat: made.iron, tone: 0.95 } : { mat, tone: 0.94 + 0.1 * noise(X * 2, y * 2.4, 1) - (fract(y / 0.075) < 0.16 ? 0.1 : 0) };
  });
  const [wide, tall] = [o.wide ?? 0.156, o.tall ?? 0.218];
  o.rows.forEach((y, j) => {
    for (let i = 0; i < o.across; i++) {
      const at = x + ((i + 0.5) / o.across - 0.5) * (w * 2 - 0.1);
      scene.put(windowOf(made, wide, tall, shadeOf(i, j + x), shadeOf(i + x * 13, j + 3) < (o.lit ?? 0.55)), [at, y, z + 0.02]);
      for (let k = -1; k <= wide / 0.0156 + 0.5; k++) scene.disc({ at: [at - wide / 2 + k * 0.0156, y - tall / 2 - 0.012, z + 0.03], faces: [0, 0.4, 1], r: 0.0125, mat: made.paving, tone: 1.1 });
    }
  });
}

/** A room on the ground floor, open to the street: its middle, half its width, how high it is and how deep. */
export function openRoom(scene: Scene, r: { x: number; w: number; high: number; back: number; front: number }, wall: number, frame: number): void {
  const inside = (x: number, y: number, z: number) => Math.max(Math.abs(x - r.x) - r.w, y - r.high, r.back - z);
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x - r.x) - r.w - 0.05, ROAD.kerb - 0.03 - y, y - r.high - 0.05, r.back - 0.05 - z, z - r.front, -inside(x, y, z)), [r.x, r.high / 2, (r.back + r.front) / 2], r.w + 0.5),
    (x, y, z, _nx, up) => (z > r.front - 0.02 ? { mat: frame, tone: 1.02 } : { mat: wall, tone: up < -0.5 ? 0.6 : 0.8 + 0.14 * noise(x * 3, y * 3, 5) })
  );
}

/** Towers far behind the houses, with a few lights still on. Each is [x, half its width, from, how high]. */
export function skyline(scene: Scene, made: Stuff, towers: [number, number, number, number][]): void {
  for (const [x, w, from, high] of towers) {
    scene.add(box(x, (from + high) / 2, -1.5, w, (high - from) / 2, 0.06, 0.01), { mat: made.asphalt, tone: 0.66 });
    for (let i = 0; i < Math.floor((w * 2 - 0.08) / 0.095); i++)
      for (let j = 0; j < Math.floor((high - from - 0.1) / 0.125); j++)
        if (shadeOf(i + x * 5, j) < 0.36) for (let k = 0; k < 6; k++) scene.disc({ at: [x - w + 0.08 + i * 0.095 + (k % 2) * 0.0152, high - 0.1 - j * 0.125 - Math.floor(k / 2) * 0.0152, -1.43], faces: [0, 0, 1], r: 0.0118, mat: made.room, tone: 0.8, light: [1, 0.2, 0, 0] });
  }
}

/** A lantern of paper on a cord: the cord starts at (0, 0, 0). */
export function lantern(made: Stuff, o: { r?: number; tall?: number; cord?: number; mat?: number } = {}): Thing {
  const { r = 0.07, tall = 1.15, cord = 0.05, mat = made.scarlet } = o;
  const y = -cord - r * tall;
  const t = new Thing().add(ellipsoid(0, y, 0, r, r * tall, r), (_x, Y) => ({ mat, tone: ribs(Y, r * 0.44) }), { shadow: false });
  t.add(together(cylinder(0, y + r * tall, 0, r * 0.45, 0.012, 0.004), cylinder(0, y - r * tall, 0, r * 0.45, 0.012, 0.004)), made.black, { shadow: false });
  for (let k = 0; k < cord; k += 0.012) t.disc({ at: [0, -k, 0], faces: [0, 0, 1], r: 0.0085, mat: made.black });
  return t;
}

/** A wheel or a drum on its side, its round face to +z. */
export const reel = (x: number, y: number, z: number, r: number, h: number): Shape => tipped(cylinder(x, y, z, r, h, 0.006), [x, y, z], [1, 0, 0], Math.PI / 2);
