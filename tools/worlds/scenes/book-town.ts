import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { mouseOf } from "../animals";
import { burstOf, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";
import { COLOURS, longShelf } from "../shelf";

/** The spines of the books that stand, and the wall behind them. */
const [FRONT, BACK] = [-0.44, -1.28];

/** The pictures in the large book, from the first page to the last. */
const PICTURES = {
  ship: ["...*......*...", "..........mm..", ".*.......mmmm.", ".........mmmm.", "......r...mm..", "......rr.....*", "..*...b.......", "....wwbww.....", "...wwwbwww....", "...wwwbwww..*.", "...wwwbwww....", "......b.......", ".bbbbbbbbbbb..", "..bbbbbbbbb...", "~~bbbbbbbbb~~~", "~-~~~~~~~~~-~~", "~~~~-~~~-~~~~~", "-~~~~~~~~~~-~~"],
  castle: ["......y.......", "......yyy.....", "......y.......", "..r..rrr..r...", ".rrr.www.rrr..", "rrrrrwkwrrrrr.", ".www.www.www..", ".wkw.www.wkw..", ".www.www.www..", ".wwwwwwwwwww..", ".wwwwwwwwwww..", ".wkwwwwwwwkw..", ".wwwwkkkwwww..", "gwwwkkkkkwwwgg", "ggwwkkkkkwwggg", "gggggbbbgggggg", "ggggbbbbgggggg", "gggbbbbggggggg"],
  dragon: ["..............", "...gg.....y...", "..ggkg...yy...", ".gggggg..y....", "f.ggggg....g..", "ff..ggg...gg..", "yff..gg..ggg..", "fyf..gggggggg.", "fff..ggyyggg..", ".ff..gyyyyggg.", "..f.ggyyyygggg", "....ggyyyyg.gg", "....gggyygg..g", ".....ggggg...g", ".....gg.gg..gg", "....ggg.gggg..", "bbbbbbbbbbbbbb", "bbbbbbbbbbbbbb"],
  cheese: ["....r..r..r...", "....rrrrrrr...", "....ryryryr...", "..............", ".........yy...", ".......yyyyy..", ".....yyyykkyy.", "...yyyyyykkyyy", ".yyyyyyyyyyyyy", "yyyyyyyyyyyyyy", "yykkyyyyyykyyy", "yykkyyyyyyyyyy", "yyyyyykkkyyyyy", "yyyyyykkkyykky", "yyyyyyyyyyykky", "gggggggggggggg", "gggggggggggggg", "gggggggggggggg"],
} as const;
const NIGHT = new Set<string>(["ship"]);

export function bookTown(): Scene {
  const scene = new Scene("book-town", "Book town", { ...COLOURS, grass: "#7FB84E", pine: "#2F7F6B", bloom: "#B98AE0", rock: "#E9A13B" });
  scene.about = "Mice have moved into a row of books, with doors in the spines and washing on a line. Story time is under way.";
  scene.words = "books shelf library reading story mice mouse village houses cat toy plane ink quill apple bookworm cheese shop clock home bedroom study";
  const kit = new Kit(scene, 2501);
  const { rnd } = kit;
  const line = longShelf(scene, kit);
  const { pale, red, gold, black, board, tin, pink } = line;
  const [blue, green, teal, violet, amber, paper, cream, lit, dark, brown, ink, plain] = [
    kit.mat("blue", { surface: "water", gain: 0.94, glow: 0.34, grain: 0.05 }),
    kit.mat("green", { surface: "grass", gain: 0.94, glow: 0.34, grain: 0.05 }),
    kit.mat("teal", { surface: "pine", gain: 1.2, glow: 0.36, grain: 0.05 }),
    kit.mat("violet", { surface: "bloom", gain: 0.88, glow: 0.34, grain: 0.05 }),
    kit.mat("amber", { surface: "rock", gain: 1, glow: 0.36, grain: 0.05 }),
    kit.mat("paper", { surface: "wall", gain: 0.98, glow: 0.42, grain: 0.03 }),
    kit.mat("cream", { surface: "wall", gain: 0.8, glow: 0.5, grain: 0.03 }),
    kit.mat("lit2"),
    kit.mat("dark"),
    kit.mat("coat", { surface: "wood", gain: 1.34, glow: 0.55, grain: 0.04 }),
    kit.mat("ink", { surface: "water", gain: 0.4, glow: 0.2, grain: 0.02 }),
    kit.mat("iron"),
  ];
  const mouse = (coat: number, o: Parameters<typeof mouseOf>[2] = {}) => mouseOf({ white: pale, pink, black }, coat, { small: true, ...o });

  // ── books that stand ──
  const round = (x: number, w: number) => 0.035 * (1 - (x / (w / 2)) ** 2);
  /** A book with its spine to the front, and what is cut out of it. */
  const book = (at: number, w: number, h: number, mat: number, o: { bands?: number[]; lean?: number; hollow?: (x: number, y: number, z: number) => number; back?: number } = {}): void => {
    const [dz, zc] = [(FRONT - (o.back ?? BACK)) / 2, (FRONT + (o.back ?? BACK)) / 2];
    const cover = shape((x, y, z) => Math.max(Math.abs(x) - w / 2, Math.abs(y - h / 2) - h / 2, Math.abs(z - zc) - dz - (z > zc ? round(clamp(x, -w / 2, w / 2), w) : 0)) * 0.94, [0, h / 2, zc], Math.max(h / 2, dz) + 0.1);
    const t = new Thing().add(
      shape((x, y, z) => Math.max(cover.dist(x, y, z), -Math.max(Math.abs(x) - w / 2 + 0.032, h - 0.04 - y, z - FRONT + 0.05), -(o.hollow?.(x, y, z) ?? 9)), cover.centre, cover.reach),
      (x, y, z, _nx, up, front): Paint => {
        if (o.hollow && o.hollow(x, y, z) < 0.012 && z < FRONT - 0.01) return { mat: cream, tone: up > 0.5 ? 0.8 : 0.95 };
        if (up > 0.5 && y < h - 0.02) return { mat: paper, tone: fract(x / 0.032) < 0.4 ? 0.76 : 1 };
        if (front > 0.35 && (o.bands ?? [0.09 * h, 0.94 * h]).some((b) => Math.abs(y - b) < 0.013)) return gold;
        return { mat, tone: 1 + 0.05 * noise(x * 7, y * 7, z * 7) };
      }
    );
    scene.put(o.lean ? leaning(t, [0, 0, 1], o.lean) : t, [at, 0, 0]);
  };
  /** A window with a cross in it, on the spine of a book. */
  const pane = (x: number, y: number, wide: number, high: number, o: { z?: number; arch?: boolean } = {}) => {
    const z = (o.z ?? FRONT + 0.03) + 0.012;
    const [across, up] = [Math.round(wide / 0.0165), Math.round(high / 0.0165)];
    for (let i = -1; i <= across; i++) for (let j = -1; j <= up; j++) {
      const [u, v] = [(i + 0.5) / across - 0.5, (j + 0.5) / up - 0.5];
      if (o.arch && v > 0.1 && flat(u * wide, (v - 0.1) * high) > wide * 0.62) continue;
      const frame = i < 0 || j < 0 || i === across || j === up || Math.abs(u) * across < 0.6 || Math.abs(v * up) < 0.6;
      scene.disc({ at: [x + u * wide, y + v * high, z], faces: [0, 0.1, 1], r: 0.0125, mat: frame ? pale : lit, tone: frame ? 0.9 : 0.95 + 0.1 * v });
    }
  };

  // The blue book: a door with somebody behind it, four windows and a chimney.
  const A = { x: -3.02, w: 0.6, h: 1.34 };
  book(A.x, A.w, A.h, blue, { bands: [0.56, 0.6, 1.26], hollow: (x, y, z) => Math.max(Math.abs(x + 0.12) - 0.115, y - 0.33 - Math.sqrt(Math.max(0, 0.115 ** 2 - (x + 0.12) ** 2)) * 0.7, 0.01 - y, FRONT - 0.32 - z) });
  pane(A.x + 0.15, 0.27, 0.15, 0.17);
  for (const x of [-0.14, 0.14]) pane(A.x + x, 0.8, 0.14, 0.19);
  pane(A.x, 1.09, 0.15, 0.17, { arch: true });
  const DOOR: Vec3 = [A.x - 0.225, 0.19, FRONT + 0.04];
  const door = scene.part({ pivot: DOOR, axis: [0, 1, 0] });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - A.x + 0.12) - 0.108, y - 0.33 - Math.sqrt(Math.max(0, 0.108 ** 2 - (x - A.x + 0.12) ** 2)) * 0.7, 0.012 - y, Math.abs(z - FRONT - 0.035) - 0.016), [A.x - 0.12, 0.2, FRONT + 0.035], 0.26), (x, y): Paint => (flat(x - A.x + 0.045, y - 0.18) < 0.017 ? gold : { mat: red, tone: fract((x - A.x) / 0.054) < 0.2 ? 0.76 : 1 }), { part: door });
  const lodger = scene.part({ pivot: [A.x - 0.12, 0, FRONT - 0.16], axis: [0, 1, 0], shown: [0.02, 0, 0.4] });
  scene.put(mouse(brown, { scarf: amber, tail: 0 }), [A.x - 0.12, 0.015, FRONT - 0.16], { yaw: 0.25, size: 1.08, part: lodger });
  scene.add(together(box(A.x + 0.14, A.h + 0.08, -0.82, 0.05, 0.12, 0.05, 0.006), box(A.x + 0.14, A.h + 0.2, -0.82, 0.062, 0.016, 0.062, 0.004)), { mat: red, tone: 0.9 });

  // The red book: a cheese shop with an awning.
  const S = { x: -2.35, w: 0.68, h: 1.04 };
  book(S.x, S.w, S.h, red, { bands: [0.94, 0.09], hollow: (x, y, z) => Math.max(Math.abs(x) - 0.265, Math.abs(y - 0.34) - 0.19, FRONT - 0.42 - z) });
  for (const x of [-0.17, 0.17]) pane(S.x + x, 0.8, 0.14, 0.15);
  const [ZA, ZB] = [FRONT + 0.03, FRONT + 0.25];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - S.x) - 0.31, Math.abs(y - 0.62 + (z - ZA) * 0.62 + 0.012 * Math.cos(x * 60) * clamp((z - ZB + 0.05) * 20, 0, 1)) - 0.012, ZA - z, z - ZB) * 0.8, [S.x, 0.56, (ZA + ZB) / 2], 0.36), (x): Paint => ({ mat: fract((x - S.x) / 0.124 + 0.25) < 0.5 ? pale : teal, tone: 1 }));
  scene.add(box(S.x, 0.155, FRONT + 0.05, 0.3, 0.016, 0.09, 0.005), { mat: board, tone: 1.2 });
  const cheese = (r: number, mat = gold) => new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - r, Math.abs(y - r * 0.32) - r * 0.32, Math.min(x, z)), [0, r * 0.32, 0], r * 1.05), (x, y, z): Paint => ({ mat, tone: noise(x * 26 / r * 0.13, y * 26 / r * 0.13, z * 26 / r * 0.13) > 0.36 ? 0.66 : 1.02 }));
  scene.put(cheese(0.1), [S.x - 0.18, 0.17, FRONT + 0.04], { yaw: 0.6 });
  scene.put(cheese(0.085, amber), [S.x + 0.2, 0.17, FRONT + 0.05], { yaw: -0.8 });
  scene.put(new Thing().add(ellipsoid(0, 0.05, 0, 0.055, 0.05, 0.055), { mat: red, tone: 1.15 }), [S.x + 0.09, 0.17, FRONT + 0.07]);
  const seller = scene.part({ pivot: [S.x - 0.02, 0.12, FRONT - 0.16], axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(mouse(tin, { hat: true, apron: true, tail: 0 }), [S.x - 0.02, 0.08, FRONT - 0.12], { size: 1.2, part: seller });
  const WEDGE = ["......##", "....####", "..######", "########", "##o#####", "#####o##", "#o######"];
  const slice = burstOf(scene, { speed: 0.012, gravity: -0.42, seconds: 2.4 }, WEDGE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "." ? [] : [{ at: [S.x + (i - 3.5) * 0.029, 0.62 - j * 0.029, FRONT + 0.32] as Vec3, faces: [0, 0, 1] as Vec3, r: 0.021, mat: c === "o" ? amber : gold, start: 0, light: [1, 1, 0, 0] as [number, number, number, number] }]))));
  scene.lamp([S.x, 0.5, FRONT - 0.1], { reach: 0.6, power: 0.7, group: 1 });

  // The yellow book: a clock tower that tells the real time.
  const C = { x: -1.8, w: 0.36, h: 1.52 };
  book(C.x, C.w, C.h, amber, { bands: [1.02, 0.12, 1.46] });
  for (const y of [0.32, 0.62]) pane(C.x, y, 0.1, 0.19, { arch: true });
  const DIAL: Vec3 = [C.x, 1.24, FRONT + 0.055];
  scene.add(tipped(cylinder(...DIAL, 0.15, 0.024, 0.008), DIAL, [1, 0, 0], Math.PI / 2), (x, y): Paint => (flat(x - DIAL[0], y - DIAL[1]) > 0.124 ? { mat: dark, tone: 1.3 } : { mat: pale, tone: 1.05 }));
  for (let k = 0; k < 12; k++) scene.disc({ at: [DIAL[0] + 0.105 * Math.sin((k / 6) * Math.PI), DIAL[1] + 0.105 * Math.cos((k / 6) * Math.PI), DIAL[2] + 0.03], faces: [0, 0, 1], r: k % 3 ? 0.0085 : 0.0125, mat: black });
  const hands = (["hour", "minute"] as const).map((hand) => scene.part({ pivot: DIAL, axis: [0, 0, 1], hand }));
  for (let r = 0; r < 0.1; r += 0.012) {
    if (r < 0.068) scene.disc({ at: [DIAL[0], DIAL[1] + r, DIAL[2] + 0.034], faces: [0, 0, 1], r: 0.0135, mat: black, moves: DISC.part + hands[0], light: [1, 0.8, 0, 0] });
    scene.disc({ at: [DIAL[0], DIAL[1] + r, DIAL[2] + 0.04], faces: [0, 0, 1], r: 0.0095, mat: red, moves: DISC.part + hands[1], light: [1, 0.8, 0, 0] });
  }
  scene.add(together(pole([C.x, C.h, -0.8], [C.x, C.h + 0.1, -0.8], 0.012), sphere(C.x, C.h + 0.12, -0.8, 0.028)), gold);
  const strike = burstOf(scene, { speed: 0.44, gravity: 0, seconds: 1.4 }, [0, 0.28, 0.56].flatMap((start) => Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return { at: [DIAL[0] + Math.cos(a) * 0.17, DIAL[1] + Math.sin(a) * 0.17, DIAL[2] + 0.06] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.1] as Vec3, r: 0.024, mat: i % 2 ? gold : pale, start, light: [1, 1, 0, 0] as [number, number, number, number] };
  })));

  // The green book: a balcony with flowers, and somebody watering them.
  const G = { x: -1.3, w: 0.58, h: 1.18 };
  book(G.x, G.w, G.h, green, { bands: [1.1, 0.08, 0.55] });
  for (const x of [-0.15, 0.15]) {
    pane(G.x + x, 0.3, 0.13, 0.2);
    for (const s of [-1, 1]) scene.add(box(G.x + x + s * 0.105, 0.3, FRONT + 0.045, 0.026, 0.115, 0.008, 0.003), (_X, y): Paint => ({ mat: teal, tone: fract(y / 0.036) < 0.4 ? 0.72 : 1 }));
  }
  pane(G.x + 0.1, 0.86, 0.17, 0.3, { arch: true });
  scene.add(box(G.x, 0.635, FRONT + 0.14, 0.27, 0.018, 0.13, 0.006), { mat: dark, tone: 1.5 });
  for (let k = 0; k <= 10; k++) for (let y = 0.65; y < 0.76; y += 0.016) scene.disc({ at: [G.x - 0.26 + k * 0.052, y, FRONT + 0.262], faces: [0, 0, 1], r: 0.0085, mat: plain });
  scene.add(pole([G.x - 0.27, 0.765, FRONT + 0.262], [G.x + 0.27, 0.765, FRONT + 0.262], 0.012), plain);
  for (let k = 0; k < 22; k++) scene.disc({ at: [G.x + kit.between(-0.25, 0.25), 0.78 + rnd() * 0.05, FRONT + 0.27 + 0.02 * rnd()], faces: [0, 0.3, 1], r: 0.021, mat: [red, pink, green, gold][k % 4], moves: DISC.sway, start: 0.15 });
  scene.put(mouse(brown, { scarf: red, tail: 0 }), [G.x - 0.13, 0.65, FRONT + 0.12], { yaw: 0.35, size: 1.02 });

  // An orange book leans on it, and makes a slide.
  const LEAN = 0.6;
  const O = { x: -0.33, w: 0.24, h: 1.14 };
  book(O.x, O.w, O.h, violet, { lean: LEAN, bands: [0.12, 0.2, 1.02] });
  const slope = (s: number): Vec3 => [O.x + 0.12 * Math.cos(LEAN) - s * Math.sin(LEAN), 0.12 * Math.sin(LEAN) + s * Math.cos(LEAN), FRONT - 0.12];
  const slider = scene.part({ pivot: slope(0.98), axis: [0, 0, 1] });
  scene.put(leaning(mouse(pale, { scarf: blue }), [0, 0, 1], -0.42), slope(0.98), { yaw: 0.9, size: 1, part: slider });

  // ── a large picture book on its stand, and story time in front of it ──
  const P: Vec3 = [0.46, 0.2, -0.52];
  const TILT = 0.3;
  const [PW, PH] = [0.62, 0.8];
  /** A point of the open book: `u` from the spine (left below 0), `v` up, `n` out of the page. */
  const onPage = (u: number, v: number, n: number): Vec3 => [P[0] + u, P[1] + v * Math.cos(TILT) + n * Math.sin(TILT), P[2] - v * Math.sin(TILT) + n * Math.cos(TILT)];
  const out: Vec3 = [0, Math.sin(TILT), Math.cos(TILT)];
  scene.put(leaning(new Thing()
    .add(together(box(-0.34, PH / 2, -0.03, 0.335, PH / 2 + 0.03, 0.02, 0.008), box(0.34, PH / 2, -0.03, 0.335, PH / 2 + 0.03, 0.02, 0.008), box(0, PH / 2, -0.045, 0.04, PH / 2 + 0.03, 0.02, 0.01)), { mat: red, tone: 0.92 })
    .add(together(...[-1, 1].map((s) => box(s * 0.32, PH / 2, 0.004, 0.31, PH / 2, 0.022, 0.006))), (x, y): Paint => ({ mat: paper, tone: Math.abs(x) > 0.616 || y < 0.012 || y > PH - 0.012 ? 0.8 : 0.98 }))
    .add(together(box(-0.35, -0.06, 0.02, 0.06, 0.03, 0.09, 0.01), box(0.35, -0.06, 0.02, 0.06, 0.03, 0.09, 0.01), box(0, -0.055, 0.02, 0.5, 0.022, 0.06, 0.01)), { mat: board, tone: 1.1 }), [1, 0, 0], -TILT), P);
  scene.add(together(...[-0.42, 0.42].flatMap((x) => [pole([P[0] + x, 0.16, P[2] + 0.02], [P[0] + x * 1.1, 0, P[2] + 0.22], 0.026), pole([P[0] + x, 0.62, P[2] - 0.24], [P[0] + x, 0, P[2] - 0.5], 0.024)])), { mat: board, tone: 1 });
  const DOT = 0.0186;
  const colour = (c: string, night: boolean): Paint | null => ({ "*": gold, m: gold, r: red, w: night ? pale : cream, b: { mat: board, tone: 0.8 }, "~": { mat: blue, tone: 1.1 }, "-": { mat: blue, tone: 1.5 }, y: gold, k: { mat: dark, tone: 0.9 }, g: green, f: { mat: red, tone: 1.2 } } as Record<string, Paint>)[c] ?? (night ? { mat: blue, tone: 0.5 } : null);
  /** Lays a picture on a page, from its left edge at `from` to the right, or mirrored on the back of the sheet. */
  const picture = (name: keyof typeof PICTURES, place: (u: number, v: number) => Vec3, faces: Vec3, part?: number) => {
    const rows = PICTURES[name];
    const [w, h] = [PW - 0.08, PH - 0.1];
    for (let i = 0; i < w / DOT; i++) for (let j = 0; j < h / DOT; j++) {
      const [u, v] = [(i + 0.5) * (DOT / w), (j + 0.5) * (DOT / h)];
      const c = rows[Math.floor((1 - v) * rows.length)][Math.floor(u * 14)] ?? ".";
      const paint = colour(c, NIGHT.has(name)) ?? { mat: name === "castle" ? pink : name === "dragon" ? paper : violet, tone: name === "castle" ? 1.1 : 1 };
      const { mat, tone = 1 } = typeof paint === "number" ? { mat: paint } : paint;
      scene.disc({ at: place(0.04 + u * w, 0.05 + v * h), faces, r: 0.0136, mat, tone, light: [0.95, 0.75, 0.25, 0], ...(part !== undefined && { moves: DISC.part + part }) });
    }
  };
  const back = unit([-out[0], -out[1], -out[2]]);
  picture("ship", (u, v) => onPage(u - PW, v, 0.034), out);
  picture("cheese", (u, v) => onPage(u, v, 0.034), out);
  const page = scene.part({ pivot: onPage(0, 0, 0.044), axis: unit([0, Math.cos(TILT), -Math.sin(TILT)]) });
  picture("castle", (u, v) => onPage(u, v, 0.052), out, page);
  picture("dragon", (u, v) => onPage(PW - u, v, 0.036), back, page);
  // The rest of the sheet: a pale edge around both pictures.
  for (let i = 0; i <= PW / 0.017; i++) for (let j = 0; j <= PH / 0.017; j++) {
    const [u, v] = [i * 0.017, j * 0.017];
    if (u > 0.045 && u < PW - 0.045 && v > 0.055 && v < PH - 0.055) continue;
    for (const n of [0.05, 0.038]) scene.disc({ at: onPage(u, v, n), faces: n > 0.04 ? out : back, r: 0.013, mat: paper, tone: 0.96, moves: DISC.part + page, light: [0.95, 0.75, 0.25, 0] });
  }
  // The ribbon runs over the edge of the shelf, and somebody swings on it.
  const R = P[0];
  for (let z = P[2] + 0.1; z < 1.02; z += 0.016) for (const x of [-0.022, 0, 0.022]) scene.disc({ at: [R + x + 0.02 * Math.sin(z * 5), 0.012, z], faces: [0, 1, 0.3], r: 0.0135, mat: red, tone: 0.95 });
  const ribbon = scene.part({ pivot: [R, -0.02, 1.04], axis: [0, 0, 1], swing: 0.1, beats: 5 });
  for (let y = 0; y < 0.74; y += 0.016) for (const x of [-0.022, 0, 0.022]) scene.disc({ at: [R + x, -y, 1.045], faces: [0, 0, 1], r: 0.0135, mat: red, tone: 1.05, moves: DISC.part + ribbon });
  scene.put(mouse(tin, { scarf: gold }), [R + 0.015, -0.84, 1.06], { yaw: 0.2, size: 1.2, part: ribbon });

  scene.put(new Thing().add(cylinder(0, 0.08, 0, 0.1, 0.012, 0.004), { mat: board, tone: 1.3 }).add(cylinder(0, 0.008, 0, 0.1, 0.012, 0.004), { mat: board, tone: 1.3 }).add(cylinder(0, 0.044, 0, 0.075, 0.03), (_x, y): Paint => ({ mat: teal, tone: fract(y / 0.014) < 0.4 ? 0.74 : 1 })), [-0.05, 0, 0.04]);
  scene.put(mouse(pale, { scarf: violet }).add(together(ring(-0.03, 0.252, 0.082, 0.021, 0.004), ring(0.03, 0.252, 0.082, 0.021, 0.004)), gold), [-0.08, 0.09, 0.02], { yaw: 0.75, size: 1.15 });
  for (const [x, z, yaw, coat, scarf] of [[0.2, 0.2, 2.9, brown, red], [0.42, 0.14, 3.3, tin, gold], [0.64, 0.22, 3.6, brown, blue], [0.82, 0.12, 3.7, pale, teal]] as const) scene.put(mouse(coat, { scarf }), [x, 0, z], { yaw, size: 0.76 });

  // ── an ink bottle that fell over, and what can be caught in it ──
  const I: Vec3 = [1.4, 0, 0.0];
  const puddle = (x: number, z: number) => flat((x - I[0]) / 0.4, (z - I[2]) / 0.27) - 1 - 0.13 * Math.sin(Math.atan2(z - I[2], x - I[0]) * 5 + 1);
  scene.add(shape((x, y, z) => Math.max(puddle(x, z) * 0.24, Math.abs(y - 0.004) - 0.011), [I[0], 0, I[2]], 0.5), ink);
  scene.put(leaning(new Thing().add(melted(0.03, box(0, 0.15, 0, 0.17, 0.15, 0.14, 0.03), cylinder(0, 0.33, 0, 0.07, 0.05, 0.01)), (x, y, z): Paint => (y > 0.33 ? { mat: tin, tone: 1.2 } : z > 0.1 && y > 0.07 && y < 0.24 && Math.abs(x) < 0.125 ? (Math.abs(x) < 0.1 && Math.abs(y - 0.155) < 0.06 && fract(y / 0.036) < 0.4 ? { mat: ink, tone: 1 } : paper) : { mat: ink, tone: 1.9 + 2 * Math.max(0, x) })), [0, 0, 1], Math.PI / 2 - 0.1), [I[0] + 0.8, 0.19, I[2] - 0.2], { yaw: 0.12 });
  const F: Vec3 = [I[0] - 0.42, 0, I[2] + 0.1];
  scene.put(mouse(brown, { cap: teal, tail: -1 }), F, { yaw: 1.1, size: 1.12 });
  const rod = scene.part({ pivot: [F[0] + 0.08, 0.15, F[2] + 0.06], axis: [0, 0, 1], swing: 0.03, beats: 4, shown: [0, 0.34, 0] });
  const TIP: Vec3 = [F[0] + 0.52, 0.56, F[2] - 0.04];
  // The rod is a quill, the hook a paper clip.
  for (let k = 0; k <= 34; k++) {
    const u = k / 34;
    const at: Vec3 = [F[0] + 0.06 + (TIP[0] - F[0] - 0.06) * u, 0.14 + (TIP[1] - 0.14) * (u ** 0.8), F[2] + 0.07 + (TIP[2] - F[2] - 0.07) * u];
    scene.disc({ at, faces: [0, 0, 1], r: 0.0115, mat: pale, moves: DISC.part + rod });
    if (u > 0.28 && u < 0.93) for (const s of [-1, 1]) for (const d of [1, 2]) scene.disc({ at: [at[0] - s * d * 0.013, at[1] + s * d * 0.016, at[2]], faces: [0, 0, 1], r: 0.0125, mat: k % 5 === 0 ? tin : pale, tone: 0.95, moves: DISC.part + rod });
  }
  for (let y = 0.02; y < TIP[1]; y += 0.017) scene.disc({ at: [TIP[0], y, TIP[2]], faces: [0, 0, 1], r: 0.0065, mat: plain, moves: DISC.part + rod });
  const A5 = ["..###..", ".##.##.", ".##.##.", ".#####.", "##...##", "##...##", "##...##"];
  A5.forEach((row, j) => [...row].forEach((c, i) => { if (c === "#") for (const dx of [-0.25, 0.25]) for (const dy of [-0.25, 0.25]) scene.disc({ at: [TIP[0] + (i - 3 + dx) * 0.034, -0.05 - (j + dy) * 0.034, TIP[2] + 0.004], faces: [0, 0, 1], r: 0.0155, mat: red, moves: DISC.part + rod, light: [1, 0.9, 0, 0] }); }));
  const plop = scene.burst({ at: [TIP[0], 0.03, TIP[2]], count: 40, mat: ink, r: 0.022, speed: 0.62, gravity: 1.2, seconds: 1.1, spread: 0.6, wide: 0.06 });

  // ── three books on their sides: an apple with a lodger, and a café on a reel of thread ──
  const Q = { x: 2.42, z: -0.72 };
  const pile: [number, number, number, number, boolean][] = [[0, 0.17, 1.14, teal, false], [0.17, 0.2, 1.02, violet, true], [0.37, 0.15, 1.1, amber, false]];
  for (const [y0, h, w, mat, pages] of pile) scene.add(
    shape((x, y, z) => Math.max(Math.max(Math.abs(x - Q.x) - w / 2, Math.abs(y - y0 - h / 2) - h / 2 + 0.003, Math.abs(z - Q.z) - 0.4), pages ? -Math.max(Math.abs(y - y0 - h / 2) - h / 2 + 0.03, Math.abs(x - Q.x) - w / 2 + 0.03, Q.z + 0.33 - z) : -9), [Q.x, y0 + h / 2, Q.z], 0.75),
    (x, y, z, _nx, up): Paint => {
      const v = (y - y0) / h;
      if (pages && z > Q.z + 0.3 && v > 0.14 && v < 0.86) return { mat: paper, tone: fract(y / 0.03) < 0.4 ? 0.74 : 0.98 };
      if (!pages && up < 0.5 && (Math.abs(Math.abs(x - Q.x) - w * 0.36) < 0.016 || Math.abs(Math.abs(x - Q.x) - w * 0.41) < 0.009)) return gold;
      return { mat, tone: 1 + 0.05 * noise(x * 6, y * 6, z * 6) };
    }
  );
  const T = 0.52;
  const apple: Vec3 = [Q.x - 0.3, T + 0.19, Q.z + 0.12];
  scene.add(shape((x, y, z) => { const [X, Y, Z] = [x - apple[0], y - apple[1], z - apple[2]]; const r = flat(X, Z); return Math.max(flat(r - 0.045, Y * 1.02 - 0.03 * clamp(1 - r / 0.12, 0, 1)) - 0.165 - 0.012 * Y / 0.2, -(Math.hypot(X, Y - 0.17, Z - 0.05) - 0.07)) * 0.85; }, apple, 0.26), (x, y, z): Paint => (Math.hypot(x - apple[0], y - apple[1] - 0.17, z - apple[2] - 0.05) < 0.08 ? { mat: cream, tone: 0.7 } : { mat: red, tone: noise(x * 9, y * 4, z * 9) > 0.3 ? 1.24 : 1 }));
  scene.add(pole([apple[0] + 0.02, apple[1] + 0.1, apple[2] - 0.07], [apple[0] + 0.06, apple[1] + 0.25, apple[2] - 0.07], 0.012), { mat: dark, tone: 1.4 });
  scene.add(tipped(ellipsoid(apple[0] + 0.13, apple[1] + 0.21, apple[2] - 0.07, 0.072, 0.012, 0.036), [apple[0] + 0.06, apple[1] + 0.2, apple[2] - 0.07], [0, 0, 1], 0.3), green);
  const worm = scene.part({ pivot: apple, axis: [0, 0, 1], shown: [0, 0.27, 0] });
  const WORM = Array.from({ length: 6 }, (_, i): Vec3 => [apple[0] + 0.012 * Math.sin(i * 1.4), apple[1] + 0.03 - 0.058 * i, apple[2] + 0.05]);
  scene.put(new Thing()
    .add(together(...WORM.slice(1).map((p, i) => capsule(WORM[i], p, 0.036))), (_x, y): Paint => ({ mat: green, tone: fract(y / 0.045) < 0.3 ? 0.8 : 1.16 }))
    .add(sphere(WORM[0][0], WORM[0][1] + 0.02, WORM[0][2] + 0.01, 0.052), { mat: green, tone: 1.16 }), [0, 0, 0], { part: worm });
  for (const s of [-1, 1]) for (let k = 0; k < 13; k++) scene.disc({ at: [WORM[0][0] + s * 0.027 + 0.021 * Math.cos(k / 2), WORM[0][1] + 0.028 + 0.021 * Math.sin(k / 2), WORM[0][2] + 0.066], faces: [0, 0, 1], r: k === 12 ? 0.0115 : 0.0075, mat: black, moves: DISC.part + worm, light: [1, 1, 0, 0] });

  const K: Vec3 = [Q.x + 0.26, T, Q.z + 0.1];
  scene.put(new Thing()
    .add(together(cylinder(0, 0.012, 0, 0.13, 0.013, 0.004), cylinder(0, 0.175, 0, 0.13, 0.013, 0.004)), { mat: board, tone: 1.3 })
    .add(cylinder(0, 0.093, 0, 0.09, 0.07), (_x, y): Paint => ({ mat: red, tone: fract(y / 0.016) < 0.4 ? 0.74 : 1 }))
    .add(together(...[-1, 1].map((s) => cone(s * 0.055, 0.215, 0.03, 0.026, 0.034, 0.026))), gold)
    .add(pole([0, 0.18, -0.02], [0, 0.5, -0.02], 0.009), plain)
    .add(cone(0, 0.5, -0.02, 0.2, 0.015, 0.06), (x, _y, z): Paint => ({ mat: fract((Math.atan2(x, z + 0.02) / Math.PI) * 4) < 0.5 ? pale : blue, tone: 1 })), K);
  scene.put(mouse(brown, { scarf: green, tail: 0 }), [K[0] - 0.2, T, K[2] + 0.02], { yaw: 1.0, size: 0.95 });
  scene.put(mouse(pale, { scarf: red, tail: 0 }), [K[0] + 0.19, T, K[2] + 0.03], { yaw: -0.9, size: 0.95 });
  // A ladder of matches.
  scene.add(together(...[-0.06, 0.06].map((x) => pole([Q.x + 0.4 + x, 0, Q.z + 0.6], [Q.x + 0.4 + x, 0.56, Q.z + 0.41], 0.011)), ...[0.08, 0.18, 0.28, 0.38, 0.48].map((y) => pole([Q.x + 0.34, y, Q.z + 0.6 - y * 0.34], [Q.x + 0.46, y, Q.z + 0.6 - y * 0.34], 0.009))), { mat: board, tone: 1.35 });

  // The violet book at the end looks at the stars.
  const V = { x: 3.28, w: 0.54, h: 1.3 };
  book(V.x, V.w, V.h, teal, { bands: [1.22, 0.1, 0.64] });
  for (const [x, y] of [[-0.13, 0.34], [0.13, 0.34], [0, 0.92]]) pane(V.x + x, y, y > 0.9 ? 0.2 : 0.13, 0.2, { arch: true });
  scene.put(mouse(tin, { scarf: red, tail: 0 }), [V.x + 0.14, V.h - 0.01, -0.62], { yaw: -0.9, size: 1 });
  scene.put(new Thing().add(pole([0.12, -0.03, 0], [-0.2, 0.13, 0.02], 0.032, 0.056), (x): Paint => (Math.abs(x + 0.17) < 0.03 || Math.abs(x) < 0.018 || x > 0.08 ? gold : { mat: red, tone: 1 })).add(together(pole([-0.03, 0.02, 0], [-0.09, -0.2, 0.05], 0.009), pole([-0.03, 0.02, 0], [0.03, -0.2, 0.05], 0.009)), { mat: dark, tone: 1.4 }), [V.x - 0.06, V.h + 0.19, -0.6]);

  // Plain books go on to both sides, for wide screens.
  for (const [x, w, h, mat] of [[-3.46, 0.2, 1.12, amber], [-3.7, 0.24, 1.28, teal], [-3.98, 0.28, 0.98, violet], [-4.24, 0.2, 1.2, red], [3.7, 0.26, 1.06, red], [3.98, 0.24, 1.24, blue], [4.23, 0.2, 0.94, amber], [4.5, 0.28, 1.14, violet]] as const) book(x, w, h, mat);
  for (const [x, s] of [[-4.45, 1], [4.75, -1]]) scene.add(together(box(x, 0.2, -0.86, 0.02, 0.2, 0.3, 0.006), box(x + s * 0.0 - s * 0.14, 0.014, -0.86, 0.15, 0.014, 0.3, 0.005)), { mat: dark, tone: 1.4 });

  // ── washing on a line from the green book to the last ──
  const [L0, L1]: [Vec3, Vec3] = [[G.x + 0.3, 1.12, BACK + 0.24], [V.x - 0.28, 1.2, BACK + 0.24]];
  const rope = (u: number): Vec3 => [L0[0] + (L1[0] - L0[0]) * u, L0[1] + (L1[1] - L0[1]) * u - 0.62 * u * (1 - u) * 4 * 0.28, L0[2]];
  for (let u = 0; u <= 1; u += 0.0036) scene.disc({ at: rope(u), faces: [0, 0, 1], r: 0.0085, mat: plain, moves: DISC.sway, start: 0.6 * u * (1 - u) });
  const CLOTHES = { shirt: ["11.11", "11111", ".111.", ".111.", ".111."], trousers: ["1111", "1111", "1..1", "1..1", "1..1", "1..1"], sock: ["11.", "11.", "11.", "111", "111"], towel: ["11111", "22222", "11111", "22222", "11111", "22222"], dress: [".111.", "11111", ".111.", ".111.", "11111", "11111"] } as const;
  for (const [u, kind, mat, other] of [[0.09, "shirt", blue, blue], [0.16, "sock", red, red], [0.2, "sock", red, red], [0.52, "dress", pink, pink], [0.59, "towel", pale, teal], [0.66, "shirt", gold, gold], [0.93, "trousers", blue, blue]] as const) {
    const rows: readonly string[] = CLOTHES[kind];
    const [x, y, z] = rope(u);
    rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") for (const [dx, dy] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) scene.disc({ at: [x + (i - (row.length - 1) / 2 + dx) * 0.034, y - 0.012 - (j + 0.5 + dy) * 0.034, z + 0.012], faces: [0.1, 0, 1], r: 0.0142, mat: c === "2" ? other : mat, tone: 1.02 - 0.03 * j, moves: DISC.sway, start: 0.12 + 0.04 * j, light: [0.9, 0.7, 0.2, 0] }); }));
  }

  // ── under the shelf: a glass to read with, and the keys to the town ──
  scene.put(new Thing().add(tipped(ring(0, -0.4, 0, 0.19, 0.022), [0, -0.4, 0], [1, 0, 0], Math.PI / 2), gold).add(pole([0, -0.2, 0], [0, 0.02, 0], 0.026, 0.022), { mat: board, tone: 1.2 }), [-2.1, -0.3, 0.92]);
  for (const [r, from, to, tone] of [[0.15, 1.9, 3.1, 1.6], [0.12, 2.1, 2.7, 1.6], [0.15, 5.2, 5.9, 1.2]]) for (let a = from; a < to; a += 0.085) scene.disc({ at: [-2.1 + r * Math.cos(a), -0.7 + r * Math.sin(a), 0.93], faces: [0, 0, 1], r: 0.0125, mat: pale, tone, light: [0.8, 0.6, 0, 0] });
  scene.put(new Thing().add(tipped(ring(0, -0.1, 0, 0.075, 0.012), [0, -0.1, 0], [1, 0, 0], Math.PI / 2), tin), [2.1, -0.22, 0.95]);
  for (const [s, mat, long] of [[-0.35, gold, 0.34], [0.12, tin, 0.42], [0.5, amber, 0.3]] as const) scene.put(leaning(new Thing()
    .add(tipped(ring(0, -0.06, 0, 0.05, 0.016), [0, -0.06, 0], [1, 0, 0], Math.PI / 2), mat)
    .add(together(pole([0, -0.11, 0], [0, -long, 0], 0.017), box(0.036, -long + 0.03, 0, 0.032, 0.014, 0.012, 0.003), box(0.03, -long + 0.085, 0, 0.026, 0.014, 0.012, 0.003)), mat), [0, 0, 1], s), [2.1 + s * 0.06, -0.38, 0.95 + s * 0.05]);

  // ── what can be touched ──
  const across = line.catGone(3.4) - line.mouseAt(-3.4);
  scene.spot("Knock at the blue book", [A.x - 0.12, 0.2, FRONT + 0.05], 0.24, act.swing(door, 0.3, { turn: 0.05 }), act.go(door, 4.6, { turn: -1.9, after: 0.3 }), act.go(lodger, 3.6, { move: [0.04, 0, 0.42], after: 0.75 }), act.hop(lodger, 0.5, 0.07, { after: 2.1 }));
  scene.spot("Buy a slice of cheese", [S.x, 0.34, FRONT + 0.05], 0.3, act.hop(seller, 0.6, 0.04), act.burst(slice, 0.2));
  scene.spot("Strike the clock on the book", DIAL, 0.24, act.burst(strike), act.spin(hands[1], 1.8, -2), act.spin(hands[0], 1.8, -1));
  scene.spot("Slide down the leaning book", slope(0.75), 0.3, act.go(slider, 3.2, { move: [slope(0.26)[0] - slope(0.98)[0], slope(0.26)[1] - slope(0.98)[1], 0.06] }), act.hop(slider, 0.5, 0.05, { after: 1.4 }));
  scene.spot("Turn the page forward or back", onPage(0.2, 0.42, 0.05), 0.46, act.flip(page, 1.5, { turn: -Math.PI }));
  scene.spot("Fish a letter from the ink", [TIP[0], 0.2, TIP[2]], 0.34, act.burst(plop, 0.4), act.go(rod, 4, { turn: 0.2, move: [0, 0.34, 0] }), act.swing(rod, 2, { turn: 0.08, after: 1.4 }));
  scene.spot("Call the bookworm from the apple", apple, 0.26, act.go(worm, 4.2, { move: [0, 0.27, 0] }), act.swing(worm, 2, { turn: 0.3, after: 1.4 }));
  scene.spot("Swing on the red ribbon", [R, -0.6, 1.05], 0.32, act.swing(ribbon, 4, { turn: 0.8 }));
  scene.spot("Switch the lights in the books", [A.x, 0.9, FRONT + 0.05], 0.42, act.lamps(1));
  line.calls([act.dim(1, across, line.mouseAt(-3.4)), act.swing(ribbon, 3, { turn: 0.4, after: line.catAt(R) })], [act.hop(slider, 0.6, 0.06, { after: line.planeAt(-0.9) })]);
  return scene;
}
