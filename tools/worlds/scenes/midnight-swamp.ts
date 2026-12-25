import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { frog } from "../animals";
import { burstOf, leaning, person, roundTrip } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

const POOL = 2.62;
/** Where a place in something lies once that stands at `base`, turned to `yaw`. */
const from = (base: Vec3, yaw: number, [x, y, z]: Vec3): Vec3 => [base[0] + x * Math.cos(yaw) + z * Math.sin(yaw), base[1] + y, base[2] + z * Math.cos(yaw) - x * Math.sin(yaw)];

export function midnightSwamp(): Scene {
  const scene = new Scene("midnight-swamp", "Midnight swamp", { rock: "#78898E", grass: "#93C24E", wall: "#EADBB6", roof: "#C1623F", wood: "#8A664C", water: "#2F7466", light: "#FFD36B", pine: "#2F6A4C", cloth: "#E25D42", bloom: "#F2A2C4", metal: "#93ADA8", snow: "#F1F7E8" });
  scene.about = "Down in the swamp the frogs have the stage, the crocodile has a table, and something old sleeps in the mud.";
  scene.words = "bayou marsh everglades crocodile alligator frogs banjo cabin shack stilts fireflies heron raccoon possum monster ghost light will-o'-the-wisp cypress moss boat fishing night turtle";
  scene.view = { yaw: 0.3, pitch: 0.29, distance: 18.5, target: [0, 0.72, 0] };
  scene.light = "night";
  scene.key = [-0.55, 0.7, 0.5];
  scene.lampColour = "#FFD694";
  scene.sky = skyLike("pack-everforest-dark", { stops: ["#0A1A1E", "#0F2C2B", "#19463D", "#31694F", "#7DAF78"], loop: 40 });
  const kit = new Kit(scene, 907);
  const [wood, plank, gold, red, white, black, iron, rust, straw, skin, lit, glow, blue, fur, pale, pink, frogGreen, weed, moss, leaf, mud, scale, wisp, silver] = [
    kit.mat("wood", { glow: 0.3 }), kit.mat("plank", { surface: "wood", gain: 1.22, glow: 0.3 }), kit.mat("brass", { glow: 0.5 }), kit.mat("cloth", { glow: 0.5 }), kit.mat("white", { glow: 0.6 }), kit.mat("black"), kit.mat("iron", { glow: 0.3 }), kit.mat("roof", { glow: 0.34 }),
    kit.mat("straw", { surface: "light", gain: 0.82, glow: 0.5 }), kit.mat("skin", { surface: "wall", gain: 0.94, glow: 0.7 }), kit.mat("lit"), kit.mat("glow"), kit.mat("overalls", { surface: "water", gain: 1.3, glow: 0.5 }), kit.mat("fur", { surface: "rock", gain: 1.16, glow: 0.66 }), kit.mat("pale", { surface: "wall", gain: 1, glow: 0.62 }), kit.mat("bloom", { glow: 0.55 }),
    kit.mat("frog", { surface: "grass", gain: 0.95, glow: 0.82 }), kit.mat("duckweed", { surface: "grass", gain: 0.82, glow: 0.3 }), kit.mat("hanging moss", { surface: "grass", gain: 0.62, glow: 0.24 }), kit.mat("pine", { glow: 0.22 }), kit.mat("soil", { glow: 0.2 }), kit.mat("scales", { surface: "grass", gain: 0.78, glow: 0.62 }),
    kit.mat("wisp", { surface: "water", gain: 2.3, glow: 1 }), kit.mat("metal", { glow: 0.46 }),
  ];
  kit.mat("water", { gain: 0.98, glow: 0.3 });

  // ── the water, green with duckweed ──
  kit.sea({ w: POOL, d: POOL, y: 0, deep: 0.82, edge: 0.24, round: true });
  for (let i = 0; i < 1500; i++) {
    const [a, r] = [kit.rnd() * Math.PI * 2, Math.sqrt(kit.rnd()) * (POOL - 0.09)];
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    // None where the crocodile lies and where the frogs sit: they would vanish in it.
    if (noise(x * 1.15, 4, z * 1.15) < 0.16 || flat((x - 1.2 + (z - 1.4) * 0.33) / 1.5, (z - 1.4 + (x - 1.2) * 0.33) / 0.36) < 1 || flat((x + 1.22 - (z - 1.5) * 1.5) / 1.1, (z - 1.5 - (x + 1.22) * 0.65) / 0.5) < 1) continue;
    scene.disc({ at: [x, 0.066, z], faces: [0, 1, 0], r: kit.between(0.018, 0.036), mat: weed, moves: DISC.wave, tone: kit.between(0.8, 1.12) });
  }
  const pad = (x: number, z: number, r: number, turn: number) =>
    scene.add(without(cylinder(x, 0.075, z, r, 0.018, 0.01), shape((px, _y, pz) => Math.abs(Math.atan2(pz - z, px - x) - turn) * flat(px - x, pz - z) - r * 0.24, [x, 0.07, z], r)), (px, _y, pz) => ({ mat: leaf, tone: Math.abs(Math.sin(Math.atan2(pz - z, px - x) * 4)) < 0.12 || flat(px - x, pz - z) > r - 0.035 ? 1.5 : 1.15 }), { shadow: false });
  const lily = (x: number, y: number, z: number, size: number, part?: number) =>
    scene.put(new Thing().add(together(...[0, 1, 2, 3, 4, 5].map((i) => tipped(ellipsoid(0, 0.09, 0.03, 0.036, 0.075, 0.018), [0, 0.02, 0], [Math.cos(i * 1.047), 0, -Math.sin(i * 1.047)], 0.62))), (_x, h) => ({ mat: pink, tone: 0.86 + h * 1.8 })).add(sphere(0, 0.07, 0, 0.028), gold), [x, y, z], { size, ...(part !== undefined && { part }) });

  // ── the old cypress, with moss on it and somebody in it ──
  const T: Vec3 = [-1.45, 0, -0.8];
  const middle = (y: number) => T[0] + 0.12 * y + 0.05 * Math.sin(y * 2.4);
  const trunk = (at: Vec3, tall: number, thick: number, lean: (y: number) => number) =>
    shape(
      (x, y, z) => {
        const [u, w] = [x - at[0] - lean(y), z - at[2]];
        const flare = Math.exp(-Math.max(0, y) * 3.2);
        const ridges = 1 + (0.34 * flare + 0.05) * Math.cos(Math.atan2(w, u) * 6 + 0.7 + y * 0.6);
        return Math.max((flat(u, w) - (thick + thick * 2.1 * flare) * ridges) * 0.5, -0.12 - y, y - tall);
      },
      [at[0] + 0.1, tall / 2, at[2]],
      tall / 2 + 0.6
    );
  const bark = (x: number, y: number, z: number, nx: number, ny: number) => (noise(x * 4, y * 2.6, z * 4) + 0.5 * ny - 0.3 * nx > 0.5 ? { mat: moss, tone: 1.15 } : { mat: wood, tone: 0.86 + 0.3 * noise(x * 11, y * 2.2, z * 11) });
  const HOLE: Vec3 = [middle(0.86) + 0.03, 0.86, T[2] + 0.2];
  scene.add(without(trunk(T, 2.25, 0.165, (y) => middle(y) - T[0]), ellipsoid(HOLE[0], HOLE[1], HOLE[2], 0.085, 0.13, 0.14)), (x, y, z, nx, ny) => (Math.hypot((x - HOLE[0]) / 0.1, (y - HOLE[1]) / 0.145) < 1 && z > T[2] ? { mat: black, tone: 0.8 } : bark(x, y, z, nx, ny)));
  for (const x of [-0.032, 0.032]) scene.disc({ at: [HOLE[0] + x + 0.02, HOLE[1] + 0.02, HOLE[2] + 0.02], faces: [0.2, 0, 1], r: 0.021, mat: glow, moves: DISC.twinkle, light: [1, 1, 0, 0] });
  const limbs: [Vec3[], number][] = [
    [[[middle(1.3), 1.3, T[2]], [-0.85, 1.6, -0.78], [-0.2, 1.68, -0.72], [0.34, 1.9, -0.72]], 0.085],
    [[[middle(1.45), 1.42, T[2]], [-1.86, 1.72, -0.7], [-2.36, 1.68, -0.56]], 0.07],
    [[[middle(2.1), 2.05, T[2]], [-0.92, 2.5, -0.92]], 0.075],
    [[[middle(2.1), 2.05, T[2]], [-1.78, 2.46, -0.98]], 0.075],
  ];
  for (const [way, thick] of limbs) for (let i = 1; i < way.length; i++) scene.add(pole(way[i - 1], way[i], thick * (1 - (i - 1) / way.length), thick * (1 - i / way.length)), (x, y, z, nx, ny) => bark(x, y, z, nx, ny));
  const crowns: [number, number, number, number][] = [[-1.32, 2.26, -0.95, 0.52], [-0.84, 2.3, -0.84, 0.38], [-1.86, 2.2, -0.95, 0.42], [-2.4, 1.6, -0.6, 0.26], [0.36, 1.78, -0.76, 0.3]];
  /** A strand of moss that hangs down and stirs. */
  const strand = (x: number, y: number, z: number, long: number) => {
    const n = Math.round(long / 0.03);
    for (let k = 0; k <= n; k++) scene.disc({ at: [x + 0.014 * Math.sin(k * 0.8 + x * 9), y - k * 0.03, z], faces: [0.25, 0.25, 1], r: mix(0.031, 0.014, k / n), mat: moss, moves: DISC.sway, start: 0.1 + (0.5 * k) / n, tone: 0.82 + 0.3 * shadeOf(Math.round(x * 90), k) });
  };
  const draped = (tops: [number, number, number, number][], each: number) => {
    for (const [x, y, z, r] of tops) {
      scene.put(kit.bush(r, "pine"), [x, y, z]);
      for (let i = 0; i < 420 * r; i++) {
        const [a, up] = [kit.rnd() * Math.PI * 2, kit.between(-0.35, 1)];
        const w = Math.sqrt(1 - up * up);
        const out: Vec3 = [Math.cos(a) * w, up, Math.sin(a) * w];
        scene.disc({ at: [x + out[0] * r * 1.02, y + r * 0.62 + out[1] * r * 0.84, z + out[2] * r * 1.02], faces: [out[0], out[1] + 0.35, out[2]], r: kit.between(0.026, 0.044), mat: leaf, moves: DISC.sway, start: 0.14, tone: 1 + 0.4 * up });
      }
      for (let i = 0; i < each * r; i++) { const a = kit.between(-0.5, Math.PI + 0.5); strand(x + Math.cos(a) * r * 0.94, y + r * kit.between(0.25, 0.5), z + Math.sin(a) * r * 0.94, r * kit.between(0.7, 1.7)); }
    }
  };
  draped(crowns, 26);
  for (const [x, z] of [[-1.05, -0.74], [-0.72, -0.76], [0.06, -0.72]]) for (let i = 0; i < 3; i++) strand(x + kit.between(-0.09, 0.09), 1.6 + (x + 0.72) * 0.12, z + 0.07, kit.between(0.25, 0.5));
  for (const [x, z, h] of [[-0.86, -0.3, 0.34], [-0.98, -0.02, 0.22], [-2.1, -0.32, 0.4], [-1.98, -0.02, 0.24], [-0.72, -0.62, 0.26]]) scene.add(uneven(cone(x, h / 2 - 0.05, z, 0.085, 0.026, h / 2 + 0.04), 0.02, 9, x * 9), { mat: wood, tone: 0.95 });
  // Another one behind the cabin.
  scene.add(trunk([2.0, 0, -1.28], 2.1, 0.1, (y) => -0.06 * y), (x, y, z, nx, ny) => bark(x, y, z, nx, ny));
  draped([[1.86, 2.02, -1.3, 0.44], [2.2, 1.82, -1.2, 0.28], [1.46, 1.92, -1.36, 0.3]], 22);

  // ── the lodger with the long tail, and the swing ──
  const HOOK: Vec3 = [-2.02, 1.72, -0.62];
  const lodger = scene.part({ pivot: HOOK, axis: [0, 0, 1], swing: 0.06, beats: 5, near: { reach: 0.4, at: [HOOK[0], HOOK[1] - 0.45, HOOK[2]], turn: 0.3 } });
  const possum = new Thing()
    .add(together(tipped(ring(0, 0.0, 0, 0.075, 0.017), [0, 0, 0], [0, 0, 1], Math.PI / 2), pole([0.0, -0.06, 0.03], [0, -0.24, 0], 0.017, 0.022)), pink)
    .add(melted(0.03, ellipsoid(0, -0.36, 0, 0.09, 0.15, 0.08), ellipsoid(0, -0.5, 0.01, 0.055, 0.06, 0.05)), { mat: fur, tone: 1.2 })
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.06, -0.45, 0.04], [s * 0.085, -0.6, 0.07], 0.018), capsule([s * 0.05, -0.26, 0.04], [s * 0.05, -0.2, 0.09], 0.02)])), { mat: fur, tone: 0.8 })
    .add(melted(0.02, sphere(0, -0.565, 0.045, 0.058), ellipsoid(0, -0.572, 0.105, 0.026, 0.024, 0.04)), white)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.05, -0.62, 0.02, 0.026, 0.03, 0.013))), black)
    .add(sphere(0, -0.572, 0.148, 0.014), pink, { shadow: false });
  for (const x of [-0.025, 0.025]) possum.disc({ at: [x, -0.553, 0.103], faces: [x * 6, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] });
  scene.put(possum, HOOK, { yaw: 0.35, size: 1.2, part: lodger });
  const BOUGH: Vec3 = [-0.28, 1.67, -0.72];
  const swing = scene.part({ pivot: BOUGH, axis: [0, 0, 1], swing: 0.035, beats: 4 });
  const TYRE: Vec3 = [BOUGH[0], 0.74, BOUGH[2]];
  scene.add(tipped(ring(TYRE[0], TYRE[1], TYRE[2], 0.17, 0.056), TYRE, [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: iron, tone: fract((Math.atan2(y - TYRE[1], x - TYRE[0]) / Math.PI) * 9 + 9) < 0.3 ? 0.6 : 0.95 }), { part: swing });
  scene.add(pole([BOUGH[0], BOUGH[1], BOUGH[2]], [TYRE[0], TYRE[1] + 0.17, TYRE[2]], 0.012), straw, { part: swing });
  scene.put(person(kit, { coat: red, legs: blue, skin, hat: "none", sits: true }).add(melted(0.02, ellipsoid(0, 0.272, -0.012, 0.066, 0.045, 0.064), sphere(0, 0.225, -0.035, 0.055), sphere(-0.075, 0.24, -0.01, 0.03), sphere(0.075, 0.24, -0.01, 0.03)), { mat: wood, tone: 0.7 }), [TYRE[0], TYRE[1] - 0.11, TYRE[2] + 0.02], { yaw: 0.3, part: swing });

  // ── the cabin on its stilts ──
  const [CABIN, TURNED]: [Vec3, number] = [[1.04, 0.5, -0.72], -0.1];
  const on = (x: number, y: number, z: number) => from(CABIN, TURNED, [x, y, z]);
  const eaves = (z: number) => 0.74 - 0.2 * (z - 0.1);
  const cabin = new Thing()
    .add(box(0, -0.035, 0.1, 0.76, 0.035, 0.66, 0.006), (_x, _y, z) => ({ mat: plank, tone: fract((z + 9) / 0.1) < 0.14 ? 0.6 : 0.8 + 0.2 * shadeOf(Math.floor((z + 9) / 0.1), 2) }))
    .add(together(...[-0.64, 0.64].flatMap((x) => [-0.44, 0.24, 0.7].map((z) => pole([x * 1.04, -0.64, z], [x, 0, z], 0.036))), pole([-0.66, -0.46, 0.7], [0.1, -0.07, 0.7], 0.017), pole([0.66, -0.46, 0.7], [-0.1, -0.07, 0.7], 0.017)), { mat: wood, tone: 0.8 })
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.62, Math.abs(z + 0.14) - 0.38, -0.01 - y, (y - eaves(z)) * 0.98), [0, 0.4, -0.14], 0.9), (x, y, _z, nx, _ny, nz) => {
      const front = nz > 0.5;
      const u = Math.abs(nx) > 0.6 ? _z : x;
      const [door, window] = [front && Math.abs(x - 0.14) < 0.13 && y < 0.5, y > 0.2 && y < 0.46 && Math.abs(u + (front ? 0.36 : 0.12)) < 0.13];
      if (door) return Math.abs(x - 0.14) > 0.108 || y > 0.475 ? { mat: pale, tone: 0.8 } : { mat: lit, tone: 0.92 };
      if (window) { const [p, q] = [Math.abs(u + (front ? 0.36 : 0.12)), Math.abs(y - 0.33)]; return p > 0.105 || q > 0.105 || p < 0.013 || q < 0.013 ? { mat: pale, tone: 0.8 } : lit; }
      const n = Math.floor((u + 9) / 0.115);
      return { mat: shadeOf(n, 5) > 0.72 ? wood : plank, tone: fract((u + 9) / 0.115) < 0.13 ? 0.5 : 0.76 + 0.3 * shadeOf(n, 1) + 0.08 * noise(u * 20, y * 3, 1) };
    })
    .add(tipped(box(0, 0.768, 0.12, 0.8, 0.024, 0.78, 0.006), [0, 0.768, 0.12], [1, 0, 0], 0.197), (x, y, z) => ({ mat: noise(x * 2.6, 1, z * 2.6) > 0.2 ? iron : rust, tone: (fract((x + 9) / 0.09) < 0.4 ? 0.72 : 1.04) + (y > 5 ? 0 : 0.06) }))
    .add(together(...[-0.7, 0.7].map((x) => pole([x, 0, 0.71], [x, eaves(0.71) + 0.02, 0.71], 0.024))), { mat: wood, tone: 1.05 })
    .add(together(pole([-0.7, 0.2, 0.71], [-0.36, 0.2, 0.71], 0.018), pole([-0.7, 0.2, 0.28], [-0.7, 0.2, 0.71], 0.018), pole([0.7, 0.2, 0.28], [0.7, 0.2, 0.71], 0.018), pole([-0.36, 0, 0.71], [-0.36, 0.23, 0.71], 0.02), pole([-0.53, 0, 0.71], [-0.53, 0.2, 0.71], 0.013), pole([0.7, 0, 0.5], [0.7, 0.2, 0.5], 0.013)), { mat: plank, tone: 1 })
    .add(together(pole([0.36, 0.72, -0.28], [0.36, 1.04, -0.28], 0.038), pole([0.36, 1.04, -0.28], [0.45, 1.12, -0.28], 0.038), pole([0.45, 1.12, -0.28], [0.45, 1.2, -0.28], 0.038), cone(0.45, 1.25, -0.28, 0.075, 0.01, 0.025)), iron)
    .with(kit.smoke(9, "smoke", 0.05), [0.45, 1.27, -0.28]);
  for (let i = 0; i < 4; i++) cabin.add(box(-0.15, -0.1 - i * 0.1, 0.83 + i * 0.09, 0.15, 0.014, 0.05, 0.004), { mat: plank, tone: 1.1 - i * 0.05 });
  cabin.add(together(...[-0.29, -0.01].map((x) => pole([x, -0.04, 0.76], [x, -0.46, 1.14], 0.017))), wood);
  scene.put(cabin, CABIN, { yaw: TURNED });
  scene.lamp(on(0.14, 0.32, 0.42), { reach: 1.05, power: 1.1, group: 0, halo: 0 });
  const LANTERN = on(-0.15, 0.47, 0.66);
  scene.add(together(pole([LANTERN[0], LANTERN[1] + 0.05, LANTERN[2]], [LANTERN[0], LANTERN[1] + 0.13, LANTERN[2]], 0.008), cylinder(LANTERN[0], LANTERN[1] + 0.05, LANTERN[2], 0.04, 0.01), cylinder(LANTERN[0], LANTERN[1] - 0.05, LANTERN[2], 0.04, 0.01)), iron, { shadow: false });
  scene.add(cylinder(LANTERN[0], LANTERN[1], LANTERN[2], 0.034, 0.045), lit, { shadow: false });
  scene.lamp([LANTERN[0], LANTERN[1], LANTERN[2] + 0.06], { reach: 1.5, power: 1.15, group: 0, halo: 0.7 });

  // Somebody on the porch, with a banjo.
  const CHAIR = on(0.44, 0, 0.5);
  const strum = scene.part({ pivot: CHAIR, axis: [Math.cos(-0.1), 0, -Math.sin(-0.1)], swing: 0.045, beats: 8 });
  const player = new Thing()
    .add(together(box(0, 0.13, -0.01, 0.085, 0.012, 0.075, 0.004), box(0, 0.27, -0.09, 0.085, 0.14, 0.012, 0.004), ...[-0.08, 0.08].flatMap((x) => [capsule([x, 0.03, -0.15], [x, 0.015, 0.0], 0.012), capsule([x, 0.015, 0.0], [x, 0.03, 0.13], 0.012), pole([x, 0.02, 0.05], [x, 0.14, 0.05], 0.01)])), { mat: wood, tone: 1.1 })
    .with(person(kit, { coat: blue, legs: blue, skin, hat: "straw", hatMat: straw, sits: true }), [0, 0.145, 0])
    .add(ellipsoid(0, 0.325, 0.055, 0.045, 0.055, 0.03), white)
    .add(tipped(cylinder(-0.03, 0.2, 0.115, 0.062, 0.014), [-0.03, 0.2, 0.115], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x + 0.03, y - 0.2) > 0.048 ? gold : pale))
    .add(together(pole([0.02, 0.23, 0.12], [0.19, 0.35, 0.12], 0.012), box(0.205, 0.36, 0.12, 0.02, 0.015, 0.01)), { mat: wood, tone: 0.7 });
  scene.put(player, CHAIR, { yaw: -0.1, size: 1.08, part: strum, looks: 0.4 });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = (places: Vec3[], mats: number[]) => burstOf(scene, { speed: 0.02, gravity: -0.24, seconds: 2.8 }, places.flatMap(([x, y, z], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [x + i * 0.036, y - j * 0.036, z] as Vec3, faces: [0, 1, 0.1] as Vec3, r: 0.026, mat: mats[k % mats.length], start: (k % 3) * 0.5, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));
  const tune = notes([on(0.2, 0.86, 0.95), on(0.44, 1.0, 0.95), on(0.66, 0.84, 0.95)], [red, gold, pink]);

  // A jar of fireflies on the rail.
  const JAR = on(-0.53, 0.2, 0.71);
  scene.add(cylinder(JAR[0], JAR[1] + 0.075, JAR[2], 0.055, 0.062, 0.015), kit.mat("jar", { surface: "light", gain: 0.98, glow: 1 }), { shadow: false });
  const lid = scene.part({ pivot: [JAR[0], JAR[1] + 0.145, JAR[2]], axis: [0, 0, 1], near: { reach: 0.24, move: [0, 0.03, 0], turn: 0.25, stays: 0.6 } });
  scene.add(cylinder(JAR[0], JAR[1] + 0.15, JAR[2], 0.05, 0.014, 0.004), red, { part: lid });
  scene.lamp([JAR[0], JAR[1] + 0.08, JAR[2] + 0.07], { reach: 0.8, power: 0.9, group: 0, halo: 0.5 });
  const swarm = scene.burst({ at: [JAR[0], JAR[1] + 0.2, JAR[2]], count: 90, mat: glow, r: 0.03, speed: 0.62, gravity: -0.03, seconds: 6.5, spread: 1.5, wide: 0.05, way: [-0.5, 0.9, 0.5], light: [1, 1, 0, 0] });

  // ── the landing stage, the catch, and somebody who has an eye on it ──
  const DOCK: Vec3 = [0.64, 0.1, 0.55];
  scene.add(box(DOCK[0], DOCK[1], DOCK[2], 0.36, 0.022, 0.2, 0.005), (x) => ({ mat: plank, tone: fract((x + 9) / 0.1) < 0.14 ? 0.6 : 0.86 + 0.24 * shadeOf(Math.floor((x + 9) / 0.1), 4) }));
  scene.add(together(...[-0.32, 0.32].flatMap((x) => [-0.16, 0.17].map((z) => pole([DOCK[0] + x, -0.1, DOCK[2] + z], [DOCK[0] + x, DOCK[1] + 0.06, DOCK[2] + z], 0.025)))), wood);
  scene.add(together(pole([0.98, 0.1, 0.68], [0.98, 0.42, 0.68], 0.014), cylinder(0.98, 0.43, 0.68, 0.036, 0.009), cylinder(0.98, 0.54, 0.68, 0.036, 0.009)), wood);
  scene.add(cylinder(0.98, 0.485, 0.68, 0.031, 0.045), lit, { shadow: false });
  scene.lamp([0.98, 0.49, 0.74], { reach: 1.1, power: 1.1, group: 0, halo: 0.5 });
  const LINE: Vec3 = [0.8, DOCK[1] + 0.44, 0.44];
  scene.add(together(pole([LINE[0] - 0.13, DOCK[1], LINE[2]], [LINE[0] - 0.13, LINE[1] + 0.02, LINE[2]], 0.013), pole([LINE[0] + 0.15, DOCK[1], LINE[2]], [LINE[0] + 0.15, LINE[1] + 0.02, LINE[2]], 0.013), pole([LINE[0] - 0.16, LINE[1], LINE[2]], [LINE[0] + 0.18, LINE[1], LINE[2]], 0.011)), wood);
  const caught = (long: number, body: number, fins: number) => leaning(kit.fish(long, body, fins, { deep: 0.36 }), [1, 0, 0], -Math.PI / 2);
  for (const [x, body] of [[-0.06, silver], [0.03, red], [0.11, silver]] as const) scene.put(caught(0.22, body, gold), [LINE[0] + x, LINE[1] - 0.13, LINE[2] + 0.02], { yaw: Math.PI / 2 });
  const THIEF: Vec3 = [0.42, DOCK[1] + 0.022, 0.6];
  const thief = scene.part({ pivot: THIEF, axis: [0, 0, 1] });
  const raccoon = new Thing()
    .add(melted(0.025, ellipsoid(0, 0.12, 0, 0.082, 0.12, 0.07), sphere(0, 0.27, 0.015, 0.066)), (x, y, z) => (y > 0.262 && y < 0.302 && z > 0.02 ? black : { mat: fur, tone: y > 0.302 && z > 0.05 ? 1.35 : 0.98 + 0.1 * noise(x * 20, y * 20, z * 20) }))
    .add(ellipsoid(0, 0.248, 0.075, 0.034, 0.024, 0.036), white)
    .add(together(sphere(0, 0.256, 0.112, 0.014), ellipsoid(-0.03, 0.02, 0.035, 0.03, 0.02, 0.045), ellipsoid(0.04, 0.02, 0.035, 0.03, 0.02, 0.045)), black)
    .add(together(ellipsoid(-0.046, 0.335, 0.0, 0.022, 0.03, 0.014), ellipsoid(0.046, 0.335, 0.0, 0.022, 0.03, 0.014)), { mat: fur, tone: 0.75 })
    .add(melted(0.02, capsule([0.02, 0.04, -0.06], [0.13, 0.09, -0.13], 0.034), capsule([0.13, 0.09, -0.13], [0.17, 0.22, -0.13], 0.03)), (x, y) => ({ mat: fract((x + y) / 0.075) < 0.42 ? black : fur, tone: 1.1 }))
    .add(together(capsule([-0.07, 0.18, 0.02], [-0.045, 0.15, 0.095], 0.02), capsule([0.07, 0.18, 0.02], [0.045, 0.15, 0.095], 0.02)), { mat: fur, tone: 0.8 })
    .with(kit.fish(0.24, silver, gold, { deep: 0.36 }), [0, 0.15, 0.115], Math.PI / 2);
  for (const x of [-0.026, 0.026]) raccoon.disc({ at: [x, 0.283, 0.08], faces: [x * 5, 0, 1], r: 0.0115, mat: white, light: [1, 1, 0, 0] });
  scene.put(raccoon, THIEF, { yaw: 0.15, size: 1.08, part: thief, looks: 0.9 });
  const plunge = (at: Vec3, count = 46) => scene.burst({ at, count, mat: [kit.mat("water"), white], r: 0.032, speed: 1.1, gravity: 2.3, seconds: 1.2, spread: 0.7, wide: 0.09, way: [0, 1, 0] });
  const dive = plunge([0.12, 0.05, 0.86]);

  // ── the crocodile ──
  const [CROC, FACES, BIG]: [Vec3, number, number] = [[1.2, 0.02, 1.42], -1.25, 1.34];
  const croc = (x: number, y: number, z: number) => from(CROC, FACES, [x * BIG, y * BIG, z * BIG]);
  const hide = (x: number, y: number, z: number) => ({ mat: scale, tone: 0.86 + 0.24 * noise(x * 13, y * 13, z * 13) + (y < 0.05 ? 0.28 : 0) });
  const jaw = scene.part({ pivot: croc(0, 0.075, 0.2), axis: [-Math.cos(FACES), 0, Math.sin(FACES)], near: { reach: 0.46, turn: 0.4, stays: 0.5 } });
  const tail = scene.part({ pivot: croc(0, 0.04, -0.36), axis: [0, 1, 0], swing: 0.12, beats: 4 });
  const ridge = (z0: number, z1: number, up: (z: number) => number) => { const t = new Thing(); for (let z = z0; z > z1; z -= 0.075) for (const s of [-1, 1]) t.add(cone(s * 0.045, up(z), z, 0.026, 0.004, 0.026), { mat: scale, tone: 0.62 }); return t; };
  const body = new Thing()
    .add(melted(0.05, ellipsoid(0, 0.035, -0.1, 0.155, 0.1, 0.34), ellipsoid(0, 0.05, 0.18, 0.1, 0.062, 0.12)), hide)
    .add(together(...[-1, 1].flatMap((s) => [ellipsoid(s * 0.17, 0.045, 0.06, 0.055, 0.035, 0.075), ellipsoid(s * 0.17, 0.045, -0.3, 0.055, 0.035, 0.075)])), hide)
    .add(ellipsoid(0, 0.042, 0.45, 0.07, 0.03, 0.26), (_x, y) => (y > 0.056 ? { mat: red, tone: 0.95 } : { mat: scale, tone: 1.1 }))
    .with(ridge(0.08, -0.4, (z) => 0.14 - 0.35 * Math.max(0, -z - 0.15) ** 2), [0, 0, 0]);
  const head = new Thing()
    .add(melted(0.025, ellipsoid(0, 0.108, 0.2, 0.088, 0.045, 0.11), ellipsoid(0, 0.1, 0.46, 0.064, 0.032, 0.25), sphere(-0.026, 0.128, 0.66, 0.018), sphere(0.026, 0.128, 0.66, 0.018), sphere(-0.055, 0.155, 0.19, 0.034), sphere(0.055, 0.155, 0.19, 0.034)), (x, y, z) => (y < 0.082 && z > 0.24 ? { mat: red, tone: 0.8 } : hide(x, y, z)))
    .add(together(sphere(-0.062, 0.172, 0.212, 0.024), sphere(0.062, 0.172, 0.212, 0.024)), gold, { shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) head.add(cone(s * (0.058 - 0.0035 * k), 0.066, 0.3 + k * 0.052, 0.004, 0.013, 0.018), white, { shadow: false });
    for (let k = 0; k < 3; k++) head.disc({ at: [s * 0.083, 0.163 + k * 0.009, 0.216], faces: [s, 0, 0.3], r: 0.007, mat: black, light: [1, 1, 0, 0] });
  }
  scene.put(body, CROC, { yaw: FACES, size: BIG });
  scene.put(head, CROC, { yaw: FACES, size: BIG, part: jaw });
  scene.put(new Thing().add(melted(0.03, capsule([0, 0.04, -0.36], [0.04, 0.035, -0.62], 0.08), capsule([0.04, 0.035, -0.62], [0.17, 0.03, -0.84], 0.05), capsule([0.17, 0.03, -0.84], [0.34, 0.03, -0.92], 0.024)), hide).with(ridge(-0.42, -0.66, () => 0.115), [0, 0, 0]), CROC, { yaw: FACES, size: BIG, part: tail });
  const [TOSSED, MOUTH] = [[LINE[0], 0.34, 0.6] as Vec3, croc(0, 0.12, 0.42)];
  const HALF: Vec3 = [(TOSSED[0] + MOUTH[0]) / 2, (TOSSED[1] + MOUTH[1]) / 2, (TOSSED[2] + MOUTH[2]) / 2];
  const snack = scene.part({ pivot: HALF, axis: [0, 0, 1], away: true });
  scene.put(kit.fish(0.27, silver, red, { deep: 0.38 }), HALF, { yaw: Math.PI / 2, part: snack });
  const gulp = plunge([MOUTH[0], 0.06, MOUTH[2]], 30);

  // ── the choir, on its pads ──
  const CHOIR: [Vec3, number, number][] = [[[-1.72, 0.085, 1.12], 1.5, 0.75], [[-1.22, 0.085, 1.5], 1.25, 0.45], [[-0.72, 0.085, 1.78], 1.4, 0.2]];
  const sacs = CHOIR.map(([at, size, yaw], i) => {
    pad(at[0], at[2], 0.3, [2.4, -2.2, 1.2][i]);
    scene.put(frog(kit, frogGreen, pale), at, { yaw, size });
    const chin = from(at, yaw, [0, 0.085 * size, 0.07 * size]);
    const part = scene.part({ pivot: chin, shown: [0, 0, 0] });
    scene.add(sphere(chin[0], chin[1], chin[2], 0.055 * size), { mat: pale, tone: 1.06 }, { part, shadow: false });
    return { part, out: [Math.sin(yaw) * 0.1 * size, 0.012, Math.cos(yaw) * 0.1 * size] as Vec3 };
  });
  const song = notes(CHOIR.map(([at]) => [at[0] - 0.05, at[1] + 0.68, at[2]] as Vec3), [gold, white, pink]);
  for (const [x, z, r, turn] of [[-0.02, 2.2, 0.2, 2.6], [0.24, 1.0, 0.17, -1.2], [-2.2, 0.72, 0.18, 0.6], [1.96, 0.36, 0.2, 2.2]]) pad(x, z, r, turn);
  lily(-0.02, 0.085, 2.2, 1.15);
  lily(1.96, 0.085, 0.36, 1.05);

  // A turtle on its log.
  scene.add(uneven(capsule([-0.52, 0.05, 1.34], [-0.02, 0.08, 1.24], 0.075), 0.016, 9, 2), (x, y, z, _nx, ny) => ({ mat: ny > 0.6 && noise(x * 5, 1, z * 5) > 0.3 ? moss : wood, tone: 0.95 + 0.2 * noise(x * 14, y * 14, z * 14) }));
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(flat(flat(x, z / 1.18), (y - 0.03) * 1.45) - 0.115, 0.03 - y) * 0.75, [0, 0.07, 0], 0.16), (x, _y, z) => ({ mat: rust, tone: Math.min(fract(x / 0.08 + 9.5), fract(z / 0.08 + 9.5)) < 0.24 ? 0.62 : 1.05 }))
    .add(melted(0.015, ellipsoid(0, 0.03, 0, 0.1, 0.02, 0.13), capsule([0, 0.045, 0.11], [0, 0.085, 0.17], 0.027), sphere(0, 0.1, 0.185, 0.04)), frogGreen)
    .add(together(sphere(-0.032, 0.112, 0.205, 0.011), sphere(0.032, 0.112, 0.205, 0.011)), black), [-0.3, 0.12, 1.3], { yaw: -1.1, size: 1.05 });

  // ── somebody out in a boat, with a lantern at the bow ──
  const BOAT: Vec3 = [-1.62, 0.05, 0.38];
  const boat = scene.part({ pivot: BOAT, axis: [0, 1, 0], swing: 0.03, beats: 3 });
  const punt = kit.boat(0.95, { hull: wood, stripe: red })
    .with(person(kit, { coat: gold, legs: "dark", skin, hat: "straw", hatMat: straw }), [0, 0.06, -0.2], -0.5, 0.95)
    .add(pole([0.17, -0.12, -0.36], [0.09, 0.72, -0.14], 0.013), plank)
    .add(together(pole([0, 0.1, 0.4], [0, 0.42, 0.44], 0.012), pole([0, 0.42, 0.44], [0, 0.42, 0.53], 0.01)), wood)
    .add(cylinder(0, 0.35, 0.53, 0.032, 0.042), lit, { shadow: false })
    .add(together(cylinder(0, 0.4, 0.53, 0.038, 0.01), cylinder(0, 0.3, 0.53, 0.038, 0.01)), iron);
  scene.put(punt, BOAT, { yaw: 1.72, part: boat });
  scene.lamp(from(BOAT, 1.72, [0, 0.35, 0.55]), { reach: 1.1, power: 1, group: 0, halo: 0.6, part: boat });

  // ── a heron that waits on one leg ──
  const [HERON, LOOKS, TALL]: [Vec3, number, number] = [[2.06, 0, 0.76], 0.5, 0.86];
  const perch = (x: number, y: number, z: number) => from(HERON, LOOKS, [x * TALL, y * TALL, z * TALL]);
  const feather = (y: number, z: number) => ({ mat: silver, tone: fract((z - y * 0.4 + 9) / 0.085) < 0.25 ? 0.85 : 1.25 });
  scene.put(new Thing()
    .add(together(pole([-0.03, -0.1, 0], [-0.03, 0.4, 0], 0.015), pole([0.04, 0.4, 0], [0.06, 0.24, 0.08], 0.015), pole([0.06, 0.24, 0.08], [0.02, 0.17, -0.02], 0.013)), gold)
    .add(melted(0.04, tipped(ellipsoid(0, 0.53, 0, 0.11, 0.14, 0.23), [0, 0.53, 0], [1, 0, 0], -0.35), capsule([0, 0.45, -0.2], [0, 0.35, -0.34], 0.042)), (_x, y, z) => feather(y, z)), HERON, { yaw: LOOKS, size: TALL });
  const neck = scene.part({ pivot: perch(0, 0.63, 0.16), axis: [Math.cos(LOOKS), 0, -Math.sin(LOOKS)], near: { reach: 0.42, turn: 0.45, stays: 0.6 } });
  scene.put(new Thing()
    .add(melted(0.02, capsule([0, 0.62, 0.15], [0, 0.8, 0.27], 0.042), capsule([0, 0.8, 0.27], [0, 0.97, 0.17], 0.036), capsule([0, 0.97, 0.17], [0, 1.1, 0.22], 0.036), ellipsoid(0, 1.14, 0.27, 0.05, 0.048, 0.07)), { mat: white, tone: 0.98 })
    .add(tipped(cone(0, 1.13, 0.45, 0.028, 0.004, 0.15), [0, 1.13, 0.45], [1, 0, 0], Math.PI / 2), gold)
    .add(together(capsule([0, 1.175, 0.24], [0, 1.15, 0.07], 0.018), sphere(-0.045, 1.15, 0.3, 0.013), sphere(0.045, 1.15, 0.3, 0.013)), black), HERON, { yaw: LOOKS, size: TALL, part: neck });
  const dip = plunge(perch(0, 0.05, 0.3), 34);

  // ── what sleeps in the mud, under a lily ──
  const DEN: Vec3 = [-0.2, -0.75, 0.5];
  const RISE = 0.74;
  const old = scene.part({ pivot: [DEN[0], DEN[1] + 0.2, DEN[2]], axis: [0, 0, 1], shown: [0, RISE, 0], near: { reach: 0.5, at: [DEN[0], 0.1, DEN[2]], move: [0, RISE * 0.3, 0], stays: 1.2 } });
  const smile = (x: number) => 0.27 + 1.5 * x * x;
  const creature = new Thing()
    .add(melted(0.06, ellipsoid(0, 0.2, 0, 0.31, 0.31, 0.25), sphere(-0.125, 0.5, 0.07, 0.085), sphere(0.125, 0.5, 0.07, 0.085)), (x, y, z) => (z > 0.1 && Math.abs(x) < 0.17 && Math.abs(y - smile(x)) < 0.017 ? { mat: black } : { mat: moss, tone: 1.12 + 0.34 * noise(x * 10, y * 4, z * 10) }), { shadow: false })
    .add(together(sphere(-0.13, 0.515, 0.105, 0.066), sphere(0.13, 0.515, 0.105, 0.066)), gold, { shadow: false })
    .add(together(...[-1, 1].map((s) => melted(0.02, capsule([s * 0.27, 0.16, 0.08], [s * 0.37, 0.32, 0.12], 0.045), sphere(s * 0.385, 0.35, 0.125, 0.055)))), { mat: moss, tone: 1.2 }, { shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) { const a = (k / 6) * Math.PI * 2; creature.disc({ at: [s * 0.13 + (k ? 0.012 * Math.cos(a) : 0), 0.518 + (k ? 0.014 * Math.sin(a) : 0), 0.174], faces: [0, 0, 1], r: 0.0155, mat: black, light: [1, 1, 0, 0] }); }
    creature.add(box(s * 0.055, smile(0.055) - 0.018, 0.232, 0.016, 0.02, 0.012, 0.004), white, { shadow: false });
  }
  scene.put(creature, DEN, { yaw: 0.24, part: old });
  // The pad lies on the water as long as it sleeps. Then its head comes up under it.
  const hat = scene.part({ pivot: [DEN[0], 0.08, DEN[2]], axis: [0, 0, 1], near: { reach: 0.5, at: [DEN[0], 0.1, DEN[2]], move: [0, RISE * 0.3, 0], stays: 1.2 } });
  const LIFT = RISE - 0.27;
  scene.add(cylinder(DEN[0], 0.085, DEN[2], 0.21, 0.016, 0.008), (x, _y, z) => ({ mat: leaf, tone: Math.abs(Math.sin(Math.atan2(z - DEN[2], x - DEN[0]) * 4)) < 0.12 ? 1.5 : 1.15 }), { part: hat, shadow: false });
  lily(DEN[0] + 0.03, 0.095, DEN[2] - 0.02, 1.2, hat);
  const surge = burstOf(scene, { speed: 0.75, gravity: 1.7, seconds: 1.5 }, Array.from({ length: 70 }, (_, i) => { const a = (i / 70) * Math.PI * 2; return { at: [DEN[0] + Math.cos(a) * 0.33, 0.06, DEN[2] + Math.sin(a) * 0.29] as Vec3, faces: [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5] as Vec3, r: kit.between(0.024, 0.042), mat: i % 3 ? kit.mat("water") : white, start: kit.rnd() * 0.5 }; }));

  // ── a light that nobody carries ──
  const WISP: Vec3 = [-2.3, 0.86, 0.46];
  const roams = scene.follower({ home: WISP, from: [-2.4, 0.7, 1.75], to: [2.2, 2.2, 1.8], speed: 1.1, strolls: 12 });
  const ghost = scene.part({ pivot: WISP, axis: [0, 1, 0], move: [0, 0.05, 0], beats: 6, with: { who: roams } });
  scene.add(melted(0.03, sphere(WISP[0], WISP[1], WISP[2], 0.066), cone(WISP[0], WISP[1] + 0.1, WISP[2], 0.045, 0.006, 0.09)), wisp, { part: ghost, shadow: false });
  for (let i = 0; i < 12; i++) { const a = i * 0.075 + 0.1; scene.disc({ at: [WISP[0] * Math.cos(a) - WISP[2] * Math.sin(a), WISP[1] + 0.03 * Math.sin(i * 1.7), WISP[2] * Math.cos(a) + WISP[0] * Math.sin(a)], faces: [0.3, 0.2, 1], r: 0.032 * (1 - i / 13), mat: wisp, part: ghost, light: [1, 1, 0, 0] }); }
  scene.lamp(WISP, { reach: 1.3, power: 1, group: 1, halo: 0.9, part: ghost });

  // Reeds round the edge, a mist of fireflies between them.
  for (const [x, z, h] of [[-2.46, 0.02, 0.5], [-2.3, -0.92, 0.7], [2.42, -0.3, 0.9], [2.2, -0.66, 1.05], [2.46, 0.3, 0.7], [0.0, -1.7, 0.95], [-0.42, -1.86, 0.8], [0.62, -1.9, 0.9]]) {
    for (let i = 0; i < 7; i++) { const [dx, dz] = [kit.between(-0.13, 0.13), kit.between(-0.1, 0.1)]; scene.add(pole([x + dx, -0.04, z + dz], [x + dx * 2.1, h * kit.between(0.6, 1), z + dz], 0.019, 0.006), { mat: weed, tone: kit.between(0.7, 1.05) }, { sway: (_x, y) => 0.4 * Math.max(0, y / h) }); }
    scene.add(together(pole([x + 0.05, 0, z], [x + 0.09, h + 0.1, z], 0.014), capsule([x + 0.088, h - 0.04, z], [x + 0.095, h + 0.14, z], 0.034)), (_x, y) => ({ mat: y > h - 0.06 ? wood : leaf, tone: 1 }));
  }
  scene.add(uneven(ellipsoid(-1.4, -0.03, -0.86, 0.74, 0.13, 0.5), 0.05, 4, 3), (x, _y, z, _nx, ny) => ({ mat: ny > 0.6 && noise(x * 4, 1, z * 4) > -0.1 ? moss : mud, tone: 1 }));
  kit.fireflies(30, [2.3, 1.7], [0.35, 2.1]);

  scene.spot("Tickle the possum", [HOOK[0], HOOK[1] - 0.45, HOOK[2]], 0.24, act.swing(lodger, 3.4, { turn: 0.6 }));
  scene.spot("Open the jar of fireflies", [JAR[0], JAR[1] + 0.09, JAR[2]], 0.12, act.go(lid, 6.5, { move: [0.13, 0.12, 0.05], turn: -1.1 }), act.burst(swarm, 0.2));
  scene.spot("Send the ghost light round", { who: roams, at: WISP }, 0.2, act.spin({ who: roams, through: [0, WISP[1], 0], along: [0, 1, 0] }, 9, 1));
  scene.spot("Let the frogs sing", [CHOIR[1][0][0], 0.26, CHOIR[1][0][2]], 0.62, ...sacs.flatMap(({ part, out }, i) => [0, 0.95, 1.9].map((t) => act.bow(part, 0.8, out, t + i * 0.3))), act.burst(song, 0.1));
  scene.spot("Catch the raccoon stealing fish", [THIEF[0], THIEF[1] + 0.2, THIEF[2]], 0.19, act.hop(thief, 0.35, 0.12), act.go(thief, 5.4, { move: [-0.34, -0.72, 0.28], turn: 0.7, after: 0.36 }), act.burst(dive, 1.1));
  scene.spot("Feed the crocodile", croc(0, 0.12, 0.3), 0.4, act.pass(snack, 0.95, [HALF[0] - TOSSED[0], HALF[1] - TOSSED[1], HALF[2] - TOSSED[2]]), act.hop(snack, 0.95, 0.6), act.go(jaw, 1.55, { turn: 0.66 }), act.swing(tail, 1.8, { turn: 0.4, after: 0.95 }), act.burst(gulp, 0.98));
  scene.spot("Let the heron catch a fish", perch(0, 0.75, 0.15), 0.4, act.go(neck, 2.6, { turn: 2.25 }), act.burst(dip, 0.85));
  scene.spot("Play the banjo", [CHAIR[0], CHAIR[1] + 0.3, CHAIR[2]], 0.22, act.swing(strum, 3, { turn: 0.2 }), act.burst(tune));
  scene.spot("Push the tyre swing", [TYRE[0], TYRE[1] + 0.05, TYRE[2]], 0.28, act.swing(swing, 4.6, { turn: 0.62 }));
  scene.spot("Pole the boat out and back", [BOAT[0], 0.25, BOAT[2]], 0.42, ...roundTrip(boat, 9, [0.72, 0, 0.02]));
  scene.spot("Wake what sleeps under the lily", [DEN[0], 0.12, DEN[2]], 0.28, act.go(old, 6.4, { move: [0, RISE, 0] }), act.go(hat, 6.4, { move: [0, LIFT, 0] }), act.burst(surge, 0.35), act.swing(old, 2, { turn: 0.13, after: 2.5 }));
  scene.spot("Switch the lamps", LANTERN, 0.16, act.lamps(0));
  return scene;
}
