import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, gnome, lathe, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";
import { COLOURS, longShelf } from "../shelf";

export function pottedJungle(): Scene {
  const scene = new Scene("potted-jungle", "Potted jungle", { ...COLOURS, grass: "#93CC4C", pine: "#2F9A62", bloom: "#F47CB4", rock: "#A98CE0", water: "#4C9BDC" });
  scene.about = "House plants, and all that lives in them: a dinosaur in a jar, a hungry flytrap and a sloth who never lets go.";
  scene.words = "plants pots shelf garden indoor cactus venus flytrap terrarium jar dinosaur volcano sunflower fern nest robin birds chameleon sloth watering can mushrooms cat toy plane green";
  const kit = new Kit(scene, 2609);
  const { rnd } = kit;
  const line = longShelf(scene, kit);
  const { pale, red, gold, black, board, tin, pink } = line;
  const [leaf, deep, blossom, violet, blue, clay, soil, lit, glass, brown, plain] = [
    kit.mat("green leaf", { surface: "grass", gain: 0.98, glow: 0.36, grain: 0.12 }),
    kit.mat("deep leaf", { surface: "pine", gain: 1.16, glow: 0.36, grain: 0.12 }),
    kit.mat("blossom", { surface: "bloom", gain: 1, glow: 0.44, grain: 0.05 }),
    kit.mat("violet", { surface: "rock", gain: 1, glow: 0.38, grain: 0.05 }),
    kit.mat("blue", { surface: "water", gain: 0.96, glow: 0.38, grain: 0.04 }),
    kit.mat("clay", { surface: "roof", gain: 0.94, glow: 0.34, grain: 0.08 }),
    kit.mat("earth", { surface: "wood", gain: 0.6, glow: 0.24, grain: 0.3 }),
    kit.mat("lit2"),
    kit.mat("glass", { surface: "water", gain: 1.6, glow: 0.5, grain: 0.02, soft: true }),
    kit.mat("coat", { surface: "wood", gain: 1.3, glow: 0.5, grain: 0.08 }),
    kit.mat("iron"),
  ];

  // ── pots, and leaves that bend under their own weight ──
  const pot = (r: number, h: number, paint: (a: number, v: number) => Paint): Thing =>
    new Thing()
      .add(lathe([0, 0, 0], [[0, r * 0.7], [h * 0.8, r * 0.95], [h * 0.801, r * 1.06], [h, r * 1.08]]), (x, y, z, _nx, up) => (up > 0.7 && y > h - 0.04 && flat(x, z) < r * 0.96 ? soil : paint(Math.atan2(x, z), y / h)))
      .add(shape((x, y, z) => Math.max(flat(x, z) - r * 0.95, Math.abs(y - h) - 0.012), [0, h, 0], r), { mat: soil, tone: 1 });
  /** A face on a pot, asleep or awake. */
  const face = (t: Thing, r: number, y: number, asleep = false): void => {
    const on = (x: number, up: number): Vec3 => [x, y + up, Math.sqrt(Math.max(0, r * r - x * x)) + 0.02];
    for (const s of [-1, 1]) {
      if (asleep) for (let k = -2; k <= 2; k++) t.disc({ at: on(s * 0.1 + k * 0.0145, 0.034 + 0.0042 * k * k), faces: [0, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] });
      else for (const dy of [0, 0.014]) t.disc({ at: on(s * 0.085, 0.014 + dy), faces: [0, 0, 1], r: 0.0165, mat: black, light: [1, 1, 0, 0] });
      t.disc({ at: on(s * 0.135, -0.02), faces: [0, 0, 1], r: 0.021, mat: pink, light: [1, 0.8, 0, 0] });
    }
    if (asleep) for (const [dx, dy] of [[-0.008, -0.034], [0.008, -0.034], [0, -0.046]]) t.disc({ at: on(dx, dy), faces: [0, 0, 1], r: 0.0115, mat: black, light: [1, 1, 0, 0] });
    else for (let k = -3; k <= 3; k++) t.disc({ at: on(k * 0.011, -0.036 + 0.0032 * k * k), faces: [0, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] });
  };
  /** A leaf from `at` out along `yaw`: it goes up first and then hangs down. */
  const frond = (t: Thing, at: Vec3, yaw: number, o: { long: number; rise: number; droop: number; wide: number; mat: number; rib?: number; tone?: number; feather?: boolean }): void => {
    const n = Math.round(o.long / 0.0165);
    const [ax, az] = [Math.sin(yaw), Math.cos(yaw)];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const [far, up] = [o.long * (u - 0.18 * u * u), o.long * (o.rise * u - o.droop * u * u)];
      const wide = o.wide * Math.sin(Math.PI * Math.min(1, 0.08 + 0.92 * u)) ** 0.8;
      const p: Vec3 = [at[0] + ax * far, at[1] + up, at[2] + az * far];
      const over = Math.max(1, Math.round((wide * 2) / 0.021));
      if (o.feather && i % 3 === 1) continue;
      for (let k = 0; k <= over; k++) {
        const v = over < 2 ? 0 : (k / over) * 2 - 1;
        t.disc({ at: [p[0] + az * v * wide, p[1] - 0.25 * Math.abs(v) * wide, p[2] - ax * v * wide], faces: unit([ax * 0.3, 0.7, 0.65 + az * 0.2]), r: 0.0155, mat: Math.abs(v) < 0.15 && o.rib !== undefined ? o.rib : o.mat, tone: (o.tone ?? 1) * (0.8 + 0.34 * u + 0.08 * v), moves: DISC.sway, start: clamp(0.5 * u, 0, 1) });
      }
    }
  };

  // ── a jar with a small world in it: a volcano, a palm and a dinosaur ──
  const J: Vec3 = [-2.98, 0, -0.52];
  const JR = 0.54;
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(flat(x, z) - JR + 0.05, y - 0.17 - 0.05 * noise(x * 5, 1, z * 5) - 0.05 * clamp(-z * 3, 0, 1), 0.012 - y) * 0.8, [0, 0.1, 0], JR + 0.05), (_x, y, _z, _nx, up): Paint => (up > 0.4 && y > 0.1 ? { mat: leaf, tone: 0.9 } : { mat: soil, tone: fract(y / 0.05) < 0.5 ? 1 : 1.5 }))
    .add(shape((x, y, z) => { const [X, Z] = [x - 0.17, z + 0.16]; const r = flat(X, Z); return Math.max(r - 0.25 + (y - 0.18) * 0.62 - 0.02 * Math.sin(Math.atan2(X, Z) * 7), y - 0.52, 0.1 - y, r < 0.075 ? y - 0.46 : -1) * 0.75; }, [0.17, 0.3, -0.16], 0.36), (x, y, z): Paint => (y > 0.43 && noise(x * 16, y * 6, z * 16) > -0.2 ? { mat: red, tone: 1.2 } : { mat: violet, tone: 0.72 + 0.1 * noise(x * 9, y * 9, z * 9) }))
    .with(kit.palm(0.44, { lean: 0.12, fronds: 6 }), [-0.33, 0.18, -0.12], 0.4, 0.8), J);
  const D: Vec3 = [J[0] - 0.06, 0.2, J[2] + 0.25];
  // The dinosaur walks to the left; its neck is what moves.
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0.03, 0.13, 0, 0.125, 0.082, 0.075), pole([0.12, 0.14, 0], [0.31, 0.08, -0.03], 0.05, 0.012), ...[-1, 1].flatMap((s) => [-0.045, 0.095].map((x) => pole([x, 0.1, s * 0.04], [x, 0.0, s * 0.045], 0.033, 0.029)))), (x, y, z): Paint => ({ mat: blossom, tone: noise(x * 22, y * 22, z * 22) > 0.4 ? 0.74 : 0.98 })), D);
  const neck = scene.part({ pivot: [D[0] - 0.07, D[1] + 0.15, D[2]], axis: [0, 0, 1], swing: 0.06, beats: 3 });
  scene.put(new Thing()
    .add(melted(0.02, pole([-0.06, 0.15, 0], [-0.14, 0.27, 0], 0.046, 0.034), pole([-0.14, 0.27, 0], [-0.17, 0.4, 0], 0.034, 0.028), ellipsoid(-0.2, 0.43, 0, 0.058, 0.036, 0.036)), { mat: blossom, tone: 1.02 })
    .disc({ at: [-0.205, 0.442, 0.038], faces: [0, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] }), D, { part: neck });
  const lava = scene.burst({ at: [J[0] + 0.17, 0.52, J[2] - 0.12], count: 110, mat: [red, gold, red], r: 0.023, speed: 0.68, gravity: 1.15, seconds: 1.7, spread: 0.5, wide: 0.03 });
  // The glass: its outline, two bright lines, and a cork.
  const pane = (at: Vec3, r = 0.0135, tone = 0.95) => scene.disc({ at, faces: [0, 0.1, 1], r, mat: glass, tone, light: [0.9, 0.7, 0, 0] });
  const outline = (y: number) => JR * (y < 0.1 ? 0.86 + 0.14 * Math.sin((y / 0.1) * Math.PI / 2) : y > 0.86 ? 1 - 0.32 * Math.sin(((y - 0.86) / 0.2) * Math.PI / 2) ** 2 : 1);
  for (let y = 0.02; y < 1.06; y += 0.0155) for (const s of [-1, 1]) pane([J[0] + s * outline(y), y, J[2] + 0.02], 0.0135, s < 0 ? 1.1 : 0.7);
  for (let y = 0.3; y < 0.88; y += 0.0155) { if (y < 0.72 || y > 0.77) pane([J[0] - 0.37, y, J[2] + 0.42], 0.0145, 1.3); if (y > 0.42 && y < 0.6) pane([J[0] - 0.32, y, J[2] + 0.44], 0.0125, 1.2); }
  for (let k = 0; k < 74; k++) { const a = (k / 74) * Math.PI * 2; pane([J[0] + JR * 0.68 * Math.cos(a), 1.06, J[2] + JR * 0.68 * Math.sin(a)], 0.0125, 1.1); if (Math.sin(a) > 0) pane([J[0] + JR * 0.87 * Math.cos(a), 0.02, J[2] + JR * 0.87 * Math.sin(a)], 0.0125, 0.7); }
  scene.put(new Thing().add(cylinder(0, 1.12, 0, JR * 0.62, 0.075, 0.02), (x, y, z): Paint => ({ mat: brown, tone: noise(x * 24, y * 24, z * 24) > 0.42 ? 0.6 : 1 })), J);
  // A snail lives on the cork.
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.022, 0.02, 0.034, 0.022, 0.1), ellipsoid(0, 0.05, 0.11, 0.028, 0.034, 0.03)), { mat: leaf, tone: 1.15 })
    .add(tipped(cylinder(0, 0.088, -0.02, 0.075, 0.034, 0.03), [0, 0.088, -0.02], [0, 0, 1], Math.PI / 2), (_x, y, z): Paint => { const [r, a] = [flat(y - 0.088, z + 0.02), Math.atan2(y - 0.088, z + 0.02)]; return { mat: clay, tone: fract(r / 0.032 - a / 6.283) < 0.35 ? 0.66 : 1.05 }; })
    .add(together(...[-1, 1].map((s) => pole([s * 0.014, 0.07, 0.12], [s * 0.026, 0.125, 0.135], 0.007, 0.012))), { mat: leaf, tone: 1 }), [J[0] + 0.02, 1.195, J[2] + 0.08], { yaw: 1.35, size: 1.15 });

  // ── a cactus with flowers, in a pot that sleeps ──
  const C: Vec3 = [-1.94, 0, -0.5];
  const cp = pot(0.29, 0.36, (_a, v): Paint => (Math.abs(v - 0.9) < 0.12 ? { mat: pale, tone: 1 } : { mat: clay, tone: 1 }));
  face(cp, 0.265, 0.16, true);
  scene.put(cp, C);
  const ribs = (x: number, z: number): number => (fract((Math.atan2(x, z) / Math.PI) * 5) < 0.3 ? 0.74 : 1.02);
  const cactus = new Thing()
    .add(melted(0.03, capsule([0, 0.3, 0], [0, 0.98, 0], 0.175), capsule([0.14, 0.62, 0.02], [0.33, 0.64, 0.02], 0.072), capsule([0.34, 0.64, 0.02], [0.35, 0.88, 0.02], 0.076), capsule([-0.12, 0.5, 0.02], [-0.3, 0.52, 0.02], 0.066), capsule([-0.31, 0.52, 0.02], [-0.32, 0.7, 0.02], 0.07)), (x, _y, z): Paint => ({ mat: deep, tone: Math.abs(x) < 0.2 ? ribs(x, z) : 1.06 }));
  for (let i = 0; i < 70; i++) { const [a, y] = [kit.between(-1.5, 1.5), kit.between(0.4, 1.1)]; const r = 0.183 * (y > 0.98 ? Math.sqrt(Math.max(0, 1 - ((y - 0.98) / 0.175) ** 2)) : 1); cactus.disc({ at: [Math.sin(a) * r, y, Math.cos(a) * r], faces: [Math.sin(a), 0.1, Math.cos(a)], r: 0.0085, mat: pale, light: [1, 0.8, 0, 0] }); }
  scene.put(cactus, C);
  const blooms = scene.part({ pivot: C, shown: [0, 0.03, 0.13] });
  for (const [x, y, z, r, mat] of [[0.02, 1.08, 0.03, 0.082, blossom], [-0.09, 0.86, 0.06, 0.066, gold], [0.08, 0.72, 0.06, 0.07, blossom], [0.35, 0.9, 0.0, 0.056, blossom], [-0.32, 0.7, 0.0, 0.054, gold], [-0.06, 0.5, 0.06, 0.058, blossom]] as const) {
    const flower = new Thing().add(together(...Array.from({ length: 6 }, (_, k) => ellipsoid(Math.cos((k / 3) * Math.PI) * r * 0.62, Math.sin((k / 3) * Math.PI) * r * 0.62, 0, r * 0.44, r * 0.44, 0.018))), { mat, tone: 1.02 }).add(sphere(0, 0, 0.012, r * 0.34), { mat: mat === gold ? red : gold, tone: 1 });
    scene.put(flower, [C[0] + x, y, C[2] + z], { part: blooms });
  }

  // ── a flytrap that grows out of a teapot ──
  const V: Vec3 = [-0.98, 0, -0.46];
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.2, 0, 0.27, 0.2, 0.25), cylinder(0, 0.02, 0, 0.15, 0.02, 0.01)), (x, y, z): Paint => { const a = Math.atan2(x, z); const on = Math.abs(y - 0.2 - 0.05 * Math.sin(a * 6)) < 0.028 || (Math.abs(y - 0.21) < 0.075 && fract(a * 0.955 + 0.25) < 0.16); return on ? { mat: blue, tone: 0.95 } : { mat: pale, tone: 1.02 }; })
    .add(melted(0.01, pole([-0.22, 0.14, 0], [-0.36, 0.24, 0], 0.052, 0.036), pole([-0.36, 0.24, 0], [-0.41, 0.36, 0], 0.036, 0.03)), { mat: pale, tone: 1.02 })
    .add(shape((x, y, z) => flat(flat((x - 0.27) * 1.1, y - 0.21) - 0.11, z) - 0.024, [0.27, 0.21, 0], 0.16), { mat: pale, tone: 0.98 })
    .add(cylinder(0, 0.38, 0, 0.13, 0.02, 0.01), { mat: soil, tone: 1.2 }), V);
  const HEAD: Vec3 = [V[0] + 0.02, 1.02, V[2] + 0.06];
  const stalks = new Thing().add(melted(0.01, pole([0, 0.36, 0], [-0.06, 0.66, -0.02], 0.034, 0.028), pole([-0.06, 0.66, -0.02], [0.02, 0.98, -0.04], 0.028, 0.032)), { mat: leaf, tone: 0.9 })
    .add(melted(0.01, pole([0.02, 0.36, 0.02], [0.2, 0.56, 0.06], 0.026, 0.02), pole([0.2, 0.56, 0.06], [0.33, 0.62, 0.08], 0.02)), { mat: leaf, tone: 0.86 })
    .add(melted(0.01, pole([-0.02, 0.36, 0.02], [-0.2, 0.5, 0.06], 0.026, 0.02), pole([-0.2, 0.5, 0.06], [-0.3, 0.62, 0.08], 0.02)), { mat: leaf, tone: 0.86 });
  scene.put(stalks, V);
  /** One half of a trap with its teeth, hinged at the back: `up` is 1 for the upper half. */
  const half = (r: number, up: 1 | -1): Thing => {
    const bowl = shape((x, y, z) => { const [X, Y, Z] = [x / r, (y * up) / (r * 0.55), (z - r) / r]; const d = (Math.hypot(X, Y, Z) - 1) * r * 0.55; const inside = (Math.hypot(X / 0.86, (y * up) / (r * 0.4), Z / 0.86) - 1) * r * 0.4; return Math.max(d, -y * up - 0.004, -inside); }, [0, up * r * 0.27, r], r * 1.12);
    const t = new Thing().add(bowl, (x, y, z): Paint => (Math.hypot(x / (r * 0.93), (y * up) / (r * 0.475), (z - r) / (r * 0.93)) < 1 ? { mat: red, tone: 1.08 } : { mat: leaf, tone: 1.02 }));
    const teeth = Array.from({ length: 9 }, (_, k) => { const a = -1.35 + (k / 8) * 2.7 + (up > 0 ? 0 : 0.16); const at: Vec3 = [Math.sin(a) * r * 0.95, 0, r + Math.cos(a) * r * 0.95]; return pole(at, [at[0] * 1.06, -up * r * 0.26, at[2] + 0.02], 0.0155, 0.006); });
    return t.add(together(...teeth), { mat: pale, tone: 1.1 }, { shadow: false });
  };
  const TURN = 0.35;
  const hinge: Vec3 = [HEAD[0] - Math.sin(TURN) * 0.2, HEAD[1], HEAD[2] - Math.cos(TURN) * 0.2 + 0.02];
  scene.put(leaning(half(0.23, -1), [1, 0, 0], 0.14), hinge, { yaw: TURN });
  const lid = scene.part({ pivot: hinge, axis: [Math.cos(TURN), 0, -Math.sin(TURN)], swing: 0.05, beats: 4 });
  scene.put(leaning(half(0.23, 1), [1, 0, 0], -0.92), hinge, { yaw: TURN, part: lid });
  for (const [x, y, z, yaw] of [[0.3, 0.6, 0.02, 0.9], [-0.27, 0.6, 0.02, -0.8]] as const) for (const up of [1, -1] as const) scene.put(leaning(half(0.105, up), [1, 0, 0], up > 0 ? -0.6 : 0.1), [V[0] + x, y, V[2] + z], { yaw });
  const B: Vec3 = [HEAD[0] + 0.36, HEAD[1] + 0.34, HEAD[2] + 0.34];
  const fly = scene.part({ pivot: B, axis: [0, 1, 0], move: [0.05, 0.035, 0], swing: 0.5, beats: 16 });
  scene.put(new Thing()
    .add(melted(0.01, ellipsoid(0, 0, 0, 0.034, 0.03, 0.046), sphere(0, 0.008, 0.05, 0.026)), { mat: black, tone: 1.4 })
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.05, 0.034, -0.02, 0.045, 0.006, 0.022), [0, 0.02, 0], [0, 0, 1], s * 0.4))), { mat: pale, tone: 1.1 }, { shadow: false })
    .disc({ at: [-0.016, 0.018, 0.07], faces: [0, 0, 1], r: 0.0095, mat: red, light: [1, 1, 0, 0] }).disc({ at: [0.016, 0.018, 0.07], faces: [0, 0, 1], r: 0.0095, mat: red, light: [1, 1, 0, 0] }), B, { yaw: -0.4, part: fly });

  // ── a watering can, and the sunflower it is for ──
  const W: Vec3 = [0.02, 0, -0.42];
  const can = scene.part({ pivot: [W[0], 0.3, W[2]], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(flat(x, z) - 0.225 + 0.03 * clamp((y - 0.1) * 2, 0, 1), Math.abs(y - 0.2) - 0.2, y > 0.34 ? 0.17 - flat(x, z) : -1) * 0.95, [0, 0.2, 0], 0.32), (_x, y): Paint => (Math.abs(y - 0.3) < 0.018 || y < 0.03 ? { mat: pale, tone: 1 } : { mat: blue, tone: 1 }))
    .add(melted(0.01, pole([0.18, 0.1, 0], [0.46, 0.42, 0], 0.045, 0.026), pole([0.46, 0.42, 0], [0.5, 0.46, 0], 0.03, 0.062)), (x): Paint => (x > 0.462 ? pale : { mat: blue, tone: 0.95 }))
    .add(shape((x, y, z) => flat(flat(x + 0.2, (y - 0.27) * 0.9) - 0.15, z) - 0.02, [-0.2, 0.27, 0], 0.2), { mat: blue, tone: 0.9 })
    .add(shape((x, y, z) => Math.max(flat(flat(x, y - 0.38) - 0.17, z) - 0.018, 0.38 - y), [0, 0.46, 0], 0.22), { mat: blue, tone: 0.9 }), W, { part: can, size: 1.06 });
  const shower = scene.burst({ at: [W[0] + 0.5, 0.58, W[2] + 0.04], count: 110, mat: [blue, kit.mat("splash"), blue], r: 0.0185, speed: 0.72, gravity: 1.15, seconds: 1.7, spread: 0.42, wide: 0.05, way: [0.95, 0.1, 0.05] });

  const U: Vec3 = [0.86, 0, -0.5];
  const up = pot(0.27, 0.36, (a, v): Paint => ({ mat: v > 0.8 ? gold : violet, tone: v < 0.8 && fract((a / Math.PI) * 4 + v) < 0.3 ? 1.3 : 0.98 }));
  face(up, 0.245, 0.15);
  scene.put(up, U);
  const GROW = 0.56;
  const flower = scene.part({ pivot: [U[0], 0.36, U[2]], axis: [0, 0, 1], swing: 0.045, beats: 3, shown: [0, GROW, 0] });
  const SUN: Vec3 = [U[0], 0.62, U[2] + 0.1];
  scene.put(new Thing()
    .add(pole([0, -0.15, -0.06], [0, 0.58, -0.06], 0.026), { mat: deep, tone: 1 })
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.1, 0.12, -0.05, 0.1, 0.014, 0.05), [0, 0.12, -0.05], [0, 0, 1], s * 0.55))), { mat: leaf, tone: 1 }), U, { part: flower });
  const bloom = new Thing();
  for (let k = 0; k < 22; k++) {
    const [a, front] = [(k / 22) * Math.PI * 2, k % 2 === 0];
    const petal = shape((x, y, z) => Math.max((Math.hypot(x / (0.046 * (1 - 0.55 * clamp((y - 0.19) / 0.12, 0, 1))), (y - 0.2) / (front ? 0.105 : 0.125)) - 1) * 0.04, Math.abs(z - (front ? 0 : -0.045)) - 0.011) * 0.8, [0, 0.21, front ? 0 : -0.045], 0.15);
    bloom.add(tipped(petal, [0, 0, 0], [0, 0, 1], a), (x, y): Paint => ({ mat: gold, tone: (front ? 1.08 : 0.66) * (flat(x, y) < 0.18 ? 0.8 : 1) }));
  }
  bloom.add(ellipsoid(0, 0, 0.01, 0.145, 0.145, 0.04), (x, y): Paint => ({ mat: brown, tone: flat(x, y) > 0.115 ? 0.7 : 1 }));
  for (const s of [-1, 1]) { for (const dy of [0, 0.015]) bloom.disc({ at: [s * 0.048, 0.018 + dy, 0.056], faces: [0, 0, 1], r: 0.0165, mat: black, light: [1, 1, 0, 0] }); bloom.disc({ at: [s * 0.088, -0.024, 0.05], faces: [0, 0, 1], r: 0.0175, mat: pink, light: [1, 0.8, 0, 0] }); }
  for (let k = -4; k <= 4; k++) bloom.disc({ at: [k * 0.011, -0.05 + 0.0026 * k * k, 0.054], faces: [0, 0, 1], r: 0.0095, mat: black, light: [1, 1, 0, 0] });
  scene.put(leaning(bloom, [1, 0, 0], -0.12), SUN, { part: flower });

  // ── mushrooms that glow, in a bowl at the front ──
  const M: Vec3 = [1.44, 0, 0.12];
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.15], [0.09, 0.24], [0.1, 0.24]]), (_x, y, _z, _nx, n): Paint => (n > 0.7 && y > 0.08 ? { mat: leaf, tone: 0.8 } : { mat: tin, tone: 1 })), M);
  for (const [x, z, h, r, lean] of [[-0.07, -0.05, 0.34, 0.15, -0.1], [0.12, 0.0, 0.2, 0.105, 0.2], [-0.05, 0.12, 0.13, 0.075, -0.05]] as const) {
    const cap = new Thing()
      .add(pole([0, 0.06, 0], [0, h, 0], 0.034, 0.026), { mat: pale, tone: 1 })
      .add(shape((X, y, Z) => Math.max(Math.hypot(X, (y - h) * 1.2, Z) - r, h - 0.012 - y), [0, h + r * 0.3, 0], r * 1.05), (_x, y): Paint => (y < h + 0.004 ? { mat: lit, tone: 0.9 } : { mat: red, tone: 1.02 }), { shadow: false });
    for (const [a, high, size] of [[0.1, 0.62, 0.021], [-0.62, 0.3, 0.018], [0.75, 0.32, 0.018], [0.05, 0.14, 0.015], [-0.4, 0.9, 0.015], [1.25, 0.7, 0.014]]) {
      const [up, out] = [Math.sin(high * 1.4), Math.cos(high * 1.4)];
      cap.disc({ at: [Math.sin(a) * out * r * 1.02, h + (up * r * 1.02) / 1.2, Math.cos(a) * out * r * 1.02], faces: [Math.sin(a) * out, up, Math.cos(a) * out], r: size * (0.6 + r * 3.4), mat: lit });
    }
    scene.put(leaning(cap, [0, 0, 1], -lean), [M[0] + x, 0, M[2] + z]);
  }
  scene.lamp([M[0], 0.2, M[2] + 0.3], { reach: 0.7, power: 0.5, halo: 0.16, group: 1 });

  // ── a fern with a nest in it, and a robin on the plant's label ──
  const N: Vec3 = [2.06, 0, -0.56];
  const np = pot(0.3, 0.42, (_a, v): Paint => ({ mat: deep, tone: Math.abs(v - 0.45) < 0.08 ? 1.5 : 0.9 }));
  scene.put(np, N);
  const fern = new Thing();
  for (let k = 0; k < 17; k++) frond(fern, [0, 0.4, 0], (k / 17) * Math.PI * 2 + 0.2, { long: 0.66 + 0.1 * rnd(), rise: 1.05, droop: 1.02, wide: 0.062, mat: leaf, tone: k % 2 ? 0.92 : 1.06, feather: true });
  for (const [yaw, long] of [[2.2, 0.72], [2.75, 0.86], [3.3, 0.8], [3.9, 0.74], [1.75, 0.6], [4.4, 0.62]] as const) frond(fern, [0, 0.4, -0.06], yaw, { long, rise: 1.75, droop: 0.95, wide: 0.055, mat: deep, tone: 1.2, feather: true });
  scene.put(fern, N);
  const NEST: Vec3 = [N[0], 0.66, N[2] + 0.14];
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.hypot(x, (y - 0.02) * 1.5, z) - 0.225, y - 0.05, 0.165 - Math.hypot(x, (y - 0.07) * 1.4, z)) * 0.7, [0, 0, 0], 0.26), (x, y, z): Paint => ({ mat: brown, tone: 0.62 + 0.5 * fract(Math.sin(Math.floor(Math.atan2(x, z) * 9 + y * 40) * 7.7) * 43) })), NEST);
  const chicks = scene.part({ pivot: NEST, axis: [0, 0, 1], move: [0, 0.012, 0], swing: 0.03, beats: 9 });
  for (const [x, z, high, yaw] of [[-0.115, 0.02, 0.05, -0.35], [0.0, -0.02, 0.085, 0.05], [0.115, 0.02, 0.045, 0.4]] as const)
    scene.put(new Thing()
      .add(melted(0.02, ellipsoid(0, -0.04, 0, 0.056, 0.07, 0.05), sphere(0, 0.04, 0, 0.056)), { mat: violet, tone: 0.8 })
      .add(pole([0, 0.066, 0.02], [0, 0.112, 0.068], 0.024, 0.044), (_x, y, z): Paint => (y + z > 0.176 ? { mat: red, tone: 1 } : { mat: gold, tone: 1 }))
      .disc({ at: [-0.034, 0.042, 0.049], faces: [-0.3, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] })
      .disc({ at: [0.034, 0.042, 0.049], faces: [0.3, 0, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] }), [NEST[0] + x, NEST[1] + high, NEST[2] + z], { yaw, size: 1.12, part: chicks });
  const PERCH: Vec3 = [1.46, 1.0, -0.62];
  scene.add(together(pole([PERCH[0], 0.0, PERCH[2]], [PERCH[0], PERCH[1] - 0.02, PERCH[2]], 0.02), pole([PERCH[0] - 0.12, PERCH[1] - 0.02, PERCH[2]], [PERCH[0] + 0.12, PERCH[1] - 0.02, PERCH[2]], 0.017)), { mat: board, tone: 1.3 });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(flat(x, z) - 0.1, Math.abs(y - 0.03) - 0.03), [0, 0.03, 0], 0.12), { mat: board, tone: 0.9 }), [PERCH[0], 0, PERCH[2]]);
  const robin = scene.part({ pivot: PERCH, axis: [0, 0, 1], swing: 0.04, beats: 7 });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(-0.01, 0.1, 0, 0.1, 0.078, 0.07), sphere(0.07, 0.17, 0, 0.056)), (x, y): Paint => (x > 0 && y < 0.185 ? { mat: red, tone: 1.06 } : y < 0.075 ? pale : { mat: brown, tone: 0.86 }))
    .add(tipped(ellipsoid(-0.15, 0.11, 0, 0.075, 0.016, 0.03), [-0.08, 0.1, 0], [0, 0, 1], -0.35), { mat: brown, tone: 0.7 })
    .add(tipped(ellipsoid(-0.03, 0.115, 0.066, 0.07, 0.04, 0.013), [-0.03, 0.115, 0.066], [0, 0, 1], 0.25), { mat: brown, tone: 0.66 })
    .add(pole([0.12, 0.168, 0], [0.165, 0.162, 0], 0.016, 0.004), gold)
    .add(together(...[-1, 1].map((s) => pole([0.0, 0.035, s * 0.025], [0.0, 0, s * 0.03], 0.007))), { mat: brown, tone: 0.6 })
    .disc({ at: [0.086, 0.183, 0.053], faces: [0.2, 0.2, 1], r: 0.0115, mat: black, light: [1, 1, 0, 0] })
    // A worm for the children.
    .add(melted(0.004, pole([0.165, 0.158, 0.004], [0.19, 0.11, 0.004], 0.0115), pole([0.19, 0.11, 0.004], [0.165, 0.075, 0.004], 0.0115)), { mat: blossom, tone: 1.1 }), PERCH, { size: 1.25, part: robin });

  // ── a chameleon on a branch ──
  const H: Vec3 = [3.3, 0, -0.55];
  scene.put(pot(0.24, 0.3, (_a, v): Paint => ({ mat: v > 0.78 ? pale : red, tone: 1 })), H);
  const bough = melted(0.03, pole([0, 0.28, 0], [-0.05, 0.62, 0], 0.045, 0.038), pole([-0.05, 0.62, 0], [-0.36, 0.76, 0.05], 0.034, 0.026), pole([-0.05, 0.62, 0], [0.32, 0.92, 0], 0.036, 0.022), pole([0.2, 0.83, 0], [0.2, 1.08, 0.04], 0.02, 0.012));
  const tree = new Thing().add(bough, (_x, y, z): Paint => ({ mat: brown, tone: 0.7 + 0.16 * noise(y * 30, z * 30, 1) }));
  for (const [x, y, yaw] of [[0.32, 0.92, 1.4], [0.33, 0.93, 0.6], [0.2, 1.08, -0.4], [0.2, 1.08, 1.2], [0.2, 1.08, 2.4], [0.3, 0.92, 2.2]] as const) frond(tree, [x, y, 0], yaw, { long: 0.32, rise: 0.7, droop: 0.9, wide: 0.055, mat: deep, rib: leaf });
  scene.put(tree, H);
  const K: Vec3 = [H[0] - 0.12, 0.79, H[2] + 0.04];
  const skin = (x: number, y: number, z: number): Paint => (noise(x * 13, y * 13, z * 13) > 0.32 ? { mat: blossom, tone: 0.95 } : { mat: leaf, tone: 1.12 });
  scene.put(leaning(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.17, 0.092, 0.062), ellipsoid(-0.2, 0.13, 0, 0.09, 0.068, 0.055), shape((x, y, z) => Math.max(Math.abs(z) - 0.016, -(x + 0.2) - 0.03 + (y - 0.18) * 0.4, x + 0.1 + (y - 0.18) * 0.9, 0.12 - y, y - 0.255) * 0.6, [-0.16, 0.19, 0], 0.13)), skin)
    .add(melted(0.008, ...Array.from({ length: 13 }, (_, i) => { const at = (k: number): Vec3 => { const a = -1.4 + k * 0.52; const r = 0.115 * (1 - k / 17); return [0.2 + r * Math.cos(a) * 0.95, -0.03 + r * Math.sin(a), 0]; }; return pole(at(i), at(i + 1), 0.026 - 0.0014 * i); }), pole([0.13, 0.08, 0], [0.22, -0.14, 0], 0.04, 0.026)), { mat: leaf, tone: 0.98 })
    .add(together(...[-0.1, 0.09].map((x) => melted(0.01, pole([x, 0.05, 0.04], [x - 0.05, 0.0, 0.075], 0.02), pole([x - 0.05, 0.0, 0.075], [x, -0.04, 0.055], 0.017)))), { mat: leaf, tone: 0.86 })
    .add(sphere(-0.205, 0.155, 0.05, 0.036), { mat: gold, tone: 1 }).disc({ at: [-0.21, 0.157, 0.09], faces: [-0.1, 0, 1], r: 0.0145, mat: black, light: [1, 1, 0, 0] })
    .add(ellipsoid(-0.225, 0.102, 0.01, 0.07, 0.022, 0.052), { mat: leaf, tone: 1.35 }), [0, 0, 1], -0.22), K, { size: 1.3 });
  const tongue = scene.part({ pivot: [K[0] - 0.3, K[1] + 0.2, K[2]], axis: [0, 0, 1], shown: [-0.44, 0.1, 0.02] });
  scene.put(new Thing().add(together(pole([-0.2, 0.0, 0], [0.24, -0.1, 0], 0.013), sphere(-0.21, 0.002, 0, 0.034)), { mat: blossom, tone: 1.05 }), [K[0] - 0.08, K[1] + 0.185, K[2] + 0.01], { part: tongue });

  // ── a sloth hangs from the edge of the shelf ──
  const S: Vec3 = [-0.62, -0.12, 1.06];
  const sloth = scene.part({ pivot: S, axis: [0, 0, 1], swing: 0.05, beats: 3 });
  const mask = (x: number, y: number): Paint => (Math.abs(x) > 0.03 && Math.abs(y - 0.03 + 0.42 * (Math.abs(x) - 0.03)) < 0.024 ? { mat: brown, tone: 0.72 } : { mat: pale, tone: 0.86 });
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, -0.62, 0, 0.17, 0.2, 0.13), ellipsoid(0, -0.36, 0.02, 0.13, 0.12, 0.11)), (x, y, z): Paint => (z > 0.05 && flat(x / 0.1, (y + 0.62) / 0.14) < 1 ? { mat: brown, tone: 1.3 } : { mat: brown, tone: 0.92 + 0.14 * noise(x * 26, y * 9, z * 26) }))
    .add(together(...[-1, 1].flatMap((s) => [melted(0.03, pole([s * 0.11, -0.42, 0], [s * 0.21, -0.24, 0.01], 0.055, 0.046), pole([s * 0.21, -0.24, 0.01], [s * 0.19, 0.02, 0.0], 0.046, 0.04)), melted(0.03, pole([s * 0.1, -0.72, 0.03], [s * 0.2, -0.76, 0.12], 0.056, 0.048), pole([s * 0.2, -0.76, 0.12], [s * 0.18, -0.9, 0.12], 0.046, 0.038))])), (x, y, z): Paint => ({ mat: brown, tone: 0.86 + 0.14 * noise(x * 26, y * 9, z * 26) }))
    .add(together(...[-1, 1].flatMap((s) => [-0.024, 0, 0.024].flatMap((d) => [pole([s * 0.19 + d, 0.03, 0.02], [s * 0.19 + d, 0.085, -0.03], 0.0115, 0.008), pole([s * 0.18 + d, -0.92, 0.13], [s * 0.18 + d, -0.975, 0.15], 0.0115, 0.007)]))), { mat: pale, tone: 0.9 }), S, { size: 0.94, part: sloth });
  const slothFace = new Thing().add(melted(0.03, ellipsoid(0, 0, 0, 0.162, 0.138, 0.115), ellipsoid(0, -0.04, 0.09, 0.062, 0.045, 0.035)), (x, y, z): Paint => (z > 0.03 && flat(x / 0.134, (y + 0.01) / 0.108) < 1 ? mask(x, y) : { mat: brown, tone: 0.9 }));
  for (const s of [-1, 1]) for (const dy of [0, 0.01]) slothFace.disc({ at: [s * 0.06, 0.014 + dy, 0.128], faces: [s * 0.2, 0, 1], r: 0.0135, mat: black, light: [1, 1, 0, 0] });
  slothFace.add(ellipsoid(0, -0.022, 0.13, 0.026, 0.017, 0.012), { mat: black, tone: 1 }, { shadow: false });
  for (let k = -5; k <= 5; k++) slothFace.disc({ at: [k * 0.0135, -0.078 + 0.0016 * k * k, 0.132 - 0.0012 * k * k], faces: [0, 0, 1], r: 0.0085, mat: black, light: [1, 1, 0, 0] });
  scene.put(leaning(slothFace, [0, 0, 1], 0.12), [S[0], S[1] - 0.27, S[2] + 0.13], { size: 1.06, part: sloth });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const hearts = burstOf(scene, { speed: 0.03, gravity: -0.16, seconds: 3 }, [[-0.34, -0.34, 0], [0.34, -0.26, 0.4], [-0.3, -0.06, 0.8]].flatMap(([x, y, start]) => HEART.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [S[0] + x + (i - 2) * 0.028, S[1] + y - (j - 2) * 0.028, S[2] + 0.22] as Vec3, faces: [0, 0.3, 0.2] as Vec3, r: 0.021, mat: blossom, start, light: [1, 1, 0, 0] as [number, number, number, number] }] : [])))));

  // ── small things at the front: a stone in a glass of water, and a gnome who watches the sunflower ──
  const G: Vec3 = [-1.45, 0, 0.18];
  const shoot = new Thing()
    .add(cylinder(0, 0.1, 0, 0.105, 0.09, 0.012), { mat: blue, tone: 1.3 })
    .add(ellipsoid(0, 0.25, 0, 0.074, 0.088, 0.074), { mat: brown, tone: 0.86 })
    .add(melted(0.006, pole([0, 0.32, 0], [0.015, 0.46, 0], 0.014, 0.012), pole([0.015, 0.46, 0], [-0.005, 0.6, 0], 0.012, 0.009)), { mat: leaf, tone: 0.9 });
  for (const [yaw, y, long] of [[1.3, 0.58, 0.24], [-1.4, 0.59, 0.24], [0.2, 0.6, 0.2], [-0.5, 0.47, 0.17], [2.6, 0.6, 0.2]] as const) frond(shoot, [0, y, 0], yaw, { long, rise: 0.9, droop: 0.85, wide: 0.042, mat: leaf, rib: deep });
  for (let y = 0.0; y < 0.27; y += 0.0145) for (const s of [-1, 1]) shoot.disc({ at: [s * 0.118, y, 0.03], faces: [0, 0.1, 1], r: 0.0115, mat: glass, tone: s < 0 ? 1.1 : 0.8, light: [0.9, 0.7, 0, 0] });
  for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; shoot.disc({ at: [0.118 * Math.cos(a), 0.27, 0.118 * Math.sin(a)], faces: [0, 0.2, 1], r: 0.0105, mat: glass, light: [0.9, 0.7, 0, 0] }); }
  for (const s of [-1, 1]) shoot.add(pole([s * 0.06, 0.262, 0.03], [s * 0.15, 0.275, 0.05], 0.0085), { mat: gold, tone: 0.8 });
  scene.put(shoot, G);
  scene.put(gnome(kit, violet, red), [0.5, 0, 0.16], { yaw: 0.35, size: 0.78 });

  // ── two pots hang under the shelf, their plants down to the floor ──
  for (const [x, mat, kind] of [[-2.05, violet, 0], [1.72, clay, 1]] as const) {
    scene.add(together(...[-1, 1].map((s) => pole([x, -0.16, 0.98], [x + s * 0.19, -0.5, 0.98], 0.008))), plain);
    scene.put(pot(0.2, 0.2, (_a, v): Paint => ({ mat, tone: v > 0.78 ? 1.25 : 0.96 })), [x, -0.7, 0.98]);
    for (let k = 0; k < 13; k++) {
      const [a, long] = [(k / 13) * Math.PI * 2, kit.between(0.3, 0.66)];
      const [px, pz] = [x + Math.sin(a) * 0.215, 0.98 + Math.cos(a) * 0.215];
      for (let y = 0; y < long; y += kind ? 0.036 : 0.03) {
        const [sx, sy] = [px + 0.03 * Math.sin(y * 11 + k), -0.5 + 0.05 * Math.sin(Math.min(1, y / 0.1) * Math.PI) - y];
        scene.disc({ at: [sx + (kind ? (Math.round(y / 0.036) % 2 ? 0.018 : -0.018) : 0), sy, pz], faces: [0, 0.3, 1], r: kind ? 0.024 : 0.0195, mat: k % 3 ? leaf : deep, tone: 0.9 + 0.2 * rnd(), moves: DISC.sway, start: clamp(y * 0.9, 0, 0.6) });
      }
    }
  }
  // Beyond the picture's edge the row of pots goes on, for wide screens.
  for (const [x, r, h, mat, long] of [[-3.96, 0.26, 0.34, blue, 0.7], [-4.6, 0.22, 0.28, red, 0.5], [4.12, 0.27, 0.36, blue, 0.7], [4.75, 0.22, 0.28, violet, 0.5]] as const) {
    const t = pot(r, h, (_a, v): Paint => ({ mat, tone: v > 0.78 ? 1.2 : 0.96 }));
    for (let k = 0; k < 9; k++) frond(t, [0, h, 0], (k / 9) * Math.PI * 2 + 0.3, { long, rise: 1.25, droop: 0.8, wide: 0.05, mat: k % 2 ? deep : leaf, rib: k % 2 ? leaf : deep });
    scene.put(t, [x, 0, -0.55]);
  }

  // ── what can be touched ──
  scene.spot("Let the dinosaur graze", [D[0] - 0.05, 0.42, D[2]], 0.26, act.go(neck, 3.4, { turn: 0.5 }), act.swing(neck, 2, { turn: 0.24, after: 1.2 }));
  scene.spot("Set off the small volcano", [J[0] + 0.18, 0.56, J[2] - 0.1], 0.24, act.burst(lava), act.swing(neck, 1.8, { turn: 0.3, after: 0.3 }));
  scene.spot("Open or shut the cactus flowers", [C[0], 0.8, C[2] + 0.1], 0.36, act.flip(blooms, 0.8, { move: [0, 0.03, 0.13] }));
  scene.spot("Feed the flytrap", [HEAD[0] + 0.04, HEAD[1] + 0.06, HEAD[2] + 0.2], 0.34, act.go(fly, 3, { move: [HEAD[0] + 0.05 - B[0], HEAD[1] + 0.07 - B[1], HEAD[2] + 0.02 - B[2]] }), act.go(lid, 2.2, { turn: 0.84, after: 0.7 }), act.swing(lid, 1, { turn: 0.1, after: 1.5 }));
  scene.spot("Tip the watering can", [W[0], 0.3, W[2]], 0.34, act.go(can, 3.2, { turn: -0.55, move: [0.03, 0.3, 0] }), act.burst(shower, 1.0), act.swing(flower, 1.6, { turn: 0.1, after: 1.7 }));
  scene.spot("Grow or shrink the sunflower", [SUN[0], 0.66, SUN[2]], 0.34, act.flip(flower, 1.6, { move: [0, GROW, 0] }));
  scene.spot("Feed the chicks in the fern", [NEST[0], NEST[1] + 0.06, NEST[2]], 0.32, act.go(robin, 3.6, { move: [NEST[0] - PERCH[0] - 0.42, NEST[1] + 0.13 - PERCH[1], NEST[2] - PERCH[2] + 0.02] }), act.bow(robin, 1.4, [0, 0.24, 0]), act.hop(chicks, 0.5, 0.05, { after: 1.1 }), act.hop(chicks, 0.5, 0.05, { after: 1.7 }));
  scene.spot("Let the chameleon show its tongue", [K[0] - 0.12, K[1] + 0.14, K[2]], 0.32, act.go(tongue, 1.1, { move: [-0.44, 0.1, 0.02] }));
  scene.spot("Tickle the sloth", [S[0], S[1] - 0.45, S[2]], 0.42, act.swing(sloth, 3.4, { turn: 0.36 }), act.burst(hearts, 0.2));
  scene.spot("Switch the glowing mushrooms", [M[0], 0.2, M[2]], 0.22, act.lamps(1));
  line.calls([act.go(robin, 3.4, { move: [0.16, 0.5, -0.1], after: line.mouseAt(1.2) }), act.go(neck, 2.6, { turn: 0.4, after: line.mouseAt(-2.9) }), act.swing(sloth, 3, { turn: 0.22, after: line.catAt(-0.6) })], [act.swing(flower, 2, { turn: 0.12, after: line.planeAt(0.8) })]);
  return scene;
}
