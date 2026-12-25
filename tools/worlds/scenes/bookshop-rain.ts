import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaning, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3, without } from "../shapes";
import { flies } from "../wings";

export function bookshopRain(): Scene {
  const scene = new Scene("bookshop-rain", "Bookshop in the rain", { rock: "#59698C", grass: "#4FA070", wall: "#E8D8C0", roof: "#3E5478", wood: "#8E5634", water: "#4C9CD8", light: "#FFCF70", pine: "#1F6A5C", cloth: "#D8405A", bloom: "#F2A03C", metal: "#8C9CBC", snow: "#EEF4FF" });
  scene.about = "A cat in the window, books that fly like birds, and a paper boat in the gutter.";
  scene.words = "bookstore library reading rainy cosy cozy street";
  scene.view = { yaw: 0.34, pitch: 0.24, distance: 17, target: [0, 0.8, 0] };
  scene.light = "night";
  scene.air.rain = 4.4;
  scene.sky = skyLike("light-festival", { stops: ["#050914", "#0E1C34", "#234466", "#D8964A", "#FFE6B4"], brightness: 0.8, loop: 40 });
  const kit = new Kit(scene, 4519);
  const [wood, green, red, white, dark, black, gold, stone, water, brick] = [kit.mat("wood"), kit.mat("pine"), kit.mat("cloth"), kit.mat("white"), kit.mat("dark"), kit.mat("black"), kit.mat("brass"), kit.mat("stone"), kit.mat("water"), kit.mat("brick", { surface: "wood", gain: 1.15, grain: 0.1 })];
  const amber = kit.mat("bloom");
  const page = kit.mat("page", { surface: "snow", gain: 1.05, glow: 0.5 });
  const warm = kit.mat("warm", { surface: "light", gain: 0.95, glow: 0.7, group: 0 });

  // ── a wet street with a gutter ──
  const [PAVE, ROAD, KERB] = [0.06, -0.06, 0.5];
  const puddle = (x: number, z: number) => Math.min(flat((x + 0.42) / 0.46, (z - 1.04) / 0.2) - 1, flat((x - 1.55) / 0.3, (z - 1.16) / 0.12) - 1);
  const ground = kit.slab({
    w: 2.25,
    d: 1.4,
    deep: 0.42,
    hill: (x, z) => (z < KERB ? PAVE : ROAD + 0.02 * noise(x * 7, 1, z * 7)),
    paint: (x, z) => {
      if (z > KERB && puddle(x, z) < 0) return { mat: water, tone: 0.9 + 0.3 * noise(x * 6, 2, z * 6) };
      if (z > KERB + 0.02 && z < KERB + 0.17) return { mat: water, tone: 0.95 + 0.4 * noise(x * 9, 1, z * 16) };
      if (z < KERB && z > KERB - 0.09) return { mat: stone, tone: 1.2 };
      if (z < KERB) return { mat: stone, tone: fract(x / 0.3) < 0.06 || fract(z / 0.24) < 0.07 ? 0.6 : 0.9 + 0.12 * noise(x * 3, 1, z * 3) };
      const row = Math.floor(z / 0.11);
      return { mat: stone, tone: fract(z / 0.11) < 0.16 || fract(x / 0.17 + (row & 1) * 0.5) < 0.12 ? 0.5 : 0.78 + 0.24 * shadeOf(row, Math.floor(x / 0.17 + (row & 1) * 0.5)) };
    },
  });

  // ── the shop: a green front, a window full of books, two floors of brick above ──
  const [SX, SZ, W, D] = [-0.18, -0.72, 1.55, 0.5];
  const F = SZ + D;
  const [G, H1, H2] = [PAVE, 1.0, 1.86];
  const pane = { x: SX - 0.42, y: G + 0.53, w: 0.86, h: 0.36 };
  const DOOR: Vec3 = [SX + 0.86, G, F];
  scene.add(
    without(box(SX, G + H2 / 2, SZ, W, H2 / 2, D, 0.012), box(pane.x, pane.y, F, pane.w, pane.h, 0.62), box(DOOR[0], G + 0.4, F, 0.19, 0.39, 0.5)),
    (x, y, z, nx, ny, nz) => {
      const v = y - G;
      if (z < F - 0.03 && Math.abs(x - SX) < W - 0.03 && v < H1 - 0.04) return { mat: wood, tone: ny > 0.6 ? 1.0 + (fract(x / 0.14) < 0.1 ? -0.3 : 0) : 1.1 };
      if (v < H1) {
        if (nz < 0.5) return { mat: green, tone: 0.9 };
        const panel = v < 0.15 && Math.abs(fract((x - SX) / 0.42) - 0.5) < 0.36 && v > 0.04;
        return { mat: v > H1 - 0.16 && v < H1 - 0.03 ? gold : green, tone: panel ? 0.75 : 1.08 };
      }
      const along = Math.abs(nx) > 0.6 ? z : x;
      const row = Math.floor(v / 0.075);
      return { mat: brick, tone: fract(v / 0.075) < 0.16 || fract(along / 0.17 + (row & 1) * 0.5) < 0.1 ? 0.6 : 0.88 + 0.22 * shadeOf(row, Math.floor(along / 0.17 + (row & 1) * 0.5)) };
    }
  );
  scene.add(together(box(SX, G + H1 + 0.015, F + 0.035, W + 0.03, 0.03, 0.06, 0.008), box(SX, G + H2 + 0.02, SZ + 0.03, W + 0.06, 0.04, D + 0.06, 0.01)), { mat: green, tone: 1.2 });
  scene.add(shape((x, y, z) => { const v = clamp((y - G - H2 - 0.04) / 0.5, 0, 1); return Math.max(Math.abs(x - SX) - W - 0.02 + v * 0.42, Math.abs(z - SZ) - D - 0.02 + v * 0.4, G + H2 + 0.03 - y, y - G - H2 - 0.54) * 0.72; }, [SX, G + H2 + 0.28, SZ], 1.8), (x, y, z) => ({ mat: kit.mat("roof"), tone: fract((y - G) / 0.085) < 0.2 ? 0.62 : 0.94 + 0.16 * noise(x * 6, y * 9, z * 6) }));
  for (const [x, h] of [[SX - 0.8, 0.4], [SX + 0.86, 0.3]] as const) scene.add(together(box(x, G + H2 + 0.4 + h / 2, SZ - 0.1, 0.12, h / 2 + 0.1, 0.1, 0.01), box(x, G + H2 + 0.5 + h, SZ - 0.1, 0.15, 0.03, 0.13, 0.008)), { mat: brick, tone: 0.8 });
  // Upstairs: three windows, two of them lit.
  for (const [i, x] of [SX - 0.98, SX, SX + 0.98].entries()) {
    const Y = G + H1 + 0.46;
    scene.add(together(box(x, Y, F + 0.012, 0.2, 0.25, 0.02, 0.006), box(x, Y - 0.27, F + 0.04, 0.24, 0.025, 0.05, 0.006)), { mat: white, tone: 0.85 });
    scene.add(box(x, Y, F + 0.03, 0.165, 0.215, 0.012), (px, py) => (Math.abs(px - x) < 0.014 || Math.abs(py - Y - 0.03) < 0.014 ? { mat: white, tone: 0.8 } : i === 1 ? { mat: dark, tone: 1.4 } : { mat: warm, tone: Math.abs(px - x) > 0.11 ? 0.8 : 1 }), { shadow: false });
    if (i !== 1) for (let k = 0; k < 9; k++) scene.put(new Thing().add(sphere(0, 0, 0, 0.035), kit.mat("leaf")).add(sphere(0.01, 0.035, 0.02, 0.022), k % 2 ? red : amber), [x - 0.2 + k * 0.05, Y - 0.22 + 0.01 * (k % 3), F + 0.07]);
  }
  scene.lamp([SX - 0.98, G + H1 + 0.4, F + 0.3], { reach: 0.7, power: 0.55 });
  scene.lamp([SX + 0.98, G + H1 + 0.4, F + 0.3], { reach: 0.7, power: 0.55 });

  // ── inside: shelves to the ceiling, a ladder on wheels, a reader in a chair ──
  const BACK = SZ - 0.06;
  const spines = [kit.mat("spine red", { surface: "cloth", gain: 1.1, glow: 0.2 }), kit.mat("spine blue", { surface: "water", gain: 1.0, glow: 0.2 }), kit.mat("spine gold", { surface: "bloom", gain: 1.05, glow: 0.2 }), kit.mat("spine green", { surface: "pine", gain: 1.5, glow: 0.2 }), kit.mat("spine white", { surface: "snow", gain: 0.95, glow: 0.2 })];
  scene.add(box(pane.x, G + 0.47, BACK, pane.w + 0.02, 0.45, 0.06), (x, y) => {
    const v = (y - G - 0.02) / 0.176;
    const row = Math.floor(v);
    const [u, up] = [(x + 5) / 0.046 + row * 0.37, fract(v)];
    const book = Math.floor(u);
    if (up < 0.1 || Math.abs(fract((x - pane.x) / 0.43) - 0.5) > 0.47) return { mat: wood, tone: 1.2 };
    if (up > 0.66 + 0.24 * shadeOf(book, row) || shadeOf(book, row + 40) < 0.05) return { mat: dark, tone: 0.8 };
    return { mat: spines[Math.floor(shadeOf(book, row + 9) * 4.99)], tone: fract(u) < 0.16 ? 0.6 : 0.95 + 0.2 * shadeOf(book, row + 3) };
  });
  const L: Vec3 = [pane.x - 0.16, G, BACK + 0.12];
  const ladder = scene.part({ pivot: L, axis: [0, 1, 0] });
  scene.add(together(...[-0.09, 0.09].map((s) => pole([L[0] + s, G + 0.02, L[2] + 0.14], [L[0] + s, G + 0.88, L[2]], 0.016)), ...[0.16, 0.32, 0.48, 0.64].map((y) => pole([L[0] - 0.09, G + y, L[2] + 0.14 - y * 0.16], [L[0] + 0.09, G + y, L[2] + 0.14 - y * 0.16], 0.013))), kit.mat("ladder", { surface: "wall", gain: 1.0, glow: 0.55 }), { part: ladder });
  scene.put(person(kit, { coat: spines[1], legs: "dark", hat: "none" }), [L[0], G + 0.34, L[2] + 0.1], { yaw: Math.PI, size: 1.0, part: ladder });
  const C: Vec3 = [pane.x + 0.42, G, F - 0.24];
  scene.add(melted(0.03, box(C[0], G + 0.12, C[2], 0.15, 0.08, 0.12, 0.03), box(C[0], G + 0.27, C[2] - 0.1, 0.15, 0.2, 0.04, 0.03), box(C[0] - 0.15, G + 0.2, C[2], 0.035, 0.1, 0.12, 0.02), box(C[0] + 0.15, G + 0.2, C[2], 0.035, 0.1, 0.12, 0.02)), spines[0]);
  scene.put(person(kit, { coat: spines[4], legs: "dark", hat: "none", sits: true }), [C[0], G + 0.2, C[2] + 0.02], { yaw: 0.1, size: 1.05 });
  scene.lamp([pane.x - 0.36, G + 0.7, F - 0.12], { reach: 1.2, power: 0.95 });
  scene.lamp([pane.x + 0.6, G + 0.6, F + 0.12], { reach: 1.0, power: 0.6 });
  scene.lamp([DOOR[0], G + 0.62, F - 0.32], { reach: 0.75, power: 0.9 });
  scene.add(together(sphere(pane.x - 0.36, G + 0.78, F - 0.12, 0.045), sphere(pane.x + 0.42, G + 0.8, F - 0.2, 0.045)), kit.mat("lit"), { shadow: false });
  // The frame of the window, and strokes of light on its glass.
  scene.add(together(...[-1, -0.33, 0.33, 1].map((k) => box(pane.x + k * pane.w, pane.y, F + 0.012, 0.018, pane.h + 0.01, 0.02)), box(pane.x, pane.y - pane.h - 0.02, F + 0.03, pane.w + 0.04, 0.025, 0.05, 0.006)), { mat: green, tone: 1.3 });
  const glint = kit.mat("glint", { surface: "snow", gain: 1.2, glow: 0.6, soft: true });
  for (const [x, long] of [[-0.62, 0.3], [-0.55, 0.2], [0.1, 0.34], [0.78, 0.22]] as const) for (let s = 0; s < long; s += 0.018) scene.disc({ at: [pane.x + x + s * 0.6, pane.y - 0.04 + s, F + 0.012], faces: [0, 0, 1], r: 0.0095, mat: glint, tone: 0.9, light: [1, 0.8, 0.3, 0] });

  // ── its door, awning, sign, and a table of books in the dry ──
  const door = scene.part({ pivot: [DOOR[0] - 0.18, G + 0.4, F - 0.01], axis: [0, 1, 0], shown: [0, 0, 0.2], near: { reach: 0.3, at: [DOOR[0], G + 0.4, F], turn: -0.42, stays: 0.9 } });
  scene.add(box(DOOR[0], G + 0.39, F - 0.01, 0.178, 0.375, 0.02, 0.004), (x, y) => {
    const [u, v] = [Math.abs(x - DOOR[0]), y - G];
    if (u < 0.12 && v > 0.3 && v < 0.7) return u < 0.012 || Math.abs(v - 0.5) < 0.012 ? { mat: green, tone: 1.3 } : { mat: warm, tone: 0.95 };
    return Math.hypot(x - DOOR[0] - 0.14, v - 0.34) < 0.025 ? { mat: gold, tone: 1.3 } : { mat: red, tone: 0.95 };
  }, { part: door });
  scene.add(shape((x, y, z) => {
    const out = (z - F) / 0.32;
    const top = G + H1 - 0.06 - out * 0.12;
    const drop = out > 0.88 ? 0.085 + 0.022 * Math.abs(Math.sin(((x - pane.x) * Math.PI) / 0.144)) : 0.04;
    return Math.max(Math.abs(x - pane.x) - pane.w - 0.08, y - top, top - drop - y, -out * 0.32, z - F - 0.32) * 0.6;
  }, [pane.x, G + H1 - 0.15, F + 0.16], pane.w + 0.3), (x) => ({ mat: fract((x - pane.x) / 0.288) < 0.5 ? red : white, tone: 1.15 }));
  const HOOK: Vec3 = [DOOR[0] + 0.36, G + H1 + 0.2, F + 0.32];
  scene.add(together(pole([HOOK[0], HOOK[1] + 0.02, F], [HOOK[0], HOOK[1] + 0.02, HOOK[2] + 0.12], 0.014), tipped(ring(HOOK[0], HOOK[1] - 0.05, F + 0.06, 0.06, 0.01), [HOOK[0], HOOK[1] - 0.05, F + 0.06], [0, 0, 1], Math.PI / 2)), dark);
  const sign = scene.part({ pivot: HOOK, axis: [0, 0, 1], swing: 0.05, beats: 3 });
  // An open book, seen from the street.
  scene.add(shape((x, y, z) => {
    const [u, v] = [Math.abs(x - HOOK[0]), y - HOOK[1] + 0.24 - 0.06 * Math.sin(clamp(Math.abs(x - HOOK[0]) / 0.2, 0, 1) * 3)];
    return Math.max(u - 0.21, Math.abs(v) - 0.12, Math.abs(z - HOOK[2] + u * 0.35) - 0.022) * 0.75;
  }, [HOOK[0], HOOK[1] - 0.24, HOOK[2]], 0.32), (x, y) => {
    const [u, v] = [Math.abs(x - HOOK[0]), y - HOOK[1] + 0.24 - 0.06 * Math.sin(clamp(Math.abs(x - HOOK[0]) / 0.2, 0, 1) * 3)];
    return u > 0.19 || Math.abs(v) > 0.1 ? { mat: red, tone: 1.1 } : u < 0.014 ? { mat: dark, tone: 1 } : { mat: page, tone: fract(v / 0.045) < 0.35 && u > 0.04 && u < 0.17 ? 0.6 : 1.1 };
  }, { part: sign });
  scene.add(together(pole([HOOK[0] - 0.12, HOOK[1] - 0.09, HOOK[2] - 0.04], [HOOK[0], HOOK[1] + 0.01, HOOK[2]], 0.008), pole([HOOK[0] + 0.12, HOOK[1] - 0.09, HOOK[2] - 0.04], [HOOK[0], HOOK[1] + 0.01, HOOK[2]], 0.008)), dark, { part: sign });
  const T: Vec3 = [pane.x - 0.42, G, F + 0.22];
  scene.add(together(box(T[0], G + 0.2, T[2], 0.3, 0.02, 0.13, 0.006), ...[-0.26, 0.26].flatMap((x) => [-0.1, 0.1].map((z) => pole([T[0] + x, G, T[2] + z], [T[0] + x, G + 0.2, T[2] + z], 0.014)))), { mat: wood, tone: 1.2 });
  for (let i = 0; i < 11; i++) {
    const h = 0.1 + 0.05 * shadeOf(i, 5);
    scene.add(box(T[0] - 0.24 + i * 0.048, G + 0.22 + h / 2, T[2], 0.02, h / 2, 0.075, 0.004), { mat: spines[Math.floor(shadeOf(i, 2) * 4.99)], tone: 1.05 });
  }
  const CAT: Vec3 = [pane.x + 0.72, pane.y - pane.h + 0.005, F - 0.02];
  const cat = scene.part({ pivot: CAT, axis: [0, 1, 0], swing: 0.05, beats: 2, near: { reach: 0.24, at: [CAT[0], CAT[1] + 0.14, CAT[2]], move: [0, 0.04, 0], turn: 0.55 } });
  scene.put(kit.cat(kit.mat("white cat", { surface: "snow", gain: 1.1, glow: 0.6 })), CAT, { yaw: 0.25, size: 0.86, part: cat });

  // ── books that sit on the roof like birds ──
  const RIDGE = G + H2 + 0.555;
  const NEST: Vec3 = [SX - 0.02, RIDGE, SZ];
  const flock = [0, 1].map((k) => scene.part({ pivot: [NEST[0], NEST[1] + 0.2, NEST[2] + 0.34 + k * 0.1], axis: [0.2, 1, 0.1] }));
  for (const [i, x] of [-0.48, -0.17, 0.12, 0.45].entries()) {
    const cover = spines[[0, 1, 2, 3][i]];
    scene.put(
      new Thing()
        .add(shape((x, y, z) => { const v = y - Math.abs(x) * 0.62; return Math.max(Math.abs(x) - 0.115, Math.abs(v) - 0.013, Math.abs(z) - 0.078) * 0.75; }, [0, 0.035, 0], 0.16), (x, y) => ({ mat: y - Math.abs(x) * 0.62 > 0 ? page : cover, tone: 1.15 }))
        .add(shape((x, y, z) => { const v = y - 0.022 - Math.abs(x) * 0.62; return Math.max(Math.abs(x) - 0.1, Math.abs(v) - 0.014, Math.abs(z) - 0.066) * 0.75; }, [0, 0.055, 0], 0.15), (_x, _y, z) => ({ mat: page, tone: fract(z / 0.03) < 0.4 ? 0.85 : 1.15 })),
      [NEST[0] + x, RIDGE + 0.01, NEST[2]], { yaw: 0.25 + (i % 3) * 0.25, size: 1.25, part: flock[i & 1] }
    );
  }

  // ── people in the rain ──
  const U: Vec3 = [1.5, G, 0.2];
  const wet = kit.mat("raincoat", { surface: "light", gain: 0.95, glow: 0.12 });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "none" }), U, { yaw: -0.25, size: 1.4, looks: 0.5 });
  const TOP: Vec3 = [U[0] + 0.08, G + 0.78, U[2] + 0.04];
  const umbrella = scene.part({ pivot: TOP, axis: [0.12, 1, 0.1], swing: 0.05, beats: 2, near: { reach: 0.34, turn: 1.3 } });
  scene.add(shape((x, y, z) => {
    const [u, w] = [x - TOP[0], z - TOP[2]];
    const r = flat(u, w);
    const dome = 0.27 * Math.sqrt(clamp(1 - (r / 0.39) ** 2, 0, 1)) - 0.12;
    const scallop = 0.36 - 0.028 * Math.abs(Math.sin(Math.atan2(w, u) * 4));
    return Math.max(Math.abs(y - TOP[1] - dome) - 0.02, r - scallop) * 0.55;
  }, [TOP[0], TOP[1], TOP[2]], 0.42), (x, _y, z) => ({ mat: Math.floor((Math.atan2(z - TOP[2], x - TOP[0]) / Math.PI + 1) * 4) & 1 ? red : white, tone: 1.08 }), { part: umbrella });
  scene.add(together(pole([TOP[0], TOP[1] - 0.55, TOP[2]], [TOP[0], TOP[1] + 0.18, TOP[2]], 0.012), sphere(TOP[0], TOP[1] + 0.19, TOP[2], 0.02)), dark, { part: umbrella });
  const K: Vec3 = [-0.42, ROAD + 0.02, 1.02];
  const child = scene.part({ pivot: K, axis: [0, 1, 0], swing: 0.12, beats: 2 });
  scene.put(person(kit, { coat: wet, legs: red, hat: "hood", hatMat: "bloom" }), K, { yaw: 0.2, size: 1.05, part: child, looks: 0.8 });
  const S: Vec3 = [-1.75, ROAD + 0.045, KERB + 0.1];
  const boat = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.09, move: [0, 0.008, 0], beats: 5 });
  scene.add(together(shape((x, y, z) => { const [u, v, w] = [Math.abs(x - S[0]), y - S[1], Math.abs(z - S[2])]; return Math.max(u - 0.1 - v * 0.75, w - 0.045 - v * 0.2 + u * 0.28, -v - 0.01, v - 0.065) * 0.7; }, [S[0], S[1] + 0.03, S[2]], 0.18), shape((x, y, z) => Math.max(Math.abs(x - S[0]) - (0.19 - (y - S[1])) * 0.5, Math.abs(z - S[2]) - 0.014, S[1] - y, y - S[1] - 0.19) * 0.7, [S[0], S[1] + 0.09, S[2]], 0.13)), { mat: page, tone: 1.15 }, { part: boat });
  const lamp: Vec3 = [1.98, G, 0.36];
  scene.put(kit.lampPost(1.2, { lit: "lit2", post: "iron" }), lamp);
  scene.add(melted(0.02, cylinder(-1.62, G + 0.2, 0.3, 0.085, 0.2, 0.01), ellipsoid(-1.62, G + 0.4, 0.3, 0.1, 0.05, 0.1)), (x, y, z) => ({ mat: Math.abs(y - G - 0.33) < 0.016 && z > 0.36 && Math.abs(x + 1.62) < 0.05 ? black : red, tone: Math.abs(y - G - 0.38) < 0.012 ? 0.7 : 1.05 }));

  // ── a book that waits on the letter box, and flies to whoever points ──
  // It leans over to show what is on its pages, and its two halves stand up a little.
  const leans = (t: Thing) => leaning(t, [1, 0, 0], 0.55);
  const half = (side: number) => leans(leaning(new Thing().add(together(box(side * 0.12, 0, 0, 0.12, 0.009, 0.115, 0.003), box(side * 0.104, 0.017, 0, 0.102, 0.011, 0.093, 0.003)), (x, y, z) => (y > 0.007 && Math.abs(x) < 0.21 && Math.abs(z) < 0.097 ? { mat: page, tone: Math.abs(x) < 0.02 ? 0.55 : fract((z + 1) / 0.046) < 0.4 && Math.abs(x) > 0.045 && Math.abs(x) < 0.18 ? 0.62 : 1.1 } : { mat: spines[2], tone: 1.15 })), [0, 0, 1], side * 0.38));
  const back = leans(new Thing().add(box(0, -0.002, 0, 0.016, 0.012, 0.1, 0.004), { mat: spines[2], tone: 1.1 }).add(capsule([0, 0.02, 0.08], [0.02, 0.0, 0.19], 0.012), red));
  const shut = new Thing().add(box(0, 0.026, 0, 0.1, 0.026, 0.085, 0.004), (x, y, _z, nx) => ({ mat: Math.abs(y - 0.026) < 0.016 && nx > -0.6 && x > -0.09 ? page : spines[2], tone: 1.1 }));
  flies(scene, { body: back, wing: half, shoulder: [0.006, 0, 0] }, [-1.62, G + 0.45, 0.3], { yaw: 0.35, size: 1.45, turns: false, flaps: 0.42, beats: 17, rest: shut, from: [-2.1, G + 0.5, 0.78], to: [2.1, G + 1.9, 0.85], speed: 1.7, strolls: 8 });

  // ── the rain ──
  const drop = kit.mat("drop", { surface: "snow", gain: 1.2, glow: 0.3, soft: true });
  for (let i = 0; i < 300; i++) {
    const [x, z] = [kit.between(-2.2, 2.2), kit.between(-1.35, 1.35)];
    const roofed = Math.abs(x - SX) < W && Math.abs(z - SZ) < D;
    if (Math.abs(x - pane.x) < pane.w + 0.1 && z > SZ && z < F + 0.42) continue;
    const y = roofed ? G + H2 + 0.3 : ground(x, z);
    const start = kit.rnd();
    scene.disc({ at: [x, y, z], faces: [0, 1, 0], r: 0.0095, mat: drop, moves: DISC.rain, start, light: [0.9, 0.6, 0.3, 0] });
    if (!roofed && i % 2) scene.disc({ at: [x, y + 0.02, z], faces: [0, 1, 0], r: 0.05, mat: drop, moves: DISC.ripple, start, light: [0.9, 0.7, 0.4, 0] });
  }

  const splash = scene.burst({ at: [K[0], K[1] + 0.03, K[2]], count: 100, mat: [kit.mat("splash"), drop], r: 0.026, speed: 1.15, gravity: 2.6, seconds: 0.9, spread: 1.3, wide: 0.14, light: [1, 0.9, 0.5, 0.3] });
  const spray = scene.burst({ at: [TOP[0], TOP[1], TOP[2]], count: 90, mat: drop, r: 0.02, speed: 1.3, gravity: 1.8, seconds: 0.9, spread: 3.2, wide: 0.3, light: [1, 0.9, 0.5, 0.3] });
  const chime = scene.burst({ at: [DOOR[0], G + 0.84, F + 0.08], count: 26, mat: kit.mat("glow"), r: 0.02, speed: 0.5, gravity: 0.2, seconds: 1.2, spread: 1.1, wide: 0.08, way: [0, 0.6, 1], light: [1, 1, 0.6, 0] });
  const pages = scene.burst({ at: [NEST[0], NEST[1] + 0.2, NEST[2] + 0.2], count: 40, mat: page, r: 0.03, speed: 0.6, gravity: 0.5, seconds: 2.4, spread: 1.5, wide: 0.4, light: [1, 0.9, 0.4, 0.2] });

  scene.spot("Let the books fly", [NEST[0], NEST[1] + 0.04, NEST[2] + 0.05], 0.38, act.spin(flock[0], 5.4, 2, { move: [0.1, 0.3, 0.5] }), act.spin(flock[1], 5.4, -2, { move: [-0.1, 0.12, 0.6], after: 0.25 }), act.burst(pages, 0.4));
  scene.spot("Twirl the umbrella", [TOP[0], TOP[1], TOP[2] + 0.05], 0.36, act.spin(umbrella, 2.4, 3), act.burst(spray, 0.35), act.burst(spray, 0.9));
  scene.spot("Splash in the puddle", [K[0], K[1] + 0.26, K[2]], 0.28, ...[0, 0.7, 1.4].flatMap((t) => [act.hop(child, 0.6, 0.22, { after: t }), act.burst(splash, t + 0.52)]));
  scene.spot("Wake the shop cat", [CAT[0], CAT[1] + 0.14, CAT[2] + 0.06], 0.2, act.spin(cat, 1.1, 1), act.hop(cat, 0.6, 0.12), act.swing(cat, 1.4, { turn: 0.4, after: 1.1 }));
  scene.spot("Open or close the shop door", [DOOR[0], G + 0.36, F + 0.02], 0.26, act.flip(door, 0.9, { turn: -1.5 }), act.burst(chime, 0.1), act.burst(chime, 0.5));
  scene.spot("Slide the library ladder", [L[0], G + 0.56, L[2] + 0.2], 0.24, act.go(ladder, 4.4, { move: [-0.5, 0, 0] }));
  scene.spot("Swing the book sign", [HOOK[0], HOOK[1] - 0.22, HOOK[2]], 0.26, act.swing(sign, 2.6, { turn: 0.5 }));
  scene.spot("Sail the paper boat", [S[0], S[1] + 0.08, S[2]], 0.24, act.go(boat, 9, { move: [3.6, 0, 0] }));
  scene.spot("Switch the shop lights", [pane.x - 0.02, pane.y + pane.h - 0.06, F + 0.04], 0.24, act.lamps(0));
  scene.spot("Switch the street lamp", [lamp[0], G + 1.3, lamp[2]], 0.24, act.lamps(1));
  return scene;
}
