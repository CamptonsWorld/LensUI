import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { both, box, capsule, clamp, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function snowGlobe(): Scene {
  const scene = new Scene("snow-globe", "Snow globe", { rock: "#7C86A6", grass: "#6E9C86", wall: "#F1E2C8", roof: "#C2473F", wood: "#8C5536", water: "#4467B8", light: "#FFCB74", pine: "#2C6B5B", cloth: "#D6454C", bloom: "#F4A9B4", metal: "#A7B2C8", snow: "#F7FAFF" });
  scene.about = "A tiny village under glass, on a table with cocoa, a present and a sleeping cat.";
  scene.words = "christmas xmas winter church biscuits cosy cozy";
  scene.view = { yaw: 0.36, pitch: 0.3, distance: 17, target: [0, 1.1, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("light-festival", { stops: ["#1C0F1E", "#3F1D30", "#7E3B3E", "#D98A4E", "#FFE2A8"], brightness: 0.78 });
  const kit = new Kit(scene, 223);
  const [wood, brass, white, snow] = [kit.mat("wood"), kit.mat("brass"), kit.mat("white"), kit.mat("snow", { gain: 1.1 })];
  const night = kit.mat("night glass", { surface: "water", gain: 0.72, grain: 0.04 });

  // ── the table ──
  scene.add(shape((x, y, z) => Math.max(flat(x, z) - 2.75, Math.abs(y + 0.12) - 0.12), [0, -0.12, 0], 2.8), (x, _y, z, _nx, ny) => {
    const board = Math.floor((z + 9) / 0.5);
    return { mat: wood, tone: ny < 0.5 ? 0.78 : (fract((z + 9) / 0.5) < 0.05 ? 0.6 : 0.94) + 0.12 * noise(x * 1.2 + board * 7, board, z * 11) };
  });
  // A knitted mat under the globe.
  scene.add(shape((x, y, z) => Math.max(flat(x, z) - 1.72 - 0.05 * Math.sin(Math.atan2(z, x) * 26), Math.abs(y - 0.02) - 0.02), [0, 0.02, 0], 1.85), (x, _y, z) => ({ mat: fract(flat(x, z) / 0.34) < 0.5 ? kit.mat("cloth") : white, tone: 0.86 + 0.14 * Math.sin(flat(x, z) * 60) * Math.sin(Math.atan2(z, x) * 60) }));

  // ── the globe: only the inside of its glass is painted, so the eye looks in from any side ──
  const R = 1.5;
  const mid: Vec3 = [0, 1.62, 0];
  const globe = scene.part({ pivot: [0, 0, 0] });
  const village = scene.part({ pivot: [0, 0, 0] });
  scene.add(
    shape((x, y, z) => Math.abs(length(x - mid[0], y - mid[1], z - mid[2]) - R) - 0.02, mid, R + 0.03),
    (x, y, z, nx, ny, nz) => {
      const inward = (x - mid[0]) * nx + (y - mid[1]) * ny + (z - mid[2]) * nz < 0;
      return inward && y > 0.72 ? { mat: night, tone: 0.62 + 0.95 * clamp((2.6 - y) / 2, 0, 1) ** 1.6 } : null;
    },
    { part: globe, shadow: false }
  );
  scene.add(lathe([0, 0, 0], [[0.04, 1.42], [0.16, 1.42], [0.2, 1.3], [0.34, 1.24], [0.46, 1.32], [0.6, 1.3], [0.7, 1.22]]), (x, y, z) => ({ mat: wood, tone: y < 0.18 ? 1.12 : 0.86 + 0.08 * noise(x * 3, y * 14, z * 3) }), { part: globe });
  scene.add(ring(0, 0.72, 0, 1.24, 0.045), brass, { part: globe });
  scene.add(box(0, 0.34, 1.26, 0.3, 0.085, 0.03, 0.012), (x, y) => ({ mat: brass, tone: Math.abs(y - 0.34) < 0.045 && Math.abs(x) < 0.22 && fract(x / 0.055) > 0.4 ? 0.55 : 1.1 }), { part: globe });
  // The shine: a window in the glass, high on the left, and a rim of light low on the right.
  const shine = kit.mat("shine", { surface: "snow", gain: 1.1, glow: 0.9, soft: true });
  const onGlass = (a: number, up: number, r: number) => {
    const out: Vec3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
    scene.disc({ at: [mid[0] + out[0] * R * 1.01, mid[1] + out[1] * R * 1.01, mid[2] + out[2] * R * 1.01], faces: out, r, mat: shine, part: globe, light: [1, 1, 0, 0] });
  };
  for (let i = 0; i <= 9; i++) for (let j = 0; j <= 11; j++) if (i !== 4 && i !== 5 && j !== 5 && j !== 6) onGlass(-0.42 + i * 0.03, 0.62 + j * 0.032, 0.03);
  for (let i = 0; i <= 34; i++) if (i < 22 || i > 25) onGlass(1.06, -0.42 + i * 0.022, 0.012 + 0.016 * Math.sin((i / 34) * Math.PI));
  for (let i = 0; i < 60; i++) {
    const [a, up] = [kit.between(0, 6.283), kit.between(0.12, 1.35)];
    const out: Vec3 = [Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)];
    scene.disc({ at: [mid[0] + out[0] * (R - 0.05), mid[1] + out[1] * (R - 0.05), mid[2] + out[2] * (R - 0.05)], faces: [-out[0], -out[1], -out[2]], r: kit.between(0.012, 0.022), mat: kit.mat("glow"), moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 1, 0] });
  }

  // ── the village inside ──
  const F = 0.78;
  const hill = (x: number, z: number) => F + 0.12 * noise(x * 1.5, 2, z * 1.5) + 0.2 * Math.max(0, 1 - flat(x + 0.35, z + 0.55) / 0.8);
  scene.add(shape((x, y, z) => Math.max((y - hill(x, z)) * 0.8, length(x - mid[0], y - mid[1], z - mid[2]) - R + 0.035, F - 0.3 - y), [0, F, 0], 1.45), (x, _y, z) => ({ mat: snow, tone: 0.93 + 0.08 * noise(x * 4, 0, z * 4) }), { part: village });
  const here = (x: number, z: number): Vec3 => [x, hill(x, z) - 0.015, z];
  const lit = kit.mat("lit");
  scene.put(kit.house({ w: 0.34, d: 0.28, h: 0.36, roof: 0.3, eave: 0.09, door: -0.1, windows: [["front", 0.17, 0.2, 0.07, 0.07], ["right", 0, 0.2, 0.07, 0.07], ["left", 0, 0.2, 0.07, 0.07]], lit, chimney: { x: 0.18, z: -0.1, smoke: false }, snow: 0.7 }), here(-0.42, -0.5), { yaw: 0.5, part: village, size: 1.05 });
  scene.put(kit.house({ w: 0.26, d: 0.24, h: 0.3, roof: 0.26, eave: 0.08, walls: "planks", door: 0.07, windows: [["front", -0.13, 0.18, 0.055, 0.055], ["left", 0, 0.18, 0.06, 0.06]], lit, chimney: null, snow: 0.8 }), here(0.62, -0.32), { yaw: -0.45, part: village });
  // A little church with a pointed tower.
  scene.put(
    new Thing()
      .add(without(box(0, 0.24, 0, 0.13, 0.28, 0.13, 0.008), box(0, 0.14, 0.12, 0.05, 0.13, 0.05)), kit.mat("wall"))
      .add(shape((x, y, z) => (Math.max(Math.abs(x), Math.abs(z)) - 0.16 * clamp((1.0 - y) / 0.48, 0, 1) + (y < 0.52 ? 1 : 0)) * 0.7, [0, 0.76, 0], 0.36), (_x, y) => (y > 0.86 ? snow : kit.mat("roof")))
      .add(box(0, 0.14, 0.1, 0.045, 0.12, 0.01), lit, { shadow: false })
      .add(box(0, 0.4, 0.128, 0.03, 0.045, 0.01), lit, { shadow: false })
      .add(together(pole([0, 1.0, 0], [0, 1.12, 0], 0.01), box(0, 1.07, 0, 0.035, 0.008, 0.008)), brass)
      .lamp([0, 0.2, 0.32], { reach: 0.5, power: 0.8 }),
    here(0.12, -0.85),
    { yaw: 0.2, part: village }
  );
  for (const [x, z, h] of [[-0.98, -0.12, 0.72], [-0.82, 0.28, 0.5], [1.0, 0.1, 0.62], [0.95, -0.62, 0.8], [-0.95, -0.62, 0.85], [0.5, -0.85, 0.7]]) scene.put(kit.pine(h, h * 0.36, { snow: 0.5, tiers: 3 }), here(x, z), { part: village });
  const [sx, sz] = [0.18, 0.42];
  const man = scene.part({ pivot: [0, 0, 0] });
  scene.put(
    new Thing()
      .add(together(sphere(0, 0.12, 0, 0.13), sphere(0, 0.3, 0, 0.095), sphere(0, 0.44, 0, 0.07)), snow)
      .add(together(cylinder(0, 0.5, 0, 0.075, 0.01), cylinder(0, 0.55, 0, 0.05, 0.05)), kit.mat("black"))
      .add(together(ring(0, 0.375, 0, 0.07, 0.022), capsule([0.05, 0.36, 0.06], [0.06, 0.26, 0.1], 0.018)), kit.mat("cloth"))
      .add(capsule([0, 0.44, 0.06], [0, 0.435, 0.13], 0.013), kit.mat("roof"))
      .add(together(sphere(-0.025, 0.455, 0.063, 0.011), sphere(0.025, 0.455, 0.063, 0.011), sphere(0, 0.3, 0.094, 0.012), sphere(0, 0.25, 0.092, 0.012)), kit.mat("black"), { shadow: false })
      .add(together(pole([0.08, 0.32, 0], [0.2, 0.42, 0.03], 0.009), pole([-0.08, 0.32, 0], [-0.2, 0.39, 0.03], 0.009)), kit.mat("dark")),
    here(sx, sz),
    { part: man, yaw: 0.3 }
  );
  for (const [x, z] of [[-0.25, 0.3], [0.55, 0.35]]) scene.put(kit.lampPost(0.5), here(x, z), { part: village });
  scene.lamp([0, 1.25, 0.2], { reach: 1.5, power: 0.55 });
  kit.falling(230, [1.2, 1.2], (x, z) => hill(x, z) + 0.01, ["white"], { r: 0.018, height: 1.45, sway: 0.05, wind: 0.05, times: 1, inside: (x, z) => flat(x, z) < 1.12 });

  // ── on the table: cocoa, biscuits, a cat, a wrapped present ──
  const mug: Vec3 = [1.95, 0, 1.15];
  scene.put(
    new Thing()
      .add(without(cylinder(0, 0.27, 0, 0.27, 0.27, 0.03), cylinder(0, 0.42, 0, 0.22, 0.2)), (x, y, z) => (Math.abs(y - 0.28) < 0.075 && fract((Math.atan2(z, x) / 6.2832) * 9) < 0.42 ? white : kit.mat("cloth")))
      .add(cylinder(0, 0.44, 0, 0.225, 0.02), { mat: kit.mat("dark"), tone: 1.1 })
      .add(together(box(0.07, 0.48, 0.05, 0.055, 0.045, 0.055, 0.02), box(-0.08, 0.475, 0.0, 0.055, 0.045, 0.055, 0.02), box(0.02, 0.475, -0.1, 0.05, 0.04, 0.05, 0.02)), snow)
      .add(tipped(ring(0.3, 0.27, 0, 0.13, 0.036), [0.3, 0.27, 0], [1, 0, 0], Math.PI / 2), kit.mat("cloth")),
    mug
  );
  scene.put(kit.steam(26, 0.09), [mug[0], 0.5, mug[2]]);
  const cat = scene.part({ pivot: [-1.95, 0, 1.0], move: [0, 0.014, 0], beats: 3, near: { reach: 0.46, at: [-1.95, 0.25, 1.05], move: [0, 0.03, 0], turn: 0.12 } });
  scene.put(kit.cat("ginger", { curled: true }), [-1.95, 0, 1.05], { yaw: 0.5, size: 2.7, part: cat });
  const gift: Vec3 = [1.7, 0, -1.35];
  const angle = -0.35;
  const lid = scene.part({ pivot: [gift[0] - 0.24 * Math.sin(angle), 0.35, gift[2] - 0.24 * Math.cos(angle)], axis: [Math.cos(angle), 0, -Math.sin(angle)], near: { reach: 0.36, at: [gift[0], 0.3, gift[2]], turn: -0.45, stays: 1 } });
  const wrapping = (x: number, _y: number, z: number, nx: number, ny: number, nz: number) =>
    (Math.abs(x) < 0.045 && Math.abs(nz) + Math.abs(ny) > 0.5) || (Math.abs(z) < 0.045 && Math.abs(nx) + Math.abs(ny) > 0.5) ? brass : { mat: kit.mat("pine"), tone: fract((x + z) / 0.12) < 0.18 ? 1.35 : 1 };
  scene.put(new Thing().add(box(0, 0.175, 0, 0.26, 0.175, 0.22, 0.012), (x, y, z, nx, ny, nz) => (ny > 0.6 ? { mat: kit.mat("black"), tone: 0.8 } : wrapping(x, y, z, nx, ny, nz))), gift, { yaw: angle });
  scene.put(new Thing().add(box(0, 0.375, 0, 0.28, 0.035, 0.24, 0.012), wrapping).add(together(ellipsoid(-0.08, 0.45, 0, 0.09, 0.055, 0.045), ellipsoid(0.08, 0.45, 0, 0.09, 0.055, 0.045), sphere(0, 0.43, 0, 0.038)), brass), gift, { yaw: angle, part: lid });
  // A toy plane waits in the present and flies once round the globe.
  const flight = scene.part({ shown: [0, 1.2, 0] });
  scene.put(
    new Thing()
      .add(melted(0.02, capsule([0, 0, -0.17], [0, 0, 0.13], 0.05), box(0, 0.055, -0.18, 0.012, 0.05, 0.035, 0.008), box(0, 0.02, -0.18, 0.09, 0.012, 0.035, 0.008)), kit.mat("cloth"))
      .add(together(box(0, -0.02, 0.05, 0.22, 0.013, 0.05, 0.01), box(0, 0.1, 0.05, 0.22, 0.013, 0.05, 0.01), ...[-0.15, 0.15].map((x) => pole([x, -0.02, 0.05], [x, 0.1, 0.05], 0.011))), (x) => (Math.abs(x) > 0.15 ? white : brass))
      .add(tipped(cylinder(0, 0, 0.19, 0.075, 0.008), [0, 0, 0.19], [1, 0, 0], Math.PI / 2), { mat: white, tone: 0.9 })
      .add(sphere(0, 0.055, -0.03, 0.035), kit.mat("sand")),
    [gift[0], 0.17, gift[2]],
    { yaw: Math.atan2(gift[0], gift[2]) + Math.PI / 2, part: flight }
  );
  for (const [x, z, yaw] of [[1.15, 2.05, 0.2], [0.85, 2.2, 1.4], [1.0, 2.1, 2.4]]) scene.put(new Thing().add(shape((X, y, Z) => Math.max(flat(X, Z) - 0.13 * (0.8 + 0.2 * Math.cos(Math.atan2(Z, X) * 5)), Math.abs(y - 0.02) - 0.02), [0, 0.02, 0], 0.17), (X, _y, Z) => ({ mat: brass, tone: flat(X, Z) < 0.05 ? 1.3 : 1 })), [x, z > 2.08 ? 0.035 : 0, z], { yaw });
  scene.lamp([1.6, 1.6, 2.2], { reach: 2.4, power: 0.75, group: 1 });

  // ── the key of the music box, a gingerbread man, a spoon, a candle ──
  const K = 0.95;
  const slot: Vec3 = [Math.sin(K) * 1.36, 0.4, Math.cos(K) * 1.36];
  const key = scene.part({ pivot: slot, axis: [Math.sin(K), 0, Math.cos(K)], near: { reach: 0.3, turn: 0.8 } });
  scene.put(new Thing().add(together(pole([0, 0, -0.1], [0, 0, 0.17], 0.03), ...[-0.1, 0.1].map((y) => tipped(ring(0, y, 0.24, 0.08, 0.032), [0, y, 0.24], [0, 0, 1], Math.PI / 2))), brass), slot, { yaw: K, part: key });
  const runner = scene.part({ near: { reach: 0.28, at: [Math.sin(0.5) * 1.62, 0.26, Math.cos(0.5) * 1.62], turn: 0.13, move: [0, 0.04, 0] } });
  const start: Vec3 = [Math.sin(0.5) * 1.62, 0.04, Math.cos(0.5) * 1.62];
  const icing = (x: number, y: number) => {
    const eyes = flat(Math.abs(x) - 0.03, y - 0.385) < 0.016;
    const smile = Math.abs(flat(x, y - 0.365) - 0.045) < 0.011 && y < 0.345;
    const buttons = flat(x, y - 0.25) < 0.018 || flat(x, y - 0.18) < 0.018;
    return eyes || smile || buttons || (Math.abs(x) > 0.15 && Math.abs(x) < 0.175) || (y < 0.075 && y > 0.05);
  };
  const dough = melted(0.03, sphere(0, 0.37, 0, 0.09), capsule([0, 0.25, 0], [0, 0.14, 0], 0.078), ...[-1, 1].flatMap((s) => [capsule([s * 0.06, 0.25, 0], [s * 0.18, 0.21, 0], 0.04), capsule([s * 0.045, 0.12, 0], [s * 0.08, 0.035, 0], 0.045)]));
  scene.put(new Thing().add(both(dough, box(0, 0.22, 0, 0.3, 0.3, 0.036, 0.01)), (x, y, z) => (z > 0.02 && icing(x, y) ? { mat: white, tone: 1.2 } : { mat: kit.mat("gingerbread", { surface: "light", gain: 0.62, glow: 0.12, grain: 0.06 }), tone: 0.95 })), start, { yaw: 0.5, size: 1.05, part: runner });
  const spoon = scene.part({ pivot: mug, near: { reach: 0.36, at: [mug[0], 0.45, mug[2]], turn: 0.9 } });
  scene.add(together(pole([mug[0] + 0.03, 0.35, mug[2]], [mug[0] + 0.19, 0.82, mug[2] - 0.05], 0.022), ellipsoid(mug[0] + 0.19, 0.83, mug[2] - 0.05, 0.03, 0.04, 0.025)), { mat: kit.mat("metal"), tone: 1.15 }, { part: spoon });
  const taper: Vec3 = [-0.78, 0, 2.12];
  scene.put(new Thing().add(together(cylinder(0, 0.02, 0, 0.16, 0.02, 0.008), ring(0, 0.045, 0, 0.15, 0.018), ring(0.19, 0.05, 0, 0.05, 0.016)), brass).add(cylinder(0, 0.17, 0, 0.072, 0.15, 0.015), (_x, y) => ({ mat: white, tone: y > 0.27 ? 1.1 : 0.9 })).with(kit.flames(0.17, 0.05, { count: 30, sparks: 3 }), [0, 0.33, 0]), taper);
  scene.lamp([taper[0], 0.55, taper[2]], { reach: 1.5, power: 1.1, group: 1, halo: 0.5 });
  // ── a nutcracker who marches to whoever points ──
  const GUARD: Vec3 = [-0.12, 0, 2.42];
  const [ink, red, skin, blue] = [kit.mat("black"), kit.mat("coat", { surface: "roof", gain: 0.72, glow: 0.34 }), kit.mat("face", { surface: "wall", gain: 0.86, glow: 0.5 }), kit.mat("trousers", { surface: "water", gain: 0.86, glow: 0.4 })];
  const soldier = new Thing()
    .add(together(...[-1, 1].map((s) => capsule([s * 0.042, 0.03, 0.004], [s * 0.04, 0.17, 0], 0.034))), (_x, y) => (y < 0.085 ? { mat: ink, tone: 1.4 } : { mat: blue, tone: 1.05 }))
    .add(melted(0.012, cylinder(0, 0.255, 0, 0.08, 0.085, 0.02), cylinder(0, 0.18, 0, 0.09, 0.02, 0.01)), (x, y, z) => (Math.abs(y - 0.212) < 0.014 ? { mat: ink, tone: 1.3 } : z > 0.03 && Math.abs(Math.abs(x) - 0.028) < 0.012 && fract(y / 0.036) < 0.55 ? { mat: brass, tone: 1.2 } : { mat: red, tone: 1.05 }))
    .add(together(...[-1, 1].map((s) => capsule([s * 0.092, 0.315, 0], [s * 0.112, 0.2, 0.025], 0.025))), (_x, y) => (y < 0.205 ? { mat: white, tone: 1.1 } : { mat: red, tone: 1 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.088, 0.342, 0, 0.038, 0.017, 0.038))), { mat: brass, tone: 1.2 })
    .add(cylinder(0, 0.398, 0, 0.057, 0.056, 0.016), { mat: skin, tone: 1.1 })
    .add(melted(0.012, ellipsoid(0, 0.4, -0.022, 0.068, 0.056, 0.052), box(0, 0.342, 0.05, 0.038, 0.04, 0.02, 0.012), ellipsoid(0, 0.392, 0.062, 0.042, 0.012, 0.012)), { mat: white, tone: 1.15 })
    .add(together(sphere(-0.022, 0.42, 0.053, 0.0115), sphere(0.022, 0.42, 0.053, 0.0115)), ink)
    .add(cylinder(0, 0.52, 0, 0.062, 0.072, 0.008), (_x, y) => (y < 0.468 ? { mat: brass, tone: 1.15 } : { mat: ink, tone: 1.4 }))
    .add(ellipsoid(0, 0.522, 0.062, 0.024, 0.03, 0.01), { mat: brass, tone: 1.25 })
    .add(ellipsoid(0, 0.622, 0, 0.022, 0.05, 0.022), { mat: red, tone: 1.1 });
  const { who: guard } = comes(scene, soldier, GUARD, { yaw: 0.6, size: 1.35, hops: [0.025, 0.2], from: [-0.95, 0, 2.4], to: [0.9, 0, 2.46], speed: 0.9, strolls: 8 });
  const shells = scene.burst({ who: guard, at: [GUARD[0] + 0.04, 0.44, GUARD[2] + 0.12], count: 42, mat: [wood, kit.mat("sand")], r: 0.028, speed: 1.1, gravity: 2.2, seconds: 1.2, spread: 1, wide: 0.02 });

  const tune = scene.burst({ at: [slot[0], 0.7, slot[2] + 0.1], count: 40, mat: [kit.mat("glow"), kit.mat("heart", { surface: "bloom", gain: 1.1, glow: 0.7, soft: true })], r: 0.034, speed: 0.7, gravity: -0.12, seconds: 2.4, spread: 0.8, wide: 0.12, light: [1, 1, 0, 0] });
  const steam = scene.burst({ at: [mug[0], 0.55, mug[2]], count: 40, mat: kit.mat("mist"), r: 0.06, speed: 0.5, gravity: -0.4, seconds: 2, spread: 0.7, wide: 0.12, light: [1, 0.9, 0.2, 0.2] });

  const flurry = scene.burst({ at: [0, 1.55, 0], count: 560, mat: [snow, white], r: 0.026, speed: 0.55, gravity: 0.14, seconds: 3.6, ball: true, wide: 0.55, light: [1, 1, 0.1, 0] });
  // The snow inside goes up whenever somebody comes near the glass.
  scene.part({ pivot: [0, 1.75, 0], near: { reach: 1.0, throws: { bursts: [flurry], by: [0, 0, 0] } } });
  scene.spot("Shake the globe", [0, 2.0, 0.2], 1.1, act.swing(globe, 1.5, { move: [0.3, 0.07, 0] }), act.swing(village, 1.5, { move: [0.3, 0.07, 0] }), act.swing(man, 1.5, { move: [0.3, 0.07, 0] }), act.burst(flurry, 0.1), act.burst(flurry, 1.4));
  scene.spot("Wind up the music box", slot, 0.3, act.spin(key, 2.8, 2), act.spin(village, 9, 1, { after: 0.6 }), act.spin(man, 9, 1, { after: 0.6 }), act.burst(tune, 0.6), act.burst(tune, 3.1));
  scene.spot("Make the snowman bounce", [sx, 1.1, sz], 0.2, act.hop(man, 0.6, 0.2), act.hop(man, 0.5, 0.12, { after: 0.62 }), act.hop(man, 0.4, 0.06, { after: 1.14 }));
  scene.spot("Let the nutcracker crack a nut", { who: guard, at: [GUARD[0], 0.34, GUARD[2]] }, 0.28, act.bow({ who: guard }, 0.5, [0, 0.05, 0]), act.hop({ who: guard }, 0.4, 0.12, { after: 0.5 }), act.burst(shells, 0.45));
  scene.spot("Open the present", [gift[0], 0.3, gift[2]], 0.36, act.go(lid, 7, { turn: -1.9 }), act.spin(flight, 5, 1, { move: [0, 1.25, 0], after: 1.2 }));
  scene.spot("Chase the gingerbread man", [start[0], 0.26, start[2]], 0.26, act.spin(runner, 6, 1), ...Array.from({ length: 8 }, (_, i) => act.bow(runner, 0.68, [0, 0.13, 0], 0.1 + i * 0.7)));
  scene.spot("Stir the cocoa", [mug[0], 0.4, mug[2]], 0.34, act.spin(spoon, 2.8, 3), act.burst(steam, 0.3));
  scene.spot("Light or put out the candle", [taper[0], 0.35, taper[2]], 0.28, act.lamps(1));
  scene.spot("Switch the village lights", [-0.4, 1.05, -0.2], 0.35, act.lamps(0));
  scene.spot("Stroke the cat", [-1.95, 0.25, 1.05], 0.45, act.swing(cat, 1, { move: [0, 0.05, 0.03] }));
  return scene;
}
