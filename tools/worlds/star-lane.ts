/**
 * A lane through space across several screens (line.ts). A caravan of odd wagons goes to the right in front,
 * between two rows of lights, a comet flies to the left behind every place, and a rabbit rides its rocket to
 * the pointer (leads.ts). Nothing here has ground under it, so a place is whatever floats beside the lane.
 */
import { DISC, type WorldAct } from "../../src/studio/backdrop/engine/world-file";
import { critterOf } from "./critters";
import type { Kit } from "./kit";
import { rocketRabbit } from "./leads";
import { LINE, stage } from "./line";
import { act, type Scene, Thing } from "./sculpt";
import { box, cylinder, ellipsoid, flat, fract, gable, melted, mix, noise, pole, shape, sphere, tipped, together, uneven, type Vec3 } from "./shapes";
import { skyLike } from "./skies";

/** What every place on the lane is made of. A place may give `grass`, `roof`, `wood` and `bloom` other colours:
 *  nothing that passes wears those. */
export const COLOURS = { rock: "#8E80CC", grass: "#7CC36A", wall: "#FFF0DC", roof: "#E58A4E", wood: "#A9714B", water: "#4FB4E8", light: "#FFD36B", pine: "#35A583", cloth: "#E8474F", bloom: "#FF8FC4", metal: "#A9B2D0", snow: "#F2F6FF" } as const;

/** How high and how far back the caravan and the comet pass. Leave the caravan's way free from -0.1 to 0.8. */
export const LANE = { caravan: { y: 0.02, z: 1.08 }, comet: { y: 2.0, z: -1.6 } } as const;
/** They start and stop this far from the middle, out of sight. */
const OUT = { caravan: 7.9, comet: 9 };
const CARAVAN_S = 12;
const COMET_S = 6.4;
/** Half the length of the caravan, and how far the comet's tail reaches behind its head. */
const HALF = 2.05;
const TAIL = 3.4;

/** What the lane is made of. A place uses the same, and has 17 materials left for its own. */
const matsOf = (kit: Kit) => ({
  red: kit.mat("tug", { surface: "cloth", gain: 1.02, glow: 0.34, grain: 0.03 }),
  cream: kit.mat("cream", { surface: "wall", gain: 1.02, glow: 0.62, grain: 0.03 }),
  steel: kit.mat("steel", { surface: "metal", gain: 1.06, glow: 0.5, grain: 0.03 }),
  dark: kit.mat("dark blue", { surface: "rock", gain: 0.74, glow: 0.34, grain: 0.04 }),
  gold: kit.mat("gold", { surface: "light", gain: 0.98, glow: 0.6, grain: 0.03 }),
  leaf: kit.mat("leaf green", { surface: "pine", gain: 1.2, glow: 0.62, grain: 0.06 }),
  white: kit.mat("white", { surface: "snow", gain: 0.98, glow: 0.74, grain: 0.02 }),
  blue: kit.mat("tank", { surface: "water", gain: 1, glow: 0.52, grain: 0.02 }),
  rose: kit.mat("nose", { surface: "bloom", gain: 0.9, glow: 0.5, grain: 0.03 }),
  stone: kit.mat("rubble", { surface: "rock", gain: 0.94, glow: 0.22, grain: 0.2 }),
  black: kit.mat("black"),
  lit: kit.mat("lit"),
  // These shine by themselves and have no outline.
  glass: kit.mat("glass", { surface: "water", gain: 1.5, glow: 0.62, grain: 0.02, soft: true }),
  ice: kit.mat("ice", { surface: "water", gain: 1.1, glow: 0.8, grain: 0.06, soft: true }),
  comet: kit.mat("comet", { surface: "snow", gain: 1, glow: 0.96, grain: 0, soft: true }),
});
export type LaneMats = ReturnType<typeof matsOf>;

/** What hovers has a cold light under it. */
export function hover(t: Thing, mat: number, x: number, y: number, half: number, deep: number): void {
  for (let u = -half; u <= half; u += 0.024) for (const s of [0, 1]) t.disc({ at: [x + u, y - s * 0.02, deep], faces: [0, -0.2, 1], r: (0.0165 - 0.005 * s) * (1 - 0.6 * (u / half) ** 4), mat, tone: 1.1 - 0.35 * s - 0.4 * (u / half) ** 2, light: [1, 0.8, 0, 0] });
}

/** An arch of thin glass, seen from the front: half a circle that bulges towards the viewer by `side` (0 to 1). */
export function arch(t: Thing, mat: number, at: Vec3, r: number, side: number, tone = 1): void {
  const n = Math.ceil((Math.PI * r) / 0.0145);
  for (let i = 0; i <= n; i++) {
    const a = (Math.PI * i) / n;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    t.disc({ at: [at[0] + r * c * Math.sqrt(1 - side * side), at[1] + r * s, at[2] + r * side * Math.abs(c)], faces: [0, 0.2, 1], r: 0.0115, mat, tone, light: [1, 0.9, 0, 0] });
  }
}

/** The caravan, heading for +x: a tug with a frog at the wheel, a garden under glass, a fish tank, a house, and a small planet tied down with ropes. */
function caravan(kit: Kit, { red, cream, steel, dark, gold, leaf, white, blue, black, lit, glass, ice }: LaneMats): { tug: Thing; wagons: Thing[] } {
  const EVEN: [number, number, number, number] = [0.9, 0.8, 0, 0];
  // ── the tug ──
  const tug = new Thing();
  const hull = melted(0.05, ellipsoid(1.5, 0.23, 0, 0.5, 0.2, 0.19), ellipsoid(1.18, 0.22, 0, 0.2, 0.17, 0.17));
  tug
    .add(shape((x, y, z) => Math.max(hull.dist(x, y, z), 1.03 - x), hull.centre, hull.reach), (x, y) => (Math.abs(y - 0.17) < 0.02 ? { mat: gold, tone: 1.05 } : y < 0.17 ? { mat: cream, tone: 1 } : { mat: red, tone: x > 1.83 ? 1.24 : 1.04 }))
    .add(box(1.24, 0.38, 0, 0.12, 0.045, 0.1, 0.02), { mat: dark, tone: 1 })
    .add(pole([1.17, 0.4, 0], [1.17, 0.58, 0], 0.04, 0.058), (_x, y) => ({ mat: y > 0.55 ? gold : black, tone: 1.1 }))
    .add(sphere(1.99, 0.25, 0, 0.048), { mat: lit, tone: 0.95 }, { shadow: false })
    .add(together(...[-1, 1].map((s) => tipped(box(1.12, 0.16, s * 0.2, 0.11, 0.018, 0.09, 0.012), [1.12, 0.16, s * 0.14], [1, 0, 0], -s * 0.5))), { mat: red, tone: 0.86 })
    .lamp([2.02, 0.25, 0.06], { reach: 0.5, power: 0.6, halo: 0.2 });
  hover(tug, ice, 1.5, -0.045, 0.32, 0.1);
  for (const x of [1.36, 1.72]) {
    tug.add(tipped(cylinder(x, 0.29, 0.172, 0.052, 0.012, 0.004), [x, 0.29, 0.172], [1, 0, 0], Math.PI / 2 - 0.3), (X, y) => (flat(X - x, y - 0.29) > 0.034 ? { mat: gold, tone: 1 } : { mat: lit, tone: 1 }));
  }
  // The frog looks out of a glass bubble.
  const frog = critterOf(kit, "frog", { fur: leaf, pale: cream, coat: white, sits: true, hat: ["cap", red] });
  tug.with(frog.body, [1.52, 0.36, 0], Math.PI / 2 - 0.5, 0.62).with(frog.head, [1.52, 0.36 + frog.neck[1] * 0.62, 0], Math.PI / 2 - 0.65, 0.74);
  for (let i = 0; i <= 46; i++) {
    const a = -0.35 + (i / 46) * (Math.PI + 0.7);
    tug.disc({ at: [1.53 + 0.19 * Math.cos(a), 0.5 + 0.185 * Math.sin(a), 0.03], faces: [0, 0.2, 1], r: 0.0115, mat: glass, light: EVEN });
    if (i > 30 && i < 39) tug.disc({ at: [1.53 + 0.145 * Math.cos(a), 0.5 + 0.14 * Math.sin(a), 0.1], faces: [0, 0.2, 1], r: 0.013, mat: glass, tone: 1.3, light: EVEN });
  }
  // It puffs stars.
  const star = ["..x..", ".xxx.", "xxxxx", ".xxx.", "..x.."];
  for (let k = 0; k < 6; k++) {
    const [x, y, size] = [1.1 - 0.23 * k - 0.012 * k * k, 0.68 + 0.05 * k + 0.02 * Math.sin(k * 2.1), 0.011 + 0.0016 * k];
    star.forEach((row, j) => [...row].forEach((c, i) => c === "x" && tug.disc({ at: [x + (i - 2) * size, y + (2 - j) * size, 0.02], faces: [0, 0.2, 1], r: size * 0.92, mat: gold, tone: 1.25 - 0.07 * k, light: EVEN })));
  }

  // ── the wagons: a deck with a bar to the next one, and what stands on it ──
  const W = 0.31;
  const deck = (x: number): Thing => {
    const t = new Thing()
      .add(box(x, 0.03, 0, W, 0.036, 0.175, 0.016), (_x, y) => ({ mat: y > 0.045 ? steel : dark, tone: 1.05 }))
      .add(pole([x + W - 0.02, 0.04, 0], [x + W + 0.12, 0.04, 0], 0.017), black);
    for (const s of [-1, 1]) t.add(sphere(x + s * (W - 0.03), 0.034, 0.18, 0.021), { mat: s > 0 ? lit : red, tone: s > 0 ? 0.8 : 1.15 }, { shadow: false });
    hover(t, ice, x, -0.045, 0.23, 0.13);
    return t;
  };
  const X = [0.65, -0.07, -0.79, -1.51];

  const garden = deck(X[0]);
  garden.add(ellipsoid(X[0], 0.06, 0, 0.24, 0.05, 0.14), { mat: leaf, tone: 0.84 }).add(pole([X[0] - 0.03, 0.07, 0], [X[0] - 0.02, 0.22, 0], 0.022, 0.016), dark);
  garden.add(together(sphere(X[0] - 0.02, 0.27, 0, 0.09), sphere(X[0] - 0.1, 0.22, 0.02, 0.062), sphere(X[0] + 0.06, 0.225, 0.02, 0.064)), (x, y, z) => ({ mat: leaf, tone: 1.1 + 0.3 * noise(x * 16, y * 16, z * 16) }));
  for (const [x, y] of [[-0.09, 0.24], [0.0, 0.3], [0.07, 0.24], [-0.02, 0.21]]) garden.disc({ at: [X[0] + x, y, 0.098], faces: [0, 0.2, 1], r: 0.0165, mat: red, light: EVEN });
  for (const [x, z, m] of [[0.13, 0.08, red], [0.17, 0.05, gold], [-0.17, 0.07, white], [0.1, 0.11, white], [-0.13, 0.1, gold]] as const) garden.disc({ at: [X[0] + x, 0.115, z], faces: [0, 0.5, 1], r: 0.017, mat: m, light: EVEN });
  arch(garden, glass, [X[0], 0.075, 0.02], 0.275, 0);
  arch(garden, glass, [X[0], 0.075, 0.02], 0.275, 0.86, 0.8);

  const tank = deck(X[1]);
  tank.add(box(X[1], 0.21, 0, 0.245, 0.13, 0.12, 0.006), (_x, y, _z, _nx, ny) => ({ mat: blue, tone: ny > 0.7 ? 1.5 : 0.86 + 0.9 * (y - 0.1) }));
  for (const sx of [-1, 1]) for (const z of [-0.125, 0.125]) tank.add(pole([X[1] + sx * 0.248, 0.06, z], [X[1] + sx * 0.248, 0.375, z], 0.0165), steel, { shadow: false });
  for (const [y, z] of [[0.375, 0.125], [0.375, -0.125], [0.075, 0.13]]) tank.add(pole([X[1] - 0.248, y, z], [X[1] + 0.248, y, z], 0.0165), steel, { shadow: false });
  const fish = [".....ooo.....", "o..ooooooo...", "oo.oowooooo..", "oooowwoookoo.", "ooooowoooooo.", "oo.oowooooo..", "o..ooooooo...", ".....oo......"];
  fish.forEach((row, j) => [...row].forEach((c, i) => c !== "." && tank.disc({ at: [X[1] - 0.11 + i * 0.0165, 0.27 - j * 0.0165, 0.128], faces: [0, 0.1, 1], r: 0.0128, mat: c === "w" ? white : c === "k" ? black : red, tone: 1.15, light: EVEN })));
  for (const [x, y] of [[0.14, 0.25], [0.155, 0.29], [0.135, 0.32]]) tank.disc({ at: [X[1] + x, y, 0.128], faces: [0, 0.1, 1], r: 0.0105, mat: white, light: EVEN });
  for (const [x, h] of [[-0.19, 0.17], [-0.16, 0.11], [0.19, 0.13]]) for (let y = 0.09; y < 0.09 + h; y += 0.013) tank.disc({ at: [X[1] + x + 0.012 * Math.sin(y * 40), y, 0.129], faces: [0, 0.1, 1], r: 0.0115, mat: leaf, tone: 1.2, light: EVEN });

  const house = deck(X[2]);
  const H = X[2];
  house
    .add(box(H, 0.19, 0, 0.2, 0.13, 0.125, 0.008), { mat: cream, tone: 1.02 })
    .add(gable(H, 0.315, 0, 0.245, 0.17, 0.16, 0.02), (x, y) => ({ mat: red, tone: fract(y / 0.045) < 0.24 ? 0.8 : 0.98 + 0.12 * (Math.round((x - H) / 0.05) % 2) }))
    .add(box(H + 0.12, 0.43, 0.02, 0.03, 0.08, 0.03, 0.006), { mat: dark, tone: 1.2 })
    .add(box(H - 0.11, 0.15, 0.128, 0.042, 0.085, 0.012, 0.004), { mat: dark, tone: 1.05 })
    .add(box(H + 0.05, 0.128, 0.142, 0.085, 0.016, 0.02, 0.006), { mat: leaf, tone: 1.1 });
  for (const x of [0.012, 0.088]) for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) house.disc({ at: [H + x + (i - 1.5) * 0.0145, 0.2 + (j - 2) * 0.0145, 0.13], faces: [0, 0.1, 1], r: 0.0115, mat: lit, tone: 1 });
  for (const [x, m] of [[-0.02, red], [0.03, white], [0.075, red], [0.12, white]] as const) house.disc({ at: [H + x, 0.154, 0.158], faces: [0, 0.3, 1], r: 0.0145, mat: m, light: EVEN });

  const planet = deck(X[3]);
  const P: Vec3 = [X[3], 0.255, 0];
  planet
    .add(sphere(...P, 0.165), (x, y) => ({ mat: fract((y + 0.18 * (x - P[0])) / 0.085) < 0.42 ? cream : gold, tone: 1 }))
    .add(tipped(shape((x, y, z) => Math.max(Math.abs(flat(x - P[0], z) - 0.245) - 0.042, Math.abs(y - P[1]) - 0.014), P, 0.3), P, [0, 0, 1], 0.32), (x, _y, z) => ({ mat: Math.abs(flat(x - P[0], z) - 0.245) < 0.012 ? dark : glass, tone: 0.92 }));
  for (const s of [-1, 1]) for (let u = 0; u <= 1; u += 0.05) planet.disc({ at: [P[0] + s * (0.27 - 0.2 * u), 0.07 + 0.3 * u, 0.13 + 0.045 * Math.sin(u * 3)], faces: [0, 0.2, 1], r: 0.0105, mat: white, light: EVEN });
  planet.add(pole([P[0] - W + 0.03, 0.06, 0], [P[0] - W + 0.03, 0.36, 0], 0.017), steel);
  for (let x = 0; x < 0.1; x += 0.0135) for (let y = 0; y < 0.075; y += 0.0135) planet.disc({ at: [P[0] - W + 0.02 - x, 0.35 - y - 0.012 * Math.sin(x * 40), 0.01], faces: [0, 0.1, 1], r: 0.0115, mat: red, tone: 1.1, light: EVEN });
  return { tug, wagons: [garden, tank, house, planet] };
}

/** A comet, heading for -x: its head is at (0, 0, 0). */
function comet(kit: Kit, { comet: snow, ice, gold }: LaneMats): Thing {
  const { rnd } = kit;
  const t = new Thing().add(uneven(sphere(0, 0, 0, 0.135), 0.03, 14, 4), { mat: snow, tone: 1.1 }, { shadow: false }).lamp([-0.02, 0, 0.1], { reach: 0.8, power: 0.7, halo: 0.42 });
  // The tail: a white thread down its middle, blue around it, thinner and darker the further it is.
  for (let i = 0; i < 1700; i++) {
    const u = rnd() ** 1.25;
    const a = rnd() * Math.PI * 2;
    const wide = Math.sqrt(rnd()) * (0.1 + 0.34 * u ** 0.8);
    if (rnd() < u * 0.6) continue;
    // Every third grain belongs to a second tail, which bends up.
    const bent = i % 3 === 0;
    const at: Vec3 = [0.03 + TAIL * u * (bent ? 0.78 : 1), Math.sin(a) * wide * 0.7 + (bent ? 0.42 * u * u : -0.04 * u), Math.cos(a) * wide * 0.4];
    t.disc({ at, faces: [0, 0.2, 1], r: mix(0.03, 0.0115, u) * kit.between(0.6, 1.1), mat: wide < 0.05 + 0.03 * u ? snow : i % 7 === 0 ? gold : ice, tone: mix(1.2, 0.5, u) * kit.between(0.86, 1.1), light: [1, 0.9, 0, 0] });
  }
  return t;
}

/** What a place needs to know of the two that pass, and where somebody touches the lane to call them. */
export interface StarLane {
  /** Seconds after the caravan sets off until its tug is at `x`, and until its last wagon has left there. It comes from the left. */
  caravanAt(x: number): number;
  caravanGone(x: number): number;
  /** The same for the head of the comet, which comes from the right. */
  cometAt(x: number): number;
  /** The rabbit on its rocket, for what answers when it flies past. */
  rabbit: number;
  mats: LaneMats;
  /** The two things to touch that call them. What goes with each of them at this place comes along. */
  calls(caravan: WorldAct[], comet: WorldAct[]): void;
}

/** Lays the lane through a scene: its camera, its sky, its lights, small rocks that float about, and the two that pass. */
export function starLane(scene: Scene, kit: Kit, o: { rocks?: (x: number, y: number) => boolean } = {}): StarLane {
  stage(scene, 0.26);
  scene.key = [-0.42, 0.62, 0.66];
  scene.light = "night";
  scene.lampColour = "#FFE0A8";
  scene.sky = skyLike("nature-orbit-dawn", {
    stops: [{ pos: 0, color: "#150F3C" }, { pos: 0.07, color: "#1C1652" }, { pos: 0.2, color: "#28388F" }, { pos: 0.42, color: "#2F8FC6" }, { pos: 0.64, color: "#7CEFE2" }, { pos: 1, color: "#F6FFF6" }],
    handles: [{ x: 0.42, y: 0.5 }],
    params: { a: 1.45, b: 0.85 },
    loop: 40,
  });
  const mats = matsOf(kit);
  const { lit, ice, stone, steel } = mats;

  // ── the lights: they run along the lane ──
  for (let k = 0; k < 8; k++) {
    const x = -5.25 + 1.5 * k;
    const buoy = new Thing()
      .add(ellipsoid(0, 0, 0, 0.05, 0.036, 0.05), { mat: steel, tone: 1.1 }, { shadow: false })
      .add(sphere(0, 0.052, 0, 0.03), { mat: k % 2 ? lit : ice, tone: k % 2 ? 0.86 : 1.2 }, { shadow: false })
      .disc({ at: [0, -0.045, 0.02], faces: [0, 0, 1], r: 0.0165, mat: ice, light: [1, 0.8, 0, 0] });
    scene.put(buoy, [x, -0.3 + 0.03 * Math.sin(k * 2.2), 1.44], { size: 1.1 });
  }
  for (let x = -LINE.half; x < LINE.half; x += 0.33) for (const [z, y] of [[1.36, -0.2], [0.82, -0.2]]) for (const dx of [0, 0.022, 0.044]) scene.disc({ at: [x + dx, y, z], faces: [0, 0.3, 1], r: 0.0118, mat: dx ? lit : ice, tone: 0.86, moves: DISC.twinkle, start: fract(1 - x / 3), light: [1, 1, 1, 0] });

  // ── rocks ──
  for (let i = 0; i < 46; i++) {
    const [x, y, z] = [-LINE.half + 11.6 * fract(i * 0.618 + 0.13), mix(-1.15, -0.35, kit.rnd()), mix(-1.7, 0.6, kit.rnd())];
    const r = 0.035 + 0.12 * kit.rnd() ** 2.4;
    if (o.rocks && !o.rocks(x, y)) continue;
    scene.add(uneven(ellipsoid(x, y, z, r * 1.25, r * 0.9, r), r * 0.4, 5 / r, i + 1), (X, Y, Z) => ({ mat: stone, tone: 0.92 + 0.3 * noise(X * 12, Y * 12, Z * 12) }), { sway: () => 0.35, shadow: false });
  }

  // ── the two that pass ──
  const { tug, wagons } = caravan(kit, mats);
  const [y, z] = [LANE.caravan.y, LANE.caravan.z];
  const parts = [tug, ...wagons].map((thing, i) => {
    const part = scene.part({ away: true, move: [0, 0.022, 0], beats: 9, start: (-i * 1.2 + 12) % 6 });
    scene.put(thing, [0, y, z], { part });
    return part;
  });
  const flies = scene.part({ away: true, move: [0, 0.02, 0], beats: 12 });
  scene.put(comet(kit, mats), [0, LANE.comet.y, LANE.comet.z], { part: flies });
  const dust = scene.burst({ at: [0.4, LANE.comet.y - 0.25, LANE.comet.z + 0.3], count: 110, mat: [mats.comet, ice, mats.gold], r: 0.02, speed: 0.9, gravity: 0.75, seconds: 3.4, wide: 1.9, up: 0.1, light: [1, 0.9, 0, 0] });
  const rabbit = rocketRabbit(scene, kit, mats);
  const pace = { caravan: (2 * OUT.caravan) / CARAVAN_S, comet: (2 * OUT.comet) / COMET_S };
  const cometAt = (x: number) => (OUT.comet - x) / pace.comet;
  return {
    caravanAt: (x) => (x + OUT.caravan - HALF) / pace.caravan,
    caravanGone: (x) => (x + OUT.caravan + HALF) / pace.caravan,
    cometAt,
    rabbit: rabbit.who,
    mats,
    calls(caravans, comets) {
      const way = (y: number, z: number): [Vec3, Vec3] => [[-LINE.half, y, z], [LINE.half, y, z]];
      rabbit.calls();
      scene.spot("Send the star caravan through", way(LANE.caravan.y + 0.05, LANE.caravan.z), 0.32, ...parts.map((part) => act.pass(part, CARAVAN_S, [OUT.caravan, 0, 0])), ...caravans.map(act.late));
      scene.spot("Send a comet across the sky", way(LANE.comet.y, LANE.comet.z), 0.42, act.pass(flies, COMET_S, [-OUT.comet, 0, 0]), ...[act.burst(dust, cometAt(0.6)), ...comets].map(act.late));
    },
  };
}
