import { pathOf, rails, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import type { WorldAct } from "../../../src/studio/backdrop/engine/world-file";
import { box, capsule, clamp, cone, cylinder, flat, fract, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function marbleRun(): Scene {
  const scene = new Scene("marble-run", "Marble run", { rock: "#9C9088", grass: "#46B27C", wall: "#F7E4C2", roof: "#F28A3A", wood: "#D6A467", water: "#3B8FD9", light: "#FFC93C", pine: "#2B3A5C", cloth: "#E2403C", bloom: "#F7A3B8", metal: "#AEB6C6", snow: "#FFFDF8" });
  scene.about = "A wooden tower on a sunny table. Each marble has its own way down, and a lift back to the top.";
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

  const BALL = 0.085;
  const marble = (at: Vec3, a: number, b: number, part: number) => scene.add(sphere(...at, BALL), (x, y, z) => ({ mat: noise((x - at[0]) * 22 + 3, (y - at[1]) * 14, (z - at[2]) * 22) > 0.52 ? b : a, tone: flat(x - at[0] + 0.03, z - at[2] - 0.02) < 0.028 && y > at[1] ? 1.8 : 1.15 }), { part });
  /** Two rails under a way down, and the posts that carry them. */
  const track = (way: Vec3[], mat: number, posts: number[]) => {
    const lies = BALL + 0.012;
    rails(scene, way, { wide: 0.15, under: BALL - 0.02, mat, ties: beech });
    for (const u of posts) { const p = way[Math.round(u * (way.length - 1))]; scene.add(together(pole([p[0], 0, p[2]], [p[0], p[1] - lies - 0.02, p[2]], 0.036), cylinder(p[0], 0.02, p[2], 0.1, 0.02, 0.01)), (x, y, z) => grain(x, y, z, 0.96)); }
  };
  /** Down in the first part of the time; the straight way back is the lift. */
  const DOWN = 0.38;

  // ── the red one: out to the right, round the bend and home along the front ──
  const A: Vec3 = [-1.45, 2.28, -0.42];
  const redOne = scene.part({ pivot: A });
  const RED = 11;
  const t1 = RED * DOWN;
  const redWay: WorldAct[] = [act.go(redOne, RED, { move: [0, -2.05, 0] }), act.bow(redOne, t1, [3.05, 0, 0]), act.bow(redOne, t1 * 0.52, [0, 0, -0.62]), act.bow(redOne, t1 * 0.62, [0, 0, 1.55], t1 * 0.38)];
  track(pathOf(scene, redOne, A, redWay, [0, t1], 150), red, [0.3, 0.42, 0.5, 0.58, 0.72, 0.86]);
  marble(A, red, white, redOne);

  // ── the blue one: three times round a pole ──
  const H: Vec3 = [0.62, 0, 0.34];
  const B: Vec3 = [H[0] + 0.47, 1.62, H[2]];
  const blueOne = scene.part({ pivot: [H[0], B[1], H[2]], axis: [0, 1, 0] });
  const BLUE = 10;
  const t2 = BLUE * DOWN;
  const blueWay: WorldAct[] = [act.go(blueOne, BLUE, { move: [0, -1.46, 0] }), act.spin(blueOne, t2, -3)];
  track(pathOf(scene, blueOne, B, blueWay, [0, t2 * 0.995], 190), blue, []);
  scene.add(together(pole([H[0], 0, H[2]], [H[0], 1.9, H[2]], 0.055), sphere(H[0], 1.96, H[2], 0.1), cylinder(H[0], 0.03, H[2], 0.16, 0.03, 0.01)), (x, y, z) => (y > 1.87 ? blue : grain(x, y, z)));
  for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; const p = pathOf(scene, blueOne, B, blueWay, [t2 * (0.12 + 0.76 * u), t2 * (0.12 + 0.76 * u) + 0.01], 2)[0]; scene.add(pole([H[0], p[1] - 0.12, H[2]], [p[0], p[1] - 0.12, p[2]], 0.02), { mat: beech, tone: 0.95 }); }
  marble(B, blue, white, blueOne);

  // ── the gold one: down seven coloured steps, each with its own note ──
  const G: Vec3 = [-0.62, 1.32, 1.18];
  const goldOne = scene.part({ pivot: G });
  const GOLD = 7.6;
  const t3 = GOLD * DOWN;
  const STEPS = 6;
  const bars = [red, orange, gold, green, blue, pink];
  const drop: Vec3 = [1.62, -1.02, 0.3];
  // It goes slowly at both ends, so the steps lie where it lands at even beats.
  const beat = t3 / STEPS;
  const goldWay: WorldAct[] = [act.go(goldOne, GOLD, { move: drop }), ...Array.from({ length: STEPS }, (_, i) => act.bow(goldOne, beat, [0, 0.2, 0], i * beat))];
  const steps = Array.from({ length: STEPS }, (_, i) => {
    const p = pathOf(scene, goldOne, G, goldWay, [i * beat, i * beat + 0.001], 2)[0];
    const top = p[1] - BALL - 0.02;
    scene.add(box(p[0], top / 2 - 0.02, p[2], 0.1, top / 2 - 0.02, 0.1, 0.01), (x, y, z) => grain(x, y, z, 0.95));
    const bar = scene.part({ pivot: [p[0], top, p[2]], axis: [0, 0, 1] });
    scene.add(box(p[0], top, p[2], 0.135, 0.022, 0.26 - i * 0.018, 0.012), (_x, _y, z) => (flat(0, Math.abs(z - p[2]) - 0.17 + i * 0.012) < 0.022 ? white : { mat: bars[i], tone: 1.1 }), { part: bar });
    return bar;
  });
  marble(G, gold, white, goldOne);

  // ── the lift tower with a pointed roof, and a bell at the end of the red way ──
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) scene.add(box(A[0] + x, 1.32, A[2] + z, 0.032, 1.32, 0.032, 0.008), (X, y, Z) => grain(X, y, Z));
  for (let i = 0; i < 4; i++) { const y = 0.3 + i * 0.58; scene.add(together(box(A[0], y, A[2] - 0.2, 0.2, 0.024, 0.02), box(A[0] - 0.2, y, A[2], 0.02, 0.024, 0.2)), { mat: [blue, gold, green, red][i], tone: 1 }); }
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x - A[0]), Math.abs(z - A[2])) * 0.8 + (y - 3.06) * 0.6, 2.62 - y), [A[0], 2.82, A[2]], 0.52), (_x, y, _z, _nx, ny) => (ny < -0.5 ? beech : { mat: red, tone: fract(y / 0.09) < 0.2 ? 0.75 : 1.05 }));
  scene.add(sphere(A[0], 3.08, A[2], 0.055), gold);
  const Q: Vec3 = [-0.62, 0.92, -1.28];
  const bell = scene.part({ pivot: [Q[0], Q[1] + 0.06, Q[2]], axis: [0, 0, 1] });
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
  const heap = scene.part({ pivot: [D[0], 0.2, D[2]] });
  for (let i = 0; i < 13; i++) { const a = i * 2.4; const r = 0.05 + 0.055 * Math.sqrt(i); const at: Vec3 = [D[0] + Math.cos(a) * r, 0.24 - 0.02 * (i / 13) + (i < 5 ? 0.06 : 0), D[2] + Math.sin(a) * r]; scene.add(sphere(...at, 0.062), (x, y) => ({ mat: [red, blue, green, gold, pink, navy, orange][i % 7], tone: x < at[0] - 0.015 && y > at[1] + 0.03 ? 1.7 : 1.1 }), { part: i < 6 ? heap : undefined }); }
  const C: Vec3 = [-1.55, 0, 1.1];
  const cat = scene.part({ pivot: C, axis: [0, 1, 0] });
  scene.put(kit.cat(kit.mat("fur", { surface: "roof", gain: 1.05, glow: 0.3 })), C, { yaw: 0.75, size: 1.75, part: cat });
  const L: Vec3 = [-1.12, BALL, 1.52];
  const loose = scene.part({ pivot: L, axis: [0, 0, 1] });
  marble(L, green, white, loose);
  // Spare parts, left lying about.
  for (const [x, z, a, m] of [[0.42, 1.82, 0.3, green], [0.1, 1.92, 1.2, orange], [1.02, -1.62, 0.8, gold], [-0.1, -1.82, 0.2, blue]] as const) scene.put(new Thing().add(box(0, 0.075, 0, 0.17, 0.075, 0.075, 0.015), (X, y, Z) => (flat(X, y - 0.075) < 0.04 ? navy : { mat: m, tone: 1 + 0.05 * shadeOf(Math.floor(X * 9), Math.floor(Z * 9)) })), [x, 0, z], { yaw: a });
  scene.add(upright(0.72, 0.16, 1.78, 0.16, 0.05), (_x, y, z) => (flat(y - 0.16, z - 1.78) < 0.055 ? navy : pink));

  const sparks = [kit.mat("spark", { surface: "light", gain: 1.2, glow: 0.7, soft: true }), kit.mat("spark red", { surface: "cloth", gain: 1.2, glow: 0.6, soft: true }), kit.mat("spark blue", { surface: "water", gain: 1.3, glow: 0.6, soft: true })];
  const pop = (at: Vec3, count: number, speed = 0.9) => scene.burst({ at, count, mat: sparks, r: 0.034, speed, gravity: 0.7, seconds: 1.1, spread: 1.2, wide: 0.06, light: [1, 1, 0, 0] });
  const [ding, home, landed, splash] = [pop([Q[0], Q[1] - 0.1, Q[2] + 0.1], 46), pop([A[0], 0.3, A[2] + 0.1], 40), pop([G[0] + drop[0], G[1] + drop[1] + 0.05, G[2] + drop[2]], 50), pop([D[0], 0.4, D[2]], 60, 1.2)];
  scene.spot("Drop the red marble", [A[0], A[1] + 0.02, A[2] + 0.1], 0.36, ...redWay, act.burst(home, t1), act.swing(bell, 1.8, { turn: 0.5, after: t1 * 0.2 }));
  scene.spot("Drop the blue marble", [B[0] - 0.1, B[1] + 0.05, B[2]], 0.36, ...blueWay);
  scene.spot("Bounce the gold marble", G, 0.32, ...goldWay, ...steps.map((s, i) => act.hop(s, 0.35, -0.05, { after: Math.max(0.02, i * beat) })), act.burst(landed, t3));
  scene.spot("Ring the bell", [Q[0], Q[1] - 0.1, Q[2]], 0.3, act.swing(bell, 2.4, { turn: 0.75 }), act.burst(ding), act.burst(ding, 0.9));
  scene.spot("Spin the paddle wheel", W, 0.38, act.spin(paddles, 3, 4));
  scene.spot("Shake the bowl of marbles", [D[0], 0.24, D[2]], 0.34, act.hop(heap, 0.7, 0.55, { turn: 1.2 }), act.hop(heap, 0.4, 0.14, { after: 0.7 }), act.burst(splash));
  scene.spot("Let the cat play", [C[0] + 0.12, 0.3, C[2] + 0.1], 0.38, act.swing(cat, 1.2, { turn: 0.4 }), act.go(loose, 3.6, { move: [1.15, 0, 0.42], turn: -9, after: 0.25 }), act.bow(cat, 0.6, [0.16, 0.06, 0.12], 0.05));
  return scene;
}
