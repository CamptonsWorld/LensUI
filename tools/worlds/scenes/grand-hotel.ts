import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person, spelt } from "../extras";
import { Kit, type Colour } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

/** The house: half its width, its back and its cut-open front, and how far it is from floor to floor. */
const [WIDE, BACK, FRONT, STOREY] = [2.15, -0.64, 0.36, 0.74];
/** The shaft of the lift, between the rooms on the left and those on the right. */
const [SHAFT_L, SHAFT_R] = [-0.32, 0.22];
const FLOORS = 3;
const TOP = FLOORS * STOREY + 0.04;
const floor = (n: number) => n * STOREY + 0.04;

export function grandHotel(): Scene {
  const scene = new Scene("grand-hotel", "Grand hotel", { rock: "#8B80AE", grass: "#7FCFA4", wall: "#FFF1DF", roof: "#C24A74", wood: "#98603F", water: "#56AEE6", light: "#FFC85C", pine: "#1F7A78", cloth: "#E2404E", bloom: "#F9A9C0", metal: "#A9A7C6", snow: "#FCF7F3" });
  scene.about = "Nobody sleeps in the big pink hotel, something lives in the wardrobe, and the lift comes to the floor you point at.";
  scene.words = "hotel lift elevator rooms guests porter lobby bell pancake chef kitchen pillow fight bath ballroom dancers ghost burglar thief pool city night suitcase";
  scene.view = { yaw: 0.24, pitch: 0.17, distance: 18.5, target: [0, 1.15, 0] };
  scene.light = "dusk";
  scene.key = [0.3, 0.55, 0.75];
  scene.lampColour = "#FFDDA6";
  scene.sky = skyLike("light-festival", { stops: ["#2B1742", "#46215C", "#7C3C7C", "#C66884", "#F2A58A"], loop: 40 });
  const kit = new Kit(scene, 412);
  const [pink, cream, gold, wood, red, teal, dark, black, white, street, berry, iron, blue] = [
    kit.mat("bloom", { glow: 0.42 }), kit.mat("wall", { glow: 0.46 }), kit.mat("brass", { glow: 0.5 }), kit.mat("wood", { glow: 0.42 }), kit.mat("cloth", { glow: 0.5 }), kit.mat("pine", { glow: 0.42 }), kit.mat("dark", { glow: 0.34 }), kit.mat("black", { glow: 0.2 }),
    kit.mat("white", { glow: 0.6 }), kit.mat("rock", { glow: 0.3 }), kit.mat("roof", { glow: 0.46 }), kit.mat("iron", { glow: 0.3 }), kit.mat("water", { glow: 0.5 }),
  ];
  const [mint, honey, skin, lit, neon, water] = [
    kit.mat("mint", { surface: "grass", gain: 0.95, glow: 0.6 }), kit.mat("honey", { surface: "light", gain: 0.86, glow: 0.5 }), kit.mat("skin", { surface: "wood", gain: 1.42, glow: 0.72 }),
    kit.mat("lit"), kit.mat("neon", { surface: "bloom", gain: 1.1, glow: 1, group: 1 }), kit.mat("pool", { surface: "water", gain: 1.15, glow: 0.62 }),
  ];
  const [ivory, tile, night, rose, plum, amber] = [
    kit.mat("ivory", { surface: "wall", gain: 0.94, glow: 0.72 }), kit.mat("tile", { surface: "pine", gain: 1.3, glow: 0.66 }), kit.mat("night", { surface: "water", gain: 0.66, glow: 0.62 }), kit.mat("rose", { surface: "bloom", gain: 0.96, glow: 0.7 }), kit.mat("plum", { surface: "rock", gain: 0.72, glow: 0.6 }), kit.mat("amber", { surface: "light", gain: 0.74, glow: 0.58 }),
  ];
  /** Somebody in the house, with hair unless there is a hat. */
  const folk = (o: Parameters<typeof person>[1] = {}, hair?: number) => {
    const t = person(kit, { skin, hat: hair === undefined ? "cap" : "none", ...o });
    return hair === undefined ? t : t.add(melted(0.02, ellipsoid(0, o.sits ? 0.272 : 0.402, -0.012, 0.064, 0.042, 0.062), sphere(0, o.sits ? 0.24 : 0.37, -0.03, 0.05)), hair);
  };
  const who = (at: Vec3, yaw: number, t: Thing, part?: number, size = 0.9) => scene.put(t, at, { yaw, size, ...(part !== undefined && { part }) });
  /** Something small and flat on a back wall. */
  const picture = (x: number, y: number, w: number, h: number, inside: (u: number, v: number) => Paint) => scene.add(box(x, y, BACK + 0.05, w, h, 0.016, 0.004), (px, py) => (Math.abs(px - x) > w - 0.022 || Math.abs(py - y) > h - 0.022 ? gold : inside((px - x) / w, (py - y) / h)), { shadow: false });

  // ── the house, cut open ──
  const holes = Array.from({ length: FLOORS }, (_, n) => [[-WIDE + 0.05, SHAFT_L - 0.05], [SHAFT_R + 0.05, WIDE - 0.05]].map(([a, b]) => box((a + b) / 2, floor(n) + (STOREY - 0.06) / 2, FRONT, (b - a) / 2, (STOREY - 0.06) / 2, FRONT - BACK - 0.05))).flat();
  const shaft = box((SHAFT_L + SHAFT_R) / 2, TOP / 2 + 0.04, FRONT, (SHAFT_R - SHAFT_L) / 2, TOP / 2 - 0.04, FRONT - BACK - 0.05);
  const star = (u: number, v: number, every: number) => Math.hypot(fract(u / every + (Math.floor(v / every) % 2) * 0.5 + 9) - 0.5, fract(v / every + 9) - 0.5) < 0.17;
  const paper: ((u: number, v: number) => Paint)[] = [
    (u, v) => (v < 0.2 ? { mat: wood, tone: fract(u / 0.2 + 9) < 0.09 ? 0.7 : 1.05 } : v < 0.228 ? gold : { mat: ivory, tone: fract(u / 0.13 + 9) < 0.5 ? 1.05 : 0.9 }),
    (u, v) => ({ mat: tile, tone: fract(u / 0.1 + 9) < 0.12 || fract(v / 0.1 + 9) < 0.12 ? 1.25 : 0.95 }),
    (u, v) => (star(u, v, 0.18) ? honey : { mat: night, tone: 1 }),
    (u, v) => ({ mat: rose, tone: fract(u / 0.1 + 9) < 0.12 || fract(v / 0.1 + 9) < 0.12 ? 1.14 : v < 0.32 ? 0.86 : 1 }),
    (u, v) => ({ mat: plum, tone: (star(u, v, 0.22) ? 1.35 : 1) * (v < 0.17 ? 0.78 : 1) }),
    (u, v) => (v < 0.18 ? { mat: cream, tone: fract(u / 0.24 + 9) < 0.08 ? 0.8 : 1 } : { mat: amber, tone: fract(u / 0.16 + 9) < 0.5 ? 1.06 : 0.9 }),
  ];
  scene.add(without(box(0, TOP / 2, (BACK + FRONT) / 2, WIDE, TOP / 2, (FRONT - BACK) / 2), ...holes, shaft), (x, y, z, nx, ny, nz) => {
    if (z > FRONT - 0.02 && nz > 0.5) return Math.abs(x) > WIDE - 0.05 || (x > SHAFT_L - 0.05 && x < SHAFT_R + 0.05) ? { mat: pink, tone: 1.02 } : { mat: cream, tone: 1 };
    const out = Math.abs(x) > WIDE - 0.02 || z < BACK + 0.02;
    if (out) {
      const [u, v] = [Math.abs(nx) > 0.6 ? z : x, fract((y - 0.04) / STOREY)];
      const pane = Math.abs(fract(u / 0.42 + 0.43) - 0.5);
      if (v > 0.32 && v < 0.78 && pane < 0.27 && y < TOP - 0.06) return pane > 0.21 || v < 0.37 || v > 0.73 || pane < 0.025 ? white : { mat: lit, tone: 0.95 };
      return { mat: v < 0.06 ? cream : pink, tone: v < 0.06 ? 1 : 0.95 + 0.06 * noise(x * 4, y * 4, z * 4) };
    }
    const n = clamp(Math.floor((y - 0.02) / STOREY), 0, FLOORS - 1);
    if (x > SHAFT_L - 0.026 && x < SHAFT_R + 0.026) return { mat: dark, tone: Math.abs(x + 0.05) > 0.2 ? 0.75 : 1 + (fract(y / 0.11) < 0.14 ? 0.35 : 0) };
    const room = n * 2 + (x > 0 ? 1 : 0);
    if (ny > 0.5) {
      if (room === 0) return Math.abs(x + 1.25) < 0.24 ? { mat: red, tone: Math.abs(x + 1.25) > 0.2 ? 1.25 : 1 } : { mat: cream, tone: Math.floor((x + 9) / 0.17) % 2 ? 0.98 : 0.84 };
      if (room === 1 || room === 3) return { mat: Math.floor((x + 9) / 0.17) % 2 ? white : teal, tone: 0.95 };
      return { mat: wood, tone: (room === 4 ? 0.72 : 1.05) + (fract((z + 9) / 0.12) < 0.14 ? -0.25 : 0) };
    }
    if (ny < -0.5) return { mat: cream, tone: 0.92 };
    return paper[room](Math.abs(nx) > 0.6 ? z : x, y - floor(n));
  });
  // The edge of the roof, and the name of the house in lights.
  scene.add(without(box(0, TOP + 0.05, (BACK + FRONT) / 2, WIDE + 0.07, 0.06, (FRONT - BACK) / 2 + 0.07, 0.015), box(0, TOP + 0.1, (BACK + FRONT) / 2, WIDE - 0.03, 0.08, (FRONT - BACK) / 2 - 0.03)), (_x, y, _z, _nx, ny) => ({ mat: ny > 0.5 && y < TOP + 0.05 ? street : y > TOP + 0.075 ? gold : cream, tone: 1 }));
  const word = spelt("HOTEL");
  const S = 0.082;
  const SIGN: Vec3 = [1.12, TOP + 0.2, -0.2];
  for (const x of [-0.72, -0.25, 0.25, 0.72]) scene.add(pole([SIGN[0] + x, TOP, SIGN[2] - 0.04], [SIGN[0] + x, SIGN[1] + 0.44, SIGN[2] - 0.04], 0.015), iron);
  for (const y of [0.04, 0.4]) scene.add(pole([SIGN[0] - 0.8, SIGN[1] + y, SIGN[2] - 0.03], [SIGN[0] + 0.8, SIGN[1] + y, SIGN[2] - 0.03], 0.014), iron);
  for (const [i, j] of word.cells) for (let k = 0; k < 16; k++) scene.disc({ at: [SIGN[0] + (i - word.across / 2 + ((k % 4) + 0.5) / 4) * S, SIGN[1] + (j + (Math.floor(k / 4) + 0.5) / 4) * S, SIGN[2]], faces: [0, 0, 1], r: 0.0175, mat: neon, light: [1, 1, 0, 0] });
  for (const x of [-0.42, 0.42]) scene.lamp([SIGN[0] + x, SIGN[1] + 0.2, SIGN[2] + 0.2], { reach: 0.95, power: 0.7, group: 1, halo: 0.75 });

  // ── the street ──
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - 2.86, Math.abs(z - 0.18) - 0.98, Math.abs(y + 0.09) - 0.1), [0, -0.09, 0.18], 3.3), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: street, tone: (fract((x + 9) / 0.3 + (y > -0.09 ? 0.5 : 0)) < 0.06 || Math.abs(y + 0.09) < 0.012 ? 0.5 : 0.72) + 0.08 * noise(x * 5, y * 5, z * 5) };
    if (Math.abs(x + 1.25) < 0.24 && z > 0.3) return { mat: red, tone: Math.abs(x + 1.25) > 0.2 ? 1.25 : 1 };
    return { mat: street, tone: (fract((x + 9) / 0.26) < 0.07 || fract((z + 9) / 0.26) < 0.07 ? 0.78 : 1.02) + 0.05 * noise(x * 6, 1, z * 6) };
  });
  const CAB: Vec3 = [-2.45, 0.02, 0.72];
  const cab = new Thing()
    .add(melted(0.03, box(0, 0.13, 0, 0.15, 0.06, 0.32, 0.04), box(0, 0.23, -0.03, 0.125, 0.07, 0.16, 0.04)), (_x, y, z, nx, _ny, nz) => (y > 0.19 && y < 0.272 && (Math.abs(nx) > 0.6 || Math.abs(nz) > 0.6) && Math.abs(z + 0.03) > 0.012 ? { mat: dark, tone: 1.1 } : Math.abs(y - 0.145) < 0.017 && Math.abs(nx) > 0.5 && fract(z / 0.05 + 9) < 0.5 ? black : honey))
    .add(box(0, 0.32, -0.03, 0.05, 0.02, 0.025, 0.008), lit)
    .add(together(sphere(-0.09, 0.14, 0.315, 0.025), sphere(0.09, 0.14, 0.315, 0.025)), lit);
  for (const [x, z] of [[-0.145, -0.19], [0.145, -0.19], [-0.145, 0.19], [0.145, 0.19]]) cab.add(tipped(cylinder(x, 0.065, z, 0.065, 0.02), [x, 0.065, z], [0, 0, 1], Math.PI / 2), black);
  scene.put(cab, CAB, { yaw: 0.75, size: 1.1 });
  for (const x of [-2.58, 2.66]) scene.put(kit.lampPost(0.95, { lit: "lit2", reach: 1.1, power: 1 }), [x, 0, x < 0 ? -0.1 : 0.78]);
  for (const x of [-1.95, -0.3]) scene.put(new Thing().add(cone(0, 0.05, 0, 0.055, 0.075, 0.06), gold).with(kit.bush(0.1, "pine"), [0, 0.16, 0]), [x, 0, 0.6]);
  who([-2.36, 0, 0.18], 0.6, folk({ coat: berry, legs: dark, hatMat: berry, wave: true }));
  // The way round the back: bins, and somebody who waits by them.
  for (const [x, z, h] of [[2.5, -0.46, 0.24], [2.72, -0.4, 0.2]]) scene.add(cone(x, h / 2, z, 0.085, 0.11, h / 2), (_x, y) => ({ mat: iron, tone: fract(y / 0.07) < 0.2 ? 0.8 : 1.25 }));
  scene.put(kit.cat("ginger"), [2.56, 0, 0.36], { yaw: 0.2, size: 0.66 });

  // ── the lift ──
  const MID = (SHAFT_L + SHAFT_R) / 2;
  const rides = scene.follower({ home: [MID, 0.05, 0], from: [MID, 0.05, 0], to: [MID, 0.05 + STOREY * (FLOORS - 1), 0], speed: 1.15, stops: FLOORS, strolls: 28 });
  const lift = scene.part({ pivot: [MID, 0, 0], with: { who: rides } });
  const cage = new Thing().add(box(0, 0.02, -0.12, 0.23, 0.02, 0.2, 0.006), gold).add(box(0, 0.6, -0.12, 0.23, 0.02, 0.2, 0.006), gold).add(box(0, 0.31, -0.31, 0.22, 0.29, 0.012), { mat: berry, tone: 1.05 });
  for (const x of [-0.215, 0.215]) for (const z of [-0.3, 0.07]) cage.add(pole([x, 0.02, z], [x, 0.6, z], 0.014), gold);
  cage.add(box(0, 0.64, -0.12, 0.05, 0.03, 0.05), iron);
  cage.with(folk({ coat: berry, hatMat: berry }), [-0.1, 0.04, -0.12], 0.3, 0.9).with(folk({ coat: teal, hat: "straw", hatMat: "wall", skin: ivory }), [0.1, 0.04, -0.14], -0.2, 0.9);
  scene.put(cage, [MID, 0.05, 0], { part: lift });
  for (const x of [-0.03, 0.03]) scene.add(pole([MID + x, 0.68, -0.2], [MID + x, TOP - 0.02, -0.2], 0.009), iron, { shadow: false });
  scene.add(box(MID, TOP + 0.14, -0.2, 0.27, 0.13, 0.24, 0.015), (_x, y, _z, _nx, ny) => ({ mat: ny > 0.5 ? berry : pink, tone: y > TOP + 0.23 ? 1.1 : 0.9 }));

  // ── the lobby ──
  scene.add(box(-0.68, floor(0) + 0.12, -0.2, 0.26, 0.12, 0.08, 0.008), (_x, y) => ({ mat: y > floor(0) + 0.21 ? gold : wood, tone: 1.08 }));
  picture(-0.68, floor(0) + 0.42, 0.22, 0.11, (u, v) => (fract(u * 3.1 + 0.5) < 0.34 && fract(v * 1.9 + 0.5) < 0.42 ? gold : { mat: dark, tone: 0.95 }));
  who([-0.76, floor(0), -0.4], 0.2, folk({ coat: teal }, dark));
  const BELL: Vec3 = [-0.56, floor(0) + 0.25, -0.17];
  const bell = scene.part({ pivot: BELL, axis: [0, 0, 1] });
  scene.add(ellipsoid(BELL[0], BELL[1] + 0.012, BELL[2], 0.05, 0.04, 0.05), gold, { part: bell });
  const ding = burstOf(scene, { speed: 0.55, gravity: 0, seconds: 1 }, Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return { at: [BELL[0] + 0.07 * Math.cos(a), BELL[1] + 0.05 + 0.07 * Math.sin(a), BELL[2] + 0.05] as Vec3, faces: [Math.cos(a), Math.sin(a), 0] as Vec3, r: 0.024, mat: honey, light: [1, 1, 0, 0] as [number, number, number, number] }; }));
  const porter = scene.part({ pivot: [-1.62, floor(0), 0.02], axis: [0, 0, 1] });
  who([-1.36, floor(0), 0.0], -1.2, folk({ coat: berry, legs: dark, hatMat: "brass", skin: ivory }), porter);
  const load: [number, number, number, number, Colour][] = [[-1.72, 0.085, 0.13, 0.05, wood], [-1.74, 0.18, 0.1, 0.045, teal], [-1.71, 0.265, 0.085, 0.04, red], [-1.73, 0.34, 0.06, 0.035, gold]];
  for (const [x, y, w, h, mat] of load) scene.add(box(x, floor(0) + y, 0.02, w, h, 0.06, 0.012), (px, py) => ({ mat: mat as number, tone: Math.abs(Math.abs(px - x) - w * 0.55) < 0.013 || py > floor(0) + y + h - 0.014 ? 0.7 : 1.05 }), { part: porter });
  scene.add(together(box(-1.72, floor(0) + 0.03, 0.02, 0.17, 0.012, 0.08), pole([-1.56, floor(0) + 0.03, 0.02], [-1.5, floor(0) + 0.26, 0.02], 0.013)), gold, { part: porter });
  scene.put(kit.palm(0.42, { fronds: 6 }), [-2.0, floor(0), -0.44], { size: 0.62 });
  const chandelier = (x: number, n: number) => {
    const y = floor(n) + STOREY - 0.09;
    scene.add(pole([x, y, -0.14], [x, y - 0.06, -0.14], 0.01), gold, { shadow: false });
    scene.add(ring(x, y - 0.075, -0.14, 0.1, 0.014), gold, { shadow: false });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; scene.disc({ at: [x + Math.cos(a) * 0.1, y - 0.045, -0.14 + Math.sin(a) * 0.1], faces: [0, 0, 1], r: 0.021, mat: lit, light: [1, 1, 0, 0] }); }
  };
  chandelier(-1.25, 0);

  // ── the kitchen, and a table for two ──
  const K = floor(0);
  const ember = kit.mat("ember");
  scene.add(box(0.62, K + 0.12, -0.42, 0.27, 0.12, 0.12, 0.01), (x, y, _z, _nx, ny, nz) => (ny > 0.5 ? black : nz > 0.5 && Math.abs(fract((x - 0.35) / 0.27) - 0.5) < 0.34 && y < K + 0.17 && y > K + 0.05 ? ember : iron));
  scene.add(cylinder(0.76, K + 0.3, -0.42, 0.075, 0.055, 0.01), { mat: gold, tone: 0.95 });
  scene.put(kit.steam(9, 0.03), [0.76, K + 0.37, -0.42]);
  scene.add(box(0.62, K + 0.5, -0.5, 0.3, 0.012, 0.06), wood);
  for (const [x, m] of [[0.42, red], [0.56, gold], [0.7, teal], [0.83, red]] as const) scene.add(cylinder(x, K + 0.545, -0.5, 0.035, 0.033, 0.008), m);
  const CHEF: Vec3 = [0.5, K, -0.14];
  who(CHEF, 0.35, folk({ coat: white, legs: dark, hat: "none", wave: true }));
  scene.add(melted(0.02, cylinder(CHEF[0] + 0.0, CHEF[1] + 0.35, CHEF[2], 0.045, 0.03, 0.01), ellipsoid(CHEF[0], CHEF[1] + 0.395, CHEF[2], 0.065, 0.035, 0.065)), white);
  const PAN: Vec3 = [CHEF[0] + 0.19, CHEF[1] + 0.31, CHEF[2] - 0.02];
  scene.add(together(cylinder(PAN[0], PAN[1], PAN[2], 0.075, 0.012, 0.004), pole([PAN[0] - 0.06, PAN[1], PAN[2]], [PAN[0] - 0.12, PAN[1], PAN[2] + 0.02], 0.012)), black);
  const cake = scene.part({ pivot: [PAN[0], PAN[1] + 0.025, PAN[2]], axis: [0, 0, 1] });
  scene.add(cylinder(PAN[0], PAN[1] + 0.027, PAN[2], 0.062, 0.014, 0.008), honey, { part: cake });
  const TABLE: Vec3 = [1.58, K, -0.06];
  scene.add(shape((x, y, z) => Math.max(flat(x - TABLE[0], z - TABLE[2]) - 0.17 - 0.012 * Math.sin(Math.atan2(z - TABLE[2], x - TABLE[0]) * 9) * (y < K + 0.19 ? 1 : 0), Math.abs(y - K - 0.11) - 0.11) * 0.8, [TABLE[0], K + 0.11, TABLE[2]], 0.24), { mat: white, tone: 0.95 });
  scene.add(cylinder(TABLE[0], K + 0.26, TABLE[2], 0.015, 0.045), cream);
  scene.disc({ at: [TABLE[0], K + 0.325, TABLE[2]], faces: [0, 0, 1], r: 0.024, mat: lit, light: [1, 1, 0, 0] });
  for (const x of [-0.09, 0.09]) scene.add(cylinder(TABLE[0] + x, K + 0.228, TABLE[2] + 0.02, 0.04, 0.008), red);
  who([TABLE[0] - 0.3, K + 0.14, TABLE[2] - 0.04], 1.35, folk({ coat: berry, sits: true, skin: ivory }, honey));
  who([TABLE[0] + 0.3, K + 0.14, TABLE[2] - 0.04], -1.35, folk({ coat: blue, sits: true }, black));
  for (const x of [-0.31, 0.31]) scene.add(together(box(TABLE[0] + x, K + 0.075, TABLE[2] - 0.05, 0.07, 0.075, 0.07, 0.01), box(TABLE[0] + x * 1.24, K + 0.19, TABLE[2] - 0.05, 0.013, 0.17, 0.07, 0.01)), wood);
  picture(1.58, K + 0.42, 0.17, 0.1, (u, v) => (v < -0.1 + 0.3 * Math.sin(u * 4) ? { mat: teal } : { mat: honey }));

  // ── the children's room ──
  const B = floor(1);
  const BED: Vec3 = [-1.18, B, -0.16];
  scene.add(box(BED[0], B + 0.06, BED[2], 0.46, 0.05, 0.26, 0.01), wood);
  scene.add(box(BED[0], B + 0.135, BED[2], 0.45, 0.045, 0.25, 0.03), (x, _y, z) => (x < BED[0] - 0.24 ? white : { mat: red, tone: Math.abs(fract((x + z) / 0.16 + 9) - 0.5) < 0.12 ? 1.2 : 1 }));
  scene.add(box(BED[0] - 0.47, B + 0.17, BED[2], 0.022, 0.17, 0.26, 0.015), wood);
  const [one, two] = [0, 1].map((i) => scene.part({ pivot: [BED[0] - 0.14 + i * 0.34, B + 0.18, BED[2]], axis: [0, 0, 1] }));
  who([BED[0] - 0.14, B + 0.18, BED[2]], 0.9, folk({ coat: honey, legs: honey, wave: true }, wood), one, 0.76);
  who([BED[0] + 0.2, B + 0.18, BED[2] + 0.02], -0.7, folk({ coat: mint, legs: mint, wave: true, skin: ivory }, black), two, 0.76);
  for (const [i, part] of [one, two].entries()) scene.add(box(BED[0] - 0.05 + i * 0.17, B + 0.53, BED[2] + 0.03, 0.07, 0.048, 0.032, 0.02), white, { part });
  const feathers = burstOf(scene, { speed: 0.5, gravity: 0.32, seconds: 3.4 }, Array.from({ length: 60 }, (_, i) => ({ at: [BED[0] + 0.03 + kit.between(-0.12, 0.12), B + 0.42 + kit.between(0, 0.06), BED[2] + 0.08] as Vec3, faces: [Math.sin(i * 2.4), kit.between(0.1, 1), Math.abs(Math.cos(i * 2.4)) + 0.2] as Vec3, r: kit.between(0.014, 0.024), mat: white, start: kit.rnd() * 0.7, light: [1, 1, 0, 0] as [number, number, number, number] })));
  picture(-1.85, B + 0.36, 0.14, 0.16, (u, v) => (Math.hypot(u - 0.2, v - 0.25) < 0.42 && Math.hypot(u - 0.45, v - 0.4) > 0.4 ? { mat: lit, tone: 1.05 } : Math.abs(u) < 0.07 || Math.abs(v) < 0.06 ? white : { mat: plum, tone: 0.7 }));
  scene.add(box(-0.52, B + 0.08, -0.4, 0.1, 0.08, 0.09, 0.01), wood);
  scene.add(cone(-0.52, B + 0.27, -0.4, 0.085, 0.05, 0.05), { mat: lit, tone: 1 }, { shadow: false });
  scene.add(pole([-0.52, B + 0.16, -0.4], [-0.52, B + 0.24, -0.4], 0.014), gold);
  scene.add(sphere(-0.56, B + 0.06, 0.14, 0.06), (x, _y, z) => (Math.abs(x + 0.56) < 0.02 || Math.abs(z - 0.14) < 0.02 ? white : red));

  // ── the bathroom ──
  const TUB: Vec3 = [0.86, B, -0.1];
  const oval = (r: number, h: number, up: number) => shape((x, y, z) => Math.max((Math.hypot((x - TUB[0]) / 1.75, z - TUB[2]) - r) * 1.1, Math.abs(y - B - up) - h), [TUB[0], B + up, TUB[2]], r * 1.75 + h);
  scene.add(without(oval(0.2, 0.11, 0.18), oval(0.165, 0.1, 0.24)), (_x, y) => (y > B + 0.265 ? gold : { mat: white, tone: 0.98 }));
  for (const x of [-0.2, 0.2]) for (const z of [-0.1, 0.1]) scene.add(sphere(TUB[0] + x, B + 0.04, TUB[2] + z, 0.032), gold);
  for (let i = 0; i < 74; i++) { const [a, r] = [kit.rnd() * 6.28, Math.sqrt(kit.rnd()) * 0.17]; scene.disc({ at: [TUB[0] + Math.cos(a) * r * 1.7, B + 0.27 + kit.between(0, 0.05), TUB[2] + Math.sin(a) * r], faces: [0.1, 0.8, 0.5], r: kit.between(0.026, 0.05), mat: white, light: [1, 0.9, 0, 0] }); }
  scene.add(sphere(TUB[0] - 0.17, B + 0.37, TUB[2], 0.06), skin);
  scene.add(ellipsoid(TUB[0] - 0.175, B + 0.415, TUB[2] - 0.005, 0.055, 0.03, 0.055), { mat: honey, tone: 0.95 });
  for (const dx of [-0.018, 0.026]) scene.disc({ at: [TUB[0] - 0.17 + dx, B + 0.378, TUB[2] + 0.06], faces: [0, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] });
  const DUCK: Vec3 = [TUB[0] + 0.14, B + 0.32, TUB[2] + 0.04];
  const duck = scene.part({ pivot: DUCK, axis: [0, 0, 1], move: [0, 0.012, 0], swing: 0.12, beats: 9 });
  scene.add(melted(0.02, ellipsoid(DUCK[0], DUCK[1] + 0.02, DUCK[2], 0.06, 0.038, 0.042), sphere(DUCK[0] - 0.035, DUCK[1] + 0.07, DUCK[2], 0.032)), honey, { part: duck });
  scene.add(ellipsoid(DUCK[0] - 0.073, DUCK[1] + 0.066, DUCK[2], 0.02, 0.01, 0.014), red, { part: duck });
  scene.add(together(pole([TUB[0] + 0.34, B + 0.1, TUB[2]], [TUB[0] + 0.34, B + 0.42, TUB[2]], 0.014), pole([TUB[0] + 0.34, B + 0.42, TUB[2]], [TUB[0] + 0.24, B + 0.4, TUB[2]], 0.014)), gold);
  const foam = burstOf(scene, { speed: 0.34, gravity: 0.5, seconds: 3 }, Array.from({ length: 90 }, (_, i) => { const a = (i / 90) * Math.PI * 2; return { at: [TUB[0] + Math.cos(a) * 0.33, B + 0.31 + kit.between(0, 0.09), TUB[2] + Math.sin(a) * 0.19] as Vec3, faces: [Math.cos(a), 0.9, Math.abs(Math.sin(a)) + 0.2] as Vec3, r: kit.between(0.03, 0.055), mat: white, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] }; }));
  scene.add(together(box(1.72, B + 0.22, -0.42, 0.13, 0.045, 0.09, 0.025), cylinder(1.72, B + 0.1, -0.44, 0.035, 0.1)), white);
  picture(1.72, B + 0.43, 0.1, 0.12, (u, v) => ({ mat: blue, tone: 1.2 + 0.2 * Math.sin((u + v) * 4) }));
  for (const [y, m] of [[0.26, red], [0.2, honey]] as const) scene.add(box(1.32, B + y + 0.1, -0.52, 0.09, 0.05, 0.02, 0.01), m);

  const M = floor(2);
  // ── the ballroom ──
  const COUPLES: [Vec3, Colour, Colour, number][] = [[[0.72, M, 0.02], berry, black, 0], [[1.3, M, -0.16], blue, teal, 1.2]];
  const turns = COUPLES.map(([at, dress, suit, yaw]) => {
    const part = scene.part({ pivot: at, axis: [0, 1, 0] });
    const pair = new Thing().with(folk({ coat: dress, legs: dress, skin: ivory }, honey), [-0.068, 0, 0], Math.PI / 2, 0.98).with(folk({ coat: suit, legs: suit }, dark), [0.068, 0, 0], -Math.PI / 2, 1.02).add(cone(-0.072, 0.095, 0, 0.13, 0.05, 0.095), { mat: dress as number, tone: 1.12 });
    scene.put(pair, at, { yaw, part });
    return part;
  });
  scene.add(together(box(1.78, M + 0.15, -0.3, 0.16, 0.15, 0.1, 0.01), box(1.78, M + 0.16, -0.17, 0.15, 0.02, 0.05, 0.004)), (_x, y, z) => (z > -0.19 && y > M + 0.17 ? white : { mat: dark, tone: 1.1 }));
  who([1.74, M + 0.13, -0.02], Math.PI, folk({ coat: red, sits: true, skin: ivory }, wood));
  scene.add(box(1.74, M + 0.055, 0.0, 0.07, 0.055, 0.06, 0.01), wood);
  scene.put(kit.string([0.3, M + 0.63, -0.36], [2.02, M + 0.63, -0.36], 13, { sag: 0.07, flags: ["cloth", "water", "white"] }));
  chandelier(1.0, 2);
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.8 }, [0, 1].flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [1.6 + k * 0.24 + i * 0.034, M + 0.52 - j * 0.034, -0.08] as Vec3, faces: [0, 1, 0.1] as Vec3, r: 0.0245, mat: k ? berry : teal, start: k, light: [0.9, 0.9, 0, 0] as [number, number, number, number] }] : [])))));

  // ── the room nobody asks for ──
  const G = floor(2);
  const CASE: Vec3 = [-0.72, G, -0.42];
  scene.add(without(box(CASE[0], G + 0.255, CASE[2], 0.21, 0.255, 0.14, 0.01), box(CASE[0], G + 0.25, CASE[2] + 0.08, 0.17, 0.21, 0.14)), (_x, y, z) => ({ mat: z > CASE[2] + 0.12 ? wood : dark, tone: y > G + 0.48 ? 1.2 : 0.8 }));
  const door = scene.part({ pivot: [CASE[0] - 0.175, G, CASE[2] + 0.13], axis: [0, 1, 0] });
  scene.add(box(CASE[0], G + 0.25, CASE[2] + 0.135, 0.172, 0.21, 0.014, 0.004), (x, y) => ({ mat: wood, tone: Math.abs(Math.abs(x - CASE[0]) - 0.1) < 0.014 || Math.abs(Math.abs(y - G - 0.25) - 0.15) < 0.014 ? 0.62 : 0.95 }), { part: door });
  scene.add(sphere(CASE[0] + 0.13, G + 0.25, CASE[2] + 0.157, 0.017), gold, { part: door });
  const ghost = scene.part({ pivot: [CASE[0], G + 0.25, CASE[2]], axis: [0, 0, 1], shown: [0, 0, 0.42] });
  const spook = kit.mat("spook", { surface: "snow", gain: 1, glow: 0.9 });
  scene.add(shape((x, y, z) => { const [u, v, w] = [x - CASE[0], y - G, z - CASE[2] - 0.02]; return Math.max(Math.hypot(u, Math.max(0, v - 0.27), w * 1.3) - 0.105 - 0.012 * clamp((0.2 - v) * 8, 0, 1) * Math.sin(Math.atan2(w, u) * 6), 0.075 - v) * 0.8; }, [CASE[0], G + 0.2, CASE[2] + 0.02], 0.22), spook, { part: ghost, shadow: false });
  for (const x of [-0.035, 0.035]) for (let k = 0; k < 4; k++) scene.disc({ at: [CASE[0] + x, G + 0.265 + k * 0.012, CASE[2] + 0.106], faces: [0, 0, 1], r: 0.015, mat: black, moves: DISC.part + ghost, light: [1, 1, 0, 0] });
  scene.disc({ at: [CASE[0], G + 0.215, CASE[2] + 0.106], faces: [0, 0, 1], r: 0.021, mat: black, moves: DISC.part + ghost, light: [1, 1, 0, 0] });
  picture(-1.2, G + 0.46, 0.12, 0.14, (u, v) => (Math.hypot(u, v - 0.1) < 0.4 ? { mat: skin, tone: 0.8 } : v < -0.2 ? { mat: black } : { mat: wood, tone: 0.6 }));
  for (const x of [-0.034, 0.034]) scene.disc({ at: [-1.2 + x, G + 0.483, BACK + 0.071], faces: [0, 0, 1], r: 0.0135, mat: red, light: [1, 1, 0, 0] });
  for (const [cx, cy, sx, sy] of [[-2.08, TOP - 0.08, 1, -1], [SHAFT_L - 0.06, TOP - 0.08, -1, -1]]) for (let k = 0; k < 5; k++) for (let i = 0; i <= 10; i++) { const a = (k / 4) * (Math.PI / 2); scene.disc({ at: [cx + sx * Math.cos(a) * i * 0.022, cy + sy * Math.sin(a) * i * 0.022, -0.5], faces: [0, 0, 1], r: 0.008, mat: white, light: [0.8, 0.8, 0, 0] }); }
  scene.add(box(-1.62, G + 0.07, -0.2, 0.42, 0.06, 0.26, 0.012), gold);
  scene.add(box(-2.04, G + 0.21, -0.2, 0.022, 0.2, 0.27, 0.05), berry);
  scene.add(box(-1.61, G + 0.15, -0.2, 0.4, 0.05, 0.25, 0.04), (x) => (x < -1.82 ? white : { mat: teal, tone: Math.abs(x + 1.8) < 0.025 ? 1.5 : 1.15 }));
  scene.add(ellipsoid(-1.55, G + 0.2, -0.18, 0.25, 0.08, 0.13), { mat: teal, tone: 1.2 });
  scene.add(sphere(-1.88, G + 0.25, -0.16, 0.066), ivory);
  scene.add(uneven(ellipsoid(-1.915, G + 0.27, -0.2, 0.075, 0.068, 0.08), 0.012, 14, 4), honey);
  scene.add(box(-1.86, G + 0.268, -0.1, 0.048, 0.016, 0.013, 0.005), red, { shadow: false });
  const LETTER_Z = ["111", "001", "010", "100", "111"];
  const snore = burstOf(scene, { speed: 0.02, gravity: -0.16, seconds: 3 }, [0, 1].flatMap((k) => LETTER_Z.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [-1.8 + k * 0.19 + i * 0.034 * (1 + k * 0.3), G + 0.46 + k * 0.06 - j * 0.034 * (1 + k * 0.3), 0.0] as Vec3, faces: [0, 1, 0.1] as Vec3, r: 0.024 * (1 + k * 0.3), mat: white, start: k, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));

  // ── the burglar on his rope ──
  const ROPE: [number, number] = [WIDE + 0.17, 0.12];
  scene.add(together(pole([ROPE[0], TOP + 0.12, ROPE[1]], [ROPE[0], 0.0, ROPE[1]], 0.0115), pole([WIDE - 0.1, TOP + 0.13, ROPE[1]], [ROPE[0], TOP + 0.12, ROPE[1]], 0.0115)), wood, { shadow: false });
  const BURGLAR: Vec3 = [ROPE[0] + 0.045, G - 0.02, ROPE[1] + 0.055];
  const burglar = scene.part({ pivot: [ROPE[0], G + 0.3, ROPE[1]], axis: [0, 0, 1], swing: 0.05, beats: 7 });
  const thief = new Thing()
    .add(together(capsule([-0.035, 0.06, 0.03], [-0.045, 0.15, 0], 0.026), capsule([0.035, 0.1, 0.03], [0.03, 0.17, 0], 0.026)), black)
    .add(melted(0.03, cone(0, 0.215, 0, 0.074, 0.045, 0.085), sphere(0, 0.29, 0, 0.044)), (_x, y) => (fract(y / 0.055) < 0.5 ? white : black))
    .add(together(capsule([-0.055, 0.28, 0], [-0.045, 0.4, -0.04], 0.021), capsule([0.05, 0.28, 0], [-0.03, 0.34, -0.05], 0.021)), white)
    .add(sphere(0, 0.365, 0.0, 0.056), (_x, y, z) => (Math.abs(y - 0.375) < 0.021 && z > 0 ? black : skin))
    .add(ellipsoid(0, 0.402, -0.004, 0.058, 0.032, 0.058), black)
    .add(melted(0.02, sphere(0.12, 0.2, -0.02, 0.075), capsule([0.1, 0.27, -0.02], [0.05, 0.3, -0.01], 0.017)), { mat: honey, tone: 0.86 });
  for (const x of [-0.022, 0.022]) thief.disc({ at: [x, 0.375, 0.059], faces: [0, 0, 1], r: 0.0105, mat: white, light: [1, 1, 0, 0] });
  scene.put(thief, BURGLAR, { yaw: 0.1, size: 0.86, part: burglar });

  // ── the pool on the roof ──
  const POOL: Vec3 = [-1.4, TOP, -0.12];
  scene.add(without(box(POOL[0], TOP + 0.11, POOL[2], 0.52, 0.11, 0.33, 0.03), box(POOL[0], TOP + 0.2, POOL[2], 0.46, 0.06, 0.27, 0.02)), (_x, y, _z, _nx, ny) => ({ mat: ny > 0.5 && y > TOP + 0.2 ? white : teal, tone: fract(y / 0.075) < 0.16 ? 1.3 : 1 }));
  scene.add(box(POOL[0], TOP + 0.1, POOL[2], 0.46, 0.075, 0.27), (x, _y, z) => ({ mat: water, tone: 0.95 + 0.25 * noise(x * 7, 2, z * 7) }));
  scene.add(together(pole([-0.66, TOP, -0.2], [-0.66, TOP + 0.36, -0.2], 0.018), pole([-0.66, TOP, 0.0], [-0.66, TOP + 0.36, 0.0], 0.018), box(-0.78, TOP + 0.37, -0.1, 0.2, 0.014, 0.07, 0.004)), iron);
  const EDGE: Vec3 = [-0.93, TOP + 0.385, -0.1];
  const diver = scene.part({ pivot: EDGE, axis: [0, 0, 1] });
  who(EDGE, -Math.PI / 2, folk({ coat: red, legs: ivory, hatMat: "white", wave: true, skin: ivory }), diver, 0.82);
  const splash = burstOf(scene, { speed: 1.1, gravity: 2.4, seconds: 1.2 }, Array.from({ length: 44 }, (_, i) => ({ at: [-1.3 + kit.between(-0.06, 0.06), TOP + 0.2, -0.1 + kit.between(-0.05, 0.05)] as Vec3, faces: [Math.sin(i * 2.4) * 0.5, 1, Math.cos(i * 2.4) * 0.4] as Vec3, r: kit.between(0.02, 0.036), mat: i % 3 ? water : white, start: kit.rnd() * 0.4 })));
  scene.add(ring(-1.72, TOP + 0.2, -0.14, 0.085, 0.032), (x, _y, z) => (fract((Math.atan2(z + 0.14, x + 1.72) / Math.PI) * 3 + 9) < 0.5 ? red : white));
  const shade = new Thing().add(pole([0, 0, 0], [0, 0.42, 0], 0.012), white).add(cone(0, 0.42, 0, 0.23, 0.01, 0.05), (x, _y, z) => (fract((Math.atan2(z, x) / Math.PI) * 4 + 9) < 0.5 ? berry : white));
  scene.put(shade, [-1.97, TOP + 0.06, 0.14]);

  // A lamp in every room, and one over the door.
  for (let n = 0; n < FLOORS; n++) for (const [x, power] of [[-1.15, n === 2 ? 0.5 : 1.1], [1.15, 1.1]]) scene.lamp([x, floor(n) + 0.5, 0.05], { reach: 1.2, power, group: 0, halo: 0 });

  scene.spot("Ring for the porter", BELL, 0.13, act.hop(bell, 0.3, 0.03), act.burst(ding), act.go(porter, 3.6, { move: [0.42, 0, 0.02], after: 0.5 }), act.swing(porter, 2.4, { turn: 0.06, after: 0.7 }));
  scene.spot("Toss the pancake", [PAN[0] - 0.06, PAN[1], PAN[2]], 0.2, act.spin(cake, 1.1, 2, { move: [0, 0.2, 0] }), act.spin(cake, 1.1, -2, { move: [0, 0.23, 0], after: 1.5 }));
  scene.spot("Start a pillow fight", [BED[0] + 0.03, B + 0.38, BED[2]], 0.34, ...[0, 0.7, 1.4].flatMap((after) => [act.hop(one, 0.5, 0.09, { turn: -0.3, after }), act.hop(two, 0.5, 0.09, { turn: 0.3, after: after + 0.32 })]), act.burst(feathers, 0.35));
  scene.spot("Let the bath run over", [TUB[0], B + 0.27, TUB[2]], 0.33, act.burst(foam), act.hop(duck, 0.8, 0.13, { turn: -0.5, after: 0.15 }), act.swing(duck, 2.2, { turn: 0.4, after: 0.95 }));
  scene.spot("Let the couples dance", [1.0, M + 0.2, -0.04], 0.42, act.spin(turns[0], 4.6, 3), act.spin(turns[1], 4.6, -3, { after: 0.15 }), act.burst(tune));
  scene.spot("Look into the wardrobe", [CASE[0], G + 0.27, CASE[2] + 0.12], 0.3, act.go(door, 3.6, { turn: -2.0 }), act.go(ghost, 2.6, { move: [0.05, 0.04, 0.44], after: 0.6 }), act.swing(ghost, 2.4, { turn: 0.22, after: 0.9 }));
  scene.spot("Startle the burglar", [BURGLAR[0] + 0.03, BURGLAR[1] + 0.2, BURGLAR[2]], 0.28, act.swing(burglar, 1.4, { turn: 0.25 }), act.go(burglar, 6.4, { move: [0, -(G - 0.04), 0], after: 0.5 }));
  scene.spot("Dive into the roof pool", [-1.15, TOP + 0.35, -0.1], 0.36, act.hop(diver, 0.35, 0.04), act.go(diver, 3.6, { turn: 2.7, move: [-0.34, -0.12, 0], after: 0.4 }), act.burst(splash, 1.35));
  scene.spot("Watch the lady snore", [-1.7, G + 0.24, -0.16], 0.32, act.burst(snore));
  scene.spot("Ride the lift down and up", { who: rides, at: [MID, 0.33, -0.05] }, 0.28, act.send(rides, [MID, 0.05, 0], 2.1), act.send(rides, [MID, 0.05 + STOREY * (FLOORS - 1), 0], 2.6, 2));
  scene.spot("Switch the lamps in the rooms", [1.0, M + 0.6, -0.14], 0.2, act.lamps(0));
  scene.spot("Switch the sign on the roof", [SIGN[0], SIGN[1] + 0.2, SIGN[2]], 0.55, act.lamps(1));
  return scene;
}
