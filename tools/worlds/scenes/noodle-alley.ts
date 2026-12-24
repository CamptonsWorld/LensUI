import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, watching } from "../animals";
import { burstOf, lathe, written } from "../extras";
import { Kit, shadeOf } from "../kit";
import { LINE } from "../line";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";
import { COLOURS, DEEP, block, folk, lantern, neon, neonStreet, oval, picture, reel, skyline } from "../street";

export function noodleAlley(): Scene {
  const scene = new Scene("noodle-alley", "Noodle alley", { ...COLOURS, grass: "#5CC57E", roof: "#F0803E", wood: "#A5674A", pine: "#5B49B4" });
  scene.about = "Steam, lanterns and wet neon late at night. An octopus under the street does the dishes for the noodle bar.";
  scene.words = "neon city night street food ramen soup bowl chopsticks crab restaurant robot waiter vending machine lanterns cat cook washing up cyberpunk rain puddles";
  const kit = new Kit(scene, 1213);

  // ── the street, with the octopus's kitchen under it ──
  const DRAIN = { x: 0.35, w: 1.62, low: -1.04, high: -0.13, back: 0.82 };
  const drain = (x: number, y: number, z: number) => Math.max(Math.abs(x - DRAIN.x) - DRAIN.w, DRAIN.low - y, y - DRAIN.high, DRAIN.back - z);
  /** The blue of dishes, water and a drinks machine: no sign, so it doesn't go out with them. */
  const china = kit.mat("china blue", { surface: "water", gain: 0.9, glow: 0.42, grain: 0.05 });
  const tile = kit.mat("paving", { surface: "metal", gain: 0.72, glow: 0.26, grain: 0.08 });
  const SURFACE = -0.62;
  const HOLE: [number, number] = [-0.62, 1.34];
  const street = neonStreet(scene, kit, {
    mirrors: [[-1.3, 1.05, "amber"], [1.4, 0.75, "amber"], [-3.35, 0.42, "cyan"], [0.08, 0.2, "pink"], [3.2, 0.5, "pink"], [-4.6, 0.4, "pink"], [4.8, 0.5, "cyan"]],
    cut: drain,
    deep: (x) => DEEP + 0.42 * clamp((DRAIN.w + 0.42 - Math.abs(x - DRAIN.x)) * 3, 0, 1),
    lining: (x, y, _z, up) => (up > 0.5 ? { mat: tile, tone: 0.9 } : y < SURFACE ? { mat: china, tone: 0.44 + 0.16 * (y - SURFACE) + 0.05 * noise(x * 3, y * 5, 2) } : { mat: tile, tone: fract(x / 0.11) < 0.13 || fract(y / 0.075) < 0.18 ? 0.95 : 1.35 }),
    covers: [[2.0, 0.92], [-3.0, 0.5]],
  });
  const { asphalt, red, pale, black, iron, paper, amber, scarlet, pink, cyan, room, tan, skin } = street;
  const [orange, wood, violet, green] = [
    kit.mat("orange", { surface: "roof", gain: 1.04, glow: 0.44, grain: 0.05 }),
    kit.mat("counter", { surface: "wood", gain: 1.1, glow: 0.34, grain: 0.07 }),
    kit.mat("violet wall", { surface: "pine", gain: 0.82, glow: 0.24, grain: 0.07 }),
    kit.mat("green", { surface: "grass", gain: 1, glow: 0.4, grain: 0.06 }),
  ];
  const FLOOR = 0.05;

  // ── the houses behind ──
  block(scene, street, { x: -1.32, z: -0.66, w: 1.3, from: 1.0, high: 2.3, mat: violet, rows: [1.42, 1.86], across: 6, lit: 0.5 });
  block(scene, street, { x: 1.42, z: -0.62, w: 1.22, from: 0.86, high: 2.05, mat: asphalt, rows: [], across: 1 });
  block(scene, street, { x: -3.5, z: -0.5, w: 0.84, high: 2.12, mat: asphalt, rows: [1.06, 1.78], across: 4, lit: 0.6 });
  block(scene, street, { x: -5.1, z: -0.4, w: 0.7, high: 2.46, mat: violet, rows: [0.36, 0.86, 1.36, 1.86], across: 3 });
  block(scene, street, { x: 3.4, z: -0.52, w: 0.74, high: 2.4, mat: violet, rows: [1.6, 2.02], across: 3, lit: 0.6 });
  block(scene, street, { x: 5.0, z: -0.42, w: 0.8, high: 1.94, mat: asphalt, rows: [0.4, 0.95, 1.5], across: 3 });
  skyline(scene, street, [[-4.2, 0.42, 1.9, 2.75], [-2.62, 0.34, 1.5, 2.5], [0.08, 0.4, 1.4, 2.95], [2.72, 0.32, 1.5, 2.6], [4.2, 0.4, 1.4, 2.8]]);

  // ── the noodle bar: a room open to the street, a counter, a cook ──
  const BAR = { x: -1.32, w: 1.18, back: -1.2, front: -0.36, high: 0.98 };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - BAR.x) - BAR.w - 0.05, FLOOR - 0.03 - y, y - BAR.high - 0.05, BAR.back - 0.05 - z, z - BAR.front, -Math.max(Math.abs(x - BAR.x) - BAR.w, y - BAR.high, BAR.back - z)), [BAR.x, 0.45, -0.78], 1.4), (x, y, z, _nx, up) => {
    if (z > BAR.front - 0.02) return { mat: wood, tone: 1.05 };
    if (up < -0.5) return { mat: wood, tone: 0.8 };
    return y < 0.3 ? { mat: wood, tone: 0.9 } : { mat: wood, tone: fract(x / 0.17) < 0.09 ? 1.0 : 1.28 };
  });
  scene.lamp([BAR.x - 0.5, 0.86, -0.72], { reach: 1, power: 1.1, group: 1 });
  scene.lamp([BAR.x + 0.55, 0.86, -0.72], { reach: 1, power: 1.1, group: 1 });
  scene.lamp([BAR.x, 0.42, 0.02], { reach: 0.9, power: 0.7, group: 1 });
  const TOP = 0.33;
  scene.add(box(BAR.x, FLOOR + 0.13, -0.5, BAR.w, 0.13, 0.05, 0.006), (x) => ({ mat: wood, tone: fract(x / 0.095) < 0.16 ? 0.7 : 1 }));
  scene.add(box(BAR.x, TOP, -0.49, BAR.w, 0.018, 0.12, 0.008), { mat: wood, tone: 1.35 });
  // Shelves of bowls at the back, and two pots that steam.
  for (const y of [0.56, 0.76]) {
    scene.add(box(BAR.x, y, -1.13, BAR.w - 0.06, 0.012, 0.07, 0.004), wood);
    for (let i = 0; i < 13; i++) if (shadeOf(i, y * 9) > 0.2) for (let k = 0; k < 1 + Math.floor(shadeOf(i, y) * 3); k++) scene.add(cylinder(BAR.x - 1.02 + i * 0.17, y + 0.026 + k * 0.022, -1.12, 0.052 - 0.004 * k, 0.012, 0.005), i % 3 ? pale : i % 2 ? red : china);
  }
  const pot = (x: number) => {
    scene.add(cylinder(x, 0.36, -0.86, 0.14, 0.11, 0.012), (_x, y) => ({ mat: iron, tone: y > 0.45 ? 2.2 : 1.6 }));
    scene.add(cylinder(x, 0.475, -0.86, 0.115, 0.006, 0.002), { mat: orange, tone: 0.82 }, { shadow: false });
    scene.put(kit.steam(16, 0.08), [x, 0.5, -0.86]);
  };
  pot(-1.98);
  pot(-1.55);
  scene.add(box(-1.76, 0.15, -0.86, 0.42, 0.11, 0.15, 0.006), { mat: iron, tone: 1.1 });
  // The cook has a cloth round his head, and shakes a strainer that swings from his hand.
  const COOK: Vec3 = [-1.1, 0.09, -0.8];
  scene.put(folk(kit, street, { coat: pale, legs: iron, left: "front", right: "up" }).add(cylinder(0, 0.488, 0, 0.082, 0.014, 0.005), red), COOK);
  const HAND: Vec3 = [COOK[0] - 0.17, COOK[1] + 0.52, COOK[2] + 0.06];
  const strainer = scene.part({ pivot: HAND, axis: [0, 0, 1], swing: 0.16, beats: 8 });
  scene.put(new Thing().add(pole([0, 0.02, 0], [-0.14, -0.14, 0.05], 0.013), iron).add(shape((x, y, z) => Math.max(Math.abs(flat(flat(x + 0.17, z - 0.06), Math.min(0, y + 0.13)) - 0.066) - 0.011, y + 0.13, -0.24 - y), [-0.17, -0.18, 0.06], 0.11), { mat: iron, tone: 2.4 }), HAND, { part: strainer });
  const toss = scene.part({ pivot: [HAND[0] - 0.17, HAND[1] - 0.12, HAND[2] + 0.06], axis: [0, 0, 1] });
  const strands = new Thing();
  for (let k = 0; k < 9; k++) for (let i = 0; i < 12; i++) strands.disc({ at: [(k - 4) * 0.0135 + 0.012 * Math.sin(i * 0.9 + k), 0.03 - i * 0.012, 0.012 * ((k % 3) - 1)], faces: [0, 0.4, 1], r: 0.0115, mat: amber, tone: 0.9 + 0.2 * (k % 2) });
  scene.put(strands, [HAND[0] - 0.17, HAND[1] - 0.12, HAND[2] + 0.06], { part: toss });
  const steamUp = scene.burst({ at: [-1.75, 0.52, -0.84], count: 26, mat: kit.mat("mist"), r: 0.034, speed: 0.55, gravity: -0.35, seconds: 2.2, spread: 0.5, wide: 0.24, light: [1, 0.8, 0.2, 0] });
  const flame = scene.burst({ at: [-1.53, 0.5, -0.8], count: 46, mat: kit.mat("fire"), r: 0.05, speed: 0.5, gravity: -1.1, seconds: 1.1, spread: 0.35, wide: 0.16, light: [1, 0.2, 0, 0] });
  // Guests on stools: two from behind, one who turns round with a bowl.
  const stool = (x: number) => scene.add(together(cylinder(x, 0.215, -0.13, 0.066, 0.014, 0.006), pole([x, 0.05, -0.13], [x, 0.2, -0.13], 0.014), cylinder(x, 0.058, -0.13, 0.05, 0.008, 0.003)), (_x, y) => ({ mat: y > 0.2 ? red : iron, tone: 1.1 }));
  const bowl = (at: Vec3, mat: number, size = 1) => scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.03], [0.012, 0.034], [0.05, 0.07], [0.056, 0.072]]), (_x, y) => (y > 0.053 ? { mat: orange, tone: 0.825 } : mat)).add(together(sphere(-0.02, 0.056, 0.02, 0.018), sphere(0.03, 0.054, -0.01, 0.014)), amber, { shadow: false }), at, { size });
  for (const [x, coat, hair, yaw] of [[-2.2, green, undefined, Math.PI - 0.5], [-1.62, orange, tan, Math.PI + 0.3], [-0.72, asphalt, undefined, 0.35]] as const) {
    stool(x);
    scene.put(folk(kit, street, { coat, hair, legs: iron, sits: true, left: "front", right: "front", skin: x === -1.62 ? tan : undefined }), [x, 0.23, -0.13], { yaw });
    if (yaw > 1) bowl([x + 0.03, TOP + 0.02, -0.46], pale);
  }
  bowl([-0.68, 0.37, 0.035], red);
  stool(-0.3);
  bowl([-0.36, TOP + 0.02, -0.46], pale);

  // An awning, a short curtain, a row of lanterns and OPEN in neon.
  const AWNING = 1.05;
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - AWNING + (z + 0.36) * 0.34) - 0.018, Math.abs(x - BAR.x) - BAR.w - 0.1, -0.42 - z, z + 0.02), [BAR.x, AWNING - 0.05, -0.2], 1.3), (x) => (fract((x - BAR.x) / 0.3 + 0.25) < 0.5 ? red : pale));
  for (const [i, x] of [-1.12, -0.84, -0.56, -0.28, 0.56, 0.84, 1.12].entries()) scene.put(lantern(street, { r: 0.066, cord: 0.03, mat: i % 2 ? scarlet : amber }), [BAR.x + x, 0.96, -0.05]);
  // The great bowl on the roof. Chopsticks lift noodles out of it, and let them down.
  const GREAT: Vec3 = [-1.45, 1.08, -0.26];
  const crock = new Thing()
    .add(lathe([0, 0, 0], [[0, 0.2], [0.035, 0.19], [0.05, 0.24], [0.16, 0.4], [0.3, 0.47], [0.33, 0.475]]), (x, y, z) => {
      const round = Math.atan2(x, z) * 5.1;
      if (y > 0.3) return pale;
      if (y > 0.21 && y < 0.285) return (fract(round) < 0.62 && Math.abs(y - 0.248) > 0.016) || fract(round) < 0.14 || (fract(round) > 0.5 && fract(round) < 0.62) ? paper : red;
      return y < 0.045 ? pale : red;
    })
    .add(cylinder(0, 0.322, 0, 0.44, 0.014, 0.003), (x, _y, z) => ({ mat: orange, tone: 0.8 + 0.2 * noise(x * 8, 1, z * 8) }));
  for (let k = 0; k < 7; k++) for (let i = 0; i < 46; i++) { const a = -2.6 + i * 0.1; const r = 0.1 + k * 0.022; crock.disc({ at: [-0.12 + Math.cos(a) * r, 0.342 + 0.012 * Math.sin(i * 0.7 + k), 0.13 + Math.sin(a) * r * 0.9], faces: [0, 1, 0.5], r: 0.0135, mat: amber, tone: 0.86 + 0.2 * (k % 2) }); }
  crock
    .add(tipped(ellipsoid(0.24, 0.37, 0.16, 0.105, 0.05, 0.08), [0.24, 0.37, 0.16], [1, 0, 0], 0.5), (x, y, z) => (flat((x - 0.24) / 1.1, (y - 0.38) * 1.1 + (z - 0.17) * -0.5) < 0.052 && z > 0.15 ? { mat: amber, tone: 0.86 } : { mat: pale, tone: 1.1 }))
    .add(tipped(box(-0.34, 0.46, -0.06, 0.075, 0.15, 0.012, 0.006), [-0.34, 0.33, -0.06], [0, 0, 1], 0.22), { mat: black, tone: 1.5 })
    .add(tipped(cylinder(0.06, 0.4, -0.12, 0.085, 0.016, 0.006), [0.06, 0.4, -0.12], [1, 0, 0], 1.1), (x, y, z) => (Math.abs(flat(x - 0.06, flat(y - 0.4, z + 0.12)) - 0.042) < 0.013 ? pink : paper));
  for (let i = 0; i < 16; i++) crock.add(cylinder(0.32 * Math.sin(i * 2.4) * (0.4 + 0.6 * shadeOf(i)), 0.342, 0.34 * Math.cos(i * 2.4) * (0.3 + 0.7 * shadeOf(i, 2)), 0.016, 0.006, 0.002), green, { shadow: false });
  scene.put(crock, GREAT);
  const sticks = scene.part({ pivot: [GREAT[0] + 0.9, 1.78, GREAT[2]], axis: [0, 0, 1], swing: 0.03, move: [0, 0.035, 0], beats: 5 });
  const lift = new Thing().add(together(pole([-0.14, 0.78, 0.13], [0.86, 0.98, 0.02], 0.017, 0.028), pole([-0.14, 0.76, 0.07], [0.86, 1.05, -0.06], 0.017, 0.028)), (x) => ({ mat: x > 0.72 ? amber : red, tone: 1 }));
  for (let k = 0; k < 8; k++) for (let i = 0; i < 44; i++) lift.disc({ at: [-0.12 + k * 0.0235 + 0.01 * Math.sin(i * 0.33 + k * 1.3), 0.79 - i * 0.0128, 0.115 + 0.012 * ((k % 3) - 1)], faces: [0, 0.2, 1], r: 0.0135, mat: amber, tone: 0.84 + 0.22 * (k % 2) });
  scene.put(lift, GREAT, { part: sticks });
  const splash = scene.burst({ at: [GREAT[0] - 0.05, GREAT[1] + 0.4, GREAT[2] + 0.14], count: 26, mat: [amber, orange], r: 0.017, speed: 1.05, gravity: 2.6, seconds: 1.2, spread: 0.7, wide: 0.12, light: [1, 0.8, 0.2, 0] });

  // ── the crab house: a great crab over its door, which keeps an eye on you ──
  const CRAB: Vec3 = [1.45, 1.24, -0.28];
  const shell = new Thing()
    .add(melted(0.05, ellipsoid(0, 0, 0, 0.46, 0.25, 0.17), ellipsoid(0, 0.1, -0.02, 0.32, 0.19, 0.15)), (x, y, z) => (y < -0.1 - 0.12 * Math.abs(x) && z > 0 ? { mat: orange, tone: 1.1 } : { mat: red, tone: 0.94 + 0.14 * noise(x * 6, y * 6, 2) + (flat(Math.abs(x) - 0.2, y - 0.14) < 0.05 ? 0.3 : 0) }))
    .add(together(...[-1, 1].map((s) => pole([s * 0.12, 0.2, 0.05], [s * 0.135, 0.36, 0.09], 0.024))), red);
  for (let i = -9; i <= 9; i++) shell.disc({ at: [i * 0.0155, -0.045 - 0.028 * Math.cos((i / 9) * 1.35), 0.178 - 0.0016 * i * i * 0.1], faces: [0, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] });
  scene.put(shell, CRAB);
  // Neon rises behind it like a sun.
  neon(scene, cyan, oval(CRAB[0], CRAB[1] - 0.2, -0.595, 0.98, 0.94, 0.16, Math.PI - 0.16));
  for (let k = 1; k < 8; k++) { const a = (k * Math.PI) / 8; neon(scene, pink, [[CRAB[0] + 0.78 * Math.cos(a), CRAB[1] - 0.2 + 0.74 * Math.sin(a), -0.595], [CRAB[0] + 0.9 * Math.cos(a), CRAB[1] - 0.2 + 0.86 * Math.sin(a), -0.595]]); }
  const claws = scene.part({ pivot: CRAB, axis: [0, 0, 1], swing: 0.09, beats: 5 });
  const legs = scene.part({ pivot: CRAB, axis: [0, 0, 1], swing: 0.05, beats: 10, start: 1.2 });
  const [pinch, walk] = [new Thing(), new Thing()];
  for (const s of [-1, 1]) {
    pinch
      .add(melted(0.03, pole([s * 0.36, 0.06, 0.06], [s * 0.66, 0.0, 0.1], 0.058, 0.05), pole([s * 0.66, 0.0, 0.1], [s * 0.74, 0.24, 0.12], 0.054, 0.07)), red)
      .add(shape((x, y, z) => { const [u, v] = [(x - s * 0.72) * s, y - 0.4]; return Math.max(flat(u / 0.86, v) - 0.17, Math.abs(z - 0.12) - 0.07, 0.05 - Math.abs(u + 0.07 - v * 0.2) - Math.max(0, 0.03 - v) * 1.5) * 0.7; }, [s * 0.72, 0.4, 0.12], 0.24), (_x, y) => ({ mat: y > 0.5 ? orange : red, tone: 1.05 }));
    for (const [k, y] of [-0.03, -0.11, -0.18].entries()) walk.add(melted(0.02, pole([s * (0.38 - k * 0.06), y, 0.02], [s * (0.76 - k * 0.1), y - 0.02 + 0.02 * k, 0.05], 0.036, 0.03), pole([s * (0.76 - k * 0.1), y - 0.02 + 0.02 * k, 0.05], [s * (0.88 - k * 0.12), y - 0.24, 0.05], 0.03, 0.012)), { mat: red, tone: 0.9 + 0.08 * k });
  }
  scene.put(pinch, CRAB, { part: claws });
  scene.put(walk, CRAB, { part: legs });
  for (const s of [-1, 1]) scene.add(sphere(CRAB[0] + s * 0.14, CRAB[1] + 0.41, CRAB[2] + 0.1, 0.082), { mat: paper, tone: 1 }, { shadow: false });
  // Both pupils turn around a point behind the crab, so they stay side by side.
  const peek = scene.part({ pivot: [CRAB[0], CRAB[1] + 0.41, CRAB[2] - 0.42], watch: { front: [0, 0, 1], most: 0.055 } });
  for (const s of [-1, 1]) for (const [dx, dy, r] of [[0, 0, 0.031], [0.012, 0.012, 0.024], [-0.012, 0.012, 0.024], [0.012, -0.012, 0.024], [-0.012, -0.012, 0.024]]) scene.disc({ at: [CRAB[0] + s * 0.14 + dx, CRAB[1] + 0.41 + dy, CRAB[2] + 0.2], faces: [0, 0.2, 1], r, mat: black, moves: DISC.part + peek, light: [1, 1, 0, 0] });

  // Its door, a tank in the window, a curtain in three strips.
  const SHOP = { x: 1.42, w: 1.12, front: -0.4 };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - SHOP.x) - SHOP.w - 0.04, FLOOR - 0.03 - y, y - 0.86, -0.87 - z, z - SHOP.front, -Math.max(Math.abs(x - SHOP.x) - SHOP.w, y - 0.8, -0.82 - z)), [SHOP.x, 0.45, -0.7], 1.25), (x, _y, z, _nx, up) => (z > SHOP.front - 0.02 || up < -0.5 ? { mat: wood, tone: 0.92 } : { mat: wood, tone: fract(x / 0.2) < 0.08 ? 0.92 : 1.22 }));
  scene.lamp([SHOP.x, 0.66, -0.56], { reach: 0.9, power: 0.9, group: 1 });
  const TANK: Vec3 = [0.86, 0.34, -0.52];
  scene.add(box(TANK[0], 0.13, TANK[2], 0.42, 0.08, 0.12, 0.006), { mat: wood, tone: 0.9 });
  scene.add(box(TANK[0], TANK[1], TANK[2], 0.4, 0.15, 0.09, 0.006), (x, y) => ({ mat: cyan, tone: y < 0.24 ? 0.5 : 0.62 + 0.14 * noise(x * 5, y * 6, 1) }), { shadow: false });
  for (const [x, y, mat] of [[-0.24, 0.05, orange], [0.02, -0.03, scarlet], [0.24, 0.06, paper]] as const) for (let i = -4; i <= 4; i++) for (let j = -2; j <= 2; j++) if (flat(i / 4.4, j / 2.4) < 1 || (i === 4 && Math.abs(j) < 3)) scene.disc({ at: [TANK[0] + x + i * 0.0135, TANK[1] + y + j * 0.0135, TANK[2] + 0.098], faces: [0, 0, 1], r: 0.0112, mat, tone: i === -3 && j === 1 ? 0.2 : 1, moves: DISC.sway, start: 0.12, light: [1, 0.8, 0, 0] });
  // The menu, in pictures: a fish, a small crab, a prawn.
  scene.add(box(1.95, 0.615, -0.8, 0.5, 0.125, 0.012, 0.004), { mat: black, tone: 1.3 });
  picture(scene, ["   ooo   o", " ooooooooo", "oowoooooo ", " ooooooooo", "   ooo   o"], [1.62, 0.615, -0.78], { o: orange, w: paper }, { size: 0.0185 });
  picture(scene, ["r       r", "rr     rr", " r rrr r ", "  rrrrr  ", " rrrrrrr ", "r r   r r"], [1.95, 0.615, -0.78], { r: scarlet }, { size: 0.0185 });
  picture(scene, ["  ppppp  ", " pp   pp ", "      ppp", " g   ppp ", "ggppppp  "], [2.28, 0.615, -0.78], { p: pink, g: green }, { size: 0.0185 });
  scene.put(folk(kit, street, { coat: green, legs: black, left: "side", right: "down", hair: tan }), [1.9, FLOOR, -0.55], { size: 1.04 });

  // ── a sign between the two houses: a bowl, a fish, a star, a heart ──
  const BOARD: Vec3 = [0.05, 1.12, -0.2];
  scene.add(box(BOARD[0], BOARD[1], BOARD[2] - 0.02, 0.145, 0.62, 0.022, 0.008), { mat: black, tone: 1.2 });
  const at = (x: number, y: number): Vec3 => [BOARD[0] + x, BOARD[1] + y, BOARD[2] + 0.014];
  neon(scene, pink, [at(-0.125, -0.6), at(0.125, -0.6), at(0.125, 0.6), at(-0.125, 0.6), at(-0.125, -0.6)]);
  neon(scene, cyan, [...oval(BOARD[0], BOARD[1] + 0.44, BOARD[2] + 0.014, 0.078, 0.075, Math.PI, Math.PI * 2), at(-0.078, 0.44)]);
  neon(scene, pink, [at(-0.05, 0.47), at(0.09, 0.55)]);
  neon(scene, room, [...oval(BOARD[0] - 0.016, BOARD[1] + 0.2, BOARD[2] + 0.014, 0.06, 0.04, 0.5, Math.PI * 2 - 0.5), at(0.085, 0.245), at(0.085, 0.155), at(0.036, 0.219)]);
  neon(scene, cyan, Array.from({ length: 11 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5; const r = i % 2 ? 0.032 : 0.08; return at(Math.cos(a) * r, -0.05 + Math.sin(a) * r); }));
  neon(scene, pink, Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return at(0.0048 * 16 * Math.sin(a) ** 3, -0.32 + 0.0052 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))); }));
  scene.lamp([BOARD[0], BOARD[1], 0.12], { reach: 0.62, power: 0.8, group: 0, halo: 0.34 });
  scene.add(box(0.86, 0.68, -0.382, 0.3, 0.105, 0.01, 0.004), { mat: black, tone: 1.3 });
  written(scene, "OPEN", { at: [0.86, 0.602, -0.362], size: 0.0305, mat: cyan });

  // ── drinks machines, warm enough for a cat to sit on ──
  for (const [x, mat] of [[-3.62, red], [-3.16, china]] as const) {
    scene.add(box(x, 0.4, -0.24, 0.205, 0.35, 0.13, 0.014), { mat, tone: 0.95 });
    for (let i = 0; i < 11; i++) for (let j = 0; j < 14; j++) scene.disc({ at: [x - 0.155 + i * 0.0165, 0.42 + j * 0.0165, -0.104], faces: [0, 0, 1], r: 0.0135, mat: room, tone: 0.86 });
    for (let k = 0; k < 9; k++) for (const [dy, r] of [[0, 0.021], [0.022, 0.02]]) scene.disc({ at: [x - 0.127 + (k % 3) * 0.053, 0.45 + Math.floor(k / 3) * 0.078 + dy, -0.096], faces: [0, 0, 1], r, mat: [red, green, orange, cyan, pink][(k * 3 + Math.round(x)) % 5 < 0 ? 0 : Math.abs(k * 3 + Math.round(x)) % 5], light: [1, 0.8, 0, 0] });
    scene.add(box(x - 0.04, 0.17, -0.112, 0.125, 0.045, 0.012, 0.004), { mat: black, tone: 1.4 });
    for (let k = 0; k < 5; k++) scene.disc({ at: [x + 0.12, 0.48 + k * 0.035, -0.1], faces: [0, 0, 1], r: 0.013, mat: k ? pale : cyan });
  }
  neon(scene, pink, [[-3.2, 1.62, -0.47], [-3.2, 1.36, -0.47], [-3.28, 1.36, -0.47], [-3.14, 1.2, -0.47], [-3.0, 1.36, -0.47], [-3.08, 1.36, -0.47], [-3.08, 1.62, -0.47], [-3.2, 1.62, -0.47]]);
  const can = scene.part({ pivot: [-3.2, 0.17, -0.07], axis: [0, 0, 1], shown: [0, -0.02, 0.1] });
  scene.put(new Thing().add(cylinder(0, 0, 0, 0.038, 0.06, 0.008), (_x, y) => (y > 0.045 || Math.abs(y - 0.005) < 0.014 ? paper : orange)), [-3.2, 0.17, -0.2], { part: can });
  const cat = watching(scene, catOf(kit, { coat: tan, marks: pale, pattern: "socks", eyes: green, nose: orange, whiskers: pale, pose: "loaf" }), [-3.4, 0.75, -0.25], { size: 0.72, yaw: 0.2 });

  // ── a table on the pavement, and the robot that waits on it ──
  const TABLE: Vec3 = [1.02, FLOOR, 0.04];
  scene.add(together(cylinder(TABLE[0], 0.24, TABLE[2], 0.15, 0.012, 0.005), pole([TABLE[0], 0.06, TABLE[2]], [TABLE[0], 0.23, TABLE[2]], 0.016), cylinder(TABLE[0], 0.06, TABLE[2], 0.075, 0.008, 0.003)), (_x, y) => ({ mat: y > 0.22 ? red : iron, tone: 1 }));
  for (const [s, coat, hair] of [[-1, pale, undefined], [1, pink, tan]] as const) {
    scene.add(together(cylinder(TABLE[0] + s * 0.28, 0.2, TABLE[2], 0.062, 0.012, 0.005), pole([TABLE[0] + s * 0.28, 0.05, TABLE[2]], [TABLE[0] + s * 0.28, 0.19, TABLE[2]], 0.013)), iron);
    scene.put(folk(kit, street, { coat, hair, legs: s < 0 ? asphalt : violet, sits: true, left: "front", right: s < 0 ? "side" : "front" }), [TABLE[0] + s * 0.28, 0.215, TABLE[2]], { yaw: -s * 0.75 });
  }
  bowl([TABLE[0] - 0.06, 0.253, TABLE[2] + 0.02], pale, 0.9);
  const waiter = scene.part({ pivot: [0.36, FLOOR, 0.06], swing: 0.22, beats: 4 });
  const robot = new Thing()
    .add(together(...[-0.07, 0.07].map((x) => reel(x, 0.045, 0.02, 0.045, 0.03))), { mat: black, tone: 1.3 })
    .add(melted(0.03, cylinder(0, 0.17, 0, 0.09, 0.085, 0.03), ellipsoid(0, 0.26, 0, 0.075, 0.04, 0.07)), (_x, y) => (Math.abs(y - 0.12) < 0.012 ? cyan : pale))
    .add(box(0, 0.385, 0.0, 0.115, 0.078, 0.075, 0.035), (x, y, z) => (z > 0.05 && Math.abs(x) < 0.085 && Math.abs(y - 0.385) < 0.048 ? { mat: black, tone: 1.2 } : pale))
    .add(pole([0, 0.46, 0], [0, 0.54, 0], 0.01), iron)
    .add(sphere(0, 0.55, 0, 0.022), scarlet, { shadow: false })
    .add(together(capsule([-0.08, 0.23, 0.01], [-0.13, 0.215, 0.13], 0.02), capsule([0.08, 0.23, 0.01], [0.13, 0.215, 0.13], 0.02)), iron)
    .add(box(0, 0.232, 0.16, 0.16, 0.009, 0.07, 0.004), { mat: iron, tone: 1.9 });
  for (const s of [-1, 1]) for (const [dx, dy] of [[0, 0], [0.012, 0], [0, 0.012], [0.012, 0.012]]) robot.disc({ at: [s * 0.04 + dx - 0.006, 0.385 + dy, 0.082], faces: [0, 0, 1], r: 0.0105, mat: cyan, light: [1, 0.5, 0, 0] });
  for (let i = -3; i <= 3; i++) robot.disc({ at: [i * 0.0085, 0.357 + 0.0012 * i * i, 0.082], faces: [0, 0, 1], r: 0.0078, mat: cyan, light: [1, 0.5, 0, 0] });
  scene.put(robot, [0.36, FLOOR, 0.06], { part: waiter });
  for (const x of [0.29, 0.43]) scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.03], [0.012, 0.034], [0.05, 0.062], [0.056, 0.064]]), (_x, y) => (y > 0.053 ? { mat: orange, tone: 0.825 } : x < 0.36 ? red : pale)), [x, FLOOR + 0.241, 0.22], { part: waiter });

  // ── under the street: the octopus, up to its eyes in dishes ──
  scene.add(box(DRAIN.x, SURFACE, (DRAIN.back + LINE.front) / 2, DRAIN.w, 0.012, (LINE.front - DRAIN.back) / 2, 0.002), (x, _y, z) => ({ mat: china, tone: noise(x * 6, 2, z * 6) > 0.3 ? 1.2 : 0.86 }), { shadow: false });
  scene.lamp([DRAIN.x + 0.3, -0.18, 1.44], { reach: 0.9, power: 1, group: 1 });
  const HEAD: Vec3 = [0.55, -0.4, 1.27];
  const watcher = scene.part({ pivot: [HEAD[0], HEAD[1] - 0.08, HEAD[2]], axis: [0, 0, 1], swing: 0.045, beats: 4, watch: { front: [0, 0, 1], most: 0.5 } });
  const mantle = new Thing()
    .add(melted(0.05, ellipsoid(0, 0.02, -0.06, 0.21, 0.2, 0.17), ellipsoid(0, -0.1, 0.02, 0.17, 0.1, 0.14)), (x, y, z) => ({ mat: orange, tone: 0.98 + (noise(x * 9, y * 9, z * 9) > 0.34 ? -0.18 : 0) }))
    .add(together(sphere(-0.09, -0.04, 0.115, 0.057), sphere(0.09, -0.04, 0.115, 0.057)), { mat: paper, tone: 1 }, { shadow: false })
    .add(shape((x, y, z) => Math.max(Math.abs(y - 0.13) - 0.045, flat(x, z + 0.04) - 0.19) * 0.8, [0, 0.13, -0.04], 0.2), (_x, y) => (Math.abs(y - 0.13) < 0.013 ? red : pale));
  for (const s of [-1, 1]) for (const dy of [-0.014, 0.004, 0.02]) mantle.disc({ at: [s * 0.086, -0.042 + dy, 0.186], faces: [0, 0.2, 1], r: 0.023, mat: black, light: [1, 1, 0, 0] });
  for (let i = -5; i <= 5; i++) mantle.disc({ at: [i * 0.0115, -0.128 + 0.0011 * i * i, 0.158 - 0.0006 * i * i], faces: [0, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] });
  scene.put(mantle, HEAD, { part: watcher });
  /** An arm along these points, thick at its root, with suckers on the side it shows. */
  const armOf = (t: Thing, way: Vec3[], r = 0.055) => {
    t.add(melted(0.02, ...way.slice(1).map((to, i) => pole(way[i], to, r * (1 - (0.72 * i) / way.length), r * (1 - (0.72 * (i + 1)) / way.length)))), { mat: orange, tone: 1.02 });
    way.slice(1).forEach((to, i) => { for (let k = 0; k < 4; k++) { const u = (k + 0.5) / 4; const w = r * (1 - (0.72 * (i + u)) / way.length); t.disc({ at: [mix(way[i][0], to[0], u), mix(way[i][1], to[1], u) - w * 0.35, mix(way[i][2], to[2], u) + w * 0.98], faces: [0, -0.2, 1], r: Math.max(0.011, w * 0.3), mat: skin, light: [1, 0.8, 0, 0] }); } });
    return t;
  };
  const dish = (r = 0.085, mat = pale) => new Thing().add(tipped(cylinder(0, 0, 0, r, 0.011, 0.005), [0, 0, 0], [1, 0, 0], Math.PI / 2 - 0.25), (x, y) => (Math.abs(flat(x, y) - r * 0.66) < 0.012 ? red : mat));
  scene.put(armOf(new Thing(), [[0.36, -0.66, 1.26], [0.12, -0.86, 1.32], [-0.1, -0.78, 1.36], [-0.14, -0.58, 1.37], [-0.06, -0.44, 1.37]]));
  scene.put(dish(0.105, amber), [-0.05, -0.36, 1.4]);
  scene.put(armOf(new Thing(), [[0.74, -0.68, 1.26], [1.0, -0.86, 1.34], [1.26, -0.8, 1.38], [1.32, -0.62, 1.38]]));
  scene.put(armOf(new Thing(), [[0.6, -0.68, 1.3], [0.56, -0.9, 1.4], [0.72, -0.98, 1.43], [0.86, -0.92, 1.43]], 0.05));
  scene.put(armOf(new Thing(), [[0.46, -0.68, 1.3], [0.3, -0.92, 1.4], [0.1, -0.98, 1.43], [0.0, -0.92, 1.43]], 0.05));
  // Two arms scrub: one holds the brush, one the plate.
  const scrub = scene.part({ pivot: [0.92, -0.5, 1.36], axis: [0, 0, 1], swing: 0.13, move: [0.03, 0.012, 0], beats: 16 });
  scene.put(armOf(new Thing(), [[0.72, -0.62, 1.3], [0.9, -0.66, 1.38], [1.04, -0.56, 1.41], [1.07, -0.45, 1.42]], 0.05).add(box(1.12, -0.41, 1.43, 0.085, 0.018, 0.026, 0.006), wood).add(box(1.12, -0.445, 1.43, 0.078, 0.02, 0.022, 0.004), { mat: amber, tone: 0.9 }), [0, 0, 0], { part: scrub });
  scene.put(dish(0.125), [1.34, -0.52, 1.42]);
  // The arm that reaches the street, with the next bowl.
  const reach = scene.part({ pivot: [HOLE[0], 0, HOLE[1]], axis: [0, 0, 1], swing: 0.035, beats: 5, shown: [0, 0, 0] });
  scene.put(armOf(new Thing(), [[HOLE[0] + 0.5, -1.0, HOLE[1] - 0.04], [HOLE[0] + 0.16, -0.76, HOLE[1] - 0.02], [HOLE[0], -0.36, HOLE[1]], [HOLE[0] - 0.01, 0.02, HOLE[1]], [HOLE[0] - 0.05, 0.12, HOLE[1]], [HOLE[0] - 0.02, 0.22, HOLE[1]], [HOLE[0] + 0.07, 0.27, HOLE[1]], [HOLE[0] + 0.12, 0.35, HOLE[1]], [HOLE[0] + 0.06, 0.42, HOLE[1]], [HOLE[0] - 0.02, 0.41, HOLE[1]]], 0.066), [0, 0, 0], { part: reach });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.04], [0.015, 0.044], [0.07, 0.098], [0.08, 0.1]]), (_x, y) => (Math.abs(y - 0.055) < 0.01 ? paper : y > 0.074 ? orange : red)), [HOLE[0] + 0.03, 0.45, HOLE[1] + 0.02], { part: reach });
  scene.add(cylinder(HOLE[0], FLOOR + 0.002, HOLE[1], 0.115, 0.007, 0.002), (x, _y, z) => ({ mat: flat(x - HOLE[0], z - HOLE[1]) > 0.09 ? iron : black, tone: flat(x - HOLE[0], z - HOLE[1]) > 0.09 ? 1.7 : 1 }), { shadow: false });
  scene.add(tipped(cylinder(HOLE[0] - 0.24, FLOOR + 0.02, HOLE[1] + 0.02, 0.115, 0.012, 0.004), [HOLE[0] - 0.24, FLOOR + 0.02, HOLE[1]], [0, 0, 1], 0.14), (x, _y, z) => ({ mat: iron, tone: fract(x / 0.05) < 0.4 || flat(x - HOLE[0] + 0.24, z - HOLE[1]) > 0.1 ? 1.7 : 0.9 }));
  // Racks and towers of dishes, foam, and a bucket for the forks.
  for (let i = 0; i < 9; i++) scene.put(dish(0.1, i % 4 === 2 ? china : pale), [-1.1 + i * 0.075, -0.86, 1.34 - 0.02 * (i % 2)], { yaw: 1.15 });
  scene.add(box(-0.8, -0.98, 1.34, 0.42, 0.018, 0.12, 0.005), { mat: iron, tone: 1.6 });
  for (const [x, n, mat] of [[1.62, 9, red], [1.8, 6, pale]] as const) for (let k = 0; k < n; k++) scene.add(cylinder(x + 0.008 * Math.sin(k * 2.2), -1.015 + k * 0.034, 1.36, 0.088, 0.013, 0.005), { mat: k % 3 ? mat : orange, tone: 1 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x + 0.98, z - 1.32) - 0.085) - 0.01, Math.abs(y + 0.26) - 0.09), [-0.98, -0.26, 1.32], 0.13), { mat: amber, tone: 0.9 });
  for (let k = 0; k < 6; k++) scene.add(pole([-1.02 + k * 0.016, -0.26, 1.31], [-1.06 + k * 0.032, -0.15 - 0.02 * (k % 2), 1.32], 0.011), { mat: iron, tone: 2.4 }, { shadow: false });
  scene.add(box(-0.98, -0.36, 1.32, 0.24, 0.014, 0.12, 0.004), { mat: wood, tone: 1.1 });
  for (let i = 0; i < 26; i++) { const [x, z] = [mix(DRAIN.x - DRAIN.w + 0.12, DRAIN.x + DRAIN.w - 0.12, shadeOf(i, 1)), mix(1.1, 1.47, shadeOf(i, 2))]; if (Math.abs(x - HEAD[0]) > 0.24) scene.add(sphere(x, SURFACE + 0.012, z, 0.025 + 0.035 * shadeOf(i, 3)), { mat: paper, tone: 0.95 }, { shadow: false }); }
  for (let i = 0; i < 14; i++) scene.disc({ at: [mix(-0.9, 1.7, shadeOf(i, 7)), SURFACE + 0.02, 1.42], faces: [0, 0.4, 1], r: 0.016 + 0.014 * shadeOf(i, 8), mat: i % 3 ? paper : cyan, moves: DISC.bubble, start: shadeOf(i, 9), light: [1, 0.9, 0, 0] });
  const froth = scene.burst({ at: [HOLE[0], FLOOR + 0.06, HOLE[1]], count: 24, mat: [paper, cyan], r: 0.02, speed: 0.75, gravity: 1.3, seconds: 1.5, spread: 0.6, wide: 0.05, light: [1, 0.8, 0.1, 0] });
  const suds = burstOf(scene, { speed: 0.5, gravity: 0.3, seconds: 1.8 }, Array.from({ length: 40 }, (_, i) => ({ at: [0.98 + 0.42 * shadeOf(i), SURFACE + 0.1, 1.44] as Vec3, faces: [shadeOf(i, 4) - 0.5, 1, 0.2] as Vec3, r: 0.024 + 0.03 * shadeOf(i, 5), mat: i % 4 ? paper : cyan, start: shadeOf(i, 6) })));

  // ── what lies in the earth: the bones of a fish, and a shell curled up ──
  const OLD = LINE.front + 0.012;
  const bones = (points: [number, number][], r = 0.0135) => points.forEach(([x, y]) => scene.disc({ at: [x, y, OLD], faces: [0, 0, 1], r, mat: street.paving, tone: 1.7 }));
  bones(Array.from({ length: 62 }, (_, i) => [-3.05 + i * 0.0136, -0.52 + 0.02 * Math.sin(i * 0.09)]));
  for (let k = 0; k < 9; k++) bones(Array.from({ length: 15 }, (_, i) => { const h = (i / 7 - 1) * (0.115 - 0.008 * k); return [-2.92 + k * 0.066 + 0.35 * Math.abs(h), -0.515 + h]; }), 0.0115);
  bones(Array.from({ length: 70 }, (_, i) => [-3.12 + ((i % 10) - 4.5) * 0.0145, -0.52 + (Math.floor(i / 10) - 3) * 0.0145] as [number, number]).filter(([x, y]) => flat((x + 3.12) / 1.3, y + 0.52) < 0.052 && flat(x + 3.15, y + 0.505) > 0.014));
  for (const s of [-1, 1]) bones(Array.from({ length: 9 }, (_, i) => [-2.22 + i * 0.013, -0.51 + s * i * 0.0105]));
  bones(Array.from({ length: 110 }, (_, i) => { const a = i * 0.17; const r = 0.012 + 0.0068 * a; return [3.02 + Math.cos(a) * r, -0.53 + Math.sin(a) * r]; }), 0.0115);

  // ── the tea stall at the corner, a paper cup taller than its door ──
  scene.add(box(3.3, 0.36, -0.5, 0.5, 0.32, 0.1, 0.01), (x, y, _z, _nx, _ny, front) => (front > 0.6 && y > 0.3 && y < 0.6 && Math.abs(x - 3.3) < 0.4 ? { mat: room, tone: 0.86 } : { mat: violet, tone: 1.1 }));
  scene.add(box(3.3, 0.28, -0.34, 0.52, 0.02, 0.1, 0.006), { mat: pale, tone: 0.9 });
  scene.put(folk(kit, street, { coat: pink, hair: tan, left: "front" }), [3.44, 0.06, -0.42]);
  const CUP: Vec3 = [3.36, 0.72, -0.3];
  scene.add(lathe(CUP, [[0, 0.13], [0.42, 0.19], [0.45, 0.2], [0.47, 0.205]]), (x, y, z) => {
    const v = y - CUP[1];
    if (v > 0.4) return pale;
    if (v < 0.13 && fract(Math.atan2(x - CUP[0], z - CUP[2]) * 2.4 + (Math.floor(v / 0.055) % 2) * 0.5) < 0.62 && fract(v / 0.055) > 0.2) return { mat: black, tone: 1.6 };
    return { mat: tan, tone: 1.25 };
  });
  scene.add(shape((x, y, z) => Math.max(flat(flat(x - CUP[0], z - CUP[2]), y - CUP[1] - 0.46) - 0.19, CUP[1] + 0.47 - y), [CUP[0], CUP[1] + 0.55, CUP[2]], 0.2), { mat: cyan, tone: 0.9 });
  scene.add(pole([CUP[0] + 0.02, CUP[1] + 0.6, CUP[2]], [CUP[0] + 0.12, CUP[1] + 0.86, CUP[2] + 0.02], 0.026), scarlet);
  scene.lamp([3.36, 0.62, 0.02], { reach: 0.66, power: 0.7, group: 0, halo: 0.2 });

  // ── what answers ──
  scene.spot("Buy a drink from the machine", [-3.2, 0.4, -0.1], 0.26, act.hop(can, 0.9, 0.2, { turn: Math.PI * 2 }), act.go(can, 4.4, { move: [0.05, -0.07, 0.3] }));
  scene.spot("Stroke the cat on the machines", [-3.42, 0.95, -0.2], 0.22, act.bow(cat, 1.4, [0, -0.03, 0.02]), act.swing(cat, 1.6, { turn: 0.24, after: 0.2 }));
  scene.spot("Toss the noodles in the strainer", [-1.36, 0.5, -0.74], 0.3, act.swing(strainer, 1.4, { turn: 0.3 }), act.hop(toss, 1.1, 0.34, { turn: 0.5, after: 0.12 }), act.burst(flame, 0.1), act.burst(steamUp, 0.5));
  scene.spot("Lift noodles from the giant bowl", [GREAT[0], GREAT[1] + 0.4, GREAT[2] + 0.2], 0.48, act.bow(sticks, 2.4, [0, 0.16, 0]), act.swing(sticks, 2.6, { turn: 0.05, after: 0.3 }), act.burst(splash, 0.35));
  scene.spot("Twirl the robot to the table", [0.36, 0.34, 0.12], 0.24, act.go(waiter, 5.4, { move: [0.24, 0, 0.18] }), act.spin(waiter, 1.9, 2, { after: 0.1 }), act.spin(waiter, 1.5, -1, { after: 3.6 }));
  scene.spot("Tickle the giant crab", [CRAB[0], CRAB[1], CRAB[2] + 0.16], 0.46, act.swing(claws, 2.6, { turn: 0.5 }), act.swing(legs, 2.8, { turn: -0.32, after: 0.08 }));
  scene.spot("Pass a bowl down to the octopus", [HOLE[0], 0.24, HOLE[1]], 0.24, act.go(reach, 5.2, { move: [0.02, -0.52, 0] }), act.burst(froth, 1.1), act.burst(suds, 2.2));
  scene.spot("Scrub the dishes faster", [HEAD[0] + 0.3, HEAD[1], HEAD[2] + 0.2], 0.4, act.swing(scrub, 2.4, { turn: 0.5, move: [0.05, 0, 0] }), act.swing(watcher, 2.4, { turn: 0.2 }), act.burst(suds, 0.3));
  scene.spot("Switch the neon signs", [BOARD[0], BOARD[1] + 0.05, 0], 0.36, act.lamps(0));
  street.calls([act.swing(cat, 1.4, { turn: 0.2, after: street.trainAt(-3.4) }), act.swing(claws, 2, { turn: 0.24, after: street.trainAt(1.45) })], [act.swing(watcher, 2, { turn: 0.18, after: street.paradeAt(0.4) }), act.swing(waiter, 1.8, { turn: 0.6, after: street.paradeAt(0.3) })]);
  return scene;
}

