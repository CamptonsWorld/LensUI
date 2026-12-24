import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, frog, watching } from "../animals";
import { burstOf, HEART, person, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, turned, without, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** How far a place lies outside an oval with full corners. */
const oval = (x: number, z: number, a: number, b: number, k: number) => ((Math.abs(x) / a) ** k + (Math.abs(z) / b) ** k) ** (1 / k) - 1;
const WATER = -0.07;
const POND = { a: 2.26, b: 1.5, k: 3.2 };
const pond = (x: number, z: number) => oval(x, z, POND.a, POND.b, POND.k) * 1.6 + 0.05 * noise(x * 1.4, 3, z * 1.4);
/** Where the shore is, all the way round. */
const shore = (turn: number): [number, number] => {
  const r = 1 / ((Math.abs(Math.cos(turn)) / POND.a) ** POND.k + (Math.abs(Math.sin(turn)) / POND.b) ** POND.k) ** (1 / POND.k);
  return [Math.cos(turn) * r, Math.sin(turn) * r];
};

export function koiPond(): Scene {
  const scene = new Scene("koi-pond", "Koi pond", { rock: "#8D9496", grass: "#6F9B4E", wall: "#E9E0CB", roof: "#EE7A3A", wood: "#8B5B40", water: "#2E8E94", light: "#F6C04A", pine: "#3F6B4B", cloth: "#D8402F", bloom: "#F4A3BE", metal: "#6F7F98", snow: "#FBF7EE" });
  scene.about = "Point at the pond, and eight koi come to circle around your pointer. A white cat keeps count.";
  scene.words = "fish carp goldfish japan japanese zen garden temple lotus lily pads frog turtle maple autumn bamboo bridge umbrella gravel above calm swim follow";
  scene.view = { yaw: 0.2, pitch: 0.94, distance: 17, target: [0, 0, 0.05] };
  scene.light = "day";
  scene.key = [-0.52, 0.76, 0.3];
  scene.lampColour = "#FFDC9A";
  scene.air = { ...scene.air, drift: [2.6, 0.16, 0.7, 2] };
  scene.sky = skyLike("soft-peach-mist", { stops: ["#A9CFC6", "#C9E0D0", "#E9EDD6", "#FBE6CC", "#FFF7E9"], brightness: 1 });
  const kit = new Kit(scene, 1511);
  const [white, black, wood, dark, stone, red] = (["white", "black", "wood", "dark", "stone", "cloth"] as const).map((name) => kit.mat(name));
  const moss = kit.mat("moss", { surface: "grass", gain: 0.86, grain: 0.14 });
  const gravel = kit.mat("gravel", { surface: "wall", gain: 0.92, glow: 0.08, grain: 0.08 });
  const pads = kit.mat("pads", { surface: "grass", gain: 1.16, grain: 0.06 });
  const maple = kit.mat("maple", { surface: "roof", gain: 0.96, grain: 0.14 });
  const crimson = kit.mat("crimson", { surface: "cloth", gain: 0.98, grain: 0.14 });
  const milk = kit.mat("milk", { surface: "snow", gain: 0.98, glow: 0.12, grain: 0.03 });
  const flame = kit.mat("flame", { surface: "roof", gain: 1.12, glow: 0.12, grain: 0.04 });
  const gold = kit.mat("gold", { surface: "light", gain: 1.06, glow: 0.1, grain: 0.04 });
  const slate = kit.mat("slate", { surface: "metal", gain: 1.1, grain: 0.05 });
  const rose = kit.mat("rose", { surface: "bloom", gain: 1, glow: 0.12, grain: 0.05 });
  const deep = kit.mat("deep", { surface: "water", gain: 0.5, grain: 0, soft: true });
  const water = kit.mat("water");

  // ── moss all round, and raked gravel in front ──
  const land = (x: number, z: number) => oval(x, z, 3.05, 2.26, 4) * 2.2;
  const raked = (x: number, z: number) => Math.max(1.62 + 0.05 * Math.sin(x * 1.3) - z, Math.abs(x - 0.35) - 2.3);
  scene.add(
    shape((x, y, z) => Math.max(land(x, z), y + 0.34 * step(0.07, -0.07, pond(x, z)), -0.62 - 0.12 * noise(x * 1.5, 0, z * 1.5) - y) * 0.36, [0, -0.3, 0], 3.7),
    (x, y, z, _nx, ny): Paint | null => {
      if (y < WATER - 0.03 && pond(x, z) < 0.1) return null;
      if (ny < 0.5) return { mat: kit.mat("soil"), tone: 0.95 + 0.3 * noise(x * 5, y * 7, z * 5) };
      if (raked(x, z) < 0) return { mat: gravel, tone: fract((z + 0.05 * Math.sin(x * 1.3)) / 0.092) < 0.36 ? 0.8 : 1.04 };
      if (raked(x, z) < 0.06) return { mat: stone, tone: 1.05 };
      return { mat: moss, tone: 0.95 + 0.17 * noise(x * 3.2, 4, z * 3.2) };
    }
  );
  scene.add(shape((x, y, z) => Math.max(pond(x, z) - 0.02, Math.abs(y - WATER) - 0.025), [0, WATER, 0], 2.8), (x, _y, z) => ({ mat: water, tone: 0.8 + 0.12 * noise(x * 1.5, 1, z * 1.5) + (pond(x, z) > -0.09 ? 0.28 : 0) }), { moves: DISC.glint, shadow: false });
  for (let i = 0; i < 37; i++) {
    const turn = ((i + 0.3 * kit.between(-1, 1)) / 37) * TAU;
    const [x, z] = shore(turn);
    scene.put(kit.boulder(kit.between(0.13, 0.235), i + 3, { flat: 0.62, mat: i % 3 ? "rock" : "stone", moss: i % 4 === 1 ? moss : null }), [x * 1.05, -0.09, z * 1.06], { yaw: turn * 3 });
  }
  kit.tufts(150, [2.9, 2.1], () => 0, (x, z) => land(x, z) < -0.12 && pond(x, z) > 0.16 && raked(x, z) > 0.12, { mat: moss, flowers: ["white", rose], often: 0.16, tall: 0.6 });

  // ── stones to step on, at the right of the pond ──
  for (const [x, z, r] of [[1.72, -1.02, 0.17], [1.86, -0.55, 0.19], [1.7, -0.08, 0.17], [1.85, 0.4, 0.19], [1.66, 0.86, 0.18]]) scene.add(shape((X, y, Z) => Math.max(flat(X - x, (Z - z) * 1.12) - r - 0.02 * Math.sin(Math.atan2(Z - z, X - x) * 3 + x * 9), Math.abs(y + 0.03) - 0.05), [x, -0.03, z], r + 0.06), (X, _y, Z) => ({ mat: stone, tone: 1.08 + 0.1 * noise(X * 12, 1, Z * 12) }));

  // ── a red bridge over the corner at the back, and a lady with a paper umbrella ──
  const [A, B]: [Vec3, Vec3] = [[-2.42, 0, -0.42], [-1.16, 0, -1.62]];
  const mid: Vec3 = [(A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2];
  const across = Math.atan2(B[0] - A[0], B[2] - A[2]);
  scene.put(kit.bridge(1.78, 0.42, 0.3, { mat: "cloth", rail: "cloth" }), mid, { yaw: across + Math.PI / 2 });
  const lady = scene.part({ pivot: A });
  const LADY: Vec3 = [A[0] - 0.08, 0.02, A[2] + 0.1];
  scene.put(person(kit, { coat: slate, legs: dark, hat: "none" }), LADY, { yaw: across, size: 1.35, part: lady });
  const TOP: Vec3 = [LADY[0] + 0.05, 0.86, LADY[2] + 0.02];
  const shades = scene.part({ pivot: TOP });
  scene.add(shape((x, y, z) => { const d = flat(x - TOP[0], z - TOP[2]); return Math.max(d - 0.33, Math.abs(y - TOP[1] - 0.05 + d * 0.42) - 0.022) * 0.85; }, TOP, 0.38), (x, _y, z) => { const d = flat(x - TOP[0], z - TOP[2]); return { mat: d > 0.29 ? white : (d > 0.12 && d < 0.17) || d < 0.05 ? white : red, tone: fract((Math.atan2(z - TOP[2], x - TOP[0]) / TAU) * 12) < 0.14 ? 0.78 : 1.05 }; }, { part: shades });
  scene.add(pole([TOP[0], 0.42, TOP[2]], [TOP[0], TOP[1], TOP[2]], 0.014), dark, { part: shades });

  // ── the maple ──
  const M: Vec3 = [2.3, 0, -1.42];
  scene.add(melted(0.06, pole([M[0], -0.05, M[2]], [M[0] - 0.1, 0.5, M[2] + 0.02], 0.11, 0.08), pole([M[0] - 0.1, 0.45, M[2]], [M[0] - 0.42, 0.85, M[2] + 0.12], 0.06, 0.04), pole([M[0] - 0.1, 0.45, M[2]], [M[0] + 0.2, 0.86, M[2] - 0.05], 0.06, 0.04)), { mat: wood, tone: 0.9 });
  const crown = scene.part({ pivot: [M[0], 0.5, M[2]], axis: [0, 0, 1] });
  for (const [x, y, z, r, k] of [[-0.66, 0.8, 0.26, 0.3, 0], [-0.34, 0.92, -0.02, 0.34, 2], [-0.3, 0.82, 0.44, 0.28, 1], [0.08, 0.98, 0.16, 0.34, 0], [0.4, 0.9, -0.1, 0.3, 1], [0.02, 1.08, -0.26, 0.3, 1], [0.26, 0.82, 0.4, 0.24, 2]]) scene.put(kit.bush(r, k === 1 ? crimson : maple, { dots: k === 2 ? gold : k ? maple : crimson, dotCount: 16 }), [M[0] + x, y - r * 0.6, M[2] + z], { part: crown });
  for (let i = 0; i < 26; i++) {
    const [x, z] = [kit.between(0.2, 2), kit.between(-1.25, 0.9)];
    if (pond(x, z) < -0.12) scene.disc({ at: [x, WATER + 0.034, z], faces: [0, 1, 0], r: kit.between(0.022, 0.034), mat: i % 3 ? maple : crimson });
  }
  kit.falling(26, [2.6, 1.9], () => 0, [maple, crimson, gold], { r: 0.034, height: 2.6 });
  const leaves = scene.burst({ at: [M[0] - 0.2, 1.05, M[2] + 0.2], count: 80, mat: [maple, crimson, gold], r: 0.036, speed: 0.95, gravity: 1, seconds: 2.4, spread: 1.6, wide: 0.5 });

  // ── a lantern of stone ──
  const L: Vec3 = [0.42, 0, -1.9];
  scene.add(together(cylinder(L[0], 0.04, L[2], 0.17, 0.05, 0.01), cylinder(L[0], 0.24, L[2], 0.07, 0.17), cylinder(L[0], 0.43, L[2], 0.15, 0.035, 0.01), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(L[0] + a * 0.09, 0.55, L[2] + b * 0.09, 0.022, 0.1, 0.022)))), (x, y, z) => ({ mat: stone, tone: 1.05 + 0.1 * noise(x * 14, y * 14, z * 14) }));
  scene.add(box(L[0], 0.55, L[2], 0.075, 0.085, 0.075), kit.mat("lit2"), { shadow: false });
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x - L[0]), Math.abs(z - L[2])) * 0.75 + (y - 0.8) * 0.85, 0.65 - y) * 0.85, [L[0], 0.7, L[2]], 0.26), (_x, y) => ({ mat: y > 0.79 ? moss : stone, tone: 1.1 }));
  scene.lamp([L[0], 0.55, L[2] + 0.05], { reach: 1.3, power: 1, group: 1, halo: 0.5 });

  // ── bamboo that fills with water and tips ──
  const S: Vec3 = [2.62, 0.3, 0.72];
  const cane = kit.mat("cane", { surface: "light", gain: 0.72, grain: 0.05 });
  for (const s of [-1, 1]) scene.add(pole([S[0], -0.05, S[2] + s * 0.1], [S[0], 0.42, S[2] + s * 0.1], 0.03), { mat: wood, tone: 0.9 });
  const spout = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.03, beats: 4 });
  scene.add(without(pole([S[0] + 0.3, 0.38, S[2]], [S[0] - 0.42, 0.25, S[2]], 0.058, 0.058), pole([S[0] - 0.3, 0.285, S[2]], [S[0] - 0.46, 0.25, S[2]], 0.036, 0.036)), (x) => ({ mat: cane, tone: Math.abs(fract((x - S[0]) / 0.24) - 0.5) > 0.44 ? 0.72 : 1.05 }), { part: spout });
  const pours = scene.burst({ at: [S[0] - 0.42, 0.14, S[2]], count: 60, mat: [kit.mat("splash"), white], r: 0.03, speed: 0.75, gravity: 2.4, seconds: 1.5, spread: 0.35, wide: 0.04, way: [-0.8, 0.1, 0] });

  // ── somebody who rakes ──
  const G: Vec3 = [1.72, 0, 1.94];
  const rakes = scene.part({ pivot: G, axis: [0, 1, 0], swing: 0.07, beats: 7 });
  scene.put(person(kit, { coat: white, legs: slate, hat: "straw", hatMat: cane }), G, { yaw: -0.9, size: 1.5, part: rakes });
  scene.add(pole([G[0] - 0.04, 0.4, G[2] + 0.06], [G[0] + 0.52, 0.04, G[2] - 0.02], 0.017), { mat: wood, tone: 1.1 }, { part: rakes });
  scene.add(box(G[0] + 0.55, 0.035, G[2] - 0.02, 0.025, 0.03, 0.13), { mat: wood, tone: 0.95 }, { part: rakes });

  // ── lily pads, a lotus and a frog ──
  const pad = (x: number, z: number, r: number, turn: number) => scene.add(turned(shape((X, y, Z) => Math.max(flat(X - x, Z - z) - r, Math.abs(y - WATER - 0.045) - 0.018, -Math.max(Math.abs(Z - z) - (X - x) * 0.32, 0.02 - (X - x))), [x, WATER + 0.045, z], r + 0.02), x, z, turn), (X, _y, Z) => ({ mat: pads, tone: flat(X - x, Z - z) > r - 0.045 ? 1.16 : fract((Math.atan2(Z - z, X - x) / TAU) * 9) < 0.16 ? 1.1 : 0.94 }));
  const [HERE, THERE]: [Vec3, Vec3] = [[-1.62, WATER + 0.06, 0.62], [-1.0, WATER + 0.06, 1.0]];
  for (const [x, z, r, t] of [[HERE[0], HERE[2], 0.27, 0.4], [THERE[0], THERE[2], 0.25, 2.2], [-1.98, 0.14, 0.18, 4], [-1.42, 1.12, 0.16, 5.2], [0.98, -1.12, 0.24, 1.2], [1.34, -0.86, 0.17, 3.1], [0.52, -1.24, 0.18, 0.2]]) pad(x, z, r, t);
  const hops = scene.part({ pivot: HERE, shown: [0, 0, 0] });
  scene.put(frog(kit, kit.mat("frogs", { surface: "grass", gain: 1.3, glow: 0.2 })), HERE, { yaw: 0.5, size: 1.1, part: hops });
  const petals = (n: number, long: number, up: number, turn: number) => together(...Array.from({ length: n }, (_, k) => turned(tipped(ellipsoid(0, 0.02, long * 0.9, long * 0.42, 0.017, long * 0.82), [0, 0.02, 0], [1, 0, 0], -up), 0, 0, turn + (k / n) * TAU)));
  const open = new Thing().add(petals(8, 0.13, 0.22, 0), (x, _y, z) => ({ mat: rose, tone: 0.9 + 1.1 * flat(x, z) })).add(petals(6, 0.1, 0.72, 0.3), { mat: milk, tone: 1 }).add(sphere(0, 0.075, 0, 0.042), gold);
  const shut = new Thing().add(ellipsoid(0, 0.09, 0, 0.066, 0.12, 0.066), (x, y, z) => ({ mat: rose, tone: (fract((Math.atan2(z, x) / TAU) * 5) < 0.2 ? 0.8 : 1) * (0.86 + y * 1.6) }));
  const LOTUS: Vec3[] = [[-1.92, WATER + 0.02, 0.72], [1.16, WATER + 0.02, -0.98]];
  const [blooms, buds] = [scene.part({ pivot: LOTUS[0] }), scene.part({ pivot: LOTUS[0], shown: [0, 0.4, 0] })];
  for (const at of LOTUS) {
    scene.put(open, at, { size: 1.15, part: blooms });
    scene.put(shut, [at[0], at[1] - 0.4, at[2]], { size: 1.15, part: buds });
  }

  // ── a turtle below ──
  const T: Vec3 = [0.5, WATER - 0.24, -0.62];
  const rises = scene.part({ pivot: T, shown: [0, 0.2, 0] });
  const shell = kit.mat("shell", { surface: "pine", gain: 1.24, grain: 0.08 });
  scene.put(
    new Thing()
      .add(ellipsoid(0, 0.02, 0, 0.18, 0.1, 0.22), (x, _y, z) => ({ mat: shell, tone: flat(x / 0.18, z / 0.22) > 0.84 ? 1.25 : Math.min(...[[0, 0], [0, 0.11], [0, -0.11], [0.09, 0.05], [-0.09, 0.05], [0.09, -0.06], [-0.09, -0.06]].map(([a, b]) => flat(x - a, z - b))) < 0.043 ? 1.12 : 0.74 }))
      .add(together(sphere(0, 0.02, 0.28, 0.06), ...[-1, 1].flatMap((s) => [tipped(ellipsoid(s * 0.22, 0, 0.13, 0.1, 0.022, 0.05), [s * 0.16, 0, 0.13], [0, 1, 0], s * 0.5), ellipsoid(s * 0.17, 0, -0.18, 0.06, 0.02, 0.05)])), { mat: pads, tone: 0.95 })
      .add(together(sphere(-0.035, 0.05, 0.31, 0.014), sphere(0.035, 0.05, 0.31, 0.014)), black),
    T, { yaw: 0.7, size: 1.1, part: rises });

  // ── eight koi, each in two pieces that bend on their way ──
  interface Dress { base: number; marks?: number; third?: number; seed: number; long: number }
  const fish: number[] = [];
  const koi = ({ base, marks = base, third, seed, long: n }: Dress, through: [number, number][], o: { laps: number; circles: number; speed: number }) => {
    const y = WATER + 0.018;
    const at: Vec3 = [through[0][0], y, through[0][1]];
    const room: [number, number] = [1.78 - o.circles, 1.12 - o.circles * 0.75];
    const who = scene.follower({ home: at, front: [0, 0, 1], from: [-room[0], y, -room[1]], to: [room[0], y, room[1]], speed: o.speed, circles: o.circles, round: { through: through.map(([x, z]): Vec3 => [x, y, z]), laps: o.laps } });
    const behind = scene.follower({ home: [at[0], y, at[2] - 0.2 * n], front: [0, 0, 1], after: { who, gap: 0.2 * n } });
    const skin = (from: number) => (x: number, _y: number, z: number): Paint => {
      const spot = noise(x * 3.4 + seed * 3.7, seed, (z + from) * 3.6 + seed * 1.9);
      if (third !== undefined && noise(x * 5 + seed * 7, 5, (z + from) * 5.4) > 0.3) return { mat: third, tone: 1 };
      return { mat: spot > -0.02 && z + from < 0.36 ? marks : base, tone: Math.abs(x) < 0.012 ? 0.84 : 1.02 };
    };
    const shade = (from: number, to: number) => {
      const t = new Thing();
      for (let z = from; z <= to; z += 0.045) for (let x = -0.16; x <= 0.161; x += 0.045) if (flat(x / 0.16, (z - 0.02) / 0.52) < 1) t.disc({ at: [x + 0.09, -0.012 / n, z + 0.09], faces: [0, 1, 0], r: 0.034, mat: deep, light: [0.8, 0.5, 0.1, 0.1] });
      return t;
    };
    const front = new Thing()
      .add(melted(0.05, ellipsoid(0, 0, 0.05, 0.17, 0.1, 0.27), ellipsoid(0, 0, 0.29, 0.125, 0.085, 0.14)), skin(0))
      .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.24, 0.012, 0.19, 0.11, 0.018, 0.058), [s * 0.13, 0, 0.21], [0, 1, 0], s * 0.55))), { mat: base, tone: 1.12 })
      .add(together(sphere(-0.084, 0.058, 0.34, 0.023), sphere(0.084, 0.058, 0.34, 0.023)), black)
      .with(shade(-0.12, 0.46));
    const tail = new Thing()
      .add(melted(0.04, pole([0, 0, 0.1], [0, 0, -0.27], 0.14, 0.045)), skin(-0.2))
      .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.035, 0.008, -0.38, 0.05, 0.018, 0.15), [0, 0, -0.26], [0, 1, 0], -s * 0.3))), { mat: marks, tone: 1.12 })
      .with(shade(-0.46, 0.06));
    const pace = TAU / (0.95 * n);
    scene.put(front, at, { size: n, part: scene.part({ pivot: at, swing: 0.1, start: seed, with: { who, pace } }) });
    const back = scene.part({ pivot: [at[0], y, at[2] - 0.14 * n], swing: 0.3, start: seed + 0.9, with: { who: behind, pace } });
    scene.put(tail, [at[0], y, at[2] - 0.2 * n], { size: n, part: back });
    fish.push(who);
    return who;
  };
  const round = (x: number, z: number, a: number, b: number, from: number, way: 1 | -1, wild = 0.16): [number, number][] => Array.from({ length: 8 }, (_, k) => {
    const turn = from + (way * k * TAU) / 8;
    const r = 1 + wild * Math.sin(k * 2.4 + from * 5);
    return [x + Math.cos(turn) * a * r, z + Math.sin(turn) * b * r];
  });
  koi({ base: milk, marks: red, seed: 1, long: 0.92 }, round(0.02, 0, 1.42, 0.86, 0.4, 1), { laps: 1, circles: 0.62, speed: 1.5 });
  const golden = koi({ base: gold, seed: 2, long: 0.86 }, round(-0.4, 0.1, 0.9, 0.62, 2.2, -1), { laps: 1, circles: 0.4, speed: 1.3 });
  koi({ base: flame, marks: black, seed: 3, long: 0.8 }, round(0.65, 0.2, 0.86, 0.6, 5, 1), { laps: 1, circles: 0.78, speed: 1.7 });
  koi({ base: milk, marks: flame, third: black, seed: 4, long: 0.88 }, round(-0.7, -0.2, 0.8, 0.6, 3.6, 1), { laps: 1, circles: 0.55, speed: 1.35 });
  koi({ base: slate, marks: flame, seed: 5.4, long: 0.78 }, round(0.5, -0.32, 0.95, 0.5, 1.2, -1), { laps: 1, circles: 0.84, speed: 1.85 });
  koi({ base: milk, seed: 6, long: 0.7 }, round(0.1, 0.42, 1.15, 0.42, 4.2, -1), { laps: 1, circles: 0.33, speed: 1.15 });
  koi({ base: black, marks: gold, seed: 7.2, long: 0.76 }, round(-0.2, -0.42, 1.2, 0.4, 0, 1), { laps: 1, circles: 0.68, speed: 1.6 });
  koi({ base: flame, seed: 8, long: 0.64 }, round(-0.9, 0.3, 0.55, 0.46, 5.6, -1), { laps: 1, circles: 0.48, speed: 1.4 });

  // ── who watches them ──
  const CAT: Vec3 = [-2.62, 0, 0.98];
  const head = watching(scene, catOf(kit, { coat: milk, eyes: kit.mat("cateyes", { surface: "light", gain: 1.1, glow: 0.5, grain: 0.02 }), whiskers: "white" }), CAT, { yaw: 0.55, size: 1.2, most: 1.1 });
  const love = burstOf(scene, { speed: 0.72, gravity: -0.1, seconds: 2, whole: true }, pictures(HEART, { x: red }, [-1, 0, 1].map((k) => ({ at: [CAT[0] + k * 0.18, 0.86, CAT[2] + 0.1] as Vec3, way: [k * 0.35, 0.94, 0] as Vec3, start: 0.12 * (k + 1) }))));

  // ── what a touch does ──
  const crumbs = scene.burst({ at: [0.1, 0.05, 0.15], count: 44, mat: [gold, cane, white], r: 0.024, speed: 1.3, gravity: 3.6, seconds: 1.3, spread: 1.7, wide: 0.12 });
  const jump = scene.burst({ who: golden, at: [scene.followers[golden].home[0], WATER + 0.05, scene.followers[golden].home[2]], count: 60, mat: [kit.mat("splash"), white], r: 0.032, speed: 1.6, gravity: 4.2, seconds: 1.1, spread: 0.9, wide: 0.1 });
  scene.spot("Let the golden koi leap", { who: golden, at: scene.followers[golden].home }, 0.26, act.hop({ who: golden }, 0.9, 0.7), act.hop({ who: golden + 1 }, 0.9, 0.62, { after: 0.05 }), act.burst(jump), act.burst(jump, 0.86));
  scene.spot("Stroke the cat by the pond", [CAT[0], 0.45, CAT[2]], 0.34, act.swing(head, 1.4, { turn: 0.22 }), act.burst(love, 0.1));
  scene.spot("Hop the frog over or back", [[HERE[0], 0.05, HERE[2]], [THERE[0], 0.05, THERE[2]]], 0.24, act.flip(hops, 0.7, { move: [THERE[0] - HERE[0], 0, THERE[2] - HERE[2]] }), act.bow(hops, 0.7, [0, 0.42, 0]));
  scene.spot("Close the lotus or open it", LOTUS[1], 0.24, act.flip(blooms, 1.2, { move: [0, -0.4, 0] }), act.flip(buds, 1.2, { move: [0, 0.4, 0] }));
  scene.spot("Call the turtle up", [T[0], WATER, T[2]], 0.27, act.go(rises, 6, { move: [0.05, 0.21, 0.02] }), act.go(rises, 6, { move: [0.42, 0, 0.36], turn: 0.4, after: 0.6 }));
  scene.spot("Tip the bamboo spout", [S[0] - 0.05, 0.3, S[2]], 0.3, act.go(spout, 2.2, { turn: 0.5 }), act.burst(pours, 0.5));
  scene.spot("Twirl the paper umbrella", TOP, 0.26, act.spin(shades, 2.2, 3));
  scene.spot("Walk the lady across or back", [[A[0], 0.35, A[2]], [B[0], 0.35, B[2]]], 0.34, ...[lady, shades].flatMap((part) => [act.flip(part, 4, { move: [B[0] - A[0] + 0.12, 0, B[2] - A[2] - 0.12] }), act.bow(part, 4, [0, 0.33, 0]), ...[0, 1, 2, 3, 4, 5].map((k) => act.hop(part, 0.6, 0.035, { after: 0.2 + k * 0.6 }))]));
  scene.spot("Send the gardener along the gravel", [G[0], 0.35, G[2]], 0.34, act.go(rakes, 7, { move: [-2.6, 0, 0.02] }));
  scene.spot("Switch the stone lantern", [L[0], 0.5, L[2]], 0.28, act.lamps(1));
  scene.spot("Shake the maple", [M[0] - 0.15, 0.95, M[2]], 0.55, act.swing(crown, 1.6, { turn: 0.07 }), act.burst(leaves));
  scene.spot("Feed the koi", [0, WATER, 0.1], 1.1, act.burst(crumbs), ...fish.map((who, k) => act.hop({ who }, 0.4, 0.05, { after: 0.5 + k * 0.09 })));
  return scene;
}
