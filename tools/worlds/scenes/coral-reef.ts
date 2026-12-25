import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crab } from "../animals";
import { comes, person, ringOf } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, uneven, unit, without, type Shape, type Vec3 } from "../shapes";

export function coralReef(): Scene {
  const scene = new Scene("coral-reef", "Coral reef", { rock: "#56698C", grass: "#4FAE74", wall: "#E3D2A2", roof: "#F0764A", wood: "#80553A", water: "#4CC0DC", light: "#FFD458", pine: "#7D5AC8", cloth: "#E4485F", bloom: "#F582B8", metal: "#6B8096", snow: "#F4F8FF" });
  scene.about = "The sea floor in sunlight: fish in shoals, a turtle gliding over them, and a chest among the corals.";
  scene.words = "ocean underwater diving scuba tropical summer clownfish starfish treasure gold";
  scene.view = { yaw: 0.4, pitch: 0.34, distance: 16, target: [0, 0.75, 0] };
  scene.key = [-0.32, 0.82, 0.47];
  scene.light = "day";
  scene.sky = { mode: "caustics", stops: ["#041D3A", "#074170", "#0D75A1", "#46B8CA", "#C7E6E0"], speed: 0.16, scale: 1.1, loop: 40 };
  scene.air.rise[2] = 3;
  const kit = new Kit(scene, 23);
  const [rock, sand, wood, gold, iron] = [kit.mat("rock"), kit.mat("sand"), kit.mat("wood"), kit.mat("gold", { surface: "light", gain: 1, grain: 0.18 }), kit.mat("iron")];

  const hill = (x: number, z: number) => 0.32 * step(1.1, 2.4, -z + 0.3 * x) + 0.12 * noise(x * 0.8, 3, z * 0.8) + 0.018 * Math.sin(z * 17 + 3 * noise(x * 1.4, 0, z));
  kit.slab({
    w: 2.85,
    d: 2.05,
    deep: 0.6,
    hill,
    paint: (x, z) => ({ mat: sand, tone: 0.98 + 0.09 * Math.sin(z * 17 + 3 * noise(x * 1.4, 0, z)) }),
    side: (x, y, z, below) => (below < 0.3 ? { mat: sand, tone: 0.82 + 0.1 * Math.sin(y * 40) } : { mat: rock, tone: 0.8 + 0.2 * noise(x * 4, y * 5, z * 4) }),
  });

  // ── an arch of rock at the back, grown over ──
  const arch = uneven(melted(0.16, capsule([-1.35, 0, -1.2], [-1.15, 1.15, -1.25], 0.34), capsule([-1.15, 1.2, -1.25], [0.05, 1.35, -1.3], 0.28), capsule([0.1, 1.3, -1.3], [0.35, 0.1, -1.2], 0.36), ellipsoid(1.35, 0.25, -1.2, 0.62, 0.42, 0.45)), 0.1, 3.2, 4);
  scene.add(arch, (x, y, z, _nx, ny) => {
    const patch = noise(x * 2.6, y * 2.6, z * 2.6);
    if (ny > 0.3 && patch > 0.12) return { mat: kit.mat(patch > 0.42 ? "bloom" : "leaf"), tone: 0.9 };
    return { mat: rock, tone: 0.9 + 0.18 * noise(x * 5, y * 5, z * 5) };
  });

  // ── corals ──
  const branches = (h: number, mat: number): Thing => {
    const t = new Thing();
    const grow = (from: Vec3, way: Vec3, long: number, r: number, left: number) => {
      const to: Vec3 = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
      t.add(capsule(from, to, r), (_x, y) => ({ mat, tone: 0.78 + 0.5 * (y / h) }));
      if (left) for (let i = 0; i < 2 + (left === 2 ? 1 : 0); i++) grow(to, unit([way[0] + kit.between(-0.8, 0.8), way[1] + 0.35, way[2] + kit.between(-0.8, 0.8)]), long * 0.72, r * 0.8, left - 1);
    };
    for (let i = 0; i < 4; i++) grow([0, -0.03, 0], unit([kit.between(-0.6, 0.6), 1, kit.between(-0.6, 0.6)]), h * 0.36, 0.042, 2);
    return t;
  };
  const brain = (r: number, mat: number) => new Thing().add(shape((x, y, z) => ellipsoid(0, r * 0.35, 0, r, r * 0.8, r).dist(x, y, z) + 0.016 * Math.sin(16 * x + 5 * noise(x * 4, y * 4, z * 4)) * Math.sin(15 * z + 4 * noise(z * 4, y * 4, x * 4)), [0, r * 0.35, 0], r * 1.1), (x, y, z) => ({ mat, tone: 0.92 + 0.22 * Math.sin(16 * x + 5 * noise(x * 4, y * 4, z * 4)) * Math.sin(15 * z + 4 * noise(z * 4, y * 4, x * 4)) }));
  const tubes = (mat: number) => {
    const t = new Thing();
    for (const [x, z, h, r] of [[0, 0, 0.62, 0.095], [0.17, 0.05, 0.44, 0.08], [-0.14, 0.09, 0.36, 0.075], [0.04, 0.17, 0.28, 0.07]]) t.add(without(pole([x * 0.6, -0.05, z * 0.6], [x * 1.3, h, z * 1.3], r * 0.7, r), cylinder(x * 1.3, h, z * 1.3, r * 0.6, 0.1)), (_x, y) => ({ mat, tone: 0.8 + 0.4 * (y / h) }));
    return t;
  };
  const table = (r: number, mat: number) => new Thing().add(pole([0, -0.05, 0], [0, 0.3, 0], 0.07, 0.11), rock).add(uneven(cylinder(0, 0.34, 0, r, 0.045, 0.02), 0.05, 6, r * 9), (_x, _y, _z, _nx, ny) => ({ mat, tone: ny > 0.4 ? 1.1 : 0.72 }));
  const fan = (h: number, mat: number) => {
    const t = new Thing();
    for (let i = -8; i <= 8; i++) for (let k = 1; k < 15; k++) {
      const [u, v] = [k / 15, i / 8];
      if (Math.abs(v) > 0.35 + u * 0.7 || u * u + v * v * 0.5 > 1.02 || (i + k) % 3 === 0) continue;
      for (const f of [-1, 1]) t.disc({ at: [v * h * 0.55 * (0.35 + u * 0.75), u * h, 0.02 * f], faces: [0, 0.2, f], r: 0.026, mat, moves: DISC.sway, start: u * 0.4, tone: 0.75 + 0.45 * u });
    }
    return t.add(pole([0, -0.04, 0], [0, h * 0.25, 0], 0.03, 0.02), { mat, tone: 0.8 });
  };
  const [red, pink, purple, orange, yellow] = [kit.mat("cloth"), kit.mat("bloom"), kit.mat("purple", { surface: "pine", gain: 1.15, grain: 0.14 }), kit.mat("orange", { surface: "roof", gain: 1.1, grain: 0.12 }), kit.mat("yellow", { surface: "light", gain: 0.9, grain: 0.1 })];
  const set = (t: Thing, x: number, z: number, yaw = 0, size = 1) => scene.put(t, [x, hill(x, z), z], { yaw, size });
  set(branches(0.8, red), 1.55, -0.35);
  set(branches(0.6, orange), -2.2, 0.2, 1);
  set(branches(0.5, pink), 2.25, 1.05, 2);
  set(brain(0.34, pink), 2.15, -1.05);
  set(brain(0.26, yellow), -1.55, 0.95);
  set(brain(0.2, purple), 0.95, 0.25);
  set(tubes(yellow), -0.95, -0.35, 0.4, 1.1);
  set(tubes(purple), 2.4, 0.2, 2);
  set(table(0.36, orange), 0.45, -0.75);
  set(table(0.26, purple), -2.35, -0.75);
  set(fan(0.85, purple), -1.75, -0.45, 0.5);
  set(fan(0.62, red), 1.15, -0.75, -0.3);
  set(fan(0.5, pink), -2.45, 1.35, 0.7);
  for (const [x, z, h] of [[-2.55, -1.6, 2.3], [-2.2, -1.75, 1.8], [-0.35, -1.75, 2.1], [0.8, -1.75, 1.5], [2.55, -1.65, 2], [2.2, -1.8, 1.4], [1.7, -1.7, 1.1]]) set(kit.weed(h, { blades: 6, wide: 1.5 }), x, z);
  for (const [x, z, r] of [[-2.5, 0.75, 0.16], [2.62, 0.62, 0.15], [-0.5, 1.2, 0.08]]) set(kit.boulder(r, x * 7 + 20), x, z);

  // An anemone, with a clownfish living in it.
  const home: Vec3 = [-0.55, hill(-0.55, 0.62), 0.62];
  scene.add(ellipsoid(home[0], home[1] + 0.05, home[2], 0.2, 0.1, 0.2), { mat: purple, tone: 0.8 });
  for (let i = 0; i < 46; i++) {
    const a = kit.rnd() * 6.283;
    const out = 0.19 * Math.sqrt(kit.rnd());
    for (let k = 0; k < 6; k++) scene.disc({ at: [home[0] + Math.cos(a) * out * (1 + k * 0.13), home[1] + 0.1 + k * 0.042, home[2] + Math.sin(a) * out * (1 + k * 0.13)], faces: unit([Math.cos(a) * 0.4, 0.6, Math.sin(a) * 0.4 + 0.4]), r: 0.022, mat: k > 4 ? pink : purple, moves: DISC.sway, start: 0.3 + k * 0.13, tone: 0.8 + k * 0.09 });
  }
  const clown = scene.part({ pivot: [home[0], home[1] + 0.5, home[2]], swing: 0.9, move: [0.05, 0.05, 0], beats: 3, near: { reach: 0.42, move: [-0.06, -0.24, -0.05], stays: 0.6 } });
  scene.put(kit.fish(0.3, "roof", "roof", { stripes: "white", deep: 0.42 }), [home[0] + 0.1, home[1] + 0.52, home[2] + 0.14], { yaw: 1.4, part: clown });

  // ── the chest ──
  const chest: Vec3 = [0.75, hill(0.75, 0.98) - 0.03, 0.98];
  const turn = -0.34;
  const planks = (x: number, y: number) => ({ mat: wood, tone: fract(y / 0.085) < 0.14 ? 0.62 : 0.95 + 0.14 * shadeOf(Math.floor(y / 0.085), Math.floor(x / 0.3)) });
  const bands = (x: number) => Math.abs(Math.abs(x) - 0.24) < 0.035;
  scene.put(
    new Thing()
      .add(without(box(0, 0.15, 0, 0.36, 0.16, 0.21, 0.015), box(0, 0.24, 0, 0.32, 0.14, 0.17)), (x, y) => (bands(x) ? iron : planks(x, y)))
      .add(uneven(ellipsoid(0, 0.17, 0, 0.31, 0.12, 0.17), 0.035, 12, 3), (x, y, z) => ({ mat: gold, tone: 0.9 + 0.5 * noise(x * 16, y * 16, z * 16) })),
    chest,
    { yaw: turn }
  );
  const hinge: Vec3 = [chest[0] - Math.sin(turn) * 0.21, chest[1] + 0.31, chest[2] - Math.cos(turn) * 0.21];
  const lid = scene.part({ pivot: hinge, axis: [Math.cos(turn), 0, -Math.sin(turn)], swing: 0.03, beats: 2, near: { reach: 0.5, turn: -0.34 } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.37, flat(z, (y - 0.31) * 1.25) - 0.215, 0.31 - y, 0.17 - flat(z, (y - 0.31) * 1.25)), [0, 0.38, 0], 0.46), (x, y, z) => (bands(x) ? iron : planks(x, z + y)))
      .add(box(0, 0.33, 0.215, 0.045, 0.055, 0.02, 0.01), gold),
    chest,
    { yaw: turn, part: lid }
  );
  scene.put(kit.bubbles(16), [chest[0], chest[1] + 0.3, chest[2]]);
  scene.put(kit.bubbles(12), [-1.9, 0.2, 1.3]);
  scene.put(kit.bubbles(10), [2.05, 0.3, -0.5]);
  // A jar and a fallen column.
  set(new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - (0.1 + 0.085 * Math.sin((y / 0.42) * 3.1)) - 0.012 * Number(y > 0.38), -y, y - 0.44), [0, 0.22, 0], 0.32), { mat: orange, tone: 0.78 }), -1.15, 1.6, 0, 0.9);
  const column = shape((x, y, z) => Math.max(flat(y, z) - 0.15 + 0.014 * Math.cos(Math.atan2(y, z) * 12), Math.abs(x) - 0.52), [0, 0, 0], 0.6);
  scene.put(new Thing().add(column, { mat: kit.mat("wall"), tone: 0.92 }).add(box(-0.56, 0, 0, 0.06, 0.2, 0.2, 0.02), kit.mat("trim")), [1.9, hill(1.9, 1.62) + 0.09, 1.62], { yaw: 0.4 });

  // ── fish that go round ──
  const shoal = (n: number, r: number, y: number, long: number, body: number, turns: number, start: number) => {
    const part = scene.part({ pivot: [0, 0, -0.2], turns, move: [0, 0.07, 0], beats: 3, start });
    for (let i = 0; i < n; i++) {
      const a = start + i * 0.3 + kit.between(-0.06, 0.06);
      const out = r + kit.between(-0.22, 0.22);
      scene.put(kit.fish(long * kit.between(0.85, 1.15), body, body, { stripes: "white", deep: 0.42 }), [Math.sin(a) * out, y + kit.between(-0.2, 0.2), -0.2 + Math.cos(a) * out], { yaw: a + (turns > 0 ? 1 : -1) * Math.PI * 0.5, part });
    }
    return part;
  };
  const front = shoal(9, 1.85, 1.3, 0.34, yellow, 1, 5.4);
  const back = shoal(7, 1.45, 2.05, 0.4, kit.mat("blue", { surface: "water", gain: 1.2, grain: 0.06 }), -1, 0.3);

  const shell = kit.mat("shell", { surface: "grass", gain: 0.72, grain: 0.1 });
  const skin = kit.mat("skin", { surface: "grass", gain: 1.2, grain: 0.1 });
  const flipper = (x: number, z: number, a: number, b: number): Shape => ellipsoid(x, -0.01, z, a, 0.025, b);
  // The turtle goes round up there, and round the pointer when there is one.
  const BY: Vec3 = [2.15, 2.35, -0.1];
  const turtle = comes(
    scene,
    new Thing()
      .add(ellipsoid(0, 0.03, 0, 0.23, 0.12, 0.29), (x, y, z) => ({ mat: shell, tone: y < 0 ? 1.5 : Math.abs(fract(x * 6 + 0.5 * Math.floor(z * 7)) - 0.5) > 0.42 || fract(z * 7) < 0.14 ? 0.7 : 1.15 }))
      .add(ellipsoid(0, 0.03, 0.37, 0.07, 0.065, 0.1), skin)
      .add(together(flipper(0.32, 0.16, 0.2, 0.075), flipper(-0.32, 0.16, 0.2, 0.075), flipper(0.17, -0.28, 0.09, 0.07), flipper(-0.17, -0.28, 0.09, 0.07)), skin),
    BY,
    { yaw: Math.PI, size: 1.15, rocks: 0.14, bobs: 0.05, from: [-2.5, 0.95, 1.3], to: [2.5, 2.9, 1.5], speed: 1.05, circles: 0.5, round: { through: ringOf([0.2, 2.35, -0.1], 1.95, 0.12), laps: 1 } }
  );
  // A starfish on the sand.
  const star = shape((x, y, z) => { const a = Math.atan2(z - 1.75, x + 1.9); return Math.max(flat(x + 1.9, z - 1.75) - (0.09 + 0.07 * Math.cos(a * 5)), Math.abs(y - hill(-1.9, 1.75) - 0.02) - 0.03) * 0.7; }, [-1.9, hill(-1.9, 1.75), 1.75], 0.2);
  scene.add(star, orange);
  scene.add(sphere(-1.9, hill(-1.9, 1.75) + 0.04, 1.75, 0.03), yellow);

  // ── someone lives in the jar; a crab, a clam with a pearl, a diver on a long hose ──
  const JAR: Vec3 = [-1.15, hill(-1.15, 1.6), 1.6];
  const squid = kit.mat("octopus", { surface: "bloom", gain: 1.05, glow: 0.35, grain: 0.06 });
  const black = kit.mat("black");
  const octopus = scene.part({ pivot: [JAR[0], JAR[1] + 0.2, JAR[2]], axis: [0, 0, 1], shown: [0, 0.4, 0], near: { reach: 0.36, at: [JAR[0], JAR[1] + 0.3, JAR[2]], move: [0, 0.17, 0], stays: 1 } });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.12, -0.01, 0.1, 0.12, 0.095), ellipsoid(0, 0.01, 0.01, 0.075, 0.05, 0.07)), squid)
      .add(together(sphere(-0.05, 0.075, 0.08, 0.034), sphere(0.05, 0.075, 0.08, 0.034)), kit.mat("white"), { shadow: false })
      .add(together(sphere(-0.05, 0.075, 0.108, 0.015), sphere(0.05, 0.075, 0.108, 0.015)), black, { shadow: false })
      .add(together(...[-1, 1].map((s) => capsule([s * 0.06, 0.02, 0.04], [s * 0.075, -0.08, 0.05], 0.024)), capsule([0, 0.02, 0.06], [0.01, -0.09, 0.07], 0.024)), { mat: squid, tone: 0.88 }),
    [JAR[0], JAR[1] + 0.14, JAR[2]],
    { yaw: 0.3, part: octopus, looks: 0.9 }
  );
  const CRAB: Vec3 = [0.34, hill(0.34, 1.62) + 0.01, 1.62];
  const claws = scene.part({ pivot: CRAB, axis: [0, 1, 0], near: { reach: 0.34, move: [-0.2, 0, 0.05], stays: 0.5 } });
  scene.put(crab(kit, "cloth"), CRAB, { yaw: 0.35, size: 1.25, part: claws });

  const CLAM: Vec3 = [1.02, hill(1.02, 1.66) + 0.02, 1.66];
  const [ridged, flesh] = [kit.mat("clam", { surface: "pine", gain: 1.7, grain: 0.06 }), kit.mat("flesh", { surface: "bloom", gain: 1.1, glow: 0.4 })];
  /** One half of the clam: a bowl with ridges from its hinge at the back. */
  const half = (up: number) => shape((x, y, z) => Math.max(ellipsoid(0, 0, 0, 0.25, 0.15, 0.2).dist(x, y, z) + 0.014 * Math.cos(Math.atan2(x, z + 0.24) * 16), -y * up, y * up - 0.2), [0, 0.06 * up, 0], 0.29);
  const ribs = (x: number, z: number) => 0.92 + 0.26 * Math.cos(Math.atan2(x, z + 0.24) * 16);
  const jaw = scene.part({ pivot: [CLAM[0], CLAM[1] + 0.1, CLAM[2] - 0.2], axis: [1, 0, 0], near: { reach: 0.32, turn: -0.3 } });
  scene.put(new Thing().add(half(-1), (x, y, z) => ({ mat: ridged, tone: ribs(x, z) * (y > -0.012 ? 0.7 : 1) })).add(ellipsoid(0, 0, 0, 0.2, 0.026, 0.15), flesh).add(sphere(0, 0.055, 0.02, 0.056), kit.mat("pearl", { surface: "snow", gain: 1.1, glow: 0.6, grain: 0.02 })), [CLAM[0], CLAM[1] + 0.1, CLAM[2]]);
  scene.put(new Thing().add(half(1), (x, y, z, _nx, ny) => ({ mat: ny < -0.5 ? flesh : ridged, tone: ribs(x, z) * (y < 0.012 ? 0.7 : 1) })), [CLAM[0], CLAM[1] + 0.11, CLAM[2]], { part: jaw });

  const DIVER: Vec3 = [0.16, hill(0.16, 0.16), 0.16];
  const diver = scene.part({ pivot: DIVER, axis: [0, 0, 1] });
  const suit = kit.mat("canvas", { surface: "wall", gain: 0.95, grain: 0.12 });
  const deepSea = person(kit, { coat: suit, legs: suit, hat: "none", wave: true })
    .add(together(box(-0.034, 0.025, 0.012, 0.034, 0.026, 0.05, 0.01), box(0.034, 0.025, 0.012, 0.034, 0.026, 0.05, 0.01)), iron)
    .add(together(sphere(0, 0.385, 0, 0.09), cylinder(0, 0.3, 0, 0.085, 0.022, 0.01)), { mat: gold, tone: 0.95 })
    .add(ellipsoid(0, 0.39, 0.074, 0.05, 0.046, 0.03), { mat: black, tone: 1.6 }, { shadow: false })
    .add(sphere(-0.018, 0.408, 0.1, 0.012), kit.mat("white"), { shadow: false });
  scene.put(deepSea, DIVER, { yaw: 0.2, size: 1.5, part: diver, looks: 0.7 });
  // Its air comes down from a boat nobody sees.
  for (let i = 0; i < 74; i++) {
    const u = i / 73;
    scene.disc({ at: [DIVER[0] - 0.02 - 0.42 * u + 0.16 * Math.sin(u * 7), DIVER[1] + 0.7 + u * 2.35, DIVER[2] - 0.1 - 0.5 * u], faces: [0.2, 0.2, 1], r: 0.021, mat: i % 6 < 3 ? red : kit.mat("white"), part: diver, tone: 0.95 });
  }

  const out = scene.burst({ at: [chest[0], chest[1] + 0.32, chest[2]], count: 70, mat: [kit.mat("splash"), gold, kit.mat("splash")], r: 0.034, speed: 1.1, gravity: -1.1, seconds: 2.4, spread: 0.7, wide: 0.22 });
  const dust = scene.burst({ at: [home[0], home[1] + 0.2, home[2]], count: 26, mat: kit.mat("splash"), r: 0.026, speed: 0.7, gravity: -0.7, seconds: 1.8, spread: 0.8, wide: 0.12 });
  const air = (at: Vec3, count: number, wide = 0.05) => scene.burst({ at, count, mat: kit.mat("splash"), r: 0.032, speed: 0.95, gravity: -0.9, seconds: 2.1, spread: 0.4, wide, light: [1, 1, 0, 0] });
  const [breath, sigh, ink] = [air([DIVER[0], DIVER[1] + 0.72, DIVER[2]], 44), air([CLAM[0], CLAM[1] + 0.16, CLAM[2]], 30, 0.12), scene.burst({ at: [JAR[0], JAR[1] + 0.46, JAR[2]], count: 60, mat: kit.mat("ink", { surface: "pine", gain: 0.6, soft: true }), r: 0.055, speed: 0.55, gravity: -0.1, seconds: 2, spread: 0.9, wide: 0.05 })];
  scene.spot("Open the chest", [chest[0], chest[1] + 0.22, chest[2]], 0.46, act.flip(lid, 1.1, { turn: -1.25 }), act.burst(out, 0.25));
  scene.spot("Tickle the anemone", [home[0], home[1] + 0.3, home[2]], 0.34, act.spin(clown, 1.6, 1), act.burst(dust));
  scene.spot("Race the fish", [0.6, 1.5, 1.4], 0.7, act.spin(front, 4.5, 2), act.spin(back, 4.5, -2));
  scene.spot("Make the turtle loop", { who: turtle.who, at: BY }, 0.34, act.spin({ who: turtle.who, through: [BY[0], BY[1] + 0.45, BY[2]], along: [1, 0, 0] }, 2.4, -1));
  scene.spot("Make the diver jump", [DIVER[0], DIVER[1] + 0.4, DIVER[2]], 0.36, act.burst(breath), act.hop(diver, 2.4, 0.62, { after: 0.15 }), act.burst(breath, 0.8), act.swing(diver, 2.6, { turn: 0.24, after: 0.3 }));
  scene.spot("Wake the octopus in the jar", [JAR[0], JAR[1] + 0.3, JAR[2]], 0.3, act.go(octopus, 4, { move: [0, 0.4, 0] }), act.swing(octopus, 1.8, { turn: 0.3, after: 1.2 }), act.burst(ink, 2.5));
  scene.spot("Open the giant clam", [CLAM[0], CLAM[1] + 0.1, CLAM[2]], 0.27, act.go(jaw, 4.4, { turn: -0.95 }), act.burst(sigh, 0.5), act.burst(sigh, 1.3));
  scene.spot("Poke the crab", [CRAB[0], CRAB[1] + 0.1, CRAB[2]], 0.24, act.go(claws, 3.6, { move: [-0.72, 0, 0.12], turn: 0.25 }), ...[0, 0.3, 0.6, 0.9, 1.2, 2.3, 2.6, 2.9, 3.2].map((t) => act.hop(claws, 0.28, 0.045, { after: t })));
  return scene;
}
