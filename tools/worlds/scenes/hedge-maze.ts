import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, flag, lathe, person, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";
import { butterflyOf, flies } from "../wings";

const DEG = Math.PI / 180;
/** Half the garden's width and depth, how deep it is cut, and how high the hedges are and half as thick. */
const [W, D, DEEP, HIGH, THICK] = [2.15, 1.95, 0.58, 0.29, 0.085];
/** How far out the three rings of hedge are, and where the middles of the two paths between them. */
const [INNER, MIDDLE, OUTER] = [0.56, 1.07, 1.58];
const [NEAR, FAR] = [0.815, 1.325];
/** A place in the maze by its angle (0 is right, 90 the front) and how far out it is. */
const at = (angle: number, out: number, y = 0): Vec3 => [Math.cos(angle * DEG) * out, y, Math.sin(angle * DEG) * out];
/** Where a point of a thing lands that is put at `base`, turned by `yaw`. */
const from = (base: Vec3, yaw: number, [x, y, z]: Vec3, size = 1): Vec3 => [base[0] + size * (x * Math.cos(yaw) + z * Math.sin(yaw)), base[1] + size * y, base[2] + size * (z * Math.cos(yaw) - x * Math.sin(yaw))];

export function hedgeMaze(): Scene {
  const scene = new Scene("hedge-maze", "Hedge maze", { rock: "#9C92B4", grass: "#63B84A", wall: "#F6E3C0", roof: "#D9694A", wood: "#8A5A3A", water: "#62B8E8", light: "#FFD25A", pine: "#2F8455", cloth: "#E5434F", bloom: "#F9AFC0", metal: "#B7BFD2", snow: "#FFFFFF" });
  scene.about = "Anyone can find the way into this maze. The minotaur in the middle has the kettle on and hopes for company.";
  scene.words = "labyrinth minotaur topiary garden hedges lost map skeleton stilts periscope mole elephant swan rabbit roses fountain wool thread puzzle estate";
  scene.view = { yaw: 0.3, pitch: 0.74, distance: 17, target: [0, 0.1, 0] };
  scene.headroom = 0.12;
  scene.light = "dusk";
  scene.key = [-0.55, 0.7, 0.45];
  scene.lampColour = "#FFDC9A";
  scene.sky = skyLike("pack-lilac-dawn", { loop: 40, stops: ["#3A2A6B", "#7A57B8", "#D58FC4", "#FFC2A3", "#FFE9D0"] });
  const kit = new Kit(scene, 902);
  const [leafy, dense, lawn, gravel, soil, rock, white, red, pink, gold, blue, wood, black, skin, cream, clay, stone, metal, hide, tan] = [
    kit.mat("leaf", { gain: 1.12, glow: 0.12 }), kit.mat("box hedge", { surface: "pine", gain: 1.3, glow: 0.14, grain: 0.24 }), kit.mat("lawn", { surface: "grass", gain: 0.95, glow: 0.14, grain: 0.2 }), kit.mat("gravel", { surface: "wall", gain: 1.08, glow: 0.12, grain: 0.14 }), kit.mat("soil", { glow: 0.16 }), kit.mat("rock", { glow: 0.16 }),
    kit.mat("white", { glow: 0.58 }), kit.mat("cloth", { glow: 0.42 }), kit.mat("rose", { surface: "bloom", gain: 1.1, glow: 0.55 }), kit.mat("gold", { surface: "light", gain: 0.86, glow: 0.5 }), kit.mat("blue", { surface: "water", gain: 0.95, glow: 0.4 }), kit.mat("wood", { glow: 0.28 }), kit.mat("black"), kit.mat("skin", { surface: "bloom", gain: 1.0, glow: 0.5 }), kit.mat("wall", { glow: 0.4 }),
    kit.mat("roof", { glow: 0.3 }), kit.mat("stone", { gain: 1.2, glow: 0.42 }), kit.mat("metal", { glow: 0.34 }), kit.mat("hide", { surface: "wood", gain: 1.12, glow: 0.36 }), kit.mat("muzzle", { surface: "wall", gain: 0.9, glow: 0.4 }),
  ];
  const [lit, glow, splash, foam, leaf] = [kit.mat("lit"), kit.mat("lit2"), kit.mat("splash", { glow: 0.5 }), kit.mat("foam", { glow: 0.6 }), kit.mat("clippings", { surface: "grass", gain: 1.2, glow: 0.5 })];
  const clipped = (mat: number) => (x: number, y: number, z: number, _nx: number, ny: number): Paint => ({ mat, tone: 0.86 + 0.2 * noise(x * 15, y * 15, z * 15) + 0.16 * clamp(ny, 0, 1) });

  // ── the garden, with a tunnel that a mole is digging under it ──
  const DUG: Vec3 = [-0.45, -0.3, D - 0.06];
  // Its floor is lit by the mole's lamp, so no snow lies there.
  const trodden = kit.mat("trodden", { surface: "light", gain: 0.2, glow: 0.3, grain: 0.16 });
  const burrow = shape((x, y, z) => Math.hypot(x - clamp(x, -1.75, 0.85), y - DUG[1], Math.max(0, D - 0.13 - z)) - 0.15, DUG, 1.5);
  scene.add(together(without(box(0, -DEEP / 2, 0, W, DEEP / 2, D, 0.02), burrow), box(0, -0.045, 0, W + 0.03, 0.045, D + 0.035, 0.02)), (x, y, z, _nx, ny) => {
    if (y > -0.05 && ny > 0.4) {
      if (flat(x, z) < OUTER || (Math.abs(x) < 0.19 && z > 0)) return { mat: gravel, tone: 0.94 + 0.12 * noise(x * 20, 1, z * 20) };
      return { mat: lawn, tone: fract((x - z + 9) / 0.4) < 0.5 ? 0.9 : 1.08 };
    }
    if (y > -0.1 - 0.03 * noise(x * 5, 1, z * 5)) return { mat: lawn, tone: 0.9 };
    if (burrow.dist(x, y, z) < 0.03) return ny > 0.35 ? { mat: trodden, tone: z > D - 0.05 ? 1.1 : 0.8 } : { mat: soil, tone: z > D - 0.04 ? 1.15 : 0.62 };
    return y > -0.42 + 0.06 * noise(x * 2, 4, z * 2) ? { mat: soil, tone: 0.95 + 0.25 * noise(x * 6, y * 9, z * 6) } : { mat: rock, tone: 0.9 + 0.2 * Math.sin(y * 34 + 2 * noise(x * 2, y, z * 2)) };
  });
  for (const [x, y, r] of [[-1.98, -0.2, 0.034], [1.14, -0.3, 0.044], [1.36, -0.2, 0.03], [1.62, -0.33, 0.05], [1.93, -0.22, 0.036]]) scene.add(uneven(sphere(x, y, D + 0.005, r), 0.02, 20, x), { mat: rock, tone: 1.15 });

  // ── the hedges: three rings, a wall in each path, and an arch to walk in under ──
  const clippedTo = (a: number, b: number, c: number) => Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 0.03;
  const up = (y: number) => Math.abs(y - HIGH / 2 + 0.03) - HIGH / 2;
  const ring = (r: number, gap: number): Shape => shape((x, y, z) => {
    const turn = Math.atan2(z, x) - gap * DEG;
    return clippedTo(Math.abs(flat(x, z) - r) - THICK + 0.03, up(y), 0.2 - Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) * r) * 0.92;
  }, [0, HIGH / 2, 0], r + THICK + 0.1);
  const wall = (angle: number, a: number, b: number): Shape => {
    const [c, s] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
    return shape((x, y, z) => clippedTo(Math.abs(z * c - x * s) - THICK + 0.03, up(y), Math.max(a - x * c - z * s, x * c + z * s - b)) * 0.92, at(angle, (a + b) / 2, HIGH / 2), 0.5);
  };
  const [middle, inner] = [scene.part({ pivot: [0, 0, 0], axis: [0, 1, 0] }), scene.part({ pivot: [0, 0, 0], axis: [0, 1, 0] })];
  const arch = shape((x, y, z) => Math.max(-0.05 - y, flat(Math.max(0, Math.abs(flat(x, Math.max(0, y - 0.32)) - 0.25) - 0.03), Math.max(0, Math.abs(z - OUTER) - 0.03)) - 0.045), [0, 0.35, OUTER], 0.5);
  const still = together(ring(OUTER, 90), wall(122, MIDDLE + THICK, OUTER), arch);
  scene.add(uneven(still, 0.012, 24, 3), clipped(leafy));
  scene.add(uneven(ring(MIDDLE, 250), 0.012, 24, 5), clipped(dense), { part: middle });
  scene.add(uneven(together(ring(INNER, 20), wall(315, INNER, MIDDLE - THICK - 0.02)), 0.012, 24, 7), clipped(leafy), { part: inner });

  // ── roses that wait inside the hedge ──
  const roses = scene.part({ pivot: [0, 0, 0], near: { reach: 0.5, at: at(62, OUTER, HIGH), move: [0.006, 0.034, 0.025], stays: 1 } });
  const OPEN: Vec3 = [0.012, 0.075, 0.055];
  for (let i = 0, found = 0; i < 12000 && found < 320; i += 1) {
    const [a, top] = [kit.rnd() * 360, kit.rnd() < 0.5];
    const side = Math.sin(a * DEG) > 0 ? 1 : -1;
    const p = top ? at(a, OUTER + kit.between(-0.07, 0.07), HIGH) : at(a, OUTER + side * (THICK + 0.022), kit.between(0.09, HIGH - 0.04));
    const start: Vec3 = [p[0] - OPEN[0], p[1] - OPEN[1], p[2] - OPEN[2]];
    if (still.dist(...start) > -0.026 || Math.abs(still.dist(...p)) > 0.045) continue;
    found += 1;
    const n = at(a, side);
    scene.disc({ at: start, faces: top ? [0.1, 1, 0.3] : [n[0], 0.4, n[2]], r: kit.between(0.034, 0.05), mat: [red, red, pink, white][Math.floor(kit.rnd() * 4)], part: roses, tone: kit.between(0.78, 1), light: [0.7, 0.8, 0.2, 0] });
  }

  // ── lanterns ──
  const lantern = (p: Vec3, power: number) => {
    scene.add(pole([p[0], p[1] - 0.1, p[2]], [p[0], p[1] + 0.05, p[2]], 0.013), wood);
    scene.add(sphere(p[0], p[1] + 0.09, p[2], 0.048), lit, { shadow: false });
    scene.lamp([p[0], p[1] + 0.14, p[2]], { reach: 1.15, power, group: 0 });
  };
  for (const a of [8, 168, 222, 318]) lantern(at(a, OUTER, HIGH), 1.15);
  lantern([0, 0.66, OUTER], 1.25);

  // ── the middle: a table for two ──
  const [M, TABLE, FACING]: [Vec3, Vec3, number] = [[-0.09, 0, -0.17], [0.03, 0, 0.13], 0.36];
  const hold = (p: Vec3) => from(M, FACING, p, 1.12);
  scene.put(new Thing()
    .add(together(capsule([-0.06, 0.03, 0], [-0.055, 0.2, 0], 0.042), capsule([0.06, 0.03, 0], [0.055, 0.2, 0], 0.042)), hide)
    .add(melted(0.04, ellipsoid(0, 0.3, 0, 0.125, 0.13, 0.09), capsule([-0.1, 0.38, 0], [-0.18, 0.27, 0.07], 0.038), capsule([0.1, 0.38, 0], [0.18, 0.33, 0.1], 0.038)), (x, y, z) => (Math.abs(x) < 0.115 && y < 0.4 && y > 0.2 ? { mat: Math.abs(x) < 0.02 && z > 0 ? gold : red, tone: 1 } : hide))
    .add(melted(0.03, ellipsoid(0, 0.51, 0.01, 0.095, 0.092, 0.085), ellipsoid(0, 0.47, 0.095, 0.064, 0.052, 0.05)), (_x, y, z) => (z > 0.085 && y < 0.51 ? tan : hide))
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.075, 0.565, 0], [s * 0.16, 0.585, 0.01], 0.026), capsule([s * 0.16, 0.585, 0.01], [s * 0.2, 0.68, 0.02], 0.017)])), white)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.12, 0.51, 0, 0.05, 0.022, 0.028))), hide)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.045, 0.535, 0.082, 0.015))), black, { shadow: false })
    .add(shape((x, y, z) => flat(flat(x, y - 0.44) - 0.024, z - 0.145) - 0.009, [0, 0.44, 0.145], 0.05), gold, { shadow: false }), M, { yaw: FACING, size: 1.12 });
  scene.add(together(cylinder(TABLE[0], 0.2, TABLE[2], 0.19, 0.014, 0.008), shape((x, y, z) => Math.max(flat(x - TABLE[0], z - TABLE[2]) - 0.17 - 0.018 * Math.cos(Math.atan2(z - TABLE[2], x - TABLE[0]) * 9), Math.abs(y - 0.15) - 0.05), [TABLE[0], 0.15, TABLE[2]], 0.24)), (_x, y) => ({ mat: white, tone: y > 0.205 ? 1.05 : 0.86 }));
  const CUP: Vec3 = [TABLE[0] + 0.02, 0.215, TABLE[2] - 0.1];
  scene.add(together(...[[CUP[0], CUP[2]], [TABLE[0] + 0.06, TABLE[2] + 0.12]].map(([x, z]) => cone(x, 0.24, z, 0.022, 0.036, 0.024))), blue);
  scene.add(together(cylinder(TABLE[0] - 0.09, 0.24, TABLE[2] + 0.03, 0.055, 0.03, 0.01), sphere(TABLE[0] - 0.09, 0.28, TABLE[2] + 0.03, 0.018)), (_x, y) => (y > 0.262 ? red : pink));
  const HAND = hold([0.19, 0.35, 0.12]);
  const pot = scene.part({ pivot: HAND, axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(melted(0.015, sphere(0, 0, 0, 0.062), sphere(0, 0.06, 0, 0.018), capsule([-0.05, -0.01, 0], [-0.105, 0.045, 0], 0.014)), blue)
    .add(shape((x, y, z) => flat(flat(x - 0.07, y) - 0.032, z) - 0.011, [0.07, 0, 0], 0.05), blue), HAND, { yaw: 0.1, part: pot });
  const tea = scene.burst({ at: [CUP[0], 0.5, CUP[2]], count: 80, mat: clay, r: 0.02, speed: 0.05, gravity: 0.9, seconds: 1.6, spread: 0.1, wide: 0.006, way: [0, -1, 0] });
  const steam = kit.mat("tea steam", { surface: "snow", gain: 1, glow: 0.9, soft: true });
  const puff = burstOf(scene, { speed: 0.1, gravity: -0.12, seconds: 3 }, Array.from({ length: 26 }, () => ({ at: [CUP[0] + kit.between(-0.03, 0.03), 0.28, CUP[2] + kit.between(-0.03, 0.03)] as Vec3, faces: [kit.between(-0.3, 0.3), 1, 0.2] as Vec3, r: kit.between(0.018, 0.032), mat: steam, start: kit.rnd() })));
  scene.lamp([TABLE[0], 0.42, TABLE[2] + 0.05], { reach: 0.8, power: 1.05, group: 0 });
  scene.put(flag(kit, 0.98, [red, gold], { w: 0.28, tall: 0.17 }), [-0.3, 0, -0.32]);

  // ── the way in, in red wool ──
  const BALL: Vec3 = [0.34, 0.085, OUTER + 0.2];
  const ball = scene.part({ pivot: BALL, axis: [0.3, 0, -1] });
  scene.add(sphere(...BALL, 0.085), (x, y, z) => ({ mat: red, tone: fract((x * 0.8 + y * 0.9 - z * 0.4) / 0.045) < 0.3 ? 0.72 : 1.1 }), { part: ball });
  const way: Vec3[] = [];
  for (let z = OUTER + 0.2; z > FAR; z -= 0.045) way.push([0.05 * Math.sin(z * 9), 0.03, z]);
  for (let a = 90; a > -110; a -= 1.95) way.push(at(a, FAR + 0.035 * Math.sin(a / 9), 0.03));
  for (let r = FAR; r > NEAR; r -= 0.045) way.push(at(-110, r, 0.03));
  for (let a = 250; a > 20; a -= 3.2) way.push(at(a, NEAR + 0.03 * Math.sin(a / 11), 0.03));
  for (let r = NEAR; r > 0.36; r -= 0.045) way.push(at(20, r, 0.03));
  const thread = burstOf(scene, { speed: 0, gravity: 0, seconds: 9.8 }, way.map((p, i) => ({ at: p, faces: [0, 1, 0.3] as Vec3, r: 0.031, mat: red, tone: 0.76, start: i / way.length, light: [0.7, 0.8, 0, 0] as [number, number, number, number] })));
  const CAT: Vec3 = [0.62, 0, OUTER + 0.16];
  const cat = scene.part({ pivot: [CAT[0], 0, CAT[2]], axis: [0, 0, 1] });
  scene.put(kit.cat(kit.mat("ginger", { glow: 0.4 })).disc({ at: [-0.03, 0.272, 0.108], faces: [-0.2, 0.4, 1], r: 0.014, mat: black }).disc({ at: [0.03, 0.272, 0.108], faces: [0.2, 0.4, 1], r: 0.014, mat: black }).disc({ at: [0, 0.248, 0.112], faces: [0, 0.4, 1], r: 0.011, mat: pink }), CAT, { yaw: 0.1, size: 1, part: cat, looks: 0.4 });

  // ── people who are looking for it ──
  const stroll = scene.part({ pivot: [0, 0, 0], axis: [0, 1, 0], swing: 0.26, beats: 1 });
  for (const [a, coat, hat, size] of [[34, blue, "straw", 0.98], [48, pink, "none", 0.9]] as const) scene.put(person(kit, { coat, legs: wood, skin, hat, hatMat: gold, wave: a > 40 }).add(ellipsoid(0, 0.392, -0.014, 0.062, 0.045, 0.06), hide), at(a, FAR), { yaw: (90 - a) * DEG, size, part: stroll });
  scene.put(person(kit, { coat: gold, legs: blue, skin, hat: "cap", hatMat: red }), at(74, NEAR), { yaw: -74 * DEG, size: 0.98, part: inner });
  scene.put(person(kit, { coat: red, legs: black, skin, hat: "none", wave: true }).add(ellipsoid(0, 0.392, -0.014, 0.062, 0.045, 0.06), black), at(205, NEAR), { yaw: 0.9, size: 0.95, part: inner });

  // ── one who thought of stilts ──
  const STILTS = at(4, FAR);
  const high = scene.part({ pivot: STILTS, axis: [0, 0, 1] });
  scene.put(new Thing().add(together(...[-1, 1].map((s) => pole([s * 0.09, 0, 0], [s * 0.095, 0.68, 0.03], 0.016))), wood).add(together(...[-1, 1].map((s) => box(s * 0.06, 0.42, 0.01, 0.045, 0.014, 0.035, 0.005))), wood)
    .with(person(kit, { coat: clay, legs: white, skin, hat: "straw", hatMat: gold }), [0, 0.43, 0], 0, 0.94), STILTS, { yaw: -0.35, part: high });

  // ── one with a periscope ──
  const [SCOPE, LOOK] = [at(326, FAR), 0.35];
  const TUBE = from(SCOPE, LOOK, [0, 0.24, 0.1]);
  const tube = scene.part({ pivot: TUBE, axis: [0, 1, 0], near: { reach: 0.34, move: [0, 0.15, 0], stays: 1 } });
  scene.put(person(kit, { coat: dense, legs: wood, skin, hat: "cap", hatMat: blue }), SCOPE, { yaw: LOOK, size: 0.98 });
  scene.put(new Thing().add(together(pole([0, 0, 0], [0, 0.42, 0], 0.024), capsule([0, 0.42, -0.02], [0, 0.42, 0.07], 0.034), capsule([0, 0.02, 0.02], [0, 0.02, -0.05], 0.022)), metal).add(sphere(0, 0.42, 0.09, 0.028), blue), TUBE, { yaw: LOOK, part: tube });

  // ── one who came in long ago ──
  const [BONES, SITS, GROWN] = [at(164, FAR), 0.75, 1.24];
  const bone = (p: Vec3) => from(BONES, SITS, p, GROWN);
  const body = new Thing()
    .add(together(capsule([-0.04, 0.05, 0], [-0.07, 0.07, 0.15], 0.018), capsule([-0.07, 0.07, 0.15], [-0.08, 0.02, 0.27], 0.015), capsule([0.04, 0.05, 0], [0.08, 0.1, 0.13], 0.018), capsule([0.08, 0.1, 0.13], [0.09, 0.02, 0.22], 0.015), ellipsoid(0, 0.055, 0, 0.062, 0.032, 0.04), pole([0, 0.05, 0], [0, 0.32, 0], 0.018), capsule([-0.085, 0.285, 0], [0.085, 0.285, 0], 0.017), capsule([-0.085, 0.285, 0], [-0.14, 0.17, 0.04], 0.016), capsule([-0.14, 0.17, 0.04], [-0.06, 0.12, 0.13], 0.015)), white)
    .add(ellipsoid(0, 0.2, 0.005, 0.076, 0.085, 0.052), black)
    .add(tipped(box(-0.02, 0.125, 0.15, 0.075, 0.006, 0.055, 0.003), [0, 0.12, 0.13], [1, 0, 0], 0.5), (x, _y, z) => (fract((x + z) / 0.05) < 0.25 ? clay : cream));
  for (const y of [0.145, 0.2, 0.255]) for (let k = -4; k <= 4; k += 1) {
    const [x, depth] = [k * 0.0165, Math.sqrt(Math.max(0, 1 - ((k * 0.0165) / 0.08) ** 2 - ((y - 0.2) / 0.09) ** 2))];
    body.disc({ at: [x, y + 0.004 * Math.abs(k), 0.012 + 0.052 * depth], faces: [x * 6, 0.5, 1], r: 0.0155, mat: white });
  }
  scene.put(body, BONES, { yaw: SITS, size: GROWN });
  const skull = scene.part({ pivot: bone([0, 0.33, 0]), axis: [0, 1, 0], watch: { front: [Math.sin(SITS), 0, Math.cos(SITS)], most: 1.2 } });
  scene.put(new Thing().add(tipped(melted(0.015, sphere(0, 0.4, 0, 0.082), box(0, 0.335, 0.035, 0.044, 0.026, 0.034, 0.012)), [0, 0.34, 0], [1, 0, 0], -0.4), white)
    .disc({ at: [-0.037, 0.424, 0.054], faces: [-0.42, 0.33, 0.85], r: 0.027, mat: black }).disc({ at: [0.037, 0.424, 0.054], faces: [0.42, 0.33, 0.85], r: 0.027, mat: black }).disc({ at: [0, 0.396, 0.066], faces: [0, 0.2, 1], r: 0.012, mat: black }), BONES, { yaw: SITS, size: GROWN, part: skull });
  const SHOULDER = bone([0.085, 0.285, 0]);
  const arm = scene.part({ pivot: SHOULDER, axis: [Math.sin(SITS), 0, Math.cos(SITS)] });
  scene.put(new Thing().add(together(capsule([0.085, 0.285, 0], [0.16, 0.21, 0.03], 0.014), capsule([0.16, 0.21, 0.03], [0.25, 0.29, 0.05], 0.013), capsule([0.25, 0.29, 0.05], [0.3, 0.33, 0.055], 0.009), sphere(0.25, 0.29, 0.05, 0.019)), white), BONES, { yaw: SITS, size: GROWN, part: arm });

  // ── an elephant, clipped from box ──
  const [E, TURN]: [Vec3, number] = [[-1.62, 0, -1.4], 0.62];
  scene.put(new Thing()
    .add(uneven(melted(0.07, ellipsoid(0, 0.4, -0.05, 0.195, 0.19, 0.27), ellipsoid(0, 0.52, 0.24, 0.14, 0.15, 0.13), ...[[-0.1, 0.1], [0.1, 0.1], [-0.1, -0.2], [0.1, -0.2]].map(([x, z]) => capsule([x, 0.03, z], [x, 0.3, z], 0.068)), capsule([0, 0.42, -0.3], [0, 0.26, -0.36], 0.024)), 0.014, 20, 2), clipped(leafy))
    .add(uneven(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.21, 0.52, 0.2, 0.115, 0.145, 0.034), [s * 0.12, 0.52, 0.2], [0, 1, 0], s * 0.5))), 0.012, 22, 4), clipped(dense))
    .add(together(...[-1, 1].map((s) => capsule([s * 0.07, 0.43, 0.33], [s * 0.085, 0.38, 0.46], 0.02))), white)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.075, 0.565, 0.345, 0.02))), black, { shadow: false }), E, { yaw: TURN });
  const TRUNK = from(E, TURN, [0, 0.5, 0.33]);
  const trunk = scene.part({ pivot: TRUNK, axis: [-Math.cos(TURN), 0, Math.sin(TURN)], near: { reach: 0.44, turn: 0.5, stays: 0.6 } });
  scene.put(new Thing().add(uneven(melted(0.03, capsule([0, 0.5, 0.33], [0, 0.36, 0.44], 0.058), capsule([0, 0.36, 0.44], [0, 0.2, 0.45], 0.047), capsule([0, 0.2, 0.45], [0, 0.11, 0.51], 0.038)), 0.01, 22, 6), clipped(leafy)), E, { yaw: TURN, part: trunk });
  const shower = scene.burst({ at: from(E, TURN, [0, 0.82, 0.62]), count: 120, mat: [splash, foam, blue], r: 0.03, speed: 1.15, gravity: 1.7, seconds: 1.5, spread: 0.5, wide: 0.04, way: [Math.sin(TURN) * 0.6, 1, Math.cos(TURN) * 0.6] });

  // ── a rabbit in a pot ──
  const RABBIT: Vec3 = [-1.62, 0, 1.44];
  scene.add(together(cone(RABBIT[0], 0.08, RABBIT[2], 0.17, 0.23, 0.09), cylinder(RABBIT[0], 0.17, RABBIT[2], 0.25, 0.026, 0.01)), clay);
  const rabbit = scene.part({ pivot: [RABBIT[0], 0.19, RABBIT[2]], axis: [1, 0, 0], near: { reach: 0.42, at: [RABBIT[0], 0.45, RABBIT[2]], move: [0, 0.1, 0], turn: 0.12 } });
  scene.put(new Thing()
    .add(uneven(melted(0.05, ellipsoid(0, 0.17, -0.02, 0.15, 0.17, 0.155), sphere(0, 0.38, 0.04, 0.115), capsule([-0.045, 0.45, 0.02], [-0.075, 0.68, 0], 0.038), capsule([0.045, 0.45, 0.02], [0.075, 0.68, 0], 0.038), sphere(-0.08, 0.04, 0.12, 0.05), sphere(0.08, 0.04, 0.12, 0.05)), 0.012, 22, 8), clipped(dense))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.07, 0.57, 0.038, 0.016, 0.085, 0.01))), pink)
    .add(together(sphere(-0.05, 0.405, 0.142, 0.02), sphere(0.05, 0.405, 0.142, 0.02)), white, { shadow: false })
    .add(sphere(0, 0.365, 0.156, 0.018), pink, { shadow: false }), [RABBIT[0], 0.17, RABBIT[2]], { yaw: 0.45, part: rabbit });

  // ── a swan in flower, and its gardener ──
  const [S, WAY]: [Vec3, number] = [[1.52, 0, -1.36], -1.0];
  scene.put(new Thing()
    .add(uneven(melted(0.06, ellipsoid(0, 0.2, 0, 0.17, 0.17, 0.28), capsule([0, 0.24, -0.22], [0, 0.36, -0.34], 0.05), capsule([0, 0.24, 0.2], [0, 0.4, 0.33], 0.06), capsule([0, 0.4, 0.33], [0, 0.56, 0.27], 0.05), capsule([0, 0.56, 0.27], [0, 0.69, 0.32], 0.047), sphere(0, 0.71, 0.35, 0.064)), 0.016, 20, 9), (x, y, z) => (noise(x * 17, y * 17, z * 17) > -0.12 ? { mat: white, tone: 0.98 } : { mat: leafy, tone: 0.95 }))
    .add(uneven(together(...[-1, 1].map((s) => ellipsoid(s * 0.155, 0.27, -0.05, 0.05, 0.12, 0.2))), 0.02, 20, 3), (x, y, z) => (noise(x * 17, y * 17, z * 17) > -0.05 ? { mat: white, tone: 1.08 } : { mat: leafy, tone: 1 }))
    .add(tipped(cone(0, 0.7, 0.45, 0.032, 0.006, 0.06), [0, 0.7, 0.42], [1, 0, 0], Math.PI / 2 + 0.2), clay)
    .disc({ at: [-0.062, 0.728, 0.385], faces: [-1, 0.4, 0.5], r: 0.016, mat: black }).disc({ at: [0.062, 0.728, 0.385], faces: [1, 0.4, 0.5], r: 0.016, mat: black }), S, { yaw: WAY });
  const STEP = from(S, WAY, [0.02, 0, -0.6]);
  scene.put(person(kit, { coat: clay, legs: blue, skin, hat: "straw", hatMat: gold }), STEP, { yaw: WAY, size: 1.15 });
  const BASKET = from(STEP, WAY, [0.24, 0, 0.1]);
  scene.add(cone(BASKET[0], 0.055, BASKET[2], 0.065, 0.09, 0.055), (x, y, z) => ({ mat: wood, tone: fract(y / 0.036) < 0.5 === fract(Math.atan2(z - BASKET[2], x - BASKET[0]) * 1.6) < 0.5 ? 0.8 : 1.15 }));
  scene.add(uneven(ellipsoid(BASKET[0], 0.115, BASKET[2], 0.085, 0.05, 0.085), 0.02, 22, 2), leafy);
  const NIP = from(STEP, WAY, [0, 0.33, 0.16]);
  const [left, right] = [-1, 1].map((s) => {
    const blade = scene.part({ pivot: NIP, axis: [0, 1, 0] });
    scene.put(new Thing().add(capsule([0, 0, 0], [s * 0.05, 0, 0.17], 0.015), metal).add(capsule([0, 0, 0], [-s * 0.05, -0.02, -0.12], 0.014), wood), NIP, { yaw: WAY, part: blade });
    return blade;
  });
  const cuttings = scene.burst({ at: from(NIP, WAY, [0, 0, 0.16]), count: 60, mat: [leaf, white, leafy], r: 0.028, speed: 0.9, gravity: 1.3, seconds: 1.3, spread: 1.1, wide: 0.05 });

  // ── a fountain ──
  const F: Vec3 = [1.6, 0, 1.4];
  scene.put(new Thing()
    .add(without(cylinder(0, 0.08, 0, 0.34, 0.08, 0.02), cylinder(0, 0.14, 0, 0.285, 0.08)), stone)
    .add(lathe([0, 0, 0], [[0.05, 0.08], [0.2, 0.045], [0.28, 0.05], [0.33, 0.15], [0.36, 0.17], [0.38, 0.15], [0.385, 0.045], [0.47, 0.04]]), stone), F);
  scene.add(cylinder(F[0], 0.1, F[2], 0.288, 0.016), (x, _y, z) => ({ mat: blue, tone: 1 + 0.15 * noise(x * 9, 1, z * 9) }), { moves: DISC.glint, shadow: false });
  scene.air.fall = [0.13, 0.36, 14];
  for (let i = 0; i < 170; i += 1) {
    const a = kit.rnd() * 6.283;
    const out = i % 2 ? 0.17 : 0.03;
    scene.disc({ at: [F[0] + Math.cos(a) * out, i % 2 ? 0.37 : 0.53, F[2] + Math.sin(a) * out], faces: [Math.cos(a), 0.3, Math.sin(a)], r: kit.between(0.013, 0.022), mat: i % 3 ? splash : foam, moves: DISC.fall, start: kit.rnd(), light: [1, 0.9, 0.1, 0] });
  }

  // ── the mole ──
  const DIGS: Vec3 = [-1.5, DUG[1] - 0.13, D - 0.08];
  const mole = scene.part({ pivot: DIGS, axis: [0, 1, 0], near: { reach: 0.34, move: [0, 0.07, 0], stays: 0.8 } });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.085, 0.09, 0.115), ellipsoid(0, 0.12, 0.1, 0.05, 0.048, 0.06)), kit.mat("mole", { surface: "rock", gain: 0.72, glow: 0.4 }))
    .add(together(sphere(0, 0.125, 0.165, 0.024), ellipsoid(-0.07, 0.045, 0.1, 0.034, 0.018, 0.04), ellipsoid(0.07, 0.045, 0.1, 0.034, 0.018, 0.04)), pink)
    .add(together(shape((x, y, z) => Math.max(Math.hypot(x, y - 0.165, z - 0.045) - 0.066, 0.17 - y), [0, 0.2, 0.045], 0.08), cylinder(0, 0.172, 0.05, 0.08, 0.008, 0.004)), gold)
    .add(sphere(0, 0.205, 0.11, 0.022), glow), DIGS, { yaw: Math.PI / 2, part: mole });
  scene.lamp([DIGS[0] + 0.22, DIGS[1] + 0.17, DIGS[2] + 0.06], { reach: 0.5, power: 1.0, group: 1, part: mole });
  const dirt = scene.burst({ at: [DIGS[0] + 0.2, DIGS[1] + 0.1, DIGS[2] + 0.06], count: 40, mat: soil, r: 0.026, speed: 0.7, gravity: 1.6, seconds: 0.9, spread: 1, wide: 0.05, way: [-0.4, 1, 0.5] });

  // ── the rest of the garden ──
  for (const [x, z] of [[-0.62, OUTER + 0.19], [1.94, 0.3], [-1.94, 0.1], [0.1, -1.79]]) {
    scene.add(together(cone(x, 0.05, z, 0.07, 0.095, 0.055), cylinder(x, 0.105, z, 0.105, 0.014, 0.006)), clay);
    scene.add(uneven(together(sphere(x, 0.2, z, 0.115), pole([x, 0.2, z], [x, 0.42, z], 0.03), sphere(x, 0.43, z, 0.075)), 0.012, 22, x * 9), clipped(x > 0 ? leafy : dense));
  }
  kit.butterflies(7, [0.6, 0.62, 1.1], 0.75, ["white", "cloth"]);

  // ── what a touch does ──
  // ── a blue butterfly that knows the way ──
  flies(scene, butterflyOf(kit, { wings: kit.mat("morpho", { surface: "water", gain: 1.35, glow: 0.55 }), edge: "dark", spots: white }), [0.4, 0.95, 0.5], { yaw: 0.6, size: 1.7, flaps: 0.85, beats: 28, from: [-2.0, 0.92, -1.6], to: [2.0, 0.96, 1.7], speed: 1.2, strolls: 7 });

  scene.spot("Clip the tail of the swan", [NIP[0], NIP[1], NIP[2]], 0.24, ...[0, 0.55].flatMap((after) => [act.swing(left, 0.55, { turn: 0.55, after }), act.swing(right, 0.55, { turn: -0.55, after })]), act.burst(cuttings, 0.15), act.burst(cuttings, 0.85));
  scene.spot("Ask the skeleton for the way", bone([0.03, 0.27, 0.05]), 0.25, act.swing(skull, 2.6, { turn: 0.7 }), act.swing(arm, 2.6, { turn: 0.95 }));
  scene.spot("Raise the periscope over the hedge", from(SCOPE, LOOK, [0, 0.4, 0.05]), 0.24, act.go(tube, 5, { move: [0, 0.36, 0] }), act.spin(tube, 2.4, 1, { after: 1.3 }));
  scene.spot("Walk over the hedges on stilts", [STILTS[0], 0.55, STILTS[2]], 0.29, act.go(high, 7.5, { move: [-0.93, 0, 0.02] }), ...Array.from({ length: 6 }, (_, k) => act.hop(high, 0.45, 0.07, { turn: k % 2 ? 0.12 : -0.12, after: k * 0.45 })), ...Array.from({ length: 6 }, (_, k) => act.hop(high, 0.45, 0.07, { turn: k % 2 ? 0.12 : -0.12, after: 4.75 + k * 0.45 })));
  scene.spot("Unroll the red wool", [(BALL[0] + CAT[0]) / 2, 0.15, BALL[2]], 0.25, act.spin(ball, 1.8, 2, { move: [0, 0.1, 0] }), act.burst(thread), act.hop(cat, 0.5, 0.12, { after: 0.2 }), act.hop(cat, 0.5, 0.12, { after: 0.8 }));
  scene.spot("Switch the lanterns on the hedges", [0, 0.68, OUTER], 0.2, act.lamps(0));
  scene.spot("Pour the minotaur's tea", [M[0] + 0.05, 0.36, M[2] + 0.12], 0.33, act.go(pot, 4.4, { turn: 0.85, move: [0, 0.17, 0.13] }), act.burst(tea, 1.35), act.burst(puff, 2.2));
  scene.spot("Send the mole through its tunnel", [DIGS[0] + 0.05, DIGS[1] + 0.12, DIGS[2]], 0.24, ...roundTrip(mole, 6.5, [2.05, 0, 0]), ...[0, 0.5, 1.0, 1.5, 2.0].map((after) => act.hop(mole, 0.5, 0.035, { after })), act.burst(dirt));
  scene.spot("Let the hedge rabbit hop", [RABBIT[0], 0.45, RABBIT[2]], 0.33, ...[0, 0.55, 1.1].map((after) => act.hop(rabbit, 0.55, 0.24, { after, turn: 0.12 })));
  scene.spot("Let the hedge elephant splash", [E[0] + 0.08, 0.45, E[2] + 0.1], 0.42, act.go(trunk, 3.6, { turn: 1.85 }), act.burst(shower, 1.2), act.burst(shower, 1.9));
  scene.spot("Open or close the roses", at(62, OUTER, HIGH), 0.24, act.flip(roses, 1.6, { move: OPEN }));
  scene.spot("Spin the rings of the maze", at(150, MIDDLE, HIGH), 0.27, act.spin(middle, 7, 1), act.spin(inner, 7, -1));
  return scene;
}
