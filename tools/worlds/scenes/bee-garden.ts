import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, unit, without, type Vec3 } from "../shapes";

export function beeGarden(): Scene {
  const scene = new Scene("bee-garden", "Bee garden", { rock: "#9C86DA", grass: "#7FC74E", wall: "#FFF1CC", roof: "#E8A23C", wood: "#B27840", water: "#6CB9EA", light: "#FFC83A", pine: "#3F9258", cloth: "#F2625A", bloom: "#FF9CC2", metal: "#A9B6CC", snow: "#FFFDF4" });
  scene.about = "Hives, honey, somebody in a veil, and a bear who thinks nobody sees it.";
  scene.words = "bees beekeeper flowers spring summer lavender nature";
  scene.view = { yaw: 0.3, pitch: 0.36, distance: 17.4, target: [0, 0.5, 0] };
  scene.light = "day";
  scene.sky = skyLike("pattern-leaded-glass", { stops: ["#DC8C2A", "#EAA338", "#F4B94C", "#FACD6C", "#FFE2A0"], params: { a: 0.4, b: 0.05, c: 0.25 } });
  const kit = new Kit(scene, 616);
  const [grass, wood, dark, white, honey, black, red, pink, blue, straw, tin, violet, leaf] = [kit.mat("grass", { gain: 1.15 }), kit.mat("wood"), kit.mat("dark"), kit.mat("white"), kit.mat("honey", { surface: "light", gain: 0.95, glow: 0.18 }), kit.mat("black"), kit.mat("cloth"), kit.mat("bloom"), kit.mat("water"), kit.mat("roof"), kit.mat("metal"), kit.mat("rock", { gain: 1.1, grain: 0.1 }), kit.mat("pine", { gain: 1.2 })];

  const path = (x: number, z: number) => Math.abs(z - 0.42 - 0.24 * Math.sin(x * 1.3 + 0.4)) - 0.17;
  const bed = (x: number, z: number) => flat((x + 1.45) / 0.62, (z - 1.06) / 0.36) - 1;
  const ground = kit.slab({
    w: 2.35,
    d: 1.65,
    deep: 0.5,
    hill: (x, z) => 0.05 * noise(x * 1.2, 1, z * 1.2) + 0.1 * clamp((-z - 0.5) / 1.1, 0, 1),
    paint: (x, z) => {
      if (bed(x, z) < 0) return { mat: kit.mat("soil"), tone: 0.95 + 0.2 * noise(x * 9, 1, z * 9) };
      if (path(x, z) < 0) return { mat: kit.mat("sand"), tone: 0.94 + 0.1 * noise(x * 8, 2, z * 8) };
      return { mat: grass, tone: 0.95 + 0.18 * noise(x * 3, 3, z * 3) + 0.08 * noise(x * 11, 4, z * 11) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  kit.tufts(300, [2.3, 1.6], ground, (x, z) => path(x, z) > 0.06 && bed(x, z) > 0.12, { mat: "grass", flowers: ["white", "bloom", "brass"], often: 0.5 });

  /** A bee, `size` 1 being as large as a hand. */
  const bee = (o: { fat?: number } = {}) => {
    const f = o.fat ?? 1;
    return new Thing()
      .add(ellipsoid(0, 0, 0, 0.055 * f, 0.055 * f, 0.085), (_x, _y, z) => ({ mat: fract((z + 0.085) / 0.062) < 0.36 ? black : honey, tone: 1.1 }))
      .add(sphere(0, 0.008, 0.085, 0.036), black)
      .add(together(ellipsoid(-0.07, 0.06, -0.005, 0.055, 0.01, 0.034), ellipsoid(0.07, 0.06, -0.005, 0.055, 0.01, 0.034)), kit.mat("wings", { surface: "snow", gain: 1.1, glow: 0.3 }));
  };

  // ── hives: two boxes and a basket of straw ──
  const hive = (at: Vec3, mat: number, yaw: number) => {
    scene.put(new Thing().add(together(...[-0.16, 0.16].flatMap((x) => [-0.13, 0.13].map((z) => pole([x, -0.08, z], [x, 0.16, z], 0.024)))), dark).add(box(0, 0.33, 0, 0.23, 0.16, 0.19, 0.01), (x, y, z) => (z > 0.17 && Math.abs(y - 0.21) < 0.024 && Math.abs(x) < 0.12 ? black : { mat, tone: Math.abs(y - 0.33) < 0.012 ? 0.62 : 1 + 0.06 * noise(x * 5, y * 20, z * 5) })).add(box(0, 0.175, 0.22, 0.17, 0.014, 0.06), { mat: wood, tone: 1.1 }), at, { yaw });
  };
  const A = on(-1.55, -0.72);
  const B = on(-0.82, -1.0);
  hive(A, honey, 0.35);
  hive(B, blue, 0.2);
  scene.put(new Thing().add(box(0, 0.52, 0, 0.26, 0.022, 0.22, 0.006), tin), B, { yaw: 0.2 });
  const lid = scene.part({ pivot: [A[0] - 0.2, A[1] + 0.5, A[2] - 0.05], axis: [0, 0, 1], near: { reach: 0.36, at: [A[0], A[1] + 0.42, A[2]], turn: 0.18, stays: 0.6 } });
  scene.put(new Thing().add(box(0, 0.52, 0, 0.26, 0.022, 0.22, 0.006), tin), A, { yaw: 0.35, part: lid });
  const S = on(-0.12, -1.08);
  scene.put(new Thing().add(box(0, 0.12, 0, 0.27, 0.12, 0.22, 0.01), (x) => ({ mat: wood, tone: fract(x / 0.11) < 0.12 ? 0.65 : 1 })).add(lathe([0, 0.24, 0], [[0, 0.21], [0.14, 0.225], [0.28, 0.18], [0.38, 0.09], [0.43, 0.02]]), (x, y, z) => (z > 0.1 && flat(x, y - 0.32) < 0.055 ? black : { mat: straw, tone: 0.78 + 0.34 * Math.abs(Math.sin(y * 62 + 0.3 * Math.sin(Math.atan2(z, x) * 14))) })), S, { yaw: 0.1 });
  const swarm = scene.part({ pivot: [A[0], A[1] + 0.33, A[2]], axis: [0.2, 1, 0.1], shown: [0, 0.6, 0.2] });
  for (let i = 0; i < 9; i++) { const a = i * 2.4; scene.put(bee(), [A[0] + Math.cos(a) * 0.1 * Math.sqrt(i / 2), A[1] + 0.3 + (i % 3) * 0.05, A[2] + Math.sin(a) * 0.08 * Math.sqrt(i / 2)], { yaw: a + 1.2, size: 0.5, part: swarm }); }
  const others = [scene.part({ pivot: [B[0], B[1] + 0.52, B[2] + 0.25], axis: [0.2, 1, 0], turns: 3, move: [0, 0.06, 0], beats: 5 }), scene.part({ pivot: [S[0], S[1] + 0.52, S[2] + 0.2], axis: [-0.25, 1, 0.1], turns: -3, move: [0, 0.05, 0], beats: 4 })];
  others.forEach((part, n) => { for (let i = 0; i < 4; i++) { const a = i * 1.57 + n; const c = n ? S : B; const s = n ? -1 : 1; scene.put(bee(), [c[0] + Math.sin(a) * 0.34, c[1] + 0.5 + 0.08 * (i % 2), c[2] + (n ? 0.2 : 0.25) + Math.cos(a) * 0.3], { yaw: a + (s * Math.PI) / 2, size: 0.62, part }); } });

  // ── the one who looks after them ──
  const K = on(-0.72, 0.02);
  scene.put(
    person(kit, { coat: "white", legs: "white", skin: "wall", hat: "none" })
      .add(cylinder(0, 0.425, 0, 0.125, 0.012, 0.008), straw)
      .add(ellipsoid(0, 0.44, 0, 0.066, 0.045, 0.066), straw)
      .add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.088) - 0.012, Math.abs(y - 0.345) - 0.07, 0.35 - fract((Math.atan2(z, x) / 6.2832) * 10 + 0.2)) * 0.7, [0, 0.35, 0], 0.13), dark)
      .add(capsule([0.06, 0.275, 0.005], [0.12, 0.22, 0.1], 0.022), white),
    K,
    { yaw: -2.3, size: 1.3 }
  );
  const can: Vec3 = [K[0] - 0.24, K[1] + 0.27, K[2] - 0.02];
  const smoker = scene.part({ pivot: can, axis: [0.7, 0, 0.7], swing: 0.06, beats: 2 });
  scene.put(new Thing().add(together(cylinder(0, 0, 0, 0.055, 0.075, 0.01), cone(0, 0.105, 0, 0.055, 0.018, 0.035)), tin).add(box(0, 0, -0.075, 0.045, 0.065, 0.02, 0.01), red).add(capsule([0, 0.13, 0], [0, 0.17, 0.06], 0.02), tin), can, { yaw: -2.3, part: smoker });

  // ── a table with a jar of honey ──
  const T = on(0.92, 0.95);
  scene.add(together(cylinder(T[0], T[1] + 0.3, T[2], 0.36, 0.022, 0.01), pole([T[0], T[1], T[2]], [T[0], T[1] + 0.3, T[2]], 0.05), cylinder(T[0], T[1] + 0.02, T[2], 0.17, 0.025, 0.01)), (x, y, z) => (y > T[1] + 0.27 ? { mat: fract(x / 0.13) < 0.5 !== fract(z / 0.13) < 0.5 ? red : white, tone: 1 } : wood));
  const J: Vec3 = [T[0] + 0.05, T[1] + 0.322, T[2] - 0.04];
  scene.add(lathe(J, [[0, 0.16], [0.03, 0.18], [0.24, 0.18], [0.29, 0.14], [0.33, 0.14]]), (x, y, z, nx) => {
    const up = y - J[1];
    if (up > 0.12 && up < 0.22 && z > J[2] && Math.abs(x - J[0]) < 0.11) return flat((x - J[0]) * 1.1, (up - 0.17) * 2) < 0.045 ? honey : white;
    return up > 0.3 ? { mat: white, tone: 0.95 } : { mat: honey, tone: 0.95 + 0.4 * clamp(-nx - 0.55, 0, 1) - 0.16 * (1 - up / 0.3) };
  });
  scene.add(cylinder(J[0], J[1] + 0.325, J[2], 0.115, 0.012), { mat: honey, tone: 0.8 });
  const dipper = scene.part({ pivot: [J[0], J[1] + 0.3, J[2]], axis: [0, 0, 1], shown: [0, 0.3, 0] });
  scene.add(lathe([J[0], J[1] + 0.08, J[2]], [[0, 0.02], [0.03, 0.055], [0.12, 0.06], [0.16, 0.025], [0.18, 0.017], [0.52, 0.017], [0.55, 0.024]]), (_x, y) => (y < J[1] + 0.25 ? { mat: fract((y - J[1]) / 0.04) < 0.4 ? wood : honey, tone: 1.1 } : { mat: wood, tone: 1.15 }), { part: dipper });
  scene.put(new Thing().add(cylinder(0, 0.01, 0, 0.1, 0.012), white).add(together(box(-0.02, 0.05, 0, 0.05, 0.035, 0.035, 0.01), box(0.03, 0.05, 0.02, 0.03, 0.03, 0.03, 0.01)), { mat: straw, tone: 1.1 }), [T[0] - 0.2, T[1] + 0.322, T[2] + 0.12]);

  // ── the bear behind the tree ──
  const W = on(1.74, -0.86);
  scene.put(kit.tree(2.0, 0.74, { mat: "leaf", with: "grass", lean: 0.05 }), W);
  const N = on(1.16, -0.98);
  const fur = kit.mat("fur", { surface: "wood", gain: 0.92, grain: 0.14, glow: 0.12 });
  const bear = scene.part({ pivot: N, axis: [0, 0, 1], shown: [-0.5, 0, 0.35], near: { reach: 0.5, at: [N[0] - 0.14, N[1] + 0.5, N[2] + 0.1], move: [-0.15, 0, 0.11], stays: 1.2 } });
  scene.put(
    new Thing()
      .add(melted(0.06, ellipsoid(0, 0.32, 0, 0.21, 0.26, 0.17), sphere(0, 0.66, 0.03, 0.155), capsule([-0.09, 0.06, 0.02], [-0.1, 0.16, 0], 0.075), capsule([0.09, 0.06, 0.02], [0.1, 0.16, 0], 0.075)), (x, y, z) => ({ mat: fur, tone: z > 0.13 && y < 0.46 && Math.abs(x) < 0.12 ? 1.35 : 0.95 }))
      .add(together(sphere(-0.115, 0.79, 0.02, 0.05), sphere(0.115, 0.79, 0.02, 0.05)), { mat: fur, tone: 0.85 })
      .add(ellipsoid(0, 0.625, 0.165, 0.07, 0.055, 0.06), { mat: fur, tone: 1.45 })
      .add(ellipsoid(0, 0.655, 0.222, 0.028, 0.02, 0.018), black)
      .add(together(sphere(-0.06, 0.7, 0.16, 0.018), sphere(0.06, 0.7, 0.16, 0.018)), black)
      .add(together(capsule([-0.18, 0.46, 0.05], [-0.24, 0.36, 0.24], 0.055), capsule([0.18, 0.46, 0.05], [0.2, 0.3, 0.2], 0.055)), { mat: fur, tone: 0.85 }),
    N,
    { yaw: -0.25, size: 1.02, part: bear, looks: 0.5 }
  );

  // ── tulips in a bed, and one that somebody sleeps in ──
  const petal = (r: number) => shape((x, y, z) => { const a = Math.atan2(z, x); const v = clamp(y / (r * 2), 0, 1); const wide = r * (0.55 + 0.75 * Math.sin(Math.PI * (0.18 + 0.56 * v))) * (1 + 0.07 * Math.cos(a * 6)); return Math.max(Math.abs(flat(x, z) - wide) - 0.022, y - r * (1.75 + 0.28 * Math.cos(a * 6)), -y) * 0.6; }, [0, r, 0], r * 1.7);
  const tulips = scene.part({ pivot: [-1.45, 0, 1.06], axis: [0, 1, 0], shown: [0, 0.26, 0] });
  for (let i = 0; i < 9; i++) {
    const [x, z] = [-1.86 + (i % 5) * 0.2 + (i > 4 ? 0.1 : 0), i > 4 ? 1.2 : 0.94];
    const y = ground(x, z) - 0.28;
    scene.put(new Thing().add(pole([0, 0, 0], [0, 0.22, 0], 0.016), leaf).add(ellipsoid(0.04, 0.12, 0, 0.022, 0.1, 0.014), leaf).add(petal(0.055), [red, pink, honey, violet, white][i % 5]).add(cylinder(0, 0.235, 0, 0.034, 0.02), { mat: [red, pink, honey, violet, white][i % 5], tone: 0.7 }), [x, y, z], { size: 1.2, part: tulips });
  }
  const M = on(0.12, 1.24);
  const stalk = scene.part({ pivot: M, axis: [0, 0, 1], swing: 0.03, beats: 2 });
  scene.put(new Thing().add(pole([0, -0.05, 0], [0, 0.3, 0], 0.028), leaf).add(together(ellipsoid(0.09, 0.18, 0.01, 0.04, 0.2, 0.018), ellipsoid(-0.09, 0.14, 0.02, 0.036, 0.16, 0.018)), { mat: leaf, tone: 1.1 }).with(new Thing().add(petal(0.135), (x, y, z) => ({ mat: pink, tone: 0.86 + 0.5 * y + 0.12 * Math.cos(Math.atan2(z, x) * 6) })), [0, 0.28, 0]), M, { part: stalk });
  const mouse = scene.part({ pivot: [M[0], M[1] + 0.42, M[2]], axis: [0, 1, 0], shown: [0, 0.24, 0], near: { reach: 0.32, move: [0, 0.1, 0], stays: 1 } });
  const mousey = kit.mat("mouse", { surface: "wood", gain: 1.45, glow: 0.35 });
  scene.put(new Thing().add(melted(0.03, ellipsoid(0, 0, 0, 0.066, 0.075, 0.06), sphere(0, 0.095, 0.02, 0.055)), mousey).add(together(sphere(-0.052, 0.15, 0.005, 0.034), sphere(0.052, 0.15, 0.005, 0.034)), { mat: pink, tone: 1 }).add(together(sphere(-0.024, 0.11, 0.068, 0.013), sphere(0.024, 0.11, 0.068, 0.013), sphere(0, 0.085, 0.078, 0.012)), black), [M[0], M[1] + 0.37, M[2]], { yaw: 0.3, size: 1.2, part: mouse });

  // ── sunflowers by the fence, lavender, a can, a hedgehog, one bee larger than the rest ──
  const suns = [[-2.02, -0.1, 1.05, 0.5], [-2.12, 0.42, 0.8, 0.35], [2.05, 0.3, 0.95, -0.1]].map(([x, z, h, yaw], i) => {
    const at = on(x, z);
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.03, beats: 2 + i, start: i * 0.3 });
    const head = new Thing().add(tipped(cylinder(0, 0, 0, 0.1, 0.028, 0.01), [0, 0, 0], [1, 0, 0], Math.PI / 2), (px, py) => ({ mat: dark, tone: fract(flat(px, py) / 0.034) < 0.5 ? 0.8 : 1.2 }));
    for (let k = 0; k < 14; k++) head.add(ellipsoid(Math.cos(k * 0.449) * 0.145, Math.sin(k * 0.449) * 0.145, -0.005, 0.03 + 0.032 * Math.abs(Math.cos(k * 0.449)), 0.03 + 0.032 * Math.abs(Math.sin(k * 0.449)), 0.013), { mat: honey, tone: k & 1 ? 0.95 : 1.12 });
    scene.put(new Thing().add(pole([0, -0.05, 0], [0, h, 0], 0.026), leaf).add(together(ellipsoid(0.1, h * 0.42, 0.02, 0.1, 0.02, 0.05), ellipsoid(-0.1, h * 0.6, 0.02, 0.1, 0.02, 0.05)), { mat: leaf, tone: 1.12 }).with(head, [0, h, 0.05]), at, { yaw, size: 1, part, looks: 1.1 });
    return part;
  });
  for (let i = 0; i < 260; i++) { const [x, z] = [0.35 + 1.5 * shadeOf(i, 1), -0.22 + 0.13 * Math.floor(shadeOf(i, 2) * 3) + 0.05 * (shadeOf(i, 3) - 0.5)]; const y = ground(x, z); for (let k = 0; k < 5; k++) scene.disc({ at: [x + 0.012 * k * (shadeOf(i, 4) - 0.5), y + 0.03 + k * 0.045, z], faces: [0.2, 0.6, 0.7], r: k > 2 ? 0.028 : 0.02, mat: k > 2 ? violet : leaf, moves: DISC.sway, start: Math.min(1, k / 7), tone: 0.9 + k * 0.07 }); }
  scene.put(kit.fence([[-2.25, 0, -1.5], [-1.5, 0, -1.52], [-0.75, 0, -1.5], [0, 0, -1.52], [0.75, 0, -1.5], [1.5, 0, -1.52], [2.25, 0, -1.5]].map(([x, , z]) => [x, ground(x, z), z] as Vec3), { h: 0.42, rails: [0.16, 0.32], mat: "trim" }));
  const C = on(-0.72, 1.22);
  const pot = scene.part({ pivot: [C[0] - 0.1, C[1] + 0.06, C[2]], axis: [0, 0, 1] });
  scene.put(new Thing().add(without(cylinder(0, 0.1, 0, 0.1, 0.1, 0.012), cylinder(0, 0.16, 0, 0.075, 0.1)), blue).add(capsule([-0.08, 0.05, 0], [-0.25, 0.22, 0], 0.022), blue).add(tipped(cone(-0.27, 0.24, 0, 0.02, 0.05, 0.022), [-0.27, 0.24, 0], [0, 0, 1], 0.8), tin).add(tipped(ring(0.08, 0.17, 0, 0.085, 0.015), [0.08, 0.17, 0], [1, 0, 0], Math.PI / 2), blue), C, { part: pot });
  const H = on(1.72, 1.3);
  const hog = scene.part({ pivot: [H[0], H[1] + 0.095, H[2]], axis: [0, 0, 1], near: { reach: 0.26, turn: 0.55, move: [-0.05, 0, 0], stays: 0.6 } });
  const spines = shape((x, y, z) => ellipsoid(0, 0.1, 0, 0.13, 0.105, 0.1).dist(x, y, z) + 0.02 * Math.sin(x * 70) * Math.sin(y * 70 + 1) * Math.sin(z * 70), [0, 0.1, 0], 0.16);
  scene.put(new Thing().add(spines, (x, y, z) => ({ mat: dark, tone: 0.9 + 0.5 * noise(x * 24, y * 24, z * 24) })).add(ellipsoid(-0.13, 0.075, 0, 0.055, 0.042, 0.05), kit.mat("wall")).add(together(sphere(-0.185, 0.08, 0, 0.018), sphere(-0.15, 0.1, 0.04, 0.012), sphere(-0.15, 0.1, -0.04, 0.012)), black), H, { part: hog });
  const Q: Vec3 = [0.42, 1.16, 0.55];
  // It goes round the pointer when somebody points.
  const buzz = scene.follower({ home: Q, from: [-2.0, 0.7, 1.15], to: [2.0, 1.7, 1.2], speed: 1.6, strolls: 9 });
  const big = scene.part({ pivot: Q, axis: [0, 1, 0], turns: 3, move: [0, 0.07, 0], beats: 7, with: { who: buzz } });
  scene.put(bee({ fat: 1.15 }), [Q[0], Q[1], Q[2] + 0.34], { yaw: Math.PI / 2, size: 1.5, part: big });
  kit.butterflies(5, [0.6, 0.55, 0.2], 0.9, ["bloom", "white", "water"]);

  const flies = scene.burst({ at: [A[0], A[1] + 0.52, A[2]], count: 70, mat: [honey, black], r: 0.026, speed: 0.9, gravity: -0.05, seconds: 1.9, spread: 1.1, wide: 0.1, light: [1, 1, 0, 0] });
  const puffs = scene.burst({ at: [can[0] - 0.05, can[1] + 0.17, can[2] - 0.05], count: 80, mat: kit.mat("mist"), r: 0.055, speed: 0.7, gravity: -0.2, seconds: 1.9, spread: 0.4, wide: 0.03, way: unit([-0.8, 0.45, -0.5]), light: [1, 0.9, 0, 0] });
  const drops = scene.burst({ at: [J[0], J[1] + 0.42, J[2]], count: 44, mat: honey, r: 0.026, speed: 0.12, gravity: 1.5, seconds: 0.75, spread: 0.3, wide: 0.03, way: [0, -1, 0], light: [1, 1, 0, 0] });
  const water = scene.burst({ at: [C[0] - 0.44, C[1] + 0.27, C[2]], count: 120, mat: kit.mat("splash"), r: 0.024, speed: 0.6, gravity: 2, seconds: 0.9, spread: 0.3, wide: 0.04, way: [-0.9, 0.3, -0.12], light: [1, 0.9, 0, 0] });
  const pollen = scene.burst({ at: [M[0], M[1] + 0.52, M[2]], count: 40, mat: honey, r: 0.018, speed: 0.5, gravity: 0.35, seconds: 1.5, spread: 1.2, wide: 0.08, light: [1, 1, 0, 0] });

  scene.spot("Open the hive", [A[0], A[1] + 0.42, A[2]], 0.36, act.go(lid, 5, { turn: 1.0 }), act.burst(flies, 0.7), act.burst(flies, 1.4), act.go(swarm, 5, { move: [0.12, 0.72, 0.22] }), act.spin(swarm, 5, 3));
  scene.spot("Puff the smoker", [can[0], can[1] + 0.05, can[2]], 0.26, ...[0, 0.6, 1.2].flatMap((t) => [act.burst(puffs, t), act.hop(smoker, 0.4, 0.02, { turn: 0.25, after: t })]));
  scene.spot("Dip into the honey", [J[0], J[1] + 0.3, J[2]], 0.28, act.go(dipper, 4.6, { move: [0, 0.34, 0], turn: 0.3 }), ...[1.6, 2.1, 2.6].map((t) => act.burst(drops, t)));
  scene.spot("Catch the bear", [N[0] - 0.14, N[1] + 0.66, N[2] + 0.1], 0.34, act.go(bear, 5.4, { move: [-0.56, 0, 0.42], turn: 0.1 }), ...[0.2, 0.75, 1.3, 3.6, 4.1, 4.6].map((t) => act.hop(bear, 0.5, 0.05, { turn: 0.08, after: t })));
  scene.spot("Water the tulips", [C[0] - 0.06, C[1] + 0.14, C[2]], 0.28, act.go(pot, 4, { move: [0, 0.14, 0], turn: 0.75 }), ...[1.1, 1.5, 1.9].map((t) => act.burst(water, t)), act.flip(tulips, 1.8, { move: [0, 0.27, 0], after: 1.6 }));
  scene.spot("Wake the mouse", [M[0], M[1] + 0.42, M[2]], 0.24, act.go(mouse, 4, { move: [0, 0.25, 0] }), act.swing(mouse, 2.2, { turn: 0.8, after: 1 }), act.burst(pollen, 0.6), act.swing(stalk, 2.4, { turn: 0.12 }));
  scene.spot("Make the sunflowers dance", [-2.04, 0.95, -0.06], 0.36, ...suns.map((p, i) => act.swing(p, 3.2, { turn: i & 1 ? -0.34 : 0.34, after: i * 0.12 })));
  scene.spot("Roll the hedgehog", [H[0], H[1] + 0.1, H[2]], 0.2, act.go(hog, 6, { move: [-1.06, 0, 0.1] }), act.spin(hog, 6 * 0.38, 2), act.spin(hog, 6 * 0.38, -2, { after: 6 * 0.62 }));
  scene.spot("Send the bee looping", { who: buzz, at: Q }, 0.4, act.bow(big, 2.6, [0, 0.62, 0]), act.spin(big, 2.6, 2));
  return scene;
}
