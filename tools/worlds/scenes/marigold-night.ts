import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, lathe, leaning, person, spelt } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { both, box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";
import { flies } from "../wings";

/** How high the terrace lies with the chapel, the altar and the house on it. */
const UP = 0.36;
const STAIRS = { half: 0.74, from: -0.34, steps: 4, run: 0.14 };
const floor = (x: number, z: number): number => (z < STAIRS.from ? UP : Math.abs(x) > STAIRS.half ? 0 : Math.max(0, UP * (1 - (Math.floor((z - STAIRS.from) / STAIRS.run) + 1) / STAIRS.steps)));
/** An opening with a round top, `h` high up to where the arch begins. */
const arched = (x: number, y: number, z: number, w: number, h: number, deep: number): Shape => together(box(x, y + h / 2, z, w, h / 2, deep), tipped(cylinder(x, y + h, z, w, deep), [x, y + h, z], [1, 0, 0], Math.PI / 2));

export function marigoldNight(): Scene {
  const scene = new Scene("marigold-night", "Night of the marigolds", { rock: "#A08EB4", grass: "#7BA850", wall: "#F2BC5E", roof: "#D86844", wood: "#8E5F48", water: "#34B6B4", light: "#FFC74C", pine: "#3E7D56", cloth: "#F47C20", bloom: "#EC4A97", metal: "#8D78D2", snow: "#FFF5E4" });
  scene.about = "A village square on the one night a year when the whole family meets again. Petals and candles light the way home.";
  scene.words = "day of the dead dia de los muertos mexico mexican skeletons sugar skull catrina altar ofrenda candles petals mariachi band trumpet pinata butterflies monarch chapel fiesta party fireworks dog festival";
  scene.view = { yaw: 0.3, pitch: 0.3, distance: 18, target: [0, 0.72, 0] };
  scene.headroom = 0.42;
  scene.light = "night";
  scene.key = [-0.5, 0.7, 0.55];
  scene.lampColour = "#FFC98A";
  scene.sky = skyLike("pack-hyprland-neon", { stops: ["#160B33", "#2A1156", "#5A1F7E", "#B23A86", "#F08A6A"], loop: 40 });
  const kit = new Kit(scene, 1102);
  const [stone, soil, ochre, white, roof, wood, dark, iron, bone, black, orange, gold, pink, purple, blue, leaf, brown, tan, hot, flame, lit, brass, petal, grey] = [
    kit.mat("stone", { gain: 0.96, glow: 0.2 }), kit.mat("soil", { glow: 0.2 }), kit.mat("wall", { glow: 0.3 }), kit.mat("white", { glow: 0.5 }), kit.mat("roof", { glow: 0.34 }), kit.mat("wood", { glow: 0.3 }), kit.mat("dark", { glow: 0.24 }), kit.mat("iron", { glow: 0.3 }),
    kit.mat("bone", { surface: "snow", gain: 1, glow: 0.8 }), kit.mat("black"), kit.mat("cloth", { glow: 0.6 }), kit.mat("marigold", { surface: "light", gain: 0.88, glow: 0.56 }), kit.mat("bloom", { glow: 0.42 }), kit.mat("purple", { surface: "metal", gain: 0.94, glow: 0.44 }), kit.mat("turquoise", { surface: "water", gain: 1.16, glow: 0.42 }), kit.mat("leaf", { gain: 0.86, glow: 0.3 }),
    kit.mat("brown", { surface: "wood", gain: 1.36, glow: 0.7 }), kit.mat("tan", { surface: "wall", gain: 0.82, glow: 0.62 }), kit.mat("fire", { surface: "cloth", gain: 1.26, glow: 1 }), kit.mat("ember"), kit.mat("window", { surface: "light", gain: 0.84, glow: 0.8 }), kit.mat("brass", { glow: 0.4 }), kit.mat("petal", { surface: "light", gain: 0.74, glow: 0.36 }), kit.mat("grey", { surface: "snow", gain: 0.72, glow: 0.5 }),
  ];

  // ── the square, its steps and the terrace ──
  const steps = Array.from({ length: STAIRS.steps - 1 }, (_, i) => {
    const [top, front] = [UP * (1 - (i + 1) / STAIRS.steps), STAIRS.from + (i + 1) * STAIRS.run];
    return box(0, top / 2 - 0.02, (front + STAIRS.from) / 2, STAIRS.half, top / 2 + 0.02, (front - STAIRS.from) / 2 + 0.02, 0.008);
  });
  scene.add(together(box(0, -0.07, 0.02, 2.74, 0.07, 2.08, 0.02), box(0, UP / 2 - 0.02, (STAIRS.from - 2.06) / 2, 2.72, UP / 2 + 0.02, (STAIRS.from + 2.06) / 2, 0.012), ...steps), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: stone, tone: (y < 0.02 && z > 0.3 && Math.abs(fract(x / 0.42) - 0.5) > 0.47 ? 0.84 : 0.98) + 0.14 * noise(x * 2.1, 0, z * 2.1) + 0.08 * noise(x * 8, 1, z * 8) };
    if (nz > 0.5 && Math.abs(x) > STAIRS.half && y > 0.02) {
      if (Math.abs(y - 0.19) > 0.1) return { mat: white, tone: 0.95 };
      return Math.abs(fract(x / 0.36) - 0.5) * 0.36 + Math.abs(y - 0.19) < 0.066 ? { mat: orange, tone: 1 } : { mat: blue, tone: 0.88 };
    }
    return { mat: stone, tone: 0.8 };
  });
  scene.add(uneven(together(box(0, -0.3, 0.02, 2.64, 0.2, 2.0, 0.12), ellipsoid(-0.9, -0.5, -0.1, 1.5, 0.3, 1.5), ellipsoid(1.1, -0.48, 0.1, 1.3, 0.24, 1.5)), 0.07, 2.8, 3), (x, y, z) => (noise(x * 3, y * 4, z * 3) > 0.44 ? { mat: stone, tone: 0.72 } : { mat: soil, tone: 0.95 + 0.3 * noise(x * 5, y * 7, z * 5) }));

  // ── marigolds, and the path they make ──
  for (let i = 0; i < 1700; i++) {
    const z = kit.between(-0.92, 2.04);
    const x = (kit.rnd() + kit.rnd() - 1) * 0.4;
    scene.disc({ at: [x, floor(x, z) + kit.between(0.01, 0.024), z], faces: [kit.between(-0.3, 0.3), 1, kit.between(-0.2, 0.4)], r: kit.between(0.023, 0.04), mat: i % 3 ? orange : petal, tone: kit.between(0.84, 1.1) });
  }
  const bloomPaint = (one: number, other: number) => (x: number, y: number, z: number) => ({ mat: noise(x * 7, y * 7, z * 7) > 0 ? one : other, tone: 0.96 + 0.3 * noise(x * 26, y * 26, z * 26) });
  /** Marigolds in a bunch, `r` wide. */
  const bunch = (r: number, count: number): Thing => new Thing().add(ellipsoid(0, r * 0.35, 0, r * 0.95, r * 0.6, r * 0.95), leaf)
    .add(uneven(together(...Array.from({ length: count }, (_, i) => {
      const [a, up] = [i * 2.39996, 1 - (i + 0.5) / count];
      const out = Math.sqrt(1 - up * up);
      return sphere(Math.cos(a) * r * out, r * (0.35 + 0.72 * up), Math.sin(a) * r * out, r * 0.36);
    })), 0.008, 40, 5), bloomPaint(orange, gold));
  const pot = (r: number, count = 11): Thing => new Thing().add(lathe([0, 0, 0], [[0, r * 0.62], [r * 1.05, r * 0.92], [r * 1.06, r * 1.06], [r * 1.3, r * 1.06]]), (_x, y) => (y > r * 1.05 ? { mat: roof, tone: 1.15 } : Math.abs(y - r * 0.55) < r * 0.14 ? blue : roof)).with(bunch(r * 1.05, count), [0, r * 1.2, 0]);
  for (const [x, z, r] of [[-0.98, -0.47, 0.105], [0.98, -0.47, 0.105], [-1.28, 0.02, 0.125], [0.92, -0.08, 0.1], [2.5, -0.48, 0.12], [2.48, 0.1, 0.14]]) scene.put(pot(r), [x, floor(x, z), z]);

  // ── candles ──
  const candle = (x: number, y: number, z: number, h: number, o: { reach?: number; halo?: number } = {}) => {
    scene.add(cylinder(x, y + h / 2, z, 0.026, h / 2, 0.006), { mat: [white, pink, white, purple][Math.floor(fract(x * 5.3 + z * 7.1) * 4)], tone: 1 });
    for (let k = 0; k < 8; k++) scene.disc({ at: [x, y + h + 0.016 + k * 0.011, z + 0.004], faces: [0, 0.3, 1], r: 0.032 - 0.0042 * Math.abs(k - 1.5), mat: hot, light: [1, 1, 0, 1] });
    for (let k = 0; k < 4; k++) scene.disc({ at: [x, y + h + 0.016 + k * 0.011, z + 0.012], faces: [0, 0.3, 1], r: 0.0185 - 0.003 * k, mat: flame, light: [1, 1, 0, 1] });
    scene.lamp([x, y + h + 0.1, z + 0.05], { reach: o.reach ?? 0.85, power: 0.9, halo: o.halo ?? 0, group: 1 });
  };
  for (const s of [-1, 1]) {
    for (const [z, h] of [[1.9, 0.1], [1.5, 0.14], [1.1, 0.09], [0.7, 0.13], [0.34, 0.1]]) candle(s * (0.46 + 0.03 * Math.sin(z * 9)), 0, z, h, { reach: 1, halo: z === 1.1 ? 0.5 : 0 });
    for (let i = 0; i < 3; i++) candle(s * 0.63, floor(0, STAIRS.from + (i + 0.5) * STAIRS.run), STAIRS.from + (i + 0.5) * STAIRS.run, [0.12, 0.08, 0.13][i]);
  }

  // ── the altar ──
  const TIERS = { wide: 0.72, front: -1.0, run: 0.17, rise: 0.165, back: -1.78 };
  const cloths = [pink, orange, purple, blue];
  const tier = (i: number): Vec3 => [0, UP + TIERS.rise * (i + 1), TIERS.front - i * TIERS.run];
  cloths.forEach((cloth, i) => {
    const [, top, front] = tier(i);
    const wide = TIERS.wide - i * 0.07;
    scene.add(box(0, (UP + top) / 2, (front + TIERS.back) / 2, wide, (top - UP) / 2, (front - TIERS.back) / 2, 0.012), (x, y, _z, _nx, ny) => (ny < 0.5 && top - y < 0.022 + 0.022 * Math.abs(Math.sin(x * 16)) ? { mat: white, tone: 0.98 } : { mat: cloth, tone: ny > 0.5 ? 0.9 : 1 }));
  });
  const ARCH = { r: 0.84, y: UP + 0.72, z: -1.36 };
  const round = (a: number): Vec3 => [Math.cos(a) * ARCH.r, ARCH.y + Math.sin(a) * ARCH.r * 0.9, ARCH.z];
  scene.add(uneven(together(...Array.from({ length: 27 }, (_, i) => sphere(...round((Math.PI * i) / 26), i % 2 ? 0.075 : 0.088)), ...[-1, 1].flatMap((s) => Array.from({ length: 6 }, (_, k) => sphere(s * (ARCH.r + 0.012 * (k % 2)), UP + 0.06 + k * 0.12, ARCH.z, k % 2 ? 0.074 : 0.086)))), 0.01, 34, 9), bloomPaint(orange, gold));
  scene.add(together(...[0.2, 0.36, 0.5, 0.64, 0.8].map((u) => { const [x, y, z] = round(Math.PI * u); return sphere(x, y, z + 0.055, 0.06); })), pink);
  for (const [i, xs] of [[0, [-0.6, -0.34, 0.34, 0.6]], [1, [-0.54, 0.54]], [2, [-0.46, -0.24, 0.24, 0.46]], [3, [-0.29, 0.29]]] as const) for (const [k, x] of xs.entries()) candle(x, tier(i)[1], tier(i)[2] - 0.07, [0.1, 0.075, 0.12][(i + k) % 3], { reach: 1.1, halo: i === 2 && Math.abs(x) > 0.4 ? 0.55 : 0 });
  // Bread, oranges, a jug of water and small skulls made of sugar.
  const onTier = (thing: Thing, i: number, x: number, size = 1) => scene.put(thing, [x, tier(i)[1], tier(i)[2] - 0.075], { size });
  const bun = (): Thing => new Thing().add(ellipsoid(0, 0.035, 0, 0.066, 0.045, 0.06), { mat: brown, tone: 1.05 }).add(together(capsule([-0.045, 0.066, 0.02], [0.045, 0.066, -0.02], 0.012), capsule([-0.03, 0.066, -0.03], [0.03, 0.066, 0.03], 0.012), sphere(0, 0.083, 0, 0.017)), { mat: white, tone: 0.96 });
  const sugar = (dots: number): Thing => {
    const t = new Thing().add(melted(0.012, sphere(0, 0.075, 0, 0.062), box(0, 0.026, 0.02, 0.034, 0.022, 0.03, 0.01)), bone);
    for (const s of [-1, 1]) t.disc({ at: [s * 0.027, 0.08, 0.058], faces: [s * 0.4, 0.1, 1], r: 0.0185, mat: black });
    return t.disc({ at: [0, 0.115, 0.05], faces: [0, 0.6, 1], r: 0.013, mat: dots }).disc({ at: [0, 0.055, 0.063], faces: [0, 0, 1], r: 0.008, mat: black });
  };
  for (const [i, x] of [[0, -0.14], [0, 0.1], [1, 0.36]]) onTier(bun(), i, x, 1.05);
  for (const [i, x, dots] of [[1, -0.34, blue], [1, -0.17, pink], [1, 0.02, purple], [1, 0.19, orange]]) onTier(sugar(dots), i, x);
  onTier(new Thing().add(together(sphere(-0.05, 0.045, 0, 0.045), sphere(0.05, 0.045, 0.01, 0.045), sphere(0, 0.045, -0.04, 0.045), sphere(0, 0.11, 0, 0.043)), orange), 0, -0.47);
  onTier(new Thing().add(lathe([0, 0, 0], [[0, 0.04], [0.05, 0.062], [0.1, 0.03], [0.14, 0.038]]), blue).add(tipped(ring(0.052, 0.08, 0, 0.03, 0.009), [0.052, 0.08, 0], [1, 0, 0], Math.PI / 2), blue), 0, 0.47);

  // ── great-grandfather, who lifts his hat ──
  const FRAME: Vec3 = [0, tier(3)[1], tier(3)[2] - 0.1];
  scene.add(box(FRAME[0], FRAME[1] + 0.31, FRAME[2], 0.25, 0.31, 0.024, 0.012), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(x - FRAME[0]) < 0.2 && Math.abs(y - FRAME[1] - 0.31) < 0.26 ? { mat: blue, tone: 0.8 } : brass));
  const portrait = (dx: number, dy: number, dz: number): Vec3 => [FRAME[0] + dx, FRAME[1] + dy, FRAME[2] + 0.024 + dz];
  scene.add(melted(0.02, ellipsoid(...portrait(0, 0.1, 0), 0.155, 0.085, 0.04), ellipsoid(...portrait(0, 0.16, 0), 0.06, 0.06, 0.036)), (x, y) => (Math.abs(x - FRAME[0]) < 0.034 && y > FRAME[1] + 0.06 ? white : { mat: dark, tone: 1 }), { shadow: false });
  scene.add(ellipsoid(...portrait(0, 0.3, 0), 0.105, 0.118, 0.046), (_x, y) => (y > FRAME[1] + 0.36 ? { mat: grey, tone: 1 } : brown), { shadow: false });
  for (const s of [-1, 1]) {
    scene.disc({ at: portrait(s * 0.038, 0.318, 0.05), faces: [s * 0.2, 0, 1], r: 0.0155, mat: black, light: [1, 1, 0, 0] });
    for (let k = 0; k < 4; k++) scene.disc({ at: portrait(s * (0.012 + k * 0.016), 0.262 - 0.0035 * k * k + 0.004 * k, 0.05 - 0.004 * k), faces: [s * 0.2, 0, 1], r: 0.0175 - 0.002 * k, mat: white, light: [1, 1, 0, 0] });
  }
  const greeting = scene.part({ pivot: portrait(0.1, 0.39, 0.03), axis: [0, 0, 1], near: { reach: 0.3, at: portrait(0, 0.31, 0), move: [0.02, 0.08, 0], turn: -0.3, stays: 0.8 } });
  scene.add(together(ellipsoid(...portrait(0, 0.392, 0.02), 0.165, 0.022, 0.05), ellipsoid(...portrait(0, 0.44, 0.012), 0.085, 0.06, 0.044)), (_x, y) => (Math.abs(y - FRAME[1] - 0.418) < 0.014 ? orange : { mat: black, tone: 1.3 }), { part: greeting, shadow: false });
  for (const s of [-1, 1]) scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.045], [0.06, 0.062], [0.13, 0.036], [0.15, 0.046]]), pink).with(bunch(0.085, 9), [0, 0.17, 0]), [s * 0.39, tier(3)[1], FRAME[2] + 0.02]);

  // ── the chapel ──
  const [NAVE, TOWER, BACK, FACE]: [number, number, number, number] = [-1.7, -2.3, -1.92, -1.0];
  const DOOR = { x: NAVE, w: 0.165, h: 0.4 };
  const gableTop = (x: number) => UP + 1.04 + 0.27 * Math.max(0, 1 - ((x - NAVE) / 0.26) ** 2) ** 0.5;
  const nave = shape((x, y, z) => Math.max(Math.abs(x - NAVE) - 0.4, Math.abs(z - (BACK + FACE) / 2) - (FACE - BACK) / 2, UP - 0.02 - y, (y - (z > FACE - 0.12 ? gableTop(x) : UP + 1.0)) * 0.7), [NAVE, UP + 0.65, (BACK + FACE) / 2], 0.95);
  const trimmed = (x: number, y: number, edge: number): Paint => (y < UP + 0.1 ? { mat: blue, tone: 0.9 } : edge < 0.045 ? { mat: white, tone: 0.98 } : { mat: ochre, tone: 0.96 + 0.1 * noise(x * 3, y * 3, 2) });
  const doorway = arched(DOOR.x, UP, FACE, DOOR.w, DOOR.h, 0.2);
  scene.add(without(nave, doorway, box(NAVE, UP + 0.4, (BACK + FACE) / 2, 0.32, 0.4, (FACE - BACK) / 2 - 0.08)), (x, y, z, _nx, _ny, nz) => {
    if (z < FACE - 0.03 && Math.abs(x - NAVE) < 0.34 && y < UP + 0.82 && z > BACK + 0.04) return { mat: lit, tone: 0.72 };
    if (nz < 0.5) return trimmed(x, y, 1);
    const rose = Math.hypot(x - NAVE, y - UP - 0.86);
    if (rose < 0.085) return { mat: Math.abs(Math.sin(Math.atan2(y - UP - 0.86, x - NAVE) * 3)) < 0.25 || rose < 0.02 ? iron : lit, tone: 1 };
    const frame = Math.max(Math.abs(x - DOOR.x) - DOOR.w, y > UP + DOOR.h ? Math.hypot(x - DOOR.x, y - UP - DOOR.h) - DOOR.w : -1);
    return trimmed(x, y, Math.min(gableTop(x) - y, 0.4 - Math.abs(x - NAVE), Math.abs(rose - 0.1), frame < 0 ? 1 : frame));
  });
  scene.add(ellipsoid(NAVE, UP + 1.02, -1.5, 0.34, 0.4, 0.34), (x, _y, z) => ({ mat: Math.abs(Math.sin(Math.atan2(z + 1.5, x - NAVE) * 4)) < 0.16 ? white : blue, tone: 0.98 }));
  scene.add(together(cylinder(NAVE, UP + 1.45, -1.5, 0.05, 0.05), cone(NAVE, UP + 1.53, -1.5, 0.055, 0.004, 0.04)), white);
  const cross = (x: number, y: number, z: number) => scene.add(together(pole([x, y, z], [x, y + 0.15, z], 0.012), pole([x - 0.045, y + 0.105, z], [x + 0.045, y + 0.105, z], 0.012)), brass);
  const BELFRY: Vec3 = [TOWER, UP + 1.2, FACE - 0.2];
  scene.add(without(box(TOWER, UP + 0.78, BELFRY[2], 0.22, 0.8, 0.2, 0.012), arched(TOWER, BELFRY[1] - 0.04, BELFRY[2], 0.15, 0.18, 0.3), box(TOWER, BELFRY[1] + 0.09, BELFRY[2], 0.3, 0.13, 0.12)), (x, y, z) => (z < FACE - 0.03 && y > BELFRY[1] - 0.05 && Math.abs(x - TOWER) < 0.19 ? { mat: dark, tone: 0.7 } : y > UP + 1.09 ? { mat: white, tone: 0.98 } : trimmed(x, y, 0.22 - Math.abs(x - TOWER))));
  scene.add(ellipsoid(TOWER, UP + 1.57, BELFRY[2], 0.2, 0.21, 0.19), (x, _y, z) => ({ mat: Math.abs(Math.sin(Math.atan2(z - BELFRY[2], x - TOWER) * 3)) < 0.18 ? white : blue, tone: 0.98 }));
  cross(TOWER, UP + 1.76, BELFRY[2]);
  const HUNG: Vec3 = [TOWER, BELFRY[1] + 0.22, BELFRY[2]];
  const bell = scene.part({ pivot: HUNG, axis: [0, 0, 1], near: { reach: 0.3, at: [HUNG[0], HUNG[1] - 0.1, HUNG[2]], wakes: true }, swing: 0.32, beats: 7 });
  scene.add(together(lathe([HUNG[0], HUNG[1] - 0.22, HUNG[2]], [[0, 0.115], [0.03, 0.095], [0.12, 0.066], [0.18, 0.036]]), sphere(HUNG[0], HUNG[1] - 0.235, HUNG[2], 0.028)), { mat: gold, tone: 0.95 }, { part: bell });
  scene.lamp([NAVE, UP + 0.45, FACE - 0.34], { reach: 1, power: 1.5, halo: 0 });
  const singer = (robe: number): Thing => new Thing().add(cone(0, 0.15, 0, 0.09, 0.05, 0.15), (_x, y) => (y > 0.24 ? white : { mat: robe, tone: 1 })).add(together(capsule([-0.055, 0.27, 0], [-0.03, 0.2, 0.09], 0.02), capsule([0.055, 0.27, 0], [0.03, 0.2, 0.09], 0.02)), robe).add(box(0, 0.215, 0.105, 0.05, 0.034, 0.008, 0.004), white)
    .add(sphere(0, 0.365, 0, 0.074), bone).disc({ at: [-0.03, 0.375, 0.068], faces: [-0.4, 0, 1], r: 0.021, mat: black }).disc({ at: [0.03, 0.375, 0.068], faces: [0.4, 0, 1], r: 0.021, mat: black }).disc({ at: [0, 0.327, 0.066], faces: [0, 0, 1], r: 0.0165, mat: black });
  scene.put(singer(purple), [NAVE - 0.08, UP, FACE - 0.3], { yaw: 0.35 });
  scene.put(singer(pink), [NAVE + 0.09, UP, FACE - 0.24], { yaw: 0.2, size: 0.92 });
  const HINGE: Vec3 = [DOOR.x - DOOR.w, UP + 0.28, FACE - 0.004];
  const door = scene.part({ pivot: HINGE, axis: [0, 1, 0], near: { reach: 0.28, at: [DOOR.x, UP + 0.28, FACE], turn: -0.6, stays: 1 } });
  scene.add(both(arched(DOOR.x, UP + 0.006, FACE - 0.02, DOOR.w - 0.006, DOOR.h, 0.018), box(DOOR.x, UP + 0.3, FACE - 0.02, 0.2, 0.32, 0.03)), (x, y) => (Math.hypot(x - DOOR.x - 0.11, y - UP - 0.27) < 0.022 ? brass : { mat: wood, tone: fract((x - DOOR.x) / 0.07 + 0.5) < 0.18 ? 0.72 : 1.08 }), { part: door });

  // ── the house, with a beam for the piñata ──
  const [HOUSE, WALL, TOP]: [number, number, number] = [1.86, -1.12, 1.3];
  const wide = 0.76;
  const windows = [[2.0, 0.92], [2.4, 0.92], [2.24, 0.36]];
  scene.add(together(box(HOUSE, UP + TOP / 2, WALL - 0.4, wide, TOP / 2, 0.4, 0.012), box(HOUSE, UP + TOP + 0.035, WALL - 0.05, wide + 0.03, 0.035, 0.06, 0.01)), (x, y, _z, _nx, _ny, nz) => {
    const h = y - UP;
    if (h > TOP || h < 0.09) return { mat: white, tone: 0.98 };
    if (nz > 0.5) {
      for (const [wx, wy] of windows) {
        const [u, v] = [x - wx, h - wy];
        const tall = 0.13;
        if (Math.abs(u) < 0.078 && Math.abs(v) < tall) return lit;
        if (Math.abs(u) < 0.105 && Math.abs(v) < tall + 0.027) return { mat: white, tone: 1 };
        if (Math.abs(u) < 0.17 && Math.abs(v) < tall + 0.01) return { mat: blue, tone: fract(v / 0.045) < 0.4 ? 0.74 : 0.98 };
      }
      const [u, arch] = [x - 1.46, h > 0.42 ? Math.hypot(x - 1.46, h - 0.42) : Math.abs(x - 1.46)];
      if (arch < 0.135) return { mat: blue, tone: Math.abs(fract(u / 0.09 + 0.5) - 0.5) > 0.42 || Math.abs(h - 0.28) < 0.012 ? 0.66 : 0.95 };
      if (arch < 0.17) return { mat: white, tone: 1 };
    }
    return { mat: pink, tone: 0.9 + 0.1 * noise(x * 3, y * 3, 5) };
  });
  for (const [x, y] of windows) scene.put(new Thing().add(box(0, 0, 0, 0.12, 0.028, 0.04, 0.008), { mat: roof, tone: 1.1 }).add(uneven(together(...[-0.085, -0.03, 0.03, 0.085].map((dx) => sphere(dx, 0.045, 0.006, 0.038))), 0.008, 40, 5), y > 0.5 ? bloomPaint(orange, gold) : bloomPaint(orange, purple)), [x, UP + y - 0.18, WALL + 0.045]);
  for (const [x, y] of windows) for (let k = 0; k < 17; k++) scene.disc({ at: [x, UP + y - 0.125 + k * 0.0155, WALL + 0.006], faces: [0, 0, 1], r: 0.0105, mat: wood, tone: 0.8 });
  scene.lamp([2.02, UP + 0.72, WALL + 0.34], { reach: 1.7, power: 1, halo: 0 });
  const BEAM: Vec3 = [1.74, UP + 1.19, -0.5];
  scene.add(pole([BEAM[0], BEAM[1], WALL - 0.05], [BEAM[0], BEAM[1], BEAM[2] - 0.05], 0.026), { mat: wood, tone: 1.1 });
  const star = scene.part({ pivot: BEAM, axis: [0, 0, 1], swing: 0.07, beats: 6, near: { reach: 0.34, at: [BEAM[0], BEAM[1] - 0.38, BEAM[2]], turn: 0.4 } });
  const STAR: Vec3 = [BEAM[0], BEAM[1] - 0.38, BEAM[2]];
  scene.add(pole([STAR[0], STAR[1], STAR[2]], BEAM, 0.0085), white, { part: star });
  const rays: Vec3[] = [[0, 1, 0], [0.95, 0.31, 0], [0.59, -0.81, 0], [-0.59, -0.81, 0], [-0.95, 0.31, 0]];
  const papers = [pink, blue, gold, purple, orange, leaf];
  scene.add(sphere(...STAR, 0.125), (_x, y) => (Math.abs(y - STAR[1]) < 0.03 ? white : pink), { part: star });
  rays.forEach((way, i) => {
    const l = Math.hypot(...way);
    const tip = STAR.map((v, k) => v + (way[k] / l) * 0.29) as Vec3;
    scene.add(pole(STAR.map((v, k) => v + (way[k] / l) * 0.08) as Vec3, tip, 0.078, 0.014), (x, y, z) => (Math.hypot(x - STAR[0], y - STAR[1], z - STAR[2]) > 0.235 ? white : { mat: [gold, blue, orange, blue, orange][i], tone: 1 }), { part: star });
    if (i) for (let k = 0; k < 5; k++) scene.disc({ at: [tip[0] + (k % 2 ? 0.01 : -0.01), tip[1] - 0.012 - k * 0.016, tip[2] + 0.006], faces: [0, 0.2, 1], r: 0.0165, mat: [gold, pink, purple, pink, purple][i], part: star });
  });
  const sweets = scene.burst({ at: STAR, count: 110, mat: [pink, blue, gold, white, orange, purple], r: 0.027, speed: 0.95, gravity: 1.9, seconds: 1.7, spread: 0.95, wide: 0.07, light: [1, 0.9, 0.2, 0] });
  // Children, one of them blindfolded.
  const child = (coat: number, legs: number, skin: number, o: { wave?: boolean; plaits?: boolean } = {}): Thing => {
    const t = person(kit, { coat, legs, skin, hat: "none", wave: o.wave }).add(melted(0.02, ellipsoid(0, 0.398, -0.012, 0.065, 0.045, 0.062), sphere(0, 0.375, -0.04, 0.04)), { mat: black, tone: 1.1 });
    if (o.plaits) t.add(together(capsule([-0.062, 0.37, -0.02], [-0.082, 0.27, 0.005], 0.017), capsule([0.062, 0.37, -0.02], [0.082, 0.27, 0.005], 0.017)), { mat: black, tone: 1.1 });
    for (const s of [-1, 1]) t.disc({ at: [s * 0.022, 0.372, 0.061], faces: [s * 0.3, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] });
    return t;
  };
  const HITTER: Vec3 = [1.32, UP, -0.52];
  const hitter = scene.part({ pivot: HITTER, axis: [0, 1, 0], swing: 0.12, beats: 4 });
  scene.put(child(gold, purple, brown).add(ring(0, 0.374, 0.004, 0.056, 0.0135), white).add(pole([0.1, 0.17, 0.03], [0.24, 0.42, 0.1], 0.0145), { mat: wood, tone: 1.3 }), HITTER, { yaw: 0.65, size: 1.06, part: hitter });
  const cheer = scene.part({ pivot: [2.2, UP, -0.5], near: { reach: 0.42, at: [2.2, UP + 0.3, -0.62], move: [0, 0.09, 0] } });
  scene.put(child(white, blue, tan, { wave: true, plaits: true }), [2.12, UP, -0.6], { yaw: -0.35, size: 1, part: cheer });
  scene.put(child(orange, dark, brown, { wave: true }), [2.44, UP, -0.72], { yaw: -0.5, size: 0.86, part: cheer });

  // ── those who came back for the night ──
  /** Somebody made of bones and dressed for the party, 0.48 tall without a hat. */
  const dressed = (coat: number, trim: number, hands: [Vec3, Vec3], o: { gown?: boolean; hat?: Thing; eyes?: number } = {}): Thing => {
    const t = new Thing();
    if (o.gown) t.add(cone(0, 0.13, 0, 0.165, 0.05, 0.13), (x, y, z) => ({ mat: fract((y + 0.012 * Math.sin(Math.atan2(z, x) * 9)) / 0.082) < 0.34 ? trim : coat, tone: 1 + 0.1 * Math.sin(Math.atan2(z, x) * 9) }));
    else t.add(together(...[-1, 1].map((s) => capsule([s * 0.038, 0.03, 0], [s * 0.032, 0.17, 0], 0.029))), (x, y) => (Math.abs(x) > 0.05 && fract(y / 0.045) < 0.5 ? trim : { mat: coat, tone: 1.25 })).add(together(...[-1, 1].map((s) => ellipsoid(s * 0.04, 0.02, 0.022, 0.028, 0.022, 0.046))), { mat: black, tone: 1.2 });
    t.add(melted(0.03, cone(0, 0.24, 0, 0.068, 0.045, 0.07), sphere(0, 0.3, 0, 0.044)), (x, y, z) => (z > 0.01 && !o.gown && Math.abs(x) < 0.02 ? bone : z > 0.01 && Math.abs(x) < 0.045 && Math.abs(y - 0.315) < 0.016 ? trim : { mat: coat, tone: 1.25 }));
    hands.forEach((hand, i) => {
      const s = i ? 1 : -1;
      const elbow: Vec3 = [(s * 0.062 + hand[0]) / 2 + s * 0.045, (0.3 + hand[1]) / 2 - 0.04, hand[2] / 2];
      t.add(together(capsule([s * 0.062, 0.298, 0], elbow, 0.021), capsule(elbow, hand, 0.019)), { mat: coat, tone: 1.25 }).add(sphere(...hand, 0.0245), bone);
    });
    t.add(melted(0.014, sphere(0, 0.4, 0, 0.084), box(0, 0.336, 0.03, 0.044, 0.024, 0.036, 0.012)), bone);
    for (const s of [-1, 1]) t.disc({ at: [s * 0.036, 0.406, 0.0745], faces: [s * 0.42, 0.08, 0.9], r: 0.0335, mat: o.eyes ?? orange, light: [1, 1, 0, 0] }).disc({ at: [s * 0.0365, 0.406, 0.0785], faces: [s * 0.42, 0.08, 0.9], r: 0.0225, mat: black, light: [1, 1, 0, 0] });
    for (const x of [-0.022, -0.0075, 0.0075, 0.022]) t.disc({ at: [x, 0.336, 0.0675], faces: [0, 0, 1], r: 0.0058, mat: black, light: [1, 1, 0, 0] });
    t.disc({ at: [0, 0.378, 0.082], faces: [0, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] }).disc({ at: [0, 0.455, 0.064], faces: [0, 0.6, 1], r: 0.0165, mat: pink, light: [1, 1, 0, 0] });
    return o.hat ? t.with(leaning(o.hat, [1, 0, 0], -0.34), [0, 0.458, -0.02]) : t;
  };
  const broad = (mat: number, trim: number): Thing => new Thing().add(together(lathe([0, 0, 0], [[-0.014, 0.05], [0, 0.15], [0.016, 0.178], [0.034, 0.186]]), melted(0.02, cone(0, 0.08, 0, 0.076, 0.046, 0.07), sphere(0, 0.145, 0, 0.036))), (x, y, z) => ((flat(x, z) > 0.155 && fract(Math.atan2(z, x) * 2.87) < 0.62) || Math.abs(y - 0.055) < 0.014 ? trim : { mat, tone: 1.2 }));
  const [STAGE, HIGH]: [Vec3, number] = [[1.6, 0, 0.66], 0.13];
  scene.add(box(STAGE[0], HIGH / 2, STAGE[2], 0.76, HIGH / 2, 0.36, 0.012), (x, y, _z, _nx, ny, nz) => (ny > 0.5 ? { mat: wood, tone: fract(x / 0.15) < 0.12 ? 0.84 : 1.14 } : nz > 0.5 && y > 0.075 - 0.03 * Math.abs(Math.sin((x - STAGE[0]) * 12.4)) ? gold : { mat: purple, tone: 0.9 }));
  const beat = [0, 1].map((i) => scene.part({ pivot: [STAGE[0], HIGH, STAGE[2]], axis: [0, 0, 1], swing: 0.035, move: [0, 0.012, 0], beats: 10, start: i * 0.05 }));
  const HORN: Vec3 = [1.1, HIGH, 0.72];
  scene.put(dressed(black, brass, [[-0.03, 0.345, 0.15], [0.03, 0.335, 0.17]], { hat: broad(pink, gold), eyes: blue }).add(together(pole([0, 0.34, 0.075], [0, 0.352, 0.3], 0.0125), pole([0, 0.35, 0.26], [0, 0.356, 0.34], 0.016, 0.055), tipped(ring(0, 0.318, 0.16, 0.028, 0.009), [0, 0.318, 0.16], [0, 0, 1], Math.PI / 2)), brass), HORN, { yaw: -0.25, size: 1.2, part: beat[0] });
  const guitar = leaning(new Thing().add(together(ellipsoid(-0.075, 0, 0, 0.1, 0.092, 0.045), ellipsoid(0.055, 0, 0, 0.072, 0.066, 0.043)), (x, y) => (flat(x - 0.01, y) < 0.03 ? black : flat(x - 0.01, y) < 0.044 ? gold : { mat: orange, tone: 0.92 })).add(pole([0.1, 0, 0.018], [0.31, 0, 0.018], 0.018), dark).add(box(0.335, 0, 0.018, 0.034, 0.026, 0.013, 0.006), dark), [0, 0, 1], 0.45);
  scene.put(dressed(black, bone, [[-0.07, 0.19, 0.14], [0.17, 0.27, 0.12]], { hat: broad(blue, bone), eyes: pink }).with(guitar, [0, 0.19, 0.105]), [1.62, HIGH, 0.6], { yaw: 0.08, size: 1.26, part: beat[1] });
  scene.put(dressed(black, gold, [[-0.06, 0.3, 0.17], [0.23, 0.275, 0.13]], { hat: broad(purple, orange), eyes: gold }).with(leaning(new Thing().add(together(ellipsoid(-0.03, 0, 0, 0.05, 0.042, 0.02), ellipsoid(0.035, 0, 0, 0.038, 0.034, 0.02)), { mat: roof, tone: 1.05 }).add(pole([0.05, 0, 0.004], [0.15, 0, 0.004], 0.011), dark), [0, 0, 1], -0.12), [0.1, 0.285, 0.092]).add(pole([-0.09, 0.24, 0.175], [0.1, 0.36, 0.125], 0.0085), { mat: wood, tone: 1.4 }), [2.13, HIGH, 0.72], { yaw: 0.1, size: 1.2, part: beat[0] });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.24, seconds: 4 }, [0, 1, 2, 3].flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [HORN[0] - 0.36 + k * 0.4 + i * 0.054, 1.08 + (k % 2) * 0.14 - j * 0.054, 0.86] as Vec3, faces: [k % 2 ? 0.5 : -0.5, 0.2, 0.2] as Vec3, r: 0.0375, mat: k % 2 ? gold : bone, start: [0, 0.55, 0.28, 0.8][k], light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));

  // ── the couple ──
  const COUPLE: Vec3 = [-1.06, 0, 0.8];
  const dance = scene.part({ pivot: COUPLE, turns: 1 });
  const flowers = new Thing().add(lathe([0, 0, 0], [[-0.012, 0.05], [0, 0.145], [0.022, 0.152]]), { mat: purple, tone: 1.1 }).add(ellipsoid(0, 0.04, 0, 0.074, 0.06, 0.074), { mat: purple, tone: 1.25 }).add(uneven(together(sphere(-0.06, 0.06, 0.075, 0.042), sphere(0.005, 0.066, 0.092, 0.047), sphere(0.066, 0.06, 0.07, 0.042)), 0.008, 40, 5), bloomPaint(orange, gold));
  for (let k = 0; k < 9; k++) flowers.disc({ at: [0.05 + k * 0.008, 0.08 + k * 0.021, -0.05 - k * 0.006], faces: [0.2, 0.2, 1], r: 0.03 - k * 0.001, mat: pink, tone: 1.1 });
  const tall = new Thing().add(together(cylinder(0, 0, 0, 0.104, 0.011, 0.006), cylinder(0, 0.075, 0, 0.064, 0.068, 0.012)), (_x, y) => (Math.abs(y - 0.03) < 0.016 ? orange : { mat: black, tone: 1.35 }));
  scene.put(new Thing()
    .with(dressed(pink, orange, [[-0.13, 0.3, 0.12], [0.15, 0.31, 0.09]], { gown: true, hat: flowers, eyes: blue }), [-0.14, 0, 0], 0.72)
    .with(dressed(black, bone, [[-0.15, 0.28, 0.09], [0.13, 0.33, 0.12]], { hat: tall, eyes: gold }), [0.14, 0, 0], -0.72), COUPLE, { yaw: 0.3, size: 1.32, part: dance });
  const swirl = burstOf(scene, { speed: 0.5, gravity: 0.1, seconds: 3.4 }, Array.from({ length: 84 }, (_, i) => {
    const a = i * 0.45;
    return { at: [COUPLE[0] + Math.cos(a) * 0.4, 0.05 + (i / 84) * 0.35, COUPLE[2] + Math.sin(a) * 0.4] as Vec3, faces: [Math.cos(a - 1.3), 0.9, Math.sin(a - 1.3)] as Vec3, r: 0.03, mat: i % 2 ? orange : gold, start: i / 100 };
  }));

  // ── a dog and its bone ──
  const DOG: Vec3 = [1.5, 0, 1.6];
  const dog = scene.part({ pivot: [DOG[0], 0.18, DOG[2]], axis: [0, 0, 1], swing: 0.04, beats: 8 });
  const hound = new Thing()
    .add(ellipsoid(0, 0.22, 0.02, 0.066, 0.07, 0.15), (_x, y, z) => (fract((z + 0.02) / 0.056) < 0.58 && y < 0.262 ? bone : y > 0.262 ? bone : black))
    .add(together(...[[-0.045, 0.12], [0.045, 0.12], [-0.045, -0.1], [0.045, -0.1]].flatMap(([x, z]) => [capsule([x, 0.2, z], [x * 1.15, 0.1, z - 0.012], 0.0205), capsule([x * 1.15, 0.1, z - 0.012], [x * 1.15, 0.022, z + 0.012], 0.019), sphere(x * 1.15, 0.02, z + 0.02, 0.026)]), capsule([0, 0.25, 0.14], [0, 0.32, 0.18], 0.03), capsule([0, 0.25, -0.12], [0.02, 0.34, -0.22], 0.017), capsule([0.02, 0.34, -0.22], [0.03, 0.42, -0.2], 0.014)), bone)
    .add(melted(0.02, sphere(0, 0.37, 0.2, 0.072), ellipsoid(0, 0.345, 0.29, 0.042, 0.034, 0.066)), bone)
    .add(together(tipped(ellipsoid(-0.072, 0.41, 0.18, 0.026, 0.045, 0.022), [-0.072, 0.41, 0.18], [0, 0, 1], 0.9), tipped(ellipsoid(0.072, 0.41, 0.18, 0.026, 0.045, 0.022), [0.072, 0.41, 0.18], [0, 0, 1], -0.9)), { mat: bone, tone: 0.9 })
    .add(ring(0, 0.3, 0.165, 0.045, 0.021), pink)
    .disc({ at: [0, 0.362, 0.352], faces: [0, 0.3, 1], r: 0.0165, mat: black, light: [1, 1, 0, 0] });
  for (const s of [-1, 1]) hound.disc({ at: [s * 0.034, 0.392, 0.262], faces: [s * 0.4, 0.35, 0.9], r: 0.028, mat: orange, light: [1, 1, 0, 0] }).disc({ at: [s * 0.0345, 0.394, 0.266], faces: [s * 0.4, 0.35, 0.9], r: 0.0185, mat: black, light: [1, 1, 0, 0] });
  scene.put(hound, DOG, { yaw: 0.95, size: 1.02, part: dog, looks: 0.9 });
  const SNACK: Vec3 = [2.1, 0.045, 1.72];
  const snack = scene.part({ pivot: SNACK, axis: [0, 0, 1], near: { reach: 0.2, move: [0, 0.05, 0], turn: 0.6 } });
  scene.put(new Thing().add(together(capsule([-0.075, 0, 0], [0.075, 0, 0], 0.02), ...[-1, 1].flatMap((s) => [sphere(s * 0.088, 0.017, 0.012, 0.028), sphere(s * 0.088, -0.012, -0.014, 0.028)])), bone), SNACK, { yaw: 0.4, size: 1.05, part: snack });

  // ── a child with a basket of petals ──
  const GIRL: Vec3 = [0.74, 0, 1.66];
  const girl = scene.part({ pivot: GIRL, axis: [0, 0, 1] });
  scene.put(child(purple, orange, brown, { wave: true, plaits: true }).add(cone(0, 0.12, 0, 0.115, 0.05, 0.08), { mat: purple, tone: 1.05 }).add(without(lathe([-0.13, 0.11, 0.05], [[0, 0.05], [0.07, 0.075]]), cylinder(-0.13, 0.185, 0.05, 0.055, 0.02)), { mat: wood, tone: 1.4 }).add(ellipsoid(-0.13, 0.175, 0.05, 0.06, 0.028, 0.06), orange), GIRL, { yaw: -0.35, size: 1.1, part: girl, looks: 0.8 });
  const petals = scene.burst({ at: [GIRL[0] - 0.12, 0.55, GIRL[2] + 0.02], count: 130, mat: [orange, gold, orange, pink], r: 0.032, speed: 0.72, gravity: 0.42, seconds: 3, spread: 0.55, wide: 0.05, way: [-0.8, 1, -0.05] });

  // ── a skull made of sugar, as big as a cart wheel ──
  const SKULL: Vec3 = [-1.86, 0, 1.6];
  const [skullYaw, skullSize] = [0.42, 0.86];
  const sugarPaint = (x: number, y: number, z: number, _nx: number, _ny: number, nz: number): number | { mat: number; tone: number } => {
    if (z < 0 || nz < 0.05) return bone;
    const eye = Math.hypot(Math.abs(x) - 0.13, y - 0.335);
    if (eye < 0.07) return black;
    if (eye < 0.118) return { mat: orange, tone: 1 };
    if (Math.abs(x) + Math.abs(y - 0.235) * 0.7 < 0.034 && y < 0.262) return black;
    const brow = Math.hypot(x, y - 0.5);
    if (brow < 0.026) return gold;
    if (brow < 0.056 + 0.02 * Math.cos(Math.atan2(y - 0.5, x) * 5)) return pink;
    return Math.hypot(Math.abs(x) - 0.215, y - 0.19) < 0.034 ? blue : bone;
  };
  const candied = new Thing().add(melted(0.05, ellipsoid(0, 0.375, -0.02, 0.29, 0.27, 0.29), box(0, 0.12, 0.06, 0.165, 0.11, 0.14, 0.05)), sugarPaint);
  for (let i = 0; i < 25; i++) candied.disc({ at: [-0.12 + i * 0.01, 0.108, 0.206], faces: [0, 0, 1], r: 0.0095, mat: black });
  for (let i = -2; i <= 2; i++) for (let k = 0; k < 7; k++) candied.disc({ at: [i * 0.05, 0.072 + k * 0.012, 0.206], faces: [0, 0, 1], r: 0.0095, mat: black });
  scene.put(candied, SKULL, { yaw: skullYaw, size: skullSize, looks: 0.4 });
  for (const s of [-1, 1]) scene.put(bunch(0.12, 9), [SKULL[0] + s * 0.34, 0, SKULL[2] + 0.12 - s * 0.1]);
  const CAP: Vec3 = [SKULL[0], 0.545, SKULL[2] - 0.03];
  const cap = scene.part({ pivot: CAP, axis: [0, 1, 0], near: { reach: 0.34, move: [0, 0.1, 0], stays: 0.6 } });
  scene.put(leaning(new Thing().add(together(lathe([0, 0, 0], [[-0.03, 0.14], [0, 0.34], [0.04, 0.42], [0.09, 0.44]]), melted(0.03, cone(0, 0.17, 0, 0.18, 0.1, 0.13), sphere(0, 0.29, 0, 0.09))), (x, y, z) => {
    const [r, a] = [flat(x, z), Math.atan2(z, x)];
    return r > 0.385 ? (fract(a * 2.55) < 0.5 ? gold : pink) : r > 0.25 && r < 0.31 && fract(a * 1.91) < 0.45 ? gold : Math.abs(y - 0.125) < 0.024 ? orange : { mat: leaf, tone: 0.95 };
  }), [1, 0, 0], -0.24), CAP, { yaw: skullYaw, size: 0.8, part: cap });
  scene.watches(cap, [CAP[0], 0, CAP[2]], skullYaw, 0.4);

  // ── a stall with bread and hot chocolate ──
  const [STALL, STANDS]: [Vec3, number] = [[-2.2, 0, 0.24], 0.4];
  const stripes = (x: number, y: number, z: number): { mat: number; tone: number } => ({ mat: fract((x + 0.4) / 0.2) < 0.5 ? orange : white, tone: 1 + 0.03 * noise(x * 9, y * 9, z * 9) });
  const stall = new Thing()
    .add(box(0, 0.17, 0, 0.38, 0.17, 0.14, 0.012), (x, y, _z, _nx, ny, nz) => (ny > 0.5 ? { mat: pink, tone: 0.9 } : nz > 0.5 && y > 0.3 - 0.045 * Math.abs(Math.sin(x * 16)) ? white : { mat: blue, tone: 0.95 }))
    .add(together(...[-0.37, 0.37].flatMap((x) => [pole([x, 0, -0.32], [x, 1.12, -0.32], 0.018), pole([x, 0.3, 0.13], [x, 1.03, 0.13], 0.018)])), { mat: wood, tone: 1.1 })
    .add(tipped(box(0, 1.08, -0.08, 0.43, 0.016, 0.3, 0.008), [0, 1.08, -0.08], [1, 0, 0], 0.2), stripes)
    .add(lathe([-0.2, 0.34, 0], [[0, 0.07], [0.05, 0.095], [0.12, 0.07], [0.15, 0.082]]), { mat: roof, tone: 1.15 })
    .add(cylinder(-0.2, 0.485, 0, 0.066, 0.008), { mat: dark, tone: 0.9 })
    .add(pole([-0.2, 0.47, 0], [-0.13, 0.64, 0.02], 0.012), { mat: wood, tone: 1.4 });
  for (let i = 0; i < 6; i++) stall.with(bun(), [0.03 + (i % 3) * 0.13, 0.34, i < 3 ? 0.055 : -0.07], i, 0.92);
  stall.with(person(kit, { coat: blue, legs: dark, skin: brown, hat: "none" })
    .add(melted(0.02, ellipsoid(0, 0.396, -0.012, 0.066, 0.046, 0.062), sphere(0, 0.42, -0.06, 0.036)), grey)
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.05 - 0.5 * (0.33 - y)) - 0.02, 0.2 - y, y - 0.325) * 0.8, [0, 0.26, 0], 0.17), purple)
    .disc({ at: [-0.022, 0.372, 0.061], faces: [-0.3, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] }).disc({ at: [0.022, 0.372, 0.061], faces: [0.3, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] }), [0.04, 0.05, -0.23], 0, 1.2);
  scene.put(stall, STALL, { yaw: STANDS });
  scene.put(kit.steam(14, 0.05), [STALL[0] - 0.2 * Math.cos(STANDS), 0.5, STALL[2] + 0.2 * Math.sin(STANDS)]);
  scene.lamp([STALL[0], 0.74, STALL[2]], { reach: 1, power: 1.2, halo: 0 });

  // ── paper flags, high above everybody ──
  /** Paper with a pattern cut out of it, in a row on a cord. */
  const flags = (a: Vec3, b: Vec3, count: number, sag: number, first = 0) => {
    const at = (u: number): Vec3 => [mix(a[0], b[0], u), mix(a[1], b[1], u) - sag * 4 * u * (1 - u), mix(a[2], b[2], u)];
    for (let i = 0; i <= 150; i++) scene.disc({ at: at(i / 150), faces: [0, 0.4, 1], r: 0.0125, mat: dark, light: [1, 0.7, 0, 0] });
    for (let i = 0; i < count; i++) {
      const p = at((i + 0.5) / count);
      for (let k = 0; k < 5; k++) for (let j = -2; j <= 2; j++) {
        if ((k === 2 && Math.abs(j) < 2 && j) || (k === 4 && j % 2)) continue;
        for (const face of [-1, 1]) scene.disc({ at: [p[0] + j * 0.034, p[1] - 0.022 - k * 0.032, p[2] + face * 0.003], faces: [0, 0.15, face], r: 0.0225, mat: papers[(i + first) % 6], moves: DISC.sway, start: 0.08 + k * 0.09, tone: 1.05, light: [1, 0.8, 0.3, 0.2] });
      }
    }
  };
  flags([-1.42, UP + 1.42, -1.55], [1.16, UP + 1.36, -1.5], 12, 0.02);
  flags([TOWER + 0.15, UP + 1.66, -1.7], [2.55, UP + 1.62, -1.8], 21, -0.12, 3);

  // ── monarchs round the altar ──
  const monarch = (): Thing => new Thing().add(capsule([0, 0, -0.03], [0, 0, 0.036], 0.014), black)
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.064, 0, 0, 0.06, 0.0175, 0.058), [0, 0, 0], [0, 0, 1], s * 0.7))), (x, y) => (Math.hypot(x, y) > 0.106 ? black : { mat: orange, tone: 1.15 }));
  const flock = scene.part({ pivot: [0, 1.5, -1.0], axis: [0, 1, 0], turns: 1, near: { reach: 0.6, at: [0, 1.78, -1.0], move: [0, 0.18, 0] } });
  for (let i = 0; i < 11; i++) {
    const [a, r] = [i * 0.571 + 0.3 * Math.sin(i * 5), 0.98 + 0.1 * Math.sin(i * 3.1)];
    const p: Vec3 = [Math.cos(a) * r, 1.28 + 0.34 * fract(i * 0.618) + 0.2 * (i % 2), -1.0 + Math.sin(a) * r * 0.92];
    scene.put(monarch(), p, { yaw: Math.PI - a, size: 1.2, part: flock });
  }
  kit.falling(46, [2.3, 1.7], floor, [orange, gold], { r: 0.024, height: 3.2, wind: 0.35 });
  kit.fireflies(16, [2.3, 1.7], [0.6, 1.5]);

  // ── a beast out of a dream, painted all over, who flies to whoever points ──
  const DREAM: Vec3 = [1.42, UP + TOP + 0.27, -1.08];
  const painted = (_x: number, y: number, z: number): Paint => {
    const row = Math.floor((z + 9) / 0.058);
    const dot = Math.hypot(fract((z + 9) / 0.058) - 0.5, fract((y + 9 + (row % 2) * 0.029) / 0.058) - 0.5);
    return dot < 0.27 ? { mat: row % 3 ? gold : pink, tone: 1.15 } : { mat: blue, tone: 1.15 };
  };
  const beast = (): Thing => {
    const t = new Thing()
      .add(melted(0.03, ellipsoid(0, 0, 0, 0.076, 0.08, 0.165), capsule([0, 0.04, 0.13], [0, 0.12, 0.19], 0.05), sphere(0, 0.135, 0.2, 0.07), ellipsoid(0, 0.112, 0.268, 0.042, 0.036, 0.046)), painted)
      .add(together(...[-1, 1].flatMap((s) => [0.1, -0.1].map((z) => capsule([s * 0.048, -0.04, z], [s * 0.054, -0.15, z + 0.025], 0.027)))), (_x, y) => (y < -0.135 ? { mat: gold, tone: 1.2 } : { mat: purple, tone: 1.25 }))
      .add(together(...[-1, 1].map((s) => cone(s * 0.05, 0.215, 0.18, 0.03, 0.006, 0.036))), { mat: pink, tone: 1.15 })
      .add(together(...[-1, 1].map((s) => pole([s * 0.022, 0.19, 0.21], [s * 0.06, 0.3, 0.15], 0.017, 0.007))), { mat: orange, tone: 1.15 })
      .add(together(capsule([0, 0.01, -0.14], [0, 0.05, -0.25], 0.026), capsule([0, 0.05, -0.25], [0, 0.17, -0.29], 0.025)), (_x, y) => ({ mat: fract((y + 9) / 0.05) < 0.5 ? pink : gold, tone: 1.15 }))
      .add(sphere(0, 0.2, -0.275, 0.042), { mat: orange, tone: 1.15 });
    for (const s of [-1, 1]) t.disc({ at: [s * 0.04, 0.152, 0.262], faces: [s * 0.45, 0.15, 0.9], r: 0.025, mat: bone, light: [1, 1, 0, 0] }).disc({ at: [s * 0.041, 0.152, 0.268], faces: [s * 0.45, 0.15, 0.9], r: 0.0145, mat: black, light: [1, 1, 0, 0] });
    return t.disc({ at: [0, 0.122, 0.315], faces: [0, 0.2, 1], r: 0.016, mat: pink, light: [1, 1, 0, 0] });
  };
  const plume = [orange, gold, pink, purple, blue];
  const pinion = (s: number): Thing => {
    const t = new Thing().add(ellipsoid(s * 0.07, 0, -0.03, 0.085, 0.022, 0.06), { mat: orange, tone: 1.15 });
    plume.forEach((mat, k) => t.add(pole([s * 0.05, 0, -0.02], [s * Math.cos(k * 0.34 - 0.2) * (0.38 - 0.03 * k), 0.002 * k, -Math.sin(k * 0.34 - 0.2) * (0.38 - 0.03 * k)], 0.03, 0.026), { mat, tone: 1.15 }));
    return t;
  };
  const seated = beast();
  for (const s of [-1, 1]) plume.slice(0, 4).forEach((mat, k) => seated.add(pole([s * 0.08, 0.05, 0.05], [s * (0.1 - 0.005 * k), 0.09 - 0.045 * k, -0.17 + 0.012 * k], 0.026, 0.02), { mat, tone: 1.15 }));
  const { who: dream } = flies(scene, { body: beast(), wing: pinion, shoulder: [0.045, 0.05, 0.03] }, DREAM, { yaw: 0.5, size: 1.4, flaps: 0.62, beats: 22, rest: seated, from: [-2.1, 0.98, 1.0], to: [2.2, 2.2, 1.05], speed: 2.3, strolls: 7 });

  // ── rockets ──
  const [FROM, BURSTS]: [Vec3, Vec3] = [[1.06, UP + 0.2, -0.7], [0.62, 2.48, -1.2]];
  scene.add(lathe([FROM[0], UP, FROM[2]], [[0, 0.05], [0.13, 0.066]]), { mat: iron, tone: 1.1 });
  const rocket = scene.part({ pivot: FROM.map((v, k) => (v + BURSTS[k]) / 2) as Vec3, away: true });
  const flight = FROM.map((v, k) => (BURSTS[k] - v) / 2) as Vec3;
  scene.put(new Thing().add(cylinder(0, 0.06, 0, 0.03, 0.055, 0.006), pink).add(cone(0, 0.145, 0, 0.036, 0.004, 0.03), gold).add(pole([0, -0.16, -0.02], [0, 0.05, -0.02], 0.009), { mat: wood, tone: 1.4 }), scene.parts[rocket].pivot, { part: rocket });
  for (let k = 0; k < 9; k++) scene.disc({ at: [scene.parts[rocket].pivot[0] + 0.02 * Math.sin(k * 2), scene.parts[rocket].pivot[1] - 0.05 - k * 0.032, scene.parts[rocket].pivot[2] + 0.02], faces: [0, 0.3, 1], r: 0.034 - k * 0.0028, mat: gold, part: rocket, light: [1, 1, 0, 0] });
  const spark = (["light", "cloth", "bloom", "water"] as const).map((surface, i) => kit.mat(`spark ${surface}`, { surface, gain: [0.92, 1.02, 1.1, 1.5][i], glow: 1, soft: true }));
  const PETALS = [16, 30, 46, 64, 84];
  const show = burstOf(scene, { speed: 0.6, gravity: 0.14, seconds: 3.2 }, [0.2, 0.4, 0.6, 0.8, 1].flatMap((far, row) => Array.from({ length: PETALS[row] }, (_, i) => {
    const a = (i / PETALS[row]) * Math.PI * 2;
    const out = far * (1 + 0.12 * Math.cos(a * 8));
    return { at: [BURSTS[0] + Math.cos(a) * out * 0.34, BURSTS[1] + Math.sin(a) * out * 0.34, BURSTS[2]] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.02] as Vec3, r: 0.046 - row * 0.003, mat: spark[row === 4 ? 2 : row % 2], start: 0, light: [1, 1, 0, 0] as [number, number, number, number] };
  })));
  const second = scene.burst({ at: [BURSTS[0] - 1.3, BURSTS[1] + 0.02, BURSTS[2]], count: 110, mat: [spark[2], spark[3]], r: 0.036, speed: 0.62, gravity: 0.3, seconds: 2.6, ball: true, wide: 0.01, light: [1, 1, 0, 0] });

  // ── the bell's own voice ──
  const TAN = spelt("TAN");
  const ding = burstOf(scene, { speed: 0.02, gravity: -0.1, seconds: 2 }, TAN.cells.map(([i, j]) => ({ at: [HUNG[0] - 0.04 + (i - TAN.across / 2) * 0.037, HUNG[1] + 0.52 + j * 0.037, HUNG[2] + 0.2] as Vec3, faces: [i < 4 ? -0.5 : i > 7 ? 0.5 : 0, 0.3, 0.4] as Vec3, r: 0.026, mat: gold, start: 0, light: [1, 1, 0, 0] as [number, number, number, number] })));

  // ── what a person can touch ──
  scene.spot("Greet the portrait on the altar", portrait(0, 0.31, 0), 0.27, act.hop(greeting, 1.7, 0.15, { turn: -0.7 }), act.hop(greeting, 1.4, 0.12, { turn: -0.6, after: 1.9 }));
  scene.spot("Ring the chapel bell", [HUNG[0], HUNG[1] - 0.1, HUNG[2]], 0.28, act.swing(bell, 3.8, { turn: 0.85 }), act.burst(ding, 0.15), act.burst(ding, 2));
  scene.spot("Open or shut the chapel door", [DOOR.x, UP + 0.28, FACE], 0.26, act.flip(door, 1.4, { turn: -1.95 }));
  scene.spot("Make the winged beast loop", { who: dream, at: [DREAM[0], DREAM[1] + 0.05, DREAM[2]] }, 0.26, act.spin({ who: dream, through: [DREAM[0], DREAM[1] + 0.3, DREAM[2]], along: [0, 0, 1] }, 1.6, 1));
  scene.spot("Hit the piñata", STAR, 0.3, act.swing(hitter, 1.5, { turn: 1.3 }), act.swing(star, 3.4, { turn: 0.95, after: 0.15 }), act.burst(sweets, 0.3), act.hop(cheer, 0.6, 0.13, { after: 0.45 }), act.hop(cheer, 0.6, 0.13, { after: 1.15 }));
  scene.spot("Light a rocket", [FROM[0], FROM[1], FROM[2]], 0.17, act.pass(rocket, 1.1, flight), act.burst(show, 1.05), act.burst(second, 1.6));
  scene.spot("Toss the big skull's hat", CAP, 0.36, act.spin(cap, 2.2, 2, { move: [0, 0.62, 0] }));
  scene.spot("Throw the dog a bone", [(DOG[0] + SNACK[0]) / 2, 0.16, (DOG[2] + SNACK[2]) / 2], 0.42, act.go(snack, 2.8, { move: [-0.36, 0, -0.06], turn: 6.283 }), act.bow(snack, 1.1, [0, 0.62, 0]), act.bow(snack, 1.1, [0, 0.4, 0], 1.7), act.hop(dog, 1.0, 0.3, { after: 0.35 }), act.hop(dog, 0.7, 0.1, { after: 1.75 }));
  scene.spot("Scatter petals on the path", [GIRL[0], 0.28, GIRL[2]], 0.28, act.hop(girl, 0.7, 0.12), act.swing(girl, 1.6, { turn: 0.25 }), act.burst(petals, 0.2));
  scene.spot("Spin the dancing couple", [COUPLE[0], 0.38, COUPLE[2]], 0.42, act.spin(dance, 3.6, 3), act.burst(swirl, 0.1));
  scene.spot("Strike up the band", [STAGE[0], 0.42, STAGE[2]], 0.6, act.swing(beat[0], 3.8, { turn: 0.09 }), act.hop(beat[0], 0.5, 0.07), act.hop(beat[1], 0.5, 0.07, { after: 0.5 }), act.hop(beat[0], 0.5, 0.07, { after: 1 }), act.hop(beat[1], 0.5, 0.07, { after: 1.5 }), act.burst(tune, 0.05));
  scene.spot("Light or put out the candles", [0, UP + 0.3, TIERS.front], 0.42, act.lamps(1));
  scene.spot("Send the butterflies round the altar", [0, 1.78, -1.0], 0.62, act.spin(flock, 5, 1, { move: [0, 0.22, 0] }));
  return scene;
}
