import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person, tent } from "../extras";
import { leaper } from "../animals";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

export function lakeCamp(): Scene {
  const scene = new Scene("lake-camp", "Camp by the lake", { rock: "#5F6478", grass: "#4E7F52", wall: "#EADCC0", roof: "#E07A3C", wood: "#7E5238", water: "#2E6FA0", light: "#FFC55C", pine: "#235348", cloth: "#D2453C", bloom: "#B9D86A", metal: "#8D9AB4", snow: "#F0F4FF" });
  scene.about = "A tent, a fire and marshmallows, and a bear who has noticed the marshmallows.";
  scene.words = "camping campfire forest woods stars moon summer";
  scene.view = { yaw: 0.38, pitch: 0.34, distance: 17, target: [0, 0.42, 0] };
  scene.light = "night";
  scene.key = [-0.55, 0.55, 0.45];
  scene.sky = skyLike("nature-moon-sea", { handles: [{ x: 0.16, y: 0.5 }], params: { a: 0.3, b: 0.7, c: 0.8 }, stops: ["#060B1E", "#0E2242", "#1E4A6E", "#5D8FA8", "#E8E2C0"], brightness: 0.8 });
  const kit = new Kit(scene, 77);
  const [wood, dark, white, red, brass, water, lit] = [kit.mat("wood"), kit.mat("dark"), kit.mat("white"), kit.mat("cloth"), kit.mat("brass"), kit.mat("water"), kit.mat("lit")];

  // ── the shore, and the lake in front of it ──
  const shore = (x: number) => 0.42 + 0.22 * Math.sin(x * 1.1 + 0.6) + 0.07 * noise(x * 2.2, 2, 5);
  const LAKE = -0.06;
  const { edge, ground } = kit.island({ r: 2.5, seed: 21, uneven: 0.55, deep: 0.75, hang: false, hill: (x, z) => { const out = z - shore(x); return out > 0 ? -0.3 * clamp(out / 0.45, 0, 1) - 0.02 : 0.05 * clamp(-out / 0.5, 0, 1) + 0.26 * clamp((-z - 1.1) / 0.8, 0, 1); }, paint: (x, z) => (z > shore(x) - 0.13 ? { mat: kit.mat("sand"), tone: 0.86 + 0.14 * noise(x * 8, 1, z * 8) } : { mat: kit.mat("grass"), tone: 0.84 + 0.2 * noise(x * 2.2, 4, z * 2.2) + 0.12 * noise(x * 8, 2, z * 8) }) });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];
  scene.add(shape((x, y, z) => Math.max(Math.abs(y - LAKE + 0.07) - 0.07, flat(x, z) - edge(x, z) - 0.03, shore(x) - 0.03 - z) * 0.8, [0, LAKE, 1.2], 2.9), (x, _y, z) => { const near = z - shore(x); const ripple = Math.sin(z * 13 + 2.5 * noise(x * 1.5, 1, z * 1.5)); return near < 0.07 ? { mat: kit.mat("foam"), tone: 0.9 } : { mat: water, tone: 0.82 + 0.16 * ripple + 0.12 * clamp(1 - near, 0, 1) }; });
  // The Moon's path on the water.
  for (let i = 0; i < 150; i++) { const z = mix(0.75, 2.25, kit.rnd()); const x = -1.42 + (kit.rnd() - 0.5) * (0.24 + 0.3 * (z - 0.6)); if (flat(x, z) < edge(x, z) - 0.12) scene.disc({ at: [x, LAKE + 0.012, z], faces: [0, 1, 0], r: 0.022 + 0.02 * kit.rnd(), mat: white, moves: DISC.glint, start: kit.rnd(), light: [1, 1, 0, 0] }); }

  // It spills over in front.
  scene.air.fall = [0.12, 1.25, 10];
  for (let i = 0; i < 460; i++) { const a = -0.62 + 0.36 * kit.rnd(); const r = edge(Math.sin(a), Math.cos(a)) + 0.03; scene.disc({ at: [Math.sin(a) * r, LAKE - 0.03, Math.cos(a) * r], faces: [Math.sin(a), 0.25, Math.cos(a)], r: 0.02 + 0.014 * kit.rnd(), mat: [water, kit.mat("splash"), kit.mat("foam")][i % 3], moves: DISC.fall, start: kit.rnd() }); }

  // ── the wood behind ──
  for (const [x, z, h] of [[-2.05, -0.95, 1.5], [-1.5, -1.6, 1.85], [-0.75, -1.95, 1.65], [0.05, -1.8, 2.05], [0.8, -1.95, 1.7], [1.5, -1.55, 1.95], [2.1, -0.85, 1.45], [-2.3, -0.2, 1.1]] as const) scene.put(kit.pine(h, h * 0.25), here(x, z, -0.03));
  for (const [x, z] of [[-1.05, -1.35], [1.1, -1.3], [2.2, -0.25], [-2.2, 0.1]] as const) scene.put(kit.bush(0.14, "pine"), here(x, z));

  // ── the fire, with logs to sit on ──
  const F: Vec3 = here(0.28, -0.32);
  scene.put(kit.campfire(), F, { size: 1.05 });
  scene.add(ring(F[0], F[1] + 0.02, F[2], 0.21, 0.045), (x, y, z) => ({ mat: kit.mat("stone"), tone: fract(Math.atan2(z - F[2], x - F[0]) / 0.571) < 0.2 ? 0.5 : 0.9 + 0.1 * noise(x * 9, y * 9, z * 9) }));
  const flare = scene.burst({ at: [F[0], F[1] + 0.2, F[2]], count: 110, mat: [kit.mat("ember"), kit.mat("fire"), kit.mat("glow")], r: 0.03, speed: 1.7, gravity: 0.35, seconds: 1.8, spread: 0.35, wide: 0.07, light: [1, 1, 0, 1] });
  for (const [x, z, yaw] of [[-0.38, -0.5, 1.25], [0.92, -0.42, 1.75]] as const) scene.add(capsule([x - Math.cos(yaw) * 0.24, F[1] + 0.07, z - Math.sin(yaw) * 0.24], [x + Math.cos(yaw) * 0.24, F[1] + 0.07, z + Math.sin(yaw) * 0.24], 0.075), (_x, y) => ({ mat: wood, tone: 0.8 + 0.3 * fract(y / 0.05) }));

  // Someone with a guitar, and someone with a stick.
  const player = scene.part({ pivot: [-0.38, F[1] + 0.15, -0.5], axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.put(
    person(kit, { coat: "cloth", legs: "dark", hat: "straw", hatMat: "wall", sits: true })
      .add(tipped(melted(0.02, cylinder(-0.03, 0.12, 0.1, 0.085, 0.032, 0.01), cylinder(0.075, 0.12, 0.1, 0.062, 0.032, 0.01)), [0, 0.12, 0.1], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x - 0.02, y - 0.12) < 0.026 ? dark : { mat: kit.mat("guitar", { surface: "roof", gain: 0.95 }), tone: 1.05 }))
      .add(pole([0.1, 0.13, 0.1], [0.27, 0.19, 0.1], 0.016), dark),
    [-0.38, F[1] + 0.15, -0.5],
    { yaw: 0.6, size: 1.34, part: player, looks: 0.4 }
  );
  const toaster = scene.part({ pivot: [0.92, F[1] + 0.25, -0.42], axis: [0, 0, 1] });
  scene.put(person(kit, { coat: "bloom", legs: "roof", hat: "hood", hatMat: "bloom", sits: true }), [0.92, F[1] + 0.15, -0.42], { yaw: -1.2, size: 1.3 });
  const M: Vec3 = [F[0] + 0.14, F[1] + 0.42, F[2] + 0.07];
  scene.add(pole([0.8, F[1] + 0.32, -0.34], M, 0.013), wood, { part: toaster });
  scene.add(together(...[0, 1, 2].map((i) => sphere(M[0] + i * 0.065, M[1] - i * 0.012, M[2] - i * 0.004, 0.036))), kit.mat("marshmallow", { surface: "snow", gain: 1.05, glow: 0.35 }), { part: toaster, shadow: false });
  const notes = burstOf(scene, { speed: 0.55, gravity: -0.12, seconds: 2.6 }, [0, 1, 2, 3, 4].flatMap((n) => { const c: Vec3 = [-0.36 + n * 0.09, F[1] + 0.78 + (n % 2) * 0.09, -0.4]; const goes: Vec3 = [-0.5 + n * 0.28, 1, 0.1]; const look = { faces: goes, mat: n % 2 ? kit.mat("glow") : kit.mat("bloom"), start: n * 0.2, light: [1, 1, 0, 0] as [number, number, number, number] }; return [{ at: c, r: 0.036, ...look }, ...[1, 2, 3].map((k) => ({ at: [c[0] + 0.032, c[1] + k * 0.036, c[2]] as Vec3, r: 0.017, ...look })), { at: [c[0] + 0.065, c[1] + 0.1, c[2]] as Vec3, r: 0.022, ...look }]; }));

  // ── the tent, lit from inside, and a jar of fireflies ──
  const T: Vec3 = here(-1.35, -0.78);
  scene.put(tent(kit, 0.46, 0.52, 0.72, "roof", { stripe: "wall", lit: 1.2 }), T, { yaw: 0.75, size: 1.05 });
  const J: Vec3 = here(-0.86, 0.06);
  scene.add(shape((x, y, z) => Math.abs(Math.max(flat(x - J[0], z - J[2]) - 0.07, Math.abs(y - J[1] - 0.1) - 0.1)) - 0.008, [J[0], J[1] + 0.1, J[2]], 0.14), (_x, y, _z, nx) => (y > J[1] + 0.19 ? brass : nx < -0.5 || y < J[1] + 0.02 ? kit.mat("ice") : null));
  for (let i = 0; i < 9; i++) scene.disc({ at: [J[0] + 0.035 * Math.cos(i * 2.4), J[1] + 0.05 + 0.012 * i, J[2] + 0.035 * Math.sin(i * 2.4)], faces: [0.3, 0.3, 1], r: 0.02, mat: kit.mat("glow"), moves: DISC.twinkle, start: i / 9, light: [1, 1, 0, 0] });
  scene.lamp([J[0], J[1] + 0.12, J[2] + 0.05], { reach: 0.6, power: 0.5, group: 1, halo: 0.35 });
  const bugs = scene.burst({ at: [J[0], J[1] + 0.24, J[2]], count: 90, mat: kit.mat("glow"), r: 0.03, speed: 0.55, gravity: -0.1, seconds: 3.6, spread: 1.6, up: 0.8, wide: 0.05, light: [1, 1, 0, 0] });
  kit.fireflies(16, [2, 1.6], [0.25, 1.1]);

  // ── a hammock between two trunks ──
  const [A, B]: Vec3[] = [here(1.42, -0.78), here(2.12, 0.02)];
  for (const p of [A, B]) scene.put(kit.pine(1.35, 0.24, { tiers: 3 }), [p[0], p[1] - 0.02, p[2]]);
  const net = scene.part({ pivot: [(A[0] + B[0]) / 2, A[1] + 0.52, (A[2] + B[2]) / 2], axis: [B[0] - A[0], 0, B[2] - A[2]], swing: 0.1, beats: 3 });
  const along = Array.from({ length: 13 }, (_, i): Vec3 => { const u = i / 12; return [mix(A[0], B[0], u), A[1] + 0.5 - 0.72 * u * (1 - u), mix(A[2], B[2], u)]; });
  scene.add(together(...along.slice(1).map((p, i) => capsule(along[i], p, 0.018 + 0.1 * Math.sin((Math.PI * (i + 0.5)) / 12)))), (x) => (fract(x / 0.1) < 0.5 ? red : white), { part: net });
  const mid = along[6];
  scene.parts[net].near = { reach: 0.5, at: [mid[0], mid[1] + 0.05, mid[2]], turn: 0.18, stays: 0.4 };
  scene.add(melted(0.03, ellipsoid(mid[0], mid[1] + 0.1, mid[2], 0.17, 0.08, 0.17), sphere(mid[0] - 0.16, mid[1] + 0.17, mid[2] - 0.18, 0.062)), (x) => (x < mid[0] - 0.11 ? kit.mat("sand") : kit.mat("water")), { part: net });
  const snores = burstOf(scene, { speed: 0.32, gravity: 0, seconds: 3 }, [0, 1, 2].flatMap((n) => { const c: Vec3 = [mid[0] - 0.05 + n * 0.13, mid[1] + 0.42 + n * 0.17, mid[2]]; const s = 0.032 + n * 0.012; return [...[-1, 0, 1].flatMap((k) => [[k, 1], [k, -1]]), [0, 0]].map(([u, v]) => ({ at: [c[0] + u * s, c[1] + v * s, c[2]] as Vec3, faces: [0.2, 1, 0] as Vec3, r: s * 0.62, mat: white, start: n * 0.3, light: [1, 1, 0, 0] as [number, number, number, number] })); }));

  // ── the bear behind the trees, and a wolf on a rock ──
  const bear = scene.part({ pivot: here(-0.32, -1.72), shown: [0.04, 0.76, 0.6], near: { reach: 0.55, at: here(-0.32, -1.4, 0.35), move: [0.012, 0.2, 0.16], stays: 1.2 } });
  const fur = kit.mat("fur", { surface: "wood", gain: 1.05, glow: 0.16, grain: 0.12 });
  scene.put(
    new Thing()
      .add(uneven(melted(0.06, ellipsoid(0, 0.32, 0, 0.2, 0.27, 0.18), sphere(0, 0.68, 0.02, 0.15)), 0.02, 10), fur)
      .add(ellipsoid(0, 0.3, 0.11, 0.13, 0.18, 0.09), { mat: fur, tone: 1.35 })
      .add(together(sphere(-0.11, 0.81, 0, 0.05), sphere(0.11, 0.81, 0, 0.05), capsule([-0.17, 0.46, 0.03], [-0.25, 0.68, 0.1], 0.06), capsule([0.17, 0.46, 0.03], [0.25, 0.68, 0.1], 0.06), sphere(-0.1, 0.05, 0.06, 0.09), sphere(0.1, 0.05, 0.06, 0.09)), fur)
      .add(ellipsoid(0, 0.64, 0.15, 0.065, 0.05, 0.05), { mat: fur, tone: 1.5 })
      .add(together(sphere(0, 0.665, 0.2, 0.024), sphere(-0.055, 0.73, 0.145, 0.018), sphere(0.055, 0.73, 0.145, 0.018)), kit.mat("black"), { shadow: false }),
    here(-0.32, -1.72, -0.76),
    { yaw: 0.35, size: 1.15, part: bear }
  );
  scene.put(kit.bush(0.22, "pine"), here(-0.32, -1.42));
  const K: Vec3 = here(2.0, 0.66, -0.02);
  scene.put(kit.boulder(0.3, 6, { flat: 0.75, moss: null }), K);
  const wolf = scene.part({ pivot: [K[0], K[1] + 0.32, K[2]], axis: [0.35, 0, -1] });
  const pelt = kit.mat("pelt", { surface: "metal", gain: 1.05, glow: 0.12, grain: 0.1 });
  scene.put(
    new Thing()
      .add(melted(0.04, capsule([0, 0.1, -0.1], [0, 0.28, 0.04], 0.085), sphere(0, 0.32, 0.06, 0.07), ellipsoid(-0.06, 0.07, -0.07, 0.05, 0.075, 0.09), ellipsoid(0.06, 0.07, -0.07, 0.05, 0.075, 0.09)), (_x, _y, z) => (z > 0.09 ? white : pelt))
      .add(together(capsule([-0.045, 0.02, 0.13], [-0.04, 0.24, 0.08], 0.025), capsule([0.045, 0.02, 0.13], [0.04, 0.24, 0.08], 0.025), capsule([0, 0.05, -0.15], [0.03, 0.04, -0.34], 0.036)), pelt)
      .add(melted(0.03, capsule([0, 0.4, 0.07], [0, 0.48, 0.12], 0.056), capsule([0, 0.48, 0.13], [0, 0.6, 0.2], 0.028)), (_x, y, z) => (y > 0.59 ? kit.mat("black") : z > 0.155 ? white : pelt))
      .add(together(pole([-0.04, 0.47, 0.06], [-0.055, 0.55, -0.01], 0.028, 0.006), pole([0.04, 0.47, 0.06], [0.055, 0.55, -0.01], 0.028, 0.006)), pelt),
    [K[0], K[1] + 0.2, K[2]],
    { yaw: -1.05, size: 1.25, part: wolf, looks: 0.6 }
  );
  const howl = burstOf(scene, { speed: 0.5, gravity: 0, seconds: 2.4 }, [0, 1, 2].flatMap((n) => Array.from({ length: 15 }, (_, i) => { const a = -0.9 + (i / 14) * 1.8; const r = 0.13 + n * 0.1; const [u, v] = [Math.cos(a) * r, Math.sin(a) * r]; return { at: [K[0] - 0.24 - 0.7 * u + 0.7 * v, K[1] + 0.98 + 0.7 * u + 0.7 * v, K[2] + 0.12] as Vec3, faces: [-0.7, 0.7, 0.1] as Vec3, r: 0.027, mat: white, start: n * 0.32, light: [1, 1, 0, 0] as [number, number, number, number] }; })));

  // ── on the water: a landing stage, a canoe, a fish, and a stone that skips ──
  scene.add(together(...Array.from({ length: 12 }, (_, i) => box(1.05, 0.05, 0.34 + i * 0.105, 0.17, 0.02, 0.044, 0.008))), (x, _y, z) => ({ mat: wood, tone: 0.95 + 0.15 * noise(x * 4, 1, z * 9) }));
  for (const z of [0.75, 1.42]) for (const s of [-1, 1]) scene.add(pole([1.05 + s * 0.17, -0.4, z], [1.05 + s * 0.17, 0.16, z], 0.026), { mat: wood, tone: 0.8 });
  const L: Vec3 = [1.22, 0.16, 1.42];
  scene.add(pole(L, [L[0], L[1] + 0.3, L[2]], 0.018), dark);
  scene.put(new Thing().add(box(0, 0, 0, 0.045, 0.055, 0.045, 0.01), (_x, y) => (Math.abs(y) > 0.042 ? dark : lit)), [L[0], L[1] + 0.34, L[2]]);
  scene.lamp([L[0], L[1] + 0.34, L[2] + 0.06], { reach: 0.85, power: 0.7, group: 1, halo: 0.45 });
  const C: Vec3 = [0.12, LAKE, 1.24];
  const paddles = scene.follower({ home: C, front: [Math.sin(-1.36), 0, Math.cos(-1.36)], from: [-1.35, LAKE, 1.3], to: [0.62, LAKE, 1.85], speed: 0.85, strolls: 19 });
  const canoe = scene.part({ pivot: C, axis: [Math.sin(-1.36), 0, Math.cos(-1.36)], swing: 0.05, move: [0, 0.012, 0], beats: 4, with: { who: paddles } });
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const t = clamp(z / 0.52, -1, 1); const w = 0.13 * Math.sqrt(Math.max(0, 1 - t * t)); const lift = 0.1 * t * t; const hull = Math.max(flat(x / Math.max(0.02, w), (y - 0.08 - lift) / 0.12) - 1, y - 0.1 - lift); const hollow = Math.max(flat(x / Math.max(0.01, w - 0.028), (y - 0.09 - lift) / 0.095) - 1, -1); return Math.max(hull * 0.07, -hollow * 0.07, Math.abs(z) - 0.52); }, [0, 0.08, 0], 0.56), (_x, y, z) => (y > 0.062 + 0.1 * Math.pow(z / 0.52, 2) ? white : red))
      .with(person(kit, { coat: "metal", legs: "dark", hat: "cap", hatMat: "roof", sits: true }).add(pole([-0.16, 0.02, 0.16], [0.1, 0.3, 0.08], 0.013), wood).add(ellipsoid(-0.18, 0.0, 0.165, 0.034, 0.055, 0.012), wood), [0, 0.075, -0.05], 0, 1.05),
    C,
    { yaw: -1.36, size: 1.08, part: canoe }
  );
  const trout = leaper(scene, kit.fish(0.4, kit.mat("trout", { surface: "roof", gain: 1.05, glow: 0.4 }), "wall"), [-0.8, LAKE, 1.72], 0.36, { yaw: 1.9, size: 1 });
  const splash = scene.burst({ at: [-1.05, LAKE + 0.03, 1.68], count: 60, mat: [kit.mat("foam"), water], r: 0.03, speed: 1.2, gravity: 2.4, seconds: 1.1, spread: 0.6, wide: 0.06 });
  const skips = Array.from({ length: 5 }, (_, n): Vec3 => [-0.55 - n * 0.34, LAKE + 0.03, 0.86 + n * 0.06]);
  const skim = burstOf(scene, { speed: 0.3, gravity: 0.25, seconds: 2.4 }, skips.flatMap((p, n) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return { at: p, faces: [Math.cos(a), i % 3 ? 0.12 : 1.4, Math.sin(a)] as Vec3, r: 0.03 - n * 0.003, mat: kit.mat("foam"), start: n / 5 }; })));

  // ── what a touch does ──
  scene.spot("Let the fireflies out", [J[0], J[1] + 0.12, J[2]], 0.18, act.burst(bugs), act.burst(bugs, 1.4));
  scene.spot("Toast the marshmallows", M, 0.17, act.go(toaster, 3.4, { turn: 0.12 }), act.burst(flare, 0.5), act.burst(flare, 1.5));
  scene.spot("Play the guitar", [-0.34, F[1] + 0.5, -0.46], 0.3, act.swing(player, 2.6, { turn: 0.14 }), act.burst(notes), act.burst(notes, 1.3));
  scene.spot("Swing the hammock", [mid[0], mid[1] + 0.05, mid[2]], 0.42, act.swing(net, 3.2, { turn: 0.55 }), act.burst(snores, 0.3));
  scene.spot("Howl with the wolf", [K[0], K[1] + 0.55, K[2]], 0.36, act.swing(wolf, 2.4, { turn: 0.16 }), act.burst(howl, 0.2), act.burst(howl, 1.3));
  scene.spot("Call the fish up", [-0.8, LAKE, 1.72], 0.28, act.spin(trout, 1.5, 1), act.burst(splash, 0.35), act.burst(splash, 1.1));
  scene.spot("Skip a stone", [-1.25, LAKE, 0.98], 0.34, act.burst(skim));
  scene.spot("Paddle the canoe round", { who: paddles, at: [C[0], 0.2, C[2]] }, 0.42, act.spin({ who: paddles, through: [0.2, LAKE, 1.62], along: [0, 1, 0] }, 5.5, 1), act.swing(canoe, 5.5, { turn: 0.12 }));
  scene.spot("Call the bear out", [-0.32, F[1] + 0.3, -1.4], 0.36, act.go(bear, 6, { move: [0.04, 0.76, 0.6] }), ...[0, 1, 2, 3].map((i) => act.hop(bear, 0.5, 0.06, { turn: i % 2 ? 0.16 : -0.16, after: 2 + i * 0.45 })));
  scene.spot("Switch the tent's light", [T[0], T[1] + 0.45, T[2]], 0.5, act.lamps(0));
  return scene;
}
