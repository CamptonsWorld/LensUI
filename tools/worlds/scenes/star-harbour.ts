import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { watching } from "../animals";
import { critterOf } from "../critters";
import { lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, together, turning, uneven, without, type Shape, type Vec3 } from "../shapes";
import { COLOURS, starLane } from "../star-lane";

const EVEN: [number, number, number, number] = [0.92, 0.85, 0, 0];
const TAU = Math.PI * 2;

/** A star with five points, `r` from its middle to a point, standing upright. */
const star = ([x, y, z]: Vec3, r: number, turn = 0): Shape =>
  melted(0.2 * r, ellipsoid(x, y, z, r * 0.52, r * 0.52, r * 0.34), ...[0, 1, 2, 3, 4].map((i) => {
    const a = turn + Math.PI / 2 + (i / 5) * TAU;
    return pole([x + 0.3 * r * Math.cos(a), y + 0.3 * r * Math.sin(a), z], [x + 0.88 * r * Math.cos(a), y + 0.88 * r * Math.sin(a), z], r * 0.3, r * 0.1);
  }));

export function starHarbour(): Scene {
  const scene = new Scene("star-harbour", "Star harbour", { ...COLOURS, grass: "#93A2F6", roof: "#E9843F", wood: "#A06B45", bloom: "#FF9CC2" });
  scene.about = "The catch of the day is stars. The lighthouse points where you point, and a bear has one on the line.";
  scene.words = "space harbour harbor port jetty pier lighthouse beam crescent moon boat ship golden sail crane hoist star stars fishing bear raincoat mice net otter bell duck keeper clouds sea of clouds hut lantern";
  const kit = new Kit(scene, 3107);
  const lane = starLane(scene, kit, { rocks: (_x, y) => y < -2 });
  const { red, cream, steel, dark, gold, leaf, white, blue, rose, stone, black, lit, glass, ice, comet } = lane.mats;
  const [mist, deep, crest, wood, oak, brown, shine, orange, moon, lamp, warm] = [
    kit.mat("mist", { surface: "grass", gain: 1, glow: 0.46, grain: 0.05, soft: true }),
    kit.mat("deep mist", { surface: "rock", gain: 0.92, glow: 0.4, grain: 0.05, soft: true }),
    kit.mat("crest", { surface: "snow", gain: 0.82, glow: 0.56, grain: 0.03, soft: true }),
    kit.mat("wood", { surface: "wood", gain: 1.04, glow: 0.36, grain: 0.1 }),
    kit.mat("oak", { surface: "wood", gain: 0.66, glow: 0.28, grain: 0.1 }),
    kit.mat("brown fur", { surface: "wood", gain: 0.92, glow: 0.34, grain: 0.05 }),
    kit.mat("star", { surface: "light", gain: 0.96, glow: 0.56, grain: 0.02 }),
    kit.mat("orange", { surface: "roof", gain: 1.14, glow: 0.48, grain: 0.04 }),
    kit.mat("moon", { surface: "light", gain: 0.92, glow: 0.56, grain: 0.05 }),
    kit.mat("lamp room", { surface: "light", gain: 1.2, glow: 0.95, group: 0, grain: 0, soft: true }),
    kit.mat("warm", { surface: "light", gain: 0.92, glow: 0.6, group: 1, grain: 0.02 }),
  ];

  // ── a sea of clouds: round puffs side by side ──
  const SEA = -0.5;
  const PUFF = 0.4;
  const by = (n: number) => fract(Math.sin(n) * 43758.5453);
  const cells = new Map<number, [x: number, z: number, r: number, up: number]>();
  const cell = (i: number, k: number) => {
    const key = i * 1000 + k;
    let c = cells.get(key);
    if (!c) {
      const n = i * 127.1 + k * 311.7;
      c = [(i + 0.2 + 0.6 * by(n + 149)) * PUFF, (k + 0.2 + 0.6 * by(n + 224)) * PUFF, mix(0.27, 0.46, by(n + 75)), 0.1 * by(n + 299) - 0.36];
      cells.set(key, c);
    }
    return c;
  };
  /** The puff that is on top at a place: how high it is there, and how near its middle that place lies. */
  const puff = (x: number, z: number): { up: number; share: number } => {
    const [i0, k0] = [Math.floor(x / PUFF), Math.floor(z / PUFF)];
    let [up, share] = [-1, 0];
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let k = k0 - 1; k <= k0 + 1; k++) {
      const [cx, cz, r, low] = cell(i, k);
      const d = ((x - cx) ** 2 + (z - cz) ** 2) / (r * r);
      if (d >= 1) continue;
      const s = Math.sqrt(1 - d);
      if (r * s * 0.86 + low > up) [up, share] = [r * s * 0.86 + low, s];
    }
    return { up, share };
  };
  /** The sea falls away at the front and at both ends. */
  const falls = (x: number, z: number) => 1.2 * step(0.9, 1.3, z) ** 2 + 0.9 * step(3.6, 4.5, Math.abs(x)) ** 2;
  const sea = (x: number, z: number) => SEA + Math.max(-0.4, puff(x, z).up) - falls(x, z);
  scene.add(
    shape((x, y, z) => Math.max((y - sea(x, z)) * 0.5, -1.66 - y, Math.abs(x) - 4.6, -1.86 - z, z - 1.2), [0, -0.9, -0.3], 5.2),
    (x, y, z, nx, ny): Paint | null => {
      if (ny < -0.5 || z < -1.8) return null;
      const { share } = puff(x, z);
      // Light on top of every puff and on its left, dark between them and further down.
      const light = 0.12 + 0.62 * share + 0.24 * ny - 0.16 * nx - 0.62 * clamp((SEA - 0.3 - y) / 0.8, 0, 1) + 0.06 * noise(x * 7, y * 7, z * 7);
      if (light > 0.94) return { mat: crest, tone: 0.5 + 0.42 * light };
      return light > 0.5 ? { mat: mist, tone: 0.52 + 0.62 * light } : { mat: deep, tone: 0.62 + 0.8 * Math.max(0, light) };
    },
    { shadow: false }
  );
  // At its front the puffs lie on top of each other.
  type Ball = { x: number; y: number; z: number; r: number };
  const piles: Ball[][] = Array.from({ length: 28 }, () => []);
  const pile = (x: number) => clamp(Math.floor((x + 4.9) / 0.35), 0, 27);
  for (let i = 0; i < 78; i++) {
    const row = i % 3;
    const x = -4.4 + (Math.floor(i / 3) + row * 0.33 + 0.4 * by(i * 57.3 + 92)) * 0.345;
    const ball = { x, y: -0.82 - 0.33 * row + 0.1 * by(i * 57.3 + 183) - 0.4 * step(3.6, 4.5, Math.abs(x)), z: 0.96 + 0.13 * row + 0.08 * by(i * 57.3 + 275), r: mix(0.25, 0.38, by(i * 57.3 + 367)) };
    // One is asked for as far as it reaches.
    for (let k = pile(x - 0.5); k <= pile(x + 0.5); k++) piles[k].push(ball);
  }
  const nearest = (x: number, y: number, z: number): [number, Ball] => {
    const here = piles[pile(x)];
    let [least, of] = [0.4, here[0]];
    for (const c of here) {
      const d = Math.sqrt((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2) - c.r;
      if (d < least) [least, of] = [d, c];
    }
    return [least, of];
  };
  scene.add(
    shape((x, y, z) => Math.max(nearest(x, y, z)[0], Math.abs(x) - 4.8), [0, -1.1, 1.05], 4.9),
    (x, y, z): Paint | null => {
      const [, c] = nearest(x, y, z);
      const [nx, ny, nz] = [(x - c.x) / c.r, (y - c.y) / c.r, (z - c.z) / c.r];
      if (nz < -0.3 || ny < -0.75) return null;
      const light = 0.52 + 0.46 * ny - 0.2 * nx - 0.36 * clamp((-0.75 - c.y) / 0.6, 0, 1) + 0.06 * noise(x * 7, y * 7, z * 7);
      if (light > 0.86) return { mat: crest, tone: 0.5 + 0.42 * light };
      return light > 0.42 ? { mat: mist, tone: 0.56 + 0.62 * light } : { mat: deep, tone: 0.62 + 0.8 * Math.max(0, light) };
    },
    { shadow: false }
  );
  // Stars swim in it.
  for (let i = 0; i < 46; i++) {
    const [x, z] = [-4.2 + 8.4 * fract(i * 0.618 + 0.21), mix(-1.5, 0.95, kit.rnd())];
    const y = sea(x, z) + 0.03;
    const size = i % 3 ? 0.0155 : 0.02;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) scene.disc({ at: [x + a * size, y + b * size, z + 0.02], faces: [0, 0.2, 1], r: size * 0.8, mat: i % 4 ? gold : ice, tone: a || b ? 0.95 : 1.4, moves: DISC.twinkle, start: fract(i * 0.37), light: EVEN });
  }

  /** A door or a window, square by square: `y` is its upper edge. */
  const pane = (t: Thing, rows: string[], x: number, y: number, z: number) =>
    rows.forEach((row, j) => [...row].forEach((c, i) => t.disc({ at: [x + (i - (row.length - 1) / 2) * 0.0152, y - j * 0.0152, z], faces: [0, 0, 1], r: 0.0118, mat: { w: white, y: warm, d: oak, g: gold }[c]!, tone: c === "d" ? 1.2 : 1.02, light: c === "y" ? [0.4, 0.3, 0.3, 0.6] : [0.9, 0.7, 0.3, 0.3] })));
  const WINDOW = ["wwwwwwwwwwwww", ...Array<string>(4).fill("wyyyyywyyyyyw"), "wwwwwwwwwwwww", ...Array<string>(4).fill("wyyyyywyyyyyw"), "wwwwwwwwwwwww"];
  const DOOR = ["wwwwwwwwwwww", ...Array.from({ length: 21 }, (_, j) => (j === 11 ? "wddddddddgdw" : "wddddddddddw"))];

  // ── the rock with the lighthouse ──
  const isle = shape((x, y, z) => Math.max(uneven(ellipsoid(2.5, -0.5, -0.5, 1.12, 0.78, 0.9), 0.12, 2.6, 3).dist(x, y, z), y - 0.06 - 0.04 * noise(x * 2, 1, z * 2)) * 0.85, [2.5, -0.5, -0.5], 1.4);
  scene.add(isle, (x, y, z, _nx, ny) => (ny > 0.6 && y > -0.03 ? { mat: leaf, tone: 0.78 + 0.3 * noise(x * 6, 1, z * 6) } : { mat: stone, tone: 0.92 + 0.2 * Math.sin(y * 16 + 2 * noise(x * 2, y, z * 2)) + 0.16 * noise(x * 5, y * 5, z * 5) }));
  const T: Vec3 = [2.62, 0.04, -0.72];
  const tower = new Thing()
    .add(lathe([0, 0, 0], [[-0.06, 0.33], [0.08, 0.315], [1.36, 0.2]]), (x, y, z) => {
      return { mat: fract(y / 0.62 + Math.atan2(z, x) / TAU) < 0.5 ? red : cream, tone: 1.02 };
    })
    .add(lathe([0, 1.36, 0], [[0, 0.2], [0.05, 0.29], [0.09, 0.29]]), { mat: dark, tone: 1.3 })
    .add(cylinder(0, 1.6, 0, 0.135, 0.15, 0.01), { mat: lamp, tone: 1.1 }, { shadow: false })
    .add(lathe([0, 1.75, 0], [[0, 0.2], [0.03, 0.2], [0.14, 0.12], [0.22, 0.03], [0.27, 0.02]]), { mat: red, tone: 1.04 })
    .add(sphere(0, 2.04, 0, 0.034), gold);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; tower.add(pole([0.272 * Math.cos(a), 1.44, 0.272 * Math.sin(a)], [0.272 * Math.cos(a), 1.545, 0.272 * Math.sin(a)], 0.0165), { mat: dark, tone: 1.4 }, { shadow: false }); }
  for (let i = 0; i < 128; i++) { const a = (i / 128) * TAU; tower.disc({ at: [0.275 * Math.cos(a), 1.555, 0.275 * Math.sin(a)], faces: [Math.cos(a), 0.3, Math.sin(a)], r: 0.0125, mat: white, tone: 0.9 }); }
  pane(tower, DOOR, 0, 0.32, 0.315);
  for (const [y, z] of [[0.72, 0.266], [1.12, 0.232]]) pane(tower, ["wwwwwww", "wyyyyyw", "wyyyyyw", "wyyyyyw", "wyyyyyw", "wyyyyyw", "wwwwwww"], 0, y, z);
  scene.put(tower, T, { yaw: -0.35 });
  const LAMP: Vec3 = [T[0], T[1] + 1.6, T[2]];
  scene.lamp([LAMP[0], LAMP[1], LAMP[2] + 0.2], { reach: 1.1, power: 0.8, halo: 0.7 });
  // The beam looks for the pointer. While there is none it sweeps over the harbour.
  const AIMS: Vec3 = [-0.94, 0, 0.34];
  const beam = scene.part({ pivot: LAMP, axis: [0, 1, 0], swing: 0.42, beats: 1, watch: { front: AIMS, most: 2.4 } });
  scene.put(kit.beam(3.5, 0.08, 0.42, { count: 620, r: 0.0132 }), LAMP, { yaw: Math.atan2(AIMS[0], AIMS[2]), part: beam });

  // ── the jetty ──
  const DECK = -0.1;
  const [FROM, TO] = [0.18, 1.85];
  scene.add(box((FROM + TO) / 2, DECK - 0.026, -0.02, (TO - FROM) / 2, 0.026, 0.21, 0.006), (x, y, _z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 ? (fract(x / 0.094) < 0.16 ? 0.62 : 0.94 + 0.16 * Math.sin(Math.floor(x / 0.094) * 2.4)) : 0.72 + (y > DECK - 0.012 ? 0.2 : 0) }));
  for (const x of [0.24, 0.72, 1.2, 1.68]) for (const z of [-0.21, 0.17]) {
    scene.add(pole([x, -1.0, z], [x, DECK + 0.09, z], 0.036), { mat: oak, tone: 1.1 });
  }
  // Lanterns with a star in each. The star jumps when somebody is near.
  for (const [i, [x, z]] of ([[0.72, 0.19], [1.68, 0.19], [1.2, -0.23]] as const).entries()) {
    const at: Vec3 = [x, DECK + 0.5, z];
    const post = new Thing().add(pole([0, -0.5, 0], [0, -0.1, 0], 0.019), { mat: oak, tone: 1.2 }).add(cylinder(0, -0.09, 0, 0.06, 0.012, 0.004), { mat: dark, tone: 1.4 }).add(cone(0, 0.12, 0, 0.075, 0.015, 0.024), { mat: dark, tone: 1.4 });
    for (let k = 0; k <= 26; k++) { const a = -0.9 + (k / 26) * (Math.PI + 1.8); post.disc({ at: [0.088 * Math.cos(a), 0.005 + 0.095 * Math.sin(a), 0.03], faces: [0, 0.1, 1], r: 0.0112, mat: glass, light: EVEN }); }
    scene.put(post, at);
    scene.add(star([at[0], at[1], at[2]], 0.066, i * 0.3), { mat: shine, tone: 1.06 }, { shadow: false, part: scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.12, beats: 5, start: i * 1.4, near: { reach: 0.4, move: [0, 0.11, 0.02], turn: 0.63, stays: 0.6 } }) });
    scene.lamp([at[0], at[1], at[2] + 0.1], { reach: 0.6, power: 0.7, group: 1, halo: 0.26 });
  }
  // A crate with the catch of the day.
  const BOX: Vec3 = [1.44, DECK, -0.03];
  scene.add(without(box(BOX[0], BOX[1] + 0.08, BOX[2], 0.13, 0.08, 0.1, 0.006), box(BOX[0], BOX[1] + 0.12, BOX[2], 0.108, 0.08, 0.078)), (_x, y) => ({ mat: wood, tone: fract((y - BOX[1]) / 0.056) < 0.22 ? 0.66 : 1.12 }));
  for (const [dx, dy, dz, r, mat] of [[-0.05, 0.17, 0.02, 0.07, shine], [0.055, 0.16, -0.01, 0.065, rose], [0.0, 0.2, -0.05, 0.06, comet]] as const) scene.add(star([BOX[0] + dx, BOX[1] + dy, BOX[2] + dz], r, dx * 9), { mat, tone: 1.05 }, { shadow: false });

  // ── a boat made from a crescent Moon ──
  const Q: Vec3 = [-0.92, -0.46, -0.92];
  const S = 1.14;
  const rides = { pivot: [Q[0], Q[1] + 0.4, Q[2]] as Vec3, axis: [0, 0, 1] as Vec3, swing: 0.045, beats: 3, move: [0, 0.02, 0] as Vec3 };
  const boat = scene.part(rides);
  const outer = (x: number, y: number) => flat(x, y - 0.95) - 1.0;
  const inner = (x: number, y: number) => flat(x, y - 1.44) - 1.035;
  const hull = shape((x, y, z) => {
    const d = Math.max(outer(x, y), -inner(x, y));
    const half = 0.27 * Math.sqrt(clamp(1 - (x / 1.02) ** 2, 0, 1)) + 0.02;
    // Round at its edges.
    const [u, v] = [Math.max(0, d + 0.12), Math.max(0, Math.abs(z) - half + 0.12)];
    return (Math.max(Math.min(Math.max(d + 0.12, Math.abs(z) - half + 0.12), 0), Math.min(Math.hypot(u, v), 9)) - 0.12) * 0.85;
  }, [0, 0.55, 0], 1.12);
  const ship = new Thing()
    .add(hull, (x, y, z) => ({ mat: moon, tone: [[-0.52, 0.42, 0.08], [0.6, 0.5, 0.07], [0.32, 0.16, 0.06], [-0.76, 0.72, 0.045], [-0.2, 0.05, 0.05]].some(([a, b, r]) => flat(x - a, y - b) < r) && z > 0 ? 0.76 : 1.02 }))
    .add(box(0, 0.46, 0, 0.52, 0.02, 0.21, 0.006), (x) => ({ mat: wood, tone: fract(x / 0.1) < 0.16 ? 0.7 : 1.1 }))
    .add(pole([0.04, 0.44, -0.04], [0.04, 1.84, -0.04], 0.034, 0.022), { mat: oak, tone: 1.2 })
    .add(sphere(0.04, 1.87, -0.04, 0.036), gold)
    .add(together(pole([-0.62, 1.7, 0.02], [0.7, 1.7, 0.02], 0.022), pole([-0.56, 0.82, 0.02], [0.64, 0.82, 0.02], 0.02)), { mat: oak, tone: 1.3 });
  // It sleeps.
  for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) ship.disc({ at: [s * 0.13 + k * 0.0165, 0.25 + 0.004 * k * k, 0.306], faces: [0, 0.1, 1], r: 0.0135, mat: black, light: EVEN });
  for (let k = -4; k <= 4; k++) ship.disc({ at: [k * 0.0155, 0.165 + 0.0024 * k * k, 0.306], faces: [0, 0.1, 1], r: 0.0135, mat: black, light: EVEN });
  for (const s of [-1, 1]) for (const [u, v] of [[0, 0], [1, 0], [0.5, 0.8]]) ship.disc({ at: [s * 0.24 + u * 0.0165, 0.19 + v * 0.0165, 0.302], faces: [0, 0.1, 1], r: 0.0145, mat: rose, light: EVEN });
  // A lantern on the horn at the front, and a rope to the jetty.
  ship.add(sphere(-1.08, 0.98, 0, 0.052), { mat: lit, tone: 1 }, { shadow: false }).add(cylinder(-1.08, 1.038, 0, 0.038, 0.012, 0.004), { mat: dark, tone: 1.3 }).add(together(pole([-0.97, 1.1, 0], [-1.09, 1.17, 0], 0.017), pole([-1.08, 1.16, 0], [-1.08, 1.04, 0], 0.0165)), { mat: oak, tone: 1.3 });
  scene.put(ship, Q, { size: S, part: boat });
  scene.lamp([Q[0] - 1.08 * S, Q[1] + 0.98 * S, Q[2] + 0.1], { reach: 0.6, power: 0.6, group: 1, halo: 0.3, part: boat });
  // The sail, set and furled.
  const [SX, SY, SW, SH] = [0.04, 1.26, 0.62, 0.43];
  const belly = (x: number, y: number) => 0.05 + 0.16 * Math.sqrt(Math.max(0, (1 - ((x - SX) / (SW + 0.04)) ** 2) * (1 - ((y - SY) / (SH + 0.04)) ** 2)));
  const cloth = new Thing().add(shape((x, y, z) => Math.max(Math.abs(z - 0.02 - belly(x, y)) - 0.017, Math.abs(x - SX) - SW, Math.abs(y - SY) - SH + 0.045 * Math.cos((x - SX) * 7.4)) * 0.78, [SX, SY, 0.1], 0.82), (x, y) => ({ mat: orange, tone: Math.abs(fract((x - SX) / 0.31 + 0.5) - 0.5) < 0.035 ? 0.76 : 1 + 0.16 * (y - SY) }));
  // A star is sewn on it.
  for (let u = -0.34; u <= 0.34; u += 0.0142) for (let v = -0.34; v <= 0.34; v += 0.0142) {
    const a = Math.abs(fract((Math.atan2(u, v) / TAU) * 5 + 0.5) - 0.5) * 2;
    if (flat(u, v) < (0.34 * 0.42) / mix(0.42, 1, a)) cloth.disc({ at: [SX + u, SY + v, 0.045 + belly(SX + u, SY + v)], faces: [0.3 * u, 0.1, 1], r: 0.0112, mat: gold, tone: 1.12, light: [0.9, 0.7, 0.2, 0.2] });
  }
  const [set, furled] = [scene.part(rides), scene.part(rides)];
  scene.put(cloth, Q, { size: S, part: set });
  scene.put(new Thing().add(melted(0.03, ...[-0.5, -0.25, 0, 0.25, 0.5].map((x) => ellipsoid(SX + x, SY + SH - 0.05, 0.06, 0.15, 0.062, 0.06))), (x) => ({ mat: Math.abs(fract((x - SX) / 0.25) - 0.5) < 0.07 ? oak : orange, tone: 1.02 })), Q, { size: S, part: furled });
  // The captain, and somebody at the oar.
  const captain = critterOf(kit, "raccoon", { fur: steel, pale: white, coat: blue, legs: dark, hat: ["cap", red], left: "side" });
  const aboard = (animal: ReturnType<typeof critterOf>, [x, y, z]: Vec3, yaw: number, size: number) => {
    const at: Vec3 = [Q[0] + x * S, Q[1] + y * S, Q[2] + z * S];
    scene.put(animal.body, at, { yaw, size, part: boat });
    const neck: Vec3 = [at[0], at[1] + animal.neck[1] * size, at[2]];
    return { neck, part: scene.part({ ...rides, pivot: neck, watch: { front: [Math.sin(yaw), 0, Math.cos(yaw)], most: 0.8 } }), yaw, size, head: animal.head };
  };
  const crew = aboard(captain, [-0.36, 0.48, 0.1], 0.2, 1.14);
  scene.put(crew.head, crew.neck, { yaw: crew.yaw, size: crew.size, part: crew.part });

  // ── a crane hoists a star on board ──
  const K: Vec3 = [0.46, DECK, -0.1];
  const REACH = 0.98;
  const aim = (a: number, out: number, up: number): Vec3 => [K[0] + out * Math.sin(a), K[1] + up, K[2] + out * Math.cos(a)];
  const REST = 1.36;
  scene.add(pole([K[0], K[1], K[2]], [K[0], K[1] + 0.6, K[2]], 0.045), { mat: oak, tone: 1.2 });
  const turns = scene.part({ pivot: K });
  scene.add(together(pole([K[0], K[1] + 0.56, K[2]], [K[0], K[1] + 1.02, K[2]], 0.038), pole(aim(REST, -0.26, 0.98), aim(REST, REACH, 1.08), 0.032, 0.024), pole(aim(REST, 0.02, 0.68), aim(REST, 0.5, 1.02), 0.024)), { mat: wood, tone: 1.1 }, { part: turns });
  scene.add(box(...aim(REST, -0.28, 0.93), 0.07, 0.075, 0.07, 0.01), { mat: dark, tone: 1.4 }, { part: turns });
  for (let y = 0.66; y < 1.08; y += 0.0135) scene.disc({ at: aim(REST, REACH - 0.02, y), faces: [0, 0, 1], r: 0.0115, mat: cream, light: EVEN, part: turns });
  const HUNG = aim(REST, REACH - 0.02, 0.5);
  const hangs = scene.part({ pivot: K });
  scene.add(star(HUNG, 0.17), (x, y) => ({ mat: shine, tone: y > HUNG[1] + 0.04 && x < HUNG[0] ? 1.4 : 1.1 }), { part: hangs, shadow: false });
  for (const s of [-1, 1]) for (const dy of [0, 0.0145]) scene.disc({ at: [HUNG[0] + s * 0.036, HUNG[1] + 0.008 + dy, HUNG[2] + 0.068], faces: [0, 0, 1], r: 0.0125, mat: black, part: hangs, light: EVEN });
  for (let k = -2; k <= 2; k++) scene.disc({ at: [HUNG[0] + k * 0.0135, HUNG[1] - 0.034 + 0.003 * k * k, HUNG[2] + 0.068], faces: [0, 0, 1], r: 0.0115, mat: black, part: hangs, light: EVEN });
  scene.lamp([HUNG[0], HUNG[1], HUNG[2] + 0.12], { reach: 0.7, power: 0.6, group: 1, halo: 0.42, part: hangs });

  // ── a bear in a raincoat has something on the line ──
  const A: Vec3 = [0.24, DECK + 0.005, 0.1];
  const FACE = -0.78;
  const bear = critterOf(kit, "bear", { fur: brown, pale: cream, coat: gold, legs: gold, hat: ["cap", gold], sits: true, left: "front", right: "front" });
  const nods = watching(scene, bear, A, { yaw: FACE, size: 1.42, most: 0.9 });
  const ahead = turning([0, 1, 0], FACE);
  const held = (x: number, y: number, z: number): Vec3 => ahead(x, y, z).map((v, k) => v + A[k]) as Vec3;
  const [GRIP, TIP] = [held(0.02, 0.13, 0.17), held(0.05, 0.86, 0.86)];
  const rod = scene.part({ pivot: GRIP, axis: ahead(1, 0, 0), swing: 0.025, beats: 6 });
  scene.add(pole(GRIP, TIP, 0.02, 0.0165), (_x, y) => ({ mat: y < GRIP[1] + 0.1 ? dark : wood, tone: 1.3 }), { part: rod });
  const WATER = sea(TIP[0], TIP[2]);
  for (let y = WATER; y < TIP[1]; y += 0.0135) scene.disc({ at: [TIP[0], y, TIP[2]], faces: [0, 0, 1], r: 0.0102, mat: white, tone: 0.9, light: EVEN });
  scene.add(sphere(TIP[0], WATER + 0.05, TIP[2], 0.036), (_x, y) => ({ mat: y > WATER + 0.05 ? red : white, tone: 1.1 }), { shadow: false, part: scene.part({ move: [0, 0.02, 0], beats: 9 }) });
  const caught = scene.part({ away: true, pivot: [TIP[0], WATER + 0.02, TIP[2]], axis: [0, 0, 1], swing: 0.3, beats: 16 });
  scene.add(star([TIP[0], WATER - 0.12, TIP[2]], 0.15), { mat: rose, tone: 1.3 }, { part: caught, shadow: false });
  const splash = (at: Vec3, count: number) => scene.burst({ at, count, mat: [mist, comet, gold], r: 0.026, speed: 1.5, gravity: 2.4, seconds: 1.5, spread: 0.7, wide: 0.1, light: EVEN });
  const drips = splash([TIP[0], WATER + 0.03, TIP[2]], 44);
  // A bucket for what the bear has caught.
  scene.add(lathe([A[0] + 0.32, DECK, A[2] - 0.02], [[0, 0.055], [0.12, 0.075]]), { mat: steel, tone: 1.15 });
  scene.add(star([A[0] + 0.3, DECK + 0.15, A[2] - 0.02], 0.05, 0.4), { mat: comet, tone: 1 }, { shadow: false });

  // ── mice with a net in a small boat ──
  const M: Vec3 = [-2.42, sea(-2.42, 0.42) + 0.02, 0.42];
  const rocks = { pivot: M, axis: [0, 0, 1] as Vec3, swing: 0.06, beats: 4, start: 2, move: [0, 0.018, 0] as Vec3 };
  const rows = scene.part(rocks);
  scene.put(kit.boat(0.92, { hull: red, stripe: cream }), M, { yaw: Math.PI / 2 - 0.35, size: 1.05, part: rows });
  const nets = scene.part({ ...rocks, pivot: [M[0] - 0.2, M[1] + 0.3, M[2]] });
  for (const [i, dx] of [-0.2, 0.2].entries()) {
    const mouse = critterOf(kit, "mouse", { fur: i ? white : steel, pale: white, coat: i ? orange : blue, left: i ? "down" : "up", right: i ? "side" : "down" });
    const at: Vec3 = [M[0] + dx, M[1] + 0.06, M[2] - 0.02];
    scene.put(mouse.body, at, { yaw: i ? -0.4 : 0.3, size: 0.92, part: rows });
    const neck: Vec3 = [at[0], at[1] + mouse.neck[1] * 0.92, at[2]];
    scene.put(mouse.head, neck, { yaw: 0, size: 0.96, part: scene.part({ ...rocks, pivot: neck, watch: { front: [0, 0, 1], most: 0.8 } }) });
  }
  // The net: a hoop with meshes, and a star in it.
  const [HELD, HOOP]: Vec3[] = [[M[0] - 0.08, M[1] + 0.38, M[2] + 0.04], [M[0] - 0.52, M[1] + 0.86, M[2] + 0.04]];
  scene.add(pole(HELD, HOOP, 0.017), { mat: wood, tone: 1.2 }, { part: nets });
  for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; scene.disc({ at: [HOOP[0] - 0.1 + 0.15 * Math.cos(a), HOOP[1] + 0.06 + 0.13 * Math.sin(a), HOOP[2]], faces: [0, 0.1, 1], r: 0.0135, mat: gold, part: nets, light: EVEN }); }
  for (let u = -0.12; u <= 0.121; u += 0.04) for (let v = -0.12; v <= 0.12; v += 0.0145) for (const [x, y] of [[u, v], [v, u]]) if (flat(x / 0.145, y / 0.125) < 1) scene.disc({ at: [HOOP[0] - 0.1 + x, HOOP[1] + 0.06 + y, HOOP[2] - 0.01], faces: [0, 0.1, 1], r: 0.0102, mat: white, tone: 0.8, part: nets, light: EVEN });
  const scoop = splash([HOOP[0] - 0.1, M[1] + 0.05, M[2] + 0.1], 40);

  // ── a hut on legs, with a bell ──
  const N: Vec3 = [-2.72, 0.0, -1.1];
  scene.add(box(N[0] + 0.1, N[1] - 0.026, N[2], 0.58, 0.026, 0.36, 0.006), (x, _y, _z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 && fract(x / 0.094) < 0.16 ? 0.62 : 0.92 }));
  for (const x of [-0.42, 0.62]) for (const z of [-0.3, 0.32]) scene.add(pole([N[0] + x, -1.0, N[2] + z], [N[0] + x, N[1], N[2] + z], 0.034), { mat: oak, tone: 1.1 });
  const hut = new Thing();
  hut.add(box(0, 0.24, 0, 0.36, 0.26, 0.24, 0.006), (_x, y, _z, nx) => ({ mat: blue, tone: (fract(y / 0.07) < 0.2 ? 0.7 : 0.94) * (Math.abs(nx) > 0.5 ? 0.86 : 1) }));
  pane(hut, WINDOW, 0.14, 0.33, 0.252);
  pane(hut, DOOR, -0.17, 0.33, 0.252);
  const slope = (x: number, y: number) => 0.62 * Math.abs(x) + 0.785 * (y - 0.8);
  hut.add(shape((x, y, z) => Math.max(Math.abs(slope(x, y)) - 0.026, Math.abs(z) - 0.31, 0.44 - y), [0, 0.62, 0], 0.62), (_x, _y, z) => ({ mat: orange, tone: fract(z / 0.12) < 0.16 ? 0.74 : 1 }));
  hut.add(shape((x, y, z) => Math.max(slope(x, y) + 0.01, 0.48 - y, Math.abs(z) - 0.235), [0, 0.62, 0], 0.5), { mat: blue, tone: 0.9 });
  scene.put(hut, N, { yaw: 0.18 });
  scene.lamp([N[0] + 0.17, N[1] + 0.26, N[2] + 0.42], { reach: 0.6, power: 0.7, group: 1 });
  const G: Vec3 = [N[0] + 0.6, N[1], N[2] + 0.26];
  scene.add(together(pole(G, [G[0], G[1] + 0.62, G[2]], 0.028), pole([G[0] - 0.04, G[1] + 0.6, G[2]], [G[0] + 0.2, G[1] + 0.6, G[2]], 0.022)), { mat: oak, tone: 1.2 });
  const BELL: Vec3 = [G[0] + 0.15, G[1] + 0.58, G[2]];
  const rings = scene.part({ pivot: BELL, axis: [0, 0, 1], near: { reach: 0.32, turn: 0.4 } });
  scene.add(lathe([BELL[0], BELL[1] - 0.2, BELL[2]], [[0, 0.1], [0.03, 0.08], [0.1, 0.062], [0.15, 0.04], [0.175, 0.01]]), { mat: gold, tone: 1.1 }, { part: rings });
  scene.add(sphere(BELL[0], BELL[1] - 0.21, BELL[2], 0.026), black, { part: rings });
  const chime = scene.burst({ at: [BELL[0], BELL[1] - 0.12, BELL[2] + 0.1], count: 22, mat: [gold, comet], r: 0.02, speed: 0.8, gravity: 0.1, seconds: 1.4, ball: true, wide: 0.06, light: EVEN });

  // ── the keeper, and a net with stars that dries ──
  const D: Vec3 = [2.16, 0.05, -0.12];
  const keeper = critterOf(kit, "duck", { fur: white, coat: blue, legs: orange, scarf: red, hat: ["cap", dark], right: "up" });
  const quacks = watching(scene, keeper, D, { yaw: -0.3, size: 1.2, most: 0.9, start: 2 });
  const poles: Vec3[] = [[2.72, 0.0, 0.12], [3.32, -0.06, -0.1]];
  for (const p of poles) scene.add(pole([p[0], p[1] - 0.1, p[2]], [p[0], p[1] + 0.52, p[2]], 0.022), { mat: oak, tone: 1.2 });
  const hung = (u: number, v: number): Vec3 => [mix(poles[0][0], poles[1][0], u), mix(poles[0][1], poles[1][1], u) + 0.5 - 0.34 * v - 0.16 * Math.sin(u * Math.PI) * (1 - 0.3 * v), mix(poles[0][2], poles[1][2], u) + 0.02];
  for (let i = 0; i <= 8; i++) for (let k = 0; k <= 46; k++) { const s = k / 46; scene.disc({ at: hung(s, i / 8), faces: [0.3, 0, 1], r: 0.0102, mat: cream, tone: 0.86, light: EVEN }); if (s < 1) scene.disc({ at: hung(i / 8, s), faces: [0.3, 0, 1], r: 0.0102, mat: cream, tone: 0.86, light: EVEN }); }
  for (const [i, [u, v]] of [[0.2, 0.3], [0.45, 0.62], [0.7, 0.24], [0.85, 0.7], [0.12, 0.8]].entries()) { const at = hung(u, v); scene.add(star([at[0], at[1], at[2] + 0.03], 0.06, i), { mat: [shine, rose, ice, comet, shine][i], tone: 1.05 }, { shadow: false }); }

  // ── otters come up where the pointer is ──
  const otter = critterOf(kit, "otter", { fur: brown, pale: cream });
  const heads = [[-1.62, 0.62], [0.82, 0.72], [-3.2, -0.2], [1.72, 0.86]].map(([x, z], i) => {
    const y = sea(x, z) - 0.08;
    const at: Vec3 = [x, y - 0.42, z];
    const part = scene.part({ pivot: [x, y + 0.1, z], axis: [0, 0, 1], swing: 0.06, beats: 6, start: i, near: { reach: 0.62, at: [x, y + 0.16, z], move: [0, 0.45, 0], stays: 1.4 } });
    const up = new Thing().with(otter.head, [0, 0.1, 0]).add(ellipsoid(0, 0.04, 0, 0.09, 0.1, 0.08), { mat: brown, tone: 0.95 });
    for (const s of [-1, 1]) up.add(sphere(s * 0.06, 0.05, 0.1, 0.034), { mat: brown, tone: 1.1 });
    up.add(star([0, 0.02, 0.13], 0.075, 0.2), { mat: shine, tone: 1.15 }, { shadow: false });
    scene.put(up, at, { size: 1.32, part });
    return { part, y: y + 0.1, x, z };
  });

  // ── a shoal of light circles the pointer ──
  const SHOAL: Vec3 = [1.55, 0.98, 0.62];
  const through = Array.from({ length: 10 }, (_, k): Vec3 => { const a = (k / 10) * TAU; return [0.4 + 2.3 * Math.cos(a), 1.02 + 0.36 * Math.sin(2 * a + 0.6), 0.62]; });
  const FISH = [".....ww...", "o..ooooo..", "oo.ooooko.", "ooooooooow", "oo.oooooo.", "o..ooooo..", ".....w...."];
  const first = scene.follower({ home: SHOAL, front: [1, 0, 0], from: [-3, 0.1, 0.62], to: [3, 1.7, 0.62], speed: 1.5, circles: 0.36, round: { through, laps: 1 } });
  for (let i = 0; i < 5; i++) {
    const at: Vec3 = [SHOAL[0] - 0.24 * i, SHOAL[1] + 0.05 * Math.sin(i * 2), SHOAL[2]];
    const who = i ? scene.follower({ home: at, front: [1, 0, 0], after: { who: first, gap: 0.24 * i } }) : first;
    const part = scene.part({ pivot: at, axis: [0, 1, 0], swing: 0.16, beats: 28, start: i * 1.1, with: { who } });
    const size = [0.0185, 0.0165, 0.0165, 0.0155, 0.0155][i];
    FISH.forEach((row, j) => [...row].forEach((c, k) => c !== "." && [-1, 1].forEach((s) => scene.disc({ at: [at[0] + (k - 4.5) * size, at[1] + (3 - j) * size, at[2] + s * 0.004], faces: [0, 0.1, s], r: size * 0.8, mat: c === "o" ? (i % 2 ? blue : gold) : c === "k" ? black : comet, tone: c === "o" ? 1.05 : 1.2, part, light: EVEN }))));
  }

  // ── what a touch does ──
  scene.spot("Switch the lighthouse lamp", LAMP, 0.36, act.lamps(0));
  scene.spot("Load or unload the star", [HUNG, [K[0], K[1] + 0.8, K[2]]], 0.3, ...[turns, hangs].map((part) => act.flip(part, 2.6, { turn: 2.72 })), act.swing(hangs, 3.4, { turn: 0.08, after: 0.3 }), act.hop(crew.part, 0.5, 0.06, { after: 2.4 }));
  scene.spot("Furl or set the sail", [Q[0], Q[1] + SY * S, Q[2]], 0.56, act.show([set, furled], 0.25), act.swing(boat, 1.8, { turn: 0.07 }), act.swing(set, 1.8, { turn: 0.07 }), act.swing(furled, 1.8, { turn: 0.07 }), act.swing(crew.part, 1.8, { turn: 0.07 }));
  scene.spot("Let the bear catch a star", [A[0] - 0.1, A[1] + 0.3, A[2]], 0.42, act.bow(rod, 0.9, [0, 0, 0], 0), act.go(rod, 3.2, { turn: -0.42, after: 0.3 }), act.go(caught, 3.2, { move: [0.1, 0.86, 0], after: 0.35 }), act.burst(drips, 0.5), act.hop(nods, 0.6, 0.05, { after: 1.2 }), act.burst(drips, 3.1));
  scene.spot("Let the mice scoop up stars", [M[0] - 0.1, M[1] + 0.42, M[2]], 0.46, act.go(nets, 2.4, { turn: 1.5 }), act.burst(scoop, 0.8), act.burst(scoop, 1.5), act.swing(rows, 2.4, { turn: 0.12 }));
  scene.spot("Ring the harbour bell", [BELL[0], BELL[1] - 0.12, BELL[2]], 0.28, act.swing(rings, 2.6, { turn: 1 }), act.burst(chime, 0.1), act.burst(chime, 0.75), act.hop(quacks, 0.5, 0.08, { after: 0.6 }));
  scene.spot("Call the otters up", [[-1.62, SEA + 0.1, 0.62], [0.82, SEA + 0.1, 0.72]], 0.34, ...heads.flatMap(({ part }, i) => [act.go(part, 3.4, { move: [0, 0.45, 0], after: i * 0.25 }), act.spin(part, 0.8, 1, { after: 1.3 + i * 0.25 })]));
  scene.spot("Switch the harbour lights", [N[0], N[1] + 0.3, N[2] + 0.2], 0.36, act.lamps(1));
  lane.calls([act.hop(nods, 0.5, 0.05, { after: lane.caravanAt(0) }), act.go(quacks, 1.4, { turn: -0.4, after: lane.caravanAt(1.6) })], [act.go(crew.part, 1.6, { turn: 0.2, after: lane.cometAt(0) })]);
  return scene;
}
