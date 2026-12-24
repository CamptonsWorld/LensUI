import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaper } from "../animals";
import { crystal, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, ellipsoid, facets, flat, fract, noise, pole, shape, sphere, together, uneven, without, type Vec3 } from "../shapes";

export function crystalCave(): Scene {
  const scene = new Scene("crystal-cave", "Crystal cave", { rock: "#4B4666", grass: "#4A8F7A", wall: "#CDBBA4", roof: "#E0669E", wood: "#7A5240", water: "#38C6DE", light: "#FFCB7A", pine: "#7C6AF0", cloth: "#D8506A", bloom: "#E676D8", metal: "#8088A4", snow: "#EAF2FF" });
  scene.about = "A hollow rock full of crystals, where your pointer is a torch. A mine cart runs into the tunnel and back.";
  scene.words = "gems cavern mining underground golem magic";
  scene.torch = 2.4;
  scene.view = { yaw: 0.42, pitch: 0.3, distance: 17, target: [0, 0.75, 0] };
  scene.key = [-0.2, 0.55, 0.81];
  scene.sky = skyLike("soft-lilac-hour", { stops: ["#080618", "#161035", "#2C1F5E", "#4A3A8C", "#7C5FC0"] });
  const kit = new Kit(scene, 101);
  const [rock, wood, iron] = [kit.mat("rock"), kit.mat("wood"), kit.mat("iron")];

  // ── the hollow rock: everything nearer than a slanted cut is gone ──
  const cut = (x: number, y: number, z: number) => x * 0.38 + y * 0.18 + z * 0.92 - 1.62;
  const outer = (x: number, y: number, z: number) => ellipsoid(0, 0.85, -0.1, 3.0, 2.15, 2.5).dist(x, y, z) + 0.26 * noise(x * 1.1, y * 1.1, z * 1.1) + 0.1 * noise(x * 3, y * 3, z * 3);
  const inner = (x: number, y: number, z: number) => Math.max(ellipsoid(0.1, 0.85, 0.35, 2.45, 1.62, 2.25).dist(x, y, z) + 0.2 * noise(x * 1.7, y * 1.7, z * 1.7 + 4) + 0.08 * noise(x * 4.4, y * 4.4, z * 4.4), floor(x, z) - y);
  const pool = (x: number, z: number) => flat((x - 1.15) / 1.25, z - 0.62) - 0.62 + 0.12 * noise(x * 2, 3, z * 2);
  const floor = (x: number, z: number) => 0.07 * noise(x * 1.4, 1, z * 1.4) - 0.2 * Math.max(0, Math.min(1, (0.1 - pool(x, z)) / 0.18));
  const tunnel = (x: number, y: number, z: number) => Math.max(Math.abs(z + 0.42) - 0.36, y - 0.78 + 0.7 * Math.max(0, Math.abs(z + 0.42) - 0.2), 0.03 - y, x + 1.7, -2.65 - x);
  scene.add(shape((x, y, z) => Math.max(outer(x, y, z), -inner(x, y, z), cut(x, y, z), -tunnel(x, y, z)) * 0.55, [0, 0.85, -0.2], 3.4), (x, y, z, _nx, ny) => {
    if (tunnel(x, y, z) < 0.06 && x < -1.7) return { mat: rock, tone: 0.4 };
    if (cut(x, y, z) > -0.07) return { mat: kit.mat("cut", { surface: "rock", gain: 1.25, grain: 0.12 }), tone: 0.9 + 0.22 * Math.sin((outer(x, y, z) + 0.05 * noise(x * 5, y * 5, z * 5)) * 26) };
    if (inner(x, y, z) < 0.06 && ny > 0.6 && y < 0.3) return { mat: kit.mat("gravel", { surface: "rock", gain: 1.3, grain: 0.3 }), tone: 0.95 };
    return { mat: rock, tone: 0.9 + 0.2 * noise(x * 3.4, y * 3.4, z * 3.4) };
  });
  kit.pool((x, z) => pool(x, z), -0.06, [1.15, 0.62], 1.2);

  // ── crystals: some shine by themselves ──
  const shining = (name: string, surface: "bloom" | "water" | "pine" | "roof") => kit.mat(name, { surface, gain: 1.35, glow: 0.42, grain: 0.05, group: 1 });
  const [pink, cyan, violet, rose] = [shining("pink crystal", "bloom"), shining("cyan crystal", "water"), shining("violet crystal", "pine"), shining("rose crystal", "roof")];
  const cluster = (at: Vec3, mat: number, size: number, n: number, seed: number, glow = 0) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + seed;
      const out = i ? 0.17 * size * (0.7 + 0.5 * fract(seed * 7 + i * 0.37)) : 0;
      const h = size * (i ? 0.4 + 0.42 * fract(seed * 3 + i * 0.61) : 1);
      scene.put(crystal(kit, h, h * 0.16 + 0.03, mat, { lean: i ? [Math.cos(a) * 0.42, Math.sin(a) * 0.42] : [0.06, 0.05], glow: i ? 0 : glow, group: 1 }), [at[0] + Math.cos(a) * out, at[1], at[2] + Math.sin(a) * out], { yaw: seed + i });
    }
  };
  cluster([-0.55, 0, -1.25], violet, 1.35, 7, 0.4, 1.1);
  cluster([0.75, 0.02, -1.15], cyan, 1.05, 6, 1.7, 1);
  cluster([1.95, 0.05, -0.55], pink, 0.95, 6, 2.9, 1);
  cluster([-1.75, 0.05, 0.55], rose, 0.62, 5, 4.2, 0.8);
  cluster([0.2, -0.02, 1.28], cyan, 0.34, 4, 5.1);
  cluster([2.05, 0.02, 0.95], violet, 0.36, 4, 0.9);
  // Hanging from the roof, and long stones between them.
  for (const [x, z, h, m] of [[0.55, -0.75, 0.62, 0], [-1.05, -0.65, 0.5, 1], [1.5, -0.35, 0.42, 2]]) scene.put(hang(crystal(kit, h, h * 0.16, [pink, cyan, violet][m])), [x, 2.25 - 0.18 * Math.abs(x) - 0.06 * h, z]);
  function hang(t: Thing): Thing {
    const out = new Thing();
    for (const s of t.solids) out.add(shape((x, y, z) => s.shape.dist(x, -y, z), [s.shape.centre[0], -s.shape.centre[1], s.shape.centre[2]], s.shape.reach), s.paint);
    return out;
  }
  for (const [x, z, h, r] of [[-0.35, -0.95, 0.72, 0.13], [0.05, -0.45, 0.4, 0.09], [1.05, -0.8, 0.55, 0.11], [-1.5, -0.15, 0.45, 0.1], [2.0, 0.1, 0.35, 0.09], [-0.75, 0.05, 0.3, 0.07]]) scene.add(uneven(cone(x, 2.3 - 0.16 * Math.abs(x) - h / 2, z, 0.006, r, h / 2 + 0.12), 0.03, 7, x), { mat: rock, tone: 1.1 });

  // ── the mine: a timbered tunnel, rails, a cart ──
  const door = new Thing()
    .add(together(box(0, 0.42, -0.4, 0.055, 0.44, 0.06, 0.01), box(0, 0.42, 0.4, 0.055, 0.44, 0.06, 0.01), box(0, 0.9, 0, 0.075, 0.06, 0.52, 0.01), pole([0.02, 0.66, -0.36], [0.02, 0.86, -0.16], 0.03), pole([0.02, 0.66, 0.36], [0.02, 0.86, 0.16], 0.03)), (x, y, z) => ({ mat: wood, tone: 0.95 + 0.14 * noise(x * 4, y * 12, z * 12) }))
    .with(kit.paperLantern(0.07), [0.1, 0.86, 0.3]);
  scene.put(door, [-1.62, 0, -0.42]);
  for (let i = 0; i < 20; i++) scene.add(box(-2.9 + i * 0.2, 0.03, -0.42, 0.045, 0.022, 0.25, 0.006), { mat: wood, tone: 0.8 });
  for (const z of [-0.56, -0.28]) scene.add(box(-0.95, 0.075, z, 1.98, 0.022, 0.016), { mat: kit.mat("metal"), tone: 1.1 });
  scene.add(together(box(1.0, 0.14, -0.42, 0.04, 0.12, 0.2, 0.01), pole([1.02, 0.02, -0.42], [1.2, 0.18, -0.42], 0.03)), wood);
  const roll = scene.part({ pivot: [0.45, 0, -0.42], axis: [0, 0, 1] });
  const cart = new Thing()
    .add(without(shape((x, y, z) => Math.max(Math.abs(x) - 0.2 - 0.16 * (y - 0.15), Math.abs(z) - 0.15 - 0.12 * (y - 0.15), Math.abs(y - 0.29) - 0.14) * 0.9, [0, 0.29, 0], 0.34), box(0, 0.42, 0, 0.18, 0.12, 0.13)), (x, y) => (Math.abs(x) > 0.17 || y > 0.4 || y < 0.18 ? iron : { mat: wood, tone: 1.05 }))
    .add(together(...[-0.12, 0.12].flatMap((x) => [-0.14, 0.14].map((z) => shape((X, y, Z) => Math.max(flat(X - x, y - 0.13) - 0.055, Math.abs(Z - z) - 0.02), [x, 0.13, z], 0.08)))), iron);
  for (const [x, z, h, m] of [[-0.08, 0.02, 0.26, 0], [0.06, -0.05, 0.3, 1], [0.1, 0.05, 0.2, 2], [-0.02, 0.07, 0.17, 3]]) cart.with(crystal(kit, h, h * 0.22, [pink, cyan, violet, rose][m], { lean: [x * 1.4, z * 1.4] }), [x, 0.32, z]);
  scene.put(cart, [0.45, 0, -0.42], { part: roll });

  // ── a miner's things ──
  scene.put(kit.lampPost(0.42, { post: "dark" }), [-0.45, 0, 0.42]);
  scene.put(kit.barrel(0.28), [-1.1, 0.02, 0.62]);
  scene.put(kit.crate(0.24), [-0.82, 0.02, 0.78], { yaw: 0.4 });
  scene.add(together(pole([-0.6, 0.02, 0.86], [-0.72, 0.42, 0.7], 0.014)), wood);
  scene.add(capsule([-0.84, 0.36, 0.76], [-0.6, 0.46, 0.64], 0.018), iron);

  // ── a giant asleep under the floor, a fish that glows, a miner at the top of his rope ──
  const G: Vec3 = [-0.36, 0.03, 1.06];
  const RISES = 0.62;
  const stony = kit.mat("giant", { surface: "rock", gain: 1.75, grain: 0.14 });
  const rocks = (...list: [number, number, number, number, number][]) => together(...list.map(([x, y, z, r, seed]) => facets(x, y, z, r, 15, seed, 1.08)));
  const wakes = scene.part({ pivot: G, shown: [0, RISES, 0] });
  const eyes = kit.mat("giant's eyes", { surface: "water", gain: 1.5, glow: 1 });
  scene.put(
    new Thing()
      .add(rocks([0, 0.36, 0, 0.25, 3], [0, 0.67, 0.04, 0.16, 8], [-0.29, 0.48, 0.02, 0.13, 12], [-0.36, 0.28, 0.1, 0.105, 15], [-0.33, 0.12, 0.17, 0.1, 19], [-0.13, 0.08, 0.02, 0.12, 22], [0.13, 0.08, 0.02, 0.12, 26]), (x, y, z) => ({ mat: stony, tone: 0.9 + 0.16 * noise(x * 7, y * 7, z * 7) }))
      .add(together(sphere(-0.062, 0.69, 0.18, 0.026), sphere(0.062, 0.69, 0.18, 0.026)), eyes, { shadow: false })
      .with(crystal(kit, 0.24, 0.06, violet, { lean: [0.1, -0.12] }), [0.02, 0.76, -0.02])
      .with(crystal(kit, 0.17, 0.045, pink, { lean: [-0.3, -0.05] }), [-0.09, 0.74, 0])
      .with(crystal(kit, 0.2, 0.05, violet, { lean: [-0.25, -0.2] }), [-0.27, 0.56, -0.02]),
    [G[0], G[1] - RISES, G[2]],
    { yaw: 0.35, size: 0.9, part: wakes }
  );
  const shoulder: Vec3 = [G[0] + 0.22, G[1] - RISES + 0.43, G[2] - 0.07];
  const waves = scene.part({ pivot: shoulder, axis: [0.35, 0, 1], shown: [0, RISES, 0] });
  scene.put(new Thing().add(rocks([0.29, 0.48, 0.02, 0.13, 31], [0.42, 0.62, 0.05, 0.1, 34], [0.5, 0.78, 0.07, 0.105, 37]), (x, y, z) => ({ mat: stony, tone: 0.9 + 0.16 * noise(x * 7, y * 7, z * 7) })), [G[0], G[1] - RISES, G[2]], { yaw: 0.35, size: 0.9, part: waves });

  const glowing = kit.mat("glowing fish", { surface: "water", gain: 1.6, glow: 0.75 });
  const leaps: Vec3 = [1.12, -0.12, 0.66];
  const fish = leaper(scene, kit.fish(0.46, glowing, kit.mat("glowing fin", { surface: "bloom", gain: 1.3, glow: 0.8 }), { deep: 0.5 }), leaps, 0.46);
  const splashes = [-0.42, 0.42].map((x) => scene.burst({ at: [leaps[0] + x, -0.04, leaps[2]], count: 34, mat: [kit.mat("splash"), eyes], r: 0.024, speed: 1.35, gravity: 3.6, seconds: 0.95, spread: 0.6, wide: 0.05 }));

  const rope: Vec3 = [0.42, 0.04, 0.02];
  const DROPS = 2.4;
  scene.add(pole([rope[0], 0.2, rope[2]], [rope[0], 2.55, rope[2]], 0.014), { mat: wood, tone: 1.3 });
  const miner = scene.part({ pivot: rope, shown: [0, -DROPS, 0] });
  scene.put(
    person(kit, { coat: "cloth", legs: "iron", hat: "cap", hatMat: "brass", wave: true })
      .disc({ at: [0, 0.42, 0.075], faces: [0, 0.1, 1], r: 0.03, mat: kit.mat("glow"), light: [1, 1, 0, 0] })
      .add(box(0, 0.24, -0.075, 0.05, 0.07, 0.03, 0.01), kit.mat("wood")),
    [rope[0] - 0.1, rope[1] + DROPS, rope[2] + 0.05],
    { yaw: 0.3, part: miner }
  );

  // ── bats, drops, dust in the light ──
  const bats = scene.part({ pivot: [0.2, 0, -0.1], turns: 1, move: [0, 0.08, 0], beats: 4 });
  for (const [a, r, y] of [[0.2, 1.1, 1.35], [0.7, 1.3, 1.6], [2.9, 1.2, 1.45], [4.4, 1.0, 1.25]]) {
    const bat = new Thing().add(ellipsoid(0, 0, 0, 0.04, 0.045, 0.06), kit.mat("black"));
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) for (const f of [-1, 1]) bat.disc({ at: [s * (0.04 + i * 0.032), 0.05 * Math.sin((i / 6) * 3), -0.02 - 0.02 * (i % 3)], faces: [0, f, 0.4], r: 0.03 - i * 0.002, mat: kit.mat("black") });
    scene.put(bat, [0.2 + Math.sin(a) * r, y, -0.1 + Math.cos(a) * r], { yaw: a + Math.PI / 2, part: bats });
  }
  for (let i = 0; i < 46; i++) scene.disc({ at: [kit.between(-1.9, 2.1), kit.between(0.2, 1.7), kit.between(-1.2, 0.9)], faces: [0, 1, 0], r: 0.014, mat: kit.mat("glow"), moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  const chime = scene.burst({ at: [-0.5, 0.95, -1.1], count: 80, mat: [pink, cyan, violet], r: 0.026, speed: 1.2, gravity: 0.7, seconds: 2.4, spread: 1, wide: 0.3, light: [1, 1, 0, 0] });
  const chime2 = scene.burst({ at: [0.8, 0.8, -1.0], count: 60, mat: [cyan, rose], r: 0.024, speed: 1.1, gravity: 0.7, seconds: 2.4, spread: 1, wide: 0.25, light: [1, 1, 0, 0] });
  scene.spot("Wake the stone giant", [G[0], G[1] + 0.12, G[2]], 0.32, act.go(wakes, 7, { move: [0, RISES, 0] }), act.go(waves, 7, { move: [0, RISES, 0] }), act.swing(waves, 2, { turn: 0.55, after: 2.4 }));
  scene.spot("Make the glowing fish leap", [leaps[0], 0.05, leaps[2]], 0.42, act.spin(fish, 1.7, 1), act.burst(splashes[1], 0.42), act.burst(splashes[0], 1.15));
  scene.spot("Slide the miner down the rope", [rope[0], 1.5, rope[2]], 0.34, act.go(miner, 6, { move: [0, -DROPS, 0] }), act.swing(miner, 1.6, { turn: 0.5, after: 2.4 }));
  scene.spot("Send the cart into the tunnel", [0.45, 0.3, -0.42], 0.4, act.go(roll, 7, { move: [-3.1, 0, 0] }));
  scene.spot("Tap the crystals", [0.05, 0.65, -1.15], 0.85, act.burst(chime), act.burst(chime2, 0.35));
  scene.spot("Switch the crystals' glow", [1.95, 0.5, -0.5], 0.5, act.lamps(1));
  scene.spot("Switch the lanterns", [-1.45, 0.75, -0.15], 0.4, act.lamps(0));
  scene.spot("Startle the bats", [0.2, 1.45, 0], 0.6, act.spin(bats, 5, 2));
  return scene;
}
