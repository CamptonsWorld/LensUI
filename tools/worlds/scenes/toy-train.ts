import { burstOf, leaning, onRails, person, ringOf } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

/** How far the middle of the track is from the middle of the room. */
const R = 1.24;

export function toyTrain(): Scene {
  const scene = new Scene("toy-train", "Toy train", { rock: "#7E8FD0", grass: "#6FCB8E", wall: "#FFE8C6", roof: "#F28A45", wood: "#C48A58", water: "#4C9FE8", light: "#FFDD7A", pine: "#2E8C88", cloth: "#E84F5E", bloom: "#FFA3C4", metal: "#8E9BB8", snow: "#FFFFFF" });
  scene.about = "What the toys do at night: a wooden train comes round to your pointer while the tin soldiers keep watch.";
  scene.words = "toys toy playroom nursery child children bedroom railway locomotive teddy bear soldiers rocking horse blocks moon lamp jack in the box night";
  scene.view = { yaw: 0.3, pitch: 0.34, distance: 17, target: [0, 0.72, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFDCA0";
  scene.sky = skyLike("nature-blue-hour-wall", { stops: ["#16224E", "#2C4384", "#6C90CE", "#D9E8FF"] });
  const kit = new Kit(scene, 1207);
  const [white, black, red, blue, green, gold, pink, orange, wood, dark, lilac, metal] = [kit.mat("white", { glow: 0.3 }), kit.mat("black"), kit.mat("cloth", { glow: 0.3 }), kit.mat("blue", { surface: "water", gain: 1, glow: 0.3 }), kit.mat("green", { surface: "grass", gain: 1, glow: 0.3 }), kit.mat("brass", { glow: 0.35 }), kit.mat("bloom", { glow: 0.3 }), kit.mat("roof", { glow: 0.3 }), kit.mat("wood", { gain: 1.2, glow: 0.2 }), kit.mat("dark"), kit.mat("lilac", { surface: "rock", gain: 1.05, glow: 0.25 }), kit.mat("metal", { glow: 0.2 })];
  const beech = kit.mat("beech", { surface: "wall", gain: 0.95, glow: 0.3 });
  const plush = kit.mat("plush", { surface: "wood", gain: 1.35, glow: 0.35, grain: 0.12 });

  // ── floorboards and a round rug full of stars ──
  kit.slab({ w: 2.56, d: 1.8, deep: 0.28, paint: (x, z) => {
    const r = flat(x, z);
    if (r < 1.02) {
      if (r > 0.93) return { mat: gold, tone: 1 };
      const [u, v] = [fract(x / 0.34 + 0.5 * Math.floor(z / 0.29)) - 0.5, fract(z / 0.29) - 0.5];
      return Math.abs(u) + Math.abs(v) < 0.2 ? { mat: gold, tone: 1.1 } : { mat: blue, tone: 0.72 };
    }
    const board = Math.floor((z + 9) / 0.3);
    return { mat: wood, tone: fract((z + 9) / 0.3) < 0.07 || fract((x + 9 + board * 0.7) / 1.5) < 0.014 ? 0.5 : 0.76 + 0.16 * fract(board * 0.37) };
  }, side: () => ({ mat: wood, tone: 0.55 }) });

  // ── the track: beech, in twelve pieces ──
  scene.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - R) - 0.15, Math.abs(y - 0.025) - 0.028), [0, 0.03, 0], R + 0.16), (x, _y, z, _nx, ny) => {
    const off = Math.abs(Math.abs(flat(x, z) - R) - 0.075);
    const joint = fract(((Math.atan2(z, x) / Math.PI + 1) * 6) % 1) < 0.045;
    return { mat: beech, tone: ny > 0.5 && (off < 0.024 || joint) ? 0.55 : 1 };
  });

  // ── the train: it stays on its track, and comes round to the pointer ──
  const train = onRails(scene, ringOf([0, 0.05, 0], R, 0, 16), { speed: 2.1, ring: true, laps: 1, starts: 0.12 * R }, [0.57, 1.07, 1.57]);
  const cars = train.map(({ who, at }) => scene.part({ pivot: at, with: { who } }));
  const [cab, boiler, sky, pumpkin, violet] = (["cloth", "grass", "water", "roof", "bloom"] as const).map((surface) => kit.mat(`painted ${surface}`, { surface, gain: surface === "bloom" ? 0.62 : 0.74, glow: 0.34 }));
  const wheels = (t: Thing, long: number, mat: number) => t.add(together(...[-1, 1].flatMap((s) => [-1, 1].map((e) => tipped(cylinder(s * 0.075, 0.05, e * long, 0.052, 0.018, 0.008), [s * 0.075, 0.05, e * long], [0, 0, 1], Math.PI / 2)))), mat);
  const coupled = (t: Thing, i: number) => scene.put(t, train[i].at, { yaw: train[i].yaw, part: cars[i], size: 1.38 });
  const engine = wheels(new Thing(), 0.11, cab)
    .add(together(box(0, 0.09, 0, 0.085, 0.025, 0.2, 0.01), box(0, 0.105, 0.21, 0.09, 0.03, 0.012, 0.006)), black)
    .add(tipped(cylinder(0, 0.18, 0.07, 0.078, 0.13, 0.02), [0, 0.18, 0.07], [1, 0, 0], Math.PI / 2), (_x, _y, z) => ({ mat: fract((z + 9) / 0.09) < 0.24 ? gold : boiler, tone: 1.05 }))
    .add(together(cone(0, 0.3, 0.14, 0.03, 0.046, 0.05), sphere(0, 0.262, 0.02, 0.034), sphere(0, 0.18, 0.205, 0.026)), gold)
    .add(without(box(0, 0.24, -0.12, 0.09, 0.14, 0.075, 0.012), box(0, 0.29, -0.12, 0.12, 0.055, 0.042), box(0, 0.29, -0.12, 0.05, 0.055, 0.12)), cab)
    .add(box(0, 0.385, -0.12, 0.11, 0.018, 0.095, 0.01), { mat: black, tone: 1.2 });
  coupled(engine, 0);
  const wagon = (mat: number, i: number, load: (t: Thing) => Thing) => coupled(load(wheels(new Thing(), 0.09, gold).add(without(box(0, 0.14, 0, 0.09, 0.07, 0.155, 0.012), box(0, 0.19, 0, 0.068, 0.06, 0.13)), mat).add(capsule([0, 0.08, 0.14], [0, 0.08, 0.23], 0.018), black)), i);
  wagon(sky, 1, (t) => [[-0.02, -0.07, red], [0.015, 0.06, gold]].reduce((s, [x, z, m]) => s.add(box(x, 0.21, z, 0.05, 0.05, 0.05, 0.008), (px, py, pz) => ({ mat: [Math.abs(px - x), Math.abs(py - 0.21), Math.abs(pz - z)].filter((v) => v > 0.034).length > 1 ? m : white, tone: 1 })), t));
  wagon(pumpkin, 2, (t) => t.add(melted(0.015, capsule([0, 0.18, 0.02], [0, 0.42, 0.06], 0.032), ellipsoid(0, 0.44, 0.09, 0.03, 0.03, 0.055), ellipsoid(0, 0.17, -0.02, 0.05, 0.05, 0.08)), (x, y, z) => ({ mat: noise(x * 26, y * 26, z * 26) > 0.12 ? orange : gold, tone: 1.1 })).add(together(pole([-0.014, 0.46, 0.06], [-0.018, 0.51, 0.055], 0.01), pole([0.014, 0.46, 0.06], [0.018, 0.51, 0.055], 0.01)), dark).add(ellipsoid(0, 0.2, -0.085, 0.045, 0.045, 0.045), metal));
  wagon(violet, 3, (t) => t.add(melted(0.015, ellipsoid(0, 0.22, 0, 0.055, 0.06, 0.05), sphere(0, 0.31, 0.01, 0.046), sphere(-0.035, 0.35, 0, 0.02), sphere(0.035, 0.35, 0, 0.02)), pink).add(together(sphere(-0.018, 0.318, 0.05, 0.009), sphere(0.018, 0.318, 0.05, 0.009)), black));

  // ── a teddy bear in the middle, who runs the railway ──
  const T: Vec3 = [0, 0, -0.18];
  const teddy = scene.part({ pivot: T });
  const seams = (x: number, y: number, z: number): Paint => ({ mat: Math.hypot(x / 0.24, (y - 0.42) / 0.3) < 1 && z > 0.15 ? beech : plush, tone: Math.abs(x) < 0.011 && z > 0 ? 0.65 : 1 });
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0.42, 0, 0.37, 0.42, 0.32), ellipsoid(-0.28, 0.14, 0.34, 0.14, 0.14, 0.32), ellipsoid(0.28, 0.14, 0.34, 0.14, 0.14, 0.32), capsule([-0.3, 0.64, 0], [-0.42, 0.34, 0.16], 0.1)), seams)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.28, 0.16, 0.65, 0.095, 0.1, 0.02))), beech)
    .add(together(ellipsoid(-0.11, 0.76, 0.25, 0.1, 0.06, 0.04), ellipsoid(0.11, 0.76, 0.25, 0.1, 0.06, 0.04), sphere(0, 0.76, 0.27, 0.04)), red), T, { part: teddy });
  const head = scene.part({ pivot: [T[0], 0.8, T[2]], watch: { front: [0, 0, 1], most: 0.6 } });
  scene.put(new Thing()
    .add(melted(0.03, sphere(0, 1.02, 0.02, 0.29), ellipsoid(0, 0.94, 0.25, 0.14, 0.11, 0.11), sphere(-0.22, 1.26, 0, 0.1), sphere(0.22, 1.26, 0, 0.1)), (x, y, z) => ({ mat: (z > 0.24 && y < 1.04) || (Math.abs(x) > 0.15 && y > 1.2 && z > 0.05) ? beech : plush, tone: Math.abs(x) < 0.011 && z > 0 && y > 1.05 ? 0.65 : 1 }))
    .add(together(sphere(-0.105, 1.08, 0.27, 0.034), sphere(0.105, 1.08, 0.27, 0.034), ellipsoid(0, 0.985, 0.355, 0.046, 0.032, 0.024), box(0, 0.915, 0.355, 0.012, 0.04, 0.014, 0.006)), black)
    .add(melted(0.02, cylinder(0, 1.29, 0.02, 0.17, 0.06, 0.02), ellipsoid(0, 1.245, 0.2, 0.14, 0.014, 0.09)), (_x, y, z) => ({ mat: y < 1.255 && z < 0.2 ? gold : red, tone: y < 1.24 ? 0.7 : 1 })), T, { part: head });
  const PAW: Vec3 = [T[0] + 0.31, 0.64, T[2]];
  const arm = scene.part({ pivot: PAW, axis: [0, 0, 1], near: { reach: 0.4, turn: 0.35 } });
  scene.add(capsule(PAW, [PAW[0] + 0.2, 0.38, PAW[2] + 0.2], 0.1), plush, { part: arm });
  scene.add(together(pole([PAW[0] + 0.21, 0.36, PAW[2] + 0.28], [PAW[0] + 0.36, 0.72, PAW[2] + 0.34], 0.018), cylinder(PAW[0] + 0.21, 0.36, PAW[2] + 0.28, 0.02, 0.02)), dark, { part: arm });
  scene.add(tipped(box(PAW[0] + 0.42, 0.78, PAW[2] + 0.34, 0.13, 0.09, 0.013), [PAW[0] + 0.36, 0.72, PAW[2] + 0.34], [0, 0, 1], -0.39), (x) => ({ mat: x > PAW[0] + 0.43 ? white : green, tone: 1.1 }), { part: arm });

  // ── a tower of letter blocks ──
  const LETTERS: Record<string, string[]> = { L: ["100", "100", "100", "111"], E: ["111", "110", "100", "111"], N: ["101", "111", "111", "101"], S: ["111", "110", "011", "111"], A: ["010", "101", "111", "101"] };
  const block = (at: Vec3, yaw: number, mat: number, letter: string): [Thing, Vec3, number] => [new Thing().add(box(0, 0.155, 0, 0.155, 0.155, 0.155, 0.016), (x, y, z, nx, _ny, nz) => {
    const [u, v] = [Math.abs(nz) > 0.6 ? x * Math.sign(nz) : -z * Math.sign(nx), y - 0.155];
    if (Math.max(Math.abs(u), Math.abs(v)) > 0.118) return { mat, tone: 1 };
    const row = LETTERS[letter][Math.floor((0.088 - v) / 0.044)];
    return { mat: row?.[Math.floor((u + 0.066) / 0.044)] === "1" ? mat : white, tone: 1 };
  }), at, yaw];
  const STACK: Vec3 = [-1.92, 0, -1.12];
  for (const [t, at, yaw] of [block([STACK[0] - 0.24, 0, STACK[2]], 0.12, red, "L"), block([STACK[0] + 0.14, 0, STACK[2] + 0.06], 0.3, blue, "E"), block([STACK[0] + 0.56, 0, STACK[2] - 0.24], -0.2, gold, "S")]) scene.put(t, at, { yaw });
  const low = scene.part({ pivot: [STACK[0] - 0.06, 0.45, STACK[2]], axis: [0.2, 0, 1] });
  const high = scene.part({ pivot: [STACK[0] - 0.02, 0.76, STACK[2]], axis: [0.1, 0, 1], swing: 0.035, beats: 13, near: { reach: 0.5, wakes: true } });
  { const [t, at, yaw] = block([STACK[0] - 0.06, 0.311, STACK[2] + 0.02], 0.28, green, "N"); scene.put(t, at, { yaw, part: low }); }
  { const [t, at, yaw] = block([STACK[0] - 0.02, 0.622, STACK[2]], 0.08, pink, "S"); scene.put(t, at, { yaw, part: high }); }
  scene.add(shape((x, y, z) => Math.max(y - 1.2 + flat(x - STACK[0] + 0.02, z - STACK[2]) * 1.25, 0.935 - y) * 0.6, [STACK[0] - 0.02, 1.05, STACK[2]], 0.28), orange, { part: high });

  // ── a rocking horse ──
  const H: Vec3 = [1.86, 0.02, -1.04];
  const horse = scene.part({ pivot: [H[0], H[1] + 0.9, H[2]], axis: [-0.83, 0, 0.56], swing: 0.09, beats: 9, near: { reach: 0.62, wakes: true } });
  scene.put(new Thing()
    .add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(Math.abs(flat(z, y - 0.92) - 0.9) - 0.026, Math.abs(x - s * 0.13) - 0.024, y - 0.24), [s * 0.13, 0.12, 0], 0.62)), box(0, 0.075, 0.27, 0.13, 0.014, 0.03), box(0, 0.075, -0.27, 0.13, 0.014, 0.03)), red)
    .add(melted(0.04, ellipsoid(0, 0.5, 0, 0.12, 0.125, 0.25), capsule([0, 0.55, 0.18], [0, 0.82, 0.3], 0.07), ellipsoid(0, 0.83, 0.37, 0.058, 0.062, 0.12), ...[-1, 1].flatMap((s) => [capsule([s * 0.075, 0.44, 0.17], [s * 0.115, 0.1, 0.28], 0.034), capsule([s * 0.075, 0.44, -0.17], [s * 0.115, 0.1, -0.28], 0.034)])), (x, y, z) => ({ mat: white, tone: y < 0.17 ? 0.5 : noise(x * 7, y * 7, z * 7) > 0.42 ? 0.72 : 1 }))
    .add(together(...[0, 1, 2, 3, 4].map((i) => ellipsoid(0, 0.9 - i * 0.075, 0.245 - i * 0.032, 0.03, 0.055, 0.045)), capsule([0, 0.55, -0.24], [0, 0.32, -0.35], 0.04), cone(-0.032, 0.91, 0.32, 0.018, 0.004, 0.035), cone(0.032, 0.91, 0.32, 0.018, 0.004, 0.035)), orange)
    .add(together(ellipsoid(0, 0.625, -0.02, 0.1, 0.03, 0.12), box(0, 0.5, -0.02, 0.128, 0.11, 0.026, 0.01)), red)
    .add(together(sphere(-0.05, 0.85, 0.4, 0.014), sphere(0.05, 0.85, 0.4, 0.014), pole([-0.09, 0.78, 0.27], [0.09, 0.78, 0.27], 0.016)), black), H, { yaw: -0.98, size: 1.05, part: horse });

  // ── somebody in a box ──
  const J: Vec3 = [1.92, 0, 1.18];
  scene.put(new Thing().add(without(box(0, 0.2, 0, 0.2, 0.2, 0.2, 0.012), box(0, 0.26, 0, 0.17, 0.2, 0.17)), (x, y, z, nx) => {
    const u = Math.abs(nx) > 0.6 ? z : x;
    if (Math.max(Math.abs(u), Math.abs(y - 0.2)) > 0.165) return { mat: gold, tone: 1 };
    return Math.abs(u) + Math.abs(y - 0.2) < 0.1 ? { mat: gold, tone: 1.1 } : { mat: lilac, tone: 0.95 };
  }), J, { yaw: -0.2 });
  scene.add(together(pole([J[0] + 0.19, 0.2, J[2] + 0.06], [J[0] + 0.28, 0.2, J[2] + 0.08], 0.02), pole([J[0] + 0.28, 0.2, J[2] + 0.08], [J[0] + 0.28, 0.1, J[2] + 0.12], 0.02), sphere(J[0] + 0.31, 0.09, J[2] + 0.12, 0.036)), red);
  const lid = scene.part({ pivot: [J[0] + 0.04, 0.41, J[2] - 0.2], axis: [1, 0, 0.2], near: { reach: 0.42, turn: -0.55, stays: 0.8 } });
  scene.put(new Thing().add(box(0, 0.415, 0, 0.21, 0.02, 0.21, 0.01), (x, _y, z) => ({ mat: Math.max(Math.abs(x), Math.abs(z)) > 0.17 ? gold : lilac, tone: 1.1 })), J, { yaw: -0.2, part: lid });
  const jack = scene.part({ pivot: [J[0], 0.2, J[2]], axis: [0.2, 0, 1], shown: [0, 0.52, 0], near: { reach: 0.42, move: [0, 0.17, 0], at: [J[0], 0.36, J[2]], stays: 0.8 } });
  scene.put(new Thing()
    .add(together(...Array.from({ length: 6 }, (_, i) => ring(0, -0.2 + i * 0.042, 0, 0.07, 0.016))), metal)
    .add(melted(0.03, cone(0, 0.1, 0, 0.11, 0.06, 0.08), sphere(0, 0.24, 0, 0.086)), (x, y) => ({ mat: y > 0.165 ? beech : x > 0 ? red : gold, tone: 1 }))
    .add(together(...[0, 1, 2, 3, 4, 5].map((i) => sphere(Math.cos(i * 1.047) * 0.09, 0.165, Math.sin(i * 1.047) * 0.09, 0.03))), white)
    .add(together(...[-1, 1].map((s) => capsule([s * 0.03, 0.31, 0], [s * 0.15, 0.36, 0], 0.038))), (x) => ({ mat: x > 0 ? gold : red, tone: 1 }))
    .add(together(sphere(-0.18, 0.345, 0, 0.026), sphere(0.18, 0.345, 0, 0.026), sphere(0, 0.232, 0.092, 0.022)), red)
    .add(together(sphere(-0.032, 0.262, 0.074, 0.013), sphere(0.032, 0.262, 0.074, 0.013), box(0, 0.198, 0.072, 0.034, 0.007, 0.012)), black), [J[0], 0.12, J[2]], { yaw: -0.1, part: jack });

  // ── a spinning top ──
  const S: Vec3 = [-1.86, 0, 1.12];
  const top = scene.part({ pivot: S, turns: 16, near: { reach: 0.46, wakes: true } });
  scene.add(shape((x, y, z) => { const r = flat(x - S[0], z - S[2]); return Math.max(r - (y < 0.2 ? y * 1.25 + 0.015 : 0.27 - (y - 0.2) * 1.5), -y, y - 0.4) * 0.55; }, [S[0], 0.2, S[2]], 0.34), (x, y, z) => ({ mat: [red, gold, blue, white][Math.floor(((Math.atan2(z - S[2], x - S[0]) / (Math.PI * 2) + 1) * 8 + (y > 0.2 ? 0.5 : 0)) % 4)], tone: 1.05 }), { part: top });
  scene.add(together(cylinder(S[0], 0.46, S[2], 0.022, 0.09), sphere(S[0], 0.57, S[2], 0.042)), { mat: wood, tone: 1.1 }, { part: top });

  // ── three tin soldiers beside the line ──
  const SOLDIERS: Vec3[] = [[-1.98, 0, -0.42], [-1.86, 0, -0.06], [-1.94, 0, 0.32]];
  const guard = SOLDIERS.map((at) => {
    const part = scene.part({ pivot: at });
    scene.put(new Thing()
      .add(together(cylinder(0, 0.02, 0, 0.1, 0.02, 0.008)), green)
      .add(together(capsule([-0.04, 0.06, 0], [-0.04, 0.2, 0], 0.034), capsule([0.04, 0.06, 0], [0.04, 0.2, 0], 0.034)), (_x, y) => ({ mat: y < 0.09 ? black : blue, tone: 0.9 }))
      .add(melted(0.015, cylinder(0, 0.31, 0, 0.076, 0.1, 0.02), capsule([-0.09, 0.38, 0], [-0.1, 0.25, 0.03], 0.026), capsule([0.09, 0.38, 0], [0.115, 0.27, 0.06], 0.026)), (x, _y, z) => ({ mat: z > 0.05 && Math.abs(Math.abs(x) - 0.03 - 0.02) < 0.014 ? white : red, tone: 1.05 }))
      .add(sphere(0, 0.47, 0, 0.062), beech)
      .add(melted(0.01, cylinder(0, 0.565, -0.004, 0.066, 0.075, 0.03), box(0, 0.5, 0.05, 0.05, 0.008, 0.03, 0.006)), black)
      .add(sphere(0, 0.56, 0.062, 0.02), gold)
      .add(pole([0.12, 0.2, 0.08], [0.1, 0.68, 0.06], 0.015), wood)
      .add(together(sphere(-0.024, 0.478, 0.056, 0.01), sphere(0.024, 0.478, 0.056, 0.01)), black), at, { yaw: 1.0, size: 1.12, part, looks: 0.9 });
    return part;
  });

  // ── a station with three passengers, and a gate across the line ──
  const P: Vec3 = [1.86, 0, 0.12];
  scene.add(box(P[0], 0.05, P[2], 0.24, 0.05, 0.52, 0.012), (x, _y, _z, _nx, ny) => ({ mat: ny > 0.5 && x < P[0] - 0.18 ? white : beech, tone: ny > 0.5 ? 0.95 : 0.7 }));
  scene.add(together(pole([P[0] + 0.14, 0.1, P[2] - 0.36], [P[0] + 0.14, 0.62, P[2] - 0.36], 0.022), pole([P[0] + 0.14, 0.1, P[2] + 0.36], [P[0] + 0.14, 0.62, P[2] + 0.36], 0.022)), red);
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.7 + Math.abs(x - P[0] - 0.02) * 0.45) - 0.03, Math.abs(x - P[0] - 0.02) - 0.28, Math.abs(z - P[2]) - 0.5) * 0.85, [P[0], 0.66, P[2]], 0.62), (_x, _y, z) => ({ mat: fract((z + 9) / 0.2) < 0.5 ? red : white, tone: 1 }));
  for (const [z, coat, hat] of [[-0.24, green, red], [0.02, gold, blue], [0.27, lilac, orange]]) scene.put(person(kit, { coat, legs: dark, skin: beech, hatMat: hat }), [P[0] - 0.02, 0.1, P[2] + z], { yaw: -1.3, size: 0.98, looks: 0.9 });
  const G: Vec3 = [1.36, 0.24, 1.2];
  const gate = scene.part({ pivot: G, axis: [0, 0, 1], near: { reach: 0.8, turn: 1.36, of: [train[0].who, train[1].who] } });
  scene.add(together(cylinder(G[0], 0.12, G[2], 0.04, 0.12), box(G[0], 0.24, G[2], 0.055, 0.05, 0.04, 0.01)), white);
  scene.add(tipped(capsule(G, [G[0] - 0.74, G[1], G[2]], 0.028), G, [0, 0, 1], -1.4), (_x, y) => ({ mat: fract(y / 0.15) < 0.5 ? red : white, tone: 1.1 }), { part: gate });

  // ── a moon that is a lamp, on the books from last night ──
  const M: Vec3 = [0.52, 0, -1.5];
  [[0.3, 0.045, red, 0.1], [0.27, 0.05, green, -0.2], [0.24, 0.04, blue, 0.15]].reduce((y, [w, h, mat, yaw]) => { scene.put(new Thing().add(box(0, h, 0, w, h, w * 0.7, 0.01), (x, _y, _z, nx, ny) => ({ mat: Math.abs(ny) < 0.5 && nx < 0.5 && x > -w * 0.9 ? white : mat, tone: 0.95 })), [M[0], y, M[2]], { yaw }); return y + h * 2; }, 0);
  const lit = kit.mat("moon 0", { surface: "light", gain: 1, glow: 1, group: 0 });
  scene.add(cylinder(M[0], 0.29, M[2], 0.1, 0.022, 0.008), wood);
  scene.add(without(tipped(cylinder(M[0], 0.62, M[2], 0.31, 0.055, 0.03), [M[0], 0.62, M[2]], [1, 0, 0], Math.PI / 2), tipped(cylinder(M[0] + 0.15, 0.69, M[2], 0.245, 0.2), [M[0] + 0.15, 0.69, M[2]], [1, 0, 0], Math.PI / 2)), lit, { shadow: false });
  scene.lamp([M[0] - 0.06, 0.62, M[2] + 0.24], { reach: 2.7, power: 1, halo: 0.35 });
  scene.lamp([P[0] - 0.16, 0.56, P[2]], { reach: 0.8, power: 0.5, halo: 0 });

  // ── a paper plane ──
  const A: Vec3 = [-0.72, 1.62, -1.02];
  const plane = scene.part({ pivot: [A[0] + 0.55, A[1], A[2] + 0.2], near: { reach: 0.55, turn: 0.4, move: [0, 0.14, 0] } });
  scene.put(leaning(new Thing().add(together(...[-1, 1].map((s) => tipped(shape((x, y, z) => Math.max(Math.abs(y) - 0.016, Math.abs(x) - (0.27 - z) * 0.42, -0.24 - z, -x * s - 0.004), [0, 0, 0], 0.34), [0, 0, 0], [0, 0, 1], s * 0.26)), shape((x, y, z) => Math.max(Math.abs(x) - 0.014, y, -0.1 - y + (z + 0.24) * 0.2, z - 0.26, -0.24 - z), [0, -0.04, 0], 0.3)), (_x, y) => ({ mat: white, tone: y < -0.03 ? 0.7 : 1.05 })), [1, 0, 0], -0.35), A, { yaw: 2.3, size: 1.25, part: plane });

  // ── what flies when something is touched ──
  const [front, turn] = [train[0].at, train[0].yaw];
  const puffs = [0, 1, 2].map(() => scene.burst({ who: train[0].who, at: [front[0] + Math.sin(turn) * 0.19, 0.56, front[2] + Math.cos(turn) * 0.19], count: 26, mat: white, r: 0.055, speed: 0.4, gravity: -0.16, seconds: 2.7, spread: 0.45, wide: 0.03 }));
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const love = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2.6 }, [[-0.4, 1.5, 0], [0.22, 1.42, 0.7]].flatMap(([x, y, start]) => HEART.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [T[0] + x + i * 0.055, y - j * 0.055, T[2] + 0.35] as Vec3, faces: [0.3, 0.2, 1] as Vec3, r: 0.038, mat: red, start }] : [])))));
  const paper = scene.burst({ at: [J[0], 0.5, J[2]], count: 80, mat: [red, gold, blue, pink, green], r: 0.032, speed: 1.2, gravity: 1, seconds: 2.4, spread: 0.7, wide: 0.08, way: [0, 1, 0] });
  const hum = scene.burst({ at: [S[0], 0.62, S[2]], count: 30, mat: [gold, pink, kit.mat("glow")], r: 0.03, speed: 0.4, gravity: -0.2, seconds: 2.6, spread: 1.1, wide: 0.08, way: [0, 1, 0] });

  // ── touches ──
  scene.spot("Wave the green flag", [PAW[0] + 0.34, 0.64, PAW[2] + 0.3], 0.24, act.go(arm, 3.4, { turn: 0.9 }), act.swing(arm, 2.4, { turn: 0.35, after: 0.8 }));
  scene.spot("Hug the teddy bear", [T[0], 0.95, T[2] + 0.15], 0.46, ...[teddy, head, arm].map((part) => act.hop(part, 0.5, 0.07)), act.burst(love), act.swing(arm, 1.6, { turn: 0.5, after: 0.5 }));
  scene.spot("Send the train round the track", { who: train[0].who, at: [front[0], 0.25, front[2]] }, 0.4, ...train.map(({ who }) => act.spin({ who, through: [0, 0, 0], along: [0, 1, 0] }, 10, 2)), ...Array.from({ length: 10 }, (_, i) => act.burst(puffs[i % 3], 0.1 + i * 0.95)));
  scene.spot("Turn the crank on the box", [J[0], 0.3, J[2]], 0.32, act.go(lid, 5, { turn: -1.9 }), act.go(jack, 4.6, { move: [0, 0.52, 0], after: 0.25 }), act.swing(jack, 3, { turn: 0.5, after: 0.9 }), act.hop(jack, 0.5, 0.12, { after: 1.2 }), act.burst(paper, 0.7));
  scene.spot("Spin the top", [S[0], 0.3, S[2]], 0.32, act.spin(top, 5, 12), act.hop(top, 2.4, 0.03), act.burst(hum, 0.3));
  scene.spot("Rock the wooden horse", [H[0], 0.55, H[2]], 0.46, act.swing(horse, 4.4, { turn: 0.36 }), act.swing(horse, 3.4, { turn: 0.2, after: 1.6 }));
  scene.spot("Knock the letter tower over", [STACK[0], 0.72, STACK[2]], 0.42, act.go(high, 5.4, { turn: -1.75, move: [0.62, -0.5, 0.24] }), act.go(low, 5.4, { turn: -0.35, move: [0.1, 0, 0.06], after: 0.1 }));
  scene.spot("Call the tin soldiers to attention", [SOLDIERS[1][0], 0.38, SOLDIERS[1][2]], 0.42, ...guard.flatMap((part, i) => [act.hop(part, 0.36, 0.14, { after: i * 0.22 }), act.spin(part, 0.8, 1, { after: 1 + i * 0.22 }), act.hop(part, 0.3, 0.08, { after: 2.3 })]));
  scene.spot("Throw the paper plane", A, 0.34, act.spin(plane, 5, 2), act.hop(plane, 2.5, 0.22), act.hop(plane, 2.5, -0.3, { after: 2.5 }));
  scene.spot("Switch the moon lamp", [M[0], 0.62, M[2]], 0.36, act.lamps(0));
  return scene;
}
