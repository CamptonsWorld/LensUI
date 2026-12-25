import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, length, melted, mix, noise, pole, shape, sphere, tipped, together, uneven, unit, without, type Shape, type Vec3 } from "../shapes";
import { flies } from "../wings";

/** Where the nest lies, on top of the tallest rock. */
const NEST: Vec3 = [0, 1.0, -0.12];
const YAW = 0.22;

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A feather: long and flat, widest beyond its middle. `n` is the way its flat side faces. */
function feather(a: Vec3, b: Vec3, w: number, n: Vec3 = [0, 0, 1]): Shape {
  const long = length(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const s = unit(cross(n, d));
  const f = cross(d, s);
  return shape((x, y, z) => {
    const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
    const u = (px * d[0] + py * d[1] + pz * d[2]) / long;
    const half = w * Math.sin(Math.PI * (0.12 + 0.86 * clamp(u, 0, 1) ** 1.25)) ** 0.75;
    return Math.max(Math.abs(px * s[0] + py * s[1] + pz * s[2]) - half, Math.abs(px * f[0] + py * f[1] + pz * f[2]) - 0.022, -u * long, (u - 1) * long) * 0.7;
  }, [mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), mix(a[2], b[2], 0.5)], long / 2 + w);
}

/** The six-sided columns that stand within `r` of a place, each with a height of its own. */
function columns(at: Vec3, r: number, w: number, top: (out: number, id: number) => number): { x: number; z: number; y: number; id: number }[] {
  const out: { x: number; z: number; y: number; id: number }[] = [];
  const n = Math.ceil(r / w) + 1;
  for (let i = -n; i <= n; i += 1)
    for (let j = -n; j <= n; j += 1) {
      const [x, z] = [(i + (j % 2 ? 0.5 : 0)) * w, j * w * 0.866];
      const d = flat(x, z);
      const id = shadeOf(i * 3.1 + at[0], j * 1.7 + at[2]);
      if (d <= r) out.push({ x: at[0] + x, z: at[2] + z, y: at[1] + top(d / r, id), id });
    }
  return out;
}

export function phoenixNest(): Scene {
  const scene = new Scene("phoenix-nest", "Phoenix's nest", { rock: "#6A5570", grass: "#8FA04A", wall: "#FFD0A4", roof: "#FF7426", wood: "#94553A", water: "#4CC6EA", light: "#FFD84E", pine: "#2E6E74", cloth: "#EC2B3C", bloom: "#FF5F9E", metal: "#8D88B0", snow: "#FFF2DE" });
  scene.about = "A great fire bird nests above a lake of lava, and its young one flies to your pointer.";
  scene.words = "phoenix firebird bird fire flames feathers egg hatch volcano lava magma ash ashes rises rising reborn salamander hermit legend myth ember basalt";
  scene.view = { yaw: 0.3, pitch: 0.24, distance: 17, target: [0, 0.8, 0] };
  scene.headroom = 0.2;
  scene.light = "dusk";
  scene.key = [-0.5, 0.62, 0.6];
  scene.lampColour = "#FFA24A";
  scene.air.fall = [0.3, 1.5, 7];
  scene.sky = skyLike("pattern-malachite", { stops: ["#0B0408", "#1A0810", "#360E18", "#661C16", "#BE5A22"], loop: 60 });
  const kit = new Kit(scene, 777);
  const [basalt, red, orange, gold, white, black, wood, blue, skin, teal, steel, pink] = [kit.mat("rock", { gain: 0.86, glow: 0.3 }), kit.mat("cloth", { glow: 0.62 }), kit.mat("roof", { glow: 0.66 }), kit.mat("gold", { surface: "light", gain: 0.8, glow: 0.72 }), kit.mat("white", { glow: 0.66 }), kit.mat("black"), kit.mat("wood", { glow: 0.42 }), kit.mat("water", { glow: 0.7 }), kit.mat("skin", { surface: "wall", gain: 1.02, glow: 0.8 }), kit.mat("pine", { gain: 1.1, glow: 0.42 }), kit.mat("metal", { glow: 0.42 }), kit.mat("bloom", { glow: 0.6 })];
  kit.mat("ember", { surface: "light", gain: 0.74 });
  kit.mat("fire", { surface: "roof", gain: 1.12, glow: 1 });
  const lava = kit.mat("lava", { surface: "roof", gain: 1.15, glow: 1 });
  const hot = kit.mat("hot", { surface: "light", gain: 0.92, glow: 0.76 });
  const ash = kit.mat("ash", { surface: "metal", gain: 0.62, glow: 0.3 });

  // ── black sand round a lake of lava ──
  const LAKE: Vec3 = [-0.1, 0, 0.72];
  const spill = (z: number) => 0.3 + 0.12 * Math.sin(z * 2.6);
  const shore = (x: number, z: number) => Math.min(flat((x - LAKE[0]) / 1.5, (z - LAKE[2]) / 0.98) - 1 + 0.13 * noise(x * 1.7, 3, z * 1.7), Math.max((Math.abs(x - spill(z)) - 0.17) * 1.1, 1.2 - z));
  const { edge, ground } = kit.island({
    r: 2.66, seed: 31, uneven: 0.75, deep: 1.35, top: "rock", under: "rock", skin: "rock", hang: false,
    hill: (x, z) => 0.03 - 0.2 * clamp(-shore(x, z) * 3.2, 0, 1) + 0.16 * clamp(flat(x, z) - 1.9, 0, 0.6),
    paint: (x, z) => {
      const s = shore(x, z);
      if (s < 0.05) return { mat: lava, tone: 0.95 };
      if (s < 0.13) return { mat: orange, tone: 0.7 };
      const vein = Math.abs(noise(x * 1.5 + 9, 2, z * 1.5));
      return vein < 0.032 ? { mat: lava, tone: 0.9 } : { mat: basalt, tone: 0.62 + 0.12 * noise(x * 6, 1, z * 6) };
    },
  });
  scene.add(shape((x, y, z) => Math.max(shore(x, z) * 0.8, Math.abs(y + 0.06) - 0.025, z - edge(x, z) - 0.02 + 9 * Math.max(0, flat(x, z) - edge(x, z))) * 0.8, [LAKE[0], -0.06, LAKE[2] + 0.3], 2.1), (x, _y, z) => {
    const crust = noise(x * 2.6, 4, z * 2.6) + 0.5 * noise(x * 6, 2, z * 6);
    return crust > 0.36 ? { mat: ash, tone: 0.8 } : { mat: crust < -0.32 ? hot : lava, tone: crust > 0.24 ? 0.75 : 1 };
  }, { moves: DISC.glint, shadow: false });
  for (let i = 0; i < 240; i += 1) {
    const x = spill(2.4) + kit.between(-0.17, 0.17);
    const z = Math.sqrt(Math.max(0, edge(x, 2.4) ** 2 - x * x));
    scene.disc({ at: [x, -0.05, z - 0.02], faces: [0.12, 0, 1], r: kit.between(0.03, 0.05), mat: i % 4 ? lava : hot, moves: DISC.fall, start: kit.rnd(), light: [1, 1, 0, 0] });
  }
  scene.lamp([LAKE[0] - 0.55, 0.22, LAKE[2] + 0.25], { reach: 1.7, power: 1.25, group: 0, halo: 0 });
  scene.lamp([LAKE[0] + 0.7, 0.22, LAKE[2] + 0.2], { reach: 1.7, power: 1.25, group: 0, halo: 0 });
  for (let i = 0; i < 44; i += 1) scene.disc({ at: [LAKE[0] + kit.between(-1.2, 1.2), 0, LAKE[2] + kit.between(-0.6, 0.7)], faces: [0, 1, 0], r: kit.between(0.014, 0.026), mat: i % 3 ? hot : lava, moves: DISC.spark, start: kit.rnd(), light: [1, 1, 0, 0] });

  // ── towers of six-sided rock ──
  const stone = (list: ReturnType<typeof columns>, w: number, foot = -0.25) => {
    for (const c of list) scene.add(shape((x, y, z) => {
      const [dx, dz] = [Math.abs(x - c.x), Math.abs(z - c.z)];
      return Math.max(Math.max(dx, dx * 0.5 + dz * 0.866) - w * 0.485, y - c.y, foot - y) * 0.86;
    }, [c.x, (c.y + foot) / 2, c.z], flat(w * 0.6, (c.y - foot) / 2)), (x, y, z, _nx, ny) => {
      if (ny > 0.6) return { mat: basalt, tone: 1.02 + 0.22 * c.id };
      const joint = fract((y + c.id * 0.3) / 0.27) < 0.09;
      const warm = clamp(1 - (y + 0.05) / 0.22, 0, 1);
      if (warm > 0.35 && noise(x * 7, y * 9, z * 7) < warm - 0.55) return { mat: lava, tone: 0.8 };
      return { mat: basalt, tone: (joint ? 0.58 : 0.76) + 0.24 * c.id };
    });
  };
  const peak = columns([NEST[0], 0, NEST[2]], 0.86, 0.29, (out, id) => (out < 0.62 ? 0.94 : 0.78 - 0.42 * (out - 0.62) - 0.3 * id));
  stone(peak, 0.29);
  const HOME: Vec3 = [1.78, 0, -0.22];
  stone(columns(HOME, 0.62, 0.29, (out, id) => (out < 0.8 ? 0.52 : 0.34 - 0.2 * id)), 0.29);
  const CRADLE: Vec3 = [-1.62, 0, 0.62];
  stone(columns(CRADLE, 0.3, 0.26, (out, id) => (out < 0.4 ? 0.34 : 0.24 - 0.1 * id)), 0.26);
  stone(columns([-1.72, 0, -0.95], 0.52, 0.27, (out, id) => 0.62 - 0.34 * out - 0.2 * id), 0.27);
  stone(columns([0.95, 0, -1.55], 0.4, 0.27, (_out, id) => 0.3 + 0.5 * id), 0.27);
  // Lava that runs out of the tallest one.
  for (const [a, from] of [[1.88, 0.78]]) {
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    for (let i = 0; i < 260; i += 1) {
      const u = kit.rnd();
      const w = kit.between(-0.085, 0.085);
      const out = 0.86 + 0.05 * u;
      scene.disc({ at: [NEST[0] + cx * out - cz * w, from - 0.82 * u, NEST[2] + cz * out + cx * w], faces: [cx, 0.25, cz], r: kit.between(0.026, 0.042), mat: i % 3 ? lava : hot, moves: DISC.glint, light: [1, 1, 0, 0] });
    }
  }
  const spurt = scene.burst({ at: [NEST[0] - 0.27, 0.72, NEST[2] + 0.86], count: 120, mat: [lava, hot, orange], r: 0.036, speed: 1.5, gravity: 2.3, seconds: 2.4, spread: 0.7, wide: 0.07, way: [-0.1, 0.9, 0.7], light: [1, 1, 0, 0] });

  // ── the nest ──
  scene.add(uneven(shape((x, y, z) => flat(flat(x - NEST[0], z - NEST[2]) - 0.62, (y - NEST[1]) * 1.15) - 0.12, NEST, 0.78), 0.05, 6, 3), (x, y, z) => ({ mat: wood, tone: 0.72 + 0.35 * noise(x * 13, y * 13, z * 13) }));
  for (let i = 0; i < 74; i += 1) {
    const a = i * 2.39996;
    const [r, y] = [kit.between(0.54, 0.74), kit.between(-0.08, 0.13)];
    const [turn, up, long] = [a + Math.PI / 2 + kit.between(-0.5, 0.5), kit.between(-0.25, 0.4), kit.between(0.14, 0.28)];
    const mid: Vec3 = [NEST[0] + Math.cos(a) * r, NEST[1] + y, NEST[2] + Math.sin(a) * r];
    const way: Vec3 = [Math.cos(turn) * long, up * long, Math.sin(turn) * long];
    scene.add(pole([mid[0] - way[0], mid[1] - way[1], mid[2] - way[2]], [mid[0] + way[0], mid[1] + way[1], mid[2] + way[2]], 0.022, 0.015), i % 9 === 0 ? { mat: lava, tone: 0.95 } : { mat: wood, tone: 0.75 + 0.5 * kit.rnd() }, { shadow: false });
  }
  scene.put(kit.flames(0.4, 0.5, { count: 90, sparks: 40 }), [NEST[0], NEST[1] - 0.05, NEST[2] + 0.05]);
  scene.lamp([NEST[0], NEST[1] + 0.35, NEST[2] + 0.45], { reach: 2.1, power: 1.5, group: 0, halo: 0.75 });

  // ── the phoenix ──
  const BIRD: Vec3 = [NEST[0], NEST[1] + 0.02, NEST[2]];
  const body = scene.part({ pivot: BIRD, move: [0, 0.022, 0], beats: 5 });
  const plume = (x: number, y: number, z: number) => {
    const row = Math.floor((y + 9) / 0.075);
    const scale = flat(fract((y + 9) / 0.075) - 0.1, (fract((Math.atan2(z, x) / Math.PI) * 5 + (row % 2) * 0.5) - 0.5) * 1.5);
    const warm = clamp((1.2 - y) / 0.8, 0, 1) + 0.25 * (z > 0 ? 1 : 0);
    return { mat: warm > 0.86 ? gold : warm > 0.42 ? orange : red, tone: scale > 0.62 ? 0.82 : 1.08 };
  };
  const head = new Thing()
    .add(melted(0.09, ellipsoid(0, 0.52, 0, 0.23, 0.33, 0.21), capsule([0, 0.74, 0.02], [0.02, 1.02, 0.02], 0.115), capsule([0.02, 1.02, 0.02], [0.01, 1.2, 0.09], 0.085), ellipsoid(0.01, 1.27, 0.12, 0.125, 0.125, 0.135)), plume)
    .add(cone(0, 0, 0, 0.055, 0.004, 0.09), gold, {})
    .add(together(...[-1, 1].map((s) => sphere(s * 0.085 + 0.01, 1.295, 0.2, 0.034))), black, { shadow: false })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.096 + 0.01, 1.31, 0.226, 0.013))), white, { shadow: false })
    .add(together(...[-1, 1].map((s) => pole([s * 0.09, 0.26, 0.02], [s * 0.1, 0.02, 0.06], 0.034, 0.028))), { mat: gold, tone: 0.85 });
  // The beak was made at the foot; it belongs on the head.
  head.solids.splice(1, 1);
  head.add(melted(0.012, pole([0.01, 1.255, 0.22], [0.01, 1.2, 0.4], 0.05, 0.01)), { mat: gold, tone: 0.78 });
  for (const [x, long, lean] of [[0, 0.42, 0], [-0.045, 0.34, -0.34], [0.05, 0.34, 0.34], [-0.075, 0.24, -0.7], [0.085, 0.24, 0.7]]) head.add(feather([x + 0.01, 1.32, 0.08], [x + Math.sin(lean) * long, 1.32 + long * 0.86, -0.02 - long * 0.42], 0.044, [0.3, 0.3, 1]), (_x, y) => ({ mat: y > 1.32 + long * 0.55 ? gold : orange, tone: 1.1 }), { shadow: false });
  scene.put(head, BIRD, { yaw: YAW, part: body });

  /** One wing, spread and lifted, for the left (-1) or the right (1) of the picture. */
  const wing = (s: number): Thing => {
    const t = new Thing();
    const ends: [Vec3, Vec3, number][] = [
      [[0.66, 1.3, 0], [0.74, 2.12, -0.12], 0.075], [[0.68, 1.29, 0], [1.02, 2.06, -0.12], 0.08], [[0.7, 1.27, 0], [1.26, 1.9, -0.1], 0.085], [[0.7, 1.24, 0], [1.43, 1.66, -0.08], 0.088], [[0.68, 1.18, 0], [1.52, 1.38, -0.05], 0.09],
      [[0.62, 1.1, 0], [1.46, 1.1, -0.03], 0.09], [[0.54, 1.0, 0], [1.32, 0.86, -0.01], 0.09], [[0.44, 0.9, 0], [1.1, 0.66, 0.01], 0.09], [[0.32, 0.8, 0], [0.84, 0.52, 0.02], 0.085],
    ];
    const shade = (x: number, y: number) => {
      const out = flat(Math.abs(x) - 0.3, y - 0.85);
      return out > 1.02 ? { mat: hot, tone: 1 } : out > 0.72 ? { mat: gold, tone: 1.05 } : out > 0.4 ? { mat: orange, tone: 1.08 } : { mat: red, tone: 1.1 };
    };
    ends.forEach(([a, b, w], i) => {
      const z = i % 2 ? 0.02 : -0.02;
      t.add(feather([s * a[0], a[1], a[2] + z], [s * b[0], b[1], b[2] + z], w, [s * 0.12, 0, 1]), (x, y) => ({ ...shade(x, y), tone: shade(x, y).tone * (i % 2 ? 1 : 0.86) }));
    });
    ends.slice(1).forEach(([a, b, w], i) => t.add(feather([s * a[0] * 0.96, a[1], 0.05], [s * mix(a[0], b[0], 0.5), mix(a[1], b[1], 0.5), 0.045], w * 0.85, [s * 0.12, 0, 1]), { mat: i % 2 ? red : pink, tone: 1.1 }, { shadow: false }));
    return t.add(melted(0.03, capsule([s * 0.18, 0.74, 0], [s * 0.46, 0.98, 0.03], 0.075), capsule([s * 0.46, 0.98, 0.03], [s * 0.68, 1.3, 0.02], 0.062)), (x, y) => ({ mat: red, tone: fract((Math.abs(x) + y + 9) / 0.07) < 0.3 ? 0.85 : 1.12 }));
  };
  const wings = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [BIRD[0] + s * 0.2 * Math.cos(YAW), BIRD[1] + 0.76, BIRD[2] - s * 0.2 * Math.sin(YAW)], axis: [Math.sin(YAW), 0, Math.cos(YAW)], swing: 0.05, beats: 5, start: s > 0 ? 0 : 0.5, near: { reach: 1, turn: s * 0.2, at: [NEST[0], NEST[1] + 0.9, NEST[2]] } });
    scene.put(wing(s), BIRD, { yaw: YAW, part });
    return part;
  });
  const tail = scene.part({ pivot: BIRD, move: [0, 0.015, 0], beats: 5 });
  [[0, 1.42, 0], [0.16, 1.18, 0.05], [-0.13, 1.1, -0.06], [0.3, 0.86, 0.1], [-0.26, 0.76, -0.1]].forEach(([aside, long, back], i) => {
    const at = (u: number): Vec3 => {
      const over = clamp(u / 0.42, 0, 1);
      const down = clamp((u - 0.42) / 0.58, 0, 1);
      return [BIRD[0] - 0.16 - 0.72 * over - 0.1 * down + aside * u, BIRD[1] + 0.34 - 0.18 * over ** 2 - long * down * 0.92, BIRD[2] + 0.1 + 0.62 * over + 0.12 * Math.sin(down * 3) + back * u];
    };
    const n = 16;
    scene.add(together(...Array.from({ length: n }, (_, k) => pole(at(k / n), at((k + 1.1) / n), 0.05 - 0.02 * (k / n), 0.05 - 0.02 * ((k + 1) / n)))), (_x, y) => {
      const u = clamp((BIRD[1] + 0.3 - y) / (long + 0.1), 0, 1);
      return { mat: u < 0.25 ? red : u < 0.6 ? orange : gold, tone: 1.08 };
    }, { part: tail });
    const end = at(1);
    scene.add(ellipsoid(end[0], end[1], end[2], 0.1, 0.13, 0.026), (x, y) => {
      const d = flat((x - end[0]) / 0.1, (y - end[1] + 0.02) / 0.13);
      return d < 0.34 ? black : d < 0.62 ? { mat: blue, tone: 1.1 } : { mat: i % 2 ? hot : orange, tone: 1.1 };
    }, { part: tail });
  });
  const blaze = scene.burst({ at: [BIRD[0], BIRD[1] + 0.3, BIRD[2] + 0.2], count: 260, mat: [lava, hot, orange, red], r: 0.062, speed: 1.75, gravity: 0.35, seconds: 3, spread: 0.95, wide: 0.36, light: [1, 1, 0, 0] });
  const embers = scene.burst({ at: [BIRD[0], BIRD[1] + 0.55, BIRD[2] + 0.1], count: 120, mat: [gold, hot, white], r: 0.032, speed: 1.6, gravity: 0.5, seconds: 2.6, wide: 0.2, ball: true, light: [1, 1, 0, 0] });

  // ── a young one that flies to the pointer ──
  const YOUNG: Vec3 = [2.2, 1.72, 0.45];
  const nestling = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.075, 0.08, 0.14), sphere(0, 0.06, 0.16, 0.062)), (_x, y, z) => ({ mat: y < -0.01 ? gold : z > 0.08 ? red : orange, tone: 1.1 }))
    .add(cone(0, 0.05, 0.235, 0.024, 0.003, 0.03), { mat: hot, tone: 0.9 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.045, 0.08, 0.195, 0.015))), black, { shadow: false })
    .add(together(...[-0.02, 0, 0.02].map((x) => capsule([x, 0.11, 0.15], [x * 2.6, 0.19, 0.1], 0.0125))), hot)
    .add(together(...[-0.06, 0, 0.06].map((x) => feather([x * 0.4, 0, -0.1], [x * 2.4, 0.02, -0.42], 0.03, [0, 1, 0]))), (_x, _y, z) => ({ mat: z < -0.3 ? hot : red, tone: 1.1 }));
  const flame = (s: number) => new Thing().add(together(...[0, 1, 2, 3].map((k) => feather([0, 0, 0.05 - k * 0.04], [s * (0.36 - k * 0.04), 0.03, 0.04 - k * 0.1], 0.045, [0, 1, 0]))), (x) => ({ mat: Math.abs(x) > 0.2 ? gold : orange, tone: 1.1 }));
  const { who: young } = flies(scene, { body: nestling, wing: flame, shoulder: [0.05, 0.03, 0] }, YOUNG, { yaw: -0.9, size: 1.5, flaps: 0.6, beats: 24, from: [-2.4, 0.4, 2.0], to: [2.4, 3.2, 2.05], speed: 2.6, strolls: 13 });
  const trail = scene.burst({ who: young, at: [YOUNG[0], YOUNG[1], YOUNG[2]], count: 34, mat: [hot, orange, red], r: 0.034, speed: 0.5, gravity: 0.35, seconds: 1.7, wide: 0.08, ball: true, light: [1, 1, 0, 0] });

  // ── an egg about to hatch ──
  const EGG: Vec3 = [CRADLE[0], 0.4, CRADLE[2]];
  scene.add(uneven(shape((x, y, z) => flat(flat(x - EGG[0], z - EGG[2]) - 0.21, y - EGG[1] + 0.02) - 0.065, EGG, 0.3), 0.04, 9, 5), (x, y, z) => ({ mat: wood, tone: 0.8 + 0.4 * noise(x * 16, y * 16, z * 16) }));
  const shell = ellipsoid(EGG[0], EGG[1] + 0.17, EGG[2], 0.16, 0.215, 0.16);
  const rip = (x: number, y: number, z: number) => y - EGG[1] - 0.2 - 0.035 * (Math.abs(fract((Math.atan2(z - EGG[2], x - EGG[0]) / Math.PI) * 4) - 0.5) * 4 - 1);
  const spots = (x: number, y: number, z: number) => (noise(x * 13, y * 13, z * 13) > 0.22 ? { mat: red, tone: 1.05 } : { mat: gold, tone: 1.1 });
  const lid = scene.part({ pivot: [EGG[0] + 0.13, EGG[1] + 0.2, EGG[2]], axis: [0, 0, 1], near: { reach: 0.36, turn: -0.4, at: EGG, stays: 1 } });
  const hollowed = without(shell, ellipsoid(EGG[0], EGG[1] + 0.17, EGG[2], 0.125, 0.18, 0.125));
  scene.add(shape((x, y, z) => Math.max(hollowed.dist(x, y, z), rip(x, y, z) * 0.7), shell.centre, shell.reach), spots);
  scene.add(shape((x, y, z) => Math.max(hollowed.dist(x, y, z), -rip(x, y, z) * 0.7), shell.centre, shell.reach), spots, { part: lid });
  const baby = scene.part({ pivot: EGG, shown: [0, 0.2, 0], near: { reach: 0.36, move: [0, 0.07, 0], at: EGG, stays: 1 } });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.08, 0, 0.085, 0.075, 0.08), sphere(0, 0.175, 0.01, 0.068)), (_x, y) => ({ mat: y > 0.13 ? orange : gold, tone: 1.15 }))
    .add(cone(0, 0.165, 0.085, 0.02, 0.003, 0.025), hot)
    .add(together(sphere(-0.03, 0.19, 0.063, 0.014), sphere(0.03, 0.19, 0.063, 0.014)), black, { shadow: false })
    .add(together(...[-0.6, 0, 0.6].map((a) => pole([0, 0.23, 0], [Math.sin(a) * 0.05, 0.3, -0.01], 0.015, 0.006))), { mat: red, tone: 1.1 }), [EGG[0], EGG[1] + 0.03, EGG[2]], { yaw: 0.35, part: baby });
  const crackle = scene.burst({ at: [EGG[0], EGG[1] + 0.25, EGG[2] + 0.05], count: 54, mat: [hot, gold, white], r: 0.024, speed: 1, gravity: 0.7, seconds: 1.8, spread: 1, wide: 0.1, light: [1, 1, 0, 0] });

  // ── steps round the rock, and someone who has nearly made it ──
  const [FROM, TO, STEPS] = [1.42, -0.95, 13];
  for (let i = 0; i <= STEPS; i += 1) {
    const [a, y] = [mix(FROM, TO, i / STEPS), 0.06 + 0.66 * (i / STEPS)];
    scene.add(tipped(box(NEST[0] + Math.cos(a) * 0.95, y - 0.05, NEST[2] + Math.sin(a) * 0.95, 0.13, 0.05, 0.085, 0.01), [NEST[0] + Math.cos(a) * 0.95, y, NEST[2] + Math.sin(a) * 0.95], [0, 1, 0], -a), (_x, _y, _z, _nx, ny) => ({ mat: steel, tone: ny > 0.5 ? 1.1 : 0.7 }));
  }
  const start = mix(FROM, TO, 0.18);
  const CLIMB: Vec3 = [NEST[0] + Math.cos(start) * 0.97, 0.06 + 0.66 * 0.18, NEST[2] + Math.sin(start) * 0.97];
  const climber = scene.part({ pivot: [NEST[0], 0, NEST[2]] });
  scene.put(new Thing()
    .with(person(kit, { coat: teal, legs: "dark", skin, hat: "straw", hatMat: gold, wave: true }), [0, 0, 0])
    .add(box(0, 0.25, -0.085, 0.055, 0.075, 0.04, 0.015), { mat: wood, tone: 1.1 })
    .add(pole([0.13, 0.24, 0.02], [0.17, 0.66, 0.04], 0.011), { mat: wood, tone: 1.2 })
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x - 0.175, y - 0.76) - 0.085) - 0.014, Math.abs(z - 0.045) - 0.016), [0.175, 0.76, 0.045], 0.12), { mat: white, tone: 1.1 }), CLIMB, { yaw: 0.9, size: 0.86, part: climber });

  // ── a feather on its way down ──
  const DOWN: Vec3 = [-2.2, 1.72, 0.6];
  const falling = scene.part({ pivot: [DOWN[0] + 0.1, DOWN[1] + 0.3, DOWN[2]], axis: [0, 0, 1], swing: 0.35, beats: 4, near: { reach: 0.34, move: [0.02, 0.1, 0] } });
  scene.add(feather([DOWN[0] - 0.2, DOWN[1] - 0.12, DOWN[2]], [DOWN[0] + 0.22, DOWN[1] + 0.12, DOWN[2]], 0.075, [0, 0.2, 1]), (x) => ({ mat: x > DOWN[0] + 0.08 ? hot : x > DOWN[0] - 0.06 ? orange : red, tone: 1.15 }), { part: falling, shadow: false });
  const glitter = scene.burst({ at: DOWN, count: 40, mat: [gold, hot], r: 0.02, speed: 0.4, gravity: 0.6, seconds: 2, wide: 0.16, ball: true, light: [1, 1, 0, 0] });

  // ── the hermit, who fries his breakfast on hot rock ──
  const FLOOR = 0.52;
  const HUT: Vec3 = [HOME[0] + 0.12, FLOOR, HOME[2] - 0.2];
  scene.put(new Thing()
    .add(without(uneven(shape((x, y, z) => Math.max(flat(x, z) - 0.27 + 0.05 * y, y - 0.42, -y) * 0.9, [0, 0.2, 0], 0.36), 0.03, 6, 2), box(0, 0.14, 0.27, 0.085, 0.15, 0.12, 0.03)), (x, y, z) => ({ mat: steel, tone: fract(y / 0.1) < 0.16 ? 0.62 : 0.8 + 0.3 * shadeOf(Math.floor(y / 0.1), Math.floor((Math.atan2(z, x) / Math.PI) * 6)) }))
    .add(uneven(cone(0, 0.55, 0, 0.38, 0.03, 0.17), 0.03, 9, 8), (x, y, z) => ({ mat: gold, tone: 0.72 + 0.16 * Math.sin(Math.atan2(z, x) * 16) + 0.3 * (y - 0.4) }))
    .add(box(0, 0.14, 0.19, 0.08, 0.14, 0.02), kit.mat("hut", { surface: "bloom", gain: 1.1, glow: 0.95 }), { shadow: false })
    .lamp([0, 0.2, 0.42], { reach: 0.7, power: 0.9, group: 0 }), HUT, { yaw: 0.2 });
  const HERMIT: Vec3 = [HOME[0] - 0.32, FLOOR, HOME[2] + 0.18];
  scene.put(new Thing()
    .with(person(kit, { coat: pink, legs: pink, skin, hat: "none" }), [0, 0, 0])
    .add(cone(0, 0.1, 0, 0.1, 0.07, 0.1), pink)
    .add(melted(0.02, ellipsoid(0, 0.325, 0.05, 0.05, 0.09, 0.035), ellipsoid(0, 0.41, -0.02, 0.06, 0.03, 0.055)), { mat: white, tone: 1.1 })
    .add(capsule([0.06, 0.28, 0], [0.12, 0.2, 0.14], 0.021), pink)
    .add(pole([0.12, 0.2, 0.14], [0.14, 0.17, 0.32], 0.011), black), HERMIT, { yaw: 0.35, looks: 0.5 });
  const PAN: Vec3 = [HERMIT[0] + 0.14 * Math.cos(0.35) + 0.4 * Math.sin(0.35), FLOOR + 0.15, HERMIT[2] - 0.14 * Math.sin(0.35) + 0.4 * Math.cos(0.35)];
  scene.add(without(cylinder(PAN[0], PAN[1], PAN[2], 0.095, 0.022, 0.008), cylinder(PAN[0], PAN[1] + 0.02, PAN[2], 0.078, 0.022)), { mat: black, tone: 1.6 });
  scene.put(kit.boulder(0.1, 4), [PAN[0], FLOOR - 0.02, PAN[2]]);
  scene.add(ellipsoid(PAN[0], FLOOR + 0.09, PAN[2], 0.085, 0.025, 0.085), { mat: lava, tone: 1 });
  const breakfast = scene.part({ pivot: [PAN[0], PAN[1] + 0.02, PAN[2]], axis: [1, 0, 0], near: { reach: 0.24, move: [0, 0.06, 0] } });
  scene.add(uneven(ellipsoid(PAN[0], PAN[1] + 0.012, PAN[2], 0.068, 0.012, 0.068), 0.012, 12, 1), { mat: white, tone: 1.15 }, { part: breakfast });
  scene.add(ellipsoid(PAN[0] + 0.01, PAN[1] + 0.026, PAN[2], 0.028, 0.02, 0.028), { mat: gold, tone: 1.15 }, { part: breakfast });

  // ── a salamander in the lava ──
  const DIVE: Vec3 = [0.42, -0.08, 1.28];
  const diver = scene.part({ pivot: DIVE, axis: [0, 1, 0], shown: [0, 0.32, 0], near: { reach: 0.4, move: [0, 0.15, 0], at: [DIVE[0], 0.1, DIVE[2]], stays: 1 } });
  const smooth = (x: number, y: number, z: number) => (noise(x * 14, y * 14, z * 14) > 0.18 ? { mat: gold, tone: 1.1 } : { mat: teal, tone: 1.15 });
  scene.put(new Thing()
    .add(melted(0.035, capsule([0, -0.02, -0.24], [0, 0.05, 0.02], 0.062), capsule([0, 0.05, 0.02], [0, 0.13, 0.16], 0.062), ellipsoid(0, 0.165, 0.24, 0.082, 0.05, 0.095), capsule([0, -0.02, -0.24], [0.12, -0.04, -0.4], 0.032)), smooth)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.052, 0.21, 0.25, 0.03))), { mat: white, tone: 1.2 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.058, 0.215, 0.274, 0.016))), black), DIVE, { yaw: 0.1, size: 1.2, part: diver });
  const spit = scene.burst({ at: [DIVE[0] - 0.05, DIVE[1] + 0.52, DIVE[2] + 0.4], count: 90, mat: [lava, hot, orange], r: 0.045, speed: 1.6, gravity: -0.5, seconds: 1.8, spread: 0.32, wide: 0.03, way: [-0.35, 0.75, 0.6], light: [1, 1, 0, 0] });

  // ── a tree of embers, and two bowls of fire ──
  const TREE: Vec3 = [-1.72, 0.5, -0.92];
  scene.add(melted(0.03, pole([TREE[0], TREE[1] - 0.2, TREE[2]], [TREE[0] + 0.06, TREE[1] + 0.42, TREE[2]], 0.085, 0.055), ...[[-0.42, 0.95, 0.1], [0.36, 1.02, 0.12], [0.02, 1.2, -0.12], [-0.12, 0.82, 0.36], [0.5, 0.66, -0.05]].map(([x, y, z]) => pole([TREE[0] + 0.05, TREE[1] + 0.36, TREE[2]], [TREE[0] + x, TREE[1] + y, TREE[2] + z], 0.045, 0.014))), (x, y, z) => ({ mat: black, tone: 1.5 + 0.6 * noise(x * 12, y * 6, z * 12) }));
  for (const [x, y, z] of [[-0.42, 0.95, 0.1], [0.36, 1.02, 0.12], [0.02, 1.2, -0.12], [-0.12, 0.82, 0.36], [0.5, 0.66, -0.05]])
    for (let i = 0; i < 56; i += 1) {
      const way = unit([kit.between(-1, 1), kit.between(-0.6, 1), kit.between(-1, 1)]);
      const r = kit.between(0.08, 0.27);
      scene.disc({ at: [TREE[0] + x + way[0] * r, TREE[1] + y + way[1] * r * 0.8, TREE[2] + z + way[2] * r], faces: unit([way[0], way[1] + 0.5, way[2] + 0.4]), r: kit.between(0.03, 0.048), mat: [red, orange, lava, gold][i % 4], moves: DISC.sway, start: 0.4, tone: 1.05 });
    }
  for (const [x, z] of [[-0.98, 1.95], [1.62, 1.32]]) {
    const y = ground(x, z) - 0.02;
    scene.add(melted(0.02, cone(x, y + 0.13, z, 0.1, 0.05, 0.14), cone(x, y + 0.33, z, 0.07, 0.17, 0.07)), { mat: steel, tone: 0.95 });
    scene.put(kit.flames(0.34, 0.11, { count: 46, sparks: 8 }), [x, y + 0.38, z]);
    scene.lamp([x, y + 0.6, z], { reach: 1.1, power: 1.3, group: 1, halo: 0.45 });
  }
  for (const [x, z, r] of [[2.28, 0.72, 0.14], [-2.28, 0.05, 0.17], [2.1, -1.2, 0.18], [-0.75, -1.95, 0.2], [-2.0, 1.32, 0.12], [0.55, 2.12, 0.13]]) scene.put(kit.boulder(r, 3 + x * 7), [x, ground(x, z), z]);

  // ── what a person can touch ──
  const sink = 6.4;
  const [below, back]: [Vec3, Vec3] = [[0, -2.05, 0], [0.62, -0.75, -0.72]];
  const folded: Vec3 = [0, -2.38, 0];
  scene.spot("Flip the hermit's fried egg", [PAN[0], PAN[1] + 0.05, PAN[2]], 0.18, act.hop(breakfast, 1.2, 0.6, { turn: 0 }), act.spin(breakfast, 1.2, 2));
  scene.spot("Catch the falling feather", DOWN, 0.27, act.go(falling, 5, { move: [0.3, -1.0, 0.5], turn: 1.2 }), act.burst(glitter), act.burst(glitter, 1.6));
  scene.spot("Hatch the golden egg", [EGG[0], EGG[1] + 0.2, EGG[2]], 0.27, act.hop(baby, 0.5, 0.02), act.go(lid, 4.6, { turn: -1.9, move: [0.05, -0.02, 0], after: 0.4 }), act.go(baby, 4, { move: [0, 0.22, 0], turn: 0.5, after: 0.8 }), act.burst(crackle, 0.7));
  scene.spot("Send the climber up the steps", [CLIMB[0], CLIMB[1] + 0.25, CLIMB[2]], 0.25, act.go(climber, 8, { turn: 1.72, move: [0, 0.46, 0] }));
  scene.spot("Call the salamander from the lava", [DIVE[0], 0.08, DIVE[2]], 0.28, act.go(diver, 3.8, { move: [0, 0.32, 0], turn: -0.3 }), act.burst(spit, 1.2));
  scene.spot("Light or put out fire bowls", [1.62, 0.55, 1.32], 0.28, act.lamps(1));
  scene.spot("Make the young phoenix loop", { who: young, at: YOUNG }, 0.38, act.spin({ who: young, through: [YOUNG[0], YOUNG[1] + 0.45, YOUNG[2]], along: [Math.cos(-0.9), 0, -Math.sin(-0.9)] }, 1.7, -1), ...[0.2, 0.5, 0.8, 1.1, 1.4].map((t) => act.burst(trail, t)));
  scene.spot("Let lava burst from the rock", [NEST[0] - 0.27, 0.45, NEST[2] + 0.88], 0.26, act.burst(spurt), act.burst(spurt, 0.9));
  scene.spot("Beat the great wings", [NEST[0] + 1.0, NEST[1] + 1.4, NEST[2]], 0.55, ...[0, 0.7, 1.4].flatMap((after) => [act.hop(wings[0], 0.7, 0.02, { turn: 0.75, after }), act.hop(wings[1], 0.7, 0.02, { turn: -0.75, after }), act.hop(body, 0.7, 0.13, { after: after + 0.08 })]), act.burst(embers, 0.5), act.burst(embers, 1.3));
  scene.spot("Let the phoenix burn and rise", [NEST[0], NEST[1] + 0.8, NEST[2] + 0.1], 0.6, act.burst(blaze, 0.7), act.go(wings[0], sink + 0.8, { turn: -1.04, move: [0.05, 0, 0] }), act.go(wings[1], sink + 0.8, { turn: 1.04, move: [-0.05, 0, 0] }), act.go(body, sink, { move: below, after: 0.4 }), ...wings.map((part) => act.go(part, sink, { move: folded, after: 0.4 })), act.go(tail, sink, { move: back, after: 0.4 }), act.burst(blaze, 2.2), act.burst(embers, 4.6), act.burst(blaze, 4.4));
  return scene;
}
