import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crystal, person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, turned, uneven, without, type Vec3 } from "../shapes";

export function gemMine(): Scene {
  const scene = new Scene("gem-mine", "Gem mine", { rock: "#6A5A78", grass: "#5FAE62", wall: "#E8CFA8", roof: "#C2564A", wood: "#9C6438", water: "#38D0E0", light: "#FFC257", pine: "#2A6A5E", cloth: "#F0447E", bloom: "#B46CFF", metal: "#8894AC", snow: "#F2F0FF" });
  scene.about = "A hill cut open: a lift, a cart, a blocked tunnel and a lake that shines. Your pointer is the miners' torch.";
  scene.words = "mining miner gems cave underground gold elevator";
  scene.torch = 2.4;
  scene.view = { yaw: 0.24, pitch: 0.17, distance: 19.6, target: [0, 0.34, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("glass-amethyst", { stops: ["#0C0A20", "#171238", "#241B52", "#3B2C74", "#6A4C9C"], brightness: 0.9 });
  const kit = new Kit(scene, 1849);
  const [rock, soil, grass, wood, dark, iron, steel, white, pink, violet, teal, gold] = [kit.mat("rock"), kit.mat("soil"), kit.mat("grass"), kit.mat("wood"), kit.mat("dark"), kit.mat("iron"), kit.mat("metal"), kit.mat("white"), kit.mat("gem pink", { surface: "cloth", gain: 1.1, glow: 0.4, group: 1 }), kit.mat("gem violet", { surface: "bloom", gain: 1.1, glow: 0.4, group: 1 }), kit.mat("gem teal", { surface: "water", gain: 1.0, glow: 0.4, group: 1 }), kit.mat("brass")];

  const within = kit.mat("within", { surface: "rock", gain: 1.0, glow: 0.24 });
  // ── the hill and its tunnels: the upper to the left, the middle to the right, the cave below ──
  const [W, D] = [2.34, 0.82];
  const top = (x: number, z: number) => 1.02 + 0.2 * Math.cos(x * 1.1 + 0.5) + 0.05 * noise(x * 2, 1, z * 2) - 0.12 * clamp((Math.abs(x) - 1.6) / 0.7, 0, 1);
  const [A, B, C] = [0.28, -0.34, -1.02];
  const SHAFT = 0.62;
  const tube = (x0: number, x1: number, floor: number, high: number, x: number, y: number, z: number) => Math.max(shape2(x, y, x0, x1, floor, high), -0.42 - z);
  function shape2(x: number, y: number, x0: number, x1: number, floor: number, high: number) {
    const roof = floor + high - 0.05 * Math.sin(x * 5) - 0.05 * noise(x * 3, floor * 7, 2);
    const ends = Math.max(x0 + 0.05 * noise(y * 6, floor, 1) - x, x - x1 - 0.05 * noise(y * 6, floor, 4));
    return Math.max(floor + 0.012 * noise(x * 8, 1, 1) - y, y - roof, ends);
  }
  const hollowed = (x: number, y: number, z: number) =>
    Math.min(
      tube(-2.06, 0.94, A, 0.47, x, y, z),
      tube(0.4, 2.12, B, 0.45, x, y, z),
      Math.max(ellipsoid(-0.86, C + 0.24, 0.35, 1.38, 0.72, 0.9).dist(x, y, z), C + 0.02 * noise(x * 5, 2, z * 5) - y),
      tube(-0.2, 0.94, C, 0.44, x, y, z),
      Math.max(Math.abs(x - SHAFT) - 0.23, Math.abs(z - 0.12) - 0.28, C - y)
    );
  const LAKE = (x: number, z: number) => flat((x + 1.02) / 1.0, (z - 0.42) / 0.62) - 1;
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x) - W - 0.03 * noise(y * 5, x, z * 3), Math.abs(z) - D, y - top(x, z), -1.36 - 0.05 * noise(x * 2, 1, z) - y), -hollowed(x, y, z)) * 0.7, [0, -0.1, 0], 3), (x, y, z, _nx, ny, nz) => {
    if (y > top(x, z) - 0.06 && ny > 0.4) return { mat: grass, tone: 0.98 + 0.2 * noise(x * 4, 1, z * 4) };
    if (y > top(x, z) - 0.17 - 0.05 * noise(x * 4, 2, z * 4)) return { mat: soil, tone: 1.3 };
    const cut = nz > 0.6 && z > D - 0.04;
    if (!cut) return Math.abs(x) < W - 0.05 && z > -D + 0.1 && y < 0.8 ? { mat: within, tone: (ny > 0.6 ? 1.25 : 0.95) + 0.16 * noise(x * 7, y * 7, z * 7) } : { mat: rock, tone: 0.95 + 0.14 * noise(x * 6, y * 6, z * 6) };
    // The cut shows the layers, and gems nobody has found yet.
    const layer = y + 0.12 * Math.sin(x * 1.1 + 0.6) + 0.06 * noise(x * 2, y * 2, 3);
    const gem = noise(x * 5.2 + 7, y * 5.2, 3.3);
    if (gem > 0.58 && y < 0.7) return { mat: [pink, violet, teal, gold][Math.floor(Math.abs(noise(Math.floor(x * 2), Math.floor(y * 2), 8)) * 7.9) % 4], tone: 1.15 };
    return { mat: fract(layer / 0.42) < 0.42 ? soil : rock, tone: (fract(layer / 0.42) < 0.42 ? 1.15 : 0.98) + 0.14 * noise(x * 8, y * 8, 2) };
  });
  const DZ = 0.36;
  const shiny = kit.mat("shiny", { surface: "metal", gain: 1.1, glow: 0.4 });

  // ── props, rails and lamps in the tunnels ──
  for (const [x, floor, high] of [[-1.42, A, 0.42], [-0.66, A, 0.42], [-0.1, A, 0.42], [1.16, B, 0.4], [1.72, B, 0.4], [0.22, C, 0.38]] as const) for (const z of [-0.2, 0.66]) scene.add(together(pole([x, floor - 0.02, z], [x, floor + high, z], 0.03), ...(z > 0 ? [] : [])), { mat: wood, tone: 0.9 });
  for (const [x, floor, high] of [[-1.42, A, 0.42], [-0.66, A, 0.42], [-0.1, A, 0.42], [1.16, B, 0.4], [1.72, B, 0.4], [0.22, C, 0.38]] as const) scene.add(box(x, floor + high, 0.23, 0.035, 0.028, 0.5, 0.006), { mat: wood, tone: 1.1 });
  for (const [x0, x1, floor] of [[-2.0, 0.36, A], [0.9, 1.5, B]] as const) {
    for (const z of [DZ - 0.09, DZ + 0.09]) scene.add(box((x0 + x1) / 2, floor + 0.035, z, (x1 - x0) / 2, 0.014, 0.014), steel);
    for (let x = x0 + 0.05; x < x1; x += 0.2) scene.add(box(x, floor + 0.012, DZ, 0.036, 0.014, 0.15), { mat: dark, tone: 1.2 });
  }
  const lantern = (x: number, floor: number, high: number) => {
    scene.add(together(pole([x, floor + high, 0.4], [x, floor + high - 0.06, 0.4], 0.01), cylinder(x, floor + high - 0.065, 0.4, 0.036, 0.01)), iron);
    scene.add(sphere(x, floor + high - 0.105, 0.4, 0.036), kit.mat("lit"), { shadow: false });
    scene.lamp([x, floor + high - 0.12, 0.42], { reach: 1.25, power: 1.7, halo: 0.35 });
  };
  lantern(-1.2, A, 0.46);
  lantern(-0.36, A, 0.46);
  lantern(1.44, B, 0.44);

  // ── the tower over the shaft: a wheel, a rope and a cage ──
  const G = top(SHAFT, 0.1);
  scene.add(together(...[-1, 1].flatMap((s) => [pole([SHAFT + s * 0.36, G - 0.05, -0.14], [SHAFT + s * 0.09, G + 0.86, 0.06], 0.032), pole([SHAFT + s * 0.36, G - 0.05, 0.38], [SHAFT + s * 0.09, G + 0.86, 0.18], 0.032)]), box(SHAFT, G + 0.42, 0.12, 0.25, 0.022, 0.19, 0.005), box(SHAFT, G + 0.84, 0.12, 0.17, 0.026, 0.14, 0.005)), { mat: wood, tone: 1 });
  const hub: Vec3 = [SHAFT, G + 1.0, 0.12];
  const wheel = scene.part({ pivot: hub, axis: [0, 0, 1] });
  scene.add(together(tipped(ring(...hub, 0.2, 0.026), hub, [1, 0, 0], Math.PI / 2), ...[0, 1, 2].map((i) => { const a = i * 1.047; return pole([hub[0] - Math.cos(a) * 0.19, hub[1] - Math.sin(a) * 0.19, hub[2]], [hub[0] + Math.cos(a) * 0.19, hub[1] + Math.sin(a) * 0.19, hub[2]], 0.014); }), tipped(cylinder(...hub, 0.05, 0.05), hub, [1, 0, 0], Math.PI / 2)), (x, y) => ({ mat: flat(x - hub[0], y - hub[1]) > 0.16 ? kit.mat("roof") : iron, tone: 1.1 }), { part: wheel });
  for (let y = C + 0.45; y < G + 0.98; y += 0.024) scene.disc({ at: [SHAFT, y, 0.32], faces: [0, 0, 1], r: 0.014, mat: dark, tone: 1.4 });
  const cage = scene.part({ pivot: [SHAFT, A + 0.2, 0.12], axis: [0, 0, 1], shown: [0, 0, 0.4] });
  const [red, blue] = [kit.mat("coat red", { surface: "cloth", gain: 1.05, glow: 0.4 }), kit.mat("coat blue", { surface: "water", gain: 1, glow: 0.4 })];
  scene.add(together(box(SHAFT, A + 0.025, 0.12, 0.185, 0.02, 0.2, 0.004), box(SHAFT, A + 0.45, 0.12, 0.185, 0.018, 0.2, 0.004), ...[-1, 1].flatMap((s) => [pole([SHAFT + s * 0.17, A, 0.3], [SHAFT + s * 0.17, A + 0.45, 0.3], 0.016), pole([SHAFT + s * 0.17, A, -0.06], [SHAFT + s * 0.17, A + 0.45, -0.06], 0.016)]), box(SHAFT, A + 0.14, 0.31, 0.17, 0.014, 0.012)), { mat: steel, tone: 1.5 }, { part: cage });
  const miner = (coat: "cloth" | "water", o: { wave?: boolean } = {}) =>
    person(kit, { coat: coat === "cloth" ? red : blue, legs: "dark", skin: kit.mat("skin", { surface: "wall", gain: 1, glow: 0.4 }), hat: "none", ...o })
      .add(ellipsoid(0, 0.405, 0, 0.066, 0.04, 0.066), kit.mat("helmet", { surface: "light", gain: 0.95, glow: 0.4 }))
      .add(sphere(0, 0.415, 0.062, 0.02), white);
  scene.put(miner("cloth", { wave: true }), [SHAFT, A + 0.045, 0.12], { yaw: 0.2, size: 0.86, part: cage });

  // ── the upper tunnel: a cart, a miner at the wall, a canary ──
  const K: Vec3 = [-1.1, A + 0.04, DZ];
  const cart = scene.part({ pivot: [K[0], K[1] + 0.1, K[2]], axis: [0, 0, 1] });
  scene.add(without(shape((x, y, z) => { const v = clamp((y - K[1] - 0.05) / 0.17, 0, 1); return Math.max(Math.abs(x - K[0]) - 0.13 - 0.05 * v, Math.abs(z - K[2]) - 0.09 - 0.02 * v, K[1] + 0.05 - y, y - K[1] - 0.22) * 0.8; }, [K[0], K[1] + 0.13, K[2]], 0.26), box(K[0], K[1] + 0.2, K[2], 0.145, 0.07, 0.085)), { mat: shiny, tone: 1 }, { part: cart });
  for (const [i, [x, z, m]] of [[-0.08, 0.02, pink], [0.02, -0.03, teal], [0.09, 0.03, violet], [-0.02, 0.05, gold], [0.05, 0.04, pink]].entries()) scene.add(turned(uneven(sphere(K[0] + x, K[1] + 0.24 + 0.03 * (i % 2), K[2] + z, 0.066), 0.02, 16, i), 0, 0, 0), m, { part: cart });
  const wheels = [-0.1, 0.1].map((x) => {
    const c: Vec3 = [K[0] + x, K[1] + 0.045, K[2]];
    const part = scene.part({ pivot: c, axis: [0, 0, 1] });
    for (const z of [-0.09, 0.09]) scene.add(tipped(cylinder(c[0], c[1], c[2] + z, 0.05, 0.016), [c[0], c[1], c[2] + z], [1, 0, 0], Math.PI / 2), (px, py) => ({ mat: steel, tone: Math.abs(Math.sin(Math.atan2(py - c[1], px - c[0]) * 2)) < 0.4 ? 0.7 : 1.15 }), { part });
    return part;
  });
  const M: Vec3 = [-1.74, A + 0.02, 0.42];
  scene.put(miner("water"), M, { yaw: -1.4, size: 0.86 });
  const SWING: Vec3 = [M[0] + 0.02, M[1] + 0.24, M[2] + 0.06];
  const pick = scene.part({ pivot: SWING, axis: [0, 0, 1] });
  scene.add(pole([SWING[0], SWING[1], SWING[2]], [SWING[0] - 0.06, SWING[1] + 0.2, SWING[2]], 0.017), { mat: wood, tone: 1.7 }, { part: pick });
  scene.add(melted(0.01, capsule([SWING[0] - 0.06, SWING[1] + 0.2, SWING[2]], [SWING[0] - 0.17, SWING[1] + 0.13, SWING[2]], 0.017), capsule([SWING[0] - 0.06, SWING[1] + 0.2, SWING[2]], [SWING[0] + 0.05, SWING[1] + 0.2, SWING[2]], 0.022)), { mat: shiny, tone: 1.3 }, { part: pick });
  for (const [i, [y, m]] of [[0.12, teal], [0.24, pink], [0.34, teal]].entries()) scene.put(crystal(kit, 0.17, 0.034, m, { lean: [0.9, 0.3] }), [-2.08, A + y, 0.36 + i * 0.07], {});
  const BIRD: Vec3 = [0.16, A + 0.23, 0.58];
  scene.add(together(pole([BIRD[0], A + 0.46, BIRD[2]], [BIRD[0], A + 0.34, BIRD[2]], 0.008), cylinder(BIRD[0], BIRD[1] - 0.12, BIRD[2], 0.11, 0.014), ...[0.37, 2.29, 3.42, 5.5].map((a) => pole([BIRD[0] + Math.cos(a) * 0.1, BIRD[1] - 0.11, BIRD[2] + Math.sin(a) * 0.1], [BIRD[0] + Math.cos(a) * 0.08, BIRD[1] + 0.1, BIRD[2] + Math.sin(a) * 0.08], 0.008)), tipped(ring(BIRD[0], BIRD[1] + 0.1, BIRD[2], 0.08, 0.012), BIRD, [1, 0, 0], 0), sphere(BIRD[0], BIRD[1] + 0.13, BIRD[2], 0.03)), { mat: gold, tone: 1.1 });
  const canary = scene.part({ pivot: [BIRD[0], BIRD[1] - 0.05, BIRD[2]], axis: [0, 1, 0], swing: 0.4, beats: 2 });
  scene.put(kit.bird(kit.mat("canary", { surface: "light", gain: 1.05, glow: 0.6 }), "brass", "bloom"), [BIRD[0], BIRD[1] - 0.1, BIRD[2]], { yaw: 0.8, size: 0.85, part: canary });

  // ── the middle tunnel: a plunger, and rocks in front of something large ──
  const T: Vec3 = [1.06, B + 0.01, 0.48];
  scene.put(miner("cloth"), [T[0] - 0.16, T[1], T[2] - 0.04], { yaw: 1.2, size: 0.86 });
  scene.add(box(T[0] + 0.04, T[1] + 0.07, T[2] + 0.06, 0.06, 0.07, 0.05, 0.008), { mat: kit.mat("roof"), tone: 1.1 });
  const plunger = scene.part({ pivot: [T[0] + 0.04, T[1] + 0.2, T[2] + 0.06], axis: [0, 0, 1] });
  scene.add(together(pole([T[0] + 0.04, T[1] + 0.12, T[2] + 0.06], [T[0] + 0.04, T[1] + 0.24, T[2] + 0.06], 0.012), pole([T[0] - 0.02, T[1] + 0.245, T[2] + 0.06], [T[0] + 0.1, T[1] + 0.245, T[2] + 0.06], 0.014)), steel, { part: plunger });
  const X: Vec3 = [1.92, B + 0.02, 0.3];
  const big = kit.mat("great gem", { surface: "cloth", gain: 1.15, glow: 0.72, group: 1 });
  scene.put(crystal(kit, 0.42, 0.11, big), X, { yaw: 0.3 });
  for (const [x, z, h, lx] of [[-0.14, 0.06, 0.26, -0.4], [0.13, 0.08, 0.24, 0.4], [0.02, 0.16, 0.2, 0.1]] as const) scene.put(crystal(kit, h, 0.05, big, { lean: [lx, 0.1] }), [X[0] + x, X[1], X[2] + z]);
  scene.lamp([X[0], X[1] + 0.22, X[2] + 0.34], { reach: 0.7, power: 0.4, group: 1, halo: 0.25 });
  const rubble = [0, 1].map((k) => {
    const part = scene.part({ pivot: [X[0], X[1], X[2]], axis: [0, 0, 1] });
    for (const [i, [x, y, r]] of ([[[-0.2, 0.08, 0.12], [0.06, 0.1, 0.13], [-0.06, 0.33, 0.11]], [[-0.08, 0.2, 0.12], [0.16, 0.26, 0.12], [0.2, 0.06, 0.1]]] as [number, number, number][][])[k].entries()) scene.add(uneven(ellipsoid(X[0] + x, X[1] + y, 0.7, r * 1.08, r * 0.96, r * 0.7), 0.03, 9, i + k * 5), (px, py, pz) => ({ mat: kit.mat("stone"), tone: 1.0 + 0.2 * noise(px * 9, py * 9, pz * 9) }), { part });
    return part;
  });

  // ── the cave: a lake that shines, crystals, a rowing boat, bats ──
  const shine = kit.mat("lake", { surface: "water", gain: 0.92, glow: 0.5, group: 1 });
  scene.add(shape((x, y, z) => Math.max(LAKE(x, z), Math.abs(y - C - 0.05) - 0.02, z - D + 0.02, hollowed(x, y + 0.06, z) - 0.06), [-1.02, C + 0.05, 0.4], 1.15), (x, _y, z) => ({ mat: shine, tone: 0.8 + 0.2 * noise(x * 4, 1, z * 4) + (LAKE(x, z) > -0.1 ? 0.35 : 0) }), { moves: DISC.glint, shadow: false });
  for (const [x, z, h, lx, m] of [[-1.92, 0.3, 0.42, 0.3, teal], [-1.7, 0.02, 0.5, 0.14, violet], [-1.36, -0.2, 0.62, 0.12, pink], [-1.1, -0.28, 0.46, 0.3, teal], [-0.92, -0.3, 0.6, -0.08, violet], [-0.38, -0.22, 0.56, -0.18, teal], [-0.16, -0.06, 0.4, -0.38, pink], [-0.6, -0.32, 0.36, 0.1, pink], [-2.02, 0.56, 0.24, 0.4, pink], [0.0, 0.5, 0.3, -0.35, violet]] as const) scene.put(crystal(kit, h, 0.055 + h * 0.1, m, { lean: [lx, 0.12] }), [x, C, z]);
  for (const [x, y, z, h] of [[-1.62, -0.24, 0.3, 0.24], [-1.16, -0.12, 0.4, 0.3], [-0.5, -0.16, 0.3, 0.26], [-0.16, -0.3, 0.42, 0.18]] as const) scene.add(tipped(shape((px, py, pz) => Math.max(flat(px - x, pz - z) - 0.05 * clamp((py - y + h) / h, 0, 1), y - h - py, py - y - 0.08) * 0.8, [x, y - h / 2, z], h), [x, y, z], [0, 0, 1], 0), { mat: rock, tone: 1.1 });
  scene.lamp([-0.96, C + 0.34, 0.42], { reach: 0.6, power: 0.4 });
  const V: Vec3 = [-0.7, C + 0.06, 0.42];
  const boat = scene.part({ pivot: V, axis: [0, 0, 1], swing: 0.03, move: [0, 0.01, 0], beats: 3 });
  scene.put(kit.boat(0.68, { hull: "wood", stripe: "roof", oars: true }), V, { yaw: -Math.PI / 2, part: boat });
  scene.put(miner("cloth"), [V[0] + 0.05, V[1] + 0.02, V[2]], { yaw: -1.2, size: 0.78, part: boat });
  scene.add(together(pole([V[0] - 0.27, V[1] + 0.04, V[2]], [V[0] - 0.31, V[1] + 0.3, V[2]], 0.012)), dark, { part: boat });
  scene.add(sphere(V[0] - 0.31, V[1] + 0.29, V[2], 0.04), kit.mat("lit"), { part: boat, shadow: false });
  const bats = scene.part({ pivot: [-0.94, C + 0.66, 0.4], axis: [0, 1, 0], swing: 0.12, beats: 2 });
  const bat = kit.mat("bat", { surface: "wood", gain: 0.6, glow: 0.3 });
  for (const [a, y] of [[0.3, 0.02], [1.3, 0.05], [2.9, 0.0], [4.0, 0.06], [5.2, -0.03]] as const) {
    const [x, z] = [-0.94 + Math.sin(a) * 0.6, 0.4 + Math.cos(a) * 0.3];
    scene.put(new Thing().add(ellipsoid(0, 0, 0, 0.032, 0.045, 0.032), bat).add(together(...[-1, 1].flatMap((s) => [ellipsoid(s * 0.07, 0.024, 0, 0.05, 0.03, 0.014), ellipsoid(s * 0.13, 0.006, 0, 0.04, 0.036, 0.013), sphere(s * 0.018, 0.045, 0.004, 0.014)])), { mat: bat, tone: 1.2 }), [x, C + 0.66 + y, z], { yaw: a * 0.2, part: bats });
  }

  // ── on top: a hut, pines, a heap of what came up ──
  const H: Vec3 = [-0.72, top(-0.72, -0.1) - 0.03, -0.12];
  scene.put(kit.house({ w: 0.4, d: 0.28, h: 0.36, roof: 0.24, eave: 0.09, walls: "planks", door: 0.12, windows: [["front", -0.17, 0.22, 0.08, 0.07]], chimney: { x: -0.2, z: -0.08 } }), H, { yaw: 0.12 });
  for (const [x, z, h, r] of [[-1.7, -0.3, 0.95, 0.32], [-2.02, 0.1, 0.72, 0.26], [-1.42, 0.32, 0.55, 0.2], [1.72, -0.4, 0.9, 0.3], [2.05, -0.1, 0.66, 0.24]] as const) scene.put(kit.pine(h, r), [x, top(x, z), z]);
  scene.add(uneven(ellipsoid(1.42, top(1.42, 0.35), 0.34, 0.3, 0.16, 0.22), 0.06, 9, 3), (x, y, z) => ({ mat: noise(x * 9, y * 9, z * 9) > 0.42 ? [pink, teal, violet][Math.floor(fract(x * 7) * 3)] : kit.mat("stone"), tone: 1 }));
  kit.tufts(200, [2.25, 0.78], top, (x, z) => Math.abs(x - SHAFT) > 0.5 && Math.abs(x + 0.72) > 0.45 && Math.abs(z) < 0.8, { mat: "grass", flowers: ["bloom", "white"], often: 0.16 });
  void upright;

  const spark = scene.burst({ at: [-1.95, A + 0.2, 0.5], count: 50, mat: [kit.mat("glow"), teal, pink], r: 0.018, speed: 1.2, gravity: 1.6, seconds: 0.9, spread: 0.8, wide: 0.05, way: [0.8, 0.6, 0.5], light: [1, 1, 0.6, 0] });
  const boom = scene.burst({ at: [X[0] - 0.02, X[1] + 0.2, 0.74], count: 170, mat: [kit.mat("glow"), kit.mat("smoke"), kit.mat("stone"), kit.mat("smoke")], r: 0.055, speed: 0.9, gravity: 0.9, seconds: 1.3, spread: 1.0, wide: 0.16, way: [-0.2, 0.35, 1], light: [1, 1, 0.4, 0] });
  const ripple = scene.burst({ at: [V[0] - 0.1, V[1] + 0.02, V[2] + 0.14], count: 50, mat: kit.mat("splash"), r: 0.02, speed: 0.5, gravity: 1.8, seconds: 0.8, spread: 1.2, wide: 0.16, light: [1, 0.8, 0, 0.6] });
  const song = scene.burst({ at: [BIRD[0], BIRD[1] + 0.06, BIRD[2] + 0.1], count: 26, mat: [gold, white], r: 0.022, speed: 0.5, gravity: -0.1, seconds: 1.5, spread: 0.9, wide: 0.05, way: [0.1, 0.6, 1], light: [1, 1, 0.5, 0] });

  const DOWN = 8;
  scene.spot("Send the lift down", [SHAFT, A + 0.24, 0.3], 0.27, act.go(cage, DOWN, { move: [0, C - A, 0] }), act.spin(wheel, DOWN * 0.38, 3), act.spin(wheel, DOWN * 0.38, -3, { after: DOWN * 0.62 }));
  scene.spot("Push the mine cart", [K[0] + 0.02, K[1] + 0.14, K[2]], 0.26, act.go(cart, 6, { move: [1.18, 0, 0] }), ...wheels.flatMap((w) => [act.go(w, 6, { move: [1.18, 0, 0] }), act.spin(w, 6 * 0.38, -4), act.spin(w, 6 * 0.38, 4, { after: 6 * 0.62 })]), act.swing(cart, 1.2, { turn: 0.16, after: 2.2 }));
  scene.spot("Swing the pickaxe", [M[0] - 0.08, M[1] + 0.32, M[2]], 0.24, ...[0, 0.7, 1.4].flatMap((t) => [act.hop(pick, 0.6, 0, { turn: 1.1, after: t }), act.burst(spark, t + 0.3)]));
  scene.spot("Blast the rock away", [T[0] + 0.05, T[1] + 0.18, T[2] + 0.06], 0.26, act.go(plunger, 1.6, { move: [0, -0.09, 0] }), act.burst(boom, 0.7), act.flip(rubble[0], 1.0, { move: [-0.14, -0.62, 0.02], turn: 0.4, after: 0.8 }), act.flip(rubble[1], 1.0, { move: [0.04, -0.66, 0.02], turn: -0.5, after: 0.9 }));
  scene.spot("Row across the lake", [V[0], V[1] + 0.14, V[2]], 0.28, act.go(boat, 7, { move: [-0.82, 0, 0] }), act.burst(ripple, 0.5), act.burst(ripple, 1.2), act.burst(ripple, 5.0));
  scene.spot("Scare the bats", [-0.94, C + 0.66, 0.5], 0.3, act.spin(bats, 4, 3, { move: [0, -0.1, 0.1] }));
  scene.spot("Set the canary singing", BIRD, 0.2, ...[0, 0.35, 0.7, 1.05].map((t) => act.hop(canary, 0.3, 0.035, { after: t })), act.burst(song, 0.1), act.burst(song, 0.8));
  scene.spot("Switch the crystals' glow", [-1.62, C + 0.24, 0.1], 0.3, act.lamps(1));
  scene.spot("Switch the mine lamps", [-0.36, A + 0.36, 0.4], 0.22, act.lamps(0));
  return scene;
}
