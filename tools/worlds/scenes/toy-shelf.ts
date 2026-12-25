import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, lathe, leaning, spelt } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";
import { COLOURS, longShelf } from "../shelf";

export function toyShelf(): Scene {
  const scene = new Scene("toy-shelf", "Toy shelf", { ...COLOURS, rock: "#AF8AEC", grass: "#84CC50", pine: "#28A396", water: "#3E97E6", bloom: "#FF84B2" });
  scene.about = "Wooden, tin and furry toys with a shelf to themselves: a car loops the loop, dolls hide in dolls and a jester dances.";
  scene.words = "toys play children nursery blocks tower rocket drummers soldiers car loop track nesting dolls music box ballerina xylophone teddy bear swing jester puppet bunny night light cat toy plane";
  const kit = new Kit(scene, 4711);
  const line = longShelf(scene, kit);
  const { pale, red, gold, black, board, tin, pink } = line;
  const [leaf, teal, blue, violet, rose, orange, lit, fur, skin, iron] = [
    kit.mat("green paint", { surface: "grass", gain: 0.98, glow: 0.4, grain: 0.04 }),
    kit.mat("teal paint", { surface: "pine", gain: 1.12, glow: 0.4, grain: 0.04 }),
    kit.mat("blue paint", { surface: "water", gain: 0.98, glow: 0.4, grain: 0.04 }),
    kit.mat("violet paint", { surface: "rock", gain: 1, glow: 0.4, grain: 0.04 }),
    kit.mat("rose paint", { surface: "bloom", gain: 1, glow: 0.44, grain: 0.04 }),
    kit.mat("orange paint", { surface: "roof", gain: 1.02, glow: 0.42, grain: 0.04 }),
    kit.mat("lit2"),
    kit.mat("plush", { surface: "wood", gain: 1.3, glow: 0.48, grain: 0.12 }),
    kit.mat("skin", { surface: "wall", gain: 0.94, glow: 0.62, grain: 0.03 }),
    kit.mat("iron"),
  ];
  const rainbow = [red, orange, gold, leaf, teal, blue, violet, rose];
  const ink = { mat: black, light: [1, 1, 0, 0] as [number, number, number, number] };
  /** Two eyes, a smile and pink cheeks on something round, seen from the front. */
  const face = (t: Thing, at: Vec3, wide: number, o: { cheeks?: number; deep?: number; smile?: boolean } = {}): void => {
    const { cheeks = pink, deep = 1.4, smile = true } = o;
    const on = (x: number, y: number): Vec3 => [at[0] + x, at[1] + y, at[2] - deep * x * x];
    for (const s of [-1, 1]) {
      for (const dy of [0, 0.011]) t.disc({ at: on(s * wide, dy), faces: [s * 0.2, 0, 1], r: 0.0125, ...ink });
      t.disc({ at: on(s * wide * 1.6, -0.03), faces: [s * 0.3, 0, 1], r: 0.0155, mat: cheeks, light: [1, 0.8, 0, 0] });
    }
    if (smile) for (let k = -2; k <= 2; k++) t.disc({ at: on(k * 0.0125, -0.042 + 0.0045 * k * k), faces: [0, 0, 1], r: 0.0085, ...ink });
  };

  // ── a rocket on its pad ──
  const R: Vec3 = [-3.2, 0, -0.5];
  scene.put(new Thing()
    .add(cylinder(0, 0.03, 0, 0.36, 0.03, 0.012), (x, _y, z, _nx, up): Paint => (up > 0.6 ? { mat: tin, tone: flat(x, z) > 0.29 ? 0.8 : 1 } : { mat: fract((Math.atan2(x, z) / Math.PI) * 7) < 0.5 ? gold : iron, tone: 1 }))
    .add(together(...[-0.75, 0.75, Math.PI].map((a) => pole([Math.sin(a) * 0.26, 0.05, Math.cos(a) * 0.26], [Math.sin(a) * 0.17, 0.22, Math.cos(a) * 0.17], 0.024))), { mat: orange, tone: 0.9 }), R);
  const rocket = scene.part({ pivot: [R[0], 0.2, R[2]], axis: [0, 0, 1] });
  const hull = new Thing()
    .add(lathe([0, 0, 0], [[0.12, 0.13], [0.26, 0.19], [0.55, 0.212], [0.8, 0.165], [0.98, 0.075], [1.05, 0.012]]), (x, y, z): Paint => (y > 0.8 || y < 0.2 || (Math.abs(y - 0.37) < 0.028) ? { mat: red, tone: 1.02 } : Math.abs(y - 0.31) < 0.012 && fract(Math.atan2(x, z) * 3) < 0.5 ? { mat: gold, tone: 1 } : { mat: pale, tone: 1 }))
    .add(cone(0, 0.09, 0, 0.13, 0.09, 0.05), { mat: tin, tone: 0.7 })
    .add(sphere(0, 1.07, 0, 0.03), gold);
  for (const a of [-1.05, 1.05, Math.PI]) hull.add(tipped(shape((x, y, z) => Math.max(Math.abs(z) - 0.02, x - 0.36 + 0.2 * clamp((y - 0.1) * 2.4, 0, 1), 0.12 - x, y - 0.44 + (x - 0.12) * 1.1, 0.02 - y + (0.3 - x) * 0.35) * 0.6, [0.24, 0.2, 0], 0.3), [0, 0, 0], [0, 1, 0], a - Math.PI / 2), { mat: blue, tone: 1 });
  // A round window with a passenger.
  hull.add(tipped(cylinder(0, 0.6, 0.19, 0.092, 0.026, 0.008), [0, 0.6, 0.19], [1, 0, 0], Math.PI / 2), { mat: gold, tone: 0.95 });
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const [x, y] = [i * 0.0145, j * 0.0145]; if (flat(x, y) < 0.066) hull.disc({ at: [x, 0.6 + y, 0.222], faces: [0, 0, 1], r: 0.0115, mat: flat(x, y + 0.012) < 0.05 || flat(Math.abs(x) - 0.036, y - 0.034) < 0.019 ? fur : blue, tone: 1.1, light: [1, 0.6, 0, 0] }); }
  for (const s of [-1, 1]) hull.disc({ at: [s * 0.02, 0.6, 0.23], faces: [0, 0, 1], r: 0.0095, ...ink });
  hull.disc({ at: [0, 0.578, 0.23], faces: [0, 0, 1], r: 0.0105, mat: pink, light: [1, 1, 0, 0] });
  scene.put(hull, [R[0], 0.12, R[2]], { part: rocket });
  const blast = scene.burst({ at: [R[0], 0.2, R[2] + 0.1], count: 120, mat: [gold, orange, pale, pale], r: 0.052, speed: 0.72, gravity: 0.1, seconds: 2.2, spread: 1.4, wide: 0.12, way: [0, -0.4, 0.4] });

  // ── a tower of blocks with a duck on top ──
  const T: Vec3 = [-2.44, 0, -0.3];
  const S = 0.15;
  const block = (letter: string, mat: number): Thing => {
    const { cells, across } = spelt(letter);
    const on = new Set(cells.map(([i, j]) => `${i},${j}`));
    const cell = 0.0365;
    const t = new Thing().add(box(0, S, 0, S - 0.003, S - 0.003, S - 0.003, 0.014), { mat, tone: 1 });
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
      const [x, y] = [i * 0.0136, j * 0.0136];
      const inked = on.has(`${Math.floor(x / cell + across / 2)},${Math.floor(y / cell + 2.5)}`);
      t.disc({ at: [x, S + y, S + (inked ? 0.006 : 0.001)], faces: [0, 0, 1], r: 0.0112, mat: inked ? mat : pale, tone: inked ? 0.72 : 1.02 });
    }
    return t;
  };
  scene.put(block("S", blue), T, { yaw: 0.1 });
  const EDGE: Vec3 = [T[0] + S, S * 2, T[2]];
  const tower = scene.part({ pivot: EDGE, axis: [0, 0, 1], swing: 0.012, beats: 3 });
  for (const [i, [letter, mat, yaw]] of ([["N", leaf, -0.14], ["E", orange, 0.12], ["L", violet, -0.08]] as const).entries()) scene.put(block(letter, mat), [T[0] + [0.012, -0.012, 0.01][i], S * 2 * (i + 1), T[2]], { yaw, part: tower });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.06, 0, 0.1, 0.06, 0.075), sphere(0.055, 0.15, 0, 0.056), pole([-0.07, 0.07, 0], [-0.125, 0.115, 0], 0.03, 0.01)), { mat: gold, tone: 1.02 })
    .add(ellipsoid(0.122, 0.142, 0, 0.034, 0.013, 0.026), orange)
    .disc({ at: [0.075, 0.166, 0.05], faces: [0.2, 0, 1], r: 0.0105, ...ink }), [T[0] - 0.02, S * 8, T[2]], { size: 1.1, part: tower });
  const thump = scene.burst({ at: [T[0] + 0.75, 0.08, T[2] + 0.2], count: 42, mat: [pale, gold], r: 0.024, speed: 0.4, gravity: 0.25, seconds: 0.9, spread: 1.3, wide: 0.42 });

  // ── four tin drummers on their stage ──
  const D: Vec3 = [-1.6, 0, -1.0];
  scene.add(box(D[0], 0.15, D[2], 0.67, 0.15, 0.22, 0.012), (x, y, _z, _nx, up): Paint => (up > 0.6 ? { mat: board, tone: 1.2 } : y > 0.255 || y < 0.035 ? { mat: gold, tone: 0.95 } : { mat: fract((x - D[0]) / 0.223 + 0.25) < 0.5 ? teal : pale, tone: 0.95 }));
  const drummer = (coat: number): Thing => {
    const t = new Thing()
      .add(together(...[-1, 1].map((s) => pole([s * 0.036, 0.02, 0], [s * 0.034, 0.17, 0], 0.031))), { mat: blue, tone: 0.72 })
      .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.038, 0.018, 0.018, 0.034, 0.019, 0.05))), { mat: black, tone: 1.3 })
      .add(melted(0.02, cone(0, 0.255, 0, 0.092, 0.07, 0.1), ...[-1, 1].flatMap((s) => [pole([s * 0.075, 0.33, 0], [s * 0.125, 0.25, 0.03], 0.03, 0.027), pole([s * 0.125, 0.25, 0.03], [s * 0.07, 0.235, 0.115], 0.026, 0.022)])), (x, y, z): Paint => (z > 0.02 && Math.abs(Math.abs(x) - (y - 0.17) * 0.3) < 0.013 ? pale : { mat: coat, tone: 1 }))
      .add(sphere(0, 0.415, 0.01, 0.07), skin)
      .add(melted(0.02, cylinder(0, 0.505, 0, 0.078, 0.055, 0.03), sphere(0, 0.55, 0, 0.074)), { mat: black, tone: 1.9 })
      .add(cylinder(0, 0.46, 0.004, 0.078, 0.008, 0.004), gold)
      .add(cylinder(0, 0.17, 0.135, 0.078, 0.05, 0.006), (x, y, z, _nx, up): Paint => (up > 0.6 ? { mat: pale, tone: 1.05 } : Math.abs(y - 0.17) > 0.033 ? gold : { mat: leaf, tone: fract((Math.atan2(x, z - 0.135) / Math.PI) * 6) < 0.3 ? 1.3 : 0.9 }))
      .add(together(pole([-0.07, 0.24, 0.12], [-0.02, 0.255, 0.19], 0.0085), pole([0.07, 0.24, 0.12], [0.03, 0.3, 0.18], 0.0085)), { mat: board, tone: 1.4 });
    face(t, [0, 0.412, 0.081], 0.026, { smile: false });
    return t;
  };
  const band = [0, 1].map(() => scene.part({ pivot: D, axis: [0, 0, 1] }));
  for (const [i, x] of [-0.49, -0.163, 0.163, 0.49].entries()) scene.put(drummer(i % 2 ? red : orange), [D[0] + x, 0.3, D[2] + 0.06], { size: 1.12, part: band[i % 2] });

  // ── a car and its loop ──
  const L: Vec3 = [-0.02, 0.56, -0.36];
  const LR = 0.44;
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(x - L[0], y - L[1]) - LR) - 0.017, Math.abs(z - L[2] - 0.04 * clamp((x - L[0]) * 2, -1, 1)) - 0.1) * 0.9, [L[0], L[1], L[2]], LR + 0.2), (x, y, _z, nx, ny): Paint => ({ mat: orange, tone: nx * (x - L[0]) + ny * (y - L[1]) < -0.2 ? 0.74 : 1.04 }));
  const road = (x: number): number => 0.103 + 0.3 * clamp((Math.abs(x - L[0]) - 0.54) / 0.4, 0, 1) ** 2;
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - road(x)) - 0.017, Math.abs(z - L[2]) - 0.1, Math.abs(x - L[0]) - 0.88) * 0.72, [L[0], 0.2, L[2]], 1.0), (_x, _y, _z, _nx, up): Paint => ({ mat: orange, tone: up > 0.5 ? 0.8 : 1.04 }));
  for (const s of [-1, 1]) scene.add(together(...[-1, 1].map((k) => pole([L[0] + s * 0.84, 0, L[2] + k * 0.07], [L[0] + s * 0.84, 0.3, L[2] + k * 0.05], 0.02))), { mat: teal, tone: 1 });
  // A sign over the start with flags on it.
  scene.add(together(...[-1, 1].map((k) => pole([L[0] - 0.74, 0.18, L[2] + k * 0.12], [L[0] - 0.74, 0.86, L[2] + k * 0.12], 0.017))), iron);
  for (let i = 0; i < 17; i++) for (let j = 0; j < 9; j++) scene.disc({ at: [L[0] - 0.72 + i * 0.0155, 0.72 + j * 0.0155, L[2] + 0.13], faces: [0, 0, 1], r: 0.0125, mat: (Math.floor(i / 3) + Math.floor(j / 3)) % 2 ? black : pale, tone: 1.1, light: [1, 0.9, 0, 0] });
  const car = scene.part({ pivot: L, axis: [0, 0, 1] });
  /** What is painted on the side of the car: two windows, its hubs, a number and a lamp. */
  const windows = (): Thing => {
    const t = new Thing();
    for (let i = -5; i <= 4; i++) for (let j = -1; j <= 1; j++) if (i !== -1 && Math.abs(i + 0.5) + Math.max(0, j) * 1.4 < 5) t.disc({ at: [-0.015 + i * 0.0135, 0.145 + j * 0.0125, 0.064], faces: [0, 0.1, 1], r: 0.0105, mat: pale, tone: 1.05, light: [1, 0.9, 0, 0] });
    for (const x of [-0.1, 0.1]) for (const [dx, dy] of [[0, 0], [0.012, 0], [-0.012, 0], [0, 0.012], [0, -0.012]]) t.disc({ at: [x + dx, 0.046 + dy, 0.09], faces: [0, 0, 1], r: 0.0105, mat: gold, light: [1, 1, 0, 0] });
    for (let i = -3; i <= 3; i++) t.disc({ at: [i * 0.0135, 0.088, 0.075], faces: [0, 0, 1], r: 0.0105, mat: pale, light: [1, 1, 0, 0] });
    return t.disc({ at: [0.168, 0.096, 0.045], faces: [0.6, 0, 1], r: 0.0165, mat: gold, light: [1, 1, 0, 0] });
  };
  scene.put(new Thing()
    .add(melted(0.02, box(0, 0.088, 0, 0.172, 0.036, 0.07, 0.026), ellipsoid(-0.02, 0.135, 0, 0.098, 0.062, 0.056)), { mat: blue, tone: 1.04 })
    .add(box(-0.165, 0.158, 0, 0.026, 0.012, 0.074, 0.006), { mat: red, tone: 1 })
    .add(together(...[-0.1, 0.1].flatMap((x) => [-1, 1].map((s) => tipped(cylinder(x, 0.046, s * 0.066, 0.046, 0.018, 0.006), [x, 0.046, s * 0.066], [1, 0, 0], Math.PI / 2)))), { mat: black, tone: 1.4 })
    .with(windows(), [0, 0, 0]), [L[0], L[1] - LR + 0.018, L[2] + 0.02], { size: 1.16, part: car });

  // ── dolls in dolls ──
  const PROFILE: [number, number][] = [[0, 0.165], [0.05, 0.21], [0.22, 0.25], [0.42, 0.232], [0.56, 0.17], [0.63, 0.164], [0.74, 0.186], [0.84, 0.166], [0.92, 0.1], [0.955, 0.012]];
  const SPLIT = 0.36;
  /** The painter of a doll, or of one half of her. */
  const dress = (scarf: number, gown: number, flower: number) => (x: number, y: number, z: number, _nx: number, up: number): Paint => {
    if (Math.abs(y - SPLIT) < 0.004 && Math.abs(up) > 0.9) return { mat: board, tone: 1.3 };
    if (y > 0.58) return z > 0.02 && flat(x / 0.108, (y - 0.73) / 0.108) < 1 ? (y > 0.775 + 1.6 * x * x ? { mat: fur, tone: 0.66 } : skin) : { mat: scarf, tone: fract((Math.atan2(x, z) / Math.PI) * 5) < 0.18 && y > 0.64 ? 1.3 : 0.98 };
    if (y > 0.52) return { mat: scarf, tone: 0.8 };
    if (z > 0.02 && flat(x / 0.14, (y - 0.26) / 0.205) < 1) {
      return flat(x, y - 0.24) < 0.075 && flower >= 0 ? { mat: flower, tone: 1 } : { mat: pale, tone: 1 };
    }
    return { mat: gown, tone: Math.abs(y - SPLIT) < 0.02 ? 0.72 : 1 };
  };
  const cut = (above: boolean) => { const whole = lathe([0, 0, 0], PROFILE); return shape((x, y, z) => Math.max(whole.dist(x, y, z), above ? SPLIT - y : y - SPLIT), [0, above ? 0.66 : 0.18, 0], above ? 0.42 : 0.32); };
  const dollFace = (t: Thing): Thing => { face(t, [0, 0.725, 0.187], 0.044, { cheeks: rose }); return t; };
  const doll = (...dyes: [number, number, number]): Thing => dollFace(new Thing().add(lathe([0, 0, 0], PROFILE), dress(...dyes)));
  const N: Vec3 = [1.16, 0, -0.52];
  const [grand, mother] = [[red, red, -1], [violet, teal, -1]] as [number, number, number][];
  /** Flowers on her apron. */
  const flowers = (t: Thing, mat: number): Thing => {
    for (const [x, y] of [[-0.066, 0.16], [0.066, 0.18], [0, 0.285]]) {
      const z = 0.262 - 1.6 * x * x;
      for (let k = 0; k < 5; k++) t.disc({ at: [x + 0.03 * Math.sin(k * 1.257), y + 0.03 * Math.cos(k * 1.257), z], faces: [x * 3, 0, 1], r: 0.0205, mat, tone: 1.02, light: [1, 0.9, 0, 0] });
      t.disc({ at: [x, y, z + 0.004], faces: [x * 3, 0, 1], r: 0.0165, mat: gold, light: [1, 1, 0, 0] });
    }
    return t;
  };
  const MID: Vec3 = [N[0], 0.2, N[2]];
  scene.put(flowers(new Thing().add(cut(false), dress(...grand)), blue), N, { size: 1.08 });
  scene.put(flowers(new Thing().add(cut(false), dress(...mother)), orange), MID, { size: 0.76 });
  scene.put(doll(gold, rose, leaf), [N[0], 0.36, N[2]], { size: 0.52 });
  const lids = [scene.part({ pivot: [N[0], 0.75, N[2]], axis: [0, 0, 1] }), scene.part({ pivot: [N[0], 0.6, N[2]], axis: [0, 0, 1], shown: [0, 0, 1.4] })];
  scene.put(dollFace(new Thing().add(cut(true), dress(...grand))), N, { size: 1.08, part: lids[0] });
  scene.put(dollFace(new Thing().add(cut(true), dress(...mother))), MID, { size: 0.76, part: lids[1] });
  scene.put(doll(leaf, violet, rose), [0.86, 0, 0.12], { size: 0.44, yaw: 0.1 });
  scene.put(doll(orange, blue, red), [1.42, 0, 0.2], { size: 0.32, yaw: -0.1 });

  // ── a music box with a dancer on it ──
  const B: Vec3 = [2.02, 0, -0.46];
  scene.put(new Thing()
    .add(box(0, 0.14, 0, 0.29, 0.14, 0.2, 0.016), (x, y, _z, _nx, up): Paint => (up > 0.7 ? { mat: rose, tone: 0.9 } : Math.abs(x) > 0.25 || y > 0.25 || y < 0.03 ? { mat: gold, tone: 0.95 } : flat(x / 0.09, (y - 0.14) / 0.066) < 1 ? { mat: rose, tone: 1.1 } : { mat: violet, tone: 0.92 }))
    .add(tipped(box(0, 0.5, -0.2, 0.29, 0.22, 0.022, 0.012), [0, 0.28, -0.2], [1, 0, 0], -0.24), (x, y, _z, _nx, _ny, front): Paint => (front > 0.5 && flat(x / 0.22, (y - 0.49) / 0.155) < 1 ? { mat: blue, tone: 1.5 + (Math.abs(x - y + 0.5) < 0.03 ? 0.4 : 0) } : front > 0.5 && flat(x / 0.255, (y - 0.49) / 0.185) < 1 ? { mat: gold, tone: 0.95 } : { mat: violet, tone: 0.92 }))
    .add(melted(0.006, pole([0.29, 0.14, 0.02], [0.35, 0.14, 0.02], 0.014), pole([0.35, 0.14, 0.02], [0.35, 0.215, 0.02], 0.014), sphere(0.35, 0.23, 0.02, 0.025)), { mat: gold, tone: 1 }), B);
  const dancer = scene.part({ pivot: [B[0], 0.28, B[2] + 0.04], axis: [0, 1, 0], turns: 3 });
  const girl = new Thing()
    .add(cylinder(0, 0.012, 0, 0.055, 0.012, 0.006), gold)
    .add(together(pole([0, 0.02, 0], [0, 0.2, 0], 0.016, 0.024), pole([0.015, 0.2, 0], [0.105, 0.155, 0.02], 0.022, 0.017), pole([0.105, 0.155, 0.02], [0.02, 0.105, 0.015], 0.017, 0.013)), { mat: pale, tone: 0.98 })
    .add(shape((x, y, z) => { const r = flat(x, z); return Math.max(r - 0.142, Math.abs(y - 0.235 + r * 0.16 - 0.008 * Math.cos(Math.atan2(x, z) * 9)) - 0.02) * 0.7; }, [0, 0.22, 0], 0.17), (x, _y, z): Paint => ({ mat: rose, tone: flat(x, z) > 0.115 ? 1.3 : 1 }))
    .add(melted(0.01, pole([0, 0.23, 0], [0, 0.33, 0], 0.036, 0.046)), { mat: rose, tone: 1 })
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.045, 0.335, 0], [s * 0.115, 0.44, 0.01], 0.0165, 0.0145), pole([s * 0.115, 0.44, 0.01], [s * 0.035, 0.535, 0.01], 0.0145, 0.0125)]), pole([0, 0.33, 0], [0, 0.38, 0], 0.018), sphere(0, 0.415, 0, 0.052)), skin)
    .add(together(shape((x, y, z) => Math.max(Math.hypot(x, y - 0.42, z + 0.006) - 0.058, (z - 0.02) + (0.42 - y) * 0.9), [0, 0.42, 0], 0.07), sphere(0, 0.487, -0.012, 0.028)), { mat: fur, tone: 0.62 });
  for (const s of [-1, 1]) girl.disc({ at: [s * 0.0195, 0.418, 0.051], faces: [s * 0.2, 0, 1], r: 0.0095, ...ink });
  scene.put(girl, [B[0], 0.28, B[2] + 0.04], { size: 1.14, part: dancer });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = (list: { at: Vec3; mat: number; start: number }[], seconds: number): number =>
    burstOf(scene, { speed: 0.03, gravity: -0.2, seconds }, list.flatMap(({ at, mat, start }) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [at[0] + (i - 1.5) * 0.028, at[1] - (j - 2) * 0.028, at[2]] as Vec3, faces: [0, 0.3, 0.2] as Vec3, r: 0.0205, mat, start, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));
  const waltz = notes([{ at: [B[0] - 0.36, 0.66, B[2] + 0.3], mat: violet, start: 0 }, { at: [B[0] + 0.36, 0.72, B[2] + 0.3], mat: red, start: 0.45 }, { at: [B[0] - 0.26, 0.98, B[2] + 0.3], mat: teal, start: 0.9 }], 3.4);

  // ── a xylophone, tipped up to be seen ──
  const X: Vec3 = [2.8, 0.02, 0.16];
  const bars = new Thing().add(together(pole([-0.5, 0.075, -0.03], [0.5, 0.13, -0.03], 0.02), pole([-0.5, 0.42, -0.03], [0.5, 0.32, -0.03], 0.02)), { mat: board, tone: 1.1 });
  for (const [k, mat] of rainbow.entries()) {
    const [x, y, h] = [(k - 3.5) * 0.122, 0.236, 0.228 - k * 0.0145];
    bars.add(box(x, y, 0, 0.049, h, 0.017, 0.01), { mat, tone: 1.02 });
    for (const up of [-0.13 + k * 0.008, 0.14 - k * 0.011]) bars.disc({ at: [x, y + up, 0.0195], faces: [0, 0, 1], r: 0.0125, mat: pale, light: [1, 0.9, 0, 0] });
  }
  scene.put(leaning(bars, [1, 0, 0], -0.5), X);
  scene.put(new Thing().add(pole([-0.32, 0.05, 0.27], [0.12, 0.05, 0.36], 0.02), { mat: board, tone: 1.5 }).add(sphere(0.13, 0.05, 0.362, 0.045), red), [X[0], 0, X[2] - 0.04]);
  const scale = notes(rainbow.slice(0, 7).map((mat, k) => ({ at: [X[0] - 0.47 + k * 0.158, 0.62 + 0.055 * k, X[2] + 0.1] as Vec3, mat, start: k / 7 })), 4.2);

  // ── a bunny that is a night light, and rings on a stick ──
  const U: Vec3 = [2.86, 0.3, -0.78];
  scene.add(box(U[0], 0.15, U[2], 0.3, 0.15, 0.2, 0.014), (x, y): Paint => (y > 0.26 || y < 0.03 ? { mat: pale, tone: 0.95 } : { mat: teal, tone: Math.abs(x - U[0]) < 0.05 ? 1.3 : 0.95 }));
  const bunny = new Thing()
    .add(melted(0.06, ellipsoid(0, 0.16, 0, 0.2, 0.165, 0.165), ellipsoid(0, 0.42, 0.015, 0.165, 0.145, 0.14), ...[-1, 1].map((s) => pole([s * 0.075, 0.5, 0], [s * 0.115, 0.78, -0.02], 0.043, 0.046))), (x, y, z): Paint => (z > 0.004 && y > 0.58 && Math.abs(Math.abs(x) - 0.066 - (y - 0.45) * 0.15) < 0.02 ? { mat: pink, tone: 1.1 } : { mat: lit, tone: 0.82 }), { shadow: false })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.09, 0.035, 0.13, 0.055, 0.035, 0.07))), { mat: lit, tone: 0.8 }, { shadow: false });
  for (const s of [-1, 1]) for (const dy of [0, 0.013]) bunny.disc({ at: [s * 0.062, 0.424 + dy, 0.156], faces: [s * 0.3, 0, 1], r: 0.0145, ...ink });
  for (const [dx, dy] of [[-0.009, 0], [0.009, 0], [0, -0.01]]) bunny.disc({ at: [dx, 0.396 + dy, 0.166], faces: [0, 0, 1], r: 0.0115, mat: rose, light: [1, 1, 0, 0] });
  scene.put(bunny, U);
  scene.lamp([U[0], U[1] + 0.3, U[2] + 0.3], { reach: 1.1, power: 0.75, halo: 0.34, group: 1 });
  const K: Vec3 = [3.5, 0, -0.42];
  const stack = new Thing().add(cylinder(0, 0.025, 0, 0.22, 0.025, 0.012), { mat: board, tone: 1.2 }).add(sphere(0, 0.62, 0, 0.055), { mat: red, tone: 1 });
  for (const [k, mat] of [violet, blue, teal, leaf, gold, orange].entries()) stack.add(shape((x, y, z) => flat(flat(x, z) - (0.155 - k * 0.018), y - 0.095 - k * 0.086) - 0.045, [0, 0.095 + k * 0.086, 0], 0.22), { mat, tone: 1 });
  scene.put(stack, K);

  // ── a teddy on a swing hangs from the shelf ──
  const Y: Vec3 = [-0.98, -0.12, 1.02];
  const swing = scene.part({ pivot: Y, axis: [0, 0, 1], swing: 0.1, beats: 5 });
  const teddy = new Thing().add(box(0, -0.012, 0.04, 0.24, 0.016, 0.075, 0.008), { mat: red, tone: 0.95 })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.065, 0.05, 0.07], [s * 0.095, 0.0, 0.2], 0.047))), { mat: fur, tone: 1 })
    .add(together(...[-1, 1].map((s) => tipped(cylinder(s * 0.1, -0.005, 0.24, 0.038, 0.01, 0.005), [s * 0.1, -0.005, 0.24], [1, 0, 0], Math.PI / 2 - 0.3))), pale)
    .add(melted(0.02, ellipsoid(0, 0.14, 0.03, 0.112, 0.135, 0.095), ...[-1, 1].map((s) => capsule([s * 0.09, 0.21, 0.04], [s * 0.2, 0.29, 0.06], 0.041))), (x, y, z): Paint => (z > 0.09 && flat(x, y - 0.12) < 0.07 ? pale : { mat: fur, tone: 1 }))
    .add(melted(0.012, sphere(0, 0.355, 0.04, 0.125), ...[-1, 1].map((s) => sphere(s * 0.1, 0.455, 0.02, 0.05))), (x, y, z): Paint => (z > 0.05 && y > 0.42 && flat(Math.abs(x) - 0.103, y - 0.457) < 0.026 ? { mat: pale, tone: 0.9 } : { mat: fur, tone: 1.04 }))
    .add(ellipsoid(0, 0.315, 0.148, 0.064, 0.049, 0.04), { mat: pale, tone: 1 })
    .add(together(tipped(cone(-0.045, 0.232, 0.125, 0.035, 0.008, 0.04), [-0.045, 0.232, 0.125], [0, 0, 1], -Math.PI / 2), tipped(cone(0.045, 0.232, 0.125, 0.035, 0.008, 0.04), [0.045, 0.232, 0.125], [0, 0, 1], Math.PI / 2), sphere(0, 0.232, 0.135, 0.018)), { mat: blue, tone: 1.05 });
  for (const s of [-1, 1]) { for (const dy of [0, 0.011]) teddy.disc({ at: [s * 0.05, 0.372 + dy, 0.158], faces: [s * 0.2, 0, 1], r: 0.0135, ...ink }); }
  for (const [dx, dy] of [[-0.012, 0], [0, 0], [0.012, 0], [0, -0.01]]) teddy.disc({ at: [dx, 0.338 + dy, 0.19], faces: [0, 0, 1], r: 0.0125, ...ink });
  for (let k = -2; k <= 2; k++) teddy.disc({ at: [k * 0.012, 0.298 + 0.004 * k * k, 0.19], faces: [0, 0, 1], r: 0.0085, ...ink });
  const DOWN = 0.72;
  for (const s of [-1, 1]) for (let y = 0; y < DOWN; y += 0.0125) teddy.disc({ at: [s * 0.215, y, 0.05], faces: [0, 0, 1], r: 0.0095, mat: board, tone: Math.floor(y / 0.025) % 2 ? 1.5 : 1.1 });
  scene.put(teddy, [Y[0], Y[1] - DOWN, Y[2]], { part: swing });

  // ── and so does a jester on strings ──
  const J: Vec3 = [1.28, -0.1, 1.02];
  const jester = scene.part({ pivot: J, axis: [0, 0, 1], swing: 0.06, beats: 3 });
  const two = (x: number, up = 1): Paint => ({ mat: x * up < 0 ? red : teal, tone: 1.02 });
  const fool = new Thing()
    .add(together(box(0, -0.05, 0, 0.27, 0.015, 0.024, 0.006), box(0, -0.05, 0, 0.024, 0.016, 0.1, 0.006)), { mat: board, tone: 1.35 })
    .add(sphere(0, -0.4, 0.03, 0.098), skin)
    .add(melted(0.02, ellipsoid(0, -0.342, 0.005, 0.105, 0.06, 0.095), ...[-1, 1].flatMap((s) => [pole([s * 0.05, -0.31, 0], [s * 0.17, -0.255, 0], 0.055, 0.034), pole([s * 0.17, -0.255, 0], [s * 0.225, -0.33, 0], 0.033, 0.013)])), (x) => two(x))
    .add(cylinder(0, -0.51, 0.01, 0.112, 0.018, 0.01), (x, _y, z): Paint => (fract((Math.atan2(x, z) / Math.PI) * 5) < 0.5 ? gold : pale))
    .add(melted(0.02, ellipsoid(0, -0.63, 0, 0.1, 0.13, 0.07), cone(0, -0.75, 0, 0.115, 0.07, 0.03)), (x, y) => two(x, y > -0.64 ? 1 : -1))
    .add(together(pole([-0.085, -0.56, 0], [-0.19, -0.62, 0.02], 0.034, 0.028), pole([-0.19, -0.62, 0.02], [-0.262, -0.5, 0.03], 0.027, 0.023), pole([0.085, -0.56, 0], [0.2, -0.56, 0.02], 0.034, 0.028), pole([0.2, -0.56, 0.02], [0.262, -0.42, 0.03], 0.027, 0.023)), (x) => two(x))
    .add(together(sphere(-0.27, -0.475, 0.03, 0.03), sphere(0.27, -0.395, 0.03, 0.03)), skin)
    .add(together(pole([-0.05, -0.76, 0], [-0.1, -0.88, 0.04], 0.036, 0.03), pole([-0.1, -0.88, 0.04], [-0.07, -1.0, 0.01], 0.029, 0.024), pole([0.05, -0.76, 0], [0.13, -0.86, 0.05], 0.036, 0.03), pole([0.13, -0.86, 0.05], [0.14, -0.98, 0.02], 0.029, 0.024)), (x) => two(x, -1))
    .add(together(...[[-0.07, -1.02, -1], [0.14, -1.0, 1]].map(([x, y, s]) => melted(0.01, ellipsoid(x + s * 0.02, y, 0.03, 0.055, 0.025, 0.04), pole([x + s * 0.06, y, 0.03], [x + s * 0.1, y + 0.035, 0.03], 0.018, 0.009)))), { mat: gold, tone: 0.95 })
    .add(together(sphere(-0.23, -0.35, 0, 0.026), sphere(0.23, -0.35, 0, 0.026)), gold);
  for (let k = 0; k < 3; k++) fool.disc({ at: [0, -0.58 - k * 0.055, 0.076], faces: [0, 0, 1], r: 0.0145, mat: gold, light: [1, 1, 0, 0] });
  face(fool, [0, -0.395, 0.129], 0.037, { cheeks: rose });
  for (const [x, y, z, x1, y1, z1] of [[-0.25, -0.06, 0, -0.27, -0.45, 0.03], [0.25, -0.06, 0, 0.27, -0.37, 0.03], [0, -0.06, 0, 0, -0.29, 0]]) { const n = Math.round(Math.abs(y1 - y) / 0.0125); for (let k = 0; k <= n; k++) { const u = k / n; fool.disc({ at: [x + (x1 - x) * u, y + (y1 - y) * u, z + (z1 - z) * u], faces: [0, 0, 1], r: 0.0075, mat: iron }); } }
  scene.put(fool, J, { size: 0.86, part: jester });
  const bells = scene.burst({ at: [J[0], J[1] - 0.4, J[2] + 0.14], count: 34, mat: [gold, rose, blue], r: 0.02, speed: 0.75, gravity: 0.9, seconds: 1.5, spread: 2.2, wide: 0.12 });

  // ── a mobile and a kite move in the draught ──
  const M: Vec3 = [-1.84, -0.16, 1.02];
  const thread = (x: number, y: number, long: number): void => { for (let k = 0; k * 0.0125 < long; k++) scene.disc({ at: [x, y - k * 0.0125, M[2]], faces: [0, 0, 1], r: 0.0072, mat: iron, moves: DISC.sway, start: 0.12 }); };
  thread(M[0], M[1] + 0.02, 0.14);
  scene.add(pole([M[0] - 0.42, M[1] - 0.12, M[2]], [M[0] + 0.42, M[1] - 0.12, M[2]], 0.014), { mat: board, tone: 1.4 }, { shadow: false, sway: () => 0.12 });
  for (const [k, [dx, long]] of [[-0.39, 0.2], [-0.13, 0.42], [0.14, 0.16], [0.39, 0.36]].entries()) {
    const [x, y] = [M[0] + dx, M[1] - 0.12 - long];
    thread(x, M[1] - 0.13, long - 0.06);
    const hang = { shadow: false, sway: () => 0.12 };
    if (k === 0) scene.add(shape((X1, Y1, Z1) => Math.max(flat(X1 - x, Y1 - y) - 0.095, 0.085 - flat(X1 - x - 0.05, Y1 - y - 0.02), Math.abs(Z1 - M[2]) - 0.02), [x, y, M[2]], 0.12), { mat: gold, tone: 1.05 }, hang);
    if (k === 1) scene.add(shape((X1, Y1, Z1) => { const [a, r] = [Math.atan2(X1 - x, Y1 - y), flat(X1 - x, Y1 - y)]; return Math.max(r - 0.068 - 0.034 * Math.cos(a * 5), Math.abs(Z1 - M[2]) - 0.02) * 0.6; }, [x, y, M[2]], 0.13), { mat: rose, tone: 1.05 }, hang);
    if (k === 2) scene.add(together(...[[-0.06, -0.01, 0.045], [0, 0.02, 0.06], [0.065, -0.008, 0.045]].map(([a, b, r]) => ellipsoid(x + a, y + b, M[2], r, r * 0.9, 0.03))), { mat: pale, tone: 1.05 }, hang);
    if (k === 3) { scene.add(sphere(x, y, M[2], 0.066), { mat: violet, tone: 1.05 }, hang); scene.add(tipped(shape((X1, Y1, Z1) => flat(flat(X1 - x, Z1 - M[2]) - 0.112, (Y1 - y) * 1.4) - 0.016, [x, y, M[2]], 0.14), [x, y, M[2]], [1, 0, 0.5], 0.5), { mat: orange, tone: 1.05 }, hang); }
  }
  const Q: Vec3 = [2.08, -0.56, 1.02];
  const kite = (x: number, y: number): number => Math.abs(x) / 0.2 + Math.abs(y - 0.05) / (y > 0.05 ? 0.2 : 0.29);
  for (let i = -14; i <= 14; i++) for (let j = -18; j <= 18; j++) { const [x, y] = [i * 0.0145, j * 0.0145]; if (kite(x, y) < 1) scene.disc({ at: [Q[0] + x, Q[1] + y, Q[2]], faces: [0, 0.1, 1], r: 0.0125, mat: kite(x, y) > 0.9 || Math.abs(x) < 0.008 ? pale : x < 0 === y < 0.05 ? red : blue, tone: 1.02, light: [1, 0.9, 0, 0], moves: DISC.sway, start: 0.14 }); }
  for (let k = 0; k < 27; k++) { const [x, y] = [Q[0] + 0.05 * Math.sin(k * 0.34), Q[1] - 0.25 - k * 0.0122]; scene.disc({ at: [x, y, Q[2]], faces: [0, 0, 1], r: 0.0085, mat: iron, moves: DISC.sway, start: 0.14 + k * 0.008 }); if (k % 9 === 6) for (const s of [-1, 1]) for (const [a, r] of [[0.02, 0.013], [0.036, 0.019]]) scene.disc({ at: [x + s * a, y, Q[2] + 0.01], faces: [0, 0, 1], r, mat: rainbow[(k * 2) % 7], moves: DISC.sway, start: 0.14 + k * 0.008 }); }
  for (let k = 0; k < 12; k++) scene.disc({ at: [Q[0], Q[1] + 0.25 + k * 0.0125, Q[2]], faces: [0, 0, 1], r: 0.0075, mat: iron, moves: DISC.sway, start: 0.1 });

  // Beyond the picture's edge there are more, for wide screens.
  for (const [x, r] of [[-4.05, 0.3], [4.3, 0.28]]) scene.add(sphere(x, r, -0.5, r), (X1, y, z): Paint => ({ mat: [red, pale, blue, pale, gold, pale][Math.floor(((Math.atan2(X1 - x, z + 0.5) / Math.PI + 1) / 2) * 6) % 6], tone: Math.abs(y - r) > r * 0.92 ? 0.8 : 1 }));
  for (const [x, letter, mat] of [[-4.7, "A", red], [-5.05, "D", teal], [4.8, "T", violet]] as const) scene.put(block(letter, mat), [x, 0, -0.45], { yaw: 0.12 });

  // ── what can be touched ──
  scene.spot("Launch the toy rocket", [R[0], 0.62, R[2] + 0.1], 0.42, act.swing(rocket, 0.9, { turn: 0.03 }), act.go(rocket, 4.6, { move: [0, 2.7, 0], after: 0.7 }), act.burst(blast, 0.6));
  scene.spot("Topple the tower of blocks", [T[0], 0.75, T[2]], 0.42, act.go(tower, 3.2, { turn: -Math.PI / 2, move: [0.05, -0.3, 0] }), act.burst(thump, 1.0));
  scene.spot("Start the tin drummers", [D[0] + 0.05, 0.62, D[2]], 0.5, ...[0, 1, 2, 3].flatMap((k) => band.map((part, i) => act.hop(part, 0.34, 0.09, { after: k * 0.7 + i * 0.35 }))));
  scene.spot("Race the car round the loop", [L[0], L[1] - 0.1, L[2]], 0.46, act.spin(car, 2.4, 3), act.go(car, 2.2, { move: [0.44, 0, 0], after: 2.3 }));
  scene.spot("Open the nesting dolls", [N[0], 0.6, N[2]], 0.42, act.go(lids[0], 5.2, { turn: 0.36, move: [-0.36, 0.44, 0] }), act.go(lids[1], 2.6, { turn: -0.36, move: [0.34, 0.24, 0.02], after: 1.3 }));
  scene.spot("Wind up the music box", [B[0], 0.5, B[2] + 0.1], 0.4, act.spin(dancer, 3.6, 5), act.burst(waltz, 0.2));
  scene.spot("Play the xylophone", [X[0], 0.24, X[2]], 0.34, act.burst(scale));
  scene.spot("Switch the bunny night light", [U[0], 0.85, U[2]], 0.36, act.lamps(1));
  scene.spot("Push the teddy on the swing", [Y[0], Y[1] - 0.5, Y[2]], 0.42, act.swing(swing, 5, { turn: 0.75 }));
  scene.spot("Let the jester dance", [J[0], J[1] - 0.52, J[2]], 0.42, act.hop(jester, 0.5, 0.07, { turn: 0.16 }), act.hop(jester, 0.5, 0.07, { turn: -0.16, after: 0.5 }), act.hop(jester, 0.5, 0.07, { turn: 0.16, after: 1 }), act.swing(jester, 2, { turn: 0.2, after: 1.5 }), act.burst(bells, 0.1));
  line.calls([act.go(tower, 3.2, { turn: -Math.PI / 2, move: [0.05, -0.3, 0], after: line.catAt(-2.1) }), act.burst(thump, line.catAt(-2.1) + 1), act.swing(swing, 4, { turn: 0.4, after: line.catAt(-0.9) }), act.spin(car, 1.6, 2, { after: line.mouseAt(0) })], band.map((part, i) => act.hop(part, 0.4, 0.1, { after: line.planeAt(-1.3) + i * 0.3 })));
  return scene;
}
