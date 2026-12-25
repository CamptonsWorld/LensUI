import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, lathe, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, type Vec3 } from "../shapes";

export function candyLand(): Scene {
  const scene = new Scene("candy-land", "Candy land", { rock: "#D99A62", grass: "#8CE4BC", wall: "#FFE7C8", roof: "#FF9FC6", wood: "#7A4328", water: "#74D2F7", light: "#FFDD5C", pine: "#A978EE", cloth: "#F0384F", bloom: "#FF7DBB", metal: "#C8B4E4", snow: "#FFFFFF" });
  scene.about = "On a cake with a chocolate river, three jelly bears leap over a wafer bridge to your pointer.";
  scene.words = "sweets dessert sugar pink birthday food";
  scene.view = { yaw: 0.44, pitch: 0.42, distance: 17, target: [0, 0.35, 0] };
  scene.light = "day";
  scene.key = [-0.3, 0.52, 0.8];
  scene.sky = skyLike("look-silk-bloom", { handles: [{ x: 0.12, y: 1.02 }, { x: 0.98, y: 0.02 }], stops: ["#F9B9D6", "#FBC9E2", "#C3B4FF", "#A6E6FF", "#FFFFFF"] });
  scene.air.fall = [0.2, 1.5, 7];
  const kit = new Kit(scene, 1709);
  const [choc, cream, pink, mint, red, yellow, grape, blue, biscuit, sponge, stick] = [kit.mat("wood", { gain: 1.2, grain: 0.05 }), kit.mat("white", { gain: 1.3 }), kit.mat("roof", { gain: 1.36, grain: 0.05 }), kit.mat("grass", { gain: 1.12, grain: 0.05 }), kit.mat("cloth"), kit.mat("brass", { gain: 1, grain: 0.04 }), kit.mat("pine", { gain: 1, grain: 0.05 }), kit.mat("water"), kit.mat("biscuit", { surface: "rock", gain: 1.12, grain: 0.1 }), kit.mat("wall", { gain: 1.22 }), kit.mat("trim", { gain: 1.25 })];
  const rose = kit.mat("rose", { surface: "bloom", gain: 1.02, grain: 0.05 });
  const popcorn = kit.mat("popcorn", { surface: "wall", gain: 1.12 });
  const sweets = [red, yellow, mint, grape, blue, pink];

  // ── the cake: sponge, jam and cream, with icing that runs down its side ──
  const R = 2.72;
  const river = (x: number, z: number) => Math.abs(x + 0.62 - 0.5 * Math.sin(z * 1.35 + 0.5)) - 0.27 - 0.05 * Math.sin(z * 4);
  const pond = (x: number, z: number) => flat(x + 1.05, z + 1.5) - 0.66;
  const wet = (x: number, z: number) => Math.min(z > -1.4 ? river(x, z) : 9, pond(x, z));
  scene.add(cylinder(0, -0.56, 0, R, 0.48, 0.04), (x, y, z, _nx, ny) => {
    if (ny < -0.5) return sponge;
    const v = -y;
    if (Math.abs(v - 0.44) < 0.045 || Math.abs(v - 0.76) < 0.045) return { mat: red, tone: 1 };
    if (Math.abs(v - 0.515) < 0.032) return cream;
    return { mat: sponge, tone: 0.92 + 0.14 * noise(x * 7, y * 7, z * 7) - (noise(x * 16, y * 16, z * 16) > 0.42 ? 0.22 : 0) };
  });
  const drip = (a: number) => 0.13 + 0.26 * Math.max(0, Math.sin(a * 13 + 2.2 * Math.sin(a * 3))) ** 1.5 + 0.1 * Math.max(0, Math.sin(a * 7 + 1));
  scene.add(shape((x, y, z) => {
    const [l, a] = [flat(x, z), Math.atan2(z, x)];
    const bed = wet(x, z) < 0 ? -0.14 : 0.03 + 0.012 * noise(x * 2, 1, z * 2);
    return Math.max(l - R - 0.055, y - bed, l > R - 0.02 ? -drip(a) - y : -0.2 - y) * 0.6;
  }, [0, -0.15, 0], R + 0.3), (x, y, z, _nx, ny) => {
    if (ny > 0.5 && wet(x, z) < 0.075) return { mat: cream, tone: 1 };
    // Hundreds and thousands on the icing.
    const [i, j] = [Math.floor(x / 0.066), Math.floor(z / 0.066)];
    if (ny > 0.6 && y > -0.05 && shadeOf(i, j) > 0.94) return { mat: sweets[Math.floor(shadeOf(j, i + 3) * 6)], tone: 1.05 };
    return { mat: pink, tone: 0.98 + 0.07 * noise(x * 2, 3, z * 2) };
  });
  // The river of chocolate, over the edge and down.
  scene.add(shape((x, y, z) => Math.max(wet(x, z), Math.abs(y + 0.055) - 0.03, flat(x, z) - R - 0.03), [-0.7, -0.05, 0], 3.1), (x, _y, z) => ({ mat: choc, tone: 1.12 + 0.35 * Math.max(0, Math.sin(z * 9 + 3 * noise(x * 3, 1, z * 2))) ** 4 }), { moves: DISC.glint, shadow: false });
  const mouth = (() => { let best = [0, 9]; for (let a = 0.9; a < 2.6; a += 0.01) { const d = river(Math.cos(a) * R, Math.sin(a) * R); if (d < best[1]) best = [a, d]; } return best[0]; })();
  const [mx, mz] = [Math.cos(mouth), Math.sin(mouth)];
  for (let i = 0; i < 420; i++) {
    const w = kit.between(-0.25, 0.25);
    scene.disc({ at: [mx * (R + 0.05) - mz * w, -0.06, mz * (R + 0.05) + mx * w], faces: [mx, 0.22, mz], r: kit.between(0.035, 0.055), mat: choc, moves: DISC.fall, start: kit.rnd(), tone: kit.between(0.95, 1.5), light: [1, 0.85, 0.1, 0] });
  }

  // ── the fountain it springs from: three bowls, one above the other ──
  const F: Vec3 = [-1.05, -0.05, -1.5];
  const bowls = [[0.4, 0.56], [0.86, 0.38], [1.24, 0.22]];
  scene.add(pole([F[0], F[1], F[2]], [F[0], 1.36, F[2]], 0.09, 0.045), { mat: choc, tone: 1.1 });
  for (const [y, r] of bowls) {
    scene.add(lathe([F[0], y, F[2]], [[-0.1, 0.04], [-0.03, r * 0.72], [0.03, r]]), { mat: stick, tone: 1.02 });
    scene.add(cylinder(F[0], y + 0.02, F[2], r * 0.97, 0.022), (x, _y, z) => ({ mat: choc, tone: 1.15 + 0.3 * Math.max(0, Math.sin(flat(x - F[0], z - F[2]) * 60)) ** 6 }), { moves: DISC.glint });
    // Chocolate coming over the rim in a curtain.
    const down = y === 0.4 ? 0.38 : y === 0.86 ? 0.42 : 0.35;
    for (let a = 0; a < 6.283; a += 0.03 / r) for (let k = 0; k < down; k += 0.034) {
      const out = r + 0.015 + 0.05 * Math.sqrt(k);
      const gap = Math.sin(a * Math.round(r * 26) + 2 * Math.sin(a * 2)) < 0.42 && k > 0.05 + 0.05 * Math.sin(a * 9);
      if (!gap) scene.disc({ at: [F[0] + Math.cos(a) * out, y + 0.025 - k, F[2] + Math.sin(a) * out], faces: unit([Math.cos(a), 0.2, Math.sin(a)]), r: 0.027, mat: choc, moves: DISC.glint, tone: 1.05 + 0.4 * Math.max(0, Math.sin(a * 21)) });
    }
  }
  const top: Vec3 = [F[0], 1.4, F[2]];
  scene.add(melted(0.03, sphere(top[0], 1.37, top[2], 0.07), sphere(top[0], 1.45, top[2], 0.035)), { mat: choc, tone: 1.3 });
  const gush = scene.burst({ at: top, count: 170, mat: [choc, kit.mat("dark"), choc], r: 0.042, speed: 1.9, gravity: 3.1, seconds: 1.45, spread: 0.5, wide: 0.05 });

  // ── the gingerbread house, with icing on its roof and sweets all over ──
  const H: Vec3 = [0.72, 0.02, -0.62];
  const house = kit.house({ w: 0.62, d: 0.5, h: 0.66, roof: 0.52, eave: 0.12, walls: "planks", wallMat: biscuit, beamMat: cream, roofMat: rose, windows: [["front", -0.36, 0.4, 0.1, 0.12], ["front", 0.36, 0.4, 0.1, 0.12], ["right", 0, 0.4, 0.13, 0.13]], chimney: { x: 0.34, z: -0.18, smoke: false } });
  // Icing that runs over the eaves, drops of jelly along the ridge and down both ends of the roof.
  for (let i = 0; i < 19; i++) for (const q of [-1, 1]) house.add(capsule([-0.72 + i * 0.08, 0.61, q * 0.6], [-0.72 + i * 0.08, 0.57 - 0.1 * shadeOf(i, 4) - (i % 4 === 1 ? 0.05 : 0), q * 0.645], 0.042), cream);
  house.add(capsule([-0.7, 1.235, 0], [0.7, 1.235, 0], 0.07), cream);
  for (let i = 0; i < 9; i++) house.add(ellipsoid(-0.66 + i * 0.165, 1.31, 0, 0.055, 0.062, 0.055), sweets[i % 6]);
  for (const s of [-1, 1]) for (let i = 1; i < 6; i++) for (const q of [-1, 1]) house.add(ellipsoid(s * 0.77, 1.28 - i * 0.118, q * i * 0.112, 0.045, 0.045, 0.045), sweets[(i + (s > 0 ? 2 : 0)) % 6]);
  for (const [x, y] of [[-0.55, 0.14], [-0.2, 0.62], [0.2, 0.62], [0.55, 0.14]]) house.add(tipped(cylinder(x, y, 0.51, 0.045, 0.02, 0.008), [x, y, 0.51], [1, 0, 0], Math.PI / 2), sweets[Math.floor(shadeOf(x * 9, y) * 6)], { shadow: false });
  const cane = (h: number, r: number, thick = 0.035): Thing => {
    const t = new Thing();
    const at = (u: number): Vec3 => { const straight = h / (h + Math.PI * r); return u < straight ? [0, (u / straight) * h, 0] : (() => { const a = ((u - straight) / (1 - straight)) * Math.PI * 1.08; return [r - Math.cos(a) * r, h + Math.sin(a) * r, 0] as Vec3; })(); };
    const n = 26;
    for (let i = 0; i < n; i++) t.add(capsule(at(i / n), at((i + 1) / n), thick), (x, y, z) => (fract((Math.atan2(z, x - at(i / n)[0]) / 6.2832) + (i + y * 0.01) * 0.24) < 0.5 ? red : cream));
    return t;
  };
  house.with(cane(0.5, 0.11), [-0.3, 0, 0.68], 0).with(cane(0.5, 0.11), [0.3, 0, 0.68], Math.PI);
  scene.put(house, H, { yaw: 0.14, size: 1.12 });
  // A path of flat sweets up to its door.
  for (let i = 0; i < 6; i++) scene.add(cylinder(H[0] + 0.1 + 0.1 * Math.sin(i * 1.3), 0.035, H[2] + 0.98 + i * 0.27, 0.115, 0.03, 0.015), { mat: sweets[(i * 2 + 1) % 6], tone: 0.98 });

  // ── the hill of ice cream: three scoops, sauce, and a cone put on like a hat ──
  const I: Vec3 = [1.86, 0, -1.28];
  const scoop = (x: number, y: number, z: number, r: number, seed: number) => uneven(melted(0.06, ellipsoid(x, y, z, r, r * 0.86, r), ring(x, y - r * 0.55, z, r * 0.86, r * 0.16)), 0.03, 9, seed);
  scene.add(scoop(I[0], 0.36, I[2], 0.56, 1), (x, y, z) => (shadeOf(Math.floor(x / 0.06), Math.floor(y / 0.06) + 7 * Math.floor(z / 0.06)) > 0.95 ? { mat: red, tone: 0.9 } : { mat: rose, tone: 1.02 }));
  scene.add(scoop(I[0] + 0.03, 0.92, I[2], 0.44, 2), (x, y, z) => (shadeOf(Math.floor(x / 0.07), Math.floor(y / 0.07) + 7 * Math.floor(z / 0.07)) > 0.93 ? choc : mint));
  const vanilla = scoop(I[0] - 0.02, 1.37, I[2], 0.33, 3);
  const sauce = (x: number, y: number, z: number): Paint => { const a = Math.atan2(z - I[2], x - I[0]); return y > 1.4 - 0.22 * Math.max(0, Math.sin(a * 5 + 1)) - 0.05 ? { mat: choc, tone: 1.15 } : { mat: sponge, tone: 1.12 }; };
  scene.add(vanilla, sauce);
  const C: Vec3 = [I[0] - 0.02, 1.72, I[2]];
  const cherry = scene.part({ pivot: C, axis: [0.4, 0, 1], near: { reach: 0.36, turn: 0.5, move: [0, 0.06, 0] } });
  scene.add(sphere(C[0], C[1], C[2], 0.105), { mat: red, tone: 1.05 }, { part: cherry });
  scene.add(capsule([C[0], C[1] + 0.09, C[2]], [C[0] + 0.09, C[1] + 0.27, C[2] - 0.02], 0.015), kit.mat("leaf"), { part: cherry });
  // A wafer and a biscuit cone stuck in its side.
  const waffle = (u: number, v: number): Paint => ({ mat: biscuit, tone: fract(u / 0.075) < 0.24 || fract(v / 0.075) < 0.24 ? 0.68 : 1.12 });
  scene.add(tipped(box(I[0] + 0.36, 1.42, I[2] - 0.08, 0.11, 0.34, 0.028, 0.01), [I[0] + 0.36, 1.2, I[2]], [0, 0, 1], -0.42), (x, y) => waffle(x + y * 0.4 + 9, y - x * 0.4));
  scene.add(tipped(cone(I[0] - 0.62, 0.3, I[2] + 0.5, 0.17, 0.012, 0.32), [I[0] - 0.62, 0.02, I[2] + 0.5], [0, 0, 1], 0.12), (x, y, z) => waffle(Math.atan2(z - I[2] - 0.5, x - I[0] + 0.62) * 0.2 + y * 0.5 + 9, y - Math.atan2(z - I[2] - 0.5, x - I[0] + 0.62) * 0.1 + 9));

  // ── lollipops. Each is a part, so it can spin ──
  const lolly = (x: number, z: number, h: number, r: number, a: number, b: number, way: number) => {
    scene.add(pole([x, 0, z], [x, h, z], 0.024), cream);
    const at: Vec3 = [x, h + r * 0.85, z];
    const part = scene.part({ pivot: at, axis: [Math.sin(0.5), 0, Math.cos(0.5)], near: { reach: 0.5, turn: 0.8 * way } });
    const disc = tipped(upright(0, 0, 0, r, 0.05), [0, 0, 0], [0, 1, 0], -Math.PI / 2 + 0.5);
    scene.put(new Thing().add(disc, (X, Y, Z) => { const u = X * Math.cos(0.5) - Z * Math.sin(0.5); const d = flat(u, Y); return fract((Math.atan2(Y, u) / 6.2832) * 2 * way + d / (r * 0.62)) < 0.5 ? a : b; }), at, { part });
    return part;
  };
  const lollies = [lolly(-2.12, -0.82, 0.86, 0.42, red, cream, 1), lolly(-1.72, -1.72, 1.06, 0.33, blue, cream, -1), lolly(2.3, 0.05, 0.62, 0.34, grape, yellow, 1)];

  // ── three bears of jelly, who leap over a bridge of wafers in a row ──
  scene.add(box(-0.36, 0.004, 1.55, 0.53, 0.036, 0.28, 0.012), (x, _y, z) => waffle(x + 9, z + 9));
  const bear = (mat: number): Thing =>
    new Thing()
      .add(melted(0.045, ellipsoid(0, 0.17, 0, 0.105, 0.125, 0.085), sphere(0, 0.345, 0.012, 0.085), sphere(-0.07, 0.42, 0, 0.034), sphere(0.07, 0.42, 0, 0.034), capsule([-0.09, 0.24, 0.02], [-0.13, 0.17, 0.09], 0.036), capsule([0.09, 0.24, 0.02], [0.13, 0.17, 0.09], 0.036), capsule([-0.055, 0.08, 0.02], [-0.075, 0.035, 0.1], 0.045), capsule([0.055, 0.08, 0.02], [0.075, 0.035, 0.1], 0.045), sphere(0, 0.325, 0.085, 0.036)), (_x, y, z) => ({ mat, tone: 0.94 + 0.3 * clamp(y / 0.42, 0, 1) + (z > 0.05 ? 0.08 : 0) }))
      .add(together(sphere(-0.032, 0.37, 0.088, 0.013), sphere(0.032, 0.37, 0.088, 0.013), sphere(0, 0.34, 0.12, 0.013)), choc, { shadow: false });
  const places: Vec3[] = [[0.98, 0.04, 1.56], [0.52, 0.04, 1.6], [0.1, 0.04, 1.54]];
  const lead = scene.followers.length;
  const bears = [red, yellow, kit.mat("leaf", { gain: 1.2 })].map((mat, i) =>
    comes(scene, bear(mat), places[i], { yaw: 0.65 - i * 0.12, size: 1.24, leaps: [0.21, 0.42], ...(i ? { after: { who: lead, gap: i * 0.46 } } : { from: [-1.24, 0.04, 1.53], to: [1.44, 0.04, 1.6], speed: 1.9, strolls: 11 }) })
  );

  // ── a tree of candyfloss, cupcakes, rings, a box of popcorn, sweets by the river ──
  const N: Vec3 = [-1.72, 0, 0.42];
  scene.put(kit.tree(1.12, 0.5, { mat: "bloom", with: "roof", bark: "trim", lean: 0.05 }), N);
  const sprinkles = scene.burst({ at: [N[0], 0.95, N[2]], count: 210, mat: sweets, r: 0.034, speed: 0.75, gravity: 1.7, seconds: 1.5, spread: 1.5, up: 0.55, wide: 0.36 });
  scene.put(kit.tree(0.85, 0.36, { mat: "ice", with: "white", bark: "trim", lean: -0.04 }), [0.3, 0, -1.98]);
  const cupcake = (paper: number, icing: number): Thing =>
    new Thing()
      .add(lathe([0, 0, 0], [[0, 0.13], [0.17, 0.19]]), (x, _y, z) => ({ mat: paper, tone: Math.sin(Math.atan2(z, x) * 16) > 0 ? 1.05 : 0.78 }))
      .add(melted(0.03, ring(0, 0.2, 0, 0.12, 0.075), ring(0, 0.29, 0, 0.07, 0.065), sphere(0, 0.36, 0, 0.055)), (x, y, z) => (shadeOf(Math.floor(x / 0.05), Math.floor(y / 0.05) + 9 * Math.floor(z / 0.05)) > 0.9 ? yellow : icing))
      .add(sphere(0, 0.43, 0, 0.045), red);
  for (const [x, z, a, b, s] of [[-1.62, 1.36, blue, pink, 1.2], [2.05, 1.18, red, cream, 1.15], [1.72, -0.28, grape, mint, 0.9]]) scene.put(cupcake(a, b), [x, 0.02, z], { size: s });
  scene.add(tipped(ring(-0.98, 0.21, 2.12, 0.15, 0.075), [-0.98, 0.21, 2.12], [1, 0, 0.2], 1.25), (x, y, z) => (z > 2.12 ? (shadeOf(Math.floor(x / 0.045), Math.floor(y / 0.045)) > 0.82 ? cream : { mat: rose, tone: 1 }) : biscuit));
  for (let i = 0; i < 34; i++) {
    const [x, z] = [kit.between(-2.4, 2.4), kit.between(-1.1, 2.4)];
    if (flat(x, z) > R - 0.15 || wet(x, z) < 0.1 || wet(x, z) > 0.42 || Math.abs(z - 1.56) < 0.3) continue;
    scene.add(ellipsoid(x, 0.05, z, 0.062, 0.05, 0.05), sweets[i % 6]);
  }
  const P: Vec3 = [1.78, 0, 0.62];
  const box0 = scene.part({ pivot: P, axis: [0, 0, 1], near: { reach: 0.32, turn: 0.1 } });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.12], [0.36, 0.17]]), (x, _y, z) => (fract((Math.atan2(z, x) / 6.2832) * 7) < 0.5 ? red : cream)).add(uneven(ellipsoid(0, 0.38, 0, 0.17, 0.09, 0.17), 0.05, 13, 2), popcorn), P, { size: 1.05, part: box0 });
  const pop = scene.burst({ at: [P[0], 0.42, P[2]], count: 90, mat: [popcorn, cream], r: 0.052, speed: 1.7, gravity: 2.4, seconds: 1.7, spread: 0.55, wide: 0.1 });

  // ── candles around the rim ──
  const flame = kit.mat("candle", { surface: "light", gain: 1.2, glow: 1, group: 1, soft: true });
  [-0.12, 0.4, 0.78, 1.62, 2.55, 3.0, 3.5].forEach((a, i) => {
    const [x, z] = [Math.cos(a) * 2.45, Math.sin(a) * 2.45];
    scene.add(cylinder(x, 0.2, z, 0.045, 0.19, 0.01), (X, y, Z) => (fract(y / 0.13 + Math.atan2(Z - z, X - x) / 6.2832) < 0.5 ? sweets[i % 6] : cream));
    for (let k = 0; k < 10; k++) scene.disc({ at: [x + kit.between(-0.014, 0.014), 0.42 + k * 0.014, z], faces: [0, 1, 0], r: 0.044 - k * 0.003, mat: flame, moves: DISC.flame, start: k / 10, light: [1, 1, 0, 1] });
  });
  scene.lamp([Math.cos(0.78) * 2.3, 0.5, Math.sin(0.78) * 2.3], { reach: 1.1, power: 0.7, group: 1, halo: 0.2 });

  scene.spot("Pop the popcorn", [P[0], 0.35, P[2]], 0.28, act.swing(box0, 1.2, { turn: 0.16 }), act.burst(pop), act.burst(pop, 0.45), act.burst(pop, 0.95));
  scene.spot("Shake the candyfloss tree", [N[0], 0.9, N[2]], 0.45, act.burst(sprinkles), act.burst(sprinkles, 0.6));
  scene.spot("Spin the lollipops", [-2.1, 1.22, -0.85], 0.5, ...lollies.map((p, i) => act.spin(p, 3 + i * 0.4, i % 2 ? -3 : 3)));
  scene.spot("Make the bears dance", { who: lead, at: [places[0][0] - 0.1, 0.3, places[0][2]] }, 0.45, ...bears.flatMap(({ who, part }, i) => [act.hop(part, 0.55, 0.24, { after: i * 0.18 }), act.spin({ who, through: [places[i][0], 0.32, places[i][2]], along: [0, 0, 1] }, 0.8, i % 2 ? 1 : -1, { move: [0, 0.5, 0], after: 0.75 + i * 0.18 })]));
  scene.spot("Bounce the cherry", [C[0], C[1] - 0.1, C[2]], 0.42, act.hop(cherry, 0.95, 0.62, { turn: 6.2832 }), act.hop(cherry, 0.5, 0.18, { after: 0.95 }));
  scene.spot("Make the chocolate gush", [F[0], 0.85, F[2]], 0.5, act.burst(gush), act.burst(gush, 0.5), act.burst(gush, 1.05));
  scene.spot("Light or put out the candles", [Math.cos(0.78) * 2.45, 0.3, Math.sin(0.78) * 2.45], 0.42, act.lamps(1));
  return scene;
}
