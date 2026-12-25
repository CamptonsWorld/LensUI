import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, person, wheel } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { batOf, flies } from "../wings";

export function pumpkinFarm(): Scene {
  const scene = new Scene("pumpkin-farm", "Pumpkin farm", { rock: "#8C7A78", grass: "#A8A24A", wall: "#F6E7C8", roof: "#A83A2C", wood: "#8F5E38", water: "#5E8E9E", light: "#FFC24A", pine: "#5E7A3A", cloth: "#F08024", bloom: "#D9546A", metal: "#8F93A0", snow: "#FFF7EA" });
  scene.about = "A red barn, a scarecrow nobody fears, a catapult, and one pumpkin that has grown far too large.";
  scene.words = "halloween autumn fall october harvest thanksgiving birds hay";
  scene.view = { yaw: -0.36, pitch: 0.34, distance: 17, target: [0, 0.75, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFB54E";
  scene.sky = skyLike("pattern-dot-sun", { stops: ["#3E1628", "#7C2A34", "#C9562E", "#F29A42", "#FFDD98"] });
  const kit = new Kit(scene, 1031);
  const [soil, grass, red, white, wood, orange, green, straw, black, iron, brown] = [kit.mat("tilled", { surface: "wood", gain: 0.92 }), kit.mat("grass"), kit.mat("roof"), kit.mat("wall"), kit.mat("wood"), kit.mat("pumpkin", { surface: "cloth", gain: 1.04, glow: 0.12 }), kit.mat("pine", { gain: 1.15 }), kit.mat("straw", { surface: "light", gain: 0.8 }), kit.mat("black"), kit.mat("iron"), kit.mat("wood", {})];

  // ── fields: ploughed on the left, grass and a lane on the right ──
  const patch = (x: number, z: number) => Math.max(Math.abs(x + 1.15) - 1.35, Math.abs(z - 0.62) - 0.98);
  const lane = (x: number, z: number) => Math.abs(flat(x - 1.35, (z - 0.55) * 1.05) - 0.92) - 0.17;
  const hill = (x: number, z: number) => 0.07 * noise(x * 0.9, 1, z * 0.9) + (patch(x, z) < 0 ? 0.035 * Math.sin(z * 17.5) * clamp(-patch(x, z) / 0.12, 0, 1) : 0);
  const { ground, edge } = kit.island({ r: 3.0, seed: 31, hill, deep: 1.6, paint: (x, z) => (patch(x, z) < 0.02 ? { mat: soil, tone: 0.92 + 0.18 * Math.sin(z * 17.5) + 0.1 * noise(x * 8, 1, z * 8) } : lane(x, z) < 0 ? { mat: kit.mat("soil"), tone: 1.1 + 0.12 * noise(x * 7, 1, z * 7) } : { mat: grass, tone: 0.92 + 0.18 * noise(x * 3, 1, z * 3) }) });
  const on = (x: number, z: number, y = 0): Vec3 => [x, ground(x, z) + y, z];

  // ── the barn: red planks, white crosses, a hay loft and a door that slides ──
  const N: Vec3 = on(0.95, -1.35);
  const [BW, BD, BH, BR] = [0.82, 0.55, 0.78, 0.62];
  const outline = (x: number, y: number) => { const a = Math.abs(x); const roof = a < BW * 0.55 ? BH + BR - (a / (BW * 0.55)) * BR * 0.42 : BH + (1 - (a - BW * 0.55) / (BW * 0.45)) * BR * 0.58; return y - roof; };
  scene.add(without(shape((x, y, z) => Math.max(outline(x - N[0], y - N[1]) * 0.7, Math.abs(x - N[0]) - BW, Math.abs(z - N[2]) - BD, N[1] - 0.15 - y), [N[0], N[1] + 0.65, N[2]], 1.35), box(N[0] - 0.12, N[1] + 0.27, N[2] + BD, 0.27, 0.29, 0.32)), (x, y, z, nx, _ny, nz) => {
    const [u, v] = [x - N[0], y - N[1]];
    if (nz > 0.5 && z > N[2] + BD - 0.1) {
      const loft = Math.max(Math.abs(u) - 0.15, Math.abs(v - 0.98) - 0.13);
      if (Math.abs(loft) < 0.028) return white;
      if (loft < 0) return kit.mat("lit2");
      const door = Math.max(Math.abs(u + 0.12) - 0.31, v - 0.6);
      if (Math.abs(door - 0.0) < 0.028 || Math.abs(outline(u, v) + 0.06) < 0.035 || Math.abs(Math.abs(u) - BW + 0.03) < 0.03) return white;
      return { mat: red, tone: fract((u + 5) / 0.1) < 0.16 ? 0.68 : 1.02 };
    }
    if (Math.abs(nx) > 0.7) return { mat: red, tone: fract((z + 5) / 0.1) < 0.16 ? 0.68 : 0.95 };
    return { mat: red, tone: fract((z + 5) / 0.1) < 0.16 ? 0.7 : 0.95 };
  });
  scene.add(shape((x, y, z) => Math.max(Math.abs(outline(Math.abs(x - N[0]) > BW ? BW : x - N[0], y - N[1] - 0.03) * 0.72) - 0.03, Math.abs(x - N[0]) - BW - 0.07, Math.abs(z - N[2]) - BD - 0.08, N[1] + BH - 0.12 - y) * 0.8, [N[0], N[1] + 1.05, N[2]], 1.35), (x, y) => ({ mat: iron, tone: fract((y + x * 0.4) / 0.11) < 0.2 ? 0.75 : 1.15 }));
  const door = scene.part({ near: { reach: 0.46, at: [N[0] - 0.12, N[1] + 0.3, N[2] + BD], move: [0.16, 0, 0], stays: 1 } });
  scene.add(box(N[0] - 0.12, N[1] + 0.28, N[2] + BD + 0.05, 0.29, 0.29, 0.022, 0.005), (x, y) => { const [u, v] = [x - N[0] + 0.12, y - N[1] - 0.28]; return Math.abs(Math.max(Math.abs(u) - 0.27, Math.abs(v) - 0.27)) < 0.03 || Math.abs(Math.abs(u) - Math.abs(v)) < 0.028 ? white : { mat: red, tone: fract((u + 5) / 0.1) < 0.16 ? 0.72 : 1.05 }; }, { part: door });
  scene.add(capsule([N[0] - 0.5, N[1] + 0.6, N[2] + BD + 0.04], [N[0] + 0.85, N[1] + 0.6, N[2] + BD + 0.04], 0.016), iron);
  const cow = scene.part({ shown: [0, 0, 0.3] });
  scene.put(beast(kit, { coat: "white", long: 0.26, wide: 0.13, deep: 0.13, legs: 0.16, neck: [0.05, 0.12], head: 0.11, snout: "bloom", tail: "long", ears: "side", thick: 0.036, paint: (x, y, z) => ({ mat: noise(x * 6 + 3, y * 6, z * 6) > 0.12 ? black : kit.mat("white"), tone: 1 }) }), [N[0] - 0.1, N[1] - 0.02, N[2] + 0.18], { size: 0.95, part: cow });
  scene.lamp([N[0] - 0.1, N[1] + 0.45, N[2] + BD + 0.3], { reach: 1.1, power: 0.6, group: 1 });
  scene.lamp([N[0], N[1] + 1.0, N[2] + BD + 0.2], { reach: 0.8, power: 0.7, halo: 0.45, group: 1 });

  // ── pumpkins ──
  const pumpkin = (r: number, tall = 0.78, face = false): Thing => {
    const t = new Thing();
    const lobes = (a: number) => 1 - 0.09 * Math.pow(Math.abs(Math.sin(a * 4.5)), 0.6);
    t.add(shape((x, y, z) => { const a = Math.atan2(z, x); const q = flat(x, z) / lobes(a); return (Math.hypot(q, (y - r * tall) / tall) - r) * 0.62 * tall; }, [0, r * tall, 0], r * 1.05), (x, y, z, _nx, _ny, nz) => {
      const a = Math.atan2(z, x);
      if (face && nz > 0.1) {
        const [u, v] = [x / r, (y - r * tall) / (r * tall)];
        const eye = Math.max(Math.abs(Math.abs(u) - 0.34) - 0.17 * clamp((0.5 - v) / 0.32, 0, 1), 0.13 - v, v - 0.5);
        const nose = Math.max(Math.abs(u) - 0.09 * clamp((0.12 - v) / 0.17, 0, 1), -0.05 - v, v - 0.12);
        const smile = Math.max(Math.abs(v + 0.36 - 0.5 * u * u) - 0.13, Math.abs(u) - 0.6);
        const tooth = (Math.abs(u - 0.2) < 0.07 && v > -0.36 + 0.5 * u * u) || (Math.abs(u + 0.16) < 0.07 && v < -0.36 + 0.5 * u * u);
        if (Math.min(eye, nose) < 0 || (smile < 0 && !tooth)) return kit.mat("grin", { surface: "light", gain: 0.95, glow: 1, group: 0, grain: 0.05 });
      }
      return { mat: orange, tone: 0.72 + 0.36 * Math.pow(Math.abs(Math.cos(a * 4.5)), 0.5) };
    });
    t.add(together(capsule([0, r * tall * 1.9, 0], [r * 0.08, r * tall * 2.22, r * 0.03], r * 0.09), ellipsoid(0, r * tall * 1.93, 0, r * 0.2, r * 0.06, r * 0.2)), green);
    return t;
  };
  const row: [number, number, number][] = [[-2.15, 1.05, 0.13], [-1.72, 1.32, 0.16], [-1.2, 1.42, 0.12], [-0.7, 1.32, 0.15], [-0.25, 1.05, 0.12], [-2.2, 0.55, 0.15], [-0.12, 0.5, 0.14], [-2.05, 0.02, 0.12], [-0.4, -0.02, 0.13]];
  for (const [x, z, r] of row) scene.put(pumpkin(r), on(x, z, -0.02), { yaw: x * 9 });
  for (let i = 0; i < 150; i++) { const [x, z] = [kit.between(-2.45, 0.15), kit.between(-0.3, 1.55)]; if (flat(x + 1.2, z - 0.5) < 0.6 || patch(x, z) > -0.02) continue; scene.disc({ at: on(x, z, kit.between(0.03, 0.09)), faces: [kit.between(-0.5, 0.5), 1, kit.between(0, 0.6)], r: kit.between(0.04, 0.065), mat: green, moves: DISC.sway, tone: kit.between(0.75, 1.15) }); }
  const J: Vec3 = on(-1.2, 0.48);
  const giant = scene.part({ pivot: [J[0], J[1], J[2]], axis: [0, 0, 1] });
  scene.put(pumpkin(0.52, 0.8, true), J, { yaw: -0.36, part: giant });
  scene.lamp([J[0] - 0.22, J[1] + 0.35, J[2] + 0.75], { reach: 1.35, power: 0.6, halo: 0.45 });
  scene.put(kit.cat(kit.mat("night cat", { surface: "rock", gain: 0.34 })), [J[0] - 0.24, J[1] + 0.76, J[2] + 0.04], { yaw: -0.5, size: 0.9, part: giant });

  // ── corn, a scarecrow, crows ──
  for (let i = 0; i < 34; i++) {
    const [x, z] = [-2.25 + (i % 9) * 0.235 + kit.between(-0.05, 0.05), -1.72 + Math.floor(i / 9) * 0.27 + kit.between(-0.05, 0.05)];
    if (flat(x, z) > edge(x, z) - 0.2) continue;
    const h = kit.between(0.7, 0.92);
    const at = on(x, z);
    scene.add(pole([at[0], at[1] - 0.03, at[2]], [at[0] + 0.02, at[1] + h, at[2]], 0.018, 0.012), { mat: straw, tone: 0.85 });
    if (i % 2) scene.add(ellipsoid(at[0] + 0.05, at[1] + h * 0.55, at[2] + 0.04, 0.03, 0.075, 0.03), kit.mat("brass"));
    for (let k = 0; k < 16; k++) { const a = kit.rnd() * 6.28; const u = 0.2 + (k % 4) * 0.2; for (let q = 0; q < 3; q++) scene.disc({ at: [at[0] + Math.cos(a) * (0.03 + q * 0.045), at[1] + h * u + 0.05 * q - 0.022 * q * q, at[2] + Math.sin(a) * (0.03 + q * 0.045)], faces: [Math.cos(a) * 0.4, 0.8, Math.sin(a) * 0.4 + 0.3], r: 0.032 - q * 0.005, mat: k % 3 ? straw : grass, moves: DISC.sway, tone: kit.between(0.75, 1.1) }); }
  }
  const K: Vec3 = on(-0.02, -0.28);
  scene.add(pole([K[0], K[1] - 0.05, K[2]], [K[0], K[1] + 0.62, K[2]], 0.026), wood);
  const crow = scene.part({ pivot: [K[0], K[1] + 0.62, K[2]], axis: [0, 1, 0], swing: 0.05, beats: 2, near: { reach: 0.42, turn: 0.5, move: [0, 0.05, 0], stays: 0.5 } });
  scene.add(capsule([K[0] - 0.36, K[1] + 0.68, K[2]], [K[0] + 0.36, K[1] + 0.68, K[2]], 0.02), wood, { part: crow });
  scene.add(melted(0.04, ellipsoid(K[0], K[1] + 0.56, K[2], 0.115, 0.17, 0.09), capsule([K[0] - 0.27, K[1] + 0.67, K[2]], [K[0] + 0.27, K[1] + 0.67, K[2]], 0.05)), (x, y) => (Math.abs(y - K[1] - 0.44) < 0.02 ? wood : fract((x + 5) / 0.09) < 0.5 !== fract((y + 5) / 0.09) < 0.5 ? kit.mat("water") : kit.mat("bloom")), { part: crow });
  scene.add(sphere(K[0], K[1] + 0.85, K[2], 0.1), (x, y, z) => (z > K[2] + 0.06 && (flat(Math.abs(x - K[0]) - 0.035, y - K[1] - 0.87) < 0.016 || (Math.abs(y - K[1] - 0.815) < 0.012 && Math.abs(x - K[0]) < 0.05)) ? black : straw), { part: crow });
  scene.add(together(cylinder(K[0], K[1] + 0.92, K[2], 0.18, 0.014, 0.01), tipped(shape((x, y, z) => Math.max((flat(x - K[0], z - K[2]) + (y - K[1] - 1.16) * 0.42) * 0.9, K[1] + 0.92 - y), [K[0], K[1] + 1.03, K[2]], 0.18), [K[0], K[1] + 0.92, K[2]], [0, 0, 1], 0.2)), brown, { part: crow });
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) scene.disc({ at: [K[0] + s * (0.33 + i * 0.012), K[1] + 0.66 - (i % 4) * 0.03, K[2] + 0.03], faces: [s * 0.3, 0, 1], r: 0.026, mat: straw, part: crow });
  const flock = [scene.part(), scene.part()];
  const caw = (o = false) => kit.bird(black, black, "brass", { flying: o });
  scene.put(caw(), [K[0] - 0.26, K[1] + 0.7, K[2]], { yaw: 0.5, part: flock[0] });
  scene.put(caw(), [K[0] + 0.27, K[1] + 0.7, K[2]], { yaw: -0.7, part: flock[1] });
  scene.put(caw(), on(0.52, -0.42), { yaw: 0.9, part: flock[0] });
  scene.put(caw(), on(0.22, 1.0), { yaw: -0.4, part: flock[1] });

  // ── a tractor that pulls a cart of hay round the paddock ──
  const [ox, oz] = [1.35, 0.55];
  const drive = scene.part({ pivot: [ox, 0, oz] });
  const tractor = new Thing()
    .add(box(0, 0.23, 0.13, 0.085, 0.075, 0.2, 0.02), (_x, y, z) => (z > 0.31 ? { mat: iron, tone: fract((y + 1) / 0.035) < 0.5 ? 1.3 : 0.7 } : { mat: green, tone: 1.1 }))
    .add(together(box(0, 0.22, -0.13, 0.11, 0.035, 0.1, 0.01), box(0, 0.3, -0.21, 0.09, 0.06, 0.02, 0.01)), green)
    .add(pole([0.04, 0.29, 0.2], [0.04, 0.46, 0.2], 0.015), iron)
    .add(together(sphere(-0.06, 0.27, 0.33, 0.026), sphere(0.06, 0.27, 0.33, 0.026)), kit.mat("lit"), { shadow: false })
    .with(wheel(kit, 0.15, 0.045, "black", "brass"), [-0.15, 0, -0.13])
    .with(wheel(kit, 0.15, 0.045, "black", "brass"), [0.15, 0, -0.13])
    .with(wheel(kit, 0.085, 0.03, "black", "brass"), [-0.11, 0, 0.24])
    .with(wheel(kit, 0.085, 0.03, "black", "brass"), [0.11, 0, 0.24])
    .with(person(kit, { coat: "water", legs: "dark", hat: "straw", hatMat: straw, sits: true }), [0, 0.25, -0.12], 0, 0.95);
  const cart = new Thing()
    .add(without(box(0, 0.2, 0, 0.16, 0.075, 0.22, 0.01), box(0, 0.25, 0, 0.13, 0.08, 0.19, 0.005)), (x, _y, z) => ({ mat: wood, tone: fract((x + z + 3) / 0.08) < 0.18 ? 0.7 : 1.1 }))
    .add(melted(0.04, ellipsoid(0, 0.29, 0, 0.13, 0.09, 0.19), sphere(0.03, 0.36, 0.03, 0.08)), (x, y, z) => ({ mat: straw, tone: 0.9 + 0.3 * noise(x * 20, y * 8, z * 20) }))
    .with(wheel(kit, 0.095, 0.03, "dark", "wood"), [-0.19, 0, 0])
    .with(wheel(kit, 0.095, 0.03, "dark", "wood"), [0.19, 0, 0]);
  const at = (a: number, r = 0.92): Vec3 => [ox + Math.sin(a) * r, 0.02, oz + Math.cos(a) * (r / 1.05)];
  scene.put(tractor, at(0.5), { yaw: 0.5 + Math.PI / 2, size: 1.05, part: drive });
  scene.put(cart, at(-0.12), { yaw: -0.12 + Math.PI / 2, size: 1.05, part: drive });
  for (const [r, a] of [[0.14, 0], [0.11, 2]] as const) scene.put(pumpkin(r), on(ox + Math.sin(a) * 0.25, oz + Math.cos(a) * 0.2));

  // ── a catapult for pumpkins ──
  const C: Vec3 = on(2.2, -0.42);
  scene.add(together(...[-1, 1].flatMap((s) => [pole([C[0] - 0.24, C[1] - 0.02, C[2] + s * 0.13], [C[0], C[1] + 0.36, C[2] + s * 0.1], 0.026), pole([C[0] + 0.24, C[1] - 0.02, C[2] + s * 0.13], [C[0], C[1] + 0.36, C[2] + s * 0.1], 0.026), pole([C[0] - 0.28, C[1] + 0.03, C[2] + s * 0.13], [C[0] + 0.28, C[1] + 0.03, C[2] + s * 0.13], 0.024)]), pole([C[0], C[1] + 0.35, C[2] - 0.14], [C[0], C[1] + 0.35, C[2] + 0.14], 0.02)), { mat: wood, tone: 1.15 });
  const arm = scene.part({ pivot: [C[0], C[1] + 0.35, C[2]], axis: [0, 0, 1] });
  scene.add(together(pole([C[0] - 0.18, C[1] + 0.46, C[2]], [C[0] + 0.5, C[1] + 0.06, C[2]], 0.022), box(C[0] - 0.22, C[1] + 0.42, C[2], 0.07, 0.07, 0.07, 0.01)), { mat: wood, tone: 0.9 }, { part: arm });
  const shot = scene.part({ pivot: [C[0] + 0.5, C[1] + 0.18, C[2]], axis: [0, 0, 1] });
  scene.put(pumpkin(0.1), [C[0] + 0.5, C[1] + 0.08, C[2]], { part: shot });
  const splat = scene.burst({ at: on(-1.95, 1.6), count: 90, mat: [orange, straw, orange], r: 0.045, speed: 1.35, gravity: 2.4, seconds: 1.4, spread: 0.8, wide: 0.1 });

  // ── a mud bath ──
  const M: Vec3 = on(0.62, 1.62);
  scene.add(shape((x, y, z) => Math.max(flat((x - M[0]) / 1.3, z - M[2]) - 0.3 - 0.03 * Math.sin(Math.atan2(z - M[2], x - M[0]) * 5), Math.abs(y - M[1] - 0.01) - 0.022) * 0.7, [M[0], M[1], M[2]], 0.45), { mat: kit.mat("soil"), tone: 0.7 });
  const pink = kit.mat("pig", { surface: "bloom", gain: 1.2, glow: 0.12 });
  const pig = scene.part({ pivot: [M[0], M[1] + 0.14, M[2]], axis: [Math.cos(1.2), 0, -Math.sin(1.2)] });
  scene.put(beast(kit, { coat: pink, long: 0.17, wide: 0.1, deep: 0.095, legs: 0.06, neck: [0.0, 0.0], head: 0.08, tail: "short", ears: "up", thick: 0.028, paint: (_x, y) => (y < 0.12 ? kit.mat("soil") : pink) }), [M[0], M[1] + 0.01, M[2]], { yaw: 1.2, size: 1.15, part: pig, looks: 0.5 });
  const mud = scene.burst({ at: [M[0], M[1] + 0.05, M[2]], count: 60, mat: kit.mat("soil"), r: 0.034, speed: 1.1, gravity: 2.4, seconds: 1.1, spread: 0.8, wide: 0.22 });

  // ── a fox in the corn, and a heap of leaves with somebody beside it ──
  const X: Vec3 = on(-1.35, -1.32);
  const fox = scene.part({ pivot: [X[0], X[1] + 0.2, X[2]], shown: [0, 0.9, 0], near: { reach: 0.5, at: [X[0], X[1] + 0.5, X[2] + 0.3], move: [0, 0.3, 0], stays: 0.8 } });
  scene.put(beast(kit, { coat: kit.mat("fox", { surface: "cloth", gain: 1.0, glow: 0.2 }), long: 0.17, wide: 0.075, deep: 0.08, legs: 0.12, neck: [0.04, 0.09], head: 0.085, snout: "white", tail: "bushy", ears: "up", thick: 0.024 }), X, { yaw: 1.25, size: 1.15, part: fox, looks: 0.9 });
  const husks = scene.burst({ at: [X[0], X[1] + 0.8, X[2]], count: 50, mat: [straw, grass], r: 0.036, speed: 0.9, gravity: 1.6, seconds: 1.6, spread: 0.9, wide: 0.25 });
  const Q: Vec3 = on(-0.5, 2.12);
  scene.add(shape((x, y, z) => (Math.hypot(x - Q[0], (y - Q[1]) * 1.7, z - Q[2]) - 0.3 - 0.04 * noise(x * 14, y * 14, z * 14)) * 0.55, [Q[0], Q[1] + 0.05, Q[2]], 0.38), (x, y, z) => ({ mat: [orange, straw, red][Math.floor(3 * fract(noise(x * 23, y * 23, z * 23) * 4 + 8))], tone: 0.95 + 0.2 * noise(x * 30, y * 30, z * 30) }));
  const child = scene.part({ pivot: on(-1.02, 2.0) });
  scene.put(person(kit, { coat: "bloom", legs: "dark", hat: "cap", hatMat: "wall" }), on(-1.02, 2.0), { yaw: 0.7, size: 0.95, part: child, looks: 0.9 });
  const heap = burstOf(scene, { speed: 1.15, gravity: 1.15, seconds: 2.3 }, Array.from({ length: 120 }, (_, i) => { const a = kit.rnd() * 6.2832; const out = kit.rnd() * 0.26; return { at: [Q[0] + Math.cos(a) * out, Q[1] + 0.12, Q[2] + Math.sin(a) * out] as Vec3, faces: [Math.cos(a) * 0.7, 1.2, Math.sin(a) * 0.7] as Vec3, r: kit.between(0.03, 0.05), mat: [orange, straw, red][i % 3], start: kit.rnd() * 0.4 }; }));

  // ── hay bales, a fence, leaves in the wind ──
  for (const [x, z, yaw] of [[1.95, -1.1, 0.3], [2.2, -0.95, 0.5]] as const) scene.put(new Thing().add(tipped(cylinder(0, 0.17, 0, 0.17, 0.14, 0.02), [0, 0.17, 0], [1, 0, 0], Math.PI / 2), (px, y, pz) => ({ mat: straw, tone: Math.abs(pz) > 0.12 ? 0.8 + 0.25 * fract(flat(px, y - 0.17) / 0.055) : 0.95 })), on(x, z), { yaw });
  const rail: Vec3[] = [];
  for (let i = 0; i <= 9; i++) { const a = 0.15 + i * 0.16; const r = edge(Math.sin(a), Math.cos(a)) - 0.16; rail.push(on(Math.sin(a) * r, Math.cos(a) * r)); }
  scene.put(kit.fence(rail, { h: 0.24, rails: [0.1, 0.19] }), [0, 0, 0]);
  kit.falling(46, [2.5, 2.2], ground, ["cloth", "brass", "roof"], { r: 0.034, height: 3.2, inside: (x, z) => flat(x, z) < edge(x, z) - 0.2 });
  kit.tufts(150, [2.7, 2.6], ground, (x, z) => flat(x, z) < edge(x, z) - 0.15 && patch(x, z) > 0.05 && lane(x, z) > 0.04 && Math.max(Math.abs(x - N[0]) - 0.9, Math.abs(z - N[2]) - 0.65) > 0, { flowers: ["brass", "cloth"], often: 0.1 });

  // ── what a touch does ──
  // ── two bats that live in the barn ──
  const bat = () => batOf(kit, { fur: black, skin: kit.mat("bat wing", { surface: "wood", gain: 0.62, glow: 0.12 }), eyes: "glow" });
  const first = flies(scene, bat(), [1.3, 2.25, 0.3], { yaw: -1.2, size: 0.95, flaps: 0.75, beats: 40, from: [-2.4, 0.9, 1.9], to: [2.3, 2.7, 1.95], speed: 2.3, strolls: 7 }).who;
  flies(scene, bat(), [1.75, 2.45, 0.2], { yaw: -1.2, size: 0.7, flaps: 0.75, beats: 40, start: 1, after: { who: first, gap: 0.5 } });

  scene.spot("Light or put out the pumpkin", [J[0], J[1] + 0.4, J[2] + 0.3], 0.5, act.lamps(0));
  scene.spot("Make the pumpkin hop", [J[0] - 0.24, J[1] + 0.95, J[2]], 0.26, act.hop(giant, 0.6, 0.28, { turn: 0.12 }), act.hop(giant, 0.5, 0.18, { turn: -0.12, after: 0.6 }));
  scene.spot("Scare the crows", [K[0], K[1] + 0.72, K[2]], 0.42, act.swing(crow, 2.4, { turn: 1.1 }), act.go(flock[0], 5.4, { move: [-0.9, 1.5, 0.5], turn: 0.9 }), act.go(flock[1], 5.6, { move: [0.9, 1.7, 0.3], turn: -0.9, after: 0.1 }));
  scene.spot("Drive the tractor round", at(0.5).map((v, i) => v + (i === 1 ? 0.25 : 0)) as Vec3, 0.36, act.spin(drive, 8, 1));
  scene.spot("Launch a pumpkin", [C[0] + 0.2, C[1] + 0.25, C[2]], 0.42, act.hop(arm, 1.2, 0, { turn: 1.35 }), act.go(shot, 4.6, { move: [-4.65, on(-1.95, 1.6)[1] - C[1] - 0.05, 2.02], turn: Math.PI * 4 }), act.bow(shot, 1.75, [0, 1.5, 0]), act.burst(splat, 1.7));
  scene.spot("Roll the pig in the mud", [M[0], M[1] + 0.15, M[2]], 0.3, act.spin(pig, 1.5, 1, { move: [0, 0.1, 0] }), act.burst(mud, 0.1), act.spin(pig, 1.5, -1, { move: [0, 0.1, 0], after: 1.8 }), act.burst(mud, 1.9));
  scene.spot("Jump into the leaves", [Q[0] - 0.25, Q[1] + 0.2, Q[2]], 0.36, act.go(child, 3.4, { move: [0.5, 0.06, 0.1] }), act.bow(child, 1.3, [0, 0.5, 0]), act.bow(child, 1.3, [0, 0.4, 0], 2.1), act.burst(heap, 1.1));
  scene.spot("Startle the fox in the corn", [X[0], X[1] + 0.55, X[2] + 0.3], 0.42, act.hop(fox, 1.1, 1.05, { turn: 0.5 }), act.burst(husks, 0.1), act.hop(fox, 0.9, 0.8, { turn: -0.5, after: 1.3 }));
  scene.spot("Switch the hay loft lamp", [N[0], N[1] + 0.98, N[2] + BD], 0.27, act.lamps(1));
  scene.spot("Open or close the barn", [N[0] - 0.12, N[1] + 0.3, N[2] + BD], 0.4, act.flip(door, 1.4, { move: [0.62, 0, 0] }), act.bow(cow, 3.4, [0, 0, 0.34], 1.2));
  return scene;
}
