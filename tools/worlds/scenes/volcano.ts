import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, ellipsoid, flat, noise, pole, shape, sphere, step, together, without, type Vec3 } from "../shapes";

export function volcano(): Scene {
  const scene = new Scene("volcano", "Volcano", { rock: "#4E4250", grass: "#5E9A52", wall: "#EBCF9C", roof: "#C79A55", wood: "#7A4E38", water: "#2FA3B8", light: "#FFC24D", pine: "#3E7A4C", cloth: "#F0562E", bloom: "#F58A9A", metal: "#6D6478", snow: "#FFF0DC" });
  scene.about = "An island with a glowing crater, a hut on stilts and a stone head on the beach. It erupts when asked.";
  scene.words = "lava tropical palms jungle ocean tiki shark eruption";
  scene.view = { yaw: 0.4, pitch: 0.34, distance: 17, target: [0, 0.65, 0] };
  scene.headroom = 0.95;
  scene.light = "dusk";
  scene.lampColour = "#FF8A3C";
  scene.sky = skyLike("light-dawn-line", { stops: ["#160A26", "#4A1B4E", "#A2394F", "#EE7F43", "#FFD592"], brightness: 0.9 });
  scene.air.rise[0] = 1.9;
  scene.air.wave = 0.03;
  const kit = new Kit(scene, 113);
  const [ash, sand, grass, wood, thatch] = [kit.mat("rock"), kit.mat("sand"), kit.mat("leaf"), kit.mat("wood"), kit.mat("roof")];
  const lava = kit.mat("lava", { surface: "light", gain: 0.9, glow: 0.5, group: 1, grain: 0.12 });
  const crust = kit.mat("crust", { surface: "cloth", gain: 0.9, glow: 0.35, group: 1, grain: 0.2 });

  // ── the island ──
  const PEAK: [number, number] = [-0.35, -0.6];
  const hill = (x: number, z: number) => {
    const d = flat(x - PEAK[0], z - PEAK[1]);
    const slope = 2.35 * Math.pow(clamp(1 - d / 1.95, 0, 1), 1.55) + 0.12 * noise(Math.atan2(z - PEAK[1], x - PEAK[0]) * 3, d * 2, 1) * step(1.9, 0.6, d);
    const crater = 0.62 * step(0.36, 0.12, d);
    const beach = 0.62 * step(2.55, 1.6, flat(x, z * 1.08) + 0.22 * noise(x * 1.1, 3, z * 1.1)) - 0.36;
    return beach + slope - crater;
  };
  const on = (x: number, z: number, up = 0): Vec3 => [x, hill(x, z) + up, z];
  const streams = (x: number, z: number) => {
    const d = flat(x - PEAK[0], z - PEAK[1]);
    const a = Math.atan2(x - PEAK[0], z - PEAK[1]);
    const path = (mid: number, wide: number, long: number) => Math.abs(a - mid - 0.22 * Math.sin(d * 5)) * d - wide * (1 - d / long) + (d > long ? 1 : 0);
    return d < 0.3 ? -1 : Math.min(path(0.42, 0.2, 1.75), path(-0.75, 0.15, 1.25), path(1.55, 0.13, 1.05));
  };
  scene.add(
    shape((x, y, z) => Math.max((y - hill(x, z)) * 0.42, (-0.6 - y) * 0.42, flat(x, z) - 2.88), [0, 0.6, 0], 3.2),
    (x, y, z, _nx, ny) => {
      const s = streams(x, z);
      if (s < 0 && y > 0.18) return s < -0.045 || flat(x - PEAK[0], z - PEAK[1]) < 0.3 ? { mat: lava, tone: 1 } : crust;
      const patch = noise(x * 2.4, 1, z * 2.4);
      if (y < 0.2) return { mat: sand, tone: y < 0.03 ? 0.72 : 0.98 + 0.06 * patch };
      if (y < 0.72 + 0.3 * patch && ny > 0.5) return { mat: grass, tone: 0.8 + 0.2 * patch };
      return { mat: ash, tone: 0.8 + 0.24 * noise(x * 3, y * 6, z * 3) };
    }
  );
  scene.lamp([PEAK[0], 1.85, PEAK[1]], { reach: 1.5, power: 1.7, group: 1, halo: 0.9 });
  scene.lamp([PEAK[0] + 0.55, 1.1, PEAK[1] + 0.95], { reach: 0.9, power: 1, group: 1 });
  scene.lamp([PEAK[0] + 0.7, 0.5, PEAK[1] + 1.5], { reach: 0.7, power: 0.9, group: 1 });
  scene.put(kit.smoke(190, "smoke", 0.1), [PEAK[0], 1.75, PEAK[1]]);
  for (let i = 0; i < 34; i++) scene.disc({ at: [PEAK[0] + kit.between(-0.15, 0.15), 1.7, PEAK[1] + kit.between(-0.15, 0.15)], faces: [0, 1, 0], r: 0.026, mat: kit.mat("ember"), moves: DISC.spark, start: kit.rnd(), light: [1, 1, 0, 1] });

  // ── the sea around it ──
  kit.sea({ w: 2.95, d: 2.95, round: true, deep: 0.62, shore: (x, z) => (0.02 - hill(x, z)) * 0.9 });
  for (const [x, z, r] of [[-2.25, 1.15, 0.2], [2.35, -0.85, 0.24], [2.55, -0.5, 0.13]]) {
    scene.put(kit.boulder(r, x * 7), [x, -0.06, z]);
    kit.surf([x, z], r * 1.02, 0, 40);
  }

  // ── palms, a stone head, a hut over the water ──
  const palms = scene.part({ pivot: [1.55, 0.15, 0.55], axis: [0, 0, 1] });
  for (const [x, z, h, yaw, moves] of [[1.55, 0.55, 1.25, 0.2, 1], [1.8, 0.25, 0.95, -0.7, 0], [-1.75, 0.75, 1.1, 3.0, 0], [-1.95, 0.3, 0.85, 2.4, 0], [1.35, -1.45, 1.0, 0.9, 0], [0.35, 1.75, 0.8, -1.2, 0]] as const) scene.put(kit.palm(h, { lean: 0.42 }), [x, hill(x, z) - 0.03, z], { yaw, ...(moves ? { part: palms } : {}) });
  const nut = scene.part({ pivot: [1.95, 1.3, 0.47] });
  scene.add(sphere(1.93, 1.3, 0.5, 0.055), kit.mat("dark"), { part: nut });

  const head: Vec3 = [-0.75, hill(-0.75, 1.55) - 0.06, 1.55];
  const giant = scene.part({ pivot: head, axis: [1, 0, 0] });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.36, 0, 0.2, 0.5, 0.17).dist(x, y, z), -y - 0.02, y - 0.78) - 0.01, [0, 0.38, 0], 0.55), (x, y, z) => ({ mat: kit.mat("stone"), tone: 0.95 + 0.14 * noise(x * 7, y * 7, z * 7) }))
      .add(together(box(0, 0.6, 0.15, 0.19, 0.035, 0.05, 0.015), box(0, 0.46, 0.18, 0.045, 0.14, 0.05, 0.02), box(0, 0.24, 0.16, 0.1, 0.022, 0.03, 0.01), box(-0.21, 0.42, 0, 0.03, 0.17, 0.06, 0.015), box(0.21, 0.42, 0, 0.03, 0.17, 0.06, 0.015)), { mat: kit.mat("stone"), tone: 1.1 })
      .add(together(sphere(-0.09, 0.53, 0.14, 0.036), sphere(0.09, 0.53, 0.14, 0.036)), lava, { shadow: false }),
    head,
    { yaw: 0.35, part: giant, looks: 1.1 }
  );
  const hut: Vec3 = [1.55, 0, 1.75];
  const home = new Thing();
  home.add(together(...[-0.36, 0.36].flatMap((x) => [-0.28, 0.28].map((z) => pole([x, -0.5, z], [x, 0.36, z], 0.034)))), wood);
  home.add(box(0, 0.36, 0.08, 0.5, 0.025, 0.46, 0.01), (x) => ({ mat: wood, tone: Math.abs((((x + 2) / 0.1) % 1) - 0.5) > 0.42 ? 0.7 : 1.1 }));
  home.add(without(box(0, 0.62, -0.06, 0.36, 0.25, 0.27, 0.01), box(0.02, 0.58, 0.2, 0.1, 0.2, 0.12), box(0.36, 0.66, -0.06, 0.1, 0.1, 0.11)), (x, y, z, nx) => ({ mat: thatch, tone: (Math.abs((((Math.abs(nx) > 0.6 ? z : x) + 3) / 0.07) % 1 - 0.5) > 0.36 ? 0.62 : 0.88) + 0.05 * y }));
  home.add(box(0, 0.6, -0.1, 0.3, 0.2, 0.18), kit.mat("lit"), { shadow: false });
  home.add(shape((x, y, z) => (Math.max(Math.abs(x) * 0.8, Math.abs(z)) - 0.56 * clamp((1.36 - y) / 0.56, 0, 1) + (y < 0.82 || y > 1.35 ? 1 : 0) + 0.03 * noise(x * 9, y * 14, z * 9)) * 0.6, [0, 1.08, 0], 0.85), (x, y, z) => ({ mat: thatch, tone: 0.86 + 0.24 * noise(x * 12, y * 4, z * 12) }));
  home.add(together(...Array.from({ length: 6 }, (_, i) => box(0.0, 0.3 - i * 0.075, 0.6 + i * 0.05, 0.11, 0.012, 0.026))), { mat: wood, tone: 1.1 });
  home.lamp([0.02, 0.62, 0.35], { reach: 0.9, power: 1.2, halo: 0.45 }).lamp([0.6, 0.66, -0.06], { reach: 0.6, power: 0.8 });
  scene.put(home, hut, { yaw: 0.25 });
  scene.put(kit.campfire(), [0.45, hill(0.45, 1.35), 1.35], { size: 0.8 });

  // ── a canoe, a turtle, a shark's fin ──
  const canoe = scene.part({ pivot: [-0.9, 0, 2.4], axis: [1, 0, 0.2], swing: 0.06, move: [0, 0.02, 0], beats: 5 });
  scene.put(kit.boat(0.95, { hull: "cloth", stripe: "white" }), [-0.9, 0.02, 2.4], { yaw: Math.PI / 2 + 0.25, part: canoe });
  const fin = scene.part({ turns: -1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - 2.55) - 0.02, (x + 0.1) - 0.09 + y * 0.75, -(x + 0.1) - 0.13 + y * 0.2, y - 0.2), [-0.1, 0.05, 2.55], 0.24), kit.mat("metal"), { part: fin });
  for (let i = 0; i < 14; i++) scene.disc({ at: [0.02 + i * 0.028, 0.055, 2.55 + (i % 2 ? 1 : -1) * i * 0.011], faces: [0, 1, 0], r: 0.022, mat: kit.mat("foam"), part: fin, light: [1, 0.9, 0, 0] });

  // ── a turtle on the sand, a dancer with a burning staff ──
  const nest = on(-1.62, 1.14, 0.02);
  const turtle = scene.part({ pivot: nest, near: { reach: 0.36, move: [-0.06, -0.05, 0.14], stays: 0.6 } });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.05, 0, 0.125, 0.075, 0.15), (x, y, z) => ({ mat: kit.mat("pine"), tone: y < 0.045 ? 1.7 : noise(x * 26, 1, z * 26) > 0.2 ? 0.7 : 1.25 }))
      .add(together(ellipsoid(0, 0.07, 0.19, 0.04, 0.036, 0.05), ellipsoid(-0.14, 0.025, 0.1, 0.085, 0.016, 0.04), ellipsoid(0.14, 0.025, 0.1, 0.085, 0.016, 0.04), ellipsoid(-0.1, 0.02, -0.13, 0.05, 0.014, 0.03), ellipsoid(0.1, 0.02, -0.13, 0.05, 0.014, 0.03)), { mat: grass, tone: 1.35 })
      .add(together(sphere(-0.03, 0.085, 0.215, 0.012), sphere(0.03, 0.085, 0.215, 0.012)), kit.mat("black"), { shadow: false }),
    nest,
    { yaw: -0.35, size: 1.15, part: turtle }
  );
  const stage = on(-1.44, 0.82);
  const dancer = scene.part({ pivot: stage });
  scene.put(person(kit, { coat: "cloth", legs: "roof", skin: kit.mat("skin", { surface: "wood", gain: 1.35, glow: 0.12 }), hat: "none", wave: true }), stage, { yaw: 0.25, part: dancer });
  const hand: Vec3 = [stage[0] + 0.13, stage[1] + 0.43, stage[2] + 0.06];
  const staff = scene.part({ pivot: hand, axis: [0.1, 0, 1], turns: 14, near: { reach: 0.62, wakes: true, stays: 1 } });
  scene.add(capsule([hand[0] - 0.24, hand[1] + 0.05, hand[2]], [hand[0] + 0.24, hand[1] - 0.05, hand[2]], 0.014), kit.mat("dark"), { part: staff });
  for (const side of [-1, 1])
    for (let i = 0; i < 26; i++) {
      const u = kit.rnd();
      scene.disc({ at: [hand[0] + side * 0.26 + kit.between(-0.035, 0.035) * (1.3 - u), hand[1] - side * 0.05 + u * 0.15 - 0.03, hand[2] + kit.between(-0.03, 0.03)], faces: [0, 0.3, 1], r: 0.034 * (1.2 - 0.6 * u), mat: kit.mat(u < 0.45 ? "ember" : "fire"), part: staff, light: [1, 1, 0, 1] });
    }

  const at: Vec3 = [PEAK[0], 1.8, PEAK[1]];
  const ringOf = kit.mat("ring", { surface: "snow", gain: 0.86, glow: 0.3, soft: true });
  const ring = burstOf(
    scene,
    { speed: 0.17, gravity: -0.5, seconds: 5.4 },
    Array.from({ length: 150 }, (_, i) => {
      const [a, b] = [(i / 150) * Math.PI * 2, i * 2.4];
      const r = 0.34 + 0.06 * Math.cos(b);
      return { at: [at[0] + Math.sin(a) * r, at[1] + 0.1 + 0.06 * Math.sin(b), at[2] + Math.cos(a) * r], faces: [Math.sin(a), 0.1 * Math.sin(b), Math.cos(a)], r: kit.between(0.07, 0.1), mat: ringOf, start: 0.05 * kit.rnd(), tone: 0.9 + 0.14 * Math.sin(b), light: [1, 0.9, 0, 0.12] };
    })
  );
  const flames = scene.burst({ at: hand, count: 60, mat: [kit.mat("ember"), kit.mat("fire")], r: 0.03, speed: 1.1, gravity: 0.6, seconds: 1.5, ball: true, wide: 0.22, light: [1, 1, 0, 0] });
  const breath = kit.mat("bomb", { surface: "light", gain: 1.1, glow: 1, soft: true });
  const red = kit.mat("bomb edge", { surface: "cloth", gain: 1.2, glow: 0.8, soft: true });
  const jet = scene.burst({ at, count: 190, mat: [breath, red], r: 0.058, speed: 3.9, gravity: 4.4, seconds: 2.6, spread: 0.52, wide: 0.12, light: [1, 1, 0, 0] });
  const rocks = scene.burst({ at, count: 46, mat: [ash, red], r: 0.075, speed: 3.4, gravity: 4.6, seconds: 2.4, spread: 0.75, wide: 0.1, light: [1, 1, 0, 0.6] });
  const cloudUp = scene.burst({ at, count: 110, mat: kit.mat("smoke"), r: 0.15, speed: 1.5, gravity: -0.7, seconds: 4, spread: 0.7, wide: 0.2 });
  const drop = scene.burst({ at: [1.95, 0.22, 0.5], count: 18, mat: sand, r: 0.03, speed: 0.8, gravity: 3, seconds: 0.7, spread: 0.9 });
  // A ring of smoke comes up whenever somebody points at the top.
  scene.part({ pivot: at, near: { reach: 0.62, throws: { bursts: [ring], by: [0, 0, 0] } } });
  scene.spot("Make the volcano erupt", [PEAK[0], 1.6, PEAK[1]], 0.75, act.burst(cloudUp), act.burst(jet, 0.1), act.burst(rocks, 0.35), act.swing(palms, 2.6, { turn: 0.05 }), act.burst(jet, 2.4));
  scene.spot("Wake the stone head", [head[0], head[1] + 0.4, head[2]], 0.38, act.hop(giant, 0.8, 0.3), act.burst(drop, 0.75));
  scene.spot("Shake down a coconut", [1.75, 1.2, 0.5], 0.45, act.swing(palms, 1.4, { turn: 0.09 }), act.go(nut, 3, { move: [0, -1.06, 0], turn: 3 }), act.burst(drop, 1.05));
  scene.spot("Paddle the canoe out", [-0.9, 0.1, 2.4], 0.4, act.go(canoe, 7, { move: [-1.4, 0, -0.35] }));
  scene.spot("Blow a smoke ring", [PEAK[0] + 0.05, 1.05, PEAK[1] + 1.05], 0.5, act.burst(cloudUp), act.burst(ring, 0.15));
  scene.spot("Make the fire dancer spin", [stage[0], stage[1] + 0.3, stage[2]], 0.32, act.spin(staff, 2.6, 5, { move: [0, 0.22, 0] }), act.spin(dancer, 2.6, 2, { move: [0, 0.22, 0] }), act.burst(flames, 1.2));
  scene.spot("Send the turtle to sea", [nest[0], nest[1] + 0.08, nest[2]], 0.3, ...roundTrip(turtle, 9, [-0.3, -0.52, 0.8]));
  scene.spot("Switch the hut's light", [hut[0], 0.65, hut[2] + 0.2], 0.4, act.lamps(0));
  return scene;
}
