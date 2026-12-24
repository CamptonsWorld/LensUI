import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crystal, leaning, person, streak } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, melted, noise, pole, shape, sphere, together, turning, uneven, unit, type Vec3 } from "../shapes";

interface Ball {
  at: Vec3;
  r: number;
  part: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The turn that takes "up" to a direction `n`. */
const tilt = (n: Vec3): [Vec3, number] => {
  const across = flat(n[0], n[2]);
  return [across < 0.001 ? [1, 0, 0] : [n[2] / across, 0, -n[0] / across], Math.acos(clamp(n[1], -1, 1))];
};

/** A thing that stands on a ball: its up points away from the middle, and `ahead`, if given, is where its front points. */
const standing = (t: Thing, n: Vec3, o: { yaw?: number; ahead?: Vec3 } = {}): Thing => {
  const [axis, angle] = tilt(n);
  const there = turning(axis, angle);
  const yaw = o.ahead ? Math.atan2(along(o.ahead, there(1, 0, 0)), along(o.ahead, there(0, 0, 1))) : (o.yaw ?? 0);
  return leaning(new Thing().with(t, [0, 0, 0], yaw), axis, angle);
};

/** Places spread evenly over a ball, like the seeds of a sunflower. */
const spread = (count: number, from = 0): Vec3[] => Array.from({ length: count }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(i * 2.39996 + from) * r, y, Math.sin(i * 2.39996 + from) * r];
});

export function tinyPlanets(): Scene {
  const scene = new Scene("tiny-planets", "Tiny planets", { rock: "#8C6A78", grass: "#6ED16A", wall: "#FFD6AC", roof: "#FF7A45", wood: "#A8683F", water: "#3FB0F2", light: "#FFDA5E", pine: "#2A8A6E", cloth: "#E8404F", bloom: "#FFC93C", metal: "#9AA8D0", snow: "#F6FBFF" });
  scene.about = "Six planets no wider than a street, each with a sky, a season and somebody at home.";
  scene.words = "space solar system sun moon rocket comet farm sheep ocean whale lighthouse ice penguin igloo desert camel pyramid city train ring volcano";
  scene.view = { yaw: 0.14, pitch: 0.1, distance: 17.2, target: [0, 0.02, 0] };
  scene.light = "night";
  scene.lampColour = "#FFE9B8";
  scene.air.rise = [0.42, 0.62, 2, 1];
  scene.sky = skyLike("lens-cloud", { stops: ["#0A0B2C", "#1A1A5A", "#283A92", "#3673BC", "#7553C2", "#BC60C6", "#FFB0AC"], handles: [{ x: 0.5, y: 0.36 }], tone: "none", exposure: 0, vignette: 0.2 });
  const kit = new Kit(scene, 2101);
  const [white, black, wood, red, orange, gold, skin, sand, stone, steel, leaf] = [kit.mat("white", { glow: 0.5 }), kit.mat("black"), kit.mat("wood", { glow: 0.4 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("roof", { glow: 0.45 }), kit.mat("gold", { surface: "light", gain: 0.92, glow: 0.5 }), kit.mat("skin", { surface: "wall", gain: 1.03, glow: 0.8 }), kit.mat("dune", { surface: "light", gain: 0.94, glow: 0.4 }), kit.mat("stone", { glow: 0.4 }), kit.mat("metal", { glow: 0.4 }), kit.mat("grass", { glow: 0.4 })];
  const [navy, crust] = [kit.mat("navy", { surface: "metal", gain: 0.36, glow: 0.45 }), kit.mat("crust", { surface: "rock", gain: 0.6, glow: 0.4 })];
  kit.mat("pine", { gain: 1.1, glow: 0.4 });
  const [sea, ice, lava, sun, window, flame] = [kit.mat("sea", { surface: "water", gain: 0.92, glow: 0.42 }), kit.mat("ice", { surface: "water", gain: 1.2, glow: 0.6 }), kit.mat("lava", { surface: "roof", gain: 1.2, glow: 1 }), kit.mat("sun", { surface: "bloom", gain: 1.02, glow: 1, group: 0 }), kit.mat("window", { surface: "bloom", gain: 1.12, glow: 1, group: 1 }), kit.mat("glow")];

  const ball = (at: Vec3, r: number, axis: Vec3, turns: number, paint: (n: Vec3) => Paint, rough = 0): Ball => {
    const part = scene.part({ pivot: at, axis: unit(axis), turns });
    const skinOf = sphere(...at, r);
    scene.add(rough ? uneven(skinOf, rough, 3, at[0] * 9) : skinOf, (x, y, z) => paint(unit([x - at[0], y - at[1], z - at[2]])), { part });
    return { at, r, part };
  };
  const on = (b: Ball, n: Vec3, up = 0): Vec3 => [b.at[0] + n[0] * (b.r + up), b.at[1] + n[1] * (b.r + up), b.at[2] + n[2] * (b.r + up)];
  const place = (b: Ball, n: Vec3, t: Thing, o: { yaw?: number; ahead?: Vec3; size?: number; up?: number; part?: number } = {}) => scene.put(standing(t, n, o), on(b, n, (o.up ?? 0) - 0.012), { size: o.size, part: o.part ?? b.part });
  /** Something that goes round a ball by itself: where it starts, and which way it goes. */
  const roaming = (b: Ball, n: Vec3, way: Vec3, turns: number, t: Thing, o: { size?: number; up?: number } = {}): number => {
    const ahead = unit([way[0] - n[0] * along(way, n), way[1] - n[1] * along(way, n), way[2] - n[2] * along(way, n)]);
    const part = scene.part({ pivot: b.at, axis: cross(n, ahead), turns });
    place(b, n, t, { ...o, ahead, part });
    return part;
  };
  const far = (n: Vec3, from: Vec3, near: number) => along(n, from) < near;

  // ── the little sun, asleep ──
  const SUN: Vec3 = [0.02, 0.36, -0.6];
  scene.put(new Thing()
    .add(sphere(0, 0, 0, 0.3), (x, y, z) => {
      const eye = Math.abs(flat(Math.abs(x) - 0.105, y - 0.045) - 0.045) < 0.017 && y < 0.05;
      const smile = Math.abs(flat(x, y + 0.055) - 0.05) < 0.017 && y < -0.055;
      return z > 0 && (eye || smile) ? black : { mat: sun, tone: z > 0 && flat(Math.abs(x) - 0.17, y + 0.06) < 0.04 ? 0.8 : 1.02 };
    }, { shadow: false }), SUN, { yaw: 0.14 });
  const rays = scene.part({ pivot: SUN, axis: unit([0.14, 0, 1]), turns: 1 });
  scene.put(new Thing().add(together(...Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 2 ? 0.44 : 0.49;
    return pole([Math.cos(a) * 0.355, Math.sin(a) * 0.355, 0], [Math.cos(a) * long, Math.sin(a) * long, 0], 0.034, 0.012);
  })), (x, y) => ({ mat: sun, tone: 0.98 - 0.5 * (flat(x, y) - 0.33) }), { shadow: false }), SUN, { yaw: 0.14, part: rays });
  scene.lamp(SUN, { reach: 3.4, power: 1.6, group: 0, halo: 0.62 });

  // ── the green one ──
  const CHILD = unit([0.42, 0.9, 0.12]);
  const field = ball([-1.3, 0.44, 0.1], 0.5, CHILD, 1, (n) => {
    const path = Math.abs(along(n, unit([0.3, -0.2, 0.93])) - 0.12 + 0.06 * noise(n[0] * 3, n[1] * 3, n[2] * 3));
    return path < 0.055 ? { mat: sand, tone: 0.9 } : { mat: leaf, tone: noise(n[0] * 3.2, n[1] * 3.2, n[2] * 3.2) > 0.12 ? 1.08 : 0.88 };
  });
  const cottage = new Thing()
    .add(box(0, 0.08, 0, 0.1, 0.09, 0.08, 0.006), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(x + 0.045) < 0.028 && y < 0.115 ? { mat: red, tone: 0.9 } : nz > 0.5 && Math.abs(x - 0.045) < 0.028 && Math.abs(y - 0.095) < 0.028 ? window : { mat: white, tone: 1 }))
    .add(gable(0, 0.165, 0, 0.12, 0.105, 0.1), { mat: orange, tone: 1.05 })
    .add(box(0.06, 0.25, -0.03, 0.02, 0.05, 0.02), { mat: stone, tone: 1 });
  const sheep = new Thing()
    .add(melted(0.02, ellipsoid(0, 0.065, 0, 0.046, 0.04, 0.062)), { mat: white, tone: 1.05 })
    .add(together(ellipsoid(0, 0.08, 0.07, 0.022, 0.026, 0.026), ...[-1, 1].flatMap((s) => [capsule([s * 0.022, 0.005, 0.032], [s * 0.022, 0.05, 0.032], 0.01), capsule([s * 0.022, 0.005, -0.032], [s * 0.022, 0.05, -0.032], 0.01)])), black);
  spread(17, 0.4).forEach((n, i) => {
    if (!far(n, CHILD, 0.82)) return;
    if (i % 6 === 1) place(field, n, cottage, { yaw: i, size: 1.05 });
    else if (i % 6 === 4) place(field, n, sheep, { yaw: i * 2 });
    else place(field, n, i % 6 === 3 ? kit.pine(0.3, 0.1, {}) : kit.tree(0.27, 0.1, {}), { yaw: i });
  });
  spread(90).forEach((n, i) => { if (i % 2) scene.disc({ at: on(field, n, 0.008), faces: n, r: 0.016, mat: [red, white, gold][i % 3], moves: DISC.part + field.part }); });
  const KID = on(field, CHILD, -0.01);
  const child = scene.part({ pivot: KID });
  scene.put(new Thing().with(person(kit, { coat: red, legs: "dark", skin, hat: "none", wave: true }), [0, 0, 0]).add(melted(0.02, ellipsoid(0, 0.405, -0.012, 0.064, 0.046, 0.062)), { mat: wood, tone: 0.8 }).add(shape((x, y, z) => Math.max(Math.abs(z + 0.07 + 0.25 * (0.3 - y)) - 0.012, Math.abs(x) - 0.05 - 0.3 * (0.3 - y), y - 0.3, 0.12 - y) * 0.8, [0, 0.2, -0.1], 0.16), { mat: gold, tone: 1 }), KID, { yaw: 0.6, size: 0.62, part: child });
  const clouds = scene.part({ pivot: field.at, axis: unit([-0.2, 0.95, 0.2]), turns: -1 });
  for (const [a, h] of [[0.7, 0.24], [2.9, -0.12], [4.7, 0.1]]) scene.put(new Thing().add(melted(0.03, ellipsoid(-0.07, 0, 0, 0.055, 0.04, 0.045), ellipsoid(0, 0.02, 0, 0.065, 0.055, 0.05), ellipsoid(0.075, 0, 0, 0.055, 0.04, 0.045)), { mat: white, tone: 1.08 }), [field.at[0] + Math.cos(a) * 0.78, field.at[1] + h, field.at[2] + Math.sin(a) * 0.78], { yaw: -a + Math.PI / 2, part: clouds });

  // ── the moon beside it ──
  const MOON: Vec3 = [-0.5, 0.98, 0.15];
  scene.add(sphere(...MOON, 0.15), (x, y, z) => ({ mat: steel, tone: noise(x * 9, y * 9, z * 9) > 0.3 ? 0.78 : 1.15 }));
  scene.add(pole([MOON[0] + 0.07, MOON[1] + 0.13, MOON[2]], [MOON[0] + 0.09, MOON[1] + 0.33, MOON[2]], 0.009), white);
  scene.add(box(MOON[0] + 0.145, MOON[1] + 0.29, MOON[2], 0.055, 0.036, 0.009), red);

  // ── the one that is all sea ──
  const water = ball([-0.96, -0.74, 0.5], 0.46, [0.3, 0.95, 0.1], 1, (n) => {
    const w = noise(n[0] * 3.4, n[1] * 5, n[2] * 3.4);
    return Math.abs(w - 0.18) < 0.035 ? { mat: white, tone: 1 } : { mat: sea, tone: w > 0.18 ? 1.16 : 0.92 + 0.14 * noise(n[0] * 9, n[1] * 14, n[2] * 9) };
  });
  const isle = new Thing().add(ellipsoid(0, 0, 0, 0.13, 0.045, 0.11), { mat: sand, tone: 1.05 }).with(kit.palm(0.95, { fronds: 6 }), [0.02, 0.03, 0], 0, 0.3);
  const beacon = new Thing()
    .add(uneven(ellipsoid(0, 0, 0, 0.1, 0.06, 0.09), 0.02, 9, 3), { mat: stone, tone: 1 })
    .add(cone(0, 0.18, 0, 0.05, 0.034, 0.15), (_x, y) => ({ mat: fract(y / 0.12) < 0.5 ? red : white, tone: 1.05 }))
    .add(together(cylinder(0, 0.35, 0, 0.026, 0.03)), window)
    .add(cone(0, 0.4, 0, 0.044, 0.004, 0.03), red);
  const yacht = new Thing()
    .add(shape((x, y, z) => Math.max(flat(x / 0.05, z / 0.12) - 1, 0) * 0.05 + Math.max(-y - 0.02 + 0.6 * x * x, y - 0.045) * 0.7, [0, 0.01, 0], 0.15), { mat: red, tone: 1.05 })
    .add(pole([0, 0.03, 0], [0, 0.28, 0], 0.01), wood)
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.012, y - 0.27 + (z + 0.015) * -1.6, 0.07 - y, z + 0.012) * 0.6, [0, 0.16, -0.06], 0.16), { mat: white, tone: 1.05 });
  for (const [n, t, yaw] of [[[0.55, 0.62, 0.55], beacon, 0], [[-0.5, 0.35, 0.78], isle, 1], [[0.1, -0.35, 0.93], yacht, 1.4], [[-0.8, 0.1, -0.58], beacon, 0], [[0.62, 0.02, -0.78], isle, 2], [[-0.2, 0.55, -0.8], yacht, 0.4], [[0.9, -0.3, 0.3], isle, 0.5]] as [Vec3, Thing, number][]) place(water, unit(n), t, { yaw });
  const whale = roaming(water, unit([-0.15, 0.3, 0.94]), [1, 0.1, 0], 2, new Thing()
    .add(melted(0.03, ellipsoid(0, 0.02, 0.02, 0.076, 0.066, 0.13), ellipsoid(0, 0.045, -0.13, 0.03, 0.026, 0.06)), (_x, y) => ({ mat: y < 0.005 ? white : navy, tone: 1.15 }))
    .add(together(ellipsoid(-0.05, 0.085, -0.19, 0.05, 0.014, 0.03), ellipsoid(0.05, 0.085, -0.19, 0.05, 0.014, 0.03)), { mat: navy, tone: 1.3 })
    .add(together(sphere(-0.066, 0.03, 0.09, 0.013), sphere(0.066, 0.03, 0.09, 0.013)), black)
    .add(together(pole([0, 0.08, 0.05], [0, 0.17, 0.05], 0.011), sphere(-0.03, 0.18, 0.05, 0.016), sphere(0.03, 0.18, 0.05, 0.016), sphere(0, 0.2, 0.05, 0.016)), { mat: white, tone: 1.1 }), { size: 1.6, up: 0.015 });

  // ── the frozen one ──
  const frozen = ball([1.34, -0.64, 0.3], 0.42, [-0.25, 0.96, 0.1], -1, (n) => (Math.abs(noise(n[0] * 3, n[1] * 3, n[2] * 3)) < 0.05 ? { mat: ice, tone: 0.95 } : { mat: white, tone: 0.98 }), 0.02);
  const igloo = new Thing().add(together(sphere(0, 0, 0, 0.12), capsule([0, 0.0, 0.06], [0, 0.0, 0.15], 0.055)), (x, y, z) => (z > 0.17 ? { mat: black, tone: 1 } : { mat: white, tone: fract(y / 0.045) < 0.22 || fract((Math.atan2(z, x) / Math.PI) * 5 + (Math.floor(y / 0.045) % 2) * 0.5) < 0.14 ? 0.72 : 1.05 }));
  const penguin = (lying = false) => {
    const t = new Thing()
      .add(melted(0.02, ellipsoid(0, 0.07, 0, 0.042, 0.065, 0.036), sphere(0, 0.15, 0.004, 0.034)), (x, y, z) => (z > 0.012 && Math.abs(x) < 0.03 && y < 0.125 ? { mat: white, tone: 1.08 } : { mat: black, tone: 1.25 }))
      .add(together(cone(0, 0.148, 0.04, 0.012, 0.01, 0.012), ellipsoid(-0.02, 0.008, 0.018, 0.018, 0.009, 0.026), ellipsoid(0.02, 0.008, 0.018, 0.018, 0.009, 0.026)), { mat: orange, tone: 1.15 });
    return lying ? new Thing().with(leaning(t, [1, 0, 0], 1.45), [0, 0.04, -0.08]) : t;
  };
  spread(15, 1.1).forEach((n, i) => {
    if (i % 5 === 1) place(frozen, n, igloo, { yaw: i });
    else if (i % 5 === 3) place(frozen, n, penguin(), { yaw: i, size: 1.1 });
    else if (i % 5 === 4) place(frozen, n, crystal(kit, 0.2, 0.045, ice, {}), { yaw: i });
    else place(frozen, n, kit.pine(0.3, 0.1, { snow: 0.55 }), { yaw: i });
  });
  const slider = roaming(frozen, unit([-0.3, 0.42, 0.86]), [1, -0.25, 0], 3, penguin(true), { size: 1.75 });

  // ── the dry one ──
  const dry = ball([0.22, -0.72, 0.8], 0.36, [0.15, 0.97, -0.15], 1, (n) => ({ mat: sand, tone: 0.95 + 0.13 * Math.sin((n[1] * 1.4 + 0.5 * noise(n[0] * 2.5, n[1] * 2.5, n[2] * 2.5)) * 22) }));
  const tomb = new Thing().add(shape((x, y, z) => Math.max(Math.max(Math.abs(x), Math.abs(z)) * 0.8 + y * 0.6 - 0.112, -0.03 - y), [0, 0.08, 0], 0.22), (x, y) => ({ mat: orange, tone: fract(y / 0.042) < 0.24 ? 0.85 : x > 0 ? 1.1 : 1.25 }));
  spread(11, 2.2).forEach((n, i) => {
    if (i % 4 === 0) place(dry, n, tomb, { yaw: 0.6 + i, size: 1.05 });
    else if (i % 4 === 2) place(dry, n, kit.palm(0.95, { fronds: 6 }), { yaw: i, size: 0.29 });
    else place(dry, n, kit.cactus(0.2, 2), { yaw: i });
  });
  const camel = roaming(dry, unit([0.2, 0.5, 0.84]), [-1, 0, 0.1], 1, new Thing()
    .add(melted(0.018, ellipsoid(0, 0.12, 0, 0.034, 0.034, 0.066), sphere(0, 0.155, -0.026, 0.026), sphere(0, 0.155, 0.026, 0.026), capsule([0, 0.12, 0.06], [0, 0.2, 0.095], 0.014), ellipsoid(0, 0.21, 0.115, 0.017, 0.017, 0.028)), { mat: white, tone: 0.9 })
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.02, 0.005, 0.045], [s * 0.02, 0.1, 0.045], 0.011), capsule([s * 0.02, 0.005, -0.045], [s * 0.02, 0.1, -0.045], 0.011)])), { mat: white, tone: 0.75 })
    .add(box(0, 0.165, 0, 0.036, 0.014, 0.016), red), { size: 1.6 });

  // ── the one that is all town, with a train on its ring ──
  const town = ball([1.5, 0.56, -0.1], 0.36, [0.2, 0.96, 0.2], -1, (n) => ({ mat: navy, tone: Math.min(...n.map((c) => Math.abs(fract(c * 2.4 + 9) - 0.5))) < 0.06 ? 1.7 : 1.1 }));
  spread(20, 0.9).forEach((n, i) => {
    const [w, h] = [0.056 + 0.022 * fract(i * 0.37), 0.15 + 0.24 * fract(i * 0.618)];
    const shade = 0.85 + 0.35 * (i % 3);
    place(town, n, new Thing()
      .add(box(0, h / 2 - 0.02, 0, w, h / 2 + 0.02, w, 0.004), (x, y, z, nx, ny) => {
        if (ny > 0.5) return { mat: navy, tone: shade * 1.3 };
        const u = Math.abs(nx) > 0.6 ? z : x;
        const [a, b] = [Math.sign(u), Math.floor(y / 0.066)];
        return Math.abs(Math.abs(u) - w * 0.46) < w * 0.33 && fract(y / 0.066) > 0.36 && y > 0.02 && noise(a * 2.7 + i, b * 3.3, i * 1.9) > -0.25 ? window : { mat: navy, tone: shade };
      })
      .add(i % 3 ? box(0, h + 0.015, 0, w * 0.55, 0.02, w * 0.55) : pole([0, h, 0], [0, h + 0.09, 0], 0.009), { mat: i % 3 ? navy : red, tone: i % 3 ? shade * 1.2 : 1.1 }), { yaw: i });
  });
  const RING = unit([-0.3, 0.88, 0.42]);
  const [LINE, HALF] = [0.7, 0.045];
  const [ringAxis, ringAngle] = tilt(RING);
  scene.put(leaning(new Thing().add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - LINE) - HALF, Math.abs(y) - 0.014) * 0.9, [0, 0, 0], 0.8), (x, _y, z) => (Math.abs(Math.abs(flat(x, z) - LINE) - 0.024) < 0.009 ? { mat: white, tone: 0.95 } : { mat: steel, tone: fract((Math.atan2(z, x) / Math.PI) * 24) < 0.4 ? 0.62 : 0.86 })), ringAxis, ringAngle), town.at);
  const train = scene.part({ pivot: town.at, axis: RING, turns: 2 });
  const cars = new Thing();
  for (let i = 0; i < 5; i += 1) {
    const a = 1.2 - i * 0.235;
    cars.with(new Thing().add(box(0, 0.06, 0, 0.036, 0.042, 0.066, 0.014), (x, y, _z, nx) => (Math.abs(nx) > 0.6 && Math.abs(y - 0.07) < 0.014 ? window : { mat: i ? (i % 2 ? gold : red) : red, tone: y > 0.09 ? 1.2 : 1 + 0 * x })), [Math.cos(a) * LINE, 0, -Math.sin(a) * LINE], a + Math.PI);
  }
  scene.put(leaning(cars, ringAxis, ringAngle), town.at, { part: train });

  // ── the hot one ──
  const CRATER = unit([-0.25, 0.9, 0.36]);
  const hot = ball([-2.02, -0.56, 0.1], 0.32, CRATER, 1, (n) => (Math.abs(noise(n[0] * 3.6, n[1] * 3.6, n[2] * 3.6)) < 0.07 ? { mat: lava, tone: 1 } : { mat: crust, tone: 1 }), 0.03);
  place(hot, CRATER, new Thing().add(shape((x, y, z) => {
    const d = flat(x, z);
    return Math.max(d - 0.19 + 0.62 * y - 0.012 * Math.cos(Math.atan2(z, x) * 7), y - 0.2 + Math.max(0, 0.075 - d) * 0.9, -0.05 - y) * 0.7;
  }, [0, 0.08, 0], 0.26), (x, y, z) => (flat(x, z) < 0.07 && y > 0.1 ? { mat: lava, tone: 1.1 } : Math.abs(Math.sin(Math.atan2(z, x) * 2.5 + 3 * y)) < 0.2 ? { mat: lava, tone: 0.95 } : { mat: crust, tone: 1.2 })));
  const mouth = on(hot, CRATER, 0.19);
  for (let i = 0; i < 16; i += 1) scene.disc({ at: [mouth[0], mouth[1], mouth[2]], faces: [0, 0.6, 1], r: 0.026, mat: kit.mat("smoke"), moves: DISC.smoke, start: i / 16, light: [1, 0.8, 0, 0] });
  scene.lamp([mouth[0], mouth[1] + 0.05, mouth[2] + 0.1], { reach: 0.6, power: 0.9, halo: 0.34 });
  const eruption = scene.burst({ at: mouth, count: 110, mat: [lava, flame, orange], r: 0.03, speed: 1.0, gravity: 1.1, seconds: 2.4, spread: 0.45, wide: 0.04, way: CRATER });

  // ── a rocket on its way round the sun, and what else is out there ──
  const PLANE = unit([0.12, 0.2, 1]);
  const START = unit(cross(PLANE, [0.5, 0.86, 0]));
  const course: Ball = { at: SUN, r: 0.74, part: 0 };
  const rocket = roaming(course, START, cross(PLANE, START), 1, new Thing()
    .add(shape((x, y, z) => Math.max(flat(x, y - 0.012) - 0.05 * Math.sqrt(clamp(1 - Math.max(0, z - 0.02) / 0.13, 0, 1)), -0.09 - z) * 0.7, [0, 0.012, 0.02], 0.15), (_x, _y, z) => ({ mat: z > 0.075 || Math.abs(z + 0.065) < 0.014 ? red : white, tone: 1.08 }))
    .add(together(...[0, 2.094, 4.189].map((a) => pole([Math.sin(a) * 0.04, 0.012 + Math.cos(a) * 0.04, -0.04], [Math.sin(a) * 0.095, 0.012 + Math.cos(a) * 0.095, -0.115], 0.02, 0.012))), red)
    .add(sphere(0, 0.055, 0.025, 0.021), sea)
    .add(pole([0, 0.012, -0.1], [0, 0.012, -0.21], 0.032, 0.008), lava, { shadow: false }), { size: 1.2 });
  const side = unit(cross(PLANE, START));
  for (let i = 0; i < 54; i += 1) {
    const a = (i / 54) * Math.PI * 2;
    scene.disc({ at: [SUN[0] + 0.74 * (START[0] * Math.cos(a) + side[0] * Math.sin(a)), SUN[1] + 0.74 * (START[1] * Math.cos(a) + side[1] * Math.sin(a)), SUN[2] + 0.74 * (START[2] * Math.cos(a) + side[2] * Math.sin(a))], faces: [0, 0, 1], r: 0.0095, mat: white, light: [1, 1, 0, 0] });
  }
  for (let i = 0; i < 90; i += 1) scene.disc({ at: [kit.between(-3, 3), kit.between(-1.7, 1.75), kit.between(-2.2, -1.4)], faces: [0, 0, 1], r: kit.between(0.011, 0.021), mat: i % 4 ? white : gold, moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });
  const comet = streak(scene, [2.7, 1.5, -1.3], [-2.6, 1.02, -1.3], [white, ice, white, gold], { seconds: 3.4, count: 170, r: 0.05 });

  // ── what a person can touch ──
  const leap: Vec3 = [MOON[0] - 0.02 - KID[0], MOON[1] + 0.14 - KID[1], MOON[2] - KID[2]];
  scene.spot("Jump over to the moon", [KID[0], KID[1] + 0.13, KID[2]], 0.17, act.go(child, 5, { move: leap }), act.hop(child, 1.9, 0.34), act.hop(child, 1.9, 0.34, { after: 3.1 }));
  scene.spot("Set off the small volcano", [mouth[0], mouth[1] - 0.12, mouth[2]], 0.3, act.burst(eruption), act.burst(eruption, 0.9), act.spin(hot.part, 3.4, 1));
  scene.spot("Fly the rocket round the sun", on(course, START), 0.2, act.spin(rocket, 5, 2));
  scene.spot("Switch the little sun", SUN, 0.4, act.lamps(0));
  scene.spot("Switch the lights in the city", town.at, 0.42, act.lamps(1));
  scene.spot("Send the train round its ring", [town.at[0] - 0.5, town.at[1] - 0.26, town.at[2] + 0.4], 0.24, act.spin(train, 4.5, 2));
  scene.spot("Race the whale round its sea", water.at, 0.5, act.spin(whale, 4, 2));
  scene.spot("Slide the penguin round the ice", frozen.at, 0.5, act.spin(slider, 4, 3));
  scene.spot("Walk the camel past the pyramids", dry.at, 0.42, act.spin(camel, 5, 2));
  scene.spot("Spin the green planet", field.at, 0.5, act.spin(field.part, 3.4, 2));
  scene.spot("Blow the clouds along", [field.at[0] - 0.62, field.at[1] + 0.12, field.at[2] + 0.4], 0.24, act.spin(clouds, 4, -2));
  scene.spot("Let a comet race by", MOON, 0.24, act.burst(comet));
  return scene;
}
