/** Snow globe: a tiny village under glass, on a table with cocoa and a sleeping cat. Shake it and it snows harder. */
import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, length, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function snowGlobe(): Scene {
  const scene = new Scene("snow-globe", "Snow globe", { rock: "#7C86A6", grass: "#6E9C86", wall: "#F1E2C8", roof: "#C2473F", wood: "#8C5536", water: "#4467B8", light: "#FFCB74", pine: "#2C6B5B", cloth: "#D6454C", bloom: "#F4A9B4", metal: "#A7B2C8", snow: "#F7FAFF" });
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
    scene.disc({ at: [mid[0] + out[0] * R * 1.01, mid[1] + out[1] * R * 1.01, mid[2] + out[2] * R * 1.01], faces: out, r, mat: shine, moves: DISC.part + globe, light: [1, 1, 0, 0] });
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
  const man = scene.part({ pivot: here(sx, sz), axis: [0, 0, 1] });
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
  const cat = scene.part({ pivot: [-1.95, 0, 1.0], move: [0, 0.014, 0], beats: 3 });
  scene.put(kit.cat("ginger", { curled: true }), [-1.95, 0, 1.05], { yaw: 0.5, size: 2.7, part: cat });
  scene.put(
    new Thing()
      .add(box(0, 0.2, 0, 0.27, 0.2, 0.23, 0.012), (x, _y, z, nx, ny, nz) => (Math.abs(x) < 0.045 && Math.abs(nz) + Math.abs(ny) > 0.5 ? brass : Math.abs(z) < 0.045 && Math.abs(nx) + Math.abs(ny) > 0.5 ? brass : { mat: kit.mat("pine"), tone: fract((x + z) / 0.12) < 0.18 ? 1.35 : 1 }))
      .add(together(ellipsoid(-0.08, 0.45, 0, 0.09, 0.055, 0.045), ellipsoid(0.08, 0.45, 0, 0.09, 0.055, 0.045), sphere(0, 0.43, 0, 0.038)), brass),
    [1.7, 0, -1.35],
    { yaw: -0.35 }
  );
  for (const [x, z, yaw] of [[1.15, 2.05, 0.2], [0.85, 2.2, 1.4], [1.0, 2.1, 2.4]]) scene.put(new Thing().add(shape((X, y, Z) => Math.max(flat(X, Z) - 0.13 * (0.8 + 0.2 * Math.cos(Math.atan2(Z, X) * 5)), Math.abs(y - 0.02) - 0.02), [0, 0.02, 0], 0.17), (X, _y, Z) => ({ mat: brass, tone: flat(X, Z) < 0.05 ? 1.3 : 1 })), [x, z > 2.08 ? 0.035 : 0, z], { yaw });
  scene.lamp([1.6, 1.6, 2.2], { reach: 2.4, power: 0.75, group: 1 });

  const flurry = scene.burst({ at: [0, 1.55, 0], count: 560, mat: [snow, white], r: 0.026, speed: 0.55, gravity: 0.14, seconds: 3.6, ball: true, wide: 0.55, light: [1, 1, 0.1, 0] });
  scene.spot("Shake the globe", [0, 2.0, 0.2], 1.1, act.swing(globe, 1.5, { move: [0.3, 0.07, 0] }), act.swing(village, 1.5, { move: [0.3, 0.07, 0] }), act.swing(man, 1.5, { move: [0.3, 0.07, 0] }), act.burst(flurry, 0.1), act.burst(flurry, 1.4));
  scene.spot("Turn the village", [0, 0.4, 1.25], 0.45, act.spin(village, 9, 1), act.hop(man, 0.8, 0.14));
  scene.spot("Switch the village lights", [-0.4, 1.05, -0.2], 0.35, act.lamps(0));
  scene.spot("Stroke the cat", [-1.95, 0.25, 1.05], 0.45, act.swing(cat, 1, { move: [0, 0.05, 0.03] }));
  return scene;
}
