import { leaper } from "../animals";
import { burstOf, lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, together, uneven, type Vec3 } from "../shapes";
import { flies } from "../wings";

export function bonsai(): Scene {
  const scene = new Scene("bonsai", "Bonsai", { rock: "#76706C", grass: "#7F9E4C", wall: "#F6E9D0", roof: "#D43B2C", wood: "#75492F", water: "#1F97A6", light: "#FFC95E", pine: "#2D5B49", cloth: "#F27A33", bloom: "#F4B0A2", metal: "#4C5160", snow: "#FFFCF2" });
  scene.about = "A red maple in a blue pot, the small people who look after it, and a paper crane that flies to your pointer.";
  scene.words = "japan japanese garden pond calm autumn bridge";
  scene.view = { yaw: 0.32, pitch: 0.26, distance: 17, target: [0, 1.0, 0] };
  scene.light = "day";
  scene.key = [-0.55, 0.62, 0.58];
  scene.sky = skyLike("lens-aperture", { handles: [{ x: 0.5, y: 0.46 }], stops: ["#F2CFA8", "#F0BE92", "#EC9E70", "#E47448", "#C93A24"] });
  const kit = new Kit(scene, 808);
  const [red, orange, gold, white, black, iron, bark, glaze, moss, paper] = [kit.mat("maple", { surface: "roof", gain: 0.92, grain: 0.14 }), kit.mat("maple gold", { surface: "cloth", gain: 0.92, grain: 0.12 }), kit.mat("brass"), kit.mat("white"), kit.mat("black"), kit.mat("metal", { gain: 0.8 }), kit.mat("wood"), kit.mat("glaze", { surface: "water", gain: 1.02, grain: 0.05 }), kit.mat("grass"), kit.mat("wall")];

  // ── a low table of black lacquer with a red edge ──
  const lacquer = kit.mat("lacquer", { surface: "metal", gain: 0.55, grain: 0.04 });
  scene.add(box(0, -0.09, 0, 2.42, 0.09, 1.5, 0.04), (x, y, z, _nx, ny) => (ny < 0.5 && Math.abs(y + 0.08) < 0.03 ? kit.mat("cloth") : { mat: lacquer, tone: 0.95 + (ny > 0.5 ? 0.35 * Math.exp(-Math.pow((x * 0.5 - z * 0.9 + 1.1) / 0.28, 2)) : 0) }));
  scene.add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => melted(0.04, capsule([x * 2.15, -0.2, z * 1.25], [x * 2.22, -0.42, z * 1.32], 0.075), sphere(x * 2.18, -0.48, z * 1.28, 0.08))))), lacquer);

  // ── the pot, and the hill in it ──
  const [LONG, WIDE, TOP] = [1.2, 0.74, 0.42];
  const oval = (x: number, z: number) => Math.pow(Math.pow(Math.abs(x) / LONG, 2.6) + Math.pow(Math.abs(z) / WIDE, 2.6), 1 / 2.6);
  scene.add(shape((x, y, z) => { const v = clamp((y - 0.08) / (TOP - 0.08), 0, 1); const grow = 0.84 + 0.13 * v + (v > 0.86 ? 0.05 : 0); return Math.max((oval(x, z) - grow) * 0.62, 0.08 - y, y - TOP, v > 0.8 ? (0.9 - oval(x, z)) * 0.62 : -1) * 0.85; }, [0, 0.25, 0], 1.45), (x, y, z) => ({ mat: glaze, tone: y > TOP - 0.05 ? 1.22 : 0.86 + 0.32 * clamp((y - 0.1 - 0.09 * noise(x * 5, 2, z * 5)) * 3.4, 0, 1) }));
  scene.add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => box(x * 0.72, 0.045, z * 0.4, 0.13, 0.045, 0.08, 0.02)))), { mat: glaze, tone: 0.75 });
  const POND: [number, number] = [0.62, 0.34];
  const wet = (x: number, z: number) => flat((x - POND[0]) / 1.35, z - POND[1]) - 0.2;
  const hill = (x: number, z: number) => TOP - 0.03 + 0.17 * Math.exp(-Math.pow(flat(x + 0.2, z + 0.1) / 0.42, 2)) + 0.07 * Math.exp(-Math.pow(flat(x + 0.72, z - 0.2) / 0.3, 2)) + 0.03 * noise(x * 4, 1, z * 4) - 0.09 * clamp(-wet(x, z) / 0.05, 0, 1);
  scene.add(shape((x, y, z) => Math.max(y - hill(x, z), (oval(x, z) - 0.92) * 0.62, TOP - 0.16 - y) * 0.8, [0, TOP, 0], 1.3), (x, _y, z) => (wet(x, z) < 0.05 ? { mat: kit.mat("stone"), tone: 0.9 } : { mat: moss, tone: 0.92 + 0.3 * noise(x * 5, 3, z * 5) }));
  scene.add(shape((x, y, z) => Math.max(wet(x, z), Math.abs(y - TOP + 0.035) - 0.018), [POND[0], TOP, POND[1]], 0.36), (x, _y, z) => ({ mat: kit.mat("water"), tone: 0.95 + 0.16 * Math.sin(flat(x - POND[0], z - POND[1]) * 40) }));
  const at = (x: number, z: number, up = 0): Vec3 => [x, hill(x, z) + up, z];
  for (const [x, z, r] of [[0.3, 0.44, 0.07], [0.88, 0.12, 0.09], [-0.42, 0.42, 0.06], [0.1, -0.42, 0.1]] as const) scene.put(kit.boulder(r, x * 9, { moss: null }), at(x, z, -0.01));

  // ── the tree ──
  const trunk: [Vec3, number][] = [[at(-0.26, -0.08, -0.05), 0.2], [[-0.16, 0.72, -0.05], 0.15], [[0.12, 0.95, -0.02], 0.128], [[0.22, 1.2, -0.05], 0.105], [[-0.02, 1.46, -0.06], 0.085], [[-0.08, 1.7, -0.04], 0.06], [[0.05, 1.95, -0.02], 0.04]];
  const boughs: [Vec3, Vec3, number][] = [[[0.14, 0.98, 0], [0.92, 1.1, 0.12], 0.05], [[0.1, 1.32, -0.04], [-0.8, 1.38, 0.08], 0.05], [[0.06, 1.38, -0.05], [0.55, 1.62, -0.2], 0.04], [[-0.05, 1.62, -0.05], [-0.45, 1.84, -0.05], 0.036], [[-0.12, 0.8, -0.04], [-0.62, 0.96, -0.3], 0.04]];
  const roots = [0.4, 1.5, 2.7, 3.9, 5.1].map((a) => capsule(at(-0.26 + 0.1 * Math.cos(a), -0.08 + 0.1 * Math.sin(a), 0.06), at(-0.26 + 0.36 * Math.cos(a), -0.08 + 0.3 * Math.sin(a), -0.02), 0.045));
  scene.add(melted(0.07, ...trunk.slice(1).map(([p, r], i) => pole(trunk[i][0], p, trunk[i][1], r)), ...boughs.map(([a, b, r]) => pole(a, b, r, r * 0.55)), ...roots), (x, y, z) => ({ mat: bark, tone: 0.84 + 0.26 * noise(x * 13, y * 4, z * 13) + (x < -0.2 ? 0.1 : 0) }));
  const pads: [number, number, number, number, number][] = [[0.98, 1.2, 0.12, 0.44, 0.36], [-0.86, 1.48, 0.08, 0.48, 0.38], [0.58, 1.74, -0.18, 0.4, 0.33], [-0.48, 1.94, -0.04, 0.38, 0.33], [0.08, 2.16, 0, 0.36, 0.31], [-0.68, 1.06, -0.34, 0.27, 0.23]];
  const crown = scene.part({ pivot: [-0.1, 0.6, 0], axis: [0.2, 0, 1], swing: 0.012, beats: 2 });
  pads.forEach(([x, y, z, a, b], i) => {
    const puffs = Array.from({ length: 9 }, (_, k) => { const t = k * 2.4; const r = k ? 0.62 : 0; return ellipsoid(x + Math.cos(t) * a * r, y + (k ? 0 : 0.05), z + Math.sin(t) * b * r, a * 0.44, 0.115, b * 0.46); });
    scene.add(uneven(melted(0.05, ...puffs), 0.03, 11, i), (px, py, pz, _nx, ny) => { const s = noise(px * 9 + i, py * 9, pz * 9); return { mat: s > 0.28 ? orange : red, tone: 0.84 + 0.3 * ny + 0.26 * s }; }, { part: crown });
    for (let k = 0; k < 80; k++) { const t = kit.rnd() * 6.283; const r = Math.sqrt(kit.rnd()); scene.disc({ at: [x + Math.cos(t) * a * r, y + 0.13 - 0.1 * r * r + 0.03 * kit.rnd(), z + Math.sin(t) * b * r], faces: [Math.cos(t) * 0.5, 1, Math.sin(t) * 0.5], r: 0.03, mat: kit.rnd() < 0.35 ? gold : k % 2 ? orange : red, part: crown, tone: 1.05 }); }
  });
  kit.falling(26, [1.5, 0.9], () => 0.03, ["cloth", "brass"], { r: 0.03, height: 2, sway: 0.09, wind: 0.2, times: 1 });
  const leaves = scene.burst({ at: [0.05, 1.75, 0.1], count: 190, mat: [red, orange, gold], r: 0.036, speed: 0.6, gravity: 0.75, seconds: 3, spread: 2.2, up: 0.4, wide: 0.75 });

  // ── a tea house, a stone lantern, a bridge over the pond ──
  const T: Vec3 = at(-0.72, 0.24, 0.03);
  scene.put(kit.house({ w: 0.17, d: 0.13, h: 0.25, roof: 0.11, eave: 0.06, walls: "plaster", roofMat: kit.mat("pine"), door: 0, windows: [["right", 0, 0.13, 0.04, 0.04]] }), T, { yaw: 0.45 });
  const S: Vec3 = at(-0.3, 0.44, -0.01);
  const stone = kit.mat("stone");
  scene.add(together(cylinder(S[0], S[1] + 0.02, S[2], 0.06, 0.02), pole([S[0], S[1], S[2]], [S[0], S[1] + 0.12, S[2]], 0.03), box(S[0], S[1] + 0.13, S[2], 0.055, 0.014, 0.055), cone(S[0], S[1] + 0.235, S[2], 0.092, 0.02, 0.03), sphere(S[0], S[1] + 0.275, S[2], 0.022)), { mat: stone, tone: 0.95 });
  scene.add(box(S[0], S[1] + 0.175, S[2], 0.042, 0.035, 0.042, 0.006), kit.mat("lit"));
  scene.lamp([S[0], S[1] + 0.18, S[2] + 0.07], { reach: 0.6, power: 1.1, halo: 0.45 });
  scene.lamp([T[0] + 0.12, T[1] + 0.12, T[2] + 0.22], { reach: 0.4, power: 0.8, halo: 0.2 });
  // A bridge without a rail, so the pond stays in sight.
  scene.put(new Thing().add(shape((x, y, z) => { const u = x / 0.34; return Math.max(Math.abs(y - 0.11 * (1 - u * u)) - 0.018, Math.abs(x) - 0.34, Math.abs(z) - 0.055) * 0.8; }, [0, 0.05, 0], 0.38), (x) => ({ mat: red, tone: fract(x / 0.075) < 0.2 ? 0.75 : 1.05 })), [POND[0], TOP - 0.015, POND[1] - 0.09], { yaw: 0.12 });
  const koi = leaper(scene, kit.fish(0.27, kit.mat("koi", { surface: "cloth", gain: 1.1, glow: 0.35 }), "white"), [POND[0], TOP - 0.06, POND[1] + 0.1], 0.27, { yaw: 1.5 });
  const drops = scene.burst({ at: [POND[0] - 0.12, TOP, POND[1] + 0.05], count: 46, mat: [kit.mat("foam"), kit.mat("water")], r: 0.02, speed: 0.75, gravity: 2.2, seconds: 0.95, spread: 0.6, wide: 0.05 });

  // ── somebody with shears on a ladder, and somebody on a swing ──
  const ladder: [Vec3, Vec3] = [at(-1.02, 0.4, -0.02), [-0.92, 1.36, 0.28]];
  scene.add(together(...[-0.055, 0.055].map((d) => pole([ladder[0][0] + d, ladder[0][1], ladder[0][2]], [ladder[1][0] + d, ladder[1][1], ladder[1][2]], 0.012)), ...Array.from({ length: 8 }, (_, i) => { const u = (i + 0.7) / 8.4; const p: Vec3 = [mix(ladder[0][0], ladder[1][0], u), mix(ladder[0][1], ladder[1][1], u), mix(ladder[0][2], ladder[1][2], u)]; return pole([p[0] - 0.055, p[1], p[2]], [p[0] + 0.055, p[1], p[2]], 0.01); })), { mat: bark, tone: 1.3 });
  const G: Vec3 = [-0.965, 0.92, 0.42];
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "straw", hatMat: "wall" }), G, { yaw: 2.6, size: 0.92 });
  const shears = scene.part({ pivot: [G[0] + 0.03, G[1] + 0.3, G[2] - 0.02], axis: [0, 0, 1], near: { reach: 0.34, turn: -0.3 } });
  scene.add(together(capsule([G[0] + 0.05, G[1] + 0.24, G[2] - 0.01], [G[0] + 0.12, G[1] + 0.36, G[2] - 0.05], 0.022), pole([G[0] + 0.11, G[1] + 0.36, G[2] - 0.05], [G[0] + 0.17, G[1] + 0.52, G[2] - 0.08], 0.012, 0.018), pole([G[0] + 0.13, G[1] + 0.35, G[2] - 0.05], [G[0] + 0.11, G[1] + 0.54, G[2] - 0.08], 0.012, 0.018)), (_x, y) => (y > G[1] + 0.37 ? kit.mat("metal", { gain: 1.3 }) : kit.mat("water")), { part: shears, shadow: false });
  const cut = scene.burst({ at: [-0.8, 1.46, 0.36], count: 46, mat: [red, orange], r: 0.032, speed: 0.55, gravity: 1.5, seconds: 1.7, spread: 1, wide: 0.12 });
  const hang: Vec3 = [0.86, 1.1, 0.16];
  const swing = scene.part({ pivot: hang, axis: [0, 0, 1], swing: 0.12, beats: 5, near: { reach: 0.4, at: [hang[0], hang[1] - 0.32, hang[2]], turn: 0.4 } });
  scene.add(together(pole([hang[0], hang[1], hang[2] - 0.06], [hang[0], hang[1] - 0.46, hang[2] - 0.06], 0.009), pole([hang[0], hang[1], hang[2] + 0.06], [hang[0], hang[1] - 0.46, hang[2] + 0.06], 0.009), box(hang[0], hang[1] - 0.46, hang[2], 0.04, 0.012, 0.085)), { mat: bark, tone: 1.25 }, { part: swing });
  scene.put(person(kit, { coat: "bloom", legs: "wall", hat: "none", sits: true }).add(together(sphere(0, 0.27, -0.02, 0.058), sphere(-0.055, 0.29, -0.02, 0.026), sphere(0.055, 0.29, -0.02, 0.026)), black), [hang[0], hang[1] - 0.47, hang[2]], { yaw: 1.2, size: 0.92, part: swing });

  // ── tea on the right: an iron pot and a bowl ──
  const P: Vec3 = [1.86, 0, 0.3];
  const pour = scene.part({ pivot: [P[0], 0.22, P[2]], axis: [-0.55, 0, 0.83], near: { reach: 0.46, turn: 0.16, move: [-0.02, 0.05, 0.02] } });
  scene.add(melted(0.03, lathe(P, [[0.01, 0.17], [0.06, 0.24], [0.16, 0.27], [0.28, 0.2], [0.32, 0.1]]), pole([P[0] - 0.2, 0.16, P[2] + 0.13], [P[0] - 0.34, 0.32, P[2] + 0.22], 0.04, 0.026)), (x, y, z) => ({ mat: iron, tone: fract(y / 0.055 + fract((Math.atan2(z - P[2], x - P[0]) / 6.2832) * 14) * 0.5) < 0.24 ? 1.25 : 0.9 }), { part: pour });
  scene.add(together(sphere(P[0], 0.35, P[2], 0.03), ...Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI; const b = ((i + 1) / 7) * Math.PI; return capsule([P[0] + Math.cos(a) * 0.17, 0.27 + Math.sin(a) * 0.24, P[2]], [P[0] + Math.cos(b) * 0.17, 0.27 + Math.sin(b) * 0.24, P[2]], 0.016); })), gold, { part: pour });
  const B: Vec3 = [1.3, 0, 0.98];
  scene.add(lathe(B, [[0.01, 0.08], [0.05, 0.13], [0.15, 0.165]]), (_x, y, _z, _nx, ny) => (ny > 0.6 && y > 0.1 ? { mat: kit.mat("leaf"), tone: 1.1 } : y > 0.12 ? white : { mat: kit.mat("water"), tone: 0.9 }));
  scene.put(kit.steam(12), [B[0], 0.17, B[2]]);
  const stream = burstOf(scene, { speed: 0.02, gravity: 0, seconds: 2.2 }, Array.from({ length: 60 }, (_, i) => { const u = i / 60; return { at: [mix(1.42, B[0], u) + 0.008 * Math.sin(i), mix(0.66, 0.16, u * u), mix(0.74, B[2], u)] as Vec3, faces: [0, -1, 0.4] as Vec3, r: 0.024, mat: kit.mat("leaf"), start: u * 0.9, light: [1, 0.9, 0.2, 0] as [number, number, number, number] }; }));

  // ── a sheet of paper, a brush, and the mountain it paints ──
  const [ax, az] = [-1.62, 0.78];
  scene.add(box(ax, 0.012, az, 0.52, 0.012, 0.36, 0.004), (x, _y, z) => { const [u, v] = [x - ax, z - az]; return u > 0.36 && u < 0.43 && v > 0.2 && v < 0.28 ? red : { mat: paper, tone: 1.12 }; });
  scene.add(together(box(ax - 0.5, 0.03, az, 0.016, 0.018, 0.38, 0.008), box(ax + 0.5, 0.03, az, 0.016, 0.018, 0.38, 0.008)), bark);
  const brush = scene.part({ pivot: [ax + 0.66, 0.04, az + 0.1], axis: [0, 0, 1], near: { reach: 0.4, at: [ax + 0.7, 0.3, az + 0.06], move: [0, 0.07, 0], turn: 0.18 } });
  scene.add(together(pole([ax + 0.66, 0.1, az + 0.1], [ax + 0.76, 0.52, az + 0.02], 0.018), cone(ax + 0.655, 0.07, az + 0.105, 0.004, 0.026, 0.05)), (_x, y) => (y < 0.12 ? black : y < 0.16 ? gold : { mat: kit.mat("bamboo", { surface: "light", gain: 0.72 }), tone: 1 }), { part: brush });
  scene.add(lathe([ax + 0.66, 0, az + 0.1], [[0.005, 0.1], [0.05, 0.11]]), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? black : iron));
  const ridge = (u: number) => 0.2 - 0.36 * Math.exp(-Math.pow((u + 0.08) / 0.13, 2)) - 0.2 * Math.exp(-Math.pow((u - 0.2) / 0.1, 2));
  const inkMat = kit.mat("ink", { surface: "metal", gain: 0.2 });
  const strokes = [...Array.from({ length: 78 }, (_, i) => { const u = -0.4 + (i / 77) * 0.76; return [u, ridge(u), 0.026, inkMat, (i / 77) * 0.8] as const; }), ...Array.from({ length: 34 }, (_, i) => { const u = -0.2 + 0.24 * (i / 33); return [u, ridge(u) + 0.075 + 0.02 * Math.sin(i), 0.03, kit.mat("wash", { surface: "metal", gain: 0.85 }), 0.4 + (i / 33) * 0.4] as const; }), ...Array.from({ length: 24 }, (_, i) => { const a = i * 2.4; const r = 0.052 * Math.sqrt(i / 24); return [0.32 + Math.cos(a) * r, -0.21 + Math.sin(a) * r, 0.024, red, 0.88 + i / 240] as const; })];
  const painting = burstOf(scene, { speed: 0.001, gravity: 0, seconds: 9 }, strokes.map(([u, v, r, mat, start]) => ({ at: [ax + u, 0.034, az + v] as Vec3, faces: [0, 1, 0] as Vec3, r, mat, start, light: [1, 0.9, 0, 0] as [number, number, number, number] })));

  // ── a lucky cat with a paw that greets, and a paper crane ──
  const C: Vec3 = [-1.9, 0, -0.28];
  scene.add(melted(0.05, ellipsoid(C[0], 0.2, C[2], 0.21, 0.22, 0.17), sphere(C[0], 0.5, C[2] + 0.02, 0.18)), (x, y, z) => (Math.abs(y - 0.355) < 0.028 ? red : z > C[2] + 0.13 && Math.abs(x - C[0]) < 0.075 && y > 0.12 && y < 0.3 ? gold : white));
  scene.add(together(cone(C[0] - 0.11, 0.67, C[2], 0.07, 0.008, 0.07), cone(C[0] + 0.11, 0.67, C[2], 0.07, 0.008, 0.07)), (_x, _y, z) => (z > C[2] + 0.02 ? red : white));
  scene.add(together(sphere(C[0] - 0.065, 0.53, C[2] + 0.185, 0.02), sphere(C[0] + 0.065, 0.53, C[2] + 0.185, 0.02), sphere(C[0], 0.485, C[2] + 0.2, 0.014)), black, { shadow: false });
  scene.add(together(ellipsoid(C[0] - 0.1, 0.05, C[2] + 0.13, 0.06, 0.05, 0.08), ellipsoid(C[0] + 0.1, 0.05, C[2] + 0.13, 0.06, 0.05, 0.08)), white);
  // It waves for as long as somebody is there.
  const paw = scene.part({ pivot: [C[0] + 0.2, 0.36, C[2] + 0.03], axis: [1, 0, 0], swing: 0.42, beats: 22, near: { reach: 0.62, at: [C[0], 0.4, C[2]], wakes: true, turn: 0.4 } });
  scene.add(capsule([C[0] + 0.2, 0.34, C[2] + 0.03], [C[0] + 0.235, 0.66, C[2] + 0.05], 0.052), (_x, y) => (Math.abs(y - 0.54) < 0.022 ? red : white), { part: paw });
  const luck = scene.burst({ at: [C[0], 0.75, C[2] + 0.1], count: 56, mat: gold, r: 0.036, speed: 1.35, gravity: 2.1, seconds: 1.6, spread: 0.7, wide: 0.08, light: [1, 1, 0.2, 0] });
  const Q: Vec3 = [0.28, 0.06, 1.16];
  const [fold, print] = [kit.mat("fold", { surface: "snow", gain: 1.0, glow: 0.3, grain: 0.03 }), kit.mat("printed paper", { surface: "water", gain: 0.56, glow: 0.4, grain: 0.03 })];
  const creased = (x: number, _y: number, z: number) => (z > 0.22 ? red : x > 0 ? print : { mat: print, tone: 0.86 });
  // A sheet that narrows to its tip: folded up beside the body, or spread out to fly.
  const sheet = (up: number) => (s: number) => new Thing().add(shape((x, y, z) => { const u = x * s; return Math.max(Math.abs(y - u * up) - 0.014, Math.abs(z) - 0.1 * (1 - u / 0.32), u - 0.32, -u) * 0.7; }, [s * 0.16, 0.16 * up, 0], 0.24), (x, _y, z) => { const inside = 0.1 * (1 - Math.abs(x) / 0.32) - Math.abs(z); return { mat: inside < 0.022 || Math.abs(x) > 0.23 ? print : flat(Math.abs(x) - 0.1, z) < 0.03 ? red : fold, tone: s > 0 ? 1 : 0.9 }; });
  const bodyOf = () =>
    new Thing()
      .add(shape((x, y, z) => Math.max((Math.abs(x) + Math.abs(y - 0.05) * 0.7 - 0.045) * 0.7, Math.abs(z) - 0.12), [0, 0.05, 0], 0.15), creased)
      .add(together(pole([0, 0.05, 0.1], [0, 0.23, 0.2], 0.026, 0.01), pole([0, 0.23, 0.2], [0, 0.18, 0.29], 0.013, 0.004), pole([0, 0.05, -0.1], [0, 0.25, -0.24], 0.026, 0.005)), creased);
  const { who: crane } = flies(scene, { body: bodyOf(), wing: sheet(0.12), shoulder: [0.01, 0.07, 0] }, Q, {
    yaw: Math.atan2(Q[0], Q[2]) + Math.PI / 2, size: 1.2, flaps: 0.55, beats: 26, rest: bodyOf().with(sheet(0.62)(1), [0.01, 0.07, 0]).with(sheet(0.62)(-1), [-0.01, 0.07, 0]),
    from: [-2.1, 0.5, 1.0], to: [2.1, 2.3, 1.15], speed: 1.7, strolls: 16,
  });

  // ── what a touch does ──
  scene.spot("Call the koi up", [POND[0], TOP, POND[1]], 0.18, act.spin(koi, 1.3, 1), act.burst(drops, 0.3));
  scene.spot("Switch the lanterns", [S[0], S[1] + 0.17, S[2]], 0.17, act.lamps(0));
  scene.spot("Clip a few leaves", [G[0] + 0.08, G[1] + 0.32, G[2]], 0.22, ...[0, 0.55, 1.1].flatMap((after) => [act.hop(shears, 0.4, 0, { turn: -0.4, after }), act.burst(cut, after + 0.2)]));
  scene.spot("Push the swing", [hang[0], hang[1] - 0.32, hang[2]], 0.24, act.swing(swing, 3.4, { turn: 0.95 }));
  scene.spot("Pour the tea", [P[0], 0.25, P[2]], 0.34, act.go(pour, 4.4, { move: [-0.2, 0.36, 0.16], turn: 0.62 }), act.burst(stream, 1.2), act.burst(stream, 1.9));
  scene.spot("Paint a mountain", [ax, 0.05, az], 0.46, act.go(brush, 5.2, { move: [-0.92, 0.0, -0.06], turn: 0.15 }), act.burst(painting, 0.3));
  scene.spot("Greet the lucky cat", [C[0] + 0.08, 0.48, C[2] + 0.05], 0.32, ...[0, 0.6, 1.2].map((after) => act.hop(paw, 0.55, 0, { turn: 1.0, after })), act.burst(luck, 0.3));
  scene.spot("Make the paper crane loop", { who: crane, at: [Q[0], Q[1] + 0.12, Q[2]] }, 0.28, act.spin({ who: crane, through: [Q[0], Q[1] + 0.42, Q[2]], along: [0, 0, 1] }, 1.7, 2));
  scene.spot("Shake the maple", [0.05, 1.85, 0], 0.62, act.swing(crown, 2, { turn: 0.05 }), act.burst(leaves));
  return scene;
}
