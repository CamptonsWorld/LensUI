import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, onRails, rails } from "../extras";
import { Rails } from "../../../src/studio/backdrop/engine/world-rails";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, facets, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, unit, type Vec3, without } from "../shapes";

export function mountainForge(): Scene {
  const scene = new Scene("mountain-forge", "Mountain forge", { rock: "#5E667E", grass: "#5F7F6A", wall: "#D8C8B4", roof: "#4F6F9C", wood: "#8A5638", water: "#5FC0E0", light: "#FFC04A", pine: "#2A4F5C", cloth: "#F0592A", bloom: "#B45A3C", metal: "#A9B6CC", snow: "#F0F6FF" });
  scene.about = "A snowy peak with a fire inside. The dwarves forge swords, and one rides a mine cart to your pointer.";
  scene.words = "dwarf blacksmith smith lava snow winter";
  scene.view = { yaw: 0.2, pitch: 0.24, distance: 18, target: [0, 0.95, 0] };
  scene.lampColour = "#FF9A4A";
  scene.sky = skyLike("nature-polar-curtain", { stops: ["#050814", "#0C1A34", "#16446A", "#2F8FA0", "#BFEFE0"], brightness: 0.85 });
  const kit = new Kit(scene, 903);
  const [rock, stone, snow, wood, dark, iron, steel, gold, brass, black, red] = [kit.mat("rock"), kit.mat("stone"), kit.mat("snow"), kit.mat("wood"), kit.mat("dark"), kit.mat("iron"), kit.mat("metal", { gain: 1.1, glow: 0.12 }), kit.mat("gold", { surface: "light", gain: 0.86, glow: 0.3 }), kit.mat("brass"), kit.mat("black"), kit.mat("cloth")];
  const warm = kit.mat("warm rock", { surface: "rock", gain: 0.92, grain: 0.16, glow: 0.14 });
  const lava = kit.mat("lava", { surface: "cloth", gain: 1.15, glow: 0.9, grain: 0.16 });
  const hot = kit.mat("hot", { surface: "light", gain: 1.05, glow: 0.95, grain: 0.1, soft: true });

  // ── the mountain, opened at the front ──
  const peaks: [number, number, number, number][] = [[0.12, -0.62, 3.15, 1.5], [-1.35, -0.62, 2.0, 1.45], [1.42, -0.7, 1.85, 1.35], [-2.0, 0.1, 0.95, 1.2], [2.05, 0.0, 0.9, 1.2]];
  const height = (x: number, z: number) => {
    const folds = 0.2 * noise(x * 1.9, 3, z * 1.9) + 0.13 * Math.abs(noise(x * 3.6, 5, z * 3.6));
    return peaks.reduce((h, [px, pz, top, steep]) => Math.max(h, top - steep * flat(x - px, (z - pz) * 1.12)), -1) + folds;
  };
    const channel = (x: number, z: number) => Math.abs(x - 0.06 * Math.sin(z * 3)) - (z < -0.05 ? 0.34 - 0.3 * clamp(z + 0.55, 0, 0.5) : 0.17);
  const floor = (x: number, z: number) => -0.13 * step(0.05, -0.03, channel(x, z)) * step(-0.72, -0.62, z);
  const hall = ellipsoid(0, 0.42, 0.55, 1.62, 1.3, 1.22);
  const cave = (x: number, y: number, z: number) => Math.max(hall.dist(x, y, z), floor(x, z) - y);
  const FRONT = 1.5;
  scene.add(shape((x, y, z) => {
    const body = Math.max(Math.min(y - height(x, z), y - floor(x, z)), Math.abs(x) - 2.45 - 0.05 * noise(y * 3, 1, z * 3), z - FRONT, -1.55 - z, -0.62 - 0.12 * noise(x * 1.7, 0, z * 1.7) - y);
    const inside = z < FRONT ? cave(x, y, z) : 1;
    return Math.max(body, -inside) * 0.55;
  }, [0, 1.1, 0], 3.6), (x, y, z, _nx, ny) => {
    const top = height(x, z);
    if (y > 0.25 && y > top - 0.08) return ny > 0.42 && y > 0.95 + 0.3 * noise(x * 3, 1, z * 3) ? { mat: snow, tone: 0.95 + 0.08 * noise(x * 4, y * 4, z * 4) } : { mat: rock, tone: 0.9 + 0.2 * noise(x * 4, y * 4, z * 4) };
    if (y < -0.03 && z > FRONT - 0.08) return { mat: rock, tone: 0.82 + 0.16 * Math.sin(y * 16 + 2 * noise(x * 1.4, y, 2)) };
    if (ny > 0.6 && y < 0.12) {
      const [u, v] = [x / 0.3 + 0.5 * (Math.floor(z / 0.24) & 1), z / 0.24];
      return { mat: warm, tone: fract(u) < 0.08 || fract(v) < 0.1 ? 0.66 : 1.05 + 0.12 * noise(Math.floor(u) * 3, 1, Math.floor(v) * 3) };
    }
    return { mat: Math.abs(x) < 1.75 && z > -0.9 ? warm : rock, tone: 0.86 + 0.24 * noise(x * 3, y * 3, z * 3) };
  });

  // ── fire: out of a stone head, down the wall, along the floor and over the edge ──
  scene.add(shape((x, y, z) => Math.max(channel(x, z) - 0.015, Math.abs(y + 0.085) - 0.03, z - FRONT - 0.02, -0.66 - z) * 0.8, [0, -0.08, 0.4], 1.25), (x, _y, z) => { const crust = noise(x * 5, 3, z * 3.4); return crust > 0.32 ? { mat: iron, tone: 0.7 } : { mat: lava, tone: 1.05 - 0.5 * Math.max(0, crust) }; }, { shadow: false });
  const S: Vec3 = [0, 1.0, -0.42];
  scene.add(melted(0.06, sphere(S[0], S[1] + 0.12, S[2] - 0.05, 0.27), ellipsoid(S[0], S[1] - 0.02, S[2] + 0.12, 0.2, 0.14, 0.16), cone(S[0] - 0.24, S[1] + 0.4, S[2] - 0.05, 0.075, 0.01, 0.15), cone(S[0] + 0.24, S[1] + 0.4, S[2] - 0.05, 0.075, 0.01, 0.15)), (x, y, z) => (Math.abs(Math.abs(x) - 0.1) < 0.045 && Math.abs(y - S[1] - 0.17) < 0.03 && z > S[2] ? hot : { mat: stone, tone: 1.02 + 0.12 * noise(x * 8, y * 8, z * 8) }));
  scene.air.fall = [0.1, 1.06, 9];
  for (let i = 0; i < 420; i++) scene.disc({ at: [S[0] + kit.between(-0.13, 0.13), S[1] - 0.04, S[2] + 0.27], faces: [0, 0.25, 1], r: kit.between(0.036, 0.056), mat: i % 3 ? lava : hot, moves: DISC.fall, start: i / 420, tone: kit.between(0.85, 1.15), light: [1, 1, 0, 0] });
  for (let i = 0; i < 260; i++) scene.disc({ at: [0.06 * Math.sin(FRONT * 3) + kit.between(-0.15, 0.15), -0.07, FRONT + 0.01], faces: [0, 0.25, 1], r: kit.between(0.034, 0.05), mat: i % 3 ? lava : hot, moves: DISC.fall, start: i / 260, tone: kit.between(0.8, 1.1), light: [1, 1, 0, 0] });
  for (let i = 0; i < 44; i++) scene.disc({ at: [kit.between(-0.3, 0.3), -0.02, kit.between(-0.55, -0.1)], faces: [0, 1, 0], r: 0.018, mat: hot, moves: DISC.spark, start: i / 44, light: [1, 1, 0, 0] });
  scene.lamp([0, 0.4, 0.12], { reach: 1.5, power: 1.1, halo: 0.5 });
  scene.lamp([0, 0.3, 0.85], { reach: 1.2, power: 0.8 });

  /** A dwarf with a helmet and a beard; `arms` are where the hands end. */
  const dwarf = (coat: number, beard: number, hands: [Vec3, Vec3]) =>
    new Thing()
      .add(together(ellipsoid(-0.055, 0.03, 0.02, 0.042, 0.032, 0.06), ellipsoid(0.055, 0.03, 0.02, 0.042, 0.032, 0.06)), dark)
      .add(melted(0.03, ellipsoid(0, 0.18, 0, 0.115, 0.14, 0.095)), (_x, y) => (Math.abs(y - 0.13) < 0.02 ? brass : { mat: coat, tone: 1 }))
      .add(together(...hands.map((h, i) => capsule([(i ? 1 : -1) * 0.1, 0.25, 0], h, 0.032))), { mat: coat, tone: 0.9 })
      .add(sphere(0, 0.335, 0.01, 0.075), kit.mat("sand"))
      .add(melted(0.02, ellipsoid(0, 0.25, 0.075, 0.075, 0.1, 0.04), sphere(0, 0.325, 0.09, 0.024)), (_x, y, z) => (y > 0.31 && z > 0.08 ? kit.mat("bloom") : { mat: beard, tone: 1 }))
      .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.36, 0, 0.09, 0.085, 0.09).dist(x, y, z), 0.355 - y), [0, 0.4, 0], 0.1), { mat: steel, tone: 0.95 })
      .add(together(cone(-0.1, 0.44, 0, 0.022, 0.004, 0.05), cone(0.1, 0.44, 0, 0.022, 0.004, 0.05)), kit.mat("wall"));
  const ginger = kit.mat("ginger");

  // ── the anvil on the right ──
  const AN: Vec3 = [0.72, 0, 0.72];
  scene.add(cylinder(AN[0], 0.09, AN[2], 0.12, 0.1, 0.01), wood);
  scene.add(melted(0.015, box(AN[0], 0.27, AN[2], 0.17, 0.045, 0.07, 0.01), box(AN[0], 0.21, AN[2], 0.075, 0.05, 0.05), cone(AN[0] - 0.2, 0.27, AN[2], 0.03, 0.03, 0.03)), { mat: iron, tone: 1.25 });
  scene.add(box(AN[0] - 0.02, 0.33, AN[2], 0.13, 0.012, 0.02, 0.004), hot, { shadow: false });
  const smith: Vec3 = [1.05, 0, 0.6];
  const beat = scene.part({ pivot: [smith[0], 0.27, smith[2]], axis: [0.1, 0, 1], near: { reach: 0.34, turn: 0.2 } });
  scene.put(dwarf(kit.mat("smith", { surface: "roof", gain: 1.1, glow: 0.16 }), ginger, [[-0.12, 0.16, 0.08], [0.1, 0.24, 0.02]]), smith, { yaw: -Math.PI / 2 + 0.5, size: 1.25 });
  scene.add(together(pole([smith[0] - 0.02, 0.32, smith[2] + 0.1], [smith[0] - 0.34, 0.5, smith[2] + 0.1], 0.02)), wood, { part: beat });
  scene.add(box(smith[0] - 0.35, 0.5, smith[2] + 0.1, 0.045, 0.075, 0.05, 0.012), steel, { part: beat });

  // ── a pot of gold on the left, over its moulds ──
  const C: Vec3 = [-0.95, 0.92, 0.42];
  scene.add(together(pole([C[0] - 0.42, 0, C[2]], [C[0] - 0.42, 1.16, C[2]], 0.045), pole([C[0] + 0.36, 0, C[2] - 0.1], [C[0] + 0.36, 1.16, C[2] - 0.1], 0.045), box(C[0] - 0.03, 1.17, C[2] - 0.05, 0.48, 0.035, 0.045, 0.01)), { mat: wood, tone: 0.95 });
  scene.add(together(pole([C[0] - 0.17, 0.95, C[2]], [C[0] - 0.03, 1.15, C[2]], 0.014), pole([C[0] + 0.17, 0.95, C[2]], [C[0] - 0.03, 1.15, C[2]], 0.014)), iron);
  const pot = scene.part({ pivot: C, axis: [0, 0, 1] });
  scene.put(new Thing().add(without(ellipsoid(0, -0.05, 0, 0.21, 0.23, 0.21), box(0, 0.24, 0, 0.3, 0.17, 0.3), ellipsoid(0, 0.0, 0, 0.17, 0.2, 0.17)), (_x, y) => ({ mat: iron, tone: y > 0.02 ? 1.5 : 1.05 })).add(cylinder(0, 0.01, 0, 0.165, 0.02), gold, { shadow: false }).add(ellipsoid(0.2, 0.05, 0, 0.05, 0.03, 0.045), { mat: iron, tone: 1.4 }), C, { part: pot });
  const mould: Vec3 = [-0.62, 0.06, 0.46];
  scene.add(without(box(mould[0], 0.06, mould[2], 0.2, 0.07, 0.13, 0.01), box(mould[0] - 0.085, 0.13, mould[2], 0.06, 0.05, 0.09), box(mould[0] + 0.085, 0.13, mould[2], 0.06, 0.05, 0.09)), stone);
  for (const dx of [-0.085, 0.085]) scene.add(box(mould[0] + dx, 0.085, mould[2], 0.06, 0.01, 0.09), gold, { shadow: false });
  for (const [x, y, z] of [[-1.42, 0.05, 0.95], [-1.24, 0.05, 1.0], [-1.33, 0.15, 0.97], [-1.5, 0.05, 1.12], [-1.3, 0.05, 1.17]]) scene.add(shape((X, Y, Z) => Math.max(Math.abs(X - x) - 0.095 + (Y - y) * 0.45, Math.abs(Y - y) - 0.045, Math.abs(Z - z) - 0.055 + (Y - y) * 0.3) * 0.85, [x, y, z], 0.13), gold);
  scene.put(dwarf(kit.mat("pourer", { surface: "cloth", gain: 0.72, glow: 0.12 }), kit.mat("white"), [[-0.17, 0.33, 0.06], [0.12, 0.17, 0.08]]), [-1.5, 0, 0.42], { yaw: 1.35, size: 1.2 });

  // ── bellows and a hearth in the right wall ──
  const HE: Vec3 = [1.3, 0, -0.02];
  scene.add(without(box(HE[0], 0.32, HE[2], 0.27, 0.34, 0.24, 0.02), box(HE[0] - 0.08, 0.32, HE[2] + 0.16, 0.18, 0.17, 0.2)), (x, y, z) => kit.masonry("brick", stone)(x + z, y, x, y, z));
  scene.add(uneven2(ellipsoid(HE[0] - 0.08, 0.17, HE[2] + 0.1, 0.17, 0.07, 0.13)), hot, { shadow: false });
  scene.lamp([HE[0] - 0.1, 0.36, HE[2] + 0.4], { reach: 0.85, power: 0.9, halo: 0.3 });
  const BL: Vec3 = [1.62, 0.2, 0.42];
  const flap = scene.part({ pivot: [BL[0], BL[1] - 0.02, BL[2] - 0.2], axis: [1, 0, 0], near: { reach: 0.3, move: [0, -0.05, 0] } });
  const leaf = (y: number) => shape((x, Y, z) => Math.max(flat(x / 0.17, z / 0.24) - 1, (Math.abs(Y - y) - 0.02) * 6) * 0.17, [0, y, 0], 0.27);
  scene.put(new Thing().add(leaf(-0.08), wood).add(together(pole([0, -0.02, -0.2], [0, 0.0, -0.42], 0.034, 0.02), box(0, -0.15, 0, 0.12, 0.05, 0.14, 0.01)), iron), BL);
  scene.put(new Thing().add(leaf(0.12), { mat: wood, tone: 1.2 }).add(shape((x, y, z) => Math.max(flat(x / 0.15, z / 0.21) - 1 + 0.12 * Math.abs(Math.sin(y * 50)), (Math.abs(y - 0.02) - 0.1) * 6) * 0.14, [0, 0.02, 0], 0.26), kit.mat("bloom")).add(pole([0, 0.12, 0.2], [0, 0.18, 0.44], 0.022), dark), BL, { part: flap });

  // ── a trough on this side, with a sword in the tongs ──
  const Q: Vec3 = [-0.52, 0, 1.12];
  scene.add(without(box(Q[0], 0.11, Q[2], 0.25, 0.11, 0.12, 0.02), box(Q[0], 0.2, Q[2], 0.21, 0.13, 0.085)), (x) => ({ mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.62 : 1 }));
  scene.add(box(Q[0], 0.155, Q[2], 0.21, 0.012, 0.085), { mat: kit.mat("water"), tone: 1.1 });
  const blade = scene.part({ pivot: [Q[0], 0.55, Q[2]] });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - Q[0]) - 0.03 + Math.max(0, 0.36 - y) * 0.35, Math.abs(z - Q[2]) - 0.014, 0.26 - y, y - 0.62) * 0.8, [Q[0], 0.44, Q[2]], 0.2), (_x, y) => (y < 0.5 ? hot : lava), { part: blade, shadow: false });
  scene.add(together(box(Q[0], 0.63, Q[2], 0.075, 0.016, 0.022, 0.006), pole([Q[0], 0.63, Q[2]], [Q[0], 0.74, Q[2]], 0.018)), brass, { part: blade });
  scene.put(dwarf(kit.mat("cooler", { surface: "wood", gain: 1.1, glow: 0.12 }), kit.mat("dark"), [[-0.05, 0.36, 0.17], [0.05, 0.36, 0.17]]), [Q[0], 0, Q[2] - 0.3], { yaw: 0.05, size: 1.15 });
  scene.add(pole([Q[0], 0.5, Q[2] - 0.13], [Q[0], 0.7, Q[2]], 0.014), iron, { part: blade });

  // ── weapons on the wall, a sword in a stone, lanterns ──
  for (const [x, a] of [[-0.62, 0.2], [0.62, -0.2]]) {
    const at: Vec3 = [x, 1.12, -0.52];
    scene.add(tipped(cylinder(at[0], at[1], at[2], 0.16, 0.025, 0.01), at, [1, 0, 0], Math.PI / 2 - 0.35), (X, Y) => (flat(X - at[0], Y - at[1]) < 0.045 || Math.abs(flat(X - at[0], Y - at[1]) - 0.135) < 0.02 ? gold : { mat: x < 0 ? red : kit.mat("roof"), tone: X - at[0] > a ? 1 : 1 }));
  }
  const K: Vec3 = [1.62, 0, 1.18];
  scene.put(kit.boulder(0.24, 9, { mat: "stone" }), K);
  const relic = scene.part({ pivot: [K[0], 0.3, K[2]], near: { reach: 0.32, move: [0, 0.08, 0] } });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(x) - 0.03, Math.abs(z) - 0.014, 0.02 - y, y - 0.42) * 0.9, [0, 0.2, 0], 0.24), { mat: steel, tone: 1.35 }).add(together(box(0, 0.42, 0, 0.09, 0.018, 0.024, 0.006), sphere(0, 0.56, 0, 0.03)), gold).add(pole([0, 0.42, 0], [0, 0.55, 0], 0.018), red), [K[0], 0.02, K[2]], { yaw: 0.3, part: relic });
  const lit = kit.mat("lit2");
  for (const [x, y, z] of [[-1.3, 1.02, 0.95], [1.28, 1.0, 0.98]]) {
    scene.add(together(pole([x, y + 0.36, z - 0.12], [x, y + 0.1, z], 0.012), cylinder(x, y + 0.09, z, 0.06, 0.014)), iron);
    scene.add(cylinder(x, y, z, 0.05, 0.075, 0.01), lit, { shadow: false });
    scene.lamp([x, y, z + 0.05], { reach: 1.0, power: 0.8, group: 1, halo: 0.4 });
  }

  // ── a cart that comes out of a tunnel, a goat on a ledge, pines ──
  const U: Vec3 = [-0.55, 0, -0.42];
  scene.add(without(shape((x, y, z) => Math.max(Math.abs(x - U[0]) - 0.32, y - 0.62, Math.abs(z - U[2]) - 0.06), [U[0], 0.3, U[2]], 0.5), box(U[0], 0.22, U[2], 0.23, 0.3, 0.1)), wood);
  scene.add(box(U[0], 0.24, U[2] - 0.04, 0.23, 0.26, 0.02), black, { shadow: false });
  const truck = scene.part({ pivot: [U[0], 0, U[2]], shown: [0.12, 0, 0.62], near: { reach: 0.34, move: [0.03, 0, 0.22], at: [U[0], 0.3, U[2]], stays: 1 } });
  const cart = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.13 - (y - 0.16) * 0.3, Math.abs(z) - 0.16 - (y - 0.16) * 0.3, Math.abs(y - 0.17) - 0.09) * 0.85, [0, 0.17, 0], 0.28), (_x, y) => (Math.abs(y - 0.24) < 0.018 ? steel : { mat: iron, tone: 1.4 }))
    .add(together(...[-0.11, 0.11].flatMap((x) => [-0.1, 0.1].map((z) => tipped(cylinder(x, 0.045, z, 0.045, 0.016), [x, 0.045, z], [0, 0, 1], Math.PI / 2)))), black)
    .add(together(facets(-0.05, 0.29, 0.04, 0.075, 9, 3), facets(0.06, 0.28, -0.05, 0.08, 9, 5), facets(0.05, 0.3, 0.07, 0.06, 9, 8)), (x, y, z) => (noise(x * 16, y * 16, z * 16) > 0.1 ? gold : { mat: stone, tone: 0.9 }));
  scene.put(cart, [U[0], 0, U[2] - 0.32], { yaw: 0.15, part: truck });
  for (const x of [-0.1, 0.1]) scene.add(pole([U[0] + x, 0.012, U[2]], [U[0] + x + 0.1, 0.012, U[2] + 0.72], 0.014), steel);

  const G: Vec3 = [1.5, height(1.5, -0.38) - 0.02, -0.38];
  const ledge: Vec3 = [1.05, height(1.05, -0.3) - 0.02, -0.3];
  const goat = scene.part({ pivot: G, near: { reach: 0.34, turn: 0.5, move: [0, 0.03, 0] } });
  scene.put(beast(kit, { coat: kit.mat("goat", { surface: "snow", gain: 1.05, glow: 0.35 }), long: 0.13, wide: 0.065, deep: 0.07, legs: 0.13, neck: [0.04, 0.08], head: 0.055, tail: "short", ears: "side", thick: 0.018 }).add(together(capsule([-0.025, 0.36, 0.13], [-0.05, 0.45, 0.06], 0.013), capsule([0.025, 0.36, 0.13], [0.05, 0.45, 0.06], 0.013)), dark), G, { yaw: -1.2, size: 1.3, part: goat });
  for (const [x, z, h, r] of [[-2.12, 0.95, 0.85, 0.24], [2.15, 0.9, 0.75, 0.22], [-1.92, 1.25, 0.5, 0.17]]) scene.put(kit.pine(h, r, { snow: 0.7 }), [x, Math.max(0, height(x, z)) - 0.03, z]);
  kit.falling(150, [2.5, 1.5], (x, z) => Math.max(0, height(x, z)), ["white"], { r: 0.017, height: 3.6, sway: 0.1, wind: 0.2, times: 2, inside: (x, z) => height(x, z) > 0.4 });

  // ── rails around the front of the mountain, on trestles, and a dwarf in a mine cart who rides along them ──
  const track: Vec3[] = [[-2.66, 0.1, 0.1], [-2.68, 0.0, 0.85], [-2.32, -0.1, 1.68], [-1.2, -0.2, 1.8], [0, -0.1, 1.8], [1.2, -0.2, 1.8], [2.32, -0.1, 1.68], [2.68, 0.0, 0.85], [2.66, 0.1, 0.1]];
  const [{ who: rider, at: START, yaw: heading }] = onRails(scene, track, { speed: 1.7, starts: 1.95 });
  const line = new Rails(track, false);
  const sleepers = Math.round(line.long / 0.05);
  rails(scene, Array.from({ length: sleepers + 1 }, (_, i) => line.at((i * line.long) / sleepers).at), { wide: 0.24, under: 0.012, mat: steel, ties: wood, apart: 0.13 });
  for (let far = 0.35; far < line.long; far += 0.62) {
    const { at, way } = line.at(far);
    const out = unit([way[2], 0, -way[0]]);
    for (const s of [-1, 1]) scene.add(pole([at[0] - out[0] * s * 0.12, at[1] - 0.04, at[2] - out[2] * s * 0.12], [at[0] * 0.93, at[1] - 0.52, at[2] * 0.8], 0.024), { mat: wood, tone: 0.85 });
  }
  const rides = scene.part({ pivot: START, axis: [Math.sin(heading), 0, Math.cos(heading)], swing: 0.03, with: { who: rider, pace: 16 } });
  scene.put(
    new Thing()
      .add(without(shape((x, y, z) => Math.max(Math.abs(x) - 0.13 - (y - 0.16) * 0.3, Math.abs(z) - 0.17 - (y - 0.16) * 0.3, Math.abs(y - 0.17) - 0.09) * 0.85, [0, 0.17, 0], 0.3), box(0, 0.22, 0, 0.115, 0.1, 0.155)), (x, y, z) => (Math.abs(y - 0.245) < 0.02 || Math.abs(y - 0.1) < 0.016 ? steel : { mat: wood, tone: fract((Math.abs(x) > Math.abs(z) - 0.04 ? z : x) / 0.07) < 0.16 ? 1.0 : 1.55 }))
      .add(pole([0.115, 0.22, 0.155], [0.115, 0.52, 0.175], 0.0135), steel)
      .add(sphere(0.115, 0.5, 0.215, 0.034), lit)
      .add(together(...[-0.11, 0.11].flatMap((x) => [-0.1, 0.1].map((z) => tipped(cylinder(x, 0.045, z, 0.045, 0.016), [x, 0.045, z], [0, 0, 1], Math.PI / 2)))), black)
      .with(dwarf(kit.mat("rider", { surface: "grass", gain: 1.05, glow: 0.42 }), ginger, [[-0.16, 0.42, 0.04], [0.14, 0.2, 0.1]]), [0, 0.12, -0.02], 0, 0.92),
    START,
    { yaw: heading, size: 1.3, part: rides }
  );

  // ── somebody who lives in the fire ──
  const imp = scene.part({ pivot: [0, 0, 0.16], axis: [0, 0, 1], shown: [0, 0.6, 0], near: { reach: 0.4, move: [0, 0.2, 0], at: [0, 0.1, 0.16], stays: 1 } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const u = clamp(y / 0.62, 0, 1); const r = 0.2 * Math.sin(Math.PI * Math.min(1, 0.32 + u * 0.72)) + 0.02; return (flat(x - 0.07 * u * u * Math.sin(y * 9), z) - r * (1 + 0.14 * Math.sin(Math.atan2(z, x) * 5 + y * 8))) * 0.6 + Math.max(0, -y, y - 0.62); }, [0, 0.31, 0], 0.42), (_x, y) => (y > 0.4 ? hot : lava), { shadow: false })
      .add(together(capsule([-0.18, 0.28, 0.02], [-0.3, 0.42, 0.06], 0.036), capsule([0.18, 0.28, 0.02], [0.3, 0.42, 0.06], 0.036)), lava, { shadow: false })
      .add(together(sphere(-0.07, 0.33, 0.17, 0.034), sphere(0.07, 0.33, 0.17, 0.034), ellipsoid(0, 0.23, 0.19, 0.055, 0.026, 0.03)), black, { shadow: false }),
    [0, -0.68, 0.16],
    { yaw: 0.15, part: imp }
  );

  // ── what a touch does ──
  const sparks = scene.burst({ at: [AN[0] - 0.02, 0.35, AN[2]], count: 80, mat: [hot, lava], r: 0.022, speed: 1.7, gravity: 3, seconds: 0.9, spread: 1.1, wide: 0.03, light: [1, 1, 0, 0] });
  const pour = scene.burst({ at: [C[0] + 0.27, C[1] - 0.08, C[2] + 0.02], count: 200, mat: [gold, hot], r: 0.036, speed: 0.35, gravity: 3.4, seconds: 1.1, spread: 0.06, way: [0.35, -1, 0.05], wide: 0.018, light: [1, 1, 0, 0] });
  const flare = scene.burst({ at: [HE[0] - 0.08, 0.24, HE[2] + 0.2], count: 90, mat: [hot, lava], r: 0.045, speed: 0.95, gravity: -0.8, seconds: 0.9, spread: 0.5, wide: 0.1, light: [1, 1, 0, 0] });
  const hiss = scene.burst({ at: [Q[0], 0.2, Q[2]], count: 130, mat: [kit.mat("mist"), kit.mat("smoke")], r: 0.06, speed: 1.0, gravity: -0.4, seconds: 2.2, spread: 0.5, wide: 0.1, light: [1, 0.9, 0.3, 0] });
  const shine = scene.burst({ at: [K[0], 0.5, K[2]], count: 70, mat: [hot, kit.mat("glow")], r: 0.024, speed: 0.8, gravity: 0, seconds: 1.4, ball: true, wide: 0.05, light: [1, 1, 0, 0] });
  const slide = scene.burst({ at: [0.1, 2.55, -0.28], count: 200, mat: [snow, kit.mat("mist")], r: 0.06, speed: 0.9, gravity: 1.7, seconds: 2.0, spread: 0.7, way: [0, 0.2, 1], wide: 0.3, light: [1, 0.9, 0, 0] });
  const splutter = scene.burst({ at: [0, 0, 0.18], count: 80, mat: [lava, hot], r: 0.036, speed: 1.6, gravity: 2.8, seconds: 1.2, spread: 0.6, wide: 0.14, light: [1, 1, 0, 0] });
  scene.spot("Strike the anvil", [AN[0] + 0.1, 0.4, AN[2]], 0.26, ...[0, 1, 2].flatMap((i) => [act.bow(beat, 0.5, [0, 0, 0], i * 0.55), act.swing(beat, 0.5, { turn: 0.62, after: i * 0.55 }), act.burst(sparks, 0.2 + i * 0.55)]));
  scene.spot("Pour the molten gold", C, 0.32, act.go(pot, 4.6, { turn: -0.85 }), act.burst(pour, 1.1), act.burst(pour, 1.75), act.burst(pour, 2.4));
  scene.spot("Pump the bellows", [BL[0], BL[1] + 0.06, BL[2]], 0.26, ...[0, 1, 2].flatMap((i) => [act.bow(flap, 0.7, [0, -0.1, 0], i * 0.75), act.burst(flare, 0.2 + i * 0.75)]));
  scene.spot("Cool the glowing sword", [Q[0], 0.36, Q[2] - 0.05], 0.25, act.go(blade, 3.6, { move: [0, -0.24, 0] }), act.burst(hiss, 0.85));
  scene.spot("Pull the sword from the stone", [K[0], 0.4, K[2]], 0.3, act.go(relic, 5, { move: [0, 0.42, 0] }), act.spin(relic, 1.6, 1, { after: 1.7 }), act.burst(shine, 1.6));
  scene.spot("Send in the ore cart", [U[0], 0.3, U[2] + 0.08], 0.28, act.go(truck, 5.5, { move: [0.1, 0, 0.92] }));
  scene.spot("Race the dwarf along the rails", { who: rider, at: [START[0], START[1] + 0.4, START[2]] }, 0.36, ...[track[7], track[1], START].map((to, i) => act.send(rider, to, i === 2 ? 3 : 3.4, i * 3.4)));
  scene.spot("Wake the fire spirit", [0, 0.08, 0.16], 0.3, act.burst(splutter), act.go(imp, 6, { move: [0, 0.66, 0], after: 0.1 }), act.swing(imp, 2.2, { turn: 0.24, after: 2 }));
  scene.spot("Make the goat leap", [G[0], G[1] + 0.25, G[2]], 0.28, act.go(goat, 4.4, { move: [ledge[0] - G[0], ledge[1] - G[1], ledge[2] - G[2]] }), act.bow(goat, 4.4 * 0.38, [0, 0.34, 0.08]), act.bow(goat, 4.4 * 0.38, [0, 0.34, 0.08], 4.4 * 0.62));
  scene.spot("Switch the lanterns", [-1.3, 1.02, 0.95], 0.24, act.lamps(1));
  scene.spot("Shake the snow off the peak", [0.12, 2.5, -0.4], 0.55, act.burst(slide), act.burst(slide, 0.6));
  return scene;

  function uneven2(s: ReturnType<typeof ellipsoid>) {
    return shape((x, y, z) => (s.dist(x, y, z) + 0.03 * noise(x * 14, y * 14, z * 14)) * 0.75, s.centre, s.reach + 0.03);
  }
}
