import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, counter, display, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** One block of an alien, and how high the ground lies. */
const V = 0.07;
const G = -1.12;

/** Who comes down from the sky, row by row: a block for every letter, `o` white, `#` black, `d` in the shade. */
const ALIENS: { rows: string[]; at: [number, number]; mat: string; verb: string }[] = [
  { at: [-2.1, 1.72], mat: "lime", verb: "Blast the one-eyed alien", rows: [" x       x ", "  x     x  ", "  xxxxxxx  ", " xxoooooxx ", "xxooo##ooxx", "xxooo##ooxx", " xxoooooxx ", "  xxxxxxx  ", "  dd   dd  "] },
  { at: [-0.7, 1.72], mat: "violet", verb: "Send the bat cat spinning", rows: ["   x   x   ", "d  xx xx  d", "dd xxxxx dd", "dddx#x#xddd", "d dxxxxxd d", "   xoxox   ", "   xxxxx   ", "    d d    "] },
  { at: [0.7, 1.72], mat: "cyan", verb: "Pop the space jelly", rows: ["   xxxxx   ", " xxxxxxxxx ", "xxx#xxx#xxx", "xxx#xxx#xxx", "xxxxxxxxxxx", " d d d d d ", "  d d d d  ", " d  d d  d "] },
  { at: [2.1, 1.72], mat: "gold", verb: "Knock out the tin robot", rows: ["     o     ", "     d     ", " xxxxxxxxx ", " x#######x ", "dx#o###o#xd", "dx#######xd", " xxxxxxxxx ", "  xdxdxdx  ", "  dd   dd  "] },
  { at: [-1.4, 0.82], mat: "red", verb: "Flip the crab from Mars", rows: ["xx       xx", "x  x   x  x", "xx x   x xx", " xxxxxxxxx ", "  x#xxx#x  ", "  xxxxxxx  ", "  xoxoxox  ", " d d   d d "] },
  { at: [0, 0.82], mat: "pink", verb: "Tip the alien from its saucer", rows: ["   ooooo   ", "  oxxxxxo  ", "  ox#x#xo  ", "  oxxxxxo  ", " ddddddddd ", "ddoddoddodd", " ddddddddd ", "   d   d   "] },
  { at: [1.4, 0.82], mat: "orange", verb: "Bump the horned toad away", rows: ["xx       xx", " xx     xx ", "  xxxxxxx  ", " xo#xxx#ox ", "xxxxxxxxxxx", "x x#####x x", "x xxxxxxx x", "  dd   dd  "] },
];

/** A solid made of blocks. */
const blocks = (rows: string[], deep: number): Shape => {
  const [w, h] = [rows[0].length, rows.length];
  const full = (i: number, j: number) => (rows[j]?.[i] ?? " ") !== " ";
  return shape((x, y, z) => {
    const [u, v] = [x / V + w / 2, h / 2 - y / V];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const inside = full(i, j);
    let near = 1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (full(i + a, j + b) !== inside) near = Math.min(near, flat(Math.max(i + a - u, u - i - a - 1, 0), Math.max(j + b - v, v - j - b - 1, 0)));
    }
    return Math.max((inside ? -near : near) * V, Math.abs(z) - deep);
  }, [0, 0, 0], (flat(w, h) * V) / 2);
};

export function starDefender(): Scene {
  const scene = new Scene("star-defender", "Star defender", { rock: "#7267C4", grass: "#7BEB5E", wall: "#EEF1FF", roof: "#FF8A45", wood: "#FF5C5C", water: "#3FD3FF", light: "#FFCF4A", pine: "#2FB7A4", cloth: "#FF5FA8", bloom: "#A67DFF", metal: "#97A3D6", snow: "#FFFFFF" });
  scene.about = "An old arcade game in the sky, where your ship slides under the pointer and a click on an alien blasts it.";
  scene.words = "arcade game space invasion aliens alien ship spaceship laser shoot blast score pixel retro ufo saucer mothership city dome radar coin follow";
  scene.view = { yaw: 0.02, pitch: 0.13, distance: 17, target: [0, 0.35, 0] };
  scene.turn = 0.16;
  scene.light = "night";
  scene.key = [-0.35, 0.72, 0.6];
  scene.lampColour = "#FFE0B0";
  scene.sky = skyLike("nature-red-giant", { stops: ["#0B0A2A", "#231A5E", "#5A2E9C", "#D8509A", "#FFB86B"], loop: 40 });
  const kit = new Kit(scene, 1978);
  const lit = (name: string, surface: "grass" | "wall" | "roof" | "wood" | "water" | "light" | "pine" | "cloth" | "bloom" | "metal" | "snow", glow = 0.72, gain = 1) => kit.mat(name, { surface, gain, glow, grain: 0.03 });
  const white = lit("white", "wall", 0.76);
  const black = kit.mat("black");
  const steel = lit("steel", "metal", 0.42, 0.95);
  const colours: Record<string, number> = { lime: lit("lime", "grass"), violet: lit("violet", "bloom"), cyan: lit("cyan", "water"), gold: lit("gold", "light", 0.6, 0.86), red: lit("red", "wood", 0.7), pink: lit("pink", "cloth", 0.64), orange: lit("orange", "roof", 0.7) };
  const rock = kit.mat("rock", { gain: 1.05, glow: 0.34 });
  const neon = kit.mat("neon", { surface: "cloth", gain: 1.1, glow: 0.8 });
  const beam = kit.mat("beam", { surface: "water", gain: 1.3, glow: 1, soft: true });
  const spark = kit.mat("spark", { surface: "light", gain: 1.1, glow: 1, soft: true });
  const window = kit.mat("window", { surface: "light", gain: 1, glow: 0.8, group: 1 });
  const tower = kit.mat("tower", { surface: "bloom", gain: 0.62, glow: 0.3, grain: 0.03 });
  const open: [number, number, number, number] = [1, 0.5, 0, 0];

  // ── a small planet with a grid of light on it ──
  const [LONG, WIDE, DEEP] = [3.35, 1.5, 0.92];
  const PANEL: Vec3 = [0, G - 0.4, 1.42];
  /** One point of the display. */
  const P = 0.058;
  const [FIRST, SLOT] = [0.36, 1.12];
  const score = counter(scene, [FIRST, PANEL[1], PANEL[2] + 0.092], P, { number: colours.gold, drum: black });
  const ground = (x: number, z: number) => G + 0.16 * (1 - (x / LONG) ** 2 - (z / WIDE) ** 2) + 0.014 * noise(x * 3, 1, z * 3);
  scene.add(shape((x, y, z) => Math.max(
    (flat(flat(x / LONG, z / WIDE), Math.min(0, y - G) / DEEP) - 1) * 0.9 + 0.05 * noise(x * 1.7, y * 1.7, z * 1.7) + 0.022 * noise(x * 5, y * 5, z * 5),
    (y - ground(x, z)) * 0.8,
    -score.gap.dist(x, y, z)), [0, G - 0.3, 0], LONG + 0.05), (x, y, z, _nx, ny) => {
    if (ny > 0.5 && y > G - 0.1) return { mat: rock, tone: 0.7 + 0.1 * noise(x * 4, 1, z * 4) };
    return { mat: rock, tone: 0.56 + 0.24 * noise(x * 2.2, y * 5, z * 2.2) };
  });
  const on = (x: number, z: number, y = 0): Vec3 => [x, ground(x, z) + y, z];
  const drawn = (x: number, z: number) => {
    if (flat(x / LONG, z / WIDE) < 0.985) scene.disc({ at: on(x, z, 0.008), faces: [0, 1, 0.3], r: 0.0165, mat: neon, light: [1, 1, 0, 0] });
  };
  for (let k = -8; k <= 8; k++) for (let z = -WIDE; z < WIDE; z += 0.024) drawn(k * 0.42, z);
  for (let k = -3; k <= 3; k++) for (let x = -LONG; x < LONG; x += 0.024) drawn(x, k * 0.42 + 0.1);

  // ── the score: a drum of numbers turns behind the glass ──
  scene.add(without(box(PANEL[0], PANEL[1], PANEL[2], 1.36, 0.27, 0.09, 0.03), score.gap), (x, y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 && Math.abs(x) < 1.29 && Math.abs(y - PANEL[1]) < 0.2 ? black : steel, tone: nz > 0.5 ? 1 : 0.8 }));
  display(scene, "SCORE", [-1.12, PANEL[1], PANEL[2] + 0.1], P, colours.cyan);
  display(scene, "00", [FIRST + P * 4, PANEL[1], PANEL[2] + 0.1], P, colours.gold);
  // The slot, and the coin that waits in front of it.
  const slot: Vec3 = [SLOT, PANEL[1], PANEL[2] + 0.1];
  scene.add(box(slot[0], slot[1], slot[2] - 0.005, 0.1, 0.15, 0.012, 0.01), { mat: colours.red, tone: 0.9 });
  scene.add(box(slot[0], slot[1], slot[2] + 0.006, 0.02, 0.1, 0.008), black);
  const coin = scene.part({ pivot: [slot[0], slot[1] + 0.44, slot[2] + 0.1], axis: [0, 1, 0], turns: 6 });
  scene.add(tipped(cylinder(slot[0], slot[1] + 0.44, slot[2] + 0.1, 0.12, 0.016, 0.008), [slot[0], slot[1] + 0.44, slot[2] + 0.1], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: colours.gold, tone: flat(x - slot[0], y - slot[1] - 0.44) < 0.07 ? 1.15 : 0.85 }), { part: coin });

  // ── a city under its dome ──
  const C: Vec3 = on(-1.95, 0.05);
  scene.add(cylinder(C[0], C[1] + 0.03, C[2], 0.88, 0.06, 0.02), { mat: steel, tone: 0.8 });
  for (const [x, z, h, r] of [[-0.06, -0.18, 0.68, 0.15], [-0.42, 0, 0.44, 0.15], [0.34, -0.08, 0.52, 0.14], [-0.2, 0.36, 0.26, 0.15], [0.24, 0.38, 0.34, 0.13], [-0.62, 0.3, 0.2, 0.1], [0.62, 0.26, 0.24, 0.1]]) {
    const top = C[1] + 0.09 + h;
    scene.add(together(box(C[0] + x, C[1] + 0.09 + h / 2, C[2] + z, r, h / 2, r, 0.02), cylinder(C[0] + x, top + 0.02, C[2] + z, r * 0.62, 0.03)), (_x, y) => ({ mat: tower, tone: y > top - 0.03 ? 1.3 : 0.85 }));
    // Its windows, floor by floor: most of them lit.
    for (let j = 0; j < Math.floor((h - 0.05) / 0.09); j++) for (let i = -1; i <= 1; i++) {
      if (kit.rnd() > 0.24) for (const dy of [0, 0.03]) scene.disc({ at: [C[0] + x + i * r * 0.58, C[1] + 0.16 + j * 0.09 + dy, C[2] + z + r + 0.008], faces: [0, 0, 1], r: 0.0195, mat: window, light: [1, 0.4, 0, 0] });
    }
  }
  scene.lamp([C[0], C[1] + 0.35, C[2] + 0.8], { reach: 1, power: 0.7, group: 1, halo: 0.5 });
  const shield = scene.part({ pivot: C });
  const [ARCH, dome] = [0.85, (a: number, up: number) => {
    const way: Vec3 = [Math.cos(a) * Math.cos(up), Math.sin(up), Math.sin(a) * Math.cos(up)];
    scene.disc({ at: [C[0] + way[0] * ARCH, C[1] + 0.08 + way[1] * ARCH, C[2] + way[2] * ARCH], faces: way, r: 0.0145, mat: beam, moves: DISC.part + shield, light: [1, 1, 0, 0] });
  }] as const;
  for (let k = 0; k < 10; k++) for (let up = 0; up < Math.PI / 2; up += 0.03) dome((k / 10) * TAU, up);
  for (const up of [0.04, 0.55, 1.02]) for (let a = 0; a < TAU; a += 0.03 / Math.cos(up)) dome(a, up);

  // ── a dish that listens, and two of the crew ──
  const D: Vec3 = on(1.72, -0.28, 0.42);
  scene.add(together(pole([D[0], D[1] - 0.45, D[2]], [D[0], D[1], D[2]], 0.05, 0.035), ...[0, 1, 2].map((k) => pole([D[0] + Math.cos(k * 2.1 + 0.5) * 0.24, D[1] - 0.45, D[2] + Math.sin(k * 2.1 + 0.5) * 0.24], [D[0], D[1] - 0.16, D[2]], 0.024))), { mat: steel, tone: 0.8 });
  const dish = scene.part({ pivot: D, axis: [0, 1, 0], swing: 0.6, beats: 1 });
  scene.put(new Thing()
    .add(tipped(shape((x, y, z) => Math.max(Math.abs(length(x, y - 0.5, z) - 0.56) - 0.02, y - 0.18), [0, 0.1, 0], 0.5), [0, 0, 0], [1, 0, 0], 0.95), (_x, _y, _z, _nx, ny, nz) => ({ mat: white, tone: ny + nz > 0 ? 1 : 0.7 }))
    .add(tipped(together(pole([0, -0.04, 0], [0, 0.42, 0], 0.016), sphere(0, 0.44, 0, 0.045)), [0, 0, 0], [1, 0, 0], 0.95), colours.red), [D[0], D[1] + 0.04, D[2]], { part: dish });
  const crew = [[1.05, 0.62, 0.25, "orange"], [1.42, 0.78, -0.2, "lime"]].map(([x, z, yaw, mat], k) => {
    const at = on(x as number, z as number);
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.06, beats: 3 + k });
    scene.put(new Thing()
      .add(together(capsule([-0.05, 0.03, 0], [-0.05, 0.13, 0], 0.035), capsule([0.05, 0.03, 0], [0.05, 0.13, 0], 0.035)), white)
      .add(melted(0.02, ellipsoid(0, 0.24, 0, 0.085, 0.1, 0.07), capsule([-0.08, 0.28, 0], [k ? -0.17 : -0.12, k ? 0.42 : 0.18, 0.02], 0.03), capsule([0.08, 0.28, 0], [k ? 0.12 : 0.17, k ? 0.18 : 0.42, 0.02], 0.03)), colours[mat as string])
      .add(sphere(0, 0.42, 0, 0.1), (_x, y, z) => (z > 0.045 && Math.abs(y - 0.425) < 0.06 ? { mat: black, tone: 2.2 } : { mat: white, tone: 1 }))
      .add(box(0, 0.25, -0.08, 0.06, 0.08, 0.035, 0.01), steel), at, { yaw: yaw as number, size: 1.12, part });
    return part;
  });

  // ── the ship, which follows ──
  const S: Vec3 = [0, -0.36, 1.05];
  const SHIP = ["      w      ", "      w      ", "     wbw     ", "     wbw     ", "    wwbww    ", " r  wwwww  r ", " w  wwwww  w ", " w wwwwwww w ", "wwwwwwwwwwwww", "wwrwwwwwwwrww", "wr  wdddw  rw", "    d   d    "];
  const ship = scene.follower({ home: S, from: [-2.95, S[1], S[2]], to: [2.95, S[1], S[2]], speed: 13, strolls: 24 });
  const hull = scene.part({ pivot: S, with: { who: ship } });
  const craft = new Thing().add(blocks(SHIP, 0.075), (_x, _y, _z, _nx, _ny, nz) => (nz > 0.5 ? null : { mat: white, tone: 0.66 }));
  SHIP.forEach((row, j) => [...row].forEach((c, i) => {
    if (c === " ") return;
    for (const a of [-0.25, 0.25]) for (const b of [-0.25, 0.25]) craft.disc({ at: [(i - 6 + a) * V, (5.5 - j + b) * V, 0.08], faces: [0, 0.1, 1], r: V * 0.5, mat: { w: white, b: colours.cyan, r: colours.red, d: steel }[c]!, tone: 1.06 - 0.018 * j - 0.05 * Math.abs(i - 6), light: open });
  }));
  scene.put(craft, S, { part: hull });
  const flame = scene.part({ pivot: [S[0], S[1] - 6 * V, S[2]], move: [0, 0.035, 0], beats: 40, with: { who: ship } });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) scene.disc({ at: [S[0] + s * V * 2, S[1] - (6.1 + i * 0.62) * V, S[2]], faces: [0, 0, 1], r: 0.044 - i * 0.0058, mat: i < 2 ? spark : colours.orange, moves: DISC.part + flame, light: [1, 1, 0, 0] });

  // ── the aliens ──
  const fly = ALIENS.map(({ rows, at, mat }, k) => {
    const home: Vec3 = [at[0], at[1], 0];
    const part = scene.part({ pivot: home, axis: [0.25, 0.3, 0.92], swing: 0.09, move: [0.17, 0.02, 0], beats: 3, start: k < 4 ? 0 : Math.PI });
    const t = new Thing().add(blocks(rows, 0.095), (_x, _y, _z, _nx, _ny, nz) => (nz > 0.5 ? null : { mat: colours[mat], tone: 0.6 }));
    rows.forEach((row, j) => [...row].forEach((c, i) => {
      if (c === " ") return;
      for (const a of [-0.25, 0.25]) for (const b of [-0.25, 0.25]) t.disc({ at: [(i + 0.5 + a - row.length / 2) * V, (rows.length / 2 - 0.5 - j + b) * V, 0.1], faces: [0, 0.1, 1], r: V * 0.5, mat: c === "o" ? white : c === "#" ? black : colours[mat], tone: c === "d" ? 0.7 : 1.08 - (0.22 * j) / rows.length, light: open });
    }));
    scene.put(t, home, { part });
    return part;
  });

  // ── the mothership, with one who comes down by parachute ──
  const M: Vec3 = [0, 2.66, -0.5];
  const mother = scene.part({ pivot: M, axis: [0, 0, 1], swing: 0.05, move: [0.5, 0.03, 0], beats: 1 });
  scene.put(new Thing()
    .add(lathe([0, 0, 0], [[-0.17, 0.02], [-0.15, 0.3], [-0.05, 0.78], [0, 0.95], [0.05, 0.9], [0.13, 0.5], [0.17, 0.36]]), (x, y, z) => {
      const a = fract((Math.atan2(z, x) / TAU) * 18);
      return y > -0.03 && y < 0.035 && a < 0.5 ? { mat: Math.floor((Math.atan2(z, x) / TAU) * 18) % 2 ? spark : neon, tone: 1 } : { mat: steel, tone: y > 0.03 ? 1.02 : 0.6 };
    })
    .add(ellipsoid(0, 0.16, 0, 0.38, 0.27, 0.38), (x, y, z) => ({ mat: colours.violet, tone: flat(x + 0.12, y - 0.28) < 0.09 && z > 0 ? 1.5 : 0.95 })), M, { part: mother });
  const Q: Vec3 = [1.6, 0.2, -1.8];
  const jumps = scene.part({ pivot: Q, axis: [0, 0, 1], away: true, swing: 0.16, beats: 8 });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(length(x, (y - 0.36) * 1.25, z) - 0.33) - 0.018, 0.36 - y), [0, 0.5, 0], 0.36), (x, _y, z) => ({ mat: fract((Math.atan2(z, x) / TAU) * 5) < 0.5 ? white : colours.pink, tone: 1 }))
    .add(together(...[-0.3, 0.3, -0.12, 0.12].map((x) => pole([x, 0.38, 0], [0, 0.06, 0], 0.011))), white)
    .add(melted(0.02, sphere(0, 0, 0, 0.1), capsule([-0.08, 0, 0], [-0.13, 0.12, 0], 0.024), capsule([0.08, 0, 0], [0.13, 0.12, 0], 0.024), capsule([-0.04, -0.08, 0], [-0.05, -0.17, 0], 0.026), capsule([0.04, -0.08, 0], [0.05, -0.17, 0], 0.026)), colours.lime)
    .disc({ at: [-0.035, 0.025, 0.1], faces: [0, 0, 1], r: 0.024, mat: black, light: open }).disc({ at: [0.035, 0.025, 0.1], faces: [0, 0, 1], r: 0.024, mat: black, light: open }), Q, { part: jumps });
  for (let i = 0; i < 80; i++) scene.disc({ at: [kit.between(-3.3, 3.3), kit.between(-0.4, 2.9), kit.between(-1.4, -0.9)], faces: [0, 0, 1], r: kit.between(0.011, 0.02), mat: i % 4 ? white : spark, moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  // ── what a touch does ──
  const laser = burstOf(scene, { speed: 8.5, gravity: 0, seconds: 0.5, whole: true, who: ship, at: S }, Array.from({ length: 34 }, (_, i) => ({ at: [S[0] + (i % 2 ? 0.022 : -0.022), S[1] + 0.46, S[2]] as Vec3, faces: [0, 1, 0] as Vec3, r: 0.034, mat: i % 5 ? beam : white, start: i / 34 })));
  const hit = () => score.goesOn(0.24);
  const away = (k: number): Vec3 => [Math.sign(ALIENS[k].at[0] || 0.4) * 9, 7, -52];
  ALIENS.forEach(({ at, mat, verb }, k) => {
    const boom = scene.burst({ at: [at[0], at[1], 0.12], count: 64, mat: [colours[mat], spark, white], r: 0.042, speed: 2.3, gravity: 0.4, seconds: 1.1, ball: true, wide: 0.1 });
    scene.spot(verb, [at[0], at[1], 0], 0.48, act.burst(laser), act.burst(boom, 0.2), act.go(fly[k], 4.6, { move: away(k), turn: 16, after: 0.18 }), hit());
  });
  scene.spot("Drop in a coin", [slot[0], slot[1] + 0.2, slot[2] + 0.05], 0.36, act.go(coin, 1.3, { move: [0, -0.44, -0.18] }), ...fly.map((p, k) => act.go(p, 5, { move: [ALIENS[k].at[0] * 0.8, 1.2, -55], turn: 6, after: 0.9 + k * 0.12 })));
  scene.spot("Raise or lower the shield", [C[0], C[1] + 0.45, C[2]], 0.72, act.flip(shield, 0.35, { move: [0, -60, 0] }));
  scene.spot("Spin the radar dish", D, 0.42, act.spin(dish, 4, 3));
  scene.spot("Cheer with the crew", [on(1.05, 0.62, 0.3), on(1.42, 0.78, 0.3)], 0.24, ...crew.flatMap((p, k) => [0, 0.45, 0.9].map((after) => act.hop(p, 0.4, 0.14, { after: after + k * 0.2 }))));
  scene.spot("Send down a parachute", M, 0.8, act.swing(mother, 1.6, { turn: 0.12 }), act.pass(jumps, 8, [0.95, -2.35, 0], 0.2));
  return scene;
}
