import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, watching } from "../animals";
import { burstOf } from "../extras";
import { Kit, shadeOf } from "../kit";
import { LINE } from "../line";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Shape, type Vec3 } from "../shapes";
import { COLOURS, DEEP, ROAD, block, folk, neon, neonStreet, openRoom, oval, picture, reel, skyline, type Passers } from "../street";

const LETTERS: Record<string, string[]> = { H: ["# #", "# #", "###", "# #", "# #"], O: ["###", "# #", "# #", "# #", "###"], T: ["###", " # ", " # ", " # ", " # "], E: ["###", "#  ", "## ", "#  ", "###"], L: ["#  ", "#  ", "#  ", "#  ", "###"], Z: ["####", "  # ", " #  ", "####"] };
const BAT = ["#   #   #", "## ### ##", "#########", " ####### ", "  #   #  "];

export function capsuleHotel(): Scene {
  const scene = new Scene("capsule-hotel", "Capsule hotel", { ...COLOURS, grass: "#58CFA0", roof: "#FF9152", wood: "#A8667C", pine: "#5542B8" });
  scene.about = "A hotel of ten round rooms. A vampire, a mermaid and a sheep have booked in, and a dragon in the cellar heats the water.";
  scene.words = "neon city night capsule hotel pods cat vampire ghost mermaid astronaut robot sheep monster lift washing machine laundry launderette dragon boiler steam sleep cyberpunk";
  const kit = new Kit(scene, 1223);

  // ── the street, with a cellar under it ──
  const violet = kit.mat("violet wall", { surface: "pine", gain: 0.86, glow: 0.27, grain: 0.07 });
  const CELLAR = { x: 0.1, w: 1.8, low: -1.06, high: -0.13, back: 0.74 };
  const cellar = (x: number, y: number, z: number) => Math.max(Math.abs(x - CELLAR.x) - CELLAR.w, CELLAR.low - y, y - CELLAR.high, CELLAR.back - z);
  const GRATES: [number, number][] = [[1.45, 0.62], [-0.95, 0.86]];
  const street: Passers = neonStreet(scene, kit, {
    mirrors: [[-0.6, 1.5, "amber"], [1.3, 0.26, "pink"], [2.25, 0.6, "cyan"], [-3.3, 0.4, "pink"], [-4.8, 0.5, "amber"], [4.6, 0.6, "pink"]],
    cut: cellar,
    deep: (x) => DEEP + 0.42 * clamp((CELLAR.w + 0.42 - Math.abs(x - CELLAR.x)) * 3, 0, 1),
    lining: (x, y, _z, up) => (up > 0.5 ? { mat: street.iron, tone: 1.2 } : { mat: violet, tone: fract(x / 0.17 + (Math.floor(y / 0.09) % 2) * 0.5) < 0.1 || fract(y / 0.09) < 0.16 ? 0.4 : 0.66 }),
    covers: GRATES,
  });
  const { asphalt, paving, red, pale, black, iron, paper, amber, scarlet, pink, cyan, room, tan, skin } = street;
  const [orange, plum, mint] = [
    kit.mat("orange", { surface: "roof", gain: 1.04, glow: 0.5, grain: 0.05 }),
    kit.mat("plum", { surface: "wood", gain: 1.06, glow: 0.38, grain: 0.06 }),
    kit.mat("mint", { surface: "grass", gain: 1.02, glow: 0.54, grain: 0.04 }),
  ];
  const china = kit.mat("china blue", { surface: "water", gain: 0.9, glow: 0.44, grain: 0.05 });
  const FLOOR = ROAD.kerb;
  const dots = { r: scarlet, o: orange, g: mint, w: paper, c: cyan, p: pink, y: amber, h: room, b: black, "#": pink };

  // ── the houses beside it ──
  block(scene, street, { x: -3.6, z: -0.52, w: 0.8, high: 2.0, mat: asphalt, rows: [1.1, 1.6], across: 4, lit: 0.45 });
  block(scene, street, { x: -5.2, z: -0.42, w: 0.6, high: 2.4, mat: violet, rows: [0.4, 0.9, 1.42, 1.94], across: 3, lit: 0.6 });
  block(scene, street, { x: 2.25, z: -0.66, w: 0.78, from: 1.4, high: 2.36, mat: violet, rows: [1.86], across: 4, lit: 0.5 });
  block(scene, street, { x: 3.72, z: -0.5, w: 0.62, high: 2.12, mat: asphalt, rows: [0.96, 1.42, 1.86], across: 3, lit: 0.6 });
  block(scene, street, { x: 5.1, z: -0.4, w: 0.68, high: 1.76, mat: violet, rows: [0.4, 0.9, 1.4], across: 3, lit: 0.5 });
  skyline(scene, street, [[-4.4, 0.36, 1.5, 2.75], [-2.5, 0.3, 1.6, 2.6], [1.25, 0.34, 1.5, 2.95], [3.0, 0.3, 1.5, 2.6], [4.4, 0.34, 1.5, 2.8]]);

  // ── the hotel: a lobby, and ten round rooms above it ──
  const HOTEL = { x: -0.6, w: 1.72, low: 0.7, high: 2.08, front: -0.42, back: -0.86, r: 0.238 };
  const pod = (i: number, j: number): [number, number] => [HOTEL.x + (i - 2) * 0.655, j ? 1.62 : 1.0];
  const PODS = Array.from({ length: 10 }, (_, k) => pod(k % 5, Math.floor(k / 5)));
  const COLOUR = [asphalt, china, cyan, room, mint, asphalt, violet, china, plum, violet];
  const nearest = (x: number, y: number) => PODS.reduce((best, [px, py], k) => (flat(x - px, y - py) < flat(x - PODS[best][0], y - PODS[best][1]) ? k : best), 0);
  scene.add(
    shape((x, y, z) => { const [px, py] = PODS[nearest(x, y)]; return Math.max(Math.abs(x - HOTEL.x) - HOTEL.w, HOTEL.low - y, y - HOTEL.high, z - HOTEL.front, HOTEL.back - 0.05 - z, -Math.max(flat(x - px, y - py) - HOTEL.r, HOTEL.back - z)); }, [HOTEL.x, 1.37, -0.66], 1.95),
    (x, y, z, _nx, up, front) => {
      const k = nearest(x, y);
      if (z < HOTEL.front - 0.012 && Math.abs(up) < 0.999 && flat(x - PODS[k][0], y - PODS[k][1]) < HOTEL.r + 0.02) return { mat: COLOUR[k], tone: front > 0.6 ? 0.74 : 0.6 };
      return up > 0.6 ? { mat: iron, tone: 0.7 } : { mat: paving, tone: fract((x - HOTEL.x) / 0.655 + 0.5) < 0.035 || Math.abs(y - 1.31) < 0.014 ? 0.8 : 1.12 };
    }
  );
  PODS.forEach(([x, y], k) => {
    neon(scene, k % 2 ? cyan : pink, oval(x, y, HOTEL.front + 0.012, HOTEL.r + 0.018), 0.0155);
    scene.lamp([x, y + 0.12, HOTEL.front - 0.06], { reach: 0.42, power: 0.7, group: 1 });
    // A mattress for all but those who swim, float and hang.
    if (![1, 5, 7].includes(k)) scene.add(shape((X, Y, z) => Math.max(flat(X - x, Y - y) - HOTEL.r + 0.004, Y - y + 0.152, HOTEL.back - z, z - HOTEL.front + 0.02), [x, y - 0.2, -0.64], 0.3), { mat: k % 3 ? pale : amber, tone: 0.86 });
  });
  const bed = (i: number, j: number, z = -0.56): Vec3 => [pod(i, j)[0], pod(i, j)[1] - 0.152, z];

  // Below: a cat that watches the street, a mermaid in her water, a hatch, a sheep, a robot on its cable.
  const cat = watching(scene, catOf(kit, { coat: tan, marks: orange, pattern: "tabby", eyes: mint, whiskers: paper, pose: "sits" }), bed(0, 0, -0.54), { size: 0.46, yaw: 0.12 });
  const MAID: Vec3 = [pod(1, 0)[0], pod(1, 0)[1], -0.58];
  const afloat = { sway: () => 0.16 };
  scene.put(new Thing()
    .add(melted(0.03, sphere(-0.07, 0.075, 0, 0.062), ellipsoid(-0.115, 0.06, -0.02, 0.05, 0.075, 0.04)), (x, y, z) => (z > 0.02 && y < 0.1 && x > -0.115 ? skin : orange), afloat)
    .add(melted(0.03, ellipsoid(-0.04, -0.015, 0, 0.045, 0.05, 0.036), capsule([-0.01, -0.03, 0.02], [0.06, 0.03, 0.05], 0.016)), (_x, y) => (y > 0.012 ? skin : pink), afloat)
    .add(melted(0.04, pole([-0.03, -0.06, 0], [0.05, -0.12, 0.02], 0.045, 0.036), pole([0.05, -0.12, 0.02], [0.14, -0.07, 0.03], 0.034, 0.016)), (x, y) => ({ mat: mint, tone: fract((x + y) / 0.03) < 0.3 ? 0.8 : 1.1 }), afloat)
    .add(together(tipped(ellipsoid(0.165, -0.02, 0.03, 0.022, 0.058, 0.012), [0.15, -0.06, 0.03], [0, 0, 1], 0.5), tipped(ellipsoid(0.18, -0.05, 0.03, 0.022, 0.058, 0.012), [0.15, -0.06, 0.03], [0, 0, 1], -0.7)), { mat: mint, tone: 1.3 }, afloat), MAID);
  for (const dx of [-0.085, -0.048]) for (const dy of [0, 0.012]) scene.disc({ at: [MAID[0] + dx, MAID[1] + 0.072 + dy, MAID[2] + 0.07], faces: [0, 0, 1], r: 0.0115, mat: black, moves: DISC.sway, start: 0.16, light: [1, 1, 0, 0] });
  for (let k = 0; k < 9; k++) scene.disc({ at: [MAID[0] + 0.17 * Math.sin(k * 2.4), MAID[1] - 0.14 + k * 0.034, -0.5], faces: [0, 0, 1], r: 0.013 + 0.008 * shadeOf(k), mat: paper, moves: DISC.twinkle, start: shadeOf(k, 2), light: [1, 0.8, 0, 0] });

  // Somebody large and pink behind the hatch, with a toy bear.
  const DEN = bed(2, 0, -0.6);
  scene.put(new Thing()
    .add(ellipsoid(0, 0.15, 0, 0.165, 0.165, 0.1), (x, y, z) => ({ mat: pink, tone: 0.8 + 0.36 * noise(x * 34, y * 22, z * 34) }))
    .add(together(tipped(cone(-0.09, 0.325, 0, 0.026, 0.006, 0.04), [-0.09, 0.3, 0], [0, 0, 1], 0.4), tipped(cone(0.09, 0.325, 0, 0.026, 0.006, 0.04), [0.09, 0.3, 0], [0, 0, 1], -0.4)), amber)
    .add(sphere(0, 0.215, 0.075, 0.058), paper, { shadow: false })
    .add(together(sphere(0.06, 0.075, 0.13, 0.036), sphere(0.06, 0.125, 0.135, 0.03), sphere(0.037, 0.15, 0.135, 0.014), sphere(0.083, 0.15, 0.135, 0.014)), tan)
    .add(capsule([0.14, 0.13, 0.05], [0.08, 0.07, 0.15], 0.026), { mat: pink, tone: 1.1 }), DEN);
  for (const [dx, dy, r] of [[0, 0, 0.022], [0.01, 0.01, 0.016], [-0.01, 0.01, 0.016]]) scene.disc({ at: [DEN[0] + 0.01 + dx, DEN[1] + 0.212 + dy, DEN[2] + 0.142], faces: [0, 0, 1], r, mat: black, light: [1, 1, 0, 0] });
  for (let i = -5; i <= 5; i++) scene.disc({ at: [DEN[0] - 0.02 + i * 0.0125, DEN[1] + 0.122 + 0.0012 * i * i, DEN[2] + 0.118], faces: [0, 0, 1], r: 0.0095, mat: Math.abs(i) === 3 ? paper : black, light: [1, 1, 0, 0] });
  const HATCH: Vec3 = [pod(2, 0)[0], pod(2, 0)[1], HOTEL.front + 0.034];
  const hatch = scene.part({ pivot: [HATCH[0] - HOTEL.r, HATCH[1], HATCH[2]], shown: [0.1, 0, 0.3] });
  scene.put(new Thing().add(reel(0, 0, 0, HOTEL.r - 0.004, 0.032), (x, y) => (flat(x - 0.13, y) < 0.03 ? amber : { mat: red, tone: fract(y / 0.075) < 0.24 ? 0.66 : 1 })), HATCH, { part: hatch });

  const SHEEP = bed(3, 0, -0.58);
  scene.put(new Thing()
    .add(ellipsoid(0.03, 0.1, 0, 0.17, 0.105, 0.1), (x, y, z) => ({ mat: paper, tone: 0.86 + 0.3 * noise(x * 30, y * 30, z * 30) }))
    .add(melted(0.02, ellipsoid(-0.115, 0.1, 0.075, 0.055, 0.062, 0.05), ellipsoid(-0.05, 0.135, 0.075, 0.03, 0.013, 0.018), ellipsoid(-0.172, 0.12, 0.06, 0.026, 0.013, 0.018)), { mat: black, tone: 1.9 })
    .add(melted(0.02, ellipsoid(-0.115, 0.165, 0.06, 0.056, 0.03, 0.048), pole([-0.1, 0.17, 0.06], [0.0, 0.215, 0.09], 0.036, 0.012)), (x) => ({ mat: scarlet, tone: fract(x / 0.04) < 0.4 ? 1.4 : 0.9 }))
    .add(sphere(0.012, 0.215, 0.095, 0.022), paper), SHEEP);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) scene.disc({ at: [SHEEP[0] - 0.115 + s * 0.022 + i * 0.009, SHEEP[1] + 0.108 - 0.005 * (1 - i * i), SHEEP[2] + 0.128], faces: [0, 0, 1], r: 0.0075, mat: paper, light: [1, 1, 0, 0] });
  scene.add(shape((x, y, z) => Math.max(flat((x - SHEEP[0] - 0.09) / 1.1, y - SHEEP[1] - 0.05) - 0.125, SHEEP[1] - y, Math.abs(z - SHEEP[2] - 0.06) - 0.07, SHEEP[0] - 0.02 - x), [SHEEP[0] + 0.08, SHEEP[1] + 0.06, SHEEP[2] + 0.05], 0.2), (x, y) => ({ mat: (Math.floor(x / 0.05) + Math.floor(y / 0.05)) % 2 ? cyan : pale, tone: 0.9 }));

  const PLUG = bed(4, 0, -0.58);
  scene.put(new Thing()
    .add(melted(0.02, box(-0.02, 0.09, 0, 0.062, 0.07, 0.05, 0.02), capsule([-0.05, 0.02, 0.03], [-0.06, 0.012, 0.13], 0.022), capsule([0.01, 0.02, 0.03], [0.02, 0.012, 0.13], 0.022)), pale)
    .add(box(-0.02, 0.215, 0.01, 0.082, 0.056, 0.055, 0.025), (x, y, z) => (z > 0.045 && Math.abs(x + 0.02) < 0.062 && Math.abs(y - 0.215) < 0.034 ? { mat: black, tone: 1 } : pale))
    .add(melted(0.01, pole([0.04, 0.1, 0], [0.1, 0.05, 0.02], 0.012), pole([0.1, 0.05, 0.02], [0.15, 0.12, -0.05], 0.012), pole([0.15, 0.12, -0.05], [0.13, 0.22, -0.2], 0.012)), { mat: orange, tone: 1.1 }, { shadow: false }), PLUG);
  for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) scene.disc({ at: [PLUG[0] - 0.02 + s * 0.028 + i * 0.009, PLUG[1] + 0.21, PLUG[2] + 0.072], faces: [0, 0, 1], r: 0.0085, mat: cyan, light: [1, 0.5, 0, 0] });
  for (let j = 0; j < 4; j++) for (let k = 0; k < 6; k++) scene.disc({ at: [PLUG[0] + 0.1 + (k % 3) * 0.0152, PLUG[1] + 0.175 + j * 0.036 + Math.floor(k / 3) * 0.0152, -0.79], faces: [0, 0, 1], r: 0.0122, mat: mint, moves: j === 3 ? DISC.twinkle : DISC.still, light: [1, 0.6, 0, 0] });

  // Above: an astronaut, somebody with a game, a vampire, a reader, a ghost.
  const SPACE: Vec3 = [pod(0, 1)[0], pod(0, 1)[1], -0.6];
  const floats = scene.part({ pivot: SPACE, axis: [0.15, 0.2, 1], swing: 0.3, move: [0.012, 0.022, 0], beats: 3 });
  scene.put(new Thing()
    .add(sphere(0, 0.075, 0, 0.082), (x, y, z) => (z > 0.03 && flat(x / 1.25, y - 0.075) < 0.05 ? { mat: cyan, tone: x > 0.02 && y > 0.08 ? 1.5 : 0.5 } : paper))
    .add(melted(0.02, ellipsoid(0, -0.045, 0, 0.062, 0.062, 0.05), box(0, -0.03, -0.06, 0.05, 0.055, 0.025, 0.012)), (x, y, z) => (z > 0.03 && Math.abs(x) < 0.03 && Math.abs(y + 0.03) < 0.018 ? scarlet : paper))
    .add(together(capsule([-0.055, -0.02, 0], [-0.13, 0.03, 0.03], 0.023), capsule([0.055, -0.02, 0], [0.125, -0.06, 0.03], 0.023), capsule([-0.03, -0.09, 0], [-0.06, -0.15, 0.03], 0.027), capsule([0.03, -0.09, 0], [0.06, -0.145, -0.01], 0.027)), (_x, y) => (y < -0.135 ? orange : paper)), SPACE, { part: floats });
  for (let k = 0; k < 14; k++) { const [a, r] = [k * 2.4, 0.2 * Math.sqrt((k + 0.5) / 14)]; scene.disc({ at: [SPACE[0] + Math.cos(a) * r, SPACE[1] + Math.sin(a) * r, HOTEL.back + 0.02], faces: [0, 0, 1], r: k % 3 ? 0.0095 : 0.014, mat: paper, moves: DISC.twinkle, start: shadeOf(k), light: [1, 1, 0, 0] }); }

  scene.put(folk(kit, street, { coat: mint, legs: iron, hair: plum, sits: true, left: "front", right: "front" }), [bed(1, 1)[0] + 0.05, bed(1, 1)[1] + 0.055, -0.6], { size: 0.62, yaw: -0.75 });
  picture(scene, ["ccccccc", "cbbybbc", "cbyyybc", "cbbybbc", "cgbbbrc", "ccccccc"], [bed(1, 1)[0] - 0.13, bed(1, 1)[1] + 0.18, -0.5], dots, { size: 0.0152 });

  const HANG: Vec3 = [pod(2, 1)[0], pod(2, 1)[1] + 0.21, -0.58];
  const vampire = scene.part({ pivot: HANG, axis: [0, 0, 1], swing: 0.06, beats: 4 });
  scene.put(new Thing()
    .add(melted(0.03, cone(0, -0.13, 0, 0.09, 0.035, 0.09), ellipsoid(0, -0.21, 0, 0.08, 0.03, 0.055)), (x, _y, z) => ({ mat: z > 0.02 && Math.abs(x) < 0.02 ? scarlet : black, tone: z > 0.02 && Math.abs(x) < 0.02 ? 1 : 2.2 }))
    .add(together(tipped(ellipsoid(-0.085, -0.245, -0.01, 0.045, 0.028, 0.012), [-0.085, -0.245, 0], [0, 0, 1], 0.6), tipped(ellipsoid(0.085, -0.245, -0.01, 0.045, 0.028, 0.012), [0.085, -0.245, 0], [0, 0, 1], -0.6)), scarlet)
    .add(sphere(0, -0.29, 0, 0.066), (x, y, z) => (y < -0.33 || (y < -0.29 && Math.abs(x) > 0.045) || z < 0 ? { mat: black, tone: 1.4 } : pale))
    .add(together(capsule([-0.03, -0.05, 0], [-0.03, 0.01, 0], 0.016), capsule([0.03, -0.05, 0], [0.03, 0.01, 0], 0.016)), iron), HANG, { part: vampire });
  for (const s of [-1, 1]) {
    for (const dy of [0, 0.011]) scene.disc({ at: [HANG[0] + s * 0.025, HANG[1] - 0.302 + dy, HANG[2] + 0.07], faces: [0, 0, 1], r: 0.0105, mat: scarlet, moves: DISC.part + vampire, light: [1, 1, 0, 0] });
    scene.disc({ at: [HANG[0] + s * 0.013, HANG[1] - 0.252, HANG[2] + 0.068], faces: [0, 0, 1], r: 0.0085, mat: paper, moves: DISC.part + vampire, light: [1, 1, 0, 0] });
  }
  for (let i = -2; i <= 2; i++) scene.disc({ at: [HANG[0] + i * 0.01, HANG[1] - 0.262, HANG[2] + 0.067], faces: [0, 0, 1], r: 0.0075, mat: black, moves: DISC.part + vampire, light: [1, 1, 0, 0] });
  const bats = burstOf(scene, { speed: 0.95, gravity: -0.25, seconds: 2.4 }, Array.from({ length: 5 }, (_, n) => n).flatMap((n) => { const a = -2 + n; return BAT.flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [HANG[0] + (i - 4) * 0.026 + Math.sin(a) * 0.12, HANG[1] - 0.1 - j * 0.026 + Math.cos(a) * 0.08, HOTEL.front + 0.14] as Vec3, faces: [Math.sin(a), 0.55 + 0.4 * Math.cos(a), 0.15] as Vec3, r: 0.022, mat: black, start: shadeOf(n, 5) * 0.8 }] : []))); }));

  const READ = bed(3, 1);
  scene.put(folk(kit, street, { coat: cyan, legs: plum, hair: amber, sits: true, left: "front", right: "front" }).add(together(tipped(box(-0.055, 0.17, 0.16, 0.055, 0.045, 0.006, 0.002), [0, 0.17, 0.16], [0, 1, 0], -0.3), tipped(box(0.055, 0.17, 0.16, 0.055, 0.045, 0.006, 0.002), [0, 0.17, 0.16], [0, 1, 0], 0.3)), scarlet), [READ[0] - 0.03, READ[1] + 0.055, -0.62], { size: 0.62, yaw: 0.25 });
  scene.add(cone(READ[0] + 0.14, READ[1] + 0.27, -0.62, 0.05, 0.02, 0.026), amber, { shadow: false });
  scene.add(pole([READ[0] + 0.14, READ[1], -0.62], [READ[0] + 0.14, READ[1] + 0.25, -0.62], 0.01), iron, { shadow: false });

  const BOO: Vec3 = [pod(4, 1)[0], pod(4, 1)[1] - 0.02, -0.6];
  const ghost = scene.part({ pivot: BOO, swing: 0.35, move: [0, 0.022, 0], beats: 5, shown: [0.1, 0, 0.4] });
  scene.put(new Thing()
    .add(shape((x, y, z) => { const a = Math.atan2(x, z); return Math.max(y > 0.04 ? flat(flat(x, z), y - 0.04) - 0.1 : flat(x, z) - 0.1 - 0.1 * (0.04 - y) * (1 + 0.5 * Math.sin(a * 6)), -0.13 + 0.022 * Math.cos(a * 6) - y) * 0.7; }, [0, 0, 0], 0.22), { mat: paper, tone: 1 }, { shadow: false })
    .add(together(ellipsoid(-0.12, 0.02, 0.05, 0.045, 0.022, 0.024), ellipsoid(0.12, 0.02, 0.05, 0.045, 0.022, 0.024)), paper, { shadow: false }), BOO, { part: ghost });
  for (const [dx, dy, r] of [[-0.035, 0.05, 0.019], [0.035, 0.05, 0.019], [-0.035, 0.065, 0.016], [0.035, 0.065, 0.016], [0, 0.0, 0.015], [0, -0.012, 0.014]]) scene.disc({ at: [BOO[0] + dx, BOO[1] + dy, BOO[2] + 0.107], faces: [0, 0, 1], r, mat: black, moves: DISC.part + ghost, light: [1, 1, 0, 0] });

  // The lobby: a robot at the desk whose head turns to you, a bell, a sofa with a guest who came too late.
  openRoom(scene, { x: HOTEL.x, w: 1.0, high: 0.65, back: -0.92, front: -0.4 }, plum, iron);
  for (const [x, w] of [[HOTEL.x - 1.38, 0.34], [HOTEL.x + 1.38, 0.34]]) scene.add(box(x, 0.36, -0.52, w, 0.36, 0.06, 0.006), (_x, y) => ({ mat: paving, tone: fract(y / 0.12) < 0.13 ? 0.6 : 0.78 }));
  picture(scene, ["#            ", "#  ###       ", "# #####      ", "# ########## ", "#############", "#############", "#           #"], [0.78, 0.38, -0.445], { "#": amber }, { size: 0.0245, n: 2 });
  scene.lamp([HOTEL.x - 0.4, 0.5, -0.6], { reach: 0.8, power: 0.9, group: 1 });
  scene.lamp([HOTEL.x + 0.5, 0.5, -0.6], { reach: 0.8, power: 0.9, group: 1 });
  const DESK: Vec3 = [HOTEL.x + 0.12, FLOOR, -0.56];
  scene.add(box(DESK[0], 0.17, DESK[2] + 0.02, 0.32, 0.12, 0.06, 0.012), (x) => ({ mat: pale, tone: fract(x / 0.08) < 0.2 ? 0.66 : 0.94 }));
  scene.add(box(DESK[0], 0.295, DESK[2] + 0.02, 0.35, 0.012, 0.085, 0.006), red);
  scene.add(melted(0.02, cylinder(DESK[0], 0.2, -0.72, 0.085, 0.1, 0.03), sphere(DESK[0], 0.3, -0.72, 0.05)), pale);
  const clerk = scene.part({ pivot: [DESK[0], 0.325, -0.72], swing: 0.12, beats: 3, watch: { front: [0, 0, 1], most: 0.9 } });
  const face = new Thing()
    .add(melted(0.02, box(0, 0.075, 0, 0.1, 0.07, 0.07, 0.035), cylinder(0, 0, 0, 0.03, 0.02)), (x, y, z) => (z > 0.05 && Math.abs(x) < 0.078 && Math.abs(y - 0.08) < 0.044 ? { mat: black, tone: 1 } : pale))
    .add(together(cylinder(0, 0.152, 0, 0.062, 0.022, 0.008), cylinder(0, 0.132, 0, 0.078, 0.006, 0.003)), red);
  for (const s of [-1, 1]) for (const [dx, dy] of [[0, 0], [0.012, 0], [0, 0.012], [0.012, 0.012]]) face.disc({ at: [s * 0.036 + dx - 0.006, 0.082 + dy, 0.078], faces: [0, 0, 1], r: 0.0105, mat: cyan, light: [1, 0.5, 0, 0] });
  for (let i = -3; i <= 3; i++) face.disc({ at: [i * 0.008, 0.05 + 0.0012 * i * i, 0.078], faces: [0, 0, 1], r: 0.0076, mat: cyan, light: [1, 0.5, 0, 0] });
  scene.put(face, [DESK[0], 0.325, -0.72], { part: clerk });
  const BELL: Vec3 = [DESK[0] + 0.2, 0.31, DESK[2] + 0.04];
  scene.add(melted(0.008, shape((x, y, z) => Math.max(flat(flat(x - BELL[0], z - BELL[2]), y - BELL[1]) - 0.042, BELL[1] - y), BELL, 0.05), sphere(BELL[0], BELL[1] + 0.048, BELL[2], 0.01)), { mat: amber, tone: 1.1 });
  const ding = burstOf(scene, { speed: 0.32, gravity: 0, seconds: 1.3 }, [0.08, 0.14].flatMap((r, n) => Array.from({ length: 22 }, (_, i) => { const a = ((i - 0.5) / 21) * Math.PI; return { at: [BELL[0] + Math.cos(a) * r, BELL[1] + 0.03 + Math.sin(a) * r, BELL[2] + 0.12] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.05] as Vec3, r: 0.0135, mat: n ? amber : paper, start: n * 0.6 }; })));
  scene.add(melted(0.02, box(HOTEL.x - 0.62, 0.13, -0.66, 0.26, 0.06, 0.1, 0.03), box(HOTEL.x - 0.62, 0.25, -0.76, 0.26, 0.11, 0.04, 0.03)), { mat: mint, tone: 0.8 });
  scene.put(folk(kit, street, { coat: orange, legs: asphalt, skin: tan, sits: true, left: "down", right: "down", hat: iron }), [HOTEL.x - 0.68, 0.19, -0.64], { yaw: 0.25 });
  scene.add(together(cylinder(HOTEL.x + 0.78, 0.11, -0.6, 0.075, 0.06, 0.01)), { mat: orange, tone: 0.86 });
  for (let k = 0; k < 7; k++) scene.add(tipped(ellipsoid(HOTEL.x + 0.78, 0.32, -0.6, 0.03, 0.15, 0.012), [HOTEL.x + 0.78, 0.18, -0.6], [Math.sin(k * 2.4), 0, Math.cos(k * 2.4)], 0.25 + 0.4 * shadeOf(k, 3)), { mat: mint, tone: 0.8 + 0.3 * shadeOf(k) });

  // HOTEL in neon, from top to bottom.
  const SIGN: Vec3 = [1.29, 1.36, -0.26];
  scene.add(box(SIGN[0], SIGN[1], SIGN[2], 0.105, 0.6, 0.024, 0.01), { mat: black, tone: 1.2 });
  [..."HOTEL"].forEach((c, k) => picture(scene, LETTERS[c], [SIGN[0], SIGN[1] + 0.45 - k * 0.225, SIGN[2] + 0.032], { "#": k % 2 ? cyan : pink }, { size: 0.034, n: 2 }));
  neon(scene, amber, [[SIGN[0] - 0.1, SIGN[1] - 0.595, SIGN[2] + 0.03], [SIGN[0] + 0.1, SIGN[1] - 0.595, SIGN[2] + 0.03], [SIGN[0] + 0.1, SIGN[1] + 0.595, SIGN[2] + 0.03], [SIGN[0] - 0.1, SIGN[1] + 0.595, SIGN[2] + 0.03], [SIGN[0] - 0.1, SIGN[1] - 0.595, SIGN[2] + 0.03]], 0.012);

  // ── a lift on the outside, with a snail in it ──
  const LIFT: Vec3 = [-2.52, FLOOR, -0.34];
  for (const s of [-1, 1]) scene.add(box(LIFT[0] + s * 0.175, 1.06, LIFT[2] - 0.1, 0.018, 1.02, 0.018, 0.003), { mat: iron, tone: 1.7 });
  scene.add(box(LIFT[0], 1.06, LIFT[2] - 0.2, 0.17, 1.02, 0.02, 0.003), (_x, y) => ({ mat: iron, tone: fract(y / 0.1) < 0.2 ? 1.2 : 0.7 }));
  const lift = scene.part({ pivot: LIFT, shown: [0, 0.7, 0] });
  const cage = new Thing()
    .add(together(box(0, 0.02, 0, 0.155, 0.02, 0.12, 0.004), box(0, 0.46, 0, 0.155, 0.02, 0.12, 0.004), box(-0.145, 0.24, -0.1, 0.012, 0.21, 0.012, 0.002), box(0.145, 0.24, -0.1, 0.012, 0.21, 0.012, 0.002), box(-0.145, 0.24, 0.1, 0.012, 0.21, 0.012, 0.002), box(0.145, 0.24, 0.1, 0.012, 0.21, 0.012, 0.002)), red)
    .add(box(0, 0.24, -0.105, 0.14, 0.2, 0.008, 0.002), { mat: room, tone: 0.8 })
    .add(melted(0.025, ellipsoid(0, 0.065, 0.02, 0.12, 0.028, 0.035), pole([-0.09, 0.07, 0.02], [-0.095, 0.16, 0.03], 0.03, 0.024)), tan)
    .add(together(pole([-0.105, 0.17, 0.03], [-0.13, 0.225, 0.04], 0.0085), pole([-0.085, 0.17, 0.035], [-0.07, 0.23, 0.045], 0.0085), sphere(-0.13, 0.232, 0.04, 0.015), sphere(-0.07, 0.237, 0.045, 0.015)), tan)
    .add(reel(0.035, 0.155, 0.02, 0.088, 0.04), (x, y) => { const [r, a] = [flat(x - 0.035, y - 0.155), Math.atan2(y - 0.155, x - 0.035)]; return { mat: fract(r / 0.034 - a / 6.283) < 0.45 ? pink : plum, tone: 1.1 }; })
    .add(box(0.08, 0.06, 0.085, 0.045, 0.034, 0.018, 0.006), { mat: china, tone: 1 });
  for (const dx of [-0.13, -0.07]) cage.disc({ at: [dx, dx < -0.1 ? 0.232 : 0.237, 0.06], faces: [0, 0, 1], r: 0.0085, mat: black });
  scene.put(cage, LIFT, { part: lift });

  // ── a porter: a penguin with too many cases ──
  const PORTER: Vec3 = [-1.86, FLOOR, 0.02];
  const porter = scene.part({ pivot: PORTER, axis: [0, 0, 1], swing: 0.06, beats: 5 });
  const penguin = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.15, 0, 0.105, 0.145, 0.095), sphere(0, 0.305, 0.005, 0.085)), (x, y, z) => (z > 0.03 && (y < 0.24 ? flat(x / 0.85, (y - 0.13) / 1.4) < 0.078 : flat(Math.abs(x) - 0.03, y - 0.305) < 0.04) ? paper : { mat: black, tone: 1.7 }))
    .add(together(ellipsoid(-0.045, 0.015, 0.05, 0.042, 0.016, 0.06), ellipsoid(0.045, 0.015, 0.05, 0.042, 0.016, 0.06), ellipsoid(0, 0.285, 0.092, 0.026, 0.014, 0.036)), orange)
    .add(together(capsule([-0.095, 0.21, 0.02], [-0.14, 0.24, 0.1], 0.022), capsule([0.095, 0.21, 0.02], [0.14, 0.24, 0.1], 0.022)), { mat: black, tone: 1.7 })
    .add(together(cylinder(0, 0.395, 0, 0.058, 0.026, 0.008), cylinder(0, 0.37, 0, 0.07, 0.007, 0.003)), (_x, y) => (y < 0.385 ? amber : red));
  for (const s of [-1, 1]) for (const dy of [0, 0.011]) penguin.disc({ at: [s * 0.032, 0.308 + dy, 0.088], faces: [0, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] });
  scene.put(penguin, PORTER, { part: porter, yaw: 0.35 });
  const cases = scene.part({ pivot: [PORTER[0] + 0.36, 0.13, PORTER[2] + 0.02], axis: [0, 0, 1], swing: 0.035, beats: 5, start: 1 });
  const pile = new Thing();
  for (const [y, w, h, mat, dx] of [[0.075, 0.17, 0.07, plum, 0], [0.205, 0.14, 0.055, china, 0.015], [0.31, 0.115, 0.045, orange, -0.015], [0.395, 0.08, 0.036, mint, 0.01]] as const)
    pile.add(box(dx, y, 0, w, h, 0.075, 0.014), (x, Y, z) => (z > 0.065 && Math.abs(x - dx) < 0.03 && Math.abs(Y - y) < 0.014 ? pale : { mat, tone: Math.abs(Math.abs(x - dx) - w * 0.66) < 0.012 ? 0.6 : 1 }));
  pile.add(melted(0.01, ellipsoid(0.01, 0.445, 0, 0.09, 0.012, 0.06), ellipsoid(0.01, 0.465, 0, 0.046, 0.03, 0.04)), (_x, y) => (y < 0.455 ? scarlet : tan));
  scene.put(pile, [PORTER[0] + 0.36, 0.13, PORTER[2] + 0.02], { part: cases });
  scene.add(box(PORTER[0] + 0.36, 0.105, PORTER[2] + 0.02, 0.2, 0.012, 0.1, 0.004), { mat: amber, tone: 0.9 });
  for (const s of [-1, 1]) scene.add(reel(PORTER[0] + 0.36 + s * 0.15, 0.078, PORTER[2] + 0.11, 0.028, 0.01), { mat: black, tone: 1.6 });

  // ── a washing machine as big as a shop ──
  const WASH = { x: 2.24, y: 0.7, z: -0.4, r: 0.47 };
  const round = (x: number, y: number) => flat(x - WASH.x, y - WASH.y);
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(x - WASH.x) - 0.7, y - 1.52, 0.02 - y, z - WASH.z, -0.95 - z, -Math.max(round(x, y) - WASH.r, -0.82 - z)), [WASH.x, 0.78, -0.68], 1.1),
    (x, y, z, _nx, up) => {
      if (z < WASH.z - 0.015 && round(x, y) < WASH.r + 0.02) return { mat: iron, tone: z < -0.8 ? (fract((x - WASH.x) / 0.085) < 0.35 && fract((y - WASH.y) / 0.085) < 0.35 ? 0.5 : 1.3) : 1.7 };
      return up > 0.6 ? { mat: pale, tone: 0.7 } : { mat: y > 1.24 ? china : pale, tone: Math.abs(y - 1.24) < 0.012 ? 0.5 : y > 1.24 ? 0.86 : 0.9 };
    }
  );
  scene.add(shape((x, y, z) => { const q = flat(round(x, y) - WASH.r - 0.03, z - WASH.z); return q - 0.042; }, [WASH.x, WASH.y, WASH.z], 0.58), { mat: paving, tone: 1.5 });
  scene.lamp([WASH.x, 1.0, -0.6], { reach: 0.8, power: 1.1, group: 1 });
  // Water stands in the drum, and the washing goes round in it.
  scene.add(shape((x, y, z) => Math.max(round(x, y) - WASH.r + 0.006, y - WASH.y + 0.2 - 0.022 * Math.sin(x * 13), -0.8 - z, z + 0.46), [WASH.x, 0.42, -0.63], 0.55), (x, y) => ({ mat: china, tone: y > WASH.y - 0.25 ? 1.3 : 0.8 + 0.1 * noise(x * 5, y * 5, 2) }), { shadow: false });
  const drum = scene.part({ pivot: [WASH.x, WASH.y, -0.56], axis: [0, 0, 1], turns: -5 });
  const washing = new Thing();
  /** Something flat that lies `r` from the middle, turned by `a`. */
  const flatOn = (a: number, r: number, of: Shape): Shape => {
    const [cx, cy, c, d] = [Math.cos(a) * r, Math.sin(a) * r, Math.cos(a), Math.sin(a)];
    return shape((x, y, z) => of.dist((x - cx) * c + (y - cy) * d, (y - cy) * c - (x - cx) * d, z), [cx, cy, 0], 0.17);
  };
  washing
    .add(flatOn(0.3, 0.27, melted(0.02, box(0, 0, 0, 0.03, 0.09, 0.02, 0.012), box(0.04, -0.08, 0, 0.055, 0.03, 0.02, 0.012))), (x, y) => ({ mat: fract((x + y) / 0.06) < 0.5 ? scarlet : paper, tone: 1 }))
    .add(flatOn(1.5, 0.28, melted(0.015, box(0, 0, 0, 0.075, 0.09, 0.018, 0.012), box(0, 0.055, 0, 0.13, 0.034, 0.018, 0.012))), { mat: amber, tone: 1 })
    .add(flatOn(2.7, 0.26, melted(0.02, box(0, 0, 0, 0.03, 0.09, 0.02, 0.012), box(0.04, -0.08, 0, 0.055, 0.03, 0.02, 0.012))), (x, y) => ({ mat: fract((x - y) / 0.06) < 0.5 ? cyan : paper, tone: 1 }))
    .add(flatOn(3.9, 0.29, shape((x, y, z) => Math.max(Math.abs(x) - 0.075, Math.abs(y) - 0.09, Math.abs(z) - 0.018, -Math.max(Math.abs(x) - 0.012, y - 0.02)) * 0.9, [0, 0, 0], 0.14)), { mat: pink, tone: 1 })
    .add(flatOn(5.1, 0.27, melted(0.03, ellipsoid(0, 0, 0, 0.09, 0.06, 0.05), sphere(-0.06, 0.07, 0, 0.045))), { mat: amber, tone: 1.2 })
    .add(sphere(0.03, 0.02, 0.01, 0.055), { mat: mint, tone: 1 });
  scene.put(washing, [WASH.x, WASH.y, -0.56], { part: drum });
  for (let k = 0; k < 18; k++) scene.add(sphere(WASH.x + (k - 8.5) * 0.046, WASH.y - 0.21 + 0.02 * Math.sin(k * 1.7), -0.47, 0.026 + 0.018 * shadeOf(k, 2)), { mat: paper, tone: 1 }, { shadow: false });
  // Its dial, its lamps and the time that is left.
  scene.add(reel(WASH.x + 0.5, 1.38, WASH.z + 0.02, 0.075, 0.025), (x, y) => ({ mat: flat(x - WASH.x - 0.5, y - 1.38) > 0.055 ? iron : Math.abs(x - WASH.x - 0.5) < 0.012 && y > 1.38 ? scarlet : pale, tone: 1.3 }));
  for (let i = 0; i < 3; i++) for (const [dx, dy] of [[0, 0], [0.014, 0], [0, 0.014], [0.014, 0.014]]) scene.disc({ at: [WASH.x + 0.18 + i * 0.075 + dx, 1.375 + dy, WASH.z + 0.012], faces: [0, 0, 1], r: 0.0125, mat: [mint, amber, scarlet][i], moves: i ? DISC.twinkle : DISC.still, start: i * 0.4, light: [1, 0.5, 0, 0] });
  scene.add(box(WASH.x - 0.34, 1.385, WASH.z + 0.004, 0.22, 0.075, 0.01, 0.003), { mat: black, tone: 1 });
  picture(scene, ["ggg   ggg g g", "  g g   g g g", "ggg     g ggg", "  g g   g   g", "ggg     g   g"], [WASH.x - 0.34, 1.385, WASH.z + 0.022], dots, { size: 0.0245, n: 2 });
  const foam = scene.burst({ at: [WASH.x, WASH.y - 0.1, WASH.z + 0.1], count: 70, mat: [paper, cyan, pink], r: 0.036, speed: 0.75, gravity: -0.16, seconds: 2.8, spread: 0.9, wide: 0.3, light: [1, 0.6, 0, 0] });
  // Somebody waits in front of it with a paper, and a basket.
  scene.add(together(box(1.8, 0.2, 0.02, 0.24, 0.018, 0.075, 0.005), box(1.62, 0.12, 0.02, 0.014, 0.07, 0.06, 0.003), box(1.98, 0.12, 0.02, 0.014, 0.07, 0.06, 0.003)), { mat: plum, tone: 1 });
  scene.put(folk(kit, street, { coat: violet, legs: iron, hair: orange, sits: true, left: "front", right: "front" }).add(together(tipped(box(-0.075, 0.2, 0.155, 0.075, 0.075, 0.005, 0.002), [0, 0.2, 0.155], [0, 1, 0], -0.3), tipped(box(0.075, 0.2, 0.155, 0.075, 0.075, 0.005, 0.002), [0, 0.2, 0.155], [0, 1, 0], 0.3)), (_x, y) => ({ mat: paper, tone: fract(y / 0.03) < 0.35 ? 0.6 : 0.95 })), [1.8, 0.225, 0.02], { yaw: -0.2 });
  scene.add(shape((x, y, z) => Math.max(flat(x - 2.72, z - 0.04) - 0.1 - 0.12 * (y - 0.05), Math.abs(y - 0.13) - 0.08, -Math.max(flat(x - 2.72, z - 0.04) - 0.082 - 0.12 * (y - 0.05), 0.08 - y)) * 0.9, [2.72, 0.13, 0.04], 0.18), (x, y) => ({ mat: plum, tone: (Math.floor(x / 0.03) + Math.floor(y / 0.03)) % 2 ? 1.5 : 1 }));
  scene.add(together(ellipsoid(2.7, 0.21, 0.04, 0.09, 0.04, 0.075), ellipsoid(2.75, 0.225, 0.06, 0.05, 0.035, 0.05)), (x) => (x > 2.73 ? pink : cyan));

  // ── a shop for pillows, with a moon over it ──
  scene.add(box(-3.32, 0.44, -0.5, 0.36, 0.3, 0.02, 0.006), { mat: room, tone: 0.8 });
  neon(scene, cyan, [[-3.68, 0.13, -0.47], [-3.68, 0.75, -0.47], [-2.96, 0.75, -0.47], [-2.96, 0.13, -0.47], [-3.68, 0.13, -0.47]]);
  for (const [x, y, mat, turn] of [[-3.55, 0.21, pink, 0.1], [-3.33, 0.2, pale, -0.1], [-3.1, 0.21, mint, 0.12], [-3.46, 0.33, amber, -0.15], [-3.2, 0.33, cyan, 0.1], [-3.33, 0.45, scarlet, -0.06]] as const)
    scene.add(tipped(shape((X, Y, z) => { const [u, v] = [Math.abs(X - x) / 0.115, Math.abs(Y - y) / 0.075]; return (Math.pow(u ** 3.2 + v ** 3.2 + (Math.abs(z + 0.44) / 0.05) ** 2.4, 1 / 2.8) - 1) * 0.045; }, [x, y, -0.44], 0.15), [x, y, -0.44], [0, 0, 1], turn), { mat, tone: 1 });
  neon(scene, amber, [...oval(-3.42, 0.98, -0.47, 0.13, 0.13, 0.9, Math.PI * 2 - 0.9), ...oval(-3.36, 0.98, -0.47, 0.092, 0.105, Math.PI * 2 - 1.3, 1.3)], 0.0155);
  picture(scene, LETTERS.Z, [-3.19, 0.93, -0.465], { "#": pink }, { size: 0.0245, n: 2 });
  picture(scene, LETTERS.Z, [-3.07, 1.03, -0.465], { "#": pink }, { size: 0.0165 });

  // ── under the road: the dragon in the cellar, curled up beside its boiler ──
  const D: Vec3 = [-0.42, -0.69, 1.08];
  const breath = scene.part({ pivot: D, axis: [0, 0, 1], move: [0, 0.011, 0], beats: 4 });
  const trunk = melted(0.07, ellipsoid(D[0] - 0.05, D[1], D[2], 0.62, 0.225, 0.24), ellipsoid(D[0] - 0.42, D[1] - 0.05, D[2] + 0.12, 0.26, 0.2, 0.2), pole([D[0] + 0.38, D[1] - 0.02, D[2] + 0.02], [D[0] + 0.72, D[1] - 0.1, D[2] + 0.2], 0.17, 0.11));
  scene.put(new Thing()
    .add(trunk, (x, y, z, _nx, up) => (up < -0.05 && z > D[2] + 0.1 && x > D[0] - 0.3 ? { mat: amber, tone: fract(x / 0.075) < 0.2 ? 0.72 : 0.96 } : { mat: red, tone: 0.94 + (fract(x / 0.09 + (Math.floor(y / 0.06) % 2) * 0.5) < 0.18 ? -0.16 : 0.05) }))
    .add(together(...Array.from({ length: 8 }, (_, k) => { const x = D[0] - 0.52 + k * 0.13; return cone(x, D[1] + 0.235 - 0.42 * (x - D[0] + 0.05) ** 2, D[2] - 0.02, 0.045, 0.004, 0.05); })), orange)
    // A wing, folded on its side.
    .add(shape((x, y, z) => {
      const [u, v] = [x - D[0] + 0.1, y - D[1] - 0.05];
      const hem = -0.13 + (u + 0.42) * 0.28 + 0.05 * Math.abs(Math.sin((u + 0.42) * 14.7));
      return Math.max(v - 0.06 + 0.382 * (u - 0.22), v - 0.19 - 1.033 * (u + 0.12), hem - v, Math.abs(z - D[2] - 0.235 + 0.4 * Math.max(0, v) ** 1.5) - 0.022) * 0.7;
    }, [D[0] - 0.2, D[1] + 0.06, D[2] + 0.22], 0.42), (x, y) => ({ mat: orange, tone: fract(Math.atan2(y - D[1] - 0.24, x - D[0] + 0.22) * 1.75) < 0.2 ? 0.7 : 1.2 }))
    .add(melted(0.03, ellipsoid(D[0] - 0.42, D[1] - 0.12, D[2] + 0.3, 0.16, 0.12, 0.07), ellipsoid(D[0] - 0.28, D[1] - 0.22, D[2] + 0.33, 0.14, 0.045, 0.07)), { mat: red, tone: 1.12 }), [0, 0, 0], { part: breath });
  // Its tail lies round in front, its paws under its chin.
  scene.add(melted(0.04, pole([D[0] - 0.62, D[1] - 0.12, D[2] + 0.1], [D[0] - 0.78, D[1] - 0.21, D[2] + 0.28], 0.13, 0.1), pole([D[0] - 0.78, D[1] - 0.21, D[2] + 0.28], [D[0] - 0.4, D[1] - 0.24, D[2] + 0.38], 0.1, 0.06), pole([D[0] - 0.4, D[1] - 0.24, D[2] + 0.38], [D[0] + 0.12, D[1] - 0.23, D[2] + 0.38], 0.06, 0.026)), (x) => ({ mat: red, tone: fract(x / 0.1) < 0.2 ? 0.8 : 1 }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - D[0] - 0.19) + 1.1 * Math.abs(y - D[1] + 0.22) - 0.1, Math.abs(z - D[2] - 0.38) - 0.018) * 0.7, [D[0] + 0.19, D[1] - 0.22, D[2] + 0.38], 0.13), orange);
  scene.add(together(ellipsoid(D[0] + 0.62, -0.9, D[2] + 0.32, 0.13, 0.05, 0.07), ellipsoid(D[0] + 0.95, -0.9, D[2] + 0.3, 0.13, 0.05, 0.07)), { mat: red, tone: 1.05 });
  const HEAD: Vec3 = [D[0] + 0.82, D[1] - 0.06, D[2] + 0.24];
  const head = scene.part({ pivot: [D[0] + 0.6, D[1] - 0.08, D[2] + 0.16], axis: [0, 0, 1], shown: [0, 0.16, 0] });
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0, 0, 0.17, 0.125, 0.13), ellipsoid(0.17, -0.045, 0.03, 0.125, 0.075, 0.095), pole([-0.05, -0.02, -0.03], [-0.2, -0.03, -0.07], 0.11, 0.12)), (x, y, z) => (y < -0.07 && x > -0.02 && z > 0 ? { mat: amber, tone: 0.95 } : { mat: red, tone: 1.02 }))
    .add(together(pole([-0.05, 0.1, 0.05], [-0.17, 0.22, 0.07], 0.034, 0.01), pole([-0.03, 0.1, -0.06], [-0.13, 0.23, -0.08], 0.034, 0.01)), amber)
    .add(together(sphere(0.262, 0.0, 0.05, 0.024), sphere(0.255, 0.0, -0.01, 0.024)), { mat: red, tone: 1.3 })
    .add(tipped(ellipsoid(-0.13, 0.03, 0.12, 0.075, 0.03, 0.014), [-0.13, 0.03, 0.12], [0, 0, 1], 0.6), orange), HEAD, { part: head });
  for (let i = -4; i <= 4; i++) scene.disc({ at: [HEAD[0] + 0.035 + i * 0.0125, HEAD[1] + 0.03 + 0.0011 * i * i, HEAD[2] + 0.137], faces: [0, 0.2, 1], r: 0.0115, mat: black, moves: DISC.part + head, light: [1, 1, 0, 0] });
  for (let i = 0; i < 13; i++) scene.disc({ at: [HEAD[0] + 0.1 + i * 0.0135, HEAD[1] - 0.062 + 0.02 * Math.sin(i * 0.36), HEAD[2] + 0.132 - 0.0006 * i * i * 0.6], faces: [0.1, 0, 1], r: 0.0105, mat: black, moves: DISC.part + head, light: [1, 1, 0, 0] });
  scene.put(kit.steam(7, 0.02), [HEAD[0] + 0.3, HEAD[1] + 0.03, HEAD[2] + 0.06]);
  // Pillows of the hotel to lie on.
  for (const [x, z, w, mat] of [[-0.9, 1.32, 0.3, pale], [-0.3, 1.38, 0.34, china], [0.3, 1.36, 0.3, pale], [0.72, 1.3, 0.22, pink]] as const) scene.add(box(x, -1.0, z, w, 0.055, 0.13, 0.05), { mat, tone: 0.86 });

  // The boiler, its gauge, its fire door, and the pipes that lead up to the street.
  const B: Vec3 = [1.38, -0.74, 1.06];
  scene.add(melted(0.03, cylinder(B[0], B[1] - 0.02, B[2], 0.27, 0.3, 0.05), shape((x, y, z) => Math.max(flat(flat(x - B[0], z - B[2]), (y - B[1] - 0.24) * 1.6) - 0.26, B[1] + 0.2 - y), [B[0], B[1] + 0.3, B[2]], 0.3)), (x, y, z) => ({ mat: orange, tone: Math.abs(y - B[1] - 0.2) < 0.02 || Math.abs(y - B[1] + 0.22) < 0.02 ? 0.55 : z > B[2] && flat(x - B[0], y - B[1]) < 0.02 ? 1.3 : 0.84 }));
  scene.add(reel(B[0] + 0.02, B[1] + 0.08, B[2] + 0.265, 0.088, 0.02), (x, y) => { const [u, v] = [x - B[0] - 0.02, y - B[1] - 0.08]; return flat(u, v) > 0.066 ? { mat: iron, tone: 1.8 } : Math.abs(u - v * 0.8) < 0.011 && v > -0.01 ? scarlet : paper; });
  scene.add(box(B[0] - 0.02, B[1] - 0.14, B[2] + 0.255, 0.105, 0.075, 0.02, 0.01), (x, y) => ({ mat: Math.abs(x - B[0] + 0.02) < 0.085 && Math.abs(y - B[1] + 0.14) < 0.052 && fract(x / 0.034) < 0.62 ? amber : iron, tone: 1.1 }));
  scene.lamp([B[0] - 0.04, B[1] - 0.12, 1.42], { reach: 0.9, power: 1.2, group: 1 });
  scene.lamp([D[0], -0.3, 1.4], { reach: 1.05, power: 0.95, group: 1 });
  scene.add(melted(0.03, pole([B[0], B[1] + 0.32, B[2]], [B[0], -0.05, B[2]], 0.05), pole([B[0], -0.4, 0.86], [CELLAR.x - CELLAR.w, -0.4, 0.82], 0.036), pole([B[0], -0.4, 0.86], [B[0], -0.4, B[2]], 0.036)), (x) => ({ mat: iron, tone: fract(x / 0.3) < 0.12 ? 2.2 : 1.6 }));
  for (const [x, z] of GRATES) scene.put(kit.steam(9, 0.07), [x, 0.03, z]);
  const flame = scene.burst({ at: [HEAD[0] + 0.3, HEAD[1] + 0.09, HEAD[2] + 0.1], count: 90, mat: [amber, orange, scarlet], r: 0.045, speed: 0.85, gravity: -0.25, seconds: 1.7, spread: 0.3, wide: 0.012, way: [1, 0.22, 0.02], light: [1, 0.3, 0, 0] });
  const steam = burstOf(scene, { speed: 1.05, gravity: -0.2, seconds: 3.2 }, Array.from({ length: 90 }, (_, i) => { const [x, z] = GRATES[i % 2]; return { at: [x + 0.14 * (shadeOf(i, 1) - 0.5), 0.04, z + 0.1 * (shadeOf(i, 2) - 0.5)] as Vec3, faces: [0.32 * (shadeOf(i, 3) - 0.5), 1, 0.2 * (shadeOf(i, 4) - 0.5)] as Vec3, r: 0.05 + 0.05 * shadeOf(i, 5), mat: kit.mat("mist"), start: shadeOf(i, 6), light: [1, 0.7, 0.2, 0] as [number, number, number, number] }; }));

  // Bones in the earth: a hand mirror and a very old key.
  const OLD = LINE.front + 0.012;
  picture(scene, ["  ###         ", " #   #        ", " #   #########", " #   #    # # ", "  ###     # # "], [-2.7, -0.55, OLD], { "#": paving }, { size: 0.0305, n: 2, tone: 1.6 });
  picture(scene, ["  ##  ", " #### ", "######", " #### ", "  ##  ", "  ##  ", " #### "], [2.9, -0.55, OLD], { "#": paving }, { size: 0.0305, n: 2, tone: 1.6 });

  // ── what answers ──
  scene.spot("Ring the bell at the desk", [BELL[0], BELL[1] + 0.05, BELL[2] + 0.05], 0.2, act.burst(ding), act.spin(clerk, 1.1, 1, { after: 0.25 }));
  scene.spot("Move the lift up or down", [LIFT[0], 0.9, LIFT[2] + 0.1], 0.3, act.flip(lift, 1.8, { move: [0, 0.7, 0], steps: 2 }));
  scene.spot("Hurry the penguin with the cases", [PORTER[0] + 0.15, 0.32, PORTER[2] + 0.1], 0.3, act.swing(porter, 1.8, { turn: 0.3 }), act.hop(porter, 0.7, 0.07, { after: 0.1 }), act.swing(cases, 2.6, { turn: 0.24, after: 0.3 }));
  scene.spot("Stroke the cat in its room", [pod(0, 0)[0], pod(0, 0)[1], HOTEL.front], 0.24, act.bow(cat, 1.4, [0, -0.02, 0.03]), act.swing(cat, 1.8, { turn: 0.3, after: 0.2 }));
  scene.spot("Open or shut the red hatch", [pod(2, 0)[0], pod(2, 0)[1], HOTEL.front], 0.24, act.flip(hatch, 1.2, { turn: -2.3 }));
  scene.spot("Wake the vampire and its bats", [pod(2, 1)[0], pod(2, 1)[1], HOTEL.front], 0.24, act.swing(vampire, 2.2, { turn: 0.6 }), act.burst(bats, 0.1));
  scene.spot("Call the ghost out of bed", [pod(4, 1)[0], pod(4, 1)[1], HOTEL.front], 0.24, act.go(ghost, 5.6, { move: [0.16, -0.1, 0.62] }), act.spin(ghost, 2.2, 1, { after: 1.9 }));
  scene.spot("Spin the washing much faster", [WASH.x, WASH.y, WASH.z], 0.46, act.spin(drum, 3.4, -6), act.burst(foam, 0.3));
  scene.spot("Wake the dragon in the cellar", [D[0] + 0.3, D[1], D[2] + 0.3], 0.7, act.go(head, 4.4, { turn: 0.24, move: [0, 0.13, 0] }), act.burst(flame, 1.2), act.dim(1, 0.4, 1.5), act.burst(steam, 2));
  scene.spot("Switch the neon signs", [SIGN[0], SIGN[1], SIGN[2]], 0.36, act.lamps(0));
  street.calls([act.swing(floats, 2, { turn: 0.5, after: street.trainAt(-1.9) }), act.swing(vampire, 2, { turn: 0.3, after: street.trainAt(-0.6) })], [act.swing(porter, 2, { turn: 0.16, after: street.paradeAt(-1.8) }), act.spin(clerk, 1.4, 1, { after: street.paradeAt(-0.5) })]);
  return scene;
}
