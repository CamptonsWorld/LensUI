import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

const [WIDE, DEEP] = [2.62, 1.86];
const HOUSE = -1.18;
/** The pool: how far it reaches to the sides, to the back and to the front. */
const [ACROSS, BACK, FRONT] = [0.36, -0.34, 1.2];

/** Below 0 inside an arch that ends in a point, `w` to each side and `h` high up to where it starts to bend. */
const arch = (u: number, v: number, w: number, h: number) => (v < 0 ? 1 : v < h ? Math.abs(u) - w : flat(Math.abs(u) + w * 0.7, v - h) - w * 1.7);

export function peacockPalace(): Scene {
  const scene = new Scene("peacock-palace", "Peacock palace", { rock: "#FFB2B4", grass: "#4FBF6A", wall: "#FFA79B", roof: "#FF8A33", wood: "#9C5B3E", water: "#25C4CF", light: "#FFD45A", pine: "#2C55D8", cloth: "#E32D63", bloom: "#FF74BE", metal: "#A39DBC", snow: "#FFF6EA" });
  scene.about = "A pink palace with turquoise domes, where an elephant waits by the pool and a peacock shows off.";
  scene.words = "india indian rajasthan palace taj peacock elephant tiger monkey holi colours powder diwali oil lamps lotus sitar dancer kites garden fountain";
  scene.view = { yaw: 0.3, pitch: 0.33, distance: 17, target: [0, 0.45, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFDC96";
  scene.air.fall = [0.17, 0.4, 16];
  scene.sky = skyLike("pattern-mandala", { stops: ["#061638", "#0B3A66", "#14708A", "#2FA79A", "#F2C76A"], loop: 60 });
  const kit = new Kit(scene, 1857);
  const [rose, marble, dome, gold, leaf, red, pink, orange, brown, black, wood, grey, dark, lit] = [kit.mat("rose", { surface: "wall", gain: 0.98, glow: 0.5 }), kit.mat("white", { glow: 0.5 }), kit.mat("dome", { surface: "water", gain: 0.9, glow: 0.46 }), kit.mat("gold", { surface: "light", gain: 0.88, glow: 0.52 }), kit.mat("leaf", { glow: 0.34 }), kit.mat("cloth", { glow: 0.46 }), kit.mat("bloom", { glow: 0.5 }), kit.mat("roof", { glow: 0.5 }), kit.mat("skin", { surface: "wood", gain: 1.3, glow: 0.66 }), kit.mat("black"), kit.mat("wood", { glow: 0.36 }), kit.mat("metal", { gain: 1.08, glow: 0.42 }), kit.mat("royal", { surface: "pine", gain: 1.06, glow: 0.56 }), kit.mat("lit")];
  const water = kit.mat("water", { glow: 0.55 });
  const spray = kit.mat("spray", { surface: "snow", gain: 1.05, glow: 0.8, soft: true });

  // ── four gardens round a pool ──
  const inPool = (x: number, z: number) => Math.max(Math.abs(x) - ACROSS, BACK - z, z - FRONT);
  const bed = (x: number, z: number) => Math.max(0.62 - Math.abs(x), Math.abs(x) - 2.42, -0.22 - z, z - 1.68, 0.12 - Math.abs(z - 0.62));
  const RUG: Vec3 = [0, 0, 1.56];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - WIDE, Math.abs(z) - DEEP, y, -0.62 - y + 0.05 * noise(x * 2, 1, z * 2), -Math.max(inPool(x, z), -0.17 - y)) * 0.9, [0, -0.3, 0], 3.3), (x, y, z, _nx, ny) => {
    if (inPool(x, z) < 0.02 && y < -0.01) return { mat: ny > 0.5 ? dome : marble, tone: 0.85 };
    if (ny < 0.5) {
      if (y > -0.09) return { mat: marble, tone: 1 };
      const [u, v] = [Math.abs(fract(((Math.abs(x) > WIDE - 0.03 ? z : x) + 9) / 0.36) - 0.5) * 0.36, y + 0.6];
      return y > -0.54 && arch(u, v, 0.115, 0.2) < 0 ? { mat: rose, tone: 0.62 } : { mat: rose, tone: 0.9 };
    }
    if (inPool(x, z) < 0.09 || Math.abs(x) > WIDE - 0.08 || Math.abs(z) > DEEP - 0.08) return { mat: marble, tone: 1.04 };
    const b = bed(x, z);
    if (b < -0.075) return { mat: leaf, tone: (fract((x + z + 19) / 0.22) < 0.5 ? 0.78 : 0.9) + 0.08 * noise(x * 7, 1, z * 7) };
    if (b < 0) return { mat: marble, tone: 0.92 };
    const r = flat(x - RUG[0], z - RUG[2]);
    if (r < 0.2) return Math.cos(Math.atan2(z - RUG[2], x - RUG[0]) * 8) * 0.045 + 0.1 > r ? { mat: gold, tone: 1 } : { mat: r > 0.155 ? orange : pink, tone: 1 };
    return { mat: rose, tone: fract((x + 9) / 0.21) < 0.08 || fract((z + 9) / 0.21) < 0.08 ? 0.76 : 0.98 + 0.05 * noise(x * 4, 1, z * 4) };
  });
  scene.add(shape((x, y, z) => Math.max(inPool(x, z), Math.abs(y + 0.07) - 0.022), [0, -0.07, (BACK + FRONT) / 2], 0.95), (x, _y, z) => ({ mat: water, tone: 0.95 + 0.14 * noise(x * 4, 1, z * 6) + (inPool(x, z) > -0.05 ? 0.2 : 0) }), { moves: DISC.glint, shadow: false });
  // Hedges round the beds, and flowers in rows inside them.
  for (const sx of [-1, 1]) for (const [z0, z1] of [[-0.22, 0.5], [0.74, 1.68]]) for (let i = 0; i < 46; i += 1) {
    const [x, z] = [sx * kit.between(0.78, 2.3), kit.between(z0 + 0.12, z1 - 0.12)];
    if (flat(x + 1.12, z - 0.1) < 0.4 || flat(x + 1.92, z - 1.25) < 0.42 || flat(x + 1.0, z - 1.2) < 0.36 || flat(x - 1.45, z - 1.12) < 0.5) continue;
    for (let k = 0; k < 2; k += 1) scene.disc({ at: [x, 0.035 + k * 0.045, z], faces: [0.2, 0.8, 0.5], r: 0.028, mat: leaf, moves: DISC.sway, start: 0.2 });
    scene.disc({ at: [x, 0.125, z], faces: [0.1, 0.8, 0.6], r: 0.04, mat: [pink, orange, gold, marble][(i * 7 + (sx > 0 ? 1 : 0)) % 4], moves: DISC.sway, start: 0.3 });
  }

  // ── the palace ──
  const onion = (r: number, mat = dome): Thing => new Thing()
    .add(lathe([0, 0, 0], [[0, r * 0.78], [r * 0.34, r], [r * 0.8, r * 0.93], [r * 1.18, r * 0.55], [r * 1.42, r * 0.2], [r * 1.72, r * 0.05]]), (x, y, z) => ({ mat, tone: (fract((Math.atan2(z, x) / Math.PI) * 6) < 0.18 ? 0.8 : 1) + 0.18 * (y / r) }))
    .add(cylinder(0, 0.01, 0, r * 0.92, 0.03, 0.01), { mat: gold, tone: 1 })
    .add(together(sphere(0, r * 1.74, 0, r * 0.13 + 0.012), pole([0, r * 1.7, 0], [0, r * 2.2, 0], 0.016, 0.006)), { mat: gold, tone: 1.1 });
  /** A small dome on four posts. */
  const kiosk = (r: number): Thing => new Thing()
    .add(together(...[0, 1, 2, 3].map((k) => pole([Math.cos(k * 1.571 + 0.785) * r, 0, Math.sin(k * 1.571 + 0.785) * r], [Math.cos(k * 1.571 + 0.785) * r, r * 1.7, Math.sin(k * 1.571 + 0.785) * r], 0.022))), marble)
    .add(cylinder(0, r * 1.75, 0, r * 1.35, 0.022, 0.01), { mat: marble, tone: 1.05 })
    .with(onion(r * 0.98), [0, r * 1.82, 0]);
  const wall = (u: number, v: number, top: number): Paint => {
    if (v > top - 0.045) return { mat: gold, tone: 0.95 };
    if (v > top - 0.12) return { mat: fract((u + 9) / 0.115) < 0.5 ? marble : dome, tone: 0.95 };
    return v < 0.05 ? { mat: marble, tone: 0.9 } : { mat: rose, tone: 0.98 + 0.04 * noise(u * 6, v * 6, 1) };
  };
  scene.add(together(box(0, 0.035, HOUSE + 0.12, 1.12, 0.035, 0.6, 0.008), box(0, 0.1, HOUSE + 0.06, 1.04, 0.035, 0.52, 0.008), box(0, 0.05, HOUSE + 0.72, 0.42, 0.05, 0.14, 0.01), box(0, 0.025, HOUSE + 0.82, 0.48, 0.025, 0.16, 0.01)), (x, _y, z, _nx, ny) => ({ mat: marble, tone: ny > 0.5 ? (fract((x + 9) / 0.18) < 0.08 || fract((z + 9) / 0.18) < 0.08 ? 0.86 : 1) : 0.76 }));
  const BASE = 0.135;
  const hall = box(0, BASE + 0.46, HOUSE, 0.9, 0.46, 0.38, 0.006);
  const gates: [number, number, number][] = [[0, 0.17, 0.36], [-0.42, 0.115, 0.3], [0.42, 0.115, 0.3], [-0.72, 0.1, 0.28], [0.72, 0.1, 0.28]];
  scene.add(shape((x, y, z) => Math.max(hall.dist(x, y, z), -Math.max(Math.min(...gates.map(([cx, w, h]) => arch(x - cx, y - BASE, w, h))), HOUSE + 0.24 - z)), hall.centre, hall.reach), (x, y, z, nx, ny, nz) => {
    const v = y - BASE;
    if (ny > 0.6 && v > 0.8) return { mat: rose, tone: 0.95 };
    if (nz > 0.5 && z < HOUSE + 0.34) return { mat: lit, tone: Math.abs(fract((x + 9) / 0.1) - 0.5) < 0.07 && Math.abs(x) > 0.2 ? 0.7 : 0.96 };
    if (nz < 0.5 && Math.abs(nx) < 0.6) return { mat: orange, tone: 0.9 };
    const near = Math.min(...gates.map(([cx, w, h]) => arch(x - cx, v, w, h)));
    if (nz > 0.5 && near < 0.045) return { mat: marble, tone: 1.05 };
    // A row of small windows above the arches.
    const u = Math.abs(nx) > 0.6 ? z - HOUSE : x;
    if (v > 0.58 && v < 0.77 && Math.abs(u) < 0.8 && arch(Math.abs(fract((u + 9) / 0.25) - 0.5) * 0.25, v - 0.6, 0.062, 0.06) < 0) return { mat: lit, tone: 0.95 };
    return wall(u, v, 0.92);
  });
  scene.add(shape((x, y, z) => {
    const edge = Math.max(Math.abs(x) - 0.92, Math.abs(z - HOUSE) - 0.4);
    const u = Math.abs(z - HOUSE) > 0.37 ? x : z;
    return Math.max(Math.abs(edge + 0.025) - 0.025, 0.9 + BASE - y, y - BASE - 0.985 - 0.045 * Math.sign(Math.cos((u / 0.13) * Math.PI * 2))) * 0.8;
  }, [0, BASE + 0.96, HOUSE], 1.05), { mat: marble, tone: 1.02 });
  scene.add(cylinder(0, BASE + 1.0, HOUSE, 0.36, 0.13, 0.01), (x, y, z) => {
    const u = Math.abs(fract((Math.atan2(z - HOUSE, x) / Math.PI) * 5) - 0.5) * 0.226;
    return arch(u, y - BASE - 0.95, 0.052, 0.07) < 0 ? { mat: lit, tone: 0.95 } : { mat: y > BASE + 1.09 ? gold : marble, tone: 1 };
  });
  scene.put(onion(0.37), [0, BASE + 1.12, HOUSE]);
  for (const s of [-1, 1]) for (const z of [0.26, -0.24]) scene.put(kiosk(0.115), [s * 0.74, BASE + 0.92, HOUSE + z]);
  for (const s of [-1, 1]) {
    const at: Vec3 = [s * 1.34, 0, HOUSE + 0.02];
    scene.add(cylinder(at[0], 0.68, at[2], 0.25, 0.68, 0.01), (x, y, z) => {
      const a = Math.atan2(z - at[2], x - at[0]);
      const u = Math.abs(fract((a / Math.PI) * 3 + 0.5) - 0.5) * 0.26;
      for (const from of [0.2, 0.78]) if (arch(u, y - from, 0.07, 0.15) < 0) return { mat: lit, tone: 0.95 };
      if (Math.abs(y - 0.6) < 0.035) return { mat: marble, tone: 1.05 };
      return wall(a * 0.25, y, 1.36);
    });
    scene.add(cylinder(at[0], 1.38, at[2], 0.31, 0.03, 0.01), { mat: marble, tone: 1.05 });
    scene.put(kiosk(0.2), [at[0], 1.41, at[2]]);
  }
  scene.lamp([0, 0.42, HOUSE + 0.62], { reach: 1.1, power: 1.2, group: 0, halo: 0.5 });
  for (const s of [-1, 1]) scene.lamp([s * 0.58, 0.4, HOUSE + 0.6], { reach: 0.75, power: 0.9, group: 0, halo: 0 });

  // ── the water: jets, lotus and floating lamps ──
  for (const z of [0.0, 0.45, 0.9]) {
    for (let i = 0; i < 26; i += 1) scene.disc({ at: [kit.between(-0.012, 0.012), -0.04 + (i / 26) * 0.38, z], faces: [0, 0.3, 1], r: 0.022, mat: spray, moves: DISC.glint, light: [1, 0.8, 0.2, 0] });
    for (let i = 0; i < 70; i += 1) {
      const a = i * 2.39996;
      scene.disc({ at: [0, 0.34, z], faces: [Math.cos(a), 0.05, Math.sin(a)], r: 0.017, mat: i % 3 ? spray : water, moves: DISC.fall, start: (i * 0.61803) % 1, light: [1, 0.8, 0.2, 0] });
    }
  }
  const jets = burstOf(scene, { speed: 2.5, gravity: 2.6, seconds: 2.8 }, Array.from({ length: 230 }, (_, i) => ({ at: [0, -0.02, (i % 3) * 0.45] as Vec3, faces: [0.17 * Math.sin(i * 2.4), 1, 0.17 * Math.cos(i * 2.4)] as Vec3, r: 0.03, mat: [spray, water, marble][Math.floor(i / 3) % 3], start: kit.rnd() })));
  for (const [x, z] of [[-0.22, 0.2], [0.21, -0.12], [0.24, 0.68], [-0.2, 0.72], [-0.24, -0.2]]) {
    scene.add(cylinder(x, -0.045, z, 0.075, 0.008), { mat: leaf, tone: 1.15 }, { shadow: false });
    scene.add(together(...Array.from({ length: 6 }, (_, k) => pole([x, -0.03, z], [x + Math.cos(k * 1.047) * 0.055, 0.035, z + Math.sin(k * 1.047) * 0.055], 0.012, 0.024))), { mat: pink, tone: 1.15 }, { shadow: false });
  }
  const flame = kit.mat("flame", { surface: "light", gain: 1.05, glow: 1, group: 1 });
  const lamps: Vec3[] = [[-0.12, -0.03, 1.06], [0.13, -0.03, 1.1], [0.1, -0.03, 0.24], [-0.1, -0.03, 0.48], [-0.52, 0.03, 0.62], [0.52, 0.03, 0.62], [-0.52, 0.03, -0.14], [0.52, 0.03, -0.14], [-0.3, 0.03, 1.4], [0.32, 0.03, 1.4]];
  lamps.forEach(([x, y, z], i) => {
    scene.add(ellipsoid(x, y, z, 0.048, 0.026, 0.048), { mat: orange, tone: 0.9 }, { shadow: false });
    for (let k = 0; k < 6; k += 1) scene.disc({ at: [x, y + 0.04 + k * 0.012, z], faces: [0, 0, 1], r: 0.026 * (1 - k * 0.11), mat: flame, moves: DISC.flame, start: kit.rnd(), light: [1, 1, 0, 1] });
    if (i % 2 === 0 && i < 8) scene.lamp([x, y + 0.1, z], { reach: 0.7, power: 0.9, group: 1, halo: 0.24 });
  });

  // ── the peacock ──
  const BIRD: Vec3 = [-1.12, 0.02, 0.1];
  const FACE = 0.26;
  const FAN: Vec3 = [0, 0.27, -0.1];
  const plume = kit.mat("plume", { surface: "grass", gain: 0.95, glow: 0.4, grain: 0.16 }); // Not a leaf, so no season changes it.
  const eyes = (r: number, a: number, x: number, y: number): Paint => {
    for (const [row, count, off] of [[0.27, 8, 0], [0.42, 11, 0.5], [0.565, 14, 0]]) {
      const step = 3.6 / count;
      const mid = (Math.round(a / step - off) + off) * step;
      const d = flat(x - Math.sin(mid) * row, y - FAN[1] - Math.cos(mid) * row);
      if (d < 0.03) return { mat: dark, tone: 0.9 };
      if (d < 0.05) return { mat: dome, tone: 1.25 };
      if (d < 0.068) return { mat: gold, tone: 1.1 };
    }
    return r < 0.15 ? { mat: gold, tone: 0.9 } : { mat: r < 0.2 ? dome : plume, tone: fract((a / Math.PI) * 13) < 0.5 ? 0.82 : 1.05 };
  };
  const SPLIT = 0.72;
  const sector = (from: number, to: number, back: number): Thing => new Thing().add(shape((x, y, z) => {
    const [dx, dy] = [x, y - FAN[1]];
    const [r, a] = [flat(dx, dy), Math.atan2(dx, dy)];
    const rim = 0.63 + 0.025 * Math.cos(a * 33);
    return Math.max(r - rim, Math.abs(z - FAN[2] + back + 0.1 * r) - 0.02, (from - a) * r, (a - to) * r) * 0.75;
  }, [0, FAN[1] + 0.2, FAN[2]], 0.72), (x, y) => eyes(flat(x, y - FAN[1]), Math.atan2(x, y - FAN[1]), x, y));
  const axis: Vec3 = [Math.sin(FACE), 0, Math.cos(FACE)];
  const hub: Vec3 = [BIRD[0] + Math.sin(FACE) * FAN[2] * 1.12, BIRD[1] + FAN[1] * 1.12, BIRD[2] + Math.cos(FACE) * FAN[2] * 1.12];
  scene.put(sector(-SPLIT / 2, SPLIT / 2, 0), BIRD, { yaw: FACE, size: 1.12 });
  const folds = ([[-1, 1, 0.02], [1, 1, 0.02], [-1, 2, 0.04], [1, 2, 0.04]] as const).map(([s, k, back]) => {
    const part = scene.part({ pivot: hub, axis });
    const [a, b] = [(k - 0.5) * SPLIT, (k + 0.5) * SPLIT];
    scene.put(s > 0 ? sector(a, b, back) : sector(-b, -a, back), BIRD, { yaw: FACE, size: 1.12, part });
    return { part, turn: s * k * SPLIT };
  });
  const neck = scene.part({ pivot: [BIRD[0], BIRD[1] + 0.26, BIRD[2]], axis: [Math.cos(FACE), 0, -Math.sin(FACE)], swing: 0.05, beats: 4, watch: { front: [Math.sin(FACE), 0, Math.cos(FACE)], most: 0.8 } });
  scene.put(new Thing()
    .add(ellipsoid(0, 0.235, 0.0, 0.095, 0.1, 0.135), { mat: dark, tone: 1.05 })
    .add(together(...[-1, 1].map((s) => pole([s * 0.04, 0.16, 0.0], [s * 0.05, 0, 0.03], 0.013))), { mat: orange, tone: 0.9 }), BIRD, { yaw: FACE, size: 1.12 });
  scene.put(new Thing()
    .add(melted(0.03, capsule([0, 0.27, 0.07], [0, 0.44, 0.1], 0.05), sphere(0, 0.5, 0.115, 0.05)), { mat: dark, tone: 1.2 })
    .add(cone(0, 0.492, 0.178, 0.02, 0.002, 0.03), gold)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.035, 0.515, 0.145, 0.014))), black, { shadow: false })
    .add(together(...[-0.5, 0, 0.5].flatMap((a) => [pole([0, 0.54, 0.1], [Math.sin(a) * 0.09, 0.63, 0.08], 0.008), sphere(Math.sin(a) * 0.09, 0.64, 0.08, 0.018)])), { mat: dome, tone: 1.2 }), BIRD, { yaw: FACE, size: 1.12, part: neck });
  const shimmer = burstOf(scene, { speed: 0.3, gravity: 0.25, seconds: 2 }, Array.from({ length: 80 }, (_, i) => {
    const [a, r] = [-1.8 + (3.6 * (i % 27)) / 27, 0.32 + 0.16 * (i % 3)];
    const [x, y] = [Math.sin(a) * r * 1.12, (FAN[1] + Math.cos(a) * r) * 1.12];
    return { at: [BIRD[0] + x * Math.cos(FACE), BIRD[1] + y, BIRD[2] - x * Math.sin(FACE) + 0.02] as Vec3, faces: [Math.sin(a), Math.cos(a), 0.6] as Vec3, r: 0.021, mat: [gold, marble, dome][i % 3], start: kit.rnd() };
  }));

  // ── the elephant ──
  const BEAST: Vec3 = [1.5, 0.01, 1.12];
  const TURN = -0.62;
  const step = (p: Vec3): Vec3 => [BEAST[0] + p[0] * Math.cos(TURN) + p[2] * Math.sin(TURN), BEAST[1] + p[1], BEAST[2] - p[0] * Math.sin(TURN) + p[2] * Math.cos(TURN)];
  const cover = (x: number, y: number, z: number): Paint => {
    if (Math.abs(z + 0.03) < 0.2 && y > 0.36) {
      const rim = 0.2 - Math.abs(z + 0.03) < 0.035 || y < 0.4;
      return rim ? { mat: gold, tone: 1.05 } : { mat: Math.abs(fract((z + 9.05) / 0.12) - 0.5) + Math.abs(fract((y + 9) / 0.12) - 0.5) < 0.26 ? orange : red, tone: 1 };
    }
    return { mat: grey, tone: 0.95 + 0.07 * noise(x * 6, y * 6, z * 6) };
  };
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0.44, -0.03, 0.225, 0.215, 0.32), ellipsoid(0, 0.55, 0.33, 0.145, 0.16, 0.14)), cover)
    .add(together(...[-1, 1].flatMap((s) => [0.17, -0.22].map((z) => capsule([s * 0.115, 0.36, z], [s * 0.12, 0.07, z], 0.072)))), (_x, y) => (y < 0.05 ? { mat: marble, tone: 0.95 } : y < 0.1 ? { mat: gold, tone: 1 } : { mat: grey, tone: 0.92 }))
    .add(together(...[-1, 1].map((s) => melted(0.02, ellipsoid(s * 0.21, 0.55, 0.27, 0.1, 0.15, 0.024), ellipsoid(s * 0.23, 0.47, 0.27, 0.07, 0.1, 0.022)))), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.3 && flat(Math.abs(x) - 0.21, y - 0.54) < 0.085 ? pink : grey, tone: 1.02 }))
    .add(shape((x, y, z) => Math.max(Math.abs(x) + 0.7 * Math.abs(y - 0.6) - 0.085, Math.abs(z - 0.452 + 1.3 * (y - 0.6) ** 2) - 0.022) * 0.7, [0, 0.6, 0.45], 0.14), (x, y) => ({ mat: Math.abs(x) + Math.abs(y - 0.6) < 0.035 ? dome : gold, tone: 1.05 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.1, 0.565, 0.43, 0.017))), black, { shadow: false })
    .add(together(...[-1, 1].map((s) => pole([s * 0.075, 0.45, 0.43], [s * 0.1, 0.38, 0.57], 0.024, 0.01))), { mat: marble, tone: 1.15 })
    .add(pole([0, 0.5, -0.34], [0.03, 0.26, -0.4], 0.018, 0.01), grey)
    // The seat on its back.
    .add(box(0, 0.68, -0.05, 0.16, 0.035, 0.16, 0.01), { mat: gold, tone: 1 })
    .add(together(...[-1, 1].flatMap((s) => [-0.19, 0.09].map((z) => pole([s * 0.14, 0.7, z], [s * 0.14, 1.0, z], 0.014)))), { mat: gold, tone: 1.05 })
    .add(shape((x, y, z) => Math.max(flat(flat(x, z + 0.05), (y - 1.0) * 1.2) - 0.22, 1.0 - y) * 0.8, [0, 1.08, -0.05], 0.26), (x, _y, z) => ({ mat: fract((Math.atan2(z + 0.05, x) / Math.PI) * 5) < 0.5 ? red : gold, tone: 1.05 }))
    .add(sphere(0, 1.2, -0.05, 0.03), gold)
    .with(new Thing().with(person(kit, { coat: orange, legs: marble, skin: brown, hat: "none", sits: true }), [0, 0, 0]).add(melted(0.02, ellipsoid(0, 0.275, -0.004, 0.07, 0.045, 0.07), sphere(0, 0.31, 0.02, 0.035)), { mat: red, tone: 1.1 }), [0, 0.7, -0.06], 0, 0.86), BEAST, { yaw: TURN });
  const trunk = scene.part({ pivot: step([0, 0.5, 0.47]), axis: [Math.cos(TURN), 0, -Math.sin(TURN)], near: { reach: 0.42, turn: -0.6, stays: 0.5 } });
  scene.put(new Thing().add(melted(0.03, capsule([0, 0.51, 0.44], [0, 0.34, 0.55], 0.062), capsule([0, 0.34, 0.55], [0, 0.17, 0.555], 0.048), capsule([0, 0.17, 0.555], [0, 0.1, 0.62], 0.036)), (_x, y) => ({ mat: grey, tone: fract((y + 9) / 0.05) < 0.3 ? 0.82 : 1 })), BEAST, { yaw: TURN, part: trunk });
  const petals = scene.burst({ at: step([0, 0.92, 0.72]), count: 120, mat: [pink, red, orange, marble], r: 0.03, speed: 1.35, gravity: 1.1, seconds: 2.8, spread: 0.55, wide: 0.05, way: [Math.sin(TURN) * 0.5, 1, Math.cos(TURN) * 0.5] });

  // ── a swing hung with flowers ──
  const SWING: Vec3 = [2.0, 0.92, -0.02];
  const LOOKS = -0.5;
  const frame = new Thing().add(together(...[-0.32, 0.32].flatMap((x) => [-0.2, 0.2].map((z) => pole([x, 0, z], [x, SWING[1] + 0.03, 0], 0.024))), pole([-0.38, SWING[1], 0], [0.38, SWING[1], 0], 0.026)), (_x, y) => ({ mat: gold, tone: fract((y + 9) / 0.12) < 0.4 ? 0.82 : 1.02 }));
  for (let i = 0; i < 44; i += 1) {
    const x = -0.36 + (0.72 * i) / 43;
    frame.disc({ at: [x, SWING[1] - 0.02 - 0.07 * Math.abs(Math.sin((x / 0.36) * Math.PI * 1.5)), 0.03], faces: [0, 0.2, 1], r: 0.032, mat: i % 2 ? orange : red, moves: DISC.sway, start: 0.2 });
  }
  scene.put(frame, [SWING[0], 0, SWING[2]], { yaw: LOOKS });
  const push = scene.part({ pivot: SWING, axis: [Math.cos(LOOKS), 0, -Math.sin(LOOKS)], swing: 0.1, beats: 6, near: { reach: 0.4, at: [SWING[0], 0.4, SWING[2]], turn: 0.22 } });
  scene.put(new Thing()
    .add(together(...[-0.13, 0.13].map((x) => pole([x, SWING[1], 0], [x, 0.24, 0], 0.012))), gold, { shadow: false })
    .add(box(0, 0.23, 0, 0.17, 0.018, 0.08, 0.008), { mat: red, tone: 1 }), [SWING[0], 0, SWING[2]], { yaw: LOOKS, part: push });
  scene.put(new Thing().with(person(kit, { coat: pink, legs: pink, skin: brown, hat: "none", sits: true }), [0, 0, 0]).add(melted(0.02, ellipsoid(0, 0.275, -0.016, 0.066, 0.05, 0.064), capsule([0, 0.25, -0.06], [0.01, 0.1, -0.09], 0.02)), { mat: black, tone: 1.2 }).add(ellipsoid(0, 0.12, 0.05, 0.09, 0.05, 0.09), { mat: pink, tone: 1.1 }), [SWING[0], 0.24, SWING[2]], { yaw: LOOKS, size: 0.95, part: push });

  // ── a sitar, and somebody who dances to it ──
  const PLAYER: Vec3 = [-1.0, 0.015, 1.22];
  scene.add(box(PLAYER[0], 0.012, PLAYER[2], 0.24, 0.012, 0.17, 0.006), (x, _y, z) => ({ mat: 0.24 - Math.abs(x - PLAYER[0]) < 0.04 || 0.17 - Math.abs(z - PLAYER[2]) < 0.04 ? gold : red, tone: 0.95 }));
  const player = scene.part({ pivot: PLAYER, axis: [0, 0, 1], swing: 0.04, beats: 6 });
  scene.put(new Thing()
    .add(ellipsoid(0, 0.05, 0.03, 0.13, 0.045, 0.1), { mat: marble, tone: 0.95 })
    .with(new Thing().add(melted(0.03, cone(0, 0.13, 0, 0.085, 0.045, 0.09), sphere(0, 0.21, 0, 0.046)), marble).add(sphere(0, 0.29, 0.006, 0.058), brown).add(melted(0.02, ellipsoid(0, 0.325, -0.004, 0.072, 0.045, 0.07), sphere(0.02, 0.36, 0.02, 0.03)), { mat: orange, tone: 1.05 }), [0, 0, 0])
    .add(melted(0.02, sphere(-0.1, 0.09, 0.12, 0.066), pole([-0.1, 0.09, 0.12], [0.33, 0.36, 0.07], 0.026, 0.018)), (x) => ({ mat: x < -0.04 ? orange : wood, tone: 1.15 }))
    .add(together(capsule([-0.06, 0.2, 0.01], [-0.1, 0.13, 0.13], 0.02), capsule([0.06, 0.2, 0.01], [0.15, 0.24, 0.1], 0.02)), marble), PLAYER, { yaw: 0.35, part: player, looks: 0.4 });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = burstOf(scene, { speed: 0.02, gravity: -0.26, seconds: 3.4 }, [0, 1].flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [PLAYER[0] - 0.12 + k * 0.24 + i * 0.044, PLAYER[1] + 0.6 + k * 0.1 - j * 0.044, PLAYER[2] + 0.2] as Vec3, faces: [k ? 0.7 : -0.7, 0.2, 0.3] as Vec3, r: 0.03, mat: k ? gold : marble, start: k }] : [])))));
  const DANCER: Vec3 = [0.0, 0.1, HOUSE + 0.76];
  const dancer = scene.part({ pivot: DANCER, near: { reach: 0.36, at: [DANCER[0], DANCER[1] + 0.24, DANCER[2]], turn: 1.571, stays: 0.5 } });
  scene.put(new Thing()
    .add(shape((x, y, z) => {
      const a = Math.atan2(z, x);
      return Math.max(flat(x, z) - 0.045 - 0.62 * clamp(0.2 - y, 0, 0.2) - 0.014 * Math.cos(a * 8), y - 0.2, 0.02 - y) * 0.75;
    }, [0, 0.1, 0], 0.22), (x, y, z) => (y < 0.055 ? { mat: gold, tone: 1.05 } : { mat: Math.cos(Math.atan2(z, x) * 8) > 0 ? red : pink, tone: 1.05 }))
    .add(melted(0.02, cone(0, 0.24, 0, 0.055, 0.045, 0.055), sphere(0, 0.29, 0, 0.044)), (_x, y) => ({ mat: y < 0.235 ? brown : dome, tone: 1 }))
    .add(together(sphere(0, 0.375, 0.006, 0.056), capsule([-0.055, 0.29, 0], [-0.14, 0.36, 0.02], 0.018), capsule([-0.14, 0.36, 0.02], [-0.08, 0.48, 0.02], 0.016), capsule([0.055, 0.29, 0], [0.15, 0.27, 0.03], 0.018), capsule([0.15, 0.27, 0.03], [0.21, 0.35, 0.04], 0.016)), brown)
    .add(melted(0.02, ellipsoid(0, 0.4, -0.014, 0.062, 0.045, 0.06), capsule([0, 0.38, -0.06], [0, 0.2, -0.085], 0.02)), { mat: black, tone: 1.2 })
    .add(sphere(0, 0.43, 0.03, 0.018), gold, { shadow: false }), DANCER, { yaw: 0.25, size: 1.05, part: dancer });

  // ── a tiger asleep in the flowers ──
  const TIGER: Vec3 = [-1.92, 0.02, 1.22];
  const RESTS = 0.75;
  const stripes = (x: number, y: number, z: number): Paint => (y < 0.045 && Math.abs(x) < 0.05 ? marble : { mat: Math.sin(z * 62 + 2.2 * Math.sin(y * 30)) > 0.45 ? black : orange, tone: 1.05 });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.095, -0.05, 0.1, 0.085, 0.21), ellipsoid(0.03, 0.08, -0.2, 0.1, 0.075, 0.09)), stripes)
    .add(together(capsule([-0.07, 0.035, 0.08], [-0.065, 0.03, 0.27], 0.033), capsule([0.07, 0.035, 0.08], [0.075, 0.03, 0.25], 0.033)), (_x, _y, z) => ({ mat: z > 0.24 ? marble : orange, tone: 1.05 })), TIGER, { yaw: RESTS, size: 1.2 });
  const doze = scene.part({ pivot: [TIGER[0] + 0.13 * Math.sin(RESTS), TIGER[1] + 0.12, TIGER[2] + 0.13 * Math.cos(RESTS)], axis: [Math.cos(RESTS), 0, -Math.sin(RESTS)], swing: 0.05, beats: 3, near: { reach: 0.34, turn: -0.16, stays: 1 } });
  scene.put(new Thing()
    .add(melted(0.02, sphere(0, 0.13, 0.2, 0.082), ellipsoid(0, 0.105, 0.265, 0.05, 0.036, 0.04)), (x, y, z) => (z > 0.24 && y < 0.13 ? { mat: marble, tone: 1.1 } : y > 0.17 && z < 0.26 && fract((x + 0.5) / 0.045 + 0.4) < 0.42 ? black : { mat: orange, tone: 1.1 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.062, 0.2, 0.18, 0.028))), { mat: orange, tone: 0.9 })
    .add(sphere(0, 0.124, 0.303, 0.015), pink, { shadow: false })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.024, 0.146, 0.276], [s * 0.054, 0.15, 0.264], 0.009))), black, { shadow: false }), TIGER, { yaw: RESTS, size: 1.2, part: doze });
  const tail = scene.part({ pivot: [TIGER[0] - 0.32 * Math.sin(RESTS), TIGER[1] + 0.08, TIGER[2] - 0.32 * Math.cos(RESTS)], swing: 0.12, beats: 5 });
  scene.put(new Thing().add(melted(0.01, capsule([0.03, 0.06, -0.27], [0.12, 0.03, -0.38], 0.022), capsule([0.12, 0.03, -0.38], [0.26, 0.03, -0.36], 0.02)), (x) => ({ mat: fract((x + 9) / 0.07) < 0.4 ? black : orange, tone: 1.05 })), TIGER, { yaw: RESTS, size: 1.2, part: tail });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const purr = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.8 }, HEART.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [TIGER[0] + 0.02 + i * 0.042, TIGER[1] + 0.58 - j * 0.042, TIGER[2] + 0.22] as Vec3, faces: [0.4, 0.2, 0.3] as Vec3, r: 0.029, mat: pink, start: 0 }] : []))));

  // ── a cart of fruit, and who has his eye on it ──
  const CART: Vec3 = [-2.2, 0, -0.32];
  scene.add(box(CART[0], 0.27, CART[2], 0.27, 0.03, 0.17, 0.01), { mat: wood, tone: 1.1 });
  scene.add(together(...[-1, 1].flatMap((s) => [-1, 1].map((q) => pole([CART[0] + s * 0.24, 0, CART[2] + q * 0.14], [CART[0] + s * 0.24, 0.72, CART[2] + q * 0.14], 0.016)))), { mat: gold, tone: 0.95 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.74 - 0.1 * (1 - Math.abs(z - CART[2]) / 0.22)) - 0.02, Math.abs(x - CART[0]) - 0.31, Math.abs(z - CART[2]) - 0.22) * 0.8, [CART[0], 0.78, CART[2]], 0.42), (x) => ({ mat: fract((x + 9) / 0.155) < 0.5 ? marble : orange, tone: 1.02 }));
  scene.add(together(...Array.from({ length: 16 }, (_, i) => sphere(CART[0] - 0.19 + (i % 5) * 0.075, 0.335 + 0.045 * Math.floor(i / 10), CART[2] - 0.09 + 0.09 * (Math.floor(i / 5) % 3), 0.046))), (x, _y, z) => ({ mat: noise(x * 9, 1, z * 9) > 0 ? orange : gold, tone: 1.1 }));
  scene.put(new Thing().with(person(kit, { coat: leaf, legs: marble, skin: brown, hat: "none", wave: true }), [0, 0, 0]).add(ellipsoid(0, 0.4, -0.006, 0.075, 0.05, 0.074), { mat: gold, tone: 1.1 }), [CART[0] - 0.1, 0.01, CART[2] - 0.3], { yaw: 0.4 });
  const PERCH: Vec3 = [-1.34, 1.42, HOUSE + 0.26];
  const thief = scene.part({ pivot: PERCH, axis: [0, 1, 0] });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.085, 0, 0.055, 0.075, 0.05), sphere(0, 0.19, 0.012, 0.055)), (_x, y, z) => ({ mat: z > 0.03 && y > 0.14 ? brown : wood, tone: 1.15 }))
    .add(together(...[-1, 1].flatMap((s) => [sphere(s * 0.055, 0.2, 0, 0.022), capsule([s * 0.045, 0.12, 0.01], [s * 0.08, 0.04, 0.06], 0.016), capsule([s * 0.035, 0.03, 0.02], [s * 0.05, 0.01, 0.09], 0.018)])), { mat: wood, tone: 1.1 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.02, 0.2, 0.062, 0.011))), black, { shadow: false })
    .add(melted(0.01, capsule([0, 0.03, -0.04], [0.02, -0.1, -0.05], 0.013), capsule([0.02, -0.1, -0.05], [0.08, -0.13, -0.04], 0.012)), { mat: wood, tone: 1 }), PERCH, { yaw: 0.1, size: 1.2, part: thief, looks: 0.9 });

  // ── two kites over the roofs ──
  const kites = ([[-0.72, 2.42, -0.7, red, gold], [1.62, 2.36, -0.6, marble, orange]] as const).map(([x, y, z, a, b], i) => {
    const part = scene.part({ pivot: [x, y - 0.32, z], axis: [0, 0, 1], swing: 0.13, beats: 4 + i, start: i * 0.4 });
    scene.add(shape((px, py, pz) => Math.max(Math.abs(px - x) + Math.abs(py - y) - 0.17, Math.abs(pz - z) - 0.014) * 0.62, [x, y, z], 0.2), (px, py) => ({ mat: (px > x) === (py > y) ? a : b, tone: 1.12 }), { part, shadow: false });
    for (let k = 0; k < 11; k += 1) scene.disc({ at: [x + 0.03 * Math.sin(k * 1.1), y - 0.19 - k * 0.034, z], faces: [0, 0, 1], r: k % 3 ? 0.013 : 0.03, mat: k % 3 ? marble : b, part });
    return part;
  });

  // ── a festival of colours ──
  const friends: [number, number, number, number, Vec3][] = [[-0.44, 1.62, pink, 0.5, [0.2, 1, 0.1]], [0.6, 1.64, gold, -0.5, [-0.2, 1, 0.1]], [0.07, 1.74, dome, 0.1, [0, 1, 0.2]]];
  const throwers = scene.part({ pivot: [0, 0, 1.65], axis: [1, 0, 0] });
  const clouds = friends.map(([x, z, mat, yaw, way], i) => {
    scene.put(new Thing()
      .with(person(kit, { coat: marble, legs: marble, skin: brown, hat: "none", wave: true }), [0, 0, 0])
      .add(ellipsoid(0, 0.405, -0.01, 0.063, 0.046, 0.061), { mat: black, tone: 1.2 })
      .add(together(sphere(0.02, 0.24, 0.07, 0.034), sphere(-0.04, 0.16, 0.06, 0.03), sphere(0.13, 0.43, 0.02, 0.04)), { mat, tone: 1.1 }), [x, 0.01, z], { yaw, size: 0.94, part: throwers });
    return scene.burst({ at: [x + 0.13 * Math.cos(yaw), 0.46, z], count: 120, mat: [mat, mat, [orange, pink, leaf][i]], r: 0.058, speed: 1.5, gravity: 0.55, seconds: 2.6, spread: 0.62, wide: 0.05, way });
  });

  // ── palms, bushes and birds ──
  for (const [x, z, h, lean] of [[-2.32, -1.42, 1.35, -0.25], [2.3, -1.4, 1.5, 0.22]]) scene.put(kit.palm(h, { lean, fronds: 8, nuts: false }), [x, 0, z], { size: 0.86 });
  for (const [x, z] of [[-2.38, 1.64], [2.38, 1.64], [0.7, 0.0], [1.12, -0.42], [-2.34, 0.42], [2.4, 0.66], [1.6, -0.5]]) scene.put(kit.bush(0.15, "leaf", { dots: "bloom", dotCount: 12 }), [x, 0, z]);

  // ── what a person can touch ──
  const lift = step([0, 0.55, 0.52]);
  // ── a parakeet from the palm ──
  const parrot = kit.mat("parakeet", { surface: "grass", gain: 1.35, glow: 0.5, grain: 0.06 });
  flies(scene, birdOf(kit, { coat: parrot, wing: parrot, tips: dome, beak: red, bill: "hook", tail: "long" }), [1.5, 2.1, 0.6], { yaw: -1.2, size: 0.95, flaps: 0.6, beats: 32, from: [-2.3, 0.6, 1.9], to: [2.3, 2.6, 1.95], speed: 2, strolls: 10 });

  scene.spot("Twirl the dancer", [DANCER[0], DANCER[1] + 0.24, DANCER[2]], 0.2, act.spin(dancer, 3.2, 5), act.hop(dancer, 0.6, 0.08, { after: 1.2 }));
  scene.spot("Stroke the sleeping tiger", [TIGER[0] + 0.08, TIGER[1] + 0.14, TIGER[2] + 0.08], 0.28, act.swing(tail, 2.2, { turn: 0.55 }), act.go(doze, 3, { turn: -0.24 }), act.burst(purr, 0.4));
  scene.spot("Play the sitar", [PLAYER[0], PLAYER[1] + 0.24, PLAYER[2]], 0.22, act.swing(player, 2.6, { turn: 0.14 }), act.burst(notes, 0.1), act.burst(notes, 1.9));
  scene.spot("Let the monkey steal an orange", [PERCH[0], PERCH[1] + 0.12, PERCH[2]], 0.24, act.go(thief, 4.8, { move: [CART[0] - PERCH[0] + 0.12, 0.42 - PERCH[1], CART[2] - PERCH[2] + 0.05], turn: -0.5 }), act.bow(thief, 1.8, [0.1, 0.55, 0.35]), act.bow(thief, 1.8, [0.1, 0.55, 0.35], 2.95));
  scene.spot("Push the flower swing", [SWING[0], 0.4, SWING[2]], 0.3, act.swing(push, 5, { turn: 0.75 }));
  scene.spot("Fold and open the peacock's fan", [BIRD[0], BIRD[1] + 0.42, BIRD[2]], 0.56, ...folds.map(({ part, turn }) => act.go(part, 4, { turn })), act.swing(neck, 2, { turn: 0.25 }), act.burst(shimmer, 3.1));
  scene.spot("Let the elephant blow petals", lift, 0.32, act.go(trunk, 3.8, { turn: -2.15 }), act.burst(petals, 1.3), act.burst(petals, 1.9));
  scene.spot("Throw the coloured powder", [0, 0.3, 1.68], 0.4, act.hop(throwers, 0.6, 0.09), act.hop(throwers, 0.6, 0.09, { after: 0.7 }), act.burst(clouds[0], 0.2), act.burst(clouds[1], 0.6), act.burst(clouds[2], 1.0), act.burst(clouds[0], 1.7));
  scene.spot("Loop the kites over the roofs", [-0.72, 2.36, -0.7], 0.36, act.spin(kites[0], 2.6, 1, { move: [0, 0.2, 0] }), act.spin(kites[1], 2.8, -1, { move: [0, 0.2, 0], after: 0.3 }));
  scene.spot("Light or put out oil lamps", [0, 0.03, 1.16], 0.24, act.lamps(1));
  scene.spot("Turn up the fountains", [0, 0.2, 0.42], 0.4, act.burst(jets), act.burst(jets, 1.4));
  scene.spot("Switch the palace lights", [0, BASE + 0.45, HOUSE + 0.4], 0.62, act.lamps(0));
  return scene;
}
