import { catOf, kittenOf, mouseOf, running } from "../animals";
import { Drawing } from "../drawing";
import { burstOf, lathe, leaning, NOTE, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

/** The white keys: how many there are and how wide each is, the height of their tops, and where they begin and end. */
const [KEYS, KEY] = [12, 0.315];
const [TOP, HIND, FORE] = [0.84, -0.04, 0.66];
const keyAt = (i: number) => (i - (KEYS - 1) / 2) * KEY;
/** The white keys of an octave that a black one follows. */
const SHARPS = [0, 1, 3, 4, 5];
/** The case: half its width, its back, the front of its upper part, and its lid. */
const [W, REAR, FACE, LID] = [2.24, -0.96, -0.12, 1.98];
/** The window the choir sings in, and the shelf it stands on. */
const [SILL, HEAD, STAGE] = [1.13, 1.78, -0.42];

export function catPiano(): Scene {
  const scene = new Scene("cat-piano", "Cat on the piano", { rock: "#A9A6B8", grass: "#5E9C62", wall: "#F6EBD6", roof: "#8E2F3F", wood: "#A8683F", water: "#4F8FC9", light: "#FFCB66", pine: "#28304A", cloth: "#D0445A", bloom: "#F5A2B6", metal: "#D8A24A", snow: "#FFFAF0" });
  scene.about = "Run your pointer over the keys: they go down, a choir of mice pops up, and the kitten comes after you.";
  scene.words = "piano cat kitten mouse mice choir music notes keys keyboard concert pianist song metronome candle rose rug home evening";
  scene.view = { yaw: 0.16, pitch: 0.31, distance: 17, target: [0, 0.95, 0] };
  scene.light = "night";
  scene.key = [-0.5, 0.66, 0.6];
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("nature-stage-curtain", { stops: ["#04060E", "#0A1A2C", "#153C52", "#2C6C78", "#79BDB0"], loop: 40 });
  const kit = new Kit(scene, 1607);
  const [white, black, pink, brass, red, leaf, navy] = [kit.mat("white", { gain: 1.05, glow: 0.24 }), kit.mat("black"), kit.mat("bloom", { glow: 0.3 }), kit.mat("brass", { gain: 1.15, glow: 0.12 }), kit.mat("cloth", { gain: 0.95, glow: 0.14 }), kit.mat("leaf"), kit.mat("navy", { surface: "pine", gain: 1.1, grain: 0.05 })];
  const ivory = kit.mat("ivory", { surface: "wall", gain: 1.06, glow: 0.58, grain: 0.015 });
  const ebony = kit.mat("ebony", { surface: "pine", gain: 0.62, grain: 0.02 });
  const wine = kit.mat("wine", { surface: "roof", gain: 1.2, glow: 0.1, grain: 0.04 });
  const harp = kit.mat("harp", { surface: "light", gain: 0.62, glow: 0.22, grain: 0.03 });
  const felt = kit.mat("felt", { surface: "roof", gain: 0.5, grain: 0.03 });
  const grey = kit.mat("greyfur", { surface: "rock", gain: 0.92, glow: 0.16, grain: 0.06 });
  const brown = kit.mat("brownfur", { surface: "wood", gain: 1, glow: 0.2, grain: 0.06 });
  const cream = kit.mat("creamfur", { surface: "wall", gain: 0.98, glow: 0.26, grain: 0.05 });
  const marble = kit.mat("marble", { surface: "snow", gain: 0.9, glow: 0.2, grain: 0.05 });
  const ginger = kit.mat("fox", { surface: "wood", gain: 1.35, glow: 0.26, grain: 0.06 });
  const eyes = kit.mat("cateyes", { surface: "light", gain: 1.1, glow: 0.62, grain: 0.02 });
  const shadow = kit.mat("under", { surface: "rock", gain: 0.5, grain: 0, soft: true });
  const wood = kit.mat("wood");
  const flame = kit.mat("ember");

  // ── the rug it stands on: a border with diamonds, and a fringe at both ends ──
  const [RUG_X, RUG_Z, MID] = [2.66, 1.32, 0.24];
  scene.add(box(0, -0.06, MID, RUG_X, 0.06, RUG_Z, 0.03), (x, y, z, _nx, ny) => {
    const [u, v] = [Math.abs(x), Math.abs(z - MID)];
    const edge = Math.min(RUG_X - u, RUG_Z - v);
    // Nobody sees what lies under the piano.
    if (ny < -0.5 || (ny > 0.5 && u < W - 0.1 && z < FACE - 0.1 && z > REAR + 0.1)) return null;
    if (ny < 0.5) return { mat: felt, tone: fract(y / 0.04) < 0.5 ? 0.8 : 1 };
    if (edge < 0.05) return { mat: felt, tone: 1 };
    if (edge < 0.09 || (edge > 0.36 && edge < 0.4)) return { mat: cream, tone: 0.86 };
    if (edge < 0.36) {
      const along = RUG_X - u < RUG_Z - v ? z - MID : x;
      const [a, b] = [Math.abs(fract(along / 0.3) - 0.5) * 0.3, Math.abs(edge - 0.225)];
      return a + b < 0.055 ? { mat: brass, tone: 0.9 } : a + b < 0.1 ? { mat: navy, tone: 0.9 } : { mat: red, tone: 0.86 };
    }
    return { mat: navy, tone: 0.92 + 0.05 * noise(x * 20, 1, z * 20) };
  });
  for (const s of [-1, 1]) for (let z = -RUG_Z + 0.1; z < RUG_Z - 0.08; z += 0.15) for (let k = 0; k < 9; k++) scene.disc({ at: [s * (RUG_X + 0.008 + k * 0.012), -0.05 - 0.0008 * k * k, MID + z + 0.01 * Math.sin(z * 40 + k * 0.4)], faces: [s * 0.4, 0.8, 0.5], r: 0.017, mat: cream, tone: 0.95, light: "skin" });

  // ── the case ──
  const grain = (x: number, y: number) => 1 + 0.05 * noise(x * 2.2, y * 9, 2);
  const lacquer = (tone = 1) => (x: number, y: number, z: number, _nx: number, ny: number, nz: number) => (nz < -0.5 || ny < -0.5 ? null : { mat: wine, tone: tone * grain(x + z, y) * (ny > 0.6 ? 1.08 : 1) });
  const DOOR: Vec3 = [-1.16, 0.02, FACE - 0.06];
  const DOOR_W = 0.17;
  const room = together(box(DOOR[0], DOOR[1] + 0.12, DOOR[2], DOOR_W, 0.12, 0.34), tipped(cylinder(DOOR[0], DOOR[1] + 0.24, DOOR[2], DOOR_W, 0.34), [DOOR[0], DOOR[1] + 0.24, DOOR[2]], [1, 0, 0], Math.PI / 2));
  scene.add(without(box(0, 0.07, (REAR + FACE) / 2, W, 0.07, (FACE - REAR) / 2 + 0.04, 0.015), room), (x, y, z, nx, ny, nz) => (z < FACE - 0.06 && Math.abs(x - DOOR[0]) < DOOR_W + 0.004 ? { mat: harp, tone: 0.8 } : lacquer(0.8)(x, y, z, nx, ny, nz)));
  scene.add(without(box(0, 0.44, (REAR + FACE) / 2 - 0.03, W - 0.03, 0.32, (FACE - REAR) / 2 - 0.03), room), (x, y, z, nx, ny, nz) => (nz < -0.5 && z < REAR + 0.1 ? null : Math.abs(x - DOOR[0]) < DOOR_W + 0.004 && y < DOOR[1] + 0.48 && z < FACE - 0.08 ? { mat: harp, tone: 0.95 } : lacquer(0.86)(x, y, z, nx, ny, nz)));
  // Framed panels with a lyre between them, in gold.
  const gilt = new Drawing(0.0165);
  for (const [a, b] of [[-2.02, -1.5], [-0.82, -0.34], [0.34, 1.96]]) gilt.line([[a, 0.19], [b, 0.19], [b, 0.44], [a, 0.44], [a, 0.19]], { mat: brass, tone: 1.1 });
  for (const s of [-1, 1]) gilt.curve([[0, 0.19], [s * 0.12, 0.23], [s * 0.09, 0.33], [s * 0.16, 0.42], [s * 0.1, 0.46]], { mat: brass, tone: 1.15 }, 2);
  for (const x of [-0.045, 0, 0.045]) gilt.line([[x, 0.24], [x, 0.4]], { mat: brass, tone: 0.95 });
  gilt.line([[-0.13, 0.4], [0.13, 0.4]], { mat: brass, tone: 1.15 }, 2);
  gilt.curve([[0.5, 0.32], [0.7, 0.38], [0.92, 0.27], [1.15, 0.37], [1.38, 0.27], [1.6, 0.38], [1.8, 0.32]], { mat: brass, tone: 1.05 });
  gilt.put(scene, [0, 0, FACE - 0.054]);

  // The keyboard's bed, its two cheeks and its legs.
  scene.add(box(0, TOP - 0.13, 0.27, W, 0.045, 0.43, 0.015), lacquer(1.05));
  for (const s of [-1, 1]) {
    scene.add(box(s * (W - 0.17), TOP + 0.02, 0.27, 0.165, 0.105, 0.42, 0.04), lacquer(1.1));
    scene.add(lathe([s * (W - 0.18), 0, 0.5], [[0, 0.075], [0.05, 0.08], [0.09, 0.045], [0.2, 0.052], [0.42, 0.085], [0.56, 0.05], [0.6, 0.08], [0.68, 0.08]]), lacquer(1));
  }
  scene.add(box(0, TOP + 0.005, HIND - 0.035, W - 0.3, 0.045, 0.02), { mat: felt, tone: 1.3 });
  scene.add(box(0, TOP + 0.13, FACE - 0.02, W - 0.02, 0.15, 0.06, 0.01), lacquer(0.95));
  for (let x = -W + 0.12; x < W - 0.1; x += 0.0135) scene.disc({ at: [x, TOP + 0.225, FACE + 0.046], faces: [0, 0.3, 1], r: 0.011, mat: brass, tone: 1.1, light: "skin" });

  // The upper part is open in front: a golden harp with its strings, and a shelf for the choir.
  const inside = box(0, (SILL + HEAD) / 2, FACE - 0.3, W - 0.24, (HEAD - SILL) / 2, 0.42);
  scene.add(without(box(0, (TOP + LID) / 2, (REAR + FACE) / 2, W, (LID - TOP) / 2, (FACE - REAR) / 2, 0.02), inside), (x, y, z, nx, ny, nz) => {
    if (nz < -0.5 && z < REAR + 0.1) return null;
    if (Math.abs(x) < W - 0.23 && y > SILL - 0.01 && y < HEAD + 0.01 && z < FACE - 0.05) return nz > 0.5 ? { mat: harp, tone: 0.62 + 0.24 * ((y - SILL) / (HEAD - SILL)) } : ny > 0.5 ? { mat: felt, tone: 1.4 } : { mat: wine, tone: 0.7 };
    return lacquer()(x, y, z, nx, ny, nz);
  });
  for (let i = 0; i < 25; i++) for (let y = SILL + 0.02; y < HEAD - 0.01; y += 0.0145) scene.disc({ at: [-1.93 + i * 0.1575 + (y - SILL) * 0.06, y, FACE - 0.71], faces: [0, 0, 1], r: 0.0088, mat: harp, tone: 1.1, light: [1, 0.3, 0.9, 0.3] });
  for (let x = -W + 0.25; x < W - 0.24; x += 0.0135) for (const y of [SILL + 0.09, SILL + 0.045]) scene.disc({ at: [x, y, FACE - 0.03], faces: [0, 0.2, 1], r: 0.012, mat: harp, tone: 1.25, light: [1, 0.8, 0.3, 0.2] });
  scene.add(together(...Array.from({ length: 9 }, (_, i) => cylinder(-1.92 + i * 0.48, SILL + 0.05, FACE - 0.03, 0.02, 0.055))), brass);
  scene.add(box(0, LID + 0.03, (REAR + FACE) / 2 + 0.02, W + 0.1, 0.035, (FACE - REAR) / 2 + 0.07, 0.015), lacquer(1.12));
  scene.add(box(0, LID - 0.03, FACE + 0.02, W + 0.04, 0.03, 0.04, 0.01), lacquer(0.9));
  scene.lamp([0, HEAD - 0.12, FACE - 0.1], { reach: 1.6, power: 0.45, group: 0 });
  for (const s of [-1, 1]) scene.lamp([s * 1.25, HEAD - 0.12, FACE - 0.1], { reach: 1.3, power: 0.45, group: 0 });

  // ── the kitten on the keys ──
  const HOME: Vec3 = [keyAt(8), TOP, 0.4];
  const { rest, run } = kittenOf(kit, { coat: ginger, marks: white, pattern: "socks", eyes });
  const cat = running(scene, kit, run, HOME, { rest, yaw: 0.2, size: 0.92, from: [keyAt(0), TOP, 0.34], to: [keyAt(KEYS - 1), TOP, 0.5], speed: 1.9, strolls: 22, leap: 0.6, shadow });

  // ── the keys, each with a mouse of the choir ──
  const LIPS: Vec3 = [0, TOP + 0.16, 0.42];
  const PAIR = [".xxxxx", ".x...x", ".x...x", "xx..xx", "xx..xx"];
  const notes = [white, pink, eyes, white, pink].map((mat, k) => burstOf(scene, { speed: 0.72, gravity: -0.3, seconds: 1.9, whole: true }, pictures(k % 2 ? PAIR : NOTE, { x: mat }, [{ at: LIPS, way: [0.24 * Math.sin(k * 2.6), 1, 0.1], start: 0 }], 0.027)));
  const near = (x: number, o: object) => ({ reach: 0.3, of: [cat.who], at: [x, TOP, 0.42] as Vec3, ...o });
  const keys = Array.from({ length: KEYS }, (_, i) => {
    const x = keyAt(i);
    const key = scene.part({ pivot: [x, TOP, HIND - 0.5], axis: [1, 0, 0], near: near(x, { turn: 0.062, throws: { bursts: notes, by: [x, 0, 0] as Vec3 } }) });
    scene.add(box(x, TOP - 0.045, (HIND + FORE) / 2, KEY / 2 - 0.004, 0.045, (FORE - HIND) / 2, 0.012), (px, py, _z, _nx, ny) => (ny < -0.5 ? null : { mat: ivory, tone: Math.abs(px - x) > KEY / 2 - 0.022 ? 0.62 : ny > 0.5 ? 1 : py > TOP - 0.03 ? 1.02 : 0.84 }), { part: key });
    return key;
  });
  for (let i = 0; i < KEYS - 1; i++) {
    if (!SHARPS.includes(i % 7)) continue;
    const x = keyAt(i) + KEY / 2;
    const key = scene.part({ pivot: [x, TOP, HIND - 0.5], axis: [1, 0, 0], near: { reach: 0.17, turn: 0.05, at: [x, TOP + 0.06, 0.14] } });
    scene.add(box(x, TOP + 0.024, HIND + 0.205, 0.07, 0.05, 0.205, 0.018), (_x, _y, z, _nx, ny) => ({ mat: ebony, tone: ny > 0.5 && z > HIND + 0.36 ? 1.9 : 1 }), { part: key });
  }
  const coats = [grey, brown, cream, white, brown, grey, cream, brown, white, grey, cream, brown];
  const stuff = { white, pink, black };
  const choir = coats.map((coat, i) => {
    const x = keyAt(i);
    const part = scene.part({ pivot: [x, SILL, STAGE], axis: [0, 0, 1], swing: 0.05, beats: 10, start: (i % 2) * 3.14, near: near(x, { move: [0, 0.14, 0.02] as Vec3 }) });
    scene.put(mouseOf(stuff, coat, { small: true, tail: 0, scarf: i % 3 === 1 ? navy : red, ...(i % 5 === 2 && { cap: navy }) }), [x, SILL + 0.012, STAGE], { size: 1.24 + 0.08 * shadeOf(i, 4), part });
    // It sings.
    scene.disc({ at: [x, SILL + 0.273, STAGE + 0.166], faces: [0, 0, 1], r: 0.0155, mat: black, part, light: [1, 1, 0, 0] });
    return part;
  });

  // ── candles on two brass arms ──
  for (const s of [-1, 1]) {
    const [x, y, z] = [s * (W - 0.11), 1.42, FACE + 0.02];
    scene.add(melted(0.012, sphere(x, y, z, 0.04), pole([x, y, z], [x + s * 0.02, y - 0.05, z + 0.12], 0.018), pole([x + s * 0.02, y - 0.05, z + 0.12], [x + s * 0.03, y + 0.03, z + 0.2], 0.018)), brass);
    scene.add(together(cylinder(x + s * 0.03, y + 0.045, z + 0.2, 0.062, 0.012), cylinder(x + s * 0.03, y + 0.07, z + 0.2, 0.034, 0.02)), brass);
    scene.add(cylinder(x + s * 0.03, y + 0.16, z + 0.2, 0.026, 0.08), { mat: ivory, tone: 1.05 });
    scene.add(melted(0.02, sphere(x + s * 0.03, y + 0.275, z + 0.2, 0.026), cone(x + s * 0.03, y + 0.32, z + 0.2, 0.02, 0.003, 0.045)), flame, { shadow: false });
    scene.lamp([x + s * 0.03, y + 0.3, z + 0.24], { reach: 1.7, power: 0.85, group: 1, halo: 0.55 });
  }

  // ── on the lid: a conductor, a metronome, a marble mouse, roses ──
  const C: Vec3 = [0.02, LID + 0.065, FACE - 0.2];
  scene.add(cylinder(C[0], C[1] + 0.035, C[2], 0.15, 0.035, 0.01), (_x, _y, _z, _nx, ny) => ({ mat: ny > 0.5 ? red : wine, tone: 1.1 }));
  const conducts = scene.part({ pivot: [C[0], C[1] + 0.07, C[2]], axis: [0, 0, 1], swing: 0.09, beats: 8 });
  const tails = new Thing().with(mouseOf(stuff, grey, { small: true, scarf: white, tail: 1 })).add(ellipsoid(0, 0.1, -0.012, 0.079, 0.095, 0.066), (_x, _y, z) => (z > 0.045 ? null : { mat: ebony, tone: 1.2 }));
  scene.put(tails, [C[0], C[1] + 0.07, C[2]], { size: 1.24, part: conducts });
  const baton = scene.part({ pivot: [C[0] + 0.085, C[1] + 0.24, C[2] + 0.1], axis: [0, 0, 1], swing: 0.55, beats: 20 });
  scene.add(capsule([C[0] + 0.085, C[1] + 0.24, C[2] + 0.1], [C[0] + 0.16, C[1] + 0.31, C[2] + 0.13], 0.024), { mat: ebony, tone: 1.2 }, { part: baton });
  for (let k = 0; k < 17; k++) scene.disc({ at: [C[0] + 0.165 + k * 0.0072, C[1] + 0.32 + k * 0.0115, C[2] + 0.14], faces: [0, 0, 1], r: 0.0105, mat: white, tone: 1.1, part: baton, light: [1, 1, 0.5, 0.2] });

  const M: Vec3 = [-1.62, LID + 0.065, FACE - 0.32];
  scene.add(shape((x, y, z) => { const [a, h, b] = [Math.abs(x - M[0]), y - M[1], Math.abs(z - M[2])]; return Math.max(a + 0.26 * h - 0.2, b + 0.2 * h - 0.15, h - 0.5, -h) * 0.92; }, [M[0], M[1] + 0.25, M[2]], 0.36), (x, y, z, _nx, _ny, nz) => (nz > 0.6 && Math.abs(x - M[0]) < 0.125 - 0.2 * (y - M[1]) && y > M[1] + 0.06 && y < M[1] + 0.44 ? { mat: ebony, tone: 1.1 } : { mat: wood, tone: (y < M[1] + 0.05 ? 0.8 : 1) * (1 + 0.08 * noise(x * 4, y * 14, z * 4)) }));
  for (let k = 0; k < 7; k++) for (const s of k % 2 ? [-1, 0, 1] : [0]) scene.disc({ at: [M[0] + s * 0.026, M[1] + 0.13 + k * 0.042, M[2] + 0.135 - 0.2 * (0.13 + k * 0.042)], faces: [0, 0.2, 1], r: 0.0095, mat: ivory, light: [1, 0.8, 0.5, 0.3] });
  const ticks = scene.part({ pivot: [M[0], M[1] + 0.07, M[2] + 0.16], axis: [0, 0, 1], swing: 0.42, beats: 20 });
  for (let k = 0; k < 34; k++) scene.disc({ at: [M[0], M[1] + 0.07 + k * 0.0135, M[2] + 0.165], faces: [0, 0, 1], r: 0.0112, mat: brass, tone: 1.25, part: ticks, light: [1, 0.9, 0.5, 0.3] });
  scene.add(box(M[0], M[1] + 0.38, M[2] + 0.17, 0.045, 0.04, 0.016, 0.01), { mat: brass, tone: 1.2 }, { part: ticks, shadow: false });

  const B: Vec3 = [1.6, LID + 0.065, FACE - 0.34];
  const bust = scene.part({ pivot: [B[0], B[1] + 0.1, B[2]], axis: [1, 0, 0] });
  scene.add(together(cylinder(B[0], B[1] + 0.035, B[2], 0.17, 0.035, 0.012), cylinder(B[0], B[1] + 0.1, B[2], 0.08, 0.05)), marble);
  const stone = melted(0.03, ellipsoid(0, 0.09, 0, 0.17, 0.09, 0.1), ellipsoid(0, 0.18, 0, 0.07, 0.07, 0.065), ellipsoid(0, 0.31, 0.02, 0.105, 0.105, 0.1), ellipsoid(0, 0.285, 0.12, 0.046, 0.04, 0.06));
  const curls = together(...Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 1.25 - Math.PI * 0.125; return sphere(Math.cos(a) * 0.115, 0.335 + Math.sin(a) * 0.1, -0.01, 0.045); }), ...[-1, 1].flatMap((s) => [0.25, 0.19].map((y) => sphere(s * 0.115, y, -0.012, 0.04))));
  const head = new Thing().add(stone, marble).add(together(ellipsoid(-0.125, 0.42, -0.02, 0.066, 0.07, 0.026), ellipsoid(0.125, 0.42, -0.02, 0.066, 0.07, 0.026)), { mat: marble, tone: 0.94 }).add(curls, { mat: marble, tone: 1.08 });
  for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) head.disc({ at: [s * 0.045 + k * 0.012, 0.335 - 0.003 * k * k, 0.118], faces: [0, 0, 1], r: 0.0105, mat: shadow, tone: 0.9, light: [1, 0.6, 0, 0] });
  head.disc({ at: [0, 0.292, 0.182], faces: [0, 0.2, 1], r: 0.017, mat: shadow, tone: 1.2, light: [1, 0.6, 0, 0] });
  scene.put(head, [B[0], B[1] + 0.13, B[2]], { yaw: -0.12, part: bust });

  const V: Vec3 = [0.86, LID + 0.065, FACE - 0.36];
  const vase = scene.part({ pivot: V, axis: [0, 0, 1] });
  scene.add(lathe(V, [[0, 0.07], [0.04, 0.1], [0.12, 0.115], [0.2, 0.06], [0.26, 0.08]]), (_x, y) => ({ mat: fract((y - V[1]) / 0.09) < 0.3 ? white : navy, tone: 1.15 }), { part: vase });
  for (const [k, [a, b, h]] of ([[-0.13, 0.03, 0.4], [0.02, 0.07, 0.36], [0.15, 0, 0.42], [-0.05, -0.05, 0.52], [0.09, -0.06, 0.55]] as Vec3[]).entries()) {
    scene.add(pole([V[0], V[1] + 0.22, V[2]], [V[0] + a, V[1] + h - 0.04, V[2] + b], 0.013), leaf, { part: vase, shadow: false });
    scene.add(ellipsoid(V[0] + a * 0.7 + 0.03, V[1] + h - 0.12, V[2] + b + 0.03, 0.05, 0.02, 0.03), { mat: leaf, tone: 1.1 }, { part: vase });
    scene.add(melted(0.02, sphere(V[0] + a, V[1] + h, V[2] + b, 0.058), ellipsoid(V[0] + a, V[1] + h - 0.02, V[2] + b, 0.075, 0.04, 0.07)), (x, y, z) => ({ mat: k % 2 ? pink : red, tone: 0.86 + 0.3 * Math.sin(flat(x - V[0] - a, z - V[2] - b - 0.02) * 110 + (y - V[1] - h) * 60) }), { part: vase });
  }
  const petals = scene.burst({ at: [V[0], V[1] + 0.44, V[2] + 0.14], count: 34, mat: red, r: 0.021, speed: 0.55, gravity: 0.72, seconds: 3.2, spread: 0.9, wide: 0.16, way: [0, 0.5, 0.9] });

  // ── who lives in the piano ──
  const N: Vec3 = [DOOR[0], DOOR[1], FACE - 0.26];
  scene.put(mouseOf(stuff, brown, { small: true, cap: red, apron: true, tail: 0 }), N, { yaw: 0.1, size: 0.86 });
  scene.lamp([DOOR[0], DOOR[1] + 0.36, FACE - 0.14], { reach: 0.6, power: 0.6, group: 0 });
  const door = scene.part({ pivot: [DOOR[0] - DOOR_W, DOOR[1], FACE - 0.02], axis: [0, 1, 0] });
  scene.add(together(box(DOOR[0], DOOR[1] + 0.12, FACE - 0.02, DOOR_W, 0.12, 0.016), tipped(cylinder(DOOR[0], DOOR[1] + 0.24, FACE - 0.02, DOOR_W, 0.016), [DOOR[0], DOOR[1] + 0.24, FACE - 0.02], [1, 0, 0], Math.PI / 2)), (x) => ({ mat: leaf, tone: fract((x - DOOR[0] + 0.17) / 0.085) < 0.12 ? 0.7 : 1.1 }), { part: door, shadow: false });
  scene.add(sphere(DOOR[0] + 0.115, DOOR[1] + 0.17, FACE + 0.004, 0.022), brass, { part: door, shadow: false });

  // ── the pedals ──
  const pedals = scene.part({ pivot: [0, 0.1, FACE - 0.1], axis: [1, 0, 0] });
  scene.add(together(...[-0.2, 0, 0.2].map((x) => melted(0.02, box(x, 0.09, FACE + 0.12, 0.024, 0.012, 0.12, 0.008), ellipsoid(x, 0.09, FACE + 0.25, 0.052, 0.018, 0.062)))), { mat: brass, tone: 1.1 }, { part: pedals });

  // ── the stool, and somebody the music doesn't wake ──
  const S: Vec3 = [1.72, 0, 1.12];
  scene.add(melted(0.02, pole([S[0], 0.1, S[2]], [S[0], 0.3, S[2]], 0.045), ...[0, 1, 2].map((k) => pole([S[0], 0.16, S[2]], [S[0] + 0.2 * Math.cos(k * 2.094 + 0.5), 0.02, S[2] + 0.2 * Math.sin(k * 2.094 + 0.5)], 0.032))), lacquer(1));
  const seat = scene.part({ pivot: S });
  scene.add(cylinder(S[0], 0.33, S[2], 0.27, 0.035, 0.012), lacquer(1.05), { part: seat });
  scene.add(ellipsoid(S[0], 0.375, S[2], 0.262, 0.05, 0.262), (x, _y, z) => ({ mat: harp, tone: flat(fract(x / 0.13) - 0.5, fract(z / 0.13) - 0.5) < 0.12 ? 0.7 : 1.05 }), { part: seat });
  const sleeper = catOf(kit, { coat: grey, marks: white, pattern: "socks", pose: "loaf", asleep: true });
  scene.put(new Thing().with(sleeper.body).with(sleeper.head, sleeper.neck), [S[0] - 0.01, 0.4, S[2] + 0.02], { yaw: 0.5, size: 0.82, part: seat });

  // ── a mouse with a bass ──
  const D: Vec3 = [-1.98, 0, 1.12];
  const bass = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.18, 0, 0.15, 0.15, 0.055), ellipsoid(0, 0.38, 0, 0.11, 0.11, 0.05)), (x, y, z) => ({ mat: wood, tone: z > 0.03 && Math.abs(Math.abs(x) - 0.07) < 0.012 && Math.abs(y - 0.27) < 0.05 ? 0.4 : 1.25 }))
    .add(together(pole([0, 0.44, 0.04], [0, 0.8, 0.02], 0.02), sphere(0, 0.82, 0.02, 0.034), box(0, 0.12, 0.062, 0.03, 0.05, 0.01)), { mat: ebony, tone: 1.2 });
  for (const x of [-0.011, 0.011]) for (let y = 0.12; y < 0.78; y += 0.0145) bass.disc({ at: [x, y, 0.078 - 0.05 * Math.max(0, y - 0.3)], faces: [0, 0, 1], r: 0.0072, mat: white, tone: 1.1, light: [1, 0.9, 0.2, 0.2] });
  scene.put(leaning(bass, [0, 0, 1], 0.1), [D[0] + 0.15, 0.02, D[2] + 0.12], { yaw: 0.1 });
  scene.put(mouseOf(stuff, cream, { small: true, scarf: red, cap: red, tail: -1 }), [D[0] - 0.14, 0, D[2]], { yaw: 0.4, size: 1.6 });
  const bow = scene.part({ pivot: [D[0] + 0.12, 0.3, D[2] + 0.24], move: [0.07, 0.012, 0], beats: 14 });
  for (let k = 0; k < 30; k++) for (const h of [0, 1]) scene.disc({ at: [D[0] - 0.05 + k * 0.0135, 0.29 + h * 0.014 * Math.sin((k / 29) * Math.PI) + 0.012, D[2] + 0.25 + 0.001 * k], faces: [0, 0.1, 1], r: 0.0095, mat: h ? ebony : white, tone: h ? 1.5 : 1.1, part: bow, light: [1, 0.9, 0.2, 0.2] });
  const deep = burstOf(scene, { speed: 0.62, gravity: -0.16, seconds: 2.4, whole: true }, pictures(NOTE, { x: eyes }, [0, 1, 2].map((k) => ({ at: [D[0] + 0.02 * k, 0.8, D[2] + 0.1] as Vec3, way: [-0.45 + 0.4 * k, 1, 0.2] as Vec3, start: k * 0.45 })), 0.027));

  // ── what a touch does ──
  const [LOW, HIGH] = [[keyAt(0), TOP, 0.42], [keyAt(KEYS - 1), TOP, 0.42]] as [Vec3, Vec3];
  scene.spot("Send the kitten along the keys", { who: cat.who, at: [HOME[0], TOP + 0.24, HOME[2]] }, 0.34, act.send(cat.who, LOW, 2.4), act.send(cat.who, HIGH, 2.6, 2.4));
  const chord = [0, 2, 4, 7];
  scene.spot("Call up the whole choir", [[keyAt(0), SILL + 0.24, STAGE], [keyAt(KEYS - 1), SILL + 0.24, STAGE]], 0.2, ...chord.flatMap((i, k) => [act.go(keys[i], 1.5, { turn: 0.062, after: 0.05 * k }), act.burst(notes[k], 0.05 * k)]), ...choir.filter((_, i) => !chord.includes(i)).map((part, k) => act.hop(part, 0.4, 0.07, { after: 0.5 + 0.03 * k })));
  scene.spot("Light or put out the candles", [W - 0.08, 1.6, FACE + 0.22], 0.17, act.lamps(1));
  scene.spot("Swing the metronome", [M[0], M[1] + 0.26, M[2] + 0.1], 0.22, act.swing(ticks, 3, { turn: 0.5 }));
  scene.spot("Let the marble mouse nod", [B[0], B[1] + 0.36, B[2]], 0.24, act.bow(bust, 0.6, [0, -0.03, 0]), act.go(bust, 1.1, { turn: 0.32 }), act.go(bust, 0.9, { turn: 0.26, after: 1 }));
  scene.spot("Drop petals from the roses", [V[0], V[1] + 0.36, V[2]], 0.24, act.swing(vase, 1.2, { turn: 0.16 }), act.burst(petals, 0.1));
  scene.spot("Open or close the mouse's door", [DOOR[0], DOOR[1] + 0.22, FACE], 0.22, act.flip(door, 0.8, { turn: -1.9 }));
  scene.spot("Wave the conductor's baton", [C[0], C[1] + 0.26, C[2]], 0.22, act.hop(conducts, 0.5, 0.06), act.swing(baton, 2, { turn: 0.9, after: 0.3 }));
  scene.spot("Press the pedals", [0, 0.1, FACE + 0.22], 0.22, act.go(pedals, 0.7, { turn: 0.16 }));
  scene.spot("Spin the piano stool", [S[0], 0.44, S[2]], 0.3, act.spin(seat, 2.2, 2, { move: [0, 0.06, 0] }));
  scene.spot("Let the mouse play the bass", [D[0], 0.4, D[2]], 0.34, act.swing(bow, 2.4, { move: [0.12, 0.02, 0] }), act.burst(deep));
  return scene;
}
