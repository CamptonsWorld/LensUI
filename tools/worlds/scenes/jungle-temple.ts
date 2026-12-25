import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function jungleTemple(): Scene {
  const scene = new Scene("jungle-temple", "Jungle temple", { rock: "#8C8F78", grass: "#5FA84A", wall: "#E8D9A8", roof: "#F0793A", wood: "#7A5638", water: "#46B8B0", light: "#FFD060", pine: "#2E7A4E", cloth: "#E03A3A", bloom: "#F77FB0", metal: "#8A9690", snow: "#F8FFE8" });
  scene.about = "Gold lies behind the pyramid's door, and an explorer on a rolling stone wobbles to your pointer.";
  scene.words = "ruins maya aztec rainforest adventure explorer treasure birds";
  scene.view = { yaw: 0.44, pitch: 0.32, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.key = [-0.52, 0.66, 0.58];
  scene.sky = skyLike("light-mint-edge", { handles: [{ x: 0.3, y: 0.6 }], params: { a: 1.4, b: 0.9 }, stops: ["#2C6A5C", "#4E9474", "#8CC088", "#E6EFB4", "#FFFDE8"] });
  const kit = new Kit(scene, 1013);
  const [stone, moss, leaf, wood, gold, dark] = [kit.mat("rock", { grain: 0.12 }), kit.mat("grass"), kit.mat("leaf"), kit.mat("wood"), kit.mat("treasure", { surface: "light", gain: 0.95, grain: 0.1 }), kit.mat("black")];

  // ── the ground: jungle floor, a stream across the front, worn paving up to the steps ──
  const [W, D] = [2.85, 2.48];
  const stream = (x: number, z: number) => Math.abs(z - 1.42 - 0.13 * Math.sin(x * 1.6 + 0.4) - 0.05 * x) - 0.3;
  const paved = (x: number, z: number) => Math.max(Math.abs(x) - 0.42 - 0.1 * noise(z * 4, 1, x), z - 1.05, -0.4 - z);
  /** Where the stone has rolled up and down in front, the ground is level and bare. */
  const RUT = 2.15;
  const hill = (x: number, z: number) => 0.06 * noise(x * 1.2, 1, z * 1.2) * step(1.95, 1.75, z) + 0.1 * step(-1.2, -2, z) - 0.24 * step(0.1, -0.1, stream(x, z));
  kit.slab({
    w: W,
    d: D,
    deep: 0.72,
    hill,
    paint: (x, z) => {
      if (stream(x, z) < 0.05) return { mat: kit.mat("soil"), tone: 1 };
      if (Math.abs(z - RUT) < 0.11 + 0.05 * noise(x * 4, 1, z * 4)) return { mat: kit.mat("soil"), tone: 1.3 + 0.2 * noise(x * 9, 1, z * 9) };
      if (paved(x, z) < 0) { const [u, v] = [Math.floor((x + 9) / 0.21), Math.floor((z + 9) / 0.21)]; return fract((x + 9) / 0.21) < 0.13 || fract((z + 9) / 0.21) < 0.13 || shadeOf(u, v) > 0.8 ? { mat: moss, tone: 0.8 } : { mat: stone, tone: 0.85 + 0.25 * shadeOf(v, u) }; }
      return { mat: moss, tone: 0.72 + 0.34 * noise(x * 2.2, 0, z * 2.2) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, hill(x, z), z];
  scene.add(shape((x, y, z) => Math.max(stream(x, z) + 0.02, Math.abs(y + 0.11) - 0.03, Math.abs(x) - W + 0.01), [0, -0.11, 1.42], 2.95), (x, _y, z) => ({ mat: kit.mat("water"), tone: 0.86 + 0.16 * noise(x * 3, 1, z * 6) + (stream(x, z) > -0.05 ? 0.35 : 0) }), { moves: DISC.glint, shadow: false });

  // ── the pyramid: five steps, a stair up the front, a house on top ──
  const P: Vec3 = [0, 0, -0.78];
  const STEPS = 5;
  const RISE = 0.31;
  const blocks = (x: number, y: number, z: number, nx: number, ny: number) => {
    const old = noise(x * 2.6 + 4, y * 2.6, z * 2.6);
    if ((ny > 0.55 && old > -0.12) || old > 0.42) return { mat: moss, tone: 0.86 + 0.25 * noise(x * 7, y * 7, z * 7) };
    return kit.masonry("stone", stone)(Math.abs(nx) > 0.6 ? z : x, y, x, y, z);
  };
  for (let i = 0; i < STEPS; i++) {
    const half = 1.42 - i * 0.2;
    scene.add(uneven(box(P[0], RISE * (i + 0.5), P[2], half, RISE / 2 + 0.01, half * 0.86, 0.02), 0.014, 6, i), blocks);
  }
  const top = RISE * STEPS;
  // The stair, with a kerb on each side that ends in a snake's head.
  const run = 1.02;
  const foot = P[2] + 1.42 * 0.86 + 0.24;
  const climb = (z: number) => clamp((foot - z) / run, 0, 1) * top;
  scene.put(kit.steps(14, 0.31, top / 14, run / 14, "rock"), [0, 0, foot]);
  for (const s of [-1, 1]) {
    scene.add(shape((x, y, z) => Math.max(Math.abs(x - s * 0.375) - 0.065, y - climb(z) - 0.15, -0.02 - y, z - foot - 0.02, foot - run - 0.02 - z) * 0.7, [s * 0.375, top / 2, foot - run / 2], 1.05), (x, y, z) => ({ mat: stone, tone: 1.05 + 0.12 * noise(x * 9, y * 9, z * 9) }));
    const head: Vec3 = [s * 0.375, 0.15, foot + 0.12];
    scene.add(uneven(melted(0.05, ellipsoid(head[0], head[1] + 0.05, head[2], 0.1, 0.085, 0.16), ellipsoid(head[0], head[1] - 0.07, head[2] + 0.02, 0.085, 0.045, 0.15), box(head[0], head[1], head[2] - 0.1, 0.075, 0.13, 0.07, 0.02)), 0.012, 12, s), (x, y, z) => ({ mat: stone, tone: 1.1 + 0.1 * noise(x * 9, y * 9, z * 9) }));
    scene.add(sphere(head[0] + s * 0.07, head[1] + 0.09, head[2] + 0.06, 0.026), kit.mat("lit2"), { shadow: false });
  }
  // The house on top: thick walls, a deep doorway, a roof comb with a face.
  const house: Vec3 = [0, top, P[2] - 0.08];
  const doorway = box(house[0], house[1] + 0.21, house[2] + 0.34, 0.15, 0.22, 0.26);
  scene.add(without(box(house[0], house[1] + 0.27, house[2], 0.52, 0.27, 0.34, 0.015), doorway), blocks);
  scene.add(box(house[0], house[1] + 0.575, house[2], 0.6, 0.05, 0.42, 0.015), blocks);
  scene.add(uneven(box(house[0], house[1] + 0.86, house[2] - 0.06, 0.42, 0.26, 0.09, 0.02), 0.012, 9, 4), (x, y, z, nx, ny, nz) => {
    const [u, v] = [x - house[0], y - house[1] - 0.86];
    if (nz > 0.4) {
      if (Math.abs(Math.abs(u) - 0.15) < 0.07 && Math.abs(v - 0.06) < 0.05) return Math.abs(Math.abs(u) - 0.15) < 0.04 && Math.abs(v - 0.06) < 0.034 ? kit.mat("lit2") : { mat: dark, tone: 1.3 };
      if (Math.abs(u) < 0.17 && Math.abs(v + 0.13) < 0.05) return fract((u + 1) / 0.07) < 0.3 ? { mat: stone, tone: 1.25 } : { mat: dark, tone: 1.3 };
      if (Math.abs(u) < 0.035 && Math.abs(v) < 0.09) return { mat: stone, tone: 1.35 };
    }
    return blocks(x, y, z, nx, ny);
  });
  // Gold inside, and a stone door that hides it.
  scene.add(uneven(ellipsoid(house[0], house[1] + 0.02, house[2] + 0.12, 0.17, 0.2, 0.16), 0.05, 16, 5), (x, y, z) => ({ mat: gold, tone: 0.8 + 0.5 * noise(x * 24, y * 24, z * 24) }));
  scene.add(melted(0.03, sphere(house[0], house[1] + 0.29, house[2] + 0.12, 0.055), cone(house[0], house[1] + 0.22, house[2] + 0.12, 0.05, 0.02, 0.05)), { mat: gold, tone: 1.35 });
  scene.lamp([house[0], house[1] + 0.25, house[2] + 0.42], { reach: 0.95, power: 1.3, group: 1, halo: 0.45 });
  const door = scene.part({ pivot: [house[0], house[1] + 0.21, house[2] + 0.3], near: { reach: 0.34, move: [0, -0.1, 0], stays: 0.8 } });
  scene.add(box(house[0], house[1] + 0.21, house[2] + 0.3, 0.145, 0.215, 0.026, 0.008), (x, y, z) => { const r = flat(x - house[0], y - house[1] - 0.24); return r < 0.03 || Math.abs(r - 0.085) < 0.018 || (r > 0.1 && fract(y / 0.09) < 0.2) ? { mat: stone, tone: 0.55 } : { mat: stone, tone: 1.25 + 0.1 * noise(x * 9, y * 9, z * 9) }; }, { part: door, shadow: false });
  // Vines hang over every step.
  for (let i = 0; i < 46; i++) {
    const level = 1 + Math.floor(kit.rnd() * STEPS);
    const half = 1.42 - (level - 1) * 0.2;
    const front = kit.rnd() < 0.6;
    const along = kit.between(-1, 1) * half * (front ? 1 : 0.86);
    if (front && Math.abs(along) < 0.5) continue;
    const at: Vec3 = front ? [along, RISE * level + 0.02, P[2] + half * 0.86 + 0.025] : [half + 0.025, RISE * level + 0.02, P[2] + along];
    const n = 5 + Math.floor(kit.rnd() * 9);
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) scene.disc({ at: [at[0] + (front ? s * 0.022 : 0), at[1] - k * 0.042, at[2] + (front ? 0 : s * 0.022)], faces: front ? [s * 0.3, 0.4, 1] : [1, 0.4, s * 0.3], r: 0.032, mat: leaf, tone: 0.75 + 0.35 * shadeOf(i, k), moves: DISC.sway, start: 0.05 + (k / n) * 0.35 });
  }

  // ── torches at the foot of the stair ──
  for (const s of [-1, 1]) {
    const at = on(s * 0.78, 0.72);
    scene.add(together(pole([at[0], at[1] - 0.05, at[2]], [at[0], at[1] + 0.52, at[2]], 0.03), cone(at[0], at[1] + 0.56, at[2], 0.04, 0.085, 0.045)), { mat: wood, tone: 0.8 });
    scene.put(kit.flames(0.24, 0.075, { count: 44, sparks: 8 }), [at[0], at[1] + 0.6, at[2]]);
    scene.lamp([at[0], at[1] + 0.72, at[2]], { reach: 1, power: 1.2, halo: 0.45, group: 1 });
  }

  // ── the jungle: palms, broad leaves, a great tree with a vine and a monkey on it ──
  for (const [x, z, h, lean] of [[-2.35, -1.25, 1.75, 0.4], [2.35, -1.55, 1.95, -0.45], [-2.45, 0.35, 1.15, -0.25], [1.75, -1.8, 1.4, 0.3]]) scene.put(kit.palm(h, { lean, nuts: false }), on(x, z), { yaw: x });
  const broad = (r: number, n: number): Thing => {
    const t = new Thing();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832 + kit.rnd() * 0.5;
      const long = r * kit.between(0.75, 1.1);
      for (let k = 1; k <= 11; k++) {
        const u = k / 11;
        const wide = 0.3 * r * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * u));
        for (const side of [-0.8, 0, 0.8]) t.disc({ at: [Math.cos(a) * u * long - Math.sin(a) * side * wide, long * (0.95 * u - 0.72 * u * u) - Math.abs(side) * 0.012, Math.sin(a) * u * long + Math.cos(a) * side * wide], faces: [Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4], r: Math.max(0.028, wide * 0.55), mat: side ? leaf : kit.mat("pine"), tone: side ? 0.78 + 0.35 * u : 1.1, moves: DISC.sway, start: 0.08 + 0.3 * u });
      }
    }
    return t;
  };
  for (const [x, z, r, n] of [[-1.55, 0.85, 0.4, 7], [-2.45, 1.0, 0.36, 6], [1.6, 0.35, 0.36, 6], [2.5, 0.95, 0.38, 7], [-1.95, -0.35, 0.42, 7], [1.95, -0.6, 0.4, 7], [0.95, 0.78, 0.24, 5], [-2.6, -0.55, 0.36, 6]]) scene.put(broad(r, n), on(x, z));
  for (const [x, z, r] of [[-1.15, 0.6, 0.13], [2.15, 0.35, 0.17], [-2.05, 0.75, 0.12]]) scene.put(kit.bush(r, "leaf", { dots: "bloom", dotCount: 9 }), on(x, z));
  kit.tufts(420, [W - 0.08, D - 0.06], hill, (x, z) => stream(x, z) > 0.09 && Math.abs(z - RUT) > 0.2 && paved(x, z) > 0.03 && !(Math.abs(x) < 1.5 && z < 0.5), { flowers: ["bloom", "roof", "white"], often: 0.12, tall: 1.1 });
  const T: Vec3 = on(2.35, 0.05);
  scene.add(melted(0.09, pole(T, [T[0] - 0.12, 1.6, T[2] - 0.05], 0.13, 0.085), capsule([T[0] - 0.12, 1.55, T[2] - 0.05], [T[0] - 0.95, 1.98, T[2] + 0.35], 0.055), capsule([T[0] - 0.1, 1.5, T[2]], [T[0] + 0.35, 1.95, T[2] - 0.2], 0.05), cone(T[0], T[1] + 0.05, T[2], 0.27, 0.08, 0.1)), (x, y, z) => ({ mat: wood, tone: 0.85 + 0.25 * noise(x * 13, y * 3, z * 13) }));
  for (const [x, y, z, r] of [[-0.05, 2.05, -0.1, 0.46], [-0.72, 2.18, 0.28, 0.36], [0.42, 2.15, -0.25, 0.34]]) {
    const crown = uneven(ellipsoid(T[0] + x, y, T[2] + z, r, r * 0.58, r), 0.09, 6, x * 9);
    scene.add(crown, (X, Y, Z, _nx, ny) => ({ mat: leaf, tone: 0.72 + 0.25 * ny + 0.16 * noise(X * 4, Y * 4, Z * 4) }), { sway: () => 0.12 });
  }
  const knot: Vec3 = [T[0] - 0.9, 1.95, T[2] + 0.33];
  const vine = scene.part({ pivot: knot, axis: [0.35, 0, 1], swing: 0.2, beats: 4, near: { reach: 0.5, turn: 0.22, at: [knot[0], knot[1] - 0.8, knot[2]] } });
  for (let k = 0; k <= 30; k++) scene.disc({ at: [knot[0] + 0.015 * Math.sin(k), knot[1] - k * 0.031, knot[2]], faces: [k & 1 ? 1 : -1, 0.2, 0.8], r: 0.022, mat: kit.mat("pine"), part: vine });
  const fur = kit.mat("fur", { surface: "roof", gain: 0.72, grain: 0.1 });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0, 0, 0.075, 0.105, 0.07), sphere(0, 0.155, 0.02, 0.075), capsule([0.05, 0.06, 0], [0.015, 0.29, -0.01], 0.022), capsule([-0.05, 0.06, 0], [-0.17, 0.0, 0.07], 0.022), capsule([0.04, -0.08, 0.02], [0.05, -0.12, 0.13], 0.025), capsule([-0.04, -0.08, 0.02], [-0.02, -0.02, 0.13], 0.025)), fur)
      .add(together(ellipsoid(0, 0.145, 0.075, 0.045, 0.045, 0.03), sphere(-0.075, 0.165, 0.01, 0.026), sphere(0.075, 0.165, 0.01, 0.026)), kit.mat("wall"))
      .add(together(sphere(-0.022, 0.17, 0.095, 0.011), sphere(0.022, 0.17, 0.095, 0.011)), dark, { shadow: false })
      .add(together(capsule([0, -0.08, -0.05], [-0.06, -0.26, -0.13], 0.017), capsule([-0.06, -0.26, -0.13], [-0.16, -0.27, -0.12], 0.017)), fur),
    [knot[0] - 0.01, knot[1] - 0.94, knot[2] + 0.02],
    { yaw: 0.35, size: 1.15, part: vine }
  );

  // ── parrots, butterflies, and a log with eyes ──
  const parrots = ([["cloth", "water", -1.12, 0.93, 0.02, 0.8], ["water", "brass", -1.14, 0.93, 0.44, 0.35]] as const).map(([body, wing, x, y, z, yaw]) => {
    const part = scene.part({ pivot: [x, y, z] });
    scene.put(kit.bird(body, wing, "dark"), [x, y, z], { yaw, size: 1.25, part, looks: 1 });
    return part;
  });
  kit.butterflies(7, [-1.6, 0.75, 1.0], 0.6, ["bloom", "brass", "water"]);
  const croc: Vec3 = [-0.95, -0.07, 1.36];
  const BIG = 1.45;
  const back = scene.part({ pivot: croc });
  const snout = scene.part({ pivot: [croc[0] + 0.14 * BIG, croc[1] + 0.02, croc[2]], axis: [0, 0, 1], near: { reach: 0.42, turn: 0.32, stays: 0.6 } });
  const scales = kit.mat("scales", { surface: "grass", gain: 1.12, grain: 0.2 });
  const teeth = (y: number): Shape => together(...[0.3, 0.37, 0.44, 0.5].flatMap((x) => [-1, 1].map((side) => sphere(x, y, side * 0.062 * (1 - (x - 0.3) * 1.2), 0.011))));
  scene.put(
    new Thing()
      .add(uneven(melted(0.05, ellipsoid(-0.18, 0, 0, 0.34, 0.075, 0.12), capsule([-0.45, 0, 0], [-0.95, -0.02, 0.06], 0.04), ellipsoid(0.3, -0.025, 0, 0.22, 0.03, 0.075)), 0.015, 18, 2), (x, y, z, _nx, ny) => (x > 0.2 && ny > 0.5 && y > -0.01 ? { mat: kit.mat("cloth"), tone: 1 } : { mat: scales, tone: ny > 0.4 && fract(x / 0.07) < 0.45 && Math.abs(z) < 0.06 ? 0.65 : 1 }))
      .add(teeth(0.008), kit.mat("white")),
    croc,
    { size: BIG, part: back }
  );
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0.3, 0.035, 0, 0.23, 0.033, 0.075), sphere(0.5, 0.055, 0, 0.038)), scales)
      .add(together(sphere(0.13, 0.085, 0.045, 0.034), sphere(0.13, 0.085, -0.045, 0.034)), (x, y) => (x > 0.14 && y < 0.1 ? gold : scales))
      .add(teeth(0.012), kit.mat("white")),
    croc,
    { size: BIG, part: snout }
  );
  scene.put(kit.boulder(0.13, 3, { moss: "grass" }), on(2.68, 1.84));
  scene.put(kit.boulder(0.12, 6, { moss: "grass" }), on(-2.68, 1.8));
  scene.add(uneven(capsule([1.0, -0.02, 1.78], [1.55, 0.04, 1.02], 0.085), 0.02, 9, 3), (x, y, z, _nx, ny) => (ny > 0.55 && noise(x * 6, 2, z * 6) > 0 ? { mat: moss, tone: 0.95 } : { mat: wood, tone: 0.95 + 0.2 * noise(x * 4, y * 15, z * 9) }));
  // The round stone that waits on the top step.
  const perched: Vec3 = [-0.82, RISE * 4 + 0.17, P[2] + 0.62];
  const rolls = scene.part({ pivot: perched, axis: [1, 0, 0], near: { reach: 0.3, turn: 0.22 } });
  scene.add(uneven(sphere(...perched, 0.18), 0.02, 8, 7), (x, y, z) => ({ mat: noise(x * 6, y * 6, z * 6) > 0.35 ? moss : stone, tone: 0.95 + 0.25 * noise(x * 9, y * 9, z * 9) }), { part: rolls });

  // ── an explorer who keeps his balance on another stone, and rolls up and down in front ──
  const r = 0.27;
  const BALL: Vec3 = [-1.5, r, RUT];
  const roller = scene.follower({ home: BALL, front: [1, 0, 0], from: [-2.35, r, RUT - 0.02], to: [2.35, r, RUT + 0.02], speed: 1.3, strolls: 15 });
  const wheels = scene.part({ pivot: BALL, axis: [0, 0, -1], with: { who: roller, rolls: 1 / r } });
  scene.add(uneven(sphere(...BALL, r), 0.016, 8, 5), (x, y, z) => ({ mat: noise(x * 7, y * 7, z * 7) > 0.3 ? moss : stone, tone: 1 + 0.3 * noise(x * 9, y * 9, z * 9) }), { part: wheels });
  const [khaki, skin, helmet] = [kit.mat("khaki", { surface: "wall", gain: 0.95, glow: 0.34 }), kit.mat("tan", { surface: "roof", gain: 1.2, glow: 0.42 }), kit.mat("helmet", { surface: "wall", gain: 1.12, glow: 0.5 })];
  const up = (x: number, y: number, z: number): Vec3 => [BALL[0] + z * 1.75, 2 * r - 0.01 + y * 1.75, BALL[2] - x * 1.75];
  const man = scene.part({ pivot: up(0, 0, 0), axis: [1, 0, 0], swing: 0.13, beats: 9, with: { who: roller } });
  scene.put(
    new Thing()
      .add(melted(0.03, cone(0, 0.215, 0, 0.076, 0.046, 0.085), sphere(0, 0.29, 0, 0.045), ...[-1, 1].map((s) => capsule([s * 0.06, 0.28, 0], [s * 0.16, 0.36, 0.02], 0.022))), khaki)
      .add(together(sphere(0, 0.37, 0.005, 0.058), sphere(-0.17, 0.37, 0.022, 0.022), sphere(0.17, 0.37, 0.022, 0.022)), skin)
      .add(melted(0.012, ellipsoid(0, 0.408, -0.004, 0.064, 0.046, 0.064), ellipsoid(0, 0.392, 0, 0.098, 0.012, 0.104)), helmet)
      .add(box(0, 0.25, -0.088, 0.058, 0.064, 0.036, 0.016), kit.mat("cloth"))
      .add(together(sphere(-0.022, 0.372, 0.058, 0.011), sphere(0.022, 0.372, 0.058, 0.011)), dark, { shadow: false }),
    up(0, 0, 0),
    { yaw: Math.PI / 2, size: 1.75, part: man }
  );
  const steps = [-1, 1].map((s) => {
    const part = scene.part({ pivot: up(s * 0.035, 0.16, 0), axis: [0, 0, -1], swing: s * 0.75, with: { who: roller, pace: 13 } });
    scene.put(new Thing().add(capsule([0, 0, 0], [0, -0.13, 0], 0.027), { mat: wood, tone: 0.9 }).add(ellipsoid(0, -0.135, 0.018, 0.027, 0.022, 0.046), dark), up(s * 0.035, 0.16, 0), { yaw: Math.PI / 2, size: 1.75, part });
    return part;
  });

  const glitter = scene.burst({ at: [house[0], house[1] + 0.2, house[2] + 0.45], count: 130, mat: [kit.mat("glow"), kit.mat("coin", { surface: "light", gain: 1.1, glow: 0.85, soft: true })], r: 0.03, speed: 1.15, gravity: 0.9, seconds: 2, spread: 0.8, way: [0, 0.8, 1], wide: 0.1, light: [1, 1, 0, 0] });
  const splash = scene.burst({ at: [croc[0] - 0.05, croc[1] + 0.05, croc[2]], count: 80, mat: [kit.mat("splash"), kit.mat("white")], r: 0.032, speed: 1.4, gravity: 3.6, seconds: 1, spread: 0.9, wide: 0.24 });
  const dust = scene.burst({ at: [perched[0], 0.1, P[2] + 1.5], count: 90, mat: [kit.mat("smoke"), kit.mat("sand", { soft: true })], r: 0.05, speed: 0.7, gravity: 0.3, seconds: 1.4, spread: 1.6, wide: 0.12 });
  const petals = scene.burst({ at: [knot[0], 1.95, knot[2]], count: 60, mat: [leaf, kit.mat("bloom")], r: 0.03, speed: 0.45, gravity: 1, seconds: 2, spread: 1.6, up: 0.3, wide: 0.3 });
  scene.spot("Open the temple door", [house[0], house[1] + 0.25, house[2] + 0.3], 0.34, act.go(door, 9, { move: [0, -0.43, 0] }), act.burst(glitter, 1.6), act.burst(glitter, 2.4), act.burst(glitter, 3.2));
  scene.spot("Swing the monkey", [knot[0], knot[1] - 0.8, knot[2]], 0.38, act.swing(vine, 5, { turn: 0.85 }), act.burst(petals, 0.2));
  scene.spot("Send the parrots off", [-1.0, 1.15, -0.05], 0.36, act.go(parrots[0], 9, { move: [-1.3, 1.15, 0.6] }), act.go(parrots[1], 9, { move: [2.2, 1.3, 0.8], after: 0.3 }), act.bow(parrots[0], 9, [0.3, 0.4, 0.5]), act.bow(parrots[1], 9, [0, 0.5, 0.6], 0.3));
  scene.spot("Wake the crocodile", [croc[0] + 0.1, croc[1] + 0.08, croc[2]], 0.36, ...[back, snout].map((p) => act.go(p, 4, { move: [0.42, 0.05, 0.03] })), ...[0.1, 0.85, 1.6].map((after) => act.hop(snout, 0.7, 0, { turn: 0.75, after })), act.burst(splash), act.burst(splash, 0.9));
  scene.spot("Roll the stone down", perched, 0.26, act.go(rolls, 7, { turn: 12.566, move: [0, -RISE * 4 + 0.02, 1.02] }), act.burst(dust, 1.9), act.burst(dust, 2.5));
  scene.spot("Make the explorer jump", { who: roller, at: up(0, 0.25, 0) }, 0.36, ...[man, ...steps].map((p) => act.hop(p, 0.85, 0.5)), act.spin(wheels, 1.5, 2));
  scene.spot("Light or put out the torches", [0.78, 0.7, 0.72], 0.28, act.lamps(1));
  return scene;
}
