import { burstOf, leaning } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, turned, uneven, type Shape, type Vec3 } from "../shapes";
import { butterflyOf, flies } from "../wings";

export function antHill(): Scene {
  const scene = new Scene("ant-hill", "Ant hill", { rock: "#7E4B33", grass: "#73C24A", wall: "#FFF0D2", roof: "#4A2A44", wood: "#A8683E", water: "#5C86E8", light: "#FFCF4E", pine: "#3F9A4C", cloth: "#EE3F3C", bloom: "#FF86B4", metal: "#F7D29A", snow: "#FFFFFF" });
  scene.about = "An ant hill under somebody's picnic, cut open. It has a queen, a nursery and a coin that was lost long ago.";
  scene.words = "ants insects bugs nature underground summer grass flowers";
  scene.view = { yaw: 0.26, pitch: 0.2, distance: 19.4, target: [0, 0.22, 0] };
  scene.light = "dusk";
  scene.headroom = 0.3;
  scene.sky = skyLike("look-sky-swoosh", { stops: ["#1F7FC4", "#3FA3DC", "#7CC8EA", "#C9EBEE", "#FFF8D6"] });
  const kit = new Kit(scene, 404);
  const [soil, deep, grass, blade, den, ant, white, cream, red, pink, blue, gold, black] = [kit.mat("rock"), kit.mat("wood"), kit.mat("grass"), kit.mat("pine", { gain: 1.1 }), kit.mat("den", { surface: "metal", gain: 1.14, glow: 0.78 }), kit.mat("ant", { surface: "roof", gain: 1.05, glow: 0.3 }), kit.mat("egg white", { surface: "snow", gain: 1.05, glow: 0.62 }), kit.mat("wall"), kit.mat("berry red", { surface: "cloth", gain: 1.05, glow: 0.3 }), kit.mat("bloom", { glow: 0.25 }), kit.mat("blueberry", { surface: "water", gain: 1, glow: 0.35 }), kit.mat("gold", { surface: "light", gain: 0.95, glow: 0.4 }), kit.mat("black")];

  // ── the block of earth, its rooms and the ways between them ──
  const [W, D, LOW] = [2.36, 0.86, -1.56];
  const HILL: Vec3 = [0.5, 0.56, -0.08];
  const lawn = (x: number, z: number) => 0.56 + 0.03 * noise(x * 1.3, 1, z * 1.3);
  const top = (x: number, z: number) => {
    const q = flat(x - HILL[0], z - HILL[2]);
    return Math.max(lawn(x, z), 0.56 + 0.62 * clamp(1 - q / 0.66, 0, 0.8) + 0.02 * noise(x * 8, 2, z * 8) * (q < 0.6 ? 1 : 0)) - 0.24 * clamp(1 - q / 0.13, 0, 1);
  };
  const rooms: [number, number, number, number, number][] = [[-1.52, -0.22, 0.62, 0.36, -0.47], [0.52, -0.2, 0.56, 0.35, -0.44], [1.66, -0.8, 0.54, 0.4, -1.08], [-0.36, -0.98, 0.88, 0.48, -1.34], [1.72, 0.06, 0.44, 0.28, -0.16], [-1.84, -1.08, 0.46, 0.33, -1.33]];
  const ways: [number, number, number, number, number][] = [[-0.74, 0.8, 0.3, -0.2, 0.17], [-1.0, -0.3, 0.2, -0.27, 0.12], [0.5, -0.3, 0.06, -1.0, 0.13], [0.9, -0.28, 1.4, -0.76, 0.13], [1.72, -0.5, 1.74, 0.0, 0.12], [-1.1, -1.18, -1.6, -1.2, 0.13]];
  const hollowed = (x: number, y: number, z: number) => {
    let d = 9;
    for (const [cx, cy, a, b, floor] of rooms) d = Math.min(d, Math.max((Math.hypot((x - cx) / a, (y - cy) / b, Math.max(0, -0.05 - z) / 0.46) - 1) * b, floor + 0.012 * noise(x * 7, 1, z * 7) - y));
    for (const [x0, y0, x1, y1, r] of ways) {
      const t = clamp(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2), 0, 1);
      d = Math.min(d, Math.max(Math.hypot(x - x0 - (x1 - x0) * t, y - y0 - (y1 - y0) * t) - r, 0.3 - z));
    }
    return d - 0.02 * noise(x * 6, y * 6, 1);
  };
  const cloth = (x: number, z: number) => Math.max(-x - 9, x + 1.0 + 0.03 * Math.sin(z * 5), -0.7 - z, z - D - 0.03);
  const check = (u: number, v: number) => (Math.floor(u / 0.25 + 40) + Math.floor(v / 0.25 + 40)) % 2;
  const gingham = (u: number, v: number) => ({ mat: fract(u / 0.5 + 40) < 0.5 && fract(v / 0.5 + 40) < 0.5 ? red : check(u, v) ? pink : white, tone: 1 });
  scene.add(shape((x, y, z) => Math.max(Math.max(Math.abs(x) - W - 0.03 * noise(y * 4, x, z * 3), Math.abs(z) - D, y - top(x, z), LOW - 0.05 * noise(x * 2, 1, z) - y), -hollowed(x, y, z)) * 0.7, [0, -0.2, 0], 3), (x, y, z, _nx, ny, nz) => {
    const q = flat(x - HILL[0], z - HILL[2]);
    if (y > top(x, z) - 0.07 && ny > 0.35) return q < 0.7 ? { mat: deep, tone: 1.12 + 0.25 * noise(x * 14, y * 14, z * 14) } : { mat: grass, tone: 0.98 + 0.2 * noise(x * 4, 1, z * 4) };
    if (y > lawn(x, z) - 0.1 - 0.06 * noise(x * 6, 2, z * 6)) return { mat: grass, tone: 0.82 };
    const cut = nz > 0.6 && z > D - 0.05;
    if (!cut) return Math.abs(x) < W - 0.05 && z > -D + 0.1 && y < 0.5 ? { mat: den, tone: (ny > 0.6 ? 1.0 : 0.88) + 0.12 * noise(x * 7, y * 7, z * 7) } : { mat: soil, tone: 0.95 + 0.14 * noise(x * 6, y * 6, z * 6) };
    const edge = hollowed(x, y, z);
    if (edge < 0.05) return { mat: deep, tone: 1.3 };
    const stone = noise(x * 4.4 + 3, y * 4.4, 5.1);
    if (stone > 0.56) return { mat: kit.mat("stone"), tone: 1.1 };
    return { mat: soil, tone: (fract((y + 0.1 * noise(x * 1.6, y, 4)) / 0.46) < 0.4 ? 1.22 : 0.96) + 0.14 * noise(x * 9, y * 9, 2) };
  });
  // Roots hang down over the cut, and stones lie on the grass.
  for (const [x, y0, long, lean] of [[-0.98, 0.42, 0.42, 0.1], [1.12, 0.4, 0.5, -0.14], [2.06, 0.42, 0.34, 0.06], [-2.14, 0.4, 0.4, 0.08], [1.26, -1.12, 0.3, 0.05]] as const) scene.add(together(pole([x, y0, D + 0.01], [x + lean, y0 - long * 0.6, D + 0.02], 0.026, 0.018), pole([x + lean, y0 - long * 0.6, D + 0.02], [x + lean * 0.3, y0 - long, D + 0.02], 0.018, 0.008), pole([x + lean * 0.6, y0 - long * 0.36, D + 0.01], [x + lean * 0.6 + 0.12, y0 - long * 0.72, D + 0.02], 0.015, 0.008)), { mat: deep, tone: 1.45 });

  // ── ants: on six legs, or on two with their hands free ──
  const eyes = (t: Thing, y: number, z: number, r = 0.022) => { for (const s of [-1, 1]) t.add(sphere(s * 0.034, y, z, r), white).add(sphere(s * 0.036, y, z + r * 0.72, r * 0.6), black); return t; };
  const crawler = (load?: Shape, mat = red): Thing => {
    const t = new Thing()
      .add(together(ellipsoid(0, 0.13, -0.15, 0.075, 0.07, 0.1), ellipsoid(0, 0.125, 0, 0.044, 0.044, 0.06), ellipsoid(0, 0.15, 0.115, 0.066, 0.06, 0.06), ...[-1, 1].flatMap((s) => [pole([s * 0.03, 0.2, 0.13], [s * 0.07, 0.28, 0.2], 0.013), ...[-0.05, 0, 0.05].flatMap((z) => [pole([s * 0.03, 0.12, z], [s * 0.1, 0.17, z * 2], 0.013), pole([s * 0.1, 0.17, z * 2], [s * 0.15, 0.01, z * 2.6], 0.013)])])), ant);
    eyes(t, 0.165, 0.162);
    return load ? t.add(load, mat) : t;
  };
  const upright = (o: { arm?: number } = {}): Thing =>
    eyes(new Thing().add(together(ellipsoid(0, 0.13, -0.055, 0.08, 0.1, 0.08), ellipsoid(0, 0.255, 0, 0.048, 0.055, 0.045), ellipsoid(0, 0.375, 0.012, 0.074, 0.064, 0.064), ...[-1, 1].flatMap((s) => [pole([s * 0.04, 0.1, 0], [s * 0.07, 0.0, 0.05], 0.017), pole([s * 0.035, 0.22, 0], [s * 0.11, 0.14, 0.06], 0.014), pole([s * 0.03, 0.42, 0.02], [s * 0.075, 0.51, 0.05], 0.013), sphere(s * 0.077, 0.515, 0.052, 0.019)]), pole([-0.04, 0.27, 0.01], [-0.12, 0.27 + (o.arm ?? -0.06), 0.06], 0.015), pole([0.04, 0.27, 0.01], [0.12, 0.27 + (o.arm ?? -0.06), 0.06], 0.015)), ant), 0.387, 0.064);

  // ── on top: a blanket, a slice of cake, a glass of lemonade and a strawberry ──
  const spread = (x: number, z: number) => lawn(x, z) + 0.035 + 0.012 * Math.sin(x * 7 + z * 4);
  scene.add(shape((x, y, z) => Math.max(cloth(x, z), -2.4 - x, Math.abs(y - spread(x, z)) - 0.028) * 0.8, [-1.7, 0.6, -0.1], 1.2), (x, _y, z) => gingham(x, z));
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - D - 0.045 - 0.02 * Math.sin(x * 9)) - 0.03, cloth(x, 0), -2.42 - x, y - 0.61, 0.2 + 0.05 * Math.sin(x * 8) - y) * 0.8, [-1.7, 0.42, D], 0.85), (x, y) => gingham(x, y - 0.11));
  scene.add(shape((x, y, z) => Math.max(Math.abs(x + 2.42 + 0.02 * Math.sin(z * 9)) - 0.03, Math.abs(z - 0.1) - 0.8, y - 0.61, 0.26 + 0.05 * Math.sin(z * 8) - y) * 0.8, [-2.41, 0.45, 0.1], 0.9), (_x, y, z) => gingham(y - 0.11, z));
  const slice = new Thing().add(shape((x, y, z) => { const q = z - 0.62; return Math.max(Math.abs(x) * 0.88 + q * 0.47, flat(x, q) - 1.02, -y, y - 0.5) * 0.9; }, [0, 0.25, 0.1], 0.75), (x, y, z, _nx, ny) => {
    const back = flat(x, z - 0.62) > 0.98;
    if (ny > 0.6 || back || y > 0.43 - 0.05 * Math.abs(Math.sin(x * 11 + z * 13))) return { mat: pink, tone: 1.06 };
    if (Math.abs(y - 0.2) < 0.035) return { mat: red, tone: 1 };
    if (Math.abs(y - 0.26) < 0.03) return { mat: white, tone: 1 };
    return { mat: deep, tone: 1.75 + 0.16 * noise(x * 16, y * 16, z * 16) };
  });
  for (const [x, z] of [[-0.24, -0.26], [0, -0.3], [0.24, -0.26]] as const) slice.add(melted(0.03, sphere(x, 0.53, z, 0.075), sphere(x, 0.6, z, 0.04)), white);
  const strawberry = (r: number): Thing => new Thing()
    .add(shape((x, y, z) => { const u = clamp((y + r) / (2.1 * r), 0, 1); return (flat(x, z) - r * (0.32 + 0.72 * Math.sin(Math.min(1, u * 1.12) * 2.0))) * 0.7 + Math.max(0, Math.abs(y) - r) * 0.7; }, [0, 0, 0], r * 1.3), (x, y, z) => { const a = Math.atan2(z, x); return fract((a * 5) / 6.283 + (Math.floor((y + 1) / (r * 0.42)) % 2) * 0.5) < 0.2 && fract((y + 1) / (r * 0.42)) < 0.4 ? { mat: gold, tone: 1 } : { mat: red, tone: 1 }; })
    .add(together(...[0, 1, 2, 3, 4].map((i) => ellipsoid(Math.cos(i * 1.257) * r * 0.5, r * 0.95, Math.sin(i * 1.257) * r * 0.5, r * 0.4, r * 0.12, r * 0.26)), pole([0, r * 0.9, 0], [r * 0.12, r * 1.3, 0], r * 0.1)), blade);
  const CAKE: Vec3 = [-1.86, 0.62, -0.3];
  const cake = scene.part({ pivot: CAKE });
  const cherry = scene.part({ pivot: [CAKE[0], CAKE[1] + 0.6, CAKE[2]], near: { reach: 0.34, move: [0, 0.07, 0], turn: 0.6 } });
  scene.put(slice, CAKE, { yaw: 1.0, size: 0.95, part: cake });
  scene.put(leaning(strawberry(0.14), [1, 0, 0], 0.25), [CAKE[0] - 0.02, CAKE[1] + 0.62, CAKE[2] - 0.05], { part: cherry });
  const G: Vec3 = [-1.14, 0.6, -0.5];
  const lemon = kit.mat("lemonade", { surface: "light", gain: 1.05, glow: 0.4 });
  scene.add(cylinder(G[0], G[1] + 0.42, G[2], 0.21, 0.4, 0.02), (x, y, z, _nx, ny) => (y > G[1] + 0.76 && ny < 0.5 ? { mat: white, tone: 0.92 } : x < G[0] - 0.09 && x > G[0] - 0.14 && z > G[2] && y > G[1] + 0.2 ? { mat: white, tone: 1 } : { mat: lemon, tone: ny > 0.5 ? 1.2 : 0.96 + 0.1 * noise(x * 6, y * 6, z * 6) }));
  scene.add(together(ring(G[0], G[1] + 0.83, G[2], 0.2, 0.024), ring(G[0], G[1] + 0.03, G[2], 0.2, 0.022)), white);
  scene.add(pole([G[0] - 0.08, G[1] + 0.3, G[2]], [G[0] + 0.24, G[1] + 1.36, G[2] - 0.02], 0.034), (_x, y) => (fract(y / 0.17) < 0.5 ? red : white));
  scene.add(together(turned(box(G[0] - 0.06, G[1] + 0.83, G[2] + 0.07, 0.066, 0.06, 0.06, 0.012), G[0] - 0.06, G[2] + 0.07, 0.3), box(G[0] + 0.09, G[1] + 0.84, G[2] + 0.02, 0.06, 0.056, 0.056, 0.012)), { mat: white, tone: 0.95 });
  scene.add(tipped(cylinder(G[0] - 0.19, G[1] + 0.97, G[2] + 0.06, 0.15, 0.022, 0.006), [G[0] - 0.19, G[1] + 0.97, G[2] + 0.06], [1, 0, 0], 1.45), (x, y) => { const [u, v] = [x - G[0] + 0.19, y - G[1] - 0.97]; const a = Math.atan2(v, u); return flat(u, v) > 0.118 ? gold : Math.abs(Math.sin(a * 3)) < 0.22 ? white : lemon; });

  // ── the strawberry with an ant on its back, at the top of the slide ──
  const S: Vec3 = [-1.0, 0.78, 0.5];
  const sledge = scene.part({ pivot: S, axis: [0, 0, 1], shown: [0, 0, 0.5] });
  scene.put(leaning(strawberry(0.16), [0, 0, 1], -1.35), S, { part: sledge });
  scene.put(upright({ arm: 0.13 }), [S[0] - 0.04, S[1] + 0.12, S[2]], { yaw: 0.9, size: 0.74, part: sledge });

  // ── the hill: ants walk round it with what they found ──
  const parade = scene.part({ pivot: HILL, axis: [0, 1, 0], turns: 1 });
  const loads: [Shape, number][] = [[tipped(ellipsoid(0, 0.32, -0.02, 0.15, 0.022, 0.1), [0, 0.32, 0], [0, 0, 1], 0.5), blade], [uneven(sphere(0, 0.3, -0.02, 0.085), 0.03, 14, 3), cream], [sphere(0, 0.3, -0.02, 0.085), blue], [tipped(ellipsoid(0, 0.32, -0.02, 0.13, 0.02, 0.08), [0, 0.32, 0], [0, 0, 1], -0.6), pink], [box(0, 0.29, -0.02, 0.066, 0.06, 0.066, 0.01), white], [tipped(ellipsoid(0, 0.32, -0.02, 0.15, 0.022, 0.1), [0, 0.32, 0], [0, 0, 1], -0.4), blade], [ellipsoid(0, 0.3, -0.02, 0.06, 0.06, 0.1), gold]];
  for (const [i, [load, mat]] of loads.entries()) { const a = (i / loads.length) * 6.283; scene.put(crawler(load, mat), [HILL[0] + Math.sin(a) * 0.8, 0.58, HILL[2] + Math.cos(a) * 0.8], { yaw: a + Math.PI / 2, size: 0.82, part: parade }); }
  const scout = scene.part({ pivot: [HILL[0], 1.0, HILL[2]], shown: [0, 0.4, 0], near: { reach: 0.4, at: [HILL[0], 0.95, HILL[2] + 0.2], move: [0, 0.14, 0], stays: 0.8 } });
  const lookout = upright({ arm: 0.02 }).add(together(pole([0.1, 0.3, 0.07], [0.03, 0.36, 0.16], 0.02)), gold);
  scene.put(lookout, [HILL[0], 0.74, HILL[2] + 0.02], { yaw: 0.3, size: 0.85, part: scout, looks: 0.9 });

  // ── flowers, grass, a dandelion and a ladybird ──
  const bend = (_x: number, y: number) => clamp((y - 0.56) * 0.5, 0, 0.7);
  const daisy = (x: number, z: number, h: number, r: number, turn: number) => {
    const head: Vec3 = [x + 0.06, lawn(x, z) + h, z + 0.04];
    scene.add(together(pole([x, lawn(x, z) - 0.03, z], [x - 0.03, lawn(x, z) + h * 0.55, z], 0.03), pole([x - 0.03, lawn(x, z) + h * 0.55, z], head, 0.028)), blade, { sway: bend });
    scene.add(tipped(shape((px, py, pz) => { const [u, v] = [px - head[0], pz - head[2]]; return Math.max(flat(u, v) - r * (0.7 + 0.3 * Math.pow(Math.abs(Math.cos(Math.atan2(v, u) * 5.5)), 0.6)), Math.abs(py - head[1] - 0.12 * flat(u, v)) - 0.02) * 0.7; }, head, r), head, [Math.cos(turn), 0, -Math.sin(turn)], 0.95), white, { sway: bend });
    scene.add(ellipsoid(head[0] + Math.sin(turn) * 0.045, head[1] + 0.03, head[2] + Math.cos(turn) * 0.045, r * 0.33, r * 0.3, r * 0.33), gold, { sway: bend });
  };
  daisy(1.5, -0.56, 1.28, 0.32, 0.4);
  daisy(2.0, -0.34, 0.86, 0.26, 0.1);
  daisy(-0.62, -0.62, 1.0, 0.27, 0.3);
  for (const [x, z, h, lx, lz] of [[1.24, -0.66, 0.9, 0.2, 0.05], [1.74, -0.7, 1.06, -0.18, 0.04], [2.14, -0.62, 0.8, 0.12, 0.1], [2.22, 0.1, 0.62, 0.08, 0.1], [1.86, -0.1, 0.5, -0.14, 0.1], [-0.78, -0.72, 0.7, -0.14, 0.02], [-0.4, -0.76, 0.84, 0.16, 0.02], [0.1, -0.78, 0.7, -0.1, 0], [2.2, 0.56, 0.42, 0.1, 0.06], [-0.86, 0.72, 0.3, -0.06, 0.05]] as const)
    scene.add(together(pole([x, lawn(x, z) - 0.03, z], [x + lx * 0.4, lawn(x, z) + h * 0.55, z + lz * 0.4], 0.05, 0.04), pole([x + lx * 0.4, lawn(x, z) + h * 0.55, z + lz * 0.4], [x + lx * 1.4, lawn(x, z) + h, z + lz], 0.04, 0.008)), (_x, y) => ({ mat: blade, tone: 0.86 + 0.3 * clamp((y - 0.56) / h, 0, 1) }), { sway: bend });
  kit.tufts(170, [2.3, 0.8], lawn, (x, z) => cloth(x, z) > 0.08 && flat(x - HILL[0], z - HILL[2]) > 0.98 && !(Math.abs(x + 0.74) < 0.22 && z > 0.2), { mat: "grass", often: 0 });
  const F: Vec3 = [1.72, 0.56, 0.3];
  const clock: Vec3 = [F[0] + 0.04, F[1] + 0.8, F[2]];
  scene.add(together(pole([F[0], F[1] - 0.03, F[2]], [F[0] - 0.02, F[1] + 0.4, F[2]], 0.026), pole([F[0] - 0.02, F[1] + 0.4, F[2]], clock, 0.024)), { mat: blade, tone: 1.1 });
  scene.add(uneven(sphere(...clock, 0.17), 0.05, 16, 6), (_x, y) => ({ mat: white, tone: 0.86 + 0.5 * (y - clock[1]) }));
  for (let i = 0; i < 230; i += 1) { const [u, a] = [1 - (2 * (i + 0.5)) / 230, i * 2.4]; const q = Math.sqrt(1 - u * u); const n: Vec3 = [Math.cos(a) * q, u, Math.sin(a) * q]; scene.disc({ at: [clock[0] + n[0] * 0.21, clock[1] + n[1] * 0.21, clock[2] + n[2] * 0.21], faces: n, r: i % 3 ? 0.026 : 0.018, mat: white, tone: 0.92 + 0.2 * u }); }
  const BUG: Vec3 = [1.24, 0.6, 0.56];
  const RING: Vec3 = [BUG[0] - 0.65 * Math.sin(1), 0.6, BUG[2] - 0.65 * Math.cos(1)];
  const beetle = scene.part({ pivot: RING, axis: [0, 1, 0] });
  const ladybird = new Thing()
    .add(shape((x, y, z) => Math.max((Math.hypot(x / 0.14, (y - 0.03) / 0.13, z / 0.16) - 1) * 0.13, 0.03 - y), [0, 0.09, 0], 0.18), (x, y, z) => (Math.abs(x) < 0.014 || Math.min(...[[0.07, 0.06], [0.08, -0.05], [0.04, -0.01]].map(([u, v]) => Math.hypot(Math.abs(x) - u, z - v))) < 0.026 ? black : { mat: red, tone: y > 0.12 ? 1.12 : 1 }))
    .add(together(ellipsoid(0, 0.07, 0.15, 0.07, 0.055, 0.05), ...[-1, 1].flatMap((s) => [pole([s * 0.03, 0.11, 0.17], [s * 0.06, 0.17, 0.22], 0.011), ...[-0.07, 0.01, 0.08].map((z) => pole([s * 0.08, 0.05, z], [s * 0.17, 0.0, z * 1.4], 0.013))])), black)
    .add(together(sphere(-0.032, 0.09, 0.19, 0.017), sphere(0.032, 0.09, 0.19, 0.017)), white);
  scene.put(ladybird, BUG, { yaw: 1 - Math.PI / 2, part: beetle });

  // ── lamps: glow worms in bottle caps ──
  for (const [x, y, z, power] of [[-1.5, 0.04, 0.44, 0.75], [0.52, 0.06, 0.44, 0.7], [-0.36, -0.6, 0.6, 0.4], [1.9, 0.24, 0.5, 0.3], [-1.82, -0.86, 0.5, 0.35]] as const) {
    scene.add(ellipsoid(x, y, z, 0.05, 0.034, 0.04), kit.mat("lit"), { shadow: false });
    scene.lamp([x, y - 0.05, z + 0.04], { reach: 1.05, power, halo: 0.3 });
  }

  // ── the nursery: eggs in rows, a nurse, a matchbox for a bed ──
  const N: Vec3 = [-1.52, -0.46, 0.42];
  scene.add(uneven(ellipsoid(N[0] - 0.16, N[1] - 0.01, 0.12, 0.42, 0.05, 0.24), 0.03, 9, 4), { mat: blade, tone: 1.1 });
  for (const [x, z] of [[-0.46, 0.04], [-0.28, -0.02], [-0.1, -0.04], [0.08, 0.0], [-0.38, 0.2], [-0.2, 0.17], [-0.02, 0.18]] as const) scene.add(ellipsoid(N[0] + x, N[1] + 0.11, z + 0.02, 0.07, 0.1, 0.07), { mat: white, tone: 1 });
  scene.put(upright().add(together(box(0, 0.445, 0.01, 0.05, 0.03, 0.045, 0.008)), white).add(together(box(0, 0.445, 0.058, 0.026, 0.009, 0.006), box(0, 0.445, 0.058, 0.009, 0.024, 0.006)), red), [N[0] + 0.34, N[1] + 0.01, 0.3], { yaw: -0.5, size: 0.98 });
  const E: Vec3 = [N[0] - 0.12, N[1] + 0.02, 0.56];
  scene.add(shape((x, y, z) => Math.max((Math.hypot((x - E[0]) / 0.115, (y - E[1] - 0.13) / 0.15, (z - E[2]) / 0.115) - 1) * 0.115, y - E[1] - 0.13 - 0.03 * Math.sin(Math.atan2(z - E[2], x - E[0]) * 6)) * 0.8, [E[0], E[1] + 0.1, E[2]], 0.2), white);
  const lid = scene.part({ pivot: [E[0] - 0.1, E[1] + 0.15, E[2]], axis: [0, 0, 1], near: { reach: 0.26, at: E, turn: 0.5, stays: 1 } });
  scene.add(shape((x, y, z) => Math.max((Math.hypot((x - E[0]) / 0.115, (y - E[1] - 0.13) / 0.15, (z - E[2]) / 0.115) - 1) * 0.115, E[1] + 0.135 + 0.03 * Math.sin(Math.atan2(z - E[2], x - E[0]) * 6) - y) * 0.8, [E[0], E[1] + 0.2, E[2]], 0.2), white, { part: lid });
  const baby = scene.part({ pivot: E, shown: [0, 0.2, 0.2] });
  scene.put(upright({ arm: 0.1 }), [E[0], E[1] - 0.02, E[2]], { yaw: 0.2, size: 0.5, part: baby, looks: 0.9 });

  // ── the larder: sugar, seeds and blueberries ──
  const L: Vec3 = [0.52, -0.43, 0.3];
  for (const [x, y, z] of [[-0.36, 0.06, -0.12], [-0.23, 0.06, -0.14], [-0.3, 0.18, -0.13], [-0.1, 0.06, -0.16]] as const) scene.add(box(L[0] + x, L[1] + y, z + 0.1, 0.058, 0.055, 0.058, 0.008), { mat: white, tone: 1.02 });
  for (const [x, y, z] of [[0.12, 0.07, 0.0], [0.26, 0.07, 0.02], [0.19, 0.18, 0.0], [0.38, 0.07, 0.12]] as const) scene.add(sphere(L[0] + x, L[1] + y, z + 0.02, 0.078), (px, py) => (Math.hypot(px - L[0] - x, py - L[1] - y - 0.03) < 0.02 ? black : blue));
  for (const [x, z, a] of [[0.3, 0.34, 0.4], [0.4, 0.44, -0.3], [0.18, 0.4, 1.0]] as const) scene.add(turned(ellipsoid(L[0] + x, L[1] + 0.03, z, 0.036, 0.03, 0.07), L[0] + x, z, a), (px, _py, pz) => (fract((px * Math.cos(a) - pz * Math.sin(a)) / 0.05) < 0.5 ? black : cream));

  // ── the mushroom garden, with its own light ──
  const M: Vec3 = [1.66, -1.07, 0.3];
  scene.add(uneven(ellipsoid(M[0], M[1] - 0.02, 0.26, 0.48, 0.05, 0.4), 0.03, 9, 8), { mat: soil, tone: 0.8 });
  const caps = [kit.mat("cap blue", { surface: "water", gain: 1.1, glow: 0.7, group: 1 }), kit.mat("cap pink", { surface: "bloom", gain: 1.05, glow: 0.7, group: 1 })];
  for (const [i, [x, z, h, r]] of ([[-0.36, 0.12, 0.3, 0.11], [-0.14, 0.02, 0.44, 0.15], [0.14, 0.04, 0.34, 0.13], [0.34, 0.16, 0.42, 0.12], [-0.24, 0.4, 0.18, 0.08], [0.02, 0.36, 0.22, 0.09], [0.36, 0.44, 0.16, 0.075]] as const).entries()) {
    scene.add(pole([M[0] + x, M[1], z], [M[0] + x, M[1] + h, z], r * 0.28, r * 0.2), white);
    scene.add(shape((px, py, pz) => Math.max((Math.hypot((px - M[0] - x) / r, (py - M[1] - h) / (r * 0.8), (pz - z) / r) - 1) * r * 0.8, M[1] + h - py), [M[0] + x, M[1] + h, z], r * 1.1), (px, py, pz) => (noise(px * 17 + i, py * 17, pz * 17) > 0.45 ? white : caps[i % 2]));
  }
  scene.lamp([M[0] - 0.05, M[1] + 0.34, 0.5], { reach: 0.95, power: 0.85, group: 1, halo: 0.42 });
  scene.put(upright().add(together(cylinder(0, 0.44, 0.005, 0.12, 0.012, 0.006), ellipsoid(0, 0.455, 0.0, 0.07, 0.045, 0.07)), gold), [M[0] + 0.16, M[1] + 0.02, 0.6], { yaw: -0.4, size: 0.86 });

  for (const [x, z] of [[1.59, 0.4], [1.58, 0.56], [1.59, 0.72], [1.87, 0.5], [1.88, 0.7]] as const) scene.add(uneven(ellipsoid(x, -0.18, z, 0.06, 0.05, 0.08), 0.015, 14, x * 9 + z), { mat: kit.mat("stone"), tone: 1.1 });

  // ── the bedroom: an ant in a leaf ──
  const H: Vec3 = [1.72, 0.0, 0.42];
  const hammock = scene.part({ pivot: [H[0], H[1] + 0.24, H[2]], axis: [1, 0, 0], near: { reach: 0.36, turn: 0.2 } });
  scene.add(shape((x, y, z) => { const u = (x - H[0]) / 0.3; return Math.max(Math.abs(y - H[1] + 0.06 - 0.15 * u * u - 1.4 * (z - H[2]) ** 2) - 0.018, Math.abs(u) - 1, Math.abs(z - H[2]) - 0.13 * Math.sqrt(Math.max(0, 1 - u * u)) - 0.03) * 0.7; }, H, 0.36), (x) => ({ mat: kit.mat("bed", { surface: "grass", gain: 1.1, glow: 0.5 }), tone: Math.abs(fract((x - H[0]) / 0.1) - 0.5) < 0.12 ? 1.25 : 0.95 }), { part: hammock });
  scene.put(leaning(upright(), [1, 0, 0], -1.4), [H[0] - 0.2, H[1] + 0.05, H[2] + 0.02], { yaw: Math.PI / 2, size: 0.8, part: hammock });
  for (const s of [-1, 1]) scene.add(pole([H[0] + s * 0.29, H[1] + 0.09, H[2]], [H[0] + s * 0.4, H[1] + 0.2, H[2]], 0.012), { mat: deep, tone: 1.5 });

  // ── the queen: a card for a throne, a crown, two guards ──
  const Q: Vec3 = [-0.36, -1.33, 0.28];
  const heart = (x: number, y: number, r: number) => { const [u, v] = [Math.abs(x) / r, y / r + 0.1]; return Math.pow(u * u + v * v * 1.0 - 0.6, 3) - u * u * v * v * v * 1.5; };
  scene.add(tipped(box(Q[0], Q[1] + 0.42, 0.0, 0.3, 0.4, 0.02, 0.004), [Q[0], Q[1], 0], [1, 0, 0], -0.12), (x, y) => { const [u, v] = [Math.abs(x - Q[0]) - 0.19, y - Q[1] - 0.6]; return heart(u, v, 0.09) < 0 ? red : { mat: white, tone: 0.95 }; });
  scene.add(together(ellipsoid(Q[0], Q[1] + 0.05, 0.2, 0.27, 0.075, 0.2), ...[-1, 1].map((s) => sphere(Q[0] + s * 0.25, Q[1] + 0.05, 0.34, 0.035))), (x) => ({ mat: Math.abs(x - Q[0]) > 0.23 ? gold : pink, tone: 0.95 }));
  const queen = scene.part({ pivot: [Q[0], Q[1] + 0.1, 0.2], axis: [0, 0, 1] });
  const ruler = upright({ arm: 0.05 })
    .add(shape((x, y, z) => Math.max((Math.hypot(x / 0.15, (y - 0.06) / 0.2, (z + 0.02) / 0.13) - 1) * 0.13, z - 0.02 - 1.1 * Math.abs(x), y - 0.23) * 0.8, [0, 0.1, -0.02], 0.24), (x, y, z) => (y < -0.02 || (z > 0 && Math.abs(z - 0.02 - 1.1 * Math.abs(x)) < 0.035) || y > 0.2 ? white : blue))
    .add(shape((x, y, z) => { const a = Math.atan2(z - 0.01, x); return Math.max(Math.abs(flat(x, z - 0.01) - 0.05) - 0.014, 0.42 - y, y - 0.49 - 0.035 * Math.cos(a * 5)) * 0.7; }, [0, 0.47, 0.01], 0.1), gold);
  scene.put(ruler, [Q[0], Q[1] + 0.1, 0.22], { yaw: 0.2, size: 1.02, part: queen, looks: 0.5 });
  const guards = scene.part({ pivot: [Q[0], Q[1], 0.4], axis: [1, 0, 0] });
  for (const s of [-1, 1]) scene.put(upright().add(pole([0.12, 0.02, 0.07], [0.12, 0.56, 0.07], 0.013), { mat: deep, tone: 1.6 }).add(cone(0.12, 0.6, 0.07, 0.03, 0.004, 0.045), white).add(ellipsoid(0, 0.425, 0.005, 0.072, 0.045, 0.068), gold), [Q[0] + s * 0.5, Q[1] + 0.01, 0.4], { yaw: -s * 0.45 + 0.2, size: 0.92, part: guards });

  // ── the coin somebody lost, with earth in front of it ──
  const C: Vec3 = [-1.95, -1.09, 0.2];
  const [coin, shine] = [kit.mat("coin", { surface: "light", gain: 0.7, glow: 0.42 }), kit.mat("coin shine", { surface: "light", gain: 1, glow: 0.78 })];
  scene.add(tipped(cylinder(...C, 0.24, 0.03, 0.008), C, [1, 0, 0], Math.PI / 2 - 0.12), (x, y) => { const [u, v] = [x - C[0], y - C[1]]; const q = flat(u, v); const star = q < 0.15 * (0.62 + 0.38 * Math.cos(Math.atan2(u, v) * 5)); return { mat: star || q > 0.2 ? shine : coin, tone: 1 }; });
  const earth = scene.part({ pivot: C, axis: [0, 0, 1] });
  scene.add(uneven(together(sphere(C[0] - 0.08, C[1] - 0.06, 0.34, 0.17), sphere(C[0] + 0.1, C[1] - 0.12, 0.36, 0.15), sphere(C[0] + 0.05, C[1] + 0.12, 0.32, 0.14)), 0.04, 9, 5), (x, y, z) => ({ mat: soil, tone: 1.15 + 0.2 * noise(x * 11, y * 11, z * 11) }), { part: earth });
  const P: Vec3 = [-1.55, -1.32, 0.64];
  scene.put(upright().add(ellipsoid(0, 0.42, 0.005, 0.082, 0.05, 0.076), gold).add(sphere(0, 0.43, 0.078, 0.02), white), P, { yaw: -1.1, size: 0.95 });
  const HAND: Vec3 = [P[0] - 0.1, P[1] + 0.24, P[2] + 0.07];
  const shovel = scene.part({ pivot: HAND, axis: [0, 0, 1] });
  scene.add(pole([HAND[0] + 0.05, HAND[1] + 0.14, HAND[2]], [HAND[0] - 0.08, HAND[1] - 0.14, HAND[2]], 0.015), { mat: deep, tone: 1.7 }, { part: shovel });
  scene.add(tipped(ellipsoid(HAND[0] - 0.1, HAND[1] - 0.19, HAND[2], 0.045, 0.07, 0.02), [HAND[0] - 0.1, HAND[1] - 0.19, HAND[2]], [0, 0, 1], -0.4), { mat: kit.mat("iron"), tone: 1.5 }, { part: shovel });

  // ── a worm who lives next door ──
  const R: Vec3 = [0.78, -1.2, D];
  scene.add(tipped(ring(R[0], R[1], R[2] + 0.005, 0.145, 0.03), [R[0], R[1], R[2]], [1, 0, 0], Math.PI / 2), { mat: deep, tone: 1.3 });
  scene.add(tipped(cylinder(R[0], R[1], R[2] - 0.01, 0.135, 0.02), [R[0], R[1], R[2] - 0.01], [1, 0, 0], Math.PI / 2), { mat: soil, tone: 0.45 });
  const worm = scene.part({ pivot: [R[0], R[1], R[2] - 0.1], axis: [0, 1, 0], swing: 0.12, beats: 2, shown: [0, 0, 0.3], near: { reach: 0.3, at: [R[0] - 0.04, R[1] + 0.04, R[2] + 0.1], move: [0, 0, 0.16], stays: 1 } });
  const skin = kit.mat("worm", { surface: "bloom", gain: 0.95, glow: 0.4 });
  scene.add(melted(0.03, ...Array.from({ length: 7 }, (_, i) => sphere(R[0] - 0.012 * i, R[1] + 0.02 * Math.max(0, i - 3), R[2] - 0.3 + i * 0.075, 0.1))), (_x, _y, z) => ({ mat: skin, tone: fract((z + 4) / 0.075) < 0.3 ? 0.78 : 1.05 }), { part: worm });
  for (const s of [-1, 1]) { scene.add(sphere(R[0] - 0.072 + s * 0.045, R[1] + 0.12, R[2] + 0.225, 0.036), white, { part: worm }); scene.add(sphere(R[0] - 0.072 + s * 0.043, R[1] + 0.115, R[2] + 0.255, 0.016), black, { part: worm }); }

  // ── what flies when something is touched ──
  const seeds = burstOf(scene, { speed: 0.9, gravity: -0.12, seconds: 4 }, Array.from({ length: 120 }, (_, i) => { const [u, a] = [1 - (2 * (i + 0.5)) / 120, i * 2.4]; const q = Math.sqrt(1 - u * u); const n: Vec3 = [Math.cos(a) * q, u, Math.sin(a) * q]; return { at: [clock[0] + n[0] * 0.23, clock[1] + n[1] * 0.23, clock[2] + n[2] * 0.23] as Vec3, faces: [0.75 + n[0] * 0.3, 0.35 + n[1] * 0.35, n[2] * 0.4 + 0.1] as Vec3, r: 0.026, mat: white, start: 0.5 * (1 - (n[0] + 1) / 2) }; }));
  const crumbs = scene.burst({ at: [C[0] + 0.12, C[1] - 0.12, 0.5], count: 46, mat: [soil, deep], r: 0.032, speed: 1.0, gravity: 2.4, seconds: 0.8, spread: 0.8, wide: 0.06, way: [0.5, 1, 0.4] });
  const shell = scene.burst({ at: [E[0], E[1] + 0.18, E[2]], count: 26, mat: white, r: 0.022, speed: 0.7, gravity: 2.2, seconds: 0.9, spread: 1.1, wide: 0.06, light: [1, 1, 0.5, 0] });
  const cheer = scene.burst({ at: [Q[0], Q[1] + 0.6, 0.4], count: 70, mat: [gold, pink, white], r: 0.024, speed: 0.8, gravity: 1.4, seconds: 1.4, spread: 1.4, wide: 0.12, way: [0, 1, 0.3], light: [1, 1, 0.5, 0] });
  const fizz = scene.burst({ at: [G[0], G[1] + 0.74, G[2]], count: 90, mat: [white, lemon], r: 0.028, speed: 1.15, gravity: 1.5, seconds: 1.4, spread: 0.7, wide: 0.13, light: [1, 1, 0.4, 0.4] });
  const splat = scene.burst({ at: [0.62, -0.36, 0.5], count: 40, mat: [red, soil], r: 0.026, speed: 0.8, gravity: 2.2, seconds: 0.8, spread: 1.1, wide: 0.1 });
  const sleep = burstOf(scene, { speed: 0.02, gravity: -0.09, seconds: 2.4 }, ["1111", "0010", "0100", "1111"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [0, 1].map((k) => ({ at: [H[0] - 0.12 + k * 0.17 + i * 0.026 * (1 - k * 0.25), H[1] + 0.2 + k * 0.05 - j * 0.026 * (1 - k * 0.25), D + 0.08] as Vec3, faces: [0.2, 0.1, 1] as Vec3, r: 0.019 - k * 0.004, mat: white, start: 0.6 * k })) : []))));

  const SLIDE = 9;
  // ── a butterfly from the daisies ──
  flies(scene, butterflyOf(kit, { wings: kit.mat("monarch", { surface: "light", gain: 0.8, glow: 0.55 }), edge: black, spots: white }), [1.55, 1.72, 0.5], { yaw: -0.9, size: 1.6, flaps: 0.9, beats: 30, from: [-2.2, 0.85, 1.15], to: [2.3, 2.1, 1.2], speed: 1.1, strolls: 8 });

  scene.spot("Slide the strawberry down", [S[0], S[1] + 0.12, S[2]], 0.24, act.go(sledge, SLIDE, { move: [0.26, 0.02, 0.02] }), act.go(sledge, SLIDE * 0.24, { move: [1.3, -1.02, 0.02], after: SLIDE * 0.38 }), act.swing(sledge, 0.9, { turn: 0.2 }), act.burst(splat, SLIDE * 0.38 + SLIDE * 0.24 * 0.36), act.hop(scout, 0.5, 0.1, { after: 0.4 }), act.hop(scout, 0.5, 0.1, { after: 1 }));
  scene.spot("Hatch the egg", [E[0], E[1] + 0.14, E[2]], 0.17, act.swing(lid, 0.7, { turn: 0.12 }), act.go(lid, 4.4, { turn: 1.9, move: [-0.03, 0.02, 0], after: 0.6 }), act.go(baby, 4.4, { move: [0, 0.13, 0.02], after: 0.7 }), act.burst(shell, 0.7), act.hop(baby, 0.4, 0.04, { after: 2.6 }), act.hop(baby, 0.4, 0.04, { after: 3.1 }));
  scene.spot("Greet the queen", [Q[0], Q[1] + 0.42, 0.36], 0.3, act.swing(queen, 1.8, { turn: 0.16 }), act.hop(queen, 0.6, 0.07, { after: 1.8 }), act.hop(guards, 1.5, 0, { turn: 0.5, after: 0.1 }), act.burst(cheer, 1.7));
  scene.spot("Dig out or bury the coin", [C[0] + 0.06, C[1] - 0.02, 0.4], 0.26, ...[0, 0.55, 1.1].flatMap((t) => [act.hop(shovel, 0.5, 0.02, { turn: 0.9, after: t }), act.burst(crumbs, t * 1.0 + 0.2)]).filter((_, i) => i !== 3), act.flip(earth, 1.5, { move: [0, -0.1, -1.0], after: 0.25 }));
  scene.spot("Switch the glowing mushrooms", [M[0] - 0.1, M[1] + 0.36, 0.3], 0.32, act.lamps(1));
  scene.spot("Rock the hammock", [H[0], H[1] + 0.02, H[2]], 0.24, act.swing(hammock, 3.4, { turn: 0.45 }), act.burst(sleep, 0.2), act.burst(sleep, 2.7));
  scene.spot("Call the worm out", [R[0] - 0.04, R[1] + 0.04, R[2] + 0.1], 0.17, act.go(worm, 3.6, { move: [0, 0, 0.26] }), act.swing(worm, 2.2, { turn: 0.5, after: 1.0 }));
  scene.spot("March the ants round the hill", [HILL[0], 0.86, HILL[2] + 0.4], 0.36, act.spin(parade, 5, 1), act.go(scout, 5, { move: [0, 0.3, 0] }), act.swing(scout, 2, { move: [0.03, 0, 0], after: 1.6 }));
  scene.spot("Blow the dandelion", [clock[0], clock[1], clock[2]], 0.25, act.burst(seeds));
  scene.spot("Fly the ladybird round", [BUG[0], BUG[1] + 0.08, BUG[2]], 0.18, act.spin(beetle, 5, -1, { move: [0, 0.8, 0] }));
  scene.spot("Fizz the lemonade", [G[0], G[1] + 0.5, G[2]], 0.28, act.burst(fizz), act.burst(fizz, 1.6));
  scene.spot("Make the cake jump", [CAKE[0], CAKE[1] + 0.3, CAKE[2]], 0.4, act.hop(cake, 0.5, 0.2), act.hop(cherry, 1.0, 0.62, { turn: 6.283 }), act.swing(cake, 1.2, { turn: 0.1, after: 0.5 }), act.swing(cherry, 1.0, { move: [0.03, 0, 0], after: 1.0 }));
  return scene;
}
