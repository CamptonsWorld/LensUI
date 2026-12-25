import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, onRails, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

export function bathtub(): Scene {
  const scene = new Scene("bathtub", "Bath time", { rock: "#8FA6A4", grass: "#5FAE6A", wall: "#F4F7F2", roof: "#E7674F", wood: "#B98058", water: "#59BFD2", light: "#FFC93C", pine: "#8CCFC0", cloth: "#F0785E", bloom: "#F9B4C6", metal: "#A6DCCF", snow: "#FFFFFF" });
  scene.about = "A foamy tub. The duck swims to your pointer, ducklings march round the rim, and somebody green lies at the bottom.";
  scene.words = "bathroom rubber toys water relax alligator";
  scene.view = { yaw: 0.36, pitch: 0.42, distance: 17, target: [0, 0.75, 0] };
  scene.light = "day";
  scene.key = [-0.1, 0.72, 0.62];
  scene.lampColour = "#FFE0A0";
  scene.sky = skyLike("glass-fluted-dusk", { stops: ["#6FC4B8", "#86D0C4", "#9BDBCF", "#B2E6DB", "#CDF2E9"] });
  const kit = new Kit(scene, 505);
  const [white, gold, water, foam, duck, coral, black, green, pink, wood, metal, mint] = [kit.mat("enamel", { surface: "snow", gain: 1, glow: 0.42, grain: 0.05 }), kit.mat("tap", { surface: "light", gain: 0.82, grain: 0.06 }), kit.mat("water"), kit.mat("foam white", { surface: "snow", gain: 1, glow: 0.5, grain: 0.08 }), kit.mat("duck", { surface: "light", gain: 1, glow: 0.2 }), kit.mat("cloth"), kit.mat("black"), kit.mat("crocodile", { surface: "grass", gain: 1.05, glow: 0.18 }), kit.mat("bloom"), kit.mat("wood"), kit.mat("rock"), kit.mat("tile", { surface: "metal", gain: 0.95, glow: 0.3 })];

  // ── a floor of tiles and half a wall ──
  scene.add(box(0, -0.12, 0, 2.5, 0.12, 1.9, 0.02), (x, _y, z, _nx, ny) => { if (ny < 0.5) return { mat: metal, tone: 0.9 }; const [i, j] = [Math.floor((x + 10) / 0.34), Math.floor((z + 10) / 0.34)]; const gap = fract((x + 10) / 0.34) < 0.07 || fract((z + 10) / 0.34) < 0.07; return gap ? { mat: metal, tone: 0.8 } : (i + j) % 2 ? { mat: mint, tone: 0.98 } : { mat: white, tone: 0.98 }; });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - 2.5, Math.abs(z + 1.8) - 0.1, y - 1.62 - 0.1 * Math.sin(x * 2.3 + 1), -y) * 0.9, [0, 0.8, -1.8], 2.7), (x, y, _z, _nx, ny, nz) => { if (ny > 0.5 || nz < 0.5) return { mat: metal, tone: 1.05 }; if (Math.abs(y - 1.12) < 0.035) return coral; const row = Math.floor(y / 0.28); const gap = fract(y / 0.28) < 0.15 || fract((x + 10) / 0.56 + (row & 1) * 0.5) < 0.08; return { mat: y > 1.12 ? white : mint, tone: gap ? 0.8 : 1 }; });

  // ── the tub on four gold feet ──
  const [RX, RZ, TOP, LOW] = [1.42, 0.72, 0.98, 0.26];
  const C: Vec3 = [0.1, 0, 0.1];
  const round = (x: number, z: number, k = 1) => { const [u, v] = [(x - C[0]) / (RX * k), (z - C[2]) / (RZ * k)]; return (Math.pow(Math.pow(Math.abs(u), 2.6) + Math.pow(Math.abs(v), 2.6), 1 / 2.6) - 1) * RZ * k; };
  const swell = (y: number) => 0.76 + 0.24 * Math.pow(clamp((y - LOW) / (TOP - LOW), 0, 1), 0.55);
  const rim = (x: number) => TOP + 0.16 * Math.pow(clamp((-(x - C[0]) - 0.5) / 0.95, 0, 1), 1.6);
  scene.add(shape((x, y, z) => { const wide = swell(y); const outer = Math.max(round(x, z, wide), y - rim(x), LOW - y); const inner = Math.max(round(x, z, wide - 0.07), LOW + 0.09 - y); return Math.max(outer, -inner) * 0.6; }, [C[0], 0.65, C[2]], 1.72), (x, y, z, _nx, ny) => (y > rim(x) - 0.05 && ny > -0.2 && round(x, z, 0.96) > -0.06 ? gold : y < LOW + 0.34 && y > LOW + 0.27 && round(x, z, 0.8) > -0.06 ? gold : { mat: round(x, z, swell(y) - 0.03) > 0 ? coral : white, tone: 1 }));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) scene.add(together(capsule([C[0] + sx * 0.88, 0.32, C[2] + sz * 0.4], [C[0] + sx * 1.0, 0.14, C[2] + sz * 0.46], 0.07), ellipsoid(C[0] + sx * 1.03, 0.05, C[2] + sz * 0.5, 0.12, 0.05, 0.1)), gold);

  // ── the bath water: it goes down when the plug is pulled, and everything on it too ──
  const W = 0.84;
    const bath = scene.part({ shown: [0, 0, 0] });
  scene.add(shape((x, y, z) => Math.max(round(x, z, 0.835), Math.abs(y - W + 0.03) - 0.03), [C[0], W - 0.03, C[2]], 1.5), (x, _y, z) => ({ mat: water, tone: 1.02 + 0.12 * noise(x * 2.4, 1, z * 2.4) }), { part: bath, shadow: false });
  const heaps: [number, number, number][] = [[-0.84, -0.1, 0.25], [-0.72, 0.36, 0.22], [-0.6, -0.3, 0.22], [-0.86, 0.2, 0.23], [-0.42, 0.46, 0.17], [-0.3, -0.36, 0.17], [1.08, 0.34, 0.19], [1.1, -0.14, 0.18], [0.86, 0.5, 0.15], [0.88, -0.34, 0.17], [0.35, 0.56, 0.13], [0.3, -0.38, 0.14]];
  scene.add(uneven(melted(0.08, ...heaps.map(([x, z, r]) => ellipsoid(x, W + r * 0.18, z, r, r * 0.72, r * 0.9))), 0.035, 9, 3), (x, y, z) => ({ mat: foam, tone: 0.92 + 0.16 * noise(x * 9, y * 9, z * 9) }), { part: bath, shadow: false });

  // ── a duck, and four small ones on the rim ──
  const D: Vec3 = [-0.2, W, -0.02];
  const swims = scene.follower({ home: D, front: [Math.sin(0.75), 0, Math.cos(0.75)], from: [-0.32, W, -0.14], to: [0.74, W, -0.02], speed: 0.9, strolls: 11 });
  const big = scene.part({ pivot: D, axis: [Math.sin(0.75), 0, Math.cos(0.75)], swing: 0.06, move: [0, 0.012, 0], beats: 5, with: { who: swims } });
  const rubber = (): Thing => new Thing().add(melted(0.05, ellipsoid(0, 0.1, 0, 0.13, 0.11, 0.18), cone(0, 0.18, -0.17, 0.05, 0.01, 0.06), sphere(0, 0.28, 0.1, 0.095)), duck).add(together(ellipsoid(0.11, 0.13, -0.02, 0.035, 0.05, 0.1), ellipsoid(-0.11, 0.13, -0.02, 0.035, 0.05, 0.1)), { mat: duck, tone: 0.86 }).add(ellipsoid(0, 0.265, 0.205, 0.05, 0.02, 0.05), coral).add(together(sphere(0.05, 0.31, 0.175, 0.017), sphere(-0.05, 0.31, 0.175, 0.017)), black, { shadow: false });
  scene.put(rubber(), D, { yaw: 0.75, size: 1.35, part: big });
  const drops = scene.burst({ who: swims, at: [D[0], W + 0.02, D[2]], count: 46, mat: [kit.mat("splash"), foam], r: 0.03, speed: 1.1, gravity: 2.4, seconds: 1.1, spread: 0.6, wide: 0.2 });
  // The ducklings march round the rim, one behind the other.
  const edge = (a: number): Vec3 => {
    const along = (v: number, r: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / 2.6) * r * 0.966;
    const x = C[0] + along(Math.sin(a), RX);
    return [x, rim(x) + 0.005, C[2] - along(Math.cos(a), RZ)];
  };
  const parade = onRails(scene, Array.from({ length: 22 }, (_, i) => edge((i / 22) * Math.PI * 2)), { speed: 1.25, ring: true, starts: 0.9 }, [0.27, 0.54, 0.81]).map(({ who, at, yaw }, i) => {
    const part = scene.part({ pivot: at, axis: [Math.sin(yaw), 0, Math.cos(yaw)], swing: 0.17, start: i, with: { who, pace: 22 } });
    scene.put(rubber(), at, { yaw, size: 0.68, part });
    return { who, at, part };
  });

  // ── a toy boat with a string of smoke ──
  const [bx, bz] = [0.62, 0.42];
  const lap = scene.part({ pivot: [bx, W, bz], swing: 0.06, beats: 3, near: { reach: 0.3, move: [-0.06, 0, 0] } });
  scene.put(new Thing().add(shape((x, y, z) => { const w = 0.115 * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, z) / 0.27, 2))); return Math.max(Math.abs(x) - w * clamp(0.6 + y * 3, 0.4, 1.05), Math.abs(y - 0.05) - 0.07, Math.abs(z) - 0.26) * 0.7; }, [0, 0.05, 0], 0.32), (_x, y) => (y > 0.085 ? white : y > 0.045 ? coral : { mat: water, tone: 0.75 })).add(box(0, 0.17, -0.04, 0.07, 0.05, 0.09, 0.01), (_x, y, z) => (Math.abs(y - 0.18) < 0.018 && fract((z + 1) / 0.06) < 0.55 ? { mat: water, tone: 0.7 } : white)).add(cylinder(0, 0.27, -0.05, 0.036, 0.06), (_x, y) => (y > 0.29 ? black : coral)), [bx, W, bz], { yaw: -1.45, size: 1.35, part: lap });

  // ── a yellow submarine that comes up through the foam ──
  const S: Vec3 = [1.02, W, 0.1];
  const sub = scene.part({ shown: [0, 0.34, 0], near: { reach: 0.36, at: [S[0], W + 0.08, S[2]], move: [0, 0.16, 0], stays: 1 } });
  const subs = kit.mat("submarine", { surface: "roof", gain: 1.1, glow: 0.2 });
  scene.put(new Thing().add(ellipsoid(0, 0.02, 0, 0.12, 0.12, 0.27), (x, y, z) => (fract((z + 0.4) / 0.13) < 0.42 && Math.abs(y - 0.03) < 0.04 && Math.abs(x) > 0.08 ? white : Math.abs(z) > 0.225 ? gold : subs)).add(together(cylinder(0, 0.15, 0.02, 0.055, 0.06), pole([0, 0.2, 0.02], [0, 0.34, 0.02], 0.014), capsule([0, 0.34, 0.02], [0, 0.34, 0.075], 0.02)), gold).add(together(box(0, 0.02, -0.29, 0.09, 0.012, 0.03), box(0, 0.02, -0.29, 0.012, 0.09, 0.03)), gold), [S[0], W - 0.42, S[2]], { yaw: -1, size: 1.3, part: sub });
  const bubbling = scene.burst({ at: [S[0], W + 0.03, S[2]], count: 60, mat: [foam, kit.mat("splash")], r: 0.036, speed: 0.75, gravity: 1.7, seconds: 1.4, spread: 0.6, wide: 0.2 });

  // ── a crocodile that has been under there all the time ──
  const K: Vec3 = [-0.66, W, 0.16];
  const lurks = { shown: [0, 0.42, 0] as Vec3, near: { reach: 0.4, at: [K[0], W + 0.1, K[2]] as Vec3, move: [0, 0.24, 0] as Vec3, stays: 1 } };
  const croc = scene.part(lurks);
  const jaw = scene.part({ pivot: [K[0], W + 0.21 - 0.46, K[2]], axis: [-0.34, 0, 0.94], ...lurks });
  scene.put(new Thing().add(melted(0.04, ellipsoid(-0.22, 0.1, 0, 0.2, 0.11, 0.12), box(0.14, 0.075, 0, 0.2, 0.03, 0.075, 0.02)), green).add(together(sphere(-0.14, 0.225, 0.07, 0.05), sphere(-0.14, 0.225, -0.07, 0.05)), (x) => (x > -0.115 ? black : { mat: duck, tone: 1 })).add(together(...[0, 1, 2, 3, 4].flatMap((i) => [-1, 1].map((s) => cone(0.06 + i * 0.058, 0.12, s * 0.058, 0.016, 0.002, 0.024)))), white, { shadow: false }), [K[0], W - 0.46, K[2]], { yaw: -0.35, size: 1.45, part: croc });
  scene.put(new Thing().add(melted(0.02, box(0.17, 0.155, 0, 0.18, 0.03, 0.07, 0.02), sphere(0.33, 0.18, 0.035, 0.03), sphere(0.33, 0.18, -0.035, 0.03)), green), [K[0], W - 0.46, K[2]], { yaw: -0.35, size: 1.45, part: jaw });
  const surprise = scene.burst({ at: [K[0], W + 0.05, K[2]], count: 90, mat: [foam, kit.mat("splash")], r: 0.045, speed: 1.5, gravity: 2.4, seconds: 1.5, spread: 0.8, wide: 0.25 });

  // ── the shower on its pipe, and the taps ──
  const P: Vec3 = [1.72, 0, -0.55];
  scene.add(together(pole([P[0], 0, P[2]], [P[0], 2.3, P[2]], 0.04), capsule([P[0], 2.3, P[2]], [P[0] - 0.25, 2.48, P[2] + 0.1], 0.04), capsule([P[0] - 0.25, 2.48, P[2] + 0.1], [P[0] - 0.72, 2.4, P[2] + 0.34], 0.04)), gold);
  const rose: Vec3 = [P[0] - 0.78, 2.3, P[2] + 0.38];
  scene.add(cone(rose[0], rose[1], rose[2], 0.2, 0.05, 0.07), gold);
  // Two showers in turn, so the water never stops while the tap turns.
  const rain = [0, 1].map(() => burstOf(scene, { speed: 0.12, gravity: 2.7, seconds: 1.5 }, Array.from({ length: 190 }, (_, i) => { const [a, r] = [kit.rnd() * 6.28, 0.18 * Math.sqrt(kit.rnd())]; return { at: [rose[0] + Math.cos(a) * r, rose[1] - 0.08, rose[2] + Math.sin(a) * r] as Vec3, faces: [Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4] as Vec3, r: 0.026, mat: i % 3 ? kit.mat("splash") : water, start: (i % 97) / 97, light: [1, 1, 0, 0] as [number, number, number, number] }; })));
  const tap = scene.part({ pivot: [P[0] - 0.02, 1.2, P[2] + 0.1], axis: [0, 0, 1], near: { reach: 0.44, turn: 0.6 } });
  scene.add(together(capsule([P[0], 1.2, P[2]], [P[0], 1.2, P[2] + 0.1], 0.03), ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI; return capsule([P[0] - Math.cos(a) * 0.1, 1.2 - Math.sin(a) * 0.1, P[2] + 0.12], [P[0] + Math.cos(a) * 0.1, 1.2 + Math.sin(a) * 0.1, P[2] + 0.12], 0.022); })), coral, { part: tap });
  scene.add(together(capsule([P[0], 0.95, P[2] + 0.02], [P[0] - 0.2, 1.12, P[2] + 0.18], 0.045), capsule([P[0] - 0.2, 1.12, P[2] + 0.18], [P[0] - 0.36, 1.02, P[2] + 0.3], 0.04)), gold);

  // ── the plug on its chain ──
  const G: Vec3 = [1.36, 1.04, 0.42];
  const plug = scene.part({ pivot: [G[0], G[1], G[2]], near: { reach: 0.34, at: [G[0], G[1] - 0.2, G[2] + 0.1], move: [0.01, 0.06, 0] } });
  for (let i = 0; i < 12; i++) scene.add(sphere(G[0] + 0.03 + i * 0.004, G[1] + 0.02 - i * 0.045, G[2] + 0.1, 0.019), gold, { part: plug });
  scene.add(tipped(cylinder(G[0] + 0.09, G[1] - 0.56, G[2] + 0.1, 0.07, 0.03, 0.01), [G[0] + 0.09, G[1] - 0.56, G[2] + 0.1], [1, 0, 0.3], 0.5), black, { part: plug });
  const swirl = burstOf(scene, { speed: 0.02, gravity: 0, seconds: 2.4 }, Array.from({ length: 70 }, (_, i) => { const u = i / 70; const a = u * 15; return { at: [C[0] + 0.5 + Math.cos(a) * 0.4 * (1 - u), W - 0.06 - u * 0.3, C[2] + Math.sin(a) * 0.26 * (1 - u)] as Vec3, faces: [0, 1, 0] as Vec3, r: 0.034, mat: foam, start: u, light: [1, 1, 0, 0] as [number, number, number, number] }; }));

  // ── a mirror with bulbs, a stool with towels, a soap that slides, a mat ──
  const M: Vec3 = [-0.95, 1.18, -1.68];
  scene.add(tipped(cylinder(M[0], M[1], M[2], 0.5, 0.03, 0.01), M, [1, 0, 0], Math.PI / 2), (x, y) => { const [u, v] = [x - M[0], y - M[1]]; const band = fract((u + v * 0.7) / 0.8 + 0.2); return flat(u, v) > 0.43 ? gold : { mat: kit.mat("mirror", { surface: "water", gain: 1.2, glow: 0.4 }), tone: band < 0.14 || (band > 0.2 && band < 0.25) ? 1.35 : 1 }; });
  scene.add(together(...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return sphere(M[0] + Math.cos(a) * 0.47, M[1] + Math.sin(a) * 0.47, M[2] + 0.06, 0.05); })), kit.mat("lit"), { shadow: false });
  scene.lamp([M[0], M[1], M[2] + 0.4], { reach: 1.4, power: 0.9, halo: 0.5 });
  const Q: Vec3 = [-1.95, 0, 0.7];
  scene.add(together(cylinder(Q[0], 0.46, Q[2], 0.27, 0.035, 0.015), ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.5; return pole([Q[0] + Math.cos(a) * 0.24, 0, Q[2] + Math.sin(a) * 0.24], [Q[0] + Math.cos(a) * 0.15, 0.45, Q[2] + Math.sin(a) * 0.15], 0.026); })), wood);
  scene.add(box(Q[0], 0.55, Q[2], 0.19, 0.045, 0.15, 0.03), coral);
  scene.add(box(Q[0], 0.64, Q[2], 0.18, 0.045, 0.14, 0.03), (x) => ({ mat: fract((x + 5) / 0.08) < 0.5 ? white : mint, tone: 1 }));
  scene.add(box(Q[0], 0.73, Q[2], 0.17, 0.045, 0.135, 0.03), pink);
  const bar: Vec3 = [0.55, 0.045, 1.55];
  const soap = scene.part({ pivot: bar, near: { reach: 0.34, move: [-0.24, 0, -0.01], turn: 1.6 } });
  scene.add(uneven(box(bar[0], bar[1], bar[2], 0.15, 0.045, 0.09, 0.03), 0.01, 9, 2), pink, { part: soap });
  const slick = burstOf(scene, { speed: 0.3, gravity: -0.12, seconds: 2.6 }, Array.from({ length: 42 }, (_, i) => ({ at: [bar[0] - (i / 42) * 1.9, 0.08, bar[2] - (i / 42) * 0.12 + kit.between(-0.05, 0.05)] as Vec3, faces: [kit.between(-0.4, 0.4), 1, 0.2] as Vec3, r: kit.between(0.02, 0.05), mat: foam, start: (i / 42) * 0.9 })));
  scene.add(shape((x, y, z) => { const r = flat((x + 0.7) / 1.35, z - 1.28); return Math.max(r - 0.42 - 0.03 * Math.sin(Math.atan2(z - 1.28, (x + 0.7) / 1.35) * 22), Math.abs(y - 0.03) - 0.03) * 0.7; }, [-0.7, 0.03, 1.28], 0.65), (x, y, z) => ({ mat: flat((x + 0.7) / 1.35, z - 1.28) > 0.3 ? white : coral, tone: 0.95 + 0.14 * noise(x * 14, y, z * 14) }));
  scene.add(together(...[[-0.86, 1.2], [-0.62, 1.34]].flatMap(([x, z]) => [ellipsoid(x, 0.1, z, 0.075, 0.045, 0.13)])), pink);

  // ── bubbles ──
  const blow = burstOf(scene, { speed: 0.62, gravity: -0.2, seconds: 4.4 }, Array.from({ length: 48 }, (_, i) => ({ at: [kit.between(-1.05, 1.1), W + 0.2, kit.between(-0.3, 0.45)] as Vec3, faces: [kit.between(-0.35, 0.35), 1, kit.between(0, 0.4)] as Vec3, r: kit.between(0.045, 0.13), mat: [foam, pink, kit.mat("splash"), mint][i % 4], start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] })));
  scene.put(kit.bubbles(16, 0.8), [C[0], W + 0.1, C[2]]);
  for (let i = 0; i < 9; i++) scene.disc({ at: [C[0] + kit.between(-1, 1), W + 0.15, C[2] + kit.between(-0.4, 0.4)], faces: [0, 1, 0], r: kit.between(0.05, 0.075), mat: kit.mat("mist"), moves: DISC.steam, start: i / 9, light: [0.95, 0.9, 0, 0] });

  // ── what a touch does ──
  const down: Vec3 = [0, -0.3, 0];
  scene.spot("Squeeze the duck", { who: swims, at: [D[0], D[1] + 0.25, D[2]] }, 0.26, act.hop(big, 0.35, 0.1), act.hop(big, 0.5, 0.24, { after: 0.4, turn: 0.3 }), act.burst(drops, 0.85));
  scene.spot("Sail the boat to the foam", [bx, W + 0.18, bz], 0.24, ...roundTrip(lap, 6, [-0.78, 0, 0.0]));
  scene.spot("Bring up the submarine", [S[0], W + 0.08, S[2]], 0.22, act.go(sub, 4.6, { move: [0, 0.3, 0] }), act.burst(bubbling, 0.3), act.burst(bubbling, 3.4));
  scene.spot("Wake the crocodile", [K[0], W + 0.12, K[2] + 0.02], 0.22, act.go(croc, 4.4, { move: [0, 0.26, 0] }), act.go(jaw, 4.4, { move: [0, 0.26, 0] }), ...[1.5, 2.0, 2.5].map((after) => act.hop(jaw, 0.42, 0, { turn: 0.55, after })), act.burst(surprise, 0.3));
  scene.spot("Make the ducklings jump", { who: parade[1].who, at: [parade[1].at[0], parade[1].at[1] + 0.12, parade[1].at[2]] }, 0.3, ...[0, 0.6, 1.2].flatMap((later) => parade.map(({ part }, i) => act.hop(part, 0.4, 0.15, { after: later + i * 0.12 }))));
  scene.spot("Pull the plug", [G[0] + 0.05, G[1] - 0.2, G[2] + 0.12], 0.26, act.go(plug, 6.4, { move: [0.1, 0.42, 0.06] }), ...[bath, big, lap].map((p) => act.go(p, 6, { move: down, after: 0.4 })), act.burst(swirl, 0.6), act.burst(swirl, 2.9));
  scene.spot("Turn on the shower", [P[0] - 0.1, 1.7, P[2] + 0.1], 0.5, act.spin(tap, 0.9, 1), ...[0, 1, 2, 3, 4].map((i) => act.burst(rain[i % 2], 0.3 + i * 0.75)), act.spin(tap, 0.9, -1, { after: 4 }));
  scene.spot("Switch the mirror's bulbs", M, 0.5, act.lamps(0));
  scene.spot("Slide the soap", bar, 0.26, act.go(soap, 3.6, { move: [-1.75, 0, -0.09], turn: Math.PI * 4 }), act.burst(slick, 0.1));
  scene.spot("Blow the bubbles", [-0.95, W + 0.2, 0.05], 0.42, act.burst(blow));
  return scene;
}
