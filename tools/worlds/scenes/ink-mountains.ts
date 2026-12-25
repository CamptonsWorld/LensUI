import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { Drawing, inPixels, looped, PIXEL } from "../drawing";
import { beast, burstOf, NOTE, person, pictures } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, melted, mix, noise, pole, shape, sphere, step, together, turning, uneven, unit, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

const TAU = Math.PI * 2;

export function inkMountains(): Scene {
  const scene = new Scene("ink-mountains", "Ink mountains", {
    rock: "#5A6168", grass: "#8C968C", wall: "#F8EDD6", roof: "#C6392B", wood: "#5B4B40", water: "#A9BCC4",
    light: "#FFD68A", pine: "#38463F", cloth: "#3C4A60", bloom: "#D98C86", metal: "#98A3A8", snow: "#F8F5EC",
  });
  scene.about = "Black ink, mist and one red sun. A raft follows your pointer, and clicks paint a panda stroke by stroke.";
  scene.words = "ink wash painting sumi-e shan shui karst peaks river raft fisherman cormorant bamboo panda scroll brush seal pavilion bell waterfall carp cranes buffalo china japan calm mist fog";
  scene.view = { yaw: 0.26, pitch: 0.3, distance: 17, target: [0, 0.8, 0] };
  scene.light = "day";
  scene.key = [-0.6, 0.62, 0.5];
  scene.lampColour = "#FFDCA0";
  scene.air = { ...scene.air, fall: [0.06, 1.25, 7] };
  scene.sky = skyLike("look-quiet-hills", { stops: [{ pos: 0, color: "#B9BDB9" }, { pos: 0.25, color: "#CDCEC8" }, { pos: 0.5, color: "#E1DFD6" }, { pos: 0.6, color: "#EFE9DB" }, { pos: 0.86, color: "#F5F0E4" }, { pos: 1, color: "#F5F0E4" }], params: { a: 4, b: 0.75, c: 0, d: 0.15 }, handles: [{ x: 0.5, y: 0.2 }, { x: 0.5, y: 0.5 }], loop: 40 });
  const kit = new Kit(scene, 88);
  const ink = kit.mat("ink", { surface: "rock", gain: 1, grain: 0.22 });
  const wash = kit.mat("wash", { surface: "metal", gain: 1, glow: 0.12, grain: 0.14, soft: true });
  const faint = kit.mat("faint", { surface: "metal", gain: 1.15, glow: 0.46, grain: 0.1, soft: true });
  const mist = kit.mat("mist", { surface: "snow", gain: 1, glow: 0.7, grain: 0.05, soft: true });
  const needles = kit.mat("needles", { surface: "pine", gain: 0.9, grain: 0.2 });
  const moss = kit.mat("moss", { surface: "grass", gain: 0.9, grain: 0.2 });
  const river = kit.mat("river", { surface: "water", gain: 0.95, glow: 0.12, grain: 0.1, soft: true });
  const wet = kit.mat("wet", { surface: "water", gain: 0.7, glow: 0.1, grain: 0, soft: true, whole: true });
  const line = kit.mat("line", { surface: "rock", gain: 0.55, grain: 0, soft: true });
  const [red, wood, white, black, paper] = [kit.mat("roof", { surface: "roof", gain: 1.1, glow: 0.1 }), kit.mat("wood"), kit.mat("white", { surface: "snow", gain: 1, glow: 0.45, grain: 0.03 }), kit.mat("black", { surface: "cloth", gain: 0.4, grain: 0.05 }), kit.mat("paper", { surface: "wall", gain: 1.05, glow: 0.78, grain: 0, whole: true })];
  const seal = kit.mat("seal", { surface: "roof", gain: 1, glow: 0.4, grain: 0, soft: true });
  const straw = kit.mat("straw", { surface: "wall", gain: 0.85, glow: 0.12, grain: 0.1 });

  // ── the river: one broad stroke of a wet brush, dry at both ends ──────────────────────────
  /** Where the stroke ends on each side, hair by hair. */
  const ends = (z: number, side: 1 | -1) => 2.62 + 0.42 * (shadeOf(Math.floor((z + 3) / 0.055), side + 2) - 0.45) + 0.12 * noise(z * 2, side, 4);
  const rim = (x: number) => 1.36 + 0.07 * noise(x * 1.4, 2, 0) - 0.12 * step(1.9, 2.7, Math.abs(x));
  scene.add(
    shape((x, y, z) => Math.max(Math.abs(y + 0.05) - 0.05, Math.abs(z) - rim(x), x > 0 ? x - ends(z, 1) : -x - ends(z, -1)) * 0.6, [0, -0.05, 0], 3.3),
    (x, _y, z, _nx, ny) => {
      if (ny < -0.4) return null;
      if (ny < 0.5) return wet;
      const streak = noise(x * 0.7, 3, z * 17) * 0.16 + noise(x * 2.2, 7, z * 34) * 0.08;
      return { mat: river, tone: 1.02 + streak - 0.16 * step(1.6, 2.6, Math.abs(x)) + 0.14 * step(0.2, -0.9, z) };
    },
    { shadow: false }
  );
  for (let i = 0; i < 22; i++) {
    const [x, z] = [kit.between(-2.1, 1.7), kit.between(-0.1, 1.15)];
    const long = kit.between(0.1, 0.28);
    for (let u = -1; u <= 1; u += 0.0145 / long) scene.disc({ at: [x + u * long, 0.008, z + 0.02 * Math.sin(u * 5 + i)], faces: [0, 0.75, 0.66], r: 0.011 * (1.1 - 0.5 * u * u), mat: i % 3 ? wash : white, tone: i % 3 ? 0.8 : 1, light: [0.8, 0.8, 0, 0] });
  }

  // ── peaks: dark at the top, and gone in the mist below ────────────────────────────────────
  interface Peak { at: [number, number]; r: number; h: number; lean?: number; seed: number; /** 0 is near, 1 so far that only a pale wash is left. */ far: number; foot?: number }
  const girth = ({ r, seed }: Peak, u: number, y: number) => r * Math.sqrt(Math.max(0, 1 - Math.max(0, u) ** 2.7)) * (1 + 0.13 * noise(y * 1.7 + seed, seed, 0));
  const peak = (p: Peak) => {
    const { at: [x, z], h, r, lean = 0, seed, far, foot = 0.16 } = p;
    scene.add(
      shape((px, y, pz) => {
        const u = clamp(y / h, -0.1, 1);
        const [dx, dz] = [px - x - lean * u * u, (pz - z) * 1.1];
        const a = Math.atan2(dz, dx);
        const folds = 0.16 * r * noise(Math.cos(a) * 2.3 + seed, y * 0.8, Math.sin(a) * 2.3) + 0.045 * noise(Math.cos(a) * 6 + seed, y * 1.5, Math.sin(a) * 6);
        return Math.max(flat(dx, dz) - girth(p, u, y) - folds, y - h, -0.02 - y) * 0.62;
      }, [x + lean / 2, h / 2, z], flat(h / 2, r) + 0.3),
      (px, y, pz, _nx, ny) => {
        const a = Math.atan2(pz - z, px - x);
        // Long strokes of a dry brush run down the rock, and moss lies where it is flat.
        const stroke = noise(Math.cos(a) * 9 + seed, y * 1.1, Math.sin(a) * 9);
        const m = clamp((y + 0.1 * noise(px * 2.5, y, pz * 2.5) - foot) / (0.62 * h), 0, 1);
        if (m < 0.03) return { mat: mist, tone: 1 };
        if (far > 0.5) return { mat: faint, tone: mix(1.8, 0.85, step(0, 1, m)) * (stroke > 0.3 ? 0.8 : 1) };
        if (m < 0.42) return { mat: wash, tone: mix(1.75, 1, step(0, 0.42, m)) * (stroke > 0.3 ? 0.88 : 1) };
        if (ny > 0.62 && m > 0.7) return { mat: moss, tone: 0.85 };
        return { mat: ink, tone: mix(1.55, 0.78, step(0.42, 1, m)) * (stroke > 0.22 ? 0.5 : stroke < -0.35 ? 1.3 : 1) * (1 + far * 0.5) };
      }
    );
    /** The front of the rock at a height, seen from the viewer's side. */
    return (y: number, aside = 0): Vec3 => { const u = clamp(y / h, 0, 1); return [x + lean * u * u + aside, y, z + girth(p, u, y) / 1.1]; };
  };
  peak({ at: [-0.12, -1.5], r: 0.42, h: 1.12, seed: 21, far: 0.9 });
  peak({ at: [1.62, -1.5], r: 0.46, h: 1.5, lean: 0.1, seed: 33, far: 1 });
  peak({ at: [-1.75, -1.45], r: 0.4, h: 1.3, seed: 45, far: 1 });
  peak({ at: [0.74, -1.12], r: 0.5, h: 2.05, lean: -0.12, seed: 5, far: 0.3 });
  const falls = peak({ at: [-1.02, -0.86], r: 0.5, h: 1.62, lean: 0.06, seed: 12, far: 0.15 });
  const LEFT: [number, number] = [-2.12, -0.12];
  peak({ at: LEFT, r: 0.52, h: 1.86, seed: 3, far: 0, foot: 0.1 });
  const RIGHT: [number, number] = [2.34, -0.42];
  peak({ at: RIGHT, r: 0.5, h: 1.66, lean: -0.1, seed: 8, far: 0, foot: 0.1 });

  // Small pines on the far tops: a stem and a few flat dabs.
  const dabs = (x: number, y: number, z: number, high: number) => {
    scene.add(pole([x, y - 0.05, z], [x + 0.02, y + high * 0.8, z], 0.016, 0.012), wood);
    for (let i = 0; i < 4; i++) scene.add(uneven(ellipsoid(x + (i % 2 ? 1 : -1) * high * 0.16 * (1 - i / 5), y + high * (0.38 + i * 0.2), z, high * (0.36 - i * 0.055), high * 0.075, high * 0.2), 0.012, 14, i + x), { mat: needles, tone: 0.8 + 0.12 * i });
  };
  dabs(0.55, 1.99, -1.05, 0.3); dabs(0.78, 1.95, -1.0, 0.22); dabs(-1.2, 1.5, -0.78, 0.26); dabs(-0.88, 1.56, -0.8, 0.2); dabs(-1.95, 1.8, -0.35, 0.28);

  // ── a waterfall, with a carp that leaps up it ─────────────────────────────────────────────
  const TOP = 1.2;
  for (let y = 0; y <= TOP; y += 0.0143) {
    const [x, , z] = falls(y);
    for (let k = -6; k <= 6; k++) {
      if (Math.abs(k) > 4 + 2 * (1 - y / TOP)) continue;
      scene.disc({ at: [x + k * 0.0143, y, z + 0.075], faces: unit([0.05 * k, 0.12, 1]), r: 0.0112, mat: shadeOf(k + 9, Math.floor((y + shadeOf(k, 5) * 0.3) / 0.17)) > 0.72 ? river : white, tone: 1.2, light: [1, 1, 0, 0] });
    }
  }
  for (let i = 0; i < 90; i++) { const [x, , z] = falls(TOP); scene.disc({ at: [x + kit.between(-0.06, 0.06), TOP + 0.02, z + 0.06], faces: unit([kit.between(-0.3, 0.3), 0.4, 1]), r: kit.between(0.016, 0.026), mat: white, moves: DISC.fall, start: kit.rnd() }); }
  const [poolX, , poolZ] = falls(0);
  for (let i = 0; i < 60; i++) scene.disc({ at: [poolX + kit.between(-0.16, 0.16), kit.between(0.01, 0.06), poolZ + 0.12 + kit.between(-0.04, 0.07)], faces: [0, 0.5, 0.85], r: kit.between(0.02, 0.036), mat: white, light: [1, 0.8, 0, 0] });
  const carp = scene.part({ pivot: [poolX, 0.1, poolZ + 0.17], axis: [0, 0, 1], away: true });
  const koi = kit.fish(0.34, red, white, { stripes: white, deep: 0.34 });
  // It is made swimming straight up, its back to the rock.
  const upright = new Thing();
  for (const s of koi.solids) upright.add({ dist: (x, y, z) => s.shape.dist(x, -z, y), centre: [s.shape.centre[0], s.shape.centre[2], -s.shape.centre[1]], reach: s.shape.reach }, typeof s.paint === "function" ? (x, y, z, nx, ny, nz) => (s.paint as (...at: number[]) => Paint | null)(x, -z, y, nx, -nz, ny) : s.paint);
  scene.put(upright, [poolX, 0.1, poolZ + 0.17], { part: carp, yaw: 0.9 });
  const spray = scene.burst({ at: [poolX, 0.06, poolZ + 0.2], count: 40, mat: white, r: 0.024, speed: 1.1, gravity: 2.6, seconds: 1, spread: 0.7, wide: 0.06 });

  // ── the pavilion on the left cliff ────────────────────────────────────────────────────────
  const HALL: Vec3 = [LEFT[0] + 0.02, 1.78, LEFT[1] + 0.08];
  const hall = new Thing().add(box(0, 0.02, 0, 0.27, 0.035, 0.24, 0.01), { mat: ink, tone: 0.8 });
  for (const [x, z] of [[-0.2, -0.17], [0.2, -0.17], [-0.2, 0.17], [0.2, 0.17]]) hall.add(cylinder(x, 0.21, z, 0.021, 0.17), red);
  // The corners of its roof turn up.
  const roof = (w: number, y0: number, h: number) => shape((x, y, z) => {
    const out = Math.max(Math.abs(x), Math.abs(z) * 1.1);
    const lift = 0.09 * clamp(Math.min(Math.abs(x), Math.abs(z) * 1.1) / w, 0, 1.2) ** 3;
    const line = y0 + lift + h * (1 - clamp(out / w, 0, 1)) ** 1.5;
    return Math.max(out - w, y - line, y0 + lift - 0.035 - y) * 0.6;
  }, [0, y0 + h / 2, 0], flat(w * 1.5, h));
  hall.add(roof(0.36, 0.38, 0.17), (x, _y, z, _nx, ny) => ({ mat: ink, tone: ny < 0.1 ? 0.5 : Math.sin((Math.abs(x) > Math.abs(z) * 1.1 ? z : x) * 60) > 0.4 ? 0.55 : 0.85 }));
  hall.add(box(0, 0.58, 0, 0.13, 0.05, 0.12), paper).add(roof(0.24, 0.63, 0.16), { mat: ink, tone: 0.75 }).add(sphere(0, 0.82, 0, 0.028), red);
  scene.put(hall, HALL, { yaw: 0.35, size: 1.12 });
  const hook: Vec3 = [HALL[0], HALL[1] + 0.4, HALL[2]];
  const bell = scene.part({ pivot: hook, axis: [Math.cos(0.35), 0, -Math.sin(0.35)] });
  scene.put(new Thing().add(melted(0.03, cone(0, -0.17, 0, 0.082, 0.055, 0.075), sphere(0, -0.1, 0, 0.055)), (_x, y) => ({ mat: kit.mat("brass"), tone: Math.abs(y + 0.17) < 0.012 ? 0.6 : 1 })).add(pole([0, 0, 0], [0, -0.08, 0], 0.012), black), hook, { part: bell, yaw: 0.35 });
  /** A round paper lantern that hangs from its place. */
  const lantern = (r: number) => new Thing().add(ellipsoid(0, -r * 1.5, 0, r, r * 1.12, r), (_x, y) => ({ mat: kit.mat("lantern", { surface: "roof", gain: 1.3, glow: 0.5, group: 0, grain: 0 }), tone: Math.abs(Math.sin(y * 70)) > 0.9 ? 0.75 : 1 })).add(together(cylinder(0, -r * 0.42, 0, r * 0.5, 0.012), cylinder(0, -r * 2.6, 0, r * 0.5, 0.012)), black).add(pole([0, 0, 0], [0, -r * 0.4, 0], 0.01), black).lamp([0, -r * 1.5, r * 0.4], { reach: 0.9, power: 0.9, halo: 0.45 });
  for (const k of [-1, 1]) scene.put(lantern(0.055), [HALL[0] + k * 0.33 * Math.cos(0.35) + 0.32 * Math.sin(0.35), HALL[1] + 0.44, HALL[2] - k * 0.33 * Math.sin(0.35) + 0.32 * Math.cos(0.35)]);

  // ── the red sun ───────────────────────────────────────────────────────────────────────────
  const SUN: Vec3 = [-0.28, 1.98, -2.1];
  const sun = scene.part({ pivot: SUN });
  const dry = kit.mat("sun", { surface: "roof", gain: 1, glow: 0.74, grain: 0, soft: true });
  const disc = new Drawing();
  disc.spot(0, 0, 38, (x, y) => (noise(x * 5, y * 38, 2) > 0.52 && x > -0.1 ? null : { mat: dry, tone: 1 + 0.1 * noise(x * 3, y * 30, 5) }));
  disc.put(scene, SUN, { part: sun, light: [1, 0.8, 0, 0] });

  // ── the crooked pine on the right cliff, and the scroll that hangs from it ────────────────
  const trunk: Vec3[] = [[2.2, 1.5, -0.2], [2.12, 1.78, -0.08], [1.86, 1.95, 0.06], [1.62, 1.93, 0.16], [1.4, 2.02, 0.22], [1.12, 2.0, 0.26]];
  const bough = new Thing();
  trunk.slice(1).forEach((to, i) => bough.add(uneven(pole(trunk[i], to, 0.066 - i * 0.009, 0.058 - i * 0.009), 0.012, 9, i), (x, y, z) => ({ mat: ink, tone: 0.62 + 0.3 * noise(x * 14, y * 9, z * 14) })));
  bough.add(together(pole([2.12, 1.78, -0.08], [2.42, 2.02, -0.12], 0.035, 0.02), pole([1.86, 1.95, 0.06], [1.92, 2.2, 0.0], 0.03, 0.018), pole([1.4, 2.02, 0.22], [1.36, 2.2, 0.18], 0.022, 0.014)), { mat: ink, tone: 0.6 });
  for (const [x, y, z, r] of [[2.5, 2.08, -0.12, 0.27], [1.92, 2.28, 0, 0.31], [1.34, 2.27, 0.18, 0.24], [0.98, 2.03, 0.27, 0.2], [2.24, 1.86, 0.08, 0.17], [1.62, 2.13, 0.08, 0.17]]) {
    bough.add(uneven(together(ellipsoid(x, y, z, r, 0.062, r * 0.62), ellipsoid(x + 0.04, y + 0.06, z, r * 0.6, 0.05, r * 0.42)), 0.02, 16, x), (px, py, pz, _nx, ny) => ({ mat: needles, tone: (ny > 0.3 ? 1.15 : 0.65) + 0.25 * noise(px * 22, py * 22, pz * 22) }));
  }
  const pine = scene.part({ pivot: [2.25, 1.5, -0.2], axis: [0, 0, 1] });
  scene.put(bough, [0, 0, 0], { part: pine });
  const shed = scene.burst({ at: [1.75, 2.05, 0.2], count: 60, mat: [needles, moss], r: 0.017, speed: 0.35, gravity: 0.7, seconds: 3, spread: 2, wide: 0.5 });

  const YAW = 0.22;
  const SHEET: Vec3 = [1.5, 1.06, 0.36];
  const [WIDE, TALL] = [0.42, 0.6];
  const beside = turning([0, 1, 0], YAW);
  const scroll = new Thing().add(box(0, 0, 0, WIDE, TALL, 0.022), (x, y) => (Math.abs(y) > TALL - 0.1 || Math.abs(x) > WIDE - 0.035 ? { mat: moss, tone: 0.95 } : paper));
  for (const y of [-1, 1]) scroll.add(shape((x, py, z) => Math.max(flat(py - y * (TALL + 0.02), z) - 0.032, Math.abs(x) - WIDE - 0.05), [0, y * (TALL + 0.02), 0], WIDE + 0.1), { mat: wood, tone: 0.8 }).add(together(sphere(-WIDE - 0.06, y * (TALL + 0.02), 0, 0.035), sphere(WIDE + 0.06, y * (TALL + 0.02), 0, 0.035)), red);
  for (let u = 0; u <= 1; u += 0.03) for (const k of [-1, 1]) scroll.disc({ at: [k * mix(WIDE * 0.7, 0, u), TALL + 0.03 + u * 0.24, 0], faces: [0, 0, 1], r: 0.0095, mat: black, light: [0.6, 0.5, 0, 0] });
  scene.put(scroll, SHEET, { yaw: YAW });

  // The painting on it: every touch adds what one more turn of the brush would.
  const stroke = kit.mat("stroke", { surface: "cloth", gain: 0.34, grain: 0.05, soft: true });
  const pale = kit.mat("pale", { surface: "metal", gain: 0.82, glow: 0.3, grain: 0.05, soft: true });
  const green = kit.mat("green", { surface: "pine", gain: 1.05, glow: 0.2, grain: 0.05, soft: true });
  const at = (x: number, y: number): [number, number] => [x * PIXEL, y * PIXEL];
  const oval = (d: Drawing, x: number, y: number, a: number, b: number, tilt: number, paint: number) => d.area(Array.from({ length: 20 }, (_, i): [number, number] => { const [p, q] = [Math.cos((i / 20) * TAU) * a, Math.sin((i / 20) * TAU) * b]; return at(x + p * Math.cos(tilt) - q * Math.sin(tilt), y + p * Math.sin(tilt) + q * Math.cos(tilt)); }), paint);
  const strokes: ((d: Drawing) => void)[] = [
    () => undefined,
    (d) => {
      for (const k of [-1, 1]) { oval(d, k * 11, 25, 4.6, 4.2, 0, stroke); oval(d, k * 6, 13, 3.4, 4.6, k * -0.5, stroke); d.dot(...at(k * 5, 14), white); }
      oval(d, 0, 7.5, 2.4, 1.6, 0, stroke); d.line([at(0, 6), at(0, 4), at(-2, 3)], stroke).line([at(0, 4), at(2, 3)], stroke);
    },
    (d) => {
      d.curve([at(-13, 21), at(-15, 13), at(-12, 5), at(-6, 1)], pale, 1).curve([at(13, 21), at(15, 13), at(12, 5), at(6, 1)], pale, 1).curve([at(-6, 27), at(0, 28), at(6, 27)], pale, 1);
      d.curve([at(-17, -6), at(-19, -16), at(-14, -27)], pale, 1).curve([at(17, -6), at(19, -16), at(14, -27)], pale, 1);
      d.curve([at(-13, 1), at(-17, -5), at(-11, -11), at(-3, -10)], stroke, 7).curve([at(13, 1), at(17, -5), at(11, -9), at(5, -6)], stroke, 7).curve([at(-12, 0), at(0, -2.5), at(12, 0)], stroke, 4);
      for (const k of [-1, 1]) { oval(d, k * 12.5, -25, 7.5, 6.5, k * 0.3, stroke); oval(d, k * 13, -25.5, 3, 2.4, 0, pale); for (const i of [-1, 0, 1]) d.dot(...at(k * 13 + i * 3, -21), pale); }
    },
    (d) => {
      d.line([at(-17, -21), at(17, 15)], green, 3);
      for (const u of [0.22, 0.5, 0.78]) d.line([at(mix(-17, 17, u) - 2, mix(-21, 15, u) + 2), at(mix(-17, 17, u) + 2, mix(-21, 15, u) - 2)], paper, 1);
      for (const [x, y] of [[23, 24], [25, 14], [13, 25], [22, 5], [7, 21]]) d.line([at(17, 15), at(x, y)], green, [3.4, 0.8]);
      for (const [x, y] of [[-24, -10], [-22, -3], [-15, -8]]) d.line([at(-14, -18), at(x, y)], green, [3, 0.8]);
    },
    (d) => { d.fill(at(16, -36), at(24, -28), seal).line([at(17.5, -34), at(20, -30), at(22.5, -34)], paper).dot(...at(20, -34), paper); },
  ];
  const pages = strokes.map((_, last) => {
    const page = new Drawing();
    for (const add of strokes.slice(0, last + 1)) add(page);
    const part = scene.part({ pivot: SHEET });
    page.put(scene, (x, y) => ({ at: beside(x, y + 0.01, 0.034).map((v, k) => v + SHEET[k]) as Vec3, faces: beside(0, 0, 1) }), { part, light: [0.95, 0.85, 0, 0] });
    return part;
  });
  // The brush waits beside the scroll.
  const BRUSH: Vec3 = [SHEET[0] + 0.66, SHEET[1] - 0.14, SHEET[2] + 0.3];
  const brush = scene.part({ pivot: BRUSH, move: [0, 0.022, 0], beats: 5, axis: [0, 0, 1] });
  const way = unit([0.52, 0.8, 0.3]);
  const on = (t: number): Vec3 => [way[0] * t, way[1] * t, way[2] * t];
  scene.put(
    new Thing()
      .add(pole(on(0.2), on(0.78), 0.031, 0.026), (x, y, z) => { const t = x * way[0] + y * way[1] + z * way[2]; return { mat: straw, tone: Math.abs(((t / 0.17) % 1) - 0.5) > 0.44 ? 0.55 : 1 }; })
      .add(sphere(...on(0.8), 0.03), red)
      .add(melted(0.02, pole(on(0.0), on(0.12), 0.008, 0.044), pole(on(0.12), on(0.21), 0.044, 0.034)), (x, y, z) => (x * way[0] + y * way[1] + z * way[2] < 0.1 ? black : white)),
    BRUSH, { part: brush }
  );

  // ── the raft that comes to the pointer ────────────────────────────────────────────────────
  const RAFT: Vec3 = [-0.5, 0.0, 0.62];
  const raft = scene.follower({ home: RAFT, front: [1, 0, 0], from: [-2.0, 0, 0.35], to: [1.15, 0, 0.8], speed: 0.55, strolls: 60 });
  const floats = scene.part({ pivot: RAFT, axis: [1, 0, 0], swing: 0.035, beats: 6, with: { who: raft } });
  const logs = new Thing();
  for (let i = -3; i <= 3; i++) logs.add(capsule([-0.46 + 0.02 * Math.abs(i), 0.035, i * 0.052], [0.4, 0.035, i * 0.052], 0.03), (x) => ({ mat: straw, tone: Math.abs((((x + i * 0.05) / 0.19) % 1) + (x + i * 0.05 < 0 ? 1 : 0) - 0.5) > 0.44 ? 0.45 : 0.82 + 0.05 * (i % 2) })).add(capsule([0.4, 0.035, i * 0.052], [0.54, 0.1, i * 0.045], 0.026), { mat: straw, tone: 0.8 });
  logs.add(together(box(-0.25, 0.062, 0, 0.016, 0.014, 0.19), box(0.25, 0.062, 0, 0.016, 0.014, 0.19)), { mat: wood, tone: 0.7 });
  logs.add(melted(0.01, cone(-0.12, 0.11, 0.06, 0.05, 0.065, 0.05)), { mat: wood, tone: 1.1 }).add(pole([0.4, 0.06, -0.08], [0.44, 0.52, -0.08], 0.013), black).add(pole([0.44, 0.52, -0.08], [0.54, 0.5, -0.08], 0.012), black);
  scene.put(logs, RAFT, { part: floats });
  scene.put(lantern(0.062), [RAFT[0] + 0.54, 0.5, RAFT[2] - 0.08], { part: floats });
  const FISHER: Vec3 = [RAFT[0] - 0.3, 0.065, RAFT[2]];
  const poling = scene.part({ pivot: [FISHER[0], 0.1, FISHER[2]], axis: [0, 0, 1], swing: 0.16, with: { who: raft, pace: 5 } });
  scene.put(person(kit, { coat: "cloth", legs: "dark", hat: "none", skin: "sand" }).add(cone(0, 0.435, 0, 0.13, 0.008, 0.045), straw).add(pole([0.1, 0.92, 0.1], [0.12, -0.12, 0.02], 0.0145), { mat: wood, tone: 0.8 }), FISHER, { part: poling, yaw: 1.25, size: 1.12 });
  const cormorant = () => new Thing()
    .add(melted(0.03, ellipsoid(0, 0.09, 0, 0.042, 0.062, 0.05), capsule([0, 0.12, 0.02], [0, 0.2, 0.045], 0.019), sphere(0, 0.21, 0.05, 0.025)), black)
    .add(capsule([0, 0.205, 0.065], [0, 0.198, 0.12], 0.0105), kit.mat("brass")).add(ellipsoid(0, 0.045, -0.055, 0.02, 0.012, 0.045), black);
  const birds = [[0.12, 0.09], [0.3, -0.02]].map(([x, z], i) => {
    const place: Vec3 = [RAFT[0] + x, 0.06, RAFT[2] + z];
    const part = scene.part({ pivot: place, axis: [0, 1, 0], swing: 0.3, beats: 2, start: i * 2, with: { who: raft } });
    scene.put(cormorant(), place, { part, yaw: i ? 1.1 : 0.4, size: 1.15 });
    return part;
  });
  const splash = scene.burst({ who: raft, at: [RAFT[0] + 0.36, 0.03, RAFT[2] + 0.2], count: 34, mat: [white, river], r: 0.022, speed: 1.2, gravity: 3, seconds: 0.9, spread: 0.7, wide: 0.05 });

  // ── a buffalo with a boy on its back, on an islet in front ────────────────────────────────
  const ISLET: Vec3 = [1.86, 0, 0.98];
  scene.add(uneven(ellipsoid(ISLET[0], -0.03, ISLET[2], 0.52, 0.13, 0.24), 0.04, 5, 3), (x, y, z, _nx, ny) => ({ mat: ny > 0.5 ? moss : ink, tone: (ny > 0.5 ? 0.9 : 1) + 0.25 * noise(x * 12, y * 5, z * 12) }));
  const hide = kit.mat("hide", { surface: "rock", gain: 0.72, grain: 0.12 });
  const ox = beast(kit, { coat: hide, long: 0.27, wide: 0.125, deep: 0.125, legs: 0.13, neck: [0.09, 0.0], head: 0.095, snout: wash, tail: "long", ears: "side", thick: 0.036 });
  for (const k of [-1, 1]) ox.add(together(pole([k * 0.05, 0.36, 0.28], [k * 0.17, 0.4, 0.24], 0.02, 0.016), pole([k * 0.17, 0.4, 0.24], [k * 0.22, 0.5, 0.18], 0.016, 0.006)), { mat: wash, tone: 0.8 });
  ox.with(person(kit, { coat: red, legs: "dark", hat: "none", skin: "sand", sits: true }).add(uneven(ellipsoid(0, 0.265, -0.012, 0.061, 0.04, 0.058), 0.006, 20, 1), black).add(capsule([-0.03, 0.225, 0.075], [0.16, 0.2, 0.09], 0.0105), straw), [0, 0.345, -0.02], 0, 0.92);
  const grazes = scene.part({ pivot: [ISLET[0], 0.09, ISLET[2]], axis: [0, 1, 0], swing: 0.05, beats: 2 });
  scene.put(ox, [ISLET[0], 0.075, ISLET[2]], { part: grazes, yaw: -1.05 });
  const notes: { at: Vec3; way: Vec3; start: number }[] = [0, 1, 2].map((i) => ({ at: [ISLET[0] - 0.1 + i * 0.05, 0.74, ISLET[2] + 0.14], way: unit([[-1, -0.2, 0.75][i], 0.9, 0]), start: i * 0.45 }));
  const tune = burstOf(scene, { speed: 0.42, gravity: -0.05, seconds: 4, whole: true }, pictures(NOTE, { x: seal }, notes, 0.026).map((d) => ({ ...d, light: [0.7, 0.8, 0.1, 0] })));

  // ── bamboo in front on the left ───────────────────────────────────────────────────────────
  const culms: [number, number, number, number][] = [[-2.34, 0.86, 1.5, 0.12], [-2.16, 1.02, 1.12, 0.2], [-2.5, 1.08, 0.95, -0.08]];
  scene.add(uneven(ellipsoid(-2.32, -0.03, 0.98, 0.36, 0.1, 0.22), 0.04, 5, 8), (x, _y, z, _nx, ny) => ({ mat: ny > 0.5 ? moss : ink, tone: 0.95 + 0.25 * noise(x * 12, 1, z * 12) }));
  culms.forEach(([x, z, high, lean], i) => {
    const along = (u: number): Vec3 => [x + lean * u * u, u * high, z];
    for (let k = 0; k < 6; k++) scene.add(pole(along(k / 6 + 0.012), along((k + 1) / 6 - 0.012), 0.027 - k * 0.002, 0.026 - k * 0.002), { mat: needles, tone: 1.25 - 0.08 * i }, { sway: (_x, y) => (y / high) * 0.35 });
    for (let k = 0; k < 26; k++) {
      const u = kit.between(0.36, 1);
      const from = along(u);
      const [a, long] = [kit.between(-0.5, 0.9) * (k % 2 ? 1 : -1) + (k % 2 ? 0 : Math.PI), kit.between(0.14, 0.24)];
      const tip: Vec3 = [Math.cos(a) * long, -Math.abs(Math.sin(a)) * long * 0.75 - 0.03, kit.between(-0.08, 0.1)];
      for (let t = 0; t <= 1; t += 0.07) scene.disc({ at: [from[0] + tip[0] * t, from[1] + tip[1] * t * t + 0.02 * Math.sin(t * 3), from[2] + tip[2] * t + 0.02], faces: unit([0.1, 0.35, 0.9]), r: 0.024 * Math.sin(Math.PI * mix(0.2, 0.97, t)) + 0.005, mat: k % 3 ? needles : line, tone: 0.95, moves: DISC.sway, start: u * 0.6, light: [0.8, 0.7, 0, 0] });
    }
  });

  // ── mist: at the feet of the peaks, and a veil that comes when it is called ───────────────
  const bank = (list: [number, number, number, number, number][], seed: number) => { const all = new Thing(); for (const [x, y, z, a, b] of list) all.add(uneven(ellipsoid(x, y, z, a, b, a * 0.4), 0.03, 4, seed + x), (_px, _py, _pz, _nx, ny) => ({ mat: mist, tone: 0.9 + 0.14 * ny }), { shadow: false }); return all; };
  const low = scene.part({ pivot: [0, 0, 0], move: [0.16, 0.01, 0], beats: 1 });
  scene.put(bank([[-1.5, 0.1, -0.72, 0.5, 0.11], [-0.35, 0.12, -1.0, 0.62, 0.13], [0.62, 0.1, -0.62, 0.55, 0.1], [1.35, 0.14, -0.95, 0.6, 0.13]], 3), [0, 0, 0], { part: low });
  const high = scene.part({ pivot: [0, 0, 0], move: [0.2, 0, 0], beats: 1, start: 2.4 });
  scene.put(bank([[0.35, 0.92, -0.86, 0.36, 0.055], [0.02, 0.98, -0.9, 0.22, 0.045], [-2.5, 0.72, 0.36, 0.34, 0.055], [2.5, 0.62, 0.14, 0.34, 0.055]], 9), [0, 0, 0], { part: high });
  const veil = scene.part({ pivot: [0, 0, 0], away: true });
  scene.put(bank([[-1.5, 0.75, -0.35, 0.62, 0.17], [-0.8, 0.95, -0.4, 0.75, 0.24], [0, 0.85, -0.35, 0.8, 0.26], [0.75, 1.0, -0.4, 0.7, 0.2], [1.4, 0.8, -0.35, 0.55, 0.14], [-0.4, 1.3, -0.45, 0.6, 0.15], [0.5, 1.35, -0.45, 0.5, 0.12]], 15), [0, 0, 0], { part: veil });

  // ── cranes ────────────────────────────────────────────────────────────────────────────────
  const crane = new Drawing()
    .curve(inPixels([[-10, 0], [-2, 1], [4, 1.5], [9, 3], [14, 4]]), white, [2.4, 2]).area(looped(inPixels([[-7, -0.5], [-2, -2.5], [4, -1.5], [6, 1.5], [0, 3], [-6, 2]])), white)
    .line(inPixels([[14, 4], [19, 3.5]]), line, [1.6, 0.8]).dot(...inPixels([[13, 5]])[0], seal).dot(...inPixels([[14, 5]])[0], seal).line(inPixels([[-7, 0], [-18, -1.5]]), line, 1)
    .area(inPixels([[-3, 1], [4, 2], [1, 13], [-5, 17], [-4, 10]]), (_x, y) => (y > 0.15 ? line : white)).area(inPixels([[0, 1], [4, 1], [8, 11], [6, 15], [3, 9]]), (_x, y) => (y > 0.14 ? line : pale));
  const flock = [[0, 0, 0], [-0.5, 0.16, -0.12], [-0.62, -0.18, 0.12], [-1.12, 0.02, 0.05]].map(([x, y, z], i) => {
    const place: Vec3 = [x + 0.3, 2.38 + y, -0.72 + z];
    const part = scene.part({ pivot: place, away: true, move: [0, 0.05, 0], beats: 6, start: i * 1.3 });
    crane.put(scene, place, { part, both: true, light: [1, 0.9, 0, 0], size: 1 - i * 0.06 });
    return part;
  });

  // ── what a touch does ─────────────────────────────────────────────────────────────────────
  scene.spot("Paint the next brush strokes", SHEET, 0.5, act.go(brush, 1.5, { move: [-0.62, -0.06, -0.18] }), act.swing(brush, 1.3, { turn: 0.32, after: 0.35 }), act.show(pages, 0.75));
  scene.spot("Send a cormorant fishing", { who: raft, at: [RAFT[0] + 0.24, 0.18, RAFT[2] + 0.04] }, 0.22, act.go(birds[0], 2.6, { move: [0.24, -0.34, 0.1] }), act.bow(birds[0], 0.7, [0, 0.3, 0]), act.bow(birds[0], 0.7, [0, 0.3, 0], 1.9), act.burst(splash, 0.55), act.burst(splash, 1.75));
  scene.spot("Switch the paper lanterns", { who: raft, at: [RAFT[0] + 0.5, 0.42, RAFT[2] - 0.08] }, 0.17, act.lamps(0));
  scene.spot("Let the fisherman tip his hat", { who: raft, at: [FISHER[0], 0.4, FISHER[2]] }, 0.26, act.go(poling, 1.5, { turn: -0.35 }));
  scene.spot("Ring the pavilion bell", [HALL[0], HALL[1] + 0.25, HALL[2] + 0.1], 0.36, act.swing(bell, 3, { turn: 0.75 }));
  scene.spot("Let the carp leap the falls", [[poolX, 0.05, poolZ + 0.15], falls(TOP)], 0.2, act.go(carp, 3.4, { move: [falls(TOP)[0] - poolX, 1.12, falls(TOP)[2] - poolZ] }), act.swing(carp, 3.2, { turn: 0.5 }), act.burst(spray), act.burst(spray, 2.9));
  scene.spot("Let the boy play a tune", [ISLET[0], 0.35, ISLET[2]], 0.34, act.burst(tune, 0.1), act.swing(grazes, 2.4, { turn: 0.16 }));
  scene.spot("Shake the crooked pine", [[1.2, 2.1, 0.2], [2.4, 2.0, 0]], 0.26, act.swing(pine, 1.8, { turn: 0.05 }), act.burst(shed, 0.1));
  scene.spot("Raise or lower the red sun", SUN, 0.6, act.flip(sun, 3, { move: [-0.35, -1.25, 0] }));
  scene.spot("Send mist past the peaks", [0.62, 0.9, -0.7], 0.5, act.pass(veil, 13, [5.6, 0, 0]));
  scene.spot("Send the cranes over the river", [-0.55, 2.5, -0.9], 0.34, ...flock.map((p, i) => act.pass(p, 8 + i * 0.12, [4.6, 0.2, 0])));
  return scene;
}
