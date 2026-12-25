/**
 * A long shelf on a wall, across several screens (line.ts). A cat runs along its edge to the right, after a
 * wind-up mouse. A toy plane flies back to the left above everything, with a banner behind it. A mouse in
 * a sardine tin drives to the pointer (leads.ts).
 */
import { DISC, type WorldAct } from "../../src/studio/backdrop/engine/world-file";
import { spelt } from "./extras";
import type { Kit } from "./kit";
import { sardineCar } from "./leads";
import { LINE, stage } from "./line";
import { act, type Scene, Thing } from "./sculpt";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the shelf is made of. A place may give `rock`, `grass`, `pine`, `water` and `bloom` other
 *  colours: neither the shelf nor what passes has any of those. */
export const COLOURS = { rock: "#8C8FB0", grass: "#8CBF4F", wall: "#F6E3C0", roof: "#F2803A", wood: "#A9683F", water: "#5B93D6", light: "#FFD36B", pine: "#2C8A68", cloth: "#E2503F", bloom: "#F08CA8", metal: "#59607F", snow: "#F7F1E6" } as const;

/** Where the cat runs, how high the plane flies, and where things stand clear of both. */
export const WAY = { cat: 0.7, plane: { y: 1.95, z: -0.2 } } as const;
/** They start and stop this far from the middle, out of sight. */
const OUT = 8.2;
const CAT_S = 9;
const PLANE_S = 15;
/** Strides in a loop of 20 s. */
const STRIDES = 30;
/** Half the length of each, with the mouse in front and the banner behind. */
const HALF = { cat: 1.65, plane: 1.7 };

/** What the shelf and the two that pass are made of, for a place to use as well. */
const stuff = (kit: Kit) => ({
  board: kit.mat("board", { surface: "wood", gain: 1.12, glow: 0.3, grain: 0.1 }),
  fur: kit.mat("fur", { surface: "metal", gain: 0.62, glow: 0.34, grain: 0.05 }),
  pale: kit.mat("pale", { surface: "snow", gain: 0.95, glow: 0.46, grain: 0.04 }),
  red: kit.mat("red", { surface: "cloth", gain: 1.02, glow: 0.4, grain: 0.04 }),
  gold: kit.mat("gold", { surface: "light", gain: 0.88, glow: 0.42, grain: 0.06 }),
  tin: kit.mat("tin", { surface: "metal", gain: 1.5, glow: 0.46, grain: 0.05 }),
  pink: kit.mat("nose", { surface: "roof", gain: 1.1, glow: 0.5, grain: 0.02 }),
  eyes: kit.mat("eyes", { surface: "light", gain: 1, glow: 0.8, grain: 0.02 }),
  black: kit.mat("black"),
});
type Stuff = ReturnType<typeof stuff>;

/** A black cat with white socks, 1.4 long, running for +x: her body, and what swings around SHOULDER, HIP and ROOT. */
const SHOULDER: Vec3 = [0.3, 0.42, 0];
const HIP: Vec3 = [-0.32, 0.42, 0];
const ROOT: Vec3 = [-0.5, 0.56, 0];
function runningCat({ fur, pale, red, gold, black, pink, eyes }: Stuff): { body: Thing; front: Thing; back: Thing; tail: Thing } {
  const coat = (x: number, y: number, z: number) => (y < 0.36 + 0.1 * x || (x > 0.28 && y < 0.62 && z > -0.04 && x + y > 0.86) ? pale : { mat: fur, tone: 1 + 0.5 * clamp((y - 0.5) * 3, 0, 1) });
  const body = new Thing()
    .add(melted(0.09, ellipsoid(0.26, 0.47, 0, 0.21, 0.165, 0.145), ellipsoid(-0.3, 0.48, 0, 0.22, 0.17, 0.15), ellipsoid(0, 0.48, 0, 0.32, 0.135, 0.125), pole([0.38, 0.54, 0], [0.5, 0.7, 0.01], 0.12, 0.1)), coat)
    .add(tipped(shape((x, y, z) => Math.max(flat(flat(x - 0.45, z) - 0.115, y - 0.63) - 0.02, -9), [0.45, 0.63, 0], 0.16), [0.45, 0.63, 0], [0, 0, 1], -0.75), red)
    .add(sphere(0.52, 0.545, 0.075, 0.034), gold);
  // Her head looks a little to this side: two green eyes, a white nose, ears with pink in them.
  const ear = (s: number) => shape((x, y, z) => Math.max(Math.abs(x - s * 0.1) + (y - 0.09) * 0.52 - 0.064, 0.05 - y, Math.abs(z + 0.01) - 0.03) * 0.8, [s * 0.1, 0.13, 0], 0.1);
  const head = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.168, 0.145, 0.145), ellipsoid(0, -0.055, 0.1, 0.085, 0.06, 0.07)), (x, y, z) => (z > 0.02 && (y < -0.03 - 0.2 * Math.abs(x) + 0.35 * Math.max(0, 0.075 - Math.abs(x)) || (Math.abs(x) < 0.022 + 0.1 * Math.max(0, -y) && y < 0.09)) ? pale : { mat: fur, tone: y > 0.06 ? 1.4 : 1.1 }))
    .add(together(tipped(ear(-1), [-0.1, 0.06, 0], [0, 0, 1], 0.28), tipped(ear(1), [0.1, 0.06, 0], [0, 0, 1], -0.28)), (x, y, z) => (z > 0.012 && y > 0.1 && Math.abs(Math.abs(x) - 0.125) < 0.024 && y < 0.2 ? { mat: pink, tone: 0.9 } : { mat: fur, tone: 1.2 }));
  for (const s of [-1, 1]) {
    for (const [dx, dy, r] of [[0, 0, 0.034], [s * 0.021, 0.006, 0.027], [-s * 0.02, -0.003, 0.026]]) head.disc({ at: [s * 0.071 + dx, 0.022 + dy, 0.139 - 0.12 * Math.abs(dx)], faces: [s * 0.25, 0.05, 1], r, mat: eyes, light: [1, 1, 0, 0] });
    for (const dy of [-0.016, 0.004, 0.024]) head.disc({ at: [s * 0.069, 0.018 + dy, 0.153], faces: [s * 0.2, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] });
    for (const [k, up] of [0.25, 0.0, -0.25].entries()) for (let i = 0; i < 8; i++) head.disc({ at: [s * (0.075 + i * 0.0155), -0.055 + up * i * 0.0165 - 0.006 * k, 0.15 - i * 0.006], faces: [0, 0, 1], r: 0.0065, mat: pale, light: [1, 1, 0, 0] });
  }
  head.add(ellipsoid(0, -0.022, 0.166, 0.02, 0.013, 0.012), pink, { shadow: false });
  body.with(head, [0.6, 0.79, 0.05], 0.6, 1.1);
  // The two legs of a pair are a little apart, so that they never cover one another.
  const leg = (x: number, spread: number, z: number, hind: boolean): [Vec3, Vec3, Vec3] => [[x, 0.4, z], [x + spread * 0.5 + (hind ? 0.05 : -0.015), 0.22, z], [x + spread + (hind ? -0.03 : 0.02), 0.045, z]];
  const pair = (x: number, hind: boolean) => {
    const t = new Thing();
    for (const [z, spread, tone] of [[-0.08, 0.16, 0.8], [0.085, -0.1, 1.1]]) {
      const [a, b, c] = leg(x, spread, z, hind);
      t.add(melted(0.03, ellipsoid(a[0], a[1], a[2], hind ? 0.115 : 0.075, hind ? 0.12 : 0.1, 0.06), pole(a, b, hind ? 0.075 : 0.058, 0.047), pole(b, c, 0.045, 0.036)), (_x, y) => (y < 0.13 ? { mat: pale, tone } : { mat: fur, tone }));
      t.add(ellipsoid(c[0] + 0.026, 0.034, c[2], 0.062, 0.034, 0.044), { mat: pale, tone });
    }
    return t;
  };
  const T: Vec3[] = [ROOT, [-0.68, 0.66, 0], [-0.82, 0.82, 0], [-0.88, 1.0, 0.01], [-0.83, 1.15, 0.02]];
  const tail = new Thing().add(melted(0.02, ...T.slice(1).map((to, i) => pole(T[i], to, 0.052 - 0.004 * i, 0.048 - 0.004 * i))), (_x, y) => ({ mat: y > 1.06 ? pale : fur, tone: 1.15 }));
  return { body, front: pair(SHOULDER[0], false), back: pair(HIP[0], true), tail };
}

/** A tin mouse on wheels with a key in its back. */
function windUpMouse({ tin, pink, gold, black }: Stuff): Thing {
  const t = new Thing()
    .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.045, 0, 0.2, 0.15, 0.105).dist(x, y, z), 0.045 - y), [0, 0.1, 0], 0.22), (x) => ({ mat: Math.abs(x + 0.03) < 0.016 ? gold : tin, tone: 1 }))
    .add(together(...[-1, 1].map((s) => tipped(cylinder(0.08, 0.19, s * 0.066, 0.05, 0.012, 0.006), [0.08, 0.19, s * 0.066], [1, 0, 0], Math.PI / 2 - 0.4))), pink)
    .add(sphere(0.205, 0.066, 0, 0.024), pink).add(together(sphere(0.135, 0.125, 0.07, 0.0175), sphere(0.135, 0.125, -0.07, 0.0175)), black, { shadow: false })
    .add(together(...[-0.09, 0.1].flatMap((x) => [-1, 1].map((s) => tipped(cylinder(x, 0.045, s * 0.09, 0.045, 0.016, 0.006), [x, 0.045, s * 0.09], [1, 0, 0], Math.PI / 2)))), { mat: gold, tone: 0.8 })
    .add(together(pole([-0.05, 0.17, 0], [-0.07, 0.27, 0], 0.013), sphere(-0.115, 0.3, 0, 0.036), sphere(-0.035, 0.32, 0, 0.036)), { mat: gold, tone: 1.1 });
  for (let i = 0; i < 26; i++) t.disc({ at: [-0.19 - i * 0.0125, 0.07 + 0.035 * Math.sin(i * 0.42), 0], faces: [0, 0.2, 1], r: 0.0125, mat: pink, tone: 0.9 });
  return t;
}

/** A small biplane that flies for -x, a mouse in the seat and a banner behind it. */
function toyPlane({ red, pale, gold, black, board: wood, tin, pink }: Stuff): Thing {
  const X = -0.95;
  const wing = (y: number, x: number) => box(X + x, y, 0, 0.105, 0.014, 0.46, 0.012);
  const t = new Thing()
    .add(shape((x, y, z) => { const u = x - X; const r = u < 0.02 ? 0.105 : 0.105 - 0.085 * clamp((u - 0.02) / 0.44, 0, 1); return Math.max(flat(y, z) - r, -0.25 - u, u - 0.46) * 0.9; }, [X + 0.1, 0, 0], 0.42), (x, y) => (x < X - 0.21 ? gold : Math.abs(y) < 0.018 ? pale : red))
    .add(together(wing(-0.085, -0.03), wing(0.19, -0.06)), (_x, _y, z) => (Math.abs(Math.abs(z) - 0.3) < 0.05 ? pale : { mat: red, tone: 1.06 }))
    .add(together(...[-0.33, 0.33].flatMap((z) => [-0.1, 0.03].map((x) => pole([X + x, -0.08, z], [X + x - 0.02, 0.18, z], 0.009)))), wood)
    .add(together(box(X + 0.42, 0.075, 0, 0.055, 0.085, 0.011, 0.006), box(X + 0.42, 0.015, 0, 0.05, 0.01, 0.16, 0.006)), red)
    .add(together(...[-1, 1].map((s) => tipped(cylinder(X - 0.09, -0.2, s * 0.11, 0.05, 0.016, 0.006), [X - 0.09, -0.2, s * 0.11], [1, 0, 0], Math.PI / 2))), black)
    .add(together(...[-1, 1].map((s) => pole([X - 0.07, -0.08, s * 0.05], [X - 0.09, -0.2, s * 0.11], 0.009))), wood)
    .add(sphere(X - 0.275, 0, 0, 0.034), gold)
    .add(melted(0.01, sphere(X + 0.1, 0.145, 0, 0.062), ellipsoid(X + 0.045, 0.13, 0, 0.034, 0.024, 0.026)), (x, y) => (y > 0.165 ? { mat: wood, tone: 1.1 } : { mat: tin, tone: x < X + 0.02 ? 0.7 : 1 }))
    .add(together(...[-1, 1].map((s) => tipped(cylinder(X + 0.13, 0.205, s * 0.05, 0.036, 0.01, 0.005), [X + 0.13, 0.205, s * 0.05], [1, 0, 0], Math.PI / 2 - 0.4))), pink)
    .add(sphere(X + 0.062, 0.155, 0.045, 0.02), pale, { shadow: false });
  // The propeller, blurred, and the banner on its two strings.
  for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; for (const r of [0.05, 0.1, 0.15]) if ((k + Math.round(r * 20)) % 3) t.disc({ at: [X - 0.3, Math.sin(a) * r, Math.cos(a) * r], faces: [-1, 0, 0.35], r: 0.011, mat: pale, tone: 0.9 }); }
  const [FROM, LONG, STEP] = [X + 0.72, 1.36, 0.0155];
  const { cells, across } = spelt("HELLO");
  const size = (LONG - 0.3) / across;
  const letters = new Set(cells.map(([i, j]) => `${i},${j}`));
  for (let u = 0; u < LONG; u += STEP) for (let j = -11; j <= 11; j++) {
    const v = j * STEP;
    if (LONG - u < 0.14 && Math.abs(v) < 0.14 - (LONG - u)) continue;
    const turn = u * 5.2 + 0.8;
    const ink = letters.has(`${Math.floor((u - 0.09) / size)},${Math.floor(v / size + 2.5)}`);
    t.disc({ at: [FROM + u, v + 0.028 * Math.sin(u * 5.2), 0.05 * Math.sin(turn)], faces: [-0.25 * Math.cos(turn), 0, 1], r: 0.0125, mat: ink ? red : pale, tone: 1 + 0.12 * Math.sin(turn), light: [1, 0.9, 0, 0] });
  }
  for (const s of [-1, 1]) for (let k = 0; k < 18; k++) { const u = k / 17; t.disc({ at: [X + 0.46 + (FROM - X - 0.46) * u, 0.03 * (1 - u) + s * 0.16 * u, 0], faces: [0, 0, 1], r: 0.0072, mat: wood }); }
  return t;
}

/** What a place needs to know of the two that pass, and what they are made of. */
export interface Passers extends Stuff {
  /** Seconds after the cat sets off until the mouse in front of her is at `x`, until she is there herself, and until her tail has left. From the left. */
  mouseAt(x: number): number;
  catAt(x: number): number;
  catGone(x: number): number;
  /** The same for the plane, which comes from the right, its banner last. */
  planeAt(x: number): number;
  planeGone(x: number): number;
  /** The two things to touch that send them. What goes with each of them at this place comes along. */
  calls(cat: WorldAct[], plane: WorldAct[]): void;
}

/** Hangs the shelf up in a scene: its camera, the wall with the light of a window on it, a string of lamps, and the two that pass. */
export function longShelf(scene: Scene, kit: Kit): Passers {
  stage(scene, 0.2);
  scene.key = [-0.42, 0.62, 0.66];
  scene.light = "dusk";
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("nature-afternoon-wall", { stops: ["#243B45", "#3F6E6C", "#8FA97C", "#F0BE7E", "#FBE0AE"], handles: [{ x: 0.5, y: 0.6 }], params: { a: 0.35, b: 1.6, c: 0.7 }, softness: 0.12, loop: 40 });
  const made = stuff(kit);
  const [edge, dark, bulb, iron] = [
    kit.mat("edge", { surface: "wood", gain: 1.36, glow: 0.34, grain: 0.06 }),
    kit.mat("dark", { gain: 0.62, glow: 0.24 }),
    kit.mat("lit"),
    kit.mat("iron"),
  ];
  const { half } = LINE;
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - half, Math.abs(y + 0.09) - 0.09 + 0.012 * clamp((z - 0.92) * 12, 0, 1), Math.abs(z + 0.2) - 1.2), [0, -0.09, -0.2], half + 1.3),
    (x, y, z, _nx, up, front) => {
      if (up > 0.5) return { mat: made.board, tone: (fract((z + 0.03 * noise(x * 0.5, 1, z * 2)) / 0.3) < 0.06 ? 0.66 : 1) + 0.12 * noise(x * 1.3, 2, z * 16) };
      return front > 0.4 ? { mat: edge, tone: (Math.abs(y + 0.09) > 0.066 ? 0.8 : 1) + 0.1 * noise(x * 1.2, y * 26, 3) } : { mat: dark, tone: 1.1 };
    }
  );
  // Two brackets to a place, so that the next one goes on as this one ends.
  for (const x of [-2.9, 2.9]) {
    scene.add(together(box(x, -0.66, -1.32, 0.07, 0.5, 0.05, 0.02), box(x, -0.22, -0.3, 0.06, 0.045, 1.05, 0.02)), { mat: edge, tone: 0.72 });
    scene.add(shape((X, y, z) => Math.max(Math.abs(X - x) - 0.045, Math.abs(flat((z + 1.3) / 2.1, (y + 0.2) / 0.9) - 0.94) - 0.045, -1.3 - z, y + 0.2) * 0.6, [x, -0.6, -0.4], 1.25), { mat: edge, tone: 0.86 });
  }
  // A string of small lamps hangs from the edge in loops.
  for (let n = -7; n < 8; n++) {
    const [x0, long] = [n * 0.75, 0.75];
    if (Math.abs(x0 + long / 2) > half) continue;
    scene.add(sphere(x0, -0.13, 1.02, 0.017), iron, { shadow: false });
    for (let k = 0; k < 40; k++) {
      const u = k / 40;
      const y = -0.13 - 0.62 * u * (1 - u);
      scene.disc({ at: [x0 + long * u, y, 1.04], faces: [0, 0.2, 1], r: 0.0095, mat: iron, moves: DISC.sway, start: 0.5 * u * (1 - u) });
      if (k % 8 === 4) for (const [dx, dy, r] of [[0, -0.032, 0.029], [0, -0.056, 0.02]]) scene.disc({ at: [x0 + long * u + dx, y + dy, 1.05], faces: [0, 0.1, 1], r, mat: bulb, moves: DISC.sway, start: 0.5 * u * (1 - u) });
    }
  }
  const beat = { axis: [0, 0, 1] as Vec3, beats: STRIDES };
  const [body, front, back, tail, mouse, plane] = [
    scene.part({ away: true, move: [0, 0.035, 0], beats: STRIDES }),
    scene.part({ away: true, pivot: [SHOULDER[0], SHOULDER[1], WAY.cat], swing: 0.62, ...beat }),
    scene.part({ away: true, pivot: [HIP[0], HIP[1], WAY.cat], swing: -0.62, ...beat }),
    scene.part({ away: true, pivot: [ROOT[0], ROOT[1], WAY.cat], swing: 0.16, ...beat }),
    scene.part({ away: true, move: [0, 0.008, 0], beats: 40 }),
    scene.part({ away: true, pivot: [-1.1, WAY.plane.y, WAY.plane.z], axis: [0, 0, 1], swing: 0.045, move: [0, 0.05, 0], beats: 6 }),
  ];
  const cat = runningCat(made);
  for (const [thing, part] of [[cat.body, body], [cat.front, front], [cat.back, back], [cat.tail, tail]] as const) scene.put(thing, [0, 0, WAY.cat], { part });
  scene.put(windUpMouse(made), [1.42, 0, WAY.cat], { part: mouse });
  scene.put(toyPlane(made), [0, WAY.plane.y, WAY.plane.z], { part: plane, size: 1.2 });
  const car = sardineCar(scene, kit, made);
  const pace = { cat: (2 * OUT) / CAT_S, plane: (2 * OUT) / PLANE_S };
  return {
    mouseAt: (x) => (x + OUT - 1.62) / pace.cat,
    catAt: (x) => (x + OUT - 0.75) / pace.cat,
    catGone: (x) => (x + OUT + 0.9) / pace.cat,
    planeAt: (x) => (OUT - HALF.plane - x) / pace.plane,
    planeGone: (x) => (OUT + HALF.plane - x) / pace.plane,
    ...made,
    calls(cats, planes) {
      const way = (y: number, z: number): [Vec3, Vec3] => [[-half, y, z], [half, y, z]];
      car();
      scene.spot("Send the cat after the mouse", way(0.1, WAY.cat), 0.24, ...[body, front, back, tail, mouse].map((part) => act.pass(part, CAT_S, [OUT, 0, 0])), ...cats.map(act.late));
      scene.spot("Send the toy plane over", way(WAY.plane.y, WAY.plane.z), 0.3, act.pass(plane, PLANE_S, [-OUT, 0, 0]), ...planes.map(act.late));
    },
  };
}
