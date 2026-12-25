import { mouseOf } from "../animals";
import { burstOf, lathe, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, together, without, type Vec3 } from "../shapes";
import { picture } from "../street";

/** The board: half its width and depth. Its top is at 0. */
const [W, D] = [2.7, 1.85];

export function circuitCity(): Scene {
  const scene = new Scene("circuit-city", "Circuit city", { rock: "#6E7688", grass: "#1F7A54", wall: "#E9E2CF", roof: "#C2553E", wood: "#C78B52", water: "#3FB7EC", light: "#FFC84F", pine: "#1C2438", cloth: "#FF5148", bloom: "#D06BFF", metal: "#AEB6C6", snow: "#F2F7FF" });
  scene.about = "A town on a circuit board: chips for houses, a fan on the tallest tower. Lead the ladybird and the lamps come on.";
  scene.words = "circuit board computer chip processor electronics city town robot led lights technology fan ladybird bug gold green hacker";
  scene.view = { yaw: 0.5, pitch: 0.56, distance: 17, target: [0, 0.3, 0] };
  scene.light = "night";
  scene.key = [-0.45, 0.76, 0.46];
  scene.lampColour = "#FFE0A6";
  scene.sky = skyLike("pattern-midnight-tiles", { stops: ["#05080F", "#0A1626", "#12304A", "#1D5A78"], loop: 60 });
  const kit = new Kit(scene, 555);
  const [white, black, iron] = [kit.mat("white"), kit.mat("black", { gain: 0.34, grain: 0.03 }), kit.mat("iron", { gain: 0.95 })];
  const board = kit.mat("board", { surface: "grass", gain: 0.78, glow: 0.1, grain: 0.03 });
  const gold = kit.mat("gold", { surface: "light", gain: 0.86, glow: 0.26, grain: 0.02 });
  const tin = kit.mat("tin", { surface: "metal", gain: 1.06, glow: 0.06, grain: 0.03 });
  const chip = kit.mat("chip", { surface: "pine", gain: 1.02, grain: 0.05 });
  const cap = kit.mat("cap", { surface: "water", gain: 0.62, glow: 0.08, grain: 0.03 });
  const clay = kit.mat("clay", { surface: "wood", gain: 1.05, glow: 0.12, grain: 0.03 });
  const [red, plum, cream] = [kit.mat("cloth", { gain: 0.9, glow: 0.14 }), kit.mat("plum", { surface: "bloom", gain: 0.62, glow: 0.14, grain: 0.03 }), kit.mat("trim")];
  const label = kit.mat("label", { surface: "snow", gain: 0.86, glow: 0.5, grain: 0 });
  const win = kit.mat("window", { surface: "light", gain: 1, glow: 0.72, group: 1, grain: 0 });
  const dim = { r: kit.mat("dimred", { surface: "cloth", gain: 0.5, glow: 0.1 }), g: kit.mat("dimgreen", { surface: "grass", gain: 1.1, glow: 0.1 }), b: kit.mat("dimblue", { surface: "water", gain: 0.5, glow: 0.1 }), y: kit.mat("dimgold", { surface: "light", gain: 0.44, glow: 0.1 }), p: kit.mat("dimplum", { surface: "bloom", gain: 0.44, glow: 0.1 }) };
  const lit = { r: kit.mat("red", { surface: "cloth", gain: 1.2, glow: 0.6, grain: 0, soft: true }), g: kit.mat("green", { surface: "grass", gain: 2, glow: 0.86, grain: 0, soft: true }), b: kit.mat("blue", { surface: "water", gain: 1.2, glow: 0.76, grain: 0, soft: true }), y: kit.mat("yellow", { surface: "light", gain: 1.1, glow: 0.76, grain: 0, soft: true }), p: kit.mat("violet", { surface: "bloom", gain: 1.1, glow: 0.76, grain: 0, soft: true }) };
  type Lamp = keyof typeof lit;

  // ── the board, with gold lines that turn by an eighth ──
  const lines: [number, number][][] = [
    [[-2.6, 1.3], [-1.5, 1.3], [-1.1, 0.9], [-0.3, 0.9], [0.1, 1.3], [1.3, 1.3], [1.7, 0.9], [2.6, 0.9]],
    [[-2.6, 0.5], [-1.9, 0.5], [-1.5, 0.1], [-0.75, 0.1]],
    [[0.85, 0.1], [1.4, 0.1], [1.8, 0.3], [2.6, 0.3]],
    [[-1.9, -1.75], [-1.9, -0.9], [-1.5, -0.5], [-0.75, -0.5]],
    [[0.85, -0.4], [1.2, -0.4], [1.5, -0.7], [2.6, -0.7]],
    [[0.05, -0.95], [0.05, -1.3], [0.4, -1.65], [2.2, -1.65]],
    [[-2.6, -0.3], [-2.2, -0.3], [-1.9, 0.0], [-1.9, 0.5]],
    [[-0.3, 0.75], [-0.3, 0.9]], [[0.4, 0.75], [0.4, 1.3]], [[1.3, 1.3], [1.3, 1.75]], [[-0.8, 1.75], [-0.8, 0.9]],
  ];
  const toLine = (x: number, z: number) => Math.min(...lines.flatMap((l) => l.slice(1).map(([bx, bz], i) => { const [ax, az] = l[i]; const [dx, dz] = [bx - ax, bz - az]; const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return flat(x - ax - dx * t, z - az - dz * t); })));
  const vias: [number, number][] = [...lines.flatMap((l) => [l[0], l[l.length - 1]]), [-2.3, 0.9], [2.3, -1.2], [-2.35, -1.2], [2.35, 1.5]];
  scene.add(box(0, -0.06, 0, W, 0.06, D, 0.03), (x, y, z, _nx, ny) => {
    if (ny < -0.5) return null;
    if (ny < 0.5) return { mat: board, tone: Math.abs(y + 0.06) < 0.014 ? 1.3 : 0.7 };
    const via = Math.min(...vias.map(([a, b]) => flat(x - a, z - b)));
    if (via < 0.032) return { mat: black, tone: 1 };
    const l = toLine(x, z);
    if (via < 0.07 || l < 0.026) return { mat: gold, tone: 1 };
    if (Math.max(Math.abs(x) - W + 0.1, Math.abs(z) - D + 0.1) > -0.012 && Math.max(Math.abs(x) - W + 0.1, Math.abs(z) - D + 0.1) < 0.012) return { mat: cream, tone: 0.7 };
    // Thinner lines beside them, a shade lighter than the board.
    return { mat: board, tone: l > 0.085 && l < 0.112 ? 1.36 : Math.abs(fract((x + z) / 0.42) - 0.5) < 0.03 && noise(x, 3, z) > 0.1 ? 1.2 : 0.96 };
  });
  for (const [x, z] of [[-W + 0.24, -D + 0.24], [W - 0.24, -D + 0.24], [-W + 0.24, D - 0.24], [W - 0.24, D - 0.24]]) scene.add(ring(x, 0.012, z, 0.1, 0.03), { mat: gold, tone: 1.1 });

  /** A black chip with silver legs along two sides or all four; its long sides lie along x. */
  function chipAt(x: number, z: number, a: number, b: number, h: number, o: { four?: boolean; rows?: number } = {}): void {
    scene.add(box(x, h / 2 + 0.03, z, a, h / 2, b, 0.02), (px, py, pz, _nx, ny, nz) => {
      if (ny > 0.5) return flat(px - x + a - 0.09, pz - z - b + 0.09) < 0.035 ? { mat: cream, tone: 0.8 } : { mat: chip, tone: 1.12 };
      const u = nz > 0.5 ? px - x : pz - z;
      const v = (py - 0.03) / h;
      const rows = o.rows ?? Math.max(1, Math.round(h / 0.13));
      return Math.abs(fract(u / 0.115) - 0.5) < 0.26 && Math.abs(fract(v * rows) - 0.5) < 0.24 && noise(Math.floor(u / 0.115) * 3.1 + x * 7, Math.floor(v * rows) * 2.3, z * 5) > -0.25 ? { mat: win, tone: 1 } : { mat: chip, tone: 0.9 };
    });
    const leg = (px: number, pz: number, dx: number, dz: number) => scene.add(together(box(px + dx * 0.025, 0.05, pz + dz * 0.025, dx ? 0.03 : 0.018, 0.012, dz ? 0.03 : 0.018), box(px + dx * 0.06, 0.02, pz + dz * 0.06, dx ? 0.022 : 0.018, 0.022, dz ? 0.022 : 0.018)), tin);
    for (let u = -a + 0.08; u <= a - 0.05; u += 0.115) for (const s of [-1, 1]) leg(x + u, z + s * b, 0, s);
    if (o.four) for (let u = -b + 0.08; u <= b - 0.05; u += 0.115) for (const s of [-1, 1]) leg(x + s * a, z + u, s, 0);
  }

  // ── the tower in the middle: a processor under fins of tin, with a fan on top ──
  const C: Vec3 = [0.05, 0, -0.18];
  scene.add(box(C[0], 0.045, C[2], 0.74, 0.045, 0.74, 0.02), (x, _y, z, _nx, ny) => ({ mat: ny > 0.5 && (Math.abs(fract((x - C[0]) / 0.1) - 0.5) < 0.2 && Math.abs(fract((z - C[2]) / 0.1) - 0.5) < 0.2) ? gold : board, tone: 1.2 }));
  scene.add(box(C[0], 0.13, C[2], 0.52, 0.05, 0.52, 0.02), tin);
  for (let i = 0; i < 9; i++) scene.add(box(C[0] - 0.46 + i * 0.115, 0.5, C[2], 0.022, 0.34, 0.48), (_x, y, z, _nx, ny) => ({ mat: tin, tone: ny > 0.5 ? 1.25 : 0.6 + 0.5 * ((y - 0.16) / 0.7) + 0.05 * noise(z * 9, y * 2, i) }));
  scene.add(without(box(C[0], 0.9, C[2], 0.5, 0.07, 0.5, 0.05), cylinder(C[0], 0.9, C[2], 0.44, 0.2)), (_x, _y, _z, _nx, ny) => ({ mat: chip, tone: ny > 0.5 ? 1.5 : 1.1 }));
  const F: Vec3 = [C[0], 0.92, C[2]];
  const fan = scene.part({ pivot: F, turns: 9 });
  scene.add(cylinder(F[0], F[1], F[2], 0.12, 0.05, 0.01), (x, _y, z, _nx, ny) => ({ mat: ny > 0.5 && flat(x - F[0], z - F[2]) < 0.07 ? lit.b : black, tone: 1.4 }), { part: fan });
  scene.add(shape((x, y, z) => { const [a, r] = [Math.atan2(z - F[2], x - F[0]), flat(x - F[0], z - F[2])]; const w = fract((a / (2 * Math.PI)) * 7 + 1) - 0.5; return Math.max(Math.abs(y - F[1] - 0.075 * w) - 0.013, r - 0.42, 0.1 - r, (Math.abs(w) - 0.34) * r * 0.9) * 0.7; }, F, 0.44), { mat: cap, tone: 1.25 }, { part: fan });
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) scene.add(sphere(C[0] + a * 0.43, 0.965, C[2] + b * 0.43, 0.032), { mat: tin, tone: 1.2 });
  scene.lamp([C[0], 0.98, C[2]], { reach: 0.9, power: 0.5, group: 1 });

  // ── houses made of chips ──
  chipAt(-1.75, -1.28, 0.52, 0.24, 0.34);
  chipAt(-1.75, -0.55 + 0.02, 0.3, 0.16, 0.2);
  chipAt(1.72, -1.15, 0.46, 0.3, 0.46, { four: true });
  chipAt(2.18, -0.28, 0.28, 0.2, 0.3);
  chipAt(-2.1, 0.92, 0.3, 0.2, 0.24);
  chipAt(1.98, 1.32, 0.42, 0.2, 0.2);
  scene.lamp([-1.6, 0.3, -0.85], { reach: 1, power: 0.7, group: 1 });
  scene.lamp([1.9, 0.4, -0.7], { reach: 1, power: 0.7, group: 1 });
  scene.lamp([-1.9, 0.3, 1.25], { reach: 0.9, power: 0.6, group: 1 });
  scene.lamp([1.7, 0.3, 0.95], { reach: 0.9, power: 0.6, group: 1 });

  // Towers: capacitors with a cross on their tin roofs.
  const cans: [number, number, number, number, number][] = [[-1.0, -1.42, 0.17, 0.62, 0], [-0.62, -1.52, 0.13, 0.44, 1], [-1.02, 0.42, 0.13, 0.5, 0], [1.12, -1.38, 0.13, 0.54, 1], [1.22, 0.42, 0.16, 0.66, 0], [2.42, 0.62, 0.12, 0.4, 1]];
  const tops = cans.map(([x, z, r, h, kind]) => {
    const part = scene.part({ pivot: [x, 0, z] });
    scene.add(lathe([x, 0.02, z], [[0, r * 1.02], [0.03, r * 0.94], [0.05, r], [h - 0.03, r], [h, r * 0.9]]), (px, y, pz, _nx, ny) => {
      if (ny > 0.6) return { mat: tin, tone: Math.min(Math.abs(px - x), Math.abs(pz - z)) < 0.012 ? 0.5 : 1.15 };
      const a = Math.atan2(px - x, pz - z);
      return Math.abs(a - 0.5) < 0.36 && y < h - 0.07 ? { mat: label, tone: Math.abs(a - 0.5) < 0.16 && fract(y / 0.13) < 0.4 ? 0.4 : 1 } : { mat: kind ? plum : cap, tone: 1 };
    }, { part });
    return part;
  });
  // Resistors with coloured rings, lying about like logs.
  const logs: [number, number, number, number[]][] = [[-0.6, 1.36, 0, [0, 1, 2, 3]], [-1.45, 0.68, 1, [2, 3, 0, 1]], [0.62, -1.42, 0, [3, 0, 1, 2]], [1.72, 0.62, 1, [1, 2, 3, 0]]];
  for (const [x, z, along, order] of logs) {
    const stripes = [red, gold, cap, black];
    const t = new Thing().add(melted(0.02, capsule([-0.14, 0.09, 0], [0.14, 0.09, 0], 0.05), sphere(-0.14, 0.09, 0, 0.062), sphere(0.14, 0.09, 0, 0.062)), (px) => { const k = Math.floor((px + 0.12) / 0.06); return fract((px + 0.12) / 0.06) < 0.5 && k >= 0 && k < 4 ? { mat: stripes[order[k]], tone: 1.1 } : { mat: clay, tone: 1.1 }; });
    t.add(together(...[-1, 1].flatMap((s) => [pole([s * 0.2, 0.09, 0], [s * 0.29, 0.09, 0], 0.017), pole([s * 0.29, 0.09, 0], [s * 0.29, 0, 0], 0.017)])), tin);
    scene.put(t, [x, 0.01, z], { yaw: along ? Math.PI / 2 : 0 });
  }
  // A coin cell for a town square, and a socket for a harbour.
  const B: Vec3 = [0.72, 0, 0.86];
  scene.add(together(cylinder(B[0], 0.05, B[2], 0.27, 0.04, 0.015), cylinder(B[0], 0.1, B[2], 0.23, 0.018, 0.008)), (x, y, z, _nx, ny) => ({ mat: ny > 0.5 && y > 0.1 && (Math.min(Math.abs(x - B[0]), Math.abs(z - B[2])) < 0.02 && Math.max(Math.abs(x - B[0]), Math.abs(z - B[2])) < 0.1) ? iron : tin, tone: ny > 0.5 ? 1.15 : 0.9 }));
  const J: Vec3 = [-0.62, 0, 1.74];
  scene.add(without(box(J[0], 0.13, J[2], 0.26, 0.12, 0.2, 0.02), box(J[0], 0.135, J[2] + 0.16, 0.225, 0.082, 0.24)), (_x, _y, z, _nx, ny) => ({ mat: tin, tone: ny > 0.5 ? 1.2 : z < J[2] + 0.18 ? 0.5 : 0.95 }));
  scene.add(box(J[0], 0.16, J[2] + 0.04, 0.17, 0.026, 0.15), { mat: cap, tone: 1.3 });

  // ── the ladybird that got into the works ──
  const bug = scene.follower({ home: [-0.45, 0.02, 1.06], front: [0, 0, 1], from: [-2.45, 0.02, 0.62], to: [2.45, 0.02, 1.64], speed: 1.15, strolls: 12 });
  const G: Vec3 = [-0.45, 0.02, 1.06];
  const crawls = scene.part({ pivot: G, axis: [0, 0, 1], swing: 0.05, beats: 0, with: { who: bug, pace: 24 } });
  const bird = new Thing()
    .add(ellipsoid(0, 0.085, -0.02, 0.13, 0.1, 0.15), (x, y, z) => (y < 0.055 ? { mat: black, tone: 1 } : Math.abs(x) < 0.011 || [[0.06, 0.05], [0.075, -0.05], [0.04, -0.12]].some(([a, b]) => flat(Math.abs(x) - a, z - b) < 0.028) ? { mat: black, tone: 1 } : { mat: red, tone: 1.3 }))
    .add(ellipsoid(0, 0.07, 0.14, 0.08, 0.062, 0.06), { mat: black, tone: 1.3 })
    .add(together(sphere(-0.045, 0.1, 0.17, 0.026), sphere(0.045, 0.1, 0.17, 0.026)), { mat: white, tone: 1.2 })
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.03, 0.12, 0.16], [s * 0.07, 0.19, 0.22], 0.012), sphere(s * 0.07, 0.195, 0.22, 0.02), ...[-0.1, 0, 0.09].map((z) => pole([s * 0.09, 0.05, z], [s * 0.17, 0.005, z * 1.3], 0.014))])), { mat: black, tone: 1.4 });
  for (const s of [-1, 1]) bird.disc({ at: [s * 0.045, 0.104, 0.198], faces: [0, 0.2, 1], r: 0.013, mat: black, light: [1, 1, 0, 0] });
  scene.put(bird, G, { size: 1.5, part: crawls });

  // ── sparks that run up and down the gold ──
  const track: Vec3[] = [[-2.4, 0.03, 1.3], [-1.5, 0.03, 1.3], [-1.1, 0.03, 0.9], [-0.3, 0.03, 0.9], [0.1, 0.03, 1.3], [1.3, 0.03, 1.3], [1.7, 0.03, 0.9], [2.4, 0.03, 0.9]];
  const spark = (who: number, k: Lamp, when?: "goes") => scene.add(ellipsoid(track[0][0], 0.05, track[0][2], 0.066, 0.034, 0.034), { mat: lit[k], tone: 1.2 }, { part: scene.part({ pivot: track[0], with: { who, ...(when && { when }) } }), shadow: false });
  const box2 = { home: track[0], from: [-2.45, 0.03, 0.85] as Vec3, to: [2.45, 0.03, 1.35] as Vec3, shy: { near: 0.05 } };
  const data = [scene.follower({ ...box2, speed: 1.6, round: { through: [...track, ...track.slice(1, -1).reverse()], laps: 2 } })];
  for (const gap of [1.5, 3]) data.push(scene.follower({ home: track[0], after: { who: data[0], gap } }));
  data.forEach((who, k) => spark(who, (["b", "p", "g"] as const)[k]));
  const surge = scene.follower({ ...box2, speed: 4 });
  spark(surge, "y", "goes");

  // ── lamps that come on as somebody passes ──
  const lamps: [number, number, Lamp, number][] = [[-2.42, 1.42, "r", 1], [-1.86, 1.48, "y", 1], [-1.32, 1.5, "g", 1], [-0.12, 1.5, "b", 1], [0.26, 0.98, "p", 1], [0.98, 1.56, "r", 1], [1.42, 0.98, "y", 1], [2.42, 1.02, "g", 1], [-2.42, 0.1, "b", 1.2], [-1.42, -0.12, "p", 1], [1.62, 0.02, "g", 1], [1.0, -0.86, "b", 1], [-0.62, -1.06, "y", 1], [2.42, -0.72, "r", 1.2], [0.3, -1.42, "g", 1]];
  for (const [x, z, k, size] of lamps) {
    const dome = (out: number) => melted(0.01, cylinder(x, 0.1 * size, z, 0.062 * size + out, 0.08 * size), sphere(x, 0.18 * size, z, 0.062 * size + out));
    scene.add(cylinder(x, 0.02, z, 0.078 * size, 0.014), tin);
    scene.add(dome(0), { mat: dim[k], tone: 1 });
    const on = scene.part({ pivot: [x, 0.14, z], near: { reach: 0.62, of: [bug, surge, ...data], when: "near", stays: 1.2 } });
    scene.add(dome(0.008), { mat: lit[k], tone: 1 }, { part: on, shadow: false });
    for (let i = 0; i < 26; i++) { const [a, r] = [i * 2.4, 0.1 * size + 0.0085 * i]; scene.disc({ at: [x + Math.cos(a) * r, 0.012, z + Math.sin(a) * r], faces: [0, 1, 0.4], r: 0.013, mat: lit[k], part: on, light: [1, 1, 0, 0] }); }
  }


  // ── who keeps it running ──
  const small = { white, pink: plum, black };
  const M: Vec3 = [1.08, 0.02, 1.02];
  const mender = scene.part({ pivot: M, axis: [0, 0, 1], swing: 0.05, beats: 7 });
  scene.put(mouseOf(small, cream, { small: true, cap: gold, scarf: red, tail: 1 }), M, { yaw: 0.35, size: 1.5, part: mender });
  const N: Vec3 = [-1.32, 0.02, 0.98];
  const helper = scene.part({ pivot: N, axis: [0, 0, 1], swing: 0.06, beats: 9, start: 2 });
  scene.put(mouseOf(small, iron, { small: true, cap: red, tail: -1 }), N, { yaw: 0.8, size: 1.4, part: helper });

  // ── a screen that knows a few pictures ──
  const S: Vec3 = [-1.98, 0.46, 0.42];
  const FACES = [["           ", "  xx   xx  ", " x  x x  x ", "           ", " x       x ", "  xxxxxxx  ", "    xxx    "], ["  xx   xx  ", " xxxx xxxx ", " xxxxxxxxx ", "  xxxxxxx  ", "   xxxxx   ", "    xxx    ", "     x     "], ["   xxxxx   ", "  x     x  ", " x x   x x ", " x       x ", " x  xxx  x ", "  x     x  ", "   xxxxx   "], ["     x     ", "    xxx    ", "   xxxxx   ", "  xxxxxxx  ", "    xxx    ", "    xxx    ", "    xxx    "], ["  x     x  ", "  xx   xx  ", "  xxxxxxx  ", "  x xxx x  ", "  xxxxxxx  ", "   xx xx   ", "    xxx    "]];
  const frame = new Thing().add(box(0, 0, 0, 0.44, 0.3, 0.03, 0.012), (_x, _y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 ? black : iron, tone: 1 }));
  frame.add(together(...[-1, 1].map((s) => pole([s * 0.28, 0.02 - S[1], 0], [s * 0.28, -0.28, 0], 0.024))), tin);
  scene.put(frame, S, { yaw: 0.46 });
  const faces = FACES.map((rows) => {
    const part = scene.part({ pivot: S });
    const face = new Thing();
    picture(face, rows, [0, 0, 0.04], { x: lit.b }, { size: 0.07, n: 4 });
    scene.put(face, S, { yaw: 0.46, part });
    return part;
  });

  const sparks = scene.burst({ at: [B[0], 0.16, B[2]], count: 46, mat: lit.y, r: 0.017, speed: 1.4, gravity: 2.4, seconds: 1.1, spread: 0.8, way: [0, 1, 0.2] });
  const love = burstOf(scene, { speed: 0.7, gravity: -0.1, seconds: 2.2, whole: true }, pictures(["xx xx", "xxxxx", " xxx ", "  x  "], { x: lit.r }, [0, 1, 2].map((k) => ({ at: [M[0] - 0.05 + 0.05 * k, 0.68, M[2]] as Vec3, way: [-0.4 + 0.4 * k, 1, 0.1] as Vec3, start: k * 0.3 })), 0.028));

  // ── what a touch does ──
  const R = cans[0];
  scene.spot("Spin the fan", F, 0.42, act.spin(fan, 3, 5));
  scene.spot("Send a spark along the gold", [[-1.1, 0.03, 0.9], [-0.3, 0.03, 0.9]], 0.2, ...track.slice(1).map((to, i) => act.send(surge, to, 0.45, 0.45 * i)));
  scene.spot("Switch the window lights", [1.72, 0.3, -1.05], 0.44, act.lamps(1));
  scene.spot("Bounce the towers", [R[0], 0.4, R[1]], 0.3, ...tops.map((p, i) => act.hop(p, 0.45, 0.16, { after: 0.09 * i })));
  scene.spot("Show the next face", S, 0.42, act.show(faces));
  scene.spot("Make the battery spark", [B[0], 0.12, B[2]], 0.28, act.burst(sparks), act.dim(1, 1.2, 0.05));
  scene.spot("Pat the ladybird", { who: bug, at: [G[0], 0.16, G[2]] }, 0.28, act.spin(crawls, 0.9, 1, { move: [0, 0.3, 0] }));
  scene.spot("Cheer up the mouse", [M[0], 0.27, M[2]], 0.28, act.hop(mender, 0.5, 0.14), act.burst(love));
  scene.spot("Send a mouse for a tool", [N[0], 0.25, N[2]], 0.26, act.go(helper, 3.4, { move: [-0.5, 0, 0.36], turn: 0 }), act.hop(helper, 0.4, 0.08, { after: 1.6 }));
  return scene;
}
