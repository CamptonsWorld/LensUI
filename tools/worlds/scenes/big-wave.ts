import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crab, dolphin, leaper } from "../animals";
import { burstOf, comes, leaning, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, shape, sphere, step, together, type Vec3 } from "../shapes";

const [WIDE, DEEP, LOW] = [2.45, 1.45, 0.92];
/** The middle of the tube, and how far the water is from it. */
const [TUBE_Y, TUBE_Z, TUBE] = [0.84, -0.2, 0.66];
/** How high the wave stands, from its shoulder on the right to where it has broken on the left. */
const tall = (x: number) => mix(0.16, 1, step(2.5, 0.5, x)) * mix(1, 0.72, step(-1.1, -2.4, x));
/** How far the lip has come round, as an angle: a quarter turn is straight up, 0 is straight ahead. */
const lipEnd = (x: number) => mix(2.5, -0.95, step(1.75, -1.15, x));

export function bigWave(): Scene {
  const scene = new Scene("big-wave", "Big wave", { rock: "#A98E78", grass: "#6CC25A", wall: "#F7D9A8", roof: "#FF7A45", wood: "#A87246", water: "#1E8FD0", light: "#FFE48E", pine: "#4BE3D2", cloth: "#F2486E", bloom: "#FFC63F", metal: "#8496B4", snow: "#F5FCFF" });
  scene.about = "A surfer in the tube of a breaking wave, a turtle in the wall of water, and music from a tiny beach.";
  scene.words = "surf surfer surfing surfboard ocean water dolphin turtle beach island palm coconut ukulele crab pelican jet ski photographer dog summer";
  scene.view = { yaw: 0.52, pitch: 0.2, distance: 18, target: [0, 0.42, 0] };
  scene.light = "day";
  scene.key = [0.5, 0.72, 0.55];
  scene.air.fall = [0.2, 0.9, 13];
  scene.sky = skyLike("look-aqua-swoosh", { stops: ["#FFC38A", "#FFD6A4", "#FFEBC8", "#FFF8E8"] });
  const kit = new Kit(scene, 4181);
  const [foam, sea, thin, black, sand, wood, yellow, red, orange] = [kit.mat("snow", { glow: 0.5, gain: 1.05 }), kit.mat("water", { glow: 0.22 }), kit.mat("thin", { surface: "pine", gain: 1.12, glow: 0.78 }), kit.mat("black"), kit.mat("sand", { glow: 0.3 }), kit.mat("wood"), kit.mat("bloom", { glow: 0.3 }), kit.mat("cloth", { glow: 0.3 }), kit.mat("roof", { glow: 0.35 })];
  const skin = kit.mat("skin", { surface: "wall", gain: 1.02, glow: 0.62 });
  const spray = kit.mat("spray", { surface: "snow", gain: 1.1, glow: 1, soft: true });

  // ── the wave: a hump of water with a tube cut out of it, and a lip that comes over ──
  const angle = (y: number, z: number) => Math.atan2(y - TUBE_Y, z - TUBE_Z);
  const hump = (x: number, z: number) => {
    const back = z - (TUBE_Z - 0.5);
    return 1.72 * tall(x) * Math.exp(-((back / (back < 0 ? 0.56 : 0.46)) ** 2));
  };
  const level = (x: number, z: number) => 0.035 * noise(x * 2.2, 1, z * 3) + 0.02 * noise(x * 6, 4, z * 6);
  /** How far a place is outside the block of sea, whose corners are a little round. */
  const edge = (x: number, z: number) => {
    const [u, v] = [Math.abs(x) - WIDE + 0.1, Math.abs(z) - DEEP + 0.1];
    return flat(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - 0.1;
  };
  const water = shape((x, y, z) => {
    const out = flat(y - TUBE_Y, z - TUBE_Z);
    const swell = (y - level(x, z) - hump(x, z)) * 0.42;
    const cut = Math.max(swell, TUBE - out);
    const a = angle(y, z);
    const thick = 0.05 + 0.22 * step(0, 1.7, a - lipEnd(x)) + 0.02 * noise(x * 5, y * 4, z * 4);
    const lip = tall(x) < 0.7 ? 9 : Math.max(out - TUBE - thick, TUBE - out, (lipEnd(x) + 0.1 * noise(x * 6, 3, 0) - a) * 0.6, (a - 2.7) * 0.6);
    const h = clamp(0.5 + (0.5 * (lip - cut)) / 0.09, 0, 1);
    const both = mix(lip, cut, h) - 0.09 * h * (1 - h);
    return Math.max(both, edge(x, z), -LOW - y) * 0.72;
  }, [0, 0.4, 0], 3.2);
  scene.add(water, (x, y, z, nx, ny, nz) => {
    const side = edge(x, z) > -0.02 && Math.abs(ny) < 0.6 && flat(nx, nz) > 0.7;
    if (side) {
      const floor = -0.72 + 0.09 * noise(x * 2.3, 1, z * 2.3) + 0.03 * Math.sin(x * 11);
      if (y < floor) return { mat: sand, tone: 0.85 + 0.12 * noise(x * 9, y * 9, z * 9) };
      const beam = fract((x * 0.9 + y * 0.55 - z * 0.4) / 0.7) < 0.26 ? 0.14 : 0;
      return { mat: sea, tone: 1.02 + 0.5 * clamp(y, -0.8, 0.4) + beam * clamp(1 + y, 0, 1) };
    }
    const out = flat(y - TUBE_Y, z - TUBE_Z);
    const a = angle(y, z);
    if (out < TUBE + 0.045 && y > 0.12 && x < 2.2) {
      const round = a < 0 ? a + Math.PI * 2 : a;
      const vein = noise(x * 7 + round * 1.4, 2, round * 0.8);
      if (a - lipEnd(x) < 0.2 + 0.1 * vein && a > lipEnd(x) - 0.2) return { mat: foam, tone: 1.05 };
      if (Math.abs(noise(x * 5 + round * 1.1, 6, round * 0.7)) < 0.05 && noise(x * 2, 9, round) > -0.2) return { mat: foam, tone: 1.2 };
      // The light comes through where the water is thin: high up and out in the lip.
      return { mat: y > 0.5 + 0.12 * vein ? thin : sea, tone: 0.98 + 0.34 * step(0.15, 1.5, y) + 0.24 * vein };
    }
    const lace = Math.abs(noise(x * 2.6 + 0.4 * noise(x * 6, 0, z * 6), 5, z * 4));
    if (y > 0.35) {
      const past = a - lipEnd(x);
      if (past < 0.32 + 0.22 * noise(x * 5, 7, z * 5)) return { mat: foam, tone: 1 };
      return { mat: lace < 0.05 ? foam : sea, tone: 0.8 + 0.22 * step(0.4, 1.7, y) + 0.14 * noise(x * 3, y * 7, 1) };
    }
    if (lace < 0.055 && x < 1.9) return { mat: foam, tone: 0.98 };
    return { mat: sea, tone: 0.92 + 0.2 * noise(x * 2, 1, z * 4) + (ny > 0.9 ? 0.05 : 0) };
  }, { shadow: true });

  // Foam that the wave carries up its wall, over the top and down again.
  const rolling = scene.part({ pivot: [0, TUBE_Y, TUBE_Z], axis: [1, 0, 0], turns: 5 });
  for (let i = 0; i < 74; i += 1) {
    const [x, from, long] = [mix(-1.5, 0.5, kit.rnd()), kit.rnd() * Math.PI * 2, kit.between(0.25, 0.7)];
    for (let k = 0; k < 9; k += 1) {
      const a = from + (k / 9) * long;
      scene.disc({ at: [x + 0.05 * Math.sin(k * 0.7 + i), TUBE_Y + Math.sin(a) * (TUBE - 0.02), TUBE_Z + Math.cos(a) * (TUBE - 0.02)], faces: [0, -Math.sin(a), -Math.cos(a)], r: 0.024, mat: k % 3 ? foam : thin, part: rolling, light: [0.9, 0.55, 0, 0] });
    }
  }
  // The end of the lip comes down as a curtain, and where it lands everything is white.
  for (let i = 0; i < 1300; i += 1) {
    const x = mix(-1.9, -0.25, kit.rnd() ** 0.8);
    const a = lipEnd(x) + kit.between(0, 0.3);
    scene.disc({ at: [x, Math.max(0.5, TUBE_Y + Math.sin(a) * (TUBE + 0.03)), TUBE_Z + Math.max(0.4, Math.cos(a)) * (TUBE + 0.05)], faces: [0, 0.2, 1], r: kit.between(0.015, 0.032), mat: i % 5 ? foam : sea, moves: DISC.fall, start: kit.rnd(), light: [0.9, 0.8, 0, 0] });
  }
  const landed = scene.part({ pivot: [-1.5, 0, 0.5] });
  const piles = Array.from({ length: 19 }, (_, i) => {
    const x = mix(-2.2, -0.42, i / 18);
    const r = mix(0.3, 0.1, step(-1.4, -0.4, x)) * kit.between(0.8, 1.15);
    return ellipsoid(x, r * 0.35, mix(0.62, 0.34, step(-1.2, -0.4, x)) + kit.between(-0.12, 0.12), r * 1.05, r * 0.85, r);
  });
  scene.add(melted(0.07, ...piles.filter((_, i) => i % 2 === 0)), (x, y, z) => ({ mat: foam, tone: 0.9 + 0.16 * noise(x * 7, y * 7, z * 7) }));
  scene.add(melted(0.07, ...piles.filter((_, i) => i % 2 === 1)), (x, y, z) => ({ mat: foam, tone: 0.98 + 0.16 * noise(x * 7, y * 7, z * 7) }), { part: landed });
  for (let i = 0; i < 190; i += 1) scene.disc({ at: [mix(-2.2, -0.6, kit.rnd()), kit.between(0.1, 0.4), kit.between(0.3, 0.85)], faces: [0, 0, 1], r: kit.between(0.014, 0.026), mat: spray, moves: DISC.steam, start: kit.rnd(), light: [1, 0.9, 0, 0] });
  const crash = scene.burst({ at: [-1.2, 0.2, 0.62], count: 230, mat: [foam, spray, thin], r: 0.036, speed: 2.1, gravity: 2.6, seconds: 1.8, spread: 0.75, wide: 0.55, way: [0, 1, 0.25] });

  // ── the surfer, one hand in the wall ──
  const [steep, S]: [number, Vec3] = [-2.3, [0.42, TUBE_Y + Math.sin(-2.3) * (TUBE - 0.02), TUBE_Z + Math.cos(-2.3) * (TUBE - 0.02)]];
  const surfer = scene.part({ pivot: S });
  scene.put(leaning(leaning(new Thing()
    .add(shape((x, y, z) => Math.max(flat(x / 0.36, z / (0.088 * (1 - 0.18 * (x / 0.36)))) - 1, 0) * 0.07 + Math.abs(y - 0.022 - 0.09 * Math.max(0, x - 0.16) ** 1.4) - 0.014, [0, 0.03, 0], 0.4), (x, _y, z) => ({ mat: Math.abs(z) < 0.018 ? red : Math.abs(x - 0.2) < 0.03 ? red : yellow, tone: 1.1 }))
    .add(together(capsule([-0.13, 0.05, 0], [-0.12, 0.16, 0.05], 0.03), capsule([-0.12, 0.16, 0.05], [-0.02, 0.23, 0], 0.036), capsule([0.12, 0.05, 0], [0.14, 0.17, 0.05], 0.03), capsule([0.14, 0.17, 0.05], [0.02, 0.23, 0], 0.036)), skin)
    .add(melted(0.03, ellipsoid(0, 0.24, 0, 0.072, 0.056, 0.062), capsule([-0.07, 0.2, 0.03], [-0.02, 0.23, 0], 0.045), capsule([0.08, 0.2, 0.03], [0.02, 0.23, 0], 0.045)), orange)
    .add(melted(0.02, capsule([0.01, 0.28, 0], [0.07, 0.39, 0.01], 0.056), capsule([0.1, 0.4, 0.02], [0.27, 0.39, 0.07], 0.022), capsule([0.05, 0.4, -0.01], [-0.1, 0.44, -0.13], 0.022), capsule([-0.1, 0.44, -0.13], [-0.17, 0.4, -0.24], 0.02)), skin)
    .add(sphere(0.12, 0.49, 0.02, 0.06), skin)
    .add(melted(0.02, sphere(0.105, 0.52, 0.005, 0.058), capsule([0.07, 0.5, -0.01], [-0.02, 0.47, -0.04], 0.03)), kit.mat("hair", { surface: "light", gain: 0.85, glow: 0.3 }))
    .add(together(sphere(0.155, 0.505, 0.062, 0.012), sphere(0.112, 0.5, 0.074, 0.012)), black, { shadow: false }), [1, 0, 0], 0.42), [0, 0, 1], 0.1), S, { size: 1.12, part: surfer });
  for (let k = 0; k < 90; k += 1) {
    const back = kit.rnd() ** 0.8;
    const a = steep - 0.16 * back + kit.between(-0.05, 0.05) * (0.5 + 2 * back);
    scene.disc({ at: [S[0] - 0.25 - 0.95 * back, TUBE_Y + Math.sin(a) * (TUBE - 0.03), TUBE_Z + Math.cos(a) * (TUBE - 0.03)], faces: [0, -Math.sin(a), -Math.cos(a)], r: kit.between(0.018, 0.034), mat: foam, part: surfer, light: [0.9, 0.7, 0, 0] });
  }
  const carve = scene.burst({ at: [S[0] + 0.55, S[1] + 0.34, S[2]], count: 70, mat: [foam, spray], r: 0.034, speed: 1.5, gravity: 2, seconds: 1.3, spread: 0.5, wide: 0.07, way: [-0.5, 1, 0.5] });

  // ── a turtle that swims in the wall ──
  const T = 2.75;
  const turtle = scene.part({ pivot: [0, 0, 0] });
  const [tx, ty, tz] = [1.02, TUBE_Y + Math.sin(T) * (TUBE + 0.005), TUBE_Z + Math.cos(T) * (TUBE + 0.005)];
  const inWall = (u: number, v: number): Vec3 => [tx + u, ty + v, TUBE_Z - Math.sqrt(Math.max(0.01, (TUBE - 0.04) ** 2 - (ty + v - TUBE_Y) ** 2))];
  const shade = kit.mat("shade", { surface: "pine", gain: 0.55, glow: 0.3 });
  for (let u = -0.3; u < 0.34; u += 0.026)
    for (let v = -0.26; v < 0.26; v += 0.026) {
      const shell = flat(u / 0.19, v / 0.14) < 1;
      const head = flat((u - 0.255) / 0.065, v / 0.052) < 1;
      const fin = Math.abs(u - 0.1 + Math.abs(v) * 0.7) < 0.055 && Math.abs(v) > 0.07 && Math.abs(v) < 0.26;
      const tail = Math.abs(u + 0.16 + Math.abs(v) * 0.4) < 0.036 && Math.abs(v) > 0.05 && Math.abs(v) < 0.16;
      if (shell || head || fin || tail) scene.disc({ at: inWall(u, v), faces: [0, 0.2, 1], r: 0.021, mat: shell && (Math.abs(fract(u / 0.1 + 0.5) - 0.5) > 0.38 || Math.abs(fract(v / 0.09 + 0.5) - 0.5) > 0.4) ? thin : shade, tone: shell ? 1.1 : 0.85, part: turtle, light: [0.9, 0.6, 0, 0] });
    }

  // ── out on the shoulder: a dolphin, and somebody with a fin ──
  const leap = leaper(scene, dolphin(kit, "metal"), [1.72, 0.46, -0.62], 0.6, { yaw: Math.PI / 2, size: 1.4 });
  const landing = scene.burst({ at: [2.05, 0.35, -0.62], count: 50, mat: [foam, spray], r: 0.034, speed: 1.2, gravity: 2.2, seconds: 1.2, spread: 0.6, wide: 0.08, way: [0, 1, 0] });
  const F: Vec3 = [0.42, 0, 1.04];
  const paddler = scene.part({ pivot: F, shown: [0, 0.46, 0], beats: 4, move: [0, 0.02, 0], near: { reach: 0.36, at: [F[0], 0.08, F[2]], move: [0, 0.17, 0], stays: 0.8 } });
  const strapped = scene.part({ pivot: F, beats: 4, move: [0, 0.02, 0] });
  const patch = (x: number, y: number, z: number) => (y < 0.16 || (Math.abs(x) < 0.03 && z > 0.2) ? foam : wood);
  scene.put(new Thing()
    .add(melted(0.04, ellipsoid(0, 0.18, 0, 0.1, 0.1, 0.19), capsule([0, 0.22, 0.13], [0, 0.32, 0.19], 0.06), sphere(0, 0.36, 0.21, 0.085), ellipsoid(0, 0.335, 0.29, 0.042, 0.036, 0.055)), (x, y, z) => ({ mat: z > 0.27 ? foam : patch(x, y, z), tone: 1.1 }))
    .add(together(ellipsoid(-0.085, 0.36, 0.2, 0.022, 0.07, 0.042), ellipsoid(0.085, 0.36, 0.2, 0.022, 0.07, 0.042)), { mat: wood, tone: 0.62 })
    .add(capsule([0, 0.24, -0.17], [0, 0.4, -0.26], 0.024), { mat: wood, tone: 1.1 })
    .add(together(capsule([-0.075, 0.12, 0.14], [-0.09, 0.1, 0.27], 0.03), capsule([0.075, 0.12, 0.14], [0.09, 0.1, 0.27], 0.03)), foam)
    .add(together(sphere(0, 0.352, 0.342, 0.019), sphere(-0.036, 0.392, 0.283, 0.013), sphere(0.036, 0.392, 0.283, 0.013)), black, { shadow: false })
    .add(shape((x, y, z) => Math.max(Math.abs(z + 0.02) - 0.03, Math.abs(flat(x, y - 0.18) - 0.108) - 0.01) * 0.8, [0, 0.18, -0.02], 0.14), red), [F[0], -0.62, F[2]], { yaw: 0.95, size: 1.3, part: paddler });
  const [ahead, aside] = [Math.sin(0.95), Math.cos(0.95)];
  scene.add(shape((x, y, z) => {
    const [u, v] = [(x - F[0]) * ahead + (z - F[2]) * aside + 0.02, (y - F[1] + 0.25) / 0.44];
    return Math.max(Math.abs((x - F[0]) * aside - (z - F[2]) * ahead) - 0.02, -v * 0.44, (v - 1) * 0.44, u - 0.15 + 0.12 * v * v, -0.13 + 0.26 * v - u) * 0.75;
  }, [F[0], -0.02, F[2]], 0.3), { mat: kit.mat("metal"), tone: 0.95 }, { part: strapped });
  const shake = scene.burst({ at: [F[0], 0.05, F[2]], count: 44, mat: [spray, foam], r: 0.027, speed: 0.9, gravity: 2, seconds: 1.1, spread: 0.9, wide: 0.12, way: [0, 1, 0] });

  // ── a photographer on a jet ski ──
  const J: Vec3 = [1.72, 0.03, 0.98];
  const jet = scene.part({ pivot: J, beats: 3, move: [0, 0.02, 0] });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.06, 0.02, 0.1, 0.07, 0.3), box(0, 0.12, -0.08, 0.055, 0.045, 0.15, 0.03), capsule([0, 0.12, 0.12], [0, 0.22, 0.06], 0.035)), (_x, y) => ({ mat: y > 0.15 ? black : y > 0.085 ? red : foam, tone: 1.02 }))
    .add(capsule([-0.09, 0.235, 0.05], [0.09, 0.235, 0.05], 0.014), black)
    .with(person(kit, { coat: "bloom", legs: "dark", skin, hat: "cap", hatMat: "roof", sits: true }), [0, 0.1, -0.08])
    .add(together(box(0, 0.35, 0.03, 0.045, 0.032, 0.025, 0.008), capsule([0, 0.35, 0.05], [0, 0.35, 0.1], 0.024)), black), J, { yaw: -1.35, size: 1.12, part: jet });
  const flash = burstOf(scene, { speed: 0.4, gravity: 0, seconds: 0.7 }, Array.from({ length: 34 }, (_, i) => {
    const a = (i / 34) * Math.PI * 2;
    const r = i % 2 ? 0.04 : 0.1;
    return { at: [J[0] - 0.14, J[1] + 0.44, J[2] + 0.04] as Vec3, faces: [Math.cos(a) * r, Math.sin(a) * r, 0.05] as Vec3, r: 0.034, mat: kit.mat("glow"), light: [1, 1, 0, 0] as [number, number, number, number] };
  }));

  // ── a tiny beach, with a palm, a hut for boards and somebody who plays ──
  const B: [number, number] = [-1.72, 1.02];
  const beach = (x: number, z: number) => 0.2 * Math.sqrt(Math.max(0, 1 - ((x - B[0]) / 0.72) ** 2 - ((z - B[1]) / 0.44) ** 2));
  scene.add(shape((x, y, z) => Math.max(y - beach(x, z) + 0.01, flat((x - B[0]) / 0.72, (z - B[1]) / 0.44) * 0.44 - 0.44, -0.05 - y, z - DEEP) * 0.7, [B[0], 0.05, B[1]], 0.8), (x, y, z) => ({ mat: y < 0.045 ? foam : sand, tone: 0.98 + 0.1 * noise(x * 8, 1, z * 8) }));
  scene.put(kit.palm(1.15, { lean: 0.22, fronds: 8, nuts: true }), [-2.1, 0.12, 0.9], { yaw: 0.4 });
  const boards: [number, number, number][] = [[-1.34, 0.84, red], [-1.21, 0.88, thin], [-1.08, 0.93, yellow]];
  for (const [x, z, mat] of boards) scene.add(shape((px, py, pz) => Math.max(flat((px - x) / 0.055, (py - 0.36) / 0.3) * 0.055 - 0.055, Math.abs(pz - z + 0.16 * (py - 0.1)) - 0.014) * 0.85, [x, 0.36, z - 0.03], 0.34), (px, py) => ({ mat: Math.abs(px - x) < 0.012 || Math.abs(py - 0.46) < 0.018 ? foam : mat, tone: 1 }));
  const U: Vec3 = [-1.62, 0.18, 1.14];
  scene.put(person(kit, { coat: "white", legs: "roof", skin, hat: "straw", hatMat: "brass", sits: true }), U, { yaw: 0.6, size: 1.25, looks: 0.4 });
  const strum = scene.part({ pivot: [U[0], U[1] + 0.17, U[2]], axis: [0.56, 0, 0.83] });
  scene.watches(strum, U, 0.6, 0.4);
  const uke = (u: number, v: number, out: number): Vec3 => [U[0] + 0.825 * u + 0.565 * out, U[1] + 0.17 + v, U[2] - 0.565 * u + 0.825 * out];
  scene.add(melted(0.012, sphere(...uke(-0.06, -0.01, 0.11), 0.05), sphere(...uke(0, 0.012, 0.11), 0.038)), { mat: wood, tone: 1.35 }, { part: strum });
  scene.add(capsule(uke(0.03, 0.02, 0.11), uke(0.17, 0.06, 0.1), 0.013), { mat: wood, tone: 0.8 }, { part: strum });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const song = burstOf(scene, { speed: 0.02, gravity: -0.4, seconds: 2.6 }, [[-0.12, 0.62, 0], [0.16, 0.78, 0.35], [-0.02, 0.98, 0.7]].flatMap(([dx, up, start], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [U[0] + dx + i * 0.045, U[1] + up - j * 0.045, U[2] + 0.05] as Vec3, faces: [0.4, 0.1, 1] as Vec3, r: 0.031, mat: [red, black, orange][k], start }] : [])))));
  const N: Vec3 = [-2.1, 1.02, 1.12];
  const nut = scene.part({ pivot: N });
  scene.add(sphere(...N, 0.066), { mat: wood, tone: 0.75 }, { part: nut });

  // ── a crab with a board of its own ──
  const C: Vec3 = [-1.16, 0.09, 1.2];
  const crabby = scene.part({ pivot: C, near: { reach: 0.3, move: [-0.13, 0.01, 0.02], stays: 0.6 } });
  scene.put(crab(kit, "roof").add(shape((x, y, z) => Math.max(flat(x / 0.19, (z - 0.09) / 0.05) * 0.05 - 0.05, Math.abs(y - 0.2) - 0.012) * 0.85, [0, 0.2, 0.09], 0.2), (x) => (Math.abs(x) < 0.03 ? red : foam)), C, { yaw: 0.2, size: 0.95, part: crabby });

  // ── a pelican on a buoy ──
  const P: Vec3 = [-0.5, 0, 1.14];
  scene.add(together(cylinder(P[0], 0.03, P[2], 0.13, 0.06, 0.03), cone(P[0], 0.18, P[2], 0.09, 0.035, 0.12)), (_x, y) => ({ mat: y > 0.13 && y < 0.2 ? foam : red, tone: 1 }));
  const pelican = scene.part({ pivot: [P[0], 0.3, P[2]] });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.09, 0, 0.07, 0.07, 0.11), capsule([0, 0.11, 0.07], [0, 0.23, 0.08], 0.026), sphere(0, 0.25, 0.09, 0.04), ellipsoid(0, 0.09, -0.13, 0.035, 0.02, 0.05)), foam)
    .add(together(ellipsoid(-0.066, 0.1, -0.02, 0.018, 0.05, 0.1), ellipsoid(0.066, 0.1, -0.02, 0.018, 0.05, 0.1)), kit.mat("metal"))
    .add(together(capsule([0, 0.25, 0.12], [0, 0.17, 0.24], 0.014), ellipsoid(0, 0.18, 0.17, 0.016, 0.042, 0.055)), { mat: yellow, tone: 1.05 })
    .add(together(sphere(-0.034, 0.262, 0.105, 0.012), sphere(0.034, 0.262, 0.105, 0.012)), black, { shadow: false }), [P[0], 0.3, P[2]], { yaw: 0.9, size: 1.2, part: pelican, looks: 0.9 });
  const plunge = scene.burst({ at: [P[0] + 0.4, 0.04, P[2] + 0.08], count: 46, mat: [spray, foam], r: 0.03, speed: 1.2, gravity: 2.2, seconds: 1.1, spread: 0.5, wide: 0.05, way: [0, 1, 0] });

  // ── below: a school of fish along the cut ──
  const scared = { reach: 0.8, at: [-0.2, -0.4, DEEP] as Vec3, stays: 0.8 };
  const schools = [scene.part({ beats: 2, move: [0.05, 0, 0], near: { ...scared, move: [0.36, 0.05, 0] } }), scene.part({ beats: 3, move: [-0.05, 0.01, 0], near: { ...scared, move: [-0.36, -0.04, 0] } })];
  // One of them isn't afraid.
  comes(scene, kit.fish(0.27, "brass", "roof", { stripes: "white", deep: 0.36 }), [1.35, -0.34, DEEP + 0.04], { yaw: -Math.PI / 2, rocks: 0.12, bobs: 0.02, from: [-2.1, -0.52, DEEP + 0.04], to: [2.2, -0.1, DEEP + 0.04], speed: 1.25, strolls: 11 });
  for (let i = 0; i < 9; i += 1) scene.put(kit.fish(kit.between(0.13, 0.19), i % 2 ? "bloom" : "roof", "white"), [-0.75 + (i % 5) * 0.27 + kit.between(-0.05, 0.05), -0.42 + 0.17 * (i % 3) - 0.05 * (i % 2), DEEP + 0.02], { yaw: i % 2 ? Math.PI / 2 : -Math.PI / 2, part: schools[i % 2] });
  for (const [x, h, mat] of [[-2.1, 0.3, red], [-1.9, 0.2, orange], [1.35, 0.26, red], [1.55, 0.34, yellow], [1.72, 0.2, orange], [0.6, 0.18, thin]] as [number, number, number][]) scene.add(melted(0.03, ...[-0.35, 0.05, 0.4].map((lean) => capsule([x, -0.8, DEEP], [x + lean * h, -0.8 + h, DEEP + 0.01], 0.03))), { mat, tone: 0.9 }, { shadow: false });

  // ── what a person can touch ──
  scene.spot("Find out whose fin that is", [F[0], 0.08, F[2]], 0.26, act.go(paddler, 3.6, { move: [0, 0.44, 0] }), act.go(strapped, 3.6, { move: [0, 0.4, 0] }), act.burst(shake, 0.25), act.burst(shake, 2.6));
  scene.spot("Take a picture of the surfer", [J[0] - 0.05, 0.3, J[2]], 0.3, act.swing(jet, 1.4, { turn: 0.12 }), act.burst(flash, 0.35), act.burst(flash, 1.25));
  scene.spot("Send the pelican fishing", [P[0], 0.42, P[2]], 0.22, act.go(pelican, 2.6, { move: [0.42, -0.5, 0.08], turn: 0 }), act.hop(pelican, 1.0, 0.5), act.burst(plunge, 0.92), act.hop(pelican, 1.0, 0.3, { after: 1.62 }));
  scene.spot("Shake a coconut off the palm", [N[0], N[1], N[2]], 0.24, act.go(nut, 2.8, { move: [-0.02, -0.82, 0.16], turn: 3 }), act.hop(nut, 0.5, 0.12, { after: 1.02 }));
  scene.spot("Play the ukulele", [U[0], U[1] + 0.22, U[2] + 0.05], 0.22, act.swing(strum, 2.6, { turn: 0.16 }), act.burst(song), act.burst(song, 1.3));
  scene.spot("Let the crab carry its board", C, 0.17, act.go(crabby, 3.4, { move: [-0.42, 0.03, 0.05] }), ...[0, 0.32, 0.64, 2.1, 2.42, 2.74].map((after) => act.hop(crabby, 0.3, 0.04, { after })));
  scene.spot("Carve along the wave", [S[0], S[1] + 0.3, S[2] + 0.12], 0.34, act.go(surfer, 3.4, { move: [0.62, 0.26, -0.12] }), act.swing(surfer, 1.7, { turn: 0.22 }), act.burst(carve, 0.95));
  scene.spot("Race the turtle in the wave", [tx, ty, tz], 0.27, act.go(turtle, 4.2, { move: [-0.72, 0.02, 0] }));
  scene.spot("Let the dolphin jump", [1.72, 0.62, -0.62], 0.36, act.spin(leap, 1.7, 1), act.burst(landing, 0.25), act.burst(landing, 1.2));
  scene.spot("Scatter the fish", [-0.2, -0.4, DEEP], 0.42, act.go(schools[0], 2.6, { move: [0.7, 0.06, 0] }), act.go(schools[1], 2.6, { move: [-0.7, -0.06, 0] }));
  scene.spot("Bring the wave crashing down", [-1.2, 0.7, 0.4], 0.62, act.hop(landed, 1.3, 0.34), act.burst(crash), act.burst(crash, 0.4));
  return scene;
}
