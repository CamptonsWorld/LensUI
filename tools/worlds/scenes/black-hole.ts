import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person, streak } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, together, type Vec3 } from "../shapes";

export function blackHole(): Scene {
  const scene = new Scene("black-hole", "Black hole", { rock: "#6E6A8C", grass: "#5FA86E", wall: "#F0E4D0", roof: "#D2553F", wood: "#8F6148", water: "#5AA8F0", light: "#FFC23C", pine: "#5A4A00", cloth: "#F2703A", bloom: "#C86AF0", metal: "#A8B2CC", snow: "#FFFDF6" });
  scene.about = "A ring of glowing gas around nothing at all, and a cottage whose owner fishes for stars.";
  scene.words = "space gravity galaxy universe astronauts clock";
  scene.view = { yaw: 0.3, pitch: 0.24, distance: 17, target: [0, 1.05, 0] };
  scene.light = "night";
  scene.sky = skyLike("lens-nebula", { seed: 31, stops: ["#02020A", "#0B0A24", "#241A52", "#5B2F7A", "#E08A6A"], brightness: 0.62 });
  scene.lampColour = "#FFB56A";
  const kit = new Kit(scene, 1915);
  const [black, white, steel, dark, red, gold] = [kit.mat("black"), kit.mat("white"), kit.mat("metal", { gain: 1.1 }), kit.mat("dark"), kit.mat("roof"), kit.mat("brass")];

  // ── nothing at all ──
  const O: Vec3 = [0.18, 1.22, -0.25];
  const R = 0.56;
  scene.add(sphere(...O, R), { mat: kit.mat("nothing", { surface: "pine", gain: 0, grain: 0 }), tone: 0 }, { shadow: false });

  // ── the ring: four colours, hot inside, in arms that wind ──
  const LEAN = 0.2;
  const axis: Vec3 = [Math.sin(LEAN) * 0.8, Math.cos(LEAN), Math.sin(LEAN) * 0.35];
  const heat = [kit.mat("white heat", { surface: "snow", gain: 1.15, glow: 1, soft: true }), kit.mat("gold heat", { surface: "light", gain: 0.86, glow: 1, soft: true }), kit.mat("orange heat", { surface: "cloth", gain: 0.78, glow: 1, soft: true }), kit.mat("violet heat", { surface: "bloom", gain: 0.6, glow: 1, soft: true })];
  const tilt = (x: number, z: number): Vec3 => { const up = -(axis[0] * x + axis[2] * z) / axis[1]; return [O[0] + x, O[1] + up, O[2] + z]; };
  const inner = scene.part({ pivot: O, axis, turns: 4 });
  const outer = scene.part({ pivot: O, axis, turns: 2 });
  for (let i = 0; i < 9000; i++) {
    const u = Math.pow(kit.rnd(), 0.8);
    const r = mix(0.76, 1.72, u);
    const a = kit.rnd() * Math.PI * 2;
    const arm = 0.5 + 0.5 * Math.sin(a * 2 - Math.log(r) * 9 + 0.6 * noise(Math.cos(a) * 3, r * 4, Math.sin(a) * 3));
    if (kit.rnd() > 0.34 + 0.66 * arm - 0.35 * u) continue;
    const h = u * 3.9 + 0.7 * (kit.rnd() - 0.5) - 0.45 * arm + 0.25;
    const at = tilt(Math.cos(a) * r, Math.sin(a) * r);
    scene.disc({ at: [at[0], at[1] + (kit.rnd() - 0.5) * 0.03, at[2]], faces: axis, r: 0.03 + 0.014 * kit.rnd(), mat: heat[clamp(Math.floor(h), 0, 3)], moves: DISC.part + (r < 1.12 ? inner : outer), tone: 0.8 + 0.4 * arm, light: [1, 1, 0, 0] });
  }
  // Light from behind bends over the top and round below: a thin circle that always faces the eye.
  const facing = (a: number, r: number): Vec3 => { const [c, s] = [Math.cos(a) * r, Math.sin(a) * r]; const p = scene.view.pitch; return [O[0] + Math.cos(0.3) * c - Math.sin(0.3) * Math.sin(p) * s, O[1] + Math.cos(p) * s, O[2] - Math.sin(0.3) * c - Math.cos(0.3) * Math.sin(p) * s]; };
  const toEye: Vec3 = [Math.sin(0.3) * Math.cos(0.24), Math.sin(0.24), Math.cos(0.3) * Math.cos(0.24)];
  for (let i = 0; i < 1500; i++) {
    const a = kit.rnd() * Math.PI * 2;
    const over = Math.max(0, Math.sin(a));
    const r = R + 0.045 + (0.05 + 0.13 * over) * Math.pow(kit.rnd(), 1.4);
    scene.disc({ at: facing(a, r), faces: toEye, r: 0.026, mat: heat[r - R < 0.09 ? 0 : r - R < 0.16 ? 1 : 2], light: [1, 1, 0, 0] });
  }
  for (const [a, power] of [[0, 1], [Math.PI, 1], [Math.PI / 2, 1.1]] as const) scene.lamp(tilt(Math.cos(a) * 1.15, Math.sin(a) * 1.15), { reach: 2.1, power: power * 0.6, halo: 0 });
  const jet = kit.mat("jet", { surface: "water", gain: 1.2, glow: 1, soft: true });
  const jets = [1, -1].map((s) => burstOf(scene, { speed: 0.8, gravity: 0, seconds: 3.4 }, Array.from({ length: 520 }, (_, i) => {
    const u = i / 520;
    const w = 0.03 + 0.12 * u;
    const [x, z] = [(kit.rnd() - 0.5) * 2 * w, (kit.rnd() - 0.5) * 2 * w];
    const far = R * 0.6 + u * 1.15;
    return { at: [O[0] + axis[0] * s * far + x, O[1] + axis[1] * s * far, O[2] + axis[2] * s * far + z] as Vec3, faces: axis.map((v) => v * s) as Vec3, r: 0.045 * (1 - 0.4 * u), mat: i % 3 ? jet : heat[0], start: u, light: [1, 1, 0, 0] as [number, number, number, number] };
  })));

  // ── a small rock with a cottage, a garden and a fence ──
  const H: Vec3 = [-1.62, 0.2, 0.85];
  const top = (x: number, z: number) => H[1] + 0.02 * noise(x * 3, 1, z * 3) - 0.24 * Math.pow(flat(x - H[0], z - H[2]) / 0.8, 3);
  scene.add(shape((x, y, z) => { const [u, w] = [x - H[0], z - H[2]]; const r = flat(u, w); return Math.max(y - top(x, z), r - 0.82 + 0.1 * noise(u * 3, y * 3, w * 3), -(y - H[1] + 0.86 * Math.sqrt(Math.max(0, 1 - Math.pow(r / 0.86, 2))) * (0.75 + 0.3 * noise(u * 2.4, 2, w * 2.4)))) * 0.5; }, [H[0], H[1] - 0.35, H[2]], 1.05), (x, y, z, _nx, ny) => (ny > 0.35 && y > H[1] - 0.3 ? { mat: kit.mat("grass"), tone: 0.95 + 0.2 * noise(x * 7, 1, z * 7) } : { mat: kit.mat("rock"), tone: 0.8 + 0.3 * noise(x * 4, y * 5, z * 4) }));
  const home: Vec3 = [H[0] - 0.24, top(H[0] - 0.24, H[2] - 0.16) - 0.02, H[2] - 0.16];
  scene.put(kit.house({ w: 0.25, d: 0.2, h: 0.32, roof: 0.27, eave: 0.06, walls: "plaster", door: 0.07, windows: [["front", 0.13, 0.19, 0.04, 0.045], ["right", 0, 0.19, 0.045, 0.045]], chimney: { x: 0.1, z: -0.04, smoke: true } }), home, { yaw: 0.35 });
  scene.lamp([home[0] + 0.12, home[1] + 0.2, home[2] + 0.36], { reach: 0.7, power: 0.32, halo: 0.3 });
  scene.put(kit.tree(0.62, 0.2, { mat: "bloom" }), [H[0] - 0.55, top(H[0] - 0.55, H[2] + 0.12) - 0.02, H[2] + 0.12]);
  scene.put(kit.lampPost(0.42, { power: 0.35, reach: 0.7 }), [H[0] + 0.12, top(H[0] + 0.12, H[2] + 0.42) - 0.01, H[2] + 0.42]);
  // Whoever lives there sits on the edge with a rod, and a star on the line.
  const seat: Vec3 = [H[0] + 0.6, top(H[0] + 0.6, H[2] + 0.02) - 0.02, H[2] + 0.02];
  scene.put(person(kit, { coat: "brass", legs: "dark", hat: "straw", hatMat: "wood", sits: true }), seat, { yaw: 1.25, size: 1.15 });
  const line = scene.part({ pivot: [seat[0] + 0.05, seat[1] + 0.2, seat[2] + 0.03], axis: [0, 0, 1], swing: 0.03, beats: 2 });
  const end: Vec3 = [seat[0] + 0.62, seat[1] + 0.52, seat[2] + 0.14];
  scene.add(pole([seat[0] + 0.1, seat[1] + 0.2, seat[2] + 0.05], end, 0.016, 0.01), gold, { part: line });
  scene.add(pole(end, [end[0] + 0.02, end[1] - 0.72, end[2]], 0.007), white, { part: line, shadow: false });
  const starShape = (x: number, y: number, z: number, r: number) => shape((X, Y, Z) => { const [u, v] = [X - x, Y - y]; const a = Math.atan2(u, v); const k = Math.cos((((a * 5) / 6.2832 + 100.5) % 1) * 1.2566 - 0.6283); return Math.max((flat(u, v) - (r * 0.52) / Math.max(0.25, 1.62 - k * 1.1)) * 0.6, Math.abs(Z - z) - r * 0.22); }, [x, y, z], r * 1.2);
  const glow = kit.mat("star", { surface: "light", gain: 1.05, glow: 0.9, grain: 0.04 });
  const caught = scene.part({ pivot: [end[0] + 0.02, end[1] - 0.8, end[2]], swing: 0.5, beats: 3 });
  scene.add(starShape(end[0] + 0.02, end[1] - 0.82, end[2], 0.13), glow, { part: caught, shadow: false });
  scene.lamp([end[0] + 0.02, end[1] - 0.8, end[2] + 0.1], { reach: 0.6, power: 0.5, group: 1, halo: 0.35, part: caught });
  const joy = scene.burst({ at: [end[0], end[1] - 0.2, end[2]], count: 70, mat: [glow, white], r: 0.026, speed: 0.9, gravity: 0.5, seconds: 1.6, ball: true, wide: 0.05, light: [1, 1, 0, 0] });

  // ── a planet with a ring that comes too close, a ship, and somebody on a rope ──
  const N: Vec3 = [1.78, 2.12, 0.1];
  const morsel = scene.part({ pivot: N, axis: [0.2, 1, 0.1], swing: 0.1, beats: 1 });
  scene.add(sphere(...N, 0.21), (x, y, z) => { const v = y - N[1] + 0.25 * (x - N[0]); const b = fract(v / 0.12 + 0.12 * noise(x * 8, y * 8, z * 8)); return b < 0.35 ? kit.mat("water") : b < 0.55 ? white : kit.mat("bloom"); }, { part: morsel });
  scene.add(shape((x, y, z) => { const [u, v, w] = [x - N[0], y - N[1], z - N[2]]; const up = v + 0.3 * u - 0.12 * w; const r = flat(u, w); return Math.max(Math.abs(up) - 0.013, Math.abs(r - 0.34) - 0.055) * 0.8; }, N, 0.46), gold, { part: morsel });
  const S: Vec3 = [1.5, 0.5, 1.15];
  const ship = scene.part({ pivot: O, axis: [-0.12, 1, 0.1] });
  const angle = Math.atan2(S[0] - O[0], S[2] - O[2]);
  scene.put(
    new Thing()
      .add(melted(0.03, capsule([0, 0, -0.2], [0, 0, 0.2], 0.105), ellipsoid(0, 0.09, 0.08, 0.07, 0.08, 0.12)), (_x, y, z) => (y > 0.06 && z > 0.02 ? kit.mat("water") : Math.abs(z + 0.02) < 0.035 ? red : white))
      .add(together(box(0, 0, -0.16, 0.24, 0.016, 0.075, 0.01), box(0, 0.12, -0.2, 0.014, 0.1, 0.06, 0.008)), red)
      .add(together(...[-1, 1].map((s) => pole([s * 0.075, 0, -0.36], [s * 0.075, 0, -0.24], 0.06, 0.035))), steel),
    S,
    { yaw: angle + Math.PI / 2, size: 1.2, part: ship }
  );
  const T: Vec3 = [1.12, -0.12, 0.95];
  const drifter = scene.part({ pivot: T, axis: [0.3, 0.2, 1], swing: 0.16, move: [0.03, 0.05, 0], beats: 1 });
  scene.put(
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.02, 0, 0.09, 0.115, 0.075), box(0, 0.03, -0.08, 0.075, 0.09, 0.04, 0.02)), (_x, y, z) => (z < -0.075 ? steel : Math.abs(y - 0.0) < 0.02 && z > 0.03 ? kit.mat("cloth") : white))
      .add(together(capsule([-0.075, 0.07, 0], [-0.17, 0.16, 0.04], 0.034), capsule([0.075, 0.07, 0], [0.18, 0.02, 0.05], 0.034), capsule([-0.04, -0.08, 0], [-0.08, -0.22, 0.03], 0.038), capsule([0.04, -0.08, 0], [0.09, -0.2, -0.03], 0.038)), white)
      .add(sphere(0, 0.19, 0.005, 0.088), (_x, y, z) => (z > 0.02 && y > 0.14 ? (y > 0.215 ? kit.mat("water") : dark) : white)),
    T,
    { yaw: 0.35, size: 1.15, part: drifter }
  );
  const rope = 22;
  for (let i = 0; i <= rope; i++) { const u = i / rope; scene.disc({ at: [mix(T[0], S[0], u) - 0.1 * Math.sin(u * 3.14), mix(T[1], S[1], u) + 0.09 * Math.sin(u * 9.4), mix(T[2], S[2], u)], faces: [0.2, 0.2, 1], r: 0.015, mat: white }); }

  // ── a pocket watch that shows the right time, for as long as it can ──
  const W: Vec3 = [-0.62, 2.32, 0.35];
  scene.add(shape((x, y, z) => Math.max(flat(x - W[0], y - W[1]) - 0.36, Math.abs(z - W[2] + 0.02) - 0.045), W, 0.4), (x, y, _z, _nx, _ny, nz) => { const r = flat(x - W[0], y - W[1]); if (nz < 0.5 || r > 0.3) return gold; const a = Math.atan2(x - W[0], y - W[1]); const hour = Math.abs(fract((a / 6.2832) * 12 + 0.5) - 0.5) * 0.5236 * r; return r > 0.225 && r < 0.275 && hour < 0.02 ? black : white; });
  scene.add(together(ring(W[0], W[1] + 0.43, W[2] - 0.02, 0.05, 0.016), box(W[0], W[1] + 0.38, W[2] - 0.02, 0.03, 0.03, 0.025, 0.01)), gold);
  const hands = [
    [scene.part({ pivot: W, axis: [0, 0, 1], hand: "hour" }), 0.13, 0.02],
    [scene.part({ pivot: W, axis: [0, 0, 1], hand: "minute" }), 0.24, 0.012],
  ] as const;
  for (const [part, long, wide] of hands) scene.add(capsule([W[0], W[1] - 0.02, W[2] + 0.045], [W[0], W[1] + long, W[2] + 0.045], wide), black, { part, shadow: false });

  // ── rocks and dust on their way in ──
  for (let i = 0; i < 14; i++) {
    const a = 0.6 + i * 1.7;
    const r = 1.95 + 0.4 * kit.rnd();
    const at = tilt(Math.cos(a) * r, Math.sin(a) * r);
    if (flat(at[0] - H[0], at[2] - H[2]) < 1 || flat(at[0] - N[0], at[2] - N[2]) < 0.5) continue;
    scene.put(kit.boulder(0.05 + 0.06 * kit.rnd(), i), at, { yaw: i, part: outer });
  }
  for (let i = 0; i < 90; i++) scene.disc({ at: [kit.between(-2.7, 2.7), kit.between(-0.4, 3.1), kit.between(-1.9, -1.2)], faces: [0.3, 0.2, 1], r: 0.014 + 0.012 * kit.rnd(), mat: white, moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  // ── what a touch does ──
  const gulp = scene.burst({ at: O, count: 190, mat: heat, r: 0.045, speed: 2.1, gravity: 0, seconds: 1.7, ball: true, wide: 0.3, light: [1, 1, 0, 0] });
  const falling = streak(scene, [2.3, 3.0, 0.9], [O[0] + 0.1, O[1] + 0.2, O[2] + 0.62], [heat[0], jet], { seconds: 2.2, count: 150, r: 0.075 });
  const into = (from: Vec3): Vec3 => [O[0] - from[0], O[1] - from[1], O[2] - from[2]];
  scene.spot("Reel in a star", [end[0], end[1] - 0.78, end[2]], 0.24, act.go(caught, 3.6, { move: [-0.4, 0.62, -0.06] }), act.swing(line, 1.4, { turn: 0.22 }), act.burst(joy, 1.2));
  scene.spot("Wind the watch forward", W, 0.34, act.spin(hands[0][0], 4, -1), act.spin(hands[1][0], 4, -12));
  scene.spot("Pull the astronaut in", T, 0.26, act.go(drifter, 5, { move: [0.3, 0.42, 0.24], turn: 0.9 }));
  scene.spot("Send the ship round", S, 0.34, act.spin(ship, 7.5, 1, { move: [0, 0.3, 0] }));
  scene.spot("Switch the cottage's lights", [home[0] + 0.05, home[1] + 0.25, home[2] + 0.2], 0.36, act.lamps(0));
  scene.spot("Feed the hole a planet", N, 0.4, act.go(morsel, 6.5, { move: into(N), turn: 9 }), act.burst(gulp, 2.15), act.burst(jets[0], 2.5), act.burst(jets[1], 2.5));
  scene.spot("Drop a star in the hole", [1.2, 2.2, -0.2], 0.3, act.burst(falling), act.burst(gulp, 1.1));
  scene.spot("Fire the jets", O, 0.52, act.burst(jets[0]), act.burst(jets[1]), act.burst(jets[0], 1.5), act.burst(jets[1], 1.5));
  scene.spot("Spin the ring faster", tilt(-1.1, 0.5), 0.7, act.spin(inner, 3.4, 3), act.spin(outer, 3.8, 2));
  return scene;
}
