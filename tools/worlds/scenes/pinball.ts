import { comes, spelt, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function pinball(): Scene {
  const scene = new Scene("pinball", "Pinball", { rock: "#544A78", grass: "#3BD59A", wall: "#F6E4C8", roof: "#FF7A3C", wood: "#5A3A66", water: "#3CC8F4", light: "#FFD24A", pine: "#231C4E", cloth: "#F03A5F", bloom: "#FF74C8", metal: "#AEB4D2", snow: "#FFF8F0" });
  scene.about = "A table with a rocket on its glass, bumpers that light up and a ball that goes round when it is launched.";
  scene.words = "arcade game retro space moon";
  scene.view = { yaw: 0.5, pitch: 0.62, distance: 15.6, target: [0, 1.16, -0.1] };
  scene.light = "night";
  scene.lampColour = "#FFC07A";
  scene.sky = skyLike("glass-night-drive", { loop: 40, stops: ["#07040F", "#120824", "#231044", "#3E1A72", "#6A34A4"] });
  const kit = new Kit(scene, 777);
  const [night, purple, red, orange, gold, blue, green, pink, white, steel] = [kit.mat("pine", { gain: 1.25, grain: 0.03 }), kit.mat("wood"), kit.mat("cloth"), kit.mat("roof"), kit.mat("brass", { gain: 1 }), kit.mat("water"), kit.mat("leaf"), kit.mat("bloom"), kit.mat("white"), kit.mat("metal", { gain: 1.25 })];
  const lamp = (name: string, surface: "light" | "cloth" | "water" | "bloom" | "grass" | "roof", group: 0 | 1 = 0) => kit.mat(name, { surface, gain: 1.25, glow: 0.92, group });
  const [onGold, onRed, onBlue, onPink, onGreen] = [lamp("on gold", "light"), lamp("on red", "cloth"), lamp("on blue", "water"), lamp("on pink", "bloom"), lamp("on green", "grass")];

  // ── the field leans: high at the back, low at the flippers ──
  const [W, D] = [1.34, 2.02];
  const LEAN = 0.24;
  const field = (z: number) => 1.12 - LEAN * z;
  const on = (x: number, z: number, up = 0): Vec3 => [x, field(z) + up, z];
  const wall = 0.15;
  const inField = (x: number, z: number) => Math.max(Math.abs(x) - W + 0.1, Math.abs(z) - D + 0.12);
  /** The field as it is painted: a planet with rings, stars, a road of arrows to the ramp, stripes at the sides. */
  const art = (x: number, z: number): Paint => {
    const planet = flat(x + 0.02, z + 0.1);
    const band = flat((x + 0.02) * 0.62 + (z + 0.1) * 0.3, (z + 0.1) * 1.5 - (x + 0.02) * 0.5);
    if (x > 0.93) return { mat: purple, tone: fract(z / 0.24) < 0.12 ? 1.6 : 0.8 };
    if (Math.abs(band - 0.62) < 0.05 && !(planet < 0.52 && z + 0.1 < (x + 0.02) * 0.35)) return gold;
    if (planet < 0.52) return { mat: fract((z + 0.4 * x + 3) / 0.22) < 0.45 ? orange : pink, tone: 1.05 - 0.35 * clamp((x + z * 0.4) + 0.2, 0, 0.8) };
    if (Math.abs(x + 0.03) < 0.09 - 0.35 * Math.abs(fract(z / 0.26) - 0.5) * 0.4 && z > 0.55 && z < 1.05 && fract(z / 0.26) < 0.6) return onGold;
    if (z > 1.08) return { mat: fract((x + z * 0.5 + 5) / 0.3) < 0.5 ? red : purple, tone: 0.9 };
    if (Math.abs(x) > 0.86) return { mat: blue, tone: fract((z + x) / 0.2) < 0.5 ? 0.9 : 0.55 };
    return noise(x * 11, 3, z * 11) > 0.62 ? white : { mat: night, tone: 0.8 + 0.3 * noise(x * 1.6, 1, z * 1.6) };
  };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z) - D, (y - field(z) - (inField(x, z) < 0 ? 0 : wall)) * 0.9, field(z) - 0.42 - y) * 0.9, [0, 1.0, 0], 2.7), (x, y, z, nx, ny, nz) => {
    if (ny > 0.6) return inField(x, z) < 0.01 ? art(x, z) : { mat: steel, tone: 1.05 };
    if (Math.abs(nx) > 0.6) { const v = (y - field(z) + 0.14) / 0.24; return Math.abs(v - 0.55 * Math.sin(z * 2.4)) < 0.2 ? gold : v > 0.55 * Math.sin(z * 2.4) ? { mat: red, tone: 1 } : { mat: night, tone: 1.1 }; }
    return nz > 0.6 ? { mat: Math.abs(x) < 0.24 && y < field(z) - 0.06 && y > field(z) - 0.32 ? steel : red, tone: Math.abs(x) < 0.24 ? (Math.abs(Math.abs(x) - 0.1) < 0.035 ? 0.35 : 0.9) : 0.95 } : { mat: night, tone: 0.8 };
  });
  for (const x of [-1, 1]) for (const z of [-1, 1]) scene.add(together(pole([x * (W - 0.13), field(z * D) - 0.4, z * (D - 0.16)], [x * (W - 0.05), -0.45, z * (D - 0.08)], 0.06, 0.04), cylinder(x * (W - 0.05), -0.46, z * (D - 0.08), 0.08, 0.025, 0.01)), { mat: steel, tone: 0.95 });

  // ── the head at the back: a rocket over a moon, the word TILT and a row of lamps ──
  const B: Vec3 = [0, field(-D) + 0.1, -D - 0.1];
  scene.add(box(0, B[1] + 0.58, B[2], W + 0.12, 0.66, 0.17, 0.03), (x, y, _z, _nx, _ny, nz) => {
    if (nz < 0.6) return { mat: red, tone: 0.95 };
    const [u, v] = [x, y - B[1] - 0.58];
    if (Math.max(Math.abs(u) - W, Math.abs(v) - 0.56) > 0) return gold;
    if (flat(u + 0.75, v + 0.05) < 0.3) return { mat: flat(u + 0.85, v - 0.03) < 0.07 || flat(u + 0.62, v + 0.13) < 0.05 ? gold : onGold, tone: 1 };
    return noise(u * 9, 1, v * 9) > 0.55 ? white : { mat: v < -0.3 + 0.1 * Math.sin(u * 5) ? purple : night, tone: 1.1 };
  });
  // The rocket comes out of its picture and flies to whoever points.
  const HOME: Vec3 = [0.32, B[1] + 0.62, B[2] + 0.26];
  const { who: rocket } = comes(
    scene,
    new Thing()
      .add(shape((x, y, z) => Math.max(flat(x, z) - 0.115 * Math.sqrt(clamp(1 - ((y - 0.02) / 0.34) ** 2, 0, 1)), -0.2 - y) * 0.7, [0, 0.05, 0], 0.36), (_x, y) => (y > 0.19 ? red : Math.abs(y + 0.08) < 0.03 ? red : white))
      .add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(Math.abs(z) - 0.02, Math.abs(x * s - 0.12) - 0.07 + Math.max(0, y + 0.14) * 0.5, Math.abs(y + 0.16) - 0.1) * 0.7, [s * 0.12, -0.16, 0], 0.16))), red)
      .add(sphere(0, 0.09, 0.105, 0.045), blue),
    HOME,
    { turns: false, rocks: 0.08, bobs: 0.03, from: [-1.5, 1.3, 0.2], to: [1.5, 3.0, 0.3], speed: 2.8, strolls: 9, beside: [0.04, 0.2, 0] }
  );
  const { cells, across } = spelt("TILT");
  for (const [i, j] of cells) scene.add(box((i - across / 2 + 0.5) * 0.085, B[1] + 1.36 + j * 0.085, B[2] + 0.02, 0.042, 0.042, 0.05), onRed, { shadow: false });
  scene.add(together(...[-0.4, 0.4].map((x) => pole([x, B[1] + 1.2, B[2]], [x, B[1] + 1.4, B[2]], 0.02))), steel);
  for (let i = 0; i < 9; i++) scene.add(sphere((i - 4) * 0.3, B[1] + 0.02, B[2] + 0.2, 0.05), [onGold, onPink, onBlue][i % 3], { shadow: false });
  scene.lamp([0, B[1] + 0.6, B[2] + 0.7], { reach: 1.7, power: 1.3, group: 0 });

  // ── bumpers: three round ones that jump, two slings above the flippers ──
  // A second ball rolls over the planet to whoever points, up and down the slope.
  const BALL = 0.13;
  const middle = on(0.16, 0.34, BALL);
  const second = scene.follower({ home: middle, front: [0, 0, 1], from: on(-0.62, 0.52, BALL), to: [0.7, field(0.52) + BALL, -0.03], slope: [0, -LEAN], speed: 2.4, strolls: 6 });
  scene.add(sphere(...middle, BALL), (x, y, z) => { const [u, v, w] = [x - middle[0], y - middle[1], z - middle[2]]; return Math.abs(u) < 0.036 ? { mat: kit.mat("chrome", { surface: "snow", gain: 1.15, glow: 0.7 }), tone: 1.1 } : Math.min(flat(v, w), Math.abs(Math.abs(u) - 0.09) + 0.02) < 0.035 ? { mat: orange, tone: 0.8 } : { mat: kit.mat("golden", { surface: "light", gain: 1.0, glow: 0.62 }), tone: 1 }; }, { part: scene.part({ pivot: middle, axis: [1, 0, 0], with: { who: second, rolls: 1 / BALL } }), shadow: false });

  const bumpers = ([[-0.5, -0.92, onPink, pink], [0.34, -1.06, onBlue, blue], [-0.06, -0.42, onGreen, green]] as const).map(([x, z, on1, rim]) => {
    const at = on(x, z);
    const part = scene.part({ pivot: at, near: { reach: 0.32, at: [x, at[1] + 0.2, z], of: [second], move: [0, 0.1, 0] } });
    scene.put(new Thing().add(cylinder(0, 0.1, 0, 0.17, 0.1, 0.02), (X, _y, Z) => ({ mat: fract((Math.atan2(Z, X) / 6.2832) * 8) < 0.5 ? white : rim, tone: 1 })), at);
    scene.put(new Thing().add(cylinder(0, 0.23, 0, 0.24, 0.035, 0.02), (X, _y, Z) => { const [r, a] = [flat(X, Z), Math.atan2(Z, X)]; return r < 0.13 - 0.05 * Math.cos(a * 5) ? on1 : r > 0.2 ? { mat: rim, tone: 0.8 } : white; }).add(ring(0, 0.19, 0, 0.225, 0.02), on1, { shadow: false }), at, { part });
    scene.lamp([at[0], at[1] + 0.42, at[2] + 0.05], { reach: 0.62, power: 0.85, group: 0, halo: 0.22 });
    return part;
  });
  for (const s of [-1, 1]) {
    const a = [on(s * 0.78 - 0.06, 0.62, 0.09), on(s * 0.78 - 0.06, 1.0, 0.09), on(s * 0.46 - 0.06, 1.2, 0.09)];
    scene.add(together(capsule(a[0], a[1], 0.045), capsule(a[1], a[2], 0.045), capsule(a[2], a[0], 0.045)), { mat: onRed, tone: 1 }, { shadow: false });
    scene.add(shape((x, y, z) => { const [u, v] = [(x + 0.06) * s, z]; return Math.max(u - 0.78, v - 1.02 - (0.78 - u) * 0.62, -(v - 0.62) + (0.78 - u) * 1.8, y - field(z) - 0.08, field(z) - y) * 0.6; }, on(s * 0.66 - 0.06, 0.94), 0.45), { mat: gold, tone: 0.9 });
  }

  // ── flippers, targets that drop, a gate that spins, a rail round the top and the lane of the ball ──
  const up: Vec3 = [0, Math.cos(LEAN), Math.sin(LEAN)];
  const flippers = [-1, 1].map((s) => {
    const at = on(s * 0.46 - 0.06, 1.44, 0.08);
    const part = scene.part({ pivot: at, axis: up, near: { reach: 0.42, at: on(-0.06, 1.5, 0.08), turn: s < 0 ? 0.75 : -0.75 } });
    scene.add(melted(0.03, cylinder(at[0], at[1], at[2], 0.075, 0.05, 0.01), capsule(at, [at[0] - s * 0.33, at[1] - 0.035, at[2] + 0.15], 0.04)), (x, _y, z) => (flat(x - at[0], z - at[2]) < 0.04 ? red : { mat: white, tone: 1.1 }), { part });
    return part;
  });
  const targets = [0, 1, 2].map((i) => {
    const at = on(-0.96 + 0.02, -0.28 + i * 0.27, 0.11);
    const part = scene.part({ pivot: at, near: { reach: 0.22, move: [0, -0.17, 0], stays: 1.2 } });
    scene.add(box(at[0], at[1], at[2], 0.03, 0.12, 0.1, 0.01), (_x, y, z) => (flat(y - at[1] - 0.02, z - at[2]) < 0.05 ? red : { mat: gold, tone: 1.1 }), { part });
    return part;
  });
  const G = on(0.62, -0.42, 0.17);
  const gate = scene.part({ pivot: G, axis: [1, 0, 0], near: { reach: 0.26, turn: 1.3 } });
  scene.add(box(G[0], G[1], G[2], 0.17, 0.12, 0.014, 0.004), (_x, y) => (y > G[1] ? onGold : { mat: red, tone: 1 }), { part: gate });
  scene.add(together(...[-1, 1].map((s) => pole([G[0] + s * 0.2, G[1] - 0.17, G[2]], [G[0] + s * 0.2, G[1] + 0.06, G[2]], 0.02))), steel);
  const rail = (points: Vec3[], lift: number, mat: number) => {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 0.016);
      for (let k = 0; k < n; k++) { const u = k / n; for (const f of [-1, 1]) scene.disc({ at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + lift, a[2] + (b[2] - a[2]) * u], faces: [0.4 * f, 1, 0.3], r: 0.019, mat, tone: 1.1 }); }
    }
  };
  const arch = Array.from({ length: 41 }, (_, i): Vec3 => { const a = (i / 40) * Math.PI; return on(-0.05 + Math.cos(a) * 1.06, -1.22 - Math.sin(a) * 0.56, 0.06); });
  rail([on(1.01, 1.5, 0.06), ...arch, on(-1.11, -0.6, 0.06)], 0, steel);
  rail(arch, 0.07, steel);
  rail([on(0.87, 1.5, 0.05), on(0.87, -0.9, 0.05)], 0, steel);

  // The ball, on its spring at the end of the lane.
  const L = on(0.98, 1.36, 0.075);
  const ball = scene.part({ pivot: L });
  scene.add(sphere(L[0], L[1] + 0.02, L[2], 0.11), (x, y, z) => ({ mat: kit.mat("chrome", { surface: "snow", gain: 1.15, glow: 0.7 }), tone: flat(x - L[0] + 0.03, z - L[2]) < 0.05 && y > L[1] ? 1.2 : 0.66 + 1.6 * Math.max(0, y - L[1]) }), { part: ball });
  const K = on(0.98, D + 0.08, -0.06);
  const plunger = scene.part({ pivot: K, near: { reach: 0.34, at: [K[0], K[1], K[2] + 0.1], move: [0, 0, 0.12] } });
  scene.add(melted(0.015, capsule([K[0], K[1] + 0.04, K[2] - 0.3], [K[0], K[1], K[2] + 0.1], 0.026), sphere(K[0], K[1], K[2] + 0.14, 0.075)), (_x, _y, z) => (z > K[2] + 0.07 ? red : steel), { part: plunger });
  scene.add(without(box(0, field(D) - 0.02, D + 0.02, W + 0.03, 0.05, 0.05, 0.01), box(K[0], field(D), D, 0.06, 0.1, 0.2)), steel);
  // Two buttons at the sides.
  for (const s of [-1, 1]) scene.add(upright(s * (W + 0.02), field(1.62) - 0.02, 1.62, 0.07, 0.025), onRed, { shadow: false });
  // A coin or two on the glass, and a paper cup on the corner.
  scene.add(tipped(cylinder(...on(-1.24, -1.5, wall + 0.02), 0.05, 0.012), on(-1.24, -1.5, wall + 0.02), [1, 0, 0], LEAN), gold);

  const spark = kit.mat("spark", { surface: "light", gain: 1.25, glow: 1, soft: true });
  const [hot, cool] = [kit.mat("spark pink", { surface: "bloom", gain: 1.2, glow: 1, soft: true }), kit.mat("spark blue", { surface: "water", gain: 1.3, glow: 1, soft: true })];
  const ringOf = (n: number, mat: number) => { const p = scene.parts[bumpers[n]].pivot; return scene.burst({ at: [p[0], p[1] + 0.22, p[2]], count: 60, mat: [mat, spark], r: 0.034, speed: 1.15, gravity: 0.6, seconds: 0.8, spread: 1.4, up: 0.35, wide: 0.12, light: [1, 1, 0, 0] }); };
  const pops = [ringOf(0, hot), ringOf(1, cool), ringOf(2, spark)];
  const win = scene.burst({ at: [0, B[1] + 1.2, B[2] + 0.35], count: 210, mat: [kit.mat("coin", { surface: "light", gain: 1.1, glow: 0.5 }), spark, hot, cool], r: 0.042, speed: 1.9, gravity: 2.6, seconds: 2, spread: 1.1, up: 0.9, way: [0, 0.6, 0.6], wide: 0.7, light: [1, 1, 0, 0] });
  const flame = scene.burst({ who: rocket, at: [HOME[0], HOME[1] - 0.26, HOME[2] + 0.04], count: 80, mat: [spark, kit.mat("fire")], r: 0.04, speed: 0.9, gravity: 0.6, seconds: 0.9, spread: 0.4, way: [0, -1, 0.2], wide: 0.05, light: [1, 1, 0, 0] });

  // Up the lane, round the top, between the bumpers and home past the flippers.
  const down = (z: number): Vec3 => [0, -LEAN * z, z];
  scene.spot("Launch the ball", [L[0], L[1] + 0.05, L[2] + 0.2], 0.4, act.go(plunger, 0.9, { move: [0, 0, 0.16] }), act.bow(ball, 3.4, down(-3.0), 0.35), act.bow(ball, 2.5, [-1.75, 0, 0], 1.05), act.bow(ball, 0.7, [0.62, 0, 0], 1.95), act.bow(ball, 0.6, [-0.5, 0, 0], 2.55), act.burst(pops[1], 1.35), act.burst(pops[0], 2.0), act.burst(pops[2], 2.7));
  scene.spot("Flip the flippers", on(-0.06, 1.5, 0.08), 0.32, act.go(flippers[0], 0.75, { turn: 0.95 }), act.go(flippers[1], 0.75, { turn: -0.95 }), act.go(flippers[0], 0.75, { turn: 0.95, after: 0.9 }), act.go(flippers[1], 0.75, { turn: -0.95, after: 0.9 }));
  scene.spot("Hit the bumpers", on(-0.1, -0.8, 0.2), 0.52, ...bumpers.flatMap((b, i) => [act.hop(b, 0.5, 0.17, { after: i * 0.22 }), act.burst(pops[i], i * 0.22)]));
  scene.spot("Knock the targets down", on(-0.92, 0, 0.12), 0.32, ...targets.map((t, i) => act.go(t, 4, { move: [0, -0.25, 0], after: i * 0.25 })));
  scene.spot("Spin the gate", G, 0.24, act.spin(gate, 2.4, 6), act.burst(pops[1], 0.2));
  scene.spot("Launch the rocket", { who: rocket, at: HOME }, 0.36, act.go({ who: rocket }, 4.2, { move: [0, 1.05, 0.1] }), act.burst(flame, 0.1), act.burst(flame, 0.55));
  scene.spot("Win the jackpot", [-0.72, B[1] + 0.62, B[2] + 0.2], 0.36, act.burst(win), act.burst(win, 0.8), act.hop({ who: rocket }, 0.6, 0.12, { after: 0.2 }));
  scene.spot("Switch the lights", [0, B[1] + 1.5, B[2]], 0.42, act.lamps(0));
  return scene;
}
