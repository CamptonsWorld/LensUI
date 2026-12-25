import { beast, comes, person, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, uneven, type Vec3 } from "../shapes";

export function holidayMarket(): Scene {
  const scene = new Scene("holiday-market", "Holiday market", { rock: "#7F86A2", grass: "#4E8A6A", wall: "#F2E3C9", roof: "#B9483E", wood: "#8C5A3E", water: "#6CB7E0", light: "#FFC861", pine: "#2A6B55", cloth: "#D93C48", bloom: "#F29AAE", metal: "#9AA6BE", snow: "#F6FAFF" });
  scene.about = "A great tree on a snowy square, wooden stalls, and a toy train that goes round and round.";
  scene.words = "christmas xmas winter santa ice skating singing town";
  scene.view = { yaw: 0.4, pitch: 0.34, distance: 17, target: [0, 1.05, 0] };
  scene.sky = skyLike("soft-lagoon", { stops: ["#0B1236", "#1B2A63", "#3C4C93", "#7E7CB8", "#E2C6D6"], brightness: 0.82 });
  const kit = new Kit(scene, 439);
  const [snow, wood, red, white, gold, iron, pine] = [kit.mat("snow"), kit.mat("wood"), kit.mat("cloth"), kit.mat("white"), kit.mat("brass"), kit.mat("iron"), kit.mat("pine", { gain: 1.1 })];

  // ── a square of stones, swept in the middle ──
  const { ground, edge } = kit.island({
    r: 2.9,
    seed: 41,
    deep: 1.25,
    uneven: 0.5,
    top: "snow",
    skin: "snow",
    hill: (x, z) => 0.1 * Math.max(0, flat(x, z) - 2.0),
    paint: (x, z) => {
      const r = flat(x, z - 0.1);
      const swept = r < 2.05 + 0.16 * noise(x * 2.4, 1, z * 2.4) && r > 0.95;
      if (!swept) return { mat: snow, tone: 0.92 + 0.08 * noise(x * 3, 0, z * 3) };
      const row = Math.floor(r / 0.15);
      const u = (Math.atan2(z - 0.1, x) * r) / 0.17 + (row & 1) * 0.5;
      if (noise(x * 4, 3, z * 4) > 0.42) return { mat: snow, tone: 0.86 };
      return { mat: kit.mat("rock"), tone: fract(r / 0.15) < 0.14 || fract(u) < 0.12 ? 0.62 : 0.86 + 0.24 * shadeOf(Math.floor(u), row) };
    },
  });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  // ── the tree ──
  const T: Vec3 = here(0, 0.1);
  const tree = scene.part({ pivot: T, axis: [0, 0, 1] });
  const tiers = 6;
  const wide = (k: number) => 0.92 * (1 - k / (tiers + 0.6));
  const big = new Thing().add(pole([0, -0.05, 0], [0, 0.5, 0], 0.1, 0.09), wood);
  for (let k = 0; k < tiers; k++) {
    const y = 0.52 + k * 0.36;
    const c = cone(0, y + 0.16, 0, wide(k), wide(k) * 0.24, 0.29);
    big.add(shape((x, Y, z) => (c.dist(x, Y, z) + 0.05 * Math.sin(Math.atan2(z, x) * 13 + k * 2) + 0.05 * noise(x * 9, Y * 9, z * 9)) * 0.7, c.centre, c.reach + 0.12), (x, Y, z, _nx, ny) => (ny > 0.4 && noise(x * 6, Y * 4, z * 6) > 0.2 ? { mat: snow, tone: 0.9 } : { mat: pine, tone: 0.76 + 0.5 * clamp((Y - y + 0.13) / 0.58, 0, 1) }));
  }
  // Baubles and lights along a line that winds up.
  const bulbs = [kit.mat("bulb gold", { surface: "light", gain: 1, glow: 1, group: 0, soft: true }), kit.mat("bulb red", { surface: "cloth", gain: 1.2, glow: 0.9, group: 0, soft: true }), kit.mat("bulb blue", { surface: "water", gain: 1.2, glow: 0.9, group: 0, soft: true })];
  for (let i = 0; i < 150; i++) {
    const u = i / 150;
    const a = u * 6.2832 * 6.4;
    const y = 0.42 + u * 2.15;
    const r = 0.94 * (1 - u) ** 0.9 + 0.07;
    big.disc({ at: [Math.sin(a) * r, y, Math.cos(a) * r], faces: [Math.sin(a), 0.25, Math.cos(a)], r: 0.036, mat: bulbs[i % 3], light: [1, 1, 1, 0] });
  }
  for (let i = 0; i < 46; i++) {
    const u = (i + 0.5) / 46;
    const a = i * 2.39996;
    const r = 0.9 * (1 - u) ** 0.9 + 0.05;
    big.add(sphere(Math.sin(a) * r, 0.44 + u * 2.0, Math.cos(a) * r, 0.052 - 0.014 * u), [red, gold, kit.mat("bloom"), kit.mat("water"), white][i % 5], { shadow: false });
  }
  scene.put(big, T, { part: tree });
  const star = shape((x, y, z) => { const a = Math.atan2(x, y); const r = flat(x, y); const spike = 0.085 + 0.115 * Math.abs(((((a / 6.2832) * 5) % 1) + 1.5) % 1 - 0.5) * 2; return Math.max(r - spike, Math.abs(z) - 0.05 * (1 - r / 0.24)) * 0.7; }, [0, 0, 0], 0.24);
  const starPart = scene.part({ pivot: [T[0], T[1] + 2.88, T[2]], turns: 2 });
  scene.put(new Thing().add(star, kit.mat("star", { surface: "light", gain: 1, glow: 0.95, group: 0 }), { shadow: false }).lamp([0, 0, 0.18], { reach: 1.1, power: 1.1, halo: 0.75 }), [T[0], T[1] + 2.88, T[2]], { part: starPart });
  for (const [x, y, z] of [[0.75, 0.75, 0.85], [-0.85, 0.7, 0.7], [0.35, 1.6, 0.75], [-0.35, 1.9, 0.55], [1.05, 0.7, -0.3]]) scene.lamp([T[0] + x, T[1] + y, T[2] + z], { reach: 0.85, power: 0.75 });
  // Presents below it.
  for (let i = 0; i < 11; i++) {
    const a = i * 0.571 + 0.3;
    const [w, h] = [0.07 + 0.05 * shadeOf(i, 1), 0.06 + 0.05 * shadeOf(i, 2)];
    const at = here(Math.sin(a) * 0.62, 0.1 + Math.cos(a) * 0.62);
    const [paper, band] = [[red, gold], [kit.mat("water"), white], [pine, red], [white, red], [gold, kit.mat("water")]][i % 5];
    scene.put(new Thing().add(box(0, h, 0, w, h, w, 0.008), (x, _y, z, nx, _ny, nz) => ((Math.abs(x) < 0.018 && Math.abs(nx) < 0.5) || (Math.abs(z) < 0.018 && Math.abs(nz) < 0.5) ? band : paper)).add(together(ellipsoid(-0.03, h * 2 + 0.02, 0, 0.035, 0.022, 0.016), ellipsoid(0.03, h * 2 + 0.02, 0, 0.035, 0.022, 0.016)), band), at, { yaw: a });
  }

  // ── the toy train on its ring of rails ──
  const R = 1.0;
  const ride = scene.part({ pivot: [T[0], 0, T[2]], turns: -3 });
  const rail = kit.mat("metal");
  const Y = 0.055 + T[1];
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.abs(flat(x - T[0], z - T[2]) - R) - 0.045) - 0.014, Math.abs(y - Y) - 0.018), [T[0], Y, T[2]], R + 0.08), rail);
  for (let i = 0; i < 44; i++) { const a = i * 0.1428; scene.put(new Thing().add(box(0, 0, 0, 0.095, 0.014, 0.022), wood), [T[0] + Math.sin(a) * R, Y - 0.025, T[2] + Math.cos(a) * R], { yaw: a }); }
  const car = (mat: number, kind: "engine" | "open" | "closed"): Thing => {
    const t = new Thing().add(together(...[-0.07, 0.07].flatMap((z) => [-0.055, 0.055].map((x) => upright(x, 0.035, z, 0.035, 0.012)))), iron);
    if (kind === "engine") return t.add(together(capsule([0, 0.105, -0.02], [0, 0.105, 0.1], 0.048), box(0, 0.13, -0.075, 0.058, 0.085, 0.045, 0.01)), mat).add(together(pole([0, 0.14, 0.085], [0, 0.215, 0.085], 0.014, 0.024), box(0, 0.22, -0.075, 0.07, 0.012, 0.058, 0.004)), iron).add(sphere(0, 0.11, 0.155, 0.02), kit.mat("glow"), { shadow: false });
    t.add(box(0, 0.09, 0, 0.06, 0.035, 0.11, 0.008), mat);
    if (kind === "open") return t.add(together(sphere(-0.02, 0.14, 0.05, 0.036), box(0.02, 0.14, -0.04, 0.035, 0.032, 0.035)), gold);
    return t.add(box(0, 0.15, 0, 0.056, 0.05, 0.1, 0.02), white);
  };
  (["engine", "open", "closed", "open"] as const).forEach((kind, i) => {
    const a = 0.75 + i * 0.27;
    scene.put(car([red, pine, kit.mat("water"), red][i], kind), [T[0] + Math.sin(a) * R, Y + 0.005, T[2] + Math.cos(a) * R], { yaw: a - Math.PI / 2, part: ride, size: 1.1 });
  });

  // ── stalls all round, each with something else on its counter ──
  const stall = (stripe: number, goods: (i: number) => [number, number], roof: number): Thing => {
    const t = new Thing()
      .add(box(0, 0.17, 0.16, 0.42, 0.17, 0.07, 0.01), (x) => ({ mat: wood, tone: fract(x / 0.09) < 0.13 ? 0.68 : 1.05 }))
      .add(box(0, 0.42, -0.2, 0.42, 0.42, 0.03, 0.01), { mat: wood, tone: 0.8 })
      .add(together(...[-0.4, 0.4].map((x) => box(x, 0.42, 0.18, 0.024, 0.42, 0.024))), wood)
      .add(shape((x, y, z) => Math.max(Math.abs(z) * 0.72 + (y - 1.14) * 0.7, Math.abs(x) - 0.52, 0.8 - y) * 0.9, [0, 0.98, 0], 0.72), (x, _y, _z, nx) => (Math.abs(nx) > 0.6 ? wood : { mat: roof, tone: fract(x / 0.11) < 0.14 ? 0.7 : 1 }))
      .add(uneven(shape((x, y, z) => Math.max(Math.abs(z) * 0.72 + (y - 1.2) * 0.7, Math.abs(x) - 0.48, 0.92 - y), [0, 1.03, 0], 0.62), 0.05, 5, 3), { mat: snow, tone: 0.95 })
      .add(shape((x, y, z) => Math.max(Math.abs(y - 0.76 - 0.022 * Math.cos(x * 42)) - 0.055, Math.abs(x) - 0.47, Math.abs(z - 0.42) - 0.022), [0, 0.76, 0.42], 0.5), (x) => (fract(x / 0.15) < 0.5 ? stripe : white))
      .add(sphere(0, 0.68, 0.06, 0.042), kit.mat("lit"), { shadow: false })
      .lamp([0, 0.62, 0.28], { reach: 0.95, power: 1.3, halo: 0.3 });
    for (let i = 0; i < 12; i++) { const [mat, r] = goods(i); t.add(sphere(-0.34 + (i % 6) * 0.136, 0.35 + r + Math.floor(i / 6) * 0.05, 0.19 - Math.floor(i / 6) * 0.07, r), mat); }
    return t;
  };
  const stalls: [number, number, Thing][] = [
    [-1.95, -0.65, stall(red, (i) => [[red, gold, kit.mat("water")][i % 3], 0.04], kit.mat("roof"))],
    [1.72, -1.15, stall(pine, (i) => [i % 2 ? wood : kit.mat("ginger"), 0.036], pine)],
    [-0.75, -1.85, stall(kit.mat("water"), (i) => [i % 2 ? white : kit.mat("bloom"), 0.038], kit.mat("roof"))],
  ];
  for (const [x, z, t] of stalls) scene.put(t, here(x, z), { yaw: Math.atan2(-x * 0.55 + 0.6, -z + 1.2) });
  // Hot drinks, with steam.
  scene.put(kit.steam(26, 0.06), here(1.62, -0.92, 0.5));

  // ── people, a snowman, a sled, lamps ──
  for (const [x, z, yaw, coat, hat, size] of [[-1.35, 0.75, 1.6, "cloth", "hood", 1.05], [-1.2, 0.95, 1.9, "water", "hood", 0.75], [1.2, -0.45, 2.6, "pine", "cap", 1.1], [1.55, 0.75, -1.4, "bloom", "hood", 1.05], [-1.55, -0.15, 3.6, "brass", "cap", 1.1], [0.82, 1.9, 2.6, "leaf", "hood", 0.8]] as const) scene.put(person(kit, { coat, legs: "iron", hat, hatMat: coat, wave: size < 0.9 }), here(x, z), { yaw, size, looks: 0.9 });
  const M: Vec3 = here(1.55, 1.75);
  const man = scene.part({ pivot: M, axis: [0, 0, 1] });
  scene.put(
    new Thing()
      .add(together(sphere(0, 0.15, 0, 0.17), sphere(0, 0.38, 0, 0.125), sphere(0, 0.56, 0, 0.092)), snow)
      .add(together(cylinder(0, 0.64, 0, 0.1, 0.012), cylinder(0, 0.7, 0, 0.066, 0.06)), kit.mat("black"))
      .add(together(shape((x, y, z) => flat(flat(x, z) - 0.09, y - 0.47) - 0.028, [0, 0.47, 0], 0.13), capsule([0.06, 0.45, 0.09], [0.08, 0.3, 0.13], 0.024)), red)
      .add(capsule([0, 0.555, 0.08], [0, 0.55, 0.17], 0.016), kit.mat("carrot", { surface: "light", gain: 0.8 }))
      .add(together(sphere(-0.032, 0.585, 0.085, 0.014), sphere(0.032, 0.585, 0.085, 0.014), sphere(0, 0.4, 0.122, 0.015), sphere(0, 0.33, 0.12, 0.015)), kit.mat("black"), { shadow: false })
      .add(together(pole([0.1, 0.4, 0], [0.3, 0.55, 0.03], 0.012), pole([-0.1, 0.4, 0], [-0.3, 0.5, 0.03], 0.012)), kit.mat("dark")),
    M,
    { yaw: 0.35, part: man, looks: 0.6 }
  );
  for (const [x, z] of [[-2.05, 1.15], [2.2, 0.55], [0.55, -2.2]]) scene.put(kit.lampPost(0.9, { post: "iron" }), here(x, z));
  for (const [x, z, h] of [[-2.35, 0.35, 0.95], [2.35, -0.35, 1.1], [0.1, -2.45, 1.0], [-1.65, -1.75, 1.15]]) if (flat(x, z) < edge(x, z) - 0.15) scene.put(kit.pine(h, h * 0.36, { snow: 0.5 }), here(x, z));
  const reindeer = scene.part({ pivot: here(-1.5, 1.75), axis: [0, 1, 0], swing: 0.06, beats: 3 });
  scene.put(beast(kit, { coat: "wood", long: 0.17, wide: 0.07, deep: 0.075, legs: 0.19, neck: [0.05, 0.15], head: 0.06, snout: "cloth", tail: "short", thick: 0.02, ears: "side" }).add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.025, 0.48, 0.16], [s * 0.1, 0.62, 0.13], 0.01), capsule([s * 0.075, 0.57, 0.14], [s * 0.05, 0.65, 0.16], 0.008), capsule([s * 0.09, 0.6, 0.135], [s * 0.15, 0.64, 0.15], 0.008)])), kit.mat("trim")), here(-1.5, 1.75), { yaw: 0.9, size: 1.15, part: reindeer, looks: 0.6 });
  kit.falling(300, [2.7, 2.7], ground, ["white"], { r: 0.022, height: 4.4, inside: (x, z) => flat(x, z) < 2.75 });

  // ── a skater, carol singers, a large present, a sleigh ──
  const rink: Vec3 = [-0.02, 0.04, 2.06];
  scene.add(shape((x, y, z) => Math.max(flat((x - rink[0]) / 1.2, z - rink[2]) - 0.42, Math.abs(y - rink[1]) - 0.02) * 0.8, rink, 0.56), (x, _y, z) => ({ mat: kit.mat("ice"), tone: noise(x * 9, 1, z * 3) > 0.35 ? 1.25 : 1 }));
  const skater = scene.part({ pivot: rink, move: [0.26, 0, 0.08], beats: 3 });
  scene.put(person(kit, { coat: "bloom", legs: "white", hat: "hood", hatMat: "white", wave: true }), [rink[0], rink[1] + 0.02, rink[2]], { yaw: 0.6, size: 1.05, part: skater });
  const choir = [[1.86, 1.34, "cloth"], [2.1, 1.1, "leaf"], [2.28, 0.84, "brass"]] as const;
  const singers = choir.map(([x, z, coat], i) => {
    const part = scene.part({ pivot: here(x, z), axis: [0, 0, 1], swing: 0.05, beats: 4, start: i * 0.2 });
    scene.put(person(kit, { coat, legs: "iron", hat: i === 1 ? "hood" : "cap", hatMat: "cloth" }).add(box(0, 0.24, 0.1, 0.05, 0.035, 0.008), white), here(x, z), { yaw: 0.35 - i * 0.1, part, looks: 0.7 });
    return part;
  });
  const song = scene.burst({ at: here(2.05, 1.12, 0.5), count: 34, mat: [gold, kit.mat("glow"), red], r: 0.028, speed: 0.55, gravity: -0.32, seconds: 3.2, spread: 0.9, wide: 0.25, light: [1, 1, 0.3, 0] });
  const G: Vec3 = here(-1.02, 1.32);
  const gift = 0.17;
  scene.add(box(G[0], G[1] + gift, G[2], gift, gift, gift, 0.01), (x, _y, z, nx, ny, nz) => (ny > 0.6 ? kit.mat("black") : (Math.abs(x - G[0]) < 0.034 && Math.abs(nx) < 0.5) || (Math.abs(z - G[2]) < 0.034 && Math.abs(nz) < 0.5) ? gold : { mat: red, tone: 1.1 }));
  const lid = scene.part({ pivot: [G[0], G[1] + gift * 2 + 0.02, G[2] - gift], axis: [1, 0, 0], near: { reach: 0.4, at: [G[0], G[1] + 0.3, G[2]], turn: -0.75, stays: 1 } });
  scene.add(box(G[0], G[1] + gift * 2 + 0.025, G[2], gift + 0.022, 0.03, gift + 0.022, 0.008), (x, _y, z) => (Math.abs(x - G[0]) < 0.034 || Math.abs(z - G[2]) < 0.034 ? gold : { mat: red, tone: 1.1 }), { part: lid });
  scene.add(together(ellipsoid(G[0] - 0.05, G[1] + gift * 2 + 0.09, G[2], 0.055, 0.04, 0.026), ellipsoid(G[0] + 0.05, G[1] + gift * 2 + 0.09, G[2], 0.055, 0.04, 0.026)), gold, { part: lid });
  const toy = scene.part({ pivot: [G[0], G[1] + 0.05, G[2]], axis: [0, 0, 1], shown: [0, 0.42, 0], near: { reach: 0.4, at: [G[0], G[1] + 0.3, G[2]], move: [0, 0.2, 0], stays: 0.9 } });
  const plush = kit.mat("ginger", { surface: "wood", gain: 1.5, glow: 0.2 });
  scene.put(
    new Thing()
      .add(together(ellipsoid(0, 0.09, 0, 0.078, 0.09, 0.066), sphere(0, 0.215, 0.005, 0.066), sphere(-0.05, 0.275, 0, 0.026), sphere(0.05, 0.275, 0, 0.026), capsule([-0.07, 0.13, 0.01], [-0.12, 0.2, 0.03], 0.024), capsule([0.07, 0.13, 0.01], [0.12, 0.2, 0.03], 0.024)), plush)
      .add(ellipsoid(0, 0.2, 0.06, 0.028, 0.022, 0.018), kit.mat("trim"))
      .add(together(sphere(-0.024, 0.232, 0.062, 0.01), sphere(0.024, 0.232, 0.062, 0.01), sphere(0, 0.208, 0.078, 0.01)), kit.mat("black"), { shadow: false }),
    [G[0], G[1] + 0.03, G[2]],
    { yaw: 0.3, size: 1.05, part: toy }
  );
  // ── a gingerbread man who got away from his stall ──
  const icing = kit.mat("icing", { surface: "snow", gain: 1.05, glow: 0.5, grain: 0 });
  const dough = melted(0.02, sphere(0, 0.35, 0, 0.088), capsule([0, 0.25, 0], [0, 0.17, 0], 0.072), capsule([-0.04, 0.25, 0], [-0.17, 0.29, 0], 0.036), capsule([0.04, 0.25, 0], [0.16, 0.2, 0], 0.036), capsule([-0.03, 0.14, 0], [-0.075, 0.036, 0], 0.038), capsule([0.03, 0.14, 0], [0.075, 0.036, 0], 0.038));
  const biscuit = new Thing().add({ ...dough, dist: (x, y, z) => Math.max(dough.dist(x, y, 0), Math.abs(z) - 0.034) }, { mat: plush, tone: 1.05 });
  const iced = (x: number, y: number, mat: number, r = 0.0135) => biscuit.disc({ at: [x, y, 0.037], faces: [0, 0.1, 1], r, mat });
  for (const x of [-0.034, 0.034]) iced(x, 0.37, kit.mat("black"), 0.0165);
  for (let k = -3; k <= 3; k++) iced(k * 0.0125, 0.318 + 0.0022 * k * k, icing);
  for (const y of [0.245, 0.195, 0.145]) for (const x of [-0.007, 0.007]) iced(x, y, red, 0.0165);
  for (const [x, y, u, v] of [[-0.135, 0.28, 0.2, 0.98], [0.128, 0.215, -0.3, 0.95], [-0.063, 0.068, 0.93, 0.37], [0.063, 0.068, 0.93, -0.37]]) for (let k = -2; k <= 2; k++) iced(x + u * k * 0.013, y + v * k * 0.013, icing);
  comes(scene, biscuit, here(0.35, 2.52), { yaw: 0.4, size: 1.15, turns: false, waddles: [0.24, 0.3], from: here(-1.35, 2.42), to: here(1.45, 2.42), speed: 1.5, strolls: 7 });

  const confetti = scene.burst({ at: [G[0], G[1] + 0.4, G[2]], count: 120, mat: [red, gold, kit.mat("water"), white, pine], r: 0.022, speed: 1.6, gravity: 1.7, seconds: 2.2, spread: 0.65, wide: 0.1 });
  const turn = 2.85;
  const depot: Vec3 = [T[0] + Math.sin(turn) * 1.92, 0.1, T[2] + Math.cos(turn) * 1.92];
  const sleigh = scene.part({ pivot: [T[0], depot[1], T[2]], shown: [0, 0.6, 0] });
  const deer = beast(kit, { coat: "wood", long: 0.15, wide: 0.06, deep: 0.065, legs: 0.15, neck: [0.05, 0.12], head: 0.055, snout: "cloth", tail: "short", thick: 0.018, ears: "side", paint: () => ({ mat: wood, tone: 1.3 }) });
  scene.put(
    new Thing()
      .add(melted(0.04, box(0, 0.16, -0.28, 0.1, 0.05, 0.19, 0.03), box(0, 0.26, -0.45, 0.1, 0.12, 0.03, 0.03), box(0, 0.21, -0.1, 0.09, 0.07, 0.025, 0.03)), (_x, y) => (y > 0.33 ? gold : { mat: red, tone: 1.15 }))
      .add(together(...[-0.09, 0.09].flatMap((x) => [capsule([x, 0.03, -0.5], [x, 0.03, -0.06], 0.014), capsule([x, 0.03, -0.06], [x, 0.12, 0.02], 0.014), pole([x, 0.03, -0.4], [x, 0.12, -0.4], 0.011), pole([x, 0.03, -0.16], [x, 0.12, -0.16], 0.011)])), gold)
      .add(uneven(ellipsoid(0, 0.3, -0.37, 0.1, 0.12, 0.09), 0.02, 9, 4), kit.mat("trim"))
      .with(person(kit, { coat: "cloth", legs: "cloth", hat: "hood", hatMat: "cloth", sits: true }).add(ellipsoid(0, 0.205, 0.045, 0.04, 0.045, 0.03), white), [0, 0.19, -0.2], 0, 1.05)
      .with(deer, [0, 0, 0.3], 0)
      .with(deer, [0, 0, 0.78], 0)
      .add(together(pole([-0.05, 0.2, -0.08], [-0.05, 0.22, 0.75], 0.009), pole([0.05, 0.2, -0.08], [0.05, 0.22, 0.75], 0.009)), red),
    depot,
    { yaw: turn + Math.PI / 2, part: sleigh }
  );

  const fluff = scene.burst({ at: [T[0], T[1] + 1.7, T[2]], count: 210, mat: [snow, white], r: 0.036, speed: 0.95, gravity: 1.2, seconds: 2.4, spread: 1.5, wide: 0.42, up: 0.35 });
  const spark = scene.burst({ at: [T[0], T[1] + 2.88, T[2]], count: 110, mat: [bulbs[0], kit.mat("glow")], r: 0.024, speed: 1.0, gravity: 0.6, seconds: 1.8, ball: true, wide: 0.05, light: [1, 1, 1, 0] });
  const puff = scene.burst({ at: [M[0], M[1] + 0.5, M[2]], count: 60, mat: snow, r: 0.034, speed: 1.0, gravity: 2.2, seconds: 1.2, spread: 1.0, wide: 0.12 });
  scene.spot("Send the sleigh across the sky", [depot[0], depot[1] + 0.25, depot[2]], 0.5, act.spin(sleigh, 8.5, 1, { move: [0, 1.25, 0] }), act.go(sleigh, 8.5, { move: [0, 1.05, 0] }));
  scene.spot("Make the skater twirl", [rink[0], rink[1] + 0.25, rink[2]], 0.34, act.spin(skater, 2.6, 6, { move: [0, 0.05, 0] }));
  scene.spot("Start a carol", here(2.08, 1.1, 0.25), 0.36, act.burst(song), act.burst(song, 2), ...singers.flatMap((part, i) => [act.hop(part, 0.5, 0.07, { after: i * 0.25 }), act.hop(part, 0.5, 0.07, { after: 1.2 + i * 0.25 }), act.hop(part, 0.5, 0.07, { after: 2.4 + i * 0.25 })]));
  scene.spot("Open the big present", [G[0], G[1] + 0.25, G[2]], 0.34, act.go(lid, 4.4, { turn: -2 }), act.go(toy, 3.6, { move: [0, 0.4, 0], after: 0.35 }), act.swing(toy, 2.4, { turn: 0.25, after: 1.4 }), act.burst(confetti, 0.7));
  scene.spot("Shake the snow off the tree", [T[0], T[1] + 1.25, T[2] + 0.3], 0.62, act.swing(tree, 1.3, { turn: 0.05 }), act.burst(fluff, 0.1));
  scene.spot("Tap the star", [T[0], T[1] + 2.88, T[2]], 0.32, act.burst(spark), act.lamps(0));
  scene.spot("Send the train round", [T[0] + 0.72, Y + 0.12, T[2] + 0.72], 0.42, act.spin(ride, 7, -3));
  scene.spot("Greet the snowman", [M[0], M[1] + 0.4, M[2]], 0.34, act.hop(man, 0.8, 0.28, { turn: 0.2 }), act.burst(puff, 0.7));
  scene.spot("Pat the reindeer", here(-1.45, 1.8, 0.4), 0.34, act.hop(reindeer, 0.7, 0.16));
  return scene;
}
