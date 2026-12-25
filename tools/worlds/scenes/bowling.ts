import { comes, lathe, person, spelt } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, type Vec3 } from "../shapes";

export function bowling(): Scene {
  const scene = new Scene("bowling", "Bowling night", { rock: "#8A6A5C", grass: "#3FB2A0", wall: "#F8E9CB", roof: "#F0812E", wood: "#C98E52", water: "#2A98AC", light: "#FFD061", pine: "#3B2745", cloth: "#DC4030", bloom: "#F88FB0", metal: "#B9B3C4", snow: "#FFFBF2" });
  scene.about = "Two lanes in seventies orange and teal. One ball strikes, the other finds the gutter.";
  scene.words = "retro alley pins sport game seventies";
  scene.view = { yaw: 0.52, pitch: 0.5, distance: 17.4, target: [0.06, 0.72, -0.1] };
  scene.light = "night";
  scene.lampColour = "#FFC890";
  scene.sky = skyLike("soft-lava-lamp", { loop: 40 });
  const kit = new Kit(scene, 1970);
  const [oak, cream, orange, red, teal, blue, plum, pink, white, steel, black, gold] = [kit.mat("wood"), kit.mat("wall"), kit.mat("roof"), kit.mat("cloth"), kit.mat("leaf"), kit.mat("water"), kit.mat("pine", { gain: 1.15 }), kit.mat("bloom"), kit.mat("white"), kit.mat("metal", { gain: 1.2 }), kit.mat("black"), kit.mat("brass", { gain: 1 })];
  const neon = kit.mat("neon", { surface: "bloom", gain: 1.2, glow: 0.95, group: 0 });
  const neonBlue = kit.mat("neon blue", { surface: "water", gain: 1.6, glow: 0.95, group: 0 });
  const strip = kit.mat("strip", { surface: "light", gain: 1.2, glow: 0.9, group: 1 });

  // ── the floor: an approach in stripes, two oiled lanes, gutters on both sides of each ──
  const [W, FRONT, BACK, FOUL] = [2.02, 2.2, -2.15, 0.82];
  const LANES = [-0.66, 0.72];
  const HALF = 0.4;
  const inLane = (x: number, z: number) => (z < FOUL ? Math.min(...LANES.map((l) => Math.abs(x - l))) : 9);
  const floor = (x: number, z: number) => { const d = inLane(x, z) - HALF; return d > 0 && d < 0.17 ? -0.1 * Math.sqrt(clamp(1 - ((d - 0.085) / 0.085) ** 2, 0, 1)) : 0; };
  const mid = (FRONT + BACK) / 2;
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W, Math.abs(z - mid) - (FRONT - BACK) / 2, y - floor(x, z), -0.8 - y) * 0.8, [0, -0.4, mid], 3.0), (x, y, z, _nx, ny, nz) => {
    if (ny < 0.4 && y < -0.02) {
      const v = -y;
      return Math.abs(v - 0.2) < 0.05 ? orange : Math.abs(v - 0.34) < 0.05 ? red : Math.abs(v - 0.48) < 0.05 ? teal : { mat: plum, tone: 0.9 - 0.3 * v + (nz > 0.5 ? 0.12 : 0) };
    }
    const d = inLane(x, z);
    if (d < HALF) {
      const lane = x < 0 ? LANES[0] : LANES[1];
      const u = x - lane;
      // Boards, the arrows a bowler aims at and the dots before them.
      if (z < 0.2 && z > -0.12 && Math.abs(z + 0.02 - Math.abs(u) * 0.55) < 0.055 && fract((u + 0.4) / 0.2) < 0.36) return { mat: plum, tone: 1 };
      if (Math.abs(z - 0.52) < 0.022 && fract((u + 0.4) / 0.16) < 0.3) return { mat: plum, tone: 1 };
      return { mat: oak, tone: 1.12 + 0.13 * shadeOf(Math.floor(u / 0.066), 3) - 0.06 * (fract(u / 0.066) < 0.16 ? 1 : 0) + 0.06 * noise(x * 6, 0, z * 1.3) };
    }
    if (d < HALF + 0.17) return { mat: steel, tone: 0.5 };
    if (z > FOUL) {
      if (z < FOUL + 0.045) return red;
      for (const lane of LANES) if (Math.abs(flat(x - lane - (lane < 0 ? 0.1 : -0.02), z - 1.14) - 0.2) < 0.022) return teal;
      const a = z - FOUL - 0.62 + 0.24 * Math.sin(x * 1.7);
      return a > 0 && a < 0.42 ? [orange, red, pink, teal][Math.min(3, Math.floor(a / 0.105))] : { mat: oak, tone: 0.86 + 0.1 * shadeOf(Math.floor(x / 0.12), 5) + 0.05 * noise(x * 8, 0, z * 2) };
    }
    // The carpet beside the lanes: comets and dots, as every alley had.
    const [u, v] = [fract(x / 0.34 + 0.5 * (Math.floor(z / 0.34) % 2)) - 0.5, fract(z / 0.34) - 0.5];
    const n = Math.abs(Math.floor(x / 0.34 + 0.5 * (Math.floor(z / 0.34) % 2)) * 3 + Math.floor(z / 0.34)) % 4;
    return flat(u, v) < 0.13 ? [pink, gold, teal, orange][n] : u > 0 && u < 0.42 && Math.abs(v - u * 0.5) < 0.05 ? [orange, teal, pink, gold][n] : { mat: plum, tone: 0.95 };
  });

  // ── the back: a mural over the pins with a sunset in stripes, neon letters on top ──
  const Z = -1.08;
  const [SILL, TOP] = [0.8, 1.74];
  scene.add(box(0, (SILL + TOP) / 2, Z - 0.09, W, (TOP - SILL) / 2, 0.09, 0.02), (x, y, _z, _nx, ny, nz) => {
    if (nz < 0.5) return { mat: ny < -0.5 ? plum : orange, tone: 0.85 };
    const v = y - SILL;
    if (v < 0.045 || v > TOP - SILL - 0.045) return gold;
    // A setting sun over a road of stripes that swings away to the right.
    const sun = flat(x + 0.72, v - 0.34);
    if (sun < 0.42 && v > 0.34) return { mat: fract(v / 0.1) < 0.24 + (0.7 - v) * 0.7 ? red : v > 0.55 ? gold : orange, tone: 1.1 };
    const bend = v - 0.34 - 0.52 * clamp((x + 0.2) / 2.1, 0, 1) ** 2;
    if (bend < 0 && bend > -0.4) return [orange, red, pink, cream, teal][Math.floor(-bend / 0.08)];
    return bend < 0 ? { mat: blue, tone: 0.75 } : { mat: cream, tone: 0.98 };
  });
  for (const [word, x, mat] of [["TEN", -0.72, neon], ["PIN", 0.72, neonBlue]] as const) {
    const { cells, across } = spelt(word);
    for (const [i, j] of cells) scene.add(box(x + (i - across / 2 + 0.5) * 0.092, TOP + 0.13 + j * 0.092, Z - 0.09, 0.044, 0.044, 0.045), mat, { shadow: false });
    scene.lamp([x, TOP + 0.34, Z + 0.32], { reach: 1.0, power: 0.8, group: 0, halo: 0.5 });
  }
  // The cheeks between the pins, the dark behind them and the light over them.
  for (const x of [-1.32, 0.03, 1.38]) scene.add(box(x, SILL / 2, (Z + BACK) / 2 - 0.02, 0.06, SILL / 2, (Z - BACK) / 2 - 0.02), (_x, y, _z, _nx, _ny, nz) => (nz > 0.5 ? (y > 0.62 ? teal : orange) : { mat: plum, tone: 1 }));
  for (const s of [-1, 1]) scene.add(box(s * (W - 0.32), SILL / 2, Z - 0.09, 0.32, SILL / 2, 0.09), { mat: teal, tone: 0.9 });
  scene.add(box(0, SILL / 2 + 0.05, BACK + 0.04, W - 0.02, SILL / 2 + 0.35, 0.04), { mat: black, tone: 0.8 });
  for (const lane of LANES) {
    scene.add(box(lane, SILL - 0.02, Z - 0.22, 0.54, 0.02, 0.03), strip, { shadow: false });
    scene.lamp([lane, 0.72, Z - 0.05], { reach: 1.25, power: 1.7, group: 1, halo: 0.2 });
  }

  scene.lamp([-0.7, 1.5, 1.75], { reach: 2.3, power: 1.15, group: 1 });
  scene.lamp([1.1, 1.5, 1.75], { reach: 2.3, power: 1.15, group: 1 });

  // ── ten pins to a lane; on the left they stand in six sets, so they can fall six ways ──
  const pin = new Thing().add(lathe([0, 0, 0], [[0, 0.036], [0.04, 0.05], [0.13, 0.067], [0.24, 0.036], [0.31, 0.028], [0.36, 0.04], [0.4, 0.034], [0.425, 0.006]]), (_x, y) => (Math.abs(y - 0.27) < 0.012 || Math.abs(y - 0.31) < 0.012 ? { mat: red, tone: 1.1 } : { mat: kit.mat("pin", { surface: "snow", gain: 1.1, glow: 0.3 }), tone: 1 }));
  const spotsOf = (lane: number): Vec3[][] => {
    const at = (row: number, i: number): Vec3 => [lane + (i - row / 2) * 0.19, 0, Z - 0.2 - row * 0.155];
    return [[at(0, 0)], [at(1, 0), at(2, 0)], [at(1, 1), at(2, 2)], [at(2, 1)], [at(3, 0), at(3, 1)], [at(3, 2), at(3, 3)]];
  };
  const sets = spotsOf(LANES[0]).map((group, n) => {
    const pivot: Vec3 = [group.reduce((s, p) => s + p[0], 0) / group.length, 0.04, group.reduce((s, p) => s + p[2], 0) / group.length];
    const axis = ([[-1, 0, 0.3], [-0.5, 0, 1], [-0.5, 0, -1], [-1, 0, -0.4], [-0.8, 0, 0.6], [-0.8, 0, -0.6]] as Vec3[])[n];
    const part = scene.part({ pivot, axis, near: { reach: 0.5, at: [LANES[0], 0.2, Z - 0.4], turn: 0.05 * (n % 2 ? 1 : -1) } });
    for (const at of group) scene.put(pin, at, { part });
    return part;
  });
  const right = scene.part({ pivot: [LANES[1], 0, Z - 0.4] });
  for (const at of spotsOf(LANES[1]).flat()) scene.put(pin, at, { part: right });

  // ── two balls on their marks, and more on the rack between the lanes ──
  const R = 0.155;
  const ballOf = (at: Vec3, a: Paint, b: Paint, part?: number) =>
    scene.add(sphere(...at, R), (x, y, z) => { const [u, v, w] = [x - at[0], y - at[1], z - at[2]]; return [[0.05, 0.5], [-0.05, 0.5], [0, 0.72]].some(([i, k]) => flat(u - i, w - R * k) < 0.024 && v > 0) ? black : noise(u * 13 + 5, v * 13, w * 13) > 0.56 ? b : a; }, { part });
  const S1: Vec3 = [LANES[0] + 0.1, R, 1.14];
  const S2: Vec3 = [LANES[1] - 0.02, R, 1.14];
  const [ball, dud] = [S1, S2].map((at) => scene.part({ pivot: at, axis: [1, 0, 0], near: { reach: 0.34, turn: -1.1, move: [0, 0, -1.1 * R] } }));
  ballOf(S1, { mat: blue, tone: 1.15 }, pink, ball);
  ballOf(S2, { mat: orange, tone: 1.1 }, gold, dud);
  const C: Vec3 = [0.05, 0, 1.55];
  scene.add(melted(0.05, box(C[0], 0.14, C[2], 0.17, 0.14, 0.5, 0.05), cylinder(C[0], 0.14, C[2] - 0.5, 0.2, 0.14, 0.04)), (_x, y) => (y > 0.22 ? { mat: steel, tone: 1 } : Math.abs(y - 0.13) < 0.035 ? orange : { mat: plum, tone: 1.1 }));
  scene.add(box(C[0], 0.03, 0.1, 0.07, 0.035, 0.95, 0.02), { mat: teal, tone: 0.9 });
  const spare = scene.part({ pivot: [C[0], 0.4, C[2] - 0.44], axis: [1, 0, 0], near: { reach: 0.32, turn: 0.9, move: [0, 0.03, 0] } });
  ballOf([C[0], 0.4, C[2] - 0.44], { mat: red, tone: 1.1 }, cream, spare);
  ballOf([C[0], 0.4, C[2] - 0.08], { mat: teal, tone: 1.1 }, gold);
  ballOf([C[0], 0.4, C[2] + 0.26], { mat: plum, tone: 1.8 }, pink);

  // ── who plays, who waits, a table with drinks ──
  const P1: Vec3 = [S1[0] - 0.34, 0, 1.42];
  const P2: Vec3 = [S2[0] + 0.4, 0, 1.42];
  const [star, sad] = [P1, P2].map((at) => scene.part({ pivot: at, axis: [0, 1, 0] }));
  scene.put(person(kit, { coat: "roof", legs: "wall", hat: "none" }).add(melted(0.03, sphere(0, 0.42, -0.02, 0.085), sphere(-0.06, 0.38, -0.02, 0.05), sphere(0.06, 0.38, -0.02, 0.05)), kit.mat("dark")), P1, { yaw: 2.9, size: 1.7, part: star, looks: 0.9 });
  scene.put(person(kit, { coat: "leaf", legs: "pine", hat: "cap", hatMat: "cloth" }), P2, { yaw: -2.8, size: 1.7, part: sad, looks: 0.7 });

  // ── a pin that has had enough and waddles off ──
  const face = new Thing().with(pin);
  for (const x of [-0.024, 0.024]) for (const y of [0.352, 0.366]) face.disc({ at: [x, y, 0.047], faces: [0, 0.1, 1], r: 0.0125, mat: black });
  for (const [x, y] of [[-0.016, 0.33], [0, 0.325], [0.016, 0.33]]) face.disc({ at: [x, y, 0.046], faces: [0, 0.1, 1], r: 0.0095, mat: black });
  face.add(together(ellipsoid(-0.032, 0.014, 0.02, 0.026, 0.016, 0.042), ellipsoid(0.032, 0.014, 0.02, 0.026, 0.016, 0.042)), { mat: orange, tone: 1.1 });
  comes(scene, face, [0.62, 0, 2.08], { yaw: 0.52, size: 1.45, turns: false, waddles: [0.24, 0.27], from: [-1.8, 0, 2.08], to: [1.8, 0, 2.08], speed: 1.0, strolls: 6 });
  const seat = (at: Vec3, yaw: number) => scene.put(new Thing().add(melted(0.05, box(0, 0.2, 0, 0.42, 0.05, 0.16, 0.04), box(0, 0.38, -0.15, 0.42, 0.15, 0.04, 0.03)), (x) => ({ mat: fract((x + 0.42) / 0.28) < 0.06 ? plum : orange, tone: 1 })).add(together(...[-0.3, 0.3].map((x) => pole([x, 0, 0], [x, 0.18, 0], 0.03))), steel), at, { yaw });
  seat([-1.62, 0, 1.5], 1.35);
  scene.put(person(kit, { coat: "bloom", legs: "water", hat: "none", sits: true, wave: true }).add(sphere(0, 0.3, -0.035, 0.055), gold), [-1.6, 0.26, 1.42], { yaw: 1.2, size: 1.6, looks: 0.45 });
  const T: Vec3 = [1.62, 0, 1.66];
  scene.add(together(cylinder(T[0], 0.4, T[2], 0.3, 0.025, 0.01), pole([T[0], 0, T[2]], [T[0], 0.4, T[2]], 0.04), cylinder(T[0], 0.02, T[2], 0.16, 0.02, 0.01)), (_x, y) => (y > 0.37 ? cream : steel));
  const cup = (x: number, z: number, m: number) => { scene.add(lathe([x, 0.42, z], [[0, 0.045], [0.15, 0.062]]), (_x, y) => (y > 0.53 ? white : m)); scene.add(pole([x, 0.5, z], [x + 0.05, 0.68, z - 0.02], 0.016), red); };
  cup(T[0] - 0.12, T[2] + 0.02, red);
  cup(T[0] + 0.1, T[2] - 0.12, teal);
  scene.add(box(T[0] + 0.1, 0.45, T[2] + 0.12, 0.09, 0.028, 0.07, 0.01), red);
  for (let i = 0; i < 24; i++) scene.disc({ at: [T[0] + 0.1 + kit.between(-0.07, 0.07), kit.between(0.49, 0.55), T[2] + 0.12 + kit.between(-0.05, 0.05)], faces: [kit.between(-0.5, 0.5), 1, kit.between(-0.5, 0.5)], r: 0.026, mat: gold, tone: kit.between(0.8, 1.2) });
  // Shoes nobody has picked up yet.
  for (const [x, z, a] of [[-1.42, 2.0, 0.3], [-1.28, 1.98, 0.1]] as const) scene.put(new Thing().add(melted(0.02, capsule([0, 0.035, -0.05], [0, 0.03, 0.06], 0.036), sphere(0, 0.06, -0.05, 0.036)), (_x, _y, z2) => (z2 > 0.03 ? white : z2 > -0.03 ? red : blue)), [x, 0, z], { yaw: a });

  const bits = [kit.mat("chip", { surface: "light", gain: 1.1, glow: 0.8 }), kit.mat("chip pink", { surface: "bloom", gain: 1.1, glow: 0.7 }), kit.mat("chip teal", { surface: "grass", gain: 1.2, glow: 0.7 }), kit.mat("chip red", { surface: "cloth", gain: 1.1, glow: 0.7 })];
  const crash = scene.burst({ at: [LANES[0], 0.25, Z - 0.3], count: 90, mat: [bits[0], kit.mat("flash", { surface: "snow", gain: 1.3, glow: 1, soft: true })], r: 0.034, speed: 1.5, gravity: 2, seconds: 0.9, spread: 1.2, way: [0, 0.8, 0.7], wide: 0.2, light: [1, 1, 0, 0] });
  const cheer = scene.burst({ at: [LANES[0], 1.5, Z + 0.3], count: 190, mat: bits, r: 0.036, speed: 1.6, gravity: 1.4, seconds: 2.2, spread: 1.2, way: [0, 0.9, 0.4], wide: 0.5, light: [1, 1, 0, 0] });
  const stars = scene.burst({ at: [P1[0], 0.9, P1[2]], count: 36, mat: bits, r: 0.038, speed: 0.9, gravity: 0.7, seconds: 1.2, spread: 1.3, wide: 0.1, light: [1, 1, 0, 0] });

  // A ball rolls to the pit, drops, and comes back under the floor.
  const roll = (part: number, seconds: number, aside: number) => {
    const out = seconds * 0.38;
    return [act.go(part, seconds, { move: [aside, -0.6, -3.15], turn: -20.3 }), act.bow(part, out * 1.5, [0, 0.6, 0]), act.bow(part, out * 0.9, [aside * 0.65, -0.2, 0]), act.bow(part, out, [0, -0.4, 0], seconds * 0.62)];
  };
  const hit = 1.18;
  const falls: Vec3[] = [[0.1, 0.1, -0.2], [-0.16, 0.05, -0.1], [0.16, 0.05, -0.1], [0, 0.1, -0.16], [-0.1, 0.05, -0.05], [0.1, 0.05, -0.05]];
  scene.spot("Bowl a strike", [S1[0], S1[1] + 0.06, S1[2]], 0.34, act.bow(star, 0.9, [0.08, 0, -0.3]), act.burst(crash, hit), act.burst(cheer, hit + 0.35), ...roll(ball, 4.4, -0.1), ...sets.flatMap((p, i) => [act.go(p, 3.4, { turn: 1.5, move: falls[i], after: hit - 0.2 }), act.hop(p, 0.8, 0.26 + 0.1 * shadeOf(i, 2), { turn: 1.1, after: hit + i * 0.03 })]));
  scene.spot("Roll a gutter ball", [S2[0], S2[1] + 0.06, S2[2]], 0.34, act.bow(sad, 0.9, [-0.08, 0, -0.3]), ...roll(dud, 5.6, 0.49), act.swing(right, 1.4, { move: [0.03, 0, 0], after: 1.7 }), act.swing(sad, 2.2, { turn: 0.55, after: 1.9 }));
  scene.spot("Set the pins", [LANES[0], 0.25, Z - 0.3], 0.42, ...sets.map((p, i) => act.go(p, 3.6, { move: [0, 0.66, 0], after: i * 0.05 })));
  scene.spot("Do a victory dance", [P1[0], 0.45, P1[2]], 0.34, act.spin(star, 2.2, 3), act.hop(star, 0.5, 0.22), act.hop(star, 0.5, 0.22, { after: 0.55 }), act.hop(star, 0.5, 0.22, { after: 1.1 }), act.hop(star, 0.5, 0.22, { after: 1.65 }), act.burst(stars, 0.1), act.burst(stars, 1.1));
  scene.spot("Send a ball back", [C[0], 0.44, C[2] - 0.3], 0.3, act.spin(spare, 1.6, -2), act.hop(spare, 0.8, 0.4), act.hop(spare, 0.5, 0.14, { after: 0.8 }));
  scene.spot("Switch the neon", [0, TOP + 0.34, Z], 0.5, act.lamps(0));
  scene.spot("Switch the lane lights", [LANES[1], 0.6, Z - 0.1], 0.42, act.lamps(1));
  return scene;
}
