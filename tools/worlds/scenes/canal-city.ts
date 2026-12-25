import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, person } from "../extras";
import { leaper } from "../animals";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, gable, melted, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function canalCity(): Scene {
  const scene = new Scene("canal-city", "Canal city", { rock: "#B9A9B4", grass: "#4FA06A", wall: "#FFEBCF", roof: "#D65C3C", wood: "#7C4A36", water: "#2B97AE", light: "#FFC95E", pine: "#2F7F70", cloth: "#E8433F", bloom: "#F2849C", metal: "#F2AE4A", snow: "#FFFFFF" });
  scene.about = "A gondola, a bell tower, washing between the houses, and a mask on a balcony.";
  scene.words = "venice italy italian carnival water boat bird";
  scene.view = { yaw: 0.5, pitch: 0.3, distance: 17.4, target: [0, 0.62, 0] };
  scene.light = "dusk";
  scene.headroom = 0.16;
  scene.sky = skyLike("soft-lilac-hour", { stops: ["#40307A", "#8656A6", "#DB7FA8", "#F8B98C", "#FFE6B8"] });
  const kit = new Kit(scene, 1797);
  const [stone, trim, brick, green, dark, water, white, red, lit, gold, rose, ochre, cream] = [kit.mat("stone"), kit.mat("trim"), kit.mat("roof"), kit.mat("pine"), kit.mat("night glass", { surface: "water", gain: 0.42 }), kit.mat("water"), kit.mat("white"), kit.mat("cloth"), kit.mat("lit2"), kit.mat("brass"), kit.mat("bloom"), kit.mat("metal"), kit.mat("wall")];

  // ── the water, with the houses in it, and the quays ──
  const [W, D, WY, QY] = [2.36, 1.66, 0.1, 0.3];
  const homes: { x: number; w: number; h: number; face: number; cols: number; roof: number }[] = [
    { x: -1.29, w: 0.31, h: 1.78, face: ochre, cols: 2, roof: 0.26 },
    { x: -0.66, w: 0.31, h: 1.5, face: rose, cols: 2, roof: 0.3 },
    { x: 0.77, w: 0.33, h: 1.62, face: brick, cols: 2, roof: 0.24 },
    { x: 1.4, w: 0.3, h: 1.36, face: cream, cols: 2, roof: 0.3 },
    { x: 2.02, w: 0.32, h: 1.7, face: ochre, cols: 2, roof: 0.26 },
  ];
  const [HZ, HD] = [-1.12, 0.5];
  const land = (x: number, z: number) => Math.min(Math.max(z + 0.56, Math.min(x + 0.34, 0.42 - x)), 1.16 - x);
  const outline = (x: number, z: number) => Math.max(Math.abs(x) - W, Math.abs(z) - D);
  scene.add(shape((x, y, z) => Math.max(outline(x, z), 0.02 - land(x, z), y - WY - 0.05, WY - 0.24 - y), [0, WY, 0], 3), (x, _y, z, _nx, ny) => {
    if (ny < -0.2) return null;
    if (ny < 0.5) return { mat: water, tone: 1.15 };
    const near = land(x, z);
    const over = homes.find((h) => Math.abs(x - h.x) < h.w);
    const far = clamp((z + 0.56) / 1.25, 0, 1);
    const wave = noise(x * 1.6, 3, z * 11) + 0.5 * noise(x * 4, 5, z * 19);
    if (over && x < 1.14 && z > -0.56 && far < 1) {
      const u = Math.abs(Math.abs(x - over.x) - over.w / 2);
      if (u < 0.06 && wave > -0.4 + far * 0.8) return { mat: lit, tone: 0.75 };
      if (wave > -0.28 + far * 0.95) return { mat: over.face, tone: 0.62 };
    }
    return { mat: water, tone: 0.82 + 0.26 * clamp(1 - near / 0.2, 0, 1) + 0.12 * noise(x * 1.3, 1, z * 3) };
  }, { moves: DISC.wave, shadow: false });
  scene.add(shape((x, y, z) => Math.max(outline(x, z) + 0.02, 0.02 - land(x, z), y - WY + 0.07, -0.58 - 0.06 * noise(x * 2, 1, z * 2) - y), [0, -0.2, 0], 3), (x, y, z, _nx, ny) => (ny > 0.5 ? null : { mat: water, tone: 0.8 - 0.5 * clamp((WY - y) / 0.7, 0, 1) + 0.07 * noise(x * 3, y * 9, z * 3) }), { shadow: false });
  const quay = (x: number, y: number, z: number, _nx: number, ny: number) => {
    if (ny > 0.6) return land(x, z) > -0.09 ? { mat: trim, tone: 1 } : { mat: stone, tone: fract(x / 0.24 + 0.5 * (Math.floor(z / 0.16) % 2)) < 0.12 || fract(z / 0.16) < 0.16 ? 0.72 : 0.92 + 0.14 * shadeOf(Math.floor(x / 0.24 + 0.5 * (Math.floor(z / 0.16) % 2)), Math.floor(z / 0.16)) };
    if (y > QY - 0.07) return { mat: trim, tone: 0.95 };
    if (y < WY + 0.05 && outline(x, z) < -0.04) return { mat: green, tone: 0.8 };
    // Below the bricks stand the wooden piles that carry the city.
    if (y < WY - 0.16) return fract((x + z) / 0.15) < 0.62 ? { mat: kit.mat("wood"), tone: 0.72 + 0.3 * Math.sin(fract((x + z) / 0.15) * 5) + 0.12 * shadeOf(Math.floor((x + z) / 0.15)) } : { mat: dark, tone: 0.7 };
    if (y < WY - 0.1) return { mat: trim, tone: 0.72 };
    return { mat: brick, tone: fract(y / 0.075) < 0.2 || fract((x + z) / 0.17 + 0.5 * (Math.floor(y / 0.075) % 2)) < 0.12 ? 0.5 : 0.72 + 0.1 * shadeOf(Math.floor((x + z) / 0.17), Math.floor(y / 0.075)) };
  };
  scene.add(shape((x, y, z) => Math.max(outline(x, z), land(x, z), y - QY, -0.62 - 0.06 * noise(x * 2, 1, z * 2) - y) * 0.9, [0, -0.16, 0], 3), quay);

  // ── the houses ──
  const arch = (u: number, v: number, a: number, b: number) => (v < b ? Math.max(Math.abs(u) - a, -v) : flat(u, (v - b) * 0.82) - a);
  const facade = (u: number, v: number, w: number, h: number, cols: number, face: number, seed: number, skip = -1) => {
    for (let r = 0; r * 0.5 + 1.0 < h + 0.06; r += 1)
      for (let c = 0; c < cols; c += 1) {
        if (r * cols + c === skip) continue;
        const [du, dv] = [u - (c - (cols - 1) / 2) * ((2 * w) / cols), v - 0.6 - r * 0.5];
        const pane = arch(du, dv, 0.07, 0.17);
        if (pane < 0) return Math.abs(du) < 0.012 || Math.abs(dv - 0.13) < 0.013 ? { mat: trim, tone: 0.8 } : shadeOf(seed * 7 + r * 3, c) < 0.72 ? { mat: lit, tone: 1 } : { mat: dark, tone: 1 };
        if (pane < 0.034) return { mat: trim, tone: 1.05 };
        if (Math.abs(du) < 0.152 && dv > 0 && dv < 0.24) return { mat: green, tone: fract(dv / 0.055) < 0.35 ? 0.75 : 1.1 };
      }
    if (Math.abs(v - 0.5) < 0.024 || v > h - 0.05) return { mat: trim, tone: 0.98 };
    if (Math.abs(u) > w - 0.045 && fract(v / 0.17) < 0.55) return { mat: trim, tone: 0.9 };
    return { mat: face, tone: 0.94 + 0.12 * noise(u * 5, v * 5, seed) - 0.24 * clamp(0.2 - v, 0, 0.2) };
  };
  for (const [i, o] of homes.entries()) {
    const gate = i < 3 ? arch.bind(null) : null;
    const hole = i === 1 ? box(o.x, QY + 1.24, HZ + HD, 0.13, 0.17, 0.2) : null;
    const walls = box(o.x, QY + o.h / 2, HZ, o.w, o.h / 2, HD, 0.006);
    scene.add(hole ? without(walls, hole) : walls, (x, y, z, nx, _ny, nz) => {
      const v = y - QY;
      if (nz > 0.5 && z > HZ) {
        const u = x - o.x;
        const door = gate ? arch(u, v, 0.1, 0.22) : arch(u - 0.1, v, 0.085, 0.24);
        if (door < 0) return { mat: gate ? dark : green, tone: fract(u / 0.06) < 0.2 ? 0.8 : 1 };
        if (door < 0.035) return { mat: trim, tone: 1.05 };
        return i === 1 && Math.abs(u) < 0.31 && Math.abs(v - 1.22) < 0.25 ? { mat: Math.abs(Math.max(Math.abs(u) - 0.14, Math.abs(v - 1.24) - 0.18)) < 0.03 ? trim : o.face, tone: 1 } : facade(u, v, o.w, o.h, o.cols, o.face, i);
      }
      if (nx > 0.5) return facade(z - HZ, v, HD, o.h, 2, o.face, i + 9);
      return { mat: o.face, tone: 0.9 };
    });
    scene.add(box(o.x, QY + o.h + 0.02, HZ, o.w + 0.05, 0.028, HD + 0.06, 0.006), trim);
    scene.add(gable(o.x, QY + o.h + 0.04, HZ, o.w + 0.05, HD + 0.06, o.roof), (x, y, z, nx) => (Math.abs(nx) > 0.7 ? { mat: o.face, tone: 0.95 } : kit.tiles(brick, flat(z - HZ, y - QY - o.h - 0.04 - o.roof), x)));
    const [cx, cz] = [o.x + (i % 2 ? 0.14 : -0.12), HZ + 0.18];
    scene.add(together(box(cx, QY + o.h + 0.22, cz, 0.05, 0.2, 0.05, 0.006)), { mat: o.face, tone: 0.9 });
    scene.add(cone(cx, QY + o.h + 0.48, cz, 0.055, 0.1, 0.07), { mat: trim, tone: 0.9 });
    if (i !== 1 && i !== 2) scene.lamp([o.x, QY + 0.85, HZ + HD + 0.4], { reach: 0.8, power: 0.35, group: 1, halo: 0 });
  }
  const flowers = (x: number, y: number, z: number, w: number) => {
    scene.add(box(x, y, z, w, 0.03, 0.035, 0.006), { mat: brick, tone: 0.8 });
    for (let k = 0; k < w * 60; k += 1) scene.disc({ at: [x + kit.between(-w, w), y + kit.between(0.03, 0.08), z + kit.between(-0.03, 0.045)], faces: [0.2, 0.6, 0.8], r: 0.026, mat: [rose, red, kit.mat("leaf"), white, kit.mat("leaf")][k % 5], moves: DISC.sway, start: 0.12 });
  };
  for (const [x, y] of [[-1.45, 1.06], [-1.13, 1.56], [0.61, 0.56], [1.25, 1.06], [1.55, 1.06], [1.86, 1.56], [2.18, 1.06]] as const) flowers(x, QY + y - 0.01, HZ + HD + 0.05, 0.12);
  const balcony = (x: number, y: number, w: number) => {
    const z = HZ + HD;
    scene.add(together(box(x, y, z + 0.11, w, 0.025, 0.12, 0.006), box(x, y + 0.22, z + 0.22, w, 0.02, 0.022, 0.004), ...[-1, 1].map((s) => box(x + s * (w - 0.02), y + 0.22, z + 0.12, 0.02, 0.02, 0.1, 0.004)), ...Array.from({ length: 7 }, (_, i) => cylinder(x + ((i - 3) / 3) * (w - 0.03), y + 0.12, z + 0.22, 0.02, 0.1)), ...[-1, 1].map((s) => cone(x + s * w * 0.6, y - 0.06, z + 0.07, 0.01, 0.04, 0.04))), trim);
  };
  balcony(0.77, QY + 1.02, 0.3);

  // ── the tower: brick, an open belfry, a pointed roof ──
  const T: Vec3 = [-2.0, QY, -0.98];
  scene.add(box(T[0], T[1] + 1.0, T[2], 0.27, 1.0, 0.27, 0.006), (x, y, z, nx, _ny, nz) => {
    const [u, v] = [Math.abs(nx) > 0.5 ? z - T[2] : x - T[0], y - T[1]];
    if (nz > 0.5 && arch(u, v, 0.09, 0.24) < 0.03) return arch(u, v, 0.09, 0.24) < 0 ? { mat: green, tone: 0.9 } : trim;
    if (Math.abs(u) < 0.028 && fract((v - 0.2) / 0.5) < 0.3 && v > 0.6) return { mat: dark, tone: 1 };
    if (Math.abs(u) > 0.2 || v > 1.93) return { mat: trim, tone: 0.95 };
    return { mat: brick, tone: (fract(v / 0.08) < 0.18 ? 0.7 : 0.95) * (Math.abs(Math.abs(u) - 0.1) < 0.018 ? 0.8 : 1) };
  });
  const BY = T[1] + 2.0;
  scene.add(together(...[-1, 1].flatMap((a) => [-1, 1].map((b) => box(T[0] + a * 0.215, BY + 0.2, T[2] + b * 0.215, 0.05, 0.2, 0.05, 0.006))), box(T[0], BY + 0.43, T[2], 0.29, 0.045, 0.29, 0.008), box(T[0], BY + 0.02, T[2], 0.29, 0.028, 0.29, 0.006)), trim);
  scene.add(shape((x, y, z) => Math.max((Math.max(Math.abs(x - T[0]), Math.abs(z - T[2])) - 0.27 * clamp((BY + 1.12 - y) / 0.64, 0, 1)) * 0.86, BY + 0.47 - y), [T[0], BY + 0.78, T[2]], 0.48), (x, y, z) => ({ mat: green, tone: Math.min(fract((x - T[0]) / 0.1), fract((z - T[2]) / 0.1)) < 0.1 && y < BY + 0.9 ? 0.8 : 1.12 }));
  scene.add(together(pole([T[0], BY + 1.06, T[2]], [T[0], BY + 1.3, T[2]], 0.014), sphere(T[0], BY + 1.22, T[2], 0.045)), gold);
  const HANG: Vec3 = [T[0], BY + 0.37, T[2]];
  const bell = scene.part({ pivot: HANG, axis: [0, 0, 1], near: { reach: 0.34, at: [T[0], BY + 0.2, T[2]], wakes: true }, swing: 0.32, beats: 7 });
  scene.add(melted(0.02, cone(HANG[0], HANG[1] - 0.14, HANG[2], 0.12, 0.06, 0.09), sphere(HANG[0], HANG[1] - 0.05, HANG[2], 0.06), ring(HANG[0], HANG[1] - 0.23, HANG[2], 0.11, 0.022)), { mat: kit.mat("bell", { surface: "light", gain: 0.95, glow: 0.4 }), tone: 1 }, { part: bell });
  scene.add(sphere(HANG[0], HANG[1] - 0.26, HANG[2], 0.035), kit.mat("iron"), { part: bell });
  const doves = scene.part({ pivot: [T[0], BY - 0.3, T[2]], axis: [0, 1, 0], shown: [0, 1.4, 0.6] });
  for (let i = 0; i < 6; i += 1) { const a = i * 1.047 + 0.2; scene.put(kit.bird("white", "white", "cloth", { flying: true }), [T[0] + Math.sin(a) * 0.16, BY - 0.36 + (i % 3) * 0.05, T[2] + Math.cos(a) * 0.16], { yaw: a + Math.PI / 2, size: 0.5, part: doves }); }
  scene.lamp([T[0], BY + 0.12, T[2] + 0.1], { reach: 0.7, power: 0.6, group: 1, halo: 0.35 });

  // ── washing across the narrow water ──
  const line = scene.part({ pivot: [0.05, QY + 1.28, -0.86], axis: [1, 0, 0], shown: [0, 0, 0.6], swing: 0.3, beats: 9, near: { reach: 0.34, at: [0.05, QY + 1.12, -0.86], wakes: true } });
  const LY = QY + 1.28;
  const LZ = -0.86;
  for (let x = -0.36; x < 0.46; x += 0.02) scene.disc({ at: [x, LY - 0.05 * (1 - ((x - 0.05) / 0.41) ** 2), LZ], faces: [0, 0.3, 1], r: 0.014, mat: kit.mat("wood"), tone: 1.4 });
  const shirt = (x: number, y: number) => together(box(x, y - 0.12, LZ, 0.06, 0.1, 0.018, 0.005), capsule([x - 0.05, y - 0.05, LZ], [x - 0.11, y - 0.12, LZ], 0.03), capsule([x + 0.05, y - 0.05, LZ], [x + 0.11, y - 0.12, LZ], 0.03));
  scene.add(shirt(-0.2, LY - 0.03), (_x, y) => ({ mat: fract(y / 0.075) < 0.5 ? red : white, tone: 1 }), { part: line });
  scene.add(box(0.05, LY - 0.18, LZ, 0.09, 0.13, 0.018, 0.004), { mat: white, tone: 1 }, { part: line });
  scene.add(shirt(0.3, LY - 0.03), kit.mat("shirt", { surface: "light", gain: 0.95 }), { part: line });

  // ── a bridge, with a violinist on it ──
  const B: Vec3 = [0.04, QY, -0.62];
  const crown = (x: number) => QY + 0.26 * (1 - ((x - B[0]) / 0.62) ** 2);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - B[0]) - 0.62, Math.abs(z - B[2]) - 0.17, y - crown(x), 0.33 - flat((x - B[0]) * 0.86, y - WY + 0.02), WY + 0.02 - y) * 0.8, [B[0], QY, B[2]], 0.75), (x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: stone, tone: fract(x / 0.12) < 0.16 ? 0.72 : 0.98 } : Math.abs(flat((x - B[0]) * 0.86, y - WY + 0.02) - 0.37) < 0.045 ? { mat: trim, tone: fract(Math.atan2(y - WY, x - B[0]) / 0.26) < 0.14 ? 0.75 : 1.05 } : { mat: brick, tone: fract(y / 0.075) < 0.2 ? 0.72 : 0.98 }));
  for (const s of [-1, 1]) scene.add(together(shape((x, y, z) => Math.max(Math.abs(x - B[0]) - 0.62, Math.abs(y - crown(x) - 0.19) - 0.022, Math.abs(z - B[2] - s * 0.16) - 0.024) * 0.8, [B[0], QY + 0.32, B[2] + s * 0.16], 0.66), ...Array.from({ length: 9 }, (_, i) => { const x = B[0] + (i - 4) * 0.145; return cylinder(x, crown(x) + 0.09, B[2] + s * 0.16, 0.019, 0.1); })), trim);
  const V: Vec3 = [B[0] + 0.02, crown(B[0]), B[2] + 0.02];
  scene.put(person(kit, { coat: dark, legs: "black", hat: "none" }).add(ellipsoid(0, 0.405, -0.006, 0.062, 0.036, 0.062), kit.mat("black")).add(tipped(together(ellipsoid(0.1, 0.3, 0.075, 0.03, 0.05, 0.022), pole([0.1, 0.34, 0.075], [0.1, 0.44, 0.075], 0.011)), [0.1, 0.3, 0.075], [0, 0, 1], -0.9), kit.mat("violin", { surface: "roof", gain: 1.1, glow: 0.3 })), V, { yaw: 0.35, size: 0.98 });
  const bow = scene.part({ pivot: [V[0] + 0.1, V[1] + 0.32, V[2] + 0.1], axis: [0, 0, 1], swing: 0.16, beats: 15, near: { reach: 0.32, at: [V[0], V[1] + 0.26, V[2]], wakes: true } });
  scene.add(pole([V[0] - 0.06, V[1] + 0.27, V[2] + 0.12], [V[0] + 0.2, V[1] + 0.35, V[2] + 0.1], 0.012), white, { part: bow });

  // ── the gondola ──
  const hull = kit.mat("hull", { surface: "water", gain: 0.36 });
  const [GA, GB] = [0.72, 0.13];
  const rimOf = (z: number) => 0.085 + 0.26 * Math.pow(Math.abs(z) / GA, 3);
  const gondola = new Thing()
    .add(shape((x, y, z) => { const wide = GB * (1 - Math.pow(Math.abs(z) / GA, 2.2)) * (0.72 + 0.28 * clamp((y + 0.04) / 0.12, 0, 1)); const floor = -0.05 + 0.24 * Math.pow(Math.abs(z) / GA, 3); return Math.max((Math.abs(x) - wide - 0.012) * 0.8, y - rimOf(z), floor - y, 0.022 - Math.max(Math.abs(x) - wide + 0.028, 0.05 - y, Math.abs(z) - GA * 0.78) - 0.02) * 0.8; }, [0, 0.1, 0], GA * 1.05), (x, y, z) => (rimOf(z) - y < 0.03 ? { mat: gold, tone: 1 } : Math.abs(x) < GB * 0.7 && y < 0.075 && Math.abs(z) < 0.4 ? { mat: red, tone: 0.9 } : { mat: hull, tone: 1 }))
    .add(together(pole([0, 0.3, GA - 0.03], [0, 0.44, GA + 0.03], 0.024), ...[0, 1, 2].map((k) => pole([0, 0.31 + k * 0.045, GA], [0, 0.31 + k * 0.045, GA + 0.075], 0.012)), sphere(0, 0.45, GA + 0.02, 0.026)), { mat: white, tone: 0.95 })
    .add(pole([0, 0.28, -GA + 0.04], [0, 0.42, -GA - 0.02], 0.02), gold)
    .add(together(box(0, 0.11, -0.12, 0.1, 0.03, 0.07, 0.012), box(0, 0.2, -0.2, 0.1, 0.09, 0.022, 0.012)), red);
  gondola.with(person(kit, { coat: "bloom", legs: "wall", hat: "none", sits: true }).add(ellipsoid(0, 0.265, -0.012, 0.064, 0.055, 0.06), kit.mat("wood")), [-0.052, 0.1, -0.12], 0.2, 0.92);
  gondola.with(person(kit, { coat: "leaf", legs: "dark", hat: "none", sits: true }).add(ellipsoid(0, 0.275, -0.012, 0.062, 0.036, 0.06), kit.mat("black")), [0.052, 0.1, -0.12], -0.2, 0.92);
  gondola.with(person(kit, { coat: "white", legs: "black", hat: "straw", hatMat: "brass" }).add(ring(0, 0.2, 0, 0.075, 0.016), red).add(ring(0, 0.27, 0, 0.06, 0.014), red).add(ring(0, 0.415, 0, 0.062, 0.014), red), [0, 0.14, -0.5], 0, 0.98);
  const G: Vec3 = [-1.55, WY + 0.06, 0.62];
  // The gondolier rows to whoever points.
  const rows = scene.follower({ home: G, front: [1, 0, 0], from: [-1.7, G[1], 0.57], to: [-0.28, G[1], 0.88], speed: 0.8, strolls: 11 });
  const boat = scene.part({ pivot: G, axis: [1, 0, 0], swing: 0.03, move: [0, 0.012, 0], beats: 3, with: { who: rows } });
  scene.put(gondola, G, { yaw: Math.PI / 2, part: boat });
  const oar = scene.part({ pivot: [G[0] - 0.5, G[1] + 0.3, G[2] + 0.1], axis: [0, 1, 0], swing: 0.3, with: { who: rows, pace: 9 } });
  scene.add(together(pole([G[0] - 0.56, G[1] + 0.52, G[2] + 0.06], [G[0] - 0.36, G[1] - 0.02, G[2] + 0.26], 0.014), tipped(box(G[0] - 0.35, G[1] - 0.02, G[2] + 0.27, 0.035, 0.07, 0.014, 0.005), [G[0] - 0.35, G[1], G[2] + 0.27], [1, 0, 0], -0.4)), { mat: kit.mat("wood"), tone: 1.5 }, { part: oar });

  // ── striped poles, a fruit boat, a paper boat, a fish ──
  const post = (x: number, z: number, h: number, m: number) => { scene.add(pole([x, WY - 0.05, z], [x + 0.012, WY + h, z], 0.034), (px, y, pz) => (fract((y + (0.05 * Math.atan2(pz - z, px - x)) / 1.57) / 0.17) < 0.5 ? m : white)); scene.add(sphere(x + 0.012, WY + h + 0.03, z, 0.044), gold); };
  for (const [x, z, h, m] of [[-1.5, -0.36, 0.72, red], [-1.08, -0.4, 0.62, red], [-0.5, -0.4, 0.66, green], [0.6, -0.4, 0.7, red], [0.98, -0.36, 0.6, red], [1.02, 1.42, 0.62, green], [1.03, 0.98, 0.7, green]] as const) post(x, z, h, m);
  const F: Vec3 = [0.72, WY + 0.05, 1.24];
  const barge = scene.part({ pivot: F, axis: [0, 0, 1], swing: 0.03, move: [0, 0.012, 0], beats: 2, near: { reach: 0.4, at: [F[0], F[1] + 0.15, F[2]], turn: 0.1 } });
  scene.put(kit.boat(0.86, { hull: "pine", stripe: "wall", oars: false }), F, { yaw: 0.5, part: barge });
  const inBoat = (x: number, y: number, z: number): Vec3 => [F[0] + x * Math.cos(0.5) + z * Math.sin(0.5), F[1] + y, F[2] - x * Math.sin(0.5) + z * Math.cos(0.5)];
  for (const [x, y, z, r, m] of [[-0.07, 0.13, 0.12, 0.06, ochre], [0.05, 0.13, 0.14, 0.06, ochre], [-0.01, 0.2, 0.13, 0.056, ochre], [0.07, 0.13, 0.02, 0.056, red], [-0.06, 0.13, 0.0, 0.056, red], [0.0, 0.19, 0.02, 0.054, red], [-0.02, 0.15, -0.16, 0.085, kit.mat("leaf")], [0.08, 0.14, -0.2, 0.07, kit.mat("leaf")]] as const) scene.add(sphere(...inBoat(x, y, z), r), { mat: m, tone: 1.05 }, { part: barge });
  const orange = scene.part({ pivot: inBoat(0.02, 0.27, 0.09), axis: [0, 0, 1] });
  scene.add(sphere(...inBoat(0.02, 0.27, 0.09), 0.058), { mat: ochre, tone: 1.15 }, { part: orange });
  const N: Vec3 = [0.04, WY + 0.05, -1.36];
  const folded = scene.part({ pivot: N, axis: [0, 0, 1], shown: [0, 0, 1.5] });
  scene.add(together(shape((x, y, z) => { const v = y - N[1]; const w = 0.045 + 0.05 * clamp(v / 0.1, 0, 1); return Math.max((Math.abs(x - N[0]) - w * (1 - Math.pow(Math.abs(z - N[2]) / 0.2, 2))) * 0.8, -v, v - 0.05 - 0.09 * Math.pow(Math.abs(z - N[2]) / 0.2, 2)); }, [N[0], N[1] + 0.06, N[2]], 0.24), shape((x, y, z) => Math.max((Math.abs(z - N[2]) - 0.1 * clamp(1 - (y - N[1]) / 0.2, 0, 1)) * 0.85, Math.abs(x - N[0]) - 0.026, N[1] - y), [N[0], N[1] + 0.1, N[2]], 0.15)), { mat: kit.mat("paper", { surface: "snow", gain: 1.05, glow: 0.45 }), tone: 1 }, { part: folded });

  // ── the square: lamps, an ice cream cart, a lion on a column ──
  const K: Vec3 = [1.9, QY, 0.5];
  scene.add(box(K[0], K[1] + 0.21, K[2], 0.24, 0.13, 0.14, 0.012), (x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: white, tone: 0.95 } : fract((x - K[0]) / 0.16 + 0.25) < 0.5 && y < K[1] + 0.29 ? rose : white));
  for (const s of [-1, 1]) scene.add(tipped(ring(K[0] + s * 0.14, K[1] + 0.09, K[2] + 0.15, 0.075, 0.02), [K[0] + s * 0.14, K[1] + 0.09, K[2] + 0.15], [1, 0, 0], Math.PI / 2), kit.mat("iron"));
  for (const [i, x] of [-0.15, -0.05, 0.05].entries()) scene.add(ellipsoid(K[0] + x, K[1] + 0.35, K[2] + 0.04, 0.05, 0.034, 0.06), { mat: [rose, kit.mat("leaf"), kit.mat("wood")][i], tone: 1.15 });
  scene.add(pole([K[0], K[1] + 0.3, K[2] - 0.1], [K[0], K[1] + 0.92, K[2] - 0.1], 0.018), white);
  scene.add(shape((x, y, z) => { const [u, v] = [x - K[0], z - K[2] + 0.06]; const q = flat(u, v); return Math.max(Math.abs(y - K[1] - 0.96 + 0.34 * q * q * 1.8) - 0.02, q - 0.38 + 0.018 * Math.cos(Math.atan2(v, u) * 16)) * 0.8; }, [K[0], K[1] + 0.9, K[2] - 0.06], 0.42), (x, _y, z) => (fract((Math.atan2(z - K[2] + 0.06, x - K[0]) / 6.283) * 8) < 0.5 ? red : white));
  scene.put(person(kit, { coat: "white", legs: "dark", hat: "cap", hatMat: "white" }), [K[0] + 0.06, K[1], K[2] - 0.24], { yaw: 0.2, size: 0.98, looks: 0.8 });
  const C: Vec3 = [K[0] - 0.44, K[1], K[2] + 0.22];
  scene.put(person(kit, { coat: "cloth", legs: "water", hat: "cap", hatMat: "cloth" }), C, { yaw: 1.3, size: 0.82, looks: 0.5 });
  const CONE: Vec3 = [C[0] + 0.14, C[1] + 0.32, C[2] + 0.05];
  scene.add(cone(CONE[0], CONE[1], CONE[2], 0.008, 0.046, 0.07), { mat: ochre, tone: 1.05 });
  const scoops = [rose, kit.mat("leaf"), kit.mat("wood")].map((mat, i) => { const part = scene.part({ pivot: [CONE[0], CONE[1] + 0.1, CONE[2]], shown: [-0.2, 0.2, 0] }); scene.add(sphere(K[0] - 0.15 + i * 0.1, K[1] + 0.37, K[2] + 0.04, 0.046), { mat, tone: 1.2 }, { part }); return part; });
  const L: Vec3 = [1.42, QY, 1.4];
  scene.add(together(box(L[0], L[1] + 0.03, L[2], 0.17, 0.03, 0.17, 0.008), box(L[0], L[1] + 0.13, L[2], 0.12, 0.1, 0.12, 0.012), box(L[0], L[1] + 0.24, L[2], 0.15, 0.025, 0.15, 0.008)), trim);
  const lion = beast(kit, { coat: gold, long: 0.15, wide: 0.075, deep: 0.075, legs: 0.09, neck: [0.07, 0.07], head: 0.085, snout: gold, tail: "long", ears: "none", thick: 0.028 }).add(ellipsoid(0, 0.255, 0.13, 0.105, 0.105, 0.05), { mat: gold, tone: 0.7 }).add(capsule([-0.05, 0.02, 0.17], [-0.05, 0.1, 0.13], 0.026), gold).add(capsule([0.05, 0.02, 0.17], [0.05, 0.1, 0.13], 0.026), gold);
  scene.put(lion, [L[0], L[1] + 0.265, L[2]], { yaw: 0.75, size: 1.1 });
  for (const [x, z] of [[1.3, -0.1], [2.2, -0.36], [-1.72, -0.68]] as const) scene.put(kit.lampPost(0.8, { lit: "lit", post: "iron", reach: 1.3, power: 0.9 }), [x, QY, z]);
  for (const [x, z, yaw] of [[1.8, 1.05, 0.6], [1.98, 1.2, -0.8], [2.1, 0.98, 2.2]] as const) scene.put(kit.bird("stone", "white", "brass"), [x, QY, z], { yaw, size: 0.8 });

  // ── who lives here: a singer behind her shutters, a mask on the balcony ──
  const face = kit.mat("face", { surface: "wall", gain: 1.05, glow: 0.5 });
  const S: Vec3 = [-0.66, QY + 1.08, HZ + HD - 0.12];
  scene.add(box(S[0], S[1] + 0.16, S[2] - 0.08, 0.14, 0.18, 0.012), { mat: lit, tone: 0.9 }, { shadow: false });
  scene.put(person(kit, { coat: kit.mat("gown", { surface: "cloth", gain: 1.05, glow: 0.4 }), skin: face, hat: "none", wave: true }).add(ellipsoid(0, 0.4, -0.012, 0.07, 0.06, 0.062), kit.mat("hair", { surface: "wood", gain: 1, glow: 0.3 })), [S[0], S[1] - 0.14, S[2]], { yaw: 0.25, size: 0.92 });
  const leaves = [-1, 1].map((s) => {
    const hinge: Vec3 = [S[0] + s * 0.14, S[1] + 0.16, HZ + HD + 0.02];
    const part = scene.part({ pivot: hinge, axis: [0, 1, 0], shown: [s * 0.1, 0, 0.1], near: { reach: 0.26, at: [S[0], S[1] + 0.16, S[2]], turn: s * 0.5, stays: 1 } });
    scene.add(box(S[0] + s * 0.07, S[1] + 0.16, HZ + HD + 0.02, 0.068, 0.175, 0.016, 0.004), (_x, y) => ({ mat: green, tone: fract(y / 0.06) < 0.35 ? 0.8 : 1.15 }), { part });
    return part;
  });
  flowers(S[0], S[1] - 0.05, HZ + HD + 0.07, 0.17);
  const M: Vec3 = [0.77, QY + 1.045, HZ + HD + 0.11];
  const mask = scene.part({ pivot: M, axis: [0, 0, 1], near: { reach: 0.28, at: [M[0], M[1] + 0.26, M[2]], move: [0, 0.04, 0.03], turn: 0.16 } });
  scene.put(person(kit, { coat: "cloth", legs: "black", skin: face, hat: "none", wave: true }).add(melted(0.02, ellipsoid(0, 0.432, -0.01, 0.085, 0.018, 0.05), ellipsoid(0, 0.455, -0.01, 0.055, 0.042, 0.045)), kit.mat("black")).add(tipped(cone(0, 0.36, 0.1, 0.022, 0.004, 0.05), [0, 0.36, 0.06], [1, 0, 0], Math.PI / 2 + 0.25), gold).add(together(sphere(-0.024, 0.385, 0.055, 0.013), sphere(0.024, 0.385, 0.055, 0.013)), kit.mat("black")).add(ellipsoid(0.05, 0.5, 0, 0.02, 0.05, 0.02), white), M, { yaw: 0.35, size: 1, part: mask });

  // ── what flies when something is touched ──
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const notes = (at: Vec3, mats: number[], count: number) => burstOf(scene, { speed: 0.02, gravity: -0.4, seconds: 2.6 }, Array.from({ length: count }, (_, k) => k).flatMap((k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (k - (count - 1) / 2) * 0.17 + i * 0.027, at[1] + (k % 2) * 0.07 - j * 0.027, at[2]] as Vec3, faces: [0.4, 0.1, 1] as Vec3, r: 0.019, mat: mats[k % mats.length], start: k * 0.35 }] : [])))));
  const [bright, pink] = [kit.mat("glow"), kit.mat("note", { surface: "bloom", gain: 1.1, glow: 0.7 })];
  const [tune, aria] = [notes([V[0] + 0.04, V[1] + 0.62, V[2] + 0.1], [white, bright], 3), notes([S[0], S[1] + 0.42, HZ + HD + 0.16], [pink, white], 3)];
  const paper = scene.burst({ at: [M[0], M[1] + 0.5, M[2] + 0.1], count: 170, mat: [red, bright, pink, white, kit.mat("splash"), kit.mat("leaf")], r: 0.024, speed: 0.95, gravity: 0.75, seconds: 2.8, spread: 1.1, wide: 0.08, way: [0.15, 0.9, 0.7], light: [1, 1, 0.5, 0.5] });
  const wake = scene.burst({ who: rows, at: [G[0] + 0.1, G[1], G[2] + 0.22], count: 50, mat: [kit.mat("splash"), white], r: 0.022, speed: 0.5, gravity: 1.8, seconds: 0.8, spread: 1.2, wide: 0.22 });
  const plop = scene.burst({ at: [F[0] - 0.46, WY + 0.06, F[2] + 0.1], count: 50, mat: [kit.mat("splash"), white], r: 0.024, speed: 0.8, gravity: 2.2, seconds: 0.8, spread: 0.7, wide: 0.05 });
  const J: Vec3 = [-0.35, WY, 0.05];
  const fish = leaper(scene, kit.fish(0.24, "metal", "cloth"), J, 0.3, { yaw: 1.2, size: 1 });
  const splash = scene.burst({ at: [J[0], WY + 0.05, J[2]], count: 60, mat: [kit.mat("splash"), white], r: 0.022, speed: 0.85, gravity: 2.4, seconds: 0.8, spread: 0.9, wide: 0.2 });

  scene.spot("Rock the gondola", { who: rows, at: [G[0] + 0.05, G[1] + 0.24, G[2]] }, 0.36, act.swing({ who: rows, along: [1, 0, 0] }, 3, { turn: 0.26 }), act.swing(oar, 2.4, { turn: 0.7 }), act.burst(wake, 0.1), act.burst(wake, 0.8));
  scene.spot("Ring the bell", [T[0], BY + 0.2, T[2]], 0.3, act.swing(bell, 4.4, { turn: 0.75 }), act.spin(doves, 6, 2, { move: [0, 1.4, 0.35] }));
  scene.spot("Open or close the shutters", [S[0], S[1] + 0.16, HZ + HD + 0.05], 0.2, act.flip(leaves[0], 0.8, { turn: -2.5 }), act.flip(leaves[1], 0.8, { turn: 2.5 }), act.burst(aria, 0.6));
  scene.spot("Throw the confetti", [M[0], M[1] + 0.26, M[2]], 0.24, act.hop(mask, 0.6, 0.08), act.swing(mask, 1.6, { turn: 0.18, after: 0.5 }), act.burst(paper, 0.25));
  scene.spot("Pull in the washing", [0.05, LY - 0.14, LZ], 0.27, act.go(line, 5, { move: [0.84, 0, 0] }), act.swing(line, 0.8, { move: [0, 0.03, 0], after: 0 }));
  scene.spot("Play the violin on the bridge", [V[0], V[1] + 0.26, V[2]], 0.24, ...[0, 0.8, 1.6].map((t) => act.swing(bow, 1.0, { move: [0.09, 0.02, 0], after: t })), act.burst(tune, 0.1));
  scene.spot("Send the paper boat out", [0.04, WY + 0.16, -0.36], 0.18, act.go(folded, 8, { move: [0, 0, 1.75] }), act.swing(folded, 3, { turn: 0.16, after: 1.2 }));
  scene.spot("Make a fish jump", J, 0.22, act.spin(fish, 1.5, 1), act.burst(splash, 0.1));
  scene.spot("Drop an orange overboard", [F[0], F[1] + 0.2, F[2]], 0.32, act.go(orange, 4.4, { move: [-0.5, -0.36, 0.06], turn: 3 }), act.bow(orange, 1.7, [0, 0.42, 0]), act.burst(plop, 1.55), act.swing(barge, 2.4, { turn: 0.14, after: 0.1 }));
  scene.spot("Stack the ice cream", [K[0] - 0.12, K[1] + 0.4, K[2] + 0.06], 0.26, ...scoops.flatMap((p, i) => [act.go(p, 6 - i * 1.1, { move: [CONE[0] - K[0] + 0.15 - i * 0.1, CONE[1] + 0.09 + i * 0.075 - K[1] - 0.37, CONE[2] - K[2] - 0.04], after: i * 0.55 }), act.bow(p, (6 - i * 1.1) * 0.38, [0, 0.3, 0], i * 0.55)]));
  scene.spot("Switch the street lamps", [1.3, QY + 0.7, -0.1], 0.24, act.lamps(0));
  return scene;
}
