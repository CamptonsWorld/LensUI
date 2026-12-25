import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, person, roundTrip, written } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, facets, flat, fract, melted, mix, noise, pole, shape, sphere, step, tipped, together, type Vec3 } from "../shapes";

const [WIDE, DEEP] = [2.86, 1.96];
/** The way the ship heads, and where her middle is. */
const HEAD = -1.2;
const [SX, SZ] = [0.22, -0.14];
const [HX, HZ] = [Math.sin(HEAD), Math.cos(HEAD)];
/** How far along the ship a place is (her bow is ahead), and how far to her side. */
const onShip = (x: number, z: number): [number, number] => [(x - SX) * HX + (z - SZ) * HZ, (x - SX) * HZ - (z - SZ) * HX];
const fromShip = (along: number, side = 0): [number, number] => [SX + along * HX + side * HZ, SZ + along * HZ - side * HX];
/** Below 0 where the ice is broken: around the ship, and all the way behind her. */
const channel = (x: number, z: number) => {
  const [along, side] = onShip(x, z);
  const wide = along > 0.75 ? 0.4 * Math.sqrt(Math.max(0, 1 - ((along - 0.75) / 0.62) ** 2)) : 0.4 + 0.1 * step(-0.6, -2.4, along);
  return Math.max(Math.abs(side) - wide - 0.06 * noise(x * 3, 1, z * 3), along - 1.37);
};
/** The three plates ahead of her bow: how far a place is from each one's edge. */
const PLATES: ((along: number, side: number) => number)[] = [
  (a, s) => Math.max(0.02 - s - 0.12 * (a - 1.1), s - 0.62 + 0.3 * (a - 1), 0.72 - a - 0.25 * s, a - 1.86 + 0.5 * s),
  (a, s) => Math.max(s + 0.0 + 0.12 * (a - 1.1), -s - 0.6 + 0.22 * (a - 1), 0.74 - a + 0.3 * s, a - 1.7 - 0.45 * s),
  (a, s) => Math.max(1.88 - a - 0.5 * Math.max(0, s) + 0.45 * Math.min(0, s) - (s < 0 ? 0.14 : 0), a - 2.5 + 0.35 * Math.abs(s), Math.abs(s) - 0.46),
];
const plateAt = (k: number, x: number, z: number) => {
  const [a, s] = onShip(x, z);
  return Math.max(PLATES[k](a, s), -channel(x, z) - 0.02);
};
const iceTop = (x: number, z: number) => 0.1 + 0.025 * noise(x * 1.8, 4, z * 1.8);

export function icebreaker(): Scene {
  const scene = new Scene("icebreaker", "Icebreaker", { rock: "#5B6684", grass: "#3FE0A0", wall: "#FFEBCB", roof: "#FF8E2B", wood: "#A56B43", water: "#1E6BA6", light: "#FFD777", pine: "#24407A", cloth: "#E8372F", bloom: "#E878D2", metal: "#8FC3EA", snow: "#EFF6FF" });
  scene.about = "A red ship cuts through the frozen sea under the northern lights, past bears, narwhals and a sauna on the ice.";
  scene.words = "arctic north pole polar bear cub narwhal walrus aurora northern lights ship boat helicopter ice snow winter frozen sauna penguin scientist expedition searchlight sea ocean cold";
  scene.view = { yaw: 0.3, pitch: 0.36, distance: 17, target: [0, 0.35, 0] };
  scene.light = "night";
  scene.headroom = 0.22;
  scene.lampColour = "#FFE0A0";
  scene.sky = skyLike("nature-polar-curtain", { stops: ["#050A22", "#1F1C58", "#14696F", "#2FB98C", "#8CF0BE"], params: { a: 1.3, b: 0.6, c: 0.35 }, loop: 40 });
  const kit = new Kit(scene, 1893);
  const [snow, ice, deepIce, white, red, cream, orange, dark, black, lit, cabin, blue, wood, skin, steel, green, pink] = [
    kit.mat("snow", { gain: 1.3, glow: 0.6 }), kit.mat("floe", { surface: "metal", gain: 1.2, glow: 0.5, grain: 0.06 }), kit.mat("deep ice", { surface: "water", gain: 1.3, glow: 0.35, grain: 0.08 }), kit.mat("white", { glow: 0.72 }),
    kit.mat("cloth", { glow: 0.5 }), kit.mat("wall", { gain: 1.1, glow: 0.56 }), kit.mat("roof", { glow: 0.45 }), kit.mat("dark", { glow: 0.3 }), kit.mat("black", { glow: 0.3 }), kit.mat("lit"), kit.mat("lit2"),
    kit.mat("pine", { glow: 0.4 }), kit.mat("wood", { glow: 0.4 }), kit.mat("skin", { surface: "wall", gain: 0.96, glow: 0.62 }), kit.mat("steel", { surface: "rock", gain: 1, glow: 0.4 }),
    kit.mat("aurora", { surface: "grass", gain: 1.4, glow: 1, soft: true }), kit.mat("aurora pink", { surface: "bloom", gain: 1.2, glow: 1, soft: true }),
  ];
  kit.mat("water", { gain: 0.95, glow: 0.2 });
  const brass = kit.mat("brass");

  // ── the frozen sea, its broken channel, and the plates that are next ──
  kit.sea({ w: WIDE, d: DEEP, y: -0.04, deep: 0.62, edge: 0.2, shore: () => 9 });
  const crack = (x: number, z: number) => Math.min(Math.abs(noise(x * 0.9, 7, z * 0.9)), Math.abs(noise(x * 1.1 + 4, 2, z * 1.1)));
  const icePaint = (x: number, y: number, z: number, ny: number): Paint => {
    if (ny < 0.55) return y > iceTop(x, z) - 0.05 ? { mat: snow, tone: 0.92 } : { mat: ice, tone: 0.95 + 0.12 * noise(x * 8, y * 14, z * 8) };
    if (crack(x, z) < 0.016) return { mat: deepIce, tone: 0.9 };
    const bare = noise(x * 1.3 + 2, 3, z * 1.3);
    return bare > 0.34 ? { mat: ice, tone: 1.06 + 0.06 * noise(x * 9, 1, z * 9) } : { mat: snow, tone: 0.96 + 0.06 * noise(x * 4, 1, z * 4) };
  };
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - WIDE - 0.01, Math.abs(z) - DEEP - 0.01, y - iceTop(x, z), -0.12 - y, -channel(x, z), ...[0, 1, 2].map((k) => 0.012 - plateAt(k, x, z))) * 0.7, [0, 0, 0], 3.6), (x, y, z, _nx, ny) => icePaint(x, y, z, ny));
  const plates = [[1.2, 0.34], [1.2, -0.34], [2.12, 0]].map(([along, side], k) => {
    const [x, z] = fromShip(along, side);
    const axis: Vec3 = k < 2 ? [HX, 0, HZ] : [HZ, 0, -HX];
    const part = scene.part({ pivot: [x, 0.05, z], axis });
    scene.add(shape((px, y, pz) => Math.max(plateAt(k, px, pz) + 0.012, y - iceTop(px, pz), -0.08 - y, Math.abs(px) - WIDE - 0.01, Math.abs(pz) - DEEP - 0.01) * 0.6, [x, 0, z], 0.85), (px, y, pz, _nx, ny) => icePaint(px, y, pz, ny), { part });
    return part;
  });
  for (let i = 0; i < 26; i += 1) {
    const [x, z] = fromShip(-0.95 - kit.rnd() * 1.9, kit.between(-0.36, 0.36));
    if (Math.abs(x) > WIDE - 0.1 || Math.abs(z) > DEEP - 0.1 || channel(x, z) > -0.08) continue;
    scene.add(facets(x, -0.03, z, kit.between(0.05, 0.11), 9, i + 3, 0.5), (_x, _y, _z, _nx, ny) => (ny > 0.5 ? snow : { mat: ice, tone: 1 }), { moves: DISC.wave });
  }
  for (const [x, z, r, s] of [[-2.56, -1.5, 0.36, 3], [-1.35, -1.72, 0.3, 8], [2.35, 0.32, 0.3, 5], [2.62, 0.62, 0.2, 11], [-0.65, -1.72, 0.24, 9], [0.62, -1.62, 0.34, 14], [0.3, -1.78, 0.22, 21]]) scene.add(facets(x, 0.06, z, r, 14, s, 1.05), (_x, y, _z, _nx, ny) => (ny > 0.5 ? { mat: snow, tone: 0.98 } : { mat: ice, tone: 0.86 + 0.5 * y }));

  // ── the ship ──
  const SHIP: Vec3 = [SX, 0, SZ];
  const vessel = scene.part({ pivot: SHIP, axis: [HZ, 0, -HX], swing: 0.006, beats: 2 });
  const beam = (z: number, y: number) => {
    const bow = z - (0.72 + 0.34 * clamp(y / 0.4, -0.4, 1.2));
    return 0.31 * (bow > 0 ? Math.sqrt(Math.max(0.0015, 1 - (bow / 0.4) ** 2)) : z < -1.02 ? 1 - 0.5 * (-1.02 - z) : 1);
  };
  const rail = (z: number) => 0.4 + 0.13 * step(0.55, 1.15, z);
  const hull = shape((x, y, z) => {
    const outer = Math.max((Math.abs(x) - beam(z, y) * (0.88 + 0.12 * clamp((y + 0.1) / 0.4, 0, 1))) * 0.75, -0.14 - y, y - rail(z), -1.24 - z, z - 1.12 - 0.34 * clamp(y / 0.4, -0.4, 1.2));
    const inner = Math.max((Math.abs(x) - beam(z, y) + 0.035) * 0.75, rail(z) - 0.09 - y, -1.2 - z, z - 1.12);
    return Math.max(outer, -inner) * 0.85;
  }, [0, 0.15, 0], 1.55);
  const strip = (lo: number, hi: number, y: number, from: number, to: number, post: number) => (v: number, up: number) => v > lo && v < hi && Math.abs(up - y) < to - from && fract((v + 9) / post) > 0.16;
  const [low, mid, bridge] = [strip(-0.22, 0.5, 0.53, 0, 0.032, 0.14), strip(-0.06, 0.48, 0.7, 0, 0.032, 0.14), strip(0.08, 0.52, 0.89, 0, 0.04, 0.12)];
  const tower = (x: number, y: number, z: number, nx: number, ny: number, nz: number): Paint => {
    if (ny > 0.6) return { mat: green2, tone: 1 };
    if (Math.abs(nx) > 0.6 && (low(z, y) || mid(z, y) || bridge(z, y))) return { mat: cabin, tone: 1 };
    if (nz > 0.6 && Math.abs(x) < 0.25 && (Math.abs(y - 0.53) < 0.03 || Math.abs(y - 0.7) < 0.03 || Math.abs(y - 0.89) < 0.04) && fract((x + 9) / 0.12) > 0.16) return { mat: cabin, tone: 1 };
    return { mat: cream, tone: y < 0.42 ? 0.85 : 1 };
  };
  const green2 = kit.mat("decks", { surface: "rock", gain: 1.15, glow: 0.35 });
  const ship = new Thing()
    .add(hull, (x, y, z, _nx, ny) => {
      if (ny > 0.6 && y < rail(z) - 0.05) return { mat: green2, tone: 0.95 };
      if (y > rail(z) - 0.03) return { mat: cream, tone: 1 };
      return { mat: y < 0.03 ? blue : red, tone: 0.98 + 0.06 * noise(x * 4, y * 9, z * 3) };
    })
    .add(box(0, 0.46, 0.16, 0.25, 0.15, 0.4, 0.02), tower)
    .add(box(0, 0.7, 0.21, 0.22, 0.1, 0.3, 0.02), tower)
    .add(box(0, 0.88, 0.3, 0.29, 0.085, 0.24, 0.02), tower)
    .add(box(0, 0.98, 0.29, 0.31, 0.016, 0.27, 0.008), { mat: red, tone: 1 })
    .add(shape((x, y, z) => Math.max(flat(x / 0.1, (z + 0.12) / 0.14) - 1, 0) === 0 ? Math.max((flat(x / 0.1, (z + 0.12) / 0.14) - 1) * 0.1, y - 1.06, 0.6 - y) : Math.max((flat(x / 0.1, (z + 0.12) / 0.14) - 1) * 0.1, y - 1.06, 0.6 - y), [0, 0.83, -0.12], 0.32), (_x, y) => (y > 1.0 ? { mat: black, tone: 1.5 } : Math.abs(y - 0.92) < 0.035 ? white : { mat: red, tone: 1 }))
    .add(together(pole([0, 0.98, 0.3], [0, 1.36, 0.3], 0.02, 0.012), pole([-0.1, 1.2, 0.3], [0.1, 1.2, 0.3], 0.01), pole([0, 0.42, 1.0], [0, 0.86, 0.96], 0.018, 0.012)), white)
    // A crane on the bow, folded.
    .add(together(cylinder(0, 0.46, 0.78, 0.06, 0.08, 0.01), pole([0, 0.52, 0.78], [0.02, 0.62, 1.1], 0.024, 0.018)), orange)
    // The deck behind, for the helicopter.
    .add(box(0, 0.4, -0.83, 0.29, 0.03, 0.36, 0.01), (x, _y, z, _nx, ny) => {
      if (ny < 0.6) return { mat: cream, tone: 0.95 };
      const r = flat(x, z + 0.83);
      return Math.abs(r - 0.23) < 0.022 ? white : { mat: green2, tone: 0.86 };
    })
    .add(together(...[-1, 1].flatMap((s) => [-0.05, 0.2, 0.45, 0.7].map((z) => sphere(s * 0.302, 0.22, z - 0.35, 0.034)))), (x) => (Math.abs(x) > 0.3 ? cabin : steel), { shadow: false })
    .lamp([0, 0.62, 0.95], { reach: 1.0, power: 0.9, group: 1 })
    .lamp([-0.55, 0.62, 0.15], { reach: 0.9, power: 0.8, group: 1 })
    .lamp([0.55, 0.62, 0.15], { reach: 0.9, power: 0.8, group: 1 })
    .lamp([0, 0.75, -0.7], { reach: 0.8, power: 0.7, group: 1 });
  scene.put(ship, SHIP, { yaw: HEAD, part: vessel });
  const at = (along: number, up: number, side = 0): Vec3 => {
    const [x, z] = fromShip(along, side);
    return [x, up, z];
  };
  const radar = scene.part({ pivot: at(0.3, 1.38), turns: 8 });
  scene.put(new Thing().add(box(0, 0, 0, 0.13, 0.024, 0.02, 0.008), red).add(cylinder(0, -0.02, 0, 0.02, 0.02), white), at(0.3, 1.38), { yaw: HEAD, part: radar });
  // Two searchlights that sweep over the ice ahead.
  const sweep = scene.part({ pivot: at(0.5, 1.03), swing: 0.16, beats: 2 });
  for (const s of [-1, 1]) {
    scene.put(new Thing().add(tipped(cylinder(0, 0, 0, 0.05, 0.05, 0.01), [0, 0, 0], [1, 0, 0], 1.75), (_x, _y, z) => (z > 0.03 ? lit : { mat: steel, tone: 1.1 }), { shadow: false }), at(0.52, 1.04, s * 0.2), { yaw: HEAD + s * 0.16, part: sweep });
    const ray = kit.beam(1.75, 0.045, 0.3, { count: 105, r: 0.0125 });
    const down = new Thing();
    for (const d of ray.discs) down.disc({ ...d, at: [d.at[0], d.at[1] - 0.36 * d.at[2], d.at[2]] });
    scene.put(down, at(0.56, 1.04, s * 0.2), { yaw: HEAD + s * 0.16, part: sweep });
  }
  scene.lamp(at(1.9, 0.5), { reach: 1.1, power: 1.0, group: 0, part: sweep });

  // ── the helicopter ──
  const PAD = at(-0.83, 0.44);
  // It takes off when somebody points, and lands again when they stop.
  const flight = scene.follower({ home: PAD, front: [Math.sin(HEAD + 0.5), 0, Math.cos(HEAD + 0.5)], from: [-2.3, 1.15, 0.85], to: [2.3, 2.3, 1.0], speed: 1.5 });
  const heli = scene.part({ pivot: PAD, axis: [Math.sin(HEAD + 0.5), 0, Math.cos(HEAD + 0.5)], with: { who: flight, pace: 5 }, swing: 0.1 });
  const copter = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.13, 0.05, 0.085, 0.085, 0.13), capsule([0, 0.15, -0.05], [0, 0.17, -0.3], 0.024)), (_x, y, z) => (z > 0.09 && y > 0.1 ? { mat: deepIce, tone: 1.1 } : { mat: orange, tone: 1 }))
    .add(together(box(0, 0.22, -0.3, 0.008, 0.06, 0.035, 0.004), box(0, 0.17, -0.28, 0.08, 0.008, 0.02, 0.004)), orange)
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.075, 0.012, -0.08], [s * 0.075, 0.012, 0.16], 0.011), pole([s * 0.075, 0.015, 0.05], [s * 0.04, 0.08, 0.05], 0.009)])), black)
    .add(cylinder(0, 0.225, 0.02, 0.014, 0.03), steel);
  scene.put(copter, PAD, { yaw: HEAD + 0.5, size: 1.15, part: heli });
  const rotor = scene.part({ pivot: PAD, turns: 26, with: { who: flight } });
  const blades = new Thing();
  for (let k = 0; k < 3; k += 1) blades.add(shape((x, y, z) => {
    const [c, s] = [Math.cos(k * 2.0944), Math.sin(k * 2.0944)];
    const [u, v] = [x * c + z * s, -x * s + z * c];
    return Math.max(Math.abs(y - 0.262) - 0.014, Math.abs(v) - 0.02, Math.abs(u - 0.15) - 0.15) * 0.9;
  }, [0, 0.262, 0], 0.34), { mat: black, tone: 2 });
  scene.put(blades, PAD, { yaw: HEAD, size: 1.15, part: rotor });

  // ── a mother bear, and her cub on a slope of ice ──
  const [BX, BZ] = [-1.62, 1.42];
  const bearFur = (_x: number, y: number): Paint => ({ mat: white, tone: 0.9 + 0.2 * clamp(y / 0.5, 0, 1) });
  const mother = scene.part({ pivot: [BX, 0.1, BZ], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(melted(0.06, ellipsoid(0, 0.19, -0.02, 0.17, 0.19, 0.16), sphere(0, 0.42, 0.04, 0.095), ellipsoid(0, 0.4, 0.13, 0.052, 0.045, 0.06)), bearFur)
    .add(together(capsule([-0.1, 0.05, 0.1], [-0.12, 0.04, 0.22], 0.052), capsule([0.1, 0.05, 0.1], [0.12, 0.04, 0.22], 0.052), capsule([-0.14, 0.28, 0.05], [-0.13, 0.14, 0.17], 0.045), capsule([0.14, 0.3, 0.04], [0.25, 0.42, 0.08], 0.042), sphere(0.27, 0.45, 0.085, 0.05)), bearFur)
    .add(together(sphere(-0.078, 0.505, 0.03, 0.03), sphere(0.078, 0.505, 0.03, 0.03)), bearFur)
    .add(together(sphere(0, 0.418, 0.187, 0.022), sphere(-0.04, 0.452, 0.118, 0.014), sphere(0.04, 0.452, 0.118, 0.014)), black, { shadow: false }), [BX, iceTop(BX, BZ) - 0.01, BZ], { yaw: 0.45, size: 1.1, part: mother, looks: 0.7 });
  // The slope goes down to the left.
  const [CX, CZ] = [-2.3, 1.02];
  const slope = (x: number) => 0.1 + 0.46 * step(-0.42, 0.34, x - CX);
  scene.add(shape((x, y, z) => Math.max(y - slope(x) - 0.02 * noise(x * 5, 1, z * 5), Math.abs(x - CX - 0.1) - 0.52, Math.abs(z - CZ) - 0.23 - 0.05 * noise(x * 4, 2, z * 4), -y) * 0.6, [CX + 0.1, 0.25, CZ], 0.72), (x, y, z, _nx, ny) => (Math.abs(z - CZ) < 0.12 && ny > 0.4 ? { mat: deepIce, tone: 1.15 } : ny > 0.5 ? { mat: snow, tone: 1 } : { mat: ice, tone: 0.86 + 0.5 * y + 0.1 * noise(x * 6, y * 6, z * 6) }));
  const CUB: Vec3 = [CX + 0.36, slope(CX + 0.36), CZ];
  const cub = scene.part({ pivot: CUB, axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(melted(0.035, ellipsoid(0, 0.065, 0, 0.07, 0.062, 0.115), sphere(0, 0.13, 0.11, 0.062), ellipsoid(0, 0.115, 0.165, 0.032, 0.027, 0.034)), bearFur)
    .add(together(sphere(-0.05, 0.18, 0.1, 0.02), sphere(0.05, 0.18, 0.1, 0.02), capsule([-0.06, 0.04, 0.08], [-0.1, 0.02, 0.16], 0.026), capsule([0.06, 0.04, 0.08], [0.1, 0.02, 0.16], 0.026), capsule([-0.05, 0.03, -0.09], [-0.08, 0.02, -0.16], 0.026), capsule([0.05, 0.03, -0.09], [0.08, 0.02, -0.16], 0.026)), bearFur)
    .add(together(sphere(0, 0.125, 0.197, 0.014), sphere(-0.026, 0.148, 0.16, 0.01), sphere(0.026, 0.148, 0.16, 0.01)), black, { shadow: false }), CUB, { yaw: -Math.PI / 2 + 0.35, size: 1.15, part: cub, looks: 0.7 });
  const flurry = scene.burst({ at: [CX - 0.36, 0.16, CZ], count: 46, mat: [snow, white], r: 0.028, speed: 1.15, gravity: 2.6, seconds: 1.1, spread: 0.7, wide: 0.08, way: [-0.7, 0.9, 0.1] });

  // ── the people who bore for old ice ──
  const [DX, DZ] = [0.3, 1.42];
  const floor = iceTop(DX, DZ);
  for (let k = 0; k < 3; k += 1) scene.add(pole([DX + Math.cos(k * 2.09 + 0.5) * 0.24, floor, DZ + Math.sin(k * 2.09 + 0.5) * 0.2], [DX, floor + 0.92, DZ], 0.018, 0.013), { mat: steel, tone: 1.25 });
  scene.add(cylinder(DX, floor + 0.005, DZ, 0.1, 0.014, 0.006), { mat: deepIce, tone: 0.7 });
  const core = scene.part({ pivot: [DX, -0.2, DZ], shown: [0, 0.62, 0] });
  scene.put(new Thing().add(cylinder(0, 0, 0, 0.066, 0.29, 0.01), (_x, y) => {
    const k = Math.floor((y + 9) / 0.052) % 5;
    return k === 1 ? { mat: white, tone: 1 } : k === 3 ? { mat: blue, tone: 1.3 } : { mat: deepIce, tone: 1.15 };
  }).add(together(ellipsoid(0, 0.045, 0.062, 0.042, 0.02, 0.012), shape((x, y, z) => Math.max(Math.abs(y - 0.045) - (x - 0.03) * 0.7, x - 0.07, 0.03 - x, Math.abs(z - 0.06) - 0.012), [0.05, 0.045, 0.06], 0.05)), orange, { shadow: false }), [DX, -0.2, DZ], { yaw: 0.3, part: core });
  const chips = scene.burst({ at: [DX, floor + 0.05, DZ], count: 24, mat: [white, ice], r: 0.022, speed: 0.95, gravity: 2.4, seconds: 0.9, spread: 1.0, wide: 0.06 });
  scene.put(person(kit, { coat: "roof", legs: "dark", hat: "hood", hatMat: "roof", skin }), [DX + 0.42, iceTop(DX + 0.42, DZ + 0.06), DZ + 0.06], { yaw: -0.75, size: 1.15, looks: 0.8 });
  scene.put(person(kit, { coat: "pine", legs: "dark", hat: "hood", hatMat: "pine", skin, wave: true }), [DX - 0.42, iceTop(DX - 0.42, DZ - 0.02), DZ - 0.02], { yaw: 0.9, size: 1.15, looks: 0.8 });
  scene.put(kit.crate(0.18), [DX + 0.72, iceTop(DX + 0.7, DZ + 0.1) - 0.01, DZ + 0.1], { yaw: 0.4 });

  // ── a sauna, and the hole beside it ──
  const [UX, UZ] = [-1.86, -1.1];
  const ground = iceTop(UX, UZ);
  scene.put(new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.32, Math.min(flat(x, y - 0.25) - 0.27, 9), -0.02 - y), [0, 0.25, 0], 0.45), (x, y, z, _nx, _ny, nz) => {
      if (nz > 0.6) return Math.abs(x) < 0.085 && y < 0.4 ? { mat: dark, tone: 1 } : flat(x, y - 0.25) > 0.235 ? { mat: dark, tone: 1.2 } : { mat: wood, tone: fract((x + 9) / 0.07) < 0.16 ? 0.75 : 1.05 };
      if (Math.abs(Math.abs(z) - 0.22) < 0.02) return { mat: steel, tone: 1 };
      return { mat: wood, tone: fract((Math.atan2(y - 0.25, x) + 9) / 0.24) < 0.14 ? 0.72 : 1 };
    })
    .add(box(0, 0.29, 0.325, 0.045, 0.045, 0.012, 0.004), cabin, { shadow: false })
    .add(cylinder(0.08, 0.6, -0.12, 0.035, 0.12, 0.006), black)
    .add(shape((x, y, z) => Math.max(Math.abs(z) - 0.33, Math.abs(flat(x, y - 0.25) - 0.285) - 0.03, 0.42 - y), [0, 0.5, 0], 0.42), snow)
    .lamp([0, 0.34, 0.5], { reach: 0.8, power: 1.1, group: 1, halo: 0.35 }), [UX, ground, UZ], { yaw: 0.45 });
  scene.put(kit.steam(26, 0.03), [UX + 0.02, ground + 0.76, UZ - 0.13]);
  const HOLE: Vec3 = [UX - 0.52, 0.02, UZ + 0.52];
  scene.add(cylinder(HOLE[0], iceTop(HOLE[0], HOLE[2]) + 0.004, HOLE[2], 0.2, 0.012, 0.006), (x, _y, z) => (flat(x - HOLE[0], z - HOLE[2]) > 0.165 ? { mat: ice, tone: 1.15 } : { mat: blue, tone: 0.8 }));
  const [WX, WZ] = [UX + 0.12, UZ + 0.52];
  const swimmer = scene.part({ pivot: [WX, iceTop(WX, WZ), WZ], axis: [0, 0, 1] });
  scene.put(person(kit, { coat: red, legs: skin, skin, hat: "hood", hatMat: "white", wave: true }), [WX, iceTop(WX, WZ), WZ], { yaw: -0.5, size: 1.02, part: swimmer, looks: 0.8 });
  const plunge = scene.burst({ at: [HOLE[0], 0.14, HOLE[2]], count: 60, mat: [kit.mat("splash", { glow: 0.55 }), white], r: 0.032, speed: 1.7, gravity: 3.4, seconds: 1.1, spread: 0.55, wide: 0.1 });

  // ── narwhals in the open water behind the ship ──
  const [NX, NZ] = fromShip(-1.78, 0.02);
  const pod = scene.part({ pivot: [NX, -0.3, NZ], axis: [HZ, 0, -HX], shown: [0, 0.42, 0], near: { reach: 0.6, at: [NX, 0.06, NZ], move: [0, 0.2, 0], stays: 1 } });
  const narwhal = new Thing()
    .add(melted(0.03, ellipsoid(0, 0, 0, 0.085, 0.085, 0.22), sphere(0, 0.012, 0.17, 0.066)), (x, y, z) => ({ mat: y < -0.02 ? white : steel, tone: noise(x * 16, y * 16, z * 16) > 0.25 ? 0.8 : 1.15 }))
    .add(pole([0, 0.02, 0.2], [0, 0.09, 0.58], 0.019, 0.006), (_x, _y, z) => ({ mat: cream, tone: fract(z / 0.05) < 0.4 ? 0.78 : 1.05 }))
    .add(together(sphere(-0.056, 0.03, 0.19, 0.012), sphere(0.056, 0.03, 0.19, 0.012)), black, { shadow: false })
    .add(ellipsoid(0, 0, -0.25, 0.1, 0.014, 0.04), steel);
  for (const [side, back, size] of [[-0.19, 0, 1.15], [0.17, 0.12, 1.3], [0.0, 0.3, 0.95]]) {
    const [x, z] = fromShip(-1.78 - back, side);
    scene.put(narwhal, [x, -0.31, z], { yaw: HEAD + side * 1.4, size, part: pod });
  }
  const ripple = scene.burst({ at: [NX, 0.03, NZ], count: 44, mat: [kit.mat("splash"), white], r: 0.026, speed: 1.05, gravity: 2.6, seconds: 1.1, spread: 1.0, wide: 0.22 });

  // ── a penguin who took the wrong turn ──
  const [PX, PZ] = [2.42, 1.2];
  const lost = scene.part({ pivot: [PX, 0.1, PZ] });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.155, 0, 0.09, 0.145, 0.082), sphere(0, 0.31, 0.008, 0.066)), (x, y, z) => ((y < 0.27 ? z > 0.012 && Math.abs(x) < 0.066 : z > 0.036 && Math.abs(Math.abs(x) - 0.03) < 0.026 && y < 0.335) ? white : { mat: black, tone: 1.2 }))
    .add(tipped(cone(0, 0.305, 0.09, 0.022, 0.003, 0.032), [0, 0.305, 0.09], [1, 0, 0], Math.PI / 2), orange)
    .add(together(ellipsoid(-0.04, 0.012, 0.035, 0.034, 0.016, 0.052), ellipsoid(0.04, 0.012, 0.035, 0.034, 0.016, 0.052)), orange)
    .add(together(sphere(-0.034, 0.328, 0.06, 0.012), sphere(0.034, 0.328, 0.06, 0.012)), black, { shadow: false })
    .add(together(tipped(ellipsoid(-0.105, 0.17, 0, 0.016, 0.09, 0.038), [-0.09, 0.24, 0], [0, 0, 1], -0.38), capsule([0.085, 0.23, 0], [0.13, 0.13, 0.03], 0.022)), { mat: black, tone: 1.2 })
    .add(together(box(0.15, 0.065, 0.03, 0.035, 0.06, 0.085, 0.012), pole([0.15, 0.135, 0.005], [0.15, 0.135, 0.055], 0.01)), (_x, y) => (Math.abs(y - 0.085) < 0.012 ? brass : { mat: red, tone: 1 }))
    .add(together(cylinder(0, 0.35, 0, 0.095, 0.008, 0.005), cone(0, 0.38, 0, 0.055, 0.035, 0.03)), kit.mat("straw", { surface: "light", gain: 0.7, glow: 0.5 })), [PX, iceTop(PX, PZ), PZ], { yaw: 0.1, size: 1.25, part: lost, looks: 1 });
  const [QX, QZ] = [2.0, 1.02];
  const post = iceTop(QX, QZ);
  scene.add(pole([QX, post - 0.05, QZ], [QX, post + 0.62, QZ], 0.026, 0.022), { mat: wood, tone: 1 });
  for (const [y, way] of [[0.49, -1], [0.235, 1]]) scene.add(shape((x, py, z) => {
    const u = (x - QX) * way;
    return Math.max(Math.abs(py - post - y) - 0.115 + Math.max(0, u - 0.16) * 0.95, -0.18 - u, u - 0.29, Math.abs(z - QZ - 0.03) - 0.018) * 0.8;
  }, [QX, post + y, QZ + 0.03], 0.36), { mat: cream, tone: 1.05 });
  written(scene, "N", { at: [QX - 0.02, post + 0.41, QZ + 0.054], size: 0.032, mat: red });
  written(scene, "S", { at: [QX + 0.02, post + 0.15, QZ + 0.054], size: 0.034, mat: blue });

  // ── a walrus ──
  const [LX, LZ] = [1.36, 1.2];
  const hide = kit.mat("hide", { surface: "wood", gain: 1.12, glow: 0.42 });
  const walrus = scene.part({ pivot: [LX, 0.1, LZ], axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(melted(0.07, ellipsoid(0, 0.17, -0.06, 0.19, 0.17, 0.2), ellipsoid(0.02, 0.12, -0.3, 0.13, 0.11, 0.2), sphere(0, 0.37, 0.05, 0.115)), (x, y, z) => ({ mat: hide, tone: 1 + 0.12 * noise(x * 9, y * 9, z * 9) }))
    .add(together(ellipsoid(-0.046, 0.335, 0.145, 0.055, 0.045, 0.04), ellipsoid(0.046, 0.335, 0.145, 0.055, 0.045, 0.04)), { mat: cream, tone: 0.92 })
    .add(together(pole([-0.05, 0.31, 0.155], [-0.062, 0.13, 0.19], 0.019, 0.009), pole([0.05, 0.31, 0.155], [0.062, 0.13, 0.19], 0.019, 0.009)), white)
    .add(together(sphere(0, 0.372, 0.168, 0.02), sphere(-0.05, 0.42, 0.133, 0.014), sphere(0.05, 0.42, 0.133, 0.014)), black, { shadow: false })
    .add(together(tipped(ellipsoid(-0.21, 0.04, 0.08, 0.1, 0.022, 0.06), [-0.14, 0.05, 0.05], [0, 1, 0], 0.5), tipped(ellipsoid(0.21, 0.04, 0.08, 0.1, 0.022, 0.06), [0.14, 0.05, 0.05], [0, 1, 0], -0.5), ellipsoid(0.06, 0.05, -0.52, 0.11, 0.022, 0.05)), { mat: hide, tone: 0.8 }), [LX, iceTop(LX, LZ) - 0.01, LZ], { yaw: 0.2, size: 1.2, part: walrus, looks: 0.7 });
  const laugh = scene.burst({ at: [LX, 0.62, LZ + 0.16], count: 14, mat: kit.mat("mist", { glow: 0.7 }), r: 0.034, speed: 0.45, gravity: -0.3, seconds: 1.4, spread: 0.7, wide: 0.05, way: [0.2, 1, 0.5] });

  // ── the northern lights come down, and the ship goes to work ──
  const curtain: Parameters<typeof burstOf>[2] = [];
  for (let k = 0; k < 74; k += 1) {
    const u = k / 73;
    const x = mix(-2.6, 2.5, u);
    const z = -0.7 + 0.35 * Math.sin(u * 9);
    const foot = 1.42 + 0.2 * Math.sin(u * 7 + 1) + 0.09 * Math.sin(u * 23);
    for (let j = 0; j < 7; j += 1) curtain.push({ at: [x + 0.02 * j, foot + j * 0.078, z], faces: [0.1, 1, 0], r: 0.06 * (1 - j * 0.09), mat: j < 4 ? green : pink, start: clamp(0.8 * u + 0.03 * j, 0, 1), light: [1, 1, 0, 0] });
  }
  const aurora = burstOf(scene, { speed: 0.1, gravity: 0, seconds: 4.6 }, curtain);
  const BOW = at(1.42, 0.12);
  const shards = scene.burst({ at: BOW, count: 150, mat: [white, ice, deepIce], r: 0.046, speed: 1.9, gravity: 3.6, seconds: 1.3, spread: 1.1, wide: 0.26 });
  const PIPE = at(-0.12, 1.1);
  const blast = scene.burst({ at: PIPE, count: 60, mat: kit.mat("horn steam", { surface: "snow", gain: 1, glow: 0.75, soft: true }), r: 0.06, speed: 1.1, gravity: -0.15, seconds: 1.8, spread: 0.4, wide: 0.05 });
  const push = (part: number, turn = 0) => [act.go(part, 1.9, { move: [-HX * 0.26, 0, -HZ * 0.26] }), act.go(part, 4.6, { move: [HX * 0.42, 0.02, HZ * 0.42], turn, after: 1.25 })];

  scene.spot("Stir the northern lights", at(0.3, 1.36), 0.2, act.burst(aurora), act.spin(radar, 2.4, 4));
  scene.spot("Send up the helicopter", { who: flight, at: [PAD[0], PAD[1] + 0.15, PAD[2]] }, 0.3, act.send(flight, [1.6, 2.1, 0.95], 2.6), act.send(flight, [-1.6, 1.9, 0.95], 2.6, 2.8));
  scene.spot("Switch the searchlights", at(0.52, 1.02), 0.18, act.lamps(0));
  scene.spot("Switch the cabin lights", at(0.15, 0.62), 0.3, act.lamps(1));
  scene.spot("Pull old ice from the deep", [DX, floor + 0.35, DZ], 0.32, act.burst(chips), act.go(core, 5, { move: [0, 0.66, 0], turn: 1.2 }));
  scene.spot("Show the lost penguin the way", [PX, 0.36, PZ], 0.3, act.spin(lost, 2.2, 2, { move: [0, 0.1, 0] }), act.hop(lost, 0.5, 0.14, { after: 2.3 }), ...roundTrip(lost, 5, [-0.62, 0, 0.42], 2.9));
  scene.spot("Tickle the walrus", [LX, 0.34, LZ], 0.32, act.swing(walrus, 2.2, { turn: 0.16 }), act.hop(walrus, 0.5, 0.05), act.burst(laugh, 0.2), act.burst(laugh, 1.6));
  scene.spot("Slide the bear cub down", [CUB[0], CUB[1] + 0.1, CUB[2]], 0.26, act.go(cub, 3.6, { move: [-0.72, -0.44, 0], turn: 0.1 }), act.burst(flurry, 0.95), act.swing(mother, 2.4, { turn: 0.16, after: 1.0 }));
  scene.spot("Wave to the mother bear", [BX, 0.4, BZ], 0.3, act.swing(mother, 2.4, { turn: 0.2 }), act.hop(mother, 0.6, 0.06));
  scene.spot("Take a plunge from the sauna", [WX, 0.35, WZ], 0.3, act.go(swimmer, 4.4, { move: [HOLE[0] - WX, -0.52, HOLE[2] - WZ], turn: 2.6 }), act.bow(swimmer, 1.67, [0, 0.62, 0]), act.bow(swimmer, 1.67, [0, 0.62, 0], 2.73), act.burst(plunge, 1.05));
  scene.spot("Call the narwhals up", [NX, 0.08, NZ], 0.4, act.go(pod, 5, { move: [0, 0.42, 0], turn: -0.42 }), act.burst(ripple, 0.6), act.burst(ripple, 3.6));
  scene.spot("Ram the ice ahead", BOW, 0.5, act.burst(blast), ...push(vessel, -0.05), ...push(radar), ...push(sweep), ...push(heli), ...push(rotor), act.burst(shards, 2.1), act.go(plates[0], 5, { turn: -0.75, move: [HZ * 0.14, 0.02, -HX * 0.14], after: 1.9 }), act.go(plates[1], 5, { turn: 0.75, move: [-HZ * 0.14, 0.02, HX * 0.14], after: 1.9 }), act.go(plates[2], 5, { turn: 0.55, move: [HX * 0.1, 0.03, HZ * 0.1], after: 2.1 }), act.burst(shards, 2.9));
  return scene;
}
