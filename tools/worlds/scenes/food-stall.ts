import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, noise, pole, random, ring, shape, sphere, step, type Vec3 } from "../shapes";

export function foodStall(): Scene {
  const scene = new Scene("food-stall", "Food stall", {
    rock: "#5F6A86",
    grass: "#4F8A6A",
    wall: "#CFC6D6",
    roof: "#C8485E",
    wood: "#8A5B44",
    water: "#5FA8C8",
    light: "#FFCB73",
    pine: "#2F6E66",
  });
  scene.about = "A late-night noodle stall in the rain. The pot steams, the lanterns sway and a cat sits out of the wet.";
  scene.words = "ramen japan japanese street restaurant vending umbrella";
  scene.view = { yaw: 0.5, pitch: 0.36, distance: 15, target: [0, 0.98, 0] };
  scene.key = [-0.5, 0.75, 0.35];
  scene.sky = skyLike("light-festival", { stops: ["#0B1030", "#1F2A5E", "#2E6E8E", "#F0884E", "#FFD58A"], brightness: 0.8 });
  const rnd = random(21);

  const stone = scene.material("stone", { surface: "rock", gain: 1, grain: 0.1 });
  const soil = scene.material("soil", { surface: "wood", gain: 0.6, grain: 0.25 });
  const wood = scene.material("wood", { surface: "wood", gain: 1.1, grain: 0.12 });
  const cloth = scene.material("cloth", { surface: "roof", gain: 1.1, grain: 0.05 });
  const pale = scene.material("pale", { surface: "wall", gain: 1, grain: 0.05 });
  const paper = scene.material("lantern", { surface: "light", gain: 0.8, glow: 0.66, group: 0, grain: 0.03 });
  const dark = scene.material("iron", { surface: "rock", gain: 0.45, grain: 0.06 });
  const water = scene.material("water", { surface: "water", gain: 1.2, grain: 0.02 });
  const leaf = scene.material("leaf", { surface: "grass", gain: 1, grain: 0.25 });
  const screen = scene.material("screen", { surface: "water", gain: 1.4, glow: 0.7, group: 1, grain: 0.02 });
  const steam = scene.material("steam", { surface: "wall", gain: 0.8, soft: true, grain: 0.1 });
  const rain = scene.material("rain", { surface: "water", gain: 1.15, soft: true, grain: 0.05 });
  const brass = scene.material("brass", { surface: "light", gain: 0.6, grain: 0.05 });
  const fur = scene.material("cat", { surface: "wood", gain: 1.25, grain: 0.06 });

  /** The same "random" number for the same tile, so a paving stone is one shade all over. */
  const shadeOf = (a: number, b: number) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);

  // ── the street: paving, a kerb, and a lower road with puddles ──
  const half = { x: 2.25, z: 1.75 };
  const puddles = [[1.25, 0.75, 0.42, 0.24], [-0.9, 1.32, 0.5, 0.17], [0.55, 1.42, 0.3, 0.12]];
  /** Below 1 inside a puddle. */
  const wet = (x: number, z: number) => puddles.reduce((m, [px, pz, a, b]) => Math.min(m, flat((x - px) / a, (z - pz) / b) + 0.12 * noise(x * 5, 1, z * 5)), 9);
  const ground = (x: number, z: number) => -0.13 * step(0.99, 1.05, z) - (wet(x, z) < 1 ? 0.02 : 0);
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - half.x, Math.abs(z) - half.z, y - ground(x, z), -0.72 - 0.1 * noise(x * 1.6, 0, z * 1.6) - y) * 0.8, [0, -0.38, 0], 2.95),
    (x, y, z, _nx, ny) => {
      if (ny <= 0.5) return y > -0.2 ? { mat: stone, tone: 0.78 } : { mat: soil, tone: 0.95 + 0.3 * noise(x * 5, y * 7, z * 5) };
      if (z > 1.02) return { mat: stone, tone: 0.62 + 0.12 * noise(x * 9, 0, z * 9) };
      if (z > 0.86) return { mat: stone, tone: Math.abs(fract(x / 0.62) - 0.5) > 0.46 ? 0.7 : 1.18 };
      const row = Math.floor(z / 0.27);
      const u = x / 0.42 + (row & 1) * 0.5;
      return { mat: stone, tone: fract(u) < 0.07 || fract(z / 0.27) < 0.1 ? 0.6 : 0.8 + 0.24 * shadeOf(Math.floor(u), row) };
    }
  );
  for (const [px, pz, a, b] of puddles) {
    const level = pz > 1.02 ? -0.132 : -0.004;
    scene.add(
      shape((x, y, z) => Math.max(Math.abs(y - level) - 0.008, (wet(x, z) - 0.98) * 0.12, flat((x - px) / a, (z - pz) / b) * 0.2 - 0.3), [px, -0.07, pz], Math.max(a, b) + 0.2),
      water,
      { shadow: false }
    );
  }
  scene.add(pole([-half.x - 0.05, -0.45, 1.2], [half.x + 0.05, -0.45, 1.2], 0.09), pale); // a water pipe in the cut

  // ── the stall ──
  const stall = { x: -0.45, z: -0.4, w: 1.12, d: 0.56 };
  const counter = stall.z + stall.d;
  const planks = (per: number, light: number) => (x: number): Paint => ({ mat: wood, tone: light * (Math.abs(fract(x * per) - 0.5) > 0.42 ? 0.62 : 0.9 + 0.2 * shadeOf(Math.floor(x * per), 3)) });
  const boards = (per: number, light = 1) => (_x: number, y: number): Paint => ({ mat: wood, tone: light * (fract(y * per) < 0.12 ? 0.6 : 0.92 + 0.18 * shadeOf(Math.floor(y * per), 5)) });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) scene.add(box(stall.x + sx * stall.w, 0.88, stall.z + sz * stall.d, 0.045, 0.9, 0.045, 0.01), wood);
  scene.add(box(stall.x, 0.36, counter - 0.04, stall.w - 0.04, 0.34, 0.035), planks(5.5, 0.9));
  scene.add(box(stall.x, 0.735, counter + 0.02, stall.w + 0.08, 0.035, 0.17, 0.01), wood);
  scene.add(box(stall.x, 0.86, stall.z - stall.d, stall.w, 0.84, 0.03), boards(6, 0.8));
  for (const sx of [-1, 1]) scene.add(box(stall.x + sx * stall.w, 0.36, stall.z, 0.03, 0.34, stall.d), planks(5, 0.8));
  for (const y of [1, 1.32]) scene.add(box(stall.x, y, stall.z - stall.d + 0.12, stall.w - 0.08, 0.018, 0.1), wood);
  for (let i = 0; i < 17; i++) {
    const shelf = i % 2 ? 1.02 : 1.34;
    const x = stall.x - stall.w + 0.2 + rnd() * (2 * stall.w - 0.4);
    const h = 0.06 + rnd() * 0.05;
    scene.add(cylinder(x, shelf + h, stall.z - stall.d + 0.13, 0.03 + rnd() * 0.015, h, 0.01), [pale, cloth, water, brass][i % 4]);
  }

  // A striped awning that sags between its ribs, with a scalloped edge.
  const awning = { back: stall.z - stall.d - 0.12, front: counter + 0.52, stripe: 0.205 };
  const roofAt = (z: number) => 1.98 - (z - awning.back) * 0.3;
  const stripe = (x: number) => (Math.floor((x - stall.x) / awning.stripe) & 1 ? cloth : pale);
  scene.add(
    shape(
      (x, y, z) => {
        const sag = 0.03 * Math.sin((x - stall.x) * 15.3) * step(awning.back, awning.front, z);
        return Math.max(Math.abs(x - stall.x) - stall.w - 0.2, awning.back - z, z - awning.front, Math.abs(y - roofAt(z) - sag) - 0.028) * 0.85;
      },
      [stall.x, 1.75, (awning.back + awning.front) / 2],
      1.7
    ),
    stripe
  );
  const hem = roofAt(awning.front);
  scene.add(
    shape(
      (x, y, z) => {
        const u = fract((x - stall.x) / awning.stripe) - 0.5;
        const drop = 0.1 + 0.07 * Math.sqrt(Math.max(0, 1 - 4 * u * u));
        return Math.max(Math.abs(x - stall.x) - stall.w - 0.2, Math.abs(z - awning.front) - 0.018, y - hem - 0.03, hem - drop - y) * 0.8;
      },
      [stall.x, hem, awning.front],
      1.4
    ),
    stripe,
    { sway: () => 0.25 }
  );

  // Cloth strips over the counter, with a pale dot on each.
  for (const i of [0, 1, 3, 4]) {
    const x = stall.x - stall.w + 0.36 + i * 0.38;
    scene.add(box(x, 1.4, counter, 0.15, 0.17, 0.012), (px, y) => ({ mat: cloth, tone: flat(px - x, y - 1.39) < 0.075 ? 1.7 : 0.86 }), { sway: (_x, y) => 0.5 * Math.max(0, (1.56 - y) / 0.34) });
  }
  scene.add(pole([stall.x - stall.w, 1.57, counter], [stall.x + stall.w, 1.57, counter], 0.018), wood);

  // The pot, bowls on the counter and the menu.
  const pot: Vec3 = [stall.x - 0.52, 0.88, stall.z + 0.1];
  const boils = scene.part({ pivot: [pot[0], 0.78, pot[2]], axis: [0, 0, 1], near: { reach: 0.38, at: [pot[0], 0.95, pot[2]], move: [0, 0.035, 0], turn: 0.08, stays: 0.6 } });
  scene.add(cylinder(...pot, 0.17, 0.12, 0.03), dark, { part: boils });
  scene.add(ring(pot[0], 1, pot[2], 0.165, 0.018), brass, { part: boils });
  const bowls = scene.part({ pivot: [stall.x + 0.42, 0.78, counter + 0.03], axis: [0, 0, 1] });
  for (let i = 0; i < 4; i++) scene.add(cone(stall.x + 0.02 + i * 0.27, 0.8, counter + 0.03, 0.035, 0.075, 0.032), i & 1 ? cloth : pale, { part: bowls });
  scene.add(box(stall.x + stall.w + 0.03, 1.12, counter + 0.05, 0.012, 0.26, 0.13), (_x, y, z) => ({ mat: pale, tone: fract(y * 11) < 0.3 && Math.abs(z - counter - 0.05) < 0.09 ? 0.5 : 1.05 }));
  for (let i = 0; i < 130; i++) {
    const at: Vec3 = [pot[0] + (rnd() - 0.5) * 0.16, 1.02, pot[2] + (rnd() - 0.5) * 0.1];
    scene.disc({ at, faces: [0, 1, 0], r: 0.04 + rnd() * 0.03, mat: steam, moves: DISC.steam, start: i / 130, light: [0.9, 0.35, 0.5, 0] });
  }

  // Four paper lanterns along the front.
  for (let i = 0; i < 4; i++) {
    const at: Vec3 = [stall.x - stall.w + 0.12 + i * 0.68, hem - 0.33, awning.front - 0.03];
    const plain = ellipsoid(...at, 0.125, 0.155, 0.125);
    const swings = { shadow: false, sway: () => 0.32 };
    scene.add(shape((x, y, z) => plain.dist(x, y, z) + 0.006 * Math.sin(y * 95), at, 0.17), (_x, y) => ({ mat: paper, tone: fract(y * 15) < 0.24 ? 0.5 : 0.9 }), swings);
    for (const end of [-0.15, 0.15]) scene.add(cylinder(at[0], at[1] + end, at[2], 0.055, 0.02, 0.005), dark, swings);
    scene.lamp([at[0], at[1], at[2] + 0.02], { reach: 0.95, power: 0.95, halo: 0.5 });
  }
  scene.lamp([stall.x, 1.62, stall.z + 0.1], { reach: 1.1, power: 1.3 });

  // ── stools, crates, plants and a cat ──
  for (const x of [-0.95, -0.35, 0.25]) {
    scene.add(cylinder(x, 0.41, 0.52, 0.15, 0.035, 0.015), cloth);
    for (const a of [0.6, 2.2, 3.8, 5.4]) scene.add(pole([x + Math.cos(a) * 0.09, 0.4, 0.52 + Math.sin(a) * 0.09], [x + Math.cos(a) * 0.14, 0, 0.52 + Math.sin(a) * 0.14], 0.018), dark);
  }
  scene.add(box(-1.86, 0.17, 0.15, 0.2, 0.17, 0.17, 0.01), boards(9));
  scene.add(box(-1.9, 0.44, 0.12, 0.16, 0.1, 0.13, 0.01), planks(10, 1));
  for (const [x, z, tall] of [[-1.95, 0.62, 0.3], [2, 0.28, 0.42]]) {
    scene.add(cone(x, 0.1, z, 0.09, 0.13, 0.1), cloth);
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2;
      const r = rnd() * 0.17;
      const y = 0.2 + rnd() * tall;
      scene.disc({ at: [x + Math.cos(a) * r, y, z + Math.sin(a) * r], faces: [Math.cos(a) * 0.7, 0.6, Math.sin(a) * 0.7], r: 0.045, mat: leaf, moves: DISC.sway, start: y * 0.6, tone: 0.7 + rnd() * 0.5 });
    }
  }
  const cat = { x: 0.92, z: 0.98 };
  const pet = scene.part({ pivot: [cat.x, 0, cat.z], axis: [0, 0, 1], swing: 0.02, beats: 2 });
  scene.watches(pet, [cat.x, 0, cat.z], 0, 0.5);
  scene.add(ellipsoid(cat.x, 0.12, cat.z - 0.08, 0.085, 0.12, 0.11), fur, { part: pet });
  scene.add(sphere(cat.x + 0.02, 0.28, cat.z, 0.075), fur, { part: pet });
  for (const ear of [-1, 1]) scene.add(cone(cat.x + 0.02 + ear * 0.042, 0.36, cat.z, 0.03, 0.003, 0.033), fur, { part: pet });
  scene.add(capsule([cat.x - 0.05, 0.05, cat.z - 0.17], [cat.x - 0.2, 0.04, cat.z - 0.06], 0.027), fur, { part: pet });

  // ── the vending machine, with a light of its own ──
  const machine = { x: 1.52, z: -0.95 };
  scene.add(box(machine.x, 0.72, machine.z, 0.36, 0.72, 0.27, 0.03), cloth);
  scene.add(
    box(machine.x - 0.04, 0.95, machine.z + 0.262, 0.25, 0.36, 0.02),
    (x, y) => {
      const u = (x - machine.x + 0.29) / 0.085;
      const v = (y - 0.6) / 0.17;
      const can = fract(v) > 0.18 && fract(v) < 0.82 && fract(u) > 0.24 && fract(u) < 0.76;
      return can ? { mat: [cloth, pale, leaf, brass][(Math.floor(u) + Math.floor(v) * 3 + 40) % 4], tone: 1.1 } : screen;
    },
    { shadow: false }
  );
  scene.add(box(machine.x - 0.04, 0.32, machine.z + 0.265, 0.2, 0.09, 0.02), dark);
  scene.add(box(machine.x + 0.27, 0.8, machine.z + 0.27, 0.035, 0.1, 0.015), brass);
  scene.lamp([machine.x - 0.04, 0.92, machine.z + 0.62], { reach: 0.85, power: 0.95, group: 1 });
  // The next can waits inside it.
  const can = scene.part({ pivot: [machine.x - 0.04, 0.3, machine.z + 0.14], axis: [1, 0, 0], shown: [0, 0, 0.42], near: { reach: 0.5, at: [machine.x, 0.4, machine.z + 0.27], move: [0, 0, 0.17], stays: 1 } });
  scene.add(cylinder(machine.x - 0.04, 0.3, machine.z + 0.12, 0.045, 0.075, 0.01), (_x, y) => (Math.abs(y - 0.3) < 0.03 ? pale : cloth), { part: can });

  // ── the wall behind, and a pole with its wires ──
  scene.add(box(0, 0.42, -half.z + 0.12, half.x, 0.43, 0.09), (x, y, _z, _nx, ny) => {
    if (ny > 0.6) return { mat: stone, tone: 1.15 };
    const row = Math.floor(y / 0.12);
    const u = x / 0.3 + (row & 1) * 0.5;
    return { mat: stone, tone: fract(u) < 0.08 || fract(y / 0.12) < 0.14 ? 0.55 : 0.8 + 0.2 * shadeOf(Math.floor(u), row) };
  });
  const mast = { x: -1.86, z: -1.18 };
  scene.add(pole([mast.x, -0.05, mast.z], [mast.x, 3.35, mast.z], 0.075, 0.055), stone);
  for (const [y, w] of [[3.12, 0.42], [2.86, 0.32]]) {
    scene.add(box(mast.x, y, mast.z, w, 0.035, 0.035), wood);
    for (const k of [-1, -0.45, 0.45, 1]) scene.add(cylinder(mast.x + k * w * 0.92, y + 0.075, mast.z, 0.022, 0.04, 0.005), pale);
  }
  for (const [side, y] of [[1, 3.2], [-1, 3.2], [1, 2.94]]) {
    const start: Vec3 = [mast.x + side * 0.38, y, mast.z];
    let last = start;
    for (let i = 1; i <= 9; i++) {
      const t = i / 9;
      const next: Vec3 = [start[0] + (half.x - start[0]) * t, start[1] - 0.62 * Math.sin(Math.PI * t) - 0.1 * t, start[2] + 0.12 * t];
      scene.add(pole(last, next, 0.012), dark, { shadow: false });
      last = next;
    }
  }
  scene.add(cylinder(mast.x + 0.16, 2.42, mast.z + 0.05, 0.1, 0.17, 0.02), pale);
  scene.add(box(mast.x, 1.42, mast.z + 0.09, 0.09, 0.24, 0.012), (_x, y) => ({ mat: cloth, tone: fract(y * 13) < 0.35 ? 1.6 : 0.9 }));

  // ── rain: long streaks, and a ring where each one lands ──
  const covered = (x: number, z: number) => Math.abs(x - stall.x) < stall.w + 0.22 && z > awning.back && z < awning.front + 0.05;
  for (let i = 0; i < 420; i++) {
    const x = (rnd() - 0.5) * 2 * half.x;
    const z = (rnd() - 0.5) * 2 * half.z;
    const y = covered(x, z) ? roofAt(z) : ground(x, z);
    scene.disc({ at: [x, y, z], faces: [0, 1, 0], r: 0.014 + rnd() * 0.006, mat: rain, moves: DISC.rain, start: rnd(), tone: 0.8 + rnd() * 0.4, light: [1, 0.7, 0.12, 0] });
    if (rnd() < 0.7) scene.disc({ at: [x, y + 0.02, z], faces: [0, 1, 0], r: 0.05, mat: rain, moves: DISC.ripple, start: rnd(), light: [1, 0.8, 0.2, 0] });
  }

  // ── the cook, a child in the wet, a paper boat ──
  const kit = new Kit(scene, 21);
  const chef: Vec3 = [1.32, 0, 0.12];
  const cook = scene.part({ pivot: chef });
  scene.put(person(kit, { coat: pale, legs: dark, hat: "none", wave: true }).add(cylinder(0, 0.44, 0, 0.055, 0.05, 0.02), pale), chef, { size: 1.3, yaw: -0.45, part: cook, looks: 0.8 });
  const wok: Vec3 = [chef[0] - 0.22, 0.42, chef[2] + 0.3];
  scene.add(cylinder(wok[0], 0.16, wok[2], 0.12, 0.17, 0.02), (_x, y) => (y > 0.24 && y < 0.3 ? { mat: brass, tone: 1.2 } : dark));
  const pan = scene.part({ pivot: wok, axis: [1, 0, 0] });
  scene.add(shape((x, y, z) => Math.max(Math.abs(Math.hypot(x - wok[0], z - wok[2], (y - wok[1] - 0.13) * 1.3) - 0.2) - 0.018, y - wok[1] - 0.05), wok, 0.24), { mat: stone, tone: 0.85 }, { part: pan });
  scene.add(pole([wok[0] + 0.12, wok[1] + 0.02, wok[2] - 0.12], [chef[0] + 0.02, wok[1] + 0.08, chef[2] + 0.08], 0.018), wood, { part: pan });
  const noodle = scene.material("noodle", { surface: "light", gain: 0.95, glow: 0.25, grain: 0.05 });
  const toss = burstOf(
    scene,
    { speed: 1.35, gravity: 4.4, seconds: 1.05 },
    Array.from({ length: 90 }, (_, i) => ({ at: [wok[0] + 0.12 * Math.cos(i * 0.7), wok[1] + 0.03 * Math.sin(i * 1.7), wok[2] + 0.12 * Math.sin(i * 0.7)] as Vec3, faces: [0.12 * Math.cos(i * 0.7), 1, 0.12 * Math.sin(i * 0.7) + 0.1] as Vec3, r: 0.024, mat: noodle, start: rnd() * 0.12, light: [1, 0.3, 0.6, 0] as [number, number, number, number] }))
  );
  const blaze = scene.material("blaze", { surface: "light", gain: 1.05, glow: 0.95, soft: true });
  const fire = scene.burst({ at: [wok[0], wok[1] - 0.02, wok[2]], count: 90, mat: [blaze, scene.material("blaze edge", { surface: "roof", gain: 1.3, glow: 0.7, soft: true })], r: 0.05, speed: 1.15, gravity: -0.6, seconds: 1.1, spread: 0.4, wide: 0.13, light: [1, 1, 0, 0] });
  const wetSpot: Vec3 = [-0.92, -0.13, 1.3];
  const child = scene.part({ pivot: wetSpot });
  const coat = scene.material("raincoat", { surface: "light", gain: 0.92, glow: 0.12, grain: 0.04 });
  scene.put(person(kit, { coat, legs: cloth, hat: "hood", hatMat: coat, wave: true }), wetSpot, { yaw: 0.35, part: child, looks: 0.9 });
  const splash = scene.burst({ at: [wetSpot[0], -0.1, wetSpot[2]], count: 80, mat: rain, r: 0.028, speed: 1.6, gravity: 4.2, seconds: 1.1, spread: 1.1, wide: 0.16, up: 0.9, light: [1, 0.8, 0.3, 0] });
  // The gutter runs full, so a paper boat floats in it.
  scene.add(box(0, -0.122, 1.13, half.x - 0.02, 0.012, 0.075), { mat: water, tone: 0.72 }, { moves: DISC.glint, shadow: false });
  const dock: Vec3 = [-1.72, -0.1, 1.13];
  const sails = scene.follower({ home: dock, from: dock, to: [dock[0] + 3.3, dock[1], dock[2]], speed: 0.85, strolls: 20 });
  const boat = scene.part({ pivot: dock, axis: [0, 0, 1], swing: 0.09, beats: 4, with: { who: sails } });
  const folded = scene.material("folded", { surface: "wall", gain: 1.25, glow: 0.2, grain: 0.03 });
  scene.add(
    shape(
      (x, y, z) => {
        const [u, v, w] = [x - dock[0], y - dock[1], z - dock[2]];
        const hull = Math.max(Math.abs(u) - 0.1 - v * 0.7, Math.abs(w) - 0.05 * (1 - Math.abs(u) / 0.17) - 0.006, -v, v - 0.075);
        const sail = Math.max(Math.abs(u) + (v - 0.07) * 0.62 - 0.075, Math.abs(w) - 0.014, 0.06 - v);
        return Math.min(hull, sail) * 0.7;
      },
      [dock[0], dock[1] + 0.09, dock[2]],
      0.22
    ),
    folded,
    { part: boat }
  );

  // ── what a touch does ──
  scene.spot("Toss the noodles", [wok[0], wok[1] + 0.05, wok[2] - 0.05], 0.34, act.hop(pan, 0.5, 0.06, { turn: 0.25 }), act.burst(fire), act.burst(toss, 0.12), act.hop(pan, 0.5, 0.06, { turn: 0.25, after: 1.2 }), act.burst(toss, 1.32), act.hop(cook, 0.5, 0.05, { after: 1.2 }));
  scene.spot("Jump in the puddle", [wetSpot[0], 0.12, wetSpot[2]], 0.3, act.hop(child, 0.7, 0.3), act.burst(splash, 0.62), act.hop(child, 0.7, 0.36, { after: 0.75 }), act.burst(splash, 1.42));
  scene.spot("Send the paper boat off", { who: sails, at: [dock[0], 0, dock[2]] }, 0.24, act.send(sails, [dock[0] + 3.3, dock[1], dock[2]], 4.5), act.swing(boat, 3, { turn: 0.12 }));
  const cloud = scene.burst({ at: [pot[0], 1.04, pot[2]], count: 90, mat: steam, r: 0.075, speed: 0.95, gravity: -0.3, seconds: 2.2, spread: 0.55, wide: 0.1, light: [1, 0.5, 0.6, 0] });
  scene.spot("Lift the lid", [pot[0], 0.95, pot[2]], 0.32, act.hop(boils, 0.6, 0.09, { turn: 0.12 }), act.burst(cloud), act.burst(cloud, 0.5));
  scene.spot("Order a bowl", [stall.x + 0.42, 0.85, counter + 0.03], 0.36, act.hop(bowls, 0.7, 0.16, { turn: 0.1 }));
  scene.spot("Buy a drink", [machine.x, 0.85, machine.z + 0.27], 0.5, act.go(can, 4, { move: [0, -0.2, 0.42], turn: 1.57, after: 0.25 }), act.lamps(1), act.lamps(1, 0.35));
  scene.spot("Switch the lanterns", [stall.x, hem - 0.33, awning.front], 0.6, act.lamps(0));
  scene.spot("Pet the cat", [cat.x, 0.2, cat.z], 0.26, act.hop(pet, 0.6, 0.13));
  return scene;
}
