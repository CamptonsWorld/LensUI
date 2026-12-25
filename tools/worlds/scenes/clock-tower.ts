import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function clockTower(): Scene {
  const scene = new Scene("clock-tower", "Clock tower", { rock: "#8A8496", grass: "#6E9A5A", wall: "#EBD9B8", roof: "#3F8C82", wood: "#7C5140", water: "#58B4DC", light: "#FFD27C", pine: "#4C7A50", cloth: "#D9564A", bloom: "#F49AB0", metal: "#6A7088", snow: "#FBF3E4" });
  scene.about = "A town square whose clock shows the real time. The bell rings, the pigeons fly up, the fountain plays.";
  scene.words = "watch hours village europe market birds bicycle evening";
  scene.view = { yaw: 0.44, pitch: 0.3, distance: 17, target: [0, 1.15, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("light-dawn-line", { stops: ["#1B1B4B", "#5A4A8E", "#C9739C", "#FFB07C", "#FFE9BE"], brightness: 1 });
  const kit = new Kit(scene, 97);
  const [stone, wall, trim, iron, brass, lit, white] = [kit.mat("stone"), kit.mat("wall"), kit.mat("trim"), kit.mat("iron"), kit.mat("brass"), kit.mat("lit"), kit.mat("white")];

  // ── the square, paved in rings ──
  kit.slab({
    w: 2.6,
    d: 2.3,
    deep: 0.5,
    fine: 0.95,
    paint: (x, z) => {
      const r = flat(x - 0.95, z - 0.85);
      const row = Math.floor(r / 0.17);
      const a = Math.atan2(z - 0.85, x - 0.95) * Math.max(1, Math.round(row * 2.3));
      const gap = fract(r / 0.17) < 0.12 || fract(a) < 0.1;
      return { mat: stone, tone: gap ? 0.72 : 0.98 + 0.16 * (shadeOf(Math.floor(a), row) - 0.3) + 0.05 * noise(x * 3, 1, z * 3) };
    },
    side: (x, y, z, below) => (below < 0.12 ? { mat: trim, tone: 0.8 } : kit.masonry("stone", stone)(x + z, y, x, y, z)),
  });

  // ── the tower ──
  const base: Vec3 = [-0.75, 0, -0.75];
  const W = 0.52;
  const TOP = 2.55;
  const t = new Thing();
  t.add(together(box(0, 0.14, 0, W + 0.16, 0.16, W + 0.16, 0.02), box(0, 0.36, 0, W + 0.08, 0.08, W + 0.08, 0.02)), (x, y, z) => kit.masonry("stone", stone)(x + z, y, x, y, z));
  t.add(without(box(0, TOP / 2, 0, W, TOP / 2, W, 0.01), box(0, 0.42, W, 0.17, 0.32, 0.12), tipped(cylinder(0, 0.74, W, 0.17, 0.12), [0, 0.74, W], [1, 0, 0], Math.PI / 2)), (x, y, z, nx) => {
    const u = Math.abs(nx) > 0.6 ? z : x;
    if (Math.abs(u) > W - 0.09) return { mat: trim, tone: fract(y / 0.2) < 0.1 ? 0.78 : 1.02 };
    return { mat: wall, tone: 0.93 + 0.09 * noise(x * 5, y * 5, z * 5) };
  });
  t.add(box(0, 0.4, W - 0.1, 0.16, 0.36, 0.02), (x) => ({ mat: kit.mat("wood"), tone: fract(x / 0.08) < 0.14 ? 0.6 : 0.95 }));
  for (const y of [1.28, 1.72]) t.add(box(0, y, 0, W + 0.05, 0.035, W + 0.05, 0.01), trim);
  for (const yaw of [0, Math.PI / 2]) {
    const at = (x: number, y: number, z: number): Vec3 => (yaw ? [z, y, -x] : [x, y, z]);
    t.add(yaw ? box(W - 0.02, 1.02, 0, 0.03, 0.14, 0.08) : box(0, 1.02, W - 0.02, 0.08, 0.14, 0.03), lit, { shadow: false });
    t.lamp(at(0, 1, W + 0.25), { reach: 0.7, power: 0.8 });
  }
  // The open belfry: four posts, a bell, and a copper roof above.
  t.add(box(0, TOP + 0.03, 0, W + 0.12, 0.05, W + 0.12, 0.015), trim);
  for (const x of [-1, 1]) for (const z of [-1, 1]) t.add(box(x * (W - 0.09), TOP + 0.38, z * (W - 0.09), 0.09, 0.32, 0.09, 0.01), wall);
  t.add(box(0, TOP + 0.74, 0, W + 0.1, 0.05, W + 0.1, 0.015), trim);
  t.add(shape((x, y, z) => {
    const u = clamp((y - TOP - 0.78) / 1.15, 0, 1);
    const wide = (W + 0.16) * (1 - u) ** 1.7 + 0.015;
    return Math.max(Math.max(Math.abs(x), Math.abs(z)) - wide, y - TOP - 1.93, TOP + 0.78 - y) * 0.6;
  }, [0, TOP + 1.3, 0], 1.05), (x, y, z) => kit.tiles(kit.mat("roof"), TOP + 1.93 - y, Math.abs(x) > Math.abs(z) ? z : x, 0.11));
  t.add(together(sphere(0, TOP + 1.96, 0, 0.05), pole([0, TOP + 1.96, 0], [0, TOP + 2.28, 0], 0.012)), brass);
  t.lamp([0, TOP + 0.45, 0], { reach: 0.9, power: 1.2, halo: 0.45 });
  scene.put(t, base);

  // ── two clock faces with real hands ──
  const CLOCK = 2.13;
  for (const yaw of [0, Math.PI / 2]) {
    const out: Vec3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    const across: Vec3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const mid: Vec3 = [base[0] + out[0] * W, CLOCK, base[2] + out[2] * W];
    const u = (x: number, z: number) => (x - mid[0]) * across[0] + (z - mid[2]) * across[2];
    const v = (x: number, z: number) => (x - mid[0]) * out[0] + (z - mid[2]) * out[2];
    scene.add(shape((x, y, z) => Math.max(flat(u(x, z), y - CLOCK) - 0.37, Math.abs(v(x, z)) - 0.045), mid, 0.4), (x, y, z) => {
      const [a, b] = [u(x, z), y - CLOCK];
      const r = flat(a, b);
      if (r > 0.325) return brass;
      const turn = (Math.atan2(a, b) / 6.2832) * 12;
      const mark = r > 0.235 && r < 0.3 && Math.abs(turn - Math.round(turn)) < (Math.round(turn) % 3 === 0 ? 0.16 : 0.09);
      return mark ? kit.mat("black") : { mat: kit.mat("face", { surface: "snow", gain: 1.1, glow: 0.35 }), tone: 1 };
    }, { shadow: false });
    const axis: Vec3 = [out[0], 0, out[2]];
    for (const [hand, long, r] of [["hour", 0.17, 0.022], ["minute", 0.265, 0.016]] as const) {
      const part = scene.part({ pivot: mid, axis, hand });
      for (let i = -1; i < 14; i++) scene.disc({ at: [mid[0] + out[0] * (hand === "hour" ? 0.058 : 0.066), CLOCK + (long * i) / 13, mid[2] + out[2] * (hand === "hour" ? 0.058 : 0.066)], faces: axis, r, mat: kit.mat("black"), part, light: [0.25, 0.2, 0, 0] });
    }
  }
  const bell = scene.part({ pivot: [base[0], TOP + 0.68, base[2]], axis: [1, 0, 0], near: { reach: 0.5, at: [base[0], TOP + 0.45, base[2]], turn: 0.16 } });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.23], [0.06, 0.2], [0.26, 0.15], [0.36, 0.08], [0.4, 0.03]]), { mat: brass, tone: 1.15 }).add(sphere(0, -0.01, 0, 0.045), iron), [base[0], TOP + 0.25, base[2]], { part: bell });

  // ── two houses and a café awning ──
  scene.put(kit.house({ w: 0.56, d: 0.46, h: 0.95, roof: 0.5, eave: 0.1, wallMat: kit.mat("rose wall", { surface: "bloom", gain: 0.85, grain: 0.06 }), roofMat: kit.mat("red tiles", { surface: "cloth", gain: 0.72, grain: 0.1 }), door: -0.25, windows: [["front", 0.22, 0.32, 0.14, 0.13], ["front", -0.24, 0.72, 0.09, 0.1], ["front", 0.22, 0.72, 0.09, 0.1], ["right", 0, 0.62, 0.1, 0.12]], chimney: { x: 0.36, z: -0.12, smoke: false } }), [0.65, 0, -1.62]);
  scene.put(kit.house({ w: 0.5, d: 0.46, h: 0.78, roof: 0.5, eave: 0.1, wallMat: kit.mat("blue wall", { surface: "water", gain: 0.72, grain: 0.06 }), roofMat: kit.mat("red tiles", { surface: "cloth" }), door: 0.22, windows: [["front", -0.2, 0.32, 0.14, 0.13], ["front", 0, 0.66, 0.09, 0.08], ["right", 0, 0.5, 0.1, 0.12]], chimney: null }), [1.85, 0, -1.6]);
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.6 + (z + 1.14) * 0.45) - 0.018, Math.abs(x - 0.85) - 0.3, Math.abs(z + 0.98) - 0.16), [0.85, 0.53, -0.98], 0.4), (x) => (fract((x + 5) / 0.15) < 0.5 ? kit.mat("cloth") : white));
  scene.put(kit.string([base[0] + 0.55, 2.3, base[2] + 0.4], [2.2, 1.35, -1.1], 9, { sag: 0.35, flags: ["cloth", "white", "roof", "brass"] }));

  // ── the fountain ──
  const pool: Vec3 = [0.95, 0, 0.85];
  const basin = new Thing()
    .add(without(cylinder(0, 0.13, 0, 0.58, 0.13, 0.03), cylinder(0, 0.22, 0, 0.5, 0.12)), (x, y, z) => ({ mat: trim, tone: fract(Math.atan2(z, x) * 2.6) < 0.06 ? 0.72 : 1 + 0.1 * y }))
    .add(lathe([0, 0, 0], [[0.1, 0.12], [0.2, 0.06], [0.48, 0.05], [0.52, 0.24], [0.57, 0.25]]), trim)
    .add(lathe([0, 0, 0], [[0.55, 0.05], [0.72, 0.04], [0.76, 0.12], [0.79, 0.12]]), trim);
  scene.put(basin, pool);
  scene.add(cylinder(pool[0], 0.18, pool[2], 0.5, 0.02), (x, _y, z) => ({ mat: kit.mat("water"), tone: 1 + 0.15 * noise(x * 8, 1, z * 8) }), { moves: DISC.glint, shadow: false });
  scene.air.fall = [0.2, 0.42, 14];
  for (let i = 0; i < 260; i++) {
    const a = kit.rnd() * 6.283;
    scene.disc({ at: [pool[0] + Math.cos(a) * 0.23, 0.58, pool[2] + Math.sin(a) * 0.23], faces: [Math.cos(a), 0.3, Math.sin(a)], r: kit.between(0.014, 0.024), mat: kit.mat(i % 3 ? "splash" : "foam"), moves: DISC.fall, start: kit.rnd(), light: [1, 0.9, 0.1, 0] });
  }

  // ── lamps, benches, trees in tubs, people ──
  for (const [x, z] of [[-1.95, 0.7], [2.25, 0.05], [-0.25, 1.75], [2.1, 1.85]]) scene.put(kit.lampPost(0.85, { post: "iron", lit: "lit2" }), [x, 0, z]);
  scene.put(kit.bench(0.28), [-0.35, 0, 1.0], { yaw: Math.PI / 2 - 0.2 });
  scene.put(kit.bench(0.28), [0.95, 0, 1.92], { yaw: Math.PI });
  for (const [x, z] of [[-2.1, -0.15], [-2.1, 1.65], [2.25, -0.75]]) scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.13], [0.2, 0.17]]), kit.mat("wood")).with(kit.tree(0.82, 0.28, { mat: "leaf", with: "bloom", lean: 0 }), [0, 0.16, 0]), [x, 0, z]);
  const stroll = scene.part({ pivot: [-1.2, 0, 1.1], move: [0.42, 0, 0.12], beats: 1 });
  scene.put(person(kit, { coat: "cloth", legs: "iron", hat: "none", hatMat: "wood" }), [-1.2, 0, 1.15], { yaw: 1.2, part: stroll });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "cap", hatMat: "metal", sits: true }), [-0.36, 0.17, 1.0], { yaw: Math.PI / 2 - 0.2, looks: 0.5 });

  // ── pigeons: some peck, some circle the tower ──
  const flying = scene.part({ pivot: [base[0], 0, base[2]], turns: 1 });
  for (const [a, r, y] of [[0.2, 1.25, 2.9], [0.55, 1.45, 3.15], [0.95, 1.2, 2.7], [3.4, 1.4, 3.3], [3.75, 1.25, 3.0]]) scene.put(kit.bird("white", "metal", "brass", { flying: true }), [base[0] + Math.sin(a) * r, y, base[2] + Math.cos(a) * r], { yaw: a + Math.PI / 2, part: flying, size: 0.95 });
  const pecking = scene.part({ pivot: [0.05, 0, 0.25], axis: [0, 1, 0], near: { reach: 0.5, at: [0.05, 0.1, 0.3], move: [-0.16, 0.06, -0.14], turn: 0.5, stays: 1 } });
  for (const [x, z, yaw] of [[-0.05, 0.15, 0.6], [0.18, 0.32, 2.4], [-0.2, 0.42, 4.2], [0.05, 0.55, 5.4], [0.28, 0.02, 1.4]]) scene.put(kit.bird("metal", "white", "brass"), [x, 0, z], { yaw, part: pecking, size: 0.8 });

  // ── figures that ride round the tower, a balloon seller, somebody on a bicycle ──
  const RIDE = 1.33;
  const [cx, cz] = [base[0], base[2]];
  scene.add(shape((x, y, z) => Math.max(flat(x - cx, z - cz) - 0.95, Math.abs(y - RIDE + 0.02) - 0.028), [cx, RIDE, cz], 1), (x, _y, z) => ({ mat: kit.mat("wood"), tone: fract(Math.atan2(x - cx, z - cz) * 5.1) < 0.1 ? 0.7 : 1.25 }));
  const parade = scene.part({ pivot: [cx, RIDE, cz], near: { reach: 0.5, at: [cx + 0.15, RIDE + 0.15, cz + 0.85], turn: 0.5, stays: 0.6 } });
  const suits = [["cloth", "cap", "brass"], ["blue wall", "hood", "white"], ["brass", "straw", "cloth"], ["rose wall", "none", "white"], ["roof", "cap", "cloth"], ["white", "hood", "roof"], ["metal", "cap", "brass"], ["cloth", "straw", "brass"]] as const;
  suits.forEach(([coat, hat, hatMat], i) => {
    const a = (i / suits.length) * Math.PI * 2 + 0.2;
    const stock = (name: string) => kit.mat(name as "cloth");
    scene.put(person(kit, { coat: stock(coat), legs: "iron", hat, hatMat, wave: i % 2 === 0 }), [cx + Math.sin(a) * 0.83, RIDE, cz + Math.cos(a) * 0.83], { yaw: a + Math.PI / 2 - 0.5, size: 0.74, part: parade });
  });
  const seller: Vec3 = [-1.62, 0, 1.72];
  scene.put(person(kit, { coat: "roof", legs: "white", hat: "straw", hatMat: "brass", wave: true }), seller, { yaw: 0.5, looks: 0.8 });
  const grip: Vec3 = [seller[0] + 0.12, 0.42, seller[2] - 0.04];
  const bunch = scene.part({ pivot: grip, axis: [0, 0, 1], swing: 0.06, beats: 2 });
  const free = scene.part({ pivot: grip, axis: [0, 0, 1], swing: 0.06, beats: 2 });
  const colours = [kit.mat("cloth"), kit.mat("lemon", { surface: "light", gain: 0.95 }), kit.mat("roof"), kit.mat("water"), kit.mat("bloom"), kit.mat("white")];
  [[-0.17, 0.62, 0.02], [0.02, 0.74, -0.08], [0.2, 0.6, 0.03], [-0.04, 0.52, 0.13], [0.12, 0.86, 0.05], [-0.14, 0.86, 0.06]].forEach(([x, y, z], i) => {
    const part = i === 4 ? free : bunch;
    scene.put(new Thing().add(ellipsoid(0, 0, 0, 0.095, 0.112, 0.095), { mat: colours[(i + 2) % 6], tone: 1.1 }).add(sphere(0, -0.118, 0, 0.018), colours[(i + 2) % 6]), [grip[0] + x, grip[1] + y, grip[2] + z], { part });
    for (let k = 0; k < 22; k++) scene.disc({ at: [grip[0] + (x * k) / 22, grip[1] + ((y - 0.12) * k) / 22, grip[2] + (z * k) / 22], faces: [0, 0.2, 1], r: 0.009, mat: white, part });
  });
  const lap = scene.part({ pivot: [pool[0], 0, pool[2]] });
  const wheels = together(...[-0.17, 0.17].map((z) => tipped(ring(0, 0.115, z, 0.1, 0.014), [0, 0.115, z], [0, 0, 1], Math.PI / 2)));
  const bike = new Thing()
    .add(wheels, iron)
    .add(together(pole([0, 0.115, -0.17], [0, 0.24, -0.06], 0.013), pole([0, 0.13, 0.0], [0, 0.24, -0.06], 0.013), pole([0, 0.13, 0.0], [0, 0.26, 0.12], 0.013), pole([0, 0.24, -0.06], [0, 0.26, 0.12], 0.013), pole([0, 0.115, 0.17], [0, 0.31, 0.11], 0.013), pole([-0.07, 0.31, 0.11], [0.07, 0.31, 0.11], 0.012)), kit.mat("cloth"))
    .with(person(kit, { coat: "brass", legs: "iron", hat: "cap", hatMat: "cloth", sits: true }), [0, 0.21, -0.07], 0, 0.95);
  const from = -2.35;
  scene.put(bike, [pool[0] + Math.sin(from) * 0.87, 0, pool[2] + Math.cos(from) * 0.87], { yaw: from + Math.PI / 2, part: lap });

  const water = scene.burst({ at: [pool[0], 0.8, pool[2]], count: 90, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.026, speed: 2.1, gravity: 4.2, seconds: 1.8, spread: 0.34 });
  // ── a stork that has somebody with it ──
  const [down, bill] = [kit.mat("down", { surface: "snow", gain: 1, glow: 0.55, grain: 0.03 }), kit.mat("bill", { surface: "cloth", gain: 1.15, glow: 0.4 })];
  const stork = birdOf(kit, { coat: down, tips: "black", beak: bill, bill: "long", neck: 1, legs: bill, span: 1.3 });
  stork.body.add(together(sphere(0, -0.09, 0.56, 0.085), pole([0, 0.055, 0.56], [0, -0.03, 0.56], 0.024)), down).add(sphere(0, -0.075, 0.625, 0.04), { mat: bill, tone: 0.9 });
  flies(scene, stork, [1.3, 2.75, 0.6], { yaw: -1.2, size: 1.0, flaps: 0.42, beats: 17, from: [-2.3, 0.9, 2.05], to: [2.3, 3.5, 2.1], speed: 1.3, strolls: 12 });

  scene.spot("Ring the bell", [base[0], TOP + 0.45, base[2]], 0.5, act.swing(bell, 6, { turn: 0.7 }), act.spin(flying, 6, 2));
  scene.spot("Start the clock's parade", [cx + 0.15, RIDE + 0.15, cz + 0.85], 0.42, act.spin(parade, 9, 1), act.swing(bell, 4, { turn: 0.35 }));
  scene.spot("Let a balloon go", [grip[0], grip[1] + 0.68, grip[2]], 0.34, act.go(free, 10, { move: [0.5, 2.5, -0.3] }), act.swing(bunch, 2.4, { turn: 0.16 }));
  scene.spot("Ride round the fountain", [pool[0] + Math.sin(from) * 0.87, 0.25, pool[2] + Math.cos(from) * 0.87], 0.3, act.spin(lap, 6.5, 2));
  scene.spot("Scare the pigeons", [0.05, 0.1, 0.3], 0.4, act.go(pecking, 6, { move: [-1.3, 3.2, -2.2], turn: 2.4 }));
  scene.spot("Let the fountain jump", [pool[0], 0.45, pool[2]], 0.5, act.burst(water), act.burst(water, 1.9));
  scene.spot("Switch the street lamps", [-0.25, 0.9, 1.75], 0.3, act.lamps(1));
  scene.spot("Switch the window lights", [0.8, 0.6, -1.15], 0.55, act.lamps(0));
  return scene;
}
