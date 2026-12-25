import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, comes, crystal, person, ringOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { above, capsule, clamp, cylinder, ellipsoid, facets, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

export function vikingFjord(): Scene {
  const scene = new Scene("viking-fjord", "Longship fjord", { rock: "#6D7C94", grass: "#6B9A56", wall: "#E8DCC4", roof: "#5C7E46", wood: "#8A5A38", water: "#2E6E8E", light: "#FFC468", pine: "#2F6A5E", cloth: "#C8402E", bloom: "#EFA0B4", metal: "#A8B2C2", snow: "#F2F6FF" });
  scene.about = "A longship on its way home, a goat on a grass roof, and something long in the water.";
  scene.words = "vikings north nordic norway ocean winter mountains dragon monster waterfall longhouse";
  scene.view = { yaw: 0.34, pitch: 0.3, distance: 17, target: [0, 0.85, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFB45A";
  scene.air.fall = [0.16, 1.2, 9];
  scene.sky = skyLike("nature-violet-sea", { stops: ["#2C4470", "#5F7FB0", "#C79CC0", "#F6B8A8", "#FFE6C8"], brightness: 1 });
  const kit = new Kit(scene, 793);
  const [rock, snow, wood, sail, white, gold, iron, grass, dark, lit] = [kit.mat("rock"), kit.mat("snow"), kit.mat("wood"), kit.mat("cloth"), kit.mat("white"), kit.mat("brass"), kit.mat("iron"), kit.mat("grass"), kit.mat("dark"), kit.mat("lit")];

  // ── two walls of rock with the fjord between them ──
  const SEA = 0;
  const shoreL = (z: number) => -0.92 + 0.2 * Math.sin(z * 1.7 + 0.6);
  kit.sea({ w: 2.5, d: 1.95, y: SEA, deep: 0.62, edge: 0.14, shore: (x, z) => x - shoreL(z) });
  const crag = (x: number, z: number, r: number, planes: number, seed: number, tall: number) => uneven(facets(x, 0.1, z, r, planes, seed, tall), 0.035, 5, seed);
  const cliff = together(crag(-1.72, -0.95, 0.8, 13, 21, 2.7), crag(-0.98, -1.42, 0.55, 12, 4, 2.3), crag(-2.12, -0.42, 0.42, 11, 9, 1.9));
  const back = together(crag(-0.2, -1.55, 0.5, 12, 14, 1.9), crag(0.36, -1.62, 0.56, 13, 27, 2.15), crag(0.98, -1.5, 0.5, 12, 6, 2.05));
  const right = together(crag(1.86, -1.2, 0.72, 13, 33, 2.35), crag(1.98, -0.55, 0.5, 11, 12, 1.75));
  const stone = (x: number, y: number, z: number, _nx: number, ny: number) => {
    const line = 0.62 + 0.5 * noise(x * 2.6, 3, z * 2.6);
    if (y > line && ny > 0.62 - 0.4 * clamp(y - line, 0, 1)) return { mat: snow, tone: 1 };
    if (ny > 0.55 && y > 0.1) return { mat: grass, tone: 0.92 };
    // Beds of rock, one above the other, with darker cracks down them.
    return { mat: rock, tone: 1 + 0.12 * Math.sign(Math.sin(y * 26 + 3 * noise(x * 2, y * 2, z * 2))) + (noise(x * 9, y * 1.2, z * 9) > 0.45 ? -0.2 : 0) + (y < 0.1 ? -0.22 : 0) };
  };
  for (const mass of [cliff, back, right]) scene.add(above(mass, -0.5), stone);
  // The low ground in front of the left wall, where people live.
  const field = (x: number, z: number) => 0.17 + 0.1 * noise(x * 1.5, 1, z * 1.5) + 0.1 * clamp((-1.6 - x) / 0.8, 0, 1);
  scene.add(shape((x, y, z) => Math.max(y - field(x, z), x - shoreL(z), -x - 2.36, z - 1.62, -z - 0.6, -y - 0.12) * 0.72, [-1.75, 0, 0.5], 1.5), (x, y, z, _nx, ny) => (ny > 0.6 ? { mat: grass, tone: 0.95 + 0.12 * noise(x * 4, 0, z * 4) } : { mat: rock, tone: y < 0.06 ? 0.75 : 0.95 }));
  const on = (x: number, z: number, y = 0): Vec3 => [x, field(x, z) + y, z];

  // ── a waterfall down the back wall ──
  for (let i = 0; i < 430; i++) scene.disc({ at: [0.34 + kit.between(-0.085, 0.085), kit.between(0.02, 1.12), -1.13 + kit.between(-0.03, 0.05)], faces: [0, 0.2, 1], r: kit.between(0.02, 0.034), mat: kit.mat(i % 3 ? "foam" : "splash"), moves: DISC.fall, start: kit.rnd() });
  for (let i = 0; i < 60; i++) scene.disc({ at: [0.34 + kit.between(-0.3, 0.3), 0.03, -0.98 + kit.between(-0.1, 0.2)], faces: [0, 1, 0], r: kit.between(0.03, 0.06), mat: kit.mat("foam"), moves: DISC.ripple, start: kit.rnd() });

  // ── a longhouse with grass on its roof, and a goat on the grass ──
  const H: Vec3 = on(-1.76, 0.24);
  const face = 0.5;
  scene.put(kit.house({ w: 0.44, d: 0.27, h: 0.24, roof: 0.36, eave: 0.1, walls: "planks", roofMat: kit.mat("turf", { surface: "roof", gain: 1.08, grain: 0.2 }), door: 0.12, windows: [["front", -0.24, 0.13, 0.05, 0.05]], chimney: { x: -0.2, z: 0, smoke: true } }), H, { yaw: face });
  const beams = [-1, 1].flatMap((s) => [pole([s * 0.52, 0.18, 0.36], [s * 0.52, 0.78, -0.05], 0.022, 0.016), pole([s * 0.52, 0.18, -0.36], [s * 0.52, 0.78, 0.05], 0.022, 0.016)]);
  scene.put(new Thing().add(together(...beams), { mat: wood, tone: 1.15 }), H, { yaw: face });
  scene.lamp([H[0] + Math.sin(face) * 0.6, H[1] + 0.2, H[2] + Math.cos(face) * 0.6], { reach: 0.8, power: 0.32, halo: 0.25 });
  const goat = scene.part({ pivot: [H[0] + 0.1, H[1] + 0.58, H[2] - 0.06] });
  scene.put(beast(kit, { coat: "white", long: 0.15, wide: 0.055, deep: 0.075, legs: 0.13, neck: [0.06, 0.1], head: 0.05, tail: "short", ears: "up", thick: 0.018 }).add(together(capsule([-0.022, 0.42, 0.17], [-0.03, 0.5, 0.1], 0.012), capsule([0.022, 0.42, 0.17], [0.03, 0.5, 0.1], 0.012)), { mat: dark, tone: 1.2 }), [H[0] + 0.1, H[1] + 0.58, H[2] - 0.06], { yaw: face + Math.PI / 2, size: 0.95, part: goat, looks: 1 });

  // ── a pig on a spit ──
  const R: Vec3 = on(-1.06, 0.86);
  scene.put(kit.campfire(), R, { size: 0.8 });
  const spit = scene.part({ pivot: [R[0], R[1] + 0.36, R[2]], axis: [1, 0, 0], turns: 3 });
  scene.add(together(...[-1, 1].flatMap((s) => [pole([R[0] + s * 0.24, R[1] - 0.02, R[2] - 0.05], [R[0] + s * 0.22, R[1] + 0.38, R[2] + 0.02], 0.014), pole([R[0] + s * 0.24, R[1] - 0.02, R[2] + 0.07], [R[0] + s * 0.22, R[1] + 0.38, R[2] - 0.02], 0.014)])), wood);
  scene.add(together(pole([R[0] - 0.3, R[1] + 0.36, R[2]], [R[0] + 0.3, R[1] + 0.36, R[2]], 0.012), pole([R[0] + 0.3, R[1] + 0.36, R[2]], [R[0] + 0.3, R[1] + 0.27, R[2]], 0.012)), iron, { part: spit });
  scene.add(melted(0.03, ellipsoid(R[0], R[1] + 0.36, R[2], 0.13, 0.066, 0.066), sphere(R[0] - 0.14, R[1] + 0.36, R[2], 0.045), ...[[-0.08, 1], [0.08, 1], [-0.08, -1], [0.08, -1]].map(([x, s]) => capsule([R[0] + x, R[1] + 0.33, R[2] + s * 0.03], [R[0] + x + 0.03, R[1] + 0.28, R[2] + s * 0.05], 0.014))), kit.mat("roast", { surface: "bloom", gain: 0.95, glow: 0.12 }), { part: spit });

  // ── people of the village: a horn, an axe, a cup ──
  const viking = (coat: number, beard: number): Thing => {
    const one = person(kit, { coat, legs: "wood", hat: "none" });
    one.add(melted(0.02, ellipsoid(0, 0.31, 0.05, 0.05, 0.06, 0.03), sphere(0, 0.27, 0.055, 0.026)), beard);
    one.add(shape((x, y, z) => Math.max(flat(flat(x, z), y - 0.375) - 0.071, 0.375 - y) * 0.9, [0, 0.4, 0], 0.09), iron);
    one.add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.06, 0.4, 0], [s * 0.115, 0.42, 0], 0.018), capsule([s * 0.115, 0.42, 0], [s * 0.13, 0.48, 0], 0.012)])), white);
    return one;
  };
  const [red, straw] = [kit.mat("beard", { surface: "cloth", gain: 1, glow: 0.1 }), kit.mat("straw", { surface: "light", gain: 0.75, glow: 0.05 })];
  const T: Vec3 = on(-1.28, 1.42);
  const thrower = scene.part({ pivot: T });
  scene.put(viking(kit.mat("water"), red), T, { yaw: -1.35, size: 1.05, part: thrower });
  // The axe flies to the round of wood, stays in it for a moment and comes back.
  const B: Vec3 = [T[0] - 0.88, T[1] + 0.42, T[2] - 0.1];
  const hand: Vec3 = [T[0] - 0.1, T[1] + 0.36, T[2] + 0.12];
  const axe = scene.part({ pivot: hand, axis: [0, 0, 1] });
  scene.add(together(pole([hand[0], hand[1] - 0.12, hand[2]], [hand[0], hand[1] + 0.12, hand[2]], 0.013)), wood, { part: axe });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - hand[2]) - 0.014, flat(x - hand[0] + 0.02, y - hand[1] - 0.09) - 0.08, x - hand[0] - 0.012) * 0.9, [hand[0] - 0.04, hand[1] + 0.09, hand[2]], 0.1), { mat: iron, tone: 1.4 }, { part: axe });
  const chips = scene.burst({ at: [B[0] + 0.08, B[1], B[2]], count: 24, mat: kit.mat("wood"), r: 0.024, speed: 0.8, gravity: 2, seconds: 0.9, spread: 0.9, way: [1, 0.5, 0.4] });
  scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.2, 0.05, 0.01), [0, 0, 0], [0, 0, 1], Math.PI / 2), (_x, y, z) => { const r = flat(y, z); return r < 0.05 ? sail : r < 0.1 ? white : r < 0.15 ? sail : white; }).add(together(pole([0, -0.46, -0.12], [0, 0.1, 0], 0.018), pole([0, -0.46, 0.12], [0, 0.1, 0], 0.018)), wood), B, { yaw: -0.75 });

  // ── the horn blower on a rock at the water ──
  const N: Vec3 = on(-1.08, 0.02, 0.12);
  scene.put(kit.boulder(0.2, 4, { flat: 0.6 }), [N[0], N[1] - 0.08, N[2]]);
  const blower = scene.part({ pivot: [N[0], N[1] + 0.06, N[2]], axis: [0, 0, 1] });
  scene.put(viking(kit.mat("tunic", { surface: "bloom", gain: 0.85 }), straw).add(together(capsule([0.02, 0.33, 0.09], [0.06, 0.34, 0.18], 0.018), capsule([0.06, 0.34, 0.18], [0.12, 0.42, 0.26], 0.034)), white), [N[0], N[1] + 0.06, N[2]], { yaw: 0.9, size: 1.05, part: blower, looks: 0.8 });
  const hoot = burstOf(scene, { speed: 0.9, gravity: 0, seconds: 1.9 }, [0, 1, 2].flatMap((k) => Array.from({ length: 16 }, (_, i) => { const a = -0.8 + (i / 15) * 1.6; const r = 0.17 + k * 0.05; return { at: [N[0] + 0.24 + Math.cos(a) * r, N[1] + 0.52 + Math.sin(a) * r, N[2] + 0.18] as Vec3, faces: [Math.cos(a), Math.sin(a) + 0.12, 0.25] as Vec3, r: 0.026, mat: kit.mat("glow"), start: k * 0.42, light: [1, 1, 0, 0] as [number, number, number, number] }; })));

  // ── a beacon on the right wall ──
  const F: Vec3 = [1.3, 1.4, -0.72];
  scene.add(together(...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.4; return pole([F[0] + Math.cos(a) * 0.26, F[1] - 1.4, F[2] + Math.sin(a) * 0.26], [F[0] + Math.cos(a) * 0.09, F[1] + 0.12, F[2] + Math.sin(a) * 0.09], 0.024); }), ...[0.35, 0.75, 1.1].map((down) => cylinder(F[0], F[1] - down, F[2], 0.1 + down * 0.1, 0.014))), { mat: wood, tone: 1.15 });
  scene.add(shape((x, y, z) => { const [dx, dy, dz] = [x - F[0], y - F[1] - 0.18, z - F[2]]; const r = flat(dx, dz); return Math.max(Math.abs(flat(r, dy) - 0.15) - 0.018, dy); }, [F[0], F[1] + 0.12, F[2]], 0.18), iron);
  scene.put(kit.flames(0.42, 0.11, { count: 70, sparks: 10 }), [F[0], F[1] + 0.16, F[2]]);
  scene.lamp([F[0] - 0.1, F[1] + 0.42, F[2] + 0.3], { reach: 1.5, power: 0.55, group: 1, halo: 0.6 });

  // ── the longship: a curved hull, shields, oars, a striped sail and a dragon's head ──
  const ring0: Vec3 = [0.12, 0, 0.42];
  const START: Vec3 = [0.34, SEA, 0.98];
  const boat = scene.part({ pivot: ring0, swing: 0.02, beats: 2 });
  const long = 0.86;
  const sheer = (x: number) => 0.13 + 0.26 * Math.pow(Math.abs(x) / long, 3);
  const beam = (x: number) => 0.2 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(x) / long, 2.3)));
  const hull = shape((x, y, z) => { const top = sheer(x); const w = beam(x) * clamp(0.45 + (y + 0.12) * 2.2, 0.2, 1); const outer = Math.max(Math.abs(z) - w, y - top, -y - 0.12, Math.abs(x) - long); const inner = Math.max(Math.abs(z) - w + 0.035, 0.03 - y, Math.abs(x) - long + 0.07); return Math.max(outer, -inner) * 0.62; }, [0, 0.1, 0], 0.98);
  const ship = new Thing()
    .add(hull, (x, y, _z, _nx, ny) => ({ mat: ny > 0.7 && y < 0.1 ? dark : wood, tone: ny > 0.7 ? 1.2 : fract((y - sheer(x)) / 0.07) < 0.22 ? 0.65 : 1.05 }))
    .add(together(capsule([long - 0.05, 0.3, 0], [long + 0.12, 0.56, 0], 0.036), capsule([long + 0.12, 0.56, 0], [long + 0.08, 0.72, 0], 0.036), ellipsoid(long + 0.14, 0.76, 0, 0.1, 0.045, 0.045), capsule([long + 0.05, 0.8, 0], [long - 0.02, 0.86, 0], 0.016), capsule([long + 0.17, 0.72, 0], [long + 0.25, 0.7, 0], 0.02)), (x, y) => (flat(x - long - 0.15, y - 0.78) < 0.02 ? lit : gold))
    .add(together(capsule([-long + 0.05, 0.3, 0], [-long - 0.12, 0.5, 0], 0.034), ring(0, 0, 0, 0.001, 0.001)), gold)
    .add(tipped(ring(-long - 0.09, 0.58, 0, 0.075, 0.024), [-long - 0.09, 0.58, 0], [1, 0, 0], Math.PI / 2), gold)
    .add(pole([0.02, 0.02, 0], [0.02, 1.34, 0], 0.024, 0.016), wood)
    .add(sphere(0.02, 1.36, 0, 0.032), gold);
  const shields = [sail, gold, kit.mat("water"), white];
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const x = -0.56 + i * 0.16; ship.add(tipped(cylinder(x, sheer(x) + 0.0, s * (beam(x) + 0.022), 0.078, 0.014, 0.008), [x, sheer(x), s * (beam(x) + 0.022)], [1, 0, 0], Math.PI / 2), (px, py) => (flat(px - x, py - sheer(x)) < 0.024 ? iron : shields[i % 4])); }
  scene.put(ship, START, { part: boat });
  const oars = [scene.part({ pivot: ring0, swing: 0.02, beats: 2 }), scene.part({ pivot: ring0, swing: 0.02, beats: 2 })];
  oars.forEach((part, k) => scene.put(new Thing().add(together(...Array.from({ length: 3 }, (_, i) => { const x = -0.44 + (i * 2 + k) * 0.17; return together(pole([x, 0.2, beam(x)], [x - 0.12, -0.02, beam(x) + 0.42], 0.013), ellipsoid(x - 0.125, -0.025, beam(x) + 0.44, 0.028, 0.012, 0.06)); })), { mat: wood, tone: 1.3 }), START, { part }));
  // The sail is its own part, so it can be let down.
  const yard = scene.part({ pivot: ring0, swing: 0.02, beats: 2 });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const v = clamp((1.24 - y) / 0.72, 0, 1); const belly = 0.16 * Math.sin(v * Math.PI) * (1 - Math.pow(z / 0.5, 2) * 0.6); return Math.max(Math.abs(x - 0.05 - belly) - 0.016, Math.abs(z) - 0.46, Math.abs(y - 0.88) - 0.36) * 0.7; }, [0.1, 0.88, 0], 0.62), (_x, y, z) => { return { mat: fract((z + 9) / 0.23) < 0.5 ? sail : white, tone: y < 0.56 || y > 1.2 ? 0.8 : 1 }; })
      .add(pole([0.04, 1.25, -0.5], [0.04, 1.25, 0.5], 0.02), wood),
    START,
    { yaw: -0.95, part: yard }
  );
  const crew = scene.part({ pivot: ring0, swing: 0.02, beats: 2 });
  scene.put(new Thing().with(viking(sail, straw), [-0.62, 0.12, 0], Math.PI / 2, 0.86).with(viking(kit.mat("water"), red), [0.56, 0.1, 0], Math.PI / 2, 0.86), START, { part: crew });

  // ── two ravens, who bring the news from wherever somebody points ──
  const sky = ringOf([0.1, 2.05, 0.1], 1.5, 0.16);
  const raven = kit.bird("black", "dark", "metal", { flying: true });
  const news = comes(scene, raven, sky[0], { yaw: Math.PI / 2, size: 1.35, rocks: 0.2, from: [-2.4, 0.75, 1.5], to: [2.4, 2.75, 1.65], speed: 1.7, circles: 0.4, round: { through: sky, laps: 2 } });
  comes(scene, raven, [sky[0][0] - 0.4, sky[0][1], sky[0][2]], { yaw: Math.PI / 2, size: 1.2, rocks: 0.2, beats: 6, after: { who: news.who, gap: 0.42 } });

  // ── the thing in the water ──
  const W: Vec3 = [1.46, SEA, 0.34];
  const serpent = scene.part({ pivot: [W[0], 0, W[2]], shown: [0, 0.75, 0], near: { reach: 0.75, at: [W[0], 0.15, W[2]], move: [0, 0.36, 0], stays: 1.2 } });
  const [scale, belly] = [kit.mat("serpent", { surface: "pine", gain: 1.25, glow: 0.3 }), kit.mat("belly", { surface: "light", gain: 0.8, glow: 0.25 })];
  const D = -0.75;
  scene.put(
    new Thing()
      .add(melted(0.04, capsule([0, -0.1, 0], [-0.02, 0.34, 0], 0.085), capsule([-0.02, 0.34, 0], [0.08, 0.56, 0], 0.075), ellipsoid(0.17, 0.62, 0, 0.14, 0.066, 0.075)), (x, _y, z, nx) => (nx > 0.35 && Math.abs(z) < 0.07 && x < 0.14 ? { mat: belly, tone: 0.95 } : { mat: scale, tone: 1 }))
      .add(together(...[0, 1, 2, 3].map((i) => capsule([-0.085 + i * 0.012, 0.2 + i * 0.12, 0], [-0.15 + i * 0.012, 0.25 + i * 0.12, 0], 0.022)), capsule([0.07, 0.68, 0.04], [0.02, 0.78, 0.06], 0.014), capsule([0.07, 0.68, -0.04], [0.02, 0.78, -0.06], 0.014)), sail)
      .add(together(sphere(0.2, 0.67, 0.055, 0.02), sphere(0.2, 0.67, -0.055, 0.02)), lit)
      .add(together(...[1, 2].map((i) => tipped(ring(-0.3 * i - 0.05, 0, 0, 0.15 - i * 0.025, 0.062 - i * 0.01), [-0.3 * i - 0.05, 0, 0], [1, 0, 0], Math.PI / 2)), capsule([-0.88, -0.1, 0], [-0.94, 0.16, 0], 0.03)), scale),
    [W[0], D, W[2]],
    { yaw: 0.35, size: 1.06, part: serpent }
  );
  const swirl = scene.burst({ at: [W[0] - 0.2, 0.04, W[2]], count: 90, mat: [kit.mat("foam"), kit.mat("splash")], r: 0.04, speed: 1.3, gravity: 2.2, seconds: 1.6, spread: 0.7, wide: 0.42 });

  // ── pines, ice and what stands about ──
  for (const [x, z, h] of [[-2.24, 0.42, 0.66], [-2.2, -0.12, 0.55]] as const) scene.put(kit.pine(h, h * 0.27, { snow: 1 }), on(x, z), { yaw: x * 9 });
  scene.put(kit.barrel(), on(-0.98, 0.42), { size: 0.75 });
  scene.put(kit.crate(), on(-2.16, 0.86), { size: 0.7, yaw: 0.4 });
  for (const [x, z, s] of [[2.2, 1.42, 0.2], [1.1, 1.62, 0.15]] as const) scene.put(crystal(kit, s * 1.5, s * 1.3, kit.mat("ice"), { lean: [0.2, 0] }), [x, -0.06, z], { yaw: x * 5 });
  kit.surf([2.2, 1.42], 0.22, SEA, 26);
  kit.surf([1.1, 1.62], 0.17, SEA, 20);
  const slide = burstOf(scene, { speed: 1.3, gravity: 1.6, seconds: 2.2 }, Array.from({ length: 150 }, (_, i) => ({ at: [-1.72 + kit.between(-0.42, 0.5), kit.between(1.05, 1.95), kit.between(-0.42, -0.05)] as Vec3, faces: [0.3, -0.25, 1] as Vec3, r: kit.between(0.03, 0.07), mat: i % 4 ? snow : white, start: kit.rnd() * 0.9 })));

  // ── what a touch does ──
  const parts = [boat, yard, crew];
  scene.spot("Row the longship round", [START[0] - 0.1, 0.25, START[2] + 0.1], 0.42, ...parts.map((p) => act.spin(p, 9, 1)), ...oars.map((p) => act.spin(p, 9, 1)), ...oars.flatMap((p, k) => [0, 1, 2, 3, 4, 5].map((i) => act.hop(p, 0.8, 0.07, { after: 0.3 + i * 1.4 + k * 0.7 }))));
  scene.spot("Raise or lower the sail", [START[0] + 0.08, 0.95, START[2]], 0.42, act.flip(yard, 1.4, { move: [0, -0.62, 0] }));
  scene.spot("Blow the horn", [N[0], N[1] + 0.35, N[2]], 0.3, act.hop(blower, 3.4, 0.02, { turn: 0.22 }), act.burst(hoot, 0.2), act.burst(hoot, 2), act.hop(crew, 0.5, 0.06, { after: 1.2 }));
  scene.spot("Throw the axe", [T[0] - 0.05, T[1] + 0.3, T[2] + 0.05], 0.3, act.hop(thrower, 0.7, 0, { turn: 0.7 }), act.go(axe, 2.8, { move: [B[0] - hand[0] + 0.12, B[1] - hand[1], B[2] - hand[2]], turn: Math.PI * 4, after: 0.25 }), act.burst(chips, 1.25));
  scene.spot("Turn the roast", [R[0], R[1] + 0.3, R[2]], 0.28, act.spin(spit, 3.6, 3));
  scene.spot("Make the goat leap", [H[0] + 0.1, H[1] + 0.78, H[2] - 0.06], 0.24, act.hop(goat, 0.7, 0.4), act.spin(goat, 0.9, 1, { move: [0, 0.5, 0], after: 0.8 }));
  scene.spot("Light or put out the fires", [F[0], F[1] + 0.25, F[2]], 0.34, act.lamps(1));
  scene.spot("Call the sea serpent", [W[0], 0.1, W[2]], 0.36, act.go(serpent, 5.4, { move: [0, 0.78, 0] }), act.burst(swirl, 0.2), act.burst(swirl, 3.8));
  scene.spot("Start a snow slide", [-1.8, 1.7, -0.5], 0.62, act.burst(slide), act.burst(slide, 2));
  return scene;
}
