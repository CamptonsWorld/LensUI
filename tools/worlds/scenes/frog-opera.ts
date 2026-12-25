import { critterOf, hatOf, whole, type CritterOptions, type Species } from "../critters";
import { burstOf, NOTE, pictures, wheel } from "../extras";
import { Kit } from "../kit";
import { COLOURS, RIVER, river, shoal } from "../river";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, noise, pole, ring, shape, sphere, step, tipped, together, unit, type Vec3 } from "../shapes";

/** The stage: half its opening, its floor, how high the opening is in the middle, and how far back everything stands. */
const STAGE = { w: 1.2, floor: 0.5, top: 1.62, front: -0.6, arch: -0.7, curtain: -0.8, acts: -1.04, sea: [-1.5, -1.39, -1.28], moon: -1.57, back: -1.66 } as const;
/** The stands to the left, and the caravan to the right in which somebody gets ready. */
const STANDS = { x: -2.6, z: -0.84, yaw: 0.6 };
const CARAVAN = { x: 2.74, z: -0.98, w: 0.64, d: 0.34, floor: 0.36, high: 1.12 };

export function frogOpera(): Scene {
  const scene = new Scene("frog-opera", "Frog opera", { ...COLOURS, roof: "#A3213B", metal: "#3A5AA6", pine: "#66BE60" });
  scene.about = "A theatre on the riverbank, with a frog in a horned helmet, ducks in tutus and a sea made of paper.";
  scene.words = "frog toad opera theatre theater stage curtain play audience duck ballet tutu dancer paper moon waves ship orchestra conductor mouse mole cello violin pig wig dressing room caravan roses music river autumn fall canoe steamer geese bear";
  const kit = new Kit(scene, 4711);
  const S = STAGE;
  const made = river(scene, kit, {
    mirrors: [[-1.5, 0.26, "cream"], [1.5, 0.26, "cream"], [0, 1.0, "red"], [-2.8, 0.6, "dark"], [2.74, 0.5, "gold"], [4.6, 0.6, "orange"], [-4.6, 0.6, "gold"]],
    trees: [[-4.4, -1.4, 1.5, 0.52, "gold", "orange"], [-5.2, -1.0, 1.15, 0.42, "orange", "red"], [-3.75, -1.8, 1.4, 0.42, "pine"], [-1.95, -1.78, 1.75, 0.5, "orange", "gold"], [1.98, -1.8, 1.7, 0.48, "gold", "orange"], [3.8, -1.7, 1.5, 0.5, "red", "orange"], [4.9, -1.5, 1.35, 0.46, "gold", "orange"], [5.35, -0.9, 1.0, 0.36, "orange", "red"]],
    weed: [[-4.4, 0.34], [-2.4, 0.46], [-1.1, 0.3], [0.8, 0.42], [2.5, 0.32], [3.4, 0.5], [5.0, 0.3]],
    stones: [[-3.4, 0.18], [-1.7, 0.12], [0.1, 0.13], [1.7, 0.2], [4.3, 0.16]],
  });
  const { ground, fur, fox, cream, red, gold, wood, dark, stone, white, brass, black, river: water, lit, lit2 } = made;
  // What stands on the stage or in a room gets little of the daylight, so it shines a little by itself.
  const velvet = kit.mat("velvet", { surface: "roof", gain: 1.04, glow: 0.34, grain: 0.05 });
  const curtain = kit.mat("curtain", { surface: "roof", gain: 0.88, glow: 0.62, grain: 0.02 });
  const night = kit.mat("night cloth", { surface: "metal", gain: 0.56, glow: 0.42, grain: 0.05 });
  const blue = kit.mat("paper sea", { surface: "metal", gain: 1.16, glow: 0.62, grain: 0.04 });
  const green = kit.mat("frog", { surface: "pine", gain: 1.28, glow: 0.46, grain: 0.05 });
  const pink = kit.mat("tutu", { surface: "cloth", gain: 1.3, glow: 0.84, grain: 0.03 });
  const moonlight = kit.mat("paper moon", { surface: "light", gain: 1.1, glow: 0.9, grain: 0.02 });
  const boards = kit.mat("boards", { surface: "wood", gain: 1.34, glow: 0.5, grain: 0.05 });
  const paper = kit.mat("paper", { surface: "snow", gain: 0.98, glow: 0.8, grain: 0.03 });
  const gilt = kit.mat("gilt", { surface: "light", gain: 0.76, glow: 0.42, grain: 0.03 });

  // ── the theatre: a floor, a front with an opening, and what hangs in it ──
  const arc = (x: number) => 1.3 + 0.32 * Math.sqrt(Math.max(0, 1 - (x / S.w) ** 2));
  const opening = (x: number, y: number) => Math.max(Math.abs(x) - S.w, S.floor - y, (y - arc(x)) * 0.8);
  const crest = (x: number) => 1.7 + 0.26 * step(0.95, 0.12, Math.abs(x)) + 0.05 * step(1.5, 1.66, Math.abs(x));
  scene.add(box(0, 0.29, (S.front + S.back) / 2, 1.3, 0.21, (S.front - S.back) / 2, 0.004), (x, y, _z, _nx, up, ahead) => {
    if (up > 0.6) return { mat: boards, tone: fract(x / 0.12) < 0.13 ? 0.66 : 0.94 + 0.08 * noise(x * 9, 1, 1) };
    if (ahead < 0.5) return { mat: dark, tone: 1 };
    // Its front, in red with a row of golden fans.
    const [u, v] = [fract(x / 0.26) * 0.26 - 0.13, y - 0.2];
    const r = flat(u, v);
    return y > 0.465 || y < 0.12 ? gilt : r < 0.112 && v > 0 && (r > 0.09 || fract((Math.atan2(v, u) / Math.PI) * 5 + 0.2) < 0.4) ? { mat: gilt, tone: 0.92 } : { mat: velvet, tone: 0.72 };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - S.arch) - 0.06, Math.abs(x) - 1.8, (y - crest(x)) * 0.9, 0.08 - y, -opening(x, y)), [0, 1, S.arch], 2.05), (x, y, _z, _nx, up, ahead) => {
    if (ahead < 0.5) return up > 0.5 ? gilt : { mat: dark, tone: 1 };
    const [out, X] = [opening(x, y), Math.abs(x) - 1.5];
    if (out < 0.13) return { mat: velvet, tone: 0.9 };
    // Behind each box a dark red niche with a round top, and a panel below it.
    if (Math.abs(X) < 0.19 && y > 0.95 && flat(X, Math.max(0, y - 1.32)) < 0.19) return { mat: velvet, tone: 0.62 };
    if (Math.abs(X) < 0.15 && y > 0.3 && y < 0.66) return { mat: velvet, tone: 0.86 };
    return { mat: paper, tone: 0.95 };
  });
  const front = S.arch + 0.065;
  const frame = (dist: (x: number, y: number) => number, w: number, out: number, at: Vec3, reach: number, tone = 1.02) => scene.add(shape((x, y, z) => Math.max(Math.abs(dist(x, y)) - w, Math.abs(z - front) - out) * 0.8, at, reach), { mat: gilt, tone });
  const inFrame = (x: number, y: number) => Math.max(opening(x, y), S.floor + 0.01 - y);
  frame((x, y) => (y < S.floor ? 9 : inFrame(x, y) - 0.022), 0.024, 0.042, [0, 1.05, front], 1.8);
  frame((x, y) => (y < S.floor ? 9 : inFrame(x, y) - 0.146), 0.019, 0.026, [0, 1.05, front], 1.9);
  frame((x, y) => Math.max(Math.abs(crest(x) - 0.03 - y), Math.abs(x) - 1.86), 0.034, 0.05, [0, 1.8, front], 1.95);
  for (const s of [-1, 1]) {
    frame((x, y) => (y < 0.95 ? 9 : flat(x - s * 1.5, Math.max(0, y - 1.32)) - 0.2), 0.018, 0.02, [s * 1.5, 1.25, front], 0.45);
    frame((x, y) => Math.max(Math.abs(x - s * 1.5) - 0.165, Math.abs(y - 0.48) - 0.195), 0.017, 0.016, [s * 1.5, 0.48, front], 0.35);
    // A round pillar at each corner.
    scene.add(together(cylinder(s * 1.83, 0.9, S.arch, 0.062, 0.8, 0.008), box(s * 1.83, 0.14, S.arch, 0.085, 0.05, 0.085, 0.006), box(s * 1.83, 1.7, S.arch, 0.085, 0.04, 0.085, 0.006)), (_x, y) => (y < 0.19 || y > 1.66 || Math.abs(y - 0.9) < 0.022 ? gilt : { mat: paper, tone: 0.98 }));
    scene.add(sphere(s * 1.83, 1.81, S.arch, 0.07), gilt);
  }
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - S.back) - 0.02, Math.abs(x) - 1.78, 0.1 - y, y - 1.35), [0, 0.75, S.back], 1.95), (x, y, _z, _nx, _up, ahead) => {
    if (ahead < 0.5) return { mat: dark, tone: 1 };
    const [i, j] = [Math.floor(x / 0.135), Math.floor(y / 0.12)];
    const at = flat(fract(x / 0.135) * 0.135 - 0.067 - 0.03 * (i % 2), fract(y / 0.12) * 0.12 - 0.06 + 0.024 * (j % 2));
    return (i * 7 + j * 5) % 4 === 0 && at < 0.017 ? { mat: paper, tone: 1.05 } : { mat: night, tone: 0.78 + 0.5 * step(1.35, 0.8, y) + 0.05 * noise(x * 4, y * 4, 1) };
  });
  for (const s of [-1, 1]) scene.add(shape((x, y, z) => Math.max(Math.abs(x - s * 1.83) - 0.025, S.back - z, z - S.arch, 0.1 - y, y - 1.6 - (z - S.arch) * 0.3), [s * 1.83, 0.8, (S.back + S.arch) / 2], 1), { mat: cream, tone: 0.72 });
  // The swags along the top of the opening, and the lamps around it.
  scene.add(shape((x, y, z) => { const low = arc(x) - 0.09 - 0.09 * Math.sin(Math.PI * fract((x + S.w) / 0.48)); return Math.max(Math.abs(z - S.arch + 0.075 - 0.014 * Math.cos((x * Math.PI * 2) / 0.08)) - 0.018, Math.abs(x) - S.w - 0.05, (low - y) * 0.8, y - arc(x) - 0.06) * 0.8; }, [0, 1.45, S.arch - 0.07], 1.3), (x, y) => (y < arc(x) - 0.055 - 0.09 * Math.sin(Math.PI * fract((x + S.w) / 0.48)) ? gilt : { mat: velvet, tone: 0.94 + 0.22 * Math.cos((x * Math.PI * 2) / 0.08) }));
  for (let k = 0; k <= 40; k++) {
    // Up the left side, over the top and down the right.
    const u = (k / 40) * 4.36;
    const p = u < 0.7 ? [-S.w - 0.088, 0.6 + u] : u > 3.66 ? [S.w + 0.088, 1.3 - (u - 3.66)] : [-Math.cos(((u - 0.7) / 2.96) * Math.PI) * (S.w + 0.088), 1.3 + Math.sin(((u - 0.7) / 2.96) * Math.PI) * 0.408];
    for (const [r, z, mat] of [[0.024, 0.066, dark], [0.0185, 0.072, lit]] as const) scene.disc({ at: [p[0], p[1], S.arch + z], faces: [0, 0, 1], r, mat, light: [1, 1, 0, 0] });
  }
  // A frog looks down from the middle, between leaves of gold.
  const MASK: Vec3 = [0, 1.84, S.arch + 0.07];
  scene.add(melted(0.03, ellipsoid(MASK[0], MASK[1], MASK[2], 0.235, 0.125, 0.085), ...[-1, 1].map((s) => sphere(s * 0.125, MASK[1] + 0.105, MASK[2] + 0.01, 0.068))), (_x, y) => ({ mat: green, tone: y < MASK[1] - 0.05 ? 1.24 : 0.94 }));
  for (const s of [-1, 1]) {
    for (const [dx, dy] of [[0, 0], [0.014, 0], [-0.014, 0], [0, 0.014], [0, -0.014]]) scene.disc({ at: [s * 0.125 + dx, MASK[1] + 0.115 + dy, MASK[2] + 0.079], faces: [0, 0, 1], r: 0.022, mat: white, light: [1, 1, 0, 0] });
    for (const dy of [-0.008, 0.008]) scene.disc({ at: [s * 0.12, MASK[1] + 0.112 + dy, MASK[2] + 0.086], faces: [0, 0, 1], r: 0.0165, mat: black, light: [1, 1, 0, 0] });
    for (let k = 0; k < 4; k++) { const at: Vec3 = [s * (0.27 + k * 0.085), MASK[1] - 0.02 - 0.012 * k * k, MASK[2]]; scene.add(tipped(ellipsoid(...at, 0.03, 0.078 - 0.007 * k, 0.02), at, [0, 0, 1], -s * (0.35 + k * 0.28)), { mat: gilt, tone: k % 2 ? 0.86 : 1.1 }, { shadow: false }); }
  }
  for (let k = -11; k <= 11; k++) scene.disc({ at: [k * 0.0155, MASK[1] - 0.035 + 0.00042 * k * k, MASK[2] + 0.087 - 0.00036 * k * k], faces: [k * 0.03, -0.1, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] });

  // The curtain: two folds a side, which wait behind the front, and what is tied back at the sides.
  const pleats = (x: number) => 0.94 + 0.62 * Math.cos((x * Math.PI * 2) / 0.095);
  const folds = [[-1, 0], [-1, 1], [1, 0], [1, 1]].map(([s, inner]) => {
    const at: Vec3 = [s * 1.51, S.floor, S.curtain - inner * 0.045];
    const part = scene.part({ pivot: at });
    scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(z - 0.018 * Math.cos((x * Math.PI * 2) / 0.095)) - 0.018, Math.abs(x) - 0.29, 0.008 - y, y - 1.15) * 0.8, [0, 0.58, 0], 0.7), (x, y, _z, nx) => (y < 0.055 ? gilt : { mat: curtain, tone: Math.abs(nx) > 0.8 ? 0.2 : pleats(x) })), at, { part });
    return { part, shut: s * (inner ? -1.225 : -0.67) };
  });
  for (const s of [-1, 1]) {
    const inner = (y: number) => 1.1 - 0.17 * clamp((y - 0.86) / 0.6, 0, 1) ** 1.4 - 0.05 * clamp((0.82 - y) / 0.3, 0, 1);
    scene.add(shape((x, y, z) => Math.max(Math.abs(z - S.curtain - 0.05 - 0.012 * Math.cos((x * Math.PI * 2) / 0.07)) - 0.018, (inner(y) - s * x) * 0.8, s * x - 1.26, S.floor + 0.008 - y, y - 1.55) * 0.8, [s * 1.1, 1.02, S.curtain + 0.05], 0.62), (x, y) => (Math.abs(y - 0.85) < 0.026 || y < S.floor + 0.045 ? gilt : { mat: velvet, tone: 1 + 0.3 * Math.cos(((x * s - inner(y)) * Math.PI * 2) / 0.05) }));
  }

  // The set: a paper moon on two wires, a sea of cardboard waves, and a ship between them.
  const MOON: Vec3 = [0.56, 0.99, S.moon];
  const moon = scene.part({ pivot: MOON });
  scene.put(new Thing()
    .add(tipped(cylinder(0, 0, 0, 0.17, 0.016, 0.004), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: moonlight, tone: flat(x - 0.07, y - 0.05) < 0.036 || flat(x + 0.09, y + 0.075) < 0.03 || flat(x - 0.03, y + 0.11) < 0.022 ? 0.86 : 1 }), { shadow: false })
    .disc({ at: [-0.06, 0.03, 0.02], faces: [0, 0, 1], r: 0.0145, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [0.02, 0.03, 0.02], faces: [0, 0, 1], r: 0.0145, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [-0.036, -0.036, 0.02], faces: [0, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [-0.02, -0.042, 0.02], faces: [0, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [-0.004, -0.036, 0.02], faces: [0, 0, 1], r: 0.0125, mat: black, light: [1, 1, 0, 0] }), MOON, { part: moon });
  for (const x of [-0.12, 0.12]) for (let y = 0.62; y < 1.37; y += 0.0135) scene.disc({ at: [MOON[0] + x, y, S.moon - 0.03], faces: [0, 0, 1], r: 0.0088, mat: paper, tone: 0.72 });
  const swells = [0.05, -0.06].map((by, k) => scene.part({ move: [by, 0.012 * (k ? -1 : 1), 0], beats: 4 }));
  S.sea.forEach((z, row) => {
    const [top, by] = [0.8 - row * 0.085, row * 0.13];
    const edge = (x: number) => top + 0.07 * (1 - Math.abs(Math.sin((Math.PI * (x + by)) / 0.31))) ** 1.3;
    scene.add(shape((x, y, Z) => Math.max(Math.abs(Z - z) - 0.018, Math.abs(x) - 1.42, S.floor + 0.02 - y, (y - edge(x)) * 0.7), [0, 0.7, z], 1.46), (x, y) => (edge(x) - y < 0.03 ? paper : { mat: blue, tone: (row === 1 ? 1.34 : 0.92) + (fract((edge(x) - y) / 0.085) < 0.3 ? 0.3 : 0) }), { part: swells[row % 2] });
  });
  const SHIP: Vec3 = [-0.52, 0.64, (S.sea[0] + S.sea[1]) / 2];
  const boat = scene.part({ pivot: SHIP, axis: [0, 0, 1], swing: 0.07, beats: 4, move: [0, 0.02, 0] });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.018, Math.abs(x) - 0.2 - 0.3 * clamp(y, 0, 0.3), -y, y - 0.17 - 0.09 * (x / 0.27) ** 4) * 0.8, [0, 0.12, 0], 0.32), (_x, y) => (y > 0.13 ? gilt : { mat: boards, tone: fract(y / 0.045) < 0.25 ? 0.7 : 0.9 }))
    .add(together(box(0, 0.36, 0, 0.0165, 0.24, 0.0165, 0.003)), { mat: boards, tone: 0.8 })
    .add(shape((x, y, z) => Math.max(Math.abs(z - 0.024) - 0.016, Math.abs(x) - 0.19 - 0.05 * Math.sin((y - 0.24) * 9), 0.24 - y, y - 0.53) * 0.8, [0, 0.38, 0.024], 0.3), (x) => (fract((x + 0.02) / 0.13) < 0.42 ? { mat: pink, tone: 0.72 } : paper))
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.016, -x, Math.abs(y - 0.59) - 0.036 + x * 0.22) * 0.9, [0.08, 0.59, 0], 0.12), { mat: velvet, tone: 1.2 }), SHIP, { part: boat });

  // The star, with a helmet, a spear and a shield. Her head looks at the pointer, and her mouth opens for the top note.
  const STAR: Vec3 = [-0.03, S.floor, S.acts];
  const big = 1.36;
  const NECK: Vec3 = [STAR[0], STAR[1] + 0.262 * big, STAR[2]];
  const looks = { pivot: NECK, watch: { front: [0, 0, 1] as Vec3, most: 0.7 } };
  const [star, face, mouth] = [scene.part({ pivot: STAR, move: [0, 0.006, 0], beats: 7 }), scene.part({ ...looks, move: [0, 0.006, 0], beats: 7 }), scene.part({ ...looks, away: true })];
  const lady = critterOf(kit, "frog", { fur: green, pale: paper, coat: gilt, left: "side", right: "side" });
  scene.put(new Thing().with(lady.body)
    .add(cone(0, 0.105, 0, 0.142, 0.075, 0.1), (x, y, z) => (y < 0.03 ? gilt : { mat: pink, tone: 0.86 + 0.2 * Math.cos(Math.atan2(z, x) * 9) }))
    .add(together(ellipsoid(-0.034, 0.2, 0.066, 0.034, 0.034, 0.03), ellipsoid(0.034, 0.2, 0.066, 0.034, 0.034, 0.03)), gilt)
    .add(pole([-0.19, 0.01, 0.05], [-0.19, 0.5, 0.05], 0.0145), boards)
    .add(cone(-0.19, 0.54, 0.05, 0.026, 0.003, 0.045), paper)
    .add(tipped(cylinder(0.185, 0.19, 0.075, 0.09, 0.016, 0.008), [0.185, 0.19, 0.075], [1, 0, 0], Math.PI / 2 - 0.1), gilt).add(sphere(0.185, 0.19, 0.085, 0.032), { mat: velvet, tone: 1.15 }), STAR, { size: big, part: star });
  scene.put(new Thing().with(lady.head)
    .add(shape((x, y, z) => Math.max(ellipsoid(0, 0.125, -0.03, 0.1, 0.105, 0.088).dist(x, y, z), 0.13 - y), [0, 0.18, -0.03], 0.13), (_x, y) => ({ mat: gilt, tone: y < 0.155 ? 0.78 : 1.08 }))
    .add(together(...[-1, 1].map((s) => melted(0.012, pole([s * 0.075, 0.18, -0.03], [s * 0.15, 0.2, -0.03], 0.027, 0.022), pole([s * 0.15, 0.2, -0.03], [s * 0.175, 0.3, -0.03], 0.021, 0.008)))), paper)
    .add(together(...[-1, 1].map((s) => melted(0.008, ...[0, 1, 2, 3].map((k) => sphere(s * (0.094 + 0.008 * k), 0.075 - k * 0.043, 0.035 + k * 0.014, 0.027 - 0.002 * k))))), (_x, y) => ({ mat: gold, tone: fract(y / 0.043) < 0.3 ? 1.0 : 1.5 }))
    .add(together(...[-1, 1].map((s) => sphere(s * 0.12, -0.08, 0.08, 0.018))), { mat: velvet, tone: 1.2 }), NECK, { size: big, part: face });
  const wide = new Thing();
  [".xxx.", "xxxxx", "xxxxx", "xxpxx", ".ppp."].forEach((row, j) => [...row].forEach((c, i) => { if (c !== ".") wide.disc({ at: [(i - 2) * 0.0145, 0.076 - j * 0.0135, 0.106], faces: [0, 0, 1], r: 0.0115, mat: c === "x" ? velvet : pink, tone: c === "x" ? 0.6 : 1, light: [1, 0.9, 0, 0] }); }));
  scene.put(wide, NECK, { size: big, part: mouth });
  const song = burstOf(scene, { speed: 0.72, gravity: -0.12, seconds: 3.4, whole: true }, pictures(NOTE, { x: pink }, Array.from({ length: 10 }, (_, k) => ({ at: [STAR[0], 1.12, S.acts + 0.2] as Vec3, way: unit([1.5 * Math.cos(k * 2.4) + 0.2, 0.35 + 0.5 * fract(k * 0.37), 0.8]), start: k / 10 })), 0.03));

  // A toad with a crown goes down on his knees before her, and three ducks wait for their dance.
  scene.put(whole(critterOf(kit, "frog", { fur: boards, pale: paper, coat: velvet, sits: true, left: "up", right: "front", hat: ["crown", gilt] }))
    .add(melted(0.02, ellipsoid(0, 0.09, -0.075, 0.12, 0.13, 0.035), ellipsoid(0, -0.03, -0.1, 0.15, 0.06, 0.06)), { mat: velvet, tone: 0.8 })
    .add(sphere(0.15, 0.3, 0.05, 0.027), { mat: velvet, tone: 1.3 }), [-0.68, S.floor + 0.09, S.acts + 0.02], { yaw: 0.6, size: 1.12 });
  const ducks = [0.44, 0.74, 1.04].map((x, i) => {
    const at: Vec3 = [x, S.floor, S.acts - 0.03 + (i % 2) * 0.05];
    const part = scene.part({ pivot: at, move: [0, 0.012, 0], beats: 7, start: i * 0.33 });
    scene.put(whole(critterOf(kit, "duck", { fur: paper, coat: i % 2 ? blue : pink, left: i % 2 ? "side" : "up", right: i % 2 ? "up" : "side" }))
      .add(shape((X, y, z) => Math.max(flat(X, z) - 0.13 - 0.01 * Math.cos(Math.atan2(z, X) * 10), Math.abs(y - 0.13 + 0.5 * Math.max(0, flat(X, z) - 0.09)) - 0.017) * 0.8, [0, 0.13, 0], 0.17), (X, _y, z) => (flat(X, z) > 0.112 ? paper : { mat: i % 2 ? blue : pink, tone: 1.06 }))
      .add(sphere(0, 0.262 + 0.18, 0, 0.024), velvet), at, { yaw: -0.16 * i, size: 0.94, part });
    return part;
  });

  // ── before the stage: the footlights and the orchestra ──
  for (let k = -4; k <= 4; k++) scene.put(new Thing().add(shape((x, y, z) => Math.max(length(x, y, z) - 0.052, -y, z - 0.052 + 0.2 * y), [0, 0.03, 0], 0.06), gilt).add(sphere(0, 0.03, -0.045, 0.026), lit, { shadow: false }), [k * 0.27, S.floor + 0.005, S.front - 0.035]);
  for (const x of [-0.75, 0, 0.75]) scene.lamp([x, S.floor + 0.22, S.front - 0.1], { reach: 1.05, power: 0.86 });
  const band = (kind: Species, x: number, z: number, yaw: number, size: number, o: CritterOptions, more?: Thing) => {
    const one = whole(critterOf(kit, kind, o));
    scene.put(more ? one.with(more) : one, [x, ground(x, z), z], { yaw, size });
  };
  const [Y, Z] = [ground(0, -0.44), -0.44];
  scene.add(box(0, Y + 0.05, Z, 0.13, 0.055, 0.1, 0.01), (_x, y) => ({ mat: velvet, tone: y > Y + 0.09 ? 1.2 : 0.8 }));
  const maestro = scene.part({ pivot: [0, Y + 0.105, Z], axis: [0, 0, 1], swing: 0.1, beats: 7 });
  scene.put(whole(critterOf(kit, "mouse", { fur: stone, pale: white, coat: black, legs: black, left: "up", right: "up" }))
    .add(pole([0.142, 0.345, 0.03], [0.31, 0.47, 0.04], 0.0135, 0.012), paper)
    .add(box(0, 0.09, -0.07, 0.05, 0.07, 0.014, 0.006), black), [0, Y + 0.105, Z], { yaw: Math.PI, size: 0.9, part: maestro });
  const bows = scene.part({ move: [0.05, 0.012, 0], beats: 7 });
  const sticks = scene.part({ pivot: [0.62, ground(0.62, -0.44) + 0.26, -0.42], axis: [0, 0, 1], swing: 0.12, beats: 14 });
  band("mole", -1.1, -0.48, 0.3, 0.86, { fur: dark, pale: fur, coat: white, left: "up", right: "front", scarf: red });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.09, 0, 0.082, 0.08, 0.035), ellipsoid(0, 0.2, 0, 0.062, 0.06, 0.03)), (x, y, z) => (z > 0.02 && Math.abs(x) > 0.024 && Math.abs(x) < 0.04 && Math.abs(y - 0.14) < 0.03 ? black : { mat: fox, tone: 0.9 }))
    .add(pole([0, 0.24, 0], [0, 0.42, 0], 0.0165), black).add(sphere(0, 0.43, 0, 0.022), black), [-0.9, ground(-1, -0.36) + 0.01, -0.385], { yaw: 0.1, size: 0.95 });
  scene.add(pole([-1.06, 0.31, -0.335], [-0.76, 0.27, -0.335], 0.0125), { mat: white, tone: 0.95 }, { part: bows });
  band("rabbit", -0.55, -0.45, 0.3, 0.84, { fur: cream, pale: white, coat: red, left: "side", right: "front" });
  scene.put(new Thing().add(melted(0.012, ellipsoid(0, 0, 0, 0.046, 0.05, 0.02), ellipsoid(0.062, 0.012, 0, 0.036, 0.038, 0.018)), { mat: fox, tone: 0.86 }).add(pole([0.09, 0.02, 0], [0.18, 0.04, 0.01], 0.0125), black), [-0.52, ground(-0.55, -0.4) + 0.235, -0.345], { yaw: -0.2, size: 0.95 });
  scene.add(pole([-0.6, 0.36, -0.315], [-0.4, 0.47, -0.32], 0.0118), { mat: white, tone: 0.95 }, { part: bows });
  band("hedgehog", 0.6, -0.49, -0.25, 0.84, { fur: wood, pale: cream, coat: made.turf, left: "front", right: "front" });
  scene.add(shape((x, y, z) => Math.max(ellipsoid(0.62, 0.32, -0.385, 0.125, 0.15, 0.08).dist(x, y, z), y - 0.325), [0.62, 0.26, -0.385], 0.16), (_x, y) => (y > 0.31 ? paper : { mat: brass, tone: 1 }));
  scene.add(together(pole([0.55, 0.42, -0.42], [0.6, 0.35, -0.35], 0.0125), pole([0.72, 0.42, -0.42], [0.67, 0.35, -0.35], 0.0125)), { mat: white, tone: 0.95 }, { part: sticks });
  band("fox", 1.13, -0.48, -0.5, 0.84, { fur: fox, pale: white, coat: black, left: "front", right: "front" });
  // The harp, with its strings.
  const [H, G]: Vec3[] = [[0.86, ground(0.9, -0.4), -0.385], [1.05, ground(0.9, -0.4) + 0.08, -0.385]];
  scene.add(together(pole([H[0], H[1], H[2]], [H[0], H[1] + 0.42, H[2]], 0.018), pole([H[0], H[1] + 0.42, H[2]], [H[0] + 0.12, H[1] + 0.33, H[2]], 0.018), pole([H[0] + 0.12, H[1] + 0.33, H[2]], [G[0] + 0.03, G[1] + 0.3, G[2]], 0.017), pole([H[0], H[1] + 0.03, H[2]], [G[0] + 0.03, G[1] + 0.3, G[2]], 0.026, 0.019), sphere(H[0], H[1] + 0.44, H[2], 0.026), box(H[0] + 0.02, H[1] + 0.012, H[2], 0.06, 0.014, 0.04, 0.005)), gilt);
  for (let k = 1; k < 5; k++) for (let y = 0.05 + k * 0.066; y < 0.4 - k * 0.022; y += 0.013) scene.disc({ at: [H[0] + k * 0.04, H[1] + y, H[2] + 0.004], faces: [0, 0, 1], r: 0.0086, mat: white, light: [1, 0.8, 0, 0] });

  // ── two boxes in the front of the theatre ──
  for (const s of [-1, 1]) {
    scene.add(shape((x, y, z) => Math.max(flat((x - s * 1.5) / 1.15, z - S.arch - 0.02) - 0.2, Math.abs(y - 1.0) - 0.085, S.arch + 0.04 - z, -Math.max(flat((x - s * 1.5) / 1.15, z - S.arch - 0.02) - 0.165, 0.95 - y)) * 0.85, [s * 1.5, 1.0, S.arch + 0.12], 0.32), (x, y) => (y > 1.055 || y < 0.94 ? gilt : { mat: velvet, tone: 0.9 + 0.2 * Math.cos((x * Math.PI * 2) / 0.075) }));
    const guests: [Species, CritterOptions][] = s < 0 ? [["badger", { fur: stone, pale: white, coat: black, left: "front" }], ["rabbit", { fur: cream, pale: white, coat: pink, right: "up", left: "front" }]] : [["bear", { fur, pale: cream, coat: water, left: "up", hat: ["top", black] }], ["pig", { fur: pink, coat: gold, left: "front", right: "up" }]];
    guests.forEach(([kind, o], i) => scene.put(whole(critterOf(kit, kind, o)), [s * 1.5 + (i ? 0.095 : -0.095), 0.92, S.arch + 0.115], { yaw: -s * 0.25, size: 0.74 }));
  }

  // ── the stands: three rows of four, turned towards the stage ──
  const P: Vec3 = [STANDS.x, ground(STANDS.x, STANDS.z) - 0.02, STANDS.z];
  const stand = { yaw: STANDS.yaw };
  const seat = (row: number, i: number): Vec3 => [(i - 1.5) * 0.3, 0.17 + row * 0.2, -row * 0.27];
  scene.put(new Thing().add(together(...[0, 1, 2].map((row) => box(0, 0.075 + row * 0.1, -row * 0.27 - 0.02, 0.62, 0.075 + row * 0.1, 0.135, 0.008))), (x, _y, _z, _nx, up, ahead) => (up > 0.5 ? { mat: red, tone: fract((x + 0.6) / 0.3) < 0.06 ? 0.7 : 1 } : ahead > 0.4 ? { mat: wood, tone: fract(x / 0.1) < 0.14 ? 0.72 : 1.02 } : { mat: wood, tone: 0.8 }))
    .add(together(...[-0.62, 0.62].map((x) => pole([x, 0.1, -0.66], [x, 0.86, -0.66], 0.021)), pole([-0.64, 0.84, -0.66], [0.64, 0.84, -0.66], 0.018)), dark), P, stand);
  const crowd = new Thing();
  const rise = new Thing();
  const hats = new Thing();
  const rows: [Species, CritterOptions][][] = [
    [["badger", { fur: stone, pale: white, coat: velvet }], ["otter", { fur, pale: cream, coat: gold, left: "front", right: "front" }], ["mole", { fur: dark, pale: fur, coat: water }], ["beaver", { fur: wood, pale: cream, coat: made.turf, left: "front", right: "front" }]],
    [["pig", { fur: pink, coat: water, left: "front", right: "front" }], ["fox", { fur: fox, pale: white, coat: made.turf, left: "up", right: "up" }], ["rabbit", { fur: cream, pale: white, coat: red, left: "front", right: "front" }], ["bear", { fur, pale: cream, coat: gold, left: "up", right: "up" }]],
    [["raccoon", { fur: stone, pale: white, coat: gold }], ["mouse", { fur: cream, pale: white, coat: water, left: "front", right: "front" }], ["hedgehog", { fur: wood, pale: cream }], ["duck", { fur: white, coat: red, left: "up" }]],
  ];
  rows.forEach((row, r) => row.forEach(([kind, o], i) => {
    const at = seat(r, i);
    (r === 1 ? rise : crowd).with(whole(critterOf(kit, kind, { ...o, sits: true })), at, 0.08 * ((i * 7 + r * 3) % 3) - 0.08, 0.8);
    if (!r) hats.with(hatOf(kit, "top", black), [at[0], at[1] + 0.8 * (0.172 + 0.148), at[2]], 0, 0.85);
  }));
  const [cheer, fly] = [scene.part({ pivot: P }), scene.part({ pivot: P })];
  scene.put(crowd, P, stand);
  scene.put(rise, P, { ...stand, part: cheer });
  scene.put(hats, P, { ...stand, part: fly });
  const roses = burstOf(scene, { speed: 1.5, gravity: 1.2, seconds: 2.6, whole: true }, pictures(["xx.", "xxx", ".xg", "..g"], { x: red, g: made.turf }, Array.from({ length: 11 }, (_, k) => ({ at: [-2.15 + 0.24 * Math.cos(k * 2.1), 0.98 + 0.1 * Math.sin(k * 1.7), -0.42] as Vec3, way: unit([1, 0.56 + 0.16 * Math.sin(k * 2.9), -0.07]), start: k / 11 })), 0.028));

  // ── the caravan, cut open: a pig gets ready before a mirror ──
  const C = CARAVAN;
  const roof = (x: number) => C.high + 0.2 * Math.sqrt(Math.max(0, 1 - ((x - C.x) / (C.w + 0.05)) ** 2));
  const room = (x: number, y: number, z: number) => Math.max(Math.abs(x - C.x) - C.w + 0.06, C.floor + 0.05 - y, y - roof(x) + 0.07, C.z - C.d + 0.05 - z);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - C.x) - C.w, C.floor - y, (y - roof(x)) * 0.85, Math.abs(z - C.z) - C.d, -room(x, y, z)), [C.x, 0.85, C.z], 0.95), (x, y, z, _nx, up, ahead) => {
    if (room(x, y, z) < 0.025 && z < C.z + C.d - 0.012) return up > 0.6 ? { mat: boards, tone: fract(x / 0.09) < 0.14 ? 0.7 : 0.94 } : { mat: pink, tone: fract(x / 0.1) < 0.4 ? 0.66 : 0.8 };
    if (up > 0.35 && y > C.high - 0.02) return { mat: velvet, tone: fract(x / 0.12) < 0.14 ? 0.7 : 1 };
    return ahead > 0.6 && room(x, y, z) < 0.03 ? gilt : { mat: water, tone: fract((x + z) / 0.1) < 0.12 ? 0.7 : 0.96 };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - C.x) - C.w - 0.05, Math.abs(y - roof(x) - 0.012) - 0.022, Math.abs(z - C.z) - C.d - 0.05) * 0.85, [C.x, 1.2, C.z], 0.85), (x, _y, _z, _nx, _up, ahead) => (ahead > 0.6 ? gilt : { mat: velvet, tone: fract(x / 0.12) < 0.14 ? 0.7 : 1 }));
  for (const x of [C.x - 0.38, C.x + 0.38]) scene.put(wheel(kit, 0.19, 0.03, brass, velvet), [x, ground(x, C.z + C.d) + 0.18, C.z + C.d + 0.04], { yaw: Math.PI / 2 });
  for (let k = 0; k < 3; k++) scene.add(box(C.x - C.w - 0.1 - k * 0.1, 0.32 - k * 0.075, C.z + 0.12, 0.06, 0.02, 0.15, 0.004), { mat: wood, tone: 1.1 });
  // A star over the roof.
  const TOP: Vec3 = [C.x, roof(C.x) + 0.16, C.z + 0.2];
  scene.add(shape((x, y, z) => { const [r, a] = [flat(x - TOP[0], y - TOP[1]), Math.atan2(x - TOP[0], y - TOP[1])]; const w = Math.abs(fract(a / (Math.PI * 0.4) + 0.5) - 0.5) * Math.PI * 0.4; return Math.max(r * Math.cos(w) * 0.6 + r * Math.sin(w) * 0.92 - 0.075, Math.abs(z - TOP[2]) - 0.018) * 0.85; }, TOP, 0.14), { mat: moonlight, tone: 1 }, { shadow: false });
  // The mirror with its lamps, the table, the pig in a wig, and dresses on a rail.
  const M: Vec3 = [C.x - 0.36, C.floor + 0.05, C.z - 0.1];
  scene.put(new Thing()
    .add(box(0, 0.12, 0.02, 0.2, 0.016, 0.1, 0.004), { mat: boards, tone: 1.1 })
    .add(together(box(-0.17, 0.055, 0.02, 0.016, 0.055, 0.08, 0.003), box(0.17, 0.055, 0.02, 0.016, 0.055, 0.08, 0.003)), boards)
    .add(tipped(cylinder(0, 0.33, -0.07, 0.165, 0.014, 0.004), [0, 0.33, -0.07], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: blue, tone: fract((x + y) / 0.13) < 0.24 ? 2 : 1.62 }))
    .add(tipped(ring(0, 0.33, -0.055, 0.16, 0.024), [0, 0.33, -0.055], [1, 0, 0], Math.PI / 2), gilt)
    .add(together(cylinder(-0.11, 0.16, 0.04, 0.024, 0.026, 0.004), cylinder(0.12, 0.155, 0.05, 0.03, 0.02, 0.004)), { mat: velvet, tone: 1.3 }), M, { yaw: 0.35 });
  for (let k = 0; k < 9; k++) { const a = -0.55 + (k / 8) * (Math.PI + 1.1); scene.disc({ at: [M[0] + Math.cos(a) * 0.155, M[1] + 0.33 + Math.sin(a) * 0.155, M[2] - 0.02], faces: [0.3, 0, 1], r: 0.021, mat: lit2, light: [1, 1, 0, 0] }); }
  scene.lamp([M[0] + 0.05, M[1] + 0.36, M[2] + 0.18], { reach: 0.95, power: 0.95, group: 1 });
  const PIG: Vec3 = [C.x + 0.1, C.floor + 0.17, C.z + 0.02];
  const wig = new Thing().add(melted(0.02, sphere(0, 0.19, -0.02, 0.09), sphere(-0.055, 0.26, -0.02, 0.058), sphere(0.055, 0.265, -0.02, 0.058), sphere(0, 0.31, -0.02, 0.055), ...[-1, 1].flatMap((s) => [sphere(s * 0.1, 0.12, -0.01, 0.042), sphere(s * 0.108, 0.05, -0.01, 0.036)])), (x, y, z) => ({ mat: paper, tone: noise(x * 34, y * 34, z * 34) > 0.1 ? 0.84 : 1.04 })).add(sphere(0.04, 0.33, 0.035, 0.024), velvet);
  const pig = critterOf(kit, "pig", { fur: pink, coat: blue, sits: true, left: "down", right: "down" });
  scene.put(new Thing().with(pig.body).with(pig.head, pig.neck).with(wig, pig.neck), PIG, { yaw: -0.42, size: 0.98 });
  scene.add(cylinder(PIG[0], C.floor + 0.11, PIG[2], 0.075, 0.06, 0.01), { mat: velvet, tone: 1.1 });
  const PUFF: Vec3 = [PIG[0] - 0.13, PIG[1] + 0.2, PIG[2] + 0.1];
  const puff = scene.part({ pivot: PUFF, axis: [0, 0, 1], swing: 0.08, beats: 5 });
  scene.put(new Thing().add(capsule([0, -0.1, 0], [0.01, -0.02, 0.01], 0.025), blue).add(ellipsoid(0.014, 0.02, 0.012, 0.045, 0.036, 0.034), moonlight), PUFF, { part: puff });
  const powder = scene.burst({ at: [PUFF[0] + 0.05, PUFF[1] + 0.06, PUFF[2] + 0.06], count: 60, mat: [paper, pink], r: 0.034, speed: 0.55, gravity: -0.08, seconds: 1.9, spread: 1.5, wide: 0.05 });
  scene.add(pole([C.x + 0.3, 1.0, C.z - 0.14], [C.x + 0.55, 1.0, C.z - 0.14], 0.0165), gilt);
  [velvet, gold, blue].forEach((mat, i) => scene.add(cone(C.x + 0.34 + i * 0.085, 0.76, C.z - 0.14, 0.07, 0.028, 0.21), (x, y) => ({ mat, tone: y < 0.6 ? 1.3 : 0.9 + 0.2 * Math.cos(x * 90) })));

  // ── the ticket booth, a path with lanterns, and leaves of paper on it ──
  const T: Vec3 = [4.25, ground(4.25, -0.9), -0.9];
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.22, Math.abs(z) - 0.2, -y, y - 0.86, -Math.max(Math.abs(x) - 0.14, Math.abs(y - 0.56) - 0.16, -z)), [0, 0.43, 0], 0.55), (x, y, z) => (Math.abs(x) < 0.16 && Math.abs(y - 0.56) < 0.18 && z > 0.18 ? gilt : { mat: fract(x / 0.11) < 0.5 ? red : cream, tone: 0.96 }))
    .add(shape((x, y, z) => Math.max(flat(x, z) - 0.36 * (1 - (y - 0.86) / 0.3) ** 0.8, 0.86 - y, y - 1.15) * 0.7, [0, 1.0, 0], 0.4), (x, _y, z) => ({ mat: fract((Math.atan2(z, x) / Math.PI) * 4) < 0.5 ? velvet : cream, tone: 1.04 }))
    .add(sphere(0, 1.17, 0, 0.03), gilt)
    .with(whole(critterOf(kit, "mole", { fur: dark, pale: fur, coat: red, hat: ["cap", velvet], left: "front", right: "front" })), [0, 0.3, 0.05], 0, 0.86), T, { yaw: -0.16 });
  band("raccoon", 3.82, -0.62, 0.9, 0.86, { fur: stone, pale: white, coat: gold, left: "front", scarf: red });
  for (const [a, b, n] of [[[-1.8, 1.62, S.arch], [-3.35, 1.02, -1.1], 7], [[1.8, 1.62, S.arch], [3.38, 1.24, -0.8], 6]] as [Vec3, Vec3, number][]) scene.put(kit.string(a, b, n, { sag: 0.2, lights: "lit2", cord: "dark" }));
  for (const [x, y, z] of [[-2.55, 1.2, -0.8], [2.4, 1.3, -0.62]] as Vec3[]) scene.lamp([x, y, z], { reach: 1.1, power: 0.7, group: 1, halo: 0.3 });
  kit.tufts(120, [5.7, 0.72], ground, (x, z) => z < -0.36 && z > -0.62 && Math.abs(x) > 1.95 && Math.abs(x - C.x) > 0.75 && Math.abs(x - STANDS.x) > 0.95, { mat: "grass", flowers: [red], often: 0 });

  // Under water the tadpoles are on their way to see it.
  const tadpoles = (of: [number, number, number][]) => {
    const t = new Thing();
    for (const [x, y, s] of of) t.with(new Thing()
      .add(ellipsoid(0, 0, 0, 0.066, 0.052, 0.05), (_x, Y) => (Y < -0.02 ? { mat: green, tone: 1.2 } : { mat: dark, tone: 1.5 }))
      .add(melted(0.01, pole([-0.05, 0, 0], [-0.13, 0.018, 0], 0.03, 0.02), pole([-0.13, 0.018, 0], [-0.21, -0.008, 0], 0.02, 0.0125)), { mat: dark, tone: 1.3 })
      .disc({ at: [0.036, 0.014, 0.05], faces: [0.2, 0, 1], r: 0.018, mat: white, light: [1, 1, 0, 0] })
      .disc({ at: [0.041, 0.014, 0.056], faces: [0.2, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] }), [x, y, 0], 0, s);
    return t;
  };
  shoal(scene, { through: [[-2.4, -0.36], [-0.8, -0.5], [0.9, -0.32], [2.6, -0.46], [3.1, -0.58], [1.2, -0.54], [-0.6, -0.34], [-2.2, -0.56]], fish: [tadpoles([[0, 0, 1.25], [-0.26, 0.09, 0.95], [-0.3, -0.09, 1]]), tadpoles([[0, 0.05, 0.9], [-0.2, -0.07, 1.05], [-0.36, 0.06, 0.8]])], gap: 0.56, speed: 1.3, laps: 1 });
  scene.put(kit.bubbles(10, 0.036), [-2.36, RIVER.bed + 0.05, 1.24]);
  scene.put(kit.bubbles(8, 0.03), [3.44, RIVER.bed + 0.05, 1.24]);

  // ── what a touch does ──
  const singer = [star, face, mouth];
  scene.spot("Let the mouse wave her baton", [0, Y + 0.32, Z], 0.24, act.swing(maestro, 2.6, { turn: 0.55 }), act.hop(maestro, 0.5, 0.05), act.swing(bows, 2.4, { move: [0.1, 0.02, 0] }), act.swing(sticks, 2.4, { turn: 0.5 }));
  scene.spot("Powder the pig's nose", [PIG[0], PIG[1] + 0.2, PIG[2] + 0.1], 0.3, act.swing(puff, 1.5, { turn: 0.7, move: [0.05, 0.03, 0] }), act.burst(powder, 0.2));
  scene.spot("Raise or lower the paper moon", MOON, 0.22, act.flip(moon, 1.7, { move: [0, -0.44, 0] }));
  scene.spot("Let the frog's song lift hats", [STAR[0], STAR[1] + 0.42, STAR[2]], 0.3, ...singer.map((p) => act.go(p, 3.8, { move: [0, 0.06, 0] })), act.burst(song, 0.5), act.hop(fly, 1.9, 0.62, { after: 1.0 }));
  scene.spot("Let the ducks dance in tutus", [0.76, S.floor + 0.24, S.acts], 0.36, ...ducks.flatMap((d, i) => [act.hop(d, 0.7, 0.12, { after: i * 0.22 }), act.spin(d, 1.3, 2, { after: i * 0.22 }), act.hop(d, 0.6, 0.09, { after: 1.5 + i * 0.22 })]));
  scene.spot("Rock the paper sea and ship", [SHIP[0], SHIP[1] + 0.2, SHIP[2]], 0.34, act.swing(boat, 3.2, { turn: 0.34, move: [0, 0.06, 0] }), act.swing(swells[0], 3.2, { move: [0.16, 0.03, 0] }), act.swing(swells[1], 3.2, { move: [-0.16, -0.03, 0] }));
  scene.spot("Throw roses onto the stage", [P[0], P[1] + 0.5, P[2]], 0.6, act.hop(cheer, 0.6, 0.08), act.hop(cheer, 0.6, 0.08, { after: 0.7 }), act.burst(roses, 0.2), ...singer.slice(0, 2).map((p) => act.bow(p, 1.6, [0, -0.07, 0.05], 1.7)));
  scene.spot("Switch the footlights", [[-0.9, S.floor + 0.02, S.front], [0.9, S.floor + 0.02, S.front]], 0.16, act.lamps(0));
  scene.spot("Open or close the curtain", [[-1.2, 1.4, S.arch], [1.2, 1.4, S.arch]], 0.42, ...folds.map(({ part, shut }) => act.flip(part, 1.9, { move: [shut, 0, 0] })));
  made.calls([], []);
  return scene;
}
