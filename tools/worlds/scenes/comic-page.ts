import type { Surface } from "../../../src/studio/backdrop/engine/world-file";
import { Drawing, ellipse, Inked, looped, PIXEL } from "../drawing";
import { burstOf, route } from "../extras";
import { Kit } from "../kit";
import { act, Scene, type Paint } from "../sculpt";
import { box, flat, mix, shape, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

/** Everything here is drawn in pixels of the finished picture, y up, with (0, 0) in the middle of the page. */
type Point = [number, number];
const TAU = Math.PI * 2;
/** Half the page, and how deep the pictures are. */
const PAGE = { w: 170, h: 109, deep: 0.34 };
/** The height of the page's middle over the ground. */
const MIDDLE = 1.62;

/** The six pictures: the lines they end at lean, as they do on a page that is in a hurry. */
const split = (x: number) => 3 + 0.022 * x;
const PICTURES: { left: (y: number) => number; right: (y: number) => number; low: (x: number) => number; high: (x: number) => number; at: Point }[] = [
  { left: () => -162, right: (y) => -73 + 0.1 * (y - 52), low: (x) => split(x) + 3, high: () => 101, at: [-117, 52] },
  { left: (y) => -67 + 0.1 * (y - 52), right: (y) => 49 - 0.12 * (y - 52), low: (x) => split(x) + 3, high: () => 101, at: [-9, 52] },
  { left: (y) => 55 - 0.12 * (y - 52), right: () => 162, low: (x) => split(x) + 3, high: () => 101, at: [108, 52] },
  { left: () => -162, right: (y) => -19 + 0.12 * (y + 50), low: () => -101, high: (x) => split(x) - 3, at: [-90, -50] },
  { left: (y) => -13 + 0.12 * (y + 50), right: (y) => 77 - 0.09 * (y + 50), low: () => -101, high: (x) => split(x) - 3, at: [32, -50] },
  { left: (y) => 83 - 0.09 * (y + 50), right: () => 162, low: () => -101, high: (x) => split(x) - 3, at: [122, -50] },
];
/** Below 0 inside picture `k`, in pixels. */
const inside = (k: number, x: number, y: number) => { const p = PICTURES[k]; return Math.max(p.left(y) - x, x - p.right(y), p.low(x) - y, y - p.high(x)); };

/** Fat letters on a grid four wide and six high. */
const STROKES: Record<string, Point[][]> = {
  A: [[[0, 0], [2, 6], [4, 0]], [[0.9, 2], [3.1, 2]]],
  D: [[[0, 0], [0, 6], [2.4, 6], [4, 4.6], [4, 1.4], [2.4, 0], [0, 0]]],
  E: [[[3.8, 6], [0, 6], [0, 0], [3.8, 0]], [[0, 3], [3, 3]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  L: [[[0, 6], [0, 0], [3.6, 0]]],
  N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
  O: [[[1.2, 0], [0, 1.4], [0, 4.6], [1.2, 6], [2.8, 6], [4, 4.6], [4, 1.4], [2.8, 0], [1.2, 0]]],
  P: [[[0, 0], [0, 6], [2.8, 6], [4, 5], [4, 3.8], [2.8, 2.7], [0, 2.7]]],
  R: [[[0, 0], [0, 6], [2.8, 6], [4, 5], [4, 4], [2.8, 3], [0, 3]], [[2, 3], [4, 0]]],
  S: [[[3.9, 4.8], [2.8, 6], [1.2, 6], [0.1, 4.8], [0.6, 3.5], [3.4, 2.5], [3.9, 1.2], [2.8, 0], [1.2, 0], [0.1, 1.2]]],
  T: [[[0, 6], [4.2, 6]], [[2.1, 6], [2.1, 0]]],
  W: [[[0, 6], [1.2, 0], [2.6, 4.2], [4, 0], [5.2, 6]]],
  Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
  Z: [[[0.2, 6], [4, 6], [0, 0], [4, 0]]],
};

export function comicPage(): Scene {
  const scene = new Scene("comic-page", "Comic page", { rock: "#241B5A", grass: "#10C060", wall: "#FF62AC", roof: "#FF1420", wood: "#B85A20", water: "#00B4FF", light: "#FFD000", pine: "#1030F0", cloth: "#0CC4B4", bloom: "#FF8412", metal: "#8A3CF0", snow: "#FFFFFF" });
  scene.about = "Six pictures you can reach into, and a cat in a cape who flies to the one you point at. The story goes on there.";
  scene.words = "comic book page cartoon panel superhero hero cat cape mouse thief moon cheese robot telephone help pow splat whoosh pop art dots print story villain city night";
  scene.view = { yaw: 0.16, pitch: 0.05, distance: 17, target: [0, MIDDLE, 0] };
  scene.turn = 0.3;
  scene.light = "day";
  scene.key = [-0.45, 0.7, 0.62];
  scene.sky = skyLike("look-riso-bloom", {});
  const kit = new Kit(scene, 5150);
  /** Print has no light of its own and no shade: every ink is one of the eight tones of its colour, always the same one. */
  const print = (name: string, surface: Surface, tone: number) => kit.mat(name, { surface, gain: 0.02, glow: tone / 7, grain: 0, soft: true });
  const [ink, white, pale, grey, dark] = [print("ink", "rock", 1), print("white", "snow", 7), print("pale grey", "snow", 6), print("grey", "snow", 5), print("dark grey", "snow", 3)];
  const [red, deepRed, maroon] = [print("red", "roof", 6), print("deep red", "roof", 4), print("maroon", "roof", 3)];
  const [yellow, gold, cream] = [print("yellow", "light", 6), print("gold", "light", 5), print("cream", "light", 7)];
  const [orange, ginger, rust] = [print("orange", "bloom", 6), print("ginger", "bloom", 5), print("rust", "bloom", 4)];
  const [pink, rose] = [print("pink", "wall", 6), print("rose", "wall", 4)];
  const [cyan, sky, sea] = [print("cyan", "water", 6), print("sky", "water", 5), print("sea", "water", 4)];
  const [blue, navy, night] = [print("blue", "pine", 5), print("navy", "pine", 3), print("night", "pine", 1)];
  const [violet, plum] = [print("violet", "metal", 4), print("plum", "metal", 2)];
  const [green, teal, bottle] = [print("green", "grass", 6), print("teal", "cloth", 5), print("bottle", "cloth", 3)];
  const [tan, brown] = [print("tan", "wood", 6), print("brown", "wood", 3)];

  // ── how it is drawn ──
  const drawing = () => new Inked(ink);
  const place = (x: number, y: number, z = 0): Vec3 => [x * PIXEL, MIDDLE + y * PIXEL, z];
  const put = (d: Drawing, at: Point, z: number, part?: number, both = false) => d.put(scene, place(...at, z), { size: PIXEL, part, both });
  /** The same in picture `k`, `at` measured from its middle: nothing sticks out through the walls. */
  const show = (k: number, d: Drawing, [x, y]: Point, z: number, part?: number) => put(d.rub((u, v) => inside(k, PICTURES[k].at[0] + x + u, PICTURES[k].at[1] + y + v) > 1.5), [PICTURES[k].at[0] + x, PICTURES[k].at[1] + y], z, part);
  /** The jagged edge of a bang: long and short points in turn. */
  const star = (n: number, a: number, b: number, short = 0.66, seed = 1): Point[] =>
    Array.from({ length: n * 2 }, (_, i) => { const r = (i % 2 ? short : 1) * (1 - 0.13 * Math.abs(Math.sin(i * 2.7 + seed))); const w = (i / (n * 2)) * TAU + 0.12; return [Math.cos(w) * a * r, Math.sin(w) * b * r]; });
  /** A word in fat letters with an ink edge and a hard shadow. `grow` makes the last letter larger than the first, `arch` bends the line. */
  const shout = (d: Drawing, word: string, o: { at?: Point; high: number; wide: number; fill: Paint | ((k: number) => Paint); edge?: number; tilt?: number; grow?: number; arch?: number; shadow?: number; gap?: number }) => {
    const sizes = [...word].map((_, i) => (o.high / 6) * mix(1, o.grow ?? 1, word.length > 1 ? i / (word.length - 1) : 0));
    const wides = [...word].map((c, i) => (c === " " ? 2.4 : Math.max(...STROKES[c].flat().map(([x]) => x))) * sizes[i]);
    const gap = o.gap ?? o.wide + 2.6;
    const all = wides.reduce((a, b) => a + b, 0) + gap * (word.length - 1);
    const [c, s] = [Math.cos(o.tilt ?? 0), Math.sin(o.tilt ?? 0)];
    let from = -all / 2;
    const letters = [...word].map((letter, i) => {
      const left = from;
      from += wides[i] + gap;
      const at = ([x, y]: Point): Point => {
        const [u, v] = [left + x * sizes[i], (y - 3) * sizes[i]];
        const up = v + (o.arch ?? 0) * (1 - ((u * 2) / all) ** 2);
        return [(o.at?.[0] ?? 0) + u * c - up * s, (o.at?.[1] ?? 0) + u * s + up * c];
      };
      return letter === " " ? [] : STROKES[letter].map((stroke) => stroke.map(at));
    });
    const [drop, edge] = [o.shadow ?? 2, (o.edge ?? 1.5) * 2];
    if (drop) for (const l of letters.flat()) d.line(l.map(([x, y]): Point => [x + drop, y - drop]), ink, o.wide + edge);
    if (edge) for (const l of letters.flat()) d.line(l, ink, o.wide + edge);
    letters.forEach((l, k) => l.forEach((line) => d.line(line, typeof o.fill === "function" ? o.fill(k) : o.fill, o.wide)));
    return d;
  };
  /** The dots of a cheap print, in rows that lean. How large each one is depends on where it is; under half a pixel there is none. */
  const dots = (k: number, z: number, mat: number, size: (u: number, v: number) => number, gap = 7) => {
    const [X, Y] = PICTURES[k].at;
    for (let i = -24; i <= 24; i++)
      for (let j = -24; j <= 24; j++) {
        const [x, y] = [X + ((i + j) * gap) / 2, Y + ((i - j) * gap) / 2];
        const r = size(x - X, y - Y);
        if (r > 0.6 && inside(k, x, y) < 3) scene.disc({ at: place(x, y, z), faces: [0, 0, 1], r: r * PIXEL, mat });
      }
  };
  /** The back of a picture, a sheet in squares of `cell` pixels. */
  const board = (k: number, paint: (u: number, v: number) => Paint, cell = 2.2) => {
    const d = new Drawing(cell);
    const [X, Y] = PICTURES[k].at;
    d.fill([X - 90, Y - 70], [X + 90, Y + 70], (x, y) => (inside(k, x, y) < 2.6 ? paint(x - X, y - Y) : null));
    put(d, [0, 0], -PAGE.deep + 0.012);
  };

  // ── the page: thick as the whole comic, with six holes in it ──
  const WALLS = [plum, sea, gold, maroon, bottle, night];
  const holes = (x: number, y: number) => Math.min(...PICTURES.map((_, k) => inside(k, x / PIXEL, (y - MIDDLE) / PIXEL))) * PIXEL * 0.96;
  const sheet = box(0, MIDDLE, -PAGE.deep / 2, PAGE.w * PIXEL, PAGE.h * PIXEL, PAGE.deep / 2);
  scene.add(shape((x, y, z) => Math.max(sheet.dist(x, y, z), -holes(x, y)), sheet.centre, sheet.reach), (x, y, z, _nx, ny, nz) => {
    if (nz < -0.4 || ny < -0.5) return null;
    if (nz > 0.6) return white;
    const [u, v] = [x / PIXEL, (y - MIDDLE) / PIXEL];
    const k = PICTURES.findIndex((_, i) => inside(i, u, v) < 4);
    if (k >= 0) return WALLS[k];
    return Math.sin((z * TAU) / 0.085) > 0.5 ? grey : pale;
  });
  // Ink around every picture and around the page.
  const lines = drawing();
  PICTURES.forEach((p) => {
    const corner = (x: (y: number) => number, y: (x: number) => number): Point => { let [a, b] = [0, y(0)]; for (let i = 0; i < 8; i++) { a = x(b); b = y(a); } return [a, b]; };
    const [a, b, c, d] = [corner(p.left, p.low), corner(p.right, p.low), corner(p.right, p.high), corner(p.left, p.high)];
    lines.line([a, b, c, d, a], ink, 2.8);
  });
  lines.line([[-PAGE.w, -PAGE.h], [PAGE.w, -PAGE.h], [PAGE.w, PAGE.h], [-PAGE.w, PAGE.h], [-PAGE.w, -PAGE.h]], ink, 1.8);
  put(lines, [0, 0], 0.03);

  const hero = scene.follower({ home: place(106, 68, 0.16), front: [1, 0, 0], from: place(-140, -84, 0.16), to: place(140, 88, 0.16), speed: 2.2, beside: [0, 0.1, 0], strolls: 14 });
  /** What a picture does when the cat or your pointer comes. */
  const comes = (k: number, reach = 0.95) => ({ reach, of: [hero], at: place(...PICTURES[k].at, 0.1) });
  const from = (k: number, x: number, y: number): Point => [PICTURES[k].at[0] + x, PICTURES[k].at[1] + y];

  // ── 1: the Moon is gone, and the telephone rings ──
  board(0, () => violet);
  dots(0, -PAGE.deep + 0.024, plum, (u, v) => 3.1 - (v + 46) * 0.05 + u * 0.012);
  const pane = drawing();
  pane.form([[-21, -20], [21, -20], [21, 20], [-21, 20]], navy, { sharp: true });
  for (const [x, y] of [[-15, 13], [14, -3], [-12, -4], [16, 14], [2, 17]] as Point[]) pane.dot(x, y, cream).dot(x + 1, y, cream).dot(x - 1, y, cream).dot(x, y + 1, cream).dot(x, y - 1, cream);
  pane.area([[-20, -20], [-20, -10], [-13, -10], [-13, -6], [-7, -6], [-7, -12], [0, -12], [0, -8], [8, -8], [8, -14], [14, -14], [14, -9], [20, -9], [20, -20]], night);
  // Where the Moon was there is only a dashed line.
  for (let i = 0; i < 12; i++) pane.line(ellipse(2, 4, 10, 10, (i / 12) * TAU, ((i + 0.55) / 12) * TAU, 5), cream, 1.3);
  pane.line([[-21, 0], [21, 0]], ink, 1).line([[0, -20], [0, 20]], ink, 1);
  pane.line([[-22, -21], [22, -21], [22, 21], [-22, 21], [-22, -21]], cream, 2.4).line([[-24, -23], [24, -23], [24, 23], [-24, 23], [-24, -23]], ink, 1.4);
  show(0, pane, [15, 18], -0.24);
  const table = drawing();
  table.form([[-60, -30], [60, -30], [60, 0], [-60, 0]], tan, { sharp: true });
  table.fill([-60, -3], [60, -1], orange);
  for (const x of [-34, 6, 38]) table.line([[x, -6], [x + 9, -7], [x + 20, -6]], brown, 1.2);
  show(0, table, [0, -30], -0.16);
  const phone = scene.part({ pivot: place(...from(0, -20, -24), -0.08), axis: [0, 0, 1], swing: 0.045, beats: 34, near: { ...comes(0), wakes: true } });
  const body = drawing();
  body.form([[-20, -11], [20, -11], [15, 8], [8, 12], [-8, 12], [-15, 8]], red, { sharp: true });
  body.line([[-16, -8], [16, -8]], deepRed, 2);
  body.ball(0, 0, 8, white).spot(0, 0, 2.6, red);
  for (let i = 0; i < 8; i++) body.spot(Math.cos((i / 8) * TAU) * 5.6, Math.sin((i / 8) * TAU) * 5.6, 0.9, ink);
  put(body, from(0, -20, -18), -0.09, phone);
  const receiver = scene.part({ pivot: place(...from(0, -20, -4), -0.07), axis: [0, 0, 1], swing: 0.13, beats: 30, near: { ...comes(0), wakes: true, move: [0, 0.07, 0] } });
  const horn = drawing();
  horn.limb([[-17, 0], [-10, 5], [10, 5], [17, 0]], 5.4, red);
  horn.ball(-18, -2, 5.2, red).spot(-20, 0, 1.2, pink);
  horn.ball(18, -2, 5.2, red);
  put(horn, from(0, -20, -2), -0.075, receiver);
  const help = scene.part({ pivot: place(...from(0, -17, 22), 0.03), axis: [0, 0, 1], swing: 0.06, beats: 12, near: { ...comes(0), wakes: true, move: [0, 0.04, 0.1] } });
  const bubble = drawing();
  bubble.form([...star(11, 32, 22, 0.78)], white, { sharp: true });
  shout(bubble, "HELP", { high: 11.5, wide: 2.9, fill: red, tilt: 0.1, shadow: 0, edge: 1.1, gap: 4 });
  put(bubble, from(0, -15, 25), -0.02, help);
  /** Somebody asleep in a basket, until it gets loud. */
  const basket = drawing();
  basket.limb([[-17, -8], [-19, 0]], 3, tan);
  basket.form([[-19, -1], [-17, -11], [17, -11], [19, -1], [0, -3]], tan, { sharp: true });
  for (const y of [-5, -8]) basket.line([[-16, y], [16, y]], brown, 1.1);
  const snoozes = drawing();
  snoozes.form([[-14, -2], [-13, 6], [-2, 10], [11, 7], [16, -2]], ginger);
  for (const x of [2, 7, 11]) snoozes.line([[x, 8 - (x - 2) * 0.3], [x + 1.4, 3]], rust, 1.6);
  const face = (d: Inked, awake: boolean) => {
    d.form([[-16, 9], [-14, 17], [-9, 13]], ginger, { sharp: true });
    d.form([[-3, 13], [1, 17], [3, 9]], ginger, { sharp: true });
    d.form(ellipse(-6.5, 6, 10.5, 8.6), ginger);
    d.area(ellipse(-6.5, 2.4, 5.4, 3.4), cream).dot(-6, 4, rose).dot(-7, 4, rose).line([[-9, 1.6], [-6.5, 2.4], [-4, 1.6]], ink, 0.9);
    if (awake) for (const x of [-11, -2]) d.spot(x, 7.6, 3.1, ink).spot(x, 7.6, 2.3, white).spot(x, 7.4, 1.1, ink);
    else for (const x of [-11, -2]) d.line([[x - 2.4, 7], [x, 5.6], [x + 2.4, 7]], ink, 1.1);
  };
  const [asleep, awake] = [snoozes, drawing().with(snoozes)];
  face(asleep, false);
  face(awake, true);
  const S = from(0, 24, -21);
  put(asleep, S, -0.075, scene.part({ pivot: place(...S), near: { ...comes(0, 0.8), when: "far" } }));
  put(awake, [S[0], S[1] + 2], -0.075, scene.part({ pivot: place(...S), near: { ...comes(0, 0.8), when: "near" } }));
  show(0, basket, [24, -21], -0.06);

  // ── 2: a mouse with a hook takes the Moon, because it is cheese ──
  board(1, () => sky);
  dots(1, -PAGE.deep + 0.024, cyan, (_u, v) => 3.4 - (v + 46) * 0.042);
  const towers = (seed: number, count: number, low: number, high: number, step: number, wall: Paint, lit: Paint | null): Drawing => {
    const d = drawing();
    for (let i = 0; i < count; i++) {
      const [x, h, w] = [(i - (count - 1) / 2) * step, mix(low, high, Math.abs(Math.sin(i * 2.4 + seed))), step * 0.56];
      d.form([[x - w, -30], [x + w, -30], [x + w, h], [x - w, h]], wall, { sharp: true, line: 1.4 });
      if (lit !== null) for (let r = h - 5; r > -28; r -= 6) for (const k of [-1, 0, 1]) if (Math.sin(i * 9 + r * 1.7 + k * 5 + seed) > -0.3) d.fill([x + k * w * 0.55 - 1, r - 1.5], [x + k * w * 0.55 + 1, r + 1.5], lit);
    }
    return d;
  };
  show(1, towers(1.2, 9, -4, 14, 14, blue, null), [0, -34], -0.25);
  show(1, towers(2.9, 7, -12, 8, 19, navy, yellow), [3, -34], -0.12);
  const theft = scene.part({ pivot: place(...from(1, 0, 10), -0.18), axis: [0, 0, 1], swing: 0.05, beats: 5, move: [0.02, 0.05, 0], near: { ...comes(1), move: [-0.05, 0.12, 0], turn: 0.05 } });
  const MOON = from(1, 26, 6);
  const cheese = (d: Inked, r: number) => {
    d.ball(0, 0, r, yellow, 1.8).area(ellipse(0, 0, r, r).map(([x, y]): Point => [x, y]), yellow);
    d.area([...ellipse(0, 0, r, r, -1.9, 0.9, 20), ...ellipse(-r * 0.22, r * 0.16, r * 0.98, r * 0.98, 0.7, -1.7, 20)], gold);
    for (const [x, y, q] of [[-0.56, 0.5, 0.17], [0.6, 0.42, 0.13], [0.52, -0.52, 0.16], [-0.62, -0.38, 0.11], [0.06, 0.74, 0.1], [-0.1, -0.76, 0.12]]) d.spot(x * r, y * r, q * r + 0.9, ink).spot(x * r, y * r, q * r, orange);
    return d;
  };
  const moon = cheese(drawing(), 24);
  // It didn't see that coming.
  for (const x of [-8, 7]) moon.spot(x, 3, 4.2, ink).spot(x, 3, 3.3, white).spot(x - 1, 3.6, 1.5, ink);
  moon.spot(-0.5, -8, 4, ink).spot(-0.5, -8.6, 2.6, maroon).line([[-13, 10], [-6, 12]], ink, 1.3).line([[5, 12], [12, 10]], ink, 1.3);
  put(moon, MOON, -0.19, theft);
  const TUB = from(1, -31, 14);
  const rope = drawing();
  rope.line([[-46, 17], [-38, 24], [-26, 24.5], [-18, 19], [-15, 12]], ink, 3.6).line([[-46, 17], [-38, 24], [-26, 24.5], [-18, 19], [-15, 12]], tan, 1.6);
  put(rope, MOON, -0.17, theft);
  const craft = drawing();
  craft.line([[0, 16], [0, 30]], ink, 3.4).line([[0, 16], [0, 30]], grey, 1.4);
  // The pilot: a hat, a grin and a cape.
  craft.form([[-15, 0], [-12, 9], [-7, 6], [8, 6], [13, 1]], violet);
  craft.ball(-9, 16, 5.6, pale).spot(-9, 16, 3, pink);
  craft.ball(9, 16, 5.6, pale).spot(9, 16, 3, pink);
  craft.form(ellipse(0, 9.5, 9.4, 8), pale);
  craft.form([[-9, 16], [9, 16], [9, 18], [6, 18], [6, 28], [-6, 28], [-6, 18], [-9, 18]], ink, { sharp: true, line: 1 }).fill([-5, 18], [5, 20], red);
  craft.spot(3.6, 11.4, 2.6, ink).spot(3.6, 11.4, 1.9, white).dot(4.4, 11.4, ink).dot(5, 11.4, ink).spot(-3.8, 11.4, 2.6, ink).spot(-3.8, 11.4, 1.9, white).dot(-3, 11.4, ink).dot(-2.4, 11.4, ink);
  craft.line([[-7, 15], [-1.6, 13.4]], ink, 1.5).line([[7, 15], [1.6, 13.4]], ink, 1.5);
  craft.area([[-5, 6.6], [6, 6.6], [3.4, 2.6], [-2.6, 2.6]], ink).fill([-3, 5], [4, 6], white).spot(0.4, 8.2, 1.3, rose);
  craft.form([[-17, 1], [-14, -13], [-8, -17], [8, -17], [14, -13], [17, 1]], tan, { sharp: true });
  for (const x of [-8, 0, 8]) craft.line([[x, 0], [x * 0.82, -16]], brown, 1.1);
  craft.line([[-16, -3], [16, -3]], grey, 2).line([[-13.6, -12], [13.6, -12]], grey, 2);
  craft.form([[15, -2], [15, 5], [28, 7], [28, 3], [19, 0]], grey, { sharp: true });
  put(craft, TUB, -0.13, theft);
  const rotor = scene.part({ pivot: place(TUB[0], TUB[1] + 30, -0.13), turns: 26, near: { ...comes(1), move: [-0.05, 0.12, 0] } });
  const blade = drawing();
  blade.form([[-22, 0], [-13, 2.6], [0, 1], [13, 2.6], [22, 0], [13, -2.4], [0, -1], [-13, -2.4]], red, { line: 1.3 });
  put(blade, [TUB[0], TUB[1] + 30], -0.13, rotor, true);

  // ── 3: off to the rescue ──
  const FROM: Point = [-60, -62];
  const ray = (u: number, v: number, n: number) => Math.sin(Math.atan2(v - FROM[1], u - FROM[0]) * n) > 0;
  board(2, (u, v) => (ray(u, v, 38) ? yellow : orange), 1.5);
  show(2, towers(0.4, 7, -14, 6, 18, blue, cream), [0, -36], -0.24);
  const puff = drawing();
  for (const line of [true, false]) for (const [x, y, r] of [[0, 0, 13], [-15, -5, 10], [15, -4, 11], [-6, 10, 8], [9, 9, 9], [26, -8, 7]]) puff.spot(x, y, r + (line ? 1.7 : 0), line ? ink : white);
  puff.line(ellipse(3, 0, 8, 8, 3.6, 5.6, 9), grey, 1.4).line(ellipse(16, -5, 6, 6, 3.8, 5.8, 9), grey, 1.4);
  show(2, puff, [-30, -34], -0.1);
  const whoosh = scene.part({ pivot: place(...from(2, 0, 0), -0.05), axis: [0, 0, 1], swing: 0.03, beats: 6, near: { ...comes(2), move: [0.05, 0.03, 0.08] } });
  put(shout(drawing(), "WHOOSH", { high: 12, grow: 1.8, wide: 4, fill: red, tilt: 0.27, gap: 5 }), from(2, 2, -15), -0.05, whoosh);

  // ── 4: a mouse in a robot, for as long as that goes well ──
  board(3, (u, v) => (Math.sin(Math.atan2(v + 6, u - 20) * 17) > 0 ? deepRed : maroon), 1.5);
  dots(3, -PAGE.deep + 0.024, red, (u, v) => Math.min(2.7, flat(u - 20, v + 6) * 0.045 - 1.3));
  show(3, towers(4.1, 8, -16, 2, 20, plum, null), [0, -36], -0.25);
  const R = from(3, 26, -8);
  const reels = { ...comes(3), at: place(R[0] - 8, R[1], 0.1) };
  const stands = scene.part({ pivot: place(R[0] + 6, R[1] - 40, -0.12), axis: [0, 0, 1], swing: 0.025, beats: 5, near: { ...reels, turn: -0.16 } });
  const robot = drawing();
  for (const s of [-1, 1]) {
    robot.limb([[s * 11, -22], [s * 13, -36]], 7, dark);
    robot.form([[s * 13 - 9, -44], [s * 13 + 9, -44], [s * 13 + 8, -36], [s * 13 - 8, -36]], grey, { sharp: true });
  }
  robot.form([[-23, -24], [23, -24], [28, 12], [20, 20], [-20, 20], [-28, 12]], pale, { sharp: true });
  robot.area([[12, -23], [22, -23], [27, 12], [19.6, 19], [14, 19]], grey);
  for (const s of [-1, 1]) { robot.spot(s * 10, 6, 7.4, ink).spot(s * 10, 6, 6, yellow).spot(s * 10 - 2, 5, 2.4, ink); robot.line([[s * 19, 15], [s * 4, 11]], ink, 2.6); }
  robot.fill([-15, -14], [15, -5], ink);
  for (let x = -13; x <= 13; x += 5) robot.area([[x - 2, -5.4], [x + 2, -5.4], [x, -9]], white).area([[x - 2, -13.6], [x + 2, -13.6], [x, -10]], white);
  for (const [x, y] of [[-21, 9], [21, 9], [-19, -20], [19, -20]] as Point[]) robot.spot(x, y, 1.5, dark);
  // The dome, and the thief at the levers.
  robot.form(ellipse(0, 20, 20, 23, 0, Math.PI, 18), cyan, { sharp: true });
  robot.ball(-8, 31, 4, pale, 1.3).spot(-8, 31, 1.9, pink);
  robot.ball(8, 31, 4, pale, 1.3).spot(8, 31, 1.9, pink);
  robot.form(ellipse(0, 27, 8, 6.4), pale, { line: 1.3 });
  robot.form([[-4.6, 32], [4.6, 32], [4, 38], [-4, 38]], ink, { sharp: true, line: 1 });
  for (const x of [-3, 3]) robot.spot(x, 28.4, 1.1, ink);
  robot.line([[-3, 24.4], [0, 23.4], [3, 24.4]], ink, 1).line([[14, 32], [16, 27]], white, 1.8);
  put(robot, R, -0.13, stands);
  const hits = (side: -1 | 1) => {
    const [x, y] = [R[0] + side * 27, R[1] + 10];
    const arm = scene.part({ pivot: place(x, y, -0.09), axis: [0, 0, 1], swing: 0.12, beats: side < 0 ? 5 : 7, near: { ...reels, turn: side * 0.7 - 0.16, move: [0.1, -0.02, 0] } });
    const d = drawing();
    d.limb([[0, 0], [side * 14, 6], [side * 19, 19]], 6, dark);
    d.ball(0, 0, 5, grey);
    d.form([[side * 19 - 8, 17], [side * 19 + 8, 17], [side * 19 + 10, 26], [side * 19 + 3, 33], [side * 19 + 2, 26], [side * 19 - 3, 26], [side * 19 - 4, 33], [side * 19 - 10, 26]], red, { sharp: true });
    put(d, [x, y], -0.09, arm);
    return arm;
  };
  const arms = [hits(-1), hits(1)];
  const P = from(3, -32, 13);
  const pow = scene.part({ pivot: place(...P, 0.04), axis: [0, 0, 1], swing: 0.06, beats: 16, near: { ...reels, when: "near", reach: 1.05 } });
  const bang = drawing();
  bang.form(star(13, 42, 32, 0.7, 2), orange, { sharp: true, line: 2.2 });
  bang.form(star(13, 34, 25, 0.72, 2), yellow, { sharp: true, line: 1.2 });
  shout(bang, "POW", { high: 21, wide: 5.6, fill: blue, tilt: 0.16, gap: 7 });
  put(bang, P, 0.05, pow);

  // ── 5: it is back, with a plaster ──
  board(4, () => teal);
  dots(4, -PAGE.deep + 0.024, bottle, (_u, v) => (v + 20) * 0.052);
  const back = scene.part({ pivot: place(...from(4, 0, 18), -0.2), axis: [0, 0, 1], swing: 0.07, beats: 6, near: { ...comes(4), wakes: true } });
  const home = cheese(drawing(), 15);
  home.line([[-7, 1], [-5, 2.6], [-3, 1]], ink, 1.2).line([[3, 1], [5, 2.6], [7, 1]], ink, 1.2).area(ellipse(0, -3, 5, 5, Math.PI, TAU, 10), maroon).line([[-5, -3], [5, -3]], ink, 1.1);
  home.line([[2, 12], [11, 6]], ink, 5.4).line([[2, 12], [11, 6]], pink, 3.4).dot(6, 9, white).dot(7, 9, white).dot(7, 8, white);
  put(home, from(4, 0, 6), -0.2, back);
  const cheers = scene.part({ pivot: place(...from(4, 0, 30), -0.04), axis: [0, 0, 1], swing: 0.05, beats: 8, near: { ...comes(4), wakes: true, move: [0, 0.03, 0.1] } });
  const INKS = [yellow, pink, white, orange, yellow, pink];
  put(shout(drawing(), "HOORAY", { high: 13, wide: 3.8, fill: (k) => INKS[k], arch: 7, gap: 5.6 }), from(4, 0, 32), -0.04, cheers);
  type Fan = { x: number; y: number; z: number; fur: Paint; shirt: Paint; ears: (d: Inked) => void; face: (d: Inked) => void };
  const smile = (d: Drawing, y = -2) => d.area(ellipse(0, y, 3.6, 4, Math.PI, TAU, 9), maroon).line([[-3.6, y], [3.6, y]], ink, 1);
  const eyes = (d: Drawing, y = 2.4, x = 3.6) => { for (const s of [-1, 1]) d.line([[s * x - 1.6, y - 0.8], [s * x, y + 0.8], [s * x + 1.6, y - 0.8]], ink, 1.1); };
  const fans: Fan[] = [
    { x: -30, y: -20, z: -0.13, fur: tan, shirt: blue, ears: (d) => { for (const s of [-1, 1]) d.ball(s * 7.4, 7, 3.4, tan, 1.5).spot(s * 7.4, 7, 1.6, brown); }, face: (d) => { eyes(d); d.area(ellipse(0, -1.6, 4.4, 3.2), cream).spot(0, 0.2, 1.4, ink); smile(d, -2.4); } },
    { x: 1, y: -17, z: -0.13, fur: pink, shirt: orange, ears: (d) => { for (const s of [-1, 1]) d.form([[s * 3, 8], [s * 9, 11], [s * 9, 4]], rose, { sharp: true, line: 1.4 }); }, face: (d) => { eyes(d); d.spot(0, -0.6, 3.6, rose).dot(-1, -0.6, ink).dot(1, -0.6, ink); d.line([[-3, -5], [0, -6.4], [3, -5]], ink, 1.1); } },
    { x: 31, y: -21, z: -0.13, fur: white, shirt: red, ears: (d) => { for (const s of [-1, 1]) { d.limb([[s * 3.6, 6], [s * 5.6, 19]], 4, white); d.line([[s * 4.2, 9], [s * 5.4, 17]], pink, 1.6); } }, face: (d) => { eyes(d); d.dot(0, 0, rose).dot(1, 0, rose).dot(-1, 0, rose); smile(d); } },
    { x: -14, y: -35, z: -0.06, fur: green, shirt: violet, ears: (d) => { for (const s of [-1, 1]) d.ball(s * 5.4, 9.4, 4, white, 1.5).spot(s * 5.4, 10.4, 1.7, ink); }, face: (d) => { d.line([[-5, -1], [-2.4, -3.4], [2.4, -3.4], [5, -1]], ink, 1.3).dot(-1, 1.6, ink).dot(1, 1.6, ink); } },
    { x: 17, y: -36, z: -0.06, fur: yellow, shirt: blue, ears: (d) => { for (const [x, y] of [[-2, 14], [2, 15], [6, 13]] as Point[]) d.limb([[1, 8], [x, y]], 1.6, yellow, 1.2); }, face: (d) => { eyes(d); d.form([[-5, -1], [5, -1], [3, -5], [-3, -5]], orange, { sharp: true, line: 1.2 }); } },
  ];
  const crowd = fans.map((f, i) => {
    const at = from(4, f.x, f.y);
    const part = scene.part({ pivot: place(at[0], at[1] - 20, f.z), axis: [0, 0, 1], swing: 0.09, move: [0, f.z > -0.1 ? 0.05 : 0.09, 0], beats: 13 + (i % 3) * 2, start: i * 0.9, near: { ...comes(4), wakes: true } });
    const d = drawing();
    for (const s of [-1, 1]) { d.limb([[s * 6, -13], [s * 13, -5], [s * 14, 6]], 4.4, f.fur); }
    // Down to where the page hides them, so that nobody has an end when they jump.
    const low = -PAGE.h + 3 - at[1];
    d.form([[-9, low], [-9, -12], [-5, -7], [5, -7], [9, -12], [9, low]], f.shirt, { sharp: true });
    f.ears(d);
    d.ball(0, 0, 8.4, f.fur);
    f.face(d);
    put(d, at, f.z, part);
    return part;
  });

  // ── 6: the end ──
  board(5, () => night);
  dots(5, -PAGE.deep + 0.024, navy, (_u, v) => (v + 52) * 0.036);
  const starry = (x: number, y: number, r: number) => { const d = drawing(); d.line([[-r, 0], [r, 0]], cream, 1).line([[0, -r], [0, r]], cream, 1); if (r > 2) d.spot(0, 0, 1.2, cream); return put(d, from(5, x, y), -0.28); };
  for (const [x, y, r] of [[-28, 38, 3], [10, 42, 2], [30, 30, 3], [-10, 26, 1], [24, 10, 1], [-32, 14, 2], [2, 34, 1], [33, 44, 1]]) starry(x, y, r);
  const cradle = scene.part({ pivot: place(...from(5, 0, 10), -0.14), axis: [0, 0, 1], swing: 0.07, beats: 3, near: { ...comes(5), move: [0, 0.03, 0.05] } });
  const bed = drawing();
  bed.form([...ellipse(0, 8, 36, 37, Math.PI * 0.94, TAU * 1.03, 28), ...ellipse(0, 20, 30, 24, -0.12, -Math.PI + 0.12, 22)], yellow, { sharp: true, line: 1.9 });
  for (const [x, y, q] of [[-19, -14, 3], [-3, -20, 3.8], [15, -17, 3.2], [27, -3, 2.6], [-28, 2, 2.4]]) bed.spot(x, y, q + 0.9, ink).spot(x, y, q, orange);
  put(bed, from(5, 0, 2), -0.15, cradle);
  const pair = drawing();
  // The cat, the mouse beside it, and one cape over both.
  pair.form([[-22, 12], [-20, 21], [-14, 16]], ginger, { sharp: true });
  pair.form([[-9, 17], [-4, 21], [-3, 12]], ginger, { sharp: true });
  pair.form(ellipse(-12, 7, 11, 9.4), ginger);
  pair.area(ellipse(-12, 3, 6, 3.8), cream).dot(-12, 5, rose).dot(-13, 5, rose).line([[-15, 2.4], [-12, 3.4], [-9, 2.4]], ink, 1);
  for (const x of [-17, -7]) pair.line([[x - 2.4, 8.6], [x, 7], [x + 2.4, 8.6]], ink, 1.2);
  pair.ball(6, 8, 4.4, pale, 1.4).spot(6, 8, 2.2, pink);
  pair.ball(18, 7, 4.4, pale, 1.4).spot(18, 7, 2.2, pink);
  pair.form(ellipse(11.6, 0.6, 7.6, 6.4), pale);
  pair.line([[6.6, 1.6], [8.4, 0.4], [10.2, 1.6]], ink, 1.1).line([[13, 1.6], [14.8, 0.4], [16.6, 1.6]], ink, 1.1).spot(11.6, -1.6, 1.3, rose);
  pair.form([[-25, 0], [-12, -2], [0, -3], [12, -6], [23, -3], [24, -11], [15, -14], [8, -10], [0, -15], [-9, -11], [-18, -13], [-26, -8]], red);
  pair.line([[-14, -5], [-13, -10]], deepRed, 1.6).line([[2, -6], [1, -12]], deepRed, 1.6).line([[15, -8], [15, -11]], deepRed, 1.6);
  put(pair, from(5, 0, 8), -0.12, cradle);
  const snores = [0, 1, 2].map((i) => {
    const at = from(5, -20 + i * 13, 34 + i * 5);
    const part = scene.part({ pivot: place(...at, -0.1), axis: [0, 0, 1], swing: 0.22, move: [0.02, 0.05, 0], beats: 4, start: i * 0.9 });
    put(shout(drawing(), "Z", { high: 6 + i * 2.6, wide: 1.6 + i * 0.4, fill: white, tilt: -0.1, shadow: 0, edge: 1 }), at, -0.1, part);
    return part;
  });
  const caption = drawing();
  caption.form([[-33, -8], [33, -8], [33, 8], [-33, 8]], cream, { sharp: true });
  shout(caption, "THE END", { high: 7, wide: 1.7, fill: ink, shadow: 0, edge: 0, gap: 3 });
  put(caption, from(5, 0, -39), 0.03);

  // ── the cat in the cape, drawn on both sides ──
  const H: Point = [106, 68];
  const flies = (o: { swing?: number; beats?: number; pivot?: Point; turn?: number }) => scene.part({ pivot: place(...(o.pivot ?? H), 0.16), axis: [0, 0, 1], swing: o.swing ?? 0.05, beats: o.beats ?? 6, with: { who: hero } });
  const cape = drawing();
  cape.form([[8, 7], [-6, 13], [-22, 17], [-41, 13], [-37, 6], [-43, 1], [-30, -2], [-12, 1], [4, 2]], red);
  cape.curve([[2, 7], [-16, 9], [-36, 8]], deepRed, 1.7).curve([[0, 4], [-16, 4], [-34, 2]], deepRed, 1.5);
  const flutter = flies({ swing: 0.13, beats: 22, pivot: [H[0] + 6, H[1] + 6] });
  put(cape, H, 0.14, flutter, true);
  const suit = flies({});
  const cat = drawing();
  cat.limb([[-14, -4], [-26, -13], [-36, -11], [-40, -4]], 3.4, ginger);
  cat.line([[-31, -13.6], [-32.4, -10.6]], rust, 1.8).line([[-38.6, -8.6], [-36, -7]], rust, 1.8);
  cat.limb([[-10, -3], [-22, -4], [-31, -2]], 6, blue);
  cat.limb([[-9, -4], [-20, -8], [-28, -8]], 6, blue);
  for (const [x, y] of [[-32, -2], [-29.5, -8]] as Point[]) cat.limb([[x, y], [x - 5, y + 0.6]], 6.4, red);
  cat.form([[-14, 0], [-6, 5], [6, 6], [12, 2], [10, -6], [0, -9], [-10, -8]], blue);
  cat.line([[-9.6, 4], [-8.4, -8]], yellow, 2.4);
  cat.ball(2.6, -1.6, 4, yellow, 1.2).area([[0.2, -1.6], [2.6, 0], [4.4, -1.6], [2.6, -3.2]], red).area([[0.8, -1.6], [-0.8, -0.2], [-0.8, -3]], red);
  cat.limb([[8, -4], [20, -8], [30, -5]], 5.4, blue);
  cat.ball(34, -4.4, 4.4, red, 1.6);
  cat.form([[9, 14], [9.6, 24], [17, 18]], ginger, { sharp: true });
  cat.form([[20, 18], [27, 23], [27, 13]], ginger, { sharp: true });
  cat.form(ellipse(18, 9.6, 11.4, 9.6), ginger);
  cat.area([[7.6, 14], [28.6, 14.4], [28.8, 8.4], [22, 7.6], [18.6, 9.6], [14, 7.6], [7, 8.6]], red);
  for (const x of [14, 24]) cat.spot(x, 11, 3.1, ink).spot(x, 11, 2.4, white).spot(x + 0.8, 11, 1.2, ink);
  cat.area(ellipse(20.4, 4.4, 6.4, 4), cream).spot(21, 7, 1.3, rose).line([[16.6, 3.6], [20, 2.4], [24, 4.2]], ink, 1.1);
  put(cat, H, 0.16, suit, true);
  // What it leaves behind while it flies.
  const rushing = scene.part({ pivot: place(...H, 0.15), with: { who: hero, when: "goes" } });
  const rush = drawing();
  for (const [y, a, b] of [[14, -52, -74], [6, -50, -92], [-3, -48, -80], [-11, -46, -66]]) rush.line([[a, y], [b, y]], ink, [2.6, 0.8]).line([[a - 1, y], [b + 6, y]], white, [1.2, 0.4]);
  put(rush, H, 0.15, rushing, true);

  // ── what your clicks do ──
  const at = (k: number, x: number, y: number) => place(...from(k, x, y), 0);
  scene.spot("Answer the telephone", at(0, -20, -14), 0.36, act.hop(receiver, 1.1, 0.34, { turn: 1 }), act.swing(phone, 0.8, { turn: 0.16 }), act.spin(help, 0.9, 0, { move: [0, 0.05, 0.3] }));
  const away = [-0.5, 1.5, 0] as Vec3;
  scene.spot("Let the thief fly off", at(1, -4, 10), 0.5, act.go(theft, 4.4, { move: away, turn: 0.12 }), act.go(rotor, 4.4, { move: away }));
  const wind = burstOf(scene, { speed: 1.5, gravity: 0, seconds: 1.1, at: at(2, 4, -8) }, Array.from({ length: 60 }, (_, i) => { const w = kit.between(0.1, 0.5); return { at: place(...from(2, kit.between(-44, 34), kit.between(-30, 14)), 0.05), faces: [Math.cos(w), Math.sin(w), 0.1] as Vec3, r: 0.014, mat: i % 3 ? white : red, start: kit.rnd() * 0.7 }; }));
  scene.spot("Shake the big WHOOSH", at(2, 6, -12), 0.42, act.swing(whoosh, 0.9, { turn: 0.12, move: [0.06, 0.04, 0.2] }), act.burst(wind));
  const bolts = scene.burst({ at: place(R[0] - 12, R[1] + 6, 0.05), count: 90, mat: [yellow, grey, white, orange], r: 0.022, speed: 1.9, gravity: 2.2, seconds: 1.4, spread: 1, way: [-0.2, 0.7, 0.4], wide: 0.2 });
  const punch = (after = 0) => [act.go(stands, 2.6, { turn: -0.62, after }), ...arms.map((a, i) => act.go(a, 2.6, { turn: i ? 1.4 : -1.5, move: [0.42, -0.16, 0], after })), act.hop(pow, 0.7, 0.05, { turn: 0.3, after }), act.burst(bolts, after)];
  scene.spot("Knock the robot over", at(3, 24, -10), 0.44, ...punch());
  const confetti = scene.burst({ at: at(4, 0, 30), count: 150, mat: [yellow, pink, white, red, blue], r: 0.02, speed: 0.9, gravity: 0.9, seconds: 2.6, spread: 1, way: [0, 0.6, 0.5], wide: 0.5 });
  const jump = (after = 0) => [...crowd.map((p, i) => act.hop(p, 0.6, i > 2 ? 0.1 : 0.24, { after: after + i * 0.07 })), ...crowd.map((p, i) => act.hop(p, 0.6, i > 2 ? 0.08 : 0.18, { after: after + 0.72 + i * 0.05 })), act.burst(confetti, after)];
  scene.spot("Let the crowd jump", at(4, 4, -26), 0.4, ...jump());
  // A slice of cheese crosses the gap between two pictures.
  const [thrown, lands]: Point[] = [from(4, -42, -8), [R[0] + 2, R[1] + 2]];
  const slice = scene.part({ pivot: place((thrown[0] + lands[0]) / 2, (thrown[1] + lands[1]) / 2, 0.09), axis: [0, 0, 1], away: true });
  const wedge = drawing();
  wedge.form([[-11, -5], [10, -7], [10, 3], [4, 7]], yellow, { sharp: true });
  wedge.line([[-10, -4], [9, 2]], ink, 1).spot(4, -3, 1.6, orange).spot(-2, -3.6, 1.2, orange).spot(7, 0, 1, orange);
  put(wedge, [(thrown[0] + lands[0]) / 2, (thrown[1] + lands[1]) / 2], 0.09, slice);
  const splash = scene.part({ pivot: place(...lands, 0.08), axis: [0, 0, 1], away: true });
  const mess = drawing();
  const blob = Array.from({ length: 22 }, (_, i): Point => { const [r, w] = [i % 2 ? 0.72 : 1 - 0.14 * Math.abs(Math.sin(i * 1.9)), (i / 22) * TAU]; return [Math.cos(w) * 41 * r, Math.sin(w) * 29 * r]; });
  mess.form(blob, yellow, { line: 2 });
  for (const [x, long] of [[-20, 40], [-4, 34], [14, 43], [27, 30]]) mess.limb([[x, -12], [x, -long]], 5, yellow, 1.8);
  mess.area(looped(blob.map(([x, y]): Point => [x * 0.94, y * 0.94])), yellow);
  for (const [x, y, r] of [[-27, 9, 3], [25, 10, 3.6], [-12, -15, 2.6], [20, -13, 3]]) mess.spot(x, y, r, orange);
  shout(mess, "SPLAT", { at: [0, 1], high: 15, wide: 4, fill: red, tilt: -0.08, gap: 5 });
  put(mess, lands, 0.08, splash);
  const halfway = ([a, b]: Point[]): Vec3 => [((b[0] - a[0]) / 2) * PIXEL, ((b[1] - a[1]) / 2) * PIXEL, 0];
  scene.spot("Throw a cheese at the robot", at(4, -34, -16), 0.22, act.hop(crowd[0], 0.5, 0.2), act.pass(slice, 0.7, halfway([thrown, lands]), 0.2), act.hop(slice, 0.7, 0.4, { turn: 5, after: 0.2 }), act.pass(splash, 2.8, [0, -0.09, 0], 0.88), act.swing(stands, 1, { turn: -0.2, after: 0.9 }));
  scene.spot("Bounce the Moon", at(4, 0, 8), 0.24, act.hop(back, 1, 0.16, { turn: 0.5 }), act.spin(cheers, 0.9, 0, { move: [0, 0.04, 0.26] }));
  scene.spot("Rock the sleepers", at(5, 0, 0), 0.4, act.swing(cradle, 2.2, { turn: 0.24 }), ...snores.map((p, i) => act.hop(p, 1.6, 0.24, { turn: 0.5, after: i * 0.16 })));
  const [high, low]: Point[] = [from(5, 47, 47), from(5, -44, 20)];
  const falling = scene.part({ pivot: place((high[0] + low[0]) / 2, (high[1] + low[1]) / 2, -0.25), away: true });
  const comet = drawing();
  comet.line([[1, 0.4], [30, 9]], sea, [4, 0.8]).line([[1, 0.4], [21, 6.3]], cream, [2.4, 0.8]);
  comet.area(star(5, 7.4, 7.4, 0.44, 0).map(([x, y]): Point => [-y, x]), yellow);
  put(comet, [(high[0] + low[0]) / 2, (high[1] + low[1]) / 2], -0.25, falling);
  scene.spot("Send a falling star by", at(5, 22, 36), 0.24, act.pass(falling, 1.7, halfway([high, low])));
  const stops: Point[] = [from(0, 6, 4), from(1, 0, -14), from(3, -26, -6), from(3, 6, 4), from(4, 0, 18), from(5, 0, 24)];
  const { acts, at: times } = route(scene, hero, stops.map((p) => place(...p, 0.16)));
  scene.spot("Send the cat through the story", { who: hero, at: place(...H, 0.16) }, 0.3, ...acts, ...punch(times[3] - 0.15), ...jump(times[4] + 0.1));
  return scene;
}
