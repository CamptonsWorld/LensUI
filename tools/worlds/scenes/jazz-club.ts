import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, comes, leaning, person, spelt, upright } from "../extras";
import { Kit, type Colour } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, unit, type Vec3, without } from "../shapes";

const [WIDE, DEEP] = [2.25, 1.3];
/** The floor of the club, its stage, and how far the street above reaches to the front. */
const [FLOOR, STAGE, KERB] = [-1.46, -1.22, -0.16];
const NOTE = ["0011", "0010", "0010", "1110", "1110"];

export function jazzClub(): Scene {
  const scene = new Scene("jazz-club", "Jazz club", { rock: "#6E71A6", grass: "#58C08E", wall: "#FFD6AC", roof: "#E9804A", wood: "#9A5A3C", water: "#45A8EE", light: "#FFDC8E", pine: "#23757E", cloth: "#D93658", bloom: "#FF78B8", metal: "#9FAACB", snow: "#FFF8EE" });
  scene.about = "Rain and a waiting taxi on the street, and below it a cellar where the band has only just warmed up.";
  scene.words = "music band piano saxophone double bass drums singer dancing dancers bar cocktail night city street neon rain cat mouse trumpet cellar candle";
  scene.view = { yaw: 0.3, pitch: 0.2, distance: 17.5, target: [0, -0.32, 0] };
  scene.light = "night";
  scene.lampColour = "#FFD79A";
  scene.air.rain = 2.6;
  scene.sky = skyLike("look-neon-haze", { stops: [[0, "#2A1B68"], [0.3, "#472A94"], [0.6, "#7D3FBC"], [0.85, "#CF56BC"], [1, "#FF93D2"]].map(([pos, color]) => ({ pos, color })) });
  const kit = new Kit(scene, 1927);
  const [white, black, wood, gold, red, orange, steel, skin, blue, green, street] = [kit.mat("white", { glow: 0.45 }), kit.mat("black"), kit.mat("wood", { gain: 1.1, glow: 0.3 }), kit.mat("brass", { glow: 0.5 }), kit.mat("cloth", { glow: 0.42 }), kit.mat("roof", { glow: 0.42 }), kit.mat("metal", { glow: 0.35 }), kit.mat("skin", { surface: "wall", gain: 1, glow: 0.72 }), kit.mat("blue", { surface: "water", gain: 0.85, glow: 0.4 }), kit.mat("green", { surface: "grass", gain: 0.9, glow: 0.4 }), kit.mat("rock", { glow: 0.3 })];
  const [neon, tube, lit, glow] = [kit.mat("neon", { surface: "bloom", gain: 1.15, glow: 1, group: 0 }), kit.mat("tube", { surface: "water", gain: 1.15, glow: 1, group: 0 }), kit.mat("lit2"), kit.mat("glow")];
  const velvet = kit.mat("velvet", { surface: "cloth", gain: 0.72, glow: 0.42 });
  const brown = kit.mat("brown", { surface: "wood", gain: 0.72, glow: 0.45 });

  // ── the cellar, cut open, and the street that lies on it ──
  const earth = (x: number, y: number, z: number) => ({ mat: brown, tone: 0.5 + 0.12 * noise(x * 5, y * 5, z * 5) - (fract(y / 0.15 + 0.3 * noise(x * 2, 0, z * 2)) < 0.12 ? 0.12 : 0) });
  const DANCE: [number, number] = [-0.42, 0.5];
  scene.add(box(0, FLOOR - 0.13, 0, WIDE, 0.13, DEEP), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: street, tone: fract((y + 9) / 0.13) < 0.13 || fract(((Math.abs(z) > DEEP - 0.02 ? x : z) + (Math.floor((y + 9) / 0.13) % 2) * 0.17 + 9) / 0.34) < 0.07 ? 0.5 : 0.85 + 0.12 * noise(x * 5, y * 5, z * 5) };
    const d = flat((x - DANCE[0]) / 1.15, z - DANCE[1]);
    if (d < 0.56) return d > 0.51 ? gold : { mat: (Math.floor((x - DANCE[0] + z) / 0.24) + Math.floor((x - DANCE[0] - z) / 0.24)) % 2 ? white : black, tone: 1.02 };
    return { mat: wood, tone: (fract((x + 9) / 0.2) < 0.08 ? 0.55 : 0.8) + 0.08 * noise(x * 3, 1, z * 9) };
  });
  scene.add(together(box(0, (FLOOR - 0.16) / 2, -DEEP + 0.05, WIDE, (-FLOOR - 0.16) / 2 + 0.01, 0.05), box(-WIDE + 0.05, (FLOOR - 0.16) / 2, 0, 0.05, (-FLOOR - 0.16) / 2 + 0.01, DEEP), box(WIDE - 0.05, (FLOOR - 0.16) / 2, -0.75, 0.05, (-FLOOR - 0.16) / 2 + 0.01, DEEP - 0.75)), (x, y, z, nx, ny, nz) => {
    const inner = (nz > 0.6 && z < -DEEP + 0.13) || (nx > 0.6 && x < 0) || (nx < -0.6 && x > 0 && x < WIDE - 0.05);
    if (!inner) return ny > 0.5 ? { mat: wood, tone: 0.8 } : earth(x, y, z);
    const u = Math.abs(nx) > 0.6 ? z : x;
    if (y < FLOOR + 0.36) return { mat: wood, tone: y > FLOOR + 0.32 ? 1.15 : fract((u + 9) / 0.3) < 0.1 ? 0.55 : 0.85 };
    return { mat: velvet, tone: fract((u + 9) / 0.22) < 0.5 ? 1.12 : 0.92 };
  });
  const [ROAD, PATH] = [0, 0.045];
  scene.add(box(0, -0.08, (KERB - DEEP) / 2, WIDE, 0.08, (KERB + DEEP) / 2), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: y > -0.05 ? street : brown, tone: y > -0.05 ? 0.7 : 0.6 + (fract((x + z + 9) / 0.16) < 0.12 ? -0.15 : 0) };
    if (Math.abs(z + 0.5) < 0.016 && fract(x / 0.34) < 0.55) return { mat: white, tone: 0.95 };
    const wet = noise(x * 2.1, 4, z * 4);
    return wet > 0.36 ? { mat: blue, tone: 0.8 + 0.4 * wet } : { mat: street, tone: 0.62 + 0.12 * noise(x * 6, 1, z * 6) };
  });
  scene.add(box(0, PATH / 2, -1.06, WIDE, PATH / 2 + 0.01, 0.2), (x, _y, z) => ({ mat: street, tone: fract((x + 9) / 0.24) < 0.08 || z > -0.9 ? 0.75 : 1.05 }));

  // The front of a house, with the sign.
  const FACE = -1.2;
  const TOP = 1.02;
  const DOOR = -1.42;
  const panes = [-0.52, 0.22, 0.96, 1.7];
  scene.add(box(0, TOP / 2, FACE - 0.05, WIDE, TOP / 2, 0.06), (x, y, _z, _nx, ny, nz) => {
    if (nz < 0.5) return { mat: ny > 0.5 ? street : brown, tone: ny > 0.5 ? 1 : 0.7 };
    if (Math.abs(x - DOOR) < 0.2 && y < 0.62) return Math.abs(x - DOOR) < 0.165 && y < 0.59 ? { mat: Math.abs(x - DOOR) < 0.012 ? black : red, tone: y > 0.34 && Math.abs(Math.abs(x - DOOR) - 0.085) < 0.05 ? 1.5 : 0.95 } : { mat: gold, tone: 0.9 };
    const near = panes.find((p) => Math.abs(x - p) < 0.17);
    if (near !== undefined && y > 0.24 && y < 0.62) return Math.abs(x - near) > 0.145 || y > 0.6 || y < 0.265 || Math.abs(x - near) < 0.012 ? { mat: white, tone: 0.75 } : { mat: near === 0.96 ? kit.mat("lit") : blue, tone: near === 0.96 ? 1 : 0.5 };
    return { mat: brown, tone: fract(y / 0.07) < 0.16 || fract((x + (Math.floor(y / 0.07) % 2) * 0.08 + 9) / 0.16) < 0.1 ? 0.62 : 1.08 + 0.1 * noise(x * 9, y * 9, 1) };
  });
  const letters = spelt("JAZZ");
  const S = 0.062;
  const SIGN: Vec3 = [-1.42, 0.98, FACE + 0.12];
  scene.add(box(SIGN[0], SIGN[1] + 0.02, SIGN[2] - 0.035, 0.6, 0.25, 0.03, 0.015), { mat: black, tone: 1.1 }, { shadow: false });
  for (const [i, j] of letters.cells) for (let k = 0; k < 9; k += 1) scene.disc({ at: [SIGN[0] + (i - letters.across / 2 + ((k % 3) + 0.5) / 3) * S, SIGN[1] - 0.14 + (j + (Math.floor(k / 3) + 0.5) / 3) * S, SIGN[2] + 0.012], faces: [0, 0, 1], r: 0.018, mat: neon, light: [1, 1, 0, 0] });
  for (let i = 0; i < 88; i += 1) {
    const u = i / 88;
    const [x, y] = u < 0.35 ? [-0.57 + (u / 0.35) * 1.14, 0.24] : u < 0.5 ? [0.57, 0.24 - ((u - 0.35) / 0.15) * 0.44] : u < 0.85 ? [0.57 - ((u - 0.5) / 0.35) * 1.14, -0.2] : [-0.57, -0.2 + ((u - 0.85) / 0.15) * 0.44];
    scene.disc({ at: [SIGN[0] + x, SIGN[1] + y, SIGN[2] + 0.012], faces: [0, 0, 1], r: 0.017, mat: tube, light: [1, 1, 0, 0] });
  }
  scene.lamp([SIGN[0], SIGN[1] - 0.05, SIGN[2] + 0.35], { reach: 1.0, power: 0.85, group: 0, halo: 0.5 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.72 + (z - FACE) * 0.5) - 0.02, Math.abs(x - DOOR) - 0.29, FACE - z, z - FACE - 0.3) * 0.85, [DOOR, 0.64, FACE + 0.15], 0.4), (x) => ({ mat: fract((x + 9) / 0.145) < 0.5 ? red : white, tone: 1 }));
  scene.put(kit.lampPost(0.86, { lit: "lit", post: "iron", reach: 1.1, power: 1.1 }), [0.6, PATH, -0.95]);

  // Rain on the street, and none below it.
  for (let i = 0; i < 260; i += 1) {
    const [x, z, start] = [kit.between(-WIDE + 0.05, WIDE - 0.05), kit.between(-1.1, KERB - 0.03), kit.rnd()];
    scene.disc({ at: [x, ROAD + 0.02, z], faces: [0, 1, 0], r: 0.0095, mat: steel, moves: DISC.rain, start, light: [0.9, 0.6, 0.3, 0] });
    if (i % 2) scene.disc({ at: [x, ROAD + (z < -0.86 ? PATH : 0) + 0.025, z], faces: [0, 1, 0], r: 0.045, mat: steel, moves: DISC.ripple, start, light: [0.9, 0.7, 0.4, 0] });
  }

  // ── on the street: a taxi, and a cat that knows the tune ──
  const X: Vec3 = [-1.45, ROAD, -0.5];
  const taxi = scene.part({ pivot: X, near: { reach: 0.38, at: [X[0], 0.2, X[2]], wakes: true }, axis: [0, 0, 1], swing: 0.014, beats: 38 });
  scene.put(new Thing()
    .add(melted(0.03, box(0, 0.16, 0, 0.13, 0.07, 0.31, 0.04), box(0, 0.27, -0.02, 0.105, 0.075, 0.15, 0.04)), (x, y, z) => {
      if (y > 0.235 && y < 0.31 && z > -0.15 && z < 0.12) return Math.abs(z + 0.02) < 0.012 || Math.abs(y - 0.232) < 0.01 ? gold : { mat: blue, tone: 1.2 };
      if (Math.abs(y - 0.17) < 0.022 && Math.abs(x) > 0.1) return fract(z / 0.066) < 0.5 ? black : white;
      return { mat: gold, tone: 1.12 };
    })
    .add(together(...[-0.19, 0.19].map((z) => upright(-0.115, 0.075, z, 0.068, 0.03)), ...[-0.19, 0.19].map((z) => upright(0.115, 0.075, z, 0.068, 0.03))), (_x, y, z) => ({ mat: flat(y - 0.075, Math.abs(z) - 0.19) < 0.03 ? steel : black, tone: 1.1 }))
    .add(box(0, 0.365, -0.02, 0.05, 0.025, 0.025, 0.01), glow, { shadow: false })
    .add(together(sphere(-0.08, 0.17, 0.31, 0.024), sphere(0.08, 0.17, 0.31, 0.024)), glow, { shadow: false })
    .add(together(sphere(-0.09, 0.17, -0.31, 0.02), sphere(0.09, 0.17, -0.31, 0.02)), red, { shadow: false }), X, { yaw: Math.PI / 2, size: 1.12, part: taxi });
  // Somebody with an umbrella walks along the wet pavement to whoever points.
  const { who: guest } = comes(scene, new Thing()
    .with(person(kit, { coat: "bloom", legs: "dark", skin, hat: "none", wave: true }), [0, 0, 0])
    .add(shape((x, y, z) => Math.max(Math.abs(flat(flat(x - 0.02, z), (y - 0.4) * 1.1) - 0.2) - 0.013, 0.5 - y) * 0.8, [0.02, 0.56, 0], 0.22), (x, _y, z) => ({ mat: blue, tone: fract((Math.atan2(z, x - 0.02) / Math.PI) * 4) < 0.14 ? 0.7 : 1.15 }))
    .add(pole([0.1, 0.36, 0.02], [0.03, 0.58, 0], 0.01), black), [0.12, PATH, -1.0], { yaw: 1.1, size: 1.1, hops: [0.03, 0.34], from: [-1.1, PATH, -1.08], to: [2.0, PATH, -1.06], speed: 0.95, strolls: 9 });
  const C: Vec3 = [1.52, TOP, FACE - 0.04];
  const cat = scene.part({ pivot: C });
  scene.put(kit.cat(kit.mat("tom", { surface: "roof", gain: 1, glow: 0.62 })), C, { yaw: 0.2, size: 0.95, part: cat, looks: 0.8 });
  const song = (at: Vec3, mats: number[], after = 0, tall = 1) => mats.flatMap((mat, k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] - 0.1 + k * 0.17 + i * 0.042, at[1] + (0.04 + 0.13 * (k % 2)) * tall - j * 0.042, at[2]] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.029, mat, start: after + k * 0.36 }] : []))));
  const meow = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.6 }, song([C[0], C[1] + 0.6, C[2] + 0.1], [orange, white]));

  // ── the stage, its band and a singer ──
  scene.add(box(1.14, (FLOOR + STAGE) / 2, -0.5, 1.06, (STAGE - FLOOR) / 2, 0.72, 0.01), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: wood, tone: fract((x + 9) / 0.16) < 0.08 ? 0.75 : 1.12 } : { mat: velvet, tone: 0.8 + 0.2 * noise(x * 6, y, z * 6) }));
  for (let i = 0; i < 9; i += 1) scene.add(sphere(0.2 + i * 0.235, STAGE + 0.012, 0.21, 0.03), lit, { shadow: false });
  scene.add(shape((x, y, z) => Math.max(Math.abs(z + DEEP - 0.15 - 0.025 * Math.sin(x * 34)) - 0.022, Math.abs(x - 1.16) - 1.0, STAGE - y, y + 0.17) * 0.7, [1.16, -0.75, -DEEP + 0.15], 1.2), (x) => ({ mat: blue, tone: 0.72 + 0.3 * Math.sin(x * 34) }));

  const P: Vec3 = [0.62, STAGE, -0.62];
  const curve = (x: number, z: number) => Math.max(-0.16 - x, Math.abs(z) - 0.25, x - 0.44 + 0.27 * step(-0.12, 0.24, z));
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(curve(x, z), Math.abs(y - 0.29) - 0.055) * 0.8, [0.12, 0.29, 0], 0.42), { mat: black, tone: 1.35 })
    .add(tipped(shape((x, y, z) => Math.max(curve(x, z), Math.abs(y - 0.355) - 0.014) * 0.8, [0.12, 0.355, 0], 0.42), [0, 0.355, -0.25], [1, 0, 0], -0.72), (_x, _y, _z, _nx, ny) => ({ mat: ny > 0 ? black : gold, tone: 1.2 }))
    .add(pole([0.24, 0.34, 0.14], [0.2, 0.62, 0.05], 0.011), gold)
    .add(box(-0.2, 0.285, 0, 0.065, 0.02, 0.24), (_x, _y, z, _nx, ny) => (ny > 0.5 && fract(z / 0.06) < 0.32 ? black : white))
    .add(together(pole([-0.1, 0, -0.19], [-0.1, 0.25, -0.19], 0.026), pole([-0.1, 0, 0.19], [-0.1, 0.25, 0.19], 0.026), pole([0.32, 0, -0.14], [0.32, 0.25, -0.14], 0.026)), { mat: black, tone: 1.2 })
    .add(together(box(-0.4, 0.17, 0, 0.07, 0.02, 0.12, 0.01), ...[-0.09, 0.09].map((z) => pole([-0.4, 0, z], [-0.4, 0.16, z], 0.014))), red), P, { size: 1.05 });
  const pianist = scene.part({ pivot: [P[0] - 0.42, STAGE + 0.2, P[2]], axis: [0, 0, 1] });
  scene.put(new Thing()
    .with(person(kit, { coat: "black", legs: "black", skin, hat: "none", sits: true }), [0, 0, 0])
    .add(together(capsule([-0.05, 0.13, 0.02], [-0.07, 0.1, 0.17], 0.02), capsule([0.05, 0.13, 0.02], [0.07, 0.1, 0.17], 0.02)), { mat: black, tone: 1.3 })
    .add(together(ellipsoid(0, 0.275, -0.012, 0.06, 0.036, 0.056)), { mat: brown, tone: 0.7 })
    .add(box(0, 0.12, 0.07, 0.02, 0.05, 0.012), white), [P[0] - 0.42, STAGE + 0.2, P[2]], { yaw: Math.PI / 2, size: 1.12, part: pianist });
  const solo = burstOf(scene, { speed: 0.02, gravity: -0.38, seconds: 2.6 }, song([P[0] - 0.2, STAGE + 0.72, -0.04], [gold, white, red]));

  const B: Vec3 = [1.72, STAGE, -0.62];
  const bassist = scene.part({ pivot: B, axis: [0, 0, 1], swing: 0.045, beats: 10 });
  scene.put(new Thing()
    .with(person(kit, { coat: green, legs: "dark", skin, hat: "cap", hatMat: green }), [0.13, 0, -0.13], 0, 1.08)
    .add(melted(0.035, ellipsoid(0, 0.17, 0, 0.135, 0.13, 0.055), ellipsoid(0, 0.35, 0, 0.1, 0.1, 0.05)), (x, y, z) => ({ mat: z > 0.02 && Math.abs(Math.abs(x) - 0.05) < 0.012 && Math.abs(y - 0.24) < 0.04 ? black : orange, tone: 1.05 + 0.1 * Math.sin(y * 30) }))
    .add(together(pole([0, 0.3, 0.05], [0, 0.72, 0.02], 0.019), sphere(0, 0.75, 0.02, 0.03), box(0, 0.24, 0.06, 0.04, 0.02, 0.012)), { mat: brown, tone: 0.9 })
    .add(capsule([0.08, 0.3, -0.06], [0.01, 0.29, 0.07], 0.021), green), B, { yaw: 0.15, size: 1.08, part: bassist });
  const low = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2.6 }, song([B[0] - 0.06, STAGE + 0.72, -0.04], [orange, green]));

  const D: Vec3 = [1.2, STAGE, -0.92];
  scene.add(tipped(cylinder(D[0], STAGE + 0.17, D[2] + 0.12, 0.17, 0.09, 0.01), [D[0], STAGE + 0.17, D[2] + 0.12], [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => {
    const d = flat(x - D[0], y - STAGE - 0.17);
    return nz > 0.6 ? (d < 0.145 ? { mat: white, tone: d < 0.07 ? 0.75 : 1.1 } : gold) : { mat: red, tone: 1.05 };
  });
  scene.add(together(...[-1, 1].map((s) => cylinder(D[0] + s * 0.21, STAGE + 0.24, D[2] + 0.04, 0.09, 0.05, 0.01))), (_x, y) => ({ mat: y > STAGE + 0.275 ? white : red, tone: 1.05 }));
  const cymbals = scene.part({ pivot: [D[0], STAGE + 0.46, D[2]], axis: [0, 0, 1] });
  scene.add(together(...[-1, 1].map((s) => tipped(cylinder(D[0] + s * 0.33, STAGE + 0.45, D[2] + 0.04, 0.115, 0.01, 0.006), [D[0] + s * 0.33, STAGE + 0.45, D[2] + 0.04], [0.6, 0, s], 0.3))), { mat: gold, tone: 1.3 }, { part: cymbals });
  scene.add(together(...[-1, 1].map((s) => pole([D[0] + s * 0.33, STAGE, D[2] + 0.04], [D[0] + s * 0.33, STAGE + 0.44, D[2] + 0.04], 0.012))), steel);
  const drummer = scene.part({ pivot: [D[0], STAGE + 0.16, D[2] - 0.12] });
  scene.put(new Thing()
    .with(person(kit, { coat: "roof", legs: "dark", skin, hat: "none", sits: true }), [0, 0.12, 0])
    .add(ellipsoid(0, 0.405, -0.012, 0.064, 0.05, 0.06), { mat: black, tone: 1.2 })
    .add(together(capsule([-0.1, 0.2, 0.06], [-0.17, 0.28, 0.17], 0.011), capsule([0.1, 0.2, 0.06], [0.19, 0.24, 0.17], 0.011)), { mat: wood, tone: 1.5 }), [D[0], STAGE + 0.16, D[2] - 0.12], { size: 1.05, part: drummer });
  const crash = burstOf(scene, { speed: 0.6, gravity: 0, seconds: 0.9 }, [-1, 1].flatMap((s) => Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return { at: [D[0] + s * 0.33 + Math.cos(a) * 0.12, STAGE + 0.47 + Math.sin(a) * 0.09, D[2] + 0.1] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.2] as Vec3, r: 0.032, mat: i % 2 ? gold : white };
  })));

  const N: Vec3 = [1.22, STAGE, -0.02];
  const singer = scene.part({ pivot: N, axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.put(new Thing()
    .add(melted(0.02, cone(0, 0.13, 0, 0.1, 0.05, 0.13), cone(0, 0.28, 0, 0.045, 0.055, 0.05)), (x, y, z) => ({ mat: red, tone: noise(x * 30, y * 30, z * 30) > 0.35 ? 1.6 : 1.05 }))
    .add(together(sphere(0, 0.4, 0.005, 0.055), capsule([0, 0.32, 0], [0, 0.36, 0], 0.024), capsule([-0.055, 0.31, 0], [-0.1, 0.24, 0.08], 0.018), capsule([0.055, 0.31, 0], [0.13, 0.42, 0.05], 0.018)), skin)
    .add(melted(0.02, ellipsoid(0, 0.425, -0.016, 0.062, 0.05, 0.056), sphere(-0.045, 0.37, -0.03, 0.036), sphere(0.045, 0.37, -0.03, 0.036)), { mat: black, tone: 1.1 })
    .add(sphere(0.05, 0.445, 0.02, 0.022), { mat: kit.mat("bloom", { glow: 0.5 }), tone: 1.1 }), N, { yaw: 0.1, size: 1.12, part: singer, looks: 0.4 });
  scene.add(together(pole([N[0] - 0.02, STAGE, N[2] + 0.13], [N[0] - 0.02, STAGE + 0.38, N[2] + 0.13], 0.01), sphere(N[0] - 0.02, STAGE + 0.41, N[2] + 0.12, 0.026), cylinder(N[0] - 0.02, STAGE + 0.012, N[2] + 0.13, 0.06, 0.01)), { mat: steel, tone: 1.2 });
  const Z: Vec3 = [1.72, STAGE, -0.02];
  const sax = scene.part({ pivot: Z, axis: [1, 0, 0] });
  scene.put(new Thing()
    .with(person(kit, { coat: blue, legs: "dark", skin, hat: "cap", hatMat: "black" }), [0, 0, 0])
    .add(together(capsule([-0.08, 0.27, 0.03], [-0.01, 0.23, 0.14], 0.021), capsule([0.08, 0.27, 0.03], [0.01, 0.17, 0.14], 0.021)), blue)
    .add(melted(0.012, capsule([0, 0.355, 0.075], [0, 0.34, 0.13], 0.013), capsule([0, 0.34, 0.13], [0, 0.13, 0.15], 0.02), capsule([0, 0.13, 0.15], [0, 0.11, 0.2], 0.03), cone(0, 0.19, 0.225, 0.026, 0.05, 0.06)), { mat: gold, tone: 1.35 }), Z, { yaw: -0.15, size: 1.12, part: sax });
  const wail = burstOf(scene, { speed: 0.02, gravity: -0.4, seconds: 2.4 }, song([Z[0] + 0.02, STAGE + 0.86, Z[2] + 0.24], [gold, blue]));
  for (const [x, z, y] of [[0.7, -0.35, 0.95], [1.55, -0.3, 0.95]]) scene.lamp([x, FLOOR + y, z], { reach: 1.5, power: 1, group: 1, halo: 0 });

  // The spotlight looks for whoever points.
  const SPOT: Vec3 = [N[0], KERB - 0.05, N[2] - 0.28];
  scene.put(leaning(kit.beam(1.06, 0.03, 0.2, { count: 90, group: 1, r: 0.011 }), [1, 0, 0], 1.3), SPOT, { part: scene.part({ pivot: SPOT, watch: { front: unit([0, -Math.sin(1.3), Math.cos(1.3)]), most: 0.8 } }) });

  // ── the bar, and what happens behind it ──
  const R: Vec3 = [-1.36, FLOOR, -0.62];
  scene.add(together(box(R[0], FLOOR + 0.2, R[2], 0.68, 0.2, 0.1, 0.01), box(R[0], FLOOR + 0.42, R[2], 0.73, 0.025, 0.15, 0.01)), (x, y, _z, _nx, _ny, nz) => ({ mat: y > FLOOR + 0.39 ? orange : wood, tone: y > FLOOR + 0.39 ? 1.05 : nz > 0.5 && fract((x + 9) / 0.23) < 0.12 ? 0.6 : 1.1 }));
  scene.add(together(...[0.52, 0.78, 1.04].map((y) => box(R[0], FLOOR + y, -DEEP + 0.17, 0.66, 0.014, 0.075))), { mat: wood, tone: 1.2 });
  for (let row = 0; row < 3; row += 1)
    for (let i = 0; i < 11; i += 1) {
      const [x, y, h] = [R[0] - 0.6 + i * 0.12, FLOOR + 0.535 + row * 0.26, 0.11 + 0.05 * fract(i * 0.37 + row * 0.6)];
      scene.add(together(cylinder(x, y + h / 2, -DEEP + 0.18, 0.03, h / 2, 0.008), cylinder(x, y + h + 0.02, -DEEP + 0.18, 0.012, 0.028)), { mat: [green, orange, blue, red, gold, white][(i * 5 + row * 2) % 6], tone: 1.12 });
    }
  scene.lamp([R[0], FLOOR + 1.0, -0.86], { reach: 1.1, power: 0.75, group: 1, halo: 0 });
  const barman = scene.part({ pivot: [R[0] - 0.08, FLOOR + 0.2, R[2] - 0.22], axis: [0, 0, 1] });
  scene.put(new Thing()
    .with(person(kit, { coat: "white", legs: "dark", skin, hat: "none" }), [0, 0, 0])
    .add(ellipsoid(0, 0.4, -0.012, 0.062, 0.042, 0.06), { mat: orange, tone: 0.75 })
    .add(together(capsule([-0.018, 0.345, 0.062], [0.018, 0.345, 0.062], 0.012), box(0, 0.285, 0.052, 0.026, 0.01, 0.01)), { mat: black, tone: 1 })
    .add(melted(0.01, cylinder(0.1, 0.34, 0.1, 0.03, 0.05, 0.01), cylinder(0.1, 0.405, 0.1, 0.018, 0.02)), { mat: steel, tone: 1.4 }), [R[0] - 0.08, FLOOR + 0.2, R[2] - 0.22], { yaw: 0.25, size: 1.15, part: barman, looks: 0.5 });
  const fizz = scene.burst({ at: [R[0] + 0.06, FLOOR + 0.72, R[2] - 0.05], count: 60, mat: [glow, kit.mat("bloom"), blue], r: 0.021, speed: 0.75, gravity: 0.5, seconds: 1.9, spread: 0.7, wide: 0.05, way: [0.1, 1, 0.3] });
  for (const [x, mat] of [[-1.72, blue], [-1.0, red]] as const) {
    scene.add(together(cylinder(x, FLOOR + 0.24, R[2] + 0.27, 0.075, 0.02, 0.01), pole([x, FLOOR, R[2] + 0.27], [x, FLOOR + 0.23, R[2] + 0.27], 0.018)), { mat: gold, tone: 0.9 });
    scene.put(person(kit, { coat: mat, legs: "dark", skin, hat: "cap", hatMat: mat, sits: true }), [x, FLOOR + 0.24, R[2] + 0.27], { yaw: Math.PI + (x < -1.4 ? 0.7 : -0.7), size: 1.08, looks: 0.6 });
  }

  // ── tables with candles ──
  const flame = kit.mat("flame", { surface: "light", gain: 1.15, glow: 1, group: 1 });
  const seats: [number, number, [number, Colour, "cap" | "none"][]][] = [[-1.62, 0.62, [[2.6, "roof", "none"], [0.3, green, "cap"]]], [0.5, 0.98, [[2.1, "bloom", "none"], [-1.9, blue, "cap"]]], [1.78, 0.98, [[-1.7, "cloth", "cap"]]]];
  for (const [x, z, people] of seats) {
    scene.add(together(cylinder(x, FLOOR + 0.27, z, 0.19, 0.016, 0.008), pole([x, FLOOR, z], [x, FLOOR + 0.26, z], 0.024), shape((px, py, pz) => Math.max(Math.abs(flat(px - x, pz - z) - 0.185 - 0.016 * Math.sin(Math.atan2(pz - z, px - x) * 9)) - 0.012, FLOOR + 0.13 - py, py - FLOOR - 0.27) * 0.8, [x, FLOOR + 0.2, z], 0.24)), (_px, py) => ({ mat: py < FLOOR + 0.12 ? black : white, tone: py > FLOOR + 0.26 ? 1.08 : 0.88 }));
    scene.add(cylinder(x + 0.02, FLOOR + 0.32, z, 0.028, 0.032, 0.006), { mat: red, tone: 1.1 }, { shadow: false });
    scene.add(cone(x + 0.02, FLOOR + 0.385, z, 0.017, 0.003, 0.03), flame, { shadow: false });
    scene.lamp([x + 0.02, FLOOR + 0.42, z], { reach: 0.55, power: 0.7, group: 1, halo: 0.13 });
    scene.add(together(cylinder(x - 0.08, FLOOR + 0.315, z + 0.07, 0.022, 0.024)), { mat: orange, tone: 1.3 });
    for (const [a, coat, hat] of people) {
      const at: Vec3 = [x + Math.sin(a) * 0.32, FLOOR + 0.17, z - Math.cos(a) * -0.32];
      scene.add(together(cylinder(at[0], FLOOR + 0.15, at[2], 0.075, 0.015), pole([at[0], FLOOR, at[2]], [at[0], FLOOR + 0.15, at[2]], 0.02)), wood);
      scene.put(person(kit, { coat, legs: "dark", skin, hat, hatMat: coat, sits: true }), at, { yaw: a + Math.PI, size: 1.05, looks: 0.6 });
    }
  }
  const ROSE: Vec3 = [0.74, FLOOR + 0.5, 0.92];
  const rose = scene.part({ pivot: ROSE, axis: [0.3, 0, 1], near: { reach: 0.2, move: [0, 0.05, 0], turn: 0.4 } });
  scene.add(sphere(...ROSE, 0.034), { mat: red, tone: 1.4 }, { part: rose, shadow: false });
  scene.add(capsule([ROSE[0], ROSE[1] - 0.03, ROSE[2]], [ROSE[0] + 0.02, ROSE[1] - 0.13, ROSE[2]], 0.01), green, { part: rose, shadow: false });

  // ── two who dance ──
  const G: Vec3 = [DANCE[0], FLOOR, DANCE[1]];
  const dancers = scene.part({ pivot: G, axis: [0, 1, 0], swing: 0.35, beats: 4, near: { reach: 0.34, at: [G[0], G[1] + 0.3, G[2]], turn: 1.6 } });
  scene.put(new Thing()
    .with(person(kit, { coat: "black", legs: "black", skin, hat: "cap", hatMat: "black" }), [-0.075, 0, 0], Math.PI / 2, 1.05)
    .add(melted(0.02, cone(0.09, 0.14, 0, 0.15, 0.04, 0.12), cone(0.09, 0.29, 0, 0.04, 0.052, 0.05)), (_x, y) => ({ mat: gold, tone: fract(y / 0.045) < 0.3 ? 0.85 : 1.25 }))
    .add(together(sphere(0.09, 0.405, 0, 0.055), capsule([0.05, 0.32, 0.05], [-0.04, 0.33, 0.1], 0.018), capsule([0.05, 0.32, -0.05], [0.02, 0.36, -0.17], 0.018)), skin)
    .add(ellipsoid(0.108, 0.43, 0, 0.055, 0.05, 0.062), { mat: brown, tone: 0.8 }), G, { yaw: 0.5, size: 1.12, part: dancers });
  const glitter = scene.burst({ at: [G[0], G[1] + 0.1, G[2]], count: 70, mat: [gold, white], r: 0.02, speed: 0.7, gravity: 0.2, seconds: 2.4, spread: 1.4, wide: 0.24, way: [0, 0.5, 0.2] });

  // ── a mouse with a trumpet, who lives beside the stage ──
  const M: Vec3 = [-0.24, FLOOR, -0.98];
  scene.add(without(ellipsoid(M[0], FLOOR + 0.02, -DEEP + 0.09, 0.14, 0.18, 0.05), ellipsoid(M[0], FLOOR + 0.02, -DEEP + 0.13, 0.1, 0.14, 0.05)), { mat: gold, tone: 0.8 });
  scene.add(ellipsoid(M[0], FLOOR + 0.03, -DEEP + 0.1, 0.1, 0.13, 0.012), { mat: black, tone: 0.6 });
  const mouse = scene.part({ pivot: M, shown: [0, 0, 0.16], near: { reach: 0.26, at: [M[0], FLOOR + 0.12, -DEEP + 0.15], move: [0, 0, 0.22], stays: 1 } });
  scene.put(leaning(new Thing()
    .add(melted(0.015, ellipsoid(0, 0.065, 0, 0.05, 0.065, 0.045), sphere(0, 0.148, 0.01, 0.045)), { mat: steel, tone: 1.25 })
    .add(together(sphere(-0.046, 0.2, 0, 0.032), sphere(0.046, 0.2, 0, 0.032)), { mat: skin, tone: 1 })
    .add(together(sphere(-0.02, 0.163, 0.048, 0.01), sphere(0.02, 0.163, 0.048, 0.01)), black)
    .add(together(capsule([0, 0.135, 0.06], [0, 0.145, 0.17], 0.011), tipped(cone(0, 0.147, 0.19, 0.012, 0.036, 0.026), [0, 0.147, 0.19], [1, 0, 0], Math.PI / 2)), { mat: gold, tone: 1.3 }), [1, 0, 0], 0), [M[0], M[1], -DEEP - 0.12], { size: 1.35, part: mouse });
  const toot = burstOf(scene, { speed: 0.02, gravity: -0.36, seconds: 2.2 }, song([M[0] + 0.06, FLOOR + 0.6, -0.82], [gold, red]));

  // ── what a person can touch ──
  const beat = (part: number, times: number, apart: number, height: number, turn: number) => Array.from({ length: times }, (_, i) => act.hop(part, apart * 0.9, height, { turn: i % 2 ? turn : -turn, after: i * apart }));
  scene.spot("Call the trumpet mouse out", [M[0], FLOOR + 0.12, -DEEP + 0.15], 0.17, act.go(mouse, 3.4, { move: [0, 0, 0.42] }), act.burst(toot, 1.1), act.hop(mouse, 0.4, 0.05, { after: 1.4 }), act.hop(mouse, 0.4, 0.05, { after: 1.85 }));
  scene.spot("Throw a rose on the stage", ROSE, 0.14, act.go(rose, 3.6, { move: [0.4, STAGE - ROSE[1] + 0.06, -0.78], turn: 4.2 }), act.hop(rose, 1.35, 0.42), act.swing(singer, 1.4, { turn: 0.2, after: 1.3 }));
  scene.spot("Let the drummer go wild", [D[0], STAGE + 0.36, D[2]], 0.24, ...beat(drummer, 8, 0.24, 0.05, 0.4), act.swing(cymbals, 2.2, { turn: 0.22 }), act.burst(crash, 0.2), act.burst(crash, 0.95), act.burst(crash, 1.7));
  scene.spot("Pluck the double bass", [B[0], STAGE + 0.36, B[2]], 0.26, act.swing(bassist, 1.6, { turn: 0.16 }), act.burst(low));
  scene.spot("Start a solo on the piano", [P[0] - 0.1, STAGE + 0.36, P[2]], 0.34, act.burst(solo), act.burst(solo, 1.4), ...beat(pianist, 9, 0.28, 0.02, 0.12));
  scene.spot("Let the saxophone wail", [Z[0], STAGE + 0.28, Z[2]], 0.22, act.go(sax, 2.4, { turn: -0.42 }), act.burst(wail, 0.3), act.burst(wail, 1.2));
  scene.spot("Shake a cocktail", [R[0] - 0.05, FLOOR + 0.6, R[2] - 0.15], 0.3, ...beat(barman, 7, 0.2, 0.035, 0.14), act.burst(fizz, 1.5));
  scene.spot("Spin the dancers round", [G[0], G[1] + 0.3, G[2]], 0.3, act.spin(dancers, 3.4, 3), act.burst(glitter, 0.5));
  scene.spot("Switch the lights in the club", [0.32, STAGE - 0.06, 0.22], 0.2, act.lamps(1));
  scene.spot("Switch the sign over the door", SIGN, 0.42, act.lamps(0));
  scene.spot("Hail the taxi", [X[0], 0.2, X[2]], 0.36, act.go(taxi, 5.4, { move: [1.25, 0, 0] }), act.hop({ who: guest }, 0.6, 0.12), act.hop({ who: guest }, 0.6, 0.12, { after: 0.7 }));
  scene.spot("Let the cat sing along", [C[0], C[1] + 0.18, C[2]], 0.2, act.burst(meow), act.hop(cat, 0.6, 0.07, { turn: 0.3 }), act.hop(cat, 0.6, 0.07, { turn: -0.3, after: 0.8 }));
  scene.lamp([-0.1, FLOOR + 1.0, 0.5], { reach: 1.2, power: clamp(0.55, 0, 1), group: 1, halo: 0 });
  return scene;
}
