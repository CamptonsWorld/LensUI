import { lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { crease, craneOf, Folded, foldedLand, paperOf, paperPine, pleats, PRINTS, rosette, type Sheet } from "../paper";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { clamp, cylinder, facets, mix, noise, shape, unit, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

const TAU = Math.PI * 2;
/** The land: half its width and depth, and how thick the stack of paper is that it is folded from. */
const [W, D, DEEP] = [2.8, 1.44, 0.5];
/** Where the river runs, from back to front. */
const river = (z: number) => 0.1 * Math.sin(z * 2.1) + 0.08 * z;

/** How high the land is at the back, where the net of folds crosses: the first row is the furthest away. */
const RIDGES = [
  [0.2, 0.5, 0.75, 0.6, 0.65, 0.35, 0.25, 0.3, 0.6, 0.5, 0.45, 0.3, 0.1],
  [0.25, 0.8, 1.2, 0.75, 1.2, 0.4, 0.1, 0.45, 1.34, 0.65, 0.9, 0.35, 0.08],
  [0.12, 0.45, 1.62, 0.5, 0.45, 0.1, -0.02, 0.15, 0.5, 0.3, 0.35, 0.12, 0.04],
  [0.04, 0.1, 0.24, 0.08, 0.06, 0, -0.02, 0, 0.08, 0.05, 0.05, 0.03, 0.02],
];

export function foldedPaper(): Scene {
  const scene = new Scene("folded-paper", "Folded paper", {
    rock: "#7480BE", grass: "#86C06A", wall: "#F4E3C6", roof: "#DE4B3E", wood: "#EE8A3A", water: "#58AEE6",
    light: "#FFD257", pine: "#2F9478", cloth: "#D9568F", bloom: "#FBB4C6", metal: "#B3A3DE", snow: "#FBF8F2",
  });
  scene.about = "All of this is folded from paper. A plane flies to your pointer, and clicks fold a red square into a crane.";
  scene.words = "origami washi kirigami crane fox frog dragon boat plane fortune teller cootie catcher pinwheel lantern mountains river waterfall sun clouds craft japan square creases low poly";
  scene.view = { yaw: 0.3, pitch: 0.36, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.key = [-0.55, 0.62, 0.56];
  scene.lampColour = "#FFE0A8";
  scene.sky = skyLike("pack-lilac-dawn", { stops: ["#F3C9B8", "#F8DCC0", "#FBEBCF", "#F6D3CB", "#E6C3D8"], loop: 40 });
  const kit = new Kit(scene, 2024);

  const paper = (name: string, surface: Parameters<typeof paperOf>[2]["surface"], gain = 1, glow = 0.12) => paperOf(kit, name, { surface, gain, glow });
  const [violet, green, cream, red, orange, blue] = [paper("violet", "rock", 1.25), paper("green", "grass", 1.05), paper("cream", "wall", 1.05, 0.5), paper("red", "roof", 1.2), paper("orange", "wood", 1.3), paper("blue", "water")];
  const [yellow, teal, pink, blossom, lilac, white] = [paper("yellow", "light", 0.86, 0.2), paper("teal", "pine", 1.4), paper("pink", "cloth", 1.1), paper("blossom", "bloom"), paper("lilac", "metal", 1.2), paper("white", "snow", 1.05, 0.62)];
  const [lime, sunny, amber, cloud, fold] = [paper("lime", "grass", 1.3, 0.38), paper("sunny", "light", 0.95, 0.82), paper("amber", "wood", 1.4, 0.78), paper("cloud", "snow", 1.1, 0.9), paper("fold", "metal", 1.3, 0.62)];
  const crimson = paper("crimson", "roof", 0.8, 0.3);
  const black = kit.mat("black");
  const window = kit.mat("window", { surface: "light", gain: 0.8, glow: 0.62, group: 0, grain: 0 });
  /** A sheet of one colour with a lighter fold; white paper folds darker. */
  const sheet = (front: number, o: Partial<Sheet> = {}): Sheet => ({ front, crease: { mat: front, tone: front === white || front === cream ? 0.84 : 1.4 }, ...o });

  // ── the land: a net of folds on a stack of coloured paper ─────────────────────────────────
  const at = { x: [-W, -2.25, -1.75, -1.3, -0.85, -0.4, 0.05, 0.5, 0.95, 1.4, 1.85, 2.3, W], z: [-D, -1.1, -0.75, -0.4, -0.02, 0.4, 0.88, D] };
  const land = foldedLand(at, (x, z, i, j) => (j < RIDGES.length ? RIDGES[j][i] : Math.abs(x - river(z)) < 0.52 ? 0 : 0.045 + 0.05 * noise(x * 3, 1, z * 3)), { loose: 0.11, keep: (x, z) => z < -0.3 || Math.abs(x - river(z)) < 0.5, seed: 9 });
  // The stack under it, sheet by sheet, and how thick each one is.
  const stack = [pink, blue, sunny, red, cream];
  const THICK = 0.1;
  /** From here up the mountains show the white back of their paper. */
  const snowline = (x: number, z: number) => 0.98 + (land.piece(x, z) % 2 ? 0.07 : -0.05);
  const colourOf = land.triangles.map(({ corners }, k) => {
    const high = (corners[0][1] + corners[1][1] + corners[2][1]) / 3;
    const pick = shadeOf(k, 3);
    if (high > 0.17) return pick < 0.5 ? violet : pick < 0.8 ? lilac : blue;
    return pick < 0.5 ? green : pick < 0.75 ? lime : teal;
  });
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z) - D, land.above(x, y, z), -DEEP - y), [0, 0.45, 0], 3.4),
    (x, y, z, _nx, ny) => {
      if (ny < -0.5) return null;
      if (Math.max(Math.abs(x) - W, Math.abs(z) - D) > -0.012 && y < land.height(x, z) - 0.02) return stack[clamp(Math.floor((y + DEEP) / THICK), 0, stack.length - 1)];
      return y > snowline(x, z) ? white : colourOf[land.piece(x, z)];
    }
  );
  const lines = new Thing();
  for (const { from, to, pieces, faces } of land.folds) crease(lines, from, to, faces, { mat: colourOf[pieces[from[1] > to[1] ? 0 : 1]], tone: 1.45 }, 0.0105);
  for (let i = 1; i < stack.length; i++) {
    const y = i * THICK - DEEP;
    for (const [from, to, faces] of [[[-W, y, D], [W, y, D], [0, 0, 1]], [[W, y, D], [W, y, -D], [1, 0, 0]], [[-W, y, D], [-W, y, -D], [-1, 0, 0]]] as [Vec3, Vec3, Vec3][]) crease(lines, from, to, faces, { mat: violet, tone: 0.5 }, 0.0098);
  }
  // Some sheets are printed: dots on the meadow, lines along the mountains.
  land.triangles.forEach(({ corners: [a, b, c], faces }, k) => {
    const which = shadeOf(k, 8);
    const light = { from: [0, 1, 2].map((i) => (a[i] + b[i] + c[i]) / 3) as Vec3 };
    const paint = { mat: white, tone: 0.9 };
    if (a[1] + b[1] + c[1] < 0.5 && which < 0.55) {
      for (let i = 0; i < 90; i++) {
        const [p, q] = [((i % 10) + 0.5 + 0.5 * (Math.floor(i / 10) % 2)) / 10, (Math.floor(i / 10) + 0.5) / 9];
        if (p + q > 0.9 || p < 0.08 || q < 0.08) continue;
        const spot = [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * p + (c[n] - a[n]) * q + faces[n] * 0.008) as Vec3;
        if (i % 2 === 0) lines.disc({ at: spot, faces, r: 0.0165, ...paint, light });
      }
    } else if (a[1] + b[1] + c[1] > 1 && which < 0.5) {
      const [low, high] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])];
      for (let y = Math.ceil(low / 0.085) * 0.085; y < high; y += 0.085) {
        const cuts = ([[a, b], [b, c], [c, a]] as [Vec3, Vec3][]).filter(([p, q]) => (p[1] - y) * (q[1] - y) < 0).map(([p, q]) => p.map((v, n) => mix(v, q[n], (y - p[1]) / (q[1] - p[1]))) as Vec3);
        if (cuts.length !== 2) continue;
        const [p, q] = cuts;
        if (y > snowline((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) - 0.05) continue;
        const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
        for (let s = 0.045; s < long - 0.045; s += 0.0143) lines.disc({ at: p.map((v, n) => mix(v, q[n], s / long) + faces[n] * 0.008) as Vec3, faces, r: 0.0098, ...paint, light });
      }
    }
  });
  scene.put(lines);
  const ground = land.height;

  // ── the river: one long strip, folded to and fro, that hangs over the edge ─────────────────
  const water: [Sheet, Sheet] = [sheet(blue, { crease: { mat: white, tone: 0.95 } }), sheet(blue, { front: { mat: blue, tone: 0.72 }, crease: { mat: white, tone: 0.95 } })];
  const START = -0.95;
  const bank = 0.27;
  scene.put(pleats(28, (u) => { const z = mix(START, D + 0.03, u); const x = river(z); return [[x - bank, 0, z], [x + bank, 0, z]]; }, water, (u, up) => [0, ground(river(mix(START, D, u)), mix(START, D, u)) + (up ? 0.062 : 0.022), 0], [0, 9, 1]).thing({ shadow: false }));
  const edge = river(D);
  scene.put(pleats(11, (u) => { const y = mix(0.03, -0.72, u); return [[edge - bank, y, D + 0.03], [edge + bank, y, D + 0.03]]; }, water, (_u, up) => [0, 0, up ? 0.075 : 0.02], [edge, 0, 9]).thing({ shadow: false }));
  // The strip is bent over the edge.
  scene.put(new Folded([edge, -1, 0]).side(water[0], [[edge - bank, 0.05, D - 0.03], [edge + bank, 0.05, D - 0.03], [edge + bank, 0.03, D + 0.06], [edge - bank, 0.03, D + 0.06]]).thing({ shadow: false }));

  // ── a boat folded from yesterday's newspaper ──────────────────────────────────────────────
  const print = (a: number, b: number): Paint | null => (Math.abs(b / 0.042 - Math.round(b / 0.042)) < 0.17 && noise(Math.round(b / 0.042) * 3.7, a * 14, 3) > -0.35 ? { mat: violet, tone: 0.62 } : null);
  const news = sheet(white, { print });
  const boat = new Folded([0, 0.1, 0]);
  const [bow, keel, rim]: Vec3[] = [[0, 0.23, 0.36], [0, 0, 0.15], [0.12, 0.15, 0.1]];
  const back = ([x, y, z]: Vec3): Vec3 => [x, y, -z];
  boat.both(news, [bow, keel, rim]).both(news, [back(bow), back(keel), back(rim)]).both(news, [keel, back(keel), back(rim), rim]);
  boat.both(news, [[0.075, 0.08, 0.17], [0.075, 0.08, -0.17], [0, 0.46, 0]]).both(sheet(white), [[0.075, 0.08, 0.17], [0, 0.08, 0.19], [0, 0.46, 0]]);
  const moored: Vec3 = [river(-0.12), 0.05, -0.12];
  const sails = scene.part({ pivot: [moored[0], 0.05, moored[2]], axis: [0, 0, 1], swing: 0.07, beats: 6 });
  scene.put(boat.thing(), moored, { part: sails, yaw: 1.25, size: 1.3 });

  // ── a fox, whose head turns to the pointer ────────────────────────────────────────────────
  const FOX: Vec3 = [-1.62, ground(-1.62, 0.62), 0.62];
  const coat = sheet(orange);
  const deep = sheet(orange, { front: { mat: orange, tone: 0.78 } });
  const pale = sheet(white);
  const fox = new Folded([0, 0.18, 0]);
  fox.side(pale, [[-0.1, 0, 0.17], [0.1, 0, 0.17], [0, 0.42, 0.1]]).both(coat, [[0.1, 0, 0.17], [0.21, 0, -0.12], [0, 0.42, 0.1]]).both(deep, [[0.21, 0, -0.12], [0, 0.44, -0.04], [0, 0.42, 0.1]]);
  fox.side(sheet(orange, { back: orange }), [[0.12, 0.02, -0.14], [0.45, 0.07, -0.06], [0.4, 0.4, -0.05]], [0.3, 0.2, 9]).side(sheet(white, { back: white }), [[0.45, 0.07, -0.06], [0.56, 0.56, 0], [0.4, 0.4, -0.05]], [0.3, 0.2, 9]);
  const yaw = 0.42;
  scene.put(fox.thing(), FOX, { yaw });
  const face = new Folded([0, 0.55, 0.06]);
  const [nose, brow, cheek, side, chin, nape]: Vec3[] = [[0, 0.41, 0.33], [0, 0.66, 0.15], [0.23, 0.55, 0.09], [0.12, 0.555, 0.18], [0, 0.4, 0.12], [0, 0.6, -0.08]];
  face.both(coat, [brow, nose, side]).both(pale, [nose, cheek, side]).both(sheet(white, { front: { mat: white, tone: 0.86 } }), [nose, chin, cheek]).both(coat, [brow, side, [0.2, 0.62, 0.08]]).both(coat, [side, cheek, [0.2, 0.62, 0.08]]);
  face.both(coat, [[0.05, 0.655, 0.13], [0.2, 0.86, 0.05], [0.21, 0.61, 0.08]], [0.1, 0.8, 9]).both(sheet(pink), [[0.095, 0.66, 0.122], [0.186, 0.78, 0.082], [0.18, 0.632, 0.1]], [0.1, 0.8, 9]).both(deep, [[0.05, 0.655, 0.13], [0.2, 0.86, 0.05], nape], [0, 0.9, -9]).both(deep, [[0.2, 0.86, 0.05], [0.21, 0.61, 0.08], nape], [9, 0.6, -5]);
  face.both(coat, [brow, [0.05, 0.655, 0.13], nape]).both(deep, [cheek, chin, nape]).both(sheet(black), [[0, 0.405, 0.342], [0.035, 0.44, 0.313], [0, 0.452, 0.312]]);
  const head = face.thing();
  for (const x of [-1, 1]) for (const [dx, dy] of [[0, 0], [0.0135, 0.004], [0, 0.0135], [0.0135, 0.0175], [0.027, 0.012]]) head.disc({ at: [x * (0.066 + dx), 0.53 + dy, 0.245 - dx * 0.55], faces: unit([x * 0.45, 0.35, 0.82]), r: 0.0105, mat: black });
  const looks = scene.part({ pivot: [FOX[0], FOX[1] + 0.44, FOX[2]], watch: { front: [Math.sin(yaw), 0, Math.cos(yaw)], most: 0.85 } });
  scene.put(head, FOX, { yaw, part: looks });

  // ── a frog that jumps the river ───────────────────────────────────────────────────────────
  const FROG: Vec3 = [-0.7, ground(-0.7, 0.98) + 0.012, 0.98];
  const skin = sheet(sunny, { back: sunny });
  const shade = sheet(sunny, { front: { mat: sunny, tone: 0.5 }, back: sunny });
  const frog = new Folded([0, 0.06, 0]);
  const [snout, shoulder, rump, spine]: Vec3[] = [[0, 0.19, 0.24], [0.17, 0.12, 0.08], [0.13, 0.05, -0.22], [0, 0.27, -0.02]];
  frog.both(skin, [snout, shoulder, spine]).both(shade, [shoulder, rump, spine]).side(skin, [rump, [-rump[0], rump[1], rump[2]], spine]).both(sheet(cream), [snout, shoulder, [0, 0.02, 0.13]]);
  frog.both(shade, [[0.09, 0.13, 0.14], [0.17, 0.0, 0.27], shoulder], [0.2, 0.4, 9]).both(skin, [[0.17, 0.0, 0.27], [0.1, 0.006, 0.31], [0.24, 0.006, 0.31]], [0.2, 9, 3]);
  frog.both(skin, [rump, [0.33, 0.2, -0.04], [0.26, 0.0, -0.26]], [0.6, 3, 9]).both(shade, [[0.33, 0.2, -0.04], [0.38, 0.006, 0.1], [0.24, 0.03, -0.1]], [0.4, 3, 9]);
  frog.both(skin, [[0.03, 0.225, 0.13], [0.15, 0.19, 0.08], [0.1, 0.33, 0.06]], [0.1, 0.4, 9]).both(sheet(cloud), [[0.055, 0.236, 0.129], [0.127, 0.215, 0.099], [0.1, 0.3, 0.078]], [0.1, 0.4, 9]);
  const croak = frog.thing();
  for (const x of [-1, 1]) croak.disc({ at: [x * 0.096, 0.25, 0.118], faces: unit([x * 0.2, 0.3, 0.9]), r: 0.018, mat: black });
  const hops = scene.part({ pivot: FROG });
  scene.put(croak, FROG, { yaw: 0.45, part: hops, size: 1.15 });

  // ── the red square that becomes a crane, one fold at a time ───────────────────────────────
  const SQUARE: Vec3 = [1.0, ground(1.0, 0.84) + 0.03, 0.84];
  const washi = sheet(crimson, { print: PRINTS.dots(white, 0.1, 0.017), back: cloud, crease: { mat: blossom, tone: 1 } });
  const flat = (r: number, up: number): Vec3[] => [[0, 0, r], [r, up / 2, 0], [0, up, -r], [-r, up / 2, 0]];
  const steps = [
    (f: Folded) => { const c = flat(0.44, 0.2); const mid: Vec3 = [0, 0.12, 0]; return c.reduce((all, p, i) => all.side(washi, [p, c[(i + 1) % 4], mid], [0, 9, 5]), f); },
    (f: Folded) => f.side(washi, [[-0.45, 0, 0.12], [0, 0, 0.16], [0, 0.42, -0.04]], [0, 5, 9]).side(washi, [[0, 0, 0.16], [0.45, 0, 0.12], [0, 0.42, -0.04]], [0, 5, 9]).side(sheet(white), [[-0.45, 0, 0.12], [0.45, 0, 0.12], [0, 0.4, -0.12]], [0, 0, -9]),
    (f: Folded) => f.both(washi, [[0, 0, 0.12], [0.235, 0.235, 0.05], [0, 0.47, -0.04]], [0, 5, 9]).both(washi, [[0, 0, 0.12], [0.25, 0.2, -0.06], [0, 0.45, -0.1]], [0, 5, -9]),
    (f: Folded) => f.both(washi, [[0, 0, 0.1], [0.115, 0.33, 0.05], [0, 0.62, -0.04]], [0, 5, 9]).both(washi, [[0, 0.02, 0.02], [0.2, 0.24, -0.03], [0.09, 0.32, 0.02]], [0, 5, 9]).both(washi, [[0, 0, 0.1], [0.115, 0.33, -0.05], [0, 0.6, -0.08]], [0, 5, -9]),
  ].map((fold) => fold(new Folded()).thing());
  const row = [...steps, craneOf(washi, { mat: white, tone: 0.95 }, white).all].map((stage, i) => {
    const part = scene.part({ pivot: SQUARE });
    scene.put(stage, SQUARE, { part, yaw: i < 4 ? 0.3 : -0.65, size: i < 4 ? 1.05 : 1.25 });
    return part;
  });

  // ── a fortune teller: shut, open one way, open the other ──────────────────────────────────
  const TELLER: Vec3 = [1.86, ground(1.86, 0.7) + 0.01, 0.7];
  const spot = (a: number, b: number): Paint | null => (Math.hypot(a - 0.14, b - 0.1) < 0.036 ? cloud : null);
  const quarters = [sunny, blue, crimson, lime].map((mat) => sheet(mat, { print: spot }));
  const teller = [[0, 0], [0.2, 0], [0, 0.2]].map(([dx, dz]) => {
    const all = new Folded([0, 0.1, 0]);
    ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).forEach(([sx, sz], i) => {
      const tip: Vec3 = [sx * (0.012 + dx), 0.38 - 0.35 * (dx + dz), sz * (0.012 + dz)];
      const corner: Vec3 = [sx * 0.25, 0, sz * 0.25];
      const [mx, mz]: Vec3[] = [[sx * (0.2 + dx * 0.3), 0.03, 0], [0, 0.03, sz * (0.2 + dz * 0.3)]];
      all.side(quarters[i], [corner, mx, tip]).side(quarters[i], [corner, mz, tip]);
      if (dx + dz) all.side(pale, [tip, [0, 0.06, 0], mx], [-sx * 9, 5, -sz * 9]).side(pale, [tip, [0, 0.06, 0], mz], [-sx * 9, 5, -sz * 9]);
    });
    const part = scene.part({ pivot: TELLER });
    scene.put(all.thing(), TELLER, { part, yaw: 0.35, size: 1.35 });
    return part;
  });

  // ── two houses and three lanterns ─────────────────────────────────────────────────────────
  const house = (roof: Sheet): Thing => {
    const [w, d, h, top] = [0.23, 0.19, 0.3, 0.56];
    const home = new Folded([0, 0.2, 0]);
    home.side(sheet(cream), [[-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]]).both(sheet(cream, { front: { mat: cream, tone: 0.85 } }), [[w, 0, d], [w, 0, -d], [w, h, -d], [w, h, d]]).both(sheet(cream, { front: { mat: cream, tone: 0.85 } }), [[w, h, d], [w, h, -d], [w * 0.55, top - 0.03, 0]]);
    const [out, low] = [w + 0.06, h - 0.045];
    home.side(roof, [[-out, low, d + 0.07], [out, low, d + 0.07], [w * 0.62, top, 0], [-w * 0.62, top, 0]]).side(roof, [[-out, low, -d - 0.07], [out, low, -d - 0.07], [w * 0.62, top, 0], [-w * 0.62, top, 0]]).both({ ...roof, print: undefined }, [[out, low, d + 0.07], [out, low, -d - 0.07], [w * 0.62, top, 0]]);
    const thing = home.thing();
    const opening = (x: number, y: number, a: number, b: number, paint: Paint) => { for (let i = -a; i <= a; i++) for (let j = -b; j <= b; j++) thing.disc({ at: [x + i * 0.0145, y + j * 0.0145, d + 0.012], faces: [0, 0, 1], r: 0.0115, ...(typeof paint === "number" ? { mat: paint } : paint), light: "skin" }); };
    opening(-0.115, 0.15, 3, 3, window);
    opening(0.1, 0.105, 3, 6, { mat: red, tone: 0.9 });
    opening(-0.115, 0.15, 0, 3, { mat: cream, tone: 0.8 });
    opening(-0.115, 0.15, 3, 0, { mat: cream, tone: 0.8 });
    return thing.lamp([-0.115, 0.17, d + 0.12], { reach: 0.6, power: 0.8, halo: 0.2 });
  };
  scene.put(house(sheet(red, { print: PRINTS.checks({ mat: red, tone: 0.72 }, 0.06) })), [1.02, ground(1.02, -0.08), -0.08], { yaw: 0.1, size: 1.12 });
  scene.put(house(sheet(blue, { print: PRINTS.dots(white, 0.1, 0.017) })), [1.72, ground(1.72, -0.18), -0.18], { yaw: 0.45, size: 1.02 });
  const lantern = (mat: number) => {
    const [folds, high] = [6, 0.24];
    const profile = Array.from({ length: folds * 2 + 1 }, (_, i): [number, number] => [-high / 2 + (high * i) / (folds * 2), (i % 2 ? 0.105 : 0.08) - (i < 2 || i > folds * 2 - 2 ? 0.02 : 0)]);
    const shines = kit.mat(`lantern ${mat}`, { surface: scene.materials[mat].surface, gain: 1.15, glow: 0.55, group: 0, grain: 0 });
    return new Thing().add(lathe([0, 0, 0], profile), (_x, y) => ({ mat: shines, tone: Math.round(((y + high / 2) / high) * folds * 2) % 2 ? 1 : 0.7 })).add(cylinder(0, high / 2 + 0.012, 0, 0.042, 0.018), black).add(cylinder(0, -high / 2 - 0.012, 0, 0.042, 0.018), black).lamp([0, 0, 0], { reach: 0.65, power: 0.9, halo: 0.4 });
  };
  const [near, far]: Vec3[] = [[-0.62, 0, 0.12], [-1.42, 0, -0.12]];
  for (const p of [near, far]) scene.add(shape((x, y, z) => Math.max(Math.hypot(x - p[0], z - p[2]) - 0.021, Math.abs(y - 0.5) - 0.52), [p[0], 0.5, p[2]], 0.56), (_x, y) => ({ mat: teal, tone: Math.abs(((y / 0.17) % 1) - 0.5) > 0.42 ? 0.6 : 1.05 }));
  const cord = (u: number): Vec3 => [mix(near[0], far[0], u), 0.99 - 0.34 * u * (1 - u), mix(near[2], far[2], u)];
  for (let u = 0; u <= 1; u += 0.014) scene.disc({ at: cord(u), faces: [0.29, 0.3, 0.9], r: 0.0095, mat: black, light: [0.7, 0.4, 0, 0] });
  [red, yellow, blue].forEach((mat, i) => scene.put(lantern(mat), ((p) => [p[0], p[1] - 0.17, p[2]] as Vec3)(cord(0.2 + i * 0.3))));

  // ── trees ─────────────────────────────────────────────────────────────────────────────────
  const bark = sheet(orange, { front: { mat: orange, tone: 0.45 } });
  const needles = [sheet(teal), sheet(green), sheet(teal, { front: { mat: teal, tone: 1.2 } })];
  ([[-2.42, -0.08, 0.95, 0.3], [-2.1, 0.22, 0.7, 0.24], [0.5, -0.5, 0.62, 0.21], [2.5, -0.42, 0.88, 0.28], [2.16, -0.55, 0.62, 0.21], [-1.12, -0.42, 0.7, 0.23]] as const).forEach(([x, z, high, wide], i) => scene.put(paperPine([needles[i % 3], needles[(i + 1) % 3], needles[(i + 2) % 3]], bark, high, wide).thing(), [x, ground(x, z) - 0.01, z], { yaw: i * 0.9 }));
  /** A tree in blossom: a trunk with a ball of folded flowers on it. */
  const crown = (r: number, seed: number) => new Thing().add(facets(0, 0.42 + r * 0.6, 0, r, 26, seed), (_x, _y, _z, nx, ny) => ({ mat: Math.sin(nx * 9 + ny * 5) > 0.2 ? blossom : white, tone: 1 })).with(new Folded([0, 0.2, 0]).both(bark, [[0, 0, 0.05], [0.05, 0, -0.03], [0.02, 0.46, -0.01], [0, 0.46, 0.03]]).side(bark, [[-0.05, 0, -0.03], [0.05, 0, -0.03], [0.02, 0.46, -0.01], [-0.02, 0.46, -0.01]]).thing());
  const BLOSSOM: Vec3 = [2.36, ground(2.36, 0.2), 0.2];
  scene.put(crown(0.27, 5), BLOSSOM);
  scene.put(crown(0.21, 8), [-2.28, ground(-2.28, 0.78), 0.78]);
  const petals = scene.burst({ at: [BLOSSOM[0], 0.6, BLOSSOM[2] + 0.1], count: 46, mat: [blossom, white], r: 0.022, speed: 0.7, gravity: 0.5, seconds: 2.6, spread: 1.6, wide: 0.24 });

  // ── pinwheels ─────────────────────────────────────────────────────────────────────────────
  const pinwheel = (mats: [number, number]): Thing => {
    const wheel = new Folded([0, 0, -1]);
    for (let k = 0; k < 4; k++) {
      const turn = ([x, y, z]: Vec3): Vec3 => { const a = (k * TAU) / 4; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z]; };
      wheel.side(sheet(mats[0], { back: mats[0] }), ([[0, 0, 0.035], [0.225, 0, 0], [0.225, 0.225, 0.0]] as Vec3[]).map(turn), [0, 0, 9]).side(sheet(mats[1], { back: mats[1] }), ([[0, 0, 0.055], [0.11, 0.15, 0.05], [0.225, 0.225, 0.0]] as Vec3[]).map(turn), [0, 0, 9]);
    }
    const thing = wheel.thing({ shadow: false });
    thing.disc({ at: [0, 0, 0.075], faces: [0, 0, 1], r: 0.032, mat: yellow });
    return thing;
  };
  const wheels = ([[0.5, 0.12, 0.62, [pink, blossom]], [2.58, 1.02, 0.74, [blue, white]], [-2.6, 0.42, 0.72, [sunny, red]]] as const).map(([x, z, high, mats], i) => {
    const foot = ground(x, z);
    scene.add(shape((px, y, pz) => Math.max(Math.hypot(px - x, pz - z) - 0.018, Math.abs(y - foot - high / 2) - high / 2), [x, foot + high / 2, z], high / 2 + 0.05), { mat: cream, tone: 0.9 });
    const hub: Vec3 = [x, foot + high, z + 0.05];
    const part = scene.part({ pivot: hub, axis: [Math.sin(0.25), 0, Math.cos(0.25)], turns: [3, -4, 2][i] });
    scene.put(pinwheel([...mats]), hub, { part, yaw: 0.25, size: 1.12 });
    return { part, hub };
  });

  // ── the sun, two clouds and two cranes ────────────────────────────────────────────────────
  const SUN: Vec3 = [1.98, 2.36, -1.3];
  const rays = scene.part({ pivot: SUN, axis: [0, 0, 1], turns: -0.5 });
  scene.put(rosette(0.46, 32, [sheet(sunny, { crease: undefined }), sheet(amber, { crease: undefined })], { deep: 0.06 }).thing({ shadow: false }), SUN, { part: rays, yaw: 0 });
  scene.put(rosette(0.12, 12, [sheet(red, { crease: undefined }), sheet(red, { crease: undefined, front: { mat: red, tone: 0.8 } })], { inner: 0.004, deep: 0.03 }).thing({ shadow: false }), [SUN[0], SUN[1], SUN[2] + 0.07], { part: rays });
  for (const [i, x, y, z] of [[0, -0.15, 2.52, -1.1], [1, -2.2, 2.2, -0.9]]) {
    const drifts = scene.part({ pivot: [x, y, z], move: [0.12, 0.03, 0], beats: 1, start: i * 2 });
    const fan = (r: number) => rosette(r, 12, [sheet(cloud, { crease: undefined }), sheet(fold, { crease: undefined })], { round: Math.PI, inner: 0.02, deep: 0.05 }).thing({ shadow: false });
    scene.put(new Thing().with(fan(0.3), [0, 0, 0]).with(fan(0.21), [0.36, 0, 0.03]).with(fan(0.18), [-0.36, 0, 0.03]), [x, y, z], { part: drifts });
  }
  const through = Array.from({ length: 10 }, (_, i): Vec3 => [Math.sin((i / 10) * TAU) * 2.0 - 0.3, 1.9 + 0.16 * Math.sin((i / 10) * TAU * 2), Math.cos((i / 10) * TAU) * 0.75 - 0.55]);
  const [first, next] = [through[0], through[1]];
  const ahead = unit([next[0] - through[9][0], 0, next[2] - through[9][2]]);
  // The pointer never calls them: they have their round to fly.
  const leads = scene.follower({ home: first, front: ahead, from: [-2.6, 1.7, -1.4], to: [2.2, 2.2, 0.4], speed: 1.2, round: { through, laps: 1 }, shy: { near: 0.05 } });
  const flock = [leads, scene.follower({ home: first, front: ahead, after: { who: leads, gap: 0.85 } })];
  flock.forEach((who, i) => {
    const bird = craneOf(sheet(i ? fold : cloud, { crease: { mat: i ? cloud : fold, tone: 1 } }), i ? cloud : fold, i ? pink : red);
    const turn = Math.atan2(ahead[0], ahead[2]);
    const flap = (k: 1 | -1) => scene.part({ pivot: [first[0], first[1] + bird.hinge * 0.95, first[2]], axis: ahead, swing: 0.42 * k, beats: 16, start: i * 1.4, with: { who } });
    scene.put(bird.body, first, { yaw: turn, size: 0.95, part: scene.part({ pivot: first, with: { who } }) });
    scene.put(bird.left, first, { yaw: turn, size: 0.95, part: flap(1) });
    scene.put(bird.right, first, { yaw: turn, size: 0.95, part: flap(-1) });
  });

  // ── a dragon that sleeps behind the mountains ─────────────────────────────────────────────
  const LAIR: Vec3 = [0.32, 0.42, -1.62];
  const rises = scene.part({ pivot: [LAIR[0], 0.2, LAIR[2]], shown: [0, 1.9, 0], swing: 0.05, axis: [0, 0, 1], beats: 3 });
  const dragon = new Thing();
  const bend = (y: number) => 0.15 * Math.sin(y * 4.2 + 0.6);
  // Its neck is a paper spring: two strips folded over each other, again and again.
  const neck = new Folded([0, -0.5, 0]);
  const coil = (i: number) => [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]): Vec3 => { const y = -i * 0.085; const r = i % 2 ? 0.135 : 0.085; return [bend(y) + x * r, y, z * r]; });
  for (let i = 0; i < 13; i++) for (let k = 0; k < 4; k++) neck.side(sheet(Math.floor(i / 2) % 2 ? amber : crimson, { crease: undefined }), [coil(i)[k], coil(i)[(k + 1) % 4], coil(i + 1)[(k + 1) % 4], coil(i + 1)[k]]);
  dragon.with(neck.thing());
  const beast = new Folded([0, 0.1, 0.1]);
  const [muzzle, bump, crest, jowl, poll]: Vec3[] = [[0, 0.04, 0.5], [0, 0.17, 0.44], [0, 0.29, 0.1], [0.17, 0.08, 0.04], [0, 0.26, -0.14]];
  const gold = { mat: sunny, tone: 1 };
  const scales = sheet(crimson, { front: { mat: red, tone: 1 }, crease: gold });
  beast.both(scales, [bump, crest, jowl]).both(sheet(crimson, { crease: gold }), [bump, jowl, muzzle]).both(scales, [crest, poll, jowl]).both(sheet(crimson), [jowl, poll, [0, 0, -0.1]]).both(sheet(amber), [muzzle, jowl, [0, 0.02, 0.05]], [0, -9, 0]);
  beast.both(sheet(crimson, { back: sunny }), [[0, -0.17, 0.4], [0.13, -0.04, 0.03], [0, -0.07, 0]], [0, -9, 3]);
  for (const [from, to, tip] of [[[0.03, 0.28, 0.04], [0.11, 0.22, -0.04], [0.16, 0.44, -0.3]], [[0.01, 0.16, 0.42], [0.05, 0.13, 0.36], [0.04, 0.26, 0.36]]] as Vec3[][]) beast.both(sheet(sunny, { back: sunny }), [from, to, tip], [0.3, 0.4, 9]);
  for (const y of [0.16, 0.04, -0.08]) beast.both(sheet(teal, { back: teal }), [[0.15, y + 0.03, 0.02], [0.13, y + 0.1, -0.08], [0.36, y + 0.06, -0.2]], [0.3, 0.4, 9]);
  const maw = beast.thing();
  for (const x of [-1, 1]) {
    maw.disc({ at: [x * 0.092, 0.215, 0.19], faces: unit([x * 0.75, 0.5, 0.45]), r: 0.04, mat: cloud });
    maw.disc({ at: [x * 0.098, 0.217, 0.2], faces: unit([x * 0.75, 0.5, 0.45]), r: 0.02, mat: black });
  }
  dragon.with(maw, [bend(0), 0.0, 0.02], 0.92, 1.42);
  for (const k of [-1, 1]) dragon.with(rosette(0.66, 9, [sheet(amber, { back: amber, crease: undefined }), sheet(sunny, { back: sunny, crease: undefined })], { from: k > 0 ? 0.15 : Math.PI - 1.55, round: 1.4, inner: 0.05, deep: 0.05 }).thing({ shadow: false }), [k * 0.1 + bend(-0.5), -0.5, -0.08]);
  scene.put(dragon, [LAIR[0], LAIR[1] - 0.95, LAIR[2]], { part: rises, size: 1.05 });
  const breath = scene.burst({ at: [LAIR[0] + 0.72, 1.33, LAIR[2] + 0.5], count: 130, mat: [crimson, amber, sunny, sunny], r: 0.05, speed: 2.4, gravity: -0.2, seconds: 1.3, way: [0.86, -0.04, 0.5], spread: 0.34, wide: 0.03 });

  // ── the paper plane that flies to the pointer ─────────────────────────────────────────────
  const HOME: Vec3 = [0.35, 1.55, 0.55];
  const plane = scene.follower({ home: HOME, front: [1, 0, 0], from: [-2.5, 0.72, 0.55], to: [2.5, 2.42, 0.55], speed: 2.4, strolls: 24 });
  const dart = new Folded([0, -0.5, 0]);
  const lined = sheet(cloud, { back: { mat: cloud, tone: 0.6 }, crease: { mat: violet, tone: 1 }, print: (_a, b) => (Math.abs(b / 0.055 - Math.round(b / 0.055)) < 0.13 ? { mat: blue, tone: 0.95 } : null) });
  for (const k of [-1, 1]) dart.side(lined, [[0.42, 0, 0], [-0.32, 0.01, 0.03 * k], [-0.34, 0.22, 0.29 * k]], [0, 9, 0]).side(sheet(cloud, { front: fold, back: fold }), [[0.42, 0, 0], [-0.32, 0.01, 0.03 * k], [-0.28, -0.12, 0]], [0, 0, 9 * k]);
  scene.put(dart.thing(), HOME, { part: scene.part({ pivot: HOME, axis: [1, 0, 0], swing: 0.16, beats: 5, with: { who: plane } }) });

  // ── what a touch does ─────────────────────────────────────────────────────────────────────
  scene.spot("Fold the red square one step", [SQUARE[0], SQUARE[1] + 0.2, SQUARE[2]], 0.4, ...row.map((p) => act.spin(p, 0.7, 1, { move: [0, 0.22, 0] })), act.show(row, 0.3));
  scene.spot("Ask the paper fortune teller", [TELLER[0], TELLER[1] + 0.2, TELLER[2]], 0.34, ...teller.map((p) => act.hop(p, 0.4, 0.05)), ...[0.05, 0.35, 0.65, 0.95, 1.25, 1.55].map((t) => act.show(teller, t)));
  scene.spot("Let the frog leap the river", [FROG[0], FROG[1] + 0.12, FROG[2]], 0.32, act.go(hops, 3.2, { move: [1.25, 0.02, -0.1] }), act.bow(hops, 1.2, [0, 0.62, 0]), act.bow(hops, 1.2, [0, 0.62, 0], 2));
  scene.spot("Let the fox tilt its head", [FOX[0], FOX[1] + 0.45, FOX[2]], 0.42, act.go(looks, 2, { turn: 0.5 }), act.hop(looks, 0.4, 0.05));
  scene.spot("Sail the boat up or down", [moored, [river(0.8), 0.1, 0.8]], 0.3, act.flip(sails, 2.6, { move: [river(0.92) - moored[0], 0.01, 1.04] }));
  for (const [i, { part, hub }] of wheels.entries()) if (i === 0) scene.spot("Spin the pinwheels", hub, 0.32, ...wheels.map((w, k) => act.spin(w.part, 3, k === 1 ? -7 : 7)), act.swing(part, 0.3, { move: [0, 0.01, 0] }));
  scene.spot("Shake petals off the tree", [BLOSSOM[0], BLOSSOM[1] + 0.55, BLOSSOM[2]], 0.34, act.burst(petals));
  scene.spot("Switch the paper lanterns", [cord(0.2), cord(0.8)].map(([x, y, z]): Vec3 => [x, y - 0.17, z]) as [Vec3, Vec3], 0.26, act.lamps(0));
  scene.spot("Let the paper plane loop", { who: plane, at: HOME }, 0.36, act.spin({ who: plane, through: [HOME[0], HOME[1] + 0.32, HOME[2]], along: [0, 0, 1] }, 1.5, 1));
  scene.spot("Let the cranes dive", { who: leads, at: first }, 0.4, ...flock.map((who, i) => act.bow({ who }, 1.8, [0, -0.75, 0.2], i * 0.3)));
  scene.spot("Spin the paper sun", SUN, 0.5, act.spin(rays, 2.6, 1), act.hop(rays, 0.6, 0.08));
  scene.spot("Wake the paper dragon", [LAIR[0], 0.55, LAIR[2] + 0.2], 0.5, act.go(rises, 5.5, { move: [0, 1.9, 0] }), act.burst(breath, 2.1), act.burst(breath, 2.9));
  return scene;
}
