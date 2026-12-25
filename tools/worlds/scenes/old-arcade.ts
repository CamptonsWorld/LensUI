import { person, written } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint, type Painter } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";
import { picture } from "../street";
import { flies } from "../wings";

export function oldArcade(): Scene {
  const scene = new Scene("old-arcade", "Old arcade", { rock: "#4E4670", grass: "#52E07C", wall: "#F2E6FA", roof: "#FF8A3C", wood: "#74476A", water: "#3CD8FF", light: "#FFE066", pine: "#2A2460", cloth: "#F5345E", bloom: "#FF5CCB", metal: "#8C86B8", snow: "#FFFFFF" });
  scene.about = "A room of glowing machines, a claw that grabs, an air hockey table and a carpet from another time.";
  scene.words = "retro games gaming eighties video cat toys";
  scene.view = { yaw: 0.56, pitch: 0.42, distance: 17, target: [-0.1, 0.8, 0] };
  scene.key = [0.25, 0.7, 0.68];
  scene.lampColour = "#FF8FE0";
  scene.sky = skyLike("light-hyperspace", { handles: [{ x: 0.52, y: 0.36 }], params: { a: 9, b: 0.5 }, stops: ["#05020F", "#1C0A3E", "#6B1FA8", "#F06AD8", "#FFE6FA"], brightness: 0.8 });
  const kit = new Kit(scene, 2309);
  const [wall, black, metal, white, iron] = [kit.mat("pine", { gain: 1.0, grain: 0.05 }), kit.mat("black"), kit.mat("metal"), kit.mat("white"), kit.mat("iron")];
  const paints = { red: kit.mat("cloth"), blue: kit.mat("water", { gain: 0.8 }), yellow: kit.mat("brass", { gain: 0.95 }), green: kit.mat("leaf", { gain: 0.85, grain: 0.05 }), pink: kit.mat("bloom"), orange: kit.mat("roof") };
  const glow = (name: string, surface: "water" | "bloom" | "light" | "grass" | "cloth" | "snow", group: 0 | 1 = 0) => kit.mat(`glow ${name}`, { surface, gain: 1.15, glow: 0.95, group, grain: 0 });
  const lit = { blue: glow("blue", "water"), pink: glow("pink", "bloom"), yellow: glow("yellow", "light"), green: glow("green", "grass"), red: glow("red", "cloth"), white: glow("white", "snow") };
  const neon = [kit.mat("neon pink", { surface: "bloom", gain: 1.2, glow: 1, group: 1, grain: 0 }), kit.mat("neon blue", { surface: "water", gain: 1.2, glow: 1, group: 1, grain: 0 }), kit.mat("neon yellow", { surface: "light", gain: 1.2, glow: 1, group: 1, grain: 0 })];

  // ── the room, and its carpet: rings, bolts and triangles on dark blue ──
  const [W, D, H] = [2.45, 1.95, 2.15];
  const carpet: Painter = (x, _y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: kit.mat("rock"), tone: 0.8 };
    const [i, j] = [Math.floor((x + 9) / 0.44), Math.floor((z + 9) / 0.44)];
    const [u, v] = [fract((x + 9) / 0.44) - 0.5 + 0.3 * (shadeOf(i, j) - 0.5), fract((z + 9) / 0.44) - 0.5 + 0.3 * (shadeOf(j, i) - 0.5)];
    const kind = Math.floor(shadeOf(i + 3, j + 7) * 5);
    const mat = [paints.pink, paints.blue, paints.yellow, paints.orange, paints.green][Math.floor(shadeOf(i, j + 11) * 5)];
    const turn = shadeOf(i + 5, j) * 3;
    const [p, q] = [u * Math.cos(turn) - v * Math.sin(turn), u * Math.sin(turn) + v * Math.cos(turn)];
    if (kind === 0 && Math.abs(flat(u, v) - 0.2) < 0.055) return { mat, tone: 0.8 };
    if (kind === 1 && Math.abs(q - 0.12 * Math.sign(Math.sin(p * 22))) < 0.05 && Math.abs(p) < 0.3) return { mat, tone: 0.8 };
    if (kind === 2 && Math.max(Math.abs(p) * 1.7 + q, -q) < 0.17) return { mat, tone: 0.8 };
    if (kind === 3 && Math.min(Math.max(Math.abs(p) - 0.22, Math.abs(q) - 0.05), Math.max(Math.abs(q) - 0.22, Math.abs(p) - 0.05)) < 0) return { mat, tone: 0.75 };
    return { mat: wall, tone: 0.95 + (shadeOf(Math.floor(x / 0.05), Math.floor(z / 0.05)) > 0.96 ? 0.7 : 0) };
  };
  scene.add(box(0, -0.1, 0, W, 0.1, D, 0.01), carpet);
  const side = (along: number, y: number): Paint => (y < 0.12 ? black : y > H - 0.1 ? { mat: iron, tone: 1 } : { mat: wall, tone: fract((along + 9) / 0.4) < 0.5 ? 0.78 : 0.92 });
  scene.add(box(0, H / 2, -D + 0.05, W, H / 2, 0.05), (x, y) => side(x, y));
  scene.add(box(-W + 0.05, H / 2, 0, 0.05, H / 2, D), (_x, y, z) => side(z, y));
  // Two neon lines along both walls, and a word.
  scene.add(together(box(0, 1.52, -D + 0.12, W - 0.02, 0.022, 0.022), box(-W + 0.12, 1.52, 0, 0.022, 0.022, D - 0.02)), neon[1], { shadow: false });
  scene.add(together(box(0, 1.6, -D + 0.12, W - 0.02, 0.014, 0.018), box(-W + 0.12, 1.6, 0, 0.018, 0.014, D - 0.02)), neon[0], { shadow: false });
  written(scene, "PLAY", { at: [1.42, 1.68, -D + 0.125], size: 0.084, mat: neon[2] });
  scene.lamp([1.35, 1.75, -D + 0.7], { reach: 1.7, power: 1.2, group: 1, halo: 0.35 });
  scene.lamp([-W + 0.55, 1.5, 0.4], { reach: 1.7, power: 1.1, group: 1, halo: 0.25 });

  // ── the machines: five cabinets, each with its own game ──
  type Game = (u: number, v: number) => Paint;
  const dark = kit.mat("tube", { surface: "pine", gain: 0.55, glow: 0.3, group: 0, grain: 0 });
  /** What is on a screen, `u` and `v` from 0 to 1. */
  const games: Game[] = [
    // A road that runs to the horizon, with a car on it.
    (u, v) => { const w = 0.06 + 0.42 * (0.62 - v) / 0.62; if (v > 0.62) return flat(u - 0.7, v - 0.8) < 0.09 ? lit.yellow : { mat: lit.pink, tone: 0.75 }; const x = Math.abs(u - 0.5 - 0.1 * Math.sin(v * 5)); if (Math.abs(u - 0.5) < 0.09 && v > 0.1 && v < 0.24) return lit.red; return x < 0.02 && fract(1 / (0.75 - v)) < 0.5 ? lit.white : x < w ? dark : { mat: lit.green, tone: fract(1.6 / (0.75 - v)) < 0.5 ? 0.6 : 0.85 }; },
    // Rows of round creatures over a small ship.
    (u, v) => { const [i, j] = [fract(u * 5) - 0.5, fract(v * 5) - 0.5]; if (v > 0.42 && v < 0.98) return flat(i, j * 0.9) < 0.32 && !(Math.abs(Math.abs(i) - 0.14) < 0.07 && Math.abs(j) < 0.09) ? [lit.green, lit.blue, lit.pink][Math.floor(v * 5) % 3] : dark; return Math.abs(u - 0.42) < 0.13 - (v - 0.05) * 0.8 && v > 0.05 && v < 0.18 ? lit.white : Math.abs(u - 0.42) < 0.02 && v > 0.22 && v < 0.34 ? lit.yellow : dark; },
    // Hills and a jumper on platforms.
    (u, v) => { if (v < 0.14) return { mat: lit.green, tone: 0.8 }; if (Math.abs(v - 0.42) < 0.035 && u > 0.14 && u < 0.46) return lit.yellow; if (Math.abs(v - 0.62) < 0.035 && u > 0.58 && u < 0.9) return lit.yellow; if (Math.abs(u - 0.3) < 0.055 && v > 0.46 && v < 0.62) return v > 0.56 ? lit.white : lit.red; if (flat(u - 0.74, v - 0.76) < 0.05) return lit.yellow; return v < 0.14 + 0.16 * Math.abs(Math.sin(u * 7)) ? { mat: lit.blue, tone: 0.6 } : { mat: lit.blue, tone: 0.9 }; },
    // A maze.
    (u, v) => { const [i, j] = [Math.floor(u * 9), Math.floor(v * 9)]; if (flat(u - 0.61, v - 0.5) < 0.06) return lit.yellow; if (flat(u - 0.28, v - 0.72) < 0.055) return lit.pink; return i % 2 === 0 && j % 2 === 0 ? lit.blue : (i % 2 === 0 || j % 2 === 0) && shadeOf(i, j) > 0.42 ? { mat: lit.blue, tone: 0.8 } : flat(fract(u * 9) - 0.5, fract(v * 9) - 0.5) < 0.2 ? { mat: lit.white, tone: 0.8 } : dark; },
  ];
  /** An upright cabinet: sides that curve in, a lit name on top, a screen, buttons and a slot for coins. */
  const cabinet = (body: number, trim: number, game: Game): Thing => {
    const profile = (y: number, z: number) => { const front = y > 0.92 ? 0.16 : y > 0.62 ? 0.06 + (0.92 - y) * -0.1 : y > 0.5 ? 0.3 : 0.2; return Math.max(z - front, -0.26 - z, y - 1.12, -y); };
    return new Thing()
      .add(shape((x, y, z) => Math.max(profile(y, z), Math.abs(x) - 0.25) * 0.7, [0, 0.56, 0], 0.72), (x, y, z, nx, ny, nz) => {
        if (Math.abs(x) > 0.215) return Math.abs(nx) > 0.5 && fract((y + z) / 0.34) < 0.3 ? { mat: trim, tone: 1 } : { mat: body, tone: 1 };
        if (y > 0.93 && nz > 0.4) return shadeOf(Math.floor(x / 0.04), 4) > 0.24 && Math.abs(y - 1.02) < 0.04 ? { mat: body, tone: 0.9 } : lit.white;
        if (y > 0.5 && y < 0.64 && ny > 0.2) return black;
        if (y > 0.64 && y < 0.92) return black;
        if (y < 0.44 && y > 0.12 && nz > 0.4 && Math.abs(x) < 0.1) return Math.abs(Math.abs(x) - 0.05) < 0.016 && Math.abs(y - 0.33) < 0.035 ? lit.yellow : { mat: iron, tone: 1 };
        return { mat: body, tone: 0.92 };
      })
      .add(tipped(box(0, 0.785, 0.085, 0.19, 0.128, 0.014, 0.012), [0, 0.785, 0.085], [1, 0, 0], -0.12), (x, y) => game(clamp((x + 0.19) / 0.38, 0, 1), clamp((y - 0.657) / 0.256, 0, 1)), { shadow: false })
      .add(together(pole([-0.11, 0.6, 0.2], [-0.11, 0.67, 0.2], 0.012)), metal)
      .add(sphere(-0.11, 0.685, 0.2, 0.028), paints.red, { shadow: false })
      .add(together(...[0.02, 0.085, 0.15].map((x) => cylinder(x, 0.605, 0.2 - 0.03 * (x > 0.05 ? 1 : 0), 0.022, 0.014))), (x) => (x < 0.05 ? lit.yellow : x < 0.12 ? lit.blue : lit.pink), { shadow: false });
  };
  const row: [number, number, number, number, number][] = [[-1.02, paints.red, paints.yellow, 0, 0], [-0.38, paints.blue, paints.pink, 1, 0], [0.26, paints.yellow, paints.red, 2, 0], [0.9, paints.pink, paints.blue, 3, 0]];
  const machines = row.map(([x, body, trim, game], i) => {
    const at: Vec3 = [x, 0, -D + 0.42];
    const part = i === 1 ? scene.part({ pivot: at, axis: [0, 0, 1] }) : undefined;
    scene.put(cabinet(body, trim, games[game]), at, { size: 1.12, part });
    return part;
  });
  for (const x of [-0.7, 0.58]) scene.lamp([x, 0.95, -D + 1.0], { reach: 1.15, power: 0.95, halo: 0.2 });
  // Somebody plays on a stool.
  const stool = (x: number, z: number) => scene.put(new Thing().add(pole([0, 0, 0], [0, 0.26, 0], 0.02), metal).add(together(cylinder(0, 0.28, 0, 0.1, 0.025, 0.012), cylinder(0, 0.01, 0, 0.09, 0.01)), (_x, y) => (y > 0.1 ? paints.red : metal)), [x, 0, z]);
  stool(-0.38, -0.98);
  stool(0.9, -0.94);
  const P: Vec3 = [-0.38, 0.28, -0.98];
  const player = scene.part({ pivot: P, axis: [0, 0, 1], swing: 0.04, beats: 4 });
  scene.put(person(kit, { coat: paints.green, legs: "wood", hat: "cap", hatMat: "cloth", sits: true }), P, { yaw: Math.PI, size: 1.25, part: player });

  // ── a machine full of soft toys, with a claw above them ──
  const C: Vec3 = [-1.92, 0, -0.32];
  const [cw, cd] = [0.42, 0.42];
  const frame = without(box(C[0], 0.95, C[2], cw, 0.42, cd, 0.01), box(C[0], 0.95, C[2], cw - 0.05, 0.37, cd + 0.1), box(C[0], 0.95, C[2], cw + 0.1, 0.37, cd - 0.05), box(C[0], 0.92, C[2], cw - 0.05, 0.4, cd - 0.05));
  scene.add(frame, { mat: paints.pink, tone: 1 });
  scene.add(box(C[0], 0.29, C[2], cw, 0.29, cd, 0.015), (x, y, z, nx, ny) => (ny > 0.5 ? { mat: white, tone: 0.8 } : nx > 0.5 && Math.max(Math.abs(z - C[2] + 0.2) - 0.12, Math.abs(y - 0.2) - 0.1) < 0 ? black : Math.abs(y - 0.45) < 0.03 ? lit.yellow : Math.abs(y - 0.37) < 0.02 ? lit.blue : { mat: paints.pink, tone: fract((x + y + z + 9) / 0.22) < 0.5 ? 0.85 : 1.05 }));
  scene.add(box(C[0], 1.43, C[2], cw + 0.02, 0.09, cd + 0.02, 0.015), (_x, y, z, nx) => (nx > 0.5 && Math.abs(y - 1.43) < 0.055 ? (shadeOf(Math.floor(z / 0.05), 8) > 0.3 && Math.abs(y - 1.43) < 0.03 ? { mat: paints.pink, tone: 1 } : lit.white) : { mat: paints.pink, tone: 1 }));
  scene.lamp([C[0] + 0.1, 1.15, C[2]], { reach: 1.0, power: 1.15, halo: 0.2 });
  const toy = (mat: number, ears: boolean): Thing => new Thing().add(melted(0.03, sphere(0, 0.08, 0, 0.08), sphere(0, 0.19, 0.01, 0.066), ...(ears ? [sphere(-0.05, 0.25, 0, 0.028), sphere(0.05, 0.25, 0, 0.028)] : [ellipsoid(-0.03, 0.29, 0, 0.018, 0.06, 0.014), ellipsoid(0.03, 0.29, 0, 0.018, 0.06, 0.014)])), { mat, tone: 1.05 }).add(together(sphere(-0.025, 0.205, 0.064, 0.012), sphere(0.025, 0.205, 0.064, 0.012)), black, { shadow: false });
  const colours = [paints.yellow, paints.blue, white, paints.orange, paints.green, paints.red];
  // The claw hangs in front, over the toy it nearly wins you.
  const G: Vec3 = [C[0] - 0.02, 1.2, C[2] + 0.17];
  const prize = scene.part({ pivot: [G[0], 0.6, G[2]] });
  scene.put(toy(paints.pink, true), [G[0], 0.6, G[2]], { yaw: 0.5, size: 1.05, part: prize });
  for (let i = 0; i < 17; i++) {
    const [x, z] = [C[0] + 0.27 * (shadeOf(i, 1) * 2 - 1), C[2] + 0.29 * (shadeOf(i, 2) * 2 - 1)];
    if (flat(x - G[0], z - G[2]) > 0.17) scene.put(toy(colours[i % 6], i % 2 === 0), [x, 0.56 + 0.09 * shadeOf(i, 3), z], { yaw: 1.2 + 1.2 * (shadeOf(i, 5) - 0.5), size: 0.95 });
  }
  const claw = scene.part({ pivot: G, swing: 0.06, beats: 1, near: { reach: 0.42, at: [C[0] + 0.1, 0.98, C[2]], move: [0, -0.16, 0], stays: 0.4 } });
  const steel = kit.mat("steel", { surface: "snow", gain: 1.1, glow: 0.25, grain: 0 });
  const finger = (a: number): Shape => melted(0.01, capsule([Math.cos(a) * 0.035, -0.02, Math.sin(a) * 0.035], [Math.cos(a) * 0.12, -0.09, Math.sin(a) * 0.12], 0.018), capsule([Math.cos(a) * 0.12, -0.09, Math.sin(a) * 0.12], [Math.cos(a) * 0.07, -0.18, Math.sin(a) * 0.07], 0.016));
  scene.put(new Thing().add(pole([0, 0.02, 0], [0, 0.29, 0], 0.014), steel).add(cylinder(0, 0, 0, 0.058, 0.03, 0.01), paints.yellow).add(together(...[0.5, 2.594, 4.689].map(finger)), steel), G, { part: claw });
  scene.add(pole([G[0], G[1] - 0.02, G[2]], [G[0], 1.36, G[2]], 0.012), steel);
  scene.add(together(pole([C[0] + cw + 0.05, 0.56, C[2] + 0.12], [C[0] + cw + 0.05, 0.65, C[2] + 0.12], 0.012)), metal);
  scene.add(sphere(C[0] + cw + 0.05, 0.67, C[2] + 0.12, 0.03), paints.red);

  // ── an extra life that got out of its game ──
  const life = { r: kit.mat("life", { surface: "cloth", gain: 0.95, glow: 0.7, grain: 0 }), w: kit.mat("life white", { surface: "snow", gain: 0.95, glow: 0.68, grain: 0 }), d: kit.mat("life dark", { surface: "cloth", gain: 0.6, glow: 0.6, grain: 0 }) };
  const heart = new Thing();
  picture(heart, [" rr rr ", "rwwrrrr", "rwrrrrd", "rrrrrrd", " rrrrd ", "  rrd  ", "   d   "], [0, 0, 0.02], life, { size: 0.058, n: 3 });
  const feathers = ["  www", " wwww", "wwwww", "wwww ", " ww  "];
  const wingOf = (side: number): Thing => {
    const wing = new Thing();
    picture(wing, side > 0 ? feathers : feathers.map((row) => [...row].reverse().join("")), [side * 0.145, 0.06, 0], life, { size: 0.058, n: 3 });
    return wing;
  };
  flies(scene, { body: heart, wing: wingOf, shoulder: [0.16, 0.05, 0] }, [-0.95, 0.62, 1.7], { yaw: 0.56, turns: false, flaps: 0.42, beats: 18, from: [-1.9, 0.75, 1.75], to: [1.75, 2.3, 1.8], speed: 1.25, strolls: 9 });

  // ── air hockey ──
  const T: Vec3 = [1.12, 0.5, 0.72];
  scene.add(together(box(T[0], 0.2, T[2] - 0.42, 0.3, 0.2, 0.06, 0.01), box(T[0], 0.2, T[2] + 0.42, 0.3, 0.2, 0.06, 0.01)), black);
  scene.add(box(T[0], 0.44, T[2], 0.48, 0.06, 0.78, 0.03), { mat: paints.blue, tone: 1.05 });
  scene.add(without(box(T[0], 0.525, T[2], 0.48, 0.04, 0.78, 0.02), box(T[0], 0.56, T[2], 0.425, 0.05, 0.725)), { mat: paints.yellow, tone: 1 });
  scene.add(box(T[0], 0.505, T[2], 0.43, 0.008, 0.73), (x, _y, z) => { const [u, v] = [x - T[0], z - T[2]]; if (Math.abs(v) < 0.018 || Math.abs(flat(u, v) - 0.16) < 0.018) return paints.red; if (Math.abs(flat(u, Math.abs(v) - 0.72) - 0.2) < 0.018) return paints.red; if (Math.abs(Math.abs(v) - 0.4) < 0.014) return paints.blue; return { mat: white, tone: 1 }; }, { shadow: false });
  scene.add(tipped(box(T[0] - 0.62, 1.06, T[2], 0.02, 0.12, 0.3, 0.015), [T[0] - 0.62, 1.06, T[2]], [0, 0, 1], 0), (_x, y, z, nx) => { const v = z - T[2]; const digit = Math.max(Math.abs(Math.abs(v) - 0.13) - 0.06, Math.abs(y - 1.06) - 0.07); return nx > 0.5 && digit < 0 ? (digit > -0.022 || Math.abs(y - 1.06) < 0.012 ? (v < 0 ? lit.red : lit.blue) : black) : black; });
  scene.add(pole([T[0] - 0.62, 0, T[2]], [T[0] - 0.62, 0.95, T[2]], 0.022), metal);
  const puck = scene.part({ pivot: [T[0] - 0.12, 0.53, T[2] + 0.3], near: { reach: 0.4, at: [T[0], 0.58, T[2]], move: [0.12, 0, -0.3] } });
  scene.add(cylinder(T[0] - 0.12, 0.53, T[2] + 0.3, 0.055, 0.014, 0.005), paints.red, { part: puck });
  const bats = [[0.05, 0.56], [-0.04, -0.52]].map(([x, z], i) => {
    const at: Vec3 = [T[0] + x, 0.54, T[2] + z];
    const part = scene.part({ pivot: at, move: [0.05, 0, 0], beats: 3, start: i * 2 });
    scene.add(together(cylinder(at[0], at[1], at[2], 0.075, 0.022, 0.01), cylinder(at[0], at[1] + 0.05, at[2], 0.03, 0.035, 0.01)), i ? paints.green : paints.orange, { part });
    return part;
  });
  scene.put(person(kit, { coat: "roof", legs: "pine", hat: "none" }).add(ellipsoid(0, 0.41, -0.01, 0.063, 0.036, 0.063), kit.mat("wood")), [T[0] + 0.04, 0, T[2] + 0.98], { yaw: Math.PI, size: 1.35 });

  // ── a machine that pays out, a rack of prizes, a bin, a cat on the warm top of a cabinet ──
  const J: Vec3 = [-1.62, 0, 1.12];
  const slot = scene.part({ pivot: J, axis: [0, 0, 1], near: { reach: 0.36, at: [J[0], 0.5, J[2]], wakes: true }, swing: 0.035, beats: 40 });
  scene.put(new Thing().add(box(0, 0.42, 0, 0.24, 0.42, 0.18, 0.05), (x, y, z) => { if (z > 0.16 && Math.abs(y - 0.52) < 0.09 && Math.abs(x) < 0.17) return Math.abs(fract((x + 0.17) / 0.1134) - 0.5) > 0.42 ? black : flat(fract((x + 0.17) / 0.1134) - 0.5, (y - 0.52) / 0.1134) < 0.3 ? [lit.red, lit.yellow, lit.green][Math.floor((x + 0.17) / 0.1134)] : lit.white; if (z > 0.16 && y > 0.68) return fract((x + 0.5) / 0.08) < 0.5 ? lit.yellow : lit.red; if (z > 0.16 && y < 0.22 && y > 0.1 && Math.abs(x) < 0.14) return black; return { mat: paints.yellow, tone: 0.95 }; }).add(together(capsule([0.25, 0.4, 0], [0.33, 0.62, 0], 0.018)), metal).add(sphere(0.335, 0.645, 0, 0.036), paints.red).add(sphere(0, 0.88, 0, 0.06), lit.red, { shadow: false }), J, { yaw: 1.0, size: 1.1, part: slot });
  scene.put(kit.cat("black", { curled: true }), [0.26, 1.26, -D + 0.36], { yaw: 0.2 });
  scene.put(new Thing().add(without(cylinder(0, 0.16, 0, 0.12, 0.16, 0.01), cylinder(0, 0.26, 0, 0.1, 0.12)), { mat: metal, tone: 0.9 }), [2.2, 0, -1.55]);
  for (let i = 0; i < 40; i++) { const [x, z] = [-1.2 + 0.5 * shadeOf(i, 1) + 0.6 * shadeOf(i, 7), 1.15 + 0.5 * shadeOf(i, 2)]; if (i < 9) scene.add(cylinder(x, 0.008, z, 0.026, 0.008), paints.yellow, { shadow: false }); }

  const winner = scene.burst({ at: [J[0] + 0.24, 0.32, J[2] + 0.14], count: 150, mat: [paints.yellow, lit.yellow], r: 0.034, speed: 1.5, gravity: 2.4, seconds: 1.35, spread: 0.6, way: [0.75, 0.9, 0.5], wide: 0.05 });
  const cheer = scene.burst({ at: [G[0], 1.0, G[2] + 0.2], count: 60, mat: [lit.yellow, lit.pink, lit.white], r: 0.03, speed: 0.9, gravity: 0.6, seconds: 1.4, ball: true, wide: 0.08, light: [1, 1, 0, 0] });
  const pixels = scene.burst({ at: [-0.38, 0.95, -D + 0.62], count: 80, mat: [lit.green, lit.blue, lit.pink, lit.yellow], r: 0.036, speed: 1.0, gravity: 0.5, seconds: 1.3, spread: 0.9, way: [0, 0.7, 1], wide: 0.12, light: [1, 1, 0, 0] });
  const clack = scene.burst({ at: [T[0] - 0.05, 0.58, T[2] - 0.42], count: 26, mat: [lit.white, lit.yellow], r: 0.022, speed: 1.0, gravity: 1.4, seconds: 0.6, spread: 1, light: [1, 1, 0, 0] });
  scene.spot("Drop the claw", [C[0] + 0.1, 0.98, C[2]], 0.42, act.go(claw, 5, { move: [0, -0.3, 0] }), act.go(prize, 5, { move: [0, 0.3, 0], after: 3.1 }), act.burst(cheer, 4.8));
  scene.spot("Beat the high score", [-0.38, 0.85, -D + 0.6], 0.4, act.swing(machines[1]!, 1.2, { turn: 0.05 }), act.hop(player, 0.5, 0.14), act.hop(player, 0.5, 0.14, { after: 0.6 }), act.burst(pixels), act.burst(pixels, 0.6));
  scene.spot("Hit the puck", [T[0], 0.58, T[2]], 0.5, act.go(puck, 2.6, { move: [0.16, 0, -0.76] }), act.bow(puck, 0.9, [0.24, 0, 0]), act.swing(bats[0], 0.7, { move: [-0.12, 0, -0.14] }), act.swing(bats[1], 0.7, { move: [0.1, 0, 0.12], after: 0.85 }), act.burst(clack, 0.95));
  scene.spot("Win the jackpot", [J[0], 0.5, J[2]], 0.36, act.swing(slot, 1.6, { turn: 0.06 }), act.burst(winner, 0.2), act.burst(winner, 0.7), act.burst(winner, 1.25));
  scene.spot("Switch the neon", [1.42, 1.85, -D + 0.15], 0.45, act.lamps(1));
  scene.spot("Switch the machines", [0.9, 0.85, -D + 0.6], 0.34, act.lamps(0));
  return scene;
}
