import { burstOf, gear, leaning, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, step, tipped, together, without, type Shape, type Vec3 } from "../shapes";

/** Everything in front of this is cut away. */
const CUT = 0.13;
const SEABED = -1.16;
const [LOW, MID] = [-0.5, 0.05];
/** Where one room ends and the next begins. */
const [ENGINE, BUNKS, BRIDGE, POOL] = [-0.86, -0.1, 0.92, 0.6];
const NOTE = ["0011", "0010", "0010", "1110", "1110"];

/** How thick the boat is, from the stern to the bow. */
const girth = (x: number) => 0.78 * (0.2 + 0.8 * step(-2.1, -0.75, x)) * Math.sqrt(clamp(1 - clamp((x - 0.95) / 1.05, 0, 1) ** 2.3, 0.0004, 1));

export function submarine(): Scene {
  const scene = new Scene("submarine", "Inside the submarine", { rock: "#4F6FA6", grass: "#46C79A", wall: "#FFD6AC", roof: "#FF7A3C", wood: "#A8683F", water: "#37B6F2", light: "#FFD45E", pine: "#1F7F86", cloth: "#E23B44", bloom: "#FF7FB0", metal: "#9DB2CF", snow: "#FFF6E6" });
  scene.about = "A submarine cut open from end to end, where everybody on board carries on as if nothing happened.";
  scene.words = "sub boat underwater ocean sea cutaway engine captain periscope diver sailor cook organ duck fish ray crew rooms treasure";
  scene.view = { yaw: 0.2, pitch: 0.2, distance: 17, target: [0, -0.03, 0] };
  scene.light = "night";
  scene.key = [-0.3, 0.8, 0.52];
  scene.lampColour = "#FFE2B0";
  scene.air.rise = [1.25, 0.62, 2.1, 1.4];
  scene.sky = skyLike("light-cold-beam", { stops: ["#04183E", "#0A3A74", "#1373B4", "#4CC0E0", "#D6FAF4"], handles: [{ x: 0.24, y: 0.02 }, { x: 0.62, y: 0.98 }] });
  const kit = new Kit(scene, 2086);
  const [red, orange, gold, white, black, wood, steel, blue, green, pink, skin, sand, stone, glow, teal, lit] = [kit.mat("cloth", { glow: 0.4 }), kit.mat("roof", { glow: 0.45 }), kit.mat("gold", { surface: "light", gain: 0.92, glow: 0.45 }), kit.mat("white", { glow: 0.5 }), kit.mat("black"), kit.mat("wood", { glow: 0.42 }), kit.mat("metal", { glow: 0.42 }), kit.mat("blue", { surface: "water", gain: 0.85, glow: 0.42 }), kit.mat("grass", { glow: 0.42 }), kit.mat("bloom", { glow: 0.5 }), kit.mat("skin", { surface: "wall", gain: 1.03, glow: 0.7 }), kit.mat("sand", { glow: 0.55 }), kit.mat("stone", { glow: 0.34 }), kit.mat("glow"), kit.mat("pine", { gain: 1.1, glow: 0.42 }), kit.mat("lit")];
  const sea = kit.mat("sea", { surface: "water", gain: 1.1, glow: 0.95 });
  const rim = kit.mat("rim", { surface: "snow", gain: 1.04, glow: 1 });
  const plum = kit.mat("plum", { surface: "bloom", gain: 0.62, glow: 0.42 });
  const fire = kit.mat("furnace", { surface: "roof", gain: 1.2, glow: 1 });

  // ── the hull, cut open along its length ──
  const skinOf = (x: number, y: number, z: number, grow: number) => Math.max((flat(y, z) - girth(x) - grow) * 0.72, -2.1 - grow - x, x - 2 - grow);
  const inside = (s: Shape): Shape => shape((x, y, z) => Math.max(s.dist(x, y, z), skinOf(x, y, z, -0.055), z - CUT), s.centre, s.reach);
  const HATCH: Vec3 = [0.26, LOW, -0.1];
  const TUBE: Vec3 = [1.2, -0.27, -0.08];
  const openings = together(cylinder(HATCH[0], -0.62, HATCH[2], 0.15, 0.2), tipped(cylinder(1.8, TUBE[1], TUBE[2], 0.125, 0.4), [1.8, TUBE[1], TUBE[2]], [0, 0, 1], Math.PI / 2));
  const wallOf = (x: number, y: number) => {
    if (x < ENGINE) return { mat: teal, tone: fract((y + 9) / 0.2) < 0.12 ? 0.7 : 0.86 };
    if (y > MID) {
      if (x < BUNKS) return { mat: green, tone: fract((x + 9) / 0.13) < 0.5 ? 0.86 : 0.98 };
      if (x < BRIDGE) return y < MID + 0.2 ? { mat: wood, tone: fract((x + 9) / 0.12) < 0.14 ? 0.7 : 1.05 } : { mat: plum, tone: fract((x + y + 9) / 0.16) < 0.5 ? 0.9 : 1 };
      return { mat: red, tone: fract((x + 9) / 0.12) < 0.5 ? 0.78 : 0.92 };
    }
    if (x < BUNKS) return fract((x + 9) / 0.12) < 0.14 || fract((y + 9) / 0.12) < 0.14 ? { mat: white, tone: 0.72 } : { mat: gold, tone: 0.95 };
    if (x < POOL) return { mat: blue, tone: fract((x + 9) / 0.14) < 0.12 || fract((y + 9) / 0.14) < 0.12 ? 0.78 : 1 };
    return { mat: steel, tone: 0.72 };
  };
  const ports: [number, number, number][] = [[-1.34, 0.36, 0.1], [0.72, 0.42, 0.1], [1.74, 0.17, 0.17]];
  scene.add(without(shape((x, y, z) => Math.max(skinOf(x, y, z, 0), -skinOf(x, y, z, -0.075), z - CUT), [0, 0, -0.3], 2.25), openings), (x, y, z, _nx, _ny, nz) => {
    if (z > CUT - 0.03 && nz > 0.4) return { mat: rim, tone: 1 };
    if (flat(y, z) < girth(x) - 0.045) {
      const at = ports.map(([px, py, r]) => flat(x - px, y - py) / r).sort((a, b) => a - b)[0];
      return at < 0.74 ? { mat: sea, tone: 0.9 + 0.2 * noise(x * 5, y * 5, 1) } : at < 1 ? { mat: gold, tone: 0.95 } : wallOf(x, y);
    }
    if (Math.abs(y + 0.1) < 0.03) return { mat: gold, tone: 1 };
    return { mat: red, tone: (y < -0.1 ? 0.8 : 1.05) - (fract((x + 9) / 0.36) < 0.07 ? 0.18 : 0) };
  });
  const floors = together(box((ENGINE - 1.75) / 2, -0.46, -0.2, 0.46, 0.025, 0.5), without(box((ENGINE + 1.7) / 2, LOW - 0.025, -0.2, (1.7 - ENGINE) / 2, 0.025, 0.6), cylinder(HATCH[0], LOW - 0.02, HATCH[2], 0.15, 0.08)), box((ENGINE + 1.85) / 2, MID - 0.025, -0.3, (1.85 - ENGINE) / 2, 0.025, 0.7));
  scene.add(inside(floors), (x, y, z, _nx, ny, nz) => (nz > 0.5 && z > CUT - 0.03 ? { mat: rim, tone: 0.97 } : ny > 0.5 ? (x < ENGINE || (y < -0.4 && x > BUNKS) ? { mat: steel, tone: fract((x + 9) / 0.09) < 0.2 ? 0.7 : 0.95 } : { mat: wood, tone: fract((z + 9) / 0.09) < 0.14 ? 0.75 : 1.1 }) : { mat: wood, tone: 0.7 }));
  const door = (x: number, y: number) => ellipsoid(x, y + 0.23, -0.06, 0.1, 0.21, 0.13);
  const walls = together(without(box(ENGINE, 0.1, -0.3, 0.022, 0.8, 0.7), door(ENGINE, LOW), door(ENGINE, MID)), without(box(BUNKS, 0.1, -0.3, 0.022, 0.8, 0.7), door(BUNKS, LOW), door(BUNKS, MID)), without(box(BRIDGE, MID + 0.45, -0.3, 0.022, 0.45, 0.7), door(BRIDGE, MID)), box(POOL, (LOW + MID) / 2, -0.3, 0.022, 0.3, 0.7));
  scene.add(inside(walls), (x, y, z, _nx, _ny, nz) => (nz > 0.5 && z > CUT - 0.03 ? { mat: rim, tone: 0.97 } : wallOf(x + (Math.abs(x - ENGINE) < 0.1 ? Math.sign(x - ENGINE) * 0.05 : 0), y)));

  // The tower, the fins and the screw.
  const T: Vec3 = [0.36, 0.72, -0.12];
  scene.add(shape((x, y, z) => {
    const d = flat((x - T[0]) / 1.9, z - T[2]) - 0.2 + 0.06 * (y - T[1]);
    return Math.max(Math.max(d, -(d + 0.036)) * 0.8, z - CUT, y - 1.12, 0.7 - y);
  }, [T[0], 0.9, T[2]], 0.5), (_x, y, z, _nx, _ny, nz) => (z > CUT - 0.03 && nz > 0.4 ? { mat: rim, tone: 1 } : y > 1.06 ? gold : { mat: red, tone: 1.05 }));
  scene.add(shape((x, y, z) => Math.max(flat((x - T[0]) / 1.9, z - T[2]) - 0.19, Math.abs(y - 1.1) - 0.014, z - CUT) * 0.8, [T[0], 1.1, T[2]], 0.45), { mat: wood, tone: 1 });
  for (const s of [-1, 1]) scene.add(shape((x, y, z) => Math.max(Math.abs(z) - 0.03, Math.abs(s * y - 0.36) - 0.26, Math.abs(x + 1.86 + 0.32 * (s * y - 0.3)) - 0.15 + 0.12 * (s * y - 0.3)) * 0.8, [-1.9, s * 0.36, 0], 0.4), { mat: orange, tone: 1.05 });
  const screw = scene.part({ pivot: [-2.18, 0, 0], axis: [1, 0, 0], turns: 6 });
  scene.add(sphere(-2.18, 0, 0, 0.06), gold, { part: screw });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    scene.add(tipped(ellipsoid(-2.18, Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.022, 0.035 + 0.08 * Math.abs(Math.cos(a)), 0.035 + 0.08 * Math.abs(Math.sin(a))), [-2.18, 0, 0], [0, Math.cos(a), Math.sin(a)], 0.5), { mat: gold, tone: 1.1 }, { part: screw });
  }
  const wake = scene.burst({ at: [-2.24, 0, 0], count: 70, mat: [white, sea], r: 0.03, speed: 0.95, gravity: -0.35, seconds: 2.6, spread: 0.5, wide: 0.12, way: [-1, 0.1, 0.15] });

  // ── the engine room ──
  const big = scene.part({ pivot: [-1.24, 0.12, -0.2], axis: [0, 0, 1], turns: 2 });
  const small = scene.part({ pivot: [-1.6, -0.1, -0.16], axis: [0, 0, 1], turns: -3 });
  scene.put(leaning(new Thing().add(gear(0.17, 12, 0.02), { mat: gold, tone: 1 }), [1, 0, 0], Math.PI / 2), [-1.24, 0.12, -0.2], { size: 1.55, part: big });
  scene.put(leaning(new Thing().add(gear(0.105, 8, 0.02), { mat: orange, tone: 1 }), [1, 0, 0], Math.PI / 2), [-1.6, -0.1, -0.16], { size: 1.55, part: small });
  scene.add(together(pole([-1.24, 0.12, -0.5], [-1.24, 0.12, -0.18], 0.035), pole([-1.6, -0.1, -0.45], [-1.6, -0.1, -0.14], 0.03)), steel);
  scene.add(tipped(cylinder(-1.06, -0.28, -0.3, 0.16, 0.2, 0.03), [-1.06, -0.28, -0.3], [1, 0, 0], Math.PI / 2), (x, y, z, _nx, _ny, nz) => {
    const d = flat(x + 1.06, y + 0.28);
    return nz > 0.5 && d < 0.09 ? { mat: Math.abs(x + 1.06) < 0.012 ? black : fire, tone: 1.1 } : { mat: nz > 0.5 && d < 0.115 ? gold : steel, tone: fract((z + 9) / 0.1) < 0.14 ? 0.65 : 0.9 };
  });
  scene.add(together(pole([-1.02, -0.14, -0.4], [-1.02, 0.55, -0.4], 0.045), pole([-1.02, 0.55, -0.4], [-1.4, 0.56, -0.35], 0.04)), { mat: orange, tone: 0.95 });
  const piston = scene.part({ pivot: [-1.62, 0.2, -0.24], move: [0, 0.055, 0], beats: 12 });
  scene.add(together(cylinder(-1.62, 0.28, -0.3, 0.075, 0.03, 0.01), pole([-1.62, 0.08, -0.3], [-1.62, 0.26, -0.3], 0.022)), { mat: white, tone: 0.95 }, { part: piston });
  const mate = scene.part({ pivot: [-1.37, -0.43, 0], axis: [0, 0, 1], swing: 0.06, beats: 5 });
  scene.put(new Thing()
    .with(person(kit, { coat: orange, legs: blue, skin, hat: "cap", hatMat: blue, wave: true }), [0, 0, 0])
    .add(melted(0.01, cone(0.14, 0.43, 0.03, 0.036, 0.02, 0.035), pole([0.15, 0.44, 0.03], [0.2, 0.52, 0.03], 0.01)), { mat: steel, tone: 1.1 }), [-1.37, -0.43, 0], { yaw: -0.3, size: 0.95, part: mate });
  scene.lamp([-1.3, 0.3, 0], { reach: 1.0, power: 1.15, group: 0, halo: 0 });
  scene.lamp([-1.06, -0.26, 0.02], { reach: 0.5, power: 0.9, halo: 0.3 });

  // ── the bunks ──
  for (const [y, cover] of [[MID + 0.05, blue], [MID + 0.3, red]]) {
    scene.add(box(-0.49, y, -0.42, 0.32, 0.025, 0.14, 0.008), wood);
    scene.add(melted(0.02, box(-0.4, y + 0.05, -0.42, 0.22, 0.03, 0.12, 0.02), box(-0.72, y + 0.05, -0.42, 0.06, 0.03, 0.1, 0.02)), (x) => ({ mat: x < -0.62 ? white : cover, tone: fract((x + 9) / 0.11) < 0.3 ? 1.25 : 1 }));
  }
  scene.add(together(...[-0.81, -0.17].flatMap((x) => [-0.55, -0.29].map((z) => pole([x, MID, z], [x, MID + 0.52, z], 0.018)))), wood);
  const S: Vec3 = [-0.5, MID + 0.37, -0.38];
  const sleeper = scene.part({ pivot: S, axis: [0, 0, 1], near: { reach: 0.24, at: [S[0] - 0.16, S[1] + 0.04, S[2]], turn: -0.26, stays: 1 } });
  scene.add(melted(0.02, capsule([S[0] - 0.02, S[1] + 0.02, S[2]], [S[0] - 0.12, S[1] + 0.02, S[2]], 0.052)), (x) => ({ mat: fract((x + 9) / 0.066) < 0.5 ? blue : white, tone: 1 }), { part: sleeper });
  scene.add(sphere(S[0] - 0.2, S[1] + 0.03, S[2] + 0.01, 0.055), skin, { part: sleeper });
  scene.add(melted(0.02, sphere(S[0] - 0.232, S[1] + 0.045, S[2], 0.05), sphere(S[0] - 0.3, S[1] + 0.02, S[2] + 0.02, 0.026)), { mat: gold, tone: 1.05 }, { part: sleeper });
  const stars = burstOf(scene, { speed: 0.22, gravity: 0, seconds: 1.8 }, Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return { at: [S[0] - 0.08 + Math.cos(a) * 0.07, S[1] + 0.24 + Math.sin(a) * 0.04, S[2] + 0.2] as Vec3, faces: [Math.cos(a), Math.sin(a), 0.6] as Vec3, r: 0.024, mat: i % 2 ? gold : white, start: 0 };
  }));
  scene.put(kit.cat(kit.mat("tom", { surface: "roof", gain: 1.05, glow: 0.5 }), { curled: true }), [-0.42, MID + 0.13, -0.38], { yaw: 0.4, size: 0.62 });
  scene.lamp([-0.48, MID + 0.5, -0.1], { reach: 0.75, power: 1.15, group: 0, halo: 0 });

  // ── the bridge ──
  const P: Vec3 = [T[0], MID, -0.12];
  const scope = scene.part({ pivot: P });
  scene.watches(scope, P, 0, 1.2);
  scene.add(together(pole([P[0], MID + 0.3, P[2]], [P[0], 1.42, P[2]], 0.026), box(P[0], MID + 0.32, P[2], 0.045, 0.06, 0.045, 0.01), capsule([P[0] - 0.11, MID + 0.27, P[2]], [P[0] + 0.11, MID + 0.27, P[2]], 0.014), melted(0.01, sphere(P[0], 1.42, P[2], 0.035), tipped(cylinder(P[0], 1.43, P[2] + 0.05, 0.036, 0.045, 0.01), [P[0], 1.43, P[2] + 0.05], [1, 0, 0], Math.PI / 2))), { mat: gold, tone: 1 }, { part: scope });
  scene.add(sphere(P[0], 1.43, P[2] + 0.095, 0.026), sea, { part: scope, shadow: false });
  scene.put(new Thing()
    .with(person(kit, { coat: white, legs: blue, skin, hat: "cap", hatMat: white }), [0, 0, 0])
    .add(melted(0.02, ellipsoid(0, 0.325, 0.036, 0.046, 0.05, 0.03)), { mat: white, tone: 0.9 })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.06, 0.29, 0.01], [s * 0.09, 0.3, 0.12], 0.02))), { mat: white, tone: 1 }), [P[0], MID, P[2] - 0.13], { size: 0.98, part: scope });
  const W: Vec3 = [0.71, MID + 0.22, -0.02];
  const heading = 0.35;
  const helm = scene.part({ pivot: W, axis: [Math.sin(heading), 0, Math.cos(heading)] });
  scene.put(leaning(new Thing().add(shape((x, y, z) => {
    const [d, a] = [flat(x, z), Math.atan2(z, x)];
    return Math.max(Math.min(Math.abs(d - 0.145) - 0.017, Math.max(Math.abs(Math.sin(a * 2)) * d * 0.5 - 0.013, d - 0.2), d - 0.034), Math.abs(y) - 0.014) * 0.7;
  }, [0, 0, 0], 0.22), { mat: orange, tone: 1.2 }), [1, 0, 0], Math.PI / 2), W, { yaw: heading, part: helm });
  scene.add(pole([W[0] - 0.01, MID, W[2] - 0.05], [W[0] - 0.01, W[1], W[2] - 0.05], 0.03), { mat: wood, tone: 0.9 });
  scene.put(person(kit, { coat: blue, legs: "dark", skin, hat: "cap", hatMat: white }), [0.66, MID, -0.22], { yaw: heading, size: 0.98, looks: 0.6 });
  for (const [x, y, r] of [[0.02, 0.4, 0.06], [0.16, 0.44, 0.045], [0.07, 0.26, 0.045], [0.19, 0.3, 0.05]]) scene.add(tipped(cylinder(x, MID + y, -0.52, r, 0.03, 0.008), [x, MID + y, -0.52], [1, 0, 0], Math.PI / 2), (px, py, _z, _nx, _ny, nz) => {
    const d = flat(px - x, py - MID - y);
    return nz < 0.5 || d > r * 0.72 ? gold : Math.abs((px - x) - (py - MID - y) * 0.6) < 0.011 && py > MID + y ? black : white;
  });
  scene.lamp([0.36, MID + 0.52, 0.05], { reach: 0.95, power: 1.15, group: 0, halo: 0 });

  // ── the saloon in the bow, with its organ ──
  const O: Vec3 = [1.27, MID, -0.34];
  for (let i = 0; i < 7; i += 1) {
    const h = 0.26 + 0.2 * Math.abs(i - 3) / 3;
    scene.add(together(cylinder(1.03 + i * 0.079, MID + 0.14 + h / 2, O[2] - 0.08, 0.032, h / 2, 0.008)), (_x, y, z) => ({ mat: y < MID + 0.23 && y > MID + 0.2 && z > O[2] - 0.08 ? black : gold, tone: 1.02 }));
  }
  scene.add(together(box(O[0], MID + 0.08, O[2], 0.28, 0.08, 0.1, 0.01), box(O[0], MID + 0.17, O[2] + 0.06, 0.26, 0.012, 0.05)), (x, y, _z, _nx, ny) => (y > MID + 0.165 && ny > 0.4 ? { mat: fract((x + 9) / 0.09) < 0.3 ? black : white, tone: 1 } : { mat: wood, tone: 0.95 }));
  const O2: Vec3 = [O[0] + 0.05, MID + 0.1, O[2] + 0.26];
  scene.add(together(cylinder(O2[0], MID + 0.08, O2[2], 0.065, 0.015), pole([O2[0], MID, O2[2]], [O2[0], MID + 0.07, O2[2]], 0.02)), { mat: gold, tone: 0.9 });
  const organist = scene.part({ pivot: O2, axis: [0, 0, 1] });
  scene.put(new Thing().with(person(kit, { coat: teal, legs: "dark", skin, hat: "none", sits: true }), [0, 0, 0]).add(melted(0.02, ellipsoid(0, 0.265, -0.014, 0.066, 0.05, 0.064), sphere(0, 0.2, -0.05, 0.03)), { mat: white, tone: 1 }), O2, { yaw: Math.PI - 0.3, size: 0.84, part: organist });
  const song = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 2.8 }, [gold, white, pink, gold].flatMap((mat, k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [O[0] - 0.24 + k * 0.17 + i * 0.042, MID + 0.6 + 0.12 * (k % 2) - j * 0.042, 0.2] as Vec3, faces: [0.2, 0.1, 1] as Vec3, r: 0.029, mat, start: k * 0.24 }] : [])))));
  scene.lamp([1.35, MID + 0.45, 0], { reach: 0.8, power: 1.15, group: 0, halo: 0 });

  // ── the galley ──
  const G: Vec3 = [-0.56, LOW, -0.3];
  scene.add(box(G[0], LOW + 0.07, G[2], 0.17, 0.07, 0.11, 0.01), (x, y, _z, _nx, ny, nz) => (nz > 0.5 && flat((x - G[0]) / 1.8, y - LOW - 0.065) < 0.04 ? { mat: fire, tone: 1 } : { mat: ny > 0.5 ? black : steel, tone: 0.8 }));
  scene.add(without(cylinder(G[0], LOW + 0.195, G[2], 0.1, 0.06, 0.015), cylinder(G[0], LOW + 0.25, G[2], 0.08, 0.06)), { mat: orange, tone: 1.05 });
  scene.add(cylinder(G[0], LOW + 0.22, G[2], 0.08, 0.012), { mat: green, tone: 1.2 });
  const lid = scene.part({ pivot: [G[0], LOW + 0.28, G[2]], axis: [0, 0, 1], near: { reach: 0.2, move: [-0.03, 0.05, 0], turn: 0.2, stays: 0.8 } });
  scene.add(melted(0.012, ellipsoid(G[0], LOW + 0.262, G[2], 0.105, 0.028, 0.105), sphere(G[0], LOW + 0.302, G[2], 0.02)), { mat: orange, tone: 1.1 }, { part: lid });
  const guest = scene.part({ pivot: [G[0], LOW + 0.18, G[2]], axis: [0, 0, 1], shown: [0, 0.15, 0], near: { reach: 0.2, at: [G[0], LOW + 0.28, G[2]], move: [0, 0.055, 0], stays: 0.8 } });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.03, 0, 0.05, 0.045, 0.045)), { mat: pink, tone: 1.1 })
    .add(together(sphere(-0.02, 0.055, 0.036, 0.014), sphere(0.02, 0.055, 0.036, 0.014)), white)
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.03, 0.01, 0], [s * 0.052, 0.045, 0], 0.013), capsule([s * 0.052, 0.045, 0], [s * 0.036, 0.075, 0], 0.012)))), { mat: pink, tone: 1 }), [G[0], LOW + 0.15, G[2]], { size: 1.15, part: guest });
  const steam = scene.burst({ at: [G[0], LOW + 0.27, G[2] + 0.02], count: 26, mat: white, r: 0.02, speed: 0.16, gravity: -0.04, seconds: 1.5, spread: 0.6, wide: 0.07, way: [0, 1, 0.2] });
  scene.put(new Thing().with(person(kit, { coat: white, legs: "dark", skin, hat: "none", wave: true }), [0, 0, 0]).add(melted(0.02, cylinder(0, 0.425, 0, 0.05, 0.03), sphere(-0.025, 0.47, 0, 0.04), sphere(0.028, 0.475, 0, 0.042)), { mat: white, tone: 1.05 }), [G[0] + 0.27, LOW, G[2] + 0.12], { yaw: -0.9, size: 0.92, looks: 0.7 });
  scene.add(together(...[0, 1, 2].map((i) => together(pole([-0.79 + i * 0.09, LOW + 0.5, -0.5], [-0.79 + i * 0.09, LOW + 0.42, -0.48], 0.008), sphere(-0.79 + i * 0.09, LOW + 0.38, -0.48, 0.03 + 0.006 * i)))), { mat: gold, tone: 1 });
  scene.lamp([-0.45, LOW + 0.44, 0], { reach: 0.65, power: 1.15, group: 0, halo: 0 });

  // ── the pool, the diver, and what lies below ──
  scene.add(shape((x, y, z) => flat(flat(x - HATCH[0], z - HATCH[2]) - 0.165, y - LOW - 0.01) - 0.022, HATCH, 0.24), { mat: gold, tone: 1 });
  scene.add(cylinder(HATCH[0], LOW - 0.045, HATCH[2], 0.145, 0.012), (x, _y, z) => ({ mat: sea, tone: 0.85 + 0.2 * noise(x * 14, 1, z * 14) }), { shadow: false });
  const D: Vec3 = [HATCH[0], LOW - 0.02, HATCH[2]];
  const diver = scene.part({ pivot: D });
  scene.put(new Thing()
    .with(person(kit, { coat: orange, legs: orange, skin, hat: "none" }), [0, 0, 0])
    .add(sphere(0, 0.375, 0.005, 0.085), (x, y, z) => (z > 0.045 && flat(x, y - 0.38) < 0.05 ? { mat: sea, tone: 1.1 } : { mat: gold, tone: 1.02 }))
    .add(together(capsule([-0.04, 0.2, -0.075], [-0.04, 0.3, -0.075], 0.032), capsule([0.04, 0.2, -0.075], [0.04, 0.3, -0.075], 0.032)), steel)
    .add(together(ellipsoid(-0.035, 0.012, 0.03, 0.036, 0.014, 0.06), ellipsoid(0.035, 0.012, 0.03, 0.036, 0.014, 0.06)), black)
    .add(pole([0, 0.45, -0.02], [0, 0.72, -0.02], 0.01), { mat: black, tone: 1.3 }), D, { yaw: 0.25, size: 0.95, part: diver });
  const breath = scene.burst({ at: [D[0], LOW - 0.25, 0.16], count: 46, mat: [white, sea], r: 0.026, speed: 0.3, gravity: -0.45, seconds: 2.6, spread: 0.6, wide: 0.08, way: [0, 1, 0.2] });
  scene.lamp([HATCH[0], LOW + 0.42, 0.02], { reach: 0.7, power: 1.15, group: 0, halo: 0 });

  // The tube, and what it is loaded with.
  scene.add(without(tipped(cylinder(...TUBE, 0.15, 0.42, 0.01), TUBE, [0, 0, 1], Math.PI / 2), tipped(cylinder(...TUBE, 0.118, 0.5), TUBE, [0, 0, 1], Math.PI / 2), box(TUBE[0], TUBE[1] + 0.09, TUBE[2] + 0.13, 0.6, 0.16, 0.12)), (x) => ({ mat: fract((x + 9) / 0.2) < 0.22 ? gold : steel, tone: 1 }));
  const Q: Vec3 = [TUBE[0] - 0.08, TUBE[1], TUBE[2]];
  const duck = scene.part({ pivot: Q, axis: [0, 0, 1], near: { reach: 0.26, move: [0.13, 0, 0.01], stays: 0.5 } });
  scene.put(new Thing()
    .add(melted(0.025, ellipsoid(0, -0.035, 0, 0.066, 0.055, 0.1), sphere(0, 0.055, 0.055, 0.052), cone(0, 0.0, -0.1, 0.03, 0.006, 0.035)), { mat: kit.mat("duck", { surface: "light", gain: 1.05, glow: 0.75 }), tone: 1 })
    .add(ellipsoid(0, 0.045, 0.115, 0.03, 0.012, 0.03), { mat: orange, tone: 1.1 })
    .add(together(sphere(-0.032, 0.075, 0.09, 0.012), sphere(0.032, 0.075, 0.09, 0.012)), black), Q, { yaw: Math.PI / 2 - 0.25, part: duck });
  const shot = scene.burst({ at: [1.86, TUBE[1], TUBE[2] + 0.04], count: 60, mat: [white, sea], r: 0.03, speed: 1.0, gravity: -0.4, seconds: 2.2, spread: 0.45, wide: 0.08, way: [1, 0.1, 0.2] });
  scene.put(person(kit, { coat: red, legs: "dark", skin, hat: "cap", hatMat: red }), [0.76, LOW, -0.02], { yaw: 1.2, size: 0.92, looks: 0.8 });
  scene.lamp([1.05, LOW + 0.46, 0.02], { reach: 0.6, power: 1.15, group: 0, halo: 0 });

  // A lamp under each ceiling.
  for (const [x, y] of [[-0.49, 0.62], [0.12, 0.62], [1.2, 0.56], [-0.28, -0.03], [0.44, -0.03], [1.35, -0.03]]) scene.add(ellipsoid(x, y, 0.02, 0.05, 0.026, 0.05), lit, { shadow: false });

  // ── the bottom of the sea ──
  const bed = (x: number, z: number) => SEABED + 0.05 * noise(x * 1.6, 3, z * 1.6);
  const shoal = (x: number, z: number) => (Math.abs(x / 2.3) ** 3 + Math.abs((z - 0.02) / 1.16) ** 3) ** (1 / 3) - 1 + 0.03 * noise(x * 2.4, 7, z * 2.4);
  scene.add(shape((x, y, z) => Math.max(shoal(x, z), y - bed(x, z), SEABED - 0.2 - 0.06 * noise(x * 2, 1, z * 2) - y) * 0.75, [0, SEABED, 0], 2.7), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: sand, tone: 0.94 + 0.1 * Math.sin((x * 0.5 + z) * 22 + 3 * noise(x * 2, 2, z * 2)) } : { mat: noise(x * 4, y * 9, z * 4) > 0.15 ? stone : sand, tone: 0.8 }));
  for (const [x, z, r] of [[-1.72, -0.5, 0.26], [-1.35, 0.72, 0.16], [1.55, -0.55, 0.3], [1.86, 0.42, 0.17], [-0.35, 0.86, 0.12]]) scene.put(kit.boulder(r, x * 7, { mat: "stone" }), [x, bed(x, z) - 0.02, z]);
  for (const [x, z, h, mat] of [[-1.98, 0.12, 0.62, "leaf"], [-1.62, 0.42, 0.42, "grass"], [-0.86, -0.62, 0.5, "leaf"], [1.92, -0.1, 0.66, "leaf"], [1.62, 0.66, 0.4, "grass"], [1.2, -0.7, 0.44, "grass"], [-0.05, -0.8, 0.4, "leaf"]] as const) scene.put(kit.weed(h, { mat, blades: 5 }), [x, bed(x, z) - 0.02, z]);
  const coral = (at: Vec3, mat: number, h: number) => {
    const arms = Array.from({ length: 7 }, (_, i) => {
      const [a, up] = [i * 2.4, 0.35 + 0.65 * fract(i * 0.618)];
      return together(pole([at[0], at[1], at[2]], [at[0] + Math.cos(a) * h * 0.34, at[1] + h * up, at[2] + Math.sin(a) * h * 0.24], 0.034, 0.024), sphere(at[0] + Math.cos(a) * h * 0.36, at[1] + h * (up + 0.05), at[2] + Math.sin(a) * h * 0.25, 0.038));
    });
    scene.add(together(...arms), (_x, y) => ({ mat, tone: 0.85 + 0.5 * ((y - at[1]) / h) }));
  };
  coral([-1.02, bed(-1.02, 0.56), 0.56], pink, 0.34);
  coral([1.24, bed(1.24, 0.72), 0.72], orange, 0.3);
  coral([-1.9, bed(-1.9, 0.72), 0.7], red, 0.26);
  for (const [x, z, mat] of [[0.02, 0.74, orange], [-0.66, 0.34, pink], [1.04, 0.3, red]] as const) scene.add(shape((px, y, pz) => {
    const [d, a] = [flat(px - x, pz - z), Math.atan2(pz - z, px - x)];
    return Math.max(d - 0.05 - 0.035 * Math.cos(a * 5 + x * 9), Math.abs(y - bed(x, z) - 0.01) - 0.022) * 0.7;
  }, [x, bed(x, z) + 0.01, z], 0.12), { mat, tone: 1.1 });

  const C: Vec3 = [HATCH[0] + 0.36, bed(HATCH[0] + 0.36, 0.16), 0.16];
  scene.add(without(box(C[0], C[1] + 0.07, C[2], 0.15, 0.08, 0.1, 0.01), box(C[0], C[1] + 0.13, C[2], 0.12, 0.06, 0.07)), (x) => (Math.abs(Math.abs(x - C[0]) - 0.1) < 0.022 ? gold : { mat: wood, tone: 1.05 }));
  scene.add(together(...Array.from({ length: 9 }, (_, i) => sphere(C[0] - 0.09 + 0.0225 * i, C[1] + 0.105 + 0.02 * (i % 2), C[2] + 0.05 * Math.sin(i * 2.4), 0.032))), (x) => ({ mat: fract((x + 9) / 0.09) < 0.25 ? pink : glow, tone: 1 }), { shadow: false });
  const chest = scene.part({ pivot: [C[0], C[1] + 0.15, C[2] - 0.1], axis: [1, 0, 0], near: { reach: 0.36, turn: -0.4 } });
  scene.add(shape((x, y, z) => Math.max(flat(y - C[1] - 0.15, z - C[2]) - 0.1, C[1] + 0.15 - y, Math.abs(x - C[0]) - 0.15) * 0.9, [C[0], C[1] + 0.2, C[2]], 0.2), (x, _y, z) => (Math.abs(Math.abs(x - C[0]) - 0.1) < 0.022 || (Math.abs(x - C[0]) < 0.03 && z > C[2] + 0.06) ? gold : { mat: wood, tone: 1.1 }), { part: chest });
  const shine = scene.burst({ at: [C[0], C[1] + 0.16, C[2]], count: 40, mat: [gold, white], r: 0.021, speed: 0.55, gravity: 0.25, seconds: 2, spread: 0.8, wide: 0.1, way: [0, 1, 0.3] });

  // ── fish round the tower, and a manta ray ──
  const school = scene.part({ pivot: [T[0], 1.0, T[2]], turns: -1 });
  for (let i = 0; i < 13; i += 1) {
    const [a, r] = [(i / 13) * Math.PI * 1.5 + 0.12 * Math.sin(i * 3), 0.86 + 0.12 * Math.sin(i * 5.1)];
    scene.put(kit.fish(0.17 + 0.04 * (i % 3), i % 4 ? orange : gold, i % 4 ? gold : orange, { stripes: i % 4 ? white : undefined }), [T[0] + Math.cos(a) * r, 0.96 + 0.1 * Math.sin(i * 2.2), T[2] + Math.sin(a) * r], { yaw: -a, part: school });
  }
  const RAY: Vec3 = [-1.28, 1.05, -0.6];
  // It glides above the boat, wherever somebody points.
  const glides = scene.follower({ home: RAY, front: [Math.sin(0.5), 0, Math.cos(0.5)], from: [-2.3, 1.05, RAY[2]], to: [2.3, 1.75, RAY[2]], speed: 1.1, strolls: 24 });
  const ray = scene.part({ pivot: RAY, axis: [0, 0, 1], swing: 0.16, move: [0, 0.03, 0], beats: 5, with: { who: glides } });
  scene.put(leaning(new Thing()
    .add(shape((x, y, z) => {
      const w = Math.abs(x);
      const edge = w * 0.86 + Math.abs(z - 0.03 + 0.3 * w) * 1.5 - 0.38;
      return Math.max(edge, Math.abs(y - 0.55 * w * w) - 0.052 * (1 - w / 0.62)) * 0.65;
    }, [0, 0.03, 0], 0.5), (x, _y, z, _nx, ny) => (ny < 0 ? { mat: white, tone: 1 } : Math.abs(Math.abs(x) - 0.13 - 0.3 * (0.1 - z)) < 0.035 && z > -0.02 && z < 0.14 ? { mat: white, tone: 0.95 } : { mat: blue, tone: 0.9 }))
    .add(ellipsoid(0, 0.012, 0.03, 0.085, 0.055, 0.19), { mat: blue, tone: 0.98 })
    .add(together(...[-1, 1].map((q) => capsule([q * 0.075, 0, 0.18], [q * 0.085, -0.01, 0.28], 0.022))), { mat: blue, tone: 1.05 })
    .add(together(sphere(-0.09, 0.03, 0.16, 0.018), sphere(0.09, 0.03, 0.16, 0.018)), black)
    .add(pole([0, 0, -0.18], [0, 0.03, -0.55], 0.016, 0.006), { mat: blue, tone: 0.8 }), [1, 0, 0], 0.75), RAY, { yaw: 0.5, size: 1.15, part: ray });
  for (const [x, y, z] of [[-1.1, SEABED + 0.1, 0.75], [1.72, SEABED + 0.1, 0.1], [T[0] + 0.3, 1.14, T[2]]]) scene.put(kit.bubbles(9, 0.06), [x, y, z]);

  // ── what a person can touch ──
  const beat = (part: number, times: number, apart: number, height: number, turn: number) => Array.from({ length: times }, (_, i) => act.hop(part, apart * 0.9, height, { turn: i % 2 ? turn : -turn, after: i * apart }));
  const love = burstOf(scene, { speed: 0.02, gravity: -0.3, seconds: 2 }, [0, 1].flatMap((k) => ["01010", "11111", "01110", "00100"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [-0.52 + k * 0.17 + i * 0.03, MID + 0.44 + 0.08 * k - j * 0.03, 0.02] as Vec3, faces: [0, 0.1, 1] as Vec3, r: 0.021, mat: k ? pink : red, start: k * 0.5 }] : [])))));
  scene.spot("Look in the cook's pot", [G[0], LOW + 0.24, G[2]], 0.15, act.go(lid, 3.6, { move: [-0.15, 0.1, 0], turn: 0.8 }), act.burst(steam, 0.2), act.go(guest, 3.0, { move: [0, 0.17, 0], after: 0.35 }), act.swing(guest, 1.7, { turn: 0.35, after: 1 }));
  scene.spot("Stroke the ship's cat", [-0.42, MID + 0.18, -0.36], 0.13, act.burst(love));
  scene.spot("Wake the sailor in the bunk", [S[0] - 0.16, S[1] + 0.04, S[2]], 0.17, act.go(sleeper, 2.4, { turn: -1.05 }), act.burst(stars, 0.55));
  scene.spot("Spin the steering wheel", W, 0.19, act.spin(helm, 3, 2), act.swing(sleeper, 2.4, { turn: 0.08 }));
  scene.spot("Fire the rubber duck", Q, 0.17, act.go(duck, 6, { move: [1.5, 0, 0.1] }), act.burst(shot, 0.5), act.swing(duck, 2, { turn: 0.35, after: 2 }));
  scene.spot("Turn the periscope round", [P[0], MID + 0.32, P[2]], 0.2, act.spin(scope, 4.5, 1));
  scene.spot("Send the diver to the chest", [D[0], D[1] + 0.28, D[2]], 0.22, act.go(diver, 6.5, { move: [0, bed(HATCH[0], 0) - D[1] + 0.02, 0] }), act.burst(breath, 0.4), act.burst(breath, 4.2), act.go(chest, 4, { turn: -1.5, after: 1.9 }), act.burst(shine, 2.5));
  scene.spot("Play the pipe organ", [O[0], MID + 0.32, O[2]], 0.26, act.burst(song), act.burst(song, 1.6), ...beat(organist, 10, 0.3, 0.02, 0.12));
  scene.spot("Run the engine at full speed", [-1.32, 0, -0.1], 0.34, act.spin(big, 4, 3), act.spin(small, 4, -5), act.spin(screw, 4.2, 9), ...beat(piston, 8, 0.48, 0.1, 0), ...beat(mate, 6, 0.6, 0.03, 0.14), act.burst(wake, 0.3), act.burst(wake, 1.7));
  scene.spot("Let the manta ray glide over", { who: glides, at: RAY }, 0.42, act.send(glides, [2.2, 1.7, RAY[2]], 3), act.send(glides, [-2.2, 1.7, RAY[2]], 3, 3), act.swing(ray, 6, { turn: 0.2 }));
  scene.spot("Chase the fish round the tower", [T[0] - 0.5, 1.02, T[2] + 0.7], 0.4, act.spin(school, 5, -2));
  scene.spot("Switch the lights on board", [-0.6, LOW + 0.44, 0.1], 0.2, act.lamps(0));
  return scene;
}
