import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, flag, lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function airshipDock(): Scene {
  const scene = new Scene("airship-dock", "Airship dock", { rock: "#7D7C8C", grass: "#8FAE5A", wall: "#F3E4C4", roof: "#2F8F8C", wood: "#A5683F", water: "#58BCD0", light: "#FFD27A", pine: "#2F6A5C", cloth: "#D94F3C", bloom: "#F49AA8", metal: "#C2A878", snow: "#FFF9EC" });
  scene.about = "A striped airship behind a brass tower, and an inventor who flies an aerial screw to your pointer.";
  scene.words = "steampunk zeppelin blimp balloon flying sky plane";
  scene.view = { yaw: 0.26, pitch: 0.24, distance: 18, target: [0, 1.3, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("soft-tidal-bands", { stops: ["#17506A", "#3E9A9C", "#F6D29A", "#F8A57A", "#FBEBCB"] });
  const kit = new Kit(scene, 812);
  const [wood, dark, cream, red, brass, metal, teal, white, black, lit] = [kit.mat("wood"), kit.mat("dark"), kit.mat("wall"), kit.mat("cloth"), kit.mat("brass"), kit.mat("metal"), kit.mat("roof"), kit.mat("white"), kit.mat("black"), kit.mat("lit")];

  // ── the island, with a landing strip in front ──
  const strip = (x: number, z: number) => Math.abs(z - 1.22 - 0.05 * Math.sin(x * 2)) < 0.24 && x > -1.7 && x < 1.75;
  const { ground } = kit.island({ r: 2.25, seed: 41, deep: 1.3, uneven: 0.5, hill: (x, z) => (Math.abs(z - 1.22) < 0.4 ? -0.02 : 0.05 * noise(x * 1.1, 1, z * 1.1)), paint: (x, z) => (strip(x, z) ? { mat: kit.mat("sand"), tone: Math.abs(z - 1.22) < 0.02 && fract(x / 0.3) < 0.5 ? 1.35 : 0.86 } : null) });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  // ── the tower: stone below, a deck, a lit room, a light on top ──
  const T: Vec3 = [-1.28, 0, -0.35];
  const stones = kit.masonry("stone", cream);
  scene.add(lathe(T, [[-0.12, 0.5], [0.14, 0.47], [0.2, 0.4], [1.72, 0.26], [1.76, 0.26]]), (x, y, z) => (y < 0.16 ? { mat: kit.mat("stone"), tone: 0.9 } : stones(Math.atan2(z - T[2], x - T[0]) * 0.36, y, x, y, z)));
  for (const [y, a] of [[0.72, 0.5], [1.18, 0.15], [0.98, 1.2]]) scene.add(sphere(T[0] + Math.sin(a) * 0.33, y, T[2] + Math.cos(a) * 0.33, 0.075), lit, { shadow: false });
  scene.add(box(T[0] + 0.12, 0.2, T[2] + 0.42, 0.12, 0.2, 0.05, 0.02), dark);
  scene.add(cylinder(T[0], 1.8, T[2], 0.64, 0.045, 0.012), (x, _y, z) => ({ mat: wood, tone: fract((x + z * 0.2) / 0.11) < 0.12 ? 0.66 : 1.05 }));
  scene.add(together(...Array.from({ length: 8 }, (_, i) => { const [s, c] = [Math.sin(i * 0.7854), Math.cos(i * 0.7854)]; return pole([T[0] + s * 0.28, 1.38, T[2] + c * 0.28], [T[0] + s * 0.57, 1.77, T[2] + c * 0.57], 0.026); })), dark);
  const gate = box(T[0] + 0.62, 2.0, T[2] + 0.1, 0.2, 0.3, 0.18);
  scene.add(without(ring(T[0], 2.05, T[2], 0.6, 0.018), gate), brass);
  scene.add(together(...[0.6, 1.2, 2.5, 3.1, 3.7, 4.3, 4.9, 5.5, 6.2].map((a) => pole([T[0] + Math.sin(a) * 0.6, 1.82, T[2] + Math.cos(a) * 0.6], [T[0] + Math.sin(a) * 0.6, 2.06, T[2] + Math.cos(a) * 0.6], 0.016))), brass);
  scene.add(cylinder(T[0], 2.06, T[2], 0.27, 0.24, 0.01), (x, y, z) => { const a = Math.atan2(x - T[0], z - T[2]); return Math.abs(y - 2.08) < 0.12 && fract(a / 0.7854 + 0.5) > 0.24 && fract(a / 0.7854 + 0.5) < 0.76 ? lit : { mat: teal, tone: 0.8 }; });
  scene.add(lathe([T[0], 2.28, T[2]], [[0, 0.42], [0.06, 0.38], [0.34, 0.06], [0.36, 0.06]]), (x, y, z) => ({ mat: teal, tone: fract((Math.atan2(z - T[2], x - T[0]) / 6.2832) * 16) < 0.1 || fract(y / 0.12) < 0.1 ? 0.75 : 1.08 }));
  scene.lamp([T[0] + 0.12, 2.1, T[2] + 0.62], { reach: 0.95, power: 0.75, halo: 0.3 });
  const TOP: Vec3 = [T[0], 2.76, T[2]];
  scene.add(cylinder(TOP[0], TOP[1] - 0.09, TOP[2], 0.09, 0.03), brass);
  scene.add(sphere(...TOP, 0.085), kit.mat("lit2"), { shadow: false });
  scene.lamp(TOP, { reach: 1.1, power: 0.9, group: 1, halo: 0.55 });
  const sweep = scene.part({ pivot: TOP, turns: 1, watch: { front: [Math.sin(2.2), 0, Math.cos(2.2)], most: Math.PI } });
  scene.put(kit.beam(2.1, 0.06, 0.34, { group: 1, count: 420 }), TOP, { yaw: 2.2, part: sweep });

  // ── a pier from the deck to the airship ──
  const PIER = 1.8;
  scene.add(box(-0.24, PIER, -0.2, 0.5, 0.035, 0.17, 0.01), (x) => ({ mat: wood, tone: fract(x / 0.11) < 0.13 ? 0.66 : 1.08 }));
  scene.add(together(...[-0.36, -0.04].map((z) => pole([-0.72, PIER + 0.2, z], [0.24, PIER + 0.2, z], 0.015)), ...[-0.36, -0.04].flatMap((z) => [-0.42, -0.1, 0.22].map((x) => pole([x, PIER, z], [x, PIER + 0.21, z], 0.015)))), brass);
  scene.add(together(pole([T[0] + 0.3, 1.2, T[2] + 0.14], [-0.02, PIER - 0.03, -0.2], 0.03), pole([T[0] + 0.31, 0.95, T[2] + 0.12], [-0.45, PIER - 0.03, -0.2], 0.024)), dark);

  // ── the airship, its nose to +z; everything that flies with it turns around the same line ──
  const A: Vec3 = [1.0, 2.78, -0.1];
  const LAP: Vec3 = [A[0], 0, A[2] - 1.55];
  const aloft = { pivot: LAP, move: [0, 0.045, 0] as Vec3, beats: 1 };
  const fleet = { ship: scene.part(aloft), basket: scene.part(aloft), jumper: scene.part({ ...aloft, shown: [0.1, -1, 0.9] }), silk: scene.part({ ...aloft, shown: [0.1, -1, 0.9] }), captain: scene.part(aloft) };
  const gore = (x: number, y: number) => Math.floor((Math.atan2(x, y) / 6.2832) * 12 + 12.5);
  const deck = -0.94;
  const hull = shape((x, y, z) => {
    const u = clamp((Math.abs(z) - 0.32) / 0.5, 0, 1);
    const w = 0.24 * Math.sqrt(1 - 0.94 * u * u) * (0.68 + 0.32 * clamp((y + 1.12) / 0.26, 0, 1));
    return Math.max(Math.abs(x) - w, Math.abs(z) - 0.8, y + 0.82 - 0.05 * u * u, -1.12 - y + 0.12 * u * u) * 0.75;
  }, [0, -0.97, 0], 0.88);
  const airship = new Thing()
    .add(ellipsoid(0, 0, 0, 0.52, 0.5, 1.5), (x, y, z) => (z > 1.3 || Math.abs(Math.abs(z) - 0.72) < 0.035 ? { mat: brass, tone: 1.15 } : { mat: gore(x, y) % 2 ? red : cream, tone: fract((Math.atan2(x, y) / 6.2832) * 12 + 0.5) < 0.05 ? 0.75 : 1 }))
    .add(together(ellipsoid(0, 0.28, -1.26, 0.03, 0.27, 0.22), ellipsoid(0.3, 0, -1.26, 0.27, 0.03, 0.22), ellipsoid(-0.3, 0, -1.26, 0.27, 0.03, 0.22), ellipsoid(0, -0.28, -1.26, 0.03, 0.22, 0.2)), (_x, _y, z) => (z < -1.36 ? brass : { mat: teal, tone: 1 }))
    .add(hull, (_x, y) => (y > -0.865 ? { mat: brass, tone: 1.1 } : { mat: wood, tone: fract(y / 0.075) < 0.18 ? 0.66 : 1.05 }))
    .add(box(0, -0.72, -0.3, 0.18, 0.13, 0.26, 0.01), (x, y, z) => (Math.abs(y + 0.71) < 0.06 && fract((z + 0.5) / 0.13) > 0.28 && Math.abs(x) > 0.17 ? lit : { mat: cream, tone: 0.95 }))
    .add(box(0, -0.575, -0.3, 0.22, 0.024, 0.31, 0.01), teal)
    .add(together(...[-1, 1].flatMap((s) => [-0.55, -0.12, 0.3, 0.62].map((z) => pole([s * 0.19, -0.84, z], [s * 0.33, -0.34, z * 1.3], 0.013)))), dark)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.42, -0.95, -0.5], [s * 0.42, -0.95, -0.24], 0.075))), brass)
    .add(together(...[-1, 1].map((s) => pole([s * 0.2, -0.92, -0.36], [s * 0.4, -0.95, -0.36], 0.022))), metal)
    .add(together(...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => tipped(ellipsoid(s * 0.42, -0.83, -0.6, 0.036, 0.13, 0.013), [s * 0.42, -0.95, -0.6], [0, 0, 1], i * 2.094 + 0.4)))), white)
    // A short boom on this side, with the rope that the basket hangs on.
    .add(pole([-0.16, -0.8, 0.24], [-0.42, -0.72, 0.24], 0.02), dark)
    .add(pole([-0.42, -0.72, 0.24], [-0.42, -2.7, 0.24], 0.011), { mat: cream, tone: 0.8 }, { shadow: false })
    .add(tipped(ring(0, -0.7, 0.62, 0.075, 0.014), [0, -0.7, 0.62], [1, 0, 0], 1.2), brass);
  scene.put(airship, A, { yaw: Math.PI / 2, part: fleet.ship });
  /** A place on the airship, as it lies at the pier. */
  const aboard = (x: number, y: number, z: number): Vec3 => [A[0] + z, A[1] + y, A[2] - x];
  const cap = aboard(0, deck, 0.46);
  scene.put(person(kit, { coat: "roof", legs: "black", hat: "cap", hatMat: "white", wave: true }), cap, { yaw: 0.9, size: 0.95, part: fleet.captain });

  const tub = aboard(-0.42, -1.05, 0.24);
  scene.put(
    new Thing()
      .add(without(cylinder(0, 0, 0, 0.14, 0.09, 0.015), cylinder(0, 0.06, 0, 0.11, 0.09)), (x, y, z) => ({ mat: brass, tone: fract(y / 0.045) < 0.3 !== fract((Math.atan2(z, x) / 6.2832) * 14) < 0.5 ? 0.75 : 1.1 }))
      .add(box(0.01, 0.07, 0, 0.085, 0.085, 0.085, 0.01), (x, _y, z) => (Math.abs(x - 0.01) < 0.018 || Math.abs(z) < 0.018 ? white : { mat: red, tone: 1 }))
      .add(together(pole([-0.12, 0.08, 0], [0, 0.36, 0], 0.011), pole([0.12, 0.08, 0], [0, 0.36, 0], 0.011)), dark),
    tub,
    { part: fleet.basket }
  );

  // Somebody stands at the rail; what they hang on waits inside the balloon.
  const rail = aboard(-0.15, deck + 0.02, 0.02);
  scene.put(person(kit, { coat: "bloom", legs: "dark", hat: "hood", hatMat: "white" }), rail, { yaw: 0.1, size: 0.95, part: fleet.jumper });
  const canopy = kit.mat("silk", { surface: "bloom", gain: 1.05, glow: 0.25, grain: 0.05 });
  const FALL: Vec3 = [0.1, ground(1.1, 1.1) + 0.02 - rail[1], 0.72];
  const start: Vec3 = [rail[0], A[1] - 0.02, A[2]];
  const sail = shape((x, y, z) => Math.max(Math.abs(ellipsoid(0, 0, 0, 0.36, 0.24, 0.36).dist(x, y, z)) - 0.018, 0.02 - y), [0, 0.1, 0], 0.4);
  const lines = new Thing().add(sail, (x, _y, z) => ({ mat: fract((Math.atan2(z, x) / 6.2832) * 8) < 0.5 ? canopy : white, tone: 1 })).add(together(...[0, 1, 2, 3, 4, 5].map((i) => pole([Math.sin(i * 1.047) * 0.33, 0.02, Math.cos(i * 1.047) * 0.33], [0, -0.42, 0], 0.01))), { mat: white, tone: 0.9 }, { shadow: false });
  scene.put(lines, start, { part: fleet.silk });

  // ── on the ground: a workshop, freight, somebody who waits, a flag, a biplane ──
  const W = here(1.3, -0.95);
  scene.put(kit.house({ w: 0.42, d: 0.32, h: 0.46, roof: 0.28, walls: "planks", door: -0.12, windows: [["front", 0.22, 0.27, 0.09, 0.08], ["right", 0, 0.27, 0.1, 0.08]], chimney: { x: 0.2, z: -0.1, smoke: true } }), W, { yaw: -0.25 });
  for (const [x, z, s, y, yaw] of [[1.48, 0.12, 0.24, 0, 0.3], [1.76, 0.2, 0.2, 0, -0.2], [1.5, 0.12, 0.17, 0.24, 0.7]]) scene.put(kit.crate(s), here(x, z, y), { yaw });
  scene.put(kit.barrel(0.26), here(1.9, -0.1));
  scene.put(person(kit, { coat: "leaf", legs: "dark", hat: "straw", hatMat: "wall", wave: true }), here(0.72, 0.62), { yaw: 0.35, size: 1.02, looks: 0.9 });
  scene.add(box(...here(0.94, 0.66, 0.08), 0.1, 0.075, 0.045, 0.015), (_x, y) => (Math.abs(y - ground(0.94, 0.66) - 0.08) < 0.014 ? brass : { mat: wood, tone: 0.8 }));
  for (const [x, z, h, r] of [[-0.45, -1.35, 1.0, 0.3], [0.25, -1.55, 1.25, 0.34], [-1.9, 0.35, 0.62, 0.24]]) scene.put(kit.tree(h, r, { mat: "leaf", with: "pine" }), here(x, z));
  scene.put(kit.bush(0.14, "leaf", { dots: "bloom", dotCount: 16 }), here(-0.72, 0.42));
  scene.put(kit.bush(0.11, "leaf", { dots: "white", dotCount: 12 }), here(-1.62, 0.62));
  // A bed of flowers, right where the ballast water comes down.
  for (let i = 0; i < 70; i++) {
    const [a, r] = [kit.between(0, 6.283), Math.sqrt(kit.between(0, 1))];
    const [x, z] = [A[0] - 0.42 + Math.cos(a) * r * 0.3, A[2] + 0.1 + Math.sin(a) * r * 0.2];
    const tall = kit.between(0.1, 0.17);
    for (let k = 0; k < 3; k++) scene.disc({ at: here(x, z, (k / 3) * tall), faces: [0.2, 0.5, 0.8], r: 0.022, mat: kit.mat("leaf"), moves: DISC.sway, start: 0.3 * k });
    scene.disc({ at: here(x, z, tall + 0.01), faces: [0.1, 0.8, 0.6], r: 0.036, mat: [kit.mat("bloom"), white, red][i % 3], moves: DISC.sway, start: 0.9 });
  }
  kit.tufts(300, [2.2, 2.0], ground, (x, z) => flat(x, z) < 2.0 && !strip(x, z) && flat(x - T[0], z - T[2]) > 0.55 && !(Math.abs(x - 1.35) < 0.7 && z < 0.4 && z > -1.35), { flowers: ["white", "bloom"], often: 0.1 });
  const pole2 = here(-1.75, 1.05);
  scene.add(pole(pole2, [pole2[0], pole2[1] + 1.12, pole2[2]], 0.02), white);
  scene.add(sphere(pole2[0], pole2[1] + 1.14, pole2[2], 0.03), brass);
  const ensign = scene.part({ pivot: pole2, near: { reach: 0.4, turn: 0.3, at: [pole2[0] + 0.15, pole2[1] + 0.6, pole2[2]] } });
  const cloth = flag(kit, 0.5, ["roof", "wall", "cloth"], { w: 0.42, tall: 0.26 });
  scene.put(Object.assign(new Thing(), { discs: cloth.discs }), pole2, { part: ensign });

  const B = here(-0.95, 1.22, 0.02);
  const R = 1.38;
  const plane = scene.part({ pivot: [B[0], 0, B[2] - R], shown: [0, 0.6, 0], near: { reach: 0.45, turn: 0.07, at: [B[0], B[1] + 0.2, B[2]] } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => (flat(x, y - 0.14) - 0.075 * Math.sqrt(clamp(1 - Math.max(0, (-z - 0.02) / 0.36) ** 1.6, 0.06, 1))) * 0.8 + Math.max(0, z - 0.2, -0.36 - z), [0, 0.14, -0.08], 0.32), (_x, _y, z) => (z > 0.13 ? white : red))
      .add(together(box(0, 0.09, 0.08, 0.36, 0.012, 0.075, 0.008), box(0, 0.27, 0.1, 0.38, 0.012, 0.075, 0.008), box(0, 0.16, -0.32, 0.14, 0.012, 0.05, 0.006)), (x) => (Math.abs(Math.abs(x) - 0.27) < 0.035 ? white : { mat: red, tone: 1.05 }))
      .add(box(0, 0.22, -0.33, 0.012, 0.07, 0.05, 0.006), white)
      .add(together(...[-0.27, 0.27].flatMap((x) => [0.04, 0.14].map((z) => pole([x, 0.09, z], [x, 0.27, z], 0.011))), pole([-0.05, 0.1, 0.1], [-0.09, 0.02, 0.12], 0.012), pole([0.05, 0.1, 0.1], [0.09, 0.02, 0.12], 0.012)), dark)
      .add(together(...[-0.09, 0.09].map((x) => tipped(cylinder(x, 0.035, 0.12, 0.036, 0.014), [x, 0.035, 0.12], [0, 0, 1], Math.PI / 2))), black)
      .add(together(tipped(ellipsoid(0, 0.14, 0.225, 0.015, 0.13, 0.008), [0, 0.14, 0.225], [0, 0, 1], 0.7), sphere(0, 0.14, 0.215, 0.022)), brass)
      .add(sphere(0, 0.235, -0.03, 0.042), (_x, y) => (y > 0.24 ? dark : kit.mat("sand"))),
    B,
    { yaw: Math.PI / 2, size: 1.2, part: plane }
  );

  // ── an inventor whose screw of canvas climbs through the air to the pointer ──
  const SCREW = here(1.42, 1.2, 0.02);
  const TWIST = 8.8;
  const { who: pilot } = comes(
    scene,
    new Thing()
      .add(cylinder(0, 0.07, 0, 0.21, 0.02, 0.008), (x, _y, z) => ({ mat: wood, tone: fract((x + z * 0.2) / 0.08) < 0.14 ? 0.7 : 1.15 }))
      .add(together(...[0.5, 2.6, 4.7].map((a) => capsule([Math.sin(a) * 0.17, 0.06, Math.cos(a) * 0.17], [Math.sin(a) * 0.21, 0.02, Math.cos(a) * 0.21], 0.02))), dark)
      .add(together(...[0.9, 2.5, 3.8, 5.5].map((a) => pole([Math.sin(a) * 0.18, 0.08, Math.cos(a) * 0.18], [0, 0.5, 0], 0.0135))), { mat: wood, tone: 1.3 })
      .with(person(kit, { coat: "cloth", legs: "dark", hat: "cap", hatMat: "wood" }), [0, 0.09, 0.09], 0, 0.86),
    SCREW,
    { yaw: 0.35, size: 1.32, rocks: 0.05, bobs: 0.02, beats: 6, from: [-2.1, 0.2, 1.85], to: [2.1, 3.2, 1.9], speed: 1.5, strolls: 14 }
  );
  const screw = scene.part({ pivot: SCREW, turns: -9, move: [0, 0.02, 0], beats: 6, with: { who: pilot, rolls: 5 } });
  const sail2 = new Thing().add(pole([0, 0.46, 0], [0, 1.0, 0], 0.018), { mat: wood, tone: 1.2 }).add(sphere(0, 1.01, 0, 0.028), brass);
  const canvas = kit.mat("canvas", { surface: "wall", gain: 1.05, glow: 0.42, grain: 0.05 });
  for (let q = 0.03; q < 0.42; q += 0.0165)
    for (let a = 0; a < TWIST; a += 0.0165 / q) {
      const rim = 0.42 - 0.013 * a;
      if (q > rim) continue;
      const up = 0.036;
      const faces: Vec3 = [up * Math.sin(a), q, -up * Math.cos(a)];
      for (const f of [1, -1]) sail2.disc({ at: [q * Math.cos(a), 0.54 + up * a + 0.004 * f, q * Math.sin(a)], faces: faces.map((v) => v * f) as Vec3, r: 0.0138, mat: q > rim - 0.035 ? red : fract(a / 0.7854) < 0.05 / (q * 7.5) ? wood : canvas, tone: f > 0 ? 1.05 : 0.86 });
    }
  scene.put(sail2, SCREW, { yaw: 0.35, size: 1.32, part: screw });

  // ── what a touch does ──
  const water = scene.burst({ at: aboard(0, -1.14, -0.42), count: 240, mat: [kit.mat("splash"), kit.mat("foam")], r: 0.04, speed: 0.5, gravity: 2.5, seconds: 1.9, spread: 0.25, way: [0, -1, 0], wide: 0.07, light: [1, 0.9, 0, 0] });
  const drops = scene.burst({ at: [aboard(0, 0, -0.42)[0], ground(0.58, 0) + 0.05, A[2]], count: 90, mat: kit.mat("splash"), r: 0.03, speed: 1.1, gravity: 2.8, seconds: 1.1, spread: 0.9, wide: 0.12, light: [1, 0.9, 0, 0] });
  const steam = scene.burst({ at: aboard(-0.05, -0.5, -0.42), count: 90, mat: kit.mat("mist"), r: 0.06, speed: 1.0, gravity: -0.5, seconds: 1.9, spread: 0.3, wide: 0.02, way: [-0.35, 1, 0.55], light: [1, 0.9, 0.2, 0] });
  const all = [fleet.ship, fleet.basket, fleet.jumper, fleet.silk, fleet.captain];
  const drop = 7;
  scene.spot("Salute the captain", [cap[0], cap[1] + 0.24, cap[2]], 0.2, ...[0, 1, 2].map((i) => act.hop(fleet.captain, 0.45, 0.1, { after: i * 0.5 })));
  scene.spot("Jump with the parachute", [rail[0], rail[1] + 0.22, rail[2]], 0.22, act.go(fleet.jumper, drop, { move: FALL }), act.go(fleet.silk, drop, { move: [FALL[0], rail[1] + FALL[1] + 0.68 - start[1], rail[2] + FALL[2] - start[2]] }));
  scene.spot("Lower the basket", tub, 0.26, act.go(fleet.basket, 6, { move: [0, ground(1.24, 0.32) + 0.1 - tub[1], 0] }));
  scene.spot("Blow the airship's whistle", aboard(-0.1, -0.62, -0.4), 0.2, act.burst(steam), act.hop(fleet.ship, 0.5, 0.03), act.hop(fleet.captain, 0.5, 0.03), act.hop(fleet.basket, 0.5, 0.03));
  scene.spot("Drop the ballast water", aboard(-0.1, -1.06, -0.62), 0.18, act.burst(water), act.burst(drops, 1.05), act.burst(water, 0.5), act.burst(drops, 1.6));
  scene.spot("Fly the biplane", [B[0], B[1] + 0.2, B[2]], 0.38, act.spin(plane, 7, 2, { move: [0, 1.05, 0] }));
  scene.spot("Crank up the aerial screw", { who: pilot, at: [SCREW[0], SCREW[1] + 0.6, SCREW[2]] }, 0.5, act.spin(screw, 2.6, -6), act.hop({ who: pilot }, 2.4, 0.7));
  scene.spot("Raise or lower the flag", [pole2[0] + 0.15, pole2[1] + 0.6, pole2[2]], 0.34, act.flip(ensign, 1.8, { move: [0, 0.58, 0] }));
  scene.spot("Switch the beacon", TOP, 0.24, act.lamps(1));
  scene.spot("Switch the lanterns", [T[0], 2.05, T[2] + 0.2], 0.34, act.lamps(0));
  scene.spot("Send the airship round", [A[0], A[1] + 0.05, A[2]], 1.0, ...all.map((part) => act.spin(part, 11, 1, { move: [0, 0.35, 0] })));
  return scene;
}
