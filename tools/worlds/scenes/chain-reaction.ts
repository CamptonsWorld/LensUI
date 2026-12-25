import { kittenOf, mouseOf, running } from "../animals";
import { burstOf, lathe, route } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";
import { picture } from "../street";

/** The wall it all hangs on: half its width, and how high it goes. Things run along it at this depth. */
const [W, TOP, Z] = [2.92, 3.22, 0.28];
/** The top shelf, and the dominoes on it. */
const SHELF = 2.5;
const DOMINOES = 9;
const dominoAt = (i: number) => -2.02 + 0.27 * i;
const HOME: Vec3 = [0.75, SHELF + 0.1, Z];

const LETTERS: Record<string, string[]> = {
  T: ["xxxxx", "xxxxx", "  x  ", "  x  ", "  x  ", "  x  ", "  x  "],
  A: ["  x  ", " xxx ", "xx xx", "x   x", "xxxxx", "x   x", "x   x"],
  D: ["xxxx ", "xx xx", "x   x", "x   x", "x   x", "xx xx", "xxxx "],
};

export function chainReaction(): Scene {
  const scene = new Scene("chain-reaction", "Chain reaction", { rock: "#4A5578", grass: "#5FC08A", wall: "#FFF3DC", roof: "#F28A3C", wood: "#C98A52", water: "#35B5B0", light: "#FFC63D", pine: "#22315E", cloth: "#EE4B43", bloom: "#F7A6B6", metal: "#B9C4D6", snow: "#FFFFFF" });
  scene.about = "One kick and it all goes: dominoes, a marble, a seesaw, a mouse in the air, toast, a fan, and somebody in a box.";
  scene.words = "domino dominoes marble run machine toaster toast seesaw gears bells mouse kitten jack in the box invention contraption toys fun";
  scene.view = { yaw: 0.3, pitch: 0.15, distance: 17, target: [0, 1.62, 0] };
  scene.headroom = 0.5;
  scene.light = "day";
  scene.key = [-0.42, 0.66, 0.62];
  scene.sky = skyLike("look-teal-desk", { stops: ["#C94F3A", "#DE6A48", "#EE8D62"], loop: 40 });
  const kit = new Kit(scene, 77);
  const [white, black, pink] = [kit.mat("white", { gain: 0.94, glow: 0.3 }), kit.mat("black"), kit.mat("bloom", { glow: 0.3 })];
  const red = kit.mat("red", { surface: "cloth", gain: 0.92, glow: 0.24, grain: 0.02 });
  const blue = kit.mat("blue", { surface: "water", gain: 0.86, glow: 0.24, grain: 0.02 });
  const yellow = kit.mat("yellow", { surface: "light", gain: 0.92, glow: 0.62, grain: 0.02 });
  const green = kit.mat("green", { surface: "grass", gain: 0.9, glow: 0.24, grain: 0.02 });
  const orange = kit.mat("orange", { surface: "roof", gain: 1, glow: 0.3, grain: 0.02 });
  const board = kit.mat("board", { surface: "pine", gain: 1.02, glow: 0.18, grain: 0.02 });
  const hole = kit.mat("hole", { surface: "pine", gain: 0.6, grain: 0 });
  const [plank, frame] = [kit.mat("plank", { surface: "wood", gain: 0.98, glow: 0.12 }), kit.mat("frame", { surface: "wood", gain: 1.12, glow: 0.2 })];
  const steel = kit.mat("steel", { surface: "metal", gain: 1.06, glow: 0.2, grain: 0.02 });
  const gold = kit.mat("gold", { surface: "light", gain: 0.76, glow: 0.42, grain: 0.02 });
  const crust = kit.mat("crust", { surface: "wood", gain: 0.76, glow: 0.2 });
  const [toast, shine] = [kit.mat("toast", { surface: "roof", gain: 1.02, glow: 0.42 }), kit.mat("shine", { surface: "snow", gain: 1, glow: 0.8, grain: 0 })];
  const shadow = kit.mat("floor shade", { surface: "wood", gain: 0.42, grain: 0, soft: true });

  // ── the wall, full of holes for pegs, and a floor of boards ──
  scene.add(box(0, TOP / 2, 0, W, TOP / 2, 0.05, 0.02), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? null : { mat: board, tone: 1 }));
  for (const [x, y, a, b] of [[0, TOP, W + 0.05, 0.05], [-W, TOP / 2, 0.05, TOP / 2], [W, TOP / 2, 0.05, TOP / 2]] as [number, number, number, number][]) scene.add(box(x, y, 0.02, a, b, 0.085, 0.02), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? null : { mat: frame, tone: 1 }));
  for (let x = -W + 0.21; x < W - 0.1; x += 0.194) for (let y = 0.2; y < TOP - 0.1; y += 0.194) scene.disc({ at: [x, y, 0.056], faces: [0, 0, 1], r: 0.021, mat: hole });
  scene.add(box(0, -0.09, 0.52, W + 0.14, 0.09, 0.74, 0.03), (x, _y, z, _nx, ny) => { const k = Math.floor((z + 0.3) / 0.21); return ny < -0.5 ? null : { mat: plank, tone: ny > 0.5 ? 0.84 + 0.16 * shadeOf(k, Math.floor((x + 0.9 * shadeOf(k, 3)) / 1.3)) : 0.72 }; });

  /** A shelf with two brackets. */
  const shelf = (x0: number, x1: number, y: number, mat: number) => {
    scene.add(box((x0 + x1) / 2, y - 0.035, 0.24, (x1 - x0) / 2, 0.035, 0.22, 0.012), { mat, tone: 1 });
    for (const x of [x0 + 0.18, x1 - 0.18]) scene.add(shape((px, py, pz) => Math.max(Math.abs(px - x) - 0.02, py - y + 0.07, 0.05 - pz, (y - 0.07 - py) + (pz - 0.05) - 0.24) * 0.7, [x, y - 0.16, 0.14], 0.3), { mat, tone: 0.8 });
  };
  shelf(-2.78, 0.95, SHELF, white);

  // ── the boot that starts it, and the dominoes ──
  const B: Vec3 = [-2.42, 3.02, Z];
  const boot = scene.part({ pivot: B, axis: [0, 0, 1], swing: 0.06, beats: 6, near: { reach: 0.6, at: [B[0], 2.7, Z], turn: -0.35 } });
  scene.add(tipped(cylinder(B[0], B[1], 0.17, 0.05, 0.14), [B[0], B[1], 0.17], [1, 0, 0], Math.PI / 2), steel);
  scene.add(together(pole([B[0], B[1], B[2]], [B[0], 2.86, Z], 0.02)), steel, { part: boot });
  scene.add(melted(0.02, box(B[0], 2.76, Z, 0.055, 0.1, 0.06, 0.03), box(B[0] + 0.05, 2.645, Z, 0.115, 0.05, 0.062, 0.035)), (_x, y) => ({ mat: y < 2.612 ? black : y > 2.83 ? yellow : red, tone: 1 }), { part: boot });
  const hues: Paint[] = [red, white, blue, yellow, green].map((mat) => ({ mat, tone: 1 }));
  const dominoes = Array.from({ length: DOMINOES }, (_, i) => {
    const x = dominoAt(i);
    const part = scene.part({ pivot: [x + 0.035, SHELF, Z], axis: [0, 0, 1], near: { reach: 0.34, at: [x, SHELF + 0.24, Z], turn: -0.11 } });
    scene.add(box(x, SHELF + 0.21, Z, 0.035, 0.21, 0.15, 0.012), hues[(i * 2) % 5], { part, shadow: false });
    // Its dots, on the side that shows.
    for (const [a, b] of i % 2 ? [[0.31, 0], [0.1, -0.06], [0.1, 0.06]] : [[0.36, -0.06], [0.26, 0.06], [0.1, 0]]) for (const [p, q] of [[0, 0], [0.014, 0.008], [-0.014, -0.008]]) scene.disc({ at: [x + 0.041, SHELF + a + p, Z + b + q], faces: [1, 0, 0], r: 0.018, mat: i * 2 % 5 === 0 || (i * 2) % 5 === 2 ? white : black, part });
    return part;
  });

  // ── the marble and its way: four rails down, over the floor to the lift, and up again ──
  const marble = scene.follower({ home: HOME, from: [0.4, 0.1, Z - 0.01], to: [2.8, 3.06, Z + 0.01], speed: 2.1, shy: { near: 0.05 } });
  const rolls = scene.part({ pivot: HOME, with: { who: marble } });
  scene.add(sphere(...HOME, 0.105), (x, y) => ({ mat: red, tone: flat(x - HOME[0] + 0.035, y - HOME[1] - 0.04) < 0.028 ? 1.7 : 1.05 }), { part: rolls });
  const ENDS: [number, number, number, number][] = [[1.24, 2.33, 2.46, 2.13], [2.54, 1.86, 1.34, 1.64], [1.28, 1.36, 2.46, 1.15], [2.54, 0.88, 1.64, 0.68]];
  const bells = ENDS.map(([x0, y0, x1, y1], i) => {
    const [cx, cy, a] = [(x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0)];
    const long = flat(x1 - x0, y1 - y0) / 2 + 0.11;
    const rail: Shape = shape((x, y, z) => {
      const [dx, dy] = [x - cx, y - cy];
      const [u, v] = [dx * Math.cos(a) + dy * Math.sin(a), Math.abs(-dx * Math.sin(a) + dy * Math.cos(a))];
      return Math.max(Math.abs(u) - long, v - 0.028, Math.abs(z - Z + 0.03) - 0.2) * 0.9;
    }, [cx, cy, Z], long + 0.25);
    scene.add(rail, { mat: [yellow, blue, orange, green][i], tone: 1 });
    // A stop at its lower end, so nothing flies off.
    const s = Math.sign(x1 - x0);
    scene.add(box(x1 + s * 0.2, y1 + 0.16, Z - 0.03, 0.022, 0.16, 0.14, 0.01), { mat: white, tone: 1 });
    if (i === 3) return -1;
    const bell: Vec3 = [cx + 0.06 * s, cy + 0.44, Z];
    const part = scene.part({ pivot: bell, axis: [0, 0, 1], near: { reach: 0.3, at: [bell[0], bell[1] - 0.1, Z], turn: 0.45 } });
    scene.add(lathe([bell[0], bell[1] - 0.185, bell[2]], [[0, 0.088], [0.02, 0.084], [0.05, 0.062], [0.12, 0.048], [0.15, 0.012]]), { mat: gold, tone: 1.05 }, { part });
    scene.add(sphere(bell[0], bell[1] - 0.19, bell[2], 0.026), { mat: crust, tone: 0.8 }, { part });
    scene.add(tipped(cylinder(bell[0], bell[1], 0.17, 0.02, 0.14), [bell[0], bell[1], 0.17], [1, 0, 0], Math.PI / 2), steel);
    return part;
  });
  // The lift, and the rail that takes it home.
  const LIFT = 2.74;
  scene.add(box(LIFT, 1.5, 0.1, 0.16, 1.42, 0.04, 0.012), { mat: white, tone: 0.94 });
  for (const s of [-1, 1]) scene.add(box(LIFT + s * 0.15, 1.5, 0.22, 0.018, 1.42, 0.12, 0.008), { mat: steel, tone: 1 });
  for (let k = 0; k < 9; k++) picture(scene, ["  x  ", " xxx ", "xx xx"], [LIFT, 0.42 + k * 0.29, 0.147], { x: orange }, { size: 0.034, n: 2 });
  const [H0, H1]: [Vec3, Vec3] = [[LIFT - 0.18, 2.82, Z], [1.24, 2.6, Z]];
  scene.add(capsule([H0[0], H0[1] - 0.02, Z - 0.09], [H1[0], H1[1] - 0.02, Z - 0.09], 0.024), steel);
  scene.add(capsule([H0[0], H0[1] - 0.02, Z + 0.09], [H1[0], H1[1] - 0.02, Z + 0.09], 0.024), steel);
  for (let k = 0; k <= 4; k++) { const u = k / 4; const [x, y] = [H0[0] + (H1[0] - H0[0]) * u, H0[1] + (H1[1] - H0[1]) * u - 0.05]; scene.add(pole([x, y, 0.05], [x, y, Z + 0.09], 0.015), { mat: steel, tone: 0.8 }); }

  // ── the seesaw, with a bucket for the marble and a mouse who has done this before ──
  const P: Vec3 = [0.6, 0.36, Z];
  const [LONG, LEAN] = [0.82, 0.17];
  const seesaw = scene.part({ pivot: P, axis: [0, 0, 1] });
  const onPlank = (u: number, up: number): Vec3 => [P[0] + u * Math.cos(LEAN) - up * Math.sin(LEAN), P[1] + u * Math.sin(LEAN) + up * Math.cos(LEAN), Z];
  const plankShape = tipped(box(P[0], P[1], Z, LONG, 0.028, 0.13, 0.012), P, [0, 0, 1], LEAN);
  scene.add(plankShape, { mat: orange, tone: 1 }, { part: seesaw });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - Z) - 0.1, -y, Math.abs(x - P[0]) * 0.86 + (y - P[1] + 0.02) * 0.5) * 0.9, [P[0], 0.17, Z], 0.36), { mat: blue, tone: 1 });
  scene.add(tipped(cylinder(P[0], P[1], Z, 0.045, 0.15), [P[0], P[1], Z], [1, 0, 0], Math.PI / 2), steel);
  const cup = onPlank(LONG - 0.1, 0.03);
  const bucket = without(lathe([cup[0], cup[1], cup[2]], [[0, 0.1], [0.02, 0.12], [0.2, 0.155], [0.22, 0.155]]), lathe([cup[0], cup[1] + 0.03, cup[2]], [[0, 0.08], [0.2, 0.13], [0.3, 0.13]]));
  scene.add(bucket, (_x, y) => ({ mat: red, tone: y > cup[1] + 0.18 ? 1.3 : 1 }), { part: seesaw });
  const seat = onPlank(-LONG + 0.12, 0.028);
  const flyer = scene.part({ pivot: [seat[0], seat[1] + 0.2, seat[2]], axis: [0, 0, 1], swing: 0.05, beats: 7, near: { reach: 0.4, move: [0, 0.07, 0] } });
  scene.put(mouseOf({ white, pink, black }, steel, { small: true, cap: yellow, scarf: red, tail: 1 }), seat, { yaw: 0.25, size: 1.24, part: flyer });

  // ── the gong the mouse flies into ──
  const G: Vec3 = [seat[0], 1.86, Z];
  const gong = scene.part({ pivot: [G[0], G[1] + 0.36, G[2]], axis: [1, 0, 0] });
  scene.add(tipped(cylinder(G[0], G[1], G[2], 0.26, 0.018, 0.01), G, [1, 0, 0], Math.PI / 2), (x, y) => { const r = flat(x - G[0], y - G[1]); return { mat: gold, tone: r < 0.075 ? 1.35 : r > 0.2 && r < 0.226 ? 0.62 : 1 }; }, { part: gong });
  scene.add(together(...[-1, 1].map((s) => pole([G[0] + s * 0.1, G[1] + 0.22, G[2]], [G[0] + s * 0.05, G[1] + 0.36, G[2]], 0.012))), { mat: white, tone: 0.8 }, { part: gong });
  scene.add(tipped(cylinder(G[0], G[1] + 0.37, 0.18, 0.022, 0.14), [G[0], G[1] + 0.37, 0.18], [1, 0, 0], Math.PI / 2), steel);

  // ── toast ──
  shelf(-1.86, -0.84, 1.36, white);
  const O: Vec3 = [-1.32, 1.36, Z];
  scene.add(without(melted(0.02, box(O[0], O[1] + 0.19, Z, 0.29, 0.165, 0.15, 0.06), box(O[0], O[1] + 0.03, Z, 0.24, 0.03, 0.12, 0.01)), box(O[0], O[1] + 0.36, Z - 0.055, 0.21, 0.2, 0.034), box(O[0], O[1] + 0.36, Z + 0.055, 0.21, 0.2, 0.034)), (x, y) => ({ mat: y < O[1] + 0.045 ? black : steel, tone: Math.abs(y - O[1] - 0.12) < 0.014 ? 0.7 : 1.06 + 0.1 * (x - O[0]) }));
  scene.add(box(O[0] + 0.31, O[1] + 0.24, Z, 0.03, 0.022, 0.04, 0.008), { mat: red, tone: 1 });
  picture(scene, ["x x", "   ", "xxx"], [O[0] - 0.02, O[1] + 0.2, Z + 0.158], { x: black }, { size: 0.036, n: 2 });
  const toasts = [-0.055, 0.055].map((z, i) => {
    const at: Vec3 = [O[0], O[1] + 0.2, Z + z];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], near: { reach: 0.4, move: [0, 0.07, 0] } });
    scene.add(melted(0.03, box(at[0], at[1] + 0.03, at[2], 0.16, 0.15, 0.022, 0.02), ellipsoid(at[0], at[1] + 0.17, at[2], 0.18, 0.07, 0.024)), (x, y, _pz, _nx, _ny, nz) => ({ mat: toast, tone: Math.abs(nz) > 0.6 && Math.max(Math.abs(x - at[0]) - 0.13, y - at[1] - 0.2, at[1] - 0.09 - y) < 0 ? 1 + 0.08 * noise(x * 14, y * 14, i) : 0.6 }), { part, shadow: false });
    return part;
  });

  // ── the fan, the cart it blows along, and who lives in the box ──
  shelf(-2.8, -2.1, 0.94, white);
  const F: Vec3 = [-2.42, 1.4, Z + 0.06];
  const [fx, fz] = [Math.sin(0.62), Math.cos(0.62)];
  const blades = scene.part({ pivot: F, axis: [fx, 0, fz], turns: 3, near: { reach: 0.8, wakes: true } });
  const petals = new Thing().add(shape((x, y, z) => { const [a, r] = [Math.atan2(y, x), flat(x, y)]; const w = fract((a / (2 * Math.PI)) * 4 + 1) - 0.5; return Math.max(Math.abs(z - 0.06 * w) - 0.018, r - 0.27, (Math.abs(w) - 0.32) * r) * 0.75; }, [0, 0, 0], 0.32), { mat: blue, tone: 1.1 }).add(sphere(0, 0, 0.02, 0.055), { mat: yellow, tone: 1 });
  scene.put(petals, F, { yaw: 0.62, part: blades });
  const cage = new Thing().add(together(shape((x, y, z) => flat(flat(x, y) - 0.32, z - 0.02) - 0.02, [0, 0, 0], 0.4), tipped(cylinder(0, 0, -0.12, 0.09, 0.08, 0.02), [0, 0, -0.12], [1, 0, 0], Math.PI / 2), pole([0, -0.1, -0.12], [0, -0.44, -0.08], 0.026), box(0, -0.445, -0.06, 0.15, 0.02, 0.12, 0.01)), { mat: white, tone: 1 });
  scene.put(cage, F, { yaw: 0.62 });
  const C: Vec3 = [-2.05, 0, Z + 0.06];
  const cart = scene.part({ pivot: C });
  const wagon = new Thing()
    .add(melted(0.02, box(0, 0.12, 0, 0.2, 0.04, 0.1, 0.02), box(0.17, 0.14, 0, 0.06, 0.03, 0.07, 0.02)), { mat: green, tone: 1 })
    .add(pole([0.02, 0.14, 0], [0.02, 0.8, 0], 0.017), { mat: frame, tone: 0.9 })
    .add(shape((x, y, z) => { const v = (y - 0.22) / 0.54; return Math.max(-v, x + 0.01, -(x + 0.25 * (1 - v)), Math.abs(z - 0.05 * Math.sin(clamp(v, 0, 1) * Math.PI)) - 0.017) * 0.7; }, [-0.1, 0.48, 0], 0.36), (_x, y) => ({ mat: fract((y - 0.22) / 0.216) < 0.5 ? red : white, tone: 1.05 }))
    .add(shape((x, y, z) => { const v = (y - 0.24) / 0.42; return Math.max(-v, 0.045 - x, x - 0.045 - 0.17 * (1 - v), Math.abs(z) - 0.017) * 0.7; }, [0.12, 0.44, 0], 0.28), { mat: yellow, tone: 1 })
    .add(together(...[-0.12, 0.13].flatMap((x) => [-0.12, 0.12].map((z) => tipped(cylinder(x, 0.07, z, 0.07, 0.02, 0.006), [x, 0.07, z], [1, 0, 0], Math.PI / 2)))), { mat: black, tone: 1.4 });
  for (const x of [-0.12, 0.13]) for (const [p, q] of [[0, 0], [0.014, 0.008], [-0.014, -0.008]]) wagon.disc({ at: [x + p, 0.07 + q, 0.143], faces: [0, 0, 1], r: 0.018, mat: yellow });
  scene.put(wagon, C, { yaw: 0.2, part: cart });
  const J: Vec3 = [-0.72, 0, Z + 0.04];
  const chest = without(box(J[0], 0.2, J[2], 0.21, 0.2, 0.19, 0.015), box(J[0], 0.26, J[2], 0.17, 0.24, 0.15));
  scene.add(chest, (x, y, z, nx, _ny, nz) => { const u = nz > 0.5 ? x - J[0] : z - J[2]; const inside = Math.max(Math.abs(x - J[0]) - 0.175, Math.abs(z - J[2]) - 0.155) < 0; return inside ? { mat: black, tone: 0.8 } : { mat: Math.max(Math.abs(u), Math.abs(y - 0.2)) > 0.155 || Math.abs(nx) + Math.abs(nz) < 0.5 ? yellow : blue, tone: 1 }; });
  picture(scene, ["  x  ", "  x  ", "xxxxx", " xxx ", "xx xx"], [J[0], 0.2, J[2] + 0.198], { x: yellow }, { size: 0.036, n: 2 });
  const lid = scene.part({ pivot: [J[0], 0.41, J[2] - 0.19], axis: [1, 0, 0], near: { reach: 0.42, at: [J[0], 0.42, J[2]], turn: -0.3 } });
  scene.add(box(J[0], 0.42, J[2], 0.22, 0.022, 0.2, 0.01), { mat: yellow, tone: 1.02 }, { part: lid });
  const jack = scene.part({ pivot: [J[0], 0.1, J[2]], axis: [0, 0, 1], shown: [0, 0.44, 0] });
  const clown = new Thing();
  for (let k = 0; k < 5; k++) clown.add(ring(0, -0.32 + k * 0.066, 0, 0.075, 0.02), { mat: steel, tone: 1 });
  clown
    .add(sphere(0, 0.11, 0, 0.125), (x, y, z) => ({ mat: z > 0.02 && flat(x, y - 0.04) < 0.055 ? red : white, tone: 1 }))
    .add(sphere(0, 0.1, 0.13, 0.034), { mat: red, tone: 1.2 })
    .add(melted(0.03, pole([-0.05, 0.19, 0], [-0.17, 0.33, 0], 0.05, 0.02), pole([0.05, 0.19, 0], [0.17, 0.33, 0], 0.05, 0.02)), (x) => ({ mat: x < 0 ? green : red, tone: 1 }))
    .add(together(sphere(-0.18, 0.34, 0, 0.032), sphere(0.18, 0.34, 0, 0.032)), { mat: yellow, tone: 1.1 })
    .add(ring(0, -0.005, 0, 0.09, 0.036), { mat: blue, tone: 1.1 });
  for (const s of [-1, 1]) for (const [p, q] of [[0, 0], [0, 0.014], [0, -0.014]]) clown.disc({ at: [s * 0.048 + p, 0.145 + q, 0.121], faces: [0, 0.1, 1], r: 0.016, mat: black, light: [1, 0.9, 0, 0] });
  scene.put(clown, [J[0], 0.1, J[2]], { part: jack });

  // ── the plan it was built from, and a clock that is right ──
  scene.add(box(-1.34, 2.06, 0.066, 0.36, 0.25, 0.012), { mat: white, tone: 0.98 });
  picture(scene, [
    "o             s   s  ",
    "oo x x x x x o s s   ",
    "ooo xxxxxxxx     sss ",
    "          b    o     ",
    "  yyy     bb  oo  s  ",
    "  y y      bb   o  s ",
    "  yyy   b   bb       ",
    "   y  b   b  b  ooo  ",
    " rrrrr bbb   b oo oo ",
    "  r r   b   bb o   o ",
    "          bb   ooooo ",
  ], [-1.34, 2.06, 0.084], { x: blue, o: red, b: blue, y: orange, r: green, s: blue }, { size: 0.031, n: 2 });
  for (const s of [-1, 1]) scene.add(sphere(-1.34 + s * 0.31, 2.26, 0.085, 0.024), { mat: s < 0 ? red : yellow, tone: 1.1 });
  const T: Vec3 = [-2.32, 2.02, 0.12];
  scene.add(tipped(cylinder(T[0], T[1], T[2], 0.27, 0.05, 0.015), T, [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: flat(x - T[0], y - T[1]) > 0.225 ? red : white, tone: 1 }));
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; for (const r of k % 3 ? [0.19] : [0.18, 0.2]) scene.disc({ at: [T[0] + Math.sin(a) * r, T[1] + Math.cos(a) * r, T[2] + 0.056], faces: [0, 0, 1], r: k % 3 ? 0.013 : 0.018, mat: black }); }
  for (const [hand, long, r] of [["hour", 0.105, 0.019], ["minute", 0.165, 0.014]] as const) {
    const part = scene.part({ pivot: T, axis: [0, 0, 1], hand });
    for (let u = -0.02; u <= long; u += 0.012) scene.disc({ at: [T[0], T[1] + u, T[2] + 0.062], faces: [0, 0, 1], r, mat: black, part });
  }

  // ── gears that turn when somebody comes near ──
  const gears: [number, number, number, number, number][] = [[0.66, 1.2, 0.3, 12, orange], [0.83, 1.7, 0.2, 8, green], [0.42, 1.93, 0.25, 10, pink]];
  const cogs = gears.map(([x, y, r, teeth, mat], i) => {
    const part = scene.part({ pivot: [x, y, 0.2], axis: [0, 0, 1], turns: [2, -3, 2.5][i], near: { reach: 1, wakes: true, at: [0.64, 1.6, 0.2] } });
    scene.add(shape((px, py, pz) => { const [a, d] = [Math.atan2(py - y, px - x) + (i === 1 ? 0.3 : i === 2 ? 0.1 : 0), flat(px - x, py - y)]; return Math.max(d - r + 0.012 - 0.036 * clamp(Math.cos(a * teeth) * 2.4, -1, 1), Math.abs(pz - 0.2) - 0.035, r * 0.16 - d) * 0.85; }, [x, y, 0.2], r + 0.08), (px, py) => { const d = flat(px - x, py - y); return { mat, tone: d > r * 0.42 && d < r * 0.68 && Math.abs(fract((Math.atan2(py - y, px - x) / (2 * Math.PI)) * 4) - 0.5) > 0.2 ? 0.66 : 1 }; }, { part });
    scene.add(tipped(cylinder(x, y, 0.2, 0.034, 0.075), [x, y, 0.2], [1, 0, 0], Math.PI / 2), { mat: steel, tone: 1.1 });
    return part;
  });

  // ── what comes up behind the wall when it has all worked ──
  const cards = [..."TADA"].map((c, i) => {
    const at: Vec3 = [-1.65 + i * 1.1, TOP - 0.34, -0.13];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], shown: [0, 0.62, 0] });
    scene.add(box(...at, 0.27, 0.32, 0.03, 0.03), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? null : { mat: [red, blue, yellow, green][i], tone: 1 }), { part });
    picture(scene, LETTERS[c], [at[0], at[1] + 0.02, at[2] + 0.04], { x: i === 2 ? board : shine }, { size: 0.066, n: 4, part });
    return part;
  });
  const party = [red, yellow, blue].map((mat, i) => scene.burst({ at: [-1.1 + i * 1.1, TOP + 0.4, 0.1], count: 60, mat, r: 0.026, speed: 2.4, gravity: 2.4, seconds: 2.8, spread: 0.9, way: [0, 1, 0.24] }));
  const gust = scene.burst({ at: [F[0] + 0.2, F[1] - 0.2, F[2] + 0.2], count: 36, mat: white, r: 0.017, speed: 1.6, gravity: 0.6, seconds: 1.6, spread: 0.34, way: [0.9, -0.42, 0.3], wide: 0.2 });
  const crumbs = burstOf(scene, { speed: 1, gravity: 2.4, seconds: 1 }, Array.from({ length: 16 }, (_, k) => ({ at: [O[0] + 0.3 * (shadeOf(k, 1) - 0.5), O[1] + 0.4, Z] as Vec3, faces: [shadeOf(k, 2) - 0.5, 1, 0.3] as Vec3, r: 0.014, mat: crust, tone: 1.3, start: 0.1 * shadeOf(k, 3) })));

  // ── the kitten, who would like to know how it works ──
  const eyes = kit.mat("eyes", { surface: "grass", gain: 1.1, glow: 0.4, grain: 0 });
  const fur = kit.mat("fur", { surface: "roof", gain: 0.94, glow: 0.24, grain: 0.06 });
  const { rest, run } = kittenOf(kit, { coat: fur, marks: white, pattern: "socks", eyes });
  const kitten = running(scene, kit, run, [1.75, 0, 0.86], { rest, yaw: -0.3, size: 0.9, from: [-2.6, 0, 0.8], to: [2.6, 0, 1.02], speed: 1.9, strolls: 26, leap: 0.6, shadow });

  // ── what a touch does ──
  const start = 0.16;
  const each = 0.12;
  const way = route(scene, marble, [[1.0, SHELF + 0.1, Z], ...ENDS.flatMap(([x0, y0, x1, y1]): Vec3[] => [[x0, y0 + 0.13, Z], [x1, y1 + 0.13, Z]]), [cup[0], cup[1] + 0.15, Z], [cup[0], cup[1] - 0.12, Z], [1.72, 0.105, Z], [LIFT, 0.105, Z], [LIFT, 2.94, Z], [H1[0], H1[1] + 0.11, Z], HOME], start + each * DOMINOES + 0.12);
  const lands = way.at[9];
  const gongs = lands + 0.62;
  scene.spot("Set off the whole chain", [[B[0], 2.72, Z], [dominoAt(8), SHELF + 0.2, Z]], 0.34,
    act.swing(boot, 1.3, { turn: 0.8 }),
    ...dominoes.map((p, i) => act.go(p, 0.8, { turn: i === DOMINOES - 1 ? -1.55 : -1.28, after: start + each * i, holds: 12.4 })),
    ...way.acts,
    ...bells.slice(0, 3).map((p, i) => act.swing(p, 1.6, { turn: 0.8, after: (way.at[1 + 2 * i] + way.at[2 + 2 * i]) / 2 })),
    act.go(seesaw, 0.5, { turn: -2 * LEAN, after: lands, holds: 1.1 }),
    act.spin(flyer, 1.35, 1, { move: [0, 1.02, 0], after: lands + 0.04 }),
    act.swing(gong, 2, { turn: 0.5, after: gongs }),
    ...toasts.map((p, i) => act.hop(p, 0.9, 0.46, { after: gongs + 0.3 + 0.1 * i })),
    act.spin(blades, 3.4, 9, { after: gongs + 0.7 }),
    act.burst(gust, gongs + 1),
    act.go(cart, 3, { move: [0.84, 0, 0], after: gongs + 1, holds: 3.4 }),
    act.go(lid, 0.6, { turn: -1.9, after: gongs + 2, holds: 3.4 }),
    act.go(jack, 0.7, { move: [0, 0.44, 0], after: gongs + 2.05, holds: 3 }),
    act.swing(jack, 2.2, { turn: 0.4, after: gongs + 2.3 }),
    ...cards.map((p, i) => act.go(p, 0.8, { move: [0, 0.62, 0], after: gongs + 2.3 + 0.14 * i, holds: 3.2 })),
    ...party.map((b, i) => act.burst(b, gongs + 2.7 + 0.12 * i)),
    act.hop(kitten.body, 0.5, 0.16, { after: gongs + 2.4 }));
  scene.spot("Ring the bells", [ENDS[0][0] + 0.7, 2.5, Z], 0.34, ...bells.slice(0, 3).map((p, i) => act.swing(p, 1.8, { turn: 0.8, after: 0.12 * i })));
  scene.spot("Send the marble down the rails", [[1.4, 1.55, Z], [2.4, 1.2, Z]], 0.36, ...route(scene, marble, [[1.0, SHELF + 0.1, Z], ...ENDS.flatMap(([x0, y0, x1, y1]): Vec3[] => [[x0, y0 + 0.13, Z], [x1, y1 + 0.13, Z]]), [1.72, 0.105, Z], [LIFT, 0.105, Z], [LIFT, 2.94, Z], [H1[0], H1[1] + 0.11, Z], HOME]).acts);
  scene.spot("Throw the mouse in the air", [seat[0], seat[1] + 0.2, Z], 0.32, act.go(seesaw, 0.5, { turn: -2 * LEAN, holds: 0.7 }), act.spin(flyer, 1.35, 1, { move: [0, 1.02, 0] }), act.swing(gong, 2, { turn: 0.5, after: 0.6 }));
  scene.spot("Swing the gong", G, 0.3, act.swing(gong, 2.4, { turn: 0.7 }));
  scene.spot("Pop up the toast", [O[0], O[1] + 0.24, Z], 0.34, ...toasts.map((p, i) => act.hop(p, 0.9, 0.46, { after: 0.1 * i })), act.burst(crumbs, 0.1));
  scene.spot("Spin the gears", [0.64, 1.55, 0.2], 0.4, ...cogs.map((p, i) => act.spin(p, 2.4, i % 2 ? -3 : 2)));
  scene.spot("Blow the cart along", [F[0], F[1], F[2]], 0.38, act.spin(blades, 3, 8), act.burst(gust, 0.3), act.go(cart, 3.4, { move: [0.84, 0, 0], after: 0.4 }));
  scene.spot("Open or close the box", [J[0], 0.3, J[2]], 0.32, act.flip(lid, 0.3, { turn: -1.9 }), act.flip(jack, 0.4, { move: [0, 0.44, 0] }), act.swing(jack, 1.8, { turn: 0.4, after: 0.3 }));
  scene.spot("Pat the kitten", { who: kitten.who, at: [1.75, 0.22, 0.86] }, 0.26, act.hop(kitten.body, 0.5, 0.12), act.hop(kitten.head, 0.5, 0.12));
  return scene;
}
