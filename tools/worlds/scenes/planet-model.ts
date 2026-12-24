import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { gear, lathe, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Painter } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, flat, fract, noise, placed, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function planetModel(): Scene {
  const scene = new Scene("planet-model", "Planet model", { rock: "#8A7F92", grass: "#5FAE7E", wall: "#F0E2C4", roof: "#D87B45", wood: "#7A4B36", water: "#4C9BE0", light: "#FFC860", pine: "#2C4A6E", cloth: "#A93B48", bloom: "#E9A58C", metal: "#A79C8C", snow: "#FFF6E4" });
  scene.about = "A brass clockwork of the Sun and its planets on a round table, with a cat that watches them go round.";
  scene.words = "orrery solar system astronomy space science books";
  scene.view = { yaw: 0.4, pitch: 0.38, distance: 17, target: [0, 0.9, 0] };
  scene.key = [-0.55, 0.6, 0.6];
  scene.sky = skyLike("nature-blue-hour-wall", { handles: [{ x: 0.24, y: 0.4 }] });
  const kit = new Kit(scene, 1117);
  const [wood, brass, iron, paper, red, white, blue, green] = [kit.mat("wood"), kit.mat("brass", { gain: 0.72 }), kit.mat("iron"), kit.mat("wall"), kit.mat("cloth"), kit.mat("white"), kit.mat("water"), kit.mat("leaf")];

  // ── the table: dark wood in a ring of lighter wood, on a turned foot ──
  const T = 2.5;
  scene.add(cylinder(0, -0.09, 0, T, 0.09, 0.03), (x, _y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: wood, tone: 0.8 };
    const r = flat(x, z);
    if (r > T - 0.2) return { mat: brass, tone: r > T - 0.05 || r < T - 0.16 ? 0.6 : 0.85 };
    const slice = Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 12);
    return { mat: wood, tone: 0.92 + 0.12 * (slice % 2) + 0.12 * noise(x * 1.5 + slice, 1, z * 9) };
  });
  scene.add(lathe([0, -1.55, 0], [[0, 0.95], [0.07, 0.9], [0.16, 0.42], [0.4, 0.2], [0.75, 0.3], [1.0, 0.24], [1.3, 0.62], [1.4, 0.7]]), (x, y, z) => ({ mat: wood, tone: 0.78 + 0.1 * Math.sin(y * 26) + 0.08 * noise(x * 4, y * 9, z * 4) }));

  // ── the clockwork: a drum of wheels under a ring with the months on it ──
  scene.add(together(lathe([0, 0, 0], [[0, 0.62], [0.06, 0.6], [0.09, 0.5], [0.13, 0.5]]), ...[0, 1, 2].map((i) => sphere(Math.cos(i * 2.094) * 0.56, 0.05, Math.sin(i * 2.094) * 0.56, 0.07))), (_x, y) => ({ mat: brass, tone: 0.95 + 0.25 * Math.sin(y * 60) }));
  const cog = (x: number, y: number, z: number, r: number, teeth: number, turns: number) =>
    scene.add(placed(gear(r, teeth), [x, y, z]), (X, _y, Z) => ({ mat: brass, tone: flat(X - x, Z - z) < r * 0.3 ? 0.7 : 1.1 }), { part: scene.part({ pivot: [x, y, z], turns }) });
  cog(0, 0.2, 0, 0.36, 18, 1);
  cog(0.5, 0.2, 0.18, 0.15, 8, -2);
  cog(-0.42, 0.26, 0.3, 0.16, 8, -2);
  cog(0.12, 0.26, 0.52, 0.12, 7, 3);
  scene.add(together(...[[0.5, 0.18], [-0.42, 0.3], [0.12, 0.52]].map(([x, z]) => pole([x, 0.05, z], [x, 0.32, z], 0.02))), iron);
  scene.add(pole([0, 0.1, 0], [0, 1.45, 0], 0.045, 0.035), brass);
  const band: Painter = (x, _y, z, _nx, ny) => { const a = ((Math.atan2(z, x) + Math.PI) / 6.2832) * 12; return ny > 0.5 && (fract(a) < 0.05 || (flat(x, z) > 1.93 && fract(a * 6) < 0.2)) ? { mat: iron, tone: 0.8 } : ny > 0.5 && shadeOf(Math.floor(a * 7), Math.floor(flat(x, z) / 0.04)) > 0.78 && Math.abs(fract(a) - 0.5) < 0.24 ? { mat: iron, tone: 1 } : { mat: brass, tone: 1.05 }; };
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 1.92) - 0.115, Math.abs(y - 0.34) - 0.022), [0, 0.34, 0], 2.08), band);
  for (let i = 0; i < 6; i++) scene.add(pole([Math.cos(i * 1.047 + 0.3) * 1.92, 0, Math.sin(i * 1.047 + 0.3) * 1.92], [Math.cos(i * 1.047 + 0.3) * 1.92, 0.33, Math.sin(i * 1.047 + 0.3) * 1.92], 0.04, 0.026), brass);

  // ── the Sun, a lamp of glass ──
  const SUN: Vec3 = [0, 1.62, 0];
  const sun = scene.part({ pivot: SUN, turns: 1 });
  scene.add(sphere(...SUN, 0.33), (x, y, z) => ({ mat: kit.mat("lit"), tone: 0.86 + 0.3 * noise(x * 6, y * 6, z * 6) }), { part: sun, shadow: false });
  // Rays all around it, long and short.
  for (let i = 0; i < 22; i++) {
    const up = 1 - (2 * (i + 0.5)) / 22;
    const wide = Math.sqrt(1 - up * up);
    const out: Vec3 = [Math.cos(i * 2.39996) * wide, up, Math.sin(i * 2.39996) * wide];
    const at = (far: number): Vec3 => [SUN[0] + out[0] * far, SUN[1] + out[1] * far, SUN[2] + out[2] * far];
    scene.add(pole(at(0.3), at(i % 2 ? 0.5 : 0.62), 0.055, 0.012), { mat: kit.mat("lit"), tone: 0.8 }, { part: sun, shadow: false });
  }
  scene.lamp([SUN[0], SUN[1] + 0.05, SUN[2]], { reach: 3.0, power: 2.0, halo: 0.9 });
  scene.lamp([0, 0.75, 0.4], { reach: 1.6, power: 0.8 });

  // ── six planets, each on an arm of its own ──
  const swirl = (mat: number, other: number, wide: number, seed: number): Painter => (x, y, z) => (fract((y + 0.05 * noise(x * 5 + seed, y * 9, z * 5)) / wide + seed) < 0.45 ? { mat: other, tone: 1 } : { mat, tone: 1.02 });
  const planet = (out: number, y: number, r: number, turns: number, from: number, look: Painter, more?: (at: Vec3, part: number) => void) => {
    const part = scene.part({ pivot: [0, y, 0], turns });
    const at: Vec3 = [Math.sin(from) * out, y, Math.cos(from) * out];
    const low = 0.5 + 0.075 * out;
    const arm = [Math.sin(from), Math.cos(from)];
    scene.add(together(ring(0, low, 0, 0.055, 0.022), pole([arm[0] * 0.05, low, arm[1] * 0.05], [at[0], low, at[2]], 0.02, 0.016), pole([at[0], low, at[2]], [at[0], y - r * 0.9, at[2]], 0.016), sphere(at[0], low, at[2], 0.034), sphere(-arm[0] * 0.17, low, -arm[1] * 0.17, 0.05), pole([0, low, 0], [-arm[0] * 0.17, low, -arm[1] * 0.17], 0.018)), brass, { part });
    scene.add(sphere(...at, r), (x, Y, z, nx, ny, nz) => look(x - at[0], Y - at[1], z - at[2], nx, ny, nz), { part });
    more?.(at, part);
    return part;
  };
  const planets = [
    planet(0.72, 1.36, 0.075, 4, 0.8, () => ({ mat: kit.mat("metal"), tone: 1.1 })),
    planet(1.0, 1.52, 0.115, 3, 3.6, swirl(kit.mat("bloom"), paper, 0.09, 0.3)),
    planet(1.32, 1.42, 0.14, 2, 5.4, (x, y, z) => (Math.abs(y) > 0.118 ? white : noise(x * 9 + 2, y * 9, z * 9) > 0.08 ? { mat: green, tone: 1.05 } : { mat: blue, tone: 0.95 }), (at, part) => {
      scene.add(sphere(at[0] + 0.21, at[1] + 0.1, at[2] + 0.08, 0.042), { mat: white, tone: 0.9 }, { part });
      scene.add(shape((x, y, z) => flat(flat(x - at[0], z - at[2]) - 0.225, y - at[1] - 0.05 - 0.25 * (x - at[0])) - 0.01, at, 0.27), brass, { part });
    }),
    planet(1.62, 1.6, 0.105, 2, 1.9, (x, y, z) => (y > 0.085 ? white : { mat: kit.mat("rust", { surface: "roof", gain: 0.95 }), tone: 0.95 + 0.25 * noise(x * 11, y * 11, z * 11) })),
    planet(2.0, 1.38, 0.265, 1, 0.28, (x, y, z) => { const spot = flat(x - 0.02, (y + 0.07) * 1.7); return z > 0 && spot < 0.065 ? { mat: red, tone: 1.1 } : swirl(paper, kit.mat("roof"), 0.115, 0.6)(x, y, z, 0, 0, 0); }),
    planet(2.42, 1.72, 0.2, 1, 4.25, swirl(kit.mat("sand", { surface: "light", gain: 0.72 }), paper, 0.1, 0.1), (at, part) => {
      const tilt: [Vec3, Vec3, number] = [at, [1, 0, 0.4], 0.42];
      scene.add(tipped(shape((x, y, z) => { const r = flat(x - at[0], z - at[2]); return Math.max(Math.abs(y - at[1]) - 0.014, r - 0.42, 0.25 - r); }, at, 0.44), ...tilt), (x, y, z) => { const r = Math.hypot(x - at[0], y - at[1], z - at[2]); return r > 0.335 && r < 0.36 ? { mat: iron, tone: 0.8 } : { mat: brass, tone: r > 0.36 ? 1.0 : 1.35 }; }, { part });
    }),
  ];
  // A comet on a wire, tipped against the others.
  const comet = scene.part({ pivot: [0, 1.62, 0], axis: [0.32, 1, 0.12], turns: -1 });
  const C: Vec3 = [-1.35, 2.05, 0.6];
  scene.add(sphere(...C, 0.06), kit.mat("lit"), { part: comet, shadow: false });
  for (let i = 0; i < 90; i++) {
    const u = kit.rnd() ** 0.7;
    const a = -0.42 * u;
    const w = 0.055 * (0.35 + u);
    scene.disc({ at: [C[0] * Math.cos(a) - C[2] * Math.sin(a) + kit.between(-w, w), C[1] + kit.between(-w, w) - 0.1 * u, C[0] * Math.sin(a) + C[2] * Math.cos(a) + kit.between(-w, w)], faces: [0, 0.5, i & 1 ? 1 : -1], r: 0.034 * (1.15 - u * 0.75), mat: i % 3 ? kit.mat("tail", { surface: "water", gain: 1.25, glow: 0.75, soft: true }) : kit.mat("glow"), tone: 1.1 - 0.4 * u, moves: DISC.part + comet, light: [1, 1, 0.6, 0] });
  }

  // ── on the table: the crank, books, an open atlas, an hourglass, a candle, the cat ──
  const crankAt: Vec3 = [0.98, 0.2, 1.42];
  const crank = scene.part({ pivot: crankAt, axis: [0.35, 0, 1] });
  scene.add(together(pole([0.35, 0.14, 0.38], [crankAt[0], crankAt[1], crankAt[2]], 0.022), box(0.98, 0.09, 1.38, 0.06, 0.09, 0.05, 0.015)), brass);
  scene.add(together(pole(crankAt, [crankAt[0] + 0.02, crankAt[1], crankAt[2] + 0.07], 0.02), pole([crankAt[0] + 0.02, crankAt[1], crankAt[2] + 0.07], [crankAt[0] + 0.05, crankAt[1] + 0.17, crankAt[2] + 0.06], 0.018)), brass, { part: crank });
  scene.add(capsule([crankAt[0] + 0.05, crankAt[1] + 0.17, crankAt[2] + 0.06], [crankAt[0] + 0.08, crankAt[1] + 0.17, crankAt[2] + 0.17], 0.034), red, { part: crank });
  const book = (w: number, d: number, h: number, cover: number): Thing => new Thing().add(box(0, h / 2, 0, w, h / 2, d, 0.01), (x, y, z, _nx, ny) => (Math.abs(ny) < 0.5 && y > 0.018 && y < h - 0.018 && !(x < -w + 0.03) ? { mat: paper, tone: fract(y / 0.018) < 0.5 ? 0.85 : 1 } : { mat: cover, tone: ny > 0.5 && Math.max(Math.abs(x) / w, Math.abs(z) / d) > 0.8 && Math.max(Math.abs(x) / w, Math.abs(z) / d) < 0.88 ? 1.5 : 1 }));
  scene.put(book(0.3, 0.21, 0.1, red), [-1.72, 0, 1.05], { yaw: 0.35 });
  scene.put(book(0.26, 0.19, 0.085, kit.mat("pine", { gain: 1.2 })), [-1.7, 0.1, 1.04], { yaw: 0.05 });
  scene.put(book(0.24, 0.17, 0.09, green), [-1.73, 0.185, 1.06], { yaw: 0.6 });
  const cat = scene.part({ pivot: [-1.7, 0.275, 1.05], swing: 0.12, beats: 2 });
  scene.put(kit.cat("white"), [-1.7, 0.27, 1.05], { yaw: 0.95, size: 1.5, part: cat });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(z) - 0.2, Math.abs(x) - 0.32, Math.abs(y - 0.02 - 0.03 * Math.sin(Math.min(1, Math.abs(x) / 0.32) * 2.6)) - 0.016) * 0.7, [0, 0.03, 0], 0.4), (x, _y, z) => (flat(Math.abs(x) - 0.16, z) < 0.105 && fract(flat(Math.abs(x) - 0.16, z) / 0.045) < 0.35 ? { mat: blue, tone: 0.7 } : Math.abs(x) < 0.018 ? { mat: paper, tone: 0.65 } : { mat: paper, tone: 1.12 })), [0.1, 0, 2.08], { yaw: -0.1 });
  const glassAt: Vec3 = [1.86, 0.29, 1.32];
  const hourglass = scene.part({ pivot: glassAt, axis: [0, 0, 1] });
  const [frame, sand, clear] = [kit.mat("frame", { surface: "light", gain: 0.85, grain: 0.1, glow: 0.35 }), kit.mat("grains", { surface: "light", gain: 1.1, glow: 0.75 }), kit.mat("clear", { surface: "water", gain: 1.25, glow: 0.45 })];
  scene.put(new Thing().add(together(cylinder(0, 0.2, 0, 0.12, 0.022, 0.01), cylinder(0, -0.2, 0, 0.12, 0.022, 0.01), ...[0, 1, 2].map((i) => pole([Math.cos(i * 2.094) * 0.1, -0.2, Math.sin(i * 2.094) * 0.1], [Math.cos(i * 2.094) * 0.1, 0.2, Math.sin(i * 2.094) * 0.1], 0.012))), frame).add(lathe([0, 0, 0], [[-0.18, 0.08], [-0.08, 0.072], [0, 0.014], [0.08, 0.072], [0.18, 0.08]]), (_x, y) => (y < -0.06 || (y > 0 && y < 0.09) ? sand : clear)), glassAt, { size: 1.25, part: hourglass });
  scene.put(new Thing().add(together(cylinder(0, 0.02, 0, 0.13, 0.02, 0.01), ring(0.15, 0.04, 0, 0.035, 0.012)), brass).add(cylinder(0, 0.13, 0, 0.042, 0.1, 0.01), white).add(shape((x, y, z) => Math.max(flat(x, z) - 0.024 * (1 - Math.abs(y - 0.29) / 0.06), Math.abs(y - 0.29) - 0.055), [0, 0.29, 0], 0.07), kit.mat("lit2"), { shadow: false }).lamp([0, 0.34, 0.03], { reach: 0.9, power: 1.1, group: 1, halo: 0.45 }), [-0.75, 0, 1.92]);
  scene.put(new Thing().add(cylinder(0, 0.014, 0, 0.14, 0.014, 0.008), (x, _y, z) => (flat(x, z) > 0.11 ? brass : { mat: kit.mat("ice"), tone: 1 })).add(capsule([0.14, 0.02, 0.02], [0.36, 0.02, 0.09], 0.02), wood), [0.72, 0, 2.02], { yaw: 0.5 });
  scene.add(together(...[0, 1, 2].map((i) => capsule([1.72 + i * 0.05, 0.04 + (i === 1 ? 0.06 : 0), 0.72 - i * 0.02], [2.22 + i * 0.03, 0.04 + (i === 1 ? 0.06 : 0), 0.38 + i * 0.05], 0.038))), (x, _y, z) => (fract((x - z) / 0.5) < 0.1 ? red : { mat: paper, tone: 1 }));
  scene.put(new Thing().add(upright(0, 0.09, 0, 0.09, 0.022), brass).add(shape((x, y, z) => Math.max(flat(y - 0.09, z) - 0.07, Math.abs(x - 0.02) - 0.008), [0.02, 0.09, 0], 0.08), (_x, y, z) => (Math.abs(y - 0.09 - z) < 0.014 && z < 0.04 ? red : white)), [1.28, 0, 1.92], { yaw: -0.9 });

  const spark = kit.mat("spark", { surface: "light", gain: 1.15, glow: 0.95, soft: true });
  const flare = scene.burst({ at: SUN, count: 120, mat: [spark, kit.mat("glow")], r: 0.032, speed: 1.35, gravity: 0, seconds: 1.8, ball: true, wide: 0.05, light: [1, 1, 0, 0] });
  const tick = scene.burst({ at: [0, 0.32, 0.2], count: 46, mat: spark, r: 0.022, speed: 1.2, gravity: 2.2, seconds: 0.9, spread: 1.1, wide: 0.25, light: [1, 1, 0, 0] });
  const purr = scene.burst({ at: [-1.6, 0.95, 1.15], count: 14, mat: kit.mat("heart", { surface: "bloom", gain: 1.2, glow: 0.6, soft: true }), r: 0.036, speed: 0.5, gravity: -0.12, seconds: 1.8, spread: 0.5, wide: 0.07, light: [1, 1, 0, 0] });
  scene.spot("Wind the model up", [crankAt[0] + 0.05, crankAt[1] + 0.08, crankAt[2] + 0.1], 0.3, act.spin(crank, 2.4, 3), act.burst(tick, 0.5), ...planets.map((p, i) => act.spin(p, 7, 6 - i, { after: 0.5 })));
  scene.spot("Switch the Sun", SUN, 0.42, act.lamps(0), act.burst(flare));
  scene.spot("Send the comet round", C, 0.3, act.spin(comet, 5, -2));
  scene.spot("Turn the hourglass over", glassAt, 0.26, act.flip(hourglass, 1, { turn: Math.PI }));
  scene.spot("Stroke the cat", [-1.65, 0.6, 1.1], 0.34, act.hop(cat, 0.8, 0.08), act.burst(purr, 0.2), act.burst(purr, 0.9));
  scene.spot("Light or put out the candle", [-0.75, 0.25, 1.92], 0.24, act.lamps(1));
  return scene;
}
