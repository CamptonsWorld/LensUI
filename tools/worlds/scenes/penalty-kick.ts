import { counter, display, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { picture } from "../street";
import { skyLike } from "../skies";
import { box, capsule, flat, fract, melted, noise, pole, sphere, together, without, type Vec3 } from "../shapes";

export function penaltyKick(): Scene {
  const scene = new Scene("penalty-kick", "Penalty kick", { rock: "#767A8C", grass: "#4FAE5E", wall: "#EBCFA6", roof: "#F28A2E", wood: "#8A6248", water: "#3E7FE0", light: "#FFE39A", pine: "#256048", cloth: "#E0353F", bloom: "#F7A8C0", metal: "#AEB6C8", snow: "#FFFFFF" });
  scene.about = "The floodlights are on and the keeper goes where you point. The board counts goals on the left, saves on the right.";
  scene.words = "football soccer goal goalkeeper stadium sport match score save shoot player referee fans game";
  scene.view = { yaw: 0.4, pitch: 0.42, distance: 17.6, target: [0, 0.62, -0.1] };
  scene.light = "night";
  scene.lampColour = "#FFF3DA";
  scene.sky = skyLike("light-cathedral", { handles: [{ x: 0.5, y: -0.1 }] });
  const kit = new Kit(scene, 11);
  const [red, white, black, blue, yellow, steel, orange, pink, concrete] = [kit.mat("cloth"), kit.mat("white"), kit.mat("black"), kit.mat("water"), kit.mat("brass", { gain: 1.05 }), kit.mat("metal", { gain: 1.2 }), kit.mat("roof"), kit.mat("bloom"), kit.mat("stone")];
  const grass = kit.mat("grass");

  // ── the pitch in mown stripes, with its lines ──
  const [W, FRONT, BACK] = [2.3, 1.95, -1.4];
  const LINE = -0.92;
  const SPOT: Vec3 = [0, 0.11, 0.72];
  scene.add(box(0, -0.2, (FRONT + BACK) / 2, W, 0.2, (FRONT - BACK) / 2, 0.03), (x, y, z, _nx, ny) => {
    if (ny < 0.6) return y > -0.07 ? { mat: grass, tone: 0.8 } : { mat: kit.mat("soil"), tone: 0.9 + 0.3 * noise(x * 6, y * 9, z * 6) };
    const chalk = Math.abs(z - LINE) < 0.022 || (z > LINE && ((Math.abs(Math.abs(x) - 1.62) < 0.022 && z < 0.28) || (Math.abs(z - 0.28) < 0.022 && Math.abs(x) < 1.63))) || flat(x - SPOT[0], z - SPOT[2]) < 0.05 || (Math.abs(flat(x, z - 0.72) - 0.92) < 0.022 && z > 0.28 && z > 1.0);
    return chalk ? white : { mat: grass, tone: (fract((z + 0.2) / 0.68) < 0.5 ? 0.88 : 1.08) + 0.08 * noise(x * 16, 1, z * 16) };
  });

  // ── the goal and its net ──
  const [half, high, deep] = [1.22, 0.98, 0.42];
  scene.add(together(...[-1, 1].map((s) => capsule([s * half, 0, LINE], [s * half, high, LINE], 0.036)), capsule([-half, high, LINE], [half, high, LINE], 0.036)), { mat: white, tone: 1.1 });
  scene.add(together(...[-1, 1].flatMap((s) => [capsule([s * half, high, LINE], [s * half, high * 0.92, LINE - 0.2], 0.018), capsule([s * half, high * 0.92, LINE - 0.2], [s * half, 0.02, LINE - deep], 0.018)]), capsule([-half, 0.02, LINE - deep], [half, 0.02, LINE - deep], 0.018)), { mat: steel, tone: 1 });
  const net = kit.mat("net", { surface: "snow", gain: 0.95, glow: 0.1, soft: true });
  const [across, rows] = [22, 13];
  const back = (v: number): [number, number] => (v < 0.25 ? [high - 0.08 * high * (v / 0.25), LINE - 0.2 * (v / 0.25)] : [high * 0.92 * (1 - (v - 0.25) / 0.75) + 0.02, LINE - 0.2 - (deep - 0.2) * ((v - 0.25) / 0.75)]);
  const mesh = scene.part({ pivot: [0, 0.5, LINE - 0.3] });
  for (let i = 0; i <= across; i++) for (let k = 0; k <= 60; k++) { const [y, z] = back(k / 60); scene.put(new Thing().disc({ at: [0, 0, 0], faces: [0, 0.3, 1], r: 0.0125, mat: net }), [-half + (2 * half * i) / across, y, z], { part: mesh }); }
  for (let j = 1; j <= rows; j++) for (let k = 0; k <= 130; k++) { const [y, z] = back(j / rows); scene.put(new Thing().disc({ at: [0, 0, 0], faces: [0, 0.3, 1], r: 0.0125, mat: net }), [-half + (2 * half * k) / 130, y, z], { part: mesh }); }

  // ── the stand behind it: four blocks of people, boards in front, a scoreboard above ──
  for (let i = 0; i < 4; i++) scene.add(box(0, 0.13 + 0.12 * i, BACK - 0.28 - 0.24 * i, W, 0.13 + 0.12 * i, 0.12, 0.01), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? { mat: concrete, tone: 1.1 } : { mat: concrete, tone: 0.8 }));
  scene.add(box(0, 0.12, BACK - 0.08, W, 0.13, 0.045, 0.01), (x, y, _z, _nx, _ny, nz) => { const n = Math.floor((x + W) / 0.77); if (nz < 0.5) return white; const u = fract((x + W) / 0.77); return u < 0.03 || u > 0.97 ? black : [red, yellow, blue, white, orange, red][n % 6] === white ? (flat(u - 0.5, (y - 0.13) / 0.77) < 0.1 ? red : white) : { mat: [red, yellow, blue, white, orange, red][n % 6], tone: Math.abs(y - 0.13) < 0.03 && u > 0.2 && u < 0.8 ? 1.7 : 1 }; });
  const blocks = [0, 1, 2, 3].map((n) => scene.part({ pivot: [n, 0, BACK], move: [0, 0.012, 0], beats: 4 + n }));
  const coats = [red, red, white, red, yellow, blue, pink];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 14; i++) {
    const s = shadeOf(i, row + 2);
    scene.put(person(kit, { coat: coats[Math.floor(s * 7)], legs: "dark", hat: s > 0.6 ? "cap" : "none", hatMat: s > 0.8 ? white : red, wave: shadeOf(i + 7, row) > 0.5 }).add(sphere(0, 0.392, -0.018, 0.056), [kit.mat("dark"), kit.mat("wood"), yellow][(i * 2 + row) % 3]), [-W + 0.2 + i * 0.328 + (row % 2) * 0.08, 0.26 + 0.24 * row, BACK - 0.28 - 0.24 * row], { size: 0.96, yaw: 0.05, part: blocks[Math.min(3, Math.floor(i / 3.5))] });
  }
  const lit = kit.mat("score", { surface: "light", gain: 0.92, glow: 0.9, group: 0 });
  // The board is a hut on two masts: behind its front the drums with the numbers turn.
  const BOARD: Vec3 = [0, 2.08, BACK - 1.02];
  const Y = BOARD[1];
  const [goals, saves] = [-0.38, 0.38].map((x) => counter(scene, [x, Y, BOARD[2] + 0.052], 0.074, { number: lit, drum: black }));
  scene.add(together(...[-0.7, 0.7].flatMap((x) => [0.12, 0.85].map((z) => pole([x, 0.9, BOARD[2] - z], [x, Y, BOARD[2] - z], 0.036)))), steel);
  scene.add(without(box(0, Y, BOARD[2] - 0.45, 1.08, 0.36, 0.53, 0.02), box(0, Y, BOARD[2] - 0.47, 1.02, 0.3, 0.45), goals.gap, saves.gap), (x, y, z, _nx, _ny, nz) => {
    if (z < BOARD[2] + 0.06 || nz < 0.5) return { mat: Math.abs(y - Y) > 0.28 ? steel : blue, tone: 1 };
    return Math.abs(x) > 1.02 || Math.abs(y - Y) > 0.3 ? white : { mat: black, tone: 0.9 };
  });
  display(scene, ":", [0, Y, BOARD[2] + 0.092], 0.066, lit);
  // A ball for the goals, a glove for the saves.
  picture(scene, [" www ", "wkwww", "wwwkw", "wkwww", " www "], [-0.76, Y, BOARD[2] + 0.092], { w: white, k: blue }, { size: 0.056 });
  picture(scene, ["y y y", "y y y", "yyyyy", "yyyyy", " yyy "], [0.76, Y, BOARD[2] + 0.092], { y: yellow }, { size: 0.056 });
  scene.lamp([0, Y, BACK - 0.7], { reach: 0.8, power: 0.5, group: 0, halo: 0.4 });

  // ── who plays: the one who shoots, the keeper, the referee with the card ──
  const K: Vec3 = [-0.42, 0, 1.2];
  const shooter = scene.part({ pivot: [K[0], 0.4, K[2]], axis: [1, 0, 0] });
  const player = (shirt: number, shorts: number, hair: number, sleeves = shirt, ready = false): Thing => new Thing()
    .add(together(capsule([-0.045, 0.03, 0.02], [-0.04, 0.17, 0], 0.03), capsule([0.045, 0.03, -0.03], [0.04, 0.17, 0], 0.03)), (_x, y) => (y < 0.045 ? black : y < 0.11 ? shirt : kit.mat("skin", { surface: "wall", gain: 0.98 })))
    .add(melted(0.03, box(0, 0.19, 0, 0.075, 0.04, 0.05, 0.02)), shorts)
    .add(melted(0.03, box(0, 0.29, 0, 0.075, 0.07, 0.045, 0.03)), (x) => (fract((x + 0.1) / 0.05) < 0.5 && sleeves !== shirt ? sleeves : { mat: shirt, tone: 1.08 }))
    .add(ready ? together(...[-1, 1].map((s) => capsule([s * 0.08, 0.33, 0], [s * 0.19, 0.42, 0.04], 0.022))) : together(capsule([-0.08, 0.33, 0], [-0.17, 0.25, 0.05], 0.022), capsule([0.08, 0.33, 0], [0.17, 0.27, -0.04], 0.022)), (x) => (Math.abs(x) > 0.145 ? kit.mat("skin", { surface: "wall", gain: 0.98 }) : { mat: shirt, tone: 1.05 }))
    .add(sphere(0, 0.42, 0.005, 0.058), kit.mat("skin", { surface: "wall", gain: 0.98 }))
    .add(melted(0.02, sphere(0, 0.435, -0.02, 0.058)), hair);
  scene.put(player(red, white, kit.mat("dark"), white), K, { yaw: 2.75, size: 1.75, part: shooter });
  const G: Vec3 = [0, 0, LINE + 0.1];
  // The keeper goes along the line to where somebody points, on light feet.
  const guards = scene.follower({ home: G, from: [-0.85, 0, G[2]], to: [0.85, 0, G[2]], speed: 2.6, strolls: 14 });
  const keeper = scene.part({ pivot: [G[0], 0.3, G[2]], axis: [0, 0, 1], swing: 0.06, move: [0, 0.025, 0], beats: 16, with: { who: guards } });
  const jersey = kit.mat("jersey", { surface: "light", gain: 0.74, glow: 0.4 });
  scene.put(player(jersey, black, kit.mat("wood"), jersey, true).add(together(sphere(-0.2, 0.435, 0.045, 0.036), sphere(0.2, 0.435, 0.045, 0.036)), blue), G, { yaw: 0, size: 1.75, part: keeper });
  const J: Vec3 = [1.42, 0, 0.55];
  const judge = scene.part({ pivot: J, axis: [0, 1, 0] });
  scene.put(player(black, black, kit.mat("dark"), white).add(capsule([0.08, 0.33, 0], [0.13, 0.48, 0.03], 0.022), black), J, { yaw: -0.7, size: 1.6, part: judge });
  const C: Vec3 = [J[0] + 0.14, 0.64, J[2] + 0.16];
  const card = scene.part({ pivot: C });
  scene.add(box(...C, 0.055, 0.08, 0.014, 0.004), kit.mat("red card", { surface: "cloth", gain: 1.2, glow: 0.5 }), { part: card });

  // The ball, white with black patches.
  const ball = scene.part({ pivot: SPOT, axis: [1, 0, 0] });
  scene.add(sphere(...SPOT, 0.112), (x, y, z) => { const v = [x - SPOT[0], y - SPOT[1], z - SPOT[2]].map((n) => n / 0.112); const patch = [[0, 1, 0], [0.89, 0.45, 0], [0.28, 0.45, 0.85], [-0.72, 0.45, 0.53], [-0.72, 0.45, -0.53], [0.28, 0.45, -0.85], [0.72, -0.45, 0.53], [-0.28, -0.45, 0.85]].some((p) => p[0] * v[0] + p[1] * v[1] + p[2] * v[2] > 0.925); return patch ? black : { mat: kit.mat("ball", { surface: "snow", gain: 1.1, glow: 0.35 }), tone: 1 }; }, { part: ball });

  // ── a corner flag, a big flag that somebody waves, two masts of floodlights ──
  scene.add(pole([-W + 0.12, 0, LINE], [-W + 0.12, 0.62, LINE], 0.018), white);
  scene.add(box(-W + 0.23, 0.53, LINE, 0.1, 0.075, 0.013), (x, y) => (fract((x + y) / 0.09) < 0.5 ? red : yellow), { sway: (x) => Math.max(0, x + W - 0.14) * 1.6 });
  const V: Vec3 = [-1.72, 0.95, BACK - 0.62];
  const banner = scene.part({ pivot: V, axis: [0, 0, 1], swing: 0.16, beats: 3 });
  scene.add(pole(V, [V[0], V[1] + 1.02, V[2]], 0.02), kit.mat("wood"), { part: banner });
  scene.add(box(V[0] + 0.4, V[1] + 0.72, V[2], 0.38, 0.26, 0.016), (x, y) => { const [u, v] = [x - V[0] - 0.4, y - V[1] - 0.72]; return flat(u, v) < 0.13 ? white : fract((u + 0.38) / 0.19) < 0.5 ? red : { mat: red, tone: 0.72 }; }, { part: banner });
  for (const s of [-1, 1]) {
    const at: Vec3 = [s * (W + 0.02), 1.72, BACK - 0.2];
    scene.add(pole([at[0], -0.1, at[2]], [at[0], at[1], at[2]], 0.04, 0.03), { mat: steel, tone: 0.85 });
    scene.put(new Thing().add(box(0, 0, 0, 0.26, 0.17, 0.035, 0.01), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && flat(fract(x / 0.17 + 0.5) - 0.5, fract(y / 0.17 + 0.5) - 0.5) < 0.36 ? kit.mat("lit2") : { mat: steel, tone: 0.8 })), [at[0], at[1] + 0.12, at[2] + 0.04], { yaw: -s * 0.5 });
    scene.lamp([s * 1.7, 1.6, BACK + 0.55], { reach: 3.4, power: 0.95, group: 1, halo: 0.5 });
  }
  scene.lamp([0, 1.9, 1.5], { reach: 2.6, power: 0.55, group: 1 });

  const paper = [kit.mat("paper red", { surface: "cloth", gain: 1.1, glow: 0.4 }), kit.mat("paper white", { surface: "snow", gain: 1.0, glow: 0.4 }), kit.mat("paper gold", { surface: "light", gain: 1.0, glow: 0.5 })];
  const party = [-1.1, 1.0].map((x) => scene.burst({ at: [x, 1.2, BACK - 0.6], count: 170, mat: paper, r: 0.032, speed: 1.5, gravity: 0.9, seconds: 2.6, spread: 1.2, way: [0, 1, 0.55], wide: 0.6, light: [1, 1, 0, 0] }));
  const turf = scene.burst({ at: [SPOT[0], 0.05, SPOT[2] + 0.03], count: 34, mat: [grass, kit.mat("soil")], r: 0.028, speed: 0.95, gravity: 2.4, seconds: 0.8, spread: 0.9, way: [0, 0.8, 0.6], light: [1, 1, 0, 0.8] });
  const whistle = scene.burst({ at: [J[0] - 0.05, 0.74, J[2] + 0.12], count: 26, mat: kit.mat("whistle", { surface: "snow", gain: 1.2, glow: 0.9, soft: true }), r: 0.028, speed: 0.9, gravity: 0, seconds: 0.7, spread: 0.7, way: [-0.4, 0.4, 1], light: [1, 1, 0, 0] });
  // A shot flies past where it ends: over `bend` half way, and from there to the ground, or into a hand.
  const shot = (to: Vec3, bend: Vec3) => [act.bow(shooter, 1.1, [0.3, 0.02, -0.42]), act.hop(shooter, 0.5, 0.03, { turn: 0.5, after: 0.4 }), act.burst(turf, 0.55), act.go(ball, 4.2, { move: to, turn: -18, after: 0.55 }), act.bow(ball, 1.6, bend, 0.55)];
  /** The keeper stands ready there, and jumps to one side at the right moment. */
  const dive = (x: number, side: -1 | 1) => [act.send(guards, [x, 0, G[2]], 2.7), act.hop(keeper, 1.4, 0.16, { turn: side * -1.25, after: 0.65 }), act.bow(keeper, 1.4, [side * 0.36, 0, 0], 0.65)];
  const cheer = (after: number) => blocks.map((b, i) => act.hop(b, 0.5, 0.13, { after: after + i * 0.05 }));
  scene.spot("Take the penalty", [SPOT[0], 0.12, SPOT[2]], 0.34, ...shot([0.82, 0, LINE - 0.24 - SPOT[2]], [0.3, 0.86, -0.72]), ...dive(-0.15, -1), act.swing(mesh, 1.2, { move: [0, 0, -0.07], after: 1.35 }), goals.goesOn(1.45), act.burst(party[0], 1.5), act.burst(party[1], 1.6), ...cheer(1.5), ...cheer(2.05));
  for (const side of [-1, 1] as const) scene.spot(`Save a shot on the ${side < 0 ? "left" : "right"}`, [side * 0.78, 0.42, LINE + 0.05], 0.36, ...shot([side * 0.5, 0, -1.15], [side * 0.73, 0.5, -0.96]), ...dive(side * 0.2, side), saves.goesOn(1.4), ...cheer(1.45));
  scene.spot("Tip a shot over the bar", [0, 0.84, LINE + 0.05], 0.3, ...shot([0.3, 0.4, -2.28], [-0.15, 0.92, -0.36]), act.send(guards, G, 2.7), act.hop(keeper, 1.2, 0.36, { after: 0.75 }), saves.goesOn(1.4), ...cheer(1.45));
  scene.spot("Start a wave", [0.4, 0.85, BACK - 0.6], 0.6, ...[0, 1.7].flatMap((t) => blocks.map((b, i) => act.hop(b, 0.7, 0.26, { after: t + i * 0.3 }))));
  scene.spot("Wave the big flag", [V[0] + 0.35, V[1] + 0.7, V[2]], 0.42, act.swing(banner, 3, { turn: 0.75 }));
  scene.spot("Show a red card", [J[0], 0.5, J[2]], 0.38, act.go(card, 2.6, { move: [0, 0.32, 0.02] }), act.burst(whistle), act.burst(whistle, 0.75), act.swing(judge, 1.4, { turn: 0.25 }));
  scene.spot("Switch the scoreboard", [0, Y, BOARD[2]], 0.6, act.lamps(0));
  scene.spot("Switch the floodlights", [W, 1.86, BACK - 0.2], 0.36, act.lamps(1));
  return scene;
}
