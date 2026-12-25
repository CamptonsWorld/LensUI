import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, cloud, comes, flag, leaning, lightning, person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

/** The hall: its middle, half its width and depth, and how high its walls are. */
const HALL = { x: -0.1, z: -0.72, w: 0.85, d: 0.4, h: 0.86 };
const FRONT = HALL.z + HALL.d;
/** Where the scene is seen from, for what has a face. */
const YAW = 0.32;

export function weatherFactory(): Scene {
  const scene = new Scene("weather-factory", "Weather factory", { rock: "#8E93B8", grass: "#6CC46A", wall: "#FFF6E6", roof: "#D8623F", wood: "#A56B41", water: "#4FA9EE", light: "#FFC83D", pine: "#1F8A8C", cloth: "#E2453F", bloom: "#B07BE8", metal: "#9DAAC4", snow: "#FBF7FF" });
  scene.about = "A small crew on a cloud makes tomorrow's weather, and a postman on a smaller one floats to your pointer.";
  scene.words = "cloud clouds rain snow sun rainbow lightning thunder drum wind fog storm tornado sheep factory workers machine sky heaven chimney forecast";
  scene.view = { yaw: YAW, pitch: 0.32, distance: 17.5, target: [0, 0.3, 0] };
  scene.headroom = 0.16;
  scene.light = "day";
  scene.key = [-0.35, 0.72, 0.6];
  scene.lampColour = "#FFE0A8";
  scene.air.rain = 1.75;
  scene.sky = skyLike("soft-rose-smoke", { stops: ["#2468C6", "#3A80DA", "#5B9BEA", "#8ABEF6", "#C6E2FD"], params: { a: 0.3 }, warp: 0, softness: 1, scale: 0.8, loop: 40 });
  const kit = new Kit(scene, 501);
  const [bank, puff, brick, trim, teal, dark, brass, iron, wood, red, yellow, blue, green, violet, orange, black] = [
    kit.mat("bank", { surface: "snow", gain: 1.03, glow: 0.62, grain: 0.06 }), kit.mat("cloud", { surface: "snow", gain: 1.12, glow: 0.5, grain: 0.05, soft: true }), kit.mat("roof", { glow: 0.34 }), kit.mat("white", { glow: 0.42 }), kit.mat("pine", { gain: 1.1, glow: 0.3 }),
    kit.mat("dark", { glow: 0.2 }), kit.mat("brass", { glow: 0.4 }), kit.mat("iron", { glow: 0.24 }), kit.mat("wood", { glow: 0.36 }), kit.mat("cloth", { glow: 0.42 }), kit.mat("coat", { surface: "light", gain: 0.92, glow: 0.34 }),
    kit.mat("water", { glow: 0.44 }), kit.mat("grass", { gain: 0.95, glow: 0.42 }), kit.mat("bloom", { glow: 0.46 }), kit.mat("orange", { surface: "roof", gain: 1.32, glow: 0.5 }), kit.mat("black"),
  ];
  const [lit, pane, sunny, glass, grey, metal] = [kit.mat("lit"), kit.mat("pane", { surface: "water", gain: 1.4, glow: 0.62 }), kit.mat("sunny", { surface: "light", gain: 1, glow: 0.76 }), kit.mat("glass", { surface: "water", gain: 1.15, glow: 0.5, soft: true }), kit.mat("fog", { surface: "snow", gain: 0.86, glow: 0.6, soft: true }), kit.mat("metal", { glow: 0.36 })];

  // ── the cloud it stands on ──
  const lump = (i: number): Vec3 => {
    const a = (i / 15) * Math.PI * 2;
    return [Math.cos(a) * (2.02 + 0.16 * Math.sin(i * 5)), -0.3 - 0.07 * Math.cos(i * 3), Math.sin(a) * (0.98 + 0.1 * Math.cos(i * 4))];
  };
  const rim = Array.from({ length: 15 }, (_, i) => ellipsoid(...lump(i), 0.5 + 0.08 * Math.sin(i * 7), 0.33 + 0.05 * Math.cos(i * 5), 0.44));
  const under = [[-1.1, 0.2, 0.62], [-0.2, -0.1, 0.74], [0.75, 0.25, 0.6], [1.35, -0.25, 0.48], [-1.6, -0.3, 0.45]].map(([x, z, r]) => ellipsoid(x, -0.5, z, r, r * 0.62, r * 0.8));
  const heap = uneven(melted(0.1, ...rim, ...under), 0.03, 4, 3);
  const deck = shape((x, y, z) => Math.max((Math.sqrt((x / 2.3) ** 2 + (z / 1.2) ** 2) - 1) * 1.1, Math.abs(y + 0.2) - 0.2), [0, -0.2, 0], 2.45);
  scene.add(shape((x, y, z) => Math.max(Math.min(heap.dist(x, y, z), deck.dist(x, y, z)), y - 0.02 * noise(x * 3, 0, z * 3) - 0.02), [0, -0.4, 0], 3), (x, y, z, _nx, ny) => ({ mat: bank, tone: ny > 0.7 && y > -0.1 ? 0.96 + 0.06 * noise(x * 4, 1, z * 4) : 0.8 + 0.18 * ny + 0.1 * clamp(y + 0.6, 0, 1) }));

  // ── the hall, with its saw-tooth roof ──
  const gate = box(0.42, 0.2, FRONT, 0.19, 0.31, 0.12);
  const bricks = (x: number, y: number, z: number, nx: number) => {
    const row = Math.floor((y + 9) / 0.066);
    const joint = fract((y + 9) / 0.066) < 0.2 || fract((Math.abs(nx) > 0.6 ? z : x) / 0.15 + (row % 2) * 0.5 + 20) < 0.13;
    return { mat: brick, tone: joint ? 0.72 : 0.98 + 0.1 * noise(x * 8, y * 9, z * 8) };
  };
  scene.add(without(box(HALL.x, HALL.h / 2, HALL.z, HALL.w, HALL.h / 2, HALL.d), gate), (x, y, z, nx, _ny, nz) => (nz > 0 && z < FRONT - 0.03 && y < 0.54 && Math.abs(x - 0.42) < 0.2 ? { mat: dark, tone: 0.8 } : bricks(x, y, z, nx)));
  scene.add(together(box(0.42, 0.535, FRONT + 0.015, 0.25, 0.035, 0.035), box(0.2, 0.26, FRONT + 0.01, 0.03, 0.26, 0.03), box(0.64, 0.26, FRONT + 0.01, 0.03, 0.26, 0.03)), trim);
  const tooth = (HALL.w * 2) / 3;
  const RISE = 0.32;
  for (let k = 0; k < 3; k++) {
    const left = HALL.x - HALL.w + k * tooth;
    const slope = RISE / tooth;
    scene.add(
      shape((x, y, z) => Math.max((y - HALL.h - (x - left) * slope - 0.05) / Math.hypot(1, slope), left - x, x - left - tooth, Math.abs(z - HALL.z) - HALL.d - 0.04, HALL.h - y), [left + tooth / 2, HALL.h + 0.17, HALL.z], 0.66),
      (x, y, z, nx) => (nx > 0.7 ? (y > HALL.h + RISE - 0.03 || y < HALL.h + 0.07 || Math.abs(fract((z - HALL.z) / 0.2 + 0.5) - 0.5) > 0.42 ? { mat: trim, tone: 0.95 } : { mat: pane, tone: 0.95 + 0.25 * noise(y * 9, z * 5, 2) }) : { mat: teal, tone: 0.95 + (fract((x + 9) / 0.12) < 0.14 ? -0.2 : 0) + 0.06 * noise(x * 5, y, z * 5) }),
    );
  }
  for (const x of [-0.74, -0.44]) for (const [dx, dy] of [[-0.05, 0.05], [0.05, 0.05], [-0.05, -0.06], [0.05, -0.06]]) for (let i = -1.5; i <= 1.5; i++) for (let j = -1.5; j <= 1.5; j++) scene.disc({ at: [x + dx + i * 0.024, 0.56 + dy + j * 0.024, FRONT + 0.012], faces: [0, 0, 1], r: 0.0165, mat: lit, light: [1, 1, 0, 0] });
  const COG: Vec3 = [-0.02, 0.58, FRONT + 0.03];
  scene.add(tipped(ring(COG[0], COG[1], COG[2], 0.2, 0.028), COG, [1, 0, 0], Math.PI / 2), trim);
  scene.add(tipped(cylinder(COG[0], COG[1], COG[2] - 0.018, 0.19, 0.012), COG, [1, 0, 0], Math.PI / 2), { mat: lit, tone: 0.9 });
  const cog = scene.part({ pivot: COG, axis: [0, 0, 1], turns: 3 });
  for (let a = 0; a < 8; a++) for (let r = 0; r < 0.15; r += 0.021) scene.disc({ at: [COG[0] + Math.cos((a / 8) * Math.PI * 2) * r, COG[1] + Math.sin((a / 8) * Math.PI * 2) * r, COG[2] + 0.014], faces: [0, 0, 1], r: r > 0.12 ? 0.03 : 0.02, mat: dark, part: cog });
  for (let a = 0; a < 40; a++) scene.disc({ at: [COG[0] + Math.cos((a / 40) * Math.PI * 2) * 0.105, COG[1] + Math.sin((a / 40) * Math.PI * 2) * 0.105, COG[2] + 0.016], faces: [0, 0, 1], r: 0.019, mat: dark, part: cog });

  const STACK: Vec3 = [-0.68, 0, HALL.z - 0.1];
  scene.add(cone(STACK[0], 1.2, STACK[2], 0.13, 0.095, 0.62), (_x, y) => ({ mat: fract(y / 0.3) < 0.5 ? trim : red, tone: 0.98 }));
  scene.add(cylinder(STACK[0], 1.8, STACK[2], 0.125, 0.035, 0.015), dark);
  scene.put(kit.smoke(26, puff, 0.1), [STACK[0], 1.84, STACK[2]]);
  // Clouds that are ready, on a cart by the gate.
  const cart = new Thing().add(box(0, 0.12, 0, 0.17, 0.02, 0.12, 0.01), wood).add(pole([0.17, 0.12, 0], [0.36, 0.3, 0], 0.016), wood);
  for (const x of [-0.1, 0.1]) cart.add(tipped(cylinder(x, 0.055, 0.12, 0.052, 0.014), [x, 0.055, 0.12], [1, 0, 0], Math.PI / 2), dark);
  cart.with(cloud(kit, 0.34, 4), [0, 0.13, 0.01]).with(cloud(kit, 0.24, 9), [0.01, 0.25, 0]);
  scene.put(cart, [0.4, 0, FRONT + 0.25], { yaw: 0.2 });

  // ── rain: a tank on legs, a pipe and a big tap ──
  const TANK: Vec3 = [-0.68, 0.62, 0.74];
  for (const [x, z] of [[-0.17, -0.12], [0.17, -0.12], [-0.17, 0.12], [0.17, 0.12]]) scene.add(pole([TANK[0] + x * 1.15, -0.02, TANK[2] + z * 1.15], [TANK[0] + x, 0.42, TANK[2] + z], 0.02), iron);
  scene.add(cylinder(TANK[0], TANK[1], TANK[2], 0.25, 0.2, 0.04), (_x, y) => (y > TANK[1] + 0.09 ? { mat: glass, tone: 1.1 } : { mat: blue, tone: 0.9 + 0.3 * (y - TANK[1] + 0.2) }));
  for (const y of [-0.19, 0.0, 0.2]) scene.add(ring(TANK[0], TANK[1] + y, TANK[2], 0.25, 0.017), brass);
  scene.add(cone(TANK[0], TANK[1] + 0.27, TANK[2], 0.27, 0.03, 0.06), { mat: brass, tone: 0.9 });
  scene.add(together(capsule([TANK[0], 0.42, TANK[2]], [TANK[0], 0.2, TANK[2]], 0.04), capsule([TANK[0], 0.2, TANK[2]], [TANK[0], 0.16, 1.2], 0.04), capsule([TANK[0], 0.16, 1.2], [TANK[0], -0.12, 1.3], 0.04), cone(TANK[0], -0.2, 1.31, 0.13, 0.04, 0.06)), brass);
  scene.add(together(capsule([TANK[0] - 0.24, 0.72, TANK[2] - 0.1], [TANK[0] - 0.3, 0.72, FRONT + 0.1], 0.026), capsule([TANK[0] - 0.3, 0.72, FRONT + 0.1], [TANK[0] - 0.3, 0.72, FRONT], 0.026)), brass);
  const TAP: Vec3 = [TANK[0], 0.27, 1.06];
  const tap = scene.part({ pivot: TAP, axis: [0, 1, 0], near: { reach: 0.3, turn: 0.8 } });
  scene.add(together(ring(TAP[0], TAP[1], TAP[2], 0.085, 0.017), pole([TAP[0] - 0.08, TAP[1], TAP[2]], [TAP[0] + 0.08, TAP[1], TAP[2]], 0.014), pole([TAP[0], TAP[1], TAP[2] - 0.08], [TAP[0], TAP[1], TAP[2] + 0.08], 0.014), pole([TAP[0], TAP[1], TAP[2]], [TAP[0], TAP[1] - 0.09, TAP[2]], 0.014)), red, { part: tap });
  const drop = kit.mat("drop", { surface: "snow", gain: 0.96, glow: 0.8, soft: true });
  for (let i = 0; i < 110; i++) scene.disc({ at: [TANK[0] + kit.between(-0.66, 0.66), -2.35 - kit.between(0, 0.1), kit.between(0.95, 1.25)], faces: [0, 1, 0], r: 0.011, mat: drop, moves: DISC.rain, start: kit.rnd(), light: [0.95, 0.8, 0.2, 0] });
  const pour = burstOf(scene, { speed: 0.1, gravity: 1.5, seconds: 3.4 }, Array.from({ length: 330 }, () => ({ at: [TANK[0] + kit.between(-0.72, 0.72), kit.between(-0.75, -0.55), kit.between(0.95, 1.3)] as Vec3, faces: [0, -1, 0.1] as Vec3, r: kit.between(0.016, 0.026), mat: drop, start: kit.rnd() })));

  // ── the thunder drum ──
  const DRUM: Vec3 = [-1.5, 0.46, 0.1];
  const tub = new Thing()
    .add(cylinder(0, 0, 0, 0.33, 0.17, 0.03), (x, y, z) => {
      if (y > 0.155) return { mat: trim, tone: flat(x, z) < 0.09 ? 0.86 : 1.02 };
      const u = fract((Math.atan2(z, x) / Math.PI) * 5 + 10);
      return Math.abs(y - (Math.abs(u - 0.5) - 0.25) * 0.4) < 0.026 ? brass : { mat: red, tone: 0.95 };
    })
    .add(together(ring(0, 0.155, 0, 0.335, 0.024), ring(0, -0.155, 0, 0.335, 0.022)), brass);
  const drum = scene.part({ pivot: DRUM, axis: [1, 0, 0] });
  scene.put(leaning(tub, [1, 0, 0], 0.3), DRUM, { yaw: YAW, part: drum });
  for (const [x, z] of [[-0.25, -0.16], [0.25, -0.16], [-0.25, 0.2], [0.25, 0.2]]) scene.add(pole([DRUM[0] + x * 1.1, -0.02, DRUM[2] + z * 1.1], [DRUM[0] + x, 0.32, DRUM[2] + z], 0.021), wood);
  scene.add(box(-2.0, 0.09, -0.18, 0.14, 0.1, 0.12, 0.015), wood);
  scene.put(person(kit, { coat: yellow, hat: "hood" }), [-2.0, 0.19, -0.18], { yaw: 1.15, size: 0.95 });
  const HAND: Vec3 = [-1.94, 0.46, -0.12];
  const mallet = scene.part({ pivot: HAND, axis: [0.42, 0, -0.9], near: { reach: 0.42, turn: -0.4, at: [DRUM[0], DRUM[1] + 0.1, DRUM[2]] } });
  scene.add(pole(HAND, [-1.6, 0.74, 0.04], 0.018), wood, { part: mallet });
  scene.add(capsule(HAND, [-1.86, 0.5, -0.1], 0.026), yellow, { part: mallet });
  scene.add(sphere(-1.58, 0.75, 0.05, 0.075), { mat: trim, tone: 0.95 }, { part: mallet });
  const boom = burstOf(scene, { speed: 0.95, gravity: 0, seconds: 1.3 }, Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2;
    return { at: [DRUM[0] + 0.36 * Math.cos(a), DRUM[1] + 0.2, DRUM[2] + 0.1 + 0.36 * Math.sin(a)] as Vec3, faces: [Math.cos(a), 0.25, Math.sin(a)] as Vec3, r: 0.055, mat: sunny, start: 0, light: [1, 1, 0, 0] as [number, number, number, number] };
  }));

  // ── bolts in jars ──
  const RACK: Vec3 = [-1.5, 0, -0.78];
  for (const x of [-0.34, 0.34]) scene.add(box(RACK[0] + x, 0.36, RACK[2], 0.022, 0.38, 0.09), wood);
  scene.add(box(RACK[0], 0.6, RACK[2], 0.4, 0.022, 0.12, 0.008), wood);
  scene.add(box(RACK[0], 0.24, RACK[2], 0.36, 0.022, 0.1, 0.008), wood);
  const jar = (x: number) => {
    const at: Vec3 = [RACK[0] + x, 0.62, RACK[2]];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 14;
      const y = (i / 120) * 0.25;
      scene.disc({ at: [at[0] + Math.cos(a) * 0.095, at[1] + 0.02 + y, at[2] + Math.sin(a) * 0.095], faces: [Math.cos(a), 0, Math.sin(a)], r: 0.012, mat: glass, light: [1, 1, 0, 0] });
    }
    scene.add(together(pole([at[0] - 0.025, at[1] + 0.22, at[2] + 0.02], [at[0] + 0.03, at[1] + 0.14, at[2] + 0.02], 0.019), pole([at[0] + 0.03, at[1] + 0.14, at[2] + 0.02], [at[0] - 0.03, at[1] + 0.12, at[2] + 0.02], 0.019), pole([at[0] - 0.03, at[1] + 0.12, at[2] + 0.02], [at[0] + 0.02, at[1] + 0.02, at[2] + 0.02], 0.019)), sunny, { shadow: false });
    return at;
  };
  const [, JAR] = [-0.25, 0, 0.25].map(jar);
  for (const x of [-0.25, 0.25]) scene.add(cylinder(RACK[0] + x, 0.905, RACK[2], 0.09, 0.024, 0.01), red);
  const lid = scene.part({ pivot: [JAR[0] - 0.09, 0.905, JAR[2]], axis: [0, 0, 1], near: { reach: 0.3, turn: 0.6, at: [JAR[0], 0.84, JAR[2]], stays: 0.8 } });
  scene.add(cylinder(JAR[0], 0.905, JAR[2], 0.09, 0.024, 0.01), red, { part: lid });
  const bolt = lightning(kit, [JAR[0], 0.92, JAR[2]], [JAR[0] - 0.2, 2.25, JAR[2] - 0.1], { seed: 4, r: 0.05 });
  for (const [x, m] of [[-0.24, blue], [-0.02, violet], [0.2, green]] as const) scene.add(cylinder(RACK[0] + x, 0.33, RACK[2], 0.07, 0.07, 0.012), m);

  // ── the rainbow press ──
  const PRESS: Vec3 = [0.86, 0, 0.16];
  const BANDS = [red, orange, yellow, green, blue, violet];
  const press = new Thing();
  for (const x of [-0.24, 0.24]) press.add(box(x, 0.3, 0, 0.03, 0.31, 0.12, 0.01), iron);
  press.add(box(0, 0.06, 0, 0.27, 0.05, 0.16, 0.015), iron);
  press.add(tipped(cylinder(0, 0.32, 0.02, 0.07, 0.22), [0, 0.32, 0.02], [0, 0, 1], Math.PI / 2), { mat: trim, tone: 0.95 }).add(tipped(cylinder(0, 0.47, 0.0, 0.07, 0.22), [0, 0.47, 0], [0, 0, 1], Math.PI / 2), metal);
  // The sheet comes out at the front and rolls down over a tray.
  press.add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(y - 0.14, z - 0.1) - 0.25) - 0.014, Math.abs(x) - 0.2, 0.08 - z, 0.12 - y), [0, 0.25, 0.25], 0.32), (x) => ({ mat: BANDS[Math.floor(clamp((x + 0.2) / 0.4, 0, 0.99) * 6)], tone: 1 }));
  BANDS.forEach((mat, i) => press.add(cone(-0.2 + i * 0.08, 0.64, -0.02, 0.03, 0.036, 0.05), mat).add(cylinder(-0.2 + i * 0.08, 0.6, -0.02, 0.02, 0.06), iron));
  scene.put(press, PRESS, { yaw: 0.12 });
  scene.put(person(kit, { coat: "cloth", hat: "cap", hatMat: "pine", wave: true }), [0.5, 0, 0.4], { yaw: 1.1, size: 0.95, looks: 0.8 });
  const ARC = { from: [0.82, 0.42, 0.1] as Vec3, to: [-2.1, 0.02, -0.55] as Vec3 };
  const bow = burstOf(scene, { speed: 0, gravity: 0, seconds: 9.8 }, BANDS.flatMap((mat, band) => Array.from({ length: 118 }, (_, i) => {
    const a = (i / 117) * Math.PI;
    const u = 0.5 - 0.5 * Math.cos(a) * (1 - band * 0.045);
    return { at: [mix(ARC.from[0], ARC.to[0], u), mix(ARC.from[1], ARC.to[1], u) + (1.62 - band * 0.066) * Math.sin(a), mix(ARC.from[2], ARC.to[2], u)] as Vec3, faces: [Math.sin(YAW), 0.2, Math.cos(YAW)] as Vec3, r: 0.036, mat, start: i / 118, light: [0.8, 1, 0, 0] as [number, number, number, number] };
  })));

  // ── the whirlwind in its bottle ──
  const BOTTLE: Vec3 = [2.02, 0, 0.3];
  for (let k = 0; k <= 30; k++) {
    const y = 0.02 + (k / 30) * 0.6;
    const r = y < 0.4 ? 0.18 : mix(0.18, 0.06, clamp((y - 0.4) / 0.12, 0, 1));
    const n = Math.round(r * 105);
    for (let i = 0; i < n; i++) if ((i + k) % 2 || k < 2) { const a = ((i + (k % 2) * 0.5) / n) * Math.PI * 2; scene.disc({ at: [BOTTLE[0] + Math.cos(a) * r, y, BOTTLE[2] + Math.sin(a) * r], faces: [Math.cos(a), 0, Math.sin(a)], r: 0.011, mat: glass, light: [1, 1, 0, 0] }); }
  }
  const storm = kit.mat("storm", { surface: "rock", gain: 1, glow: 0.42, soft: true });
  const twister = (part: number, at: Vec3, tall: number, wide: number, r: number, count: number) => {
    for (let i = 0; i < count; i++) {
      const u = i / count;
      const a = u * Math.PI * 2 * 7;
      const w = wide * (0.16 + 0.84 * u ** 1.4);
      for (const side of [0, Math.PI]) scene.disc({ at: [at[0] + Math.cos(a + side) * w, at[1] + u * tall, at[2] + Math.sin(a + side) * w], faces: [Math.cos(a + side), 0.2, Math.sin(a + side)], r, mat: storm, tone: (side ? 0.72 : 1.18) + 0.2 * u, part, light: [1, 0.9, 0, 0] });
    }
  };
  const small = scene.part({ pivot: BOTTLE, axis: [0, 1, 0], turns: -11 });
  twister(small, [BOTTLE[0], 0.04, BOTTLE[2]], 0.4, 0.135, 0.021, 110);
  const cork = scene.part({ pivot: [BOTTLE[0], 0.64, BOTTLE[2]], axis: [0, 0, 1], near: { reach: 0.34, move: [0, 0.09, 0], at: [BOTTLE[0], 0.5, BOTTLE[2]], stays: 0.6 } });
  scene.add(cone(BOTTLE[0], 0.645, BOTTLE[2], 0.05, 0.065, 0.05), { mat: wood, tone: 1.2 }, { part: cork });
  const big = scene.part({ pivot: BOTTLE, axis: [0, 1, 0], turns: -11, away: true });
  twister(big, [BOTTLE[0], 0.1, BOTTLE[2]], 0.85, 0.34, 0.032, 190);

  // ── the sun in its stand, and somebody who polishes it ──
  const SUN: Vec3 = [1.78, 0.82, -0.42];
  const sun = scene.part({ pivot: SUN, axis: [Math.sin(YAW), 0, Math.cos(YAW)], watch: { front: [Math.sin(YAW), 0, Math.cos(YAW)], most: 0.5 } });
  const face = new Thing().add(sphere(0, 0, 0, 0.33), (x, y, z) => (z > 0.2 && Math.abs(Math.abs(x) - 0.17) < 0.045 && Math.abs(y + 0.055) < 0.035 ? orange : { mat: sunny, tone: 0.98 + 0.06 * noise(x * 6, y * 6, z * 6) }));
  for (const x of [-0.105, 0.105]) face.add(ellipsoid(x, 0.06, 0.305, 0.03, 0.045, 0.03), black, { shadow: false });
  for (let i = -7; i <= 7; i++) face.disc({ at: [i * 0.0155, -0.095 - 0.045 * Math.cos((i / 7) * 1.35), Math.sqrt(Math.max(0, 0.345 ** 2 - (i * 0.0155) ** 2 - 0.14 ** 2)) + 0.004], faces: [0, -0.3, 1], r: 0.0165, mat: black, light: [1, 1, 0, 0] });
  for (let i = 0; i < 12; i++) face.add(tipped(cone(0, 0.45, 0, 0.055, 0.008, i % 2 ? 0.075 : 0.1), [0, 0, 0], [0, 0, 1], (i / 12) * Math.PI * 2 + 0.13), { mat: i % 2 ? orange : sunny, tone: 1 });
  scene.put(face, SUN, { yaw: YAW, part: sun });
  const fork = new Thing().add(shape((x, y, z) => Math.max(Math.hypot(Math.hypot(x, y) - 0.6, z + 0.02) - 0.026, y - 0.12), [0, -0.1, 0], 0.66), brass).add(pole([0, -0.6, -0.02], [0, -0.84, -0.02], 0.04), brass).add(cylinder(0, -0.8, -0.02, 0.2, 0.035, 0.012), dark);
  fork.add(together(sphere(-0.588, 0.13, -0.02, 0.045), sphere(0.588, 0.13, -0.02, 0.045)), brass);
  scene.put(fork, SUN, { yaw: YAW });
  const ladder = new Thing();
  for (const x of [-0.08, 0.08]) ladder.add(pole([x, 0, 0.12], [x, 0.62, -0.05], 0.015), wood);
  for (let k = 1; k < 6; k++) ladder.add(pole([-0.08, k * 0.11, 0.12 - k * 0.03], [0.08, k * 0.11, 0.12 - k * 0.03], 0.013), wood);
  const STEP: Vec3 = [1.22, 0, -0.12];
  scene.put(ladder, STEP, { yaw: 0.55 });
  const polisher = scene.part({ pivot: [STEP[0], 0.4, STEP[2]], axis: [Math.sin(YAW), 0, Math.cos(YAW)] });
  scene.put(person(kit, { coat: blue, hat: "cap", hatMat: "cloth", wave: true }), [STEP[0], 0.4, STEP[2] + 0.03], { yaw: 0.35, size: 0.95, part: polisher });
  scene.add(box(STEP[0] + 0.17, 0.81, STEP[2] + 0.03, 0.06, 0.045, 0.04, 0.02), { mat: trim, tone: 0.95 }, { part: polisher });

  // ── snow, off a block of ice ──
  const ICE: Vec3 = [1.36, 0, 0.84];
  const frost = kit.mat("ice", { surface: "water", gain: 1.5, glow: 0.5 });
  scene.add(box(ICE[0], 0.13, ICE[2], 0.24, 0.03, 0.18, 0.01), wood);
  for (const [x, z] of [[-0.2, -0.14], [0.2, -0.14], [-0.2, 0.14], [0.2, 0.14]]) scene.add(box(ICE[0] + x, 0.06, ICE[2] + z, 0.022, 0.07, 0.022), wood);
  scene.add(box(ICE[0], 0.3, ICE[2], 0.17, 0.145, 0.14, 0.02), (x, y, z) => ({ mat: frost, tone: 0.95 + 0.16 * noise(x * 6 + y * 5, y * 3, z * 6) }));
  const CRANK: Vec3 = [ICE[0], 0.33, ICE[2] + 0.17];
  const crank = scene.part({ pivot: CRANK, axis: [0, 0, 1], near: { reach: 0.34, turn: -1.1 } });
  scene.add(tipped(cylinder(CRANK[0], CRANK[1], CRANK[2], 0.1, 0.018), CRANK, [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: metal, tone: fract((Math.atan2(y - CRANK[1], x - CRANK[0]) / Math.PI) * 5 + 10) < 0.4 ? 0.7 : 1.1 }), { part: crank });
  scene.add(together(pole([CRANK[0], CRANK[1], CRANK[2] + 0.02], [CRANK[0] + 0.12, CRANK[1] + 0.06, CRANK[2] + 0.03], 0.016), pole([CRANK[0] + 0.12, CRANK[1] + 0.06, CRANK[2] + 0.02], [CRANK[0] + 0.12, CRANK[1] + 0.06, CRANK[2] + 0.1], 0.02)), red, { part: crank });
  scene.put(person(kit, { coat: "cloth", hat: "hood", hatMat: "white" }), [ICE[0] + 0.36, 0, ICE[2] - 0.02], { yaw: -0.9, size: 0.95, looks: 0.9 });
  const flakes = burstOf(scene, { speed: 0.42, gravity: 0.34, seconds: 5.4 }, Array.from({ length: 190 }, () => ({ at: [ICE[0] + kit.between(-0.12, 0.12), kit.between(0.16, 0.36), ICE[2] + kit.between(0.18, 0.24)] as Vec3, faces: [kit.between(-0.7, 0.7), kit.between(-0.1, 0.7), kit.between(0.6, 1)] as Vec3, r: kit.between(0.018, 0.03), mat: trim, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] })));

  // ── cloud sheep ──
  const wool = (at: Vec3, yaw: number, seed: number, part?: number) => {
    const t = new Thing();
    t.add(uneven(melted(0.05, ellipsoid(0, 0.21, 0, 0.13, 0.115, 0.17), sphere(0.05, 0.28, 0.06, 0.08), sphere(-0.05, 0.28, -0.06, 0.09), sphere(0.02, 0.25, -0.13, 0.08), sphere(-0.02, 0.26, 0.11, 0.075)), 0.02, 12, seed), (_x, y) => ({ mat: puff, tone: 0.82 + 0.6 * y }));
    for (const [x, z] of [[-0.06, -0.09], [0.06, -0.09], [-0.06, 0.08], [0.06, 0.08]]) t.add(capsule([x, 0.12, z], [x, 0.02, z], 0.02), dark);
    t.add(melted(0.02, ellipsoid(0, 0.27, 0.22, 0.05, 0.06, 0.065), ellipsoid(-0.07, 0.29, 0.19, 0.04, 0.015, 0.02), ellipsoid(0.07, 0.29, 0.19, 0.04, 0.015, 0.02)), dark);
    for (const x of [-0.028, 0.028]) t.disc({ at: [x, 0.29, 0.282], faces: [0, 0.1, 1], r: 0.011, mat: trim, light: [1, 1, 0, 0] });
    scene.put(t, at, { yaw, size: 1.12, ...(part !== undefined && { part }) });
  };
  const EWE: Vec3 = [0.3, 0.02, 0.93];
  const ewe = scene.part({ pivot: EWE, axis: [0, 0, 1], near: { reach: 0.34, move: [0, 0.06, 0], at: [EWE[0], 0.28, EWE[2]] } });
  wool(EWE, 0.75, 3, ewe);
  wool([-0.06, 0.02, 1.0], -0.5, 8);
  scene.put(person(kit, { coat: teal, hat: "straw", hatMat: yellow }), [0.68, 0, 0.92], { yaw: -0.7, size: 0.95, looks: 0.9 });
  const fluff = burstOf(scene, { speed: 0.42, gravity: -0.1, seconds: 3 }, Array.from({ length: 42 }, (_, i) => ({ at: [EWE[0] + kit.between(-0.1, 0.1), 0.34 + kit.between(0, 0.08), EWE[2] + kit.between(-0.1, 0.1)] as Vec3, faces: [Math.sin(i * 2.4), 1.1, Math.cos(i * 2.4)] as Vec3, r: kit.between(0.04, 0.066), mat: puff, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] })));

  // ── the wind machine ──
  const FAN: Vec3 = [-2.12, 0.72, -0.62];
  const blades = scene.part({ pivot: FAN, axis: [Math.sin(0.7), 0, Math.cos(0.7)], turns: 6 });
  const cage = new Thing().add(tipped(ring(0, 0, 0, 0.32, 0.026), [0, 0, 0], [1, 0, 0], Math.PI / 2), teal).add(together(pole([0, -0.32, -0.02], [0, -0.7, -0.02], 0.035), cylinder(0, -0.7, -0.02, 0.17, 0.03, 0.01)), teal).add(box(0, 0, -0.09, 0.07, 0.07, 0.07, 0.03), dark);
  scene.put(cage, FAN, { yaw: 0.7 });
  const prop = new Thing().add(sphere(0, 0, 0.03, 0.05), brass);
  for (let k = 0; k < 4; k++) prop.add(tipped(shape((x, y, z) => Math.max(Math.abs(z - x * 0.5) - 0.013, Math.hypot(x * 1.5, y - 0.16) - 0.125) * 0.85, [0, 0.16, 0], 0.16), [0, 0, 0], [0, 0, 1], (k * Math.PI) / 2), { mat: orange, tone: 1 });
  scene.put(prop, FAN, { yaw: 0.7, part: blades });
  const gust = burstOf(scene, { speed: 0.12, gravity: 0, seconds: 2.9 }, [0, 1, 2, 3, 4, 5].flatMap((row) => Array.from({ length: 62 }, (_, i) => {
    const u = i / 62;
    return { at: [FAN[0] + 0.2 + u * (2.5 + 0.3 * (row % 3)), FAN[1] - 0.22 + row * 0.11 + 0.06 * Math.sin(u * 9 + row), FAN[2] + 0.2 + u * 1.15] as Vec3, faces: [0.9, 0, 0.4] as Vec3, r: 0.017 + 0.008 * Math.sin(u * Math.PI), mat: trim, start: clamp(u * 0.86 + row * 0.024, 0, 1), light: [1, 1, 0, 0] as [number, number, number, number] };
  })));

  // ── fog on the line ──
  const [LA, LB]: Vec3[] = [[-2.3, 0.62, 0.28], [-1.66, 0.62, 0.98]];
  for (const p of [LA, LB]) scene.add(pole([p[0], -0.04, p[2]], [p[0], 0.68, p[2]], 0.02), wood);
  for (let i = 0; i <= 46; i++) { const u = i / 46; scene.disc({ at: [mix(LA[0], LB[0], u), LA[1] - 0.05 * Math.sin(Math.PI * u), mix(LA[2], LB[2], u)], faces: [-0.7, 0, 0.7], r: 0.012, mat: dark }); }
  const way: Vec3 = [(LB[0] - LA[0]) / 0.95, 0, (LB[2] - LA[2]) / 0.95];
  const sheets = scene.part({ pivot: [(LA[0] + LB[0]) / 2, 0.58, (LA[2] + LB[2]) / 2], axis: way, swing: 0.07, beats: 5, near: { reach: 0.44, turn: 0.35 } });
  for (const [mid, half, tall] of [[0.27, 0.135, 0.36], [0.68, 0.15, 0.3]]) for (let u = mid - half; u <= mid + half; u += 0.0245) for (let y = 0; y < tall + 0.03 * Math.sin(u * 60); y += 0.03) scene.disc({ at: [mix(LA[0], LB[0], u) - 0.018 * Math.sin(u * 40) * (y / tall), 0.575 - y, mix(LA[2], LB[2], u) + 0.018 * Math.sin(u * 40) * (y / tall)], faces: [0.72, 0, 0.7], r: 0.025, mat: grey, tone: 1.05 - 0.3 * fract(u * 6.4), part: sheets });
  const mist = burstOf(scene, { speed: 0.4, gravity: -0.03, seconds: 4 }, Array.from({ length: 60 }, (_, i) => { const u = kit.between(0.15, 0.85); return { at: [mix(LA[0], LB[0], u), kit.between(0.2, 0.55), mix(LA[2], LB[2], u)] as Vec3, faces: [Math.sin(i * 2.1) * 0.8 + 0.3, kit.between(-0.1, 0.5), 0.6] as Vec3, r: kit.between(0.05, 0.095), mat: grey, tone: 0.95, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] }; }));

  // ── the cloud that brings the weather out ──
  const POST: Vec3 = [2.86, 0.42, 0.1];
  const van = new Thing().with(cloud(kit, 0.72, 2), [0, 0, 0]);
  van.add(without(box(0, 0.3, 0, 0.13, 0.09, 0.1, 0.02), box(0, 0.36, 0, 0.1, 0.08, 0.07)), wood);
  van.with(person(kit, { coat: "cloth", hat: "cap", hatMat: "cloth" }), [0, 0.2, 0], 0, 0.8);
  van.add(box(-0.2, 0.3, 0.02, 0.055, 0.05, 0.05, 0.008), (x, _y, z) => (Math.abs(x + 0.2) < 0.014 || Math.abs(z - 0.02) < 0.012 ? red : { mat: trim, tone: 0.9 }));
  van.with(flag(kit, 0.42, [yellow, orange], { w: 0.17, tall: 0.12 }), [0.2, 0.26, -0.02]);
  const { who: post } = comes(scene, van, POST, { yaw: 0.35, rocks: 0.05, bobs: 0.03, turns: false, from: [-2.7, -0.3, 1.75], to: [3.1, 2.5, 1.8], speed: 1.7, strolls: 12 });
  scene.add(box(2.42, 0.03, 0.02, 0.24, 0.025, 0.12, 0.01), (x) => ({ mat: wood, tone: fract((x + 9) / 0.09) < 0.16 ? 0.65 : 1 }));
  scene.add(upright(2.58, 0.18, -0.08, 0.022, 0.15), (_x, y) => ({ mat: fract(y / 0.08) < 0.5 ? red : trim, tone: 1 }));

  for (const [x, y, z, power] of [[0.42, 0.62, FRONT + 0.2, 0.9], [-0.6, 0.7, FRONT + 0.2, 0.7]]) scene.lamp([x, y, z], { reach: 0.8, power, group: 0 });

  scene.spot("Uncork the whirlwind", [BOTTLE[0], 0.32, BOTTLE[2]], 0.22, act.hop(cork, 0.9, 0.5, { turn: 5 }), act.go(big, 4.6, { move: [0.25, 0.5, 0.05], after: 0.15 }), act.swing(sun, 3, { turn: 0.3, after: 0.6 }));
  scene.spot("Let lightning out of the jar", [JAR[0], 0.78, JAR[2]], 0.24, act.go(lid, 1.5, { turn: 1.9 }), act.burst(bolt, 0.35), act.hop(drum, 0.3, 0.02, { after: 0.45 }));
  scene.spot("Shear the cloud sheep", [EWE[0], 0.28, EWE[2]], 0.24, act.swing(ewe, 1.5, { turn: 0.22 }), act.hop(ewe, 0.4, 0.09, { after: 0.1 }), act.hop(ewe, 0.4, 0.07, { after: 0.62 }), act.burst(fluff, 0.12));
  scene.spot("Turn on the rain", [TANK[0], 0.45, TANK[2] + 0.2], 0.34, act.spin(tap, 1.3, 2), act.burst(pour, 0.6));
  scene.spot("Grate some snow", [ICE[0], 0.28, ICE[2] + 0.06], 0.27, act.spin(crank, 3.2, -5), act.burst(flakes, 0.25));
  scene.spot("Roll out a rainbow", [PRESS[0], 0.36, PRESS[2] + 0.08], 0.3, act.burst(bow));
  scene.spot("Beat the thunder drum", [DRUM[0], DRUM[1] + 0.1, DRUM[2] + 0.08], 0.36, ...[0, 0.75, 1.5].flatMap((after) => [act.hop(mallet, 0.62, 0, { turn: -0.75, after }), act.hop(drum, 0.3, 0.025, { after: after + 0.6 })]), act.burst(boom, 0.58), act.burst(boom, 2.08));
  scene.spot("Shake out the fog", [(LA[0] + LB[0]) / 2, 0.42, (LA[2] + LB[2]) / 2], 0.32, act.swing(sheets, 2.6, { turn: 0.75 }), act.burst(mist, 0.3));
  scene.spot("Start the wind machine", FAN, 0.32, act.spin(blades, 3.4, 6), act.burst(gust, 0.25), act.swing(sheets, 3, { turn: 0.6, after: 0.4 }));
  scene.spot("Polish the sun", SUN, 0.42, act.swing(polisher, 2.6, { turn: 0.2 }), act.spin(sun, 2.8, 1), act.hop(sun, 0.5, 0.05, { after: 2.8 }));
  scene.spot("Send the postman's cloud away", { who: post, at: [POST[0], POST[1] + 0.25, POST[2]] }, 0.4, act.go({ who: post }, 9, { move: [1.6, 1.9, -4.2] }));
  scene.spot("Switch the lamps in the hall", [-0.3, 0.6, FRONT], 0.4, act.lamps(0));
  return scene;
}
