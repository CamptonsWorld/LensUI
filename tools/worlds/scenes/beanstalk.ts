import { beast, burstOf, cloud, flag, onRails, person, route } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";
import { flies } from "../wings";

const TAU = Math.PI * 2;
/** How high the giant's cloud is. */
const SKY = 2.15;
/** The beanstalk, from the ground (0) to the cloud (1). */
const stalk = (t: number): Vec3 => [0.22 + 0.13 * Math.sin(t * 5.2) + 0.2 * t * t, t * SKY, -0.12 + 0.13 * Math.cos(t * 5.2) - 0.22 * t];

export function beanstalk(): Scene {
  const scene = new Scene("beanstalk", "Beanstalk", { rock: "#A59CC6", grass: "#6CC24A", wall: "#FBE6BC", roof: "#DE5B48", wood: "#9A6238", water: "#58B4EA", light: "#FFCF4A", pine: "#2E7D4F", cloth: "#E04A5E", bloom: "#F6B49C", metal: "#B9C3D8", snow: "#FFFFFF" });
  scene.about = "Jack climbs after your pointer, a pig with wings flies to it, and upstairs a giant is asleep.";
  scene.words = "jack fairy tale giant castle cloud golden egg goose beans plant climb climbing cow cottage axe swing story";
  scene.view = { yaw: 0.3, pitch: 0.2, distance: 17, target: [0.1, 1.2, 0] };
  scene.headroom = 0.12;
  scene.light = "day";
  scene.key = [-0.45, 0.72, 0.55];
  scene.lampColour = "#FFE0A0";
  scene.sky = skyLike("nature-sky-islands", { loop: 40, stops: ["#3C6EC4", "#6BA4E6", "#B4DAF8", "#FFE6C8", "#FFFEF8"] });
  const kit = new Kit(scene, 511);
  const [vine, dark, leafy, vein, white, gold, red, blue, wood, black, skin, cream, stone, tiles, hair, brown] = [
    kit.mat("vine", { surface: "pine", gain: 1.35, glow: 0.3 }), kit.mat("vine shade", { surface: "pine", gain: 1.0, glow: 0.24 }), kit.mat("big leaf", { surface: "grass", gain: 1.08, glow: 0.34, grain: 0.1 }), kit.mat("vein", { surface: "grass", gain: 1.35, glow: 0.45, grain: 0.05 }),
    kit.mat("white", { glow: 0.42 }), kit.mat("gold", { surface: "light", gain: 0.86, glow: 0.5 }), kit.mat("cloth", { glow: 0.32 }), kit.mat("water", { glow: 0.32 }), kit.mat("wood", { glow: 0.26 }), kit.mat("black"), kit.mat("skin", { surface: "bloom", gain: 1.04, glow: 0.46 }), kit.mat("wall", { glow: 0.3 }),
    kit.mat("castle", { surface: "rock", gain: 1.3, glow: 0.5 }), kit.mat("roof", { glow: 0.26 }), kit.mat("red hair", { surface: "light", gain: 0.6, glow: 0.4 }), kit.mat("dark", { glow: 0.3 }),
  ];
  const [soil, sand] = [kit.mat("soil", { glow: 0.2 }), kit.mat("sand", { glow: 0.2 })];
  kit.mat("grass", { gain: 0.95, glow: 0.32 });
  kit.mat("rock", { glow: 0.24 });
  const fluff = kit.mat("cloud", { surface: "snow", gain: 1.15, glow: 0.5, grain: 0.05, soft: true });
  const [lit, lit2] = [kit.mat("lit"), kit.mat("lit2")];

  // ── the farm ──
  const { ground } = kit.island({ r: 1.24, seed: 21, uneven: 0.42, deep: 0.5, long: 1.12, hill: (x, z) => 0.05 * Math.exp(-(((x - 0.25) / 0.4) ** 2) - ((z + 0.05) / 0.4) ** 2), paint: (x, z) => {
    if (flat((x + 0.86) / 0.3, (z - 0.62) / 0.3) < 1) return { mat: soil, tone: fract((x + 9) / 0.15) < 0.4 ? 0.78 : 1.05 };
    const way = Math.abs(x + 0.62 - 0.35 * (z - 0.2)) - 0.1;
    return z > 0.16 && way < 0.03 * noise(x * 9, 1, z * 9) ? { mat: sand, tone: 0.96 } : null;
  } });
  const on = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  scene.put(kit.house({ w: 0.62, d: 0.4, h: 0.8, roof: 0.52, eave: 0.1, walls: "plaster", wallMat: cream, door: 0.2, windows: [["front", -0.3, 0.44, 0.15, 0.15], ["right", 0, 0.44, 0.13, 0.15]], lit: lit2, chimney: { x: -0.34, z: -0.14, smoke: true } }), on(-0.78, -0.24, -0.02), { yaw: 0.2, size: 0.62 });
  scene.lamp([-0.74, 0.3, 0.26], { reach: 0.7, power: 0.8, group: 1 });
  for (let i = 0; i < 3; i += 1) for (let j = 0; j < 3; j += 1) if (i + j) scene.put(new Thing().add(uneven(sphere(0, 0.05, 0, 0.056), 0.02, 18, i * 3 + j), { mat: j === 1 ? red : vein, tone: 0.95 }), on(-1.0 + i * 0.15, 0.5 + j * 0.13), {});
  scene.put(kit.fence([[-1.28, 0, 0.34], [-1.12, 0, 0.88], [-0.76, 0, 1.02]], { h: 0.2 }), [0, ground(-1.1, 0.7) - 0.02, 0]);
  kit.tufts(130, [1.25, 1.1], ground, (x, z) => flat(x / 1.12, z) < 1.1 && flat(x + 0.78, z + 0.2) > 0.62 && flat(x + 0.86, z - 0.62) > 0.36 && flat(x - 0.2, z) > 0.3 && flat(x - 0.1, z - 0.8) > 0.2 && flat(x + 0.1, z - 0.2) > 0.26, { flowers: ["white", "bloom", "brass"], often: 0.3 });
  scene.put(person(kit, { coat: blue, legs: blue, skin, hat: "none", wave: true }).add(cone(0, 0.12, 0, 0.115, 0.05, 0.12), blue).add(box(0, 0.15, 0.075, 0.05, 0.09, 0.02, 0.01), white).add(melted(0.02, ellipsoid(0, 0.4, -0.015, 0.064, 0.05, 0.062), sphere(0, 0.45, -0.05, 0.035)), brown), on(-0.42, 0.62), { yaw: 0.7, size: 0.98, looks: 0.8 });

  // ── a cow that was meant to be sold ──
  const COW = on(0.62, 0.72);
  const cow = scene.part({ pivot: [COW[0] + 0.24, COW[1] + 0.32, COW[2]], axis: [0, 0, 1], swing: 0.05, beats: 4, near: { reach: 0.44, move: [0, 0.045, 0], turn: 0.5, at: [COW[0], COW[1] + 0.26, COW[2]] } });
  const spots = (x: number, y: number, z: number): Paint => (noise(x * 9 + 5, y * 9, z * 9 + 1) > 0.1 ? { mat: brown, tone: 1.1 } : white);
  const whole = beast(kit, { coat: "white", snout: skin, long: 0.23, wide: 0.105, deep: 0.115, legs: 0.15, thick: 0.034, neck: [0.02, 0.05], head: 0.085, tail: "long", ears: "side", paint: spots });
  const body = scene.part({ pivot: COW, near: { reach: 0.44, move: [0, 0.045, 0], at: [COW[0], COW[1] + 0.26, COW[2]] } });
  scene.put(whole, COW, { yaw: 1.05, part: body });
  scene.put(new Thing().add(together(...[-1, 1].map((s) => capsule([s * 0.035, 0.44, 0.15], [s * 0.075, 0.5, 0.15], 0.014))), cream), COW, { yaw: 1.05, part: body });
  const BELL: Vec3 = [COW[0] + Math.sin(1.05) * 0.2, COW[1] + 0.22, COW[2] + Math.cos(1.05) * 0.2];
  scene.put(new Thing().add(together(cone(0, 0, 0, 0.05, 0.024, 0.036), sphere(0, -0.04, 0, 0.018)), gold), BELL, { part: cow });

  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const note = (at: Vec3, start: number) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 1.5) * 0.04, at[1] + (2 - j) * 0.04, at[2]] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.029, mat: gold, start }] : [])));
  const ding = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 1.7 }, [...note([COW[0] + 0.12, COW[1] + 0.68, COW[2] + 0.1], 0), ...note([COW[0] + 0.36, COW[1] + 0.6, COW[2] + 0.1], 1)]);

  // ── the beanstalk: three stems wound round each other ──
  const stem = (x: number, y: number, z: number): [number, number] => {
    const t = clamp(y / SKY, -0.04, 1.02);
    const c = stalk(t);
    let near = 9;
    let which = 0;
    for (let k = 0; k < 3; k += 1) {
      const a = y * 5.4 + (k * TAU) / 3;
      const o = 0.084 * (1 - 0.36 * t);
      const d = flat(x - c[0] - o * Math.cos(a), z - c[2] - o * Math.sin(a)) - 0.069 * (1 - 0.38 * t) - 0.06 * clamp(0.18 - y, 0, 0.18);
      if (d < near) [near, which] = [d, k];
    }
    return [near, which];
  };
  scene.add(shape((x, y, z) => Math.max(stem(x, y, z)[0] * 0.68, -0.06 - y, y - SKY - 0.06), [0.36, SKY / 2, -0.24], 1.5), (x, y, z) => ({ mat: [vine, dark, leafy][stem(x, y, z)[1]], tone: 0.95 + 0.1 * Math.sin(y * 22 + stem(x, y, z)[1] * 2) }));
  const leaf = (s: number): Thing => {
    const half = (v: number) => s * 1.64 * Math.sqrt(clamp(v, 0, 1)) * clamp(1 - v, 0, 1) ** 0.75;
    const lift = (x: number, z: number) => 0.32 * s * Math.sin(Math.PI * clamp(z / (2 * s), 0, 1)) - 0.36 * s * clamp(z / (2 * s), 0, 1) ** 2 + (0.24 * x * x) / s;
    return new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(y - lift(x, z)) - 0.024, Math.abs(x) - half(z / (2 * s)), -z, z - 2 * s) * 0.58, [0, 0.06, s], s * 1.35), (x, _y, z) => (Math.abs(x) < 0.02 || fract((z - Math.abs(x) * 0.9 + 3) / (s * 0.42)) < 0.16 ? { mat: vein, tone: 1 } : { mat: leafy, tone: 0.92 + 0.1 * noise(x * 8, 1, z * 8) }))
      .add(pole([0, 0, -0.09], [0, 0.0, 0.05], 0.022), vine);
  };
  // Its leaves keep clear of the side that the boy climbs, which is the side you see.
  const FACE = 1.27;
  const leaves: [number, number, number][] = [[0.15, 3.7, 0.2], [0.17, 5.6, 0.22], [0.25, 0.25, 0.27], [0.33, 4.3, 0.24], [0.48, 3.35, 0.36], [0.56, 0.0, 0.33], [0.6, 5.3, 0.24], [0.68, 3.9, 0.24], [0.73, 2.75, 0.24], [0.8, 0.4, 0.22], [0.84, 4.9, 0.2], [0.9, 3.2, 0.2]];
  const tip = ([t, a, s]: [number, number, number], far: number, up = 0): Vec3 => [stalk(t)[0] + Math.cos(a) * (0.13 + 2 * s * far), stalk(t)[1] + up, stalk(t)[2] + Math.sin(a) * (0.13 + 2 * s * far)];
  for (const l of leaves) scene.put(leaf(l[2]), tip(l, 0), { yaw: Math.PI / 2 - l[1] });
  // Pods, and tendrils that curl.
  for (const [t, a] of [[0.3, 2.3], [0.42, 0.55], [0.66, 0.6], [0.78, 2.1]]) {
    const at = stalk(t);
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    scene.add(together(...[0, 1, 2, 3].map((k) => sphere(at[0] + cx * (0.15 + 0.012 * k * (3 - k)), at[1] - 0.02 - k * 0.062, at[2] + cz * (0.15 + 0.012 * k * (3 - k)), 0.036 - 0.004 * Math.abs(k - 1.4)))), { mat: t > 0.6 ? red : vein, tone: 0.95 });
  }
  for (const [t, a, s] of [[0.2, 1.9, 1], [0.62, 2.0, -1], [0.87, 1.0, 1]]) {
    const at = stalk(t);
    const point = (k: number): Vec3 => {
      const [r, w] = [0.12 * (1 - k / 26), k * 0.52];
      const out = 0.13 + k * 0.006 + r;
      return [at[0] + Math.cos(a) * out + Math.cos(w) * r * 0.6, at[1] + 0.02 + k * 0.004 + s * Math.sin(w) * r * 0.7, at[2] + Math.sin(a) * out];
    };
    scene.add(together(...Array.from({ length: 22 }, (_, k) => pole(point(k), point(k + 1), 0.017))), vein);
  }

  // ── the boy, on his way up ──
  const front = (t: number, far: number): Vec3 => [stalk(t)[0] + Math.cos(FACE) * far, stalk(t)[1], stalk(t)[2] + Math.sin(FACE) * far];
  const [CLIMB, FROM] = [[0.1, 0.16, 0.22, 0.28, 0.34, 0.4, 0.46, 0.52, 0.57].map((t) => front(t, 0.235 - 0.04 * t)), 0.36];
  const [{ who: boy, at: J }] = onRails(scene, CLIMB, { speed: 1, starts: FROM, turns: false });
  const UP = CLIMB[CLIMB.length - 1];
  // He holds on with one hand and the other foot, then the other way about.
  const jack = scene.part({ pivot: [J[0], J[1] + 0.24, J[2]], axis: [Math.sin(0.3), 0, Math.cos(0.3)], swing: 0.1, with: { who: boy, pace: 17 } });
  const TALL = 1.34;
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.17, 0, 0.07, 0.05, 0.055), capsule([0, 0.18, 0], [0, 0.27, 0], 0.06)), gold)
    .add(sphere(0, 0.35, 0, 0.06), skin).add(ellipsoid(0, 0.372, 0.008, 0.065, 0.05, 0.063), brown)
    .add(melted(0.02, ellipsoid(0, 0.42, 0, 0.07, 0.03, 0.065), cone(-0.03, 0.46, 0, 0.04, 0.01, 0.04)), red)
    .add(box(0, 0.23, 0.065, 0.042, 0.055, 0.026, 0.014), wood), J, { yaw: 0.3, size: TALL, part: jack });
  for (const s of [-1, 1]) {
    const holds = scene.part({ pivot: J, move: [0, s * 0.055, 0], with: { who: boy, pace: 17 } });
    scene.put(new Thing()
      .add(capsule([s * 0.035, 0.15, 0], [s * 0.083, 0.08, -0.05], 0.029), brown)
      .add(capsule([s * -0.05, 0.27, 0], [s * -0.096, 0.38, -0.06], 0.023), white), J, { yaw: 0.3, size: TALL, part: holds });
  }

  // ── a swing below the largest leaf ──
  const HANG = tip(leaves[4], 0.52, 0.12);
  const [AX, AZ] = [0.6, -0.8];
  const swing = scene.part({ pivot: HANG, axis: [AX, 0, AZ], swing: 0.16, beats: 7, near: { reach: 0.45, turn: 0.4, at: [HANG[0], HANG[1] - 0.66, HANG[2]] } });
  const SEAT: Vec3 = [HANG[0], HANG[1] - 0.66, HANG[2]];
  scene.add(together(...[-1, 1].map((s) => pole([HANG[0] + s * AX * 0.06, HANG[1], HANG[2] + s * AZ * 0.06], [SEAT[0] + s * AX * 0.11, SEAT[1] + 0.02, SEAT[2] + s * AZ * 0.11], 0.012))), cream, { part: swing });
  scene.put(new Thing().add(box(0, 0, 0, 0.125, 0.014, 0.06, 0.006), wood), SEAT, { yaw: 0.93, part: swing });
  scene.put(person(kit, { coat: red, legs: white, skin, hat: "none", sits: true }).add(melted(0.03, ellipsoid(0, 0.275, -0.015, 0.064, 0.05, 0.062), sphere(-0.085, 0.24, -0.02, 0.03), sphere(0.085, 0.24, -0.02, 0.03)), hair), [SEAT[0], SEAT[1] - 0.02, SEAT[2]], { yaw: 0.93, size: 1.02, part: swing });

  // ── a snail on a leaf ──
  const SNAIL = tip(leaves[5], 0.26, 0.11);
  const snail = scene.part({ pivot: SNAIL, axis: [0, 0, 1], near: { reach: 0.3, move: [0.12, -0.03, 0] } });
  scene.put(new Thing()
    .add(melted(0.02, capsule([0, 0.022, -0.09], [0, 0.03, 0.07], 0.026), capsule([0, 0.03, 0.07], [0, 0.1, 0.1], 0.024)), cream)
    .add(together(capsule([-0.015, 0.11, 0.1], [-0.035, 0.165, 0.12], 0.009), capsule([0.015, 0.11, 0.1], [0.035, 0.165, 0.12], 0.009)), cream)
    .add(tipped(shape((x, y, z) => flat(Math.max(0, Math.abs(y - 0.1) - 0.02), flat(x, z)) - 0.085, [0, 0.1, 0], 0.13), [0, 0.1, 0], [0, 0, 1], Math.PI / 2), (_x, y, z) => {
      const [r, a] = [flat(y - 0.1, z), Math.atan2(y - 0.1, z)];
      return fract(r / 0.08 - a / TAU) < 0.42 ? { mat: tiles, tone: 0.8 } : { mat: hair, tone: 1.1 };
    }), SNAIL, { yaw: Math.PI / 2, size: 1.1, part: snail });

  // ── an axe in the stem, for later ──
  const CUT: Vec3 = [stalk(0.1)[0] - 0.12, 0.3, stalk(0.1)[2] + 0.13];
  const GRIP: Vec3 = [CUT[0] - 0.36, 0.24, CUT[2] + 0.28];
  const axe = scene.part({ pivot: GRIP, axis: [0, 1, 0], near: { reach: 0.34, turn: -0.4, at: CUT } });
  scene.add(pole(CUT, GRIP, 0.022, 0.027), wood, { part: axe });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(y) - 0.032 - 0.3 * Math.max(0, -z), Math.abs(x) - 0.026 - 0.12 * z, z - 0.045, -0.125 - z) * 0.8, [0, 0, -0.04], 0.13), { mat: kit.mat("metal", { glow: 0.3 }), tone: 1.1 }), CUT, { yaw: -0.91, size: 1.35, part: axe });
  const chips = scene.burst({ at: CUT, count: 44, mat: [vein, cream, vine], r: 0.026, speed: 1.0, gravity: 1.8, seconds: 0.95, spread: 0.9, wide: 0.04, way: [-0.5, 0.7, 0.6] });

  // ── magic beans, and what comes of them ──
  const BEANS = on(0.1, 0.8);
  const colours = [red, blue, gold, vein, kit.mat("violet", { surface: "rock", gain: 1.0, glow: 0.6 })];
  colours.forEach((mat, i) => scene.add(ellipsoid(BEANS[0] + 0.1 * Math.cos(i * 1.26 + 0.3), BEANS[1] + 0.035, BEANS[2] + 0.08 * Math.sin(i * 1.26 + 0.3), 0.046, 0.033, 0.034), { mat, tone: 1.2 }));
  const sprouts = scene.part({ pivot: BEANS, shown: [0, 0.54, 0], near: { reach: 0.32, move: [0, 0.2, 0], stays: 1 } });
  for (const [x, z, h] of [[-0.13, 0.05, 0.42], [0.04, 0.12, 0.3], [0.13, -0.05, 0.5]]) scene.put(new Thing()
    .add(together(...Array.from({ length: 6 }, (_, k) => pole([0.02 * Math.sin(k * 1.3), (k * h) / 6, 0], [0.02 * Math.sin((k + 1) * 1.3), ((k + 1) * h) / 6, 0], 0.017))), vine)
    .with(leaf(0.07), [0.01, h * 0.62, 0], 1.2).with(leaf(0.09), [-0.01, h * 0.86, 0], -1.4), [BEANS[0] + x, BEANS[1] - 0.54, BEANS[2] + z], { part: sprouts });
  const magic = scene.burst({ at: [BEANS[0], BEANS[1] + 0.06, BEANS[2]], count: 70, mat: [gold, vein, white, blue], r: 0.026, speed: 0.95, gravity: 0.4, seconds: 1.8, spread: 0.7, wide: 0.12, light: [1, 1, 0, 0] });

  // ── the cloud, flat on top ──
  const CLOUD: Vec3 = [0.5, SKY - 0.12, -0.26];
  const puffs: Shape[] = Array.from({ length: 13 }, (_, i) => {
    const a = (i / 13) * TAU;
    const r = 0.27 + 0.07 * Math.sin(i * 2.7);
    return ellipsoid(CLOUD[0] + Math.cos(a) * 0.96, CLOUD[1] - 0.02, CLOUD[2] + Math.sin(a) * 0.54, r, r * 0.72, r * 0.9);
  });
  scene.add(shape((x, y, z) => Math.max(melted(0.1, ...puffs, ellipsoid(CLOUD[0], CLOUD[1] - 0.08, CLOUD[2], 0.96, 0.27, 0.56)).dist(x, y, z), y - SKY - 0.035 * noise(x * 5, 1, z * 5) - 0.12 * clamp((flat((x - CLOUD[0]) / 0.96, (z - CLOUD[2]) / 0.54) - 0.86) / 0.2, 0, 1)) * 0.85, CLOUD, 1.42), (_x, y, _z, _nx, ny) => ({ mat: fluff, tone: 0.84 + 0.18 * ny + 0.16 * clamp((y - SKY + 0.4) / 0.4, 0, 1) }));
  for (const [x, y, z, w, s] of [[-1.5, 1.86, -0.5, 0.72, 3], [1.95, 1.5, -0.5, 0.6, 8], [-1.62, 1.08, 0.2, 0.42, 5]]) {
    const drift = scene.part({ pivot: [x, y, z], move: [0.06, 0.02, 0], beats: 1, start: s * 0.13 });
    scene.put(cloud(kit, w, s), [x, y, z], { part: drift });
  }

  // ── the castle ──
  const Q: Vec3 = [1.08, SKY - 0.01, -0.42];
  const bricks = kit.masonry("stone", stone);
  const merlons = (r: number, h: number) => (x: number, y: number, z: number) => (y > h - 0.06 && fract((Math.atan2(z, x) / TAU) * 7) < 0.45 ? 0.05 : 0) + flat(x, z) - r;
  const tower = (r: number, h: number, top: number) => new Thing()
    .add(shape((x, y, z) => Math.max(merlons(r + (y > h - 0.14 ? 0.025 : 0), h)(x, y, z), Math.abs(y - h / 2) - h / 2) * 0.85, [0, h / 2, 0], h / 2 + r + 0.05), (x, y, z) => bricks(Math.atan2(z, x) * r, y, x, y, z))
    .add(cone(0, h + top / 2 - 0.03, 0, r * 1.02, 0.008, top / 2), (_x, y) => ({ mat: tiles, tone: fract(y / 0.07) < 0.24 ? 0.8 : 1.02 }));
  scene.put(new Thing()
    .add(without(shape((x, y, z) => Math.max(Math.abs(x) - 0.32, Math.abs(z) - 0.2, -y, y - (fract((x + 5) / 0.13) < 0.5 ? 0.62 : 0.55)) * 0.9, [0, 0.3, 0], 0.52), shape((x, y, z) => Math.max(Math.abs(x) - 0.115, y < 0.24 ? -9 : flat(x, y - 0.24) - 0.115, 0.14 - z), [0, 0.18, 0.2], 0.3)), (x, y, z, nx) => bricks(Math.abs(nx) > 0.5 ? z : x, y, x, y, z))
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.115, -y, y < 0.24 ? -9 : flat(x, y - 0.24) - 0.115, Math.abs(z - 0.13) - 0.02), [0, 0.18, 0.13], 0.24), (x, y) => (Math.abs(Math.abs(x) - 0.03) < 0.018 && Math.abs(y - 0.16) < 0.018 ? gold : { mat: wood, tone: fract((x + 5) / 0.055) < 0.2 ? 0.6 : 0.95 }))
    .add(together(box(-0.18, 0.36, 0.2, 0.035, 0.065, 0.012, 0.004), box(0.18, 0.36, 0.2, 0.035, 0.065, 0.012, 0.004)), lit)
    .with(tower(0.14, 0.68, 0.36), [-0.35, 0, 0.14]).with(tower(0.14, 0.68, 0.36), [0.35, 0, 0.14]).with(tower(0.17, 0.84, 0.36), [0.08, 0, -0.14])
    .add(together(box(-0.35, 0.46, 0.275, 0.03, 0.055, 0.012, 0.004), box(0.35, 0.46, 0.275, 0.03, 0.055, 0.012, 0.004), box(0.08, 0.68, 0.025, 0.034, 0.055, 0.012, 0.004)), lit)
    .lamp([0, 0.34, 0.42], { reach: 0.75, power: 0.8, group: 0 }).lamp([0.08, 0.7, 0.12], { reach: 0.5, power: 0.6, group: 0, halo: 0.35 }), Q, { yaw: 0.1 });
  scene.put(flag(kit, 0.17, [gold, red], { w: 0.19, tall: 0.11 }), [Q[0] + 0.08, Q[1] + 1.14, Q[2] - 0.14]);

  // ── the giant, asleep on his arms ──
  const G: Vec3 = [-0.18, SKY + 0.33, 0.02];
  scene.add(melted(0.04, capsule([G[0] - 0.42, SKY + 0.08, G[2] + 0.0], [G[0] + 0.12, SKY + 0.07, G[2] + 0.24], 0.11), capsule([G[0] + 0.44, SKY + 0.08, G[2] - 0.02], [G[0] - 0.08, SKY + 0.08, G[2] + 0.28], 0.11)), (x) => (Math.abs(x - G[0]) > 0.2 ? { mat: blue, tone: Math.abs(x - G[0]) < 0.25 ? 1.3 : 0.9 } : { mat: skin, tone: 1 }));
  const sleepy = kit.mat("sleepy", { surface: "water", gain: 0.6, glow: 0.8 });
  const Z = ["111", "001", "010", "100", "111"];
  const zed = (at: Vec3, start: number, size: number) => Z.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 1) * size, at[1] + (2 - j) * size, at[2]] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: size * 0.72, mat: sleepy, start }] : [])));
  const snore = burstOf(scene, { speed: 0.02, gravity: -0.18, seconds: 2.6 }, [...zed([G[0] - 0.12, G[1] + 0.4, G[2] + 0.2], 0, 0.042), ...zed([G[0] + 0.12, G[1] + 0.5, G[2] + 0.2], 1, 0.034)]);
  const head = scene.part({ pivot: [G[0], G[1] - 0.12, G[2]], axis: [1, 0, 0], move: [0, 0.018, 0], beats: 4, near: { reach: 0.6, move: [0, 0.05, 0], at: [G[0], G[1], G[2] + 0.1], throws: { bursts: [snore], by: [0, 0, 0] } } });
  const face = new Thing()
    .add(melted(0.04, ellipsoid(0, 0, 0, 0.235, 0.255, 0.215), ellipsoid(0, -0.02, 0.225, 0.062, 0.052, 0.07), sphere(-0.24, 0.0, -0.01, 0.066), sphere(0.24, 0.0, -0.01, 0.066)), skin)
    .add(uneven(melted(0.05, ellipsoid(0, -0.15, 0.1, 0.2, 0.13, 0.145), ellipsoid(-0.17, -0.06, 0.05, 0.07, 0.12, 0.1), ellipsoid(0.17, -0.06, 0.05, 0.07, 0.12, 0.1)), 0.03, 13, 4), (x, y, z) => (z > 0.2 && flat(x / 0.07, (y + 0.125) / 0.026) < 1 ? { mat: tiles, tone: 0.7 } : { mat: brown, tone: 1.0 }))
    .add(uneven(melted(0.05, ellipsoid(-0.19, 0.14, -0.06, 0.08, 0.09, 0.12), ellipsoid(0.19, 0.14, -0.06, 0.08, 0.09, 0.12), ellipsoid(0, 0.16, -0.14, 0.19, 0.12, 0.09)), 0.03, 14, 2), brown)
    .add(together(capsule([-0.15, 0.13, 0.165], [-0.05, 0.122, 0.196], 0.021), capsule([0.05, 0.122, 0.196], [0.15, 0.13, 0.165], 0.021)), brown)
    .add(together(capsule([-0.125, 0.04, 0.186], [-0.055, 0.032, 0.205], 0.013), capsule([0.055, 0.032, 0.205], [0.125, 0.04, 0.186], 0.013)), brown, { shadow: false });
  scene.put(face, G, { yaw: 0.34, size: 1.24, part: head });
  const eyes = scene.part({ pivot: [G[0], G[1] - 0.12, G[2]], axis: [1, 0, 0], shown: [Math.sin(0.34) * 0.09, 0.14, Math.cos(0.34) * 0.09] });
  scene.put(new Thing().add(together(ellipsoid(-0.09, 0.03, 0.115, 0.05, 0.052, 0.04), ellipsoid(0.09, 0.03, 0.115, 0.05, 0.052, 0.04)), white).add(together(sphere(-0.082, 0.02, 0.15, 0.022), sphere(0.082, 0.02, 0.15, 0.022)), black, { shadow: false }), G, { yaw: 0.34, size: 1.24, part: eyes });

  // ── his cup of tea, on the edge ──
  const CUP: Vec3 = [0.55, SKY + 0.0, 0.14];
  const cup = scene.part({ pivot: [CUP[0], CUP[1] + 0.02, CUP[2] + 0.12], axis: [1, 0, 0], near: { reach: 0.3, turn: 0.24, at: [CUP[0], CUP[1] + 0.13, CUP[2]] } });
  scene.put(new Thing()
    .add(without(shape((x, y, z) => Math.max(flat(x, z) - 0.095 - 0.045 * Math.sqrt(clamp(y / 0.2, 0, 1)), Math.abs(y - 0.1) - 0.1) * 0.85, [0, 0.1, 0], 0.19), cylinder(0, 0.16, 0, 0.112, 0.08)), (_x, y) => (y > 0.165 ? white : red))
    .add(cylinder(0, 0.135, 0, 0.115, 0.014), { mat: wood, tone: 1.0 })
    .add(shape((x, y, z) => flat(flat(x - 0.15, y - 0.1) - 0.05, z) - 0.018, [0.15, 0.1, 0], 0.08), red), CUP, { yaw: -0.5, size: 1.4, part: cup });
  const tea = scene.burst({ at: [CUP[0], CUP[1] + 0.02, CUP[2] + 0.36], count: 130, mat: [wood, { mat: wood, tone: 1.2 }].map((m) => (typeof m === "number" ? m : m.mat)), r: 0.036, speed: 0.22, gravity: 1.75, seconds: 2.3, spread: 0.6, wide: 0.06, way: [0, -1, 0.15] });

  // ── the goose, and what it lays ──
  const N: Vec3 = [1.33, SKY - 0.005, 0.06];
  scene.add(uneven(shape((x, y, z) => flat(flat(x - N[0], z - N[2]) - 0.12, (y - N[1] - 0.02) * 0.9) - 0.045, [N[0], N[1] + 0.02, N[2]], 0.2), 0.03, 20, 3), (x, y, z) => ({ mat: gold, tone: 0.72 + 0.2 * noise(x * 30, y * 30, z * 30) }));
  const goose = scene.part({ pivot: N, axis: [Math.sin(0.3), 0, Math.cos(0.3)], near: { reach: 0.42, move: [0, 0.05, 0], turn: 0.12, at: [N[0], N[1] + 0.2, N[2]] } });
  scene.put(new Thing()
    .add(melted(0.035, ellipsoid(0, 0.12, -0.02, 0.095, 0.09, 0.135), capsule([0, 0.16, 0.08], [0, 0.3, 0.1], 0.035), sphere(0, 0.335, 0.115, 0.047), capsule([0, 0.13, -0.12], [0, 0.18, -0.2], 0.03)), white)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.085, 0.135, -0.03, 0.028, 0.055, 0.105))), { mat: white, tone: 0.86 })
    .add(tipped(cone(0, 0.33, 0.19, 0.026, 0.008, 0.045), [0, 0.33, 0.17], [1, 0, 0], Math.PI / 2), hair)
    .add(together(sphere(-0.04, 0.35, 0.14, 0.012), sphere(0.04, 0.35, 0.14, 0.012)), black, { shadow: false })
    .add(together(cylinder(0, 0.385, 0.105, 0.032, 0.012, 0.004), ...[0, 1, 2, 3, 4].map((k) => cone(0.028 * Math.cos(k * 1.257), 0.405, 0.105 + 0.028 * Math.sin(k * 1.257), 0.012, 0.003, 0.018))), gold), N, { yaw: 0.6, size: 1.28, part: goose });
  const HAY = on(1.02, 0.2);
  scene.add(uneven(melted(0.05, ellipsoid(HAY[0], HAY[1] + 0.05, HAY[2], 0.2, 0.16, 0.17), ellipsoid(HAY[0] + 0.05, HAY[1] + 0.04, HAY[2] + 0.08, 0.16, 0.1, 0.12)), 0.04, 16, 7), (x, y, z) => ({ mat: gold, tone: 0.78 + 0.22 * noise(x * 26, y * 9, z * 26) }));
  const EGG: Vec3 = [N[0] - 0.02, N[1] + 0.1, N[2] + 0.02];
  const REST: Vec3 = [HAY[0] + 0.02, HAY[1] + 0.24, HAY[2] + 0.06];
  const egg = scene.part({ pivot: EGG, axis: [0, 0, 1], shown: [REST[0] - EGG[0], REST[1] - EGG[1], REST[2] - EGG[2]] });
  scene.add(ellipsoid(EGG[0], EGG[1], EGG[2], 0.052, 0.068, 0.052), { mat: kit.mat("egg", { surface: "light", gain: 1.0, glow: 0.82 }), tone: 1 }, { part: egg });
  const shine = scene.burst({ at: REST, count: 46, mat: [gold, white], r: 0.026, speed: 0.75, gravity: 0.5, seconds: 1.3, spread: 1.2, wide: 0.05, light: [1, 1, 0, 0] });

  // ── a pig that flies ──
  const [MID, P]: [Vec3, Vec3] = [[0.3, 0.95, -0.2], [1.42, 0.98, 0.3]];
  const pink = kit.mat("pig", { surface: "bloom", gain: 1.12, glow: 0.56 });
  const { who: pig } = flies(scene, {
    body: new Thing()
      .add(melted(0.045, ellipsoid(0, 0, 0, 0.12, 0.11, 0.155), sphere(0, 0.055, 0.15, 0.092)), pink)
      .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.06, -0.08, 0.08], [s * 0.07, -0.13, 0.13], 0.028), capsule([s * 0.06, -0.08, -0.08], [s * 0.07, -0.13, -0.15], 0.028), capsule([s * 0.05, 0.12, 0.15], [s * 0.085, 0.165, 0.17], 0.026)])), { mat: pink, tone: 0.8 })
      .add(shape((x, y, z) => Math.max(flat(x, y - 0.04) - 0.046, Math.abs(z - 0.24) - 0.022), [0, 0.04, 0.24], 0.055), (x, y, z) => (z > 0.255 && flat(Math.abs(x) - 0.018, y - 0.04) < 0.013 ? brown : { mat: pink, tone: 0.72 }))
      .add(together(sphere(-0.05, 0.095, 0.222, 0.018), sphere(0.05, 0.095, 0.222, 0.018)), black, { shadow: false }),
    wing: (s) => new Thing().add(melted(0.012, ...[0, 1, 2, 3].map((k) => capsule([0, 0, 0.04 - k * 0.035], [s * (0.29 - k * 0.045), 0.05, 0.02 - k * 0.075], 0.033))), (x, _y, z) => ({ mat: white, tone: Math.abs(x) > 0.2 || z < -0.14 ? 0.86 : 1.02 })),
    shoulder: [0.07, 0.075, 0],
  }, P, { yaw: -0.55, size: 1.5, flaps: 0.62, beats: 30, from: [-2.3, -0.2, 1.5], to: [2.5, 3.1, 1.55], speed: 1.9, strolls: 12 });
  // Twice round the stem, a little higher at the back.
  const lap = route(scene, pig, [...Array.from({ length: 11 }, (_, k): Vec3 => { const a = 1.15 + ((k + 1) * TAU) / 6; return [MID[0] + 1.16 * Math.sin(a), MID[1] + 0.12 - 0.22 * Math.cos(a), MID[2] + 1.16 * Math.cos(a)]; }), P], 0.1);

  // ── what a touch does ──
  scene.spot("Throw some magic beans", [BEANS[0], BEANS[1] + 0.05, BEANS[2]], 0.2, act.burst(magic), act.go(sprouts, 5, { move: [0, 0.54, 0] }), act.hop(sprouts, 1.9, 0.05));
  scene.spot("Swing the axe at the stem", [(CUT[0] + GRIP[0]) / 2, 0.25, (CUT[2] + GRIP[2]) / 2], 0.21, act.swing(axe, 1.1, { turn: -0.75 }), act.swing(axe, 1.1, { turn: -0.75, after: 1.1 }), act.burst(chips, 0.9), act.burst(chips, 2.0));
  scene.spot("Ring the bell on the cow", [COW[0], COW[1] + 0.26, COW[2]], 0.29, act.burst(ding), ...[0, 0.5].flatMap((after, i) => [act.swing(cow, 0.5, { turn: i ? 0.8 : -0.8, after }), act.hop(cow, 0.5, 0.07, { after }), act.hop(body, 0.5, 0.07, { after })]));
  scene.spot("Switch the lamp in the cottage", on(-0.8, -0.1, 0.36), 0.36, act.lamps(1));
  scene.spot("Push the swing under the leaf", [SEAT[0], SEAT[1] + 0.16, SEAT[2]], 0.22, act.swing(swing, 3.6, { turn: 0.75 }));
  scene.spot("Climb up the beanstalk", { who: boy, at: [J[0], J[1] + 0.26, J[2]] }, 0.26, act.send(boy, UP, 6));
  scene.spot("Slide the snail down the leaf", [SNAIL[0], SNAIL[1] + 0.08, SNAIL[2]], 0.17, act.go(snail, 5, { move: [0.36, -0.1, 0], turn: -0.36 }));
  scene.spot("Race the pig round the stem", { who: pig, at: [P[0], P[1] + 0.05, P[2]] }, 0.34, ...lap.acts);
  scene.spot("Tip out the giant's tea", [CUP[0], CUP[1] + 0.13, CUP[2]], 0.18, act.go(cup, 3.6, { turn: 1.5 }), act.burst(tea, 0.85));
  scene.spot("Ask the goose for an egg", [N[0], N[1] + 0.2, N[2]], 0.24, act.hop(goose, 0.5, 0.12, { turn: 0.1 }), act.hop(goose, 0.5, 0.12, { after: 0.55, turn: -0.1 }), act.go(egg, 6, { move: [REST[0] - EGG[0], REST[1] - EGG[1], REST[2] - EGG[2]], turn: -6.28, after: 0.5 }), act.bow(egg, 1.4, [0.16, 0.25, 0.3], 0.5), act.burst(shine, 2.75));
  scene.spot("Switch the lights in the castle", [Q[0], Q[1] + 0.42, Q[2] + 0.2], 0.4, act.lamps(0));
  scene.spot("Wake the giant upstairs", [G[0], G[1], G[2] + 0.1], 0.31, act.burst(snore), act.go(head, 5.4, { move: [0, 0.14, 0], after: 0.5 }), act.go(eyes, 5.4, { move: [Math.sin(0.34) * 0.09, 0.14, Math.cos(0.34) * 0.09], after: 0.5 }), act.swing(head, 1.6, { turn: 0.1, after: 2.6 }), act.swing(eyes, 1.6, { turn: 0.1, after: 2.6 }), act.hop(goose, 0.5, 0.14, { after: 2.6 }));
  return scene;
}
