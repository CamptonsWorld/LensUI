import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, person, roundTrip } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, together, uneven, without, type Vec3 } from "../shapes";
import { flies } from "../wings";

/** Signs for the walls, five wide and seven high: ankh, eye, water, sun, bird, snake. */
const SIGNS = ["01110100010111000100111110010000100", "00000011101000110101011100010000010", "00000010101010100000010101010100000", "00000011101111111011111110111000000", "01100111000111001111011100010000110", "01100101000010001100010000100100110"];
const sign = (which: number, u: number, v: number): boolean => u >= 0 && u < 5 && v >= 0 && v < 7 && SIGNS[((which % 6) + 6) % 6][Math.floor(v) * 5 + Math.floor(u)] === "1";

export function pyramid(): Scene {
  const scene = new Scene("pyramid", "Pyramid", { rock: "#A87A58", grass: "#5FA060", wall: "#F2CC80", roof: "#2B55A6", wood: "#8A5A36", water: "#2FB4BE", light: "#FFD25A", pine: "#3E7F54", cloth: "#DB5A3E", bloom: "#34C4B0", metal: "#8890A6", snow: "#FFF6E0" });
  scene.about = "One side is cut away, so you see the treasure, the tomb and a stone ball with somebody in front of it.";
  scene.words = "egypt egyptian desert pharaoh palms temple adventure explorer";
  scene.view = { yaw: 0.3, pitch: 0.26, distance: 17.4, target: [0, 0.86, 0] };
  scene.light = "dusk";
  scene.key = [-0.6, 0.5, 0.62];
  scene.lampColour = "#FFC468";
  scene.sky = skyLike("light-corona", { stops: ["#0C0A2E", "#2A1A5E", "#8A3A6E", "#F08A4A", "#FFE6A0"] });
  const kit = new Kit(scene, 2560);
  const [stone, lapis, gold, black, white, wood, turquoise, red] = [kit.mat("wall", { grain: 0.1 }), kit.mat("roof"), kit.mat("gold", { surface: "light", gain: 0.84, grain: 0.14 }), kit.mat("black"), kit.mat("white"), kit.mat("wood"), kit.mat("bloom"), kit.mat("cloth")];

  // ── the sand ──
  const P: Vec3 = [0, 0, -0.36];
  const { ground } = kit.island({ r: 2.25, seed: 8, uneven: 0.6, deep: 0.5, hang: false, skin: "sand", hill: (x, z) => { const far = clamp((Math.max(Math.abs(x - P[0]), Math.abs(z - P[2])) - 1.7) / 0.5, 0, 1); return far * 0.09 * Math.sin(x * 2.4 + z * 1.3 + 1.2 * noise(x, 1, z)); }, paint: (x, z) => ({ mat: kit.mat("sand"), tone: 0.96 + 0.1 * Math.sin((z + 0.35 * noise(x * 1.2, 3, z * 1.2)) * 19 + x * 4) + 0.08 * noise(x * 6, 2, z * 6) }) });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  // ── the pyramid in layers, open in front ──
  const [WIDE, TALL, LAYER] = [1.66, 2.4, 0.14];
  const front = P[2] + 0.38;
  const wideAt = (y: number) => WIDE * (1 - y / TALL);
  const slope = (x: number) => 1.24 - (x + 0.5) * 0.24;
  const tomb = box(0.5, 0.45, front, 0.44, 0.31, 0.52, 0.01);
  const hoard = box(-0.56, 0.43, front, 0.46, 0.29, 0.52, 0.01);
  const passage = shape((x, y, z) => Math.max(Math.abs(y - slope(x) - 0.17) - 0.17, x - 0.66, -0.56 - x, Math.abs(z - front) - 0.42) * 0.9, [0.05, 1.27, front], 0.9);
  const open = shape((_x, y, z) => Math.max(front - z, LAYER - y), [0, 1.2, front + 1], 3);
  const blocks = (x: number, y: number, z: number, nx: number, _ny: number, nz: number) => {
    const row = Math.floor(y / LAYER);
    const along = Math.abs(nx) > Math.abs(nz) ? z : x;
    const joint = fract(y / LAYER) < 0.2 || fract(along / 0.3 + (row % 2) * 0.5) < 0.1;
    return { mat: stone, tone: (joint ? 0.74 : 0.98) + 0.14 * (shadeOf(Math.floor(along / 0.3 + (row % 2) * 0.5), row) - 0.5) };
  };
  const inside = (x: number, y: number, ny: number, nz: number) => {
    const back = nz > 0.5;
    if (y > 0.94) return { mat: ny > 0.5 ? stone : kit.mat("cloth"), tone: 0.8 };
    if (x > 0.03) {
      // The tomb: a sky of gold stars on blue, and a row of signs.
      if (!back) return ny > 0.5 ? { mat: stone, tone: 0.8 } : lapis;
      const [u, v] = [(x - 0.1) / 0.036, (0.68 - y) / 0.036];
      const which = Math.floor(u / 6);
      if (v >= 0 && v < 7) return sign(which, u - which * 6, v) ? gold : lapis;
      return Math.abs(v - 8.4) < 0.7 || Math.abs(v + 1) < 0.5 ? gold : lapis;
    }
    if (!back) return { mat: stone, tone: 0.8 };
    const [u, v] = [(x + 0.98) / 0.036, (0.66 - y) / 0.036];
    const which = Math.floor(u / 6);
    return v >= 0 && v < 7 && sign(which + 3, u - which * 6, v) ? red : { mat: stone, tone: Math.abs(v - 8.4) < 0.7 ? 0.62 : 1 };
  };
  for (let i = 0; i * LAYER < 1.94; i++) {
    const y = (i + 0.5) * LAYER;
    const w = wideAt(i * LAYER);
    const level = box(P[0], y, P[2], w, LAYER / 2 + 0.002, w, 0.008);
    scene.add(i === 0 ? level : without(level, open, tomb, hoard, passage), (x, Y, z, nx, ny, nz) => (i > 0 && z < front - 0.012 && Math.abs(x) < w - 0.05 && z > P[2] - 0.5 && Math.max(Math.abs(x), Math.abs(z - P[2])) < w - 0.05 && (ny < 0.5 || Y < 1.3) && Math.min(tomb.dist(x, Y, z), hoard.dist(x, Y, z), passage.dist(x, Y, z)) < 0.03 ? inside(x, Y, ny, nz) : blocks(x, Y, z, nx, ny, nz)));
  }

  // ── the golden tip ──
  const top = 14 * LAYER;
  const tip = scene.part({ pivot: [P[0], 0, P[2]], move: [0, 0.03, 0], beats: 4, near: { reach: 0.6, at: [P[0], top + 0.28, P[2]], turn: 1.571, stays: 0.5 } });
  scene.add(shape((x, y, z) => { const [u, v] = [Math.abs(x - P[0]), Math.abs(z - P[2])]; return Math.max((Math.max(u, v) - 0.3 * (1 - (y - top - 0.06) / 0.46)) * 0.8, top + 0.06 - y); }, [P[0], top + 0.28, P[2]], 0.42), (_x, _y, _z, nx) => ({ mat: kit.mat("tip", { surface: "light", gain: 1.05, glow: 0.45, grain: 0.05 }), tone: nx > 0.4 ? 0.82 : 1.08 }), { part: tip, shadow: false });
  scene.lamp([P[0], top + 0.3, P[2]], { reach: 1.3, power: 0.7, halo: 0.6, part: tip });

  // ── the tomb: a case that opens like a door ──
  const C: Vec3 = [0.34, LAYER, front - 0.24];
  const caseShape = (x: number, y: number, z: number, grow: number) => { const v = (y - C[1]) / 0.56; const w = (v < 0.74 ? 0.1 + 0.075 * Math.sin(clamp(v / 0.74, 0, 1) * 2.3) : 0.1) + grow; return Math.max((flat(x - C[0], (z - C[2]) * 1.1) - w) * 0.8, C[1] - y, y - C[1] - 0.56 - grow); };
  const lid = scene.part({ pivot: [C[0] + 0.17, 0, C[2] + 0.02], near: { reach: 0.42, at: [C[0], C[1] + 0.3, C[2] + 0.05], turn: 0.4, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max(caseShape(x, y, z, 0), -caseShape(x, y - 0.0, z, -0.035), z - C[2] - 0.02), [C[0], C[1] + 0.28, C[2]], 0.36), (_x, y, z) => (z > C[2] - 0.03 ? black : fract(y / 0.09) < 0.5 ? gold : lapis));
  scene.add(shape((x, y, z) => Math.max(caseShape(x, y, z, 0.012), C[2] + 0.02 - z), [C[0], C[1] + 0.28, C[2]], 0.36), (x, y) => { const v = (y - C[1]) / 0.56; const u = Math.abs(x - C[0]); if (v > 0.74) return v < 0.95 && u < 0.05 ? (Math.abs(v - 0.87) < 0.025 && u > 0.012 && u < 0.036 ? black : gold) : fract(v / 0.075) < 0.5 ? gold : lapis; if (Math.abs(v - 0.56) < 0.05) return red; return fract(v / 0.13) < 0.45 ? turquoise : gold; }, { part: lid });
  const mummy = scene.part({ pivot: C, shown: [-0.12, 0, 0.62] });
  const wrap = kit.mat("wrap", { surface: "snow", gain: 0.95, glow: 0.18, grain: 0.05 });
  scene.put(
    new Thing()
      .add(together(capsule([-0.035, 0.02, 0], [-0.035, 0.2, 0], 0.032), capsule([0.035, 0.02, 0], [0.035, 0.2, 0], 0.032), melted(0.03, ellipsoid(0, 0.28, 0, 0.075, 0.1, 0.055), sphere(0, 0.42, 0.01, 0.06)), capsule([-0.07, 0.34, 0], [-0.07, 0.33, 0.13], 0.024), capsule([0.07, 0.34, 0], [0.07, 0.36, 0.13], 0.024)), (x, y, z) => ({ mat: wrap, tone: fract((y + x * 0.5 + z * 0.3) / 0.075) < 0.28 ? 0.66 : 1.05 }))
      .add(together(sphere(-0.022, 0.43, 0.062, 0.014), sphere(0.024, 0.43, 0.062, 0.014)), kit.mat("glow"), { shadow: false }),
    [C[0], C[1] + 0.01, C[2] - 0.02],
    { yaw: 0.1, part: mummy }
  );
  const dust = scene.burst({ at: [C[0], C[1] + 0.2, C[2] + 0.16], count: 70, mat: kit.mat("dust", { surface: "wall", gain: 1, soft: true }), r: 0.04, speed: 0.7, gravity: -0.12, seconds: 1.9, spread: 1.4, wide: 0.12, light: [0.9, 0.7, 0.4, 0.2] });
  for (const [x, mat] of [[0.62, turquoise], [0.74, white], [0.86, red]] as const) scene.add(melted(0.02, ellipsoid(x, LAYER + 0.07, front - 0.12, 0.045, 0.07, 0.045), sphere(x, LAYER + 0.17, front - 0.12, 0.034)), (_x, y) => (y > LAYER + 0.13 ? gold : mat));

  // ── the hoard, and who guards it ──
  const heap = uneven(melted(0.06, ellipsoid(-0.66, LAYER, front - 0.2, 0.3, 0.26, 0.2), ellipsoid(-0.36, LAYER, front - 0.1, 0.2, 0.14, 0.16)), 0.02, 16, 3);
  scene.add(heap, (x, y, z) => { const s = shadeOf(Math.floor(x / 0.05) + 9 * Math.floor(z / 0.05), Math.floor(y / 0.05)); return s > 0.93 ? turquoise : s > 0.88 ? red : { mat: gold, tone: 0.8 + 0.4 * s }; });
  scene.add(together(cone(-0.62, LAYER + 0.33, front - 0.18, 0.03, 0.06, 0.05), cylinder(-0.62, LAYER + 0.27, front - 0.18, 0.02, 0.03)), { mat: gold, tone: 1.15 });
  for (let i = 0; i < 26; i++) scene.disc({ at: [-0.95 + 0.75 * kit.rnd(), LAYER + 0.1 + 0.22 * kit.rnd(), front - 0.02 - 0.1 * kit.rnd()], faces: [0.2, 0.5, 1], r: 0.022, mat: kit.mat("glow"), moves: DISC.glint, start: i / 26, light: [1, 1, 0, 0] });
  const coins = scene.burst({ at: [-0.56, LAYER + 0.3, front - 0.08], count: 170, mat: [gold, kit.mat("glow"), gold, turquoise], r: 0.032, speed: 1.75, gravity: 2.7, seconds: 1.9, spread: 0.75, wide: 0.16, light: [1, 1, 0.2, 0.2] });
  const jackal = beast(kit, { coat: "black", long: 0.17, wide: 0.06, deep: 0.055, legs: 0.0, neck: [0.02, 0.13], head: 0.075, snout: "black", ears: "up", tail: "long", thick: 0.02 }).add(ring(0, 0.16, 0.13, 0.052, 0.018), gold).add(box(0, -0.09, 0, 0.1, 0.085, 0.2, 0.01), (_x, y, z) => (Math.abs(y + 0.09) > 0.06 || Math.abs(z) > 0.17 ? gold : lapis));
  scene.put(jackal, [-0.98, LAYER + 0.17, front + 0.5], { yaw: 0.8, size: 1.3 });

  // ── the passage, the ball, and the one who took something ──
  const ball = scene.part({ pivot: [-0.38, slope(-0.38) + 0.135, front - 0.16], axis: [0, 0, 1] });
  scene.add(sphere(-0.38, slope(-0.38) + 0.135, front - 0.16, 0.13), (x, y) => { const a = Math.atan2(y - slope(-0.38) - 0.135, x + 0.38); return { mat: kit.mat("rock"), tone: flat(x + 0.38, y - slope(-0.38) - 0.135) < 0.045 ? 0.5 : fract(a / 1.5708) < 0.16 ? 0.62 : 1.1 }; }, { part: ball });
  const thief = scene.part({ pivot: [0, 1, front - 0.12], near: { reach: 0.4, at: [-0.06, slope(-0.06) + 0.2, front - 0.1], move: [0.12, -0.028, 0], stays: 0.6 } });
  scene.put(person(kit, { coat: "leaf", legs: "wood", hat: "straw", hatMat: "wood", wave: true }).add(sphere(0.14, 0.43, 0.03, 0.035), kit.mat("glow")), [-0.06, slope(-0.06) - 0.01, front - 0.12], { yaw: 1.25, size: 0.64, part: thief });

  // ── torches ──
  for (const [x, y, z] of [[-0.03, 0.62, front], [1.02, 0.6, front], [-1.1, 0.6, front]] as Vec3[]) {
    scene.add(pole([x, y - 0.12, z + 0.02], [x, y + 0.02, z + 0.07], 0.018, 0.026), wood);
    scene.put(kit.flames(0.15, 0.04, { count: 26, sparks: 2 }), [x, y + 0.03, z + 0.08]);
    scene.lamp([x, y + 0.12, z + 0.16], { reach: 0.95, power: 0.85, group: 1, halo: 0.45 });
  }
  scene.lamp([-0.5, 0.56, front - 0.1], { reach: 0.6, power: 0.34, group: 1 });
  scene.lamp([0.4, 0.58, front - 0.1], { reach: 0.65, power: 0.5, group: 1 });
  scene.lamp([0.2, 1.36, front - 0.1], { reach: 0.6, power: 0.55, group: 1 });

  // ── the sphinx ──
  const S: Vec3 = here(-1.5, 1.05, -0.02);
  const lion = kit.mat("lion", { surface: "wall", gain: 0.98, glow: 0.2, grain: 0.1 });
  const skin = kit.mat("face", { surface: "wall", gain: 1.12, glow: 0.34, grain: 0.05 });
  const wornBy = (y: number) => ({ mat: lion, tone: 0.86 + 0.16 * Math.sin(y * 34) });
  scene.put(new Thing().add(box(0, 0.05, 0.05, 0.27, 0.06, 0.62, 0.02), { mat: stone, tone: 0.82 }).add(melted(0.07, ellipsoid(0, 0.27, -0.22, 0.18, 0.18, 0.36), ellipsoid(-0.12, 0.22, -0.38, 0.1, 0.15, 0.17), ellipsoid(0.12, 0.22, -0.38, 0.1, 0.15, 0.17), ellipsoid(0, 0.33, 0.1, 0.15, 0.2, 0.15)), (_x, y) => wornBy(y)).add(together(capsule([-0.12, 0.15, 0.1], [-0.12, 0.14, 0.56], 0.062), capsule([0.12, 0.15, 0.1], [0.12, 0.14, 0.56], 0.062)), (_x, y) => wornBy(y)), S, { yaw: 0.5, size: 1.12 });
  const face = scene.part({ pivot: [S[0] + 0.07, S[1] + 0.6, S[2] + 0.12], watch: { front: [Math.sin(0.5), 0, Math.cos(0.5)], most: 0.36 } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const v = clamp((0.86 - y) / 0.42, 0, 1); return Math.max(Math.abs(x) - 0.12 - 0.1 * Math.sin(v * 2.2), Math.abs(z - 0.08) - 0.09 - 0.03 * v, y - 0.86 + 0.6 * x * x, 0.45 - y) * 0.7; }, [0, 0.65, 0.08], 0.36), (x, y, z) => (z > 0.17 && Math.abs(x) < 0.095 && y > 0.5 && y < 0.78 ? (Math.abs(y - 0.7) < 0.024 && Math.abs(Math.abs(x) - 0.045) < 0.028 ? black : skin) : fract((y + Math.abs(x) * 0.5) / 0.135) < 0.5 ? gold : lapis))
      .add(melted(0.02, ellipsoid(0, 0.665, 0.17, 0.085, 0.115, 0.055), capsule([0, 0.7, 0.215], [0, 0.65, 0.235], 0.016)), (x, y, z) => (Math.abs(y - 0.7) < 0.024 && Math.abs(Math.abs(x) - 0.045) < 0.026 && z > 0.17 ? black : Math.abs(y - 0.602) < 0.015 && Math.abs(x) < 0.04 ? red : skin))
      .add(capsule([0, 0.85, 0.16], [0, 0.93, 0.19], 0.018), gold),
    S,
    { yaw: 0.5, size: 1.12, part: face }
  );
  const riddle = "01110100010000100010001000000000100";
  const asked = burstOf(scene, { speed: 0.12, gravity: 0, seconds: 3 }, [...riddle].flatMap((on, i) => (on === "1" ? [{ at: [S[0] + 0.1 + ((i % 5) - 2) * 0.075, S[1] + 1.72 - Math.floor(i / 5) * 0.075, S[2] + 0.3] as Vec3, faces: [0, 1, 0] as Vec3, r: 0.046, mat: kit.mat("glow"), start: 0.1 + i / 90, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])));

  // ── an obelisk, palms, a camel, and somebody digging ──
  const O: Vec3 = here(-1.95, -0.35);
  scene.add(shape((x, y, z) => { const v = y - O[1]; const w = v < 1.42 ? 0.115 - v * 0.025 : (1.62 - v) * 0.4; return Math.max((Math.max(Math.abs(x - O[0]), Math.abs(z - O[2])) - w) * 0.85, -v - 0.05); }, [O[0], O[1] + 0.8, O[2]], 0.95), (x, y, z, nx, _ny, nz) => { const v = y - O[1]; if (v > 1.41) return gold; const across = Math.abs(nx) > Math.abs(nz) ? z - O[2] : x - O[0]; const row = (1.36 - v) / 0.036; const which = Math.floor(row / 8.5); return sign(which, across / 0.036 + 2.5, row - which * 8.5) ? { mat: lapis, tone: 0.9 } : { mat: stone, tone: 1.02 }; });
  scene.add(box(O[0], O[1] + 0.03, O[2], 0.19, 0.07, 0.19, 0.015), { mat: stone, tone: 0.8 });
  const palm = scene.part({ pivot: here(1.9, 0.2), axis: [0.3, 0, 1], swing: 0.02, beats: 2 });
  scene.put(kit.palm(1.3, { lean: 0.3, nuts: true }), here(1.9, 0.2), { part: palm });
  scene.put(kit.palm(0.86, { lean: -0.2 }), here(1.62, -0.35));
  for (const [x, z] of [[1.72, 0.38], [2.05, -0.05], [-2.1, 0.1]] as const) scene.put(kit.bush(0.12, "leaf"), here(x, z));
  const dates = scene.burst({ at: here(2.12, 0.55, 0.96), count: 60, mat: [red, kit.mat("brass")], r: 0.046, speed: 0.4, gravity: 1.3, seconds: 1.9, spread: 1.4, wide: 0.14 });
  const camel = scene.part({ pivot: here(1.4, 1.42) });
  const hide = kit.mat("hide", { surface: "wood", gain: 1.35, glow: 0.12, grain: 0.06 });
  scene.put(
    beast(kit, { coat: "sand", long: 0.24, wide: 0.12, deep: 0.15, legs: 0.24, neck: [0.14, 0.2], head: 0.09, tail: "long", ears: "up", thick: 0.026, paint: () => hide })
      .add(melted(0.04, ellipsoid(0, 0.56, 0.08, 0.07, 0.09, 0.08), ellipsoid(0, 0.56, -0.16, 0.07, 0.09, 0.08)), hide)
      .add(ellipsoid(0, 0.44, -0.03, 0.135, 0.155, 0.09), (_x, y) => (fract(y / 0.09) < 0.5 ? red : turquoise))
      .with(person(kit, { coat: "white", legs: "white", hat: "hood", hatMat: "cloth", sits: true }), [0, 0.6, -0.03], 0, 0.85),
    here(1.4, 1.42, 0.01),
    { yaw: -Math.PI / 2, size: 1.15, part: camel }
  );
  const D: Vec3 = here(-0.3, 1.66);
  // ── a scarab with golden wings, and the Sun between its feet ──
  const wing = (s: number) => {
    const fan = new Thing();
    for (let a = 0.12; a < 1.5; a += 0.06)
      for (let r = 0.05; r < 0.42 - 0.08 * a; r += 0.0165) fan.disc({ at: [s * r * Math.cos(a - 0.35), 0, -r * Math.sin(a - 0.35)], faces: [0, 1, 0], r: 0.0165, mat: r > 0.3 ? gold : r > 0.2 ? turquoise : r > 0.12 ? red : gold, tone: Math.round(a / 0.06) % 3 ? 1.1 : 0.72 });
    return fan;
  };
  const scarab = new Thing()
    .add(ellipsoid(0, 0, -0.02, 0.085, 0.055, 0.125), (x, _y, z) => ({ mat: Math.abs(x) < 0.012 || Math.abs(z - 0.04) < 0.012 ? gold : lapis, tone: 1.15 }))
    .add(together(sphere(0, 0.004, 0.125, 0.045), ...[-1, 1].map((s) => capsule([s * 0.05, 0, 0.12], [s * 0.075, 0.02, 0.21], 0.014))), gold)
    .add(sphere(0, 0.03, 0.24, 0.062), kit.mat("glow"), { shadow: false })
    .lamp([0, 0.03, 0.26], { reach: 0.75, power: 0.4, halo: 0.45 });
  flies(scene, { body: scarab, wing, shoulder: [0.05, 0.03, 0.03] }, [-1.2, 1.7, 1.2], { yaw: 0.9, size: 1.25, flaps: 0.6, beats: 38, from: [-2.1, 0.75, 1.95], to: [2.1, 3.0, 2.0], speed: 1.5, strolls: 10 });

  const spade = scene.part({ pivot: [D[0], D[1] + 0.2, D[2]], axis: [0, 0, 1] });
  scene.put(person(kit, { coat: "sand", legs: "wood", hat: "straw", hatMat: "white" }).add(pole([-0.12, 0.42, 0.06], [0.16, 0.06, 0.1], 0.014), wood).add(box(0.18, 0.035, 0.1, 0.04, 0.05, 0.03, 0.01), kit.mat("metal")), D, { yaw: 0.35, size: 1.1, part: spade });
  scene.add(uneven(ellipsoid(D[0] + 0.34, D[1] - 0.02, D[2] + 0.02, 0.17, 0.12, 0.13), 0.03, 11), kit.mat("sand"));
  const bone = scene.part({ pivot: [D[0] + 0.3, D[1] - 0.2, D[2] + 0.16], axis: [0, 0, 1], shown: [0, 0.6, 0] });
  scene.add(melted(0.015, capsule([D[0] + 0.2, D[1] - 0.2, D[2] + 0.16], [D[0] + 0.4, D[1] - 0.2, D[2] + 0.16], 0.024), ...[-1, 1].flatMap((s) => [-1, 1].map((k) => sphere(D[0] + 0.3 + s * 0.115, D[1] - 0.2 + k * 0.025, D[2] + 0.16, 0.03)))), white, { part: bone, shadow: false });
  const sand = scene.burst({ at: [D[0] + 0.24, D[1] + 0.05, D[2] + 0.14], count: 70, mat: kit.mat("sand"), r: 0.028, speed: 1.35, gravity: 2.6, seconds: 1.2, spread: 0.5, way: [0.5, 1, 0.1], wide: 0.06 });

  // ── a jar that isn't empty ──
  const V: Vec3 = [0.02, LAYER, front + 0.62];
  scene.add(melted(0.02, ellipsoid(V[0], V[1] + 0.12, V[2], 0.1, 0.12, 0.1), ring(V[0], V[1] + 0.24, V[2], 0.055, 0.016)), (_x, y, _z, _nx, ny) => (y > V[1] + 0.21 && ny > 0.75 ? black : Math.abs(y - V[1] - 0.13) < 0.028 ? lapis : { mat: red, tone: 1 }));
  const beetles = burstOf(scene, { speed: 0.62, gravity: 0, seconds: 4 }, Array.from({ length: 84 }, (_, i) => { const a = i * 2.399963; return { at: [V[0] + 0.09 * Math.sin(a), LAYER + 0.035, V[2] + 0.09 * Math.cos(a)] as Vec3, faces: [Math.sin(a), 0.02, Math.cos(a)] as Vec3, r: 0.045, mat: [black, lapis, black][i % 3], start: i / 84, light: [0.55, 0.6, 0.15, 0.25] as [number, number, number, number] }; }));
  const glory = scene.burst({ at: [P[0], top + 0.35, P[2]], count: 170, mat: [kit.mat("glow"), gold], r: 0.034, speed: 1.9, gravity: 0.35, seconds: 2.2, ball: true, wide: 0.1, light: [1, 1, 0, 0] });

  // ── what a touch does ──
  const roll = 5.5;
  scene.spot("Wake the mummy", [C[0], C[1] + 0.3, C[2] + 0.05], 0.25, act.go(lid, 6.5, { turn: 1.75 }), act.burst(dust, 0.5), act.go(mummy, 5.2, { move: [-0.12, 0, 0.62], after: 0.85 }), ...[0, 1, 2, 3].map((i) => act.hop(mummy, 0.45, 0.035, { turn: i % 2 ? 0.1 : -0.1, after: 0.95 + i * 0.45 })));
  scene.spot("Shower the gold", [-0.56, LAYER + 0.24, front - 0.1], 0.3, act.burst(coins), act.burst(coins, 1));
  scene.spot("Roll the stone ball", [-0.2, slope(-0.2) + 0.18, front - 0.1], 0.3, act.go(ball, roll, { move: [0.62, -0.149, 0], turn: -4.9 }), act.go(thief, roll, { move: [0.5, -0.12, 0] }), ...[0, 1, 2, 3, 4].map((i) => act.hop(thief, 0.36, 0.045, { after: i * 0.38 })));
  scene.spot("Let the scarabs out", [V[0], V[1] + 0.15, V[2]], 0.2, act.burst(beetles));
  scene.spot("Light or put out the torches", [-0.03, 0.72, front + 0.08], 0.18, act.lamps(1));
  scene.spot("Dig up a bone", [D[0] + 0.1, D[1] + 0.25, D[2]], 0.28, act.swing(spade, 1.2, { turn: 0.4 }), act.burst(sand, 0.15), act.burst(sand, 0.75), act.go(bone, 3.4, { move: [0, 0.62, 0], turn: 6.28, after: 0.4 }));
  scene.spot("Ride the camel round", [1.4, 0.6, 1.42], 0.42, ...roundTrip(camel, 7, [-1.45, 0, 0.12]));
  scene.spot("Ask the sphinx a riddle", [S[0] + 0.1, S[1] + 0.7, S[2] + 0.15], 0.45, act.swing(face, 2.2, { turn: 0.3 }), act.burst(asked, 0.35));
  scene.spot("Shake the dates down", [2.12, 1.25, 0.2], 0.42, act.swing(palm, 1.6, { turn: 0.07 }), act.burst(dates, 0.12));
  scene.spot("Spin the golden tip", [P[0], top + 0.2, P[2]], 0.45, act.spin(tip, 3.2, 3, { move: [0, 0.32, 0] }), act.burst(glory, 1.1));
  return scene;
}
