import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

/** Half the city's width and depth. */
const [W, D] = [2.2, 1.62];
/** The middle of the avenue in front, and of the two streets beside the kitten. */
const [AVENUE, SIDE] = [0.86, 1.0];

export function kittenCity(): Scene {
  const scene = new Scene("kitten-city", "Kitten in the city", { rock: "#8B8FA6", grass: "#86C46C", wall: "#F6D9B0", roof: "#F08C3A", wood: "#A9744F", water: "#7CC4E8", light: "#FFD36A", pine: "#2F6E78", cloth: "#E4575B", bloom: "#F29CC0", metal: "#8D9BB5", snow: "#FFFBF3" });
  scene.about = "A kitten as big as a cathedral has moved into the city, and it would like to play with every single part of it.";
  scene.words = "giant cat kitten city skyscraper tower helicopter crane taxi fire engine wool traffic crowd big kaiju cute monster";
  scene.view = { yaw: 0.26, pitch: 0.32, distance: 17, target: [0, 0.95, 0] };
  scene.headroom = 0.1;
  scene.light = "day";
  scene.key = [-0.5, 0.72, 0.6];
  scene.lampColour = "#FFE0A0";
  scene.sky = skyLike("soft-peach-mist", { stops: ["#7FB6E6", "#A8CFF0", "#D3E4F2", "#F8E2D6", "#FFF3E2"], brightness: 1 });
  const kit = new Kit(scene, 2025);
  const [white, black, steel, red, yellow, pink, leaf, dark] = [kit.mat("white"), kit.mat("black"), kit.mat("iron", { gain: 1.35 }), kit.mat("cloth"), kit.mat("brass", { gain: 1.25 }), kit.mat("bloom"), kit.mat("leaf"), kit.mat("dark")];
  const fur = kit.mat("fur", { surface: "roof", gain: 1.12, grain: 0.07 });
  const stripe = kit.mat("stripe", { surface: "roof", gain: 0.72, grain: 0.07 });
  const nose = kit.mat("nose", { surface: "bloom", gain: 1, glow: 0.4, grain: 0.02 });
  const iris = kit.mat("iris", { surface: "grass", gain: 1.2, glow: 0.4, grain: 0.02 });
  const road = kit.mat("road", { surface: "rock", gain: 0.62, grain: 0.05 });
  const paving = kit.mat("paving", { surface: "snow", gain: 0.84, grain: 0.05 });
  const houses = [["sand", "wall", 1.1], ["coral", "cloth", 1.2], ["sky", "water", 1.15], ["mint", "grass", 1.2], ["lilac", "bloom", 1.05], ["slate", "metal", 1.2]].map(([name, surface, gain]) => kit.mat(name as string, { surface: surface as "wall", gain: gain as number, glow: 0.3, grain: 0.04 }));
  const lit = kit.mat("lit");

  // ── the ground: an avenue, two streets, and a park that was flat already ──
  const inRoad = (x: number, z: number) => Math.min(Math.abs(z - AVENUE) - 0.17, Math.max(Math.abs(Math.abs(x) - SIDE) - 0.13, z - AVENUE));
  kit.slab({ w: W, d: D, deep: 0.26, hill: (x, z) => (inRoad(x, z) < 0 ? 0 : 0.03 * Math.min(1, inRoad(x, z) / 0.03)), paint: (x, z) => {
    const r = inRoad(x, z);
    if (r < 0) return { mat: road, tone: 1 };
    if (r < 0.1) return { mat: paving, tone: r < 0.02 ? 0.82 : fract((x + z) / 0.09) < 0.12 ? 0.9 : 1 };
    if (Math.abs(x) < SIDE && z < AVENUE) return { mat: leaf, tone: 1.02 + 0.1 * noise(x * 5, 1, z * 5) };
    return { mat: paving, tone: fract((x + 9) / 0.16) < 0.08 || fract((z + 9) / 0.16) < 0.08 ? 0.86 : 0.96 };
  }, side: (_x, y) => ({ mat: fract((y + 9) / 0.09) < 0.2 ? dark : steel, tone: 0.75 }) });
  for (let k = -13; k <= 13; k++) if (k % 3) for (const dx of [0, 0.02, 0.04]) scene.disc({ at: [k * 0.16 + dx, 0.012, AVENUE], faces: [0, 1, 0.2], r: 0.0125, mat: white, light: [1, 0.8, 0, 0] });
  for (const s of [-1, 1]) for (let k = 0; k < 9; k++) for (const dz of [0, 0.02, 0.04]) scene.disc({ at: [s * SIDE, 0.012, 0.5 - k * 0.22 + dz], faces: [0, 1, 0.2], r: 0.0125, mat: white, light: [1, 0.8, 0, 0] });

  // ── the houses ──
  type House = { x: number; z: number; w: number; d: number; h: number; mat: number; top?: "tank" | "steps" | "mast" | "garden" | "flat" };
  const storey = 0.125;
  const house = (t: Thing | Scene, { x, z, w, d, h, mat, top = "flat" }: House, part?: number) => {
    const o = part === undefined ? {} : { part };
    const wallOf = (_x: number, y: number, _z: number, _nx: number, ny: number): Paint => ({ mat, tone: ny > 0.5 ? 0.92 : fract(y / storey) < 0.17 ? 0.82 : 1.02 });
    t.add(box(x, h / 2 + 0.02, z, w, h / 2, d, 0.01), wallOf, o);
    t.add(box(x, h + 0.035, z, w + 0.015, 0.018, d + 0.015, 0.006), { mat: white, tone: 0.95 }, o);
    let roof = h + 0.05;
    if (top === "steps") {
      t.add(box(x, h + 0.13, z, w * 0.66, 0.1, d * 0.66, 0.008), wallOf, o);
      t.add(box(x, h + 0.3, z, w * 0.36, 0.09, d * 0.36, 0.008), wallOf, o);
      t.add(pole([x, h + 0.36, z], [x, h + 0.62, z], 0.016, 0.008), { mat: steel, tone: 1 }, o);
      roof = 0;
    }
    if (top === "tank") {
      t.add(together(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => pole([x + a * 0.05, h, z + b * 0.05], [x + a * 0.045, h + 0.12, z + b * 0.045], 0.011))), { mat: dark, tone: 1 }, o);
      t.add(cylinder(x, h + 0.18, z, 0.075, 0.065, 0.008), (_px, y) => ({ mat: kit.mat("wood"), tone: fract(y / 0.04) < 0.25 ? 0.75 : 1.05 }), o);
      t.add(shape((px, py, pz) => Math.max((flat(px - x, pz - z) - (h + 0.325 - py) * 1.15) * 0.66, h + 0.24 - py), [x, h + 0.28, z], 0.11), { mat: red, tone: 1 }, o);
    }
    if (top === "garden") for (let k = 0; k < 4; k++) t.add(sphere(x + (k % 2 ? 0.4 : -0.4) * w, h + 0.09, z + (k > 1 ? 0.4 : -0.4) * d, 0.055), { mat: leaf, tone: 1.05 }, o);
    if (top === "mast") t.add(together(box(x, h + 0.09, z, w * 0.4, 0.05, d * 0.4, 0.006), pole([x, h + 0.1, z], [x, h + 0.42, z], 0.013, 0.008)), { mat: steel, tone: 1.05 }, o);
    // Windows: two rounds, one above the other. Some are lit when it is dark.
    const rows = Math.floor(h / storey);
    for (let j = 0; j < rows; j++) for (const [half, side] of [[w, 0], [d, 1], [d, -1]] as const) {
      const n = Math.max(2, Math.round((half * 2 - 0.05) / 0.092));
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * 0.092;
        const on = shadeOf(j * 7.1 + i * 3.7 + x * 5, side + z * 3) > 0.42;
        for (const dy of [0, 0.02]) {
          const at: Vec3 = side === 0 ? [x + u, 0.095 + j * storey + dy, z + d + 0.006] : [x + side * (w + 0.006), 0.095 + j * storey + dy, z + u];
          t.disc({ at, faces: side === 0 ? [0, 0, 1] : [side, 0, 0], r: 0.0185, mat: on ? lit : dark, ...(part === undefined ? {} : { moves: DISC.part + part }), light: [0.8, 0.7, 0, 0] });
        }
      }
    }
    return roof;
  };
  const [sand, coral, sky, mint, lilac, slate] = houses;
  const town: House[] = [
    { x: -1.44, z: -1.24, w: 0.24, d: 0.22, h: 1.52, mat: slate, top: "steps" },
    { x: -1.92, z: -1.22, w: 0.18, d: 0.22, h: 1.06, mat: coral, top: "tank" },
    { x: -1.86, z: -0.66, w: 0.22, d: 0.2, h: 1.26, mat: sky, top: "mast" },
    { x: -1.36, z: -0.7, w: 0.18, d: 0.2, h: 0.78, mat: sand, top: "garden" },
    { x: -1.38, z: -0.14, w: 0.2, d: 0.22, h: 0.56, mat: lilac, top: "tank" },
    { x: -1.88, z: -0.12, w: 0.2, d: 0.22, h: 0.9, mat: mint, top: "flat" },
    { x: -1.86, z: 0.42, w: 0.22, d: 0.18, h: 0.5, mat: coral, top: "garden" },
    { x: -1.38, z: 0.42, w: 0.18, d: 0.18, h: 0.34, mat: sand, top: "flat" },
    { x: -0.62, z: -1.38, w: 0.2, d: 0.16, h: 1.72, mat: sky, top: "mast" },
    { x: 0.6, z: -1.38, w: 0.22, d: 0.16, h: 1.5, mat: coral, top: "steps" },
    { x: 1.42, z: -1.22, w: 0.22, d: 0.24, h: 1.3, mat: mint, top: "tank" },
    { x: 1.92, z: -1.2, w: 0.2, d: 0.24, h: 1.62, mat: lilac, top: "steps" },
    { x: 1.9, z: -0.62, w: 0.2, d: 0.2, h: 1.02, mat: sand, top: "tank" },
    { x: 1.9, z: -0.06, w: 0.2, d: 0.2, h: 0.72, mat: slate, top: "garden" },
    { x: 1.4, z: -0.64, w: 0.18, d: 0.18, h: 0.62, mat: coral, top: "flat" },
    { x: 1.9, z: 0.44, w: 0.2, d: 0.18, h: 0.44, mat: mint, top: "tank" },
  ];
  for (const h of town) house(scene, h);
  // One of them has been pushed already.
  const LEAN: House = { x: 1.4, z: -0.14, w: 0.19, d: 0.2, h: 1.02, mat: sky, top: "tank" };
  const pushed = scene.part({ pivot: [LEAN.x + LEAN.w, 0.02, LEAN.z], axis: [0, 0, 1] });
  house(scene, LEAN, pushed);

  // ── the kitten ──
  const Z = -0.22;
  const H: Vec3 = [0, 1.5, Z + 0.12];
  const coat = (x: number, y: number, z: number, ny: number): Paint => {
    const dz = z - Z;
    if (dz > 0.18 && Math.abs(x) < 0.2 + 0.1 * (0.9 - y) && y > 0.28) return { mat: white, tone: 1.02 };
    return { mat: Math.abs(x) > 0.16 && fract((y * 0.9 + dz * 0.35) / 0.2) < 0.34 ? stripe : fur, tone: 1 + 0.06 * ny };
  };
  scene.add(melted(0.2, ellipsoid(0, 0.5, Z - 0.3, 0.46, 0.5, 0.42), ellipsoid(0, 0.86, Z - 0.08, 0.33, 0.36, 0.29), ellipsoid(-0.42, 0.27, Z - 0.02, 0.2, 0.26, 0.36), ellipsoid(0.42, 0.27, Z - 0.02, 0.2, 0.26, 0.36)), (x, y, z, _nx, ny) => coat(x, y, z, ny));
  const sock = (y: number, turn = 0): Paint => (y < 0.3 ? { mat: white, tone: 1.03 } : { mat: fract((y + turn) / 0.17) < 0.33 ? stripe : fur, tone: 1.02 });
  scene.add(melted(0.06, pole([-0.2, 0.86, Z + 0.14], [-0.22, 0.14, Z + 0.36], 0.14, 0.115), ellipsoid(-0.22, 0.1, Z + 0.46, 0.145, 0.105, 0.17)), (_x, y) => sock(y));
  for (const [a, b] of [[-0.42, 0.32], [0.42, 0.32]]) scene.add(ellipsoid(a, 0.09, Z + b, 0.14, 0.09, 0.19), { mat: white, tone: 1.03 });
  for (const dx of [-0.055, 0.055]) for (let k = 0; k < 4; k++) scene.disc({ at: [-0.22 + dx, 0.06 + k * 0.018, Z + 0.625 - 0.006 * k * k], faces: [0, 0.2, 1], r: 0.0115, mat: stripe, light: [1, 0.8, 0, 0] });
  // The paw that pats at whatever hangs from the crane.
  const SHOULDER: Vec3 = [0.24, 0.92, Z + 0.12];
  const PAW: Vec3 = [0.5, 0.98, Z + 0.62];
  const paw = scene.part({ pivot: SHOULDER, axis: [0.88, 0, -0.47], swing: 0.05, beats: 3 });
  scene.add(melted(0.06, pole(SHOULDER, [0.42, 0.78, Z + 0.4], 0.14, 0.12), pole([0.42, 0.78, Z + 0.4], [PAW[0], PAW[1] - 0.02, PAW[2] - 0.02], 0.12, 0.11), ellipsoid(PAW[0], PAW[1] + 0.05, PAW[2], 0.135, 0.145, 0.105)), (_x, y, z) => (y > 0.88 && z > Z + 0.44 ? { mat: white, tone: 1.03 } : { mat: fract((z + y * 0.4) / 0.15) < 0.33 ? stripe : fur, tone: 1.02 }), { part: paw });
  const pad = (dx: number, dy: number, r: number) => scene.disc({ at: [PAW[0] + dx, PAW[1] + 0.05 + dy, PAW[2] + 0.112 - 0.5 * (dx * dx + dy * dy)], faces: [dx * 2, dy, 1], r, mat: nose, moves: DISC.part + paw, light: [1, 0.8, 0, 0] });
  for (const [dx, dy, r] of [[0, -0.045, 0.034], [-0.026, -0.052, 0.024], [0.026, -0.052, 0.024], [-0.074, 0.028, 0.023], [-0.026, 0.07, 0.023], [0.028, 0.07, 0.023], [0.076, 0.028, 0.023]]) pad(dx, dy, r);
  // Its tail, up behind the houses on the right.
  const TAIL: Vec3 = [-0.4, 0.2, Z - 0.5];
  const tail = scene.part({ pivot: TAIL, axis: [0, 0, 1], swing: 0.09, beats: 2, start: 1 });
  const curl: Vec3[] = [TAIL, [-0.7, 0.34, Z - 0.54], [-0.84, 0.74, Z - 0.52], [-0.8, 1.14, Z - 0.5], [-0.88, 1.44, Z - 0.46], [-1.08, 1.56, Z - 0.42]];
  scene.add(melted(0.08, ...curl.slice(1).map((to, i) => pole(curl[i], to, 0.125 - i * 0.006, 0.12 - i * 0.006))), (x, y) => ({ mat: x < -0.93 ? white : fract((x * 0.5 + y) / 0.19) < 0.36 ? stripe : fur, tone: 1.02 }), { part: tail });
  // Its head, and the pupils, which are always a little ahead of it.
  const look: Vec3 = [0, 0, 1];
  const head = scene.part({ pivot: [H[0], H[1] - 0.3, H[2] - 0.05], axis: [0, 0, 1], swing: 0.045, beats: 2, watch: { front: look, most: 0.55 } });
  const pupils = scene.part({ pivot: [H[0], H[1] - 0.3, H[2] - 0.05], axis: [0, 0, 1], swing: 0.045, beats: 2, watch: { front: look, most: 0.64 } });
  const face = (x: number, y: number, z: number): Paint => {
    const [dy, dz] = [y - H[1], z - H[2]];
    if (dz > 0.2 && (flat(x * 0.85, (dy + 0.17) * 1.25) < 0.2 || (Math.abs(x) < 0.05 - 0.12 * (dy - 0.05) && dy > -0.1 && dy < 0.2))) return { mat: white, tone: 1.04 };
    const bars = dy > 0.17 && dz > -0.1 && Math.abs(x) < 0.27 ? Math.abs(fract(x / 0.13 + 0.5) - 0.5) < 0.17 : Math.abs(x) > 0.3 && dy < 0.12 && fract((dy + Math.abs(x) * 0.2) / 0.13) < 0.34;
    return { mat: bars ? stripe : fur, tone: 1.03 };
  };
  scene.add(melted(0.09, ellipsoid(H[0], H[1], H[2], 0.53, 0.43, 0.42), ellipsoid(-0.22, H[1] - 0.13, H[2] + 0.16, 0.26, 0.2, 0.22), ellipsoid(0.22, H[1] - 0.13, H[2] + 0.16, 0.26, 0.2, 0.22), ellipsoid(0, H[1] - 0.16, H[2] + 0.34, 0.15, 0.11, 0.12)), face, { part: head });
  for (const s of [-1, 1]) {
    const base: Vec3 = [s * 0.33, H[1] + 0.27, H[2] - 0.02];
    scene.add(tipped(shape((x, y, z) => Math.max(Math.abs(x - base[0]) + (y - base[1]) * 0.55 - 0.2, base[1] - 0.05 - y, Math.abs(z - base[2] + 0.12 * (y - base[1])) - 0.075) * 0.82, [base[0], base[1] + 0.15, base[2]], 0.34), base, [0, 0, 1], -s * 0.3), (x, y, z) => {
      const [u, v] = [Math.abs(x - s * 0.385), y - base[1]];
      return z > base[2] + 0.03 && u + v * 0.55 < 0.135 && v > 0.0 ? { mat: pink, tone: 0.98 } : { mat: fur, tone: 1.05 };
    }, { part: head });
    // The eyes.
    const E: Vec3 = [s * 0.215, H[1] + 0.03, H[2] + 0.335];
    scene.add(ellipsoid(E[0], E[1], E[2], 0.125, 0.14, 0.085), (x, y, z) => (z < E[2] ? null : { mat: flat((x - E[0]) / 0.125, (y - E[1]) / 0.14) > 0.84 ? dark : iris, tone: y > E[1] + 0.03 ? 0.86 : 1.08 }), { part: head, shadow: false });
    for (let i = -4; i <= 4; i++) for (let j = -7; j <= 7; j++) {
      const [u, v] = [i * 0.0145, j * 0.0145];
      if (flat(u / 0.052, v / 0.098) > 1) continue;
      scene.disc({ at: [E[0] + u, E[1] + v, E[2] + 0.094 - 0.9 * u * u], faces: [0, 0, 1], r: 0.0135, mat: flat(u + 0.018, v - 0.05) < 0.021 ? white : black, moves: DISC.part + pupils, light: [1, 0.9, 0, 0] });
    }
    // Whiskers and the corners of its mouth.
    for (const up of [0.3, 0.02, -0.26]) for (let k = 0; k < 24; k++) scene.disc({ at: [s * (0.24 + k * 0.0135), H[1] - 0.17 + up * k * 0.008, H[2] + 0.41 - 0.006 * k], faces: [s * 0.3, 0.2, 1], r: 0.0112, mat: white, moves: DISC.part + head, light: [1, 0.9, 0, 0] });
    for (let k = 0; k <= 9; k++) scene.disc({ at: [s * k * 0.0145, H[1] - 0.196 - 0.045 * Math.sin((k / 9) * Math.PI) - 0.0, H[2] + 0.466 - 0.02 * (k / 9) ** 2], faces: [0, -0.1, 1], r: 0.0125, mat: dark, moves: DISC.part + head, light: [1, 0.9, 0, 0] });
  }
  scene.add(ellipsoid(0, H[1] - 0.105, H[2] + 0.455, 0.052, 0.034, 0.028), { mat: nose, tone: 1.05 }, { part: head, shadow: false });

  // ── a crane with the city's largest ball of wool ──
  const C: Vec3 = [1.24, 0, 0.6];
  const TOP = 1.86;
  /** A beam of crossed bars, painted on: real ones are too thin to draw. */
  const lattice = (x: number, y: number, a: number, b: number) => scene.add(box(x, y, C[2], a, b, 0.042, 0.006), (px, py) => {
    const [along, over] = a > b ? [px - x, py - y] : [py - y, px - x];
    const cross = Math.min(Math.abs(fract(along / 0.17 + over / 0.13) - 0.5), Math.abs(fract(along / 0.17 - over / 0.13) - 0.5));
    return { mat: Math.abs(over) > 0.024 || cross < 0.13 ? yellow : dark, tone: 1.05 };
  });
  scene.add(box(C[0], 0.06, C[2], 0.13, 0.05, 0.13, 0.01), { mat: paving, tone: 0.9 });
  lattice(C[0], TOP / 2 + 0.05, 0.045, TOP / 2 - 0.02);
  lattice(C[0] - 0.13, TOP + 0.06, 0.6, 0.042);
  scene.add(box(C[0] + 0.36, TOP - 0.03, C[2], 0.09, 0.08, 0.07, 0.008), { mat: steel, tone: 0.9 });
  scene.add(box(C[0] - 0.02, TOP - 0.06, C[2] + 0.08, 0.06, 0.07, 0.05, 0.008), (_x, y) => ({ mat: y > TOP - 0.07 ? kit.mat("water") : red, tone: 1.05 }));
  const HOOK: Vec3 = [C[0] - 0.64, TOP + 0.02, C[2]];
  const BALL: Vec3 = [HOOK[0], 1.0, HOOK[2]];
  const wool = scene.part({ pivot: HOOK, axis: [0, 0, 1], swing: 0.1, beats: 4 });
  scene.add(pole(HOOK, [BALL[0], BALL[1] + 0.1, BALL[2]], 0.011), { mat: dark, tone: 1 }, { part: wool, shadow: false });
  scene.add(sphere(BALL[0], BALL[1], BALL[2], 0.135), (x, y, z) => ({ mat: red, tone: fract((x - BALL[0]) * 9 + (y - BALL[1]) * (z > BALL[2] + 0.05 ? 13 : -12) + (z - BALL[2]) * 6) < 0.34 ? 0.66 : 1.08 }), { part: wool });

  // ── a helicopter from the news ──
  const NEWS: Vec3 = [1.12, 2.36, 0.1];
  const news = scene.part({ pivot: [0, NEWS[1], Z], axis: [0, 1, 0], swing: 0.2, move: [0, 0.05, 0], beats: 2 });
  const chopper = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.13, 0.085, 0.075), pole([-0.08, 0.02, 0], [-0.32, 0.05, 0], 0.028, 0.015)), (x, y, z) => ({ mat: x > 0.05 && y > -0.02 ? dark : Math.abs(y + 0.03) < 0.014 ? white : red, tone: z > 0 ? 1.08 : 1 }))
    .add(together(box(-0.32, 0.08, 0, 0.022, 0.05, 0.008, 0.003), pole([0, 0.08, 0], [0, 0.125, 0], 0.012)), { mat: white, tone: 1 })
    .add(together(...[-1, 1].flatMap((s) => [pole([-0.09, -0.115, s * 0.06], [0.11, -0.115, s * 0.06], 0.011), pole([0, -0.06, s * 0.04], [0, -0.115, s * 0.06], 0.009)])), { mat: dark, tone: 1 }, { shadow: false })
    .add(together(box(0, 0.128, 0, 0.27, 0.006, 0.016, 0.003), box(0, 0.128, 0, 0.016, 0.006, 0.27, 0.003)), { mat: steel, tone: 1.2 }, { shadow: false });
  scene.put(chopper, NEWS, { yaw: Math.PI - 0.3, size: 1.35, part: news });

  // ── the traffic, which waits ──
  const car = (paint: number, kind: "taxi" | "car" | "van") => {
    const t = new Thing();
    const long = kind === "van" ? 0.15 : 0.12;
    t.add(box(0, 0.055, 0, long, 0.032, 0.058, 0.014), { mat: paint, tone: 1 });
    if (kind === "van") t.add(box(-0.015, 0.105, 0, 0.128, 0.05, 0.055, 0.012), (x, y) => ({ mat: x > 0.07 && y > 0.09 ? dark : paint, tone: 1.04 }));
    else t.add(box(-0.01, 0.1, 0, 0.066, 0.028, 0.05, 0.014), (x, _y, _z, _nx, ny) => ({ mat: ny > 0.6 || Math.abs(x + 0.01) < 0.008 ? paint : dark, tone: 1.05 }));
    for (const a of [-1, 1]) for (const b of [-1, 1]) t.add(tipped(cylinder(a * long * 0.62, 0.03, b * 0.055, 0.03, 0.01, 0.004), [a * long * 0.62, 0.03, b * 0.055], [1, 0, 0], Math.PI / 2), black);
    if (kind === "taxi") t.add(box(-0.01, 0.138, 0, 0.022, 0.012, 0.014, 0.004), white);
    return t;
  };
  const lane = AVENUE + 0.08;
  const taxi = scene.part({ pivot: [0.62, 0.03, lane], axis: [0, 1, 0] });
  scene.put(car(yellow, "taxi"), [0.62, 0.0, lane], { yaw: Math.PI, part: taxi });
  scene.put(car(sky, "car"), [1.02, 0, lane], { yaw: Math.PI });
  scene.put(car(lilac, "car"), [-1.7, 0, AVENUE - 0.09], {});
  scene.put(car(mint, "van"), [1.62, 0, AVENUE - 0.09], {});
  scene.put(car(white, "car"), [-SIDE - 0.02, 0, 0.12], { yaw: Math.PI / 2 });
  scene.put(car(coral, "car"), [SIDE + 0.02, 0, -0.55], { yaw: -Math.PI / 2 });
  // A lorry full of milk.
  const L: Vec3 = [0.12, 0, AVENUE - 0.085];
  scene.put(new Thing()
    .add(box(0.17, 0.09, 0, 0.055, 0.065, 0.06, 0.014), (x, y) => ({ mat: x > 0.17 && y > 0.1 ? dark : kit.mat("water"), tone: 1.05 }))
    .add(box(-0.03, 0.045, 0, 0.18, 0.016, 0.05, 0.005), dark)
    .add(tipped(cylinder(-0.045, 0.115, 0, 0.066, 0.135, 0.03), [-0.045, 0.115, 0], [0, 0, 1], Math.PI / 2), (x) => ({ mat: Math.abs(x + 0.045) < 0.035 ? kit.mat("water") : white, tone: 1.05 }))
    .add(together(...[-0.12, 0.0, 0.16].flatMap((x) => [-1, 1].map((s) => tipped(cylinder(x, 0.032, s * 0.052, 0.032, 0.01, 0.004), [x, 0.032, s * 0.052], [1, 0, 0], Math.PI / 2)))), black), L);

  // ── the fire brigade, with a ladder and a fish ──
  const F: Vec3 = [-0.72, 0, AVENUE - 0.08];
  scene.put(new Thing()
    .add(box(0, 0.085, 0, 0.22, 0.055, 0.066, 0.012), (_x, y) => ({ mat: Math.abs(y - 0.075) < 0.012 ? white : red, tone: 1.05 }))
    .add(box(0.16, 0.15, 0, 0.055, 0.04, 0.06, 0.014), (x, y) => ({ mat: y > 0.14 && x > 0.12 ? dark : red, tone: 1.05 }))
    .add(together(...[-0.14, 0.14].flatMap((x) => [-1, 1].map((s) => tipped(cylinder(x, 0.036, s * 0.06, 0.036, 0.012, 0.004), [x, 0.036, s * 0.06], [1, 0, 0], Math.PI / 2)))), black), F);
  const foot: Vec3 = [F[0] - 0.1, 0.16, F[2]];
  const rise = scene.part({ pivot: foot, axis: [0, 0, 1] });
  const LONG = 0.62;
  const [cx, cy] = [Math.cos(0.12), Math.sin(0.12)];
  const rung = (u: number, dz: number): Vec3 => [foot[0] + u * LONG * cx, foot[1] + 0.02 + u * LONG * cy, foot[2] + dz];
  scene.add(together(pole(rung(0, -0.035), rung(1, -0.035), 0.012), pole(rung(0, 0.035), rung(1, 0.035), 0.012), ...Array.from({ length: 11 }, (_, k) => pole(rung(k / 10, -0.035), rung(k / 10, 0.035), 0.009))), { mat: white, tone: 1.02 }, { part: rise });
  scene.put(kit.fish(0.17, kit.mat("water"), steel), [rung(1, 0)[0] + 0.06, rung(1, 0)[1] + 0.05, F[2]], { yaw: -Math.PI / 2, part: rise });

  // ── people who came to see ──
  const crowd = scene.part({ pivot: [0, 0.05, 1.3], axis: [1, 0, 0] });
  for (let k = 0; k < 34; k++) {
    const [x, z] = [-1.85 + (k / 33) * 3.7 + kit.between(-0.03, 0.03), 1.2 + 0.24 * shadeOf(k, 5)];
    const h = 0.055 + 0.02 * shadeOf(k, 8);
    const shirt = [red, houses[2], yellow, houses[3], houses[4], white, houses[1]][k % 7];
    for (const [dy, r, mat] of [[0.02, 0.0165, dark], [h * 0.75, 0.0235, shirt], [h, 0.0225, shirt], [h + 0.035, 0.0185, k % 4 ? houses[0] : kit.mat("wood")], [h + 0.047, 0.0175, [dark, kit.mat("wood"), stripe, dark][k % 4]]] as const) scene.disc({ at: [x, 0.03 + dy, z], faces: [0, 0.15, 1], r, mat, moves: DISC.part + crowd, light: [1, 0.9, 0, 0] });
    if (k % 5 === 2) for (const dx of [-0.028, 0.028]) for (const dy of [0, 0.02]) scene.disc({ at: [x + dx, 0.03 + h + 0.028 + dy, z], faces: [0, 0.1, 1], r: 0.0115, mat: houses[0], moves: DISC.part + crowd, light: [1, 0.9, 0, 0] });
  }
  for (const [x, z, s] of [[-2.02, 1.42, 0.32], [-1.5, 1.52, 0.22], [1.42, 1.52, 0.22], [2.03, 1.42, 0.32]]) scene.put(kit.tree(s, s * 0.42, { mat: "leaf" }), [x, 0.03, z]);
  for (const x of [-1.55, -0.5, 0.55, 1.62]) scene.put(kit.lampPost(0.42, { lit: "lit2", post: "iron", reach: 0.8, power: 1 }), [x, 0.03, AVENUE + 0.24], { yaw: Math.PI, size: 0.6 });
  scene.lamp([0, 1.0, 1.0], { reach: 1.5, power: 0.5, group: 0, halo: 0 });
  scene.lamp([-1.2, 0.7, 0.2], { reach: 1.1, power: 0.6, group: 0, halo: 0 });
  scene.lamp([1.2, 0.7, 0.2], { reach: 1.1, power: 0.6, group: 0, halo: 0 });

  // ── pigeons on a roof ──
  const ROOF: Vec3 = [-1.88, 0.95, -0.12];
  const doves = scene.part({ pivot: ROOF, axis: [0, 1, 0] });
  for (const [dx, dz, y] of [[-0.12, 0.1, 0.4], [-0.02, 0.14, -0.5], [0.09, 0.08, 1], [0.02, -0.06, 2], [-0.1, -0.1, -1]]) scene.put(kit.bird(white, steel, "brass"), [ROOF[0] + dx, ROOF[1], ROOF[2] + dz], { yaw: y, size: 0.55, part: doves });

  // ── what there is to touch ──
  const heart = (at: Vec3, s: number, start: number) => ["## ## ", "######", "######", " #### ", "  ##  "].flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [at[0] + (i - 2.5) * s, at[1] + (2 - j) * s, at[2]] as Vec3, faces: [0, 1, 0.2] as Vec3, r: s * 0.78, mat: red, start, light: [1, 0.9, 0, 0] as [number, number, number, number] }] : [])));
  const purr = burstOf(scene, { speed: 0.5, gravity: 0.1, seconds: 2.2 }, [...heart([-0.52, 1.86, 0.42], 0.032, 0), ...heart([0.56, 1.92, 0.4], 0.026, 0.7), ...heart([-0.3, 2.06, 0.4], 0.022, 1)]);
  const milk = scene.burst({ at: [L[0] - 0.18, 0.1, L[2] + 0.02], count: 110, mat: white, r: 0.024, speed: 0.95, gravity: 2.4, seconds: 1.5, spread: 0.55, way: [-0.8, 0.9, 0.1] });
  const dust = scene.burst({ at: [LEAN.x + 0.1, 0.06, LEAN.z + 0.22], count: 50, mat: paving, r: 0.03, speed: 0.6, gravity: 0.6, seconds: 1.4, spread: 1, wide: 0.12 });
  scene.spot("Swing the ball of wool", BALL, 0.19, act.swing(wool, 3.2, { turn: 0.5 }), act.swing(paw, 0.7, { turn: -0.55, after: 0.12 }), act.swing(paw, 0.7, { turn: -0.5, after: 0.95 }), act.bow(head, 0.8, [0.05, -0.03, 0.03], 0.1), act.bow(pupils, 0.8, [0.05, -0.03, 0.03], 0.1));
  scene.spot("Tickle the giant kitten", [[-0.3, 1.5, 0.3], [0.3, 1.5, 0.3]], 0.36, act.swing(head, 2.2, { turn: 0.2 }), act.swing(pupils, 2.2, { turn: 0.2 }), act.burst(purr), act.swing(tail, 1.6, { turn: 0.2 }));
  scene.spot("Spill the milk from the lorry", [L[0], 0.12, L[2]], 0.18, act.burst(milk), act.bow(head, 1.6, [0, -0.12, 0.12], 0.3), act.bow(pupils, 1.6, [0, -0.12, 0.12], 0.3));
  scene.spot("Raise or lower the fire ladder", [F[0], 0.18, F[2]], 0.24, act.flip(rise, 1.4, { turn: 0.72 }));
  scene.spot("Send the taxi down the avenue", [0.62, 0.08, lane], 0.16, act.go(taxi, 5, { move: [-1.9, 0, 0] }));
  scene.spot("Call the news helicopter closer", NEWS, 0.24, act.go(news, 4.4, { turn: -0.85, move: [-0.1, -0.2, 0.2] }));
  scene.spot("Tilt or straighten the tower", [[LEAN.x, 0.35, LEAN.z + 0.1], [LEAN.x, 0.85, LEAN.z + 0.1]], 0.24, act.flip(pushed, 0.7, { turn: -0.24 }), act.burst(dust), act.swing(paw, 0.6, { turn: -0.3 }));
  scene.spot("Wag the giant tail", [[-0.82, 0.95, Z - 0.5], [-1.0, 1.5, Z - 0.44]], 0.22, act.swing(tail, 2.4, { turn: 0.42 }));
  scene.spot("Startle the pigeons on the roof", [ROOF[0], ROOF[1] + 0.05, ROOF[2]], 0.22, act.go(doves, 4.2, { move: [0.7, 1.0, 0.7], turn: 3 }));
  scene.spot("Cheer with the crowd", [[-1.4, 0.08, 1.32], [1.4, 0.08, 1.32]], 0.16, act.hop(crowd, 0.42, 0.09), act.hop(crowd, 0.42, 0.11, { after: 0.44 }), act.hop(crowd, 0.42, 0.07, { after: 0.88 }));
  scene.spot("Switch the lights in the towers", [[-1.44, 1.2, -1.02], [1.42, 1.0, -0.98]], 0.26, act.lamps(0));
  scene.spot("Switch the street lamps", [[-0.5, 0.26, AVENUE + 0.24], [0.55, 0.26, AVENUE + 0.24]], 0.1, act.lamps(1));
  return scene;
}
