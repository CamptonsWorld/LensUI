import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { lengthOf, onRound } from "../../../src/studio/backdrop/engine/world-follow";
import { burstOf, cloud, lightning, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** Its way between the peaks while nobody points. */
const ROUND: Vec3[] = [[-2.9, 2.3, 0.35], [-2.1, 2.95, 0.1], [-1.0, 2.55, 0.25], [-0.1, 1.75, 0.3], [0.9, 1.45, 0.25], [1.9, 1.95, 0.35], [2.9, 2.75, 0.1], [2.5, 3.3, -0.3], [1.3, 3.0, -0.35], [0.3, 3.35, 0.1], [-0.9, 3.45, 0.25], [-1.7, 2.35, 0.45], [-1.3, 1.45, 0.4], [-2.4, 1.35, 0.4]];
/** How far apart the pieces of its body are, and how many there are. */
const [GAP, PIECES] = [0.3, 15];

export function skyDragon(): Scene {
  const scene = new Scene("sky-dragon", "Sky dragon", { rock: "#8C84A6", grass: "#5FA86C", wall: "#F6E3C8", roof: "#3C6E8F", wood: "#8E5648", water: "#7FD3EA", light: "#FFC94D", pine: "#2F7468", cloth: "#E5484D", bloom: "#F79BB4", metal: "#17A398", snow: "#FFF6F0" });
  scene.about = "A long dragon winds between the peaks, and flies after your pointer as if it were a pearl.";
  scene.words = "dragon chinese japan japanese eastern lung myth legend mountains clouds pagoda temple bell pearl fire lightning cranes monk lantern fly follow";
  scene.view = { yaw: 0.16, pitch: 0.14, distance: 19, target: [0, 1.7, 0] };
  scene.light = "dusk";
  scene.key = [-0.5, 0.62, 0.66];
  scene.lampColour = "#FFDC96";
  scene.air = { ...scene.air, fall: [0.12, 1.7, 9] };
  scene.sky = skyLike("soft-peach-mist", { stops: ["#5B4E9C", "#A76DB0", "#F08E9C", "#FFC29A", "#FFEBC8"], brightness: 1 });
  const kit = new Kit(scene, 1627);
  const [white, black, wood, stone, brass, red, leaf] = (["white", "black", "wood", "stone", "brass", "cloth", "leaf"] as const).map((name) => kit.mat(name));
  const mist = kit.mat("cloud", { surface: "snow", gain: 1.12, glow: 0.42, grain: 0.05, soft: true });
  const jade = kit.mat("jade", { surface: "metal", gain: 1.16, glow: 0.1, grain: 0.05 });
  const gold = kit.mat("scales", { surface: "light", gain: 1.04, glow: 0.12, grain: 0.05 });
  const shines = kit.mat("eyes", { surface: "light", gain: 1.2, glow: 0.7, grain: 0 });
  const mane = kit.mat("mane", { surface: "cloth", gain: 1.08, glow: 0.16, grain: 0.06 });
  const tiles = kit.mat("tiles", { surface: "roof", gain: 1.1, grain: 0.06 });
  const paper = kit.mat("paper", { surface: "wall", gain: 1.1, grain: 0.04 });
  const lit = kit.mat("lit2");
  const peak = kit.mat("peak", { surface: "rock", gain: 1.02, grain: 0.1 });

  // ── pillars of rock that stand in the clouds, with pines on top ──
  interface Peak { x: number; z: number; r: number; top: number; seed: number }
  const PEAKS: Peak[] = [
    { x: -2.55, z: -1.15, r: 0.52, top: 1.85, seed: 1 },
    { x: -0.85, z: -1.5, r: 0.46, top: 1.85, seed: 2 },
    { x: 0.95, z: -1.5, r: 0.66, top: 1.3, seed: 3 },
    { x: 2.65, z: -1.1, r: 0.5, top: 1.95, seed: 4 },
    { x: -1.75, z: 1.05, r: 0.42, top: 0.78, seed: 5 },
    { x: 1.85, z: 1.05, r: 0.46, top: 0.86, seed: 6 },
    { x: -3.3, z: 0.25, r: 0.34, top: 1.0, seed: 7 },
    { x: 3.35, z: 0.3, r: 0.36, top: 1.12, seed: 8 },
    { x: 0.15, z: 1.2, r: 0.28, top: 0.32, seed: 9 },
  ];
  for (const { x, z, r, top, seed } of PEAKS) {
    const low = -0.75;
    const body = uneven(shape((X, y, Z) => {
      const waist = r * (1 - 0.16 * Math.sin(clamp((y - low) / (top - low), 0, 1) * 3.1) + 0.1 * Math.sin(y * 3.3 + seed));
      return Math.max(flat(X - x, Z - z) - waist, y - top, low - y) * 0.8;
    }, [x, (top + low) / 2, z], (top - low) / 2 + r * 0.6), 0.1, 3.4, seed * 4);
    scene.add(body, (X, y, Z, _nx, ny) => {
      if (y < -0.42) return null;
      const a = Math.atan2(Z - z, X - x);
      if (ny > 0.55 + 0.25 * noise(X * 4, y * 4, Z * 4) || (y > top - 0.12 - 0.1 * noise(a * 3, 1, seed) && ny > -0.2)) return { mat: leaf, tone: 0.98 + 0.14 * noise(X * 7, 1, Z * 7) };
      return { mat: peak, tone: (0.9 + 0.22 * noise(a * 4 + seed, y * 0.8, 1) + (fract(y / 0.34 + 0.1 * noise(a * 2, y, seed)) < 0.14 ? -0.2 : 0)) * mix(0.72, 1.08, clamp((y + 0.4) / 1.4, 0, 1)) };
    });
  }
  const twigs = scene.part({ pivot: [-2.75, 1.85, -1.1], axis: [0, 0, 1], swing: 0.02, beats: 3 });
  const crooked = (x: number, y: number, z: number, h: number, lean: number, part?: number) => {
    const o = part === undefined ? {} : { part };
    const tip: Vec3 = [x + lean, y + h, z];
    scene.add(melted(0.03, pole([x, y - 0.06, z], [x + lean * 0.2, y + h * 0.5, z], 0.05, 0.036), pole([x + lean * 0.2, y + h * 0.5, z], tip, 0.036, 0.022)), wood, o);
    for (const [dx, dy, w] of [[lean, 0, 0.27], [lean * 0.2 - 0.16, -0.18, 0.21], [lean + 0.17, -0.13, 0.2]]) scene.add(uneven(ellipsoid(x + dx, y + h + dy, z, w, 0.085, w * 0.8), 0.03, 5, x * 9 + dx), (_x, _y, _z, _nx, ny) => ({ mat: kit.mat("pine"), tone: 0.95 + 0.3 * ny }), o);
  };
  crooked(-2.8, 1.85, -1.1, 0.62, -0.18, twigs);
  crooked(-3.35, 1.0, 0.25, 0.44, 0.14);
  crooked(3.4, 1.12, 0.3, 0.5, -0.16);
  crooked(0.12, 0.32, 1.2, 0.34, 0.1);
  crooked(1.42, 1.3, -1.35, 0.5, 0.14);

  // ── a pagoda, three roofs high ──
  const [px, py, pz] = [0.86, 1.3, -1.5];
  scene.add(box(px, py + 0.02, pz, 0.46, 0.05, 0.4), { mat: stone, tone: 1.05 });
  for (let k = 0; k < 3; k++) {
    const [w, y] = [0.33 - k * 0.075, py + 0.07 + k * 0.46];
    scene.add(box(px, y + 0.15, pz, w, 0.16, w * 0.85), (x, Y, z, nx, _ny, nz) => {
      const u = Math.abs(nz) > 0.5 ? x - px : z - pz;
      if (Math.abs(nx) < 0.5 && Math.abs(nz) < 0.5) return red;
      if (Y < y + 0.045 || Y > y + 0.27 || Math.abs(Math.abs(u) - w) < 0.035 || Math.abs(u) > w - 0.03) return red;
      return Math.abs(u) < w * 0.32 || Math.abs(Math.abs(u) - w * 0.68) < w * 0.16 ? { mat: fract((Y - y) / 0.075) < 0.22 || Math.abs(fract(u / 0.075) - 0.5) > 0.4 ? wood : lit, tone: 1 } : { mat: paper, tone: 1 };
    });
    const W = w + 0.23;
    // Its corners lift.
    scene.add(shape((x, Y, z) => {
      const [a, b] = [Math.abs(x - px), Math.abs(z - pz) * 1.12];
      const out = Math.max(a, b);
      const lifts = 0.34 * Math.max(0, (Math.min(a, b) / W - 0.55)) ** 1.4;
      return Math.max(out - W, Math.abs(Y - y - 0.46 + out * 0.46 - lifts) - 0.032) * 0.68;
    }, [px, y + 0.34, pz], W * 1.35), (x, _y, z, _nx, ny) => ({ mat: tiles, tone: ny < 0 ? 0.6 : fract((Math.abs(x - px) > Math.abs(z - pz) ? z : x) / 0.07) < 0.3 ? 0.78 : 1.1 }));
  }
  scene.add(together(pole([px, py + 1.4, pz], [px, py + 1.78, pz], 0.022, 0.012), sphere(px, py + 1.5, pz, 0.045), sphere(px, py + 1.6, pz, 0.034), sphere(px, py + 1.68, pz, 0.026)), gold);
  scene.lamp([px, py + 0.3, pz + 0.5], { reach: 1, power: 0.9, group: 1, halo: 0.3 });
  scene.lamp([px, py + 1.0, pz + 0.4], { reach: 0.8, power: 0.5, group: 1 });

  // ── a bell under a roof ──
  const [bx, by, bz] = [2.62, 1.95, -1.05];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) scene.add(pole([bx + a * 0.25, by - 0.05, bz + b * 0.2], [bx + a * 0.22, by + 0.62, bz + b * 0.17], 0.026), red);
  scene.add(shape((x, y, z) => { const [a, b] = [Math.abs(x - bx), Math.abs(z - bz) * 1.1]; const out = Math.max(a, b); return Math.max(out - 0.44, Math.abs(y - by - 0.86 + out * 0.52 - 0.3 * Math.max(0, Math.min(a, b) / 0.44 - 0.55) ** 1.4) - 0.032) * 0.68; }, [bx, by + 0.74, bz], 0.6), (x, _y, z, _nx, ny) => ({ mat: tiles, tone: ny < 0 ? 0.6 : fract((Math.abs(x - bx) > Math.abs(z - bz) ? z : x) / 0.07) < 0.3 ? 0.78 : 1.1 }));
  const bell = scene.part({ pivot: [bx, by + 0.6, bz], axis: [0, 0, 1], swing: 0.03, beats: 3 });
  scene.add(shape((x, y, z) => { const d = flat(x - bx, z - bz); return Math.max(d - 0.13 - 0.03 * clamp((by + 0.28 - y) / 0.06, 0, 1), y - by - 0.52, by + 0.2 - y, -(Math.max(d - 0.11, y - by - 0.45))); }, [bx, by + 0.36, bz], 0.24), (_x, y) => ({ mat: brass, tone: Math.abs(y - by - 0.41) < 0.014 || y < by + 0.24 ? 1.3 : 0.98 }), { part: bell });
  scene.add(pole([bx, by + 0.5, bz], [bx, by + 0.62, bz], 0.02), black, { part: bell });
  const rings = scene.burst({ at: [bx, by + 0.36, bz + 0.15], count: 40, mat: [gold, white], r: 0.03, speed: 1.1, gravity: 0, seconds: 1.4, ball: true, wide: 0.05 });

  // ── a rope bridge, and somebody on the way ──
  const [from, to]: [Vec3, Vec3] = [[-2.18, 1.87, -1.05], [-1.2, 1.87, -1.35]];
  const at = (u: number): Vec3 => [mix(from[0], to[0], u), from[1] - 0.17 * Math.sin(Math.PI * u), mix(from[2], to[2], u)];
  for (let i = 0; i < 12; i++) { const c = at((i + 0.5) / 12); scene.add(box(c[0], c[1], c[2], 0.034, 0.016, 0.13), { mat: wood, tone: i % 2 ? 1 : 1.15 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const [a, b] = [at(i / 10), at((i + 1) / 10)]; scene.add(pole([a[0], a[1] + 0.2, a[2] + s * 0.13], [b[0], b[1] + 0.2, b[2] + s * 0.13], 0.013), { mat: wood, tone: 1.2 }, { shadow: false }); if (i % 2) scene.add(pole([a[0], a[1], a[2] + s * 0.13], [a[0], a[1] + 0.2, a[2] + s * 0.13], 0.011), wood, { shadow: false }); }
  const HIKER: Vec3 = [-2.4, 1.86, -0.92];
  const hiker = scene.part({ pivot: HIKER });
  scene.put(person(kit, { coat: red, legs: "dark", hat: "straw", hatMat: gold }), HIKER, { yaw: 0.9, size: 0.95, part: hiker });

  // ── a monk who has practised for a long time ──
  const MONK: Vec3 = [-1.75, 0.8, 1.02];
  const monk = scene.part({ pivot: MONK });
  scene.add(melted(0.05, ellipsoid(MONK[0], MONK[1] + 0.07, MONK[2], 0.17, 0.07, 0.13), ellipsoid(MONK[0], MONK[1] + 0.2, MONK[2] - 0.01, 0.1, 0.13, 0.08)), (x, y, z) => ({ mat: x - MONK[0] + (y - MONK[1]) * 0.9 > 0.13 && z > MONK[2] - 0.05 ? red : gold, tone: 0.98 }), { part: monk });
  scene.add(sphere(MONK[0], MONK[1] + 0.4, MONK[2] + 0.01, 0.085), { mat: kit.mat("skin", { surface: "wood", gain: 1.6, glow: 0.3, grain: 0.03 }), tone: 1 }, { part: monk });
  for (const s of [-1, 1]) scene.disc({ at: [MONK[0] + s * 0.032, MONK[1] + 0.405, MONK[2] + 0.095], faces: [0, 0, 1], r: 0.013, mat: black, moves: DISC.part + monk, light: [1, 1, 0, 0] });

  // ── a nest with a young one in it ──
  const NEST: Vec3 = [1.85, 0.88, 1.03];
  scene.add(shape((x, y, z) => (flat(flat(x - NEST[0], z - NEST[2]) - 0.21, y - NEST[1] - 0.05) - 0.075 + 0.018 * Math.sin(Math.atan2(z - NEST[2], x - NEST[0]) * 17 + y * 60)) * 0.7, [NEST[0], NEST[1] + 0.05, NEST[2]], 0.32), (x, y) => ({ mat: wood, tone: 1.05 + 0.3 * noise(x * 26, y * 30, 1) }));
  scene.add(ellipsoid(NEST[0] - 0.13, NEST[1] + 0.13, NEST[2] - 0.04, 0.075, 0.1, 0.075), (x, y, z) => ({ mat: noise(x * 16, y * 16, z * 16) > 0.12 ? jade : white, tone: 1.05 }));
  const young = scene.part({ pivot: [NEST[0] + 0.05, NEST[1], NEST[2]], shown: [0, 0.22, 0], axis: [0, 0, 1], swing: 0.05, beats: 5 });
  const little = new Thing()
    .add(melted(0.04, pole([0, -0.1, 0], [0, 0.16, 0], 0.062, 0.056), ellipsoid(0, 0.23, 0.02, 0.09, 0.08, 0.085), ellipsoid(0, 0.205, 0.1, 0.055, 0.042, 0.065)), (x, y, z) => ({ mat: z > 0.02 && y < 0.17 && Math.abs(x) < 0.036 ? gold : jade, tone: 1 }))
    .add(together(...[-1, 1].map((s) => pole([s * 0.04, 0.28, -0.01], [s * 0.075, 0.38, -0.05], 0.018, 0.01))), gold)
    .add(together(ellipsoid(0, 0.3, -0.06, 0.03, 0.06, 0.04), ellipsoid(0, 0.18, -0.075, 0.024, 0.06, 0.03)), mane);
  for (const s of [-1, 1]) for (const [dy, m, r] of [[0, white, 0.028], [-0.003, black, 0.015]] as const) little.disc({ at: [s * 0.05, 0.25 + dy, 0.092 + (m === black ? 0.012 : 0)], faces: [s * 0.25, 0.1, 1], r, mat: m, light: [1, 1, 0, 0] });
  scene.put(little, [NEST[0] + 0.06, NEST[1] - 0.05, NEST[2]], { yaw: -0.2, size: 1.15, part: young });

  // ── water that falls into the clouds ──
  for (let i = 0; i < 330; i++) scene.disc({ at: [2.42 + kit.between(-0.1, 0.1), 1.72 + kit.between(-0.03, 0.02), -0.6 + kit.between(-0.02, 0.05)], faces: [0, 0.2, 1], r: kit.between(0.024, 0.042), mat: kit.mat(i % 3 ? "splash" : "foam"), moves: DISC.fall, start: kit.rnd(), light: [1, 0.8, 0.1, 0] });

  // ── a sea of clouds ──
  for (const [x, y, z, w, s] of [[-2.9, -0.35, 1.0, 1.9, 1], [-1.3, -0.4, 1.75, 2.0, 2], [0.5, -0.42, 1.95, 2.1, 3], [2.3, -0.38, 1.65, 2.0, 4], [3.4, -0.3, 0.6, 1.6, 5], [-3.6, -0.2, -0.3, 1.5, 6], [-1.9, -0.28, -0.3, 1.9, 7], [0.0, -0.3, 0.2, 2.2, 8], [2.0, -0.28, -0.2, 2.0, 9], [-2.6, -0.1, -1.9, 1.9, 10], [-0.6, -0.08, -2.2, 2.0, 11], [1.6, -0.08, -2.2, 2.1, 12], [3.3, -0.1, -1.7, 1.6, 13]]) {
    // Only their tops: nobody sees what is below.
    const top = new Thing();
    for (const { shape: puffs } of cloud(kit, w, s).solids) top.add(puffs, (_x, Y, _z, _nx, ny) => (ny < -0.15 || Y < 0.02 ? null : { mat: mist, tone: 0.8 + 0.22 * ny + 0.12 * clamp(Y / (w * 0.3), 0, 1) }), { shadow: false });
    scene.put(top, [x, y - 0.12, z], { yaw: 0.1 * ((s % 3) - 1) });
  }
  for (const [x, y, z, w, move, b] of [[-3.0, 2.95, -1.7, 1.0, 0.24, 1], [2.1, 3.75, -1.9, 0.9, -0.3, 1]]) {
    const drifts = scene.part({ pivot: [x, y, z], move: [move, 0, 0], beats: b });
    scene.put(cloud(kit, w, x * 3), [x, y, z], { part: drifts });
  }

  // ── cranes ──
  const feathers = kit.mat("feathers", { surface: "snow", gain: 1.2, glow: 0.5, grain: 0, soft: true });
  const flock = scene.part({ pivot: [-0.2, 2.7, -1.2], turns: 0, move: [0.5, 0.12, 0], beats: 1 });
  for (const [x, y, z] of [[-1.35, 3.68, -1.55], [-0.88, 3.42, -1.4], [-1.86, 3.44, -1.4]]) scene.put(kit.bird(feathers, feathers, "cloth", { flying: true }), [x, y, z], { yaw: 1.25, size: 1.3, part: flock });

  // ── the dragon: a head, and a body that goes after it ──
  const length = lengthOf(ROUND);
  const home = (gap: number) => onRound(ROUND, -gap / length);
  const front: Vec3 = [0, 0, 1];
  const start = home(0).at;
  const head = scene.follower({ home: start, front, from: [-2.7, 0.75, 0.3], to: [2.7, 3.1, 0.38], speed: 2.5, circles: 0.92, round: { through: ROUND, laps: 1 } });
  const skull = new Thing()
    .add(melted(0.05, ellipsoid(0, 0.02, 0, 0.17, 0.15, 0.19), ellipsoid(0, -0.005, 0.24, 0.1, 0.075, 0.17), sphere(-0.05, 0.045, 0.37, 0.045), sphere(0.05, 0.045, 0.37, 0.045), sphere(-0.1, 0.12, 0.09, 0.066), sphere(0.1, 0.12, 0.09, 0.066)), (x, y, z) => ({ mat: jade, tone: y < -0.045 ? 1.2 : Math.abs(x) < 0.03 && z > 0.12 ? 1.18 : 1 }))
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.09, 0.14, -0.05], [s * 0.15, 0.27, -0.2], 0.028, 0.02), pole([s * 0.15, 0.27, -0.2], [s * 0.14, 0.42, -0.36], 0.02, 0.01), pole([s * 0.135, 0.24, -0.16], [s * 0.22, 0.34, -0.17], 0.018, 0.009)])), gold)
    .add(together(...[-1, 1].flatMap((s) => [0, 1, 2, 3].map((k) => pole([s * 0.1, 0.09 - k * 0.06, -0.09], [s * (0.2 + 0.03 * k), 0.12 - k * 0.1, -0.34 - 0.03 * (k % 2)], 0.05, 0.012))), ...[-1, 1].map((s) => pole([s * 0.11, -0.05, 0.02], [s * 0.17, -0.2, -0.12], 0.035, 0.01)), pole([0, 0.14, -0.06], [0, 0.22, -0.38], 0.05, 0.012)), (x, y) => ({ mat: mane, tone: 0.96 + 0.2 * noise(x * 20, y * 20, 1) }))
    .add(together(...[-1, 1].map((s) => pole([s * 0.07, -0.045, 0.33], [s * 0.06, -0.09, 0.32], 0.02, 0.006))), white);
  for (const s of [-1, 1]) {
    // Eyes that shine, with a dark line in each.
    for (const [dy, r, m, out] of [[0, 0.052, shines, 0.07], [0.018, 0.018, black, 0.086], [0, 0.02, black, 0.088], [-0.018, 0.018, black, 0.086]] as const) skull.disc({ at: [s * (0.1 + out * 0.8), 0.13 + dy, 0.09 + out * 0.6], faces: [s * 0.8, 0.06, 0.6], r, mat: m, light: [1, 1, 0, 0] });
    // Its long whiskers trail along its sides.
    for (let k = 0; k < 26; k++) skull.disc({ at: [s * (0.09 + 0.16 * Math.sin((k / 26) * 2.2)), 0.01 + 0.05 * Math.sin(k * 0.4), 0.36 - k * 0.026], faces: [s, 0.3, 0.3], r: 0.0135, mat: gold, light: [1, 1, 0, 0] });
  }
  const nods = scene.part({ pivot: start, axis: [0, 0, 1], swing: 0.08, beats: 6, with: { who: head } });
  scene.put(skull, start, { size: 1.35, part: nods });
  const jaw = scene.part({ pivot: [start[0], start[1] - 0.06, start[2] + 0.08], axis: [1, 0, 0], swing: 0.06, beats: 5, with: { who: head } });
  scene.put(new Thing().add(ellipsoid(0, -0.095, 0.2, 0.08, 0.034, 0.16), (_x, y) => ({ mat: y > -0.09 ? mane : gold, tone: 1 })).add(pole([0, -0.11, 0.3], [0, -0.24, 0.24], 0.032, 0.008), gold), start, { size: 1.35, part: jaw });
  const thick = (k: number) => (k < 3 ? 0.155 + 0.012 * k : k < 9 ? 0.19 : 0.19 * (1 - (k - 8) / 8.4));
  const scaled = (fat: number) => (x: number, y: number, z: number, _nx: number, ny: number) => {
    if (ny < -0.5 || (y < -fat * 0.42 && Math.abs(x) < fat * 0.75)) return { mat: gold, tone: fract(z / 0.075) < 0.24 ? 0.76 : 1.06 };
    const row = Math.floor(z / 0.07);
    return { mat: jade, tone: fract(z / 0.07) < 0.24 || fract((Math.atan2(y, x) * fat) / 0.1 + (row % 2) * 0.5) < 0.16 ? 0.76 : 1.1 };
  };
  for (let k = 0; k < PIECES; k++) {
    const gap = 0.24 + k * GAP;
    const there = home(gap).at;
    const who = scene.follower({ home: there, front, after: { who: head, gap } });
    const [a, b] = [thick(k), thick(k + 1)];
    const t = new Thing().add(pole([0, 0, 0.13], [0, 0, -0.2], a, b), scaled((a + b) / 2));
    // Flames along its back.
    t.add(together(...[0.06, -0.09].map((z) => tipped(ellipsoid(0, b + 0.05, z, 0.02, 0.085, 0.05), [0, b, z], [1, 0, 0], -0.55))), { mat: mane, tone: 1.05 });
    if (k === 2 || k === 8) for (const s of [-1, 1]) {
      t.add(melted(0.03, pole([s * a * 0.7, -0.04, 0], [s * (a + 0.13), -0.13, -0.08], 0.062, 0.05), pole([s * (a + 0.13), -0.13, -0.08], [s * (a + 0.16), -0.25, 0.05], 0.046, 0.036)), { mat: jade, tone: 1 });
      t.add(together(...[-1, 0, 1].map((c) => pole([s * (a + 0.16), -0.25, 0.05], [s * (a + 0.16) + c * 0.05, -0.31, 0.13], 0.02, 0.007))), gold);
      t.add(pole([s * (a + 0.13), -0.11, -0.08], [s * (a + 0.17), -0.04, -0.25], 0.04, 0.008), mane);
    }
    if (k === PIECES - 1) t.add(together(...[[0, 0], [0.1, 0.05], [-0.1, 0.05], [0.04, -0.1], [-0.05, 0.13], [0.0, 0.16]].map(([x, y]) => pole([0, 0, -0.17], [x, y, -0.52], 0.045, 0.008))), (x, y) => ({ mat: mane, tone: 1 + 0.2 * noise(x * 22, y * 22, 2) }));
    scene.put(t, there, { part: scene.part({ pivot: there, with: { who } }) });
  }

  // ── the pearl it has always wanted ──
  const pearl = scene.follower({ home: [0, 2, 0.34], from: [-2.7, 0.75, 0.34], to: [2.7, 3.1, 0.34], speed: 100 });
  const glows = scene.part({ pivot: [0, 2, 0.34], turns: 8, axis: [0, 0, 1], with: { who: pearl, when: "called" } });
  const shine = kit.mat("pearl", { surface: "light", gain: 1.2, glow: 0.94, grain: 0, soft: true });
  scene.add(sphere(0, 2, 0.34, 0.11), (x, y) => ({ mat: flat(x + 0.03, y - 2.03) < 0.045 ? white : shine, tone: 1.1 }), { part: glows, shadow: false });
  for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; for (let j = 0; j < 4; j++) scene.disc({ at: [Math.cos(a + j * 0.22) * (0.13 + j * 0.035), 2 + Math.sin(a + j * 0.22) * (0.13 + j * 0.035), 0.33], faces: [0, 0, 1], r: 0.034 - j * 0.007, mat: j > 1 ? mane : shine, moves: DISC.part + glows, light: [1, 1, 0, 0] }); }

  // ── what a touch does ──
  const mouth: Vec3 = [start[0], start[1] - 0.04, start[2] + 0.5];
  const breath = scene.burst({ who: head, at: mouth, count: 150, mat: [kit.mat("blaze", { surface: "light", gain: 1.1, glow: 0.62, grain: 0, soft: true }), shine, kit.mat("embers", { surface: "cloth", gain: 1.1, glow: 0.34, grain: 0, soft: true })], r: 0.062, speed: 2.9, gravity: -0.5, seconds: 1.6, way: [0, -0.1, 1], spread: 0.22, wide: 0.04, light: [1, 1, 0, 0] });
  const bolt = lightning(kit, [-0.35, 4.2, -1.75], [-0.85, 1.9, -1.45], { seed: 5, r: 0.045 });
  const falls = scene.burst({ at: [2.42, 1.7, -0.5], count: 90, mat: [kit.mat("splash"), white], r: 0.045, speed: 0.6, gravity: 2.4, seconds: 1.9, way: [0, 0.4, 1], spread: 0.7, wide: 0.12 });
  const lanterns = burstOf(scene, { speed: 0.55, gravity: -0.09, seconds: 7, whole: true }, pictures(["xxx", "xxx", "xox", ".o."], { x: kit.mat("lampions", { surface: "cloth", gain: 1.1, glow: 0.4, grain: 0, soft: true }), o: shine }, Array.from({ length: 11 }, (_, k) => ({ at: [px + 0.16 * (k % 5) - 0.32, py + 0.3, pz + 0.62 + 0.05 * (k % 3)] as Vec3, way: [kit.between(-0.45, 0.45), 1, kit.between(-0.1, 0.2)] as Vec3, start: k / 11 })), 0.046));
  scene.spot("Let the dragon breathe fire", { who: head, at: start }, 0.42, act.go(jaw, 1.7, { turn: 0.55 }), act.burst(breath, 0.25));
  scene.spot("Call the young dragon out", [NEST[0], NEST[1] + 0.15, NEST[2]], 0.34, act.go(young, 3, { move: [0, 0.22, 0] }), act.swing(young, 1.2, { turn: 0.3, after: 1.1 }));
  scene.spot("Let the monk float", [MONK[0], MONK[1] + 0.22, MONK[2]], 0.34, act.go(monk, 5, { move: [0, 0.62, 0] }), act.spin(monk, 3.2, 1, { after: 1 }));
  scene.spot("Ring the temple bell", [bx, by + 0.38, bz], 0.32, act.swing(bell, 2.6, { turn: 0.42 }), act.burst(rings, 0.1));
  scene.spot("Send the traveller over or back", [[from[0], from[1] + 0.2, from[2]], [to[0], to[1] + 0.2, to[2]]], 0.26, act.flip(hiker, 4, { move: [1.42, 0, -0.42] }), act.bow(hiker, 4, [0, -0.17, 0]), ...[0, 1, 2, 3, 4, 5].map((k) => act.hop(hiker, 0.6, 0.03, { after: 0.2 + k * 0.6 })));
  scene.spot("Shake the pine on the peak", [-2.9, 2.35, -1.1], 0.34, act.swing(twigs, 1.6, { turn: 0.16 }));
  scene.spot("Swell the waterfall", [[2.42, 1.6, -0.5], [2.42, 0.4, -0.45]], 0.26, act.burst(falls), act.burst(falls, 1.2));
  scene.spot("Let paper lights rise", [px, py + 0.3, pz + 0.3], 0.4, act.burst(lanterns));
  scene.spot("Switch the pagoda's lamps", [px, py + 0.95, pz + 0.2], 0.36, act.lamps(1));
  scene.spot("Send the cranes round the peaks", [-1.3, 3.5, -1.45], 0.42, act.spin(flock, 6, 1, { move: [0.6, -0.1, 0] }));
  scene.spot("Call down the lightning", [-0.85, 1.75, -1.4], 0.42, act.burst(bolt), act.dim(1, 0.9, 0.05));
  return scene;
}
