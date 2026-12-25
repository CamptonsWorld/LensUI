import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, mouseOf, shadeOn, type MouseOptions } from "../animals";
import { burstOf, HEART, NOTE, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** The room: half its width, its back wall, its front edge, and how high the walls are. */
const R = { w: 2.75, back: -1.4, front: 1.45, high: 2.45 };
const WINDOW = { x: 0.1, y: 1.62, a: 0.52, b: 0.4 };
/** The hole in the skirting board where the mice live. */
const HOLE = { x: 1.34, r: 0.17, high: 0.27 };

export function midnightKitchen(): Scene {
  const scene = new Scene("midnight-kitchen", "Midnight kitchen", { rock: "#8E93A6", grass: "#8CC9AE", wall: "#F1E7D2", roof: "#D07F46", wood: "#7A4C36", water: "#9CC4F2", light: "#FFCF4A", pine: "#2F6468", cloth: "#C93A3E", bloom: "#F6A3B4", metal: "#8D99AB", snow: "#F6F7FB" });
  scene.about = "Your pointer is a torch, and seven mice have come for the cheese. They would rather not be seen.";
  scene.words = "mouse mice cheese night dark torch flashlight cat fridge stove oven kettle toaster radio moon window cosy cozy house home run hide";
  scene.view = { yaw: 0.27, pitch: 0.36, distance: 17, target: [0, 0.98, 0] };
  scene.light = "night";
  scene.key = [0.42, 0.62, 0.66];
  scene.lampColour = "#FFD98F";
  scene.out = [0, 1];
  scene.torch = 2.7;
  scene.sky = skyLike("nature-blue-hour-wall", { stops: ["#0C1226", "#14204A", "#22366C", "#385590", "#5B7DB8"], loop: 40 });
  const kit = new Kit(scene, 1207);
  const [white, black, wood, red, brass, iron, cream, copper] = (["white", "black", "wood", "cloth", "brass", "iron", "trim", "roof"] as const).map((name) => kit.mat(name));
  const paper = kit.mat("paper", { surface: "pine", gain: 1.05, grain: 0.05 });
  const tile = kit.mat("tile", { surface: "wall", gain: 0.94, grain: 0.03 });
  const pale = kit.mat("pale", { surface: "rock", gain: 1.12, grain: 0.03 });
  const slate = kit.mat("slate", { surface: "pine", gain: 0.86, grain: 0.05 });
  const moonlit = kit.mat("moonlit", { surface: "water", gain: 1.02, glow: 0.34, grain: 0.03 });
  const mint = kit.mat("mint", { surface: "grass", gain: 1.06, glow: 0.06, grain: 0.03 });
  const cheese = kit.mat("cheese", { surface: "light", gain: 1.0, glow: 0.2, grain: 0.05 });
  const rind = kit.mat("rind", { surface: "roof", gain: 1.12, glow: 0.12, grain: 0.05 });
  const pink = kit.mat("pink", { surface: "bloom", gain: 1.0, glow: 0.24, grain: 0.03 });
  const [grey, brown, coal, milk] = [kit.mat("grey", { surface: "rock", gain: 1.3, glow: 0.14, grain: 0.05 }), kit.mat("brown", { surface: "wood", gain: 1.5, glow: 0.12, grain: 0.05 }), kit.mat("coal", { surface: "metal", gain: 0.5, glow: 0.04, grain: 0.05 }), kit.mat("milk", { surface: "snow", gain: 1.04, glow: 0.2, grain: 0.03 })];
  const embers = kit.mat("coals", { surface: "roof", gain: 1.35, glow: 0.7, grain: 0.2 });
  const cosy = kit.mat("cosy", { surface: "light", gain: 1.05, glow: 0.72 });
  const [bulb, inside] = [kit.mat("lit"), kit.mat("lit2")];

  // ── the room: checked tiles, with the Moon on them ──
  const beam = (x: number, z: number) => {
    const [a, b] = [x + 0.72 + (z + 0.2) * 0.4, z - 0.42];
    return Math.abs(a) < 0.62 && Math.abs(b) < 0.72 && Math.abs(a) > 0.045 && Math.abs(b) > 0.06;
  };
  scene.add(box(0, -0.08, (R.back + R.front) / 2, R.w, 0.08, (R.front - R.back) / 2, 0.015), (x, _y, z, _nx, ny): Paint | null => {
    if (ny < -0.5) return null;
    if (ny < 0.5) return { mat: wood, tone: 0.9 };
    const [i, j] = [(x + 9) / 0.36, (z + 9) / 0.36];
    const line = Math.min(fract(i), fract(j)) < 0.07;
    const light = (Math.floor(i) + Math.floor(j)) % 2 === 0;
    if (beam(x, z) && !line) return { mat: moonlit, tone: light ? 1.05 : 0.6 };
    return { mat: light ? pale : slate, tone: line ? 0.7 : 1 };
  });
  const covered = (x: number, y: number) => (x < -1.95 && y < 1.68) || (x > -1.84 && x < 1.08 && y < 0.8) || (x > 1.88 && y < 0.78);
  const dressed = (along: number, y: number, tone: number): Paint => {
    if (y < 0.12) return { mat: cream, tone: 0.86 * tone };
    if (y < 1.02) return { mat: tile, tone: (Math.min(fract((along + 9) / 0.145), fract(y / 0.145)) < 0.12 ? 0.72 : 1) * tone };
    if (y < 1.08) return { mat: red, tone };
    const [u, v] = [fract((along + 9) / 0.3) - 0.5, fract(y / 0.3) - 0.5];
    return { mat: paper, tone: (Math.abs(u) + Math.abs(v) < 0.13 ? 1.5 : fract((along + 9) / 0.15) < 0.08 ? 0.86 : 1) * tone };
  };
  const pane = box(WINDOW.x, WINDOW.y, R.back, WINDOW.a, WINDOW.b, 0.3);
  const den = shape((x, y, z) => Math.max(y < HOLE.high - HOLE.r ? Math.abs(x - HOLE.x) - HOLE.r : flat(x - HOLE.x, y - HOLE.high + HOLE.r) - HOLE.r, -y - 0.02, Math.abs(z - R.back) - 0.3), [HOLE.x, 0.15, R.back], 0.5);
  scene.add(without(box(0, R.high / 2, R.back - 0.07, R.w + 0.14, R.high / 2, 0.07), pane, den), (x, y, _z, _nx, ny, nz) => (nz < -0.5 || ny < -0.5 || covered(x, y) ? null : y > R.high - 0.03 ? { mat: cream, tone: 0.8 } : dressed(x, y, 1)));
  scene.add(box(-R.w - 0.07, R.high / 2, (R.back + R.front) / 2, 0.07, R.high / 2, (R.front - R.back) / 2), (_x, y, z, nx, ny) => (nx < -0.5 || ny < -0.5 ? null : y > R.high - 0.03 || z > R.front - 0.03 ? { mat: cream, tone: 0.8 } : z < -0.8 && y < 1.68 ? null : dressed(z, y, 0.94)));

  // ── the window, and the night in it ──
  scene.add(box(WINDOW.x, WINDOW.y, R.back - 0.17, WINDOW.a, WINDOW.b, 0.02), (_x, y, _z, _nx, _ny, nz) => (nz < 0.5 ? null : { mat: kit.mat("sky", { surface: "water", gain: 0.34, glow: 0.1, grain: 0.02 }), tone: 1.3 - (y - WINDOW.y) * 0.7 }), { shadow: false });
  scene.add(tipped(cylinder(WINDOW.x + 0.2, WINDOW.y + 0.13, R.back - 0.13, 0.13, 0.012), [WINDOW.x + 0.2, WINDOW.y + 0.13, R.back - 0.13], [1, 0, 0], Math.PI / 2), { mat: kit.mat("moon", { surface: "light", gain: 1.12, glow: 0.94, grain: 0, soft: true }), tone: 1 }, { shadow: false });
  for (const [x, y] of [[-0.36, 0.22], [-0.2, 0.06], [-0.08, 0.27], [0.38, -0.12], [-0.4, -0.18], [0.12, -0.2]]) scene.disc({ at: [WINDOW.x + x, WINDOW.y + y, R.back - 0.14], faces: [0, 0, 1], r: 0.014, mat: cosy, moves: DISC.twinkle, start: fract(x * 7.3) });
  scene.add(together(box(WINDOW.x, WINDOW.y, R.back, 0.018, WINDOW.b, 0.03), box(WINDOW.x, WINDOW.y, R.back, WINDOW.a, 0.018, 0.03), without(box(WINDOW.x, WINDOW.y, R.back + 0.01, WINDOW.a + 0.06, WINDOW.b + 0.06, 0.03), box(WINDOW.x, WINDOW.y, R.back, WINDOW.a, WINDOW.b, 0.2)), box(WINDOW.x, WINDOW.y - WINDOW.b - 0.06, R.back + 0.08, WINDOW.a + 0.1, 0.025, 0.09)), { mat: cream, tone: 1.05 });
  for (const s of [-1, 1]) scene.add(shape((x, y, z) => {
    const inner = 0.1 + 0.16 * clamp((y - WINDOW.y + 0.5) / 0.9, 0, 1) ** 2;
    return Math.max(Math.abs(s * (x - WINDOW.x) - WINDOW.a - 0.09 + inner * 0.35) - inner, Math.abs(y - WINDOW.y - 0.02) - 0.49, Math.abs(z - R.back - 0.075 - 0.018 * Math.sin(x * 62)) - 0.018) * 0.7;
  }, [WINDOW.x + s * 0.55, WINDOW.y, R.back + 0.08], 0.7), (x, y) => ({ mat: (fract((x + 9) / 0.1) < 0.5) === (fract(y / 0.1) < 0.5) ? milk : red, tone: 1 }));

  // ── a fridge with something in it ──
  const F: Vec3 = [-2.34, 0, -1.05];
  scene.add(without(box(F[0], 0.86, F[2], 0.39, 0.84, 0.34, 0.07), box(F[0], 0.86, F[2] + 0.2, 0.33, 0.76, 0.42)), (x, y, z, nx, ny, nz) => (nx < -0.5 || ny < -0.9 ? null : Math.abs(x - F[0]) < 0.335 && y > 0.08 && y < 1.64 && z < F[2] + 0.31 && nz > -0.5 ? { mat: inside, tone: 0.95 } : { mat: mint, tone: 0.95 }));
  for (const y of [0.42, 0.78, 1.14]) scene.add(box(F[0], y, F[2] + 0.02, 0.33, 0.012, 0.24), { mat: white, tone: 1 }, { shadow: false });
  scene.add(together(cylinder(F[0] - 0.2, 0.9, F[2] + 0.12, 0.06, 0.1), cylinder(F[0] - 0.2, 1.03, F[2] + 0.12, 0.03, 0.05)), milk);
  scene.add(shape((x, y, z) => Math.max(flat(x - F[0] - 0.08, z - F[2] - 0.08) - 0.15, Math.abs(y - 0.85) - 0.055), [F[0] + 0.08, 0.85, F[2] + 0.08], 0.2), (_x, y) => ({ mat: y > 0.88 ? pink : milk, tone: 1 }));
  scene.add(sphere(F[0] + 0.08, 0.93, F[2] + 0.08, 0.035), red);
  scene.add(together(sphere(F[0] - 0.18, 0.51, F[2] + 0.12, 0.075), sphere(F[0] + 0.2, 0.5, F[2] + 0.14, 0.065)), red);
  scene.add(sphere(F[0] + 0.02, 0.52, F[2] + 0.14, 0.085), slate);
  scene.add(box(F[0] - 0.05, 1.22, F[2] + 0.1, 0.17, 0.06, 0.1, 0.01), cheese);
  scene.add(together(box(F[0] - 0.16, 0.22, F[2] + 0.1, 0.09, 0.1, 0.1, 0.03), cylinder(F[0] + 0.12, 0.23, F[2] + 0.1, 0.075, 0.13)), copper);
  const fridge = scene.part({ pivot: [F[0] - 0.36, 0, F[2] + 0.33] });
  scene.add(box(F[0], 0.86, F[2] + 0.385, 0.39, 0.84, 0.045, 0.04), (_x, y) => ({ mat: mint, tone: Math.abs(y - 1.2) < 0.012 ? 0.66 : 1.02 }), { part: fridge });
  scene.add(together(capsuleOn([F[0] + 0.3, 1.28, F[2] + 0.46], [F[0] + 0.3, 1.5, F[2] + 0.46]), capsuleOn([F[0] + 0.3, 0.82, F[2] + 0.46], [F[0] + 0.3, 1.1, F[2] + 0.46])), brass, { part: fridge });
  const magnet = (x: number, y: number, mat: number) => scene.disc({ at: [x, y, F[2] + 0.438], faces: [0, 0, 1], r: 0.032, mat, moves: DISC.part + fridge });
  magnet(F[0] - 0.18, 1.45, red); magnet(F[0] - 0.05, 1.52, cheese); magnet(F[0] - 0.12, 1.34, moonlit);
  scene.add(box(F[0] - 0.12, 0.95, F[2] + 0.434, 0.09, 0.11, 0.005), (x, y) => ({ mat: Math.abs(x - F[0] + 0.12) < 0.05 && Math.abs(y - 0.94) < 0.04 ? cheese : milk, tone: 1 }), { part: fridge });
  scene.lamp([F[0], 1.0, F[2] + 0.5], { reach: 1.5, power: 1.3, group: 1 });

  // ── the range, still warm ──
  const S: Vec3 = [-1.38, 0, -1.06];
  scene.add(without(box(S[0], 0.42, S[2], 0.44, 0.4, 0.33, 0.03), box(S[0] - 0.05, 0.36, S[2] + 0.36, 0.2, 0.13, 0.12)), (x, y, _z, nx, ny, nz) => (nx < -0.5 || ny < -0.9 ? null : ny > 0.6 ? { mat: iron, tone: 0.85 } : { mat: red, tone: nz > 0.5 && (Math.abs(y - 0.6) < 0.01 || Math.abs(x - S[0] - 0.24) < 0.01) ? 0.6 : 1.05 }));
  scene.add(box(S[0] - 0.05, 0.36, S[2] + 0.25, 0.2, 0.13, 0.012), (x, y) => ({ mat: embers, tone: 0.78 + 0.5 * Math.max(0, noise(x * 20, y * 24, 1)) - (y - 0.3) * 0.9 }), { shadow: false });
  scene.add(together(box(S[0] - 0.05, 0.36, S[2] + 0.34, 0.012, 0.13, 0.01), box(S[0] - 0.05, 0.53, S[2] + 0.36, 0.23, 0.018, 0.02), box(S[0], 0.7, S[2] + 0.38, 0.4, 0.014, 0.014)), brass);
  for (const x of [-0.3, -0.12, 0.06, 0.3]) scene.add(tipped(cylinder(S[0] + x, 0.64, S[2] + 0.35, 0.034, 0.024), [S[0] + x, 0.64, S[2] + 0.35], [1, 0, 0], Math.PI / 2), { mat: cream, tone: 1.05 });
  scene.lamp([S[0] - 0.05, 0.3, S[2] + 0.75], { reach: 0.9, power: 0.5, group: 1 });
  const K: Vec3 = [S[0] - 0.2, 0.83, S[2] + 0.06];
  scene.add(melted(0.03, ellipsoid(K[0], K[1] + 0.12, K[2], 0.15, 0.13, 0.15), pole([K[0] + 0.11, K[1] + 0.1, K[2] + 0.02], [K[0] + 0.24, K[1] + 0.22, K[2] + 0.04], 0.04, 0.022)), { mat: copper, tone: 1.15 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - K[0], y - K[1] - 0.2) - 0.14) - 0.016, Math.abs(z - K[2]) - 0.018, K[1] + 0.22 - y), [K[0], K[1] + 0.3, K[2]], 0.18), black);
  const lid = scene.part({ pivot: [K[0], K[1] + 0.24, K[2]], axis: [0, 0, 1] });
  scene.add(together(ellipsoid(K[0], K[1] + 0.235, K[2], 0.08, 0.025, 0.08), sphere(K[0], K[1] + 0.27, K[2], 0.024)), brass, { part: lid });
  const steam = scene.burst({ at: [K[0] + 0.26, K[1] + 0.25, K[2] + 0.05], count: 46, mat: [white, milk], r: 0.055, speed: 0.75, gravity: -0.5, seconds: 2.4, way: [0.55, 1, 0.1], spread: 0.35, wide: 0.02 });
  scene.add(together(without(cylinder(S[0] + 0.2, 0.94, S[2] - 0.06, 0.15, 0.11), cylinder(S[0] + 0.2, 1.0, S[2] - 0.06, 0.13, 0.1)), box(S[0] + 0.2, 1.0, S[2] - 0.06, 0.2, 0.012, 0.022)), iron);
  scene.add(cylinder(S[0] + 0.2, 1.0, S[2] - 0.06, 0.125, 0.012), rind, { shadow: false });
  // Pans on a rail above it.
  scene.add(together(box(S[0], 1.98, R.back + 0.1, 0.46, 0.016, 0.016), box(S[0] - 0.42, 1.98, R.back + 0.05, 0.014, 0.014, 0.06), box(S[0] + 0.42, 1.98, R.back + 0.05, 0.014, 0.014, 0.06)), brass);
  const pans = scene.part({ pivot: [S[0], 1.96, R.back + 0.1], axis: [0, 0, 1] });
  for (const [x, r, m] of [[-0.31, 0.11, copper], [-0.04, 0.135, iron], [0.25, 0.1, copper]] as const) {
    const y = 1.96 - 0.28 - r * 0.6;
    scene.add(together(box(S[0] + x, 1.86, R.back + 0.11, 0.016, 0.12, 0.01), tipped(without(cylinder(S[0] + x, y, R.back + 0.12, r, 0.035), cylinder(S[0] + x, y + 0.03, R.back + 0.12, r - 0.02, 0.035)), [S[0] + x, y, R.back + 0.12], [1, 0, 0], Math.PI / 2)), (X, Y) => ({ mat: m, tone: flat(X - S[0] - x, Y - y) < r - 0.03 ? 0.72 : 1.15 }), { part: pans });
  }

  // ── a counter under the window ──
  const C = { x: 0.08, a: 1.0, y: 0.8, z: -1.07, b: 0.31 };
  const basin = box(0.12, C.y + 0.02, C.z + 0.03, 0.27, 0.14, 0.17, 0.03);
  scene.add(box(C.x, 0.41, C.z, C.a, 0.37, C.b), (x, y, _z, nx, ny, nz) => {
    if (nx < -0.5 || Math.abs(ny) > 0.5 || nz < -0.5) return null;
    const door = fract((x - C.x + C.a) / 0.5);
    return { mat: cream, tone: door < 0.05 || y < 0.1 ? 0.66 : Math.max(Math.abs(door - 0.52) / 0.33, Math.abs(y - 0.45) / 0.23) > 1 ? 1.02 : 0.86 };
  });
  for (const k of [0, 1, 2, 3]) scene.add(sphere(C.x - C.a + 0.42 + k * 0.5, 0.62, C.z + C.b + 0.02, 0.02), brass);
  scene.add(without(box(C.x, C.y, C.z + 0.01, C.a + 0.02, 0.03, C.b + 0.02, 0.01), basin), (x, _y, z) => ({ mat: wood, tone: 1.35 + 0.14 * noise(x * 3, 1, z * 30) }));
  scene.add(without(box(0.12, C.y - 0.06, C.z + 0.03, 0.29, 0.09, 0.19, 0.03), basin), { mat: milk, tone: 0.95 });
  scene.add(melted(0.01, pole([0.12, C.y, C.z - 0.2], [0.12, C.y + 0.28, C.z - 0.2], 0.022), pole([0.12, C.y + 0.28, C.z - 0.2], [0.12, C.y + 0.27, C.z - 0.03], 0.022), pole([0.12, C.y + 0.27, C.z - 0.03], [0.12, C.y + 0.2, C.z - 0.02], 0.022)), brass);
  scene.add(together(sphere(0.02, C.y + 0.06, C.z - 0.2, 0.03), sphere(0.22, C.y + 0.06, C.z - 0.2, 0.03)), (x) => ({ mat: x < 0.12 ? red : moonlit, tone: 1 }));
  const gush = scene.burst({ at: [0.12, C.y + 0.18, C.z - 0.02], count: 90, mat: [white, moonlit], r: 0.022, speed: 0.12, gravity: 3.6, seconds: 1.1, spread: 0.3, wide: 0.016 });
  const T: Vec3 = [-0.6, C.y + 0.03, C.z + 0.02];
  scene.add(without(box(T[0], T[1] + 0.13, T[2], 0.17, 0.12, 0.1, 0.05), box(T[0], T[1] + 0.24, T[2] + 0.03, 0.12, 0.08, 0.018), box(T[0], T[1] + 0.24, T[2] - 0.03, 0.12, 0.08, 0.018)), (_x, y) => ({ mat: y < T[1] + 0.035 ? black : milk, tone: 1 }));
  scene.add(box(T[0] + 0.18, T[1] + 0.15, T[2], 0.02, 0.012, 0.022), black);
  const toast = scene.part({ pivot: [T[0], T[1] + 0.2, T[2]], axis: [0, 0, 1] });
  for (const z of [0.03, -0.03]) scene.add(box(T[0], T[1] + 0.21, T[2] + z, 0.1, 0.08, 0.013, 0.012), (x, y) => ({ mat: Math.max(Math.abs(x - T[0]) / 0.1, Math.abs(y - T[1] - 0.21) / 0.08) > 0.82 ? rind : cream, tone: 1 }), { part: toast });
  const crumbs = scene.burst({ at: [T[0], T[1] + 0.3, T[2]], count: 26, mat: [rind, cream], r: 0.02, speed: 1, gravity: 2.8, seconds: 1.2, spread: 0.7, wide: 0.08 });
  const J: Vec3 = [0.76, C.y + 0.03, C.z + 0.04];
  scene.add(without(shape((x, y, z) => Math.max(flat(x - J[0], z - J[2]) - 0.165 + 0.9 * Math.max(0, 0.05 - y + J[1]) ** 1.4 + 0.8 * Math.max(0, y - J[1] - 0.2) ** 1.3, Math.abs(y - J[1] - 0.15) - 0.15) * 0.8, [J[0], J[1] + 0.15, J[2]], 0.3), cylinder(J[0], J[1] + 0.28, J[2], 0.11, 0.14)), (x, y) => ({ mat: Math.abs(y - J[1] - 0.15) < 0.055 && Math.abs(x - J[0]) < 0.1 ? cream : moonlit, tone: 0.95 }));
  scene.add(cylinder(J[0], J[1] + 0.14, J[2], 0.12, 0.012), black, { shadow: false });
  const jar = scene.part({ pivot: [J[0] + 0.1, J[1] + 0.3, J[2]], axis: [0, 0, 1] });
  scene.add(together(ellipsoid(J[0], J[1] + 0.315, J[2], 0.135, 0.035, 0.135), sphere(J[0], J[1] + 0.37, J[2], 0.034)), { mat: moonlit, tone: 1.05 }, { part: jar });
  const furs = { white: milk, pink, black };
  const thief = scene.part({ pivot: [J[0], J[1], J[2]], shown: [0, 0.2, 0.0] });
  scene.put(mouseOf(furs, brown, { small: true, tail: 0 }), [J[0], J[1] - 0.12, J[2]], { size: 0.92, part: thief });

  // ── the lamp over the sink ──
  scene.add(melted(0.01, pole([WINDOW.x, 2.3, R.back], [WINDOW.x, 2.32, R.back + 0.4], 0.018), pole([WINDOW.x, 2.32, R.back + 0.4], [WINDOW.x, 2.24, R.back + 0.44], 0.018)), iron);
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - WINDOW.x, z - R.back - 0.44) - 0.04 - (2.25 - y) * 1.1) * 0.66 - 0.014, Math.abs(y - 2.17) - 0.085), [WINDOW.x, 2.17, R.back + 0.44], 0.24), (_x, _y, _z, _nx, ny) => ({ mat: ny < -0.1 ? milk : red, tone: 1.05 }));
  scene.add(sphere(WINDOW.x, 2.11, R.back + 0.44, 0.055), bulb, { shadow: false });
  scene.lamp([WINDOW.x, 1.95, R.back + 0.62], { reach: 5.5, power: 2, group: 0, halo: 0.5 });

  // ── where the mice live ──
  scene.add(box(HOLE.x, 0.15, R.back - 0.17, 0.2, 0.17, 0.02), (x, y) => ({ mat: cosy, tone: 0.8 + 0.2 * noise(x * 9, y * 9, 1) }), { shadow: false });
  scene.add(without(shape((x, y, z) => Math.max(y < HOLE.high - HOLE.r ? Math.abs(x - HOLE.x) - HOLE.r - 0.035 : flat(x - HOLE.x, y - HOLE.high + HOLE.r) - HOLE.r - 0.035, -y, Math.abs(z - R.back - 0.01) - 0.022), [HOLE.x, 0.15, R.back], 0.3), den), { mat: wood, tone: 1.35 });
  const front = scene.part({ pivot: [HOLE.x - HOLE.r + 0.01, 0, R.back + 0.02] });
  scene.add(shape((x, y, z) => Math.max(y < HOLE.high - HOLE.r ? Math.abs(x - HOLE.x) - HOLE.r + 0.008 : flat(x - HOLE.x, y - HOLE.high + HOLE.r) - HOLE.r + 0.008, 0.005 - y, Math.abs(z - R.back - 0.02) - 0.014), [HOLE.x, 0.15, R.back + 0.02], 0.3), (x) => ({ mat: red, tone: fract((x + 9) / 0.07) < 0.14 ? 0.7 : 1.05 }), { part: front });
  scene.add(sphere(HOLE.x + 0.11, 0.12, R.back + 0.045, 0.016), brass, { part: front });
  scene.disc({ at: [HOLE.x, 0.21, R.back + 0.038], faces: [0, 0, 1], r: 0.034, mat: cosy, moves: DISC.part + front });
  scene.add(box(HOLE.x, 0.012, R.back + 0.12, 0.17, 0.012, 0.08), { mat: copper, tone: 0.9 });
  scene.add(together(box(HOLE.x + 0.28, 0.16, R.back + 0.04, 0.045, 0.06, 0.035, 0.01), pole([HOLE.x + 0.28, 0, R.back + 0.04], [HOLE.x + 0.28, 0.12, R.back + 0.04], 0.012)), (_x, y) => ({ mat: y > 0.1 ? moonlit : iron, tone: Math.abs(y - 0.175) < 0.008 ? 0.4 : 1 }));
  scene.lamp([HOLE.x, 0.24, R.back + 0.3], { reach: 0.6, power: 0.6, group: 1 });
  const sleepy = scene.part({ pivot: [HOLE.x, 0, R.back - 0.02], shown: [0, 0, 0.38] });
  scene.put(mouseOf(furs, grey, { small: true, cap: red, tail: 0 }).add(cylinder(0.09, 0.17, 0.12, 0.02, 0.045), milk).add(ellipsoid(0.09, 0.25, 0.12, 0.017, 0.032, 0.017), cosy, { shadow: false }), [HOLE.x, 0.01, R.back - 0.06], { size: 0.72, part: sleepy });

  // ── a clock, a dresser with the good plates, and a radio ──
  const O: Vec3 = [1.38, 1.84, R.back + 0.03];
  scene.add(tipped(cylinder(O[0], O[1], O[2], 0.21, 0.035), O, [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => ({ mat: flat(x - O[0], y - O[1]) > 0.17 || nz < 0.5 ? red : milk, tone: 1.05 }));
  for (let k = 0; k < 12; k++) scene.disc({ at: [O[0] + Math.sin((k * TAU) / 12) * 0.14, O[1] + Math.cos((k * TAU) / 12) * 0.14, O[2] + 0.04], faces: [0, 0, 1], r: k % 3 ? 0.009 : 0.014, mat: black });
  for (const [hand, long, wide] of [["hour", 0.075, 0.013], ["minute", 0.115, 0.01]] as const) scene.add(box(O[0], O[1] + long / 2, O[2] + (hand === "hour" ? 0.045 : 0.055), wide, long / 2 + 0.01, 0.005), black, { part: scene.part({ pivot: O, axis: [0, 0, 1], hand }), shadow: false });
  const B: Vec3 = [2.32, 0, -1.12];
  scene.add(box(B[0], 0.4, B[2], 0.4, 0.4, 0.26, 0.01), (x, y, _z, nx, ny, nz) => (nx > 0.9 || ny < -0.5 || nz < -0.5 ? { mat: wood, tone: 0.9 } : { mat: wood, tone: ny > 0.5 ? 1.4 : Math.abs(x - B[0]) < 0.012 || Math.abs(y - 0.6) < 0.01 ? 0.6 : 1.18 }));
  scene.add(together(...[-0.2, 0.2].map((x) => sphere(B[0] + x, 0.69, B[2] + 0.27, 0.02)), ...[-0.06, 0.06].map((x) => sphere(B[0] + x, 0.36, B[2] + 0.27, 0.02))), brass);
  scene.add(without(box(B[0], 1.4, R.back + 0.1, 0.4, 0.58, 0.1), box(B[0], 1.42, R.back + 0.16, 0.36, 0.52, 0.13)), { mat: wood, tone: 1.12 });
  for (const y of [1.2, 1.52]) scene.add(box(B[0], y, R.back + 0.1, 0.37, 0.014, 0.1), { mat: wood, tone: 1.35 });
  for (const [x, y, r, m] of [[-0.21, 1.33, 0.115, red], [0.06, 1.33, 0.115, moonlit], [0.27, 1.3, 0.08, red], [-0.18, 1.65, 0.115, moonlit], [0.12, 1.65, 0.115, red]] as const) scene.add(tipped(cylinder(B[0] + x, y, R.back + 0.07, r, 0.014), [B[0] + x, y, R.back + 0.07], [1, 0, 0], Math.PI / 2 - 0.12), (X, Y) => ({ mat: Math.abs(flat(X - B[0] - x, Y - y) - r * 0.74) < 0.014 ? m : milk, tone: 1 }));
  for (const [x, m] of [[-0.24, moonlit], [-0.08, red], [0.08, milk], [0.24, moonlit]] as const) scene.add(cylinder(B[0] + x, 1.88, R.back + 0.12, 0.05, 0.05), m);
  const [Q, bounces] = [[2.2, 0.8, -1.02] as Vec3, scene.part({ pivot: [2.2, 0.8, -1.02] })];
  scene.add(box(Q[0], Q[1] + 0.13, Q[2], 0.2, 0.125, 0.08, 0.04), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && flat(x - Q[0] + 0.07, y - Q[1] - 0.12) < 0.078 ? brass : copper, tone: nz > 0.5 && flat(x - Q[0] + 0.07, y - Q[1] - 0.12) < 0.078 ? 0.7 + 0.5 * fract(y / 0.03) : 1.05 }), { part: bounces });
  scene.add(box(Q[0] + 0.1, Q[1] + 0.17, Q[2] + 0.081, 0.06, 0.028, 0.006), cosy, { part: bounces, shadow: false });
  scene.add(tipped(cylinder(Q[0] + 0.1, Q[1] + 0.08, Q[2] + 0.085, 0.026, 0.014), [Q[0] + 0.1, Q[1] + 0.08, Q[2] + 0.085], [1, 0, 0], Math.PI / 2), cream, { part: bounces });
  scene.add(pole([Q[0] - 0.15, Q[1] + 0.25, Q[2]], [Q[0] - 0.24, Q[1] + 0.48, Q[2]], 0.009), iron, { part: bounces });

  // ── a chair with a cat that sleeps through all of it ──
  const [X, Z, up] = [2.32, 0.34, 0.44];
  scene.add(together(box(X, up, Z, 0.3, 0.025, 0.28, 0.01), ...[[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]].map(([a, b]) => pole([X + a, 0, Z + b], [X + a, up, Z + b], 0.028)), pole([X + 0.27, up, Z - 0.24], [X + 0.3, up + 0.62, Z - 0.24], 0.026), pole([X + 0.27, up, Z + 0.24], [X + 0.3, up + 0.62, Z + 0.24], 0.026), ...[0.24, 0.42, 0.6].map((y) => box(X + 0.29, up + y, Z, 0.014, 0.035, 0.24))), { mat: wood, tone: 1.3 });
  scene.add(box(X - 0.02, up + 0.06, Z, 0.27, 0.045, 0.25, 0.045), (x, _y, z) => ({ mat: (fract((x + 9) / 0.12) < 0.5) === (fract((z + 9) / 0.12) < 0.5) ? milk : red, tone: 1 }));
  const fur = { coat: "roof", marks: milk, pattern: "tabby", pose: "loaf" } as const;
  const [naps, wakes] = [catOf(kit, { ...fur, asleep: true }), catOf(kit, { ...fur, eyes: cosy })];
  const lies: Vec3 = [X - 0.03, up + 0.1, Z];
  const [spin, size] = [-0.35, 1.0];
  const nape: Vec3 = [lies[0] + (naps.neck[0] * Math.cos(spin) + naps.neck[2] * Math.sin(spin)) * size, lies[1] + naps.neck[1] * size, lies[2] + (naps.neck[2] * Math.cos(spin) - naps.neck[0] * Math.sin(spin)) * size];
  const breath = scene.part({ pivot: lies, move: [0, 0.008, 0], beats: 5 });
  scene.put(naps.body, lies, { yaw: spin, size, part: breath });
  const dreams = scene.part({ pivot: nape, move: [0, 0.008, 0], beats: 5 });
  scene.put(naps.head, nape, { yaw: spin, size, part: dreams });
  const looks = scene.part({ pivot: nape, away: true, watch: { front: [Math.sin(spin), 0, Math.cos(spin)], most: 0.9 } });
  scene.put(wakes.head, nape, { yaw: spin, size, part: looks });

  // ── a spider on the wall ──
  const A: Vec3 = [-2.42, 2.3, 0.45];
  scene.add(together(pole([-R.w, 2.3, 0.45], A, 0.02), pole([-R.w, 2.14, 0.45], [-2.6, 2.3, 0.45], 0.014)), wood);
  const spider = scene.part({ pivot: A, swing: 0.05, beats: 5, axis: [0, 0, 1], shown: [0, -0.5, 0] });
  scene.add(ellipsoid(A[0], A[1] - 0.14, A[2], 0.05, 0.045, 0.045), coal, { part: spider });
  for (let k = 0; k < 44; k++) scene.disc({ at: [A[0], A[1] - 0.02 - k * 0.026, A[2]], faces: [0.3, 0.2, 1], r: 0.008, mat: white });
  for (let k = 0; k < 8; k++) {
    const a = (k < 4 ? 0 : Math.PI) + (k % 4) * 0.42 - 0.63;
    for (const [r, y] of [[0.06, 0.0], [0.09, 0.012], [0.115, -0.015], [0.13, -0.045]]) scene.disc({ at: [A[0] + Math.cos(a) * r, A[1] - 0.14 + y, A[2] + Math.sin(a) * r], faces: [0, 0.2, 1], r: 0.012, mat: coal, moves: DISC.part + spider });
  }
  for (const s of [-1, 1]) scene.disc({ at: [A[0] + s * 0.018, A[1] - 0.125, A[2] + 0.045], faces: [0, 0, 1], r: 0.013, mat: milk, moves: DISC.part + spider });

  // ── what they came for ──
  const M: Vec3 = [0.2, 0, 0.46];
  scene.add(cylinder(M[0], 0.02, M[2], 0.52, 0.02, 0.01), { mat: wood, tone: 1.4 });
  const wheel = scene.part({ pivot: [M[0], 0.04, M[2]] });
  const bites = [sphere(M[0] - 0.36, 0.2, M[2] + 0.22, 0.09), sphere(M[0] + 0.1, 0.31, M[2] + 0.18, 0.06), sphere(M[0] - 0.16, 0.31, M[2] - 0.1, 0.05), sphere(M[0] + 0.0, 0.16, M[2] + 0.42, 0.075), sphere(M[0] + 0.4, 0.14, M[2] - 0.06, 0.07)];
  scene.add(without(shape((x, y, z) => {
    const a = Math.atan2(z - M[2], x - M[0]);
    return Math.max(flat(x - M[0], z - M[2]) - 0.42, Math.abs(y - 0.175) - 0.135, -Math.max(Math.abs(a - 0.62) - 0.4, 0.02 - flat(x - M[0], z - M[2])) * 0.3);
  }, [M[0], 0.18, M[2]], 0.5), ...bites), (x, y, z) => ({ mat: flat(x - M[0], z - M[2]) > 0.405 && y < 0.3 ? rind : cheese, tone: flat(x - M[0], z - M[2]) > 0.405 ? 1.05 : 1 + 0.06 * noise(x * 12, y * 12, z * 12) }), { part: wheel });
  scene.put(mouseOf(furs, milk, { small: true, scarf: red, tail: -1 }), [M[0] - 0.14, 0.305, M[2] - 0.05], { yaw: 0.2, size: 1.05, part: wheel });

  // ── the mice ──
  const floor = { from: [-2.42, 0, -0.5] as Vec3, to: [1.82, 0, 1.28] as Vec3 };
  const scurry = (coat: number, o: MouseOptions, mask: boolean): Thing => {
    const t = new Thing()
      .add(melted(0.03, ellipsoid(0, 0.082, -0.03, 0.078, 0.076, 0.13), ellipsoid(0, 0.1, 0.12, 0.054, 0.05, 0.068), ellipsoid(0, 0.086, 0.185, 0.026, 0.022, 0.034)), (_x, y, z) => ({ mat: o.scarf !== undefined && Math.abs(z - 0.065) < 0.022 ? o.scarf : mask && z < 0.05 && fract((z + 1) / 0.07) < 0.45 ? black : mask && Math.abs(y - 0.12) < 0.016 && z > 0.11 ? black : coat, tone: 1 }))
      .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.056, 0.158, 0.085, 0.042, 0.046, 0.016))), (x, y, z) => ({ mat: z > 0.088 && flat(Math.abs(x) - 0.056, y - 0.158) < 0.028 ? pink : coat, tone: 1.05 }))
      .add(melted(0.005, pole([0, 0.06, -0.14], [0.03, 0.09, -0.24], 0.014, 0.012), pole([0.03, 0.09, -0.24], [-0.02, 0.15, -0.33], 0.012, 0.009)), pink)
      .add(together(...[-1, 1].flatMap((s) => [ellipsoid(s * 0.05, 0.012, 0.07, 0.02, 0.014, 0.035), ellipsoid(s * 0.06, 0.012, -0.08, 0.022, 0.014, 0.04)])), pink);
    for (const s of [-1, 1]) t.disc({ at: [s * 0.042, 0.122, 0.16], faces: [s * 0.6, 0.3, 1], r: 0.013, mat: mask ? milk : black, light: [1, 1, 0, 0] });
    return t.disc({ at: [0, 0.092, 0.222], faces: [0, 0.2, 1], r: 0.014, mat: pink, light: [1, 0.8, 0, 0] });
  };
  const shade = kit.mat("under", { surface: "pine", gain: 0.34, grain: 0, soft: true });
  const mice = ([[-0.62, 0.32, 1.35, grey, {}], [-0.58, 0.86, 1.9, brown, { scarf: moonlit }], [-0.12, 1.18, 2.7, milk, {}], [0.62, 1.16, -2.6, coal, {}], [1.02, 0.74, -1.95, grey, { scarf: red }], [0.98, 0.22, -1.3, brown, {}], [-1.5, 0.66, 1.4, grey, {}]] as [number, number, number, number, MouseOptions][]).map(([x, z, yaw, coat, dress], k) => {
    const home: Vec3 = [x, 0, z];
    const way: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const s = k === 6 ? 1.6 : 1.45 + 0.12 * fract(k * 0.618);
    const who = scene.follower({ home, front: way, ...floor, speed: 2.5 + 0.6 * fract(k * 0.41), strolls: 26, shy: { near: 1.05 } });
    const nibbles = scene.part({ pivot: [x, 0.05, z], axis: [way[2], 0, -way[0]], swing: 0.07, beats: 14 + k * 3, start: k, with: { who, when: "stays" } });
    scene.put(mouseOf(furs, coat, { small: true, tail: k % 2 ? 1 : -1, ...dress }).add(box(0, 0.12, 0.115, 0.034, 0.024, 0.02, 0.006), cheese).with(shadeOn(kit, 0.1, 0.1, shade)), home, { yaw, size: s * 0.92, part: nibbles });
    const runs = scene.part({ pivot: [x, 0.02, z], axis: [way[2], 0, -way[0]], swing: 0.16, start: k, with: { who, when: "goes", pace: TAU / 0.24 } });
    scene.put(scurry(coat, dress, k === 6).with(shadeOn(kit, 0.09, 0.16, shade)), home, { yaw, size: s, part: runs });
    return who;
  });

  // ── what a touch does ──
  const notes = (at: Vec3, mat: number) => burstOf(scene, { speed: 0.8, gravity: -0.1, seconds: 2.2, whole: true }, pictures(NOTE, { x: mat }, [0, 1, 2].map((k) => ({ at: [at[0] + (k - 1) * 0.2, at[1], at[2] + 0.1] as Vec3, way: [(k - 1) * 0.4, 0.9, 0.1] as Vec3, start: 0.2 * k }))));
  const [song, clang] = [notes([Q[0], Q[1] + 0.5, Q[2] + 0.1], cosy), notes([S[0], 1.75, R.back + 0.25], milk)];
  const love = burstOf(scene, { speed: 0.6, gravity: -0.1, seconds: 2, whole: true }, pictures(HEART, { x: pink }, [{ at: [HOLE.x, 0.5, R.back + 0.4], way: [0, 1, 0], start: 0 }]));
  const jump = (first: number, high: number) => mice.map((who, k) => act.hop({ who }, 0.36, high, { after: first + k * 0.09 }));
  scene.spot("Look in the biscuit jar", [J[0], J[1] + 0.25, J[2]], 0.24, act.go(jar, 3.2, { turn: -1.1, move: [0.05, 0.06, 0] }), act.go(thief, 2.6, { move: [0, 0.23, 0], after: 0.3 }), act.swing(thief, 1.1, { turn: 0.5, after: 1.2 }));
  scene.spot("Pop the toaster", [T[0], T[1] + 0.2, T[2]], 0.24, act.bow(toast, 0.9, [0, 0.62, 0]), act.spin(toast, 0.9, 1), act.burst(crumbs));
  scene.spot("Turn the tap on", [0.12, C.y + 0.2, C.z - 0.08], 0.2, act.burst(gush), act.burst(gush, 0.9), act.burst(gush, 1.8));
  scene.spot("Put the kettle on", [K[0], K[1] + 0.16, K[2]], 0.24, act.burst(steam), act.burst(steam, 1.6), ...[0.3, 0.55, 0.8, 1.9, 2.15].map((after) => act.hop(lid, 0.22, 0.05, { turn: 0.25, after })));
  scene.spot("Set the pans ringing", [S[0], 1.72, R.back + 0.1], 0.34, act.swing(pans, 1.9, { turn: 0.3 }), act.burst(clang, 0.1));
  scene.spot("Switch the kitchen lamp", [WINDOW.x, 2.17, R.back + 0.44], 0.24, act.lamps(0), ...jump(0.1, 0.16));
  scene.spot("Knock at the mouse's door", [HOLE.x, 0.15, R.back + 0.03], 0.24, act.go(front, 4, { turn: -1.9 }), act.go(sleepy, 3.8, { move: [0, 0, 0.38], after: 0.3 }), act.burst(love, 1.4));
  scene.spot("Turn up the radio", [Q[0], Q[1] + 0.15, Q[2]], 0.26, ...[0, 0.36, 0.72, 1.08].map((after) => act.hop(bounces, 0.3, 0.05, { turn: 0.06, after })), act.burst(song), ...jump(0.3, 0.2), ...jump(1.1, 0.2).slice(0, 4));
  scene.spot("Wake the cat", [lies[0], lies[1] + 0.2, lies[2]], 0.36, act.go(dreams, 4.5, { move: [0, -60, 0] }), act.go(looks, 4.5, { move: [0, 0.045, 0] }), ...jump(0.2, 0.26));
  scene.spot("Spin the wheel of cheese", [M[0], 0.2, M[2]], 0.42, act.spin(wheel, 2.4, 2));
  scene.spot("Let the spider down", [A[0], A[1] - 0.1, A[2]], 0.26, act.go(spider, 4.4, { move: [0, -0.92, 0] }), act.swing(spider, 1.6, { turn: 0.2, after: 1.7 }));
  scene.spot("Open or close the fridge", [F[0], 0.95, F[2] + 0.35], 0.6, act.flip(fridge, 0.9, { turn: -1.35 }), act.lamps(1, 0.15));
  return scene;

  function capsuleOn(a: Vec3, b: Vec3) {
    return melted(0.01, pole(a, b, 0.02), pole([a[0], a[1], a[2] - 0.05], a, 0.012), pole([b[0], b[1], b[2] - 0.05], b, 0.012));
  }
}
