import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, comes, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function skiSlope(): Scene {
  const scene = new Scene("ski-slope", "Ski slope", { rock: "#7C86A6", grass: "#5E8F7A", wall: "#F6E8D2", roof: "#D9603C", wood: "#96603F", water: "#5AB4E8", light: "#FFD988", pine: "#2C6B62", cloth: "#E23A4A", bloom: "#F59AC0", metal: "#8792B2", snow: "#F6FAFF" });
  scene.about = "A snowy mountain with a cable car, a lodge at the bottom and a snowman who gets hit by snowballs.";
  scene.words = "winter skiing snowboard alps gondola holiday vacation children";
  scene.view = { yaw: 0.42, pitch: 0.28, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.key = [-0.35, 0.68, 0.64];
  scene.sky = skyLike("look-aqua-swoosh", { handles: [{ x: -0.05, y: 0.62 }, { x: 1.05, y: 0.3 }], stops: ["#2A74C8", "#5AA6EA", "#A8D8F8", "#F6FCFF"] });
  const kit = new Kit(scene, 1409);
  const [snow, rock, wood, red, metal, iron, blue] = [kit.mat("snow"), kit.mat("rock"), kit.mat("wood"), kit.mat("cloth"), kit.mat("metal"), kit.mat("iron"), kit.mat("water")];

  // ── the mountain: high at the back on the left, flat at the front on the right ──
  const [W, D] = [2.85, 2.05];
  const HIGH = 2.05;
  const down = (x: number, z: number) => (0.62 * x + 0.78 * z + 2.45) / 3.35;
  /** From 0 to 1 along a straight line that starts and ends gently. */
  const soft = (u: number) => (u < 0.12 ? (u * u) / 0.24 : u > 0.88 ? 0.88 - ((1 - u) * (1 - u)) / 0.24 : u - 0.06) / 0.88;
  const hill = (x: number, z: number) => HIGH * (1 - soft(clamp(down(x, z), 0, 1))) + 0.09 * noise(x * 1.3, 2, z * 1.3) * clamp(Math.abs(track(x, z)) * 2, 0, 1) + 0.22 * Math.max(0, noise(x * 1.1 + 4, 6, z * 1.1)) * clamp(1 - down(x, z) * 1.6, 0, 1);
  /** How far off the run a place is, below 0 on it. */
  const track = (x: number, z: number) => Math.abs((x + 0.35) * 0.78 - (z - 0.1) * 0.62 - 0.16 * Math.sin(down(x, z) * 9)) - 0.34;
  const land = shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z) - D, (y - hill(x, z)) * 0.72, -0.62 - 0.1 * noise(x * 1.6, 0, z * 1.6) - y) * 0.85, [0, 0.75, 0], 3.95);
  scene.add(land, (x, y, z, _nx, ny) => {
    const below = hill(x, z) - y;
    if (ny > 0.35 && below < 0.1) {
      if (ny < 0.62 && noise(x * 4, y * 4, z * 4) > 0.12) return { mat: rock, tone: 1.05 };
      const t = track(x, z);
      if (t < 0) return { mat: snow, tone: fract((x * 0.78 - z * 0.62 + 9) / 0.075) < 0.3 ? 0.84 : 1.0 };
      return { mat: snow, tone: 0.9 + 0.14 * noise(x * 2.4, 1, z * 2.4) };
    }
    return below < 0.2 + 0.08 * noise(x * 4, 1, z * 4) ? { mat: snow, tone: 0.82 } : { mat: rock, tone: 0.82 + 0.16 * Math.sin(y * 13 + 2 * noise(x, y, z)) + 0.12 * noise(x * 4, y * 4, z * 4) };
  });
  const on = (x: number, z: number, up = 0): Vec3 => [x, hill(x, z) + up, z];

  // ── pines, rocks, poles along the run ──
  for (const [x, z, h] of [[-2.55, 0.35, 0.85], [-2.2, 0.9, 1.0], [-2.6, 1.35, 0.8], [-1.75, 1.45, 0.72], [-2.05, 1.85, 0.6], [0.35, -1.45, 1.0], [0.85, -1.75, 0.85], [1.25, -1.2, 1.1], [1.75, -1.65, 0.95], [2.4, -1.75, 0.8], [-1.35, 1.8, 0.55], [2.6, -1.2, 0.7]]) scene.put(kit.pine(h, h * 0.36, { snow: 0.55 }), on(x, z, -0.03));
  for (const [x, z, r] of [[-2.55, -0.6, 0.24], [-0.2, -1.75, 0.2], [2.45, 0.05, 0.12]]) scene.put(kit.boulder(r, 5 + x, { moss: "snow" }), on(x, z, -0.05));
  for (let i = 0; i < 5; i++) {
    const u = 0.24 + i * 0.13;
    const side = i % 2 ? 1 : -1;
    const [x, z] = [mix(-1.55, 1.35, u) + side * 0.3, mix(-1.25, 1.35, u) - side * 0.24];
    const at = on(x, z);
    scene.add(pole([at[0], at[1] - 0.05, at[2]], [at[0], at[1] + 0.34, at[2]], 0.014), i % 2 ? blue : red);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 4 - k; j++) for (const f of [-1, 1]) scene.disc({ at: [at[0] + 0.02 + k * 0.034, at[1] + 0.32 - j * 0.03 - k * 0.015, at[2]], faces: [0, 0.2, f], r: 0.022, mat: i % 2 ? blue : red, moves: DISC.sway, start: 0.1 + k * 0.08 });
  }

  // ── the cable car: a line from the valley to the top, two cabins that wait on it on either side of the pylon ──
  const [low, high]: [Vec3, Vec3] = [[2.35, hill(2.35, -0.6) + 0.82, -0.6], [-1.95, HIGH + 0.95, -1.35]];
  const way: Vec3 = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  const at = (u: number, side = 0): Vec3 => [low[0] + way[0] * u, low[1] + way[1] * u, low[2] + way[2] * u + side];
  for (const side of [-0.13, 0.13]) for (let i = 0; i <= 210; i++) scene.disc({ at: at(i / 210, side), faces: [0, 0.5, 1], r: 0.013, mat: iron });
  const pylon = at(0.52);
  scene.add(together(pole([pylon[0], hill(pylon[0], pylon[2]) - 0.1, pylon[2]], [pylon[0], pylon[1] + 0.06, pylon[2]], 0.055, 0.035), box(pylon[0], pylon[1] + 0.02, pylon[2], 0.03, 0.02, 0.2)), metal);
  const cabins = [0.66, 0.34].map((u, i) => {
    const hook = at(u, i ? 0.13 : -0.13);
    const part = scene.part({ pivot: hook, axis: [0, 0, 1], swing: 0.07, beats: 2, start: i * 2, near: { reach: 0.42, at: [hook[0], hook[1] - 0.3, hook[2]], turn: i ? 0.24 : -0.24 } });
    scene.put(
      new Thing()
        .add(together(pole([0, 0, 0], [0, -0.14, 0], 0.013), box(0, 0.01, 0, 0.05, 0.016, 0.02, 0.006)), iron)
        .add(box(0, -0.29, 0, 0.17, 0.15, 0.12, 0.05), (_x, y, _z, _nx, ny) => (Math.abs(ny) < 0.6 && y > -0.31 && y < -0.21 ? { mat: iron, tone: 1.2 } : y < -0.36 ? { mat: kit.mat("white"), tone: 1 } : { mat: i ? blue : red, tone: 1.05 })),
      hook,
      { yaw: 0.17, size: 1.3, part }
    );
    return part;
  });
  // The station in the valley and the one at the top.
  scene.put(kit.house({ w: 0.34, d: 0.3, h: 0.62, roof: 0.2, walls: "planks", door: null, snow: 0.7, windows: [["front", 0, 0.42, 0.2, 0.09]] }), on(2.42, -0.62, -0.05), { yaw: 0.17 });
  scene.put(kit.house({ w: 0.32, d: 0.26, h: 0.5, roof: 0.26, walls: "logs", door: 0.05, snow: 0.8, windows: [["front", -0.18, 0.3, 0.07, 0.07]], chimney: { x: 0.18, z: 0, smoke: false } }), on(-2.12, -1.45, -0.08), { yaw: 0.35 });

  // ── the lodge, with a terrace ──
  const L: Vec3 = on(1.72, 0.55, -0.03);
  scene.put(kit.house({ w: 0.68, d: 0.42, h: 0.62, roof: 0.52, walls: "logs", door: -0.3, snow: 0.85, windows: [["front", 0.12, 0.36, 0.11, 0.1], ["front", 0.46, 0.36, 0.11, 0.1], ["right", 0, 0.36, 0.12, 0.1]], chimney: { x: 0.36, z: -0.12 } }), L, { yaw: 0.1 });
  scene.add(box(L[0] - 0.02, L[1] + 0.02, L[2] + 0.72, 0.72, 0.035, 0.24, 0.008), (x, _y, _z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 && fract((x + 9) / 0.09) < 0.15 ? 0.65 : 1.05 }));
  for (const x of [-0.34, 0.32]) scene.put(new Thing().add(together(cylinder(0, 0.17, 0, 0.1, 0.012), pole([0, 0, 0], [0, 0.17, 0], 0.014)), wood).add(pole([0, 0.17, 0], [0, 0.5, 0], 0.011), wood).add(cone(0, 0.5, 0, 0.21, 0.01, 0.055), (X, _y, Z) => (fract((Math.atan2(Z, X) / 6.2832) * 5) < 0.5 ? (x < 0 ? red : blue) : kit.mat("white"))), [L[0] + x, L[1] + 0.05, L[2] + 0.78]);
  scene.put(person(kit, { coat: "bloom", legs: "iron", hat: "hood", hatMat: "white", wave: true }), [L[0] - 0.6, L[1] + 0.05, L[2] + 0.72], { yaw: 0.1, looks: 0.7 });
  // Skis that stand in the snow.
  for (let i = 0; i < 6; i++) { const p = on(0.86 + i * 0.075, 0.95 + 0.02 * (i % 2)); scene.add(tipped(box(p[0], p[1] + 0.2, p[2], 0.016, 0.24, 0.009, 0.004), p, [0, 0, 1], 0.12 * (i % 2 ? 1 : -1)), [red, red, blue, blue, kit.mat("brass"), kit.mat("brass")][i]); }
  scene.put(kit.lampPost(0.52, { reach: 0.9 }), on(2.55, 1.2));
  scene.put(kit.sign(0.42, 0.18, { board: "roof" }), on(0.55, 0.62), { yaw: 0.2 });

  // ── the snowman, two children, a dog with a barrel ──
  const M: Vec3 = on(-0.35, 1.52, -0.03);
  scene.put(new Thing().add(melted(0.03, sphere(0, 0.14, 0, 0.17), sphere(0, 0.36, 0, 0.125), sphere(0, 0.53, 0, 0.09)), snow).add(together(sphere(-0.03, 0.55, 0.083, 0.014), sphere(0.03, 0.55, 0.083, 0.014), sphere(0, 0.4, 0.122, 0.014), sphere(0, 0.33, 0.124, 0.014)), kit.mat("black"), { shadow: false }).add(pole([0, 0.525, 0.08], [0.01, 0.52, 0.18], 0.018, 0.005), kit.mat("roof")).add(ring(0, 0.455, 0, 0.09, 0.024), red).add(together(pole([0.1, 0.38, 0], [0.3, 0.5, 0.02], 0.012), pole([-0.1, 0.38, 0], [-0.29, 0.44, 0.02], 0.012)), kit.mat("dark")), M, { yaw: 0.65 });
  const hat = scene.part({ pivot: [M[0], M[1] + 0.62, M[2]], axis: [0, 0, 1], near: { reach: 0.34, at: [M[0], M[1] + 0.5, M[2]], move: [0, 0.075, 0], turn: 0.3, stays: 0.8 } });
  scene.add(together(cylinder(M[0], M[1] + 0.61, M[2], 0.115, 0.012, 0.006), cylinder(M[0], M[1] + 0.69, M[2], 0.072, 0.075, 0.01)), (_x, y) => (Math.abs(y - M[1] - 0.64) < 0.02 ? red : kit.mat("black")), { part: hat });
  const K: Vec3 = on(0.62, 1.68);
  const kid = scene.part({ pivot: K, axis: [0, 0, 1] });
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "hood", hatMat: "cloth", wave: true }), K, { yaw: -1.7, size: 0.9, part: kid, looks: 0.9 });
  const throwFrom: Vec3 = [K[0] - 0.04, K[1] + 0.4, K[2] + 0.1];
  const ball = scene.part({ pivot: throwFrom });
  scene.add(sphere(...throwFrom, 0.042), snow, { part: ball });
  scene.put(kit.boulder(0.1, 2, { mat: "snow" }), on(0.82, 1.82, -0.02));
  const dogAt: Vec3 = on(1.28, 1.72);
  const dog = scene.part({ pivot: dogAt });
  scene.put(new Thing().with(beast(kit, { coat: "ginger", long: 0.16, wide: 0.07, deep: 0.075, legs: 0.1, neck: [0.02, 0.06], head: 0.07, snout: "white", tail: "bushy", ears: "side", thick: 0.024, paint: (x, y, z) => (y < 0.12 || Math.abs(x) < 0.018 || noise(x * 9, y * 9, z * 9) > 0.35 ? kit.mat("white") : kit.mat("ginger")) })).add(tipped(cylinder(0, 0.13, 0.235, 0.03, 0.034, 0.008), [0, 0.13, 0.235], [0, 0, 1], Math.PI / 2), { mat: wood, tone: 1.1 }), dogAt, { yaw: -0.7, size: 1.15, part: dog, looks: 1 });

  // ── a glider that comes over the ridge ──
  const pilot = person(kit, { coat: "bloom", legs: "dark", hat: "cap", hatMat: "white", sits: true });
  const arch = (x: number) => 0.78 - 0.9 * x * x;
  pilot.add(shape((x, y, z) => Math.max(Math.abs(y - arch(x)) - 0.024, Math.abs(x) - 0.52, Math.abs(z + 0.02) - 0.15 * Math.sqrt(Math.max(0, 1 - 2.6 * x * x))) * 0.6, [0, 0.68, 0], 0.62), (x) => ({ mat: [blue, kit.mat("white"), red, kit.mat("white"), red, kit.mat("white"), blue][Math.max(0, Math.min(6, Math.floor((x + 0.52) / 0.1486)))], tone: 1.05 }), { shadow: false });
  for (const s of [-1, 1]) for (const x of [0.2, 0.46]) for (let u = 0; u <= 1; u += 0.045) pilot.disc({ at: [s * mix(0.05, x, u), mix(0.27, arch(x), u), 0.02], faces: [0, 0.2, 1], r: 0.0105, mat: iron });
  comes(scene, pilot, [0.2, 2.35, 1.0], { yaw: 0.3, size: 1.15, rocks: 0.12, bobs: 0.04, turns: false, from: [-2.3, 1.55, 1.25], to: [2.3, 2.9, 1.3], speed: 1.05, strolls: 12 });

  // ── the skier: from the top, in three turns, to the lodge ──
  const [top, end]: [Vec3, Vec3] = [on(-1.35, -1.12, 0.01), on(0.42, 0.98, 0.01)];
  const skier = scene.part({ pivot: top });
  scene.put(
    new Thing()
      .add(together(box(-0.045, 0.012, 0.04, 0.018, 0.009, 0.24, 0.005), box(0.045, 0.012, 0.04, 0.018, 0.009, 0.24, 0.005)), blue)
      .add(together(capsule([-0.045, 0.03, 0], [-0.04, 0.12, 0.05], 0.03), capsule([-0.04, 0.12, 0.05], [-0.035, 0.21, -0.02], 0.032), capsule([0.045, 0.03, 0], [0.04, 0.12, 0.05], 0.03), capsule([0.04, 0.12, 0.05], [0.035, 0.21, -0.02], 0.032)), iron)
      .add(melted(0.03, capsule([0, 0.23, -0.01], [0, 0.35, 0.07], 0.062), capsule([-0.06, 0.34, 0.06], [-0.13, 0.25, 0.14], 0.025), capsule([0.06, 0.34, 0.06], [0.13, 0.25, 0.14], 0.025)), red)
      .add(sphere(0, 0.44, 0.09, 0.058), (_x, y, z) => (z > 0.12 && Math.abs(y - 0.445) < 0.024 ? kit.mat("brass") : { mat: kit.mat("white"), tone: 1 }))
      .add(together(pole([-0.13, 0.25, 0.14], [-0.19, 0.02, -0.12], 0.008), pole([0.13, 0.25, 0.14], [0.19, 0.02, -0.12], 0.008)), iron),
    top,
    { yaw: 0.72, size: 1.05, part: skier }
  );
  kit.falling(230, [W - 0.05, D - 0.05], hill, ["white"], { r: 0.022, height: 2.6, sway: 0.09, wind: 0.35 });

  const spray = [0.2, 0.52, 0.86].map((u) => scene.burst({ at: [mix(top[0], end[0], u), hill(mix(top[0], end[0], u), mix(top[2], end[2], u)) + 0.06, mix(top[2], end[2], u)], count: 60, mat: [kit.mat("powder", { surface: "snow", gain: 1.2, soft: true })], r: 0.04, speed: 0.95, gravity: 1.6, seconds: 1.1, spread: 0.8, way: [0.4, 0.9, 0.2], wide: 0.08 }));
  const splat = scene.burst({ at: [M[0] + 0.1, M[1] + 0.52, M[2] + 0.08], count: 60, mat: kit.mat("powder", { surface: "snow", gain: 1.2, soft: true }), r: 0.032, speed: 0.95, gravity: 2, seconds: 1, spread: 0.9, way: [-0.2, 0.6, 0.6], wide: 0.05 });
  const shake = scene.burst({ at: [-2.25, hill(-2.2, 0.95) + 0.62, 0.95], count: 190, mat: kit.mat("powder", { surface: "snow", gain: 1.2, soft: true }), r: 0.042, speed: 0.55, gravity: 0.9, seconds: 1.9, spread: 2, up: 0.2, wide: 0.42 });
  const side: Vec3 = [0.42, 0, -0.34];
  scene.spot("Send the skier down", [top[0], top[1] + 0.25, top[2]], 0.36, act.go(skier, 8.5, { move: [end[0] - top[0], end[1] - top[1], end[2] - top[2]] }), act.bow(skier, 1.1, side, 0.15), act.bow(skier, 1.1, [-side[0], 0, -side[2]], 1.2), act.bow(skier, 1.0, [side[0] * 0.7, 0, side[2] * 0.7], 2.25), ...spray.map((s, i) => act.burst(s, 0.65 + i * 1.02)));
  const flight: Vec3 = [M[0] + 0.1 - throwFrom[0], M[1] + 0.52 - throwFrom[1], M[2] + 0.08 - throwFrom[2]];
  scene.spot("Throw a snowball", [K[0], K[1] + 0.25, K[2]], 0.3, act.go(ball, 1.6, { move: flight }), act.hop(ball, 0.61, 0.26), act.swing(kid, 0.7, { turn: 0.18 }), act.burst(splat, 0.58), act.hop(hat, 0.9, 0.34, { turn: 0.7, after: 0.58 }));
  const along = (u: number): Vec3 => [way[0] * u, way[1] * u, way[2] * u];
  scene.spot("Start the cable cars", [pylon[0], pylon[1] - 0.22, pylon[2]], 0.85, act.go(cabins[0], 9, { move: along(-0.5) }), act.go(cabins[1], 9, { move: along(0.5) }), ...cabins.map((c) => act.swing(c, 2.5, { turn: 0.4 })));
  scene.spot("Shake the pines", [-2.2, hill(-2.2, 0.95) + 0.5, 0.95], 0.55, act.burst(shake), act.burst(shake, 0.35));
  scene.spot("Call the dog", [dogAt[0], dogAt[1] + 0.2, dogAt[2]], 0.28, act.go(dog, 5, { move: [-1.05, 0, 0.12] }), ...[0, 0.4, 0.8, 1.2].map((after) => act.hop(dog, 0.4, 0.12, { after })));
  scene.spot("Switch the lodge lights", [L[0] + 0.25, L[1] + 0.4, L[2] + 0.45], 0.36, act.lamps(0));
  return scene;
}
