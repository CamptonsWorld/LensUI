import { dogOf, running } from "../animals";
import { Drawing, inPixels, looped, PIXEL } from "../drawing";
import { burstOf, leaning, NOTE, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

type Point = [number, number];
/** The wall with the paintings, and the opening it is seen through. */
const WALL = -0.7;
const OPEN = { half: 2.46, high: 2.42 };

export function paintedCave(): Scene {
  const scene = new Scene("painted-cave", "Painted cave", { rock: "#9A7458", grass: "#3F6656", wall: "#EBCDA0", roof: "#A8382A", wood: "#6B432B", water: "#5FA3B8", light: "#EBA23C", pine: "#2C2426", cloth: "#CE6434", bloom: "#D9966C", metal: "#8D8B90", snow: "#F6F1E6" });
  scene.about = "Your pointer is a torch in this cave: hunters painted on the wall run after it, and the deer run from them.";
  scene.words = "cave painting stone age ice age prehistoric lascaux ochre mammoth bull horses deer hunters handprint wolf cub fire bats history torch";
  scene.view = { yaw: 0, pitch: 0.17, distance: 17, target: [0, 1.16, 0] };
  scene.turn = 0.26;
  scene.light = "night";
  scene.torch = 2.2;
  scene.key = [-0.42, 0.62, 0.7];
  scene.lampColour = "#FFB262";
  scene.sky = skyLike("look-dune-dusk", { handles: [{ x: 0.82, y: 0.2 }, { x: 0.5, y: 0.66 }], stops: [{ pos: 0, color: "#1B2338" }, { pos: 0.17, color: "#2C3A58" }, { pos: 0.33, color: "#4A5C82" }, { pos: 0.5, color: "#7F93B4" }, { pos: 0.6, color: "#0F1730" }, { pos: 0.86, color: "#40568A" }, { pos: 1, color: "#E9F0FF" }], params: { a: 4, b: 0.5, c: 0.32, d: 0.1 }, loop: 40 });
  const kit = new Kit(scene, 17000);
  const lime = kit.mat("limestone", { surface: "wall", gain: 0.94, glow: 0.56, grain: 0.05 });
  const rock = kit.mat("cave rock", { surface: "rock", gain: 1.1, glow: 0.1, grain: 0.12 });
  const paint = (name: string, surface: "light" | "roof" | "pine" | "wall" | "cloth", gain: number, glow = 0.44) => kit.mat(name, { surface, gain, glow, grain: 0.12 });
  const [ochre, red, coal, chalk, rust] = [paint("ochre", "light", 0.7), paint("red ochre", "roof", 0.98), paint("charcoal", "pine", 0.9), paint("chalk", "wall", 1.12, 0.92), paint("rust", "cloth", 0.84)];
  // Those who run along the wall are lit as if they stood in the light all the time, so their colours are deeper.
  const [ochre2, red2, coal2, chalk2, rust2] = [paint("running ochre", "light", 0.5, 0.3), paint("running red", "roof", 0.62, 0.3), paint("running charcoal", "pine", 0.6, 0.3), paint("running chalk", "wall", 0.86, 0.6), paint("running rust", "cloth", 0.56, 0.3)];
  kit.mat("fire", { surface: "light", gain: 0.82, glow: 0.72 });
  kit.mat("pine", { surface: "grass", gain: 0.95 });
  const [skin, fur, pelt, hair, snow, ice] = [kit.mat("skin", { surface: "bloom", gain: 1.05, glow: 0.2 }), kit.mat("fur", { surface: "wood", gain: 1.35, glow: 0.12 }), kit.mat("pelt", { surface: "metal", gain: 1.1, glow: 0.12 }), kit.mat("dark", { surface: "pine", gain: 1.3, glow: 0.12 }), kit.mat("snow"), kit.mat("ice")];
  const wood = kit.mat("wood", { gain: 1.4 });

  // ── the rock, cut open so that you see into the cave ──
  const top = (x: number) => OPEN.high * Math.sqrt(Math.max(0, 1 - Math.abs(x / 2.66) ** 3.4)) + 0.06 * noise(x * 2.6, 3, 1);
  const hill = uneven(ellipsoid(0, 0.1, -0.55, 3.2, 3.02, 1.35), 0.15, 1.25, 9);
  const shell = shape((x, y, z) => Math.max(hill.dist(x, y, z), -0.12 - y), [0, 1.5, -0.55], 3.8);
  const hollow = shape((x, y, z) => Math.max(Math.abs(x) - OPEN.half - 0.07 * noise(y * 2.4, 5, z * 2) + 0.16 * step(0.5, 0, y), y - top(x), -y, WALL - z), [0, 1, 0.6], 4);
  const ground = shape((x, y, z) => Math.max(flat(x / 3.42, (z - 0.05) / 1.32) - 1 - 0.05 * noise(x * 2, 1, z * 2), y - 0.03 * noise(x * 2.2, 2, z * 2.2) * step(2.3, 2.9, Math.max(Math.abs(x), (z - 0.1) * 2.8)), -0.42 - y) * 0.7, [0, -0.2, 0.05], 3.8);
  scene.add(without(shell, hollow), (x, y, z, _nx, up, front) => {
    const layer = 0.9 + 0.12 * Math.sin(y * 13 + 2.6 * noise(x * 1.2, y, z)) + 0.1 * noise(x * 5, y * 5, z * 5);
    if (front < -0.35) return null;
    if (up > 0.36 + 0.2 * noise(x * 3, y * 3, z * 3) && y > (Math.abs(x) < OPEN.half ? 2.4 : 0.1) || y > 2.54 + 0.05 * Math.sin(x * 9) + 0.06 * noise(x * 3, 1, 1)) return { mat: snow, tone: 1 };
    if (z < WALL + 0.02 && front > 0.5) {
      const crack = Math.abs(noise(x * 1.5 + 4, y * 1.9, 2)) < 0.02 || Math.abs(noise(x * 1.1, y * 1.3 + 7, 6)) < 0.014;
      return { mat: lime, tone: (crack ? 0.72 : 0.96 + 0.07 * noise(x * 3, y * 3, 1)) - 0.16 * step(0.45, 0, y) - (noise(x * 1.7, y * 2.2, 8) > 0.45 ? 0.07 : 0) };
    }
    return { mat: rock, tone: Math.abs(x) < OPEN.half && y < OPEN.high ? 0.82 * layer : layer };
  });
  scene.add(ground, (x, y, z, _nx, up, front) => (front < -0.5 ? null : up > 0.4 && Math.max(Math.abs(x) - 2.42, (z - 1.0) * 1.6) > 0.1 * noise(x * 4, 1, z * 4) ? { mat: snow, tone: 1 } : up > 0.6 ? { mat: rock, tone: 0.98 + 0.12 * noise(x * 4, 1, z * 4) - (noise(x * 9, 2, z * 9) > 0.5 ? 0.14 : 0) } : { mat: rock, tone: 0.8 + 0.12 * Math.sin(y * 16 + 2 * noise(x * 2, y, z * 2)) }));
  // Teeth of stone hang inside, icicles outside.
  for (const [x, z, h, r] of [[-2.0, 0.2, 0.42, 0.1], [-1.74, 0.05, 0.26, 0.07], [-0.5, 0.3, 0.14, 0.06], [1.52, 0.25, 0.2, 0.07], [1.86, 0.1, 0.5, 0.1], [2.08, 0.28, 0.26, 0.07], [0.62, 0.35, 0.14, 0.05]]) { const y = top(x) + 0.03; scene.add(tipped(cone(x, y - h / 2, z, r, 0.012, h / 2), [x, y - h / 2, z], [0, 0, 1], Math.PI), (X, Y) => ({ mat: rock, tone: 0.86 + 0.14 * Math.sin(Y * 60 + X * 9) })); }
  for (let i = 0; i < 18; i++) { const x = -2.3 + i * 0.27 + kit.between(-0.05, 0.05); const [h, y, z] = [kit.between(0.1, 0.3), top(x) + 0.03, -0.55 + 1.35 * Math.sqrt(Math.max(0.05, 1 - (x / 3.2) ** 2 - ((top(x) - 0.1) / 3.02) ** 2)) - 0.06]; scene.add(tipped(cone(x, y - h / 2, z, 0.034, 0.008, h / 2), [x, y - h / 2, z], [0, 0, 1], Math.PI), ice); }
  for (const [x, z, h] of [[-3.0, 0.4, 0.96], [-2.68, 0.84, 0.52], [2.98, 0.46, 0.8], [2.66, 0.88, 0.46]]) scene.put(kit.pine(h, h * 0.34, { snow: 0.7 }), [x, 0, z]);

  // ── what is painted on the wall ──
  const worn = (d: Drawing, seed: number) => d.rub((x, y) => shadeOf(Math.round(x / PIXEL) + seed, Math.round(y / PIXEL)) > 0.965 || noise(x * 14 + seed, y * 14, 2) > 0.7);
  const on = (x: number, y: number, z = 0.03): Vec3 => [x, y, WALL + z];
  const dither = (x: number, y: number) => [0.12, 0.62, 0.87, 0.37][(Math.round(x / PIXEL) & 1) + 2 * (Math.round(y / PIXEL) & 1)];
  /** An animal: a closed line around its body, legs as strokes, filled darker along its back. */
  const beast = (o: { body: Point[]; legs: Point[][]; thick?: number; line?: number; back: Paint; belly: Paint; edge: Paint; size?: number; pale?: number }) => {
    const { size = 1, thick = 5, line = 2.4, pale = 0 } = o;
    const d = new Drawing();
    const body = looped(inPixels(o.body, size));
    const low = Math.min(...body.map((p) => p[1]));
    const high = Math.max(...body.map((p) => p[1]));
    for (const leg of o.legs) d.curve(inPixels(leg, size), o.edge, [thick * size, 2.2]);
    d.area(body, (x, y) => ((y - low) / (high - low) - pale > 0.4 + 0.1 * noise(x * 9, 3, 1) ? o.back : o.belly));
    return d.line([...body, body[0]], o.edge, line);
  };
  const bull = beast({
    body: [[-40, 6], [-39, 16], [-28, 21], [-10, 18], [6, 24], [20, 25], [30, 18], [38, 17], [44, 12], [52, 0], [48, -5], [38, -3], [31, -7], [25, -15], [10, -13], [-8, -9], [-22, -11], [-34, -9], [-41, -3]],
    legs: [[[20, -10], [26, -22], [21, -36]], [[10, -12], [6, -23], [12, -36]], [[-30, -8], [-35, -21], [-29, -36]], [[-37, -4], [-45, -18], [-46, -34]]],
    thick: 8, line: 3, back: rust, belly: chalk, edge: coal, pale: 0.12,
  });
  bull.curve(inPixels([[-41, 10], [-50, 2], [-49, -14]]), coal, [2, 4]).curve(inPixels([[37, 17], [44, 28], [55, 30], [60, 25]]), coal, [4, 1.6]).curve(inPixels([[34, 18], [37, 30], [47, 37], [53, 35]]), coal, [4, 1.6]).spot(41 * PIXEL, 8 * PIXEL, 1.6, coal);
  const charges = scene.part({ pivot: on(-1.2, 1.56), axis: [0, 0, 1], swing: 0.012, beats: 2 });
  worn(bull, 3).put(scene, on(-1.2, 1.62), { part: charges });

  const horse = (back: Paint) => {
    const d = beast({
      body: [[-22, 4], [-20, 10], [-8, 9], [6, 12], [13, 18], [18, 20], [23, 17], [28, 10], [25, 7], [19, 9], [16, 5], [14, -3], [4, -9], [-8, -9], [-18, -5]],
      legs: [[[12, -5], [19, -12], [17, -21]], [[8, -8], [8, -15], [14, -21]], [[-16, -5], [-20, -12], [-14, -20]], [[-20, -2], [-27, -9], [-27, -18]]],
      back, belly: chalk2, edge: coal2, thick: 4.5, line: 1.8, pale: 0.02,
    });
    return d.curve(inPixels([[5, 13], [11, 20], [17, 23]]), coal2, [4, 3]).curve(inPixels([[-22, 7], [-29, 3], [-31, -9]]), coal2, [2, 3.4]).spot(21 * PIXEL, 15 * PIXEL, 1, coal2);
  };
  // The horses have their own place, and only a touch sends them off.
  const H = on(0.44, 1.98, 0.04);
  const herd = scene.follower({ home: H, front: [1, 0, 0], from: [-1.7, H[1], H[2]], to: [1.6, H[1] + 0.02, H[2]], speed: 1.15, shy: { near: 0.05 } });
  const gallops = { axis: [0, 0, 1] as Vec3, swing: 0.13, move: [0, 0.03, 0] as Vec3, beats: 0 };
  [[0, 0, rust2], [-0.36, -0.44, ochre2]].forEach(([dx, dy, mat], k) => {
    const home: Vec3 = [H[0] + dx, H[1], H[2] + k * 0.006];
    const who = k ? scene.follower({ home, front: [1, 0, 0], after: { who: herd, gap: H[0] - home[0] } }) : herd;
    const at: Vec3 = [home[0], home[1] + dy, home[2]];
    worn(horse(mat), k + 5).put(scene, at, { part: scene.part({ ...gallops, pivot: at, start: k * 1.3, with: { who, pace: 15 } }), both: true });
  });

  const M = on(1.42, 1.62);
  const stomps = scene.part({ pivot: [M[0], M[1] - 0.38, M[2]], axis: [0, 0, 1] });
  const mammoth = beast({
    body: [[28, 0], [27, 12], [14, 21], [2, 23], [-8, 20], [-15, 28], [-23, 25], [-28, 14], [-28, 3], [-22, -6], [-13, -9], [0, -13], [16, -13], [26, -9]],
    legs: [[[-11, -8], [-12, -17], [-12, -27]], [[-2, -11], [-3, -18], [-2, -27]], [[14, -12], [14, -20], [13, -27]], [[23, -8], [24, -18], [24, -27]]],
    back: hair, belly: rust, edge: coal, thick: 8, line: 2.4, pale: 0.2, size: 1.02,
  });
  for (let x = -20; x < 26; x += 3) mammoth.line(inPixels([[x, -7 + Math.abs(x) * 0.05], [x + 1, -15 - 4 * shadeOf(x, 2)]]), coal, 1.2);
  mammoth.curve(inPixels([[-25, 3], [-33, -7], [-43, -6], [-47, 4]]), chalk, [4.4, 2]).curve(inPixels([[-25, 0], [-33, -10], [-44, -9], [-49, 2]]), coal).spot(-21 * PIXEL, 13 * PIXEL, 1.7, chalk).spot(-21 * PIXEL, 13 * PIXEL, 0.7, coal);
  worn(mammoth, 31).put(scene, M, { part: stomps });
  const root: Vec3 = [M[0] - 27 * PIXEL, M[1] + 7 * PIXEL, M[2] + 0.008];
  const trunk = scene.part({ pivot: root, axis: [0, 0, 1], swing: 0.09, beats: 3 });
  worn(new Drawing().curve(inPixels([[0, 0], [-5, -10], [-5, -22], [-9, -28], [-13, -26]]), coal, [9, 4]).curve(inPixels([[0, -1], [-4, -10], [-4, -22]]), hair, [5, 2]), 2).put(scene, root, { part: trunk });

  // Hunters go after your light, and the deer run from them.
  const line = (x: number, y: number): Vec3 => on(x, y, 0.045);
  const hunter = (d: Drawing, x: number, k: number) => {
    const p = (points: Point[]) => inPixels(points, 1, [x * PIXEL, 0]);
    d.spot(x * PIXEL, 13 * PIXEL, 2.6, red2).line(p([[0, 11], [-1, 1]]), red2, 2.6).curve(p([[-1, 1], [5 + k, -3], [4 + k, -11]]), red2, [2.6, 1.6]).curve(p([[-1, 1], [-6, -4], [-12 + k, -8]]), red2, [2.6, 1.6]);
    d.line(p([[-1, 8], [8, 9]]), red2, 1.6).line(p([[-1, 8], [-5, 5], [1, 6]]), red2, 1.5).curve(p([[6, 16], [11, 9], [6, 2]]), coal2, 1.4).line(p([[6, 16], [6, 2]]), coal2, 1).line(p([[1, 9], [15, 9]]), coal2, 1);
  };
  const T = line(-1.62, 0.92);
  const hunters = scene.follower({ home: T, front: [1, 0, 0], from: [-2.0, T[1], T[2]], to: [2.0, T[1] + 0.02, T[2]], speed: 0.85 });
  const band = new Drawing();
  [-20, 2, 22].forEach((x, k) => hunter(band, x, k));
  worn(band, 11).put(scene, T, { part: scene.part({ pivot: [T[0], T[1] - 0.16, T[2]], axis: [0, 0, 1], swing: 0.05, move: [0, 0.02, 0], beats: 0, with: { who: hunters, pace: 17 } }), both: true });
  const deer = (mat: Paint, antlers: boolean) => {
    const d = beast({
      body: [[-15, 2], [-13, 7], [0, 6], [7, 8], [12, 15], [15, 20], [22, 16], [20, 13], [15, 13], [12, 5], [10, 0], [0, -4], [-11, -2]],
      legs: [[[9, 0], [12, -9], [9, -18]], [[6, -2], [3, -10], [9, -18]], [[-9, -1], [-14, -9], [-9, -18]], [[-13, 1], [-19, -7], [-19, -16]]],
      back: mat, belly: ochre2, edge: mat, thick: 3.4, line: 1.6,
    });
    if (antlers) for (const s of [0, 3]) d.curve(inPixels([[14 + s, 20], [9 + s, 27], [13 + s, 35]]), mat, 1.7).line(inPixels([[10 + s, 27], [5 + s, 30]]), mat, 1.4).line(inPixels([[11 + s, 31], [7 + s, 36]]), mat, 1.4).line(inPixels([[10 + s, 25], [16 + s, 28]]), mat, 1.4);
    return d.line(inPixels([[-15, 5], [-18, 3]]), mat, 2);
  };
  for (const [x, y, mat, antlers, k] of [[0.62, 0.92, red2, true, 0], [1.18, 0.89, rust2, false, 1], [1.72, 0.93, red2, true, 2]] as const) {
    const at = line(x, y);
    const who = scene.follower({ home: at, front: [1, 0, 0], from: [-2.0, y, at[2] + k * 0.004], to: [2.0, y + 0.02, at[2] + k * 0.004], speed: 1.35, shy: { near: 0.8 + 0.36 * k, of: hunters } });
    worn(deer(mat, antlers), 20 + k).put(scene, at, { part: scene.part({ ...gallops, pivot: at, start: k, with: { who, pace: 19 } }), both: true });
  }

  // Signs: a spiral, rows of dots, and hands.
  const signs = new Drawing();
  signs.curve(Array.from({ length: 40 }, (_, k): Point => [-0.62 + (0.02 + k * 0.0042) * Math.cos(k * 0.42), 0.98 + (0.02 + k * 0.0042) * Math.sin(k * 0.42)]), red, 2);
  for (let k = 0; k < 6; k++) signs.spot(-0.36 + k * 0.1, 0.93 + 0.03 * Math.sin(k * 1.4), 2.7, k % 2 ? coal : red);
  worn(signs, 4).put(scene, on(0, 0, 0.026));
  const hand = (paint: Paint, sprayed: boolean, turn: number) => {
    const d = new Drawing();
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const p = (points: Point[]) => inPixels(points.map(([x, y]) => [x * c - y * s, x * s + y * c]));
    if (sprayed) d.fill([-0.2, -0.2], [0.2, 0.2], (x, y) => { const r = flat(x, y) / 0.185; return r < 1 && 1.25 - r > dither(x, y) * 0.95 + 0.1 * noise(x * 30, y * 30, 3) ? paint : null; });
    const ink = sprayed ? null : paint;
    d.area(looped(p([[-5, -7], [5, -7], [6, 0], [0, 3], [-6, 0]])), ink);
    for (const [x, y, long] of [[-5, 1, 6], [-2, 3, 8], [1.6, 3, 8], [5, 1, 6]]) d.line(p([[x, y], [x * 1.25, y + long]]), ink, 2.7);
    return d.line(p([[5, -4], [10, 0]]), ink, 2.9);
  };
  hand(red, true, 0.2).put(scene, on(-2.16, 1.3));
  hand(ochre, true, -0.3).put(scene, on(-2.08, 0.5, 0.028));
  hand(red, false, 0.3).put(scene, on(1.2, 0.5));
  const fresh = scene.part({ pivot: on(1.62, 0.54), shown: [0, 0, 0.2] });
  hand(red, true, -0.12).put(scene, on(1.62, 0.54, -0.17), { part: fresh });

  // ── the people ──
  const furry = (mat: number) => (x: number, y: number, z: number): Paint => ({ mat, tone: noise(x * 26, y * 26, z * 26) > 0.28 ? 0.66 : 1.02 });
  /** Somebody in furs, about half a unit tall, with each hand where it is wanted. */
  const dweller = (o: { fur: number; hair: number; hands: Vec3[]; sits?: boolean; long?: boolean; beard?: boolean; bare?: boolean }) => {
    const up = o.sits ? -0.15 : 0;
    const hood = ellipsoid(0, 0.448 + up, -0.016, 0.079, 0.066, 0.074);
    const t = new Thing()
      .add(together(...[-1, 1].map((s) => (o.sits ? capsule([s * 0.05, 0.045, 0], [s * 0.075, 0.045, 0.15], 0.031) : capsule([s * 0.045, 0.02, 0], [s * 0.04, 0.17, 0], 0.031)))), skin)
      .add(melted(0.03, cone(0, 0.235 + up, 0, 0.108, 0.06, 0.1), sphere(0, 0.325 + up, 0, 0.056)), furry(o.fur))
      .add(together(...o.hands.map((h, k) => capsule([(k ? 1 : -1) * 0.066, 0.325 + up, 0], h, 0.025))), skin)
      .add(sphere(0, 0.42 + up, 0.006, 0.066), skin)
      .add(without(o.long ? melted(0.03, hood, ellipsoid(0, 0.36 + up, -0.052, 0.075, 0.1, 0.036)) : hood, ellipsoid(0, 0.402 + up, 0.08, 0.05, 0.058, 0.06)), { mat: o.hair, tone: 1 });
    if (o.beard) t.add(ellipsoid(0, 0.372 + up, 0.044, 0.047, 0.058, 0.032), { mat: o.hair, tone: 1 });
    for (const s of [-1, 1]) t.disc({ at: [s * 0.025, 0.425 + up, 0.071], faces: [s * 0.2, 0.1, 1], r: 0.0115, mat: coal, light: [1, 0.6, 0.2, 0.3] });
    return t;
  };
  // The painter stands on a stone, with bowls of colour beside.
  const A: Vec3 = [-1.4, 0.17, -0.34];
  scene.add(uneven(ellipsoid(A[0], 0.04, A[2], 0.24, 0.15, 0.17), 0.02, 5, 2), { mat: rock, tone: 1.1 });
  scene.put(dweller({ fur, hair, hands: [[-0.1, 0.22, 0.06]], long: true }), A, { yaw: 2.65 });
  const shoulder: Vec3 = [A[0] + 0.07, A[1] + 0.32, A[2] - 0.02];
  const dabs = scene.part({ pivot: shoulder, axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.put(new Thing().add(capsule([0, 0, 0], [0.12, 0.13, -0.09], 0.025), skin).add(pole([0.11, 0.11, -0.08], [0.17, 0.26, -0.13], 0.0165), wood).add(sphere(0.175, 0.275, -0.135, 0.027), red), shoulder, { part: dabs });
  for (const [x, z, mat] of [[-1.05, -0.18, red], [-0.86, -0.3, ochre], [-1.12, 0.06, coal]] as const) scene.put(new Thing().add(without(ellipsoid(0, 0.045, 0, 0.09, 0.055, 0.09), cylinder(0, 0.1, 0, 0.068, 0.05)), { mat: rock, tone: 0.72 }).add(cylinder(0, 0.052, 0, 0.066, 0.008), mat), [x, 0, z]);
  // A child reaches up to leave a hand on the wall.
  const child = scene.part({ pivot: [1.62, 0, -0.42] });
  scene.put(dweller({ fur: pelt, hair: fur, hands: [[-0.05, 0.49, 0.06], [0.07, 0.5, 0.06]] }), [1.62, 0, -0.42], { yaw: Math.PI - 0.12, size: 0.8, part: child });
  // Two sit by the fire: one turns the meat, the other has a drum.
  const F: Vec3 = [0.02, 0, 0.3];
  scene.put(dweller({ fur: pelt, hair: rust, hands: [[-0.09, 0.12, 0.12], [0.08, 0.15, 0.18]], sits: true, long: true }), [-0.62, 0.02, 0.32], { yaw: 1.25, size: 1.08 });
  scene.put(dweller({ fur, hair: chalk, hands: [[-0.07, 0.1, 0.14]], sits: true, beard: true }), [0.72, 0.02, 0.34], { yaw: -0.85, size: 1.08 });
  const D: Vec3 = [0.53, 0.1, 0.52];
  scene.put(leaning(new Thing().add(cylinder(0, 0, 0, 0.115, 0.036, 0.01), (_x, _y, _z, _nx, up) => (up > 0.6 ? chalk : { mat: wood, tone: 0.9 })), [1, 0, 0], 0.62), D, { yaw: -0.5 });
  const wrist: Vec3 = [0.75, 0.21, 0.44];
  const beats = scene.part({ pivot: wrist, axis: [0.7, 0, 0.7] });
  scene.put(new Thing().add(capsule([0, 0, 0], [-0.08, 0.07, 0.07], 0.027), skin).add(pole([-0.08, 0.07, 0.07], [-0.17, 0.05, 0.1], 0.0165), wood).add(sphere(-0.18, 0.05, 0.1, 0.026), fur), wrist, { part: beats });

  // The fire, with a leg of meat over it.
  scene.put(kit.campfire(), F, { size: 1.08 });
  scene.lamp([F[0], 0.46, F[2] + 0.02], { reach: 3.4, power: 0.95, group: 1, halo: 0.34 });
  // Small lamps of stone with fat in them light the wall's ends.
  for (const [x, y] of [[-2.28, 0.86], [2.3, 0.82]]) {
    scene.add(without(ellipsoid(x, y, -0.52, 0.13, 0.07, 0.13), cylinder(x, y + 0.07, -0.52, 0.09, 0.04)), { mat: rock, tone: 0.9 });
    scene.put(kit.flames(0.16, 0.03, { count: 14, sparks: 0 }), [x, y + 0.05, -0.52], { size: 0.8 });
    scene.lamp([x, y + 0.22, -0.4], { reach: 1.5, power: 0.6, group: 1, halo: 0.14 });
  }
  for (const x of [-1.25, 1.35]) scene.lamp([x, 1.5, 0.5], { reach: 2.5, power: 0.7, group: 1 });
  for (const s of [-1, 1]) scene.add(together(pole([F[0] + s * 0.36, 0, F[2]], [F[0] + s * 0.36, 0.5, F[2]], 0.021), pole([F[0] + s * 0.36, 0.46, F[2]], [F[0] + s * 0.41, 0.56, F[2]], 0.018)), { mat: wood, tone: 0.8 });
  const S: Vec3 = [F[0], 0.51, F[2]];
  const spit = scene.part({ pivot: S, axis: [1, 0, 0], swing: 0.08, beats: 2 });
  scene.put(new Thing().add(pole([-0.46, 0, 0], [0.46, 0, 0], 0.0165), wood).add(melted(0.03, ellipsoid(-0.05, -0.01, 0, 0.13, 0.085, 0.08), ellipsoid(0.1, 0.005, 0, 0.08, 0.05, 0.05)), (x, y, z) => ({ mat: noise(x * 12, y * 12, z * 12) > 0.2 ? fur : red, tone: 1 })).add(together(sphere(0.2, 0.02, 0.012, 0.024), sphere(0.2, -0.014, -0.012, 0.024)), chalk), S, { part: spit });
  const sparks = scene.burst({ at: [F[0], 0.24, F[2]], count: 60, mat: kit.mat("ember"), r: 0.018, speed: 1.2, gravity: -0.35, seconds: 2, spread: 0.45, wide: 0.1, light: [1, 1, 0, 1] });

  // ── things that lie about ──
  for (const [x, lean] of [[2.02, 0.03], [2.2, 0.13]]) scene.add(together(pole([x - 0.3 * lean, 0, -0.1], [x + lean, 1.05, -0.32], 0.0175), tipped(cone(x + lean, 1.1, -0.33, 0.036, 0.006, 0.07), [x + lean, 1.1, -0.33], [0, 0, 1], -lean)), (_x, y) => (y > 1.02 ? { mat: pelt, tone: 1.2 } : { mat: wood, tone: 0.95 }));
  scene.add(shape((x, y, z) => Math.max(flat((x + 1.0) / 0.5, (z - 0.72) / 0.24) - 1 - 0.09 * Math.sin(Math.atan2(z - 0.72, x + 1.0) * 5), Math.abs(y - 0.02) - 0.03) * 0.25, [-1.0, 0.02, 0.72], 0.65), furry(pelt));
  scene.add(melted(0.03, ellipsoid(-2.06, 0.12, 0.3, 0.13, 0.12, 0.15), ellipsoid(-2.0, 0.08, 0.45, 0.075, 0.065, 0.1)), (x, y, z) => (z > 0.36 && flat(Math.abs(x + 2.03) - 0.06, y - 0.13) < 0.032 ? coal : z > 0.5 && y < 0.05 ? coal : chalk));

  // Water drips from the longest tooth of stone into a pool.
  const W: Vec3 = [1.52, 0.02, 0.66];
  scene.add(shape((x, y, z) => Math.max(flat((x - W[0]) / 0.44, (z - W[2]) / 0.26) - 1 - 0.07 * noise(x * 5, 1, z * 5), Math.abs(y - 0.0) - 0.022) * 0.22, W, 0.5), (x, _y, z) => { const r = flat((x - W[0]) / 0.44, (z - W[2]) / 0.26); return r > 0.88 ? { mat: rock, tone: 0.66 } : { mat: kit.mat("water"), tone: fract(r * 3.2) < 0.16 ? 1.3 : 0.95 }; });
  const drop = scene.part({ pivot: [W[0], 0.86, W[2]], away: true });
  scene.put(new Thing().add(melted(0.01, sphere(0, 0, 0, 0.042), cone(0, 0.062, 0, 0.028, 0.006, 0.05)), kit.mat("splash")), [W[0], 0.86, W[2]], { part: drop });
  const plop = scene.burst({ at: [W[0], 0.04, W[2]], count: 60, mat: [kit.mat("splash"), kit.mat("water")], r: 0.024, speed: 1.35, gravity: 3.4, seconds: 1, spread: 0.8, wide: 0.03 });

  const bats = burstOf(scene, { speed: 0.95, gravity: 0.1, seconds: 3.4, whole: true }, pictures(["x   x x   x", "xx  xxx  xx", "xxxxxxxxxxx", " xxxxxxxxx ", "  x  x  x  "], { x: hair }, Array.from({ length: 11 }, (_, k) => ({ at: [-1.7 + 3.3 * shadeOf(k, 1), 1.9 + 0.16 * shadeOf(k, 5), 0.1 + 0.2 * shadeOf(k, 2)] as Vec3, way: unit([-1.1 + 2.2 * shadeOf(k, 3), 0.15 + 0.6 * shadeOf(k, 4), 0.7]), start: k / 11 })), 0.0225));
  const thumps = burstOf(scene, { speed: 0.62, gravity: -0.12, seconds: 2.4, whole: true }, pictures(NOTE, { x: coal }, [0, 1, 2, 3].map((k) => ({ at: [0.62 + k * 0.05, 0.42, 0.55] as Vec3, way: unit([-0.5 + k * 0.42, 1, 0.1]), start: k * 0.28 })), 0.0225));
  const dust = scene.burst({ at: on(-0.75, 1.1, 0.1), count: 60, mat: [rust, ochre], r: 0.022, speed: 0.7, gravity: 0.5, seconds: 1.6, spread: 1.1, wide: 0.22, way: [0.7, 0.4, 0.5] });
  const dots = scene.burst({ at: [A[0] + 0.26, A[1] + 0.6, WALL + 0.12], count: 26, mat: red, r: 0.019, speed: 0.4, gravity: 1, seconds: 1.1, spread: 1, wide: 0.05, way: [0, 0.4, 1] });
  const arrows = burstOf(scene, { who: hunters, at: [T[0] + 0.3, T[1] + 0.13, T[2] + 0.05], speed: 2.5, gravity: 0.5, seconds: 1.6, whole: true }, pictures(["x           o ", "xx          oo", "xxxxxxxxxxxxoo", "xx          oo", "x           o "], { x: coal, o: red }, [0, 1, 2].map((k) => ({ at: [T[0] + 0.42 - k * 0.3, T[1] + 0.06 + k * 0.05, T[2] + 0.05] as Vec3, way: [1, 0.12 - k * 0.03, 0] as Vec3, start: k * 0.3 })), PIXEL));

  // A wolf cub that comes to your light.
  const C: Vec3 = [-1.0, 0.03, 0.76];
  const cub = running(scene, kit, dogOf(kit, { coat: pelt, marks: chalk, pattern: "bib", ears: "up", tail: "flag", legs: 0.15, long: 0.86, collar: pelt }), C, { yaw: 0.5, size: 0.66, from: [-1.8, 0.03, 0.72], to: [1.05, 0.03, 0.95], speed: 0.8, shadow: kit.mat("shade", { surface: "rock", gain: 0.5, grain: 0, soft: true }) });

  // ── what a touch does ──
  scene.spot("Let the hunters shoot their arrows", { who: hunters, at: [T[0], T[1] + 0.06, T[2]] }, 0.3, act.burst(arrows));
  scene.spot("Let the wolf cub leap", { who: cub.who, at: [C[0], 0.2, C[2]] }, 0.24, act.hop({ who: cub.who }, 0.6, 0.26), act.hop({ who: cub.who }, 0.45, 0.14, { after: 0.62 }));
  scene.spot("Turn the meat over the fire", S, 0.16, act.spin(spit, 3, 2), act.burst(sparks, 0.5));
  scene.spot("Light or put out the fire", [F[0], 0.14, F[2]], 0.24, act.lamps(1));
  scene.spot("Print or wipe off a hand", [[1.62, 0.3, -0.45], [1.62, 0.6, WALL]], 0.22, act.hop(child, 0.7, 0.07), act.flip(fresh, 0.3, { move: [0, 0, 0.2], after: 0.35 }));
  scene.spot("Let a drop hit the pool", [W, [W[0], 1.3, 0.1]], 0.2, act.pass(drop, 0.62, [0, -0.82, 0]), act.burst(plop, 0.6));
  scene.spot("Let the painter dab the wall", [A[0], A[1] + 0.32, A[2]], 0.26, act.swing(dabs, 1.8, { turn: 0.55 }), act.burst(dots, 0.25));
  scene.spot("Let the elder beat the drum", [0.66, 0.24, 0.42], 0.24, act.swing(beats, 1.3, { turn: 0.6 }), act.swing(beats, 1.3, { turn: 0.6, after: 1.2 }), act.burst(thumps, 0.1));
  scene.spot("Let the painted horses gallop", { who: herd, at: [H[0] - 0.12, H[1] - 0.06, H[2]] }, 0.4, act.send(herd, [1.6, H[1], H[2]], 1.9));
  scene.spot("Raise the painted mammoth's trunk", M, 0.42, act.swing(trunk, 2.6, { turn: -1.3 }), act.swing(stomps, 1.6, { turn: -0.09 }), act.hop(stomps, 0.6, 0.05, { after: 0.2 }));
  scene.spot("Let the painted bull charge", on(-1.2, 1.62), 0.56, act.go(charges, 2.6, { move: [0.66, 0.02, 0], turn: -0.1 }), act.swing(charges, 1.4, { turn: 0.06 }), act.burst(dust, 0.25));
  scene.spot("Let the bats fly out", [[-1.9, 2.2, 0.2], [1.9, 2.2, 0.2]], 0.3, act.burst(bats));
  return scene;
}
