import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { leaning } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";

export function alienGarden(): Scene {
  const scene = new Scene("alien-garden", "Alien garden", { rock: "#5D4C94", grass: "#2FBFA8", wall: "#E4D4FF", roof: "#C44CE8", wood: "#74408C", water: "#36E4DC", light: "#C6FF5E", pine: "#2C7C98", cloth: "#FF4E8E", bloom: "#FF9E58", metal: "#9CACE0", snow: "#F2F4FF" });
  scene.about = "Plants that snap, plants that stare, a pod about to open and the one who waters them.";
  scene.words = "aliens flowers space planet mushrooms monster";
  scene.view = { yaw: 0.34, pitch: 0.33, distance: 17.8, target: [0, 0.32, 0] };
  scene.light = "night";
  scene.lampColour = "#B8FF72";
  scene.sky = skyLike("pattern-malachite", { stops: ["#0B0626", "#1A0E44", "#2E1862", "#4E2C82", "#8450A0"] });
  const kit = new Kit(scene, 4242);
  const [moss, rock, violet, plum, pink, orange, white, black, lime, teal, blue, tin] = [kit.mat("grass", { gain: 1.05 }), kit.mat("rock"), kit.mat("roof"), kit.mat("wood"), kit.mat("cloth"), kit.mat("bloom"), kit.mat("white"), kit.mat("black"), kit.mat("brass", { gain: 0.8 }), kit.mat("water"), kit.mat("pine", { gain: 1.15 }), kit.mat("metal")];

  // ── a round piece of ground with a pond, and two holes something lives in ──
  const WORM: Vec3 = [-0.18, -0.3, -0.86];
  const R = 0.78;
  const mouths: [number, number][] = [[WORM[0] - R * 0.92, WORM[2]], [WORM[0] + R * 0.92, WORM[2]]];
  const GEYSER: [number, number] = [1.72, -0.72];
  const pond = (x: number, z: number) => (flat((x - 1.18) / 0.72, (z - 0.78) / 0.46) - 1) * 0.5 + 0.05 * noise(x * 3, 5, z * 3);
  const rim = (x: number, z: number, at: [number, number], r: number) => { const d = flat(x - at[0], z - at[1]) / r; return d < 1 ? -0.34 * (1 - d * d) : 0.1 * Math.exp(-((d - 1.15) ** 2) * 9); };
  const { edge, ground } = kit.island({
    r: 2.05,
    long: 1.22,
    seed: 8,
    deep: 1.5,
    uneven: 0.7,
    hill: (x, z) => rim(x, z, mouths[0], 0.24) + rim(x, z, mouths[1], 0.24) + rim(x, z, GEYSER, 0.2) - 0.24 * clamp(-pond(x, z) * 6, 0, 1),
    paint: (x, z) => {
      const hole = Math.min(...[...mouths, GEYSER].map((m) => flat(x - m[0], z - m[1])));
      if (hole < 0.2) return { mat: rock, tone: 0.4 + hole * 1.4 };
      if (hole < 0.34 || pond(x, z) < 0.05) return { mat: plum, tone: 1.1 + 0.2 * noise(x * 8, 1, z * 8) };
      return { mat: moss, tone: 0.86 + 0.24 * noise(x * 1.9, 2, z * 1.9) + 0.14 * noise(x * 8, 3, z * 8) };
    },
  });
  const on = (x: number, z: number): Vec3 => [x, ground(x, z), z];
  const glowing = kit.mat("glowing", { surface: "water", gain: 1.1, glow: 0.55, group: 0 });
  scene.add(shape((x, y, z) => Math.max(pond(x, z), Math.abs(y + 0.07) - 0.025), [1.18, -0.07, 0.78], 0.9), (x, _y, z) => ({ mat: glowing, tone: 0.85 + 0.2 * noise(x * 3, 1, z * 3) + (pond(x, z) > -0.05 ? 0.4 : 0) }), { moves: DISC.glint, shadow: false });
  scene.lamp([1.18, 0.16, 0.78], { reach: 1.0, power: 0.8 });
  kit.tufts(420, [2.4, 2.0], ground, (x, z) => flat(x, z) < edge(x, z) - 0.12 && pond(x, z) > 0.08 && Math.min(...[...mouths, GEYSER].map((m) => flat(x - m[0], z - m[1]))) > 0.36, { mat: "grass", flowers: ["bloom", "cloth", "glow"], often: 0.14, tall: 1.2 });

  // ── the plant that snaps ──
  const P = on(-1.5, 0.18);
  const NECK: Vec3 = [P[0] + 0.24, P[1] + 0.86, P[2] + 0.16];
  const stem = scene.part({ pivot: P, axis: [0, 0, 1], swing: 0.05, beats: 2 });
  scene.add(melted(0.05, capsule([P[0], P[1] - 0.05, P[2]], [P[0] - 0.14, P[1] + 0.34, P[2]], 0.085), capsule([P[0] - 0.14, P[1] + 0.34, P[2]], [P[0] - 0.02, P[1] + 0.66, P[2] + 0.06], 0.075), capsule([P[0] - 0.02, P[1] + 0.66, P[2] + 0.06], NECK, 0.07)), (_x, y) => ({ mat: blue, tone: fract(y / 0.11) < 0.3 ? 1.25 : 0.95 }), { part: stem });
  scene.put(new Thing().add(together(...[0, 1, 2, 3, 4].map((i) => { const a = i * 1.257 + 0.4; return melted(0.02, capsule([0, 0.02, 0], [Math.cos(a) * 0.24, 0.14, Math.sin(a) * 0.24], 0.045), capsule([Math.cos(a) * 0.24, 0.14, Math.sin(a) * 0.24], [Math.cos(a) * 0.42, 0.03, Math.sin(a) * 0.42], 0.03)); })), { mat: blue, tone: 1.15 }), P);
  const FACE = 0.62;
  const jawAxis: Vec3 = [Math.cos(FACE), 0, -Math.sin(FACE)];
  const jaws = [1, -1].map((up) => {
    const part = scene.part({ pivot: NECK, axis: jawAxis, swing: up * 0.07, beats: 3 });
    const half = new Thing()
      .add(shape((x, y, z) => { const v = y * up; return Math.max(ellipsoid(0, 0, 0.2, 0.25, 0.26, 0.33).dist(x, y, z), -v, -ellipsoid(0, 0, 0.22, 0.19, 0.17, 0.27).dist(x, y, z)); }, [0, up * 0.12, 0.2], 0.4), (x, y, z) => {
        const inside = ellipsoid(0, 0, 0.2, 0.25, 0.26, 0.33).dist(x, y, z) < -0.03;
        if (inside) return { mat: pink, tone: 1 };
        return noise(x * 11, y * 11 + up * 5, z * 11) > 0.2 ? { mat: lime, tone: 1.1 } : { mat: violet, tone: 1 };
      });
    for (let i = 0; i < 9; i++) { const a = -1.75 + i * 0.4375; half.add(cone(Math.sin(a) * 0.215, up * -0.035, 0.2 + Math.cos(a) * 0.29, up > 0 ? 0.004 : 0.03, up > 0 ? 0.03 : 0.004, 0.05), white); }
    // Open a little while it waits.
    scene.put(leaning(half, [1, 0, 0], -up * 0.32), NECK, { yaw: FACE, part });
    return part;
  });

  // ── plants that stare: they follow whoever is there ──
  const eyes = [[-0.7, 0.98, 0.62, 0.15], [-0.36, 0.72, 0.86, 0.17], [-1.16, 1.12, 0.58, 0.13]].map(([x, z, h, r], i) => {
    const at = on(x, z);
    scene.add(capsule([at[0], at[1] - 0.05, at[2]], [at[0], at[1] + h - r * 0.7, at[2]], 0.032), (_x, y) => ({ mat: plum, tone: fract(y / 0.09) < 0.3 ? 1.5 : 1.1 }));
    scene.add(ellipsoid(at[0], at[1] + h - r * 0.72, at[2], r * 0.8, r * 0.45, r * 0.8), { mat: violet, tone: 0.95 });
    const c: Vec3 = [at[0], at[1] + h, at[2]];
    const part = scene.part({ pivot: c, axis: [0.15, 1, 0], swing: 0.5, beats: 1 + i, start: i * 0.31 });
    const iris = [orange, teal, pink][i];
    scene.put(new Thing().add(sphere(0, 0, 0, r), (px, py, pz) => { const d = pz > 0 ? flat(px, py - 0.01) / r : 9; return d < 0.3 ? black : d < 0.62 ? { mat: iris, tone: 0.9 + 0.4 * d } : { mat: white, tone: 1 }; }).add(sphere(-r * 0.24, r * 0.26, r * 0.93, r * 0.1), white), c, { yaw: 0.3, part });
    return { part, c };
  });

  // ── a pod with somebody in it ──
  const O = on(0.3, 1.3);
  const halves = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [O[0] + s * 0.03, O[1] + 0.03, O[2]], axis: [0, 0, 1], swing: -s * 0.03, beats: 3 });
    scene.put(new Thing().add(shape((x, y, z) => Math.max(Math.abs(uneven(ellipsoid(0, 0.24, 0, 0.17, 0.25, 0.17), 0.012, 8, 2).dist(x, y, z)) - 0.02, -s * x), [s * 0.06, 0.24, 0], 0.3), (x, y, z) => ({ mat: Math.abs(x) < 0.03 ? lime : violet, tone: 0.9 + 0.3 * Math.abs(Math.sin(Math.atan2(z, x) * 5)) + 0.2 * (y - 0.2) })), O, { part });
    return part;
  });
  const green = kit.mat("alien", { surface: "light", gain: 0.82, glow: 0.22, grain: 0.05 });
  const small = (o: { arm?: boolean } = {}) =>
    new Thing()
      .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.07, 0.09, 0.06), ellipsoid(0, 0.27, 0.005, 0.115, 0.1, 0.095)), green)
      .add(together(capsule([-0.03, 0.02, 0.01], [-0.035, 0.06, 0], 0.026), capsule([0.03, 0.02, 0.01], [0.035, 0.06, 0], 0.026), capsule([-0.06, 0.14, 0.01], [-0.12, o.arm ? 0.08 : 0.2, 0.05], 0.019), capsule([0.06, 0.14, 0.01], [0.12, o.arm ? 0.12 : 0.21, 0.07], 0.019)), { mat: green, tone: 0.9 })
      .add(together(ellipsoid(-0.045, 0.27, 0.083, 0.032, 0.042, 0.022), ellipsoid(0.045, 0.27, 0.083, 0.032, 0.042, 0.022)), black)
      .add(together(sphere(-0.036, 0.287, 0.104, 0.01), sphere(0.054, 0.287, 0.104, 0.01)), white)
      .add(together(...[-1, 1].map((s) => pole([s * 0.04, 0.35, 0], [s * 0.075, 0.45, 0], 0.011))), green)
      .add(together(sphere(-0.075, 0.46, 0, 0.026), sphere(0.075, 0.46, 0, 0.026)), pink);
  const baby = scene.part({ pivot: [O[0], O[1] + 0.2, O[2]], axis: [0, 1, 0], shown: [0, 0.3, 0] });
  scene.put(small(), [O[0], O[1] + 0.05, O[2]], { yaw: 0.35, size: 0.82, part: baby });

  // ── the gardener, a can that glows, and what grows from it ──
  const G = on(0.38, 0.3);
  scene.put(small({ arm: true }).add(together(cylinder(0, 0.375, 0, 0.16, 0.012, 0.006), cone(0, 0.42, 0, 0.09, 0.02, 0.05)), tin), G, { yaw: 0.9, size: 1.5 });
  const C: Vec3 = [G[0] + 0.26, G[1] + 0.2, G[2] + 0.06];
  const can = scene.part({ pivot: [C[0], C[1] + 0.06, C[2]], axis: [0, 0, 1] });
  scene.put(new Thing().add(cylinder(0, 0.05, 0, 0.075, 0.065, 0.014), (_x, y) => ({ mat: y > 0.08 ? glowing : tin, tone: 1 })).add(capsule([0.06, 0.03, 0], [0.19, 0.13, 0], 0.018), tin).add(tipped(cone(0.2, 0.145, 0, 0.016, 0.042, 0.018), [0.2, 0.145, 0], [0, 0, 1], -0.8), tin).add(tipped(ring(-0.06, 0.08, 0, 0.055, 0.012), [-0.06, 0.08, 0], [1, 0, 0], Math.PI / 2), tin), C, { part: can });
  const sprouts = scene.part({ pivot: [C[0] + 0.42, 0, C[2] + 0.1], axis: [0, 1, 0], shown: [0, 0.3, 0] });
  for (const [i, [x, z]] of [[0.56, 0.06], [0.7, -0.08], [0.82, 0.06], [0.68, 0.12], [0.95, -0.04]].entries()) {
    const at = on(G[0] + x, G[2] + z - 0.02);
    const colour = [pink, orange, lime, violet, teal][i];
    const curl = new Thing().add(melted(0.02, capsule([0, 0, 0], [0.01, 0.16, 0], 0.02), capsule([0.01, 0.16, 0], [0.06, 0.24, 0], 0.018)), { mat: green, tone: 1.1 }).add(tipped(ring(0.075, 0.28, 0, 0.042, 0.021), [0.075, 0.28, 0], [1, 0, 0], Math.PI / 2), { mat: colour, tone: 1.3 });
    scene.put(curl, [at[0], at[1] - 0.33, at[2]], { yaw: i * 1.3, size: 1.05, part: sprouts });
  }

  // ── the worm: a part of a circle that waits below and comes up on the other side ──
  const worm = scene.part({ pivot: WORM, axis: [0, 0, 1], shown: [0, 1.2, 0.4] });
  const flesh = kit.mat("worm", { surface: "bloom", gain: 0.95, glow: 0.14, grain: 0.08 });
  scene.add(
    shape((x, y, z) => {
      const [u, v] = [x - WORM[0], y - WORM[1]];
      // How far along the arc, from its tail to its head; straight down is the middle.
      const a = Math.atan2(u, -v);
      const s = clamp(a, -1.12, 1.12);
      const thick = 0.125 * (s < -0.5 ? 1 - ((-0.5 - s) / 0.62) ** 2 * 0.75 : 1) + 0.012 * Math.sin(s * 26);
      return Math.hypot(u - R * Math.sin(s), v + R * Math.cos(s), z - WORM[2]) - thick;
    }, [WORM[0], WORM[1] - R * 0.7, WORM[2]], R + 0.1),
    (x, y) => { const a = Math.atan2(x - WORM[0], WORM[1] - y); return { mat: a > 1.02 ? pink : flesh, tone: fract(a / 0.24) < 0.3 ? 0.68 : 1.05 }; },
    { part: worm }
  );
  // Its mouth, with a ring of teeth, looks the way it swims.
  const HEAD: Vec3 = [WORM[0] + R * Math.sin(1.2), WORM[1] - R * Math.cos(1.2), WORM[2]];
  for (let i = 0; i < 7; i++) { const a = i * 0.898; const up: Vec3 = [Math.sin(1.2), -Math.cos(1.2), 0]; const ahead: Vec3 = [Math.cos(1.2), Math.sin(1.2), 0]; const at = [0, 1, 2].map((k) => HEAD[k] + up[k] * Math.cos(a) * 0.075 + (k === 2 ? Math.sin(a) * 0.075 : 0) + ahead[k] * 0.05) as Vec3; scene.add(sphere(...at, 0.024), white, { part: worm }); }

  // ── plants like lanterns that float on strings, mushrooms that glow, a gourd somebody lives in ──
  const floats = [[-1.95, -0.5, 1.35, 0.17, pink], [1.02, -1.18, 1.5, 0.19, teal], [2.02, 0.24, 1.12, 0.15, orange]].map(([x, z, h, r, mat], i) => {
    const at = on(x, z);
    const part = scene.part({ pivot: at, axis: [Math.cos(i), 0, Math.sin(i)], swing: 0.08, move: [0, 0.03, 0], beats: 2 + (i & 1), start: i * 0.3 });
    for (let y = -0.4; y < h - r * 0.5; y += 0.028) scene.disc({ at: [at[0] + 0.03 * Math.sin(y * 7), at[1] + y, at[2]], faces: [0.2, 0.1, 0.9], r: 0.014, mat: plum, moves: DISC.part + part, tone: 1.5 });
    const bell = kit.mat(`bell ${i}`, { surface: (["cloth", "water", "bloom"] as const)[i], gain: 1.1, glow: 0.45, group: 0, grain: 0.05 });
    void mat;
    scene.put(new Thing().add(shape((px, y, pz) => Math.max(ellipsoid(0, 0, 0, r, r * 1.05, r).dist(px, y, pz), -r * 0.35 - 0.03 * Math.cos(Math.atan2(pz, px) * 7) - y), [0, 0.02, 0], r * 1.1), (px, y, pz) => ({ mat: bell, tone: 0.85 + 0.25 * Math.abs(Math.sin(Math.atan2(pz, px) * 3.5)) + 0.4 * y })).add(together(...[0, 1, 2, 3].map((k) => capsule([Math.cos(k * 1.57) * r * 0.5, -r * 0.3, Math.sin(k * 1.57) * r * 0.5], [Math.cos(k * 1.57 + 0.4) * r * 0.62, -r * 1.35, Math.sin(k * 1.57 + 0.4) * r * 0.62], 0.016))), { mat: bell, tone: 1.2 }).lamp([0, 0, 0.1], { reach: 0.75, power: 0.8, halo: 0.35 }), [at[0], at[1] + h, at[2]], { part });
    return { part, at: [at[0], at[1] + h, at[2]] as Vec3 };
  });
  const shine = kit.mat("mushroom", { surface: "light", gain: 0.95, glow: 0.7, group: 0 });
  for (const [x, z, h, r] of [[-2.05, 0.82, 0.3, 0.13], [-1.86, 0.98, 0.2, 0.09], [1.7, 1.3, 0.26, 0.11], [0.62, -1.42, 0.34, 0.14], [0.84, -1.5, 0.2, 0.09]] as const) scene.put(new Thing().add(pole([0, -0.04, 0], [0, h, 0], r * 0.3, r * 0.22), kit.mat("wall")).add(shape((X, y, Z) => Math.max(ellipsoid(0, h, 0, r, r * 0.8, r).dist(X, y, Z), h - 0.02 - y), [0, h + r * 0.3, 0], r * 1.1), shine, { shadow: false }), on(x, z));
  for (const at of [[-1.95, 0.4, 0.95], [0.74, 0.45, -1.36]] as Vec3[]) scene.lamp(at, { reach: 0.8, power: 0.9, halo: 0.2 });
  const H = on(-1.28, -1.02);
  scene.put(
    new Thing()
      .add(without(melted(0.12, ellipsoid(0, 0.3, 0, 0.36, 0.34, 0.34), ellipsoid(0.03, 0.72, 0, 0.2, 0.22, 0.2)), ellipsoid(0, 0.18, 0.33, 0.11, 0.18, 0.09)), (x, _y, z) => ({ mat: orange, tone: 0.8 + 0.34 * Math.abs(Math.sin(Math.atan2(z, x) * 5)) }))
      .add(melted(0.03, capsule([0.03, 0.9, 0], [0.06, 1.06, 0], 0.04), capsule([0.06, 1.06, 0], [0.18, 1.12, 0], 0.028)), blue)
      .add(ellipsoid(0, 0.17, 0.27, 0.1, 0.16, 0.02), kit.mat("lit"), { shadow: false })
      .add(sphere(0.02, 0.74, 0.18, 0.055), kit.mat("lit"), { shadow: false })
      .lamp([0, 0.24, 0.5], { reach: 0.7, power: 0.8 }),
    [H[0], H[1] - 0.02, H[2]],
    { yaw: 0.35, size: 1.05 }
  );
  for (let i = 0; i < 46; i++) scene.disc({ at: [2.7 * (shadeOf(i, 1) * 2 - 1), 0.4 + 1.7 * shadeOf(i, 2), 1.6 * (shadeOf(i, 3) * 2 - 1)], faces: [0, 0.2, 1], r: 0.014 + 0.012 * shadeOf(i, 4), mat: kit.mat("glow"), moves: DISC.firefly, start: shadeOf(i, 5), light: [1, 0, 0, 0] });

  const spit = scene.burst({ at: [NECK[0] + Math.sin(FACE) * 0.4, NECK[1], NECK[2] + Math.cos(FACE) * 0.4], count: 50, mat: lime, r: 0.026, speed: 0.8, gravity: 1.4, seconds: 1.1, spread: 0.8, wide: 0.08, way: unit([Math.sin(FACE), 0.4, Math.cos(FACE)]), light: [1, 0.9, 0.5, 0] });
  const slime = scene.burst({ at: [O[0], O[1] + 0.4, O[2]], count: 70, mat: [lime, violet], r: 0.028, speed: 1.0, gravity: 1.8, seconds: 1.2, spread: 0.9, wide: 0.08, light: [1, 0.9, 0.4, 0] });
  const wet = kit.mat("juice", { surface: "water", gain: 1.2, glow: 0.7, soft: true });
  const juice = scene.burst({ at: [C[0] + 0.24, C[1] + 0.06, C[2]], count: 110, mat: wet, r: 0.024, speed: 0.55, gravity: 1.9, seconds: 0.85, spread: 0.3, wide: 0.03, way: [1, 0.2, 0.1], light: [1, 0.9, 0.4, 0] });
  const erupt = [0, 1].map((k) => scene.burst({ at: [GEYSER[0], ground(...GEYSER) + 0.2, GEYSER[1]], count: 200, mat: k ? wet : kit.mat("mist"), r: k ? 0.036 : 0.06, speed: k ? 3.2 : 2.5, gravity: k ? 2.6 : 0.9, seconds: 1.8, spread: 0.18, wide: 0.05, light: [1, 0.9, 0.5, 0] }));
  const dirt = mouths.map(([x, z]) => scene.burst({ at: [x, 0.1, z], count: 80, mat: plum, r: 0.036, speed: 1.0, gravity: 2.4, seconds: 1.1, spread: 0.8, wide: 0.12, light: [1, 0.9, 0.3, 0] }));

  scene.spot("Feed the snapping plant", [NECK[0] + 0.14, NECK[1] + 0.04, NECK[2] + 0.18], 0.4, act.go(stem, 3.4, { turn: -0.14 }), ...[0.1, 0.65, 1.2].flatMap((t) => jaws.map((p, i) => act.hop(p, 0.5, 0, { turn: (i ? 1 : -1) * 0.42, after: t }))), act.burst(spit, 0.6), act.burst(spit, 1.2));
  scene.spot("Make the eye plants look around", [eyes[1].c[0] - 0.24, 0.82, eyes[1].c[2] + 0.08], 0.4, ...eyes.map((e, i) => act.spin(e.part, 2.4, i & 1 ? -1 : 1, { after: i * 0.25 })));
  scene.spot("Hatch the pod", [O[0], O[1] + 0.26, O[2]], 0.28, act.swing(halves[0], 0.9, { turn: 0.1 }), act.swing(halves[1], 0.9, { turn: 0.1 }), act.go(halves[0], 5, { turn: 1.15, after: 0.7 }), act.go(halves[1], 5, { turn: -1.15, after: 0.7 }), act.burst(slime, 1.0), act.go(baby, 4.2, { move: [0, 0.16, 0], after: 1.1 }), act.hop(baby, 0.5, 0.18, { after: 2.6 }), act.swing(baby, 1.6, { turn: 0.7, after: 2.4 }));
  scene.spot("Water the sprouts", [C[0] + 0.02, C[1] + 0.08, C[2]], 0.26, act.go(can, 3.6, { turn: -0.75, move: [0.04, 0.1, 0] }), ...[0.9, 1.3, 1.7].map((t) => act.burst(juice, t)), act.flip(sprouts, 1.8, { move: [0, 0.33, 0], after: 1.3 }));
  scene.spot("Set off the geyser", [GEYSER[0], 0.18, GEYSER[1]], 0.32, ...[0, 0.5, 1.0, 1.5].flatMap((t) => [act.burst(erupt[0], t), act.burst(erupt[1], t)]));
  scene.spot("Wake the worm", [WORM[0], 0.14, WORM[2]], 0.46, act.spin(worm, 4.2, 1), act.burst(dirt[1], 0.7), act.burst(dirt[0], 1.7), act.burst(dirt[1], 2.4), act.burst(dirt[0], 3.0));
  scene.spot("Let the bell plants rise", floats[1].at, 0.32, ...floats.map((f, i) => act.go(f.part, 4.4, { move: [0, 0.34, 0], turn: i & 1 ? 0.2 : -0.2, after: i * 0.3 })));
  scene.spot("Switch the glowing plants", [H[0] + 0.05, H[1] + 0.36, H[2] + 0.36], 0.34, act.lamps(0));
  return scene;
}
