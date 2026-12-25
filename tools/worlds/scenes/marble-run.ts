import { onRails, rails, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, flat, fract, noise, pole, ring, shape, sphere, step, tipped, together, without, type Vec3 } from "../shapes";

export function marbleRun(): Scene {
  const scene = new Scene("marble-run", "Marble run", { rock: "#9C9088", grass: "#46B27C", wall: "#F7E4C2", roof: "#F28A3A", wood: "#D6A467", water: "#3B8FD9", light: "#FFC93C", pine: "#2B3A5C", cloth: "#E2403C", bloom: "#F7A3B8", metal: "#AEB6C6", snow: "#FFFDF8" });
  scene.about = "A wooden tower on a sunny table. Each marble has its own track and rolls along it towards your pointer.";
  scene.words = "toy toys balls wood children stairs music";
  scene.view = { yaw: 0.5, pitch: 0.42, distance: 18.4, target: [0, 1.16, 0] };
  scene.key = [-0.5, 0.62, 0.6];
  scene.light = "day";
  scene.sky = skyLike("pattern-carrara", { stops: ["#8F8F9C", "#BDBDC8", "#DCDCE4", "#EFEFF4", "#FCFCFE"] });
  const kit = new Kit(scene, 88);
  const [beech, red, blue, green, gold, pink, white, navy, orange] = [kit.mat("wood", { gain: 1.22 }), kit.mat("cloth"), kit.mat("water"), kit.mat("leaf"), kit.mat("brass", { gain: 1.05 }), kit.mat("bloom"), kit.mat("white"), kit.mat("pine", { gain: 1.2 }), kit.mat("roof")];
  const grain = (x: number, y: number, z: number, tone = 1) => ({ mat: beech, tone: tone + 0.07 * Math.sin((x + z) * 26 + 5 * noise(x * 1.4, y * 1.4, z * 1.4)) });

  // ── the table: a round board with a painted edge ──
  const R = 2.32;
  scene.add(cylinder(0, -0.16, 0, R, 0.16, 0.05), (x, y, z, _nx, ny) => {
    if (ny < 0.6) return Math.abs(y + 0.16) < 0.045 ? red : grain(x, y * 4, z, 0.85);
    const r = flat(x, z);
    return r > R - 0.2 && r < R - 0.14 ? red : r > R - 0.12 ? { mat: white, tone: 0.98 } : { mat: beech, tone: 1.12 + 0.05 * Math.sin(x * 22 + 5 * noise(x, 1, z * 0.5)) - (fract(x / 0.42) < 0.03 ? 0.18 : 0) };
  });

  const BALL = 0.1;
  const marble = (at: Vec3, a: number, b: number, part: number) => scene.add(sphere(...at, BALL), (x, y, z) => ({ mat: noise((x - at[0]) * 22 + 3, (y - at[1]) * 14, (z - at[2]) * 22) > 0.52 ? b : a, tone: flat(x - at[0] + 0.03, z - at[2] - 0.02) < 0.028 && y > at[1] ? 1.8 : 1.15 }), { part });
  /** Two rails under a way down, and the posts that carry them. */
  const track = (way: Vec3[], mat: number, posts: number[]) => {
    const lies = BALL + 0.012;
    rails(scene, way, { wide: 0.15, under: BALL - 0.02, mat, ties: beech });
    for (const u of posts) { const p = way[Math.round(u * (way.length - 1))]; scene.add(together(pole([p[0], 0, p[2]], [p[0], p[1] - lies - 0.02, p[2]], 0.036), cylinder(p[0], 0.02, p[2], 0.1, 0.02, 0.01)), (x, y, z) => grain(x, y, z, 0.96)); }
  };
  /** A marble that stays on its way: at home it is at the top. It rolls as far as it goes. */
  const rolling = (way: Vec3[], a: number, b: number, speed: number): number => {
    const [{ who, at, yaw }] = onRails(scene, Array.from({ length: Math.min(24, way.length) }, (_, i) => way[Math.round((i / (Math.min(24, way.length) - 1)) * (way.length - 1))]), { speed });
    marble(at, a, b, scene.part({ pivot: at, axis: [Math.cos(yaw), 0, -Math.sin(yaw)], with: { who, rolls: 1 / BALL } }));
    return who;
  };
  /** There and back between two moments, as a ball goes that is thrown up. */
  const bow = (from: number, to: number, u: number) => (u > from && u < to ? (4 * (u - from) * (to - u)) / (to - from) ** 2 : 0);

  // ── the red one: out to the right, round the bend and home along the front ──
  const A: Vec3 = [-1.45, 2.28, -0.42];
  const redWay = Array.from({ length: 151 }, (_, i): Vec3 => { const u = i / 150; return [A[0] + 3.05 * bow(0, 1, u), A[1] - 2.05 * step(0, 1, u), A[2] - 0.62 * bow(0, 0.52, u) + 1.55 * bow(0.38, 1, u)]; });
  track(redWay, red, [0.3, 0.42, 0.5, 0.58, 0.72, 0.86]);
  const redOne = rolling(redWay, white, navy, 3);

  // ── the blue one: three times round a pole ──
  const H: Vec3 = [0.62, 0, 0.34];
  const B: Vec3 = [H[0] + 0.47, 1.62, H[2]];
  const blueWay = Array.from({ length: 191 }, (_, i): Vec3 => { const u = i / 190; return [H[0] + 0.47 * Math.cos(u * 6 * Math.PI), B[1] - 1.45 * u, H[2] + 0.47 * Math.sin(u * 6 * Math.PI)]; });
  track(blueWay, blue, []);
  scene.add(together(pole([H[0], 0, H[2]], [H[0], 1.9, H[2]], 0.055), sphere(H[0], 1.96, H[2], 0.1), cylinder(H[0], 0.03, H[2], 0.16, 0.03, 0.01)), (x, y, z) => (y > 1.87 ? blue : grain(x, y, z)));
  for (let i = 0; i < 9; i++) { const p = blueWay[Math.round(step(0, 1, 0.12 + (0.76 * (i + 0.5)) / 9) * 190)]; scene.add(pole([H[0], p[1] - 0.12, H[2]], [p[0], p[1] - 0.12, p[2]], 0.02), { mat: beech, tone: 0.95 }); }
  const blueOne = rolling(blueWay, orange, white, 2.6);

  // ── the gold one: down seven coloured steps, each with its own note ──
  const G: Vec3 = [-0.62, 1.32, 1.18];
  const STEPS = 6;
  const bars = [red, orange, gold, green, blue, pink];
  const drop: Vec3 = [1.62, -1.02, 0.3];
  /** It bounces from step to step, and lands on each of them at an even beat. */
  const goldWay = Array.from({ length: STEPS * 3 + 1 }, (_, i): Vec3 => { const u = i / (STEPS * 3); const w = fract(u * STEPS + 1e-9); return [0, 1, 2].map((k) => G[k] + drop[k] * step(0, 1, u) + (k === 1 ? 0.8 * w * (1 - w) : 0)) as Vec3; });
  const goldOne = rolling(goldWay, gold, white, 1.7);
  bars.forEach((colour, i) => {
    const p = goldWay[i * 3];
    const top = p[1] - BALL - 0.02;
    scene.add(box(p[0], top / 2 - 0.02, p[2], 0.1, top / 2 - 0.02, 0.1, 0.01), (x, y, z) => grain(x, y, z, 0.95));
    const bar = scene.part({ pivot: [p[0], top, p[2]], near: { reach: 0.2, of: [goldOne], move: [0, -0.035, 0] } });
    scene.add(box(p[0], top, p[2], 0.135, 0.022, 0.26 - i * 0.018, 0.012), (_x, _y, z) => (flat(0, Math.abs(z - p[2]) - 0.17 + i * 0.012) < 0.022 ? white : { mat: colour, tone: 1.1 }), { part: bar });
  });

  // ── the lift tower with a pointed roof, and a bell at the end of the red way ──
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) scene.add(box(A[0] + x, 1.32, A[2] + z, 0.032, 1.32, 0.032, 0.008), (X, y, Z) => grain(X, y, Z));
  for (let i = 0; i < 4; i++) { const y = 0.3 + i * 0.58; scene.add(together(box(A[0], y, A[2] - 0.2, 0.2, 0.024, 0.02), box(A[0] - 0.2, y, A[2], 0.02, 0.024, 0.2)), { mat: [blue, gold, green, red][i], tone: 1 }); }
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x - A[0]), Math.abs(z - A[2])) * 0.8 + (y - 3.06) * 0.6, 2.62 - y), [A[0], 2.82, A[2]], 0.52), (_x, y, _z, _nx, ny) => (ny < -0.5 ? beech : { mat: red, tone: fract(y / 0.09) < 0.2 ? 0.75 : 1.05 }));
  scene.add(sphere(A[0], 3.08, A[2], 0.055), gold);
  const Q: Vec3 = [-0.62, 0.92, -1.28];
  const bell = scene.part({ pivot: [Q[0], Q[1] + 0.06, Q[2]], axis: [0, 0, 1], near: { reach: 0.3, at: [Q[0], Q[1] - 0.1, Q[2]], of: [redOne], turn: 0.3 } });
  scene.add(together(pole([Q[0] - 0.26, 0, Q[2]], [Q[0] - 0.26, Q[1] + 0.1, Q[2]], 0.034), pole([Q[0] + 0.26, 0, Q[2]], [Q[0] + 0.26, Q[1] + 0.1, Q[2]], 0.034), capsule([Q[0] - 0.3, Q[1] + 0.1, Q[2]], [Q[0] + 0.3, Q[1] + 0.1, Q[2]], 0.036)), (x, y, z) => grain(x, y, z));
  scene.add(together(cone(Q[0], Q[1] - 0.12, Q[2], 0.17, 0.075, 0.13), sphere(Q[0], Q[1], Q[2], 0.08), cylinder(Q[0], Q[1] - 0.25, Q[2], 0.185, 0.02, 0.01), sphere(Q[0], Q[1] - 0.29, Q[2], 0.045)), { mat: gold, tone: 1.05 }, { part: bell });

  // ── a paddle wheel on a stand, a bowl of marbles and the cat ──
  const W: Vec3 = [1.62, 0.74, -0.82];
  const paddles = scene.part({ pivot: W, axis: [0, 0, 1], turns: 1 });
  scene.add(together(...[0, 1, 2, 3, 4, 5].map((i) => tipped(box(W[0], W[1] + 0.27, W[2], 0.03, 0.2, 0.1, 0.01), W, [0, 0, 1], (i / 6) * Math.PI * 2))), (x, y) => ({ mat: bars[Math.floor(fract(Math.atan2(y - W[1], x - W[0]) / 6.2832 + 1.08) * 6) % 6], tone: 1.1 }), { part: paddles });
  scene.add(tipped(together(ring(W[0], W[1], W[2], 0.36, 0.022), cylinder(W[0], W[1], W[2], 0.09, 0.13, 0.02)), W, [1, 0, 0], Math.PI / 2), white, { part: paddles });
  scene.add(together(pole([W[0] - 0.2, 0, W[2] - 0.17], [W[0], W[1], W[2] - 0.17], 0.03), pole([W[0] + 0.2, 0, W[2] - 0.17], [W[0], W[1], W[2] - 0.17], 0.03)), (x, y, z) => grain(x, y, z));
  const D: Vec3 = [1.62, 0, 1.0];
  scene.add(without(shape((x, y, z) => Math.max(flat(x - D[0], z - D[2]) - 0.2 - 0.16 * Math.sqrt(clamp(y / 0.22, 0, 1)), y - 0.24, -y) * 0.8, [D[0], 0.12, D[2]], 0.42), sphere(D[0], 0.32, D[2], 0.31)), (_x, y) => (y > 0.2 ? navy : { mat: white, tone: 1 }));
  const heap = scene.part({ pivot: [D[0], 0.2, D[2]], near: { reach: 0.34, move: [0, 0.07, 0], turn: 0.5 } });
  for (let i = 0; i < 13; i++) { const a = i * 2.4; const r = 0.05 + 0.055 * Math.sqrt(i); const at: Vec3 = [D[0] + Math.cos(a) * r, 0.24 - 0.02 * (i / 13) + (i < 5 ? 0.06 : 0), D[2] + Math.sin(a) * r]; scene.add(sphere(...at, 0.062), (x, y) => ({ mat: [red, blue, green, gold, pink, navy, orange][i % 7], tone: x < at[0] - 0.015 && y > at[1] + 0.03 ? 1.7 : 1.1 }), { part: i < 6 ? heap : undefined }); }
  const C: Vec3 = [-1.55, 0, 1.1];
  const cat = scene.part({ pivot: C, axis: [0, 1, 0] });
  scene.put(kit.cat(kit.mat("fur", { surface: "roof", gain: 1.05, glow: 0.3 })), C, { yaw: 0.75, size: 1.75, part: cat, looks: 0.9 });
  const L: Vec3 = [-1.12, BALL, 1.52];
  const loose = scene.part({ pivot: L, axis: [0, 0, 1], near: { reach: 0.2, move: [0.17, 0, 0.06], turn: -1.9 } });
  marble(L, green, white, loose);
  // Spare parts, left lying about.
  for (const [x, z, a, m] of [[0.42, 1.82, 0.3, green], [0.1, 1.92, 1.2, orange], [1.02, -1.62, 0.8, gold], [-0.1, -1.82, 0.2, blue]] as const) scene.put(new Thing().add(box(0, 0.075, 0, 0.17, 0.075, 0.075, 0.015), (X, y, Z) => (flat(X, y - 0.075) < 0.04 ? navy : { mat: m, tone: 1 + 0.05 * shadeOf(Math.floor(X * 9), Math.floor(Z * 9)) })), [x, 0, z], { yaw: a });
  scene.add(upright(0.72, 0.16, 1.78, 0.16, 0.05), (_x, y, z) => (flat(y - 0.16, z - 1.78) < 0.055 ? navy : pink));

  const sparks = [kit.mat("spark", { surface: "light", gain: 1.2, glow: 0.7, soft: true }), kit.mat("spark red", { surface: "cloth", gain: 1.2, glow: 0.6, soft: true }), kit.mat("spark blue", { surface: "water", gain: 1.3, glow: 0.6, soft: true })];
  const pop = (at: Vec3, count: number, speed = 0.9) => scene.burst({ at, count, mat: sparks, r: 0.034, speed, gravity: 0.7, seconds: 1.1, spread: 1.2, wide: 0.06, light: [1, 1, 0, 0] });
  const [ding, home, landed, splash] = [pop([Q[0], Q[1] - 0.1, Q[2] + 0.1], 46), pop([A[0], 0.3, A[2] + 0.1], 40), pop([G[0] + drop[0], G[1] + drop[1] + 0.05, G[2] + drop[2]], 50), pop([D[0], 0.4, D[2]], 60, 1.2)];
  scene.spot("Drop a marble down the track", [A[0], A[1] + 0.02, A[2] + 0.1], 0.36, act.send(redOne, redWay[150], 5), act.burst(home, 2.5), act.swing(bell, 1.8, { turn: 0.5, after: 0.3 }));
  scene.spot("Drop a marble down the spiral", [B[0] - 0.1, B[1] + 0.05, B[2]], 0.36, act.send(blueOne, blueWay[190], 6.5));
  scene.spot("Bounce the gold marble", G, 0.32, act.send(goldOne, goldWay[STEPS * 3], 3.6), act.burst(landed, 1.75));
  scene.spot("Ring the bell", [Q[0], Q[1] - 0.1, Q[2]], 0.3, act.swing(bell, 2.4, { turn: 0.75 }), act.burst(ding), act.burst(ding, 0.9));
  scene.spot("Spin the paddle wheel", W, 0.38, act.spin(paddles, 3, 4));
  scene.spot("Shake the bowl of marbles", [D[0], 0.24, D[2]], 0.34, act.hop(heap, 0.7, 0.55, { turn: 1.2 }), act.hop(heap, 0.4, 0.14, { after: 0.7 }), act.burst(splash));
  scene.spot("Let the cat play", [C[0] + 0.12, 0.3, C[2] + 0.1], 0.38, act.swing(cat, 1.2, { turn: 0.4 }), act.go(loose, 3.6, { move: [1.15, 0, 0.42], turn: -9, after: 0.25 }), act.bow(cat, 0.6, [0.16, 0.06, 0.12], 0.05));
  return scene;
}
