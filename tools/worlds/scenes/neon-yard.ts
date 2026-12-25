import { Drawing } from "../drawing";
import { leaning, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, flat, fract, noise, pole, shape, sphere, together, type Shape, type Vec3 } from "../shapes";

type Point = [number, number];
type Hue = "pink" | "red" | "gold" | "blue" | "green" | "white";
/** What a tube is drawn with: glass that is off, or glass that shines. */
type Look = (hue: Hue, tone?: number) => Paint;

/** How thick a sheet of painted steel is, and how far before it the tubes stand. */
const [STEEL, AHEAD] = [0.03, 0.055];

/** A flat shape cut from steel: `edge` tells how far a place lies outside of it. */
const plate = (edge: (x: number, y: number) => number, at: Point, reach: number): Shape => shape((x, y, z) => Math.max(edge(x, y), Math.abs(z) - STEEL) * 0.9, [at[0], at[1], 0], reach);
const bar = (a: Point, b: Point, r: number) => (x: number, y: number) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return flat(x - a[0] - dx * t, y - a[1] - dy * t) - r;
};
const chain = (points: Point[], r: number) => (x: number, y: number) => Math.min(...points.slice(1).map((b, i) => bar(points[i], b, r)(x, y)));
const egg = (cx: number, cy: number, a: number, b: number) => (x: number, y: number) => (flat((x - cx) / a, (y - cy) / b) - 1) * Math.min(a, b);
/** The inside of a line that closes. */
const within = (points: Point[]) => (x: number, y: number) => {
  let [inside, near] = [false, 9];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
    near = Math.min(near, bar(a, b, 0)(x, y));
  });
  return inside ? -near : near;
};
const ring = (x: number, y: number, a: number, b = a, from = 0, to = 1): Point[] => Array.from({ length: 25 }, (_, i) => { const w = (from + ((to - from) * i) / 24) * Math.PI * 2; return [x + Math.cos(w) * a, y + Math.sin(w) * b]; });

export function neonYard(): Scene {
  const scene = new Scene("neon-yard", "Neon sign yard", { rock: "#8E7F8C", grass: "#58E08A", wall: "#F3E4CE", roof: "#A6483A", wood: "#A9764F", water: "#3FC8E8", light: "#FFC94D", pine: "#3A5560", cloth: "#FF4B4B", bloom: "#FF6FB5", metal: "#8B93A6", snow: "#FFF6EA" });
  scene.about = "Old signs from a hundred roads, dark until something passes. Lead the moth from one to the next and they light up.";
  scene.words = "neon sign signs yard desert motel hotel retro road trip flamingo cowboy boot rocket diner coffee dice cactus moth museum fifties night";
  scene.view = { yaw: 0.14, pitch: 0.2, distance: 17, target: [0, 1.4, 0] };
  scene.light = "night";
  scene.key = [-0.5, 0.6, 0.62];
  scene.lampColour = "#FF9A7A";
  scene.out = [1, 0];
  scene.sky = skyLike("light-dawn-line", { stops: ["#0A0718", "#1E1038", "#5A2458", "#C95A62", "#FFB37A"], loop: 40 });
  const kit = new Kit(scene, 1955);
  // What each colour is made of, and how much it shines: a red that shines too much turns pink.
  const colours: Record<Hue, ["bloom" | "cloth" | "light" | "water" | "grass" | "snow", number]> = { pink: ["bloom", 0.72], red: ["cloth", 0.5], gold: ["light", 0.7], blue: ["water", 0.74], green: ["grass", 0.7], white: ["snow", 0.95] };
  const hues = Object.keys(colours) as Hue[];
  const tubesOf = (name: string, o: { group?: 0 }) => Object.fromEntries(hues.map((h) => [h, kit.mat(`${h}${name}`, { surface: colours[h][0], gain: 1, glow: colours[h][1], grain: 0, soft: true, ...o })])) as Record<Hue, number>;
  const [glass, shining] = [tubesOf("glass", { group: 0 }), tubesOf("tube", {})];
  const off: Look = (hue, tone = 1) => ({ mat: glass[hue], tone: tone * 0.6 });
  const on: Look = (hue, tone = 1) => ({ mat: shining[hue], tone });
  const [sand, rust, iron, black, cream] = [kit.mat("sand", { surface: "wood", gain: 1.02, grain: 0.08 }), kit.mat("rust", { surface: "roof", gain: 0.62, grain: 0.12 }), kit.mat("iron", { gain: 0.7 }), kit.mat("black"), kit.mat("cream", { surface: "wall", gain: 0.72, grain: 0.07 })];
  const paint = { rose: kit.mat("rosepaint", { surface: "bloom", gain: 0.5, grain: 0.08 }), red: kit.mat("redpaint", { surface: "roof", gain: 0.95, grain: 0.08 }), teal: kit.mat("tealpaint", { surface: "water", gain: 0.42, grain: 0.08 }), blue: kit.mat("bluepaint", { surface: "pine", gain: 1.15, grain: 0.08 }), green: kit.mat("greenpaint", { surface: "grass", gain: 0.4, grain: 0.08 }), mustard: kit.mat("mustardpaint", { surface: "light", gain: 0.5, grain: 0.08 }) };

  // ── the yard ──
  const [W, D] = [2.85, 1.2];
  const lie = (x: number, z: number) => 0.05 * noise(x * 0.9, 2, z * 1.1) + 0.018 * noise(x * 3, 4, z * 3);
  const floor = kit.slab({ w: W, d: D, deep: 0.3, hill: lie, paint: (x, z) => ({ mat: sand, tone: 0.82 + 0.1 * noise(x * 2.4, 1, z * 5) + (fract((z + 0.1 * Math.sin(x * 2)) / 0.13) < 0.2 ? -0.07 : 0) }), side: (x, y, z, below) => ({ mat: below < 0.06 ? sand : rust, tone: 0.7 + 0.14 * noise(x * 3, y * 12, z * 3) }) });

  const worn = (mat: number, base = 1) => (x: number, y: number, z: number, _nx: number, _ny: number, nz: number): Paint | null => {
    if (nz < -0.5) return { mat: rust, tone: 0.8 };
    const wear = noise(x * 4.6 + mat, y * 4.6, 7) + 0.5 * noise(x * 13, y * 13, mat);
    return nz < 0.6 || wear > 0.86 ? { mat: rust, tone: 0.95 } : { mat, tone: base * (0.95 + 0.12 * noise(x * 2, y * 9, z)) };
  };

  /** A sign: its steel, and tubes that are drawn twice, once dark and once lit. */
  interface Sign { steel?: Thing; tubes?: (d: Drawing, look: Look) => void }
  const REACH = 0.9;
  const moth = scene.follower({ home: [0.06, 1.88, 0.95], from: [-2.5, 0.4, 0.9], to: [2.5, 2.8, 1.0], speed: 1.5, strolls: 11 });
  const by = (at: Vec3, reach = REACH, o: object = {}) => ({ reach, of: [moth], at, stays: 1.6, ...o });
  const drawn = (tubes: Sign["tubes"], look: Look, size: number): Thing => { const [d, t] = [new Drawing(0.0145 / size), new Thing()]; tubes?.(d, look); d.put(t, [0, 0, AHEAD], { light: [1, 1, 0, 0] }); return t; };
  /** Puts a sign up. Its own light comes on when something is near `at` (measured from the sign's middle). */
  function sign(s: Sign, at: Vec3, o: { yaw?: number; tilt?: number; size?: number; reach?: number; middle?: Point; always?: boolean } = {}): number | null {
    const { yaw = 0, tilt = 0, size = 1, reach, middle = [0, 0] } = o;
    const set = (t: Thing) => (tilt ? leaning(t, [0, 0, 1], tilt) : t);
    if (s.steel) scene.put(set(s.steel), at, { yaw, size });
    if (o.always) { scene.put(set(drawn(s.tubes, on, size)), at, { yaw, size }); return null; }
    scene.put(set(drawn(s.tubes, off, size)), at, { yaw, size });
    const mid: Vec3 = [at[0] + middle[0] * size, at[1] + middle[1] * size, at[2]];
    const lit = scene.part({ pivot: mid, near: by(mid, reach, { when: "near" }) });
    scene.put(set(drawn(s.tubes, on, size)), [at[0], at[1], at[2] + 0.006], { yaw, size, part: lit });
    return lit;
  }
  /** A piece of a sign that starts to move when something is near: dark and lit go together. Returns both. */
  function piece(s: Sign, at: Vec3, how: { axis?: Vec3; swing?: number; beats?: number; turns?: number; start?: number; move?: Vec3; pivot?: Vec3 }, o: { size?: number; reach?: number; middle?: Vec3; always?: boolean } = {}): number[] {
    const { size = 1, reach, middle = at } = o;
    const moves = { pivot: how.pivot ?? at, axis: how.axis ?? ([0, 0, 1] as Vec3), swing: how.swing, beats: how.beats, turns: how.turns, start: how.start, move: how.move };
    const parts: number[] = [];
    if (!o.always) {
      const dark = scene.part({ ...moves, near: by(middle, reach, { wakes: true }) });
      if (s.steel) scene.put(s.steel, at, { size, part: dark });
      scene.put(drawn(s.tubes, off, size), at, { size, part: dark });
      parts.push(dark);
    }
    const lit = scene.part(o.always ? moves : { ...moves, near: by(middle, reach, { wakes: true, when: "near" }) });
    if (s.steel && o.always) scene.put(s.steel, at, { size, part: lit });
    scene.put(drawn(s.tubes, on, size), [at[0], at[1], at[2] + 0.006], { size, part: lit });
    return [...parts, lit];
  }
  const post = (x: number, z: number, top: number, r = 0.04) => scene.add(pole([x, floor(x, z) - 0.05, z], [x, top, z], r, r * 0.85), (px, y) => ({ mat: noise(px * 6, y * 5, z) > 0.3 ? rust : iron, tone: 0.95 }));

  // ── HOTEL, the only one that is still on ──
  const T: Vec3 = [-2.28, 1.78, -0.55];
  post(-2.44, -0.6, 0.8);
  post(-2.12, -0.6, 0.8);
  const letters: Record<string, Point[][]> = { H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]], O: [ring(0.5, 0.5, 0.52, 0.5)], T: [[[0, 1], [1, 1]], [[0.5, 0], [0.5, 1]]], E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.8, 0.5]]], L: [[[0, 1], [0, 0], [1, 0]]] };
  const edge = (x: number, y: number) => flat(Math.max(0, Math.abs(x) - 0.2), Math.max(0, Math.abs(y) - 1.02)) - 0.08;
  sign({ steel: new Thing().add(plate(edge, [0, 0], 1.2), (x, y, z, nx, ny, nz) => (nz > 0.6 && edge(x, y) > -0.045 ? { mat: cream, tone: 1.1 } : worn(paint.teal, 1.1)(x, y, z, nx, ny, nz))), tubes: (d, look) => [..."HOTEL"].forEach((c, i) => { for (const line of letters[c]) d.line(line.map(([u, v]) => [(u - 0.5) * 0.23, 0.72 - i * 0.4 + (v - 0.5) * 0.28]), look("red"), 2.6); }) }, T, { always: true });
  const bulbs = (set: number): Sign => ({ tubes: (d, look) => { for (let k = 0; k < 46; k++) { if (k % 2 !== set) continue; const u = (k / 46) * 2 * (0.54 + 2.18); const [x, y] = u < 0.54 ? [u - 0.27, 1.09] : u < 2.72 ? [0.255, 1.09 - (u - 0.54)] : u < 3.26 ? [0.27 - (u - 2.72), -1.09] : [-0.255, u - 3.26 - 1.09]; d.spot(x, y, 1.2, look("gold")); } } });
  for (const set of [0, 1]) piece(bulbs(set), T, { move: [0, 0, -0.06], beats: 14, start: set * Math.PI }, { always: true });
  scene.lamp([T[0] + 0.1, T[1] + 0.3, T[2] + 0.5], { reach: 1.5, power: 0.8, group: 1 });
  scene.lamp([T[0] + 0.15, T[1] - 0.8, T[2] + 0.5], { reach: 1.4, power: 0.7, group: 1 });

  // ── an arrow whose bulbs run along it ──
  const A: Vec3 = [-1.18, 2.36, -0.5];
  post(-1.55, -0.56, 2.56);
  const PATH: Point[] = [[-0.62, 0.22], [-0.36, 0.28], [-0.08, 0.31], [0.18, 0.28], [0.38, 0.16], [0.44, -0.02], [0.4, -0.18]];
  const HEAD: Point[] = [[0.64, -0.12], [0.3, -0.5], [0.14, -0.22]];
  const arrow = (x: number, y: number) => Math.min(chain(PATH, 0.115)(x, y), within(HEAD)(x, y) - 0.03);
  sign({ steel: new Thing().add(plate(arrow, [0, 0], 0.85), (x, y, z, nx, ny, nz) => (nz > 0.6 && arrow(x, y) > -0.04 ? { mat: cream, tone: 1 } : worn(paint.red)(x, y, z, nx, ny, nz))), tubes: (d, look) => { d.line([[0.5, -0.13], [0.31, -0.38], [0.22, -0.2]], look("gold"), 2); } }, A, { middle: [0.05, 0.05], reach: 1 });
  const along = Array.from({ length: 15 }, (_, i): Point => { const u = (i / 14) * (PATH.length - 1); const k = Math.min(PATH.length - 2, Math.floor(u)); return [PATH[k][0] + (PATH[k + 1][0] - PATH[k][0]) * (u - k), PATH[k][1] + (PATH[k + 1][1] - PATH[k][1]) * (u - k)]; });
  const dull = new Drawing(0.0145);
  along.forEach(([x, y]) => dull.spot(x, y, 2.2, { mat: cream, tone: 0.7 }));
  dull.put(scene, [A[0], A[1], A[2] + 0.04], { light: [1, 1, 0, 0] });
  for (const set of [0, 1, 2]) {
    const part = scene.part({ pivot: A, move: [0, 0, 0.05], beats: 18, start: (-set * Math.PI * 2) / 3, near: by([A[0], A[1] + 0.05, A[2]], 1, { wakes: true, when: "near" }) });
    const d = new Drawing(0.0145);
    along.forEach(([x, y], i) => { if (i % 3 === set) d.spot(x, y, 2.2, on("gold")); });
    d.put(scene, [A[0], A[1], A[2] + 0.025], { part, light: [1, 1, 0, 0] });
  }

  // ── a star with bulbs on its points ──
  const S: Vec3 = [0.12, 2.46, -0.5];
  post(0.12, -0.5, 2.4, 0.045);
  const spikes = Array.from({ length: 22 }, (_, i): Vec3 => { const [y, a] = [1 - ((i + 0.5) / 22) * 2, i * 2.4]; const r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const starSteel = new Thing().add(sphere(0, 0, 0, 0.13), worn(paint.mustard, 1.2)).add(together(...spikes.map((v, i) => pole([0, 0, 0], v.map((c) => c * (i % 2 ? 0.34 : 0.46)) as Vec3, 0.026, 0.017))), { mat: iron, tone: 1.2 });
  const starTips = (look: Look) => { const t = new Thing(); spikes.forEach((v, i) => t.add(sphere(...(v.map((c) => c * (i % 2 ? 0.36 : 0.48)) as Vec3), 0.036), look(i % 3 ? "gold" : "pink"), { shadow: false })); return t; };
  const starTurns = { pivot: S, turns: 5 };
  const star = [scene.part({ ...starTurns, near: by(S, 0.9, { wakes: true }) }), scene.part({ ...starTurns, near: by(S, 0.9, { wakes: true, when: "near" }) })];
  scene.put(starSteel, S, { part: star[0] });
  scene.put(starTips(off), S, { part: star[0] });
  scene.put(starTips(on), S, { part: star[1], size: 1.03 });

  // ── somebody who dives, in three steps ──
  const V: Vec3 = [2.02, 2.1, -0.5];
  post(1.52, -0.56, 2.7);
  scene.add(box(1.68, 2.52, -0.5, 0.24, 0.022, 0.09, 0.01), worn(paint.blue, 1.4));
  const swimmer = (look: Look) => (d: Drawing, [x, y]: Point, turn: number, spread = false) => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const p = (u: number, v: number): Point => [x + u * c - v * s, y + u * s + v * c];
    d.line([p(0.03, -0.37), p(0, -0.33), p(0, -0.04)], look("white"), [2.4, 4.6]);
    for (const [u, v, w, z] of spread ? [[0.17, 0.2, 0.06, 0.13], [-0.17, 0.15, -0.06, 0.13]] : [[0.06, 0.42, 0.07, 0.22]]) d.line([p(0, 0.12), p(w, z), p(u, v)], look("white"), 2.4);
    d.line([p(0, -0.06), p(0, 0.13)], look("red"), [5.6, 4.8]);
    d.spot(...p(0.02, 0.205), 3.3, look("white"));
    d.spot(...p(-0.005, 0.23), 3, look("red"));
  };
  const steps: [Point, number, boolean][] = [[[-0.16, 0.81], 0, false], [[0.3, 0.52], -1.9, true], [[0.44, -0.3], -3.0, false]];
  for (const [at, turn, spread] of steps) sign({ tubes: (d, look) => swimmer(look)(d, at, turn, spread) }, V, { middle: at, reach: 0.78 });
  sign({ steel: new Thing().add(plate(egg(0.42, -0.92, 0.42, 0.13), [0.42, -0.92], 0.5), worn(paint.blue, 1.2)), tubes: (d, look) => { for (const [y, a] of [[-0.86, 0.36], [-0.93, 0.4], [-1.0, 0.3]]) d.line(Array.from({ length: 21 }, (_, i): Point => [0.42 - a + (i / 20) * 2 * a, y + 0.018 * Math.sin(i * 1.3 + y * 20)]), look("blue"), 1.6); for (const [x, y] of [[0.2, -0.7], [0.32, -0.6], [0.56, -0.62], [0.68, -0.72]]) d.line([[x, y], [x + (x - 0.44) * 0.22, y + 0.07]], look("blue"), 1.8); } }, V, { middle: [0.42, -0.86], reach: 0.85 });
  post(2.44, -0.56, 1.1);
  const dives = scene.part({ pivot: [V[0] + 0.12, V[1] - 0.06, V[2] + 0.07], axis: [0, 0, 1], away: true });
  const dive = new Drawing(0.0145);
  swimmer(on)(dive, [0, 0], -2.5);
  dive.put(scene, [V[0] + 0.12, V[1] - 0.06, V[2] + 0.07], { part: dives, light: [1, 1, 0, 0] });
  const splash = scene.burst({ at: [V[0] + 0.44, V[1] - 0.82, V[2] + 0.1], count: 40, mat: shining.blue, r: 0.017, speed: 1.3, gravity: 2.6, seconds: 1.3, spread: 0.5, wide: 0.12, way: [0, 1, 0.2] });

  // ── a flamingo on one leg ──
  const F: Vec3 = [-1.18, floor(-1.18, 0.05) + 0.02, 0.05];
  const flesh = (x: number, y: number) => Math.min(egg(0.08, 0.84, 0.36, 0.17)(x, y), within([[0.3, 0.95], [0.56, 0.72], [0.2, 0.7]])(x, y), bar([0, 0.7], [0.02, 0], 0.02)(x, y));
  sign({ steel: new Thing().add(plate(flesh, [0.1, 0.5], 0.85), worn(paint.rose, 1.15)).add(box(0.02, 0.01, 0, 0.2, 0.03, 0.12, 0.01), { mat: rust, tone: 0.8 }), tubes: (d, look) => { d.curve([[-0.24, 0.86], [-0.18, 0.98], [0.06, 1.01], [0.3, 0.94], [0.54, 0.74], [0.34, 0.7], [0.08, 0.67], [-0.18, 0.72], [-0.26, 0.8]], look("pink"), 2.2); d.curve([[-0.06, 0.88], [0.12, 0.87], [0.4, 0.77]], look("pink", 0.8), 1.6); d.curve([[-0.1, 0.8], [0.08, 0.78], [0.26, 0.74]], look("pink", 0.8), 1.6); d.line([[0.0, 0.66], [0.02, 0.34], [0, 0.05], [-0.12, 0.04]], look("pink"), 1.8); d.line([[0.1, 0.66], [0.26, 0.44], [0.06, 0.42]], look("pink"), 1.8); } }, F, { middle: [0.05, 0.75], reach: 1 });
  const NECK: Point[] = [[0, 0], [-0.16, 0.07], [-0.23, 0.2], [-0.13, 0.34], [-0.05, 0.47], [-0.12, 0.6], [-0.24, 0.6]];
  const neck = piece({ steel: new Thing().add(plate((x, y) => Math.min(chain(NECK, 0.045)(x, y), egg(-0.24, 0.58, 0.08, 0.06)(x, y)), [-0.12, 0.3], 0.5), worn(paint.rose, 1.15)), tubes: (d, look) => { d.curve(NECK, look("pink"), 2.4); d.spot(-0.24, 0.585, 3, look("pink")); d.dot(-0.235, 0.6, { mat: black, tone: 0.5 }); d.curve([[-0.29, 0.6], [-0.38, 0.55], [-0.38, 0.46]], look("white"), 2.4); } }, [F[0] - 0.24, F[1] + 0.86, F[2]], { swing: 0.13, beats: 9 }, { middle: [F[0] + 0.05, F[1] + 0.75, F[2]], reach: 1 });

  // ── a cup of coffee ──
  const C: Vec3 = [0.02, 1.24, -0.2];
  post(0.02, -0.26, 1.1);
  const CUP: Point[] = [[-0.36, 0.26], [-0.31, -0.06], [-0.17, -0.2], [0.17, -0.2], [0.31, -0.06], [0.36, 0.26]];
  const cup = sign({ steel: new Thing().add(plate((x, y) => Math.min(within(CUP)(x, y), egg(0, 0.26, 0.36, 0.06)(x, y), egg(0, -0.25, 0.48, 0.055)(x, y), Math.abs(flat((x - 0.38) / 0.17, (y - 0.08) / 0.14) - 1) * 0.14 - 0.03), [0.05, 0], 0.65), worn(cream, 1.35)), tubes: (d, look) => { d.curve(CUP, look("white"), 2.2); d.line(ring(0, 0.26, 0.36, 0.055), look("white"), 1.8); d.line(ring(0, 0.25, 0.26, 0.028), look("gold", 0.8), 1.4); d.curve([[0.35, 0.18], [0.54, 0.18], [0.54, -0.02], [0.33, -0.02]], look("white"), 2.2); d.line(ring(0, -0.25, 0.47, 0.05), look("green"), 1.8); } }, C);
  const steam = piece({ tubes: (d, look) => { for (const [k, x] of [-0.16, 0.0, 0.16].entries()) d.curve([[x, 0.38], [x + 0.05, 0.46], [x - 0.04, 0.56], [x + 0.04, 0.66 + 0.05 * (k % 2)]], look("blue"), 2); } }, C, { move: [0.03, 0.02, 0], beats: 16 });

  // ── a rocket on its way ──
  const R: Vec3 = [1.0, 2.24, -0.3];
  post(1.04, -0.36, 2.1);
  const HULL: Point[] = [[0, 0.6], [0.13, 0.4], [0.17, 0.12], [0.12, -0.24], [-0.12, -0.24], [-0.17, 0.12], [-0.13, 0.4]];
  const FIN: Point[] = [[0.15, 0], [0.32, -0.2], [0.32, -0.4], [0.12, -0.24]];
  const TILT = -0.5;
  const turned2 = ([x, y]: Point): Point => [x * Math.cos(TILT) - y * Math.sin(TILT), x * Math.sin(TILT) + y * Math.cos(TILT)];
  const mirror = (points: Point[]) => points.map(([x, y]): Point => [-x, y]);
  const rocket = piece({ steel: new Thing().add(plate((x, y) => Math.min(within(HULL.map(turned2))(x, y), within(FIN.map(turned2))(x, y), within(mirror(FIN).map(turned2))(x, y)) - 0.012, [0, 0], 0.75), (x, y, z, nx, ny, nz) => worn(within(HULL.map(turned2))(x, y) < 0.012 ? cream : paint.red, 1.25)(x, y, z, nx, ny, nz)), tubes: (d, look) => { d.line([...HULL, HULL[0]].map(turned2), look("white"), 2); for (const fin of [FIN, mirror(FIN)]) d.line(fin.map(turned2), look("red"), 2.2); const [wx, wy] = turned2([0, 0.2]); d.line(ring(wx, wy, 0.075), look("blue"), 2); d.line([[-0.15, 0.02], [0.15, 0.02]].map((p) => turned2(p as Point)), look("red"), 2); } }, R, { swing: 0.025, beats: 24 });
  const flames = [0, 1].map((k) => piece({ tubes: (d, look) => { if (k) d.line([[-0.05, -0.3], [0, -0.52], [0.05, -0.3]].map((p) => turned2(p as Point)), look("gold"), 2); else { d.line([[-0.1, -0.29], [0, -0.72], [0.1, -0.29]].map((p) => turned2(p as Point)), look("red"), 2); for (const [x, y] of [[-0.14, -0.62], [0.14, -0.66]]) d.spot(...turned2([x, y]), 1.6, look("gold")); } } }, R, { move: [-0.022, -0.04, 0], beats: 26, start: k * 2 }));

  // ── a cat that winks, and waves a paw ──
  const K: Vec3 = [1.06, 1.12, 0.1];
  post(1.06, 0.04, 0.95);
  const HALF: Point[] = [[0, -0.26], [0.2, -0.2], [0.33, -0.02], [0.34, 0.2], [0.35, 0.42], [0.18, 0.29]];
  const FACE = [...HALF, ...mirror(HALF).reverse()];
  const cat = sign({ steel: new Thing().add(plate((x, y) => within(FACE)(x, y) - 0.02, [0, 0.05], 0.6), worn(paint.blue, 1.1)), tubes: (d, look) => { d.line([...FACE, FACE[0]], look("gold"), 2.2); d.line(ring(-0.14, 0.08, 0.055, 0.075), look("green"), 2); d.line([[-0.14, 0.03], [-0.14, 0.13]], look("green"), 2); d.line([[-0.03, -0.03], [0.03, -0.03], [0, -0.065], [-0.03, -0.03]], look("pink"), 1.8); d.curve([[-0.09, -0.12], [-0.04, -0.14], [0, -0.07], [0.04, -0.14], [0.09, -0.12]], look("gold"), 1.6); for (const s of [-1, 1]) for (const v of [-0.02, -0.08]) d.line([[s * 0.2, v], [s * 0.46, v * 1.9 + 0.02]], look("white"), 1.3); } }, K, { reach: 0.8 });
  const WINK: Point = [0.14, 0.08];
  piece({ tubes: (d, look) => { d.line(ring(...WINK, 0.055, 0.075), look("green"), 2); d.line([[0.14, 0.03], [0.14, 0.13]], look("green"), 2); } }, K, { move: [0, 0, -0.05], beats: 5 }, { reach: 0.8 });
  const paw = piece({ steel: new Thing().add(plate((x, y) => Math.min(bar([0, 0], [0.02, 0.26], 0.05)(x, y), egg(0.02, 0.32, 0.085, 0.08)(x, y)), [0, 0.17], 0.35), worn(paint.blue, 1.1)), tubes: (d, look) => { d.line([[-0.05, 0], [-0.03, 0.24]], look("gold"), 2); d.line([[0.05, 0], [0.07, 0.24]], look("gold"), 2); d.line(ring(0.02, 0.32, 0.085, 0.08, 0.72, 1.78), look("gold"), 2); for (const x of [-0.02, 0.02, 0.06]) d.spot(x, 0.345, 0.9, look("pink")); } }, [K[0] + 0.42, K[1] - 0.24, K[2] - 0.02], { swing: 0.42, beats: 14 }, { middle: K, reach: 0.8 });

  // ── a boot with a spur that spins ──
  const B: Vec3 = [-0.3, floor(-0.3, 0.72) + 0.34, 0.72];
  const BOOT: Point[] = [[-0.19, 0.42], [-0.04, 0.35], [0.13, 0.42], [0.12, 0.08], [0.22, -0.04], [0.42, -0.1], [0.48, -0.22], [0.1, -0.24], [-0.02, -0.18], [-0.05, -0.3], [-0.22, -0.3], [-0.21, -0.1]];
  const boot = sign({ steel: new Thing().add(plate((x, y) => within(BOOT)(x, y) - 0.012, [0.1, 0.05], 0.65), worn(paint.mustard, 1.05)), tubes: (d, look) => { d.line([...BOOT, BOOT[0]], look("red"), 2.2); d.curve([[-0.1, 0.24], [-0.03, 0.14], [0.05, 0.24]], look("gold"), 1.8); d.curve([[-0.12, 0.12], [-0.04, 0.02], [0.05, 0.12]], look("gold"), 1.8); d.line([[-0.2, -0.12], [0.14, -0.08]], look("white"), 1.6); } }, B, { tilt: 0.06, size: 0.95, middle: [0.1, 0.05], reach: 0.75 });
  const spur = piece({ tubes: (d, look) => { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; d.line([[0, 0], [Math.cos(a) * 0.12, Math.sin(a) * 0.12]], look("gold"), 1.7); } d.spot(0, 0, 2.6, look("white")); } }, [B[0] - 0.33, B[1] - 0.13, B[2]], { turns: -14 }, { middle: [B[0] + 0.05, B[1] + 0.05, B[2]], reach: 0.75 });

  // ── a pair of dice ──
  const dice = (points: Point[], turn: number, at: Point): Sign => {
    const p = ([u, v]: Point): Point => [at[0] + u * Math.cos(turn) - v * Math.sin(turn), at[1] + u * Math.sin(turn) + v * Math.cos(turn)];
    const square: Point[] = [[-0.17, -0.17], [0.17, -0.17], [0.17, 0.17], [-0.17, 0.17]];
    return { steel: new Thing().add(plate((x, y) => within(square.map(p))(x, y) - 0.03, at, 0.4), worn(paint.red, 1.15)), tubes: (d, look) => { d.line([...square, square[0]].map(p), look("red"), 2); for (const v of points) d.spot(...p(v), 1.9, look("white")); } };
  };
  const E: Vec3 = [0.68, floor(0.68, 0.86) + 0.24, 0.86];
  const five = dice([[0, 0], [-0.09, -0.09], [0.09, 0.09], [-0.09, 0.09], [0.09, -0.09]], 0.22, [0, 0]);
  const two = dice([[-0.08, 0.08], [0.08, -0.08]], -0.3, [0, 0]);
  const rolls = [five, two].map((s, i) => { const at: Vec3 = [E[0] + i * 0.44, E[1] - 0.01, E[2] - 0.04 * i]; return piece(s, at, { swing: 0.12, beats: 11, start: i * 1.6 }, { middle: [E[0] + 0.2, E[1], E[2]], reach: 0.7 }); });

  // ── a cactus that lifts its hat ──
  const P: Vec3 = [2.12, floor(2.12, 0.5), 0.5];
  const SAGUARO: Point[][] = [[[0, 0.05], [0, 0.72]], [[0, 0.3], [-0.24, 0.32], [-0.25, 0.56]], [[0, 0.22], [0.24, 0.24], [0.25, 0.46]]];
  sign({ steel: new Thing().add(plate((x, y) => Math.min(...SAGUARO.map((line, i) => chain(line, i ? 0.065 : 0.105)(x, y))), [0, 0.4], 0.6), worn(paint.green, 1.1)), tubes: (d, look) => { const edge = (x: number, y: number) => Math.min(...SAGUARO.map((line, i) => chain(line, i ? 0.065 : 0.105)(x, y))); d.fill([-0.4, 0.02], [0.4, 0.9], (x, y) => (Math.abs(edge(x, y) + 0.012) < 0.0135 ? look("green") : null)); for (const y of [0.16, 0.42]) for (const x of [-0.04, 0.04]) d.line([[x, y], [x, y + 0.05]], look("green", 0.8), 1.2); for (const s of [-1, 1]) d.spot(s * 0.04, 0.6, 1.3, look("white")); d.curve([[-0.045, 0.53], [0, 0.505], [0.045, 0.53]], look("white"), 1.4); } }, P, { middle: [0, 0.45], reach: 0.85 });
  const hat = piece({ steel: new Thing().add(plate((x, y) => Math.min(egg(0, 0.02, 0.24, 0.035)(x, y), within([[-0.12, 0.02], [-0.1, 0.18], [0, 0.15], [0.1, 0.18], [0.12, 0.02]])(x, y)), [0, 0.09], 0.3), worn(paint.mustard, 1.1)), tubes: (d, look) => { d.curve([[-0.25, 0.05], [-0.14, 0.01], [0.14, 0.01], [0.25, 0.05]], look("gold"), 2); d.curve([[-0.12, 0.03], [-0.11, 0.18], [0, 0.14], [0.11, 0.18], [0.12, 0.03]], look("gold"), 1.8); d.line([[-0.12, 0.06], [0.12, 0.06]], look("red"), 2); } }, [P[0], P[1] + 0.79, P[2] + 0.02], { pivot: [P[0] + 0.2, P[1] + 0.8, P[2]], swing: 0.24, beats: 9 }, { middle: [P[0], P[1] + 0.45, P[2]], reach: 0.85 });

  // ── a fish over its waves ──
  const Q: Vec3 = [-2.12, floor(-2.12, 0.78) + 0.42, 0.78];
  const BODY: Point[] = [[-0.36, 0], [-0.22, 0.13], [0, 0.16], [0.18, 0.09], [0.3, 0.02], [0.44, 0.15], [0.42, 0], [0.44, -0.15], [0.3, -0.03], [0.16, -0.1], [-0.02, -0.15], [-0.22, -0.12]];
  const fish = piece({ steel: new Thing().add(plate((x, y) => within(BODY)(x, y) - 0.012, [0.04, 0], 0.55), worn(paint.teal, 1.2)), tubes: (d, look) => { d.line([...BODY, BODY[0]], look("blue"), 2); d.line(ring(-0.22, 0.03, 0.03), look("white"), 1.6); d.curve([[-0.11, 0.11], [-0.07, 0], [-0.11, -0.1]], look("pink"), 1.8); for (const x of [0.02, 0.13]) d.curve([[x, 0.08], [x + 0.04, 0], [x, -0.07]], look("green"), 1.6); } }, Q, { swing: 0.14, beats: 12, pivot: [Q[0], Q[1] - 0.3, Q[2]] }, { reach: 0.8 });
  post(Q[0], Q[2] - 0.06, Q[1] - 0.05, 0.025);

  // ── the rest of the yard: a stack of old letters, a ladder, plants, somebody who mends it all ──
  for (const [k, [x, z, turn]] of ([[-2.55, 0.1, 0.3], [2.62, -0.1, -0.35], [1.62, 0.98, 0.1]] as Vec3[]).entries()) {
    const line = letters["OLE"[k]];
    scene.put(leaning(leaning(new Thing().add(plate((px, py) => Math.min(...line.map((l) => chain(l.map(([u, v]): Point => [(u - 0.5) * 0.24, (v - 0.5) * 0.36]), 0.035)(px, py))), [0, 0], 0.35), worn([cream, paint.red, paint.teal][k], 1.1)), [0, 0, 1], turn), [1, 0, 0], -0.25), [x, floor(x, z) + 0.2, z]);
  }
  for (const [x, z, h] of [[-0.75, -0.95, 0.5], [2.6, 0.75, 0.34], [-2.6, -0.95, 0.42]] as Vec3[]) scene.put(kit.cactus(h), [x, floor(x, z) - 0.02, z]);
  kit.tufts(60, [2.6, 1.05], lie, (x, z) => noise(x * 1.6, 3, z * 1.6) > 0.05, { mat: "leaf", flowers: [shining.pink], often: 0.9, tall: 0.6 });
  const L: Vec3 = [1.62, floor(1.62, 0.52), 0.52];
  for (const s of [-1, 1]) scene.add(pole([L[0] + s * 0.08, L[1], L[2]], [L[0] - 0.02 + s * 0.06, L[1] + 0.72, L[2] - 0.36], 0.015), { mat: kit.mat("wood"), tone: 1.1 });
  for (let i = 1; i < 7; i++) scene.add(pole([L[0] - 0.08 - i * 0.002, L[1] + i * 0.105, L[2] - i * 0.052], [L[0] + 0.08 - i * 0.004, L[1] + i * 0.105, L[2] - i * 0.052], 0.013), { mat: kit.mat("wood"), tone: 1 });
  const N: Vec3 = [-1.52, floor(-1.52, 0.96), 0.96];
  const mender = scene.part({ pivot: N, axis: [0, 0, 1], swing: 0.04, beats: 4 });
  scene.put(person(kit, { coat: "cloth", legs: "dark", hat: "cap", hatMat: "cloth" }), N, { yaw: 0.2, size: 1.05, part: mender });
  const weed = scene.part({ pivot: [0, 0.16, 1.06], axis: [0, 0, 1], away: true });
  const ball = new Thing();
  for (let i = 0; i < 150; i++) { const [a, b] = [i * 2.4, Math.acos(1 - (2 * (i + 0.5)) / 150)]; const r = 0.13 * (0.7 + 0.3 * shadeOf(i, 3)); ball.disc({ at: [Math.cos(a) * Math.sin(b) * r, Math.cos(b) * r, Math.sin(a) * Math.sin(b) * r], faces: [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b) + 0.4], r: 0.016, mat: sand, tone: 0.6 + 0.5 * shadeOf(i, 5) }); }
  scene.put(ball, [0, 0.16, 1.06], { part: weed });

  // ── the moth ──
  const M: Vec3 = [0.06, 1.88, 0.95];
  const pale = kit.mat("mothwing", { surface: "grass", gain: 1.05, glow: 0.62, grain: 0.03, soft: true });
  const flits = { pivot: M, move: [0, 0.045, 0] as Vec3, beats: 14 };
  scene.add(capsule([M[0], M[1] - 0.035, M[2]], [M[0], M[1] + 0.03, M[2]], 0.016), { mat: kit.mat("white"), tone: 1.1 }, { part: scene.part({ ...flits, with: { who: moth } }), shadow: false });
  for (const s of [-1, 1]) {
    const wing = scene.part({ ...flits, axis: [0, 1, 0], swing: 0.95, start: 0, with: { who: moth } });
    const d = new Drawing(0.0145);
    d.fill([0, -0.24], [0.2, 0.13], (x, y) => { const top = within([[0, 0.02], [0.09, 0.12], [0.185, 0.1], [0.16, 0.01], [0.08, -0.03], [0, -0.03]])(x, y); const low = within([[0, -0.02], [0.1, -0.02], [0.13, -0.08], [0.085, -0.12], [0.1, -0.22], [0.07, -0.21], [0.045, -0.11], [0, -0.05]])(x, y); return Math.min(top, low) > 0 ? null : flat(x - 0.1, y - 0.055) < 0.02 || flat(x - 0.08, y + 0.07) < 0.016 ? { mat: shining.pink, tone: 0.9 } : { mat: pale, tone: top > -0.013 && y > 0.05 ? 0.7 : 1 }; });
    const wings = new Thing();
    d.put(wings, [0, 0, 0], { light: [1, 1, 0, 0], both: true });
    const side = new Thing();
    wings.discs.forEach((one) => side.disc({ ...one, at: [one.at[0] * s, one.at[1], one.at[2]] }));
    scene.put(side, [M[0] + s * 0.006, M[1], M[2]], { part: wing });
  }

  // ── what a touch does ──
  const all = (parts: (number | null)[], what: (p: number) => ReturnType<typeof act.hop>) => parts.filter((p): p is number => p !== null).map(what);
  scene.spot("Switch all the neon signs", [T[0], T[1] + 0.1, T[2]], 0.42, act.lamps(0));
  scene.spot("Let the swimmer dive", [V[0] + 0.1, V[1] + 0.3, V[2]], 0.44, act.pass(dives, 1.1, [0.34, -0.72, 0]), act.spin(dives, 1.1, -1), act.burst(splash, 0.85));
  scene.spot("Spin the star", S, 0.42, ...all(star, (p) => act.spin(p, 2.4, 3)));
  scene.spot("Let the flamingo bow", [F[0] + 0.02, F[1] + 0.8, F[2]], 0.42, ...all(neck, (p) => act.go(p, 1.8, { turn: 0.75 })));
  scene.spot("Send the rocket up", R, 0.4, ...all([...rocket, ...flames.flat()], (p) => act.go(p, 2.6, { move: [0.62, 1.14, 0] })));
  scene.spot("Shake the cat's paw", [K[0] + 0.08, K[1] + 0.02, K[2]], 0.4, ...all(paw, (p) => act.swing(p, 1.6, { turn: 0.6 })), act.hop(cat ?? 0, 0.4, 0.03));
  scene.spot("Kick the boot's spur", [B[0] - 0.02, B[1], B[2]], 0.4, ...all(spur, (p) => act.spin(p, 1.6, -4)), act.hop(boot ?? 0, 0.4, 0.03));
  scene.spot("Roll the dice", [E[0] + 0.2, E[1], E[2]], 0.36, ...rolls.flatMap((parts, i) => all(parts, (p) => act.spin(p, 1.1, i ? -1 : 1, { move: [0, 0.34, 0], after: 0.1 * i }))));
  scene.spot("Tip the cactus's hat", [P[0], P[1] + 0.62, P[2]], 0.4, ...all(hat, (p) => act.go(p, 1.8, { turn: -0.9, move: [0.05, 0.12, 0] })));
  scene.spot("Let the fish jump", Q, 0.38, ...all(fish, (p) => act.hop(p, 0.9, 0.36, { turn: 0.5 })));
  scene.spot("Blow on the coffee", [C[0], C[1] + 0.3, C[2]], 0.4, ...all(steam, (p) => act.swing(p, 1.6, { move: [0.11, 0.03, 0] })), act.hop(cup ?? 0, 0.4, 0.02));
  scene.spot("Send a tumbleweed through the yard", [N[0], N[1] + 0.26, N[2]], 0.24, act.pass(weed, 5, [3, 0, 0]), act.spin(weed, 5, -4), act.hop(mender, 0.5, 0.08));
  return scene;
}
