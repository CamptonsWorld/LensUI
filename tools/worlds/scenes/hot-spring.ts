import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, sphere, tipped, together, type Vec3 } from "../shapes";

export function hotSpring(): Scene {
  const scene = new Scene("hot-spring", "Hot spring", { rock: "#64748E", grass: "#6FA884", wall: "#EAD8BC", roof: "#46506E", wood: "#8E5C42", water: "#6AD0D6", light: "#FFC468", pine: "#2E6058", cloth: "#D93F4B", bloom: "#F28E80", metal: "#98A4B8", snow: "#F0F7FF" });
  scene.about = "Monkeys and a capybara in warm water, snow all around, and a bathhouse with lanterns.";
  scene.words = "japan japanese onsen winter spa bath pool animals sake";
  scene.view = { yaw: 0.36, pitch: 0.42, distance: 17, target: [0, 0.4, 0] };
  scene.key = [-0.5, 0.62, 0.6];
  scene.sky = skyLike("nature-moon-sea", { handles: [{ x: 0.2, y: 0.6 }], params: { a: 0.22, b: 0.8, c: 0.7 }, stops: ["#070B1E", "#16244A", "#3F5C98", "#B4CCF0", "#FFFFFF"], brightness: 0.85 });
  scene.air.fall = [0.16, 0.5, 8];
  const kit = new Kit(scene, 2411);
  const [snow, white, black, wood, face, iron, yuzu, cloth] = [kit.mat("snow", { gain: 1.42 }), kit.mat("white"), kit.mat("black"), kit.mat("wood"), kit.mat("bloom", { gain: 1.0, grain: 0.05 }), kit.mat("iron"), kit.mat("brass", { gain: 1.0 }), kit.mat("cloth")];
  kit.mat("water", { gain: 1.35, glow: 0.22 });
  const [fur, brown] = [kit.mat("fur", { surface: "wall", gain: 1.0, grain: 0.16 }), kit.mat("capybara", { surface: "wood", gain: 1.5, grain: 0.14 })];

  // ── snow with a pool in it, and a hill behind ──
  const mid: [number, number] = [-0.02, 0.7];
  const pool = (x: number, z: number) => { const [u, v] = [(x - mid[0]) / 1.62, (z - mid[1]) / 1.12]; const a = Math.atan2(v, u); return (flat(u, v) - 1 - 0.07 * Math.sin(a * 3 + 0.6) - 0.05 * Math.sin(a * 5)) * 1.05; };
  const hill = (x: number, z: number) => (pool(x, z) < 0 ? -0.34 : 0.05 * Math.min(1, pool(x, z) * 5)) + 0.55 * Math.exp(-((x + 1.9) ** 2 + (z + 1.6) ** 2) / 0.9) + 0.18 * Math.exp(-((x - 2.2) ** 2 + (z + 1.4) ** 2) / 0.8);
  const { ground, edge } = kit.island({ r: 2.72, seed: 53, deep: 1.7, uneven: 0.8, hill, top: "snow", skin: "snow", paint: (x, z) => (pool(x, z) < 0.03 ? kit.mat("rock") : { mat: snow, tone: 0.94 + 0.07 * noise(x * 2, 1, z * 2) }) });
  const inside = (x: number, z: number, near = 0.2) => flat(x, z) < edge(x, z) - near;
  kit.pool((x, z) => pool(x, z) + 0.02, -0.07, mid, 1.95);
  const wet = -0.05;
  // Stones all around its rim, with snow on them.
  for (let i = 0; i < 25; i++) {
    const a = (i / 25) * 6.2832;
    let out = 0.4;
    while (pool(mid[0] + Math.cos(a) * out, mid[1] + Math.sin(a) * out) < 0.06) out += 0.02;
    const [x, z] = [mid[0] + Math.cos(a) * out, mid[1] + Math.sin(a) * out];
    if (inside(x, z, 0.05)) scene.put(kit.boulder(0.13 + 0.1 * shadeOf(i, 3), i + 2, { moss: i % 3 ? "snow" : null }), [x, -0.02, z], { yaw: i });
  }

  // ── the bathhouse: planks, a slate roof under snow, a curtain in its door ──
  const H: Vec3 = [0.86, 0.04, -1.42];
  const house = kit.house({ w: 0.82, d: 0.42, h: 0.6, roof: 0.46, eave: 0.17, walls: "planks", roofMat: kit.mat("roof"), snow: 0.55, door: null, windows: [["front", -0.52, 0.36, 0.13, 0.13], ["front", 0.52, 0.36, 0.13, 0.13]] });
  house.add(box(0, 0.05, 0.56, 0.86, 0.035, 0.16, 0.01), (x) => ({ mat: wood, tone: fract((x + 9) / 0.12) < 0.12 ? 0.7 : 1.15 }));
  house.add(box(0, 0.28, 0.4, 0.19, 0.24, 0.05, 0.005), { mat: kit.mat("dark"), tone: 0.7 }).add(box(0, 0.3, 0.45, 0.16, 0.22, 0.012), kit.mat("lit"), { shadow: false });
  for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) if (i !== 5 && i !== 6 || j < 1) house.disc({ at: [-0.18 + i * 0.033, 0.5 - j * 0.032, 0.475], faces: [0, 0.1, 1], r: 0.022, mat: flat(i - 2.5, j - 3) < 1.4 || flat(i - 8.5, j - 3) < 1.4 ? white : cloth, moves: DISC.sway, start: 0.1 + j * 0.06 });
  for (const s of [-1, 1]) house.with(kit.paperLantern(0.075, { cord: 0.04 }), [s * 0.27, 0.6, 0.52]);
  scene.put(house, H, { yaw: -0.1, size: 1.12 });
  scene.lamp([H[0], 0.45, H[2] + 1.0], { reach: 1.6, power: 0.9 });
  scene.lamp([0.1, 0.75, 0.75], { reach: 1.9, power: 0.75 });

  // ── pines under snow, a fence of bamboo, two stone lanterns ──
  for (const [x, z, h, r] of [[-1.88, -1.42, 1.75, 0.6], [-0.62, -1.92, 1.35, 0.46], [2.2, -0.62, 1.12, 0.42], [-2.42, -0.35, 0.82, 0.33]]) if (inside(x, z, -0.1)) scene.put(kit.pine(h, r, { snow: 0.62 }), [x, ground(x, z), z], { yaw: x * 3 });
  const bamboo = kit.mat("bamboo", { surface: "light", gain: 0.6, grain: 0.1 });
  for (let i = 0; i < 17; i++) { const [x, z] = [-1.32 + i * 0.082, -1.32 - 0.05 * Math.sin(i * 0.4)]; const h = 0.6 + 0.05 * shadeOf(i, 6); const y = ground(x, z); scene.add(pole([x, y - 0.05, z], [x, y + h, z], 0.032), (_x, Y) => ({ mat: bamboo, tone: fract((Y + shadeOf(i) * 0.1) / 0.19) < 0.1 ? 0.6 : 1 })); scene.add(ellipsoid(x, y + h + 0.012, z, 0.042, 0.025, 0.042), snow); }
  const lantern = (): Thing =>
    new Thing()
      .add(together(cylinder(0, 0.04, 0, 0.15, 0.04, 0.02), pole([0, 0.06, 0], [0, 0.34, 0], 0.052), cylinder(0, 0.36, 0, 0.12, 0.028, 0.01)), { mat: kit.mat("rock"), tone: 1.05 })
      .add(box(0, 0.46, 0, 0.082, 0.072, 0.082, 0.01), (x, y, z) => (Math.max(Math.min(Math.abs(x), Math.abs(z)), Math.abs(y - 0.46)) < 0.045 ? kit.mat("lit") : { mat: kit.mat("rock"), tone: 1 }))
      .add(cone(0, 0.58, 0, 0.17, 0.03, 0.05), { mat: kit.mat("rock"), tone: 0.95 })
      .add(ellipsoid(0, 0.625, 0, 0.13, 0.05, 0.13), snow)
      .lamp([0, 0.47, 0], { reach: 1.15, power: 1.25, halo: 0.45 });
  const L: Vec3 = [-2.0, ground(-2.0, -0.1), -0.1];
  scene.put(lantern(), L, { yaw: 0.4, size: 1.1 });
  scene.put(lantern(), [2.08, ground(2.08, 0.32), 0.32], { yaw: -0.3 });

  // ── the pipe that fills it: hot water runs from bamboo into the pool ──
  const S: Vec3 = [-0.62, 0.34, -0.42];
  scene.put(kit.boulder(0.34, 31, { moss: "snow" }), [S[0] - 0.12, 0, S[2] - 0.3]);
  scene.add(tipped(cylinder(S[0], S[1], S[2] - 0.2, 0.045, 0.28), [S[0], S[1], S[2] - 0.2], [1, 0, 0], Math.PI / 2 + 0.14), (_x, _y, z) => ({ mat: bamboo, tone: fract((z + 9) / 0.17) < 0.12 ? 0.6 : 1.1 }));
  for (let i = 0; i < 150; i++) scene.disc({ at: [S[0] + kit.between(-0.03, 0.03), S[1] - 0.05, S[2] + 0.08], faces: [0, 0.25, 1], r: kit.between(0.022, 0.034), mat: kit.mat(i % 3 ? "splash" : "foam"), moves: DISC.fall, start: kit.rnd(), light: [1, 0.85, 0.2, 0] });

  // ── monkeys: grey fur, red faces, up to the chest in the water ──
  const monkey = (o: { towel?: boolean; arms?: "up" | "down" | "throw"; eyes?: boolean; size?: number } = {}): Thing => {
    const t = new Thing()
      .add(melted(0.05, ellipsoid(0, 0.12, -0.01, 0.13, 0.17, 0.11), sphere(0, 0.35, 0, 0.108), ellipsoid(-0.1, 0.33, 0.02, 0.028, 0.035, 0.02), ellipsoid(0.1, 0.33, 0.02, 0.028, 0.035, 0.02)), (_x, y, z) => ({ mat: fur, tone: y > 0.36 ? 1.08 : z > 0.05 ? 1.12 : 0.92 }))
      .add(ellipsoid(0, 0.34, 0.07, 0.072, 0.072, 0.052), { mat: face, tone: 1 })
      .add(ellipsoid(0, 0.315, 0.112, 0.036, 0.026, 0.02), { mat: face, tone: 1.2 }, { shadow: false });
    if (o.eyes === false) t.add(together(capsule([-0.045, 0.365, 0.116], [-0.018, 0.362, 0.12], 0.008), capsule([0.018, 0.362, 0.12], [0.045, 0.365, 0.116], 0.008)), black, { shadow: false });
    else t.add(together(sphere(-0.03, 0.365, 0.114, 0.013), sphere(0.03, 0.365, 0.114, 0.013)), black, { shadow: false });
    for (const s of [-1, 1]) {
      const up = o.arms === "up" || (o.arms === "throw" && s > 0);
      t.add(up ? capsule([s * 0.11, 0.2, 0], [s * 0.2, 0.42, 0.04], 0.034) : capsule([s * 0.11, 0.2, 0.01], [s * 0.13, 0.03, 0.09], 0.036), { mat: fur, tone: 0.95 });
      t.add(sphere(...(up ? ([s * 0.21, 0.44, 0.045] as Vec3) : ([s * 0.13, 0.02, 0.1] as Vec3)), 0.032), face);
    }
    if (o.towel) t.add(box(0, 0.465, 0, 0.082, 0.02, 0.06, 0.012), (x) => (Math.abs(x) > 0.055 ? kit.mat("water") : white));
    return t;
  };
  const bathe = (x: number, z: number, yaw: number, o: Parameters<typeof monkey>[0], start: number, size = 1) => {
    const at: Vec3 = [x, wet - 0.12, z];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.025, move: [0, 0.012, 0], beats: 2, start });
    scene.put(monkey(o), at, { yaw, size, part, looks: 0.9 });
    return part;
  };
  const bathers = [bathe(-0.98, 0.52, 0.6, { towel: true, eyes: false }, 0, 1.62), bathe(0.12, 0.2, 0.3, { arms: "up" }, 2, 1.6), bathe(1.12, 0.66, 0.0, { eyes: false }, 4, 1.66)];
  bathe(0.72, 0.42, 0.2, {}, 1, 1.1);
  // One on the bank with a snowball.
  const T: Vec3 = [-1.96, ground(-1.96, 1.05) + 0.02, 1.05];
  const thrower = scene.part({ pivot: T, axis: [0.5, 0, -1] });
  scene.put(monkey({ arms: "throw" }).add(together(capsule([-0.06, 0.03, 0.02], [-0.09, 0.02, 0.13], 0.04), capsule([0.06, 0.03, 0.02], [0.09, 0.02, 0.13], 0.04)), { mat: fur, tone: 0.95 }), T, { yaw: 0.95, size: 1.45, part: thrower });
  const B: Vec3 = [T[0] + 0.21 * Math.cos(0.95) * 1.45 + 0.05, T[1] + 0.73, T[2] - 0.21 * Math.sin(0.95) * 1.45 + 0.03];
  const ball = scene.part({ pivot: B });
  scene.add(sphere(...B, 0.08), snow, { part: ball });
  for (let i = 0; i < 5; i++) scene.add(sphere(T[0] - 0.3 + 0.07 * (i % 3), T[1] + 0.03 + (i > 2 ? 0.08 : 0), T[2] + 0.22 + 0.04 * (i % 2), 0.055), snow);

  // ── the capybara, with a yuzu on its head ──
  const C: Vec3 = [-0.1, wet - 0.12, 1.12];
  const swims = scene.follower({ home: C, front: [Math.sin(0.85), 0, Math.cos(0.85)], from: [-0.86, C[1], 1.05], to: [0.4, C[1], 1.32], speed: 0.55, strolls: 25 });
  const capy = scene.part({ pivot: C, move: [0, 0.012, 0], beats: 2, start: 1, with: { who: swims } });
  scene.put(
    new Thing()
      .add(melted(0.06, ellipsoid(0, 0.08, -0.12, 0.17, 0.17, 0.27), box(0, 0.25, 0.17, 0.078, 0.08, 0.13, 0.05)), (_x, y, z) => ({ mat: brown, tone: z > 0.27 ? 0.78 : 0.95 + 0.3 * Math.max(0, y) }))
      .add(together(ellipsoid(-0.07, 0.345, 0.06, 0.024, 0.026, 0.014), ellipsoid(0.07, 0.345, 0.06, 0.024, 0.026, 0.014)), { mat: brown, tone: 0.8 })
      .add(together(capsule([-0.082, 0.285, 0.15], [-0.08, 0.283, 0.185], 0.01), capsule([0.082, 0.285, 0.15], [0.08, 0.283, 0.185], 0.01), sphere(-0.03, 0.27, 0.302, 0.011), sphere(0.03, 0.27, 0.302, 0.011)), black, { shadow: false }),
    C,
    { yaw: 0.85, size: 1.55, part: capy }
  );
  const Y: Vec3 = [C[0] + Math.sin(0.85) * 0.26, C[1] + 0.59, C[2] + Math.cos(0.85) * 0.26];
  const fruit = scene.part({ pivot: Y, move: [0, 0.012, 0], beats: 2, start: 1, with: { who: swims } });
  scene.add(sphere(...Y, 0.08), (_x, y) => ({ mat: yuzu, tone: y > Y[1] + 0.055 ? 0.6 : 1.05 }), { part: fruit });
  scene.add(ellipsoid(Y[0] + 0.03, Y[1] + 0.075, Y[2], 0.04, 0.01, 0.02), kit.mat("leaf"), { part: fruit });
  const floats = scene.part({ pivot: [mid[0], 0, mid[1]], swing: 0.06, move: [0.03, 0.01, 0.02], beats: 1 });
  for (const [x, z] of [[-0.62, 0.98], [-0.82, 1.14], [0.52, 0.86], [-1.2, 0.98], [0.82, 0.08], [-0.42, 0.42], [0.95, 1.32]]) scene.add(sphere(x, wet + 0.02, z, 0.058), (_x, y) => ({ mat: yuzu, tone: y > wet + 0.065 ? 0.65 : 1.02 }), { part: floats });
  // A tray with a bottle and two cups that floats along.
  const Q: Vec3 = [0.72, wet + 0.02, 1.2];
  const tray = scene.part({ pivot: Q, move: [0.02, 0.01, 0], beats: 2, start: 3, near: { reach: 0.3, move: [0.13, 0, -0.07], turn: 0.7 } });
  scene.put(new Thing().add(cylinder(0, 0, 0, 0.16, 0.022, 0.008), (x, _y, z) => ({ mat: wood, tone: flat(x, z) > 0.135 ? 1.3 : 1.05 })).add(melted(0.015, cylinder(-0.04, 0.08, -0.02, 0.036, 0.06, 0.015), cylinder(-0.04, 0.16, -0.02, 0.016, 0.03)), white).add(together(cylinder(0.05, 0.045, 0.03, 0.022, 0.022), cylinder(0.06, 0.045, -0.05, 0.022, 0.022)), kit.mat("water")), Q, { part: tray });

  // ── a bucket, sandals, steam, snow in the air ──
  scene.put(new Thing().add(cone(0, 0.08, 0, 0.09, 0.11, 0.08), (x, y, z) => (Math.abs(y - 0.05) < 0.014 ? iron : { mat: wood, tone: fract((Math.atan2(z, x) / 6.2832) * 12) < 0.14 ? 0.75 : 1.2 })).add(cylinder(0, 0.15, 0, 0.09, 0.01), white), [1.72, ground(1.72, 1.52), 1.52]);
  for (const s of [-1, 1]) scene.add(ellipsoid(H[0] + 0.05 + s * 0.06, 0.1, H[2] + 0.72, 0.03, 0.014, 0.065), cloth);
  scene.put(kit.cat("ginger", {}), [H[0] - 0.56, 0.12, H[2] + 0.62], { yaw: 0.3, size: 0.95, looks: 0.5 });
  for (const [x, z] of [[-0.9, 0.75], [-0.35, 0.4], [0.3, 0.6], [0.85, 0.35], [0.4, 1.2], [-0.5, 1.15], [0.0, 0.1]]) for (const d of kit.steam(17, 0.2).discs) scene.disc({ ...d, at: [x + d.at[0], wet + 0.02, z + d.at[2]] });
  kit.falling(230, [2.4, 2.2], (x, z) => (pool(x, z) < 0 ? wet : ground(x, z)), ["snow"], { r: 0.022, height: 3.1, sway: 0.07, wind: 0.25, times: 2, inside: (x, z) => inside(x, z, 0.1) });

  const drops = [kit.mat("splash"), white, kit.mat("splash")];
  const splash = scene.burst({ at: [0.2, 0.0, 0.45], count: 170, mat: drops, r: 0.036, speed: 1.45, gravity: 3.2, seconds: 1.15, spread: 1.2, wide: 0.5 });
  const hit = scene.burst({ at: [0.2, 0.42, 0.28], count: 50, mat: snow, r: 0.034, speed: 1.0, gravity: 2.2, seconds: 0.8, ball: true, wide: 0.05 });
  const dive = scene.burst({ at: [C[0], 0.0, C[2]], count: 60, mat: drops, r: 0.028, speed: 0.75, gravity: 2.0, seconds: 0.8, spread: 0.9, wide: 0.14 });
  const pineAt: Vec3 = [-1.88, ground(-1.88, -1.42) + 0.95, -1.42];
  const flurry = scene.burst({ at: pineAt, count: 200, mat: snow, r: 0.038, speed: 0.55, gravity: 1.3, seconds: 1.5, spread: 1.6, up: 0.1, wide: 0.4 });
  const gush = scene.burst({ at: [S[0], S[1], S[2] + 0.1], count: 120, mat: drops, r: 0.034, speed: 1.0, gravity: 2.8, seconds: 0.9, spread: 0.25, way: [0, 0.25, 1], wide: 0.03 });
  scene.spot("Splash the monkeys", [0.2, 0.2, 0.25], 0.42, act.burst(splash, 0.1), act.burst(splash, 0.75), ...bathers.map((b, i) => act.hop(b, 0.7, 0.16, { after: i * 0.15 })));
  scene.spot("Throw a snowball", [T[0], T[1] + 0.35, T[2]], 0.38, act.swing(thrower, 0.7, { turn: 0.5 }), act.go(ball, 2.4, { move: [0.12 - B[0], 0.45 - B[1], 0.32 - B[2]], after: 0.15 }), act.bow(ball, 0.95, [0, 0.5, 0], 0.15), act.burst(hit, 1.0), act.swing(bathers[1], 0.9, { turn: 0.3, after: 1.0 }));
  scene.spot("Dip the capybara", { who: swims, at: [C[0] + 0.08, 0.2, C[2]] }, 0.36, act.go(capy, 4, { move: [0, -0.34, 0] }), act.go(fruit, 4, { move: [0, Y[1] > 0 ? wet + 0.03 - Y[1] : 0, 0] }), act.burst(dive, 0.5), act.burst(dive, 3.0));
  scene.spot("Send the tray round", [Q[0], 0.08, Q[2]], 0.22, act.go(tray, 7, { move: [-0.5, 0, -0.42], turn: 4 }));
  scene.spot("Shake the pine", [pineAt[0], pineAt[1], pineAt[2]], 0.5, act.burst(flurry), act.burst(flurry, 0.5));
  scene.spot("Turn up the hot water", [S[0], S[1], S[2]], 0.28, act.burst(gush), act.burst(gush, 0.4), act.burst(gush, 0.8), act.burst(gush, 1.2));
  scene.spot("Switch the lanterns", [L[0], L[1] + 0.5, L[2]], 0.3, act.lamps(0));
  return scene;
}
