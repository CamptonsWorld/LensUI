import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { lathe, ringOf, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { butterflyOf, flies } from "../wings";

type Piece = "pawn" | "rook" | "knight" | "bishop" | "queen" | "king";

export function chessNight(): Scene {
  const scene = new Scene("chess-night", "Chess with the cat", { rock: "#6C5A66", grass: "#4E9A78", wall: "#FFEBC8", roof: "#C9653C", wood: "#8A4F34", water: "#6FB6DC", light: "#FFC765", pine: "#3A2F4E", cloth: "#B02A44", bloom: "#F0A08C", metal: "#A89AA6", snow: "#FFF8EC" });
  scene.about = "A game by candlelight, with a cat on the other side of the board.";
  scene.words = "board game strategy queen books evening";
  scene.view = { yaw: 0.3, pitch: 0.44, distance: 17, target: [0, 0.75, -0.1] };
  scene.key = [-0.35, 0.62, 0.7];
  scene.lampColour = "#FFB25C";
  scene.sky = skyLike("light-gallery-beam", { stops: ["#0C0308", "#2E0A1C", "#741434", "#C8485A", "#FFD9C8"], brightness: 0.8 });
  const kit = new Kit(scene, 2111);
  const [wood, ivory, ebony, red, brass, white, black, ginger, cream] = [kit.mat("wood"), kit.mat("wall", { gain: 1.4, grain: 0.03 }), kit.mat("pine", { gain: 1.05, grain: 0.05 }), kit.mat("cloth"), kit.mat("brass"), kit.mat("white"), kit.mat("black"), kit.mat("ginger", { surface: "roof", gain: 1.12, grain: 0.1 }), kit.mat("trim")];
  const flame = kit.mat("candle", { surface: "light", gain: 1.2, glow: 1, group: 0, soft: true });

  // ── the table, and the board with its frame ──
  const [W, D] = [2.7, 2.0];
  scene.add(box(0, -0.12, 0, W, 0.12, D, 0.05), (x, y, z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 ? (fract((z + 9) / 0.5) < 0.03 ? 0.6 : 0.78 + 0.1 * Math.sin(z * 34 + 5 * noise(x * 0.8, 1, z * 2)) + 0.08 * noise(x * 2, 1, z * 14)) : Math.abs(y + 0.12) < 0.02 ? 0.5 : 0.75 }));
  scene.add(box(0, -0.32, 0, W - 0.2, 0.1, D - 0.2, 0.01), { mat: wood, tone: 0.55 });
  const S = 0.31;
  const [bx, bz] = [-0.12, 0.42];
  const T = 0.13;
  const square = (i: number, j: number): Vec3 => [bx + (i - 3.5) * S, T, bz + (3.5 - j) * S];
  scene.add(box(bx, T / 2, bz, S * 4 + 0.12, T / 2, S * 4 + 0.12, 0.015), (x, _y, z, _nx, ny) => {
    const [u, v] = [(x - bx) / S + 4, (z - bz) / S + 4];
    if (ny < 0.5) return { mat: wood, tone: 1 };
    if (u < 0 || v < 0 || u > 8 || v > 8) return Math.min(Math.abs(Math.abs(u - 4) - 4.18), Math.abs(Math.abs(v - 4) - 4.18)) < 0.045 ? brass : { mat: wood, tone: 1.15 };
    return (Math.floor(u) + Math.floor(v)) % 2 ? { mat: ebony, tone: 1.02 + 0.08 * noise(x * 3, 1, z * 9) } : { mat: ivory, tone: 0.86 + 0.06 * noise(x * 3, 2, z * 9) };
  });

  // ── the pieces ──
  const piece = (kind: Piece, side: number): Thing => {
    const t = new Thing();
    const paint = (_x: number, y: number) => ({ mat: side, tone: y < 0.045 ? 0.86 : 1.04 });
    const felt = (r: number): [number, number][] => [[0, r], [0.05, r], [0.07, r * 0.7], [0.1, r * 0.62]];
    if (kind === "pawn") return t.add(together(lathe([0, 0, 0], [...felt(0.105), [0.2, 0.045], [0.215, 0.072], [0.235, 0.045]]), sphere(0, 0.285, 0, 0.07)), paint);
    if (kind === "rook") {
      const notch = [0, 1, 2].map((i) => tipped(box(0, 0.46, 0, 0.2, 0.05, 0.022), [0, 0.46, 0], [0, 1, 0], (i * Math.PI) / 3));
      return t.add(without(lathe([0, 0, 0], [...felt(0.12), [0.32, 0.066], [0.35, 0.1], [0.46, 0.1]]), cylinder(0, 0.46, 0, 0.062, 0.05), ...notch), paint);
    }
    if (kind === "bishop") return t.add(together(lathe([0, 0, 0], [...felt(0.115), [0.32, 0.046], [0.34, 0.082], [0.365, 0.046]]), without(ellipsoid(0, 0.45, 0, 0.07, 0.1, 0.07), tipped(box(0.05, 0.49, 0, 0.012, 0.07, 0.1), [0.05, 0.49, 0], [0, 0, 1], -0.5)), sphere(0, 0.56, 0, 0.026)), paint);
    if (kind === "knight")
      return t
        .add(lathe([0, 0, 0], [...felt(0.12), [0.14, 0.085]]), paint)
        .add(melted(0.03, capsule([0, 0.14, 0.0], [0, 0.34, -0.035], 0.066), capsule([0, 0.36, -0.01], [0, 0.29, 0.115], 0.047), sphere(0, 0.375, -0.02, 0.058)), (x, y, z) => ({ mat: side, tone: z < -0.05 && fract(y / 0.05) < 0.4 ? 0.7 : Math.abs(x) > 0.03 && flat(y - 0.365, z - 0.035) < 0.016 ? 0.4 : 1.04 }))
        .add(together(cone(-0.026, 0.45, -0.03, 0.02, 0.003, 0.035), cone(0.026, 0.45, -0.03, 0.02, 0.003, 0.035)), side);
    if (kind === "queen") {
      const points = Array.from({ length: 7 }, (_, i) => sphere(Math.cos((i / 7) * 6.2832) * 0.092, 0.62, Math.sin((i / 7) * 6.2832) * 0.092, 0.022));
      return t.add(together(lathe([0, 0, 0], [...felt(0.13), [0.44, 0.048], [0.46, 0.086], [0.485, 0.052], [0.6, 0.1], [0.605, 0.06]]), sphere(0, 0.635, 0, 0.034), ...points), paint);
    }
    return t.add(together(lathe([0, 0, 0], [...felt(0.135), [0.48, 0.05], [0.5, 0.09], [0.525, 0.056], [0.65, 0.092], [0.67, 0.05]]), box(0, 0.745, 0, 0.022, 0.075, 0.018, 0.004), box(0, 0.755, 0, 0.055, 0.02, 0.018, 0.004)), paint);
  };
  /** A piece that a touch moves is a part of its own. */
  const live = (kind: Piece, side: number, i: number, j: number, yaw = 0, axis: Vec3 = [0, 1, 0]): number => {
    const at = square(i, j);
    const part = scene.part({ pivot: at, axis, near: { reach: 0.17, at: [at[0], at[1] + 0.25, at[2]], move: [0, 0.07, 0] } });
    scene.put(piece(kind, side), at, { yaw, part });
    return part;
  };
  const still = (list: [Piece, number, number][], side: number, yaw: number) => list.forEach(([kind, i, j]) => scene.put(piece(kind, side), square(i, j), { yaw }));
  still([["king", 6, 0], ["rook", 5, 0], ["pawn", 5, 1], ["pawn", 6, 1], ["pawn", 7, 2], ["bishop", 2, 3], ["pawn", 3, 2], ["pawn", 0, 1], ["pawn", 1, 2]], ivory, Math.PI);
  still([["rook", 0, 7], ["bishop", 2, 6], ["pawn", 0, 6], ["pawn", 1, 5], ["pawn", 5, 6], ["pawn", 6, 5], ["pawn", 7, 6], ["knight", 5, 5]], ebony, 0);
  const knight = live("knight", ivory, 4, 2, Math.PI);
  const queen = live("queen", ivory, 3, 3);
  const rook = live("rook", ivory, 3, 0);
  const king = live("king", ebony, 6, 7, 0, [1, 0, -0.5]);
  const paws = live("queen", ebony, 3, 7);
  const pawn = live("pawn", ebony, 4, 5);

  // ── the cat: it fills the far side of the table and thinks ──
  const C: Vec3 = [bx + 0.05, -0.05, -1.36];
  const stripe = (x: number, y: number, z: number) => ({ mat: ginger, tone: Math.sin(y * 21 + 3 * Math.abs(x) * 4 + 1.5 * noise(x * 3, y * 3, z * 3)) > 0.55 ? 0.7 : 1.04 });
  scene.put(new Thing().add(melted(0.12, ellipsoid(0, 0.55, -0.1, 0.52, 0.62, 0.44), ellipsoid(0, 0.95, 0.02, 0.36, 0.34, 0.32)), (x, y, z) => (z > 0.18 && Math.abs(x) < 0.2 + 0.1 * Math.sin(y * 4) && y < 1.05 ? { mat: cream, tone: 1.02 } : stripe(x, y, z))), C);
  const H: Vec3 = [C[0], C[1] + 1.28, C[2] + 0.12];
  const head = scene.part({ pivot: H, axis: [0, 0, 1], swing: 0.05, beats: 1, watch: { front: [Math.sin(0.06), 0, Math.cos(0.06)], most: 0.5 } });
  const face = new Thing()
    .add(melted(0.06, ellipsoid(0, 0.22, 0, 0.36, 0.3, 0.29), ellipsoid(-0.1, 0.12, 0.23, 0.12, 0.09, 0.09), ellipsoid(0.1, 0.12, 0.23, 0.12, 0.09, 0.09)), (x, y, z) => (z > 0.2 && y < 0.2 && Math.abs(x) < 0.22 ? { mat: cream, tone: 1.05 } : y > 0.36 && Math.abs(fract(Math.abs(x) / 0.1 + 0.5) - 0.5) < 0.14 && Math.abs(x) < 0.2 ? { mat: ginger, tone: 0.68 } : Math.abs(x) > 0.24 && fract(y / 0.1) < 0.35 && z < 0.2 ? { mat: ginger, tone: 0.72 } : { mat: ginger, tone: 1.06 }))
    .add(ellipsoid(0, 0.19, 0.325, 0.04, 0.026, 0.026), kit.mat("bloom"), { shadow: false })
    .add(together(capsule([0, 0.165, 0.33], [0, 0.125, 0.325], 0.009), capsule([0, 0.125, 0.325], [-0.06, 0.1, 0.315], 0.009), capsule([0, 0.125, 0.325], [0.06, 0.1, 0.315], 0.009)), black, { shadow: false });
  for (const s of [-1, 1]) {
    face.add(ellipsoid(s * 0.145, 0.265, 0.245, 0.068, 0.076, 0.045), kit.mat("eye", { surface: "grass", gain: 1.35, grain: 0, glow: 0.35 }), { shadow: false });
    face.add(ellipsoid(s * 0.145 + 0.004, 0.25, 0.286, 0.026, 0.056, 0.014), black, { shadow: false });
    face.add(sphere(s * 0.145 + 0.024, 0.29, 0.297, 0.014), white, { shadow: false });
    face.add(tipped(cone(s * 0.23, 0.53, -0.02, 0.13, 0.012, 0.14), [s * 0.23, 0.42, 0], [0, 0, 1], -s * 0.2), (x, y, z) => (z > 0.02 && Math.abs(Math.abs(x) - 0.245) < 0.055 && y < 0.6 ? kit.mat("bloom") : { mat: ginger, tone: 0.98 }));
    for (const k of [-1, 0, 1]) for (let i = 0; i < 13; i++) face.disc({ at: [s * (0.24 + i * 0.021), 0.15 + k * 0.012 + i * k * 0.005, 0.29 - i * 0.004], faces: [s * 0.2, 0.2, 1], r: 0.011, mat: white, light: [1, 1, 0, 0] });
  }
  scene.put(face, H, { yaw: 0.06, part: head });
  // One paw rests on the table, the other is over its queen.
  scene.add(melted(0.05, capsule([C[0] - 0.36, 0.5, C[2] + 0.26], [C[0] - 0.52, 0.09, C[2] + 0.62], 0.1), ellipsoid(C[0] - 0.53, 0.07, C[2] + 0.68, 0.12, 0.075, 0.14)), (x, y, z) => (y < 0.14 && z > C[2] + 0.55 ? cream : stripe(x, y, z)));
  const Q = square(3, 7);
  const P: Vec3 = [C[0] + 0.32, 0.72, C[2] + 0.2];
  const paw = scene.part({ pivot: P, axis: [1, 0, 0], swing: 0.03, beats: 2, near: { reach: 0.5, at: [Q[0] + 0.26, Q[1] + 0.6, Q[2]], move: [0, -0.16, 0.12], stays: 0.6 } });
  scene.add(melted(0.05, capsule(P, [Q[0] + 0.34, Q[1] + 0.72, Q[2] - 0.22], 0.105), ellipsoid(Q[0] + 0.26, Q[1] + 0.75, Q[2] - 0.12, 0.11, 0.085, 0.14)), (x, y, z) => (z > Q[2] - 0.2 ? cream : stripe(x, y, z)), { part: paw });
  const tail = scene.part({ pivot: [C[0] + 0.5, 0.1, C[2] - 0.05], axis: [0.2, 1, 0], swing: 0.12, beats: 1, near: { reach: 0.5, at: [C[0] + 0.8, 0.2, C[2]], turn: 0.4 } });
  scene.add(melted(0.05, ...[0, 1, 2, 3, 4].map((i) => capsule([C[0] + 0.42 + i * 0.13, 0.07 + 0.02 * i * i, C[2] - 0.1 + 0.03 * i], [C[0] + 0.55 + i * 0.13, 0.07 + 0.02 * (i + 1) ** 2, C[2] - 0.07 + 0.03 * i], 0.078))), (x, y) => ({ mat: ginger, tone: fract((x + y) / 0.16) < 0.35 ? 0.7 : 1.04 }), { part: tail });

  // ── around the board: a clock, candles, books, a cup, pieces already taken ──
  const K: Vec3 = [1.72, 0, 0.42];
  const clock = new Thing().add(box(0, 0.24, 0, 0.36, 0.2, 0.11, 0.035), { mat: wood, tone: 1.12 }).add(box(0, 0.03, 0, 0.4, 0.03, 0.14, 0.01), { mat: wood, tone: 0.8 });
  for (const s of [-1, 1]) clock.add(tipped(ring(s * 0.17, 0.24, 0.11, 0.128, 0.018), [s * 0.17, 0.24, 0.11], [1, 0, 0], Math.PI / 2), brass).add(tipped(cylinder(s * 0.17, 0.24, 0.112, 0.125, 0.012), [s * 0.17, 0.24, 0.112], [1, 0, 0], Math.PI / 2), (x, y) => { const [u, v] = [x - s * 0.17, y - 0.24]; const r = flat(u, v); return r > 0.088 && fract((Math.atan2(v, u) / 6.2832) * 12 + 0.5) < 0.28 ? black : white; });
  scene.put(clock, K, { yaw: -0.42 });
  const turn = (p: Vec3): Vec3 => [K[0] + p[0] * Math.cos(-0.42) + p[2] * Math.sin(-0.42), p[1], K[2] - p[0] * Math.sin(-0.42) + p[2] * Math.cos(-0.42)];
  const hands = [-1, 1].map((s) => {
    const at = turn([s * 0.17, 0.24, 0.135]);
    const part = scene.part({ pivot: at, axis: [Math.sin(-0.42), 0, Math.cos(-0.42)], turns: s < 0 ? -1 : 0 });
    scene.add(pole(at, [at[0] + 0.05 * s, at[1] + 0.085, at[2]], 0.014), s < 0 ? red : black, { part, shadow: false });
    return part;
  });
  const rocker = scene.part({ pivot: turn([0, 0.46, 0]), axis: [Math.sin(-0.42), 0, Math.cos(-0.42)], start: 0, near: { reach: 0.4, at: turn([0, 0.36, 0.05]), turn: -0.1 } });
  scene.put(new Thing().add(tipped(box(0, 0.47, 0, 0.27, 0.02, 0.035, 0.01), [0, 0.47, 0], [0, 0, 1], 0.12), brass).add(together(cylinder(-0.24, 0.475, 0, 0.045, 0.022, 0.01), cylinder(0.24, 0.535, 0, 0.045, 0.022, 0.01)), red), K, { yaw: -0.42, part: rocker });
  // Three candles in a holder on the left, and one by the books.
  const L: Vec3 = [-2.05, 0, -0.45];
  scene.add(together(cylinder(L[0], 0.03, L[2], 0.24, 0.03, 0.015), pole([L[0], 0, L[2]], [L[0], 0.62, L[2]], 0.032), ...[-1, 1].flatMap((s) => [capsule([L[0], 0.36, L[2]], [L[0] + s * 0.24, 0.42, L[2] + s * 0.05], 0.022), pole([L[0] + s * 0.24, 0.4, L[2] + s * 0.05], [L[0] + s * 0.24, 0.52, L[2] + s * 0.05], 0.022)]), ...[-1, 0, 1].map((s) => cylinder(L[0] + s * 0.24, s ? 0.53 : 0.63, L[2] + s * 0.05, 0.07, 0.02, 0.01))), { mat: brass, tone: 1.05 });
  const candle = (x: number, y: number, z: number, h: number) => {
    scene.add(melted(0.015, cylinder(x, y + h / 2, z, 0.042, h / 2, 0.01), capsule([x + 0.04, y + h - 0.02, z], [x + 0.044, y + h * 0.6, z], 0.012)), { mat: ivory, tone: 1.12 });
    for (let k = 0; k < 13; k++) scene.disc({ at: [x + kit.between(-0.013, 0.013), y + h + 0.025 + k * 0.011, z], faces: [0, 1, 0], r: 0.044 - k * 0.0026, mat: flame, moves: DISC.flame, start: k / 13, light: [1, 1, 0, 1] });
    scene.lamp([x, y + h + 0.1, z], { reach: 2.7, power: 1.3, halo: 0.5 });
  };
  candle(L[0] - 0.24, 0.54, L[2] - 0.05, 0.26);
  candle(L[0], 0.64, L[2], 0.34);
  candle(L[0] + 0.24, 0.54, L[2] + 0.05, 0.2);
  const B: Vec3 = [2.02, 0, -0.95];
  [[0.42, 0.3, 0.075, red, 0.1], [0.38, 0.28, 0.06, kit.mat("leaf", { gain: 0.8 }), -0.16], [0.36, 0.26, 0.07, brass, 0.24]].reduce((y, [w, d, h, mat, yaw]) => {
    scene.put(new Thing().add(box(0, h, 0, w, h, d, 0.012), (x, Y, z, _nx, ny) => (Math.abs(ny) < 0.5 && Math.abs(Y - h) < h * 0.7 && (z < d - 0.02 || Math.abs(x) > w - 0.02) ? { mat: ivory, tone: fract(Y / 0.024) < 0.4 ? 0.8 : 1 } : ny < 0.5 && Math.abs(Math.abs(x) - w * 0.7) < 0.018 ? brass : { mat, tone: 1 })), [B[0], y, B[2]], { yaw });
    return y + h * 2;
  }, 0);
  candle(B[0] - 0.05, 0.42, B[2], 0.17);
  const M: Vec3 = [-2.0, 0, 0.75];
  scene.put(new Thing().add(without(lathe([0, 0, 0], [[0, 0.09], [0.05, 0.12], [0.2, 0.135]]), lathe([0, 0.03, 0], [[0, 0.08], [0.2, 0.115]])), (_x, y) => (Math.abs(y - 0.14) < 0.018 ? brass : { mat: white, tone: 1 })).add(cylinder(0, 0.15, 0, 0.11, 0.012), { mat: wood, tone: 0.7 }).add(tipped(ring(0.16, 0.11, 0, 0.05, 0.016), [0.16, 0.11, 0], [1, 0, 0], Math.PI / 2), white).add(cylinder(0, 0.012, 0, 0.22, 0.014, 0.01), white).with(kit.steam(44, 0.04), [0, 0.19, 0]), M, { yaw: 0.5, size: 1.1 });
  const taken: [Piece, number, number, number][] = [["pawn", ebony, 1.55, 1.28], ["pawn", ebony, 1.78, 1.42], ["knight", ebony, 1.98, 1.18], ["bishop", ebony, 2.22, 1.42], ["pawn", ivory, -1.72, 1.52], ["bishop", ivory, -2.05, 1.42], ["knight", ivory, -2.3, 1.6]];
  taken.forEach(([kind, side, x, z], i) => scene.put(piece(kind, side), [x, 0, z], { yaw: i }));
  scene.add(tipped(together(lathe([-1.62, 0.1, 1.2], [[0, 0.105], [0.05, 0.105], [0.07, 0.075], [0.2, 0.045], [0.215, 0.072], [0.235, 0.045]]), sphere(-1.62, 0.385, 1.2, 0.07)), [-1.62, 0.1, 1.2], [1, 0, 0.3], 1.5), { mat: ivory, tone: 1 });
  scene.add(upright(2.3, 0.05, 0.62, 0.05, 0.012), brass);

  // A moth goes round the candles until somebody shows it another light.
  const glow = ringOf([L[0], 1.14, L[2]], 0.44, 0.07);
  const { who: moth } = flies(scene, butterflyOf(kit, { wings: "trim", edge: "ginger", spots: "black" }), glow[0], { yaw: Math.PI / 2, size: 1.35, flaps: 0.85, beats: 36, round: { through: glow, laps: 3 }, circles: 0.24, from: [-2.2, 0.75, 1.2], to: [2.2, 2.0, 1.3], speed: 2 });

  const chime = scene.burst({ at: turn([0, 0.6, 0]), count: 12, mat: kit.mat("note", { surface: "light", gain: 1.2, glow: 0.9, soft: true }), r: 0.03, speed: 0.55, gravity: -0.05, seconds: 1.2, spread: 0.7, light: [1, 1, 0, 0] });
  const purr = scene.burst({ at: [H[0], H[1] + 0.62, H[2]], count: 12, mat: kit.mat("heart", { surface: "bloom", gain: 1.25, glow: 0.8, soft: true }), r: 0.045, speed: 0.5, gravity: -0.1, seconds: 1.8, spread: 0.7, wide: 0.12, light: [1, 1, 0, 0] });
  const at = (i: number, j: number, y: number): Vec3 => { const p = square(i, j); return [p[0], y, p[2]]; };
  scene.spot("Jump the knight", at(4, 2, 0.36), 0.2, act.flip(knight, 0.9, { move: [S, 0, -2 * S] }), act.hop(knight, 0.9, 0.62));
  scene.spot("Take a pawn", at(3, 3, 0.45), 0.2, act.flip(queen, 1.1, { move: [S, 0, -2 * S] }), act.flip(pawn, 1.2, { move: [2.4, -0.13, 1.3], after: 0.6 }), act.hop(pawn, 1.2, 0.8, { after: 0.6 }));
  scene.spot("Slide the rook", at(3, 0, 0.3), 0.2, act.flip(rook, 1.2, { move: [-2 * S, 0, 0] }));
  scene.spot("Topple the king", at(6, 7, 0.45), 0.2, act.flip(king, 0.8, { turn: 1.42 }), act.swing(king, 1.2, { turn: 0.1, after: 0.7 }));
  scene.spot("Let the cat play", [Q[0], 0.7, Q[2] - 0.1], 0.26, act.go(paw, 3.2, { move: [-0.08, -0.12, 0.62], turn: 0.1 }), act.go(paws, 3.2, { move: [0, 0, 2 * S] }), act.swing(head, 2.6, { turn: 0.2, after: 0.3 }));
  scene.spot("Stroke the cat", [H[0], H[1] + 0.3, H[2] + 0.15], 0.4, act.swing(head, 2.6, { turn: -0.28 }), act.swing(tail, 2.6, { turn: 0.5 }), act.burst(purr, 0.2), act.burst(purr, 1.0));
  scene.spot("Press the clock", turn([0, 0.36, 0.05]), 0.32, act.flip(rocker, 0.35, { turn: -0.24 }), act.burst(chime), act.spin(hands[0], 2.4, -1), act.spin(hands[1], 2.4, -2));
  scene.spot("Make the moth loop", { who: moth, at: glow[0] }, 0.2, act.spin({ who: moth, through: [glow[0][0], glow[0][1] + 0.3, glow[0][2]], along: [0, 0, 1] }, 1.4, 1));
  scene.spot("Light or put out the candles", [L[0], 0.95, L[2]], 0.4, act.lamps(0));
  return scene;
}
