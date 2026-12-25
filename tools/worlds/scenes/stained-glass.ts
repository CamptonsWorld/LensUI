import { catOf, mouseOf, watching } from "../animals";
import { Drawing, inPixels, PIXEL } from "../drawing";
import { lathe, route } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, cone, cylinder, ellipsoid, flat, fract, melted, pole, ring, shape, sphere, together, type Vec3 } from "../shapes";

/** Five windows in a wall: how far apart they are, half their width, where they begin and where their arches do. */
const [APART, HALF, SILL, SPRING] = [1.08, 0.455, 0.55, 1.86];
const TAU = Math.PI * 2;
/** The Sun in the middle window: everything around it is cut in rays. */
const SUN: [number, number] = [0, 1.78];
/** How many places in a window light up by themselves, one above the other. */
const TALL = 5;

type Tint = "ruby" | "orange" | "amber" | "emerald" | "sapphire" | "sky" | "violet" | "white";
const windowAt = (x: number) => Math.max(-2, Math.min(2, Math.round(x / APART)));
/** Below 0 inside the opening of a window: straight sides, and a pointed arch on top. */
function opening(x: number, y: number): number {
  const u = Math.abs(x - windowAt(x) * APART);
  return y < SPRING ? Math.max(u - HALF, SILL - y) : flat(u + HALF, y - SPRING) - 2 * HALF;
}

const crescent = (x: number, y: number) => flat(x + 2.2, y - 2.02) < 0.2 && flat(x + 2.12, y - 2.08) > 0.165;
const seaAt = (x: number) => 1.02 + 0.03 * Math.sin(x * 5);
const hill = (x: number) => 1.3 + 0.16 * Math.cos((x + 1.1) * 2.6);
const castle = (x: number, y: number) => {
  const u = x + 1.1;
  return y > 1.2 && ((Math.abs(u) < 0.1 && y < 1.98) || (Math.abs(Math.abs(u) - 0.19) < 0.065 && y < 1.76) || (Math.abs(u) < 0.2 && y < 1.58));
};
const roofs = (x: number, y: number) => {
  const u = x + 1.1;
  return (y >= 1.98 && y < 2.22 && Math.abs(u) < 0.13 * (1 - (y - 1.98) / 0.24)) || (y >= 1.76 && y < 1.95 && Math.abs(Math.abs(u) - 0.19) < 0.09 * (1 - (y - 1.76) / 0.19));
};
const tower = (x: number, y: number) => Math.abs(x - 1.12) < 0.115 - 0.05 * (y - 1.1) && y > 1.05 && y < 1.94;
const lantern = (x: number, y: number) => Math.abs(x - 1.12) < 0.1 && y >= 1.94 && y < 2.08;
const cap = (x: number, y: number) => y >= 2.08 && y < 2.22 && Math.abs(x - 1.12) < 0.13 * (1 - (y - 2.08) / 0.16);
const crown = (x: number, y: number) => [[-0.2, 1.72, 0.17], [0.19, 1.7, 0.18], [-0.1, 2.0, 0.22], [0.15, 1.98, 0.2], [0.02, 2.2, 0.18]].some(([a, b, r]) => flat(x - 2.16 - a, y - b) < r);
/** Panes of all shapes, each around a place of its own: which one this place is nearest to. */
function shard(x: number, y: number, wide: number): number {
  const [i, j] = [Math.floor(x / wide), Math.floor(y / wide)];
  let [best, id] = [9, 0];
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const far = flat(x - (a + 0.2 + 0.6 * shadeOf(a + 40, b + 7)) * wide, y - (b + 0.2 + 0.6 * shadeOf(a + 71, b + 19)) * wide);
    if (far < best) [best, id] = [far, (a + 40) * 50 + b];
  }
  return id;
}
const trunk = (x: number, y: number) => Math.abs(x - 2.16 - 0.03 * Math.sin(y * 5)) < 0.045 + 0.05 * Math.max(0, 1.3 - y) && y > 0.98 && y < 1.75;

/** The pane a place belongs to and its colour. Panes with the same number are one piece of glass. */
function pane(x: number, y: number): { id: number; tint: Tint } {
  if (y < seaAt(x)) {
    const band = Math.max(0, Math.floor((seaAt(x) - y + 0.022 * Math.sin(x * 9 + y * 20)) / 0.12));
    const cut = Math.floor((x + 0.14 * (band % 2) + 3) / 0.3);
    return { id: 10000 + band * 100 + cut, tint: (["sky", "sapphire", "emerald"] as const)[(band + (cut % 3 === 0 ? 1 : 0)) % 3] };
  }
  if (roofs(x, y)) return { id: 20001 + Math.round((x + 1.1) * 6), tint: "ruby" };
  if (castle(x, y)) return { id: 20100 + Math.floor(y / 0.17) * 10 + Math.round((x + 1.1) / 0.19), tint: Math.abs(x + 1.1) < 0.036 && Math.abs(y - 1.74) < 0.06 ? "amber" : "white" };
  if (cap(x, y)) return { id: 20300, tint: "ruby" };
  if (lantern(x, y)) return { id: 20301, tint: "amber" };
  if (tower(x, y)) { const k = Math.floor((y - 1.05) / 0.15); return { id: 20310 + k, tint: k % 2 ? "ruby" : "white" }; }
  if (crown(x, y)) { const k = shard(x, y, 0.155); return { id: 30000 + k, tint: (["orange", "amber", "ruby", "orange", "emerald"] as const)[Math.floor(shadeOf(k, 5) * 4.99)] }; }
  if (trunk(x, y)) return { id: 20450 + Math.floor(y / 0.25), tint: "violet" };
  if (x < -0.54 && x > -1.7 && y < hill(x)) return { id: 20500 + Math.floor((x + 3) / 0.34) + (y < hill(x) - 0.13 ? 10 : 0), tint: y < hill(x) - 0.13 ? "sapphire" : "emerald" };
  if (x > 1.6 && y < 1.2 + 0.05 * Math.sin(x * 4)) return { id: 20600 + Math.floor((x + 3) / 0.36), tint: "emerald" };
  if (x > 0.7 && x < 1.55 && y < 1.16 - 0.9 * Math.max(0, Math.abs(x - 1.12) - 0.2)) return { id: 20620 + Math.floor((x + 3) / 0.3), tint: "violet" };
  if (crescent(x, y)) return { id: 20700, tint: "amber" };
  for (const [k, [a, b, r]] of [[-2.42, 1.6, 0.06], [-1.95, 1.62, 0.05], [-2.05, 2.42, 0.05], [-2.4, 2.28, 0.04], [-1.4, 2.2, 0.05], [-0.8, 2.16, 0.045]].entries()) if (Math.abs(x - a) + Math.abs(y - b) < r) return { id: 20710 + k, tint: "white" };
  const [dx, dy] = [x - SUN[0], y - SUN[1]];
  const r = flat(dx, dy);
  if (r < 0.2) return { id: 1, tint: "amber" };
  const ringNo = r < 0.4 ? 0 : r < 0.72 ? 1 : r < 1.15 ? 2 : r < 1.7 ? 3 : 4;
  const sector = Math.floor(fract(Math.atan2(dy, dx) / TAU + 1 / 40 + (ringNo % 2) / 40) * 20);
  const odd = (sector + ringNo) % 2;
  const tint: Tint = ringNo < 1 ? (odd ? "orange" : "amber") : ringNo < 2 ? (dx < 0 ? (odd ? "ruby" : "orange") : odd ? "white" : "amber") : dx < -1.65 ? (odd ? "sapphire" : "violet") : dx < 0 ? (odd ? "violet" : "ruby") : dx < 1.5 ? (odd ? "sky" : "white") : odd ? "sky" : "sapphire";
  return { id: 100 + ringNo * 40 + sector, tint };
}

export function stainedGlass(): Scene {
  const scene = new Scene("stained-glass", "Stained glass", { rock: "#6D6A7E", grass: "#1FA868", wall: "#EADBC2", roof: "#F07A2B", wood: "#6E4630", water: "#2456C9", light: "#FFC43A", pine: "#1B1A2B", cloth: "#D9263B", bloom: "#8A43C9", metal: "#4DB9E8", snow: "#FBF6EA" });
  scene.about = "One picture in five windows. The panes light up around your pointer, and their colours fall on the floor.";
  scene.words = "glass window windows church cathedral chapel colours light panes bird ship sun moon castle lighthouse tree cat mouse candles";
  scene.view = { yaw: 0.16, pitch: 0.2, distance: 17, target: [0, 1.32, 0.3] };
  scene.light = "night";
  scene.key = [-0.3, 0.55, 0.78];
  scene.lampColour = "#FFC680";
  scene.sky = skyLike("look-ember-coals", { stops: ["#08080F", "#12112A", "#241B49", "#46305F"], loop: 60 });
  const kit = new Kit(scene, 1163);
  const [white, black] = [kit.mat("white", { gain: 0.9, glow: 0.2 }), kit.mat("black")];
  const SURFACE = { ruby: "cloth", orange: "roof", amber: "light", emerald: "grass", sapphire: "water", sky: "metal", violet: "bloom", white: "snow" } as const;
  // Every colour turns pale at its own strength.
  const LIT = { ruby: 0.48, orange: 0.52, amber: 0.62, emerald: 0.7, sapphire: 0.66, sky: 0.7, violet: 0.6, white: 0.86 } as const;
  const [dim, bright] = [new Map<Tint, number>(), new Map<Tint, number>()];
  for (const tint of Object.keys(SURFACE) as Tint[]) {
    dim.set(tint, kit.mat(`dim ${tint}`, { surface: SURFACE[tint], gain: 0.56, glow: 0.32, grain: 0.03, soft: true }));
    bright.set(tint, kit.mat(tint, { surface: SURFACE[tint], gain: tint === "white" || tint === "amber" ? 1 : 1.2, glow: LIT[tint], grain: 0, soft: true }));
  }
  const lead = kit.mat("lead", { surface: "pine", gain: 0.7, grain: 0, soft: true });
  const stone = kit.mat("stone", { surface: "rock", gain: 0.86, glow: 0.06, grain: 0.06 });
  const wood = kit.mat("wood", { gain: 0.96 });

  // ── the wall with its five openings, and a floor of slabs ──
  const [W, TOP, DEEP] = [2.86, 3.02, 0.17];
  const cut = (x: number, y: number) => (y < SPRING || Math.abs(x) < 2.5 * APART ? opening(x, y) : 1);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(y - TOP / 2) - TOP / 2, Math.abs(z) - DEEP, -cut(x, y)) * 0.85, [0, TOP / 2, 0], flat(W, TOP / 2) + 0.2), (x, y, z, nx, ny, nz) => {
    if (nz < -0.5 || (z < -0.1 && Math.abs(nz) < 0.5 && Math.abs(x) < W - 0.02)) return null;
    // The stones around an arch are paler than the wall.
    if (cut(x, y) < 0.085) return { mat: stone, tone: 1.3 + 0.14 * Math.floor(fract(y / 0.36 + (Math.abs(x - windowAt(x) * APART) + 0.1) * 0.4) * 2) - (Math.abs(nz) < 0.5 ? 0.2 : 0) };
    const row = Math.floor(y / 0.23);
    return { mat: stone, tone: 0.82 + 0.2 * shadeOf(row, Math.floor((x + 3 + 0.31 * (row % 2)) / 0.5)) - (fract(y / 0.23) < 0.12 ? 0.2 : 0) + (ny > 0.5 ? 0.2 : 0) + 0 * nx };
  });
  scene.add(box(0, TOP + 0.045, 0.02, W + 0.07, 0.06, DEEP + 0.07, 0.02), (_x, _y, _z, _nx, _ny, nz) => (nz < -0.5 ? null : { mat: stone, tone: 1.25 }));
  scene.add(box(0, SILL - 0.05, 0.16, W - 0.02, 0.045, 0.09, 0.015), { mat: stone, tone: 1.34 });
  const FRONT = 1.72;
  scene.add(box(0, -0.07, (FRONT - 0.17) / 2, W + 0.06, 0.07, (FRONT + 0.17) / 2, 0.02), (x, _y, z, _nx, ny) => (ny < -0.5 ? null : ny < 0.5 ? { mat: stone, tone: 0.7 } : { mat: stone, tone: (Math.floor((x + 9) / 0.44) + Math.floor((z + 9) / 0.44)) % 2 ? 0.92 : 0.66 }));

  // ── the bird, cut from the same glass ──
  const Z = -0.02;
  const HOME: Vec3 = [-2.12, 1.52, Z + 0.03];
  const bird = scene.follower({ home: HOME, front: [1, 0, 0], from: [-2.5, 0.72, HOME[2]], to: [2.5, 2.32, HOME[2]], speed: 1.5, strolls: 7 });
  const glides = scene.part({ pivot: HOME, axis: [0, 0, 1], swing: 0.06, beats: 6, with: { who: bird } });
  const [white2, gold2] = [bright.get("white")!, bright.get("amber")!];
  const [fire, blaze] = [kit.mat("fire bird", { surface: "roof", gain: 0.98, glow: 0.4, grain: 0, soft: true }), kit.mat("tail", { surface: "cloth", gain: 0.84, glow: 0.36, grain: 0, soft: true })];
  const body = new Drawing()
    .area(inPixels([[-17, -2], [-8, 4], [3, 5], [9, 9], [14, 8], [16, 5], [12, 1], [5, -5], [-5, -5]]), (x, y) => (x + y * 1.4 > 6 * PIXEL ? gold2 : fire))
    .area(inPixels([[-17, -2], [-28, 4], [-26, -2], [-29, -8], [-15, -4]]), blaze)
    .area(inPixels([[15, 7], [21, 5], [15, 3]]), gold2);
  body.line(inPixels([[-17, -2], [-8, 4], [3, 5], [9, 9], [14, 8], [16, 5], [12, 1], [5, -5], [-5, -5], [-17, -2], [-28, 4], [-26, -2], [-29, -8], [-15, -4]]), lead, 1.5).line(inPixels([[-7, 3], [-3, -4]]), lead, 1.2);
  body.spot(12 * PIXEL, 6 * PIXEL, 1.1, lead);
  body.put(scene, HOME, { part: glides, size: 1.2, light: [0.66, 0.78, 0.2, 0], both: true });
  const flap = scene.part({ pivot: [HOME[0] - 0.02, HOME[1] + 0.03, HOME[2]], axis: [0, 0, 1], swing: 0.5, beats: 26, with: { who: bird } });
  const feather: [number, number][] = [[3, 1], [-3, 13], [-13, 23], [-18, 20], [-14, 10], [-9, 1]];
  const wing = new Drawing().area(inPixels(feather), (x, y) => (x * 0.6 + y > 9 * PIXEL ? blaze : gold2)).line(inPixels([...feather, feather[0]]), lead, 1.5).line(inPixels([[-1, 9], [-14, 13]]), lead, 1.1);
  wing.put(scene, [HOME[0] - 0.02, HOME[1] + 0.03, HOME[2] + 0.012], { part: flap, size: 1.2, light: [0.66, 0.78, 0.2, 0], both: true });

  // ── the glass: dim until somebody is near, and then its colours lie on the floor too ──
  const inside = (x: number, y: number) => cut(x, y) < 0.03;
  scene.add(box(0, 1.6, Z - 0.03, 2.7, 1.12, 0.026), (x, y, _z, _nx, _ny, nz) => (nz < 0.5 || !inside(x, y) ? null : { mat: dim.get(pane(x, y).tint)!, tone: 0.9 + 0.2 * shadeOf(pane(x, y).id, 3) }), { shadow: false });
  const step = 0.0145;
  for (let x = -2.68; x < 2.68; x += step) for (let y = SILL - 0.01; y < 2.68; y += step) {
    if (!inside(x, y)) continue;
    const { id } = pane(x, y);
    if (pane(x + step, y).id !== id || pane(x, y + step).id !== id || pane(x + step, y + step).id !== id) for (const d of [0, step]) scene.disc({ at: [x + d, y + d * 0.5, Z + 0.012], faces: [0, 0, 1], r: 0.0125, mat: lead, light: [0.9, 0.7, 0.2, 0.2] });
  }
  const high = (2.62 - SILL) / TALL;
  for (let w = -2; w <= 2; w++) for (let k = 0; k < TALL; k++) {
    const at: Vec3 = [w * APART, SILL + (k + 0.5) * high, Z];
    const part = scene.part({ pivot: at, near: { reach: 1.02, of: [bird], at, when: "near", stays: 0.7 } });
    scene.add(box(at[0], at[1], Z - 0.024, HALF + 0.03, high / 2, 0.026), (x, y, _z, _nx, _ny, nz) => (nz < 0.5 || !inside(x, y) ? null : { mat: bright.get(pane(x, y).tint)!, tone: 0.94 + 0.14 * shadeOf(pane(x, y).id, 3) }), { part, shadow: false });
    // Where its light falls.
    for (let x = at[0] - HALF; x <= at[0] + HALF; x += 0.046) for (let y = at[1] - high / 2; y < at[1] + high / 2; y += 0.092) if (inside(x, y)) scene.disc({ at: [x - 0.1 - 0.12 * (y - SILL), 0.012, 0.34 + 0.6 * (y - SILL)], faces: [0, 1, 0], r: 0.0285, mat: bright.get(pane(x, y).tint)!, tone: 0.8, part, light: [0.9, 0.9, 0.1, 0] });
  }

  // ── what moves in the picture: the Sun's flames, the ship, two fish ──
  const flames = scene.part({ pivot: [SUN[0], SUN[1], Z], axis: [0, 0, 1], turns: 1 });
  const sun = new Drawing();
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; const p = (r: number, b: number): [number, number] => [Math.cos(a + b) * r, Math.sin(a + b) * r]; sun.area([p(0.2, -0.2), p(0.34, 0.06), p(0.2, 0.2)], bright.get(k % 2 ? "orange" : "ruby")!).line([p(0.2, -0.2), p(0.34, 0.06), p(0.2, 0.2)], lead, 1.3); }
  sun.put(scene, [SUN[0], SUN[1], Z + 0.022], { part: flames, light: [0.66, 0.78, 0.2, 0] });
  const face = new Drawing().spot(0, 0, 13.4, lead).spot(0, 0, 12.2, gold2);
  for (const s of [-1, 1]) face.spot(s * 4.5 * PIXEL, 2.5 * PIXEL, 1.5, lead);
  face.curve(inPixels([[-5, -4], [0, -7], [5, -4]]), lead, 1.4);
  face.put(scene, [SUN[0], SUN[1], Z + 0.03], { light: [0.66, 0.78, 0.2, 0] });

  const SHIP: Vec3 = [0.02, 1.02, Z];
  const sails = scene.part({ pivot: SHIP, axis: [0, 0, 1], swing: 0.09, beats: 4, move: [0, 0.018, 0], near: { reach: 0.6, turn: 0.06 } });
  const ship = new Drawing();
  const hull: [number, number][] = [[-24, 4], [-18, -8], [16, -8], [25, 5], [12, 1], [-14, 1]];
  ship.area(inPixels(hull), (_x, y) => bright.get(y > -3 * PIXEL ? "ruby" : "orange")!).line(inPixels([...hull, hull[0]]), lead, 1.5).line(inPixels([[-19, -3.4], [20, -3.4]]), lead, 1.1);
  for (const [x, w, h] of [[-9, 9, 21], [8, 8, 17]]) {
    const cloth: [number, number][] = [[x, 4], [x - w, 6], [x - w * 0.8, h], [x + w * 0.6, h], [x + w, 6]];
    ship.area(inPixels(cloth), (_px, y) => bright.get(y > (h * 0.62) * PIXEL ? "amber" : "white")!).line(inPixels([...cloth, cloth[0]]), lead, 1.4).line(inPixels([[x, 1], [x, h + 5]]), lead, 1.3).area(inPixels([[x, h + 5], [x + 7, h + 3], [x, h + 1]]), bright.get("ruby")!);
  }
  ship.put(scene, [SHIP[0], SHIP[1] + 0.02, Z + 0.036], { part: sails, light: [0.66, 0.78, 0.2, 0] });
  const shoal = ([[-2.12, 0.76, "orange", 1], [1.2, 0.74, "amber", -1], [2.2, 0.84, "ruby", 1]] as [number, number, Tint, number][]).map(([x, y, tint, s], i) => {
    const part = scene.part({ pivot: [x, y, Z], axis: [0, 0, 1], swing: 0.12, move: [0.1 * s, 0.015, 0], beats: 2 + (i % 2), start: i * 1.7, near: { reach: 0.4, at: [x, y, Z], move: [s * 0.1, 0.05, 0] } });
    const fish = new Drawing();
    const line: [number, number][] = [[14, 0], [6, 6], [-5, 5], [-10, 1], [-18, 7], [-16, 0], [-18, -7], [-10, -1], [-5, -5], [6, -6]];
    fish.area(inPixels(line.map(([a, b]) => [a * s, b])), bright.get(tint)!).line(inPixels([...line, line[0]].map(([a, b]) => [a * s, b])), lead, 1.4).line(inPixels([[2 * s, 5], [4 * s, 0], [2 * s, -5]]), lead, 1.1).spot(8.4 * s * PIXEL, 1.6 * PIXEL, 1.1, lead);
    fish.put(scene, [x, y, Z + 0.03], { part, light: [0.66, 0.78, 0.2, 0] });
    return part;
  });

  // ── below the windows: a cat in the colours, a mouse with a cloth, candles ──
  const C: Vec3 = [0.95, 0.075, 1.18];
  scene.add(melted(0.02, box(C[0], 0.04, C[2], 0.32, 0.03, 0.2, 0.03)), { mat: bright.get("ruby")!, tone: 0.6 });
  const fur = kit.mat("fur", { surface: "wall", gain: 0.86, glow: 0.16, grain: 0.06 });
  const eyes = kit.mat("eyes", { surface: "light", gain: 1.1, glow: 0.4, grain: 0 });
  const cat = catOf(kit, { coat: fur, marks: black, pattern: "plain", eyes, pose: "loaf" });
  const nap = watching(scene, cat, C, { yaw: -0.2, size: 1.0, most: 0.95 });

  const L: Vec3 = [-1.62, 0, 0.36];
  const ladder = new Thing();
  for (const s of [-1, 1]) ladder.add(pole([s * 0.13, 0, 0.2], [s * 0.1, 1.42, -0.12], 0.024), { mat: wood, tone: 1.2 });
  for (let k = 0; k < 7; k++) { const u = 0.1 + k * 0.13; ladder.add(pole([-0.125 + 0.02 * u, 1.42 * u, 0.2 - 0.32 * u], [0.125 - 0.02 * u, 1.42 * u, 0.2 - 0.32 * u], 0.018), { mat: wood, tone: 1.4 }); }
  scene.put(ladder, L);
  const M: Vec3 = [L[0], 0.92, L[2] + 0.06];
  const cleans = scene.part({ pivot: M, axis: [0, 0, 1], swing: 0.12, beats: 9 });
  const grey = kit.mat("grey", { surface: "metal", gain: 0.8, glow: 0.12 });
  scene.put(mouseOf({ white, pink: bright.get("ruby")!, black }, grey, { small: true, cap: bright.get("amber")!, scarf: bright.get("ruby")!, apron: true, tail: 1 }), M, { yaw: 0.35, size: 1.16, part: cleans });
  const cloth = scene.part({ pivot: [M[0] + 0.1, M[1] + 0.2, M[2]], axis: [0, 0, 1], swing: 0.5, beats: 18 });
  scene.add(melted(0.01, pole([M[0] + 0.05, M[1] + 0.17, M[2] + 0.06], [M[0] + 0.2, M[1] + 0.34, M[2] - 0.02], 0.024), box(M[0] + 0.23, M[1] + 0.37, M[2] - 0.04, 0.07, 0.05, 0.02, 0.015)), (x) => ({ mat: x > M[0] + 0.15 ? white : grey, tone: 1 }), { part: cloth });
  scene.add(lathe([L[0] + 0.42, 0, L[2] + 0.1], [[0, 0.09], [0.02, 0.1], [0.18, 0.125], [0.2, 0.13]]), { mat: grey, tone: 1 });
  scene.add(cylinder(L[0] + 0.42, 0.17, L[2] + 0.1, 0.11, 0.012), { mat: bright.get("sky")!, tone: 1 }, { shadow: false });

  const H: Vec3 = [2.2, 0, 0.72];
  const LOW = 0.44;
  scene.add(together(cylinder(H[0], 0.03, H[2], 0.17, 0.028, 0.012), pole([H[0], 0.03, H[2]], [H[0], LOW, H[2]], 0.026), pole([H[0] - 0.42, LOW, H[2]], [H[0] + 0.42, LOW, H[2]], 0.024), sphere(H[0], 0.24, H[2], 0.05)), { mat: grey, tone: 0.8 });
  const candles = scene.part({ pivot: [H[0], LOW + 0.18, H[2]], move: [0.006, 0.01, 0], beats: 23 });
  for (let k = -3; k <= 3; k++) {
    const [x, tall] = [H[0] + k * 0.135, 0.17 + 0.05 * (3 - Math.abs(k))];
    scene.add(together(cylinder(x, LOW + 0.025, H[2], 0.042, 0.012), cylinder(x, LOW + 0.03 + tall / 2, H[2], 0.03, tall / 2, 0.008)), (_x, y) => (y < LOW + 0.04 ? { mat: grey, tone: 0.9 } : { mat: white, tone: 1.05 }));
    scene.add(melted(0.012, sphere(x, LOW + 0.065 + tall, H[2], 0.024), cone(x, LOW + 0.1 + tall, H[2], 0.02, 0.002, 0.045)), kit.mat("ember"), { part: candles, shadow: false });
  }
  scene.lamp([H[0], LOW + 0.38, H[2] + 0.05], { reach: 1.5, power: 0.7, group: 1, halo: 0.34 });
  // A rope that hangs down from the bells.
  const R: Vec3 = [-2.56, 0.62, 0.62];
  const rope = scene.part({ pivot: [R[0], 2.9, R[2]], axis: [0, 0, 1], swing: 0.012, beats: 3 });
  scene.add(shape((x, y, z) => Math.max(flat(x - R[0], z - R[2]) - 0.02, Math.abs(y - 1.74) - 1.14), [R[0], 1.74, R[2]], 1.16), (_x, y) => ({ mat: fur, tone: fract(y / 0.075) < 0.5 ? 1 : 0.72 }), { part: rope });
  scene.add(melted(0.02, ellipsoid(R[0], R[1] + 0.12, R[2], 0.034, 0.17, 0.034), ring(R[0], R[1] - 0.05, R[2], 0.024, 0.02)), (_x, y) => ({ mat: bright.get(fract(y / 0.12) < 0.5 ? "ruby" : "sapphire")!, tone: 0.8 }), { part: rope });

  const shine = scene.burst({ at: [M[0] + 0.24, M[1] + 0.4, M[2] + 0.02], count: 22, mat: white2, r: 0.016, speed: 0.6, gravity: 0.4, seconds: 1.1, spread: 0.9, way: [0, 0.4, 1] });

  // ── what a touch does ──
  const tour = route(scene, bird, [[-2.2, 1.9, HOME[2]], [-1.1, 1.2, HOME[2]], [0, 2.2, HOME[2]], [1.1, 1.2, HOME[2]], [2.2, 2.1, HOME[2]], [2.1, 0.95, HOME[2]], [0, 1.1, HOME[2]], [-2.1, 1.0, HOME[2]], HOME]);
  scene.spot("Pull the bell rope", [R[0], R[1] + 0.2, R[2]], 0.3, act.go(rope, 1.1, { move: [0, -0.24, 0] }), act.go(rope, 1.1, { move: [0, -0.2, 0], after: 1 }), ...tour.acts.map((a) => ({ ...a, after: a.after + 0.4 })), act.hop(nap, 0.5, 0.05, { after: 0.6 }));
  scene.spot("Loop the glass bird", { who: bird, at: HOME }, 0.28, act.spin({ who: bird, through: [HOME[0], HOME[1] + 0.18, HOME[2]], along: [0, 0, 1] }, 1.2, 1));
  scene.spot("Spin the flames of the Sun", [SUN[0], SUN[1], Z], 0.36, act.spin(flames, 3, 1));
  scene.spot("Rock the ship", [SHIP[0], SHIP[1] + 0.12, Z], 0.3, act.swing(sails, 3, { turn: 0.36 }));
  scene.spot("Let the fish jump", [1.2, 0.78, Z], 0.26, ...shoal.map((p, i) => act.bow(p, 1, [[0.2, 0.42, 0], [-0.2, 0.4, 0], [0.12, 0.34, 0]][i] as Vec3, 0.2 * i)));
  scene.spot("Let the mouse polish a pane", [M[0] + 0.05, M[1] + 0.2, M[2]], 0.3, act.swing(cloth, 1.4, { turn: 0.7 }), act.burst(shine, 0.3), act.hop(cleans, 0.4, 0.05, { after: 0.9 }));
  scene.spot("Pat the cat", [C[0], 0.22, C[2]], 0.3, act.hop(nap, 0.6, 0.09), act.swing(nap, 1.4, { turn: 0.3, after: 0.5 }));
  scene.spot("Light or put out the candles", [H[0], LOW + 0.2, H[2]], 0.42, act.lamps(1));
  return scene;
}
