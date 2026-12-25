import { catOf, watching } from "../animals";
import { Drawing, ellipse, Inked, PIXEL } from "../drawing";
import { burstOf, lathe, NOTE, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, flat, fract, melted, noise, ring, shape, sphere, unit, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

/** What is drawn in the book is given in pixels of the finished picture, y up, with (0, 0) in the middle of the fold. */
type Point = [number, number];
const TAU = Math.PI * 2;
/** Half the open book, and the height of its middle. */
const BOOK = { w: 2.42, h: 1.42, middle: 1.62 };
/** An open page rises from the fold and sinks again towards its edge. */
const page = (x: number) => { const u = Math.abs(x); return 0.17 * (1 - Math.exp(-u / 0.15)) - 0.034 * u * u; };
const slope = (x: number) => { const u = Math.abs(x); return Math.sign(x) * ((0.17 / 0.15) * Math.exp(-u / 0.15) - 0.068 * u); };

export function knightAndSnail(): Scene {
  const scene = new Scene("knight-and-snail", "Knight and snail", { rock: "#5C5348", grass: "#3E8450", wall: "#F2E0B8", roof: "#DC3F2A", wood: "#54331F", water: "#3F86DC", light: "#F2B52C", pine: "#2140A0", cloth: "#A8284A", bloom: "#F2A468", metal: "#9CA3B0", snow: "#FFF8E8" });
  scene.about = "In the margins of an old book a knight runs from a snail. You lead the snail, and gold words shine where you read.";
  scene.words = "medieval manuscript illuminated book middle ages knight snail horse lance dragon letter castle king queen catapult rabbit trumpet cat lute quill ink candle gold leaf monk margin";
  scene.view = { yaw: 0.12, pitch: 0.12, distance: 17, target: [0, 1.5, 0] };
  scene.turn = 0.3;
  scene.light = "dusk";
  scene.key = [-0.5, 0.62, 0.72];
  scene.lampColour = "#FFD08A";
  scene.torch = 0.9;
  scene.sky = skyLike("light-cathedral", { stops: ["#0A1218", "#14262E", "#24464C", "#5C8A86"], loop: 40 });
  const kit = new Kit(scene, 1320);
  const drawn = { grain: 0.03, soft: true } as const;
  const parchment = kit.mat("parchment", { surface: "wall", gain: 1.08, glow: 0.3, grain: 0.06 });
  const ink = kit.mat("ink", { ...drawn, surface: "wood", gain: 0.5, glow: 0.1 });
  const faded = kit.mat("faded ink", { ...drawn, surface: "wood", gain: 0.9, glow: 0.3 });
  const gold = kit.mat("gold leaf", { ...drawn, surface: "light", gain: 0.8, glow: 0.24 });
  const shine = kit.mat("shining gold", { ...drawn, surface: "light", gain: 1, glow: 0.84 });
  const [red, rose, blush] = [kit.mat("vermilion", { ...drawn, surface: "roof", gain: 0.95, glow: 0.42 }), kit.mat("madder", { ...drawn, surface: "cloth", gain: 0.95, glow: 0.42 }), kit.mat("blush", { ...drawn, surface: "bloom", gain: 0.95, glow: 0.46 })];
  const [blue, lapis] = [kit.mat("azure", { ...drawn, surface: "water", gain: 0.95, glow: 0.4 }), kit.mat("lapis", { ...drawn, surface: "pine", gain: 0.95, glow: 0.4 })];
  const [green, moss] = [kit.mat("leaf green", { ...drawn, surface: "grass", gain: 1, glow: 0.46 }), kit.mat("deep green", { ...drawn, surface: "grass", gain: 0.7, glow: 0.24 })];
  const [white, steel, stone] = [kit.mat("lead white", { ...drawn, surface: "snow", gain: 0.95, glow: 0.62 }), kit.mat("steel", { ...drawn, surface: "metal", gain: 0.95, glow: 0.4 }), kit.mat("masonry", { ...drawn, surface: "wall", gain: 0.85, glow: 0.42 })];
  const tan = kit.mat("ochre", { ...drawn, surface: "bloom", gain: 0.66, glow: 0.22 });
  const [oak, leather, brass, black] = [kit.mat("desk", { surface: "wood", gain: 1.05, glow: 0.08, grain: 0.1 }), kit.mat("binding", { surface: "cloth", gain: 0.6, grain: 0.08 }), kit.mat("brass", { gain: 0.8, glow: 0.2 }), kit.mat("black")];
  const fur = kit.mat("fur", { surface: "bloom", gain: 0.86, glow: 0.14 });
  const wax = kit.mat("wax", { surface: "snow", gain: 0.95, glow: 0.36 });

  // ── the book, open on a desk ──
  const [W, H, MID] = [BOOK.w, BOOK.h, BOOK.middle];
  const leaves = shape((x, y, z) => Math.max(Math.abs(x) - W + 0.012 * Math.sin(z * 90), Math.abs(y - MID) - H, z - page(x), -0.2 - z) * 0.84, [0, MID, 0], W + 0.2);
  scene.add(leaves, (x, y, z, _nx, ny, nz) => {
    if (nz < -0.4 || ny < -0.5) return null;
    if (nz < 0.6) return { mat: parchment, tone: fract(z / 0.052) < 0.5 ? 0.62 : 0.86 };
    // Older and darker towards the edges, with a stain or two.
    const edge = Math.min(W - Math.abs(x), H - Math.abs(y - MID));
    return { mat: parchment, tone: 1 - 0.2 * Math.exp(-edge / 0.09) - 0.1 * Math.exp(-Math.abs(x) / 0.12) + 0.035 * noise(x * 1.7, y * 1.7, 3) - (flat(x - 1.98, y - 0.62) < 0.2 + 0.03 * noise(x * 8, y * 8, 1) && flat(x - 1.98, y - 0.62) > 0.165 ? 0.08 : 0) };
  });
  scene.add(box(0, MID, -0.25, W + 0.07, H + 0.07, 0.05, 0.02), (_x, _y, _z, _nx, ny, nz) => (nz < -0.4 || ny < -0.5 ? null : leather));
  scene.add(box(0, 0.06, 0.24, 2.6, 0.1, 0.68, 0.02), (x, _y, z, _nx, ny, nz) => (ny < -0.5 || nz < -0.5 ? null : { mat: oak, tone: ny > 0.5 ? 0.9 + 0.12 * Math.sin(x * 3 + 5 * noise(x * 0.8, 2, z * 6)) : 0.7 }));

  // ── how it is painted ──
  const drawing = () => new Inked(ink, 1.1);
  /** On the page itself, bent as the page is. */
  const paint = (d: Drawing, [x0, y0]: Point, up = 0.012, part?: number) => d.put(scene, (x, y) => { const X = x0 * PIXEL + x; return { at: [X, MID + y0 * PIXEL + y, page(X) + up], faces: unit([-slope(X), 0, 1]) }; }, { size: PIXEL, part });
  const place = (x: number, y: number, up = 0.02): Vec3 => [x * PIXEL, MID + y * PIXEL, page(x * PIXEL) + up];
  const near = (x: number, y: number, reach: number) => ({ reach, at: place(x, y) });

  /** Writing as it looks from a few steps away: upright strokes in groups, and no words. */
  const write = (d: Drawing, from: number, to: number, y: number, mat: Paint, tall = 5) => {
    for (let x = from; x < to; ) {
      const strokes = 3 + Math.floor(kit.rnd() * 6);
      for (let i = 0; i < strokes && x < to; i++, x += 3) {
        const [up, down] = [kit.rnd() < 0.16 ? 3 : 0, kit.rnd() < 0.09 ? 3 : 0];
        d.line([[x, y - down], [x, y + tall + up]], mat, 1).dot(x + 1, y + (i % 2 ? 0 : tall), mat);
      }
      x += 3.6;
    }
  };
  /** Words in gold leaf. The one you read gets a blue ground and shines. */
  const golden = (words: [number, number, number][]) => {
    for (const [x, y, wide] of words) {
      const [dull, bright] = [new Drawing(1), new Drawing(1)];
      write(dull, -wide / 2, wide / 2, -2, gold, 5.4);
      const [a, b] = [wide / 2 + 5, 8];
      bright.fill([-a - 1, -b - 1], [a + 1, b + 1], ink).fill([-a, -b], [a, b], shine).fill([-a + 2, -b + 2], [a - 2, b - 2], lapis);
      dull.each((u, v) => bright.dot(u, v, shine));
      paint(dull, [x, y]);
      paint(bright, [x, y], 0.02, scene.part({ pivot: place(x, y), near: { ...near(x, y, 0.5), when: "near" } }));
    }
  };
  const lines = new Drawing(1);
  /** A line of ink with a gap in it for a golden word. */
  const line = (from: number, to: number, y: number, word?: [number, number]) => {
    if (!word) return write(lines, from, to, y, faded);
    write(lines, from, word[0] - word[1] / 2 - 5, y, faded);
    write(lines, word[0] + word[1] / 2 + 4, to, y, faded);
  };
  const GOLD: [number, number, number][] = [];
  const text = (from: number, to: number, y: number, word?: [number, number]) => { line(from, to, y, word); if (word) GOLD.push([word[0], y + 2, word[1]]); };
  text(-58, -16, 74, [-38, 30]);
  for (const [y, word] of [[62, [-46, 18]], [50, [-30, 18]], [38, [-44, 21]]] as [number, [number, number]?][]) text(-58, -16, y, word);
  for (const [y, word] of [[24, [-96, 24]], [12, [-40, 27]], [0, [-76, 21]], [-12, [-28, 18]], [-24, [-100, 27]]] as [number, [number, number]][]) text(-120, -16, y, word);
  for (const [y, word] of [[-4, [96, 24]], [-16, [48, 21]], [-28, [104, 21]]] as [number, [number, number]?][]) text(24, 126, y, word);
  paint(lines, [0, 0]);
  golden(GOLD);

  // ── the first letter: a dragon bent into an S ──
  const S: Point = [-92, 58];
  const letter = drawing();
  letter.fill([-30, -26], [30, 30], ink).fill([-28, -24], [28, 28], gold).fill([-25, -21], [25, 25], ink).fill([-24, -20], [24, 24], lapis);
  for (let x = -20; x <= 20; x += 8) for (let y = -16; y <= 20; y += 8) letter.dot(x, y, blue).dot(x + 1, y, blue).dot(x, y + 1, blue).dot(x + 1, y + 1, blue);
  const scaly = (x: number, y: number): Paint => ((Math.round(x) + Math.round(y)) % 4 === 0 ? moss : green);
  const back: Point[] = [[11, 17], [4, 23], [-8, 21], [-13, 12], [-7, 4], [4, -1], [12, -8]];
  const tail: Point[] = [[12, -8], [10, -16], [0, -19], [-11, -17], [-18, -10], [-17, -4]];
  const curved = (points: Point[]) => { const out: Point[] = []; for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 10; k++) { const p = (n: number) => points[Math.max(0, Math.min(points.length - 1, i + n))]; const t = k / 10; out.push([0, 1].map((c) => 0.5 * (2 * p(0)[c] + (p(1)[c] - p(-1)[c]) * t + (2 * p(-1)[c] - 5 * p(0)[c] + 4 * p(1)[c] - p(2)[c]) * t * t + (3 * p(0)[c] - p(-1)[c] - 3 * p(1)[c] + p(2)[c]) * t * t * t)) as Point); } out.push(points[points.length - 1]); return out; };
  letter.form([[-9, 8], [-22, 15], [-30, 30], [-19, 27], [-17, 33], [-9, 26], [-5, 30], [-1, 18]], rose, { sharp: true });
  for (const [x, y] of [[-26, 27], [-16, 29], [-6, 27]] as Point[]) letter.line([[-8, 11], [x, y]], ink, 1);
  letter.limb(curved(tail), [9, 2.4], scaly).limb(curved(back), [6.4, 9], scaly);
  for (let i = 8; i < 60; i += 7) { const p = curved(back)[i]; if (p) letter.dot(p[0] + 2, p[1] - 1, gold).dot(p[0] + 3, p[1] - 1, gold); }
  letter.form([[-20, -6], [-26, -2], [-23, 5], [-17, 2], [-13, 4], [-14, -4]], red, { sharp: true });
  paint(letter, S);
  const breathes = scene.part({ pivot: place(S[0] + 11, S[1] + 18, 0.03), axis: [0, 0, 1], swing: 0.05, beats: 5, near: { ...near(S[0] + 16, S[1] + 16, 0.7), turn: 0.16, move: [0.05, 0, 0.02] } });
  const head = drawing();
  for (const [x, y] of [[-9, 13], [-4, 15]] as Point[]) head.limb([[-2, 5], [x, y]], [2.4, 1], gold);
  head.form([[-6, 3], [0, 7], [8, 5], [18, 6], [21, 2], [12, 0], [20, -3], [16, -6], [4, -5], [-5, -4]], green, { sharp: true });
  head.area([[9, 0.8], [18, 2.2], [18, -2], [9, -1]], rose).dot(13, 1.4, white).dot(16, 1.8, white).dot(14, -1.6, white).spot(3, 3, 1.9, white).dot(3.6, 3, ink).dot(3.6, 2, ink).dot(18, 4.4, ink);
  paint(head, [S[0] + 11, S[1] + 18], 0.03, breathes);
  const mouth = place(S[0] + 31, S[1] + 18, 0.06);
  const fire = scene.burst({ at: mouth, count: 130, mat: [red, shine, gold], r: 0.024, speed: 1.7, gravity: -0.35, seconds: 1.3, spread: 0.32, way: [1, 0.05, 0.12], wide: 0.03, light: [1, 1, 1, 0] });

  // ── vines in the margins, with flowers that open for you ──
  const vine = drawing();
  const stem = (points: Point[]) => vine.line(curved(points), ink, 2.6).line(curved(points), moss, 1.2);
  stem([[-150, -52], [-144, -30], [-152, -8], [-140, 14], [-150, 38], [-142, 62], [-150, 84], [-128, 92], [-104, 90], [-80, 95], [-56, 90], [-30, 94], [-12, 90]]);
  stem([[150, -48], [142, -26], [151, -4], [144, 60], [151, 80], [138, 93], [112, 91], [84, 95], [56, 91], [26, 95], [12, 91]]);
  const sprig = (x: number, y: number, a: number, mat: Paint, size = 1) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = ([u, v]: Point): Point => [x + (u * c - v * s) * size, y + (u * s + v * c) * size];
    vine.form(([[0, 0], [4, 3.4], [9, 3], [13, 0], [9, -3], [4, -3.4]] as Point[]).map(at), mat, { sharp: true }).line([at([1, 0]), at([9, 0])], ink, 0.9);
  };
  const LEAVES: [number, number, number, Paint][] = [[-146, -34, 0.3, green], [-150, -16, 2.6, blue], [-146, 4, -0.2, red], [-143, 24, 2.9, green], [-147, 48, 0.2, blue], [-144, 68, 2.8, red], [-138, 89, 1.9, green], [-116, 91, -1.4, blue], [-92, 92, 1.2, green], [-68, 93, -1.8, red], [-42, 91, 1.3, green], [-22, 93, -1.5, blue],
    [146, -34, 2.9, green], [146, -14, 0.2, red], [146, 66, 3, blue], [149, 74, 0, green], [126, 92, 1.8, red], [98, 93, -1.3, green], [70, 93, 1.2, blue], [40, 93, -1.6, green], [20, 94, 1.4, red]];
  for (const [x, y, a, mat] of LEAVES) sprig(x, y, a, mat);
  for (const [x, y] of [[-154, -42], [-139, -4], [-154, 22], [-137, 40], [-155, 60], [-134, 82], [-104, 97], [-80, 87], [-56, 98], [-30, 86], [155, -20], [138, -38], [155, 62], [132, 86], [112, 98], [84, 87], [56, 98], [28, 87]] as Point[]) vine.ball(x, y, 1.7, gold, 0.9);
  paint(vine, [0, 0]);
  const BUDS: [number, number, Paint][] = [[-152, 78, red], [-126, 93, blue], [-68, 88, rose], [-36, 95, red], [112, 90, rose], [56, 90, red], [148, 86, blue]];
  for (const [x, y, mat] of BUDS) {
    const [shut, open] = [drawing(), drawing()];
    shut.form([[-3.4, 0], [0, 5], [3.4, 0], [0, -4]], mat).line([[-2, -2], [0, -5], [2, -2]], green, 1.4);
    for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU + 0.3; open.ball(Math.cos(w) * 5.6, Math.sin(w) * 5.6, 3.3, mat, 1); }
    open.spot(0, 0, 4.4, mat).ball(0, 0, 2.5, shine, 0.9);
    paint(shut, [x, y], 0.022);
    paint(open, [x, y], 0.03, scene.part({ pivot: place(x, y), axis: [0, 0, 1], swing: 0.3, beats: 6, near: { ...near(x, y, 0.62), when: "near" } }));
  }

  // ── the picture on the right: a castle, and somebody who wants to get in ──
  const P: Point = [70, 48];
  const [HALF, TALL] = [49, 38];
  const scenery = drawing();
  scenery.fill([-HALF - 5, -TALL - 5], [HALF + 5, TALL + 5], ink).fill([-HALF - 4, -TALL - 4], [HALF + 4, TALL + 4], gold).fill([-HALF - 1, -TALL - 1], [HALF + 1, TALL + 1], ink);
  scenery.fill([-HALF, -TALL], [HALF, TALL], (x, y) => { const [u, v] = [Math.abs(fract((x + y) / 14) - 0.5), Math.abs(fract((x - y) / 14) - 0.5)]; return u < 0.05 || v < 0.05 ? blue : u > 0.42 && v > 0.42 ? gold : lapis; });
  scenery.area([[-HALF, -TALL], [-HALF, -18], [-40, -13], [-24, -16], [-8, -26], [20, -30], [HALF, -27], [HALF, -TALL]], green);
  for (const [x, y] of [[-48, -26], [-36, -32], [-20, -30], [-6, -34], [48, -32], [36, -35]] as Point[]) scenery.line([[x, y], [x, y + 4]], moss, 1).line([[x - 2, y], [x - 2, y + 2.6]], moss, 1).line([[x + 2, y], [x + 2, y + 2.6]], moss, 1);
  paint(scenery, P);
  const inside = (d: Drawing) => d.rub((x, y) => Math.abs(x) > HALF || Math.abs(y) > TALL);
  /** The king and the queen wait behind the battlements. */
  const royals = ([[4, 13, white, rose], [26, 4, tan, blue]] as [number, number, Paint, Paint][]).map(([x, y, hair, robe], i) => {
    const d = drawing();
    d.form([[-6, -14], [-6, -5], [6, -5], [6, -14]], robe, { sharp: true });
    d.ball(0, 0, 5, blush);
    d.area(ellipse(0, i ? 0 : -3.4, i ? 5.6 : 4.4, i ? 5.6 : 3.2, i ? 0.5 : Math.PI, i ? Math.PI - 0.5 : TAU, 12), hair);
    if (i) d.line([[-5.4, 2], [-6, -6]], hair, 2).line([[5.4, 2], [6, -6]], hair, 2);
    d.dot(-2, 0.6, ink).dot(2, 0.6, ink).form([[-5, 4], [-5.4, 10], [-2.6, 7], [0, 11], [2.6, 7], [5.4, 10], [5, 4]], gold, { sharp: true });
    const part = scene.part({ pivot: place(P[0] + x, P[1] + y, 0.022), axis: [0, 0, 1], swing: 0.08, beats: 7, start: i, near: { ...near(P[0] + 10, P[1], 0.95), move: [0, (15 - i * 2) * PIXEL, 0] } });
    paint(d, [P[0] + x, P[1] + y - 14], 0.022, part);
    return part;
  });
  const keep = drawing();
  const bricks = (x: number, y: number): Paint => { const row = Math.floor(y / 4); return Math.round(y) % 4 === 0 || (Math.round(x) + (row % 2 ? 4 : 0)) % 8 === 0 ? tan : stone; };
  const wall = (x0: number, x1: number, y0: number, y1: number) => { keep.form([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], bricks, { sharp: true }); for (let x = x0; x <= x1 - 3; x += 6) keep.form([[x, y1], [x + 3, y1], [x + 3, y1 + 4], [x, y1 + 4]], stone, { sharp: true }); };
  wall(-8, 40, -31, -4);
  wall(-3, 14, -4, 8);
  const roofed = (x: number, half: number, top: number, high: number, mat: Paint) => { keep.form([[x - half, -31], [x + half, -31], [x + half, top], [x - half, top]], bricks, { sharp: true }); keep.form([[x - half - 3, top], [x + half + 3, top], [x, top + high]], mat, { sharp: true }); keep.fill([x - 1, top - 12], [x + 1, top - 6], ink); };
  roofed(-14, 6, 6, 18, red);
  keep.form([[7, -31], [7, -18], [10, -13], [16, -11], [22, -13], [25, -18], [25, -31]], ink, { sharp: true });
  for (let x = 10; x < 24; x += 4) keep.line([[x, -30], [x, -14]], steel, 1);
  for (let y = -28; y < -13; y += 5) keep.line([[8, y], [24, y]], steel, 1);
  inside(keep);
  paint(keep, P, 0.032);
  // The tower the stone hits, and a flag on every top.
  const T: Point = [P[0] + 40, P[1]];
  const tower = scene.part({ pivot: place(T[0], T[1] - 30, 0.04), axis: [0, 0, 1] });
  const turret = drawing();
  turret.form([[-7, -31], [7, -31], [7, 8], [-7, 8]], bricks, { sharp: true }).form([[-10, 8], [10, 8], [0, 26]], blue, { sharp: true }).fill([-1, -6], [1, 0], ink);
  paint(turret.rub((x) => x + 40 > HALF), T, 0.04, tower);
  for (const [x, y, mat, part] of [[-14, 24, gold, undefined], [40, 26, red, tower]] as [number, number, Paint, number | undefined][]) {
    const flag = drawing();
    flag.line([[0, 0], [0, 10]], ink, 1).form([[0, 10], [0, 5], [-10, 6], [-7, 8], [-11, 10]], mat, { sharp: true, line: 0.9 });
    paint(flag, [P[0] + x, P[1] + y], 0.045, part ?? scene.part({ pivot: place(P[0] + x, P[1] + y + 6, 0.045), swing: 0.5, beats: 9 }));
  }
  const G: Point = [P[0] + 16, P[1] - 31];
  const bridge = scene.part({ pivot: place(...G, 0.05), axis: [1, 0, 0] });
  const planks = drawing();
  planks.form([[-9, 0], [9, 0], [9, 19], [-9, 19]], (x) => (Math.round(x) % 5 === 0 ? ink : tan), { sharp: true }).line([[-8, 5], [8, 5]], steel, 1.6).line([[-8, 14], [8, 14]], steel, 1.6);
  planks.put(scene, place(...G, 0.05), { size: PIXEL, part: bridge, both: true });
  // The catapult stands on a hill of its own.
  const C: Point = [P[0] - 38, P[1] - 18];
  const frame = drawing();
  frame.limb([[-9, 0], [0, 15]], 2, tan).limb([[9, 0], [0, 15]], 2, tan).limb([[-11, 0], [11, 0]], 2.4, tan);
  for (const x of [-8, 8]) frame.ball(x, -1, 3, tan).dot(x, -1, ink);
  paint(frame, C, 0.036);
  const beam = scene.part({ pivot: place(C[0], C[1] + 15, 0.044), axis: [0, 0, 1], near: { ...near(...C, 0.6), turn: 0.16 } });
  const sling = drawing();
  sling.limb([[-15, -10], [9, 6]], 1.8, tan).form([[6, 5], [13, 5], [13, -4], [6, -4]], steel, { sharp: true }).ball(-15, -8, 3, ink, 0.6);
  paint(sling, [C[0], C[1] + 15], 0.044, beam);
  const [starts, hits]: Point[] = [[C[0] + 4, C[1] + 32], [T[0] - 4, T[1] + 12]];
  const flying = scene.part({ pivot: place((starts[0] + hits[0]) / 2, (starts[1] + hits[1]) / 2, 0.08), axis: [0, 0, 1], away: true });
  const rock = drawing();
  rock.ball(0, 0, 4, steel).dot(-1, 1, white).dot(-2, 1, white);
  paint(rock, [(starts[0] + hits[0]) / 2, (starts[1] + hits[1]) / 2], 0.08, flying);
  const chips = scene.burst({ at: place(...hits, 0.08), count: 50, mat: [stone, tan, steel], r: 0.018, speed: 0.9, gravity: 1.8, seconds: 1.2, spread: 1, way: [0.2, 0.7, 0.5], wide: 0.06 });

  // ── a rabbit with a trumpet, and a cat with a lute ──
  const musician = (at: Point, notes: Paint, draw: (body: Inked, arm: Inked) => Point, o: { hand: Point; swing: number; flies: Vec3 }) => {
    const [body, arm] = [drawing(), drawing()];
    const bell = draw(body, arm);
    const sways = scene.part({ pivot: place(at[0], at[1] - 18, 0.03), axis: [0, 0, 1], swing: 0.03, beats: 6, near: { ...near(at[0], at[1], 0.8), move: [0, 0.02, 0.02] } });
    const plays = scene.part({ pivot: place(at[0] + o.hand[0], at[1] + o.hand[1], 0.05), axis: [0, 0, 1], swing: o.swing, beats: 12, near: { ...near(at[0], at[1], 0.8), wakes: true, move: [0, 0.02, 0.02] } });
    paint(body, at, 0.03, sways);
    paint(arm, [at[0] + o.hand[0], at[1] + o.hand[1]], 0.05, plays);
    const from = place(at[0] + bell[0], at[1] + bell[1], 0.1);
    const music = burstOf(scene, { speed: 0.55, gravity: -0.12, seconds: 2.2, whole: true }, pictures(NOTE, { x: notes as number }, [0, 1, 2, 3].map((i) => ({ at: [from[0], from[1], from[2] + i * 0.01] as Vec3, way: [o.flies[0] + (i - 1.5) * 0.34, o.flies[1], 0.1] as Vec3, start: i * 0.3 })), 0.019));
    return { sways, plays, music };
  };
  const rabbit = musician([-137, -22], rose, (d, arm) => {
    d.limb([[-3, -16], [-4, -20], [2, -20]], 3, white).limb([[4, -16], [4, -20], [10, -20]], 3, white);
    d.form([[-7, -17], [-6, 0], [5, 0], [8, -17]], red, { sharp: true }).line([[-6.4, -12], [7, -12]], gold, 1.6);
    d.limb([[-3, 11], [-6, 27]], 3.6, white).limb([[2, 11], [3, 27]], 3.6, white).line([[-3.4, 14], [-5.6, 25]], blush, 1.4).line([[2.2, 14], [2.8, 25]], blush, 1.4);
    d.form(ellipse(1, 6, 8, 7), white).spot(4, 8, 1.3, ink).spot(8, 5, 1.4, rose).spot(1, 3.6, 1.6, blush);
    arm.limb([[-8, -5], [-1, 0]], 3, red).limb([[0, 0], [22, 8]], 2, gold).form([[21, 6], [30, 5], [26, 16], [20, 10]], gold, { sharp: true });
    arm.form([[6, 1], [17, 5], [18, -7], [12, -4], [7, -10]], blue, { sharp: true });
    return [36, 14];
  }, { hand: [8, 2], swing: 0.06, flies: [0.5, 0.9, 0] });
  const cat = musician([146, 26], blue, (d, arm) => {
    d.form([[-12, -24], [12, -24], [9, -14], [-9, -14]], tan, { sharp: true });
    d.limb([[9, -12], [16, -8], [14, 2], [18, 6]], 2.6, steel);
    d.form([[-9, -16], [-8, 0], [7, 0], [10, -16]], lapis, { sharp: true });
    d.limb([[-5, -14], [-12, -19]], 3.4, lapis).limb([[5, -14], [-2, -22]], 3.4, lapis);
    d.form([[-8, 8], [-9, 17], [-2, 12]], steel, { sharp: true }).form([[8, 8], [9, 17], [2, 12]], steel, { sharp: true });
    d.form(ellipse(0, 6.6, 8.4, 7), steel).area(ellipse(0, 3.6, 4.4, 2.8), white).line([[-5.6, 8], [-3.6, 7], [-1.6, 8]], ink, 1).line([[1.6, 8], [3.6, 7], [5.6, 8]], ink, 1).dot(0, 5, rose).dot(1, 5, rose);
    d.form(ellipse(-3, -8, 8.4, 6.4), tan).spot(-3, -8, 2, ink).limb([[4, -5], [18, 4]], 2.2, tan).limb([[18, 4], [21, 2]], 2, ink, 0.6);
    d.line([[-6, -9], [17, 4]], white, 0.8);
    arm.limb([[0, 0], [-9, -4], [-3, -7]], 3, lapis).ball(-2, -7, 2.4, steel);
    return [0, 18];
  }, { hand: [-6, -2], swing: 0.22, flies: [-0.3, 1, 0] });

  // ── the lower margin: a snail, and the knight who is afraid of it ──
  const GROUND = -84;
  const meadow = drawing();
  const rises = (x: number) => GROUND + 2 * Math.sin(x * 0.05) + 1.4 * Math.sin(x * 0.13 + 1);
  for (let x = -158; x <= 158; x++) meadow.line([[x, rises(x) - 5 - 3 * Math.abs(Math.sin(x * 0.21))], [x, rises(x)]], green, 1).dot(x, rises(x) + 1, ink);
  for (let x = -154; x < 158; x += 9.4) meadow.line([[x, rises(x)], [x - 2, rises(x) + 5]], moss, 1).line([[x + 1, rises(x)], [x + 2.6, rises(x) + 6]], moss, 1);
  for (const [i, x] of [-146, -112, -70, -34, 22, 58, 96, 132].entries()) { const y = rises(x); meadow.line([[x, y], [x + 1, y + 11]], moss, 1.2); for (let k = 0; k < 5; k++) meadow.dot(x + 1 + Math.cos((k / 5) * TAU) * 2.4, y + 12 + Math.sin((k / 5) * TAU) * 2.4, [red, blue, rose][i % 3]).dot(x + 1 + Math.cos((k / 5) * TAU) * 1.7, y + 12 + Math.sin((k / 5) * TAU) * 1.7, [red, blue, rose][i % 3]); meadow.dot(x + 1, y + 12, shine); }
  paint(meadow, [0, 0]);
  const PATH = 0.2;
  const low = MID + (GROUND + 1) * PIXEL;
  const lane = { from: [-2.06, low, PATH] as Vec3, to: [2.06, low + 0.02, PATH] as Vec3 };
  const N: Point = [-62, GROUND + 1];
  const snailHome: Vec3 = [N[0] * PIXEL, low, PATH];
  const snail = scene.follower({ home: snailHome, front: [1, 0, 0], ...lane, speed: 0.62, strolls: 16 });
  const crawls = scene.part({ pivot: snailHome, axis: [0, 0, 1], swing: 0.02, beats: 6, with: { who: snail } });
  const slug = drawing();
  slug.form([[-27, 0], [-12, 5], [6, 6], [14, 10], [18, 20], [25, 22], [30, 16], [27, 8], [22, 2], [14, 0]], blush, { sharp: true });
  for (let x = -20; x < 22; x += 6) slug.line([[x, 0.6], [x + 3, 2]], tan, 1);
  slug.ball(-5, 17, 15, gold);
  const coil = Array.from({ length: 46 }, (_, i): Point => { const [w, r] = [i * 0.36, 14 - i * 0.29]; return [-5 + Math.cos(w) * r, 17 + Math.sin(w) * r]; });
  slug.line(coil, ink, 1.8);
  for (let i = 2; i < 34; i += 3) { const [w, r] = [i * 0.36 + 0.2, 11.6 - i * 0.29]; slug.spot(-5 + Math.cos(w) * r, 17 + Math.sin(w) * r, 1.2, red); }
  slug.line([[22, 14], [25, 13], [28, 14.6]], ink, 1);
  slug.put(scene, snailHome, { size: PIXEL, part: crawls, both: true });
  const stalks = scene.part({ pivot: [snailHome[0] + 23 * PIXEL, low + 20 * PIXEL, PATH - 0.004], axis: [0, 0, 1], swing: 0.14, beats: 9, with: { who: snail } });
  const eyes = drawing();
  for (const [x, y] of [[-2, 13], [7, 12]] as Point[]) eyes.limb([[0, 0], [x, y]], 1.8, blush, 1).ball(x, y + 1, 3.2, white, 1).dot(x + 1.4, y + 1, ink).dot(x + 1.4, y, ink).dot(x + 2, y + 1, ink);
  eyes.line([[-5, 18], [0, 15.6]], ink, 1.4).line([[10, 17], [5, 15]], ink, 1.4);
  eyes.put(scene, [snailHome[0] + 23 * PIXEL, low + 20 * PIXEL, PATH - 0.004], { size: PIXEL, part: stalks, both: true });

  const knightHome: Vec3 = [66 * PIXEL, low, PATH + 0.03];
  const knight = scene.follower({ home: knightHome, front: [1, 0, 0], from: [lane.from[0], low, PATH + 0.03], to: [lane.to[0], low + 0.02, PATH + 0.03], speed: 1.2, shy: { near: 1.25, of: snail } });
  const afraid = { reach: 1.5, of: [snail] };
  const rides = scene.part({ pivot: [knightHome[0], low, knightHome[2]], axis: [0, 0, 1], swing: 0.05, beats: 24, with: { who: knight }, near: { ...afraid, wakes: true } });
  const legs = ([-1, 1] as const).map((s) => scene.part({ pivot: [knightHome[0], low + 16 * PIXEL, knightHome[2] - 0.01], axis: [0, 0, 1], swing: 0.34 * s, beats: 0, with: { who: knight, pace: 9 } }));
  legs.forEach((part, i) => {
    const d = drawing();
    for (const x of i ? [-13, 11] : [-9, 15]) d.limb([[x, 6], [x + (i ? -1 : 1), -6], [x + (i ? -2 : 2), -14]], 3.2, i ? steel : white).line([[x + (i ? -4 : 0), -15.4], [x + (i ? 1 : 5), -15.4]], ink, 2);
    d.put(scene, [knightHome[0], low + 16 * PIXEL, knightHome[2] - 0.01], { size: PIXEL, part, both: true });
  });
  const steed = drawing();
  steed.limb([[-20, 24], [-27, 18], [-26, 8]], [4, 1.6], steel);
  // The horse in its best blanket.
  steed.form([[16, 24], [24, 38], [28, 43], [34, 40], [40, 32], [37, 28], [30, 30], [24, 18]], white, { sharp: true });
  steed.form([[25, 41], [25, 47], [30, 43]], white, { sharp: true }).dot(32, 37, ink).dot(32, 38, ink).dot(38, 31, ink).line([[19, 30], [24, 41]], steel, 2.4).line([[28, 34], [36, 36]], rose, 1.6);
  steed.form([[-20, 26], [-22, 12], [-18, 8], [-14, 12], [-10, 8], [-5, 12], [0, 8], [5, 12], [10, 8], [15, 12], [19, 8], [22, 16], [20, 27]], (x, y) => (Math.round(x + 40) % 8 < 2 && Math.round(y + 40) % 8 < 2 ? gold : lapis), { sharp: true });
  steed.line([[-21, 12], [-18, 9.6], [-14, 13.6], [-10, 9.6], [-5, 13.6], [0, 9.6], [5, 13.6], [10, 9.6], [15, 13.6], [19, 9.6]], gold, 1.2);
  steed.limb([[2, 28], [5, 19], [9, 15]], 4, steel);
  steed.form([[-7, 27], [-6, 42], [5, 42], [7, 27]], red, { sharp: true }).line([[-6.6, 31], [6.6, 31]], ink, 1.4);
  steed.form([[-11, 26], [-9, 40], [-1, 41], [0, 31], [-5, 24]], gold, { sharp: true }).line([[-9, 37], [-1, 29]], rose, 2.4);
  steed.form([[-6, 43], [-6, 56], [-2, 59], [5, 58], [7, 53], [6, 43]], steel, { sharp: true }).line([[0, 52], [7, 52]], ink, 1.6).dot(3, 48, ink).dot(5, 48, ink).dot(4, 46, ink);
  steed.limb([[-3, 58], [-9, 64], [-17, 62], [-20, 56]], [2.6, 3.6], rose);
  steed.put(scene, knightHome, { size: PIXEL, part: rides, both: true });
  const lance = scene.part({ pivot: [knightHome[0] + 5 * PIXEL, low + 35 * PIXEL, knightHome[2] + 0.02], axis: [0, 0, 1], swing: 0.04, beats: 8, with: { who: knight }, near: { ...afraid, turn: 0.9 } });
  const spear = drawing();
  const raised = (points: Point[]): Point[] => points.map(([x, y]) => [x * 0.83 - y * 0.56, x * 0.56 + y * 0.83]);
  spear.limb(raised([[-16, 0], [38, 0]]), 1.8, tan).form(raised([[37, -2.6], [37, 2.6], [47, 0]]), steel, { sharp: true }).form(raised([[22, 0], [34, 0], [32, 8], [28, 5], [21, 9]]), red, { sharp: true }).limb([[-4, 5], [2, 0]], 3.6, steel).ball(3, 0.4, 2.4, steel);
  spear.put(scene, [knightHome[0] + 5 * PIXEL, low + 35 * PIXEL, knightHome[2] + 0.02], { size: PIXEL, part: lance, both: true });

  // ── on the desk: a candle, a pot of ink and a quill that knows what to write ──
  const candle: Vec3 = [-2.36, 0.16, 0.66];
  const stick = new Thing();
  for (const s of [lathe([0, 0, 0], [[0, 0.17], [0.03, 0.17], [0.05, 0.05], [0.14, 0.035], [0.17, 0.09], [0.2, 0.09]])]) stick.add(s, brass);
  stick.add(cylinder(0, 0.34, 0, 0.056, 0.15, 0.012), wax).add(ring(0, 0.07, 0, 0.17, 0.018), brass).add(melted(0.012, sphere(0, 0.555, 0, 0.034), cone(0, 0.6, 0, 0.03, 0.002, 0.07)), kit.mat("ember"));
  scene.put(stick, candle);
  scene.lamp([candle[0], candle[1] + 0.62, candle[2]], { reach: 2.6, power: 0.95, group: 1 });
  const POT: Vec3 = [2.2, 0.16, 0.64];
  const pot = scene.part({ pivot: [POT[0] + 0.12, POT[1], POT[2]], axis: [0, 0, 1] });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.11], [0.02, 0.145], [0.12, 0.14], [0.18, 0.075], [0.22, 0.085]]), (_x, y) => ({ mat: black, tone: y > 0.19 ? 1.5 : 1 })), POT, { part: pot });
  const spilt = scene.part({ pivot: [2.1, 0.15, 0.68], shown: [0, 0.04, 0] });
  const pool = shape((x, y, z) => Math.max(flat((x - 1.86) / 1.7, z - 0.66) - 0.15 - 0.045 * Math.sin(Math.atan2(z - 0.66, x - 1.86) * 5), Math.abs(y - 0.125) - 0.012) * 0.6, [1.86, 0.125, 0.66], 0.5);
  scene.add(pool, (_x, _y, _z, _nx, ny) => (ny < 0 ? null : { mat: black, tone: 0.8 }), { part: spilt, shadow: false });
  const TIP: Vec3 = [POT[0], POT[1] + 0.1, POT[2]];
  const quill = scene.part({ pivot: TIP, axis: [0, 0, 1], swing: 0.03, beats: 4 });
  const feather = drawing();
  const vane = curved([[3, 14], [-3, 28], [-2, 44], [8, 62], [17, 72], [19, 60], [17, 44], [12, 28], [6, 15]]);
  feather.form(vane, white, { sharp: true });
  for (let i = 0; i < 9; i++) feather.line([[5 + i * 1.2, 20 + i * 5], [0 + i * 1.3, 24 + i * 5.2]], steel, 0.9).line([[5 + i * 1.2, 20 + i * 5], [10 + i * 1.1, 26 + i * 5]], steel, 0.9);
  feather.line(curved([[0, 0], [4, 16], [8, 40], [17, 70]]), ink, 1.5);
  feather.put(scene, TIP, { size: PIXEL, part: quill, both: true });
  // The line it writes: four pieces, each as long as the quill needs for it.
  const LINE: Point = [-120, -37];
  const pieces = [0, 1, 2, 3].map((i) => {
    const part = scene.part({ pivot: place(LINE[0] + 13 + i * 26, LINE[1]), away: true });
    const d = new Drawing(1);
    write(d, 0, 23, 0, i === 0 ? red : ink);
    paint(d, [LINE[0] + i * 26, LINE[1]], 0.014, part);
    return part;
  });
  const goes: Vec3 = [LINE[0] * PIXEL - TIP[0], MID + LINE[1] * PIXEL - TIP[1], 0.21 - TIP[2]];

  // ── on top of it all, the cat of the house ──
  const L: Vec3 = [1.32, MID + H + 0.05, -0.08];
  const lies = watching(scene, catOf(kit, { coat: fur, pattern: "socks", marks: "white", pose: "loaf" }), L, { yaw: 0.1, size: 1.25 });
  const swishes = scene.part({ pivot: [L[0] + 0.42, L[1] + 0.06, 0.2], axis: [0, 0, 1], swing: 0.16, beats: 5 });
  const hangs = curved([[0, 0], [9, 1], [14, -7], [13, -20], [16, -32], [22, -38]]).filter((_, i) => i % 6 === 0);
  scene.add(melted(0.03, ...hangs.slice(1).map((p, i) => capsule([L[0] + 0.36 + hangs[i][0] * PIXEL, L[1] + 0.07 + hangs[i][1] * PIXEL, 0.2], [L[0] + 0.36 + p[0] * PIXEL, L[1] + 0.07 + p[1] * PIXEL, 0.2], 0.05))), (_x, y) => ({ mat: fur, tone: fract(y / 0.13) < 0.4 ? 0.7 : 1 }), { part: swishes });

  // ── what your clicks do ──
  scene.spot("Make the dragon breathe fire", place(S[0] + 4, S[1] + 4), 0.44, act.bow(breathes, 1.2, [0.09, 0, 0.03]), act.swing(breathes, 1.2, { turn: 0.14 }), act.burst(fire, 0.25), act.burst(fire, 0.8));
  scene.spot("Let the rabbit blow its trumpet", place(-134, -22), 0.36, act.bow(rabbit.plays, 1.6, [0, 0.03, 0]), act.swing(rabbit.plays, 1.4, { turn: 0.3 }), act.hop(rabbit.sways, 0.5, 0.08), act.burst(rabbit.music, 0.2));
  scene.spot("Let the cat play the lute", place(146, 26), 0.32, act.swing(cat.plays, 1.8, { turn: 0.5 }), act.swing(cat.sways, 1.8, { turn: 0.1 }), act.burst(cat.music, 0.1));
  scene.spot("Lower or raise the drawbridge", place(G[0], G[1] + 8, 0.06), 0.26, act.flip(bridge, 0.9, { turn: 1.36 }));
  scene.spot("Fire the catapult", place(C[0], C[1] + 10), 0.32, act.go(beam, 1.8, { turn: -1.5 }), act.pass(flying, 0.8, [((hits[0] - starts[0]) / 2) * PIXEL, ((hits[1] - starts[1]) / 2) * PIXEL, 0], 0.32), act.hop(flying, 0.8, 0.2, { turn: -5, after: 0.32 }), act.swing(tower, 1.3, { turn: 0.16, after: 1.1 }), act.burst(chips, 1.1));
  scene.spot("Call the king and queen", place(P[0] + 14, P[1] + 8, 0.04), 0.24, ...royals.map((p, i) => act.hop(p, 0.7, 0.16, { turn: 0.3, after: i * 0.2 })), ...royals.map((p, i) => act.hop(p, 0.7, 0.12, { after: 0.8 + i * 0.2 })));
  scene.spot("Let the quill write a line", [TIP[0] + 0.12, TIP[1] + 0.6, TIP[2]], 0.4, act.go(quill, 3.6, { move: goes, holds: 2.4 }), act.spin(quill, 3.6, 0, { move: [104 * PIXEL, 0, 0], after: 1.4 }), act.swing(quill, 2, { turn: 0.16, after: 1.4 }), ...pieces.map((p, i) => act.go(p, 7, { move: [0, 0, 0.001], after: 1.4 + (3.6 * Math.asin(clamp((i + 0.6) / 4, 0, 1))) / Math.PI })));
  scene.spot("Spill or wipe up the ink", [POT[0], POT[1] + 0.06, POT[2]], 0.24, act.flip(pot, 0.5, { turn: 1.45 }), act.flip(spilt, 0.8, { move: [0, 0.04, 0], after: 0.3 }));
  scene.spot("Light or put out the candle", [candle[0], candle[1] + 0.4, candle[2]], 0.36, act.lamps(1));
  scene.spot("Let the snail leap", { who: snail, at: [snailHome[0], low + 0.24, PATH] }, 0.34, act.hop({ who: snail }, 0.9, 0.42));
  scene.spot("Make the horse rear up", { who: knight, at: [knightHome[0], low + 0.4, PATH] }, 0.4, act.hop({ who: knight, through: [knightHome[0] - 14 * PIXEL, low, knightHome[2]], along: [0, 0, 1] }, 1.5, 0.03, { turn: 0.6 }), act.swing(lance, 1.3, { turn: 0.4 }));
  scene.spot("Pat the cat on the book", [L[0], L[1] + 0.24, L[2] + 0.1], 0.34, act.bow(lies, 1.2, [0, -0.05, 0.03]), act.swing(swishes, 1.6, { turn: 0.4 }));
  return scene;
}
