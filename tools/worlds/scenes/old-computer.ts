import { lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

/** What stands on the screen: a prompt, a listing, a picture made of characters. One sign is one cell. */
const SCREEN = [
  "RRRRRR..................",
  "........................",
  "RRR.RRRRR.RR............",
  "RRRRR.RR................",
  "........................",
];

export function oldComputer(): Scene {
  const scene = new Scene("old-computer", "Old computer", { rock: "#7C7568", grass: "#4BE07C", wall: "#E6DABF", roof: "#E8873C", wood: "#7A4B34", water: "#4C8FD0", light: "#FFD071", pine: "#12241C", cloth: "#D8463C", bloom: "#F3A7A0", metal: "#9C98A2", snow: "#FFFBEF" });
  scene.about = "A beige box from the eighties. Its arrow follows your pointer, and a snake from another game has got out.";
  scene.words = "retro terminal vintage pc coding tennis coffee";
  scene.view = { yaw: 0.44, pitch: 0.36, distance: 17, target: [0, 0.62, 0.1] };
  scene.light = "night";
  scene.lampColour = "#FFC27A";
  scene.sky = skyLike("look-crt-green");
  const kit = new Kit(scene, 1984);
  const [beige, wood, dark, white, red, blue, gold, steel, orange, tube] = [kit.mat("wall", { glow: 0.08 }), kit.mat("wood"), kit.mat("dark"), kit.mat("white"), kit.mat("cloth"), kit.mat("water"), kit.mat("brass", { gain: 1 }), kit.mat("metal", { gain: 1.15 }), kit.mat("roof"), kit.mat("tube", { surface: "pine", gain: 1.3, glow: 0.35, grain: 0.02 })];
  const phosphor = kit.mat("phosphor", { surface: "grass", gain: 1.25, glow: 0.95, group: 0 });
  const dim = kit.mat("dim phosphor", { surface: "grass", gain: 0.62, glow: 0.7, group: 0 });

  // ── the desk with a drawer ──
  const [W, D] = [2.5, 1.62];
  scene.add(together(box(0, -0.09, 0, W, 0.09, D, 0.03), box(0, -0.42, -0.05, W - 0.16, 0.26, D - 0.16, 0.02)), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: wood, tone: 1.16 + 0.1 * Math.sin(z * 30 + 5 * noise(x * 0.8, 1, z * 1.6)) };
    if (nz > 0.5 && y < -0.2) { const u = Math.abs(Math.abs(x) - 1.18) - 1.06; if (Math.abs(u) < 0.016 || Math.abs(Math.abs(y + 0.42) - 0.2) < 0.014) return { mat: wood, tone: 0.5 }; if (Math.abs(Math.abs(x) - 1.18) < 0.16 && Math.abs(y + 0.42) < 0.03) return gold; }
    return { mat: wood, tone: 0.92 + 0.07 * Math.sin(y * 40 + 4 * noise(x, y, z)) };
  });
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => pole([a * (W - 0.3), -0.66, b * (D - 0.34)], [a * (W - 0.24), -1.0, b * (D - 0.28)], 0.07, 0.045)))), { mat: wood, tone: 0.8 });

  // ── the case with two drives, and the monitor on it ──
  const C: Vec3 = [-0.22, 0, -0.42];
  const [cw, cd] = [0.98, 0.74];
  const FACE = C[2] + cd;
  scene.add(box(C[0], 0.23, C[2], cw, 0.21, cd, 0.03), (x, y, _z, nx, _ny, nz) => {
    if (nz > 0.6) {
      const [u, v] = [x - C[0], y - 0.23];
      for (const d of [0.2, 0.64]) {
        if (Math.abs(u - d) < 0.19 && Math.abs(v - 0.02) < 0.024) return { mat: dark, tone: 0.5 };
        if (Math.abs(Math.abs(u - d) - 0.205) < 0.012 && Math.abs(v) < 0.14) return { mat: beige, tone: 0.62 };
        if (flat(u - d + 0.14, v + 0.08) < 0.028) return d < 0.4 ? red : { mat: phosphor, tone: 1 };
      }
      if (u < -0.12 && Math.abs(v) < 0.13) return { mat: beige, tone: fract(v / 0.052) < 0.4 ? 0.6 : 0.95 };
      if (Math.abs(u + 0.5) < 0.09 && v > 0.15) return blue;
    }
    if (Math.abs(nx) > 0.6 && Math.abs(y - 0.23) < 0.1) return { mat: beige, tone: fract(y / 0.05) < 0.4 ? 0.6 : 0.92 };
    return { mat: beige, tone: 0.98 + 0.03 * noise(x * 3, y * 3, 1) };
  });
  const M: Vec3 = [C[0], 1.14, C[2] + 0.06];
  const [mw, mh, md] = [0.84, 0.62, 0.6];
  const GLASS = M[2] + md;
  const [sw, sh] = [0.62, 0.42];
  scene.add(together(cylinder(M[0], 0.47, M[2] - 0.05, 0.36, 0.05, 0.02)), { mat: beige, tone: 0.75 });
  scene.add(melted(0.06, box(M[0], M[1], M[2] + 0.1, mw, mh, md - 0.1, 0.05), box(M[0], M[1], M[2] - 0.42, mw * 0.72, mh * 0.74, 0.3, 0.08)), (x, y, z, _nx, ny, nz) => {
    const [u, v] = [x - M[0], y - M[1] - 0.05];
    if (nz > 0.6 && z > GLASS - 0.05) {
      if (Math.max(Math.abs(u) - sw - 0.07, Math.abs(v) - sh - 0.07) < 0) return { mat: dark, tone: 1 };
      if (v < -0.54 && Math.abs(u - 0.5) < 0.16) return fract((u - 0.34) / 0.107) < 0.55 ? steel : { mat: beige, tone: 0.8 };
      if (v < -0.54 && Math.abs(u + 0.6) < 0.09) return blue;
    }
    if (ny > 0.6 && z < M[2] + 0.2 && Math.abs(u) < 0.5) return { mat: beige, tone: fract(z / 0.07) < 0.42 ? 0.55 : 1 };
    return { mat: beige, tone: 1 };
  });
  // The glass bulges a little. The signs stand on it, one disc to a point.
  const bulge = (u: number, v: number) => GLASS + 0.012 + 0.05 * (1 - (u / sw) ** 2 * 0.6 - (v / sh) ** 2 * 0.6);
  scene.add(shape((x, y, z) => { const [u, v] = [x - M[0], y - M[1] - 0.05]; return Math.max(Math.abs(u) - sw, Math.abs(v) - sh, (z - bulge(u, v)) * 0.9, GLASS - 0.06 - z); }, [M[0], M[1] + 0.05, GLASS], 0.78), (_x, y) => ({ mat: tube, tone: fract(y / 0.066) < 0.5 ? 1.12 : 0.9 }), { shadow: false });
  const sign = (u: number, v: number, mat: number, tone = 1) => scene.disc({ at: [M[0] + u, M[1] + 0.05 + v, bulge(u, v) + 0.014], faces: [0, 0, 1], r: 0.021, mat, tone });
  SCREEN.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") for (const [du, dv] of [[-0.008, 0.012], [0.01, -0.008], [0.004, 0.016]]) sign(-0.53 + i * 0.042 + du, 0.34 - j * 0.066 + dv * (0.6 + 0.8 * shadeOf(i, j)), dim, 1.1); });
  // A game for two under it: a net, two bats and a ball.
  const COURT = -0.18;
  for (let i = 0; i < 9; i++) { sign(0, COURT + (i - 4) * 0.048, dim); sign(0, COURT + (i - 4) * 0.048 + 0.016, dim); }
  for (let i = 0; i <= 56; i++) for (const v of [0.212, -0.212]) sign((i / 28 - 1) * 0.55, COURT + v, dim, 1.1);
  const pieces = [-0.5, 0.5].map((u) => {
    const at: Vec3 = [M[0] + u, M[1] + 0.05 + COURT, GLASS];
    // The computer moves the left bat, the pointer moves the right one.
    const part = scene.part({ pivot: at, ...(u < 0 ? { move: [0, 0.075, 0], beats: 2 } : { with: { who: scene.follower({ home: at, from: [at[0], at[1] - 0.12, at[2]], to: [at[0], at[1] + 0.12, at[2]], speed: 4 }) } }) });
    scene.add(box(M[0] + u, M[1] + 0.05 + COURT, bulge(u, COURT) + 0.016, 0.02, 0.07, 0.012), phosphor, { part, shadow: false });
    return part;
  });
  const O: Vec3 = [M[0] - 0.42, M[1] + 0.05 + COURT, bulge(-0.42, COURT) + 0.03];
  const ball = scene.part({ pivot: O });
  scene.add(box(...O, 0.026, 0.026, 0.012), phosphor, { part: ball, shadow: false });
  scene.lamp([M[0], M[1], GLASS + 0.5], { reach: 1.25, power: 0.7, group: 0, halo: 0.3 });

  // ── the keyboard: four rows of caps in three pieces that dance when somebody types ──
  const K: Vec3 = [-0.2, 0, 0.92];
  const slope = 0.14;
  const lift = (z: number) => 0.085 - slope * (z - K[2]);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - K[0]) - 0.98, Math.abs(z - K[2]) - 0.36, y - lift(z), -y) * 0.9, [K[0], 0.06, K[2]], 1.08), { mat: beige, tone: 0.82 });
  const hands = [-0.6, 0, 0.6].map((x) => scene.part({ pivot: K, near: { reach: 0.46, at: [K[0] + x, 0.12, K[2]], move: [0, -0.032, 0] } }));
  const cap = (x: number, z: number, half: number, mat: Paint, n: number) => scene.add(box(x, lift(z) + 0.035, z, half, 0.034, 0.052, 0.012), mat, { part: hands[n % 3] });
  for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) {
    const x = K[0] - 0.84 + i * 0.135 + (row % 2) * 0.03;
    const z = K[2] - 0.24 + row * 0.135;
    cap(x, z, 0.054, row === 0 && i === 0 ? red : i === 12 || (i === 0 && row > 0) ? { mat: kit.mat("rock", { gain: 1.2 }), tone: 1 } : { mat: beige, tone: 1.12 + 0.06 * shadeOf(i, row) }, Math.floor(shadeOf(i, row) * 3));
  }
  cap(K[0], K[2] + 0.3, 0.42, { mat: beige, tone: 1.15 }, 1);

  // ── the mouse on its mat, joined to the arrow on the screen ──
  const Q: Vec3 = [1.32, 0, 0.92];
  scene.add(box(Q[0], 0.012, Q[2], 0.42, 0.014, 0.36, 0.006), (x, _y, z) => (Math.abs(x - Q[0]) > 0.385 || Math.abs(z - Q[2]) > 0.325 ? red : { mat: blue, tone: fract((x + z) / 0.12) < 0.5 ? 0.85 : 1 }));
  const slides = scene.follower({ home: Q, from: [Q[0] - 0.24, 0, Q[2] - 0.12], to: [Q[0] + 0.24, 0, Q[2] + 0.14], speed: 5 });
  const mouse = scene.part({ pivot: Q, axis: [0, 1, 0], with: { who: slides } });
  const cord = scene.part({ with: { who: slides } });
  scene.add(melted(0.03, box(Q[0], 0.075, Q[2], 0.095, 0.045, 0.14, 0.03)), (x, y, z) => (z < Q[2] - 0.05 && y > 0.09 && Math.abs(x - Q[0]) > 0.012 && z > Q[2] - 0.125 ? { mat: kit.mat("rock", { gain: 1.2 }), tone: 1.1 } : { mat: beige, tone: 1.08 }), { part: mouse });
  // Its cord goes behind the case, so that nobody sees the end of it move along.
  for (let i = 0; i <= 96; i++) { const u = i / 50; const at: Vec3 = [Q[0] - 0.02 - 0.36 * Math.min(1, u) ** 2 - 0.5 * Math.max(0, u - 1.45) + 0.05 * Math.sin(Math.min(1, u) * 7), 0.03 + 0.12 * Math.sin(Math.PI * Math.min(1, u)), Q[2] - 0.16 - 0.72 * u - 0.5 * Math.max(0, u - 1)]; scene.disc({ at, faces: [0, 1, 0.2], r: 0.021, mat: beige, tone: 0.75, part: cord }); }
  const Y: Vec3 = [M[0] + 0.22, M[1] + 0.3, bulge(0.22, 0.25) + 0.03];
  const arrow = scene.part({ pivot: Y, with: { who: scene.follower({ home: Y, from: [M[0] - 0.58, M[1] - 0.1, Y[2]], to: [M[0] + 0.44, M[1] + 0.42, Y[2]], speed: 7 }) } });
  scene.add(shape((x, y, z) => { const [u, v] = [x - Y[0], Y[1] - y]; return Math.max(-u, u - v * 0.8, v + u * 0.55 - 0.27, Math.abs(z - Y[2]) - 0.012) * 0.7; }, [Y[0] + 0.07, Y[1] - 0.13, Y[2]], 0.2), kit.mat("bright", { surface: "snow", gain: 1.05, glow: 0.95, group: 0 }), { part: arrow, shadow: false });

  // ── a floppy by the drives, a box of them, a duck, a mug and a lamp ──
  const F: Vec3 = [C[0] + 0.2, 0.25, FACE + 0.42];
  const floppy = scene.part({ pivot: F, axis: [1, 0, 0], near: { reach: 0.4, move: [0, 0, -0.13] } });
  const disk = (label: number): Thing => new Thing().add(box(0, 0, 0, 0.16, 0.016, 0.16, 0.006), (x, _y, z) => (z < -0.06 && Math.abs(x) < 0.075 ? steel : z > 0.0 && Math.abs(x) < 0.12 ? (fract(z / 0.05) < 0.3 ? { mat: label, tone: 0.8 } : white) : { mat: label, tone: 1.05 }));
  scene.put(disk(blue), F, { part: floppy });
  const X: Vec3 = [1.28, 0, -0.3];
  scene.add(without(box(X[0], 0.14, X[2], 0.23, 0.14, 0.25, 0.02), box(X[0], 0.2, X[2], 0.2, 0.14, 0.22)), { mat: kit.mat("smoky", { surface: "rock", gain: 0.95 }), tone: 1 });
  for (let i = 0; i < 6; i++) scene.put(new Thing().add(box(0, 0.2, 0, 0.165, 0.165, 0.016, 0.004), (x, y) => (y > 0.24 && Math.abs(x) < 0.12 ? white : { mat: [red, blue, gold, orange, dark, steel][i], tone: 1.1 })), [X[0], 0.02, X[2] - 0.17 + i * 0.068]);
  const U: Vec3 = [M[0] + 0.42, M[1] + mh + 0.02, M[2] + 0.2];
  const duck = scene.part({ pivot: U, axis: [0, 0, 1] });
  const yellow = kit.mat("duck", { surface: "light", gain: 1.02, glow: 0.2 });
  scene.put(new Thing().add(melted(0.03, shape((x, y, z) => flat(flat(x, z * 0.82), (y - 0.1) * 1.25) - 0.13, [0, 0.1, 0], 0.18), cone(0, 0.15, -0.13, 0.05, 0.012, 0.05)), yellow).add(sphere(0, 0.265, 0.07, 0.088), yellow).add(melted(0.01, box(0, 0.25, 0.165, 0.045, 0.014, 0.036, 0.01)), orange).add(together(sphere(-0.05, 0.29, 0.135, 0.018), sphere(0.05, 0.29, 0.135, 0.018)), dark, { shadow: false }), U, { yaw: 0.35, size: 1.15, part: duck, looks: 1.1 });
  const V: Vec3 = [-1.62, 0, 0.72];
  scene.put(new Thing().add(without(lathe([0, 0, 0], [[0, 0.14], [0.03, 0.17], [0.34, 0.17]]), cylinder(0, 0.25, 0, 0.14, 0.17)), (_x, y) => (Math.abs(y - 0.2) < 0.05 ? orange : white)).add(cylinder(0, 0.28, 0, 0.142, 0.012), { mat: kit.mat("coffee", { surface: "wood", gain: 0.7 }), tone: 0.9 }).add(tipped(ring(-0.22, 0.18, 0, 0.075, 0.024), [-0.22, 0.18, 0], [1, 0, 0], Math.PI / 2), white).with(kit.steam(46, 0.06), [0, 0.34, 0]), V);
  const spoon = scene.part({ pivot: [V[0], 0.3, V[2]], axis: [0, 1, 0], turns: 12, near: { reach: 0.44, wakes: true } });
  scene.add(capsule([V[0] + 0.05, 0.2, V[2] + 0.02], [V[0] + 0.14, 0.56, V[2] + 0.04], 0.018), { mat: steel, tone: 1.3 }, { part: spoon });
  const L: Vec3 = [-1.86, 0, -0.7];
  const [knee, neck]: Vec3[] = [[L[0] - 0.12, 0.92, L[2]], [L[0] + 0.52, 1.5, L[2] + 0.36]];
  scene.add(together(cylinder(L[0], 0.04, L[2], 0.24, 0.04, 0.02), capsule([L[0], 0.06, L[2]], knee, 0.03), capsule(knee, neck, 0.03), sphere(...knee, 0.055)), { mat: red, tone: 1 });
  const shade = scene.part({ pivot: neck, watch: { front: [0, -1, 0], most: 0.55 } });
  scene.put(new Thing().add(without(cone(0, 0, 0, 0.27, 0.09, 0.17), cone(0, -0.05, 0, 0.24, 0.07, 0.17)), (_x, _y, _z, _nx, ny) => (ny < -0.2 ? { mat: kit.mat("lit2"), tone: 1 } : { mat: red, tone: 1.05 })).add(sphere(0, -0.08, 0, 0.09), kit.mat("lit2"), { shadow: false }), [neck[0] + 0.03, neck[1] - 0.1, neck[2] + 0.04], { part: shade });
  scene.lamp([neck[0] + 0.03, neck[1] - 0.24, neck[2] + 0.06], { reach: 2.5, power: 2.1, group: 1, halo: 0.36, part: shade });
  // Notes stuck to the edge of the screen, and a stack of fan paper.
  for (const [u, v, m] of [[-0.74, 0.34, yellow], [-0.75, 0.12, kit.mat("bloom", { glow: 0.1 })]] as const) scene.add(tipped(box(M[0] + u, M[1] + v, GLASS + 0.014, 0.085, 0.085, 0.012), [M[0] + u, M[1] + v, GLASS], [0, 0, 1], u * 0.2 + v * 0.3), (x, y) => (fract((y - M[1]) / 0.05) < 0.3 && Math.abs(x - M[0] - u) < 0.055 ? { mat: m, tone: 0.55 } : m));
  scene.add(box(1.86, 0.1, -0.86, 0.36, 0.1, 0.42, 0.01), (x, y, _z, _nx, ny) => (ny > 0.5 ? (Math.abs(Math.abs(x - 1.86) - 0.325) < 0.018 ? { mat: beige, tone: 0.7 } : { mat: fract((_z + 0.86) / 0.14) < 0.5 ? kit.mat("fan paper", { surface: "grass", gain: 1.15 }) : white, tone: 1 }) : { mat: white, tone: fract(y / 0.045) < 0.4 ? 0.7 : 1 }));

  // ── the snake of another game has got out, and goes along the edge of the desk ──
  const N: Vec3 = [-0.72, 0.062, 1.47];
  const head = scene.followers.length;
  const darker = kit.mat("dim phosphor", { surface: "grass", gain: 0.62, glow: 0.5, grain: 0 });
    const joints = Array.from({ length: 8 }, (_, i) => {
    const at: Vec3 = [N[0] - i * 0.2, N[1], N[2]];
    const who = scene.follower({ home: at, front: [1, 0, 0], ...(i ? { after: { who: head, gap: i * 0.2 } } : { from: [-2.25, N[1], 1.44], to: [2.25, N[1], 1.5], speed: 2.4, strolls: 8 }) });
    const part = scene.part({ pivot: at, with: { who } });
    if (i) scene.add(box(...at, 0.055, 0.055, 0.055, 0.006), i % 2 ? darker : phosphor, { part });
    else {
      scene.add(box(...at, 0.075, 0.07, 0.075, 0.01), phosphor, { part });
      scene.add(together(...[-1, 1].map((k) => box(at[0] + 0.05, at[1] + 0.03, at[2] + k * 0.06, 0.02, 0.022, 0.016, 0.004))), dark, { part, shadow: false });
    }
    return { who, part };
  });
  const bite: Vec3 = [N[0] + 0.15, N[1] + 0.01, N[2]];
  const apple = scene.part({ pivot: bite, axis: [0, 1, 0], away: true, with: { who: head } });
  scene.add(box(...bite, 0.05, 0.05, 0.05, 0.012), red, { part: apple });
  scene.add(box(bite[0], bite[1] + 0.066, bite[2], 0.016, 0.02, 0.016, 0.004), phosphor, { part: apple });

  const chars = [phosphor, kit.mat("green spark", { surface: "grass", gain: 1.3, glow: 1, soft: true })];
  const letters = scene.burst({ at: [M[0] - 0.1, M[1] + 0.1, GLASS + 0.12], count: 80, mat: chars, r: 0.032, speed: 0.9, gravity: -0.1, seconds: 1.6, spread: 1.1, way: [0, 0.6, 1], wide: 0.3, light: [1, 1, 0, 0] });
  const squeak = scene.burst({ at: [U[0], U[1] + 0.42, U[2] + 0.1], count: 22, mat: [kit.mat("note", { surface: "light", gain: 1.1, glow: 0.8, soft: true })], r: 0.036, speed: 0.7, gravity: 0, seconds: 1.1, spread: 0.9, light: [1, 1, 0, 0] });
  const point = scene.burst({ at: [M[0] + 0.5, M[1] + 0.05 + COURT, GLASS + 0.1], count: 40, mat: chars, r: 0.028, speed: 0.8, gravity: 0.4, seconds: 0.9, spread: 1.4, way: [-0.6, 0.3, 1], light: [1, 1, 0, 0] });
  scene.spot("Type on the keyboard", [K[0], 0.14, K[2]], 0.5, ...hands.flatMap((h, n) => [0, 1, 2, 3].map((i) => act.hop(h, 0.22, -0.045, { after: n * 0.13 + i * 0.34 }))), act.burst(letters, 0.2), act.burst(letters, 1.0));
  scene.spot("Play a point", [M[0], M[1] - 0.1, GLASS + 0.05], 0.4, act.go(ball, 4.2, { move: [0.86, 0.1, 0] }), act.bow(ball, 0.8, [0, 0.19, 0], 0.05), act.bow(ball, 0.75, [0, -0.2, 0], 0.85), act.bow(ball, 1.2, [0, -0.17, 0], 2.8), act.bow(pieces[1], 1.6, [0, 0.1, 0], 0.7), act.bow(pieces[0], 1.6, [0, -0.08, 0], 2.9), act.burst(point, 1.62));
  scene.spot("Put the floppy in", [F[0], F[1], F[2]], 0.26, act.go(floppy, 4.4, { move: [0, 0, -0.62] }), act.burst(letters, 2.0));
  scene.spot("Squeak the duck", [U[0], U[1] + 0.2, U[2]], 0.28, act.hop(duck, 0.5, 0.2, { turn: 0.35 }), act.hop(duck, 0.4, 0.1, { turn: -0.3, after: 0.55 }), act.burst(squeak), act.burst(squeak, 0.55));
  scene.spot("Shake the mouse", [Q[0], 0.1, Q[2]], 0.28, act.swing(mouse, 2.2, { move: [0.2, 0, 0.05], turn: 0.25 }), act.swing(cord, 2.2, { move: [0.2, 0, 0.05] }), act.swing(arrow, 2.2, { move: [0.24, 0.06, 0] }));
  // The apple goes up and comes down into its mouth, and a lump runs through it.
  scene.spot("Toss the snake an apple", { who: head, at: [N[0], 0.1, N[2]] }, 0.26, act.hop(apple, 1.0, 0.5, { turn: 2 }), ...joints.map(({ part }, i) => act.hop(part, 0.32, 0.075, { after: 0.98 + i * 0.09 })));
  scene.spot("Stir the coffee", [V[0], 0.36, V[2]], 0.28, act.spin(spoon, 2.6, 5));
  scene.spot("Switch the computer", [C[0] + 0.62, 0.22, FACE], 0.26, act.lamps(0));
  scene.spot("Switch the desk lamp", [neck[0] + 0.03, neck[1] - 0.1, neck[2] + 0.04], 0.34, act.lamps(1));
  return scene;
}
