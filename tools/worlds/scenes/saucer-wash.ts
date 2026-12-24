import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { beast, burstOf, lathe, spelt } from "../extras";
import { Kit, type Colour } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, onSkin, pole, ring, shape, sphere, tipped, together, uneven, without, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
/** The rock it all stands on: half its length and half its width. */
const [LONG, WIDE] = [3.05, 1.55];
const PITS: [number, number, number, number][] = [[1.66, 0.86, 0.25, 0.3], [-2.05, 0.98, 0.15, 0.09], [0.52, 1.18, 0.12, 0.08], [2.62, 0.35, 0.14, 0.08], [-2.72, -0.42, 0.13, 0.08]];
const ground = (x: number, z: number) => PITS.reduce((up, [cx, cz, r, deep]) => {
  const d = flat(x - cx, z - cz) / r;
  return d > 1.7 ? up : up + (d < 1 ? -deep * (1 - d ** 4) : 0) + 0.055 * Math.exp(-(((d - 1.08) / 0.2) ** 2));
}, 0.018 * noise(x * 3, 1, z * 3));

export function saucerWash(): Scene {
  const scene = new Scene("saucer-wash", "Saucer wash", { rock: "#7C78AE", grass: "#83E27E", wall: "#F6F0FF", roof: "#FF8F45", wood: "#8E6450", water: "#45C4EE", light: "#FFE16B", pine: "#5C4BCB", cloth: "#F0447C", bloom: "#FFB2DA", metal: "#B9C2E4", snow: "#FFFFFF" });
  scene.about = "The only car wash for light years, and the queue is long. One customer sent a cow ahead in a bubble.";
  scene.words = "ufo flying saucer alien aliens car wash asteroid robot rocket dog bath cow bubble bubbles foam soap brushes taxi octopus satellite worm vending machine space neon hose";
  scene.view = { yaw: 0.28, pitch: 0.32, distance: 20, target: [0, 0.62, 0] };
  scene.headroom = 0.24;
  scene.light = "night";
  scene.key = [-0.4, 0.7, 0.6];
  scene.lampColour = "#FFE6B8";
  scene.sky = skyLike("light-prism", { stops: ["#120A33", "#4B2BA8", "#E0559E", "#FFC48A", "#8FE6F0"], params: { a: 60, b: 0.15 }, loop: 40 });
  const kit = new Kit(scene, 2311);
  const [rock, white, pink, rose, blue, violet, gold, orange, green, black, steel, iron, wood, foam, neon, glow, glass, dark] = [
    kit.mat("rock", { gain: 1.08, glow: 0.42 }), kit.mat("white", { glow: 0.6 }), kit.mat("cloth", { glow: 0.55 }), kit.mat("bloom", { glow: 0.56 }), kit.mat("water", { glow: 0.55 }), kit.mat("pine", { glow: 0.5 }), kit.mat("gold", { surface: "light", gain: 0.88, glow: 0.62 }), kit.mat("roof", { glow: 0.55 }),
    kit.mat("green", { surface: "grass", gain: 0.95, glow: 0.62 }), kit.mat("black"), kit.mat("metal", { gain: 1.08, glow: 0.62 }), kit.mat("iron", { glow: 0.4 }), kit.mat("wood", { glow: 0.42 }), kit.mat("foam", { surface: "snow", gain: 1, glow: 0.86 }), kit.mat("neon", { surface: "bloom", gain: 1.1, glow: 1, group: 1 }), kit.mat("glow"),
    kit.mat("glass", { surface: "water", gain: 1.5, glow: 1, soft: true }), kit.mat("dark", { glow: 0.36 }),
  ];
  const open: [number, number, number, number] = [1, 1, 0, 0];
  const eye = (t: Thing, at: Vec3, r = 0.013, mat = black) => t.disc({ at, faces: [at[0] * 3, 0, 1], r, mat, light: open });

  // ── the rock, with the road over it ──
  scene.add(shape((x, y, z) => Math.max((flat(flat(x / LONG, z / WIDE), Math.min(0, y) / 1.15) - 1) * 0.95 + 0.07 * noise(x * 1.6, y * 1.6, z * 1.6) + 0.03 * noise(x * 5, y * 5, z * 5), (y - ground(x, z)) * 0.7), [0, -0.5, 0], 3.3), (x, y, z, _nx, ny) => {
    const pit = PITS.some(([cx, cz, r]) => flat(x - cx, z - cz) < r * 0.96 && y > -0.5);
    if (ny > 0.4 && y > -0.35) return pit ? { mat: x > 1.3 && x < 1.9 ? black : rock, tone: 0.62 } : { mat: rock, tone: 1.02 + 0.12 * noise(x * 4, 1, z * 4) };
    return { mat: rock, tone: 0.74 + 0.22 * noise(x * 2.2, y * 5, z * 2.2) - (Math.hypot(noise(x * 1.7, y * 1.7, z * 1.7) - 0.62) < 0.1 ? 0.2 : 0) };
  });
  scene.add(box(0, 0.018, 0, LONG - 0.24, 0.02, 0.44, 0.008), (x, _y, z) => {
    if (Math.abs(Math.abs(z) - 0.38) < 0.03) return fract((x + 9) / 0.2) < 0.55 ? gold : { mat: iron, tone: 0.8 };
    const arrow = fract((x + 9) / 0.62) * 0.62 + Math.abs(z) * 1.1;
    return x < -0.95 && Math.abs(z) < 0.17 && arrow > 0.3 && arrow < 0.39 ? white : { mat: iron, tone: 0.8 };
  });

  // ── the wash itself: a tiled wall, a roof, its brushes and a fan ──
  const [IN, OUT, TOP] = [-0.86, 1.36, 1.14];
  scene.add(box((IN + OUT) / 2, TOP / 2, -0.62, (OUT - IN) / 2, TOP / 2, 0.04, 0.008), (x, y) => (y < 0.16 ? { mat: violet, tone: 0.95 } : { mat: fract((x + 9) / 0.37) < 0.5 ? rose : white, tone: 0.86 }));
  scene.add(box((IN + OUT) / 2, TOP + 0.03, -0.1, (OUT - IN) / 2 + 0.09, 0.05, 0.62, 0.02), (x, _y, _z, _nx, ny, nz) => (Math.abs(ny) > 0.6 ? { mat: violet, tone: ny > 0 ? 1.05 : 0.8 } : nz > 0.5 ? (fract((x + 9) / 0.16) < 0.5 ? pink : white) : violet));
  for (const x of [IN + 0.02, OUT - 0.02]) scene.add(cylinder(x, TOP / 2, 0.45, 0.034, TOP / 2), (_x, y) => (fract(y / 0.2) < 0.5 ? white : pink));
  const SIGN: Vec3 = [(IN + OUT) / 2, TOP + 0.17, 0.3];
  scene.add(box(SIGN[0], SIGN[1] + 0.21, SIGN[2] - 0.06, 0.78, 0.28, 0.035, 0.03), (x, y) => (Math.abs(Math.abs(x - SIGN[0]) - 0.74) < 0.022 || Math.abs(Math.abs(y - SIGN[1] - 0.21) - 0.245) < 0.02 ? gold : { mat: violet, tone: 0.62 }));
  for (const x of [-0.5, 0.5]) scene.add(pole([SIGN[0] + x, TOP + 0.05, SIGN[2] - 0.07], [SIGN[0] + x, TOP + 0.2, SIGN[2] - 0.07], 0.022), iron);
  const word = spelt("WASH");
  const S = 0.078;
  for (const [i, j] of word.cells) for (let k = 0; k < 16; k++) scene.disc({ at: [SIGN[0] + (i - word.across / 2 + ((k % 4) + 0.5) / 4) * S, SIGN[1] + 0.02 + (j + (Math.floor(k / 4) + 0.5) / 4) * S, SIGN[2] - 0.018], faces: [0, 0, 1], r: 0.0165, mat: neon, light: open });
  for (const x of [-0.45, 0.45]) scene.lamp([SIGN[0] + x, SIGN[1] + 0.2, SIGN[2] + 0.25], { reach: 1.1, power: 0.8, group: 1, halo: 0.75 });
  for (const x of [-0.3, 0.8]) scene.lamp([x, 0.92, 0.1], { reach: 1.2, power: 1, group: 0, halo: 0 });
  /** A brush: bristles in a spiral of two colours, so that its turning shows. */
  const brush = (r: number, half: number, a: Colour, b: Colour) =>
    new Thing()
      .add(shape((x, y, z) => { const u = Math.atan2(z, x); return Math.max(flat(x, z) - r - 0.02 * Math.cos(u * 11 + y * 9), Math.abs(y) - half) * 0.7; }, [0, 0, 0], half + r), (x, y, z) => ({ mat: (fract((Math.atan2(z, x) / TAU) * 2 + y * 1.6 + 9) < 0.5 ? a : b) as number, tone: 1.02 }))
      .add(cylinder(0, 0, 0, 0.03, half + 0.05), iron);
  const [LEFT, RIGHT]: Vec3[] = [[-0.6, 0.56, -0.4], [-0.6, 0.56, 0.42]];
  const rollers = [LEFT, RIGHT].map((at) => scene.part({ pivot: at, axis: [0, 1, 0] }));
  scene.put(brush(0.14, 0.44, pink, white), LEFT, { part: rollers[0] });
  scene.put(brush(0.13, 0.44, blue, white), RIGHT, { part: rollers[1] });
  const OVER: Vec3 = [0.14, 0.94, -0.05];
  const top = scene.part({ pivot: OVER, axis: [0, 0, 1] });
  const lying = new Thing().add(shape((x, y, z) => { const u = Math.atan2(y, x); return Math.max(flat(x, y) - 0.15 - 0.02 * Math.cos(u * 11 + z * 9), Math.abs(z) - 0.44) * 0.7; }, [0, 0, 0], 0.6), (x, y, z) => ({ mat: fract((Math.atan2(y, x) / TAU) * 2 + z * 1.6 + 9) < 0.5 ? green : white, tone: 1.02 }));
  scene.put(lying, OVER, { part: top });
  // The fan at the end, in its ring on the wall.
  const FAN: Vec3 = [1.0, 0.62, -0.5];
  const fan = scene.part({ pivot: FAN, axis: [0, 0, 1] });
  scene.add(tipped(ring(FAN[0], FAN[1], FAN[2], 0.31, 0.034), FAN, [1, 0, 0], Math.PI / 2), steel);
  scene.add(tipped(cylinder(FAN[0], FAN[1], FAN[2] - 0.05, 0.3, 0.01), [FAN[0], FAN[1], FAN[2] - 0.05], [1, 0, 0], Math.PI / 2), { mat: dark, tone: 0.7 });
  scene.add(together(...[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * TAU; return tipped(ellipsoid(FAN[0] + 0.15 * Math.cos(a), FAN[1] + 0.15 * Math.sin(a), FAN[2], 0.13, 0.06, 0.014), [FAN[0] + 0.15 * Math.cos(a), FAN[1] + 0.15 * Math.sin(a), FAN[2]], [0, 0, 1], a); })), orange, { part: fan });
  scene.add(sphere(FAN[0], FAN[1], FAN[2] + 0.02, 0.055), gold, { part: fan });
  scene.put(kit.bubbles(22, 0.34), [-0.5, 0.1, 0.15]);
  scene.put(kit.bubbles(14, 0.3), [0.3, 0.1, 0.2]);
  // What has run off: foam along the edge of the road.
  for (let i = 0; i < 80; i++) { const x = kit.between(-0.8, 0.75); scene.disc({ at: [x, 0.05 + kit.between(0, 0.04), kit.between(0.3, 0.52)], faces: [0, 0.8, 0.5], r: kit.between(0.026, 0.055), mat: foam, light: [1, 0.9, 0, 0] }); }
  const suds = burstOf(scene, { speed: 0.42, gravity: 0.5, seconds: 3.4 }, Array.from({ length: 110 }, (_, i) => ({ at: [kit.between(-0.75, 0.3), kit.between(0.3, 0.85), kit.between(-0.25, 0.4)] as Vec3, faces: [Math.sin(i * 2.4), kit.between(0.2, 1), Math.abs(Math.cos(i * 2.4)) + 0.3] as Vec3, r: kit.between(0.026, 0.056), mat: foam, start: kit.rnd(), light: open })));

  // ── the customer whose turn it is ──
  const SHIP: Vec3 = [-1.62, 0.4, 0.02];
  const ship = scene.part({ pivot: SHIP, axis: [0, 0, 1], move: [0, 0.022, 0], swing: 0.03, beats: 5 });
  const hull = shape((x, y, z) => { const r = flat(x, z); return Math.max(flat(r, y * (y > 0 ? 2.7 : 2.3)) - 0.44, Math.abs(y) - 0.17) * 0.42; }, [0, 0, 0], 0.48);
  const saucer = new Thing()
    .add(hull, (x, y, z) => (Math.abs(y) < 0.028 ? violet : { mat: steel, tone: 1.08 + (fract((Math.atan2(z, x) / TAU) * 12 + 9) < 0.07 ? -0.3 : 0) }))
    .add(ring(0, 0.125, 0, 0.215, 0.022), gold)
    .add(melted(0.02, ellipsoid(0, 0.17, 0, 0.075, 0.07, 0.06), capsule([0, 0.2, 0], [0, 0.24, 0], 0.03)), green)
    .add(melted(0.02, ellipsoid(0, 0.295, 0, 0.1, 0.078, 0.078), sphere(0, 0.255, 0.03, 0.05)), green)
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.045, 0.35, 0], [s * 0.085, 0.43, 0], 0.011), sphere(s * 0.09, 0.445, 0, 0.022)])), { mat: green, tone: 1.15 });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; saucer.disc({ at: [Math.cos(a) * 0.442, 0, Math.sin(a) * 0.442], faces: [Math.cos(a), 0.1, Math.sin(a)], r: 0.026, mat: i % 2 ? glow : pink, light: open }); }
  for (const [x, y, r] of [[-0.045, 0.305, 0.021], [0.045, 0.305, 0.021], [0, 0.335, 0.016]]) for (let k = 0; k < 3; k++) saucer.disc({ at: [x, y + k * 0.009 - 0.009, 0.079], faces: [x * 5, 0.2, 1], r, mat: black, light: open });
  // The glass over its head, as thin as a line.
  for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI; saucer.disc({ at: [Math.cos(a) * 0.21, 0.13 + Math.sin(a) * 0.36, 0.05], faces: [0, 0, 1], r: 0.0125, mat: glass, light: open }); }
  for (let i = 0; i < 6; i++) { const a = 2.0 + i * 0.12; saucer.disc({ at: [Math.cos(a) * 0.165, 0.13 + Math.sin(a) * 0.29, 0.1], faces: [0, 0, 1], r: 0.015, mat: white, light: open }); }
  scene.put(saucer, SHIP, { part: ship });
  const mud = scene.part({ pivot: SHIP, axis: [0, 0, 1], move: [0, 0.022, 0], swing: 0.03, beats: 5 });
  const dirt = kit.mat("dirt", { surface: "wood", gain: 0.72, glow: 0.4 });
  const spots = onSkin(hull, 9, kit.rnd).filter(({ out }) => out[2] > -0.4);
  for (const { at, out } of [...spots, ...[-0.28, -0.02, 0.25].map((x) => ({ at: [x, 0.07, 0.34 - x * x] as Vec3, out: [x, 0.5, 0.8] as Vec3 }))]) for (let k = 0; k < 9; k++) scene.disc({ at: [SHIP[0] + at[0] + out[0] * 0.012 + kit.between(-0.05, 0.05), SHIP[1] + at[1] + out[1] * 0.012 + kit.between(-0.018, 0.018), SHIP[2] + at[2] + out[2] * 0.02 + kit.between(-0.03, 0.03)], faces: out, r: kit.between(0.024, 0.042), mat: dirt, moves: DISC.part + mud, light: [0.8, 0.7, 0.2, 0.1] });

  // ── the taxi behind it, with somebody who is late ──
  const TAXI: Vec3 = [-2.58, 0.27, 0.0];
  const taxi = scene.part({ pivot: TAXI, axis: [0, 0, 1], move: [0, 0.018, 0], beats: 7 });
  const cab = new Thing()
    .add(melted(0.03, box(0, 0, 0, 0.17, 0.065, 0.34, 0.045), ellipsoid(0, 0.02, 0.3, 0.14, 0.055, 0.1)), (_x, y, z, nx) => (Math.abs(y - 0.012) < 0.022 && Math.abs(nx) > 0.5 ? (fract(z / 0.07 + 9) < 0.5 ? black : white) : gold))
    .add(together(...[-1, 1].map((s) => tipped(box(s * 0.15, 0.12, -0.28, 0.012, 0.09, 0.075, 0.008), [s * 0.15, 0.06, -0.28], [0, 0, 1], -s * 0.35))), orange)
    .add(together(...[-1, 1].map((s) => sphere(s * 0.1, 0.02, 0.385, 0.03))), glow)
    .add(melted(0.03, ellipsoid(0, 0.15, -0.02, 0.085, 0.07, 0.08), ellipsoid(0, 0.24, -0.02, 0.1, 0.09, 0.09)), violet)
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.07, 0.12, 0.05], [s * 0.15, 0.1, 0.12], 0.022), capsule([s * 0.15, 0.1, 0.12], [s * 0.17, 0.17, 0.13], 0.017)])), { mat: violet, tone: 1.15 })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.042, 0.255, 0.058, 0.032))), white, { shadow: false })
    .add(together(...[-1, 1].map((s) => tipped(box(s * 0.042, 0.292, 0.078, 0.036, 0.009, 0.01), [s * 0.042, 0.292, 0.078], [0, 0, 1], s * 0.4))), black, { shadow: false })
    .add(box(0, 0.34, -0.02, 0.045, 0.02, 0.025, 0.008), glow);
  for (const s of [-1, 1]) eye(cab, [s * 0.042, 0.252, 0.09], 0.0145);
  for (let i = 0; i < 14; i++) cab.disc({ at: [kit.between(-0.13, 0.13), -0.075, kit.between(-0.3, 0.3)], faces: [0, -0.6, 0.8], r: 0.04, mat: glass, light: open });
  scene.put(cab, TAXI, { yaw: 1.2, part: taxi });
  const TOOT = spelt("TOOT");
  const toot = burstOf(scene, { speed: 0.02, gravity: -0.08, seconds: 3.4 }, TOOT.cells.flatMap(([i, j]) => [0, 1, 2, 3].map((k) => ({ at: [TAXI[0] + 0.05 + (i - TOOT.across / 2 + ((k % 2) + 0.5) / 2) * 0.052, 0.98 + (j + (Math.floor(k / 2) + 0.5) / 2) * 0.052, 0.12] as Vec3, faces: [0, 1, 0.1] as Vec3, r: 0.0235, mat: white, start: i < 8 ? 0 : 0.8, light: open }))));

  // ── a cow somebody sent ahead, in a bubble ──
  const COW: Vec3 = [-1.72, 1.95, -0.3];
  const drift = scene.part({ pivot: COW, axis: [0, 0, 1], move: [0, 0.05, 0], swing: 0.12, beats: 4 });
  const patches = (x: number, y: number, z: number): Paint => (noise(x * 8, y * 8, z * 7) > 0.34 ? dark : white);
  scene.put(beast(kit, { coat: white, snout: rose, long: 0.2, legs: 0.085, thick: 0.024, wide: 0.1, deep: 0.1, neck: [0.02, 0.06], head: 0.076, ears: "side", tail: "long", paint: patches }), [COW[0] - 0.03, COW[1] - 0.18, COW[2]], { yaw: 0.95, part: drift });
  const [ax, az] = [Math.cos(0.28), -Math.sin(0.28)];
  for (let i = 0; i < 78; i++) { const a = (i / 78) * TAU; scene.disc({ at: [COW[0] + Math.cos(a) * 0.43 * ax, COW[1] + Math.sin(a) * 0.43, COW[2] + Math.cos(a) * 0.43 * az], faces: [0.28, 0.25, 1], r: 0.0165, mat: i % 21 < 7 ? rose : glass, moves: DISC.part + drift, light: open }); }
  for (let i = 0; i < 9; i++) { const a = 2.05 + i * 0.1; scene.disc({ at: [COW[0] + Math.cos(a) * 0.35 * ax + 0.06, COW[1] + Math.sin(a) * 0.35, COW[2] + Math.cos(a) * 0.35 * az + 0.2], faces: [0.28, 0.25, 1], r: 0.021, mat: white, moves: DISC.part + drift, light: open }); }

  // ── the rocket, and the robot that scrubs it ──
  const ROCKET: Vec3 = [2.42, 0, -0.62];
  const rocket = scene.part({ pivot: ROCKET, axis: [0, 1, 0] });
  const body = lathe([0, 0, 0], [[0.13, 0.1], [0.24, 0.17], [0.5, 0.2], [0.8, 0.165], [1.02, 0.08], [1.14, 0.012]]);
  scene.put(new Thing()
    .add(body, (_x, y) => (y > 0.86 ? pink : Math.abs(y - 0.3) < 0.035 ? blue : { mat: white, tone: 0.98 }))
    .add(together(...[0, 1, 2].map((i) => { const a = (i / 3) * TAU + 0.5; return melted(0.01, capsule([Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15], [Math.cos(a) * 0.29, 0.1, Math.sin(a) * 0.29], 0.032), capsule([Math.cos(a) * 0.29, 0.1, Math.sin(a) * 0.29], [Math.cos(a) * 0.3, 0.0, Math.sin(a) * 0.3], 0.028)); })), pink)
    .add(tipped(cylinder(0, 0.62, 0.185, 0.075, 0.022, 0.008), [0, 0.62, 0.185], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x, y - 0.62) < 0.052 ? { mat: blue, tone: 1.1 } : gold))
    .add(cone(0, 0.09, 0, 0.085, 0.05, 0.045), iron), ROCKET, { yaw: 0.25, part: rocket });
  const flame = scene.part({ pivot: ROCKET, axis: [0, 1, 0], shown: [0, 0.6, 0] });
  scene.add(cone(ROCKET[0], ROCKET[1] - 0.17, ROCKET[2], 0.012, 0.075, 0.13), kit.mat("fire", { glow: 1 }), { part: flame, shadow: false });
  const blast = scene.burst({ at: [ROCKET[0], 0.06, ROCKET[2]], count: 70, mat: [white, kit.mat("smoke")], r: 0.07, speed: 0.85, gravity: -0.12, seconds: 2.8, spread: 1.55, wide: 0.12, way: [0, 0.35, 0] });
  const ROBOT: Vec3 = [1.98, 0, -0.28];
  const chrome = new Thing()
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.05, 0.05, 0], [s * 0.05, 0.2, 0], 0.02), ellipsoid(s * 0.055, 0.03, 0.02, 0.045, 0.03, 0.06)])), iron)
    .add(box(0, 0.32, 0, 0.1, 0.13, 0.075, 0.03), (x, y, _z, _nx, _ny, nz) => (nz > 0.6 && Math.abs(x) < 0.055 && y > 0.3 && y < 0.4 ? (fract(x / 0.045 + 9) < 0.5 ? pink : gold) : { mat: steel, tone: 1.05 }))
    .add(box(0, 0.535, 0, 0.085, 0.06, 0.07, 0.025), { mat: steel, tone: 1.18 })
    .add(together(pole([0, 0.59, 0], [0, 0.66, 0], 0.009), sphere(0, 0.675, 0, 0.02)), pink)
    .add(ellipsoid(0, 0.54, 0.066, 0.056, 0.026, 0.014), kit.mat("visor", { surface: "water", gain: 1.4, glow: 1 }))
    .add(capsule([-0.12, 0.38, 0], [-0.16, 0.22, 0.05], 0.022), iron);
  scene.put(chrome, ROBOT, { yaw: 0.95 });
  const SHOULDER: Vec3 = [ROBOT[0] + 0.07, 0.4, ROBOT[2] - 0.09];
  const arm = scene.part({ pivot: SHOULDER, axis: [0, 0, 1] });
  scene.add(capsule(SHOULDER, [SHOULDER[0] + 0.17, SHOULDER[1] + 0.07, SHOULDER[2] - 0.03], 0.022), iron, { part: arm });
  scene.add(box(SHOULDER[0] + 0.21, SHOULDER[1] + 0.09, SHOULDER[2] - 0.02, 0.035, 0.065, 0.055, 0.02), orange, { part: arm });
  const scrub = scene.burst({ at: [SHOULDER[0] + 0.22, SHOULDER[1] + 0.1, SHOULDER[2] + 0.08], count: 44, mat: foam, r: 0.04, speed: 0.3, gravity: 0.4, seconds: 2.6, spread: 1.4, wide: 0.09, way: [0, 0.6, 1], light: open });

  // ── a machine for cans ──
  const SHOP: Vec3 = [-2.02, 0, -0.84];
  scene.add(box(SHOP[0], 0.66, SHOP[2], 0.3, 0.66, 0.17, 0.02), (x, y, _z, nx, _ny, nz) => {
    const [u, v] = [x - SHOP[0], y];
    if (nz < 0.6) return { mat: pink, tone: Math.abs(nx) > 0.6 ? 0.85 : 1 };
    if (Math.abs(u + 0.05) < 0.2 && v > 0.66 && v < 1.24) return { mat: blue, tone: 0.5 };
    if (Math.abs(u + 0.05) < 0.15 && v > 0.42 && v < 0.56) return black;
    if (Math.abs(u - 0.225) < 0.035 && v > 0.8 && v < 1.02) return gold;
    return pink;
  });
  const cans: Colour[] = [orange, green, gold, violet, white];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) for (const k of [-1, 0, 1]) scene.disc({ at: [SHOP[0] - 0.05 + (i - 1.5) * 0.094, 0.76 + j * 0.185 + k * 0.026, SHOP[2] + 0.178], faces: [0, 0, 1], r: 0.0285, mat: cans[(i + j * 2) % 5] as number, light: open });
  scene.lamp([SHOP[0], 0.95, SHOP[2] + 0.35], { reach: 0.8, power: 0.8, group: 0, halo: 0.35 });
  const CAN: Vec3 = [SHOP[0] - 0.05, 0.5, SHOP[2] + 0.06];
  const can = scene.part({ pivot: CAN, axis: [0.3, 0.2, 0.93], shown: [0, 0.4, 0.4] });
  scene.add(cylinder(CAN[0], CAN[1], CAN[2], 0.05, 0.078, 0.01), (_x, y) => (Math.abs(y - CAN[1]) > 0.06 ? steel : Math.abs(y - CAN[1]) < 0.02 ? white : orange), { part: can, shadow: false });

  // ── a dog that has to have a bath ──
  const TUB: Vec3 = [-0.62, 0.02, 0.98];
  scene.add(without(shape((x, y, z) => Math.max(flat((x - TUB[0]) / 1.35, z - TUB[2]) - 0.17 - 0.03 * (y - TUB[1]) / 0.22, Math.abs(y - TUB[1] - 0.11) - 0.11) * 0.8, [TUB[0], TUB[1] + 0.11, TUB[2]], 0.32), shape((x, y, z) => Math.max(flat((x - TUB[0]) / 1.35, z - TUB[2]) - 0.15, Math.abs(y - TUB[1] - 0.2) - 0.1), [TUB[0], TUB[1] + 0.2, TUB[2]], 0.3)), (x, y, z) => ({ mat: Math.abs(y - TUB[1] - 0.05) < 0.014 || Math.abs(y - TUB[1] - 0.17) < 0.014 ? gold : wood, tone: fract((Math.atan2(z - TUB[2], x - TUB[0]) / TAU) * 14 + 9) < 0.12 ? 0.7 : 1.12 }));
  for (let i = 0; i < 64; i++) { const [a, r] = [kit.rnd() * TAU, Math.sqrt(kit.rnd()) * 0.15]; scene.disc({ at: [TUB[0] + Math.cos(a) * r * 1.35, TUB[1] + 0.21 + kit.between(0, 0.04), TUB[2] + Math.sin(a) * r], faces: [0.1, 0.8, 0.5], r: kit.between(0.026, 0.048), mat: foam, light: [1, 0.9, 0, 0] }); }
  const dog = scene.part({ pivot: [TUB[0], TUB[1] + 0.2, TUB[2]], axis: [0, 1, 0], swing: 0.06, beats: 6 });
  scene.put(new Thing()
    .add(melted(0.03, ellipsoid(0, 0.12, -0.04, 0.085, 0.13, 0.085), ellipsoid(0, 0.3, 0.02, 0.078, 0.07, 0.078), ellipsoid(0, 0.275, 0.1, 0.038, 0.032, 0.045)), (x, y, z) => ({ mat: x > 0.012 && y > 0.27 && z < 0.09 ? wood : white, tone: 1.05 }))
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.07, 0.35, 0], [s * 0.115, 0.27, 0.01], 0.026)))), { mat: wood, tone: 0.85 })
    .add(sphere(0, 0.288, 0.146, 0.019), black)
    .add(ellipsoid(0.01, 0.385, 0.0, 0.055, 0.03, 0.05), foam)
    .disc({ at: [-0.03, 0.325, 0.088], faces: [-0.2, 0, 1], r: 0.0135, mat: black, light: open })
    .disc({ at: [0.034, 0.325, 0.088], faces: [0.2, 0, 1], r: 0.0135, mat: black, light: open }), [TUB[0], TUB[1] + 0.12, TUB[2]], { yaw: 0.35, size: 1.12, part: dog });
  const shake = scene.burst({ at: [TUB[0], TUB[1] + 0.42, TUB[2] + 0.05], count: 60, mat: [foam, blue], r: 0.036, speed: 0.85, gravity: 1.7, seconds: 1.5, spread: 1.5, wide: 0.1, way: [0, 0.8, 0.4], light: open });

  // ── somebody small, with the hose ──
  const KID: Vec3 = [-1.72, 0.0, 0.98];
  const NOZZLE: Vec3 = [KID[0] - 0.16, 0.36, KID[2] - 0.1];
  scene.put(new Thing()
    .add(together(...[-1, 1].map((s) => capsule([s * 0.045, 0.03, 0.01], [s * 0.04, 0.13, 0], 0.026))), { mat: rose, tone: 0.8 })
    .add(melted(0.03, ellipsoid(0, 0.19, 0, 0.075, 0.09, 0.065), ellipsoid(0, 0.35, 0, 0.105, 0.095, 0.085)), rose)
    .add(together(...[-0.06, 0, 0.06].map((x) => melted(0.008, pole([x * 0.9, 0.42, 0], [x * 1.25, 0.5, 0], 0.012), sphere(x * 1.3, 0.51, 0, 0.026)))), { mat: rose, tone: 1.12 })
    .add(together(capsule([-0.07, 0.23, 0.02], [-0.04, 0.27, 0.13], 0.02), capsule([0.07, 0.23, 0.02], [0.02, 0.25, 0.14], 0.02)), { mat: rose, tone: 0.9 }), KID, { yaw: -2.1 });
  scene.add(together(capsule([NOZZLE[0], NOZZLE[1], NOZZLE[2]], [NOZZLE[0] + 0.1, NOZZLE[1] - 0.05, NOZZLE[2] + 0.07], 0.02), cone(NOZZLE[0] - 0.02, NOZZLE[1] + 0.01, NOZZLE[2] - 0.01, 0.03, 0.02, 0.02)), gold);
  for (let i = 0; i < 24; i++) { const u = i / 23; scene.add(sphere(NOZZLE[0] + 0.1 + u * 1.0, 0.3 - 0.26 * Math.min(1, u * 5), NOZZLE[2] + 0.08 + 0.09 * Math.sin(u * 9) + 0.05, 0.022), green); }
  const jet = burstOf(scene, { speed: 1.5, gravity: 1.5, seconds: 4.4 }, Array.from({ length: 130 }, (_, i) => ({ at: NOZZLE, faces: [-0.72 + kit.between(-0.09, 0.09), 0.85 + kit.between(-0.07, 0.07), -0.7 + kit.between(-0.09, 0.09)] as Vec3, r: kit.between(0.022, 0.036), mat: [blue, glass, white][i % 3], start: i / 130, light: open })));

  // ── who lives in the crater ──
  const DEN: Vec3 = [1.66, -0.38, 0.86];
  const worm = scene.part({ pivot: DEN, axis: [0, 0, 1], shown: [0, 0.56, 0] });
  const lodger = new Thing()
    .add(melted(0.04, capsule([0, -0.06, 0], [0, 0.1, 0], 0.088), capsule([0, 0.1, 0], [0.02, 0.22, 0.02], 0.092)), (_x, y) => ({ mat: fract(y / 0.085 + 9) < 0.5 ? green : gold, tone: 1 }))
    .add(together(sphere(-0.03, 0.26, 0.085, 0.032), sphere(0.06, 0.26, 0.085, 0.032)), white)
    .add(shape((x, y, z) => Math.max(sphere(0.02, 0.27, 0.01, 0.112).dist(x, y, z), 0.29 - y), [0.02, 0.33, 0.01], 0.13), (x, y, z) => (noise(x * 30, y * 30, z * 30) > 0.42 ? white : pink))
    .add(ring(0.02, 0.292, 0.01, 0.104, 0.018), white);
  for (const x of [-0.03, 0.06]) lodger.disc({ at: [x, 0.258, 0.119], faces: [0, 0, 1], r: 0.0145, mat: black, light: open });
  scene.put(lodger, DEN, { yaw: 0.2, size: 1.05, part: worm });

  // ── a satellite that comes past ──
  const MIDDLE: Vec3 = [0.1, 1.0, 0];
  const PROBE: Vec3 = [2.85, 1.72, 0.5];
  const orbit = scene.part({ pivot: MIDDLE, axis: [-0.2425, 0.9701, 0], swing: 0.05, beats: 3 });
  const probe = new Thing()
    .add(box(0, 0, 0, 0.085, 0.075, 0.075, 0.015), { mat: gold, tone: 1 })
    .add(together(...[-1, 1].map((s) => box(s * 0.255, 0, 0, 0.125, 0.085, 0.01, 0.003))), (x, y) => (fract(x / 0.062 + 9) < 0.16 || Math.abs(y) < 0.009 ? white : { mat: blue, tone: 0.85 }))
    .add(together(pole([-0.14, 0, 0], [0.14, 0, 0], 0.012), pole([0, 0.07, 0], [0, 0.15, 0], 0.01)), iron)
    .add(uneven(ellipsoid(0, 0.17, 0, 0.07, 0.028, 0.07), 0, 1, 1), white)
    .add(sphere(0, 0.215, 0, 0.018), pink);
  scene.put(probe, PROBE, { yaw: 0.3, part: orbit });

  scene.spot("Buy a can from the machine", [SHOP[0], 0.95, SHOP[2] + 0.15], 0.34, act.go(can, 6, { move: [0.36, 0.86, 0.42], turn: 9 }));
  scene.spot("Give the dog a bath", [TUB[0], TUB[1] + 0.35, TUB[2]], 0.26, act.swing(dog, 1.9, { turn: 0.75 }), act.burst(shake), act.burst(shake, 0.9));
  scene.spot("Turn on the hose", [KID[0] - 0.03, 0.3, KID[2]], 0.24, act.burst(jet), act.swing(taxi, 2.4, { turn: 0.09, after: 0.7 }));
  scene.spot("Wake the worm in the crater", [DEN[0], 0.02, DEN[2]], 0.28, act.go(worm, 4.6, { move: [0, 0.56, 0] }), act.swing(worm, 2.4, { turn: 0.22, after: 1.5 }));
  scene.spot("Let the robot scrub the rocket", [ROBOT[0], 0.38, ROBOT[2]], 0.24, act.swing(arm, 2.6, { turn: 0.5 }), act.burst(scrub, 0.2));
  scene.spot("Start the big fan", FAN, 0.3, act.spin(fan, 4.2, 9));
  scene.spot("Bounce the cow in its bubble", COW, 0.4, act.go(drift, 6.2, { move: [0, -1.36, 0.0] }), act.hop(drift, 0.9, 0.5, { after: 2.3 }), act.hop(drift, 0.6, 0.2, { after: 3.2 }));
  scene.spot("Honk at the queue", [TAXI[0], TAXI[1] + 0.1, TAXI[2]], 0.36, act.burst(toot), act.hop(taxi, 0.32, 0.08), act.hop(taxi, 0.32, 0.08, { after: 0.62 }));
  scene.spot("Launch the clean rocket", [ROCKET[0], 0.6, ROCKET[2]], 0.38, act.burst(blast), act.go(rocket, 8, { move: [0, 2.5, 0], after: 0.5 }), act.go(flame, 8, { move: [0, 2.5, 0], after: 0.5 }), act.bow(flame, 8.6, [0, 0.12, 0]));
  scene.spot("Send the satellite round", PROBE, 0.34, act.spin(orbit, 8, 1));
  scene.spot("Switch the sign", [SIGN[0], SIGN[1] + 0.2, SIGN[2]], 0.5, act.lamps(1));
  const D = 3.36;
  scene.spot("Wash the muddy saucer", [SHIP[0], SHIP[1] + 0.1, SHIP[2]], 0.46, act.go(ship, 12, { move: [D, 0, 0] }), act.go(mud, 12, { move: [D, 0, 0] }), act.go(mud, 9.6, { move: [0, -0.95, 0], after: 1.7 }), act.spin(rollers[0], 3.4, 4, { after: 0.4 }), act.spin(rollers[1], 3.4, -4, { after: 0.4 }), act.spin(top, 3.4, 4, { after: 1.1 }), act.burst(suds, 0.9), act.spin(fan, 4, 8, { after: 1.6 }));
  return scene;
}
