import { onLine, Rails } from "../../../src/studio/backdrop/engine/world-rails";
import { beast, burstOf, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, melted, mix, noise, pole, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";

/** The country below: half its width and depth. How high the geese fly over it. */
const [W, D, UP] = [2.85, 2.05, 1.36];
/** The railway goes round the village: its middle, and how far out it runs. */
const LINE = { x: 0.42, z: -0.12, a: 1.78, b: 1.06 };
const TAU = Math.PI * 2;

/** The field a place lies in: what grows there (0 to 1), how far it is from the hedge, and where in it. */
function field(x: number, z: number): { kind: number; edge: number; u: number; v: number } {
  const bend = 0.2 * noise(x * 0.6, 3, z * 0.6);
  const v = (z * 0.95 - x * 0.31) / 0.62 + bend + 0.2;
  const u = (x * 0.95 + z * 0.31) / 0.9 + bend + Math.floor(v) * 0.41;
  const [fu, fv] = [fract(u), fract(v)];
  return { kind: shadeOf(Math.floor(u) * 7 + 60, Math.floor(v) + 21), edge: Math.min(Math.min(fu, 1 - fu) * 0.9, Math.min(fv, 1 - fv) * 0.62), u: fu * 0.9, v: fv * 0.62 };
}
const riverAt = (z: number) => -0.62 + 0.3 * z + 0.34 * Math.sin(z * 1.7 + 0.4);
/** Below 0 in the river, and in the pond it runs through. */
const river = (x: number, z: number) => Math.abs(x - riverAt(z)) * 0.88 - 0.095 - 0.34 * Math.exp(-(((z - 1.1) / 0.3) ** 2));
const track = (x: number, z: number) => Math.abs(flat((x - LINE.x) / LINE.a, (z - LINE.z) / LINE.b) - 1) * 1.36;
const hillOf = (x: number, z: number) => 0.05 * noise(x * 0.8, 1, z * 0.8) + 0.24 * Math.exp(-1.6 * flat((x + 1.86) / 0.6, (z + 0.56) / 0.46) ** 2);

export function wildGeese(): Scene {
  const scene = new Scene("wild-geese", "Wild geese", { rock: "#8C8378", grass: "#7DB65A", wall: "#F6EAD2", roof: "#CC5A3C", wood: "#96683F", water: "#4FB4DE", light: "#F6C14A", pine: "#2F6B4B", cloth: "#E5493F", bloom: "#A98AE0", metal: "#4A5470", snow: "#FFFFFF" });
  scene.about = "Six geese and one late duckling cross a gap in the clouds. Lead them, and whoever is below looks up and jumps.";
  scene.words = "goose geese birds sky clouds flying flight fields farm village church train windmill river ducks sheep above aerial autumn migration";
  scene.view = { yaw: -0.2, pitch: 0.66, distance: 17, target: [0, 0.35, 0] };
  scene.light = "day";
  scene.key = [-0.62, 0.62, 0.36];
  scene.lampColour = "#FFDFA0";
  scene.sky = skyLike("look-frost-bloom", { stops: ["#2B67B0", "#4C93D2", "#79B6E6", "#B9DDF4"], loop: 60 });
  const kit = new Kit(scene, 2024);
  const [white, black, dark] = [kit.mat("white", { gain: 1, glow: 0.42 }), kit.mat("black", { gain: 0.7 }), kit.mat("dark")];
  const [meadow, wheat, earth, lilac, clover, hedge] = [kit.mat("meadow", { surface: "grass", gain: 0.9, glow: 0.1, grain: 0.06 }), kit.mat("wheat", { surface: "light", gain: 0.76, glow: 0.4, grain: 0.05 }), kit.mat("earth", { surface: "wood", gain: 0.82, glow: 0.12, grain: 0.06 }), kit.mat("lilac", { surface: "bloom", gain: 0.86, glow: 0.2, grain: 0.05 }), kit.mat("clover", { surface: "grass", gain: 0.72, glow: 0.1, grain: 0.06 }), kit.mat("hedge", { surface: "pine", gain: 1, glow: 0.06, grain: 0.1 })];
  const water = kit.mat("stream", { surface: "water", gain: 0.96, glow: 0.24, grain: 0.02 });
  const [gravel, mist] = [kit.mat("gravel", { surface: "wall", gain: 0.72, glow: 0.2, grain: 0.05 }), kit.mat("mist", { surface: "snow", gain: 1.02, glow: 0.56, grain: 0.03, soft: true })];
  const [plaster, tiles, red, beak] = [kit.mat("wall", { gain: 1.06, glow: 0.3 }), kit.mat("roof", { gain: 1, glow: 0.2 }), kit.mat("red", { surface: "cloth", gain: 0.92, glow: 0.26 }), kit.mat("beak", { surface: "roof", gain: 1.3, glow: 0.5 })];
  const fluff = kit.mat("fluff", { surface: "light", gain: 1.04, glow: 0.76, grain: 0.02 });
  const [lit, wool] = [kit.mat("lit2"), kit.mat("wool", { surface: "wall", gain: 1.04, glow: 0.5, grain: 0.07 })];
  const [stone, trunk] = [kit.mat("rock"), kit.mat("wood")];

  // ── the country below, seen through a gap in the clouds ──
  const rim = (x: number, z: number) => flat(x / W, z / D) - 1 + 0.05 * noise(x * 1.3, 4, z * 1.3);
  const lie = (x: number, z: number) => {
    const [r, t] = [river(x, z), track(x, z)];
    const crop = field(x, z);
    const grown = crop.kind > 0.3 && crop.kind < 0.52 ? 0.035 : 0;
    const h = hillOf(x, z) + (r < 0.03 || t < 0.07 ? 0 : crop.edge < 0.028 ? 0.055 + 0.025 * noise(x * 9, 2, z * 9) : grown);
    return r < 0 ? hillOf(x, z) - 0.045 : h;
  };
  const crops = (x: number, z: number): Paint => {
    const { kind, edge, u, v } = field(x, z);
    if (edge < 0.032) return { mat: hedge, tone: 0.9 + 0.25 * noise(x * 11, 3, z * 11) };
    const rows = (w: number, a: number) => (fract(a / w) < 0.5 ? 1.08 : 0.84);
    if (kind < 0.3) return { mat: meadow, tone: 1 + 0.08 * noise(x * 3, 1, z * 3) };
    if (kind < 0.52) return { mat: wheat, tone: Math.abs(fract(u / 0.3) - 0.5) < 0.07 ? 0.76 : 1.02 };
    if (kind < 0.7) return { mat: earth, tone: rows(0.105, v) };
    if (kind < 0.84) return { mat: fract(v / 0.12) < 0.62 ? lilac : clover, tone: 1 };
    return { mat: clover, tone: rows(0.13, u) };
  };
  scene.add(shape((x, y, z) => Math.max(rim(x, z) * 1.7, y - lie(x, z), -0.16 - y) * 0.62, [0, 0, 0], 3.5), (x, y, z, _nx, ny) => {
    if (y < -0.08 || ny < 0.2) return null;
    if (river(x, z) < 0) return { mat: water, tone: 0.94 + 0.12 * noise(x * 4, 1, z * 2) + (river(x, z) > -0.035 ? 0.4 : 0) };
    if (river(x, z) < 0.045) return { mat: meadow, tone: 1.18 };
    if (track(x, z) < 0.055) return { mat: gravel, tone: 1 };
    return crops(x, z);
  });
  for (let k = 0; k < 150; k++) { const a = (k / 150) * TAU; const [x, z] = [LINE.x + Math.cos(a) * LINE.a, LINE.z + Math.sin(a) * LINE.b]; const [nx, nz] = unit([Math.cos(a) / LINE.a, 0, Math.sin(a) / LINE.b]).filter((_, i) => i !== 1); for (const s of [-0.026, 0, 0.026]) scene.disc({ at: [x + nx * s, Math.max(0.0, hillOf(x, z)) + 0.02, z + nz * s], faces: [0, 1, 0.4], r: 0.0135, mat: dark }); }
  // Bridges where the line crosses the water.
  for (let k = 0; k < 360; k++) {
    const a = (k / 360) * TAU;
    const [x, z] = [LINE.x + Math.cos(a) * LINE.a, LINE.z + Math.sin(a) * LINE.b];
    if (river(x, z) > 0.02) continue;
    const [ox, oz] = [Math.cos(a) / LINE.a, Math.sin(a) / LINE.b].map((v, _i, l) => v / flat(l[0], l[1]));
    for (const s of [-0.062, 0.062]) scene.disc({ at: [x + ox * s, hillOf(x, z) + 0.03, z + oz * s], faces: [0, 1, 0.8], r: 0.02, mat: stone, tone: 1.3 });
    for (const s of [-0.03, 0, 0.03]) scene.disc({ at: [x + ox * s, hillOf(x, z) + 0.005, z + oz * s], faces: [0, 1, 0.4], r: 0.026, mat: gravel });
  }

  // ── the village inside the loop ──
  const on = (x: number, z: number): Vec3 => [x, hillOf(x, z), z];
  const cottage = (w: number, d: number, i: number) => new Thing()
    .add(box(0, 0.05, 0, w, 0.1, d, 0.01), (x, y, _z, _nx, ny, nz) => (ny < -0.5 ? null : nz > 0.5 && y > 0.045 && y < 0.105 && Math.abs(fract(x / 0.1 + 0.5) - 0.5) < 0.24 ? { mat: lit, tone: 1 } : { mat: plaster, tone: 1 }))
    .add(gable(0, 0.145, 0, w + 0.025, d + 0.03, 0.12, 0.02), { mat: i % 4 === 3 ? dark : tiles, tone: 1 + 0.12 * (i % 3) })
    .add(box(w * 0.5, 0.26, 0, 0.025, 0.055, 0.025), { mat: tiles, tone: 0.8 });
  ([[0.3, -0.58, 0.2], [0.72, -0.28, -0.1], [1.36, -0.3, 0.5], [1.62, -0.62, 0.2], [1.12, 0.08, 0.1], [0.56, 0.14, -0.4], [1.64, -0.02, -0.3], [0.62, -0.86, 0.1]] as const).forEach(([x, z, yaw], i) => scene.put(cottage(0.115 + 0.03 * (i % 2), 0.075, i), on(x, z), { yaw }));
  const C = on(1.04, -0.6);
  const church = new Thing()
    .add(box(0.12, 0.08, 0, 0.17, 0.12, 0.085, 0.01), (x, y, _z, _nx, ny, nz) => (ny < -0.5 ? null : nz > 0.5 && y > 0.04 && y < 0.15 && Math.abs(fract(x / 0.085) - 0.5) < 0.22 ? { mat: lit, tone: 1 } : { mat: plaster, tone: 1.02 }))
    .add(gable(0.12, 0.19, 0, 0.19, 0.11, 0.15, 0.02), { mat: tiles, tone: 0.9 })
    .add(box(-0.12, 0.2, 0, 0.08, 0.24, 0.08, 0.008), (x, y, z, nx, ny, nz) => (ny < -0.5 ? null : y > 0.32 && y < 0.41 && Math.abs(nz > 0.5 ? x + 0.12 : z) < 0.03 && Math.abs(nx) + Math.abs(nz) > 0.5 ? { mat: dark, tone: 1 } : { mat: plaster, tone: 1.02 }))
    .add(shape((x, y, z) => Math.max((Math.max(Math.abs(x + 0.12), Math.abs(z)) - 0.1 + (y - 0.43) * 0.26) * 0.95, 0.43 - y, y - 0.8), [-0.12, 0.6, 0], 0.3), { mat: dark, tone: 1.5 })
    .add(sphere(-0.12, 0.83, 0, 0.03), { mat: fluff, tone: 1 });
  scene.put(church, C, { yaw: 0.12 });
  scene.lamp([0.95, 0.3, -0.25], { reach: 1, power: 0.6, group: 1 });

  const tree = (h: number, r: number, i: number) => new Thing().add(pole([0, -0.02, 0], [0, h * 0.5, 0], 0.017), trunk).add(ellipsoid(0, h * 0.66, 0, r, h * 0.42, r), (_x, y) => ({ mat: i % 5 === 1 ? wheat : i % 5 === 3 ? hedge : meadow, tone: 0.72 + 0.34 * clamp(y / h, 0, 1) }));
  const free = (x: number, z: number) => rim(x, z) < -0.12 && river(x, z) > 0.08 && track(x, z) > 0.12;
  for (let i = 0; i < 46; i++) {
    const [x, z] = [mix(-W, W, shadeOf(i, 1)), mix(-D, D, shadeOf(i, 2))];
    if (!free(x, z) || field(x, z).edge > 0.09 || flat(x + 1.86, z + 0.56) < 0.5 || flat(x - 1, (z + 0.3) * 1.3) < 0.62) continue;
    scene.put(tree(0.17 + 0.07 * shadeOf(i, 4), 0.07 + 0.025 * shadeOf(i, 5), i), [x, hillOf(x, z), z]);
  }
  for (let i = 0; i < 15; i++) { const [x, z] = [1.75 + 0.62 * (shadeOf(i, 6) - 0.5) * 1.5, -1.32 + 0.44 * (shadeOf(i, 7) - 0.5)]; if (free(x, z)) scene.put(new Thing().add(cone(0, 0.16, 0, 0.085, 0.006, 0.15), { mat: hedge, tone: 0.9 + 0.3 * shadeOf(i, 8) }), [x, hillOf(x, z), z], { size: 0.9 + 0.35 * shadeOf(i, 9) }); }

  // ── a windmill on its hill ──
  const M = on(-1.86, -0.56);
  scene.add(shape((x, y, z) => flat(x - M[0], z - M[2]) - 0.125 + 0.13 * (y - M[1]), [M[0], M[1] + 0.2, M[2]], 0.34), (x, y, z) => (y > M[1] + 0.44 || y < M[1] - 0.05 ? null : z > M[2] && Math.abs(x - M[0]) < 0.028 && (y < M[1] + 0.1 || Math.abs(y - M[1] - 0.24) < 0.03) ? { mat: dark, tone: 1 } : { mat: plaster, tone: 1.04 }));
  scene.add(melted(0.01, ellipsoid(M[0], M[1] + 0.42, M[2], 0.095, 0.09, 0.095)), { mat: tiles, tone: 0.95 });
  const HUB: Vec3 = [M[0] + 0.02, M[1] + 0.42, M[2] + 0.13];
  // ── the geese: the first one leads, the others keep its track to its left and right ──
  const ring = Array.from({ length: 10 }, (_, k): Vec3 => [0.05 + 1.5 * Math.cos((k / 10) * TAU + 2.7), UP, 0.56 + 0.86 * Math.sin((k / 10) * TAU + 2.7)]);
  const round = new Rails(ring, true).long;
  const start = onLine(ring, 0);
  const lead = scene.follower({ home: start.at, front: start.way, from: [-1.75, UP, -0.3], to: [1.75, UP, 1.2], speed: 1.4, circles: 0.8, round: { through: ring, laps: 2 } });
  const sails = scene.part({ pivot: HUB, axis: [0, 0, 1], turns: 5, near: { reach: 0.9, wakes: true, of: [lead], stays: 3 } });
  for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2) + 0.4; const [c, s] = [Math.cos(a), Math.sin(a)]; scene.add(pole(HUB, [HUB[0] + c * 0.34, HUB[1] + s * 0.34, HUB[2]], 0.014), trunk, { part: sails }); for (let u = 0.1; u < 0.34; u += 0.024) for (let v = 0.012; v < 0.09; v += 0.022) scene.disc({ at: [HUB[0] + c * u - s * v, HUB[1] + s * u + c * v, HUB[2] + 0.012], faces: [0, 0.4, 1], r: 0.0155, mat: white, part: sails }); }
  scene.add(sphere(...HUB, 0.032), dark, { part: sails });

  const goose = (o: { scarf?: number; duck?: boolean }): { body: Thing; wing: (s: number) => Thing } => {
    const coat = o.duck ? fluff : white;
    const body = new Thing()
      .add(melted(0.03, ellipsoid(0, 0, 0, 0.092, 0.085, 0.19), ellipsoid(0, 0.01, -0.21, 0.05, 0.022, 0.07)), { mat: coat, tone: 1 })
      .add(o.duck ? pole([0, 0.03, 0.14], [0, 0.07, 0.2], 0.05) : melted(0.02, pole([0, 0.01, 0.15], [0, 0.05, 0.38], 0.042, 0.034), sphere(0, 0.055, 0.41, 0.052)), { mat: coat, tone: 1 });
    if (o.duck) body.add(sphere(0, 0.08, 0.23, 0.078), { mat: coat, tone: 1.02 });
    const at = o.duck ? 0.32 : 0.48;
    body.add(ellipsoid(0, o.duck ? 0.06 : 0.045, at, 0.03, 0.018, 0.052), { mat: beak, tone: 1 });
    for (const s of [-1, 1]) for (const [p, q] of [[0, 0], [0.008, 0.012]]) body.disc({ at: [s * (o.duck ? 0.056 : 0.034), (o.duck ? 0.135 : 0.096) + p, at - 0.075 + q], faces: [s * 0.6, 0.8, 0.2], r: 0.015, mat: black, light: [1, 0.9, 0, 0] });
    if (o.scarf !== undefined) body.add(tipped(cylinder(0, 0.03, 0.27, 0.056, 0.03, 0.01), [0, 0.03, 0.27], [1, 0, 0], Math.PI / 2), { mat: o.scarf, tone: 1 }).add(melted(0.01, pole([0.03, 0.06, 0.25], [0.12, 0.12, 0.06], 0.026), pole([0.12, 0.12, 0.06], [0.15, 0.1, -0.08], 0.026)), { mat: o.scarf, tone: 1 });
    // Its shadow, on the fields.
    for (let x = -0.52; x <= 0.52; x += 0.04) for (let z = -0.2; z <= 0.4; z += 0.04) if (flat(x / 0.1, z / 0.24) < 1 || flat(x / 0.52, (z - 0.02) / 0.1) < 1 || (Math.abs(x) < 0.04 && z > 0)) body.disc({ at: [x + 0.28, -(UP - 0.1) / 0.8, z - 0.1], faces: [0, 1, 0], r: 0.029, mat: shade, light: [0.9, 0.7, 0.2, 0.2] });
    const wing = (s: number) => new Thing().add(melted(0.03, tipped(ellipsoid(s * 0.17, 0, 0.03, 0.18, 0.026, 0.11), [0, 0, 0], [0, 1, 0], s * 0.1), tipped(ellipsoid(s * 0.4, 0, 0.0, 0.16, 0.022, 0.075), [s * 0.3, 0, 0], [0, 1, 0], s * 0.34)), (x) => (o.duck ? { mat: coat, tone: 0.9 } : Math.abs(x) > 0.4 ? { mat: black, tone: 1.5 } : { mat: coat, tone: 0.98 }));
    return { body, wing };
  };
  const shade = kit.mat("shade", { surface: "pine", gain: 0.62, grain: 0, soft: true });
  const flock = [{ gap: 0, side: 0, size: 0.72 }, ...[1, 2, 3].flatMap((k) => [-1, 1].map((s) => ({ gap: 0.4 * k, side: s * 0.42 * k, size: 0.66 })))].map(({ gap, side, size }, i, all) => {
    const { at, way } = onLine(ring, 1 - gap / round);
    const who = i ? scene.follower({ home: at, front: way, after: { who: lead, gap } }) : lead;
    const across: Vec3 = [-way[2], 0, way[0]];
    const last = i === all.length - 1;
    const place: Vec3 = [at[0] + across[0] * side, at[1] + (i ? 0.05 * ((i * 3) % 5 - 2) : 0.05), at[2] + across[2] * side];
    const yaw = Math.atan2(way[0], way[2]);
    const { body, wing } = goose({ duck: last, scarf: i ? undefined : red });
    const s = last ? 0.58 : size;
    scene.put(body, place, { yaw, size: s, part: scene.part({ pivot: place, with: { who } }) });
    for (const e of [-1, 1]) {
      const hinge: Vec3 = [place[0] + Math.cos(yaw) * e * 0.05 * s, place[1] + 0.04 * s, place[2] - Math.sin(yaw) * e * 0.05 * s];
      scene.put(wing(e), hinge, { yaw, size: s, part: scene.part({ pivot: hinge, axis: way, swing: e * (last ? 0.75 : 0.5), beats: last ? 40 : 26, start: (i * 0.9) % 6, with: { who } }) });
    }
    return { who, across, side };
  });

  // ── the train, always on its round ──
  const loop = Array.from({ length: 16 }, (_, k): Vec3 => { const a = (k / 16) * TAU; const [x, z] = [LINE.x + Math.cos(a) * LINE.a, LINE.z + Math.sin(a) * LINE.b]; return [x, 0.03 + Math.max(0, hillOf(x, z)) * 0.6, z]; });
  const long = new Rails(loop, true).long;
  const first = onLine(loop, 0);
  const engine = scene.follower({ home: first.at, front: first.way, from: [-1.5, 0.02, -1.25], to: [2.25, 0.04, 1], speed: 1, shy: { near: 0.05 }, round: { through: loop, laps: 1 } });
  for (const [i, gap] of [0, 0.29, 0.55, 0.81].entries()) {
    const { at, way } = onLine(loop, 1 - gap / long);
    const who = i ? scene.follower({ home: at, front: way, after: { who: engine, gap } }) : engine;
    const car = i
      ? new Thing().add(box(0, 0.075, 0, 0.052, 0.045, 0.1, 0.01), (_x, y, z, nx) => ({ mat: Math.abs(nx) > 0.5 && y > 0.075 && y < 0.105 && fract(z / 0.05) < 0.6 ? fluff : red, tone: 1 })).add(box(0, 0.128, 0, 0.056, 0.012, 0.104, 0.006), { mat: white, tone: 0.9 })
      : new Thing().add(together(capsule([0, 0.08, -0.02], [0, 0.08, 0.11], 0.046), box(0, 0.03, 0, 0.05, 0.02, 0.12, 0.006)), { mat: dark, tone: 1.7 }).add(box(0, 0.105, -0.075, 0.055, 0.07, 0.045, 0.008), { mat: fluff, tone: 1 }).add(pole([0, 0.1, 0.09], [0, 0.18, 0.09], 0.02, 0.026), dark);
    scene.put(car, at, { yaw: Math.atan2(way[0], way[2]), size: 1.12, part: scene.part({ pivot: at, with: { who } }) });
  }

  // ── who looks up ──
  const near = (at: Vec3, move: Vec3 = [0, 0.05, 0]) => ({ reach: 0.95, wakes: true as const, of: [lead], at, move, stays: 0.6 });
  const kids = ([[-1.5, 1.05, red, 2], [-1.26, 1.18, fluff, 5], [-1.02, 1.04, lilac, 1]] as const).map(([x, z, coat, beat]) => {
    const at = on(x, z);
    const part = scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.3, beats: 14 + beat, start: beat, near: near(at) });
    scene.put(person(kit, { coat, legs: dark, hat: "cap", hatMat: coat, wave: true }), at, { yaw: -0.2, size: 0.56, part });
    return part;
  });
  const K = on(-0.92, 0.72);
  const plough = scene.part({ pivot: K, near: { reach: 0.8, of: [lead], move: [-0.34, 0, 0.1], stays: 2 } });
  scene.put(new Thing()
    .add(together(box(0, 0.09, 0.05, 0.04, 0.035, 0.08, 0.01), box(0, 0.12, -0.05, 0.05, 0.07, 0.04, 0.01)), { mat: red, tone: 1 })
    .add(box(0, 0.2, -0.05, 0.06, 0.01, 0.05), { mat: white, tone: 1 })
    .add(together(...[-1, 1].flatMap((s) => [tipped(cylinder(s * 0.065, 0.06, -0.06, 0.06, 0.018), [s * 0.065, 0.06, -0.06], [0, 0, 1], Math.PI / 2), tipped(cylinder(s * 0.055, 0.035, 0.1, 0.035, 0.014), [s * 0.055, 0.035, 0.1], [0, 0, 1], Math.PI / 2)])), dark), K, { yaw: -1.3, size: 1.15, part: plough });
  const S = on(-2.12, 0.42);
  const scarecrow = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.16, beats: 12, near: near([S[0], S[1] + 0.2, S[2]], [0, 0, 0]) });
  scene.put(new Thing()
    .add(together(pole([0, -0.05, 0], [0, 0.3, 0], 0.017), pole([-0.15, 0.22, 0], [0.15, 0.22, 0], 0.017)), trunk)
    .add(box(0, 0.19, 0, 0.055, 0.07, 0.03, 0.02), { mat: red, tone: 1 })
    .add(sphere(0, 0.32, 0, 0.05), { mat: plaster, tone: 1 })
    .add(together(cylinder(0, 0.35, 0, 0.09, 0.01), cone(0, 0.385, 0, 0.05, 0.02, 0.035)), { mat: earth, tone: 1.2 }), S, { size: 1.05, part: scarecrow });
  const sheepAt = on(2.12, 0.66);
  const sheep = [0, 1].map((half) => {
    const part = scene.part({ pivot: sheepAt, axis: [0, 0, 1], near: { reach: 0.9, of: [lead], at: sheepAt, move: half ? [0.16, 0, 0.1] : [-0.14, 0, -0.08], stays: 1 } });
    for (let i = half; i < 7; i += 2) {
      const [x, z] = [sheepAt[0] + 0.62 * (shadeOf(i, 31) - 0.5), sheepAt[2] + 0.46 * (shadeOf(i, 32) - 0.5)];
      scene.put(beast(kit, { coat: wool, long: 0.13, wide: 0.075, deep: 0.075, legs: 0.05, thick: 0.02, head: 0.045, snout: dark, ears: "side", tail: "short", wool: true }), on(x, z), { yaw: shadeOf(i, 33) * 6, size: 0.92, part });
    }
    return part;
  });
  const P: Vec3 = [riverAt(1.1), 0, 1.1];
  const ducks = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [P[0], 0, P[2]], axis: [0, 1, 0], swing: 0.12, beats: 3, start: s + 1, near: { reach: 0.5, of: [lead], at: P, move: [s * 0.16, 0.34, 0.06], turn: s * 0.5, stays: 0.8 } });
    for (const [x, z] of s < 0 ? [[-0.2, 0.04], [-0.08, -0.1]] : [[0.12, 0.08], [0.2, -0.06]]) scene.put(new Thing().add(melted(0.02, ellipsoid(0, 0.03, 0, 0.034, 0.03, 0.058), sphere(0, 0.075, 0.042, 0.027)), (_x, y) => ({ mat: y > 0.06 ? hedge : earth, tone: 1.3 })).add(ellipsoid(0, 0.07, 0.078, 0.014, 0.008, 0.02), beak), [P[0] + x, hillOf(P[0], P[2]) - 0.035, P[2] + z], { yaw: x * 6, size: 1.1, part });
    return part;
  });

  // ── the clouds around the gap: they drift aside for the geese ──
  const clouds = Array.from({ length: 13 }, (_, k) => {
    const a = ((k + 0.3 * shadeOf(k, 41)) / 13) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at: Vec3 = [c * (W + 0.02), s > 0 ? -0.06 : 0.05, s * (D + 0.02)];
    const w = 0.62 + 0.16 * shadeOf(k, 42);
    const part = scene.part({ pivot: at, near: { reach: 1.05, of: [lead], at, move: [c * 0.34, 0.02, s * 0.3], stays: 1.4 } });
    // A row of round puffs along the edge of the gap, and a few more heaped on the middle.
    const puffs = [[-0.86, 0.2, 0], [-0.44, 0.31, 0.02], [0.04, 0.36, -0.03], [0.5, 0.29, 0.03], [0.88, 0.19, 0], [-0.24, 0.27, 0.2], [0.28, 0.3, 0.24], [0.02, 0.24, 0.42]].map(([u, r, up], i) => {
      const big = w * r * (0.86 + 0.36 * shadeOf(k * 7 + i, 43));
      return ellipsoid(u * w, w * up + big * 0.5, w * 0.34 * (shadeOf(k * 5 + i, 44) - 0.5), big * 1.12, big * 0.92, big * 1.06);
    });
    scene.put(new Thing().add(melted(0.035, ...puffs), (_x, y, _z, _nx, ny) => (ny < -0.42 ? null : { mat: mist, tone: 0.78 + 0.26 * ny + 0.1 * clamp(y / (w * 0.6), 0, 1) }), { shadow: false }), at, { yaw: Math.atan2(-s * D, -c * W) + Math.PI / 2, part });
    return { part, out: [c * 0.95, 0.04, s * 0.7] as Vec3 };
  });

  const feathers = burstOf(scene, { speed: 0.42, gravity: 0.5, seconds: 4, who: lead, at: start.at }, Array.from({ length: 34 }, (_, k) => ({ at: [start.at[0] + 0.8 * (shadeOf(k, 51) - 0.5), UP, start.at[2] + 0.5 * (shadeOf(k, 52) - 0.5)] as Vec3, faces: [shadeOf(k, 53) - 0.5, 1, shadeOf(k, 54) - 0.5] as Vec3, r: 0.022, mat: white, tone: 1, start: 0.6 * shadeOf(k, 55) })));
  const puff = scene.burst({ at: [loop[0][0], 0.3, loop[0][2]], who: engine, count: 40, mat: mist, r: 0.036, speed: 0.5, gravity: -0.14, seconds: 2.6, spread: 0.3, way: [0, 1, 0] });

  // ── what a touch does ──
  const side: Vec3 = [-start.way[2], 0, start.way[0]];
  scene.spot("Loop the lead goose", { who: lead, at: start.at }, 0.34, act.spin({ who: lead, through: [start.at[0], UP + 0.34, start.at[2]], along: side }, 1.8, 1));
  scene.spot("Let the geese swap sides", { who: flock[1].who, at: flock[1].across.map((v, k) => v * flock[1].side + scene.followers[flock[1].who].home[k]) as Vec3 }, 0.36, ...flock.slice(1).map((g, i) => act.go({ who: g.who }, 4.4, { move: g.across.map((v) => -2 * g.side * v) as Vec3, after: 0.16 * Math.floor(i / 2) })), ...flock.slice(1).map((g, i) => act.hop({ who: g.who }, 1.3, i % 2 ? 0.26 : -0.2, { after: 0.16 * Math.floor(i / 2) })));
  scene.spot("Drop a few feathers", { who: flock[2].who, at: flock[2].across.map((v, k) => v * flock[2].side + scene.followers[flock[2].who].home[k]) as Vec3 }, 0.32, act.burst(feathers));
  scene.spot("Push the clouds apart", [-W + 0.1, 0.2, -0.1], 0.6, ...clouds.map(({ part, out }, i) => act.go(part, 4, { move: out, after: 0.08 * ((i * 5) % 7), holds: 4 })));
  scene.spot("Spin the windmill's sails", HUB, 0.36, act.spin(sails, 3, 4));
  scene.spot("Switch the village lamps", [1.0, 0.2, -0.42], 0.34, act.lamps(1));
  scene.spot("Let the engine puff", { who: engine, at: [loop[0][0], 0.14, loop[0][2]] }, 0.26, act.burst(puff), act.hop({ who: engine }, 0.4, 0.04));
  scene.spot("Send up the ducks", P, 0.3, ...ducks.map((p, i) => act.go(p, 4.6, { move: [i ? 0.5 : -0.4, 0.66, 0.2], turn: i ? 1.2 : -1, after: 0.14 * i })));
  scene.spot("Let the children jump", [-1.26, 0.18, 1.1], 0.34, ...kids.map((p, i) => act.hop(p, 0.5, 0.2, { after: 0.14 * i })));
  scene.spot("Drive the tractor along", [K[0], 0.12, K[2]], 0.24, act.go(plough, 6, { move: [-0.5, 0, 0.14] }));
  scene.spot("Make the scarecrow wave", [S[0], S[1] + 0.2, S[2]], 0.26, act.swing(scarecrow, 2, { turn: 0.5 }));
  scene.spot("Let the sheep hop", sheepAt, 0.34, ...sheep.map((p, i) => act.hop(p, 0.5, 0.14, { after: 0.2 * i })));
  return scene;
}
