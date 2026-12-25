import { shadeOn } from "../animals";
import { comes, onRails, pathOf, person, rails, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import type { WorldAct } from "../../../src/studio/backdrop/engine/world-file";
import { box, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, sphere, tipped, together, type Vec3 } from "../shapes";

export function raceTrack(): Scene {
  const scene = new Scene("race-track", "Toy race track", { rock: "#5E6478", grass: "#56B463", wall: "#F2DDB4", roof: "#FF8C32", wood: "#B07A4C", water: "#3C96F0", light: "#FFD54A", pine: "#2C7A5A", cloth: "#E83A3A", bloom: "#FF8FB8", metal: "#AAB4C8", snow: "#FBFCFF" });
  scene.about = "Two cars on a ring, a loop for the brave one, a pit and a stand full of people.";
  scene.words = "racing toys slot motorsport sports speed grass";
  scene.view = { yaw: 0.44, pitch: 0.56, distance: 16.6, target: [0.05, 0.16, 0] };
  scene.light = "night";
  scene.lampColour = "#FFF0D0";
  scene.sky = skyLike("glass-blue-rush", { loop: 40, stops: ["#030612", "#06122C", "#0B2458", "#174588", "#3F78B8"] });
  const kit = new Kit(scene, 24);
  const [grass, tar, red, white, black, blue, yellow, steel, orange, wood, sand, pink] = [kit.mat("grass"), kit.mat("rock", { gain: 0.62 }), kit.mat("cloth"), kit.mat("white"), kit.mat("black"), kit.mat("water"), kit.mat("brass", { gain: 1.05 }), kit.mat("metal", { gain: 1.2 }), kit.mat("roof"), kit.mat("wood"), kit.mat("sand"), kit.mat("bloom")];
  const checks = (u: number, v: number) => ((Math.floor(u) + Math.floor(v)) % 2 === 0 ? white : black);

  // ── the board: grass, the ring with its kerbs, a strip for the loop, a pit box ──
  const [W, D] = [2.42, 2.02];
  const T: Vec3 = [0.56, 0, 0.32];
  const [INNER, OUTER] = [0.92, 1.52];
  const LANES = [1.1, 1.35];
  scene.add(box(0, -0.13, 0, W, 0.13, D, 0.06), (x, y, z, _nx, ny) => {
    if (ny < 0.6) return y > -0.09 ? red : y > -0.14 ? white : { mat: blue, tone: 0.9 };
    if (Math.abs(x) > W - 0.09 || Math.abs(z) > D - 0.09) return wood;
    const [r, a] = [flat(x - T[0], z - T[2]), Math.atan2(z - T[2], x - T[0])];
    if (r > INNER && r < OUTER) {
      if (r < INNER + 0.055 || r > OUTER - 0.055) return fract((a * r) / 0.24) < 0.5 ? red : white;
      if (x < T[0] && Math.abs(z - T[2]) < 0.075) return checks((r - INNER) / 0.05 + 20, (z - T[2]) / 0.05 + 20);
      return LANES.some((l) => Math.abs(r - l) < 0.013) ? { mat: steel, tone: 0.8 } : { mat: tar, tone: 1 + 0.12 * noise(x * 9, 0, z * 9) };
    }
    if (z < -1.24 && z > -1.96) return Math.abs(z + 1.6) > 0.31 ? white : { mat: tar, tone: 0.95 };
    if (x < -1.12 && z > 1.02) return Math.abs(x + 1.72) > 0.54 || z < 1.09 ? white : { mat: tar, tone: 1.1 };
    if (r >= OUTER && r < OUTER + 0.2 && x > -0.9) return { mat: sand, tone: 0.9 };
    return { mat: grass, tone: fract((x + z) / 0.5) < 0.5 ? 0.9 : 1.05 };
  });

  /** A small racing car, 0.46 long, with somebody in it. */
  const car = (body: number, stripe: number): Thing => {
    const wheels = [-1, 1].flatMap((x) => [-0.13, 0.13].map((z) => upright(x * 0.115, 0.062, z, 0.062, 0.036)));
    return new Thing()
      .add(melted(0.03, ellipsoid(0, 0.085, -0.02, 0.075, 0.05, 0.2), box(0, 0.055, 0.1, 0.045, 0.022, 0.14, 0.02), box(0, 0.07, -0.05, 0.1, 0.035, 0.08, 0.02)), (x) => (Math.abs(x) < 0.022 ? stripe : { mat: body, tone: 1.08 }))
      .add(together(box(0, 0.165, -0.2, 0.125, 0.014, 0.045), box(0, 0.035, 0.22, 0.12, 0.013, 0.035)), { mat: stripe, tone: 1 })
      .add(together(...[-0.09, 0.09].map((x) => box(x, 0.13, -0.2, 0.013, 0.04, 0.03))), body)
      .add(together(...wheels), black)
      .add(sphere(0, 0.15, -0.03, 0.05), (_x, y, z) => (z > 0 && y > 0.14 && y < 0.17 ? black : stripe));
  };
  // Paint that keeps its colour under the floodlights: blue, red and white.
  const paints = [kit.mat("racing blue", { surface: "water", gain: 0.36, glow: 0.52 }), kit.mat("racing red", { surface: "cloth", gain: 0.42, glow: 0.52 }), kit.mat("racing white", { surface: "snow", gain: 0.45, glow: 0.55 })];
  const racers = LANES.map((r, i) => {
    // From the start line, and round the ring to wherever somebody points.
    const start = -Math.PI / 2 - Math.asin(0.34 / r);
    const lane = Array.from({ length: 16 }, (_, k): Vec3 => [T[0] + r * Math.sin(start + (k * Math.PI) / 8), 0, T[2] + r * Math.cos(start + (k * Math.PI) / 8)]);
    const [{ who, at, yaw }] = onRails(scene, lane, { ring: true, speed: i ? 3.5 : 4 });
    scene.put(car(paints[i], paints[i]).add(sphere(0, 0.156, -0.03, 0.054), (_x, y, z) => (z > 0 && y > 0.14 && y < 0.176 ? black : paints[2])).with(shadeOn(kit, 0.14, 0.26)), at, { yaw, part: scene.part({ pivot: at, with: { who } }) });
    return who;
  });

  // ── the loop: the way of its car decides where the track lies ──
  const LOOP = 0.5;
  const S: Vec3 = [-1.95, 0, -1.78];
  const brave = scene.part({ pivot: [S[0], LOOP, S[2]], axis: [0, 0, 1], near: { reach: 0.36, at: [S[0], 0.14, S[2]], move: [0.13, 0, 0] } });
  const RUN = 5.6;
  const out = RUN * 0.38;
  const stunt: WorldAct[] = [act.go(brave, RUN, { move: [3.85, 0, 0.36] }), act.spin(brave, 0.9, 1, { after: out / 2 - 0.45 }), act.bow(brave, out / 2, [0.36, 0, 0]), act.bow(brave, out / 2, [-0.36, 0, 0], out / 2)];
  const way = pathOf(scene, brave, [S[0], 0.012, S[2]], stunt, [0, out], 220);
  const middle = way.reduce((m, p) => (p[1] > m[1] ? p : m), way[0]);
  rails(scene, way, { wide: 0.26, under: 0.0, mat: orange, ties: yellow, apart: 0.09, up: (at) => (at[1] < 0.03 ? [0, 1, 0] : [middle[0] - at[0], LOOP - at[1], 0]) });
  for (const s of [-1, 1]) scene.add(pole([middle[0] + s * 0.62, 0, middle[2] - 0.2], [middle[0] + s * 0.1, LOOP * 2 + 0.05, middle[2] - 0.12], 0.034), { mat: steel, tone: 0.95 });
  scene.put(car(yellow, red), S, { yaw: Math.PI / 2, part: brave });

  // ── the arch with the start lights, and who waves the flag ──
  const A = T[0] - OUTER - 0.06;
  const B = T[0] - INNER + 0.06;
  scene.add(together(...[A, B].map((x) => box(x, 0.4, T[2], 0.035, 0.4, 0.035, 0.008))), (_x, y) => (fract(y / 0.16) < 0.5 ? red : white));
  scene.add(box((A + B) / 2, 0.86, T[2], (B - A) / 2 + 0.08, 0.09, 0.05, 0.01), (x, y) => (y > 0.88 ? checks(x / 0.045 + 40, y / 0.045) : { mat: blue, tone: 1 }));
  const bulb = kit.mat("bulb", { surface: "cloth", gain: 1.4, glow: 1, group: 0 });
  for (let i = 0; i < 5; i++) scene.add(sphere(A + 0.11 + i * 0.125, 0.82, T[2] + 0.07, 0.034), bulb, { shadow: false });
  scene.lamp([(A + B) / 2, 0.74, T[2] + 0.2], { reach: 0.95, power: 0.9, group: 0, halo: 0.34 });
  const F: Vec3 = [B + 0.16, 0, T[2] + 0.2];
  scene.put(person(kit, { coat: "white", legs: "dark", hat: "cap", hatMat: "cloth", wave: true }), F, { yaw: -0.3, size: 1.25 });
  const hand: Vec3 = [F[0] + 0.12, 0.5, F[2] + 0.1];
  const flagPart = scene.part({ pivot: hand, axis: [0, 0, 1], swing: 0.08, beats: 3, near: { reach: 0.34, at: [hand[0] + 0.1, hand[1] + 0.3, hand[2]], turn: 0.4 } });
  scene.add(pole([hand[0], hand[1] - 0.04, hand[2]], [hand[0], hand[1] + 0.5, hand[2]], 0.017), wood, { part: flagPart });
  scene.add(box(hand[0] + 0.19, hand[1] + 0.36, hand[2], 0.18, 0.13, 0.013), (x, y) => checks(x / 0.062 + 40, y / 0.062 + 40), { part: flagPart });

  // ── the stand, its rows in two groups so that they can cheer in turn ──
  const G: Vec3 = [-1.62, 0, -0.46];
  for (let i = 0; i < 3; i++) scene.add(box(G[0] - 0.27 * i, 0.09 * (i + 1), G[2], 0.135, 0.09 * (i + 1), 0.82, 0.01), (_x, _y, _z, nx, ny) => (ny > 0.5 ? { mat: wood, tone: 1.1 } : nx > 0.5 ? (i % 2 ? blue : red) : { mat: steel, tone: 0.85 }));
  const fans = [0, 1].map(() => scene.part({ pivot: G, move: [0, 0.012, 0], beats: 5, near: { reach: 0.62, at: [G[0] - 0.25, 0.6, G[2]], move: [0, 0.07, 0] } }));
  const coats = [red, blue, yellow, pink, white, orange];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) scene.put(person(kit, { coat: coats[Math.floor(shadeOf(i, row) * 6)], legs: "dark", hat: shadeOf(row, i) > 0.5 ? "cap" : "none", hatMat: coats[(i + row) % 6], wave: shadeOf(i + 3, row) > 0.45 }).add(sphere(0, 0.39, -0.02, 0.057), [kit.mat("dark"), wood, yellow][(i + row) % 3]), [G[0] - 0.27 * row, 0.18 * (row + 1), G[2] - 0.68 + i * 0.27], { yaw: Math.PI / 2 - 0.35, size: 0.92, part: fans[(i + row) % 2] });
  scene.put(kit.string([G[0] + 0.12, 0.72, G[2] - 0.9], [G[0] - 0.62, 1.0, G[2] - 0.86], 7, { sag: 0.06, flags: ["cloth", "brass", "water"] }));

  // ── the podium inside the ring ──
  for (const [x, h, m, n] of [[0, 0.24, yellow, 0], [-0.27, 0.17, steel, 1], [0.27, 0.11, orange, 2]] as const) {
    scene.add(box(T[0] + x, h / 2, T[2], 0.13, h / 2, 0.13, 0.008), (px, py, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(px - T[0] - x) < 0.028 + 0.02 * n && Math.abs(py - h / 2) < 0.035 ? white : { mat: m, tone: 1.05 }));
  }
  const stars = scene.part({ pivot: T, near: { reach: 0.36, at: [T[0], 0.42, T[2]], move: [0, 0.07, 0] } });
  for (const [x, h, coat] of [[0, 0.24, "cloth"], [-0.27, 0.17, "water"], [0.27, 0.11, "brass"]] as const) scene.put(person(kit, { coat, legs: "white", hat: "cap", hatMat: coat, wave: true }), [T[0] + x, h, T[2]], { yaw: 0.45, size: 1.0, part: stars });

  // ── the pit: a car on its jack, spare tyres and a crew of three ──
  const P: Vec3 = [-1.72, 0, 1.52];
  const pit = scene.part({ pivot: P, axis: [0, 0, 1], near: { reach: 0.4, at: [P[0], 0.16, P[2]], move: [0, 0.08, 0], stays: 0.8 } });
  scene.put(car(orange, white), P, { yaw: 1.2, size: 1.2, part: pit });
  const crews = [0, 1].map(() => scene.part({ pivot: P }));
  for (const [x, z, yaw, n] of [[-0.36, 0.02, 1.4, 0], [0.4, -0.12, -1.5, 1], [0.02, -0.34, 0.2, 0]] as const) scene.put(person(kit, { coat: "roof", legs: "dark", hat: "cap", hatMat: "white" }), [P[0] + x, 0, P[2] + z], { yaw, size: 1.05, part: crews[n] });
  const tyres = (x: number, z: number, n: number, m = 0) => { for (let i = 0; i < n; i++) scene.add(cylinder(x + 0.012 * Math.sin(i * 3 + m), 0.036 + i * 0.066, z, 0.085, 0.03, 0.02), (px, _y, pz, _nx, ny) => (ny > 0.6 && flat(px - x, pz - z) < 0.04 ? { mat: black, tone: 0.6 } : i % 2 ? { mat: white, tone: 0.95 } : { mat: black, tone: 1.5 })); };
  tyres(-2.24, 1.16, 3); tyres(-2.05, 1.12, 2, 1); tyres(2.16, 1.74, 3); tyres(1.96, 1.84, 2, 2); tyres(2.22, -0.86, 3, 1); tyres(-0.78, -1.04, 2);
  for (const [x, z] of [[-1.0, 1.24], [-1.0, 1.52], [-1.0, 1.8]] as const) scene.add(together(cone(x, 0.09, z, 0.05, 0.012, 0.08), box(x, 0.012, z, 0.07, 0.012, 0.07)), (_x, y) => (Math.abs(y - 0.1) < 0.022 ? white : orange));
  for (const [x, z, h] of [[2.18, 1.42, 0.5], [2.2, -0.5, 0.72], [-0.92, -0.86, 0.5], [-2.2, 0.72, 0.6]] as const) scene.put(kit.pine(h, h * 0.36), [x, 0, z]);

  // ── two masts with floodlights ──
  for (const [x, z, yaw] of [[-2.22, -1.12, 0.8], [2.24, -1.12, -0.7]] as const) {
    scene.add(pole([x, 0, z], [x, 1.5, z], 0.036), { mat: steel, tone: 0.9 });
    scene.put(new Thing().add(box(0, 0, 0, 0.24, 0.12, 0.035, 0.01), (X, y, _z, _nx, _ny, nz) => (nz > 0.5 && flat(fract(X / 0.16 + 0.5) - 0.5, fract(y / 0.12) - 0.5) < 0.36 ? kit.mat("lit2") : { mat: steel, tone: 0.8 })), [x, 1.56, z + 0.04], { yaw });
    scene.lamp([x * 0.86, 1.5, z + 0.34], { reach: 3.1, power: 2.0, group: 1, halo: 0.5 });
  }

  // An airship films whatever somebody points at.
  const SKY: Vec3 = [1.2, 1.62, 0.2];
  const airship = new Thing()
    .add(ellipsoid(0, 0.22, 0, 0.2, 0.2, 0.46), (x, y, z) => (z > 0.36 || z < -0.38 ? paints[1] : { mat: paints[fract((Math.atan2(y - 0.22, x) / 6.2832) * 6 + 0.25) < 0.5 ? 2 : 1], tone: 1.05 }))
    .add(together(box(0, 0.22, -0.42, 0.2, 0.014, 0.075, 0.01), box(0, 0.22, -0.42, 0.014, 0.2, 0.075, 0.01)), paints[1])
    .add(box(0, -0.035, 0.02, 0.055, 0.042, 0.13, 0.02), (_x, y, z) => (y > -0.035 && fract((z + 1) / 0.062) < 0.6 ? kit.mat("lit2") : { mat: steel, tone: 0.9 }))
    .add(tipped(cylinder(0, -0.085, 0.1, 0.028, 0.045), [0, -0.085, 0.1], [1, 0, 0], Math.PI / 2 - 0.5), black)
    .add(together(...[-1, 1].map((s) => tipped(cylinder(s * 0.1, -0.02, -0.06, 0.055, 0.01), [s * 0.1, -0.02, -0.06], [1, 0, 0], Math.PI / 2))), { mat: steel, tone: 1.2 });
  const { who: films } = comes(scene, airship, SKY, { yaw: -0.9, size: 1.15, rocks: 0.05, bobs: 0.025, beats: 6, from: [-2.1, 1.05, 0.2], to: [2.1, 2.0, 0.3], speed: 1.5, strolls: 8 });

  const dust = scene.burst({ at: [T[0] - 1.18, 0.08, T[2] - 0.6], count: 60, mat: kit.mat("smoke", { gain: 1.3 }), r: 0.06, speed: 0.6, gravity: -0.1, seconds: 1.3, spread: 0.9, way: [0, 0.4, -1], wide: 0.16 });
  const cheer = scene.burst({ at: [G[0] - 0.2, 0.95, G[2]], count: 150, mat: [red, yellow, blue, white], r: 0.032, speed: 1.35, gravity: 1.3, seconds: 2, spread: 1.0, way: [0.3, 1, 0], wide: 0.6, light: [1, 1, 0, 0.4] });
  const fizz = scene.burst({ at: [T[0] + 0.02, 0.72, T[2] + 0.08], count: 130, mat: [kit.mat("fizz", { surface: "snow", gain: 1.2, glow: 0.6, soft: true }), kit.mat("fizz gold", { surface: "light", gain: 1.1, glow: 0.6, soft: true })], r: 0.028, speed: 1.6, gravity: 2.2, seconds: 1.3, spread: 0.7, wide: 0.1, light: [1, 1, 0, 0] });
  const sparks = scene.burst({ at: [P[0] - 0.1, 0.12, P[2] + 0.2], count: 50, mat: kit.mat("spark", { surface: "light", gain: 1.3, glow: 1, soft: true }), r: 0.024, speed: 1.1, gravity: 1.6, seconds: 0.7, spread: 1.4, light: [1, 1, 0, 0] });
  scene.spot("Start the race", [T[0] - 1.18, 0.12, T[2] - 0.36], 0.4, ...racers.map((who, i) => act.spin({ who, through: T, along: [0, 1, 0] }, 7.5, 4 - i)), act.burst(dust), act.swing(flagPart, 1.6, { turn: 0.7 }));
  scene.spot("Drive through the loop", [S[0] + 0.1, 0.14, S[2]], 0.4, ...stunt, act.hop(fans[0], 0.5, 0.12, { after: out * 0.7 }), act.hop(fans[1], 0.5, 0.12, { after: out * 0.85 }));
  scene.spot("Wave the flag", [hand[0], hand[1] + 0.3, hand[2]], 0.3, act.swing(flagPart, 2.4, { turn: 0.85 }));
  scene.spot("Make the crowd cheer", [G[0] - 0.25, 0.6, G[2]], 0.6, ...[0, 0.35, 0.7, 1.05].map((t, i) => act.hop(fans[i % 2], 0.5, 0.17, { after: t })), act.burst(cheer));
  scene.spot("Open the champagne", [T[0], 0.42, T[2]], 0.34, act.burst(fizz), act.burst(fizz, 0.9), act.hop(stars, 0.45, 0.14), act.hop(stars, 0.45, 0.14, { after: 0.5 }), act.hop(stars, 0.45, 0.14, { after: 1.0 }));
  scene.spot("Change the tyres", [P[0], 0.16, P[2]], 0.4, act.go(pit, 2.4, { move: [0, 0.14, 0] }), ...[0.3, 0.6, 0.9, 1.2].map((t, i) => act.hop(crews[i % 2], 0.28, -0.05, { after: t })), act.burst(sparks, 0.7), act.burst(sparks, 1.4));
  scene.spot("Turn the airship round", { who: films, at: [SKY[0], SKY[1] + 0.2, SKY[2]] }, 0.34, act.spin({ who: films, along: [0, 1, 0] }, 2.6, 1));
  scene.spot("Switch the start lights", [(A + B) / 2, 0.86, T[2]], 0.34, act.lamps(0));
  scene.spot("Switch the floodlights", [-2.1, 1.56, -1.04], 0.34, act.lamps(1));
  return scene;
}
