import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function handheldGame(): Scene {
  const scene = new Scene("handheld-game", "Handheld game", { rock: "#8C86A8", grass: "#62D26F", wall: "#F6E4C6", roof: "#8658E8", wood: "#B0704A", water: "#38C6F0", light: "#FFD84A", pine: "#2FA38C", cloth: "#F0406A", bloom: "#FF86CC", metal: "#A8B4DC", snow: "#FFFFFF" });
  scene.about = "A game level that pops up out of the screen. Its hero in a scarf jumps to your pointer, past coins and a slime.";
  scene.words = "retro gaming console platformer castle grass";
  scene.view = { yaw: 0.3, pitch: 0.46, distance: 17, target: [0, 0.35, 0] };
  scene.light = "day";
  scene.sky = skyLike("look-pixel-quest", { loop: 40 });
  const kit = new Kit(scene, 8086);
  const [grass, soil, stone, wood, white, black, dark, gold, red, steel, trunk] = [kit.mat("grass", { gain: 1.2 }), kit.mat("earth", { surface: "wood", gain: 1.05, grain: 0.06 }), kit.mat("stone"), kit.mat("wood"), kit.mat("white"), kit.mat("black"), kit.mat("slate", { surface: "rock", gain: 0.55, grain: 0.05 }), kit.mat("gold", { surface: "light", gain: 1.0, glow: 0.35 }), kit.mat("cloth"), kit.mat("metal"), kit.mat("trunk", { surface: "wood", gain: 0.7 })];

  // ── the handheld: a rounded shell with a screen, an arrow pad, buttons, a slot for a cartridge ──
  const [W, D] = [2.32, 1.42];
  const plate = (x: number, z: number, w: number, d: number, r: number) => Math.hypot(Math.max(0, Math.abs(x) - w + r), Math.max(0, Math.abs(z) - d + r)) - r;
  const shell = kit.mat("shell", { surface: "roof", gain: 1.12, grain: 0.03 });
  const [SW, SD] = [1.3, 0.92];
  const screen = kit.mat("screen", { surface: "water", gain: 1.1, glow: 0.8, group: 0, grain: 0.02 });
  scene.add(
    shape((x, y, z) => {
      const side = plate(x, z, W, D, 0.42);
      const round = Math.hypot(Math.max(0, side + 0.1), Math.max(0, Math.abs(y + 0.2) - 0.1)) - 0.1;
      const well = Math.max(plate(x, z, SW + 0.03, SD + 0.03, 0.06), -0.055 - y);
      const slot = Math.max(Math.abs(x) - 0.56, Math.abs(z + D - 0.13) - 0.075, -0.3 - y);
      return Math.max(round, -well, -slot);
    }, [0, -0.2, 0], 2.8),
    (x, y, z, _nx, ny) => {
      if (plate(x, z, SW, SD, 0.05) < 0 && y < -0.03) return { mat: screen, tone: 0.86 + ((Math.floor(x / 0.14) + Math.floor(z / 0.14)) & 1 ? 0.14 : 0) };
      if (plate(x, z, SW + 0.17, SD + 0.14, 0.12) < 0 && ny > 0.5) return { mat: dark, tone: 1.3 };
      if (y < -0.24) return { mat: shell, tone: 0.82 };
      if (Math.abs(y + 0.2) < 0.018) return { mat: dark, tone: 1.1 };
      // Holes for the sound, bottom right.
      const [u, w] = [x - 1.84, z - 0.98];
      if (ny > 0.6 && Math.abs(u) < 0.2 && Math.abs(w) < 0.2 && Math.hypot(fract(u / 0.1) - 0.5, fract(w / 0.1) - 0.5) < 0.3) return { mat: dark, tone: 0.9 };
      return { mat: shell, tone: 1.02 };
    }
  );
  scene.lamp([-0.5, 0.35, 0.3], { reach: 1.3, power: 0.7 });
  scene.lamp([0.6, 0.35, 0.3], { reach: 1.3, power: 0.7 });
  const PAD: Vec3 = [-1.86, 0.02, 0.12];
  const pad = scene.part({ pivot: PAD, axis: [0, 0, 1], near: { reach: 0.4, turn: 0.07 } });
  scene.add(together(box(PAD[0], 0.02, PAD[2], 0.26, 0.05, 0.09, 0.02), box(PAD[0], 0.02, PAD[2], 0.09, 0.05, 0.26, 0.02)), (x, y, z) => {
    const [u, w] = [Math.abs(x - PAD[0]), Math.abs(z - PAD[2])];
    return { mat: dark, tone: y > 0.05 && ((u > 0.15 && u < 0.23 && w < (0.23 - u) * 0.8) || (w > 0.15 && w < 0.23 && u < (0.23 - w) * 0.8)) ? 2.4 : 1.1 };
  }, { part: pad });
  const knobs = ([[1.72, 0.3, red], [2.0, 0.0, kit.mat("water")]] as const).map(([x, z, mat]) => {
    const part = scene.part({ pivot: [x, 0.03, z], axis: [0, 1, 0], near: { reach: 0.24, move: [0, -0.034, 0] } });
    scene.add(cylinder(x, 0.03, z, 0.125, 0.055, 0.03), { mat, tone: 1.1 }, { part });
    return part;
  });
  for (const x of [-0.24, 0.24]) scene.add(tipped(capsule([x - 0.1, 0.01, 1.24], [x + 0.1, 0.01, 1.24], 0.036), [x, 0.01, 1.24], [0, 1, 0], 0.35), { mat: steel, tone: 0.9 });
  scene.add(sphere(-1.62, 0.005, -0.7, 0.035), kit.mat("light on", { surface: "cloth", gain: 1.2, glow: 0.95, group: 0 }), { shadow: false });
  const CART: Vec3 = [0, 0.05, -D + 0.13];
  const cartridge = scene.part({ pivot: CART, axis: [0, 1, 0], shown: [0, 0.3, 0], near: { reach: 0.5, at: [0, 0.24, CART[2]], move: [0, 0.09, 0] } });
  scene.add(box(0, 0.06, CART[2], 0.52, 0.3, 0.055, 0.02), (x, y, z) => {
    if (z < CART[2] + 0.04 && y < 0.34) return { mat: steel, tone: 0.95 };
    if (Math.abs(x) < 0.4 && y > -0.06 && y < 0.28 && z > CART[2]) return y - 0.02 < 0.09 * Math.abs(Math.sin(x * 9)) ? { mat: grass, tone: 1.1 } : flat(x - 0.2, y - 0.2) < 0.05 ? { mat: gold, tone: 1.2 } : { mat: kit.mat("water"), tone: 1.1 };
    return { mat: steel, tone: fract(x / 0.12) < 0.2 && y > 0.32 ? 0.7 : 1.05 };
  }, { part: cartridge });

  // ── the level: blocks of grass on a sea of light ──
  const U = 0.14;
  const S = -0.06;
  const blocks: [number, number, number, number, number][] = [[-9, -4, -6, 6, 1], [-9, -5, -6, -1, 2], [-9, -7, -6, -3, 4], [-4, -2, -1, 4, 1], [1, 9, -6, 6, 1], [3, 9, -6, 2, 2], [4, 9, -6, -1, 3]];
  const level = blocks.map(([x0, x1, z0, z1, h]) => box(((x0 + x1) / 2) * U, S + (h * U) / 2, ((z0 + z1) / 2) * U, ((x1 - x0) / 2) * U, (h * U) / 2, ((z1 - z0) / 2) * U, 0.008));
  const topAt = (x: number, z: number) => S + U * Math.max(0, ...blocks.filter(([x0, x1, z0, z1]) => x / U >= x0 && x / U <= x1 && z / U >= z0 && z / U <= z1).map((b) => b[4]));
  scene.add(together(...level), (x, y, z, nx, ny, nz) => {
    const check = (Math.floor(x / U + 100) + Math.floor(z / U + 100)) & 1;
    if (ny > 0.6) return { mat: grass, tone: check ? 1.12 : 0.96 };
    const v = fract((y - S) / U);
    const along = Math.abs(nx) > Math.abs(nz) ? z : x;
    if (y > topAt(x - nx * 0.05, z - nz * 0.05) - 0.05 - 0.02 * (Math.floor(along / 0.035) & 1)) return { mat: grass, tone: 0.8 };
    return { mat: soil, tone: v < 0.1 || fract(along / U) < 0.1 ? 0.72 : 1.0 + 0.14 * (shadeOf(Math.floor(along / 0.07), Math.floor(y / 0.07)) - 0.5) };
  });
  const cube = (x: number, y: number, z: number, r: number) => box(x, y, z, r, r, r, 0.008);
  for (const [x, z, h] of [[-1.12, -0.6, 0], [-0.68, -0.66, 1], [0.32, -0.68, 1], [1.12, 0.66, 0]] as const) {
    const y = topAt(x, z);
    scene.add(box(x, y + 0.09, z, 0.035, 0.1, 0.035), trunk);
    scene.add(together(cube(x, y + 0.26, z, 0.13), cube(x, y + 0.42, z, 0.085), ...(h ? [cube(x + 0.1, y + 0.3, z + 0.05, 0.075)] : [])), (px, py, pz) => ({ mat: kit.mat("pine"), tone: 1.1 + ((Math.floor(px / 0.05) + Math.floor(py / 0.05) + Math.floor(pz / 0.05)) & 1 ? 0.14 : 0) }));
  }
  const cloudy = kit.mat("cloudy", { surface: "snow", gain: 1.1, glow: 0.4, grain: 0.03 });
  const clouds = ([[-0.66, 1.5, -0.62, 1], [0.34, 1.28, -0.5, 0.8]] as const).map(([x, y, z, s], i) => {
    const part = scene.part({ pivot: [x, y, z], axis: [0, 1, 0], move: [0.16, 0, 0], beats: 1, start: i * 0.4 });
    scene.add(together(box(x, y, z, 0.3 * s, 0.075 * s, 0.13 * s, 0.01), box(x - 0.05 * s, y + 0.1 * s, z, 0.16 * s, 0.07 * s, 0.1 * s, 0.01)), { mat: cloudy, tone: 1 }, { part });
    return part;
  });

  // A tower at the end, with a door, a banner and somebody at the window.
  const TX = 0.92;
  const TZ = -0.42;
  const TY = topAt(TX, TZ);
  scene.add(
    without(together(box(TX, TY + 0.3, TZ, 0.25, 0.32, 0.25, 0.006), box(TX, TY + 0.64, TZ, 0.29, 0.05, 0.29, 0.006), ...[-1, 0, 1].flatMap((i) => [-1, 0, 1].filter((k) => i || k).map((k) => box(TX + i * 0.24, TY + 0.74, TZ + k * 0.24, 0.05, 0.06, 0.05)))), box(TX, TY + 0.13, TZ + 0.25, 0.08, 0.14, 0.06), box(TX, TY + 0.46, TZ + 0.25, 0.06, 0.07, 0.06)),
    (x, y, z, nx, _ny, nz) => {
      const along = Math.abs(nx) > Math.abs(nz) ? z : x;
      const row = Math.floor((y - TY) / 0.08);
      if (Math.abs(x - TX) < 0.075 && z > TZ + 0.17 && z < TZ + 0.22) return { mat: black, tone: 1 };
      return { mat: stone, tone: fract((y - TY) / 0.08) < 0.14 || fract(along / 0.14 + (row & 1) * 0.5) < 0.1 ? 0.8 : 1.15 };
    }
  );
  scene.add(together(box(TX - 0.16, TY + 0.44, TZ + 0.265, 0.055, 0.13, 0.008)), (_x, y) => ({ mat: fract(y / 0.09) < 0.4 ? gold : red, tone: 1.1 }));
  scene.add(together(pole([TX, TY + 0.68, TZ], [TX, TY + 1.12, TZ], 0.014), sphere(TX, TY + 1.13, TZ, 0.022)), steel);
  const banner = scene.part({ pivot: [TX, TY + 1.02, TZ], axis: [0, 1, 0], swing: 0.25, beats: 4 });
  scene.add(shape((x, y, z) => Math.max(TX - x, x - TX - 0.26, Math.abs(y - TY - 1.02) - 0.08 * (1 - (x - TX) / 0.3), Math.abs(z - TZ) - 0.014) * 0.8, [TX + 0.13, TY + 1.02, TZ], 0.18), { mat: red, tone: 1.15 }, { part: banner });

  // Four blocks float in the gap, for a hero who runs along the front.
  for (let i = 0; i < 5; i++) { const x = (i - 3.5) * U; scene.add(box(x, 0.045, 5 * U, U / 2 - 0.008, 0.034, U * 0.95, 0.01), (px, py, pz) => ({ mat: gold, tone: py < 0.07 ? 0.72 : Math.max(Math.abs(px - x) / (U / 2), Math.abs(pz - 5 * U) / (U * 0.95)) > 0.8 ? 0.8 : 1.08 })); }

  // ── the hero, the coins, the slime, the chest, a lift over the gap ──
  const HX = -0.72;
  const HZ = 0.24;
  const H: Vec3 = [HX, topAt(HX, HZ), HZ];
  const LOOKS = 1;
  const ahead: Vec3 = [Math.sin(LOOKS), 0, Math.cos(LOOKS)];
  // He jumps to wherever somebody points, along the front of the level.
  const runs = scene.follower({ home: H, front: ahead, from: [-1.18, H[1], 4.9 * U], to: [0.94, H[1], 5.1 * U], speed: 2.2, strolls: 9 });
  const hero = scene.part({ pivot: [H[0], H[1] + 0.16, H[2]], axis: [ahead[2], 0, -ahead[0]], swing: -0.2, move: [0, 0.24, 0], with: { who: runs, pace: Math.PI / 0.52, leaps: true } });
  const blue = kit.mat("hero", { surface: "water", gain: 1.0, glow: 0.2 });
  scene.put(
    new Thing()
      .add(together(box(0, 0.1, 0, 0.07, 0.065, 0.055, 0.015), box(-0.035, 0.025, 0, 0.026, 0.03, 0.03, 0.008), box(0.035, 0.025, 0.01, 0.026, 0.03, 0.03, 0.008), box(-0.09, 0.11, 0.01, 0.02, 0.045, 0.025, 0.008), box(0.09, 0.11, 0.01, 0.02, 0.045, 0.025, 0.008)), blue)
      .add(box(0, 0.26, 0, 0.105, 0.09, 0.09, 0.025), (x, y, z) => (z > 0.07 && Math.abs(y - 0.26) < 0.05 && Math.abs(x) < 0.082 ? (Math.abs(Math.abs(x) - 0.04) < 0.016 && Math.abs(y - 0.262) < 0.03 ? { mat: white, tone: 1.4 } : { mat: black, tone: 1 }) : { mat: blue, tone: 1.1 }))
      .add(together(box(0, 0.172, 0, 0.082, 0.02, 0.07, 0.01), box(-0.05, 0.16, -0.1, 0.026, 0.022, 0.05, 0.008), box(-0.09, 0.15, -0.17, 0.026, 0.022, 0.045, 0.008)), red)
      .add(together(pole([0, 0.34, 0], [0, 0.41, 0], 0.01), sphere(0, 0.42, 0, 0.022)), gold),
    H, { yaw: LOOKS, size: 1.22, part: hero }
  );
  const coins = [0, 1, 2, 3].map((i) => {
    const c: Vec3 = [-0.36 + i * 0.2, S + 0.56 + 0.16 * Math.sin(((i + 0.5) / 4) * Math.PI), HZ];
    const part = scene.part({ pivot: c, axis: [0, 1, 0], turns: 8, start: i * 0.4, near: { reach: 0.3, of: [runs], move: [0, 0.13, 0] } });
    scene.add(tipped(cylinder(...c, 0.082, 0.02, 0.006), c, [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: gold, tone: Math.hypot(x - c[0], y - c[1]) > 0.06 ? 0.85 : 1.25 }), { part });
    return { part, c };
  });
  const L: Vec3 = [-0.06, S + 0.2, HZ];
  const lift = scene.part({ pivot: L, axis: [0, 0, 1], move: [0, 0.07, 0], beats: 3 });
  scene.add(box(...L, 0.19, 0.035, 0.14, 0.01), (x, y) => ({ mat: y > L[1] + 0.02 ? grass : wood, tone: fract(x / 0.095) < 0.12 ? 0.75 : 1.1 }), { part: lift });
  const Q: Vec3 = [0.3, topAt(0.3, 0.42), 0.42];
  const slime = scene.part({ pivot: Q, axis: [0, 1, 0], swing: 0.3, move: [0.07, 0, 0], beats: 3, near: { reach: 0.3, at: [Q[0], Q[1] + 0.1, Q[2]], of: [runs], move: [0, -0.05, 0] } });
  scene.watches(slime, Q, 0, 1.1);
  const goo = kit.mat("goo", { surface: "bloom", gain: 1.1, glow: 0.35, grain: 0.03 });
  scene.add(shape((x, y, z) => Math.max(ellipsoid(Q[0], Q[1] + 0.05, Q[2], 0.15, 0.16, 0.14).dist(x, y, z), Q[1] - y), [Q[0], Q[1] + 0.09, Q[2]], 0.19), (_x, y) => ({ mat: goo, tone: y > Q[1] + 0.17 ? 1.4 : 1 }), { part: slime });
  for (const s of [-1, 1]) scene.add(sphere(Q[0] + s * 0.05, Q[1] + 0.11, Q[2] + 0.11, 0.026), black, { part: slime });
  const T: Vec3 = [0.72, topAt(0.72, 0.1), 0.12];
  const oak = kit.mat("oak", { surface: "wood", gain: 1.2, glow: 0.1 });
  const chestPaint = (x: number, y: number) => ({ mat: Math.abs(Math.abs(x - T[0]) - 0.11) < 0.02 || Math.abs(y - T[1] - 0.12) < 0.018 ? gold : oak, tone: 1.05 });
  scene.add(without(box(T[0], T[1] + 0.07, T[2], 0.15, 0.07, 0.1, 0.008), box(T[0], T[1] + 0.12, T[2], 0.125, 0.06, 0.075)), chestPaint);
  scene.add(box(T[0], T[1] + 0.075, T[2], 0.12, 0.025, 0.07), gold);
  const lid = scene.part({ pivot: [T[0], T[1] + 0.14, T[2] - 0.1], axis: [1, 0, 0], near: { reach: 0.32, at: [T[0], T[1] + 0.14, T[2]], turn: -0.5, stays: 0.8 } });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - T[0]) - 0.155, Math.hypot(y - T[1] - 0.14, z - T[2]) - 0.105, T[1] + 0.14 - y), [T[0], T[1] + 0.19, T[2]], 0.2), chestPaint, { part: lid });
  // It flies out ahead of him, wherever he is.
  const thrown = (far: number): Vec3 => [H[0] + ahead[0] * far, H[1] + 0.2, H[2] + ahead[2] * far];
  const F = thrown(0.56);
  const ball = scene.part({ pivot: F, axis: [0, 0, 1], away: true, with: { who: runs } });
  const fire = kit.mat("fireball", { surface: "light", gain: 1.1, glow: 0.95 });
  scene.add(sphere(...F, 0.06), fire, { part: ball, shadow: false });

  const ping = scene.burst({ at: [coins[1].c[0] + 0.1, coins[1].c[1], HZ], count: 70, mat: [gold, white], r: 0.024, speed: 1.0, gravity: 0.8, seconds: 1.0, spread: 1.6, wide: 0.3, light: [1, 1, 0.5, 0] });
  const splat = scene.burst({ at: [Q[0], Q[1] + 0.06, Q[2]], count: 70, mat: goo, r: 0.032, speed: 1.0, gravity: 2.2, seconds: 0.9, spread: 1.6, wide: 0.1, light: [1, 0.9, 0.5, 0] });
  const loot = scene.burst({ at: [T[0], T[1] + 0.16, T[2]], count: 110, mat: [gold, red, kit.mat("water"), goo], r: 0.028, speed: 1.55, gravity: 2.2, seconds: 1.4, spread: 0.7, wide: 0.08, light: [1, 1, 0.5, 0] });
  const boom = scene.burst({ who: runs, at: thrown(1.05), count: 80, mat: [fire, red, white], r: 0.034, speed: 1.0, gravity: 0.6, seconds: 0.9, ball: true, wide: 0.05, light: [1, 1, 0.6, 0] });

  scene.spot("Make the hero jump", { who: runs, at: [H[0], H[1] + 0.24, H[2]] }, 0.24, act.hop(hero, 1.0, 0.62), act.spin(hero, 1.0, -1), act.hop(hero, 0.5, 0.16, { after: 1.05 }));
  scene.spot("Grab the coins", [coins[1].c[0] + 0.1, coins[1].c[1] + 0.02, HZ], 0.32, ...coins.map(({ part }, i) => act.hop(part, 0.9, 0.42, { after: i * 0.14 })), act.burst(ping, 0.35), act.burst(ping, 0.8));
  scene.spot("Squash the slime", [Q[0], Q[1] + 0.1, Q[2] + 0.04], 0.2, act.go(slime, 2.6, { move: [0, -0.2, 0] }), act.burst(splat, 0.35));
  scene.spot("Open the treasure chest", [T[0], T[1] + 0.12, T[2] + 0.04], 0.2, act.go(lid, 3.6, { turn: -1.9 }), act.burst(loot, 0.45), act.burst(loot, 0.95));
  scene.spot("Press the arrow pad", [PAD[0], 0.08, PAD[2]], 0.28, act.go(pad, 2.6, { turn: 0.13 }), act.go(hero, 2.6, { move: [0.24, 0, 0] }), ...[0, 0.2, 0.4, 0.6].map((t) => act.hop(hero, 0.2, 0.05, { after: t })));
  scene.spot("Press the red button", [1.72, 0.1, 0.3], 0.17, act.go(knobs[0], 0.7, { move: [0, -0.06, 0] }), act.hop(hero, 0.5, 0.16, { after: 0.05 }), act.pass(ball, 0.65, [ahead[0] * 0.49, 0, ahead[2] * 0.49], 0.15), act.bow(ball, 0.65, [0, 0.13, 0], 0.15), act.burst(boom, 0.76));
  scene.spot("Press the blue button", [2.0, 0.1, 0.0], 0.17, act.go(knobs[1], 0.7, { move: [0, -0.06, 0] }), act.hop(lift, 1.6, 0.5, { after: 0.1 }), ...clouds.map((p, i) => act.hop(p, 1.2, 0.16, { after: 0.2 + i * 0.2 })));
  scene.spot("Pop out the cartridge", [0, 0.24, CART[2] + 0.05], 0.3, act.go(cartridge, 3.2, { move: [0, 0.52, 0] }), act.spin(cartridge, 1.4, 1, { after: 0.9 }));
  scene.spot("Switch the screen", [-1.62, 0.03, -0.7], 0.17, act.lamps(0));
  return scene;
}
