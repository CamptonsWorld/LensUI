import { comes, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, type Vec3, without } from "../shapes";

export function circus(): Scene {
  const scene = new Scene("circus", "Circus", { rock: "#6B5F86", grass: "#46B88E", wall: "#F6E0B4", roof: "#F0872E", wood: "#A8683C", water: "#3E8CE0", light: "#FFD25A", pine: "#2E2352", cloth: "#DE2F3E", bloom: "#FF8FB4", metal: "#BDB6CC", snow: "#FFF9EE" });
  scene.about = "A striped tent cut open, with everyone in the ring at once.";
  scene.words = "acrobat clown show carnival ringmaster juggler";
  scene.view = { yaw: 0.3, pitch: 0.36, distance: 17, target: [0, 1.08, 0] };
  scene.light = "night";
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("pattern-mandala", { loop: 40, stops: ["#0A0614", "#260B42", "#661C5A", "#B4543F", "#E8A860"] });
  const kit = new Kit(scene, 1884);
  const [red, cream, gold, blue, white, sawdust, orange, green, pink, dark, steel, wood, night] = [kit.mat("cloth"), kit.mat("wall", { gain: 1.06 }), kit.mat("brass", { gain: 1.05 }), kit.mat("water"), kit.mat("white"), kit.mat("sand", { gain: 1.02 }), kit.mat("roof"), kit.mat("leaf"), kit.mat("bloom"), kit.mat("dark"), kit.mat("metal", { gain: 1.15 }), kit.mat("wood"), kit.mat("pine", { gain: 1.1 })];

  // ── a round floor and the ring in the middle of it ──
  const R = 2.34;
  const O: Vec3 = [0, 0, 0.42];
  const RING = 1.3;
  scene.add(cylinder(0, -0.17, 0, R, 0.17, 0.04), (x, y, z, _nx, ny) => {
    if (ny < 0.6) return y > -0.06 ? gold : { mat: fract((Math.atan2(z, x) / 6.2832) * 32) < 0.5 ? red : cream, tone: 0.95 };
    const q = flat(x - O[0], z - O[2]);
    if (q < RING) { const a = Math.atan2(z - O[2], x - O[0]); const star = 0.42 + 0.2 * Math.cos(a * 5 + 1.57); return q < star ? { mat: orange, tone: 0.95 } : { mat: sawdust, tone: 0.95 + 0.14 * noise(x * 14, 0, z * 14) }; }
    return { mat: night, tone: 1.1 + 0.2 * noise(x * 5, 1, z * 5) };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - O[0], z - O[2]) - RING - 0.05) - 0.065, y - 0.15, -y), [O[0], 0.07, O[2]], RING + 0.2), (x, _y, z, _nx, ny) => { const u = fract((Math.atan2(z - O[2], x - O[0]) / 6.2832) * 26); return ny > 0.6 ? { mat: cream, tone: 1 } : u < 0.5 ? red : Math.abs(u - 0.75) < 0.1 ? gold : { mat: blue, tone: 1 }; });

  // ── the tent: its back wall and half of its roof, in stripes ──
  const [EAVE, TOP, CUT] = [1.5, 2.86, -0.32];
  const stripe = (x: number, z: number): number => (fract((Math.atan2(z, x) / 6.2832) * 28) < 0.5 ? red : cream);
  const roofAt = (x: number, z: number) => EAVE + (TOP - EAVE) * (1 - flat(x, z) / R) ** 1.25;
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - R + 0.05) - 0.03, z - CUT, y - EAVE, -y), [0, 0.75, -1.2], 2.45), (x, y, z) => ({ mat: stripe(x, z), tone: 0.72 + 0.24 * (y / EAVE) }));
  scene.add(shape((x, y, z) => Math.max((Math.abs(y - roofAt(x, z)) - 0.04) * 0.62, flat(x, z) - R - 0.03, z - CUT), [0, 2.1, -1.0], 2.6), (x, _y, z) => ({ mat: stripe(x, z), tone: 1 }));
  // The scalloped hem where it is cut open, and a flag on the pole.
  for (let i = 0; i <= 74; i++) { const x = (i / 37 - 1) * Math.sqrt(R * R - CUT * CUT); const y = roofAt(x, CUT); const drop = 0.12 + 0.07 * Math.abs(Math.sin(i * 0.52)); scene.add(box(x, y - drop / 2, CUT + 0.02, 0.034, drop / 2 + 0.02, 0.018), Math.floor(i / 6) % 2 ? gold : blue); }
  scene.add(pole([0, 0, CUT - 0.1], [0, TOP + 0.4, CUT - 0.1], 0.045, 0.026), (_x, y) => (fract(y / 0.3) < 0.5 ? white : { mat: blue, tone: 1 }));
  scene.add(sphere(0, TOP + 0.42, CUT - 0.1, 0.055), gold);
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - TOP - 0.27) - 0.12 * (1 - x / 0.46), -x, Math.abs(z - CUT + 0.1) - 0.014) * 0.85, [0.2, TOP + 0.27, CUT - 0.1], 0.3), red, { sway: (x) => Math.max(0, x) * 1.4 });
  // Bulbs along the hem.
  for (let i = 0; i <= 26; i++) { const x = (i / 13 - 1) * 2.18; scene.add(sphere(x, roofAt(x, CUT) - 0.2, CUT + 0.07, 0.034), kit.mat("lit"), { shadow: false }); }
  for (const x of [-1.5, 0, 1.5]) scene.lamp([x, roofAt(x, CUT) - 0.4, CUT + 0.35], { reach: 2.3, power: 1.25, group: 0 });

  // ── who watches: two rows on benches along the wall, in two groups ──
  const watchers = [0, 1].map(() => scene.part({ pivot: [0, 0, -1.6], move: [0, 0.012, 0], beats: 4 }));
  for (const [row, r, h] of [[0, 1.74, 0.12], [1, 2.04, 0.3]] as const) {
    scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - r) - 0.13, y - h, -y, z + 0.55), [0, h / 2, -1.2], 2.2), (x, _y, z, _nx, ny) => (ny > 0.6 ? { mat: wood, tone: 1.1 } : fract((Math.atan2(z, x) / 6.2832) * 30) < 0.5 ? { mat: blue, tone: 0.9 } : { mat: gold, tone: 0.9 }));
    const n = row ? 12 : 10;
    for (let i = 0; i < n; i++) { const a = Math.PI * (1.12 + 0.76 * ((i + 0.5) / n)); const s = shadeOf(i, row + 4); scene.put(person(kit, { coat: [red, blue, green, orange, pink, white][Math.floor(s * 6)], legs: "dark", hat: s > 0.7 ? "straw" : s > 0.45 ? "cap" : "none", hatMat: [cream, red, blue][i % 3], wave: shadeOf(i, row) > 0.5, sits: true }).add(sphere(0, 0.262, -0.018, 0.056), [dark, wood, gold][(i + row) % 3]), [Math.cos(a) * r, h, Math.sin(a) * r], { yaw: Math.PI / 2 - a + Math.PI, size: 1.0, part: watchers[(i + row) % 2] }); }
  }

  // ── the cannon, who sits in it, and the net on the other side ──
  const C: Vec3 = [-1.78, 0.34, 1.14];
  scene.put(new Thing().add(tipped(without(together(cylinder(0, 0.1, 0, 0.17, 0.34, 0.03), sphere(0, -0.24, 0, 0.17), ring(0, 0.43, 0, 0.17, 0.035)), cylinder(0, 0.4, 0, 0.125, 0.3)), [0, 0, 0], [0, 0, 1], -0.86), (x, y) => { const u = x * Math.sin(0.86) + y * Math.cos(0.86); return u > 0.38 ? gold : fract(u / 0.24 + 0.2) < 0.5 ? blue : { mat: red, tone: 1 }; }).add(together(...[-0.19, 0.19].map((z) => tipped(cylinder(0, -0.16, z, 0.19, 0.03, 0.01), [0, -0.16, z], [1, 0, 0], Math.PI / 2))), (x, y) => (flat(x, y + 0.16) > 0.135 ? gold : fract((Math.atan2(y + 0.16, x) / 6.2832) * 8) < 0.4 ? gold : red)), C);
  const muzzle: Vec3 = [C[0] + 0.32, C[1] + 0.3, C[2]];
  const flyer = scene.part({ pivot: muzzle, axis: [0, 0, 1], near: { reach: 0.42, at: [C[0] + 0.15, C[1] + 0.2, C[2]], move: [0.12, 0.103, 0], stays: 0.8 } });
  // Lying along the barrel, arms ahead.
  const lying = (s: ReturnType<typeof box>) => tipped(s, muzzle, [0, 0, 1], -0.86);
  const m = muzzle;
  const skin = kit.mat("skin", { surface: "wall", gain: 1 });
  scene.add(lying(capsule([m[0], m[1] - 0.12, m[2]], [m[0], m[1] + 0.06, m[2]], 0.068)), { mat: blue, tone: 1.1 }, { part: flyer });
  scene.add(lying(together(capsule([m[0], m[1] - 0.34, m[2] - 0.035], [m[0], m[1] - 0.13, m[2] - 0.035], 0.034), capsule([m[0], m[1] - 0.34, m[2] + 0.035], [m[0], m[1] - 0.13, m[2] + 0.035], 0.034))), white, { part: flyer });
  scene.add(lying(together(capsule([m[0], m[1] + 0.05, m[2] - 0.06], [m[0], m[1] + 0.27, m[2] - 0.06], 0.024), capsule([m[0], m[1] + 0.05, m[2] + 0.06], [m[0], m[1] + 0.27, m[2] + 0.06], 0.024))), skin, { part: flyer });
  scene.add(lying(sphere(m[0], m[1] + 0.16, m[2], 0.07)), (x, y) => ((x - m[0]) * 0.76 + (y - m[1]) * 0.65 > 0.165 ? red : skin), { part: flyer });
  const N: Vec3 = [1.72, 0.42, 1.06];
  for (const [x, z] of [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]]) scene.add(pole([N[0] + x * 1.15, 0, N[2] + z * 1.15], [N[0] + x, N[1] + 0.03, N[2] + z], 0.026), gold);
  scene.add(together(capsule([N[0] - 0.34, N[1], N[2] - 0.3], [N[0] + 0.34, N[1], N[2] - 0.3], 0.02), capsule([N[0] - 0.34, N[1], N[2] + 0.3], [N[0] + 0.34, N[1], N[2] + 0.3], 0.02), capsule([N[0] - 0.34, N[1], N[2] - 0.3], [N[0] - 0.34, N[1], N[2] + 0.3], 0.02), capsule([N[0] + 0.34, N[1], N[2] - 0.3], [N[0] + 0.34, N[1], N[2] + 0.3], 0.02)), red);
  const net = scene.part({ pivot: N });
  for (let i = 0; i <= 9; i++) for (let k = 0; k <= 44; k++) for (const turned of [0, 1]) { const [u, v] = turned ? [k / 22 - 1, i / 4.5 - 1] : [i / 4.5 - 1, k / 22 - 1]; scene.disc({ at: [N[0] + u * 0.33, N[1] - 0.09 * (1 - u * u) * (1 - v * v), N[2] + v * 0.29], faces: [0, 1, 0], r: 0.0135, mat: white, part: net }); }

  // ── the trapeze over the ring, and a tightrope walker's platform ──
  const Z = 0.12;
  const [LEFT, RIGHT] = [-1.62, 1.62];
  for (const x of [LEFT, RIGHT]) {
    scene.add(pole([x, 0, Z], [x, 2.28, Z], 0.04, 0.032), (_x, y) => (fract(y / 0.26) < 0.5 ? red : white));
    scene.add(cylinder(x, 1.62, Z, 0.2, 0.026, 0.01), gold);
  }
  scene.add(capsule([LEFT, 2.26, Z], [RIGHT, 2.26, Z], 0.026), { mat: steel, tone: 1.1 });
  const trapeze = scene.part({ pivot: [0, 2.26, Z], axis: [0, 0, 1], swing: 0.3, beats: 4, near: { reach: 0.5, at: [0, 1.32, Z], turn: 0.4 } });
  const bar = 1.42;
  scene.add(together(pole([-0.17, 2.26, Z], [-0.17, bar, Z], 0.0145), pole([0.17, 2.26, Z], [0.17, bar, Z], 0.0145), capsule([-0.2, bar, Z], [0.2, bar, Z], 0.02)), { mat: white, tone: 1 }, { part: trapeze });
  scene.put(new Thing().add(together(capsule([-0.07, 0, 0], [-0.045, -0.17, 0], 0.021), capsule([0.07, 0, 0], [0.045, -0.17, 0], 0.021)), skin).add(sphere(0, -0.13, 0.01, 0.055), (_x, y) => (y > -0.12 ? dark : skin)).add(melted(0.03, cone(0, -0.27, 0, 0.05, 0.06, 0.09)), { mat: pink, tone: 1.1 }).add(together(capsule([-0.03, -0.36, 0], [-0.05, -0.54, -0.04], 0.026), capsule([0.03, -0.36, 0], [0.06, -0.54, -0.02], 0.026)), white), [0, bar, Z], { size: 1.15, part: trapeze });
  const jumper = scene.part({ pivot: [LEFT, 1.86, Z], axis: [0, 0, 1] });
  scene.put(person(kit, { coat: "leaf", legs: "white", hat: "none", wave: true }).add(sphere(0, 0.388, -0.014, 0.058), gold), [LEFT, 1.65, Z], { yaw: 0.9, size: 1.12, part: jumper });

  // ── in the ring: a ringmaster, a clown on one wheel, a juggler and a strong one ──
  const M: Vec3 = [0.12, 0, 0.98];
  const master = scene.part({ pivot: M, axis: [1, 0, 0] });
  scene.put(person(kit, { coat: "cloth", legs: "white", hat: "none", wave: true }).add(together(cylinder(0, 0.425, 0, 0.082, 0.01, 0.006), cylinder(0, 0.48, 0, 0.056, 0.06, 0.008)), { mat: dark, tone: 1.4 }).add(box(0, 0.24, 0.066, 0.016, 0.06, 0.01), gold), M, { yaw: 0.25, size: 1.4, part: master, looks: 0.9 });
  const U: Vec3 = [O[0], 0, O[2]];
  const cyclist = scene.part({ pivot: U, axis: [0, 1, 0], turns: 1 });
  const K: Vec3 = [U[0] - 0.92, 0, U[2] + 0.2];
  scene.add(tipped(ring(K[0], 0.16, K[2], 0.14, 0.022), [K[0], 0.16, K[2]], [0, 0, 1], Math.PI / 2), dark, { part: cyclist });
  scene.add(pole([K[0], 0.16, K[2]], [K[0], 0.4, K[2]], 0.02), steel, { part: cyclist });
  scene.put(person(kit, { coat: "roof", legs: "water", hat: "none", sits: true, wave: true }).add(together(sphere(-0.062, 0.26, -0.01, 0.036), sphere(0.062, 0.26, -0.01, 0.036)), red).add(sphere(0, 0.235, 0.062, 0.022), red).add(cone(0, 0.335, 0, 0.032, 0.006, 0.05), green), [K[0], 0.38, K[2]], { yaw: 0, size: 1.35, part: cyclist });
  const J: Vec3 = [-0.52, 0, -0.24];
  scene.put(person(kit, { coat: "bloom", legs: "pine", hat: "cap", hatMat: "leaf", wave: true }), J, { yaw: 0.2, size: 1.35 });
  const jugglesAt: Vec3 = [J[0], 0.76, J[2] + 0.12];
  const balls = scene.part({ pivot: jugglesAt, axis: [0, 0, 1], turns: 9 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; scene.add(sphere(jugglesAt[0] + Math.cos(a) * 0.23, jugglesAt[1] + Math.sin(a) * 0.23, jugglesAt[2], 0.043), { mat: [red, gold, blue, green, orange, white][i], tone: 1.15 }, { part: balls }); }
  const S: Vec3 = [0.86, 0, -0.1];
  scene.put(person(kit, { coat: "leaf", legs: "dark", hat: "none" }).add(box(0, 0.345, 0.055, 0.03, 0.009, 0.01), dark), S, { yaw: -0.1, size: 1.6 });
  const weights = scene.part({ pivot: [S[0], 0.34, S[2] + 0.12], axis: [0, 0, 1] });
  scene.add(together(capsule([S[0] - 0.36, 0.34, S[2] + 0.12], [S[0] + 0.36, 0.34, S[2] + 0.12], 0.018), sphere(S[0] - 0.36, 0.34, S[2] + 0.12, 0.1), sphere(S[0] + 0.36, 0.34, S[2] + 0.12, 0.1)), (x) => ({ mat: dark, tone: Math.abs(x - S[0]) < 0.25 ? 2 : 1.5 }), { part: weights });

  // ── another clown, with a few balloons too many ──
  const pale = kit.mat("pale", { surface: "wall", gain: 1, glow: 0.3 });
  const floats = new Thing().with(
    person(kit, { coat: blue, legs: "cloth", hat: "none", skin: pale, wave: true })
      .add(together(sphere(-0.062, 0.4, -0.01, 0.038), sphere(0.062, 0.4, -0.01, 0.038)), orange)
      .add(sphere(0, 0.37, 0.066, 0.022), red)
      .add(together(ellipsoid(-0.035, 0.015, 0.035, 0.036, 0.024, 0.07), ellipsoid(0.035, 0.015, 0.035, 0.036, 0.024, 0.07)), gold)
      .add(together(...[0.2, 0.26].map((y) => sphere(0, y, 0.072 - (y - 0.2) * 0.2, 0.016))), cream),
    [-0.13, -0.78, 0]
  );
  ([[-0.15, 0.03, 0.02, red], [0.14, 0.05, 0.05, gold], [0.0, 0.17, -0.05, green], [-0.02, -0.03, 0.12, pink], [0.12, 0.2, -0.02, cream], [-0.13, 0.22, 0.0, orange]] as const).forEach(([x, y, z, mat]) => {
    floats.add(ellipsoid(x, y, z, 0.098, 0.116, 0.098), (px, py) => ({ mat, tone: px < x - 0.03 && py > y + 0.03 ? 1.45 : 1.1 }));
    for (let u = 0.06; u < 1; u += 0.045) floats.disc({ at: [mix(0, x, u), mix(-0.38, y - 0.1, u), mix(0.02, z, u)], faces: [0, 0.2, 1], r: 0.0105, mat: cream });
  });
  comes(scene, floats, [-0.62, 1.52, 1.72], { yaw: 0.3, size: 1.15, turns: false, rocks: 0.13, bobs: 0.04, beats: 4, from: [-1.75, 1.05, 1.9], to: [1.75, 2.45, 1.95], speed: 0.8, strolls: 11 });

  // A spotlight on each mast, and the pool of light it makes in the ring.
  for (const x of [LEFT, RIGHT]) {
    const from: Vec3 = [x * 0.94, 2.16, Z + 0.1];
    scene.add(tipped(together(cylinder(from[0], from[1], from[2], 0.075, 0.09, 0.02), cylinder(from[0], from[1] - 0.1, from[2], 0.062, 0.02)), from, [0.5, 0, x > 0 ? 1 : -1], -0.75), (_x, y) => (y < from[1] - 0.05 ? kit.mat("lit2") : { mat: dark, tone: 1.6 }));
    scene.lamp([from[0] * 0.95, from[1] - 0.12, from[2] + 0.06], { reach: 0.6, power: 0.4, group: 1, halo: 0.42 });
    scene.lamp([O[0] - x * 0.22, 0.62, O[2] + 0.2], { reach: 1.5, power: 1.35, group: 1 });
  }

  const paper = [kit.mat("paper", { surface: "cloth", gain: 1.1, glow: 0.45 }), kit.mat("paper gold", { surface: "light", gain: 1.05, glow: 0.5 }), kit.mat("paper blue", { surface: "water", gain: 1.2, glow: 0.45 }), kit.mat("paper white", { surface: "snow", gain: 1, glow: 0.4 })];
  const bang = scene.burst({ at: [muzzle[0] + 0.1, muzzle[1] + 0.1, muzzle[2]], count: 60, mat: kit.mat("smoke", { gain: 1.5, glow: 0.2 }), r: 0.075, speed: 0.95, gravity: -0.1, seconds: 1.5, spread: 0.6, way: [0.76, 0.65, 0], wide: 0.06, light: [1, 1, 0.6, 0] });
  const stars = scene.burst({ at: [muzzle[0] + 0.1, muzzle[1] + 0.1, muzzle[2]], count: 70, mat: [paper[1], paper[0]], r: 0.034, speed: 1.9, gravity: 1.8, seconds: 1.2, spread: 0.6, way: [0.76, 0.65, 0], wide: 0.05, light: [1, 1, 0, 0] });
  const party = scene.burst({ at: [M[0], 1.35, M[2] - 0.2], count: 200, mat: paper, r: 0.034, speed: 1.4, gravity: 0.9, seconds: 2.6, spread: 1.4, wide: 0.5, light: [1, 1, 0, 0] });
  const clap = (after: number) => watchers.flatMap((w, i) => [act.hop(w, 0.45, 0.12, { after: after + i * 0.2 }), act.hop(w, 0.45, 0.12, { after: after + 0.55 + i * 0.2 })]);
  const FLY = 5;
  scene.spot("Fire the cannon", [C[0] + 0.1, C[1] + 0.1, C[2]], 0.42, act.burst(bang), act.burst(stars), act.go(flyer, FLY, { move: [N[0] - muzzle[0], N[1] + 0.12 - muzzle[1], N[2] - muzzle[2]], turn: -1.42 }), act.bow(flyer, FLY * 0.38, [0, 1.15, 0]), act.bow(flyer, 0.6, [0, 0.35, 0], FLY * 0.38), act.bow(net, 0.4, [0, -0.1, 0], FLY * 0.38 - 0.12), act.bow(net, 0.3, [0, -0.06, 0], FLY * 0.38 + 0.52), ...clap(1.8));
  scene.spot("Swing the trapeze", [0, bar - 0.2, Z], 0.4, act.swing(trapeze, 4.5, { turn: 0.85 }), ...clap(1.2));
  scene.spot("Turn a somersault", [LEFT + 0.02, 1.95, Z], 0.36, act.go(jumper, 6, { move: [RIGHT - LEFT, 0, 0] }), act.bow(jumper, 6 * 0.38, [0, 0.62, 0]), act.spin(jumper, 6 * 0.38, -3), act.bow(jumper, 6 * 0.38, [0, 0.62, 0], 6 * 0.62), act.spin(jumper, 6 * 0.38, 3, { after: 6 * 0.62 }), ...clap(2.2));
  scene.spot("Race the unicycle", [K[0], 0.45, K[2]], 0.36, act.spin(cyclist, 3.6, 3));
  scene.spot("Juggle the balls faster", [jugglesAt[0], jugglesAt[1] - 0.1, jugglesAt[2]], 0.32, act.spin(balls, 3, 6, { move: [0, 0.22, 0] }));
  scene.spot("Lift the weights", [S[0], 0.4, S[2] + 0.1], 0.34, act.go(weights, 3.4, { move: [0, 0.5, -0.04] }), act.swing(weights, 1.6, { turn: 0.1, after: 1.3 }));
  scene.spot("Ask for applause", [M[0], 0.4, M[2]], 0.32, act.go(master, 1.8, { turn: 0.75 }), act.burst(party, 0.5), ...clap(0.5));
  scene.spot("Switch the tent lights", [1.1, roofAt(1.1, CUT) - 0.15, CUT + 0.1], 0.42, act.lamps(0));
  scene.spot("Switch the spotlights", [RIGHT, 2.2, Z + 0.1], 0.3, act.lamps(1));
  return scene;
}
