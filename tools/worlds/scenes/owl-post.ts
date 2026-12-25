import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { critterOf, owlOf, whole, type CritterOptions, type OwlOptions, type Species } from "../critters";
import { watching } from "../animals";
import { burstOf, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { COLOURS, RIVER, river, shoal } from "../river";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, shape, sphere, step, tipped, together, uneven, unit, type Vec3 } from "../shapes";
import { picture } from "../street";

/** The hollow oak: its middle, where it is cut open, and its two rooms, each with its floor, its height and half its width. */
const OAK = { x: -0.5, z: -1.12, cut: -0.56, back: -1.36, rooms: [[0.22, 0.57, 0.76], [0.85, 0.54, 0.62]] } as const;
/** The hole under its crown in which the night owl sleeps. */
const HOLE = { x: -0.48, y: 1.6, r: 0.135 };
/** The deck from which the owls set off, the glass tube, and the hut at its other end. */
const DECK: Vec3 = [1.05, 0.98, -0.76];
const TUBE = { y: 0.5, z: -0.98, from: 0.3, to: 2.36, r: 0.075 };
const HUT = { x: 2.86, z: -1.02 };
/** An envelope, for the pigeonholes' letters, the sign and those that fly about. */
const LETTER = ["swwwwwwwwws", "wswwwwwwwsw", "wwswwwwwsww", "wwwswwwswww", "wwwwsrswwww", "wwwwwwwwwww", "wwwwwwwwwww"];

export function owlPost(): Scene {
  const scene = new Scene("owl-post", "Owl post office", { ...COLOURS, roof: "#8A4A66", metal: "#4468B4" });
  scene.about = "Owls sort and carry the forest's mail in a hollow oak, and a snail takes what is urgent.";
  scene.words = "owl post office mail letter parcel stamp oak tree hollow treehouse snail express mouse hedgehog badger tube capsule crane basket lantern forest river autumn fall canoe steamer geese bear";
  const kit = new Kit(scene, 1840);
  const O = OAK;
  const made = river(scene, kit, {
    hill: (x, z) => 0.06 * step(1.5, 0.7, flat((x - O.x) / 1.1, z - O.z)),
    mirrors: [[-0.5, 1.0, "orange"], [2.9, 0.55, "red"], [-2.9, 0.5, "gold"], [-4.8, 0.5, "orange"], [4.7, 0.55, "gold"]],
    trees: [[-4.5, -1.4, 1.55, 0.52, "gold", "orange"], [-5.25, -0.95, 1.1, 0.4, "red", "orange"], [-3.5, -1.8, 1.5, 0.44, "pine"], [2.0, -1.85, 1.55, 0.42, "pine"], [4.0, -1.55, 1.55, 0.5, "red", "orange"], [4.75, -1.75, 1.4, 0.44, "pine"], [5.2, -1.0, 1.2, 0.44, "gold", "orange"]],
    weed: [[-4.9, 0.36], [-3.2, 0.44], [-1.3, 0.3], [0.5, 0.46], [2.2, 0.3], [3.2, 0.42], [4.8, 0.34]],
    stones: [[-3.9, 0.14], [-2.2, 0.2], [-0.2, 0.13], [1.4, 0.18], [3.9, 0.15]],
  });
  const { ground, fur, cream, red, gold, orange, wood, dark, stone, white, brass, black, lit2 } = made;
  // What is inside the tree gets little of the daylight, so it shines a little by itself.
  const inside = kit.mat("planks inside", { surface: "wall", gain: 0.82, glow: 0.56, grain: 0.05 });
  const paper = kit.mat("paper", { surface: "snow", gain: 0.98, glow: 0.76, grain: 0.03 });
  const blue = kit.mat("post blue", { surface: "metal", gain: 1.06, glow: 0.5, grain: 0.04 });
  const board = kit.mat("board", { surface: "wood", gain: 1.3, glow: 0.46, grain: 0.05 });
  const glass = kit.mat("glass", { surface: "water", gain: 1.3, glow: 0.6, grain: 0.02, soft: true });
  const plum = kit.mat("tiles", { surface: "roof", gain: 1.04, glow: 0.24, grain: 0.06 });
  const post = { w: paper, s: stone, r: red };

  // ── the oak ──
  const girth = (y: number, a: number) => mix(1.04, 0.86, clamp((y - 0.3) / 1.2, 0, 1)) + 0.34 * Math.exp(-Math.max(0, y - 0.12) / 0.13) * (0.55 + 0.45 * Math.cos(a * 5 + 0.7)) + 0.16 * clamp((y - 1.35) / 0.3, 0, 1);
  const trunk = (x: number, y: number, z: number) => {
    const [u, v] = [x - O.x, (z - O.z) * 1.36];
    const a = Math.atan2(v, u);
    return (Math.abs(u) ** 3 + Math.abs(v) ** 3) ** (1 / 3) - girth(y, a) - 0.022 * Math.sin(a * 17 + 2.4 * noise(x * 2, y * 1.4, z * 2));
  };
  // Square below, with a round top.
  const window = (k: number, x: number, y: number) => { const [floor, high, w] = O.rooms[k]; const [u, up] = [Math.abs(x - O.x), y - floor]; return Math.max(u - w, -up, up - high + 0.13 * (Math.min(1.2, u / w)) ** 3); };
  const room = (x: number, y: number, z: number) => Math.min(Math.max(flat(x - HOLE.x, y - HOLE.y) - HOLE.r, O.cut - 0.3 - z), Math.max(Math.min(window(0, x, y), window(1, x, y)), O.back - z));
  const bark = (x: number, y: number, z: number): Paint => { const ridge = Math.sin(Math.atan2((z - O.z) * 1.36, x - O.x) * 17 + 2.4 * noise(x * 2, y * 1.4, z * 2)); return ridge < -0.35 ? { mat: dark, tone: 0.86 } : { mat: wood, tone: 0.76 + 0.1 * ridge + 0.1 * noise(x * 9, y * 3, z * 9) }; };
  scene.add(shape((x, y, z) => Math.max(trunk(x, y, z), z - O.cut, 0.04 - y, y - 1.72, -room(x, y, z)) * 0.72, [O.x, 0.85, O.z], 1.85), (x, y, z, _nx, up, ahead) => {
    if (room(x, y, z) < 0.03 && z < O.cut - 0.015) return up > 0.6 ? { mat: board, tone: fract(x / 0.11) < 0.13 ? 0.66 : 0.86 } : { mat: inside, tone: up < -0.4 ? 0.7 : fract(x / 0.12 + 0.2 * noise(1, y * 6, 1)) < 0.12 ? 0.74 : 0.98 };
    // Where it is cut open its rings show.
    if (ahead > 0.75 && z > O.cut - 0.03) return { mat: board, tone: fract(room(x, y, z) / 0.045) < 0.36 ? 0.76 : 0.98 };
    return bark(x, y, z);
  });
  // A frame of light wood around each opening.
  O.rooms.forEach(([floor, high, w], k) => scene.add(shape((x, y, z) => Math.max(Math.abs(window(k, x, y) - 0.012) - 0.021, Math.abs(z - O.cut) - 0.03) * 0.8, [O.x, floor + high / 2, O.cut], w + 0.2), (x, y) => ({ mat: board, tone: fract((x + y) / 0.19) < 0.1 ? 0.86 : 1.26 })));
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x - HOLE.x, y - HOLE.y) - HOLE.r - 0.008) - 0.022, Math.abs(z - O.cut) - 0.03), [HOLE.x, HOLE.y, O.cut], 0.2), { mat: board, tone: 1.2 });
  const limb = (list: [Vec3, Vec3, number, number][]) => scene.add(melted(0.05, ...list.map(([a, b, r, s]) => pole(a, b, r, s))), (x, y, z) => ({ mat: noise(x * 5, y * 12, z * 12) > 0.15 ? dark : wood, tone: 0.86 }));
  limb([[[-1.1, 1.3, -1.0], [-1.7, 0.98, -0.9], 0.15, 0.1], [[-1.7, 0.98, -0.9], [-2.45, 0.9, -0.8], 0.1, 0.066]]);
  limb([[[0.1, 1.26, -1.0], [0.62, 0.92, -0.9], 0.15, 0.1], [[0.62, 0.92, -0.9], [1.36, 0.87, -0.82], 0.1, 0.06]]);
  // Its crown, in gold and orange, with single leaves around it.
  const crown: [number, number, number, number, number][] = [[-1.42, 1.86, -1.24, 0.6, 0.36], [-0.72, 2.04, -1.24, 0.64, 0.38], [0.12, 2.02, -1.26, 0.62, 0.38], [0.92, 1.9, -1.2, 0.58, 0.34], [1.5, 1.74, -1.1, 0.42, 0.26], [-2.02, 1.72, -1.12, 0.44, 0.27], [-1.16, 1.78, -0.78, 0.4, 0.24], [0.34, 1.76, -0.78, 0.42, 0.24]];
  crown.forEach(([x, y, z, r, h], i) => scene.add(uneven(ellipsoid(x, y, z, r, h, 0.42), 0.075, 7.5, i + 1), (X, Y, Z) => { const n = noise(X * 5.5, Y * 5.5, Z * 5.5 + i); return { mat: n > 0.22 ? gold : n < -0.36 ? red : orange, tone: 0.9 + 0.22 * noise(X * 17, Y * 17, Z * 17) }; }));
  for (let k = 0; k < 420; k++) {
    const [x, y, z, r, h] = crown[k % crown.length];
    const [a, v] = [k * 2.4, 1 - 2 * fract(k * 0.618)];
    const out: Vec3 = [Math.cos(a) * Math.sqrt(1 - v * v), v, Math.sin(a) * Math.sqrt(1 - v * v)];
    if (out[2] < -0.3) continue;
    scene.disc({ at: [x + out[0] * (r + 0.03), y + out[1] * (h + 0.03), z + out[2] * 0.45], faces: [out[0], 0.5 + out[1] * 0.5, out[2] + 0.4], r: kit.between(0.026, 0.04), mat: [gold, orange, gold, red][k % 4], tone: 0.94 + 0.3 * kit.rnd() });
  }

  // ── the ground floor: letters are sorted, and the tube comes in ──
  const [low, mid] = O.rooms.map(([floor]) => floor);
  const holes = (x: number, y: number, across: number, rows: number) => {
    // A wall of pigeonholes, each with a letter or two in it.
    scene.add(box(x, y + rows * 0.04, O.back + 0.04, across * 0.045 + 0.02, rows * 0.04 + 0.016, 0.045, 0.004), { mat: board, tone: 0.98 });
    for (let i = 0; i < across; i++) for (let j = 0; j < rows; j++) {
      const at: Vec3 = [x + (i - (across - 1) / 2) * 0.09, y + (j + 0.5) * 0.08, O.back + 0.09];
      for (const dx of [-0.022, 0, 0.022]) for (const dy of [-0.014, 0.008]) scene.disc({ at: [at[0] + dx, at[1] + dy, at[2]], faces: [0, 0, 1], r: 0.0165, mat: dark, tone: 0.8 });
      const what = shadeOf(i + x * 10, j + y * 10);
      if (what > 0.3) for (const dx of [-0.018, 0, 0.018]) scene.disc({ at: [at[0] + dx, at[1] - 0.014, at[2] + 0.006], faces: [0, 0, 1], r: 0.0135, mat: what > 0.82 ? blue : what > 0.7 ? red : paper });
    }
  };
  holes(O.x - 0.1, low + 0.14, 11, 4);
  holes(O.x + 0.02, mid + 0.17, 8, 2);
  const clerk = (o: OwlOptions, at: Vec3, yaw: number, size: number) => watching(scene, owlOf(kit, o), at, { yaw, size, most: 2.4 });
  const helper = (kind: Species, at: Vec3, yaw: number, size: number, o: CritterOptions, more?: Thing) => scene.put(more ? whole(critterOf(kit, kind, o)).with(more) : whole(critterOf(kit, kind, o)), at, { yaw, size });
  const HEAP: Vec3 = [O.x - 0.4, low, -0.72];
  scene.add(uneven(ellipsoid(HEAP[0], low, HEAP[2], 0.27, 0.19, 0.14), 0.05, 13, 4), (x, y, z) => { const n = shadeOf(Math.floor(x / 0.06), Math.floor(y / 0.035 + z * 9)); return { mat: n > 0.86 ? blue : n > 0.74 ? red : paper, tone: n < 0.24 ? 0.76 : 1 }; });
  helper("hedgehog", [O.x + 0.08, low, -0.72], -0.4, 0.98, { fur: board, pale: cream, coat: blue, left: "up", right: "front" }, new Thing()
    .add(together(box(-0.13, 0.2, -0.05, 0.05, 0.034, 0.012, 0.003), box(0.1, 0.32, -0.12, 0.05, 0.034, 0.012, 0.003), box(0.155, 0.4, 0.05, 0.055, 0.038, 0.01, 0.003)), paper));
  const flurry = burstOf(scene, { speed: 0.82, gravity: 0.62, seconds: 2.8, whole: true }, pictures(["swwwwws", "wswwwsw", "wwsrsww", "wwwwwww", "wwwwwww"], post, Array.from({ length: 15 }, (_, k) => ({ at: [HEAP[0] + 0.12 * Math.cos(k * 2.4), HEAP[1] + 0.14, HEAP[2] + 0.18] as Vec3, way: unit([0.8 * Math.cos(k * 2.4), 1.1 + 0.4 * fract(k * 0.37), 0.45]), start: (k % 5) / 8 })), 0.0215));
  // The tube's mouth over a basket.
  scene.add(together(box(O.x + 0.5, low + 0.07, -0.78, 0.15, 0.07, 0.1, 0.02)), (x, y) => ({ mat: board, tone: fract(x / 0.04) < 0.4 !== fract(y / 0.04) < 0.4 ? 0.8 : 1.05 }));
  for (const [dx, m] of [[-0.05, paper], [0.03, blue], [0.08, red]] as const) scene.add(box(O.x + 0.5 + dx, low + 0.15, -0.77, 0.035, 0.03, 0.03, 0.004), m);

  // ── the middle floor: a mouse stamps, and an owl with a list keeps an eye on it ──
  const T: Vec3 = [O.x - 0.26, mid, -0.665];
  scene.put(new Thing()
    .add(box(0, 0.15, 0, 0.21, 0.016, 0.1, 0.004), { mat: board, tone: 1.08 })
    .add(together(...[-0.18, 0.18].map((x) => box(x, 0.07, 0, 0.018, 0.07, 0.08, 0.003))), { mat: board, tone: 0.8 })
    .add(box(0.0, 0.17, 0.01, 0.065, 0.007, 0.045, 0.002), paper)
    .add(box(0.145, 0.195, 0, 0.05, 0.03, 0.05, 0.003), (_x, y) => ({ mat: paper, tone: fract(y / 0.024) < 0.4 ? 0.74 : 1 })), T);
  helper("mouse", [T[0] - 0.1, mid, T[2] - 0.11], 0.25, 0.94, { fur: stone, pale: white, coat: blue, left: "front", right: "side", hat: ["cap", blue] });
  const STAMP: Vec3 = [T[0], mid + 0.29, T[2] + 0.02];
  const stamp = scene.part({ pivot: STAMP, move: [0, 0.008, 0], beats: 5 });
  scene.put(new Thing().add(cylinder(0, -0.04, 0, 0.05, 0.022, 0.005), { mat: red, tone: 0.95 }).add(cylinder(0, 0.012, 0, 0.0185, 0.035, 0.004), dark).add(sphere(0, 0.062, 0, 0.034), { mat: board, tone: 1.1 }), STAMP, { part: stamp });
  const ink = scene.burst({ at: [T[0], mid + 0.2, T[2] + 0.08], count: 26, mat: [red, blue], r: 0.017, speed: 0.6, gravity: 1.6, seconds: 0.9, spread: 1.2, wide: 0.05 });
  clerk({ feathers: fur, pale: cream, eyes: brass, hat: ["cap", blue] }, [O.x + 0.33, mid, -0.72], -0.3, 0.98);
  scene.put(new Thing().add(tipped(box(0, 0, 0, 0.05, 0.068, 0.008, 0.002), [0, 0, 0], [1, 0, 0], -0.35), (_x, y) => ({ mat: paper, tone: Math.abs(y) < 0.05 && fract(y / 0.026) < 0.4 ? 0.72 : 1.02 })), [O.x + 0.26, mid + 0.16, -0.6], { yaw: -0.3 });

  // ── the night owl sleeps in its hole, with a cap on ──
  const NIGHT: Vec3 = [HOLE.x, HOLE.y - 0.09, O.cut + 0.02];
  const [dozer, awake] = [owlOf(kit, { feathers: stone, pale: white, asleep: true }), owlOf(kit, { feathers: stone, pale: white, eyes: lit2 })];
  const cap = new Thing().add(melted(0.012, pole([0, 0.13, 0], [0.05, 0.25, 0], 0.074, 0.03), pole([0.05, 0.25, 0], [0.14, 0.2, 0.02], 0.03, 0.02)), (_x, y) => ({ mat: red, tone: fract(y / 0.05) < 0.5 ? 0.8 : 1.1 })).add(sphere(0.155, 0.185, 0.02, 0.026), paper);
  const dozing = scene.part({ pivot: NIGHT, axis: [0, 0, 1], swing: 0.03, beats: 2 });
  const starts = scene.part({ away: true, pivot: NIGHT, watch: { front: [0, 0, 1], most: 2.4 } });
  scene.put(new Thing().with(dozer.head).with(cap), NIGHT, { part: dozing, size: 1.02, yaw: 0.12 });
  scene.put(new Thing().with(awake.head).with(cap, [0, 0.07, 0]), NIGHT, { part: starts, size: 1.02 });
  scene.lamp([O.x, mid + 0.36, -0.58], { reach: 1.0, power: 0.9, group: 1 });
  scene.lamp([O.x, low + 0.42, -0.58], { reach: 1.1, power: 0.9, group: 1 });
  for (const [dx, y] of [[0.03, mid + 0.4], [0.26, low + 0.46], [-0.26, low + 0.46]] as const) scene.add(together(sphere(O.x + dx, y, -0.66, 0.032), pole([O.x + dx, y + 0.03, -0.66], [O.x + dx, y + 0.09, -0.66], 0.0125)), (_x, Y) => (Y < y + 0.03 ? lit2 : black), { shadow: false });

  // ── the decks on its two boughs, the lanterns, and the owls on them ──
  const deck = ([x, y, z]: Vec3, w: number) => {
    scene.add(box(x, y, z, w, 0.02, 0.17, 0.004), (X) => ({ mat: wood, tone: fract(X / 0.085) < 0.14 ? 0.7 : 1.06 }));
    scene.add(together(...[-1, 1].map((s) => pole([x + s * (w - 0.02), y, z + 0.15], [x + s * (w - 0.02), y + 0.17, z + 0.15], 0.0165)), pole([x - w, y + 0.16, z + 0.15], [x + w, y + 0.16, z + 0.15], 0.0145), pole([x - w * 0.7, y - 0.02, z], [x - w * 0.2, y - 0.2, z - 0.06], 0.02), pole([x + w * 0.7, y - 0.02, z], [x + w * 0.2, y - 0.18, z - 0.06], 0.02)), { mat: dark, tone: 1.4 });
  };
  const LEFT: Vec3 = [-2.22, 1.0, -0.76];
  deck(LEFT, 0.36);
  deck(DECK, 0.36);
  const bag = new Thing().add(box(0.07, 0.1, 0.085, 0.05, 0.045, 0.03, 0.012), { mat: blue, tone: 0.9 }).add(tipped(box(0, 0.19, 0.08, 0.016, 0.12, 0.022, 0.004), [0, 0.19, 0.08], [0, 0, 1], 0.6), { mat: dark, tone: 1.2 });
  const carrier = (o: OwlOptions) => { const owl = owlOf(kit, { hat: ["cap", blue], ...o }); return { ...owl, body: new Thing().with(owl.body).with(bag) }; };
  watching(scene, carrier({ feathers: white, pale: white }), [LEFT[0] - 0.06, LEFT[1] + 0.02, LEFT[2]], { yaw: 0.3, size: 1.0, most: 2.4 });
  for (let y = 0.28; y < LEFT[1]; y += 0.0135) for (const dx of [-0.05, 0.05]) scene.disc({ at: [LEFT[0] + 0.24 + dx, y, LEFT[2] + 0.18], faces: [0, 0, 1], r: 0.0095, mat: cream, tone: 0.78 });
  for (let y = 0.3; y < LEFT[1]; y += 0.095) scene.add(pole([LEFT[0] + 0.18, y, LEFT[2] + 0.185], [LEFT[0] + 0.3, y, LEFT[2] + 0.185], 0.015), { mat: wood, tone: 1.1 });
  // The one that sets off: it sits here, and flies as another one of itself.
  const PERCH: Vec3 = [DECK[0] - 0.12, DECK[1] + 0.02, DECK[2] + 0.01];
  const flier = carrier({ feathers: fur, pale: cream });
  const sits = scene.part({ pivot: PERCH });
  scene.put(whole(flier), PERCH, { yaw: 0.35, size: 1.0, part: sits });
  const AIR: Vec3 = [3.65, 1.7, -0.62];
  const beats = { away: true as const, pivot: AIR, axis: [1, 0, 0] as Vec3, beats: 20 };
  const [glides, near, far] = [scene.part({ away: true, pivot: AIR, move: [0, 0.014, 0], beats: 20 }), scene.part({ ...beats, swing: 0.6 }), scene.part({ ...beats, swing: -0.6 })];
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.16, 0.075, 0.075), ellipsoid(-0.19, 0.01, 0, 0.075, 0.018, 0.05)), (x, y) => (y < -0.02 ? { mat: cream, tone: fract(x / 0.04) < 0.35 ? 0.74 : 1 } : { mat: fur, tone: 1 }))
    .add(melted(0.015, ellipsoid(0.17, 0.05, 0.01, 0.085, 0.078, 0.078), sphere(0.13, 0.125, 0.03, 0.022), sphere(0.2, 0.125, 0.0, 0.022)), (x, y, z) => (z > 0.045 && flat(x - 0.19, y - 0.05) < 0.05 ? cream : fur))
    .add(ellipsoid(0.17, 0.12, 0.01, 0.075, 0.034, 0.066), blue)
    .add(pole([0.25, 0.04, 0.03], [0.285, 0.02, 0.035], 0.018, 0.008), brass)
    .disc({ at: [0.2, 0.06, 0.09], faces: [0.2, 0, 1], r: 0.021, mat: brass, light: [1, 1, 0, 0] })
    .disc({ at: [0.205, 0.06, 0.095], faces: [0.2, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] })
    .add(box(0.0, -0.21, 0.0, 0.1, 0.075, 0.08, 0.008), (x, y) => (Math.abs(x) < 0.014 || Math.abs(y + 0.21) < 0.014 ? red : { mat: board, tone: 1.12 }))
    .add(together(pole([-0.05, -0.05, 0], [-0.02, -0.14, 0], 0.0125), pole([0.05, -0.05, 0], [0.02, -0.14, 0], 0.0125)), { mat: brass, tone: 0.8 }), AIR, { part: glides });
  for (const [part, s] of [[near, 1], [far, -1]] as const) scene.put(new Thing().add(melted(0.02, ellipsoid(0.02, 0.03, s * 0.15, 0.085, 0.016, 0.12), ellipsoid(-0.02, 0.03, s * 0.29, 0.066, 0.014, 0.1)), (x, _y, z) => ({ mat: Math.abs(z) > 0.3 ? dark : fur, tone: fract(x / 0.045) < 0.3 ? 0.76 : 1.1 })), AIR, { part });
  // Lanterns hang from its crown.
  for (const [x, y, cord] of [[-1.72, 1.6, 0.16], [-1.36, 1.56, 0.06], [0.36, 1.56, 0.06], [0.66, 1.58, 0.18], [1.42, 1.56, 0.1]]) scene.put(kit.paperLantern(0.068, { lit: "lit", cord }), [x, y, -0.62]);
  for (const x of [-1.55, 0.6]) scene.lamp([x, 1.36, -0.55], { reach: 1.05, power: 0.86, halo: 0.34 });

  // The sign: an envelope that hangs from the left bough.
  const SIGN: Vec3 = [-1.7, 0.6, -0.7];
  const sways = scene.part({ pivot: [SIGN[0], 0.86, SIGN[2]], axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(new Thing().add(box(0, 0, 0, 0.17, 0.125, 0.018, 0.008), (x, y) => (Math.abs(x) > 0.15 || Math.abs(y) > 0.105 ? brass : { mat: blue, tone: 0.9 })).add(together(pole([-0.12, 0.12, 0], [-0.12, 0.27, 0], 0.0125), pole([0.12, 0.12, 0], [0.12, 0.27, 0], 0.0125)), black), SIGN, { part: sways });
  picture(scene, LETTER, [SIGN[0], SIGN[1], SIGN[2] + 0.024], post, { size: 0.0225, n: 2, part: sways });

  // ── the parcels: a basket that goes up into the leaves, and a mouse at the crank ──
  const LIFT: Vec3 = [1.56, ground(1.56, -0.78) + 0.09, -0.8];
  const basket = scene.part({ pivot: LIFT });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.17 - 0.12 * y, Math.abs(z) - 0.11, Math.abs(y) - 0.075), [0, 0, 0], 0.24), (x, y) => ({ mat: board, tone: fract(x / 0.045) < 0.45 !== fract(y / 0.045) < 0.45 ? 0.78 : 1.06 }))
    .add(together(box(-0.08, 0.125, 0, 0.066, 0.055, 0.06, 0.006)), (x) => (Math.abs(x + 0.08) < 0.012 ? red : { mat: paper, tone: 0.9 }))
    .add(together(box(0.07, 0.112, 0.01, 0.06, 0.042, 0.06, 0.006), box(0.06, 0.185, 0, 0.045, 0.032, 0.045, 0.005)), (_x, y) => ({ mat: y > 0.152 ? red : blue, tone: 1 })), LIFT, { part: basket });
  // Its rope is in two pieces: the one that goes up with it ends in the leaves.
  for (let y = 0.12; y < 1.36; y += 0.0135) scene.disc({ at: [LIFT[0], LIFT[1] + y, LIFT[2] - 0.06], faces: [0, 0, 1], r: 0.0098, mat: cream, tone: 0.9, moves: y < 0.86 ? DISC.part + basket : DISC.still, light: [1, 0.8, 0, 0] });
  const WINCH: Vec3 = [1.88, ground(1.88, -0.66) + 0.2, -0.66];
  const crank = scene.part({ pivot: WINCH, axis: [0, 0, 1] });
  scene.add(together(pole([WINCH[0] - 0.1, WINCH[1] - 0.22, WINCH[2] - 0.04], [WINCH[0], WINCH[1] + 0.03, WINCH[2] - 0.04], 0.021), pole([WINCH[0] + 0.1, WINCH[1] - 0.22, WINCH[2] - 0.04], [WINCH[0], WINCH[1] + 0.03, WINCH[2] - 0.04], 0.021)), { mat: wood, tone: 1.08 });
  scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.066, 0.04, 0.006), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: cream, tone: fract(flat(x, y) / 0.026) < 0.4 ? 0.7 : 0.92 })).add(together(pole([0, 0, 0.05], [0.09, 0.05, 0.05], 0.0165), pole([0.09, 0.05, 0.04], [0.09, 0.05, 0.1], 0.0165)), { mat: black, tone: 1.6 }), WINCH, { part: crank });
  helper("beaver", [WINCH[0] + 0.19, ground(2.07, -0.62), -0.62], -0.7, 0.84, { fur, pale: cream, coat: blue, left: "front", right: "front" });

  // ── the glass tube, and the hut where parcels are weighed ──
  for (let x = TUBE.from + 0.02; x < TUBE.to; x += 0.0135) for (const dy of [-TUBE.r, TUBE.r]) scene.disc({ at: [x, TUBE.y + dy, TUBE.z], faces: [0, 0.2, 1], r: 0.0105, mat: glass, tone: 1.2, light: [1, 0.7, 0, 0] });
  for (let k = 0; k < 46; k++) scene.disc({ at: [mix(TUBE.from, TUBE.to, k / 46), TUBE.y + 0.03, TUBE.z + 0.02], faces: [0, 0, 1], r: 0.0095, mat: paper, tone: 0.9, moves: DISC.glint, start: k / 46, light: [1, 0.7, 0, 0] });
  for (let i = 0; i < 6; i++) { const x = mix(TUBE.from + 0.1, TUBE.to - 0.05, i / 5); scene.add(tipped(cylinder(x, TUBE.y, TUBE.z, TUBE.r + 0.024, 0.02, 0.005), [x, TUBE.y, TUBE.z], [0, 0, 1], Math.PI / 2), { mat: brass, tone: 1 }); if (i > 1) scene.add(pole([x, 0.1, TUBE.z], [x, TUBE.y - TUBE.r, TUBE.z], 0.019), { mat: dark, tone: 1.3 }); }
  const SHOT: Vec3 = [(TUBE.from + TUBE.to) / 2, TUBE.y, TUBE.z + 0.03];
  const capsules = scene.part({ away: true, pivot: SHOT });
  scene.put(new Thing().add(capsule([-0.09, 0, 0], [0.09, 0, 0], 0.052), (x) => (Math.abs(x) < 0.035 ? paper : Math.abs(x) < 0.055 ? brass : red)), SHOT, { part: capsules });
  const arrives = scene.burst({ at: [O.x + 0.55, low + 0.16, -0.66], count: 22, mat: [paper, red, blue], r: 0.024, speed: 0.9, gravity: 2.6, seconds: 1.1, spread: 0.7, way: [-0.3, 1, 0.3] });
  const H: Vec3 = [HUT.x, ground(HUT.x, HUT.z) - 0.01, HUT.z];
  scene.put(kit.house({ w: 0.36, d: 0.46, h: 0.6, roof: 0.52, walls: "plaster", wallMat: paper, beamMat: dark, roofMat: plum, lit: 1, door: null, windows: [["right", -0.19, 0.38, 0.12, 0.1]], chimney: { x: -0.12, z: 0.2 } }), H, { yaw: -Math.PI / 2 });
  const FACE = HUT.z + 0.36;
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - HUT.x - 0.17) - 0.105, y - H[1] - 0.4 + 0.16 * (Math.abs(x - HUT.x - 0.17) / 0.105) ** 3, H[1] - y, Math.abs(z - FACE) - 0.03), [HUT.x + 0.17, H[1] + 0.2, FACE], 0.26), (x, y) => (flat(x - HUT.x - 0.17, y - H[1] - 0.27) < 0.042 ? lit2 : { mat: blue, tone: fract((x - HUT.x) / 0.06) < 0.2 ? 0.7 : 1 }));
  scene.lamp([HUT.x + 0.1, 0.52, FACE + 0.2], { reach: 0.9, power: 0.8, group: 1 });
  // A post horn in the gable.
  scene.put(new Thing()
    .add(tipped(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.07) - 0.018, Math.abs(y) - 0.018), [0, 0, 0], 0.1), [0, 0, 0], [1, 0, 0], Math.PI / 2), brass)
    .add(together(pole([-0.02, -0.07, 0.01], [0.15, -0.075, 0.01], 0.018, 0.045), pole([0, 0.07, 0.01], [-0.14, 0.085, 0.01], 0.0165)), brass), [HUT.x, H[1] + 0.78, FACE + 0.035]);
  helper("badger", [2.42, ground(2.42, -0.52), -0.52], 0.35, 0.96, { fur: stone, pale: white, coat: blue, left: "front", right: "front", hat: ["cap", blue] }, new Thing().add(box(0.0, 0.215, 0.15, 0.085, 0.06, 0.055, 0.006), (x, y) => (Math.abs(x) < 0.012 || Math.abs(y - 0.215) < 0.012 ? red : { mat: board, tone: 1.12 })));
  helper("rabbit", [3.34, ground(3.34, -0.5), -0.5], -0.6, 0.9, { fur: cream, pale: white, coat: gold, left: "front", right: "up" }, new Thing().add(box(-0.142, 0.4, 0.04, 0.062, 0.042, 0.01, 0.003), paper));
  for (const [x, y, z, s, m] of [[3.62, 0, -0.66, 0.11, board], [3.83, 0, -0.72, 0.085, paper], [3.65, 0.215, -0.68, 0.078, blue], [3.6, 0, -0.45, 0.066, red]] as const) scene.add(box(x, ground(x, z) + y + s, z, s, s, s * 0.9, 0.006), (X, Y) => (Math.abs(X - x) < 0.013 || Math.abs(Y - ground(x, z) - y - s) < 0.013 ? (m === red ? paper : red) : { mat: m, tone: 1.06 }));

  // ── the letter boxes by the path, each with a flag ──
  const flags = scene.part({ pivot: [-2.9, 0.4, -0.6] });
  [[-3.48, red], [-3.13, blue], [-2.78, gold], [-2.43, plum]].forEach(([x, mat], i) => {
    const z = -0.6 + 0.06 * (i % 2);
    const y = ground(x, z) + 0.2 + 0.05 * (i % 2);
    scene.add(pole([x, ground(x, z) - 0.02, z], [x, y, z], 0.024), { mat: wood, tone: 1 });
    scene.add(shape((X, Y, Z) => Math.max(Math.abs(X - x) - 0.115, Math.abs(Z - z) - 0.09, y - Y, Y - y - 0.2 + 0.13 * (Math.abs(X - x) / 0.115) ** 3) * 0.85, [x, y + 0.1, z], 0.2), { mat, tone: 1.04 });
    for (const dx of [-0.045, -0.03, -0.015, 0, 0.015, 0.03, 0.045]) scene.disc({ at: [x + dx, y + 0.112, z + 0.096], faces: [0, 0, 1], r: 0.0115, mat: black, light: [1, 0.8, 0, 0] });
    if (i % 2) for (const dx of [-0.026, -0.009, 0.009, 0.026]) for (const dy of [0, 0.016]) scene.disc({ at: [x + dx, y + 0.12 + dy, z + 0.102], faces: [0, 0, 1], r: 0.0125, mat: paper });
    const F: Vec3 = [x + 0.132, y + 0.06, z + 0.03];
    for (let k = 0; k < 10; k++) scene.disc({ at: [F[0], F[1] + k * 0.0135, F[2]], faces: [0.2, 0, 1], r: 0.0105, mat: black, tone: 1.6, moves: DISC.part + flags, light: [1, 0.8, 0, 0] });
    for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) scene.disc({ at: [F[0] + 0.012 + k * 0.0135, F[1] + 0.122 - j * 0.0135, F[2] + 0.002], faces: [0.2, 0, 1], r: 0.0108, mat: mat === red ? gold : red, moves: DISC.part + flags, light: [1, 0.8, 0, 0] });
  });

  // ── the express: a snail with a mouse in the saddle, which comes to the pointer in its own time ──
  const PATH = -0.42;
  const E: Vec3 = [0.92, ground(0.92, PATH), PATH];
  const who = scene.follower({ home: E, front: [1, 0, 0], from: [-3.4, E[1], PATH], to: [3.4, E[1], PATH], speed: 0.42, strolls: 45 });
  const crawls = scene.part({ pivot: E, axis: [0, 0, 1], swing: 0.02, beats: 0, with: { who, pace: 9 } });
  const express = new Thing();
  for (let a = 0.6; a < 13; a += 0.013 / (0.0092 * a + 0.004)) express.disc({ at: [-0.05 + Math.cos(a) * 0.0092 * a, 0.18 + Math.sin(a) * 0.0092 * a, 0.08], faces: [0, 0, 1], r: 0.0105, mat: red, tone: 0.72, light: [1, 0.7, 0, 0] });
  scene.put(express
    .add(melted(0.03, capsule([-0.2, 0.03, 0], [0.16, 0.036, 0], 0.036), capsule([0.16, 0.05, 0], [0.235, 0.16, 0], 0.034)), { mat: cream, tone: 0.92 })
    .add(together(...[-1, 1].map((s) => pole([0.235, 0.17, s * 0.016], [0.275, 0.26, s * 0.03], 0.0125))), { mat: cream, tone: 0.86 })
    .add(together(...[-1, 1].map((s) => sphere(0.278, 0.268, s * 0.032, 0.018))), black)
    .add(tipped(cylinder(-0.05, 0.18, 0, 0.14, 0.075, 0.05), [-0.05, 0.18, 0], [1, 0, 0], Math.PI / 2), { mat: orange, tone: 1.04 })
    .add(box(-0.05, 0.325, 0, 0.055, 0.016, 0.05, 0.008), red)
    .with(whole(critterOf(kit, "mouse", { fur: stone, pale: white, coat: blue, sits: true, left: "front", right: "up", hat: ["cap", blue] })), [-0.05, 0.335, 0], 0.9, 0.62)
    .add(pole([-0.11, 0.5, -0.05], [-0.13, 0.72, -0.06], 0.0125), black)
    .add(shape((x, y, z) => Math.max(Math.abs(z + 0.06) - 0.0165, Math.abs(y - 0.67) - 0.05, Math.abs(x + 0.22) - 0.09), [-0.22, 0.67, -0.06], 0.12), red), E, { part: crawls, size: 1.24 });

  kit.tufts(130, [5.7, 0.72], ground, (x, z) => z < -0.5 && z > -0.62 && Math.abs(x - O.x) > 1.4 && Math.abs(x - 2.6) > 1.1 && Math.abs(x + 3.05) > 0.6, { mat: "grass", flowers: [red], often: 0 });

  // Under water four perch are on their way.
  shoal(scene, { through: [[-2.2, -0.5], [-0.6, -0.34], [1.0, -0.5], [2.7, -0.32], [3.1, -0.54], [1.4, -0.36], [-0.4, -0.54], [-2.0, -0.32]], fish: [0.36, 0.3, 0.33, 0.27].map((long) => new Thing().with(kit.fish(long, gold, red, { stripes: dark }), [0, 0, 0], Math.PI / 2)), gap: 0.4, speed: 1.3, laps: 1 });
  scene.put(kit.bubbles(10, 0.036), [-3.2, RIVER.bed + 0.05, 1.24]);
  scene.put(kit.bubbles(8, 0.03), [0.54, RIVER.bed + 0.05, 1.24]);

  // ── what a touch does ──
  scene.spot("Let the express snail leap", { who, at: [E[0], E[1] + 0.25, E[2]] }, 0.32, act.hop({ who }, 0.9, 0.26));
  scene.spot("Wake the night owl", [HOLE.x, HOLE.y, O.cut], 0.2, act.go(dozing, 4.6, { move: [0, -60, 0] }), act.go(starts, 4.2, { move: [0, 0.05, 0], after: 0.12 }), act.hop(starts, 0.5, 0.07, { after: 0.14 }));
  scene.spot("Let the mouse stamp a letter", [T[0], mid + 0.2, T[2]], 0.24, ...[0, 0.55, 1.1].flatMap((after) => [act.bow(stamp, 0.4, [0, -0.062, 0], after), act.burst(ink, after + 0.18)]));
  scene.spot("Throw the letters in the air", [HEAP[0], HEAP[1] + 0.12, HEAP[2]], 0.3, act.burst(flurry));
  scene.spot("Raise or lower the mailbox flags", [[-3.5, 0.42, -0.58], [-2.35, 0.42, -0.58]], 0.2, act.flip(flags, 0.5, { move: [0, 0.1, 0] }));
  scene.spot("Send an owl off with mail", [PERCH[0], PERCH[1] + 0.2, PERCH[2]], 0.28, act.go(sits, 7.5, { move: [0, 60, 0] }), ...[glides, near, far].map((p) => act.pass(p, 3.4, [2.72, 0.5, 0], 0.1)));
  scene.spot("Wind the parcels up the oak", [LIFT[0], LIFT[1] + 0.12, LIFT[2]], 0.3, act.go(basket, 6.4, { move: [0, 0.86, 0] }), act.spin(crank, 2.4, -4), act.spin(crank, 2.4, 4, { after: 4.0 }));
  scene.spot("Shoot a capsule through the tube", [[TUBE.from + 0.4, TUBE.y, TUBE.z], [TUBE.to, TUBE.y, TUBE.z]], 0.15, act.pass(capsules, 1.1, [-(TUBE.to - TUBE.from) / 2 + 0.06, 0, 0]), act.burst(arrives, 1.05));
  scene.spot("Switch the lanterns in the oak", [[-1.75, 1.4, -0.62], [1.45, 1.4, -0.62]], 0.18, act.lamps(0));
  made.calls([], []);
  return scene;
}
