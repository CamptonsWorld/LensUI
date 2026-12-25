import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { cloud, lathe, leaning, ship } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, ring, shape, sphere, step, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";

export function shipInBottle(): Scene {
  const scene = new Scene("ship-in-bottle", "Ship in a bottle", { rock: "#5E6E86", grass: "#5FA08A", wall: "#F6E6C4", roof: "#B4503C", wood: "#9A5C36", water: "#1E78B4", light: "#FFCB6E", pine: "#1F4E5E", cloth: "#CF3F44", bloom: "#F0A08C", metal: "#8FA6C0", snow: "#EAF7FF" });
  scene.about = "A small sea on somebody's desk. The ship sails to your pointer, and a crab lives in the thimble.";
  scene.words = "sailing ocean chart map waves weather telescope";
  scene.view = { yaw: 0.2, pitch: 0.24, distance: 17.6, target: [0.08, 1.0, 0] };
  scene.light = "dusk";
  scene.sky = skyLike("glass-ice-flutes", { stops: ["#0A1430", "#17305E", "#2C5C8C", "#7FA8B8", "#F2D8A8"] });
  const kit = new Kit(scene, 1851);
  const [wood, dark, cream, water, foam, brass, iron, white, red, rock, paper] = [kit.mat("wood"), kit.mat("dark"), kit.mat("wall"), kit.mat("water"), kit.mat("white"), kit.mat("brass"), kit.mat("iron"), kit.mat("snow", { gain: 1 }), kit.mat("cloth"), kit.mat("rock"), kit.mat("trim")];

  // ── the desk ──
  const plank = (x: number, z: number) => (fract((z + 4) / 0.34) < 0.05 ? 0.62 : 0.9 + 0.1 * noise(x * 1.2, 1, z * 9) + 0.06 * noise(x * 5, 2, z * 22));
  scene.add(box(0, -0.12, 0.13, 2.5, 0.12, 1.55, 0.03), (x, _y, z, _nx, ny) => ({ mat: wood, tone: ny > 0.5 ? plank(x, z) : 0.8 + 0.12 * noise(x * 2, 1, z * 12) }));
  scene.add(box(0, -0.42, 0.13, 2.38, 0.2, 1.43, 0.02), (x, y, _z, _nx, _ny, nz) => {
    const u = Math.abs(fract((x + 2.38) / 1.587) - 0.5);
    return nz > 0.5 && (u > 0.47 || Math.abs(y + 0.42) > 0.165) ? { mat: dark, tone: 0.7 } : { mat: wood, tone: 0.72 + 0.08 * noise(x * 2, y * 9, 1) };
  });
  for (const i of [-1, 0, 1]) scene.add(melted(0.02, sphere(i * 1.587, -0.42, 1.6, 0.045), cylinder(i * 1.587, -0.42, 1.57, 0.03, 0.03)), brass);

  // ── the bottle lies on two feet. It shows where the light catches it: along its edge, and in long strokes ──
  const Y = 1.2;
  const LONG: [number, number][] = [[-2.02, 0.9], [-1.94, 1.0], [0.62, 1.0], [0.92, 0.88], [1.16, 0.6], [1.34, 0.34], [1.48, 0.25], [2.02, 0.23]];
  const wide = (x: number) => {
    const i = Math.max(1, LONG.findIndex(([at]) => at >= x) === -1 ? LONG.length - 1 : LONG.findIndex(([at]) => at >= x));
    const [a, b] = [LONG[i - 1], LONG[i]];
    return mix(a[1], b[1], step(0, 1, clamp((x - a[0]) / (b[0] - a[0]), 0, 1)));
  };
  const glass = kit.mat("glass", { surface: "snow", gain: 1.1, glow: 0.35, soft: true });
  const eye = unit([Math.sin(0.2) * Math.cos(0.24), Math.sin(0.24), Math.cos(0.2) * Math.cos(0.24)]);
  // Its outline as the eye sees it: at right angles to the line of sight.
  const rise = Math.atan2(eye[1], eye[2]);
  const across: Vec3 = [0, Math.cos(rise), -Math.sin(rise)];
  for (let x = -2.02; x <= 2.02; x += 0.024)
    for (const s of [-1, 1]) {
      const r = wide(x);
      scene.disc({ at: [x, Y + s * across[1] * r, s * across[2] * r], faces: eye, r: 0.022, mat: glass, tone: s > 0 ? 1.05 : 0.8, light: [1, 0.8, 0, 0] });
    }
  for (let a = 0; a < 6.283; a += 0.024) {
    // The round of its bottom and of its lip.
    scene.disc({ at: [-2.02, Y + 0.9 * Math.sin(a), 0.9 * Math.cos(a)], faces: eye, r: 0.02, mat: glass, tone: 0.85, light: [1, 0.8, 0, 0] });
    if (Math.floor(a / 0.024) % 3 === 0) for (const x of [1.9, 2.02]) scene.disc({ at: [x, Y + 0.27 * Math.sin(a), 0.27 * Math.cos(a)], faces: eye, r: 0.026, mat: glass, tone: 1, light: [1, 0.8, 0, 0] });
  }
  const stroke = (from: number, to: number, up: number, thick: number) => {
    for (let x = from; x < to; x += 0.03) for (let k = 0; k < thick; k++) {
      const a = up - k * 0.028;
      const r = wide(x) * 0.995;
      scene.disc({ at: [x, Y + Math.sin(a) * r, Math.cos(a) * r], faces: [0, Math.sin(a), Math.cos(a)], r: 0.021, mat: glass, tone: 1.1, light: [1, 1, 0, 0] });
    }
  };
  stroke(-1.72, -0.9, 1.16, 4);
  stroke(-0.8, -0.62, 1.16, 4);
  stroke(-1.72, -1.3, 1.0, 2);
  stroke(1.5, 1.8, 1.0, 2);
  stroke(0.28, 0.55, 1.12, 2);
  for (const x of [-1.35, 0.5]) scene.add(shape((px, y, z) => Math.max(Math.abs(px - x) - 0.07, Math.abs(z) - 0.72 + 0.25 * (0.42 - y), -y, y - 0.5, 1.02 - flat(y - Y, z)) * 0.8, [x, 0.25, 0], 0.85), (_px, y) => ({ mat: dark, tone: y > 0.44 ? 1.3 : 1.05 }));
  const cork = scene.part({ pivot: [2.1, Y, 0], axis: [0, 0, 1], near: { reach: 0.36, move: [0.07, 0, 0] } });
  scene.add(shape((x, y, z) => Math.max(flat(y - Y, z) - (0.17 + 0.05 * clamp((x - 1.86) / 0.4, 0, 1)), Math.abs(x - 2.06) - 0.18) * 0.9, [2.06, Y, 0], 0.3), (x, y, z) => ({ mat: kit.mat("cork", { surface: "wood", gain: 1.4, grain: 0.18 }), tone: 0.95 + 0.2 * noise(x * 14, y * 14, z * 14) }), { part: cork });

  // ── the sea inside, with waves of its own ──
  const LEVEL = 0.92;
  const wave = (x: number, z: number) => LEVEL + 0.055 * Math.sin(x * 4.2 + z * 1.5) + 0.035 * Math.sin(x * 2.3 - z * 3.4 + 1) + 0.03 * noise(x * 4, 2, z * 4);
  const within = (x: number, y: number, z: number) => Math.max(flat(y - Y, z) - wide(x) + 0.035, -1.98 - x, x - 1.36);
  scene.add(shape((x, y, z) => Math.max(within(x, y, z), (y - wave(x, z)) * 0.8) * 0.85, [-0.35, 0.6, 0], 2.1), (x, y, z, _nx, ny) => {
    if (ny > 0.45 && y > wave(x, z) - 0.05) {
      const h = wave(x, z) - LEVEL + 0.05 * noise(x * 8, 7, z * 8);
      return h > 0.075 ? { mat: foam, tone: 0.95 } : { mat: water, tone: 1.12 + 1.6 * h };
    }
    return { mat: water, tone: 0.62 + 0.5 * clamp((y - 0.2) / 0.75, 0, 1) + 0.08 * noise(x * 3, y * 8, z * 3) + (Math.abs(noise(x * 2.4, y * 5, 3)) < 0.03 ? 0.25 : 0) };
  }, { moves: DISC.glint, shadow: false });

  const SIZE = 0.41;
  const COURSE = -1.28;
  const S: Vec3 = [-0.42, LEVEL + 0.02, 0.05];
  const sailor = scene.follower({ home: S, front: [Math.sin(COURSE), 0, Math.cos(COURSE)], from: [-0.74, S[1], 0.3], to: [0.02, S[1], 0.4], speed: 0.6, strolls: 9 });
  const sails = scene.part({ with: { who: sailor }, pivot: [S[0], LEVEL, S[2]], axis: [Math.cos(COURSE), 0, -Math.sin(COURSE)], swing: 0.05, move: [0, 0.03, 0], beats: 4 });
  const { hull, rig } = ship(kit, { hull: "wood", stripe: "cloth", sail: kit.mat("sail", { surface: "wall", gain: 1.1, glow: 0.46 }), masts: [[-0.95, 2.15, 0.78], [-0.05, 2.62, 1], [0.85, 2.3, 0.85]], guns: [-0.45, 0, 0.45], thick: 1.8, brace: 0.62 });
  scene.put(hull, S, { yaw: COURSE, size: SIZE, part: sails });
  scene.put(rig, S, { yaw: COURSE, size: SIZE, part: sails });
  for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) for (const f of [-1, 1]) scene.disc({ at: [S[0] + 0.03 + i * 0.03, S[1] + 2.66 * SIZE - j * 0.03 - 0.02 * Math.sin(i), S[2] + 0.02 * Math.sin(i * 0.9)], faces: [0.2, 0.1, f], r: 0.022, mat: j === 1 || j === 2 ? white : red, part: sails, tone: 1.1 });

  // ── a lighthouse on a rock, a whale, a gull ──
  const T: Vec3 = [0.86, LEVEL - 0.06, -0.12];
  scene.put(new Thing().add(uneven(ellipsoid(0, 0, 0, 0.3, 0.2, 0.26), 0.07, 8, 4), (x, y, z) => ({ mat: rock, tone: 0.95 + 0.16 * noise(x * 9, y * 9, z * 9) })).add(lathe([0, 0.14, 0], [[0, 0.115], [0.46, 0.075]]), (_x, y) => ({ mat: fract((y - 0.14) / 0.19) < 0.5 ? white : red, tone: 1 })).add(together(cylinder(0, 0.61, 0, 0.115, 0.016), cylinder(0, 0.78, 0, 0.09, 0.016)), iron).add(cylinder(0, 0.69, 0, 0.065, 0.075), kit.mat("lit"), { shadow: false }).add(lathe([0, 0.79, 0], [[0, 0.1], [0.1, 0.01]]), red).lamp([0, 0.69, 0.05], { reach: 1.3, power: 1.3, halo: 0.6 }), T);
  kit.surf([T[0], T[2]], 0.3, LEVEL, 40);
  const W: Vec3 = [-1.44, LEVEL - 0.27, -0.12];
  const whale = scene.part({ pivot: W, axis: [0, 0, 1], shown: [0, 0.3, 0], near: { reach: 0.56, at: [W[0], LEVEL + 0.12, W[2]], move: [0, 0.2, 0], stays: 1 } });
  const back = kit.mat("whale", { surface: "metal", gain: 1.05, grain: 0.06 });
  scene.add(melted(0.06, ellipsoid(W[0], W[1], W[2], 0.27, 0.14, 0.15), capsule([W[0] + 0.2, W[1] + 0.02, W[2]], [W[0] + 0.4, W[1] + 0.14, W[2]], 0.04), ellipsoid(W[0] + 0.44, W[1] + 0.2, W[2] - 0.08, 0.05, 0.03, 0.09), ellipsoid(W[0] + 0.44, W[1] + 0.2, W[2] + 0.08, 0.05, 0.03, 0.09)), (x, y) => ({ mat: y < W[1] - 0.05 ? white : back, tone: y < W[1] - 0.05 && fract(x / 0.05) < 0.4 ? 0.75 : 1 }), { part: whale });
  scene.add(sphere(W[0] - 0.16, W[1] + 0.01, W[2] + 0.125, 0.016), kit.mat("black"), { part: whale });
  const G: Vec3 = [-0.95, 1.9, 0.1];
  const gull = scene.part({ with: { who: sailor }, pivot: [S[0], 1.7, 0], axis: [0, 1, 0], turns: 1, move: [0, 0.05, 0], beats: 3 });
  scene.put(kit.bird("white", "white", "brass", { flying: true }), G, { yaw: 0, size: 0.62, part: gull });
  const C: Vec3 = [0.74, 1.94, -0.1];
  const sky = scene.part({ pivot: C, axis: [0, 0, 1], move: [0.05, 0, 0], beats: 1 });
  scene.put(cloud(kit, 0.72, 5), [C[0], C[1] - 0.12, C[2]], { part: sky });

  // ── what lies on the desk: a chart, a compass, a candle, a spyglass ──
  const chart = (x: number, z: number) => {
    const [u, v] = [x + 1.32, z - 1.02];
    if (Math.abs(u) > 0.5 || Math.abs(v) > 0.3) return { mat: paper, tone: 0.82 };
    const land = noise(u * 3.4 + 4, 1, v * 4.2);
    if (Math.abs(Math.abs(u - 0.24) - Math.abs(v + 0.06)) < 0.02 && Math.abs(u - 0.24) < 0.07) return { mat: red, tone: 1 };
    if (Math.abs(v - 0.16 * Math.sin(u * 5)) < 0.014 && u < 0.18 && fract(u / 0.09) < 0.55) return { mat: red, tone: 0.9 };
    return land > 0.12 ? { mat: kit.mat("grass"), tone: 1.1 } : Math.abs(land - 0.1) < 0.025 ? { mat: dark, tone: 1 } : { mat: paper, tone: 1 };
  };
  scene.add(box(-1.32, 0.016, 1.02, 0.56, 0.012, 0.36, 0.004), (x, _y, z) => chart(x, z));
  for (const s of [-1, 1]) scene.add(capsule([-1.32 + s * 0.57, 0.035, 0.68], [-1.32 + s * 0.57, 0.035, 1.36], 0.036), { mat: paper, tone: 0.92 });
  const K: Vec3 = [-0.28, 0, 1.06];
  scene.add(cylinder(K[0], 0.05, K[2], 0.2, 0.05, 0.015), brass);
  scene.add(cylinder(K[0], 0.098, K[2], 0.165, 0.008), (x, _y, z) => {
    const [r, a] = [flat(x - K[0], z - K[2]), Math.atan2(z - K[2], x - K[0])];
    return { mat: Math.abs(Math.sin(a * 2)) < 0.24 && r > 0.115 ? dark : cream, tone: 1.05 };
  });
  // Its needle shows where the pointer is.
  const needle = scene.part({ pivot: [K[0], 0.12, K[2]], axis: [0, 1, 0], swing: 0.12, beats: 5, watch: { front: [0, 0, 1], most: Math.PI, upright: true } });
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - 0.12) - 0.012, Math.abs(x - K[0]) * 3.4 + Math.abs(z - K[2]) - 0.135) * 0.4, [K[0], 0.12, K[2]], 0.14), (_x, _y, z) => (z > K[2] ? red : white), { part: needle });
  const L: Vec3 = [2.08, 0, 0.82];
  scene.put(
    new Thing()
      .add(together(cylinder(0, 0.02, 0, 0.2, 0.02, 0.01), ring(0, 0.045, 0, 0.19, 0.018), cylinder(0, 0.06, 0, 0.09, 0.05, 0.01), tipped(ring(0.24, 0.06, 0, 0.05, 0.014), [0.24, 0.06, 0], [1, 0, 0], Math.PI / 2)), brass)
      .add(melted(0.02, cylinder(0, 0.24, 0, 0.065, 0.16, 0.012), capsule([0.05, 0.36, 0.03], [0.062, 0.24, 0.035], 0.018)), { mat: white, tone: 1 })
      .with(kit.flames(0.2, 0.045, { count: 50, sparks: 5 }), [0, 0.4, 0])
      .lamp([0, 0.52, 0], { reach: 1.5, power: 1.3, group: 1, halo: 0.5 }),
    L
  );
  const P: Vec3 = [0.72, 0.1, 1.12];
  const turnX = (s: Vec3, r: number, h: number) => tipped(cylinder(s[0], s[1], s[2], r, h, 0.01), s, [0, 0, 1], Math.PI / 2);
  scene.add(together(turnX(P, 0.1, 0.2), turnX([P[0] - 0.2, P[1], P[2]], 0.11, 0.02), turnX([P[0] + 0.18, P[1], P[2]], 0.108, 0.02)), (x) => (Math.abs(x - P[0]) > 0.15 ? brass : { mat: dark, tone: 1.2 }));
  const tubes = [0.08, 0.15].map((x) => scene.part({ pivot: P, axis: [1, 0, 0], near: { reach: 0.4, move: [x, 0, 0] } }));
  scene.add(together(turnX(P, 0.078, 0.2), turnX([P[0] + 0.19, P[1], P[2]], 0.086, 0.02)), { mat: brass, tone: 1.1 }, { part: tubes[0] });
  scene.add(together(turnX([P[0] + 0.02, P[1], P[2]], 0.056, 0.2), turnX([P[0] + 0.22, P[1], P[2]], 0.068, 0.02)), (x) => ({ mat: x > P[0] + 0.19 ? dark : brass, tone: 1 }), { part: tubes[1] });

  // ── a crab has moved into the thimble, and carries it along the edge of the desk ──
  const H: Vec3 = [0.24, 0, 1.52];
  const [hermit, steel] = [kit.mat("hermit", { surface: "cloth", gain: 0.95, glow: 0.24 }), kit.mat("thimble", { surface: "metal", gain: 1.25, glow: 0.1 })];
  const walks = scene.follower({ home: H, from: [-2.2, 0, 1.5], to: [2.2, 0, 1.56], speed: 1.0, strolls: 7 });
  const steps = { pivot: H, axis: [0, 0, 1] as Vec3, swing: 0.13, with: { who: walks, pace: 26 } };
  const [house, tenant] = [scene.part(steps), scene.part({ ...steps, near: { reach: 0.3, at: [H[0], 0.12, H[2]], move: [0, 0.012, 0.03] } })];
  const cap = new Thing().add(without(lathe([0, 0, 0], [[0, 0.128], [0.028, 0.134], [0.04, 0.12], [0.2, 0.104], [0.27, 0.07], [0.285, 0.02]]), cylinder(0, 0.02, 0, 0.1, 0.12)), (x, y, z) => (y < 0.034 ? brass : { mat: steel, tone: y > 0.08 && fract(y / 0.045) < 0.42 && fract((Math.atan2(z, x) / 6.2832) * 14 + Math.floor(y / 0.045) * 0.5) < 0.42 ? 0.66 : 1.05 }));
  scene.put(leaning(cap, [1, 0, 0], -0.95), [H[0], 0.13, H[2] - 0.02], { size: 1.1, part: house });
  scene.put(
    new Thing()
      .add(melted(0.02, ellipsoid(0, 0.075, 0.05, 0.075, 0.05, 0.075), ellipsoid(0, 0.09, 0.0, 0.06, 0.05, 0.08)), hermit)
      .add(together(...[-1, 1].flatMap((s) => [0.02, 0.075].map((z) => together(capsule([s * 0.06, 0.07, z], [s * 0.135, 0.1, z + 0.02], 0.0145), capsule([s * 0.135, 0.1, z + 0.02], [s * 0.185, 0.01, z + 0.04], 0.012))))), { mat: hermit, tone: 0.82 })
      .add(together(...[-1, 1].map((s) => melted(0.012, capsule([s * 0.05, 0.075, 0.1], [s * 0.085, 0.06, 0.165], 0.02), ellipsoid(s * 0.075, 0.07, 0.2, s < 0 ? 0.044 : 0.032, s < 0 ? 0.036 : 0.026, 0.05)))), { mat: hermit, tone: 1.12 })
      .add(together(...[-1, 1].map((s) => capsule([s * 0.024, 0.1, 0.1], [s * 0.042, 0.175, 0.125], 0.0115))), hermit)
      .add(together(...[-1, 1].map((s) => sphere(s * 0.043, 0.188, 0.128, 0.022))), kit.mat("black"), { shadow: false }),
    H,
    { size: 1.1, part: tenant }
  );

  const spray = kit.mat("splash");
  const waves = scene.burst({ who: sailor, at: [S[0], LEVEL + 0.04, S[2] + 0.22], count: 130, mat: spray, r: 0.028, speed: 0.85, gravity: 2.2, seconds: 1.0, spread: 1.2, wide: 0.42, light: [1, 0.9, 0, 0] });
  const pop = scene.burst({ at: [2.12, Y, 0], count: 90, mat: [kit.mat("foam"), spray], r: 0.034, speed: 1.5, gravity: 1.4, seconds: 1.4, spread: 0.4, wide: 0.05, way: [1, 0.55, 0.1], light: [1, 0.9, 0, 0] });
  const spout = scene.burst({ at: [W[0] - 0.04, LEVEL + 0.26, W[2]], count: 170, mat: spray, r: 0.032, speed: 1.35, gravity: 2.3, seconds: 1.15, spread: 0.32, wide: 0.02, light: [1, 0.9, 0, 0] });
  const rain = scene.burst({ at: [C[0] - 0.12, C[1] - 0.14, C[2]], count: 260, mat: spray, r: 0.022, speed: 0.7, gravity: 1.5, seconds: 0.95, spread: 0.1, wide: 0.42, way: [0, -1, 0], light: [1, 0.8, 0, 0] });
  const flash = kit.mat("flash", { surface: "light", gain: 1.2, glow: 1, soft: true });
  // Lightning in two strokes, the second from where the first one ends.
  const strokes: [Vec3, Vec3][] = [[[C[0] - 0.24, C[1] - 0.12, 0.22], [-0.5, -1, 0]], [[C[0] - 0.42, C[1] - 0.42, 0.22], [0.42, -1, 0]]];
  const bolts = strokes.map(([at, way]) => scene.burst({ at, count: 130, mat: flash, r: 0.036, speed: 1.05, gravity: 0, seconds: 0.55, spread: 0.05, wide: 0.012, way, light: [1, 1, 0, 0] }));

  scene.spot("Rock the ship", { who: sailor, at: [S[0], S[1] + 0.5, S[2] + 0.1] }, 0.5, act.swing(sails, 4.4, { turn: 0.36 }), act.burst(waves), act.burst(waves, 0.7), act.burst(waves, 1.4));
  scene.spot("Pop the cork", [2.08, Y, 0], 0.3, act.burst(pop), act.go(cork, 3.2, { move: [0.42, -0.98, 0.5] }), act.bow(cork, 3.2 * 0.38, [0.3, 1.15, 0]), act.spin(cork, 3.2 * 0.38, -2), act.bow(cork, 3.2 * 0.38, [0.5, 0.7, 0], 3.2 * 0.62));
  scene.spot("Make the whale blow", [W[0], LEVEL + 0.1, W[2]], 0.34, act.go(whale, 4.6, { move: [0, 0.38, 0] }), act.burst(spout, 1.5), act.burst(spout, 2.1), act.swing(whale, 2.4, { turn: 0.12, after: 1.4 }));
  scene.spot("Start a storm", C, 0.32, act.burst(rain), act.burst(rain, 0.6), act.burst(rain, 1.2), act.burst(rain, 1.8), ...[0.5, 1.5].flatMap((t) => [act.burst(bolts[0], t), act.burst(bolts[1], t + 0.12)]), act.swing(sky, 2.4, { move: [0.08, 0, 0] }), act.swing(sails, 3.4, { turn: 0.22, after: 0.4 }));
  scene.spot("Switch the lighthouse lamp", [T[0], T[1] + 0.6, T[2]], 0.26, act.lamps(0));
  scene.spot("Light or put out the candle", [L[0], 0.42, L[2]], 0.28, act.lamps(1));
  scene.spot("Spin the compass", [K[0], 0.12, K[2]], 0.24, act.spin(needle, 3.4, 4));
  scene.spot("Knock on the crab's thimble", { who: walks, at: [H[0], 0.14, H[2]] }, 0.26, act.go(tenant, 2.6, { move: [0, 0.03, -0.17] }), act.go(house, 2.6, { turn: 0.0, move: [0, -0.055, 0.03] }), act.swing(house, 0.7, { turn: 0.16, after: 0.9 }));
  scene.spot("Open or close the spyglass", P, 0.28, act.flip(tubes[0], 1, { move: [0.24, 0, 0] }), act.flip(tubes[1], 1.3, { move: [0.44, 0, 0] }));
  return scene;
}
