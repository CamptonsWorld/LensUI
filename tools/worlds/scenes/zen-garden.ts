import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, noise, pole, shape, sphere, together, without, type Vec3 } from "../shapes";

export function zenGarden(): Scene {
  const scene = new Scene("zen-garden", "Zen garden", { rock: "#6E7484", grass: "#7FA05A", wall: "#EFE4CB", roof: "#4C5F8C", wood: "#8E6246", water: "#4E9BC4", light: "#FFDB94", pine: "#2F6A5A", cloth: "#D8472F", bloom: "#F08A6A", metal: "#8E94A2", snow: "#FBF4E4" });
  scene.about = "Raked gravel around old stones, a tea house with paper doors, and a bamboo spout that fills and tips.";
  scene.words = "japan japanese calm peaceful meditation pond carp cat autumn";
  scene.view = { yaw: 0.46, pitch: 0.42, distance: 17, target: [0, 0.45, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.68, 0.55];
  scene.sky = skyLike("look-print-wave", { handles: [{ x: 0.13, y: 0.2 }, { x: 0.86, y: 0.26 }] });
  const kit = new Kit(scene, 701);
  const [gravel, moss, wood, tile, paper, stone, red] = [kit.mat("gravel", { surface: "wall", gain: 1.02, grain: 0.05 }), kit.mat("grass"), kit.mat("wood"), kit.mat("roof"), kit.mat("trim"), kit.mat("stone"), kit.mat("cloth")];
  const bamboo = kit.mat("bamboo", { surface: "grass", gain: 1.2, grain: 0.06 });

  // ── gravel in straight lines, and in rings around three groups of stones and the pond ──
  const [W, D] = [2.85, 1.95];
  const groups: [number, number, number, number][] = [[-1.55, 0.62, 0.42, 0.34], [0.12, 0.98, 0.3, 0.24], [0.3, -0.28, 0.26, 0.22]];
  const pondAt: [number, number] = [1.72, 0.62];
  const pond = (x: number, z: number) => (flat((x - pondAt[0]) / 0.86, (z - pondAt[1]) / 0.74) - 1) * 0.78 + 0.07 * noise(x * 1.9, 4, z * 1.9);
  const stones = (x: number, z: number) => groups.reduce((near, [cx, cz, a, b]) => Math.min(near, (flat((x - cx) / a, (z - cz) / b) - 1) * Math.min(a, b) + 0.03 * noise(x * 3, cx, z * 3)), 9);
  const LINE = 0.105;
  const hill = (x: number, z: number) => (stones(x, z) < 0 ? 0.05 * clamp(-stones(x, z) / 0.1, 0, 1) : 0) - (pond(x, z) < 0 ? 0.3 * clamp(-pond(x, z) / 0.12, 0, 1) : 0) + (z < -1.2 ? 0.02 * noise(x * 2, 1, z * 2) : 0);
  kit.slab({
    w: W,
    d: D,
    deep: 0.55,
    hill,
    paint: (x, z) => {
      const [s, p] = [stones(x, z), pond(x, z)];
      if (s < 0) return { mat: moss, tone: 0.9 + 0.3 * noise(x * 5, 1, z * 5) };
      if (p < 0.13) return { mat: moss, tone: 0.82 + 0.25 * noise(x * 6, 2, z * 6) };
      if (z < -0.98 + 0.06 * noise(x * 3, 1, 1) || Math.abs(x) > W - 0.16) return { mat: moss, tone: 0.9 + 0.3 * noise(x * 3, 0, z * 3) };
      const near = Math.min(s, p - 0.13);
      const groove = near < LINE * 4 ? fract(near / LINE) : fract((z + 9) / LINE);
      return { mat: gravel, tone: groove < 0.36 ? 0.7 : 1.04 };
    },
    side: (x, y, z, below) => (below < 0.1 ? { mat: gravel, tone: 0.8 } : { mat: kit.mat("soil"), tone: 0.95 + 0.3 * noise(x * 5, y * 7, z * 5) }),
  });
  kit.pool((x, z) => pond(x, z) + 0.02, -0.1, pondAt, 0.95);

  // ── the stones ──
  const rocks: [number, number, number, number, number][] = [[-1.7, 0.56, 0.27, 1.35, 3], [-1.34, 0.74, 0.16, 0.8, 5], [0.08, 0.98, 0.17, 0.7, 8], [0.28, 1.06, 0.09, 0.8, 2], [0.24, -0.3, 0.14, 1.5, 11], [0.42, -0.22, 0.09, 0.8, 4]];
  for (const [x, z, r, tall, seed] of rocks) scene.put(kit.boulder(r, seed, { flat: tall, moss: "grass" }), [x, hill(x, z) - 0.02, z], { yaw: seed });
  for (let i = 0; i < 15; i++) {
    const a = i * 0.419 + 0.1;
    const [x, z] = [pondAt[0] + Math.cos(a) * 0.93, pondAt[1] + Math.sin(a) * 0.8];
    scene.put(kit.boulder(0.09 + 0.05 * shadeOf(i, 3), i + 20, { moss: i % 3 ? null : "grass" }), [x, -0.02, z], { yaw: i });
  }

  // ── the tea house at the back: a floor on posts, paper doors, a heavy tiled roof ──
  const T: Vec3 = [-0.95, 0, -1.3];
  const [w, d, up, tall] = [1.22, 0.5, 0.22, 0.86];
  const inside = new Thing();
  inside.add(box(0, up - 0.03, 0.08, w + 0.08, 0.035, d + 0.2, 0.006), (x, _y, z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 && fract(z / 0.13) < 0.14 ? 0.72 : 1.05 + 0.08 * shadeOf(Math.floor(z / 0.13), 1) + 0.04 * noise(x * 8, 1, z * 2) }));
  inside.add(together(...[-1, -0.33, 0.33, 1].flatMap((x) => [-1, 1].map((z) => box(x * w, (up + tall) / 2 - 0.03, z * d, 0.032, (up + tall) / 2 + 0.03, 0.032)))), { mat: wood, tone: 0.72 });
  inside.add(together(box(0, up + tall - 0.1, d, w, 0.035, 0.03), box(0, up + tall - 0.1, -d, w, 0.035, 0.03)), { mat: wood, tone: 0.72 });
  // Back wall and sides of plaster, the back one with a painting.
  inside.add(box(0, up + tall / 2, -d, w, tall / 2, 0.022), (x, y) => (Math.abs(x + 0.0) < 0.12 && Math.abs(y - 0.6) < 0.23 ? (flat(x, y - 0.68) < 0.055 ? red : Math.abs(y - 0.5 - 0.06 * Math.sin(x * 18)) < 0.025 ? tile : { mat: paper, tone: 1.15 }) : { mat: gravel, tone: 0.92 }));
  inside.add(together(box(-w, up + tall / 2, 0, 0.022, tall / 2, d), box(w, up + tall / 2, 0, 0.022, tall / 2, d)), (_x, y, z) => (fract((z + 9) / 0.25) < 0.14 || fract((y - up) / 0.29) < 0.12 ? { mat: wood, tone: 0.8 } : { mat: paper, tone: 1.05 }));
  // A low table with a tea set, and the host.
  inside.add(together(box(-0.42, up + 0.13, 0.02, 0.17, 0.014, 0.12), box(-0.56, up + 0.06, 0.02, 0.014, 0.06, 0.1), box(-0.28, up + 0.06, 0.02, 0.014, 0.06, 0.1)), { mat: wood, tone: 0.8 });
  inside.add(together(ellipsoid(-0.46, up + 0.18, 0.02, 0.045, 0.036, 0.045), capsule([-0.42, up + 0.18, 0.04], [-0.38, up + 0.21, 0.05], 0.011)), kit.mat("iron")).add(together(cylinder(-0.35, up + 0.16, 0.06, 0.018, 0.016), cylinder(-0.36, up + 0.16, -0.03, 0.018, 0.016)), kit.mat("white"));
  inside.with(person(kit, { coat: "pine", legs: "pine", hat: "none", sits: true }), [-0.42, up + 0.03, -0.17], 0.1, 1.05);
  inside.lamp([-0.1, up + 0.55, 0.05], { reach: 1.1, power: 1.1 });
  // The roof: two long slopes that lift at the corners.
  const eave = up + tall - 0.02;
  const high = 0.62;
  const lift = (x: number) => 0.1 * Math.max(0, Math.abs(x) / (w + 0.24) - 0.55) ** 2 * 4;
  const cover = shape((x, y, z) => { const u = clamp(Math.abs(z) / (d + 0.36), 0, 1); const top = eave + high * (1 - u) ** 1.25 + lift(x) * u; return Math.max(Math.abs(y - top) - 0.045, Math.abs(z) - d - 0.36, Math.abs(x) - w - 0.24) * 0.62; }, [0, eave + high / 2, 0], 1.75);
  inside.add(cover, (x, y, z, _nx, ny) => (ny < -0.25 ? { mat: wood, tone: 0.75 } : Math.abs(z) > d + 0.33 || Math.abs(x) > w + 0.215 ? { mat: tile, tone: 0.72 } : fract((x + 9) / 0.115) < 0.24 ? { mat: tile, tone: 1.32 } : kit.tiles(tile, flat(Math.abs(z), y - eave - high), x, 0.12)));
  inside.add(together(box(0, eave + high + 0.035, 0, w + 0.2, 0.05, 0.06, 0.02), sphere(w + 0.2, eave + high + 0.06, 0, 0.075), sphere(-w - 0.2, eave + high + 0.06, 0, 0.075)), { mat: tile, tone: 0.8 });
  scene.put(inside, T);
  // Four paper doors: the middle two slide.
  const door = (x: number, z: number, part?: number) => scene.put(new Thing().add(box(x, up + 0.37, z, 0.2, 0.37, 0.012), (X, y) => (Math.abs(X - x) > 0.165 || Math.abs(y - up - 0.37) > 0.335 || Math.abs(X - x) < 0.017 || fract((y - up) / 0.185) < 0.19 ? { mat: wood, tone: 0.85 } : { mat: kit.mat("lit paper", { surface: "wall", gain: 1.12, glow: 0.95, group: 0, grain: 0.02 }), tone: 1 })), T, { part });
  const slides = [-1, 1].map((side) => scene.part({ pivot: [T[0] + side * 0.2, up + 0.37, T[2] + d], near: { reach: 0.55, at: [T[0], up + 0.37, T[2] + d], move: [side * 0.13, 0, 0], stays: 1 } }));
  for (const side of [-1, 1]) {
    door(side * 1.0, d);
    door(side * 0.6, d + 0.028);
    door(side * 0.2, d, slides[(side + 1) / 2]);
  }
  // A cat on the porch, a chime under the eave, a step of stone.
  const cat = scene.part({ pivot: [T[0] + 0.86, up, T[2] + d + 0.14], move: [0, 0.01, 0], beats: 3 });
  scene.put(kit.cat("ginger", { curled: true }), [T[0] + 0.86, up + 0.005, T[2] + d + 0.13], { yaw: 0.4, size: 0.9, part: cat });
  const hook: Vec3 = [T[0] + w + 0.12, eave - 0.02, T[2] + d + 0.24];
  const chime = scene.part({ pivot: hook, axis: [0, 0, 1], swing: 0.07, beats: 3, near: { reach: 0.34, turn: 0.35 } });
  scene.put(new Thing().add(pole([0, 0, 0], [0, -0.1, 0], 0.007), kit.mat("dark")).add(shape((x, y, z) => Math.max(Math.abs(flat(x, y + 0.15) - 0.055) - 0.012, flat(x, z) - 0.06, -0.17 - y), [0, -0.13, 0], 0.09), kit.mat("water")).add(pole([0, -0.12, 0], [0, -0.22, 0], 0.006), kit.mat("dark")).add(box(0, -0.28, 0, 0.028, 0.055, 0.008), red), hook, { size: 1.1, part: chime });
  scene.put(kit.boulder(0.2, 9, { flat: 0.4 }), [T[0], -0.02, T[2] + d + 0.4]);
  for (let i = 0; i < 6; i++) scene.add(cylinder(T[0] + 0.35 + i * 0.34, 0.015, -0.42 + 0.1 * Math.sin(i * 1.7) + i * 0.035, 0.12, 0.03, 0.02), (x, _y, z) => ({ mat: stone, tone: 1 + 0.12 * noise(x * 8, i, z * 8) }));

  // ── the bamboo spout: water runs in, it tips over and knocks on the stone ──
  const axle: Vec3 = [1.02, 0.27, 0.36];
  const way: Vec3 = [0.8, 0, 0.6];
  const spout = scene.part({ pivot: axle, axis: [-way[2], 0, way[0]], swing: 0.05, beats: 2 });
  const knots = (long: number) => (x: number, y: number, z: number) => ({ mat: bamboo, tone: fract((x * way[0] + z * way[2]) / long + y * 0) < 0.12 ? 0.6 : 1 });
  const tubeEnd = (s: number): Vec3 => [axle[0] + way[0] * s, axle[1] + s * 0.35, axle[2] + way[2] * s];
  scene.add(without(pole(tubeEnd(-0.3), tubeEnd(0.36), 0.05), pole(tubeEnd(0.25), tubeEnd(0.42), 0.034)), knots(0.16), { part: spout });
  for (const s of [-1, 1]) scene.add(pole([axle[0] - way[2] * 0.11 * s, -0.05, axle[2] + way[0] * 0.11 * s], [axle[0] - way[2] * 0.11 * s, 0.4, axle[2] + way[0] * 0.11 * s], 0.032), (_x, y) => ({ mat: bamboo, tone: fract(y / 0.15) < 0.12 ? 0.62 : 0.9 }));
  const feed = tubeEnd(0.3);
  const from: Vec3 = [feed[0] - 0.42, feed[1] + 0.34, feed[2] - 0.32];
  scene.add(pole([from[0], -0.05, from[2]], [from[0], from[1] + 0.05, from[2]], 0.04), (_x, y) => ({ mat: bamboo, tone: fract(y / 0.18) < 0.1 ? 0.62 : 0.85 }));
  scene.add(pole(from, [feed[0] - 0.02, feed[1] + 0.27, feed[2] - 0.015], 0.03), knots(0.2));
  for (let i = 0; i < 26; i++) scene.disc({ at: [feed[0] + kit.between(-0.012, 0.012), feed[1] + 0.02 + 0.24 * (i / 26), feed[2] + kit.between(-0.012, 0.012)], faces: [0, 0.3, 1], r: 0.022, mat: kit.mat("splash"), moves: DISC.glint, start: i / 26, light: [1, 0.9, 0, 0] });

  // ── the pond: three koi and lilies ──
  const shoal = [0, 2.2, 4.1].map((a, i) => {
    const swim = scene.part({ pivot: [pondAt[0], -0.08, pondAt[1]], turns: i === 1 ? -1 : 1 });
    const [r, long] = [0.34 + 0.07 * i, 0.27 + 0.03 * i];
    scene.put(kit.fish(long, i === 1 ? "white" : "cloth", "white", { stripes: i === 1 ? "cloth" : "white", deep: 0.24 }), [pondAt[0] + Math.sin(a) * r, -0.075, pondAt[1] + Math.cos(a) * r], { yaw: a + (i === 1 ? -Math.PI / 2 : Math.PI / 2), part: swim });
    return swim;
  });
  for (const [x, z, r] of [[1.4, 1.05, 0.1], [1.58, 1.12, 0.075], [2.2, 0.35, 0.095]]) scene.add(shape((X, y, Z) => Math.max(flat(X - x, Z - z) - r, Math.abs(y + 0.07) - 0.014, 0.03 - Math.abs(Math.atan2(Z - z, X - x))), [x, -0.07, z], r * 1.1), kit.mat("leaf"));
  scene.add(together(ellipsoid(1.42, -0.02, 1.05, 0.035, 0.05, 0.035), ellipsoid(1.45, -0.03, 1.07, 0.045, 0.025, 0.03), ellipsoid(1.385, -0.03, 1.04, 0.045, 0.025, 0.03)), kit.mat("bloom"));

  // ── a red maple, two pines, stone lanterns, a bamboo fence ──
  const maple: Vec3 = [-2.25, 0, -0.25];
  scene.put(kit.tree(1.55, 0.72, { mat: "cloth", with: "bloom", lean: 0.16 }), maple);
  for (let i = 0; i < 46; i++) {
    const a = kit.rnd() * 6.283;
    const r = 0.75 * Math.sqrt(kit.rnd());
    const [x, z] = [maple[0] + Math.cos(a) * r, maple[2] + Math.sin(a) * r];
    if (Math.abs(x) < W && Math.abs(z) < D) scene.disc({ at: [x, hill(x, z) + 0.012, z], faces: [0, 1, 0.1], r: 0.026, mat: i % 3 ? red : kit.mat("bloom") });
  }
  kit.falling(260, [W - 0.1, D - 0.1], hill, ["cloth", "bloom"], { r: 0.027, height: 1.4, sway: 0.16, wind: 0.25, times: 1, inside: (x, z) => flat(x - maple[0], z - maple[2]) < 0.8 });
  scene.put(kit.pine(1.3, 0.42), [2.45, 0, -1.45]);
  scene.put(kit.pine(0.95, 0.34), [1.95, 0, -1.6]);
  scene.put(kit.bush(0.22, "pine"), [1.5, 0, -1.5]);
  scene.put(kit.bush(0.17, "leaf"), [1.2, 0, -1.62]);
  const lantern = new Thing()
    .add(cylinder(0, 0.03, 0, 0.13, 0.035, 0.012), stone)
    .add(cylinder(0, 0.2, 0, 0.05, 0.15, 0.01), { mat: stone, tone: 0.92 })
    .add(cylinder(0, 0.37, 0, 0.12, 0.028, 0.01), stone)
    .add(box(0, 0.46, 0, 0.078, 0.07, 0.078, 0.01), (x, y, z) => (Math.max(Math.abs(x), Math.abs(z)) > 0.07 && Math.min(Math.abs(x), Math.abs(z)) < 0.045 && Math.abs(y - 0.46) < 0.045 ? kit.mat("lit") : { mat: stone, tone: 0.95 }))
    .add(cone(0, 0.58, 0, 0.18, 0.03, 0.055), { mat: stone, tone: 0.88 })
    .add(sphere(0, 0.655, 0, 0.035), stone)
    .lamp([0, 0.46, 0], { reach: 0.75, power: 1.3, halo: 0.35 });
  scene.put(lantern, [1.02, 0, -0.62], { size: 1.1 });
  scene.put(lantern, [-2.42, 0, 1.3], { size: 0.95 });
  for (let x = 0.62; x < W - 0.1; x += 0.075) scene.add(pole([x, -0.03, -1.83], [x, 0.62 + 0.03 * shadeOf(x * 40), -1.83], 0.034), { mat: bamboo, tone: 0.72 + 0.2 * shadeOf(x * 31, 2) });
  scene.add(together(box(1.7, 0.18, -1.79, 1.08, 0.022, 0.02), box(1.7, 0.46, -1.79, 1.08, 0.022, 0.02)), kit.mat("dark"));

  // ── the gardener, who pulls the rake ──
  const start: Vec3 = [-0.75, 0, 1.45];
  const gardener = scene.part({ pivot: start });
  const rake = new Thing()
    .with(person(kit, { coat: "roof", legs: "iron", hat: "straw", hatMat: "sand" }), [0, 0, 0], -Math.PI / 2)
    .add(pole([0.05, 0.3, 0.09], [0.5, 0.05, 0.05], 0.013), wood)
    .add(together(box(0.52, 0.045, 0.05, 0.016, 0.016, 0.13), ...[-2, -1, 0, 1, 2].map((k) => pole([0.52, 0.045, 0.05 + k * 0.05], [0.53, -0.005, 0.05 + k * 0.05], 0.009))), wood);
  scene.put(rake, start, { size: 1.05, part: gardener });

  // ── a robin on the gravel ──
  const ROBIN: Vec3 = [0.35, 0.005, 1.25];
  const breast = kit.mat("breast", { surface: "roof", gain: 1.35, glow: 0.3 });
  const robin = kit.bird("wood", "wood", "brass").add(ellipsoid(0, 0.095, 0.05, 0.042, 0.04, 0.035), breast);
  comes(scene, robin, ROBIN, { yaw: -0.6, size: 1.6, hops: [0.05, 0.24], from: [-2.1, ROBIN[1], 0.75], to: [0.6, ROBIN[1], 1.95], speed: 1.3, strolls: 9 });

  const leaves = scene.burst({ at: [maple[0] + 0.15, 1.15, maple[2] + 0.2], count: 170, mat: [red, kit.mat("bloom")], r: 0.03, speed: 0.75, gravity: 0.85, seconds: 2.6, spread: 1.6, up: 0.35, wide: 0.42 });
  const clack = scene.burst({ at: [tubeEnd(0.34)[0], 0.12, tubeEnd(0.34)[2]], count: 80, mat: [kit.mat("splash"), kit.mat("white")], r: 0.026, speed: 1.0, gravity: 3, seconds: 0.9, spread: 0.6, way: [way[0], 0.5, way[2]], wide: 0.03 });
  const crumbs = scene.burst({ at: [pondAt[0] + 0.1, 0.35, pondAt[1] + 0.1], count: 60, mat: [kit.mat("sand"), kit.mat("brass")], r: 0.022, speed: 0.35, gravity: 1.7, seconds: 0.9, spread: 1.4, up: 0.4, wide: 0.12 });
  const rings = scene.burst({ at: [pondAt[0], -0.03, pondAt[1]], count: 80, mat: [kit.mat("splash"), kit.mat("white")], r: 0.024, speed: 0.7, gravity: 2.4, seconds: 0.8, spread: 1.1, wide: 0.24 });
  const ding = kit.mat("ding", { surface: "light", gain: 1.1, glow: 0.8, soft: true });
  const notes = scene.burst({ at: [hook[0], hook[1] - 0.15, hook[2]], count: 24, mat: ding, r: 0.026, speed: 0.55, gravity: -0.05, seconds: 1.6, ball: true, wide: 0.04, light: [1, 1, 0, 0] });
  scene.spot("Tip the bamboo spout", [axle[0] + 0.1, axle[1] + 0.05, axle[2] + 0.05], 0.36, act.swing(spout, 2, { turn: -0.85 }), act.burst(clack, 0.12));
  scene.spot("Feed the koi", [pondAt[0] + 0.15, -0.05, pondAt[1] + 0.1], 0.55, act.burst(crumbs), act.burst(rings, 0.7), act.burst(rings, 1.5), ...shoal.map((s, i) => act.spin(s, 5, i === 1 ? -1 : 1, { after: 0.4 })));
  scene.spot("Slide the paper doors", [T[0], up + 0.38, T[2] + d], 0.36, ...slides.map((s, i) => act.flip(s, 1.3, { move: [i ? 0.4 : -0.4, 0, 0] })));
  scene.spot("Shake the maple", [maple[0] + 0.12, 1.15, maple[2]], 0.6, act.burst(leaves), act.burst(leaves, 0.6));
  scene.spot("Rake the gravel", [start[0] + 0.1, 0.25, start[2]], 0.34, act.go(gardener, 9, { move: [-1.15, 0, 0] }));
  scene.spot("Ring the wind chime", [hook[0], hook[1] - 0.18, hook[2]], 0.22, act.swing(chime, 3, { turn: 0.7 }), act.burst(notes, 0.1), act.burst(notes, 0.8));
  scene.spot("Switch the lanterns", [1.02, 0.5, -0.62], 0.26, act.lamps(0));
  return scene;
}
