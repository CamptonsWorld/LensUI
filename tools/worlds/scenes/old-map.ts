import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, lathe, leaning, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Painter } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, mix, noise, pole, ring, shape, sphere, step, tipped, together, unit, without, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

/** The sheet, half as wide and as deep as this, with both ends rolled up. */
const SHEET = { w: 2.04, d: 1.3, roll: 0.1 };
/** The islands that are drawn on it: where, how large, and what makes each coast its own. */
const ISLES = { skull: [-0.66, -0.78, 0.44, 0.3, 1], fire: [0.36, -0.82, 0.42, 0.3, 5], castle: [1.34, -0.78, 0.46, 0.32, 9], gold: [-1.02, 0.86, 0.44, 0.25, 14] } as const;
type Isle = readonly [number, number, number, number, number];

export function oldMap(): Scene {
  const scene = new Scene("old-map", "Old sea map", { rock: "#A98A66", grass: "#A3A05C", wall: "#F7D8A0", roof: "#B4503E", wood: "#5E3B2A", water: "#7DB5AA", light: "#F0B84E", pine: "#33786C", cloth: "#C4483C", bloom: "#9A5A80", metal: "#8D8878", snow: "#FFF7E2" });
  scene.about = "Monsters, islands and a castle rise off this parchment, and a galleon sails to your pointer.";
  scene.words = "pirate treasure map parchment paper sea ship galleon sail sea serpent kraken octopus whirlpool volcano castle skull island compass rose candle quill ink spyglass telescope chest coins bats wind old antique";
  scene.view = { yaw: 0.1, pitch: 0.74, distance: 17, target: [0, 0.12, 0.02] };
  scene.turn = 0.3;
  scene.light = "dusk";
  scene.key = [-0.55, 0.72, 0.3];
  scene.lampColour = "#FFC57A";
  scene.air.rise = [1, 0.4, 0.5, 1];
  scene.sky = skyLike("lens-obsidian-glow", { stops: ["#0B1B2B", "#123246", "#1F5663", "#4C9A8C"], loop: 40 });
  const kit = new Kit(scene, 1587);
  const paper = kit.mat("parchment", { surface: "wall", gain: 1.12, glow: 0.4, grain: 0.07 });
  const ink = kit.mat("ink", { surface: "wood", gain: 0.8, glow: 0.4, grain: 0.03 });
  const faint = kit.mat("faint ink", { surface: "wall", gain: 0.76, glow: 0.4, grain: 0.03 });
  const tint = kit.mat("tinted sea", { surface: "water", gain: 1.02, glow: 0.36, grain: 0.06 });
  const land = kit.mat("tinted land", { surface: "grass", gain: 1.1, glow: 0.3, grain: 0.1 });
  const stone = kit.mat("cliffs", { surface: "rock", gain: 1.35, glow: 0.24, grain: 0.05 });
  const bone = kit.mat("bone", { surface: "snow", gain: 0.98, glow: 0.5, grain: 0.04 });
  const red = kit.mat("red ink", { surface: "cloth", gain: 1.02, glow: 0.36, grain: 0.04 });
  const scales = kit.mat("scales", { surface: "pine", gain: 1.4, glow: 0.34, grain: 0.05 });
  const mauve = kit.mat("mauve", { surface: "bloom", gain: 1.02, glow: 0.34, grain: 0.05 });
  const [brass, wood, black, iron] = [kit.mat("brass", { gain: 0.8, glow: 0.3 }), kit.mat("wood", { gain: 1.5, glow: 0.24 }), kit.mat("black"), kit.mat("metal")];
  // Lava needs no lamp: it glows by day too, and burns on when the candle is put out.
  const ember = kit.mat("lava", { surface: "light", gain: 1.02, glow: 0.86, grain: 0.05 });
  /** Shaded with strokes on the side away from the light, as an engraver does it. */
  const engraved = (mat: number, tone = 1, gap = 0.09): Painter => (x, y, z, nx, ny) => (nx - 0.3 * ny > 0.12 && fract((y * 1.2 + (x + z) * 0.5) / gap) < 0.36 ? ink : { mat, tone });

  /** A palm small enough for a map. */
  const palm = (h: number, lean: number) => new Thing().with(kit.palm(h / 0.34, { lean: lean / 0.34, fronds: 6 }), [0, 0, 0], 0, 0.34);

  // ── the sheet ──
  const lie = (x: number, z: number) => 0.022 * Math.sin(x * 2.1 + 0.6) * Math.cos(z * 1.7 + 0.3) + 0.12 * clamp((Math.abs(x) - 1.74) / 0.3, 0, 1) ** 2;
  const inside = ([X, Z, a, b, seed]: Isle, x: number, z: number) => 1 - flat((x - X) / a, (z - Z) / b) + 0.3 * noise(x * 3.6 + seed, seed, z * 3.6);
  const isles = Object.values(ISLES) as Isle[];
  const edge = (x: number, z: number) => Math.max(Math.abs(x) - SHEET.w, Math.abs(z) - SHEET.d - 0.03 * noise(x * 3, 1, Math.sign(z) * 4) - 0.018 * noise(x * 13, 2, Math.sign(z)));
  scene.add(shape((x, y, z) => Math.max(edge(x, z), Math.abs(y - lie(x, z)) - 0.02) * 0.85, [0, 0.05, 0], SHEET.w + 0.6), (x, _y, z, _nx, up) => {
    if (up < -0.4) return null;
    const burnt = edge(x, z);
    if (up < 0.4 || burnt > -0.05 + 0.03 * noise(x * 9, 3, z * 9)) return { mat: paper, tone: 0.66 };
    const most = Math.max(...isles.map((i) => inside(i, x, z)));
    if (most > 0) return { mat: land, tone: 0.86 + 0.16 * noise(x * 6, 5, z * 6) };
    if (most > -0.3 + 0.1 * noise(x * 7, 8, z * 7)) return { mat: tint, tone: 1.04 };
    return { mat: paper, tone: 0.95 + 0.07 * noise(x * 1.8, 4, z * 1.8) - (noise(x * 2.6, 9, z * 2.6) > 0.42 ? 0.07 : 0) };
  });
  for (const s of [-1, 1]) scene.add(tipped(cylinder(s * (SHEET.w - 0.01), 0.17, 0, SHEET.roll, SHEET.d + 0.02, 0.012), [s * (SHEET.w - 0.01), 0.17, 0], [1, 0, 0], Math.PI / 2), (x, y, z, _nx, _ny, nz) => ({ mat: paper, tone: Math.abs(nz) > 0.7 ? (fract(flat(x - s * (SHEET.w - 0.01), y - 0.17) / 0.04) < 0.4 ? 0.5 : 0.95) : Math.abs(z) > SHEET.d - 0.05 ? 0.7 : 0.94 }));

  // ── what is drawn on it, disc by disc ──
  const draw = (points: [number, number][], mat: number, o: { r?: number; gap?: number; tone?: number; part?: number; up?: number } = {}) => {
    const [r, gap] = [o.r ?? 0.0165, o.gap ?? 0.025];
    let left = 0;
    for (let i = 1; i < points.length; i++) {
      const [[a, b], [c, d]] = [points[i - 1], points[i]];
      const long = flat(c - a, d - b);
      for (; left < long; left += gap) {
        const [x, z] = [mix(a, c, left / long), mix(b, d, left / long)];
        scene.disc({ at: [x, lie(x, z) + (o.up ?? 0.028), z], faces: [0, 0.8, 0.6], r, mat, tone: o.tone ?? 1, light: [0.9, 0.7, 0.6, 0.4], ...(o.part !== undefined && { moves: DISC.part + o.part }) });
      }
      left -= long;
    }
  };
  const around = (n: number, at: (a: number) => [number, number]) => Array.from({ length: n + 1 }, (_, k) => at((k / n) * Math.PI * 2));
  /** A coast: where an island's height is `level`. Below 0 that is a line in the water around it. */
  const coast = (isle: Isle, level: number) => around(90, (a) => {
    const [X, Z, A, B] = isle;
    let [low, high] = [0.2, 2.4];
    for (let k = 0; k < 12; k++) { const r = (low + high) / 2; if (inside(isle, X + Math.cos(a) * A * r, Z + Math.sin(a) * B * r) > level) low = r; else high = r; }
    return [X + Math.cos(a) * A * low, Z + Math.sin(a) * B * low];
  });
  for (const isle of isles) {
    draw(coast(isle, 0), ink, { r: 0.019, gap: 0.022 });
    draw(coast(isle, -0.17), tint, { gap: 0.034, tone: 0.72 });
    draw(coast(isle, -0.34), tint, { gap: 0.05, tone: 0.8 });
  }
  // The frame, in blocks of dark and light, and rays from the compass rose.
  const F = { w: 1.72, d: 1.13 };
  for (const [w, d] of [[F.w, F.d], [F.w + 0.056, F.d + 0.056]]) draw([[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]], ink, { r: 0.0145, gap: 0.023 });
  for (let k = 0; k < 4; k++) {
    const [long, across] = [k < 2 ? F.w : F.d, (k % 2 ? 1 : -1) * ((k < 2 ? F.d : F.w) + 0.028)];
    for (let u = -long; u < long; u += 0.024) if (fract((u + long) / 0.344) < 0.5) draw(k < 2 ? [[u, across], [u + 0.001, across]] : [[across, u], [across, u + 0.001]], red, { r: 0.019 });
  }
  const ROSE: [number, number] = [1.12, 0.7];
  for (let k = 0; k < 16; k++) {
    const [dx, dz] = [Math.cos((k * Math.PI) / 8 + 0.02), Math.sin((k * Math.PI) / 8 + 0.02)];
    const far = Math.min(...[(dx > 0 ? F.w - ROSE[0] : F.w + ROSE[0]) / Math.max(1e-3, Math.abs(dx)), (dz > 0 ? F.d - ROSE[1] : F.d + ROSE[1]) / Math.max(1e-3, Math.abs(dz))]);
    for (let r = 0.38; r < far; r += 0.034) { const [x, z] = [ROSE[0] + dx * r, ROSE[1] + dz * r]; if (isles.every((i) => inside(i, x, z) < 0)) draw([[x, z], [x + 0.001, z]], faint, { r: 0.0135 }); }
  }
  // Waves in the open sea, small and always the same.
  for (let i = 0; i < 46; i++) {
    const [x, z] = [kit.between(-1.6, 1.6), kit.between(-1.02, 1.02)];
    if (isles.some((k) => inside(k, x, z) > -0.42) || flat(x - ROSE[0], z - ROSE[1]) < 0.42 || flat(x, z - 0.72) < 0.34) continue;
    draw([0, 1, 2, 3, 4, 5].map((k) => [x + k * 0.03, z - 0.022 * Math.abs(Math.sin((k * Math.PI) / 2.5))] as [number, number]), tint, { r: 0.0145, gap: 0.028, tone: 0.72 });
  }

  // ── the compass rose, which lies loose on the sheet ──
  const R: Vec3 = [ROSE[0], lie(...ROSE) + 0.05, ROSE[1]];
  const rose = scene.part({ pivot: R, swing: 0.05, beats: 2 });
  const point = (a: number, from: number, long: number, wide: number) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return (x: number, z: number): [number, number] => { const [u, v] = [x * c + z * s, -x * s + z * c]; return [Math.max(Math.abs(v) - wide * (1 - u / long), from - u, u - long), v]; }; };
  const points = Array.from({ length: 8 }, (_, k) => point((k * Math.PI) / 4, 0, k % 2 ? 0.21 : 0.35, k % 2 ? 0.05 : 0.07));
  scene.add(shape((x, y, z) => Math.max(Math.min(flat(x - R[0], z - R[2]) - 0.075, ...points.map((p) => p(x - R[0], z - R[2])[0])) * 0.8, Math.abs(y - R[1]) - 0.018), R, 0.4), (x, _y, z) => {
    const at = points.map((p) => p(x - R[0], z - R[2])).sort((a, b) => a[0] - b[0])[0];
    return flat(x - R[0], z - R[2]) < 0.05 ? brass : at[1] > 0 ? red : bone;
  }, { part: rose });
  draw(around(60, (a) => [R[0] + Math.cos(a) * 0.27, R[2] + Math.sin(a) * 0.27]), ink, { r: 0.0135 });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.min(flat(Math.abs(x) - 0.032, z) - 0.028, ellipsoid(0, 0, -0.03, 0.02, 1, 0.06).dist(x, 0, z)), Math.abs(y) - 0.018), [0, 0, -0.02], 0.09), red), [R[0], R[1], R[2] - 0.38], { part: rose });

  // ── the whirlpool: a spiral that turns ──
  const POOL: Vec3 = [0.02, lie(0.02, 0.74) + 0.03, 0.74];
  const whirl = scene.part({ pivot: POOL, turns: -3 });
  scene.add(shape((x, y, z) => Math.max(flat(x - POOL[0], z - POOL[2]) - 0.29 - 0.012 * Math.sin(Math.atan2(z - POOL[2], x - POOL[0]) * 7), Math.abs(y - POOL[1]) - 0.018), POOL, 0.32), (x, _y, z) => {
    const [r, a] = [flat(x - POOL[0], z - POOL[2]), Math.atan2(z - POOL[2], x - POOL[0])];
    const arm = fract((a * 3) / (Math.PI * 2) - r * 6.5);
    return r < 0.045 ? ink : arm < 0.34 ? bone : { mat: tint, tone: arm < 0.6 ? 0.66 : 0.95 };
  }, { part: whirl });
  scene.put(kit.barrel(0.13), [POOL[0] + 0.17, POOL[1] + 0.01, POOL[2] + 0.02], { part: whirl });

  // ── the island with the skull ──
  const K: Vec3 = [ISLES.skull[0], 0.02, ISLES.skull[1] - 0.02];
  const holes = [ellipsoid(-0.092, 0.33, 0.21, 0.066, 0.072, 0.1), ellipsoid(0.092, 0.33, 0.21, 0.066, 0.072, 0.1), cone(0, 0.225, 0.2, 0.05, 0.006, 0.05), box(0, 0.045, 0.24, 0.07, 0.06, 0.12, 0.03)];
  const skull = without(melted(0.05, ellipsoid(0, 0.37, 0, 0.255, 0.235, 0.24), box(0, 0.13, 0.06, 0.14, 0.12, 0.13, 0.05)), ...holes);
  scene.put(leaning(new Thing().add(skull, (x, y, z, nx, ny, nz) => (holes.some((h) => h.dist(x, y, z) < 0.012) ? { mat: ink, tone: 0.6 } : y > 0.135 && y < 0.19 && z > 0.1 && Math.abs(x) < 0.13 && (fract(x / 0.052 + 0.5) < 0.3 || y > 0.178) ? ink : engraved(bone, 1.02)(x, y, z, nx, ny, nz))), [1, 0, 0], -0.62), [K[0], K[1] + 0.02, K[2] + 0.1], { size: 0.98 });
  scene.put(palm(0.34, -0.1), [K[0] - 0.33, 0.03, K[2] + 0.1]);
  scene.put(palm(0.26, 0.1), [K[0] + 0.34, 0.03, K[2] + 0.12]);
  const bats = burstOf(scene, { speed: 0.95, gravity: -0.25, seconds: 3.2, whole: true }, pictures(["x   x x   x", "xx  xxx  xx", "xxxxxxxxxxx", " xxxxxxxxx ", "  x  x  x  "], { x: ink }, Array.from({ length: 9 }, (_, k) => ({ at: [K[0] + (k % 2 ? 0.09 : -0.09), K[1] + 0.34, K[2] + 0.22] as Vec3, way: unit([1.1 * Math.cos(k * 2.4), 0.5 + 0.4 * fract(k * 0.37), 0.4 + 0.5 * Math.sin(k * 1.7)]), start: k / 12 })), 0.0235));

  // ── the island with the volcano ──
  const V: Vec3 = [ISLES.fire[0], 0, ISLES.fire[1] - 0.04];
  scene.add(shape((x, y, z) => {
    const [r, a] = [flat(x - V[0], (z - V[2]) * 1.15), Math.atan2(z - V[2], x - V[0])];
    return Math.max((r - 0.4 * Math.exp(-Math.max(0, y) * 2.3) - 0.03 - 0.018 * Math.sin(a * 9 + y * 5)) * 0.72, -y, y - 0.62 - 0.02 * Math.sin(a * 5), Math.min(y - 0.54, 0.09 - r));
  }, [V[0], 0.3, V[2]], 0.6), (x, y, z, nx, ny, nz) => {
    const a = Math.atan2(z - V[2], x - V[0]);
    // Lava lies in the crater and runs down in three streams.
    if (flat(x - V[0], z - V[2]) < 0.092 && y > 0.52) return ember;
    if (y > 0.1 && Math.abs(Math.sin(a * 1.5 + 0.6 + 0.5 * noise(y * 6, 1, 1))) < 0.13 * (0.4 + y * 1.4)) return ember;
    return engraved(stone, 0.9 - 0.3 * step(0.3, 0.62, y))(x, y, z, nx, ny, nz);
  });
  scene.put(palm(0.3, 0.2), [V[0] + 0.3, 0.02, V[2] + 0.17]);
  scene.put(palm(0.26, -0.2), [V[0] - 0.3, 0.02, V[2] + 0.16]);
  scene.put(kit.smoke(30, kit.mat("ink smoke", { surface: "metal", gain: 1.1, glow: 0.5, soft: true }), 0.045), [V[0], 0.64, V[2]]);
  const lava = scene.burst({ at: [V[0], 0.66, V[2]], count: 90, mat: [ember, red], r: 0.026, speed: 1.55, gravity: 2.9, seconds: 1.9, spread: 0.6, wide: 0.05, light: [1, 1, 1, 1] });

  // ── the harbour town with its castle ──
  const C: Vec3 = [ISLES.castle[0], 0.01, ISLES.castle[1]];
  const tower = (x: number, z: number, r: number, h: number) => scene.put(new Thing()
    .add(cylinder(0, h / 2, 0, r, h / 2, 0.006), (X, y, Z, nx, ny, nz) => (nz > 0.5 && Math.abs(X) < 0.02 && fract(y / 0.13) > 0.4 && fract(y / 0.13) < 0.72 ? ink : engraved(bone, 0.96)(X, y, Z, nx, ny, nz)))
    .add(cone(0, h + 0.075, 0, r + 0.026, 0.006, 0.075), (_x, y) => ({ mat: red, tone: fract(y / 0.045) < 0.3 ? 0.76 : 1 })), [C[0] + x, C[1], C[2] + z]);
  scene.add(box(C[0], 0.12, C[2] - 0.02, 0.2, 0.12, 0.09, 0.004), (x, y, z, nx, ny, nz) => (nz > 0.5 && Math.abs(x - C[0]) < 0.045 && y < 0.13 ? ink : engraved(bone, 0.94)(x, y, z, nx, ny, nz)));
  tower(-0.2, 0, 0.066, 0.32);
  tower(0.2, 0, 0.066, 0.28);
  tower(0.03, -0.1, 0.08, 0.46);
  const flags = scene.part({ pivot: [C[0] + 0.03, 0.62, C[2] - 0.1], swing: 0.18, beats: 5 });
  scene.put(new Thing().add(pole([0, -0.03, 0], [0, 0.17, 0], 0.0165), ink).add(shape((x, y, z) => Math.max(Math.abs(z) - 0.016, -x, x - 0.16 + Math.abs(y - 0.13) * 0.8, Math.abs(y - 0.13) - 0.05), [0.08, 0.13, 0], 0.11), red), [C[0] + 0.03, 0.62, C[2] - 0.1], { part: flags });
  for (const [x, z, h, m] of [[-0.3, 0.13, 0.1, bone], [-0.08, 0.2, 0.09, bone], [0.14, 0.17, 0.1, bone], [0.34, 0.1, 0.1, bone]] as const) scene.put(new Thing().add(box(0, h / 2, 0, 0.062, h / 2, 0.05, 0.003), (X, y, _z, nx, _ny, nz) => (nz > 0.5 && Math.abs(X) < 0.017 && y < 0.055 ? ink : { mat: m, tone: nx > 0.5 ? 0.72 : 1 })).add(shape((X, y, Z) => Math.max((Math.abs(Z) * 1.1 + y - h - 0.075) * 0.67, h - 0.01 - y, Math.abs(X) - 0.075), [0, h + 0.03, 0], 0.11), { mat: red, tone: 0.96 }), [C[0] + x, C[1], C[2] + z]);

  // ── the island with the treasure ──
  const G: Vec3 = [ISLES.gold[0], 0.02, ISLES.gold[1]];
  scene.add(shape((x, y, z) => (length(x - G[0], (y + 0.05) * 2.2, (z - G[2]) * 1.6) - 0.34) * 0.45, [G[0], 0, G[2]], 0.36), (x, y, z) => (y < 0.012 ? null : { mat: brass, tone: 1.1 + 0.1 * noise(x * 9, 1, z * 9) }));
  scene.put(palm(0.46, -0.22), [G[0] - 0.22, 0.06, G[2] - 0.05]);
  scene.put(palm(0.32, -0.3), [G[0] - 0.13, 0.08, G[2] - 0.13]);
  for (const s of [-1, 1]) for (let u = -0.075; u <= 0.076; u += 0.025) scene.disc({ at: [G[0] + 0.0 + u, 0.135, G[2] + 0.13 + u * s], faces: [0, 0.8, 0.6], r: 0.0225, mat: red, light: [1, 0.8, 0.5, 0.4] });
  const B: Vec3 = [G[0] + 0.2, 0.08, G[2] - 0.03];
  const lid = scene.part({ pivot: [B[0], B[1] + 0.15, B[2] - 0.09], axis: [1, 0, 0] });
  scene.put(new Thing()
    .add(box(0, 0.07, 0, 0.14, 0.08, 0.09, 0.006), (x, y, z) => (Math.abs(Math.abs(x) - 0.095) < 0.018 || y > 0.13 ? brass : z > 0 && Math.abs(x) < 0.02 && y > 0.08 ? black : { mat: wood, tone: 0.95 }))
    .add(ellipsoid(0, 0.15, 0, 0.12, 0.04, 0.072), (x, _y, z) => ({ mat: brass, tone: 0.9 + 0.5 * shadeOf(Math.floor(x / 0.03), Math.floor(z / 0.03)) })), B);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - B[0]) - 0.146, flat(y - B[1] - 0.14, (z - B[2]) * 1.05) - 0.1, B[1] + 0.148 - y), [B[0], B[1] + 0.18, B[2]], 0.19), (x, y, z) => (Math.abs(Math.abs(x - B[0]) - 0.095) < 0.018 || (Math.abs(x - B[0]) < 0.026 && z > B[2] + 0.075 && y < B[1] + 0.19) ? brass : { mat: wood, tone: 1.1 }), { part: lid });
  const coins = scene.burst({ at: [B[0], B[1] + 0.15, B[2] + 0.02], count: 40, mat: brass, r: 0.022, speed: 1.0, gravity: 2.7, seconds: 1.3, spread: 0.8, wide: 0.06, light: [1, 1, 0.4, 0.2] });

  // ── the sea serpent: a head that looks at the pointer, two humps and a tail ──
  const N: Vec3 = [-0.44, 0.0, -0.1];
  const belly = (x: number, y: number, mat: number, from: number) => ({ mat: fract((x + y) / 0.055) < 0.3 ? mat : from, tone: 1 });
  const serpent = scene.part({ pivot: [N[0], 0.0, N[2]], axis: [0, 0, 1], swing: 0.06, move: [0, 0.03, 0], beats: 4 });
  scene.put(new Thing()
    .add(melted(0.03, pole([0, -0.14, 0], [0.05, 0.14, 0], 0.075, 0.062), pole([0.05, 0.14, 0], [0.02, 0.34, 0.01], 0.062, 0.052)), (x, y, _z, nx) => (nx > 0.55 ? belly(0, y, bone, brass) : { mat: scales, tone: noise(x * 30, y * 30, 1) > 0.2 ? 0.8 : 1.05 }))
    .add(together(...[0, 1, 2, 3].map((k) => tipped(cone(-0.055 + 0.016 * k, 0.06 + k * 0.085, 0, 0.034, 0.004, 0.045), [-0.055 + 0.016 * k, 0.06 + k * 0.085, 0], [0, 0, 1], 1.0))), red), N, { part: serpent });
  const J: Vec3 = [N[0] + 0.02, 0.35, N[2] + 0.01];
  const jaws = scene.part({ pivot: J, axis: [0, 0, 1], move: [0, 0.03, 0], beats: 4, watch: { front: [1, 0, 0.25], most: 0.9 } });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0.03, 0.03, 0, 0.09, 0.07, 0.068), ellipsoid(0.13, 0.014, 0, 0.085, 0.045, 0.05)), (x, y) => (y < -0.004 && x > 0.06 ? bone : scales))
    .add(together(...[-1, 1].map((s) => pole([0, 0.08, s * 0.036], [-0.07, 0.17, s * 0.06], 0.021, 0.008))), brass)
    .add(tipped(cone(-0.04, 0.05, 0, 0.05, 0.005, 0.06), [-0.04, 0.05, 0], [0, 0, 1], 1.2), red)
    .add(together(pole([0.2, -0.02, 0], [0.29, -0.03, 0.01], 0.0145)), red)
    .disc({ at: [0.055, 0.062, 0.067], faces: [0.2, 0.4, 1], r: 0.024, mat: bone, light: [1, 0.8, 0.5, 0.3] })
    .disc({ at: [0.063, 0.062, 0.074], faces: [0.2, 0.4, 1], r: 0.0145, mat: black, light: [1, 0.8, 0.5, 0.3] }), J, { size: 1.16, part: jaws });
  const humps = [[-0.36, 0.15, 0.062, 0.3], [-0.72, 0.115, 0.05, 0.62], [-0.98, 0.075, 0.038, 0.9]].map(([dx, r, thick, start]) => {
    const at: Vec3 = [N[0] + dx, 0, N[2] - 0.02];
    const part = scene.part({ pivot: at, move: [0, 0.035, 0], beats: 4, start });
    scene.put(new Thing()
      .add(shape((x, y, z) => Math.max(length(flat(x, y) - r, 0, z) - thick, -0.06 - y), [0, r / 2, 0], r + thick), (x, y, z) => (flat(x, y) < r - thick * 0.45 ? belly(x, y, bone, brass) : { mat: scales, tone: noise(x * 30, y * 30, z * 30) > 0.2 ? 0.8 : 1.05 }))
      .add(together(...[-0.7, 0, 0.7].map((a) => tipped(cone(Math.sin(a) * (r + thick + 0.018), Math.cos(a) * (r + thick + 0.018), 0, 0.03, 0.004, 0.036), [Math.sin(a) * (r + thick + 0.018), Math.cos(a) * (r + thick + 0.018), 0], [0, 0, 1], -a))), red), at, { part });
    for (const s of [-1, 1]) draw(around(26, (a) => [at[0] + s * r + Math.cos(a) * (thick + 0.045), at[2] + Math.sin(a) * (thick + 0.02)]), bone, { r: 0.016 });
    return part;
  });
  draw(around(30, (a) => [N[0] + Math.cos(a) * 0.13, N[2] + Math.sin(a) * 0.08]), bone, { r: 0.017 });
  const splash = scene.burst({ at: [N[0] + 0.02, 0.05, N[2] + 0.06], count: 70, mat: [bone, tint], r: 0.024, speed: 1.2, gravity: 3.2, seconds: 1.2, spread: 0.9, wide: 0.2 });

  // ── the kraken: a head and five arms with suckers ──
  const Q: Vec3 = [0.86, 0, -0.1];
  const head = scene.part({ pivot: Q, move: [0, 0.02, 0], beats: 3 });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.12, 0, 0.13, 0.17, 0.12), ellipsoid(0.02, 0.28, -0.05, 0.085, 0.1, 0.08)), (x, y, z) => ({ mat: mauve, tone: noise(x * 14, y * 14, z * 14) > 0.32 ? 1.2 : 0.92 }))
    .disc({ at: [-0.062, 0.15, 0.122], faces: [-0.2, 0.4, 1], r: 0.032, mat: bone, light: [1, 0.8, 0.5, 0.3] })
    .disc({ at: [0.062, 0.15, 0.122], faces: [0.2, 0.4, 1], r: 0.032, mat: bone, light: [1, 0.8, 0.5, 0.3] })
    .disc({ at: [-0.056, 0.152, 0.13], faces: [-0.2, 0.4, 1], r: 0.0175, mat: black, light: [1, 0.8, 0.5, 0.3] })
    .disc({ at: [0.056, 0.152, 0.13], faces: [0.2, 0.4, 1], r: 0.0175, mat: black, light: [1, 0.8, 0.5, 0.3] }), Q, { part: head });
  const arms = [[-0.33, 0.04, 0.4, 1], [-0.2, 0.17, 0.32, 1], [0.24, 0.17, 0.34, -1], [0.38, 0.02, 0.42, -1], [0.17, -0.17, 0.46, -1]].map(([dx, dz, h, s], k) => {
    const at: Vec3 = [Q[0] + dx, 0, Q[2] + dz];
    const part = scene.part({ pivot: at, axis: [0, 0.2, 1], swing: 0.13, beats: 3 + (k % 2), start: k * 0.21 });
    const bend: [Vec3, number][] = [[[0, -0.03, 0], 0.052], [[-0.06 * s, h * 0.42, 0], 0.043], [[0.0, h * 0.8, 0], 0.034], [[0.09 * s, h, 0], 0.026], [[0.15 * s, h * 0.86, 0], 0.02], [[0.11 * s, h * 0.76, 0], 0.017]];
    scene.put(new Thing().add(melted(0.016, ...bend.slice(1).map(([p, r], i) => pole(bend[i][0], p, bend[i][1], r))), (x, y, z) => (z > 0.012 && fract(y / 0.07) < 0.42 && x * s < 0.0 + 0.05 ? { mat: bone, tone: 0.95 } : { mat: mauve, tone: 1 })), at, { part });
    draw(around(20, (a) => [at[0] + Math.cos(a) * 0.085, at[2] + Math.sin(a) * 0.055]), bone, { r: 0.0155 });
    return part;
  });
  // A mast between its arms is all that is left of somebody's ship.
  scene.add(together(pole([Q[0] - 0.05, -0.02, Q[2] + 0.24], [Q[0] + 0.05, 0.2, Q[2] + 0.25], 0.0165), pole([Q[0] - 0.05, 0.13, Q[2] + 0.25], [Q[0] + 0.1, 0.09, Q[2] + 0.255], 0.0145)), wood);
  const foam = scene.burst({ at: [Q[0], 0.05, Q[2] + 0.1], count: 70, mat: [bone, tint], r: 0.024, speed: 1.1, gravity: 3, seconds: 1.2, spread: 1.1, wide: 0.32 });

  // ── the wind: a cloud with a face that blows from the corner ──
  const W: Vec3 = [-1.5, 0.12, -0.86];
  const wind = scene.part({ pivot: W, move: [0.015, 0.02, 0], beats: 3 });
  const puffs = new Thing()
    .add(melted(0.04, ellipsoid(0, 0.17, 0, 0.17, 0.155, 0.12), sphere(-0.17, 0.24, -0.02, 0.095), sphere(-0.08, 0.33, -0.03, 0.1), sphere(0.08, 0.33, -0.03, 0.1), sphere(0.17, 0.25, -0.02, 0.09), sphere(-0.19, 0.12, -0.02, 0.08), sphere(0.19, 0.12, -0.02, 0.075)), (x, y, z) => ({ mat: bone, tone: z < 0.03 && noise(x * 11, y * 11, 2) > 0.1 ? 0.82 : 1 }))
    .add(together(sphere(-0.085, 0.12, 0.085, 0.05), sphere(0.085, 0.12, 0.085, 0.05)), { mat: red, tone: 1.24 })
    .add(sphere(0, 0.165, 0.122, 0.024), { mat: bone, tone: 0.86 })
    .add(sphere(0, 0.085, 0.116, 0.027), ink);
  for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) puffs.disc({ at: [s * 0.07 + k * 0.016, 0.21 - 0.0045 * k * k, 0.128 - 0.03 * Math.abs(s * 0.07 + k * 0.016)], faces: [0, 0.3, 1], r: 0.0145, mat: ink, light: [1, 0.8, 0.5, 0.3] });
  scene.put(leaning(puffs, [1, 0, 0], -0.6), [W[0], W[1] + 0.02, W[2] + 0.06], { yaw: 0.34, size: 1.1, part: wind });
  const gust = scene.burst({ at: [W[0] + 0.12, W[1] + 0.1, W[2] + 0.13], count: 90, mat: [bone, tint], r: 0.032, speed: 1.75, gravity: 0, seconds: 1.8, spread: 0.24, wide: 0.05, way: [0.86, 0.02, 0.62] });

  // ── the galleon ──
  const S: Vec3 = [0.22, 0.03, 0.36];
  const who = scene.follower({ home: S, front: [1, 0, 0], from: [-1.52, 0.03, 0.14], to: [1.52, 0.03, 0.56], speed: 0.85, strolls: 40 });
  const bobs = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.045, move: [0, 0.012, 0], beats: 6, with: { who } });
  const hull = (x: number) => 0.09 * Math.sqrt(Math.max(0.002, 1 - clamp((x - 0.02) / 0.26, 0, 1) ** 2)) * (x < -0.2 ? 0.86 : 1);
  const rail = (x: number) => 0.11 + 0.09 * clamp((-x - 0.08) / 0.18, 0, 1) ** 1.4 + 0.05 * clamp((x - 0.12) / 0.15, 0, 1);
  const galleon = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(z) - hull(x) * (0.72 + 1.6 * clamp(y, 0, 0.2)), y - rail(x), -0.03 - y, -0.28 - x, x - 0.28 - y * 0.35) * 0.7, [0, 0.08, 0], 0.4), (x, y, _z, _nx, up) => (up > 0.6 ? { mat: brass, tone: 1.1 } : rail(x) - y < 0.028 ? red : Math.abs(y - 0.075) < 0.016 && fract(x / 0.07) < 0.4 ? ink : { mat: wood, tone: 0.95 }))
    .add(together(pole([0.26, 0.15, 0], [0.42, 0.24, 0], 0.0165, 0.012), ...[[-0.17, 0.44], [0.01, 0.58], [0.17, 0.46]].map(([x, h]) => pole([x, 0.05, 0], [x, h, 0], 0.0155))), ink);
  for (const [x, y, w, h] of [[-0.17, 0.32, 0.085, 0.075], [0.01, 0.26, 0.125, 0.08], [0.01, 0.43, 0.092, 0.066], [0.17, 0.25, 0.105, 0.07], [0.17, 0.385, 0.076, 0.052]]) {
    // Each sail bellies forward, and is braced round so that it shows from the side.
    const sail = shape((X, Y, Z) => Math.max(Math.abs(X - 0.05 * (1 - (Z / w) ** 2) * (1 - (Y / h) ** 2)) - 0.016, Math.abs(Z) - w * (1 - 0.12 * (Y / h)), Math.abs(Y) - h) * 0.85, [0.02, 0, 0], w + 0.06);
    galleon.with(new Thing().add(sail, (_X, Y, Z) => (x === 0.01 && fract(Z / 0.082 + 0.5) < 0.4 ? red : { mat: bone, tone: Y > h - 0.02 ? 0.8 : 1.08 })), [x + 0.012, y, 0], -1.18);
  }
  galleon.add(shape((x, y, z) => Math.max(Math.abs(z) - 0.0165, Math.abs(y - 0.61) - 0.026, x - 0.01, -0.1 - x), [-0.045, 0.61, 0], 0.07), red);
  scene.put(galleon, S, { part: bobs, size: 1.36 });
  const wake = scene.part({ with: { who, when: "goes" } });
  for (let k = 0; k < 40; k++) scene.disc({ at: [S[0] - 0.36 - 0.4 * (k / 40), 0.055, S[2] + (k % 2 ? 1 : -1) * (0.05 + 0.1 * (k / 40)) + kit.between(-0.012, 0.012)], faces: [0, 0.8, 0.6], r: kit.between(0.014, 0.022), mat: bone, moves: DISC.part + wake, light: [1, 0.8, 0.5, 0.3] });
  const shots = scene.burst({ who, at: [S[0], 0.13, S[2] + 0.12], count: 80, mat: [bone, iron], r: 0.034, speed: 0.85, gravity: -0.08, seconds: 1.5, spread: 0.36, wide: 0.14, way: [0, 0.25, 1] });

  // ── what lies on the map: a candle, an ink pot with its quill, coins and a spyglass ──
  const L: Vec3 = [-1.62, lie(-1.62, 1.0) + 0.02, 0.98];
  scene.put(new Thing()
    .add(lathe([0, 0, 0], [[0, 0.17], [0.03, 0.18], [0.045, 0.15], [0.05, 0.055], [0.11, 0.05], [0.12, 0.058], [0.13, 0.0]]), brass)
    .add(tipped(ring(0.2, 0.045, 0, 0.045, 0.0165), [0.2, 0.045, 0], [1, 0, 0], Math.PI / 2), brass)
    .add(melted(0.012, cylinder(0, 0.24, 0, 0.047, 0.13, 0.012), capsule([0.04, 0.33, 0.018], [0.05, 0.25, 0.022], 0.016), capsule([-0.03, 0.34, 0.036], [-0.036, 0.22, 0.042], 0.0165)), bone)
    .add(pole([0, 0.36, 0], [0, 0.4, 0], 0.0145), ink)
    .lamp([0, 0.52, 0.02], { reach: 1.7, power: 1.05, group: 1, halo: 0.42 }), L, { size: 1.15 });
  const flame = scene.part({ pivot: [L[0], L[1] + 0.44, L[2]], axis: [0, 0, 1], swing: 0.1, beats: 9 });
  scene.put(new Thing().add(melted(0.02, sphere(0, 0.05, 0, 0.042), cone(0, 0.12, 0, 0.034, 0.005, 0.06)), (_x, y, z) => (z > 0.018 && y < 0.09 ? bone : ember)), [L[0], L[1] + 0.44, L[2]], { size: 1.1, part: flame });
  const P: Vec3 = [1.52, lie(1.52, 0.98) + 0.02, 0.98];
  scene.put(new Thing()
    .add(without(melted(0.02, cylinder(0, 0.075, 0, 0.115, 0.075, 0.03), cylinder(0, 0.165, 0, 0.055, 0.03, 0.01)), cylinder(0, 0.2, 0, 0.036, 0.06)), (x, y, z) => (y > 0.185 ? brass : { mat: kit.mat("bottle", { surface: "pine", gain: 0.8, glow: 0.3 }), tone: x < -0.05 && z > 0.03 ? 1.7 : 1 }))
    .add(cylinder(0, 0.135, 0, 0.034, 0.01), ink), P);
  const QUILL: Vec3 = [P[0], P[1] + 0.17, P[2]];
  const quill = scene.part({ pivot: QUILL, axis: [0, 0, 1], swing: 0.02, beats: 2 });
  const vane = unit([0.42, 0.88, -0.1]);
  const feather = new Thing().add(pole([0, 0, 0], [vane[0] * 0.66, vane[1] * 0.66, vane[2] * 0.66], 0.0145, 0.01), ink);
  for (let k = 0; k < 40; k++) for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { const u = 0.17 + (k / 40) * 0.5; const w = 0.075 * Math.sin(Math.PI * clamp((u - 0.13) / 0.6, 0, 1)) ** 0.6; if (j / 4 > 1 || (k % 13 === 5 && j > 2)) continue; feather.disc({ at: [vane[0] * (u + j * 0.012) + s * vane[1] * w * (j / 4), vane[1] * (u + j * 0.012) - s * vane[0] * w * (j / 4), vane[2] * u + 0.01], faces: [0, 0.4, 1], r: 0.019, mat: j > 3 && s > 0 ? red : bone, tone: s > 0 ? 0.92 : 1.02, light: [1, 0.8, 0.5, 0.4] }); }
  scene.put(feather, QUILL, { part: quill });
  const drops = scene.burst({ at: [P[0], P[1] + 0.22, P[2]], count: 26, mat: ink, r: 0.021, speed: 0.95, gravity: 3.2, seconds: 1, spread: 0.8, wide: 0.02 });
  for (const [x, z, n] of [[1.24, 1.13, 1], [1.13, 1.19, 1], [1.21, 1.24, 2]]) for (let k = 0; k < n; k++) scene.add(cylinder(x + 0.008 * k, lie(x, z) + 0.036 + k * 0.03, z, 0.052, 0.013, 0.005), (X, _y, Z) => ({ mat: brass, tone: flat(X - x, Z - z) < 0.03 ? 0.8 : 1.1 }));
  const Y: Vec3 = [-0.32, lie(-0.1, 1.14) + 0.075, 1.16];
  const tube = (from: number, to: number, r: number, mat: number) => tippedTube(from, to, r, mat, brass);
  const slides = [scene.part({ pivot: Y }), scene.part({ pivot: Y })];
  scene.put(tube(-0.2, 0.2, 0.062, wood), Y, { yaw: 0.06 });
  scene.put(tube(-0.19, 0.225, 0.05, red), Y, { yaw: 0.06, part: slides[0] });
  scene.put(tube(-0.18, 0.25, 0.038, wood), Y, { yaw: 0.06, part: slides[1] });

  // ── what a touch does ──
  scene.spot("Fire the galleon's cannons", { who, at: [S[0], 0.26, S[2]] }, 0.34, act.burst(shots), act.swing(bobs, 1.4, { turn: 0.2 }));
  scene.spot("Dip the quill in the ink", [P[0] + 0.1, P[1] + 0.35, P[2]], 0.28, act.hop(quill, 1.3, 0.24, { turn: 0.24 }), act.burst(drops, 1.05));
  scene.spot("Light or put out the candle", [L[0], L[1] + 0.32, L[2]], 0.26, act.lamps(1), act.flip(flame, 0.2, { move: [0, -60, 0] }));
  scene.spot("Open or close the treasure chest", [B[0], B[1] + 0.1, B[2]], 0.19, act.flip(lid, 0.7, { turn: -1.9 }), act.burst(coins, 0.3));
  scene.spot("Open or close the spyglass", [Y[0] + 0.12, Y[1], Y[2]], 0.26, act.flip(slides[0], 0.7, { move: [0.27, 0, -0.016] }), act.flip(slides[1], 0.9, { move: [0.52, 0, -0.031] }));
  scene.spot("Spin the compass rose", R, 0.36, act.spin(rose, 2.4, 3));
  scene.spot("Stir the whirlpool", POOL, 0.28, act.spin(whirl, 3.4, -5));
  scene.spot("Let the wind blow the ship", [W[0], W[1] + 0.2, W[2]], 0.32, act.swing(wind, 1.6, { move: [-0.05, 0.02, -0.04] }), act.burst(gust, 0.15), act.send(who, [1.5, 0.03, 0.42], 6, 0.5));
  scene.spot("Let bats fly from the skull", [K[0], 0.34, K[2]], 0.3, act.burst(bats));
  scene.spot("Make the volcano erupt", [V[0], 0.36, V[2]], 0.32, act.burst(lava), act.burst(lava, 1.0));
  scene.spot("Let the sea serpent rise", [[N[0] - 0.9, 0.12, N[2]], [N[0], 0.3, N[2]]], 0.24, ...[serpent, jaws].map((p) => act.go(p, 3, { move: [0, 0.2, 0] })), ...humps.map((p, i) => act.hop(p, 0.9, 0.12, { after: 0.3 + i * 0.22 })), act.burst(splash, 0.15));
  scene.spot("Let the kraken wave its arms", [Q[0], 0.24, Q[2]], 0.42, ...arms.map((p, i) => act.swing(p, 2.4, { turn: (i % 2 ? -1 : 1) * 0.5, after: i * 0.09 })), act.hop(head, 1.2, 0.09), act.burst(foam, 0.1));
  return scene;
}

/** One length of a spyglass, along x, with a brass ring at each end. */
function tippedTube(from: number, to: number, r: number, mat: number, brass: number): Thing {
  const [mid, half] = [(from + to) / 2, (to - from) / 2];
  return new Thing().add(tipped(cylinder(mid, 0, 0, r, half, 0.006), [mid, 0, 0], [0, 0, 1], Math.PI / 2), (x) => (x < from + 0.045 || x > to - 0.045 ? { mat: brass, tone: 1.08 } : { mat, tone: 1.05 }));
}
