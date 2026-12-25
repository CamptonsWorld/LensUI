import { comes, gear, lathe, person, wheel } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint, type Painter } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, placed, pole, ring, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function robotWorkshop(): Scene {
  const scene = new Scene("robot-workshop", "Robot workshop", { rock: "#6B7C8C", grass: "#7BE08A", wall: "#F3EADA", roof: "#FF9238", wood: "#8A5A3C", water: "#4FD6F2", light: "#FFD27A", pine: "#1E5663", cloth: "#E8493C", bloom: "#FF8FA8", metal: "#8FA6B4", snow: "#F6FBFF" });
  scene.about = "A half-built robot, an arm that welds, and a robot on one wheel that rolls to your pointer.";
  scene.words = "robots engineer laboratory factory machine science tools";
  scene.view = { yaw: 0.56, pitch: 0.42, distance: 17, target: [-0.1, 0.85, 0] };
  scene.key = [0.25, 0.62, 0.75];
  scene.sky = skyLike("pattern-dot-sun", { stops: ["#04141C", "#0A3644", "#147A86", "#5FDCCB", "#F0FFF6"], brightness: 0.85 });
  const kit = new Kit(scene, 1811);
  const [wall, cream, orange, red, metal, iron, black, wood, brass, teal, white] = [kit.mat("pine", { gain: 1.1, grain: 0.05 }), kit.mat("wall"), kit.mat("roof"), kit.mat("cloth"), kit.mat("metal"), kit.mat("iron"), kit.mat("black"), kit.mat("wood"), kit.mat("brass"), kit.mat("teal", { surface: "pine", gain: 1.7, grain: 0.05 }), kit.mat("white")];
  const [lit, eyes, spark] = [kit.mat("lit"), kit.mat("eyes", { surface: "water", gain: 1.2, glow: 0.95, group: 0, grain: 0 }), kit.mat("spark", { surface: "water", gain: 1.35, glow: 1, soft: true })];
  const heart = kit.mat("heart", { surface: "bloom", gain: 1.2, glow: 0.95, group: 0, grain: 0 });

  // ── the room: a floor of plates, a wall at the back and one on the left ──
  const [W, D, H] = [2.5, 1.95, 2.3];
  const stand: [number, number] = [-0.42, -0.42];
  scene.add(box(0, -0.1, 0, W, 0.1, D, 0.01), (x, y, z, _nx, ny): Paint => {
    if (ny < 0.5) return { mat: iron, tone: Math.abs(y + 0.1) < 0.02 ? 0.7 : 1 };
    const r = flat(x - stand[0], z - stand[1]);
    if (r > 0.86 && r < 1.0) return fract((Math.atan2(z - stand[1], x - stand[0]) / 6.2832) * 22) < 0.5 ? kit.mat("brass", {}) : black;
    const [u, v] = [fract((x + 9) / 0.52), fract((z + 9) / 0.52)];
    if (u < 0.05 || v < 0.05) return { mat: kit.mat("rock"), tone: 0.6 };
    return { mat: kit.mat("rock"), tone: 0.95 + 0.14 * shadeOf(Math.floor((x + 9) / 0.52), Math.floor((z + 9) / 0.52)) + (Math.sin(x * 48) * Math.sin(z * 48) > 0.6 ? 0.22 : 0) };
  });
  const panel = (along: number, y: number): Paint => {
    if (y < 0.1) return { mat: iron, tone: 1 };
    if (Math.abs(y - 0.86) < 0.05) return orange;
    if (Math.abs(y - 0.95) < 0.02) return cream;
    const joint = fract((along + 9) / 0.62) < 0.04;
    const rivet = Math.abs(fract((along + 9) / 0.62) - 0.08) < 0.03 && fract(y / 0.2) < 0.2;
    return { mat: wall, tone: joint ? 0.55 : rivet ? 1.5 : y < 0.86 ? 0.82 : 1 };
  };
  const glass: Vec3 = [1.32, 1.5, -D + 0.05];
  scene.add(without(box(0, H / 2, -D + 0.05, W, H / 2, 0.05), tipped(cylinder(...glass, 0.42, 0.2), glass, [1, 0, 0], Math.PI / 2)), (x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: iron, tone: 1.2 } : panel(x, y)));
  scene.add(box(-W + 0.05, H / 2, 0, 0.05, H / 2, D), (_x, y, z, _nx, ny) => (ny > 0.5 ? { mat: iron, tone: 1.2 } : panel(z, y)));
  // A round window with a cross in it, and the night behind.
  scene.add(tipped(ring(...glass, 0.43, 0.05), glass, [1, 0, 0], Math.PI / 2), brass);
  scene.add(together(box(glass[0], glass[1], glass[2], 0.42, 0.018, 0.02), box(glass[0], glass[1], glass[2], 0.018, 0.42, 0.02)), iron);
  scene.add(tipped(cylinder(glass[0], glass[1], glass[2] - 0.05, 0.42, 0.012), [glass[0], glass[1], glass[2] - 0.05], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x - 1.48, y - 1.62) < 0.1 ? kit.mat("moon", { surface: "light", gain: 1.15, glow: 1 }) : shadeOf(Math.floor(x / 0.035), Math.floor(y / 0.035)) > 0.965 ? white : { mat: kit.mat("night", { surface: "pine", gain: 0.8, glow: 0.3 }), tone: 0.9 }), { shadow: false });

  // ── wheels that turn on the back wall ──
  const cogs = ([[-1.62, 1.6, 0.36, 18, 1, brass], [-1.06, 1.42, 0.2, 10, -2, orange], [-1.18, 1.92, 0.18, 9, -2, metal]] as const).map(([x, y, r, teeth, turns, mat]) => {
    const at: Vec3 = [x, y, -D + 0.17];
    const part = scene.part({ pivot: at, axis: [0, 0, 1], turns });
    scene.add(placed(tipped(gear(r, teeth, 0.03), [0, 0, 0], [1, 0, 0], Math.PI / 2), at), (X, Y) => ({ mat, tone: flat(X - x, Y - y) < r * 0.3 ? 0.7 : 1.1 }), { part });
    scene.add(tipped(cylinder(x, y, -D + 0.14, 0.03, 0.05), [x, y, -D + 0.14], [1, 0, 0], Math.PI / 2), iron);
    return part;
  });

  // ── the big robot on its stand. Its head and one arm are parts of their own ──
  const B: Vec3 = [stand[0], 0.12, stand[1]];
  scene.add(cylinder(B[0], 0.06, B[2], 0.82, 0.06, 0.01), (_x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: metal, tone: 0.85 } : Math.abs(y - 0.06) < 0.03 ? orange : iron));
  const dark: Paint = { mat: iron, tone: 0.95 };
  for (const s of [-1, 1]) {
    scene.add(melted(0.04, box(B[0] + s * 0.25, 0.22, B[2] + 0.08, 0.17, 0.09, 0.25, 0.05)), { mat: orange, tone: 1 });
    scene.add(together(pole([B[0] + s * 0.25, 0.26, B[2]], [B[0] + s * 0.24, 0.72, B[2]], 0.075), ...[0, 1, 2].map((i) => ring(B[0] + s * 0.245, 0.4 + i * 0.1, B[2], 0.075, 0.026))), dark);
  }
  // Its body is round like a boiler, open at the front, with a heart that glows inside.
  const body = melted(0.05, ellipsoid(B[0], 1.12, B[2], 0.52, 0.5, 0.42), cylinder(B[0], 0.74, B[2], 0.3, 0.06, 0.02));
  const hatch = box(B[0], 1.12, B[2] + 0.42, 0.24, 0.22, 0.2, 0.03);
  scene.add(without(body, hatch), (x, y, z) => {
    if (Math.max(Math.abs(x - B[0]) - 0.24, Math.abs(y - 1.12) - 0.22) < 0.035 && z > B[2] + 0.1) return z > B[2] + 0.23 && Math.max(Math.abs(x - B[0]) - 0.24, Math.abs(y - 1.12) - 0.22) > -0.012 ? metal : { mat: iron, tone: 0.7 };
    if (Math.abs(y - 0.8) < 0.035) return orange;
    if (Math.abs(y - 1.12) < 0.012 || (Math.abs(x - B[0]) < 0.012 && z < B[2])) return { mat: cream, tone: 0.7 };
    return { mat: cream, tone: 1.02 };
  });
  scene.add(tipped(box(B[0] - 0.33, 1.12, B[2] + 0.41, 0.022, 0.2, 0.2, 0.015), [B[0] - 0.25, 1.12, B[2] + 0.36], [0, 1, 0], -0.75), { mat: cream, tone: 1.08 });
  const H0: Vec3 = [B[0] + 0.03, 1.13, B[2] + 0.27];
  scene.add(melted(0.03, sphere(H0[0] - 0.045, H0[1] + 0.03, H0[2], 0.06), sphere(H0[0] + 0.045, H0[1] + 0.03, H0[2], 0.06), tipped(cone(H0[0], H0[1] - 0.055, H0[2], 0.004, 0.09, 0.055), H0, [0, 0, 1], 0)), heart, { shadow: false });
  scene.lamp(H0, { reach: 0.8, power: 1, halo: 0.35 });
  for (const [x, y] of [[-0.16, -0.12], [0.17, 0.12], [-0.17, 0.14], [0.16, -0.14]]) scene.add(tipped(cylinder(B[0] + x, 1.12 + y, B[2] + 0.24, 0.045, 0.02), [B[0] + x, 1.12 + y, B[2] + 0.24], [1, 0, 0], Math.PI / 2), brass);
  const neck: Vec3 = [B[0], 1.62, B[2]];
  scene.add(together(pole([B[0], 1.55, B[2]], [B[0], 1.72, B[2]], 0.07), ring(B[0], 1.63, B[2], 0.08, 0.025)), dark);
  const head = scene.part({ pivot: neck, axis: [0, 0, 1], swing: 0.05, beats: 2, watch: { front: [0, 0, 1], most: 0.6 } });
  scene.put(
    new Thing()
      .add(melted(0.04, box(0, 0.24, 0, 0.33, 0.17, 0.24, 0.09), ellipsoid(0, 0.36, 0, 0.29, 0.13, 0.21)), (_x, y, z) => (z > 0.215 && y > 0.13 && y < 0.36 ? black : { mat: cream, tone: y > 0.42 ? 1.15 : 1.02 }))
      .add(together(sphere(-0.13, 0.25, 0.235, 0.062), sphere(0.13, 0.25, 0.235, 0.062)), eyes, { shadow: false })
      .add(together(...[-0.06, -0.02, 0.02, 0.06].map((x) => box(x, 0.155, 0.245, 0.012, 0.018, 0.012))), eyes, { shadow: false })
      .add(together(...[-1, 1].map((s) => tipped(cylinder(s * 0.36, 0.25, 0, 0.09, 0.035, 0.01), [s * 0.36, 0.25, 0], [0, 0, 1], Math.PI / 2))), orange)
      .add(pole([0, 0.47, 0], [0.03, 0.68, 0], 0.014), metal)
      .add(sphere(0.03, 0.71, 0, 0.045), kit.mat("lit2")),
    neck,
    { part: head }
  );
  const armOf = (s: number, up: boolean): Thing => {
    const elbow: Vec3 = up ? [s * 0.32, 0.06, 0.12] : [s * 0.2, -0.36, 0.05];
    const hand: Vec3 = up ? [s * 0.36, 0.46, 0.2] : [s * 0.16, -0.66, 0.2];
    const claw = [-1, 1].map((q) => capsule([hand[0] + q * 0.05, hand[1] + (up ? 0.06 : -0.06), hand[2]], [hand[0] + q * 0.06, hand[1] + (up ? 0.17 : -0.16), hand[2] + 0.03], 0.028));
    return new Thing().add(sphere(0, 0, 0, 0.13), orange).add(together(capsule([0, 0, 0], elbow, 0.055), capsule(elbow, hand, 0.05)), (x, y, z) => ({ mat: iron, tone: fract((Math.abs(x) + Math.abs(y) + z) / 0.07) < 0.4 ? 0.75 : 1.15 })).add(sphere(...elbow, 0.075), metal).add(melted(0.02, sphere(...hand, 0.08), ...claw), orange);
  };
  const S: Vec3 = [B[0] + 0.55, 1.32, B[2]];
  const arm = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.03, beats: 2, start: 1, near: { reach: 0.55, turn: 0.22 } });
  scene.put(armOf(1, true), S, { part: arm });
  scene.put(armOf(-1, false), [B[0] - 0.55, 1.32, B[2]]);
  // Cables from its back to a box on the wall.
  for (let i = 0; i < 3; i++) for (let k = 0; k < 40; k++) { const u = k / 39; const at: Vec3 = [B[0] - 0.2 + i * 0.14 - u * (0.3 + i * 0.05), 1.25 - 0.9 * Math.sin(Math.PI * u) * (0.8 + i * 0.12) + u * 0.2, B[2] - 0.36 - u * 1.02]; for (const f of [-1, 1]) scene.disc({ at, faces: [f * 0.7, 0.5, 0.6], r: 0.022, mat: [red, brass, teal][i] }); }

  // ── the arm that welds: it turns on its foot ──
  const A: Vec3 = [1.36, 0, -0.72];
  scene.add(together(cylinder(A[0], 0.07, A[2], 0.27, 0.07, 0.02), cylinder(A[0], 0.2, A[2], 0.17, 0.08, 0.02)), (_x, y) => (y > 0.13 ? orange : iron));
  const welder = scene.part({ pivot: [A[0], 0, A[2]], axis: [0, 1, 0], swing: 0.16, beats: 1, near: { reach: 0.6, turn: 0.3, at: [A[0] - 0.1, 0.85, A[2] + 0.3] } });
  const tip: Vec3 = [-0.28, 0.52, 0.86];
  scene.put(new Thing().add(sphere(0, 0.32, 0, 0.12), iron).add(melted(0.02, capsule([0, 0.32, 0], [0.05, 0.98, -0.22], 0.075)), { mat: orange, tone: 1.02 }).add(sphere(0.05, 1.0, -0.22, 0.1), iron).add(capsule([0.05, 1.0, -0.22], [-0.2, 1.06, 0.62], 0.055), { mat: orange, tone: 1.02 }).add(together(sphere(-0.2, 1.06, 0.62, 0.075), pole([-0.2, 1.06, 0.62], [-0.27, 0.66, 0.82], 0.035)), iron).add(pole([-0.27, 0.68, 0.81], [tip[0], tip[1] + 0.02, tip[2]], 0.026, 0.008), brass).add(capsule([0, 0.4, -0.09], [0, 0.95, -0.34], 0.022), red), A, { part: welder });
  scene.lamp([A[0] + tip[0], A[1] + tip[1], A[2] + tip[2]], { reach: 0.9, power: 0.9, halo: 0.3 });
  // What it works on: a turntable of small robots, one more finished than the last.
  const T: Vec3 = [A[0] + tip[0] + 0.02, 0, A[2] + tip[2] + 0.5];
  scene.add(cylinder(T[0], 0.06, T[2], 0.3, 0.06, 0.01), iron);
  const table = scene.part({ pivot: T, turns: 1 });
  scene.add(cylinder(T[0], 0.17, T[2], 0.66, 0.045, 0.01), (x, _y, z, _nx, ny) => (ny > 0.5 ? { mat: metal, tone: flat(x - T[0], z - T[2]) > 0.6 ? 1.2 : 0.95 } : fract((Math.atan2(z - T[2], x - T[0]) / 6.2832) * 20) < 0.5 ? brass : black), { part: table });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.2832;
    const paint = [red, teal, brass, orange, cream, teal][i];
    const t = new Thing().add(box(0, 0.09, 0, 0.075, 0.075, 0.06, 0.02), { mat: paint, tone: 1.05 });
    if (i > 0) t.add(together(capsule([-0.045, 0.02, 0], [-0.045, 0.0, 0.03], 0.024), capsule([0.045, 0.02, 0], [0.045, 0.0, 0.03], 0.024)), iron);
    if (i > 1) t.add(together(capsule([-0.09, 0.13, 0], [-0.12, 0.06, 0.04], 0.02), capsule([0.09, 0.13, 0], [0.12, 0.06, 0.04], 0.02)), metal);
    if (i > 2) t.add(box(0, 0.22, 0, 0.062, 0.05, 0.05, 0.02), { mat: paint, tone: 1.15 });
    if (i > 3) t.add(together(sphere(-0.026, 0.225, 0.05, 0.016), sphere(0.026, 0.225, 0.05, 0.016)), eyes, { shadow: false });
    if (i > 4) t.add(pole([0, 0.27, 0], [0, 0.34, 0], 0.009), metal).add(sphere(0, 0.35, 0, 0.02), red);
    scene.put(t, [T[0] + Math.cos(a) * 0.45, 0.215, T[2] + Math.sin(a) * 0.45], { yaw: Math.PI / 2 - a, size: 1.1, part: table });
  }

  // ── a coil in the corner that throws sparks ──
  const C: Vec3 = [2.06, 0, -1.42];
  scene.add(lathe([C[0], 0, C[2]], [[0, 0.28], [0.12, 0.26], [0.13, 0.13], [1.12, 0.11], [1.13, 0.17], [1.2, 0.17]]), (_x, y) => (y > 0.13 && y < 1.12 ? (fract(y / 0.075) < 0.5 ? { mat: brass, tone: 1.15 } : { mat: wood, tone: 0.9 }) : iron));
  scene.add(tipped(ring(C[0], 1.33, C[2], 0.17, 0.085), [C[0], 1.33, C[2]], [1, 0, 0], 0), { mat: metal, tone: 1.35 });
  const zap = scene.burst({ at: [C[0], 1.36, C[2]], count: 150, mat: [spark, white, spark], r: 0.03, speed: 2.2, gravity: 0, seconds: 0.42, ball: true, wide: 0.17, light: [1, 1, 0, 0] });
  const glow = scene.burst({ at: [C[0], 1.36, C[2]], count: 60, mat: spark, r: 0.05, speed: 0.7, gravity: 0.3, seconds: 0.9, ball: true, wide: 0.17, light: [1, 1, 0, 0] });

  // ── the workbench on the left: a screen, tools on the wall, a lamp, a mug ──
  const X = -W + 0.42;
  scene.add(box(X, 0.5, 0.35, 0.3, 0.03, 1.15, 0.01), { mat: wood, tone: 1.15 });
  scene.add(together(...[-0.7, 0.35, 1.4].map((z) => box(X, 0.24, z, 0.26, 0.24, 0.03))), iron);
  scene.add(box(X, 0.26, 0.9, 0.25, 0.2, 0.46, 0.01), (_x, y, z, nx) => (nx > 0.5 ? (fract((y - 0.06) / 0.13) < 0.12 || Math.abs(z - 0.9) < 0.01 ? { mat: red, tone: 0.55 } : Math.abs(fract((y - 0.06) / 0.13) - 0.55) < 0.1 && Math.abs(Math.abs(z - 0.9) - 0.23) < 0.06 ? metal : red) : { mat: red, tone: 0.9 }));
  scene.put(new Thing().add(box(0, 0.24, 0, 0.32, 0.2, 0.03, 0.02), (x, y, z) => { if (z < 0.02 || Math.abs(x) > 0.285 || Math.abs(y - 0.24) > 0.165) return black; const line = Math.floor((y - 0.06) / 0.045); return x < -0.02 && fract((y - 0.06) / 0.045) > 0.42 && x + 0.27 < 0.24 * shadeOf(line, 3) + 0.03 ? eyes : flat(x - 0.13, y - 0.26) < 0.085 && Math.abs(flat(x - 0.13, y - 0.26) - 0.065) < 0.018 ? heart : { mat: kit.mat("screen", { surface: "pine", gain: 0.9, glow: 0.4, group: 0 }), tone: 1 }; }).add(together(pole([0, 0, -0.03], [0, 0.08, -0.03], 0.03), box(0, 0.01, -0.02, 0.12, 0.012, 0.07)), black), [X - 0.05, 0.53, 0.0], { yaw: 1.2, size: 1.05 });
  scene.lamp([X + 0.25, 0.8, 0.1], { reach: 0.8, power: 0.7 });
  scene.put(new Thing().add(without(cylinder(0, 0.06, 0, 0.05, 0.06, 0.01), cylinder(0, 0.08, 0, 0.036, 0.06)), red).add(tipped(ring(0.055, 0.06, 0, 0.028, 0.01), [0.055, 0.06, 0], [1, 0, 0], Math.PI / 2), red).with(kit.steam(26, 0.025), [0, 0.11, 0]), [X + 0.12, 0.53, 0.5], { yaw: 0.4 });
  for (let i = 0; i < 9; i++) scene.add([box(X + kit.between(-0.15, 0.2), 0.56, 0.75 + i * 0.075, 0.03, 0.025, 0.03, 0.006), cylinder(X + kit.between(-0.15, 0.2), 0.555, 0.75 + i * 0.075, 0.034, 0.02), placed(gear(0.05, 7, 0.014), [X + kit.between(-0.12, 0.2), 0.55, 0.75 + i * 0.075])][i % 3], [brass, metal, orange, teal][i % 4]);
  // A board of tools: spanners, a hammer, a saw, a screwdriver.
  const wallX = -W + 0.115;
  scene.add(box(wallX, 1.42, 0.35, 0.015, 0.34, 0.95, 0.005), (_x, y, z) => ({ mat: wood, tone: flat(fract((y + 9) / 0.09) - 0.5, fract((z + 9) / 0.09) - 0.5) < 0.17 ? 0.6 : 1.15 }));
  const hang = (z: number, y: number, s: (z0: number, y0: number) => ReturnType<typeof box>, m: Paint | Painter) => scene.add(s(z, y), m);
  for (let i = 0; i < 4; i++) hang(-0.42 + i * 0.16, 1.45, (z, y) => without(together(box(wallX + 0.03, y, z, 0.014, 0.16 - i * 0.022, 0.02, 0.005), tipped(cylinder(wallX + 0.03, y + 0.18 - i * 0.022, z, 0.048, 0.014), [wallX + 0.03, y + 0.18 - i * 0.022, z], [0, 0, 1], Math.PI / 2)), box(wallX + 0.03, y + 0.215 - i * 0.022, z, 0.03, 0.04, 0.017)), { mat: metal, tone: 1.3 });
  hang(0.36, 1.4, (z, y) => box(wallX + 0.03, y, z, 0.016, 0.17, 0.022, 0.006), { mat: orange, tone: 1 });
  hang(0.36, 1.6, (z, y) => box(wallX + 0.035, y, z, 0.03, 0.042, 0.11, 0.01), { mat: iron, tone: 1.5 });
  hang(0.72, 1.44, (z, y) => tipped(box(wallX + 0.03, y, z, 0.01, 0.2, 0.065, 0.004), [wallX, y, z], [1, 0, 0], 0.14), (_x, y) => (y < 1.31 ? red : { mat: metal, tone: 1.35 }));
  hang(1.05, 1.44, (z, y) => together(cylinder(wallX + 0.035, y - 0.1, z, 0.03, 0.07, 0.01), cylinder(wallX + 0.035, y + 0.07, z, 0.012, 0.11)), (_x, y) => (y < 1.42 ? { mat: brass, tone: 1.2 } : { mat: metal, tone: 1.3 }));

  // ── the dog, the engineer, boxes and lamps ──
  const G: Vec3 = [-1.18, 0, 1.28];
  const dog = scene.part({ pivot: [G[0], 0.2, G[2]] });
  scene.put(
    new Thing()
      .add(box(0, 0.23, 0, 0.095, 0.075, 0.17, 0.035), { mat: teal, tone: 1.05 })
      .add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => pole([x * 0.075, 0.2, z * 0.12], [x * 0.08, 0.02, z * 0.125], 0.022)))), iron)
      .add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => sphere(x * 0.08, 0.03, z * 0.13, 0.034)))), orange)
      .add(box(0, 0.36, 0.19, 0.075, 0.062, 0.08, 0.025), { mat: cream, tone: 1.05 })
      .add(box(0, 0.335, 0.285, 0.036, 0.028, 0.03, 0.012), black)
      .add(together(sphere(-0.035, 0.385, 0.27, 0.017), sphere(0.035, 0.385, 0.27, 0.017)), eyes, { shadow: false })
      .add(together(box(-0.075, 0.44, 0.17, 0.014, 0.045, 0.03, 0.008), box(0.075, 0.44, 0.17, 0.014, 0.045, 0.03, 0.008)), orange)
      .add(capsule([0, 0.28, -0.17], [0, 0.42, -0.25], 0.012), metal)
      .add(sphere(0, 0.43, -0.255, 0.024), kit.mat("lit2")),
    G,
    { yaw: 0.75, size: 1.12, part: dog, looks: 1.0 }
  );
  scene.put(person(kit, { coat: "roof", legs: "pine", hat: "cap", hatMat: "brass", wave: true }), [0.12, 0, 1.32], { yaw: 0.5, size: 1.2, looks: 0.9 });
  scene.put(kit.crate(0.36), [2.2, 0, -0.42], { yaw: 0.12 });
  scene.put(kit.crate(0.28), [2.2, 0.36, -0.42], { yaw: -0.2 });
  scene.put(kit.crate(0.3), [2.24, 0, -0.02], { yaw: -0.1 });
  scene.put(kit.barrel(0.42), [-2.18, 0, 1.68]);
  scene.put(kit.cat("ginger", {}), [2.2, 0.64, -0.42], { yaw: 0.3, size: 0.95, looks: 0.8 });
  for (const [x, z] of [[-1.45, 0.5], [1.42, 1.2]]) {
    scene.add(pole([x, 1.98, z], [x, 2.5, z], 0.012), black);
    scene.add(cone(x, 1.94, z, 0.24, 0.05, 0.07), { mat: orange, tone: 1 }, { shadow: false });
    scene.add(ellipsoid(x, 1.87, z, 0.1, 0.05, 0.1), lit, { shadow: false });
    scene.lamp([x, 1.72, z], { reach: 2.1, power: 1.15, halo: 0.4 });
  }
  scene.add(together(pole([-1.45, 2.5, 0.5], [-W + 0.05, 2.28, 0.5], 0.02), pole([1.42, 2.5, 1.2], [1.42, 2.28, -D + 0.05], 0.02)), black);
  scene.lamp([B[0], 1.5, B[2] + 0.9], { reach: 1.2, power: 0.4, group: 1 });

  // ── a robot on one wheel: it rolls to the pointer, and its head looks round ──
  const U: Vec3 = [-0.08, 0, 1.72];
  const K = 1.32;
  const [front, side]: Vec3[] = [[Math.sin(0.9), 0, Math.cos(0.9)], [Math.cos(0.9), 0, -Math.sin(0.9)]];
  const { who: rolls } = comes(
    scene,
    new Thing()
      .add(together(...[-1, 1].map((s) => capsule([s * 0.05, 0.12, 0], [s * 0.05, 0.27, 0], 0.0175)), capsule([-0.05, 0.27, 0], [0.05, 0.27, 0], 0.02)), metal)
      .add(melted(0.02, box(0, 0.37, 0, 0.1, 0.09, 0.075, 0.04)), (_x, y) => (Math.abs(y - 0.37) < 0.017 ? white : { mat: red, tone: 1.05 }))
      .add(together(...[-1, 1].map((s) => sphere(s * 0.11, 0.42, 0, 0.032))), orange)
      .add(together(capsule([-0.12, 0.42, 0], [-0.21, 0.36, 0.05], 0.0175), capsule([0.12, 0.42, 0], [0.2, 0.53, 0.05], 0.0175), pole([0, 0.45, 0], [0, 0.54, 0], 0.02)), iron)
      // A spanner in its hand.
      .add(together(capsule([0.17, 0.5, 0.05], [0.26, 0.63, 0.05], 0.018), without(tipped(cylinder(0.275, 0.655, 0.05, 0.042, 0.016), [0.275, 0.655, 0.05], [1, 0, 0], Math.PI / 2), box(0.3, 0.69, 0.05, 0.02, 0.03, 0.03))), { mat: metal, tone: 1.3 }),
    U,
    { yaw: 0.9, size: K, rocks: 0.045, beats: 9, from: [-1.7, 0, 1.68], to: [2.2, 0, 1.73], speed: 1.9, strolls: 12 }
  );
  const axle = scene.part({ pivot: [U[0], 0.12 * K, U[2]], axis: side, with: { who: rolls, rolls: 1 / (0.12 * K) } });
  scene.put(wheel(kit, 0.12, 0.034, black, orange), U, { yaw: 0.9, size: K, part: axle });
  const nape: Vec3 = [U[0], 0.53 * K, U[2]];
  const looks = scene.part({ pivot: nape, axis: front, swing: 0.045, beats: 9, move: side.map((v) => -v * 0.53 * K * 0.045) as Vec3, watch: { front, most: 1.2 }, with: { who: rolls } });
  scene.put(
    new Thing()
      .add(melted(0.02, box(0, 0.075, 0, 0.1, 0.066, 0.075, 0.035)), { mat: cream, tone: 1.05 })
      .add(ellipsoid(0, 0.078, 0.07, 0.055, 0.046, 0.02), black)
      .add(sphere(0, 0.078, 0.078, 0.028), eyes, { shadow: false })
      .add(together(sphere(-0.105, 0.075, 0, 0.026), sphere(0.105, 0.075, 0, 0.026)), orange)
      .add(pole([0, 0.13, 0], [0.02, 0.21, 0], 0.0125), metal)
      .add(sphere(0.02, 0.225, 0, 0.024), kit.mat("lit2")),
    nape,
    { yaw: 0.9, size: K, part: looks }
  );

  const weld = scene.burst({ at: [A[0] + tip[0], tip[1], A[2] + tip[2]], count: 130, mat: [kit.mat("ember", { group: undefined }), white], r: 0.028, speed: 1.35, gravity: 2.7, seconds: 0.85, spread: 1.1, wide: 0.02, light: [1, 1, 0, 0] });
  const beep = scene.burst({ at: [G[0] + 0.15, 0.62, G[2] + 0.15], count: 12, mat: [heart, spark], r: 0.036, speed: 0.55, gravity: -0.05, seconds: 1.3, spread: 0.7, light: [1, 1, 0, 0] });
  // The coil throws sparks at a pointer that comes too near.
  scene.part({ pivot: [C[0], 1.36, C[2]], near: { reach: 0.42, throws: { bursts: [zap], by: [0, 0, 0] } } });
  scene.spot("Wake the big robot", [B[0], 1.35, B[2] + 0.2], 0.62, act.swing(head, 2.4, { turn: 0.26 }), act.swing(arm, 2.4, { turn: 0.55, after: 0.2 }), act.hop(head, 0.5, 0.12, { after: 0.1 }));
  scene.spot("Weld a robot", [A[0] - 0.1, 0.85, A[2] + 0.3], 0.5, act.swing(welder, 3, { turn: 0.32 }), act.burst(weld, 0.1), act.burst(weld, 0.6), act.burst(weld, 1.1), act.burst(weld, 1.6));
  scene.spot("Charge the coil", [C[0], 1.1, C[2]], 0.45, act.burst(zap), act.burst(zap, 0.5), act.burst(zap, 1.0), act.burst(glow, 0.1), act.burst(glow, 1.05));
  scene.spot("Call the robot dog", [G[0], 0.28, G[2]], 0.34, act.go(dog, 4, { move: [0.95, 0, 0.32], turn: 0.5 }), act.hop(dog, 0.4, 0.16), act.hop(dog, 0.4, 0.16, { after: 0.5 }), act.hop(dog, 0.4, 0.16, { after: 1.0 }), act.burst(beep, 0.2));
  scene.spot("Make the one-wheeled robot spin", { who: rolls, at: [U[0], 0.42 * K, U[2]] }, 0.34, act.spin({ who: rolls, through: U, along: [0, 1, 0] }, 1.8, 3));
  scene.spot("Speed up the turntable", [T[0], 0.3, T[2]], 0.58, act.spin(table, 3.4, 2));
  scene.spot("Spin the gears", [-1.4, 1.62, -D + 0.2], 0.5, ...cogs.map((c, i) => act.spin(c, 3.2, i ? -4 : 2)));
  scene.spot("Switch the workshop lights", [1.42, 1.9, 1.2], 0.32, act.lamps(0));
  return scene;
}
