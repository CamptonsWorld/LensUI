import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, comes, gnome } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, noise, pole, shape, sphere, tipped, together, uneven, unit, type Vec3, without } from "../shapes";
import { birdOf, flies } from "../wings";

export function greenhouse(): Scene {
  const scene = new Scene("greenhouse", "Greenhouse", { rock: "#7F8C8A", grass: "#5FA05A", wall: "#E8E2D0", roof: "#C9714A", wood: "#7E5A44", water: "#7CC9D8", light: "#FFD97A", pine: "#2F6F5E", cloth: "#E46A5E", bloom: "#F2A0C4", metal: "#5E7C78", snow: "#F4FBF6" });
  scene.about = "Iron and glass in the rain, warm inside, with a lemon tree, a robot that waters and butterflies.";
  scene.words = "plants garden flowers botanical vegetables nature green";
  scene.view = { yaw: 0.5, pitch: 0.34, distance: 17, target: [0, 0.95, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("soft-lagoon", { stops: ["#12302F", "#24534F", "#4C8A7C", "#A8C79A", "#F2E8B8"], brightness: 0.85 });
  scene.air.rain = 4.2;
  const kit = new Kit(scene, 443);
  const [frame, white, clay, soil, leaf, brass, wood] = [kit.mat("metal"), kit.mat("white"), kit.mat("roof"), kit.mat("soil", { gain: 0.62 }), kit.mat("leaf", { gain: 1.2 }), kit.mat("brass"), kit.mat("wood")];

  // ── the garden it stands in ──
  const [W, D] = [1.62, 1.18];
  const { ground } = kit.island({
    r: 2.75,
    seed: 53,
    deep: 1.3,
    uneven: 0.8,
    hill: () => 0,
    paint: (x, z) => {
      const path = Math.abs(x) < 0.26 && z > D;
      if (Math.abs(x) < W + 0.1 && Math.abs(z) < D + 0.1) return { mat: kit.mat("stone"), tone: fract(x / 0.24 + 0.5 * (Math.floor(z / 0.24) & 1)) < 0.07 || fract(z / 0.24) < 0.07 ? 0.66 : 0.92 + 0.16 * shadeOf(Math.floor(x / 0.24 + 0.5 * (Math.floor(z / 0.24) & 1)), Math.floor(z / 0.24)) };
      if (path) return { mat: kit.mat("rock"), tone: 0.86 + 0.26 * shadeOf(Math.floor(x / 0.14), Math.floor(z / 0.13)) };
      return { mat: kit.mat("grass"), tone: 0.9 + 0.26 * noise(x * 1.8, 0, z * 1.8) };
    },
  });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  // ── the house of glass: a low wall, slim iron ribs, a pointed roof with a lantern on top ──
  const [H, P] = [1.12, 0.78];
  const base = 0.24;
  const wall = kit.mat("brick", { surface: "roof", gain: 0.85, grain: 0.1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.max(Math.abs(x) - W, Math.abs(z) - D)) - 0.05, y - base, -0.1 - y, z > 0 && Math.abs(x) < 0.27 ? 1 : -1), [0, 0.1, 0], 2.1), (x, y, z, nx, ny) => (ny > 0.6 ? { mat: white, tone: 0.86 } : { mat: wall, tone: fract((Math.abs(nx) > 0.6 ? z : x) / 0.17 + 0.5 * (Math.floor(y / 0.075) & 1)) < 0.1 || fract(y / 0.075) < 0.16 ? 0.66 : 0.98 }));
  const roofAt = (z: number) => H + P * (1 - Math.abs(z) / D);
  const bars: [Vec3, Vec3, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const x = -W + (i / 6) * 2 * W;
    const thick = i % 6 ? 0.016 : 0.026;
    for (const z of [-D, D]) if (!(z > 0 && Math.abs(x) < 0.2)) bars.push([[x, base, z], [x, H, z], thick]);
    bars.push([[x, H, -D], [x, H + P, 0], thick], [[x, H, D], [x, H + P, 0], thick]);
  }
  for (const z of [-D, D]) bars.push([[-W, H, z], [W, H, z], 0.026], [[-W, (base + H) / 2 + 0.1, z], [z > 0 ? -0.27 : W, (base + H) / 2 + 0.1, z], 0.012]);
  bars.push([[0.27, (base + H) / 2 + 0.1, D], [W, (base + H) / 2 + 0.1, D], 0.012], [[-W, H + P, 0], [W, H + P, 0], 0.032]);
  for (const x of [-W, W]) for (const z of [-0.6, 0, 0.6]) bars.push([[x, base, z * D * 1.02], [x, roofAt(z * D), z * D * 1.02], 0.016]);
  for (const x of [-W, W]) bars.push([[x, H, -D], [x, H, D], 0.022]);
  for (const z of [-0.5, 0.5]) bars.push([[-W, roofAt(z * D), z * D], [W, roofAt(z * D), z * D], 0.012]);
  scene.add(together(...bars.slice(0, 12).map(([a, b, r]) => pole(a, b, r))), frame);
  scene.add(together(...bars.slice(12, 26).map(([a, b, r]) => pole(a, b, r))), frame);
  scene.add(together(...bars.slice(26).map(([a, b, r]) => pole(a, b, r))), frame);
  for (let i = 0; i < 9; i++) scene.add(sphere(-W + (i / 8) * 2 * W, H + P + 0.05, 0, 0.028), frame);
  // Light caught in some of the panes: slanting strokes, the way glass is drawn.
  const shine = kit.mat("shine", { surface: "snow", gain: 1.1, glow: 0.3, soft: true });
  for (const [x, z, front] of [[-1.35, 0.3, 0], [-0.3, 0.55, 0], [0.78, 0.25, 0], [1.32, 0.7, 0], [-1.35, 0, 1], [0.8, 0, 1]] as const) {
    for (let k = 0; k < 14; k++)
      for (const side of [0, 0.075]) {
        const u = k / 14;
        const at: Vec3 = front ? [x - 0.12 + u * 0.24 + side, 0.45 + u * 0.42, D + 0.01] : [x - 0.12 + u * 0.24 + side, 0, D * (1 - z) - u * 0.2];
        if (!front) at[1] = roofAt(at[2]) + 0.015;
        scene.disc({ at, faces: front ? [0, 0.1, 1] : [0, 0.83, 0.55], r: 0.017, mat: shine, light: [0.9, 0.9, 0, 0] });
      }
  }
  // The door, half open.
  const door = scene.part({ pivot: [-0.25, 0, D], axis: [0, 1, 0], near: { reach: 0.38, at: [-0.13, 0.55, D + 0.1], turn: -0.5, stays: 1 } });
  scene.put(new Thing().add(together(box(0.24, 0.5, 0, 0.022, 0.5, 0.018), box(0.0, 0.5, 0, 0.022, 0.5, 0.018), box(0.12, 0.98, 0, 0.14, 0.022, 0.018), box(0.12, 0.42, 0, 0.14, 0.018, 0.018)), white).add(box(0.12, 0.2, 0, 0.12, 0.2, 0.014), { mat: white, tone: 0.92 }).add(sphere(0.2, 0.5, 0.025, 0.02), brass), [-0.25, 0.02, D + 0.01], { yaw: -1.05, part: door });

  // ── inside: beds along the walls, a lemon tree in the middle, a table to work at ──
  for (const [x, z, w, d] of [[-0.95, -0.85, 0.58, 0.2], [0.9, -0.85, 0.6, 0.2], [-1.36, 0.1, 0.17, 0.62], [1.36, 0.1, 0.17, 0.62]]) {
    scene.add(box(x, 0.15, z, w, 0.13, d, 0.01), (X, _y, Z, _nx, ny) => (ny > 0.6 && Math.abs(X - x) < w - 0.03 && Math.abs(Z - z) < d - 0.03 ? soil : { mat: wood, tone: 1.05 }));
  }
  const plants: [number, number, () => Thing][] = [];
  const tomato = (): Thing => {
    const t = new Thing().add(pole([0, 0, 0], [0, 0.55, 0], 0.01), wood);
    for (let i = 0; i < 60; i++) { const a = i * 2.4; const y = 0.06 + (i / 60) * 0.48; const r = 0.09 * (1.1 - y); t.disc({ at: [Math.cos(a) * r, y, Math.sin(a) * r], faces: [Math.cos(a) * 0.6, 0.6, Math.sin(a) * 0.6], r: 0.034, mat: leaf, moves: DISC.sway, start: 0.1, tone: 0.75 + 0.5 * fract(i * 0.37) }); }
    for (let i = 0; i < 6; i++) t.add(sphere(Math.cos(i * 2.1) * 0.08, 0.14 + i * 0.065, Math.sin(i * 2.1) * 0.08, 0.032), kit.mat("cloth"));
    return t;
  };
  const lettuce = (): Thing => new Thing().add(uneven(ellipsoid(0, 0.05, 0, 0.1, 0.07, 0.1), 0.04, 13, kit.rnd() * 9), (_x, y, _z, _nx, ny) => ({ mat: leaf, tone: 1 + 0.25 * ny + y }));
  const flowers = (mat: "bloom" | "white" | "cloth" | "brass"): Thing => {
    const t = new Thing();
    for (let i = 0; i < 9; i++) { const [x, z, h] = [kit.between(-0.11, 0.11), kit.between(-0.09, 0.09), kit.between(0.16, 0.32)]; for (let k = 0; k < 6; k++) t.disc({ at: [x, (k / 6) * h, z], faces: [0.2, 0.3, 0.9], r: 0.018, mat: leaf, moves: DISC.sway, start: 0.06 * k }); for (let k = 0; k < 6; k++) t.disc({ at: [x + Math.cos(k * 1.047) * 0.024, h, z + Math.sin(k * 1.047) * 0.024], faces: [0.1, 0.9, 0.4], r: 0.021, mat: kit.mat(mat), moves: DISC.sway, start: 0.36 }); t.disc({ at: [x, h + 0.012, z], faces: [0.1, 0.9, 0.4], r: 0.016, mat: mat === "brass" ? wood : brass, moves: DISC.sway, start: 0.36 }); }
    return t;
  };
  for (let i = 0; i < 4; i++) plants.push([-1.36 + i * 0.27, -0.85, tomato]);
  for (let i = 0; i < 4; i++) plants.push([0.48 + i * 0.28, -0.85, () => flowers((["bloom", "white", "cloth", "brass"] as const)[i])]);
  for (let i = 0; i < 4; i++) plants.push([-1.36, -0.35 + i * 0.3, i % 2 ? lettuce : () => flowers("bloom")]);
  for (let i = 0; i < 4; i++) plants.push([1.36, -0.35 + i * 0.3, i % 2 ? () => flowers("cloth") : lettuce]);
  for (const [x, z, make] of plants) scene.put(make(), [x, 0.27, z]);
  const lemon = scene.part({ pivot: [0, 0.2, -0.15], axis: [0, 0, 1], swing: 0.012, beats: 2, near: { reach: 0.5, at: [0, 1.1, -0.1], turn: 0.05 } });
  scene.put(new Thing().add(cylinder(0, 0.17, 0, 0.25, 0.17, 0.03), (_x, y) => (Math.abs(y - 0.28) < 0.04 ? { mat: clay, tone: 1.2 } : clay)).add(cylinder(0, 0.33, 0, 0.22, 0.02), soil), [0, 0.02, -0.15]);
  scene.put(kit.tree(1.05, 0.44, { mat: "leaf", with: "pine", lean: 0.03 }), [0, 0.33, -0.15], { part: lemon });
  const fruit = scene.part({ pivot: [0.2, 1.0, 0.12] });
  for (let i = 0; i < 15; i++) { const a = i * 2.4; const up = 0.95 + 0.42 * fract(i * 0.618); const r = 0.43 * Math.sqrt(Math.max(0.1, 1 - ((up - 1.12) / 0.4) ** 2)); scene.add(ellipsoid(Math.sin(a) * r + 0.03, up, -0.15 + Math.cos(a) * r, 0.04, 0.05, 0.04), { mat: kit.mat("lemon", { surface: "light", gain: 1, grain: 0.05 }), tone: 1.05 }, { part: i === 4 ? fruit : lemon }); }
  scene.put(new Thing().add(together(box(0, 0.42, 0, 0.36, 0.02, 0.17), ...[-0.3, 0.3].flatMap((x) => [-0.12, 0.12].map((z) => box(x, 0.21, z, 0.02, 0.21, 0.02)))), wood).with(kit.bush(0.08, "leaf", { dots: "bloom", dotCount: 6 }), [-0.2, 0.52, 0]).add(cylinder(-0.2, 0.49, 0, 0.06, 0.05, 0.01), clay).add(together(cylinder(0.08, 0.485, 0.02, 0.05, 0.045), pole([0.12, 0.47, 0.02], [0.22, 0.56, 0.02], 0.012, 0.02), capsule([0.03, 0.55, 0.02], [0.11, 0.55, 0.02], 0.009)), kit.mat("water")), [0.78, 0.02, 0.62], { yaw: -0.1 });
  for (const x of [-0.95, 0, 0.95]) scene.put(kit.paperLantern(0.065, { cord: 0.12, halo: 0.45 }), [x, H + P - 0.03, 0]);
  scene.lamp([0, 0.75, 0.55], { reach: 1.2, power: 0.9 });
  scene.lamp([-1.0, 0.7, -0.2], { reach: 0.9, power: 0.8 });
  scene.lamp([1.0, 0.7, -0.2], { reach: 0.9, power: 0.8 });

  // ── the robot that waters ──
  const bot = scene.part({ pivot: [-0.62, 0, 0.42], move: [0.28, 0, 0.06], beats: 1 });
  const robot = new Thing()
    .add(together(box(0, 0.21, 0, 0.095, 0.1, 0.075, 0.025), box(0, 0.4, 0.005, 0.075, 0.06, 0.065, 0.02)), (_x, y, z) => (z > 0.05 && y > 0.36 && y < 0.44 ? kit.mat("iron") : { mat: kit.mat("water"), tone: 0.92 }))
    .add(together(sphere(-0.03, 0.405, 0.075, 0.016), sphere(0.03, 0.405, 0.075, 0.016)), kit.mat("glow"), { shadow: false })
    .add(together(pole([0, 0.45, 0], [0, 0.55, 0], 0.007), sphere(0, 0.56, 0, 0.018)), kit.mat("cloth"))
    .add(together(cylinder(-0.055, 0.06, 0, 0.04, 0.06), cylinder(0.055, 0.06, 0, 0.04, 0.06), box(0, 0.02, 0, 0.11, 0.022, 0.1, 0.012)), kit.mat("iron"))
    .add(together(capsule([0.1, 0.26, 0.0], [0.17, 0.24, 0.1], 0.02), capsule([-0.1, 0.26, 0.0], [-0.15, 0.18, 0.06], 0.02)), frame)
    .add(together(cylinder(0.19, 0.24, 0.17, 0.05, 0.05), pole([0.21, 0.24, 0.21], [0.25, 0.31, 0.29], 0.011, 0.018)), brass);
  robot.add(uneven(ellipsoid(0, 0.475, 0, 0.05, 0.022, 0.045), 0.02, 20, 3), leaf);
  scene.put(robot, [-0.62, 0.02, 0.42], { yaw: 0.5, size: 1.15, part: bot, looks: 0.9 });

  // ── outside: a water butt, a barrow, pots, hedges, rain ──
  scene.put(kit.barrel(0.42), here(-1.9, 0.75));
  scene.add(cylinder(-1.9, ground(-1.9, 0.75) + 0.405, 0.75, 0.13, 0.015), kit.mat("water"));
  scene.put(kit.tree(1.25, 0.5, { mat: "leaf", with: "grass" }), here(2.15, -0.95));
  scene.put(kit.tree(1.0, 0.42, { mat: "pine", with: "leaf" }), here(-2.2, -0.9));
  for (const [x, z, r, dots] of [[-1.0, 1.75, 0.18, "bloom"], [0.95, 1.72, 0.2, "white"], [-2.0, 1.45, 0.17, "cloth"], [2.05, 0.75, 0.19, "bloom"], [1.75, 1.45, 0.15, "brass"]] as const) scene.put(kit.bush(r, "leaf", { dots, dotCount: 16 }), here(x, z, -0.02));
  scene.put(kit.sign(0.42, 0.17), here(0.55, 1.85), { yaw: 0.3 });
  kit.tufts(420, [2.6, 2.6], ground, (x, z) => flat(x, z) < 2.5 && !(Math.abs(x) < W + 0.15 && Math.abs(z) < D + 0.15) && !(Math.abs(x) < 0.32 && z > 0) && flat(x + 0.52, z - 2.1) > 0.24 && flat(x - 1.2, z - 2.15) > 0.32, { mat: "leaf", flowers: ["bloom", "white"], often: 0.08 });
  const drop = kit.mat("rain drop", { surface: "water", gain: 1.1, soft: true, grain: 0.02 });
  for (let i = 0; i < 420; i++) {
    const [x, z] = [kit.between(-2.6, 2.6), kit.between(-2.6, 2.6)];
    if (flat(x, z) > 2.6) continue;
    const over = Math.abs(x) < W && Math.abs(z) < D;
    const y = over ? roofAt(z) : ground(x, z);
    const start = kit.rnd();
    scene.disc({ at: [x, y, z], faces: [0, 1, 0], r: 0.009, mat: drop, moves: DISC.rain, start, light: [0.8, 0.6, 0.1, 0] });
    if (i % 3 === 0) scene.disc({ at: [x, y + 0.03, z], faces: [0, 1, 0], r: 0.045, mat: drop, moves: DISC.ripple, start, light: [0.9, 0.7, 0.1, 0] });
  }
  kit.butterflies(4, [0, 1.1, 0.35], 0.55, ["brass", "bloom", "white", "cloth"]);

  // ── sprinklers under the ridge, a bean in a pot, a gnome and a carrot nobody has pulled yet ──
  scene.add(together(pole([-1.5, H + P - 0.1, 0], [1.5, H + P - 0.1, 0], 0.022), ...[-1.2, -0.6, 0.3, 1.2].map((x) => sphere(x, H + P - 0.13, 0, 0.032))), brass);
  const showers = [0, 1].map(() =>
    burstOf(
      scene,
      { speed: 1, gravity: 2.6, seconds: 1.6 },
      Array.from({ length: 200 }, (_, i) => ({ at: [kit.between(-1.45, 1.45), H + P - 0.16, 0] as Vec3, faces: unit([kit.between(-0.35, 0.35), kit.between(-0.5, 0.2), (i % 2 ? 1 : -1) * kit.between(0.15, 1)]), r: kit.between(0.016, 0.026), mat: kit.mat(i % 4 ? "splash" : "white"), start: kit.rnd() }))
    )
  );
  const Q: Vec3 = [0.24, 0.02, 0.58];
  const GROWS = 1.6;
  const bean = scene.part({ pivot: Q, axis: [0, 0, 1], shown: [0, GROWS, 0], near: { reach: 0.3, at: [Q[0], 0.3, Q[2]], move: [0, 0.24, 0], stays: 1 } });
  scene.put(new Thing().add(cylinder(0, 0.13, 0, 0.15, 0.13, 0.02), (_x, y) => (y > 0.2 ? { mat: clay, tone: 1.2 } : clay)).add(cylinder(0, 0.255, 0, 0.125, 0.012), soil), Q);
  const vine = new Thing();
  const bend = (y: number): Vec3 => [0.06 * Math.sin(y * 6), y, 0.06 * Math.cos(y * 6) - 0.06];
  for (let i = 0; i < 18; i++) vine.add(capsule(bend((i / 18) * GROWS), bend(((i + 1) / 18) * GROWS), 0.034 - 0.012 * (i / 18)), { mat: leaf, tone: 0.78 + 0.2 * (i & 1) });
  for (let i = 0; i < 9; i++) {
    const p = bend(0.12 + (i / 9) * (GROWS - 0.1));
    const a = i * 2.4 + 0.6;
    const long = 0.13 - 0.004 * i;
    vine.add(ellipsoid(p[0] + Math.sin(a) * long, p[1] + 0.03, p[2] + Math.cos(a) * long, 0.055 + 0.07 * Math.abs(Math.sin(a)), 0.02, 0.055 + 0.07 * Math.abs(Math.cos(a))), { mat: leaf, tone: 1.3 });
  }
  const tip = bend(GROWS);
  vine.add(together(...[0, 1, 2, 3, 4].map((k) => ellipsoid(tip[0] + Math.sin(k * 1.257) * 0.07, tip[1] + 0.05, tip[2] + 0.02 + Math.cos(k * 1.257) * 0.07, 0.046, 0.024, 0.046))), kit.mat("cloth")).add(sphere(tip[0], tip[1] + 0.07, tip[2] + 0.02, 0.04), brass);
  scene.put(vine, [Q[0], Q[1] + 0.27 - GROWS, Q[2]], { part: bean });

  const N = here(-0.52, 2.02);
  // The gnome wheels its barrow to whoever points.
  const iron = kit.mat("iron");
  const wheeled = gnome(kit, "water")
    .add(without(box(0, 0.18, 0.31, 0.09, 0.06, 0.115, 0.012), box(0, 0.215, 0.31, 0.072, 0.06, 0.097)), { mat: clay, tone: 1.1 })
    .add(tipped(cylinder(0, 0.055, 0.46, 0.055, 0.016), [0, 0.055, 0.46], [0, 0, 1], Math.PI / 2), iron)
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.05, 0.12, 0.42], [s * 0.03, 0.06, 0.46], 0.013), pole([s * 0.08, 0.16, 0.24], [s * 0.12, 0.17, 0.04], 0.014), pole([s * 0.06, 0.13, 0.23], [s * 0.065, 0.008, 0.2], 0.013)])), wood)
    .with(kit.bush(0.09, "leaf", { dots: "bloom", dotCount: 10 }), [0, 0.2, 0.31]);
  const { who: dancer } = comes(scene, wheeled, N, { yaw: 0.7, size: 1.2, waddles: [0.09, 0.3], from: [-1.6, N[1], 2.0], to: [0.86, N[1], 2.2], speed: 1.05, strolls: 8 });
  // A hummingbird that never sits down.
  const HUM: Vec3 = [1.0, 0.82, 1.95];
  const { who: hum } = flies(scene, birdOf(kit, { coat: "bloom", belly: "white", beak: "iron", wing: "water", tips: "white", head: "water", bill: "long", tail: "fork" }), HUM, { yaw: -0.9, size: 0.56, flaps: 0.85, beats: 40, from: [-2.0, 0.55, 1.95], to: [2.0, 2.1, 2.0], speed: 2.8, strolls: 5 });

  const M = here(1.2, 2.1);
  const carrot = scene.part({ pivot: M, axis: [0, 0, 1], shown: [0, 0.68, 0], near: { reach: 0.3, at: [M[0], M[1] + 0.12, M[2]], move: [0, 0.13, 0], stays: 0.8 } });
  scene.add(ellipsoid(M[0], M[1] - 0.01, M[2], 0.24, 0.05, 0.18), soil);
  const orange = kit.mat("carrot", { surface: "roof", gain: 1.35, glow: 0.22, grain: 0.05 });
  scene.put(
    new Thing()
      .add(uneven(cone(0, -0.24, 0, 0.012, 0.095, 0.26), 0.012, 16, 2), (_x, y) => ({ mat: orange, tone: fract(y / 0.075) < 0.14 ? 0.78 : 1.02 }))
      .add(together(...[0, 1, 2, 3, 4, 5].map((k) => capsule([0, 0, 0], [Math.sin(k * 1.05) * 0.12, 0.2 + 0.05 * (k % 2), Math.cos(k * 1.05) * 0.12], 0.022))), { mat: leaf, tone: 1.1 }),
    M,
    { size: 1.05, part: carrot }
  );
  const crumbs = scene.burst({ at: [M[0], M[1] + 0.04, M[2]], count: 60, mat: [soil, kit.mat("roof")], r: 0.03, speed: 1.5, gravity: 3.4, seconds: 1, spread: 0.9, wide: 0.12 });

  const water = scene.burst({ at: [-0.35, 0.36, 0.72], count: 90, mat: [kit.mat("splash"), kit.mat("water")], r: 0.022, speed: 1.0, gravity: 2.8, seconds: 1.0, spread: 0.3, way: [0.5, 0.45, 0.85], wide: 0.02 });
  const wings = scene.burst({ at: [0, 1.0, 0.4], count: 70, mat: [brass, kit.mat("bloom"), white], r: 0.032, speed: 0.7, gravity: -0.25, seconds: 2.6, spread: 1.2, wide: 0.35, light: [1, 0.9, 0.5, 0] });
  const petals = scene.burst({ at: [0.95, 0.6, -0.8], count: 90, mat: [kit.mat("bloom"), white, kit.mat("cloth"), brass], r: 0.026, speed: 0.75, gravity: 0.6, seconds: 2.2, spread: 0.9, wide: 0.45 });
  scene.spot("Turn on the sprinklers", [-0.55, H + P - 0.05, 0], 0.4, act.burst(showers[0]), act.burst(showers[1], 0.8), act.burst(showers[0], 1.62), act.burst(showers[1], 2.42));
  scene.spot("Grow the beanstalk", [Q[0], 0.25, Q[2]], 0.24, act.go(bean, 7, { move: [0, GROWS, 0] }), act.swing(bean, 1.6, { turn: 0.05, after: 2.6 }));
  scene.spot("Make the gnome dance", { who: dancer, at: [N[0], N[1] + 0.25, N[2]] }, 0.28, ...[0, 1, 2, 3].map((i) => act.hop({ who: dancer }, 0.5, 0.16, { after: i * 0.52 })), act.spin({ who: dancer, through: N, along: [0, 1, 0] }, 2, 2));
  scene.spot("Make the hummingbird loop", { who: hum, at: HUM }, 0.18, act.spin({ who: hum, through: [HUM[0], HUM[1] + 0.2, HUM[2]], along: [0, 0, 1] }, 1.2, 1));
  scene.spot("Pull up the giant carrot", [M[0], M[1] + 0.12, M[2]], 0.26, act.go(carrot, 3.4, { move: [0, 0.68, 0] }), act.swing(carrot, 1.8, { turn: 0.28, after: 0.9 }), act.burst(crumbs, 0.1));
  scene.spot("Pick a lemon", [0.05, 1.15, 0.15], 0.45, act.swing(lemon, 1.2, { turn: 0.06 }), act.go(fruit, 3, { move: [0.1, -0.95, 0.35] }));
  scene.spot("Ask the robot to water", [-0.6, 0.35, 0.45], 0.32, act.swing(bot, 1.6, { turn: 0.5 }), act.burst(water, 0.3), act.burst(water, 0.7));
  scene.spot("Open the door", [-0.15, 0.55, D + 0.2], 0.36, act.go(door, 5, { turn: -0.9 }), act.burst(wings, 0.6));
  scene.spot("Switch the lanterns", [0.95, H + P - 0.25, 0], 0.4, act.lamps(0));
  scene.spot("Brush the flowers", [0.95, 0.5, -0.8], 0.42, act.burst(petals));
  return scene;
}
