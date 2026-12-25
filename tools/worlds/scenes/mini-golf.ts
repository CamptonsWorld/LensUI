import { awayFrom, pathOf, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import type { WorldAct } from "../../../src/studio/backdrop/engine/world-file";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { birdOf, flies } from "../wings";

export function miniGolf(): Scene {
  const scene = new Scene("mini-golf", "Mini golf", { rock: "#8B8796", grass: "#5CC25F", wall: "#FBE8C6", roof: "#F0563C", wood: "#B47A4A", water: "#38B6D8", light: "#FFD35C", pine: "#2F7D55", cloth: "#E5405A", bloom: "#FF93B8", metal: "#B4B8C8", snow: "#FFFDF6" });
  scene.about = "One lane round a pond. The ball has to pass under the windmill, and the crocodile hopes it doesn't.";
  scene.words = "minigolf crazy sport game summer alligator bird";
  scene.view = { yaw: 0.42, pitch: 0.52, distance: 17, target: [0, 0.12, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("look-riso-bloom");
  const kit = new Kit(scene, 18);
  const [red, white, blue, yellow, wood, steel, leaf, pink, black, stone] = [kit.mat("cloth"), kit.mat("white"), kit.mat("water"), kit.mat("brass", { gain: 1.05 }), kit.mat("wood"), kit.mat("metal", { gain: 1.2 }), kit.mat("leaf"), kit.mat("bloom"), kit.mat("black"), kit.mat("stone")];
  const felt = kit.mat("felt", { surface: "grass", gain: 1.12, grain: 0.05 });

  // ── the way of a good putt decides where the lane lies ──
  const R = 0.082;
  const S: Vec3 = [-1.5, R, 1.32];
  const E: Vec3 = [1.42, 0, 0.72];
  const ball = scene.part({ pivot: S, axis: [1, 0, 0] });
  const PUTT = 7.4;
  const out = PUTT * 0.38;
  const DROP = 0.34;
  const putt: WorldAct[] = [act.go(ball, PUTT, { move: [E[0] - S[0], -DROP, E[2] - S[2]] }), act.bow(ball, out, [0, 0, -1.98]), act.bow(ball, out * 1.5, [0, DROP, 0]), act.bow(ball, out * 0.9, [0, -DROP * 0.33, 0])];
  const away = awayFrom(pathOf(scene, ball, S, putt, [0, out], 120), 0.6);
  const LANE = 0.3;
  const POND: Vec3 = [-0.02, 0, 0.62];
  const pond = (x: number, z: number) => (flat((x - POND[0]) / 0.86, (z - POND[2]) / 0.6) - 1) * 0.62 + 0.03 * Math.sin(Math.atan2(z - POND[2], x - POND[0]) * 5);
  const hole = (x: number, z: number) => flat(x - E[0], z - E[2]) - 0.115;

  const [W, D] = [2.36, 1.92];
  const corner = (x: number, z: number) => { const [a, b] = [Math.max(0, Math.abs(x) - W + 0.5), Math.max(0, Math.abs(z) - D + 0.5)]; return Math.max(flat(a, b) - 0.5, Math.abs(x) - W, Math.abs(z) - D); };
  scene.add(shape((x, y, z) => Math.max(corner(x, z), y - (away(x, z) < LANE ? 0 : 0.012 + 0.02 * Math.sin(x * 3) * Math.cos(z * 2.6)), -0.46 - y, (pond(x, z) < 0.12 ? Math.min(1, (0.12 - pond(x, z)) * 2) * 0.13 + y : -9) > 0 && pond(x, z) < 0 ? y + 0.13 : -9, y > -0.36 ? -hole(x, z) : -9) * 0.8, [0, -0.22, 0], 3.05), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return hole(x, z) < 0.03 ? black : y > -0.08 ? { mat: leaf, tone: 0.85 } : pond(x, z) < 0.08 ? { mat: stone, tone: 0.8 } : { mat: kit.mat("soil"), tone: 0.85 + 0.35 * noise(x * 6, y * 8, z * 6) };
    const d = away(x, z);
    if (d < LANE) {
      if (hole(x, z) < 0.035) return white;
      if (flat(x - S[0], z - S[2]) < 0.045 || (Math.abs(z - S[2] + 0.18) < 0.016 && Math.abs(x - S[0]) < 0.22)) return white;
      return { mat: felt, tone: fract((x + z) / 0.36) < 0.5 ? 0.96 : 1.08 };
    }
    if (pond(x, z) < 0.09) return { mat: kit.mat("sand"), tone: 0.95 };
    return { mat: leaf, tone: 0.86 + 0.24 * noise(x * 3, 2, z * 3) };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(away(x, z) - LANE - 0.035) - 0.034, y - 0.085, -0.02 - y), [0, 0, 0.2], 2.6), (x, _y, z, _nx, ny) => (ny > 0.6 ? { mat: red, tone: 1.06 } : fract((x * 1.1 + z) / 0.3) < 0.5 ? white : { mat: red, tone: 0.95 }));
  kit.pool((x, z) => pond(x, z), -0.035, [POND[0], POND[2]], 1.05);
  scene.add(sphere(...S, R), { mat: kit.mat("ball", { surface: "snow", gain: 1.15, glow: 0.4 }), tone: 1 }, { part: ball });

  // ── the windmill over the far bend, with a tunnel for the ball ──
  const M: Vec3 = [-0.04, 0, S[2] - 1.98 - 0.3];
  scene.add(without(shape((x, y, z) => { const w = 0.4 - 0.15 * clamp(y / 1.2, 0, 1); return Math.max(Math.abs(x - M[0]) - w + 0.04, Math.abs(z - M[2]) - w, y - 1.2, -y) * 0.92; }, [M[0], 0.6, M[2]], 0.85), box(M[0], 0.1, M[2], 0.6, 0.2, 0.29, 0.03), tipped(cylinder(M[0], 0.28, M[2], 0.24, 0.6), [M[0], 0.28, M[2]], [0, 0, 1], Math.PI / 2)), (x, y, _z, _nx, _ny, nz) => {
    if (nz > 0.5) { const u = x - M[0]; if (Math.abs(u) < 0.075 && Math.abs(y - 0.28) < 0.17) return Math.abs(u) < 0.012 ? { mat: wood, tone: 0.6 } : blue; if (flat(u, y - 0.66) < 0.085) return flat(u, y - 0.66) < 0.06 ? kit.mat("lit") : wood; }
    return { mat: fract(y / 0.24) < 0.5 ? white : red, tone: 1 };
  });
  scene.add(cone(M[0], 1.38, M[2], 0.36, 0.02, 0.19), (_x, y) => ({ mat: blue, tone: fract(y / 0.08) < 0.25 ? 0.7 : 1 }));
  const hub: Vec3 = [M[0], 1.06, M[2] + 0.36];
  const sails = scene.part({ pivot: hub, axis: [0, 0, 1], turns: -2 });
  scene.add(sphere(...hub, 0.06), yellow, { part: sails });
  for (let i = 0; i < 4; i++) scene.add(tipped(together(pole([hub[0], hub[1], hub[2]], [hub[0], hub[1] + 0.72, hub[2]], 0.022), box(hub[0] + 0.085, hub[1] + 0.44, hub[2] + 0.005, 0.075, 0.27, 0.013)), hub, [0, 0, 1], (i * Math.PI) / 2 + 0.4), [white, yellow, white, yellow][i], { part: sails });

  // ── the crocodile in the pond: its upper jaw moves ──
  const C: Vec3 = [-0.02, -0.05, 0.66];
  const green = kit.mat("croc", { surface: "pine", gain: 1.35 });
  const scales = (x: number, y: number, z: number): Paint => ({ mat: green, tone: 0.85 + 0.35 * noise(x * 15, y * 15, z * 15) });
  scene.add(melted(0.05, ellipsoid(C[0] - 0.34, C[1] + 0.05, C[2] - 0.02, 0.36, 0.13, 0.17), capsule([C[0] - 0.6, C[1] + 0.04, C[2]], [C[0] - 0.74, C[1] + 0.02, C[2] - 0.2], 0.05), box(C[0] + 0.2, C[1] + 0.05, C[2], 0.26, 0.045, 0.115, 0.03)), scales);
  for (let i = 0; i < 6; i++) scene.add(cone(C[0] - 0.62 + i * 0.12, C[1] + 0.19 - 0.04 * Math.abs(i - 3) * 0.5, C[2] - 0.02, 0.045, 0.006, 0.05), { mat: green, tone: 0.75 });
  const hinge: Vec3 = [C[0] - 0.05, C[1] + 0.12, C[2]];
  const jaw = scene.part({ pivot: hinge, axis: [0, 0, 1], swing: 0.05, beats: 2, near: { reach: 0.5, at: [C[0] + 0.16, 0.14, C[2]], turn: 0.3, stays: 0.5 } });
  const gape = (s: ReturnType<typeof box>) => tipped(s, hinge, [0, 0, 1], 0.34);
  scene.add(gape(melted(0.03, box(C[0] + 0.21, C[1] + 0.17, C[2], 0.27, 0.045, 0.11, 0.03), sphere(C[0] + 0.44, C[1] + 0.21, C[2] - 0.05, 0.036), sphere(C[0] + 0.44, C[1] + 0.21, C[2] + 0.05, 0.036))), (x, y, z, _nx, ny) => (ny < -0.5 ? { mat: pink, tone: 0.95 } : scales(x, y, z)), { part: jaw });
  scene.add(gape(together(...[-1, 1].map((s) => sphere(C[0] - 0.0, C[1] + 0.25, C[2] + s * 0.075, 0.056)))), (x, y) => (x > C[0] + 0.02 && y > C[1] + 0.2 && y < C[1] + 0.36 ? black : white), { part: jaw });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { scene.add(gape(cone(C[0] + 0.12 + i * 0.08, C[1] + 0.105, C[2] + s * 0.095, 0.006, 0.02, 0.026)), white, { part: jaw }); scene.add(cone(C[0] + 0.1 + i * 0.08, C[1] + 0.115, C[2] + s * 0.095, 0.02, 0.006, 0.026), white); }

  // ── who plays: one takes aim, one waits, and a second ball that will not go well ──
  const golfer = scene.part({ pivot: [S[0] - 0.34, 0, S[2]], axis: [0, 1, 0] });
  scene.watches(golfer, [S[0] - 0.34, 0, S[2]], 1.5, 0.5);
  scene.put(person(kit, { coat: "brass", legs: "water", hat: "cap", hatMat: "white" }), [S[0] - 0.34, 0, S[2]], { yaw: 1.5, size: 1.4, part: golfer });
  scene.add(together(pole([S[0] - 0.2, 0.36, S[2] + 0.04], [S[0] - 0.09, 0.05, S[2] + 0.09], 0.017), box(S[0] - 0.08, 0.05, S[2] + 0.06, 0.02, 0.026, 0.06)), steel, { part: golfer });
  const S2: Vec3 = [-0.56, 0.09, 1.68];
  scene.put(person(kit, { coat: "bloom", legs: "white", hat: "straw", hatMat: "wall" }), [S2[0] - 0.24, 0, S2[2] + 0.02], { yaw: 1.2, size: 1.35, looks: 0.6 });
  const stray = scene.part({ pivot: S2 });
  scene.add(sphere(...S2, R * 0.95), { mat: kit.mat("blue ball", { surface: "water", gain: 1.15, glow: 0.25 }), tone: 1 }, { part: stray });

  // ── the flag, a mole, two flamingos, a fountain, trees and lights ──
  const flagPart = scene.part({ pivot: E, axis: [0, 1, 0], near: { reach: 0.36, at: [E[0] + 0.08, 0.7, E[2]], move: [0, 0.08, 0], turn: 0.6 } });
  scene.add(pole([E[0], -0.2, E[2]], [E[0], 0.86, E[2]], 0.018), white, { part: flagPart });
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.72) - 0.13 * (1 - (x - E[0]) / 0.34), E[0] - x, Math.abs(z - E[2]) - 0.014) * 0.85, [E[0] + 0.15, 0.72, E[2]], 0.22), red, { part: flagPart });
  const H: Vec3 = [1.72, 0.02, -1.2];
  scene.add(without(ellipsoid(H[0], H[1], H[2], 0.26, 0.09, 0.24), cylinder(H[0], H[1] + 0.1, H[2], 0.12, 0.12)), { mat: kit.mat("soil"), tone: 1.15 });
  const mole = scene.part({ pivot: [H[0], -0.12, H[2]], shown: [0, 0.27, 0], near: { reach: 0.4, at: [H[0], 0.1, H[2]], move: [0, 0.14, 0], stays: 1 } });
  scene.put(new Thing().add(melted(0.03, sphere(0, 0.03, 0, 0.1), cylinder(0, -0.08, 0, 0.095, 0.09, 0.02)), { mat: kit.mat("dark"), tone: 1.3 }).add(sphere(0, 0.03, 0.105, 0.03), pink).add(together(sphere(-0.045, 0.07, 0.082, 0.014), sphere(0.045, 0.07, 0.082, 0.014)), white, { shadow: false }).add(together(ellipsoid(-0.1, -0.02, 0.06, 0.03, 0.022, 0.04), ellipsoid(0.1, -0.02, 0.06, 0.03, 0.022, 0.04)), pink), [H[0], -0.13, H[2]], { yaw: 0.3, part: mole });
  const birds = [[-0.62, 0.36, 0.5], [-0.52, 0.86, 0.9]].map(([x, z, yaw], i) => {
    const part = scene.part({ pivot: [x, 0.0, z], axis: [0, 1, 0], swing: 0.12, beats: 1 + i });
    scene.put(new Thing().add(pole([0, -0.08, 0], [0, 0.3, 0], 0.013), { mat: pink, tone: 0.8 }).add(melted(0.03, ellipsoid(0, 0.36, 0, 0.065, 0.07, 0.12), capsule([0, 0.38, 0.09], [0, 0.5, 0.13], 0.022), capsule([0, 0.5, 0.13], [0, 0.62, 0.09], 0.021), sphere(0, 0.63, 0.12, 0.036)), { mat: kit.mat("flamingo", { surface: "bloom", gain: 1.05, glow: 0.12 }), tone: 1 }).add(capsule([0, 0.625, 0.15], [0, 0.59, 0.19], 0.016), black), [x, 0, z], { yaw, size: 1.1, part, looks: 1.1 });
    return part;
  });
  // ── a magpie that has found a ball ──
  const [pied, shine] = [kit.mat("pied", { surface: "snow", gain: 1, glow: 0.5, grain: 0.03 }), kit.mat("shine", { surface: "water", gain: 0.62, glow: 0.12 })];
  const thief = birdOf(kit, { coat: "black", belly: pied, wing: pied, tips: shine, beak: "black", tail: "long" });
  thief.body.add(sphere(0, 0.035, 0.29, 0.042), white, { shadow: false });
  flies(scene, thief, [-0.9, 1.5, 0.9], { yaw: 1.2, size: 1.1, from: [-2.3, 0.6, 1.75], to: [2.3, 1.9, 1.8], speed: 1.8, strolls: 9 });

  const F: Vec3 = [0.3, 0, 1.6];
  scene.add(without(cylinder(F[0], 0.06, F[2], 0.26, 0.08, 0.03), cylinder(F[0], 0.13, F[2], 0.21, 0.06)), stone);
  scene.add(cylinder(F[0], 0.09, F[2], 0.21, 0.012), blue);
  scene.add(together(cylinder(F[0], 0.18, F[2], 0.035, 0.12), cylinder(F[0], 0.29, F[2], 0.11, 0.018, 0.01)), stone);
  const jet = kit.mat("jet", { surface: "snow", gain: 1.1, glow: 0.4, soft: true });
  for (let i = 0; i < 70; i++) scene.disc({ at: [F[0], 0.31, F[2]], faces: [Math.cos(i * 2.4) * 0.35, 1, Math.sin(i * 2.4) * 0.35], r: 0.022, mat: jet, moves: 7, start: fract(i * 0.618), tone: 1 });
  for (const [x, z, h] of [[-2.05, -1.05, 0.9], [-1.86, -1.5, 0.7], [2.12, 0.74, 0.5], [2.1, 1.55, 0.5]] as const) scene.put(kit.pine(h, h * 0.4), [x, 0, z]);
  for (const [x, z, h] of [[-2.05, 0.3, 0.42], [-1.96, 0.58, 0.28], [0.72, 1.62, 0.3]] as const) scene.put(kit.mushroom(h, h * 0.62, { cap: "cloth", dots: "white" }), [x, 0, z]);
  scene.put(kit.sign(0.5, 0.3, { lines: 2 }), [-2.06, 0, 1.6], { yaw: 0.5 });
  for (const [x, z] of [[-2.1, 1.0], [-0.72, -1.72], [0.78, -1.72], [2.12, 0.2]] as const) scene.add(pole([x, 0, z], [x, 0.86, z], 0.024), { mat: wood, tone: 0.9 });
  const lamps: Vec3[] = [[-2.1, 0.86, 1.0], [-0.72, 0.86, -1.72], [0.78, 0.86, -1.72], [2.12, 0.86, 0.2]];
  scene.put(kit.string(lamps[1], lamps[2], 9, { sag: 0.12, lights: "lit" }));
  scene.put(kit.string(lamps[2], lamps[3], 12, { sag: 0.16, lights: "lit" }));
  scene.put(kit.string(lamps[0], lamps[1], 15, { sag: 0.2, lights: "lit" }));
  for (const at of [lamps[1], lamps[2], lamps[3], lamps[0]]) scene.lamp([at[0] * 0.92, 0.7, at[2] * 0.92], { reach: 1.5, power: 0.8, group: 0 });

  const splash = scene.burst({ at: [POND[0] + 0.52, 0.0, POND[2] + 0.02], count: 90, mat: [kit.mat("splash"), jet], r: 0.036, speed: 1.5, gravity: 2.4, seconds: 1.1, spread: 0.9, wide: 0.08, light: [1, 1, 0, 0] });
  const party = scene.burst({ at: [E[0], 0.3, E[2]], count: 130, mat: [kit.mat("confetti", { surface: "light", gain: 1.1, glow: 0.4 }), kit.mat("confetti pink", { surface: "bloom", gain: 1.1, glow: 0.4 }), kit.mat("confetti blue", { surface: "water", gain: 1.2, glow: 0.4 })], r: 0.034, speed: 1.7, gravity: 1.7, seconds: 1.9, spread: 0.8, wide: 0.05, light: [1, 1, 0, 0] });
  const spray = scene.burst({ at: [F[0], 0.32, F[2]], count: 160, mat: [jet, kit.mat("splash")], r: 0.032, speed: 1.75, gravity: 2.1, seconds: 1.6, spread: 0.35, wide: 0.02, light: [1, 1, 0, 0] });
  const soil = scene.burst({ at: [H[0], 0.1, H[2]], count: 40, mat: kit.mat("soil"), r: 0.03, speed: 1, gravity: 2.2, seconds: 0.9, spread: 1, wide: 0.08 });
  scene.spot("Putt the ball", [S[0], 0.12, S[2]], 0.34, act.swing(golfer, 1, { turn: 0.5 }), ...putt, act.burst(party, out * 1.12));
  scene.spot("Putt into the water", [S2[0] - 0.05, 0.2, S2[2]], 0.3, act.go(stray, 4.4, { move: [POND[0] + 0.52 - S2[0], -0.36, POND[2] - S2[2]] }), act.bow(stray, 1.9, [0, 0.95, 0]), act.burst(splash, 1.25), act.swing(jaw, 1.8, { turn: 0.4, after: 1.3 }), ...birds.map((b) => act.hop(b, 0.5, 0.14, { after: 1.35 })));
  scene.spot("Spin the windmill", hub, 0.42, act.spin(sails, 3, -3));
  scene.spot("Feed the crocodile", [C[0] + 0.16, 0.14, C[2]], 0.34, act.go(jaw, 1.2, { turn: 0.5 }), act.go(jaw, 1.2, { turn: 0.5, after: 1.2 }), act.burst(splash, 1.05));
  scene.spot("Ask the flamingos to dance", [-0.57, 0.42, 0.6], 0.34, act.spin(birds[0], 1.6, 2), act.spin(birds[1], 1.6, -2), ...birds.flatMap((b, i) => [0.1, 0.6, 1.1].map((t) => act.hop(b, 0.45, 0.13, { after: t + i * 0.22 }))));
  scene.spot("Wake the mole", [H[0], 0.12, H[2]], 0.32, act.go(mole, 3.2, { move: [0, 0.27, 0] }), act.burst(soil), act.swing(mole, 1.2, { turn: 0.7, after: 1.0 }));
  scene.spot("Turn up the fountain", [F[0], 0.3, F[2]], 0.3, act.burst(spray), act.burst(spray, 1.6));
  scene.spot("Pull out the flag", [E[0] + 0.08, 0.7, E[2]], 0.3, act.go(flagPart, 2.6, { move: [0, 0.5, 0], turn: 3.14 }));
  scene.spot("Switch the fairy lights", [0.05, 0.86, -1.72], 0.36, act.lamps(0));
  return scene;
}
