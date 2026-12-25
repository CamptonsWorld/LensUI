import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Drawing, inPixels, looped, PIXEL } from "../drawing";
import { burstOf, pictures } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { both, box, cylinder, flat, mix, pole, shape, sphere, tipped, together, unit, without, type Shape, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

type Point = [number, number];
/** The whale is 3 long from its nose, on the left, to where its tail fin begins. */
const NOSE = -1.72;
const LONG = 3;
const HIGH = 1.36;
/** Where the hull comes apart: behind the head, before the tail, and round the middle. */
const SEAMS = { head: 0.31, tail: 0.68, lid: 0.1 };

/** A smooth way through some points, given as [along, how much]. */
const through = (points: Point[]) => (u: number): number => {
  const i = Math.max(1, points.findIndex(([at]) => at >= u));
  if (u >= points[points.length - 1][0]) return points[points.length - 1][1];
  const [a, b] = [points[i - 1], points[i]];
  const t = Math.max(0, (u - a[0]) / (b[0] - a[0]));
  return mix(a[1], b[1], t);
};
const round = (points: Point[]) => {
  // Halfway between its points a curve through them bulges, so more points are put in first.
  const more = points.flatMap((p, i): Point[] => {
    if (i === points.length - 1) return [p];
    const at = (k: number) => points[Math.min(points.length - 1, Math.max(0, i + k))];
    return Array.from({ length: 8 }, (_, k): Point => { const t = k / 8; const v = (n: 0 | 1) => 0.5 * (2 * p[n] + (at(1)[n] - at(-1)[n]) * t + (2 * at(-1)[n] - 5 * p[n] + 4 * at(1)[n] - at(2)[n]) * t * t + (3 * p[n] - at(-1)[n] - 3 * at(1)[n] + at(2)[n]) * t * t * t); return [mix(p[0], at(1)[0], t), v(1)]; });
  });
  return through(more);
};
/** How thick the whale is along its length, and how its middle bends up to the tail. */
const thick = round([[0, 0.02], [0.015, 0.2], [0.06, 0.38], [0.14, 0.52], [0.26, 0.61], [0.4, 0.62], [0.54, 0.54], [0.68, 0.39], [0.82, 0.23], [0.93, 0.13], [1, 0.1]]);
const bend = round([[0, -0.04], [0.3, 0], [0.6, 0.02], [0.8, 0.12], [1, 0.34]]);

export function blueprint(): Scene {
  const scene = new Scene("blueprint", "Blueprint", { rock: "#2D63C4", grass: "#1F4A9E", wall: "#F1F6FF", roof: "#EE6A5C", wood: "#E9BE8C", water: "#79B0FF", light: "#FFD54A", pine: "#17346F", cloth: "#F29BB0", bloom: "#FF8FA8", metal: "#A9CBFF", snow: "#FFFFFF" });
  scene.about = "This plan for a clockwork whale stands up from its paper, and a yellow pencil goes wherever you point.";
  scene.words = "blueprint plan drawing design engineer inventor clockwork whale machine gears hamster wheel pencil compasses ruler wireframe lines steampunk architect";
  scene.view = { yaw: 0.16, pitch: 0.3, distance: 17, target: [0, 1.0, 0] };
  scene.turn = 0.3;
  scene.light = "day";
  scene.key = [-0.45, 0.75, 0.5];
  scene.lampColour = "#FFE08A";
  scene.sky = skyLike("pack-paper-minimal", { stops: ["#1A48A8", "#1D50B4", "#2359C2", "#2B64CE"], loop: 60 });
  const kit = new Kit(scene, 19000);
  const flatMat = { grain: 0, soft: true } as const;
  const blue = kit.mat("paper", { ...flatMat, surface: "rock", gain: 0.8, glow: 0.28 });
  const deep = kit.mat("deep paper", { ...flatMat, surface: "grass", gain: 0.72, glow: 0.3 });
  const white = kit.mat("line", { ...flatMat, surface: "snow", gain: 1.04, glow: 1 });
  const pale = kit.mat("thin line", { ...flatMat, surface: "water", gain: 1, glow: 0.9 });
  const faint = kit.mat("grid", { ...flatMat, surface: "metal", gain: 0.62, glow: 0.12 });
  const eye = scene.view;
  const viewer = unit([Math.sin(eye.yaw) * Math.cos(eye.pitch), Math.sin(eye.pitch), Math.cos(eye.yaw) * Math.cos(eye.pitch)]);

  /** A line in the air through some places. `gap` leaves out the second half of every such length. */
  const wire = (to: Scene | Thing, points: Vec3[], mat: number, o: { part?: number; gap?: number; faces?: Vec3 | ((p: Vec3) => Vec3); r?: number; closed?: boolean } = {}): void => {
    const all = o.closed ? [...points, points[0]] : points;
    let gone = 0;
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.max(1, Math.round(long / 0.0128));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        if (o.gap && ((gone + long * t) / o.gap) % 1 > 0.55) continue;
        const at: Vec3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
        const faces = typeof o.faces === "function" ? o.faces(at) : (o.faces ?? viewer);
        to.disc({ at, faces, r: o.r ?? 0.0118, mat, light: [1, 1, 0, 0], ...(o.part !== undefined && { moves: DISC.part + o.part }) });
      }
      gone += long;
    }
  };
  const circle = (r: number, at: (a: number) => Vec3, n = 48): Vec3[] => Array.from({ length: n }, (_, k) => at((k / n) * Math.PI * 2)).map((p) => p.map((v) => v * 1) as Vec3).filter(() => r > 0);

  // ── the paper: a grid on the ground, with a frame ──
  const PAPER = { x: 3.1, back: -1.35, front: 1.55 };
  for (let k = 0; k <= 24; k++) { const x = -PAPER.x + (k * PAPER.x) / 12; wire(scene, [[x, 0, PAPER.back], [x, 0, PAPER.front]], k % 4 ? faint : pale); }
  for (let k = 0; k <= 12; k++) { const z = PAPER.back + (k * (PAPER.front - PAPER.back)) / 12; wire(scene, [[-PAPER.x, 0, z], [PAPER.x, 0, z]], k % 4 ? faint : pale); }
  scene.add(box(0, -0.05, (PAPER.back + PAPER.front) / 2, PAPER.x + 0.12, 0.03, (PAPER.front - PAPER.back) / 2 + 0.12, 0.012), (_x, _y, _z, _nx, up) => (up < -0.5 ? null : up > 0.5 ? blue : deep));
  wire(scene, [[-1, PAPER.back], [1, PAPER.back], [1, PAPER.front], [-1, PAPER.front]].map(([s, z]): Vec3 => [s * (PAPER.x + 0.06), 0, z + (z > 0 ? 0.06 : -0.06)]), white, { closed: true, r: 0.014 });

  // ── the whale ──
  const at = (u: number, a: number, out = 0): Vec3 => [NOSE + u * LONG, HIGH + bend(u) + (thick(u) + out) * Math.sin(a), (thick(u) * 0.9 + out) * Math.cos(a)];
  const outward = (u: number, a: number): Vec3 => unit([-1.4 * (thick(Math.min(1, u + 0.02)) - thick(Math.max(0, u - 0.02))) * 8, Math.sin(a), Math.cos(a)]);
  const seen = (u: number, a: number): Vec3 => { const n = outward(u, a); return unit([n[0] + viewer[0] * 0.7, n[1] + viewer[1] * 0.7, n[2] + viewer[2] * 0.7]); };
  const hull = (thin: number): Shape => shape((x, y, z) => { const u = Math.min(1, Math.max(0, (x - NOSE) / LONG)); return Math.max(flat(y - HIGH - bend(u), z / 0.9) - thick(u) + thin, NOSE + thin - x, x - NOSE - LONG) * 0.34; }, [NOSE + LONG / 2, HIGH, 0], 1.75);
  const between = (a: number, b: number): Shape => shape((x) => Math.max(NOSE + a * LONG - x, x - NOSE - b * LONG), [NOSE + ((a + b) / 2) * LONG, HIGH, 0], 1.6);
  const above = (y: number): Shape => shape((_x, Y) => y - Y, [0, HIGH, 0], 3);
  const below = (y: number): Shape => shape((_x, Y) => Y - y, [0, HIGH, 0], 3);
  /** Every part of the whale floats in the same way, so they stay together. */
  const floats = { pivot: [0, HIGH, 0] as Vec3, move: [0, 0.035, 0] as Vec3, beats: 1 };
  const [head, lid, tub, tail] = [scene.part(floats), scene.part(floats), scene.part(floats), scene.part(floats)];
  const inside = hull(0.06);
  const cut = HIGH + SEAMS.lid;
  const W: Vec3 = [NOSE + 0.47 * LONG, HIGH - 0.17, 0];
  const window = tipped(cylinder(W[0], W[1], 0.5, 0.3, 0.34), [W[0], W[1], 0.5], [1, 0, 0], Math.PI / 2);
  const skin = (x: number, y: number, z: number): Paint => (z < 0.42 * thick((x - NOSE) / LONG) && y < HIGH - 0.1 ? deep : blue);
  scene.add(both(hull(0), between(0, SEAMS.head)), skin, { part: head });
  scene.add(both(hull(0), between(SEAMS.tail, 1)), skin, { part: tail });
  scene.add(without(both(hull(0), both(between(SEAMS.head, SEAMS.tail), above(cut))), inside), skin, { part: lid });
  scene.add(without(without(both(hull(0), both(between(SEAMS.head, SEAMS.tail), below(cut))), inside), window), (x, y, z, nx, ny, nz) => (nz < -0.3 || (flat(y - HIGH, z) < thick((x - NOSE) / LONG) * 0.8 && ny > -0.2 && nx * nx < 0.9) ? deep : skin(x, y, z)), { part: tub });

  const partAt = (u: number, y: number) => (u < SEAMS.head ? head : u > SEAMS.tail ? tail : y > cut ? lid : tub);
  const inWindow = (p: Vec3) => p[2] > 0 && flat(p[0] - W[0], p[1] - W[1]) < 0.31;
  /** A line on the hull, through places given by how far along and how far round. */
  const seam = (places: Point[], mat: number, o: { gap?: number; r?: number } = {}): void => {
    let gone = 0;
    for (let i = 1; i < places.length; i++) {
      const [p, q] = [at(...places[i - 1], 0.009), at(...places[i], 0.009)];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const n = Math.max(1, Math.round(long / 0.0128));
      for (let k = 0; k < n; k++) {
        const [u, a] = [0, 1].map((j) => mix(places[i - 1][j], places[i][j], k / n));
        const there = at(u, a, 0.009);
        if (o.gap && ((gone + (long * k) / n) / o.gap) % 1 > 0.5) continue;
        if (inWindow(there)) continue;
        scene.disc({ at: there, faces: seen(u, a), r: o.r ?? 0.0118, mat, light: [1, 1, 0, 0], moves: DISC.part + partAt(u, there[1]) });
      }
      gone += long;
    }
  };
  const ring = (u: number): Point[] => Array.from({ length: 65 }, (_, k): Point => [u, (k / 64) * Math.PI * 2]);
  const along = (a: number, from = 0.004, to = 1): Point[] => Array.from({ length: 41 }, (_, k): Point => [mix(from, to, (k / 40) ** 1.35), a]);
  for (const u of [SEAMS.head - 0.004, SEAMS.head + 0.004, SEAMS.tail - 0.004, SEAMS.tail + 0.004, 0.999]) seam(ring(u), white);
  for (const u of [0.06, 0.16, 0.42, 0.55, 0.78, 0.89]) seam(ring(u), pale);
  // Its outline as you see it: over its back and under its belly.
  for (const a of [Math.PI / 2 + eye.pitch, -Math.PI / 2 + eye.pitch]) seam(along(a), white, { r: 0.0135 });
  for (const a of [1.12, 0.62, -0.42, -0.9]) seam(along(a, 0.03), pale, { gap: a === 0.62 || a === -0.9 ? 0.09 : 0 });
  const rim = Math.asin(SEAMS.lid / 0.56);
  seam(along(rim, SEAMS.head, SEAMS.tail), white);
  // Rivets on both sides of the seams.
  for (const u of [SEAMS.head - 0.022, SEAMS.head + 0.022, SEAMS.tail - 0.022, SEAMS.tail + 0.022]) for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; const p = at(u, a, 0.01); if (!inWindow(p)) scene.disc({ at: p, faces: seen(u, a), r: 0.0125, mat: pale, light: [1, 1, 0, 0], moves: DISC.part + partAt(u, p[1]) }); }
  // A mouth that smiles, and grooves under the chin.
  seam([[0.012, -0.32], [0.06, -0.26], [0.12, -0.2], [0.18, -0.1], [0.215, 0.05], [0.225, 0.16]], white, { r: 0.0135 });
  for (const a of [-0.62, -0.82, -1.04]) seam(along(a, 0.05, 0.27), white);

  // Its eye, with a lid that comes down.
  const E: Vec3 = at(0.2, 0.42, 0.012);
  const look = unit([outward(0.2, 0.42)[0] - 0.1, 0.36, 1]);
  const onEye = (x: number, y: number): { at: Vec3; faces: Vec3 } => ({ at: [E[0] + x, E[1] + y, E[2] + 0.02 - x * look[0] * 0.8 - y * 0.42], faces: look });
  new Drawing().spot(0, 0, 8.4, white).spot(0.6 * PIXEL, -0.4 * PIXEL, 5.2, deep).spot(2.4 * PIXEL, 1.6 * PIXEL, 1.6, white).put(scene, onEye, { part: head, light: [1, 1, 0, 0] });
  const lash = scene.part({ ...floats, shown: [0, 0, 0.03] });
  new Drawing().spot(0, 0, 8.4, white).spot(0, 0, 7, blue).curve(inPixels([[-6, 0], [0, -3], [6, 0]]), white, 1.6).put(scene, (x, y) => { const p = onEye(x, y); return { at: [p.at[0], p.at[1] - 0.004, p.at[2] - 0.05], faces: p.faces }; }, { part: lash, light: [1, 1, 0, 0] });

  // The tail fin and the fin at its side are flat, as on a drawing.
  const T: Vec3 = [...at(1, Math.PI / 2)] as Vec3;
  T[1] -= 0.1; T[2] = 0.02;
  const fluke = scene.part({ ...floats, pivot: T, axis: [0, 0, 1], swing: 0.12 });
  const flat1 = (points: Point[], ribs: Point[][]): Drawing => { const line = looped(inPixels(points)); const d = new Drawing().area(line, blue); for (const rib of ribs) d.curve(inPixels(rib), pale, 1); return d.line([...line, line[0]], white, 1.7); };
  flat1([[-4, -7], [8, -3], [22, -6], [42, -3], [58, 9], [46, 9], [34, 13], [26, 20], [30, 32], [28, 46], [22, 58], [12, 46], [6, 30], [0, 12], [-8, 6]], [[[2, 4], [16, 10], [24, 18]], [[4, 0], [24, 2], [44, 3]], [[2, 8], [12, 24], [20, 46]]]).put(scene, T, { part: fluke, both: true, light: [1, 1, 0, 0] });
  const F: Vec3 = [NOSE + 0.285 * LONG, HIGH - 0.3, 0.55];
  const fin = scene.part({ ...floats, pivot: F, axis: [0, 0, 1], swing: 0.1 });
  flat1([[-8, 5], [4, 7], [12, -2], [22, -20], [30, -36], [18, -34], [4, -24], [-6, -10]], [[[2, 0], [10, -14], [22, -30]], [[-2, -4], [6, -18]]]).put(scene, F, { part: fin, light: [1, 1, 0, 0] });

  // A spout on its head, and the key that winds it up.
  const spoutAt: Vec3 = [NOSE + 0.2 * LONG, HIGH + 0.55, 0];
  scene.put(new Thing().add(cylinder(0, 0.06, 0, 0.07, 0.09, 0.01), blue).add(cylinder(0, 0.16, 0, 0.1, 0.022, 0.006), (_x, _y, _z, _nx, up) => (up > 0.6 ? deep : white)), spoutAt, { part: head });
  const K: Vec3 = [NOSE + 0.56 * LONG, HIGH + 0.5, 0];
  const key = scene.part({ ...floats, pivot: K, axis: [0, 1, 0] });
  scene.add(pole([K[0], K[1] - 0.05, K[2]], [K[0], K[1] + 0.24, K[2]], 0.022), white, { part: key });
  new Drawing().spot(-10 * PIXEL, 0, 9.4, white).spot(10 * PIXEL, 0, 9.4, white).fill([-6 * PIXEL, -3 * PIXEL], [6 * PIXEL, 3 * PIXEL], white).spot(-10 * PIXEL, 0, 5.6, null).spot(10 * PIXEL, 0, 5.6, null).put(scene, [K[0], K[1] + 0.32, K[2]], { part: key, both: true, light: [1, 1, 0, 0] });

  // The works: a hamster runs in a wheel behind a round window, and the wheel turns the gears.
  for (const r of [0.31, 0.335]) for (let k = 0; k < 160; k++) { const a = (k / 160) * Math.PI * 2; const [x, y] = [W[0] + r * Math.cos(a), W[1] + r * Math.sin(a)]; const u = (x - NOSE) / LONG; const up = (y - HIGH - bend(u)) / thick(u); scene.disc({ at: [x, y, thick(u) * 0.9 * Math.sqrt(Math.max(0, 1 - up * up)) + 0.012], faces: viewer, r: 0.0125, mat: white, light: [1, 1, 0, 0], moves: DISC.part + (y > cut ? lid : tub) }); }
  const wheelAt: Vec3 = [W[0], W[1] - 0.01, 0.28];
  const wheel = scene.part({ ...floats, pivot: wheelAt, axis: [0, 0, 1], turns: -8 });
  const spokes = new Drawing().spot(0, 0, 18, white).spot(0, 0, 16.2, deep);
  for (let k = 0; k < 5; k++) spokes.line([[0, 0], [16 * PIXEL * Math.cos(k * 1.2566), 16 * PIXEL * Math.sin(k * 1.2566)]], pale, 1.3);
  spokes.spot(0, 0, 2, white).put(scene, [wheelAt[0], wheelAt[1], wheelAt[2] - 0.06], { part: wheel, light: [1, 1, 0, 0] });
  const runs = scene.part({ ...floats, pivot: [wheelAt[0], wheelAt[1] - 0.09, wheelAt[2]], axis: [0, 0, 1], swing: 0.1, move: [0, 0.035, 0], beats: 24 });
  new Drawing().rows([
    "             ooo    ",
    "      ooooo  oaao   ",
    "    ooooooooooooo   ",
    "   ooooooooooooooo  ",
    "  oooooooooooookooo ",
    " oooooooooooooookooa",
    " oooowwwwwooooooooo ",
    "ooowwwwwwwwwoowwww  ",
    " oowwwwwwwwwwwwww   ",
    "  ooowwwwwwwwwoo    ",
    "  oo          ooo   ",
    " oo             oo  ",
  ], [0, 0], { o: kit.mat("hamster", { ...flatMat, surface: "wood", gain: 1.1, glow: 1 }), w: white, k: kit.mat("black", { surface: "pine", gain: 0.6, glow: 0 }), a: kit.mat("roof") }).put(scene, [wheelAt[0], wheelAt[1] - 0.09, wheelAt[2] + 0.02], { part: runs, light: [1, 1, 0, 0] });
  const gears = ([[-0.4, 0.1, 13, 9, 1], [0.36, 0.13, 11, 8, -1], [0.0, 0.26, 9, 7, 1]] as const).map(([dx, dy, r, teeth, way], k) => {
    const G: Vec3 = [W[0] + dx, W[1] + dy + 0.16, -0.05 + k * 0.05];
    const part = scene.part({ ...floats, pivot: G, axis: [0, 0, 1], turns: way * 5 });
    const edge = (grow: number) => Array.from({ length: teeth * 6 }, (_, i): Point => { const q = i % 6; const R = (q < 3 ? r + 3.2 : r) + grow; const a = (i / (teeth * 6)) * Math.PI * 2; return [R * PIXEL * Math.cos(a), R * PIXEL * Math.sin(a)]; });
    new Drawing().area(edge(0.8), white).area(edge(-0.8), blue).spot(0, 0, r * 0.62, pale).spot(0, 0, r * 0.62 - 1.2, blue).spot(0, 0, 2.4, white).put(scene, G, { part, light: [1, 1, 0, 0] });
    return part;
  });
  // Dashed lines wait in the hull and show how the lid comes off.
  const guide = scene.part({ ...floats, shown: [0, 0.5, 0] });
  for (const u of [SEAMS.head + 0.03, SEAMS.tail - 0.03]) for (const s of [-1, 1]) wire(scene, [[NOSE + u * LONG, cut - 0.38, s * 0.26], [NOSE + u * LONG, cut - 0.02, s * 0.26]], white, { part: guide, gap: 0.1 });

  // The whale's plan on the paper under it, with how long it is.
  const plan = (side: number): Vec3[] => Array.from({ length: 60 }, (_, k): Vec3 => [NOSE + (k / 59) * LONG, 0.012, side * thick(k / 59) * 0.86]);
  wire(scene, [...plan(1), ...plan(-1).reverse()], white, { gap: 0.12, closed: true });
  wire(scene, [[NOSE - 0.25, 0.012, 0], [NOSE + LONG + 0.8, 0.012, 0]], white, { gap: 0.22 });
  const SIZE = 1.02;
  wire(scene, [[NOSE, 0.012, SIZE], [NOSE + LONG, 0.012, SIZE]], white);
  for (const [x, s] of [[NOSE, 1], [NOSE + LONG, -1]]) { wire(scene, [[x, 0.012, 0.3], [x, 0.012, SIZE + 0.1]], white); for (const d of [-0.05, 0.05]) wire(scene, [[x, 0.012, SIZE], [x + s * 0.14, 0.012, SIZE + d]], white); }

  // Notes in the margin: a round picture, and a line from it to what it is about.
  const note = (x: number, y: number, to: Vec3, icon: (d: Drawing) => Drawing): void => {
    icon(new Drawing().spot(0, 0, 16.5, white).spot(0, 0, 14.8, blue)).put(scene, [x, y, 0], { light: [1, 1, 0, 0] });
    const way = unit([to[0] - x, to[1] - y, 0]);
    wire(scene, [[x + way[0] * 0.25, y + way[1] * 0.25, 0], to], pale);
  };
  const px = (points: Point[]) => inPixels(points);
  note(-1.4, 2.6, [NOSE + 0.2 * LONG, HIGH + 0.86, 0], (d) => d.spot(-4 * PIXEL, 4 * PIXEL, 5.4, white).spot(-4 * PIXEL, 4 * PIXEL, 3, blue).spot(5 * PIXEL, -1 * PIXEL, 4.2, white).spot(5 * PIXEL, -1 * PIXEL, 2, blue).spot(-3 * PIXEL, -7 * PIXEL, 3.2, white).spot(-3 * PIXEL, -7 * PIXEL, 1.2, blue));
  note(0.4, 2.8, [K[0] + 0.03, K[1] + 0.5, 0], (d) => d.line(Array.from({ length: 30 }, (_, k): Point => [8 * PIXEL * Math.cos(0.7 + k * 0.18), 8 * PIXEL * Math.sin(0.7 + k * 0.18)]), white, 2.2).area(px([[2, 4], [12, 4], [9, -4]]), white));
  note(1.36, 2.92, [T[0] + 0.33, T[1] + 0.82, 0], (d) => d.line(px([[0, -5], [0, 5]]), white, 2.4).area(px([[-6, 4], [6, 4], [0, 11]]), white).area(px([[-6, -4], [6, -4], [0, -11]]), white));

  // ── what lies about ──
  // Compasses on a circle they have drawn.
  const C: Vec3 = [-2.42, 0.012, 0.62];
  wire(scene, circle(0.36, (a) => [C[0] + 0.36 * Math.cos(a), 0.014, C[2] + 0.36 * Math.sin(a)]), white, { closed: true });
  const legs = scene.part({ pivot: C, axis: [0, 1, 0] });
  const top: Vec3 = [C[0] + 0.17, 0.92, C[2]];
  scene.add(together(pole([C[0], 0.02, C[2]], top, 0.017, 0.026), pole([C[0] + 0.36, 0.05, C[2]], top, 0.02, 0.026)), white, { part: legs });
  scene.add(together(sphere(...top, 0.05), pole(top, [top[0], top[1] + 0.13, top[2]], 0.019)), white, { part: legs });
  scene.add(pole([C[0] + 0.36, 0.01, C[2]], [C[0] + 0.352, 0.07, C[2]], 0.016, 0.02), kit.mat("roof"), { part: legs });
  // A ruler with its marks.
  const R: Vec3 = [1.55, 0.03, 1.3];
  const ruler = scene.part({ pivot: R });
  scene.add(box(R[0], R[1], R[2], 0.95, 0.018, 0.12, 0.006), white, { part: ruler });
  for (let k = 0; k <= 36; k++) wire(scene, [[R[0] - 0.9 + k * 0.05, R[1] + 0.026, R[2] + 0.1], [R[0] - 0.9 + k * 0.05, R[1] + 0.026, R[2] + (k % 4 ? 0.055 : 0.0)]], deep, { part: ruler });
  // A balloon in rings and ribs.
  const Bn: Vec3 = [-2.62, 2.2, -0.45];
  const balloon = scene.part({ pivot: [0, Bn[1], 0], axis: [0, 1, 0], move: [0, 0.05, 0], beats: 1 });
  scene.add(sphere(...Bn, 0.36), blue, { part: balloon });
  const globe = (a: number, b: number): Vec3 => [Bn[0] + 0.368 * Math.cos(b) * Math.cos(a), Bn[1] + 0.368 * Math.sin(b), Bn[2] + 0.368 * Math.cos(b) * Math.sin(a)];
  const fromGlobe = (p: Vec3): Vec3 => unit([p[0] - Bn[0] + viewer[0] * 0.2, p[1] - Bn[1] + viewer[1] * 0.2, p[2] - Bn[2] + viewer[2] * 0.2]);
  for (let k = 0; k < 10; k++) wire(scene, Array.from({ length: 25 }, (_, i) => globe((k / 10) * Math.PI * 2 + 0.2, -1.5 + (i / 24) * 3)), k % 2 ? pale : white, { faces: fromGlobe, part: balloon });
  for (const b of [-0.5, 0, 0.5]) wire(scene, circle(1, (a) => globe(a, b)), white, { faces: fromGlobe, part: balloon, closed: true });
  scene.add(box(Bn[0], Bn[1] - 0.68, Bn[2], 0.085, 0.06, 0.085, 0.01), (_x, y) => (y > Bn[1] - 0.64 ? white : blue), { part: balloon });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) wire(scene, [[Bn[0] + x * 0.08, Bn[1] - 0.62, Bn[2] + z * 0.08], [Bn[0] + x * 0.17, Bn[1] - 0.31, Bn[2] + z * 0.17]], white, { part: balloon });
  // A bulb for good ideas.
  const L: Vec3 = [2.82, 1.98, -0.2];
  const bulb = scene.part({ pivot: [L[0], L[1] + 0.8, L[2]], axis: [0, 0, 1], swing: 0.03 });
  wire(scene, [[L[0], L[1] + 0.38, L[2]], [L[0], L[1] + 0.8, L[2]]], white, { part: bulb, gap: 0.09 });
  const glass = kit.mat("bulb", { ...flatMat, surface: "light", gain: 1, glow: 0.7, group: 1 });
  new Drawing().spot(0, 0, 13, white).area(inPixels([[-9, 9], [9, 9], [5, 18], [-5, 18]]), white).spot(0, 0, 11.4, glass).area(inPixels([[-7.6, 9], [7.6, 9], [3.8, 17], [-3.8, 17]]), glass)
    .line(inPixels([[-3, 16], [-5, 3], [-2, -1], [0, 3], [2, -1], [5, 3], [3, 16]]), kit.mat("roof"), 1.3).fill([-5 * PIXEL, 18 * PIXEL], [5 * PIXEL, 25 * PIXEL], (_x, y) => (Math.round(y / PIXEL) % 2 ? white : deep))
    .put(scene, L, { part: bulb, light: [1, 1, 0, 0.8] });
  scene.lamp([L[0], L[1], L[2] + 0.1], { reach: 1.8, power: 1, group: 1, halo: 0.5 });

  // ── a pencil that goes wherever you point ──
  const P: Vec3 = [0.7, 0.03, 1.12];
  const pencil = scene.follower({ home: P, from: [-2.9, 0.03, P[2]], to: [2.9, 2.5, P[2] + 0.02], speed: 3.4 });
  const tilt = (y: number): Vec3 => [P[0] + y * 0.5, P[1] + y * 0.82, P[2] + y * 0.28];
  const writes = scene.part({ pivot: P, axis: [0, 0, 1], swing: 0.05, beats: 5, with: { who: pencil } });
  scene.add(together(pole(tilt(0), tilt(0.05), 0.01, 0.02)), kit.mat("black"), { part: writes });
  scene.add(pole(tilt(0.045), tilt(0.17), 0.018, 0.056), kit.mat("tip", { surface: "wood", gain: 1.1, glow: 0.4 }), { part: writes });
  scene.add(pole(tilt(0.165), tilt(0.92), 0.057, 0.057), (x, y, z) => ({ mat: kit.mat("pencil", { surface: "light", gain: 1, glow: 0.35 }), tone: (x - P[0]) * 0.86 - (y - P[1]) * 0.5 > 0.012 ? 0.76 : z > 0 ? 1 : 0.9 }), { part: writes });
  scene.add(pole(tilt(0.93), tilt(0.99), 0.06, 0.06), kit.mat("metal"), { part: writes });
  scene.add(pole(tilt(1), tilt(1.07), 0.055, 0.05), kit.mat("rubber", { surface: "cloth", gain: 1, glow: 0.3 }), { part: writes });

  const steam = burstOf(scene, { speed: 0.72, gravity: -0.1, seconds: 2.6, whole: true }, pictures(["  xxx  ", " x   x ", "x     x", "x     x", "x     x", " x   x ", "  xxx  "], { x: white }, [0, 1, 2, 3, 4].map((k) => ({ at: [spoutAt[0], spoutAt[1] + 0.3, 0.05] as Vec3, way: unit([-0.35 + 0.2 * k, 1, 0.1]), start: k * 0.2 })), 0.021));
  const fish = burstOf(scene, { who: pencil, at: P, speed: 0.75, gravity: -0.05, seconds: 3.4, whole: true }, pictures(["      xxxxx     ", "    xx     xx  x", "   x  x      xxx", "  x           xx", "   x         xxx", "    xx     xx  x", "      xxxxx     "], { x: white }, [{ at: [P[0] - 0.15, P[1] + 0.1, P[2] + 0.05], way: unit([-0.55, 1, 0]), start: 0 }], 0.034));

  // ── what a touch does ──
  const all = [head, lid, tub, tail, fluke, fin, lash, key, wheel, runs, guide, ...gears];
  scene.spot("Let the pencil draw a fish", { who: pencil, at: [P[0] + 0.24, P[1] + 0.4, P[2] + 0.13] }, 0.34, act.swing({ who: pencil }, 0.9, { turn: 0.25 }), act.burst(fish, 0.3));
  scene.spot("Let the whale wink", E, 0.17, act.go(lash, 0.7, { move: [0, 0, 0.07] }));
  scene.spot("Let the hamster run faster", W, 0.33, act.spin(wheel, 3, -4), act.swing(runs, 2.6, { turn: 0.2 }), ...gears.map((g, k) => act.spin(g, 3, k % 2 ? -2 : 2)));
  scene.spot("Let the whale blow steam rings", [spoutAt[0], spoutAt[1] + 0.12, 0], 0.2, act.burst(steam), act.hop(head, 0.3, 0.02));
  scene.spot("Wind up the whale", [K[0], K[1] + 0.3, K[2]], 0.24, act.spin(key, 1.8, 2), ...all.map((p) => act.hop(p, 1.5, 0.3, { after: 1.8 })));
  scene.spot("Flap the whale's tail fin", [T[0] + 0.38, T[1] + 0.22, T[2]], 0.42, act.swing(fluke, 2, { turn: 0.5 }), act.swing(fin, 2, { turn: -0.4 }));
  scene.spot("Switch the light bulb", L, 0.3, act.lamps(1), act.swing(bulb, 1.2, { turn: 0.12 }));
  scene.spot("Send the balloon round the whale", Bn, 0.42, act.spin(balloon, 9, 1));
  scene.spot("Draw a circle with the compasses", [C[0] + 0.17, 0.5, C[2]], 0.36, act.spin(legs, 2.4, 1));
  scene.spot("Slide the ruler", R, 0.42, act.go(ruler, 2.2, { move: [-1.1, 0, 0] }));
  const apart = 1.3;
  scene.spot("Open or close the whale's hull", [at(0.12, 0), at(0.85, 0)], 0.62, act.flip(lid, apart, { move: [0, 0.56, 0] }), act.flip(key, apart, { move: [0, 0.56, 0] }), act.flip(guide, apart, { move: [0, 0.5, 0] }), act.flip(head, apart, { move: [-0.44, 0, 0] }), act.flip(lash, apart, { move: [-0.44, 0, 0] }), act.flip(fin, apart, { move: [-0.36, -0.1, 0] }), act.flip(tail, apart, { move: [0.36, 0, 0] }), act.flip(fluke, apart, { move: [0.52, 0, 0] }));
  return scene;
}
