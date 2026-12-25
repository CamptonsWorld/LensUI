import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { cowOf, running, stands, watching } from "../animals";
import { critterOf } from "../critters";
import { burstOf, crystal, lathe, leaning, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, rough3, shape, sphere, step, tipped, together, turning, without, type Vec3 } from "../shapes";
import { COLOURS, starLane } from "../star-lane";

const EVEN: [number, number, number, number] = [0.92, 0.85, 0, 0];
const TAU = Math.PI * 2;
const PLANET = ["..xxx..", ".xoxxx.", "rrrrrrr", ".xxxxx.", "..xxx.."];
/** A mole that needs its glasses. */
const MOLE = ["....ddddddd....", "...ddddddddd...", "..ddddddddddd..", "..dwwwdddwwwd..", "..dwkwwwwwkwd..", "..dwwwdddwwwd..", "..ddddpppdddd..", "..dddcpppcddd..", "...dcccccccd...", ".pppdcccccdppp.", ".pppp.....pppp."];

export function milkyFarm(): Scene {
  const scene = new Scene("milky-farm", "Milky farm", { ...COLOURS, grass: "#7FCB5C", roof: "#6A78B6", wood: "#B57A4A", bloom: "#FF9CC2" });
  scene.about = "One cow floats on a rope, another clears the Moon, and a spilt can of milk turns into stars.";
  scene.words = "space farm cow cows moon jump barn silo rocket milk milky way stars hen planet egg badger farmer calf mole wheat scarecrow windmill asteroid nursery rhyme";
  const kit = new Kit(scene, 2027);
  const lane = starLane(scene, kit, { rocks: (x, y) => y < -0.95 && Math.abs(x) > 1.2 });
  const { red, cream, steel, dark, gold, leaf, white, blue, rose, stone, black, lit, glass, ice, comet } = lane.mats;
  const [grass, soil, slate, wood, warm, moon, night, straw, flame] = [
    kit.mat("grass", { surface: "grass", gain: 0.92, glow: 0.34, grain: 0.12 }),
    kit.mat("soil", { surface: "wood", gain: 0.56, glow: 0.2, grain: 0.14 }),
    kit.mat("slate", { surface: "roof", gain: 0.95, glow: 0.3, grain: 0.05 }),
    kit.mat("wood", { surface: "wood", gain: 1, glow: 0.34, grain: 0.08 }),
    kit.mat("warm", { surface: "light", gain: 0.92, glow: 0.6, group: 1, grain: 0.02 }),
    kit.mat("moon", { surface: "light", gain: 1.14, glow: 0.72, grain: 0.04 }),
    kit.mat("night cap", { surface: "water", gain: 0.72, glow: 0.46, grain: 0.02 }),
    kit.mat("straw", { surface: "light", gain: 0.8, glow: 0.4, grain: 0.1 }),
    kit.mat("flame", { surface: "light", gain: 1.2, glow: 0.95, grain: 0, soft: true }),
  ];

  // ── a small world of its own: round at the ends, with grass on top ──
  const [LONG, DEEP, BACK] = [2.98, 1.12, -0.36];
  const share = (x: number, z: number) => flat(x / LONG, (z - BACK) / DEEP) / (1 + 0.06 * noise(x * 1.3, z * 1.9, 4) + 0.03 * noise(x * 4, z * 4, 8));
  const lawn = (x: number, z: number) => -0.03 * x * x + 0.045 * rough3(x * 0.9 + 3, 2.2, z * 0.9);
  // It is level where the barn stands.
  const [BX, BZ] = [-1.6, -0.86];
  const ground = (x: number, z: number) => mix(lawn(BX, BZ) - 0.02, lawn(x, z), step(0.6, 0.85, flat(x - BX, z - BZ)));
  const under = (x: number, z: number) => -0.34 - 0.98 * (1 - Math.min(1, share(x, z)) ** 1.8) ** 0.8 * (0.76 + 0.34 * noise(x * 0.9 + 5, 3.3, z * 0.9)) - 0.26 * Math.abs(noise(x * 2.4, 4.7, z * 2.4));
  const rock = shape(
    (x, y, z) => Math.max(y - ground(x, z), under(x, z) - y, (share(x, z) - 1) * DEEP + (0.1 * noise(x * 1.7, y * 3.1, z * 1.7) + 0.05 * noise(x * 4.1, y * 6, z * 4.1)) * step(-0.12, -0.4, y - ground(x, z))) * 0.55,
    [0, -0.6, BACK],
    3.4
  );
  /** Where its front is at a place below the grass. */
  const face = (x: number, y: number) => {
    let z = 1.2;
    while (z > -1 && rock.dist(x, y, z) > 0.004) z -= 0.008;
    return z;
  };
  const stand = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  const [B, S, W, P]: Vec3[] = [stand(BX, BZ), stand(-0.5, -1.02), stand(-2.62, -0.8), stand(2.42, 0.22)];
  const YAW = 0.3;
  // A path leads from the barn to the front.
  const path = (x: number, z: number) => Math.abs(x - mix(B[0] + 0.14, -1.05, clamp((z + 0.42) / 1.1, 0, 1)) - 0.05 * Math.sin(z * 6)) - 0.13;
  scene.add(rock, (x, y, z, _nx, ny): Paint | null => {
    if (y < -1.0 && ny < -0.6) return null;
    if (ny > 0.35 && y > ground(x, z) - 0.09) {
      if (z > -0.5 && path(x, z) < 0.02 * noise(x * 14, z * 14, 3)) return { mat: straw, tone: 0.66 + 0.14 * noise(x * 9, z * 9, 2) };
      if (flat(x - S[0], z - S[2]) < 0.37) return { mat: stone, tone: 0.8 + 0.3 * noise(x * 12, z * 12, 1) };
      return { mat: grass, tone: 0.9 + 0.22 * noise(x * 1.9, 0, z * 1.9) + 0.14 * noise(x * 8, 3, z * 8) };
    }
    const below = ground(x, z) - y;
    if (below < 0.28 + 0.06 * noise(x * 3, 0, z * 3)) return { mat: soil, tone: 1 + 0.24 * noise(x * 7, y * 7, z * 7) };
    return { mat: stone, tone: 0.86 + 0.16 * Math.sin(y * 13 + 2.4 * noise(x * 1.1, y, z * 1.1)) + 0.16 * noise(x * 4, y * 4, z * 4) };
  });
  // Grass hangs over the edge, and radishes hang out of the soil below it.
  for (let i = 0; i < 1250; i++) {
    const a = kit.rnd() * TAU;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    let out = 0.9;
    while (share(cx * out * LONG, BACK + cz * out * DEEP) < 0.995) out += 0.004;
    const [x, z] = [cx * out * LONG, BACK + cz * out * DEEP];
    if (z < BACK - 0.5) continue;
    const y = ground(x, z);
    const n = 1 + Math.floor(kit.rnd() * 4);
    for (let k = 0; k < n; k++) scene.disc({ at: [x + 0.03 * cx, y - 0.02 - k * 0.05, z + 0.03 * cz], faces: [cx * 0.9, 0.42, Math.max(0.2, cz)], r: 0.034, mat: grass, tone: 0.98 - k * 0.12 });
  }
  for (const [x, long] of [[-2.05, 0.16], [-1.86, 0.12], [-0.42, 0.17], [-0.24, 0.12], [1.34, 0.15], [1.52, 0.19], [1.7, 0.13]]) {
    const y = ground(x, 0.7) - 0.24;
    const z = face(x, y) + 0.02;
    scene.add(melted(0.03, ellipsoid(x, y - 0.03, z, 0.058, 0.066, 0.055), pole([x, y - 0.05, z], [x + 0.03 * Math.sin(x * 9), y - 0.05 - long, z + 0.01], 0.026, 0.008)), (_x, Y) => ({ mat: Y < y - 0.085 ? white : red, tone: 1.04 }));
    for (let k = 0; k < 4; k++) scene.disc({ at: [x + (k - 1.5) * 0.014, ground(x, 0.7) + 0.05 + 0.02 * (k % 2), face(x, ground(x, 0.7) - 0.03) - 0.06], faces: [0, 0.5, 1], r: 0.02, mat: leaf, moves: DISC.sway, start: 0.5 });
  }

  // Crystals grow on its underside.
  for (const [x, z, h, turn, mat] of [[-1.35, 0.1, 0.24, 0.25, blue], [-1.24, 0.14, 0.17, -0.3, blue], [1.0, 0.12, 0.22, -0.2, rose], [1.1, 0.08, 0.3, 0.12, rose], [1.22, 0.12, 0.16, 0.5, rose], [-0.3, 0.16, 0.18, 0.1, blue]]) {
    const y = under(x, z) + 0.04;
    scene.put(leaning(crystal(kit, h, 0.05, mat), [0, 0, 1], Math.PI + turn), [x, y, z]);
  }

  // ── the barn, with sliding doors and somebody inside ──
  const there = turning([0, 1, 0], YAW);
  const inBarn = (x: number, y: number, z: number): Vec3 => there(x, y, z).map((v, k) => v + B[k]) as Vec3;
  const [HALF, WALL, LEN] = [0.56, 0.52, 0.42];
  const line = (x: number, y: number) => Math.max(0.938 * (Math.abs(x) - HALF) + 0.348 * (y - WALL), 0.375 * (Math.abs(x) - 0.43) + 0.927 * (y - 0.87));
  const room = together(box(0, 0.235, 0.06, 0.42, 0.225, 0.3), box(0, 0.235, LEN, 0.25, 0.225, 0.2));
  /** A cross of white boards, `w` and `h` to each side of its middle. */
  const planks = (t: Thing, [x, y, z]: Vec3, w: number, h: number) => {
    const n = Math.ceil(Math.hypot(w, h) / 0.0066);
    for (const s of [-1, 1]) for (let i = 0; i <= n; i++) for (const d of [-0.007, 0.007]) t.disc({ at: [x + s * mix(-w, w, i / n) + d, y + mix(-h, h, i / n), z], faces: [0, 0, 1], r: 0.0118, mat: white, tone: 1.02, light: [0.9, 0.7, 0.3, 0.3] });
  };
  const barn = new Thing();
  planks(barn, [0, 0.7, LEN + 0.012], 0.09, 0.09);
  barn.add(without(shape((x, y, z) => Math.max(line(x, y), Math.abs(x) - HALF, Math.abs(z) - LEN, -0.12 - y), [0, 0.45, 0], 0.95), room), (x, y, z, nx, ny, nz) => {
    if (room.dist(x, y, z) < 0.014 && z < LEN - 0.012) return ny > 0.6 ? { mat: straw, tone: 0.9 + 0.3 * noise(x * 20, 1, z * 20) } : { mat: warm, tone: fract(x / 0.07) < 0.18 ? 0.5 : 0.66 };
    const front = nz > 0.6;
    if (Math.abs(x) > HALF - 0.045 && (front || Math.abs(nx) > 0.5) && y < WALL) return { mat: white, tone: 0.96 };
    if (front && Math.abs(x) < 0.3 && y < 0.51 && Math.max(Math.abs(x) - 0.25, y - 0.46) > 0) return { mat: white, tone: 0.98 };
    // The hatch to the hay, with a cross on it.
    const hatch = Math.max(Math.abs(x), Math.abs(y - 0.7));
    if (front && hatch < 0.13) return hatch > 0.095 ? { mat: white, tone: 0.98 } : { mat: red, tone: 0.72 };
    return { mat: red, tone: (front ? fract(x / 0.075) : fract(z / 0.075)) < 0.2 ? 0.78 : 0.96 };
  });
  barn.add(shape((x, y, z) => Math.max(Math.abs(line(x, y) - 0.026) - 0.028, 0.45 - y, Math.abs(z) - LEN - 0.07), [0, 0.75, 0], 0.95), (x, y, z, _nx, _ny, nz) => (nz > 0.6 ? { mat: white, tone: 0.96 } : { mat: slate, tone: fract(z / 0.1) < 0.16 || Math.abs(line(x, y)) < 0 ? 0.76 : 1.02 }));
  barn.add(box(0, 1.08, 0, 0.09, 0.09, 0.09, 0.01), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(x) < 0.05 && Math.abs(y - 1.09) < 0.045 ? { mat: warm, tone: 0.9 } : { mat: white, tone: 0.96 })).add(cone(0, 1.22, 0, 0.13, 0.012, 0.06), { mat: slate, tone: 1.1 });
  barn.add(pole([-0.56, 0.5, LEN + 0.05], [0.56, 0.5, LEN + 0.05], 0.017), black);
  // Bales, and what lies about.
  barn.add(box(-0.3, 0.06, -0.08, 0.1, 0.1, 0.1, 0.02), (x, y) => ({ mat: straw, tone: Math.abs(x + 0.3) < 0.018 ? 0.6 : 1 + 0.2 * noise(x * 30, y * 30, 1) }));
  scene.put(barn, B, { yaw: YAW });
  const doors = [-1, 1].map((s) => {
    const part = scene.part({ pivot: inBarn(s * 0.13, 0.22, LEN), near: { reach: 0.62, at: inBarn(0, 0.25, LEN), move: there(s * 0.1, 0, 0), stays: 1 } });
    const door = new Thing().add(box(s * 0.13, 0.215, LEN + 0.035, 0.13, 0.25, 0.018, 0.004), (x, y, _z, _nx, _ny, nz) => {
      const [u, v] = [x - s * 0.13, y - 0.215];
      return nz > 0.5 && (Math.abs(u) > 0.1 || Math.abs(v) > 0.215) ? { mat: white, tone: 1 } : { mat: red, tone: 0.8 };
    });
    planks(door, [s * 0.13, 0.215, LEN + 0.058], 0.096, 0.21);
    scene.put(door, B, { yaw: YAW, part });
    return part;
  });
  const looks = { patches: black, coat: white, pink: rose, horns: cream };
  const inside = stands(cowOf(kit, { ...looks, seed: 1 }));
  const peeks = scene.part({ pivot: inBarn(0, 0.3, 0.1), near: { reach: 0.62, at: inBarn(0, 0.25, LEN), move: there(0, 0, 0.16), stays: 1 } });
  scene.put(new Thing().with(inside.body).with(inside.head, inside.neck), inBarn(0.02, -0.03, 0.06), { yaw: YAW, size: 0.78, part: peeks });
  scene.lamp(inBarn(0, 0.34, LEN + 0.02), { reach: 0.95, power: 0.9, group: 1 });
  scene.lamp(inBarn(0, 1.1, 0.14), { reach: 0.4, power: 0.5, group: 1, halo: 0.24 });

  // ── the silo is a rocket ──
  const silo = new Thing()
    .add(cylinder(0, 0.66, 0, 0.215, 0.54, 0.02), (x, y, z) => (fract(y / 0.18) < 0.14 ? { mat: dark, tone: 1.5 } : { mat: steel, tone: 1 + 0.08 * Math.sin(Math.atan2(z, x) * 14) }))
    .add(lathe([0, 1.19, 0], [[0, 0.232], [0.05, 0.226], [0.18, 0.17], [0.3, 0.085], [0.37, 0.012]]), (_x, y) => ({ mat: red, tone: y < 1.225 ? 0.76 : 1.06 }))
    .add(lathe([0, 0.02, 0], [[-0.02, 0.15], [0.05, 0.12], [0.1, 0.16]]), { mat: dark, tone: 1.1 })
    .add(sphere(0, 1.58, 0, 0.026), { mat: lit, tone: 1 });
  for (const a of [0.5, 0.5 + TAU / 3, 0.5 + (2 * TAU) / 3]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    silo.add(shape((x, y, z) => { const out = x * c + z * s; return Math.max(Math.abs(x * s - z * c) - 0.022, out - 0.2 - 0.62 * clamp(0.4 - y, 0, 0.3), 0.12 - out, -y, y - 0.42 + 0.3 * (out - 0.2)) * 0.8; }, [0.28 * c, 0.2, 0.28 * s], 0.3), { mat: red, tone: 1 });
  }
  // A ladder, a round window, and a bottle painted on it.
  for (const s of [-1, 1]) silo.add(pole([-0.12 + s * 0.035, 0.14, 0.2], [-0.12 + s * 0.035, 1.16, 0.2], 0.0165), { mat: dark, tone: 1.2 }, { shadow: false });
  for (let y = 0.2; y < 1.14; y += 0.078) for (const dx of [-0.018, 0, 0.018]) silo.disc({ at: [-0.12 + dx, y, 0.208], faces: [0, 0.2, 1], r: 0.0115, mat: dark, tone: 1.2, light: EVEN });
  silo.add(tipped(cylinder(0.06, 1.03, 0.2, 0.072, 0.03, 0.008), [0.06, 1.03, 0.2], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x - 0.06, y - 1.03) < 0.048 ? { mat: warm, tone: 1 } : { mat: gold, tone: 1 }));
  ["..rr..", "..ww..", "..ww..", ".wwww.", "wwwwww", "wwwwww", "wrrrrw", "wwwwww", "wwwwww", "wwwwww"].forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== ".") silo.disc({ at: [0.07 + (i - 2.5) * 0.0225, 0.8 - j * 0.0225, 0.218 - 0.9 * (0.07 + (i - 2.5) * 0.0225) ** 2 * 2], faces: [0.25, 0, 1], r: 0.0185, mat: c === "r" ? red : white, tone: 1.05, light: EVEN });
  }));
  const rocket = scene.part({ pivot: S });
  scene.put(silo, [S[0], S[1] + 0.03, S[2]], { yaw: 0.16, part: rocket });
  const burns = scene.part({ away: true, pivot: S, swing: 0.1, beats: 40 });
  const fire = new Thing();
  for (let i = 0; i < 260; i++) {
    const u = (i + 0.5) / 260;
    const wide = 0.14 * (1 - u) ** 0.6 * Math.sqrt(fract(i * 0.618));
    fire.disc({ at: [wide * Math.cos(i * 2.4), -0.02 - 0.62 * u, wide * Math.sin(i * 2.4)], faces: [Math.cos(i * 2.4), 0, Math.sin(i * 2.4) + 0.4], r: mix(0.036, 0.016, u), mat: wide < 0.07 * (1 - u) ? comet : i % 3 ? flame : red, tone: 1.2, light: [1, 0.9, 0.4, 0] });
  }
  scene.put(fire, S, { part: burns });
  const smoke = scene.burst({ at: [S[0], S[1] + 0.08, S[2] + 0.2], count: 120, mat: [white, cream, steel], r: 0.06, speed: 0.95, gravity: -0.12, seconds: 2.8, wide: 0.24, spread: 1.4, ball: true });

  // ── the wind wheel: it stands still, because there is no wind ──
  const tower = new Thing();
  const TOP = 1.26;
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower.add(pole([x * 0.17, -0.06, z * 0.17], [x * 0.035, TOP, z * 0.035], 0.021, 0.018), { mat: wood, tone: 1 });
  for (const u of [0.22, 0.48, 0.74]) { const r = mix(0.17, 0.035, u); tower.add(pole([-r, TOP * u, r], [r, TOP * u, r], 0.017), { mat: wood, tone: 1.1 }); }
  tower.add(pole([0, TOP, -0.2], [0, TOP, 0.12], 0.026), steel).add(shape((x, y, z) => Math.max(Math.abs(x + 0.22) - 0.13, Math.abs(y - TOP) - 0.05 - 0.4 * clamp(-0.22 - x, 0, 0.13), Math.abs(z + 0.16) - 0.017), [-0.22, TOP, -0.16], 0.19), (x) => ({ mat: x < -0.3 ? white : red, tone: 1.05 }));
  scene.put(tower, W);
  const HUB: Vec3 = [W[0], W[1] + TOP, W[2] + 0.13];
  const sails = new Thing().add(sphere(0, 0, 0.02, 0.04), red);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    sails.add(shape((x, y, z) => { const [out, side] = [x * c + y * s, y * c - x * s]; return Math.max(out - 0.33, 0.05 - out, Math.abs(side) - 0.012 - 0.17 * out, Math.abs(z - side * 0.35) - 0.0165) * 0.85; }, [0.19 * c, 0.19 * s, 0], 0.2), (x, y) => ({ mat: x * c + y * s > 0.27 ? red : white, tone: 1.02 }));
  }
  scene.put(sails, HUB, { part: scene.part({ pivot: HUB, axis: [0, 0, 1], turns: 7, near: { reach: 0.8, wakes: true, stays: 1.5 } }) });

  // ── the farmer has a cow on a rope, as others have a balloon ──
  const F = stand(-0.18, 0.16);
  const badger = critterOf(kit, "badger", { fur: steel, pale: white, coat: blue, legs: blue, scarf: red, hat: ["straw", gold], left: "up" });
  const holds = scene.part({ pivot: F, axis: [0, 0, 1], swing: 0.03, beats: 4 });
  scene.put(badger.body, F, { yaw: 0.1, size: 1.2, part: holds });
  const NECK: Vec3 = [F[0], F[1] + badger.neck[1] * 1.2, F[2]];
  const nods = scene.part({ pivot: NECK, axis: [0, 0, 1], swing: 0.05, beats: 4, watch: { front: [0.1, 0, 1], most: 0.8 } });
  scene.put(badger.head, NECK, { yaw: 0.1, size: 1.2, part: nods });
  const HAND: Vec3 = [F[0] + 0.17, F[1] + 0.43, F[2] + 0.03];
  const C: Vec3 = [HAND[0] + 0.16, HAND[1] + 0.86, HAND[2] - 0.42];
  const floats = scene.part({ pivot: HAND, axis: [0, 0, 1], swing: 0.09, beats: 4, start: 0.6, move: [0, 0.03, 0] });
  const cow = stands(cowOf(kit, { ...looks, seed: 2, bell: gold }));
  const balloon = new Thing().with(cow.body).with(cow.head, cow.neck);
  /** A glass bubble round a head at `at`, as it looks from the front and from the side. */
  const bubble = (t: Thing, at: Vec3, r: number, side: Vec3 = [0, 0, 1], low = -0.86) => {
    const n = Math.ceil((TAU * r) / 0.0145);
    const [ux, uz] = [side[2], -side[0]];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      if (s < low) continue;
      for (const faces of [side, side.map((v) => -v) as Vec3]) {
        t.disc({ at: [at[0] + r * c * ux, at[1] + r * s, at[2] + r * c * uz], faces, r: 0.0118, mat: glass, tone: 1.1, light: EVEN });
        if (a > 1.9 && a < 2.6) t.disc({ at: [at[0] + r * 0.8 * c * ux, at[1] + r * 0.8 * s, at[2] + r * 0.8 * c * uz], faces, r: 0.0135, mat: white, tone: 1.2, light: EVEN });
      }
    }
  };
  const turned = leaning(new Thing().with(balloon, [0, -0.3, 0], 1.0), [0, 0, 1], 0.24);
  bubble(turned, [0.18, 0.28, 0.24], 0.235);
  scene.put(turned, C, { size: 0.92, part: floats });
  // The rope, slack in the middle.
  for (let u = 0; u <= 1; u += 0.0135) scene.disc({ at: [mix(HAND[0], C[0] - 0.02, u) + 0.06 * Math.sin(u * TAU), mix(HAND[1], C[1] - 0.12, u), mix(HAND[2], C[2] + 0.1, u)], faces: [0, 0, 1], r: 0.0118, mat: gold, light: EVEN, part: floats });

  // ── the Moon sleeps above the wheat, and one cow can jump over it ──
  const M: Vec3 = [1.42, 1.0, -0.86];
  const R = 0.37;
  const MOON = { pivot: M, move: [0, 0.022, 0] as Vec3, beats: 2 };
  const pocks = [[-0.2, 0.12, 0.07], [0.22, -0.05, 0.05], [0.12, -0.24, 0.06], [-0.24, -0.14, 0.045], [0.05, 0.3, 0.04]];
  const round = scene.part(MOON);
  scene.put(new Thing().add(sphere(0, 0, 0, R), (x, y, z) => ({ mat: moon, tone: z > 0 && pocks.some(([a, b, r]) => flat(x - a, y - b) < r) ? 0.8 : 1.02 })), M, { part: round });
  // Its night cap hangs to the right.
  const cap = new Thing()
    .add(melted(0.05, tipped(cone(0.02, 0.4, 0, 0.26, 0.12, 0.14), [0, 0.3, 0], [0, 0, 1], -0.24), pole([0.1, 0.5, 0], [0.32, 0.5, 0.05], 0.11, 0.07), pole([0.32, 0.5, 0.05], [0.44, 0.3, 0.08], 0.07, 0.035)), (x, y) => ({ mat: night, tone: fract((x + y * 0.4) / 0.13) < 0.34 ? 1.7 : 1 }))
    .add(tipped(shape((x, y, z) => flat(flat(x, z) - 0.27, y - 0.27) - 0.05, [0, 0.27, 0], 0.34), [0, 0.27, 0], [0, 0, 1], -0.2), { mat: white, tone: 1 })
    .add(sphere(0.45, 0.24, 0.09, 0.06), { mat: white, tone: 1.05 });
  const capped = scene.part(MOON);
  scene.put(cap, M, { part: capped });
  scene.lamp([M[0] - 0.1, M[1] - 0.05, M[2] + 0.5], { reach: 1.3, power: 0.55, halo: 0.6 });
  const [asleep, awake] = [scene.part(MOON), scene.part({ ...MOON, away: true })];
  const mark = (x: number, y: number, part: number | null, mat = black, r = 0.0165) => scene.disc({ at: [M[0] + x, M[1] + y, M[2] + Math.sqrt(R * R - x * x - y * y) + 0.012], faces: [x, y, 0.3], r, mat, part: part ?? round, light: EVEN });
  for (const s of [-1, 1]) {
    for (let k = -3; k <= 3; k++) mark(s * 0.12 + k * 0.0165, 0.02 - 0.0165 * (Math.abs(k) < 2 ? 1 : 0), asleep);
    for (let u = -3; u <= 3; u++) for (let v = -3; v <= 3; v++) if (flat(u, v) < 3.4) mark(s * 0.12 + u * 0.0155, 0.035 + v * 0.0155, awake, u > 0 && v > 0 && u + v < 4 ? white : black, 0.0135);
    for (let u = -1; u <= 1; u++) for (const v of [0, 1]) mark(s * 0.2 + u * 0.0165, -0.075 + v * 0.0165, null, rose);
  }
  for (let k = -3; k <= 3; k++) mark(k * 0.0165, -0.1 + 0.0028 * k * k, asleep);
  for (let u = -3; u <= 3; u++) for (let v = -2; v <= 2; v++) if (flat(u, v * 1.3) < 3.2) mark(u * 0.0155, -0.12 + v * 0.0155, awake, v < 0 ? red : black, 0.0135);

  const [from, to] = [stand(0.72, 0.16), stand(2.06, 0.02)];
  const jumps = scene.part({ pivot: [from[0], from[1] + 0.3, from[2]], swing: 0.02, beats: 3 });
  const jumper = stands(cowOf(kit, { ...looks, seed: 5, bell: gold }));
  const athlete = new Thing().with(jumper.body).with(jumper.head, jumper.neck);
  bubble(athlete, [0, 0.53, 0.3], 0.215, [1, 0, 0]);
  scene.put(athlete, from, { yaw: Math.PI / 2 - 0.25, size: 0.95, part: jumps });
  const thud = scene.burst({ at: [from[0], from[1] + 0.03, from[2] + 0.05], count: 26, mat: [grass, straw, white], r: 0.024, speed: 0.8, gravity: 1.6, seconds: 1.1, wide: 0.24, spread: 1 });

  // ── wheat with stars for ears, and a scarecrow that has a helmet too ──
  for (let i = 0; i < 84; i++) {
    const [row, k] = [i % 4, Math.floor(i / 4)];
    const [x, z] = [0.44 + (k + row * 0.5) * 0.094 + 0.024 * noise(i, 1, 1), -1.16 + row * 0.17 + 0.02 * noise(i, 3, 1)];
    if (share(x, z) > 0.94) continue;
    const [y, h] = [ground(x, z), kit.between(0.19, 0.27)];
    const start = 0.4 + 0.3 * kit.rnd();
    for (let v = 0.02; v < h; v += 0.021) scene.disc({ at: [x, y + v, z], faces: [0, 0.2, 1], r: 0.0135, mat: straw, tone: 0.56 + 1.2 * v, moves: DISC.sway, start: (start * v) / h });
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) scene.disc({ at: [x + a * 0.0165, y + h + 0.012 + b * 0.0165, z + 0.004], faces: [0, 0.2, 1], r: 0.0135, mat: i % 6 ? gold : comet, tone: a || b ? 1 : 1.5, moves: DISC.sway, start, light: EVEN });
  }
  const Y = stand(2.3, -0.78);
  const crow = new Thing()
    .add(together(pole([0, -0.05, 0], [0, 0.5, 0], 0.021), pole([-0.24, 0.36, 0], [0.24, 0.36, 0], 0.019)), wood)
    .add(melted(0.03, box(0, 0.31, 0.01, 0.07, 0.1, 0.045, 0.03), capsuleOf(-1), capsuleOf(1)), (x, y) => (Math.abs(x) < 0.03 && Math.abs(y - 0.33) < 0.028 ? { mat: blue, tone: 1.2 } : { mat: cream, tone: Math.abs(x) > 0.17 ? 0.8 : 1.02 }))
    .add(sphere(0, 0.54, 0.02, 0.085), (x, y, z) => (z > 0.06 && (flat(Math.abs(x) - 0.03, y - 0.555) < 0.014 || (Math.abs(y - 0.512) < 0.009 && Math.abs(x) < 0.036)) ? { mat: black, tone: 1 } : { mat: straw, tone: 1.1 }));
  bubble(crow, [0, 0.55, 0.05], 0.135);
  scene.put(crow, Y, { yaw: -0.2, size: 1.1 });

  // ── a can of milk has fallen over, and that is where the Milky Way comes from ──
  const spills = scene.part({ pivot: [P[0] + 0.1, P[1] + 0.02, P[2]], axis: [0, 0, 1], swing: 0.02, beats: 5 });
  const churn = lathe([0, 0, 0], [[-0.2, 0.1], [-0.18, 0.13], [0.06, 0.13], [0.13, 0.07], [0.17, 0.07], [0.2, 0.095]]);
  scene.add(tipped(shape((x, y, z) => churn.dist(x - P[0], y - P[1] - 0.12, z - P[2]), [P[0], P[1] + 0.12, P[2]], 0.26), [P[0], P[1] + 0.12, P[2]], [0, 0, 1], -Math.PI / 2 - 0.12), (x, _y, _z, nx) => ({ mat: nx > 0.8 && x > P[0] + 0.15 ? white : steel, tone: Math.abs(x - P[0] - 0.02) < 0.02 ? 0.8 : 1.3 }), { part: spills });
  const flow: Vec3[] = [[2.62, P[1] + 0.05, 0.24], [2.92, P[1] - 0.05, 0.3], [3.06, -0.5, 0.3], [3.4, -0.72, -0.1], [3.85, -0.3, -0.8], [3.9, 0.6, -1.4], [3.35, 1.36, -1.75], [2.3, 1.88, -1.85], [0.9, 2.12, -1.88], [-0.8, 2.08, -1.88], [-2.6, 1.86, -1.88], [-4.6, 2.05, -1.88]];
  /** A place on the way of the milk, from 0 at the can to 1 where it leaves. */
  const way = (u: number): Vec3 => {
    const t = clamp(u, 0, 0.9999) * (flow.length - 1);
    const i = Math.floor(t);
    const f = t - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => flow[clamp(i + k, 0, flow.length - 1)]);
    return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) as Vec3;
  };
  for (let i = 0; i < 5200; i++) {
    const u = kit.rnd() ** 1.15;
    const at = way(u);
    // First it is milk, then more and more of it is stars.
    const wide = mix(0.045, 0.3, clamp(u * 2.4, 0, 1));
    const g = (kit.rnd() + kit.rnd() + kit.rnd() - 1.5) / 1.5;
    const a = kit.rnd() * TAU;
    const early = u < 0.2;
    if (!early && kit.rnd() < 0.3) continue;
    const thick = Math.abs(g);
    scene.disc({
      at: [at[0] + g * wide * Math.cos(a), at[1] + g * wide * Math.sin(a), clamp(at[2] + g * wide * 0.3, -1.9, 1)],
      faces: [0, 0.1, 1],
      r: early ? mix(0.034, 0.016, u * 5) : kit.between(0.0095, thick < 0.24 ? 0.0165 : 0.0125),
      mat: early ? white : thick < 0.3 ? comet : i % 9 === 0 ? gold : i % 4 === 0 ? rose : ice,
      tone: early ? 1.1 : mix(0.96, 0.5, thick) * kit.between(0.8, 1.15),
      moves: early ? 0 : DISC.twinkle,
      start: fract(u * 6),
      light: EVEN,
    });
  }
  const pours = burstOf(scene, { speed: 0.5, gravity: 1.5, seconds: 2.2 }, Array.from({ length: 120 }, (_, i) => ({ at: [P[0] + 0.24 + 0.05 * fract(i * 0.37), P[1] + 0.06 + 0.1 * fract(i * 0.618), P[2] + 0.12 * (fract(i * 0.41) - 0.3)] as Vec3, faces: [1, 0.35, 0.16] as Vec3, r: 0.022 + 0.014 * fract(i * 0.77), mat: i % 5 ? white : comet, start: (i % 40) / 40, light: EVEN })));

  // ── a hen that lays planets ──
  const N = stand(-2.12, 0.14);
  scene.add(box(N[0], N[1] + 0.09, N[2], 0.17, 0.11, 0.12, 0.02), (x, y, z) => ({ mat: straw, tone: Math.abs(Math.abs(x - N[0]) - 0.08) < 0.012 ? 0.6 : 1 + 0.22 * noise(x * 30, y * 30, z * 30) }));
  const HEN: Vec3 = [N[0], N[1] + 0.2, N[2]];
  const hen = new Thing()
    .add(melted(0.04, ellipsoid(0, 0.09, 0, 0.105, 0.09, 0.09), pole([0.08, 0.1, 0], [0.12, 0.21, 0], 0.052, 0.042), pole([-0.08, 0.1, 0], [-0.15, 0.19, 0], 0.045, 0.028)), (x, y) => ({ mat: white, tone: x < -0.02 && Math.abs(y - 0.09) < 0.02 ? 0.8 : 1 }))
    .add(melted(0.006, sphere(0.1, 0.262, 0, 0.021), sphere(0.13, 0.268, 0, 0.022), sphere(0.156, 0.25, 0, 0.016)), red)
    .add(tipped(cone(0.185, 0.215, 0, 0.018, 0.002, 0.024), [0.17, 0.215, 0], [0, 0, 1], -Math.PI / 2), gold)
    .add(sphere(0.165, 0.18, 0, 0.018), red);
  for (const z of [-0.042, 0.042]) hen.disc({ at: [0.135, 0.223, z], faces: [0.3, 0, z], r: 0.0125, mat: black, light: EVEN });
  const lays = scene.part({ pivot: HEN, axis: [0, 0, 1], swing: 0.05, beats: 5, near: { reach: 0.4, move: [0, 0.05, 0], turn: -0.12 } });
  scene.put(hen, HEN, { yaw: 0.35, size: 1.12, part: lays });
  const eggs = [{ x: red, r: gold, o: white }, { x: blue, r: white, o: white }, { x: gold, r: rose, o: white }].map((mats, i) =>
    burstOf(scene, { speed: 0.55, gravity: -0.12, seconds: 5, whole: true }, pictures(PLANET, mats, [{ at: [HEN[0] - 0.08 + 0.02 * i, HEN[1] + 0.02, HEN[2] + 0.13], way: [0.1 + 0.16 * i, 1, 0.25], start: 0 }], 0.0305).map((d) => ({ ...d, light: EVEN })))
  );

  // ── a calf that comes running, a cow that looks, and a mole at its window ──
  const calf = running(scene, kit, cowOf(kit, { coat: white, patches: soil, pink: rose, seed: 3 }), stand(1.4, 0.44), { yaw: -0.7, size: 0.62, from: [-2.3, 0, 0.36], to: [2.1, 0, 0.5], speed: 1.5, beside: [0.1, 0, 0], strolls: 23, leap: 1.1 });
  const graze = stand(-2.62, -0.24);
  const old = stands(cowOf(kit, { ...looks, seed: 7, bell: gold }));
  watching(scene, old, graze, { yaw: 0.62, size: 0.92, most: 0.9 });
  const halo = new Thing();
  bubble(halo, [0, 0, 0], 0.22, [0, 0, 1], -0.5);
  scene.put(halo, [graze[0] + 0.17, graze[1] + 0.5, graze[2] + 0.36]);

  const DEN: Vec3 = [0.42, -0.62, face(0.42, -0.62)];
  scene.add(tipped(cylinder(DEN[0], DEN[1], DEN[2] - 0.05, 0.15, 0.09, 0.02), [DEN[0], DEN[1], DEN[2] - 0.05], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => (nz > 0.6 && flat(x - DEN[0], y - DEN[1]) < 0.112 ? { mat: warm, tone: 0.86 } : { mat: wood, tone: 1.1 }));
  const wakes = scene.part({ pivot: DEN, near: { reach: 0.42, when: "near", stays: 1.5 } });
  MOLE.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== ".") scene.disc({ at: [DEN[0] + (i - 7) * 0.0158, DEN[1] + (5 - j) * 0.0158, DEN[2] + 0.07], faces: [0, 0.2, 1], r: 0.0125, mat: { d: dark, w: white, k: black, p: rose, c: cream }[c]!, tone: c === "d" ? 1.15 : 1.05, part: wakes, light: EVEN });
  }));

  // ── flowers that open where the pointer is ──
  for (const [i, x] of [-1.62, -0.72, 0.92, 1.72].entries()) {
    const at = { reach: 0.62, at: stand(x, 0.52, 0.14), stays: 2.5 };
    const [shut, open] = [scene.part({ pivot: at.at, near: { ...at, when: "far" } }), scene.part({ pivot: at.at, near: { ...at, when: "near" } })];
    for (let k = 0; k < 6; k++) {
      const [dx, dz] = [(k - 2.5) * 0.082 + 0.02 * noise(k, i, 1), 0.52 + 0.07 * Math.sin(k * 2.6 + i)];
      const [y, h] = [ground(x + dx, dz), 0.12 + 0.05 * Math.sin(k * 1.9 + i)];
      for (let v = 0; v < h; v += 0.013) scene.disc({ at: [x + dx, y + v, dz], faces: [0, 0.2, 1], r: 0.0118, mat: leaf, light: EVEN });
      for (const [u, v] of [[0, 0], [0, 1]]) scene.disc({ at: [x + dx + u * 0.0165, y + h + v * 0.0165, dz + 0.01], faces: [0, 0.2, 1], r: 0.0165, mat: [rose, gold, red][(k + i) % 3], tone: 0.8, part: shut, light: EVEN });
      for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1.7, 1.2], [-1.7, 1.2], [1.2, -1.6], [-1.2, -1.6], [0, 2]]) scene.disc({ at: [x + dx + u * 0.0165, y + h + 0.012 + v * 0.0165, dz + 0.012 - 0.002 * flat(u, v)], faces: [0, 0.3, 1], r: 0.0145, mat: u || v ? [rose, gold, red][(k + i) % 3] : white, tone: u || v ? 1.2 : 1.3, part: open, light: EVEN });
    }
  }
  // A fence, and a lamp at the path.
  const posts = (points: [number, number][]) => scene.put(kit.fence(points.map(([x, z]) => stand(x, z)), { h: 0.2, rails: [0.08, 0.15], mat: white }), [0, 0, 0]);
  posts([[0.52, -1.32], [0.95, -1.3], [1.4, -1.24], [1.85, -1.14], [2.25, -1.0]]);
  const L = stand(-0.62, 0.42);
  const post = new Thing().add(pole([0, -0.05, 0], [0, 0.42, 0], 0.021), wood).add(pole([0, 0.42, 0], [-0.12, 0.46, 0], 0.018), wood).add(box(-0.12, 0.37, 0, 0.034, 0.048, 0.034, 0.008), { mat: warm, tone: 1 }).add(cone(-0.12, 0.435, 0, 0.05, 0.012, 0.02), { mat: dark, tone: 1.3 });
  scene.put(post, L);
  scene.lamp([L[0] - 0.12, L[1] + 0.37, L[2] + 0.1], { reach: 0.8, power: 0.75, group: 1, halo: 0.3 });

  // ── what a touch does ──
  const [UP, UPS]: [Vec3, number] = [[0, 4.4, 0], 7];
  const over: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  scene.spot("Open or shut the barn", inBarn(0, 0.26, LEN + 0.03), 0.4, ...doors.map((part, i) => act.flip(part, 0.9, { move: there(i ? 0.22 : -0.22, 0, 0) })), act.bow(peeks, 2.4, there(0, 0.03, 0.12), 0.5));
  scene.spot("Launch the silo", [S[0], S[1] + 0.8, S[2] + 0.2], 0.46, act.bow(rocket, 0.5, [0, -0.03, 0]), act.go(rocket, UPS, { move: UP, after: 0.5 }), act.go(burns, UPS, { move: UP, after: 0.5 }), act.burst(smoke, 0.45), act.burst(smoke, 0.5 + UPS * 0.86));
  scene.spot("Let the cow lift the farmer", [C[0], C[1], C[2]], 0.42, ...[floats, holds, nods].map((part) => act.go(part, 4, { move: [0.1, 0.42, 0] })), act.swing(holds, 3.4, { turn: 0.3, after: 0.3 }), act.swing(nods, 3.4, { turn: 0.3, after: 0.3 }));
  scene.spot("Send the cow over the Moon", [[from[0], from[1] + 0.32, from[2]], [to[0], to[1] + 0.32, to[2]]], 0.36, act.bow(jumps, 0.4, [0, -0.05, 0]), act.flip(jumps, 2.3, { move: over, turn: Math.PI, after: 0.35 }), act.hop(jumps, 2.3, 1.86, { after: 0.35 }), act.go(asleep, 3.2, { move: [0, -60, 0], after: 0.9 }), act.go(awake, 3.2, { move: [0, 0.03, 0], after: 0.9 }), act.go(capped, 1.4, { move: [0, 0.1, 0], after: 1.05 }), act.burst(thud, 0.35));
  scene.spot("Wake the Moon", M, 0.4, act.go(asleep, 3.4, { move: [0, -60, 0] }), act.go(awake, 3.4, { move: [0, 0.02, 0] }), ...[round, capped, asleep, awake].map((part) => act.swing(part, 1.5, { turn: 0.16 })));
  scene.spot("Let the hen lay a planet", [HEN[0], HEN[1] + 0.12, HEN[2]], 0.34, act.bow(lays, 0.4, [0, -0.04, 0]), act.hop(lays, 0.5, 0.14, { after: 0.35 }), act.burst(eggs[0], 0.4), act.burst(eggs[1], 1.0), act.burst(eggs[2], 1.6));
  scene.spot("Pour milk into the Milky Way", [P[0] + 0.05, P[1] + 0.12, P[2]], 0.34, act.go(spills, 2.2, { turn: -0.34, move: [0, 0.06, 0] }), act.burst(pours, 0.3));
  const skips = { who: calf.who, at: stand(1.4, 0.44, 0.16) };
  scene.spot("Let the calf skip", skips, 0.24, ...[0, 0.42, 0.84].map((after, i) => act.hop({ who: calf.who }, 0.4, 0.13 + 0.04 * i, { after })), act.spin({ who: calf.who }, 0.4, 1, { after: 0.84 }));
  scene.spot("Switch the farm lights", [L[0] - 0.08, L[1] + 0.34, L[2]], 0.24, act.lamps(1));
  lane.calls([act.hop(jumps, 0.5, 0.07, { after: lane.caravanAt(0.7) })], [act.go(asleep, 2, { move: [0, -60, 0], after: lane.cometAt(1.4) - 0.6 }), act.go(awake, 2, { move: [0, 0.01, 0], after: lane.cometAt(1.4) - 0.6 })]);
  return scene;
}

/** A sleeve of the scarecrow. */
function capsuleOf(s: number) {
  return pole([s * 0.05, 0.37, 0.01], [s * 0.21, 0.355, 0.01], 0.034, 0.03);
}
