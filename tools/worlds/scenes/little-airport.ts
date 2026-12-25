import { burstOf, lathe, person, upright, wheel, written } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, unit, type Vec3, without } from "../shapes";
import { birdOf, flies } from "../wings";

export function littleAirport(): Scene {
  const scene = new Scene("little-airport", "Little airport", { rock: "#6C7386", grass: "#7DB04E", wall: "#F6E8CF", roof: "#E0573F", wood: "#A5704A", water: "#3E9FC9", light: "#FFD564", pine: "#2F7A62", cloth: "#F08A3C", bloom: "#F4A9B4", metal: "#A9B6C6", snow: "#FFFEF8" });
  scene.about = "One runway, one tower, one hangar, and a heart you can draw in the sky.";
  scene.words = "planes aeroplane airplane flying travel holiday vacation love";
  scene.view = { yaw: 0.3, pitch: 0.42, distance: 17.2, target: [0, 0.42, 0] };
  scene.headroom = 0.35;
  scene.light = "day";
  scene.sky = skyLike("pattern-dot-sun", { stops: ["#0F6E84", "#2F9DA8", "#8FD0C2", "#FBE3B4", "#FF9A5C"], brightness: 1 });
  const kit = new Kit(scene, 737);
  const [white, red, dark, steel, black, blue, orange, brass, stone] = [kit.mat("white"), kit.mat("roof"), kit.mat("dark"), kit.mat("metal", { gain: 1.1 }), kit.mat("black"), kit.mat("water"), kit.mat("cloth"), kit.mat("brass"), kit.mat("stone")];
  const puff = kit.mat("puff", { surface: "snow", gain: 1, soft: true });
  const tar = kit.mat("tar", { surface: "rock", gain: 0.78, grain: 0.08 });

  // ── the field: a runway in front, a place to park, a circle for the helicopter ──
  const [RUN, PAD] = [1.02, [1.98, 0.14]] as const;
  const ground = kit.slab({ w: 2.62, d: 1.62, deep: 0.3, paint: (x, z) => {
    const over = Math.abs(z - RUN);
    if (over < 0.4) {
      if (Math.abs(over - 0.35) < 0.022) return white;
      if (Math.abs(x) > 2.12 && Math.abs(x) < 2.42 && over < 0.3) return fract(z / 0.12) < 0.5 ? white : tar;
      return over < 0.024 && Math.abs(x) < 1.95 && fract(x / 0.34) < 0.55 ? white : { mat: tar, tone: 0.95 + 0.12 * noise(x * 5, 1, z * 5) };
    }
    const round = flat(x - PAD[0], z - PAD[1]);
    if (round < 0.42) return (round > 0.33 && round < 0.385) || (Math.abs(Math.abs(x - PAD[0]) - 0.11) < 0.032 && Math.abs(z - PAD[1]) < 0.17) || (Math.abs(x - PAD[0]) < 0.12 && Math.abs(z - PAD[1]) < 0.03) ? white : { mat: tar, tone: 1.1 };
    if ((z > -0.72 && z < 0.4 && x > -2.0 && x < 1.32) || (z > 0.3 && z < 0.7 && Math.abs(x - 0.75) < 0.26)) return Math.abs(x - 0.75) < 0.02 && z > -0.3 ? brass : { mat: stone, tone: 1.12 - (Math.min(fract(x / 0.42), fract((z + 0.3) / 0.37)) < 0.06 ? 0.2 : 0) };
    return { mat: kit.mat("grass"), tone: (fract((x + z) / 0.6) < 0.5 ? 1.02 : 0.93) + 0.08 * noise(x * 7, 2, z * 7) };
  } });

  // ── a passenger plane; it faces +z ──
  const jet = (trim: number): Thing => {
    const wing = (from: number, to: number, chord: number, end: number, at: number, sweep: number, y: number, lift: number) => shape((x, Y, z) => { const u = Math.abs(x); const c = chord + ((end - chord) * u) / to; return Math.max(Math.abs(Y - y - lift * u) - 0.015, Math.abs(z - at + sweep * u) - c / 2, u - to, from - u) * 0.8; }, [0, y, at - sweep * to * 0.5], to + 0.12);
    return new Thing()
      .add(melted(0.02, capsule([0, 0, -0.36], [0, 0, 0.46], 0.108), pole([0, 0.0, -0.36], [0, 0.055, -0.68], 0.1, 0.035)), (x, y, z) => (z > 0.46 && y > 0.022 && y < 0.07 ? dark : Math.abs(x) > 0.07 && y > 0.012 && y < 0.052 && z < 0.4 && z > -0.42 && fract(z / 0.082) < 0.5 ? blue : y < -0.045 ? steel : y < -0.012 ? trim : white))
      .add(together(wing(0.06, 0.72, 0.28, 0.11, 0.1, 0.42, -0.05, 0.07), wing(0.02, 0.27, 0.14, 0.07, -0.56, 0.4, 0.05, 0.05)), steel)
      .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.016, Math.abs(z + 0.5 + 0.62 * (y - 0.06)) - 0.13 + 0.22 * (y - 0.06), y - 0.37, 0.04 - y) * 0.75, [0, 0.2, -0.58], 0.3), (_x, y) => (Math.abs(y - 0.25) < 0.035 ? white : trim))
      .add(together(pole([-0.27, -0.105, 0.14], [-0.27, -0.105, -0.08], 0.05, 0.036), pole([0.27, -0.105, 0.14], [0.27, -0.105, -0.08], 0.05, 0.036)), (_x, _y, z) => (z > 0.12 ? black : trim))
      .add(together(sphere(0, -0.185, 0.34, 0.032), sphere(-0.1, -0.185, -0.06, 0.036), sphere(0.1, -0.185, -0.06, 0.036)), black);
  };
  const A: Vec3 = [-0.42, 0.21, RUN];
  const plane = scene.part({ pivot: [A[0], A[1], A[2] - 1.5] });
  scene.put(jet(red), A, { yaw: Math.PI / 2, size: 0.98, part: plane });
  const gust = scene.burst({ at: [A[0] - 0.62, 0.12, RUN], count: 60, mat: puff, r: 0.055, speed: 1.1, gravity: -0.1, seconds: 1.5, spread: 0.35, way: [-1, 0.2, 0], wide: 0.08, light: [1, 0.9, 0, 0] });

  // ── the terminal, with a terrace on top ──
  const H: Vec3 = [-1.42, 0, -1.12];
  scene.add(box(H[0], 0.23, H[2], 0.82, 0.23, 0.3, 0.03), (x, y, _z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: stone, tone: 1.1 };
    if (y > 0.4) return red;
    if (nz > 0.5 && y > 0.08) return fract((x - H[0]) / 0.17 + 0.5) < 0.12 || Math.abs(y - 0.24) < 0.014 ? white : { mat: blue, tone: 0.9 + 0.25 * fract((x + y) / 0.5) };
    return white;
  });
  scene.add(together(...Array.from({ length: 11 }, (_, i) => pole([H[0] - 0.78 + i * 0.156, 0.45, H[2] + 0.27], [H[0] - 0.78 + i * 0.156, 0.57, H[2] + 0.27], 0.011)), capsule([H[0] - 0.78, 0.575, H[2] + 0.27], [H[0] + 0.78, 0.575, H[2] + 0.27], 0.016)), white);
  written(scene, "AIR", { at: [H[0] + 0.02, 0.9, H[2] + 0.02], size: 0.075, mat: kit.mat("sign", { surface: "roof", gain: 1.1, glow: 0.3 }) });
  scene.add(together(pole([H[0] - 0.3, 0.45, H[2]], [H[0] - 0.3, 0.72, H[2]], 0.014), pole([H[0] + 0.3, 0.45, H[2]], [H[0] + 0.3, 0.72, H[2]], 0.014), box(H[0] + 0.0, 0.725, H[2], 0.44, 0.016, 0.02, 0.006)), steel);
  const waving = [0, 1].map((i) => scene.part({ near: { reach: 0.9, at: [H[0] + 0.3 * (i * 2 - 1), 0.62, H[2] + 0.17], move: [0, 0.09, 0] } }));
  (["cloth", "bloom", "leaf", "brass", "water"] as const).forEach((coat, i) => scene.put(person(kit, { coat, legs: "dark", hat: i % 2 ? "none" : "cap", hatMat: "white", wave: true }), [H[0] - 0.62 + i * 0.31, 0.45, H[2] + 0.17], { yaw: 0.1 + 0.1 * i, size: 0.92, part: waving[i % 2] }));

  // ── the tower, and what turns on it ──
  const T: Vec3 = [-0.12, 0, -1.12];
  scene.add(lathe(T, [[0, 0.17], [0.1, 0.15], [1.05, 0.1], [1.12, 0.13]]), (_x, y) => (fract(y / 0.36 + 0.2) < 0.5 ? white : red));
  scene.add(lathe([T[0], 1.1, T[2]], [[0, 0.12], [0.1, 0.24], [0.3, 0.29], [0.34, 0.31], [0.4, 0.31], [0.44, 0.12], [0.46, 0.02]]), (x, y, z) => { const v = y - 1.1; if (v > 0.12 && v < 0.31) return fract((Math.atan2(x - T[0], z - T[2]) / 6.2832) * 12) < 0.13 ? white : { mat: blue, tone: 0.75 + 0.5 * fract((x + y) * 1.7) }; return v > 0.31 ? red : white; });
  const radar = scene.part({ pivot: [T[0], 0, T[2]], turns: 5, watch: { front: [0, 0, 1], most: Math.PI, upright: true } });
  scene.add(pole([T[0], 1.5, T[2]], [T[0], 1.7, T[2]], 0.018), steel);
  scene.add(shape((x, y, z) => { const [u, v, w] = [x - T[0], y - 1.76, z - T[2]]; return Math.max(Math.abs(w - 0.9 * u * u - 0.6 * v * v) - 0.018, Math.abs(u) - 0.25, Math.abs(v) - 0.085) * 0.7; }, [T[0], 1.76, T[2] + 0.02], 0.32), (x, y) => (fract((x - T[0]) / 0.1 + 0.5) < 0.2 || Math.abs(y - 1.76) < 0.014 ? steel : kit.mat("dish", { surface: "cloth", gain: 1, glow: 0.35 })), { part: radar });
  scene.lamp([T[0], 1.36, T[2] + 0.28], { reach: 0.6, power: 0.7, halo: 0.35 });
  const beep = burstOf(scene, { speed: 0.75, gravity: 0, seconds: 1.8 }, [0, 1, 2].flatMap((n) => Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * Math.PI * 2; const d: Vec3 = [Math.cos(a), 0, Math.sin(a)]; return { at: [T[0] + d[0] * 0.3, 1.78, T[2] + d[2] * 0.3] as Vec3, faces: d, r: 0.026, mat: kit.mat("glow"), start: n * 0.45, light: [1, 1, 0, 0] as [number, number, number, number] }; })));

  // ── the hangar and the old red plane in it ──
  const G: Vec3 = [1.4, 0, -0.95];
  const [WIDE, DEEP] = [0.66, 0.5];
  const arch = (grow: number, deep: number) => shape((x, y, z) => Math.max(flat(x - G[0], Math.max(0, y) * 1.05) - WIDE - grow, -y, Math.abs(z - G[2]) - deep), [G[0], 0.3, G[2]], 1);
  scene.add(without(arch(0, DEEP), arch(-0.05, DEEP + 0.1)), (x, y, z, nx, ny) => { const inside = nx * (x - G[0]) + ny * y < 0; return inside ? { mat: kit.mat("wall"), tone: 0.8 } : { mat: steel, tone: fract(z / 0.1) < 0.5 ? 1.02 : 0.86 }; });
  scene.add(shape((x, y, z) => Math.max(flat(x - G[0], Math.max(0, y) * 1.05) - WIDE, -y, Math.abs(z - G[2] + DEEP - 0.03) - 0.02), [G[0], 0.3, G[2] - DEEP + 0.03], 0.75), { mat: kit.mat("wall"), tone: 0.7 });
  const doors = [-1, 1].map((s) => { const part = scene.part({ near: { reach: 0.55, at: [G[0], 0.35, G[2] + DEEP], move: [s * 0.13, 0, 0], stays: 0.8 } }); scene.add(shape((x, y, z) => Math.max(Math.abs(x - G[0] - s * 0.315) - 0.31, flat(x - G[0], Math.max(0, y) * 1.05) - WIDE + 0.02, -y, Math.abs(z - G[2] - DEEP - 0.03) - 0.02), [G[0] + s * 0.315, 0.3, G[2] + DEEP + 0.03], 0.5), (x, y) => { const u = Math.abs(x - G[0]); return Math.abs(y - 0.4) < 0.05 && u > 0.1 && u < 0.5 ? blue : u < 0.03 ? dark : { mat: orange, tone: fract(u / 0.11) < 0.18 ? 0.78 : 1 }; }, { part }); return part; });
  scene.lamp([G[0], 0.5, G[2] + 0.2], { reach: 0.9, power: 1, group: 1 });
  const old = scene.part({ pivot: [G[0], 0.2, G[2] - 0.02], shown: [0, 0, 0.5] });
  const prop = scene.part({ pivot: [G[0], 0.23, G[2] + 0.3], axis: [0, 0, 1], shown: [0, 0, 0.5] });
  scene.put(new Thing().add(pole([0, 0.02, 0.2], [0, 0.05, -0.34], 0.082, 0.03), (_x, _y, z) => (z > 0.16 ? steel : red)).add(together(box(0, -0.035, 0.08, 0.4, 0.013, 0.075, 0.008), box(0, 0.16, 0.1, 0.42, 0.013, 0.075, 0.008)), (x) => (Math.abs(Math.abs(x) - 0.3) < 0.03 ? white : red)).add(together(...[-0.3, -0.12, 0.12, 0.3].map((x) => pole([x, -0.03, 0.09], [x, 0.16, 0.1], 0.01))), kit.mat("wood")).add(together(box(0, 0.06, -0.33, 0.13, 0.01, 0.05), box(0, 0.12, -0.34, 0.01, 0.075, 0.05)), white).add(together(sphere(-0.1, -0.13, 0.12, 0.045), sphere(0.1, -0.13, 0.12, 0.045)), black).add(sphere(0, 0.12, -0.03, 0.04), kit.mat("sand")), [G[0], 0.2, G[2] - 0.02], { part: old });
  scene.add(together(box(G[0], 0.23, G[2] + 0.22, 0.17, 0.02, 0.01), sphere(G[0], 0.23, G[2] + 0.22, 0.03)), kit.mat("wood"), { part: prop, shadow: false });

  // ── the helicopter ──
  const C: Vec3 = [PAD[0], ground(PAD[0], PAD[1]), PAD[1]];
  const lift = scene.part({ pivot: [C[0], C[1] + 0.2, C[2]] });
  const rotor = scene.part({ pivot: C, turns: 0 });
  scene.put(
    new Thing()
      .add(melted(0.04, ellipsoid(0, 0.22, 0.05, 0.13, 0.135, 0.2), pole([0, 0.25, -0.1], [0, 0.29, -0.52], 0.06, 0.022)), (x, y, z) => (z > 0.08 && y > 0.18 && Math.abs(x) > 0.014 ? { mat: blue, tone: 0.8 + 0.4 * fract((x + y) * 4) } : Math.abs(y - 0.15) < 0.024 ? red : white))
      .add(together(shape((x, y, z) => Math.max(Math.abs(x) - 0.013, Math.abs(z + 0.53 + 0.4 * (y - 0.3)) - 0.045, Math.abs(y - 0.34) - 0.1) * 0.8, [0, 0.34, -0.53], 0.14), cylinder(0, 0.36, 0, 0.026, 0.05)), red)
      .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.12, 0.025, -0.14], [s * 0.12, 0.025, 0.22], 0.016), pole([s * 0.07, 0.12, 0.12], [s * 0.12, 0.03, 0.12], 0.013), pole([s * 0.07, 0.12, -0.04], [s * 0.12, 0.03, -0.04], 0.013)])), dark),
    C,
    { yaw: -0.75, size: 1.22, part: lift }
  );
  scene.add(together(box(C[0], C[1] + 0.51, C[2], 0.52, 0.012, 0.032, 0.006), box(C[0], C[1] + 0.51, C[2], 0.032, 0.012, 0.52, 0.006)), dark, { part: rotor, shadow: false });
  const dust = burstOf(scene, { speed: 0.9, gravity: 0, seconds: 2 }, Array.from({ length: 70 }, (_, i) => { const a = i * 2.4; const d: Vec3 = [Math.cos(a), 0.06, Math.sin(a)]; return { at: [C[0] + d[0] * 0.2, 0.05, C[2] + d[2] * 0.2] as Vec3, faces: d, r: 0.045, mat: puff, start: i / 70 }; }));

  // ── the luggage train on its way round ──
  const [mx, mz, MR] = [-0.62, -0.17, 0.42];
  const train = scene.part({ pivot: [mx, 0, mz], near: { reach: 0.42, at: [mx + Math.sin(0.7) * MR, 0.1, mz + Math.cos(0.7) * MR], turn: 0.5 } });
  const at = (a: number): [Vec3, number] => [[mx + Math.sin(a) * MR, 0, mz + Math.cos(a) * MR], a + Math.PI / 2];
  const tyres = (t: Thing) => { for (const x of [-0.075, 0.075]) for (const z of [-0.055, 0.055]) t.with(wheel(kit, 0.036, 0.02, "black", "metal"), [x, 0.036, z]); return t; };
  const [p0, y0] = at(0.7);
  scene.put(tyres(new Thing().add(together(box(0, 0.085, 0, 0.066, 0.036, 0.1, 0.012), box(0, 0.14, 0.055, 0.058, 0.035, 0.04, 0.01)), orange)).with(person(kit, { coat: "roof", legs: "dark", hat: "cap", hatMat: "white", sits: true }), [0, 0.13, -0.04], 0, 0.72), p0, { yaw: y0, size: 1.3, part: train });
  [0, 1, 2].forEach((i) => {
    const [p, y] = at(0.7 - 0.78 * (i + 1));
    const bags = [["roof", "water"], ["leaf", "brass"], ["bloom", "wood"]][i] as ["roof", "water"];
    scene.put(tyres(new Thing().add(box(0, 0.085, 0, 0.078, 0.014, 0.1, 0.005), steel)).add(box(-0.022, 0.135, 0.02, 0.045, 0.036, 0.058, 0.01), kit.mat(bags[0])).add(box(0.025, 0.128, -0.045, 0.042, 0.03, 0.034, 0.01), kit.mat(bags[1])).add(box(0, 0.195, 0, 0.034, 0.024, 0.048, 0.01), kit.mat(i % 2 ? "cloth" : "leaf")), p, { yaw: y, size: 1.3, part: train });
  });

  // ── lights along the runway, a windsock, and somebody with two orange sticks ──
  const bulb = kit.mat("runway light", { surface: "light", gain: 1.1, glow: 1, group: 0 });
  for (const z of [RUN - 0.45, RUN + 0.45]) for (let i = 0; i < 11; i++) scene.add(sphere(-2.45 + i * 0.49, 0.03, z, 0.036), bulb, { shadow: false });
  for (const [x, z] of [[-1.5, RUN + 0.46], [0, RUN + 0.46], [1.5, RUN + 0.46]] as const) scene.lamp([x, 0.1, z], { reach: 0.9, power: 0.5, halo: 0.2 });
  const W: Vec3 = [-2.4, 0, 0.22];
  scene.add(pole([W[0], 0, W[2]], [W[0], 0.78, W[2]], 0.02), white);
  const sock = scene.part({ pivot: [W[0], 0.74, W[2]], axis: [0, 0, 1], swing: 0.09, beats: 5, watch: { front: unit([0.46, -0.1, 0.02]), most: 2.4 } });
  scene.add(pole([W[0] + 0.02, 0.74, W[2]], [W[0] + 0.48, 0.64, W[2] + 0.02], 0.082, 0.042), (x) => (fract((x - W[0]) / 0.19) < 0.5 ? orange : white), { part: sock });
  const wind = scene.burst({ at: [W[0] - 0.2, 0.72, W[2]], count: 60, mat: [puff, kit.mat("leaf")], r: 0.03, speed: 1.9, gravity: 0, seconds: 1.8, spread: 0.18, way: [1, -0.06, 0.05], wide: 0.16 });
  const M: Vec3 = [0.88, 0, 0.46];
  const guide = [-1, 1].map((s) => scene.part({ pivot: [M[0] + s * 0.08, 0.36, M[2]], axis: [0, 0, 1], near: { reach: 0.32, at: [M[0], 0.4, M[2]], turn: s * -0.6 } }));
  scene.put(new Thing().add(together(capsule([-0.035, 0.02, 0], [-0.03, 0.15, 0], 0.028), capsule([0.035, 0.02, 0], [0.03, 0.15, 0], 0.028)), kit.mat("roof")).add(melted(0.03, cone(0, 0.215, 0, 0.082, 0.045, 0.085), sphere(0, 0.29, 0, 0.045)), (_x, y) => (Math.abs(y - 0.23) < 0.018 ? white : brass)).add(sphere(0, 0.37, 0.005, 0.058), kit.mat("sand")).add(melted(0.02, ellipsoid(0, 0.4, 0, 0.066, 0.034, 0.066), sphere(-0.07, 0.375, 0, 0.026), sphere(0.07, 0.375, 0, 0.026)), white), M, { yaw: 0.1, size: 1.25 });
  [-1, 1].forEach((s, i) => { const from: Vec3 = [M[0] + s * 0.08, 0.35, M[2] + 0.01]; scene.add(capsule(from, [from[0] + s * 0.11, 0.44, from[2] + 0.02], 0.028), brass, { part: guide[i], shadow: false }); scene.add(capsule([from[0] + s * 0.12, 0.46, from[2] + 0.02], [from[0] + s * 0.14, 0.67, from[2] + 0.02], 0.026), kit.mat("stick", { surface: "cloth", gain: 1.1, glow: 0.7 }), { part: guide[i], shadow: false }); });

  // ── air mail: a pelican in a flying cap, with a case ──
  const pelican = birdOf(kit, { coat: "white", belly: "white", beak: "cloth", wing: "white", tips: "dark", bill: "broad", neck: 0.4, tail: "fan", span: 1.05, broad: 1.15 });
  pelican.body
    .add(without(sphere(0, 0.068, 0.262, 0.0645), box(0, 0.035, 0.31, 0.1, 0.05, 0.062)), red)
    .add(together(...[-1, 1].map((s) => upright(s * 0.052, 0.09, 0.288, 0.024, 0.016))), brass)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.022, -0.05, -0.03], [s * 0.022, -0.15, 0], 0.012))), orange)
    .add(melted(0.008, box(0, -0.235, 0, 0.055, 0.062, 0.095, 0.014)), (_x, y, z) => ({ mat: Math.abs(z) < 0.012 || Math.abs(Math.abs(z) - 0.066) < 0.011 ? brass : red, tone: y > -0.18 ? 1.15 : 1 }));
  flies(scene, pelican, [-1.35, 1.0, 0.75], { yaw: 1.2, size: 1.35, flaps: 0.5, beats: 15, from: [-2.4, 0.62, 0.7], to: [2.4, 1.75, 0.8], speed: 1.7, strolls: 9 });

  // ── trees, cones, and boxes nobody has collected ──
  for (const [x, z, h] of [[-2.42, -1.3, 0.8], [0.42, -1.38, 0.72], [2.4, -1.35, 0.85], [2.42, -0.75, 0.6]] as const) scene.put(kit.tree(h, h * 0.36, { mat: "leaf" }), [x, 0, z]);
  for (const [x, z] of [[0.35, 0.36], [1.18, 0.36], [1.5, 0.5]] as const) scene.add(together(cone(x, 0.07, z, 0.04, 0.008, 0.06), box(x, 0.012, z, 0.055, 0.012, 0.055)), (_x, y) => (Math.abs(y - 0.075) < 0.016 ? white : orange));
  scene.add(upright(0.16, 0.09, -0.62, 0.075, 0.09), blue);
  scene.add(upright(0.32, 0.09, -0.66, 0.075, 0.09), red);

  // ── a heart, drawn by somebody up there ──
  const heart = burstOf(scene, { speed: 0.04, gravity: -0.01, seconds: 6.5 }, Array.from({ length: 150 }, (_, i) => { const t = (i / 150) * Math.PI * 2; const [u, v] = [16 * Math.pow(Math.sin(t), 3), 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]; return { at: [0.92 + u * 0.034, 1.72 + v * 0.034, -1.1 - u * 0.0105] as Vec3, faces: [0, 1, 0] as Vec3, r: 0.062, mat: kit.mat("smoke pink", { surface: "bloom", gain: 1.15, glow: 0.3, soft: true }), start: i / 150, light: [1, 1, 0, 0] as [number, number, number, number] }; }));

  // ── what a touch does ──
  const AIR = 7.5;
  scene.spot("Wave the plane in", [M[0], 0.4, M[2]], 0.26, ...guide.flatMap((part, i) => [0, 0.7, 1.4].map((after) => act.hop(part, 0.65, 0, { turn: i ? -0.95 : 0.95, after }))));
  scene.spot("Hurry the luggage train", p0, 0.32, act.spin(train, 4.5, 2));
  scene.spot("Fill the windsock", [W[0] + 0.24, 0.7, W[2]], 0.32, act.swing(sock, 2.4, { turn: 0.35 }), act.burst(wind), act.burst(wind, 0.9));
  scene.spot("Lift the helicopter", [C[0], 0.35, C[2]], 0.4, act.spin(rotor, 6.4, 15), act.go(lift, 6, { move: [0, 1.05, 0], turn: 0.8, after: 0.4 }), act.go(rotor, 6, { move: [0, 1.05, 0], after: 0.4 }), act.burst(dust, 0.2), act.burst(dust, 4.6));
  scene.spot("Spin the radar", [T[0], 1.62, T[2]], 0.34, act.spin(radar, 3, 5), act.burst(beep), act.burst(beep, 1.4));
  scene.spot("Wave from the terrace", [H[0], 0.62, H[2] + 0.17], 0.4, ...[0, 1, 2, 3].map((i) => act.hop(waving[i % 2], 0.5, 0.14, { after: i * 0.28 })));
  scene.spot("Open or close the hangar", [G[0], 0.35, G[2] + DEEP], 0.5, act.flip(doors[0], 1.8, { move: [-0.6, 0, 0.02] }), act.flip(doors[1], 1.8, { move: [0.6, 0, 0.02] }), act.go(old, 7, { move: [0, 0, 0.5], after: 1.2 }), act.go(prop, 7, { move: [0, 0, 0.5], after: 1.2 }), act.spin(prop, 6, 12, { after: 1.2 }));
  scene.spot("Switch the runway lights", [-1.7, 0.05, RUN + 0.45], 0.42, act.lamps(0));
  scene.spot("Send the plane up", A, 0.6, act.spin(plane, AIR, 1, { move: [0, 1.15, 0] }), act.burst(gust, 0.1), act.burst(gust, AIR * 0.86));
  scene.spot("Draw a heart in the sky", [0.92, 1.6, -1.1], 0.5, act.burst(heart));
  return scene;
}
