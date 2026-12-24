import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, NOTE, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
const [W, D] = [3.3, 2.2];
/** The land rises behind the tall flowers, and is flat where they stand. */
const land = (x: number, z: number) => {
  const up = clamp((-0.1 - z) / 2.1, 0, 1);
  return up * up * (3 - 2 * up) * (0.85 + 0.2 * Math.sin(x * 1.1 + 0.6)) + 0.015 * noise(x * 1.6, 0, z * 1.6);
};
/** The way from the front up to the house. */
const lane = (x: number, z: number) => Math.abs(x - 0.55 - 0.5 * Math.sin((z - 1.4) * 0.95)) - 0.2 - 0.05 * clamp(z, 0, 2) - 0.03 * noise(x * 5, 1, z * 5);

export function sunflowerField(): Scene {
  const scene = new Scene("sunflower-field", "Sunflower field", { rock: "#B7AFA6", grass: "#7DB244", wall: "#FBEBCB", roof: "#D9713F", wood: "#7A4A2C", water: "#58B4DE", light: "#FFC61E", pine: "#3E7D3F", cloth: "#DE4B3C", bloom: "#A98BE0", metal: "#7F8DA8", snow: "#FFFDF4" });
  scene.about = "Your pointer is the Sun over this field, so every sunflower turns to look at it. The bees come along as well.";
  scene.words = "sunflowers flowers yellow summer sun bees bee honey hive scarecrow crow bicycle lavender farm house south france provence country follow";
  scene.view = { yaw: 0.2, pitch: 0.32, distance: 17, target: [0, 0.72, 0] };
  scene.light = "day";
  scene.key = [-0.42, 0.66, 0.62];
  scene.lampColour = "#FFE6A0";
  scene.air = { ...scene.air, drift: [2.4, 0.18, 0.9, 2] };
  scene.sky = skyLike("soft-lagoon", { stops: ["#2B78C8", "#4C9FE0", "#86C8EE", "#C7E8F2", "#FFF3CF"], loop: 40 });
  const kit = new Kit(scene, 4711);
  const [white, black, wood, dark, red, iron, trim] = (["white", "black", "wood", "dark", "cloth", "iron", "trim"] as const).map((name) => kit.mat(name));
  const meadow = kit.mat("meadow", { surface: "grass", gain: 0.9, grain: 0.13 });
  const earth = kit.mat("earth", { surface: "roof", gain: 1.02, glow: 0.2, grain: 0.1 });
  const petal = kit.mat("petal", { surface: "light", gain: 1.06, glow: 0.42, grain: 0.05 });
  const gold = kit.mat("gold", { surface: "light", gain: 0.76, glow: 0.12, grain: 0.05 });
  const amber = kit.mat("amber", { surface: "roof", gain: 1.35, glow: 0.3, grain: 0.05 });
  const seeds = kit.mat("seeds", { surface: "wood", gain: 0.92, grain: 0.12 });
  const stem = kit.mat("stem", { surface: "grass", gain: 0.92, grain: 0.06 });
  const lavender = kit.mat("lavender", { surface: "bloom", gain: 1.02, glow: 0.06, grain: 0.12 });
  const straw = kit.mat("straw", { surface: "light", gain: 0.84, glow: 0.34, grain: 0.1 });
  const blade = kit.mat("blade", { surface: "grass", gain: 1.12, glow: 0.24, grain: 0.06 });
  const blue = kit.mat("blue", { surface: "water", gain: 0.95, glow: 0.06, grain: 0.05 });
  const skin = kit.mat("skin", { surface: "roof", gain: 1.3, glow: 0.4, grain: 0.03 });

  // ── the land: a lane, rows of flowers up the hill, lavender on the other side ──
  kit.slab({ w: W, d: D, deep: 0.5, hill: land, fine: 0.5, paint: (x, z) => {
    if (lane(x, z) < 0) return { mat: earth, tone: 0.96 + 0.14 * noise(x * 8, 1, z * 8) - (Math.abs(lane(x, z) + 0.12) < 0.03 ? 0.12 : 0) };
    if (z < -0.35 && x > 1.35) return { mat: fract((x + z * 0.35) / 0.3) < 0.55 ? lavender : earth, tone: 0.86 + 0.2 * noise(x * 9, 1, z * 9) };
    if (z < -0.35) return { mat: fract((x - z * 0.3) / 0.26) < 0.62 ? kit.mat("pine") : meadow, tone: 1.05 + 0.2 * noise(x * 7, 1, z * 7) };
    return { mat: meadow, tone: 0.95 + 0.17 * noise(x * 2.4, 3, z * 2.4) };
  } });
  // Too many to count, small enough to be far away, and all looking the same way.
  for (let row = 0; row < 11; row++) for (let k = 0; k < 40; k++) {
    const z = -0.52 - row * 0.16 + 0.05 * (kit.rnd() - 0.5);
    const x = -W + 0.12 + k * 0.17 + (row % 2) * 0.085 + 0.05 * (kit.rnd() - 0.5);
    if (x > 1.25 || lane(x, z) < 0.07 || Math.abs(x) > W - 0.08 || (Math.abs(x - 0.55) < 0.75 && z < -1.32)) continue;
    const y = land(x, z) + 0.15 + 0.05 * kit.rnd();
    scene.disc({ at: [x, y - 0.07, z], faces: [0, 0.5, 1], r: 0.036, mat: stem, moves: DISC.sway, start: 0.2 });
    scene.disc({ at: [x, y, z + 0.01], faces: [-0.2, 0.5, 1], r: 0.052, mat: gold, moves: DISC.sway, start: 0.5, tone: 0.86 + 0.16 * kit.rnd() });
    scene.disc({ at: [x - 0.004, y + 0.012, z + 0.035], faces: [-0.2, 0.5, 1], r: 0.023, mat: seeds, moves: DISC.sway, start: 0.5 });
  }
  for (let row = 0; row < 7; row++) for (let k = 0; k < 26; k++) {
    const x = 1.52 + row * 0.3 + 0.03 * (kit.rnd() - 0.5) - (-0.45 - k * 0.066) * -0.35;
    const z = -0.45 - k * 0.066;
    if (x > W - 0.06 || x < 1.38 || z < -D + 0.06) continue;
    for (const [dx, h] of [[-0.03, 0.07], [0.03, 0.1], [0, 0.14]]) scene.disc({ at: [x + dx, land(x, z) + h, z], faces: [0, 0.6, 0.8], r: 0.032, mat: lavender, moves: DISC.sway, start: h * 3, tone: 0.85 + h * 2 });
  }

  // ── a farmhouse with blue shutters, and two cypresses ──
  const H: Vec3 = [0.72, land(0.72, -1.72) - 0.05, -1.76];
  scene.put(kit.house({ w: 0.62, d: 0.36, h: 0.56, roof: 0.3, eave: 0.09, walls: "stone", wallMat: trim, roofMat: earth, door: 0, windows: [["front", -0.36, 0.34, 0.1, 0.12], ["front", 0.36, 0.34, 0.1, 0.12]] }), H, { yaw: 0.1, size: 1.12 });
  const shut = [-1, 1].map((s) => scene.part({ pivot: [H[0] + s * 0.54, H[1] + 0.38, H[2] + 0.42] }));
  for (const [i, s] of [[0, -1], [1, 1]] as const) scene.add(box(H[0] + s * 0.42, H[1] + 0.38, H[2] + 0.45 - s * 0.04, 0.125, 0.15, 0.014), (_x, y) => ({ mat: blue, tone: fract(y / 0.055) < 0.25 ? 0.74 : 1.05 }), { part: shut[i] });
  scene.lamp([H[0], H[1] + 0.4, H[2] + 0.8], { reach: 0.9, power: 0.8, group: 1 });
  for (const [x, z, h] of [[-0.42, -1.92, 0.98], [1.72, -1.86, 1.12]]) scene.add(uneven(ellipsoid(x, land(x, z) + h * 0.52, z, 0.13, h * 0.55, 0.13), 0.03, 11), (X, y, Z) => ({ mat: kit.mat("pine"), tone: 0.8 + 0.26 * noise(X * 20, y * 5, Z * 20) }));

  // ── the Sun, which is where you point ──
  const SUN: Vec3 = [0, 2.2, 2.05];
  const sun = scene.follower({ home: SUN, from: [-4.4, 0.1, SUN[2]], to: [4.4, 3.4, SUN[2]], speed: 100 });
  const shines = scene.part({ pivot: SUN, axis: [0, 0, 1], turns: 1, with: { who: sun, when: "called" } });
  const glow = kit.mat("sun", { surface: "light", gain: 0.86, glow: 0.8, grain: 0, soft: true });
  scene.add(sphere(...SUN, 0.13), { mat: glow, tone: 1 }, { part: shines, shadow: false });
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    for (let i = 0; i < (k % 2 ? 3 : 5); i++) scene.disc({ at: [SUN[0] + Math.cos(a) * (0.19 + i * 0.032), SUN[1] + Math.sin(a) * (0.19 + i * 0.032), SUN[2]], faces: [0, 0.1, 1], r: 0.026 - i * 0.002, mat: glow, moves: DISC.part + shines });
  }
  scene.lamp(SUN, { reach: 1.6, power: 0.9, group: 0, halo: 0.7, part: shines });

  // ── the tall ones, who watch it ──
  const looks = unit([-0.18, 0.22, 1]);
  const flower = (r: number, k: number, glasses: boolean): Thing => {
    const n = 13 + (k % 3);
    const t = new Thing()
      .add(shape((x, y, z) => {
        const out = flat(x, y);
        const a = Math.atan2(y, x) * n * 0.5 + k;
        // Petals lean forwards, and end in a point.
        const wide = out - r * (0.72 + 0.34 * Math.abs(Math.cos(a)) ** 0.7);
        return Math.max(wide, Math.abs(z - 0.03 - out * out * 0.35) - 0.02) * 0.7;
      }, [0, 0, 0.03], r * 1.2), (x, y) => ({ mat: flat(x, y) > r * 0.8 ? petal : fract((Math.atan2(y, x) * n) / TAU + k * 0.16) < 0.24 ? amber : petal, tone: 1 }))
      .add(ellipsoid(0, 0, 0.035, r * 0.52, r * 0.52, 0.055), (x, y) => {
        const out = flat(x, y) / (r * 0.52);
        return { mat: out > 0.86 ? amber : seeds, tone: out > 0.86 ? 0.9 : out < 0.42 ? 1.5 : 0.85 + 0.35 * fract(Math.atan2(y, x) * 2.1 + out * 9) };
      })
      .add(ellipsoid(0, 0, -0.035, r * 0.4, r * 0.4, 0.05), stem)
      .add(melted(0.01, pole([0, 0, -0.05], [0, -0.03, -0.12], 0.032), pole([0, -0.03, -0.12], [0, -0.13, -0.13], 0.032)), stem);
    if (glasses) {
      for (const s of [-1, 1]) for (const [dx, dy] of [[-0.035, 0.018], [0, 0.018], [0.035, 0.018], [-0.024, -0.014], [0.014, -0.014], [0, 0]]) t.disc({ at: [s * 0.075 + s * dx, 0.045 + dy, 0.115], faces: [0, 0, 1], r: 0.024, mat: black, light: [1, 0.6, 0, 0] });
      for (let i = -9; i <= 9; i++) t.disc({ at: [i * 0.018, 0.075, 0.112], faces: [0, 0, 1], r: 0.013, mat: black, light: [1, 0.6, 0, 0] });
      for (let i = -3; i <= 3; i++) t.disc({ at: [i * 0.018, -0.055 + 0.0022 * i * i, 0.115], faces: [0, 0, 1], r: 0.012, mat: black, light: [1, 0.6, 0, 0] });
    }
    return t;
  };
  const tall: [number, number, number, number][] = [
    [-2.95, 0.3, 1.42, 0.27], [-2.35, 0.08, 1.7, 0.29], [-1.72, 0.32, 1.38, 0.26], [-1.1, 0.02, 1.58, 0.28],
    [-2.68, 0.98, 0.98, 0.26], [-2.02, 0.84, 1.16, 0.28], [-1.4, 1.0, 0.92, 0.25], [-0.72, 0.72, 1.18, 0.27],
    [-2.32, 1.62, 0.62, 0.24], [-1.62, 1.72, 0.7, 0.25], [-0.78, 1.5, 0.66, 0.24],
    [1.95, 0.72, 1.06, 0.27], [2.62, 0.5, 1.34, 0.29], [2.95, 1.22, 0.86, 0.25], [2.2, 1.5, 0.66, 0.25],
  ];
  const heads = tall.map(([x, z, h, r], k) => {
    const y = land(x, z);
    const top: Vec3 = [x, y + h, z];
    scene.add(melted(0.01, pole([x + 0.03 * Math.sin(k * 2), y - 0.05, z - 0.13], [x, y + h - 0.12, z - 0.13], 0.036, 0.03)), { mat: stem, tone: 0.95 });
    for (let i = 0; i < Math.round(h * 2.6); i++) {
      const a = k * 1.3 + i * 2.5;
      const up = y + 0.16 + i * 0.27;
      if (up > y + h - 0.3) break;
      const out: Vec3 = [Math.cos(a), 0.1, Math.sin(a) * 0.6 + 0.35];
      scene.add(tipped(ellipsoid(x + out[0] * 0.16, up, z - 0.13 + out[2] * 0.16, 0.13, 0.015, 0.075), [x, up, z - 0.13], [out[2], 0, -out[0]], -0.42), (X, _y, Z) => ({ mat: blade, tone: flat(X - x, Z - z + 0.13) < 0.05 ? 0.75 : i % 2 ? 1.1 : 0.92 }));
    }
    const head = scene.part({ pivot: top, axis: [0, 0, 1], swing: 0.05, beats: 3 + (k % 3), start: (k * 0.8) % TAU, watch: { front: looks, most: 1.25 } });
    // Made facing the front, and turned to where they look while nobody points.
    scene.put(flower(r * 1.12, k, k === 7), top, { yaw: Math.atan2(looks[0], looks[2]), part: head });
    return head;
  });

  // ── bees, who come along ──
  const front: Vec3 = [1, 0, 0];
  const hive: Vec3 = [1.42, 0, 0.32];
  for (const k of [0, 1, 2]) {
    const through = Array.from({ length: 6 }, (_, i): Vec3 => {
      const a = (i / 6) * TAU + k * 2.1;
      return [hive[0] + Math.cos(a) * (0.42 + 0.14 * k), 0.95 + 0.14 * k + 0.12 * Math.sin(a * 2 + k), hive[2] + 0.35 + 0.22 * Math.sin(a)];
    });
    const home = through[0];
    const who = scene.follower({ home, front, from: [-3.1, 0.35, 0.5], to: [3.1, 3.0, 1.7], speed: 1.7 + 0.35 * k, circles: 0.36 + 0.13 * k, round: { through, laps: 3 + k } });
    const body = scene.part({ pivot: home, with: { who } });
    scene.put(new Thing()
      .add(ellipsoid(0, 0, 0, 0.115, 0.082, 0.082), (x) => ({ mat: fract((x + 1) / 0.062) < 0.45 ? black : gold, tone: 1.05 }))
      .add(sphere(0.115, 0.012, 0, 0.055), black)
      .add(cone(-0.13, 0, 0, 0.012, 0.012, 0.01), black), home, { part: body });
    for (const s of [-1, 1]) scene.disc({ at: [home[0] + 0.15, home[1] + 0.025, home[2] + s * 0.034], faces: [1, 0.2, s], r: 0.014, mat: white, moves: DISC.part + body });
    const wings = scene.part({ pivot: [home[0], home[1] + 0.06, home[2]], axis: front, swing: 0.6, beats: 40, start: k, with: { who } });
    for (const s of [-1, 1]) for (const [dx, dy, dz, r] of [[0, 0.04, 0.05, 0.036], [-0.015, 0.075, 0.09, 0.042], [-0.045, 0.055, 0.07, 0.032]]) scene.disc({ at: [home[0] + dx, home[1] + 0.05 + dy, home[2] + s * dz], faces: [0, 1, 0.8], r, mat: kit.mat("wing", { surface: "snow", gain: 1.1, glow: 0.3, soft: true }), moves: DISC.part + wings });
  }
  scene.add(together(box(hive[0], 0.13, hive[2], 0.22, 0.02, 0.2), ...[[-0.17, -0.15], [0.17, -0.15], [-0.17, 0.15], [0.17, 0.15]].map(([a, b]) => pole([hive[0] + a, 0, hive[2] + b], [hive[0] + a, 0.13, hive[2] + b], 0.024))), wood);
  scene.add(box(hive[0], 0.3, hive[2], 0.185, 0.15, 0.165, 0.01), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && Math.abs(y - 0.19) < 0.018 && Math.abs(x - hive[0]) < 0.1 ? black : white, tone: Math.abs(y - 0.31) < 0.01 ? 0.72 : 1 }));
  const lid = scene.part({ pivot: [hive[0] + 0.2, 0.46, hive[2]], axis: [0, 0, 1] });
  scene.add(box(hive[0], 0.475, hive[2], 0.215, 0.028, 0.195, 0.01), { mat: blue, tone: 1 }, { part: lid });

  // ── a scarecrow and its crow ──
  const S: Vec3 = [-0.12, 0, -0.02];
  scene.add(pole([S[0], -0.05, S[2]], [S[0], 0.6, S[2]], 0.03), wood);
  const dances = scene.part({ pivot: [S[0], 0.5, S[2]], axis: [0, 1, 0], swing: 0.12, beats: 2 });
  scene.put(new Thing()
    .add(together(box(0, 1.02, 0, 0.5, 0.075, 0.07, 0.05), box(0, 0.84, 0, 0.17, 0.24, 0.1, 0.05)), (x, y) => ({ mat: fract((x + 3) / 0.13) < 0.5 === fract(y / 0.13) < 0.5 ? red : kit.mat("wine", { surface: "cloth", gain: 0.72 }), tone: 1 }))
    .add(box(0, 0.62, 0, 0.13, 0.16, 0.085, 0.04), (x, y) => ({ mat: y < 0.72 && x > 0.03 && y > 0.6 && x < 0.1 ? straw : blue, tone: 0.8 }))
    .add(sphere(0, 1.24, 0.02, 0.125), straw)
    .add(together(cylinder(0, 1.33, 0.02, 0.215, 0.012, 0.01), cone(0, 1.42, 0.02, 0.12, 0.07, 0.09)), (_x, y) => ({ mat: y > 1.34 && y < 1.375 ? red : amber, tone: 1 }))
    .add(together(sphere(-0.045, 1.26, 0.133, 0.017), sphere(0.045, 1.26, 0.133, 0.017), capsule([-0.045, 1.185, 0.125], [0.045, 1.185, 0.125], 0.009)), black), S, { yaw: 0.05, part: dances });
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) scene.disc({ at: [S[0] + s * (0.52 + 0.035 * (i % 3)), 1.02 + (Math.floor(i / 3) - 1) * 0.045, S[2] + 0.02], faces: [0, 0.2, 1], r: 0.024, mat: straw, moves: DISC.part + dances });
  const C: Vec3 = [S[0] + 0.36, 1.1, S[2]];
  const flies = scene.part({ pivot: C, swing: 0.2, beats: 2, watch: { front: [0.4, 0, 1], most: 0.9 } });
  scene.put(kit.bird("iron", "iron", "brass"), C, { yaw: 0.4, size: 1.35, part: flies });

  // ── a bicycle by the lane ──
  const B: Vec3 = [1.32, 0, 1.28];
  const bike = scene.part({ pivot: B, axis: [1, 0, 0] });
  const wheels: Vec3[] = [[B[0] - 0.31, 0.2, B[2]], [B[0] + 0.31, 0.2, B[2]]];
  scene.add(together(...wheels.map((w) => tipped(ring(w[0], w[1], w[2], 0.18, 0.02), w, [1, 0, 0], Math.PI / 2))), black, { part: bike });
  for (const w of wheels) for (let k = 0; k < 6; k++) scene.add(pole(w, [w[0] + Math.cos((k * TAU) / 6) * 0.17, w[1] + Math.sin((k * TAU) / 6) * 0.17, w[2]], 0.008), { mat: iron, tone: 1.4 }, { part: bike });
  const [seat, crank, bars]: Vec3[] = [[B[0] - 0.13, 0.46, B[2]], [B[0] - 0.04, 0.2, B[2]], [B[0] + 0.2, 0.48, B[2]]];
  scene.add(together(pole(wheels[0], crank, 0.017), pole(crank, seat, 0.019), pole(seat, wheels[0], 0.015), pole(seat, bars, 0.019), pole(crank, bars, 0.019), pole(bars, wheels[1], 0.017)), red, { part: bike });
  scene.add(together(ellipsoid(seat[0] - 0.02, seat[1] + 0.05, seat[2], 0.075, 0.025, 0.04), pole([bars[0] - 0.05, bars[1] + 0.08, bars[2] + 0.12], [bars[0] - 0.05, bars[1] + 0.08, bars[2] - 0.12], 0.015), pole(bars, [bars[0] - 0.03, bars[1] + 0.09, bars[2]], 0.015)), dark, { part: bike });
  scene.add(box(B[0] + 0.36, 0.5, B[2], 0.085, 0.07, 0.1, 0.02), (x, y) => ({ mat: straw, tone: fract((x + y) / 0.045) < 0.4 ? 0.76 : 1.1 }), { part: bike });
  for (let k = 0; k < 9; k++) scene.disc({ at: [B[0] + 0.3 + (k % 3) * 0.055, 0.6 + 0.03 * (k % 2), B[2] - 0.06 + Math.floor(k / 3) * 0.06], faces: [0, 0.6, 1], r: 0.032, mat: [petal, lavender, red][k % 3], moves: DISC.part + bike });

  // ── somebody who waters one more ──
  const P: Vec3 = [0.12, 0, 1.36];
  scene.add(together(cone(P[0], 0.085, P[2], 0.075, 0.105, 0.085), cylinder(P[0], 0.17, P[2], 0.115, 0.018)), earth);
  scene.add(cylinder(P[0], 0.175, P[2], 0.09, 0.016), kit.mat("soil"));
  scene.add(together(pole([P[0], 0.17, P[2]], [P[0], 0.27, P[2]], 0.017), tipped(ellipsoid(P[0] - 0.06, 0.28, P[2], 0.06, 0.013, 0.03), [P[0], 0.27, P[2]], [0, 0, 1], -0.5), tipped(ellipsoid(P[0] + 0.06, 0.28, P[2], 0.06, 0.013, 0.03), [P[0], 0.27, P[2]], [0, 0, 1], 0.5)), blade);
  // The rest of the flower waits in the ground.
  const grows = scene.part({ pivot: P, shown: [0, 0.72, 0] });
  scene.add(pole([P[0], -0.48, P[2]], [P[0], -0.2, P[2]], 0.024), blade, { part: grows });
  scene.put(flower(0.18, 3, false), [P[0], -0.21, P[2] + 0.12], { yaw: 0.05, part: grows });
  const G: Vec3 = [P[0] + 0.44, 0, P[2] - 0.22];
  scene.put(person(kit, { coat: "bloom", legs: blue, skin, hat: "straw", hatMat: straw, wave: false }), G, { yaw: -0.75, size: 1.32 });
  const can: Vec3 = [G[0] - 0.12, 0.3, G[2] + 0.16];
  const pours = scene.part({ pivot: can, axis: [0.35, 0, 1] });
  scene.add(together(cylinder(can[0], can[1], can[2], 0.065, 0.06), pole([can[0] - 0.05, can[1] - 0.02, can[2] + 0.01], [can[0] - 0.17, can[1] + 0.075, can[2] + 0.04], 0.016), sphere(can[0] - 0.175, can[1] + 0.08, can[2] + 0.04, 0.026)), { mat: iron, tone: 1.5 }, { part: pours });
  scene.add(tipped(ring(can[0] + 0.02, can[1] + 0.08, can[2], 0.05, 0.011), [can[0], can[1] + 0.08, can[2]], [1, 0, 0], Math.PI / 2), { mat: iron, tone: 1.2 }, { part: pours });
  const shower = scene.burst({ at: [P[0] + 0.12, 0.36, P[2] - 0.01], count: 60, mat: [kit.mat("splash"), blue], r: 0.02, speed: 0.35, gravity: 1.5, seconds: 1.3, way: [-0.5, -0.1, 0.1], spread: 0.5, wide: 0.03 });

  // ── somebody small among the stems, and a bale ──
  const peeps = scene.part({ pivot: [-1.12, 0, 1.28], shown: [0.42, 0, 0.1] });
  scene.put(new Thing()
    .add(uneven(ellipsoid(-0.02, 0.1, 0, 0.16, 0.1, 0.11), 0.03, 19), { mat: seeds, tone: 1.2 })
    .add(melted(0.02, sphere(0.13, 0.085, 0, 0.062), cone(0.2, 0.07, 0, 0.02, 0.02, 0.02)), skin)
    .add(together(sphere(0.225, 0.075, 0, 0.018), sphere(0.165, 0.112, 0.042, 0.013), sphere(0.165, 0.112, -0.042, 0.013)), black), [-1.12, 0.0, 1.28], { yaw: -0.35, size: 1.15, part: peeps });
  const L: Vec3 = [2.55, 0.21, 1.88];
  const rolls = scene.part({ pivot: L, axis: [0, 0, 1] });
  scene.add(tipped(cylinder(L[0], L[1], L[2], 0.2, 0.17, 0.03), L, [1, 0, 0], Math.PI / 2), (x, y, z, _nx, _ny, nz) => ({ mat: straw, tone: Math.abs(nz) > 0.7 ? (fract((flat(x - L[0], y - L[1]) + Math.atan2(y - L[1], x - L[0]) * 0.0127) / 0.08) < 0.4 ? 0.62 : 1.08) : 0.92 + 0.22 * noise(x * 30, y * 30, z * 6) }), { part: rolls });
  kit.tufts(240, [W - 0.1, D - 0.1], land, (x, z) => z > -0.3 && lane(x, z) > 0.05, { mat: stem, flowers: [red, white, lavender], often: 0.3, tall: 0.14 });

  // ── what a touch does ──
  const ting = burstOf(scene, { speed: 0.8, gravity: -0.1, seconds: 2.2, whole: true }, pictures(NOTE, { x: white }, [0, 1, 2].map((k) => ({ at: [B[0] + (k - 1) * 0.26, 0.72, B[2] + 0.2] as Vec3, way: [(k - 1) * 0.4, 0.9, 0] as Vec3, start: 0.2 * k })), 0.034));
  const shaken = scene.burst({ at: [tall[1][0], tall[1][2], tall[1][1] + 0.12], count: 60, mat: [seeds, petal], r: 0.026, speed: 1.0, gravity: 2.1, seconds: 1.8, spread: 1.3, wide: 0.16 });
  const petals = scene.burst({ at: [-1.6, 1.25, 0.9], count: 130, mat: [petal, amber], r: 0.034, speed: 1.6, gravity: 0.45, seconds: 3, way: [1, 0.25, 0.1], spread: 0.6, wide: 0.9 });
  scene.spot("Shake the tallest sunflower", [tall[1][0], tall[1][2], tall[1][1]], 0.34, act.swing(heads[1], 1.6, { turn: 0.5 }), act.burst(shaken));
  scene.spot("Let the sunflower in sunglasses nod", [tall[7][0], tall[7][2], tall[7][1]], 0.32, ...[0, 0.42, 0.84].map((after) => act.hop(heads[7], 0.4, 0.07, { turn: 0.22, after })));
  scene.spot("Send the crow up", [C[0], C[1] + 0.08, C[2]], 0.2, act.bow(flies, 3.2, [0.5, 1.1, 0.2]), act.spin(flies, 3.2, 2));
  scene.spot("Twirl the scarecrow", [S[0], 1.05, S[2]], 0.42, act.spin(dances, 2, 2), act.bow(flies, 1.9, [0.1, 0.75, 0]));
  scene.spot("Ring the bicycle bell", [bars[0], bars[1], bars[2]], 0.28, act.swing(bike, 0.9, { turn: 0.09 }), act.burst(ting));
  scene.spot("Open or close the beehive", [hive[0], 0.36, hive[2]], 0.3, act.flip(lid, 0.8, { turn: -1.75 }), act.burst(scene.burst({ at: [hive[0], 0.5, hive[2]], count: 26, mat: [petal, black], r: 0.028, speed: 0.95, gravity: -0.2, seconds: 2.4, spread: 0.9, wide: 0.1 })));
  scene.spot("Water the seedling", [P[0], 0.25, P[2]], 0.26, act.go(pours, 2.2, { turn: 0.55 }), act.burst(shower, 0.45), act.go(grows, 9, { move: [0, 0.72, 0], after: 0.8 }));
  scene.spot("Tickle the hedgehog", [-1.12, 0.1, 1.3], 0.26, act.go(peeps, 3, { move: [0.42, 0, 0.1] }), act.hop(peeps, 0.4, 0.12, { after: 1.4 }));
  scene.spot("Roll the straw bale", L, 0.3, act.go(rolls, 3, { turn: 3.2, move: [-0.64, 0, 0] }));
  scene.spot("Open the farmhouse shutters", [H[0], H[1] + 0.35, H[2] + 0.4], 0.5, ...shut.map((p, i) => act.go(p, 4, { turn: i ? -1.9 : 1.9 })));
  scene.spot("Blow over the whole field", [[-1.9, 0.9, 0.9], [-1.2, 1.1, 0.5]], 0.5, ...heads.map((p, k) => act.swing(p, 1.5, { turn: -0.42, after: 0.1 + (tall[k][0] + 3) * 0.14 })), act.burst(petals));
  return scene;
}
