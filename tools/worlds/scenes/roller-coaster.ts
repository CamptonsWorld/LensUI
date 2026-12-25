import { comes, flag, pathOf, person, rails, wheel } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import type { WorldAct } from "../../../src/studio/backdrop/engine/world-file";
import { box, capsule, clamp, cone, cylinder, ellipsoid, fract, gable, melted, noise, pole, ring, sphere, together, type Vec3 } from "../shapes";

export function rollerCoaster(): Scene {
  const scene = new Scene("roller-coaster", "Roller coaster", { rock: "#8A7FA0", grass: "#54B878", wall: "#FBE6CE", roof: "#FF7A4A", wood: "#A9714E", water: "#4AA8F0", light: "#FFD45E", pine: "#2D6E66", cloth: "#EE3E62", bloom: "#FF9CCB", metal: "#C6C2DC", snow: "#FFFAF4" });
  scene.about = "A coaster with a hill, a loop and a tall spike, beside a drop tower and flying chairs.";
  scene.words = "theme amusement park rides rollercoaster carnival summer";
  scene.view = { yaw: 0.36, pitch: 0.34, distance: 18.4, target: [0, 1.0, 0] };
  scene.light = "day";
  scene.sky = skyLike("glass-rose-quartz", { stops: ["#1E0B22", "#571C4C", "#A83E80", "#E07FA6", "#FFC6B4"] });
  const kit = new Kit(scene, 99);
  const [red, white, gold, blue, steel, green, pink, orange, wood, dark, stone] = [kit.mat("cloth"), kit.mat("white"), kit.mat("brass", { gain: 1.05 }), kit.mat("water"), kit.mat("metal", { gain: 1.15 }), kit.mat("leaf"), kit.mat("bloom"), kit.mat("roof"), kit.mat("wood"), kit.mat("dark"), kit.mat("stone")];

  // ── a green island with a path from the gate to every ride ──
  const { ground } = kit.island({ r: 1.95, long: 1.32, seed: 21, deep: 0.46, hill: (x, z) => 0.03 * Math.sin(x * 1.3) * Math.cos(z * 2), paint: (x, z) => { const path = Math.min(Math.abs(z - 0.72 - 0.14 * Math.sin(x * 1.5)), Math.abs(x - 1.28 + 0.1 * Math.sin(z * 3)) + (z > 0.72 || z < -0.1 ? 1 : 0)); return path < 0.17 ? { mat: kit.mat("sand"), tone: 1.02 + 0.1 * noise(x * 9, 1, z * 9) } : null; } });

  // ── the ride: its train decides where the track lies ──
  const T = 9.4;
  const out = T * 0.38;
  const [LOOP, Z] = [0.52, -0.62];
  const S: Vec3 = [-2.05, 0.36, Z];
  const [END, SPIKE] = [S[0] + 3.45, 0.85];
  const train = scene.part({ pivot: [S[0], S[1] + LOOP, S[2]], axis: [0, 0, 1] });
  const loopAt = out * 0.62;
  // Over the hill and through the loop. The way back is the same, turned round in time.
  const there: WorldAct[] = [
    act.go(train, out * 0.46, { move: [0, 1.12, 0], after: out * 0.02 }),
    act.hop(train, out * 0.2, 0, { turn: 0.9, after: out * 0.02 }),
    act.hop(train, out * 0.24, 0, { turn: -0.85, after: out * 0.27 }),
    act.spin(train, out * 0.24, 1, { after: loopAt - out * 0.12 }),
    act.bow(train, out * 0.52, [0.74, 0, 0], loopAt - out * 0.52),
    act.bow(train, out * 0.1, [-0.14, 0, 0], loopAt),
  ];
  const back = there.map((a) => ("turn" in a ? { ...a, after: T - a.after - a.seconds, turn: a.do === "spin" ? -a.turn : a.turn } : a)) as WorldAct[];
  const up = T - out * 1.48;
  const ride: WorldAct[] = [act.go(train, T, { move: [END - S[0], 0, 0.3] }), act.go(train, up, { move: [0, SPIKE, 0], turn: 1.5, after: out * 0.74 })];
  const rough = pathOf(scene, train, S, [...ride, ...there], [0, out * 0.74 + up * 0.38], 280);
  const way = rough.map((_, i): Vec3 => { const near = rough.slice(Math.max(0, i - 5), i + 6); return [0, 1, 2].map((k) => near.reduce((sum, p) => sum + p[k], 0) / near.length) as Vec3; });
  // The loop: the way goes backwards at its top, and up is towards its middle.
  const top = way.reduce((m, p, i) => (i > 100 && i < 220 && p[1] > m[1] && p[0] < way[i - 1][0] ? p : m), [0, 0, 0] as Vec3);
  const middle: Vec3 = [top[0], top[1] - LOOP, 0];
  const inLoop = (at: Vec3) => Math.hypot(at[0] - middle[0], at[1] - middle[1]) < LOOP + 0.07 && at[1] > middle[1] - LOOP * 0.6;
  const last = way[way.length - 1];
  rails(scene, way, { wide: 0.2, under: 0.035, mat: red, ties: white, apart: 0.1, up: (at) => (inLoop(at) ? [middle[0] - at[0], middle[1] - at[1], 0] : [-0.2 - Math.max(0, at[0] - last[0] + 0.5) * 3, 1, 0]) });
  for (let i = 6; i < way.length; i += 8) {
    const p = way[i];
    if (inLoop(p) || p[0] > last[0] - 0.2) continue;
    scene.add(pole([p[0], ground(p[0], p[2]) - 0.05, p[2]], [p[0], p[1] - 0.09, p[2]], 0.022), { mat: white, tone: 0.95 });
  }
  for (const s of [-1, 1]) scene.add(pole([middle[0] + s * 0.72, ground(middle[0] + s * 0.72, Z - 0.1) - 0.05, Z + 0.1], [middle[0] + s * 0.1, middle[1] + LOOP + 0.06, Z + 0.16], 0.03), white);
  // The tower the last climb leans on.
  for (const z of [-0.12, 0.12]) scene.add(pole([last[0] + 0.24, ground(last[0] + 0.2, last[2] + z) - 0.05, last[2] + z], [last[0] + 0.12, last[1] + 0.12, last[2] + z], 0.03), white);
  for (let i = 1; i < 6; i++) { const [y, x] = [0.1 + i * 0.27, last[0] + 0.23 - i * 0.02]; scene.add(pole([x, y, last[2] - 0.12], [x, y + 0.13, last[2] + 0.12], 0.018), { mat: white, tone: 0.85 }); }
  // The train waits in the shade of the station, so its colours bring some light along.
  const own = (surface: "water" | "roof" | "grass" | "light" | "wall" | "bloom" | "snow" | "cloth" | "wood" | "pine") => kit.mat(`train ${surface}`, { surface, gain: 1.05, glow: 0.42 });
  const cars = (at: Vec3, part?: number) => {
    for (let i = 0; i < 3; i++) {
      const x = at[0] + 0.235 * (1 - i);
      scene.add(melted(0.02, box(x, at[1] + 0.055, at[2], 0.1, 0.055, 0.085, 0.03), ...(i === 0 ? [ellipsoid(x + 0.1, at[1] + 0.05, at[2], 0.07, 0.045, 0.07)] : [])), (_x, y) => (y > at[1] + 0.088 ? own("light") : { mat: own((["water", "roof", "grass"] as const)[i]), tone: 1.08 }), { part });
      // A rider with both arms in the air.
      const arms = [-1, 1].map((k) => capsule([x + 0.02, at[1] + 0.12, at[2] + k * 0.06], [x + 0.04, at[1] + 0.29, at[2] + k * 0.075], 0.022));
      scene.add(together(sphere(x + 0.015, at[1] + 0.2, at[2], 0.052), capsule([x, at[1] + 0.08, at[2]], [x, at[1] + 0.13, at[2]], 0.05), ...arms), (_x, y, z) => {
        const beside = Math.abs(z - at[2]) > 0.055;
        if (y > at[1] + 0.215 && !beside) return own((["pine", "light", "wood"] as const)[i]);
        return beside || y > at[1] + 0.16 ? own("wall") : own((["bloom", "snow", "cloth"] as const)[i]);
      }, { part });
    }
  };
  cars(S, train);

  // ── the station, with a roof on posts and somebody who waves ──
  const P: Vec3 = [S[0] - 0.02, ground(-2.1, Z), Z];
  scene.add(box(P[0], 0.17, P[2] + 0.36, 0.42, 0.16, 0.2, 0.02), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? { mat: wood, tone: 1.15 } : { mat: blue, tone: 1 }));
  for (const [x, z] of [[-0.36, 0.5], [0.36, 0.5], [-0.36, -0.26], [0.36, -0.26]]) scene.add(pole([P[0] + x, 0.02, P[2] + z], [P[0] + x, 0.98, P[2] + z], 0.024), white);
  scene.add(gable(P[0], 0.98, P[2] + 0.12, 0.46, 0.48, 0.24, 0.02), (x, _y, _z, nx, ny) => (ny < -0.5 ? wood : Math.abs(nx) > 0.6 ? gold : { mat: fract((x - P[0] + 3) / 0.18) < 0.5 ? orange : white, tone: 1 }));
  const guard = scene.part({ pivot: [P[0] + 0.2, 0.33, P[2] + 0.4], axis: [0, 1, 0] });
  scene.put(person(kit, { coat: "water", legs: "white", hat: "cap", hatMat: "cloth", wave: true }), [P[0] + 0.2, 0.33, P[2] + 0.4], { yaw: 0.5, size: 1.0, part: guard, looks: 0.9 });

  // ── the drop tower ──
  const D: Vec3 = [1.86, 0, 0.5];
  const gy = ground(D[0], D[2]);
  scene.add(together(...[-0.06, 0.06].flatMap((x) => [-0.06, 0.06].map((z) => box(D[0] + x, 1.05 + gy, D[2] + z, 0.018, 1.05, 0.018)))), white);
  for (let i = 0; i < 13; i++) scene.add(box(D[0], gy + 0.1 + i * 0.16, D[2], 0.066, 0.014, 0.066), i % 2 ? red : gold);
  scene.add(together(cylinder(D[0], gy + 0.05, D[2], 0.34, 0.05, 0.02), cone(D[0], gy + 2.2, D[2], 0.17, 0.01, 0.11)), (_x, y) => (y > 1 ? red : stone));
  const lift = scene.part({ pivot: [D[0], gy + 0.22, D[2]], axis: [0, 1, 0] });
  scene.add(ring(D[0], gy + 0.26, D[2], 0.19, 0.045), { mat: blue, tone: 1.1 }, { part: lift });
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; scene.put(person(kit, { coat: ["cloth", "brass", "leaf"][i % 3] as "cloth", legs: "dark", hat: "none", sits: true, wave: i % 2 === 0 }).add(sphere(0, 0.262, -0.016, 0.055), [dark, wood, gold][i % 3]), [D[0] + Math.sin(a) * 0.23, gy + 0.21, D[2] + Math.cos(a) * 0.23], { yaw: a, size: 0.78, part: lift }); }

  // ── flying chairs: a painted top on a pole, with eight of them on chains ──
  const F: Vec3 = [-0.9, 0, 0.98];
  const fy = ground(F[0], F[2]);
  const HIGH = 1.12;
  scene.add(together(cylinder(F[0], fy + 0.05, F[2], 0.3, 0.05, 0.02), pole([F[0], fy, F[2]], [F[0], fy + HIGH + 0.05, F[2]], 0.055)), (_x, y) => (y < fy + 0.12 ? stone : fract(y / 0.2) < 0.5 ? pink : white));
  const chairs = scene.part({ pivot: [F[0], fy + HIGH, F[2]], axis: [0, 1, 0], turns: 2 });
  scene.add(together(cylinder(F[0], fy + HIGH, F[2], 0.44, 0.05, 0.02), cone(F[0], fy + HIGH + 0.15, F[2], 0.42, 0.02, 0.1)), (x, y, z) => { const u = fract((Math.atan2(z - F[2], x - F[0]) / 6.2832) * 8); return y > fy + HIGH + 0.05 ? (u < 0.5 ? red : white) : u < 0.5 ? gold : blue; }, { part: chairs });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const seat: Vec3 = [F[0] + c * 0.62, fy + HIGH - 0.6, F[2] + s * 0.62];
    scene.add(pole([F[0] + c * 0.4, fy + HIGH - 0.03, F[2] + s * 0.4], [seat[0], seat[1] + 0.2, seat[2]], 0.0135), steel, { part: chairs });
    scene.add(together(box(seat[0], seat[1], seat[2], 0.05, 0.014, 0.05), sphere(seat[0], seat[1] + 0.17, seat[2], 0.042), capsule([seat[0], seat[1] + 0.04, seat[2]], [seat[0], seat[1] + 0.1, seat[2]], 0.036)), (_x, y) => (y > seat[1] + 0.13 ? (y > seat[1] + 0.18 ? [dark, gold, wood][i % 3] : kit.mat("skin", { surface: "wall", gain: 0.95 })) : y < seat[1] + 0.02 ? white : [blue, orange, green, pink][i % 4]), { part: chairs });
  }

  // ── a balloon seller, a popcorn cart, a queue, trees and flags ──
  const B: Vec3 = [0.12, ground(0.12, 1.1), 1.1];
  scene.put(person(kit, { coat: "white", legs: "cloth", hat: "straw", hatMat: "wall", wave: true }), B, { yaw: 0.3, size: 1.15 });
  const hold: Vec3 = [B[0] + 0.15, B[1] + 0.46, B[2] + 0.04];
  const balloons = scene.part({ pivot: hold, axis: [0, 0, 1], swing: 0.07, beats: 2, near: { reach: 0.42, at: [hold[0], hold[1] + 0.5, hold[2]], turn: 0.3 } });
  for (let i = 0; i < 7; i++) { const at: Vec3 = [hold[0] + 0.24 * (shadeOf(i, 1) - 0.5) * 1.6, hold[1] + 0.46 + 0.3 * shadeOf(i, 2), hold[2] + 0.24 * (shadeOf(i, 3) - 0.5)]; scene.add(pole(hold, at, 0.0135), { mat: white, tone: 0.9 }, { part: balloons }); scene.add(ellipsoid(at[0], at[1], at[2], 0.082, 0.1, 0.082), (x, y) => ({ mat: [red, blue, gold, pink, green, orange, white][i], tone: x < at[0] - 0.02 && y > at[1] + 0.03 ? 1.5 : 1.05 }), { part: balloons }); }
  // ── a small plane that tows a long tail of flags over the park ──
  const tows = new Thing()
    .add(melted(0.04, capsule([0, 0, -0.12], [0, 0.0, 0.14], 0.075), capsule([0, 0.03, -0.34], [0, 0.005, -0.1], 0.034)), (_x, y) => ({ mat: y < -0.02 ? white : gold, tone: 1.1 }))
    .add(box(0, 0.1, 0.05, 0.42, 0.018, 0.075, 0.016), (x) => ({ mat: Math.abs(x) > 0.33 ? red : gold, tone: 1.1 }))
    .add(together(box(0, 0.045, -0.35, 0.15, 0.016, 0.045, 0.012), box(0, 0.1, -0.36, 0.016, 0.07, 0.045, 0.012)), red)
    .add(ellipsoid(0, 0.065, 0.05, 0.05, 0.05, 0.08), blue)
    .add(together(ellipsoid(0, 0.0, 0.235, 0.125, 0.02, 0.012), sphere(0, 0, 0.235, 0.024)), dark)
    .with(wheel(kit, 0.036, 0.02, dark, white), [0.07, -0.13, 0.07])
    .with(wheel(kit, 0.036, 0.02, dark, white), [-0.07, -0.13, 0.07])
    .add(together(pole([0.07, -0.09, 0.07], [0.03, -0.03, 0.06], 0.014), pole([-0.07, -0.09, 0.07], [-0.03, -0.03, 0.06], 0.014)), steel);
  const FLIGHT: Vec3 = [-0.35, 2.42, 1.2];
  const { who: pilot } = comes(scene, tows, FLIGHT, { yaw: Math.PI / 2, size: 0.92, rocks: 0.16, bobs: 0.02, beats: 4, from: [-1.7, 1.75, 1.3], to: [2.1, 2.75, 1.35], speed: 1.7, strolls: 13 });
  [red, white, gold, red, white].forEach((mat, i) => {
    const pennant = new Thing().add({ ...box(0, 0, 0, 0.026, 0.1, 0.12, 0.01), dist: (x, y, z) => Math.max(Math.abs(x) - 0.026, Math.abs(z) - 0.12, Math.abs(y) - 0.045 - 0.055 * clamp((z + 0.12) / 0.24, 0, 1)) * 0.8 }, { mat, tone: 1.1 });
    for (let u = 0.12; u < 0.2; u += 0.014) pennant.disc({ at: [0.01, 0, u], faces: [1, 0.2, 0], r: 0.0115, mat: dark }).disc({ at: [-0.01, 0, u], faces: [-1, 0.2, 0], r: 0.0115, mat: dark });
    comes(scene, pennant, [FLIGHT[0] - 0.5 - i * 0.28, FLIGHT[1] + 0.01, FLIGHT[2]], { yaw: Math.PI / 2, size: 0.92, rocks: 0.14, bobs: 0.025, beats: 9, after: { who: pilot, gap: 0.5 + i * 0.28 } });
  });

  const popcorn = kit.mat("popcorn", { surface: "light", gain: 1.1, glow: 0.7 });
  const K: Vec3 = [0.82, ground(0.82, 1.16), 1.16];
  scene.put(new Thing().add(box(0, 0.22, 0, 0.2, 0.1, 0.13, 0.02), (x) => (fract((x + 0.2) / 0.1) < 0.5 ? red : white)).add(together(...[-0.18, 0.18].map((x) => pole([x, 0.3, 0.1], [x, 0.62, 0.1], 0.015)), ...[-0.18, 0.18].map((x) => pole([x, 0.3, -0.1], [x, 0.62, -0.1], 0.015))), gold).add(gable(0, 0.62, 0, 0.22, 0.17, 0.09, 0.02), (x) => (fract((x + 0.22) / 0.11) < 0.5 ? red : white)).add(ellipsoid(0, 0.35, 0, 0.15, 0.09, 0.09), (x, y, z) => ({ mat: popcorn, tone: 0.95 + 0.5 * noise(x * 26, y * 26, z * 26) })).add(together(sphere(-0.12, 0.07, 0.08, 0.06), sphere(0.12, 0.07, 0.08, 0.06)), dark), K, { yaw: 0.35 });
  for (const [x, z, coat, yaw] of [[-1.62, 0.02, "bloom", 2.7], [-1.42, 0.12, "brass", 2.6], [-1.24, 0.3, "leaf", 2.4], [1.28, 0.86, "cloth", 1.6], [0.5, 0.74, "water", 0.6]] as const) scene.put(person(kit, { coat, legs: "dark", hat: "none" }).add(sphere(0, 0.39, -0.02, 0.058), [dark, gold, wood][Math.floor(shadeOf(x * 9, z) * 3)]), [x, ground(x, z), z], { yaw, size: 0.98, looks: 0.8 });
  for (const [x, z, h] of [[0.9, 0.34, 0.4], [-0.3, 0.14, 0.42], [2.2, -0.1, 0.55], [-2.3, 0.5, 0.48], [1.5, -1.3, 0.6], [-1.2, -1.3, 0.55]] as const) scene.put(kit.tree(h, h * 0.42, { with: shadeOf(x * 7, 1) > 0.5 ? "bloom" : undefined }), [x, ground(x, z) - 0.03, z]);
  scene.put(flag(kit, 0.62, ["cloth", "brass"]), [P[0] + 0.4, 1.15, P[2] + 0.12]);
  scene.put(kit.lampPost(0.7, { reach: 1.1 }), [0.3, ground(0.3, 0.42), 0.42]);
  scene.put(kit.lampPost(0.7, { reach: 1.1 }), [1.5, ground(1.5, 0.2), 0.12]);
  scene.put(kit.string([P[0] + 0.36, 0.98, P[2] + 0.5], [F[0], fy + HIGH + 0.02, F[2]], 11, { sag: 0.18, lights: "lit" }));
  scene.lamp([P[0], 0.8, P[2] + 0.4], { reach: 1.1, power: 0.9, group: 0 });

  const cheer = scene.burst({ at: [top[0], top[1] + 0.1, Z + 0.2], count: 90, mat: [kit.mat("spark", { surface: "light", gain: 1.2, glow: 1, soft: true }), kit.mat("spark pink", { surface: "bloom", gain: 1.2, glow: 0.8, soft: true })], r: 0.034, speed: 1.1, gravity: 0.7, seconds: 1.5, ball: true, wide: 0.2, light: [1, 1, 0, 0] });
  const pops = scene.burst({ at: [K[0], K[1] + 0.46, K[2]], count: 80, mat: popcorn, r: 0.034, speed: 1.4, gravity: 2.3, seconds: 1.2, spread: 0.8, wide: 0.1, light: [1, 1, 0, 0] });
  scene.spot("Ride the coaster", [S[0], S[1] + 0.14, S[2]], 0.42, ...ride, ...there, ...back, act.burst(cheer, loopAt));
  scene.spot("Ride the drop tower", [D[0], gy + 0.4, D[2]], 0.36, act.go(lift, 5.6, { move: [0, 1.46, 0], turn: 1.57 }), act.bow(lift, 1.1, [0, -0.5, 0], 3.5), act.hop(lift, 0.35, 0.09, { after: 5.55 }));
  scene.spot("Spin the flying chairs", [F[0], fy + HIGH - 0.3, F[2]], 0.5, act.spin(chairs, 5, 5, { move: [0, 0.12, 0] }));
  scene.spot("Let the balloons go", [hold[0], hold[1] + 0.55, hold[2]], 0.34, act.go(balloons, 6, { move: [0.35, 2.3, -0.2], turn: 0.3 }));
  scene.spot("Make more popcorn", [K[0], K[1] + 0.35, K[2]], 0.3, act.burst(pops), act.burst(pops, 0.6), act.burst(pops, 1.2));
  scene.spot("Wave from the station", [P[0] + 0.2, 0.6, P[2] + 0.42], 0.26, act.swing(guard, 1.8, { turn: 0.6 }), act.hop(guard, 0.4, 0.1), act.hop(guard, 0.4, 0.1, { after: 0.5 }));
  scene.spot("Switch the park lamps", [0.3, 0.66, 0.42], 0.26, act.lamps(0));
  return scene;
}
