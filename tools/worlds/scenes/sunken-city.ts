import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crab } from "../animals";
import { burstOf, lathe } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, melted, noise, pole, shape, sphere, tipped, together, turned, uneven, unit, without, type Vec3 } from "../shapes";

const PLAZA: Vec3 = [0.02, 0.06, 0.66];
const KING: Vec3 = [-1.02, 0.02, -0.92];
const TEMPLE: Vec3 = [1.02, 0.02, -1.02];

export function sunkenCity(): Scene {
  const scene = new Scene("sunken-city", "Sunken city", { rock: "#6F97AE", grass: "#3FB58E", wall: "#FFD9B4", roof: "#FF8A4E", wood: "#8A6B72", water: "#5FE0E6", light: "#FFE07A", pine: "#1C8A86", cloth: "#F2506A", bloom: "#FF86C6", metal: "#7C94C8", snow: "#EAFBF2" });
  scene.about = "Marble streets at the bottom of the sea, where a stone king keeps watch and the people have fins.";
  scene.words = "atlantis underwater ocean ruins greek temple columns statue trident king mermaid merman seahorse seahorses turtle eel fish harp treasure";
  scene.view = { yaw: 0.3, pitch: 0.3, distance: 17.6, target: [0, 0.74, 0] };
  scene.headroom = 0.22;
  scene.light = "night";
  scene.key = [-0.34, 0.8, 0.5];
  scene.lampColour = "#FFE9B0";
  scene.air.rise = [1.25, 0.62, 2.1, 1.4];
  scene.sky = skyLike("light-cathedral", { stops: ["#032A3E", "#065A6E", "#1397A0", "#7FE8D8", "#F4FFE8"], brightness: 0.92 });
  const kit = new Kit(scene, 3101);
  const [marble, gold, coral, orange, pink, skin, black, bronze, blue, glass, pearl, jelly, green, wood] = [kit.mat("white", { glow: 0.4 }), kit.mat("gold", { surface: "light", gain: 0.92, glow: 0.5 }), kit.mat("cloth", { glow: 0.45 }), kit.mat("roof", { glow: 0.45 }), kit.mat("bloom", { glow: 0.45 }), kit.mat("skin", { surface: "wall", gain: 1.02, glow: 0.62 }), kit.mat("black"), kit.mat("bronze", { surface: "pine", gain: 1.25, glow: 0.4 }), kit.mat("metal", { glow: 0.42 }), kit.mat("bubble", { surface: "water", gain: 1.35, glow: 0.7 }), kit.mat("lit"), kit.mat("jelly", { surface: "bloom", gain: 1.15, glow: 0.95, group: 0 }), kit.mat("leaf", { glow: 0.35 }), kit.mat("wood", { glow: 0.35 })];
  const sand = kit.mat("sand", { glow: 0.36 });
  const stone = kit.mat("stone", { glow: 0.34 });

  // ── the sea floor, with light dancing on it ──
  const lane = (x: number, z: number) => Math.min(...[[KING[0] + 0.1, KING[2] + 0.5], [TEMPLE[0], TEMPLE[2] + 0.8]].map(([a, b]) => {
    const [ex, ez] = [a - PLAZA[0], b - PLAZA[2]];
    const u = clamp(((x - PLAZA[0]) * ex + (z - PLAZA[2]) * ez) / (ex * ex + ez * ez), 0, 1);
    return flat(x - PLAZA[0] - ex * u, z - PLAZA[2] - ez * u);
  }));
  const web = (x: number, z: number) => (Math.min(Math.abs(noise(x * 1.9 + 3, 1, z * 1.9)), Math.abs(noise(x * 2.3, 7, z * 2.3 + 5))) < 0.06 ? 1.42 : 0.98);
  const { ground } = kit.island({
    r: 2.98, seed: 21, uneven: 0.7, deep: 1.9, top: "sand", skin: "stone", hang: false,
    hill: (x, z) => 0.16 * clamp(flat(x, z) - 2.1, 0, 0.6) * (1 + noise(x * 2, 1, z * 2)),
    paint: (x, z) => {
      if (lane(x, z) < 0.24) {
        const row = Math.floor((z + 9) / 0.17);
        return { mat: stone, tone: (fract((z + 9) / 0.17) < 0.14 || fract((x + (row % 2) * 0.12 + 9) / 0.24) < 0.1 ? 0.72 : 1.08) * web(x, z) };
      }
      return { mat: sand, tone: (0.9 + 0.1 * noise(x * 6, 1, z * 6)) * web(x, z) };
    },
  });
  scene.add(cylinder(PLAZA[0], 0.03, PLAZA[2], 0.78, 0.05, 0.015), (x, _y, z, _nx, ny) => {
    if (ny < 0.5) return { mat: stone, tone: 0.85 };
    const [d, a] = [flat(x - PLAZA[0], z - PLAZA[2]), Math.atan2(z - PLAZA[2], x - PLAZA[0])];
    if (d > 0.7) return { mat: marble, tone: 1 };
    if (d > 0.6) return { mat: fract((a / Math.PI) * 9) < 0.5 ? blue : marble, tone: 1 };
    const ray = Math.abs(fract((a / Math.PI) * 4) - 0.5) * 2;
    return d < 0.24 + 0.32 * ray ? { mat: gold, tone: 0.95 } : { mat: blue, tone: 0.9 };
  });

  // ── a stone king with a trident ──
  const mossy = (tone: number) => (x: number, y: number, z: number, _nx: number, ny: number) => (ny > 0.45 && noise(x * 7, y * 5, z * 7) > (y < 0.4 ? -0.05 : 0.42) ? { mat: green, tone: 0.95 } : { mat: marble, tone: tone * (0.98 + 0.08 * noise(x * 5, y * 5, z * 5)) });
  scene.put(new Thing()
    .add(together(box(0, 0.09, 0, 0.46, 0.09, 0.42, 0.02), box(0, 0.22, 0, 0.38, 0.06, 0.34, 0.02)), mossy(0.95))
    .add(melted(0.06, cone(0, 0.68, 0, 0.32, 0.2, 0.42), ellipsoid(0, 1.24, 0, 0.235, 0.27, 0.17), sphere(-0.24, 1.42, 0, 0.1), sphere(0.24, 1.42, 0, 0.1)), (x, y, z, nx, ny, nz) => {
      if (y > 0.98 && y < 1.06) return { mat: gold, tone: 0.95 };
      const fold = y < 1 ? 0.86 + 0.18 * Math.sin(Math.atan2(z, x) * 11 + y * 2) : 1.02;
      const sash = Math.abs(x * 0.7 + (y - 1.25) - 0.02) < 0.05 && nz > 0.2 && y > 1.04;
      return sash ? { mat: green, tone: 0.95 } : mossy(fold)(x, y, z, nx, ny);
    })
    .add(melted(0.03, sphere(0, 1.67, 0.01, 0.125), ellipsoid(0, 1.5, 0.1, 0.1, 0.17, 0.065), ellipsoid(0, 1.68, -0.05, 0.14, 0.14, 0.11), sphere(0, 1.655, 0.135, 0.028)), (x, y, z) => (z > 0.07 && y > 1.615 && y < 1.74 ? { mat: marble, tone: 1.18 } : { mat: bronze, tone: (z > 0.05 ? 1.15 : 0.95) + 0.16 * Math.sin((z > 0.05 ? x : y) * 60) }))
    .add(together(...Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + 0.17;
      return pole([Math.cos(a) * 0.125, 1.76, Math.sin(a) * 0.115 - 0.02], [Math.cos(a) * 0.165, i % 2 ? 1.86 : 1.93, Math.sin(a) * 0.15 - 0.02], 0.026, 0.01);
    }), cylinder(0, 1.755, -0.02, 0.135, 0.028)), { mat: gold, tone: 1.05 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.05, 1.69, 0.12, 0.022))), black)
    .add(melted(0.03, capsule([0.25, 1.42, 0.01], [0.38, 1.12, 0.06], 0.07), capsule([0.38, 1.12, 0.06], [0.3, 0.92, 0.26], 0.058)), mossy(1.05))
    .add(shape((x, y, z) => {
      const d = flat(x - 0.3, y - 0.72);
      return Math.max(d - 0.24 + 0.02 * Math.cos(Math.atan2(y - 0.72, x - 0.3) * 14), Math.abs(z - 0.33 + 0.5 * d * d) - 0.028) * 0.75;
    }, [0.3, 0.72, 0.32], 0.3), (x, y) => ({ mat: flat(x - 0.3, y - 0.72) < 0.07 ? gold : bronze, tone: Math.cos(Math.atan2(y - 0.72, x - 0.3) * 14) > 0 ? 1.1 : 0.82 })), KING, { yaw: 0.3 });
  const SHOULDER: Vec3 = [KING[0] - 0.25 * Math.cos(0.3), KING[1] + 1.42, KING[2] + 0.25 * Math.sin(0.3)];
  const arm = scene.part({ pivot: SHOULDER, axis: [Math.sin(0.3), 0, Math.cos(0.3)] });
  scene.put(new Thing()
    .add(melted(0.03, sphere(0, 0, 0, 0.095), capsule([0, 0, 0], [-0.24, -0.1, 0.06], 0.07), capsule([-0.24, -0.1, 0.06], [-0.33, 0.1, 0.18], 0.058), sphere(-0.33, 0.13, 0.19, 0.068)), mossy(1.05))
    .add(together(pole([-0.33, -1.16, 0.19], [-0.33, 0.62, 0.19], 0.03), box(-0.33, 0.62, 0.19, 0.17, 0.03, 0.03, 0.008), ...[-1, 0, 1].flatMap((s) => [pole([-0.33 + s * 0.15, 0.62, 0.19], [-0.33 + s * 0.15, 0.86 + (s ? 0 : 0.08), 0.19], 0.026), cone(-0.33 + s * 0.15, 0.92 + (s ? 0 : 0.08), 0.19, 0.055, 0.004, 0.06)])), { mat: gold, tone: 1.05 }), SHOULDER, { yaw: 0.3, part: arm });
  const TIP: Vec3 = [SHOULDER[0] - 0.12, SHOULDER[1] + 0.9, SHOULDER[2] + 0.2];
  const swirl = burstOf(scene, { speed: 0.42, gravity: -0.1, seconds: 3 }, Array.from({ length: 170 }, (_, i) => {
    const [a, u] = [i * 0.31, i / 170];
    const r = 0.14 + 0.5 * u;
    return { at: [TIP[0] + Math.cos(a) * r, TIP[1] - 0.5 + 0.75 * u, TIP[2] + Math.sin(a) * r] as Vec3, faces: [Math.cos(a + 1.2), 0.25, Math.sin(a + 1.2)] as Vec3, r: 0.02 + 0.016 * (i % 3), mat: [glass, marble, gold][i % 3], start: u * 0.9 };
  }));

  // ── the temple ──
  const column = (h: number, r = 0.07): Thing => new Thing()
    .add(cylinder(0, h / 2, 0, r, h / 2 - 0.03, 0.01), (x, y, z) => ({ mat: marble, tone: (Math.cos(Math.atan2(z, x) * 8) > 0.1 ? 0.78 : 1.06) - 0.1 * clamp(1 - y / (h * 0.4), 0, 1) }))
    .add(together(box(0, 0.025, 0, r * 1.5, 0.028, r * 1.5, 0.008), box(0, h - 0.018, 0, r * 1.5, 0.028, r * 1.5, 0.008), cylinder(0, h - 0.065, 0, r * 1.28, 0.022, 0.008)), { mat: marble, tone: 1.08 });
  const roofed = without(turned(gable(0, 1.19, 0, 0.66, 0.84, 0.34, 0.02), 0, 0, Math.PI / 2), uneven(sphere(0.98, 1.52, -0.3, 0.42), 0.12, 5, 4));
  scene.put(new Thing()
    .add(together(box(0, 0.045, 0, 0.98, 0.05, 0.8, 0.01), box(0, 0.13, 0, 0.9, 0.045, 0.72, 0.01)), (x, y, z, _nx, ny) => ({ mat: marble, tone: (ny > 0.5 ? 0.95 : 0.72) + (fract((x + 9) / 0.22) < 0.09 || fract((z + 9) / 0.22) < 0.09 ? -0.12 : 0) + 0.04 * noise(x * 4, y, z * 4) }))
    .add(without(box(0, 0.62, -0.14, 0.62, 0.45, 0.46), box(0, 0.62, -0.14, 0.56, 0.42, 0.4), box(0, 0.46, 0.34, 0.19, 0.3, 0.2)), (x, y, z, nx, _ny, nz) => {
      if (Math.abs(x) < 0.565 && Math.abs(z + 0.14) < 0.405) return { mat: orange, tone: 0.75 };
      if (Math.abs(x) < 0.25 && y < 0.8 && nz > 0.4) return { mat: gold, tone: 0.95 };
      const u = Math.abs(nx) > 0.6 ? z : x;
      return y > 0.86 && y < 0.96 ? { mat: fract((u + 9) / 0.16) < 0.5 ? blue : marble, tone: 0.95 } : { mat: coral, tone: 0.72 + 0.06 * noise(x * 6, y * 6, z * 6) };
    })
    .add(box(0, 1.13, 0, 0.84, 0.065, 0.66, 0.008), (x, y, z, nx) => (Math.abs(y - 1.13) < 0.04 ? { mat: fract(((Math.abs(nx) > 0.6 ? z : x) + 9.04) / 0.14) < 0.55 ? marble : blue, tone: 1 } : { mat: marble, tone: 1.08 }))
    .add(roofed, (x, y, z, _nx, ny, nz) => {
      if (nz > 0.6 && z > 0.6) {
        const edge = 0.84 * (1 - (y - 1.19) / 0.34) - Math.abs(x);
        if (edge < 0.1 || y < 1.225) return { mat: marble, tone: 1.1 };
        const [d, a] = [flat(x, (y - 1.235) * 1.0), Math.atan2(y - 1.235, x)];
        return d < 0.19 && (d < 0.06 || Math.cos(a * 9) > -0.2) ? { mat: gold, tone: 1.05 } : { mat: blue, tone: 0.85 };
      }
      if (ny < 0.2) return { mat: stone, tone: 0.7 };
      return { mat: bronze, tone: fract((z + 9) / 0.12) < 0.2 ? 0.75 : 0.98 + 0.12 * noise(x * 6, 1, z * 6) };
    })
    .add(together(sphere(0, 1.58, 0.63, 0.05), sphere(-0.84, 1.24, 0.63, 0.045)), gold), TEMPLE);
  for (const x of [-0.72, -0.43, 0.43, 0.72]) scene.put(column(0.91), [TEMPLE[0] + x, 0.19, TEMPLE[2] + 0.55]);
  for (const z of [0.2, -0.16, -0.52]) for (const s of [-1, 1]) scene.put(column(0.91), [TEMPLE[0] + s * 0.72, 0.19, TEMPLE[2] + z]);
  const doors = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [TEMPLE[0] + s * 0.18, 0.4, TEMPLE[2] + 0.35], near: { reach: 0.6, at: [TEMPLE[0], 0.48, TEMPLE[2] + 0.4], turn: s * 0.5, stays: 1 } });
    scene.add(box(TEMPLE[0] + s * 0.092, 0.48, TEMPLE[2] + 0.35, 0.088, 0.29, 0.022, 0.006), (x, y) => {
      const [u, v] = [Math.abs(Math.abs(x - TEMPLE[0]) - 0.092), Math.abs(fract((y + 9.02) / 0.19) - 0.5) * 0.19];
      return u > 0.066 || v > 0.075 ? { mat: gold, tone: 0.95 } : { mat: bronze, tone: 0.9 };
    }, { part });
    return part;
  });
  const hoard: Vec3 = [TEMPLE[0], 0.19, TEMPLE[2] - 0.02];
  scene.add(melted(0.05, ellipsoid(hoard[0], hoard[1] + 0.02, hoard[2], 0.36, 0.2, 0.24), ellipsoid(hoard[0] + 0.1, hoard[1] + 0.1, hoard[2] - 0.12, 0.2, 0.26, 0.16)), (x, y, z) => ({ mat: kit.mat("hoard", { surface: "light", gain: 0.95, glow: 1 }), tone: noise(x * 17, y * 17, z * 17) > 0 ? 1 : 0.68 }));
  scene.add(together(sphere(hoard[0] - 0.1, hoard[1] + 0.26, hoard[2] + 0.12, 0.05), sphere(hoard[0] + 0.13, hoard[1] + 0.2, hoard[2] + 0.17, 0.04)), { mat: kit.mat("ruby", { surface: "cloth", gain: 1.2, glow: 1 }), tone: 1.1 });
  scene.lamp([TEMPLE[0], 0.55, TEMPLE[2] + 0.1], { reach: 0.6, power: 1, group: 0, halo: 0 });
  const riches = scene.burst({ at: [TEMPLE[0], 0.42, TEMPLE[2] + 0.42], count: 60, mat: [gold, marble], r: 0.024, speed: 0.7, gravity: 0.5, seconds: 2.6, spread: 0.8, wide: 0.1, way: [0.05, 0.5, 0.8] });

  // ── the lights: a pearl on the square and jellyfish on cords ──
  scene.add(together(cylinder(PLAZA[0], 0.11, PLAZA[2], 0.17, 0.04, 0.01), cylinder(PLAZA[0], 0.2, PLAZA[2], 0.09, 0.08, 0.01), cylinder(PLAZA[0], 0.29, PLAZA[2], 0.14, 0.025, 0.01)), { mat: marble, tone: 1.05 });
  scene.add(sphere(PLAZA[0], 0.43, PLAZA[2], 0.125), { mat: pearl, tone: 1.1 }, { shadow: false });
  scene.lamp([PLAZA[0], 0.43, PLAZA[2]], { reach: 1.5, power: 1.5, group: 0, halo: 0.6 });
  const bob = scene.part({ pivot: [0, 0, 0], move: [0, 0.045, 0], beats: 4 });
  const jellies: Vec3[] = [[-2.2, 1.25, -1.3], [2.46, 1.05, -0.82], [-0.18, 0.95, -0.62], [-2.0, 0.66, 1.72]];
  for (const [x, y, z] of jellies) {
    scene.put(new Thing()
      .add(shape((px, py, pz) => Math.max(ellipsoid(0, 0, 0, 0.15, 0.14, 0.15).dist(px, py, pz), -0.02 - py + 0.018 * Math.cos(Math.atan2(pz, px) * 8)), [0, 0.05, 0], 0.17), (px, py, pz) => ({ mat: jelly, tone: 0.86 + 0.9 * clamp(py, 0, 0.2) + (Math.cos(Math.atan2(pz, px) * 8) > 0.55 ? 0.2 : 0) }), { shadow: false })
      .add(together(...[0, 1, 2, 3, 4].map((k) => {
        const a = (k / 5) * Math.PI * 2 + x;
        return pole([Math.cos(a) * 0.075, -0.03, Math.sin(a) * 0.075], [Math.cos(a) * 0.1, -0.24 - 0.05 * (k % 2), Math.sin(a) * 0.1], 0.016, 0.009);
      })), { mat: jelly, tone: 0.9 }, { shadow: false })
      .lamp([0, 0, 0], { reach: 1.1, power: 1.2, group: 0, halo: 0.5 }), [x, y, z], { part: bob });
    scene.add(pole([x, 0, z], [x, y - 0.28, z], 0.012), { mat: wood, tone: 1.2 }, { shadow: false });
    scene.put(kit.boulder(0.09, 3 + x, { mat: "stone" }), [x, ground(x, z), z]);
  }

  // ── people with fins ──
  /** Someone with a tail, about 0.6 long, floating upright. `arms` run from the shoulders. */
  const swimmer = (tail: number, hair: number, arms: [Vec3, Vec3][], top = tail): Thing => new Thing()
    .add(melted(0.03, ellipsoid(0, 0.2, 0, 0.062, 0.07, 0.044), ellipsoid(0, 0.1, 0, 0.05, 0.07, 0.042)), (_x, y, z) => (y > 0.17 && y < 0.235 && z > 0 ? { mat: top, tone: 1.1 } : { mat: skin, tone: 1 }))
    .add(together(sphere(0, 0.325, 0.006, 0.062), ...arms.flatMap(([elbow, hand]) => [capsule([Math.sign(elbow[0]) * 0.058, 0.23, 0], elbow, 0.02), capsule(elbow, hand, 0.018)])), skin)
    .add(melted(0.03, ellipsoid(0, 0.345, -0.018, 0.072, 0.062, 0.064), capsule([0.01, 0.31, -0.055], [0.05, 0.13, -0.1], 0.046)), (_x, y) => ({ mat: hair, tone: 1 + 0.25 * Math.sin(y * 70) }))
    .add(melted(0.03, capsule([0, 0.06, 0], [0, -0.08, 0.05], 0.062), capsule([0, -0.08, 0.05], [0, -0.2, -0.02], 0.046), capsule([0, -0.2, -0.02], [0.01, -0.29, -0.11], 0.026)), (x, y, z) => ({ mat: tail, tone: fract((y + 9) / 0.045) < 0.35 && fract((Math.atan2(z, x) / Math.PI) * 4) > 0.3 ? 0.78 : 1.12 }))
    .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.07, -0.34, -0.15, 0.1, 0.045, 0.018), [0.01, -0.3, -0.12], [0, 0, 1], -s * 0.5))), { mat: tail, tone: 1.25 })
    .add(together(sphere(-0.022, 0.332, 0.06, 0.011), sphere(0.022, 0.332, 0.06, 0.011)), black, { shadow: false });

  const HARP: Vec3 = [2.02, 0.44, 0.3];
  scene.put(column(0.3, 0.13), [HARP[0], ground(HARP[0], HARP[2]) - 0.02, HARP[2]]);
  const player = scene.part({ pivot: HARP, axis: [0, 0, 1], swing: 0.05, beats: 5 });
  scene.put(new Thing()
    .with(swimmer(green, coral, [[[-0.1, 0.17, 0.05], [-0.08, 0.2, 0.15]], [[0.09, 0.16, 0.06], [0.04, 0.15, 0.17]]], gold), [0, 0.12, 0])
    .add(melted(0.012, capsule([-0.1, 0.14, 0.16], [-0.09, 0.52, 0.16], 0.022), capsule([-0.09, 0.52, 0.16], [0.02, 0.47, 0.16], 0.02), capsule([0.02, 0.47, 0.16], [0.12, 0.5, 0.16], 0.02), capsule([-0.1, 0.14, 0.16], [0.12, 0.5, 0.16], 0.024)), { mat: gold, tone: 1.1 })
    .add(together(...[0, 1, 2].map((k) => pole([-0.055 + k * 0.05, 0.22 + k * 0.08, 0.16], [-0.055 + k * 0.05, 0.49, 0.16], 0.008))), { mat: marble, tone: 1.2 }, { shadow: false }), HARP, { yaw: -0.35, part: player, looks: 0.6 });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = [0, 1, 2].map((k) => burstOf(scene, { speed: 0.02, gravity: -0.26, seconds: 3.4 }, NOTE.flatMap((row, j) => [...row].flatMap((v, i) => (v === "1" ? [{ at: [HARP[0] - 0.24 + k * 0.24 + i * 0.044, HARP[1] + 0.72 + (k % 2) * 0.12 - j * 0.044, HARP[2] + 0.34 - k * 0.05] as Vec3, faces: [0.5 - k * 0.4, 0.2, 0.3] as Vec3, r: 0.03, mat: [gold, pink, marble][k], start: 0 }] : [])))));

  const HORN: Vec3 = [-2.18, 0.5, -0.38];
  scene.put(kit.boulder(0.3, 7, { mat: "stone", moss: "leaf" }), [HORN[0] - 0.02, 0, HORN[2] - 0.02]);
  const blower = scene.part({ pivot: HORN, axis: [0, 0, 1] });
  scene.put(new Thing()
    .with(swimmer(orange, bronze, [[[-0.1, 0.21, 0.07], [-0.03, 0.3, 0.15]], [[0.1, 0.22, 0.07], [0.04, 0.33, 0.2]]], skin), [0, 0.1, 0], 0, 1.12)
    .add(shape((x, y, z) => {
      const u = clamp((z - 0.11) / 0.3, 0, 1);
      const r = 0.018 + 0.1 * u ** 1.6;
      const d = flat(x, y - 0.46 - 0.12 * u);
      return Math.max(Math.max(d - r - 0.008 * Math.sin(u * 40), 0.02 + r * 0.72 - d - (1 - u) * 0.1), 0.11 - z, z - 0.41) * 0.7;
    }, [0, 0.52, 0.27], 0.22), (_x, _y, z) => ({ mat: fract(z / 0.06) < 0.4 ? pink : marble, tone: 1.1 })), HORN, { yaw: 0.72, part: blower, looks: 0.8 });
  const hum = burstOf(scene, { speed: 1.05, gravity: -0.1, seconds: 2.6 }, Array.from({ length: 3 }, (_, n) => Array.from({ length: 26 }, (_v, i) => {
    const a = (i / 26) * Math.PI * 2;
    const way = unit([Math.sin(0.72), 0.32, Math.cos(0.72)]);
    const [side, up]: [Vec3, Vec3] = [[Math.cos(0.72), 0, -Math.sin(0.72)], [0, 1, 0]];
    const out = [0, 1, 2].map((k) => side[k] * Math.cos(a) + up[k] * Math.sin(a));
    return { at: [0, 1, 2].map((k) => HORN[k] + [0.3, 0.62, 0.34][k] + out[k] * 0.1) as Vec3, faces: [0, 1, 2].map((k) => way[k] * 1.1 + out[k] * 0.42) as Vec3, r: 0.03, mat: i % 2 ? glass : marble, start: n * 0.32 };
  })).flat());

  // ── two sea horses and a shell to ride in ──
  const horse = (coat: number, mane: number): Thing => new Thing()
    .add(melted(0.03, ellipsoid(0, 0.3, 0.01, 0.058, 0.11, 0.075), capsule([0, 0.38, -0.01], [0, 0.5, 0.01], 0.044), ellipsoid(0, 0.55, 0.045, 0.045, 0.05, 0.062), capsule([0, 0.535, 0.09], [0, 0.505, 0.18], 0.022), capsule([0, 0.22, -0.01], [0, 0.1, -0.06], 0.038), capsule([0, 0.1, -0.06], [0, 0, -0.02], 0.028), capsule([0, 0, -0.02], [0, 0, 0.06], 0.021), capsule([0, 0, 0.06], [0, 0.06, 0.07], 0.017)), (_x, y, z) => ({ mat: coat, tone: fract((y + 0.25 * z + 9) / 0.055) < 0.3 ? 0.78 : 1.1 }))
    .add(together(...[0, 1, 2, 3, 4].map((k) => cone(0, 0.62 - k * 0.075, -0.01 - k * 0.012 - (k > 2 ? 0.045 : 0.03), 0.026, 0.004, 0.035)), ellipsoid(0, 0.28, -0.1, 0.012, 0.075, 0.05)), { mat: mane, tone: 1.1 })
    .add(together(sphere(-0.04, 0.565, 0.07, 0.014), sphere(0.04, 0.565, 0.07, 0.014)), black, { shadow: false });
  const RIDE: Vec3 = [1.62, 0.36, 1.52];
  const ride = scene.part({ pivot: [0, 0, 0], move: [0, 0.035, 0], beats: 5 });
  scene.put(new Thing()
    .add(without(ellipsoid(0, 0.1, 0, 0.2, 0.18, 0.24), ellipsoid(0, 0.15, 0.01, 0.165, 0.18, 0.2), box(0, 0.32, 0.12, 0.4, 0.2, 0.22)), (x, y, z) => ({ mat: Math.cos(Math.atan2(x, 0.35 - z) * 13) > 0 ? pink : marble, tone: 0.95 + 0.4 * (y - 0.05) }))
    .add(together(...[-1, 1].map((s) => pole([s * 0.1, 0.12, 0.2], [s * 0.1, 0.3, 0.55], 0.012))), gold, { shadow: false })
    .with(swimmer(blue, gold, [[[-0.1, 0.2, 0.08], [-0.08, 0.24, 0.18]], [[0.12, 0.32, 0.02], [0.17, 0.44, 0.04]]], coral), [0, 0.2, 0.0], 0, 0.95)
    .with(horse(coral, gold), [-0.15, 0.02, 0.5])
    .with(horse(gold, coral), [0.15, 0.12, 0.84]), RIDE, { yaw: Math.atan2(-RIDE[2], RIDE[0]), size: 1.05, part: ride });

  // ── a turtle, and a shoal that never stops ──
  const TURTLE: Vec3 = [1.86, 2.3, 0.1];
  const glide = scene.part({ pivot: [TURTLE[0], TURTLE[1] + 0.42, TURTLE[2]], axis: unit([0.45, 0, -0.9]), swing: 0.09, beats: 3 });
  scene.put(new Thing()
    .add(ellipsoid(0, 0.05, 0, 0.19, 0.095, 0.23), (x, _y, z, _nx, ny) => (ny < -0.1 ? { mat: gold, tone: 0.9 } : { mat: Math.abs(fract((x + 9) / 0.12) - 0.5) < 0.09 || Math.abs(fract((z + 9 + 0.06 * Math.floor((x + 9) / 0.12)) / 0.14) - 0.5) < 0.09 ? wood : bronze, tone: 1.1 }))
    .add(melted(0.02, capsule([0, 0.05, 0.2], [0, 0.09, 0.3], 0.045), ellipsoid(0, 0.105, 0.33, 0.055, 0.05, 0.062)), { mat: green, tone: 1.15 })
    .add(together(...[-1, 1].flatMap((s) => [tipped(ellipsoid(s * 0.27, 0.05, 0.13, 0.15, 0.018, 0.055), [s * 0.16, 0.05, 0.13], [0, 1, 0], s * 0.55), ellipsoid(s * 0.15, 0.03, -0.22, 0.05, 0.015, 0.07)])), { mat: green, tone: 1.05 })
    .add(together(sphere(-0.045, 0.125, 0.36, 0.013), sphere(0.045, 0.125, 0.36, 0.013)), black, { shadow: false }), TURTLE, { yaw: Math.atan2(0.9, 0.45), size: 1.1, part: glide });
  // The shoal goes round the stone king, and round the pointer when somebody points.
  const swarm = scene.follower({ home: [KING[0], 1.15, KING[2]], from: [-1.9, 0.85, 0.75], to: [1.9, 2.1, 0.78], speed: 1.5 });
  const shoal = scene.part({ pivot: KING, turns: 1, with: { who: swarm } });
  const fish = (mat: number) => new Thing().add(together(ellipsoid(0, 0, 0.02, 0.028, 0.055, 0.1), shape((x, y, z) => Math.max(Math.abs(x) - 0.014, Math.abs(y) - 0.02 + 0.55 * (z + 0.07), z + 0.06, -0.17 - z) * 0.8, [0, 0, -0.12], 0.1)), (_x, y, z) => ({ mat: z > 0.075 ? marble : mat, tone: y < -0.02 ? 1.3 : 1.05 }));
  for (let i = 0; i < 17; i += 1) {
    const a = i * 0.19 + (i % 3) * 0.06 + 0.5;
    const r = 0.98 + 0.12 * ((i * 7) % 4);
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    scene.put(fish([gold, coral, pink][i % 3]), [KING[0] + x, 0.92 + 0.13 * ((i * 3) % 5), KING[2] + z], { yaw: Math.atan2(z, -x), part: shoal });
  }

  // ── columns in a row, the first of them ready to fall ──
  const ROW: [Vec3, Vec3] = [[-2.02, 0, 0.98], [0.79, 0, 0.61]];
  const topple = Array.from({ length: 5 }, (_, k) => {
    const at: Vec3 = [ROW[0][0] + ROW[1][0] * k * 0.34, 0, ROW[0][2] + ROW[1][2] * k * 0.34];
    at[1] = ground(at[0], at[2]) - 0.01;
    const foot: Vec3 = [at[0] + ROW[1][0] * 0.09, at[1], at[2] + ROW[1][2] * 0.09];
    const part = scene.part({ pivot: foot, axis: [ROW[1][2], 0, -ROW[1][0]] });
    scene.put(column(0.62, 0.062), at, { part });
    return part;
  });
  const LAST: Vec3 = [ROW[0][0] + ROW[1][0] * 1.7, 0.06, ROW[0][2] + ROW[1][2] * 1.7];
  const dust = scene.burst({ at: LAST, count: 70, mat: [sand, marble], r: 0.036, speed: 0.6, gravity: 0.3, seconds: 2.4, spread: 1.5, wide: 0.26, way: [0, 1, 0] });

  // ── an eel in a jar, and a crab in a helmet ──
  const JAR: Vec3 = [-0.62, ground(-0.62, 1.72), 1.72];
  const eel = scene.part({ pivot: JAR, shown: [0, 0.52, 0], near: { reach: 0.36, at: [JAR[0], JAR[1] + 0.38, JAR[2]], move: [0, 0.24, 0], stays: 1 } });
  scene.add(without(lathe(JAR, [[0, 0.06], [0.06, 0.08], [0.24, 0.155], [0.36, 0.155], [0.47, 0.085], [0.6, 0.075], [0.65, 0.105]]), cylinder(JAR[0], JAR[1] + 0.42, JAR[2], 0.06, 0.32)), (x, y, z) => {
    const h = y - JAR[1];
    if (flat(x - JAR[0], z - JAR[2]) < 0.064) return { mat: black, tone: 1 };
    if (h > 0.2 && h < 0.4) return { mat: Math.abs(h - 0.3 - 0.04 * Math.sin(Math.atan2(z - JAR[2], x - JAR[0]) * 6)) < 0.03 ? marble : blue, tone: 1 };
    return { mat: orange, tone: h > 0.6 ? 1.15 : 1 };
  });
  scene.add(together(...[-1, 1].map((s) => melted(0.01, capsule([JAR[0] + s * 0.07, JAR[1] + 0.58, JAR[2]], [JAR[0] + s * 0.16, JAR[1] + 0.54, JAR[2]], 0.017), capsule([JAR[0] + s * 0.16, JAR[1] + 0.54, JAR[2]], [JAR[0] + s * 0.14, JAR[1] + 0.4, JAR[2]], 0.017)))), { mat: orange, tone: 0.9 });
  scene.put(new Thing()
    .add(melted(0.02, capsule([0, 0.06, 0], [0, 0.42, 0], 0.042), ellipsoid(0, 0.45, 0.015, 0.048, 0.055, 0.052)), (_x, y) => (fract((y + 9) / 0.09) < 0.4 ? { mat: green, tone: 1.1 } : { mat: gold, tone: 1.1 }))
    .add(together(sphere(-0.032, 0.48, 0.045, 0.02), sphere(0.032, 0.48, 0.045, 0.02)), { mat: marble, tone: 1.2 })
    .add(together(sphere(-0.034, 0.482, 0.062, 0.011), sphere(0.034, 0.482, 0.062, 0.011)), black), [JAR[0], JAR[1] - 0.02, JAR[2]], { yaw: 0.3, part: eel, looks: 0.9 });
  const breath = scene.burst({ at: [JAR[0], JAR[1] + 0.68, JAR[2]], count: 30, mat: [glass, marble], r: 0.026, speed: 0.4, gravity: -0.3, seconds: 2.4, spread: 0.6, wide: 0.07, way: [0, 1, 0] });

  const CRAB: Vec3 = [0.3, ground(0.3, 2.08), 2.08];
  const scuttle = scene.part({ pivot: [CRAB[0] - 0.02, 0, CRAB[2] - 0.62], near: { reach: 0.32, at: [CRAB[0], CRAB[1] + 0.12, CRAB[2]], turn: -0.4, stays: 0.5 } });
  scene.put(new Thing()
    .with(crab(kit, coral), [0, 0, 0.02], 0, 1.05)
    .add(without(melted(0.02, ellipsoid(0, 0.17, 0, 0.105, 0.12, 0.115), box(0, 0.13, 0.02, 0.1, 0.06, 0.09, 0.02)), box(0, 0.12, 0.12, 0.06, 0.055, 0.08)), { mat: gold, tone: 1.05 })
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.022, Math.abs(flat(y - 0.16, z) - 0.15) - 0.036, -(y - 0.12) - 0.5 * Math.max(0, -z)) * 0.8, [0, 0.26, 0], 0.22), (_x, y, z) => ({ mat: coral, tone: fract((Math.atan2(y - 0.16, z) / Math.PI) * 9) < 0.4 ? 0.85 : 1.25 })), CRAB, { yaw: -0.75, part: scuttle });

  // ── what grows and lies about ──
  const horn = (at: Vec3, mat: number, h: number) => scene.add(together(...Array.from({ length: 7 }, (_, i) => {
    const a = i * 0.9 + at[0] * 3;
    const lean = i ? 0.32 : 0;
    const [bx, bz] = [Math.cos(a) * lean * h, Math.sin(a) * lean * h];
    return pole([at[0] + bx * 0.3, at[1] - 0.03, at[2] + bz * 0.3], [at[0] + bx * 1.6, at[1] + h * (i ? 0.62 + 0.09 * (i % 3) : 1), at[2] + bz * 1.6], 0.036, 0.024);
  })), (_x, y) => ({ mat, tone: 0.75 + 0.45 * clamp((y - at[1]) / h, 0, 1) }));
  const spots: [number, number, number, number][] = [[-2.45, 0.42, pink, 0.36], [2.5, -0.78, coral, 0.4], [-1.74, -1.55, orange, 0.44], [0.12, -1.72, pink, 0.46], [2.24, 1.3, pink, 0.28], [-1.35, 2.1, coral, 0.24], [2.2, -1.42, orange, 0.34]];
  for (const [x, z, mat, h] of spots) horn([x, ground(x, z), z], mat, h);
  for (const [x, z, h] of [[-2.35, -0.95, 0.9], [-0.35, -1.95, 1.1], [2.1, -1.85, 1], [2.72, 0.02, 0.55], [-2.55, 0.95, 0.5], [1.3, 2.15, 0.42], [-0.3, -0.62, 0.3]]) scene.put(kit.weed(h, { blades: 6, mat: "leaf" }), [x, ground(x, z) - 0.02, z]);
  scene.add(tipped(cylinder(2.02, 0.09, 1.72, 0.1, 0.16, 0.01), [2.02, 0.09, 1.72], unit([1, 0, 0.6]), 1.5), (x, y, z) => ({ mat: marble, tone: fract((x * 3 + y * 6 + z * 2 + 9) / 0.3) < 0.4 ? 0.78 : 1.02 }));
  for (let i = 0; i < 9; i += 1) {
    const a = i * 0.72 + 0.4;
    const [x, z] = [Math.cos(a) * 2.55, Math.sin(a) * 2.45];
    scene.put(kit.boulder(kit.between(0.07, 0.15), i + 2, { mat: "stone", moss: i % 2 ? "leaf" : null }), [x, ground(x, z), z]);
  }
  for (const [x, z, mat] of [[0.95, 1.1, coral], [-1.05, 0.72, orange], [1.35, 0.32, pink]]) scene.add(shape((px, py, pz) => {
    const [d, a] = [flat(px - x, pz - z), Math.atan2(pz - z, px - x)];
    return Math.max(d - 0.05 - 0.055 * Math.cos(a * 5), Math.abs(py - ground(x, z) - 0.03) - 0.024) * 0.7;
  }, [x, ground(x, z) + 0.03, z], 0.13), { mat, tone: 1.1 });
  for (const [x, z] of [[-1.5, 1.95], [0.85, 1.75], [2.6, 0.5], [-0.42, -0.1]]) scene.put(kit.bubbles(16, 0.08), [x, ground(x, z), z]);
  for (let i = 0; i < 60; i += 1) scene.disc({ at: [kit.between(-2.6, 2.6), kit.between(0.5, 2.3), kit.between(-1.8, 2)], faces: [0, 0.3, 1], r: 0.0105, mat: glass, moves: DISC.glint, start: kit.rnd(), light: [1, 0.6, 0.2, 0] });

  // ── what a person can touch ──
  scene.spot("Call the eel from the jar", [JAR[0], JAR[1] + 0.38, JAR[2]], 0.26, act.go(eel, 3.6, { move: [0, 0.52, 0], turn: 0.5 }), act.burst(breath, 0.4));
  scene.spot("Chase the crab in the helmet", [CRAB[0], CRAB[1] + 0.17, CRAB[2]], 0.21, act.spin(scuttle, 3.4, -1), act.hop(scuttle, 0.4, 0.08), act.hop(scuttle, 0.4, 0.06, { after: 1.4 }));
  scene.spot("Play the harp of the sea", [HARP[0], HARP[1] + 0.33, HARP[2]], 0.28, act.swing(player, 2.6, { turn: 0.16 }), ...notes.map((b, k) => act.burst(b, k * 0.5)));
  scene.spot("Blow the great shell", [HORN[0] + 0.12, HORN[1] + 0.42, HORN[2] + 0.1], 0.3, act.go(blower, 2.4, { turn: 0.16, move: [0, 0.05, 0] }), act.burst(hum, 0.35), act.burst(hum, 1.3), act.spin(shoal, 4, 1, { after: 0.8 }));
  scene.spot("Race the seahorses round the city", [RIDE[0] - 0.28, RIDE[1] + 0.32, RIDE[2] + 0.24], 0.46, act.spin(ride, 7.5, -1, { move: [0, 0.75, 0] }));
  scene.spot("Send the turtle round", [TURTLE[0], TURTLE[1] + 0.06, TURTLE[2]], 0.32, act.spin(glide, 3.2, -1));
  scene.spot("Switch the lights of the city", [PLAZA[0], 0.42, PLAZA[2]], 0.3, act.lamps(0));
  scene.spot("Topple or raise the columns", [ROW[0][0] + ROW[1][0] * 0.68, 0.36, ROW[0][2] + ROW[1][2] * 0.68], 0.46, ...topple.map((part, k) => act.flip(part, 0.8, { turn: k === 4 ? 1.5 : 1.02, after: k * 0.2 })), act.burst(dust, 1.35));
  scene.spot("Open or close the temple doors", [TEMPLE[0], 0.5, TEMPLE[2] + 0.4], 0.34, act.flip(doors[0], 1.4, { turn: -1.8 }), act.flip(doors[1], 1.4, { turn: 1.8 }), act.burst(riches, 0.8));
  scene.spot("Raise the stone king's trident", [KING[0] - 0.1, KING[1] + 1.35, KING[2]], 0.62, act.go(arm, 3.8, { turn: -0.42, move: [0, 0.12, 0] }), act.burst(swirl, 0.7), act.spin(shoal, 4.5, 2, { after: 0.8 }), act.hop(bob, 0.7, 0.16, { after: 1.2 }), act.hop(bob, 0.7, 0.1, { after: 2 }));
  return scene;
}
