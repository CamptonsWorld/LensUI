import { beast, comes } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, uneven, type Vec3 } from "../shapes";

export function savanna(): Scene {
  const scene = new Scene("savanna", "Savanna waterhole", { rock: "#B4785A", grass: "#F0B648", wall: "#F0D29A", roof: "#A85C34", wood: "#7A4E38", water: "#4FAFC4", light: "#FFD27A", pine: "#6E8A3E", cloth: "#D2563E", bloom: "#FF8CA6", metal: "#9A96A8", snow: "#FFF4E2" });
  scene.about = "An elephant, a giraffe, a lion and everyone else who is thirsty.";
  scene.words = "africa safari wildlife animals birds sunset meerkat water";
  scene.view = { yaw: 0.3, pitch: 0.33, distance: 17.8, target: [0, 0.72, 0] };
  scene.light = "day";
  scene.sky = skyLike("look-sunset-grid", { handles: [{ x: 0.74, y: 0.38 }, { x: 0.5, y: 0.93 }], params: { a: 8, b: 0.6, c: 0.4 }, stops: ["#5A1C3A", "#8C2E3E", "#C8482E", "#E8743A", "#F08A40", "#F8A24A", "#FFC060", "#FFF0A8"] });
  const kit = new Kit(scene, 311);
  const [grass, leaf, rock, wood, dark, white, black, pink, red, sand] = [kit.mat("grass", { gain: 1.2 }), kit.mat("pine", { gain: 1.1 }), kit.mat("rock"), kit.mat("wood"), kit.mat("dark"), kit.mat("white"), kit.mat("black"), kit.mat("bloom"), kit.mat("cloth"), kit.mat("sand")];

  // ── dry grass around a pool ──
  const POOL: [number, number] = [0.42, 0.52];
  const pool = (x: number, z: number) => (flat((x - POOL[0]) / 1.05, (z - POOL[1]) / 0.56) - 1) * 0.6 + 0.06 * noise(x * 3, 4, z * 3);
  const hill = (x: number, z: number) => 0.04 * noise(x * 1.3, 2, z * 1.3) - 0.3 * step(0.1, -0.12, pool(x, z)) + 0.1 * step(-0.6, -1.7, z);
  const ground = kit.slab({
    w: 2.45,
    d: 1.75,
    deep: 0.5,
    hill,
    paint: (x, z) => {
      const p = pool(x, z);
      if (p < 0.13 + 0.05 * noise(x * 5, 1, z * 5)) return { mat: rock, tone: 0.86 + 0.1 * noise(x * 7, 2, z * 7) };
      return { mat: grass, tone: 1.12 + 0.18 * noise(x * 2.2, 3, z * 2.2) + 0.12 * noise(x * 9, 5, z * 9) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  kit.pool(pool, -0.09, POOL, 1.2);
  kit.tufts(520, [2.4, 1.7], ground, (x, z) => pool(x, z) > 0.16 && noise(x * 1.7, 8, z * 1.7) > -0.1, { mat: "grass", flowers: ["trim"], often: 0.06, tall: 1.2 });

  // ── an acacia, flat on top, with a flock asleep in it ──
  const A = on(-0.62, -1.12);
  const crowns: [number, number, number, number][] = [[-0.45, 1.62, 0.05, 0.62], [0.32, 1.84, -0.08, 0.74], [0.86, 1.56, 0.12, 0.42]];
  const trunk = new Thing().add(melted(0.06, pole([0, -0.1, 0], [0.04, 0.85, 0], 0.1, 0.07), ...crowns.map(([x, y, z]) => pole([0.04, 0.8, 0], [x * 0.9, y - 0.05, z], 0.055, 0.03))), (x, y, z) => ({ mat: wood, tone: 0.92 + 0.2 * noise(x * 12, y * 4, z * 12) }));
  for (const [i, [x, y, z, r]] of crowns.entries()) trunk.add(uneven(ellipsoid(x, y + 0.05, z, r, 0.15, r * 0.72), 0.07, 5, i * 7), (px, py, pz, _nx, ny) => ({ mat: leaf, tone: 0.82 + 0.3 * ny + 0.14 * noise(px * 5, py * 5, pz * 5) }), { sway: () => 0.12 });
  scene.put(trunk, A);
  const flock = scene.part({ pivot: [A[0], 1.8, A[2]], axis: [0, 1, 0], shown: [0, 0.6, 0] });
  for (const [x, y, z, yaw] of [[-0.4, -0.12, 0.05, 1], [0.1, 0, 0.1, 2], [0.35, 0.02, -0.12, 1.4], [0.55, 0, 0.12, 2.4], [-0.2, -0.1, -0.1, 0.6], [0.8, -0.24, 0.1, 1.8]] as const) scene.put(kit.bird("white", "black", "brass", { flying: true }), [A[0] + x, 1.76 + y, A[2] + z], { yaw, size: 0.8, part: flock });

  // ── the elephant ──
  const E = on(-0.98, 0.42);
  const hide = kit.mat("hide", { surface: "metal", gain: 1, grain: 0.1 });
  const skin = (x: number, y: number, z: number): Paint => ({ mat: hide, tone: 0.94 + 0.08 * noise(x * 8, y * 14, z * 8) });
  const bulk = new Thing()
    .add(together(...[-1, 1].flatMap((s) => [-0.26, 0.2].map((z) => pole([s * 0.15, 0, z], [s * 0.14, 0.4, z], 0.085, 0.09)))), (_x, y) => ({ mat: hide, tone: y < 0.05 ? 0.72 : 0.92 }))
    .add(melted(0.1, ellipsoid(0, 0.58, -0.04, 0.25, 0.27, 0.4), sphere(0, 0.76, 0.4, 0.19), sphere(0, 0.88, 0.34, 0.12)), skin)
    .add(capsule([0, 0.62, -0.42], [0, 0.34, -0.49], 0.018), hide)
    .add(together(sphere(-0.15, 0.82, 0.5, 0.02), sphere(0.15, 0.82, 0.5, 0.02)), black);
  for (const s of [-1, 1]) bulk.add(pole([s * 0.09, 0.66, 0.54], [s * 0.12, 0.56, 0.74], 0.03, 0.014), white);
  scene.put(bulk, E, { yaw: Math.PI / 2 });
  const ear = [-1, 1].map((s) => {
    const at: Vec3 = [E[0] + 0.32, E[1] + 0.82, E[2] - s * 0.16];
    const part = scene.part({ pivot: at, axis: [0, 1, 0], swing: s * 0.16, beats: 3 });
    scene.add(ellipsoid(at[0] - 0.06, at[1] - 0.06, at[2] - s * 0.13, 0.03, 0.2, 0.17), (_x, _y, z) => ({ mat: hide, tone: Math.abs(z - at[2]) > 0.2 ? 1.06 : 0.84 }), { part });
    return part;
  });
  const HEAD: Vec3 = [E[0] + 0.56, E[1] + 0.72, E[2]];
  const trunkPart = scene.part({ pivot: HEAD, axis: [0, 0, 1], swing: 0.05, beats: 2, near: { reach: 0.5, at: [HEAD[0] + 0.12, HEAD[1] - 0.25, HEAD[2]], turn: 0.5, stays: 0.6 } });
  const curl: Vec3[] = [[0, 0, 0], [0.09, -0.12, 0], [0.12, -0.28, 0], [0.12, -0.44, 0], [0.18, -0.56, 0]];
  scene.add(melted(0.03, ...curl.slice(1).map((p, i) => capsule([HEAD[0] + curl[i][0], HEAD[1] + curl[i][1], HEAD[2]], [HEAD[0] + p[0], HEAD[1] + p[1], HEAD[2]], 0.075 - i * 0.012))), (_x, y) => ({ mat: hide, tone: fract(y / 0.07) < 0.25 ? 0.78 : 1 }), { part: trunkPart });
  const LIFT = 2.5;
  const tip: Vec3 = [HEAD[0] + Math.cos(LIFT) * 0.18 + Math.sin(LIFT) * 0.56, HEAD[1] + Math.sin(LIFT) * 0.18 - Math.cos(LIFT) * 0.56, HEAD[2]];

  // ── the giraffe, whose neck is a part of its own ──
  const G = on(0.52, -0.86);
  const spots = (x: number, y: number, z: number): Paint => (noise(x * 10, y * 9, z * 10 + 3) > -0.06 && y > 0.26 ? { mat: kit.mat("roof", { grain: 0.08 }), tone: 0.95 } : { mat: kit.mat("cream", { surface: "snow", gain: 0.98 }), tone: 1.02 });
  const tall = new Thing()
    .add(together(...[-1, 1].flatMap((s) => [-0.18, 0.18].map((z) => pole([s * 0.075, 0, z], [s * 0.07, 0.6, z * 0.9], 0.03, 0.04)))), spots)
    .add(melted(0.08, ellipsoid(0, 0.7, -0.06, 0.13, 0.13, 0.2), ellipsoid(0, 0.78, 0.13, 0.125, 0.15, 0.15)), spots)
    .add(capsule([0, 0.72, -0.25], [0, 0.46, -0.3], 0.014), dark);
  const lean = -1.15;
  const ahead = (t: number, y: number): Vec3 => [G[0] + Math.sin(lean) * t, G[1] + y, G[2] + Math.cos(lean) * t];
  scene.put(tall, G, { yaw: lean });
  const NECK = ahead(0.16, 0.82);
  const neck = scene.part({ pivot: NECK, axis: [Math.cos(lean), 0, -Math.sin(lean)], swing: 0.03, beats: 2, near: { reach: 0.42, at: [NECK[0] - 0.08, NECK[1] + 0.4, NECK[2]], turn: 0.14, stays: 0.6 } });
  const reach = new Thing()
    .add(melted(0.04, pole([0, -0.04, 0.0], [0, 0.6, 0.2], 0.075, 0.045), ellipsoid(0, 0.66, 0.28, 0.05, 0.055, 0.11)), (x, y, z) => (z > 0.33 ? { mat: sand, tone: 0.75 } : spots(x + 3, y + 1, z)))
    .add(together(...[-1, 1].map((s) => pole([s * 0.022, 0.7, 0.2], [s * 0.03, 0.79, 0.18], 0.013))), dark)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.075, 0.7, 0.19, 0.04, 0.016, 0.022))), sand)
    .add(together(sphere(-0.045, 0.685, 0.29, 0.014), sphere(0.045, 0.685, 0.29, 0.014)), black)
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.014, Math.abs(z - 0.32 * y + 0.075 - 0.03 * y) - 0.02, -y, y - 0.64) * 0.7, [0, 0.32, 0.03], 0.4), dark);
  scene.put(reach, NECK, { yaw: lean, part: neck });

  // ── the lion on its rock ──
  const L: Vec3 = [1.62, 0, -0.78];
  scene.put(new Thing().add(uneven(melted(0.12, ellipsoid(0, 0.14, 0, 0.66, 0.36, 0.44), ellipsoid(-0.34, 0.06, 0.24, 0.4, 0.2, 0.3), ellipsoid(0.32, 0.1, 0.2, 0.3, 0.26, 0.3)), 0.07, 4, 6), (x, y, z) => ({ mat: rock, tone: 0.92 + 0.14 * Math.sin(y * 17 + 2 * noise(x * 2, y, z * 2)) })), [L[0], ground(L[0], L[2]) - 0.05, L[2]]);
  const TOP: Vec3 = [L[0] - 0.02, ground(L[0], L[2]) + 0.42, L[2] + 0.02];
  const face = -0.5;
  const fur = kit.mat("fur", { surface: "grass", gain: 1.05, grain: 0.05, glow: 0.12 });
  const mane = kit.mat("mane", { surface: "roof", gain: 0.95, grain: 0.14, glow: 0.1 });
  scene.put(
    new Thing()
      .add(melted(0.05, ellipsoid(0, 0.11, -0.08, 0.13, 0.12, 0.26), ellipsoid(0, 0.16, 0.12, 0.12, 0.14, 0.13)), fur)
      .add(together(...[-1, 1].map((s) => capsule([s * 0.08, 0.045, 0.12], [s * 0.09, 0.04, 0.34], 0.04)), ...[-1, 1].map((s) => ellipsoid(s * 0.13, 0.08, -0.22, 0.06, 0.08, 0.12))), fur)
      .add(capsule([0, 0.1, -0.32], [0.2, 0.04, -0.44], 0.018), fur)
      .add(sphere(0.22, 0.05, -0.45, 0.034), mane),
    TOP,
    { yaw: face }
  );
  const JAW: Vec3 = [TOP[0] + Math.sin(face) * 0.16, TOP[1] + 0.27, TOP[2] + Math.cos(face) * 0.16];
  const king = scene.part({ pivot: JAW, axis: [Math.cos(face), 0, -Math.sin(face)], watch: { front: [Math.sin(face), 0, Math.cos(face)], most: 0.75 } });
  scene.put(
    new Thing()
      .add(uneven(ellipsoid(0, 0.05, 0.02, 0.185, 0.2, 0.12), 0.05, 11, 5), mane)
      .add(melted(0.02, sphere(0, 0.07, 0.08, 0.1), ellipsoid(0, 0.035, 0.17, 0.05, 0.042, 0.05)), fur)
      .add(ellipsoid(0, 0.05, 0.22, 0.02, 0.014, 0.012), { mat: dark, tone: 0.8 })
      .add(ellipsoid(0, 0.005, 0.185, 0.032, 0.02, 0.026), red)
      .add(together(sphere(-0.052, 0.112, 0.158, 0.014), sphere(0.052, 0.112, 0.158, 0.014)), black)
      .add(together(sphere(-0.09, 0.17, 0.05, 0.034), sphere(0.09, 0.17, 0.05, 0.034)), fur),
    JAW,
    { yaw: face, part: king }
  );

  // ── three meerkats at home ──
  const fine = kit.mat("meerkat", { surface: "wood", gain: 1.45, glow: 0.18 });
  const lookouts = [[-1.95, 1.2, 0.4], [-1.62, 1.4, 0.1], [-1.42, 1.08, -0.3]].map(([x, z, yaw], i) => {
    const at = on(x, z);
    scene.put(new Thing().add(uneven(ellipsoid(0, 0, 0, 0.17, 0.075, 0.15), 0.02, 12, i), { mat: rock, tone: 1.05 }).add(ellipsoid(0, 0.07, 0.01, 0.07, 0.02, 0.06), { mat: dark, tone: 0.6 }), at);
    const part = scene.part({ pivot: at, axis: [0, 1, 0], shown: [0, 0.2, 0], near: { reach: 0.55, at: [at[0], at[1] + 0.2, at[2]], move: [0, 0.08, 0], stays: 0.5 + i * 0.4 } });
    scene.put(
      new Thing()
        .add(melted(0.02, capsule([0, 0.05, 0], [0, 0.2, 0], 0.045), sphere(0, 0.285, 0.01, 0.047), ellipsoid(0, 0.275, 0.055, 0.022, 0.02, 0.03)), (_px, y, z) => (z > 0.02 && y < 0.2 ? { mat: sand, tone: 1 } : fine))
        .add(together(...[-1, 1].map((s) => capsule([s * 0.045, 0.18, 0.01], [s * 0.03, 0.11, 0.055], 0.013))), { mat: fine, tone: 0.8 })
        .add(together(sphere(-0.026, 0.295, 0.043, 0.015), sphere(0.026, 0.295, 0.043, 0.015), sphere(0, 0.28, 0.085, 0.011)), black),
      [at[0], at[1] - 0.26, at[2]],
      { yaw, size: 1.5, part, looks: 1.2 }
    );
    return part;
  });

  // ── in and at the water: a hippo, flamingos, a crocodile ──
  const H: Vec3 = [0.5, -0.1, 0.56];
  const back = 0.55;
  const hippo = scene.part({ pivot: H, axis: [0, 1, 0], move: [0, 0.012, 0], beats: 2, shown: [0, 0.1, 0], near: { reach: 0.42, at: [H[0] + 0.12, 0.05, H[2] + 0.18], move: [0, 0.08, 0], stays: 1 } });
  const mud = kit.mat("mud", { surface: "bloom", gain: 0.62, grain: 0.08 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.0, -0.18, 0.2, 0.16, 0.3), mud)
      .add(melted(0.05, sphere(0, 0.06, 0.16, 0.12), ellipsoid(0, -0.02, 0.32, 0.13, 0.05, 0.14)), mud)
      .add(ellipsoid(0, 0.02, 0.33, 0.1, 0.018, 0.11), red)
      .add(together(...[-1, 1].map((s) => pole([s * 0.075, 0.0, 0.42], [s * 0.075, 0.075, 0.43], 0.018, 0.012))), white),
    H,
    { yaw: back, part: hippo }
  );
  const HINGE: Vec3 = [H[0] + Math.sin(back) * 0.2, H[1] + 0.05, H[2] + Math.cos(back) * 0.2];
  const snout = scene.part({ pivot: HINGE, axis: [Math.cos(back), 0, -Math.sin(back)], move: [0, 0.012, 0], beats: 2, shown: [0, 0.1, 0], near: { reach: 0.42, at: [H[0] + 0.12, 0.05, H[2] + 0.18], move: [0, 0.08, 0], stays: 1 } });
  scene.put(
    new Thing()
      .add(melted(0.05, ellipsoid(0, 0.03, 0.13, 0.135, 0.06, 0.15), sphere(0, 0.07, -0.02, 0.1)), mud)
      .add(together(...[-1, 1].map((s) => sphere(s * 0.055, 0.09, 0.22, 0.022))), { mat: mud, tone: 1.2 })
      .add(together(...[-1, 1].map((s) => sphere(s * 0.07, 0.15, 0.0, 0.03)), ...[-1, 1].map((s) => ellipsoid(s * 0.095, 0.15, -0.07, 0.025, 0.035, 0.015))), { mat: mud, tone: 1.15 })
      .add(together(...[-1, 1].map((s) => sphere(s * 0.085, 0.16, 0.02, 0.014))), black),
    HINGE,
    { yaw: back, part: snout }
  );
  const waders = scene.part({ pivot: [0.62, 0, 0.1], axis: [0, 1, 0] });
  for (const [x, z, yaw, size] of [[1.16, 0.32, -0.6, 1.1], [1.34, 0.52, 0.5, 0.95], [1.0, 0.16, 1.1, 0.85], [1.3, 0.14, -1.4, 0.95]] as const)
    scene.put(
      new Thing()
        .add(together(pole([-0.02, 0, 0], [-0.02, 0.3, 0], 0.013), pole([0.03, 0, 0.02], [0.02, 0.3, 0], 0.013)), { mat: pink, tone: 0.8 })
        .add(ellipsoid(0, 0.35, -0.01, 0.06, 0.06, 0.11), { mat: pink, tone: 1.05 })
        .add(together(capsule([0, 0.37, 0.08], [0, 0.46, 0.14], 0.02), capsule([0, 0.46, 0.14], [0, 0.58, 0.08], 0.018), sphere(0, 0.6, 0.09, 0.032)), { mat: pink, tone: 1.15 })
        .add(capsule([0, 0.6, 0.12], [0, 0.565, 0.155], 0.014), black),
      [x, -0.1, z],
      { yaw, size, part: waders }
    );
  const Q = on(0.05, 1.34);
  const scales = kit.mat("scales", { surface: "pine", gain: 0.9, grain: 0.14 });
  const way = -1.25;
  const croc = scene.part({ pivot: Q, axis: [0, 1, 0] });
  scene.put(
    new Thing()
      .add(melted(0.04, ellipsoid(0, 0.07, -0.05, 0.1, 0.065, 0.24), capsule([0, 0.06, -0.25], [0.12, 0.03, -0.58], 0.035), box(0, 0.045, 0.32, 0.05, 0.02, 0.14, 0.015)), (x, y, z) => ({ mat: scales, tone: fract((z + 2) / 0.07) < 0.3 && y > 0.09 ? 1.3 : 0.9 + 0.1 * noise(x * 9, y * 9, z * 9) }))
      .add(together(...[-1, 1].flatMap((s) => [-0.17, 0.1].map((z) => capsule([s * 0.08, 0.05, z], [s * 0.15, 0.015, z + 0.03], 0.024)))), scales)
      .add(box(0, 0.068, 0.33, 0.04, 0.008, 0.12, 0.004), (_x, _y, z) => (fract(z / 0.05) < 0.5 ? white : red)),
    Q,
    { yaw: way, part: croc }
  );
  const BITE: Vec3 = [Q[0] + Math.sin(way) * 0.17, Q[1] + 0.085, Q[2] + Math.cos(way) * 0.17];
  const jaw = scene.part({ pivot: BITE, axis: [Math.cos(way), 0, -Math.sin(way)], near: { reach: 0.4, turn: -0.5, stays: 0.4 } });
  scene.put(new Thing().add(melted(0.02, box(0, 0.02, 0.15, 0.052, 0.018, 0.15, 0.015), ellipsoid(0, 0.03, 0, 0.07, 0.035, 0.07)), scales).add(together(sphere(-0.04, 0.065, 0.02, 0.022), sphere(0.04, 0.065, 0.02, 0.022)), kit.mat("lit")).add(box(0, -0.004, 0.17, 0.045, 0.01, 0.12, 0.004), (_x, _y, z) => (fract(z / 0.05) < 0.5 ? white : scales)), BITE, { yaw: way, part: jaw });

  // ── the elephant's calf ──
  const calf = new Thing()
    .add(together(...[-1, 1].flatMap((s) => [-0.08, 0.08].map((z) => pole([s * 0.055, 0, z], [s * 0.055, 0.15, z], 0.036, 0.038)))), { mat: hide, tone: 0.95 })
    .add(melted(0.05, ellipsoid(0, 0.21, -0.02, 0.095, 0.1, 0.145), sphere(0, 0.29, 0.14, 0.082)), { mat: hide, tone: 1.12 })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.105, 0.29, 0.11, 0.055, 0.07, 0.016))), { mat: hide, tone: 0.86 })
    .add(melted(0.02, capsule([0, 0.27, 0.2], [0, 0.2, 0.27], 0.03), capsule([0, 0.2, 0.27], [0, 0.24, 0.35], 0.023)), { mat: hide, tone: 1.05 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.055, 0.315, 0.205, 0.013))), black, { shadow: false });
  comes(scene, calf, on(-1.1, 1.62), { yaw: 1.2, size: 1.3, hops: [0.035, 0.42], from: [-1.2, on(0, 1.6)[1], 1.58], to: [1.5, on(0, 1.6)[1], 1.66], speed: 0.95, strolls: 11 });

  // ── a zebra that likes to run ──
  const Z = on(1.82, 1.2);
  const RUN: Vec3 = [Z[0], Z[1], Z[2] - 0.42];
  const zebra = scene.part({ pivot: RUN, axis: [0, 1, 0] });
  scene.put(beast(kit, { coat: "white", long: 0.23, wide: 0.105, deep: 0.115, legs: 0.24, thick: 0.03, neck: [0.07, 0.17], head: 0.09, tail: "long", ears: "up", paint: (x, y, z) => ({ mat: y < 0.05 || z > 0.36 || fract((z + 0.35 * y + 0.03 * Math.sin(x * 20)) / 0.075) < 0.42 ? black : white, tone: 1.05 }) }), Z, { yaw: Math.PI / 2, part: zebra });
  for (const [x, z, r] of [[-2.2, -1.42, 0.2], [-1.9, -1.2, 0.11], [-0.52, 1.42, 0.09], [1.1, 1.52, 0.08]] as const) scene.put(kit.boulder(r, Math.round(x * 9) + 60), on(x, z));
  scene.put(new Thing().add(uneven(cone(0, 0.22, 0, 0.2, 0.05, 0.26), 0.07, 6, 3), { mat: rock, tone: 1.12 }), on(-1.98, -0.5), { size: 1.2 });
  for (const [x, z, h] of [[-0.42, 0.86, 0.3], [0.96, 1.08, 0.26], [-0.5, 0.68, 0.24]] as const) scene.put(kit.weed(h, { mat: "pine", blades: 6 }), on(x, z));

  const splash = kit.mat("splash");
  const jet = [0, 0.45, 0.9].map((t) => [scene.burst({ at: tip, count: 110, mat: splash, r: 0.036, speed: 1.5, gravity: 2.1, seconds: 1.4, spread: 0.24, wide: 0.02, way: [0.18, 1, 0], light: [1, 0.9, 0, 0] }), t] as const);
  const wet = scene.burst({ at: [H[0] + 0.12, 0, H[2] + 0.2], count: 130, mat: splash, r: 0.034, speed: 1.2, gravity: 2.5, seconds: 1.1, spread: 0.9, wide: 0.22, light: [1, 0.9, 0, 0] });
  const nibble = scene.burst({ at: [ahead(0.42, 1.52)[0], 1.62, ahead(0.42, 1.52)[2]], count: 90, mat: kit.mat("leaves", { surface: "pine", gain: 1.6 }), r: 0.042, speed: 0.6, gravity: 0.7, seconds: 1.9, spread: 1, wide: 0.12, light: [1, 0.9, 0, 0] });
  const dust = scene.burst({ at: [RUN[0], RUN[1] + 0.05, RUN[2] + 0.1], count: 80, mat: kit.mat("dust", { surface: "wall", gain: 0.95, soft: true }), r: 0.036, speed: 0.4, gravity: 0.1, seconds: 1.9, spread: 1.4, wide: 0.42, light: [1, 0.8, 0, 0] });
  const roar = scene.burst({ at: [JAW[0] + Math.sin(face) * 0.24, JAW[1] + 0.12, JAW[2] + Math.cos(face) * 0.24], count: 70, mat: kit.mat("roar", { surface: "snow", gain: 1.05, glow: 0.5, soft: true }), r: 0.03, speed: 1.1, gravity: 0, seconds: 1.1, spread: 0.5, wide: 0.04, way: [Math.sin(face), 0.3, Math.cos(face)], light: [1, 1, 0, 0] });

  const RACE = 3.4;
  const UP = 4.6;
  scene.spot("Make the elephant spray", [E[0] + 0.3, E[1] + 0.68, E[2]], 0.46, act.go(trunkPart, 4, { turn: LIFT }), ...jet.map(([b, t]) => act.burst(b, 1.3 + t)), act.swing(ear[0], 2.4, { turn: 0.6, after: 0.9 }), act.swing(ear[1], 2.4, { turn: -0.6, after: 0.9 }));
  scene.spot("Feed the giraffe", [NECK[0] - 0.1, NECK[1] + 0.4, NECK[2] + 0.06], 0.3, act.go(neck, 4.4, { turn: 0.3, move: [0, 0.06, 0] }), act.swing(neck, 1.7, { turn: 0.07, after: 1.6 }), act.burst(nibble, 1.6), act.burst(nibble, 2.3));
  scene.spot("Make the lion roar", [JAW[0], JAW[1] + 0.05, JAW[2] + 0.1], 0.34, act.go(king, 2.8, { turn: -0.5, move: [0, 0.06, 0] }), act.swing(king, 1.6, { turn: 0.12, after: 0.9 }), act.burst(roar, 0.8), act.burst(roar, 1.35), act.spin(flock, 6, 1, { move: [0.5, 0.75, 0.9], after: 1.2 }));
  scene.spot("Pop up the meerkats", [-1.66, 0.16, 1.24], 0.36, ...lookouts.flatMap((m, i) => [act.go(m, 3.6, { move: [0, 0.32, 0], after: i * 0.35 }), act.swing(m, 2.2, { turn: 0.9, after: 1.1 + i * 0.35 })]));
  scene.spot("Wake the hippo", [H[0] + 0.12, 0.05, H[2] + 0.18], 0.3, act.go(hippo, UP, { move: [0, 0.16, 0] }), act.go(snout, UP, { move: [0, 0.16, 0] }), act.go(snout, 2.8, { turn: -1.05, after: 0.9 }), act.burst(wet), act.burst(wet, 3.4));
  scene.spot("Set the flamingos flying", [1.2, 0.3, 0.3], 0.32, act.spin(waders, 4.4, 1, { move: [0, 1.0, -0.15] }));
  scene.spot("Tickle the crocodile", [Q[0] - 0.12, Q[1] + 0.1, Q[2]], 0.3, ...[0, 0.6, 1.2].map((t) => act.hop(jaw, 0.55, 0, { turn: -0.75, after: t })), act.swing(croc, 1.8, { turn: 0.12 }), act.swing(jaw, 1.8, { turn: 0 }));
  scene.spot("Race the zebra", [Z[0], Z[1] + 0.36, Z[2]], 0.34, act.spin(zebra, RACE, 1), ...[0.3, 0.85, 1.35, 1.8, 2.3, 2.8].map((t) => act.hop(zebra, 0.44, 0.1, { after: t })), act.burst(dust, 1.0));
  return scene;
}
