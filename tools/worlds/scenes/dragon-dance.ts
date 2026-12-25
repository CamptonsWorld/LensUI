import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, comes, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

const [WIDE, DEEP] = [2.2, 1.56];
const GATE = -1.14;
const PIECES = 8;

/** Where the dragon winds, from its neck to the tip of its tail, which is still under the gate. */
const BENDS: [number, number][] = [[1.24, 0.74], [0.68, 0.46], [0.04, 0.62], [-0.62, 0.72], [-1.16, 0.4], [-1.06, -0.16], [-0.5, -0.36], [-0.04, -0.68], [0.02, -1.2]];
const way = (t: number): Vec3 => {
  const u = clamp(t, 0, 1) * (BENDS.length - 1);
  const i = Math.min(Math.floor(u), BENDS.length - 2);
  const f = u - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => BENDS[clamp(i + k, 0, BENDS.length - 1)]);
  const [x, z] = ([0, 1] as const).map((k) => b[k] + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k]))));
  return [x, 0.71 + 0.07 * Math.sin(t * 17), z];
};
const thick = (t: number) => 0.13 * (1 - 0.62 * t ** 3);
const STEPS = Array.from({ length: 321 }, (_, i) => way(i / 320));
const nearest = (x: number, z: number) => STEPS.reduce((best, p, i) => (flat(p[0] - x, p[2] - z) < flat(STEPS[best][0] - x, STEPS[best][2] - z) ? i : best), 0) / 320;

export function dragonDance(): Scene {
  const scene = new Scene("dragon-dance", "Dragon dance", { rock: "#8C7FA6", grass: "#3FB98A", wall: "#FFD6AC", roof: "#FF8A3C", wood: "#A4553A", water: "#3E9BEA", light: "#FFD25E", pine: "#1F8C86", cloth: "#E2333F", bloom: "#FF6F9C", metal: "#9FAACB", snow: "#FFF6E8" });
  scene.about = "A dragon of silk and bamboo winds past the gate, and the strings of firecrackers are still waiting.";
  scene.words = "chinese lunar new year lion dance drum cymbals lantern firecracker festival parade spring street party buns cat pearl";
  scene.view = { yaw: 0.3, pitch: 0.35, distance: 17.5, target: [0, 0.5, 0] };
  scene.light = "night";
  scene.lampColour = "#FFC98A";
  scene.air.rise = [1.25, 0.62, 2, 1.4];
  scene.sky = skyLike("light-gallery-beam", { stops: ["#2B0B3C", "#641650", "#C22F55", "#FF8A5A", "#FFEBB8"], handles: [{ x: 0.24, y: 0.3 }, { x: 0.86, y: 0.62 }] });
  const kit = new Kit(scene, 2027);
  const [red, gold, teal, white, black, stone, wood, orange, blue, pink, skin, lit, silver, paper, sky] = [kit.mat("cloth", { glow: 0.5 }), kit.mat("gold", { surface: "light", gain: 0.92, glow: 0.62 }), kit.mat("pine", { gain: 1.15, glow: 0.5 }), kit.mat("white", { glow: 0.55 }), kit.mat("black"), kit.mat("stone", { glow: 0.36 }), kit.mat("wood", { glow: 0.4 }), kit.mat("roof", { glow: 0.55 }), kit.mat("blue", { surface: "water", gain: 0.95, glow: 0.45 }), kit.mat("bloom", { glow: 0.5 }), kit.mat("skin", { surface: "wall", gain: 1.05, glow: 0.88 }), kit.mat("lit"), kit.mat("metal", { glow: 0.4 }), kit.mat("paper", { surface: "cloth", gain: 1.2, glow: 1, group: 0 }), kit.mat("sky", { surface: "roof", gain: 1.2, glow: 1 })];
  const crowd = (coat: number, o: { wave?: boolean; hat?: "cap" | "straw" | "hood" | "none"; hatMat?: number } = {}) => person(kit, { coat, legs: "dark", skin, hat: "cap", ...o });

  // ── the square, with scraps of red paper on it ──
  scene.add(box(0, -0.12, 0, WIDE, 0.12, DEEP, 0.03), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: stone, tone: fract((y + 9) / 0.08) < 0.14 ? 0.5 : 0.72 + 0.1 * noise(x * 5, y * 5, z * 5) };
    const row = Math.floor((z + 9) / 0.23);
    const along = (x + (row % 2) * 0.17 + 9) / 0.34;
    if (Math.abs(flat(x, z - 0.35) - 1.2) < 0.03) return { mat: gold, tone: 0.8 };
    return { mat: stone, tone: fract((z + 9) / 0.23) < 0.08 || fract(along) < 0.055 ? 0.66 : 0.95 + 0.13 * noise(row * 3.1, Math.floor(along) * 1.7, 2) };
  });
  for (let i = 0; i < 150; i += 1) {
    const [a, r] = [kit.rnd() * Math.PI * 2, Math.sqrt(kit.rnd())];
    scene.disc({ at: [Math.cos(a) * r * 1.5, 0.014, -0.45 + Math.sin(a) * r * 0.9], faces: [kit.between(-0.3, 0.3), 1, kit.between(-0.3, 0.3)], r: 0.019, mat: i % 7 ? red : gold, light: [0.9, 0.7, 0.4, 0] });
  }

  // ── the gate ──
  /** A tiled roof whose corners turn up. */
  const eaves = (w: number, d: number, h: number): Thing => {
    const lift = (x: number, z: number) => 0.13 * (Math.abs(x) / w) ** 4 * (0.35 + 0.65 * (Math.abs(z) / d));
    return new Thing()
      .add(shape((x, y, z) => Math.max(Math.abs(y - h * Math.max(0, 1 - Math.abs(z) / d) ** 1.45 - lift(x, z)) - 0.03, Math.abs(x) - w, Math.abs(z) - d) * 0.6, [0, h / 2, 0], flat(w, d) + h), (x, _y, z) => (Math.abs(z) > d - 0.035 ? { mat: gold, tone: 0.95 } : { mat: teal, tone: fract((x + 9) / 0.082) < 0.42 ? 1.2 : 0.78 }))
      .add(shape((x, y, z) => Math.max(flat(y - h - 0.035 - 0.16 * (Math.abs(x) / w) ** 5, z) - 0.035, Math.abs(x) - w - 0.02) * 0.7, [0, h + 0.08, 0], w + 0.2), { mat: gold, tone: 0.95 })
      .add(box(0, -0.035, 0, w * 0.82, 0.04, d * 0.4), (x) => ({ mat: fract((x + 9) / 0.1) < 0.5 ? blue : gold, tone: 0.9 }));
  };
  const painted = (x: number, y: number) => {
    const d = Math.abs(fract((x + 9) / 0.18) - 0.5) + Math.abs(fract((y + 0.025) / 0.1) - 0.5) * 0.9;
    return d < 0.24 ? { mat: gold, tone: 1 } : { mat: d < 0.36 ? red : blue, tone: 0.95 };
  };
  for (const s of [-1, 1]) for (const [x, h] of [[0.54, 1.34], [1.16, 1.02]]) {
    scene.add(cylinder(s * x, h / 2, GATE, 0.062, h / 2), { mat: red, tone: 1.02 });
    scene.add(box(s * x, 0.075, GATE, 0.105, 0.075, 0.105, 0.03), { mat: stone, tone: 1.1 });
  }
  scene.add(together(box(0, 1.1, GATE, 0.62, 0.045, 0.045), box(0, 1.31, GATE, 0.62, 0.04, 0.045), box(-0.85, 0.82, GATE, 0.35, 0.04, 0.04), box(0.85, 0.82, GATE, 0.35, 0.04, 0.04), box(-0.85, 0.99, GATE, 0.35, 0.036, 0.04), box(0.85, 0.99, GATE, 0.35, 0.036, 0.04)), (x, y) => painted(x, y));
  scene.add(box(0, 1.205, GATE + 0.03, 0.25, 0.085, 0.035, 0.01), (x, y) => {
    const [a, b] = [Math.abs(x), Math.abs(y - 1.205)];
    if (a > 0.225 || b > 0.063) return { mat: gold, tone: 1 };
    return { mat: flat(x, y - 1.205) < 0.05 ? gold : red, tone: 1 };
  });
  scene.put(eaves(0.82, 0.27, 0.2), [0, 1.4, GATE]);
  for (const s of [-1, 1]) scene.put(eaves(0.44, 0.22, 0.15), [s * 1.02, 1.08, GATE]);
  const lanternAt = (at: Vec3, r: number, halo: number) => {
    const lantern = new Thing()
      .add(capsule([0, 0, 0], [0, -0.07, 0], 0.011), black)
      .add(ellipsoid(0, -0.07 - r * 0.86, 0, r * 1.12, r * 0.86, r * 1.12), (x, _y, z) => ({ mat: paper, tone: fract((Math.atan2(z, x) / Math.PI) * 5) < 0.2 ? 0.72 : 1.05 }), { shadow: false })
      .add(together(cylinder(0, -0.07, 0, r * 0.45, 0.018), cylinder(0, -0.07 - r * 1.72, 0, r * 0.45, 0.018), pole([0, -0.07 - r * 1.75, 0], [0, -0.17 - r * 1.75, 0], 0.012, 0.03)), { mat: gold, tone: 1 });
    if (halo) lantern.lamp([0, -0.07 - r * 0.86, 0], { reach: r * 8, power: 1, halo, group: 0 });
    scene.put(lantern, at);
  };
  for (const s of [-1, 1]) {
    lanternAt([s * 0.85, 0.79, GATE + 0.02], 0.12, 0.42);
    lanternAt([s * 0.76, 1.36, GATE + 0.24], 0.1, 0.34);
  }

  // ── two shops ──
  const shop = (wall: number) => new Thing()
    .add(box(0, 0.48, 0, 0.42, 0.48, 0.28), (x, y, z, nx, ny) => {
      if (ny > 0.5) return wood;
      const side = Math.abs(nx) > 0.6;
      const u = side ? z : x;
      if (Math.abs(u) > (side ? 0.23 : 0.37) || Math.abs(y - 0.5) < 0.035 || y > 0.92) return { mat: red, tone: 0.92 };
      const round = flat(Math.abs(u) - (side ? 0.1 : 0.19), y - 0.72);
      if (round < 0.13) return round > 0.095 ? { mat: red, tone: 0.8 } : { mat: lit, tone: 0.86 };
      if (y < 0.4 && Math.abs(u) < (side ? 0.15 : 0.28)) return Math.abs(u) > (side ? 0.11 : 0.24) || (!side && Math.abs(u) < 0.03) ? { mat: red, tone: 0.8 } : { mat: lit, tone: 0.8 };
      return { mat: wall, tone: 1 };
    })
    .with(eaves(0.56, 0.4, 0.24), [0, 0.99, 0])
    .add(shape((x, y, z) => Math.max(Math.abs(y - 0.55 + (z - 0.28) * 0.45) - 0.018, Math.abs(x) - 0.42, 0.27 - z, z - 0.48) * 0.8, [0, 0.5, 0.38], 0.45), (x) => ({ mat: fract((x + 9) / 0.14) < 0.5 ? orange : white, tone: 1 }));
  scene.put(shop(white), [-1.72, 0, -0.86], { yaw: 0.42 });
  scene.put(shop(blue), [1.72, 0, -0.88], { yaw: -0.2 });

  // ── firecrackers ──
  const strings = [-0.33, 0.33];
  const crackers: Vec3[] = strings.flatMap((x) => Array.from({ length: 14 }, (_, k): Vec3 => [x, 1.02 - k * 0.056, GATE + 0.03]));
  for (const x of strings) scene.add(capsule([x, 1.07, GATE + 0.03], [x, 0.26, GATE + 0.03], 0.01), gold, { shadow: false });
  crackers.forEach(([x, y, z], k) => scene.add(together(capsule([x - 0.012, y, z + 0.01], [x - 0.052, y - 0.026, z + 0.02], 0.017), capsule([x + 0.012, y, z + 0.01], [x + 0.052, y - 0.026, z + 0.02], 0.017)), { mat: k % 14 === 13 ? gold : red, tone: 1.15 }, { shadow: false }));
  const crackle = burstOf(scene, { speed: 0.85, gravity: 1.1, seconds: 3.4 }, crackers.flatMap((at, k) => Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4 + k;
    return { at: [at[0], at[1], at[2] + 0.05] as Vec3, faces: [Math.cos(a), Math.sin(a) + 0.35, 0.7] as Vec3, r: 0.019 + 0.012 * (i % 3), mat: [gold, red, white, orange][(i + k) % 4], start: 1 - (k % 14) / 14 };
  })));
  const puffs = scene.burst({ at: [0, 0.45, GATE + 0.12], count: 34, mat: [white, silver], r: 0.045, speed: 0.4, gravity: -0.12, seconds: 3.6, spread: 1.1, wide: 0.22, way: [0, 0.8, 0.6] });

  // ── the dragon: a neck and a head, a jaw, and six lengths of silk with someone under each ──
  const silk = (x: number, y: number, z: number) => {
    const t = nearest(x, z);
    const [[cx, cy, cz], [ax, , az], r] = [way(t), way(t + 0.01), thick(t)];
    if (y - cy < -0.62 * r) return { mat: white, tone: fract(t * 62) < 0.3 ? 0.75 : 1 };
    const side = ((x - cx) * (az - cz) - (z - cz) * (ax - cx)) / (flat(ax - cx, az - cz) || 1);
    const row = Math.floor(t * 50);
    const scale = flat(fract(t * 50) * 0.95 - 0.12, (fract(Math.atan2(side, y - cy) / 0.68 + (row % 2) * 0.5) - 0.5) * 1.3);
    return scale > 0.62 ? { mat: red, tone: 0.95 } : { mat: gold, tone: scale > 0.42 ? 0.84 : 1.04 };
  };
  const under = (part: number, at: Vec3, up: number, coat: number, yaw: number) => {
    scene.put(new Thing()
      .with(person(kit, { coat, legs: gold, skin, hat: "none", wave: true }), [0, 0, 0], 0, 1.04)
      .add(ellipsoid(0, 0.42, -0.01, 0.06, 0.036, 0.058), (_x, y) => ({ mat: y < 0.418 ? red : black, tone: 1.1 }))
      .add(pole([0.13, 0.36, 0.02], [0.03, up, 0], 0.013), wood), at, { yaw, part });
  };
  const body = Array.from({ length: PIECES }, (_, k) => {
    const [from, to] = [k / PIECES, (k + 1) / PIECES];
    const mid = way((from + to) / 2);
    const part = scene.part({ pivot: [mid[0], 0, mid[2]], move: [0, 0.028, 0], beats: 9, start: k * 0.12 });
    const steps = 6;
    const at = (i: number) => from + ((to - from) * i) / steps;
    scene.add(together(...Array.from({ length: steps }, (_v, i) => pole(way(at(i)), way(at(i + 1) + 0.006), thick(at(i)), thick(at(i + 1))))), silk, { part });
    scene.add(together(...Array.from({ length: 7 }, (_v, i) => {
      const t = from + ((to - from) * (i + 0.5)) / 7;
      const [x, y, z] = way(t);
      const back = way(t + 0.02);
      return pole([x, y + thick(t) - 0.01, z], [mix(x, back[0], 0.5), y + thick(t) + 0.08 * (1 - 0.4 * t), mix(z, back[2], 0.5)], 0.028, 0.006);
    })), { mat: teal, tone: 1.15 }, { part, shadow: false });
    if (k === PIECES - 1) scene.add(together(...[-0.5, 0, 0.5].map((a) => pole(way(1), [way(1)[0] + a * 0.16, way(1)[1] + 0.1 + (a ? 0 : 0.07), way(1)[2] - 0.15], 0.036, 0.008))), { mat: orange, tone: 1.1 }, { part });
    const ahead = way((from + to) / 2 - 0.02);
    under(part, [mid[0], 0.03, mid[2]], mid[1] - 0.1, k % 2 ? red : blue, Math.atan2(ahead[0] - mid[0], ahead[2] - mid[2]));
    return part;
  });

  const HEAD: Vec3 = [1.46, 0.88, 0.9];
  const [YAW, BIG] = [0.86, 1.36];
  // The head looks round for whoever points, as far as its neck lets it.
  const nod = { move: [0, 0.028, 0] as Vec3, beats: 9, start: 0.87, watch: { front: [Math.sin(YAW), 0, Math.cos(YAW)] as Vec3, most: 0.4, upright: true as const } };
  const head = scene.part({ pivot: HEAD, ...nod });
  const jaw = scene.part({ pivot: [HEAD[0], HEAD[1] - 0.1, HEAD[2]], axis: [Math.cos(YAW), 0, -Math.sin(YAW)], ...nod });
  scene.add(pole(way(0.01), [HEAD[0] - 0.03, HEAD[1] - 0.01, HEAD[2] - 0.02], 0.13, 0.135), silk, { part: head });
  const pair = (of: (s: number) => ReturnType<typeof sphere>) => together(of(-1), of(1));
  const dragonHead = new Thing()
    .add(melted(0.045, ellipsoid(0, 0.02, 0, 0.13, 0.115, 0.14), ellipsoid(0, 0.0, 0.17, 0.095, 0.052, 0.12), ellipsoid(0, 0.048, 0.265, 0.072, 0.036, 0.042)), (x, y, z) => {
      if (y < -0.025) return { mat: red, tone: 1.05 };
      if (z > 0.08 && Math.abs(x) < 0.02) return { mat: orange, tone: 1.05 };
      return { mat: gold, tone: fract((x * x * 4 + z) / 0.055) < 0.22 && z < 0.06 ? 0.8 : 1.05 };
    })
    .add(pair((s) => ellipsoid(s * 0.078, 0.128, 0.075, 0.056, 0.024, 0.06)), { mat: teal, tone: 1.2 })
    .add(pair((s) => sphere(s * 0.082, 0.088, 0.105, 0.046)), { mat: white, tone: 1.1 })
    .add(pair((s) => sphere(s * 0.097, 0.09, 0.138, 0.024)), black)
    .add(pair((s) => sphere(s * 0.038, 0.066, 0.3, 0.017)), { mat: red, tone: 0.8 })
    .add(pair((s) => together(cone(s * 0.066, -0.062, 0.235, 0.004, 0.02, 0.028), cone(s * 0.08, -0.058, 0.15, 0.004, 0.016, 0.022))), { mat: white, tone: 1.15 })
    .add(pair((s) => melted(0.02, pole([s * 0.06, 0.11, -0.03], [s * 0.1, 0.27, -0.17], 0.026, 0.014), pole([s * 0.088, 0.21, -0.11], [s * 0.17, 0.27, -0.09], 0.018, 0.011))), { mat: white, tone: 1.1 })
    .add(pair((s) => ellipsoid(s * 0.155, 0.055, -0.03, 0.055, 0.026, 0.045)), { mat: pink, tone: 1.1 })
    .add(pair((s) => together(pole([s * 0.06, 0.03, 0.27], [s * 0.17, 0.08, 0.34], 0.014, 0.012), pole([s * 0.17, 0.08, 0.34], [s * 0.26, 0.0, 0.31], 0.012, 0.008))), { mat: gold, tone: 1.1 });
  for (let i = 0; i < 13; i += 1) {
    const a = -0.5 + (i / 12) * (Math.PI + 1);
    dragonHead.add(pole([Math.cos(a) * 0.105, 0.01 + Math.sin(a) * 0.095, -0.06], [Math.cos(a) * 0.215, 0.01 + Math.sin(a) * 0.2, -0.2 - 0.03 * (i % 2)], 0.034, 0.009), { mat: i % 2 ? red : orange, tone: 1.1 });
  }
  scene.put(dragonHead, HEAD, { yaw: YAW, size: BIG, part: head });
  scene.put(new Thing()
    .add(melted(0.015, ellipsoid(0, -0.11, 0.15, 0.076, 0.026, 0.125), ellipsoid(0, -0.085, 0.03, 0.07, 0.035, 0.05)), { mat: gold, tone: 0.95 })
    .add(ellipsoid(0, -0.088, 0.17, 0.042, 0.013, 0.1), { mat: pink, tone: 1.2 })
    .add(pair((s) => cone(s * 0.055, -0.068, 0.245, 0.017, 0.004, 0.022)), { mat: white, tone: 1.15 })
    .add(together(...[-0.045, 0, 0.045].map((x) => pole([x, -0.125, 0.19], [x * 1.3, -0.245, 0.14], 0.024, 0.007))), { mat: white, tone: 1.05 }), HEAD, { yaw: YAW, size: BIG, part: jaw });
  under(head, [HEAD[0] - 0.06, 0.03, HEAD[2] - 0.05], 0.74, red, YAW);
  const confetti = scene.burst({ at: [HEAD[0] + 0.3, HEAD[1], HEAD[2] + 0.26], count: 90, mat: [red, white, blue, pink, gold, sky], r: 0.027, speed: 1.25, gravity: 1.1, seconds: 2.4, spread: 0.45, wide: 0.04, way: [0.45, 0.6, 0.75] });

  // ── a young one of paper, blue still, that flies to whoever points ──
  const YOUNG: Vec3 = [-0.9, 1.3, 1.42];
  const SMALL = 0.62;
  const youngHead = new Thing()
    .add(melted(0.045, ellipsoid(0, 0.02, 0, 0.13, 0.115, 0.14), ellipsoid(0, 0.0, 0.17, 0.095, 0.052, 0.12), ellipsoid(0, 0.048, 0.265, 0.072, 0.036, 0.042)), (x, y, z) => (y < -0.025 ? { mat: white, tone: 1.05 } : { mat: blue, tone: fract((x * x * 4 + z) / 0.055) < 0.22 && z < 0.06 ? 0.8 : 1.1 }))
    .add(pair((s) => sphere(s * 0.086, 0.09, 0.105, 0.052)), { mat: white, tone: 1.1 })
    .add(pair((s) => sphere(s * 0.1, 0.094, 0.14, 0.028)), black)
    .add(pair((s) => pole([s * 0.06, 0.11, -0.03], [s * 0.1, 0.27, -0.17], 0.028, 0.014)), { mat: gold, tone: 1.1 })
    .add(pair((s) => pole([s * 0.06, 0.03, 0.27], [s * 0.2, 0.09, 0.33], 0.015, 0.01)), { mat: gold, tone: 1.1 })
    .add(ellipsoid(0, -0.075, 0.13, 0.07, 0.026, 0.11), { mat: pink, tone: 1.05 });
  for (let i = 0; i < 9; i += 1) {
    const a = -0.4 + (i / 8) * (Math.PI + 0.8);
    youngHead.add(pole([Math.cos(a) * 0.1, 0.01 + Math.sin(a) * 0.09, -0.06], [Math.cos(a) * 0.21, 0.01 + Math.sin(a) * 0.195, -0.2], 0.036, 0.01), { mat: i % 2 ? sky : pink, tone: 1.1 });
  }
  const { who: young } = comes(scene, youngHead, YOUNG, { yaw: 1.2, size: SMALL, rocks: 0.05, bobs: 0.035, beats: 8, from: [-2.0, 0.85, 1.42], to: [2.0, 1.7, 1.46], speed: 1.9, strolls: 7 });
  for (let k = 1; k <= 8; k += 1) {
    const gap = 0.03 + k * 0.082;
    const at: Vec3 = [YOUNG[0] - Math.sin(1.2) * gap, YOUNG[1], YOUNG[2] - Math.cos(1.2) * gap];
    const who = scene.follower({ home: at, front: [Math.sin(1.2), 0, Math.cos(1.2)], after: { who: young, gap } });
    const part = scene.part({ pivot: at, move: [0, 0.035, 0], beats: 8, start: -k * 0.75, with: { who } });
    const r = 0.072 * (1 - 0.72 * (k / 8) ** 2);
    const piece = new Thing().add(ellipsoid(0, 0, 0, r, r, 0.066), (_x, y, z) => (y < -r * 0.45 ? { mat: white, tone: 1 } : { mat: blue, tone: fract(z / 0.045 + k * 0.4) < 0.25 ? 0.8 : 1.1 })).add(pole([0, r - 0.01, 0.01], [0, r + 0.05 * (1 - k / 11), -0.045], 0.024, 0.006), { mat: k % 2 ? pink : sky, tone: 1.1 });
    if (k === 8) piece.add(together(...[-1, 0, 1].map((a) => pole([0, 0, -0.03], [a * 0.075, 0.02 + (a ? 0 : 0.03), -0.17], 0.026, 0.007))), { mat: sky, tone: 1.1 });
    scene.put(piece, at, { yaw: 1.2, part });
  }

  // ── the pearl it is after ──
  const BEARER: Vec3 = [2.02, 0, 1.36];
  const pearl = scene.part({ pivot: BEARER, axis: [0, 0, 1], swing: 0.06, beats: 5, near: { reach: 0.3, at: [BEARER[0] + 0.06, 0.7, BEARER[2]], move: [0, 0.1, 0] } });
  scene.put(new Thing()
    .with(person(kit, { coat: gold, legs: red, skin, hat: "none", wave: true }), [0, 0, 0], -0.5, 1.04)
    .add(ellipsoid(0, 0.425, -0.008, 0.06, 0.034, 0.06), { mat: black, tone: 1.1 })
    .add(pole([0.13, 0.3, 0.05], [0.08, 0.76, 0.02], 0.013), wood)
    .add(sphere(0.08, 0.84, 0.02, 0.082), { mat: kit.mat("pearl", { surface: "snow", gain: 1.05, glow: 0.95 }), tone: 1.05 })
    .add(together(...Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      return pole([0.08 + Math.cos(a) * 0.08, 0.84 + Math.sin(a) * 0.08, 0], [0.08 + Math.cos(a + 0.35) * 0.15, 0.84 + Math.sin(a + 0.35) * 0.15, 0], 0.022, 0.006);
    })), { mat: sky, tone: 1.05 }), BEARER, { part: pearl });
  const sparkle = scene.burst({ at: [BEARER[0] + 0.08, 0.86, BEARER[2]], count: 40, mat: [gold, white], r: 0.022, speed: 0.8, gravity: 0.5, seconds: 1.7, spread: Math.PI, wide: 0.08 });

  // ── drum and cymbals ──
  const DRUM: Vec3 = [0.98, 0.31, 1.3];
  const [tip, slope]: [Vec3, number] = [[1, 0, 0], 0.95];
  scene.add(tipped(cylinder(...DRUM, 0.21, 0.13, 0.035), DRUM, tip, slope), (x, y, z) => {
    const up = (y - DRUM[1]) * Math.cos(slope) + (z - DRUM[2]) * Math.sin(slope);
    const out = flat(x - DRUM[0], (z - DRUM[2]) * Math.cos(slope) - (y - DRUM[1]) * Math.sin(slope));
    if (up > 0.105 && out < 0.18) return Math.abs(out - 0.085) < 0.026 ? { mat: red, tone: 1.05 } : { mat: white, tone: 1.02 };
    return Math.abs(Math.abs(up) - 0.095) < 0.022 ? { mat: gold, tone: 1 } : { mat: red, tone: 1.05 };
  });
  scene.add(together(...[-1, 1].flatMap((s) => [pole([DRUM[0] + s * 0.17, 0.01, DRUM[2] + 0.13], [DRUM[0] + s * 0.2, 0.3, DRUM[2] - 0.02], 0.024), pole([DRUM[0] + s * 0.17, 0.01, DRUM[2] - 0.16], [DRUM[0] + s * 0.2, 0.3, DRUM[2] - 0.02], 0.024)])), wood);
  const drummer = scene.part({ pivot: [DRUM[0], 0.12, DRUM[2] - 0.3], near: { reach: 0.32, at: [DRUM[0], DRUM[1] + 0.1, DRUM[2] - 0.1], move: [0, 0.07, 0] } });
  scene.put(new Thing()
    .with(person(kit, { coat: white, legs: red, skin, hat: "none" }), [0, 0, 0], 0, 1.08)
    .add(cylinder(0, 0.425, 0.004, 0.066, 0.013), red)
    .add(ellipsoid(0, 0.445, -0.008, 0.058, 0.034, 0.058), { mat: black, tone: 1.1 })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.08, 0.29, 0.02], [s * 0.1, 0.36, 0.12], 0.022))), white)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.1, 0.36, 0.12], [s * 0.06, 0.42, 0.24], 0.014))), gold), [DRUM[0], 0.12, DRUM[2] - 0.3], { part: drummer });
  scene.add(box(DRUM[0], 0.06, DRUM[2] - 0.3, 0.14, 0.06, 0.1, 0.01), { mat: wood, tone: 1.05 });
  const boom = scene.burst({ at: [DRUM[0], DRUM[1] + 0.15, DRUM[2] + 0.16], count: 44, mat: [gold, red, white], r: 0.03, speed: 0.85, gravity: 0.9, seconds: 1.4, spread: 0.9, wide: 0.12, way: [0, 0.8, 0.5] });
  const CLASH: Vec3 = [0.54, 0, 1.3];
  const cymbals = scene.part({ pivot: CLASH, near: { reach: 0.28, at: [CLASH[0], 0.28, CLASH[2]], move: [0, 0.03, 0], turn: 0.3 } });
  scene.put(new Thing()
    .with(person(kit, { coat: orange, legs: red, skin, hat: "none" }), [0, 0, 0], 0, 1.05)
    .add(ellipsoid(0, 0.43, -0.008, 0.06, 0.036, 0.06), { mat: black, tone: 1.1 })
    .add(together(...[-1, 1].map((s) => tipped(cylinder(s * 0.045, 0.25, 0.13, 0.09, 0.012, 0.006), [s * 0.045, 0.25, 0.13], [0, 0, 1], Math.PI / 2 + s * 0.25))), { mat: gold, tone: 1.08 }), CLASH, { yaw: 0.2, part: cymbals });
  const ring = burstOf(scene, { speed: 0.7, gravity: 0, seconds: 1 }, Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * Math.PI * 2;
    return { at: [CLASH[0] + 0.03 + Math.cos(a) * 0.12, 0.27 + Math.sin(a) * 0.12, CLASH[2] + 0.2] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.15] as Vec3, r: 0.034, mat: i % 2 ? gold : white };
  }));

  // ── the lion on its poles ──
  const LION: Vec3 = [-1.92, 0.31, 1.14];
  const [stride, lionYaw] = [0.42, 1.0];
  for (const k of [0, 1, 2]) for (const s of [-1, 1]) {
    const [x, z] = [LION[0] + k * stride + s * 0.115 * Math.sin(lionYaw), LION[2] + s * 0.115 * Math.cos(lionYaw)];
    scene.add(together(pole([x, 0, z], [x, 0.28, z], 0.022), cylinder(x, 0.292, z, 0.07, 0.016, 0.006), cylinder(x, 0.012, z, 0.08, 0.012)), (_x, y) => (y > 0.27 ? { mat: red, tone: 1.1 } : { mat: silver, tone: fract(y / 0.09) < 0.5 ? 1.15 : 0.85 }));
  }
  const lion = scene.part({ pivot: LION, near: { reach: 0.32, at: [LION[0], LION[1] + 0.25, LION[2]], move: [0, 0.12, 0], turn: 0.3 } });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.2, 0.0, 0.088, 0.075, 0.12), ellipsoid(0, 0.19, -0.13, 0.085, 0.075, 0.09)), (x, _y, z) => ({ mat: [pink, white, orange][Math.floor((z + 9 + 0.3 * x * x) / 0.05) % 3], tone: 1.05 }))
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.045, 0.03, 0.115], [s * 0.042, 0.15, 0.08], 0.034), capsule([s * 0.045, 0.03, -0.115], [s * 0.042, 0.15, -0.12], 0.034)])), (_x, y) => ({ mat: y < 0.03 ? black : y < 0.075 ? white : pink, tone: 1.05 }))
    .add(ellipsoid(0, 0.315, 0.14, 0.125, 0.11, 0.1), (x, y, z) => (y < 0.275 && z > 0.18 ? { mat: red, tone: 1 } : flat(x, y - 0.33) > 0.1 ? { mat: white, tone: 1.05 } : { mat: pink, tone: 1.1 }))
    .add(together(ellipsoid(0, 0.262, 0.225, 0.085, 0.018, 0.045), ellipsoid(0, 0.225, 0.205, 0.075, 0.016, 0.045)), { mat: white, tone: 1.1 })
    .add(pair((s) => sphere(s * 0.055, 0.34, 0.225, 0.034)), { mat: white, tone: 1.1 })
    .add(pair((s) => sphere(s * 0.057, 0.342, 0.253, 0.017)), black)
    .add(pair((s) => ellipsoid(s * 0.058, 0.385, 0.21, 0.046, 0.018, 0.03)), { mat: gold, tone: 1 })
    .add(pair((s) => ellipsoid(s * 0.12, 0.39, 0.12, 0.034, 0.03, 0.022)), { mat: orange, tone: 1.05 })
    .add(cone(0, 0.45, 0.14, 0.03, 0.006, 0.045), { mat: gold, tone: 1.05 })
    .add(pole([0, 0.24, -0.2], [0, 0.35, -0.26], 0.03, 0.045), { mat: white, tone: 1.05 }), LION, { yaw: lionYaw, size: 1.12, part: lion });
  const leaps = 5.2;

  // ── the bun stall, a crowd, a cat, and children with lights ──
  const STALL: Vec3 = [-1.92, 0, 0.18];
  scene.add(together(box(STALL[0], 0.24, STALL[2], 0.2, 0.02, 0.15, 0.008), ...[-1, 1].flatMap((s) => [-1, 1].map((q) => pole([STALL[0] + s * 0.17, 0, STALL[2] + q * 0.12], [STALL[0] + s * 0.17, 0.23, STALL[2] + q * 0.12], 0.02)))), wood);
  const basket = (_x: number, y: number) => ({ mat: orange, tone: fract(y / 0.045) < 0.35 ? 0.72 : 1.1 });
  scene.add(cylinder(STALL[0], 0.32, STALL[2], 0.125, 0.06, 0.01), basket);
  scene.add(together(...Array.from({ length: 5 }, (_, i) => sphere(STALL[0] + Math.cos(i * 1.257) * 0.065, 0.395, STALL[2] + Math.sin(i * 1.257) * 0.065, 0.038))), { mat: white, tone: 1.05 });
  const lid = scene.part({ pivot: [STALL[0], 0.41, STALL[2]], axis: [0, 0, 1], near: { reach: 0.24, move: [-0.03, 0.04, 0], turn: 0.4, stays: 0.9 } });
  scene.add(melted(0.012, cylinder(STALL[0], 0.425, STALL[2], 0.13, 0.02, 0.01), sphere(STALL[0], 0.465, STALL[2], 0.024)), (_x, y) => ({ mat: orange, tone: y > 0.45 ? 0.7 : 1.15 }), { part: lid });
  const steam = scene.burst({ at: [STALL[0], 0.44, STALL[2]], count: 44, mat: white, r: 0.032, speed: 0.4, gravity: -0.16, seconds: 2.8, spread: 0.5, wide: 0.09, way: [0, 1, 0] });
  scene.put(crowd(teal, { hat: "cap", hatMat: white }), [-1.98, 0, -0.1], { yaw: 0.6 });

  const people: [number, number, number, number, boolean?][] = [[-0.72, -0.86, pink, 0.3], [0.44, -0.86, teal, 0.1, true], [0.78, -0.8, orange, -0.1], [-1.0, -0.72, orange, 0.4, true], [2.0, 0.02, teal, -0.9, true], [2.04, 0.36, pink, -0.9], [1.78, -0.2, orange, -0.6], [-1.86, -0.42, blue, 0.8]];
  people.forEach(([x, z, coat, yaw, wave], i) => scene.put(crowd(coat, { wave, hat: i % 3 ? "none" : "cap" }), [x, 0, z], { yaw, size: 0.92 + 0.14 * fract(i * 0.37), looks: 0.8 }));
  people.forEach(([x, z, , yaw], i) => { if (i % 3) scene.put(new Thing().add(ellipsoid(0, 0.4, -0.01, 0.062, 0.046, 0.06), { mat: i % 2 ? black : wood, tone: 1 }), [x, 0, z], { yaw, size: 0.92 + 0.14 * fract(i * 0.37) }); });

  const GIRL: Vec3 = [0.02, 0, 1.34];
  scene.put(new Thing()
    .with(person(kit, { coat: red, legs: "dark", skin, hat: "none", wave: true }), [0, 0, 0])
    .add(ellipsoid(0, 0.405, -0.012, 0.062, 0.046, 0.06), { mat: black, tone: 1.1 })
    .add(pair((s) => sphere(s * 0.07, 0.42, -0.01, 0.03)), { mat: black, tone: 1.1 })
    .add(capsule([0.13, 0.4, 0.02], [0.2, 0.55, 0.03], 0.008), silver), GIRL, { yaw: 0.2, size: 0.86 });
  const TIP: Vec3 = [GIRL[0] + 0.17, 0.48, GIRL[2] + 0.02];
  for (let i = 0; i < 16; i += 1) scene.disc({ at: [TIP[0] + kit.between(-0.045, 0.045), TIP[1] + kit.between(-0.045, 0.045), TIP[2] + kit.between(-0.03, 0.03)], faces: [0, 0.3, 1], r: 0.013, mat: i % 2 ? gold : white, moves: DISC.glint, start: i / 16, light: [1, 1, 0, 0] });
  const twirl = burstOf(scene, { speed: 0.12, gravity: 0.1, seconds: 2.4 }, Array.from({ length: 110 }, (_, i) => {
    const [a, u] = [(i / 110) * Math.PI * 6, i / 110];
    const r = 0.16 + 0.03 * Math.sin(i * 2.1);
    return { at: [TIP[0] - 0.02 + Math.cos(a) * r, TIP[1] + 0.07 + Math.sin(a) * r, TIP[2] + 0.05] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.6] as Vec3, r: 0.019 + 0.01 * (i % 2), mat: i % 3 ? gold : white, start: u };
  }));

  const BOY: Vec3 = [-0.6, 0, 1.36];
  scene.put(person(kit, { coat: blue, legs: "dark", skin, hat: "cap", hatMat: red, wave: true }), BOY, { yaw: 0.4, size: 0.86 });
  const KITE: Vec3 = [BOY[0] + 0.12, 0.38, BOY[2] - 0.04];
  const floating = scene.part({ pivot: KITE, axis: [0, 0, 1], near: { reach: 0.24, at: [KITE[0], KITE[1] + 0.1, KITE[2]], move: [0, 0.14, 0] } });
  scene.add(melted(0.03, cone(KITE[0], KITE[1] + 0.1, KITE[2], 0.062, 0.088, 0.08), sphere(KITE[0], KITE[1] + 0.17, KITE[2], 0.07)), (_x, y) => ({ mat: sky, tone: 1.05 - 1.3 * (y - KITE[1]) }), { part: floating, shadow: false });
  scene.add(cylinder(KITE[0], KITE[1] + 0.02, KITE[2], 0.062, 0.012), { mat: red, tone: 1 }, { part: floating, shadow: false });

  // ── what a person can touch ──
  const jolt = (part: number, times: number, apart: number, height: number, turn: number) => Array.from({ length: times }, (_, i) => act.hop(part, apart * 0.9, height, { turn: i % 2 ? turn : -turn, after: i * apart }));
  const wave = (from: number, height: number, seconds: number) => [act.hop(head, seconds, height * 0.7, { after: from }), act.hop(jaw, seconds, height * 0.7, { after: from }), ...body.map((part, k) => act.hop(part, seconds, height, { after: from + (k + 1) * 0.14 }))];
  const to: Vec3 = [0.14, 0.02, 0.12];
  scene.spot("Chase the golden pearl", [BEARER[0] + 0.06, 0.82, BEARER[2]], 0.19, act.hop(pearl, 0.7, 0.22), act.hop(pearl, 0.7, 0.22, { after: 0.8 }), act.burst(sparkle, 0.2), act.bow(head, 1.6, to, 0.3), act.bow(jaw, 1.6, to, 0.3), act.swing(jaw, 1.8, { turn: 0.4, after: 0.3 }), ...body.map((part, k) => act.hop(part, 0.9, 0.1, { after: 0.4 + k * 0.14 })));
  scene.spot("Make the small dragon loop", { who: young, at: YOUNG }, 0.2, act.spin({ who: young, through: [YOUNG[0], YOUNG[1] + 0.26, YOUNG[2]], along: [0, 0, 1] }, 1.7, 2));
  scene.spot("Twirl the sparkler", TIP, 0.13, act.burst(twirl));
  scene.spot("Let go of the paper lantern", [KITE[0], KITE[1] + 0.1, KITE[2]], 0.14, act.go(floating, 9, { move: [0.5, 2.9, -1.2], turn: 0.2 }));
  scene.spot("Lift the lid off the buns", [STALL[0], 0.42, STALL[2]], 0.17, act.go(lid, 2.8, { move: [-0.12, 0.2, 0], turn: 0.7 }), act.burst(steam, 0.3));
  scene.spot("Clash the cymbals", [CLASH[0], 0.28, CLASH[2]], 0.19, ...jolt(cymbals, 3, 0.55, 0.07, 0.2), act.burst(ring, 0.1), act.burst(ring, 0.65), act.burst(ring, 1.2));
  scene.spot("Beat the big red drum", [DRUM[0], DRUM[1] + 0.06, DRUM[2]], 0.28, ...jolt(drummer, 8, 0.24, 0.07, 0.16), act.burst(boom, 0.05), act.burst(boom, 0.9), act.burst(boom, 1.6));
  scene.spot("Let the dragon spit out confetti", HEAD, 0.32, act.go(jaw, 2.6, { turn: 0.5 }), act.burst(confetti, 0.5), act.hop(head, 2.6, 0.07), act.hop(jaw, 2.6, 0.07));
  scene.spot("Let the lion jump the poles", [LION[0] + 0.03, LION[1] + 0.25, LION[2]], 0.26, ...roundTrip(lion, leaps, [stride * 2, 0, 0]), ...[0, leaps * 0.19, leaps * 0.62, leaps * 0.81].map((after) => act.hop(lion, leaps * 0.19, 0.26, { after })));
  scene.spot("Set off the firecrackers", [strings[1], 0.72, GATE + 0.05], 0.24, act.burst(crackle), act.burst(puffs, 0.7), act.burst(crackle, 1.5));
  scene.spot("Switch the lanterns on the gate", [0.85, 0.62, GATE], 0.26, act.lamps(0));
  scene.spot("Run a wave through the dragon", way(0.36), 0.5, ...wave(0, 0.26, 0.9), ...wave(1.3, 0.2, 0.9));
  return scene;
}
