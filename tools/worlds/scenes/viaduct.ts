import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { goat, leaper } from "../animals";
import { courses, gabled, leaning, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { LINE, land } from "../line";
import { COLOURS, pane, railway } from "../railway";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, step, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function viaduct(): Scene {
  const scene = new Scene("viaduct", "Stone viaduct", { ...COLOURS, grass: "#EDB544", bloom: "#DF5F3A", roof: "#8C4A3C" });
  scene.about = "Trains cross a deep gorge on tall stone arches. A troll keeps warm underneath, and a bear waits for salmon.";
  scene.words = "train railway steam express bridge arches gorge valley river waterfall autumn fall leaves maple troll canoe bear salmon hot-air balloon eagle nest goats watermill mill hermit painter";
  const kit = new Kit(scene, 733);
  const { rnd } = kit;
  kit.mat("ember", { group: 0 });
  kit.mat("fire", { group: 0 });
  const FLOOR = -0.8;
  /** The middle of each arch, how wide it is, and how high the straight part of it goes. */
  const [ARCHES, SPAN, SPRING] = [[0, 1, 2, 3, 4].map((k) => -2.62 + 1.06 * k), 0.4, -0.5];
  const line = railway(scene, kit, { masts: [-5.2, -4.1, -2.09, 0.03, 2.4, 3.6, 4.8] });
  const [meadow, gold, maple, rock, dark, black, white, brass, lit, timber] = [
    kit.mat("meadow", { surface: "grass", gain: 0.8, glow: 0.24, grain: 0.3 }),
    kit.mat("gold", { surface: "light", gain: 0.88, glow: 0.28, grain: 0.3 }),
    kit.mat("maple", { surface: "bloom", gain: 1.0, glow: 0.24, grain: 0.3 }),
    kit.mat("rock"),
    kit.mat("dark"),
    kit.mat("black"),
    kit.mat("white", { glow: 0.3 }),
    kit.mat("brass"),
    kit.mat("lit"),
    kit.mat("timber", { surface: "wood", gain: 1.14, glow: 0.3, grain: 0.12 }),
  ];
  const [ashlar, water, spray, hide] = [
    kit.mat("ashlar", { surface: "wall", gain: 0.9, glow: 0.4, grain: 0.1 }),
    kit.mat("water", { gain: 1.0, glow: 0.24 }),
    kit.mat("splash", { glow: 0.4 }),
    kit.mat("hide", { surface: "pine", gain: 1.34, glow: 0.42, grain: 0.18 }),
  ];
  kit.mat("sand", { glow: 0.4 });

  // ── the land: a gorge with a river, its walls, and hills in autumn behind it ──
  const middle = (z: number) => -0.5 + 0.5 * Math.sin((z - 0.18) * 1.2);
  const river = (x: number, z: number) => Math.abs(x - middle(z)) - 0.37 - 0.04 * z - 0.03 * noise(x * 3, 1, z * 3);
  const floor = (x: number, z: number) => FLOOR + 0.025 * noise(x * 3, 1, z * 3) + 0.05 * step(0, 0.3, river(x, z)) - 0.1 * step(0.02, -0.06, river(x, z));
  const gorge = (x: number, y: number, z: number) =>
    Math.max(Math.abs(x + 0.5) - 2.62 - 0.14 * (y - FLOOR) + 0.1 * noise(x * 2, y * 3, z * 2.4), -1.24 - 0.1 * (y - FLOOR) + 0.07 * noise(x * 3, y * 3, 1) - z, floor(x, z) - y);
  const hills = (x: number, z: number) => clamp((LINE.half - Math.abs(x)) / 0.9, 0, 1) * step(-0.6, -1.5, z) * (0.24 + 0.86 * clamp(Math.abs(x + 0.6) / 2.6, 0, 1) ** 1.6 + 0.3 * Math.exp(-(((x + 1.05) / 0.5) ** 2)) + 0.05 * noise(x * 2.4, 1, z * 2.4));
  const ground = land(scene, {
    hill: hills,
    deep: (x) => 0.5 + 0.7 * step(-4.3, -3.1, x) * step(3.1, 2.1, x),
    cut: gorge,
    paint: (x, y, z, up, below) => {
      if (up > 0.45 && below < 0.1) return { mat: meadow, tone: 0.96 + 0.16 * noise(x * 3, 1, z * 3) };
      if (up > 0.5 && y < FLOOR + 0.2) return river(x, z) < 0.12 ? { mat: rock, tone: 1.24 + 0.1 * noise(x * 9, 1, z * 9) } : { mat: meadow, tone: 0.9 + 0.2 * noise(x * 4, 1, z * 4) };
      if (below < 0.08 + 0.05 * noise(x * 6, 1, z * 6)) return { mat: meadow, tone: 0.8 };
      if (y < FLOOR && y > floor(x, LINE.front) - 0.07 && z > LINE.front - 0.05) return { mat: meadow, tone: 0.8 };
      return { mat: rock, tone: (fract((y + 0.1 * noise(x * 1.3, y, z * 1.3)) / 0.24) < 0.46 ? 1.04 : 0.8) + 0.14 * noise(x * 6, y * 8, z * 6) };
    },
  });
  scene.add(shape((x, y, z) => Math.max(river(x, z) - 0.02, Math.abs(y - FLOOR + 0.02) - 0.03, z - LINE.front - 0.01, -1.26 - z), [-0.5, FLOOR, 0.1], 1.7), (x, _y, z) => ({ mat: water, tone: (river(x, z) > -0.06 ? 1.36 : 0.94) + 0.16 * Math.sin((x - middle(z)) * 24 + z * 5 + 2 * noise(x * 3, 1, z * 2)) }), { moves: DISC.glint, shadow: false });
  // It comes down a wall at the back, and leaves over the edge in front.
  scene.air.fall = [0.12, 1.05, 9];
  const F: Vec3 = [middle(-1.24), hills(middle(-1.24), -1.3) - 0.02, -1.2];
  scene.add(box(F[0], (F[1] + FLOOR) / 2, F[2] - 0.04, 0.17, (F[1] - FLOOR) / 2, 0.07, 0.03), (x) => ({ mat: water, tone: 1.1 + 0.25 * Math.sin(x * 46) }), { shadow: false });
  for (let i = 0; i < 420; i++) scene.disc({ at: [F[0] + kit.between(-0.17, 0.17), F[1] + 0.02, F[2] + 0.01], faces: [0, 0.2, 1], r: kit.between(0.013, 0.024), mat: i % 3 ? spray : white, moves: DISC.fall, start: rnd(), light: [1, 0.8, 0.1, 0] });
  for (let i = 0; i < 900; i++) scene.disc({ at: [middle(LINE.front) + kit.between(-0.41, 0.41), FLOOR + 0.0, LINE.front - 0.02], faces: [0, 0.2, 1], r: kit.between(0.014, 0.026), mat: i % 4 ? (i % 2 ? spray : water) : white, moves: DISC.fall, start: rnd(), light: [1, 0.7, 0.1, 0] });
  for (let i = 0; i < 60; i++) scene.disc({ at: [F[0] + kit.between(-0.24, 0.24), FLOOR + 0.02, F[2] + kit.between(0.12, 0.3)], faces: [0, 1, 0.3], r: kit.between(0.025, 0.045), mat: white, moves: DISC.wave, light: [1, 0.8, 0, 0] });

  // ── the viaduct ──
  const under = (x: number, y: number) => Math.min(...ARCHES.map((c) => (y < SPRING ? Math.abs(x - c) : flat(x - c, y - SPRING)) - SPAN));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x + 0.5) - 2.76, Math.abs(z - 0.18) - 0.4 - 0.05 * clamp(SPRING - y, 0, 1), y + 0.03, FLOOR - 0.2 - y, -under(x, y)), [-0.5, -0.5, 0.18], 2.9), (x, y, _z, _nx, _ny, nz) => {
    const edge = under(x, y);
    if (Math.abs(nz) > 0.6 && edge < 0.062 && y > SPRING) { const c = ARCHES.reduce((a, b) => (Math.abs(x - a) < Math.abs(x - b) ? a : b)); return { mat: ashlar, tone: fract(Math.atan2(y - SPRING, x - c) * 3.2) < 0.18 ? 0.94 : 1.22 }; }
    const row = Math.floor(y / 0.082);
    return { mat: ashlar, tone: (fract(y / 0.082) < 0.16 || fract(x / 0.17 + (row & 1) * 0.5) < 0.1 ? 0.78 : 0.96 + 0.12 * fract(Math.sin(row * 7.1 + Math.floor(x / 0.17 + (row & 1) * 0.5) * 3.7) * 43)) - (nz < 0.4 ? 0.1 : 0) };
  });
  scene.add(together(box(-0.5, -0.02, 0.59, 2.8, 0.022, 0.05, 0.006), box(-0.5, 0.02, 0.6, 2.78, 0.032, 0.024, 0.006)), (x, y) => ({ mat: ashlar, tone: y > 0.04 ? 1.24 : fract(x / 0.265) < 0.07 ? 0.8 : 1.1 }));

  // ── the troll and the fire he sits at, under the last arch ──
  const T: Vec3 = [ARCHES[4] + 0.03, FLOOR + 0.04, 0.4];
  const troll = scene.part({ pivot: T, axis: [0, 0, 1] });
  const shaggy = (s: Shape) => shape((x, y, z) => (s.dist(x, y, z) + 0.014 * noise(x * 15, y * 8, z * 15)) * 0.8, s.centre, s.reach + 0.03);
  const beast = new Thing()
    .add(shaggy(melted(0.06, ellipsoid(0, 0.2, 0, 0.2, 0.2, 0.15), ellipsoid(0, 0.41, 0.05, 0.13, 0.115, 0.11))), (_x, y) => ({ mat: hide, tone: 0.86 + 0.32 * y }))
    .add(shaggy(together(capsule([-0.18, 0.28, 0.02], [-0.25, 0.1, 0.1], 0.05), capsule([0.18, 0.28, 0.02], [0.24, 0.12, 0.12], 0.05), capsule([-0.1, 0.06, 0.08], [-0.14, 0.05, 0.22], 0.056), capsule([0.1, 0.06, 0.08], [0.14, 0.05, 0.22], 0.056))), { mat: hide, tone: 0.94 })
    .add(together(capsule([-0.12, 0.42, 0.04], [-0.23, 0.47, 0.02], 0.024), capsule([0.12, 0.42, 0.04], [0.23, 0.47, 0.02], 0.024)), { mat: hide, tone: 1.1 })
    .add(ellipsoid(0, 0.4, 0.175, 0.036, 0.045, 0.05), { mat: hide, tone: 1.3 })
    .add(uneven(ellipsoid(0, 0.52, 0.0, 0.11, 0.04, 0.09), 0.03, 16, 2), { mat: maple, tone: 0.9 })
    .add(together(cone(-0.045, 0.345, 0.155, 0.014, 0.003, 0.025), cone(0.045, 0.345, 0.155, 0.014, 0.003, 0.025)), white);
  for (const s of [-1, 1]) beast.disc({ at: [s * 0.055, 0.45, 0.154], faces: [s * 0.2, 0.2, 1], r: 0.024, mat: lit, light: [1, 1, 0, 0] }).disc({ at: [s * 0.052, 0.448, 0.162], faces: [s * 0.1, 0.2, 1], r: 0.0115, mat: black });
  for (let x = -0.06; x <= 0.061; x += 0.015) beast.disc({ at: [x, 0.325 + 2 * x * x, 0.156], faces: [0, 0, 1], r: 0.0105, mat: black });
  scene.put(beast, T, { yaw: -0.2, part: troll });
  const FIRE: Vec3 = [1.22, FLOOR + 0.05, 0.74];
  scene.put(kit.flames(0.2, 0.075, { count: 44, sparks: 10 }), FIRE);
  for (const a of [0.3, 1.4, 2.5]) scene.add(pole([FIRE[0] - 0.1 * Math.cos(a), FIRE[1] + 0.01, FIRE[2] - 0.1 * Math.sin(a)], [FIRE[0] + 0.1 * Math.cos(a), FIRE[1] + 0.03, FIRE[2] + 0.1 * Math.sin(a)], 0.02), dark);
  scene.lamp([FIRE[0] + 0.05, FIRE[1] + 0.16, FIRE[2] - 0.1], { reach: 0.85, power: 1.1 });

  // ── on the river: a canoe, a bear and a salmon ──
  const [FROM, TO]: Vec3[] = [[0.0, FLOOR + 0.02, 1.06], [-0.92, FLOOR + 0.02, -0.8]];
  const away: Vec3 = [TO[0] - FROM[0], 0, TO[2] - FROM[2]];
  const canoe = scene.part({ pivot: FROM });
  scene.put(new Thing().with(kit.boat(0.6, { hull: line.red, stripe: line.cream }), [0, 0, 0]).with(person(kit, { coat: "metal", legs: "dark", hat: "cap", hatMat: maple, sits: true }), [0, 0.06, 0.1], Math.PI, 0.7).with(person(kit, { coat: gold, legs: "dark", hat: "straw", hatMat: ashlar, sits: true }), [0, 0.06, -0.12], Math.PI, 0.7).add(pole([-0.16, 0.2, -0.06], [0.1, 0.02, -0.16], 0.011), timber), FROM, { yaw: Math.atan2(away[0], away[2]), size: 0.9, part: canoe });
  const B: Vec3 = [0.72, FLOOR + 0.05, 1.14];
  const bear = scene.part({ pivot: [B[0] + 0.14, B[1], B[2]], axis: [0, 0, 1] });
  const fur = kit.mat("bear", { surface: "wood", gain: 0.92, glow: 0.4, grain: 0.14 });
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0.2, -0.03, 0.11, 0.115, 0.18), sphere(0, 0.25, 0.18, 0.082), ellipsoid(0, 0.215, 0.26, 0.038, 0.034, 0.045)), (_x, y) => ({ mat: fur, tone: 0.86 + 0.8 * y }))
    .add(together(...[[-1, 0.1], [1, 0.1], [-1, -0.14], [1, -0.14]].map(([s, z]) => capsule([s * 0.06, 0.14, z], [s * 0.065, 0.02, z + 0.01], 0.042)), sphere(-0.06, 0.325, 0.16, 0.026), sphere(0.06, 0.325, 0.16, 0.026)), { mat: fur, tone: 0.84 })
    .add(sphere(0, 0.228, 0.305, 0.017), black)
    .disc({ at: [-0.036, 0.272, 0.256], faces: [-0.4, 0.2, 1], r: 0.0115, mat: black })
    .disc({ at: [0.036, 0.272, 0.256], faces: [0.4, 0.2, 1], r: 0.0115, mat: black }), B, { yaw: -Math.PI / 2 + 0.35, size: 1.1, part: bear });
  const salmon = leaper(scene, new Thing()
    .add(ellipsoid(0, 0, 0, 0.034, 0.046, 0.12), (_x, y) => ({ mat: y < -0.012 ? white : maple, tone: 1.15 }))
    .add(together(ellipsoid(0, 0, -0.14, 0.009, 0.05, 0.03), ellipsoid(0, 0.045, -0.01, 0.008, 0.026, 0.034)), { mat: maple, tone: 0.9 })
    .disc({ at: [0.028, 0.012, 0.085], faces: [1, 0.2, 0.3], r: 0.0095, mat: black }), [0.36, FLOOR + 0.02, 1.2], 0.25, { yaw: Math.PI / 2, size: 1.15 });

  // ── a painter in a cradle: its ropes run up inside two posts until it goes down ──
  const P: Vec3 = [-1.03, -0.42, 0.7];
  const cradle = scene.part({ pivot: [P[0], 0.1, P[2]], axis: [0, 0, 1] });
  for (const s of [-0.15, 0.15]) {
    scene.add(together(pole([P[0] + s, -0.04, P[2] - 0.055], [P[0] + s, 0.24, P[2] - 0.055], 0.017), pole([P[0] + s, 0.24, P[2] - 0.055], [P[0] + s, 0.25, P[2] + 0.01], 0.014)), dark);
    for (let y = P[1] + 0.02; y < 0.24; y += 0.0145) scene.disc({ at: [P[0] + s, y, P[2] - 0.045], faces: [0, 0.1, 1], r: 0.0085, mat: ashlar, moves: DISC.part + cradle });
  }
  scene.add(together(box(P[0], P[1], P[2], 0.185, 0.014, 0.06, 0.004), box(P[0], P[1] + 0.12, P[2] + 0.055, 0.18, 0.008, 0.006, 0.003)), timber, { part: cradle });
  scene.put(person(kit, { coat: line.blue, legs: "white", hat: "cap", hatMat: line.red, wave: true }), [P[0] - 0.03, P[1] + 0.014, P[2]], { yaw: 2.7, size: 0.68, part: cradle });
  scene.add(cylinder(P[0] + 0.1, P[1] + 0.05, P[2] + 0.01, 0.028, 0.035, 0.004), { mat: maple, tone: 1.1 }, { part: cradle });
  // What he has painted on the pier so far.
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  HEART.forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") scene.disc({ at: [P[0] - 0.066 + i * 0.033, P[1] + 0.34 - j * 0.033, 0.6], faces: [0, 0.1, 1], r: 0.0235, mat: maple, tone: 1.1 }); }));

  // ── the watermill ──
  const M: Vec3 = [-2.1, FLOOR + 0.05, 1.0];
  const tiles = (_x: number, y: number, _z: number, _nx: number, ny: number) => ({ mat: kit.mat("roof"), tone: ny < 0.1 ? 0.7 : fract(y / 0.05) < 0.22 ? 0.82 : 1.1 });
  const mill = gabled({ w: 0.23, d: 0.19, h: 0.34, up: 0.2, walls: courses(ashlar, 0.15, 0.085, 1.12), roof: tiles }).add(box(-0.02, 0.1, 0.193, 0.045, 0.1, 0.006, 0.003), dark);
  pane(mill, kit, -0.165, 0.2, 0.2, 0.07, 0.08);
  pane(mill, kit, 0.12, 0.2, 0.2, 0.07, 0.08);
  pane(mill, kit, -0.02, 0.37, 0.2, 0.07, 0.08);
  scene.put(mill, M, { size: 1.05 });
  const W: Vec3 = [-1.52, FLOOR + 0.31, 1.22];
  const wheel = scene.part({ pivot: W, axis: [0, 0, 1], turns: -2 });
  const flatWheel = (s: Shape) => tipped(s, W, [1, 0, 0], Math.PI / 2);
  scene.add(together(...[-0.045, 0.045].map((dy) => flatWheel(ring(W[0], W[1] + dy, W[2], 0.235, 0.017))), ...[0, 1, 2, 3].map((i) => { const a = (i * Math.PI) / 4; return pole([W[0] - 0.23 * Math.cos(a), W[1] - 0.23 * Math.sin(a), W[2] + 0.04], [W[0] + 0.23 * Math.cos(a), W[1] + 0.23 * Math.sin(a), W[2] + 0.04], 0.013); })), { mat: timber, tone: 0.95 }, { part: wheel });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.2; scene.add(leaningBox(W, a), { mat: timber, tone: 1.15 }, { part: wheel }); }
  scene.add(flatWheel(cylinder(W[0], W[1], W[2], 0.04, 0.09, 0.006)), dark, { part: wheel });
  scene.add(pole([W[0], W[1], W[2] - 0.05], [W[0], W[1], M[2]], 0.025), dark);
  const [FLUME, END] = [W[1] + 0.3, W[0] - 0.1];
  scene.add(without(box((END - 3.3) / 2, FLUME, W[2], (END + 3.3) / 2, 0.035, 0.065, 0.004), box((END - 3.3) / 2, FLUME + 0.03, W[2], (END + 3.4) / 2, 0.04, 0.045)), (x) => ({ mat: timber, tone: fract(x / 0.21) < 0.1 ? 0.7 : 1 }));
  scene.add(box((END - 3.3) / 2, FLUME + 0.012, W[2], (END + 3.3) / 2, 0.012, 0.044), { mat: water, tone: 1.3 }, { moves: DISC.glint, shadow: false });
  for (const x of [-2.78, -2.44, -1.78]) scene.add(together(pole([x, FLOOR - 0.02, W[2] + 0.05], [x, FLUME - 0.03, W[2] + 0.05], 0.016), pole([x, FLOOR - 0.02, W[2] - 0.05], [x, FLUME - 0.03, W[2] - 0.05], 0.016)), dark);
  scene.add(capsule([END + 0.01, FLUME + 0.005, W[2]], [END + 0.07, FLUME - 0.1, W[2]], 0.034), { mat: spray, tone: 1.0 }, { moves: DISC.glint, shadow: false });
  scene.add(ellipsoid(W[0], FLOOR + 0.045, W[2], 0.38, 0.018, 0.12), { mat: water, tone: 1.2 }, { moves: DISC.glint, shadow: false });

  // ── two needles of rock: a nest on one, a hermit's hut on the other ──
  const needle = (at: Vec3, r: number, seed: number) => scene.add(uneven(cone(at[0], (at[1] + FLOOR) / 2, at[2], r * 1.7, r, (at[1] - FLOOR) / 2), 0.06, 5, seed), (x, y, z, _nx, ny) => (ny > 0.5 && y > at[1] - 0.1 ? meadow : { mat: rock, tone: (fract((y + 0.05 * noise(x * 3, y, z * 3)) / 0.2) < 0.5 ? 1.08 : 0.86) + 0.14 * noise(x * 7, y * 7, z * 7) }));
  const N: Vec3 = [0.5, 0.82, -1.02];
  needle(N, 0.13, 3);
  scene.add(without(uneven(ellipsoid(N[0], N[1] + 0.05, N[2], 0.19, 0.075, 0.17), 0.03, 14, 5), ellipsoid(N[0], N[1] + 0.13, N[2], 0.13, 0.08, 0.12)), { mat: timber, tone: 0.8 });
  const chicks = scene.part({ pivot: [N[0], N[1], N[2]], swing: 0.12, beats: 7 });
  for (const [x, z, r] of [[-0.065, 0.02, 0.05], [0.035, 0.05, 0.054], [0.085, -0.03, 0.046]] as const) {
    scene.add(together(sphere(N[0] + x, N[1] + 0.13, N[2] + z, r), ellipsoid(N[0] + x, N[1] + 0.06, N[2] + z, r, 0.05, r)), { mat: white, tone: 0.96 }, { part: chicks });
    scene.add(cone(N[0] + x, N[1] + 0.135 + r * 0.9, N[2] + z + 0.02, 0.02, 0.004, 0.025), { mat: brass, tone: 1.3 }, { part: chicks });
    for (const s of [-1, 1]) scene.disc({ at: [N[0] + x + s * 0.02, N[1] + 0.14, N[2] + z + r], faces: [s * 0.2, 0, 1], r: 0.0095, mat: black, moves: DISC.part + chicks });
  }
  const eagle = scene.part({ pivot: [N[0], N[1], N[2]], turns: 1 });
  const bird = new Thing()
    .add(melted(0.02, ellipsoid(0, 0, 0, 0.045, 0.045, 0.12), ellipsoid(0, 0, -0.15, 0.05, 0.012, 0.05)), (_x, _y, z) => ({ mat: z < -0.13 ? white : fur, tone: 0.95 }))
    .add(sphere(0, 0.03, 0.12, 0.042), white)
    .add(cone(0, 0.022, 0.165, 0.016, 0.004, 0.022), { mat: brass, tone: 1.3 })
    .add(together(...[-1, 1].flatMap((s) => [tipped(ellipsoid(s * 0.16, 0.02, 0.01, 0.15, 0.014, 0.065), [0, 0, 0], [0, 0, 1], s * 0.28), tipped(ellipsoid(s * 0.3, 0.0, -0.025, 0.09, 0.012, 0.045), [0, 0, 0], [0, 0, 1], s * 0.24)])), { mat: fur, tone: 0.86 });
  scene.put(leaning(bird, [0, 0, 1], 0.3), [N[0] + 0.5, N[1] + 0.42, N[2]], { yaw: Math.PI, size: 1.05, part: eagle });
  const H: Vec3 = [1.72, 1.02, -0.98];
  needle(H, 0.21, 8);
  scene.add(cylinder(H[0], H[1] + 0.13, H[2], 0.17, 0.15, 0.01), (x, _y, z) => ({ mat: ashlar, tone: fract(Math.atan2(x - H[0], z - H[2]) * 3) < 0.12 ? 0.86 : 1.06 }));
  scene.add(cone(H[0], H[1] + 0.38, H[2], 0.25, 0.012, 0.13), (_x, y) => ({ mat: gold, tone: fract(y / 0.05) < 0.24 ? 0.74 : 0.92 }));
  scene.add(box(H[0] - 0.05, H[1] + 0.1, H[2] + 0.165, 0.04, 0.09, 0.02, 0.004), dark);
  for (let i = 0; i < 16; i++) scene.disc({ at: [H[0] + 0.055 + 0.02 * (i % 4), H[1] + 0.12 + 0.02 * Math.floor(i / 4), H[2] + 0.17], faces: [0.4, 0, 1], r: 0.0145, mat: kit.mat("lit2") });
  scene.add(pole([H[0] - 0.2, H[1] - 0.02, H[2] + 0.12], [H[0] - 0.2, H[1] + 0.27, H[2] + 0.12], 0.014), dark);
  scene.add(ellipsoid(H[0] - 0.2, H[1] + 0.3, H[2] + 0.12, 0.042, 0.05, 0.042), kit.mat("lit2"), { shadow: false });
  scene.lamp([H[0] - 0.2, H[1] + 0.29, H[2] + 0.14], { reach: 0.7, power: 1.1, group: 1, halo: 0.6 });

  // ── a balloon over the valley ──
  const O: Vec3 = [-2.42, 0.98, -0.9];
  const R = 0.33;
  const balloon = scene.part({ pivot: O, move: [0.03, 0.045, 0], beats: 1 });
  const mid = O[1] + R * 2;
  const wide = (v: number) => (v > 0 ? Math.sqrt(Math.max(0, 1 - v * v)) : 0.2 + 0.8 * Math.sqrt(Math.max(0, 1 - (v / 1.3) ** 2)));
  scene.add(shape((x, y, z) => { const v = (y - mid) / R; return Math.max((flat(x - O[0], z - O[2]) / R - wide(clamp(v, -1.3, 1))) * R * 0.62, y - mid - R, mid - R * 1.28 - y); }, [O[0], mid - R * 0.12, O[2]], R * 1.25), (x, y, z) => {
    const stripe = Math.floor(fract(Math.atan2(z - O[2], x - O[0]) / (Math.PI * 2) + 1.03) * 12) % 2;
    return { mat: stripe ? line.red : line.cream, tone: (y - mid) / R > 0.84 ? 0.8 : 1.04 };
  }, { part: balloon });
  scene.add(without(box(O[0], O[1], O[2], 0.095, 0.07, 0.095, 0.012), box(O[0], O[1] + 0.05, O[2], 0.075, 0.07, 0.075)), (_x, y) => ({ mat: timber, tone: y > O[1] + 0.045 ? 1.15 : fract(y / 0.04) < 0.5 ? 0.86 : 1 }), { part: balloon });
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) scene.add(pole([O[0] + x * 0.085, O[1] + 0.06, O[2] + z * 0.085], [O[0] + x * 0.06, mid - R * 1.26, O[2] + z * 0.06], 0.008), dark, { part: balloon });
  scene.put(person(kit, { coat: "metal", legs: "dark", hat: "cap", hatMat: maple, wave: true }), [O[0], O[1] - 0.06, O[2]], { size: 0.6, part: balloon });
  scene.lamp([O[0], mid - R * 1.1, O[2]], { reach: 0.5, power: 0.9, part: balloon });

  // ── goats at the edge, trees, and a cottage further along ──
  const G: Vec3 = [-3.66, 0, 1.02];
  const goats = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [G[0] + s * 0.22, 0, G[2]], axis: [0, 0, 1] });
    scene.put(goat(kit, s < 0 ? "white" : timber), [G[0] + s * 0.27, 0, G[2]], { yaw: s < 0 ? Math.PI / 2 - 0.15 : -Math.PI / 2 + 0.15, size: 1, part });
    return part;
  });
  const on = (x: number, z: number): Vec3 => [x, ground(x, z) - 0.02, z];
  const crown = scene.part({ pivot: on(-3.56, -0.92), axis: [0, 0, 1] });
  scene.put(kit.tree(1.0, 0.4, { mat: maple, bark: dark }), on(-3.56, -0.92), { part: crown });
  const kinds = [gold, maple, 0];
  for (const [i, [x, z, h]] of ([[-4.3, -1.3, 0.8], [-4.9, -0.9, 0.7], [-3.0, -1.6, 0.66], [-1.75, -1.62, 0.5], [-0.35, -1.6, 0.52], [0.95, -1.66, 0.5], [2.3, -1.5, 0.7], [2.62, -0.92, 0.72], [3.3, -1.45, 0.8], [4.4, -1.1, 0.8], [5.1, -1.5, 0.7], [-5.3, -1.6, 0.7]] as const).entries()) scene.put(kinds[i % 3] ? kit.tree(h, h * 0.42, { mat: kinds[i % 3], bark: dark }) : kit.pine(h, h * 0.34, { tiers: 4 }), on(x, z), { yaw: i });
  for (const [x, z, r] of [[1.9, 1.2, 0.12], [2.55, 1.2, 0.13], [-2.75, 0.86, 0.1], [2.86, 1.05, 0.09], [-4.3, 1.2, 0.12]] as const) scene.put(kit.bush(r, r > 0.11 ? maple : gold), [x, x > -3 && x < 2.1 ? FLOOR + 0.04 : 0, z]);
  kit.tufts(150, [5.4, 1.5], (x, z) => ground(x, z), (x, z) => (z < -0.55 || z > 0.85) && gorge(x, -0.05, z) > 0.08, { mat: meadow, flowers: [], often: 0 });
  const cottage = gabled({ w: 0.3, d: 0.26, h: 0.32, up: 0.24, walls: courses(ashlar, 0.16, 0.09, 1.1), roof: tiles }).add(box(0.1, 0.12, 0.263, 0.05, 0.12, 0.006, 0.003), dark);
  for (const [x, y] of [[-0.12, 0.17], [0, 0.4]] as const) pane(cottage, kit, x, y, 0.268, 0.1, 0.1);
  scene.put(cottage, on(3.95, -0.86), { yaw: -0.15 });
  kit.falling(70, [5, 1.4], (x, z) => (gorge(x, -0.05, z) < 0 ? FLOOR : 0), [gold, maple], { r: 0.02, height: 2.6, sway: 0.1, wind: 0.5, times: 1 });

  // ── what a touch throws up ──
  const dust = scene.burst({ at: [T[0], -0.14, 0.62], count: 50, mat: [ashlar, rock], r: 0.022, speed: 0.4, gravity: 1.2, seconds: 1.4, spread: 1.4, wide: 0.14, way: [0, 0.2, 1] });
  const splash = scene.burst({ at: [0.14, FLOOR + 0.03, 1.2], count: 50, mat: [spray, white], r: 0.024, speed: 0.85, gravity: 2.2, seconds: 1.1, spread: 0.7, wide: 0.05 });
  const drops = scene.burst({ at: [P[0] + 0.1, FLOOR + 0.16, P[2] + 0.04], count: 34, mat: maple, r: 0.019, speed: 0.62, gravity: 2.0, seconds: 1.0, spread: 0.9, wide: 0.02 });
  const gush = scene.burst({ at: [END + 0.05, FLUME, W[2]], count: 130, mat: [spray, white, water], r: 0.026, speed: 0.5, gravity: 1.6, seconds: 4.2, spread: 0.6, wide: 0.05, way: [0.8, 0.5, 0.25] });
  const leaves = scene.burst({ at: [-3.56, ground(-3.56, -0.92) + 0.78, -0.7], count: 130, mat: [maple, gold], r: 0.027, speed: 0.55, gravity: 0.42, seconds: 3.4, spread: 1.6, wide: 0.34, way: [0.4, 0.5, 0.5] });
  const flare = scene.burst({ at: [O[0], O[1] + 0.12, O[2] + 0.02], count: 80, mat: [kit.mat("ember"), kit.mat("fire")], r: 0.036, speed: 0.3, gravity: -0.3, seconds: 1.8, spread: 0.16, wide: 0.03, light: [1, 1, 1, 0] });
  const stars = scene.burst({ at: [G[0], 0.27, G[2] + 0.06], count: 22, mat: [lit, white], r: 0.02, speed: 0.55, gravity: 0.7, seconds: 0.9, spread: 1.4, wide: 0.02 });

  // ── what to touch ──
  line.calls(
    [act.burst(dust, line.steamAt(1.6)), act.hop(troll, 0.4, 0.03, { after: line.steamAt(1.6) }), act.hop(chicks, 0.5, 0.05, { after: line.steamAt(0.5) })],
    [act.hop(troll, 0.4, 0.03, { after: line.expressAt(1.6) }), act.swing(crown, 2.4, { turn: 0.08, after: line.expressAt(-3.4) }), act.burst(leaves, line.expressAt(-3.4))]
  );
  scene.spot("Scare the troll under the bridge", [T[0], FLOOR + 0.36, T[2] + 0.1], 0.34, act.hop(troll, 0.5, 0.13), act.burst(dust, 0.22), act.swing(troll, 1.8, { turn: 0.16, after: 0.5 }), act.hop(troll, 0.36, 0.05, { after: 0.62 }));
  scene.spot("Paddle the canoe under the arch", [FROM[0], FROM[1] + 0.12, FROM[2]], 0.28, ...roundTrip(canoe, 9, away));
  scene.spot("Throw the bear a salmon", [B[0] - 0.1, B[1] + 0.2, B[2]], 0.32, act.spin(salmon, 1.5, 1), act.burst(splash, 0.05), act.hop(bear, 0.9, 0.03, { turn: -0.34, after: 0.22 }), act.hop(bear, 0.4, 0.04, { after: 1.4 }), act.hop(bear, 0.4, 0.04, { after: 1.85 }));
  scene.spot("Let the painter's cradle down", [P[0], P[1] + 0.12, P[2]], 0.26, act.go(cradle, 5, { move: [0, -0.33, 0] }), act.swing(cradle, 3, { turn: 0.05, after: 0.8 }), act.burst(drops, 1.75));
  scene.spot("Open the sluice of the mill", [W[0], W[1], W[2] + 0.05], 0.36, act.burst(gush), act.spin(wheel, 5.5, -3));
  scene.spot("Send the eagle round the nest", [N[0], N[1] + 0.15, N[2]], 0.4, act.spin(eagle, 4.6, 2, { move: [0, 0.16, 0] }), ...[0.2, 0.75, 1.3, 1.85].map((after) => act.hop(chicks, 0.45, 0.05, { after })));
  scene.spot("Switch the hermit's lamp", [H[0], H[1] + 0.2, H[2] + 0.1], 0.32, act.lamps(1));
  scene.spot("Fire up the balloon", [O[0], mid - 0.1, O[2]], 0.46, act.burst(flare), act.go(balloon, 7, { move: [0.1, 0.3, 0] }));
  scene.spot("Make the goats butt heads", [G[0], 0.2, G[2]], 0.4, ...goats.flatMap((part, i) => [0.1, 1.2].map((after) => act.bow(part, 0.7, [i ? -0.085 : 0.085, 0.02, 0], after))), act.burst(stars, 0.42), act.burst(stars, 1.52));
  scene.spot("Shake the leaves off the maple", [-3.56, ground(-3.56, -0.92) + 0.72, -0.8], 0.44, act.swing(crown, 2.6, { turn: 0.13 }), act.burst(leaves));
  return scene;
}

/** One paddle of the mill wheel at `w`: a board across its rim. */
function leaningBox(w: Vec3, a: number): Shape {
  const at: Vec3 = [w[0] + 0.235 * Math.cos(a), w[1] + 0.235 * Math.sin(a), w[2]];
  return tipped(box(at[0], at[1], at[2], 0.034, 0.008, 0.055, 0.003), at, [0, 0, 1], a);
}
