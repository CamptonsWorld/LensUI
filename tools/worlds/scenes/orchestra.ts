import { burstOf, comes, leaning, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, step, together, without, type Vec3 } from "../shapes";

/** Where the conductor stands. The players sit in half circles round this place. */
const HERE: Vec3 = [0, 0, 0.86];
const [FIRST, SECOND] = [1.22, 1.78];

const height = (x: number, z: number) => {
  const [r, a] = [flat(x - HERE[0], z - HERE[2]), Math.atan2(Math.abs(x - HERE[0]), HERE[2] - z)];
  return a > 1.28 || r < FIRST ? 0 : r < SECOND ? 0.17 : 0.36;
};
/** A seat in the half circles: `deg` to the left or right of the middle, `r` from the conductor. */
const seat = (deg: number, r: number): { at: Vec3; yaw: number } => {
  const a = (deg * Math.PI) / 180;
  const [x, z] = [HERE[0] + r * Math.sin(a), HERE[2] - r * Math.cos(a)];
  return { at: [x, r < FIRST ? 0 : r < SECOND ? 0.17 : 0.36, z], yaw: -a };
};

export function orchestra(): Scene {
  const scene = new Scene("orchestra", "Orchestra", { rock: "#C98A6B", grass: "#4FA860", wall: "#FFD3AE", roof: "#C22536", wood: "#D67A30", water: "#4BA3E8", light: "#FFCB52", pine: "#5B4AB8", cloth: "#F03A5B", bloom: "#FF9DC4", metal: "#9AA2C4", snow: "#FFFDF6" });
  scene.about = "A concert stage with a full orchestra, a singer in red and a row of listeners with roses.";
  scene.words = "music concert symphony classical opera hall theatre conductor violin cello piano harp trumpet tuba horn drum cymbals organ singer roses audience mouse";
  scene.view = { yaw: 0.16, pitch: 0.4, distance: 17, target: [0, 0.55, 0] };
  scene.headroom = 0.12;
  scene.light = "night";
  scene.lampColour = "#FFE3B0";
  scene.sky = skyLike("nature-stage-curtain", { stops: ["#17020A", "#4A0818", "#93182B", "#CF4438", "#FFB772"], loop: 40 });
  const kit = new Kit(scene, 1824);
  const [floor, gold, black, white, red, velvet, blue, violet, silver, cherry, varnish, wood, pink, green, lit, foot] = [kit.mat("floor", { surface: "wall", gain: 0.94, glow: 0.56, grain: 0.06 }), kit.mat("gold", { surface: "light", gain: 0.84, glow: 0.42 }), kit.mat("coat", { surface: "metal", gain: 0.44, glow: 0.52 }), kit.mat("white", { glow: 0.5 }), kit.mat("cloth", { glow: 0.5 }), kit.mat("roof", { glow: 0.4 }), kit.mat("water", { glow: 0.46 }), kit.mat("pine", { gain: 1.2, glow: 0.5 }), kit.mat("metal", { gain: 1.12, glow: 0.42 }), kit.mat("cherry", { surface: "wood", gain: 0.86, glow: 0.5 }), kit.mat("varnish", { surface: "wood", gain: 1.35, glow: 0.7 }), kit.mat("wood", { glow: 0.3 }), kit.mat("bloom", { glow: 0.5 }), kit.mat("leaf", { glow: 0.4 }), kit.mat("lit"), kit.mat("lit2")];
  const skins = [kit.mat("fair", { surface: "wall", gain: 1.02, glow: 0.66 }), kit.mat("tan", { surface: "rock", gain: 1.15, glow: 0.7 }), kit.mat("brown", { surface: "wood", gain: 0.92, glow: 0.62 })];
  const hairs = [kit.mat("black"), cherry, gold, kit.mat("grey", { surface: "metal", gain: 1.25, glow: 0.5 }), kit.mat("dark", { glow: 0.3 })];

  // ── the stage ──
  const outline = (x: number, z: number) => Math.min(Math.max(flat(x - HERE[0], z - HERE[2]) - 2.62, z - 1.46), Math.max(Math.abs(x) - 1.5, -1.92 - z, z));
  const LOW = -0.62;
  const edge = (x: number, z: number) => Math.max(...[-0.03, 0.03].flatMap((d) => [height(x + d, z), height(x, z + d)]));
  scene.add(shape((x, y, z) => Math.max(outline(x, z), y - height(x, z), LOW - y) * 0.8, [0, -0.1, -0.2], 3.4), (x, y, z, _nx, ny) => {
    const top = height(x, z);
    if (ny > 0.6 && y > top - 0.05) {
      if (outline(x, z) > -0.07) return { mat: gold, tone: 0.95 };
      const [r, a] = [flat(x - HERE[0], z - HERE[2]), Math.atan2(x - HERE[0], HERE[2] - z)];
      const plank = r < FIRST || Math.abs(a) > 1.28 ? fract((x + 9) / 0.2) < 0.07 : fract((a + 9) / 0.11) < 0.07;
      return { mat: floor, tone: plank ? 0.74 : 0.96 + 0.1 * noise(x * 9, 1, z * 1.6) };
    }
    if (y > 0.01) return edge(x, z) - y < 0.045 || Math.abs(y - 0.15) < 0.022 ? { mat: gold, tone: 1 } : { mat: velvet, tone: 0.95 };
    if (y > -0.07) return { mat: gold, tone: 1 };
    // Panels round the front.
    const u = Math.abs(fract((x + 9) / 0.62) - 0.5) * 0.62;
    const panel = Math.max(u - 0.24, Math.abs(y + 0.34) - 0.17);
    return panel < 0 && panel > -0.035 ? { mat: gold, tone: 0.85 } : { mat: velvet, tone: panel < 0 ? 0.95 : 0.7 };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - 1.95, 1.44 - z, z - 2.12, y + 0.4, LOW - y), [0, -0.5, 1.78], 2.05), (x, _y, z, _nx, ny) => (ny > 0.5 ? { mat: Math.abs(x) < 1.8 && z < 2.0 ? velvet : gold, tone: Math.abs(x) < 1.8 && z < 2.0 ? 0.78 : 0.9 } : { mat: cherry, tone: 0.8 }));

  // ── figures ──
  const [WIGS, TALL] = [5, 1.2];
  /** Somebody of the orchestra, on a chair or standing, with hair and a white shirt front. */
  const player = (i: number, o: { sits?: boolean; coat?: number; long?: boolean } = {}): Thing => {
    const up = o.sits ? -0.13 : 0;
    const t = new Thing().with(person(kit, { coat: o.coat ?? black, legs: black, skin: skins[i % 3], hat: "none", sits: o.sits }), [0, o.sits ? 0.15 : 0, 0]);
    const base = o.sits ? 0.15 : 0;
    t.add(melted(0.02, ellipsoid(0, 0.398 + up + base, -0.012, 0.064, 0.042, 0.06), o.long ? capsule([0, 0.37 + up + base, -0.045], [0, 0.27 + up + base, -0.06], 0.036) : sphere(0, 0.375 + up + base, -0.03, 0.045)), { mat: hairs[(i * 3 + 1) % WIGS], tone: 1.1 });
    if (o.coat === undefined) t.add(ellipsoid(0, 0.28 + up + base, 0.036, 0.022, 0.05, 0.02), { mat: white, tone: 1.1 }, { shadow: false });
    if (o.sits) t.add(box(0, 0.12, -0.02, 0.07, 0.016, 0.07, 0.006), wood).add(box(0, 0.22, -0.1, 0.065, 0.11, 0.013, 0.006), wood).add(together(pole([-0.055, 0, -0.08], [-0.055, 0.12, -0.08], 0.014), pole([0.055, 0, -0.08], [0.055, 0.12, -0.08], 0.014)), wood);
    return t;
  };
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  /** A note to hear with your eyes, as discs that rise together. */
  const note = (at: Vec3, mat: number, start = 0, way = 0.4) => NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [at[0] + (i - 1.5) * 0.046, at[1] + (2 - j) * 0.046, at[2]] as Vec3, faces: [way, 0.2, 0.3] as Vec3, r: 0.032, mat, start }] : [])));
  const tune = (from: [Vec3, number, number?, number?][], seconds = 3.2) => burstOf(scene, { speed: 0.02, gravity: -0.26, seconds }, from.flatMap(([at, mat, start, way]) => note(at, mat, start, way)));

  // ── strings: violins on the left, cellos on the right ──
  const [violins, bows] = [scene.part({ pivot: [-0.7, 0, 0.4], axis: [0, 0, 1], swing: 0.03, beats: 5 }), scene.part({ pivot: [-0.7, 0.3, 0.4], swing: 0.14, beats: 16, near: { reach: 0.46, at: [-0.66, 0.4, 0.42], wakes: true } })];
  const fiddle = (size: number): Thing => new Thing()
    .add(together(ellipsoid(0, 0, 0, 0.052 * size, 0.055 * size, 0.022 * size + 0.006), ellipsoid(0, 0.085 * size, 0, 0.042 * size, 0.045 * size, 0.022 * size + 0.006)), { mat: varnish, tone: 1.1 })
    .add(pole([0, 0.12 * size, 0.012], [0, 0.26 * size, 0.012], 0.013 + 0.004 * size, 0.012), { mat: hairs[4], tone: 1 });
  for (const [i, deg, r] of [[0, -76, 0.98], [1, -47, 0.92], [2, -20, 0.96]]) {
    const { at, yaw } = seat(deg, r);
    scene.put(player(i, { sits: true, long: i !== 1, coat: [red, undefined, blue][i] }), at, { yaw, size: TALL, part: violins });
    scene.put(new Thing().with(leaning(fiddle(1.35), [0, 0, 1], -1.2), [0.05, 0.31, 0.085]), at, { yaw, size: TALL, part: violins });
    scene.put(new Thing().add(pole([-0.1, 0.3, 0.15], [0.11, 0.42, 0.13], 0.012), { mat: white, tone: 1.1 }), at, { yaw, size: TALL, part: bows });
  }
  const cellos = scene.part({ pivot: [0.7, 0, 0.4], axis: [0, 0, 1], swing: 0.03, beats: 4, start: 0.5, near: { reach: 0.44, at: [0.66, 0.4, 0.42], turn: 0.11 } });
  for (const [i, deg, r] of [[3, 20, 0.96], [4, 47, 0.92], [5, 76, 0.98]]) {
    const { at, yaw } = seat(deg, r);
    scene.put(player(i, { sits: true, long: i === 4, coat: [undefined, violet, undefined][i - 3] }).with(leaning(fiddle(1.9), [1, 0, 0], -0.22), [0, 0.13, 0.19]).add(pole([-0.13, 0.17, 0.25], [0.12, 0.2, 0.25], 0.012), { mat: white, tone: 1.1 }), at, { yaw, size: TALL, part: cellos });
  }

  // ── the conductor ──
  scene.add(cylinder(HERE[0], 0.05, HERE[2] + 0.06, 0.2, 0.05, 0.01), (_x, _y, _z, _nx, ny) => ({ mat: ny > 0.5 ? velvet : gold, tone: 1 }));
  const MAESTRO: Vec3 = [HERE[0], 0.1, HERE[2] + 0.06];
  scene.put(new Thing()
    .add(together(capsule([-0.035, 0.02, 0], [-0.03, 0.15, 0], 0.028), capsule([0.035, 0.02, 0], [0.03, 0.15, 0], 0.028)), black)
    .add(melted(0.03, cone(0, 0.215, 0, 0.082, 0.045, 0.085), sphere(0, 0.29, 0, 0.045), capsule([-0.04, 0.18, -0.06], [-0.045, 0.08, -0.08], 0.022), capsule([0.04, 0.18, -0.06], [0.045, 0.08, -0.08], 0.022)), { mat: black, tone: 1.1 })
    .add(sphere(0, 0.37, 0.005, 0.058), skins[0])
    .add(melted(0.03, ellipsoid(0, 0.395, -0.02, 0.07, 0.05, 0.065), sphere(-0.05, 0.37, -0.03, 0.032), sphere(0.05, 0.37, -0.03, 0.032)), { mat: white, tone: 1.1 }), MAESTRO, { yaw: Math.PI, size: 1.3, looks: 0.8 });
  const lead = scene.part({ pivot: [MAESTRO[0], MAESTRO[1] + 0.32, MAESTRO[2]], axis: [0, 0, 1], swing: 0.12, beats: 10 });
  scene.put(new Thing()
    .add(together(capsule([-0.06, 0.28, 0], [-0.17, 0.36, 0.05], 0.023), capsule([0.06, 0.28, 0], [0.17, 0.36, 0.05], 0.023)), { mat: black, tone: 1.1 })
    .add(together(sphere(-0.18, 0.37, 0.055, 0.027), sphere(0.18, 0.37, 0.055, 0.027)), skins[0])
    .add(pole([-0.18, 0.37, 0.055], [-0.25, 0.55, 0.06], 0.012), { mat: white, tone: 1.15 }), MAESTRO, { yaw: Math.PI, size: 1.3, part: lead });
    scene.watches(lead, MAESTRO, Math.PI, 0.8);

  // ── the grand piano ──
  const PIANO: Vec3 = [-2.02, 0, 1.02];
  const front = (u: number) => 0.3 - 0.34 * step(0.22, 0.86, u);
  const wing = (u: number, v: number) => Math.max(-u, flat(Math.max(u - 0.72, 0), v + 0.1) - (u > 0.72 ? 0.2 : 9), -0.3 - v, v - front(u)) * 0.8;
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(wing(x, z), Math.abs(y - 0.35) - 0.07), [0.45, 0.35, 0], 0.6), (x, y, z, _nx, ny) => (ny > 0.6 && y > 0.4 && wing(x, z) < -0.045 && x > 0.13 ? { mat: gold, tone: fract((z + 9) / 0.05) < 0.3 ? 0.75 : 1 } : { mat: black, tone: 1 }))
    .add(box(-0.05, 0.32, 0, 0.06, 0.03, 0.29, 0.008), { mat: black, tone: 1 })
    .add(box(-0.045, 0.362, 0, 0.045, 0.014, 0.26, 0.004), (x, _y, z) => (x > -0.05 && fract((z + 9) / 0.09) < 0.4 ? { mat: hairs[0], tone: 1 } : { mat: white, tone: 1.15 }))
    .add(together(pole([0.05, 0, -0.22], [0.05, 0.3, -0.22], 0.024), pole([0.05, 0, 0.22], [0.05, 0.3, 0.22], 0.024), pole([0.78, 0, -0.18], [0.78, 0.3, -0.18], 0.024)), { mat: black, tone: 0.9 })
    // The lid, hinged at the back and propped open.
    .add(shape((x, y, z) => {
      const [dz, dy] = [z + 0.3, y - 0.43];
      const [along, off] = [dz * 0.72 + dy * 0.694, dy * 0.72 - dz * 0.694];
      return Math.max(wing(x, along - 0.3), Math.abs(off) - 0.024, 0.13 - x);
    }, [0.5, 0.62, -0.08], 0.6), (_x, y, z, _nx, ny) => ({ mat: ny < 0 || z > 0.4 * y ? cherry : black, tone: 1.05 }))
    .add(pole([0.42, 0.42, 0.12], [0.42, 0.75, 0.0], 0.012), { mat: gold, tone: 1 })
    .add(box(0.12, 0.5, 0, 0.012, 0.075, 0.14, 0.004), { mat: white, tone: 1.1 }), PIANO);
  const pianist = scene.part({ pivot: [PIANO[0] - 0.27, 0.1, PIANO[2]], axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.add(cylinder(PIANO[0] - 0.3, 0.09, PIANO[2], 0.085, 0.09, 0.01), (_x, y) => ({ mat: y > 0.13 ? velvet : cherry, tone: 1 }));
  scene.put(new Thing().with(person(kit, { coat: black, legs: black, skin: skins[1], hat: "none", sits: true }), [0, 0.18, 0]).add(ellipsoid(0, 0.18 + 0.268, -0.012, 0.064, 0.042, 0.06), { mat: hairs[4], tone: 1.1 }).add(together(capsule([-0.06, 0.32, 0.01], [-0.1, 0.35, 0.2], 0.021), capsule([0.06, 0.32, 0.01], [0.1, 0.35, 0.2], 0.021)), { mat: black, tone: 1.1 }), [PIANO[0] - 0.3, 0, PIANO[2]], { yaw: Math.PI / 2, size: 1.05, part: pianist });

  // ── a golden harp ──
  const HARP = seat(-56, 1.5);
  const harpist = scene.part({ pivot: HARP.at, axis: [0, 0, 1], swing: 0.03, beats: 4, near: { reach: 0.38, at: [HARP.at[0], HARP.at[1] + 0.48, HARP.at[2]], turn: 0.09 } });
  scene.put(new Thing()
    .add(melted(0.02, pole([-0.27, 0.03, 0], [-0.27, 0.84, 0], 0.034), sphere(-0.27, 0.88, 0, 0.055), pole([-0.27, 0.86, 0], [-0.12, 0.78, 0], 0.036), pole([-0.12, 0.78, 0], [0.04, 0.72, 0], 0.034), pole([0.04, 0.72, 0], [0.2, 0.76, 0], 0.036), pole([0.2, 0.76, 0], [-0.17, 0.06, 0], 0.044, 0.05)), { mat: gold, tone: 1.1 })
    .add(box(-0.21, 0.025, 0, 0.13, 0.025, 0.08, 0.01), { mat: gold, tone: 0.9 }), HARP.at, { yaw: 0.25 });
  for (let k = 0; k < 7; k += 1) for (let j = 0; j < 20; j += 1) {
    const [x, u] = [-0.22 + k * 0.055, j / 19];
    const low = 0.1 + (x + 0.17) * 1.9;
    scene.disc({ at: [HARP.at[0] + x * Math.cos(0.25), HARP.at[1] + low + (0.74 - low) * u, HARP.at[2] - x * Math.sin(0.25)], faces: [0.2, 0, 1], r: 0.0105, mat: white, light: [1, 0.8, 0.4, 0] });
  }
  scene.put(player(1, { sits: true, long: true, coat: pink }).add(together(capsule([-0.06, 0.29, 0.01], [-0.16, 0.36, 0.06], 0.02), capsule([0.06, 0.29, 0.01], [-0.04, 0.42, 0.12], 0.02)), pink), [HARP.at[0] + 0.24, HARP.at[1], HARP.at[2] - 0.06], { yaw: -0.5, part: harpist });

  // ── brass ──
  const trumpets = scene.part({ pivot: [0, 0.4, -0.6], axis: [1, 0, 0], near: { reach: 0.46, at: [0, 0.62, -0.6], turn: -0.2, move: [0, 0.05, 0] } });
  for (const [i, deg] of [[2, -22], [0, -5], [4, 12]]) {
    const { at, yaw } = seat(deg, 1.5);
    scene.put(player(i, { coat: i === 0 ? blue : undefined })
      .add(together(pole([0, 0.36, 0.06], [0, 0.375, 0.24], 0.018), cone(0, 0, 0, 0.001, 0.001, 0.001), ellipsoid(0, 0.345, 0.14, 0.03, 0.034, 0.05)), { mat: gold, tone: 1.1 })
      .with(leaning(new Thing().add(cone(0, 0, 0, 0.02, 0.07, 0.05), { mat: gold, tone: 1.15 }), [1, 0, 0], 1.5), [0, 0.378, 0.27])
      .add(together(capsule([-0.06, 0.28, 0.01], [-0.02, 0.34, 0.12], 0.021), capsule([0.06, 0.28, 0.01], [0.02, 0.34, 0.12], 0.021)), i === 0 ? blue : black), at, { yaw, size: TALL, part: trumpets });
  }
  const TUBA = seat(33, 1.5);
  scene.put(player(5, { sits: true }), TUBA.at, { yaw: TUBA.yaw, size: TALL });
  const bell: Vec3 = [TUBA.at[0] - 0.02, TUBA.at[1] + 0.62, TUBA.at[2] + 0.16];
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.27, 0.16, 0.1, 0.12, 0.07), pole([0.03, 0.3, 0.16], [-0.02, 0.52, 0.16], 0.055, 0.075)), { mat: gold, tone: 1 })
    .add(without(cone(-0.02, 0.58, 0.16, 0.07, 0.17, 0.09), cone(-0.02, 0.61, 0.16, 0.045, 0.145, 0.09)), (_x, _y, _z, _nx, ny) => ({ mat: gold, tone: ny > 0.4 ? 0.6 : 1.15 })), TUBA.at, { yaw: 0 });
  const mouse = scene.part({ pivot: [bell[0], bell[1] - 0.04, bell[2]], shown: [0, 0.13, 0], near: { reach: 0.24, at: [bell[0], bell[1] + 0.06, bell[2]], move: [0, 0.08, 0], stays: 1 } });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, -0.02, 0, 0.055, 0.07, 0.05), sphere(0, 0.065, 0.01, 0.05), sphere(0, 0.055, 0.055, 0.024)), { mat: silver, tone: 1.2 })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.05, 0.12, 0, 0.04, 0.04, 0.016))), (_x, _y, _z, _nx, _ny, nz) => ({ mat: nz > 0.5 ? pink : silver, tone: 1.1 }))
    .add(sphere(0, 0.06, 0.082, 0.013), pink, { shadow: false }), bell, { part: mouse });
  for (const s of [-1, 1]) scene.disc({ at: [bell[0] + s * 0.022, bell[1] + 0.08, bell[2] + 0.062], faces: [0, 0.2, 1], r: 0.012, mat: hairs[0], part: mouse });
  const HORN = seat(54, 1.5);
  scene.put(player(3, { sits: true }), HORN.at, { yaw: HORN.yaw, size: TALL });
  scene.put(new Thing().with(leaning(new Thing().add(ring(0, 0, 0, 0.08, 0.022), { mat: gold, tone: 1.1 }).add(cone(0.06, -0.06, 0, 0.09, 0.02, 0.05), { mat: gold, tone: 1.1 }), [1, 0, 0], 1.2), [0.05, 0.25, 0.14]), HORN.at, { yaw: HORN.yaw, size: TALL });

  // ── drums and cymbals at the top ──
  const rolls = scene.part({ pivot: [-0.86, 0.86, -0.8], axis: [1, 0, 0], swing: 0.3, beats: 20, near: { reach: 0.42, at: [-0.9, 0.7, -0.82], wakes: true } });
  for (const [i, deg] of [[0, -40], [1, -29], [2, -18]]) {
    const { at } = seat(deg, 1.98);
    scene.add(shape((x, y, z) => Math.max(flat(flat(x - at[0], z - at[2]), Math.min(y - at[1] - 0.26, 0) * 1.05) - 0.165 - 0.012 * i, y - at[1] - 0.3) * 0.9, [at[0], at[1] + 0.2, at[2]], 0.25), (_x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: white, tone: 1.05 } : y > at[1] + 0.255 ? { mat: silver, tone: 1.1 } : { mat: skins[1], tone: 1.1 }));
    scene.add(together(...[0, 1, 2].map((k) => pole([at[0] + Math.cos(k * 2.09 + 0.5) * 0.14, at[1], at[2] + Math.sin(k * 2.09 + 0.5) * 0.14], [at[0] + Math.cos(k * 2.09 + 0.5) * 0.1, at[1] + 0.14, at[2] + Math.sin(k * 2.09 + 0.5) * 0.1], 0.013))), { mat: silver, tone: 0.9 });
  }
  const DRUMMER = seat(-29, 2.24);
  scene.put(player(4), [DRUMMER.at[0], 0.42, DRUMMER.at[2]], { yaw: DRUMMER.yaw, size: 1.05 });
  scene.put(new Thing()
    .add(together(capsule([-0.06, 0.28, 0.02], [-0.12, 0.33, 0.1], 0.021), capsule([0.06, 0.28, 0.02], [0.12, 0.33, 0.1], 0.021)), black)
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.12, 0.33, 0.1], [s * 0.15, 0.4, 0.24], 0.011), sphere(s * 0.15, 0.4, 0.25, 0.026)])), { mat: white, tone: 1.1 }), [DRUMMER.at[0], 0.42, DRUMMER.at[2]], { yaw: DRUMMER.yaw, size: 1.05, part: rolls });
  const BIG = seat(14, 2.0);
  scene.put(new Thing().with(leaning(new Thing().add(cylinder(0, 0, 0, 0.25, 0.1, 0.012), (x, y, z, _nx, ny) => (Math.abs(ny) > 0.5 && flat(x, z) < 0.215 ? { mat: white, tone: 1.05 } : { mat: Math.abs(y) > 0.06 ? gold : red, tone: 1 })), [1, 0, 0], Math.PI / 2), [0, 0.28, 0]), BIG.at, { yaw: BIG.yaw });
  const CLASH = seat(36, 1.98);
  scene.put(player(1), CLASH.at, { yaw: CLASH.yaw, size: TALL });
  const plates = [-1, 1].map((s) => {
    const across: Vec3 = [Math.cos(CLASH.yaw), 0, -Math.sin(CLASH.yaw)];
    const part = scene.part({ pivot: CLASH.at, near: { reach: 0.26, at: [CLASH.at[0], CLASH.at[1] + 0.3, CLASH.at[2]], move: across.map((v) => -s * v * 0.1) as Vec3 } });
    scene.put(new Thing()
      .add(capsule([s * 0.06, 0.28, 0.01], [s * 0.13, 0.31, 0.12], 0.021), black)
      .with(leaning(new Thing().add(cylinder(0, 0, 0, 0.125, 0.018, 0.008), (x, _y, z) => ({ mat: gold, tone: fract(flat(x, z) / 0.045) < 0.3 ? 0.88 : 1.12 })), [0, 0, 1], s * 1.35), [s * 0.16, 0.31, 0.15]), CLASH.at, { yaw: CLASH.yaw, size: TALL, part });
    return { part, move: across.map((v) => -s * v * 0.14) as Vec3 };
  });
  const crash = scene.burst({ at: [CLASH.at[0] - 0.14 * Math.sin(-CLASH.yaw), CLASH.at[1] + 0.36, CLASH.at[2] + 0.14], count: 90, mat: [gold, white], r: 0.034, speed: 1.5, gravity: 0.3, seconds: 1.2, spread: 1, wide: 0.04 });

  // ── the organ ──
  const [ORGAN, SILL] = [-1.66, 0.9];
  scene.add(box(0, 0.36 + 0.27, ORGAN, 1.34, 0.27, 0.17, 0.01), (x, y, _z, _nx, ny, nz) => {
    if (ny > 0.5 || y > SILL - 0.05) return { mat: gold, tone: 1 };
    const u = Math.abs(fract((x + 1.34) / 0.446) - 0.5) * 0.446;
    const panel = Math.max(u - 0.17, Math.abs(y - 0.63) - 0.17);
    return nz > 0.5 && panel < 0 && panel > -0.035 ? { mat: gold, tone: 0.9 } : { mat: cherry, tone: panel < 0 ? 1.05 : 0.85 };
  });
  const STEP = 0.107;
  const tall = (k: number) => 0.56 + 0.46 * (0.5 + 0.5 * Math.cos((k / 12) * Math.PI * 4)) + (k === 0 ? 0.1 : 0);
  const pipeAt = (x: number) => clamp(Math.round(x / STEP), -12, 12);
  scene.add(shape((x, y, z) => {
    let d = 9;
    for (const k of [pipeAt(x) - 1, pipeAt(x), pipeAt(x) + 1]) if (Math.abs(k) <= 12) {
      const thin = clamp((SILL + 0.16 - y) / 0.16, 0, 1) * 0.026;
      d = Math.min(d, Math.max(flat(x - k * STEP, z - ORGAN - 0.02) - 0.049 + thin, y - SILL - tall(k), SILL - 0.01 - y));
    }
    return d * 0.85;
  }, [0, SILL + 0.55, ORGAN + 0.02], 1.55), (x, y, _z, _nx, ny, nz) => {
    const k = pipeAt(x);
    if (nz > 0.3 && Math.abs(y - SILL - 0.2 - 0.05 * (Math.abs(k) % 2)) < 0.03 && Math.abs(x - k * STEP) < 0.026) return { mat: hairs[0], tone: 1 };
    return { mat: k % 2 ? silver : gold, tone: ny > 0.6 ? 0.6 : 1.1 };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - 1.38, Math.abs(z - ORGAN + 0.07) - 0.04, SILL - y, y - SILL - 0.3 - 0.75 * (tall(clamp(x / STEP, -12, 12)) - 0.3)) * 0.8, [0, SILL + 0.4, ORGAN - 0.07], 1.5), { mat: cherry, tone: 0.8 });
  const pipes = burstOf(scene, { speed: 0.5, gravity: -0.1, seconds: 2.8 }, Array.from({ length: 125 }, (_, i) => {
    const k = (i % 25) - 12;
    return { at: [k * STEP, SILL + tall(k) + 0.03, ORGAN + 0.02] as Vec3, faces: [0.12 * Math.sin(i * 2.4), 1, 0.15] as Vec3, r: 0.03, mat: [gold, white, pink][i % 3], start: Math.abs(k) / 12 };
  }));

  // ── a singer ──
  const STAR: Vec3 = [1.86, 0, 1.02];
  scene.add(cylinder(STAR[0], 0.02, STAR[2], 0.34, 0.02, 0.008), (x, _y, z) => ({ mat: flat(x - STAR[0], z - STAR[2]) > 0.29 ? gold : violet, tone: 0.95 }));
  const singer = scene.part({ pivot: [STAR[0], 0.04, STAR[2]], axis: [0, 0, 1], swing: 0.03, beats: 4 });
  scene.put(new Thing()
    .add(melted(0.04, cone(0, 0.15, 0, 0.2, 0.05, 0.14), ellipsoid(0, 0.33, 0, 0.062, 0.075, 0.05)), (x, y, z) => ({ mat: red, tone: y < 0.25 && Math.cos(Math.atan2(z, x) * 9) > 0.3 ? 0.82 : 1.1 }))
    .add(together(sphere(0, 0.4, 0, 0.045), sphere(0, 0.485, 0.008, 0.064), capsule([-0.06, 0.375, 0], [-0.2, 0.42, 0.06], 0.021), capsule([0.06, 0.375, 0], [0.2, 0.42, 0.06], 0.021)), skins[2])
    .add(melted(0.03, ellipsoid(0, 0.515, -0.02, 0.075, 0.052, 0.068), sphere(0, 0.58, -0.03, 0.045)), { mat: hairs[0], tone: 1.3 })
    .add(sphere(0, 0.465, 0.066, 0.015), velvet, { shadow: false })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.066, 0.45, 0.01, 0.014))), gold, { shadow: false }), [STAR[0], 0.04, STAR[2]], { yaw: -0.3, size: 1.25, part: singer, looks: 0.9 });

  // ── the front row ──
  const cheer = scene.part({ pivot: [0, -0.2, 1.8], near: { reach: 0.8, at: [0, 0, 1.8], move: [0, 0.06, 0] } });
  const faces: [number, number, number, boolean][] = [[blue, 2, 0, true], [green, 0, 1, false], [pink, 1, 2, true], [violet, 2, 3, false], [gold, 0, 4, true], [black, 1, 3, false], [red, 2, 0, true]];
  faces.forEach(([coat, skin, hair, long], i) => {
    const x = (i - 3) * 0.47;
    scene.add(together(box(x, -0.25, 1.92, 0.15, 0.16, 0.035, 0.02), box(x, -0.3, 1.8, 0.14, 0.035, 0.12, 0.012), ...[-1, 1].map((s) => box(x + s * 0.165, -0.25, 1.83, 0.022, 0.09, 0.12, 0.01))), (px, y, _z, _nx, ny) => ({ mat: y > -0.115 || (Math.abs(px - x) > 0.142 && ny > 0.5) ? gold : velvet, tone: 1 }));
    scene.put(new Thing()
      .with(person(kit, { coat, legs: black, skin: skins[skin], hat: "none", sits: true }), [0, 0, 0])
      .add(melted(0.02, ellipsoid(0, 0.268, -0.014, 0.068, 0.046, 0.064), long ? capsule([0, 0.24, -0.05], [0, 0.13, -0.065], 0.04) : sphere(0, 0.245, -0.03, 0.05)), { mat: hairs[hair], tone: 1.1 })
      .add(together(capsule([-0.06, 0.14, 0.02], [-0.03, 0.2, 0.12], 0.02), capsule([0.06, 0.14, 0.02], [0.03, 0.2, 0.12], 0.02)), coat), [x, -0.27, 1.78], { yaw: Math.PI, size: 1.12, part: cheer });
  });
  const roses = scene.burst({ at: [0, 0.0, 1.62], count: 130, mat: [red, red, pink, green, white], r: 0.042, speed: 2.1, gravity: 2.1, seconds: 2.6, spread: 0.75, wide: 1.1, way: [0, 1, -0.42] });
  for (let i = 0; i < 34; i += 1) {
    const [x, z] = [kit.between(-1.35, 1.35), kit.between(1.1, 1.36)];
    scene.disc({ at: [x, 0.02, z], faces: [0, 1, 0.3], r: 0.028, mat: i % 4 ? red : pink });
    if (i % 3 === 0) scene.disc({ at: [x + 0.04, 0.014, z + 0.02], faces: [0, 1, 0.3], r: 0.022, mat: green });
  }

  // ── the lights ──
  kit.mat("beam 0", { surface: "light", gain: 0.8, glow: 1, group: 0, soft: true });
  for (let i = 0; i < 9; i += 1) {
    const x = (i - 4) * 0.42;
    scene.add(shape((px, y, z) => Math.max(flat(flat(px - x, y), z - 1.4) - 0.055, 1.385 - z, -y) * 0.9, [x, 0.02, 1.4], 0.08), { mat: gold, tone: 0.9 });
    scene.disc({ at: [x, 0.028, 1.375], faces: [0, 0.6, -1], r: 0.036, mat: foot });
    scene.disc({ at: [x, 0.062, 1.4], faces: [0, 1, 0.4], r: 0.03, mat: foot });
  }
  for (const x of [-1.3, 0.15, 1.35]) scene.lamp([x, 0.16, 1.2], { reach: 1.3, power: 0.95, group: 1, halo: 0 });
  for (const s of [-1, 1]) {
    const [stand, head]: [Vec3, Vec3] = [[s * 2.3, 0, 0.36], [s * 2.3, 1.95, 0.36]];
    scene.add(together(pole(stand, head, 0.026), ...[0, 2.1, 4.2].map((a) => pole([stand[0], 0.2, stand[2]], [stand[0] + 0.16 * Math.cos(a), 0, stand[2] + 0.16 * Math.sin(a)], 0.02))), { mat: silver, tone: 0.95 });
    // Down and across, to the other side of the stage.
    const [turn, tip] = [-s * 0.95, 0.72];
    const spotlight = leaning(new Thing().add(cylinder(0, 0, 0, 0.13, 0.15, 0.02), (_x, y, _z, _nx, ny) => (ny > 0.6 && y > 0.1 ? { mat: lit, tone: 1 } : { mat: black, tone: 1.2 })), [1, 0, 0], Math.PI / 2 + tip);
    scene.put(new Thing().with(spotlight, [0, 0, 0], turn), head);
    scene.put(new Thing().with(leaning(kit.beam(2.3, 0.12, 0.5, { count: 60, r: 0.011 }), [1, 0, 0], tip), [0, 0, 0], turn), [head[0] - s * 0.1, head[1] - 0.1, head[2] + 0.08]);
    scene.lamp([s * 1.6, 1.5, 0.9], { reach: 2.7, power: 1.25, group: 0, halo: 0 });
  }
  scene.lamp([0, 1.1, -1.0], { reach: 1.9, power: 0.85, group: 0, halo: 0 });

  // ── a tune that flies to whoever points, its clef first ──
  const TUNE: Vec3 = [0.75, 2.3, 1.3];
  const curl: [number, number][] = [[0.02, -0.06], [0.1, -0.03], [0.12, -0.14], [0.01, -0.21], [-0.12, -0.13], [-0.12, 0.01], [0, 0.15], [0.09, 0.29], [0.05, 0.43], [-0.02, 0.4], [-0.045, 0.24], [0.035, -0.3], [0.02, -0.41], [-0.06, -0.42], [-0.085, -0.34]];
  const clef = new Thing().add(together(...curl.slice(1).map(([x, y], i) => capsule([...curl[i], 0], [x, y, 0], 0.025))), { mat: gold, tone: 1.3 });
  const { who: melody } = comes(scene, clef, TUNE, { yaw: 0.16, size: 1.05, rocks: 0.1, bobs: 0.05, beats: 6, turns: false, from: [-1.9, 0.9, 1.3], to: [2.2, 2.75, 1.35], speed: 2.3, strolls: 7 });
  const quaver = (mat: number, two: boolean): Thing => {
    const t = new Thing().add(together(ellipsoid(0, 0, 0, 0.064, 0.05, 0.034), pole([0.052, 0.01, 0], [0.052, 0.27, 0], 0.018)), { mat, tone: 1.2 });
    if (!two) return t.add(pole([0.052, 0.262, 0], [0.15, 0.15, 0], 0.027, 0.014), { mat, tone: 1.2 });
    return t.add(together(ellipsoid(0.2, 0.03, 0, 0.064, 0.05, 0.034), pole([0.252, 0.04, 0], [0.252, 0.3, 0], 0.018), pole([0.052, 0.26, 0], [0.252, 0.29, 0], 0.032)), { mat, tone: 1.2 });
  };
  const notes = ([[pink, false], [white, true], [green, false], [blue, true], [red, false]] as [number, boolean][]).map(([mat, two], k) => {
    const gap = 0.36 + k * 0.37;
    const at: Vec3 = [TUNE[0] - gap, TUNE[1] - 0.08, TUNE[2]];
    const who = scene.follower({ home: at, after: { who: melody, gap } });
    scene.put(quaver(mat, two), at, { yaw: 0.16, size: 1.05, part: scene.part({ pivot: at, axis: [0, 0, 1], swing: 0.16, move: [0, 0.1, 0], beats: 7, start: -k * 0.9, with: { who } }) });
    return who;
  });

  // ── what is heard ──
  const keys = tune([[[PIANO[0] + 0.32, 0.95, PIANO[2] + 0.1], white, 0, 0.6], [[PIANO[0] + 0.62, 0.82, PIANO[2] + 0.14], gold, 0.9, 0.9]]);
  const strings = tune([[[-0.96, 0.8, 0.62], blue, 0, -0.5], [[-0.42, 0.86, 0.3], pink, 0.9, 0.4]]);
  const plucks = tune([[[HARP.at[0] - 0.12, HARP.at[1] + 1.06, HARP.at[2]], gold, 0, -0.5], [[HARP.at[0] + 0.2, HARP.at[1] + 1.0, HARP.at[2]], pink, 0.8, 0.5]]);
  const fanfare = tune([[[-0.3, 0.86, -0.42], gold, 0, -0.6], [[0.08, 0.9, -0.42], white, 0.5, 0], [[0.42, 0.86, -0.38], gold, 1, 0.7]], 2.8);
  const aria = tune([[[STAR[0] - 0.12, 0.94, STAR[2]], pink, 0, -0.6], [[STAR[0] + 0.2, 0.86, STAR[2]], white, 0.8, 0.6]], 3.6);

  // ── what a person can touch ──
  const bowing = (after = 0) => [act.swing(bows, 2.6, { move: [0.1, 0.07, 0], after }), act.swing(violins, 2.6, { turn: 0.09, after })];
  const clash = (after: number) => plates.map(({ part, move }) => act.bow(part, 0.7, move, after));
  scene.spot("Wake the mouse in the tuba", [bell[0], bell[1] + 0.06, bell[2]], 0.18, act.go(mouse, 2.6, { move: [0, 0.13, 0] }), act.hop(mouse, 0.4, 0.05, { after: 1.1 }));
  scene.spot("Crash the cymbals", [CLASH.at[0], CLASH.at[1] + 0.3, CLASH.at[2]], 0.21, ...clash(0), act.burst(crash, 0.33), ...clash(0.9), act.burst(crash, 1.23));
  scene.spot("Raise the conductor's baton", [MAESTRO[0], MAESTRO[1] + 0.3, MAESTRO[2]], 0.24, act.swing(lead, 5.5, { turn: 0.55 }), ...bowing(0.4), act.swing(cellos, 3.4, { turn: 0.1, after: 0.6 }), act.swing(trumpets, 2.4, { turn: -0.12, after: 1.6 }), act.swing(rolls, 3, { turn: 0.32, after: 1.8 }), act.swing(harpist, 3, { turn: 0.07, after: 1 }), act.swing(pianist, 3.4, { turn: 0.12, after: 0.5 }), act.burst(strings, 0.5), act.burst(keys, 1), act.burst(plucks, 1.5), act.burst(fanfare, 2.1), ...clash(3), act.burst(crash, 3.33), act.burst(pipes, 3.3));
  scene.spot("Bow the violins", [-0.66, 0.3, 0.42], 0.34, ...bowing(), act.burst(strings, 0.2));
  scene.spot("Sway the cello players", [0.66, 0.3, 0.42], 0.34, act.swing(cellos, 3, { turn: 0.16 }));
  scene.spot("Pluck the golden harp", [HARP.at[0] - 0.05, HARP.at[1] + 0.48, HARP.at[2]], 0.34, act.swing(harpist, 2, { turn: 0.1 }), act.burst(plucks, 0.1), act.burst(plucks, 1.6));
  scene.spot("Blow the trumpets", [0.0, 0.52, -0.6], 0.34, act.go(trumpets, 2, { turn: -0.2 }), act.burst(fanfare, 0.35));
  scene.spot("Beat the kettledrums", [-0.9, 0.62, -0.82], 0.36, act.swing(rolls, 2.4, { turn: 0.5 }), act.swing(rolls, 1.8, { turn: 0.45, after: 0.3 }));
  scene.spot("Play the grand piano", [PIANO[0] + 0.3, 0.42, PIANO[2]], 0.46, act.swing(pianist, 2.8, { turn: 0.18 }), act.burst(keys, 0.15), act.burst(keys, 1.7));
  scene.spot("Let the singer hold a note", [STAR[0], 0.42, STAR[2]], 0.36, act.go(singer, 3.2, { move: [0, 0.1, 0], turn: 0.12 }), act.burst(aria, 0.3), act.burst(aria, 1.6));
  scene.spot("Let the listeners throw roses", [0, -0.05, 1.8], 0.7, act.hop(cheer, 0.5, 0.12), act.hop(cheer, 0.5, 0.12, { after: 0.55 }), act.hop(cheer, 0.5, 0.1, { after: 1.1 }), act.burst(roses, 0.2), act.burst(roses, 0.9));
  scene.spot("Twirl the notes in the air", { who: melody, at: TUNE }, 0.24, act.spin({ who: melody, through: TUNE, along: [0, 1, 0] }, 1.6, 2), ...notes.map((who, k) => act.hop({ who }, 0.7, 0.24, { after: 0.12 + k * 0.13 })));
  scene.spot("Sound the organ pipes", [0, 1.35, ORGAN], 0.8, act.burst(pipes), act.burst(pipes, 1.1));
  return scene;
}
