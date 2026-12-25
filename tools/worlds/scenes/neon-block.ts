import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person, roundTrip, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, noise, pole, shape, sphere, together, type Vec3 } from "../shapes";

export function neonBlock(): Scene {
  const scene = new Scene("neon-block", "Neon block", { rock: "#34386A", grass: "#3FA888", wall: "#8F8AD8", roof: "#E8603C", wood: "#5E4452", water: "#38D6F0", light: "#FFD98C", pine: "#8A5CFF", cloth: "#E03A5C", bloom: "#FF5CC8", metal: "#5F78C8", snow: "#EAF0FF" });
  scene.about = "Wet streets, signs in pink and blue, a train above the road and a taxi in the air. It always rains here.";
  scene.words = "cyberpunk city future futuristic noodles ramen vending motorcycle";
  scene.view = { yaw: 0.44, pitch: 0.34, distance: 17, target: [0, 1.15, 0] };
  scene.lampColour = "#FF8CCB";
  scene.sky = skyLike("look-neon-haze", { stops: ["#07071C", "#17133F", "#3A2374", "#8C3C98", "#F07AB8"], brightness: 0.72 });
  scene.air.rain = 4.6;
  const kit = new Kit(scene, 131);
  const drop = kit.mat("rain drop", { surface: "water", gain: 1.1, soft: true, grain: 0.02 });
  const [concrete, dark, metal, iron, white] = [kit.mat("concrete", { surface: "wall", gain: 0.85, grain: 0.08 }), kit.mat("asphalt", { surface: "rock", gain: 0.95, grain: 0.16 }), kit.mat("metal"), kit.mat("iron"), kit.mat("white")];
  const neon = (name: string, surface: "bloom" | "water" | "cloth" | "pine" | "light" | "grass") => kit.mat(name, { surface, gain: 1.1, glow: 0.95, group: 0, grain: 0.02, soft: false });
  const [pink, cyan, red, violet, amber] = [neon("neon pink", "bloom"), neon("neon blue", "water"), neon("neon red", "cloth"), neon("neon violet", "pine"), kit.mat("window", { surface: "light", gain: 1, glow: 0.85, group: 1, grain: 0.05 })];

  const wet = (name: string, of: number) => kit.mat(name, { surface: scene.materials[of].surface, gain: 0.8, glow: 0.62, group: 0, grain: 0.3 });
  const [pinkWet, cyanWet, redWet, amberWet] = [wet("wet pink", pink), wet("wet blue", cyan), wet("wet red", red), kit.mat("wet amber", { surface: "light", gain: 0.8, glow: 0.5, group: 1, grain: 0.3 })];

  // ── the street: a road along the front, one down the right side ──
  const road = (x: number, z: number) => Math.min(Math.abs(z - 1.0) - 0.42, Math.abs(x - 1.55) - 0.36);
  // The signs lie mirrored in the wet road, as streaks that run away from the eye.
  const mirrored = (x: number, z: number) => {
    const along = x - z * 0.42;
    const patch = noise(x * 9, 3, z * 2.2) + 0.5 * noise(x * 21, 5, z * 4);
    for (const [at, wide, mat] of [[-1.62, 0.26, pinkWet], [-0.85, 0.42, cyanWet], [0.28, 0.34, redWet], [-2.3, 0.34, amberWet], [0.95, 0.2, cyanWet], [1.35, 0.24, pinkWet]] as const) if (Math.abs(along - at) < wide * (0.75 + 0.4 * noise(z * 6, at, 1)) && patch > -0.08) return mat;
    return null;
  };
  kit.slab({
    w: 2.7,
    d: 1.95,
    deep: 0.55,
    fine: 0.95,
    hill: (x, z) => (road(x, z) < 0 ? -0.05 : 0.02),
    paint: (x, z) => {
      if (road(x, z) < 0) {
        const cross = Math.abs(z - 1.0) < 0.4 && x > 0.72 && x < 1.08 && fract(z / 0.17) < 0.52;
        const line = (Math.abs(z - 1.0) < 0.018 && fract(x / 0.34) < 0.55 && x < 0.6) || (Math.abs(x - 1.55) < 0.018 && fract(z / 0.34) < 0.55 && z < 0.5);
        const glow = mirrored(x, z);
        return cross || line ? { mat: white, tone: 0.8 } : glow !== null ? glow : { mat: dark, tone: 0.95 + 0.25 * noise(x * 2.4, 0, z * 5) };
      }
      const tile = fract(x / 0.22) < 0.07 || fract(z / 0.22) < 0.07;
      return { mat: concrete, tone: (tile ? 0.72 : 0.98) + 0.1 * shadeOf(Math.floor(x / 0.22), Math.floor(z / 0.22)) };
    },
    side: (x, y, z, below) => (below < 0.1 ? concrete : { mat: kit.mat("rock"), tone: 0.8 + 0.2 * noise(x * 3, y * 5, z * 3) }),
  });

  // ── buildings ──
  const tower = (w: number, d: number, h: number, mat: number, seed: number, o: { rows?: number; from?: number; lit?: number } = {}): Thing => {
    const row = o.rows ?? 0.24;
    const from = o.from ?? 0.62;
    return new Thing().add(box(0, h / 2, 0, w, h / 2, d, 0.012), (x, y, z, nx, ny) => {
      if (ny > 0.6) return { mat: concrete, tone: 0.7 };
      const side = Math.abs(nx) > 0.6;
      const u = (side ? z + 7 : x + 3) / 0.2;
      const v = (y - from) / row;
      const wide = side ? d : w;
      const inside = v > 0 && y < h - 0.14 && Math.abs(side ? z : x) < wide - 0.08;
      if (inside && fract(u) > 0.24 && fract(v) > 0.38) return shadeOf(Math.floor(u) + (side ? 40 : 0) + seed, Math.floor(v)) < (o.lit ?? 0.42) ? amber : { mat: iron, tone: 1.2 };
      return { mat, tone: 0.9 + (fract(v) < 0.08 ? 0.18 : 0) };
    });
  };
  const violetWall = kit.mat("violet wall", { surface: "pine", gain: 0.6, grain: 0.06 });
  const brick = kit.mat("brick wall", { surface: "roof", gain: 0.62, grain: 0.08 });
  scene.put(tower(0.62, 0.55, 3.05, concrete, 3), [-1.7, 0, -1.05]);
  scene.put(tower(0.6, 0.5, 2.15, violetWall, 11), [-0.35, 0, -1.05]);
  scene.put(tower(0.42, 0.48, 1.5, brick, 23, { lit: 0.6 }), [0.72, 0, -1.05]);
  scene.put(tower(0.5, 0.4, 0.72, brick, 31, { from: 9 }), [-1.75, 0, 0.12]);

  // ── the noodle shop on the corner, with a lit front ──
  const shop: Vec3 = [-1.75, 0, 0.12];
  scene.add(box(shop[0], 0.32, shop[2] + 0.4, 0.4, 0.2, 0.015), (x, y) => (fract((x + 5) / 0.27) < 0.08 || y > 0.49 ? iron : { mat: kit.mat("lit2"), tone: 1 }), { shadow: false });
  scene.lamp([shop[0], 0.4, shop[2] + 0.68], { reach: 0.95, power: 1.3, group: 1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.62 + (z - shop[2] - 0.4) * 0.4) - 0.018, Math.abs(x - shop[0]) - 0.5, Math.abs(z - shop[2] - 0.53) - 0.15), [shop[0], 0.57, shop[2] + 0.53], 0.55), (x) => (fract((x + 5) / 0.2) < 0.5 ? kit.mat("cloth") : white));
  for (let i = 0; i < 4; i++) scene.put(kit.paperLantern(0.055, { lit: "lit2", cord: 0.03 }), [shop[0] - 0.39 + i * 0.26, 0.53, shop[2] + 0.68]);
  scene.put(kit.steam(26), [shop[0] + 0.25, 0.78, shop[2]]);
  // A bowl on the roof that turns.
  const bowl = scene.part({ pivot: [shop[0], 0.72, shop[2]], turns: 1 });
  scene.put(
    new Thing()
      .add(pole([0, 0, 0], [0, 0.14, 0], 0.03), iron)
      .add(shape((x, y, z) => Math.max(sphere(0, 0.36, 0, 0.24).dist(x, y, z), y - 0.36), [0, 0.26, 0], 0.26), (_x, y) => (y > 0.29 && y < 0.33 ? white : kit.mat("cloth")))
      .add(cylinder(0, 0.365, 0, 0.215, 0.015), kit.mat("brass"))
      .add(together(pole([0.02, 0.38, 0.05], [0.3, 0.66, 0.02], 0.013), pole([0.05, 0.38, 0.0], [0.33, 0.64, -0.04], 0.013)), white),
    [shop[0], 0.72, shop[2]],
    { part: bowl }
  );

  // ── signs ──
  // Each letter is drawn in a 3 × 5 grid; nobody has to read them.
  const glyphs = ["111101111100100", "101101111101101", "111100110100111", "110101101101110", "111010010010111", "111101101101111"];
  const sign = (at: Vec3, yaw: number, n: number, size: number, mat: number, back: number, down: boolean, seed: number, glow = 1) => {
    const t = new Thing();
    const [w, h] = down ? [size * 2.2, (n * size * 6) / 2 + size * 0.6] : [(n * size * 4) / 2 + size * 0.6, size * 3.2];
    t.add(box(0, 0, 0, w, h, 0.035, 0.012), back);
    for (let g = 0; g < n; g++) {
      const cells = glyphs[(g * 5 + seed) % glyphs.length];
      for (let k = 0; k < 15; k++) {
        if (cells[k] !== "1") continue;
        const [cx, cy] = [(k % 3) - 1, 2 - Math.floor(k / 3)];
        const place: Vec3 = down ? [cx * size, h - size * 3.4 - g * size * 6 + cy * size, 0.045] : [-w + size * 2.2 + g * size * 4 + cx * size, cy * size, 0.045];
        t.add(box(...place, size * 0.5, size * 0.5, 0.02), mat, { shadow: false });
      }
    }
    const edge = 0.02;
    t.add(shape((x, y, z) => flat(Math.max(Math.abs(x) - w - edge, Math.abs(y) - h - edge), z - 0.03) - 0.02, [0, 0, 0], Math.hypot(w, h) + 0.06), mat, { shadow: false });
    if (glow) t.lamp([0, 0, 0.45], { reach: Math.max(w, h) * 2.1, power: 1.25 * glow, halo: 0.5 });
    scene.put(t, at, { yaw });
  };
  sign([-1.12, 2.0, -0.4], 0, 4, 0.062, pink, violetWall, true, 1);
  sign([-0.35, 1.68, -0.5], 0, 4, 0.062, cyan, iron, false, 3);
  sign([0.72, 1.76, -0.78], 0, 3, 0.06, red, iron, false, 2, 0.8);
  sign([1.19, 1.0, -1.0], Math.PI / 2, 2, 0.05, violet, iron, true, 4, 0);
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x + 0.35, y - 2.56) - 0.27) - 0.028, Math.abs(z + 0.85) - 0.03), [-0.35, 2.56, -0.85], 0.32), pink, { shadow: false });
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.abs(x + 0.35) * 0.6 - (y - 2.44)) - 0.026, Math.abs(z + 0.85) - 0.03, y - 2.7, 2.4 - y), [-0.35, 2.56, -0.85], 0.32), cyan, { shadow: false });
  scene.add(together(pole([-0.55, 2.13, -0.85], [-0.55, 2.4, -0.85], 0.016), pole([-0.15, 2.13, -0.85], [-0.15, 2.4, -0.85], 0.016)), iron);

  // ── roofs: tanks, masts, boxes of cold air ──
  scene.put(new Thing().add(together(...[-0.14, 0.14].flatMap((x) => [-0.14, 0.14].map((z) => pole([x, 0, z], [x, 0.22, z], 0.018)))), iron).add(cylinder(0, 0.38, 0, 0.21, 0.17, 0.01), (x, y, z) => ({ mat: kit.mat("wood"), tone: fract(Math.atan2(z, x) * 2.6) < 0.12 || Math.abs(y - 0.3) < 0.012 ? 0.6 : 1.1 })).add(shape((x, y, z) => Math.max(flat(x, z) - 0.24 * (1 - (y - 0.55) / 0.16), 0.55 - y), [0, 0.62, 0], 0.26), iron), [-1.95, 3.05, -1.25]);
  scene.add(together(pole([-1.4, 3.05, -0.8], [-1.4, 3.7, -0.8], 0.016), box(-1.4, 3.4, -0.8, 0.11, 0.008, 0.008), box(-1.4, 3.53, -0.8, 0.07, 0.008, 0.008)), metal);
  scene.disc({ at: [-1.4, 3.72, -0.8], faces: [0, 0.3, 1], r: 0.036, mat: red, moves: DISC.twinkle, light: [1, 1, 1, 0] });
  for (const [x, y, z] of [[0.6, 1.55, -1.2], [0.85, 1.55, -0.95], [-0.65, 2.2, -1.25]]) scene.add(box(x, y + 0.02, z, 0.09, 0.07, 0.08, 0.01), (X, Y) => ({ mat: metal, tone: fract((X + Y) / 0.04) < 0.3 ? 0.7 : 1 }));
  for (const [x, y] of [[-0.86, 0.95], [-0.86, 1.35], [0.35, 0.7]]) scene.add(box(x + 0.02, y, -0.53, 0.07, 0.055, 0.05, 0.008), { mat: metal, tone: 0.95 });

  // ── the line above the side street, with its train ──
  const line = new Thing();
  for (const x of [-1.72, -0.55, 0.62, 1.75]) line.add(together(box(x, 0.52, 0, 0.055, 0.55, 0.055), box(x, 1.06, 0, 0.09, 0.05, 0.2)), concrete);
  line.add(box(0, 1.14, 0, 1.94, 0.045, 0.21, 0.008), (_x, _y, z, _nx, ny) => (ny > 0.5 ? (Math.abs(Math.abs(z) - 0.1) < 0.02 ? metal : concrete) : iron));
  line.add(together(box(0, 1.1, 0.215, 1.9, 0.014, 0.012), box(0, 1.1, -0.215, 1.9, 0.014, 0.012)), cyan, { shadow: false });
  for (const x of [-1.1, 0.1, 1.2]) line.lamp([x, 0.9, 0.35], { reach: 0.8, power: 0.7 });
  scene.put(line, [2.2, 0, 0], { yaw: -Math.PI / 2 });
  const metro = scene.part({ pivot: [2.2, 1.2, 0] });
  const train = new Thing();
  for (let k = 0; k < 3; k++)
    train.add(box(0.9 - k * 0.7, 1.37, 0, 0.33, 0.15, 0.15, 0.035), (x, y, z, nx) => {
      const u = x - 0.9 + k * 0.7;
      if (y > 1.35 && y < 1.46 && Math.abs(z) > 0.12 && fract((u + 0.33) / 0.11) > 0.24) return amber;
      if (Math.abs(nx) > 0.6) return k === 0 && nx > 0 ? (y > 1.33 ? iron : red) : iron;
      return y < 1.3 && y > 1.26 ? cyan : { mat: white, tone: 0.8 };
    });
  train.disc({ at: [1.24, 1.3, 0.08], faces: [1, 0, 0], r: 0.032, mat: kit.mat("glow"), light: [1, 1, 0, 0] }).disc({ at: [1.24, 1.3, -0.08], faces: [1, 0, 0], r: 0.032, mat: kit.mat("glow"), light: [1, 1, 0, 0] });
  scene.put(train, [2.2, 0, 0], { yaw: -Math.PI / 2, part: metro });

  // ── a taxi in the air, a car on the ground, a machine with drinks, people ──
  const taxi = scene.part({ pivot: [0.2, 0, -0.1], turns: 1, move: [0, 0.06, 0], beats: 4 });
  const cab = new Thing()
    .add(together(box(0, 0, 0, 0.13, 0.05, 0.27, 0.045), box(0, 0.075, -0.03, 0.1, 0.05, 0.13, 0.04)), (_x, y, z) => (y > 0.05 && y < 0.1 && Math.abs(z + 0.03) < 0.12 ? iron : { mat: kit.mat("taxi", { surface: "light", gain: 0.85, grain: 0.05 }), tone: 1 }))
    .add(together(sphere(-0.08, 0.0, 0.27, 0.025), sphere(0.08, 0.0, 0.27, 0.025)), kit.mat("glow"), { shadow: false })
    .add(together(sphere(-0.08, 0.0, -0.27, 0.025), sphere(0.08, 0.0, -0.27, 0.025)), red, { shadow: false })
    .add(box(0, -0.055, 0, 0.09, 0.012, 0.2, 0.006), cyan, { shadow: false })
    .add(box(0, 0.14, -0.03, 0.045, 0.02, 0.02, 0.005), pink, { shadow: false });
  scene.put(cab, [0.2 + Math.sin(0.35) * 1.55, 1.72, -0.1 + Math.cos(0.35) * 1.55], { yaw: 0.35 + Math.PI / 2, part: taxi, size: 1.1 });
  const machine: Vec3 = [-0.55, 0.02, -0.28];
  const shakes = scene.part({ pivot: machine, axis: [0, 0, 1], near: { reach: 0.34, at: [machine[0], 0.3, machine[2]], turn: 0.05 } });
  scene.put(new Thing().add(box(0, 0.27, 0, 0.14, 0.27, 0.1, 0.015), (x, y, z) => (z > 0.08 && y > 0.22 && y < 0.5 && Math.abs(x) < 0.11 ? { mat: fract(x / 0.055) > 0.3 && fract(y / 0.09) > 0.35 ? [pink, cyan, amber][Math.floor(shadeOf(Math.floor(x / 0.055), Math.floor(y / 0.09)) * 3)] : white, tone: 1 } : kit.mat("cloth"))).lamp([0, 0.35, 0.3], { reach: 0.6, power: 0.8 }), machine, { part: shakes });
  const walk = scene.part({ pivot: [0.4, 0, 0.3], move: [0.45, 0, 0], beats: 1 });
  const umbrella = (coat: "metal" | "bloom", top: number) => person(kit, { coat, legs: "dark", hat: "none" }).add(pole([0.09, 0.2, 0.05], [0.07, 0.62, 0.03], 0.009), iron).add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(x - 0.05, (y - 0.5) * 1.1, z) - 0.24) - 0.012, 0.58 - y), [0.05, 0.65, 0], 0.26), (x, _y, z) => ({ mat: top, tone: fract((Math.atan2(z, x - 0.05) / 6.2832) * 8) < 0.12 ? 0.75 : 1 }));
  scene.put(umbrella("metal", kit.mat("cloth")), [0.4, 0.02, 0.3], { yaw: 1.4, part: walk });
  scene.put(umbrella("bloom", metal), [-1.05, 0.02, 0.46], { yaw: -0.3 });
  scene.put(kit.steam(22, 0.05), [1.62, 0, -0.2]);
  scene.add(cylinder(1.62, -0.045, -0.2, 0.1, 0.012), iron);
  for (const [x, z] of [[1.08, 0.48], [1.98, 1.52]]) scene.put(new Thing().add(pole([0, 0, 0], [0, 0.8, 0], 0.022), iron).add(box(0, 0.86, 0, 0.045, 0.1, 0.035, 0.01), iron).add(sphere(0, 0.9, 0.035, 0.026), red, { shadow: false }).add(sphere(0, 0.83, 0.035, 0.026), neon("neon green", "grass"), { shadow: false }), [x, 0.02, z]);

  scene.put(kit.bench(0.3), [-1.6, 0.02, 1.7], { yaw: Math.PI });
  const cat = scene.part({ pivot: [-1.42, 0.24, 1.68] });
  scene.put(kit.cat("black"), [-1.42, 0.24, 1.68], { yaw: 2.6, size: 0.9, part: cat, looks: 0.5 });

  // ── a drone with a parcel, a motorbike, a robot ──
  const pad: Vec3 = [-0.18, 2.2, -0.66];
  // It leaves its pad when somebody points.
  const hovers = scene.follower({ home: pad, from: [-2.0, 0.65, 2.0], to: [2.2, 3.1, 2.05], speed: 1.7, strolls: 14 });
  const drone = scene.part({ pivot: pad, axis: [0, 0, 1], move: [0, 0.03, 0], beats: 6, with: { who: hovers } });
  const arms = [0.785, 2.356, 3.927, 5.498].map((a): Vec3 => [Math.sin(a) * 0.17, 0.12, Math.cos(a) * 0.17]);
  scene.put(
    new Thing()
      .add(together(ellipsoid(0, 0.11, 0, 0.075, 0.045, 0.09), ...arms.map((at) => pole([0, 0.11, 0], at, 0.014))), white)
      .add(together(...arms.map((at) => cylinder(at[0], 0.14, at[2], 0.075, 0.007))), cyan, { shadow: false })
      .add(sphere(0, 0.1, 0.085, 0.022), red, { shadow: false })
      .add(box(0, 0.025, 0, 0.065, 0.045, 0.065, 0.006), (x) => (Math.abs(x) < 0.014 ? kit.mat("cloth") : { mat: kit.mat("wood"), tone: 1.5 })),
    pad,
    { size: 1.2, part: drone }
  );
  const lane: Vec3 = [-2.32, -0.045, 1.2];
  const racer = scene.part({ pivot: lane });
  scene.put(
    new Thing()
      .add(together(...[-0.17, 0.17].map((z) => upright(0, 0.09, z, 0.09, 0.03))), (_x, y, z) => (Math.min(flat(y - 0.09, z - 0.17), flat(y - 0.09, z + 0.17)) < 0.045 ? cyan : iron))
      .add(together(capsule([0, 0.15, -0.16], [0, 0.18, 0.12], 0.05), pole([0, 0.1, 0.18], [0, 0.28, 0.1], 0.016), capsule([-0.07, 0.28, 0.1], [0.07, 0.28, 0.1], 0.012)), kit.mat("cloth"))
      .add(box(0, 0.085, 0, 0.035, 0.012, 0.1, 0.005), pink, { shadow: false })
      .add(sphere(0, 0.2, 0.17, 0.028), kit.mat("glow"), { shadow: false })
      .add(sphere(0, 0.19, -0.21, 0.024), red, { shadow: false })
      .with(person(kit, { coat: "metal", legs: "dark", hat: "hood", hatMat: "white", sits: true }), [0, 0.14, -0.07], 0, 0.9),
    lane,
    { yaw: Math.PI / 2, size: 1.1, part: racer }
  );
  const R: Vec3 = [1.0, 0.02, 1.72];
  const robot = scene.part({ pivot: R });
  scene.put(
    new Thing()
      .add(together(box(-0.05, 0.05, 0, 0.032, 0.055, 0.04, 0.008), box(0.05, 0.05, 0, 0.032, 0.055, 0.04, 0.008), pole([0, 0.32, 0], [0, 0.4, 0], 0.02), pole([0, 0.5, 0], [0, 0.6, 0], 0.01)), iron)
      .add(together(box(0, 0.21, 0, 0.1, 0.11, 0.07, 0.02), box(0, 0.44, 0, 0.09, 0.07, 0.07, 0.02), capsule([-0.12, 0.27, 0], [-0.2, 0.36, 0.05], 0.026), capsule([0.12, 0.27, 0], [0.19, 0.15, 0.05], 0.026)), { mat: white, tone: 0.86 })
      .add(together(box(-0.035, 0.45, 0.066, 0.018, 0.02, 0.012), box(0.035, 0.45, 0.066, 0.018, 0.02, 0.012), sphere(0, 0.61, 0, 0.024)), cyan, { shadow: false })
      .add(box(0, 0.22, 0.066, 0.045, 0.03, 0.012), pink, { shadow: false }),
    R,
    { yaw: 0.2, size: 1.05, part: robot, looks: 1.2 }
  );
  scene.put(kit.lampPost(0.95, { lit: "lit2" }), [-0.55, 0.02, 1.62]);
  scene.put(person(kit, { coat: "roof", legs: "dark", hat: "hood", hatMat: "roof" }), [0.25, 0.02, 1.66], { yaw: 2.9, looks: 1 });

  // ── rain, and where it lands ──
  for (let i = 0; i < 520; i++) {
    const [x, z] = [kit.between(-2.7, 2.7), kit.between(-1.9, 1.93)];
    const start = kit.rnd();
    scene.disc({ at: [x, road(x, z) < 0 ? -0.04 : 0.03, z], faces: [0, 1, 0], r: 0.008, mat: drop, moves: DISC.rain, start, light: [0.7, 0.4, 0.2, 0] });
    if (i % 2 && z > -0.6) scene.disc({ at: [x, road(x, z) < 0 ? -0.035 : 0.035, z], faces: [0, 1, 0], r: 0.045, mat: drop, moves: DISC.ripple, start, light: [0.8, 0.5, 0.3, 0] });
  }

  const cans = scene.burst({ at: [machine[0], 0.12, machine[2] + 0.12], count: 16, mat: [pink, cyan, kit.mat("cloth")], r: 0.034, speed: 1.3, gravity: 3.6, seconds: 1.1, spread: 0.6, way: [0, 0.7, 1], light: [1, 1, 0, 0] });
  scene.spot("Fly the drone down", { who: hovers, at: [pad[0], pad[1] + 0.12, pad[2]] }, 0.3, act.send(hovers, [0.24, 0.65, 2.02], 3.5), act.swing(drone, 5, { turn: 0.3 }));
  scene.spot("Race the motorbike", [lane[0], 0.18, lane[2]], 0.34, ...roundTrip(racer, 5.5, [4.4, 0, 0]));
  scene.spot("Make the robot dance", [R[0], 0.28, R[2]], 0.32, act.hop(robot, 0.45, 0.12, { turn: 0.6 }), act.hop(robot, 0.45, 0.12, { turn: -0.6, after: 0.5 }), act.spin(robot, 1.1, 2, { after: 1 }), act.hop(robot, 0.45, 0.2, { after: 2.1 }));
  scene.spot("Pet the cat", [-1.42, 0.4, 1.68], 0.24, act.hop(cat, 0.6, 0.12, { turn: 0.4 }));
  scene.spot("Switch the neon", [-0.4, 1.95, -0.5], 0.75, act.lamps(0));
  scene.spot("Switch the window lights", [-1.85, 2.55, -0.45], 0.45, act.lamps(1));
  scene.spot("Send the train through", [2.2, 1.35, 0.5], 0.6, act.go(metro, 9, { move: [0, 0, 4.6] }));
  scene.spot("Hurry the taxi", [0.6, 1.7, 1.3], 0.5, act.spin(taxi, 5, 2));
  scene.spot("Kick the drinks machine", [machine[0], 0.3, machine[2]], 0.3, act.swing(shakes, 1, { turn: 0.13 }), act.burst(cans, 0.15));
  return scene;
}
