/**
 * Somebody to lead along each line that has no boat on it: a fox in a red plane over the railway, a dolphin
 * with a ball at the bottom of the sea, a mouse in a sardine tin on the long shelf, a cat on a scooter in the
 * neon street, and a rabbit on a rocket in the lane through space. They come to the pointer from one screen to
 * the next, so every place on a line has the same one with the same touch. Each is made heading for +x, and
 * turns round when it goes the other way.
 */
import { catOf } from "./animals";
import { critterOf } from "./critters";
import type { Kit } from "./kit";
import { act, type Scene, Thing } from "./sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, pole, shape, sphere, tipped, together, type Shape, type Vec3 } from "./shapes";

/** How far to each side of the middle of a place they go. The box grows with the line. */
const REACH = 3.4;
const AHEAD: Vec3 = [1, 0, 0];

/** Adds the touch of whoever leads, at its place among the others. */
export type Lead = () => void;

/** Something round that stands upright across the way it goes: a wheel, or a mouse's ear. */
const across = (x: number, y: number, z: number, r: number, half: number): Shape => tipped(cylinder(x, y, z, r, half, 0.006), [x, y, z], [1, 0, 0], Math.PI / 2);
/** Something round that faces the way it goes: the ring around an engine. */
const facing = (x: number, y: number, z: number, r: number, half: number): Shape => tipped(cylinder(x, y, z, r, half, 0.006), [x, y, z], [0, 0, 1], Math.PI / 2);
/** A sheet rolled up around a line that runs across the way it goes. */
const rolled = (x: number, y: number, wide: number): Shape => shape((px, py, z) => Math.max(Math.abs(flat(px - x, py - y) - 0.055) - 0.02, Math.abs(z) - wide), [x, y, 0], wide + 0.08);
/** Light on dots that belong to something small: the same from all sides. */
const EVEN: [number, number, number, number] = [0.9, 0.8, 0, 0];

/** A thin line of dots that shows from both sides. */
function thin(t: Thing, from: Vec3, to: Vec3, mat: number, tone = 1): void {
  const n = Math.ceil(Math.hypot(...from.map((v, k) => v - to[k])) / 0.0135);
  for (let i = 0; i <= n; i++) {
    const at = from.map((v, k) => mix(v, to[k], i / n)) as Vec3;
    for (const s of [-1, 1]) t.disc({ at, faces: [0, 0.2, s], r: 0.0118, mat, tone, light: EVEN });
  }
}

/** A small picture on both sides of something, `fine` dots across each of its squares: `dot` gets the sign of a
 *  square, how far it is from the middle, and the side. */
function squares(rows: string[], dot: (sign: string, x: number, y: number, side: number) => void, fine = 1): void {
  const size = 0.0195;
  const steps = Array.from({ length: fine }, (_, k) => (k * 0.018) / fine);
  rows.forEach((row, j) =>
    [...row].forEach((sign, i) => {
      if (sign === ".") return;
      for (const s of [-1, 1]) for (const dx of steps) for (const dy of steps) dot(sign, (i - (row.length - 1) / 2) * size + dx, ((rows.length - 1) / 2 - j) * size + dy, s);
    }),
  );
}

/** What the plane is painted with: the railway has it already. */
interface PlaneMats {
  red: number;
  cream: number;
  blue: number;
  steam: number;
}

/** A fox in a red plane with two wings, over the railway. */
export function redPlane(scene: Scene, kit: Kit, { red, cream, blue, steam }: PlaneMats): Lead {
  const [brass, black, iron, dark] = (["brass", "black", "iron", "dark"] as const).map((name) => kit.mat(name));
  const HOME: Vec3 = [-1.3, 1.95, 0.95];
  const who = scene.follower({ home: HOME, front: AHEAD, from: [-REACH, 0.7, HOME[2]], to: [REACH, 2.1, HOME[2]], speed: 2.3, strolls: 55, line: true });
  const banks = { pivot: HOME, axis: AHEAD, swing: 0.13, beats: 5, move: [0, 0.016, 0] as Vec3, with: { who } };
  const flies = scene.part(banks);

  // The hull gets thinner towards the tail, and rises a little.
  const thick = (x: number) => mix(0.112, 0.036, clamp((-0.02 - x) / 0.42, 0, 1) ** 1.2);
  const hull = shape((x, y, z) => Math.max(flat(y - 0.03 * clamp(-x / 0.4, 0, 1), z) - thick(x), -0.44 - x, x - 0.2) * 0.8, [-0.1, 0, 0], 0.36);
  const plane = new Thing()
    .add(hull, red)
    .add(facing(0.235, 0, 0, 0.118, 0.045), (x) => ({ mat: brass, tone: x > 0.268 ? 0.5 : 1.1 }))
    .add(sphere(0.3, 0, 0, 0.04), red)
    // Two wings with red tips, and a tail.
    .add(together(...[[0.12, 0.3], [0.06, -0.1]].map(([x, y]) => box(x, y, 0, 0.105, 0.02, 0.47, 0.016))), (_x, _y, z) => ({ mat: Math.abs(z) > 0.45 ? red : cream, tone: 1.06 }))
    .add(melted(0.02, box(-0.39, 0.12, 0, 0.05, 0.075, 0.02, 0.01), ellipsoid(-0.41, 0.19, 0, 0.055, 0.05, 0.021)), red)
    .add(box(-0.39, 0.045, 0, 0.055, 0.02, 0.18, 0.016), cream);
  for (const s of [-1, 1]) {
    for (const x of [0.03, 0.12]) thin(plane, [x, -0.08, 0.4 * s], [x + 0.05, 0.28, 0.4 * s], dark, 1.2);
    for (const x of [0, 0.16]) thin(plane, [x, 0.08, 0.08 * s], [x + 0.04, 0.28, 0.08 * s], dark, 1.2);
    const z = 0.12 * s;
    plane.add(across(0.14, -0.27, z, 0.068, 0.026), (x, y) => ({ mat: flat(x - 0.14, y + 0.27) < 0.034 ? cream : black, tone: 1 }));
    for (const x of [0.02, 0.18]) thin(plane, [x, -0.1, z], [0.14, -0.26, z * 1.25], dark, 1.2);
  }
  scene.put(plane, HOME, { part: flies, size: 1.12 });
  const pilot = critterOf(kit, "fox", { fur: brass, pale: cream, coat: iron, sits: true });
  const SEAT: Vec3 = [HOME[0] - 0.15, HOME[1] + 0.05, HOME[2]];
  scene.put(pilot.body, SEAT, { part: flies, yaw: Math.PI / 2, size: 0.86 });
  const NECK: Vec3 = [SEAT[0], SEAT[1] + pilot.neck[1] * 0.86, SEAT[2]];
  scene.put(pilot.head, NECK, { part: scene.part({ ...banks, pivot: NECK, axis: AHEAD, watch: { front: AHEAD, most: 0.95 } }), yaw: Math.PI / 2, size: 0.86 });
  // Its scarf blows behind it, and so does the smoke while it flies somewhere.
  for (let u = 0; u <= 1; u += 0.055) {
    const y = HOME[1] + 0.2 + 0.03 * Math.sin(u * 7);
    const tone = 1.3 - 0.25 * (Math.round(u * 6) % 2);
    for (const k of [-1, 0, 1]) scene.disc({ at: [HOME[0] - 0.2 - 0.3 * u, y + k * 0.013, HOME[2] + 0.075], faces: [0, 0.2, 1], r: 0.0115, mat: blue, tone, part: flies, light: EVEN });
  }
  const smoke = scene.part({ with: { who, when: "goes" } });
  for (let k = 0; k < 5; k++) {
    const puff: Vec3 = [HOME[0] - 0.62 - 0.16 * k, HOME[1] + 0.02 + 0.03 * Math.sin(k * 1.9), HOME[2]];
    for (let i = 0; i < 26; i++) {
      const up = 1 - (2 * (i + 0.5)) / 26;
      const wide = Math.sqrt(1 - up * up);
      const faces: Vec3 = [Math.cos(i * 2.4) * wide, up, Math.sin(i * 2.4) * wide];
      const at = puff.map((v, axis) => v + faces[axis] * (0.035 + 0.008 * k)) as Vec3;
      scene.disc({ at, faces, r: 0.022, mat: steam, tone: 0.9 + 0.14 * up, part: smoke, light: [0.95, up > 0 ? 0.7 : 0.35, 0, 0] });
    }
  }
  const NOSE: Vec3 = [HOME[0] + 0.375, HOME[1], HOME[2]];
  const turns = scene.part({ pivot: NOSE, axis: AHEAD, turns: 33, with: { who } });
  for (let u = -1; u <= 1; u += 0.075)
    for (const dx of [0, 0.012]) scene.disc({ at: [NOSE[0] + dx, NOSE[1] + 0.2 * u, NOSE[2]], faces: [0.5, 0, 1], r: 0.0175, mat: dark, tone: 1.3, part: turns, light: EVEN });
  return () => scene.spot("Let the fox loop the loop", { who, at: HOME }, 0.42, act.spin({ who, through: [HOME[0], HOME[1] + 0.28, HOME[2]], along: [0, 0, 1] }, 1.7, 1));
}

/** A dolphin with a ball on its nose, for the bottom of the sea. */
export function ballDolphin(scene: Scene, kit: Kit, { pale, red }: { pale: number; red: number }): Lead {
  const [skin, black] = [kit.mat("dolphin", { surface: "metal", gain: 0.98, glow: 0.3, grain: 0.05 }), kit.mat("black")];
  const HOME: Vec3 = [0.5, 2.28, 1.42];
  const who = scene.follower({ home: HOME, front: AHEAD, from: [-REACH, 0.55, HOME[2]], to: [REACH, 2.35, HOME[2]], speed: 2.1, strolls: 40, line: true });
  const glides = { move: [0, 0.022, 0] as Vec3, beats: 5, with: { who } };
  const under = (x: number) => 0.012 - 0.04 * clamp((x - 0.28) / 0.08, 0, 1) - 0.05 * clamp((-0.05 - x) / 0.3, 0, 1);
  const coat = (x: number, y: number) => ({ mat: y < under(x) ? pale : skin, tone: y > 0.07 ? 1.1 : 1 });
  const flipper = (s: number) => tipped(tipped(ellipsoid(0.06, -0.08, s * 0.15, 0.05, 0.017, 0.12), [0.12, -0.07, s * 0.07], [1, 0, 0], s * 0.6), [0.12, -0.07, s * 0.07], [0, 1, 0], s * 0.5);
  // It leans back, and is widest at its foot.
  const fin = shape((x, y, z) => {
    const [front, back] = [0.9, 0.5].map((steep) => x + 0.115 + (y - 0.09) * steep);
    return Math.max(front - 0.1 * (1 - clamp((y - 0.08) / 0.17, 0, 1)), -back - 0.03, y - 0.24, 0.06 - y, Math.abs(z) - 0.02) * 0.7;
  }, [-0.1, 0.15, 0], 0.16);
  const body = new Thing()
    .add(melted(0.06, ellipsoid(0.1, 0, 0, 0.26, 0.118, 0.105), ellipsoid(-0.17, 0.012, 0, 0.24, 0.075, 0.062), sphere(0.24, 0.025, 0, 0.082), capsule([0.32, -0.022, 0], [0.43, -0.03, 0], 0.026)), coat)
    .add(fin, { mat: skin, tone: 0.92 })
    .add(together(flipper(1), flipper(-1)), { mat: skin, tone: 0.9 });
  for (const s of [-1, 1]) {
    // An eye, and a mouth that smiles.
    for (const [x, y] of [[0.262, 0.034], [0.27, 0.041]]) body.disc({ at: [x, y, s * 0.104], faces: [0.35, 0.1, s], r: 0.0145, mat: black, light: [1, 1, 0, 0] });
    for (let k = 0; k < 7; k++) {
      const y = -0.03 - 0.0009 * (k - 3) ** 2 + (k === 6 ? 0.008 : 0);
      body.disc({ at: [0.42 - k * 0.0135, y, s * (0.034 + 0.0075 * k)], faces: [0.3, 0, s], r: 0.0085, mat: black, light: [0.8, 0.7, 0, 0] });
    }
  }
  scene.put(body, HOME, { part: scene.part(glides), size: 1.2 });
  const ROOT: Vec3 = [HOME[0] - 0.36, HOME[1] + 0.018, HOME[2]];
  const fluke = (s: number) => tipped(ellipsoid(-0.27, 0, s * 0.085, 0.058, 0.017, 0.105), [-0.24, 0, 0], [0, 1, 0], -s * 0.5);
  const tail = new Thing().add(melted(0.03, pole([0.05, 0, 0], [-0.24, 0, 0], 0.056, 0.026), fluke(1), fluke(-1)), (x, y) => ({ mat: y < -0.03 && x > -0.12 ? pale : skin, tone: 1 }));
  scene.put(tail, ROOT, { part: scene.part({ ...glides, pivot: ROOT, axis: [0, 0, 1], swing: 0.36, start: 1 }), size: 1.2 });
  const BALL: Vec3 = [HOME[0] + 0.585, HOME[1] + 0.105, HOME[2]];
  const ball = scene.part({ ...glides, pivot: BALL });
  scene.add(sphere(...BALL, 0.125), (_x, y) => ({ mat: Math.abs(y - BALL[1]) < 0.036 ? pale : red, tone: 1.04 }), { part: ball });
  return () => scene.spot("Let the dolphin toss its ball", { who, at: [HOME[0] + 0.15, HOME[1] + 0.03, HOME[2]] }, 0.46, act.hop(ball, 1.5, 0.62), act.spin(ball, 1.5, 2), act.swing({ who }, 0.5, { turn: 0.3 }), act.bow({ who }, 0.7, [0, 0.12, 0], 1.25));
}

/** What the shelf has already. */
interface TinMats {
  tin: number;
  red: number;
  pale: number;
  gold: number;
  black: number;
  pink: number;
}

/** A mouse at the wheel of a sardine tin, for the long shelf. */
export function sardineCar(scene: Scene, kit: Kit, { tin, red, pale, gold, black, pink }: TinMats): Lead {
  const HOME: Vec3 = [-1.7, 0, 0.84];
  const who = scene.follower({ home: HOME, front: AHEAD, from: [-REACH, 0, HOME[2]], to: [REACH, 0, HOME[2]], speed: 1.8, strolls: 50, line: true });
  const shakes = { pivot: [HOME[0], 0.1, HOME[2]] as Vec3, axis: [0, 0, 1] as Vec3, swing: 0.018, move: [0, 0.006, 0] as Vec3, beats: 40, with: { who } };
  const drives = scene.part(shakes);
  const [R, LONG, WIDE, Y] = [0.092, 0.42, 0.1, 0.25];
  /** From above the tin is a bar with round ends. */
  const oblong = (grow: number, half: number) => shape((x, y, z) => Math.max(flat(Math.max(0, Math.abs(x) - LONG + 0.1), z) - WIDE - grow, Math.abs(y - Y) - half) * 0.95, [0, Y, 0], LONG + 0.1);
  const [out, inner] = [oblong(0, 0.105), oblong(-0.032, 0.3)];
  const car = new Thing()
    .add(shape((x, y, z) => Math.max(out.dist(x, y, z), -Math.max(inner.dist(x, y, z), Y - 0.06 - y)), out.centre, out.reach), { mat: tin, tone: 1.04 })
    // The lid is rolled up in front, with the key still in it.
    .add(together(rolled(0.36, 0.47, WIDE), box(0.4, 0.39, 0, 0.02, 0.06, WIDE, 0.01)), { mat: tin, tone: 1.16 })
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x - 0.36, y - 0.47) - 0.036) - 0.016, Math.abs(z - WIDE - 0.03) - 0.02), [0.36, 0.47, WIDE + 0.03], 0.08), gold);
  // A match for an aerial, and a red fish on each side.
  thin(car, [-0.36, 0.34, 0], [-0.43, 0.68, 0], gold, 1.1);
  car.add(ellipsoid(-0.435, 0.7, 0, 0.032, 0.044, 0.032), red);
  const fish = ["x....xxxx...", "xx.xxxxxxxx.", "xxxxxxxxxoxx", "xx.xxxxxxxx.", "x....xxxx..."];
  squares(fish, (c, x, y, s) => car.disc({ at: [x, Y + 0.012 + y, s * (WIDE + 0.007)], faces: [0, 0.05, s], r: 0.0108, mat: c === "o" ? black : red, light: [0.95, 0.85, 0.1, 0.1] }), 2);
  scene.put(car, HOME, { part: drives });
  // The mouse is drawn for the side it is seen from: a large round ear, a pointed nose.
  const grey = kit.mat("mouse", { surface: "metal", gain: 1.24, glow: 0.42, grain: 0.04 });
  const DRIVER: Vec3 = [HOME[0] - 0.12, 0.26, HOME[2]];
  const arm = (s: number) => capsule([0.02, 0.13, 0.06 * s], [0.19, 0.12, 0.05 * s], 0.026);
  const driver = new Thing().add(melted(0.03, ellipsoid(0, 0.08, 0, 0.092, 0.11, 0.075), arm(1), arm(-1)), pink).add(ellipsoid(0, 0.18, 0, 0.082, 0.028, 0.072), gold);
  scene.put(driver, DRIVER, { part: drives });
  const head = new Thing()
    .add(melted(0.035, ellipsoid(0.01, 0.075, 0, 0.1, 0.088, 0.082), ellipsoid(0.105, 0.052, 0, 0.055, 0.034, 0.036)), (x, y) => ({ mat: y < 0.03 && x > 0.05 ? pale : grey, tone: 1 }))
    .add(together(across(-0.05, 0.165, 0.045, 0.082, 0.02), across(-0.05, 0.165, -0.045, 0.082, 0.02)), { mat: grey, tone: 0.86 })
    .add(sphere(0.166, 0.062, 0, 0.022), pink);
  for (const s of [-1, 1]) {
    for (let a = 0; a < 26; a++) {
      const r = 0.05 * Math.sqrt((a + 0.5) / 26);
      head.disc({ at: [-0.05 + r * Math.cos(a * 2.4), 0.165 + r * Math.sin(a * 2.4), s * 0.068], faces: [0, 0, s], r: 0.0135, mat: pink, light: [0.9, 0.9, 0, 0] });
    }
    for (const dy of [0, 0.014]) head.disc({ at: [0.058, 0.09 + dy, s * 0.083], faces: [0.3, 0, s], r: 0.0145, mat: black, light: [1, 1, 0, 0] });
  }
  const NECK: Vec3 = [DRIVER[0] + 0.02, DRIVER[1] + 0.2, DRIVER[2]];
  scene.put(head, NECK, { part: scene.part({ ...shakes, pivot: NECK, watch: { front: AHEAD, most: 0.5 } }) });
  // Buttons for wheels, two on each axle.
  for (const x of [-0.25, 0.25]) {
    const axle: Vec3 = [HOME[0] + x, R, HOME[2]];
    const button = new Thing().add(together(across(0, 0, WIDE + 0.012, R, 0.022), across(0, 0, -WIDE - 0.012, R, 0.022)), { mat: x > 0 ? gold : pink, tone: 1 });
    for (const s of [-1, 1]) for (const [hx, hy] of [[0.026, 0], [-0.026, 0], [0, 0.026], [0, -0.026]]) button.disc({ at: [hx, hy, s * (WIDE + 0.038)], faces: [0, 0, s], r: 0.013, mat: black, light: [0.7, 0.6, 0, 0] });
    scene.put(button, axle, { part: scene.part({ pivot: axle, axis: [0, 0, -1], with: { who, rolls: 1 / R } }) });
  }
  return () => scene.spot("Let the sardine tin hop", { who, at: [HOME[0], 0.34, HOME[2]] }, 0.44, act.hop({ who }, 0.75, 0.36), act.spin({ who, through: [HOME[0], 0.3, HOME[2]], along: [0, 0, 1] }, 0.75, 1));
}

/** What the street has already. */
interface ScooterMats {
  red: number;
  pale: number;
  black: number;
  iron: number;
  amber: number;
  cyan: number;
  pink: number;
}

/** A cat on a scooter that brings noodles, for the neon street. */
export function scooterCat(scene: Scene, kit: Kit, { red, pale, black, iron, amber, cyan, pink }: ScooterMats): Lead {
  const HOME: Vec3 = [1.6, 0, 1.0];
  const who = scene.follower({ home: HOME, front: AHEAD, from: [-REACH, 0, HOME[2]], to: [REACH, 0, HOME[2]], speed: 2.2, strolls: 45, line: true });
  const hums = scene.part({ pivot: HOME, move: [0, 0.007, 0], beats: 40, with: { who } });
  const R = 0.095;
  const ride = new Thing()
    .add(melted(0.04, ellipsoid(-0.24, 0.2, 0, 0.155, 0.1, 0.075), box(-0.02, 0.105, 0, 0.2, 0.022, 0.07, 0.015), pole([0.16, 0.11, 0], [0.235, 0.36, 0], 0.045, 0.04)), (_x, y) => ({ mat: red, tone: y < 0.1 ? 0.6 : 1.05 }))
    .add(box(-0.2, 0.31, 0, 0.13, 0.026, 0.062, 0.02), black)
    .add(together(pole([0.225, 0.34, 0], [0.205, 0.47, 0], 0.018), pole([0.2, 0.47, -0.11], [0.2, 0.47, 0.11], 0.0165)), iron)
    .add(sphere(0.275, 0.4, 0, 0.042), (x) => (x > 0.285 ? amber : pale));
  for (const x of [-0.27, 0.27]) {
    const guard = shape((wx, y, z) => Math.max(Math.abs(flat(wx - x, y - R) - R - 0.022) - 0.014, Math.abs(z) - 0.045, R + 0.03 - y), [x, R + 0.06, 0], 0.13);
    ride.add(across(x, R, 0, R, 0.03), (wx, y) => ({ mat: flat(wx - x, y - R) < 0.045 ? pale : black, tone: 1 })).add(guard, { mat: red, tone: 0.9 });
  }
  // The box with the noodles, and a light under the board that shines on the road.
  ride.add(box(-0.39, 0.45, 0, 0.1, 0.1, 0.09, 0.016), (_x, y) => (y > 0.52 ? red : { mat: pale, tone: 0.92 }));
  const bowl = ["x...x", ".x.x.", "xxxxx", "xxxxx", ".xxx."];
  squares(bowl, (_c, x, y, s) => ride.disc({ at: [-0.39 + x, 0.44 + y, s * 0.096], faces: [0, 0, s], r: 0.0155, mat: y > 0.01 ? pink : red, light: [1, 1, 0, 0] }));
  for (const s of [-1, 1]) for (let x = -0.17; x <= 0.15; x += 0.0136) ride.disc({ at: [x, 0.072, s * 0.074], faces: [0, 0.1, s], r: 0.0125, mat: cyan });
  for (let k = 0; k < 30; k++) ride.disc({ at: [-0.24 + 0.48 * fract(k * 0.618), 0.012, -0.1 + 0.26 * fract(k * 0.37)], faces: [0, 1, 0.4], r: 0.0135, mat: cyan, tone: 0.55 });
  const cat = catOf(kit, { coat: kit.mat("tomcat", { surface: "light", gain: 0.74, glow: 0.5, grain: 0.04 }), marks: pale, pattern: "socks", eyes: cyan, nose: pink, whiskers: pale, pose: "sits" });
  const SEAT: Vec3 = [-0.1, 0.335, 0];
  ride.with(cat.body, SEAT, Math.PI / 2, 0.76);
  scene.put(ride, HOME, { part: hums });
  // The helmet goes on its head, which turns to the pointer.
  const helmet = shape((x, y, z) => Math.max(Math.abs(Math.hypot(x, y - 0.12, z - 0.02) - 0.178) - 0.022, 0.155 - y), [0, 0.2, 0.02], 0.22);
  const NECK: Vec3 = [HOME[0] + SEAT[0] + cat.neck[2] * 0.76, SEAT[1] + cat.neck[1] * 0.76, HOME[2]];
  const head = new Thing().with(cat.head).add(helmet, (x) => ({ mat: Math.abs(x) < 0.03 ? pale : red, tone: 1.05 }));
  const looks = scene.part({ pivot: NECK, axis: AHEAD, swing: 0.05, move: [0, 0.007, 0], beats: 40, watch: { front: AHEAD, most: 1 }, with: { who } });
  scene.put(head, NECK, { yaw: Math.PI / 2, size: 0.76, part: looks });
  const BACK_WHEEL: Vec3 = [HOME[0] - 0.27, R, HOME[2]];
  return () => scene.spot("Let the cat pull a wheelie", { who, at: [HOME[0] - 0.05, 0.42, HOME[2]] }, 0.4, act.go({ who, through: BACK_WHEEL, along: [0, 0, 1] }, 1.6, { turn: 0.75 }), act.hop({ who }, 0.4, 0.05, { after: 1.25 }));
}

/** What the lane through space has already. */
type RocketMats = Record<"rose" | "red" | "cream" | "steel" | "white" | "gold" | "blue" | "glass" | "black", number>;

/** A rabbit on a rocket, for the lane through space. Gives back who it is, for what answers when it flies past. */
export function rocketRabbit(scene: Scene, kit: Kit, { rose, red, cream, steel, white, gold, blue, glass, black }: RocketMats): { who: number; calls: Lead } {
  const HOME: Vec3 = [-1.7, 1.95, 1.1];
  const who = scene.follower({ home: HOME, front: AHEAD, from: [-REACH, 0.55, HOME[2]], to: [REACH, 2.15, HOME[2]], beside: [-0.6, 0.3, 0], speed: 2.4, strolls: 48, line: true });
  const rocks = { pivot: HOME, axis: [0, 0, 1] as Vec3, swing: 0.05, beats: 6, move: [0, 0.02, 0] as Vec3, with: { who } };
  const flies = scene.part(rocks);

  // The rocket: a round body with a red nose, a ring around it, fins and the engine.
  const thick = (x: number) => 0.112 * Math.sqrt(Math.max(0, 1 - Math.abs((x - 0.02) / 0.44) ** 2.3));
  const hull = shape((x, y, z) => Math.max(flat(y, z) - thick(x), -0.3 - x, x - 0.45) * 0.72, [0.05, 0, 0], 0.46);
  const fin = (dy: number, dz: number) =>
    shape((x, y, z) => {
      const out = y * dy + z * dz;
      return Math.max(Math.abs(y * dz - z * dy) - 0.017, out - 0.08 - 0.62 * clamp(-0.06 - x, 0, 0.24), 0.04 - out, -0.37 - x, x + 0.06) * 0.85;
    }, [-0.2, dy * 0.13, dz * 0.13], 0.26);
  const rocket = new Thing()
    .add(hull, (x) => (x > 0.22 ? { mat: red, tone: 1.08 } : Math.abs(x + 0.17) < 0.026 ? { mat: gold, tone: 1 } : { mat: cream, tone: 1.02 }))
    .add(together(fin(-1, 0), fin(0.45, 0.89), fin(0.45, -0.89)), { mat: red, tone: 1 })
    .add(shape((x, y, z) => Math.max(flat(y, z) - 0.062 - 0.3 * clamp(-0.3 - x, 0, 0.1), Math.abs(x + 0.345) - 0.045), [-0.345, 0, 0], 0.13), { mat: steel, tone: 0.8 });
  for (const s of [-1, 1]) for (let i = 0; i < 30; i++) {
    const r = 0.043 * Math.sqrt((i + 0.5) / 30);
    rocket.disc({ at: [0.1 + r * Math.cos(i * 2.4), 0.004 + r * Math.sin(i * 2.4), s * 0.113], faces: [0, 0, s], r: 0.0125, mat: r > 0.031 ? gold : blue, tone: r > 0.031 ? 1 : 1.3, light: EVEN });
  }
  // The rabbit sits astride it, with a boot on each side.
  const rabbit = critterOf(kit, "rabbit", { fur: white, pale: white, coat: blue, legs: blue, left: "front", right: "front" });
  const SEAT = 0.045;
  rocket.with(rabbit.body, [-0.09, SEAT, 0], Math.PI / 2, 0.86);
  for (const s of [-1, 1]) rocket.add(capsule([-0.07, 0.13, 0.07 * s], [0.0, -0.02, 0.125 * s], 0.032), { mat: blue, tone: 1.1 }).add(ellipsoid(0.03, -0.045, 0.13 * s, 0.05, 0.028, 0.03), { mat: gold, tone: 0.95 });
  // Its scarf blows behind it.
  for (let u = 0; u <= 1; u += 0.05) for (const k of [-1, 0, 1]) for (const s of [-1, 1]) rocket.disc({ at: [-0.13 - 0.3 * u, SEAT + 0.23 + 0.028 * Math.sin(u * 7) + k * 0.013, 0.05 * s * (1 - u)], faces: [0, 0.2, s], r: 0.0118, mat: red, tone: 1.2 - 0.25 * (Math.round(u * 6) % 2), light: EVEN });
  scene.put(rocket, HOME, { part: flies, size: 1.12 });

  // Its head in a glass helmet, with room for the ears.
  const S = 0.96;
  const NECK: Vec3 = [HOME[0] - 0.1, HOME[1] + (SEAT + rabbit.neck[1] * 0.86) * 1.12, HOME[2]];
  // The head is drawn for the side it is seen from, with one ear behind the other.
  const ear = (z: number, lean: number) => tipped(ellipsoid(-0.03, 0.25, z, 0.03, 0.105, 0.02), [-0.03, 0.15, z], [0, 0, 1], lean);
  const head = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.085, 0, 0.1, 0.088, 0.086), ellipsoid(0.086, 0.062, 0, 0.046, 0.04, 0.046)), { mat: white, tone: 1 })
    .add(ear(0.04, 0.12), { mat: white, tone: 1.04 })
    .add(ear(-0.04, 0.62), { mat: white, tone: 0.84 })
    .add(sphere(0.133, 0.075, 0, 0.0185), rose, { shadow: false });
  for (const s of [-1, 1]) {
    for (const dy of [0, 0.014]) head.disc({ at: [0.05, 0.098 + dy, s * 0.084], faces: [0.3, 0, s], r: 0.0145, mat: black, light: EVEN });
    for (const [x, y] of [[0.076, 0.052], [0.09, 0.05], [0.083, 0.062]]) head.disc({ at: [x, y, s * 0.058], faces: [0.3, 0, s], r: 0.0125, mat: rose, light: EVEN });
    for (let y = 0.2; y < 0.33; y += 0.013) head.disc({ at: [-0.03 - 0.12 * (y - 0.15), y, s * 0.062], faces: [0, 0, s], r: 0.0125, mat: rose, light: EVEN });
  }
  // Its helmet: a ring of glass, and the light that falls on it.
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2;
    if (Math.sin(a) < -0.84) continue;
    for (const s of [-1, 1]) {
      head.disc({ at: [0.21 * Math.cos(a), 0.17 + 0.215 * Math.sin(a), s * 0.004], faces: [0, 0.1, s], r: 0.0112, mat: glass, tone: 1.05, light: EVEN });
      if (a > 0.5 && a < 1.1) head.disc({ at: [0.17 * Math.cos(a), 0.17 + 0.175 * Math.sin(a), s * 0.1], faces: [0, 0.1, s], r: 0.0135, mat: white, tone: 1.2, light: EVEN });
    }
  }
  scene.put(head, NECK, { size: S, part: scene.part({ ...rocks, pivot: NECK, axis: AHEAD, swing: 0, watch: { front: AHEAD, most: 0.62 } }) });

  // The flame, and a trail of stars, while it is on its way.
  const [flame, trail] = [scene.part({ ...rocks, swing: 0, beats: 40, move: [0.035, 0, 0], with: { who, when: "goes" } }), scene.part({ with: { who, when: "goes" } })];
  const fire = new Thing();
  for (let i = 0; i < 150; i++) {
    const u = (i + 0.5) / 150;
    const [a, wide] = [i * 2.4, 0.07 * (1 - u) ** 0.7 * Math.sqrt(fract(i * 0.618))];
    fire.disc({ at: [-0.4 - 0.36 * u, wide * Math.sin(a), wide * Math.cos(a)], faces: [0, 0.2, Math.cos(a) < 0 ? -1 : 1], r: mix(0.03, 0.014, u), mat: wide < 0.032 * (1 - u) ? gold : red, tone: 1.45, light: [1, 0.9, 0.4, 0] });
  }
  scene.put(fire, HOME, { part: flame, size: 1.12 });
  for (let k = 0; k < 6; k++) for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) for (const s of [-1, 1]) scene.disc({ at: [HOME[0] - 0.95 - 0.17 * k + dx * 0.0165, HOME[1] + 0.07 * Math.sin(k * 2.3) + dy * 0.0165, HOME[2]], faces: [0, 0.2, s], r: 0.0125 - 0.0008 * k, mat: gold, tone: 1.3 - 0.1 * k, part: trail, light: EVEN });
  return { who, calls: () => scene.spot("Let the rabbit roll its rocket", { who, at: [HOME[0], HOME[1] + 0.1, HOME[2]] }, 0.44, act.spin({ who, through: [HOME[0], HOME[1] + 0.05, HOME[2]], along: AHEAD }, 1.5, 2)) };
}
