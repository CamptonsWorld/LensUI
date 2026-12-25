import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, onSkin, pole, ring, shape, sphere, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function treehouse(): Scene {
  const scene = new Scene("treehouse", "Treehouse", { rock: "#8A7F7A", grass: "#9A9A48", wall: "#F4DFB8", roof: "#D9622B", wood: "#8C5A3C", water: "#7FB0C8", light: "#FFD070", pine: "#5E6B3E", cloth: "#C8372D", bloom: "#F0A040", metal: "#8E8A96", snow: "#FFF4E0" });
  scene.about = "A house in an old oak in autumn, with a rope bridge, a tyre swing and leaves that come down.";
  scene.words = "fall forest woods tire kids children campfire";
  scene.view = { yaw: 0.42, pitch: 0.22, distance: 17, target: [0, 1.15, 0] };
  scene.light = "dusk";
  scene.key = [-0.55, 0.52, 0.65];
  scene.sky = skyLike("look-quiet-hills", { stops: ["#4A2236", "#8A3F3E", "#D97A4A", "#F4B76E", "#FFE6B4"] });
  const kit = new Kit(scene, 1213);
  const [bark, wood, red, orange, gold, dark, rope] = [kit.mat("bark", { surface: "wood", gain: 0.8, grain: 0.16 }), kit.mat("wood"), kit.mat("cloth"), kit.mat("roof"), kit.mat("bloom"), kit.mat("dark"), kit.mat("sand")];

  // ── the ground, under a carpet of leaves ──
  const path = (x: number, z: number) => Math.abs(x + 0.2 - 0.35 * Math.sin(z * 1.2)) - 0.13 + (z < 0.6 ? 9 : 0);
  const land = kit.island({
    r: 2.5,
    long: 1.12,
    seed: 11,
    deep: 1.6,
    hill: (x, z) => 0.12 * Math.exp(-(((x - 0.2) ** 2 + (z + 0.35) ** 2) / 1.1)) + 0.05 * noise(x * 1.4, 2, z * 1.4),
    paint: (x, z) => {
      if (path(x, z) < 0.04 * noise(x * 7, 1, z * 7)) return { mat: kit.mat("sand"), tone: 0.85 + 0.12 * noise(x * 8, 1, z * 8) };
      const leaves = noise(x * 5.5, 3, z * 5.5) + 0.5 * noise(x * 1.3, 8, z * 1.3);
      return leaves > 0.42 ? { mat: [orange, gold, red][Math.floor(shadeOf(Math.floor(x * 14), Math.floor(z * 14)) * 3)], tone: 0.92 } : { mat: kit.mat("grass"), tone: 0.9 + 0.26 * noise(x * 3, 0, z * 3) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, land.ground(x, z), z];

  // ── the oak: a thick trunk with roots and a hollow, limbs, a crown of three colours ──
  const O: Vec3 = [0.25, 0, -0.4];
  const roots = [0, 1.1, 2.2, 3.4, 4.6, 5.5].map((a) => capsule([O[0] + Math.sin(a) * 0.3, 0.2, O[2] + Math.cos(a) * 0.3], [O[0] + Math.sin(a) * 0.78, 0.04, O[2] + Math.cos(a) * 0.78], 0.1));
  const limbs: [Vec3, Vec3, number][] = [
    [[O[0], 1.9, O[2]], [-0.85, 2.7, -0.15], 0.13],
    [[O[0], 1.95, O[2]], [1.35, 2.35, 0.3], 0.12],
    [[O[0], 2.1, O[2]], [0.3, 2.95, -0.85], 0.12],
    [[O[0], 2.0, O[2]], [0.45, 2.9, 0.1], 0.12],
  ];
  const hollow = ellipsoid(O[0] + 0.2, 1.78, O[2] + 0.27, 0.09, 0.12, 0.13);
  scene.add(without(melted(0.14, pole([O[0], -0.1, O[2]], [O[0], 2.15, O[2]], 0.4, 0.25), ...roots, ...limbs.map(([a, b, r]) => capsule(a, b, r))), hollow), (x, y, z) => ({ mat: bark, tone: 0.92 + 0.26 * Math.sin(Math.atan2(z - O[2], x - O[0]) * 15 + 3 * noise(x * 2, y * 1.6, z * 2)) + 0.1 * noise(x * 8, y * 3, z * 8) }));
  scene.add(together(sphere(O[0] + 0.165, 1.8, O[2] + 0.24, 0.028), sphere(O[0] + 0.235, 1.8, O[2] + 0.22, 0.028)), kit.mat("lit2"), { shadow: false });
  const crown = (blobs: [number, number, number, number][], seed: number, low: number) => {
    const s = uneven(melted(0.16, ...blobs.map(([x, y, z, r]) => ellipsoid(x, y, z, r, r * 0.74, r))), 0.11, 5.5, seed);
    const high = Math.max(...blobs.map(([, y, , r]) => y + r * 0.7));
    const paint = (x: number, y: number, z: number, ny: number) => {
      const patch = noise(x * 2.3 + seed, y * 2.3, z * 2.3);
      return { mat: patch > 0.28 ? gold : patch < -0.24 ? red : orange, tone: 0.72 + 0.34 * clamp((y - low) / (high - low), 0, 1) + 0.13 * ny };
    };
    scene.add(s, (x, y, z, _nx, ny) => paint(x, y, z, ny), { sway: () => 0.14 });
    for (const { at, out } of onSkin(s, blobs.length * 300, kit.rnd)) {
      const p: Vec3 = [at[0] + out[0] * 0.03, at[1] + out[1] * 0.03, at[2] + out[2] * 0.03];
      const c = paint(...p, out[1]);
      scene.disc({ at: p, faces: unit([out[0], out[1] + 0.35, out[2]]), r: kit.between(0.03, 0.05), mat: c.mat, tone: c.tone * 1.1, moves: DISC.sway, start: 0.16 });
    }
  };
  crown([[-0.95, 2.95, -0.15, 0.74], [0.25, 3.3, -0.35, 0.95], [1.35, 2.8, 0.05, 0.72], [0.3, 2.95, -1.05, 0.72], [0.55, 2.9, 0.35, 0.58]], 3, 2.3);

  // ── the platform, its props and railing ──
  const F = 1.18;
  const deckAt: [number, number] = [-0.12, 0.05];
  const deck = shape((x, y, z) => Math.max(Math.abs(x - deckAt[0]) - 1.02, Math.abs(z - deckAt[1]) - 0.78, Math.abs(x - deckAt[0]) + Math.abs(z - deckAt[1]) - 1.52, Math.abs(y - F) - 0.035), [deckAt[0], F, deckAt[1]], 1.3);
  scene.add(deck, (x, _y, z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 ? (fract((x + 9) / 0.115) < 0.13 ? 0.62 : 0.95 + 0.16 * shadeOf(Math.floor((x + 9) / 0.115)) + 0.05 * noise(x * 5, 1, z * 3)) : 0.7 }));
  scene.add(together(...([[-0.85, 0.5], [0.6, 0.55], [-0.85, -0.4], [0.75, -0.3]] as const).map(([x, z]) => pole([O[0] + (x - O[0]) * 0.28, 0.55, O[2] + (z - O[2]) * 0.28], [x, F, z], 0.05))), { mat: wood, tone: 0.72 });
  const rail: Vec3[] = [[0.42, F, 0.8], [0.86, F, 0.42], [0.87, F, -0.05]];
  const railBack: Vec3[] = [[-0.36, F, 0.8], [-0.62, F, 0.8], [-1.1, F, 0.4], [-1.1, F, -0.3]];
  for (const r of [rail, railBack]) scene.put(kit.fence(r, { h: 0.3, rails: [0.14, 0.27] }));

  // ── the house: planks, a round window, a crooked roof with a chimney ──
  const lit = kit.mat("lit");
  scene.put(kit.house({ w: 0.46, d: 0.33, h: 0.56, roof: 0.42, walls: "planks", eave: 0.13, door: -0.18, windows: [["front", 0.2, 0.33, 0.1, 0.1], ["left", 0, 0.32, 0.09, 0.09]], chimney: { x: 0.24, z: -0.1 } }), [-0.32, F + 0.03, 0.02], { yaw: 0.12 });
  scene.put(kit.paperLantern(0.055, { cord: 0.05 }), [-0.33, F + 0.6, 0.55]);

  // ── the lookout in the second tree, and the bridge to it ──
  const L: Vec3 = on(1.95, 0.15);
  scene.add(melted(0.08, pole([L[0], -0.1, L[2]], [L[0] - 0.03, 1.75, L[2]], 0.17, 0.1), cone(L[0], 0.05, L[2], 0.33, 0.12, 0.1), capsule([L[0] - 0.03, 1.55, L[2]], [L[0] + 0.32, 1.95, L[2] - 0.1], 0.05), capsule([L[0] - 0.03, 1.6, L[2]], [L[0] - 0.25, 1.95, L[2] - 0.2], 0.05)), (x, y, z) => ({ mat: bark, tone: 0.95 + 0.24 * Math.sin(Math.atan2(z - L[2], x - L[0]) * 10 + y * 2) }));
  crown([[L[0], 2.1, L[2] - 0.1, 0.52], [L[0] + 0.36, 1.98, L[2] - 0.1, 0.38], [L[0] - 0.3, 2.0, L[2] - 0.22, 0.36]], 9, 1.7);
  scene.add(cylinder(L[0] - 0.02, 0.98, L[2] + 0.02, 0.4, 0.032, 0.01), (_x, _y, z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 && fract((z + 9) / 0.1) < 0.14 ? 0.65 : 1 }));
  scene.put(kit.fence([[L[0] - 0.02, 0.98, L[2] + 0.4], [L[0] + 0.27, 0.98, L[2] + 0.28], [L[0] + 0.37, 0.98, L[2]], [L[0] + 0.25, 0.98, L[2] - 0.27]], { h: 0.24, rails: [0.11, 0.21] }));
  const [from, to]: [Vec3, Vec3] = [[0.92, F, 0.18], [L[0] - 0.42, 0.99, L[2] + 0.05]];
  const sag = (u: number, up = 0): Vec3 => [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - 0.16 * 4 * u * (1 - u) + up, from[2] + (to[2] - from[2]) * u];
  for (let i = 0; i <= 10; i++) { const p = sag(i / 10); scene.add(box(p[0], p[1], p[2], 0.024, 0.014, 0.13, 0.004), { mat: wood, tone: 0.9 + 0.2 * shadeOf(i) }); }
  for (const side of [-0.13, 0.13]) for (const up of [0, 0.2]) for (let i = 0; i <= 40; i++) { const p = sag(i / 40, up); scene.disc({ at: [p[0], p[1], p[2] + side], faces: [0, 0.4, 1], r: 0.016, mat: rope }); }
  for (const side of [-0.13, 0.13]) for (let i = 1; i < 10; i += 2) for (let k = 0; k < 7; k++) { const p = sag(i / 10, k * 0.03); scene.disc({ at: [p[0], p[1], p[2] + side], faces: [0, 0.2, 1], r: 0.012, mat: rope }); }

  // ── the ladder, the tyre swing, the bucket ──
  for (const x of [-0.06, 0.14]) scene.add(pole([x + 0.1, land.ground(x, 1.05), 1.08], [x, F + 0.02, 0.84], 0.018), rope);
  for (let i = 1; i < 9; i++) { const u = i / 9; scene.add(pole([-0.08 + 0.1 * (1 - u), 0.03 + (F - 0.05) * u, 1.08 - 0.24 * u], [0.16 + 0.1 * (1 - u), 0.03 + (F - 0.05) * u, 1.08 - 0.24 * u], 0.02), wood); }
  const branch: Vec3 = [1.12, 2.22, 0.24];
  const swingEnd = scene.part({ pivot: branch, axis: [1, 0, -0.35], swing: 0.09, beats: 4 });
  scene.add(pole(branch, [branch[0], 0.62, branch[2]], 0.013), rope, { part: swingEnd });
  scene.add(tipped(ring(branch[0], 0.44, branch[2], 0.135, 0.056), [branch[0], 0.44, branch[2]], [1, 0, 0.1], Math.PI / 2), (x, y, z) => ({ mat: kit.mat("black"), tone: 1.2 + 0.5 * Math.max(0, Math.sin(Math.atan2(y - 0.44, x - branch[0]) * 14)) * (Math.abs(z - branch[2]) > 0.02 ? 1 : 0) }), { part: swingEnd });
  const pulley: Vec3 = [-1.3, F + 0.52, 0.32];
  scene.add(pole([-1.06, F + 0.5, 0.2], pulley, 0.03), wood);
  scene.add(pole([-1.06, F, 0.2], [-1.06, F + 0.52, 0.2], 0.034), wood);
  const bucket = scene.part({ pivot: [pulley[0], 0.25, pulley[2]], near: { reach: 0.34, move: [0, 0.12, 0], turn: 0.5, stays: 0.4 } });
  const apples = kit.mat("apple", { surface: "cloth", gain: 1.2, grain: 0.05 });
  scene.put(new Thing().add(without(cone(0, 0.09, 0, 0.075, 0.1, 0.09), cone(0, 0.13, 0, 0.055, 0.085, 0.08)), (_x, y) => (y > 0.14 ? dark : { mat: wood, tone: 1.1 })).add(together(sphere(0.03, 0.17, 0.02, 0.04), sphere(-0.035, 0.17, -0.01, 0.04), sphere(0.01, 0.18, -0.04, 0.04), sphere(0, 0.2, 0.01, 0.036)), apples).add(shape((x, y, z) => Math.max(flat(flat(x, y - 0.18) - 0.095, z) - 0.009, 0.18 - y), [0, 0.18, 0], 0.11), dark), on(pulley[0], pulley[2]), { size: 1.15, part: bucket });
  for (let y = 0.42; y < pulley[1]; y += 0.03) scene.disc({ at: [pulley[0], y, pulley[2]], faces: [0, 0.2, 1], r: 0.012, mat: rope });

  // ── a squirrel, children round a fire, a pile of leaves, a wood stack ──
const stub: Vec3 = [O[0] + 0.1, 0.54, O[2] + 0.58];
  scene.add(capsule([O[0] + 0.04, 0.44, O[2] + 0.28], [stub[0] + 0.02, stub[1] - 0.05, stub[2] + 0.02], 0.05), { mat: bark, tone: 1.1 });
  const squirrel = scene.part({ pivot: [O[0], stub[1], O[2]], near: { reach: 0.34, at: [stub[0], stub[1] + 0.15, stub[2]], turn: 2.3, stays: 1.6 } });
  const [fur, belly] = [kit.mat("fur", { surface: "roof", gain: 1.45, grain: 0.1, glow: 0.55 }), kit.mat("belly", { surface: "wall", gain: 1.2, glow: 0.65 })];
  scene.put(
    new Thing()
      .add(melted(0.02, ellipsoid(0, 0.042, -0.012, 0.036, 0.046, 0.046), ellipsoid(0, 0.085, 0.014, 0.03, 0.042, 0.03)), (_x, y, z) => (z > 0.022 && y > 0.025 ? { mat: belly, tone: 1 } : { mat: fur, tone: 0.78 + y * 3 }))
      .add(melted(0.02, sphere(0, 0.152, 0.034, 0.043), sphere(0, 0.14, 0.074, 0.02)), (_x, y, z) => (z > 0.056 && y < 0.142 ? { mat: belly, tone: 1.1 } : { mat: fur, tone: 1.16 }))
      .add(uneven(melted(0.025, capsule([0, 0.02, -0.045], [0, 0.07, -0.09], 0.026), capsule([0, 0.07, -0.09], [0, 0.16, -0.084], 0.04), capsule([0, 0.16, -0.084], [0, 0.205, -0.118], 0.03)), 0.012, 30, 2), (_x, y, z) => ({ mat: fur, tone: z < -0.1 ? 0.7 : 0.95 + y * 1.6 }))
      .add(together(cone(-0.022, 0.205, 0.022, 0.016, 0.002, 0.026), cone(0.022, 0.205, 0.022, 0.016, 0.002, 0.026)), { mat: fur, tone: 0.8 })
      .add(together(sphere(-0.042, 0.162, 0.05, 0.006), sphere(0.042, 0.162, 0.05, 0.006)), kit.mat("black"), { shadow: false })
      .add(sphere(0, 0.088, 0.062, 0.02), gold),
    stub,
    { yaw: 1.4, size: 1.75, part: squirrel }
  );
  const fire = on(-1.35, 1.35);
  scene.put(kit.campfire(), fire, { size: 0.8 });
  scene.add(capsule(on(-1.95, 1.15), on(-1.75, 0.72), 0.075), (x, y, z) => ({ mat: bark, tone: 1 + 0.2 * noise(x * 9, y * 9, z * 4) }));
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "cap", hatMat: "cloth", sits: true }), [on(-1.84, 0.94)[0], land.ground(-1.84, 0.94) + 0.09, 0.94], { yaw: 0.9, size: 0.95, looks: 0.4 });
  const pile = on(0.95, 1.5);
  scene.add(uneven(ellipsoid(pile[0], pile[1], pile[2], 0.4, 0.2, 0.34), 0.07, 9, 2), (x, y, z) => ({ mat: [orange, gold, red][Math.floor(shadeOf(Math.floor(x * 22), Math.floor(z * 22 + y * 15)) * 3)], tone: 0.95 }));
  const child = scene.part({ pivot: on(0.42, 1.72) });
  scene.put(person(kit, { coat: "cloth", legs: "iron", hat: "hood", hatMat: "bloom", wave: true }), on(0.42, 1.72), { yaw: 0.9, size: 0.95, part: child, looks: 0.8 });
  const stack = land.ground(-1.85, -0.55);
  const logs = together(...Array.from({ length: 9 }, (_, i) => capsule([-1.95 + (i % 3) * 0.115, stack + 0.055 + Math.floor(i / 3) * 0.1, -0.7], [-1.95 + (i % 3) * 0.115, stack + 0.055 + Math.floor(i / 3) * 0.1, -0.4], 0.055)));
  scene.add(shape((x, y, z) => Math.max(logs.dist(x, y, z), z + 0.4), logs.centre, logs.reach), (x, y, z, _nx, _ny, nz) => ({ mat: nz > 0.6 ? rope : bark, tone: 1 + 0.1 * noise(x * 9, y * 9, z * 9) }));
  scene.put(new Thing().add(shape((x, y, z) => (ellipsoid(0, 0.1, 0, 0.14, 0.105, 0.14).dist(x, y, z) + 0.012 * Math.abs(Math.sin(Math.atan2(z, x) * 4))) * 0.8, [0, 0.1, 0], 0.17), orange).add(pole([0, 0.18, 0], [0.02, 0.25, 0], 0.018), dark), on(-0.62, 1.62));
  kit.tufts(300, [2.7, 2.4], land.ground, (x, z) => flat(x, z) / land.edge(x, z) < 0.94 && path(x, z) > 0.06 && flat(x - O[0], z - O[2]) > 0.75, { mat: "grass", flowers: ["bloom", "cloth"], often: 0.1, tall: 0.6 });
  kit.falling(150, [2.4, 2.1], land.ground, ["roof", "bloom", "cloth"], { r: 0.03, height: 2.4, sway: 0.2, wind: 0.35, times: 1, inside: (x, z) => flat(x, z) / land.edge(x, z) < 0.96 });

  // ── lanterns from tree to tree ──
  // ── a blue jay on the railing ──
  const blue = kit.mat("jay", { surface: "water", gain: 1.05, glow: 0.3, grain: 0.05 });
  const perch: Vec3 = [0.86, F + 0.3, 0.42];
  const sits = kit.bird(blue, blue, "dark").add(cone(0, 0.215, 0.035, 0.022, 0.003, 0.035), blue).add(ellipsoid(0, 0.085, 0.045, 0.032, 0.036, 0.042), belly);
  flies(scene, birdOf(kit, { coat: blue, belly, beak: "dark", crest: blue }), perch, { yaw: 0.9, size: 0.95, rest: sits, from: [-2.2, 0.6, 1.35], to: [2.4, 3.3, 1.4], speed: 1.9, strolls: 17 });

  const line: [Vec3, Vec3] = [[0.72, 1.98, 0.38], [L[0] - 0.1, 1.62, L[2] + 0.22]];
  scene.put(kit.string(line[0], line[1], 0, { sag: 0.12, cord: "dark" }));
  for (let i = 1; i < 5; i++) {
    const u = i / 5;
    const p: Vec3 = [0, 1, 2].map((k) => line[0][k] + (line[1][k] - line[0][k]) * u) as Vec3;
    scene.add(ellipsoid(p[0], p[1] - 0.12 * 4 * u * (1 - u) - 0.075, p[2], 0.05, 0.06, 0.05), { mat: i % 2 ? lit : kit.mat("lit red", { surface: "cloth", gain: 1.1, glow: 0.85, group: 0 }), tone: 1 }, { shadow: false });
  }
  scene.lamp([(line[0][0] + line[1][0]) / 2, 1.6, 0.4], { reach: 1.3, power: 1.1, halo: 0.4 });

  const leaves = scene.burst({ at: [0.3, 2.35, 0.4], count: 240, mat: [orange, gold, red], r: 0.036, speed: 0.95, gravity: 0.95, seconds: 2.9, spread: 2.4, up: 0.25, wide: 0.9 });
  const heap = scene.burst({ at: [pile[0], pile[1] + 0.12, pile[2]], count: 180, mat: [gold, orange, red], r: 0.036, speed: 1.35, gravity: 1.9, seconds: 1.7, spread: 1.1, wide: 0.24 });
  const nuts = scene.burst({ at: [stub[0], stub[1] + 0.12, stub[2]], count: 22, mat: [gold, orange], r: 0.03, speed: 0.9, gravity: 2.6, seconds: 1.1, spread: 1.2, wide: 0.05 });
  scene.spot("Shake the leaves down", [0.35, 2.95, 0.1], 0.85, act.burst(leaves), act.burst(leaves, 0.7));
  scene.spot("Push the tyre swing", [branch[0], 0.5, branch[2]], 0.3, act.swing(swingEnd, 6, { turn: 0.75 }));
  scene.spot("Jump into the leaves", [pile[0], pile[1] + 0.12, pile[2]], 0.4, act.go(child, 5, { move: [0.5, 0.1, -0.2] }), act.hop(child, 1.9, 0.5), act.burst(heap, 1.5), act.burst(heap, 1.8));
  scene.spot("Haul the bucket up", [pulley[0], 0.32, pulley[2]], 0.28, act.go(bucket, 8, { move: [0, F + 0.02, 0] }));
  scene.spot("Chase the squirrel", [stub[0], stub[1] + 0.15, stub[2]], 0.24, act.go(squirrel, 7, { turn: 12.5664, move: [0, 0.06, 0] }), ...[0.25, 0.75].map((after) => act.hop(squirrel, 0.5, 0.05, { after })), act.burst(nuts, 0.9));
  scene.spot("Switch the lanterns", [(line[0][0] + line[1][0]) / 2, 1.6, 0.35], 0.34, act.lamps(0));
  return scene;
}
