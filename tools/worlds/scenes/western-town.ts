import { beast, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, gable, melted, noise, pole, shape, sphere, together, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function westernTown(): Scene {
  const scene = new Scene("western-town", "Western town", { rock: "#A56A50", grass: "#8FA05A", wall: "#F0C88E", roof: "#C8603C", wood: "#A9683F", water: "#4C9FC4", light: "#FFD06A", pine: "#3E5A4C", cloth: "#D6403A", bloom: "#F0A070", metal: "#9AA0B0", snow: "#FFF6E6" });
  scene.about = "Two gunfighters in the street at high noon, a tumbleweed, and someone who cheated at cards.";
  scene.words = "wild west cowboy cowboys desert sheriff duel cactus";
  scene.view = { yaw: 0.3, pitch: 0.36, distance: 17.4, target: [0, 0.62, 0] };
  scene.light = "day";
  scene.sky = skyLike("look-meadow", { stops: ["#3A1A2E", "#8C3A3E", "#D9723F", "#F6B05C", "#FFE4AE"] });
  const kit = new Kit(scene, 74);
  const [wood, dark, cream, white, red, blue, gold, black, sand, steel, green] = [kit.mat("wood"), kit.mat("dark"), kit.mat("wall"), kit.mat("white"), kit.mat("cloth"), kit.mat("water"), kit.mat("brass", { gain: 1 }), kit.mat("black"), kit.mat("sand"), kit.mat("metal", { gain: 1.15 }), kit.mat("pine", { gain: 1.3 })];

  const ground = kit.slab({ w: 2.35, d: 1.5, deep: 0.52, hill: (x, z) => 0.02 * noise(x * 2, 1, z * 2), paint: (x, z) => ({ mat: sand, tone: 0.92 + 0.12 * noise(x * 8, 2, z * 8) - (Math.abs(Math.abs(z - 0.55) - 0.14) < 0.03 ? 0.16 : 0) }) });
  const BACK = -0.95;

  /** A house front of planks, taller than the house behind it. */
  const front = (x: number, w: number, h: number, mat: number, trim: number, door: [number, number, number] | null, d = 0.36) => {
    const s = box(x, h / 2, BACK + d, w, h / 2, 0.045, 0.01);
    scene.add(door ? without(s, box(x + door[0], door[2] / 2, BACK + d, door[1], door[2] / 2, 0.2)) : s, (px, y, _z, _nx, _ny, nz) => {
      if (Math.abs(px - x) > w - 0.06 || y > h - 0.08 || (y > h - 0.34 && y < h - 0.3)) return { mat: trim, tone: 1.05 };
      return { mat, tone: Math.abs(nz) > 0.5 && fract(y / 0.1) < 0.14 ? 0.68 : 0.98 + 0.12 * shadeOf(Math.floor(y / 0.1), x) };
    });
    scene.add(box(x, (h - 0.5) / 2, BACK, w - 0.03, (h - 0.5) / 2, d, 0.01), { mat, tone: 0.8 });
    scene.add(gable(x, h - 0.5, BACK, w, d, 0.2, 0.02), { mat: dark, tone: 1.2 });
    return BACK + d + 0.045;
  };

  // ── the saloon: a balcony, a glass on the sign and two doors that swing ──
  const S = -1.12;
  const face = front(S, 0.92, 1.72, red, cream, [0, 0.2, 0.62]);
  scene.add(box(S, 0.03, face + 0.2, 0.94, 0.04, 0.24, 0.01), (x) => ({ mat: wood, tone: fract(x / 0.12) < 0.1 ? 0.7 : 1.1 }));
  scene.add(together(box(S, 0.8, face + 0.2, 0.94, 0.025, 0.24, 0.006), ...[-0.9, -0.34, 0.34, 0.9].map((x) => pole([S + x, 0, face + 0.4], [S + x, 1.06, face + 0.4], 0.026)), box(S, 1.04, face + 0.41, 0.93, 0.018, 0.02), ...Array.from({ length: 13 }, (_, i) => pole([S - 0.9 + i * 0.15, 0.82, face + 0.41], [S - 0.9 + i * 0.15, 1.04, face + 0.41], 0.014))), cream);
  const lit = kit.mat("lit");
  for (const x of [-0.6, 0.6]) scene.add(box(S + x, 0.42, face, 0.16, 0.17, 0.02), (px, y) => (Math.abs(px - S - x) < 0.014 || Math.abs(px - S - x) > 0.14 || Math.abs(y - 0.42) > 0.15 ? cream : lit), { shadow: false });
  for (const x of [-0.56, 0, 0.56]) scene.add(box(S + x, 1.08, face, 0.13, 0.15, 0.02), (px, y) => (Math.abs(px - S - x) < 0.014 || Math.abs(px - S - x) > 0.11 || Math.abs(y - 1.08) > 0.13 ? cream : lit), { shadow: false });
  scene.add(box(S, 1.52, face + 0.02, 0.5, 0.14, 0.02, 0.01), { mat: green, tone: 1 });
  // A full glass and two cards say what is inside.
  scene.add(together(box(S, 1.51, face + 0.05, 0.055, 0.075, 0.02, 0.01), box(S + 0.075, 1.51, face + 0.05, 0.02, 0.045, 0.014, 0.006)), (_x, y) => (y > 1.555 ? white : { mat: gold, tone: 1.35 }));
  for (const k of [-1, 1]) scene.add(box(S + k * 0.29, 1.52, face + 0.045, 0.055, 0.08, 0.014, 0.006), (x, y) => (flat((x - S - k * 0.29) * 1.1, y - 1.52) < 0.03 ? (k > 0 ? red : black) : white));
  scene.lamp([S, 0.5, face + 0.24], { reach: 1.2, power: 1.0, group: 0 });
  scene.add(box(S, 0.33, face - 0.16, 0.22, 0.33, 0.02), { mat: kit.mat("lit"), tone: 0.7 }, { shadow: false });
  const doors = [-1, 1].map((k) => {
    const part = scene.part({ pivot: [S + k * 0.2, 0.3, face - 0.03], axis: [0, 1, 0], near: { reach: 0.4, at: [S, 0.36, face], turn: k * 0.8, stays: 0.8 } });
    scene.add(box(S + k * 0.1, 0.32, face - 0.03, 0.095, 0.17, 0.014, 0.01), (_x, y) => ({ mat: cream, tone: fract(y / 0.055) < 0.3 ? 0.7 : 1.1 }), { part });
    return part;
  });
  // The one who cheated. A trough waits in the street.
  const TROUGH: Vec3 = [-0.24, 0, 0.36];
  scene.add(without(box(TROUGH[0], 0.12, TROUGH[2], 0.32, 0.12, 0.14, 0.02), box(TROUGH[0], 0.2, TROUGH[2], 0.27, 0.12, 0.1)), (x) => ({ mat: wood, tone: fract(x / 0.11) < 0.12 ? 0.6 : 1 }));
  scene.add(box(TROUGH[0], 0.17, TROUGH[2], 0.27, 0.012, 0.1), { mat: blue, tone: 1.2 });
  const C: Vec3 = [S, 0.06, face - 0.42];
  const cheat = scene.part({ pivot: [C[0], C[1] + 0.22, C[2]], axis: [1, 0, 0], shown: [0, 0.2, 0.9], near: { reach: 0.4, at: [S, 0.36, face], move: [0, 0, 0.3], stays: 0.6 } });
  scene.put(person(kit, { coat: green, legs: "black", hat: "none", wave: true }).add(together(capsule([-0.05, 0.375, 0.055], [0.05, 0.375, 0.055], 0.012), sphere(0, 0.41, -0.012, 0.056)), dark), C, { part: cheat, size: 1.05 });

  // ── the jail, with someone behind bars ──
  const J = 0.42;
  front(J, 0.5, 1.22, cream, wood, [0.2, 0.13, 0.56]);
  scene.add(box(J, 1.0, face + 0.01, 0.2, 0.11, 0.02, 0.01), { mat: dark, tone: 1.1 });
  scene.add(shape((x, y, z) => { const [u, v] = [x - J, y - 1.0]; const a = Math.atan2(u, v); const r = 0.052 + 0.03 * Math.cos(a * 5); return Math.max(flat(u, v) - r, Math.abs(z - face - 0.04) - 0.014) * 0.6; }, [J, 1.0, face + 0.04], 0.1), { mat: gold, tone: 1.4 });
  const cell: Vec3 = [J - 0.2, 0.42, face];
  scene.add(box(cell[0], cell[1], face - 0.01, 0.15, 0.13, 0.03), { mat: black, tone: 1 }, { shadow: false });
  const outlaw = scene.part({ pivot: [cell[0], 0.36, face + 0.02], axis: [0, 0, 1], swing: 0.12, beats: 4 });
  const skin = kit.mat("skin", { surface: "wall", gain: 1.05, glow: 0.25 });
  scene.add(sphere(cell[0], cell[1] - 0.01, face + 0.03, 0.062), (_x, y) => (y > cell[1] + 0.02 ? dark : y < cell[1] - 0.02 ? red : skin), { part: outlaw });
  const bars = scene.part({ pivot: [cell[0], cell[1], face + 0.08], axis: [0, 0, 1] });
  scene.add(together(...[-0.1, -0.035, 0.035, 0.1].map((x) => pole([cell[0] + x, cell[1] - 0.15, face + 0.09], [cell[0] + x, cell[1] + 0.15, face + 0.09], 0.014)), box(cell[0], cell[1] + 0.15, face + 0.08, 0.17, 0.018, 0.02), box(cell[0], cell[1] - 0.15, face + 0.08, 0.17, 0.018, 0.02)), steel, { part: bars });
  scene.add(box(J + 0.2, 0.28, face - 0.12, 0.13, 0.28, 0.02), { mat: dark, tone: 0.8 });
  scene.put(kit.barrel(0.3), [J + 0.62, 0, face + 0.08]);
  scene.put(kit.barrel(0.26), [J + 0.66, 0, face + 0.34]);

  // ── a water tower, cacti and a horse at the rail ──
  const T: Vec3 = [1.72, 0, -0.72];
  for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) scene.add(pole([T[0] + x * 1.25, 0, T[2] + z * 1.25], [T[0] + x, 1.12, T[2] + z], 0.03), wood);
  for (const z of [-0.27, 0.27]) scene.add(together(pole([T[0] - 0.28, 0.25, T[2] + z], [T[0] + 0.25, 0.95, T[2] + z], 0.016), pole([T[0] + 0.28, 0.25, T[2] + z], [T[0] - 0.25, 0.95, T[2] + z], 0.016)), { mat: wood, tone: 0.8 });
  scene.add(together(cylinder(T[0], 1.14, T[2], 0.44, 0.03, 0.01), cylinder(T[0], 1.45, T[2], 0.38, 0.3, 0.01)), (x, y, z) => (Math.abs(y - 1.3) < 0.022 || Math.abs(y - 1.62) < 0.022 ? steel : { mat: wood, tone: fract((Math.atan2(z - T[2], x - T[0]) / 6.2832) * 20) < 0.12 ? 0.65 : 1.1 }));
  scene.add(lathe([T[0], 1.75, T[2]], [[0, 0.46], [0.24, 0.02]]), { mat: kit.mat("roof"), tone: 1 });
  const spout: Vec3 = [T[0] - 0.42, 1.06, T[2] + 0.36];
  scene.add(capsule([T[0] - 0.2, 1.2, T[2] + 0.2], spout, 0.045), steel);
  scene.put(new Thing().add(without(cylinder(0, 0.13, 0, 0.17, 0.13, 0.01), cylinder(0, 0.2, 0, 0.13, 0.14)), (_x, y) => (Math.abs(y - 0.18) < 0.018 ? steel : wood)).add(cylinder(0, 0.19, 0, 0.13, 0.012), { mat: blue, tone: 1.2 }), [spout[0] - 0.12, 0, spout[2] + 0.12]);
  const H: Vec3 = [1.08, 0, 0.12];
  const horse = scene.part({ pivot: [H[0] + 0.24, 0.06, H[2] - 0.04], axis: [0, 0, 1], near: { reach: 0.4, at: [H[0], 0.5, H[2]], turn: -0.14 } });
  scene.put(beast(kit, { coat: "roof", long: 0.27, wide: 0.12, deep: 0.13, legs: 0.3, thick: 0.034, neck: [0.1, 0.26], head: 0.105, tail: "long", ears: "up", paint: (_x, y, z) => ({ mat: kit.mat("roof", { grain: 0.06 }), tone: y < 0.12 ? 1.5 : z < -0.2 && y > 0.3 ? 0.6 : 0.95 }) }).add(melted(0.03, ellipsoid(0, 0.56, 0, 0.1, 0.045, 0.11), box(0, 0.45, 0, 0.13, 0.09, 0.07, 0.02)), (_x, y) => (y > 0.53 ? { mat: dark, tone: 1.2 } : blue)).add(capsule([0, 0.62, 0.2], [0, 0.8, 0.3], 0.035), dark), H, { yaw: -Math.PI / 2 + 0.15, size: 1.05, part: horse });
  scene.put(kit.fence([[0.66, 0, 0.5], [1.3, 0, 0.5]], { h: 0.36, rails: [0.32] }), [0, 0, -0.42]);
  for (const [x, z, h, arms] of [[2.08, 0.42, 0.78, 2], [-2.12, 1.1, 0.6, 2], [0.62, 1.28, 0.34, 1]] as const) scene.put(kit.cactus(h, arms), [x, ground(x, z), z]);
  for (const [x, z, r] of [[1.9, 1.15, 0.16], [2.1, 0.98, 0.1], [-1.55, 1.3, 0.1], [0.2, 1.32, 0.08]] as const) scene.put(kit.boulder(r, Math.round(x * 9) + 30), [x, ground(x, z), z]);

  // ── two in the street ──
  const gun = (t: Thing) => t.add(melted(0.01, capsule([0.1, 0.25, 0.1], [0.1, 0.27, 0.24], 0.02), capsule([0.1, 0.25, 0.1], [0.1, 0.19, 0.09], 0.02)), black).add(capsule([0.06, 0.275, 0.01], [0.1, 0.25, 0.1], 0.024), skin);
  const hat = (mat: number) => new Thing().add(together(ellipsoid(0, 0.408, 0, 0.115, 0.016, 0.1), melted(0.02, ellipsoid(0, 0.445, 0, 0.058, 0.05, 0.05))), mat);
  const left: Vec3 = [-0.86, 0, 1.0];
  const right: Vec3 = [1.12, 0, 0.94];
  const good = scene.part({ pivot: left, axis: [0, 0, 1] });
  scene.put(gun(person(kit, { coat: "white", legs: "water", hat: "none" })).with(hat(cream)).add(capsule([-0.04, 0.32, 0.04], [0.04, 0.32, 0.04], 0.02), red), left, { yaw: Math.PI / 2 - 0.12, size: 1.3, part: good, looks: 0.5 });
  const bad = scene.part({ pivot: right, axis: [0, 0, 1] });
  scene.put(gun(person(kit, { coat: "black", legs: "dark", hat: "none" })), right, { yaw: -Math.PI / 2 - 0.12, size: 1.3, part: bad, looks: 0.5 });
  const lost = scene.part({ pivot: [right[0], 0.56, right[2]], axis: [1, 0, 0] });
  scene.put(hat(black), right, { yaw: -Math.PI / 2, size: 1.3, part: lost });
  scene.watches(lost, right, -Math.PI / 2 - 0.12, 0.5);

  // ── a tumbleweed, and a vulture on the saloon ──
  const W: Vec3 = [-1.72, 0.17, 1.2];
  const weed = scene.part({ pivot: W, axis: [0, 0, 1], near: { reach: 0.34, move: [0.2, 0.02, 0], turn: -1.3 } });
  const straw = kit.mat("straw", { surface: "light", gain: 0.6, grain: 0.2 });
  for (let i = 0; i < 130; i++) { const [a, b] = [shadeOf(i, 1) * 6.283, Math.acos(2 * shadeOf(i, 2) - 1)]; const n: Vec3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; const r = 0.1 + 0.07 * shadeOf(i, 3); scene.disc({ at: [W[0] + n[0] * r, W[1] + n[1] * r, W[2] + n[2] * r], faces: n, r: 0.03, mat: straw, tone: 0.7 + 0.5 * shadeOf(i, 4), part: weed }); }
  scene.add(shape((x, y, z) => { const d = flat(flat(x - W[0], y - W[1]), z - W[2]); return Math.max(Math.abs(d - 0.12) - 0.02, 0.12 - Math.abs(noise(x * 11, y * 11, z * 11)) - 0.1) * 0.6; }, W, 0.17), { mat: straw, tone: 0.9 }, { part: weed });
  const V: Vec3 = [S + 0.62, 1.74, face - 0.02];
  const sits = kit.bird("dark", "black", "brass").add(sphere(0, 0.22, 0.07, 0.035), kit.mat("bloom"));
  const { who: vulture } = flies(scene, birdOf(kit, { coat: "dark", belly: "black", head: "bloom", tips: "black", bill: "hook", neck: 0.4, span: 1.35, broad: 1.45 }), V, { yaw: 0.7, size: 1.3, rest: new Thing().with(sits, [0, 0, 0], 0, 0.88), flaps: 0.4, beats: 11, from: [-2.0, 0.95, 1.55], to: [2.0, 2.15, 1.6], speed: 1.5, strolls: 24 });

  const flash = [kit.mat("flash", { surface: "light", gain: 1.15, glow: 1, soft: true }), kit.mat("smoke")];
  const muzzle = (p: Vec3, way: number): Vec3 => [p[0] + way * 0.36, 0.36, p[2] - 0.12];
  const bangs = [[left, 1], [right, -1]].map(([p, way]) => scene.burst({ at: muzzle(p as Vec3, way as number), count: 46, mat: flash, r: 0.04, speed: 0.8, gravity: -0.2, seconds: 0.7, spread: 0.35, way: [way as number, 0.15, 0], light: [1, 1, 0, 0] }));
  const splash = scene.burst({ at: [TROUGH[0], 0.22, TROUGH[2]], count: 150, mat: kit.mat("splash"), r: 0.034, speed: 1.5, gravity: 2.6, seconds: 1.2, spread: 0.6, wide: 0.12, light: [1, 0.9, 0, 0] });
  const pour = scene.burst({ at: spout, count: 260, mat: kit.mat("splash"), r: 0.045, speed: 0.5, gravity: 2.6, seconds: 0.85, spread: 0.08, wide: 0.03, way: [-0.35, -1, 0.35], light: [1, 0.9, 0, 0] });
  const boom = scene.burst({ at: [cell[0], cell[1], face + 0.12], count: 120, mat: [flash[0], flash[1], sand], r: 0.05, speed: 1.1, gravity: 0.8, seconds: 1.4, spread: 0.7, wide: 0.12, way: [0.1, 0.4, 1], light: [1, 1, 0, 0] });
  const FLY = 5;
  scene.spot("Start the showdown", [0.2, 0.34, 0.98], 0.42, act.burst(bangs[0], 0.5), act.burst(bangs[1], 0.62), act.swing(good, 1.2, { turn: 0.12, after: 0.5 }), act.swing(bad, 1.6, { turn: -0.26, after: 0.6 }), act.go(lost, 4.4, { move: [0.42, -0.42, 0.12], after: 0.6 }), act.bow(lost, 4.4 * 0.38, [0, 0.75, 0], 0.6), act.spin(lost, 4.4 * 0.38, 2, { after: 0.6 }));
  scene.spot("Throw the cheat out", [S, 0.4, face], 0.34, act.go(cheat, FLY, { move: [TROUGH[0] - C[0], 0.04, TROUGH[2] - C[2]] }), act.bow(cheat, FLY * 0.38, [0, 0.42, 0]), act.spin(cheat, FLY * 0.38, 1), act.burst(splash, FLY * 0.36), act.swing(doors[0], 2, { turn: -1.3, after: 0.25 }), act.swing(doors[1], 2, { turn: 1.3, after: 0.25 }));
  scene.spot("Make the horse rear up", [H[0], 0.5, H[2]], 0.36, act.go(horse, 1.9, { turn: -0.62 }), act.hop(horse, 0.3, 0.05, { after: 1.85 }));
  scene.spot("Roll the tumbleweed", W, 0.28, act.go(weed, 7, { move: [3.5, 0, 0.06] }), act.spin(weed, 7 * 0.38, -3), act.spin(weed, 7 * 0.38, 3, { after: 7 * 0.62 }), ...[0.2, 0.8, 1.5].map((t) => act.hop(weed, 0.55, 0.22, { after: t })));
  scene.spot("Break out of jail", cell, 0.24, act.burst(boom), act.go(bars, 4, { move: [0.12, -0.36, 0.3], turn: 1.4 }), act.hop(outlaw, 0.5, 0.05, { after: 0.7 }), act.swing(outlaw, 2.6, { turn: 0.5, after: 0.6 }));
  scene.spot("Empty the water tower", [T[0], 1.42, T[2] + 0.2], 0.42, act.burst(pour), act.burst(pour, 0.5), act.burst(pour, 1.0), act.burst(pour, 1.5), act.burst(pour, 2.0));
  scene.spot("Scare the vulture", { who: vulture, at: [V[0], V[1] + 0.14, V[2]] }, 0.3, act.send(vulture, [-1.9, 2.1, 1.55], 2.4), act.send(vulture, [1.9, 1.8, 1.55], 2.8, 2.4));
  scene.spot("Switch the saloon lights", [S + 0.02, 1.08, face], 0.3, act.lamps(0));
  return scene;
}
