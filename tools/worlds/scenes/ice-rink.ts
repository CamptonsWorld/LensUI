import { critterOf, whole } from "../critters";
import { burstOf, comes, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

/** The rink's outline seen from above: below 0 on the ice. */
const RINK = { z: 0.32, a: 2.2, b: 1.12, r: 0.62 };
const rink = (x: number, z: number) => {
  const [u, v] = [Math.abs(x) - RINK.a + RINK.r, Math.abs(z - RINK.z) - RINK.b + RINK.r];
  return flat(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - RINK.r;
};

export function iceRink(): Scene {
  const scene = new Scene("ice-rink", "Ice rink", { rock: "#6E7FA8", grass: "#5FC98C", wall: "#FFD6B0", roof: "#E8504F", wood: "#A8714C", water: "#4FA5EA", light: "#FFE08A", pine: "#1F6E78", cloth: "#EF4B55", bloom: "#FFA3CC", metal: "#93A3BD", snow: "#F6FCFF" });
  scene.about = "The last minutes of a hockey match, with full stands, a skater in the middle and a machine for the ice.";
  scene.words = "ice hockey skating figure skater sport winter puck goal stadium match crowd penguin dog snow hot chocolate";
  scene.view = { yaw: 0.26, pitch: 0.42, distance: 17, target: [0, 0.62, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFF2D8";
  scene.sky = skyLike("look-frost-bloom", { stops: ["#1C3F78", "#3C76BE", "#8FBCE8", "#E6F2FF"] });
  const kit = new Kit(scene, 417);
  const [white, black, red, blue, gold, dark, ice, metal, pink, wood] = [kit.mat("white", { glow: 0.35 }), kit.mat("black"), kit.mat("cloth", { glow: 0.3 }), kit.mat("blue", { surface: "water", gain: 0.95, glow: 0.3 }), kit.mat("brass", { glow: 0.35 }), kit.mat("dark"), kit.mat("ice", { surface: "snow", gain: 1.12, glow: 0.45 }), kit.mat("metal"), kit.mat("bloom", { glow: 0.4 }), kit.mat("wood")];
  const mats = kit.mat("mats", { surface: "rock", gain: 0.72 });
  const skin = kit.mat("skin", { surface: "wall", gain: 1, glow: 0.6 });

  // ── ice with its lines, and rubber mats round it ──
  const line = (d: number, wide: number) => Math.abs(d) < wide;
  kit.slab({ w: 2.72, d: 1.75, deep: 0.3, paint: (x, z) => {
    if (rink(x, z) > 0) return { mat: mats, tone: 0.95 + 0.15 * (fract(x / 0.3) < 0.08 || fract(z / 0.3) < 0.08 ? -1 : 0.4) };
    const [u, v] = [Math.abs(x), z - RINK.z];
    const middle = flat(x, v);
    if (line(x, 0.038) || line(u - 1.78, 0.026)) return { mat: red, tone: 1.1 };
    if (line(u - 0.72, 0.042) || line(middle - 0.44, 0.026) || middle < 0.06) return { mat: blue, tone: 1.15 };
    const spot = flat(u - 1.3, Math.abs(v) - 0.56);
    if (spot < 0.055 || line(spot - 0.26, 0.025)) return { mat: red, tone: 1.1 };
    if (flat(u - 1.78, v) < 0.32 && u < 1.78) return { mat: blue, tone: 1.35 };
    return { mat: ice, tone: 0.98 + 0.06 * noise(x * 2.2 + z, 3, z * 5) - (noise(x * 14, 1, z * 3) > 0.66 ? 0.06 : 0) };
  }, side: (_x, y) => ({ mat: y > -0.08 ? ice : metal, tone: y > -0.08 ? 0.85 : 0.6 }) });
  scene.add(shape((x, y, z) => {
    const high = z > RINK.z + 0.55 ? 0.13 : 0.13 + 0.17 * clamp((RINK.z + 0.55 - z) / 0.5, 0, 1);
    return Math.max(Math.abs(rink(x, z) - 0.03) - 0.032, y - high, -0.02 - y) * 0.9;
  }, [0, 0.14, RINK.z], 2.5), (x, y, z) => {
    if (y < 0.05) return { mat: gold, tone: 1 };
    const along = Math.abs(z - RINK.z) > 1 ? x : z * 1.6;
    if (y > 0.09 && y < 0.24 && z < RINK.z + 0.5) { const n = Math.floor((along + 9) / 0.62); if (fract((along + 9) / 0.62) < 0.72) return { mat: [red, blue, gold, pink][n % 4], tone: 1 }; }
    return { mat: white, tone: 1.02 };
  });

  // ── the goals ──
  const goal = (s: number) => {
    const x = s * 1.78;
    const [front, back] = [x, x + s * 0.22];
    const posts = [-0.24, 0.24].map((z) => RINK.z + z);
    scene.add(together(...posts.flatMap((z) => [pole([front, 0, z], [front, 0.32, z], 0.024), pole([front, 0.32, z], [back - s * 0.08, 0.32, z], 0.018), pole([back - s * 0.08, 0.32, z], [back, 0.02, z], 0.018)]), pole([front, 0.32, posts[0]], [front, 0.32, posts[1]], 0.024), pole([back, 0.03, posts[0]], [back, 0.03, posts[1]], 0.02)), { mat: red, tone: 1.15 });
    for (let k = 0; k <= 8; k += 1) for (let i = 0; i <= 5; i += 1) {
      const z = posts[0] + (k / 8) * 0.48;
      scene.disc({ at: [back - s * (0.08 * i) / 5, 0.03 + (i / 5) * 0.29, z], faces: [-s, 0.2, 0], r: 0.013, mat: white });
      if (i < 4) scene.disc({ at: [front + (s * (0.14 * i)) / 4, 0.325, z], faces: [0, 1, 0], r: 0.013, mat: white });
    }
  };
  goal(-1);
  goal(1);

  // ── people on skates ──
  const skater = (coat: number, helmet: number, o: { stick?: boolean; pads?: boolean; stripes?: number } = {}): Thing => {
    const t = new Thing()
      .add(together(capsule([-0.05, 0.05, 0.02], [-0.04, 0.17, 0], 0.032), capsule([0.06, 0.05, -0.02], [0.04, 0.17, 0], 0.032)), o.pads ? white : dark)
      .add(together(box(-0.05, 0.018, 0.03, 0.012, 0.018, 0.075), box(0.06, 0.018, -0.01, 0.012, 0.018, 0.075)), { mat: metal, tone: 1.2 })
      .add(melted(0.03, cone(0, 0.23, 0, 0.09, 0.075, 0.075), ellipsoid(0, 0.3, 0, 0.09, 0.045, 0.06)), (_x, y) => ({ mat: o.stripes !== undefined ? (fract(_x / 0.05) < 0.5 ? o.stripes : coat) : y > 0.195 && y < 0.225 ? white : coat, tone: 1 }))
      .add(sphere(0, 0.385, 0.005, 0.058), skin)
      .add(melted(0.02, ellipsoid(0, 0.41, -0.008, 0.066, 0.045, 0.066), box(0, 0.395, -0.03, 0.062, 0.03, 0.035, 0.02)), helmet);
    if (o.pads) t.add(together(box(-0.06, 0.12, 0.05, 0.042, 0.1, 0.022, 0.012), box(0.06, 0.12, 0.05, 0.042, 0.1, 0.022, 0.012)), { mat: white, tone: 1.05 });
    t.add(together(capsule([-0.08, 0.3, 0], [-0.11, 0.2, 0.08], 0.026), capsule([0.08, 0.3, 0], [0.1, 0.22, 0.09], 0.026)), { mat: coat, tone: 0.9 });
    if (o.stick) t.add(together(pole([0.08, 0.3, 0.05], [-0.2, 0.04, 0.18], 0.013), box(-0.24, 0.028, 0.19, 0.055, 0.022, 0.012)), wood);
    return t;
  };
  const SHOOT: Vec3 = [-0.42, 0, 0.42];
  const shooter = scene.part({ pivot: SHOOT, near: { reach: 0.3, at: [SHOOT[0], 0.25, SHOOT[2]], turn: 0.55 } });
  scene.put(skater(red, red, { stick: true }), SHOOT, { yaw: -0.9, size: 1.25, part: shooter });
  const PUCK: Vec3 = [-0.76, 0.03, 0.42];
  const puck = scene.part({ pivot: PUCK });
  scene.add(cylinder(...PUCK, 0.052, 0.026, 0.008), black, { part: puck });
  const KEEP: Vec3 = [-1.62, 0, RINK.z];
  const keeper = scene.part({ pivot: KEEP, near: { reach: 0.32, at: [KEEP[0], 0.25, KEEP[2]], move: [0.03, 0, 0.17] } });
  scene.put(skater(blue, blue, { stick: true, pads: true }), KEEP, { yaw: Math.PI / 2, size: 1.25, part: keeper });
  scene.put(skater(red, red, { stick: true, pads: true }), [1.62, 0, RINK.z], { yaw: -Math.PI / 2, size: 1.25, looks: 0.5 });
  scene.put(skater(blue, blue, { stick: true }), [-0.98, 0, 0.88], { yaw: 2.2, size: 1.25, looks: 0.7 });
  scene.put(skater(red, red, { stick: true }), [-1.12, 0, -0.32], { yaw: -0.6, size: 1.25, looks: 0.7 });
  scene.put(skater(blue, blue, { stick: true }), [0.66, 0, -0.42], { yaw: -1.2, size: 1.25, looks: 0.7 });
  scene.put(skater(white, black, { stripes: black }), [-0.2, 0, -0.5], { yaw: -0.3, size: 1.25, looks: 0.9 });

  // A figure skater in the middle, one leg behind them.
  const FIG: Vec3 = [0.36, 0, 0.34];
  const figure = scene.part({ pivot: FIG, near: { reach: 0.32, at: [FIG[0], 0.3, FIG[2]], turn: 2.6 } });
  scene.put(new Thing()
    .add(together(capsule([0, 0.04, 0], [0, 0.22, 0], 0.026), capsule([0, 0.22, 0], [0.02, 0.2, -0.2], 0.024)), skin)
    .add(together(box(0, 0.016, 0.02, 0.012, 0.016, 0.06), box(0.02, 0.2, -0.23, 0.012, 0.05, 0.014)), { mat: metal, tone: 1.25 })
    .add(together(cone(0, 0.235, 0, 0.13, 0.05, 0.03), melted(0.02, cone(0, 0.29, 0, 0.05, 0.045, 0.05), sphere(0, 0.335, 0, 0.045))), (_x, y) => ({ mat: pink, tone: y < 0.24 ? 1.15 : 0.95 }))
    .add(together(capsule([-0.05, 0.34, 0], [-0.18, 0.4, 0.03], 0.018), capsule([0.05, 0.34, 0], [0.18, 0.42, 0.0], 0.018)), skin)
    .add(sphere(0, 0.42, 0.005, 0.055), skin)
    .add(melted(0.02, ellipsoid(0, 0.44, -0.012, 0.06, 0.045, 0.058), sphere(0, 0.475, -0.05, 0.03)), wood), FIG, { yaw: 0.5, size: 1.3, part: figure });

  // Somebody's first time, holding on to a penguin.
  const NEW: Vec3 = [0.72, 0, 1.12];
  const beginner = scene.part({ pivot: NEW });
  scene.put(new Thing()
    .with(person(kit, { coat: gold, legs: blue, skin, hatMat: red }), [0, 0.02, -0.12])
    .add(melted(0.02, ellipsoid(0, 0.15, 0.1, 0.075, 0.14, 0.07), sphere(0, 0.29, 0.11, 0.055)), (x, y, z) => ({ mat: z > 0.13 && Math.abs(x) < 0.055 && y < 0.27 ? white : black, tone: 1.1 }))
    .add(together(cone(0, 0.285, 0.18, 0.02, 0.01, 0.012), ellipsoid(-0.04, 0.016, 0.14, 0.04, 0.016, 0.055), ellipsoid(0.04, 0.016, 0.14, 0.04, 0.016, 0.055)), gold)
    .add(together(capsule([-0.06, 0.25, -0.08], [-0.05, 0.26, 0.05], 0.02), capsule([0.06, 0.25, -0.08], [0.05, 0.26, 0.05], 0.02)), gold), NEW, { yaw: -1.2, size: 1.2, part: beginner });

  // A dog who isn't allowed in here.
  const DOG: Vec3 = [1.28, 0, 0.98];
  const dog = scene.part({ pivot: DOG, near: { reach: 0.3, at: [DOG[0], 0.12, DOG[2]], move: [-0.36, 0, -0.06], turn: 2.4 } });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0, 0.09, 0, 0.075, 0.055, 0.14), sphere(0, 0.17, 0.14, 0.07), ellipsoid(0, 0.15, 0.215, 0.035, 0.03, 0.035), capsule([-0.05, 0.05, 0.08], [-0.15, 0.022, 0.15], 0.022), capsule([0.05, 0.05, 0.08], [0.15, 0.022, 0.13], 0.022), capsule([-0.05, 0.05, -0.08], [-0.15, 0.022, -0.14], 0.022), capsule([0.05, 0.05, -0.08], [0.15, 0.022, -0.16], 0.022), capsule([0, 0.11, -0.12], [0.04, 0.2, -0.2], 0.018)), (x, _y, z) => ({ mat: fract(x * 4 + z * 3.1 + 0.2) < 0.36 ? wood : white, tone: 1 }))
    .add(together(ellipsoid(-0.065, 0.17, 0.12, 0.022, 0.055, 0.035), ellipsoid(0.065, 0.17, 0.12, 0.022, 0.055, 0.035)), wood)
    .add(together(sphere(0, 0.165, 0.247, 0.016), sphere(-0.03, 0.195, 0.2, 0.012), sphere(0.03, 0.195, 0.2, 0.012)), black), DOG, { yaw: -0.4, size: 1.2, part: dog });

  // ── the home team's bear, who skates to whoever points ──
  const BEAR: Vec3 = [-1.5, 0.035, 1.2];
  const mascot = whole(critterOf(kit, "bear", { fur: white, pale: white, coat: red, scarf: blue, left: "up", right: "side" }));
  for (const s of [-1, 1]) mascot.add(box(s * 0.05, -0.014, 0.01, 0.013, 0.016, 0.085), { mat: metal, tone: 1.2 });
  const { who: bear } = comes(scene, mascot, BEAR, { yaw: 1.2, size: 1.75, waddles: [0.13, 0.95], from: [-1.75, BEAR[1], 1.18], to: [0.3, BEAR[1], 1.26], speed: 2.0, strolls: 6 });
  scene.spot("Let the bear do a pirouette", { who: bear, at: [BEAR[0], 0.4, BEAR[2]] }, 0.3, act.spin({ who: bear, through: BEAR, along: [0, 1, 0] }, 2.4, 4), act.hop({ who: bear }, 0.9, 0.3, { after: 0.7 }));

  // ── the ice machine ──
  const MACH: Vec3 = [1.32, 0, -0.42];
  const machine = scene.part({ pivot: MACH });
  scene.put(new Thing()
    .add(melted(0.015, box(0, 0.17, 0.02, 0.17, 0.1, 0.3, 0.02), box(0, 0.3, 0.14, 0.165, 0.09, 0.17, 0.02)), (x, y, z) => ({ mat: y < 0.12 ? dark : y < 0.17 ? gold : z > 0.3 && Math.abs(x) < 0.1 && y > 0.24 ? metal : blue, tone: 1.1 }))
    .add(together(...[-1, 1].flatMap((a) => [-0.17, 0.2].map((z) => tipped(cylinder(a * 0.16, 0.085, z, 0.085, 0.03, 0.012), [a * 0.16, 0.085, z], [0, 0, 1], Math.PI / 2)))), black)
    .add(together(box(0, 0.08, -0.36, 0.23, 0.055, 0.07, 0.015), pole([0, 0.28, -0.05], [0, 0.4, 0.0], 0.014)), red)
    .add(together(sphere(-0.11, 0.24, 0.325, 0.03), sphere(0.11, 0.24, 0.325, 0.03)), kit.mat("lit"))
    .with(person(kit, { coat: red, legs: dark, skin, hatMat: gold, sits: true }), [0, 0.27, -0.14]), MACH, { yaw: -Math.PI / 2, size: 1.15, part: machine });

  // ── the stands ──
  const ROWS = [0, 1, 2, 3].map((i) => ({ y: 0.34 + i * 0.2, z: -0.98 - i * 0.19 }));
  scene.add(together(...ROWS.map(({ y, z }) => box(-0.3, y / 2, z - 0.02, 1.98, y / 2, 0.115))), (x, y, _z, _nx, ny) => ({ mat: ny > 0.5 ? blue : metal, tone: ny > 0.5 ? (fract((x + 9) / 0.62) < 0.1 ? 1.4 : 0.8) : fract(y / 0.2) < 0.2 ? 0.6 : 0.85 }));
  const crowd = [-1, 0, 1].map((k) => scene.part({ pivot: [-0.3 + k * 1.32, 0.5, -1.2], near: { reach: 0.95, at: [-0.3 + k * 1.32, 0.8, -1.25], move: [0, 0.08, 0] } }));
  const coats = [red, blue, gold, pink, kit.mat("mint", { surface: "grass", glow: 0.3 }), white, kit.mat("teal", { surface: "pine", glow: 0.3 })];
  ROWS.forEach(({ y, z }, row) => {
    for (let i = 0; i < 15; i += 1) {
      const x = -2.14 + i * 0.262 + (row % 2) * 0.1 + kit.between(-0.025, 0.025);
      const part = crowd[clamp(Math.floor((x + 2.28) / 1.32), 0, 2)];
      const coat = coats[Math.floor(kit.rnd() * coats.length)];
      const up = kit.rnd() < 0.3;
      scene.add(melted(0.03, cone(x, y + 0.07, z, 0.075, 0.05, 0.075), sphere(x, y + 0.13, z, 0.05)), coat, { part });
      scene.add(sphere(x, y + 0.215, z + 0.005, 0.055), (_px, py, pz) => ({ mat: py > y + 0.235 || pz < z - 0.02 ? (i % 3 ? wood : coat) : skin, tone: 1 }), { part });
      if (up) scene.add(together(capsule([x - 0.05, y + 0.13, z], [x - 0.1, y + 0.29, z + 0.03], 0.02), capsule([x + 0.05, y + 0.13, z], [x + 0.1, y + 0.29, z + 0.03], 0.02)), coat, { part });
    }
  });

  // ── the scoreboard: one figure turns into the next when the puck is in ──
  const B: Vec3 = [-0.3, 1.86, -1.62];
  scene.add(together(...[-0.72, 0.72].map((x) => pole([B[0] + x, 0, B[2] - 0.02], [B[0] + x, B[1], B[2] - 0.02], 0.04))), metal);
  scene.add(box(B[0], B[1], B[2], 0.92, 0.32, 0.06, 0.02), (x, y) => ({ mat: Math.max(Math.abs(x - B[0]) - 0.92, Math.abs(y - B[1]) - 0.32) > -0.05 ? red : black, tone: 1 }));
  const FIGURES: Record<string, string[]> = { "1": ["010", "110", "010", "010", "111"], "2": ["111", "001", "111", "100", "111"], "3": ["111", "001", "111", "001", "111"], ":": ["0", "1", "0", "1", "0"] };
  const lit = kit.mat("neon 0", { surface: "light", gain: 0.9, glow: 1, group: 0 });
  const figureAt = (c: string, x: number, deep: number, part?: number) => FIGURES[c].forEach((row, j) => [...row].forEach((on, i) => { if (on === "1") for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) scene.disc({ at: [B[0] + x + (i + a) * 0.078, B[1] + 0.165 - (j + b) * 0.082, B[2] + deep], faces: [0, 0, 1], r: 0.036, mat: lit, light: [1, 1, 0, 0], ...(part === undefined ? {} : { moves: 32 + part }) }); }));
  const before = scene.part({ pivot: B });
  const after = scene.part({ pivot: B, shown: [0, 0, 0.03] });
  figureAt("2", -0.55, 0.075, before);
  figureAt("3", -0.55, 0.045, after);
  figureAt(":", 0.0, 0.075);
  figureAt("1", 0.38, 0.075);
  const HORN: Vec3 = [B[0] + 1.08, B[1] + 0.08, B[2]];
  const horn = scene.part({ pivot: HORN, near: { reach: 0.24, turn: 0.18 } });
  scene.add(together(tipped(cone(HORN[0], HORN[1], HORN[2] + 0.06, 0.035, 0.13, 0.11), [HORN[0], HORN[1], HORN[2] + 0.06], [1, 0, 0], Math.PI / 2 - 0.15), pole([HORN[0] - 0.2, HORN[1], HORN[2]], [HORN[0], HORN[1], HORN[2]], 0.026)), (x, y, z, _nx, _ny, nz) => ({ mat: nz > 0.75 && flat(x - HORN[0], y - HORN[1]) < 0.105 ? dark : gold, tone: z > HORN[2] ? 1.1 : 0.9 }), { part: horn });

  // Teddy bears wait inside the stands until everybody throws theirs.
  const teddies = scene.part({ pivot: [-0.2, 0.3, -1.2], shown: [0, -0.28, 1.45] });
  [[-1.86, -1.3, 0.4], [-1.35, -1.05, -0.5], [-0.78, -1.46, 0.2], [-0.62, -1.02, 0.9], [-0.05, -1.3, -0.3], [0.42, -1.5, 0.6], [0.9, -1.1, -0.7], [1.28, -1.42, 0.1]].forEach(([x, z, yaw], i) => {
    const fur = [wood, gold, white, pink][i % 4];
    scene.put(new Thing()
      .add(melted(0.02, ellipsoid(0, 0.075, 0, 0.07, 0.075, 0.06), sphere(0, 0.18, 0.01, 0.062), sphere(-0.05, 0.23, 0, 0.026), sphere(0.05, 0.23, 0, 0.026), sphere(-0.05, 0.025, 0.07, 0.03), sphere(0.05, 0.025, 0.07, 0.03), capsule([-0.06, 0.12, 0.01], [-0.11, 0.07, 0.05], 0.022), capsule([0.06, 0.12, 0.01], [0.11, 0.07, 0.05], 0.022)), (_x, y, z) => ({ mat: fur, tone: z > 0.045 && y > 0.04 && y < 0.12 ? 1.3 : 1 }))
      .add(together(sphere(-0.022, 0.19, 0.066, 0.011), sphere(0.022, 0.19, 0.066, 0.011), sphere(0, 0.165, 0.072, 0.013)), black), [x, 0.29, z], { yaw, size: 0.95, part: teddies });
  });

  // ── a stall with something hot ──
  const H: Vec3 = [2.16, 0, -1.14];
  scene.add(together(box(H[0], 0.2, H[2], 0.38, 0.2, 0.2, 0.02), ...[-0.34, 0.34].map((x) => pole([H[0] + x, 0.3, H[2] - 0.12], [H[0] + x, 0.98, H[2] - 0.12], 0.024))), (x, y) => ({ mat: y > 0.37 ? wood : fract((x + 9) / 0.13) < 0.12 ? dark : wood, tone: y > 0.37 ? 1.25 : 0.95 }));
  scene.add(tipped(box(H[0], 1.0, H[2] + 0.02, 0.46, 0.025, 0.3, 0.01), [H[0], 1.0, H[2]], [1, 0, 0], 0.32), (x) => ({ mat: fract((x + 9) / 0.23) < 0.5 ? red : white, tone: 1.05 }));
  scene.put(person(kit, { coat: "leaf", legs: dark, skin, hatMat: white }), [H[0] - 0.02, 0.1, H[2] - 0.12], { yaw: -0.2, size: 1.25 });
  const CUP: Vec3 = [H[0] - 0.2, 0.4, H[2] + 0.1];
  const cup = scene.part({ pivot: CUP, near: { reach: 0.22, at: [CUP[0], CUP[1] + 0.1, CUP[2]], move: [0, 0.07, 0], turn: 0.8 } });
  scene.add(together(cone(CUP[0], CUP[1] + 0.07, CUP[2], 0.055, 0.075, 0.07), cylinder(CUP[0] + 0.24, CUP[1] + 0.035, CUP[2], 0.045, 0.035)), (_x, y) => ({ mat: y > CUP[1] + 0.125 ? wood : red, tone: y > CUP[1] + 0.125 ? 0.7 : 1.1 }), { part: cup });
  scene.put(kit.steam(7, 0.03), [CUP[0], CUP[1] + 0.16, CUP[2]]);

  // ── lights on poles, and a mirror ball that waits above the ice ──
  for (const [x, z, s] of [[-2.52, -1.3, 1], [1.76, -1.56, -1]]) {
    scene.add(together(pole([x, 0, z], [x, 1.95, z], 0.035), box(x + s * 0.05, 1.98, z + 0.03, 0.17, 0.1, 0.06, 0.01)), metal);
    for (let i = 0; i < 6; i += 1) scene.disc({ at: [x + s * 0.05 + ((i % 3) - 1) * 0.1, 1.94 + Math.floor(i / 3) * 0.085, z + 0.1], faces: [0, 0, 1], r: 0.045, mat: kit.mat("lit"), light: [1, 1, 0, 0] });
  }
  scene.lamp([-1.9, 1.7, -0.5], { reach: 3.4, power: 0.75, halo: 0 });
  scene.lamp([1.7, 1.7, 0.7], { reach: 3.4, power: 0.75, halo: 0 });
  scene.lamp([B[0], B[1] - 0.1, B[2] + 0.5], { reach: 1.5, power: 0.5, halo: 0 });
  scene.lamp([H[0], 0.85, H[2] + 0.25], { reach: 0.8, power: 0.6, halo: 0 });

  // ── what flies when something is touched ──
  const paper = scene.burst({ at: [-0.3, 1.5, -1.3], count: 170, mat: [red, blue, gold, pink, white], r: 0.036, speed: 1.15, gravity: 0.7, seconds: 3.6, spread: 1.2, wide: 1.1, way: [0, 1, 0.5] });
  const spray = scene.burst({ at: [SHOOT[0], 0.04, SHOOT[2]], count: 46, mat: white, r: 0.03, speed: 0.8, gravity: 1.6, seconds: 0.9, spread: 0.7, wide: 0.08, way: [-0.7, 0.7, 0.2] });
  const flakes = scene.burst({ at: [FIG[0], 0.05, FIG[2]], count: 90, mat: [white, pink, white], r: 0.03, speed: 0.75, gravity: 0.5, seconds: 2, spread: 1.4, wide: 0.12, way: [0, 1, 0] });
  const skid = scene.burst({ at: [DOG[0], 0.03, DOG[2]], count: 40, mat: white, r: 0.028, speed: 0.6, gravity: 1.2, seconds: 1, spread: 1.2, wide: 0.12, way: [0, 1, 0] });
  const shine = burstOf(scene, { speed: 0, gravity: 0, seconds: 7 }, Array.from({ length: 150 }, () => {
    const along = kit.rnd();
    return { at: [MACH[0] - 0.35 - along * 2.2, 0.022, MACH[2] + kit.between(-0.2, 0.2)] as Vec3, faces: [0, 1, 0] as Vec3, r: kit.between(0.04, 0.075), mat: white, light: [1, 1, 0, 0] as [number, number, number, number], start: along };
  }));
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const hearts = burstOf(scene, { speed: 0.02, gravity: -0.32, seconds: 2.4 }, [[-0.12, 0.3, 0], [0.16, 0.42, 0.8]].flatMap(([x, y, start]) => HEART.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [CUP[0] - 0.08 + x + i * 0.05, CUP[1] + y - j * 0.05, CUP[2] + 0.4] as Vec3, faces: [0.2, 0.2, 1] as Vec3, r: 0.034, mat: pink, start }] : [])))));

  // ── touches ──
  const cheer = (after: number) => crowd.flatMap((part, i) => [act.hop(part, 0.45, 0.12, { after: after + i * 0.08 }), act.hop(part, 0.45, 0.09, { after: after + 0.5 + i * 0.08 })]);
  scene.spot("Buy a hot chocolate", [CUP[0], CUP[1] + 0.1, CUP[2]], 0.2, act.hop(cup, 0.6, 0.12, { turn: Math.PI * 2 }), act.burst(hearts));
  scene.spot("Blow the horn", HORN, 0.22, act.swing(horn, 1.4, { turn: 0.3 }), act.hop(horn, 0.3, 0.05), act.burst(paper), ...cheer(0.2));
  scene.spot("Shoot the puck at the goal", [SHOOT[0] - 0.12, 0.2, SHOOT[2]], 0.28, act.swing(shooter, 1, { turn: 0.9 }), act.burst(spray, 0.12), act.go(puck, 5, { move: [-1.14, 0.06, -0.24], after: 0.16 }), act.go(keeper, 2.4, { move: [0.05, 0, 0.26], turn: 0.4, after: 0.35 }), act.go(before, 5, { move: [0, 0, -0.03], after: 0.8 }), act.go(after, 5, { move: [0, 0, 0.03], after: 0.8 }), act.hop(shooter, 0.5, 0.16, { after: 2 }), act.hop(shooter, 0.5, 0.16, { after: 2.6 }), act.swing(horn, 1.4, { turn: 0.3, after: 1.8 }), act.burst(paper, 1.9), ...cheer(2).slice(0, 4));
  scene.spot("Spin the figure skater", [FIG[0], 0.32, FIG[2]], 0.28, act.spin(figure, 3, 7), act.hop(figure, 1, 0.34, { after: 0.4 }), act.burst(flakes, 0.2));
  scene.spot("Push the beginner along", [NEW[0], 0.25, NEW[2]], 0.26, act.go(beginner, 5.4, { move: [-1.25, 0, 0.06] }), act.swing(beginner, 3.4, { turn: 0.55, after: 0.2 }));
  scene.spot("Slide the dog over the ice", [DOG[0], 0.12, DOG[2]], 0.24, act.go(dog, 5, { move: [-2.1, 0, -0.42] }), act.spin(dog, 2.6, 3), act.burst(skid));
  scene.spot("Send out the ice machine", [MACH[0], 0.22, MACH[2]], 0.32, ...roundTrip(machine, 7.4, [-2.5, 0, 0]), act.burst(shine, 0.3));
  scene.spot("Throw teddies on the ice", [1.12, 0.72, -1.2], 0.36, act.go(teddies, 7, { move: [0, -0.28, 1.45] }), act.hop(teddies, 2.4, 1.05), ...cheer(0));
  scene.spot("Start a wave in the stands", [-0.3, 0.85, -1.3], 0.7, ...crowd.flatMap((part, i) => [0, 1.5, 3].map((t) => act.hop(part, 0.8, 0.2, { after: t + i * 0.42 }))));
  scene.spot("Switch the floodlights", [-2.48, 1.9, -1.25], 0.34, act.lamps(0));
  return scene;
}
