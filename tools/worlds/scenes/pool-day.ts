import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function poolDay(): Scene {
  const scene = new Scene("pool-day", "Pool day", { rock: "#8FA0B0", grass: "#62C46A", wall: "#FFF0DC", roof: "#FF9A4A", wood: "#B07A50", water: "#2FC4E8", light: "#FFE27A", pine: "#2E8F7E", cloth: "#F2495F", bloom: "#FF8FBE", metal: "#9AB0C4", snow: "#FFFDF8" });
  scene.about = "Floats on blue water, a slide, a diving board and a bar with a straw roof.";
  scene.words = "summer swimming holiday vacation hotel resort palms sun";
  scene.view = { yaw: 0.46, pitch: 0.45, distance: 17, target: [0, 0.35, 0] };
  scene.light = "day";
  scene.key = [-0.4, 0.74, 0.54];
  scene.sky = skyLike("nature-pool-floor", { loop: 40, params: { a: 1.1 }, stops: ["#0B7C98", "#1296B0", "#27B4C6", "#7FE0E0", "#D8FBF8"] });
  const kit = new Kit(scene, 1511);
  const [tile, white, red, pink, yellow, wood, metal, orange, blue] = [kit.mat("trim"), kit.mat("white"), kit.mat("cloth"), kit.mat("bloom"), kit.mat("brass", { gain: 1 }), kit.mat("wood"), kit.mat("metal"), kit.mat("roof"), kit.mat("water")];

  // ── tiles, grass at the back, and the pool ──
  const [W, D] = [2.75, 2.0];
  const mid: [number, number] = [0.1, 0.42];
  const pool = (x: number, z: number) => { const [u, v] = [Math.abs(x - mid[0]) - 1.12, Math.abs(z - mid[1]) - 0.42]; return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - 0.5; };
  const lawn = (x: number, z: number) => z + 1.18 + 0.1 * Math.sin(x * 1.7);
  const hill = (x: number, z: number) => (pool(x, z) < 0 ? -0.2 : pool(x, z) < 0.1 ? 0.035 : 0) + (lawn(x, z) < 0 ? 0.03 : 0);
  kit.slab({
    w: W,
    d: D,
    deep: 0.72,
    hill,
    paint: (x, z) => {
      const p = pool(x, z);
      if (p < 0.1) return { mat: white, tone: fract(Math.atan2(z - mid[1], x - mid[0]) * 7) < 0.1 ? 0.8 : 1 };
      if (lawn(x, z) < 0) return { mat: kit.mat("grass"), tone: fract((x + 9) / 0.5) < 0.5 ? 0.86 : 1.02 };
      const [u, v] = [Math.floor((x + 9) / 0.31), Math.floor((z + 9) / 0.31)];
      return fract((x + 9) / 0.31) < 0.09 || fract((z + 9) / 0.31) < 0.09 ? { mat: tile, tone: 0.8 } : { mat: (u + v) % 2 ? tile : kit.mat("sand"), tone: 0.98 + 0.08 * shadeOf(u, v) };
    },
    side: (x, _y, z, below) => (below < 0.1 ? { mat: tile, tone: 0.9 } : below < 0.42 && fract((Math.abs(Math.abs(x) - W) < 0.02 ? z + 9 : x + 9) / 0.12) > 0.12 && fract(below / 0.12) > 0.12 ? { mat: blue, tone: 0.72 + 0.2 * shadeOf(Math.floor((x + z + 9) / 0.12), Math.floor(below / 0.12)) } : { mat: white, tone: 0.7 }),
  });
  // The light at the bottom shows on the water as a net of bright lines.
  const webs = (x: number, z: number) => Math.min(Math.abs(noise(x * 1.9, 3, z * 1.9)), Math.abs(noise(x * 1.9 + 7, 9, z * 1.9)));
  scene.add(shape((x, y, z) => Math.max(pool(x, z) + 0.015, Math.abs(y + 0.05) - 0.03), [mid[0], -0.05, mid[1]], 1.95), (x, _y, z) => ({ mat: blue, tone: webs(x, z) < 0.05 ? 1.5 : 0.98 + 0.12 * noise(x * 2, 1, z * 2) }), { moves: DISC.glint, shadow: false });
  const wet = -0.03;

  // ── the slide: a tower with steps and a chute that winds into the water ──
  const chute = (u: number): Vec3 => { const a = -0.35 + u * 4.3; const r = 0.42 + 0.1 * u; return [-1.72 + Math.sin(a) * r + 0.55 * u * u, mix(1.42, 0.1, Math.pow(u, 0.9)), -0.72 + Math.cos(a) * r * 0.95 + 0.42 * u * u]; };
  const N = 46;
  for (let i = 0; i < N; i++) {
    const [a, b] = [chute(i / N), chute((i + 1.2) / N)];
    const flatway: Vec3 = [b[0] - a[0], 0, b[2] - a[2]];
    const l = Math.hypot(flatway[0], flatway[2]) || 1;
    const across: Vec3 = [flatway[2] / l, 0, -flatway[0] / l];
    for (let j = -5; j <= 5; j++) {
      const v = j / 5;
      const lift = 0.1 * v * v;
      for (const f of [-1, 1]) scene.disc({ at: [a[0] + across[0] * v * 0.15, a[1] + lift, a[2] + across[2] * v * 0.15], faces: [-across[0] * v * 0.9 * f, 0.7 * f, -across[2] * v * 0.9 * f], r: 0.032, mat: f > 0 ? (Math.abs(v) > 0.85 ? white : yellow) : orange, tone: f > 0 ? 1 : 0.9 });
    }
    if (i % 9 === 4) scene.add(pole([a[0], 0, a[2]], [a[0], a[1] - 0.02, a[2]], 0.026), white);
  }
  const start = chute(0);
  scene.add(box(start[0] - 0.02, start[1] - 0.06, start[2] - 0.3, 0.24, 0.03, 0.24, 0.01), { mat: orange, tone: 1 });
  scene.add(together(...[-0.22, 0.18].flatMap((x) => [-0.5, -0.1].map((z) => pole([start[0] + x, 0, start[2] + z], [start[0] + x, start[1] + 0.3, start[2] + z], 0.026)))), white);
  scene.add(together(...[-0.2, 0.16].map((x) => pole([start[0] + x, 0.02, start[2] - 1.0], [start[0] + x, start[1] - 0.03, start[2] - 0.52], 0.02)), ...Array.from({ length: 9 }, (_, i) => pole([start[0] - 0.2, 0.12 + i * 0.14, start[2] - 0.96 + i * 0.049], [start[0] + 0.16, 0.12 + i * 0.14, start[2] - 0.96 + i * 0.049], 0.017))), metal);
  scene.add(cone(start[0] - 0.02, start[1] + 0.42, start[2] - 0.3, 0.38, 0.02, 0.13), (x, _y, z) => (fract((Math.atan2(z - start[2] + 0.3, x - start[0] + 0.02) / 6.2832) * 8) < 0.5 ? red : white));

  // ── the diving board, with somebody about to jump ──
  const B: Vec3 = [1.98, 0, 0.42];
  scene.add(together(box(B[0] + 0.24, 0.3, B[2], 0.12, 0.3, 0.16, 0.02), box(B[0] + 0.05, 0.3, B[2], 0.03, 0.29, 0.13, 0.01)), { mat: white, tone: 1 });
  const board = scene.part({ pivot: [B[0] + 0.2, 0.63, B[2]], axis: [0, 0, 1] });
  scene.add(box(B[0] - 0.12, 0.63, B[2], 0.5, 0.018, 0.12, 0.008), (_x, _y, z, _nx, ny) => ({ mat: blue, tone: ny > 0.5 && Math.abs(z - B[2]) < 0.05 ? 1.35 : 0.95 }), { part: board });
  const skin = kit.mat("skin", { surface: "roof", gain: 0.95, grain: 0.04 });
  const swimmer = (suit: number, up: boolean): Thing =>
    new Thing()
      .add(melted(0.025, capsule([-0.035, 0.03, 0], [-0.035, 0.2, 0], 0.029), capsule([0.035, 0.03, 0], [0.035, 0.2, 0], 0.029), box(0, 0.28, 0, 0.062, 0.09, 0.038, 0.025), sphere(0, 0.36, 0, 0.042), ...(up ? [capsule([-0.07, 0.35, 0], [-0.03, 0.56, 0.03], 0.021), capsule([0.07, 0.35, 0], [0.03, 0.56, 0.03], 0.021)] : [capsule([-0.075, 0.34, 0], [-0.13, 0.2, 0.03], 0.021), capsule([0.075, 0.34, 0], [0.13, 0.2, 0.03], 0.021)])), (_x, y) => (y > 0.15 && y < 0.25 ? suit : skin))
      .add(sphere(0, 0.455, 0.005, 0.058), (_x, y, z) => (y > 0.47 || z < -0.02 ? { mat: suit, tone: 1.1 } : skin));
  const J: Vec3 = [B[0] - 0.52, 0.65, B[2]];
  const diver = scene.part({ pivot: [J[0], J[1] + 0.25, J[2]], axis: [0, 0, 1] });
  scene.put(swimmer(red, true), J, { yaw: -Math.PI / 2, size: 1.1, part: diver });

  // ── things that float ──
  const bob = (at: Vec3, start: number) => scene.part({ pivot: at, swing: 0.16, move: [0.05, 0.016, 0.03], beats: 2, start });
  const F: Vec3 = [0.42, wet, 0.86];
  // The flamingo comes over the water to whoever points, and a rubber duck comes after it.
  const drifts = scene.follower({ home: F, front: [Math.sin(0.9), 0, Math.cos(0.9)], from: [0.02, wet, 0.72], to: [1.3, wet, 1.0], speed: 0.55, strolls: 21 });
  const flamingo = scene.part({ pivot: F, swing: 0.14, move: [0, 0.016, 0], beats: 3, with: { who: drifts } });
  scene.put(new Thing().add(ring(0, 0.05, 0, 0.2, 0.085), pink).add(melted(0.04, capsule([0, 0.08, 0.2], [0, 0.32, 0.27], 0.042), capsule([0, 0.32, 0.27], [0, 0.42, 0.2], 0.04), sphere(0, 0.42, 0.24, 0.056), capsule([0, 0.41, 0.28], [0, 0.35, 0.34], 0.024)), (_x, y, z) => (z > 0.31 && y < 0.375 ? kit.mat("black") : z > 0.29 ? white : pink)).add(together(sphere(-0.048, 0.435, 0.255, 0.014), sphere(0.048, 0.435, 0.255, 0.014)), kit.mat("black"), { shadow: false }).add(together(ellipsoid(-0.24, 0.1, -0.06, 0.05, 0.07, 0.13), ellipsoid(0.24, 0.1, -0.06, 0.05, 0.07, 0.13)), { mat: pink, tone: 1.25 }), F, { yaw: 0.9, size: 1.1, part: flamingo });
  const G: Vec3 = [-0.55, wet, 0.95];
  const doughnut = bob(G, 1.6);
  scene.put(new Thing().add(ring(0, 0.05, 0, 0.17, 0.08), (x, y, z) => (y > 0.055 ? (shadeOf(Math.floor(x / 0.042), Math.floor(z / 0.042)) > 0.8 ? yellow : { mat: kit.mat("dark"), tone: 1.15 }) : { mat: kit.mat("sand"), tone: 1 })), G, { part: doughnut });
  const L: Vec3 = [-0.12, wet, 0.18];
  const lilo = bob(L, 3);
  scene.put(new Thing().add(box(0, 0.04, 0, 0.17, 0.03, 0.4, 0.028), (x, _y, z) => (z < -0.28 ? white : fract((x + 1) / 0.085) < 0.5 ? kit.mat("leaf") : white)).add(melted(0.03, capsule([-0.04, 0.1, 0.32], [-0.04, 0.1, 0.05], 0.03), capsule([0.04, 0.1, 0.32], [0.04, 0.1, 0.05], 0.03), box(0, 0.105, -0.06, 0.062, 0.036, 0.09, 0.03), capsule([-0.07, 0.1, -0.12], [-0.13, 0.13, -0.26], 0.02), capsule([0.07, 0.1, -0.12], [0.13, 0.13, -0.26], 0.02)), (_x, _y, z) => (z > -0.03 && z < 0.08 ? blue : skin)).add(sphere(0, 0.13, -0.24, 0.056), (_x, y, z) => (y > 0.155 && z > -0.26 ? kit.mat("black") : z < -0.25 ? { mat: kit.mat("dark"), tone: 1 } : skin)), L, { yaw: 1.25, size: 1.05, part: lilo });
  const O: Vec3 = [1.1, 0.075, 0.1];
  const ball = scene.part({ pivot: O, axis: [0.5, 0.2, 1], move: [0.04, 0.012, 0.05], beats: 3 });
  scene.add(sphere(...O, 0.115), (x, y, z) => { const s = Math.floor(((Math.atan2(z - O[2], x - O[0]) + Math.PI) / 6.2832) * 6); return Math.abs(y - O[1]) > 0.1 ? white : [red, white, blue, white, yellow, white][s % 6]; }, { part: ball });
  const Q: Vec3 = [0.95, wet, 0.98];
  const duck = scene.part({ pivot: Q, swing: 0.14, move: [0, 0.012, 0], beats: 6, start: 1, with: { who: scene.follower({ home: Q, front: [Math.sin(-0.5), 0, Math.cos(-0.5)], after: { who: drifts, gap: 0.4 } }) } });
  scene.put(new Thing().add(melted(0.03, ellipsoid(0, 0.05, 0, 0.075, 0.06, 0.1), sphere(0, 0.14, 0.055, 0.052), capsule([0, 0.08, -0.08], [0, 0.11, -0.12], 0.02)), yellow).add(ellipsoid(0, 0.135, 0.115, 0.024, 0.012, 0.024), orange).add(together(sphere(-0.03, 0.16, 0.093, 0.011), sphere(0.03, 0.16, 0.093, 0.011)), kit.mat("black"), { shadow: false }), Q, { yaw: -0.5, size: 1.15, part: duck });

  // ── the bar: bamboo, a straw roof, bottles, stools ──
  const H: Vec3 = [0.85, 0, -1.3];
  scene.put(
    new Thing()
      .add(together(...[-0.62, 0.62].flatMap((x) => [-0.26, 0.3].map((z) => pole([x, 0, z], [x, 0.98, z], 0.03)))), wood)
      .add(box(0, 0.19, 0.28, 0.6, 0.19, 0.05, 0.01), (x, _y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && fract((x + 9) / 0.085) < 0.16 ? kit.mat("dark") : wood, tone: 1.05 }))
      .add(box(0, 0.4, 0.29, 0.68, 0.022, 0.12, 0.01), { mat: wood, tone: 1.25 })
      .add(shape((x, y, z) => { const u = clamp((y - 0.92) / 0.5, 0, 1); return Math.max(Math.abs(x) - mix(0.86, 0.3, u), Math.abs(z) - mix(0.52, 0.05, u), 0.9 - y, y - 1.42) * 0.7 + 0.018 * noise(x * 14, y * 6, z * 14); }, [0, 1.15, 0], 1.0), (x, y, z) => ({ mat: kit.mat("straw", { surface: "light", gain: 0.72, grain: 0.22 }), tone: 0.86 + 0.24 * Math.sin((x + z) * 46) * 0.5 + (fract(y / 0.13) < 0.25 ? -0.2 : 0.06) }))
      .add(together(box(0, 0.62, -0.24, 0.5, 0.015, 0.06), box(0, 0.8, -0.24, 0.5, 0.015, 0.06)), wood)
      .add(together(...Array.from({ length: 11 }, (_, i) => cylinder(-0.44 + i * 0.088, 0.69, -0.24, 0.024, 0.055, 0.01))), (x) => [red, kit.mat("leaf"), yellow, blue, pink][Math.floor(shadeOf(Math.floor((x + 1) / 0.088), 3) * 5)])
      .add(together(...[-0.38, -0.12, 0.2].map((x) => cone(x, 0.46, 0.3, 0.018, 0.034, 0.04))), (x) => (x < -0.25 ? orange : x < 0 ? pink : kit.mat("leaf")))
      .with(person(kit, { coat: "leaf", legs: "white", hat: "straw", hatMat: "sand", wave: true }), [0.36, 0.08, 0], 0.1, 1.15),
    H,
    { yaw: -0.08 }
  );
  for (const x of [-0.35, 0, 0.35]) scene.put(new Thing().add(pole([0, 0, 0], [0, 0.24, 0], 0.018), metal).add(cylinder(0, 0.255, 0, 0.075, 0.022, 0.01), red), [H[0] + x, 0, H[2] + 0.56]);
  const cup: Vec3 = [H[0] - 0.12, 0.5, H[2] + 0.3];

  // ── loungers under parasols, palms, a cart with ice ──
  const lounger = (cloth: number): Thing => new Thing().add(together(box(0, 0.13, 0.08, 0.14, 0.018, 0.26, 0.01), tipped(box(0, 0.13, -0.32, 0.14, 0.018, 0.17, 0.01), [0, 0.13, -0.17], [1, 0, 0], 0.65)), (_x, _y, z) => (fract((z + 2) / 0.12) < 0.5 ? cloth : white)).add(together(...[-0.12, 0.12].flatMap((x) => [-0.12, 0.28].map((z) => pole([x, 0, z], [x, 0.13, z], 0.013)))), wood);
  const parasol = (a: number): Thing => new Thing().add(pole([0, 0, 0], [0.05, 0.82, 0], 0.016), white).add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(x - 0.05, (y - 0.4) * 1.05, z) - 0.47) - 0.02, 0.66 - y), [0.05, 0.75, 0], 0.5), (x, _y, z) => (fract((Math.atan2(z, x - 0.05) / 6.2832) * 6) < 0.5 ? a : white)).add(sphere(0.05, 0.88, 0, 0.028), a);
  for (const [x, z, yaw, cloth] of [[-2.35, 0.55, 1.35, blue], [-2.35, 1.1, 1.35, orange], [2.4, 1.35, -1.1, pink]] as const) scene.put(lounger(cloth), [x, 0, z], { yaw, size: 1.05 });
  scene.put(parasol(red), [-2.5, 0, 0.84]);
  scene.put(parasol(blue), [2.5, 0, 1.74]);
  const nap = scene.part({ pivot: [-2.36, 0.17, 0.55], move: [0, 0.01, 0], beats: 3 });
  scene.put(kit.cat("ginger", { curled: true }), [-2.32, 0.15, 0.55], { yaw: 0.6, part: nap });
  for (const [x, z, h, lean] of [[-0.45, -1.7, 1.75, -0.3], [2.4, -1.65, 1.95, -0.45], [-2.45, -1.72, 1.4, 0.25]]) scene.put(kit.palm(h, { lean }), [x, 0, z], { yaw: x });
  for (const [x, z] of [[-1.15, -1.75], [0.05, -1.82], [1.75, -1.8]]) scene.put(kit.bush(0.17, "leaf", { dots: x < 0 ? "bloom" : "cloth", dotCount: 12 }), [x, 0.02, z]);
  const C: Vec3 = [-0.62, 0, -0.75];
  const cart = scene.part({ pivot: C, axis: [0, 0, 1], near: { reach: 0.36, at: [C[0], 0.3, C[2]], turn: 0.06 } });
  scene.put(new Thing().add(box(0, 0.24, 0, 0.23, 0.13, 0.13, 0.02), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && flat(x, (y - 0.26) * 0.8) < 0.06 ? pink : y > 0.33 ? blue : white)).add(together(...[-0.12, 0.12].map((z) => tipped(cylinder(-0.08, 0.1, z, 0.09, 0.016), [-0.08, 0.1, z], [1, 0, 0], Math.PI / 2))), kit.mat("black")).add(pole([0.05, 0.36, 0], [0.05, 0.78, 0], 0.013), white).add(cone(0.05, 0.8, 0, 0.27, 0.02, 0.075), (x, _y, z) => (fract((Math.atan2(z, x - 0.05) / 6.2832) * 6) < 0.5 ? pink : white)).add(pole([0.22, 0.32, 0], [0.38, 0.38, 0], 0.014), metal), C, { yaw: 0.25, size: 1.1, part: cart });
  // A cone as tall as the cart waits inside it.
  const cone99 = scene.part({ pivot: [C[0] - 0.1, 0.3, C[2] + 0.02] });
  scene.put(new Thing().add(cone(0, -0.03, 0, 0.012, 0.062, 0.09), (x, y, z) => ({ mat: kit.mat("waffle", { surface: "light", gain: 0.8, glow: 0.4 }), tone: fract((x + y) / 0.035) < 0.3 || fract((z - y) / 0.035) < 0.3 ? 0.75 : 1.05 })).add(together(sphere(0, 0.085, 0, 0.066), sphere(0, 0.155, 0, 0.05)), (_x, y) => (y > 0.13 ? kit.mat("vanilla", { surface: "snow", gain: 1.05, glow: 0.6 }) : kit.mat("scoop", { surface: "bloom", gain: 1.1, glow: 0.6 }))), [C[0] - 0.1, 0.27, C[2] + 0.02], { size: 1, part: cone99 });
  scene.put(person(kit, { coat: "bloom", legs: "white", hat: "straw", hatMat: "white" }), [1.62, 0, 1.48], { yaw: -0.7, size: 1.05, looks: 0.9 });
  for (let i = 0; i < 3; i++) scene.add(together(ellipsoid(1.32 + i * 0.16, 0.02, 1.62, 0.028, 0.016, 0.06), ellipsoid(1.39 + i * 0.16, 0.02, 1.64, 0.028, 0.016, 0.06)), [yellow, blue, red][i]);

  const drops = [kit.mat("splash"), white, kit.mat("splash")];
  const plunge = scene.burst({ at: [0.98, 0.02, 0.42], count: 190, mat: drops, r: 0.04, speed: 1.75, gravity: 3.6, seconds: 1.3, spread: 0.75, wide: 0.14 });
  const wake = scene.burst({ at: [chute(1)[0], 0.02, chute(1)[2]], count: 130, mat: drops, r: 0.036, speed: 1.45, gravity: 3.4, seconds: 1.1, spread: 0.9, wide: 0.14 });
  const chimes = scene.burst({ at: [C[0] - 0.1, 0.75, C[2] + 0.1], count: 30, mat: [kit.mat("note", { surface: "bloom", gain: 1.2, glow: 0.5, soft: true }), yellow], r: 0.032, speed: 0.6, gravity: -0.1, seconds: 1.7, spread: 0.8, light: [1, 1, 0, 0] });
  const fizz = scene.burst({ at: cup, count: 80, mat: [pink, yellow, white], r: 0.034, speed: 1.4, gravity: 1.9, seconds: 1.3, spread: 0.6, wide: 0.04 });
  const rider = scene.part({ pivot: start });
  scene.put(
    new Thing()
      .add(melted(0.025, capsule([-0.035, 0.03, 0], [-0.045, 0.05, 0.2], 0.028), capsule([0.035, 0.03, 0], [0.045, 0.05, 0.2], 0.028), box(0, 0.12, 0, 0.062, 0.1, 0.04, 0.025), capsule([-0.07, 0.2, 0], [-0.14, 0.34, 0.03], 0.022), capsule([0.07, 0.2, 0], [0.14, 0.34, 0.03], 0.022)), (_x, y, z) => (y < 0.1 && z < 0.09 ? yellow : skin))
      .add(sphere(0, 0.29, 0.005, 0.06), (_x, y, z) => (y > 0.31 || z < -0.02 ? { mat: yellow, tone: 1.1 } : skin)),
    [start[0], start[1] + 0.03, start[2]],
    { yaw: 1.22, size: 1.05, part: rider }
  );
  const out = chute(1);
  // The way down bends with the chute: four curves on top of a straight line come within a few cells of it.
  const round = [
    act.bow(rider, 2.28, [0.408, -0.045, -0.178]),
    act.bow(rider, 1.14, [-0.102, -0.006, 0.212]),
    act.bow(rider, 1.14, [-0.145, 0.016, -0.14], 1.14),
    act.bow(rider, 1.14, [0.213, -0.005, -0.061], 0.57),
  ];
  scene.spot("Dive off the board", [J[0] + 0.1, 0.9, J[2]], 0.42, act.swing(board, 1.4, { turn: 0.12 }), act.go(diver, 3.6, { move: [-0.55, -1.32, 0], turn: 2.6 }), act.hop(diver, 1.35, 0.62), act.burst(plunge, 1.05), act.burst(plunge, 1.3));
  scene.spot("Go down the slide", [start[0], start[1] + 0.2, start[2] - 0.15], 0.4, act.go(rider, 6, { move: [out[0] - start[0], out[1] - start[1], out[2] - start[2]], turn: 4.3 }), ...round, act.bow(rider, 1.4, [0.1, -0.5, 0.1], 2.28), act.burst(wake, 2.15), act.burst(wake, 2.45));
  scene.spot("Spin the flamingo", { who: drifts, at: [F[0], 0.2, F[2]] }, 0.3, act.spin(flamingo, 4, 2));
  scene.spot("Throw the beach ball", O, 0.22, act.hop(ball, 1.3, 1.05, { turn: 5 }), act.hop(ball, 0.8, 0.35, { after: 1.3 }));
  scene.spot("Ring for ice cream", [C[0], 0.45, C[2]], 0.32, act.swing(cart, 1, { turn: 0.08 }), act.burst(chimes), act.bow(cone99, 2.8, [-0.14, 0.4, 0.26], 0.2), act.burst(chimes, 0.9));
  scene.spot("Shake a cocktail", [cup[0], cup[1] + 0.1, cup[2]], 0.3, act.burst(fizz), act.burst(fizz, 0.4));
  return scene;
}
