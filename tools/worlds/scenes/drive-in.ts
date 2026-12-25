import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, comes, leaning, person, wheel } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, together, type Vec3 } from "../shapes";

export function driveIn(): Scene {
  const scene = new Scene("drive-in", "Drive-in cinema", { rock: "#5B5470", grass: "#4E7A62", wall: "#F2E2CF", roof: "#D84B5E", wood: "#7A4A3C", water: "#3FA7B8", light: "#FFC25A", pine: "#24544E", cloth: "#EF6A8A", bloom: "#F7A8C8", metal: "#A8A4C0", snow: "#FFF6EC" });
  scene.about = "Old cars in front of a monster film, popcorn, neon, and moths in the beam.";
  scene.words = "movie theater fifties america american retro ufo";
  scene.view = { yaw: -0.42, pitch: 0.34, distance: 17, target: [0, 1.0, 0] };
  scene.light = "night";
  scene.lampColour = "#FFC890";
  scene.sky = skyLike("soft-ember-bands", { stops: ["#120C2C", "#2C1650", "#5E2468", "#B8486E", "#F08A5C"], brightness: 0.8 });
  const kit = new Kit(scene, 1957);
  const [tar, grass, white, red, pink, teal, chrome, black, lit, cream] = [kit.mat("tar", { surface: "rock", gain: 0.72 }), kit.mat("grass"), kit.mat("white"), kit.mat("roof"), kit.mat("pink", { surface: "bloom", gain: 0.95, glow: 0.1 }), kit.mat("teal", { surface: "water", gain: 1, glow: 0.1 }), kit.mat("metal", { gain: 1.15 }), kit.mat("black"), kit.mat("lit"), kit.mat("cream", { surface: "wall", gain: 1, glow: 0.12 })];

  // ── a field of tar with white bays, and grass round it ──
  const ground = (x: number, z: number) => 0.05 * clamp(Math.sin(z * 3.4), 0, 1) * (Math.abs(x) < 2 ? 1 : 0.3);
  kit.slab({ w: 2.75, d: 2.05, deep: 0.5, hill: ground, paint: (x, z) => {
    if (Math.abs(x) > 2.42 + 0.06 * noise(x * 3, 0, z * 3) || z > 1.86 || z < -1.72) return { mat: grass, tone: 0.95 + 0.15 * noise(x * 5, 1, z * 5) };
    const bay = Math.abs(fract((x + 10.35) / 0.9) - 0.5) * 0.9;
    const row = [0.42, 1.36].some((r) => Math.abs(z - r) < 0.36);
    return row && bay > 0.424 ? { mat: white, tone: 0.8 } : { mat: tar, tone: 0.95 + 0.12 * noise(x * 6, 2, z * 6) };
  } });

  // ── the screen on its legs, with a film painted on it ──
  const [SX, SY, SZ] = [0.1, 1.62, -1.6];
  const [HW, HH] = [1.72, 0.8];
  scene.add(together(...[-1.3, -0.45, 0.45, 1.3].flatMap((x) => [pole([SX + x, 0, SZ - 0.16], [SX + x, 2.4, SZ - 0.14], 0.045), pole([SX + x, 0, SZ - 0.75], [SX + x, 1.5, SZ - 0.16], 0.035)])), { mat: kit.mat("wood"), tone: 0.9 });
  scene.add(box(SX, SY, SZ - 0.06, HW + 0.1, HH + 0.1, 0.06, 0.02), (_x, _y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 ? black : red, tone: 1 }));
  const film = (name: string, surface: "snow" | "light" | "cloth" | "rock" | "grass", gain: number) => kit.mat(`film ${name}`, { surface, gain, glow: 0.92, grain: 0.05, group: 0 });
  const [day, sun, dusk, roofs, beastly, eye] = [film("sky", "light", 0.33), film("sun", "snow", 1), film("haze", "cloth", 0.5), film("roofs", "rock", 0.2), film("monster", "grass", 0.3), film("eye", "snow", 1)];
  // A city along the bottom, a low sun, and behind the roofs somebody much too large.
  const towers = (u: number) => -0.44 + [0.18, 0.34, 0.12, 0.42, 0.22, 0.3, 0.1, 0.26, 0.38, 0.16, 0.28, 0.2][((Math.floor((u + 1.72) / 0.29) % 12) + 12) % 12];
  const lizard = (u: number, v: number) => Math.min(flat(u - 0.62, (v + 0.35) * 0.62) - 0.34, flat(u - 0.44, v - 0.36) - 0.21, Math.max(Math.abs(v - 0.3) - 0.1, Math.abs(u - 0.18) - 0.2));
  scene.add(box(SX, SY, SZ + 0.012, HW, HH, 0.02, 0.004), (x, y) => {
    const [u, v] = [x - SX, y - SY];
    if (v < towers(u)) return fract((u + 5) / 0.097) > 0.35 && fract((v + 5) / 0.11) > 0.45 && noise(Math.floor((u + 5) / 0.097) * 3.1, 1, Math.floor((v + 5) / 0.11) * 2.3) > 0.1 ? sun : roofs;
    if (flat(u - 0.46, v - 0.42) < 0.05) return eye;
    if (lizard(u, v) < 0) return Math.abs(v - 0.27) < 0.02 && u < 0.3 ? eye : { mat: beastly, tone: fract((u + v) / 0.16) < 0.2 ? 0.8 : 1 };
    if (flat(u + 0.75, v - 0.1) < 0.33) return sun;
    return v < -0.05 + 0.05 * Math.sin(u * 5) ? dusk : day;
  }, { shadow: false });
  scene.lamp([SX - 0.7, 1.1, SZ + 1.35], { reach: 1.9, power: 0.4 });
  scene.lamp([SX + 0.8, 1.1, SZ + 1.35], { reach: 1.9, power: 0.4 });
  const neon = (name: string, surface: "bloom" | "water" | "light", gain: number) => kit.mat(`neon ${name}`, { surface, gain, glow: 1, grain: 0.04, group: 0 });
  // What moves in the film: a ray from the monster, and a saucer that crosses.
  const ray = burstOf(scene, { speed: 0, gravity: 0, seconds: 2.6 }, Array.from({ length: 120 }, (_, i) => { const u = i / 120; return { at: [SX + 0.02 - u * 1.25, SY + 0.27 - u * 0.62 + 0.03 * Math.sin(u * 40), SZ + 0.06] as Vec3, faces: [0, 0, 1] as Vec3, r: 0.036, mat: i % 3 ? neon("blue", "water", 1.15) : kit.mat("glow"), start: u, light: [1, 1, 0, 0] as [number, number, number, number] }; }));
  const saucer = scene.part({ shown: [1.5, 0, 0] });
  scene.put(new Thing().add(together(ellipsoid(0, 0, 0, 0.24, 0.05, 0.03), ellipsoid(0, 0.05, 0, 0.1, 0.075, 0.03)), (x, y) => (y > 0.05 ? day : fract((x + 1) / 0.09) < 0.4 ? { mat: sun, tone: 1 } : { mat: sun, tone: 0.7 })), [SX - 1.42, SY + 0.6, SZ + 0.05], { part: saucer });

  // ── the projection hut and its beam ──
  const P: Vec3 = [0.1, 0, 1.78];
  scene.put(kit.house({ w: 0.3, d: 0.2, h: 0.3, roof: 0.1, eave: 0.06, walls: "brick", wallMat: red, door: null, windows: [["back", 0, 0.2, 0.08, 0.05]] }), P);
  kit.mat("beam 0", { surface: "snow", gain: 0.62, glow: 0.8, group: 0, soft: true });
  scene.put(leaning(kit.beam(3.1, 0.03, 0.78, { count: 620, group: 0, r: 0.018 }), [1, 0, 0], -0.36), [P[0], 0.4, P[2] - 0.22], { yaw: Math.PI });

  // ── cars from the fifties ──
  const car = (paint: number, roofed: boolean): Thing => {
    const t = new Thing();
    t.add(melted(0.04, box(0, 0.17, 0, 0.17, 0.065, 0.4, 0.05), box(0, 0.2, -0.33, 0.16, 0.055, 0.07, 0.02)), (_x, y, z) => (Math.abs(y - 0.165) < 0.017 && Math.abs(z) < 0.34 ? chrome : paint));
    // Fins, bumpers and lights.
    t.add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(Math.abs(x - s * 0.15) - 0.018, y - 0.22 - clamp((-z - 0.12) * 0.38, 0, 0.13), 0.18 - y, Math.abs(z + 0.26) - 0.16) * 0.8, [s * 0.15, 0.25, -0.26], 0.2))), paint);
    t.add(together(box(0, 0.12, 0.41, 0.165, 0.022, 0.02, 0.01), box(0, 0.12, -0.41, 0.165, 0.022, 0.02, 0.01), box(0, 0.175, 0.4, 0.09, 0.022, 0.012, 0.004)), chrome);
    t.add(together(sphere(-0.125, 0.18, 0.39, 0.036), sphere(0.125, 0.18, 0.39, 0.036)), kit.mat("headlight", { surface: "light", gain: 1.1, glow: 1, group: 1 }), { shadow: false });
    t.add(together(sphere(-0.15, 0.235, -0.41, 0.026), sphere(0.15, 0.235, -0.41, 0.026)), kit.mat("tail light", { surface: "roof", gain: 1.25, glow: 0.9 }), { shadow: false });
    // Glass, and either a roof or two seats.
    t.add(shape((x, y, z) => Math.max(Math.abs(x) - 0.135, Math.abs(z - 0.1 + (y - 0.24) * 0.6) - 0.012, 0.22 - y, y - 0.36) * 0.8, [0, 0.29, 0.08], 0.17), { mat: teal, tone: 1.3 });
    if (roofed) t.add(melted(0.02, box(0, 0.29, -0.07, 0.13, 0.05, 0.14, 0.03), box(0, 0.355, -0.08, 0.13, 0.016, 0.13, 0.012)), (_x, y, z) => (y > 0.335 ? cream : Math.abs(z + 0.07) < 0.012 ? paint : { mat: teal, tone: 0.75 }));
    else t.add(together(box(0, 0.25, -0.15, 0.12, 0.055, 0.03, 0.015), box(0, 0.235, -0.02, 0.12, 0.012, 0.09, 0.006)), cream);
    for (const [x, z] of [[-0.15, 0.25], [0.15, 0.25], [-0.15, -0.25], [0.15, -0.25]]) t.with(wheel(kit, 0.075, 0.03, "black", "white"), [x, 0, z]);
    return t;
  };
  const couple = (a: number, b: number): Thing => new Thing().with(person(kit, { coat: a, hat: "none", sits: true }), [-0.055, 0.2, -0.07], 0, 0.72).with(person(kit, { coat: b, hat: "cap", hatMat: b, sits: true }), [0.055, 0.2, -0.07], 0, 0.72);
  const row = (x: number, z: number): Vec3 => [x, ground(x, z) + 0.01, z];
  const [A, B, C, E1, F1]: Vec3[] = [row(-0.9, 0.42), row(0.0, 0.42), row(0.9, 0.42), row(-1.35, 1.36), row(1.25, 1.36)];
  // Away from us, towards the screen.
  const parked = scene.part();
  scene.put(car(red, true), A, { yaw: Math.PI, size: 1.08, part: parked });
  scene.put(car(teal, false).with(couple(kit.mat("cloth"), kit.mat("brass"))), B, { yaw: Math.PI + 0.06, size: 1.08, part: parked });
  const top = scene.part({ pivot: [C[0], C[1] + 0.29, C[2] + 0.2], axis: [1, 0, 0], near: { reach: 0.32, at: [C[0], C[1] + 0.36, C[2] + 0.05], turn: 0.32, stays: 0.8 } });
  scene.put(car(kit.mat("brass"), false).with(couple(red, teal)), C, { yaw: Math.PI, size: 1.08 });
  scene.add(shape((x, y, z) => { const [u, v, w] = [x - C[0], y - C[1] - 0.41, z - C[2] - 0.08]; return Math.max(Math.abs(u) - 0.145, Math.abs(v + 0.28 * w * w) - 0.018, Math.abs(w) - 0.17) * 0.9; }, [C[0], C[1] + 0.4, C[2] + 0.08], 0.26), cream, { part: top });
  scene.put(car(cream, true), F1, { yaw: Math.PI - 0.05, size: 1.08, part: parked });
  // The pink one is late and drives round the whole field.
  const drive = scene.part({ pivot: [0, 0, 0.5] });
  scene.put(car(pink, false).with(couple(teal, red)), [E1[0], 0.01, E1[2]], { yaw: Math.atan2(E1[0], E1[2] - 0.5) + Math.PI / 2, size: 1.08, part: drive });
  for (const [x, z] of [[-0.9, -0.05], [0, -0.05], [0.9, -0.05]]) scene.lamp([x, 0.2, z], { reach: 0.6, power: 0.7, group: 1, halo: 0.3 });
  const honk = burstOf(scene, { speed: 0.75, gravity: 0, seconds: 1.5 }, [A, B, C, F1].flatMap((p, k) => [0, 1, 2].flatMap((r) => Array.from({ length: 9 }, (_, i) => { const a = Math.PI / 2 - 0.7 + (i / 8) * 1.4; return { at: [p[0] + Math.cos(a) * (0.12 + r * 0.06), p[1] + 0.42 + Math.sin(a) * (0.12 + r * 0.06), p[2]] as Vec3, faces: [Math.cos(a), Math.sin(a), 0] as Vec3, r: 0.022, mat: kit.mat("glow"), start: clamp(k * 0.22 + r * 0.12, 0, 1), light: [1, 1, 0, 0] as [number, number, number, number] }; }))));
  const heart = (u: number, v: number) => (v > 0 ? flat(Math.abs(u) - 0.5, v) < 0.52 : Math.abs(u) + Math.abs(v) < 1.02);
  const love = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.9 }, [0, 1, 2].flatMap((n) => { const s = 0.03 + n * 0.008; const cells: [number, number][] = []; for (let v = 3; v >= -4; v--) for (let u = -4; u <= 4; u++) if (heart(u / 4, v / 3.6)) cells.push([u, v]); return cells.map(([u, v]) => ({ at: [B[0] - 0.12 + n * 0.12 + u * s, B[1] + 0.62 + n * 0.3 + v * s, B[2] + 0.05] as Vec3, faces: [0, 0, 1] as Vec3, r: s * 0.72, mat: kit.mat("cloth"), start: n * 0.45, light: [1, 1, 0, 0] as [number, number, number, number] })); }));

  // ── the snack stand: a round roof, a striped front, and corn that pops ──
  const N: Vec3 = [2.0, 0.02, 0.35];
  scene.add(cylinder(N[0], 0.2, N[2], 0.36, 0.2, 0.01), (x, y, z) => ({ mat: fract(((Math.atan2(z - N[2], x - N[0]) + 7) / 6.2832) * 14) < 0.5 ? red : cream, tone: y > 0.36 ? 1.2 : 1 }));
  scene.add(together(...[0, 1, 2, 3].map((i) => { const a = 0.4 + (i / 4) * Math.PI * 2; return pole([N[0] + Math.cos(a) * 0.32, 0.38, N[2] + Math.sin(a) * 0.32], [N[0] + Math.cos(a) * 0.32, 0.86, N[2] + Math.sin(a) * 0.32], 0.018); })), chrome);
  scene.add(melted(0.03, cylinder(N[0], 0.9, N[2], 0.46, 0.035, 0.02), ellipsoid(N[0], 0.94, N[2], 0.3, 0.1, 0.3)), (x, y, z) => (y < 0.935 && flat(x - N[0], z - N[2]) > 0.42 ? lit : { mat: fract(((Math.atan2(z - N[2], x - N[0]) + 7) / 6.2832) * 14) < 0.5 ? red : cream, tone: 1.05 }));
  const corn = kit.mat("popcorn", { surface: "light", gain: 1.05, glow: 0.3 });
  const bag = scene.part({ pivot: [N[0], 1.06, N[2]], near: { reach: 0.32, at: [N[0], 1.32, N[2]], move: [0, 0.07, 0], turn: 0.4 } });
  // A paper bag of popcorn on the roof, as large as a person.
  scene.add(shape((x, y, z) => { const v = (y - 1.02) / 0.42; const r = 0.13 + 0.06 * v; return Math.max(Math.abs(x - N[0]) - r, Math.abs(z - N[2]) - r, Math.abs(v - 0.5) * 0.42 - 0.21) * 0.85; }, [N[0], 1.24, N[2]], 0.36), (x, _y, z, nx) => ({ mat: fract(((Math.abs(nx) > 0.5 ? z - N[2] : x - N[0]) + 1) / 0.1) < 0.5 ? red : cream, tone: 1 }), { part: bag });
  scene.add(melted(0.02, ...Array.from({ length: 15 }, (_, i) => { const [a, r] = [i * 2.4, 0.05 * Math.sqrt(i)]; return sphere(N[0] + Math.cos(a) * r * 0.9, 1.45 + 0.07 * Math.cos(r * 6) + (i % 3) * 0.012, N[2] + Math.sin(a) * r * 0.9, 0.05); })), (x, y, z) => ({ mat: corn, tone: 1 + 0.25 * noise(x * 18, y * 18, z * 18) }), { part: bag });
  scene.lamp([N[0], 0.72, N[2] + 0.1], { reach: 1.0, power: 0.85, halo: 0.3 });
  scene.put(person(kit, { coat: "white", hat: "cap", hatMat: "roof" }), [N[0], 0.2, N[2]], { yaw: -0.5 });
  const pops = scene.burst({ at: [N[0], 1.52, N[2]], count: 120, mat: [corn, white], r: 0.036, speed: 1.75, gravity: 2.6, seconds: 2, spread: 0.7, wide: 0.12, light: [1, 1, 0, 0] });

  // ── a waitress on roller skates, with a tray ──
  const K: Vec3 = [1.44, 0, -0.1];
  // She waits by the stand and skates along the front row to whoever points.
  const { who: skates } = comes(scene, person(kit, { coat: teal, legs: "sand", hat: "cap", hatMat: "white", wave: true }).add(shape((x, y, z) => Math.max(Math.abs(y - 0.13 + 0.1 * flat(x, z)) - 0.02, flat(x, z) - 0.13), [0, 0.13, 0], 0.15), teal).add(cylinder(0.14, 0.44, 0.02, 0.085, 0.01, 0.004), chrome).add(together(cylinder(0.11, 0.49, 0.02, 0.022, 0.04), cylinder(0.17, 0.49, 0.04, 0.022, 0.04)), (_x, y) => (y > 0.51 ? cream : red)).add(together(...[-0.035, 0.035].flatMap((x) => [-0.03, 0.03].map((z) => sphere(x, -0.012, z, 0.02)))), red), [K[0], 0.05, K[2]], { yaw: -1.1, size: 1.12, rocks: 0.1, beats: 7, from: [-1.95, 0.05, -0.4], to: [1.5, 0.05, -0.3], speed: 1.9, strolls: 6 });

  // ── the neon sign with an arrow ──
  const G: Vec3 = [-2.2, 0, 1.1];
  scene.add(together(pole([G[0] - 0.16, 0, G[2]], [G[0] - 0.16, 1.5, G[2]], 0.035), pole([G[0] + 0.16, 0, G[2]], [G[0] + 0.16, 1.2, G[2]], 0.035)), kit.mat("wood"));
  scene.add(melted(0.01, box(G[0], 1.28, G[2], 0.42, 0.27, 0.035, 0.02)), (x, y, _z, _nx, _ny, nz) => { const [u, v] = [x - G[0], y - 1.28]; if (nz < 0.4) return red; if (Math.max(Math.abs(u) - 0.37, Math.abs(v) - 0.22) > 0) return neon("pink", "bloom", 1); const star = flat(u + 0.02, v) < 0.13 - 0.055 * Math.cos(5 * Math.atan2(v, u + 0.02) + 1.57); return star ? neon("gold", "light", 1) : { mat: tar, tone: 0.6 }; });
  scene.add(shape((x, y, z) => { const [u, v] = [x - G[0], y - 1.74]; const shaft = Math.max(Math.abs(u + 0.06) - 0.24, Math.abs(v) - 0.035); const head = Math.max(Math.abs(v) + (u - 0.36) * 0.8, 0.16 - u); return Math.max(Math.min(shaft, head * 0.8), Math.abs(z - G[2]) - 0.03); }, [G[0], 1.74, G[2]], 0.42), neon("blue", "water", 1.15), { shadow: false });
  scene.lamp([G[0] + 0.05, 1.0, G[2] + 0.6], { reach: 1.3, power: 0.42, halo: 0.3 });

  // ── speakers on posts, a string of bulbs, moths ──
  for (const x of [-0.45, 0.45]) scene.add(together(pole([x, 0, 0.42], [x, 0.34, 0.42], 0.016), box(x, 0.36, 0.42, 0.05, 0.05, 0.03, 0.01)), chrome);
  scene.add(together(pole([-2.4, 0, -1.3], [-2.4, 1.34, -1.3], 0.03), pole([2.45, 0, -1.2], [2.45, 1.24, -1.2], 0.03)), chrome);
  scene.put(kit.string([-2.4, 1.3, -1.3], [SX - HW - 0.1, 2.3, SZ], 7, { sag: 0.12, lights: "lit" }), [0, 0, 0]);
  scene.put(kit.string([2.45, 1.2, -1.2], [SX + HW + 0.1, 2.3, SZ], 6, { sag: 0.12, lights: "lit" }), [0, 0, 0]);
  const moths = burstOf(scene, { speed: 0.35, gravity: -0.05, seconds: 4 }, Array.from({ length: 70 }, () => { const u = kit.rnd(); return { at: [P[0] + kit.between(-0.4, 0.4) * u, mix(0.5, 1.6, u), mix(1.4, -1.0, u)] as Vec3, faces: [kit.between(-1, 1), kit.between(-0.5, 1), kit.between(-1, 1)] as Vec3, r: kit.between(0.03, 0.055), mat: white, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] }; }));
  for (let i = 0; i < 12; i++) scene.disc({ at: [P[0] + kit.between(-0.3, 0.3), kit.between(0.6, 1.5), kit.between(-0.8, 1.2)], faces: [0, 1, 0], r: 0.022, mat: white, moves: DISC.flutter, start: i / 12, light: [1, 1, 1, 0] });

  // ── what a touch does ──
  scene.spot("Pop the popcorn", [N[0], 1.3, N[2]], 0.34, act.swing(bag, 1.6, { turn: 0.5 }), act.burst(pops), act.burst(pops, 1.8));
  scene.spot("Twirl the skating server", { who: skates, at: [K[0], 0.34, K[2]] }, 0.26, act.spin({ who: skates, through: [K[0], 0, K[2]], along: [0, 1, 0] }, 2.2, 4), act.hop({ who: skates }, 0.6, 0.16, { after: 0.7 }));
  scene.spot("Open or close the car roof", [C[0], C[1] + 0.32, C[2] + 0.05], 0.27, act.flip(top, 1.3, { turn: 2.3, move: [0, -0.04, 0.02] }));
  scene.spot("Drive the pink car round", [E1[0], 0.25, E1[2]], 0.38, act.spin(drive, 8, 1));
  scene.spot("Send hearts from the blue car", [B[0], B[1] + 0.36, B[2]], 0.26, act.burst(love), act.hop(parked, 0.4, 0.02));
  scene.spot("Honk the horns", [A[0], A[1] + 0.25, A[2]], 0.3, act.burst(honk), act.burst(honk, 1.3), act.swing(parked, 1.2, { move: [0, 0.03, 0] }));
  scene.spot("Switch the headlights", [F1[0], F1[1] + 0.25, F1[2]], 0.32, act.lamps(1));
  scene.spot("Switch the film and the neon", [G[0], 1.45, G[2]], 0.46, act.lamps(0));
  scene.spot("Let the moths into the beam", [P[0], 0.4, P[2]], 0.36, act.burst(moths));
  scene.spot("Send in the flying saucer", [SX, SY, SZ], 0.95, act.go(saucer, 6.4, { move: [2.85, -0.12, 0] }), act.burst(ray, 1.6));
  return scene;
}
