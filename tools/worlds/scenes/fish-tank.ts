import { catOf, watching } from "../animals";
import { lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, uneven, without, type Shape, type Vec3 } from "../shapes";

export function fishTank(): Scene {
  const scene = new Scene("fish-tank", "Fish tank", { rock: "#7D8A9C", grass: "#58B96A", wall: "#F3DDB2", roof: "#FF8A3D", wood: "#8A5A44", water: "#2C93D6", light: "#FFE08A", pine: "#1B6A6E", cloth: "#E2475C", bloom: "#FF8FB4", metal: "#A7B0C6", snow: "#F6FBFF" });
  scene.about = "Point at the glass and every fish in the tank comes to look, as they do at feeding time. So does the cat.";
  scene.words = "goldfish angelfish aquarium pet cat water underwater treasure castle diver follow";
  scene.view = { yaw: 0.36, pitch: 0.2, distance: 16, target: [0, 1.1, 0] };
  scene.light = "night";
  scene.lampColour = "#CFE9FF";
  scene.sky = skyLike("light-cold-beam");
  const kit = new Kit(scene, 415);
  const [wood, sand, orange, white, black, steel, red, gold, leaf, pine, pink, stone] = [kit.mat("wood"), kit.mat("wall", { glow: 0.12 }), kit.mat("roof", { glow: 0.3 }), kit.mat("white", { glow: 0.25 }), kit.mat("black"), kit.mat("metal", { gain: 1.1 }), kit.mat("cloth", { glow: 0.2 }), kit.mat("brass", { gain: 1, glow: 0.25 }), kit.mat("leaf", { glow: 0.15 }), kit.mat("pine", { gain: 1.2, glow: 0.12 }), kit.mat("bloom", { glow: 0.3 }), kit.mat("stone", { gain: 1.15 })];
  const deep = kit.mat("deep", { surface: "water", gain: 0.72, glow: 0.34, group: 0, grain: 0.03 });
  const tube = kit.mat("tube", { surface: "snow", gain: 1.3, glow: 1, group: 0 });

  // ── a cabinet with two doors, and the tank on it: x and z are its walls inside ──
  const [X, Z, TOP] = [1.72, 0.72, 1.86];
  scene.add(box(0, -0.3, 0, X + 0.44, 0.3, Z + 0.2, 0.04), (x, y, z, _nx, ny, nz) => {
    if (ny > 0.5) return { mat: wood, tone: 1.12 + 0.08 * Math.sin(z * 34 + 4 * noise(x, 1, z * 2)) };
    if (nz > 0.5 && y < -0.07 && y > -0.55) {
      const u = Math.abs(Math.abs(x) - 1.0) - 0.9;
      if (Math.abs(u) < 0.016 || Math.abs(Math.abs(y + 0.31) - 0.22) < 0.014) return { mat: wood, tone: 0.5 };
      if (flat(Math.abs(x) - 0.2, y + 0.3) < 0.045) return gold;
    }
    return { mat: wood, tone: 0.88 + 0.08 * Math.sin(y * 32 + 4 * noise(x * 1.2, y, z)) };
  });
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => cylinder(a * (X + 0.24), -0.65, b * Z, 0.08, 0.06, 0.01)))), { mat: wood, tone: 0.6 });
  // Its frame, the painted back and the painted far side. The other two sides are clear.
  const edge = 0.036;
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(a * X, TOP / 2, b * Z, edge, TOP / 2, edge))), ...[0.03, TOP].flatMap((y) => [-1, 1].flatMap((s) => [box(0, y, s * Z, X, edge, edge), box(s * X, y, 0, edge, edge, Z)]))), { mat: black, tone: 1.3 }, { shadow: false });
  const poster = (u: number, y: number): Paint => {
    const hills = 0.42 + 0.2 * Math.sin(u * 2.3) + 0.16 * noise(u * 3, 1, 2);
    if (y < hills) return { mat: pine, tone: 0.5 + 0.3 * noise(u * 5, y * 5, 0) };
    if (y < hills + 0.34 + 0.12 * Math.sin(u * 4 + 1)) return { mat: deep, tone: 0.6 };
    const beam = fract((u + y * 0.55) / 0.72) < 0.34 ? 0.2 : 0;
    return { mat: deep, tone: 0.62 + 0.42 * clamp(y / TOP, 0, 1) + beam * clamp((y - 0.5) / 1.2, 0, 1) };
  };
  scene.add(box(0, TOP / 2, -Z - 0.02, X, TOP / 2, 0.02), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 ? poster(x, y) : black), { shadow: false });
  scene.add(box(-X - 0.02, TOP / 2, 0, 0.02, TOP / 2, Z), (_x, y, z, nx) => (nx > 0.5 ? poster(z - 3, y) : black), { shadow: false });

  // ── the bottom: sand in dunes, pebbles, weeds that sway ──
  const bed = (x: number, z: number) => 0.2 + 0.07 * Math.sin(x * 1.9 + 0.6) + 0.05 * Math.cos(z * 3.1 + x) + 0.12 * clamp((-z - 0.1) / 0.8, 0, 1);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - X + 0.02, Math.abs(z) - Z + 0.02, (y - bed(x, z)) * 0.85, 0.05 - y), [0, 0.2, 0], 1.9), (x, y, z, _nx, ny) => (ny < 0.4 ? { mat: noise(x * 12, y * 12, z * 12) > 0.55 ? stone : sand, tone: 0.7 } : { mat: sand, tone: 0.95 + 0.12 * Math.sin(z * 26 + 5 * noise(x * 1.4, 2, z)) }));
  for (let i = 0; i < 34; i++) { const [x, z] = [kit.between(-X + 0.1, X - 0.1), kit.between(-Z + 0.1, Z - 0.08)]; scene.add(ellipsoid(x, bed(x, z) + 0.01, z, 0.045 + 0.03 * kit.rnd(), 0.032, 0.045), [stone, pink, pine, white][i % 4]); }
  for (const [x, z, h, m] of [[-1.5, -0.4, 1.25, "leaf"], [-1.28, -0.5, 0.95, "pine"], [1.45, -0.45, 1.35, "leaf"], [1.2, -0.52, 0.8, "grass"], [0.42, -0.55, 0.7, "pine"], [1.56, 0.1, 0.5, "leaf"]] as const) scene.put(kit.weed(h, { mat: m, blades: 7, wide: 0.16 }), [x, bed(x, z) - 0.03, z]);
  // A red coral like a small tree.
  const branch: Vec3 = [0.88, bed(0.88, -0.3), -0.3];
  scene.add(melted(0.03, capsule(branch, [0.9, 0.62, -0.3], 0.05), capsule([0.9, 0.45, -0.3], [0.68, 0.76, -0.26], 0.036), capsule([0.9, 0.58, -0.3], [1.08, 0.86, -0.32], 0.036), capsule([0.76, 0.64, -0.28], [0.8, 0.88, -0.3], 0.028)), (x, y, z) => ({ mat: red, tone: 0.9 + 0.3 * noise(x * 16, y * 16, z * 16) }));

  // ── the castle on its rock, with an arch a fish can swim through ──
  const A: Vec3 = [-0.62, bed(-0.62, -0.24) - 0.02, -0.24];
  const brick = (x: number, y: number): Paint => ({ mat: stone, tone: fract(y / 0.09) < 0.16 || fract(x / 0.14 + (Math.floor(y / 0.09) % 2) * 0.5) < 0.12 ? 0.6 : 0.95 + 0.14 * shadeOf(Math.floor(x / 0.14), Math.floor(y / 0.09)) });
  const slate = kit.mat("slate", { surface: "pine", gain: 1.7, glow: 0.16 });
  const tower = (x: number, z: number, r: number, h: number) => {
    scene.add(without(together(cylinder(A[0] + x, A[1] + h / 2, A[2] + z, r, h / 2), cylinder(A[0] + x, A[1] + h - 0.03, A[2] + z, r + 0.035, 0.045, 0.01)), box(A[0] + x, A[1] + h * 0.62, A[2] + z + r, 0.035, 0.075, 0.07)), (px, py, pz) => brick(Math.atan2(pz - A[2] - z, px - A[0] - x) * r, py));
    scene.add(cone(A[0] + x, A[1] + h + 0.19, A[2] + z, r + 0.07, 0.008, 0.18), (px, py) => ({ mat: slate, tone: fract((py + px * 0.2) / 0.075) < 0.2 ? 0.7 : 1 }));
  };
  tower(-0.36, 0, 0.17, 0.72);
  tower(0.34, 0.03, 0.15, 0.55);
  scene.add(without(box(A[0], A[1] + 0.2, A[2], 0.3, 0.22, 0.12), tipped(cylinder(A[0], A[1] + 0.12, A[2], 0.16, 0.3), [A[0], A[1] + 0.12, A[2]], [1, 0, 0], Math.PI / 2), box(A[0], A[1], A[2], 0.16, 0.12, 0.3), ...[-0.2, 0, 0.2].map((x) => box(A[0] + x + 0.05, A[1] + 0.42, A[2], 0.045, 0.05, 0.3))), brick);
  scene.add(uneven(ellipsoid(A[0], A[1] - 0.02, A[2], 0.72, 0.12, 0.34), 0.05, 6, 3), (x, y, z) => ({ mat: noise(x * 8, y * 8, z * 8) > 0.6 ? leaf : stone, tone: 0.8 }));

  // ── a chest that lets out bubbles, and a diver with a brass helmet beside it ──
  const C: Vec3 = [0.5, bed(0.5, 0.3), 0.3];
  scene.add(without(box(C[0], C[1] + 0.09, C[2], 0.18, 0.1, 0.12, 0.01), box(C[0], C[1] + 0.16, C[2], 0.15, 0.08, 0.09)), (x) => (Math.abs(Math.abs(x - C[0]) - 0.11) < 0.022 ? gold : { mat: wood, tone: 1.15 }));
  for (let i = 0; i < 46; i++) scene.disc({ at: [C[0] + kit.between(-0.13, 0.13), C[1] + kit.between(0.13, 0.2), C[2] + kit.between(-0.08, 0.08)], faces: [kit.between(-0.4, 0.4), 1, 0.5], r: 0.03, mat: gold, tone: kit.between(0.8, 1.4) });
  const hinge: Vec3 = [C[0], C[1] + 0.19, C[2] - 0.12];
  const lid = scene.part({ pivot: hinge, axis: [1, 0, 0] });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - C[0]) - 0.185, flat(y - C[1] - 0.18, (z - C[2]) * 0.92) - 0.115, C[1] + 0.185 - y), [C[0], C[1] + 0.23, C[2]], 0.23), (x, y) => (Math.abs(Math.abs(x - C[0]) - 0.11) < 0.022 ? gold : { mat: wood, tone: y > C[1] + 0.27 ? 1.3 : 1.1 }), { part: lid });
  const V: Vec3 = [1.05, bed(1.05, 0.32), 0.32];
  const diver = scene.part({ pivot: [V[0], V[1] + 0.2, V[2]], axis: [0, 1, 0], swing: 0.12, beats: 2 });
  scene.put(
    new Thing()
      .add(together(capsule([-0.045, 0.03, 0.01], [-0.04, 0.14, 0], 0.036), capsule([0.045, 0.03, 0.01], [0.04, 0.14, 0], 0.036), capsule([-0.09, 0.26, 0], [-0.16, 0.16, 0.05], 0.03), capsule([0.09, 0.26, 0], [0.17, 0.33, 0.05], 0.03)), { mat: sand, tone: 0.95 })
      .add(melted(0.03, ellipsoid(0, 0.22, 0, 0.09, 0.1, 0.075)), (_x, y) => (Math.abs(y - 0.16) < 0.018 ? black : { mat: sand, tone: 1 }))
      .add(together(cylinder(0, 0.31, 0, 0.09, 0.018, 0.008), sphere(0, 0.4, 0, 0.095)), (x, y, z) => (flat(x, y - 0.4) < 0.058 && z > 0 ? (flat(x + 0.02, y - 0.42) < 0.018 ? white : black) : gold))
      .add(together(box(-0.045, 0.02, 0.03, 0.036, 0.02, 0.06, 0.01), box(0.045, 0.02, 0.03, 0.036, 0.02, 0.06, 0.01)), { mat: steel, tone: 0.8 }),
    V,
    { yaw: 0.2, size: 1.12, part: diver }
  );
  // His air comes from the lid of the tank.
  for (let i = 0; i <= 90; i++) { const u = i / 90; const at: Vec3 = [V[0] + 0.02 + 0.34 * u * u + 0.05 * Math.sin(u * 9), V[1] + 0.5 + (TOP - V[1] - 0.55) * u, V[2] - 0.1 - 0.42 * u + 0.05 * Math.cos(u * 8)]; for (const f of [-1, 1]) scene.disc({ at, faces: [0.5, 0, f], r: 0.018, mat: red, tone: 0.9 }); }

  // ── the fish: they swim their rounds, and come to a finger on the glass, each to its own side of it ──
  const way: Vec3[] = [[-1.25, 0.98, 0.36], [-0.5, 0.86, 0.5], [0.3, 0.92, 0.5], [1.15, 1.1, 0.36], [1.42, 1.28, -0.06], [0.9, 1.4, -0.42], [0, 1.45, -0.46], [-0.85, 1.5, -0.4], [-1.42, 1.3, -0.04]];
  const swims = (fish: Thing, k: number, o: { off?: Vec3; z: number; beside: Vec3; speed: number; back?: boolean }): number => {
    const { off = [0, 0, 0] } = o;
    const through = way.map((_, i) => way[(o.back ? way.length - i : i + k) % way.length].map((v, n) => v + off[n]) as Vec3);
    const who = scene.follower({ home: through[0], front: [0, 0, 1], from: [-X + 0.24, 0.52, o.z], to: [X - 0.24, TOP - 0.36, o.z], speed: o.speed, beside: o.beside, round: { through, laps: 1 } });
    scene.put(fish, through[0], { part: scene.part({ pivot: through[0], swing: 0.17, beats: 14 + (k % 3) * 2, start: k, with: { who } }) });
    return who;
  };
  // Under the lamps of the tank plain colours would bleach, so theirs are darker.
  const coat = (name: string, surface: "roof" | "snow" | "light" | "water" | "cloth", gain: number, glow: number) => kit.mat(name, { surface, gain, glow, grain: 0.04 });
  const [amber, pearl, lemon, neon, ruby] = [coat("amber", "roof", 0.62, 0.42), coat("pearl", "snow", 0.62, 0.4), coat("lemon", "light", 0.5, 0.26), coat("neon fish", "water", 0.9, 0.7), coat("ruby", "cloth", 0.7, 0.5)];
  /** A fin: a flat piece with straight edges, its corners given as [ahead, up]. */
  const fin = (corners: [number, number][], x = 0): Shape => {
    const [z, y] = [0, 1].map((k) => corners.reduce((sum, c) => sum + c[k], 0) / corners.length);
    const edges = corners.map((a, n) => {
      const b = corners[(n + 1) % corners.length];
      const long = flat(b[0] - a[0], b[1] - a[1]);
      const [nz, ny] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
      const side = nz * (a[0] - z) + ny * (a[1] - y) > 0 ? 1 : -1;
      return [nz * side, ny * side, side * (nz * a[0] + ny * a[1])];
    });
    return shape((px, py, pz) => Math.max(Math.abs(px - x) - 0.013, ...edges.map(([nz, ny, far]) => nz * pz + ny * py - far)), [x, y, z], Math.max(...corners.map((c) => flat(c[0] - z, c[1] - y))) + 0.02);
  };
  const eyes = (t: Thing, x: number, y: number, z: number, r: number) => t.add(together(sphere(x, y, z, r), sphere(-x, y, z, r)), black);
  const goldfish = (spots: number) =>
    eyes(new Thing()
      .add(ellipsoid(0, 0, 0, 0.08, 0.115, 0.165), (x, y, z) => ({ mat: noise(x * 7 + spots, y * 7, z * 7) > 0.18 || y < -0.075 ? pearl : amber, tone: 1 + 1.2 * y }))
      .add(together(fin([[-0.12, 0.03], [-0.38, 0.17], [-0.3, 0]]), fin([[-0.12, -0.03], [-0.38, -0.17], [-0.3, 0]]), fin([[0.07, 0.09], [-0.02, 0.21], [-0.14, 0.15], [-0.12, 0.05]]), fin([[-0.02, -0.09], [-0.12, -0.18], [-0.1, -0.06]])), (_x, y, z) => ({ mat: amber, tone: 0.86 + 0.5 * Math.abs(Math.sin((y / (z - 0.1)) * 14)) })), 0.066, 0.035, 0.1, 0.02);
  const angelfish = (): Thing =>
    eyes(new Thing()
      .add(ellipsoid(0, 0, 0, 0.046, 0.135, 0.15), (_x, _y, z) => ([0.075, -0.015, -0.1].some((c) => Math.abs(z - c) < 0.019) ? black : { mat: lemon, tone: 1 }))
      .add(together(fin([[0.03, 0.12], [-0.2, 0.38], [-0.12, 0.07]]), fin([[0.03, -0.12], [-0.2, -0.38], [-0.12, -0.07]]), fin([[-0.12, 0], [-0.27, 0.11], [-0.27, -0.11]])), (_x, _y, z) => ({ mat: Math.abs(z + 0.1) < 0.019 ? black : lemon, tone: 0.92 }))
      .add(together(pole([0.02, -0.1, 0.06], [0.03, -0.34, -0.02], 0.012), pole([-0.02, -0.1, 0.06], [-0.03, -0.31, -0.04], 0.012)), lemon), 0.04, 0.035, 0.105, 0.017);
  const large = [
    swims(goldfish(1), 0, { z: 0.52, beside: [-0.42, -0.08, 0], speed: 1.5 }),
    swims(goldfish(4), 4, { z: 0.5, beside: [0.4, 0.06, 0], speed: 1.25 }),
    swims(angelfish(), 6, { off: [0, -0.08, 0.04], z: 0.34, beside: [0.05, 0.38, 0], speed: 1, back: true }),
  ];
  const small = Array.from({ length: 8 }, (_, k) => {
    const tetra = new Thing()
      .add(ellipsoid(0, 0, 0, 0.03, 0.046, 0.105), (_x, y) => (y > 0.002 ? neon : ruby))
      .add(fin([[-0.07, 0], [-0.16, 0.06], [-0.16, -0.06]]), ruby)
      .add(together(sphere(0.026, 0.012, 0.066, 0.014), sphere(-0.026, 0.012, 0.066, 0.014)), black);
    const a = k * 0.785 + 0.3;
    return swims(tetra, 7, { off: [0.3 * Math.cos(k * 2.4), 0.02 + 0.1 * Math.sin(k * 1.7), 0.14 * Math.sin(k * 2.4)], z: 0.42 + 0.02 * (k % 5), beside: [(0.5 + 0.16 * (k % 2)) * Math.cos(a), (0.3 + 0.08 * (k % 3)) * Math.sin(a), 0], speed: 1.8 + 0.14 * (k % 4) });
  });
  const fish = [...large, ...small];

  // ── a snail that cleans the front glass, and lines of light where the glass is ──
  const N: Vec3 = [-1.28, 0.62, Z - 0.05];
  const snail = scene.part({ pivot: N, axis: [0, 0, 1] });
  scene.add(melted(0.02, ellipsoid(N[0] + 0.03, N[1] - 0.05, N[2], 0.15, 0.036, 0.035), capsule([N[0] + 0.16, N[1] - 0.03, N[2]], [N[0] + 0.2, N[1] + 0.05, N[2]], 0.016)), { mat: sand, tone: 1.1 }, { part: snail });
  scene.add(tipped(cylinder(N[0], N[1] + 0.03, N[2], 0.1, 0.05, 0.03), [N[0], N[1] + 0.03, N[2]], [1, 0, 0], Math.PI / 2), (x, y) => { const [r, a] = [flat(x - N[0], y - N[1] - 0.03), Math.atan2(y - N[1] - 0.03, x - N[0])]; return fract(r / 0.045 - a / 6.2832) < 0.3 ? red : { mat: pink, tone: 1 }; }, { part: snail });
  const glint = kit.mat("glint", { surface: "snow", gain: 1.1, glow: 0.7, soft: true });
  for (const [x, w] of [[-1.05, 0.62], [-0.86, 0.36], [1.2, 0.5]] as const) for (let i = 0; i < w * 60; i++) if (fract(i * 0.37) < 0.72) scene.disc({ at: [x + i / 100, 1.08 + i / 85, Z + 0.03], faces: [0, 0, 1], r: 0.014, mat: glint, tone: 0.8 });
  // The top of the water: bright rings that drift.
  const ripple = kit.mat("ripple", { surface: "water", gain: 1.7, glow: 0.45, soft: true });
  for (let i = 0; i < 560; i++) { const [x, z] = [kit.between(-X + 0.06, X - 0.06), kit.between(-Z + 0.05, Z - 0.05)]; if (Math.abs(Math.sin(x * 7 + 3 * noise(x * 2, 0, z * 2)) * Math.cos(z * 9 + x * 2)) < 0.34) scene.disc({ at: [x, TOP - 0.2, z], faces: [0, 1, 0.4], r: 0.026, mat: ripple, moves: DISC.wave, start: kit.rnd(), tone: kit.between(0.7, 1.2) }); }

  // ── the hood with its lamp, and the cat that lies on it with one paw over the edge ──
  scene.add(melted(0.02, box(0, TOP + 0.1, -0.28, X + 0.04, 0.075, 0.46, 0.03)), (x, y, z, _nx, ny) => (ny < -0.5 ? tube : { mat: black, tone: 1.35 + 0.1 * noise(x * 3, y, z * 3) }));
  for (const x of [-1.05, 0, 1.05]) scene.lamp([x, TOP - 0.12, -0.2], { reach: 2.1, power: 1.25, group: 0 });
  for (let x = -X; x < X; x += 0.024) for (const y of [0.09, 0.112]) scene.disc({ at: [x, TOP + y, 0.19], faces: [0, 0, 1], r: 0.017, mat: orange });
  const K: Vec3 = [-0.42, TOP + 0.17, -0.2];
  const fur = kit.mat("fur", { surface: "roof", gain: 1, glow: 0.42 });
  const cat = watching(scene, catOf(kit, { coat: fur, marks: kit.mat("stripe", { surface: "wood", gain: 1, glow: 0.3 }), pattern: "tabby", eyes: kit.mat("eyes", { surface: "grass", gain: 1.2, glow: 0.8 }), pose: "sits" }), K, { yaw: 0.35, size: 1.35, most: 1 });
  const P: Vec3 = [-0.22, TOP + 0.2, 0.12];
  const paw = scene.part({ pivot: P, axis: [1, 0, 0], away: true });
  scene.add(melted(0.02, capsule([P[0], P[1], P[2] - 0.08], [P[0], P[1] - 0.05, P[2] + 0.12], 0.042), sphere(P[0], P[1] - 0.09, P[2] + 0.15, 0.052)), (_x, _y, z) => (z > P[2] + 0.12 ? white : fur), { part: paw });

  // ── beside the tank: a tin of food, a net and a plant ──
  const F: Vec3 = [X + 0.22, 0, 0.56];
  const tin = scene.part({ pivot: [F[0], 0.14, F[2]], axis: [0, 0, 1] });
  scene.add(cylinder(F[0], 0.15, F[2], 0.12, 0.15, 0.015), (x, y, z) => (y > 0.25 ? red : flat(x - F[0] - 0.05, y - 0.13) < 0.05 && z > F[2] ? orange : Math.abs(y - 0.13) < 0.08 ? white : gold), { part: tin });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.1], [0.2, 0.15], [0.23, 0.15]]), red).add(together(...[0, 1, 2, 3, 4, 5].map((i) => capsule([0, 0.22, 0], [0.18 * Math.cos(i * 1.05), 0.46 + 0.08 * (i % 2), 0.18 * Math.sin(i * 1.05)], 0.03))), leaf), [X + 0.22, 0, -0.5]);
  scene.add(tipped(together(ring(-X - 0.2, 0.62, 0.72, 0.13, 0.016), pole([-X - 0.2, 0.62, 0.86], [-X - 0.2, 0.62, 1.3], 0.018)), [-X - 0.2, 0.62, 0.72], [1, 0, 0], 1.35), { mat: steel, tone: 1.1 });

  const air = (at: Vec3, count: number, wide: number, speed = 0.9) => scene.burst({ at, count, mat: [kit.mat("air", { surface: "snow", gain: 1.1, glow: 0.7, soft: true }), glint], r: 0.03, speed, gravity: -0.35, seconds: 1.5, spread: 0.3, wide, light: [1, 1, 0, 0] });
  const flakes = scene.burst({ at: [0.55, TOP - 0.18, 0.36], count: 90, mat: [red, gold, orange], r: 0.026, speed: 0.32, gravity: 0.16, seconds: 3, spread: 1.6, wide: 0.45, light: [1, 0.6, 0.9, 0] });
  const [chestAir, diverAir] = [air([C[0], C[1] + 0.24, C[2]], 90, 0.12), air([V[0], V[1] + 0.5, V[2]], 40, 0.05)];
  const drops = scene.burst({ at: [P[0], TOP - 0.16, P[2] + 0.34], count: 70, mat: [kit.mat("drop", { surface: "water", gain: 1.8, glow: 0.7 }), glint], r: 0.028, speed: 1.1, gravity: 2.4, seconds: 0.9, spread: 1.0, wide: 0.06, light: [1, 1, 0, 0] });
  const knock = scene.burst({ at: [0.05, 0.75, Z + 0.07], count: 60, mat: glint, r: 0.026, speed: 0.55, gravity: 0, seconds: 0.7, spread: 9, up: 0.02, way: [0, 0, 1], wide: 0.03, light: [1, 1, 0, 0] });
  const coins = scene.burst({ at: [C[0], C[1] + 0.22, C[2]], count: 24, mat: gold, r: 0.03, speed: 0.7, gravity: 1.2, seconds: 1.1, spread: 0.8, wide: 0.08, light: [1, 1, 0.6, 0] });
  /** Each fish to a place of its own around `at`, `wide` across. */
  const all = (at: Vec3, wide: Vec3, seconds: number, after: number) => fish.map((who, k) => act.send(who, [at[0] + wide[0] * Math.cos(k * 2.4) * (0.4 + 0.06 * k), at[1] + wide[1] * Math.sin(k * 1.9), at[2] + wide[2] * Math.sin(k * 2.4)], seconds, after + 0.05 * (k % 4)));
  scene.spot("Feed the fish", [F[0], 0.2, F[2]], 0.34, act.go(tin, 2.4, { turn: 1.9, move: [-0.62, TOP + 0.24, -0.16] }), act.bow(tin, 1.2, [0.75, 0.5, 0.35]), act.bow(tin, 1.2, [0.75, 0.5, 0.35], 1.2), act.burst(flakes, 0.95), ...all([0.55, 1.34, 0.42], [0.45, 0.15, 0], 3.6, 1));
  scene.spot("Tap the glass", [0.05, 0.78, Z + 0.04], 0.36, act.burst(knock), act.burst(knock, 0.35), ...fish.map((who, k) => act.send(who, [(k % 2 ? 1.3 : -1.3) + 0.12 * Math.cos(k * 2), 0.85 + 0.07 * k, 0.4], 1.8, 0.1 + 0.02 * k)), act.swing(diver, 1.6, { turn: 0.5, after: 0.1 }));
  scene.spot("Wake the diver", [V[0], V[1] + 0.3, V[2]], 0.28, act.hop(diver, 2.2, 0.5, { turn: 0.5 }), act.burst(diverAir), act.burst(diverAir, 0.8));
  scene.spot("Open the treasure chest", [C[0], C[1] + 0.16, C[2]], 0.27, act.go(lid, 3, { turn: -1.25 }), act.burst(chestAir, 0.5), act.burst(coins, 0.6), act.burst(chestAir, 1.4));
  scene.spot("Send the snail along", [N[0] + 0.05, N[1], N[2]], 0.26, act.flip(snail, 7, { move: [0.95, 0.42, 0], turn: 0.42 }));
  scene.spot("Let the cat fish", [K[0] + 0.05, K[1] + 0.25, K[2]], 0.38, act.go(paw, 1.9, { turn: 0.95, move: [0, -0.06, 0.08] }), act.bow(cat, 1.9, [0.02, -0.05, 0.08]), act.burst(drops, 0.55), act.burst(drops, 1.0), ...all([0.7, 0.72, 0.45], [0.6, 0.14, 0], 2.2, 0.5));
  scene.spot("Switch the tank light", [1.1, TOP + 0.12, -0.1], 0.32, act.lamps(0));
  return scene;
}
