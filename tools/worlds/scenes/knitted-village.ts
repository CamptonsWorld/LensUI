import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { kittenOf, mouseOf, running } from "../animals";
import { Drawing, PIXEL } from "../drawing";
import { burstOf, cloud, HEART, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, together, uneven, unit, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

/** One stitch is 8 pixels wide and 6 high. */
const STITCH = { w: 8 * PIXEL, h: 6 * PIXEL };
/** Wool of one colour, or a colour for every stitch, by column and row. */
type Wool = number | ((column: number, row: number) => number);
/** Where a place in the knitting is, given how far round (u) and how far up (v) it is, and which way it faces. */
type Cloth = (u: number, v: number) => { at: Vec3; faces: Vec3 };

/**
 * Knits on a surface: rows of small Vs of loose discs, over a solid that is the shade between them. `long`
 * makes the rows longer, for a floor that is seen from low down.
 */
function knit(to: Scene | Thing, cloth: Cloth, [u0, u1]: [number, number], [v0, v1]: [number, number], wool: Wool, o: { part?: number; long?: number; wide?: number; bare?: (u: number, v: number) => boolean } = {}): void {
  const { long = 1, wide = 1, bare } = o;
  const [columns, rows] = [Math.max(1, Math.round((u1 - u0) / (STITCH.w * wide))), Math.max(1, Math.round((v1 - v0) / (STITCH.h * long)))];
  const [w, h] = [(u1 - u0) / columns, (v1 - v0) / rows];
  for (let c = 0; c < columns; c++) for (let r = 0; r < rows; r++) {
    const mat = typeof wool === "number" ? wool : wool(c, r);
    for (let i = -3; i <= 3; i++) for (let k = 0; k < 3; k++) {
      const [u, v] = [u0 + (c + 0.5 + i / 8) * w, v0 + (r + 0.06 + (Math.abs(i) * 1.12 + k * 1.05) / 6) * h];
      if (v > v1 || bare?.(u, v)) continue;
      to.disc({ ...cloth(u, v), r: 0.0116, mat, tone: k === 2 ? 1.12 : k ? 1.04 : 0.94, light: "skin", ...(o.part !== undefined && { moves: DISC.part + o.part }) });
    }
  }
}

export function knittedVillage(): Scene {
  const scene = new Scene("knitted-village", "Knitted village", { rock: "#B79BC8", grass: "#8DBA7F", wall: "#F7ECD8", roof: "#D8544C", wood: "#9A6A4C", water: "#6FA9CF", light: "#F4BC4E", pine: "#4E8570", cloth: "#EE8B52", bloom: "#F2A2B0", metal: "#B9BCCB", snow: "#FFFDF8" });
  scene.about = "Everybody here lives in wool. A red ball of wool rolls to your pointer, and a kitten runs after it.";
  scene.words = "knitting wool yarn knitted village crochet blanket patchwork needles kitten cat sheep button zip pompom bobble hat craft cosy handmade cotton thread";
  scene.view = { yaw: 0.12, pitch: 0.36, distance: 17, target: [0, 0.72, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.78, 0.55];
  scene.lampColour = "#FFD48A";
  scene.sky = skyLike("look-ember-coals", { stops: ["#F9D9C6", "#F6C3C0", "#E7B4CC", "#BFC2E6"], loop: 60 });
  const kit = new Kit(scene, 20000);
  const wool = (name: string, surface: "grass" | "wall" | "roof" | "water" | "light" | "pine" | "cloth" | "bloom" | "rock" | "wood", gain = 1, glow = 0.3) => kit.mat(name, { surface, gain, glow, grain: 0.05 });
  const viewer: Vec3 = [0.1, 0.36, 0.93];
  const [sage, mint, cream, red, blue, mustard, forest, orange, pink, lilac] = [wool("sage wool", "grass", 0.9), wool("mint wool", "grass", 1.08), wool("cream wool", "wall", 1.02, 0.46), wool("red wool", "roof"), wool("blue wool", "water", 1, 0.4), wool("mustard wool", "light", 0.92), wool("green wool", "pine", 1.1, 0.16), wool("orange wool", "cloth"), wool("pink wool", "bloom"), wool("lilac wool", "rock")];
  const [felt, metal, white, black] = [kit.mat("felt", { surface: "wood", gain: 0.95, glow: 0.2, grain: 0.03 }), kit.mat("metal"), kit.mat("white", { surface: "snow", gain: 1.05, glow: 0.4, grain: 0.05 }), kit.mat("black")];
  const lit = kit.mat("lit");

  // ── a patchwork blanket, with a fringe ──
  const [W, D] = [2.78, 1.24];
  const rise = (x: number, z: number) => 0.05 * noise(x * 0.9, 1, z * 0.9);
  const wools = [sage, mint, forest, sage, mint];
  const ZIP: Vec3 = [0.82, 0, 0.6];
  const COLUMNS = Math.round((2 * W) / STITCH.w);
  /** The blanket is sewn from squares of six by three stitches. */
  const square = (c: number, r: number) => { const [a, b] = [Math.floor(c / 6), Math.floor(r / 3)]; const base = wools[(a * 2 + b * 3) % wools.length]; return (a + b) % 3 === 0 && r % 3 === 1 && c % 2 ? cream : base; };
  const shadeOfWool = (wool: number, tone = 0.74): Paint => ({ mat: wool, tone });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z) - D, Math.abs(y + 0.15 - rise(x, z)) - 0.15) * 0.85, [0, -0.15, 0], 3.2), (x, _y, z, _nx, up) => {
    if (up < -0.5) return null;
    if (up < 0.5) return shadeOfWool(cream);
    const [c, r] = [Math.max(0, Math.floor(((x + W) / (2 * W)) * COLUMNS)), Math.max(0, Math.floor((D - z) / 0.2067))];
    return shadeOfWool(wools[(Math.floor(c / 6) * 2 + Math.floor(r / 3) * 3) % wools.length]);
  });
  knit(scene, (u, v) => ({ at: [u, rise(u, D - v) + 0.012, D - v], faces: viewer }), [-W, W], [0, 2 * D], square, { long: 0.2067 / STITCH.h });
  knit(scene, (u, v) => ({ at: [u, rise(u, D) + v, D + 0.008], faces: [0, 0, 1] }), [-W, W], [-0.27, -0.01], cream);
  for (let k = 0; k < 47; k++) {
    const x = -W + 0.06 + k * 0.119;
    const [y, z] = [rise(x, D) - 0.24, D - 0.02];
    scene.add(together(sphere(x, y, z + 0.02, 0.044), pole([x, y, z + 0.02], [x + kit.between(-0.03, 0.03), y - 0.24, z + 0.05], 0.03, 0.045)), (_x, Y) => ({ mat: cream, tone: Y > y - 0.03 ? 1.05 : 0.9 }), { sway: (_x, Y) => clamp((y - Y) * 2.2, 0, 0.6) });
  }
  const on = (x: number, z: number, up = 0): Vec3 => [x, rise(x, z) + up, z];

  // ── houses ──
  const button = (r: number, mat: Paint, rim: Paint, holes: Paint) => {
    const d = new Drawing().spot(0, 0, r, rim).spot(0, 0, r - 1.7, mat);
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) d.spot(x * r * 0.24 * PIXEL, y * r * 0.24 * PIXEL, r * 0.11, holes);
    return d;
  };
  const pane = kit.mat("window", { surface: "light", gain: 1, glow: 0.75, group: 0, grain: 0 });
  const cottage = (o: { w: number; d: number; h: number; wall: Wool; wallShade: number; roof: Wool; roofShade: number; door: number; windows: [number, number][] }): Thing => {
    const { w, d, h } = o;
    const [out, top] = [d + 0.06, d * 0.95];
    const t = new Thing()
      .add(box(0, h / 2, 0, w, h / 2, d, 0.03), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? null : shadeOfWool(o.wallShade)))
      .add(shape((x, y, z) => { const up = Math.max(0, y - h + 0.03); return (Math.max(Math.abs(z) + (up * out) / (top + 0.03) - out, h - 0.05 - y, Math.abs(x) - w - 0.07) - 0.012) * 0.62; }, [0, h + top / 2, 0], w + 0.45), shadeOfWool(o.roofShade));
    knit(t, (u, v) => ({ at: [u, v, d + 0.009], faces: [0, 0, 1] }), [-w, w], [0, h - 0.05], o.wall, { bare: (u, v) => Math.abs(u) < 0.11 && v < 0.31 });
    knit(t, (u, v) => ({ at: [w + 0.009, v, u], faces: [1, 0, 0] }), [-d, d], [0, h - 0.02], o.wall);
    const [slope, tilt] = [flat(out, top + 0.03), unit([0, out, top + 0.03])];
    knit(t, (u, v) => ({ at: [u, h - 0.03 + (v / slope) * (top + 0.03) + tilt[1] * 0.022, out * (1 - v / slope) + tilt[2] * 0.022], faces: tilt }), [-w - 0.07, w + 0.07], [0, slope], o.roof);
    t.add(shape((x, y, z) => Math.max(Math.abs(x) - 0.1, -y, flat(x, Math.max(0, y - 0.2)) - 0.1, Math.abs(z - d) - 0.028) * 0.8, [0, 0.16, d], 0.25), { mat: o.door, tone: 1 });
    t.disc({ at: [0.055, 0.15, d + 0.036], faces: [0, 0.1, 1], r: 0.02, mat: mustard, light: "skin" });
    for (const [x, y] of o.windows) button(7, pane, felt, felt).put(t, [x, y, d + 0.026]);
    return t;
  };
  const stripes = (a: number, b: number, n = 2): Wool => (_c, row) => (Math.floor(row / n) % 2 ? a : b);
  const A = on(-1.42, -0.55);
  scene.put(cottage({ w: 0.44, d: 0.28, h: 0.66, wall: cream, wallShade: cream, roof: stripes(red, pink), roofShade: red, door: blue, windows: [[-0.26, 0.32], [0.26, 0.32]] }), A);
  const B = on(0.9, -0.5);
  scene.put(cottage({ w: 0.46, d: 0.3, h: 0.68, wall: (c, row) => (row === 5 || (row === 6 && c % 2) ? cream : blue), wallShade: blue, roof: stripes(mustard, orange), roofShade: orange, door: red, windows: [[-0.27, 0.32], [0.27, 0.32]] }), B);
  const CHIMNEY: Vec3 = [B[0] + 0.24, B[1] + 1.0, B[2] - 0.04];
  scene.add(box(CHIMNEY[0], CHIMNEY[1] - 0.12, CHIMNEY[2], 0.09, 0.18, 0.09, 0.03), shadeOfWool(red));
  knit(scene, (u, v) => ({ at: [CHIMNEY[0] + u, CHIMNEY[1] + v, CHIMNEY[2] + 0.099], faces: [0, 0, 1] }), [-0.087, 0.087], [-0.2, 0.06], red);

  // A tower with a button for a clock, which shows the time.
  const T = on(-0.28, -0.62);
  const HALFWAY = 1.5;
  /** Knitting round something that goes from `r0` wide to `r1` between two heights. Only what you can see of it. */
  const roundabout = (to: Thing, [r0, y0]: [number, number], [r1, y1]: [number, number], wool: Wool): void => {
    const slope = flat(y1 - y0, r0 - r1);
    const rows = Math.max(1, Math.round(slope / STITCH.h));
    for (let k = 0; k < rows; k++) {
      const r = mix(r0, r1, (k + 0.5) / rows);
      const n = Math.max(2, Math.round((HALFWAY * 2 * r) / STITCH.w));
      knit(to, (u, v) => { const [a, s] = [u, v / slope]; const R = mix(r0, r1, s) + 0.01; return { at: [R * Math.sin(a), mix(y0, y1, s), R * Math.cos(a)], faces: unit([Math.sin(a) * (y1 - y0), r0 - r1, Math.cos(a) * (y1 - y0)]) }; }, [-HALFWAY, HALFWAY], [(k * slope) / rows, ((k + 1) * slope) / rows], (c) => (typeof wool === "number" ? wool : wool(c, k)), { wide: (HALFWAY * 2) / n / STITCH.w });
    }
  };
  const fluff = (at: Vec3, r: number, mat: number, seed = 1): [ReturnType<typeof sphere>, (x: number, y: number, z: number) => Paint] => [uneven(sphere(...at, r), 0.026, 16, seed), (x, y, z) => ({ mat, tone: 0.94 + 0.2 * noise(x * 24, y * 24, z * 24) })];
  const tower = new Thing().add(cylinder(0, 0.54, 0, 0.29, 0.54, 0.03), shadeOfWool(cream)).add(cone(0, 1.36, 0, 0.39, 0.03, 0.33), shadeOfWool(lilac));
  roundabout(tower, [0.29, 0], [0.29, 1.05], (c, row) => (row === 1 || row === 3 ? (c % 2 ? red : cream) : row === 2 ? red : cream));
  roundabout(tower, [0.4, 1.03], [0.035, 1.69], stripes(lilac, blue));
  tower.add(...fluff([0, 1.74, 0], 0.085, white));
  scene.put(tower, T);
  const CLOCK: Vec3 = [T[0], T[1] + 0.74, T[2] + 0.31];
  button(15, white, felt, metal).put(scene, CLOCK);
  for (const [hand, long, r] of [["hour", 0.09, 0.0145], ["minute", 0.145, 0.0115]] as const) {
    const part = scene.part({ pivot: [CLOCK[0], CLOCK[1], CLOCK[2] + 0.02], axis: [0, 0, 1], hand });
    for (let y = -0.02; y < long; y += 0.0125) scene.disc({ at: [CLOCK[0], CLOCK[1] + y, CLOCK[2] + (hand === "hour" ? 0.016 : 0.022)], faces: [0, 0, 1], r, mat: black, moves: DISC.part + part, light: [1, 0.8, 0, 0] });
  }

  // ── trees like hats, one of which is one ──
  const tree = (h: number, r: number, wool: Wool, bobble: number, seed: number): Thing => {
    const t = new Thing().add(cylinder(0, 0.09, 0, 0.055, 0.1, 0.02), { mat: felt, tone: 1 }).add(cone(0, 0.16 + h / 2, 0, r - 0.01, 0.03, h / 2), (_x, _y, _z, _nx, up) => (up < -0.6 ? { mat: forest, tone: 0.5 } : shadeOfWool(forest, 0.7))).add(...fluff([0, 0.2 + h, 0], 0.075, bobble, seed));
    roundabout(t, [r, 0.16], [0.035, 0.16 + h], wool);
    return t;
  };
  scene.put(tree(0.9, 0.33, (c, row) => (row % 4 === 2 ? (c % 2 ? cream : forest) : forest), red, 2), on(-2.28, -0.66));
  scene.put(tree(0.7, 0.27, stripes(mint, forest, 2), mustard, 3), on(-0.84, -0.88));
  scene.put(tree(0.82, 0.3, (c, row) => (row % 3 === 1 ? (c % 2 ? pink : forest) : forest), white, 4), on(0.24, -0.92));
  const HAT = on(2.36, -0.02);
  const hat = scene.part({ pivot: [HAT[0] + 0.24, HAT[1], HAT[2]], axis: [0, 0, 1] });
  const dome = (y: number) => 0.3 * Math.sqrt(Math.max(0.02, 1 - (Math.max(0, y - 0.12) / 0.4) ** 2));
  const bonnet = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - dome(y) + 0.02) - 0.02, 0.02 - y, y - 0.52) * 0.4, [0, 0.24, 0], 0.45), shadeOfWool(red))
    .add(shape((x, y, z) => { const r = flat(x, z); return (Math.max(Math.abs(r - 0.315) - 0.028, Math.abs(y - 0.075) - 0.075)) * 0.8; }, [0, 0.07, 0], 0.4), (x, _y, z) => ({ mat: cream, tone: fract(Math.atan2(x, z) * 5.2) < 0.36 ? 0.66 : 1.06 }))
    .add(...fluff([0, 0.57, 0], 0.115, white, 5));
  for (let k = 0; k < 4; k++) roundabout(bonnet, [dome(0.15 + k * 0.09), 0.15 + k * 0.09], [dome(0.24 + k * 0.09), 0.24 + k * 0.09], k === 1 ? (c) => (c % 2 ? white : red) : k === 2 ? white : red);
  scene.put(bonnet, HAT, { part: hat });
  const mouse = scene.part({ pivot: HAT });
  scene.put(mouseOf({ white, pink, black }, kit.mat("mouse", { surface: "metal", gain: 1, glow: 0.7, grain: 0.03 }), { scarf: mustard }), HAT, { yaw: -0.2, size: 0.92, part: mouse });

  // ── sheep of bobbles, on pins for legs ──
  const sheep = ([[-2.12, 0.02, 0.5, 1], [-1.62, 0.14, -0.4, 0.86], [-2.2, 0.62, 0.9, 0.8]] as const).map(([x, z, yaw, size], k) => {
    const at = on(x, z);
    const part = scene.part({ pivot: at });
    scene.put(new Thing()
      .add(...fluff([0, 0.25, 0], 0.17, k === 1 ? pink : white, 6 + k))
      .add(together(...[[-0.07, 0.07], [0.07, 0.07], [-0.07, -0.07], [0.07, -0.07]].map(([a, b]) => pole([a, 0.01, b], [a, 0.16, b], 0.018))), metal)
      .add(melted(0.02, ellipsoid(0, 0.3, 0.17, 0.06, 0.07, 0.06), capsule([-0.09, 0.32, 0.14], [0.09, 0.32, 0.14], 0.022)), felt)
      .disc({ at: [-0.03, 0.315, 0.228], faces: [-0.2, 0, 1], r: 0.0125, mat: white, light: [1, 1, 0, 0] })
      .disc({ at: [0.03, 0.315, 0.228], faces: [0.2, 0, 1], r: 0.0125, mat: white, light: [1, 1, 0, 0] }), at, { yaw, size, part });
    return part;
  });

  // ── pins that are lamps ──
  for (const [x, z] of [[-0.98, 0.16], [0.3, 0.12], [1.62, 0.2]]) {
    const p = on(x, z);
    scene.add(pole(p, [p[0], p[1] + 0.56, p[2]], 0.0175), metal);
    scene.add(sphere(p[0], p[1] + 0.6, p[2], 0.06), lit);
    scene.lamp([p[0], p[1] + 0.6, p[2]], { reach: 1.1, power: 0.85, group: 0, halo: 0.24 });
  }
  scene.lamp([A[0], A[1] + 0.34, A[2] + 0.5], { reach: 0.9, power: 0.6, group: 0 });
  scene.lamp([B[0], B[1] + 0.34, B[2] + 0.5], { reach: 0.9, power: 0.6, group: 0 });

  // ── a zip in the ground, with a blue lining under it ──
  const teeth = (x: number, z: number) => (Math.floor(x / 0.034) + (z > ZIP[2] ? 1 : 0)) % 2 === 0;
  const HALF = 0.66;
  const closed = scene.part({ pivot: ZIP });
  scene.add(box(ZIP[0], 0.02, ZIP[2], HALF, 0.022, 0.085, 0.01), (x, _y, z) => (Math.abs(z - ZIP[2]) < 0.045 ? (teeth(x, z) ? { mat: white, tone: 1 } : { mat: metal, tone: 0.5 }) : { mat: red, tone: 0.9 }), { part: closed });
  const open = scene.part({ pivot: ZIP, shown: [0, 0.14, 0] });
  const lens = (x: number, z: number) => Math.abs(z - ZIP[2]) - 0.2 * (1 - ((x - ZIP[0]) / HALF) ** 2);
  scene.add(shape((x, y, z) => Math.max(lens(x, z) * 0.8, Math.abs(x - ZIP[0]) - HALF, Math.abs(y + 0.11) - 0.02), [ZIP[0], -0.11, ZIP[2]], 0.8), (x, _y, z) => { const d = -lens(x, z); return d < 0.035 ? { mat: red, tone: 0.9 } : d < 0.075 ? (teeth(x, z) ? { mat: white, tone: 1 } : { mat: metal, tone: 0.5 }) : { mat: blue, tone: 0.86 + 0.24 * (fract((x + z * 0.4) / 0.19) < 0.5 ? 1 : 0) }; }, { part: open });
  for (const [x, z] of [[-0.2, 0.02], [0.2, -0.03]]) for (const [dx, dz, r] of [[0, 0, 0.032], [0.035, 0, 0.026], [-0.035, 0, 0.026], [0.075, 0.02, 0.018], [0.075, -0.02, 0.018]]) scene.disc({ at: [ZIP[0] + x + dx, -0.082, ZIP[2] + z + dz], faces: [0, 1, 0.3], r, mat: orange, moves: DISC.part + open, light: [1, 0.9, 0, 0] });
  const slides = scene.part({ pivot: [ZIP[0] - HALF, 0.05, ZIP[2]] });
  scene.put(new Thing().add(box(0, 0.03, 0, 0.055, 0.03, 0.062, 0.02), mustard).add(box(-0.1, 0.035, 0, 0.055, 0.012, 0.03, 0.01), mustard), [ZIP[0] - HALF, 0.02, ZIP[2]], { part: slides });

  // ── the washing: two socks and a jumper on a thread ──
  const [L0, L1]: Vec3[] = [[B[0] + 0.5, B[1] + 0.68, B[2] + 0.2], [2.04, 0.84, -0.3]];
  const sag = (u: number): Vec3 => [mix(L0[0], L1[0], u), mix(L0[1], L1[1], u) - 0.1 * 4 * u * (1 - u), mix(L0[2], L1[2], u)];
  scene.add(pole([L1[0], 0, L1[2]], [L1[0], L1[1] + 0.05, L1[2]], 0.024), { mat: felt, tone: 1.1 });
  for (let u = 0; u < 1; u += 0.013) scene.disc({ at: sag(u), faces: [0, 0, 1], r: 0.0115, mat: white, light: [1, 1, 0, 0] });
  const wash = scene.part({ pivot: sag(0.5), axis: unit([L1[0] - L0[0], 0, L1[2] - L0[2]]), swing: 0.16, beats: 4 });
  const sock = (mat: number, toe: number) => new Drawing().area([[-0.04, 0], [0.04, 0], [0.045, -0.13], [0.11, -0.17], [0.1, -0.22], [0, -0.22], [-0.045, -0.16]], (x, y) => (y > -0.045 || x > 0.055 ? toe : mat));
  sock(red, cream).put(scene, sag(0.22), { part: wash, both: true });
  new Drawing().area([[-0.09, 0], [0.09, 0], [0.17, -0.1], [0.13, -0.14], [0.08, -0.09], [0.08, -0.24], [-0.08, -0.24], [-0.08, -0.09], [-0.13, -0.14], [-0.17, -0.1]], (_x, y) => (y < -0.1 && y > -0.17 ? cream : mustard)).put(scene, sag(0.5), { part: wash, both: true });
  sock(blue, pink).put(scene, sag(0.78), { part: wash, both: true });

  // ── two needles with the next piece on them ──
  const X: Vec3 = [2.5, 0.6, -0.98];
  const needles = [[-0.62, 1, red], [0.62, 1, blue]].map(([dx, , mat], k) => {
    const part = scene.part({ pivot: X, axis: [0, 0, 1] });
    const [foot, head]: Vec3[] = [[X[0] - dx * 0.75, X[1] - 0.82, X[2] - k * 0.07], [X[0] + dx * 1.12, X[1] + 1.22, X[2] - k * 0.07]];
    scene.add(pole(foot, head, 0.026, 0.034), { mat: felt, tone: 1.25 }, { part });
    scene.add(sphere(...head, 0.095), mat, { part });
    return part;
  });
  scene.add(box(X[0] - 0.02, X[1] - 0.34, X[2] + 0.07, 0.34, 0.34, 0.03, 0.02), shadeOfWool(lilac));
  knit(scene, (u, v) => ({ at: [X[0] - 0.02 + u, X[1] + v, X[2] + 0.108], faces: [0, 0, 1] }), [-0.34, 0.34], [-0.66, 0], stripes(pink, lilac, 1));
  const row = scene.part({ pivot: X, shown: [0, 0.16, 0] });
  scene.add(box(X[0] - 0.02, X[1] - 0.11, X[2] + 0.02, 0.33, 0.1, 0.02, 0.01), shadeOfWool(mustard), { part: row });
  knit(scene, (u, v) => ({ at: [X[0] - 0.02 + u, X[1] + v, X[2] + 0.048], faces: [0, 0, 1] }), [-0.33, 0.33], [-0.18, 0], mustard, { part: row });

  // ── a cotton cloud and a button for the Sun, both on threads ──
  const cord = kit.mat("thread", { surface: "snow", gain: 1, glow: 0.9, grain: 0, soft: true });
  const thread = (x: number, y: number, z: number, to: number, part?: number) => { for (let Y = y; Y < to; Y += 0.0135) scene.disc({ at: [x, Y, z], faces: [0, 0, 1], r: 0.0108, mat: cord, light: [1, 1, 0, 0], ...(part !== undefined && { moves: DISC.part + part }) }); };
  const CLOUD: Vec3 = [0.5, 1.86, -0.5];
  const floats = scene.part({ pivot: [CLOUD[0], 2.9, CLOUD[2]], axis: [0, 0, 1], swing: 0.035, beats: 2 });
  kit.mat("cloud", { surface: "snow", gain: 1.1, glow: 0.4, grain: 0.05, soft: true });
  scene.put(cloud(kit, 0.86, 5), CLOUD, { part: floats });
  thread(CLOUD[0] - 0.1, CLOUD[1] + 0.3, CLOUD[2], 2.86, floats);
  const SUN: Vec3 = [-2.05, 2.02, -0.5];
  const sun = scene.part({ pivot: SUN, axis: [0, 0, 1], swing: 0.05, beats: 2 });
  const yellow = kit.mat("sun button", { surface: "light", gain: 1.02, glow: 0.6, grain: 0 });
  button(20, yellow, mustard, felt).spot(0, 0, 0.5, null).line([[-0.07, -0.07], [0.07, 0.07]], red, 1.6).line([[-0.07, 0.07], [0.07, -0.07]], red, 1.6).put(scene, SUN, { part: sun, both: true, light: [1, 0.8, 0, 0] });
  thread(SUN[0], SUN[1] + 0.29, SUN[2], 2.86);

  // ── a pincushion with legs ──
  const H = on(1.82, 0.86);
  const cushion = scene.part({ pivot: H });
  const prickly = new Thing().add(melted(0.04, ellipsoid(0, 0.13, -0.02, 0.17, 0.13, 0.19), ellipsoid(0, 0.09, 0.17, 0.06, 0.055, 0.08)), (x, y, z) => (z > 0.13 ? { mat: cream, tone: 1 } : { mat: red, tone: fract(Math.atan2(x, y) * 2.4) < 0.14 ? 0.7 : 1 })).add(sphere(0, 0.1, 0.255, 0.024), black);
  for (const s of [-1, 1]) prickly.disc({ at: [s * 0.045, 0.14, 0.2], faces: [s * 0.3, 0.2, 1], r: 0.0135, mat: black, light: [1, 1, 0, 0] });
  for (let i = 0; i < 24; i++) {
    const way = unit([kit.between(-0.8, 0.8), kit.between(0.45, 1), kit.between(-0.75, 0.35)]);
    const at = [way[0] * 0.16, 0.13 + way[1] * 0.12, -0.02 + way[2] * 0.18] as Vec3;
    const end = at.map((v, k) => v + way[k] * 0.12) as Vec3;
    prickly.add(pole(at, end, 0.0135), metal, { shadow: false }).add(sphere(...end, 0.024), [mustard, blue, white, pink][i % 4], { shadow: false });
  }
  scene.put(prickly, H, { yaw: -0.75, size: 1.1, part: cushion });

  // ── a ball of wool comes to the pointer, and a kitten runs after it ──
  const R = 0.2;
  const Y: Vec3 = on(-0.2, 0.92, R);
  const ball = scene.follower({ home: Y, from: [-2.5, Y[1], 0.86], to: [2.5, Y[1], 1.0], speed: 1.7, strolls: 40 });
  scene.add(sphere(...Y, R), (x, y, z) => { const [a, b] = [fract((x * 0.9 + y * 1.2 + 0.4 * Math.sin(z * 9)) / 0.052), fract((x * -0.7 + z * 1.2 + 0.5 * Math.sin(y * 8)) / 0.052)]; return { mat: red, tone: noise(x * 5, y * 5, z * 5) > 0 ? (a < 0.36 ? 0.7 : 1.1) : b < 0.36 ? 0.72 : 1.08 }; }, { part: scene.part({ pivot: Y, axis: [0, 0, 1], with: { who: ball, rolls: 1 } }) });
  const { rest, run } = kittenOf(kit, { coat: kit.mat("kitten", { surface: "cloth", gain: 0.98, grain: 0.05 }), marks: white, pattern: "socks" });
  const K = on(-0.98, 0.9);
  const kitten = running(scene, kit, run, K, { rest, yaw: 0.5, size: 0.98, after: { who: ball, gap: 0.66 }, leap: 0.62, shadow: kit.mat("shade", { surface: "pine", gain: 0.62, grain: 0, soft: true }) });

  const puffs = burstOf(scene, { speed: 0.7, gravity: -0.2, seconds: 3.6 }, Array.from({ length: 46 }, (_, i) => ({ at: [CHIMNEY[0] + 0.05 * (shadeOf(i, 1) - 0.5), CHIMNEY[1] + 0.12, CHIMNEY[2]] as Vec3, faces: [0, 0.3, 1] as Vec3, way: unit([0.35 + 0.6 * (shadeOf(i, 2) - 0.5), 1, 0]), start: Math.floor(i / 9) * 0.19, r: 0.062, mat: white, light: [1, 0.8, 0, 0] as [number, number, number, number] })));
  const flakes = scene.burst({ at: [CLOUD[0], CLOUD[1] + 0.02, CLOUD[2] + 0.1], count: 110, mat: white, r: 0.028, speed: 0.28, gravity: 0.42, seconds: 3.6, spread: 1.2, wide: 0.36, way: [0, -1, 0.3], light: [1, 0.9, 0, 0] });
  const love = burstOf(scene, { who: kitten.who, at: K, speed: 0.42, gravity: -0.15, seconds: 2, whole: true }, pictures(HEART, { x: red }, [0, 1].map((k) => ({ at: [K[0], K[1] + 0.82, K[2] + 0.05] as Vec3, way: unit([-0.3 + 0.7 * k, 1, 0]), start: k * 0.4 })), 0.025));

  // ── what a touch does ──
  scene.spot("Let the ball of wool bounce", { who: ball, at: Y }, 0.22, act.hop({ who: ball }, 0.6, 0.55), act.hop({ who: ball }, 0.4, 0.24, { after: 0.6 }));
  scene.spot("Let the kitten pounce", { who: kitten.who, at: [K[0], K[1] + 0.36, K[2]] }, 0.36, act.hop({ who: kitten.who }, 0.6, 0.42), act.burst(love, 0.3));
  scene.spot("Open or close the zip", [[ZIP[0] - 0.6, 0.04, ZIP[2]], [ZIP[0] + 0.6, 0.04, ZIP[2]]], 0.17, act.flip(slides, 0.9, { move: [HALF * 2, 0, 0] }), act.flip(open, 0.45, { move: [0, 0.14, 0], after: 0.25 }), act.flip(closed, 0.45, { move: [0, -0.12, 0], after: 0.25 }));
  scene.spot("Lift or lower the bobble hat", [HAT[0], HAT[1] + 0.3, HAT[2]], 0.32, act.flip(hat, 0.9, { turn: -1.05, move: [0.12, 0.1, 0] }), act.hop(mouse, 0.5, 0.12, { after: 0.7 }));
  scene.spot("Let the pincushion hop", [H[0], H[1] + 0.18, H[2]], 0.27, act.hop(cushion, 0.5, 0.26), act.hop(cushion, 0.4, 0.14, { after: 0.5 }));
  scene.spot("Let the bobble sheep jump", [[-2.12, 0.28, 0.02], [-1.7, 0.28, 0.2]], 0.36, ...sheep.map((part, k) => act.hop(part, 0.7, 0.34, { after: k * 0.28 })));
  scene.spot("Swing the washing", sag(0.5), 0.3, act.swing(wash, 2.4, { turn: 0.9 }));
  scene.spot("Puff cotton from the chimney", CHIMNEY, 0.24, act.burst(puffs));
  scene.spot("Let the cloud snow cotton", CLOUD, 0.42, act.burst(flakes), act.swing(floats, 2.4, { turn: 0.07 }));
  scene.spot("Spin the button sun", SUN, 0.32, act.spin(sun, 2.4, 2));
  scene.spot("Knit a row or undo it", X, 0.6, act.swing(needles[0], 1.5, { turn: 0.2 }), act.swing(needles[1], 1.5, { turn: -0.2 }), act.flip(row, 0.6, { move: [0, 0.16, 0], after: 0.8 }));
  scene.spot("Switch the lamps in the village", [[T[0], T[1] + 0.3, T[2] + 0.2], [T[0], T[1] + 1.2, T[2] + 0.2]], 0.32, act.lamps(0));
  return scene;
}
