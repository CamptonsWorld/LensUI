import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function wizardStudy(): Scene {
  const scene = new Scene("wizard-study", "Wizard's study", { rock: "#5A527E", grass: "#6FD06A", wall: "#E8D9BE", roof: "#B8583F", wood: "#8A5A40", water: "#5CC8E8", light: "#FFCF7A", pine: "#46407E", cloth: "#A8325A", bloom: "#C98AF0", metal: "#7C84A6", snow: "#F6EEFF" });
  scene.about = "The top room of a round tower, with books that fly and a broom that sweeps over to your pointer.";
  scene.words = "magic wizard library potion magician moon skull";
  scene.view = { yaw: 0.6, pitch: 0.5, distance: 17, target: [0, 1.0, 0] };
  scene.key = [0.3, 0.66, 0.68];
  scene.sky = skyLike("lens-aperture", { handles: [{ x: 0.5, y: 0.5 }], params: { a: 1.5, b: 0.7 }, stops: ["#04030A", "#0D0A1E", "#3B2F8F", "#9B7CF0", "#F4ECFF"] });
  const kit = new Kit(scene, 911);
  const [stone, wood, paper, iron, brass, red, robe, white] = [kit.mat("rock", { gain: 0.72, grain: 0.12 }), kit.mat("wood"), kit.mat("wall"), kit.mat("iron"), kit.mat("brass"), kit.mat("cloth"), kit.mat("velvet", { surface: "cloth", gain: 0.8, grain: 0.06 }), kit.mat("white")];
  const potion = (name: string, surface: "grass" | "bloom" | "water" | "roof", group: 0 | 1 = 1) => kit.mat(`potion ${name}`, { surface, gain: 1.15, glow: 0.9, group, grain: 0.04 });
  const [green, violet, blue] = [potion("green", "grass"), potion("violet", "bloom"), potion("blue", "water")];
  const skin = kit.mat("skin", { surface: "wall", gain: 0.95 });
  const flame = kit.mat("flame", { surface: "light", gain: 1.1, glow: 1, group: 0, soft: true });

  // ── the tower: a round floor of slabs and the half of the wall that faces the eye ──
  const [R, H] = [2.12, 2.45];
  const BACK = scene.view.yaw + Math.PI;
  /** A place in the room by its bearing, how far out and how high. Things there face the middle with `inward`. */
  const round = (bearing: number, out: number, y = 0): Vec3 => [Math.sin(bearing) * out, y, Math.cos(bearing) * out];
  const inward = (bearing: number) => bearing + Math.PI;
  const seal: Vec3 = [0.42, 0, 0.5];
  scene.add(cylinder(0, -0.12, 0, R + 0.1, 0.12, 0.01), (x, y, z, _nx, ny) => {
    const [r, a] = [flat(x, z), Math.atan2(x, z) + Math.PI];
    if (ny < 0.5) return { mat: stone, tone: fract((a * 2.2) / 0.32 + (y < -0.12 ? 0.5 : 0)) < 0.08 || Math.abs(y + 0.12) < 0.018 ? 0.6 : 0.85 };
    // The circle on the floor: two rings, a star of seven points and marks between.
    const [u, v] = [x - seal[0], z - seal[2]];
    const s = flat(u, v);
    if (s < 0.74) {
      const turn = Math.atan2(u, v);
      const point = Math.abs(fract((turn / 6.2832) * 7) - 0.5) * 2;
      if (Math.abs(s - 0.7) < 0.022 || Math.abs(s - 0.53) < 0.018) return violet;
      if (s > 0.56 && s < 0.67 && shadeOf(Math.floor((turn / 6.2832) * 42), Math.floor(s / 0.036)) > 0.58) return violet;
      if (s < 0.51 && Math.abs(s - 0.2 - 0.3 * (1 - point)) < 0.034) return violet;
    }
    const row = Math.floor(r / 0.34);
    const along = (a * Math.max(1, row)) / 1.05 + row * 0.4;
    return { mat: stone, tone: fract(r / 0.34) < 0.09 || fract(along) < 0.05 / Math.max(0.6, row * 0.5) ? 0.6 : 0.92 + 0.2 * shadeOf(Math.floor(along), row) };
  });
  const wall = shape((x, y, z) => { const r = flat(x, z); const a = Math.atan2(x, z); const top = H + 0.15 * Math.floor(1.7 * noise(Math.sin(a) * 2.6, 2, Math.cos(a) * 2.6)); return Math.max(Math.abs(r - R) - 0.1, (Math.abs(Math.atan2(Math.sin(a - BACK), Math.cos(a - BACK))) - 1.72) * r, y - top, -0.02 - y) * 0.9; }, [-0.6, H / 2, -0.8], 3.1);
  const glass = 3.32;
  const hole = (deep: number, grow = 0): Shape => { const at = round(glass, R, 1.5); const [c, n] = [Math.cos(glass), Math.sin(glass)]; return shape((x, y, z) => { const [u, w, v] = [(x - at[0]) * c - (z - at[2]) * n, (x - at[0]) * n + (z - at[2]) * c, y - at[1]]; return Math.max(Math.abs(w) - deep, Math.abs(u) - 0.27 - grow, -0.45 - grow - v, v > 0.2 ? flat(u, v - 0.2) - 0.27 - grow : -1); }, at, 0.75); };
  scene.add(without(wall, hole(0.4)), (x, y, z, _nx, ny) => {
    if (ny > 0.6) return { mat: stone, tone: 1.15 };
    const along = Math.atan2(x, z) * R;
    return kit.masonry("stone", stone)(along, y, x, y, z);
  });
  // The window: a round-headed frame, small panes, and the Moon behind it.
  scene.add(without(hole(0.14, 0.05), hole(0.3)), { mat: wood, tone: 0.85 });
  scene.add(hole(0.012), (x, y, z) => { const u = (x - round(glass, R)[0]) * Math.cos(glass) - (z - round(glass, R)[2]) * Math.sin(glass); const moon = flat(u + 0.07, y - 1.72); return Math.abs(u) < 0.016 || Math.abs(fract((y - 1.05) / 0.26) - 0.5) > 0.44 ? { mat: wood, tone: 0.8 } : moon < 0.09 ? kit.mat("moon", { surface: "light", gain: 1.15, glow: 1 }) : { mat: kit.mat("night glass", { surface: "pine", gain: 0.85, glow: 0.35 }), tone: 0.8 + 0.5 * clamp(0.5 - moon, 0, 1) }; }, { shadow: false });

  // ── shelves that follow the wall, full of books and bottles ──
  const [from, to] = [3.86, 5.02];
  const SPINES = [red, brass, robe, kit.mat("leaf", { gain: 0.75 }), kit.mat("roof"), kit.mat("metal"), wood];
  [0.55, 1.02, 1.49, 1.96].forEach((y, level) => {
    const mid = (from + to) / 2;
    const half = (to - from) / 2;
    const near = (x: number, z: number) => (Math.abs(Math.atan2(Math.sin(Math.atan2(x, z) - mid), Math.cos(Math.atan2(x, z) - mid))) - half) * 1.9;
    scene.add(shape((x, Y, z) => Math.max(Math.abs(Y - y) - 0.022, Math.abs(flat(x, z) - 1.9) - 0.14, near(x, z)), round(mid, 1.6, y), 1.3), { mat: wood, tone: 1.05 });
    // Books, each as tall and as wide as it likes; every shelf has a gap for bottles.
    const book = (x: number, z: number) => Math.floor(((Math.atan2(x, z) + 6.2832) * 1.85) / 0.062);
    const gap = (n: number) => fract(n / 13 + level * 0.31) < 0.3;
    const tall = (n: number) => (gap(n) ? -0.1 : 0.2 + 0.13 * shadeOf(n, level));
    scene.add(shape((x, Y, z) => Math.max(Math.abs(flat(x, z) - 1.93) - 0.09, near(x, z) + 0.03, y + 0.02 - Y, Y - y - tall(book(x, z))) * 0.55, round(mid, 1.6, y + 0.18), 1.3), (x, Y, z) => {
      const n = book(x, z);
      const up = (Y - y) / Math.max(0.05, tall(n));
      const joint = fract(((Math.atan2(x, z) + 6.2832) * 1.85) / 0.062) < 0.2;
      return joint ? { mat: SPINES[Math.floor(shadeOf(n, level) * 7)], tone: 0.5 } : Math.abs(up - 0.78) < 0.06 ? brass : { mat: SPINES[Math.floor(shadeOf(n, level) * 7)], tone: 0.95 };
    });
    for (let n = Math.floor(((from + 0.1) * 1.85) / 0.062); n < ((to - 0.1) * 1.85) / 0.062; n += 2)
      if (gap(n)) scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.045], [0.07, 0.05], [0.1, 0.018], [0.15, 0.02]]), (_x, Y) => (Y > 0.125 ? { mat: wood, tone: 1.2 } : { mat: [green, violet, blue][Math.floor(shadeOf(n, 7) * 3)], tone: 0.75 })), round((n * 0.062) / 1.85, 1.87, y + 0.02));
  });
  scene.add(together(...[from - 0.02, to + 0.02].map((a) => pole(round(a, 1.86, 0), round(a, 1.86, 2.3), 0.035))), { mat: wood, tone: 0.8 });
  // A ladder that leans on them.
  for (const s of [-0.1, 0.1]) scene.add(pole(round(4.5 + s, 1.42, 0), round(4.5 + s, 1.74, 1.95), 0.022), { mat: wood, tone: 1.25 });
  for (let i = 1; i < 8; i++) scene.add(pole(round(4.41, 1.42 + 0.042 * i, 0.245 * i), round(4.59, 1.42 + 0.042 * i, 0.245 * i), 0.016), { mat: wood, tone: 1.25 });
  scene.put(kit.cat("black"), round(4.86, 1.86, 1.98), { yaw: inward(4.7), size: 0.85, looks: 0.8 });

  // ── the desk under the window: the great book, a crystal ball, candles, a skull ──
  const D = 2.58;
  const desk = new Thing()
    .add(box(0, 0.7, 0, 0.72, 0.035, 0.32, 0.015), (x, _y, z) => ({ mat: wood, tone: 1.1 + 0.12 * noise(x * 2, 1, z * 13) }))
    .add(together(box(-0.6, 0.34, 0, 0.09, 0.34, 0.26, 0.015), box(0.6, 0.34, 0, 0.09, 0.34, 0.26, 0.015)), (x, y, _z, _nx, _ny, nz) => ({ mat: wood, tone: nz > 0.5 && fract(y / 0.22) < 0.1 ? 0.55 : 0.85 + 0.05 * noise(x * 6, y * 6, 1) }))
    .add(together(...[-0.52, -0.42, 0.62].map((x, i) => cylinder(x, 0.79 + i * 0.015, -0.17 + 0.1 * (i % 2), 0.028, 0.06 + i * 0.015))), { mat: white, tone: 1 })
    .add(melted(0.03, ellipsoid(-0.52, 0.8, 0.12, 0.06, 0.055, 0.07), box(-0.52, 0.755, 0.165, 0.035, 0.025, 0.03, 0.01)), (x, y, z) => (z > 0.15 && Math.abs(Math.abs(x + 0.52) - 0.025) < 0.014 && Math.abs(y - 0.8) < 0.016 ? { mat: iron, tone: 0.5 } : { mat: paper, tone: 1 }))
    .add(together(cylinder(0.28, 0.75, 0.13, 0.03, 0.025), capsule([0.28, 0.77, 0.13], [0.34, 0.98, 0.08], 0.01)), (_x, y) => (y > 0.8 ? white : iron));
  for (const [x, y, z] of [[-0.52, 0.885, -0.17], [-0.42, 0.915, -0.07], [0.62, 0.945, -0.17]]) desk.add(ellipsoid(x, y, z, 0.02, 0.035, 0.02), flame, { shadow: false });
  desk.lamp([-0.46, 1.0, 0.08], { reach: 0.95, power: 1.2, halo: 0.3 });
  const deskAt = round(D, 1.48);
  scene.put(desk, deskAt, { yaw: inward(D) });
  const onDesk = (x: number, y: number, z: number): Vec3 => { const [c, n] = [Math.cos(inward(D)), Math.sin(inward(D))]; return [deskAt[0] + x * c + z * n, y, deskAt[2] - x * n + z * c]; };
  const tome = scene.part({ pivot: onDesk(-0.06, 0.76, 0.02), near: { reach: 0.28, turn: 0.14, move: [0, 0.08, 0] } });
  const pages = shape((x, y, z) => Math.max(Math.abs(z) - 0.17, Math.abs(x) - 0.24, Math.abs(y - 0.035 - 0.045 * Math.sin(Math.min(1, Math.abs(x) / 0.24) * 2.6)) - 0.022) * 0.7, [0, 0.05, 0], 0.32);
  scene.put(new Thing().add(box(0, 0.012, 0, 0.27, 0.012, 0.195, 0.006), red).add(pages, (x, _y, z, _nx, ny) => (ny > 0.4 && Math.abs(x) > 0.03 && Math.abs(x) < 0.21 && Math.abs(z) < 0.14 && fract((z + 1) / 0.055) < 0.42 && shadeOf(Math.floor(x / 0.035), Math.floor(z / 0.055)) > 0.25 ? violet : { mat: paper, tone: Math.abs(x) < 0.02 ? 0.7 : 1.12 })), onDesk(-0.06, 0.735, 0.03), { yaw: inward(D), part: tome });
  const ball = onDesk(0.42, 0.94, 0.06);
  scene.put(new Thing().add(lathe([0, -0.205, 0], [[0, 0.12], [0.03, 0.085], [0.08, 0.1]]), brass).add(sphere(0, 0, 0, 0.15), (x, y, z) => ({ mat: blue, tone: 0.75 + 0.5 * noise(x * 14, y * 14 + 3, z * 14) + (flat(x + 0.05, y - 0.06) < 0.036 ? 0.6 : 0) })), ball, { yaw: inward(D) });
  scene.lamp([ball[0], ball[1] + 0.05, ball[2] + 0.1], { reach: 0.7, power: 1.0, group: 1, halo: 0.35 });

  // ── the cauldron over its fire ──
  const pot: Vec3 = [-0.92, 0, 0.72];
  const kettle = scene.part({ pivot: [pot[0], 0.18, pot[2]], axis: [1, 0, 0.4], swing: 0.012, beats: 5, near: { reach: 0.42, turn: 0.05 } });
  scene.put(new Thing().add(without(lathe([0, 0.16, 0], [[0, 0.18], [0.08, 0.34], [0.22, 0.4], [0.36, 0.35], [0.42, 0.33], [0.47, 0.37]]), cylinder(0, 0.58, 0, 0.29, 0.08)), (_x, y) => ({ mat: iron, tone: y > 0.58 ? 1.15 : 0.8 })).add(cylinder(0, 0.52, 0, 0.3, 0.02), (x, _y, z) => ({ mat: green, tone: 0.85 + 0.35 * noise(x * 9, 1, z * 9) }), { shadow: false }).add(together(ring(-0.4, 0.5, 0, 0.055, 0.014), ring(0.4, 0.5, 0, 0.055, 0.014)), iron), pot, { part: kettle });
  for (let i = 0; i < 3; i++) scene.add(pole([pot[0] + Math.sin(i * 2.1) * 0.26, -0.02, pot[2] + Math.cos(i * 2.1) * 0.26], [pot[0] + Math.sin(i * 2.1) * 0.2, 0.24, pot[2] + Math.cos(i * 2.1) * 0.2], 0.03), iron);
  scene.put(kit.flames(0.16, 0.2, { count: 60, sparks: 8 }), [pot[0], 0.02, pot[2]]);
  for (let i = 0; i < 5; i++) scene.add(pole([pot[0] + Math.sin(i * 1.26) * 0.3, 0.03, pot[2] + Math.cos(i * 1.26) * 0.3], [pot[0] + Math.sin(i * 1.26) * 0.04, 0.05, pot[2] + Math.cos(i * 1.26) * 0.04], 0.034), kit.mat("dark"));
  scene.lamp([pot[0] + 0.1, 0.85, pot[2] + 0.12], { reach: 1.2, power: 0.75, group: 1, halo: 0.55 });
  for (let i = 0; i < 26; i++) scene.disc({ at: [pot[0] + kit.between(-0.2, 0.2), 0.55, pot[2] + kit.between(-0.2, 0.2)], faces: [0, 1, 0], r: kit.between(0.02, 0.04), mat: green, moves: DISC.bubble, start: kit.rnd(), light: [1, 1, 0, 0.6] });

  // ── the wizard, with a staff ──
  const stand: Vec3 = [-1.42, 0, 0.12];
  const mage = scene.part({ pivot: stand, axis: [0, 0, 1], swing: 0.02, beats: 2 });
  const staff: Vec3 = [0.34, 1.32, 0.2];
  scene.put(
    new Thing()
      .add(melted(0.06, lathe([0, 0, 0], [[0, 0.27], [0.3, 0.2], [0.62, 0.15], [0.74, 0.1]]), capsule([0.12, 0.62, 0.02], [0.3, 0.55, 0.18], 0.06), capsule([-0.12, 0.62, 0.02], [-0.18, 0.42, 0.16], 0.06)), (x, y, z) => (y < 0.05 || (Math.abs(x) < 0.03 && z > 0.05) ? brass : shadeOf(Math.floor(x / 0.09) + 40, Math.floor(y / 0.09)) > 0.86 ? { mat: brass, tone: 1.2 } : { mat: robe, tone: 1 + 0.12 * Math.sin(Math.atan2(x, z) * 9) }))
      .add(sphere(0, 0.84, 0.02, 0.115), skin)
      .add(uneven(melted(0.05, ellipsoid(0, 0.72, 0.09, 0.105, 0.15, 0.06), ellipsoid(0, 0.8, 0.095, 0.1, 0.04, 0.045)), 0.02, 14, 3), white)
      .add(together(sphere(0, 0.845, 0.135, 0.026), sphere(0.31, 0.56, 0.18, 0.045)), skin)
      .add(together(sphere(-0.045, 0.87, 0.115, 0.016), sphere(0.045, 0.87, 0.115, 0.016)), kit.mat("black"), { shadow: false })
      .add(melted(0.04, cylinder(0, 0.93, 0.005, 0.21, 0.014, 0.01), cone(0, 1.09, 0, 0.12, 0.05, 0.15), capsule([0, 1.23, 0], [-0.07, 1.35, -0.05], 0.035)), (x, y) => (Math.abs(y - 0.975) < 0.025 ? brass : shadeOf(Math.floor(x / 0.08) + 9, Math.floor(y / 0.08)) > 0.85 && y > 1 ? { mat: brass, tone: 1.2 } : { mat: robe, tone: 1.05 }))
      .add(capsule([0.32, 0, 0.19], [staff[0], 1.22, staff[2]], 0.022), wood)
      .add(ellipsoid(staff[0], staff[1], staff[2], 0.055, 0.075, 0.055), violet, { shadow: false })
      .lamp(staff, { reach: 0.55, power: 0.4, group: 1, halo: 0.4 }),
    stand,
    { yaw: 0.85, size: 1.02, part: mage, looks: 0.7 }
  );

  // ── an owl on its stand, with wings it can open ──
  const perch: Vec3 = round(1.74, 1.92, 0.98);
  scene.add(together(pole([perch[0], 0, perch[2]], [perch[0], perch[1], perch[2]], 0.026), cylinder(perch[0], 0.02, perch[2], 0.17, 0.025, 0.01), pole([perch[0] - 0.15, perch[1], perch[2] - 0.12], [perch[0] + 0.15, perch[1], perch[2] + 0.12], 0.024)), wood);
  const owl = scene.part({ pivot: perch });
  const feather = kit.mat("feather", { surface: "wood", gain: 1.35, grain: 0.18 });
  scene.put(new Thing().add(melted(0.04, ellipsoid(0, 0.15, 0, 0.1, 0.145, 0.095), sphere(0, 0.3, 0.01, 0.095)), (x, y, z) => (z > 0.03 && y < 0.24 && Math.abs(x) < 0.07 ? { mat: paper, tone: fract(y / 0.05) < 0.4 ? 0.75 : 1 } : feather)).add(together(cone(-0.06, 0.4, 0, 0.026, 0.002, 0.034), cone(0.06, 0.4, 0, 0.026, 0.002, 0.034)), feather).add(together(ellipsoid(-0.105, 0.14, -0.015, 0.03, 0.125, 0.075), ellipsoid(0.105, 0.14, -0.015, 0.03, 0.125, 0.075)), { mat: feather, tone: 0.72 }).add(together(sphere(-0.04, 0.315, 0.08, 0.036), sphere(0.04, 0.315, 0.08, 0.036)), { mat: kit.mat("lit2"), tone: 1 }, { shadow: false }).add(together(sphere(-0.04, 0.315, 0.108, 0.016), sphere(0.04, 0.315, 0.108, 0.016)), kit.mat("black"), { shadow: false }).add(cone(0, 0.27, 0.1, 0.004, 0.018, 0.024), brass), perch, { yaw: 0.25, size: 1.1, part: owl, looks: 1.2 });

  // ── books in the air, candles in the air, a globe, piles on the floor ──
  const flying = [[-0.15, 1.75, -0.75, 0.4], [0.72, 2.05, -0.35, 2.2], [-0.95, 2.1, -0.3, 4]].map(([x, y, z, start], i) => {
    const part = scene.part({ pivot: [x + 0.35 * Math.cos(i * 2), y, z], turns: i % 2 ? -1 : 1, move: [0, 0.07, 0], beats: 2, start, near: { reach: 0.5, move: [0, 0.16, 0] } });
    const half = (side: number) => tipped(box(side * 0.1, 0, 0, 0.1, 0.022, 0.085, 0.008), [0, 0, 0], [0, 0, 1], side * 0.42);
    scene.put(new Thing().add(together(half(-1), half(1)), (_X, _Y, Z, _nx, ny) => (ny > 0.3 ? { mat: paper, tone: fract((Z + 1) / 0.05) < 0.35 ? 0.78 : 1.12 } : [red, robe, kit.mat("leaf")][i])), [x, y, z], { yaw: i * 1.3, size: 1.2, part });
    return part;
  });
  [[-0.35, 2.35, 0.15], [0.35, 2.2, 0.55], [-1.2, 1.75, 0.85], [1.15, 2.1, 0.1], [0.95, 1.75, 0.95], [-0.6, 1.95, 1.05]].forEach(([x, y, z], i) => {
    const part = scene.part({ pivot: [x, y, z], move: [0, 0.045, 0], beats: 2, start: i * 1.1 });
    scene.add(cylinder(x, y, z, 0.027, 0.085), white, { part, shadow: false });
    scene.add(ellipsoid(x, y + 0.125, z, 0.021, 0.04, 0.021), flame, { part, shadow: false });
  });
  scene.lamp([0.1, 2.05, 0.4], { reach: 2.0, power: 0.9 });
  scene.lamp([-0.85, 1.85, 0.95], { reach: 1.4, power: 0.5 });
  const globe: Vec3 = [1.32, 0.42, 0.62];
  const turnGlobe = scene.part({ pivot: globe, axis: [0.35, 1, 0], turns: 1 });
  scene.add(sphere(...globe, 0.19), (x, y, z) => (noise(x * 5 + 3, y * 5, z * 5) > 0.02 ? { mat: kit.mat("leaf"), tone: 0.95 } : { mat: kit.mat("water"), tone: 0.72 }), { part: turnGlobe });
  scene.put(new Thing().add(together(pole([0, 0, 0], [0, 0.2, 0], 0.02), cylinder(0, 0.02, 0, 0.13, 0.02, 0.01)), brass).add(shape((x, y, z) => Math.max(flat(flat(x, y - 0.42) - 0.225, z) - 0.014, x - 0.12), [0, 0.42, 0], 0.25), brass), [globe[0], 0, globe[2]], { yaw: 0.6 });
  for (const [x, z, n, yaw] of [[0.98, 1.25, 4, 0.4], [-0.15, 1.72, 2, 1.1], [-0.35, -1.45, 5, 0.2]]) for (let i = 0; i < n; i++) scene.put(new Thing().add(box(0, 0.035, 0, 0.15, 0.032, 0.11, 0.008), (_X, _y, Z, nx) => (nx > 0.6 || Z > 0.1 ? { mat: paper, tone: 0.9 } : SPINES[(i * 3 + n) % 7])), [x, i * 0.068, z], { yaw: yaw + 0.5 * shadeOf(i, n) });

  // ── a broom that sweeps the floor by itself, and the pan that goes after it ──
  const SWEEP: Vec3 = [-0.2, 0, -0.32];
  const facing = 0.6;
  const ahead: Vec3 = [Math.sin(facing), 0, Math.cos(facing)];
  const bristles = kit.mat("bristles", { surface: "light", gain: 0.6, glow: 0.14, grain: 0.1 });
  const sweeper = scene.follower({ home: SWEEP, front: ahead, from: [-0.42, 0, -0.45], to: [0.92, 0, 0.98], speed: 1.1, strolls: 9 });
  // It hangs from the top of its handle, so that the bristles go from side to side over the floor.
  const sweeps = scene.part({ pivot: [SWEEP[0], 0.88, SWEEP[2]], axis: ahead, swing: 0.34, with: { who: sweeper, pace: 13 } });
  scene.put(
    new Thing()
      .add(pole([0, 0.24, 0], [0, 0.92, 0], 0.024), { mat: wood, tone: 1.45 })
      .add(shape((x, y, z) => { const v = clamp((0.29 - y) / 0.29, 0, 1); return Math.max((flat(x / (0.04 + 0.12 * v), z / (0.036 + 0.04 * v)) - 1) * 0.04, 0.004 - y, y - 0.3); }, [0, 0.15, 0], 0.24), (x, y, z) => (Math.abs(y - 0.225) < 0.022 ? red : { mat: bristles, tone: 0.78 + 0.4 * Math.abs(Math.sin(x * 52 + z * 20)) })),
    SWEEP,
    { yaw: facing, size: 1.28, part: sweeps }
  );
  const pan = new Thing()
    .add(together(box(0, 0.024, 0.02, 0.125, 0.014, 0.1, 0.005), box(0, 0.06, -0.085, 0.125, 0.05, 0.015, 0.005), ...[-1, 1].map((s) => box(s * 0.118, 0.048, 0, 0.014, 0.038, 0.095, 0.005))), { mat: brass, tone: 1.05 })
    .add(capsule([0, 0.075, -0.09], [0, 0.125, -0.25], 0.023), { mat: wood, tone: 1.45 });
  const { part: hopping } = comes(scene, pan, [SWEEP[0] - ahead[0] * 0.5, 0, SWEEP[2] - ahead[2] * 0.5], { yaw: facing, size: 1.25, after: { who: sweeper, gap: 0.5 }, hops: [0.03, 0.28] });

  const sparkle = kit.mat("spark", { surface: "light", gain: 1.1, glow: 0.95, soft: true });
  const shine = kit.mat("shine", { surface: "bloom", gain: 1.2, glow: 0.95, soft: true });
  const brew = kit.mat("brew", { surface: "grass", gain: 1.3, glow: 0.95, soft: true });
  const boil = scene.burst({ at: [pot[0], 0.62, pot[2]], count: 170, mat: [brew, shine, brew], r: 0.044, speed: 1.75, gravity: 1.7, seconds: 1.9, spread: 0.5, wide: 0.14, light: [1, 1, 0, 0] });
  const magic = scene.burst({ at: [seal[0], 0.05, seal[2]], count: 220, mat: [shine, sparkle, shine], r: 0.032, speed: 1.15, gravity: -0.2, seconds: 2.4, spread: 0.06, wide: 0.55, light: [1, 1, 0, 0] });
  const letters = scene.burst({ at: onDesk(-0.06, 0.85, 0.03), count: 60, mat: [shine, sparkle], r: 0.028, speed: 0.8, gravity: -0.1, seconds: 2.2, spread: 0.6, wide: 0.12, light: [1, 1, 0, 0] });
  const visions = scene.burst({ at: ball, count: 110, mat: [kit.mat("vision", { surface: "water", gain: 1.4, glow: 0.95, soft: true }), sparkle], r: 0.034, speed: 0.75, gravity: -0.1, seconds: 2, ball: true, wide: 0.1, light: [1, 1, 0, 0] });
  const swept = scene.burst({ who: sweeper, at: [SWEEP[0], 0.06, SWEEP[2]], count: 80, mat: [sparkle, shine], r: 0.03, speed: 1.1, gravity: 1.1, seconds: 1.6, spread: 1.1, wide: 0.14, light: [1, 1, 0, 0] });
  scene.spot("Stir the cauldron", [pot[0], 0.5, pot[2]], 0.42, act.burst(boil), act.burst(boil, 0.7), act.swing(kettle, 2, { turn: 0.12 }));
  scene.spot("Cast a spell", [seal[0], 0.05, seal[2]], 0.6, ...[0, 0.5, 1].map((after) => act.burst(magic, after)), act.swing(mage, 2, { turn: -0.12 }), ...flying.map((b, i) => act.spin(b, 4, 2, { after: 0.4 + i * 0.2 })));
  scene.spot("Open the great book", onDesk(-0.06, 0.8, 0.03), 0.25, act.hop(tome, 1.6, 0.32, { turn: 0.5 }), act.burst(letters, 0.3), act.burst(letters, 0.9));
  scene.spot("Look into the crystal ball", ball, 0.2, act.burst(visions), act.burst(visions, 0.6));
  scene.spot("Make the broom sweep up stars", { who: sweeper, at: [SWEEP[0], 0.45, SWEEP[2]] }, 0.4, act.swing(sweeps, 2, { turn: 0.55 }), ...[0.15, 0.6, 1.05].map((t) => act.burst(swept, t)), act.hop(hopping, 0.5, 0.2, { after: 0.35 }), act.hop(hopping, 0.5, 0.2, { after: 0.95 }));
  scene.spot("Wake the owl", [perch[0], perch[1] + 0.22, perch[2]], 0.3, act.hop(owl, 3.4, 0.75), act.spin(owl, 3.4, 1), act.bow(owl, 3.4, [-0.9, 0.1, 0.7]));
  scene.spot("Turn the globe", globe, 0.25, act.spin(turnGlobe, 5, 4));
  scene.spot("Light or put out the candles", [0.35, 2.25, 0.55], 0.24, act.lamps(0));
  return scene;
}
