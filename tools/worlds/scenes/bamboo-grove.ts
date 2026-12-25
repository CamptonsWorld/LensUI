import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function bambooGrove(): Scene {
  const scene = new Scene("bamboo-grove", "Bamboo grove", { rock: "#7E8C82", grass: "#A9D070", wall: "#F1EBD8", roof: "#35564A", wood: "#8E6A40", water: "#6FB7B4", light: "#FFCF6E", pine: "#74BE6E", cloth: "#D8503A", bloom: "#F2B7B2", metal: "#C79A45", snow: "#FBFDF6" });
  scene.about = "Pandas who eat, sleep and roll in the mist, beside a stream with a stone bridge.";
  scene.words = "china chinese japan forest green bird animals calm";
  scene.view = { yaw: -0.3, pitch: 0.28, distance: 17, target: [0, 1.0, 0] };
  scene.light = "day";
  scene.key = [0.42, 0.66, 0.6];
  scene.lampColour = "#FFC46A";
  scene.sky = skyLike("soft-ink-drift", { loop: 40, stops: ["#86B39A", "#A0C6AC", "#BCD9BF", "#D6E9D0", "#EDF6E2"], params: { a: 0.5 } });
  const kit = new Kit(scene, 888);
  const [grass, stone, white, black, wood, green, red, gold, leaf, sand] = [kit.mat("grass"), kit.mat("stone", { gain: 1.15 }), kit.mat("fur", { surface: "snow", gain: 1, glow: 0.3, grain: 0.08 }), kit.mat("coal", { surface: "rock", gain: 0.36 }), kit.mat("wood"), kit.mat("cane", { surface: "pine", gain: 1.25 }), kit.mat("cloth"), kit.mat("gold", { surface: "metal", gain: 1, glow: 0.2 }), kit.mat("blade", { surface: "grass", gain: 1.12 }), kit.mat("sand")];

  // ── the ground, with a stream that crosses it and falls off the edge ──
  const middle = (x: number) => 0.62 + 0.42 * Math.sin(x * 0.95 + 0.5);
  const stream = (x: number, z: number) => Math.abs(z - middle(x)) - 0.27 - 0.05 * Math.sin(x * 4);
  const hill = (x: number, z: number) => 0.1 * noise(x * 0.9, 1, z * 0.9) + 0.34 * Math.exp(-Math.pow(flat(x + 1.5, z + 1.3) / 1.1, 2)) - 0.2 * clamp(-stream(x, z) / 0.16, 0, 1);
  const path = (x: number, z: number) => Math.abs(x - 0.72 - 0.3 * Math.sin(z * 1.5)) - 0.19;
  const { ground, edge } = kit.island({ r: 2.95, seed: 12, hill, deep: 1.5, hang: false, paint: (x, z) => (stream(x, z) < 0.07 ? { mat: stream(x, z) < 0 ? sand : stone, tone: 0.95 } : path(x, z) < 0 ? { mat: sand, tone: 0.9 + 0.12 * noise(x * 8, 1, z * 8) } : { mat: grass, tone: 0.92 + 0.16 * noise(x * 3, 1, z * 3) }) });
  const on = (x: number, z: number, y = 0): Vec3 => [x, ground(x, z) + y, z];
  const LEVEL = -0.06;
  kit.pool((x, z) => Math.max(stream(x, z), flat(x, z) - edge(x, z) + 0.03), LEVEL, [0, 0.6], 3.1);
  scene.air.fall = [0.14, 1.5, 9];
  let brink = -1.5;
  while (flat(brink, middle(brink)) < edge(brink, middle(brink))) brink -= 0.01;
  for (let i = 0; i < 300; i++) scene.disc({ at: [brink + kit.between(-0.05, 0.04), LEVEL + 0.02, middle(brink) + kit.between(-0.24, 0.24)], faces: [-0.4, 0.2, 1], r: kit.between(0.02, 0.034), mat: kit.mat(i % 3 ? "foam" : "splash"), moves: DISC.fall, start: kit.rnd() });

  // ── bamboo: thick canes with knots, in three clumps that sway apart ──
  const clumps = [scene.part({ pivot: [-1.6, 0, -1.3], axis: [0.3, 0, 1], swing: 0.014, beats: 2 }), scene.part({ pivot: [0.2, 0, -1.8], axis: [0.3, 0, 1], swing: 0.016, beats: 2, start: 0.3 }), scene.part({ pivot: [1.8, 0, -1.2], axis: [0.3, 0, 1], swing: 0.014, beats: 2, start: 0.6 })];
  const cane = (h: number, r: number, bend: number): Thing => {
    const t = new Thing();
    const at = (u: number): Vec3 => [bend * u * u, h * u, bend * 0.3 * u * u];
    const n = Math.round(h / 0.28);
    for (let i = 0; i < n; i++) t.add(pole(at(i / n), at((i + 1) / n), r, r * 0.96), (_x, y) => { const k = fract((y / h) * n); return { mat: green, tone: k < 0.12 ? 1.45 : k > 0.9 ? 0.66 : 1.02 }; });
    for (let i = 0; i < Math.round(h * 46); i++) {
      const u = kit.between(0.42, 1.02);
      const p = at(u);
      const a = kit.rnd() * 6.2832;
      const out = kit.between(0.05, 0.34) * (1.2 - u * 0.6);
      const goes: Vec3 = [Math.cos(a) * 0.5, 0.75, Math.sin(a) * 0.5 + 0.3];
      for (let k = 0; k < 3; k++) t.disc({ at: [p[0] + Math.cos(a) * (out + k * 0.036), p[1] - k * 0.028 + 0.05, p[2] + Math.sin(a) * (out + k * 0.036)], faces: goes, r: 0.042 - k * 0.008, mat: i % 4 ? leaf : green, moves: DISC.sway, tone: kit.between(0.8, 1.2) });
    }
    return t;
  };
  const canes: [number, number, number, number, number][] = [[-2.15, -0.75, 2.3, -0.16, 0], [-1.75, -1.35, 2.9, -0.1, 0], [-1.35, -1.6, 2.6, 0.08, 0], [-1.05, -1.2, 2.2, 0.14, 0], [-1.5, -0.85, 2.5, -0.12, 0], [-0.45, -2.0, 2.8, -0.1, 1], [-0.05, -1.7, 2.5, 0.04, 1], [0.3, -2.1, 3.0, 0.1, 1], [0.05, -2.35, 2.7, -0.06, 1], [1.4, -1.5, 2.7, -0.08, 2], [1.75, -1.05, 2.4, 0.16, 2], [1.95, -1.55, 2.95, 0.12, 2], [2.3, -0.85, 2.1, 0.2, 2]];
  for (const [x, z, h, bend, part] of canes) scene.put(cane(h, 0.062, bend), on(x, z, -0.05), { part: clumps[part] });
  const rustle = scene.burst({ at: [-1.5, 1.7, -1.1], count: 110, mat: [leaf, green, kit.mat("glow")], r: 0.04, speed: 0.6, gravity: 0.55, seconds: 3, spread: 1.7, wide: 0.65 });

  // ── pandas ──
  const panda = (o: { sits?: boolean; back?: boolean } = {}): Thing => {
    const t = new Thing();
    t.add(melted(0.05, ellipsoid(0, 0.2, 0, 0.19, 0.2, 0.17), ellipsoid(0, 0.32, 0.01, 0.15, 0.09, 0.13)), (_x, y) => (y > 0.27 && y < 0.38 ? black : white));
    t.add(ellipsoid(0, 0.48, 0.035, 0.148, 0.125, 0.13), white);
    t.add(together(sphere(-0.115, 0.585, 0, 0.05), sphere(0.115, 0.585, 0, 0.05)), black);
    t.add(together(ellipsoid(-0.06, 0.49, 0.135, 0.038, 0.046, 0.028), ellipsoid(0.06, 0.49, 0.135, 0.038, 0.046, 0.028), ellipsoid(0, 0.45, 0.165, 0.026, 0.018, 0.016)), black, { shadow: false });
    t.add(together(sphere(-0.055, 0.5, 0.163, 0.011), sphere(0.055, 0.5, 0.163, 0.011)), white, { shadow: false });
    if (o.sits) t.add(together(capsule([-0.12, 0.07, 0.06], [-0.15, 0.06, 0.23], 0.06), capsule([0.12, 0.07, 0.06], [0.15, 0.06, 0.23], 0.06)), black);
    else t.add(together(ellipsoid(-0.1, 0.045, 0.05, 0.07, 0.055, 0.1), ellipsoid(0.1, 0.045, 0.05, 0.07, 0.055, 0.1)), black);
    return t;
  };
  // One eats, and holds its breakfast in both arms.
  const E: Vec3 = on(-1.12, 0.12);
  const eater = scene.part({ pivot: [E[0], E[1] + 0.05, E[2]] });
  scene.put(panda({ sits: true }).add(together(capsule([-0.14, 0.33, 0.04], [-0.03, 0.25, 0.2], 0.05), capsule([0.14, 0.33, 0.04], [0.07, 0.32, 0.2], 0.05)), black), E, { yaw: -0.15, size: 1.15, part: eater });
  const snack = scene.part({ pivot: [E[0] + 0.02, E[1] + 0.34, E[2] + 0.24], axis: [0, 0, 1], near: { reach: 0.36, move: [0, 0.05, 0.01], turn: 0.4 } });
  scene.put(new Thing().add(capsule([-0.09, 0.18, 0.23], [0.16, 0.42, 0.2], 0.024), (x) => ({ mat: green, tone: fract((x + 2) / 0.07) < 0.2 ? 1.5 : 1.1 })).add(together(ellipsoid(0.19, 0.46, 0.2, 0.06, 0.02, 0.03), ellipsoid(0.14, 0.48, 0.21, 0.03, 0.055, 0.02)), leaf), E, { yaw: -0.15, size: 1.15, part: snack });
  const crumbs = scene.burst({ at: [E[0] + 0.02, E[1] + 0.48, E[2] + 0.26], count: 36, mat: [leaf, green], r: 0.03, speed: 0.75, gravity: 1.6, seconds: 1.3, spread: 0.9, wide: 0.05 });
  // One rolls down the slope and climbs back up.
  const R: Vec3 = on(-1.98, 0.42);
  const roller = scene.part({ pivot: [R[0], R[1] + 0.27, R[2]], axis: [0, 0, 1], near: { reach: 0.36, turn: -1.1, move: [0.13, -0.01, 0.09], stays: 0.5 } });
  scene.put(panda().add(together(capsule([-0.15, 0.33, 0.02], [-0.2, 0.2, 0.08], 0.05), capsule([0.15, 0.33, 0.02], [0.22, 0.42, 0.06], 0.05)), black), R, { yaw: 0.25, size: 0.9, part: roller });
  // One sleeps with its belly up, on a warm stone.
  const S: Vec3 = on(1.72, -0.12);
  scene.add(ellipsoid(S[0], S[1] + 0.02, S[2], 0.5, 0.17, 0.34), (x, y, z, _nx, ny) => ({ mat: ny > 0.86 && noise(x * 5, 1, z * 5) > 0.2 ? grass : stone, tone: 0.95 + 0.15 * noise(x * 4, y * 4, z * 4) }));
  const sleeper = scene.part({ pivot: [S[0], S[1] + 0.3, S[2]], axis: [0, 0, 1], swing: 0.03, beats: 3 });
  scene.put(new Thing().add(melted(0.05, ellipsoid(0, 0.15, 0, 0.27, 0.15, 0.17)), (x) => (x < -0.08 && x > -0.2 ? black : white)).add(ellipsoid(-0.33, 0.16, 0.02, 0.13, 0.125, 0.14), white).add(together(sphere(-0.4, 0.27, -0.06, 0.045), sphere(-0.4, 0.21, 0.13, 0.045), ellipsoid(-0.36, 0.265, 0.045, 0.026, 0.018, 0.04), ellipsoid(-0.35, 0.22, 0.13, 0.026, 0.03, 0.02), capsule([0.2, 0.17, 0.1], [0.36, 0.24, 0.14], 0.055), capsule([0.2, 0.17, -0.08], [0.36, 0.22, -0.12], 0.055), capsule([-0.12, 0.24, 0.1], [-0.02, 0.32, 0.08], 0.045)), black), [S[0], S[1] + 0.16, S[2]], { yaw: 0.25, part: sleeper });
  const Z = ["11111", "00010", "00100", "01000", "11111"];
  const snore = burstOf(scene, { speed: 0.03, gravity: -0.16, seconds: 3.4 }, [0, 1, 2].flatMap((n) => { const s = 0.034 + n * 0.008; return Z.flatMap((line, j) => [...line].flatMap((c, i) => (c === "1" ? [{ at: [S[0] - 0.42 + n * 0.25 + i * s * 1.25, S[1] + 0.56 + n * 0.24 + (4 - j) * s * 1.25, S[2] + 0.1] as Vec3, faces: [-0.3, 0, 1] as Vec3, r: s * 0.86, mat: white, start: n * 0.45, light: [1, 1, 0, 0] as [number, number, number, number] }] : []))); }));

  // ── a gong in a red frame ──
  const G: Vec3 = on(-0.18, -0.72);
  scene.add(together(...[-0.42, 0.42].map((x) => pole([G[0] + x, G[1] - 0.05, G[2]], [G[0] + x, G[1] + 1.08, G[2]], 0.045)), capsule([G[0] - 0.56, G[1] + 1.1, G[2]], [G[0] + 0.56, G[1] + 1.1, G[2]], 0.05), capsule([G[0] - 0.42, G[1] + 0.12, G[2]], [G[0] + 0.42, G[1] + 0.12, G[2]], 0.034)), red);
  const gong = scene.part({ pivot: [G[0], G[1] + 1.08, G[2]], axis: [1, 0, 0] });
  scene.add(tipped(cylinder(G[0], G[1] + 0.62, G[2], 0.31, 0.03, 0.012), [G[0], G[1] + 0.62, G[2]], [1, 0, 0], Math.PI / 2), (x, y) => { const r = flat(x - G[0], y - G[1] - 0.62); return { mat: gold, tone: r < 0.09 ? 1.3 : Math.abs(r - 0.25) < 0.022 ? 0.65 : 1 }; }, { part: gong });
  scene.add(together(pole([G[0] - 0.14, G[1] + 0.88, G[2]], [G[0] - 0.14, G[1] + 1.08, G[2]], 0.01), pole([G[0] + 0.14, G[1] + 0.88, G[2]], [G[0] + 0.14, G[1] + 1.08, G[2]], 0.01)), wood, { part: gong });
  const boom = burstOf(scene, { speed: 0.85, gravity: 0, seconds: 1.7 }, [0, 1, 2].flatMap((k) => Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 2; return { at: [G[0] + Math.cos(a) * 0.34, G[1] + 0.62 + Math.sin(a) * 0.34, G[2] + 0.08] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.024, mat: kit.mat("glow"), start: k * 0.48, light: [1, 1, 0, 0] as [number, number, number, number] }; })));
  const monk = scene.part({ pivot: on(-0.72, -0.5), axis: [0, 1, 0] });
  scene.put(person(kit, { coat: kit.mat("robe", { surface: "light", gain: 0.72 }), legs: "wood", hat: "straw", hatMat: "sand", wave: true }).add(capsule([0.13, 0.4, 0.02], [0.2, 0.46, 0.2], 0.012), wood).add(sphere(0.21, 0.47, 0.23, 0.04), red), on(-0.72, -0.5), { yaw: 0.9, size: 1.15, part: monk, looks: 0.5 });

  // ── a stone bridge, a stone lantern, a crane in the water ──
  const B: Vec3 = [0.72 + 0.3 * Math.sin(1.4), 0, middle(1.0)];
  scene.add(without(shape((x, y, z) => { const v = (z - B[2]) / 0.58; return Math.max(Math.abs(v) - 1, Math.abs(x - B[0]) - 0.24, y - 0.34 * (1 - v * v) - 0.06, -y - 0.12) * 0.7; }, [B[0], 0.12, B[2]], 0.72), tipped(cylinder(B[0], -0.08, B[2], 0.27, 0.6), [B[0], -0.08, B[2]], [0, 0, 1], Math.PI / 2)), (x, y, z, _nx, ny) => ({ mat: stone, tone: ny > 0.6 ? 1.15 : fract(Math.atan2(y + 0.08, z - B[2]) / 0.3) < 0.14 ? 0.66 : 0.95 + 0.1 * noise(x * 6, y * 6, z * 6) }));
  const L: Vec3 = on(2.28, 0.42);
  scene.put(new Thing().add(together(cylinder(0, 0.04, 0, 0.14, 0.05, 0.02), pole([0, 0.05, 0], [0, 0.36, 0], 0.055, 0.045), cylinder(0, 0.4, 0, 0.13, 0.035, 0.02)), stone).add(box(0, 0.52, 0, 0.085, 0.085, 0.085, 0.01), (x, y, z) => (Math.abs(y - 0.52) < 0.05 && (Math.abs(x) < 0.045 || Math.abs(z) < 0.045) ? kit.mat("lit") : stone)).add(shape((x, y, z) => { const r = flat(x, z); return Math.max(y - 0.8 + r * 0.95, 0.61 - y, r - 0.21) * 0.7; }, [0, 0.68, 0], 0.24), stone).add(sphere(0, 0.81, 0, 0.034), stone), L);
  scene.lamp([L[0], L[1] + 0.52, L[2] + 0.12], { reach: 0.9, power: 0.8, halo: 0.4 });
  const H: Vec3 = [-0.42, LEVEL - 0.02, middle(-0.42) + 0.02];
  const neck = [[0.12, 0.5], [0.17, 0.62], [0.13, 0.75], [0.19, 0.85]] as const;
  const stands = new Thing().with(new Thing().add(melted(0.03, ellipsoid(0, 0.42, 0, 0.17, 0.085, 0.085), ...neck.slice(1).map(([x, y], i) => capsule([neck[i][0], neck[i][1], 0], [x, y, 0], 0.028)), sphere(0.2, 0.86, 0, 0.042)), white).add(together(ellipsoid(-0.19, 0.4, 0, 0.09, 0.045, 0.05), capsule([0.12, 0.72, 0], [0.16, 0.8, 0], 0.03)), black).add(sphere(0.19, 0.9, 0, 0.028), red).add(pole([0.23, 0.85, 0], [0.38, 0.81, 0], 0.016, 0.006), gold).add(together(pole([0.02, 0.36, 0.02], [0.02, -0.02, 0.02], 0.011), pole([-0.02, 0.36, -0.02], [0.07, 0.2, -0.03], 0.011)), black), [0, 0, 0], -Math.PI / 2);
  // It takes off when somebody points, and comes back to the stream.
  const crane = flies(scene, birdOf(kit, { coat: white, wing: white, tips: black, head: red, beak: gold, bill: "long", neck: 1, legs: black, span: 1.3 }), H, { yaw: 1.92, size: 1.1, flaps: 0.42, beats: 18, rest: stands, from: [-2.1, 0.9, 1.75], to: [2.1, 2.9, 1.8], speed: 1.35, strolls: 26 }).who;
  const splash = scene.burst({ at: [H[0], LEVEL + 0.05, H[2]], count: 60, mat: [kit.mat("foam"), kit.mat("splash")], r: 0.034, speed: 1.2, gravity: 2.3, seconds: 1.3, spread: 0.6, wide: 0.15 });

  // ── paper lanterns that go up ──
  const Q: Vec3 = on(0.42, -0.35);
  const lifts = { reach: 0.42, at: [Q[0] + 0.12, Q[1] + 0.16, Q[2] + 0.05] as Vec3, stays: 1 };
  const lamps = [scene.part({ pivot: Q, near: { ...lifts, move: [0, 0.16, 0] } }), scene.part({ pivot: Q, near: { ...lifts, move: [0.02, 0.27, 0] } })];
  const paper = kit.mat("paper", { surface: "light", gain: 0.92, glow: 0.7 });
  const lantern = () => new Thing().add(shape((x, y, z) => { const r = 0.085 + 0.045 * clamp(y / 0.26, 0, 1); return Math.max(flat(x, z) - r, Math.abs(y - 0.15) - 0.13) * 0.9; }, [0, 0.15, 0], 0.2), (x, y, z) => ({ mat: paper, tone: fract((Math.atan2(z, x) / 6.2832) * 6) < 0.09 ? 0.7 : 0.86 + y * 0.9 }), { shadow: false });
  scene.put(lantern(), Q, { size: 1.05, part: lamps[0] });
  scene.put(lantern(), [Q[0] + 0.3, ground(Q[0] + 0.3, Q[2] + 0.12), Q[2] + 0.12], { size: 0.85, part: lamps[1] });

  // ── ferns, stones, mist ──
  kit.tufts(200, [2.5, 2.3], ground, (x, z) => flat(x, z) < edge(x, z) - 0.15 && stream(x, z) > 0.12 && path(x, z) > 0.04, { flowers: ["white", "bloom"], often: 0.14 });
  for (const [x, z, r] of [[-0.1, 0.42, 0.13], [-1.5, 0.62, 0.15], [2.1, 0.72, 0.12], [0.1, 1.45, 0.17], [-0.95, 1.4, 0.12]] as const) scene.put(kit.boulder(r, x * 7 + 9, { moss: "grass" }), on(x, z));
  for (const [x, z] of [[-0.75, 1.75], [0.3, 1.75], [1.4, 1.35]] as const) scene.put(kit.bush(0.17, "pine"), on(x, z));
  for (let i = 0; i < 12; i++) scene.disc({ at: [kit.between(-2, 2), kit.between(0.15, 0.6), kit.between(-1.7, 0.2)], faces: [0, 0.2, 1], r: kit.between(0.09, 0.17), mat: kit.mat("mist"), moves: DISC.firefly, start: i / 12, light: [1, 0.9, 0, 0] });
  scene.put(kit.steam(5, 0.4), on(-1.5, -0.9, 0.2));

  // ── what a touch does ──
  scene.spot("Feed the panda", [E[0], E[1] + 0.32, E[2] + 0.05], 0.34, ...[0, 0.6, 1.2].map((after) => act.hop(snack, 0.55, 0.1, { turn: 0.55, after })), act.swing(eater, 2, { turn: 0.12 }), act.burst(crumbs, 0.4));
  scene.spot("Roll the small panda", [R[0], R[1] + 0.28, R[2]], 0.28, act.go(roller, 3.8, { turn: -Math.PI * 4, move: [1.28, -0.12, 0.92] }));
  scene.spot("Wake the sleeping panda", [S[0] - 0.05, S[1] + 0.34, S[2]], 0.4, act.burst(snore), act.hop(sleeper, 0.9, 0.12, { turn: 0.3, after: 1.9 }));
  scene.spot("Ring the gong", [G[0], G[1] + 0.62, G[2]], 0.34, act.hop(monk, 0.5, 0, { turn: 0.7 }), act.swing(gong, 3.4, { turn: 0.4, after: 0.25 }), act.burst(boom, 0.25), act.burst(boom, 1.9));
  scene.spot("Call the crane", { who: crane, at: [H[0], H[1] + 0.55, H[2]] }, 0.32, act.send(crane, [2.1, 2.7, 1.77], 2.6), act.send(crane, [-2.1, 1.9, 1.77], 2.6, 2.8), act.burst(splash, 0.05), act.burst(splash, 6));
  scene.spot("Switch the stone lantern", [L[0], L[1] + 0.5, L[2]], 0.28, act.lamps(0));
  scene.spot("Send up the paper lanterns", [Q[0] + 0.12, Q[1] + 0.16, Q[2] + 0.05], 0.27, act.go(lamps[0], 9, { move: [-0.35, 2.3, 0.2], turn: 2 }), act.go(lamps[1], 9, { move: [0.45, 1.8, 0.1], turn: -2, after: 0.6 }));
  scene.spot("Shake the bamboo", [-1.6, 1.5, -1.2], 0.72, act.swing(clumps[0], 2.6, { turn: 0.07 }), act.swing(clumps[1], 2.6, { turn: 0.05, after: 0.2 }), act.swing(clumps[2], 2.6, { turn: 0.05, after: 0.4 }), act.burst(rustle));
  return scene;
}
