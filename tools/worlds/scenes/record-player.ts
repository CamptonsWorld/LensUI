import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { comes, lathe, person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function recordPlayer(): Scene {
  const scene = new Scene("record-player", "Record player", { rock: "#A39084", grass: "#6FAF62", wall: "#F7E8CE", roof: "#EA7F45", wood: "#A96A42", water: "#4FA9C4", light: "#FFCB62", pine: "#38364C", cloth: "#DE4438", bloom: "#F4A59A", metal: "#B4B2BC", snow: "#FFFBF2" });
  scene.about = "A sunny sideboard where small people dance on the record while it plays.";
  scene.words = "vinyl turntable retro disco party seventies headphones";
  scene.view = { yaw: 0.36, pitch: 0.46, distance: 17, target: [0, 0.45, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.62, 0.6];
  scene.sky = skyLike("nature-afternoon-wall", { handles: [{ x: 0.7, y: 0.4 }], params: { a: 0.3, b: 1, c: 0.7 }, stops: ["#5E4632", "#96724E", "#CFA377", "#F6D9B2", "#FFF8EC"] });
  const kit = new Kit(scene, 2609);
  const [wood, white, cream, vinyl, red, teal, yellow, black, metal, orange, pink, leaf] = [kit.mat("wood"), kit.mat("white"), kit.mat("wall"), kit.mat("pine", { gain: 0.62, grain: 0.03 }), kit.mat("cloth"), kit.mat("water"), kit.mat("brass", { gain: 0.98 }), kit.mat("black"), kit.mat("metal", { gain: 1.2 }), kit.mat("roof"), kit.mat("bloom"), kit.mat("leaf")];

  // ── the sideboard: a slab of oak with two drawers ──
  const [W, D] = [2.72, 1.92];
  scene.add(box(0, -0.3, 0, W, 0.3, D, 0.05), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: wood, tone: 1.0 + 0.09 * Math.sin(z * 30 + 5 * noise(x * 0.7, 1, z * 1.6)) + 0.06 * noise(x * 2, 1, z * 12) };
    if (nz > 0.5 && y < -0.09 && y > -0.53) { const u = Math.abs(Math.abs(x) - W / 2) - W / 2 + 0.1; if (Math.abs(u) < 0.014 || Math.abs(Math.abs(y + 0.31) - 0.2) < 0.012) return { mat: wood, tone: 0.55 }; if (flat(Math.abs(x) - W / 2, y + 0.31) < 0.05) return yellow; }
    return { mat: wood, tone: 0.86 + 0.07 * Math.sin(y * 40 + 4 * noise(x, y * 2, z)) };
  });

  // ── the player: a red case, a heavy plate, the record ──
  const P: Vec3 = [-0.25, 0, 0.12];
  const [pw, pd, ph] = [1.32, 1.08, 0.15];
  scene.add(box(P[0], ph + 0.03, P[2], pw, ph, pd, 0.06), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: red, tone: 1 } : Math.abs(y - 0.17) < 0.028 ? cream : { mat: red, tone: 0.92 + 0.04 * noise(x * 3, y, z * 3) }));
  scene.add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => cylinder(P[0] + x * (pw - 0.18), 0.02, P[2] + z * (pd - 0.18), 0.09, 0.03, 0.01)))), black);
  const top = ph * 2 + 0.03;
  const C: Vec3 = [P[0] - 0.26, top + 0.07, P[2]];
  const RECORD = 0.96;
  const record = scene.part({ pivot: C, turns: 2 });
  scene.add(cylinder(C[0], top + 0.03, C[2], RECORD + 0.05, 0.035, 0.01), (x, y, z, _nx, ny) => (ny > 0.5 ? { mat: metal, tone: 0.8 } : fract((Math.atan2(z - C[2], x - C[0]) / 6.2832) * 64) < 0.5 && Math.abs(y - top - 0.03) < 0.018 ? white : { mat: metal, tone: 0.9 }), { part: record });
  scene.add(cylinder(C[0], C[1] + 0.012, C[2], RECORD, 0.016, 0.004), (x, _y, z, _nx, ny) => {
    const [r, a] = [flat(x - C[0], z - C[2]), Math.atan2(z - C[2], x - C[0])];
    if (ny < 0.5) return vinyl;
    if (r < 0.32) return r > 0.285 ? cream : fract((a / 6.2832) * 6) < 0.5 ? orange : yellow;
    // Grooves, and the two bright wedges that light makes on a record.
    const shine = Math.max(0, Math.cos(a * 2 - 0.6)) ** 14;
    return { mat: vinyl, tone: (fract(r / 0.075) < 0.3 ? 0.72 : 1.05) + 1.5 * shine };
  }, { part: record });

  // ── who dances: four pairs on the grooves and a mirror ball over the middle ──
  const floor = C[1] + 0.03;
  const crews = [0, 1].map(() => scene.part({ pivot: [C[0], floor, C[2]], turns: 2, move: [0, 0.022, 0], beats: 12, near: { reach: 0.62, at: [C[0], floor + 0.2, C[2]], move: [0, 0.1, 0] } }));
  const coats = [red, teal, yellow, pink, leaf, orange, white, teal];
  for (let i = 0; i < 8; i++) {
    const pair = Math.floor(i / 2);
    const a = (pair / 4) * 6.2832 + (i % 2 ? 0.17 : -0.17);
    const r = 0.67;
    const t = person(kit, { coat: coats[i], legs: i % 3 ? "pine" : "wall", hat: "none", wave: true });
    t.add(i % 2 ? melted(0.02, ellipsoid(0, 0.4, -0.012, 0.064, 0.044, 0.062), ellipsoid(0, 0.33, -0.045, 0.05, 0.075, 0.026)) : ellipsoid(0, 0.408, -0.008, 0.062, 0.036, 0.06), [kit.mat("dark"), orange, black, yellow][(i + pair) % 4]);
    if (i % 2) t.add(cone(0, 0.13, 0, 0.12, 0.055, 0.055), coats[i]);
    scene.put(t, [C[0] + Math.cos(a) * r, floor, C[2] + Math.sin(a) * r], { yaw: -a + (i % 2 ? Math.PI : 0), size: 1.05, part: crews[pair % 2] });
  }
  const B: Vec3 = [C[0], floor + 0.92, C[2]];
  scene.add(pole([C[0], C[1], C[2]], [C[0], B[1] - 0.12, C[2]], 0.02), metal);
  const mirror = scene.part({ pivot: B, turns: -3, near: { reach: 0.34, turn: 0.9 } });
  scene.add(sphere(...B, 0.17), (x, y, z) => { const [u, v] = [Math.floor(((Math.atan2(z - B[2], x - B[0]) + Math.PI) / 6.2832) * 16), Math.floor((y - B[1]) / 0.052)]; const s = shadeOf(u, v); return s > 0.82 ? { mat: white, tone: 1.3 } : s > 0.68 ? { mat: pink, tone: 1.2 } : s > 0.56 ? { mat: teal, tone: 1.2 } : { mat: metal, tone: 0.65 + 0.7 * s }; }, { part: mirror });

  // ── the arm, resting on the record, with a weight behind it ──
  const A: Vec3 = [P[0] + 1.02, top + 0.2, P[2] - 0.68];
  scene.add(together(cylinder(A[0], top + 0.03, A[2], 0.17, 0.035, 0.012), pole([A[0], top, A[2]], [A[0], A[1] + 0.02, A[2]], 0.05)), { mat: metal, tone: 0.9 });
  const arm = scene.part({ pivot: A, axis: [0, 1, 0], swing: 0.012, beats: 6, near: { reach: 0.3, at: [C[0] + 0.6, C[1] + 0.09, C[2] + 0.38], move: [0, 0.05, 0], stays: 0.6 } });
  const N: Vec3 = [C[0] + 0.6, C[1] + 0.09, C[2] + 0.38];
  const elbow: Vec3 = [A[0] - 0.1, A[1] + 0.05, A[2] + 0.72];
  scene.add(together(capsule(A, elbow, 0.024), capsule(elbow, [N[0] + 0.05, N[1] + 0.03, N[2] - 0.04], 0.022)), { mat: metal, tone: 1.25 }, { part: arm });
  scene.add(tipped(box(N[0], N[1], N[2], 0.05, 0.028, 0.09, 0.01), N, [0, 1, 0], -0.75), { mat: black, tone: 1.2 }, { part: arm });
  scene.add(tipped(cylinder(A[0] + 0.02, A[1], A[2] - 0.2, 0.072, 0.07, 0.012), [A[0] + 0.02, A[1], A[2] - 0.2], [1, 0, 0], Math.PI / 2), { mat: metal, tone: 0.7 }, { part: arm });
  // Knobs and a lamp along the right edge.
  const K: Vec3 = [P[0] + 1.06, top + 0.05, P[2] + 0.72];
  const knob = scene.part({ pivot: K, near: { reach: 0.24, turn: 0.8 } });
  scene.add(cylinder(K[0], K[1], K[2], 0.12, 0.055, 0.02), (x, _y, z, _nx, ny) => (ny > 0.5 && Math.abs(x - K[0]) < 0.018 && z < K[2] ? red : { mat: cream, tone: fract((Math.atan2(z - K[2], x - K[0]) / 6.2832) * 20) < 0.4 && ny < 0.5 ? 0.75 : 1.05 }), { part: knob });
  for (const [z, m] of [[0.4, yellow], [0.24, teal]] as const) scene.add(cylinder(K[0], top + 0.025, P[2] + z, 0.05, 0.028, 0.01), m);

  // ── two speakers whose cones jump, one with a cat asleep on top ──
  const speaker = (at: Vec3, yaw: number, tall: number) => {
    const cones = scene.part({ pivot: at, move: [Math.sin(yaw) * 0.018, 0, Math.cos(yaw) * 0.018], beats: 12 });
    const face = (r: number, y: number, mat: Paint, ring0: number): Thing => new Thing().add(shape((x, Y, z) => { const q = flat(x, Y - y); return Math.max(q - r, Math.abs(z - 0.265 + 0.09 * (1 - q / r)) - 0.022); }, [0, y, 0.24], r * 1.1), (x, Y) => (flat(x, Y - y) < r * 0.36 ? { mat: yellow, tone: 1 } : flat(x, Y - y) > r * ring0 ? { mat: black, tone: 1.6 } : mat));
    scene.put(new Thing().add(without(box(0, tall / 2, 0, 0.34, tall / 2, 0.26, 0.02), tipped(cylinder(0, tall * 0.34, 0.26, 0.23, 0.12), [0, tall * 0.34, 0.26], [1, 0, 0], Math.PI / 2), tipped(cylinder(0, tall * 0.76, 0.26, 0.12, 0.12), [0, tall * 0.76, 0.26], [1, 0, 0], Math.PI / 2)), (x, y, z) => (z > 0.24 ? { mat: cream, tone: 0.95 } : { mat: wood, tone: 0.8 + 0.08 * Math.sin(y * 30 + 3 * noise(x, y, z * 3)) })), at, { yaw });
    scene.put(face(0.22, tall * 0.34, { mat: orange, tone: 1 }, 0.86).with(face(0.11, tall * 0.76, { mat: orange, tone: 1.05 }, 0.8)), at, { yaw, part: cones });
    return cones;
  };
  const S1: Vec3 = [-2.22, 0, -1.12];
  const S2: Vec3 = [1.72, 0, -1.32];
  const thumps = [speaker(S1, 0.45, 1.12), speaker(S2, -0.1, 1.12)];
  const nap = scene.part({ pivot: [S2[0], 1.14, S2[2]], move: [0, 0.008, 0], beats: 2 });
  scene.put(kit.cat("white", { curled: true }), [S2[0], 1.12, S2[2] + 0.02], { yaw: 0.3, size: 1.45, part: nap });

  // ── a crate of records. One comes up to show itself ──
  const R: Vec3 = [1.98, 0, 0.18];
  scene.put(new Thing().add(without(box(0, 0.2, 0, 0.42, 0.2, 0.3, 0.01), box(0, 0.26, 0, 0.385, 0.22, 0.265)), (_x, y) => ({ mat: wood, tone: fract(y / 0.135) < 0.14 ? 0.5 : 1.12 })), R, { yaw: -0.16 });
  const covers: ((u: number, v: number) => Paint)[] = [
    (u, v) => (flat(u, v - 0.05) < 0.17 ? yellow : v < -0.05 + 0.05 * Math.sin(u * 16) ? { mat: teal, tone: 0.9 } : orange),
    (u, v) => (fract((u + v + 3) / 0.16) < 0.5 ? white : red),
    (u, v) => (Math.abs(flat(u, v) - 0.2) < 0.045 || Math.abs(flat(u, v) - 0.08) < 0.04 ? pink : { mat: vinyl, tone: 1.4 }),
    (u, v) => (Math.abs(u) < 0.05 + 0.1 * Math.max(0, 0.15 - Math.abs(v - 0.1)) || (Math.abs(v + 0.18) < 0.03 && Math.abs(u) < 0.2) ? cream : leaf),
  ];
  const sleeve = (n: number): Thing => new Thing().add(box(0, 0.36, 0, 0.36, 0.34, 0.016, 0.004), (x, y, z) => (Math.abs(z) > 0.008 ? covers[n % 4](x, y - 0.36) : cream));
  for (let i = 0; i < 6; i++) if (i !== 4) { const z = -0.2 + i * 0.082; scene.put(sleeve(i), [R[0] + z * Math.sin(-0.16), 0.03 + 0.03 * (i % 2), R[2] + z * Math.cos(-0.16)], { yaw: -0.16 }); }
  const pick: Vec3 = [R[0] + 0.128 * Math.sin(-0.16), 0.02, R[2] + 0.128 * Math.cos(-0.16)];
  const chosen = scene.part({ pivot: [pick[0], 0.4, pick[2]], near: { reach: 0.42, at: [R[0], 0.55, R[2]], move: [0, 0.17, 0], stays: 0.8 } });
  scene.put(sleeve(2), pick, { yaw: -0.16, part: chosen });

  // ── headphones, a mug, a plant, a pair of tapes ──
  const H: Vec3 = [1.3, 0, 1.36];
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.hypot(flat(x, z * 0.92) - 0.3, y - 0.07) - 0.034, z - 0.05), [0, 0.07, -0.1], 0.42), black).add(together(...[-1, 1].map((s) => melted(0.02, tipped(cylinder(s * 0.27, 0.1, 0.1, 0.12, 0.05, 0.02), [s * 0.27, 0.1, 0.1], [0, 0, 1], Math.PI / 2)))), (x) => (Math.abs(x) > 0.29 ? { mat: red, tone: 1.05 } : black)), H, { yaw: 0.35, size: 1.05 });
  const cord: Vec3[] = Array.from({ length: 60 }, (_, i) => [H[0] + 0.24 - i * 0.006 + 0.09 * Math.sin(i * 0.33), 0.02, H[2] + 0.12 + i * 0.006 + 0.05 * Math.cos(i * 0.33)]);
  for (const at of cord) scene.disc({ at, faces: [0, 1, 0], r: 0.022, mat: black, tone: 1.4 });
  const M: Vec3 = [-2.18, 0, 0.98];
  scene.put(new Thing().add(without(lathe([0, 0, 0], [[0, 0.12], [0.03, 0.15], [0.3, 0.15]]), cylinder(0, 0.22, 0, 0.122, 0.16)), (_x, y) => (Math.abs(y - 0.17) < 0.045 ? orange : white)).add(cylinder(0, 0.25, 0, 0.125, 0.01), { mat: kit.mat("dark"), tone: 0.9 }).add(tipped(ring(0.19, 0.16, 0, 0.066, 0.02), [0.19, 0.16, 0], [1, 0, 0], Math.PI / 2), white).with(kit.steam(40, 0.05), [0, 0.3, 0]), M, { yaw: 0.6 });
  const G: Vec3 = [0.55, 0, -1.55];
  scene.add(lathe(G, [[0, 0.16], [0.3, 0.23], [0.34, 0.23]]), (_x, y) => (Math.abs(y - 0.2) < 0.03 ? white : { mat: teal, tone: 1 }));
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4;
    const long = 0.55 + 0.3 * shadeOf(i, 2);
    const lift = 0.95 + 0.4 * shadeOf(i, 4);
    for (let k = 0; k <= 22; k++) { const u = k / 22; const y = 0.32 + long * (lift * u - 0.42 * u * u); const out = 0.05 + long * 0.62 * u ** 1.3; for (const s of [-1, 0, 1]) { const w = s * 0.062 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.9)); for (const f of [-1, 1]) scene.disc({ at: [G[0] + Math.cos(a) * out - Math.sin(a) * w, y - Math.abs(s) * 0.012, G[2] + Math.sin(a) * out + Math.cos(a) * w], faces: [-Math.cos(a) * 0.6 * f, 0.7 * f, -Math.sin(a) * 0.6 * f], r: 0.029, mat: s === 0 ? kit.mat("bamboo", { surface: "grass", gain: 1.35, grain: 0.1 }) : leaf, moves: DISC.sway, start: 0.1 + u * 0.35, tone: 0.8 + 0.3 * u }); } }
  }
  for (const [x, z, a, m] of [[-1.55, 1.52, 0.4, teal]] as const) scene.put(new Thing().add(box(0, 0.035, 0, 0.21, 0.032, 0.135, 0.01), (X, _y, Z, _nx, ny) => (ny < 0.5 ? m : Math.abs(Z) < 0.045 && Math.abs(X) < 0.13 ? (flat(Math.abs(X) - 0.07, Z) < 0.03 ? white : black) : Z < -0.075 ? cream : m)), [x, 0, z], { yaw: a });

  // The yellow tape has got up, and dances over to whoever points.
  const YELLOW: Vec3 = [-0.75, 0, 1.6];
  const sunny = kit.mat("sunny", { surface: "light", gain: 1.12, glow: 0.5 });
  const tape = new Thing()
    .add(box(0, 0.33, 0, 0.21, 0.14, 0.034, 0.014), { mat: sunny, tone: 1 })
    .add(box(0, 0.36, 0.03, 0.165, 0.074, 0.014, 0.006), red)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.08, 0.362, 0.046, 0.056, 0.056, 0.016))), white, { shadow: false })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.074, 0.356, 0.062, 0.025, 0.027, 0.012))), black, { shadow: false })
    .add(together(capsule([-0.05, 0.25, 0.04], [0, 0.232, 0.04], 0.013), capsule([0, 0.232, 0.04], [0.05, 0.25, 0.04], 0.013)), black, { shadow: false })
    .add(together(...[-1, 1].map((s) => capsule([s * 0.08, 0.2, 0], [s * 0.085, 0.05, 0.01], 0.019))), black)
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.09, 0.03, 0.035, 0.042, 0.03, 0.066))), red)
    .add(together(capsule([-0.21, 0.33, 0], [-0.3, 0.24, 0.02], 0.018), capsule([0.21, 0.33, 0], [0.3, 0.44, 0.02], 0.018)), black)
    .add(together(sphere(-0.31, 0.225, 0.025, 0.034), sphere(0.31, 0.46, 0.025, 0.034)), white);
  const { who: dancer } = comes(scene, tape, YELLOW, { yaw: scene.view.yaw, size: 1.35, turns: false, waddles: [0.15, 0.28], from: [-1.2, 0, 1.52], to: [0.82, 0, 1.68], speed: 1.05, strolls: 7 });

  const notes = [kit.mat("note", { surface: "cloth", gain: 1.1, glow: 0.4, soft: true }), kit.mat("note blue", { surface: "water", gain: 1.1, glow: 0.4, soft: true }), kit.mat("note gold", { surface: "light", gain: 1.1, glow: 0.4, soft: true })];
  const tune = (at: Vec3, count: number, speed = 0.75) => scene.burst({ at, count, mat: notes, r: 0.044, speed, gravity: -0.16, seconds: 2, spread: 0.7, wide: 0.12, light: [1, 1, 0, 0] });
  const [song, left, right] = [tune([N[0], N[1] + 0.1, N[2]], 22), tune([S1[0] + 0.2, 0.7, S1[2] + 0.4], 26, 0.9), tune([S2[0], 0.7, S2[2] + 0.4], 26, 0.9)];
  const purr = scene.burst({ at: [S2[0] + 0.05, 1.42, S2[2] + 0.1], count: 14, mat: [kit.mat("heart", { surface: "cloth", gain: 1.3, glow: 0.5, soft: true }), notes[0]], r: 0.04, speed: 0.6, gravity: -0.12, seconds: 1.7, spread: 0.7, light: [1, 1, 0, 0] });
  const rays = scene.burst({ at: B, count: 130, mat: [kit.mat("ray", { surface: "snow", gain: 1.2, glow: 0.9, soft: true }), notes[2], notes[1]], r: 0.034, speed: 1.0, gravity: 0, seconds: 1.4, ball: true, wide: 0.12, light: [1, 1, 0, 0] });
  scene.spot("Lift the needle", [N[0] + 0.05, N[1] + 0.05, N[2]], 0.3, act.flip(arm, 1.4, { turn: 0.62 }), act.bow(arm, 1.4, [0, 0.14, 0]), act.burst(song, 1.2));
  scene.spot("Scratch the record", [C[0] - 0.5, C[1] + 0.05, C[2] + 0.62], 0.32, act.swing(record, 1.2, { turn: 0.7 }), ...crews.map((c) => act.swing(c, 1.2, { turn: 0.7 })), act.burst(song), act.burst(song, 0.5));
  scene.spot("Make the dancers jump", [C[0] + 0.1, floor + 0.35, C[2] - 0.4], 0.42, act.hop(crews[0], 0.55, 0.32), act.hop(crews[1], 0.55, 0.32, { after: 0.28 }), act.hop(crews[0], 0.55, 0.32, { after: 0.62 }), act.hop(crews[1], 0.55, 0.32, { after: 0.9 }));
  scene.spot("Spin the mirror ball", B, 0.28, act.spin(mirror, 3.2, -5), act.burst(rays), act.burst(rays, 0.9));
  scene.spot("Turn up the music", [K[0], K[1] + 0.04, K[2]], 0.24, act.spin(knob, 1, 1), ...thumps.map((t) => act.swing(t, 2, { move: [0.03, 0, 0.09] })), act.burst(left), act.burst(right, 0.2), act.burst(left, 0.8), act.burst(right, 1.0));
  scene.spot("Pick a record", [R[0], 0.55, R[2]], 0.42, act.go(chosen, 4, { move: [0, 0.62, 0], turn: 0.4 }));
  scene.spot("Spin the tape on its heel", { who: dancer, at: [YELLOW[0], 0.4, YELLOW[2]] }, 0.28, act.spin({ who: dancer, along: [0, 1, 0] }, 1.5, 3), act.hop({ who: dancer }, 0.5, 0.2, { after: 1.5 }));
  scene.spot("Stroke the cat", [S2[0], 1.28, S2[2]], 0.3, act.swing(nap, 1.6, { move: [0, 0.045, 0] }), act.burst(purr), act.burst(purr, 0.7));
  return scene;
}
