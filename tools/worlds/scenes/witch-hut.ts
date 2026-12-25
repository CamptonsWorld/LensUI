import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf } from "../animals";
import { comes, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

export function witchHut(): Scene {
  const scene = new Scene("witch-hut", "Hut on chicken legs", { rock: "#6E6584", grass: "#5C8E5E", wall: "#E6D2B0", roof: "#7A3E66", wood: "#8A5A48", water: "#6AE08C", light: "#FFC45C", pine: "#2C5A54", cloth: "#D84878", bloom: "#FF9A3C", metal: "#6F7694", snow: "#F2ECFF" });
  scene.about = "A crooked house that stands up on chicken legs, and a cat that rows to your pointer in a mortar.";
  scene.words = "witch baba yaga halloween forest spooky magic pumpkins skull";
  scene.view = { yaw: 0.36, pitch: 0.22, distance: 17, target: [0, 0.8, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("soft-rose-smoke", { stops: ["#120A20", "#221238", "#3E2354", "#6A3A72", "#A4628C"], brightness: 0.85 });
  const kit = new Kit(scene, 1313);
  const [wood, dark, iron, bone, black, brew, mossy] = [kit.mat("wood"), kit.mat("dark"), kit.mat("iron"), kit.mat("white"), kit.mat("black"), kit.mat("brew", { surface: "water", gain: 1.0, glow: 0.85, group: 1 }), kit.mat("leaf")];
  const hay = kit.mat("hay", { surface: "light", gain: 0.62, grain: 0.25 });
  // The flames under the cauldron burn orange here: the cloth of this scene is pink.
  kit.mat("fire", { surface: "bloom", gain: 1.1, glow: 0.8, group: 1, soft: true });
  const island = kit.island({ r: 1.72, long: 1.42, seed: 21, uneven: 0.16, hill: (x, z) => 0.05 * noise(x * 1.2, 1, z * 1.2) + 0.12 * clamp(1 - flat(x - 0.3, z + 0.4) / 1.2, 0, 1), deep: 0.85, paint: (x, z) => (Math.abs(x - 0.72 - 0.3 * Math.sin(z * 1.7)) < 0.17 && z > 0.2 ? { mat: kit.mat("soil"), tone: 1.25 } : null), top: "grass" });
  const at = (x: number, z: number): Vec3 => [x, island.ground(x, z), z];

  // ── the hut: crooked planks, a tall bent roof, all in one part so that it can stand up ──
  const H = at(0.32, -0.42);
  const REST = 0.3;
  /** It gets up a little when somebody comes near, and all the way when they wake it. */
    const peeps = { reach: 0.85, move: [0, 0.07, 0] as Vec3, at: [H[0], H[1] + 1, H[2]] as Vec3, stays: 1 };
  const hut = scene.part({ pivot: [H[0], H[1] + REST, H[2]], axis: [0, 0, 1], swing: 0.012, beats: 2, near: peeps });
  const B: Vec3 = [H[0], H[1] + REST, H[2]];
  const planks = (x: number, y: number, z: number, nx: number) => {
    const u = Math.abs(nx) > 0.6 ? z : x;
    const row = Math.floor((y - B[1]) / 0.1 + 0.12 * Math.sin(u * 3));
    return { mat: wood, tone: fract((y - B[1]) / 0.1 + 0.12 * Math.sin(u * 3)) < 0.14 ? 0.55 : 0.9 + 0.3 * shadeOf(row, Math.floor(u / 0.5 + row * 0.37)) };
  };
  const [W, D, T] = [0.66, 0.52, 0.72];
  const body = shape((x, y, z) => {
    const lean = 0.07 * (y - B[1]);
    const wide = 1 + 0.1 * (y - B[1]);
    return Math.max(Math.abs(x - B[0] - lean) - W * wide, Math.abs(z - B[2]) - D * wide, B[1] - y, y - B[1] - T - 0.04) * 0.75;
  }, [B[0], B[1] + 0.4, B[2]], 1.0);
  const DOOR: Vec3 = [B[0] + 0.24, B[1] + 0.02, B[2] + D + 0.02];
  const L: Vec3 = [B[0] - 0.28, B[1] + 0.42, B[2] + D + 0.02];
  scene.add(without(body, box(L[0], L[1], L[2], 0.15, 0.15, 0.1), box(DOOR[0], DOOR[1] + 0.27, DOOR[2], 0.145, 0.27, 0.1)), planks, { part: hut });
  const cosy = kit.mat("cosy", { surface: "light", gain: 1.0, glow: 0.8, group: 0 });
  scene.add(box(L[0], L[1], L[2] - 0.05, 0.15, 0.15, 0.012), cosy, { part: hut, shadow: false });
  scene.add(together(box(L[0], L[1], L[2] + 0.015, 0.014, 0.15, 0.014), box(L[0], L[1], L[2] + 0.015, 0.15, 0.014, 0.014), box(L[0], L[1] - 0.17, L[2] + 0.05, 0.2, 0.02, 0.05, 0.006), box(L[0] - 0.165, L[1], L[2] + 0.02, 0.02, 0.17, 0.02), box(L[0] + 0.165, L[1], L[2] + 0.02, 0.02, 0.17, 0.02), box(L[0], L[1] + 0.165, L[2] + 0.02, 0.18, 0.02, 0.02)), { mat: wood, tone: 1.35 }, { part: hut });
  scene.add(box(DOOR[0], DOOR[1] + 0.27, DOOR[2] - 0.06, 0.14, 0.265, 0.012), { mat: cosy, tone: 0.8 }, { part: hut, shadow: false });
  scene.lamp([L[0], L[1], L[2] + 0.34], { reach: 0.95, power: 1.2, part: hut, halo: 0.25 });
  scene.lamp([DOOR[0], DOOR[1] + 0.24, DOOR[2] + 0.4], { reach: 0.7, power: 0.5, part: hut });
  // A roof of moss and thatch with a bent tip.
  const thatch = kit.mat("thatch", { surface: "roof", gain: 1.25, grain: 0.2 });
  const roof = shape((x, y, z) => {
    const v = clamp((y - B[1] - T + 0.16) / 1.3, 0, 1);
    const bend = 0.34 * v * v;
    const [u, w] = [x - B[0] - 0.05 - bend, z - B[2]];
    const wide = 1 - v ** 0.72;
    const round = Math.max(Math.abs(u) - (W + 0.26) * wide - 0.03, Math.abs(w) - (D + 0.24) * wide - 0.03, flat(u / 1.12, w) - (W + 0.3) * (wide + 0.12));
    return Math.max(round, B[1] + T - 0.16 - 0.05 * Math.sin(x * 9) - y, y - B[1] - T - 1.13) * 0.5;
  }, [B[0] + 0.12, B[1] + T + 0.45, B[2]], 1.35);
  scene.add(roof, (x, y, z, _nx, ny) => {
    if (noise(x * 3.2, y * 3.2, z * 3.2 + 4) > 0.34 && ny > 0.1) return { mat: mossy, tone: 1.05 + 0.25 * noise(x * 12, y * 12, z * 12) };
    const row = (y - B[1]) / 0.13 + 0.25 * Math.sin(Math.atan2(z - B[2], x - B[0]) * 7);
    return { mat: thatch, tone: fract(row) < 0.22 ? 0.6 : 0.9 + 0.25 * noise(x * 14, y * 3, z * 14) };
  }, { part: hut });
  const POT: Vec3 = [B[0] - 0.3, B[1] + T + 0.36, B[2] + 0.02];
  scene.add(together(tipped(box(POT[0], POT[1] + 0.12, POT[2], 0.075, 0.26, 0.075, 0.01), POT, [0, 0, 1], 0.16), tipped(cylinder(POT[0], POT[1] + 0.42, POT[2], 0.06, 0.06), POT, [0, 0, 1], 0.16)), (x, y, z) => ({ mat: kit.mat("stone"), tone: 0.8 + 0.3 * noise(x * 11, y * 11, z * 11) }), { part: hut });
  scene.put(kit.smoke(14, "smoke", 0.05), [POT[0] - 0.08, POT[1] + 0.5, POT[2]]);

  // The door, and who looks out of it.
  const door = scene.part({ pivot: [DOOR[0] - 0.14, DOOR[1] + 0.26, DOOR[2] + 0.01], axis: [0, 1, 0], near: peeps });
  scene.add(shape((x, y, z) => { const [u, v] = [Math.abs(x - DOOR[0]), y - DOOR[1]]; return Math.max(u - 0.14, -v, v - 0.42 - Math.sqrt(clamp(0.0196 - u * u, 0, 1)) * 0.9, Math.abs(z - DOOR[2] - 0.01) - 0.02) * 0.8; }, [DOOR[0], DOOR[1] + 0.27, DOOR[2]], 0.33), (x, y) => (Math.hypot(x - DOOR[0] - 0.09, y - DOOR[1] - 0.25) < 0.024 ? { mat: iron, tone: 1.6 } : { mat: kit.mat("roof"), tone: fract((x - DOOR[0]) / 0.07) < 0.15 ? 0.7 : 1.1 }), { part: door });

  // Chicken legs, folded away under the hut until it stands up.
  const leg = kit.mat("leg", { surface: "bloom", gain: 1.1, glow: 0.5, grain: 0.1 });
  const RISE = 0.72;
  const legs = [-1, 1].map((s) => {
    const K: Vec3 = [B[0] + s * 0.32, B[1] - 0.02, B[2] + 0.08];
    const part = scene.part({ pivot: K, axis: [0, 0, 1], shown: [0, 0.6, 0.2], near: peeps });
    // Thigh, shin and toes hang down into the ground and rise with the hut by the same way.
    scene.add(melted(0.03, ellipsoid(K[0], K[1] - 0.08, K[2] - 0.02, 0.13, 0.17, 0.14)), (x, y, z) => ({ mat: kit.mat("feathers", { surface: "snow", gain: 1.0, glow: 0.45 }), tone: 0.8 + 0.3 * Math.abs(Math.sin(x * 40 + y * 30 + z * 20)) }), { part });
    scene.add(melted(0.025, capsule([K[0], K[1] - 0.16, K[2]], [K[0] + s * 0.05, K[1] - 0.44, K[2] - 0.12], 0.042), capsule([K[0] + s * 0.05, K[1] - 0.44, K[2] - 0.12], [K[0] + s * 0.05, K[1] - RISE - REST + 0.06, K[2] + 0.02], 0.036), ...[-0.75, 0, 0.75].map((a) => capsule([K[0] + s * 0.05, K[1] - RISE - REST + 0.05, K[2] + 0.02], [K[0] + s * 0.05 + Math.sin(a) * 0.22, K[1] - RISE - REST + 0.04, K[2] + 0.02 + Math.cos(a) * 0.22], 0.028)), capsule([K[0] + s * 0.05, K[1] - RISE - REST + 0.05, K[2] + 0.02], [K[0] + s * 0.05, K[1] - RISE - REST + 0.04, K[2] - 0.12], 0.024)), (_x, y) => ({ mat: leg, tone: fract(y / 0.05) < 0.25 ? 0.7 : 1.05 }), { part });
    return part;
  });
  // A nest of straw where it sleeps.
  scene.add(shape((x, y, z) => { const r = flat((x - H[0]) / 1.25, z - H[2]); return Math.max(Math.hypot(r - 0.62, (y - H[1] - 0.1) * 0.9) - 0.16 - 0.03 * noise(x * 14, y * 14, z * 14), H[1] - 0.12 - y) * 0.7; }, [H[0], H[1] + 0.1, H[2]], 1.05), (x, y, z) => ({ mat: hay, tone: 0.8 + 0.5 * Math.abs(noise(x * 9 + y * 20, y * 6, z * 9)) }));

  // ── the witch and the cauldron ──
  const C = at(-0.98, 0.5);
  scene.put(kit.flames(0.24, 0.17, { count: 60, sparks: 14 }), [C[0], C[1] + 0.02, C[2]]);
  for (let i = 0; i < 5; i++) { const a = i * 1.257; scene.add(pole([C[0] + Math.cos(a) * 0.24, C[1] + 0.03, C[2] + Math.sin(a) * 0.24], [C[0] - Math.cos(a) * 0.06, C[1] + 0.08, C[2] - Math.sin(a) * 0.06], 0.03), { mat: wood, tone: 0.6 }); }
  const K: Vec3 = [C[0], C[1] + 0.42, C[2]];
  const cauldron = scene.part({ pivot: K, axis: [0, 0, 1], swing: 0.02, beats: 5 });
  scene.add(without(melted(0.02, ellipsoid(K[0], K[1], K[2], 0.28, 0.22, 0.28), tipped(ring(K[0], K[1] + 0.17, K[2], 0.23, 0.03), K, [1, 0, 0], 0)), cylinder(K[0], K[1] + 0.2, K[2], 0.2, 0.12)), { mat: iron, tone: 1.15 }, { part: cauldron });
  scene.add(cylinder(K[0], K[1] + 0.13, K[2], 0.215, 0.02), (x, _y, z) => ({ mat: brew, tone: 0.75 + 0.5 * Math.abs(noise(x * 9, 1, z * 9)) }), { part: cauldron, shadow: false });
  for (const a of [0.5, 2.6, 4.7]) scene.add(capsule([K[0] + Math.cos(a) * 0.18, K[1] - 0.14, K[2] + Math.sin(a) * 0.18], [K[0] + Math.cos(a) * 0.24, C[1] + 0.02, K[2] + Math.sin(a) * 0.24], 0.026), { mat: iron, tone: 1 });
  scene.lamp([K[0], K[1] + 0.34, K[2]], { reach: 0.95, power: 0.9, group: 1, halo: 0.5 });
  scene.put(kit.bubbles(20, 0.14), [K[0], K[1] + 0.14, K[2]]);
  scene.put(kit.steam(14, 0.12), [K[0], K[1] + 0.16, K[2]]);
  const S = at(-1.54, 0.66);
  scene.put(person(kit, { coat: "roof", legs: "dark", skin: kit.mat("skin", { surface: "wall", gain: 1.0, glow: 0.2 }), hat: "none" }).add(together(cylinder(0, 0.415, 0, 0.125, 0.01, 0.006), cone(0, 0.5, 0, 0.066, 0.02, 0.09), tipped(cone(0.02, 0.62, 0, 0.026, 0.003, 0.05), [0, 0.58, 0], [0, 0, 1], -0.6)), { mat: dark, tone: 1.2 }).add(cylinder(0, 0.435, 0, 0.069, 0.014), kit.mat("cloth")), S, { yaw: 1.25, size: 1.5 });
  const SPOON: Vec3 = [K[0] - 0.03, K[1] + 0.13, K[2]];
  const spoon = scene.part({ pivot: SPOON, axis: [0, 1, 0], near: { reach: 0.36, turn: 0.8 } });
  scene.add(pole([SPOON[0] + 0.1, SPOON[1] - 0.02, SPOON[2]], [SPOON[0] - 0.2, SPOON[1] + 0.4, SPOON[2] + 0.06], 0.021), { mat: wood, tone: 1.4 }, { part: spoon });

  // ── a cat who rows through the air in a mortar, a crow on a skull post, an owl, pumpkins, mushrooms ──
  const M = at(1.42, 0.42);
  const oak = kit.mat("oak", { surface: "wood", gain: 1.25, glow: 0.32 });
  const plume = kit.mat("plume", { surface: "metal", gain: 0.5, glow: 0.16 });
  const sitting = catOf(kit, { coat: plume, eyes: "brass", nose: "cloth", whiskers: bone, pose: "sits" });
  const aloft: Vec3 = [M[0], M[1] + 0.05, M[2]];
  const { who: rower } = comes(
    scene,
    new Thing()
      .add(without(shape((x, y, z) => Math.max(flat(x, z) - 0.13 - 0.1 * clamp(y / 0.34, 0, 1), -y, y - 0.34) * 0.85, [0, 0.17, 0], 0.32), cylinder(0, 0.28, 0, 0.17, 0.16)), (_x, y) => ({ mat: oak, tone: Math.abs(y - 0.1) < 0.018 || Math.abs(y - 0.29) < 0.018 ? 0.6 : 1.05 }))
      .with(sitting.body, [0, 0.12, 0], 0, 0.85)
      .with(sitting.head, [sitting.neck[0] * 0.85, 0.12 + sitting.neck[1] * 0.85, sitting.neck[2] * 0.85], 0, 0.85),
    aloft,
    { yaw: 0.5, size: 1.25, rocks: 0.07, bobs: 0.03, beats: 6, from: [-2.1, 0.2, 1.7], to: [2.1, 3, 1.75], speed: 1.8, strolls: 13 }
  );
  // It rows with the pestle.
  const lock: Vec3 = [aloft[0] + 0.26 * Math.cos(0.5), aloft[1] + 0.42, aloft[2] - 0.26 * Math.sin(0.5)];
  const pestle = scene.part({ pivot: lock, axis: [Math.cos(0.5), 0, -Math.sin(0.5)], swing: 0.5, start: 0.4, with: { who: rower, pace: 6 } });
  scene.put(new Thing().add(together(capsule([0.02, -0.3, 0], [0, 0.34, 0], 0.027), uneven(ellipsoid(0.025, -0.34, 0, 0.048, 0.085, 0.048), 0.01, 12, 2)), { mat: oak, tone: 1.3 }), lock, { yaw: 0.5, size: 1.15, part: pestle });
  const post = at(1.08, 1.02);
  scene.add(pole([post[0], post[1] - 0.05, post[2]], [post[0], post[1] + 0.42, post[2]], 0.026), { mat: wood, tone: 0.8 });
  scene.add(melted(0.02, sphere(post[0], post[1] + 0.49, post[2], 0.082), box(post[0], post[1] + 0.42, post[2] + 0.03, 0.045, 0.03, 0.04, 0.012)), (x, y, z) => (z > post[2] + 0.04 && (Math.hypot(Math.abs(x - post[0]) - 0.034, y - post[1] - 0.49) < 0.022 || (Math.abs(y - post[1] - 0.42) < 0.007)) ? { mat: kit.mat("lit2"), tone: 1 } : { mat: bone, tone: 1 }));
  const CROW: Vec3 = [post[0], post[1] + 0.565, post[2]];
  const crow = scene.part({ pivot: CROW, axis: [0, 1, 0], swing: 0.3, beats: 2 });
  scene.put(kit.bird(plume, plume, "brass"), CROW, { yaw: -0.5, size: 1.15, part: crow, looks: 1.1 });
  for (const [x, z, r] of [[0.12, 1.02, 0.15], [-0.14, 1.14, 0.1], [1.7, 0.84, 0.12]] as const) {
    const p = at(x, z);
    scene.add(shape((X, y, Z) => { const a = Math.atan2(Z - p[2], X - p[0]); return ellipsoid(p[0], p[1] + r * 0.75, p[2], r * (1 + 0.05 * Math.abs(Math.cos(a * 4))), r * 0.82, r * (1 + 0.05 * Math.abs(Math.cos(a * 4)))).dist(X, y, Z) * 0.85; }, [p[0], p[1] + r * 0.75, p[2]], r * 1.12), (X, _y, Z) => ({ mat: kit.mat("bloom"), tone: 0.75 + 0.35 * Math.abs(Math.cos(Math.atan2(Z - p[2], X - p[0]) * 4)) }));
    scene.add(capsule([p[0], p[1] + r * 1.4, p[2]], [p[0] + 0.03, p[1] + r * 1.85, p[2]], 0.018), mossy);
  }
  // Bare trees with an owl.
  const branch = (from: Vec3, turn: number, tall: number) => {
    const p = (u: number, x: number, z = 0): Vec3 => [from[0] + (x * Math.cos(turn) - z * Math.sin(turn)) * tall, from[1] + u * tall, from[2] + (x * Math.sin(turn) + z * Math.cos(turn)) * tall];
    scene.add(melted(0.03, pole(p(-0.06, 0), p(0.5, 0.05), 0.075, 0.05), pole(p(0.5, 0.05), p(0.95, -0.12), 0.05, 0.022), pole(p(0.42, 0.04), p(0.74, 0.32), 0.036, 0.016), pole(p(0.62, 0.0), p(0.86, 0.12, 0.2), 0.03, 0.012), pole(p(0.34, 0.03), p(0.6, -0.28, 0.06), 0.034, 0.014), pole(p(0.82, -0.07), p(1.14, 0.1), 0.02, 0.008), pole(p(0.6, -0.26, 0.05), p(0.82, -0.3), 0.016, 0.007)), { mat: wood, tone: 0.72 });
    return p;
  };
  const tree = branch(at(-1.5, -0.86), 0.2, 1.75);
  branch(at(1.72, -0.66), 2.6, 1.35);
  const perch = tree(0.6, -0.27, 0.05);
  const OWL: Vec3 = [perch[0] - 0.02, perch[1] + 0.02, perch[2] + 0.02];
  const owl = scene.part({ pivot: [OWL[0], OWL[1] + 0.12, OWL[2]], axis: [0, 1, 0] });
  const down = kit.mat("down", { surface: "wood", gain: 1.3, glow: 0.24 });
  scene.add(ellipsoid(OWL[0], OWL[1] + 0.09, OWL[2], 0.075, 0.105, 0.07), (_x, y, z) => ({ mat: down, tone: z > OWL[2] + 0.02 ? (fract(y / 0.03) < 0.4 ? 0.9 : 1.4) : 0.8 }));
  scene.add(together(sphere(OWL[0], OWL[1] + 0.21, OWL[2], 0.072), ...[-1, 1].map((s) => cone(OWL[0] + s * 0.045, OWL[1] + 0.285, OWL[2], 0.02, 0.002, 0.03))), { mat: down, tone: 1 }, { part: owl });
  for (const s of [-1, 1]) scene.add(sphere(OWL[0] + s * 0.03, OWL[1] + 0.22, OWL[2] + 0.055, 0.025), (x, y) => (Math.hypot(x - OWL[0] - s * 0.03, y - OWL[1] - 0.22) < 0.011 ? { mat: black, tone: 1 } : { mat: cosy, tone: 1.1 }), { part: owl, shadow: false });
  scene.add(cone(OWL[0], OWL[1] + 0.195, OWL[2] + 0.08, 0.012, 0.002, 0.016), kit.mat("brass"), { part: owl });
  scene.watches(owl, [OWL[0], 0, OWL[2]], 0, 1.3);
  kit.tufts(300, [2.3, 1.6], island.ground, (x, z) => island.edge(x, z) > 0.1 && flat((x - H[0]) / 1.25, z - H[2]) > 0.82 && flat(x - C[0], z - C[2]) > 0.34, { mat: "grass", flowers: ["bloom", "white"], often: 0.08 });
  for (const [x, z, h] of [[-0.42, 1.0, 0.14], [-0.3, 1.1, 0.09], [1.86, 0.2, 0.13], [-1.9, 0.42, 0.12]] as const) scene.put(new Thing().add(pole([0, -0.03, 0], [0, h, 0], 0.024, 0.018), bone).add(shape((X, y, Z) => Math.max(ellipsoid(0, h, 0, 0.075, 0.065, 0.075).dist(X, y, Z), h - 0.012 - y), [0, h + 0.03, 0], 0.09), (X, y, Z) => ({ mat: noise(X * 40, y * 40, Z * 40) > 0.4 ? bone : kit.mat("cloth"), tone: 1.1 })), at(x, z));
  for (let i = 0; i < 28; i++) scene.disc({ at: [1.9 * (shadeOf(i, 1) * 2 - 1), 0.4 + 1.0 * shadeOf(i, 2), 1.3 * (shadeOf(i, 3) * 2 - 1)], faces: [0, 0.2, 1], r: 0.014, mat: kit.mat("glow"), moves: DISC.firefly, start: shadeOf(i, 5), light: [1, 0, 0, 0] });

  const boil = scene.burst({ at: [K[0], K[1] + 0.2, K[2]], count: 130, mat: [brew, kit.mat("steam", { surface: "water", gain: 1.2, glow: 0.6, soft: true })], r: 0.045, speed: 1.1, gravity: 0.35, seconds: 2.0, spread: 0.7, wide: 0.13, light: [1, 0.9, 0.4, 0] });
  const stars = scene.burst({ who: rower, at: [M[0], M[1] + 0.06, M[2]], count: 60, mat: [kit.mat("glow"), kit.mat("cloth")], r: 0.024, speed: 0.8, gravity: 1.2, seconds: 1.1, spread: 1.4, wide: 0.14, light: [1, 1, 0.6, 0] });
  const straw = scene.burst({ at: [H[0], H[1] + 0.2, H[2] + 0.5], count: 90, mat: hay, r: 0.026, speed: 1.1, gravity: 1.9, seconds: 1.2, spread: 1.4, wide: 0.5, light: [1, 0.9, 0.3, 0] });
  const caw = scene.burst({ at: [CROW[0], CROW[1] + 0.2, CROW[2] + 0.08], count: 18, mat: plume, r: 0.024, speed: 0.6, gravity: 0.8, seconds: 1.2, spread: 1.2, wide: 0.05, light: [1, 0.9, 0.3, 0] });

  const UP = 7;
  scene.spot("Wake the hut", [B[0] + 0.05, B[1] + T + 0.32, B[2] + 0.4], 0.5, act.go(hut, UP, { move: [0, RISE - 0.07, 0] }), act.go(door, UP, { move: [0, RISE - 0.07, 0] }), ...legs.map((p) => act.go(p, UP, { move: [0, RISE - 0.07, 0] })), act.burst(straw, 0.2), act.swing(hut, 2.0, { turn: 0.06, after: 2.8 }));
  scene.spot("Knock on the door", [DOOR[0], DOOR[1] + 0.26, DOOR[2] + 0.04], 0.24, act.go(door, 4, { turn: -1.7 }));
  scene.spot("Stir the cauldron", [K[0], K[1] + 0.16, K[2] + 0.06], 0.3, act.spin(spoon, 3.0, 3), act.burst(boil, 0.4), act.burst(boil, 1.3), act.burst(boil, 2.1));
  scene.spot("Spin the cat in the mortar", { who: rower, at: [M[0], M[1] + 0.36, M[2]] }, 0.36, act.spin({ who: rower, through: aloft, along: [0, 1, 0] }, 2.4, 3, { move: [0, 0.4, 0] }), ...[0.1, 0.8, 1.5].map((t) => act.burst(stars, t)));
  scene.spot("Chase the crow", [CROW[0], CROW[1] + 0.12, CROW[2]], 0.22, act.go(crow, 4.6, { move: [-2.1, 1.3, -0.3], turn: -0.6 }), ...[0, 0.35, 0.7, 1.05, 1.4].map((t) => act.hop(crow, 0.3, 0.05, { after: t })), act.burst(caw, 0.05));
  scene.spot("Turn the owl's head", [OWL[0], OWL[1] + 0.18, OWL[2] + 0.04], 0.2, act.spin(owl, 2.4, 1));
  scene.spot("Light or put out the fire", [C[0], C[1] + 0.1, C[2] + 0.2], 0.2, act.lamps(1));
  scene.spot("Switch the hut's lights", [L[0], L[1], L[2] + 0.04], 0.2, act.lamps(0));
  return scene;
}
