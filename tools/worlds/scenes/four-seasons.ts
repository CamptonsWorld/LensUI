import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Painter } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, together, uneven, without, type Vec3 } from "../shapes";

export function fourSeasons(): Scene {
  const scene = new Scene("four-seasons", "Four seasons", { rock: "#8C84AE", grass: "#8FDB6A", wall: "#FFE2B0", roof: "#F6883A", wood: "#9C6A48", water: "#45BFE0", light: "#FFE28C", pine: "#3A8088", cloth: "#E94F5E", bloom: "#FFAFD0", metal: "#9DAFC9", snow: "#FFFFFF" });
  scene.about = "Four islands, one for each season, and a whirlwind of petals, leaves and snow that comes to your pointer.";
  scene.words = "seasons year floating islands sky blossom cherry lamb sheep kite beach palm swimming autumn leaves squirrel pumpkin snow snowman sledge cabin bridge";
  scene.view = { yaw: 0, pitch: 0.32, distance: 18, target: [0, 0.12, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFE0A6";
  scene.key = [-0.4, 0.75, 0.55];
  scene.air.drift = [1.0, 0.16, 0.12, 3];
  scene.air.fall = [0.12, 1.2, 9];
  scene.sky = skyLike("nature-sky-islands", { loop: 40, stops: ["#4A62AC", "#5F7FCB", "#A3BAEC", "#F5B7C9", "#FFF4F7"] });
  const kit = new Kit(scene, 365);
  const [white, black, wood, grass, leaf, pink, orange, red, gold, sand, sea, stone, blue, skin, snow] = [kit.mat("white", { glow: 0.6 }), kit.mat("black"), kit.mat("wood", { glow: 0.12 }), kit.mat("grass", { glow: 0.22 }), kit.mat("leaf", { glow: 0.2 }), kit.mat("bloom", { glow: 0.42 }), kit.mat("roof", { glow: 0.3 }), kit.mat("cloth", { glow: 0.32 }), kit.mat("brass", { glow: 0.35 }), kit.mat("sand", { glow: 0.5 }), kit.mat("water", { glow: 0.45 }), kit.mat("rock", { gain: 1.25, glow: 0.55 }), kit.mat("blue", { surface: "water", gain: 0.85, glow: 0.3 }), kit.mat("skin", { surface: "wall", gain: 0.95, glow: 0.5 }), kit.mat("snow", { glow: 0.66 })];

  // Everything here turns round the tree in the middle, so all parts share its line and only move, never turn, on their own.
  const mine = () => scene.part({ pivot: [0, 0, 0] });

  /** An island of its own, its grass at y = 0: what lies on top, and its rock hanging below. */
  const isle = (seed: number, r: number, deep: number, top: Painter, hill: (x: number, z: number) => number = () => 0) => {
    const edge = (x: number, z: number) => {
      const l = flat(x, z) || 1;
      return r + 0.1 * noise((x / l) * 1.3 + seed, (z / l) * 1.3, 2) + 0.045 * noise((x / l) * 4 + seed, (z / l) * 4, 7);
    };
    const ground = (x: number, z: number) => 0.03 * noise(x * 2.2 + seed, 1, z * 2.2) + hill(x, z);
    const under = (x: number, z: number) => -0.14 - deep * (1 - Math.min(1, flat(x, z) / edge(x, z)) ** 1.7) ** 0.85 * (0.74 + 0.36 * noise(x * 1.7 + seed, 3, z * 1.7)) - 0.16 * Math.abs(noise(x * 3.4, seed, z * 3.4));
    const body = shape((x, y, z) => Math.max(y - ground(x, z), under(x, z) - y, flat(x, z) - edge(x, z) + 0.07 * noise(x * 3, y * 6, z * 3) * step(-0.08, -0.25, y)) * 0.55, [0, -deep / 2 + 0.1, 0], flat(r + 0.15, deep / 2 + 0.35));
    const paint: Painter = (x, y, z, nx, ny, nz) => {
      if (ny > 0.35 && y > ground(x, z) - 0.07) return top(x, y, z, nx, ny, nz);
      if (y > ground(x, z) - 0.13 - 0.04 * noise(x * 6, 0, z * 6)) return top(x, y, z, nx, 0, nz);
      return { mat: stone, tone: 0.9 + 0.16 * Math.sin(y * 19 + 2 * noise(x * 2, y, z * 2)) + 0.12 * noise(x * 5, y * 5, z * 5) };
    };
    return { body, paint, ground, edge };
  };
  const put = (thing: Thing, at: Vec3, by: Vec3, part: number, o: { yaw?: number; size?: number } = {}) => scene.put(thing, [at[0] + by[0], at[1] + by[1], at[2] + by[2]], { ...o, part });
  const speck = (part: number, at: Vec3, mat: number, r = 0.022, tone = 1.1) => scene.disc({ at, faces: [0, 0.8, 0.6], r, mat, tone, part });

  // ── the tree in the middle, one branch for each season ──
  const middle = mine();
  const M: Vec3 = [0, 0.16, -0.05];
  // A spring rises among its roots and runs over the rim on every side, so it falls the same while the year turns.
  const heart = isle(5, 0.5, 0.95, (x, _y, z) => (flat(x, z) > 0.27 + 0.05 * noise(x * 7, 4, z * 7) ? { mat: sea, tone: 1 + 0.2 * noise(x * 9, 1, z * 9) } : { mat: grass, tone: 0.86 + 0.16 * noise(x * 6, 1, z * 6) }));
  put(new Thing().add(heart.body, heart.paint), M, [0, 0, 0], middle);
  for (let i = 0; i < 1300; i += 1) {
    const a = kit.between(-0.5, Math.PI + 0.5);
    const out = heart.edge(Math.cos(a), Math.sin(a)) - 0.02;
    scene.disc({ at: [M[0] + Math.cos(a) * out, M[1] + kit.between(-0.05, 0.02), M[2] + Math.sin(a) * out], faces: [Math.cos(a), 0.2, Math.sin(a)], r: kit.between(0.012, 0.022), mat: i % 3 ? sea : white, moves: DISC.fall, start: kit.rnd(), light: [1, 0.8, 0.1, 0] });
  }
  put(new Thing()
    .add(melted(0.06, pole([0, -0.05, 0], [0, 0.72, 0], 0.15, 0.1), capsule([0, 0.55, 0], [-0.3, 0.92, 0.12], 0.06), capsule([0, 0.55, 0], [0.3, 0.88, 0.14], 0.06), capsule([0, 0.6, 0], [0.26, 0.98, -0.18], 0.055), capsule([0, 0.6, 0], [-0.26, 1.0, -0.18], 0.055), ...[0.4, 1.7, 2.9, 4.1, 5.3].map((a) => capsule([0, 0.05, 0], [Math.cos(a) * 0.27, -0.02, Math.sin(a) * 0.27], 0.05))), (x, y, z) => ({ mat: wood, tone: 0.92 + 0.2 * Math.sin(Math.atan2(z, x) * 7 + y * 6) }))
    .add(without(sphere(0, 0.42, 0.13, 0.07), sphere(0, 0.42, 0.17, 0.066)), { mat: wood, tone: 0.45 }), M, [0, 0, 0], middle);
  const crowns: [Vec3, number, number][] = [[[-0.36, 1.08, 0.16], 0.33, pink], [[0.36, 1.03, 0.18], 0.33, leaf], [[0.33, 1.24, -0.2], 0.33, orange], [[-0.3, 1.28, -0.2], 0.33, snow]];
  for (const [at, r, mat] of crowns) put(new Thing().add(uneven(ellipsoid(at[0], at[1], at[2], r, r * 0.86, r), 0.09, 7, at[0] * 9 + 4), (x, y, z) => ({ mat, tone: 0.96 + 0.24 * noise(x * 8, y * 8, z * 8) + 0.16 * (y - at[1]) })), M, [0, 0, 0], middle);

  // ── spring: blossom, a lamb and a kite ──
  const spring = mine();
  const A: Vec3 = [-1.42, -0.12, 0.98];
  const meadow = isle(11, 0.92, 1.0, (x, _y, z, _nx, ny) => ({ mat: ny > 0 && flat(x + 0.3, z + 0.26) < 0.34 + 0.08 * noise(x * 7, 2, z * 7) && noise(x * 9, 4, z * 9) > -0.1 ? pink : grass, tone: 1 + 0.16 * noise(x * 5, 1, z * 5) }));
  put(new Thing().add(meadow.body, meadow.paint), A, [0, 0, 0], spring);
  for (let i = 0; i < 150; i += 1) {
    const [a, d] = [kit.rnd() * Math.PI * 2, 0.86 * Math.sqrt(kit.rnd())];
    const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
    speck(spring, [A[0] + x, A[1] + meadow.ground(x, z) + 0.035, A[2] + z], [white, gold, red, pink, grass][i % 5], kit.between(0.016, 0.026), 1.15);
  }
  const blossom = mine();
  put(new Thing().add(melted(0.03, pole([0, -0.04, 0], [0.03, 0.44, 0], 0.055, 0.04), capsule([0.02, 0.34, 0], [-0.18, 0.56, 0.05], 0.028), capsule([0.02, 0.36, 0], [0.2, 0.58, 0.02], 0.028)), { mat: wood, tone: 0.75 }), A, [-0.32, 0, -0.3], spring);
  put(new Thing().add(uneven(melted(0.06, sphere(-0.18, 0.68, 0.06, 0.2), sphere(0.18, 0.7, 0.03, 0.21), sphere(0, 0.86, -0.03, 0.22)), 0.07, 8, 3), (x, y, z) => ({ mat: noise(x * 9, y * 9, z * 9) > 0.42 ? white : pink, tone: 1 + 0.2 * noise(x * 8, y * 8, z * 8) })), A, [-0.32, 0, -0.3], blossom);
  const LAMB: Vec3 = [-0.36, 0, 0.5];
  const lamb = mine();
  put(new Thing()
    .add(uneven(ellipsoid(0, 0.15, 0, 0.082, 0.078, 0.11), 0.03, 14, 2), { mat: white, tone: 1.1 })
    .add(together(ellipsoid(0, 0.2, 0.135, 0.034, 0.042, 0.046), ellipsoid(-0.048, 0.215, 0.115, 0.026, 0.012, 0.016), ellipsoid(0.048, 0.215, 0.115, 0.026, 0.012, 0.016), ...[-1, 1].flatMap((s) => [-0.06, 0.06].map((z) => capsule([s * 0.04, 0.09, z], [s * 0.04, 0.012, z], 0.016)))), { mat: black, tone: 1.6 }), A, LAMB, lamb, { yaw: Math.PI / 2, size: 1.15 });
  put(new Thing().add(together(...[-0.17, 0, 0.17].map((z) => box(0, 0.085, z, 0.017, 0.105, 0.017)), box(0, 0.07, 0, 0.012, 0.016, 0.2), box(0, 0.13, 0, 0.012, 0.016, 0.2)), { mat: white, tone: 1 }), A, [-0.05, 0, 0.5], spring, { yaw: 0.2 });
  put(person(kit, { coat: "cloth", legs: blue, skin, hat: "none", wave: true }), A, [0.42, 0.01, 0.2], spring, { yaw: -0.25, size: 0.92 });
  put(new Thing().add(sphere(0, 0.36, -0.008, 0.052), { mat: wood, tone: 0.7 }), A, [0.42, -0.012, 0.19], spring, { size: 0.95 });
  const K: Vec3 = [A[0] + 0.42, 1.08, A[2] + 0.42];
  const kite = mine();
  scene.add(shape((x, y, z) => Math.max(Math.abs((x - K[0]) * 0.86 + (y - K[1]) * 0.5) * 1.5 + Math.abs((y - K[1]) * 0.86 - (x - K[0]) * 0.5) - 0.2, Math.abs(z - K[2]) - 0.016) * 0.6, K, 0.24), (x, y) => ({ mat: ((x - K[0]) * 0.86 + (y - K[1]) * 0.5) * ((y - K[1]) * 0.86 - (x - K[0]) * 0.5) > 0 ? gold : red, tone: 1.1 }), { part: kite, shadow: false });
  for (let k = 0; k < 13; k += 1) speck(kite, [K[0] + 0.08 + k * 0.022, K[1] - 0.2 - k * 0.04 + 0.02 * Math.sin(k), K[2]], k % 3 ? white : red, k % 3 ? 0.013 : 0.026);
  const HAND: Vec3 = [A[0] + 0.53, A[1] + 0.36, A[2] + 0.22];
  for (let k = 0; k < 26; k += 1) speck(kite, [mix(HAND[0], K[0], k / 26), mix(HAND[1], K[1], k / 26) - 0.09 * Math.sin((k / 26) * Math.PI), mix(HAND[2], K[2], k / 26)], white, 0.0105, 0.9);

  // ── summer: a beach round a lagoon ──
  const summer = mine();
  const B: Vec3 = [1.4, -0.22, 1.02];
  const lagoon = (x: number, z: number) => flat((x + 0.12) / 1.25, z - 0.42) - 0.36 - 0.04 * noise(x * 5, 3, z * 5);
  const beach = isle(23, 0.94, 1.0, (x, _y, z, _nx, ny) => ({ mat: ny > 0 && lagoon(x, z) < 0.05 ? white : sand, tone: 1 + 0.12 * noise(x * 7, 1, z * 7) }), (x, z) => -0.13 * clamp(-lagoon(x, z) / 0.14, 0, 1));
  put(new Thing().add(beach.body, beach.paint), B, [0, 0, 0], summer);
  put(new Thing().add(shape((x, y, z) => Math.max(lagoon(x, z) - 0.01, Math.abs(y + 0.045) - 0.02, flat(x, z) - beach.edge(x, z) - 0.012), [-0.12, -0.045, 0.42], 0.6), (x, _y, z) => ({ mat: sea, tone: 1.02 + 0.24 * noise(x * 6, 1, z * 9) + (lagoon(x, z) > -0.07 ? 0.25 : 0) }), { shadow: false }), B, [0, 0, 0], summer);
  put(kit.palm(0.86, { lean: 0.16, fronds: 7, nuts: true }), B, [0.42, -0.02, -0.52], summer, { yaw: 0.2, size: 0.86 });
  put(new Thing()
    .add(pole([0, 0, 0], [0, 0.42, 0], 0.014), white)
    .add(shape((x, y, z) => Math.max(Math.abs(flat(flat(x, z), (y - 0.2) * 1.15) - 0.27) - 0.014, 0.37 - y) * 0.8, [0, 0.42, 0], 0.3), (x, _y, z) => ({ mat: fract((Math.atan2(z, x) / Math.PI) * 4) < 0.5 ? red : white, tone: 1.08 })), B, [-0.46, 0, -0.26], summer);
  put(new Thing()
    .add(box(0, 0.012, 0, 0.115, 0.014, 0.24, 0.008), (_x, _y, z) => ({ mat: fract(z / 0.12) < 0.5 ? blue : white, tone: 1.05 }))
    .add(melted(0.02, ellipsoid(0, 0.055, -0.02, 0.05, 0.036, 0.085), sphere(0, 0.065, -0.145, 0.043), capsule([-0.03, 0.045, 0.06], [-0.035, 0.035, 0.2], 0.022), capsule([0.03, 0.045, 0.06], [0.035, 0.035, 0.2], 0.022)), (_x, _y, z) => ({ mat: z > -0.01 && z < 0.075 ? red : skin, tone: 1.05 })), B, [-0.4, 0.01, -0.12], summer, { yaw: 0.35, size: 1.1 });
  const BALL: Vec3 = [0.02, 0.075, -0.2];
  const ball = mine();
  put(new Thing().add(sphere(0, 0, 0, 0.088), (x, y, z) => ({ mat: [red, white, gold, white, blue, white][Math.floor((Math.atan2(z, x * 0.8 + y * 0.6) / (Math.PI * 2) + 0.5) * 5.99)], tone: 1.12 })), B, BALL, ball);
  put(new Thing().add(together(box(0, 0.03, 0, 0.075, 0.014, 0.24), ...[-0.2, 0.18].flatMap((z) => [-0.055, 0.055].map((x) => pole([x, -0.1, z], [x, 0.03, z], 0.016)))), (_x, _y, z) => ({ mat: wood, tone: fract(z / 0.075) < 0.18 ? 0.6 : 1.2 })), B, [0.5, 0.02, 0.3], summer, { yaw: -0.95 });
  const DIVE: Vec3 = [0.38, 0.065, 0.38];
  const swimmer = mine();
  put(new Thing()
    .add(melted(0.02, capsule([-0.03, 0.02, 0], [-0.028, 0.15, 0], 0.024), capsule([0.03, 0.02, 0], [0.028, 0.15, 0], 0.024), cone(0, 0.22, 0, 0.05, 0.055, 0.07), sphere(0, 0.345, 0, 0.053), capsule([-0.05, 0.27, 0], [-0.13, 0.36, 0], 0.018), capsule([0.05, 0.27, 0], [0.13, 0.36, 0], 0.018)), (_x, y) => ({ mat: y > 0.13 && y < 0.2 ? gold : skin, tone: 1.05 }))
    .add(shape((x, y, z) => Math.max(sphere(0, 0.36, -0.006, 0.058).dist(x, y, z), 0.355 - y), [0, 0.38, 0], 0.07), red), B, DIVE, swimmer, { yaw: -0.6, size: 0.95 });
  const splash = scene.burst({ at: [B[0] - 0.02, B[1] - 0.02, B[2] + 0.5], count: 80, mat: [white, sea, kit.mat("splash")], r: 0.027, speed: 1.05, gravity: 2.1, seconds: 1.3, spread: 0.55, wide: 0.06, way: [0, 1, 0] });

  // ── autumn: leaves, a squirrel and a lantern ──
  const autumn = mine();
  const C: Vec3 = [1.4, 0.62, -0.92];
  const wold = isle(37, 0.9, 0.95, (x, _y, z, _nx, ny) => ({ mat: ny > 0 && noise(x * 8, 5, z * 8) > 0.2 ? (noise(x * 15, 8, z * 15) > 0 ? red : orange) : gold, tone: 0.76 + 0.16 * noise(x * 5, 1, z * 5) }));
  put(new Thing().add(wold.body, wold.paint), C, [0, 0, 0], autumn);
  const maple = (h: number, r: number, mat: number, other: number, seed: number) => new Thing()
    .add(melted(0.03, pole([0, -0.04, 0], [0, h * 0.55, 0], 0.06, 0.045), capsule([0, h * 0.42, 0], [-r * 0.6, h * 0.7, 0], 0.028), capsule([0, h * 0.45, 0], [r * 0.6, h * 0.72, 0], 0.028)), { mat: wood, tone: 0.7 })
    .add(uneven(melted(0.07, sphere(-r * 0.55, h * 0.74, 0.03, r * 0.62), sphere(r * 0.55, h * 0.76, 0, r * 0.62), sphere(0, h * 0.95, -0.02, r * 0.7)), 0.08, 8, seed), (x, y, z) => ({ mat: noise(x * 7, y * 7, z * 7 + seed) > 0.3 ? other : mat, tone: 0.98 + 0.22 * noise(x * 9, y * 9, z * 9) }));
  put(maple(0.98, 0.38, orange, gold, 4), C, [0.3, 0, -0.2], autumn);
  put(maple(0.74, 0.28, red, orange, 9), C, [-0.42, 0, -0.32], autumn);
  const heap = uneven(ellipsoid(0, 0.03, 0, 0.25, 0.2, 0.2), 0.05, 12, 5);
  const HEAP: Vec3 = [0.12, 0, 0.4];
  put(new Thing().add(heap, (x, y, z) => ({ mat: [orange, gold, red][Math.floor((noise(x * 16, y * 16, z * 16) + 1) * 1.49)], tone: 1.3 })), C, HEAP, autumn);
  const child = mine();
  put(new Thing().with(person(kit, { coat: blue, legs: "wood", skin, hat: "cap", hatMat: "cloth" }), [0, 0, 0]), C, [-0.26, 0, 0.44], child, { yaw: 1.0, size: 0.92 });
  const squirrel = mine();
  const TRUNK: Vec3 = [0.3, 0.02, -0.08];
  put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.07, 0, 0.036, 0.055, 0.042), sphere(0, 0.14, 0.024, 0.034), cone(-0.02, 0.18, 0.02, 0.012, 0.002, 0.016), cone(0.02, 0.18, 0.02, 0.012, 0.002, 0.016)), { mat: orange, tone: 0.72 })
    .add(melted(0.02, capsule([0, 0.04, -0.05], [0, 0.17, -0.075], 0.036), sphere(0, 0.2, -0.05, 0.034)), { mat: orange, tone: 0.95 })
    .add(together(sphere(-0.02, 0.15, 0.05, 0.009), sphere(0.02, 0.15, 0.05, 0.009)), black, { shadow: false }), C, [0.55, 0.01, 0.12], squirrel, { yaw: 0.2, size: 1.2 });
  const lantern = kit.mat("lantern", { surface: "roof", gain: 1.1, glow: 0.9, group: 1 });
  const P: Vec3 = [-0.5, 0.075, 0.26];
  put(new Thing()
    .add(shape((x, y, z) => (flat(flat(x, z), y * 1.25) - 0.115 + 0.012 * Math.abs(Math.sin(Math.atan2(z, x) * 4))) * 0.8, [0, 0, 0], 0.13), (x, y, z) => {
      const face = z > 0.03 && (flat(Math.abs(x) - 0.04, y - 0.026) < 0.021 || (Math.abs(y + 0.03 - Math.abs(x) * 0.25) < 0.013 && Math.abs(x) < 0.062));
      return face ? { mat: kit.mat("lit2"), tone: 1.2 } : { mat: lantern, tone: Math.abs(Math.sin(Math.atan2(z, x) * 4)) > 0.9 ? 0.7 : 1 };
    })
    .add(capsule([0, 0.08, 0], [0.02, 0.135, 0], 0.014), leaf), C, P, autumn, { yaw: 0.25 });
  put(new Thing().add(shape((x, y, z) => (flat(flat(x, z), y * 1.25) - 0.075 + 0.008 * Math.abs(Math.sin(Math.atan2(z, x) * 4))) * 0.8, [0, 0, 0], 0.09), { mat: orange, tone: 0.95 }).add(capsule([0, 0.05, 0], [0.01, 0.09, 0], 0.011), leaf), C, [-0.66, 0.045, 0.1], autumn);
  scene.lamp([C[0] + P[0], C[1] + P[1] + 0.02, C[2] + P[2] + 0.1], { reach: 0.6, power: 0.9, group: 1, halo: 0.16, part: autumn });
  const leaves = scene.burst({ at: [C[0] + HEAP[0], C[1] + 0.12, C[2] + HEAP[2]], count: 130, mat: [orange, red, gold], r: 0.03, speed: 1.0, gravity: 1.0, seconds: 2.2, spread: 1.0, wide: 0.16, way: [0, 1, 0.1] });

  // ── winter: a cabin, a snowman and a hill for a sledge ──
  const winter = mine();
  const W: Vec3 = [-1.4, 0.78, -0.95];
  const slope = (x: number, z: number) => 0.34 * step(-0.05, -0.62, x * 0.92 + z * 0.4);
  const drifts = isle(53, 0.94, 0.95, (x, _y, z) => ({ mat: snow, tone: 1 + 0.07 * noise(x * 5, 1, z * 5) }), slope);
  put(new Thing().add(drifts.body, drifts.paint), W, [0, 0, 0], winter);
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * Math.PI * 2 + 0.1 * Math.sin(i * 7);
    const out = drifts.edge(Math.cos(a), Math.sin(a)) - 0.035;
    put(new Thing().add(cone(0, -0.07 - 0.03 * (i % 3), 0, 0.006, 0.026, 0.075 + 0.03 * (i % 3)), { mat: kit.mat("ice"), tone: 1.1 }), W, [Math.cos(a) * out, -0.1 + slope(Math.cos(a) * out, Math.sin(a) * out), Math.sin(a) * out], winter);
  }
  put(new Thing()
    .add(box(0, 0.14, 0, 0.21, 0.15, 0.16), (x, y, z, nx, _ny, nz) => {
      const pane = (nz > 0.7 && (flat(x - 0.09, y - 0.17) < 0.055 || (Math.abs(x + 0.07) < 0.045 && y < 0.21 && y > 0.02))) || (nx < -0.7 && Math.abs(z) < 0.055 && Math.abs(y - 0.17) < 0.05);
      return pane && y > 0.1 ? kit.mat("lit") : { mat: wood, tone: pane ? 0.5 : fract(y / 0.075) < 0.2 ? 0.75 : 1.15 };
    })
    .add(shape((x, y, z) => Math.max(Math.abs(x) * 0.72 + (y - 0.52) * 0.7, 0.27 - y, Math.abs(z) - 0.21, Math.abs(x) - 0.29) * 0.9, [0, 0.38, 0], 0.4), { mat: snow, tone: 1.06 })
    .add(box(0.12, 0.5, -0.06, 0.036, 0.1, 0.036), { mat: stone, tone: 0.9 }), W, [0.26, 0, -0.3], winter, { yaw: 0.12, size: 1.12 });
  scene.lamp([W[0] + 0.36, W[1] + 0.2, W[2] + 0.02], { reach: 0.8, power: 0.95, group: 0, halo: 0.12, part: winter });
  put(kit.pine(0.8, 0.27, { snow: 0.5, tiers: 4 }), W, [-0.16, 0.05, -0.52], winter);
  put(kit.pine(0.56, 0.2, { snow: 0.5, tiers: 3 }), W, [0.66, 0, -0.1], winter);
  const N: Vec3 = [0.44, 0.01, 0.34];
  put(new Thing()
    .add(melted(0.015, sphere(0, 0.1, 0, 0.115), sphere(0, 0.255, 0, 0.082), sphere(0, 0.37, 0, 0.06)), { mat: white, tone: 1.12 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.022, 0.385, 0.053, 0.011)), sphere(0, 0.27, 0.08, 0.012), sphere(0, 0.225, 0.082, 0.012), capsule([-0.07, 0.27, 0], [-0.17, 0.33, 0.03], 0.011), capsule([0.07, 0.27, 0], [0.17, 0.31, 0.03], 0.011)), black)
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.062) - 0.018, Math.abs(y - 0.318) - 0.016) * 0.8, [0, 0.318, 0], 0.09), red)
    .add(capsule([0, 0.37, 0.055], [0.01, 0.366, 0.12], 0.013), orange), W, N, winter, { yaw: -0.1 });
  const hat = mine();
  put(new Thing().add(together(cylinder(0, 0.425, 0, 0.082, 0.011), cylinder(0, 0.475, 0, 0.052, 0.05, 0.01)), (_x, y) => ({ mat: Math.abs(y - 0.445) < 0.012 ? red : black, tone: 1.3 })), W, N, hat, { yaw: -0.1 });
  put(person(kit, { coat: "roof", legs: "dark", skin, hat: "hood", hatMat: "roof", wave: true }), W, [-0.1, 0.0, 0.52], winter, { yaw: 1.1, size: 0.88 });
  const THROW: Vec3 = [-0.02, 0.36, 0.5];
  const snowball = mine();
  put(new Thing().add(sphere(0, 0, 0, 0.042), { mat: white, tone: 1.2 }), W, THROW, snowball);
  const puff = scene.burst({ at: [W[0] + N[0] - 0.04, W[1] + 0.42, W[2] + N[2] + 0.05], count: 44, mat: [white, snow], r: 0.024, speed: 0.75, gravity: 1.4, seconds: 1.2, spread: 1, wide: 0.05, way: [0.3, 0.8, 0.4] });
  const SLED: Vec3 = [-0.62, 0.36, 0.0];
  const sledge = mine();
  put(new Thing()
    .add(together(box(0, 0.05, 0, 0.062, 0.012, 0.13), ...[-1, 1].map((s) => capsule([s * 0.052, 0.012, -0.12], [s * 0.052, 0.012, 0.12], 0.012)), ...[-1, 1].map((s) => capsule([s * 0.052, 0.012, 0.12], [s * 0.052, 0.07, 0.165], 0.012))), { mat: red, tone: 1.05 })
    .with(person(kit, { coat: "grass", legs: "dark", skin, hat: "cap", hatMat: "bloom", sits: true }), [0, 0.05, -0.03], 0, 0.85), W, SLED, sledge, { yaw: 1.15 });

  // ── what falls from each: petals, leaves and snow ──
  for (const [at, count, mats, from] of [[A, 26, [pink, white], [-0.3, 0.72, -0.28]], [C, 30, [orange, red, gold], [0.16, 0.8, -0.2]], [W, 120, [white, snow], [0, 1.1, 0]]] as [Vec3, number, number[], Vec3][])
    for (let i = 0; i < count; i += 1) {
      const wide = at === W ? 0.85 : 0.42;
      const [x, z] = [from[0] + kit.between(-wide, wide), from[2] + kit.between(-wide, wide)];
      if (flat(x, z) < 0.86) scene.disc({ at: [at[0] + x, at[1] + 0.03, at[2] + z], faces: [0, 1, 0], r: at === W ? kit.between(0.012, 0.022) : 0.022, mat: mats[i % mats.length], moves: DISC.drift, start: kit.rnd(), light: [1, 0.7, 0, 0] });
    }
  const petals = scene.burst({ at: [A[0] - 0.32, A[1] + 0.78, A[2] - 0.24], count: 120, mat: [pink, white, pink], r: 0.024, speed: 0.62, gravity: 0.42, seconds: 3, spread: 1.6, wide: 0.24, way: [0.1, 0.3, 0.5] });

  // ── four bridges of rope and planks ──
  const anchors: [Vec3, Vec3][] = [[A, [-0.78, 0, 0.62]], [B, [0.78, 0, 0.62]], [C, [0.78, 0, -0.58]], [W, [-0.78, 0, -0.58]]];
  for (const [isleAt, toward] of anchors) {
    const l = flat(toward[0], toward[2]);
    const [ux, uz] = [toward[0] / l, toward[2] / l];
    const from: Vec3 = [M[0] + ux * 0.46, M[1] + 0.0, M[2] + uz * 0.46];
    const [vx, vz] = [isleAt[0] - M[0], isleAt[2] - M[2]];
    const far = flat(vx, vz);
    const to: Vec3 = [isleAt[0] - (vx / far) * 0.84, isleAt[1] + (isleAt === W ? 0.02 : 0), isleAt[2] - (vz / far) * 0.84];
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const run = flat(dx, dz) || 1;
    const [sx, sz] = [-dz / run, dx / run];
    const on = (u: number, side: number, up: number): Vec3 => [mix(from[0], to[0], u) + sx * side, mix(from[1], to[1], u) - 0.1 * Math.sin(u * Math.PI) + up, mix(from[2], to[2], u) + sz * side];
    const planks = Math.max(4, Math.round(Math.hypot(run, to[1] - from[1]) / 0.075));
    const t = new Thing();
    for (let k = 0; k <= planks; k += 1) t.add(capsule(on(k / planks, -0.085, 0), on(k / planks, 0.085, 0), 0.022), { mat: wood, tone: k % 2 ? 1.2 : 1 });
    scene.put(t, [0, 0, 0], { part: middle });
    for (const side of [-0.095, 0.095]) for (let k = 0; k <= 26; k += 1) speck(middle, on(k / 26, side, 0.13 - 0.03 * Math.sin((k / 26) * Math.PI)), wood, 0.013, 1.3);
    scene.put(new Thing().add(together(...[-0.095, 0.095].flatMap((side) => [pole(on(0, side, -0.03), on(0, side, 0.15), 0.017), pole(on(1, side, -0.03), on(1, side, 0.15), 0.017)])), { mat: wood, tone: 0.8 }), [0, 0, 0], { part: middle });
  }

  // ── what a person can touch ──
  const by = (at: Vec3, d: Vec3): Vec3 => [at[0] + d[0], at[1] + d[1], at[2] + d[2]];
  scene.spot("Throw a snowball at the snowman", by(W, [0.05, 0.3, 0.48]), 0.24, act.go(snowball, 2.2, { move: [0.42, 0.04, -0.14] }), act.hop(snowball, 0.82, 0.2), act.bow(snowball, 1.5, [0, -0.6, 0], 0.84), act.burst(puff, 0.68), act.hop(hat, 0.9, 0.3, { after: 0.74 }));
  scene.spot("Sledge down the snowy hill", by(W, [-0.6, 0.5, 0.02]), 0.25, act.go(sledge, 3.6, { move: [0.42, -0.34, 0.24] }));
  scene.spot("Switch the lights in the cabin", by(W, [0.26, 0.28, -0.24]), 0.3, act.lamps(0));
  scene.spot("Light or put out the pumpkin", by(C, [P[0], P[1], P[2] + 0.05]), 0.17, act.lamps(1));
  scene.spot("Jump into the pile of leaves", by(C, [-0.02, 0.16, 0.44]), 0.27, act.go(child, 3.4, { move: [0.38, 0, -0.03] }), act.hop(child, 0.95, 0.34), act.bow(child, 1.2, [0, -0.13, 0], 1), act.burst(leaves, 0.78));
  scene.spot("Send the squirrel up the tree", by(C, [0.55, 0.12, 0.12]), 0.17, act.go(squirrel, 4, { move: [TRUNK[0] - 0.5, 0.62, TRUNK[2] - 0.06] }), ...[0, 0.24].map((after) => act.hop(squirrel, 0.24, 0.06, { after })));
  scene.spot("Let the lamb jump the fence", by(A, [LAMB[0] + 0.12, 0.16, LAMB[2]]), 0.2, act.go(lamb, 3.4, { move: [0.62, 0, 0] }), act.hop(lamb, 0.3, 0.07), act.hop(lamb, 0.62, 0.24, { after: 0.36 }), act.hop(lamb, 0.62, 0.24, { after: 2.42 }));
  scene.spot("Fly the kite higher", K, 0.26, act.go(kite, 4.4, { move: [0.1, 0.42, 0] }), act.swing(kite, 4.2, { move: [0.2, 0.05, 0] }));
  scene.spot("Shake the blossom tree", by(A, [-0.32, 0.72, -0.28]), 0.33, act.swing(blossom, 1.2, { move: [0.05, 0, 0] }), act.burst(petals));
  scene.spot("Bounce the beach ball", by(B, BALL), 0.16, act.hop(ball, 1.05, 0.72), act.hop(ball, 0.7, 0.32, { after: 1.05 }), act.hop(ball, 0.45, 0.13, { after: 1.75 }));
  scene.spot("Dive into the lagoon", by(B, [DIVE[0] - 0.06, 0.2, DIVE[2] + 0.04]), 0.24, act.go(swimmer, 3.8, { move: [-0.34, -0.5, 0.14] }), act.hop(swimmer, 1.1, 0.34), act.burst(splash, 0.88), act.hop(swimmer, 1.2, 0.3, { after: 2.5 }));
  // ── a whirlwind that has picked up a little of every season, and comes to the pointer ──
  const EYE: Vec3 = [0.02, -0.42, 1.66];
  const TOP = 0.86;
  const wide = (h: number) => 0.045 + 0.3 * (h / TOP) ** 0.85;
  const isles = scene.parts.length;
  const whirl = scene.follower({ home: EYE, from: [-2.3, -0.7, 2.05], to: [2.3, 1.6, 2.1], speed: 2.3, strolls: 9 });
  const [inner, outer] = [14, 19].map((turns, i) => scene.part({ pivot: EYE, turns, move: [0, 0.02, 0], beats: 6 + i, with: { who: whirl } }));
  const blown = (part: number, a: number, h: number, out: number, r: number, mat: number) => {
    const [x, z] = [Math.sin(a), Math.cos(a)];
    for (const side of [1, -1]) scene.disc({ at: [EYE[0] + x * (wide(h) + out), EYE[1] + h, EYE[2] + z * (wide(h) + out)], faces: [x * side, 0.35, z * side], r, mat, tone: 1.1, part, light: [0.92, 0.9, 0.1, 0] });
  };
  // A ribbon in the colour of each season winds up it, and more of the same flies around it.
  [pink, leaf, orange, white].forEach((mat, k) => { for (let h = 0.01, a = k * 1.571; h < TOP; a += 0.024 / wide(h), h += 0.0066) blown(inner, a, h, 0, 0.0165 + 0.012 * (h / TOP), mat); });
  for (let k = 0; k < 64; k += 1) blown(outer, k * 2.4, 0.1 + (TOP - 0.06) * kit.rnd() ** 0.8, kit.between(0.04, 0.12), kit.between(0.02, 0.034), [pink, orange, white, leaf, red, white, gold][k % 7]);
  const gust = scene.burst({ who: whirl, at: [EYE[0], EYE[1] + 0.55, EYE[2]], count: 150, mat: [pink, orange, white, leaf, red, white, gold], r: 0.03, speed: 1.5, gravity: 0.55, seconds: 2.4, ball: true, wide: 0.2, light: [0.95, 0.9, 0.1, 0] });
  const [LAMBS, KITES, NUTS] = [by(A, [LAMB[0], 0.16, LAMB[2]]), K, by(C, [0.55, 0.12, 0.12])];
  scene.parts[lamb].near = { reach: 0.3, move: [0.05, 0.07, 0], at: LAMBS };
  scene.parts[kite].near = { reach: 0.42, move: [0.05, 0.12, 0], at: KITES };
  scene.parts[squirrel].near = { reach: 0.3, move: [-0.13, 0.05, -0.08], at: NUTS, stays: 1 };
  scene.parts[ball].near = { reach: 0.26, move: [0, 0.08, 0], at: by(B, BALL) };
  scene.parts[hat].near = { reach: 0.3, move: [0, 0.09, 0], at: by(W, [N[0], 0.42, N[2]]) };
  scene.parts[child].near = { reach: 0.3, move: [0, 0.05, 0], at: by(C, [-0.26, 0.2, 0.44]) };

  scene.spot("Turn the year round", by(M, [0, 1.05, 0.1]), 0.46, ...scene.parts.slice(0, isles).map((_, part) => act.spin(part, 11, 1)), act.go({ who: whirl }, 3, { move: [0, 0, 1.2], holds: 8.6 }));
  scene.spot("Scatter the petals, leaves and snow", { who: whirl, at: [EYE[0], EYE[1] + 0.5, EYE[2]] }, 0.4, act.burst(gust, 0.25), act.spin(inner, 2.4, 6), act.spin(outer, 2.4, 5), act.hop({ who: whirl }, 1.3, 0.3));
  return scene;
}
