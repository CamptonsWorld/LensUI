import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { shadeOn } from "../animals";
import { burstOf, lathe, onRails, ringOf, wheel } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function musicBox(): Scene {
  const scene = new Scene("music-box", "Music box", { rock: "#7D7396", grass: "#6F9C7A", wall: "#FBE6DC", roof: "#8E3B5C", wood: "#7C4232", water: "#86B8E0", light: "#FFCB74", pine: "#3E6E68", cloth: "#D9466C", bloom: "#F7A3BE", metal: "#A9A6C4", snow: "#FFF8F8" });
  scene.about = "A dancer in front of a mirror, a band of mice, and an egg-shaped coach that drives round to your pointer.";
  scene.words = "ballet ballerina jewellery jewelry love mouse";
  scene.view = { yaw: 0.32, pitch: 0.3, distance: 17, target: [0, 1.0, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFC98A";
  scene.sky = skyLike("glass-rose-quartz", { stops: ["#1F0F2E", "#4A1F50", "#8E3F74", "#E08AA0", "#FFE0CC"], brightness: 0.9 });
  const kit = new Kit(scene, 416);
  const [wood, gold, satin, white, rose, black, silver, sky, dark, leaf] = [kit.mat("wood"), kit.mat("gold", { surface: "light", gain: 0.88, grain: 0.06 }), kit.mat("bloom"), kit.mat("white"), kit.mat("cloth"), kit.mat("black"), kit.mat("metal", { gain: 1.15 }), kit.mat("water"), kit.mat("dark"), kit.mat("leaf")];

  // ── a round table with a lace cloth ──
  scene.add(cylinder(0, -0.08, 0, 2.42, 0.08, 0.03), (x, y, z, _nx, ny) => { if (ny < 0.5) return { mat: wood, tone: 0.8 }; const [r, a] = [flat(x, z), Math.atan2(z, x)]; const lace = 1.98 + 0.07 * Math.abs(Math.sin(a * 15)); if (r > lace) return { mat: wood, tone: 0.95 + 0.12 * noise(x * 2, y, z * 14) }; const hole = r > 1.72 && fract((a / 6.2832) * 60) < 0.42 && fract(r / 0.13) < 0.5; return hole ? { mat: wood, tone: 0.8 } : { mat: white, tone: r > 1.68 && r < 1.72 ? 0.78 : 0.95 }; });
  scene.add(together(pole([0, -0.16, 0], [0, -0.62, 0], 0.26, 0.12), ellipsoid(0, -0.66, 0, 0.2, 0.1, 0.2)), { mat: wood, tone: 0.85 });

  // ── the box: walnut with gold lines, a deep top and a drawer ──
  const M: Vec3 = [0, 0, -0.28];
  const [W, D, H] = [1.16, 0.74, 0.74];
  const inlay = (u: number, v: number, w: number, h: number) => Math.abs(Math.max(Math.abs(u) - w, Math.abs(v) - h)) < 0.016;
  const front = M[2] + D;
  scene.add(without(box(M[0], H / 2 + 0.06, M[2], W, H / 2, D, 0.03), box(M[0], H + 0.06, M[2], W - 0.07, 0.24, D - 0.07, 0.01), box(M[0], 0.25, M[2] + 0.1, W - 0.12, 0.13, D, 0.01)), (x, y, z, nx, ny, nz) => {
    if (y > H - 0.18 && (ny > 0.5 ? y < H : Math.abs(x - M[0]) < W - 0.05 && Math.abs(z - M[2]) < D - 0.05)) return { mat: satin, tone: 0.92 + (fract((x + z) / 0.2) < 0.12 || fract((x - z) / 0.2) < 0.12 ? -0.2 : 0.06) };
    if (nz > 0.5 && inlay(x - M[0], y - 0.58, W - 0.1, 0.12)) return gold;
    if (Math.abs(nx) > 0.5 && inlay(z - M[2], y - 0.43, D - 0.12, 0.25)) return gold;
    if (nz > 0.5 && y > 0.5 && y < 0.66) { const c = Math.abs(fract((x - M[0]) / 0.42 + 0.5) - 0.5) * 0.42; if (flat(c, y - 0.58) < 0.06 && flat(c, y - 0.58) > 0.032) return gold; }
    return { mat: wood, tone: 0.95 + 0.14 * Math.sin(y * 34 + 5 * noise(x * 1.3, y, z * 1.3)) };
  });
  scene.add(together(...[-1, 1].flatMap((x) => [-1, 1].map((z) => sphere(M[0] + x * (W - 0.1), 0.045, M[2] + z * (D - 0.1), 0.075)))), gold);

  // ── the lid with its mirror, and small bulbs round it ──
  const lid = 0.24;
  const glass = kit.mat("mirror", { surface: "water", gain: 1.02, glow: 0.5, grain: 0.05 });
  const hinge: Vec3 = [M[0], H + 0.06, M[2] - D];
  const up = (u: number, v: number, w: number): Vec3 => [hinge[0] + u, hinge[1] + v * Math.cos(lid) + w * Math.sin(lid), hinge[2] - v * Math.sin(lid) + w * Math.cos(lid)];
  const board = tipped(box(hinge[0], hinge[1] + 0.68, hinge[2], W, 0.68, 0.045, 0.02), hinge, [1, 0, 0], -lid);
  scene.add(board, (x, y, _z, _nx, _ny, nz) => {
    const v = (y - hinge[1]) / Math.cos(lid);
    const u = x - hinge[0];
    if (nz < 0.4) return { mat: wood, tone: 0.95 };
    const edge = Math.max(Math.abs(u) - (W - 0.17), Math.abs(v - 0.68) - 0.51);
    if (Math.abs(edge) < 0.03) return gold;
    if (edge > 0) return { mat: rose, tone: 0.86 };
    // The mirror: a pale room, brighter in two slanting bands.
    const band = fract((u + v * 0.55) / 0.95 + 0.1);
    return { mat: glass, tone: band < 0.13 || (band > 0.19 && band < 0.23) ? 1.35 : v > 0.75 ? 1.06 : 0.92 };
  });
  const bulbs = [...Array.from({ length: 9 }, (_, i): [number, number] => [-0.96 + i * 0.24, 1.27]), ...Array.from({ length: 4 }, (_, i): [number, number] => [-1.07, 0.3 + i * 0.27]), ...Array.from({ length: 4 }, (_, i): [number, number] => [1.07, 0.3 + i * 0.27])];
  scene.add(together(...bulbs.map(([u, v]) => { const p = up(u, v, 0.075); return sphere(p[0], p[1], p[2], 0.042); })), kit.mat("lit"), { shadow: false });
  for (const [u, v, power] of [[-0.6, 1.2, 0.75], [0.6, 1.2, 0.75], [0, 0.9, 0.5]] as const) scene.lamp(up(u, v, 0.35), { reach: 1.5, power, halo: v > 1 ? 0.4 : 0 });

  // ── the stage and the dancer ──
  const FLOOR = H - 0.18;
  const S: Vec3 = [M[0] - 0.28, FLOOR, M[2] + 0.02];
  const stage = scene.part({ pivot: S, turns: 3 });
  scene.add(cylinder(S[0], FLOOR + 0.05, S[2], 0.42, 0.05, 0.015), (x, _y, z, _nx, ny) => { const [r, a] = [flat(x - S[0], z - S[2]), Math.atan2(z - S[2], x - S[0])]; return ny < 0.5 ? gold : r > 0.37 ? gold : fract((a / 6.2832) * 12) < 0.5 !== r < 0.2 ? white : satin; }, { part: stage });
  const skin = kit.mat("skin", { surface: "wall", gain: 1, glow: 0.12 });
  const hair = kit.mat("hair", { surface: "wood", gain: 0.62 });
  const dancer = scene.part({ pivot: S, turns: 3, watch: { front: [0, 0, 1], most: Math.PI, upright: true } });
  scene.put(
    new Thing()
      .add(together(capsule([0, 0.02, 0], [0, 0.42, 0], 0.034), capsule([0.01, 0.42, 0], [0.2, 0.34, 0.03], 0.032), capsule([0.2, 0.34, 0.03], [0.02, 0.25, 0.03], 0.026)), (_x, y) => (y < 0.07 ? rose : skin))
      .add(shape((x, y, z) => { const r = flat(x, z); const a = Math.atan2(z, x); return Math.max(Math.abs(y - 0.5 + 0.08 * r + 0.035 * Math.sin(a * 11) * clamp(r / 0.3, 0, 1)) - 0.022, r - 0.33) * 0.7; }, [0, 0.5, 0], 0.38), (x, _y, z) => (flat(x, z) > 0.27 ? white : satin))
      .add(melted(0.03, ellipsoid(0, 0.58, 0, 0.062, 0.1, 0.05), sphere(0, 0.68, 0, 0.045)), rose)
      .add(sphere(0, 0.82, 0.005, 0.076), skin)
      .add(melted(0.02, ellipsoid(0, 0.855, -0.012, 0.08, 0.055, 0.078), sphere(0, 0.93, -0.02, 0.04)), hair)
      .add(ring(0, 0.91, -0.015, 0.045, 0.012), gold)
      .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.05, 0.68, 0], [s * 0.17, 0.82, 0.03], 0.022), capsule([s * 0.17, 0.82, 0.03], [s * 0.05, 1.02, 0.03], 0.02)])), skin),
    [S[0], FLOOR + 0.1, S[2]],
    { size: 0.98, part: dancer }
  );
  const sparkle = scene.burst({ at: [S[0], FLOOR + 0.7, S[2]], count: 90, mat: [kit.mat("glow"), white, satin], r: 0.024, speed: 0.95, gravity: 0.6, seconds: 1.9, ball: true, wide: 0.2, light: [1, 1, 0, 0] });

  // ── the works: a brass drum with pins against a steel comb, and the crank ──
  const X: Vec3 = [M[0] + 0.66, FLOOR + 0.16, M[2] + 0.22];
  const drum = scene.part({ pivot: X, axis: [1, 0, 0], turns: 2 });
  scene.add(tipped(cylinder(X[0], X[1], X[2], 0.13, 0.3, 0.01), X, [0, 0, 1], Math.PI / 2), (x, y, z) => { const a = Math.atan2(y - X[1], z - X[2]); return Math.abs(x - X[0]) > 0.27 ? { mat: gold, tone: 0.8 } : fract((a / 6.2832) * 9 + Math.floor((x + 9) / 0.055) * 0.37) < 0.28 && fract((x + 9) / 0.055) < 0.6 ? black : gold; }, { part: drum });
  scene.add(box(X[0], X[1] - 0.02, X[2] + 0.2, 0.28, 0.014, 0.075, 0.004), (x) => (fract((x + 9) / 0.055) < 0.24 ? dark : silver));
  const K: Vec3 = [M[0] + W + 0.02, 0.5, M[2] + 0.22];
  const crank = scene.part({ pivot: K, axis: [1, 0, 0], turns: 12, near: { reach: 0.4, at: [K[0] + 0.16, K[1] + 0.1, K[2]], wakes: true } });
  scene.add(together(pole([K[0], K[1], K[2]], [K[0] + 0.12, K[1], K[2]], 0.026), pole([K[0] + 0.12, K[1], K[2]], [K[0] + 0.12, K[1] + 0.22, K[2]], 0.022), capsule([K[0] + 0.12, K[1] + 0.22, K[2]], [K[0] + 0.27, K[1] + 0.22, K[2]], 0.044)), (x, y) => (y > K[1] + 0.17 && x > K[0] + 0.15 ? rose : gold), { part: crank });
  const note = (c: Vec3, goes: Vec3, mat: number, start: number) => { const look = { faces: goes, mat, start, light: [1, 1, 0, 0] as [number, number, number, number] }; return [{ at: c, r: 0.046, ...look }, ...[1, 2, 3, 4].map((k) => ({ at: [c[0] + 0.04, c[1] + k * 0.042, c[2]] as Vec3, r: 0.02, ...look })), { at: [c[0] + 0.08, c[1] + 0.15, c[2]] as Vec3, r: 0.028, ...look }]; };
  const tune = burstOf(scene, { speed: 0.02, gravity: -0.36, seconds: 3 }, Array.from({ length: 8 }, (_, i) => note([X[0] - 0.2 + (i % 4) * 0.14, X[1] + 0.2 + 0.06 * (i % 3), X[2]], [-0.5 + 0.15 * i, 1, 0.15], [gold, white, satin][i % 3], i / 9)).flat());

  // ── three mice on the edge, with a drum, a fiddle and a flute ──
  const mouse = (coat: number, dress: number): Thing =>
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.075, 0.1, 0.07), sphere(0, 0.225, 0.015, 0.066)), (_x, y) => (y < 0.15 ? dress : coat))
      .add(together(tipped(cylinder(-0.062, 0.3, 0, 0.046, 0.01, 0.006), [-0.062, 0.3, 0], [1, 0, 0], Math.PI / 2), tipped(cylinder(0.062, 0.3, 0, 0.046, 0.01, 0.006), [0.062, 0.3, 0], [1, 0, 0], Math.PI / 2)), (_x, _y, z) => (z > 0 ? satin : coat))
      .add(cone(0, 0, 0, 0.001, 0.001, 0.001), coat)
      .add(pole([0, 0.21, 0.06], [0, 0.2, 0.115], 0.034, 0.01), coat)
      .add(together(sphere(0, 0.2, 0.12, 0.014), sphere(-0.03, 0.245, 0.068, 0.012), sphere(0.03, 0.245, 0.068, 0.012)), black, { shadow: false })
      .add(capsule([0, 0.04, -0.06], [0.1, 0.06, -0.17], 0.012), satin);
  const [grey, brown] = [kit.mat("grey", { surface: "metal", gain: 1.1, glow: 0.1 }), kit.mat("brown", { surface: "wood", gain: 1.35, glow: 0.1 })];
  const EDGE = H + 0.06;
  const row = front - 0.035;
  const band = [0.12, 0.42, 0.72].map((x) => scene.part({ pivot: [M[0] + x, EDGE, row] }));
  scene.put(mouse(grey, sky).add(tipped(cylinder(0, 0.1, 0.12, 0.08, 0.04, 0.01), [0, 0.1, 0.12], [1, 0, 0], Math.PI / 2), (_x, _y, _z, _nx, _ny, nz) => (nz > 0.6 ? white : rose)), [M[0] + 0.12, EDGE, row], { yaw: 0.15, size: 1.05, part: band[0], looks: 0.9 });
  scene.put(mouse(brown, leaf).add(together(ellipsoid(0.075, 0.17, 0.085, 0.034, 0.05, 0.024), pole([0.075, 0.2, 0.085], [0.12, 0.31, 0.1], 0.011)), kit.mat("fiddle", { surface: "cloth", gain: 0.8 })).add(pole([-0.05, 0.13, 0.13], [0.16, 0.2, 0.13], 0.008), white), [M[0] + 0.42, EDGE, row], { yaw: 0, size: 1.05, part: band[1], looks: 0.9 });
  scene.put(mouse(kit.mat("white"), rose).add(pole([0, 0.195, 0.12], [0.18, 0.18, 0.17], 0.013), silver), [M[0] + 0.72, EDGE, row], { yaw: -0.2, size: 1.05, part: band[2], looks: 0.9 });
  const squeaks = burstOf(scene, { speed: 0.02, gravity: -0.4, seconds: 2.6 }, Array.from({ length: 6 }, (_, i) => note([M[0] + 0.12 + (i % 3) * 0.3, EDGE + 0.45, row + 0.05], [-0.3 + 0.1 * i, 1, 0.3], [white, kit.mat("glow")][i % 2], i / 7)).flat());

  // ── the drawer, with what is in it ──
  const drawer = scene.part({ shown: [0, 0, 0.55], near: { reach: 0.62, at: [M[0], 0.25, front], move: [0, 0, 0.1], stays: 1 } });
  scene.add(without(box(M[0], 0.25, M[2] + 0.08, W - 0.14, 0.115, D - 0.1, 0.01), box(M[0], 0.32, M[2] + 0.06, W - 0.2, 0.13, D - 0.17, 0.01)), (x, y, z, _nx, ny, nz) => (nz > 0.5 && z > front - 0.05 ? (inlay(x - M[0], y - 0.25, W - 0.24, 0.07) ? gold : { mat: wood, tone: 1.12 }) : ny > 0.5 && y < 0.24 ? { mat: rose, tone: 0.9 } : { mat: wood, tone: 0.9 }), { part: drawer });
  scene.add(together(sphere(M[0] - 0.42, 0.25, front + 0.02, 0.045), sphere(M[0] + 0.42, 0.25, front + 0.02, 0.045)), gold, { part: drawer });
  const pearls = Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 2; return sphere(M[0] - 0.45 + Math.cos(a) * 0.3 + 0.05 * Math.sin(a * 3), 0.235 + (i % 2) * 0.012, front - 0.3 + Math.sin(a) * 0.15, 0.036); });
  scene.add(together(...pearls), { mat: white, tone: 1.1 }, { part: drawer });
  scene.add(together(ring(M[0] + 0.12, 0.23, front - 0.26, 0.07, 0.018), ring(M[0] + 0.5, 0.23, front - 0.3, 0.1, 0.02)), gold, { part: drawer });
  scene.add(together(tipped(box(M[0] + 0.12, 0.26, front - 0.18, 0.03, 0.03, 0.03, 0.004), [M[0] + 0.12, 0.26, front - 0.18], [1, 0, 1], 0.7), ellipsoid(M[0] + 0.72, 0.24, front - 0.24, 0.06, 0.045, 0.05)), kit.mat("gem", { surface: "water", gain: 1.1, glow: 0.35 }), { part: drawer });
  const spill = scene.burst({ at: [M[0], 0.34, front + 0.28], count: 90, mat: [white, gold, white], r: 0.036, speed: 1.35, gravity: 2.4, seconds: 1.8, spread: 0.8, wide: 0.45, light: [1, 1, 0.3, 0] });

  // ── an egg of enamel and gold on wheels, and two white mice in front of it, drive round the table ──
  const DRIVE = 2.17;
  const [enamel, pearl] = [kit.mat("enamel", { surface: "water", gain: 0.86, glow: 0.32 }), kit.mat("pearl", { surface: "snow", gain: 0.95, glow: 0.4 })];
  const [team, coach] = onRails(scene, ringOf([0, 0, 0], DRIVE, 0, 16), { speed: 1.9, ring: true, laps: 1, starts: 12.4 }, [0.6]);
  const turned = (yaw: number, [x, y, z]: Vec3): Vec3 => [x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)];
  const beside = (of: typeof coach, by: Vec3): Vec3 => { const [x, y, z] = turned(of.yaw, by); return [of.at[0] + x, of.at[1] + y, of.at[2] + z]; };
  const across = (yaw: number): Vec3 => [Math.cos(yaw), 0, -Math.sin(yaw)];
  const runner = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.075, 0, 0.05, 0.052, 0.085), sphere(0, 0.098, 0.1, 0.042)), pearl)
    .add(together(...[-1, 1].map((k) => tipped(cylinder(k * 0.035, 0.143, 0.088, 0.03, 0.009, 0.005), [k * 0.035, 0.143, 0.088], [1, 0, 0], Math.PI / 2))), satin)
    .add(together(sphere(0, 0.09, 0.148, 0.013), sphere(-0.024, 0.11, 0.132, 0.011), sphere(0.024, 0.11, 0.132, 0.011)), black, { shadow: false })
    .add(together(...[-1, 1].flatMap((k) => [-0.05, 0.05].map((z) => capsule([k * 0.026, 0.05, z], [k * 0.028, 0.012, z + 0.012], 0.0135)))), satin)
    .add(capsule([0, 0.06, -0.08], [0, 0.1, -0.17], 0.0115), satin)
    .add(ring(0, 0.09, 0.062, 0.04, 0.0125), rose);
  const pair = [-1, 1].map((k) => {
    const at = beside(team, [k * 0.1, 0, 0]);
    const part = scene.part({ pivot: at, axis: across(team.yaw), swing: 0.17, start: k, with: { who: team.who, pace: 26 } });
    scene.put(runner, at, { yaw: team.yaw, size: 1.5, part });
    return part;
  });
  const body = scene.part({ pivot: coach.at, axis: [Math.sin(coach.yaw), 0, Math.cos(coach.yaw)], swing: 0.03, with: { who: coach.who, pace: 11 } });
  const EGG: Vec3 = [0, 0.3, 0];
  scene.put(
    new Thing()
      .add(shape((x, y, z) => { const v = (y - EGG[1]) / 0.2; return (flat(flat(x / 0.92, z), (y - EGG[1]) * 0.8) - 0.158 * (1 - 0.14 * v)) * 0.85; }, EGG, 0.24), (x, y, z) => {
        const [a, v] = [Math.atan2(x, z) / 6.2832, (y - EGG[1]) / 0.2];
        if (Math.abs(x) > 0.06 && Math.max(Math.abs(z) * 0.95, Math.abs(y - 0.33)) < 0.058) return { mat: kit.mat("lit"), tone: 1 };
        if (Math.abs(x) > 0.06 && Math.max(Math.abs(z) * 0.95, Math.abs(y - 0.33)) < 0.084) return gold;
        return Math.abs(v + 0.36) < 0.1 || v > 0.86 ? gold : Math.abs(fract(a * 6) - 0.5) < 0.07 ? pearl : enamel;
      })
      .add(together(sphere(0, 0.52, 0, 0.032), ...Array.from({ length: 6 }, (_, i) => sphere(0.052 * Math.cos(i * 1.047), 0.49, 0.052 * Math.sin(i * 1.047), 0.017))), pearl)
      .add(together(box(0, 0.115, 0, 0.055, 0.016, 0.21, 0.008), capsule([0, 0.115, 0.19], [0, 0.21, 0.24], 0.018), capsule([0, 0.115, -0.19], [0, 0.19, -0.23], 0.018)), gold)
      .add(together(...[-1, 1].map((k) => pole([k * 0.03, 0.12, 0.2], [k * 0.075, 0.085, 0.42], 0.0115))), gold)
      .add(melted(0.02, ellipsoid(0, 0.265, 0.235, 0.034, 0.05, 0.034), sphere(0, 0.335, 0.24, 0.033)), (_x, y) => (y < 0.3 ? rose : brown))
      .with(shadeOn(kit, 0.16, 0.24)),
    coach.at,
    { yaw: coach.yaw, size: 1.3, part: body }
  );
  for (const [z, r] of [[0.2, 0.1], [-0.18, 0.13]]) {
    const axle = beside(coach, [0, r, z]);
    const part = scene.part({ pivot: axle, axis: across(coach.yaw), with: { who: coach.who, rolls: 1 / r } });
    for (const k of [-1, 1]) scene.put(wheel(kit, r, 0.018, pearl, rose).add(together(...[0, 1].map((i) => tipped(box(0, r, 0, 0.024, r * 0.8, 0.016), [0, r, 0], [1, 0, 0], i * 1.571))), pearl), beside(coach, [k * 0.19, 0, z]), { yaw: coach.yaw, part });
  }


  // ── perfume, a candle, a rose and a sealed letter on the table ──
  const P: Vec3 = [-1.72, 0, 0.35];
  scene.add(melted(0.03, ellipsoid(P[0], 0.17, P[2], 0.2, 0.17, 0.15), cylinder(P[0], 0.02, P[2], 0.13, 0.02)), (_x, y) => ({ mat: kit.mat("scent", { surface: "bloom", gain: 1.02, glow: 0.12 }), tone: y < 0.2 ? 0.95 : 1.3 }));
  scene.add(together(cylinder(P[0], 0.37, P[2], 0.05, 0.05), pole([P[0], 0.42, P[2]], [P[0] - 0.1, 0.43, P[2] + 0.06], 0.02)), gold);
  const bulb = scene.part({ pivot: [P[0] + 0.22, 0.36, P[2] + 0.12], near: { reach: 0.34, at: [P[0] + 0.1, 0.3, P[2]], move: [-0.03, 0, -0.01] } });
  scene.add(together(capsule([P[0] + 0.03, 0.4, P[2]], [P[0] + 0.14, 0.36, P[2] + 0.07], 0.014), ellipsoid(P[0] + 0.23, 0.34, P[2] + 0.12, 0.085, 0.066, 0.066), capsule([P[0] + 0.3, 0.31, P[2] + 0.15], [P[0] + 0.33, 0.22, P[2] + 0.17], 0.016)), rose, { part: bulb });
  const mist = scene.burst({ at: [P[0] - 0.12, 0.44, P[2] + 0.07], count: 110, mat: kit.mat("scented air", { surface: "bloom", gain: 1.15, glow: 0.3, soft: true }), r: 0.036, speed: 1.15, gravity: 0.1, seconds: 1.9, spread: 0.42, way: [-0.8, 0.32, 0.5], wide: 0.02, light: [1, 1, 0, 0] });
  const C: Vec3 = [1.72, 0, 0.12];
  scene.add(together(cylinder(C[0], 0.02, C[2], 0.2, 0.02, 0.01), pole([C[0], 0.02, C[2]], [C[0], 0.16, C[2]], 0.05, 0.035), cylinder(C[0], 0.17, C[2], 0.085, 0.016)), gold);
  scene.add(cylinder(C[0], 0.35, C[2], 0.055, 0.18, 0.015), (_x, y) => ({ mat: white, tone: y > 0.46 ? 1.2 : 0.95 }));
  scene.put(kit.flames(0.17, 0.032, { count: 30, sparks: 0 }), [C[0], 0.55, C[2]]);
  scene.lamp([C[0], 0.66, C[2] + 0.06], { reach: 1.3, power: 0.95, group: 1, halo: 0.6 });
  const V: Vec3 = [1.42, 0, 0.98];
  const stem = scene.part({ pivot: [V[0], 0.24, V[2]], axis: [0, 0, 1], swing: 0.03, beats: 2, near: { reach: 0.4, at: [V[0], 0.55, V[2]], turn: 0.16 } });
  scene.add(lathe(V, [[0.01, 0.1], [0.12, 0.13], [0.24, 0.05], [0.3, 0.065]]), (_x, y) => (Math.abs(y - 0.13) < 0.02 ? gold : { mat: sky, tone: 0.95 }));
  scene.add(together(pole([V[0], 0.25, V[2]], [V[0] + 0.02, 0.68, V[2]], 0.014), ellipsoid(V[0] + 0.09, 0.48, V[2] + 0.01, 0.075, 0.018, 0.036), ellipsoid(V[0] - 0.07, 0.4, V[2] + 0.02, 0.07, 0.018, 0.036)), leaf, { part: stem });
  scene.add(melted(0.02, sphere(V[0] + 0.02, 0.75, V[2], 0.085), ring(V[0] + 0.02, 0.73, V[2], 0.075, 0.03), ring(V[0] + 0.02, 0.79, V[2], 0.045, 0.022)), (x, y, z) => ({ mat: rose, tone: 0.75 + 0.5 * fract((Math.atan2(z - V[2], x - V[0] - 0.02) / 6.2832) * 5 + y * 4) }), { part: stem });
  const petals = scene.burst({ at: [V[0] + 0.02, 0.74, V[2]], count: 64, mat: rose, r: 0.042, speed: 0.5, gravity: 0.8, seconds: 2.2, spread: 1.6, wide: 0.05 });
  const L: Vec3 = [-0.82, 0.02, 1.2];
  const paper = kit.mat("wall");
  const flap = scene.part({ pivot: [L[0] - 0.045, L[1] + 0.02, L[2] - 0.175], axis: [Math.cos(0.25), 0, -Math.sin(0.25)], near: { reach: 0.36, at: [L[0], 0.05, L[2]], turn: -0.6, stays: 0.8 } });
  scene.put(new Thing().add(box(0, 0, 0, 0.27, 0.014, 0.18, 0.004), (_x, _y, z, _nx, ny) => ({ mat: ny > 0.5 && z < 0.02 ? rose : paper, tone: 1.05 })), L, { yaw: 0.25 });
  scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(y - 0.026) - 0.01, -z - 0.18, z + 0.18 - (0.27 - Math.abs(x)) * 0.85) * 0.75, [0, 0.026, -0.05], 0.3), (x, _y, z) => ({ mat: paper, tone: z + 0.18 > (0.27 - Math.abs(x)) * 0.85 - 0.03 ? 0.75 : 1.15 })).add(cylinder(0, 0.045, 0.015, 0.044, 0.014, 0.006), rose), L, { yaw: 0.25, part: flap });
  const heart = (u: number, v: number) => { const [x, y] = [Math.abs(u), v]; return y > 0 ? flat(x - 0.5, y) < 0.5 : x + Math.abs(y) < 1; };
  const love = burstOf(scene, { speed: 0.02, gravity: -0.36, seconds: 3.2 }, [0, 1, 2].flatMap((n) => { const goes: Vec3 = [-0.4 + n * 0.4, 1, 0.05]; const s = 0.036 + 0.008 * (n % 2); const cells: [number, number][] = []; for (let v = 2; v >= -3; v--) for (let u = -3; u <= 3; u++) if (heart(u / 3, v / 2.6)) cells.push([u, v]); return cells.map(([u, v]) => ({ at: [L[0] - 0.32 + n * 0.32 + u * s, 0.3 + v * s + (n % 2) * 0.12, L[2]] as Vec3, faces: goes, r: s * 0.72, mat: rose, start: n * 0.3, light: [1, 1, 0, 0] as [number, number, number, number] })); }));

  // ── a butterfly pin that isn't one ──
  const B: Vec3 = up(0.78, 0.36, 0.09);
  const flutter = scene.part({ pivot: [0.1, B[1], 0.2] });
  const wing = kit.mat("wing", { surface: "light", gain: 0.95, glow: 0.35 });
  scene.put(new Thing().add(together(ellipsoid(-0.075, 0.05, 0, 0.07, 0.062, 0.012), ellipsoid(0.075, 0.05, 0, 0.07, 0.062, 0.012), ellipsoid(-0.055, -0.045, 0, 0.048, 0.045, 0.012), ellipsoid(0.055, -0.045, 0, 0.048, 0.045, 0.012)), (x, y) => (flat(Math.abs(x) - 0.085, y - 0.055) < 0.03 ? rose : wing)).add(capsule([0, -0.06, 0.01], [0, 0.075, 0.01], 0.015), black), B, { yaw: 0.15, size: 1.15, part: flutter });
  for (let i = 0; i < 26; i++) scene.disc({ at: [kit.between(-1.6, 1.6), kit.between(0.6, 2.4), kit.between(-0.6, 1)], faces: [0.2, 0.2, 1], r: 0.018, mat: kit.mat("glow"), moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });

  // ── what a touch does ──
  scene.spot("Turn the crank", [K[0] + 0.15, K[1] + 0.1, K[2]], 0.26, act.spin(crank, 3.4, 3), act.spin(drum, 3.4, 2), act.spin(stage, 3.4, 2), act.spin(dancer, 3.4, 2), act.burst(tune), act.burst(tune, 2.7));
  scene.spot("Make the dancer leap", [S[0], FLOOR + 0.62, S[2]], 0.34, act.spin(dancer, 1.3, 2, { move: [0, 0.4, 0] }), act.burst(sparkle, 0.35), act.spin(dancer, 1.5, -2, { move: [0, 0.5, 0], after: 1.5 }), act.burst(sparkle, 1.95));
  scene.spot("Conduct the mice", [M[0] + 0.42, EDGE + 0.2, row], 0.42, ...[0, 1, 2, 3].flatMap((i) => band.map((mouse, n) => act.hop(mouse, 0.4, 0.09, { after: i * 0.5 + (n % 2) * 0.25 }))), act.burst(squeaks), act.burst(squeaks, 2.3));
  scene.spot("Drive the coach round the box", { who: coach.who, at: beside(coach, [0, 0.36, 0]) }, 0.34, ...[team, coach].map(({ who }) => act.spin({ who, through: [0, 0, 0], along: [0, 1, 0] }, 4.6, 1)), ...pair.flatMap((mouse) => [0.2, 0.9, 1.6, 2.3].map((after, i) => act.hop(mouse, 0.5, 0.05 + 0.01 * i, { after }))));
  scene.spot("Open or close the drawer", [M[0] - 0.42, 0.25, front], 0.3, act.flip(drawer, 1.3, { move: [0, 0, 0.55] }));
  scene.spot("Scatter the pearls", [M[0] + 0.45, 0.25, front], 0.3, act.bow(drawer, 2, [0, 0, 0.3]), act.burst(spill, 0.35));
  scene.spot("Spray the perfume", [P[0] + 0.05, 0.28, P[2] + 0.05], 0.3, act.swing(bulb, 2.4, { move: [-0.035, 0, -0.01] }), act.burst(mist), act.burst(mist, 1.7));
  scene.spot("Light or put out the candle", [C[0], 0.45, C[2]], 0.3, act.lamps(1));
  scene.spot("Shake the rose", [V[0] + 0.02, 0.62, V[2]], 0.26, act.swing(stem, 1.6, { turn: 0.22 }), act.burst(petals, 0.1));
  scene.spot("Open the love letter", [L[0], 0.06, L[2]], 0.3, act.go(flap, 4.6, { turn: -2.6 }), act.burst(love, 0.7));
  scene.spot("Let the butterfly out", B, 0.24, act.spin(flutter, 6, 1, { move: [0, 0.55, 0] }), ...[0, 1, 2, 3, 4, 5].map((i) => act.hop(flutter, 0.8, 0.12, { after: 0.2 + i * 0.85 })));
  scene.spot("Switch the mirror's bulbs", up(0, 1.27, 0.08), 0.4, act.lamps(0));
  return scene;
}
