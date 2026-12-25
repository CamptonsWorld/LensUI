import { Drawing, inPixels, PIXEL } from "../drawing";
import { lathe, leaning } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";
import { picture } from "../street";

/** A card: its width, its height and half its thickness. How far two of them lean on each other. */
const [WIDE, HIGH, THIN, LEAN] = [0.5, 0.78, 0.026, 0.33];
/** The house: how many pairs stand in the lowest row, how far apart they are, and how deep in the picture it stands. */
const [ROWS, APART, BACK] = [4, 0.56, -0.42];
const UP = HIGH * Math.cos(LEAN) + 0.052;
const TAU = Math.PI * 2;

type Suit = "hearts" | "diamonds" | "clubs" | "spades";
const SUITS: Record<Suit, string[]> = {
  hearts: [" xx xx ", "xxxxxxx", "xxxxxxx", " xxxxx ", "  xxx  ", "   x   "],
  diamonds: ["   x   ", "  xxx  ", " xxxxx ", "xxxxxxx", " xxxxx ", "  xxx  ", "   x   "],
  clubs: ["  xxx  ", "  xxx  ", "xxxxxxx", "xxxxxxx", "xx x xx", "   x   ", "  xxx  "],
  spades: ["   x   ", "  xxx  ", " xxxxx ", "xxxxxxx", "xxxxxxx", "   x   ", "  xxx  "],
};
const ORDER: Suit[] = ["hearts", "spades", "diamonds", "clubs"];

export function houseOfCards(): Scene {
  const scene = new Scene("house-of-cards", "House of cards", { rock: "#5B4A56", grass: "#1F7A52", wall: "#FBF1DE", roof: "#8E2F33", wood: "#8A4F33", water: "#3F6FC4", light: "#FFC95A", pine: "#25633F", cloth: "#DB3440", bloom: "#F3B79B", metal: "#B8BED0", snow: "#FFFDF8" });
  scene.about = "Four floors of cards and no glue. The joker rides to your pointer with a row of card soldiers behind.";
  scene.words = "playing cards poker casino joker king queen jack hearts spades diamonds clubs dice chips game wonderland tower fragile candle";
  scene.view = { yaw: 0.42, pitch: 0.25, distance: 17, target: [0, 1.28, 0] };
  scene.light = "dusk";
  scene.key = [-0.34, 0.72, 0.6];
  scene.lampColour = "#FFD08A";
  scene.sky = skyLike("light-gallery-beam", { stops: ["#1A0A12", "#4A1424", "#8C2A35", "#E0803F"], loop: 40 });
  const kit = new Kit(scene, 52);
  const white = kit.mat("white", { gain: 0.98, glow: 0.5, grain: 0.02 });
  const [red, crimson] = [kit.mat("cloth", { gain: 0.96, glow: 0.4, grain: 0 }), kit.mat("crimson", { surface: "cloth", gain: 0.72, glow: 0.3, grain: 0.02 })];
  const ink = kit.mat("ink", { surface: "water", gain: 0.2, glow: 0.1, grain: 0 });
  const [gold, blue] = [kit.mat("gold", { surface: "light", gain: 0.86, glow: 0.5, grain: 0.02 }), kit.mat("blue", { surface: "water", gain: 0.9, glow: 0.3, grain: 0.02 })];
  const skin = kit.mat("skin", { surface: "bloom", gain: 1.05, glow: 0.62, grain: 0 });
  const [felt, wood] = [kit.mat("felt", { surface: "grass", gain: 0.78, glow: 0.12, grain: 0.05 }), kit.mat("wood", { gain: 0.92, glow: 0.12 })];
  const [steel, brown] = [kit.mat("metal", { gain: 1, glow: 0.16 }), kit.mat("brown", { surface: "wood", gain: 0.66, glow: 0.24, grain: 0 })];
  const leaf = kit.mat("leaf", { surface: "pine", gain: 1.1, glow: 0.14, grain: 0.1 });
  const colourOf = (suit: Suit) => (suit === "hearts" || suit === "diamonds" ? red : ink);

  // ── a card table with a wooden rim ──
  const [A, B] = [2.92, 1.62];
  const rim = (x: number, z: number) => flat(x / A, z / B) - 1;
  scene.add(shape((x, y, z) => Math.max(rim(x, z) * 1.5, Math.abs(y + 0.09) - 0.09 - 0.05 * Math.min(1, Math.max(0, 1 - Math.abs(rim(x, z) + 0.035) * 22))) * 0.75, [0, -0.08, 0], 3.1), (x, y, z, _nx, ny) => (ny < -0.4 ? null : rim(x, z) > -0.085 || ny < 0.4 ? { mat: wood, tone: 0.95 + 0.16 * noise(Math.atan2(z, x) * 3, y * 4, 2) + (y < -0.1 ? -0.2 : 0) } : { mat: felt, tone: 1 + 0.05 * noise(x * 2, 1, z * 2) }));
  for (let k = 0; k < 420; k++) { const a = (k / 420) * TAU; scene.disc({ at: [Math.cos(a) * A * 0.86, 0.008, Math.sin(a) * B * 0.86], faces: [0, 1, 0.4], r: 0.0145, mat: gold, tone: 0.9 }); }

  // ── a card, standing on nothing yet, its middle at (0, 0, 0) and its front towards you ──
  /** One side of a card in loose discs: small ones along its edge, large ones inside it. A solid side takes twice as many, and all of them move. */
  const print = (t: Thing, a: number, b: number, z: number, inner: number) => {
    const faces: Vec3 = [0, 0, Math.sign(z)];
    for (const inset of [0.011, 0.031, 0.05]) {
      const [w, h] = [a - inset, b - inset];
      const along = (long: number, put: (u: number) => Vec3) => { const n = Math.ceil((long * 2) / 0.026); for (let k = 0; k <= n; k++) { const at = put(-long + (2 * long * k) / n); if (a - Math.abs(at[0]) + b - Math.abs(at[1]) > 0.034) t.disc({ at, faces, r: 0.0195, mat: white }); } };
      for (const s of [-1, 1]) { along(w, (u) => [u, s * h, z]); along(h, (u) => [s * w, u, z]); }
    }
    const [n, m] = [Math.ceil((a - 0.08) / 0.026), Math.ceil((b - 0.08) / 0.026)];
    for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) t.disc({ at: [(a - 0.08) * ((2 * i) / n - 1), (b - 0.08) * ((2 * k) / m - 1), z - Math.sign(z) * 0.003], faces, r: 0.039, mat: inner });
  };
  /** The rim of a card, both its sides, and a net of gold lines on its back. */
  const blank = (a: number, b: number, thin: number, net: number): Thing => {
    const t = new Thing().add(box(0, 0, 0, a, b, thin, 0.02), (_x, _y, _z, _nx, _ny, nz) => (Math.abs(nz) > 0.6 ? null : { mat: white, tone: 1 }));
    print(t, a, b, thin, white);
    print(t, a, b, -thin, crimson);
    const lines = new Drawing();
    for (let k = -8; k <= 8; k++) for (const s of [-1, 1]) lines.line(inPixels([[k * net - 60 * s, -60], [k * net + 60 * s, 60]]), gold, 1.4);
    lines.rub((x, y) => Math.abs(x) > a - 0.07 || Math.abs(y) > b - 0.07).put(t, (x, y) => ({ at: [x, y, -thin - 0.008], faces: [0, 0, -1] }));
    return t;
  };
  const card = (suit: Suit, pips: number): Thing => {
    const t = blank(WIDE / 2, HIGH / 2, THIN, 12);
    for (const y of pips === 1 ? [0] : pips === 2 ? [-0.19, 0.19] : [-0.25, 0, 0.25]) picture(t, SUITS[suit], [0, y, THIN + 0.008], { x: colourOf(suit) }, { size: pips === 1 ? 0.056 : 0.032, n: pips === 1 ? 4 : 2 });
    return t;
  };

  // ── the house: pairs that lean on each other, and a card laid over every two of them ──
  const base = HIGH * Math.sin(LEAN);
  interface Built { part: number; level: number; fall: { turn: number; move: Vec3 } }
  const built: Built[] = [];
  const add = (thing: Thing, at: Vec3, yaw: number, level: number, flatTurn: number) => {
    const i = built.length;
    const lean = Math.sign(flatTurn) || 1;
    const part = scene.part({ pivot: at, axis: [0, 0, 1], near: { reach: 0.42, at, turn: 0.05 * lean } });
    scene.put(thing, at, { yaw, part });
    // Where it ends up when all of it comes down: scattered over the table, face up or face down.
    const [a, r] = [i * 2.4 + 0.6, 0.34 + 0.66 * Math.sqrt((i + 0.5) / 26)];
    const to: Vec3 = [Math.cos(a) * r * 1.85, 0.035 + 0.013 * i, -0.3 + Math.sin(a) * r * 0.78];
    built.push({ part, level, fall: { turn: flatTurn + (i % 3 === 1 ? lean * TAU : 0), move: [to[0] - at[0], to[1] - at[1], to[2] - at[2]] } });
  };
  for (let level = 0; level < ROWS; level++) {
    const [n, y] = [ROWS - level, level * UP];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * APART;
      if (level) add(leaning(card(ORDER[(i + level) % 4], 1), [1, 0, 0], -Math.PI / 2), [x, y - 0.026, BACK], Math.PI / 2, level, i % 2 ? TAU : 0);
      for (const s of [-1, 1]) add(leaning(card(ORDER[(i * 3 + level + (s > 0 ? 2 : 0)) % 4], 1 + ((i + level * 2 + (s > 0 ? 0 : 1)) % 3)), [1, 0, 0], -LEAN), [x + s * (base / 2 + 0.014), y + (HIGH * Math.cos(LEAN)) / 2, BACK], (s * Math.PI) / 2, level, s * (Math.PI / 2 - LEAN));
    }
  }

  // ── the court: the same half figure twice, once upside down ──
  interface Court { suit: Suit; hair: number; coat: number; trim: number; kind: "queen" | "king" | "jack" }
  const [CW, CH] = [0.46, 0.68];
  const court = ({ suit, hair, coat, trim, kind }: Court): Thing => {
    const t = blank(CW, CH, 0.032, 15);
    const d = new Drawing();
    for (const s of [1, -1]) {
      const q = (points: [number, number][]) => inPixels(points.map(([x, y]) => [x * s * 0.95, y * s * 0.95]));
      const both = (points: [number, number][], brush: Paint, wide: number) => { for (const m of [1, -1]) d.line(q(points.map(([x, y]) => [x * m, y])), brush, wide); };
      const spot = (x: number, y: number, r: number, brush: Paint) => d.spot(x * s * 0.95 * PIXEL, y * s * 0.95 * PIXEL, r, brush);
      const egg = (y: number, a: number, b: number): [number, number][] => Array.from({ length: 20 }, (_, k) => [Math.cos((k / 20) * TAU) * a, y + Math.sin((k / 20) * TAU) * b]);
      const robe: [number, number][] = [[-23, 1], [-23, 9], [-16, 16], [-7, 19], [7, 19], [16, 16], [23, 9], [23, 1]];
      d.area(q(robe), (x, y) => { const [u, v] = [x / PIXEL, y / PIXEL]; return Math.abs(fract((u + v) / 11) - 0.5) < 0.13 || Math.abs(fract((u - v) / 11) - 0.5) < 0.13 ? trim : coat; });
      d.line(q(robe), ink, 1.3);
      d.area(q([[-10, 19], [-3, 1], [3, 1], [10, 19]]), trim === gold ? white : gold);
      both([[10, 19], [3, 1]], ink, 1.2);
      for (const y of [4, 9, 14]) spot(0, y, 1.1, colourOf(suit));
      // Hair, then the face in front of it.
      if (kind === "queen") for (const m of [-1, 1]) for (const [x, y, r] of [[9, 29, 4], [11, 24, 4], [12, 19, 4], [13, 14, 3.4]]) spot(x * m, y, r, hair);
      else if (kind === "king") d.area(q(egg(24, 12, 13)), hair);
      else { d.area(q([[-11, 32], [-12, 15], [-7, 15], [7, 15], [12, 15], [11, 32]]), hair); }
      d.area(q(egg(25, 8, 9.4)), skin);
      if (kind === "king") { d.area(q([[-8, 23], [-7, 14], [0, 8], [7, 14], [8, 23], [4, 20], [-4, 20]]), hair); both([[0, 20], [5, 18]], ink, 1); }
      for (const m of [-1, 1]) { spot(3.4 * m, 26.4, 1.1, ink); d.line(q([[2 * m, 29.6], [5.4 * m, 29.2]]), hair, 1); }
      d.line(q([[0, 26], [0.4, 22.6]]), brown, 1);
      d.line(q([[-1.8, 19.6], [1.8, 19.6]]), red, kind === "queen" ? 2 : 1.2);
      if (kind === "jack") {
        d.area(q([[-12, 31], [-13, 37], [2, 39], [13, 35], [12, 31]]), coat);
        d.line(q([[-12, 31.4], [12, 31.4]]), trim, 2);
        d.curve(q([[4, 37], [13, 41], [20, 36], [22, 28]]), red, [4, 1.6]);
      } else {
        const crown: [number, number][] = [[-10, 32], [-12, 41], [-6, 37], [0, 43], [6, 37], [12, 41], [10, 32]];
        d.area(q(crown), gold);
        d.line(q([...crown, crown[0]]), ink, 1);
        for (const [x, y] of [[-12, 41], [0, 43], [12, 41], [0, 35]]) spot(x, y, 1.3, red);
      }
      // What each of them holds.
      if (kind === "queen") { d.line(q([[-18, 6], [-19, 22]]), leaf, 1.6); for (const [x, y] of [[-21, 25], [-17, 25], [-19, 28], [-19, 22]]) spot(x, y, 2.3, red); spot(-19, 25, 1.3, gold); }
      if (kind === "king") { d.line(q([[-19, 5], [-19, 37]]), steel, 3); d.line(q([[-24, 13], [-14, 13]]), gold, 2.4); }
      if (kind === "jack") { d.line(q([[-19, 4], [-19, 34]]), brown, 1.6); d.area(q([[-19, 38], [-24, 30], [-19, 27], [-15, 31]]), steel); }
      spot(-18.5, 9, 2.8, skin);
      d.rows(SUITS[suit].map((r) => r.slice(1, 6)), [-27.5 * s * PIXEL, 40 * s * PIXEL], { x: colourOf(suit) }, { flip: s < 0 });
    }
    d.line(inPixels([[-24, -43], [24, -43], [24, 43], [-24, 43], [-24, -43]]), blue, 1.2);
    d.line(inPixels([[-23, -2], [23, 2]]), gold, 3);
    d.put(t, [0, 0, 0.041]);
    return t;
  };
  const people = ([
    [{ kind: "queen", suit: "hearts", hair: gold, coat: red, trim: gold }, [-1.86, 0.82, 0.28], 0.62],
    [{ kind: "king", suit: "spades", hair: brown, coat: blue, trim: gold }, [2.24, 0.82, -0.06], 0.2],
    [{ kind: "jack", suit: "diamonds", hair: gold, coat: leaf, trim: red }, [-1.8, 0.82, -0.86], 0.5],
  ] as [Court, Vec3, number][]).map(([who, at, yaw], i) => {
    const part = scene.part({ pivot: at, swing: 0.04, beats: 2, start: i * 2, watch: { front: [Math.sin(yaw), 0, Math.cos(yaw)], most: 0.34 } });
    scene.put(court(who), at, { yaw, part });
    return part;
  });
  for (const [x, , z] of [[-1.86, 0, 0.28], [2.24, 0, -0.06], [-1.8, 0, -0.86]]) scene.add(together(cylinder(x, 0.03, z, 0.19, 0.028, 0.012), cylinder(x, 0.09, z, 0.08, 0.05, 0.01)), { mat: gold, tone: 0.86 });

  // ── the joker on one wheel, and who marches behind ──
  const J: Vec3 = [1.0, 0, 0.72];
  const front: Vec3 = unit([0.16, 0, 1]);
  const yaw = Math.atan2(front[0], front[2]);
  const side: Vec3 = [front[2], 0, -front[0]];
  const joker = scene.follower({ home: J, front, from: [-2.2, 0, 0.6], to: [2.2, 0, 1.06], speed: 1.7, strolls: 17 });
  const R = 0.14;
  const wheel = scene.part({ pivot: [J[0], R, J[2]], axis: side, with: { who: joker, rolls: 1 / R } });
  scene.put(new Thing()
    .add(shape((x, y, z) => flat(flat(y, z) - R + 0.022, x) - 0.024, [0, 0, 0], R + 0.02), { mat: ink, tone: 1.6 })
    .add(together(...[0, 1, 2].map((k) => { const [c, s] = [Math.cos(k * 1.047), Math.sin(k * 1.047)]; return pole([0, c * R * 0.86, s * R * 0.86], [0, -c * R * 0.86, -s * R * 0.86], 0.013); }), tipped(cylinder(0, 0, 0, 0.03, 0.05), [0, 0, 0], [0, 0, 1], Math.PI / 2)), { mat: gold, tone: 1 }), [J[0], R, J[2]], { yaw, part: wheel });
  const rides = scene.part({ pivot: [J[0], 0.02, J[2]], axis: front, swing: 0.07, beats: 7, with: { who: joker } });
  const halved = (x: number, y = 0): Paint => ({ mat: (x < 0) === (Math.floor(y / 0.12 + 20) % 2 === 0) ? red : blue, tone: 1 });
  const seat = new Thing()
    .add(together(pole([-0.045, R, 0], [-0.03, 0.31, 0], 0.014), pole([0.045, R, 0], [0.03, 0.31, 0], 0.014)), steel)
    .add(ellipsoid(0, 0.325, 0, 0.055, 0.022, 0.075), ink)
    .add(melted(0.02, pole([-0.04, 0.35, 0.01], [-0.075, 0.25, 0.09], 0.036), pole([-0.075, 0.25, 0.09], [-0.07, 0.13, 0.05], 0.032)), { mat: red, tone: 1 })
    .add(melted(0.02, pole([0.04, 0.35, 0.01], [0.075, 0.27, 0.09], 0.036), pole([0.075, 0.27, 0.09], [0.07, 0.17, 0.02], 0.032)), { mat: blue, tone: 1 })
    .add(melted(0.03, ellipsoid(0, 0.44, 0, 0.082, 0.11, 0.066), ellipsoid(0, 0.36, 0, 0.09, 0.05, 0.075)), (x, y) => halved(x, y))
    .add(melted(0.01, pole([-0.06, 0.51, 0], [-0.2, 0.47, 0.03], 0.03), pole([-0.2, 0.47, 0.03], [-0.29, 0.57, 0.05], 0.026)), { mat: blue, tone: 1 })
    .add(melted(0.01, pole([0.06, 0.51, 0], [0.2, 0.47, 0.03], 0.03), pole([0.2, 0.47, 0.03], [0.29, 0.57, 0.05], 0.026)), { mat: red, tone: 1 })
    .add(together(sphere(-0.3, 0.585, 0.052, 0.028), sphere(0.3, 0.585, 0.052, 0.028)), skin)
    .add(shape((x, y, z) => { const a = Math.atan2(z, x); return Math.max(Math.abs(y - 0.545 - 0.014 * Math.cos(a * 8)) - 0.02, flat(x, z) - 0.115) * 0.7; }, [0, 0.545, 0], 0.13), { mat: gold, tone: 1 });
  scene.put(seat, J, { yaw, size: 1.12, part: rides });
  const looks = scene.part({ pivot: [J[0], 0.63, J[2]], axis: front, swing: 0.06, beats: 5, with: { who: joker }, watch: { front, most: 0.9 } });
  const face = new Thing()
    .add(sphere(0, 0.075, 0, 0.088), { mat: skin, tone: 1 })
    .add(melted(0.03, ellipsoid(0, 0.12, -0.01, 0.092, 0.05, 0.088), pole([-0.05, 0.14, 0], [-0.17, 0.2, 0], 0.045, 0.02), pole([-0.17, 0.2, 0], [-0.22, 0.12, 0], 0.022, 0.015)), { mat: blue, tone: 1.05 })
    .add(melted(0.03, ellipsoid(0.012, 0.125, -0.012, 0.09, 0.05, 0.088), pole([0.05, 0.14, 0], [0.17, 0.2, 0], 0.045, 0.02), pole([0.17, 0.2, 0], [0.22, 0.12, 0], 0.022, 0.015)), { mat: red, tone: 1.05 })
    .add(melted(0.02, pole([0, 0.15, 0], [0, 0.27, -0.02], 0.045, 0.02), pole([0, 0.27, -0.02], [0.03, 0.31, 0.05], 0.02, 0.014)), { mat: gold, tone: 1 })
    .add(together(sphere(-0.222, 0.1, 0, 0.03), sphere(0.222, 0.1, 0, 0.03), sphere(0.034, 0.305, 0.07, 0.03)), { mat: gold, tone: 1.15 });
  for (const s of [-1, 1]) for (const y of [0, 0.014]) face.disc({ at: [s * 0.032, 0.078 + y, 0.089], faces: [0, 0, 1], r: 0.0125, mat: ink, light: [1, 0.9, 0, 0] });
  for (let k = -3; k <= 3; k++) face.disc({ at: [k * 0.013, 0.036 + 0.0032 * k * k, 0.084], faces: [0, 0, 1], r: 0.0105, mat: red, light: [0.7, 0.8, 0.2, 0] });
  scene.put(face, [J[0], 0.63, J[2]], { yaw, size: 1.12, part: looks });

  const soldiers = ORDER.map((suit, k) => {
    const home: Vec3 = [J[0] - 0.52 * (k + 1), 0, 0.86 - 0.02 * k];
    const who = scene.follower({ home, front, after: { who: joker, gap: 0.5 * (k + 1) } });
    const part = scene.part({ pivot: [home[0], 0.02, home[2]], axis: front, swing: 0.09, beats: 0, start: k * 1.6, with: { who, pace: 13 }, near: { reach: 0.4, at: [home[0], 0.3, home[2]], move: [0, 0.05, 0] } });
    const tint = colourOf(suit);
    const t = new Thing()
      .add(together(...[-1, 1].map((s) => melted(0.01, pole([s * 0.055, 0.2, 0], [s * 0.06, 0.03, 0], 0.024), ellipsoid(s * 0.062, 0.02, 0.025, 0.03, 0.02, 0.048)))), { mat: tint, tone: 1.1 })
      .add(box(0, 0.35, 0, 0.145, 0.18, THIN, 0.016), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? { mat: crimson, tone: 1 } : white))
      .add(sphere(0, 0.6, 0, 0.074), { mat: skin, tone: 1 })
      .add(melted(0.02, ellipsoid(0, 0.65, -0.005, 0.076, 0.04, 0.076), cone(0, 0.7, 0, 0.04, 0.012, 0.05)), { mat: tint, tone: 1.15 })
      .add(melted(0.01, pole([-0.14, 0.46, 0.01], [-0.2, 0.37, 0.05], 0.022), pole([-0.2, 0.37, 0.05], [-0.2, 0.42, 0.09], 0.022)), { mat: tint, tone: 1.1 })
      .add(pole([0.14, 0.46, 0.01], [0.21, 0.36, 0.05], 0.022), { mat: tint, tone: 1.1 })
      .add(pole([0.21, 0.04, 0.06], [0.21, 0.86, 0.06], 0.014), { mat: brown, tone: 1.2 })
      .add(cone(0.21, 0.92, 0.06, 0.038, 0.004, 0.06), { mat: steel, tone: 1.1 });
    picture(t, SUITS[suit], [0, 0.35, THIN + 0.008], { x: tint }, { size: 0.027, n: 2 });
    for (const s of [-1, 1]) for (const y of [0, 0.012]) t.disc({ at: [s * 0.026, 0.602 + y, 0.075], faces: [0, 0, 1], r: 0.0115, mat: ink, light: [1, 0.9, 0, 0] });
    scene.put(t, home, { yaw, size: 0.9, part });
    return { who, part };
  });

  // ── dice, chips, a coin ──
  const PIPS: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
  const die = (mat: number, dots: number): Thing => {
    const a = 0.1;
    const t = new Thing().add(box(0, 0, 0, a, a, a, 0.022), { mat, tone: 1 });
    ([[1, [0, 0, 1]], [6, [0, 0, -1]], [5, [0, 1, 0]], [2, [0, -1, 0]], [3, [1, 0, 0]], [4, [-1, 0, 0]]] as [number, Vec3][]).forEach(([n, f]) => {
      for (const [u, v] of PIPS[n]) for (const [p, q] of [[0, 0], [0.011, 0.007], [-0.011, -0.007]]) {
        const [x, y] = [u * 0.05 + p, v * 0.05 + q];
        t.disc({ at: f[2] ? [x, y, f[2] * (a + 0.006)] : f[1] ? [x, f[1] * (a + 0.006), y] : [f[0] * (a + 0.006), y, x], faces: f, r: n === 1 ? 0.021 : 0.0165, mat: dots });
      }
    });
    return t;
  };
  const dice = ([[-0.5, 1.22, white, red, [1, 0, 0], 0.3], [-0.12, 1.34, red, white, [0, 0, 1], -0.35]] as [number, number, number, number, Vec3, number][]).map(([x, z, mat, dots, axis, turned]) => {
    const at: Vec3 = [x, 0.105, z];
    const part = scene.part({ pivot: at, axis, near: { reach: 0.3, at, move: [0, 0.04, 0] } });
    scene.put(die(mat, dots), at, { yaw: turned, part });
    return part;
  });
  const stacks = ([[1.62, 0.92, 7, red], [1.9, 0.72, 4, blue], [1.96, 1.0, 5, leaf]] as const).map(([x, z, n, mat], i) => {
    const part = scene.part({ pivot: [x, 0, z], axis: [0, 0, 1], near: { reach: 0.3, at: [x, 0.15, z], turn: i ? -0.08 : 0.08 } });
    for (let k = 0; k < n; k++) scene.add(cylinder(x + 0.012 * noise(k * 3, i, 1), 0.026 + k * 0.05, z + 0.012 * noise(k * 5, i, 4), 0.14, 0.023, 0.006), (px, _y, pz, _nx, ny) => { const [a, r] = [Math.atan2(pz - z, px - x) + k * 0.7, flat(px - x, pz - z)]; return fract((a / TAU) * 6) < 0.3 && r > 0.09 ? { mat: white, tone: 0.98 } : { mat, tone: ny > 0.5 && r < 0.075 ? 1.35 : 1 }; }, { part });
    return part;
  });
  const COIN: Vec3 = [0.42, 0.024, 1.3];
  const coin = scene.part({ pivot: COIN, axis: [1, 0, 0] });
  scene.add(cylinder(COIN[0], COIN[1], COIN[2], 0.1, 0.022, 0.008), (x, _y, z, _nx, ny) => ({ mat: gold, tone: ny > 0.5 && flat(x - COIN[0], z - COIN[2]) < 0.055 ? 1.3 : 1 }), { part: coin });

  // ── a candle, for a long evening ──
  const C: Vec3 = [1.5, 0, -0.62];
  scene.add(lathe(C, [[0, 0.17], [0.03, 0.16], [0.06, 0.05], [0.3, 0.032], [0.34, 0.09], [0.38, 0.085]]), { mat: gold, tone: 0.9 });
  scene.add(melted(0.02, cylinder(C[0], 0.62, C[2], 0.052, 0.25, 0.01), sphere(C[0] + 0.04, 0.72, C[2] + 0.03, 0.022), sphere(C[0] - 0.045, 0.56, C[2] + 0.03, 0.02)), { mat: white, tone: 0.96 });
  const flame = scene.part({ pivot: [C[0], 0.87, C[2]], axis: [0, 0, 1], swing: 0.12, beats: 19 });
  scene.add(melted(0.02, sphere(C[0], 0.93, C[2], 0.042), cone(C[0], 1.0, C[2], 0.034, 0.003, 0.07)), kit.mat("ember"), { part: flame, shadow: false });
  scene.lamp([C[0], 0.98, C[2] + 0.06], { reach: 2, power: 0.9, group: 1, halo: 0.34 });

  // ── what a touch does ──
  const fall = 1.45;
  scene.spot("Blow the house down", [0, 1.3, BACK], 1.1, ...built.map(({ part, level, fall: { turn, move } }, i) => {
    const after = 0.04 * (ROWS - 1 - level) + 0.12 * shadeOf(i, 3);
    return act.go(part, fall, { turn, move, after, holds: 2.6 + 0.62 * level + 0.05 * (i % 7) - after });
  }), ...soldiers.map(({ part }, i) => act.hop(part, 0.5, 0.16, { after: 0.3 + 0.07 * i })));
  scene.spot("Turn over the queen", [-1.86, 0.82, 0.3], 0.56, act.flip(people[0], 0.8, { turn: Math.PI }));
  scene.spot("Turn over the king", [2.24, 0.82, -0.04], 0.56, act.flip(people[1], 0.8, { turn: Math.PI }));
  scene.spot("Turn over the jack", [-1.8, 1.02, -0.84], 0.42, act.flip(people[2], 0.8, { turn: Math.PI }));
  scene.spot("Roll the dice", [-0.31, 0.12, 1.28], 0.32, ...dice.flatMap((p, i) => [act.flip(p, 0.62, { turn: i ? -Math.PI / 2 : Math.PI / 2, steps: 3, after: 0.1 * i }), act.hop(p, 0.62, 0.34, { after: 0.1 * i })]));
  scene.spot("Flip the coin", COIN, 0.2, act.spin(coin, 1.1, 4, { move: [0, 0.8, 0] }));
  scene.spot("Make the joker spin round", { who: joker, at: [J[0], 0.45, J[2]] }, 0.34, act.spin({ who: joker }, 1.4, 2));
  scene.spot("Let the card soldiers jump", { who: soldiers[1].who, at: [J[0] - 1.04, 0.36, 0.84] }, 0.34, ...soldiers.map(({ part }, i) => act.hop(part, 0.55, 0.26, { after: 0.12 * i })));
  scene.spot("Bounce the chips", [1.82, 0.16, 0.88], 0.3, ...stacks.map((p, i) => act.hop(p, 0.5, 0.18, { after: 0.12 * i })));
  scene.spot("Light or put out the candle", [C[0], 0.8, C[2]], 0.32, act.lamps(1));
  return scene;
}
