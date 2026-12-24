import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, leaning, person, roundTrip, streak, written } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, uneven, without, type Shape, type Vec3 } from "../shapes";

/** The round belt: how far from the middle it runs, half its width, and how high it is. */
const [BELT, HALF, TOP] = [0.8, 0.17, 0.4];

/** A star with five round points, standing and facing +z. */
const star = (r: number, thick = 0.045): Shape => shape((x, y, z) => {
  const d = flat(x, y);
  return Math.max(d - r * (0.68 + 0.32 * Math.sin(Math.atan2(y, x) * 5 - Math.PI * 2)), Math.abs(z) - thick * (1.2 - 0.55 * (d / r))) * 0.6;
}, [0, 0, 0], r * 1.06);

export function starFactory(): Scene {
  const scene = new Scene("star-factory", "Star factory", { rock: "#7A74B8", grass: "#49C79A", wall: "#FFD6AC", roof: "#FF7F4A", wood: "#B26E48", water: "#46B6F5", light: "#FFD84F", pine: "#2C8298", cloth: "#E2455C", bloom: "#FF86C2", metal: "#A6B4DA", snow: "#FFF8EC" });
  scene.about = "Every star in the sky was pressed, baked and polished here, and one of today's batch has run away.";
  scene.words = "space stars moon workers machine oven conveyor belt cannon crane asteroid night shooting star whimsical";
  scene.view = { yaw: 0.28, pitch: 0.33, distance: 17.5, target: [0, 0.55, 0] };
  scene.light = "night";
  scene.lampColour = "#FFE3A6";
  scene.sky = skyLike("soft-lava-lamp", { stops: ["#0E0B38", "#221C70", "#4B33A6", "#8E54D2", "#E79AF0"] });
  const kit = new Kit(scene, 2041);
  const [gold, red, orange, white, black, wood, steel, blue, pink, skin, stone, teal, furnace] = [kit.mat("star", { surface: "light", gain: 0.9, glow: 0.62 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("roof", { glow: 0.45 }), kit.mat("white", { glow: 0.55 }), kit.mat("black"), kit.mat("wood", { glow: 0.42 }), kit.mat("metal", { glow: 0.42 }), kit.mat("blue", { surface: "water", gain: 0.95, glow: 0.45 }), kit.mat("bloom", { glow: 0.55 }), kit.mat("skin", { surface: "wall", gain: 1.03, glow: 0.8 }), kit.mat("rock", { glow: 0.42 }), kit.mat("pine", { gain: 1.05, glow: 0.42 }), kit.mat("furnace", { surface: "roof", gain: 1.15, glow: 1 })];
  const moonlight = kit.mat("moon", { surface: "snow", gain: 1.06, glow: 1, group: 0 });
  const neon = kit.mat("neon", { surface: "bloom", gain: 1.15, glow: 1 });
  const eyes = (r: number, z: number) => together(...[-1, 1].map((s) => ellipsoid(s * r * 0.27, r * 0.08, z, r * 0.11, r * 0.16, r * 0.1)));
  const face = (r: number, thick: number): Thing => new Thing().add(star(r, thick), (x, y) => ({ mat: gold, tone: 1.04 - 0.22 * (flat(x, y) / r) })).add(eyes(r, thick * 1.05), black);
  const worker = (o: { coat?: number; wave?: boolean } = {}) => person(kit, { coat: o.coat ?? blue, legs: o.coat ?? blue, skin, hat: "cap", hatMat: orange, wave: o.wave });

  // ── the rock it stands on ──
  const plan = (x: number, z: number) => flat(x / 2.2, z / 1.62);
  scene.add(shape((x, y, z) => Math.max((Math.hypot(x / 2.2, Math.min(y, 0) / 0.74, z / 1.62) - 1 + 0.07 * noise(x * 1.7, y * 1.7, z * 1.7)) * 0.85, y), [0, -0.4, 0], 2.4), (x, y, z, _nx, ny) => {
    if (ny > 0.5 && y > -0.05) {
      const d = plan(x, z);
      if (d > 0.93) return { mat: stone, tone: 1 };
      return { mat: d > 0.89 ? gold : stone, tone: d > 0.89 ? 0.7 : (Math.floor((x + 9) / 0.27) + Math.floor((z + 9) / 0.27)) % 2 ? 0.98 : 0.8 };
    }
    const pit = noise(x * 2.3 + 5, y * 2.3, z * 2.3);
    return { mat: stone, tone: pit > 0.32 ? 0.52 : 0.78 + 0.14 * noise(x * 6, y * 6, z * 6) };
  });

  // ── the back wall, with its saw-tooth roof ──
  const BACK = -1.12;
  const teeth = [-1.2, -0.6, 0, 0.6];
  const wall = together(box(0, 0.42, BACK, 1.2, 0.44, 0.06), ...teeth.map((x0) => shape((x, y, z) => Math.max(x0 - x, x - x0 - 0.6, 0.8 - y, y - 0.88 - 0.42 * (x - x0), Math.abs(z - BACK) - 0.06) * 0.85, [x0 + 0.3, 0.98, BACK], 0.42)));
  const glass = [-0.9, -0.3, 0.3, 0.9];
  scene.add(without(wall, ...glass.map((x) => together(box(x, 0.42, BACK, 0.17, 0.2, 0.2), cylinderZ(x, 0.62, BACK, 0.17, 0.2)))), (x, y, _z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: teal, tone: 1.15 };
    const near = Math.min(...glass.map((g) => Math.max(Math.abs(x - g), y < 0.62 ? 0.22 - y : flat(x - g, y - 0.62))));
    if (nz > 0.4 && near < 0.21) return { mat: white, tone: 0.95 };
    return { mat: red, tone: fract(y / 0.075) < 0.18 || fract((x + (Math.floor(y / 0.075) % 2) * 0.09 + 9) / 0.18) < 0.1 ? 0.62 : 0.9 + 0.12 * noise(x * 9, y * 9, 2) };
  });
  scene.add(together(...glass.map((x) => together(box(x, 0.5, BACK, 0.012, 0.29, 0.016), box(x, 0.5, BACK, 0.17, 0.012, 0.016)))), { mat: white, tone: 0.9 });
  scene.add(together(...[-0.42, 0.42].map((x) => pole([x, 0.95, BACK], [x, 1.36, BACK], 0.018))), steel);
  written(scene, "STARS", { at: [0, 1.32, BACK + 0.04], size: 0.056, mat: neon });
  scene.lamp([0, 1.42, BACK + 0.3], { reach: 0.9, power: 0.7, halo: 0.36 });

  // Finished stars, hung up on threads.
  for (const [x, y, z, r] of [[1.05, 1.52, -0.9, 0.095], [1.42, 1.78, -1.0, 0.07], [0.78, 1.86, -1.05, 0.062], [1.8, 1.42, -0.8, 0.08], [-0.02, 1.82, -1.1, 0.07], [-0.5, 1.72, -1.1, 0.058]]) {
    for (let k = 0; k * 0.02 < 2.7 - y - r; k += 1) scene.disc({ at: [x, y + r + k * 0.02, z], faces: [0, 0.2, 1], r: 0.0085, mat: white, tone: 0.8, light: [1, 0.8, 0, 0] });
    scene.put(new Thing().add(star(r, 0.03), { mat: gold, tone: 1.08 }, { shadow: false }), [x, y, z], { yaw: 0.2 });
  }

  // ── the oven in the middle ──
  scene.add(together(cylinder(0, 0.42, 0, 0.36, 0.42, 0.02), ellipsoid(0, 0.84, 0, 0.36, 0.2, 0.36)), (x, y, z) => {
    const a = Math.atan2(x, z);
    const hole = flat(((((a + 0.42 + 9 * Math.PI) % (Math.PI / 2)) - Math.PI / 4) * 0.36), y - 0.72);
    if (hole < 0.125) return hole < 0.092 ? { mat: furnace, tone: 1 } : { mat: steel, tone: 1.05 };
    if (y > 0.86) return { mat: steel, tone: 0.95 - (fract((a * 5) / Math.PI) < 0.14 ? 0.2 : 0) };
    return { mat: orange, tone: fract(y / 0.085) < 0.16 || fract((a * 0.36 + (Math.floor(y / 0.085) % 2) * 0.07 + 9) / 0.14) < 0.1 ? 0.68 : 0.98 };
  });
  scene.add(together(cylinder(0.1, 1.2, -0.08, 0.085, 0.24, 0.01), cylinder(0.1, 1.45, -0.08, 0.11, 0.03, 0.01)), (_x, y) => ({ mat: y > 1.41 ? steel : orange, tone: fract(y / 0.085) < 0.16 ? 0.7 : 1 }));
  scene.add(together(pole([-0.14, 0.95, 0.06], [-0.14, 1.16, 0.06], 0.02), cone(-0.14, 1.19, 0.06, 0.02, 0.05, 0.04)), { mat: gold, tone: 0.9 });
  scene.lamp([0.1, 0.78, 0.45], { reach: 0.9, power: 1.1, halo: 0.4 });
  const sparks = scene.burst({ at: [0.1, 1.5, -0.08], count: 80, mat: [gold, furnace, pink], r: 0.028, speed: 1.15, gravity: 0.55, seconds: 2.6, spread: 0.6, wide: 0.05, way: [0, 1, 0.1] });
  const whistle = scene.burst({ at: [-0.14, 1.24, 0.06], count: 50, mat: white, r: 0.036, speed: 0.8, gravity: -0.1, seconds: 2, spread: 0.35, wide: 0.02, way: [-0.35, 1, 0.2] });
  for (let i = 0; i < 34; i += 1) scene.disc({ at: [0.1 + kit.between(-0.05, 0.05), 1.5, -0.08], faces: [kit.between(-0.4, 0.4), 1, 0.3], r: kit.between(0.014, 0.024), mat: i % 3 ? gold : pink, moves: DISC.spark, start: i / 34, light: [1, 1, 0, 0] });

  // ── the belt that goes round it ──
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - BELT) - HALF - 0.02, Math.abs(y - TOP + 0.075) - 0.035) * 0.9, [0, TOP - 0.07, 0], 1.05), { mat: steel, tone: 0.85 });
  for (let i = 0; i < 9; i += 1) scene.add(cylinder(Math.cos(i * 0.698) * BELT, 0.16, Math.sin(i * 0.698) * BELT, 0.028, 0.17), { mat: steel, tone: 0.75 });
  const belt = scene.part({ pivot: [0, 0, 0], turns: -1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - BELT) - HALF, Math.abs(y - TOP + 0.02) - 0.02) * 0.9, [0, TOP, 0], 1), (x, _y, z) => ({ mat: teal, tone: fract((Math.atan2(z, x) / Math.PI) * 14) < 0.24 ? 0.68 : 0.95 }), { part: belt });
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + 0.2;
    scene.put(face(0.175, 0.055), [Math.sin(a) * BELT, TOP + 0.15, Math.cos(a) * BELT], { yaw: a, part: belt });
  }

  // The press that stamps them out.
  const PRESS: Vec3 = [-BELT, 0.86, -0.02];
  scene.add(together(box(-BELT - 0.27, 0.5, -0.02, 0.035, 0.5, 0.09, 0.01), box(-BELT + 0.27, 0.5, -0.02, 0.035, 0.5, 0.09, 0.01), box(-BELT, 1.02, -0.02, 0.32, 0.055, 0.12, 0.02)), (x, y) => ({ mat: y > 0.95 && fract((x + y + 9) / 0.12) < 0.5 ? black : gold, tone: 0.86 }));
  const press = scene.part({ pivot: PRESS, move: [0, 0.03, 0], beats: 10 });
  scene.add(together(cylinder(PRESS[0], PRESS[1] + 0.07, PRESS[2], 0.05, 0.09), box(PRESS[0], PRESS[1] - 0.03, PRESS[2], 0.15, 0.045, 0.1, 0.012)), (_x, y) => ({ mat: y > PRESS[1] + 0.02 ? steel : red, tone: 1.05 }), { part: press });
  const stamped = scene.burst({ at: [PRESS[0], 0.62, PRESS[2] + 0.12], count: 50, mat: [gold, white, furnace], r: 0.032, speed: 0.95, gravity: 0.8, seconds: 1.3, spread: 1.2, wide: 0.08, way: [0, 0.7, 0.8] });

  // ── the crane that holds the moon while somebody washes it ──
  const MAST: Vec3 = [-1.72, 0, -0.62];
  scene.add(together(pole(MAST, [MAST[0], 1.78, MAST[2]], 0.04), pole([MAST[0] - 0.24, 1.72, MAST[2]], [-0.72, 1.72, MAST[2]], 0.032), pole([MAST[0], 1.98, MAST[2]], [-0.8, 1.73, MAST[2]], 0.012), pole([MAST[0], 1.98, MAST[2]], [MAST[0] - 0.24, 1.72, MAST[2]], 0.012), pole([MAST[0], 1.76, MAST[2]], [MAST[0], 1.98, MAST[2]], 0.026)), (x, y) => ({ mat: fract((x + y + 9) / 0.16) < 0.5 ? gold : black, tone: 0.95 }));
  scene.add(together(box(MAST[0], 0.06, MAST[2], 0.17, 0.06, 0.17, 0.02), box(MAST[0] - 0.24, 1.66, MAST[2], 0.08, 0.09, 0.08, 0.01)), { mat: steel, tone: 0.85 });
  const MOON: Vec3 = [-1.18, 1.14, MAST[2] + 0.02];
  const moon = scene.part({ pivot: [MOON[0], 1.7, MOON[2]], axis: [0, 0, 1], swing: 0.035, beats: 3 });
  scene.add(pole([MOON[0], MOON[1] + 0.27, MOON[2]], [MOON[0], 1.7, MOON[2]], 0.01), { mat: steel, tone: 1 }, { part: moon });
  scene.put(leaning(new Thing()
    .add(shape((x, y, z) => Math.max(flat(x, y) - 0.33, 0.27 - flat(x - 0.15, y - 0.05), Math.abs(z) - 0.07) * 0.85, [0, 0, 0], 0.36), (x, y) => ({ mat: moonlight, tone: flat(x + 0.24, y + 0.06) < 0.035 || flat(x + 0.12, y - 0.24) < 0.03 || flat(x + 0.1, y + 0.26) < 0.026 ? 0.74 : 1 }), { shadow: false })
    .add(ellipsoid(-0.235, 0.07, 0.072, 0.018, 0.026, 0.012), black), [0, 0, 1], -0.12), MOON, { yaw: 0.15, part: moon });
  scene.lamp([MOON[0] - 0.1, MOON[1], MOON[2] + 0.35], { reach: 1.3, power: 1.1, group: 0, halo: 0.7, part: moon });
  scene.put(new Thing()
    .with(person(kit, { coat: teal, legs: teal, skin, hat: "cap", hatMat: orange, sits: true, wave: true }), [0, 0, 0])
    .add(box(0, 0.02, 0.02, 0.085, 0.014, 0.05), wood)
    .add(together(pole([-0.075, 0.02, 0.02], [0, 0.62, 0], 0.007), pole([0.075, 0.02, 0.02], [0, 0.62, 0], 0.007)), white)
    .add(ellipsoid(0.15, 0.28, 0.02, 0.05, 0.034, 0.034), pink), [MOON[0] + 0.2, MOON[1] - 0.07, MOON[2] + 0.1], { yaw: -0.9, size: 0.86, part: moon });

  // ── the cannon ──
  const [AIM, MUZZLE]: [Vec3, Vec3] = [[0.42, 0.86, -0.28], [1.86, 0.94, -0.66]];
  const FOOT: Vec3 = [MUZZLE[0] - AIM[0] * 0.78, MUZZLE[1] - AIM[1] * 0.78, MUZZLE[2] - AIM[2] * 0.78];
  const gun = scene.part({ pivot: FOOT });
  scene.add(melted(0.02, pole(FOOT, MUZZLE, 0.17, 0.135), sphere(...FOOT, 0.18)), (x, y, z) => {
    const u = ((x - FOOT[0]) * AIM[0] + (y - FOOT[1]) * AIM[1] + (z - FOOT[2]) * AIM[2]) / 0.78;
    return u > 0.68 || Math.abs(u - 0.3) < 0.04 ? { mat: gold, tone: 0.95 } : { mat: red, tone: 1.05 };
  }, { part: gun });
  scene.add(together(...[-1, 1].map((s) => cylinderX(FOOT[0] + s * 0.2, 0.17, FOOT[2] + 0.06, 0.17, 0.03))), (_x, y, z) => {
    const [d, a] = [flat(y - 0.17, z - FOOT[2] - 0.06), Math.atan2(y - 0.17, z - FOOT[2] - 0.06)];
    return d > 0.135 || d < 0.045 ? { mat: wood, tone: 1.1 } : fract((a / Math.PI) * 4) < 0.35 ? { mat: wood, tone: 1.2 } : { mat: black, tone: 0.8 };
  });
  const LOADED: Vec3 = [MUZZLE[0] + AIM[0] * 0.13, MUZZLE[1] + AIM[1] * 0.13, MUZZLE[2] + AIM[2] * 0.13];
  const shell = scene.part({ pivot: LOADED, axis: [0, 0, 1] });
  scene.put(face(0.165, 0.055), LOADED, { yaw: 0.2, part: shell });
  const trail = streak(scene, LOADED, [LOADED[0] + 1.05, LOADED[1] + 2.2, LOADED[2] - 0.8], [gold, white, pink], { seconds: 3, count: 120, r: 0.04 });
  scene.put(worker({ wave: true }), [1.2, 0, -0.2], { yaw: 0.9, size: 0.98 });

  // ── stardust, and the people who work with it ──
  const HEAP: Vec3 = [-1.62, 0, 0.42];
  scene.add(uneven(cone(HEAP[0], 0.13, HEAP[2], 0.31, 0.04, 0.15), 0.04, 5, 3), (x, y, z) => ({ mat: noise(x * 14, y * 14, z * 14) > 0.18 ? white : gold, tone: 1 }));
  for (let i = 0; i < 16; i += 1) scene.disc({ at: [HEAP[0] + kit.between(-0.2, 0.2), kit.between(0.12, 0.36), HEAP[2] + kit.between(-0.05, 0.24)], faces: [0, 0.4, 1], r: 0.015, mat: white, moves: DISC.glint, start: i / 16, light: [1, 1, 0, 0] });
  scene.lamp([HEAP[0], 0.32, HEAP[2] + 0.1], { reach: 0.6, power: 0.8, halo: 0.36 });
  const digger = scene.part({ pivot: [-1.3, 0, 0.72], axis: [0, 0, 1] });
  scene.put(new Thing().with(worker(), [0, 0, 0]).add(pole([0.1, 0.12, 0.1], [-0.12, 0.3, 0.16], 0.013), wood).add(ellipsoid(-0.16, 0.33, 0.18, 0.055, 0.018, 0.05), { mat: steel, tone: 1.1 }).add(sphere(-0.16, 0.355, 0.18, 0.038), gold), [-1.3, 0, 0.72], { yaw: -0.5, part: digger });
  const dust = scene.burst({ at: [HEAP[0] + 0.1, 0.3, HEAP[2] + 0.12], count: 60, mat: [gold, white, pink], r: 0.024, speed: 0.75, gravity: 0.6, seconds: 1.8, spread: 0.7, wide: 0.12, way: [0.2, 1, 0.3] });

  const RUB: Vec3 = [-0.62, 0.1, 1.12];
  scene.add(box(RUB[0], 0.05, RUB[2], 0.13, 0.05, 0.1, 0.01), wood);
  const rubber = scene.part({ pivot: RUB, axis: [0, 0, 1] });
  scene.put(new Thing().with(worker({ coat: pink, wave: true }), [0, 0, 0]).add(ellipsoid(0.15, 0.42, 0.03, 0.06, 0.045, 0.03), { mat: white, tone: 1.05 }), RUB, { yaw: 2.6, part: rubber });
  const shine = burstOf(scene, { speed: 0.3, gravity: 0, seconds: 1.6 }, Array.from({ length: 20 }, (_, i) => {
    const a = (i / 20) * Math.PI * 2;
    return { at: [-0.5 + Math.cos(a) * 0.17, TOP + 0.15 + Math.sin(a) * 0.17, 0.82] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.4] as Vec3, r: i % 2 ? 0.032 : 0.02, mat: i % 2 ? white : gold, start: 0 };
  }));

  const ART: Vec3 = [0.66, 0.1, 1.1];
  scene.add(box(ART[0], 0.05, ART[2], 0.13, 0.05, 0.1, 0.01), wood);
  const artist = scene.part({ pivot: ART, axis: [0, 0, 1] });
  scene.put(new Thing().with(worker({ coat: red }), [0, 0, 0]).add(capsule([-0.03, 0.26, 0.09], [-0.03, 0.3, 0.2], 0.022), { mat: steel, tone: 1.1 }).add(cylinder(0.02, 0.2, -0.1, 0.06, 0.09, 0.02), { mat: blue, tone: 1.05 }), ART, { yaw: 3.5, part: artist });
  const spray = scene.burst({ at: [0.62, 0.42, 0.93], count: 130, mat: [blue, pink, blue, white], r: 0.032, speed: 0.6, gravity: 0.15, seconds: 1.9, spread: 0.5, wide: 0.03, way: [-0.1, 0.55, -0.5] });

  // ── the crate, and the star that got away ──
  const BOX: Vec3 = [1.45, 0, 0.72];
  scene.add(without(box(BOX[0], 0.15, BOX[2], 0.21, 0.15, 0.16, 0.01), box(BOX[0], 0.24, BOX[2], 0.175, 0.15, 0.125)), (x, y, z, nx) => ({ mat: wood, tone: fract((y + 0.01) / 0.1) < 0.16 ? 0.68 : Math.abs(Math.abs(Math.abs(nx) > 0.6 ? z - BOX[2] : x - BOX[0]) - 0.13) < 0.025 ? 1.25 : 1.05 }));
  for (const [x, y, z, yaw] of [[-0.09, 0.26, 0.03, 0.4], [0.08, 0.28, 0.0, -0.3], [0, 0.24, -0.06, 0.1], [0.02, 0.25, 0.08, 0.2]]) scene.put(face(0.1, 0.04), [BOX[0] + x, y, BOX[2] + z], { yaw });
  const lid = scene.part({ pivot: [BOX[0], 0.33, BOX[2] - 0.16], axis: [1, 0, 0] });
  scene.add(box(BOX[0], 0.39, BOX[2], 0.225, 0.018, 0.17, 0.006), (x) => ({ mat: wood, tone: fract((x + 9) / 0.11) < 0.14 ? 0.7 : 1.15 }), { part: lid });
  const pop = burstOf(scene, { speed: 0.95, gravity: 0.95, seconds: 2.6 }, Array.from({ length: 9 }, (_, k) => {
    const a = k * 2.4;
    const way: Vec3 = [Math.cos(a) * 0.42, 1, Math.sin(a) * 0.3 + 0.25];
    const at: Vec3 = [BOX[0] + Math.cos(a) * 0.07, 0.42, BOX[2] + Math.sin(a) * 0.05];
    return Array.from({ length: 6 }, (_v, i) => {
      const b = Math.PI / 2 + i * 1.2566;
      const r = i === 5 ? 0 : 0.05;
      return { at: [at[0] + Math.cos(b) * r, at[1] + Math.sin(b) * r, at[2]] as Vec3, faces: way, r: i === 5 ? 0.042 : 0.026, mat: gold, start: k / 9 };
    });
  }).flat());

  const RUN: Vec3 = [-0.02, 0.17, 1.32];
  const runaway = scene.part({ pivot: RUN, axis: [0, 1, 0] });
  scene.put(face(0.165, 0.06).add(together(capsule([-0.06, -0.125, 0.0], [-0.065, -0.15, 0.035], 0.024), capsule([0.06, -0.125, 0.0], [0.065, -0.15, 0.035], 0.024)), { mat: orange, tone: 1.1 }), RUN, { yaw: 0.9, part: runaway });
  const CATCH: Vec3 = [-0.42, 0, 1.42];
  const catcher = scene.part({ pivot: CATCH });
  scene.put(new Thing()
    .with(worker({ coat: teal, wave: true }), [0, 0, 0])
    .add(pole([0.13, 0.38, 0.02], [0.22, 0.52, 0.16], 0.012), wood)
    .add(shape((x, y, z) => flat(flat(x - 0.25, z - 0.22) - 0.075, y - 0.54) - 0.013, [0.25, 0.54, 0.22], 0.1), white)
    .add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(x - 0.25, (y - 0.54) * 0.6, z - 0.22) - 0.066) - 0.011, y - 0.54) * 0.6, [0.25, 0.48, 0.22], 0.15), (x, y, z) => ({ mat: white, tone: fract((x + z) / 0.04) < 0.5 || fract(y / 0.04) < 0.5 ? 0.8 : 1 })), CATCH, { yaw: 1.1, part: catcher });

  // ── what a person can touch ──
  const beat = (part: number, times: number, apart: number, height: number, turn: number, after = 0) => Array.from({ length: times }, (_, i) => act.hop(part, apart * 0.9, height, { turn: i % 2 ? turn : -turn, after: after + i * apart }));
  const chase = 6.4;
  scene.spot("Fire a star into the sky", LOADED, 0.24, act.bow(gun, 0.6, [-AIM[0] * 0.1, -AIM[1] * 0.1, -AIM[2] * 0.1]), act.burst(trail), act.go(shell, 5.5, { move: [1.15, 2.4, -0.85], turn: Math.PI * 4 }));
  scene.spot("Catch the runaway star", RUN, 0.2, ...roundTrip(runaway, chase, [0.98, 0, 0.02]), ...beat(runaway, 6, chase * 0.0633, 0.17, 0), ...beat(runaway, 6, chase * 0.0633, 0.17, 0, chase * 0.62), act.go(catcher, chase, { move: [0.7, 0, 0.03], after: 0.15 }), ...beat(catcher, 4, chase * 0.095, 0.07, 0, 0.15));
  scene.spot("Open the crate of stars", [BOX[0], 0.38, BOX[2]], 0.23, act.go(lid, 3.6, { turn: -1.9 }), act.burst(pop, 0.35));
  scene.spot("Shovel up some stardust", [HEAP[0] + 0.12, 0.24, HEAP[2] + 0.14], 0.3, ...beat(digger, 5, 0.42, 0.06, 0.24), act.burst(dust, 0.15), act.burst(dust, 1.1));
  scene.spot("Polish a dusty star", [RUB[0], 0.38, RUB[2]], 0.2, ...beat(rubber, 8, 0.24, 0.02, 0.2), act.burst(shine, 0.4), act.burst(shine, 1.3));
  scene.spot("Spray a star blue and pink", [ART[0], 0.36, ART[2]], 0.2, act.swing(artist, 2.4, { turn: 0.14 }), act.burst(spray), act.burst(spray, 0.9));
  scene.spot("Stamp out a new star", [PRESS[0], PRESS[1], PRESS[2]], 0.24, ...[0, 0.5, 1].flatMap((after) => [act.bow(press, 0.45, [0, -0.12, 0], after), act.burst(stamped, after + 0.2)]));
  scene.spot("Blow the lunch whistle", [-0.14, 1.14, 0.06], 0.15, act.burst(whistle), act.burst(whistle, 0.8), ...[digger, rubber, artist, catcher].flatMap((part, i) => [act.hop(part, 0.6, 0.16, { after: 0.25 + i * 0.1 }), act.hop(part, 0.6, 0.12, { after: 0.95 + i * 0.1 })]));
  scene.spot("Stoke the star oven", [0.06, 0.95, 0.2], 0.3, act.burst(sparks), act.burst(sparks, 1.1));
  scene.spot("Switch the moon's glow", [MOON[0] - 0.16, MOON[1] - 0.04, MOON[2]], 0.27, act.lamps(0));
  scene.spot("Lower the moon on its rope", [MAST[0] + 0.1, 1.6, MAST[2]], 0.34, act.go(moon, 5, { move: [0, -0.32, 0.1] }), act.swing(moon, 5, { turn: 0.12 }));
  scene.spot("Hurry the stars along", [0.3, TOP + 0.1, BELT], 0.42, act.spin(belt, 5, -2));
  return scene;
}

function cylinderZ(x: number, y: number, z: number, r: number, half: number): Shape {
  return shape((px, py, pz) => Math.max(flat(px - x, py - y) - r, Math.abs(pz - z) - half), [x, y, z], flat(r, half));
}

function cylinderX(x: number, y: number, z: number, r: number, half: number): Shape {
  return shape((px, py, pz) => Math.max(flat(py - y, pz - z) - r, Math.abs(px - x) - half), [x, y, z], clamp(flat(r, half), 0.05, 9));
}
