import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, courses, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { LINE, land } from "../line";
import { COLOURS, pane, railway } from "../railway";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

const NOTE = ["0011", "0010", "0010", "1110", "1110"];
const HEART = ["01010", "11111", "11111", "01110", "00100"];

export function grandStation(): Scene {
  const scene = new Scene("grand-station", "Grand station", { ...COLOURS, roof: "#B5523F", bloom: "#EE8DB0" });
  scene.about = "A grand old railway station in the evening. Its clock shows the real time, and the lost property is full.";
  scene.words = "train railway steam express platform city town clock tower suitcase luggage guard whistle departure board accordion music dog pigeons footbridge travel journey lost property umbrella teddy";
  const kit = new Kit(scene, 919);
  const line = railway(scene, kit, { masts: [-5.2, -3.3, -1.45, 0.1, 1.72, 3.4, 4.9] });
  kit.mat("sand", { glow: 0.42 });
  const [dark, black, metal, iron, brass, lit, lamps, white] = [kit.mat("dark"), kit.mat("black"), kit.mat("metal"), kit.mat("iron"), kit.mat("brass"), kit.mat("lit"), kit.mat("lit2"), kit.mat("white", { glow: 0.34 })];
  const [brick, copper, slab, leather, pink, slate] = [
    kit.mat("brick", { surface: "roof", gain: 0.98, glow: 0.22, grain: 0.08 }),
    kit.mat("copper", { surface: "pine", gain: 1.5, glow: 0.3, grain: 0.1 }),
    kit.mat("slab", { surface: "wall", gain: 0.82, glow: 0.3, grain: 0.08 }),
    kit.mat("leather", { surface: "wood", gain: 1.12, glow: 0.3, grain: 0.08 }),
    kit.mat("pink", { surface: "bloom", gain: 0.96, glow: 0.3, grain: 0.06 }),
    kit.mat("slate", { surface: "rock", gain: 0.62, glow: 0.3, grain: 0.08 }),
  ];
  const { red, cream, blue } = line;

  // ── the ground, with the lost property office in the cellar ──
  const [UP, LEFT, RIGHT] = [0.1, -4.2, 2.76];
  const ROOM = { x: 0.2, w: 1.04, low: -0.46, high: -0.03, back: 1.08 };
  const office = kit.mat("office", { surface: "light", gain: 0.8, glow: 0.62, grain: 0.05 });
  const cellar = (x: number, y: number, z: number) => Math.max(Math.abs(x - ROOM.x) - ROOM.w, ROOM.low - y, y - ROOM.high, ROOM.back - z);
  const wall = courses(brick, 0.17, 0.085, 0.92);
  land(scene, {
    deep: (x) => 0.5 + 0.14 * clamp((ROOM.w + 0.5 - Math.abs(x - ROOM.x)) * 3, 0, 1),
    cut: cellar,
    paint: (x, y, z, up, below) => {
      if (up > 0.45 && below < 0.08) return { mat: slab, tone: 0.7 + 0.12 * noise(x * 4, 1, z * 4) };
      if (z < LINE.front - 0.04 && cellar(x, y, z) < 0.04) return up > 0.5 ? { mat: leather, tone: fract(x / 0.12) < 0.14 ? 0.8 : 1.05 } : { mat: office, tone: y > -0.2 ? 0.94 : 1.04 };
      if (cellar(x, y, z) < 0.045) return { mat: cream, tone: 0.86 };
      return wall(x, y, 0, 0, 0, 1);
    },
  });
  const paving = (edge: number) => (x: number, y: number, z: number, _nx: number, up: number) => {
    if (Math.abs(z - edge) < 0.055 && y > UP - 0.04) return { mat: cream, tone: 1.02 };
    if (up < 0.5) return { mat: slab, tone: 0.78 };
    return { mat: slab, tone: fract(x / 0.3) < 0.06 || fract(z / 0.3) < 0.07 ? 0.86 : 1.04 + 0.08 * fract(Math.sin(Math.floor(x / 0.3) * 5.3 + Math.floor(z / 0.3) * 9.1) * 47) };
  };
  const [half, mid] = [(RIGHT - LEFT) / 2, (RIGHT + LEFT) / 2];
  scene.add(box(mid, UP / 2 - 0.02, 1.052, half, UP / 2 + 0.02, 0.442, 0.012), paving(0.66));
  scene.add(box(mid, UP / 2 - 0.02, -0.84, half, UP / 2 + 0.02, 0.58, 0.012), paving(-0.3));

  // Cellar windows with a light on, and bars.
  for (const x of [-3.9, -3.05, -2.2, -1.35, 1.75, 2.6, 3.5]) for (let i = -6; i <= 6; i++) for (let j = 0; j <= 11; j++) {
    const [u, v] = [i * 0.0165, j * 0.0165];
    const edge = v < 0.1 ? Math.abs(u) : flat(u, v - 0.1);
    if (edge < 0.105) scene.disc({ at: [x + u, -0.4 + v, LINE.front + 0.012], faces: [0, 0.1, 1], r: 0.0135, mat: edge > 0.084 || j === 0 ? cream : i % 3 === 0 ? dark : lit });
  }

  // ── the station: a hall with a fan of glass, a wing to each side, a tower with the clock ──
  const FRONT = -1.06;
  const HALL: Vec3 = [-1.0, 0.62, FRONT];
  const FAN = 0.42;
  scene.add(box(HALL[0], 0.56, FRONT - 0.3, 1.0, 0.58, 0.3, 0.01), (x, y, z, nx, ny, nz) => {
    const [u, v] = [x - HALL[0], y - HALL[1]];
    if (nz > 0.6 && v > 0 && flat(u, v) < FAN) return { mat: lit, tone: 0.82 + 0.16 * (1 - v / FAN) };
    if (nz > 0.6 && y < 0.5 && Math.abs(u) < 0.42 && fract((u + 0.42) / 0.28) > 0.24) return { mat: dark, tone: 0.9 };
    return y > 1.04 || y < 0.17 ? { mat: cream, tone: 0.92 } : courses(brick, 0.16, 0.08)(x, y, z, nx, ny, nz);
  });
  const dot = (x: number, y: number, z: number, mat = cream, r = 0.0125) => scene.disc({ at: [x, y, z], faces: [0, 0.1, 1], r, mat });
  for (let a = 0; a <= Math.PI + 0.01; a += 0.034) for (const r of [FAN + 0.028, FAN + 0.012, FAN - 0.004, FAN * 0.62, FAN * 0.3]) if (r > FAN * 0.7 || Math.floor(a / 0.034) % (r < 0.2 ? 3 : 2) === 0) dot(HALL[0] + Math.cos(a) * r, HALL[1] + Math.sin(a) * r, FRONT + 0.012);
  for (let k = 0; k <= 8; k++) for (let r = 0.13; r < FAN; r += 0.0155) dot(HALL[0] + Math.cos((k * Math.PI) / 8) * r, HALL[1] + Math.sin((k * Math.PI) / 8) * r, FRONT + 0.012);
  for (const x of [-0.28, 0, 0.28]) addPane(HALL[0] + x, 0.4, FRONT + 0.012, 0.15, 0.09);
  for (const x of [-0.96, -0.56, 0.56, 0.96]) scene.add(box(HALL[0] + x, 0.6, FRONT + 0.02, 0.04, 0.52, 0.03, 0.008), { mat: cream, tone: 1.0 });
  scene.add(box(HALL[0], 1.13, FRONT - 0.27, 1.05, 0.035, 0.36, 0.01), { mat: cream, tone: 1.05 });
  const gable = (x: number, y: number) => (Math.abs(x - HALL[0]) * 0.3 + (y - 1.46) * 1.05) / 1.092;
  scene.add(shape((x, y, z) => Math.max(gable(x, y), 1.15 - y, z - FRONT - 0.02, FRONT - 0.6 - z), [HALL[0], 1.28, FRONT - 0.3], 1.15), (_x, _y, _z, _nx, ny, nz) => (nz > 0.6 ? { mat: brick, tone: 1.06 } : ny > 0.4 ? copper : brick));
  scene.add(shape((x, y, z) => Math.max(Math.abs(gable(x, y) - 0.025) - 0.028, 1.13 - y, z - FRONT - 0.07, FRONT - 0.62 - z), [HALL[0], 1.3, FRONT - 0.28], 1.2), (_x, _y, z, _nx, ny) => (ny > 0.5 && z < FRONT + 0.03 ? { mat: copper, tone: 1.05 } : { mat: cream, tone: 1.05 }));
  // A wheel with wings, as railways have it.
  scene.add(tipped(ring(HALL[0], 1.27, FRONT + 0.04, 0.06, 0.017), [HALL[0], 1.27, FRONT + 0.04], [1, 0, 0], Math.PI / 2), { mat: brass, tone: 1.4 });
  for (const s of [-1, 1]) scene.add(together(ellipsoid(HALL[0] + s * 0.16, 1.285, FRONT + 0.04, 0.095, 0.022, 0.014), ellipsoid(HALL[0] + s * 0.14, 1.25, FRONT + 0.04, 0.07, 0.018, 0.014)), { mat: brass, tone: 1.4 });
  for (const [x, w, count] of [[-2.96, 0.94, 5], [1.86, 0.88, 5]] as const) {
    scene.add(box(x, 0.36, FRONT - 0.26, w, 0.36, 0.24, 0.01), (X, y, z, nx, ny, nz) => (y < 0.17 || y > 0.66 ? { mat: cream, tone: 0.94 } : courses(brick, 0.16, 0.08)(X, y, z, nx, ny, nz)));
    scene.add(box(x, 0.735, FRONT - 0.24, w + 0.04, 0.024, 0.29, 0.006), { mat: cream, tone: 1.06 });
    scene.add(shape((X, y, z) => Math.max((Math.abs(z - FRONT + 0.26) * 0.2 + (y - 0.96) * 0.26) / 0.328, Math.abs(X - x) - w, 0.75 - y), [x, 0.85, FRONT - 0.26], w + 0.2), (X, y) => ({ mat: copper, tone: fract(X / 0.12) < 0.16 ? 0.8 : 0.98 + 0.1 * (y - 0.75) }));
    for (let i = 0; i < count; i++) {
      const at = x + ((i + 0.5) / count - 0.5) * w * 1.92;
      scene.add(box(at, 0.4, FRONT - 0.012, 0.095, 0.15, 0.02, 0.006), { mat: cream, tone: 1.0 });
      addPane(at, 0.4, FRONT + 0.014, 0.13, 0.24);
      for (let y = 0.29; y < 0.52; y += 0.015) dot(at, y, FRONT + 0.02, dark, 0.0095);
    }
  }
  const TOWER: Vec3 = [0.42, 1.24, FRONT + 0.07];
  scene.add(box(TOWER[0], 0.75, FRONT - 0.16, 0.22, 0.77, 0.22, 0.01), (x, y, z, nx, ny, nz) => (Math.abs(Math.abs(x - TOWER[0]) - 0.2) < 0.03 || y > 1.46 || Math.abs(y - 0.98) < 0.025 ? { mat: cream, tone: 1.0 } : courses(brick, 0.16, 0.08)(x, y, z, nx, ny, nz)));
  scene.add(box(TOWER[0], 1.53, FRONT - 0.16, 0.26, 0.026, 0.26, 0.006), { mat: cream, tone: 1.06 });
  scene.add(shape((x, y, z) => Math.max((Math.max(Math.abs(x - TOWER[0]), Math.abs(z - FRONT + 0.16)) * 0.42 + (y - 1.98) * 0.235) / 0.481, 1.55 - y), [TOWER[0], 1.72, FRONT - 0.16], 0.42), (_x, y) => ({ mat: copper, tone: fract(y / 0.075) < 0.18 ? 0.84 : 1.04 }));
  scene.add(sphere(TOWER[0], 2.0, FRONT - 0.16, 0.028), { mat: brass, tone: 1.4 });
  for (const y of [0.32, 0.66]) addPane(TOWER[0], y, FRONT + 0.075, 0.1, 0.17);
  const CLOCK = 0.165;
  scene.add(tipped(cylinder(TOWER[0], TOWER[1], TOWER[2], CLOCK + 0.026, 0.024, 0.006), TOWER, [1, 0, 0], Math.PI / 2), (x, y) => (flat(x - TOWER[0], y - TOWER[1]) > CLOCK - 0.004 ? { mat: brass, tone: 1.2 } : { mat: line.light, tone: 0.94 }), { shadow: false });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; for (const r of i % 3 ? [0.14] : [0.125, 0.14]) dot(TOWER[0] + Math.sin(a) * r, TOWER[1] + Math.cos(a) * r, TOWER[2] + 0.032, black, 0.012); }
  const hands = (["hour", "minute"] as const).map((hand) => scene.part({ pivot: TOWER, axis: [0, 0, 1], hand }));
  for (let r = -0.02; r < 0.125; r += 0.012) {
    if (r < 0.085) for (const w of [-0.007, 0.007]) scene.disc({ at: [TOWER[0] + w, TOWER[1] + r, TOWER[2] + 0.04], faces: [0, 0.1, 1], r: 0.013, mat: black, moves: DISC.part + hands[0] });
    scene.disc({ at: [TOWER[0], TOWER[1] + r, TOWER[2] + 0.046], faces: [0, 0.1, 1], r: 0.0115, mat: red, moves: DISC.part + hands[1] });
  }
  // The town behind it.
  for (const [x, w, h] of [[-4.5, 0.36, 0.8], [-3.72, 0.3, 1.24], [-3.1, 0.26, 1.0], [-2.42, 0.28, 1.34], [1.0, 0.22, 1.12], [1.5, 0.24, 1.38], [2.1, 0.28, 1.08], [2.8, 0.34, 1.3], [3.6, 0.34, 0.9], [4.3, 0.28, 0.66]] as const) {
    scene.add(box(x, h / 2, -1.72, w, h / 2, 0.16, 0.01), (_x, y) => ({ mat: slate, tone: y > h - 0.07 ? 1.2 : 0.92 }));
    for (let i = 0; i < 5; i++) if (kit.rnd() < 0.62) addPane(x + (i % 2 ? 0.4 : -0.4) * w, h - 0.16 - 0.17 * Math.floor(i / 2), -1.55, 0.065, 0.08);
  }

  // ── lamps on both platforms ──
  for (const [x, z] of [[-3.42, 1.2], [-1.42, 1.24], [0.94, 1.24], [-2.0, -0.46], [-0.12, -0.46], [1.5, -0.46]] as const) {
    scene.add(together(pole([x, UP - 0.02, z], [x, UP + 0.56, z], 0.019, 0.013), cylinder(x, UP + 0.03, z, 0.036, 0.03, 0.006)), iron);
    scene.add(sphere(x, UP + 0.61, z, 0.052), lamps, { shadow: false });
    scene.add(cone(x, UP + 0.675, z, 0.04, 0.004, 0.018), iron, { shadow: false });
    scene.lamp([x, UP + 0.6, z], { reach: 0.85, power: 1.0, group: 1, halo: 0.42 });
  }
  scene.lamp([ROOM.x, -0.14, 1.36], { reach: 0.9, power: 0.8 });

  // ── a footbridge over the tracks, with two children waving from it ──
  const [BRIDGE, OVER] = [2.2, 0.84];
  scene.add(box(BRIDGE, OVER - 0.02, 0.2, 0.18, 0.024, 0.84, 0.006), (_x, _y, z, _nx, up) => (up > 0.5 ? { mat: cream, tone: fract(z / 0.14) < 0.16 ? 0.7 : 0.95 } : { mat: copper, tone: 0.9 }));
  for (const s of [-1, 1]) {
    const x = BRIDGE + s * 0.175;
    scene.add(together(pole([x, OVER + 0.17, -0.64], [x, OVER + 0.17, 1.03], 0.013), ...[-0.62, -0.2, 0.2, 0.6, 1.02].map((z) => pole([x, OVER, z], [x, OVER + 0.17, z], 0.011))), iron);
    for (const z of [-0.5, 0.92]) scene.add(pole([BRIDGE + s * 0.14, 0, z], [BRIDGE + s * 0.14, OVER - 0.03, z], 0.022), { mat: copper, tone: 0.9 });
  }
  const STEPS = 10;
  for (const z of [-0.5, 0.92]) {
    const [foot, head]: Vec3[] = [[BRIDGE - 0.18 - STEPS * 0.09, UP, z - 0.07], [BRIDGE - 0.18, OVER - 0.03, z - 0.07]];
    scene.add(pole(foot, head, 0.022), { mat: copper, tone: 0.86 });
    for (let i = 0; i < STEPS; i++) scene.add(box(foot[0] + (i + 0.5) * 0.09, UP + ((OVER - UP) * (i + 1)) / (STEPS + 0.3), z, 0.05, 0.018, 0.1, 0.004), { mat: cream, tone: 1.02 });
    scene.add(together(pole([foot[0], foot[1] + 0.23, z + 0.1], [head[0], head[1] + 0.2, z + 0.1], 0.011), pole([foot[0], foot[1], z + 0.1], [foot[0], foot[1] + 0.23, z + 0.1], 0.013)), iron);
  }
  const children = scene.part();
  scene.put(person(kit, { coat: red, legs: "dark", hat: "cap", hatMat: blue, wave: true }), [BRIDGE - 0.07, OVER, 0.56], { yaw: -0.3, size: 0.58, part: children });
  scene.put(person(kit, { coat: pink, legs: "metal", hat: "none", wave: true }), [BRIDGE + 0.08, OVER, 0.42], { yaw: 0.1, size: 0.52, part: children });

  // ── people waiting ──
  const suitcase = (mat: number, w = 0.1, h = 0.075): Thing =>
    new Thing()
      .add(box(0, h / 2, 0, w, h / 2, 0.04, 0.01), (x) => ({ mat: Math.abs(Math.abs(x) - w * 0.62) < 0.012 ? dark : mat, tone: 1.05 }))
      .add(box(0, h + 0.008, 0, 0.026, 0.008, 0.01, 0.003), dark);
  const coats = [blue, pink, leather, red, copper, cream, metal];
  const crowd: [number, number, number, number][] = [[-3.72, -0.56, 0.3, 0.66], [-1.62, -0.62, -0.5, 0.7], [-1.36, -0.6, 0.6, 0.66], [-0.52, -0.58, 0.2, 0.7], [0.32, -0.6, -0.4, 0.62], [0.78, -0.62, 0.4, 0.7], [-0.02, 0.92, 0.5, 0.68], [2.5, 1.12, -0.7, 0.66]];
  for (const [i, [x, z, yaw, size]] of crowd.entries()) {
    scene.put(person(kit, { coat: coats[i % 7], legs: i % 2 ? "dark" : "metal", hat: (["cap", "straw", "none", "hood"] as const)[i % 4], hatMat: coats[(i * 3 + 1) % 7] }), [x, UP, z], { yaw, size });
    if (i % 3 !== 2) scene.put(suitcase(coats[(i * 2 + 2) % 7]), [x + 0.14, UP, z + 0.03], { yaw: 0.2 * i, size: 0.86 });
  }

  // ── the guard and the board ──
  const W: Vec3 = [-2.42, UP, -0.5];
  scene.put(person(kit, { coat: blue, legs: "black", hat: "cap", hatMat: red }), W, { yaw: 0.25, size: 0.8 });
  const flag = scene.part({ pivot: [W[0] + 0.06, UP + 0.22, W[2] + 0.04], axis: [0, 0, 1] });
  scene.add(capsule([W[0] + 0.055, UP + 0.22, W[2] + 0.03], [W[0] + 0.14, UP + 0.15, W[2] + 0.07], 0.018), blue, { part: flag });
  scene.add(pole([W[0] + 0.14, UP + 0.15, W[2] + 0.07], [W[0] + 0.27, UP + 0.07, W[2] + 0.07], 0.009), dark, { part: flag });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) scene.disc({ at: [W[0] + 0.18 + i * 0.018 + j * 0.009, UP + 0.12 - i * 0.011 + j * 0.0165, W[2] + 0.08], faces: [0, 0.1, 1], r: 0.0135, mat: copper, tone: 1.2, moves: DISC.part + flag });
  const B: Vec3 = [-3.02, 0.86, -0.5];
  const board = scene.part({ pivot: B, axis: [1, 0, 0] });
  for (const s of [-1, 1]) scene.add(pole([B[0] + s * 0.38, UP - 0.02, B[2]], [B[0] + s * 0.38, B[1] + 0.2, B[2]], 0.018), iron);
  scene.add(box(B[0], B[1], B[2], 0.35, 0.165, 0.02, 0.008), black, { part: board });
  const trainsTo = [["1101110111000101", "1011110110000111", "1110110011100011", "1111011011000110"], ["1110111100001101", "1101011110000101", "1111101100000111", "1011101111000011"]];
  for (const [side, rows] of trainsTo.entries()) rows.forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") scene.disc({ at: [B[0] + (side ? -1 : 1) * (-0.3 + i * 0.04), B[1] + (side ? -1 : 1) * (0.112 - j * 0.075), B[2] + (side ? -0.026 : 0.026)], faces: [0, 0, side ? -1 : 1], r: 0.0185, mat: i < 3 ? white : i > 11 ? (j === 1 ? red : copper) : lit, light: [1, 1, 0, 0], moves: DISC.part + board }); }));

  // ── on the platform in front: coffee, suitcases, music, a dog, pigeons ──
  const C: Vec3 = [-3.86, UP, 1.05];
  scene.add(box(C[0], UP + 0.15, C[2], 0.2, 0.1, 0.1, 0.012), (x, y) => ({ mat: y > UP + 0.23 ? cream : copper, tone: fract(x / 0.1) < 0.12 ? 0.8 : 1 }));
  scene.add(together(...[-0.12, 0.12].map((x) => tipped(cylinder(C[0] + x, UP + 0.05, C[2] + 0.1, 0.052, 0.012, 0.004), [C[0] + x, UP + 0.05, C[2] + 0.1], [1, 0, 0], Math.PI / 2))), black);
  for (const s of [-1, 1]) scene.add(pole([C[0] + s * 0.18, UP + 0.2, C[2] - 0.06], [C[0] + s * 0.18, UP + 0.5, C[2] - 0.06], 0.011), metal);
  scene.add(shape((x, y, z) => Math.max(Math.abs((y - UP - 0.5) * 0.94 + (z - C[2]) * 0.34) - 0.014, Math.abs(x - C[0]) - 0.25, Math.abs(z - C[2]) - 0.16), [C[0], UP + 0.5, C[2]], 0.32), (x) => ({ mat: fract(x / 0.12) < 0.5 ? red : cream, tone: 1.05 }));
  scene.add(together(cylinder(C[0] - 0.09, UP + 0.3, C[2], 0.045, 0.05, 0.008), sphere(C[0] - 0.09, UP + 0.355, C[2], 0.03)), { mat: brass, tone: 1.35 });
  for (const x of [0.02, 0.07, 0.12]) scene.add(cylinder(C[0] + x, UP + 0.265, C[2] + 0.05, 0.017, 0.018, 0.003), white);
  scene.put(kit.steam(7, 0.02), [C[0] - 0.09, UP + 0.4, C[2]]);
  scene.put(person(kit, { coat: "white", legs: "dark", hat: "cap", hatMat: red, wave: true }), [C[0] + 0.04, UP, C[2] - 0.17], { size: 0.72 });

  const S: Vec3 = [-2.7, UP, 1.08];
  const [pile, topmost] = [scene.part({ pivot: [S[0], UP + 0.05, S[2]], axis: [0, 0, 1] }), scene.part({ pivot: [S[0], UP + 0.5, S[2]], axis: [0, 0, 1] })];
  scene.add(together(box(S[0], UP + 0.055, S[2], 0.17, 0.012, 0.07, 0.004), pole([S[0] - 0.17, UP + 0.05, S[2]], [S[0] - 0.24, UP + 0.32, S[2]], 0.012)), { mat: metal, tone: 0.9 });
  for (const x of [-0.11, 0.11]) scene.add(tipped(cylinder(S[0] + x, UP + 0.032, S[2] + 0.06, 0.032, 0.012, 0.003), [S[0] + x, UP + 0.032, S[2] + 0.06], [1, 0, 0], Math.PI / 2), black);
  let stack = UP + 0.068;
  for (const [i, [mat, w, h]] of ([[leather, 0.15, 0.1], [blue, 0.12, 0.08], [red, 0.14, 0.075], [copper, 0.1, 0.085], [cream, 0.115, 0.07]] as const).entries()) { scene.put(suitcase(mat, w, h), [S[0] + 0.016 * Math.sin(i * 2.4), stack, S[2]], { yaw: 0.14 * Math.sin(i * 1.7), part: pile }); stack += h + 0.004; }
  scene.add(cylinder(S[0], stack + 0.04, S[2], 0.062, 0.036, 0.008), { mat: pink, tone: 1.1 }, { part: topmost });
  scene.add(together(cylinder(S[0], stack + 0.08, S[2], 0.068, 0.008, 0.003), sphere(S[0], stack + 0.095, S[2], 0.014)), { mat: white, tone: 1.1 }, { part: topmost });
  scene.put(person(kit, { coat: red, legs: "black", hat: "cap", hatMat: "black" }), [S[0] - 0.32, UP, S[2]], { yaw: 1.2, size: 0.76 });

  const A: Vec3 = [-1.9, UP, 1.1];
  scene.put(suitcase(leather, 0.13, 0.12), [A[0], UP, A[2] - 0.02]);
  scene.put(person(kit, { coat: blue, legs: "dark", hat: "straw", hatMat: "black", sits: true }), [A[0], UP + 0.07, A[2]], { yaw: 0.1, size: 0.86 });
  const bellows = scene.part({ pivot: [A[0], UP + 0.18, A[2] + 0.09], axis: [0, 0, 1], swing: 0.09, beats: 8 });
  scene.add(box(A[0], UP + 0.2, A[2] + 0.095, 0.115, 0.06, 0.035, 0.008), (x) => (Math.abs(x - A[0]) > 0.08 ? { mat: red, tone: 1.1 } : { mat: white, tone: fract((x - A[0]) / 0.03) < 0.42 ? 0.6 : 1.05 }), { part: bellows });
  scene.add(ellipsoid(A[0] + 0.24, UP + 0.015, A[2] + 0.12, 0.07, 0.016, 0.05), black);
  for (const [x, z] of [[0.22, 0.11], [0.26, 0.13], [0.245, 0.09]]) scene.disc({ at: [A[0] + x, UP + 0.036, A[2] + z], faces: [0, 1, 0.4], r: 0.012, mat: brass, tone: 1.4 });

  const [HOUND, OWNER]: Vec3[] = [[-1.12, UP, 1.16], [-0.36, UP, 1.14]];
  const dog = scene.part({ pivot: HOUND });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0, 0.125, -0.02, 0.044, 0.046, 0.1), ellipsoid(0, 0.205, 0.095, 0.044, 0.042, 0.046), ellipsoid(0, 0.19, 0.145, 0.024, 0.022, 0.03)), (x, y, z) => ({ mat: (z < 0.02 && z > -0.08 && y > 0.12) || (z > 0.08 && x > 0.012 && y > 0.2) ? leather : white, tone: 1.06 }))
    .add(together(...[[-1, 0.055], [1, 0.055], [-1, -0.085], [1, -0.085]].map(([s, z]) => capsule([s * 0.026, 0.1, z], [s * 0.028, 0.012, z + 0.008], 0.0145))), { mat: white, tone: 0.96 })
    .add(together(ellipsoid(-0.044, 0.2, 0.085, 0.012, 0.034, 0.022), ellipsoid(0.044, 0.2, 0.085, 0.012, 0.034, 0.022)), dark)
    .add(capsule([0, 0.15, -0.11], [0, 0.24, -0.17], 0.014), { mat: white, tone: 1 })
    .add(tipped(ring(0, 0.165, 0.062, 0.042, 0.01), [0, 0.165, 0.062], [1, 0, 0], 1.0), red)
    .disc({ at: [0, 0.2, 0.174], faces: [0, 0.2, 1], r: 0.011, mat: black })
    .disc({ at: [-0.028, 0.222, 0.13], faces: [-0.6, 0.2, 1], r: 0.0095, mat: black })
    .disc({ at: [0.028, 0.222, 0.13], faces: [0.6, 0.2, 1], r: 0.0095, mat: black }), HOUND, { yaw: Math.PI / 2 - 0.3, size: 1.15, part: dog });
  scene.put(person(kit, { coat: "metal", legs: "dark", hat: "none", wave: true }), OWNER, { yaw: -0.9, size: 0.8 });
  scene.put(suitcase(pink), [OWNER[0] + 0.17, UP, OWNER[2]], { yaw: 0.3 });

  const flock = [0, 1].map((k) => scene.part({ pivot: [0.5 + k * 0.1, UP, 1.24], axis: [0, 1, 0] }));
  for (const [i, [x, z, yaw]] of ([[0.26, 1.18, 0.9], [0.46, 1.34, 1.9], [0.66, 1.18, -1.1], [0.84, 1.36, -1.7], [0.5, 1.1, 1.2]] as const).entries()) scene.put(kit.bird("metal", "white", "brass"), [x, UP, z], { yaw, size: 0.8, part: flock[i % 2] });

  const T: Vec3 = [BRIDGE - 0.26, OVER - 0.03, 0.92];
  const runaway = scene.part({ pivot: [T[0], T[1] + 0.05, T[2]], axis: [0, 0, 1] });
  scene.put(suitcase(red, 0.085, 0.11), T, { part: runaway });

  // ── what nobody has come back for ──
  const L = ROOM.low;
  const [some, others] = [scene.part(), scene.part()];
  const shelf = (x: number, thing: Thing, part: number, o: { yaw?: number; size?: number } = {}) => scene.put(thing, [x, L, 1.36], { yaw: o.yaw, size: 1.22 * (o.size ?? 1), part });
  shelf(-0.64, new Thing()
    .add(melted(0.02, ellipsoid(0, 0.1, 0, 0.066, 0.075, 0.056), sphere(0, 0.215, 0.005, 0.06)), leather)
    .add(together(sphere(-0.047, 0.262, 0, 0.022), sphere(0.047, 0.262, 0, 0.022), capsule([-0.06, 0.13, 0.02], [-0.1, 0.08, 0.05], 0.022), capsule([0.06, 0.13, 0.02], [0.1, 0.08, 0.05], 0.022), capsule([-0.035, 0.03, 0.02], [-0.06, 0.025, 0.09], 0.026), capsule([0.035, 0.03, 0.02], [0.06, 0.025, 0.09], 0.026)), { mat: leather, tone: 0.9 })
    .add(ellipsoid(0, 0.2, 0.055, 0.026, 0.02, 0.018), { mat: cream, tone: 0.9 })
    .disc({ at: [-0.022, 0.228, 0.062], faces: [0, 0.1, 1], r: 0.0095, mat: black })
    .disc({ at: [0.022, 0.228, 0.062], faces: [0, 0.1, 1], r: 0.0095, mat: black })
    .disc({ at: [0, 0.205, 0.076], faces: [0, 0.1, 1], r: 0.0095, mat: black }), some, { yaw: 0.15 });
  shelf(-0.27, new Thing()
    .add(shape((x, y, z) => { const r = flat(x, z); return Math.max(Math.abs(y - 0.24 + r * r * 3.4) - 0.012, r - 0.15 + 0.012 * Math.cos(Math.atan2(z, x) * 8)) * 0.5; }, [0, 0.21, 0], 0.18), (x, _y, z) => ({ mat: Math.floor(fract(Math.atan2(z, x) / 6.2832 + 1) * 8) % 2 ? red : cream, tone: 1.05 }))
    .add(together(pole([0, 0.02, 0], [0, 0.27, 0], 0.01), pole([0, 0.02, 0], [0.04, 0.02, 0], 0.01)), dark), others, { yaw: 0.2 });
  shelf(0.14, new Thing().add(sphere(0, 0.16, 0, 0.095), (x, y, z) => ({ mat: noise(x * 11 + 4, y * 11, z * 11) > 0.08 ? copper : blue, tone: 1.15 })).add(together(cone(0, 0.025, 0, 0.055, 0.02, 0.025), tipped(ring(0, 0.16, 0, 0.115, 0.009), [0, 0.16, 0], [0, 0, 1], Math.PI / 2 - 0.4)), { mat: brass, tone: 1.2 }), some);
  shelf(0.52, new Thing()
    .add(shape((x, y, z) => { const v = clamp((y - 0.12) / 0.15, 0, 1); return Math.max(Math.abs(flat(x, z - 0.02) - 0.02 - 0.1 * v * v) - 0.012, 0.12 - y, y - 0.27) * 0.6; }, [0, 0.2, 0.02], 0.16), { mat: brass, tone: 1.45 })
    .add(box(0, 0.05, 0, 0.085, 0.05, 0.065, 0.01), leather)
    .add(cylinder(0, 0.106, 0, 0.07, 0.008, 0.003), black), others, { yaw: -0.2 });
  shelf(0.86, new Thing()
    .add(melted(0.03, ellipsoid(0, 0.1, -0.02, 0.05, 0.06, 0.075), capsule([0, 0.14, 0.02], [0, 0.23, 0.05], 0.026), ellipsoid(0, 0.245, 0.085, 0.026, 0.024, 0.045), capsule([0, 0.08, -0.08], [0, 0.05, -0.17], 0.018), capsule([-0.03, 0.06, 0], [-0.034, 0.01, 0.02], 0.02), capsule([0.03, 0.06, 0], [0.034, 0.01, 0.02], 0.02)), { mat: copper, tone: 1.15 })
    .disc({ at: [0.024, 0.256, 0.09], faces: [1, 0.2, 0.4], r: 0.01, mat: black }), some, { yaw: 0.9, size: 1.05 });
  scene.put(person(kit, { coat: blue, legs: "dark", hat: "cap", hatMat: red }), [1.12, L, 1.24], { yaw: -0.4, size: 0.8 });
  scene.add(ellipsoid(ROOM.x, ROOM.high - 0.03, 1.4, 0.05, 0.022, 0.04), lit, { shadow: false });

  // ── what a touch throws up ──
  const picture = (rows: string[], at: Vec3, mat: number, o: { gap: number; r: number; start?: number; way?: number }) => rows.flatMap((row, j) => [...row].flatMap((on, i) => (on === "1" ? [{ at: [at[0] + (i - row.length / 2) * o.gap, at[1] - j * o.gap, at[2]] as Vec3, faces: [o.way ?? 0, 0.2, 0.3] as Vec3, r: o.r, mat, start: o.start ?? 0 }] : [])));
  const notes = burstOf(scene, { speed: 0.02, gravity: -0.24, seconds: 3.2 }, [...picture(NOTE, [A[0] - 0.15, UP + 0.6, A[2] + 0.1], lit, { gap: 0.04, r: 0.029, way: -0.6 }), ...picture(NOTE, [A[0] + 0.17, UP + 0.68, A[2] + 0.1], red, { gap: 0.04, r: 0.029, way: 0.6, start: 1 })]);
  const hearts = burstOf(scene, { speed: 0.02, gravity: -0.22, seconds: 2.8 }, [...picture(HEART, [OWNER[0] - 0.14, UP + 0.6, OWNER[2]], red, { gap: 0.032, r: 0.024 }), ...picture(HEART, [OWNER[0] + 0.1, UP + 0.72, OWNER[2]], pink, { gap: 0.032, r: 0.024, start: 1 })]);
  const socks = scene.burst({ at: [S[0] + 0.02, stack, S[2] + 0.05], count: 34, mat: [red, blue, white, pink], r: 0.028, speed: 0.78, gravity: 1.7, seconds: 1.5, spread: 0.9, wide: 0.06 });
  const ringOf = (at: Vec3, r: number, count: number, mat: number) => Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2; return { at: [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.019, mat, light: [1, 0.9, 0, 0] as [number, number, number, number] }; });
  const whistle = burstOf(scene, { speed: 0.5, gravity: 0, seconds: 1.1 }, ringOf([W[0], UP + 0.32, W[2] + 0.1], 0.06, 24, white));
  const strike = burstOf(scene, { speed: 0.6, gravity: 0, seconds: 1.6 }, ringOf([TOWER[0], TOWER[1], TOWER[2] + 0.06], CLOCK + 0.03, 34, lit));
  const papers = scene.burst({ at: [-0.9, UP + 0.1, 1.0], count: 54, mat: white, r: 0.044, speed: 0.75, gravity: 0.5, seconds: 3, spread: 1.2, wide: 0.9, way: [0.5, 1, 0.1], light: [1, 0.9, 0, 0] });
  const cloud = scene.burst({ at: [BRIDGE - 0.2, 0.66, 0.42], count: 120, mat: line.steam, r: 0.064, speed: 0.4, gravity: -0.16, seconds: 2.4, spread: 1.1, wide: 0.3, light: [1, 0.8, 0, 0] });
  const dust = scene.burst({ at: [ROOM.x, L + 0.12, 1.42], count: 40, mat: [slab, cream], r: 0.019, speed: 0.5, gravity: 0.9, seconds: 1.3, spread: 1.4, wide: 0.5, way: [0, 1, 0.3] });

  // ── what to touch ──
  line.calls(
    [act.burst(papers, line.steamAt(-0.9)), act.burst(cloud, line.steamAt(BRIDGE - 0.4)), act.hop(children, 0.4, 0.06, { after: line.steamAt(BRIDGE - 1) }), act.hop(children, 0.4, 0.06, { after: line.steamAt(BRIDGE - 0.3) })],
    [act.burst(papers, line.expressAt(-0.6)), act.hop(children, 0.4, 0.06, { after: line.expressAt(BRIDGE) }), act.swing(flag, 1.4, { turn: 0.3, after: line.expressAt(W[0]) })]
  );
  scene.spot("Make the station clock strike", TOWER, 0.3, act.spin(hands[1], 3, -1), act.burst(strike), act.burst(strike, 1.7));
  scene.spot("Switch the platform lamps", [-0.12, UP + 0.58, -0.46], 0.2, act.lamps(1));
  scene.spot("Blow the guard's whistle", [W[0], UP + 0.24, W[2] + 0.05], 0.27, act.burst(whistle), act.go(flag, 2.6, { turn: 1.9 }), act.burst(whistle, 1.2));
  scene.spot("Flip the departure board", B, 0.36, act.flip(board, 0.8, { turn: Math.PI }));
  scene.spot("Topple the tower of suitcases", [S[0], UP + 0.3, S[2]], 0.28, act.swing(pile, 2.6, { turn: 0.16 }), act.hop(topmost, 1.1, 0.3, { turn: 0.6 }), act.burst(socks, 0.25));
  scene.spot("Play the accordion", [A[0], UP + 0.24, A[2] + 0.05], 0.27, act.swing(bellows, 3.4, { turn: 0.34 }), act.burst(notes));
  scene.spot("Let the dog find its person", [HOUND[0], UP + 0.14, HOUND[2]], 0.28, ...roundTrip(dog, 5, [OWNER[0] - HOUND[0] - 0.2, 0, 0]), ...[0.25, 0.6, 0.95, 1.95, 2.4].map((after) => act.hop(dog, 0.32, after > 1.5 ? 0.13 : 0.05, { after })), act.burst(hearts, 1.7));
  scene.spot("Scare the pigeons", [0.5, UP + 0.06, 1.26], 0.3, act.go(flock[0], 6, { move: [-1.1, 1.7, -0.9], turn: 1.2 }), act.go(flock[1], 6.4, { move: [1.2, 1.8, -1.0], turn: -0.9, after: 0.12 }));
  scene.spot("Send a suitcase down the steps", [T[0], T[1] + 0.06, T[2]], 0.24, act.go(runaway, 4.4, { move: [-0.82, -(OVER - UP) + 0.03, 0] }), ...[0, 1, 2, 3, 4].map((i) => act.hop(runaway, 0.32, 0.055, { turn: i % 2 ? 0.2 : -0.2, after: i * 0.32 })));
  scene.spot("Rummage through the lost property", [ROOM.x, L + 0.16, 1.42], 0.52, act.burst(dust), ...[0, 0.6, 1.2].flatMap((after, i) => [act.hop(some, 0.5, 0.09 - i * 0.02, { after }), act.hop(others, 0.5, 0.09 - i * 0.02, { after: after + 0.28 })]));
  return scene;

  function addPane(x: number, y: number, z: number, wide: number, high: number): void {
    const t = new Thing();
    pane(t, kit, x, y, z, wide, high);
    scene.put(t);
  }
}
