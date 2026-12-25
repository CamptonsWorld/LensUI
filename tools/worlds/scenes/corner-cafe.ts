import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, person, roundTrip, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function cornerCafe(): Scene {
  const scene = new Scene("corner-cafe", "Corner café", { rock: "#B4A79C", grass: "#6FAE5E", wall: "#F6E3C4", roof: "#5E7388", wood: "#9A6A48", water: "#74C6DC", light: "#FFC75A", pine: "#2E6F62", cloth: "#D9514E", bloom: "#F48FB1", metal: "#7E8CA0", snow: "#FFFCF4" });
  scene.about = "A sunny morning, tables outside, a bicycle against the wall and somebody watering the flowers.";
  scene.words = "coffee shop paris france french street restaurant dog music morning";
  scene.view = { yaw: 0.52, pitch: 0.34, distance: 17, target: [0, 0.95, 0] };
  scene.light = "day";
  scene.key = [-0.42, 0.55, 0.72];
  scene.sky = skyLike("soft-peach-mist", { stops: ["#5B9BC8", "#94C4DC", "#D6E4DE", "#FBE6C6", "#FFF6E6"], brightness: 1 });
  const kit = new Kit(scene, 409);
  const [wall, trim, green, wood, iron, brass, red, white] = [kit.mat("wall", { gain: 1.2 }), kit.mat("trim", { gain: 1.25 }), kit.mat("pine", { gain: 1.25 }), kit.mat("wood"), kit.mat("iron"), kit.mat("brass"), kit.mat("cloth"), kit.mat("white")];
  const stones = kit.mat("rock", { gain: 1.12 });
  const pane = kit.mat("pane", { surface: "water", gain: 0.72, grain: 0.05 });
  const blue = kit.mat("shutter", { surface: "water", gain: 0.95, grain: 0.04 });
  const inside = kit.mat("inside", { surface: "light", gain: 0.85, glow: 0.4, group: 0 });
  const clay = kit.mat("terracotta", { surface: "cloth", gain: 0.78, grain: 0.1 });

  // ── the corner: paving, a kerb, a street with stones ──
  const paved = (x: number, z: number) => Math.max(x - 1.65, z - 1.35);
  const hill = (x: number, z: number) => (paved(x, z) < 0 ? 0.02 : -0.06);
  kit.slab({
    w: 2.55,
    d: 1.95,
    deep: 0.6,
    fine: 0.95,
    hill,
    paint: (x, z) => {
      const p = paved(x, z);
      if (p > 0) return { mat: stones, tone: fract(x / 0.17 + Math.floor(z / 0.13) * 0.5) < 0.13 || fract(z / 0.13) < 0.15 ? 0.66 : 0.82 + 0.22 * shadeOf(Math.floor(x / 0.17 + Math.floor(z / 0.13) * 0.5), Math.floor(z / 0.13)) };
      if (p > -0.11) return { mat: trim, tone: 0.86 };
      const row = Math.floor(z / 0.3);
      const u = x / 0.3 + (row & 1) * 0.5;
      return { mat: kit.mat("paving", { surface: "wall", gain: 0.86, grain: 0.06 }), tone: fract(u) < 0.06 || fract(z / 0.3) < 0.06 ? 0.74 : 0.94 + 0.12 * shadeOf(Math.floor(u), row) };
    },
  });

  // ── the house: café below, flats above, a slate roof ──
  const [X, Z, W, D] = [-0.95, -0.85, 1.45, 1.2];
  const house = new Thing();
  const holes: Shape[] = [];
  const opening = (x: number, y: number, side: "front" | "right", w: number, h: number, shutters: boolean) => {
    const t = new Thing();
    t.add(box(0, 0, -0.05, w, h, 0.012), pane);
    t.add(together(box(0, 0, -0.02, 0.012, h, 0.014), box(0, h * 0.25, -0.02, w, 0.012, 0.014)), white);
    t.add(together(box(0, h + 0.03, 0.01, w + 0.05, 0.03, 0.03), box(0, -h - 0.03, 0.03, w + 0.06, 0.025, 0.06)), trim);
    if (shutters) for (const s of [-1, 1]) t.add(box(s * (w + 0.085), 0, 0.02, 0.07, h + 0.01, 0.016), (_x, Y) => ({ mat: blue, tone: fract(Y / 0.05) < 0.3 ? 0.7 : 1 }));
    house.with(t, side === "front" ? [x, y, D] : [W, y, x], side === "front" ? 0 : Math.PI / 2);
    holes.push(side === "front" ? box(x, y, D, w, h, 0.09) : box(W, y, x, 0.09, h, w));
  };
  for (const y of [1.42, 2.06]) {
    for (const x of [-0.95, -0.3, 0.35, 1.0]) opening(x, y, "front", 0.13, 0.2, true);
    for (const z of [0.65, 0.0, -0.65]) opening(z, y, "right", 0.13, 0.2, true);
  }
  holes.push(box(-0.62, 0.48, D, 0.56, 0.32, 0.12), box(0.78, 0.48, D, 0.42, 0.32, 0.12), box(0.13, 0.4, D, 0.14, 0.4, 0.12), box(W, 0.48, 0.42, 0.12, 0.32, 0.5));
  house.add(without(box(0, 1.25, 0, W, 1.25, D, 0.01), ...holes), (x, y, z, nx) => {
    if (y < 0.98) return { mat: green, tone: Math.abs(y - 0.9) < 0.055 ? 1.3 : fract((Math.abs(nx) > 0.6 ? z : x) / 0.2) < 0.06 ? 0.75 : 0.95 };
    if (Math.abs(y - 1.03) < 0.04 || Math.abs(y - 1.74) < 0.025) return trim;
    const corner = Math.abs(x) > W - 0.12 && Math.abs(z) > D - 0.12;
    return corner ? { mat: trim, tone: fract(y / 0.16) < 0.12 ? 0.8 : 1 } : { mat: wall, tone: 0.96 + 0.05 * noise(x * 4, y * 4, z * 4) };
  });
  // Behind the café's glass: warm light, cakes on a counter, somebody at a table.
  house.add(together(box(-0.62, 0.48, D - 0.2, 0.56, 0.32, 0.02), box(0.78, 0.48, D - 0.2, 0.42, 0.32, 0.02), box(W - 0.2, 0.48, 0.42, 0.02, 0.32, 0.5)), inside, { shadow: false });
  house.add(together(box(-0.62, 0.3, D - 0.1, 0.55, 0.02, 0.07), box(0.78, 0.3, D - 0.1, 0.41, 0.02, 0.07)), wood);
  for (let i = 0; i < 7; i++) house.add(i % 2 ? sphere(-1.05 + i * 0.145, 0.37, D - 0.09, 0.04) : cylinder(-1.05 + i * 0.145, 0.355, D - 0.09, 0.05, 0.03), [kit.mat("bloom"), white, brass, red][i % 4]);
  house.add(box(0.13, 0.4, D - 0.05, 0.13, 0.4, 0.015), (x, y) => (y > 0.3 && y < 0.72 && Math.abs(x - 0.13) < 0.09 ? { mat: inside, tone: 0.9 } : { mat: wood, tone: 1.05 }));
  for (const x of [-0.62, 0.78]) house.add(box(x, 0.48, D - 0.02, 0.014, 0.32, 0.016), { mat: green, tone: 1.2 });
  // The sign above, and the roof with its round windows.
  house.add(box(0, 0.93, D + 0.035, W - 0.1, 0.055, 0.02, 0.006), (x, y) => (Math.abs(y - 0.93) < 0.03 && Math.abs(x) < 0.62 && fract(x / 0.088) > 0.3 && shadeOf(Math.floor(x / 0.088), 5) > 0.18 ? brass : { mat: green, tone: 0.75 }));
  house.add(shape((x, y, z) => { const u = clamp((y - 2.5) / 0.62, 0, 1); const inset = 0.42 * u ** 1.5 - 0.09; return Math.max(Math.abs(x) - W + inset, Math.abs(z) - D + inset, 2.47 - y, y - 3.1) * 0.72; }, [0, 2.8, 0], 2.05), (x, y, z, nx, ny) => (ny > 0.8 ? { mat: kit.mat("roof"), tone: 0.8 } : kit.tiles(kit.mat("roof"), 3.1 - y, Math.abs(nx) > 0.5 ? z : x, 0.105)));
  for (const x of [-0.7, 0.15, 0.95]) house.with(new Thing().add(together(box(0, 0, 0, 0.17, 0.2, 0.16, 0.02), ellipsoid(0, 0.2, 0, 0.18, 0.09, 0.17)), (_x, y) => (y > 0.17 ? kit.mat("roof") : trim)).add(box(0, 0, 0.16, 0.1, 0.13, 0.012), pane), [x, 2.74, D - 0.1]);
  const brick = kit.mat("brick", { surface: "cloth", gain: 0.7, grain: 0.1 });
  house.add(together(box(-1.1, 3.25, -0.4, 0.13, 0.28, 0.13, 0.01), box(1.0, 3.2, -0.6, 0.12, 0.24, 0.12, 0.01)), (x, y, z) => ({ mat: brick, tone: fract(y / 0.07) < 0.2 || fract((x + z) / 0.1 + Math.floor(y / 0.07) * 0.5) < 0.14 ? 0.75 : 1 }));
  house.add(together(...[-0.05, 0.05].map((x) => cylinder(-1.1 + x, 3.57, -0.4, 0.03, 0.05))), { mat: brick, tone: 1.2 });
  // Balconies with flowers.
  for (const x of [-0.95, -0.3, 0.35, 1.0]) {
    house.add(box(x, 1.2, D + 0.09, 0.22, 0.035, 0.05, 0.008), clay);
    for (let i = 0; i < 26; i++) house.disc({ at: [x + kit.between(-0.21, 0.21), 1.25 + kit.between(0, 0.07), D + 0.09 + kit.between(-0.03, 0.06)], faces: [0, 0.6, 0.8], r: kit.between(0.02, 0.034), mat: [kit.mat("leaf"), kit.mat("bloom"), red, white][i % 4], moves: DISC.sway, start: 0.12 });
  }
  scene.put(house, [X, 0.02, Z]);
  scene.lamp([X, 0.75, Z + D + 0.35], { reach: 0.8, power: 0.5 });

  // ── awnings: they roll up and down ──
  const awnings = scene.part({ pivot: [X, 0.9, Z + D], axis: [1, 0, 0] });
  const awning = (w: number, x: number): Thing =>
    new Thing().add(shape((a, y, z) => Math.max(Math.abs(y - 0.88 + 0.42 * (z - 0.02)) - 0.014 - (z > 0.4 ? 0.02 : 0), Math.abs(a - x) - w, -z, z - 0.44 - 0.015 * Math.cos(a * 42)) * 0.85, [x, 0.8, 0.22], Math.hypot(w, 0.3)), (a) => (fract(a / 0.18) < 0.5 ? red : white));
  scene.put(awning(0.62, -0.62), [X, 0.03, Z + D], { part: awnings });
  scene.put(awning(0.47, 0.78), [X, 0.03, Z + D], { part: awnings });
  scene.put(awning(0.55, 0), [X + W, 0.03, Z + 0.42], { yaw: Math.PI / 2 });

  // ── tables, chairs, a parasol, guests ──
  const chair = (): Thing => new Thing().add(together(...[-0.075, 0.075].flatMap((x) => [-0.075, 0.075].map((z) => pole([x * 1.15, 0, z * 1.15], [x, 0.21, z], 0.011))), pole([-0.075, 0.2, -0.08], [-0.08, 0.44, -0.11], 0.012), pole([0.075, 0.2, -0.08], [0.08, 0.44, -0.11], 0.012)), wood).add(together(cylinder(0, 0.22, 0, 0.1, 0.012, 0.006), box(0, 0.4, -0.105, 0.09, 0.04, 0.01)), (x, _y, z) => ({ mat: fract((x + z) / 0.05) < 0.5 ? red : white, tone: 0.95 }));
  const table = (): Thing => new Thing().add(together(cylinder(0, 0.36, 0, 0.2, 0.014, 0.006), pole([0, 0, 0], [0, 0.36, 0], 0.016), cylinder(0, 0.012, 0, 0.1, 0.012)), (_x, y) => (y > 0.33 ? white : iron)).add(together(cylinder(-0.07, 0.4, 0.03, 0.028, 0.024), cylinder(0.08, 0.4, -0.04, 0.028, 0.024)), white).add(cylinder(0.05, 0.382, 0.08, 0.05, 0.006), white).add(ellipsoid(0.05, 0.4, 0.08, 0.035, 0.016, 0.02), brass);
  const sits = [[-0.35, 0.78], [0.55, 0.92], [1.12, -0.35]] as const;
  for (const [i, [x, z]] of sits.entries()) {
    const at: Vec3 = [x, 0.02, z];
    scene.put(table(), at);
    for (const a of i === 2 ? [0.4, 3.4] : [1.9, -1.4]) scene.put(chair(), [x + Math.sin(a) * 0.32, 0.02, z + Math.cos(a) * 0.32], { yaw: a + Math.PI });
    scene.put(kit.steam(9, 0.008), [x - 0.07, 0.43, z + 0.03], { size: 0.6 });
  }
  scene.put(person(kit, { coat: "water", legs: "dark", hat: "none", sits: true }), [sits[1][0] + Math.sin(-1.4) * 0.3, 0.2, sits[1][1] + Math.cos(-1.4) * 0.3], { yaw: -1.4 + Math.PI, size: 1.08 });
  scene.put(person(kit, { coat: "bloom", legs: "wood", hat: "straw", hatMat: "brass", sits: true }), [sits[1][0] + Math.sin(1.9) * 0.3, 0.2, sits[1][1] + Math.cos(1.9) * 0.3], { yaw: 1.9 + Math.PI, size: 1.08 });
  const waiter = scene.part({ pivot: [0.12, 0, 0.55], move: [0.12, 0, 0.05], beats: 2 });
  scene.put(person(kit, { coat: "white", legs: "black", hat: "none", wave: true }).add(cylinder(0.14, 0.425, 0.02, 0.075, 0.008), kit.mat("metal")).add(cylinder(0.14, 0.455, 0.02, 0.024, 0.022), white), [0.12, 0.02, 0.55], { yaw: 0.7, size: 1.12, part: waiter, looks: 0.9 });
  const shade = scene.part({ pivot: [1.12, 0.02, -0.35], axis: [0.4, 0, 1], swing: 0.02, beats: 3 });
  scene.put(
    new Thing().add(pole([0, 0, 0], [0, 1.02, 0], 0.016), wood).add(shape((x, y, z) => Math.max(Math.abs(y - 1.05 + 0.36 * flat(x, z) + 0.1 * flat(x, z) ** 2) - 0.013, flat(x, z) - 0.56 - 0.018 * Math.cos(Math.atan2(z, x) * 16)) * 0.85, [0, 0.95, 0], 0.62), (x, _y, z) => (fract((Math.atan2(z, x) / 6.2832) * 8) < 0.5 ? blue : white)),
    [1.12, 0.02, -0.35],
    { part: shade }
  );

  // ── the street: a bicycle, a lamp, a tree, a dog, a car that goes round the corner ──
  const bicycle = (): Thing => {
    const t = new Thing();
    for (const z of [-0.2, 0.2]) t.add(together(tipped(ring(0, 0.15, z, 0.14, 0.012), [0, 0.15, z], [0, 0, 1], Math.PI / 2), ...[0, 1, 2].map((i) => pole([0, 0.15 + Math.cos(i * 1.047) * 0.13, z + Math.sin(i * 1.047) * 0.13], [0, 0.15 - Math.cos(i * 1.047) * 0.13, z - Math.sin(i * 1.047) * 0.13], 0.004))), iron);
    t.add(together(pole([0, 0.15, -0.2], [0, 0.17, 0], 0.012), pole([0, 0.17, 0], [0, 0.34, -0.08], 0.012), pole([0, 0.17, 0], [0, 0.33, 0.15], 0.012), pole([0, 0.32, -0.07], [0, 0.33, 0.15], 0.012), pole([0, 0.15, -0.2], [0, 0.32, -0.07], 0.01), pole([0, 0.15, 0.2], [0, 0.4, 0.13], 0.012)), blue);
    t.add(together(ellipsoid(0, 0.36, -0.085, 0.03, 0.016, 0.055), capsule([-0.075, 0.4, 0.12], [0.075, 0.4, 0.12], 0.011)), wood);
    t.add(box(0, 0.35, 0.24, 0.055, 0.045, 0.045, 0.008), brass);
    for (let i = 0; i < 12; i++) t.disc({ at: [kit.between(-0.05, 0.05), 0.42 + kit.between(0, 0.03), 0.24 + kit.between(-0.04, 0.04)], faces: [0.2, 0.9, 0.3], r: 0.024, mat: [kit.mat("bloom"), kit.mat("leaf"), white][i % 3] });
    return t;
  };
  const bike = scene.part({ pivot: [-1.95, 0.02, 0.62], axis: [0, 0, 1], near: { reach: 0.4, at: [-1.95, 0.35, 0.65], turn: 0.08 } });
  scene.put(bicycle(), [-1.95, 0.02, 0.62], { yaw: 1.35, size: 1.25, part: bike });
  scene.put(kit.lampPost(1.05, { post: "iron" }), [1.4, 0.02, 1.12]);
  scene.put(kit.tree(1.35, 0.52, { mat: "leaf", with: "grass" }), [-1.55, 0.02, 1.02]);
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x + 1.55, z - 1.02) - 0.2) - 0.02, Math.abs(y - 0.03) - 0.02), [-1.55, 0.03, 1.02], 0.25), iron);
  const dog = scene.part({ pivot: [1.2, 0.02, 0.55], axis: [0, 1, 0], swing: 0.06, beats: 5 });
  scene.put(beast(kit, { coat: "ginger", long: 0.12, wide: 0.055, deep: 0.055, legs: 0.09, neck: [0.02, 0.075], head: 0.055, snout: "white", tail: "bushy", thick: 0.019, ears: "side" }), [1.2, 0.02, 0.55], { yaw: 0.7, size: 1.2, part: dog, looks: 1 });
  const drive = scene.part({ pivot: [0, 0, 0] });
  const car = new Thing()
    .add(together(box(0, 0.17, 0, 0.19, 0.085, 0.42, 0.06), box(0, 0.31, -0.04, 0.155, 0.1, 0.23, 0.07)), (x, y, z) => (y > 0.265 && y < 0.375 && (Math.abs(z + 0.04) < 0.17 || Math.abs(x) < 0.12) ? { mat: pane, tone: 0.8 } : { mat: kit.mat("car", { surface: "light", gain: 0.92, grain: 0.04 }), tone: 1 }))
    .add(together(...[-0.25, 0.25].flatMap((z) => [-0.17, 0.17].map((x) => upright(x, 0.085, z, 0.085, 0.03)))), (_x, y, z) => (Math.min(flat(y - 0.085, z - 0.25), flat(y - 0.085, z + 0.25)) < 0.04 ? white : kit.mat("black")))
    .add(together(sphere(-0.12, 0.19, 0.42, 0.028), sphere(0.12, 0.19, 0.42, 0.028)), white, { shadow: false })
    .add(box(0, 0.12, 0.43, 0.17, 0.02, 0.015, 0.006), kit.mat("metal"));
  scene.put(car, [2.1, -0.05, -0.75], { part: drive });
  scene.put(kit.sign(0.5, 0.16), [-0.95, 0.02, 1.02], { yaw: 0.3 });
  for (const [x, z] of [[X + 0.42, Z + D + 0.13], [X - 0.13, Z + D + 0.13]]) scene.put(new Thing().add(cylinder(0, 0.09, 0, 0.1, 0.09, 0.02), clay).with(kit.bush(0.14, "leaf", { dots: "bloom", dotCount: 12 }), [0, 0.15, 0]), [x, 0.02, z]);
  const birds = [[1.05, 1.18], [0.1, 1.24], [0.9, 1.26]].map(([x, z], i) => {
    const part = scene.part({ pivot: [x, 0, z], axis: [1, 0, 0], swing: i % 2 ? 0.18 : 0.1, beats: 9 + i * 2, start: i * 0.3, near: { reach: 0.42, move: [i === 1 ? -0.12 : 0.12, 0.07, -0.08], stays: 0.4 + i * 0.3 } });
    scene.put(kit.bird("metal", "roof", "brass"), [x, 0.02, z], { yaw: i * 2 - 1, size: 0.62, part });
    return part;
  });

  // ── a show in the street, a cat on the roof, a neighbour ──
  const J: Vec3 = [1.58, -0.05, 1.72];
  scene.put(person(kit, { coat: "cloth", legs: "black", hat: "cap", hatMat: "cloth", wave: true }), J, { yaw: 0.35, size: 1.15, looks: 0.6 });
  const balls = scene.part({ pivot: [J[0], J[1] + 0.8, J[2] + 0.08], axis: [0.35, 0, 1], turns: 8 });
  [red, brass, blue, white, green].forEach((mat, i) => scene.add(sphere(J[0] + Math.sin(i * 1.2566) * 0.2, J[1] + 0.8 + Math.cos(i * 1.2566) * 0.25, J[2] + 0.08 - 0.07 * Math.sin(i * 1.2566), 0.056), mat, { part: balls }));
  const A: Vec3 = [-0.5, -0.05, 1.68];
  const player = scene.part({ pivot: A, axis: [0, 0, 1] });
  scene.put(person(kit, { coat: "pine", legs: "dark", hat: "cap", hatMat: "dark" }), A, { yaw: 0.45, size: 1.15, part: player });
  const bellows = scene.part({ pivot: [A[0] + 0.05, A[1] + 0.26, A[2] + 0.1], axis: [0, 0, 1] });
  scene.put(new Thing().add(box(0, 0, 0, 0.13, 0.085, 0.045, 0.01), (x) => (Math.abs(x) > 0.095 ? { mat: red, tone: 1.1 } : { mat: white, tone: fract(x / 0.032) < 0.4 ? 0.6 : 1 })), [A[0] + 0.05, A[1] + 0.26, A[2] + 0.1], { yaw: 0.45, part: bellows });
  const notes = scene.burst({ at: [A[0] + 0.05, A[1] + 0.5, A[2] + 0.1], count: 26, mat: [kit.mat("black"), kit.mat("black"), red], r: 0.032, speed: 0.55, gravity: -0.35, seconds: 3, spread: 0.9, wide: 0.12 });
  const ridge: Vec3 = [-1.8, 3.12, -0.1];
  const prowler = scene.part({ pivot: ridge });
  scene.put(beast(kit, { coat: "black", long: 0.12, wide: 0.045, deep: 0.05, legs: 0.08, neck: [0.01, 0.055], head: 0.055, ears: "up", tail: "bushy", thick: 0.015 }), ridge, { yaw: Math.PI / 2, size: 1.25, part: prowler, looks: 0.5 });
  const window: Vec3 = [X + 0.35, 1.25, Z + D - 0.22];
  const neighbour = scene.part({ pivot: window, axis: [0, 0, 1], shown: [0, 0, 0.36], near: { reach: 0.4, at: [window[0], window[1] + 0.2, Z + D], move: [0, 0, 0.17], stays: 1.2 } });
  scene.put(person(kit, { coat: "bloom", legs: "bloom", hat: "none", sits: true, wave: true }), window, { size: 1.15, part: neighbour, looks: 0.8 });

  const petals = scene.burst({ at: [X - 0.2, 1.3, Z + D + 0.12], count: 90, mat: [kit.mat("bloom"), white, red], r: 0.028, speed: 0.6, gravity: 0.75, seconds: 2.6, spread: 1.3, wide: 0.55, way: [0, 0.5, 1] });
  const puff = scene.burst({ at: [2.1, 0.06, -1.22], count: 34, mat: kit.mat("smoke"), r: 0.055, speed: 0.6, gravity: -0.2, seconds: 1.6, spread: 0.5, way: [0, 0.3, -1], wide: 0.03 });
  // ── a swallow ──
  const swift = kit.mat("swallow", { surface: "water", gain: 0.6, glow: 0.12, grain: 0.04 });
  flies(scene, birdOf(kit, { coat: swift, belly: white, tail: "fork", broad: 0.68, span: 0.95 }), [1.75, 2.6, 1.0], { yaw: -1.2, size: 0.85, flaps: 0.7, beats: 36, from: [-2.2, 0.6, 2.0], to: [2.3, 3.2, 2.05], speed: 3.2, strolls: 5 });

  scene.spot("Throw the juggling balls high", [J[0], J[1] + 0.75, J[2]], 0.34, act.hop(balls, 1.5, 0.6), act.spin(balls, 3, 3));
  scene.spot("Play the accordion", [A[0], A[1] + 0.3, A[2]], 0.32, act.swing(bellows, 3.4, { turn: 0.3 }), act.swing(player, 3.4, { turn: 0.08 }), act.burst(notes), act.burst(notes, 1.9));
  scene.spot("Send the cat along the roof", [ridge[0], ridge[1] + 0.12, ridge[2]], 0.3, ...roundTrip(prowler, 9, [1.6, 0, 0]));
  scene.spot("Call the neighbour to the window", [window[0], window[1] + 0.2, Z + D], 0.24, act.go(neighbour, 5, { move: [0, 0, 0.36] }), act.swing(neighbour, 2, { turn: 0.18, after: 1.7 }), act.burst(petals, 1.9));
  scene.spot("Roll up the awnings", [X - 0.62, 0.85, Z + D + 0.25], 0.42, act.flip(awnings, 1.4, { turn: -0.95 }));
  scene.spot("Drive the car round", [2.1, 0.2, -0.72], 0.45, act.burst(puff), act.go(drive, 6, { move: [0, 0, 2.1], after: 0.15 }));
  scene.spot("Startle the birds", [0.98, 0.12, 1.22], 0.3, ...birds.map((part, i) => act.go(part, 4.5, { move: [0.5 - i * 0.6, 2.4 + i * 0.3, -0.6], after: i * 0.08 })));
  scene.spot("Shake the window boxes", [X - 0.6, 1.3, Z + D + 0.15], 0.45, act.burst(petals));
  scene.spot("Ring the bicycle bell", [-1.95, 0.35, 0.65], 0.32, act.swing(bike, 0.9, { turn: 0.16 }), act.hop(dog, 0.6, 0.16, { after: 0.25 }));
  return scene;
}
