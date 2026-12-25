import { burstOf, lathe, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, facets, flat, fract, melted, mix, noise, pole, shape, sphere, tipped, together, without, type Shape, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** Half the hall's length, its front, its back wall, and how high that is. */
const [W, FRONT, BACK, HIGH] = [2.2, 1.5, -1.42, 2.8];

export function museum(): Scene {
  const scene = new Scene("museum", "Museum after hours", { rock: "#7A7894", grass: "#3C8A70", wall: "#F3E2BC", roof: "#D9803C", wood: "#7C4A32", water: "#3E88CC", light: "#FFD070", pine: "#28366A", cloth: "#C22F40", bloom: "#F0AFA4", metal: "#B2BDD4", snow: "#FBF8F2" });
  scene.about = "The lamps are out and your pointer is a torch. The exhibits have waited all day for the visitors to go home.";
  scene.words = "dinosaur skeleton bones mummy egypt knight armour painting art statue diamond burglar thief laser dodo guard torch history";
  scene.torch = 2.8;
  scene.out = [0];
  scene.view = { yaw: 0.3, pitch: 0.3, distance: 17, target: [0, 1.15, 0] };
  scene.headroom = 0.12;
  scene.light = "night";
  scene.key = [-0.35, 0.66, 0.66];
  scene.lampColour = "#FFDDA0";
  scene.sky = skyLike("pattern-midnight-tiles", { loop: 40 });
  const kit = new Kit(scene, 1851);
  const [green, wood, white, marble, bone, black, gold, red, navy, blue, skin, steel, grey, orange, lit, laser] = [
    kit.mat("wall green", { surface: "grass", gain: 0.9, glow: 0.07 }), kit.mat("wood", { glow: 0.07 }), kit.mat("white", { glow: 0.14 }), kit.mat("marble", { surface: "snow", gain: 0.96, glow: 0.15 }), kit.mat("bone", { surface: "wall", gain: 1.12, glow: 0.14 }), kit.mat("black"),
    kit.mat("gold", { surface: "light", gain: 0.82, glow: 0.10 }), kit.mat("cloth", { glow: 0.08 }), kit.mat("navy", { surface: "pine", gain: 1.12, glow: 0.09 }), kit.mat("water", { glow: 0.09 }), kit.mat("skin", { surface: "bloom", gain: 0.98, glow: 0.14 }),
    kit.mat("metal", { gain: 1.06, glow: 0.14 }), kit.mat("grey", { surface: "rock", gain: 1.2, glow: 0.11 }), kit.mat("roof", { glow: 0.09 }), kit.mat("lit"), kit.mat("laser", { surface: "cloth", gain: 1.35, glow: 1, grain: 0 }),
  ];

  // ── the hall ──
  scene.add(box(0, -0.1, (FRONT + BACK) / 2 - 0.06, W, 0.1, (FRONT - BACK) / 2 + 0.06, 0.012), (x, _y, z, _nx, ny): Paint => {
    if (ny < 0.5) return { mat: marble, tone: 0.7 };
    if (z > 0.92 && z < 1.36) return { mat: Math.abs(z - 1.14) > 0.17 ? gold : red, tone: Math.abs(z - 1.14) > 0.17 ? 0.95 : 0.96 + 0.05 * noise(x * 14, 1, z * 14) };
    return (Math.floor((x + 9.12) / 0.245) + Math.floor((z + 9) / 0.245)) & 1 ? { mat: marble, tone: 0.94 } : { mat: grey, tone: 0.72 };
  });
  const arch: Shape = shape((x, y, z) => Math.max(Math.abs(x + 0.02) - 0.5, y < 1.35 ? -9 : flat(x + 0.02, y - 1.35) - 0.5, Math.abs(z - BACK) - 0.4), [-0.02, 0.9, BACK], 1.4);
  scene.add(without(box(0, HIGH / 2, BACK - 0.06, W, HIGH / 2, 0.06, 0.008), arch), (x, y, z): Paint => {
    if (z < BACK - 0.03) return { mat: marble, tone: 0.75 };
    if (y > HIGH - 0.22) return { mat: white, tone: y > HIGH - 0.06 || y < HIGH - 0.17 ? 1.06 : fract((x + 9) / 0.12) < 0.5 ? 0.98 : 0.74 };
    if (y > 0.7 && y < 0.77) return { mat: gold, tone: 0.9 };
    if (y < 0.7) return { mat: wood, tone: y < 0.08 || Math.abs(fract((x + 9) / 0.42) - 0.5) > 0.42 || y > 0.6 ? 0.92 : 0.7 };
    // Rows of small leaves on the paper.
    const [u, v] = [fract((x + 9) / 0.28 + Math.floor(y / 0.24) * 0.5) - 0.5, fract(y / 0.24) - 0.5];
    return { mat: green, tone: Math.abs(u) + Math.abs(v) * 0.7 < 0.17 ? 1.16 : 0.84 };
  });
  const pillar = (h: number) => new Thing()
    .add(shape((X, y, Z) => Math.max(flat(X, Z) - 0.095 + 0.008 * Math.cos(Math.atan2(Z, X) * 10), Math.abs(y - h / 2) - h / 2 + 0.06) * 0.85, [0, h / 2, 0], h / 2 + 0.1), marble)
    .add(together(box(0, 0.04, 0, 0.14, 0.04, 0.14, 0.012), box(0, h - 0.05, 0, 0.145, 0.05, 0.145, 0.016)), { mat: marble, tone: 1.06 });
  for (const x of [-0.7, 0.66]) scene.put(pillar(1.98), [x, 0, BACK + 0.17]);
  scene.add(box(-0.02, 2.05, BACK + 0.17, 0.88, 0.075, 0.15, 0.014), { mat: marble, tone: 1.03 });

  // ── the dinosaur, in four pieces that can come apart ──
  const S: Vec3 = [-0.12, 0, -0.28];
  scene.add(shape((x, y, z) => Math.max((flat((x - S[0]) / 0.86, (z - S[2]) / 0.36) - 1) * 0.36, Math.abs(y - 0.07) - 0.07) * 0.9, [S[0], 0.07, S[2]], 0.95), (_x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: green, tone: 0.72 } : { mat: wood, tone: y > 0.11 ? 1.15 : 0.95 }));
  const P = (x: number, y: number, z = 0): Vec3 => [S[0] + x, y, S[2] + z];
  const spine = (pts: Vec3[], from: number, to: number, spike: number) => {
    const list: Shape[] = [];
    let run = 0;
    const total = pts.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1], b[2] - pts[i][2]), 0);
    pts.slice(1).forEach((b, i) => {
      const a = pts[i];
      const step = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = Math.max(1, Math.round(step / 0.088));
      for (let k = 0; k < n; k += 1) {
        const t = k / n;
        const r = mix(from, to, (run + step * t) / total);
        const at: Vec3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
        list.push(sphere(...at, r), cone(at[0], at[1] + r + spike / 2, at[2], r * 0.42, 0.012, spike / 2 + 0.01));
      }
      list.push(pole(a, b, mix(from, to, run / total) * 0.6, mix(from, to, (run + step) / total) * 0.6));
      run += step;
    });
    return together(...list);
  };
  const bony = (_x: number, y: number) => ({ mat: bone, tone: 0.98 + 0.05 * Math.sin(y * 40) });
  const legs = scene.part({ pivot: P(-0.22, 0.14), axis: [0, 0, 1] });
  const hip = P(-0.24, 1.0);
  const limb = (z: number, knee: Vec3, heel: Vec3, toe: Vec3) => together(pole([hip[0], hip[1], hip[2] + z * 0.6], knee, 0.05, 0.038), sphere(...knee, 0.058), pole(knee, heel, 0.04, 0.03), sphere(...heel, 0.045), pole(heel, toe, 0.034, 0.034), ...[-0.07, 0, 0.07].map((d) => pole(toe, [toe[0] + 0.15, 0.165, toe[2] + d], 0.03, 0.014)));
  scene.add(together(limb(0.13, P(0.02, 0.66, 0.15), P(-0.2, 0.36, 0.15), P(-0.1, 0.17, 0.15)), limb(-0.13, P(-0.14, 0.62, -0.15), P(-0.42, 0.38, -0.15), P(-0.36, 0.17, -0.15)), melted(0.03, ellipsoid(...hip, 0.14, 0.09, 0.13), pole([hip[0] - 0.02, 1.0, hip[2]], [hip[0] - 0.16, 0.8, hip[2]], 0.04, 0.02))), bony, { part: legs });
  const tail = scene.part({ pivot: P(-0.36, 1.0), axis: [0, 0, 1], swing: 0.035, beats: 5 });
  scene.add(spine([P(-0.34, 1.02), P(-0.6, 1.03, 0.01), P(-0.84, 1.02, 0.03), P(-1.06, 1.08, 0.06), P(-1.24, 1.2, 0.09)], 0.05, 0.018, 0.05), bony, { part: tail });
  const ribs = scene.part({ pivot: P(-0.1, 1.04), axis: [0, 0, 1], move: [0, 0.008, 0], beats: 5 });
  const cage = [0, 1, 2, 3, 4, 5].map((k) => {
    const [x, r] = [-0.04 + k * 0.095, 0.17 + 0.05 * Math.sin((k + 0.6) * 0.55)];
    const c = P(x, 1.07 + k * 0.022 - r * 0.92);
    return shape((X, y, Z) => {
      const a = Math.atan2(y - c[1], Math.abs(Z - c[2]));
      const lean = X - c[0] + (y - c[1]) * 0.18;
      return Math.max(flat(flat((y - c[1]) / 1.06, Z - c[2]) - r, lean) - 0.0215, -1.0 - a) * 0.85;
    }, c, r + 0.08);
  });
  scene.add(together(spine([P(-0.2, 1.05), P(0.1, 1.09), P(0.42, 1.18), P(0.56, 1.32), P(0.66, 1.5)], 0.05, 0.036, 0.06), ...cage, ...[-1, 1].map((s) => together(pole(P(0.42, 1.0, s * 0.13), P(0.5, 0.86, s * 0.15), 0.026, 0.02), pole(P(0.5, 0.86, s * 0.15), P(0.6, 0.9, s * 0.14), 0.019, 0.012), pole(P(0.38, 1.14, s * 0.06), P(0.42, 1.0, s * 0.13), 0.026, 0.026)))), bony, { part: ribs });
  const H = P(0.7, 1.56);
  const skull = scene.part({ pivot: H, axis: [0, 0, 1], swing: 0.05, beats: 5 });
  const eye = (x: number, y: number, z: number, u: number, v: number, r: number) => Math.max(flat(x - H[0] - u, y - H[1] - v) - r, 0.02 - Math.abs(z - H[2]));
  scene.add(shape((x, y, z) => {
    const u = x - H[0];
    const tall = 0.13 - 0.055 * clamp((u - 0.05) / 0.4, 0, 1);
    const wide = 0.115 - 0.05 * clamp((u - 0.1) / 0.35, 0, 1);
    const head = Math.max(Math.hypot(Math.max(0, Math.abs(u - 0.2) - 0.2), Math.max(0, Math.abs(y - H[1] - 0.02) - tall + 0.05), Math.max(0, Math.abs(z - H[2]) - wide + 0.05)) - 0.05, H[1] - 0.055 - y);
    return Math.max(head, -eye(x, y, z, 0.08, 0.05, 0.05), -eye(x, y, z, 0.25, 0.03, 0.038)) * 0.8;
  }, [H[0] + 0.2, H[1] + 0.02, H[2]], 0.36), bony, { part: skull });
  scene.add(together(...[-1, 1].map((s) => pole([H[0] + 0.02, H[1] - 0.07, H[2] + s * 0.085], [H[0] + 0.4, H[1] - 0.19, H[2] + s * 0.05], 0.034, 0.026)), pole([H[0] + 0.4, H[1] - 0.19, H[2] - 0.05], [H[0] + 0.4, H[1] - 0.19, H[2] + 0.05], 0.028)), bony, { part: skull });
  scene.add(together(...[0, 1, 2, 3, 4].flatMap((k) => [-1, 1].map((s) => cone(H[0] + 0.17 + k * 0.062, H[1] - 0.088, H[2] + s * (0.1 - k * 0.011), 0.004, 0.022, 0.036)))), { mat: white, tone: 1.1 }, { part: skull });

  // ── pictures, each with a lamp of its own ──
  const framed = (x: number, y: number, w: number, h: number, picture: (u: number, v: number) => Paint) => {
    scene.add(shape((X, Y, Z) => {
      const [a, b] = [Math.abs(X - x) - w, Math.abs(Y - y) - h];
      const rim = Math.max(a, b);
      return Math.max(rim - 0.07, Math.abs(Z - BACK - 0.03) - (rim > -0.004 ? 0.045 : 0.02)) * 0.8;
    }, [x, y, BACK + 0.03], flat(w, h) + 0.12), (X, Y) => (Math.max(Math.abs(X - x) - w, Math.abs(Y - y) - h) > -0.004 ? { mat: gold, tone: 0.92 + 0.16 * Math.sin((X + Y) * 60) } : picture((X - x) / h, (Y - y) / h)));
    scene.add(together(pole([x, y + h + 0.1, BACK + 0.03], [x, y + h + 0.16, BACK + 0.17], 0.013), tipped(cylinder(x, y + h + 0.155, BACK + 0.19, 0.03, w * 0.5, 0.008), [x, y + h + 0.155, BACK + 0.19], [0, 0, 1], Math.PI / 2)), gold);
    scene.add(box(x, y + h + 0.125, BACK + 0.19, w * 0.46, 0.01, 0.02, 0.004), lit, { shadow: false });
    scene.lamp([x, y + h * 0.5, BACK + 0.32], { reach: 0.85, power: 1.25, group: 0, halo: 0.3 });
  };
  // The duke, whose hat is not only paint.
  const DUKE: Vec3 = [1.32, 1.74, BACK + 0.06];
  framed(DUKE[0], DUKE[1], 0.27, 0.36, (u, v): Paint => {
    const face = flat(u / 0.27, (v - 0.12) / 0.34);
    const lip = v - 0.0 + 0.5 * Math.abs(u) - 0.05;
    if (Math.abs(lip) < 0.055 && Math.abs(u) < 0.3) return { mat: wood, tone: 1.0 };
    if (face < 1) return Math.abs(Math.abs(u) - 0.11) < 0.04 && Math.abs(v - 0.2) < 0.035 ? black : { mat: skin, tone: Math.abs(Math.abs(u) - 0.17) < 0.05 && Math.abs(v - 0.08) < 0.05 ? 0.82 : 1.05 };
    if (v < -0.16 && v > -0.34 && Math.abs(u) < 0.3) return { mat: white, tone: fract(u / 0.13) < 0.4 ? 0.85 : 1.08 };
    if (v < -0.2 && Math.abs(u) < 0.42 + (-0.2 - v) * 0.5) return Math.abs(u) < 0.035 && fract(v / 0.2) < 0.45 ? gold : { mat: red, tone: 0.95 };
    return { mat: wood, tone: 0.62 + 0.12 * noise(u * 4, v * 4, 1) };
  });
  const hat = scene.part({ pivot: [DUKE[0], DUKE[1] + 0.17, DUKE[2]], axis: [0, 0, 1] });
  scene.add(together(box(DUKE[0], DUKE[1] + 0.165, DUKE[2] + 0.02, 0.135, 0.018, 0.03, 0.006), box(DUKE[0], DUKE[1] + 0.245, DUKE[2] + 0.02, 0.086, 0.075, 0.026, 0.008)), (_x, y) => (Math.abs(y - DUKE[1] - 0.2) < 0.018 ? red : black), { part: hat });
  // The sea, which does not stay where it was painted.
  const SEA: Vec3 = [-1.34, 1.84, BACK + 0.06];
  framed(SEA[0], SEA[1], 0.44, 0.29, (u, v): Paint => {
    const wave = -0.12 + 0.16 * Math.sin(u * 3.4 + 0.6) + 0.05 * Math.sin(u * 11);
    if (v < wave) return { mat: v > wave - 0.13 ? white : blue, tone: v > wave - 0.13 ? 1.05 : 0.9 + 0.35 * Math.max(0, Math.sin((v + u * 0.4) * 22)) };
    if (flat(u - 0.85, v - 0.52) < 0.24) return { mat: gold, tone: 1.2 };
    return { mat: v > 0.3 ? orange : skin, tone: 1 + 0.08 * Math.sin(v * 30 + u * 3) };
  });
  const SHIP: Vec3 = [SEA[0] - 0.14, SEA[1] - 0.02, SEA[2] + 0.03];
  const ship = scene.part({ pivot: SHIP, axis: [0, 0, 1], swing: 0.09, beats: 6 });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(y) - 0.045, Math.abs(x) - 0.13 - y * 0.8, Math.abs(z) - 0.035) * 0.8, [0, 0, 0], 0.2), (_x, y) => (y > 0.015 ? gold : { mat: wood, tone: 1.2 }))
    .add(pole([0, 0.03, 0], [0, 0.27, 0], 0.012), wood)
    .add(shape((x, y, z) => Math.max(Math.abs(y - 0.15) - 0.085, Math.abs(x) - 0.1 + 0.02 * Math.cos(y * 20), Math.abs(z - 0.02 - 1.5 * (0.0072 - (y - 0.15) ** 2)) - 0.014) * 0.8, [0, 0.15, 0.02], 0.15), { mat: white, tone: 1.1 })
    .add(box(0.03, 0.275, 0, 0.035, 0.016, 0.008, 0.003), red), SHIP, { part: ship, size: 1.05 });
  const spill = scene.burst({ at: [SEA[0], SEA[1] - 0.12, SEA[2] + 0.08], count: 150, mat: [blue, blue, white], r: 0.05, speed: 0.8, gravity: 1.7, seconds: 1.8, spread: 0.7, wide: 0.3, way: [0, 0.15, 1] });

  // ── the mummy and its painted case ──
  const M: Vec3 = [-1.84, 0, -0.98];
  const turn = 0.62;
  const [mc, ms] = [Math.cos(turn), Math.sin(turn)];
  const local = (x: number, y: number, z: number): Vec3 => [M[0] + x * mc + z * ms, y, M[2] - x * ms + z * mc];
  const outline = (x: number, y: number) => {
    const half = y > 1.02 ? 0.17 * Math.sqrt(Math.max(0, 1 - ((y - 1.02) / 0.2) ** 2)) : y > 0.86 ? mix(0.25, 0.17, (y - 0.86) / 0.16) : mix(0.15, 0.25, clamp(y / 0.8, 0, 1));
    return Math.abs(x) - half;
  };
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(outline(x, y) - 0.05, Math.abs(y - 0.62) - 0.64, Math.abs(z + 0.02) - 0.13, -Math.max(outline(x, y) + 0.0, -0.09 - z, 0.07 - y)) * 0.6, [0, 0.62, 0], 0.76), (x, y, z) => (z < -0.06 && outline(x, y) < 0.0 ? { mat: navy, tone: 0.55 } : { mat: gold, tone: fract(y / 0.14) < 0.3 ? 0.7 : 0.98 })), M, { yaw: turn });
  const lid = scene.part({ pivot: local(-0.27, 0, 0.13) });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(outline(x, y) - 0.05, Math.abs(y - 0.62) - 0.64, Math.abs(z - 0.15) - 0.035) * 0.6, [0, 0.62, 0.15], 0.74), (x, y): Paint => {
    if (y > 0.98) {
      const face = flat(x / 0.1, (y - 1.07) / 0.115);
      if (face < 1) return Math.abs(Math.abs(x) - 0.042) < 0.02 && Math.abs(y - 1.09) < 0.016 ? black : { mat: gold, tone: 1.18 };
      return { mat: fract(y / 0.075) < 0.5 ? navy : gold, tone: 1 };
    }
    if (Math.abs(x) < 0.025 && y < 0.6) return { mat: gold, tone: 1.1 };
    if (Math.abs(y - 0.74 + Math.abs(x) * 0.5) < 0.05) return { mat: red, tone: 1.05 };
    return { mat: fract(y / 0.115) < 0.52 ? blue : gold, tone: 1 };
  }), M, { yaw: turn, part: lid });
  const mummy = scene.part({ pivot: local(0, 0, 0), axis: [mc, 0, -ms], shown: [ms * 0.78, 0, mc * 0.78] });
  scene.put(new Thing()
    .add(melted(0.03, capsule([-0.06, 0.05, 0], [-0.05, 0.36, 0], 0.052), capsule([0.06, 0.05, 0], [0.05, 0.36, 0], 0.052), ellipsoid(0, 0.55, 0, 0.115, 0.17, 0.075), sphere(0, 0.83, 0, 0.1)), (x, y, z): Paint => {
      if (z > 0.05 && Math.abs(y - 0.85) < 0.026 && Math.abs(x) < 0.07) return Math.abs(Math.abs(x) - 0.034) < 0.018 ? { mat: gold, tone: 1.3 } : black;
      return { mat: bone, tone: fract((y + x * 0.35 * Math.sin(y * 9)) / 0.07) < 0.28 ? 0.72 : 1.06 };
    })
    .add(together(capsule([-0.1, 0.66, 0.01], [-0.085, 0.63, 0.06], 0.034), capsule([0.1, 0.66, 0.01], [0.085, 0.63, 0.06], 0.034)), { mat: bone, tone: 0.98 }), [M[0], 0.07, M[2]], { yaw: turn, size: 0.98, part: mummy });

  // ── a knight, and who lives in its helmet ──
  const K: Vec3 = [1.86, 0, -0.98];
  const kyaw = 0.0;
  scene.add(box(K[0], 0.06, K[2], 0.26, 0.06, 0.24, 0.012), { mat: wood, tone: 1.05 });
  scene.put(new Thing()
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.075, 0.07, 0], [s * 0.08, 0.27, 0], 0.052), capsule([s * 0.08, 0.31, 0], [s * 0.07, 0.48, 0], 0.062), ellipsoid(s * 0.08, 0.03, 0.05, 0.05, 0.032, 0.09), sphere(s * 0.08, 0.29, 0.02, 0.054)])), (_x, y) => ({ mat: steel, tone: Math.abs(y - 0.29) < 0.05 ? 1.14 : 0.96 }))
    .add(melted(0.04, ellipsoid(0, 0.7, 0, 0.165, 0.19, 0.115), ellipsoid(0, 0.54, 0, 0.13, 0.07, 0.1)), (x, y, z) => (z > 0.08 && Math.abs(x) < 0.013 ? { mat: steel, tone: 0.6 } : Math.abs(y - 0.55) < 0.02 ? red : { mat: steel, tone: 1.02 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.19, 0.81, 0, 0.075, 0.07, 0.075))), { mat: steel, tone: 1.14 })
    .add(together(capsule([-0.21, 0.78, 0], [-0.25, 0.58, 0.05], 0.04), capsule([-0.25, 0.58, 0.05], [-0.27, 0.62, 0.17], 0.036), capsule([0.21, 0.78, 0], [0.24, 0.55, 0.02], 0.04)), { mat: steel, tone: 0.94 })
    .add(pole([-0.27, 0.0, 0.18], [-0.27, 1.42, 0.18], 0.018), wood)
    .add(shape((x, y, z) => Math.max(Math.abs(z - 0.18) - 0.016, flat(x + 0.17, y - 1.2) - 0.15, -x - 0.27, 0.11 - flat(x + 0.04, y - 1.2)) * 0.8, [-0.2, 1.2, 0.18], 0.18), { mat: steel, tone: 1.18 })
    .add(cone(-0.27, 1.5, 0.18, 0.034, 0.004, 0.1), { mat: steel, tone: 1.18 })
    // The helmet, open in front.
    .add(without(together(sphere(0, 1.0, 0, 0.125), cylinder(0, 0.9, 0, 0.1, 0.05)), box(0, 0.99, 0.13, 0.082, 0.075, 0.12)), (x, y, z) => ({ mat: steel, tone: Math.abs(x) < 0.083 && Math.abs(y - 0.99) < 0.076 && z > -0.02 && z < 0.1 ? 0.3 : 1.04 }))
    .add(melted(0.03, capsule([0, 1.12, 0], [-0.02, 1.26, -0.06], 0.032), capsule([-0.02, 1.26, -0.06], [-0.02, 1.2, -0.2], 0.04)), red), [K[0], 0.12, K[2]], { yaw: kyaw });
  const at = (x: number, y: number, z: number): Vec3 => [K[0] + x, 0.12 + y, K[2] + z];
  const visor = scene.part({ pivot: at(0, 1.03, 0), axis: [1, 0, 0] });
  scene.add(shape((x, y, z) => {
    const [u, v, w] = [x - K[0], y - 0.12 - 0.99, z - K[2]];
    return Math.max(Math.abs(Math.hypot(u, v * 0.9, w) - 0.132) - 0.016, 0.03 - w, Math.abs(v) - 0.085) * 0.8;
  }, at(0, 0.99, 0.08), 0.18), (_x, y) => (Math.abs(y - 0.12 - 1.015) < 0.017 ? black : { mat: steel, tone: fract(y / 0.05) < 0.3 ? 0.84 : 1.14 }), { part: visor });
  const mouse = scene.part({ pivot: at(0, 0.98, 0), axis: [0, 0, 1] });
  scene.put(new Thing().add(melted(0.02, sphere(0, 0, 0, 0.07), ellipsoid(0, -0.016, 0.062, 0.032, 0.027, 0.04)), grey).add(together(sphere(-0.054, 0.058, -0.005, 0.04), sphere(0.054, 0.058, -0.005, 0.04)), skin).add(sphere(0, -0.01, 0.092, 0.014), { mat: skin, tone: 0.8 }, { shadow: false }), at(0, 0.975, 0.015), { part: mouse });

  // ── an athlete in marble, and a discus that comes back ──
  const A: Vec3 = [-1.72, 0, 0.42];
  scene.add(together(box(A[0], 0.16, A[2], 0.2, 0.16, 0.2, 0.012), box(A[0], 0.33, A[2], 0.23, 0.03, 0.23, 0.01)), { mat: grey, tone: 1.05 });
  scene.put(new Thing()
    .add(melted(0.035, capsule([-0.03, 0.42, 0], [0.09, 0.27, 0.05], 0.058), capsule([0.09, 0.27, 0.05], [0.0, 0.06, 0.03], 0.044), capsule([0.02, 0.42, -0.02], [-0.05, 0.24, -0.08], 0.055), capsule([-0.05, 0.24, -0.08], [-0.17, 0.08, -0.1], 0.04), ellipsoid(0.0, 0.05, 0.06, 0.04, 0.03, 0.07)), marble)
    .add(melted(0.04, capsule([0, 0.45, 0], [0.09, 0.66, 0.03], 0.085), sphere(0.17, 0.78, 0.05, 0.075)), marble)
    .add(melted(0.02, capsule([0.05, 0.68, -0.05], [-0.12, 0.74, -0.1], 0.036), capsule([-0.12, 0.74, -0.1], [-0.27, 0.83, -0.06], 0.03), capsule([0.1, 0.66, 0.1], [0.13, 0.48, 0.12], 0.034), capsule([0.13, 0.48, 0.12], [0.08, 0.35, 0.08], 0.028)), marble)
    .add(ellipsoid(0.16, 0.815, 0.035, 0.08, 0.055, 0.075), { mat: marble, tone: 0.84 }), [A[0], 0.36, A[2]], { yaw: 0.35, size: 1.04 });
  const hand: Vec3 = [A[0] - 0.29, 0.36 + 0.9, A[2] + 0.04];
  const discus = scene.part({ pivot: hand, axis: [0.25, 1, 0] });
  scene.put(new Thing().add(tipped(ellipsoid(0, 0, 0, 0.105, 0.03, 0.105), [0, 0, 0], [1, 0, 0], 1.2), { mat: gold, tone: 1.05 }), hand, { part: discus });

  // ── a diamond as big as a fist, some red light, and a rope from the roof ──
  const D: Vec3 = [1.36, 0, 0.42];
  scene.add(together(box(D[0], 0.3, D[2], 0.17, 0.3, 0.17, 0.012), box(D[0], 0.62, D[2], 0.2, 0.03, 0.2, 0.01)), { mat: navy, tone: 1.02 });
  scene.add(ellipsoid(D[0], 0.67, D[2], 0.14, 0.045, 0.14), red);
  const gem = kit.mat("gem", { surface: "water", gain: 1.5, glow: 0.92 });
  scene.add(facets(D[0], 0.83, D[2], 0.135, 14, 5, 0.95), (x, y, z) => ({ mat: noise(x * 14, y * 14, z * 14) > 0.18 ? white : gem, tone: 1.08 }));
  scene.lamp([D[0], 0.85, D[2]], { reach: 0.7, power: 0.8, group: 1, halo: 0.5 });
  const posts: Vec3[] = [[D[0] - 0.42, 0, D[2] + 0.32], [D[0] + 0.42, 0, D[2] + 0.32], [D[0] - 0.42, 0, D[2] - 0.34], [D[0] + 0.42, 0, D[2] - 0.34]];
  for (const p of posts) scene.add(together(cylinder(p[0], 0.4, p[2], 0.026, 0.4, 0.008), cylinder(p[0], 0.02, p[2], 0.055, 0.02, 0.006)), { mat: steel, tone: 0.9 });
  for (const [a, b, y0, y1] of [[0, 1, 0.24, 0.24], [0, 1, 0.52, 0.52], [0, 1, 0.74, 0.74], [1, 3, 0.4, 0.4], [1, 3, 0.68, 0.68]] as const) for (let k = 0; k <= 34; k += 1) {
    const t = k / 34;
    scene.disc({ at: [mix(posts[a][0], posts[b][0], t), mix(y0, y1, t), mix(posts[a][2], posts[b][2], t)], faces: [0.3, 0.2, 1], r: 0.0135, mat: laser, light: [1, 1, 0, 0] });
  }
  const beam: Vec3 = [D[0], HIGH + 0.02, D[2]];
  scene.add(together(pole([D[0], beam[1], BACK], [D[0], beam[1], D[2] + 0.36], 0.036), pole([D[0], beam[1] - 0.42, BACK + 0.02], [D[0], beam[1], BACK + 0.55], 0.026)), { mat: steel, tone: 0.86 });
  scene.add(pole([D[0], beam[1], D[2]], [D[0], 1.02, D[2]], 0.012), { mat: bone, tone: 0.85 });
  const B: Vec3 = [D[0], 1.98, D[2] + 0.055];
  const thief = scene.part({ pivot: [B[0], B[1] + 0.3, B[2]], axis: [0, 0, 1], swing: 0.05, beats: 7 });
  scene.put(new Thing()
    .add(together(capsule([-0.04, 0.18, 0], [-0.075, 0.06, 0.03], 0.032), capsule([-0.075, 0.06, 0.03], [-0.04, 0.0, -0.04], 0.027), capsule([0.04, 0.18, 0], [0.08, 0.08, 0.03], 0.032), capsule([0.08, 0.08, 0.03], [0.03, 0.02, -0.04], 0.027)), navy)
    .add(melted(0.02, capsule([0, 0.2, 0], [0, 0.33, 0], 0.07), capsule([-0.06, 0.34, 0], [-0.03, 0.5, -0.05], 0.025), capsule([0.06, 0.34, 0], [0.03, 0.44, -0.05], 0.025)), (_x, y) => ({ mat: fract(y / 0.075) < 0.5 ? black : white, tone: 1.06 }))
    .add(sphere(0, 0.44, 0.01, 0.066), (_x, y, z) => (z > 0.02 && Math.abs(y - 0.445) < 0.02 ? black : skin))
    .add(ellipsoid(0, 0.475, 0, 0.07, 0.045, 0.07), black)
    .add(melted(0.02, sphere(0.09, 0.2, -0.09, 0.09), cone(0.07, 0.31, -0.07, 0.045, 0.02, 0.04)), { mat: wood, tone: 1.35 }), B, { yaw: 0.35, size: 1.05, part: thief });

  // ── a dodo that is not as extinct as they say ──
  const O: Vec3 = [0.32, 0, 0.66];
  const RING: Vec3 = [S[0], 0, S[2] + 0.03];
  scene.add(cylinder(O[0], 0.035, O[2], 0.19, 0.035, 0.01), { mat: wood, tone: 1.1 });
  const dodo = scene.part({ pivot: RING });
  scene.put(new Thing()
    .add(together(capsule([-0.045, 0.14, 0], [-0.05, 0.03, 0.02], 0.022), capsule([0.045, 0.14, 0], [0.05, 0.03, 0.02], 0.022), ellipsoid(-0.05, 0.016, 0.045, 0.034, 0.016, 0.05), ellipsoid(0.05, 0.016, 0.045, 0.034, 0.016, 0.05)), gold)
    .add(melted(0.05, ellipsoid(0, 0.23, -0.02, 0.13, 0.125, 0.16), capsule([0, 0.3, 0.09], [0, 0.42, 0.12], 0.05), sphere(0, 0.45, 0.13, 0.07)), (_x, y) => ({ mat: grey, tone: y < 0.18 ? 1.3 : 1 }))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.125, 0.24, -0.03, 0.03, 0.06, 0.09))), { mat: grey, tone: 0.76 })
    .add(together(sphere(0, 0.32, -0.18, 0.05), sphere(-0.03, 0.36, -0.2, 0.034), sphere(0.03, 0.36, -0.2, 0.034)), white)
    .add(melted(0.02, capsule([0, 0.445, 0.18], [0, 0.44, 0.27], 0.042), sphere(0, 0.415, 0.3, 0.04)), (_x, _y, z) => (z > 0.27 ? { mat: orange, tone: 0.9 } : { mat: gold, tone: 1.12 }))
    .add(together(sphere(-0.055, 0.475, 0.16, 0.018), sphere(0.055, 0.475, 0.16, 0.018)), black, { shadow: false }), [O[0], 0.07, O[2]], { yaw: 1.05, size: 0.98, part: dodo });

  // ── a very old vase, and a cat with an idea ──
  const V: Vec3 = [1.74, 0, 1.14];
  scene.add(together(box(V[0], 0.2, V[2], 0.13, 0.2, 0.13, 0.01), box(V[0], 0.42, V[2], 0.28, 0.026, 0.16, 0.008)), { mat: marble, tone: 0.95 });
  const vase = scene.part({ pivot: [V[0] + 0.12, 0.446, V[2]], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(lathe([0, 0, 0], [[0, 0.06], [0.03, 0.05], [0.17, 0.125], [0.27, 0.115], [0.35, 0.05], [0.42, 0.05], [0.46, 0.078]]), (x, y, z): Paint => {
      if (y > 0.4 || y < 0.03) return black;
      if (Math.abs(y - 0.2) < 0.05) return { mat: fract((Math.atan2(z, x) / TAU) * 9) < 0.4 ? black : orange, tone: 1 };
      return Math.abs(y - 0.29) < 0.014 || Math.abs(y - 0.12) < 0.012 ? black : { mat: orange, tone: 1.02 };
    })
    .add(together(...[-1, 1].map((s) => shape((x, y, z) => flat(flat(x - s * 0.085, (y - 0.33) * 0.8) - 0.055, z) - 0.016, [s * 0.085, 0.33, 0], 0.1))), black), [V[0] + 0.12, 0.446, V[2]], { part: vase });
  scene.put(kit.cat(white).add(sphere(0, 0.238, 0.105, 0.012), skin, { shadow: false }).add(together(sphere(-0.026, 0.262, 0.092, 0.011), sphere(0.026, 0.262, 0.092, 0.011)), black, { shadow: false }), [V[0] - 0.13, 0.446, V[2] + 0.02], { yaw: 0.6, size: 1.02 });

  // ── the guard, with a torch that lights the way ──
  const G: Vec3 = [-0.42, 0, 1.18];
  const guard = scene.part({ pivot: [G[0], 0, G[2]], axis: [0, 0, 1] });
  scene.put(person(kit, { coat: navy, legs: navy, skin, hat: "cap", hatMat: navy }).add(together(cylinder(0, 0.24, 0, 0.078, 0.012)), gold).add(sphere(0.03, 0.3, 0.06, 0.012), gold, { shadow: false }).add(capsule([0.07, 0.27, 0.02], [0.09, 0.22, 0.12], 0.024), navy).add(pole([0.09, 0.22, 0.11], [0.09, 0.22, 0.19], 0.018, 0.026), steel), G, { yaw: Math.PI / 2 - 0.15, size: 1.2, part: guard });
  const T: Vec3 = [G[0] + 0.24, 0.27, G[2] - 0.08];
  scene.lamp([T[0] + 0.8, 0.26, T[2] - 0.06], { reach: 0.85, power: 1.3, group: 1, part: guard });

  // ── the alarm bell, over the knight ──
  const Q: Vec3 = [1.9, 2.16, BACK + 0.06];
  scene.add(box(Q[0], Q[1], BACK + 0.02, 0.05, 0.05, 0.03, 0.006), { mat: steel, tone: 0.8 });
  const bell = scene.part({ pivot: Q, axis: [0, 0, 1] });
  scene.add(tipped(ellipsoid(Q[0], Q[1], Q[2] + 0.03, 0.13, 0.055, 0.13), [Q[0], Q[1], Q[2] + 0.03], [1, 0, 0], Math.PI / 2), (x, y) => ({ mat: red, tone: flat(x - Q[0], y - Q[1]) < 0.035 ? 1.4 : 1.08 }), { part: bell });
  const alarm = burstOf(scene, { speed: 0.01, gravity: 0, seconds: 0.8 }, Array.from({ length: 34 }, (_, k) => ({ at: [-W + 0.1 + k * 0.127, HIGH - 0.11, BACK + 0.05] as Vec3, faces: [0, 0.2, 1] as Vec3, r: k % 2 ? 0.05 : 0.085, mat: laser, start: 0 })));
  const rings = burstOf(scene, { speed: 0.02, gravity: 0, seconds: 0.7 }, [0.24, 0.33].flatMap((r, j) => Array.from({ length: 30 }, (_, k) => ({ at: [Q[0] + Math.cos((k / 30) * TAU) * r, Q[1] + Math.sin((k / 30) * TAU) * r, Q[2] + 0.06] as Vec3, faces: [0, 0, 1] as Vec3, r: 0.024, mat: white, start: j }))));
  const dust = scene.burst({ at: P(0.05, 0.2, 0.1), count: 90, mat: [kit.mat("mist"), bone], r: 0.05, speed: 0.9, gravity: 0.35, seconds: 1.7, spread: 1.4, wide: 0.5 });
  const puff = scene.burst({ at: local(0, 0.4, 0.4), count: 46, mat: kit.mat("mist"), r: 0.05, speed: 0.5, gravity: 0.1, seconds: 1.6, spread: 1.4, wide: 0.16 });

  // ── what a touch does ──
  const apart = 4.4;
  scene.spot("Nudge the priceless vase", [V[0] + 0.12, 0.68, V[2]], 0.21, act.swing(vase, 1.1, { turn: 0.36 }), act.swing(vase, 1.0, { turn: -0.24, after: 1.0 }), act.swing(vase, 0.9, { turn: 0.13, after: 1.9 }));
  scene.spot("Send the guard on rounds", [G[0], 0.28, G[2]], 0.26, act.go(guard, 9, { move: [1.35, 0, 0.02] }), ...[0, 0.42, 0.84, 1.26, 1.68, 2.1, 2.52, 2.94].map((t) => act.hop(guard, 0.42, 0.03, { after: t })), ...[0, 0.42, 0.84, 1.26, 1.68, 2.1, 2.52, 2.94].map((t) => act.hop(guard, 0.42, 0.03, { after: 5.58 + t })));
  scene.spot("Race the dodo round the hall", [O[0], 0.32, O[2]], 0.25, act.spin(dodo, 4.6, -1), ...Array.from({ length: 13 }, (_, k) => act.hop(dodo, 0.34, 0.07, { after: k * 0.345 })));
  scene.spot("Throw the athlete's discus", [A[0] + 0.02, 0.86, A[2]], 0.34, act.go(discus, 3.4, { move: [3.4, 0.35, 0.75], turn: 12.57 }), act.bow(discus, 1.3, [0, 0.2, 0]), act.bow(discus, 1.3, [0, 0.2, 0], 2.1));
  scene.spot("Wake the mummy in its case", local(0, 0.72, 0.18), 0.34, act.go(lid, 6.4, { turn: -1.95 }), act.go(mummy, 5.2, { move: [ms * 0.78, 0, mc * 0.78], after: 0.6 }), act.swing(mummy, 1.6, { turn: 0.16, after: 2.4 }), act.burst(puff, 0.5));
  scene.spot("Greet the duke in the frame", [DUKE[0], DUKE[1] + 0.05, DUKE[2]], 0.33, act.go(hat, 2.2, { move: [0.1, 0.34, 0.05], turn: -0.5 }));
  scene.spot("Spill the sea from its painting", [SEA[0] + 0.05, SEA[1] - 0.05, SEA[2]], 0.38, act.burst(spill, 0.1), act.burst(spill, 1.95), act.go(ship, 6, { move: [0.5, -0.08, 0.85] }), act.swing(ship, 3, { turn: 0.3, after: 1.4 }));
  scene.spot("Open the knight's visor", at(0, 1.0, 0.1), 0.2, act.go(visor, 3.8, { turn: -1.25 }), act.go(mouse, 2.3, { move: [0, 0.0, 0.1], after: 0.75 }), act.hop(mouse, 0.5, 0.02, { after: 1.4, turn: 0.3 }), act.hop(mouse, 0.5, 0.02, { after: 1.95, turn: -0.3 }));
  scene.spot("Set off the alarm", [Q[0], Q[1], Q[2]], 0.18, ...[0, 0.45, 0.9, 1.35, 1.8, 2.25].map((t, i) => act.swing(bell, 0.44, { turn: i % 2 ? 0.3 : -0.3, after: t })), ...[0, 0.85, 1.7].flatMap((t) => [act.burst(alarm, t), act.burst(rings, t)]), act.hop(guard, 0.5, 0.14, { after: 0.3 }), act.bow(thief, 2.4, [0, 0.34, 0], 0.2));
  scene.spot("Lower the burglar on the rope", [B[0], B[1] + 0.28, B[2]], 0.28, act.go(thief, 7, { move: [0, -0.92, 0] }), act.swing(thief, 1.6, { turn: 0.18, after: 2.6 }));
  scene.spot("Rattle the dinosaur's bones", P(0.1, 1.05, 0.12), 0.46,
    act.swing(skull, 0.6, { turn: 0.12 }), act.swing(tail, 0.6, { turn: 0.2 }),
    act.go(skull, apart, { move: [0.12, -1.22, 0.32], turn: -0.75, after: 0.45 }), act.go(ribs, apart, { move: [-0.05, -0.7, 0.1], turn: 0.32, after: 0.3 }), act.go(tail, apart, { move: [-0.05, -0.76, 0.12], turn: -0.12, after: 0.2 }), act.go(legs, apart, { move: [0.02, -0.02, 0], turn: 0.5, after: 0.3 }), act.burst(dust, 1.5));
  scene.spot("Switch the lamps over the pictures", [DUKE[0], DUKE[1] + 0.52, DUKE[2] + 0.12], 0.17, act.lamps(0));
  return scene;
}
