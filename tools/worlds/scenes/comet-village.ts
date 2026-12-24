import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crystal, leaning, person, streak } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, uneven, type Vec3 } from "../shapes";

/** The middle of the comet, and how far it reaches along, up, down and across. */
const C: Vec3 = [-0.42, -0.42, 0];
const [LONG, UP, DOWN, WIDE] = [2.55, 0.5, 1.3, 1.72];
const POND: Vec3 = [-0.2, 0, 0.66];

export function cometVillage(): Scene {
  const scene = new Scene("comet-village", "Comet village", { rock: "#5C63A6", grass: "#58C97C", wall: "#FFD6AC", roof: "#FF7F45", wood: "#A2623F", water: "#56C6FF", light: "#FFDC72", pine: "#2A8E8C", cloth: "#EC4058", bloom: "#FF9AD2", metal: "#93A6D6", snow: "#F2F7FF" });
  scene.about = "Warm little houses on a ball of ice that never stops travelling, with a school, a pond and a bus to the stars.";
  scene.words = "space comet snow ice winter houses town rocket letter post bus skating snowman telescope observatory school tail flying cosy";
  scene.view = { yaw: 0.3, pitch: 0.3, distance: 17, target: [0.2, 0.1, 0] };
  scene.light = "night";
  scene.key = [-0.62, 0.62, 0.5];
  scene.lampColour = "#FFD9A0";
  scene.air.rise = [0.5, 0.5, 2, 1.4];
  scene.air.drift = [0.66, 0.05, 2.9, 4];
  scene.sky = skyLike("glass-blue-rush", { stops: ["#04051A", "#070B2C", "#0C1546", "#152663", "#2F509C"], aberration: 0 });
  const kit = new Kit(scene, 1986);
  const [snow, ice, rock, red, orange, gold, white, black, wood, steel, skin, pink, teal, leaf, window] = [kit.mat("snow", { gain: 1.1, glow: 0.74 }), kit.mat("ice", { glow: 0.62 }), kit.mat("rock", { gain: 0.9, glow: 0.36 }), kit.mat("cloth", { glow: 0.42 }), kit.mat("roof", { glow: 0.42 }), kit.mat("gold", { surface: "light", gain: 0.95, glow: 0.5 }), kit.mat("white", { glow: 0.6 }), kit.mat("black"), kit.mat("wood", { glow: 0.36 }), kit.mat("metal", { glow: 0.42 }), kit.mat("skin", { surface: "wall", gain: 1.05, glow: 0.86 }), kit.mat("bloom", { glow: 0.42 }), kit.mat("pine", { gain: 1.1, glow: 0.4 }), kit.mat("leaf", { glow: 0.5 }), kit.mat("window", { surface: "light", gain: 1, glow: 0.92, group: 0 })];
  kit.mat("smoke", { surface: "snow", gain: 0.8, glow: 0.5 });
  const crack = kit.mat("crack", { surface: "water", gain: 1.1, glow: 1 });
  const glass = kit.mat("glass", { surface: "water", gain: 1.5, glow: 0.8, soft: true });

  // ── the comet ──
  const dips: [Vec3, number, number][] = [[POND, 0.6, 0.1], [[0.74, 0, 1.24], 0.27, 0.1]];
  const top = (x: number, z: number) => {
    const e = ((x - C[0]) / LONG) ** 2 + (z / WIDE) ** 2;
    const round = C[1] + UP * Math.sqrt(Math.max(0, 1 - e)) + 0.05 * noise(x * 1.2, 1, z * 1.2);
    return dips.reduce((y, [[dx, , dz], r, deep]) => y - deep * step(1.1, 0.85, flat(x - dx, z - dz) / r) + 0.05 * step(0.35, 0, Math.abs(flat(x - dx, z - dz) / r - 1.12)), round);
  };
  /** Where the sledge runs. */
  const track = (x: number) => 1.4 + 0.05 * Math.sin(x * 2.4);
  scene.add(shape((x, y, z) => {
    const e = flat((x - C[0]) / LONG, z / WIDE);
    if (y > C[1]) return Math.max((flat(e, (y - C[1]) / UP) - 1) * 0.62, y - top(x, z)) * 0.8;
    return (flat(e, (y - C[1]) / DOWN) - 1) * 1.05 + 0.13 * noise(x * 1.5, y * 1.5, z * 1.5) * step(0, -0.4, y - C[1]) + 0.05 * noise(x * 4, y * 4, z * 4) * step(0, -0.3, y - C[1]);
  }, [C[0], C[1] - 0.3, 0], LONG + 0.35), (x, y, z, _nx, ny) => {
    const vein = Math.min(Math.abs(noise(x * 1.5 + 4, y * 1.5, z * 1.5)), Math.abs(noise(x * 1.9, y * 1.9 + 7, z * 1.9)));
    if (y > C[1] - 0.1 && ny > 0.2 && x > -1.35 && x < 0.08 && Math.abs(Math.abs(z - track(x)) - 0.05) < 0.018) return { mat: ice, tone: 0.72 };
    if (y > C[1] - 0.1 && ny > 0.2) return flat(x - POND[0], z - POND[2]) < 0.55 ? { mat: ice, tone: 1.05 + (Math.abs(noise(x * 5, 2, z * 5)) < 0.05 ? 0.25 : 0) } : { mat: snow, tone: 0.95 + 0.08 * noise(x * 3, 1, z * 3) };
    const drip = C[1] - 0.12 - 0.16 * (1 + noise(x * 4, 1, z * 4));
    if (y > drip) return { mat: snow, tone: 0.86 };
    if (vein < 0.035) return { mat: crack, tone: 1.05 };
    return vein < 0.07 ? { mat: ice, tone: 0.8 } : { mat: rock, tone: 0.86 + 0.14 * Math.sin(y * 9 + 2 * noise(x, y, z)) + 0.12 * noise(x * 4, y * 4, z * 4) };
  });
  scene.put(kit.boulder(0.12, 3, { mat: "snow", flat: 0.6 }), [C[0], C[1] - 0.01, WIDE - 0.06]);
  // Shards of ice at the front, swept back by the way it flies.
  for (const [x, y, z, h, r, lean] of [[-2.55, -0.62, 0.5, 0.85, 0.16, 0.45], [-2.72, -0.72, 0.05, 1.05, 0.19, 0.5], [-2.38, -0.62, -0.5, 0.9, 0.17, 0.42], [-2.3, -0.62, 0.95, 0.6, 0.13, 0.5], [-1.75, -0.6, 1.42, 0.45, 0.11, 0.42]]) {
    scene.put(leaning(crystal(kit, h, r, ice, h > 0.88 ? { glow: 0.35, group: 1 } : {}), [0, 0, 1], lean), [x, y, z]);
  }

  // ── the tail ──
  const tails = [kit.mat("tail blue", { surface: "water", gain: 1.25, glow: 1, soft: true }), kit.mat("tail white", { surface: "snow", gain: 1.1, glow: 1, soft: true }), kit.mat("tail pink", { surface: "bloom", gain: 1.05, glow: 1, soft: true })];
  for (let i = 0; i < 46; i += 1) {
    const [a, u] = [i * 2.39996, Math.sqrt((i + 0.5) / 46)];
    const [y0, z0, long] = [-0.72 + Math.sin(a) * u * 0.62, Math.cos(a) * u * 1.2, kit.between(1.1, 2.35) * (1.15 - 0.55 * u)];
    const steps = Math.round(long / 0.036);
    for (let k = 0; k < steps; k += 1) {
      const f = k / steps;
      if (kit.rnd() < f * 0.55) continue;
      scene.disc({ at: [1.55 + f * long, y0 * (1 - 0.35 * f) - 0.42 * f * long * 0.55, z0 * (1 - 0.3 * f)], faces: [0, 0, 1], r: 0.034 * (1 - 0.72 * f), mat: tails[i % 5 === 2 ? 2 : i % 3 ? 0 : 1], moves: DISC.glint, tone: 1.1 - 0.35 * f, light: [1, 1, 0, 0] });
    }
  }
  for (let i = 0; i < 70; i += 1) {
    const [a, u, start] = [i * 2.39996, Math.sqrt((i + 0.5) / 70), kit.rnd()];
    const [x, y, z] = [2.5 + kit.rnd() * 1.5, -1.2 + Math.sin(a) * u * 0.6, Math.cos(a) * u * 1.2];
    for (let k = 0; k < 7; k += 1) scene.disc({ at: [x - k * 0.034, y + k * 0.0085, z], faces: [0, 0, 1], r: 0.028 * (1 - 0.11 * k), mat: tails[i % 4 ? 1 : 2], moves: DISC.drift, start, light: [1, 1, 0, 0] });
  }
  const flare = scene.burst({ at: [1.6, -0.75, 0.2], count: 210, mat: tails, r: 0.05, speed: 2.5, gravity: 0.25, seconds: 3, spread: 0.42, wide: 0.75, way: [1, -0.16, 0.08], light: [1, 1, 0, 0] });

  // ── five houses, a school and a tower that looks at the stars ──
  /** A wooden house with its gable to the front, the snow thick on both slopes. */
  const home = (wall: number, roof: number, o: { w?: number; h?: number; smoke?: boolean } = {}): Thing => {
    const { w = 0.32, h = 0.42 } = o;
    const [d, high] = [0.28, 0.36];
    const slope = (x: number) => h + high * (1 - Math.abs(x) / w);
    const t = new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(x) - w, Math.abs(z) - d, (y - slope(x)) * 0.68, -y), [0, 0.38, 0], 0.62), (x, y, z, nx, _ny, nz) => {
        const front = nz > 0.6;
        const u = front ? x : z;
        const edge = front ? w - Math.abs(x) : d - Math.abs(z);
        if (edge < 0.03 || (front && slope(x) - y < 0.05)) return { mat: white, tone: 1.02 };
        if (front && Math.abs(x - 0.01) < 0.075 && y < 0.27) return Math.abs(x - 0.01) > 0.055 || y > 0.25 ? { mat: white, tone: 1.02 } : { mat: roof, tone: 0.8 };
        const pane = (cx: number, cy: number, a: number, b: number) => Math.max(Math.abs(u - cx) / a, Math.abs(y - cy) / b);
        const near = front ? Math.min(pane(-0.19, 0.25, 0.062, 0.075), pane(0.2, 0.25, 0.062, 0.075), pane(0, h + 0.1, 0.055, 0.065)) : Math.abs(nx) > 0.6 ? pane(0, 0.25, 0.08, 0.075) : 9;
        if (near < 1) return { mat: window, tone: 1 };
        if (near < 1.4) return { mat: white, tone: 1.02 };
        return { mat: wall, tone: fract((y + 9) / 0.075) < 0.22 ? 0.8 : 1.02 };
      })
      .add(shape((x, y, z) => Math.max(Math.abs(y - slope(x) - 0.045) - 0.045, Math.abs(x) - w - 0.085, Math.abs(z) - d - 0.075) * 0.66, [0, h + 0.2, 0], 0.62), (x, y, z, _nx, ny, nz) => (nz > 0.6 && y < slope(x) + 0.05 ? { mat: roof, tone: 1.05 } : ny < -0.2 ? { mat: roof, tone: 0.7 } : { mat: snow, tone: 0.96 + 0.05 * noise(x * 6, y, z * 6) }))
      .lamp([0, 0.26, d + 0.3], { reach: 0.75, power: 0.9, group: 0 });
    if (o.smoke !== false) t.add(box(w * 0.55, h + 0.36, -0.08, 0.05, 0.15, 0.05, 0.008), { mat: rock, tone: 1 }).add(box(w * 0.55, h + 0.52, -0.08, 0.065, 0.022, 0.065, 0.01), snow).with(kit.smoke(60, "smoke", 0.075), [w * 0.55, h + 0.56, -0.08]);
    return t;
  };
  const homes: [number, number, number, number, number, number, boolean][] = [[-2.02, 0.2, red, teal, 0.5, 1.12, false], [1.02, -0.5, gold, red, 0.2, 1.16, true], [-0.62, -0.98, pink, teal, 0.32, 1.12, true], [1.52, 0.36, teal, red, 0.05, 0.98, true]];
  for (const [x, z, wall, roof, yaw, size, smoke] of homes) scene.put(home(wall, roof, { smoke }), [x, top(x, z) - 0.05, z], { yaw, size });

  const SCHOOL: Vec3 = [0.2, top(0.2, -0.55) - 0.04, -0.55];
  const bell = scene.part({ pivot: [SCHOOL[0], SCHOOL[1] + 1.32, SCHOOL[2] + 0.1], axis: [0, 0, 1] });
  scene.put(home(orange, red, { w: 0.36, h: 0.5, smoke: false }), SCHOOL, { yaw: 0.25, size: 1.1 });
  scene.add(box(SCHOOL[0], SCHOOL[1] + 0.92, SCHOOL[2] + 0.1, 0.15, 0.16, 0.13, 0.01), { mat: orange, tone: 1 });
  scene.add(together(...[-1, 1].flatMap((s) => [-1, 1].map((q) => pole([SCHOOL[0] + s * 0.12, SCHOOL[1] + 1.05, SCHOOL[2] + 0.1 + q * 0.1], [SCHOOL[0] + s * 0.12, SCHOOL[1] + 1.36, SCHOOL[2] + 0.1 + q * 0.1], 0.021)))), white);
  scene.add(cone(SCHOOL[0], SCHOOL[1] + 1.48, SCHOOL[2] + 0.1, 0.21, 0.01, 0.14), (_x, y) => (y > SCHOOL[1] + 1.4 ? { mat: snow, tone: 1 } : { mat: red, tone: 1 }));
  scene.add(melted(0.015, cone(SCHOOL[0], SCHOOL[1] + 1.2, SCHOOL[2] + 0.1, 0.09, 0.045, 0.065), sphere(SCHOOL[0], SCHOOL[1] + 1.26, SCHOOL[2] + 0.1, 0.05), sphere(SCHOOL[0], SCHOOL[1] + 1.12, SCHOOL[2] + 0.1, 0.028)), { mat: gold, tone: 1.05 }, { part: bell });
  const ding = scene.burst({ at: [SCHOOL[0], SCHOOL[1] + 1.2, SCHOOL[2] + 0.2], count: 22, mat: [gold, white], r: 0.026, speed: 0.75, gravity: 0.3, seconds: 1.4, spread: 1.4, wide: 0.05, way: [0, 0.4, 1] });

  const TOWER: Vec3 = [-1.45, top(-1.45, -0.6) - 0.05, -0.6];
  scene.add(cylinder(TOWER[0], TOWER[1] + 0.44, TOWER[2], 0.3, 0.46, 0.02), (x, y, z) => {
    const [a, h] = [Math.atan2(x - TOWER[0], z - TOWER[2]), y - TOWER[1]];
    if (Math.abs(h - 0.86) < 0.045) return { mat: gold, tone: 0.95 };
    const at = Math.abs(fract((a / Math.PI) * 2.5 + 0.12) - 0.5) * 0.38;
    if (h > 0.42 && h < 0.62 && at < 0.052) return { mat: window, tone: 1 };
    return { mat: white, tone: h < 0.12 ? 0.75 : 0.95 };
  });
  scene.add(box(TOWER[0] + 0.1, TOWER[1] + 0.16, TOWER[2] + 0.29, 0.085, 0.16, 0.025, 0.01), { mat: wood, tone: 1 });
  scene.lamp([TOWER[0] + 0.1, TOWER[1] + 0.5, TOWER[2] + 0.5], { reach: 0.8, power: 0.8, group: 0, halo: 0 });
  const DOME: Vec3 = [TOWER[0], TOWER[1] + 0.9, TOWER[2]];
  const dome = scene.part({ pivot: DOME });
  scene.add(shape((x, y, z) => Math.max(sphere(...DOME, 0.31).dist(x, y, z), DOME[1] - 0.01 - y), [DOME[0], DOME[1] + 0.14, DOME[2]], 0.34), (x, y, z) => {
    const [u, v] = [(x - DOME[0]) * 0.6 + (z - DOME[2]) * 0.8, (x - DOME[0]) * 0.8 - (z - DOME[2]) * 0.6];
    if (Math.abs(u) < 0.07 && v < 0.12) return { mat: black, tone: 1.4 };
    return { mat: teal, tone: fract((Math.atan2(z - DOME[2], x - DOME[0]) / Math.PI) * 6) < 0.16 ? 0.8 : 0.95 + 0.6 * (y - DOME[1]) };
  }, { part: dome });
  scene.add(together(pole([DOME[0] - 0.06, DOME[1] + 0.1, DOME[2] + 0.045], [DOME[0] - 0.42, DOME[1] + 0.44, DOME[2] + 0.31], 0.06, 0.075), pole([DOME[0] - 0.4, DOME[1] + 0.42, DOME[2] + 0.3], [DOME[0] - 0.47, DOME[1] + 0.49, DOME[2] + 0.35], 0.09)), (x) => ({ mat: gold, tone: fract((x + 9) / 0.12) < 0.3 ? 0.75 : 1.05 }), { part: dome });
  const wish = streak(scene, [2.6, 2.35, -1.2], [-2.7, 1.55, -0.4], [tails[1], gold, tails[0]], { seconds: 2.6, r: 0.055, count: 180 });

  // ── the pond ──
  const SKATER: Vec3 = [POND[0] + 0.1, top(POND[0], POND[2]) + 0.01, POND[2] + 0.02];
  const skater = scene.part({ pivot: [POND[0] - 0.02, SKATER[1], POND[2]] });
  scene.put(new Thing()
    .with(person(kit, { coat: pink, legs: white, skin, hat: "none" }), [0, 0, 0])
    .add(together(...[-1, 1].map((s) => capsule([s * 0.06, 0.29, 0], [s * 0.17, 0.34, 0.02], 0.02))), pink)
    .add(cone(0, 0.17, 0, 0.13, 0.05, 0.03), { mat: pink, tone: 1.2 })
    .add(melted(0.02, ellipsoid(0, 0.405, -0.012, 0.063, 0.046, 0.061), sphere(0, 0.46, -0.04, 0.03)), { mat: wood, tone: 0.9 }), SKATER, { yaw: 0.6, part: skater });
  const shavings = scene.burst({ at: [SKATER[0], SKATER[1] + 0.03, SKATER[2]], count: 60, mat: [white, ice], r: 0.022, speed: 0.75, gravity: 0.9, seconds: 1.8, spread: 2.2, wide: 0.06 });

  const SNOWMAN: Vec3 = [-0.92, top(-0.92, 1.12) - 0.02, 1.12];
  scene.put(new Thing()
    .add(together(sphere(0, 0.13, 0, 0.15), sphere(0, 0.34, 0, 0.112), sphere(0, 0.52, 0, 0.082)), { mat: white, tone: 1.02 })
    .add(together(sphere(0, 0.34, 0.112, 0.016), sphere(0, 0.4, 0.1, 0.016), sphere(-0.03, 0.54, 0.076, 0.014), sphere(0.03, 0.54, 0.076, 0.014)), black, { shadow: false })
    .add(cone(0, 0.515, 0.11, 0.02, 0.003, 0.04), { mat: orange, tone: 1.1 }, { shadow: false })
    .add(shape((x, y, z) => flat(flat(x, z) - 0.09, y - 0.435) - 0.03, [0, 0.435, 0], 0.13), { mat: red, tone: 1.05 })
    .add(together(pole([-0.1, 0.36, 0], [-0.27, 0.47, 0.03], 0.013), pole([0.1, 0.36, 0], [0.27, 0.43, 0.03], 0.013)), wood), SNOWMAN, { yaw: 0.35 });
  const helmet = scene.part({ pivot: [SNOWMAN[0], SNOWMAN[1] + 0.44, SNOWMAN[2]], axis: [Math.cos(0.35), 0, -Math.sin(0.35)] });
  for (let i = 0; i < 150; i += 1) {
    const y = 1 - (2 * (i + 0.5)) / 150;
    const [r, a] = [Math.sqrt(1 - y * y), i * 2.39996];
    if (y > -0.75) scene.disc({ at: [SNOWMAN[0] + Math.cos(a) * r * 0.158, SNOWMAN[1] + 0.535 + y * 0.158, SNOWMAN[2] + Math.sin(a) * r * 0.158], faces: [Math.cos(a) * r, y, Math.sin(a) * r], r: 0.0105, mat: glass, moves: DISC.part + helmet, light: [1, 1, 0, 0] });
  }
  scene.add(shape((x, y, z) => flat(flat(x - SNOWMAN[0], z - SNOWMAN[2]) - 0.115, y - SNOWMAN[1] - 0.425) - 0.02, [SNOWMAN[0], SNOWMAN[1] + 0.425, SNOWMAN[2]], 0.15), { mat: gold, tone: 1 }, { part: helmet });

  // ── the sledge ──
  const START: Vec3 = [0.06, top(0.06, track(0.06)) + 0.01, track(0.06)];
  const END: Vec3 = [-1.24, top(-1.24, track(-1.24)) + 0.01, track(-1.24)];
  const sledge = scene.part({ pivot: START, axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.05, 0.02, -0.13], [s * 0.05, 0.02, 0.13], 0.014), capsule([s * 0.05, 0.02, 0.13], [s * 0.05, 0.08, 0.18], 0.014)))), { mat: gold, tone: 0.9 })
    .add(box(0, 0.07, 0, 0.075, 0.014, 0.15, 0.006), { mat: red, tone: 1.1 })
    .with(person(kit, { coat: orange, legs: "dark", skin, hat: "hood", hatMat: orange, sits: true }), [0, 0.05, -0.06], 0, 0.8)
    .with(person(kit, { coat: teal, legs: "dark", skin, hat: "hood", hatMat: gold, sits: true, wave: true }), [0, 0.05, 0.06], 0, 0.66), START, { yaw: -1.6, part: sledge });
  const powder = scene.burst({ at: [END[0] - 0.05, END[1] + 0.04, END[2]], count: 60, mat: [white, snow], r: 0.03, speed: 0.75, gravity: 1.1, seconds: 1.8, spread: 1, wide: 0.08, way: [-0.6, 0.8, 0.2] });

  // ── a letter by rocket ──
  const POST: Vec3 = [-1.72, top(-1.72, 0.92) - 0.03, 0.92];
  scene.put(new Thing()
    .add(cylinder(0, 0.2, 0, 0.09, 0.2, 0.015), (_x, y, z, _nx, _ny, nz) => (nz > 0.6 && Math.abs(y - 0.29) < 0.016 && z > 0 ? black : { mat: red, tone: y < 0.06 ? 0.7 : 1 }))
    .add(melted(0.01, cylinder(0, 0.41, 0, 0.105, 0.016), sphere(0, 0.4, 0, 0.085)), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? { mat: snow, tone: 1 } : { mat: red, tone: 1.05 })), POST, { yaw: 0.4 });
  const PAD: Vec3 = [-1.38, top(-1.38, 1.08), 1.08];
  scene.add(together(cylinder(PAD[0], PAD[1] + 0.02, PAD[2], 0.13, 0.03, 0.01), pole([PAD[0] - 0.1, PAD[1], PAD[2]], [PAD[0] - 0.1, PAD[1] + 0.34, PAD[2]], 0.014)), { mat: steel, tone: 0.9 });
  const rocket = scene.part({ pivot: [PAD[0], PAD[1] + 0.2, PAD[2]] });
  scene.put(new Thing()
    .add(melted(0.012, ellipsoid(0, 0.2, 0, 0.062, 0.17, 0.062), cone(0, 0.08, 0, 0.05, 0.055, 0.05)), (_x, y) => (y > 0.27 ? { mat: red, tone: 1.05 } : { mat: white, tone: y < 0.07 ? 0.7 : 1.05 }))
    .add(together(...[0, 1, 2].map((k) => {
      const a = (k / 3) * Math.PI * 2 + 0.4;
      return pole([Math.cos(a) * 0.05, 0.13, Math.sin(a) * 0.05], [Math.cos(a) * 0.11, 0.03, Math.sin(a) * 0.11], 0.024, 0.014);
    })), { mat: red, tone: 1 })
    .add(box(0, 0.2, 0.062, 0.04, 0.028, 0.008), (x, y) => (Math.abs(Math.abs(x) * 0.7 - (y - 0.19)) < 0.009 ? { mat: red, tone: 1 } : { mat: gold, tone: 1.1 }), { shadow: false }), [PAD[0], PAD[1] + 0.02, PAD[2]], { yaw: 0.35, size: 1.12, part: rocket });
  const blast = scene.burst({ at: [PAD[0], PAD[1] + 0.05, PAD[2]], count: 80, mat: [tails[1], gold, orange], r: 0.042, speed: 0.75, gravity: 0.2, seconds: 1.9, spread: 1.6, wide: 0.06, light: [1, 1, 0, 0] });

  // ── a garden under glass ──
  const DOMED: Vec3 = [0.68, top(0.68, 0.72) - 0.02, 0.72];
  scene.add(cylinder(DOMED[0], DOMED[1] + 0.035, DOMED[2], 0.34, 0.05, 0.012), (x, _y, z, _nx, ny) => (ny > 0.5 && flat(x - DOMED[0], z - DOMED[2]) < 0.29 ? { mat: leaf, tone: 0.9 + 0.2 * noise(x * 9, 1, z * 9) } : { mat: steel, tone: 1 }));
  scene.put(new Thing()
    .add(pole([0, 0, 0], [0.01, 0.2, 0], 0.028, 0.02), wood)
    .add(uneven(melted(0.05, sphere(0, 0.33, 0, 0.12), sphere(-0.08, 0.28, 0.02, 0.08), sphere(0.08, 0.28, 0.02, 0.08)), 0.03, 9, 2), { mat: leaf, tone: 1.1 }), [DOMED[0], DOMED[1] + 0.07, DOMED[2]]);
  const fruit = scene.part({ pivot: DOMED, axis: [0, 0, 1] });
  for (const [x, y, z] of [[-0.09, 0.31, 0.1], [0.03, 0.42, 0.1], [0.1, 0.29, 0.1], [-0.02, 0.28, 0.13]]) scene.add(sphere(DOMED[0] + x, DOMED[1] + 0.07 + y, DOMED[2] + z, 0.033), { mat: orange, tone: 1.25 }, { part: fruit });
  for (let i = 0; i < 330; i += 1) {
    const y = (i + 0.5) / 330;
    const [r, a] = [Math.sqrt(1 - y * y), i * 2.39996];
    scene.disc({ at: [DOMED[0] + Math.cos(a) * r * 0.33, DOMED[1] + 0.07 + y * 0.52, DOMED[2] + Math.sin(a) * r * 0.33], faces: [Math.cos(a) * r, y, Math.sin(a) * r], r: 0.0095, mat: glass, light: [1, 1, 0, 0] });
  }
  for (const a of [0.3, 1.35, 2.4]) scene.add(shape((x, y, z) => {
    const across = Math.abs((x - DOMED[0]) * Math.sin(a) - (z - DOMED[2]) * Math.cos(a));
    return Math.max(Math.abs(flat(flat(x - DOMED[0], z - DOMED[2]) / 0.33, (y - DOMED[1] - 0.07) / 0.52) - 1) * 0.33 - 0.012, across - 0.012, DOMED[1] + 0.06 - y) * 0.7;
  }, [DOMED[0], DOMED[1] + 0.32, DOMED[2]], 0.45), { mat: steel, tone: 1.15 }, { shadow: false });
  scene.lamp([DOMED[0], DOMED[1] + 0.45, DOMED[2] + 0.1], { reach: 0.9, power: 1.1, group: 0, halo: 0.42 });

  // ── three children who weigh next to nothing here ──
  const kids = ([[-0.86, 0.12, red, 0.4], [-0.52, 0.06, teal, -0.2], [0.62, 0.04, pink, 0.5]] as const).map(([x, z, coat, yaw], i) => {
    const at: Vec3 = [x, top(x, z) - 0.01, z];
    const part = scene.part({ pivot: at, axis: [0, 0, 1] });
    scene.put(new Thing()
      .with(person(kit, { coat, legs: "dark", skin, hat: "hood", hatMat: coat, wave: true }), [0, 0, 0])
      .add(capsule([-0.05, 0.31, 0.03], [0.05, 0.31, 0.03], 0.03), { mat: i % 2 ? gold : white, tone: 1.05 }), at, { yaw, size: 0.8, part });
    return part;
  });

  // ── the bus ──
  const HEAD = -1.27;
  const BUS: Vec3 = [1.72, 0.32, 1.22];
  const R = 2.5;
  const bus = scene.part({ pivot: [BUS[0] - 0.295 * R, 0, BUS[2] - 0.955 * R], move: [0, 0.035, 0], beats: 6 });
  scene.put(new Thing()
    .add(box(0, 0, 0, 0.17, 0.155, 0.42, 0.07), (x, y, z, nx, _ny, nz) => {
      if (Math.abs(nx) > 0.6) {
        if (y > -0.01 && y < 0.105 && Math.abs(z) < 0.35) return [-0.22, 0.03, 0.24].some((at) => flat(z - at, y - 0.03) < 0.042 || (y < 0.01 && Math.abs(z - at) < 0.055)) ? { mat: wood, tone: 0.7 } : { mat: window, tone: 1 };
        return Math.abs(y + 0.055) < 0.022 ? { mat: white, tone: 1.05 } : { mat: orange, tone: y < -0.1 ? 0.75 : 1.1 };
      }
      if (nz > 0.6) return y > -0.02 && y < 0.1 && Math.abs(x) < 0.125 ? { mat: window, tone: 1.05 } : { mat: orange, tone: 1.1 };
      return y > 0.1 ? { mat: white, tone: 1 } : { mat: orange, tone: 0.85 };
    })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.11, -0.065, 0.415, 0.032))), { mat: gold, tone: 1.2 }, { shadow: false })
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.2, -0.13, -0.3], [s * 0.2, -0.13, 0.02], 0.05), cone(s * 0.2, -0.13, -0.3, 0.04, 0.04, 0.02)))), { mat: steel, tone: 1.1 })
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.014, 0.14 - y, y - 0.34, Math.abs(z + 0.34 + 0.5 * (y - 0.15)) - 0.1 + 0.25 * (y - 0.14)) * 0.8, [0, 0.24, -0.38], 0.2), { mat: red, tone: 1.1 })
    .add(together(pole([0, 0.15, 0.2], [0, 0.27, 0.2], 0.01), sphere(0, 0.28, 0.2, 0.026)), { mat: gold, tone: 1.1 }), BUS, { yaw: HEAD, size: 1.12, part: bus });
  for (let i = 0; i < 26; i += 1) {
    const s = i % 2 ? 1 : -1;
    const [u, a] = [Math.floor(i / 2) / 13, i * 2.4];
    const [dx, dy, dz] = [s * 0.224 + Math.cos(a) * 0.02, -0.146 + Math.sin(a) * 0.02, -0.38 - u * 0.2];
    scene.disc({ at: [BUS[0] + dx * Math.cos(HEAD) + dz * Math.sin(HEAD), BUS[1] + dy, BUS[2] - dx * Math.sin(HEAD) + dz * Math.cos(HEAD)], faces: [0, 0, 1], r: 0.042 * (1 - 0.6 * u), mat: u < 0.4 ? tails[1] : tails[0], moves: DISC.part + bus, light: [1, 1, 0, 0] });
  }
  scene.lamp([BUS[0], BUS[1], BUS[2] + 0.1], { reach: 0.8, power: 0.8, group: 0, halo: 0, part: bus });
  const STOP: Vec3 = [1.2, top(1.2, 1.12) - 0.02, 1.12];
  scene.add(pole([STOP[0], STOP[1], STOP[2]], [STOP[0], STOP[1] + 0.52, STOP[2]], 0.018), steel);
  scene.add(shape((x, y, z) => {
    const [d, a] = [flat(x - STOP[0], y - STOP[1] - 0.56), Math.atan2(y - STOP[1] - 0.56, x - STOP[0])];
    return Math.max(d - 0.068 - 0.032 * Math.cos(5 * (a - Math.PI / 2)), Math.abs(z - STOP[2]) - 0.018) * 0.7;
  }, [STOP[0], STOP[1] + 0.56, STOP[2]], 0.12), { mat: gold, tone: 1.15 });
  scene.put(new Thing().with(person(kit, { coat: teal, legs: "dark", skin, hat: "cap", hatMat: red }), [0, 0, 0]).add(box(0.14, 0.06, 0.04, 0.05, 0.06, 0.03, 0.01), { mat: wood, tone: 1.1 }), [1.06, top(1.06, 0.98) - 0.01, 0.98], { yaw: 0.8, size: 0.86 });

  // ── the geyser ──
  const VENT: Vec3 = [0.74, top(0.74, 1.24), 1.24];
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - VENT[0], z - VENT[2]) - 0.15) - 0.07 + 0.25 * Math.max(0, y - VENT[1]), Math.abs(y - VENT[1] - 0.06) - 0.12) * 0.8, [VENT[0], VENT[1] + 0.06, VENT[2]], 0.28), { mat: ice, tone: 1.1 });
  scene.add(cylinder(VENT[0], VENT[1] + 0.02, VENT[2], 0.1, 0.02), { mat: crack, tone: 1.1 });
  scene.put(kit.steam(24, 0.08), [VENT[0], VENT[1] + 0.1, VENT[2]]);
  const spout = scene.burst({ at: [VENT[0], VENT[1] + 0.1, VENT[2]], count: 170, mat: [white, ice, tails[0]], r: 0.036, speed: 2.7, gravity: 2.0, seconds: 3, spread: 0.24, wide: 0.05 });

  // ── lamps along the way, and stars that pass ──
  for (const [x, z] of [[-0.98, 0.58], [0.36, 0.28], [-1.62, 0.52]]) scene.put(kit.lampPost(0.4, { reach: 0.95, power: 1.1 }), [x, top(x, z), z], { size: 0.85 });
  for (const [x, z, h] of [[-2.1, -0.42, 0.62], [-1.9, -0.72, 0.8], [0.1, -1.25, 0.95], [1.5, -0.72, 0.7], [1.82, -0.2, 0.45]]) scene.put(kit.pine(h, h * 0.36, { snow: 0.55 }), [x, top(x, z) - 0.02, z]);
  for (let i = 0; i < 46; i += 1) scene.disc({ at: [kit.between(-3.2, 3.6), kit.between(0.9, 2.5), kit.between(-1.8, -0.4)], faces: [0, 0, 1], r: kit.between(0.009, 0.016), mat: tails[1], moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  // ── what a person can touch ──
  scene.spot("Lift the snowman's glass helmet", [SNOWMAN[0], SNOWMAN[1] + 0.5, SNOWMAN[2]], 0.2, act.go(helmet, 3, { move: [0, 0.34, 0], turn: -0.5 }));
  scene.spot("Slide the sledge over the snow", [START[0], START[1] + 0.16, START[2]], 0.22, act.go(sledge, 4.4, { move: [END[0] - START[0], END[1] - START[1], END[2] - START[2]] }), act.bow(sledge, 1.7, [0, 0.05, 0]), act.burst(powder, 1.45));
  scene.spot("Send a letter by rocket", [PAD[0], PAD[1] + 0.24, PAD[2]], 0.22, act.burst(blast), act.go(rocket, 6, { move: [0.4, 3.4, -1.4], turn: 6.283 }), act.burst(blast, 5.2));
  scene.spot("Spin the skater on the pond", [SKATER[0], SKATER[1] + 0.25, SKATER[2]], 0.24, act.spin(skater, 3.4, 6), act.burst(shavings, 0.5), act.burst(shavings, 1.7));
  scene.spot("Drop the oranges under the glass", [DOMED[0], DOMED[1] + 0.35, DOMED[2]], 0.3, act.go(fruit, 3.6, { move: [0, -0.27, 0.06] }), act.hop(fruit, 0.4, 0.1, { after: 1.3 }), act.hop(fruit, 0.3, 0.05, { after: 1.7 }));
  scene.spot("Ring the school bell", [SCHOOL[0], SCHOOL[1] + 1.22, SCHOOL[2] + 0.1], 0.27, act.swing(bell, 2.8, { turn: 0.8 }), act.burst(ding, 0.1), act.burst(ding, 0.9));
  scene.spot("Set off the ice geyser", [VENT[0], VENT[1] + 0.12, VENT[2]], 0.26, act.burst(spout));
  scene.spot("Send the bus to a star", BUS, 0.44, act.spin(bus, 8, -1, { move: [0, 0.9, 0] }));
  scene.spot("Follow a star with the telescope", [DOME[0] - 0.12, DOME[1] + 0.2, DOME[2] + 0.1], 0.42, act.spin(dome, 3.2, 1), act.burst(wish, 1.9));
  scene.spot("Let the children leap over houses", [-0.69, top(-0.69, 0.1) + 0.2, 0.1], 0.28, ...kids.map((part, i) => act.hop(part, 3 + i * 0.4, 1.15 + 0.2 * i, { turn: i % 2 ? 0.3 : -0.25, after: i * 0.5 })));
  scene.spot("Switch the lights in the village", [-2.02, top(-2.02, 0.2) + 0.32, 0.26], 0.42, act.lamps(0));
  scene.spot("Light up the comet's tail", [2.25, -0.85, 0], 0.75, act.burst(flare), act.burst(flare, 1.6));
  return scene;
}
