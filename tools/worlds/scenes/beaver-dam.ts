import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { critterOf, hatOf, whole } from "../critters";
import { watching } from "../animals";
import { burstOf, leaning } from "../extras";
import { Kit, shadeOf } from "../kit";
import { COLOURS, RIVER, river, shoal } from "../river";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, unit, type Vec3 } from "../shapes";

/** The hill the otters slide down, the way of the slide, the lodge and the dam with its pond. */
const HILL = { x: -2.5, z: -1.2, r: 1.05, high: 0.72 };
const SLIDE: [Vec3, Vec3] = [[-2.62, 0.99, -1.1], [-3.34, 0.05, -0.36]];
const LODGE = { x: -0.42, z: -0.86, w: 1.08, high: 1.36, open: -0.42, back: -1.2, ground: 0.2, floor: 0.7 };
const DAM = { x: 2.3, w: 1.02, z: -0.8, top: 0.62, pond: 0.53 };

export function beaverDam(): Scene {
  const scene = new Scene("beaver-dam", "Beaver dam", { ...COLOURS, metal: "#7F8CA8" });
  scene.about = "Beavers build across a stream and cook in a lodge of sticks, while otters queue for the mud slide.";
  scene.words = "beaver otter dam lodge river autumn fall leaves log crane pond waterfall heron fish birch slide mud bear canoe steamer paddle boat geese forest wood cosy bed soup pillow fight";
  const kit = new Kit(scene, 2203);
  const inHill = (x: number, z: number) => step(1, 0.12, flat(x - HILL.x, z - HILL.z) / HILL.r);
  const byPond = (x: number) => step(DAM.w + 0.5, DAM.w, Math.abs(x - DAM.x));
  const pond = (x: number, z: number) => Math.max(Math.abs(x - DAM.x) - DAM.w + 0.14 + 0.05 * noise(z * 3, 1, 5), z - DAM.z);
  const made = river(scene, kit, {
    hill: (x, z) => HILL.high * inHill(x, z) + 0.44 * byPond(x) * step(-0.56, -1.0, z),
    bay: (x) => 0.36 * step(0.86, 0.5, Math.abs(x - DAM.x)),
    cut: (x, y, z) => Math.max(pond(x, z), DAM.pond - 0.1 - y),
    mirrors: [[-0.5, 1.0, "dark"], [-2.6, 0.55, "turf"], [-4.5, 0.6, "orange"], [3.6, 0.5, "red"], [4.9, 0.5, "gold"]],
    trees: [[-4.35, -1.35, 1.5, 0.52, "orange", "gold"], [-5.2, -0.95, 1.1, 0.4, "red", "orange"], [-3.75, -1.75, 1.35, 0.42, "pine"], [-1.55, -1.7, 1.55, 0.5, "gold", "orange"], [0.86, -1.6, 1.7, 0.5, "red", "orange"], [4.12, -1.4, 1.45, 0.5, "gold", "orange"], [4.75, -1.75, 1.3, 0.42, "pine"], [5.15, -1.0, 1.25, 0.44, "orange", "red"]],
    weed: [[-4.6, 0.42], [-3.1, 0.3], [-0.9, 0.46], [1.35, 0.34], [2.9, 0.44], [4.9, 0.3]],
    stones: [[-3.7, 0.16], [-1.9, 0.11], [0.4, 0.17], [2.2, 0.12], [3.9, 0.2]],
  });
  const { ground, fur, cream, red, gold, wood, dark, stone, soil, foam, white, brass, black, river: water, lit2 } = made;
  // What is under a roof gets little of the daylight, so it shines a little by itself.
  const inside = kit.mat("planks inside", { surface: "wall", gain: 0.8, glow: 0.56, grain: 0.05 });
  const indoors = kit.mat("fur indoors", { surface: "wood", gain: 1.12, glow: 0.62, grain: 0.05 });
  const quilt = kit.mat("quilt", { surface: "cloth", gain: 0.98, glow: 0.62, grain: 0.04 });
  const linen = kit.mat("linen", { surface: "snow", gain: 0.94, glow: 0.66, grain: 0.03 });
  const young = kit.mat("young fur", { surface: "wood", gain: 1.5, glow: 0.34, grain: 0.08 });
  const mud = kit.mat("mud", { surface: "wood", gain: 0.92, glow: 0.12, grain: 0.05 });

  // ── the otters' slide ──
  const [top, foot] = SLIDE;
  const down = unit([0, 1, 2].map((k) => foot[k] - top[k]) as Vec3);
  const lift = (p: Vec3, by: number): Vec3 => [p[0], p[1] + by, p[2]];
  const trough = capsule(lift(top, -0.05), lift(foot, -0.04), 0.155);
  const groove = capsule(lift(top, 0.1), lift(foot, 0.11), 0.165);
  scene.add(shape((x, y, z) => Math.max(trough.dist(x, y, z), -groove.dist(x, y, z)), trough.centre, trough.reach), (x, y, z, _nx, up) => ({ mat: mud, tone: up > 0.35 && fract((x - z) * 2.1 + 0.4 * noise(x * 6, y * 6, z * 6)) < 0.2 ? 1.75 : 1.05 + 0.1 * noise(x * 9, y * 9, z * 9) }));
  const otter = (o: Parameters<typeof critterOf>[2]) => critterOf(kit, "otter", { pale: cream, ...o });
  scene.put(whole(otter({ fur, scarf: red, left: "up" })), [-2.36, ground(-2.36, -1.32), -1.32], { yaw: -0.35, size: 0.86 });
  scene.put(whole(otter({ fur: young, right: "side" })), [-2.36, ground(-2.36, -0.78) - 0.01, -0.78], { yaw: -0.6, size: 0.7 });
  const NEXT: Vec3 = [top[0] + 0.03, top[1] - 0.015, top[2]];
  const ready = scene.part({ pivot: NEXT });
  const slider = otter({ fur, sits: true, left: "up", right: "up" });
  scene.put(whole(slider), NEXT, { yaw: -0.75, size: 0.8, part: ready });
  const MID = [0, 1, 2].map((k) => (top[k] + foot[k]) / 2) as Vec3;
  const slides = scene.part({ away: true, pivot: MID });
  scene.put(leaning(new Thing().with(whole(slider), [0, 0, 0], -0.75, 0.8), [down[2], 0, -down[0]], -0.4), [MID[0], MID[1] + 0.06, MID[2]], { part: slides });
  const HALF = [0, 1, 2].map((k) => ((foot[k] - top[k]) / 2) * 1.32) as Vec3;
  const plunge = scene.burst({ at: [foot[0] - 0.12, 0.04, -0.2], count: 80, mat: [foam, water], r: 0.026, speed: 1.5, gravity: 4, seconds: 1.2, spread: 0.55, wide: 0.09 });
  // One floats on its back with a shell on its belly.
  scene.put(new Thing()
    .add(melted(0.03, capsule([-0.16, 0, 0], [0.15, 0, 0], 0.062), ellipsoid(-0.25, 0.03, 0, 0.066, 0.06, 0.062), pole([0.15, 0, 0], [0.36, 0.02, 0.02], 0.042, 0.018)), (x, y) => (y > 0.03 && x < 0.16 ? cream : fur))
    .add(together(capsule([-0.1, 0.05, 0.05], [-0.03, 0.085, 0.02], 0.02), capsule([-0.1, 0.05, -0.05], [-0.03, 0.085, -0.02], 0.02)), fur)
    .add(ellipsoid(-0.01, 0.1, 0, 0.036, 0.022, 0.032), red)
    .disc({ at: [-0.262, 0.078, 0.034], faces: [0, 0.5, 1], r: 0.011, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [-0.3, 0.052, 0.034], faces: [0, 0.5, 1], r: 0.012, mat: black, light: [1, 1, 0, 0] }), [-2.5, 0.03, -0.14], { part: scene.part({ move: [0.03, 0.012, 0], beats: 6 }) });

  // ── a birch, gnawed nearly through ──
  const B: Vec3 = [-1.96, ground(-1.96, -0.44), -0.44];
  const falls = scene.part({ pivot: [B[0] - 0.03, B[1] + 0.11, B[2]], axis: [0, 0, 1] });
  const bark = (x: number, y: number, z: number) => (fract(y / 0.085 + 0.4 * noise(x * 9, y * 4, z * 9)) < 0.2 && noise(x * 14, y * 7, z * 14) > -0.05 ? { mat: black, tone: 1.9 } : { mat: white, tone: 0.96 });
  scene.put(new Thing().add(cylinder(0, 0.03, 0, 0.066, 0.07, 0.01), bark).add(shape((x, y, z) => Math.max(flat(x, z) - 0.02 - 0.9 * Math.max(0, 0.13 - y), 0.08 - y, y - 0.13), [0, 0.1, 0], 0.08), young), B);
  const birch = new Thing()
    .add(melted(0.03, pole([0, 0.2, 0], [0.02, 0.8, 0], 0.058, 0.04), pole([0.02, 0.8, 0], [-0.02, 1.2, 0.02], 0.04, 0.02), pole([0.02, 0.72, 0], [0.2, 1.0, 0.03], 0.024, 0.014), pole([0.01, 0.84, 0], [-0.18, 1.06, -0.03], 0.024, 0.014)), bark)
    .add(shape((x, y, z) => Math.max(flat(x, z) - 0.014 - 0.62 * Math.max(0, y - 0.13), 0.12 - y, y - 0.21), [0, 0.17, 0], 0.09), young);
  for (let k = 0; k < 250; k++) { const [a, u] = [k * 2.4, Math.sqrt((k + 0.5) / 250)]; const y = 0.86 + 0.5 * kit.rnd(); const out = 0.27 * u * Math.sin(Math.PI * clamp((y - 0.72) / 0.74, 0, 1)); birch.disc({ at: [0.05 + Math.cos(a) * out * 1.1, y, Math.sin(a) * out], faces: [Math.cos(a) * 0.5, 0.5, 0.7], r: kit.between(0.022, 0.034), mat: gold, tone: 0.9 + 0.4 * kit.rnd() }); }
  scene.put(birch, B, { part: falls });
  scene.put(whole(critterOf(kit, "beaver", { fur, pale: cream, left: "front", right: "front" })), [B[0] + 0.25, ground(B[0] + 0.25, -0.38), -0.38], { yaw: -1.0, size: 0.84 });
  const flutter = scene.burst({ at: [B[0] - 0.95, B[1] + 0.12, B[2]], count: 60, mat: gold, r: 0.024, speed: 1.0, gravity: 1.2, seconds: 2.2, spread: 0.9, wide: 0.24 });

  // ── the lodge, cut open: a heap of sticks with two floors in it ──
  const L = LODGE;
  // Rounder than a tent and squarer than a ball, so that there is room under its roof.
  const dome = (w: number, h: number, d: number) => shape((x, y, z) => (((Math.abs(x - L.x) / w) ** 2.8 + (Math.max(0, y - 0.08) / h) ** 2.8 + (Math.abs(z - L.z) / d) ** 2.8) ** (1 / 2.8) - 1) * 0.8, [L.x, 0.7, L.z], 1.5);
  const [heap, hollow] = [dome(L.w, L.high, 0.84), dome(L.w - 0.13, L.high - 0.13, 1.8)];
  const rooms = (x: number, y: number, z: number) => Math.max(hollow.dist(x, y, z), 0.13 - y, L.back - z);
  const sticks = (x: number, y: number, z: number) => {
    const [a, b] = [fract((x * 1.1 + y * 1.9 + z) * 6.3 + 0.5 * noise(x * 2, y * 2, z * 2)), fract((x * 1.6 - y * 1.2 - z) * 5.1)];
    return a < 0.24 ? { mat: dark, tone: 0.8 } : b < 0.22 ? { mat: young, tone: 0.74 } : { mat: wood, tone: 0.86 + 0.14 * noise(x * 7, y * 7, z * 7) };
  };
  scene.add(shape((x, y, z) => Math.max(heap.dist(x, y, z) + 0.035 * noise(x * 6, y * 6, z * 6), z - L.open, 0.05 - y, -rooms(x, y, z)) * 0.8, [L.x, 0.7, L.z], 1.35), (x, y, z, _nx, up, ahead) => {
    if (rooms(x, y, z) < 0.03 && z < L.open - 0.02) return up > 0.6 ? { mat: inside, tone: 0.9 } : { mat: inside, tone: fract(x / 0.13) < 0.12 ? 0.66 : 0.92 - 0.16 * step(0.5, 0.1, up + 1) };
    // The ends of the sticks show where it is cut open.
    if (ahead > 0.6) return { mat: shadeOf(Math.floor(x / 0.05), Math.floor(y / 0.05)) > 0.5 ? young : dark, tone: 0.86 };
    return sticks(x, y, z);
  });
  for (let k = 0; k < 46; k++) {
    const [a, u] = [kit.between(-0.15, Math.PI + 0.15), kit.between(-0.9, 0.35)];
    const p: Vec3 = [L.x + Math.cos(a) * (L.w + 0.02) * Math.cos(u * 0.6), 0.1 + Math.abs(Math.sin(a)) * (L.high + 0.02) * Math.cos(u * 0.8), L.z + 0.5 * u];
    if (p[2] > L.open - 0.06 || p[1] < 0.14) continue;
    const lean = kit.between(-0.7, 0.7) + (p[0] > L.x ? 0.6 : -0.6);
    const way: Vec3 = [Math.cos(lean + Math.PI / 2), Math.sin(lean + Math.PI / 2), kit.between(-0.2, 0.3)];
    const long = kit.between(0.12, 0.24);
    scene.add(pole([p[0] - way[0] * long, p[1] - way[1] * long, p[2] - way[2] * long], [p[0] + way[0] * long, p[1] + way[1] * long, p[2] + way[2] * long], 0.026, 0.02), k % 3 ? wood : young, { shadow: false });
  }
  const F = L.floor;
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - F) - 0.026, hollow.dist(x, y, z) - 0.02, z - L.open - 0.01, L.back - z, -Math.max(Math.abs(x - L.x - 0.08) - 0.11, z + 0.78)), [L.x, F, -0.8], 1.15), (x, _y, _z, _nx, up) => ({ mat: inside, tone: up > 0.5 ? (fract(x / 0.13) < 0.12 ? 0.7 : 1) : 0.8 }));
  for (const dx of [-0.005, 0.165]) scene.add(pole([L.x + dx, 0.12, -0.95], [L.x + dx, F + 0.24, -1.04], 0.017), young);
  for (let y = 0.2; y < F + 0.2; y += 0.1) scene.add(pole([L.x - 0.005, y, -0.96], [L.x + 0.165, y, -0.96], 0.0165), young);

  // Below: two young ones in a wide bed, each with a pillow, and a laid table.
  const G = L.ground;
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - G + 0.03) - 0.03, hollow.dist(x, y, z) - 0.03, z - L.open - 0.01, L.back - z), [L.x, G, -0.8], 1.15), (x, _y, _z, _nx, up) => ({ mat: inside, tone: up > 0.5 ? (fract(x / 0.13) < 0.12 ? 0.62 : 0.88) : 0.7 }));
  const BED: Vec3 = [L.x - 0.5, G, -0.68];
  scene.put(new Thing()
    .add(together(box(-0.3, 0.11, 0, 0.018, 0.11, 0.15, 0.006), box(0.3, 0.08, 0, 0.018, 0.08, 0.15, 0.006), box(0, 0.045, 0, 0.3, 0.02, 0.14, 0.006)), young)
    .add(box(0, 0.083, 0, 0.28, 0.026, 0.135, 0.016), linen)
    .add(box(0.06, 0.1, 0, 0.22, 0.026, 0.142, 0.016), (x, y) => ({ mat: quilt, tone: fract(x / 0.1) < 0.5 || y < 0.086 ? 0.84 : 1.08 })), BED);
  const kids = [-0.13, 0.14].map((x, i) => {
    const at: Vec3 = [BED[0] + x, BED[1] + 0.12, BED[2] + 0.02];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.05, beats: 5 + i });
    const kid = whole(critterOf(kit, "beaver", { fur: indoors, pale: cream, sits: true, coat: i ? gold : linen, left: i ? "front" : "up", right: i ? "up" : "front" }));
    scene.put(kid.add(ellipsoid(i ? -0.17 : 0.17, 0.3, 0.05, 0.085, 0.055, 0.035), linen), at, { size: 0.64, yaw: i ? -0.3 : 0.3, part });
    return part;
  });
  const down1 = scene.burst({ at: [BED[0], BED[1] + 0.22, -0.5], count: 80, mat: white, r: 0.017, speed: 0.8, gravity: 0.7, seconds: 2.6, spread: 1.4, wide: 0.14 });
  const T: Vec3 = [L.x + 0.46, G, -0.64];
  scene.put(new Thing()
    .add(cylinder(0, 0.17, 0, 0.2, 0.018, 0.008), { mat: young, tone: 1.05 })
    .add(pole([0, 0, 0], [0, 0.16, 0], 0.04, 0.03), wood)
    .add(together(cylinder(-0.09, 0.2, 0.05, 0.04, 0.014, 0.006), cylinder(0.1, 0.2, 0.05, 0.04, 0.014, 0.006)), linen)
    .add(cylinder(0.01, 0.22, -0.04, 0.062, 0.032, 0.01), (_x, y) => (y > 0.238 ? quilt : linen))
    .add(sphere(0.01, 0.266, -0.04, 0.016), quilt), T);
  scene.put(whole(critterOf(kit, "beaver", { fur: indoors, pale: linen, sits: true, coat: gold, left: "front", right: "down", scarf: quilt })), [T[0] + 0.24, G + 0.12, T[2] - 0.05], { yaw: -0.5, size: 0.8 });
  scene.add(cylinder(T[0] + 0.24, G + 0.06, T[2] - 0.05, 0.075, 0.06, 0.01), wood);

  // Above: the stove with its soup, the cook, and somebody with a book.
  const S: Vec3 = [L.x - 0.5, F + 0.026, -0.72];
  scene.put(new Thing()
    .add(box(0, 0.105, 0, 0.13, 0.085, 0.1, 0.02), (x, y, z) => (z > 0.09 && Math.abs(x) < 0.07 && Math.abs(y - 0.09) < 0.036 ? kit.mat("ember") : { mat: black, tone: z > 0.09 && Math.abs(x) < 0.09 && Math.abs(y - 0.09) < 0.054 ? 2.6 : 1.7 }))
    .add(together(...[-0.09, 0.09].map((x) => pole([x, 0, 0.06], [x, 0.03, 0.06], 0.018))), black)
    .add(cylinder(0.02, 0.24, 0.01, 0.08, 0.05, 0.012), { mat: stone, tone: 1.3 })
    .add(cylinder(0.02, 0.29, 0.01, 0.066, 0.006, 0.003), made.orange)
    .lamp([0, 0.1, 0.2], { reach: 0.6, power: 1.0, group: 1 }), S);
  const PIPE: Vec3 = [S[0] - 0.09, 1.3, S[2] - 0.06];
  scene.add(together(pole([PIPE[0], S[1] + 0.18, PIPE[2]], [PIPE[0], PIPE[1] - 0.1, PIPE[2]], 0.028), cylinder(PIPE[0], PIPE[1], PIPE[2], 0.034, 0.12, 0.006), cylinder(PIPE[0], PIPE[1] + 0.13, PIPE[2], 0.05, 0.018, 0.006)), { mat: black, tone: 1.8 });
  scene.put(kit.smoke(60, "foam", 0.034), [PIPE[0], PIPE[1] + 0.17, PIPE[2]]);
  scene.put(whole(critterOf(kit, "beaver", { fur: indoors, pale: cream, coat: linen, legs: quilt, hat: ["chef", linen], left: "down", right: "front" })), [S[0] + 0.28, F + 0.026, S[2] + 0.08], { yaw: -0.4, size: 0.82 });
  const POT: Vec3 = [S[0] + 0.02, S[1] + 0.29, S[2] + 0.03];
  const ladle = scene.part({ pivot: POT, axis: [0, 0, 1], swing: 0.14, beats: 9 });
  scene.put(new Thing().add(pole([0, -0.02, 0], [0.09, 0.15, 0.04], 0.0165), gold).add(sphere(0.09, 0.15, 0.04, 0.022), gold), POT, { part: ladle });
  const cloud = scene.burst({ at: [POT[0], POT[1] + 0.03, POT[2]], count: 40, mat: linen, r: 0.032, speed: 0.36, gravity: -0.2, seconds: 1.9, spread: 0.6, wide: 0.05 });
  const CHAIR: Vec3 = [L.x + 0.44, F + 0.026, -0.66];
  scene.put(new Thing().add(melted(0.03, box(0, 0.09, 0, 0.12, 0.06, 0.1, 0.03), box(0, 0.2, -0.1, 0.12, 0.17, 0.035, 0.03), box(-0.13, 0.14, 0, 0.032, 0.09, 0.1, 0.02), box(0.13, 0.14, 0, 0.032, 0.09, 0.1, 0.02)), (x, y) => ({ mat: quilt, tone: fract((x + y) / 0.07) < 0.2 ? 0.8 : 1 })), CHAIR, { yaw: -0.25 });
  scene.put(whole(critterOf(kit, "beaver", { fur: indoors, pale: cream, sits: true, coat: linen, left: "front", right: "front" })), [CHAIR[0], CHAIR[1] + 0.15, CHAIR[2] + 0.02], { yaw: -0.25, size: 0.72 });
  scene.put(new Thing().add(together(tipped(box(-0.045, 0, 0, 0.045, 0.055, 0.008, 0.003), [0, 0, 0], [0, 1, 0], 0.35), tipped(box(0.045, 0, 0, 0.045, 0.055, 0.008, 0.003), [0, 0, 0], [0, 1, 0], -0.35)), (x) => (Math.abs(x) < 0.008 ? quilt : gold)), [CHAIR[0] - 0.02, CHAIR[1] + 0.24, CHAIR[2] + 0.13], { yaw: -0.25 });
  for (const [x, y, z] of [[L.x - 0.02, 0.56, -0.6], [L.x + 0.06, 1.16, -0.62]] as const) {
    scene.add(together(sphere(x, y, z, 0.04), pole([x, y + 0.04, z], [x, y + 0.14, z], 0.012)), (_x, Y) => (Y < y + 0.038 ? lit2 : black), { shadow: false });
    scene.lamp([x, y, z + 0.06], { reach: 1.15, power: 1.0, group: 1 });
  }
  // Jars and books on shelves along the back wall.
  for (const [x, y, n] of [[L.x + 0.3, 0.5, 6], [L.x - 0.16, F + 0.3, 5]] as const) {
    scene.add(box(x + n * 0.024, y, L.back + 0.05, n * 0.03 + 0.02, 0.012, 0.05, 0.003), young);
    for (let i = 0; i < n; i++) scene.add(box(x + i * 0.054, y + 0.045, L.back + 0.05, 0.021, 0.026 + 0.012 * shadeOf(i, x), 0.022, 0.006), [quilt, gold, made.turf, linen][(i + n) % 4], { shadow: false });
  }

  // ── the dam, with the pond behind it ──
  const D = DAM;
  const GATE = { x: D.x - 0.1, w: 0.17 };
  const SPILL = { x: D.x + 0.52, w: 0.17 };
  const gap = (x: number, y: number) => Math.min(Math.max(Math.abs(x - GATE.x) - GATE.w, 0.2 - y), Math.max(Math.abs(x - SPILL.x) - SPILL.w, D.pond - 0.02 - y));
  const logs = Array.from({ length: 5 }, (_, k) => 0.12 + k * 0.105);
  scene.add(shape((x, y, z) => Math.max(Math.min(...logs.map((up, k) => flat(y - up, z - D.z - 0.1 + k * 0.022) - 0.062)), Math.abs(x - D.x) - D.w - 0.06 * noise(Math.round(y / 0.105) * 7, 1, 1), -gap(x, y)) * 0.9, [D.x, 0.34, D.z], D.w + 0.4), (x, y, z, nx) => (Math.abs(nx) > 0.7 ? { mat: young, tone: fract(flat(y - 0.12 - Math.round((y - 0.12) / 0.105) * 0.105, z) / 0.02) < 0.4 ? 0.8 : 1.05 } : { mat: wood, tone: 0.92 + 0.2 * shadeOf(Math.round((y - 0.12) / 0.105), 3) + 4.6 * (y - 0.12 - Math.round((y - 0.12) / 0.105) * 0.105) - (fract(x / 0.62 + 0.3 * Math.round((y - 0.12) / 0.105)) < 0.03 ? 0.4 : 0) }));
  for (const x of [D.x - 0.98, D.x - 0.62, D.x - 0.32, D.x + 0.12, D.x + 0.3, D.x + 0.74, D.x + 0.98]) scene.add(together(pole([x, 0.0, D.z + 0.2], [x + 0.02, D.top + 0.1, D.z + 0.07], 0.034, 0.03)), { mat: dark, tone: 1.3 });
  scene.add(box(D.x, D.top + 0.012, D.z - 0.06, D.w + 0.06, 0.018, 0.12, 0.006), (x) => (Math.abs(x - SPILL.x) < SPILL.w - 0.02 ? null : { mat: young, tone: fract(x / 0.1) < 0.12 ? 0.62 : 0.9 + 0.12 * shadeOf(Math.floor(x / 0.1)) }));
  for (let k = 0; k < 9; k++) { const x = D.x + kit.between(-1.1, 1.1); if (gap(x, 0.45) < 0.12) continue; const w = kit.between(-0.2, 0.2); scene.add(pole([x - w, kit.between(0.0, 0.3), D.z + 0.24], [x + w, kit.between(0.42, 0.7), D.z + 0.12], 0.02, 0.0165), k % 3 ? wood : young, { shadow: false }); }
  scene.add(shape((x, y, z) => Math.max(pond(x, z), y - D.pond, 0.2 - y, -2 - z), [D.x, 0.4, -1.3], 1.4), (x, _y, z, _nx, up) => (up < 0.4 ? (z > D.z - 0.03 ? { mat: water, tone: 0.9 } : null) : { mat: water, tone: fract(z / 0.17 + 0.6 * noise(x, 1, z * 2)) < 0.2 ? 1.36 : 1.0 }), { moves: DISC.glint, shadow: false });
  scene.air.fall = [0.17, 0.52, 16];
  for (let k = 0; k < 190; k++) scene.disc({ at: [SPILL.x + kit.between(-SPILL.w, SPILL.w) * 0.94, D.pond + 0.03, D.z + 0.1], faces: [0, 0.2, 1], r: kit.between(0.018, 0.03), mat: k % 3 ? water : foam, tone: k % 3 ? 1.25 : 1, moves: DISC.fall, start: k / 190, light: [1, 0.8, 0.2, 0] });
  for (let k = 0; k < 40; k++) scene.disc({ at: [SPILL.x + kit.between(-0.24, 0.24), 0.02, -0.52 + kit.between(-0.07, 0.1)], faces: [0, 1, 0.3], r: kit.between(0.014, 0.028), mat: foam, moves: DISC.wave, light: [1, 0.9, 0, 0] });
  const gate = scene.part({ pivot: [GATE.x, 0.4, D.z + 0.13] });
  scene.add(box(GATE.x, 0.42, D.z + 0.13, GATE.w + 0.03, 0.25, 0.02, 0.005), (x, y) => (Math.abs(y - 0.3) < 0.02 || Math.abs(y - 0.56) < 0.02 ? { mat: black, tone: 2 } : { mat: red, tone: fract((x - GATE.x) / 0.085) < 0.14 ? 0.7 : 0.96 }), { part: gate });
  const flood = burstOf(scene, { speed: 0.62, gravity: 1.5, seconds: 2.5 }, Array.from({ length: 260 }, (_, k) => ({ at: [GATE.x + kit.between(-GATE.w, GATE.w), 0.2 + 0.26 * kit.rnd(), D.z + 0.17] as Vec3, faces: unit([kit.between(-0.12, 0.12), 0.05, 1]), r: kit.between(0.02, 0.036), mat: k % 3 ? water : foam, tone: k % 3 ? 1.3 : 1, start: k / 260 })));

  // The crane on the dam: a mast, an arm, and a log on its rope.
  const C: Vec3 = [D.x - 0.84, D.top, D.z - 0.12];
  scene.add(together(pole(C, [C[0], C[1] + 0.98, C[2]], 0.036, 0.03), pole([C[0] - 0.02, C[1] + 0.5, C[2] - 0.02], [C[0] - 0.02, C[1] + 0.8, C[2] - 0.06], 0.03)), { mat: wood, tone: 1.08 });
  const arm = scene.part({ pivot: [C[0], C[1] + 0.785, C[2]], axis: [0, 0, 1] });
  scene.add(together(pole([C[0] - 0.2, C[1] + 0.72, C[2] + 0.04], [C[0] + 0.82, C[1] + 1.05, C[2] + 0.02], 0.026), pole([C[0] + 0.02, C[1] + 0.98, C[2] + 0.04], [C[0] + 0.52, C[1] + 0.97, C[2] + 0.03], 0.0165)), { mat: wood, tone: 1.12 }, { part: arm });
  scene.add(box(C[0] - 0.24, C[1] + 0.68, C[2] + 0.04, 0.07, 0.07, 0.06, 0.02), stone, { part: arm });
  const HOOK: Vec3 = [C[0] + 0.8, D.top + 0.2, C[2] + 0.02];
  const hangs = scene.part({ pivot: HOOK, axis: [0, 0, 1], swing: 0.05, beats: 4 });
  scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.062, 0.21, 0.008), [0, 0, 0], [0, 0, 1], Math.PI / 2 + 0.08), (x, _y, _z, nx) => (Math.abs(nx) > 0.7 ? { mat: young, tone: 1.1 } : { mat: wood, tone: fract(x / 0.14) < 0.1 ? 0.7 : 1.02 })), HOOK, { part: hangs });
  for (let y = HOOK[1] + 0.07; y < C[1] + 1.03; y += 0.0135) scene.disc({ at: [HOOK[0], y, HOOK[2]], faces: [0, 0.1, 1], r: 0.0105, mat: cream, moves: DISC.part + hangs, light: [1, 0.8, 0, 0] });
  const CRANK: Vec3 = [C[0] + 0.02, C[1] + 0.22, C[2] + 0.1];
  const crank = scene.part({ pivot: CRANK, axis: [0, 0, 1] });
  scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.052, 0.05, 0.006), [0, 0, 0], [1, 0, 0], Math.PI / 2), { mat: cream, tone: 0.8 }).add(together(pole([0, 0, 0.06], [0.1, 0.03, 0.06], 0.0165), pole([0.1, 0.03, 0.05], [0.1, 0.03, 0.11], 0.0165)), { mat: black, tone: 1.6 }), CRANK, { part: crank });
  const mate = (at: Vec3, yaw: number, size: number, o: Omit<Parameters<typeof critterOf>[2], "fur">, hard: number) => {
    const b = critterOf(kit, "beaver", { fur, pale: cream, ...o });
    return watching(scene, { ...b, head: b.head.with(hatOf(kit, "cap", hard), [0, 0.155, -0.006]) }, at, { yaw, size, most: 0.8 });
  };
  mate([C[0] + 0.24, D.top + 0.03, C[2] + 0.14], -0.5, 0.8, { left: "front", right: "front", coat: made.turf }, brass);

  // The one in charge stands on the bank with the plan, and slaps its tail when something goes wrong.
  const BOSS: Vec3 = [0.98, ground(0.98, -0.5), -0.5];
  mate(BOSS, 0.12, 1.08, { left: "front", right: "side", coat: red }, brass);
  scene.put(new Thing().add(tipped(box(0, 0, 0, 0.09, 0.066, 0.006, 0.002), [0, 0, 0], [1, 0, 0], -0.5), (x, y) => (Math.abs(x) < 0.07 && Math.abs(y) < 0.05 && (fract(x / 0.04) < 0.3 || fract(y / 0.04) < 0.3) ? { mat: water, tone: 1.2 } : white)), [BOSS[0] + 0.08, BOSS[1] + 0.21, BOSS[2] + 0.17]);
  const TAIL: Vec3 = [BOSS[0] - 0.1, BOSS[1] + 0.1, BOSS[2] - 0.02];
  const tail = scene.part({ pivot: TAIL, axis: [0, 0, 1], swing: 0.05, beats: 3 });
  scene.put(new Thing().add(tipped(ellipsoid(-0.17, 0, 0, 0.155, 0.02, 0.078), [0, 0, 0], [0, 0, 1], -0.45), (x, _y, z) => ({ mat: dark, tone: fract((x + z) / 0.045) < 0.3 || fract((x - z) / 0.045) < 0.3 ? 0.9 : 1.6 })), TAIL, { part: tail });
  const dust = scene.burst({ at: [BOSS[0] - 0.28, BOSS[1] + 0.03, BOSS[2] + 0.04], count: 34, mat: [gold, soil, made.orange], r: 0.024, speed: 1.05, gravity: 2.6, seconds: 1.2, spread: 1.1, wide: 0.08 });

  // Lanterns along the dam.
  scene.put(kit.string([C[0], D.top + 0.56, D.z - 0.06], [D.x + 1.0, D.top + 0.42, D.z + 0.06], 7, { sag: 0.14, lights: "lit", cord: "dark" }));
  scene.add(pole([D.x + 1.0, D.top, D.z + 0.04], [D.x + 1.0, D.top + 0.46, D.z + 0.06], 0.022), wood);
  for (const x of [D.x - 0.3, D.x + 0.2, D.x + 0.7]) scene.lamp([x, D.top + 0.32, D.z + 0.12], { reach: 0.95, power: 0.9, halo: 0.3 });

  // ── a heron on a stone at the water's edge ──
  const H: Vec3 = [3.44, 0.0, -0.36];
  scene.put(kit.boulder(0.17, 9, { mat: stone, moss: made.turf, flat: 0.8 }), [H[0], -0.02, H[2] - 0.06]);
  scene.put(new Thing()
    .add(together(pole([-0.02, 0.1, 0], [-0.02, 0.42, 0], 0.0165), pole([0.03, 0.1, -0.02], [0.03, 0.42, -0.02], 0.0165)), { mat: brass, tone: 0.9 })
    .add(melted(0.04, ellipsoid(0.03, 0.5, 0, 0.145, 0.082, 0.075), ellipsoid(0.14, 0.46, 0, 0.08, 0.04, 0.045)), (x, y) => ({ mat: x > 0.16 ? black : stone, tone: x > 0.16 ? 1.8 : y > 0.5 ? 1.25 : 1.06 })), H);
  const NECK: Vec3 = [H[0] - 0.09, H[1] + 0.52, H[2]];
  const neck = scene.part({ pivot: NECK, axis: [0, 0, 1], swing: 0.06, beats: 3 });
  scene.put(new Thing()
    .add(melted(0.02, pole([0, 0, 0], [-0.075, 0.12, 0], 0.034, 0.026), pole([-0.075, 0.12, 0], [-0.03, 0.25, 0], 0.026, 0.022), ellipsoid(-0.055, 0.29, 0, 0.05, 0.034, 0.032)), (x, y) => (y > 0.305 && x > -0.075 ? { mat: black, tone: 1.6 } : { mat: white, tone: 1 }))
    .add(pole([-0.1, 0.285, 0], [-0.26, 0.262, 0], 0.019, 0.009), brass)
    .add(pole([-0.02, 0.31, 0], [0.09, 0.27, 0], 0.012, 0.008), { mat: black, tone: 1.6 })
    .disc({ at: [-0.075, 0.297, 0.034], faces: [0, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] }), NECK, { part: neck });
  const CATCH: Vec3 = [NECK[0] - 0.25, NECK[1] + 0.26, NECK[2] + 0.02];
  const caught = scene.part({ away: true, pivot: CATCH, axis: [0, 0, 1] });
  scene.put(new Thing().add(ellipsoid(0, -0.03, 0, 0.03, 0.075, 0.02), white).add(shape((x, y, z) => Math.max(Math.abs(z) - 0.01, Math.abs(x) - (-y - 0.08) * 0.8, y + 0.09, -y - 0.15), [0, -0.12, 0], 0.07), made.orange), CATCH, { part: caught });
  const dip = scene.burst({ at: [H[0] - 0.44, 0.03, H[2] + 0.12], count: 26, mat: foam, r: 0.019, speed: 0.9, gravity: 3, seconds: 0.9, spread: 0.6 });

  // A pile of wood, toadstools and a lamp on the way to the next place.
  for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]]) scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.07, 0.24, 0.008), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => (nz > 0.6 ? { mat: young, tone: fract(flat(x, y) / 0.026) < 0.4 ? 0.8 : 1.1 } : { mat: dark, tone: 1.3 })), [4.1 + i * 0.145, 0.2 + j * 0.125, -0.72]);
  for (const [x, z, h] of [[-3.95, -0.5, 0.2], [-3.82, -0.62, 0.13], [4.85, -0.5, 0.17], [-5.0, -0.45, 0.14]]) scene.put(kit.mushroom(h, h * 0.62, { cap: "cloth" }), [x, ground(x, z), z]);
  kit.tufts(150, [5.7, 0.72], ground, (x, z) => z < -0.36 && z > -0.62 && Math.abs(x - D.x) > 1.2 && Math.abs(x + 3.3) > 0.3, { mat: "grass", often: 0 });

  // Under water a beaver swims ahead of her two young ones.
  const swimmer = (coat: number, size: number) => new Thing().with(new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.15, 0.072, 0.07), ellipsoid(0.17, 0.018, 0, 0.07, 0.058, 0.058)), (x, y) => (y < -0.03 ? cream : { mat: coat, tone: x > 0.1 ? 1.05 : 1 }))
    .add(together(ellipsoid(-0.24, -0.005, 0, 0.11, 0.02, 0.06), ellipsoid(-0.24, -0.005, 0, 0.105, 0.036, 0.02)), (x) => ({ mat: dark, tone: fract(x / 0.03) < 0.4 ? 1.1 : 1.7 }))
    .add(together(ellipsoid(0.13, 0.07, 0.04, 0.018, 0.018, 0.01), ellipsoid(0.235, 0.022, 0.01, 0.014, 0.012, 0.02)), dark)
    .add(together(capsule([0.06, -0.05, 0.05], [0.0, -0.1, 0.06], 0.02), capsule([-0.1, -0.05, 0.05], [-0.17, -0.09, 0.05], 0.022)), { mat: coat, tone: 0.9 })
    .disc({ at: [0.188, 0.036, 0.058], faces: [0.3, 0.1, 1], r: 0.012, mat: black, light: [1, 1, 0, 0] })
    .disc({ at: [0.188, 0.047, 0.056], faces: [0.3, 0.1, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] }), [0, 0, 0], 0, size);
  shoal(scene, { through: [[-2.6, -0.42], [-1.2, -0.3], [0.4, -0.46], [2.0, -0.34], [3.0, -0.46], [1.8, -0.56], [0.2, -0.36], [-1.4, -0.52]], fish: [swimmer(fur, 1.15), swimmer(young, 0.66), swimmer(young, 0.6)], gap: 0.42, speed: 1.3, laps: 1 });
  scene.put(kit.bubbles(10, 0.04), [-0.86, RIVER.bed + 0.05, 1.24]);
  scene.put(kit.bubbles(8, 0.03), [2.94, RIVER.bed + 0.05, 1.24]);

  // ── what a touch does ──
  scene.spot("Let the heron catch a fish", [H[0] - 0.05, 0.6, H[2]], 0.34, act.go(neck, 2.6, { turn: 1.75 }), act.go(caught, 1.7, { move: [0, 0.001, 0], after: 2.3 }), act.burst(dip, 0.75));
  scene.spot("Let the beaver slap its tail", [BOSS[0] - 0.05, BOSS[1] + 0.22, BOSS[2]], 0.3, act.go(tail, 0.7, { turn: -0.85 }), act.burst(dust, 0.52), act.hop(ready, 0.4, 0.08, { after: 0.6 }));
  scene.spot("Start a pillow fight in bed", [BED[0], BED[1] + 0.2, BED[2] + 0.1], 0.3, ...kids.flatMap((k, i) => [0, 0.5, 1.0].map((after) => act.hop(k, 0.46, 0.05, { turn: i ? 0.4 : -0.4, after: after + i * 0.2 }))), act.burst(down1, 0.3), act.burst(down1, 1.6));
  scene.spot("Stir the soup on the stove", [S[0] + 0.1, S[1] + 0.24, S[2] + 0.1], 0.26, act.swing(ladle, 2.2, { turn: 0.8 }), act.burst(cloud, 0.4));
  scene.spot("Open the gate in the dam", [GATE.x, 0.4, D.z + 0.15], 0.25, act.go(gate, 4.4, { move: [0, 0.27, 0] }), act.burst(flood, 0.9));
  scene.spot("Switch the lanterns on the dam", [D.x + 0.6, D.top + 0.34, D.z + 0.05], 0.3, act.lamps(0));
  scene.spot("Haul the log up the dam", [HOOK[0] - 0.2, D.top + 0.36, HOOK[2]], 0.36, act.go(arm, 5.4, { turn: 0.34 }), act.go(hangs, 5.4, { move: [-0.13, 0.26, 0] }), act.spin(crank, 2.0, -4), act.spin(crank, 2.0, 4, { after: 3.4 }));
  scene.spot("Fell or raise the gnawed birch", [[B[0], B[1] + 0.25, B[2]], [B[0], B[1] + 1.1, B[2]]], 0.22, act.flip(falls, 1.5, { turn: Math.PI / 2 - 0.03 }), act.burst(flutter, 1.05));
  scene.spot("Send an otter down the slide", [[top[0], top[1] + 0.12, top[2]], [foot[0], foot[1] + 0.1, foot[2]]], 0.26, act.go(ready, 5, { move: [0, -60, 0] }), act.pass(slides, 1.25, HALF, 0.05), act.burst(plunge, 1.05));
  made.calls([], []);
  return scene;
}
