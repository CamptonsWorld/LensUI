import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { catOf, mouseOf } from "../animals";
import { burstOf, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** Half the hall's length, how far it comes forward, how high its wall is, how deep a picture goes. */
const [W, FRONT, HIGH, DEEP] = [2.42, 1.42, 2.66, 0.34];

export function hauntedGallery(): Scene {
  const scene = new Scene("haunted-gallery", "Haunted gallery", { rock: "#8A879C", grass: "#5E9A6C", wall: "#F1C9A0", roof: "#D98A3A", wood: "#6E4433", water: "#4F93C9", light: "#FFCF6B", pine: "#2B3A72", cloth: "#A8283E", bloom: "#9A63C4", metal: "#AAB4C8", snow: "#FFF8EA" });
  scene.about = "In this museum the paintings look back at you, and one couple has climbed out of its frame to dance.";
  scene.words = "haunted museum paintings portraits eyes ghost spooky night candles armour moose dragon eye skeleton dance halloween art watching";
  scene.view = { yaw: 0.17, pitch: 0.2, distance: 16.5, target: [0, 1.2, 0] };
  scene.headroom = 0.08;
  scene.light = "night";
  scene.key = [-0.3, 0.6, 0.74];
  scene.lampColour = "#FFD59A";
  scene.sky = skyLike("soft-rose-smoke", { stops: ["#0C0820", "#1D1340", "#38205C", "#5C2E68", "#8A4468"], params: { a: 0.3 }, warp: 0, softness: 1, scale: 0.8, loop: 40, brightness: 0.8 });
  const kit = new Kit(scene, 1313);
  const [crimson, gold, wood, white, black, green, blue, navy, skin, tan, violet, steel, grey, leaf, orange, pale] = [
    kit.mat("damask", { surface: "cloth", gain: 0.8, glow: 0.22, grain: 0.04 }), kit.mat("gilt", { surface: "light", gain: 0.8, glow: 0.36 }), kit.mat("wood", { glow: 0.26 }), kit.mat("white", { glow: 0.5 }), kit.mat("black"),
    kit.mat("scales", { surface: "grass", gain: 0.95, glow: 0.42 }), kit.mat("sky", { surface: "water", gain: 0.9, glow: 0.42, grain: 0.05 }), kit.mat("navy", { surface: "pine", gain: 1.05, glow: 0.34 }), kit.mat("skin", { surface: "wall", gain: 1.06, glow: 0.48, grain: 0.03 }), kit.mat("tan", { surface: "wall", gain: 0.74, glow: 0.42 }),
    kit.mat("bloom", { glow: 0.42 }), kit.mat("metal", { glow: 0.44 }), kit.mat("rock", { glow: 0.36 }), kit.mat("leaf", { surface: "grass", gain: 0.72, glow: 0.34 }), kit.mat("roof", { glow: 0.42 }), kit.mat("ghost", { surface: "snow", gain: 1, glow: 0.72, grain: 0.02 }),
  ];
  const red = kit.mat("red", { surface: "cloth", gain: 1.5, glow: 0.46 });
  const wheat = kit.mat("wheat", { surface: "light", gain: 0.92, glow: 0.5, grain: 0.12 });
  const flame = kit.mat("lit2");

  // ── the wall, and a hole in it for every picture ──
  type Framed = { x: number; y: number; w: number; h: number; round?: boolean };
  const hung: Framed[] = [];
  const picture = (x: number, y: number, w: number, h: number, back: (u: number, v: number) => Paint, round = false): Vec3 => {
    hung.push({ x, y, w, h, round });
    const inside = (px: number, py: number) => (round ? (flat((px - x) / w, (py - y) / h) - 1) * Math.min(w, h) : Math.max(Math.abs(px - x) - w, Math.abs(py - y) - h));
    // The frame.
    scene.add(shape((px, py, pz) => {
      const d = inside(px, py);
      return Math.max(-d - 0.004, d - 0.075, Math.abs(pz - 0.02) - 0.045 + 0.35 * Math.abs(d - 0.03)) * 0.8;
    }, [x, y, 0.02], Math.hypot(w, h) + 0.12), (px, py) => ({ mat: gold, tone: Math.abs(inside(px, py) - 0.04) < 0.012 ? 0.66 : 1.06 }));
    // What is painted at the back, and the edges of the canvas, which nobody should notice.
    scene.add(shape((px, py, pz) => Math.max(inside(px, py) - 0.03, -DEEP - 0.03 - pz, pz + 0.02, -Math.max(inside(px, py), -DEEP - pz)), [x, y, -DEEP / 2], Math.hypot(w, h, DEEP) + 0.05), (px, py, _pz, _nx, _ny, nz) => {
      if (nz < -0.5 || inside(px, py) > 0.014) return null;
      const painted = back((px - x) / w, (py - y) / h) as { mat: number; tone?: number };
      return { mat: painted.mat, tone: (painted.tone ?? 1) * (nz > 0.5 ? 1 : 0.8) };
    }, { shadow: false });
    return [x, y, 0];
  };

  // An old lady with pearls. Her glasses have seen everything twice.
  const dark = (tone = 0.8) => (u: number, v: number): Paint => ({ mat: leaf, tone: tone * (1.1 - 0.4 * flat(u, v)) });
  const lady = picture(-1.36, 1.86, 0.27, 0.36, dark(0.8), true);
  const eyesOf = (t: Thing, y: number, z: number, apart: number, r: number, ball = white, pupil = black) => {
    for (const s of [-1, 1]) {
      t.disc({ at: [s * apart, y, z], faces: [s * 0.2, 0, 1], r, mat: ball, light: [1, 0.7, 0, 0] });
      t.disc({ at: [s * apart, y - 0.002, z + 0.009], faces: [0, 0, 1], r: r * 0.52, mat: pupil, light: [1, 0.7, 0, 0] });
      t.disc({ at: [s * apart, y - 0.002, z + 0.013], faces: [0, 0, 1], r: r * 0.5, mat: pupil, light: [1, 0.7, 0, 0] });
    }
  };
  const line = (t: Thing, from: Vec3, to: Vec3, bend: number, mat: number, r = 0.011, n = 9) => {
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1);
      t.disc({ at: [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + bend * 4 * u * (1 - u), from[2] + (to[2] - from[2]) * u + 0.012 * 4 * u * (1 - u)], faces: [0, 0, 1], r, mat, light: [1, 0.7, 0, 0] });
    }
  };
  const looks = (head: Thing, at: Vec3, most: number, start: number, front: Vec3 = [0, 0, 1]) => {
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.035, beats: 2, start, watch: { front, most } });
    scene.put(head, at, { part });
    return part;
  };
  const lace: Vec3 = [lady[0], lady[1] - 0.2, -0.2];
  scene.add(melted(0.04, ellipsoid(lace[0], lace[1] - 0.14, lace[2], 0.23, 0.14, 0.09), cylinder(lace[0], lace[1] - 0.02, lace[2], 0.06, 0.06, 0.02)), (_x, y, z) => ({ mat: y > lace[1] - 0.02 && z > lace[2] ? skin : violet, tone: 1 }));
  for (let k = 0; k < 13; k++) scene.disc({ at: [lace[0] + 0.105 * Math.cos(Math.PI + (k / 12) * Math.PI), lace[1] - 0.05 + 0.06 * Math.sin(Math.PI + (k / 12) * Math.PI), lace[2] + 0.115], faces: [0, 0, 1], r: 0.0135, mat: white, light: [1, 0.8, 0, 0] });
  const granny = new Thing()
    .add(ellipsoid(0, 0.15, 0, 0.115, 0.135, 0.12), (x, y, z) => ({ mat: z > 0.02 && y < 0.235 - 3.4 * x * x ? skin : white, tone: 1 }))
    .add(melted(0.03, ellipsoid(0, 0.225, -0.03, 0.135, 0.1, 0.12), ellipsoid(0, 0.35, -0.02, 0.075, 0.065, 0.07), ellipsoid(-0.115, 0.17, -0.02, 0.04, 0.07, 0.05), ellipsoid(0.115, 0.17, -0.02, 0.04, 0.07, 0.05)), (x, y) => ({ mat: white, tone: fract((x * 3 + y * 5) / 0.16) < 0.26 ? 0.72 : 1 }))
    .add(ellipsoid(0, 0.125, 0.125, 0.02, 0.024, 0.02), { mat: tan, tone: 1.15 }, { shadow: false });
  eyesOf(granny, 0.165, 0.118, 0.045, 0.026);
  for (const s of [-1, 1]) for (let k = 0; k < 16; k++) granny.disc({ at: [s * 0.046 + 0.038 * Math.cos((k / 16) * TAU), 0.163 + 0.038 * Math.sin((k / 16) * TAU), 0.135 - 0.3 * Math.abs(s * 0.046 + 0.038 * Math.cos((k / 16) * TAU)) * 0.3], faces: [0, 0, 1], r: 0.0085, mat: gold, light: [1, 0.8, 0, 0] });
  line(granny, [-0.03, 0.07, 0.108], [0.03, 0.07, 0.108], -0.008, red, 0.0115, 7);
  const old = looks(granny, [lace[0], lace[1] - 0.01, lace[2]], 0.6, 0);

  // An admiral with a hat as wide as his shoulders.
  const admiral = picture(0.63, 1.95, 0.27, 0.34, (u, v) => (v < -0.35 + 0.05 * Math.sin(u * 9) ? { mat: navy, tone: 1.25 } : { mat: blue, tone: 0.72 + 0.28 * v + 0.1 * noise(u * 3, v * 3, 2) }));
  const chest: Vec3 = [admiral[0], admiral[1] - 0.2, -0.2];
  scene.add(melted(0.03, ellipsoid(chest[0], chest[1] - 0.13, chest[2], 0.22, 0.15, 0.09)), (x, y, z) => ({ mat: Math.abs(x - chest[0]) < 0.045 && z > chest[2] ? white : navy, tone: y > chest[1] - 0.04 ? 1.2 : 1.05 }));
  for (const s of [-1, 1]) scene.add(ellipsoid(chest[0] + s * 0.18, chest[1] - 0.045, chest[2] + 0.02, 0.06, 0.03, 0.06), { mat: gold, tone: 1.1 });
  for (const [dx, m] of [[-0.12, red], [-0.085, gold], [0.1, gold]] as const) for (const dy of [0, -0.024]) scene.disc({ at: [chest[0] + dx, chest[1] - 0.12 + dy, chest[2] + 0.085], faces: [0, 0, 1], r: 0.013, mat: dy ? gold : m, light: [1, 0.8, 0, 0] });
  const sailor = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.13, 0, 0.115, 0.13, 0.115), cylinder(0, 0.01, 0, 0.055, 0.04)), { mat: skin, tone: 0.98 })
    .add(sphere(0, 0.125, 0.125, 0.027), { mat: red, tone: 0.95 }, { shadow: false })
    .add(melted(0.02, pole([-0.004, 0.085, 0.118], [-0.1, 0.1, 0.085], 0.026, 0.012), pole([0.004, 0.085, 0.118], [0.1, 0.1, 0.085], 0.026, 0.012)), { mat: white, tone: 1.1 }, { shadow: false })
    .add(shape((x, y, z) => Math.max(flat(x / 0.235, (y - 0.215 + 0.9 * x * x) / 0.115) - 1, -(y - 0.2 + 0.9 * x * x) / 0.115, Math.abs(z - 0.02) / 0.07 - 1) * 0.06, [0, 0.26, 0.02], 0.26), (x, y, z) => ({ mat: y > 0.315 - 1.4 * x * x || (z > 0.06 && flat(x - 0.07, y - 0.26) < 0.028) ? gold : navy, tone: 0.95 }));
  eyesOf(sailor, 0.165, 0.112, 0.043, 0.025);
  for (const s of [-1, 1]) line(sailor, [s * 0.018, 0.2, 0.116], [s * 0.078, 0.2, 0.1], 0.006, white, 0.0125, 5);
  const captain = looks(sailor, [chest[0], chest[1] + 0.0, chest[2]], 0.6, 2);

  // His majesty the pug.
  const king = picture(-1.98, 1.15, 0.235, 0.32, (u, v) => ({ mat: crimson, tone: (fract((u + (v > 0 ? 0.25 : 0)) * 2) < 0.5 ? 1.15 : 1) * (1.15 - 0.4 * Math.abs(u)) }));
  const throne: Vec3 = [king[0], king[1] - 0.17, -0.19];
  scene.add(melted(0.03, ellipsoid(throne[0], throne[1] - 0.13, throne[2], 0.2, 0.14, 0.09)), { mat: red, tone: 1 });
  scene.add(ellipsoid(throne[0], throne[1] - 0.05, throne[2] + 0.02, 0.15, 0.05, 0.1), (x, y, z) => ({ mat: fract((x + z) / 0.052) < 0.25 && fract(y / 0.036) < 0.4 ? black : white, tone: 1.05 }));
  const pug = new Thing()
    .add(melted(0.025, ellipsoid(0, 0.12, 0, 0.13, 0.115, 0.11), ellipsoid(0, 0.085, 0.09, 0.075, 0.055, 0.045)), (x, y, z) => ({ mat: z > 0.075 && flat(x, (y - 0.082) * 1.35) < 0.07 ? grey : tan, tone: z > 0.075 && flat(x, (y - 0.082) * 1.35) < 0.07 ? 0.55 : 1.3 }))
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.125, 0.155, 0.0, 0.04, 0.066, 0.03), [s * 0.12, 0.19, 0], [0, 0, 1], s * 0.35))), { mat: grey, tone: 0.55 })
    .add(ellipsoid(0, 0.115, 0.138, 0.022, 0.016, 0.014), black, { shadow: false })
    .add(shape((x, y, z) => { const a = Math.atan2(z, x); return Math.max(Math.abs(flat(x, z) - 0.075) - 0.013, 0.228 - y, y - 0.282 - 0.045 * Math.abs(((a / TAU) * 7 + 20) % 1 - 0.5) * 2) * 0.7; }, [0, 0.28, 0], 0.13), { mat: gold, tone: 1.15 });
  eyesOf(pug, 0.15, 0.108, 0.06, 0.034);
  line(pug, [-0.04, 0.062, 0.128], [0.04, 0.062, 0.128], -0.012, black, 0.0095, 8);
  const majesty = looks(pug, [throne[0], throne[1] - 0.005, throne[2]], 0.6, 4);

  // An eye. Nobody knows what the rest of it looks like.
  const LID: Vec3 = [1.33, 2.0, -0.27];
  picture(LID[0], LID[1], 0.33, 0.3, () => ({ mat: green, tone: 0.7 }), true);
  scene.add(shape((x, y, z) => {
    const [dx, dy, dz] = [x - LID[0], y - LID[1], z - LID[2] - 0.0];
    const slit = Math.abs(dy) - (0.155 - 1.55 * dx * dx);
    return Math.max(Math.hypot(dx * 0.86, dy, dz * 1.35) - 0.33, -slit * 0.8, 0.0 - dz) * 0.8;
  }, [LID[0], LID[1], LID[2]], 0.42), (x, y) => ({ mat: green, tone: fract((x - LID[0]) / 0.09 + (Math.floor((y + 9) / 0.05) & 1) * 0.5) < 0.2 || fract((y + 9) / 0.05) < 0.22 ? 0.72 : 1.08 }));
  const eye = scene.part({ pivot: LID, axis: [0, 0, 1], swing: 0.03, beats: 3, watch: { front: [0, 0, 1], most: 0.52 } });
  scene.add(sphere(LID[0], LID[1], LID[2], 0.232), (x, y, z) => {
    const [dx, dy] = [x - LID[0], y - LID[1]];
    const d = flat(dx, dy);
    if (z < LID[2]) return null;
    if (d > 0.135) return { mat: white, tone: noise(x * 30, y * 30, 4) > 0.42 ? 0.86 : 1.02 };
    return Math.abs(dx) < 0.034 * (1 - (dy / 0.118) ** 2) ? { mat: black, tone: 0.7 } : { mat: d > 0.12 ? orange : wheat, tone: d > 0.12 ? 0.8 : fract(Math.atan2(dy, dx) * 5) < 0.35 ? 0.85 : 1.05 };
  }, { part: eye });
  for (const [dx, dy] of [[-0.05, 0.06], [-0.037, 0.06], [-0.05, 0.047], [-0.037, 0.047]]) scene.disc({ at: [LID[0] + dx, LID[1] + dy, LID[2] + 0.247], faces: [0, 0, 1], r: 0.012, mat: pale, light: [1, 0.8, 0, 0] });

  // A storm at sea, with a small ship.
  const sea = picture(-0.36, 1.98, 0.5, 0.31, (u, v) => {
    const moon = flat((u - 0.62) * 1.6, v - 0.5);
    if (moon < 0.24) return { mat: pale, tone: moon < 0.2 ? 1.02 : 0.9 };
    return { mat: navy, tone: 0.75 + 0.35 * fract(1.5 * v + 0.16 * Math.sin(u * 6 + v * 3)) };
  });
  const wave = (z: number, high: number, phase: number, mat: number, tone: number) => scene.add(shape((x, y, pz) => Math.max((y - sea[1] - high - 0.045 * Math.abs(Math.sin((x - sea[0]) * 9 + phase)) - 0.02 * Math.sin(x * 23)) * 0.75, sea[1] - 0.33 - y, Math.abs(x - sea[0]) - 0.49, Math.abs(pz - z) - 0.028), [sea[0], sea[1] - 0.2, z], 0.52), (x, y) => ({ mat: y > sea[1] + high - 0.018 + 0.045 * Math.abs(Math.sin((x - sea[0]) * 9 + phase)) + 0.02 * Math.sin(x * 23) ? white : mat, tone }));
  wave(-0.25, -0.03, 0.4, blue, 0.72);
  wave(-0.14, -0.1, 1.9, blue, 0.95);
  wave(-0.055, -0.18, 0.9, blue, 1.12);
  const boat = scene.part({ pivot: [sea[0] - 0.08, sea[1] - 0.09, -0.195], axis: [0, 0, 1], swing: 0.16, move: [0, 0.018, 0], beats: 4 });
  const there: Vec3 = [sea[0] - 0.08, sea[1] - 0.06, -0.195];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - there[0]) - 0.13 - (y - there[1]) * 0.7, Math.abs(y - there[1]) - 0.032 - 1.2 * (x - there[0]) ** 2, Math.abs(z - there[2]) - 0.034) * 0.75, there, 0.2), (_x, y) => ({ mat: y > there[1] + 0.02 ? gold : wood, tone: 1.2 }), { part: boat });
  for (const [dx, h] of [[-0.06, 0.2], [0.05, 0.24]]) {
    scene.add(pole([there[0] + dx, there[1], there[2]], [there[0] + dx, there[1] + h + 0.03, there[2]], 0.009), wood, { part: boat, shadow: false });
    scene.add(shape((x, y, z) => Math.max(Math.abs(x - there[0] - dx - 0.012) - 0.052 + 0.1 * Math.abs(y - there[1] - h * 0.62), Math.abs(y - there[1] - h * 0.62) - h * 0.32, Math.abs(z - there[2] - 0.014) - 0.012), [there[0] + dx, there[1] + h * 0.62, there[2]], 0.13), (_x, y) => ({ mat: fract((y - there[1]) / 0.085) < 0.12 ? tan : white, tone: 1 }), { part: boat });
  }

  // Two pictures that share a cat.
  const room = picture(-0.86, 1.1, 0.3, 0.25, (u, v) => (v < -0.62 ? { mat: wood, tone: fract(u * 3) < 0.1 ? 0.8 : 1.2 } : { mat: orange, tone: fract(u * 5) < 0.5 ? 0.86 : 0.98 }));
  scene.add(melted(0.03, box(room[0] - 0.17, room[1] - 0.12, -0.22, 0.09, 0.05, 0.07, 0.02), box(room[0] - 0.19, room[1] - 0.03, -0.27, 0.09, 0.12, 0.028, 0.02), box(room[0] - 0.265, room[1] - 0.085, -0.22, 0.022, 0.05, 0.07, 0.015)), { mat: violet, tone: 1 });
  scene.add(box(room[0] + 0.13, room[1] + 0.07, -DEEP + 0.01, 0.075, 0.09, 0.01), (x, y) => ({ mat: Math.abs(x - room[0] - 0.13) < 0.01 || Math.abs(y - room[1] - 0.07) < 0.01 ? white : blue, tone: 1.1 }), { shadow: false });
  const garden = picture(-0.1, 1.1, 0.3, 0.25, (u, v) => (v < -0.5 + 0.12 * Math.sin(u * 4) ? { mat: leaf, tone: 1.3 } : { mat: blue, tone: 0.95 + 0.25 * v }));
  scene.add(shape((x, y, z) => Math.max(y - garden[1] + 0.17 - 0.02 * Math.sin(x * 12), garden[1] - 0.26 - y, Math.abs(x - garden[0]) - 0.295, Math.abs(z + 0.18) - 0.14), [garden[0], garden[1] - 0.2, -0.18], 0.36), { mat: green, tone: 1.1 });
  scene.add(pole([garden[0] + 0.17, garden[1] - 0.2, -0.26], [garden[0] + 0.17, garden[1] + 0.05, -0.26], 0.022), { mat: wood, tone: 1.2 });
  scene.add(melted(0.03, sphere(garden[0] + 0.17, garden[1] + 0.12, -0.26, 0.085), sphere(garden[0] + 0.09, garden[1] + 0.07, -0.26, 0.055), sphere(garden[0] + 0.25, garden[1] + 0.07, -0.26, 0.055)), (x, y) => ({ mat: noise(x * 28, y * 28, 3) > 0.3 ? red : leaf, tone: 1.35 }));
  for (let k = 0; k < 9; k++) scene.disc({ at: [garden[0] - 0.26 + k * 0.05, garden[1] - 0.155 - 0.02 * (k % 3), -0.05], faces: [0, 0.4, 1], r: 0.014, mat: k % 2 ? red : white, light: [1, 0.8, 0, 0] });
  const tom = catOf(kit, { coat: grey, marks: white, pattern: "socks", pose: "stands", eyes: wheat });
  const stroll: Vec3 = [room[0] + 0.05, room[1] - 0.17, -0.13];
  const cat = scene.part({ pivot: [stroll[0], stroll[1] + 0.12, stroll[2]], axis: [0, 0, 1] });
  scene.put(new Thing().with(tom.body, [0, 0, 0]).with(tom.head, tom.neck, 0.5), stroll, { size: 0.42, part: cat });

  // The frame of the two who are out. The chair is still warm.
  const empty = picture(0.68, 1.04, 0.25, 0.36, (u, v) => (v < -0.55 ? { mat: wood, tone: 1.1 } : { mat: tan, tone: 0.72 + 0.12 * v + (Math.abs(u) > 0.7 ? -0.12 : 0) }));
  scene.add(together(box(empty[0] - 0.05, empty[1] - 0.17, -0.22, 0.085, 0.014, 0.07, 0.006), box(empty[0] - 0.05, empty[1] - 0.04, -0.285, 0.085, 0.12, 0.012, 0.006), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => pole([empty[0] - 0.05 + a * 0.072, empty[1] - 0.17, -0.22 + b * 0.055], [empty[0] - 0.05 + a * 0.072, empty[1] - 0.31, -0.22 + b * 0.055], 0.012))), { mat: red, tone: 1.05 });
  // A crooked one.
  const small: Vec3 = [1.28, 1.37, 0.035];
  const crooked = scene.part({ pivot: [small[0], small[1] + 0.1, small[2]], axis: [0, 0, 1] });
  scene.add(tipped(together(box(small[0], small[1], small[2], 0.21, 0.16, 0.022, 0.008)), [small[0], small[1] + 0.1, small[2]], [0, 0, 1], -0.27), (x, y, _z, _nx, _ny, nz) => {
    const [dx, dy] = [x - small[0], y - small[1] - 0.1];
    const [u, v] = [dx * Math.cos(0.27) - dy * Math.sin(0.27), dx * Math.sin(0.27) + dy * Math.cos(0.27) + 0.1];
    if (nz < 0.5 || Math.abs(u) > 0.168 || Math.abs(v) > 0.118) return { mat: gold, tone: 1 };
    const peak = 0.075 - 0.95 * Math.abs(u + 0.02) - 0.018 * Math.abs(Math.sin(u * 60));
    return v < peak ? { mat: v > 0.03 + 0.012 * Math.sin(u * 90) ? white : violet, tone: 0.95 } : { mat: orange, tone: 1.1 + 0.8 * v };
  }, { part: crooked });

  // A field with crows in it.
  const field = picture(2.0, 1.24, 0.25, 0.3, (u, v) => (v < -0.1 + 0.06 * Math.sin(u * 5) ? { mat: wheat, tone: 0.85 } : { mat: blue, tone: 0.82 + 0.3 * fract(1.6 * v + 0.25 * Math.sin(u * 4 + v * 5)) }));
  for (let k = 0; k < 260; k++) {
    const [u, w] = [kit.between(-1, 1), kit.rnd()];
    scene.disc({ at: [field[0] + u * 0.23, field[1] - 0.29 + 0.21 * kit.rnd() * (1 - 0.35 * w), -0.3 + w * 0.26], faces: [u * 0.3, 0.3, 1], r: 0.0135, mat: k % 5 ? wheat : orange, tone: 0.75 + 0.3 * kit.rnd(), moves: DISC.sway, start: 0.4, light: [1, 0.8, 0, 0] });
  }
  const crows = scene.part({ pivot: [field[0], field[1] + 0.05, -0.2], axis: [0, 1, 0], swing: 0.12, beats: 3, move: [0.02, 0.02, 0] });
  for (const [dx, dy, dz, s] of [[-0.12, 0.09, -0.2, 0.55], [0.03, 0.17, -0.18, 0.65], [0.12, 0.06, -0.14, 0.7]]) scene.put(kit.bird(black, "black", "brass", { flying: true }), [field[0] + dx, field[1] + dy, dz], { yaw: -0.9, size: s, part: crows });

  // Fruit and a skull, as painters like them.
  const still = picture(-1.98, 2.1, 0.225, 0.2, (_u, v) => ({ mat: v < -0.45 ? wood : navy, tone: v < -0.45 ? 1.1 : 0.9 }));
  const bowl: Vec3 = [still[0] - 0.055, still[1] - 0.1, -0.17];
  scene.add(box(still[0], still[1] - 0.18, -0.18, 0.22, 0.03, 0.15), { mat: wood, tone: 1.3 });
  scene.add(shape((x, y, z) => Math.max(Math.hypot(x - bowl[0], y - bowl[1] - 0.03, z - bowl[2]) - 0.105, y - bowl[1] - 0.01), bowl, 0.12), { mat: blue, tone: 1.15 });
  scene.add(sphere(bowl[0] - 0.05, bowl[1] + 0.045, bowl[2] + 0.02, 0.05), { mat: red, tone: 1.1 });
  scene.add(sphere(bowl[0] + 0.05, bowl[1] + 0.045, bowl[2] + 0.02, 0.05), { mat: green, tone: 1.25 });
  scene.add(sphere(bowl[0], bowl[1] + 0.09, bowl[2] - 0.02, 0.05), { mat: orange, tone: 1.15 });
  scene.add(melted(0.02, sphere(still[0] + 0.12, still[1] - 0.075, -0.15, 0.055), box(still[0] + 0.12, still[1] - 0.125, -0.13, 0.03, 0.022, 0.03, 0.01)), { mat: white, tone: 1.02 });
  for (const s of [-1, 1]) scene.disc({ at: [still[0] + 0.12 + s * 0.022, still[1] - 0.075, -0.09], faces: [0, 0, 1], r: 0.016, mat: black, light: [1, 0.8, 0, 0] });

  const holes: Shape[] = hung.map((p) => (p.round ? shape((x, y) => (flat((x - p.x) / p.w, (y - p.y) / p.h) - 1) * Math.min(p.w, p.h), [p.x, p.y, 0], Math.max(p.w, p.h) + 0.2) : box(p.x, p.y, 0, p.w, p.h, 0.4)));
  scene.add(without(box(0, HIGH / 2, -0.05, W, HIGH / 2, 0.05, 0.008), ...holes), (x, y, _z, _nx, ny, nz) => {
    if (nz < -0.5) return null;
    if (y > HIGH - 0.14) return { mat: gold, tone: ny > 0.5 ? 0.9 : y > HIGH - 0.05 || y < HIGH - 0.11 ? 0.95 : 0.66 };
    if (y < 0.5) return { mat: wood, tone: y > 0.45 ? 1.3 : y < 0.07 || Math.abs(fract((x + 9.2) / 0.46) - 0.5) > 0.41 || y > 0.38 ? 1.1 : 0.86 };
    const [u, v] = [fract((x + 9) / 0.3 + (Math.floor((y + 9) / 0.36) & 1) * 0.5) - 0.5, fract((y + 9) / 0.36) - 0.5];
    const flower = Math.min(flat(u * 1.5, v) - 0.2, flat(u * 2.6, v - 0.29) - 0.12, flat(u * 2.6, v + 0.29) - 0.12);
    return { mat: crimson, tone: flower < 0 && flower > -0.07 ? 1.28 : flower < 0 ? 0.92 : 0.98 };
  });

  // ── the hall ──
  scene.add(box(0, -0.09, FRONT / 2 - 0.05, W, 0.09, FRONT / 2 + 0.05, 0.012), (x, _y, z, _nx, ny): Paint => {
    if (ny < 0.5) return { mat: wood, tone: 0.75 };
    if (z > 0.62 && z < 1.24) return { mat: Math.abs(z - 0.93) > 0.24 && Math.abs(z - 0.93) < 0.275 ? gold : crimson, tone: Math.abs(z - 0.93) > 0.24 && Math.abs(z - 0.93) < 0.275 ? 0.85 : 1.1 };
    const [i, j] = [Math.floor((x + 9) / 0.27), Math.floor((z + 9) / 0.27)];
    return { mat: wood, tone: fract(((i + j) % 2 ? x : z) / 0.09 + 9) < 0.13 ? 0.75 : (i + j) % 2 ? 1.18 : 1.0 };
  });
  // Rope on brass posts.
  const posts = [-2.05, -1.35, -0.62, 0.1].map((x): Vec3 => [x, 0, 0.42]);
  for (const [x, , z] of posts) scene.add(together(cylinder(x, 0.02, z, 0.075, 0.02, 0.01), pole([x, 0.02, z], [x, 0.38, z], 0.02), sphere(x, 0.4, z, 0.034)), { mat: gold, tone: 1 });
  posts.slice(0, 3).forEach(([x], k) => {
    const to = posts[k + 1][0];
    const at = (u: number): Vec3 => [x + (to - x) * u, 0.34 - 0.36 * u * (1 - u), 0.42];
    scene.add(together(...Array.from({ length: 8 }, (_, i) => capsule(at(i / 8), at((i + 1) / 8), 0.022))), { mat: red, tone: 1 });
  });

  // Somebody very quiet in a suit of armour, and who lives in it.
  const K: Vec3 = [1.42, 0, 0.36];
  const mail = (y: number) => ({ mat: steel, tone: fract(y / 0.09) < 0.14 ? 0.66 : 1.05 });
  scene.add(together(cylinder(K[0], 0.04, K[2], 0.24, 0.04, 0.012)), { mat: wood, tone: 1.15 });
  scene.add(together(...[-1, 1].flatMap((s) => [pole([K[0] + s * 0.075, 0.12, K[2]], [K[0] + s * 0.07, 0.46, K[2]], 0.052, 0.06), ellipsoid(K[0] + s * 0.08, 0.105, K[2] + 0.04, 0.05, 0.03, 0.085), sphere(K[0] + s * 0.18, 0.79, K[2], 0.075), pole([K[0] + s * 0.19, 0.76, K[2] + 0.01], [K[0] + s * 0.24, 0.58, K[2] + 0.04], 0.045), pole([K[0] + s * 0.24, 0.58, K[2] + 0.04], [K[0] + (s > 0 ? 0.3 : -0.19), s > 0 ? 0.64 : 0.46, K[2] + 0.16], 0.042), sphere(K[0] + (s > 0 ? 0.31 : -0.18), s > 0 ? 0.65 : 0.45, K[2] + 0.18, 0.05)])), (_x, y) => mail(y));
  scene.add(melted(0.03, ellipsoid(K[0], 0.7, K[2], 0.15, 0.17, 0.115), cylinder(K[0], 0.5, K[2], 0.13, 0.06, 0.02), cylinder(K[0], 0.86, K[2], 0.07, 0.02, 0.01)), (x, y, z) => (z > K[2] + 0.06 && Math.abs(x - K[0]) < 0.012 ? { mat: steel, tone: 0.7 } : mail(y)));
  scene.add(pole([K[0] + 0.31, 0.02, K[2] + 0.2], [K[0] + 0.31, 1.46, K[2] + 0.2], 0.018), { mat: wood, tone: 1.45 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - K[2] - 0.2) - 0.012, flat(x - K[0] - 0.34, y - 1.27) - 0.12, K[0] + 0.33 - x), [K[0] + 0.4, 1.27, K[2] + 0.2], 0.14), { mat: steel, tone: 1.2 });
  scene.put(mouseOf({ white, pink: skin, black }, white), [K[0], 0.87, K[2]], { yaw: 0.1, size: 0.62 });
  const helm = scene.part({ pivot: [K[0], 1.0, K[2]], axis: [1, 0, 0], swing: 0.03, beats: 2, watch: { front: [0, 0, 1], most: 0.6 } });
  scene.add(without(melted(0.02, ellipsoid(K[0], 1.0, K[2], 0.118, 0.135, 0.128), pole([K[0], 0.96, K[2] + 0.09], [K[0], 0.97, K[2] + 0.15], 0.05, 0.015)), ellipsoid(K[0], 0.985, K[2], 0.1, 0.12, 0.108), box(K[0], 0.86, K[2], 0.2, 0.03, 0.2)), (x, y, z) => {
    if (z > K[2] + 0.03 && Math.abs(y - 1.025) < 0.016 && Math.abs(x - K[0]) < 0.092) return { mat: black, tone: 0.5 };
    return { mat: steel, tone: z > K[2] + 0.06 && y < 0.985 && fract((x - K[0]) / 0.034) < 0.3 ? 0.62 : 1.1 };
  }, { part: helm });
  scene.add(melted(0.02, pole([K[0], 1.12, K[2] - 0.01], [K[0], 1.25, K[2] - 0.06], 0.024, 0.032), pole([K[0], 1.25, K[2] - 0.06], [K[0], 1.18, K[2] - 0.17], 0.034, 0.018)), { mat: red, tone: 1.05 }, { part: helm });

  // The two who dance: she wears red, he has nothing left to lose but his hat.
  const F: Vec3 = [0.62, 0, 0.92];
  const waltz = scene.part({ pivot: [F[0], 0.4, F[2]], axis: [0, 1, 0], turns: 4 });
  const pair = new Thing()
    .add(lathe([-0.1, 0, 0], [[0.02, 0.2], [0.1, 0.195], [0.26, 0.12], [0.4, 0.062], [0.52, 0.072], [0.56, 0.03]]), (x, y, z) => ({ mat: red, tone: y < 0.06 ? 1.25 : fract(Math.atan2(z, x + 0.1) * 2.2) < 0.25 && y < 0.36 ? 0.78 : 1.02 }))
    .add(melted(0.01, sphere(-0.095, 0.655, 0, 0.066), cylinder(-0.1, 0.58, 0, 0.022, 0.03)), { mat: skin, tone: 1.02 })
    .add(melted(0.02, ellipsoid(-0.115, 0.675, 0, 0.066, 0.066, 0.072), sphere(-0.15, 0.735, 0, 0.038)), { mat: orange, tone: 0.95 })
    .add(together(pole([-0.09, 0.54, 0.05], [0.07, 0.56, 0.06], 0.02), pole([-0.09, 0.54, -0.05], [0.0, 0.6, -0.17], 0.02)), { mat: skin, tone: 1 })
    .add(melted(0.02, ellipsoid(0.11, 0.48, 0, 0.06, 0.12, 0.08), pole([0.12, 0.4, 0], [0.16, 0.2, 0], 0.055, 0.04)), (x, y) => ({ mat: x < 0.08 && y > 0.42 ? white : navy, tone: 0.95 }))
    .add(together(pole([0.1, 0.38, 0.035], [0.08, 0.03, 0.035], 0.021), pole([0.1, 0.38, -0.035], [0.13, 0.03, -0.035], 0.021)), { mat: white, tone: 1 })
    .add(together(pole([0.1, 0.56, -0.06], [0.0, 0.6, -0.17], 0.02), pole([0.1, 0.56, 0.06], [-0.06, 0.46, 0.09], 0.02)), { mat: navy, tone: 1.05 })
    .add(melted(0.015, sphere(0.1, 0.68, 0, 0.066), box(0.075, 0.625, 0, 0.03, 0.022, 0.034, 0.012)), { mat: white, tone: 1.08 })
    .add(together(cylinder(0.105, 0.74, 0, 0.085, 0.009, 0.004), cylinder(0.105, 0.79, 0, 0.055, 0.05, 0.008)), { mat: black, tone: 1.1 });
  for (const s of [-1, 1]) pair.disc({ at: [0.04, 0.685, s * 0.026], faces: [-1, 0, s * 0.2], r: 0.018, mat: black, light: [1, 0.8, 0, 0] });
  scene.put(pair, F, { size: 1.08, part: waltz });

  // The guard, who is easily frightened.
  const G: Vec3 = [-1.3, 0.12, 0.98];
  const guard = scene.part({ pivot: [G[0], 0.4, G[2]], axis: [0, 0, 1], swing: 0.06, move: [0.24, 0.035, 0], beats: 1 });
  scene.add(shape((x, y, z) => {
    const [dx, dz] = [x - G[0], z - G[2]];
    const a = Math.atan2(dz, dx);
    const r = 0.15 - 0.03 * (y - 0.3) + 0.035 * Math.max(0, 0.26 - y) * 4;
    return Math.max(y < 0.52 ? flat(dx, dz) - r : Math.hypot(dx, (y - 0.52) * 1.05, dz) - 0.144, 0.1 + 0.035 * Math.sin(a * 6) - y) * 0.75;
  }, [G[0], 0.38, G[2]], 0.36), { mat: pale, tone: 1 }, { part: guard });
  scene.add(together(pole([G[0] - 0.12, 0.42, G[2] + 0.04], [G[0] - 0.22, 0.33, G[2] + 0.1], 0.04, 0.03), pole([G[0] + 0.12, 0.42, G[2] + 0.04], [G[0] + 0.24, 0.42, G[2] + 0.12], 0.04, 0.03)), { mat: pale, tone: 1 }, { part: guard });
  scene.add(together(cylinder(G[0], 0.665, G[2] + 0.005, 0.115, 0.035, 0.015), shape((x, y, z) => Math.max(Math.abs(y - 0.638) - 0.01, flat(x - G[0], z - G[2] - 0.07) - 0.105, G[2] + 0.05 - z), [G[0], 0.64, G[2] + 0.12], 0.13)), (x, y, z) => ({ mat: z > G[2] + 0.1 && flat(x - G[0], y - 0.675) < 0.024 ? gold : navy, tone: 1.1 }), { part: guard });
  for (const s of [-1, 1]) for (const dy of [0, 0.02, 0.036]) scene.disc({ at: [G[0] + s * 0.05, 0.53 + dy, G[2] + 0.15], faces: [s * 0.2, 0, 1], r: 0.0165, mat: black, moves: DISC.part + guard, light: [1, 0.8, 0, 0] });
  scene.add(ellipsoid(G[0], 0.465, G[2] + 0.143, 0.026, 0.032, 0.014), black, { part: guard, shadow: false });
  scene.add(together(box(G[0] + 0.25, 0.3, G[2] + 0.13, 0.042, 0.055, 0.042, 0.008)), (_x, y) => ({ mat: Math.abs(y - 0.3) < 0.036 ? flame : black, tone: 1 }), { part: guard, shadow: false });
  scene.lamp([G[0] + 0.25, 0.3, G[2] + 0.16], { reach: 0.9, power: 0.8, group: 1, halo: 0.6, part: guard });

  // A moose above the door that is not there.
  const E: Vec3 = [2.09, 2.06, 0.1];
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - 0.02) - 0.022, flat((x - E[0]) * 1.1, y - E[1] + 0.02) - 0.2, 0), [E[0], E[1], 0.02], 0.24), { mat: wood, tone: 1.35 });
  const moose = new Thing()
    .add(melted(0.05, ellipsoid(0, 0, 0.02, 0.085, 0.11, 0.1), ellipsoid(0, -0.07, 0.16, 0.062, 0.062, 0.1)), (_x, y, z) => ({ mat: z > 0.21 ? tan : wood, tone: z > 0.21 ? 0.95 : y > 0.06 ? 1.3 : 1.5 }))
    .add(together(...[-1, 1].flatMap((s) => [
      pole([s * 0.05, 0.08, 0.02], [s * 0.15, 0.13, 0.03], 0.02),
      shape((x, y, z) => Math.max(Math.abs(z - 0.03 - 0.25 * Math.abs(x) * 0.3) - 0.016, flat((x - s * 0.235) * 0.95, (y - 0.17) * 1.5) - 0.12, -(y - 0.12)), [s * 0.235, 0.18, 0.05], 0.15),
      ...[0, 1, 2, 3].map((k) => pole([s * (0.15 + k * 0.055), 0.2, 0.05], [s * (0.15 + k * 0.066), 0.31 - 0.025 * Math.abs(k - 1), 0.06], 0.017, 0.009)),
      ellipsoid(s * 0.105, 0.035, 0.02, 0.045, 0.022, 0.02),
    ])), (x, y) => ({ mat: tan, tone: Math.abs(x) < 0.15 && y < 0.07 ? 0.75 : 1.15 }));
  eyesOf(moose, 0.01, 0.115, 0.055, 0.021);
  for (const s of [-1, 1]) moose.disc({ at: [s * 0.024, -0.062, 0.262], faces: [0, 0, 1], r: 0.011, mat: black, light: [1, 0.8, 0, 0] });
  const elk = looks(moose, [E[0], E[1], E[2] + 0.02], 0.6, 5);

  // ── candles on the wall, and two tall ones that stand ──
  const candle = (x: number, y: number, z: number, h = 0.09) => {
    scene.add(cylinder(x, y + h / 2, z, 0.02, h / 2, 0.005), { mat: white, tone: 1.05 });
    scene.add(ellipsoid(x, y + h + 0.032, z, 0.016, 0.032, 0.016), flame, { shadow: false });
  };
  for (const [x, y] of [[-1.68, 1.52], [0.24, 1.52], [0.98, 1.6], [1.7, 1.58]]) {
    scene.add(together(pole([x, y - 0.06, 0.0], [x, y - 0.03, 0.09], 0.014), cylinder(x, y - 0.01, 0.09, 0.036, 0.01, 0.004)), { mat: gold, tone: 1.1 });
    candle(x, y, 0.09);
    scene.lamp([x, y + 0.13, 0.16], { reach: 0.95, power: 0.85, group: 1, halo: 0.42 });
  }
  for (const x of [-2.2, 2.2]) {
    const z = x < 0 ? 0.98 : 1.0;
    scene.add(together(cylinder(x, 0.02, z, 0.11, 0.02, 0.01), pole([x, 0.02, z], [x, 0.78, z], 0.02), pole([x - 0.13, 0.72, z], [x + 0.13, 0.72, z], 0.014)), { mat: gold, tone: 1 });
    for (const dx of [-0.13, 0, 0.13]) candle(x + dx, dx ? 0.73 : 0.79, z);
    scene.lamp([x, 0.98, z + 0.05], { reach: 1.25, power: 0.95, group: 1, halo: 0.5 });
  }

  // ── what there is to touch ──
  const tears = scene.burst({ at: [LID[0], LID[1] - 0.12, 0.08], count: 60, mat: blue, r: 0.022, speed: 0.9, gravity: 3.4, seconds: 1.5, spread: 0.7, way: [0, 0.6, 1] });
  const spray = scene.burst({ at: [sea[0], sea[1] - 0.12, 0.06], count: 110, mat: blue, r: 0.024, speed: 1.5, gravity: 4, seconds: 1.6, spread: 0.8, way: [0, 0.8, 1], wide: 0.3 });
  const crumbs = burstOf(scene, { speed: 0.55, gravity: 0.15, seconds: 1.8 }, ["## ## ", "######", "######", " #### ", "  ##  "].flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [king[0] + (i - 2.5) * 0.026, king[1] + 0.3 + (2 - j) * 0.026, 0.08] as Vec3, faces: [0, 1, 0.2] as Vec3, r: 0.02, mat: red, start: 0, light: [1, 0.8, 0, 0] as [number, number, number, number] }] : []))));
  scene.spot("Tickle the giant eye", [LID[0], LID[1], 0.02], 0.3, act.swing(eye, 1.6, { turn: 0.9, move: [0.05, 0.03, 0] }), act.burst(tears, 0.25));
  scene.spot("Straighten or tilt the picture", small, 0.21, act.flip(crooked, 0.45, { turn: 0.27 }));
  scene.spot("Bow to the old lady", [lady[0], lady[1], 0], 0.33, act.bow(old, 1.5, [0, -0.05, 0.09]));
  scene.spot("Salute the admiral", [admiral[0], admiral[1], 0], 0.31, act.hop(captain, 0.5, 0.05), act.bow(captain, 1.1, [0, -0.05, 0.08], 0.5));
  scene.spot("Scratch the king behind the ear", [king[0], king[1], 0], 0.29, act.swing(majesty, 1.8, { turn: 0.32 }), act.burst(crumbs));
  scene.spot("Stir up the painted sea", [[sea[0] - 0.25, sea[1], 0], [sea[0] + 0.25, sea[1], 0]], 0.29, act.swing(boat, 2.6, { turn: 0.6 }), act.burst(spray, 0.12));
  scene.spot("Move the cat between paintings", [[room[0], room[1], 0], [garden[0], garden[1], 0]], 0.26, act.flip(cat, 2.2, { move: [garden[0] - room[0] - 0.12, 0, 0] }));
  scene.spot("Let the crows fly out", [field[0], field[1], 0], 0.29, act.go(crows, 4.6, { move: [-1.5, 1.05, 0.62], turn: 0.5 }));
  scene.spot("Lift the knight's helmet", [K[0], 0.98, K[2]], 0.23, act.hop(helm, 2, 0.42));
  scene.spot("Twirl the dancers", [F[0], 0.42, F[2]], 0.34, act.spin(waltz, 2.4, 3, { move: [0.5, 0, 0.1] }));
  scene.spot("Say boo to the ghost", [G[0], 0.42, G[2]], 0.32, act.hop(guard, 0.7, 0.45, { turn: TAU }), act.swing(guard, 2, { turn: 0.25, after: 0.7 }), act.dim(1, 0.5, 0.05));
  scene.spot("Pull the moose by the nose", [E[0], E[1], E[2] + 0.1], 0.25, act.bow(elk, 0.5, [0, -0.04, 0.12]), act.swing(elk, 1.6, { turn: 0.35, after: 0.45 }));
  return scene;
}
