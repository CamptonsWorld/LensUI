import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function riceTerraces(): Scene {
  const scene = new Scene("rice-terraces", "Rice terraces", { rock: "#7D8C7A", grass: "#7DBB4A", wall: "#F1E0B8", roof: "#C9A25A", wood: "#8E6240", water: "#7CC6CF", light: "#FFD98A", pine: "#2F7A58", cloth: "#DE4B3C", bloom: "#FFC04A", metal: "#8A8FA0", snow: "#FBF7EA" });
  scene.about = "Steps of still water in the morning, an ox, a kite, and a gate that lets the water down.";
  scene.words = "asia bali vietnam china farm fields paddy buffalo hills green";
  scene.view = { yaw: 0.38, pitch: 0.42, distance: 17.6, target: [0, 0.66, 0] };
  scene.light = "day";
  scene.sky = skyLike("soft-ink-drift", { loop: 40, stops: ["#8FBFC4", "#A9CFC8", "#C6DECB", "#E2E9CE", "#F6F0DA"] });
  const kit = new Kit(scene, 606);
  const [grass, soil, wood, dark, straw, white, red, black, stone, gold] = [kit.mat("grass", { gain: 1.25 }), kit.mat("soil", { gain: 0.95 }), kit.mat("wood"), kit.mat("dark"), kit.mat("roof"), kit.mat("white"), kit.mat("cloth"), kit.mat("black"), kit.mat("stone", { gain: 1.4 }), kit.mat("brass")];
  const [W, D, UP] = [2.35, 1.72, 0.29];

  // ── a hillside cut into steps. `rises` counts them: 0 in front, 4 at the back ──
  const rises = (x: number, z: number) => (1.55 - z) / 0.74 - 0.5 * Math.sin(x * 1.25 + 0.7) + 0.2 * noise(x * 1.1, 4, z * 1.1) + 0.5;
  const LEVELS = 5;
  /** How far inside step `k` a place is: below 0 in it, and about as far as it looks. */
  const step = (k: number, x: number, z: number) => (k === 0 ? -9 : (k - rises(x, z)) * 0.64);
  const levelAt = (x: number, z: number) => Math.max(0, Math.min(LEVELS - 1, Math.floor(rises(x, z))));
  const inField = (k: number, x: number, z: number) => Math.max(k === 0 ? Math.max(z - D + 0.1, -9) : step(k, x, z) + 0.1, k < LEVELS - 1 ? -step(k + 1, x, z) + 0.03 : -9, Math.abs(x) - W + 0.08);
  const kinds = ["rice", "water", "rice", "ripe", "meadow"] as const;
  for (let k = 0; k < LEVELS; k++) {
    const y0 = k * UP;
    const last = k === LEVELS - 1;
    scene.add(
      shape((x, y, z) => Math.max(step(k, x, z), Math.abs(x) - W, Math.abs(z) - D, y - y0 - (last || inField(k, x, z) > -0.02 ? 0.055 : 0), k === 0 ? -0.62 - 0.1 * noise(x * 1.6, 0, z * 1.6) - y : y0 - UP - 0.12 - y) * 0.7, [0, y0 - 0.15, 0], 3.1),
      (x, y, z, _nx, ny) => {
        if (ny > 0.5) return !last && inField(k, x, z) < -0.03 ? { mat: soil, tone: 0.8 } : { mat: grass, tone: 0.9 + 0.2 * noise(x * 6, k, z * 6) };
        if (y > y0 - 0.02) return { mat: grass, tone: 0.78 };
        if (Math.abs(x) > W - 0.02 || Math.abs(z) > D - 0.02) return { mat: soil, tone: 0.95 + 0.25 * noise(x * 5, y * 7, z * 5) };
        const row = Math.floor(y / 0.09);
        return { mat: stone, tone: fract(y / 0.09) < 0.16 || fract(x / 0.17 + (row & 1) * 0.5) < 0.1 ? 0.62 : 0.86 + 0.12 * noise(x * 6, y * 6, z * 6) };
      }
    );
    if (last) continue;
    kit.pool((x, z) => inField(k, x, z), y0 + 0.012, [0, 0], 3);
  }
  const top = (x: number, z: number) => levelAt(x, z) * UP + 0.055;
  // Rice in rows; one field is ripe, two are only water yet.
  const [young, ripe] = [kit.mat("young rice", { surface: "grass", gain: 1.5, grain: 0.1 }), kit.mat("ripe rice", { surface: "bloom", gain: 0.98, grain: 0.12 })];
  for (let x = -W + 0.12; x < W - 0.1; x += 0.115)
    for (let z = -D + 0.1; z < D - 0.1; z += 0.115) {
      const px = x + 0.02 * noise(x * 9, 1, z * 9);
      const k = levelAt(px, z);
      const kind = kinds[k];
      if (kind === "water" || kind === "meadow" || inField(k, px, z) > -0.05) continue;
      const tall = kind === "ripe" ? 5 : 3;
      for (let i = 0; i < tall; i++)
        for (const s of [-1, 1]) scene.disc({ at: [px + s * 0.012 * i, k * UP + 0.05 + i * 0.036, z], faces: [s * 0.5, 0.6, 0.6], r: 0.024, mat: kind === "ripe" ? ripe : young, moves: DISC.sway, start: Math.min(1, (i + 1) / 8), tone: 0.78 + i * 0.12 });
    }

  // ── a hut on stilts at the top, with a gong ──
  const H: Vec3 = [-1.3, 4 * UP + 0.04, -1.12];
  const hut = new Thing();
  for (const x of [-0.4, 0.4]) for (const z of [-0.26, 0.26]) hut.add(pole([x, -0.1, z], [x, 0.7, z], 0.028), dark);
  hut.add(box(0, 0.2, 0, 0.5, 0.025, 0.36, 0.008), (x) => ({ mat: wood, tone: fract(x / 0.1) < 0.12 ? 0.65 : 1.1 }));
  hut.add(box(-0.12, 0.44, -0.06, 0.28, 0.24, 0.2, 0.01), (x, y, z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(x + 0.14) < 0.09 && y < 0.6 ? { mat: kit.mat("lit"), tone: 0.8 } : { mat: straw, tone: fract((x + z) / 0.055) < 0.3 ? 0.74 : 1 }));
  hut.add(shape((x, y, z) => { const s = Math.max(Math.abs(x) * 0.7 - 0.02, Math.abs(z)); return Math.max((y - 1.18 + s * 0.95) * 0.7, 1.02 - s * 0.95 - y, 0.64 - y, Math.abs(x) - 0.68, Math.abs(z) - 0.52); }, [0, 0.9, 0], 0.95), (x, y, z) => ({ mat: straw, tone: (fract(y / 0.085) < 0.2 ? 0.7 : 0.98) + 0.14 * noise(x * 16, y * 3, z * 16) }));
  hut.add(pole([-0.12, 1.1, 0], [0.12, 1.1, 0], 0.04), dark).lamp([0, 0.45, 0.3], { reach: 0.8, power: 0.9 });
  scene.put(hut, H, { yaw: 0.22 });
  scene.put(kit.steps(3, 0.12, 0.07, 0.08, "dark"), [H[0] + 0.12, H[1] - 0.02, H[2] + 0.66], { yaw: 0.22 });
  const G: Vec3 = [H[0] + 0.82, H[1] + 0.56, H[2] + 0.28];
  scene.add(together(pole([G[0] - 0.2, G[1] - 0.58, G[2]], [G[0] - 0.2, G[1] + 0.06, G[2]], 0.024), pole([G[0] + 0.2, G[1] - 0.58, G[2]], [G[0] + 0.2, G[1] + 0.06, G[2]], 0.024), pole([G[0] - 0.28, G[1] + 0.06, G[2]], [G[0] + 0.28, G[1] + 0.06, G[2]], 0.028)), red);
  const gong = scene.part({ pivot: [G[0], G[1] + 0.05, G[2]], axis: [1, 0, 0], near: { reach: 0.32, turn: 0.2 } });
  scene.add(tipped(cylinder(G[0], G[1] - 0.18, G[2], 0.16, 0.02, 0.01), [G[0], G[1] - 0.18, G[2]], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: kit.mat("gong", { surface: "light", gain: 0.72, glow: 0.2 }), tone: flat(x - G[0], y - G[1] + 0.18) < 0.055 ? 1.4 : flat(x - G[0], y - G[1] + 0.18) > 0.13 ? 0.7 : 1 }), { part: gong });

  // ── the gate and the falls: bamboo gutters from field to field ──
  const spill: Vec3[] = [];
  for (let k = LEVELS - 1; k > 0; k--) {
    const x = 0.5 + 0.26 * (LEVELS - 1 - k);
    let z = -D + 0.02;
    while (rises(x, z) > k) z += 0.01;
    spill.push([x, k * UP + 0.06, z + 0.09]);
    scene.add(shape((px, py, pz) => Math.max(Math.abs(flat(px - x, py - k * UP - 0.075) - 0.05) - 0.016, py - k * UP - 0.09, Math.abs(pz - z) - 0.15) * 0.8, [x, k * UP + 0.05, z], 0.18), { mat: kit.mat("trim", { gain: 0.8 }), tone: 1 });
  }
  const gate = scene.part({ pivot: [spill[0][0], spill[0][1], spill[0][2] - 0.16], axis: [0, 0, 1] });
  scene.add(together(pole([spill[0][0] - 0.13, spill[0][1] - 0.1, spill[0][2] - 0.16], [spill[0][0] - 0.13, spill[0][1] + 0.3, spill[0][2] - 0.16], 0.02), pole([spill[0][0] + 0.13, spill[0][1] - 0.1, spill[0][2] - 0.16], [spill[0][0] + 0.13, spill[0][1] + 0.3, spill[0][2] - 0.16], 0.02), pole([spill[0][0] - 0.16, spill[0][1] + 0.29, spill[0][2] - 0.16], [spill[0][0] + 0.16, spill[0][1] + 0.29, spill[0][2] - 0.16], 0.02)), dark);
  scene.add(box(spill[0][0], spill[0][1] + 0.05, spill[0][2] - 0.16, 0.11, 0.1, 0.018, 0.004), { mat: wood, tone: 1.2 }, { part: gate });
  const falls = spill.map((at) => scene.burst({ at, count: 190, mat: kit.mat("splash"), r: 0.042, speed: 0.36, gravity: 1.5, seconds: 0.9, spread: 0.16, wide: 0.06, way: [0, 0.1, 1], light: [1, 0.9, 0, 0] }));

  // ── an ox in the water, and the one who follows it ──
  const O: Vec3 = [0.16, UP + 0.02, 0.64];
  const ox = scene.part({ pivot: O, axis: [0, 0, 1], move: [0, 0.008, 0], beats: 3 });
  const oxen = new Thing()
    .with(beast(kit, { coat: "metal", long: 0.24, wide: 0.125, deep: 0.125, legs: 0.17, thick: 0.038, neck: [0.09, 0.0], head: 0.1, snout: "bloom", tail: "long", ears: "side", paint: (x, y, z): Paint => ({ mat: kit.mat("metal", { gain: 0.95, grain: 0.08 }), tone: 0.95 + 0.1 * noise(x * 7, y * 7, z * 7) }) }), [0, 0, 0.34])
    .add(together(...[-1, 1].map((s) => tipped(ring(s * 0.075, 0.43, 0.6, 0.075, 0.02), [s * 0.075, 0.43, 0.6], [1, 0, 0], -1.1))), { mat: white, tone: 0.9 })
    .add(together(pole([0, 0.3, 0.2], [0, 0.13, -0.32], 0.016), pole([0, 0.13, -0.32], [0, 0.3, -0.5], 0.018), pole([0, 0.13, -0.32], [0, -0.03, -0.24], 0.022)), dark)
    .with(person(kit, { coat: "water", legs: "dark", hat: "straw", hatMat: "roof" }), [0, 0, -0.62], 0, 1.05);
  scene.put(oxen, O, { yaw: Math.PI / 2 + 0.12, part: ox });

  // ── someone who plants, ducks, a frog, a scarecrow ──
  const F: Vec3 = [-1.42, 2 * UP + 0.02, 0.32];
  const planter = scene.part({ pivot: [F[0], F[1] + 0.12, F[2]], axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(person(kit, { coat: "bloom", legs: "pine", hat: "straw", hatMat: "wall" }), F, { yaw: Math.PI / 2, part: planter, looks: 0.6 });
  const sprouts = scene.part({ pivot: [F[0] + 0.3, F[1], F[2]], axis: [0, 1, 0], shown: [0, 0.18, 0] });
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) for (let n = 0; n < 5; n++) for (const s of [-1, 1]) scene.disc({ at: [F[0] + 0.17 + i * 0.1 + s * 0.011 * n, F[1] - 0.17 + n * 0.034, F[2] - 0.1 + j * 0.1], faces: [s * 0.5, 0.6, 0.6], r: 0.024, mat: young, part: sprouts, tone: 0.8 + n * 0.1, light: [1, 0.9, 0, 0] });
  const U: Vec3 = [-1.3, UP + 0.02, 1.16];
  const ducks = scene.part({ pivot: U, axis: [0, 1, 0], move: [0, 0.008, 0], beats: 4, near: { reach: 0.5, move: [0.22, 0, -0.04], stays: 0.8 } });
  for (let i = 0; i < 4; i++)
    scene.put(
      new Thing()
        .add(melted(0.03, ellipsoid(0, 0.045, 0, 0.055, 0.05, 0.09), sphere(0, 0.13, 0.07, 0.042), ellipsoid(0, 0.075, -0.09, 0.025, 0.025, 0.035)), i ? kit.mat("duckling", { surface: "bloom", gain: 1.12 }) : white)
        .add(ellipsoid(0, 0.12, 0.12, 0.022, 0.012, 0.03), kit.mat("beak", { surface: "cloth", gain: 1.2 }))
        .add(together(sphere(-0.032, 0.14, 0.09, 0.01), sphere(0.032, 0.14, 0.09, 0.01)), black),
      [U[0] - i * 0.17, U[1], U[2] + 0.02 * (i % 2)],
      { yaw: Math.PI / 2, size: i ? 0.8 : 1.2, part: ducks }
    );
  const Q: Vec3 = [1.5, 0.06, 1.65];
  const frog = scene.part({ pivot: Q, axis: [0, 0, 1], near: { reach: 0.3, move: [-0.1, 0.07, -0.08], stays: 0.4 } });
  const green = kit.mat("bamboo", { surface: "pine", gain: 1.35 });
  const golden = kit.mat("frog", { surface: "bloom", gain: 1.1, grain: 0.06 });
  scene.put(new Thing().add(melted(0.03, ellipsoid(0, 0.055, 0, 0.07, 0.05, 0.085), sphere(-0.035, 0.105, 0.045, 0.028), sphere(0.035, 0.105, 0.045, 0.028)), golden).add(together(...[-1, 1].map((s) => ellipsoid(s * 0.075, 0.03, -0.03, 0.03, 0.03, 0.06))), { mat: golden, tone: 0.8 }).add(together(sphere(-0.037, 0.115, 0.068, 0.014), sphere(0.037, 0.115, 0.068, 0.014)), black), Q, { yaw: -1.1, size: 1.6, part: frog });
  const K: Vec3 = [1.55, 3 * UP, 0];
  let kz = -D + 0.3;
  while (inField(3, K[0], kz) > -0.14) kz += 0.02;
  K[2] = kz + 0.1;
  const scare = scene.part({ pivot: [K[0], K[1], K[2]], axis: [0, 1, 0], swing: 0.12, beats: 2, near: { reach: 0.4, at: [K[0], K[1] + 0.32, K[2]], turn: 0.55 } });
  scene.put(new Thing().add(together(pole([0, 0, 0], [0, 0.5, 0], 0.018), pole([-0.24, 0.34, 0], [0.24, 0.34, 0], 0.016)), dark).add(melted(0.03, box(0, 0.3, 0, 0.08, 0.1, 0.045, 0.02), capsule([-0.2, 0.34, 0], [0.2, 0.34, 0], 0.036)), red).add(sphere(0, 0.47, 0, 0.056), kit.mat("wall")).add(together(cylinder(0, 0.505, 0, 0.115, 0.01, 0.006), ellipsoid(0, 0.52, 0, 0.06, 0.05, 0.06)), straw), K, { yaw: 0.35, size: 1.1, part: scare });
  const sparrows = scene.part({ pivot: [K[0] - 0.2, K[1] + 0.4, K[2]], axis: [0, 1, 0] });
  for (const [x, y, z, yaw] of [[-0.24, 0.39, 0, 1], [0.22, 0.39, 0, -0.8], [0.38, 0.1, 0.12, 0.4]] as const) scene.put(kit.bird("dark", "wood", "brass"), [K[0] + x, K[1] + y, K[2] + z], { yaw, size: 0.62, part: sparrows });

  // ── a child on the top step with a kite ──
  const C: Vec3 = [1.78, 4 * UP + 0.05, -1.5];
  scene.put(person(kit, { coat: "cloth", legs: "dark", hat: "none", wave: true }).add(ellipsoid(0, 0.405, -0.008, 0.06, 0.036, 0.06), black), C, { yaw: 0.2, size: 0.9, looks: 0.5 });
  const HAND: Vec3 = [C[0] + 0.12, C[1] + 0.36, C[2] + 0.02];
  const SKY: Vec3 = [-0.86, 0.82, -0.05];
  const kite = scene.part({ pivot: HAND, axis: unit([SKY[0] + 0.32, SKY[1], SKY[2] + 0.2]), swing: 0.16, beats: 2, watch: { front: SKY, most: 0.4 } });
  for (let i = 1; i < 34; i++) scene.disc({ at: [HAND[0] + (SKY[0] * i) / 34, HAND[1] + (SKY[1] * i) / 34 - 0.12 * Math.sin((Math.PI * i) / 34), HAND[2] + (SKY[2] * i) / 34], faces: [0.3, 0.3, 0.9], r: 0.013, mat: white, part: kite, light: [1, 1, 0, 0] });
  const at: Vec3 = [HAND[0] + SKY[0], HAND[1] + SKY[1], HAND[2] + SKY[2]];
  scene.add(tipped(shape((x, y, z) => { const [u, v] = [Math.abs(x - at[0]), y - at[1]]; return Math.max(Math.abs(z - at[2]) - 0.014, u * 0.86 + (v > 0.06 ? (v - 0.06) * 1.35 : (0.06 - v) * 0.62) - 0.2) * 0.6; }, at, 0.36), at, [0, 0, 1], -0.35), (x, y) => {
    const [u, v] = [(x - at[0]) * Math.cos(0.35) - (y - at[1]) * Math.sin(0.35), (x - at[0]) * Math.sin(0.35) + (y - at[1]) * Math.cos(0.35)];
    return Math.abs(u) < 0.012 || Math.abs(v - 0.06) < 0.012 ? dark : u * (v - 0.06) > 0 ? red : { mat: gold, tone: 1.5 };
  }, { part: kite });
  for (let i = 0; i < 16; i++) for (const f of [-1, 1]) scene.disc({ at: [at[0] - 0.08 - i * 0.022 + 0.03 * Math.sin(i * 0.8), at[1] - 0.27 - i * 0.03, at[2]], faces: [0.1, 0.2, f], r: i % 4 === 0 ? 0.034 : 0.015, mat: i % 4 === 0 ? red : white, part: kite });

  // ── an egret over the fields ──
  flies(scene, birdOf(kit, { coat: white, beak: "brass", bill: "long", neck: 1, legs: "dark", span: 1.2 }), [0.55, 2.0, 1.3], { yaw: -1.2, size: 0.95, flaps: 0.4, beats: 17, from: [-2.2, 0.95, 1.8], to: [2.2, 2.7, 1.85], speed: 1.25, strolls: 13 });

  for (const [x, z, h] of [[2.2, -1.2, 0.95], [2.12, -1.36, 1.2], [2.22, -1.52, 0.8], [-2.16, -1.45, 1.05], [-2.1, -1.58, 0.85]] as const) {
    const y = top(x, z);
    const bamboo = new Thing();
    for (let i = 0; i < 6; i++) bamboo.add(pole([0.02 * i * i * 0.3, (h * i) / 6, 0], [0.02 * (i + 1) ** 2 * 0.3, (h * (i + 0.94)) / 6, 0], 0.028), { mat: green, tone: i & 1 ? 0.9 : 1.1 });
    for (let i = 0; i < 26; i++) { const a = i * 2.4; const u = 0.45 + 0.55 * fract(i * 0.37); for (let k = 0; k < 4; k++) bamboo.disc({ at: [0.02 * (6 * u) ** 2 * 0.3 + Math.cos(a) * (0.05 + k * 0.035), h * u - k * 0.022, Math.sin(a) * (0.05 + k * 0.035)], faces: [Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3], r: 0.028, mat: kit.mat("leaf"), moves: DISC.sway, start: 0.3 + u * 0.5, tone: 0.85 + 0.3 * u }); }
    scene.put(bamboo, [x, y - 0.05, z]);
  }
  scene.put(kit.boulder(0.13, 5, { moss: "grass" }), [-0.42, 4 * UP + 0.03, -1.4]);

  const wade = scene.burst({ at: [O[0] + 0.5, O[1] + 0.02, O[2]], count: 90, mat: kit.mat("splash"), r: 0.028, speed: 0.7, gravity: 2.2, seconds: 0.9, spread: 1.1, wide: 0.24, light: [1, 0.9, 0, 0] });
  const shine = scene.burst({ at: [G[0], G[1] - 0.18, G[2] + 0.1], count: 40, mat: kit.mat("glow"), r: 0.026, speed: 0.7, gravity: -0.1, seconds: 1.2, spread: 1.4, way: [0, 0.3, 1], light: [1, 1, 0, 0] });
  scene.spot("Fly the kite", at, 0.34, act.spin(kite, 3.4, 2));
  scene.spot("Lead the ox ahead", [O[0] + 0.2, O[1] + 0.26, O[2]], 0.42, act.go(ox, 7, { move: [0.62, 0, -0.07] }), act.burst(wade, 0.7), act.burst(wade, 1.6), ...[0.3, 0.9, 1.5, 2.1].map((t) => act.hop(ox, 0.55, 0.02, { after: t })));
  scene.spot("Open the water gate", [spill[0][0], spill[0][1] + 0.1, spill[0][2] - 0.1], 0.26, act.go(gate, 6, { move: [0, 0.17, 0] }), ...falls.flatMap((b, i) => [0, 0.6, 1.2, 1.8].filter((_, n) => i < 3 || n < 3).map((t) => act.burst(b, 0.7 + i * 0.42 + t))));
  scene.spot("Chase the ducks", [U[0] - 0.24, U[1] + 0.1, U[2]], 0.34, act.go(ducks, 6, { move: [0.6, 0, -0.14], turn: 0.16 }), ...[0.1, 0.5, 0.9, 1.3].map((t) => act.hop(ducks, 0.36, 0.03, { after: t })));
  scene.spot("Strike the gong", [G[0], G[1] - 0.15, G[2]], 0.24, act.swing(gong, 3, { turn: 0.5 }), act.burst(shine), act.burst(shine, 0.45));
  scene.spot("Plant the rice", [F[0] + 0.08, F[1] + 0.22, F[2]], 0.28, act.flip(sprouts, 1.8, { move: [0, 0.18, 0] }), act.hop(planter, 0.9, 0, { turn: -0.8 }), act.hop(planter, 0.9, 0, { turn: -0.8, after: 0.95 }));
  scene.spot("Make the frog jump", [Q[0], Q[1] + 0.08, Q[2]], 0.18, act.go(frog, 3.4, { move: [-0.4, -0.05, -0.42] }), act.bow(frog, 3.4 * 0.38, [0, 0.56, 0]), act.bow(frog, 3.4 * 0.38, [0, 0.56, 0], 3.4 * 0.62));
  scene.spot("Shake the scarecrow", [K[0], K[1] + 0.32, K[2]], 0.28, act.swing(scare, 2.2, { turn: 0.9 }), act.spin(sparrows, 4.6, 1, { move: [-0.2, 0.7, 0.2], after: 0.2 }));
  scene.spot("Switch the hut's light", [H[0] - 0.1, H[1] + 0.42, H[2] + 0.2], 0.24, act.lamps(0));
  return scene;
}
