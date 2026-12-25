import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { mouseOf } from "../animals";
import { burstOf, comes, flag, lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function nightBedroom(): Scene {
  const scene = new Scene("night-bedroom", "Night bedroom", { rock: "#5C5A86", grass: "#5F9E78", wall: "#8C80B8", roof: "#E07A5A", wood: "#A8714C", water: "#5AD0E8", light: "#FFD08A", pine: "#3D5B9A", cloth: "#E2607A", bloom: "#F49AC8", metal: "#8088AC", snow: "#F3EEFF" });
  scene.about = "One corner of a small room. A computer hums, a record waits, a cat owns the bed, and it is raining outside.";
  scene.words = "lofi lo-fi cosy cozy gaming desk music rainy window";
  scene.view = { yaw: 0.62, pitch: 0.5, distance: 17, target: [0, 1.0, 0] };
  scene.key = [0.25, 0.62, 0.74];
  scene.sky = skyLike("lens-obsidian-glow", { stops: ["#0A0920", "#1B1740", "#3A2C74", "#7A5BB8", "#F0B8E0"], brightness: 0.85 });
  scene.air.rain = 2.2;
  const kit = new Kit(scene, 331);
  const [wood, wall, white, black, iron, pink, brass] = [kit.mat("wood"), kit.mat("wall", { gain: 0.9 }), kit.mat("white"), kit.mat("black"), kit.mat("iron"), kit.mat("cloth"), kit.mat("brass")];
  const screen = kit.mat("screen", { surface: "water", gain: 1, glow: 0.95, group: 1, grain: 0.02 });
  const code = [kit.mat("screen pink", { surface: "bloom", gain: 1.1, glow: 1, group: 1, grain: 0 }), kit.mat("screen gold", { surface: "light", gain: 1, glow: 1, group: 1, grain: 0 }), kit.mat("screen white", { surface: "snow", gain: 1, glow: 1, group: 1, grain: 0 })];

  // ── the room: a floor of boards and two walls, seen from the open corner ──
  const [W, D, H] = [2.1, 2.0, 2.55];
  scene.add(box(0, -0.1, 0, W + 0.1, 0.1, D + 0.1, 0.01), (x, _y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: wood, tone: 0.72 };
    const row = Math.floor((x + 9) / 0.23);
    const joint = fract((z + 9) / 1.1 + row * 0.37) < 0.02;
    return { mat: wood, tone: fract((x + 9) / 0.23) < 0.07 || joint ? 0.6 : 0.86 + 0.16 * shadeOf(row, Math.floor((z + 9) / 1.1 + row * 0.37)) + 0.05 * noise(x * 9, row, z * 2) };
  });
  const paper = (u: number, y: number) => {
    if (y < 0.13) return { mat: white, tone: 0.82 };
    const star = Math.abs(fract(u / 0.36 + Math.floor(y / 0.36) * 0.5) - 0.5) + Math.abs(fract(y / 0.36) - 0.5) < 0.11;
    return star ? { mat: wall, tone: 1.3 } : { mat: wall, tone: 0.96 };
  };
  const windowAt: Vec3 = [-0.75, 1.62, -D];
  const [ww, wh] = [0.62, 0.56];
  scene.add(without(box(0, H / 2, -D - 0.05, W + 0.1, H / 2, 0.05, 0.006), box(windowAt[0], windowAt[1], -D, ww, wh, 0.3)), (x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: white, tone: 0.8 } : paper(x, y)));
  scene.add(box(-W - 0.05, H / 2, 0, 0.05, H / 2, D + 0.1, 0.006), (_x, y, z, _nx, ny) => (ny > 0.6 ? { mat: white, tone: 0.8 } : paper(z + 0.18, y)));

  // ── the window, with rain and far lights behind it ──
  const night = kit.mat("outside", { surface: "pine", gain: 0.42, grain: 0.05 });
  scene.add(box(windowAt[0], windowAt[1], -D - 0.09, ww, wh, 0.01), (x, y) => {
    const tall = 0.42 * shadeOf(Math.floor((x + 5) / 0.17)) + 1.22;
    if (y < tall) return shadeOf(Math.floor((x + 5) / 0.056), Math.floor(y / 0.07)) > 0.72 ? { mat: kit.mat("far window", { surface: "light", gain: 0.8, glow: 0.7 }), tone: 1 } : { mat: night, tone: 0.5 };
    return { mat: night, tone: 1.2 + 0.5 * (y - 1.2) };
  });
  scene.add(together(box(windowAt[0], windowAt[1], -D + 0.02, 0.022, wh, 0.03), box(windowAt[0], windowAt[1], -D + 0.02, ww, 0.022, 0.03), ...[-1, 1].flatMap((s) => [box(windowAt[0] + s * (ww + 0.03), windowAt[1], -D + 0.02, 0.04, wh + 0.07, 0.04), box(windowAt[0], windowAt[1] + s * (wh + 0.03), -D + 0.02 + (s < 0 ? 0.05 : 0), ww + 0.07, 0.04, s < 0 ? 0.1 : 0.04)])), { mat: white, tone: 0.95 });
  for (let i = 0; i < 90; i++) scene.disc({ at: [windowAt[0] + kit.between(-ww, ww), windowAt[1] - wh + 0.02, -D - 0.06], faces: [0, 0, 1], r: 0.006, mat: kit.mat("rain drop", { surface: "water", gain: 1.1, soft: true }), moves: DISC.glint, start: kit.rnd(), light: [0.7, 0.4, 0, 0.4] });
  for (const s of [-1, 1]) scene.add(shape((x, y, z) => Math.max(Math.abs(z + D - 0.09 - 0.025 * Math.sin(x * 42)) - 0.02, Math.abs(x - windowAt[0] - s * (ww + 0.13)) - 0.15, Math.abs(y - 1.6) - 0.72) * 0.7, [windowAt[0] + s * (ww + 0.13), 1.6, -D + 0.09], 0.78), (x) => ({ mat: pink, tone: 0.9 + 0.22 * Math.sin(x * 42) }), { sway: (_x, y) => 0.1 * Math.max(0, 1.9 - y) });
  scene.add(pole([windowAt[0] - 0.98, 2.34, -D + 0.09], [windowAt[0] + 0.98, 2.34, -D + 0.09], 0.02), brass);

  // ── the desk and the computer ──
  const T = 0.78;
  const desk: Vec3 = [1.05, 0, -1.55];
  const d = new Thing()
    .add(box(0, T, 0, 0.92, 0.03, 0.36, 0.01), (x, _y, z) => ({ mat: wood, tone: 1.12 + 0.1 * noise(x * 2, 1, z * 12) }))
    .add(together(...[-0.86, 0.86].flatMap((x) => [-0.3, 0.3].map((z) => box(x, T / 2, z, 0.03, T / 2, 0.03)))), { mat: wood, tone: 0.8 })
    .add(box(0.62, 0.55, 0.02, 0.22, 0.2, 0.3, 0.01), (_x, y, z) => (z > 0.3 && Math.abs(y - 0.55) < 0.012 ? { mat: wood, tone: 0.5 } : { mat: wood, tone: 0.95 }));
  // Two screens: lines of code on one, a picture on the other.
  const monitor = (w: number, h: number, picture: boolean): Thing =>
    new Thing()
      .add(together(box(0, 0.02, 0, 0.13, 0.012, 0.08, 0.006), pole([0, 0.02, -0.02], [0, 0.2, -0.03], 0.018)), iron)
      .add(box(0, 0.16 + h, 0, w + 0.022, h + 0.022, 0.022, 0.008), black)
      .add(box(0, 0.16 + h, 0.018, w, h, 0.01), (x, y) => {
        const [u, v] = [(x + w) / (2 * w), (y - 0.16) / (2 * h)];
        if (picture) return v < 0.34 + 0.16 * Math.sin(u * 7) ? { mat: screen, tone: 0.55 } : flat(u - 0.68, (v - 0.68) * 0.7) < 0.12 ? code[1] : v < 0.56 + 0.1 * Math.sin(u * 5 + 2) ? code[0] : { mat: screen, tone: 0.85 };
        const row = Math.floor(v * 9);
        const from = 0.08 + 0.09 * Math.floor(shadeOf(row, 3) * 3);
        const on = fract(v * 9) > 0.38 && u > from && u < from + 0.2 + 0.5 * shadeOf(row, 7) && fract(u * 13 + row * 0.3) > 0.16;
        return on ? code[Math.floor(shadeOf(row, Math.floor(u * 5)) * 3)] : { mat: screen, tone: 0.3 };
      }, { shadow: false });
  d.with(monitor(0.34, 0.2, false), [-0.12, T + 0.03, -0.14], 0.05).with(monitor(0.24, 0.17, true), [0.56, T + 0.03, -0.12], -0.35);
  d.add(box(-0.12, T + 0.045, 0.16, 0.24, 0.014, 0.075, 0.006), (x, _y, z, _nx, ny) => (ny > 0.5 && fract(x / 0.045) > 0.25 && fract(z / 0.045) > 0.25 ? code[Math.floor(shadeOf(Math.floor(x / 0.045), Math.floor(z / 0.045)) * 3)] : black));
  d.add(ellipsoid(0.26, T + 0.045, 0.18, 0.035, 0.022, 0.05), white);
  // The computer itself, with a lit window in its side.
  d.add(box(-0.7, T + 0.26, -0.06, 0.12, 0.22, 0.24, 0.012), (_x, y, z, nx) => (nx > 0.6 && Math.abs(z + 0.06) < 0.19 && Math.abs(y - T - 0.26) < 0.17 ? [0, 1].some((k) => Math.abs(flat(z + 0.13, y - T - 0.17 - k * 0.18) - 0.055) < 0.014) ? code[0] : { mat: kit.mat("pine"), tone: 0.6 } : black));
  // A lamp on an arm, a mug, a plant.
  d.add(together(cylinder(-0.42, T + 0.04, -0.2, 0.07, 0.012), pole([-0.42, T + 0.05, -0.2], [-0.5, T + 0.36, -0.2], 0.011), pole([-0.5, T + 0.36, -0.2], [-0.36, T + 0.56, -0.12], 0.011)), kit.mat("roof"));
  d.add(tipped(shape((x, y, z) => Math.max(Math.abs(flat(x + 0.36, z + 0.12) - 0.03 - 0.09 * (T + 0.58 - y) / 0.12) - 0.008, T + 0.45 - y, y - T - 0.58), [-0.36, T + 0.52, -0.12], 0.16), [-0.36, T + 0.56, -0.12], [0.4, 0, 1], 0.35), kit.mat("roof"));
  d.add(sphere(-0.335, T + 0.475, -0.1, 0.04), kit.mat("lit"), { shadow: false }).lamp([-0.33, T + 0.36, -0.06], { reach: 0.75, power: 1.5, halo: 0.4 });
  d.add(without(cylinder(0.32, T + 0.08, 0.02, 0.045, 0.055, 0.008), cylinder(0.32, T + 0.12, 0.02, 0.034, 0.04)), pink);
  scene.put(d, desk);
  scene.put(kit.steam(16, 0.012), [desk[0] + 0.32, T + 0.13, desk[2] + 0.02], { size: 0.7 });
  scene.lamp([desk[0] - 0.05, T + 0.4, desk[2] + 0.4], { reach: 1.1, power: 1.0, group: 1 });
  scene.lamp([desk[0] + 0.45, T + 0.35, desk[2] + 0.35], { reach: 0.8, power: 0.6, group: 1 });
  // A chair that turns.
  const seat: Vec3 = [0.95, 0, -0.75];
  const chair = scene.part({ pivot: seat, near: { reach: 0.4, at: [seat[0], 0.6, seat[2]], turn: 0.8 } });
  scene.put(
    new Thing()
      .add(together(...[0, 1, 2, 3, 4].map((i) => capsule([0, 0.07, 0], [Math.cos(i * 1.2566) * 0.22, 0.035, Math.sin(i * 1.2566) * 0.22], 0.02)), pole([0, 0.07, 0], [0, 0.42, 0], 0.026)), iron)
      .add(together(box(0, 0.45, 0, 0.22, 0.045, 0.21, 0.035), tipped(box(0, 0.78, 0.2, 0.19, 0.27, 0.035, 0.03), [0, 0.5, 0.2], [1, 0, 0], 0.12)), (x, y) => ({ mat: kit.mat("pine", { gain: 1.15 }), tone: Math.abs(x) < 0.03 && y > 0.52 ? 1.25 : 1 })),
    seat,
    { yaw: 0.35, part: chair }
  );

  // ── the bed, with the cat ──
  const bed: Vec3 = [-1.38, 0, 0.35];
  scene.put(
    new Thing()
      .add(together(box(0, 0.2, 0, 0.6, 0.1, 1.05, 0.02), box(0, 0.45, -1.05, 0.62, 0.42, 0.04, 0.02)), (x, y) => ({ mat: wood, tone: 0.92 + 0.12 * noise(x * 3, y * 12, 1) }))
      .add(together(...[-0.54, 0.54].flatMap((x) => [-0.98, 0.98].map((z) => box(x, 0.06, z, 0.04, 0.08, 0.04)))), { mat: wood, tone: 0.7 })
      .add(box(0, 0.36, 0, 0.57, 0.08, 1.02, 0.05), white)
      .add(together(ellipsoid(-0.24, 0.5, -0.78, 0.24, 0.09, 0.16), ellipsoid(0.24, 0.5, -0.78, 0.24, 0.09, 0.16)), { mat: white, tone: 1 })
      .add(uneven(box(0.02, 0.42, 0.22, 0.63, 0.09, 0.82, 0.07), 0.05, 4, 3), (x, _y, z) => { const [u, v] = [Math.floor((x + 4) / 0.21), Math.floor((z + 4) / 0.21)]; return { mat: [kit.mat("pine"), pink, kit.mat("bloom"), kit.mat("pine")][Math.floor(shadeOf(u, v) * 4)], tone: fract((x + 4) / 0.21) < 0.08 || fract((z + 4) / 0.21) < 0.08 ? 0.72 : 1 }; }),
    bed
  );
  const cat = scene.part({ pivot: [bed[0] + 0.1, 0.5, bed[2] + 0.42], move: [0, 0.012, 0], beats: 3, near: { reach: 0.36, at: [bed[0] + 0.12, 0.6, bed[2] + 0.45], move: [0, 0.03, 0], turn: 0.3 } });
  scene.put(kit.cat("ginger", { curled: true }), [bed[0] + 0.12, 0.5, bed[2] + 0.45], { yaw: 0.9, size: 1.35, part: cat });
  const heart = kit.mat("heart", { surface: "bloom", gain: 1.2, glow: 0.7, soft: true });
  const zzz = scene.burst({ at: [bed[0] + 0.2, 0.75, bed[2] + 0.5], count: 22, mat: heart, r: 0.036, speed: 0.55, gravity: -0.12, seconds: 2, spread: 0.4, wide: 0.06, light: [1, 1, 0, 0] });

  // ── a rug, a record player, shelves, a floor lamp, posters ──
  scene.add(shape((x, y, z) => Math.max(flat(x - 0.35, z - 0.6) - 0.82, Math.abs(y - 0.015) - 0.018), [0.35, 0.015, 0.6], 0.85), (x, _y, z) => { const r = flat(x - 0.35, z - 0.6); return r > 0.76 ? white : { mat: fract(r / 0.3 + 0.1) < 0.5 ? kit.mat("bloom") : pink, tone: 0.84 + 0.1 * noise(x * 22, 1, z * 22) }; });
  const player: Vec3 = [1.55, 0, 0.55];
  const record = scene.part({ pivot: [player[0] - 0.03, 0.6, player[2]], turns: 4, near: { reach: 0.3, at: [player[0], 0.62, player[2]], move: [0, 0.03, 0] } });
  scene.put(
    new Thing()
      .add(box(0, 0.24, 0, 0.3, 0.24, 0.42, 0.012), (x, y, z, nx) => (nx < -0.6 && y > 0.05 && y < 0.42 && Math.abs(z) < 0.37 ? { mat: [pink, brass, kit.mat("water"), white, kit.mat("leaf"), kit.mat("roof")][Math.floor(shadeOf(Math.floor((z + 1) / 0.028)) * 6)], tone: 0.85 } : { mat: wood, tone: 1 + 0.08 * noise(x * 9, y * 2, z * 3) }))
      .add(box(0, 0.525, 0, 0.27, 0.045, 0.34, 0.012), { mat: kit.mat("roof"), tone: 1 })
      .add(together(cylinder(0.17, 0.6, -0.24, 0.026, 0.035), capsule([0.17, 0.63, -0.24], [0.09, 0.61, 0.1], 0.009)), kit.mat("metal")),
    player
  );
  scene.add(cylinder(player[0] - 0.03, 0.583, player[2], 0.2, 0.012), (x, _y, z) => { const r = flat(x - player[0] + 0.03, z - player[2]); return r < 0.065 ? (Math.atan2(z - player[2], x - player[0] + 0.03) > 0 ? pink : brass) : { mat: black, tone: fract(r / 0.03) < 0.4 || Math.abs(Math.atan2(z - player[2], x - player[0] + 0.03) - 0.8) < 0.25 ? 1.9 : 0.8 }; }, { part: record });
  const note = kit.mat("note", { surface: "light", gain: 1.1, glow: 0.9, soft: true });
  const notes = scene.burst({ at: [player[0], 0.72, player[2]], count: 34, mat: [note, heart], r: 0.032, speed: 0.75, gravity: -0.1, seconds: 2.2, spread: 0.7, wide: 0.1, light: [1, 1, 0, 0] });
  // Shelves on the left wall.
  for (const [y, seed] of [[1.42, 3], [1.92, 9]]) {
    scene.add(box(-W + 0.13, y, 0.6, 0.13, 0.018, 0.62, 0.005), { mat: wood, tone: 1.1 });
    for (let z = 0.06; z < 1.12; ) {
      const thick = 0.022 + 0.02 * shadeOf(z * 91, seed);
      const h = 0.11 + 0.06 * shadeOf(z * 57, seed + 1);
      if (shadeOf(z * 13, seed) > 0.16) scene.add(box(-W + 0.12, y + 0.02 + h, z, 0.09, h, thick, 0.004), { mat: [pink, brass, kit.mat("pine"), white, kit.mat("leaf"), kit.mat("roof"), kit.mat("water")][Math.floor(shadeOf(z * 31, seed) * 7)], tone: 0.95 });
      z += thick * 2 + 0.006;
    }
  }
  scene.put(kit.bush(0.12, "leaf"), [-W + 0.13, 1.96, 1.05]);
  const floorLamp: Vec3 = [-0.45, 0, -1.72];
  scene.put(new Thing().add(together(cylinder(0, 0.02, 0, 0.13, 0.02), pole([0, 0, 0], [0, 1.0, 0], 0.014)), brass).add(lathe([0, 1.0, 0], [[-0.02, 0.19], [0.26, 0.11]]), (_x, y) => ({ mat: kit.mat("lit"), tone: 0.72 + 0.9 * (y - 1.0) }), { shadow: false }).lamp([0, 1.0, 0.22], { reach: 1.35, power: 1.2, halo: 0.5 }), floorLamp);
  scene.add(box(-W + 0.012, 1.62, -0.72, 0.008, 0.36, 0.27), (_x, y, z) => { const [u, v] = [(z + 0.72) / 0.27, (y - 1.62) / 0.36]; if (Math.max(Math.abs(u), Math.abs(v)) > 0.92) return white; return flat(u, v - 0.2) < 0.42 ? (fract((v + 1) / 0.13) < 0.25 && v < 0.2 ? kit.mat("pine") : kit.mat("roof")) : v < -0.45 + 0.1 * Math.sin(u * 6) ? kit.mat("bloom") : kit.mat("pine"); });
  scene.put(kit.string([-W + 0.06, 2.42, 1.9], [-W + 0.06, 2.42, -1.9], 13, { sag: 0.12, lights: "lit" }));
  scene.put(kit.string([-W + 0.1, 2.42, -D + 0.05], [W, 2.42, -D + 0.05], 13, { sag: 0.12, lights: "lit" }));
  scene.lamp([-1.6, 2.2, -1.5], { reach: 1.5, power: 0.55 });
  // A ball and slippers.
  const ball = scene.part({ pivot: [1.75, 0, 1.45], axis: [1, 0, 0], near: { reach: 0.26, at: [1.75, 0.13, 1.45], move: [0, 0, 0.15], turn: 1.15 } });
  scene.add(sphere(1.75, 0.13, 1.45, 0.13), (x, y) => ({ mat: kit.mat("roof"), tone: Math.abs(x - 1.75) < 0.012 || Math.abs(y - 0.13) < 0.012 || Math.abs(flat(x - 1.75, y - 0.13) - 0.09) < 0.01 ? 0.45 : 1 }), { part: ball });
  scene.add(together(ellipsoid(-0.52, 0.035, 0.95, 0.055, 0.035, 0.11), ellipsoid(-0.38, 0.035, 1.02, 0.055, 0.035, 0.11)), kit.mat("bloom"));

  // ── toys: a paper plane, a cleaner that finds its own way, a jack-in-the-box, a game on the small screen ──
  const flight: Vec3 = [0.05, 0, 0.25];
  const plane = scene.part({ pivot: flight });
  const folded = new Thing();
  for (let u = 0.05; u <= 1; u += 0.056)
    for (const side of [-1, 1]) {
      for (let w = 0; w <= 0.19 * u; w += 0.028) for (const up of [-1, 1]) folded.disc({ at: [side * (0.008 + w), 0.08 + 0.2 * w, 0.22 - 0.46 * u], faces: [side * -0.2, up, 0], r: 0.022, mat: white, tone: (w < 0.02 ? 0.72 : 1.05) * (up > 0 ? 1 : 0.7) });
      for (let y = 0.08 - 0.075 * u; y < 0.08; y += 0.025) folded.disc({ at: [side * 0.008, y, 0.22 - 0.46 * u], faces: [side, 0, 0], r: 0.02, mat: white, tone: 0.8 });
    }
  const parked: Vec3 = [flight[0] + 1.4 * Math.sin(0.25), 0, flight[2] + 1.4 * Math.cos(0.25)];
  scene.put(folded, parked, { yaw: 0.25 + Math.PI / 2, size: 1.15, part: plane });
  const rug: Vec3 = [0.35, 0.034, 0.6];
  const waits: Vec3 = [rug[0] - 0.34, rug[1], rug[2] + 0.44];
  // A mouse has made it its ship, and steers it to whoever points.
  const sweeper = new Thing().add(cylinder(0, 0.045, 0, 0.16, 0.04, 0.014), (x, y, z) => (y < 0.07 || flat(x, z) > 0.135 ? { mat: iron, tone: 1.1 } : flat(x, z) < 0.05 ? code[1] : { mat: black, tone: 1.7 }), { shadow: false })
    .with(mouseOf({ white, pink: kit.mat("bloom"), black }, white, { scarf: pink }), [0, 0.085, 0.03], 0, 1.1)
    .with(flag(kit, 0.42, ["brass"], { w: 0.2, tall: 0.13 }), [0, 0.08, -0.1], -Math.PI / 2);
  const { who: cleaner } = comes(scene, sweeper, waits, { yaw: 0.8, size: 1.15, rocks: 0.02, from: [-0.18, rug[1], -0.28], to: [1.05, rug[1], 1.2], speed: 0.95, strolls: 7 });

  const J: Vec3 = [-0.3, 0, 1.62];
  const turn = 0.35;
  const lid = scene.part({ pivot: [J[0] - 0.16 * Math.sin(turn), 0.29, J[2] - 0.16 * Math.cos(turn)], axis: [Math.cos(turn), 0, -Math.sin(turn)], near: { reach: 0.28, at: [J[0], 0.24, J[2]], turn: -0.6, stays: 0.9 } });
  const jack = scene.part({ pivot: [J[0], 0.3, J[2]], axis: [0, 0, 1], shown: [0, 0.38, 0], near: { reach: 0.28, at: [J[0], 0.24, J[2]], move: [0, 0.13, 0], stays: 0.8 } });
  const side = (u: number, y: number) => (Math.abs(u) > 0.125 || y < 0.025 || y > 0.255 ? brass : flat(u, y - 0.14) < 0.062 ? pink : { mat: kit.mat("water"), tone: 0.8 });
  scene.put(new Thing().add(box(0, 0.14, 0, 0.15, 0.14, 0.15, 0.008), (x, y, z, nx, ny) => (ny > 0.6 ? { mat: black, tone: 0.8 } : side(Math.abs(nx) > 0.6 ? z : x, y))), J, { yaw: turn });
  scene.put(new Thing().add(box(0, 0.3, 0, 0.162, 0.02, 0.162, 0.008), brass), J, { yaw: turn, part: lid });
  const clown = new Thing()
    .add(sphere(0, 0.14, 0, 0.078), kit.mat("face", { surface: "snow", gain: 1, glow: 0.3 }))
    .add(together(cone(0, 0.27, 0, 0.066, 0.006, 0.085), sphere(0, 0.36, 0, 0.026)), (_x, y) => (fract(y / 0.07) < 0.5 || y > 0.33 ? pink : brass))
    .add(together(sphere(0, 0.13, 0.082, 0.02), ring(0, 0.06, 0, 0.06, 0.024)), pink)
    .add(together(sphere(-0.03, 0.165, 0.07, 0.012), sphere(0.03, 0.165, 0.07, 0.012)), black, { shadow: false })
    .add(together(...[0, 1, 2, 3, 4, 5].map((i) => ring(0, 0.02 - i * 0.05, 0, 0.045, 0.015))), kit.mat("metal"));
  scene.put(clown, [J[0], -0.06, J[2]], { yaw: turn, part: jack, size: 0.95 });
  const confetti = scene.burst({ at: [J[0], 0.42, J[2]], count: 60, mat: [pink, brass, kit.mat("water"), white], r: 0.024, speed: 1.5, gravity: 1.8, seconds: 1.5, spread: 0.8, wide: 0.06 });

  const pictures = ["0110110 1111111 1111111 0111110 0011100 0001000", "0001000 0011100 1111111 0111110 0110110 1100011", "0011100 0110000 1100000 1100000 0110000 0011100"];
  const game = burstOf(
    scene,
    { speed: 0.04, gravity: -0.2, seconds: 3.4 },
    pictures.flatMap((rows, k) => rows.split(" ").flatMap((row, y) => [...row].flatMap((on, x) => (on === "1" ? [{ at: [desk[0] + 0.24 + k * 0.33 + x * 0.036, T + 0.62 + 0.1 * (k % 2) - y * 0.036, desk[2] + 0.1] as Vec3, faces: [0.1, 0.15, 1] as Vec3, r: 0.023, mat: [heart, note, kit.mat("glow")][k], start: k * 0.45 }] : []))))
  );

  scene.spot("Fly the paper plane", [parked[0], 0.1, parked[2]], 0.28, act.spin(plane, 4.8, 1, { move: [0, 1.45, 0] }));
  scene.spot("Spin the vacuum cleaner", { who: cleaner, at: [waits[0], 0.2, waits[2]] }, 0.26, act.spin({ who: cleaner, through: waits, along: [0, 1, 0] }, 2.6, 3));
  scene.spot("Open the jack-in-the-box", [J[0], 0.2, J[2]], 0.28, act.go(lid, 3.4, { turn: -2 }), act.go(jack, 3.2, { move: [0, 0.38, 0], after: 0.2 }), act.swing(jack, 2, { turn: 0.4, after: 0.7 }), act.burst(confetti, 0.6));
  scene.spot("Start a game on the computer", [desk[0] + 0.56, T + 0.22, desk[2] - 0.05], 0.24, act.burst(game));
  scene.spot("Switch the lamps", [desk[0] - 0.36, T + 0.5, desk[2] - 0.1], 0.22, act.lamps(0));
  scene.spot("Switch the computer", [desk[0] + 0.05, T + 0.35, desk[2]], 0.42, act.lamps(1));
  scene.spot("Pet the cat", [bed[0] + 0.12, 0.6, bed[2] + 0.45], 0.32, act.swing(cat, 1, { move: [0, 0.06, 0.02] }), act.burst(zzz));
  scene.spot("Play the record", [player[0], 0.62, player[2]], 0.34, act.spin(record, 5, 6), act.burst(notes, 0.2), act.burst(notes, 1.6));
  scene.spot("Spin the chair", [seat[0], 0.6, seat[2]], 0.34, act.spin(chair, 2.6, 3));
  scene.spot("Bounce the ball", [1.75, 0.2, 1.45], 0.24, act.hop(ball, 0.9, 0.7, { turn: 2 }), act.hop(ball, 0.6, 0.3, { after: 0.9 }));
  return scene;
}
