import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, person, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, gable, melted, noise, pole, ring, shape, sphere, together, without, type Vec3 } from "../shapes";

export function ufoFarm(): Scene {
  const scene = new Scene("ufo-farm", "Visitors at the farm", { rock: "#6E6A80", grass: "#5F8F4F", wall: "#EDE3CF", roof: "#7A8199", wood: "#8E5F42", water: "#5AF0C0", light: "#FFD071", pine: "#C9A93F", cloth: "#B8403A", bloom: "#C08CF0", metal: "#93A0BC", snow: "#F4F8FF" });
  scene.about = "A saucer hovers over the farm at night, and its beam goes wherever you point. It would like to borrow a cow.";
  scene.words = "alien aliens ufo flying saucer abduction beam countryside barn corn chickens cows tractor follow";
  scene.view = { yaw: 0.4, pitch: 0.28, distance: 17, target: [0, 1.15, 0] };
  scene.sky = skyLike("nature-violet-sea", { mode: "horizon", stops: ["#070B22", "#141B48", "#2F2F78", "#6A4C9E", "#D99AB0"], params: { a: 1.3, b: 0.35 }, brightness: 0.95 });
  const kit = new Kit(scene, 431);
  const [red, white, wood, metal, iron] = [kit.mat("cloth"), kit.mat("white"), kit.mat("wood"), kit.mat("metal"), kit.mat("iron")];
  const hay = kit.mat("hay", { surface: "pine", gain: 1.1, grain: 0.2 });
  const alien = kit.mat("alien light", { surface: "water", gain: 1.1, glow: 1, group: 1, grain: 0.02 });

  // ── fields: grass in front, corn on the right with a circle pressed into it ──
  const RING: [number, number] = [1.45, -0.35];
  const corn = (x: number, z: number) => x > 0.45 && z < 0.85 && z > -1.75 && x < 2.6;
  const pressed = (x: number, z: number) => { const d = flat(x - RING[0], z - RING[1]); return Math.abs(d - 0.62) < 0.13 || d < 0.22 || (Math.abs(x - RING[0]) < 0.07 && d < 0.62); };
  const { ground } = kit.island({
    r: 2.95,
    seed: 29,
    deep: 1.5,
    uneven: 0.7,
    hill: (x, z) => 0.1 * noise(x * 0.9, 1, z * 0.9),
    paint: (x, z) => {
      if (corn(x, z)) return pressed(x, z) ? { mat: kit.mat("straw", { surface: "pine", gain: 0.95, grain: 0.18 }), tone: 0.8 + 0.25 * Math.sin(Math.atan2(z - RING[1], x - RING[0]) * 9 + flat(x - RING[0], z - RING[1]) * 30) } : { mat: kit.mat("soil"), tone: fract((x + z * 0.1) / 0.2) < 0.4 ? 0.8 : 1.1 };
      const path = Math.abs(z - 1.05 - 0.2 * Math.sin(x * 1.3)) < 0.16 && x < 0.5;
      return path ? { mat: kit.mat("soil"), tone: 1.3 } : { mat: kit.mat("grass"), tone: 0.86 + 0.28 * noise(x * 1.8, 0, z * 1.8) };
    },
  });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  const stalk = kit.mat("corn", { surface: "grass", gain: 1.1, grain: 0.25 });
  const cob = kit.mat("cob", { surface: "pine", gain: 1.2, grain: 0.1 });
  for (let x = 0.45; x < 2.6; x += 0.2)
    for (let z = -1.7; z < 0.85; z += 0.115) {
      const [px, pz] = [x + kit.between(-0.025, 0.025), z + kit.between(-0.03, 0.03)];
      if (flat(px, pz) > 2.7 || pressed(px, pz)) continue;
      const h = kit.between(0.36, 0.5);
      const y = ground(px, pz);
      for (let k = 0; k < 9; k++) scene.disc({ at: [px, y + (k / 9) * h, pz], faces: [0.2, 0.3, 0.9], r: 0.026, mat: stalk, moves: DISC.sway, start: 0.6 * (k / 9), tone: 0.6 + 0.55 * (k / 9) });
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) scene.disc({ at: [px + s * (0.03 + k * 0.026), y + h * 0.5 + 0.045 - k * 0.026 + s * 0.03, pz + 0.01], faces: [s * 0.4, 0.8, 0.4], r: 0.024, mat: stalk, moves: DISC.sway, start: 0.4, tone: 0.95 });
      scene.disc({ at: [px + 0.02, y + h * 0.66, pz + 0.03], faces: [0.2, 0.3, 0.9], r: 0.026, mat: cob, moves: DISC.sway, start: 0.42 });
      scene.disc({ at: [px, y + h + 0.02, pz], faces: [0.1, 0.5, 0.8], r: 0.024, mat: cob, moves: DISC.sway, start: 0.66, tone: 0.9 });
    }

  // ── the barn and the silo ──
  const barn = new Thing();
  const gambrel = (x: number, y: number) => Math.max(Math.abs(x) * 0.42 + (y - 1.42) * 0.91, Math.abs(x) * 0.92 + (y - 1.62) * 0.4);
  const planks = (u: number, y: number) => ({ mat: red, tone: fract(u / 0.095) < 0.13 ? 0.68 : 0.9 + 0.16 * shadeOf(Math.floor(u / 0.095)) + 0.03 * Math.sin(y * 20) });
  barn.add(without(shape((x, y, z) => Math.max(gambrel(x, y), Math.abs(x) - 0.64, Math.abs(z) - 0.78, -y - 0.05), [0, 0.7, 0], 1.3), box(0, 0.36, 0.78, 0.26, 0.37, 0.1), box(0, 1.02, 0.78, 0.13, 0.13, 0.1)), (x, y, z, nx) => {
    if (Math.abs(nx) < 0.5) {
      const cross = Math.abs(y - 0.8) < 0.024 || (Math.abs(Math.abs(x) - 0.3) < 0.026 && y < 0.8);
      if (cross && z > 0) return white;
    }
    return planks(Math.abs(nx) > 0.6 ? z : x, y);
  });
  barn.add(shape((x, y, z) => Math.max(Math.abs(gambrel(x, y) - 0.03) - 0.024, Math.abs(z) - 0.88, 0.66 - y) * 0.9, [0, 1.1, 0], 1.2), (x, y, z) => ({ mat: kit.mat("roof"), tone: fract(z / 0.12) < 0.12 ? 0.72 : 0.96 + 0.08 * noise(x * 6, y * 6, z * 3) }));
  barn.add(box(0, 0.36, 0.62, 0.26, 0.37, 0.02), kit.mat("lit"), { shadow: false }).add(box(0, 1.02, 0.68, 0.13, 0.13, 0.02), kit.mat("lit"), { shadow: false });
  barn.add(together(box(0, 1.02, 0.77, 0.012, 0.13, 0.014), box(0, 1.02, 0.77, 0.13, 0.012, 0.014)), white);
  barn.lamp([0, 0.42, 1.05], { reach: 0.95, power: 1.3, halo: 0.35 });
  const B: Vec3 = here(-1.15, -0.65);
  scene.put(barn, B, { yaw: 0.5 });
  // Its doors, half open, with a white cross on each.
  const out = (x: number, y: number, z: number): Vec3 => [B[0] + x * Math.cos(0.5) + z * Math.sin(0.5), B[1] + y, B[2] + z * Math.cos(0.5) - x * Math.sin(0.5)];
  const leaves = [-1, 1].map((s) => scene.part({ pivot: out(s * 0.27, 0, 0.8), axis: [0, 1, 0] }));
  [-1, 1].forEach((s, i) => scene.put(new Thing().add(box(-s * 0.135, 0.36, 0, 0.13, 0.36, 0.022), (x, y) => { const [u, v] = [(x + s * 0.135) / 0.13, (y - 0.36) / 0.36]; return Math.max(Math.abs(u), Math.abs(v)) > 0.86 || Math.abs(Math.abs(u) - Math.abs(v)) < 0.13 ? white : planks(x, y); }), out(s * 0.27, 0, 0.8), { yaw: 0.5 + s * 1.25, part: leaves[i] }));
  const silo: Vec3 = here(-1.95, -1.25);
  scene.put(new Thing().add(cylinder(0, 0.85, 0, 0.32, 0.9), (x, y, z) => ({ mat: metal, tone: fract(y / 0.16) < 0.14 ? 0.7 : 0.95 + 0.08 * Math.sin(Math.atan2(z, x) * 20) })).add(shape((x, y, z) => Math.max(ellipsoid(0, 1.75, 0, 0.34, 0.26, 0.34).dist(x, y, z), 1.75 - y), [0, 1.85, 0], 0.4), kit.mat("roof")), silo);

  // ── a windpump, a tractor, hay, a fence, a farmer, a dog ──
  const P: Vec3 = here(-0.1, -2.0);
  const vanes = scene.part({ pivot: [P[0], P[1] + 1.55, P[2] + 0.12], axis: [0, 0, 1], turns: 5 });
  scene.put(new Thing().add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => pole([x * 0.22, 0, z * 0.22], [x * 0.04, 1.5, z * 0.04], 0.015))), ...[0.35, 0.75, 1.12].map((y) => box(0, y, 0, 0.18 * (1 - y / 1.8), 0.011, 0.18 * (1 - y / 1.8)))), wood).add(box(0, 1.55, -0.16, 0.012, 0.1, 0.12), red), P);
  for (let i = 0; i < 12; i++) { const a = i * 0.5236; scene.add(pole([P[0] + Math.cos(a) * 0.05, P[1] + 1.55 + Math.sin(a) * 0.05, P[2] + 0.12], [P[0] + Math.cos(a) * 0.3, P[1] + 1.55 + Math.sin(a) * 0.3, P[2] + 0.12], 0.014, 0.036), metal, { part: vanes }); }
  const tractor = scene.part({ pivot: here(-1.75, 1.3), axis: [0, 0, 1] });
  scene.put(
    new Thing()
      .add(together(box(0, 0.24, 0.14, 0.085, 0.085, 0.21, 0.025), box(0, 0.22, -0.14, 0.12, 0.06, 0.12, 0.02)), kit.mat("leaf"))
      .add(together(upright(-0.17, 0.2, -0.16, 0.2, 0.05), upright(0.17, 0.2, -0.16, 0.2, 0.05), upright(-0.13, 0.11, 0.26, 0.11, 0.035), upright(0.13, 0.11, 0.26, 0.11, 0.035)), (_x, y, z) => (Math.min(flat(y - 0.2, z + 0.16) / 0.2, flat(y - 0.11, z - 0.26) / 0.11) < 0.5 ? kit.mat("brass") : iron))
      .add(together(pole([0.05, 0.3, 0.22], [0.05, 0.5, 0.22], 0.014), box(0, 0.31, -0.16, 0.08, 0.025, 0.07, 0.01), pole([0, 0.3, -0.02], [0, 0.4, -0.06], 0.01)), iron)
      .add(together(sphere(-0.05, 0.27, 0.355, 0.022), sphere(0.05, 0.27, 0.355, 0.022)), kit.mat("glow"), { shadow: false }),
    here(-1.75, 1.3),
    { yaw: 1.1, size: 1.25, part: tractor }
  );
  const HAY: Vec3 = [-0.12, ground(-0.12, -0.28) + 0.27, -0.28];
  const bale = scene.part({ pivot: [HAY[0], HAY[1] + 0.15, HAY[2]], axis: [0.3, 1, 0.2] });
  for (const [x, z, s] of [[-0.25, -0.35, 1], [-0.02, -0.2, 0.9], [-0.12, -0.28, 0.85]]) scene.put(new Thing().add(upright(0, 0.15, 0, 0.15, 0.13), (_x, y, z_) => ({ mat: hay, tone: 0.82 + 0.25 * Math.sin(flat(y - 0.15, z_) * 80) })), s === 0.85 ? HAY : [x, ground(x, z), z], { yaw: 0.5 + s, size: s, ...(s === 0.85 && { part: bale }) });
  scene.put(kit.fence([[-2.6, 0.55], [-2.35, 1.35], [-1.7, 2.0], [-0.85, 2.35], [0.1, 2.5], [1.0, 2.35]].map(([x, z]) => here(x, z)), { h: 0.26 }));
  // The farmer stands on the edge of the little circle that they run in.
  const F: Vec3 = here(-0.62, 1.55);
  const farmer = scene.part({ pivot: [F[0] + 0.16, 0, F[2] - 0.2] });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "straw", hatMat: "brass", wave: true }), F, { yaw: 0.9, size: 1.15, part: farmer });

  // ── hens in front of their house ──
  const hen = (coat: number): Thing =>
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.105, 0, 0.066, 0.066, 0.09), capsule([0, 0.13, 0.05], [0, 0.205, 0.075], 0.032), capsule([0, 0.13, -0.05], [0, 0.2, -0.105], 0.026)), coat)
      .add(together(ellipsoid(0, 0.25, 0.075, 0.016, 0.03, 0.034), sphere(0, 0.172, 0.112, 0.018)), red)
      .add(together(capsule([0, 0.205, 0.105], [0, 0.198, 0.135], 0.014), capsule([-0.03, 0.05, 0], [-0.03, 0.005, 0.01], 0.013), capsule([0.03, 0.05, 0], [0.03, 0.005, 0.01], 0.013)), kit.mat("brass"));
  const brown = kit.mat("hen", { surface: "wood", gain: 1.25, grain: 0.1 });
  const flock = [scene.part(), scene.part()];
  for (const [x, z, yaw, coat, k] of [[1.28, 1.32, 1.2, white, 0], [1.62, 1.66, -0.7, brown, 1], [1.2, 1.78, 0.4, white, 1], [1.72, 1.28, -1.5, white, 0]]) scene.put(hen(coat), here(x, z), { yaw, size: 1.1, part: flock[k] });
  scene.put(
    new Thing()
      .add(box(0, 0.24, 0, 0.24, 0.17, 0.17, 0.01), (x, y, z, nx) => planks(Math.abs(nx) > 0.6 ? z : x, y))
      .add(gable(0, 0.4, 0, 0.3, 0.25, 0.19), (x) => ({ mat: kit.mat("roof"), tone: fract(x / 0.1) < 0.16 ? 0.72 : 1 }))
      .add(box(-0.08, 0.2, 0.172, 0.06, 0.085, 0.012), kit.mat("black"), { shadow: false })
      .add(together(...[-0.2, 0.2].flatMap((x) => [-0.13, 0.13].map((z) => pole([x, 0, z], [x, 0.1, z], 0.022))), pole([-0.08, 0.12, 0.18], [-0.08, 0, 0.42], 0.034)), wood),
    here(2.12, 1.3),
    { yaw: -0.35, size: 1.1 }
  );
  kit.tufts(360, [2.8, 2.6], ground, (x, z) => flat(x, z) < 2.6 && !corn(x, z) && Math.abs(z - 1.05 - 0.2 * Math.sin(x * 1.3)) > 0.2 && !(x < -0.2 && z < 0.2 && z > -1.9 && x > -2.4), { flowers: ["white", "bloom"], often: 0.07 });
  kit.fireflies(18, [2.3, 2.0], [0.35, 0.9]);

  // ── cows: one of them is about to travel ──
  const patches = (x: number, y: number, z: number) => (noise(x * 7 + 3, y * 7, z * 7) > 0.12 ? { mat: iron, tone: 0.7 } : { mat: white, tone: 1 });
  const cow = (): Thing => beast(kit, { coat: "white", long: 0.24, wide: 0.12, deep: 0.115, legs: 0.17, neck: [0.06, 0.07], head: 0.09, snout: "bloom", tail: "long", thick: 0.032, ears: "side", paint: patches });
  scene.put(cow(), here(-0.35, 2.0), { yaw: 0.9, size: 1.05 });
  const lifted = here(0.35, 1.35);
  const other = here(-1.15, 0.45);
  const [flying, second] = [[lifted, 1.3, 1.12] as const, [other, 0.75, 1.05] as const].map(([at, yaw, size]) => {
    const part = scene.part({ pivot: [at[0], at[1] + 0.3, at[2]], axis: [0.35, 0.2, 1] });
    scene.put(cow(), at, { yaw, size, part });
    return part;
  });

  // ── the visitors: the foot of their beam goes to the place you point at ──
  const U: Vec3 = [0.35, 2.85, 1.2];
  const visit = scene.follower({ home: lifted, from: [-2.2, lifted[1], -0.95], to: [2.3, lifted[1], 1.75], speed: 2.3, strolls: 40 });
  const saucer = scene.part({ pivot: U, axis: [1, 0, 0.4], swing: 0.05, move: [0.06, 0.07, 0], beats: 2, with: { who: visit } });
  const lights = scene.part({ pivot: U, turns: 3, move: [0.06, 0.07, 0], beats: 2, with: { who: visit } });
  const beam = scene.part({ pivot: lifted, turns: 1, with: { who: visit } });
  const plate = shape((x, y, z) => { const r = flat(x, z); return Math.max(flat(Math.max(0, r - 0.46), y * 2.1) - 0.3, y - 0.17) * 0.6; }, [0, 0, 0], 0.85);
  scene.put(
    new Thing()
      .add(plate, (x, y, z) => ({ mat: metal, tone: fract((Math.atan2(z, x) / 6.2832) * 16) < 0.06 ? 0.72 : 1 + 0.25 * clamp(y * 4, -0.6, 0.6) }))
      .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.1, 0, 0.33, 0.33, 0.33).dist(x, y, z), 0.1 - y), [0, 0.26, 0], 0.36), (x, y, z) => ({ mat: kit.mat("dome", { surface: "bloom", gain: 0.9, glow: 0.3, group: 1 }), tone: 0.8 + 0.7 * clamp(-x + z * 0.4 + y * 0.6, 0, 0.6) }))
      .add(ring(0, 0.11, 0, 0.35, 0.03), iron)
      .add(cylinder(0, -0.16, 0, 0.27, 0.03, 0.01), alien, { shadow: false })
      .add(cylinder(0, -0.13, 0, 0.34, 0.035, 0.01), iron)
      .lamp([0, -0.35, 0], { reach: 1.5, power: 1.6, group: 1, halo: 0.7 }),
    U,
    { part: saucer, size: 1.1 }
  );
  for (let i = 0; i < 14; i++) scene.add(sphere(U[0] + Math.sin(i * 0.4488) * 0.76, U[1] - 0.01, U[2] + Math.cos(i * 0.4488) * 0.76, 0.048), i % 2 ? alien : kit.mat("glow"), { part: lights, shadow: false });
  // The light it stands on: rings of points, wider and wider towards the ground.
  const ray = kit.mat("ray", { surface: "water", gain: 1, glow: 1, group: 1, soft: true });
  const long = U[1] - 0.2 - lifted[1];
  for (let k = 0; k < 12; k++) {
    const far = (k + 0.5) / 12;
    const r = 0.27 + 0.36 * far;
    const n = Math.round(r * 118);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + k;
      const at: Vec3 = [U[0] + Math.cos(a) * r, U[1] - 0.2 - far * long, U[2] + Math.sin(a) * r + 0.12 * far];
      for (const face of [-1, 1]) scene.disc({ at, faces: [Math.cos(a) * face, 0.6, Math.sin(a) * face], r: 0.017, mat: ray, moves: DISC.part + beam, light: [1, 1, 0, 1] });
    }
  }
  scene.lamp([lifted[0], lifted[1] + 0.55, lifted[2]], { reach: 1.05, power: 0.5, group: 1 });

  const grain = scene.burst({ at: [1.45, ground(1.45, 1.5) + 0.42, 1.5], count: 60, mat: [hay, kit.mat("brass")], r: 0.02, speed: 0.7, gravity: 2.4, seconds: 1.5, spread: 0.9, wide: 0.12, up: 0.2 });
  // What was pressed into the corn lights up and rises.
  const sign = kit.mat("crop light", { surface: "water", gain: 1.1, glow: 1, soft: true });
  const mark = (x: number, z: number, start: number) => ({ at: [RING[0] + x, ground(RING[0] + x, RING[1] + z) + 0.46, RING[1] + z] as Vec3, faces: [0, 0.7, 0.7] as Vec3, r: 0.045, mat: sign, start, light: [1, 1, 0, 0] as [number, number, number, number] });
  const loop = (r: number, n: number) => Array.from({ length: n }, (_, i) => mark(Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r, i / n));
  const omen = burstOf(scene, { speed: 0.02, gravity: -0.22, seconds: 4 }, [...loop(0.62, 120), ...loop(0.2, 40), ...Array.from({ length: 34 }, (_, i) => mark(0, -0.62 + (i / 33) * 1.24, i / 34))]);
  const whirl = scene.burst({ who: visit, whole: true, at: [lifted[0], lifted[1] + 0.06, lifted[2]], count: 90, mat: [hay, stalk], r: 0.026, speed: 1.6, gravity: -0.5, seconds: 2, spread: 0.55, wide: 0.35 });
  const flash = scene.burst({ who: visit, whole: true, at: U, count: 90, mat: [alien, kit.mat("glow")], r: 0.035, speed: 1.5, gravity: 0, seconds: 1.1, ball: true, wide: 0.3, light: [1, 1, 0, 1] });
  const exhaust = scene.burst({ at: [here(-1.75, 1.3)[0] + 0.25, here(-1.75, 1.3)[1] + 0.65, 1.3], count: 40, mat: kit.mat("smoke"), r: 0.055, speed: 0.9, gravity: -0.4, seconds: 1.8, spread: 0.35, wide: 0.02 });
  scene.spot("Feed the hens", [1.45, ground(1.45, 1.5) + 0.12, 1.5], 0.4, act.burst(grain), ...[0, 1, 2, 3].flatMap((i) => [act.hop(flock[0], 0.4, 0.1, { after: 0.35 + i * 0.5 }), act.hop(flock[1], 0.4, 0.1, { after: 0.6 + i * 0.5 })]));
  scene.spot("Make the farmer run in circles", [F[0], F[1] + 0.26, F[2]], 0.26, act.spin(farmer, 4, 4), ...Array.from({ length: 9 }, (_, i) => act.hop(farmer, 0.36, 0.08, { after: 0.2 + i * 0.4 })));
  scene.spot("Spin the windpump", [P[0], P[1] + 1.5, P[2] + 0.1], 0.36, act.spin(vanes, 5, 6));
  scene.spot("Light up the crop circle", [RING[0], ground(...RING) + 0.3, RING[1]], 0.62, act.burst(omen), act.burst(omen, 4));
  /** The saucer comes, takes something up and puts it back. */
  const takes = (part: number, at: Vec3, up: number, turn = 1.1) => [act.send(visit, at, 7.8), act.burst(whirl, 0.7), act.go(part, 7, { move: [0, up, -0.12], turn, after: 0.7 })];
  scene.spot("Beam up the cow in front", [lifted[0], lifted[1] + 0.3, lifted[2]], 0.42, ...takes(flying, lifted, 1.45));
  scene.spot("Borrow the other cow", [other[0], other[1] + 0.3, other[2]], 0.38, ...takes(second, other, 1.5));
  scene.spot("Take a bale of hay up", [HAY[0], HAY[1] + 0.1, HAY[2]], 0.3, ...takes(bale, [HAY[0], lifted[1], HAY[2]], 1.35, 6.3));
  scene.spot("Scare the visitors off", { who: visit, at: U }, 0.75, act.burst(flash), act.go({ who: visit }, 6, { move: [-3.4, 1.6, -5.4] }), act.lamps(1), act.lamps(1, 5.4));
  scene.spot("Open the barn", out(0, 0.4, 0.85), 0.36, act.flip(leaves[0], 1.6, { turn: -0.95 }), act.flip(leaves[1], 1.6, { turn: 0.95 }));
  scene.spot("Start the tractor", [here(-1.75, 1.3)[0], here(-1.75, 1.3)[1] + 0.35, 1.3], 0.4, act.swing(tractor, 2.4, { turn: 0.05, move: [0, 0.03, 0] }), act.burst(exhaust), act.burst(exhaust, 0.9));
  return scene;
}
