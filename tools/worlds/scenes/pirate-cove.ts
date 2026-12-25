import { leaning, person, ringOf, ship } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, together, uneven, without, type Vec3 } from "../shapes";

export function pirateCove(): Scene {
  const scene = new Scene("pirate-cove", "Pirate cove", { rock: "#9088A0", grass: "#4FA35C", wall: "#F2DDAE", roof: "#C2503A", wood: "#9A6238", water: "#1C93A4", light: "#FFC45A", pine: "#2A6B5A", cloth: "#D23A3E", bloom: "#FF8A5C", metal: "#7C88A0", snow: "#F8F2DE" });
  scene.about = "A rock like a skull, gold under the sand, and a ship that fires into the bay.";
  scene.words = "pirates beach island ocean tropical palms chest adventure";
  scene.view = { yaw: 0.34, pitch: 0.34, distance: 18, target: [0, 0.6, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("lens-cloud", { stops: ["#120A2A", "#3A1A5C", "#8C3070", "#E8685C", "#FFC070"] });
  const kit = new Kit(scene, 88);
  const skin = kit.mat("skin", { surface: "wall", gain: 0.95, glow: 0.2 });
  const [rock, sand, wood, dark, iron, brass, white, red, black, grass] = [kit.mat("rock"), kit.mat("sand"), kit.mat("wood"), kit.mat("dark"), kit.mat("iron"), kit.mat("brass"), kit.mat("white"), kit.mat("cloth"), kit.mat("black"), kit.mat("grass")];
  const gold = kit.mat("gold", { surface: "light", gain: 1, glow: 0.45 });

  // ── a bay with a beach in it ──
  const inside = (x: number, z: number) => 1 - flat((x + 1.08) / 1.3, (z - 0.02) / 1.62) + 0.14 * noise(x * 1.6, 3, z * 1.6);
  const ground = (x: number, z: number) => -0.4 + 0.62 * step(-0.2, 0.3, inside(x, z)) + 0.03 * noise(x * 3, 1, z * 3);
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  const CHEST = on(-0.8, 1.0);
  scene.add(shape((x, y, z) => Math.max(y - ground(x, z), -0.6 - y, -inside(x, z) - 0.2, -2.38 - x, Math.abs(z) - 1.63) * 0.6, [-1.08, -0.1, 0], 2.1), (x, y, z) => {
    const [u, v] = [x - CHEST[0], z - CHEST[2]];
    if (Math.abs(Math.abs(u) - Math.abs(v)) < 0.034 && Math.abs(u) < 0.13) return { mat: red, tone: 0.95 };
    if (inside(x, z) > 0.42 && z < -0.1 + 0.3 * noise(x * 3, 7, z * 3)) return { mat: grass, tone: 0.9 + 0.2 * noise(x * 6, 2, z * 6) };
    return { mat: sand, tone: (y < 0.1 ? 0.78 : 0.96) + 0.1 * noise(x * 7, 1, z * 7) };
  });
  kit.sea({ w: 2.45, d: 1.7, deep: 0.85, shore: (x, z) => (0.1 - inside(x, z)) * 1.35 });

  // ── the skull: two eyes that glow, and a cave for a mouth ──
  const K = on(-1.2, -0.62);
  const head = melted(0.14, ellipsoid(0, 1.04, -0.04, 0.64, 0.6, 0.56), ellipsoid(0, 0.42, 0.08, 0.44, 0.46, 0.42), ellipsoid(-0.36, 0.72, 0.28, 0.17, 0.12, 0.16), ellipsoid(0.36, 0.72, 0.28, 0.17, 0.12, 0.16));
  const holes = [-1, 1].map((s) => ellipsoid(s * 0.24, 0.97, 0.5, 0.165, 0.17, 0.24));
  const skull = new Thing().add(without(uneven(head, 0.07, 4, 3), ...holes, ellipsoid(0, 0.76, 0.56, 0.07, 0.09, 0.16), shape((x, y, z) => Math.max(flat(x / 1.15, Math.max(0, y - 0.24)) - 0.27, 0.02 - y, -0.1 - z), [0, 0.25, 0.4], 0.66)), (x, y, z, _nx, ny) => {
    if (ny > 0.55 && y > 1.25 && noise(x * 4, 2, z * 4) > -0.35) return { mat: grass, tone: 0.95 + 0.2 * noise(x * 8, 1, z * 8) };
    return { mat: rock, tone: 0.92 + 0.12 * Math.sin(y * 13 + 3 * noise(x * 2, y, z * 2)) + 0.12 * noise(x * 5, y * 5, z * 5) };
  });
  for (let i = 0; i < 5; i++) skull.add(box(-0.23 + i * 0.115, 0.49 - 0.035 * Math.abs(i - 2), 0.45, 0.044, 0.085, 0.045, 0.02), { mat: white, tone: 0.9 });
  const eyes = kit.mat("eyes", { surface: "bloom", gain: 1.1, glow: 1, group: 0 });
  for (const s of [-1, 1]) skull.add(sphere(s * 0.24, 0.96, 0.36, 0.075), eyes, { shadow: false }).lamp([s * 0.24, 0.96, 0.5], { reach: 0.6, power: 1.5, halo: 0.35 });
  // Gold inside the cave, and a light to count it by.
  skull.add(uneven(ellipsoid(0.03, 0.03, 0.12, 0.24, 0.13, 0.15), 0.05, 12, 2), gold).lamp([0, 0.26, 0.4], { reach: 0.85, power: 1.2 });
  scene.put(skull, [K[0], K[1] - 0.06, K[2]], { yaw: 0.34 });
  for (const s of [-1, 1]) {
    const T = on(K[0] + 0.18 + s * 0.6, K[2] + 0.6 - s * 0.2);
    scene.put(new Thing().add(pole([0, -0.05, 0], [0, 0.4, 0], 0.022, 0.03), dark).with(kit.flames(0.2, 0.055, { count: 46, sparks: 8 }), [0, 0.4, 0]).lamp([0, 0.52, 0.04], { reach: 0.8, power: 0.9, group: 1, halo: 0.3 }), T);
  }
  for (const [x, z, h, lean, yaw] of [[-2.0, -0.05, 1.3, 0.4, 2.7], [-0.16, -0.66, 1.1, 0.36, 0.2], [-0.3, -1.0, 0.8, 0.26, -0.9]] as const) scene.put(kit.palm(h, { lean, fronds: 8 }), on(x, z), { yaw, size: 0.94 });
  for (const [x, z, r] of [[-1.95, -0.62, 0.2], [-0.62, -1.05, 0.2], [-1.98, 0.42, 0.11], [0.14, 0.1, 0.1]] as const) scene.put(kit.boulder(r, Math.round(x * 9) + 40, { moss: "grass" }), on(x, z));
  for (const [x, z, r] of [[2.16, 1.3, 0.2], [1.9, 1.5, 0.12], [0.75, -1.5, 0.15]] as const) {
    scene.put(kit.boulder(r, Math.round(x * 9) + 50, { flat: 1.2 }), [x, -0.02, z]);
    kit.surf([x, z], r * 1.05, 0, 30);
  }

  // ── the ship ──
  const S: Vec3 = [1.32, 0, -0.55];
  const SIZE = 0.62;
  const COURSE = -1.24;
  const rides = { pivot: [S[0], 0.05, S[2]] as Vec3, axis: [Math.sin(COURSE), 0, Math.cos(COURSE)] as Vec3, swing: 0.035, move: [0, 0.025, 0] as Vec3, beats: 3 };
  const aboard = (x: number, y: number, z: number): Vec3 => [S[0] + SIZE * (x * Math.cos(COURSE) + z * Math.sin(COURSE)), S[1] + SIZE * y, S[2] + SIZE * (z * Math.cos(COURSE) - x * Math.sin(COURSE))];
  const vessel = scene.part(rides);
  const { hull, rig, side, deck } = ship(kit, { hull: "wood", stripe: "cloth", sail: "wall", masts: [[-0.8, 2.5, 0.82], [0.3, 3.05, 1]], furled: true, guns: [-0.5, -0.12, 0.62], thick: 1.35, lit: "lit2" });
  scene.put(hull, S, { yaw: COURSE, size: SIZE, part: vessel });
  scene.put(rig, S, { yaw: COURSE, size: SIZE, part: vessel });
  scene.put(new Thing().with(kit.barrel(0.24), [-0.18, deck(0), -0.1]).with(person(kit, { coat: "cloth", legs: "black", skin, hat: "cap", hatMat: "black", wave: true }), [0.05, deck(-1.1), -1.05], 0.9, 1.05), S, { yaw: COURSE, size: SIZE, part: vessel });
  scene.lamp(aboard(0, 1.12, -1.6), { reach: 0.8, power: 0.9, group: 1, halo: 0.35, part: vessel });
  const MAST = aboard(0, 3.0, 0.3);
  const flag = scene.part({ ...rides });
  const [FW, FH] = [0.6, 0.4];
  for (let x = 0; x <= FW; x += 0.03)
    for (let y = 0; y <= FH; y += 0.03) {
      const [u, v] = [x - FW * 0.5, FH * 0.56 - y];
      const bone = Math.abs(Math.abs(Math.abs(u) * 0.45 - 0.035) - Math.abs(v + 0.115)) < 0.02 && Math.abs(u) < 0.17;
      const face = (flat(u, v - 0.02) < 0.098 || (Math.abs(u) < 0.055 && v < 0 && v > -0.095)) && !(flat(Math.abs(u) - 0.045, v - 0.015) < 0.03);
      for (const f of [-1, 1]) scene.disc({ at: [MAST[0] + 0.03 + x, MAST[1] - 0.74 - y, MAST[2] + 0.04 * Math.sin(x * 11)], faces: [-0.3 * Math.cos(x * 11), 0.12, f], r: 0.024, mat: bone || face ? white : black, part: flag, tone: 1.1 + 0.12 * Math.cos(x * 11) });
    }

  // Someone has to walk the plank.
  const PLANK = 0.34;
  scene.put(new Thing().add(box(side(PLANK) + 0.3, deck(PLANK) + 0.12, PLANK, 0.46, 0.028, 0.1, 0.01), { mat: wood, tone: 1.2 }), S, { yaw: COURSE, size: SIZE, part: vessel });
  const end = aboard(side(PLANK) + 0.6, deck(PLANK) + 0.15, PLANK);
  const sailor = scene.part({ ...rides });
  scene.put(person(kit, { coat: "white", legs: "water", skin, hat: "none" }).add(sphere(0, 0.4, -0.01, 0.056), kit.mat("roof")), end, { yaw: 0.5, size: 0.82, part: sailor });

  // The gun that still works.
  const GUN = aboard(side(-0.12) - 0.05, 0.25, -0.12);
  const ball = scene.part({ pivot: GUN, axis: [1, 0, 0] });
  scene.add(sphere(...GUN, 0.045), { mat: black, tone: 1.2 }, { part: ball });
  const HIT: Vec3 = [1.72, -0.42, 1.42];

  // ── on the beach: a chest under a cross, a digger, a barrel somebody lives in, a crab ──
  const chest = scene.part({ pivot: CHEST, axis: [0, 1, 0], shown: [0, 0.32, 0], near: { reach: 0.4, at: [CHEST[0], CHEST[1], CHEST[2]], move: [0, 0.09, 0], stays: 0.8 } });
  const LID: Vec3 = [CHEST[0], CHEST[1] - 0.14, CHEST[2] - 0.1];
  const lid = scene.part({ pivot: LID, axis: [1, 0, 0], shown: [0, 0.32, 0], near: { reach: 0.4, at: [CHEST[0], CHEST[1], CHEST[2]], move: [0, 0.09, 0], stays: 0.8 } });
  const strap = (x: number) => Math.abs(Math.abs(x - CHEST[0]) - 0.1) < 0.02 || Math.abs(x - CHEST[0]) > 0.152;
  scene.add(without(box(CHEST[0], CHEST[1] - 0.23, CHEST[2], 0.17, 0.09, 0.105, 0.012), box(CHEST[0], CHEST[1] - 0.17, CHEST[2], 0.14, 0.06, 0.075)), (x, y) => (strap(x) || y > CHEST[1] - 0.16 ? brass : { mat: wood, tone: 0.95 }), { part: chest });
  scene.add(uneven(ellipsoid(CHEST[0], CHEST[1] - 0.19, CHEST[2], 0.14, 0.07, 0.075), 0.03, 16, 4), gold, { part: chest });
  scene.add(shape((x, y, z) => Math.max(flat(y - LID[1], z - CHEST[2]) - 0.106, LID[1] - y, Math.abs(x - CHEST[0]) - 0.172), [CHEST[0], LID[1] + 0.04, CHEST[2]], 0.21), (x) => (strap(x) ? brass : { mat: wood, tone: 1.1 }), { part: lid });
  const D = on(-1.28, 1.06);
  const digger = scene.part({ pivot: D, axis: [0, 0, 1] });
  scene.put(
    person(kit, { coat: "white", legs: "roof", skin, hat: "none" })
      .add(melted(0.02, ellipsoid(0, 0.4, -0.005, 0.063, 0.04, 0.063), sphere(-0.05, 0.38, -0.05, 0.02)), red)
      .add(together(capsule([-0.1, 0.17, 0.03], [0.02, 0.22, 0.15], 0.02), capsule([0.1, 0.17, 0.03], [0.02, 0.27, 0.1], 0.02)), white)
      .add(pole([0.02, 0.34, 0.06], [0.03, 0.02, 0.24], 0.013), wood)
      .add(ellipsoid(0.03, -0.01, 0.26, 0.05, 0.07, 0.02), iron),
    D,
    { yaw: 1.45, size: 1.2, part: digger, looks: 0.8 }
  );
  const B = on(-1.78, 0.72);
  scene.put(new Thing().add(without(cylinder(0, 0.17, 0, 0.14, 0.17, 0.02), cylinder(0, 0.25, 0, 0.11, 0.14)), (x, y, z) => (Math.abs(y - 0.08) < 0.018 || Math.abs(y - 0.27) < 0.018 ? iron : { mat: wood, tone: fract((Math.atan2(z, x) / 6.2832) * 11) < 0.16 ? 0.7 : 1.05 })), B);
  const monkey = scene.part({ pivot: [B[0], B[1] + 0.3, B[2]], axis: [0, 1, 0], shown: [0, 0.34, 0], near: { reach: 0.36, at: [B[0], B[1] + 0.3, B[2]], move: [0, 0.13, 0], stays: 0.8 } });
  const fur = kit.mat("fur", { surface: "wood", gain: 1.15, glow: 0.35 });
  scene.put(
    person(kit, { coat: fur, legs: fur, skin: fur, hat: "none", wave: true })
      .add(ellipsoid(0, 0.355, 0.035, 0.045, 0.045, 0.035), sand)
      .add(together(sphere(-0.062, 0.375, 0, 0.026), sphere(0.062, 0.375, 0, 0.026)), sand)
      .add(together(sphere(-0.02, 0.375, 0.068, 0.012), sphere(0.02, 0.375, 0.068, 0.012)), black),
    [B[0], B[1] - 0.24, B[2]],
    { yaw: 0.4, size: 1.3, part: monkey, looks: 1 }
  );
  const cover = scene.part({ pivot: [B[0], B[1] + 0.35, B[2]], axis: [0, 0, 1], near: { reach: 0.36, at: [B[0], B[1] + 0.3, B[2]], move: [0, 0.13, 0], stays: 0.8 } });
  scene.add(cylinder(B[0], B[1] + 0.35, B[2], 0.145, 0.016, 0.008), { mat: wood, tone: 1.2 }, { part: cover });
  const C = on(-0.22, 0.98);
  const crab = scene.part({ pivot: C, axis: [0, 1, 0], near: { reach: 0.32, move: [0.13, -0.02, -0.05], stays: 0.5 } });
  const shell = kit.mat("shell", { surface: "bloom", gain: 1, grain: 0.08 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.07, 0, 0.1, 0.055, 0.075), shell)
      .add(together(...[-1, 1].flatMap((s) => [-0.05, 0, 0.05].map((z) => capsule([s * 0.08, 0.06, z], [s * 0.15, 0.01, z * 1.4], 0.013)))), { mat: shell, tone: 0.8 })
      .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.08, 0.08, 0.05], [s * 0.13, 0.12, 0.1], 0.016), sphere(s * 0.12, 0.15, 0.11, 0.036)))), { mat: shell, tone: 1.15 })
      .add(together(sphere(-0.03, 0.14, 0.05, 0.017), sphere(0.03, 0.14, 0.05, 0.017)), black),
    C,
    { yaw: 0.3, part: crab }
  );

  // ── a landing stage with a parrot, and a fin that goes round and round ──
  for (const x of [0.34, 0.64, 0.94]) for (const z of [0.18, 0.42]) scene.add(pole([x, -0.4, z], [x, 0.24, z], 0.03), dark);
  scene.add(box(0.62, 0.19, 0.3, 0.4, 0.025, 0.16, 0.008), (x) => ({ mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.6 : 1.1 }));
  scene.add(pole([0.98, 0.1, 0.44], [0.98, 0.56, 0.44], 0.035), dark);
  const P: Vec3 = [0.98, 0.57, 0.44];
  const parrot = scene.part({ pivot: [P[0] - 0.55, P[1], P[2] - 0.3], axis: [0, 1, 0] });
  scene.put(kit.bird("cloth", "grass", "brass"), P, { yaw: 0.6, size: 1.35, part: parrot });
  const F: Vec3 = [1.18, 0, 1.12];
  const FAR = 0.42;
  const grey = kit.mat("shark", { surface: "metal", gain: 1, grain: 0.05 });
  const fin = (x: number, y: number, z: number, h: number, w: number) => shape((px, py, pz) => { const [u, v] = [pz - z, (py - y) / h]; return Math.max(Math.abs(px - x) - 0.017, -v * h, (v - 1) * h, u - w * (0.5 - 0.9 * v), -w * (0.5 + 0.62 * v * v) - u) * 0.7; }, [x, y + h / 2, z - w * 0.3], Math.max(h, w));
  const hunts = scene.follower({ home: F, front: [1, 0, 0], from: [0.55, 0, 0.95], to: [2.1, 0, 1.5], speed: 1.15, circles: 0.36, round: { through: ringOf(F, FAR), laps: 1 } });
  scene.put(new Thing().add(together(fin(0, 0, 0, 0.24, 0.24), fin(0, 0, -0.42, 0.12, 0.12)), { mat: grey, tone: 1 }), [F[0], 0.02, F[2]], { yaw: Math.PI / 2, part: scene.part({ pivot: F, with: { who: hunts } }) });
  const R = 0.5;
  const shark = scene.part({ pivot: [F[0], -0.1, F[2]], axis: [0, 0, 1], shown: [0, 1, 0], away: true, with: { who: hunts } });
  const body = new Thing()
    .add(melted(0.05, ellipsoid(0, 0, 0.02, 0.085, 0.09, 0.24), ellipsoid(0, 0.01, -0.2, 0.035, 0.045, 0.14)), (_x, y) => ({ mat: y < -0.025 ? white : grey, tone: 1 }))
    .add(together(fin(0, 0.06, 0.02, 0.12, 0.13), fin(0, -0.01, -0.32, 0.14, 0.09)), grey)
    .add(ellipsoid(0, -0.045, 0.19, 0.05, 0.022, 0.05), red)
    .add(together(sphere(-0.066, 0.025, 0.15, 0.016), sphere(0.066, 0.025, 0.15, 0.016)), black);
  // It swims on its back down there, so that it comes up the right way round.
  scene.put(leaning(body, [0, 0, 1], Math.PI), [F[0], -0.1 - R, F[2]], { yaw: Math.PI / 2, size: 1.25, part: shark });

  const spray = kit.mat("splash");
  const flash = [kit.mat("flash", { surface: "light", gain: 1.15, glow: 1, soft: true }), kit.mat("smoke")];
  const splash = (at: Vec3, count = 150, speed = 1.5, who?: number) => scene.burst({ at: [at[0], 0.06, at[2]], who, count, mat: spray, r: 0.036, speed, gravity: 2.7, seconds: 1.2, spread: 0.45, wide: 0.08, light: [1, 0.9, 0, 0] });
  const [atHit, atSailor, up, down] = [splash([HIT[0], 0, HIT[2]], 200, 1.9), splash([end[0], 0, end[2] + 0.12], 130), splash([F[0] + R * 0.94, 0, F[2]], 130, 1.5, hunts), splash([F[0] - R * 0.94, 0, F[2]], 130, 1.5, hunts)];
  const digs = scene.burst({ at: [CHEST[0] - 0.05, CHEST[1] + 0.03, CHEST[2]], count: 90, mat: sand, r: 0.03, speed: 1.1, gravity: 2.4, seconds: 1, spread: 0.7, wide: 0.12, light: [1, 1, 0.2, 0] });
  const coins = scene.burst({ at: [CHEST[0], CHEST[1] + 0.16, CHEST[2]], count: 90, mat: gold, r: 0.028, speed: 1.5, gravity: 2.2, seconds: 1.5, spread: 0.55, wide: 0.08, light: [1, 1, 0, 0] });
  const bang = scene.burst({ at: aboard(side(-0.12) + 0.22, 0.26, -0.12), count: 90, mat: flash, r: 0.055, speed: 0.9, gravity: -0.25, seconds: 1.3, spread: 0.35, wide: 0.03, way: [0.32, 0.16, 1], light: [1, 1, 0, 0] });

  const SHOT = 3.6;
  const drop = 4.4;
  scene.spot("Dig up the treasure", [CHEST[0] - 0.1, CHEST[1] + 0.12, CHEST[2]], 0.3, act.swing(digger, 1.6, { turn: 0.35 }), act.burst(digs, 0.3), act.burst(digs, 0.95), act.go(chest, 6, { move: [0, 0.32, 0], after: 0.3 }), act.go(lid, 6, { move: [0, 0.32, 0], after: 0.3 }), act.go(lid, 3.2, { turn: -1.9, after: 1.5 }), act.burst(coins, 2.3), act.hop(digger, 0.5, 0.16, { after: 2.5 }), act.hop(digger, 0.5, 0.16, { after: 3.1 }));
  scene.spot("Fire the ship's cannon", GUN, 0.32, act.burst(bang), act.go(ball, SHOT, { move: [HIT[0] - GUN[0], HIT[1] - GUN[1], HIT[2] - GUN[2]] }), act.bow(ball, SHOT * 0.38, [0, 0.6, 0]), act.bow(ball, SHOT * 0.38, [0, -0.3, 0], SHOT * 0.62), act.burst(atHit, SHOT * 0.32), act.swing(vessel, 1.6, { turn: -0.07 }), act.swing(flag, 1.6, { turn: -0.07 }), act.swing(sailor, 1.6, { turn: -0.07 }));
  scene.spot("Raise or lower the pirate flag", [MAST[0] + 0.3, MAST[1] - 0.6, MAST[2]], 0.36, act.flip(flag, 1.4, { move: [0, 0.68, 0] }));
  scene.spot("Make the sailor walk the plank", [end[0], end[1] + 0.2, end[2]], 0.24, act.hop(sailor, 0.4, 0.08), act.hop(sailor, 0.45, 0.14, { after: 0.42 }), act.go(sailor, drop, { move: [0.04, -0.82, 0.12], after: 0.88 }), act.bow(sailor, drop * 0.38, [0, 0.4, 0], 0.88), act.burst(atSailor, 0.88 + drop * 0.27));
  scene.spot("Feed the shark", { who: hunts, at: [F[0], 0.1, F[2]] }, 0.42, act.spin(shark, 2.2, 1), act.burst(up, 0.62), act.burst(down, 1.5));
  scene.spot("Look inside the barrel", [B[0], B[1] + 0.2, B[2]], 0.24, act.go(monkey, 3.2, { move: [0, 0.4, 0] }), act.swing(monkey, 2, { turn: 0.7, after: 0.9 }), act.go(cover, 3.2, { move: [0, 0.4, 0] }), act.swing(cover, 2, { turn: 0.25, after: 0.6 }));
  scene.spot("Set the parrot flying", [P[0], P[1] + 0.16, P[2]], 0.24, act.spin(parrot, 3.4, 1, { move: [0, 0.5, 0] }));
  scene.spot("Poke the crab", [C[0], C[1] + 0.08, C[2]], 0.18, act.go(crab, 3.4, { move: [0.26, -0.06, -0.12], turn: 0.3 }), ...[0, 0.3, 0.6, 0.9, 2.2, 2.5, 2.8].map((t) => act.hop(crab, 0.28, 0.035, { after: t })));
  scene.spot("Switch the skull's eyes", [K[0] + 0.14, K[1] + 0.94, K[2] + 0.5], 0.36, act.lamps(0));
  scene.spot("Light or put out the torches", [K[0] + 0.16, K[1] + 0.3, K[2] + 0.66], 0.26, act.lamps(1));
  return scene;
}
