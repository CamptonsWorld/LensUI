import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, person, upright } from "../extras";
import { Kit, shadeOf } from "../kit";
import { Folded } from "../paper";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function rooftopCourt(): Scene {
  const scene = new Scene("rooftop-court", "Rooftop court", { rock: "#5C5870", grass: "#4F9A78", wall: "#E8D8D0", roof: "#F07A3A", wood: "#8A5A48", water: "#2E9FB8", light: "#FFE08A", pine: "#2F4A6A", cloth: "#E0405A", bloom: "#F28AC0", metal: "#7E84A0", snow: "#FFF6F0" });
  scene.about = "A hoop on top of a block of flats, under floodlights, with a water tower and pigeons.";
  scene.words = "basketball city street sport hip-hop radio graffiti birds";
  scene.view = { yaw: 0.44, pitch: 0.42, distance: 17, target: [0, 0.25, 0] };
  scene.sky = skyLike("look-night-skyline", { handles: [{ x: 0.2, y: 0.3 }] });
  const kit = new Kit(scene, 1301);
  const [brick, white, orange, teal, metal, iron, wood, red, black, lit] = [kit.mat("brick", { surface: "roof", gain: 0.62, grain: 0.1 }), kit.mat("white"), kit.mat("roof"), kit.mat("water", { gain: 0.95 }), kit.mat("metal"), kit.mat("iron"), kit.mat("wood"), kit.mat("cloth"), kit.mat("black"), kit.mat("lit")];
  const pane = kit.mat("pane", { surface: "light", gain: 0.9, glow: 0.8 });

  // ── the block of flats: floors of windows down its sides, the court on its roof ──
  const [W, D, DEEP] = [2.6, 1.95, 1.42];
  const hoop: Vec3 = [0.6, 1.34, -0.98];
  const line = (d: number) => Math.abs(d) < 0.022;
  kit.slab({
    w: W,
    d: D,
    deep: DEEP,
    fine: 0.9,
    paint: (x, z) => {
      const [u, v] = [x - hoop[0], z + 1.12];
      const court = Math.max(Math.abs(x - 0.25) - 1.85, Math.abs(z - 0.18) - 1.36);
      if (court > 0.02) return { mat: kit.mat("rock"), tone: (fract((x + 9) / 0.65) < 0.035 || fract((z + 9) / 0.65) < 0.035 ? 0.62 : 0.8) + 0.12 * noise(x * 5, 1, z * 5) };
      const arc = flat(u, v - 0.12);
      const free = flat(u, v - 1.12);
      if (line(court) || line(arc - 1.75) || (Math.abs(u) < 0.42 && line(v - 1.12)) || (v < 1.12 && line(Math.abs(u) - 0.42)) || (line(free - 0.42) && (v > 1.12 || fract(Math.atan2(u, v) * 3) < 0.5))) return { mat: white, tone: 0.98 };
      if ((Math.abs(u) < 0.42 && v < 1.12) || free < 0.42) return { mat: orange, tone: 0.92 + 0.08 * noise(x * 8, 1, z * 8) };
      return { mat: teal, tone: (arc < 1.75 ? 0.98 : 0.72) + 0.07 * noise(x * 8, 1, z * 8) };
    },
    side: (x, y, z, below) => {
      const u = Math.abs(Math.abs(x) - W) < 0.02 ? z : x;
      if (below < 0.13) return { mat: kit.mat("stone"), tone: 1.05 };
      const [col, row] = [Math.floor((u + 9) / 0.37), Math.floor((below - 0.13) / 0.44)];
      const [a, b] = [Math.abs(fract((u + 9) / 0.37) - 0.5) * 0.37, Math.abs(fract((below - 0.13) / 0.44) - 0.46) * 0.44];
      if (a < 0.1 && b < 0.125) return a > 0.082 || b > 0.107 || a < 0.012 ? { mat: white, tone: 0.75 } : shadeOf(col, row + 3) > 0.52 ? { mat: pane, tone: 0.85 + 0.3 * shadeOf(col, row) } : { mat: kit.mat("pine"), tone: 0.6 };
      if (b > 0.125 && b < 0.16 && a < 0.13) return { mat: kit.mat("stone"), tone: 1.1 };
      return kit.masonry("brick", brick)(u, y, x, y, z);
    },
  });
  for (const [x, z, a, b] of [[0, D - 0.06, W, 0.06], [0, -D + 0.06, W, 0.06], [W - 0.06, 0, 0.06, D], [-W + 0.06, 0, 0.06, D]]) scene.add(box(x, 0.08, z, a, 0.085, b, 0.015), (X, y, Z, _nx, ny) => (ny > 0.5 ? { mat: kit.mat("stone"), tone: 1.15 } : kit.masonry("brick", brick)(X + Z, y, X, y, Z)));

  // ── the hoop ──
  scene.add(together(pole([hoop[0], 0, -1.62], [hoop[0], 1.42, -1.62], 0.05), pole([hoop[0], 1.4, -1.62], [hoop[0], 1.52, -1.2], 0.036), pole([hoop[0], 1.0, -1.62], [hoop[0], 1.42, -1.22], 0.026)), metal);
  scene.add(box(hoop[0], 1.57, -1.17, 0.4, 0.27, 0.022, 0.01), (x, y, _z, _nx, _ny, nz) => { const [u, v] = [Math.abs(x - hoop[0]), y - 1.57]; return u > 0.365 || Math.abs(v) > 0.235 ? red : nz > 0 && u < 0.135 && v > -0.17 && v < 0.05 && (u > 0.105 || v > 0.02 || v < -0.14) ? red : { mat: white, tone: 1.08 }; });
  scene.add(together(ring(hoop[0], hoop[1], hoop[2], 0.125, 0.018), pole([hoop[0], hoop[1], hoop[2] - 0.12], [hoop[0], hoop[1], -1.16], 0.022)), kit.mat("rim", { surface: "roof", gain: 1.15 }));
  const net = scene.part({ pivot: [hoop[0], hoop[1], hoop[2]], axis: [1, 0, 0] });
  for (let i = 0; i < 18; i++) for (let k = 0; k < 7; k++) { const a = (i / 18) * 6.2832 + (k % 2) * 0.17; const r = 0.122 - 0.007 * k; scene.disc({ at: [hoop[0] + Math.cos(a) * r, hoop[1] - 0.025 - k * 0.03, hoop[2] + Math.sin(a) * r], faces: [Math.cos(a), 0.15, Math.sin(a)], r: 0.011, mat: white, part: net, tone: 1.1 }); }

  // ── players: one shoots, one jumps, two watch from a bench ──
  const player = (coat: "cloth" | "leaf" | "bloom" | "water", up: boolean): Thing =>
    new Thing()
      .add(together(capsule([-0.05, 0.03, 0], [-0.045, 0.22, 0], 0.035), capsule([0.05, 0.03, 0], [0.045, 0.22, 0], 0.035)), (_x, y) => (y < 0.045 ? white : y > 0.15 ? kit.mat(coat) : { mat: wood, tone: 1.15 }))
      .add(melted(0.03, box(0, 0.32, 0, 0.075, 0.1, 0.045, 0.03), sphere(0, 0.41, 0, 0.05)), (x, y, z) => (z > 0.02 && Math.abs(x) < 0.022 && Math.abs(y - 0.33) < 0.04 ? white : kit.mat(coat)))
      .add(up ? together(capsule([-0.09, 0.39, 0], [-0.075, 0.57, 0.05], 0.026), capsule([0.09, 0.39, 0], [0.075, 0.57, 0.05], 0.026)) : together(capsule([-0.09, 0.39, 0], [-0.17, 0.3, 0.07], 0.026), capsule([0.09, 0.39, 0], [0.17, 0.3, 0.07], 0.026)), { mat: wood, tone: 1.2 })
      .add(sphere(0, 0.51, 0.01, 0.066), { mat: wood, tone: 1.2 })
      .add(melted(0.02, ellipsoid(0, 0.55, -0.008, 0.069, 0.045, 0.069)), black);
  const S: Vec3 = [-0.1, 0, 0.78];
  const shooter = scene.part({ pivot: S });
  const aim = Math.atan2(hoop[0] - S[0], hoop[2] - S[2]);
  scene.put(player("cloth", true), S, { yaw: aim, size: 1.12, part: shooter });
  const B: Vec3 = [0.42, 0, -0.32];
  const blocker = scene.part({ pivot: B });
  scene.put(player("water", true), B, { yaw: aim + Math.PI, size: 1.12, part: blocker, looks: 0.7 });
  const ballAt: Vec3 = [S[0] + 0.03, 0.72, S[2] - 0.06];
  const ball = scene.part({ pivot: ballAt, axis: [1, 0, 0.3] });
  scene.add(sphere(...ballAt, 0.078), (x, y, z) => ({ mat: orange, tone: Math.abs(x - ballAt[0]) < 0.011 || Math.abs(y - ballAt[1]) < 0.011 || Math.abs(flat(x - ballAt[0], y - ballAt[1]) - 0.056 - (z > ballAt[2] ? 0 : 9)) < 0.009 ? 0.4 : 1.12 }), { part: ball });
  scene.put(kit.bench(0.42), [-1.78, 0, 0.45], { yaw: Math.PI / 2, size: 1.05 });
  scene.put(person(kit, { coat: "bloom", legs: "dark", hat: "cap", hatMat: "roof", sits: true }), [-1.78, 0.21, 0.28], { yaw: Math.PI / 2, size: 1.12, looks: 0.5 });
  scene.put(person(kit, { coat: "leaf", legs: "iron", hat: "none", sits: true, wave: true }), [-1.78, 0.21, 0.66], { yaw: Math.PI / 2 - 0.2, size: 1.12, looks: 0.5 });

  // ── the water tower, the stairs, a fan, washing on a line ──
  const T: Vec3 = [-1.85, 0, -1.2];
  scene.put(
    new Thing()
      .add(together(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => pole([x * 0.36, 0, z * 0.36], [x * 0.3, 0.78, z * 0.3], 0.032))), iron)
      .add(together(pole([-0.35, 0.15, 0.35], [0.32, 0.7, 0.31], 0.014), pole([0.35, 0.15, 0.35], [-0.32, 0.7, 0.31], 0.014), pole([0.35, 0.15, 0.35], [0.31, 0.7, -0.32], 0.014), pole([0.35, 0.15, -0.35], [0.31, 0.7, 0.32], 0.014)), iron)
      .add(cylinder(0, 0.8, 0, 0.46, 0.03, 0.01), iron)
      .add(cylinder(0, 1.2, 0, 0.42, 0.38), (x, y, z) => (Math.abs(fract((y - 0.84) / 0.24) - 0.5) < 0.07 ? iron : { mat: wood, tone: fract((Math.atan2(z, x) / 6.2832) * 26) < 0.16 ? 0.6 : 0.95 + 0.18 * shadeOf(Math.floor((Math.atan2(z, x) / 6.2832) * 26)) }))
      .add(cone(0, 1.72, 0, 0.49, 0.03, 0.15), (x, _y, z) => ({ mat: metal, tone: fract((Math.atan2(z, x) / 6.2832) * 14) < 0.12 ? 0.6 : 0.9 }))
      .add(pole([0.46, 0, 0.05], [0.46, 1.55, 0.05], 0.012), metal),
    T
  );
  const H: Vec3 = [1.92, 0, -1.32];
  scene.put(
    new Thing()
      .add(box(0, 0.42, 0, 0.48, 0.42, 0.44, 0.01), (x, y, z, nx, _ny, nz) => {
        if (nz > 0.5 && Math.abs(x + 0.12) < 0.15 && y < 0.62) return Math.abs(x + 0.12) > 0.125 || y > 0.595 ? iron : { mat: kit.mat("leaf", { gain: 0.8 }), tone: flat(x + 0.03, y - 0.3) < 0.022 ? 2 : 1 };
        // Something somebody painted on the wall: a big star in three colours.
        if (nx > 0.5) { const [u, v] = [z, y - 0.42]; const a = Math.atan2(v, u); const star = flat(u, v) / (0.17 + 0.1 * Math.cos(a * 5 + 1.57)); if (star < 1.15) return star > 0.92 ? white : star > 0.5 ? kit.mat("bloom") : kit.mat("brass", { gain: 0.95 }); }
        return kit.masonry("brick", brick)(Math.abs(nx) > 0.6 ? z : x, y, x, y, z);
      })
      .add(box(0, 0.86, 0, 0.54, 0.03, 0.5, 0.01), kit.mat("stone"))
      .add(box(-0.12, 0.72, 0.47, 0.06, 0.025, 0.04, 0.01), lit, { shadow: false })
      .add(box(0.2, 1.08, -0.02, 0.3, 0.2, 0.22, 0.015), (x, y) => ({ mat: metal, tone: fract(y / 0.05) < 0.3 && Math.abs(x - 0.24) > 0.2 ? 0.7 : 1 }))
      .lamp([-0.12, 0.66, 0.6], { reach: 0.8, power: 1.2 }),
    H
  );
  const F: Vec3 = [H[0] + 0.24, 1.09, H[2] + 0.23];
  const fan = scene.part({ pivot: F, axis: [0, 0, 1], turns: 12 });
  scene.add(tipped(ring(F[0], F[1], F[2], 0.17, 0.018), F, [1, 0, 0], Math.PI / 2), iron);
  scene.add(tipped(cylinder(F[0], F[1], F[2] - 0.02, 0.165, 0.008), [F[0], F[1], F[2] - 0.02], [1, 0, 0], Math.PI / 2), kit.mat("dark"));
  for (let i = 0; i < 3; i++) scene.add(tipped(ellipsoid(F[0], F[1] + 0.085, F[2] + 0.015, 0.034, 0.072, 0.014), F, [0, 0, 1], i * 2.0944), white, { part: fan });
  const washing: [Vec3, Vec3] = [[-1.42, 1.15, -1.0], [-0.12, 1.25, -1.7]];
  scene.add(pole([washing[1][0], 0, washing[1][2]], [washing[1][0], 1.3, washing[1][2]], 0.024), iron);
  scene.put(kit.string(washing[0], washing[1], 0, { sag: 0.07 }));
  [red, white, kit.mat("bloom"), teal, kit.mat("brass")].forEach((mat, i) => {
    const u = 0.14 + i * 0.175;
    const p = [0, 1, 2].map((k) => washing[0][k] + (washing[1][k] - washing[0][k]) * u) as Vec3;
    const along: [number, number] = [0.88, -0.475];
    const shirt = i % 2 === 0;
    for (let k = 0; k < 10; k++) for (let j = -4; j <= 4; j++) {
      const wide = shirt ? (k < 3 ? 4 : 2.4) : 3;
      if (Math.abs(j) > wide || (!shirt && k > 7)) continue;
      for (const f of [-1, 1]) scene.disc({ at: [p[0] + along[0] * j * 0.028, p[1] - 0.07 - k * 0.03, p[2] + along[1] * j * 0.028], faces: [0.475 * f, 0.1, 0.88 * f], r: 0.022, mat, moves: DISC.sway, start: 0.05 + k * 0.035, tone: 1 + 0.12 * Math.sin(j * 1.4 + i) });
    }
  });

  // ── floodlights, a skateboard, music, pigeons ──
  const heads: Vec3[] = [[-0.75, 2.05, -1.72], [2.42, 1.95, 0.35]];
  heads.forEach((p, i) => {
    scene.add(pole([p[0], 0, p[2]], [p[0], p[1], p[2]], 0.036, 0.026), iron);
    scene.put(new Thing().add(box(0, 0, 0, 0.2, 0.085, 0.045, 0.012), iron).add(together(box(-0.1, 0, 0.045, 0.075, 0.06, 0.012, 0.01), box(0.1, 0, 0.045, 0.075, 0.06, 0.012, 0.01)), lit, { shadow: false }), p, { yaw: i ? -1.35 : 0.35 });
    scene.lamp([p[0] + (i ? -0.3 : 0.15), p[1] - 0.15, p[2] + (i ? 0.05 : 0.35)], { reach: 2.7, power: 1.5, halo: 0.55 });
  });
  scene.lamp([0.3, 1.5, 0.3], { reach: 2.1, power: 0.85 });
  const boardAt: Vec3 = [-0.95, 0, 1.55];
  const skate = scene.part({ pivot: boardAt, near: { reach: 0.34, move: [0.22, 0, 0] } });
  scene.put(new Thing().add(box(0, 0.065, 0, 0.17, 0.012, 0.045, 0.01), kit.mat("bloom")).add(together(...[-0.11, 0.11].flatMap((x) => [-0.035, 0.035].map((z) => sphere(x, 0.03, z, 0.026)))), black).with(player("leaf", false), [0, 0.07, 0], 1.2), boardAt, { size: 1.1, part: skate });
  const box1: Vec3 = [1.95, 0, 1.5];
  const boom = scene.part({ pivot: box1, axis: [0, 0, 1], near: { reach: 0.36, at: [box1[0], 0.2, box1[2]], wakes: true }, swing: 0.05, beats: 40 });
  scene.put(new Thing().add(box(0, 0.14, 0, 0.24, 0.13, 0.07, 0.02), (x, y, _z, _nx, _ny, nz) => { const r = flat(Math.abs(x) - 0.14, y - 0.12); return nz > 0.4 && r < 0.085 ? (r < 0.03 ? metal : r > 0.066 ? metal : black) : nz > 0.4 && Math.abs(x) < 0.045 && y > 0.12 ? lit : { mat: red, tone: 1 }; }).add(shape((x, y, z) => Math.max(flat(flat(x / 1.7, y - 0.27) - 0.075, z) - 0.013, 0.27 - y), [0, 0.3, 0], 0.17), iron), box1, { yaw: -0.35, size: 1.1, part: boom });
  const birds = [[1.15, 1.95, 0.5], [0.85, 1.95, 2.6], [1.42, 1.95, -0.6]].map(([x, , yaw], i) => {
    const at: Vec3 = [x, 0.165, D - 0.06];
    const part = scene.part({ pivot: at, near: { reach: 0.3, move: [[0.14, -0.2, 0.22][i], 0.16, -0.05], stays: 0.5 } });
    scene.put(kit.bird("metal", "iron"), at, { yaw, size: 1.05, part });
    return part;
  });
  scene.put(kit.string([T[0] + 0.3, 1.62, T[2] + 0.3], [H[0] - 0.4, 0.95, H[2] + 0.35], 14, { sag: 0.18, lights: "lit" }));
  scene.add(together(upright(-2.2, 0.08, 1.45, 0.08, 0.05), cylinder(-2.05, 0.08, 1.62, 0.035, 0.07), cylinder(-1.95, 0.08, 1.52, 0.035, 0.07)), (_x, y) => (y > 0.12 ? white : { mat: kit.mat("brass"), tone: 1.3 }));

  // ── a paper plane that came out of an office window ──
  const paper = kit.mat("paper", { surface: "snow", gain: 1, glow: 0.62, grain: 0 });
  const sheet = { front: paper, back: { mat: paper, tone: 0.72 }, crease: { mat: kit.mat("fold", { surface: "water", gain: 1, glow: 0.5, grain: 0 }), tone: 1 } };
  const dart = new Folded([0, -0.5, 0]);
  for (const k of [-1, 1]) dart.side(sheet, [[0, 0, 0.42], [0.03 * k, 0.01, -0.32], [0.29 * k, 0.2, -0.34]], [0, 9, 0]).side(sheet, [[0, 0, 0.42], [0.03 * k, 0.01, -0.32], [0, -0.13, -0.28]], [9 * k, 0, 0]);
  comes(scene, dart.thing({ shadow: false }), [-0.4, 1.95, 1.75], { yaw: 1.2, size: 1.05, rocks: 0.24, bobs: 0.05, beats: 4, from: [-2.3, 0.75, 1.95], to: [2.3, 2.6, 2.0], speed: 2.1, strolls: 7 });

  const notes = scene.burst({ at: [box1[0], 0.4, box1[2]], count: 36, mat: [kit.mat("note", { surface: "bloom", gain: 1.2, glow: 0.85, soft: true }), kit.mat("glow")], r: 0.036, speed: 0.85, gravity: -0.1, seconds: 2.1, spread: 0.8, wide: 0.13, light: [1, 1, 0, 0] });
  const cheer = scene.burst({ at: [hoop[0], hoop[1] + 0.05, hoop[2]], count: 70, mat: [kit.mat("spark", { surface: "light", gain: 1.15, glow: 0.9, soft: true }), kit.mat("spark red", { surface: "cloth", gain: 1.2, glow: 0.7, soft: true })], r: 0.03, speed: 0.95, gravity: 1.1, seconds: 1.5, ball: true, wide: 0.04, light: [1, 1, 0, 0] });
  const papers = scene.burst({ at: [F[0], F[1], F[2] + 0.12], count: 34, mat: [white, kit.mat("sand"), kit.mat("bloom")], r: 0.036, speed: 1.7, gravity: 0.5, seconds: 2.2, spread: 0.5, way: [-0.35, 0.75, 1], wide: 0.12 });
  const feathers = scene.burst({ at: [1.15, 0.3, D - 0.06], count: 26, mat: metal, r: 0.024, speed: 0.6, gravity: 0.7, seconds: 1.6, spread: 1.2, wide: 0.3 });
  const there: Vec3 = [hoop[0] - ballAt[0], hoop[1] + 0.03 - ballAt[1], hoop[2] - ballAt[2]];
  scene.spot("Shoot the ball", [ballAt[0], 0.5, ballAt[2]], 0.4, act.go(ball, 3.2, { move: there, turn: -12.566 }), act.hop(ball, 1.22, 0.62), act.bow(ball, 0.76, [0, -1.18, 0.05], 1.22), act.hop(ball, 1.22, 0.62, { after: 1.98 }), act.hop(shooter, 0.55, 0.16), act.hop(blocker, 0.7, 0.3, { after: 0.12 }), act.swing(net, 0.9, { turn: 0.22, after: 1.2 }), act.burst(cheer, 1.25));
  scene.spot("Ride the skateboard", [boardAt[0], 0.3, boardAt[2]], 0.32, act.go(skate, 6, { move: [2.4, 0, 0] }), act.hop(skate, 0.7, 0.32, { after: 0.9 }));
  scene.spot("Play some music", [box1[0], 0.2, box1[2]], 0.28, act.burst(notes), act.burst(notes, 0.8), act.burst(notes, 1.6), act.swing(boom, 2.6, { turn: 0.09 }));
  scene.spot("Scatter the pigeons", [1.15, 0.28, D - 0.06], 0.34, act.burst(feathers), ...birds.map((b, i) => act.go(b, 9, { move: [-0.9 + i * 0.9, 1.7 + i * 0.25, 0.4], after: i * 0.12 })), ...birds.map((b, i) => act.bow(b, 9, [0.4, 0.3, 0.5], i * 0.12)));
  scene.spot("Spin the fan", F, 0.28, act.spin(fan, 5, 14), act.burst(papers, 0.3), act.burst(papers, 1.0), act.burst(papers, 1.7));
  scene.spot("Switch the floodlights", heads[0], 0.36, act.lamps(0));
  return scene;
}
