import { burstOf, cloud, gnome } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

const [WIDE, DEEP, LOW] = [2.5, 1.36, 1.5];
const LEVEL = -0.06;
/** How far a place is from the middle of the pond: 1 at its rim. It is cut open along the front. */
const rim = (x: number, z: number) => flat((x + 0.12) / (1.74 + 0.05 * Math.sin(z * 5)), (z - DEEP) / 2.22);

export function gardenPond(): Scene {
  const scene = new Scene("garden-pond", "Garden pond", { rock: "#93A0AC", grass: "#7DCB68", wall: "#F6E6C4", roof: "#F5813A", wood: "#96684A", water: "#3DA9CE", light: "#FFE58C", pine: "#2C8570", cloth: "#E2506C", bloom: "#FFA6CE", metal: "#8AA2BA", snow: "#FFFFFF" });
  scene.about = "Frogs and a heron above the waterline, koi and an old boot below it, and a mole asleep under the lawn.";
  scene.words = "water lily lilies frog frogs heron koi fish turtle dragonfly mole gnome garden nature animals underwater summer rain cloud";
  scene.view = { yaw: 0.24, pitch: 0.2, distance: 18, target: [0, 0.02, 0] };
  scene.light = "day";
  scene.key = [-0.35, 0.72, 0.6];
  scene.sky = skyLike("nature-pool-floor", { stops: ["#F0A97C", "#F4BC8C", "#F8D0A4", "#FCE6C6"] });
  const kit = new Kit(scene, 2203);
  const [white, black, stone, grass, leaf, wood, orange, gold, pink, red, soil] = [kit.mat("white", { glow: 0.3 }), kit.mat("black"), kit.mat("stone"), kit.mat("grass"), kit.mat("leaf"), kit.mat("wood"), kit.mat("roof", { glow: 0.35 }), kit.mat("brass", { glow: 0.3 }), kit.mat("bloom", { glow: 0.35 }), kit.mat("cloth", { glow: 0.2 }), kit.mat("soil", { gain: 1.25, glow: 0.12 })];
  const snug = kit.mat("snug", { surface: "wood", gain: 1.3, glow: 0.45 });
  const deep = kit.mat("deep", { surface: "water", gain: 0.85, glow: 0.38 });
  const frogGreen = kit.mat("frog", { surface: "grass", gain: 1.12, glow: 0.25 });
  const glass = kit.mat("glass", { surface: "water", gain: 1.3, glow: 1, soft: true });

  // ── the ground, with the pond and somebody's home cut out of it ──
  const hill = (x: number, z: number) => {
    const r = rim(x, z);
    if (r < 1) return -1.28 * (1 - r ** 4) + 0.04 * noise(x * 4, 1, z * 4);
    return clamp((r - 1) / 0.15, 0, 1) * (0.07 * noise(x * 2.4, 0, z * 2.4) + 0.12 * clamp((-z - 0.3) / 1, 0, 1));
  };
  const HOME: Vec3 = [2.06, -0.74, DEEP];
  const den = together(melted(0.1, box(HOME[0], HOME[1], DEEP - 0.12, 0.3, 0.2, 0.34, 0.1), sphere(HOME[0], HOME[1] + 0.12, DEEP - 0.1, 0.26)), cylinder(HOME[0], -0.2, DEEP - 0.22, 0.13, 0.5));
  scene.add(without(shape((x, y, z) => Math.max(Math.abs(x) - WIDE, Math.abs(z) - DEEP, y - hill(x, z), -LOW - 0.1 * noise(x * 1.6, 0, z * 1.6) - y) * 0.33, [0, -0.7, 0], 3.05), den), (x, y, z, _nx, ny, nz) => {
    if (den.dist(x, y, z) < 0.03 && nz < 0.8) return { mat: snug, tone: 0.8 + 0.12 * noise(x * 9, y * 9, z * 9) };
    const r = rim(x, z);
    if (r < 0.985 && nz < 0.8 && y > hill(x, z) - 0.12) {
      if (ny > 0.75 && y < -0.9) return { mat: noise(x * 7, 2, z * 7) > 0.25 ? stone : kit.mat("wall", { gain: 0.9, glow: 0.25 }), tone: 0.82 + 0.24 * noise(x * 11, 1, z * 11) };
      const beam = fract((x + y * 0.6 + z * 0.2) / 0.62) < 0.3 ? 0.17 : 0;
      return { mat: deep, tone: 0.98 + 0.42 * clamp(y + 0.75, -0.8, 0.7) + beam };
    }
    if (ny > 0.45 && y > hill(x, z) - 0.1) return { mat: r < 1.05 ? stone : grass, tone: 0.92 + 0.16 * noise(x * 5, 0, z * 5) };
    if (hill(x, z) - y < 0.09 + 0.05 * noise(x * 7, 1, z * 7)) return r < 1.02 ? { mat: stone, tone: 0.75 } : { mat: grass, tone: 0.8 };
    return { mat: soil, tone: 0.92 + 0.28 * noise(x * 4, y * 6, z * 4) - (fract(y / 0.42 + 0.12 * noise(x * 2, 0, 0)) < 0.12 ? 0.22 : 0) };
  });
  kit.pool((x, z) => Math.max((rim(x, z) - 1) * 1.6, z - DEEP + 0.01), LEVEL, [-0.12, 0.3], 2.2);
  // A bed of clay under the stones at the rim, and along the cut.
  scene.add(shape((x, y, z) => Math.max(Math.abs(rim(x, z) - 1.035) * 1.7 - 0.09, Math.abs(y + 0.05) - 0.07, Math.abs(z) - DEEP) * 0.7, [0, -0.05, 0.1], 2.4), { mat: stone, tone: 0.8 });
  for (let x = -1.86; x < 1.62; x += 0.03) {
    const [y0, y1] = [hill(x, DEEP - 0.01), hill(x + 0.03, DEEP - 0.01)];
    for (let k = 0, n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 0.03)); k < n; k += 1) scene.disc({ at: [x + (0.03 * k) / n, y0 + ((y1 - y0) * k) / n - 0.012, DEEP + 0.008], faces: [0, 0.35, 1], r: 0.042, mat: stone, tone: 0.8 });
  }
  // The edge of the water along the cut.
  for (let x = -1.82; x < 1.58; x += 0.045) scene.disc({ at: [x, LEVEL + 0.012 * Math.sin(x * 9), DEEP + 0.012], faces: [0, 0, 1], r: 0.034, mat: glass, light: [1, 1, 0, 0] });

  // Pebbles round the rim, reeds behind, tufts where nobody stands.
  for (let i = 0; i < 46; i += 1) {
    const a = Math.PI + (i / 45) * Math.PI;
    const [x, z] = [-0.12 + Math.cos(a) * 1.8, DEEP + Math.sin(a) * 2.3];
    if (Math.abs(x) < WIDE - 0.1 && z < DEEP - 0.08 && z > -DEEP + 0.08) scene.put(kit.boulder(kit.between(0.055, 0.12), i), [x, 0.02, z], { yaw: i });
  }
  const bare = (x: number, z: number) => rim(x, z) > 1.12 && flat(x - HOME[0], z - DEEP + 0.22) > 0.3;
  kit.tufts(420, [WIDE - 0.1, DEEP - 0.1], hill, bare, { flowers: ["bloom", "white", "brass"], often: 0.35 });
  for (const [x, z, h] of [[-1.86, -0.5, 0.9], [-1.62, -0.84, 1.1], [0.86, -0.92, 1.1], [1.14, -0.74, 0.95], [1.42, -0.5, 0.8]]) {
    scene.put(kit.weed(h, { mat: "pine", blades: 6, wide: 0.7 }), [x, hill(x, z), z]);
    scene.add(together(pole([x + 0.05, 0, z], [x + 0.09, h + 0.12, z], 0.014), capsule([x + 0.09, h + 0.02, z], [x + 0.095, h + 0.2, z], 0.036)), (_x, y) => ({ mat: y > h ? wood : leaf, tone: 0.9 }));
  }
  scene.put(kit.bush(0.34, "leaf", { dots: "bloom", dotCount: 26 }), [2.08, 0.05, -0.78]);
  scene.put(kit.bush(0.26, "pine", { dots: "white", dotCount: 18 }), [-2.12, 0.08, -0.86]);
  for (const [x, z, h] of [[-1.15, 0.55, 0.62], [-0.86, 0.2, 0.8], [1.0, 0.5, 0.66], [0.32, -0.1, 0.72], [-0.3, -0.28, 0.6]]) scene.put(kit.weed(h, { mat: "leaf", blades: 4, wide: 0.8 }), [x, hill(x, z) - 0.02, z]);

  // ── pads on the water, and a lily that opens ──
  const pad = (x: number, z: number, r: number, turn: number) => {
    scene.add(without(cylinder(x, LEVEL + 0.045, z, r, 0.018, 0.01), shape((px, _y, pz) => Math.abs(Math.atan2(pz - z, px - x) - turn) * flat(px - x, pz - z) - r * 0.24, [x, LEVEL, z], r)), (px, _y, pz) => ({ mat: leaf, tone: Math.abs(Math.sin(Math.atan2(pz - z, px - x) * 4)) < 0.12 || flat(px - x, pz - z) > r - 0.035 ? 1.28 : 1.02 }));
  };
  const LILY: Vec3 = [0.28, LEVEL + 0.06, 0.62];
  pad(LILY[0], LILY[2], 0.33, 0.7);
  const petals = Array.from({ length: 4 }, (_, i) => {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const root: Vec3 = [LILY[0] + dx * 0.05, LILY[1] + 0.03, LILY[2] + dz * 0.05];
    const part = scene.part({ pivot: root, axis: [dz, 0, -dx] });
    const leafOf = (turn: number, long: number, wide: number) => {
      const [ex, ez] = [Math.cos(a + turn), Math.sin(a + turn)];
      return shape((x, y, z) => {
        const [u, v, out] = [(y - root[1]) / long, (x - root[0]) * -ez + (z - root[2]) * ex, (x - root[0]) * ex + (z - root[2]) * ez];
        return Math.max(Math.abs(v) - wide * Math.sin(Math.PI * clamp(0.16 + u * 0.84, 0, 1)), Math.abs(out - 0.045 * Math.sin(Math.PI * clamp(u, 0, 1))) - 0.019, (u - 1) * long, -u * long) * 0.7;
      }, [root[0], root[1] + long / 2, root[2]], long * 0.6);
    };
    scene.add(together(leafOf(-0.36, 0.29, 0.085), leafOf(0.42, 0.25, 0.08)), (_x, y) => ({ mat: y > root[1] + 0.15 ? pink : white, tone: 1.05 }), { part });
    return part;
  });
  scene.add(ellipsoid(LILY[0], LILY[1] + 0.05, LILY[2], 0.06, 0.055, 0.06), { mat: gold, tone: 1.2 });
  const pollen = scene.burst({ at: [LILY[0], LILY[1] + 0.12, LILY[2]], count: 60, mat: [kit.mat("glow"), pink], r: 0.028, speed: 0.4, gravity: -0.12, seconds: 3.4, spread: 0.9, wide: 0.06, way: [0, 1, 0] });

  // ── frogs ──
  const frog = (): Thing => new Thing()
    .add(melted(0.03, ellipsoid(0, 0.085, 0, 0.098, 0.072, 0.105), ellipsoid(0, 0.125, 0.06, 0.082, 0.055, 0.066), sphere(-0.05, 0.178, 0.055, 0.034), sphere(0.05, 0.178, 0.055, 0.034), ellipsoid(-0.105, 0.05, -0.03, 0.05, 0.045, 0.08), ellipsoid(0.105, 0.05, -0.03, 0.05, 0.045, 0.08)), (x, y, z) => ({ mat: z > 0.06 && y < 0.112 && Math.abs(x) < 0.07 ? white : frogGreen, tone: z > 0.1 && Math.abs(y - 0.12) < 0.01 ? 0.45 : noise(x * 22, y * 22, z * 22) > 0.62 && y > 0.09 ? 0.7 : 1 }))
    .add(together(capsule([-0.06, 0.06, 0.08], [-0.085, 0.012, 0.13], 0.017), capsule([0.06, 0.06, 0.08], [0.085, 0.012, 0.13], 0.017), ellipsoid(-0.13, 0.012, 0.05, 0.03, 0.012, 0.05), ellipsoid(0.13, 0.012, 0.05, 0.03, 0.012, 0.05)), frogGreen)
    .add(together(sphere(-0.05, 0.188, 0.08, 0.018), sphere(0.05, 0.188, 0.08, 0.018)), black, { shadow: false });
  const CHOIR: Vec3[] = [[-1.16, LEVEL + 0.06, 0.98], [-0.72, LEVEL + 0.06, 0.62], [-0.36, LEVEL + 0.06, 1.0]];
  const choir = CHOIR.map((at, i) => {
    pad(at[0], at[2], [0.24, 0.22, 0.23][i], [2.4, -2.2, 1.2][i]);
    const part = scene.part({ pivot: at });
    scene.put(frog(), at, { yaw: 0.5 - i * 0.25, size: [1.25, 1.05, 1.15][i], part });
    return part;
  });
  pad(0.9, 0.34, 0.2, 0.2);
  pad(-0.12, -0.1, 0.24, 2.6);
  scene.put(new Thing().add(together(cone(0, 0.1, 0, 0.07, 0.02, 0.08), ...[0, 1, 2, 3, 4].map((i) => tipped(ellipsoid(0, 0.11, 0.05, 0.04, 0.075, 0.018), [0, 0.03, 0], [Math.cos(i * 1.256), 0, -Math.sin(i * 1.256)], 0.6))), (_x, y) => ({ mat: y > 0.09 ? white : gold, tone: 1.05 })), [-0.14, LEVEL + 0.05, -0.1], { size: 1.2 });
  const NOTE = ["0011", "0010", "0010", "1110", "1110"];
  const song = burstOf(scene, { speed: 0.02, gravity: -0.36, seconds: 2.4 }, CHOIR.flatMap(([x, y, z], k) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [x - 0.06 + i * 0.05, y + 0.62 - j * 0.05, z] as Vec3, faces: [0.24, 0.1, 1] as Vec3, r: 0.034, mat: [red, orange, pink][k], start: k * 0.45 }] : [])))));

  // ── a log with a turtle on it and a frog at its end ──
  const LOG: [Vec3, Vec3] = [[1.92, 0.1, 0.12], [0.98, -0.02, 0.92]];
  scene.add(uneven(capsule(LOG[0], LOG[1], 0.105), 0.02, 9, 2), (x, y, z, _nx, ny) => ({ mat: ny > 0.6 && noise(x * 5, 1, z * 5) > 0.35 ? leaf : wood, tone: 0.85 + 0.2 * noise(x * 14, y * 14, z * 14) }));
  const TURTLE: Vec3 = [1.62, 0.16, 0.38];
  const turtle = scene.part({ pivot: TURTLE });
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(flat(flat(x / 1, z / 1.18), (y - 0.03) * 1.45) - 0.135, 0.03 - y) * 0.75, [0, 0.07, 0], 0.17), (x, _y, z) => ({ mat: orange, tone: Math.min(fract(x / 0.085 + 9.5), fract(z / 0.085 + 9.5 + 0.5 * Math.floor(x / 0.085 + 9.5))) < 0.24 ? 0.55 : 0.95 }))
    .add(melted(0.015, ellipsoid(0, 0.03, 0, 0.125, 0.02, 0.15), capsule([0, 0.045, 0.13], [0, 0.085, 0.2], 0.03), sphere(0, 0.1, 0.215, 0.044), ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ellipsoid(a * 0.115, 0.018, b * 0.1, 0.045, 0.018, 0.035)))), { mat: frogGreen, tone: 0.85 })
    .add(together(sphere(-0.034, 0.115, 0.235, 0.012), sphere(0.034, 0.115, 0.235, 0.012)), black), TURTLE, { yaw: -0.7, size: 1.15, part: turtle });
  const DIVER: Vec3 = [1.08, 0.08, 0.86];
  const diver = scene.part({ pivot: DIVER });
  scene.put(frog(), DIVER, { yaw: -0.9, size: 1.05, part: diver });
  const splash = scene.burst({ at: [0.72, LEVEL, 1.02], count: 60, mat: [glass, white], r: 0.032, speed: 1.1, gravity: 2.2, seconds: 1.2, spread: 0.6, wide: 0.08, way: [0, 1, 0] });

  // ── a heron in the shallows ──
  const H: Vec3 = [-1.0, 0, -0.52];
  scene.add(together(pole([H[0] - 0.05, hill(H[0], H[2]) - 0.02, H[2]], [H[0] - 0.045, 0.37, H[2]], 0.018), pole([H[0] + 0.07, hill(H[0], H[2]) - 0.02, H[2] + 0.05], [H[0] + 0.04, 0.37, H[2]], 0.018)), gold);
  scene.add(melted(0.04, tipped(ellipsoid(H[0], 0.53, H[2], 0.12, 0.15, 0.24), [H[0], 0.53, H[2]], [1, 0, 0], -0.35), capsule([H[0], 0.45, H[2] - 0.2], [H[0], 0.35, H[2] - 0.36], 0.045)), (_x, y, z) => ({ mat: kit.mat("plume", { surface: "metal", gain: 1.15, glow: 0.35 }), tone: fract((z - y * 0.4) / 0.085) < 0.25 ? 0.9 : 1.3 }));
  const SHOULDER: Vec3 = [H[0], 0.63, H[2] + 0.17];
  const neck = scene.part({ pivot: SHOULDER, axis: [1, 0, 0] });
  scene.add(melted(0.02, capsule(SHOULDER, [H[0], 0.81, H[2] + 0.28], 0.042), capsule([H[0], 0.81, H[2] + 0.28], [H[0], 0.99, H[2] + 0.17], 0.036), capsule([H[0], 0.99, H[2] + 0.17], [H[0], 1.13, H[2] + 0.23], 0.036), ellipsoid(H[0], 1.17, H[2] + 0.28, 0.05, 0.048, 0.07)), { mat: white, tone: 0.98 }, { part: neck });
  scene.add(tipped(cone(H[0], 1.16, H[2] + 0.46, 0.028, 0.004, 0.15), [H[0], 1.16, H[2] + 0.46], [1, 0, 0], Math.PI / 2), gold, { part: neck });
  scene.add(together(capsule([H[0], 1.2, H[2] + 0.25], [H[0], 1.18, H[2] + 0.08], 0.018), sphere(H[0] - 0.045, 1.18, H[2] + 0.31, 0.014), sphere(H[0] + 0.045, 1.18, H[2] + 0.31, 0.014)), black, { part: neck });
  const dip = scene.burst({ at: [H[0], LEVEL, H[2] + 0.3], count: 34, mat: [glass, white], r: 0.03, speed: 0.8, gravity: 2, seconds: 1, spread: 0.7, wide: 0.05, way: [0, 1, 0.2] });

  // ── below the water: two koi, a boot with a tenant, a treasure nobody has missed ──
  const KOI: Vec3 = [-0.25, -0.56, 0.72];
  const koi = scene.part({ pivot: KOI });
  scene.put(kit.fish(0.62, orange, white, { stripes: white, deep: 0.34 }), KOI, { yaw: 1.45, part: koi });
  scene.put(kit.fish(0.5, white, orange, { stripes: red, deep: 0.34 }), [0.45, -0.86, 0.5], { yaw: -1.7, part: koi });
  const BOOT: Vec3 = [0.92, -1.17, 1.0];
  scene.add(without(melted(0.03, cylinder(BOOT[0] + 0.1, BOOT[1] + 0.24, BOOT[2], 0.115, 0.17, 0.02), ellipsoid(BOOT[0] - 0.06, BOOT[1] + 0.08, BOOT[2], 0.23, 0.09, 0.115)), cylinder(BOOT[0] + 0.1, BOOT[1] + 0.36, BOOT[2], 0.085, 0.13)), (x, y) => ({ mat: wood, tone: y < BOOT[1] + 0.035 ? 0.4 : y > BOOT[1] + 0.37 ? 1.4 : fract(y / 0.07) < 0.3 && x < BOOT[0] + 0.02 && x > BOOT[0] - 0.05 ? 1.5 : 0.95 }));
  const TENANT: Vec3 = [BOOT[0] + 0.1, BOOT[1] + 0.22, BOOT[2]];
  const tenant = scene.part({ pivot: TENANT, shown: [0, 0.26, 0.04] });
  scene.put(new Thing()
    .add(melted(0.015, ellipsoid(0, 0, 0, 0.055, 0.09, 0.045), ellipsoid(0, 0.085, 0.01, 0.045, 0.04, 0.04)), (_x, y) => ({ mat: red, tone: fract(y / 0.045) < 0.3 ? 0.75 : 1.1 }))
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.05, 0.05, 0.02], [s * 0.1, 0.13, 0.04], 0.018), ellipsoid(s * 0.115, 0.185, 0.045, 0.034, 0.055, 0.022), capsule([s * 0.02, 0.11, 0.03], [s * 0.05, 0.23, 0.03], 0.009)])), { mat: red, tone: 1.15 })
    .add(together(sphere(-0.026, 0.115, 0.045, 0.015), sphere(0.026, 0.115, 0.045, 0.015)), black, { shadow: false }), TENANT, { part: tenant });
  scene.add(shape((x, y, z) => Math.max(flat(flat(x + 0.62, (y + 1.17) * 0.9) - 0.075, z - 1.05) - 0.019), [-0.62, -1.17, 1.05], 0.1), { mat: gold, tone: 1.25 });
  scene.add(sphere(-0.62, -1.075, 1.05, 0.034), glass);
  scene.put(kit.bubbles(9, 0.05), [-0.75, -1.1, 0.4]);
  scene.air.rise[2] = 0.95;
  const crumbs = scene.burst({ at: [-0.05, LEVEL + 0.5, 0.98], count: 46, mat: [gold, wood], r: 0.026, speed: 0.25, gravity: 0.55, seconds: 2.4, spread: 1.4, wide: 0.22, way: [0, 1, 0] });

  // ── the mole's home, a lamp and a quilt under the lawn ──
  scene.add(uneven(cone(HOME[0], 0.09, DEEP - 0.22, 0.27, 0.14, 0.09), 0.03, 9, 4), { mat: soil, tone: 1.05 });
  scene.add(cylinder(HOME[0], 0.185, DEEP - 0.22, 0.105, 0.006), black);
  scene.add(together(box(HOME[0] - 0.12, HOME[1] - 0.14, DEEP - 0.14, 0.16, 0.04, 0.12, 0.015), box(HOME[0] - 0.29, HOME[1] - 0.09, DEEP - 0.14, 0.02, 0.09, 0.12, 0.01)), { mat: wood, tone: 1.2 });
  scene.add(ellipsoid(HOME[0] - 0.08, HOME[1] - 0.09, DEEP - 0.14, 0.13, 0.05, 0.12), (x, _y, z) => ({ mat: (Math.floor((x + 9) / 0.07) + Math.floor((z + 9) / 0.07)) % 2 ? red : white, tone: 1.05 }));
  scene.add(sphere(HOME[0] + 0.21, HOME[1] + 0.13, DEEP - 0.16, 0.046), kit.mat("bulb", { surface: "light", gain: 1, glow: 1 }), { shadow: false });
  for (let a = 0; a < Math.PI * 2; a += 0.06) {
    let out = 0.1;
    while (out < 0.7 && den.dist(HOME[0] + Math.cos(a) * out, HOME[1] + 0.05 + Math.sin(a) * out, DEEP - 0.01) < 0) out += 0.01;
    scene.disc({ at: [HOME[0] + Math.cos(a) * out, HOME[1] + 0.05 + Math.sin(a) * out, DEEP + 0.008], faces: [-Math.cos(a) * 0.4, -Math.sin(a) * 0.4, 1], r: 0.04, mat: snug, tone: 0.9 });
  }
  const MOLE: Vec3 = [HOME[0], HOME[1] - 0.13, DEEP - 0.2];
  const mole = scene.part({ pivot: MOLE, shown: [0, 0.98, 0] });
  scene.put(new Thing()
    .add(melted(0.02, ellipsoid(0, 0.11, 0, 0.082, 0.115, 0.07), ellipsoid(0, 0.19, 0.045, 0.05, 0.04, 0.055)), { mat: kit.mat("velvet", { surface: "metal", gain: 0.55, glow: 0.2 }), tone: 1 })
    .add(together(sphere(0, 0.195, 0.105, 0.021), ellipsoid(-0.085, 0.12, 0.045, 0.035, 0.03, 0.016), ellipsoid(0.085, 0.12, 0.045, 0.035, 0.03, 0.016)), pink)
    .add(together(sphere(-0.028, 0.218, 0.07, 0.022), sphere(0.028, 0.218, 0.07, 0.022)), kit.mat("spectacles", { surface: "light", gain: 1.1, glow: 0.9 })), MOLE, { yaw: 0.15, size: 1.05, part: mole });

  // ── a dragonfly ──
  const FLY: Vec3 = [0.86, 0.66, 0.42];
  const fly = scene.part({ pivot: [FLY[0] - 0.34, FLY[1], FLY[2]] });
  scene.add(melted(0.01, capsule(FLY, [FLY[0] + 0.03, FLY[1] + 0.03, FLY[2] - 0.3], 0.02), sphere(FLY[0], FLY[1], FLY[2], 0.036), sphere(FLY[0], FLY[1] + 0.005, FLY[2] + 0.055, 0.032)), { mat: kit.mat("blue", { surface: "water", gain: 1.1, glow: 0.45 }), tone: 1 }, { part: fly });
  scene.add(together(...[-1, 1].flatMap((s) => [ellipsoid(FLY[0] + s * 0.15, FLY[1] + 0.035, FLY[2] + 0.02, 0.135, 0.016, 0.034), ellipsoid(FLY[0] + s * 0.135, FLY[1] + 0.03, FLY[2] - 0.06, 0.12, 0.016, 0.034)])), white, { part: fly });

  // ── a gnome who has been fishing since spring ──
  const G: Vec3 = [-2.08, hill(-2.08, 0.62), 0.62];
  scene.put(gnome(kit, "water", "cloth"), G, { yaw: 1.1, size: 1.15 });
  const HAND: Vec3 = [G[0] + 0.12, G[1] + 0.32, G[2] + 0.04];
  const rod = scene.part({ pivot: HAND, axis: [0, 0, 1] });
  const TIP: Vec3 = [-1.42, 0.62, 0.9];
  scene.add(pole(HAND, TIP, 0.02, 0.012), wood, { part: rod });
  scene.add(together(pole(TIP, [TIP[0], -0.4, TIP[2]], 0.011), sphere(TIP[0], LEVEL + 0.03, TIP[2], 0.034)), (_x, y) => ({ mat: Math.abs(y - LEVEL - 0.03) < 0.04 ? red : white, tone: 1.1 }), { part: rod });
  scene.put(kit.fish(0.3, kit.mat("water", { gain: 1.1, glow: 0.3 }), gold, { deep: 0.42 }), [TIP[0], -0.44, TIP[2]], { yaw: -1.3, part: rod });

  // ── a small cloud with rain in it ──
  const CLOUD: Vec3 = [0.05, 1.42, -0.62];
  const sky = scene.part({ pivot: CLOUD });
  scene.put(cloud(kit, 0.62, 5), CLOUD, { part: sky });
  const rain = burstOf(scene, { speed: 0.12, gravity: 2.5, seconds: 2.2 }, Array.from({ length: 150 }, () => ({ at: [CLOUD[0] + kit.between(-0.5, 0.5), CLOUD[1] - 0.12 - kit.rnd() * 0.12, CLOUD[2] + kit.between(-0.16, 0.2)] as Vec3, faces: [0, -1, 0.2] as Vec3, r: 0.024, mat: glass, start: kit.rnd(), light: [1, 1, 0, 0] as [number, number, number, number] })));

  // ── touches ──
  scene.spot("Open the water lily", [LILY[0], LILY[1] + 0.16, LILY[2]], 0.24, ...petals.map((part, i) => act.go(part, 8, { turn: 1.02, after: i * 0.12 })), act.burst(pollen, 1.6));
  scene.spot("Make the frog dive in", [DIVER[0], DIVER[1] + 0.12, DIVER[2]], 0.18, act.hop(diver, 1.1, 0.5), act.go(diver, 5.2, { move: [-0.42, -0.86, 0.22], turn: -0.7 }), act.burst(splash, 0.75));
  scene.spot("Slide the turtle into the water", [TURTLE[0], TURTLE[1] + 0.08, TURTLE[2]], 0.2, act.go(turtle, 6, { move: [-0.62, -0.62, 0.42], turn: 0.5 }), act.burst(splash, 0.9));
  scene.spot("Start the frog choir", [CHOIR[1][0], 0.16, 0.88], 0.5, ...choir.flatMap((part, i) => [0, 0.9, 1.8].map((t) => act.hop(part, 0.42, 0.1, { after: t + i * 0.22 }))), act.burst(song));
  scene.spot("Let the heron go fishing", [H[0], 0.75, H[2] + 0.1], 0.38, act.go(neck, 3, { turn: 2.3 }), act.burst(dip, 1));
  scene.spot("Send off the dragonfly", FLY, 0.24, act.spin(fly, 4, 2), act.hop(fly, 2, 0.24), act.hop(fly, 2, -0.16, { after: 2 }));
  scene.spot("Reel in the gnome's catch", [TIP[0] - 0.3, 0.42, TIP[2]], 0.26, act.go(rod, 4.4, { turn: 0.72 }));
  scene.spot("Wake the mole", [HOME[0], HOME[1], DEEP], 0.34, act.go(mole, 5.4, { move: [0, 0.98, 0] }), act.swing(mole, 1.6, { turn: 0.6, after: 2.1 }));
  scene.spot("Look into the old boot", [BOOT[0] + 0.04, BOOT[1] + 0.2, BOOT[2]], 0.24, act.go(tenant, 4.4, { move: [0, 0.26, 0.04] }), act.swing(tenant, 1.8, { turn: 0.5, after: 1.6 }));
  scene.spot("Feed the koi", [KOI[0], KOI[1], KOI[2]], 0.4, act.burst(crumbs), act.go(koi, 4.8, { move: [0.1, 0.34, 0.2], after: 0.5 }), act.swing(koi, 2, { turn: 0.35, after: 1.8 }));
  scene.spot("Squeeze the rain cloud", CLOUD, 0.46, act.bow(sky, 0.7, [0, -0.1, 0]), act.swing(sky, 1.6, { turn: 0.2 }), act.burst(rain, 0.1), act.burst(rain, 2.3));
  return scene;
}
