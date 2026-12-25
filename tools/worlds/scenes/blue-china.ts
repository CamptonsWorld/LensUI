import { leaper, mouseOf } from "../animals";
import { Drawing, mirrored, PIXEL } from "../drawing";
import { lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { box, clamp, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, step, tipped, together, uneven, unit, without, type Vec3 } from "../shapes";
import { skyLike } from "../skies";

const TAU = Math.PI * 2;
/** The plate: how high its middle is, how far back it stands, how wide it is and how wide the picture on it. */
const PLATE = { y: 1.34, z: -0.42, r: 1.3, well: 0.93 };
type Profile = [number, number][];

const TEAHOUSE = mirrored([
  "               #",
  "               #",
  "              ##",
  "             #xx",
  "            #xxx",
  "   #       #xxxx",
  "   ##    ##xxxxx",
  "    #####xxxxxxx",
  "      ##xxxxxxxx",
  "        ########",
  "         #wwwwww",
  "         #w#LL#L",
  "         #w#LL#L",
  "         #w#LL#L",
  "  #      #w#LL#L",
  "  ##     #wwwwww",
  "   ###  ########",
  "     ##xxxxxxxxx",
  "      #xxxxxxxxx",
  "       #########",
  "       #wwwwwwww",
  "       #w#LLL#ww",
  "       #w#LLL#w#",
  "       #w#LLL#w#",
  "       #w#LLL#w#",
  "       #w#LLL#w#",
  "       #w#####w#",
  "     ###########",
  "     #o#o#o#o#o#",
  "     ###########",
]);
const WALKERS = [
  ["   ##   ", "  ####  ", " ###### ", "   ww  #", "   ww  #", "  ###  #", " ##### #", " ########", "  ###  #", "  ###  #", "  ###  #", " ##### #", " ##### #", "  w w  #", "  # #  #"],
  ["  ###   ", " #####  ", "####### ", "   #    ", "  ##    ", "  #ww   ", "  #ww   ", "  xxx   ", " xxxxx  ", " xxwxx  ", " wwwww  ", " xxxxx  ", " xxxxx  ", "xxxxxxx ", "  # #   "],
  ["   ##   ", "   ww   ", "   ww   ", "  ###   ", " #####  ", "##############", " ##### #    #", "  ###  #oooo#", "  ###  #oooo#", "  ###  ######", " #####  ", " #####  ", "  w w   ", "  w w   ", "  # #   "],
];
const BOAT = [
  "                       ##        ",
  "                      ####       ",
  "                       ww     #  ",
  "       #########       xx    #   ",
  "     ##xxxxxxxxx##    xxxx  #    ",
  "    #xxxxxxxxxxxxx#   xxxxx#     ",
  "     #o#o#o#o#o#o#    xxx #      ",
  "     #w##w##w##w##    xxx#       ",
  "#    #w##w##w##w##    # #        ",
  "##   #############    # #      ##",
  "#x#############################x#",
  " #xxxxxxxxxxxxxxxxxxxxxxxxxxxxx# ",
  "  #ooooooooooooooooooooooooooo#  ",
  "   ###########################   ",
];
const DOVE = [
  "                     ",
  "                     ",
  "              ###    ",
  "#            #www##  ",
  "###    #######w#wwoo ",
  " #######xxxxxxwww##  ",
  "  ####xxxxxxxxwwww#  ",
  "###  ##xxxxxwwwww#   ",
  "#      ##wwwwwww#    ",
  "         #######     ",
];
const WING = ["##         ", " ###       ", " #xx##     ", "  #xxx##   ", "   #xxxx## ", "    #xxxxx#", "     #xxxx#", "      ####  "];
const JAY = [
  "            ####      ",
  "           #xxxx#     ",
  "           #x#wxxooo  ",
  "           #xxxwwoo   ",
  "          #xxxwww#    ",
  "        ##xxxxwwww#   ",
  "      ##xxxxxxwwww#   ",
  "    ##xxx##xxxwwww#   ",
  "   #xxxxxxx#xwwww#    ",
  "  #xx###xxx#wwww#     ",
  " #xx#   ###www##      ",
  "#xx#      ####        ",
  "##         #  #       ",
];
const DRAGON = [
  "    ###     ##                    ",
  "      ###    ###                  ",
  "        ###   ###                 ",
  "  ##      ###  ###                ",
  "    ###    ### ###        ##      ",
  "      ###########        #  #     ",
  " ##     ##xxxxxx###      #   #    ",
  "   #######xxxxxxxxx######xx#  #   ",
  "    ##xxxxxxxx####xxxxxxxxxxx#    ",
  "###   #xxxxxx#wwww#xxxxxxxx#xx#   ",
  "  #####xxxxxx#ww##w#xxxxxxxxxxx#  ",
  "   ##xxxxxxxx#ww##w#xxxxxxxxxxx#  ",
  "##  #xxxxxxxxx####xxxxxxxxxxxx#   ",
  " ####xxxxxxxxxxxx##############   ",
  "   ##xxxxxxxxxx##w#w#w#w#w#w#     ",
  "##  #xxxxxxxxx#ooooooooooo        ",
  " ####xxxxxxxxx#oooooooooooooo     ",
  "   ##xxxxxxxxxx##w#w#w#w#w#       ",
  "    ##xxxxxxxxxxx############     ",
  "     ##xxxxxxxxxxxxxxxxxxxx##     ",
  "       ###xxxxxx###########       ",
  "          #####  ###              ",
  "            ##    ##              ",
  "             ##    ##             ",
];

export function blueChina(): Scene {
  const scene = new Scene("blue-china", "Blue china", { rock: "#E3DCCB", grass: "#7C9E45", wall: "#F4F5F7", roof: "#2B58CC", wood: "#B4692F", water: "#A9C3F2", light: "#FFD33F", pine: "#14296E", cloth: "#E9808A", bloom: "#7096EA", metal: "#C79B4B", snow: "#FFFFFF" });
  scene.about = "The picture on this plate is alive: two doves fly to your pointer, and the boat below goes along.";
  scene.words = "willow pattern plate porcelain teapot tea cup jar dragon bridge boat pagoda doves moon lemon mouse still life kitchen antique delft cobalt";
  scene.view = { yaw: 0, pitch: 0.2, distance: 17, target: [0, 1.18, 0] };
  scene.turn = 0.3;
  scene.light = "day";
  scene.key = [-0.5, 0.66, 0.62];
  scene.sky = skyLike("nature-afternoon-wall", { handles: [{ x: 0.3, y: 0.42 }], stops: ["#8E4636", "#BE6B51", "#E09C79", "#F5CDA4", "#FFF0D8"], loop: 40 });
  const kit = new Kit(scene, 1640);
  const glaze = kit.mat("glaze", { surface: "snow", gain: 0.95, glow: 0.42, grain: 0.02 });
  const white = kit.mat("plate", { surface: "snow", gain: 1, glow: 0.92, grain: 0.01 });
  const dark = kit.mat("cobalt ink", { surface: "pine", gain: 1.2, glow: 0.5, grain: 0.05 });
  const blue = kit.mat("cobalt", { surface: "roof", gain: 1.1, glow: 0.5, grain: 0.05 });
  const mid = kit.mat("wash", { surface: "bloom", gain: 1, glow: 0.5, grain: 0.04 });
  const pale = kit.mat("pale wash", { surface: "water", gain: 1.05, glow: 0.5, grain: 0.03 });
  const [wood, linen, lemon, leaf, rose, tea, lit] = [kit.mat("table", { surface: "wood", gain: 1.45, glow: 0.2, grain: 0.08 }), kit.mat("linen", { surface: "wall", gain: 0.98, glow: 0.42, grain: 0.04 }), kit.mat("lemon", { surface: "light", gain: 0.88, glow: 0.24, grain: 0.05 }), kit.mat("leaf"), kit.mat("rose", { surface: "cloth", gain: 1, glow: 0.4 }), kit.mat("tea", { surface: "wood", gain: 1.9, glow: 0.4 }), kit.mat("lit2")];
  const ink: Record<string, Paint> = { "#": dark, x: blue, o: mid, ".": pale, w: white, L: lit };

  // ── the table, with a striped napkin under the pot ──
  const napkin = (x: number) => Math.abs(x + 1.22) < 0.5;
  scene.add(box(0, -0.17, 0.35, 2.02, 0.17, 1.12, 0.05), (x, y, z, _nx, up, front) => {
    if (napkin(x) && (up > 0.4 ? z > -0.05 : front > 0.4 && y > -0.24)) return Math.abs(Math.abs(x + 1.22) - 0.4) < 0.034 || Math.abs(Math.abs(x + 1.22) - 0.31) < 0.014 ? mid : { mat: linen, tone: 0.98 };
    if (up > 0.4) return { mat: wood, tone: fract(z / 0.37) < 0.035 ? 0.62 : 0.98 + 0.08 * Math.sin(z * 46 + 5 * noise(x * 1.1, Math.floor(z / 0.37), z * 2)) };
    return { mat: wood, tone: 0.78 + 0.07 * Math.sin(y * 50 + 4 * noise(x * 1.3, y, 2)) };
  });
  for (const s of [-1, 1]) scene.add(together(pole([s * 0.56, 0.1, -0.7], [s * 0.56, 0.1, -0.1], 0.036), pole([s * 0.56, 0.1, -0.1], [s * 0.56, 0.24, -0.1], 0.034)), { mat: wood, tone: 0.7 });

  // ── the plate ──
  const rise = (r: number) => 0.1 * step(PLATE.well, PLATE.r, r);
  /** A place on the plate's skin, `lift` before it, and the way it faces there. */
  const onPlate = (lift: number) => (x: number, y: number) => {
    const r = flat(x, y) || 1;
    const lean = (rise(r + 0.01) - rise(r - 0.01)) / 0.02;
    return { at: [x, PLATE.y + y, PLATE.z + 0.03 + rise(r) + lift] as Vec3, faces: unit([(-x / r) * lean, (-y / r) * lean, 1]) };
  };
  const overPlate = (lift: number): Vec3 => [0, PLATE.y, PLATE.z + 0.03 + lift];
  scene.add(shape((x, y, z) => { const r = flat(x, y - PLATE.y); return Math.max(r - PLATE.r, Math.abs(z - PLATE.z - rise(r)) - 0.03) * 0.92; }, [0, PLATE.y, PLATE.z + 0.05], PLATE.r + 0.04), (x, y, _z, _nx, _ny, front) => (front < -0.3 ? null : flat(x, y - PLATE.y) > PLATE.r - 0.016 ? blue : white));
  const inWell = (x: number, y: number, r = 0.92) => flat(x, y) < r;

  // Its rim is all waves.
  const waves = (r: number, a: number): Paint | null => {
    for (let k = 0; k < 6; k++) {
      const at = 0.9 + k * 0.073;
      const far = flat(((fract((a / TAU) * 25 + (k % 2) / 2) - 0.5) * TAU * 1.12) / 25, r - at) / 0.1415;
      if (r > at && far < 1) return far > 0.86 || (far > 0.48 && far < 0.62) || far < 0.18 ? pale : null;
    }
    return null;
  };
  const back = new Drawing().fill([-PLATE.r, -PLATE.r], [PLATE.r, PLATE.r], (x, y) => {
    const r = flat(x, y);
    if (Math.abs(r - 1.256) < 0.011 || Math.abs(r - 0.986) < 0.011) return dark;
    if (Math.abs(r - 0.95) < 0.0075) return blue;
    return r > 0.986 && r < 1.256 ? waves(r, Math.atan2(y, x)) : null;
  });
  // Water in short strokes.
  back.fill([-0.92, -0.92], [0.92, 0], (x, y) => {
    const row = Math.round(y / 0.058);
    const near = Math.abs(y - row * 0.058 - 0.008 * Math.sin(x * 22 + row * 2.1)) < 0.0075;
    return near && inWell(x, y) && fract(x / 0.31 + shadeOf(row, 7)) < 0.3 + 0.32 * shadeOf(row, 3) ? (row % 3 ? pale : mid) : null;
  });
  back.put(scene, onPlate(0.01));

  // Hills, land, a bridge and a teahouse.
  const near = new Drawing();
  const dither = (x: number, y: number) => [0.12, 0.62, 0.87, 0.37][(Math.round(x / PIXEL) & 1) + 2 * (Math.round(y / PIXEL) & 1)];
  const ridge = (x: number) => 0.1 + 0.13 * Math.exp(-(((x + 0.56) / 0.2) ** 2)) + 0.25 * Math.exp(-(((x + 0.02) / 0.22) ** 2)) + 0.16 * Math.exp(-(((x - 0.72) / 0.2) ** 2)) + 0.018 * noise(x * 14, 1, 2);
  near.fill([-0.92, 0], [0.92, 0.45], (x, y) => {
    const h = ridge(x);
    if (!inWell(x, y) || y > h) return null;
    return y > h - 0.014 ? mid : 1 - (h - y) / 0.2 > dither(x, y) ? pale : white;
  });
  const LANDS = [[-0.68, -0.35, 0.33], [0.57, -0.31, 0.35]] as const;
  for (const [mx, top, w] of LANDS)
    near.fill([mx - w - 0.05, top - 0.3], [mx + w + 0.05, top + 0.05], (x, y) => {
      const u = Math.abs(x - mx) / w;
      if (u > 1 || !inWell(x, y)) return null;
      const high = top + 0.018 * noise(x * 9, mx, 1);
      const low = top - 0.17 * Math.sqrt(1 - u * u) - 0.05 * noise(x * 7, 4, mx);
      if (y > high || y < low) return null;
      if (y > high - 0.014 || y < low + 0.016 || u > 0.985) return dark;
      return Math.abs(fract(x / 0.075 + 0.5 * noise(x * 4, y * 7, 1)) - 0.5) < 0.09 && y < high - 0.05 ? blue : (high - y) / (high - low) > dither(x, y) ? mid : white;
    });
  // The bridge is part of a circle, with three arches under it.
  const ARCH = { x: -0.08, y: -0.576, r: 0.386 };
  near.fill([-0.42, -0.5], [0.26, -0.1], (x, y) => {
    const [dx, r] = [x - ARCH.x, flat(x - ARCH.x, y - ARCH.y)];
    if (Math.abs(dx) > 0.335 || y < -0.475) return null;
    if (r > ARCH.r) return r < ARCH.r + 0.044 && (Math.abs(r - ARCH.r - 0.035) < 0.008 || Math.abs(fract(Math.atan2(dx, y - ARCH.y) / 0.12) - 0.5) < 0.07) ? mid : null;
    if (r > ARCH.r - 0.04) return r > ARCH.r - 0.012 || r < ARCH.r - 0.028 ? dark : white;
    const hole = Math.min(...[-0.205, 0, 0.205].map((a, k) => flat((dx - a) / 0.076, (y + 0.48) / (k === 1 ? 0.2 : 0.12))));
    if (hole < 1) return null;
    return hole < 1.22 ? dark : fract(y / 0.044) < 0.3 || fract(x / 0.075 + (Math.floor(y / 0.044) & 1) / 2) < 0.2 ? mid : white;
  });
  near.rows(TEAHOUSE, [0.57, -0.315 + 0.225], ink);
  // A pine beside it, in flat cushions.
  near.curve([[0.84, -0.3], [0.82, -0.18], [0.85, -0.04], [0.81, 0.08]], dark, [4, 2]);
  for (const [x, y, w] of [[0.81, 0.09, 0.075], [0.86, -0.02, 0.055], [0.795, -0.12, 0.05]]) near.fill([x - w, y - 0.03], [x + w, y + 0.035], (X, Y) => { const u = flat((X - x) / w, (Y - y) / 0.034); return u > 1 ? null : u > 0.8 || Y < y - 0.012 ? dark : dither(X, Y) > 0.5 ? blue : mid; });
  // The willow's trunk.
  const TREE: [number, number][] = [[-0.72, -0.35], [-0.68, -0.16], [-0.6, 0.04], [-0.5, 0.2], [-0.36, 0.36]];
  near.curve(TREE, dark, [9, 3]).curve(TREE.map(([x, y]) => [x - 0.012, y] as [number, number]), mid, [2, 1]);
  near.curve([[-0.6, 0.04], [-0.69, 0.2], [-0.67, 0.36]], dark, [5, 2]);
  // Reeds and lotus leaves at the bottom.
  for (const [x, y] of [[-0.3, -0.83], [-0.12, -0.87], [0.22, -0.85]]) near.fill([x - 0.07, y - 0.02], [x + 0.07, y + 0.02], (X, Y) => { const u = flat((X - x) / 0.066, (Y - y) / 0.018); return u > 1 ? null : u > 0.7 ? dark : blue; });
  near.put(scene, onPlate(0.022));

  // ── what moves on the plate ──
  const across = (x: number, y: number, z = 0.03): Vec3 => [x, PLATE.y + y, PLATE.z + 0.03 + z];
  const disc = (moon: boolean) => new Drawing().fill([-0.12, -0.12], [0.12, 0.12], (x, y) => {
    const r = flat(x, y);
    if (r > 0.108) return null;
    if (r > 0.09) return dark;
    if (moon) return flat(x + 0.036, y - 0.018) > 0.066 && r < 0.08 ? white : blue;
    return y < 0.02 && fract(y / 0.044) < 0.45 ? white : mid;
  });
  const SKY: Vec3 = across(-0.02, 0.6, 0.016);
  const [sun, moon] = [scene.part({ pivot: SKY }), scene.part({ pivot: SKY })];
  disc(false).put(scene, SKY, { part: sun });
  disc(true).put(scene, [SKY[0], SKY[1] - 0.46, SKY[2]], { part: moon });
  const clouds = scene.part({ pivot: overPlate(0), move: [0.05, 0, 0], beats: 1 });
  const cloud = new Drawing();
  for (const [x, y, s] of [[-0.42, 0.66, 1.5], [0.46, 0.56, 1.4], [0.7, 0.36, 0.9]]) for (const [dx, r] of [[-0.1, 0.034], [-0.02, 0.052], [0.08, 0.04]]) cloud.fill([x + (dx - r) * s, y], [x + (dx + r) * s, y + r * s], (X, Y) => { const u = flat(X - x - dx * s, Y - y) / (r * s); return u > 1 ? null : u > 0.8 || Y < y + 0.012 ? mid : white; });
  cloud.put(scene, overPlate(0.026), { part: clouds });

  /** Willow twigs that hang from a branch, each [x, y, how long]. */
  const twigs = (from: [number, number], list: [number, number, number][]) => {
    const d = new Drawing();
    for (const [x, y, long] of list) {
      d.curve([from, [mix(from[0], x, 0.6), Math.max(from[1], y) + 0.035], [x, y]], blue);
      const n = Math.round(long / PIXEL);
      for (let k = 0; k < n; k++) {
        const [X, Y] = [x + 0.02 * Math.sin(k * 0.08 + x * 9), y - k * PIXEL];
        d.dot(X, Y, blue);
        if (k % 4 === 2) for (let i = 1; i < 4; i++) d.dot(X + (k % 8 < 4 ? 1 : -1) * i * PIXEL, Y - i * PIXEL * 0.9, i === 3 ? mid : x * 31 - Math.floor(x * 31) < 0.4 ? dark : blue);
      }
    }
    return d;
  };
  const willow = ([[[-0.67, 0.36], [[-0.84, 0.28, 0.3], [-0.78, 0.36, 0.44], [-0.71, 0.4, 0.34], [-0.63, 0.38, 0.4], [-0.57, 0.32, 0.26]]], [[-0.36, 0.36], [[-0.51, 0.36, 0.3], [-0.44, 0.41, 0.42], [-0.37, 0.42, 0.34], [-0.29, 0.41, 0.46], [-0.22, 0.36, 0.36], [-0.15, 0.29, 0.24]]]] as [[number, number], [number, number, number][]][]).map(([from, list], k) => {
    const pivot = across(from[0], from[1] + 0.03);
    const part = scene.part({ pivot, axis: [0, 0, 1], swing: 0.045, beats: 3, start: k * 1.4 });
    twigs(from, list).put(scene, overPlate(0.034 + k * 0.004), { part });
    return part;
  });
  const leaves = scene.burst({ at: across(-0.42, 0.24, 0.07), count: 46, mat: [blue, mid, dark], r: 0.0155, speed: 0.3, gravity: 0.32, seconds: 3, spread: 1.2, wide: 0.24, way: [0.1, 0.2, 0.3] });

  const walkers = [[-0.36, 0.2], [-0.2, 0.2], [-0.02, 0.2]].map(([x, far], k) => {
    const high = (u: number) => ARCH.y + Math.sqrt(ARCH.r ** 2 - (u - ARCH.x) ** 2) + 0.108;
    const at = across(x, high(x), 0.036 + 0.003 * k);
    const part = scene.part({ pivot: at });
    new Drawing().rows(WALKERS[k], [0, 0], ink).put(scene, at, { part });
    return [act.go(part, 6, { move: [far, high(x + far) - high(x), 0], after: 0.5 - k * 0.2 }), ...[0.6, 1.4, 4, 4.8].map((after) => act.hop(part, 0.6, 0.02, { after }))];
  }).flat();

  const B = across(0, -0.62, 0.04);
  const ferry = scene.follower({ home: B, from: [-0.35, B[1], B[2]], to: [0.35, B[1], B[2]], speed: 0.3, strolls: 30 });
  const boat = scene.part({ pivot: [B[0], B[1] - 0.05, B[2]], axis: [0, 0, 1], swing: 0.03, beats: 6, with: { who: ferry } });
  new Drawing().rows(BOAT, [0, 0], ink).put(scene, B, { part: boat });

  // Two doves fly their round over the plate, and around the pointer when it is there.
  const F = across(0.2, 0.5, 0.075);
  const doves = scene.follower({ home: F, front: [1, 0, 0], from: [-0.66, PLATE.y + 0.02, F[2]], to: [0.66, PLATE.y + 0.68, F[2]], speed: 0.62, circles: 0.2, round: { through: Array.from({ length: 8 }, (_, k): Vec3 => [0.14 + 0.46 * Math.sin((k * TAU) / 8 + 0.13), PLATE.y + 0.46 + 0.12 * Math.cos((k * TAU) / 8 + 0.13), F[2]]), laps: 1 } });
  const second = scene.follower({ home: [F[0] - 0.33, F[1], F[2]], front: [1, 0, 0], after: { who: doves, gap: 0.34 } });
  for (const [who, x] of [[doves, F[0]], [second, F[0] - 0.33]]) {
    const at: Vec3 = [x, F[1], F[2]];
    new Drawing().rows(DOVE, [0, 0], ink).put(scene, at, { part: scene.part({ pivot: at, with: { who } }), both: true });
    const joint: Vec3 = [x - 0.01, F[1] + 0.01, F[2]];
    for (const s of [1, -1]) new Drawing().rows(WING, [-0.05, 0.06], ink).put(scene, [joint[0], joint[1], joint[2] + s * 0.009], { part: scene.part({ pivot: joint, axis: [1, 0, 0], swing: s * 0.95, beats: 0, start: 0.4, with: { who, pace: 24 } }), both: true });
  }

  // ── the dragon on the rim, after a pearl ──
  const dragon = new Drawing();
  const body = (a: number) => ({ r: 1.12 + 0.045 * Math.sin((a - 1.4) * 7), w: 0.092 * Math.sin(clamp((3.42 - a) / 1.75, 0, 1) * Math.PI * 0.62) ** 0.8 + 0.008 });
  const drawn = (from: number, to: number, paint: (a: number, t: number, w: number) => Paint | null, wider = 0) => {
    for (let a = from; a < to; a += 0.005) { const { r, w } = body(a); for (let t = -w - wider; t <= w + wider; t += PIXEL * 0.6) dragon.dot((r + t) * Math.cos(a), (r + t) * Math.sin(a), (_x, _y) => paint(a, t, w)); }
  };
  drawn(1.7, 3.42, () => white, 0.034);
  for (const [a, s] of [[1.86, -1], [2.02, 1], [2.7, -1], [2.84, 1]]) {
    const at = (r: number, b: number): [number, number] => [r * Math.cos(b), r * Math.sin(b)];
    const { r } = body(a);
    dragon.curve([at(r, a), at(r + s * 0.09, a + 0.05), at(r + s * 0.1, a - 0.05)], blue, [6, 4]);
    for (const k of [-1, 0, 1]) dragon.line([at(r + s * 0.1, a - 0.05), at(r + s * (0.105 + k * 0.022), a - 0.09)], dark);
  }
  for (let a = 1.62; a < 3.35; a += 0.085) { const { r, w } = body(a); dragon.line([[(r + w * 0.8) * Math.cos(a), (r + w * 0.8) * Math.sin(a)], [(r + w + 0.036) * Math.cos(a + 0.035), (r + w + 0.036) * Math.sin(a + 0.035)]], dark, [3, 1]); }
  drawn(1.7, 3.42, (a, t, w) => (Math.abs(t) > w - 0.013 ? dark : t < -w * 0.34 ? (fract(a / 0.034) < 0.36 ? mid : white) : fract(a / 0.05 + (Math.round(t / 0.029) & 1) / 2) < 0.26 ? pale : blue));
  dragon.fill([-0.3, 0.94], [0.3, 1.29], (x, y) => (flat((x - 0.02) / 0.27, (y - 1.115) / 0.165) < 1 ? white : null)).rows(DRAGON, [0.0, 1.115], ink);
  const pearl: [number, number] = [0.44, 1.03];
  dragon.spot(...pearl, 9, white).spot(...pearl, 7, dark).spot(...pearl, 5.4, white).spot(pearl[0] - 0.012, pearl[1] + 0.016, 2, mid);
  for (const [dx, dy] of [[-0.09, 0.075], [-0.115, 0.03], [-0.045, 0.1]]) dragon.line([[pearl[0] + dx * 0.75, pearl[1] + dy * 0.75], [pearl[0] + dx * 1.25, pearl[1] + dy * 1.25]], blue, [3, 1]);
  const runs = scene.part({ pivot: overPlate(0), axis: [0, 0, 1] });
  dragon.put(scene, onPlate(0.034), { part: runs });

  // ── pots, turned on a wheel and then painted ──
  const wide = (profile: Profile, y: number) => { const i = clamp(profile.findIndex(([up]) => up >= y), 1, profile.length - 1); const [a, b] = [profile[i - 1], profile[i]]; return mix(a[1], b[1], clamp((y - a[0]) / (b[0] - a[0]), 0, 1)); };
  /** Bends a drawing round a pot: its middle comes `high` up, on the side that looks along `front` (radians from +x to +z). */
  const round = (profile: Profile, front: number, high: number) => (x: number, y: number) => {
    const r = wide(profile, high + y);
    const a = front - x / wide(profile, high);
    const lean = (wide(profile, high + y + 0.02) - wide(profile, high + y - 0.02)) / 0.04;
    return { at: [Math.cos(a) * (r + 0.009), high + y, Math.sin(a) * (r + 0.009)] as Vec3, faces: unit([Math.cos(a), -lean, Math.sin(a)]) };
  };
  const peony = (r: number, paint = ink) => new Drawing().fill([-r, -r], [r, r], (x, y) => {
    const [far, a] = [flat(x, y), Math.atan2(y, x)];
    const edge = r * (0.8 + 0.16 * Math.abs(Math.cos(a * 3.5 + 0.4)));
    if (far > edge) return null;
    if (far > edge - 0.017) return paint["#"];
    if (far < r * 0.2) return fract((x + y) / 0.03) < 0.5 ? paint["#"] : paint.w;
    const inner = r * (0.44 + 0.1 * Math.abs(Math.cos(a * 2.5)));
    return Math.abs(far - inner) < 0.009 ? paint["#"] : far > inner ? (fract((a / TAU) * 21) < 0.3 ? paint.x : paint.o) : dither(x, y) > 0.5 ? paint.o : paint.w;
  });
  const sprig = (d: Drawing, points: [number, number][], paint = ink) => { d.curve(points, paint["#"]); points.slice(1).forEach(([x, y], k) => d.fill([x - 0.05, y - 0.04], [x + 0.05, y + 0.04], (X, Y) => { const [u, v] = [(X - x) * 0.8 + (Y - y) * (k % 2 ? 0.6 : -0.6), (Y - y) * 0.8 - (X - x) * (k % 2 ? 0.6 : -0.6)]; const e = flat(u / 0.044, v / 0.02); return e > 1 ? null : e > 0.66 ? paint["#"] : paint.x; })); return d; };

  const POT: Profile = [[0, 0.15], [0.03, 0.17], [0.05, 0.15], [0.1, 0.24], [0.2, 0.315], [0.3, 0.315], [0.4, 0.24], [0.45, 0.165], [0.47, 0.155]];
  const T: Vec3 = [-1.22, 0, 0.5];
  const turned = -0.445;
  const pours = { pivot: [T[0], 0.25, T[2]] as Vec3, axis: [Math.sin(turned), 0, Math.cos(turned)] as Vec3 };
  const [pot, lid] = [scene.part(pours), scene.part(pours)];
  const teapot = new Thing()
    .add(lathe([0, 0, 0], POT), (x, y, z, _nx, up) => (up > 0.9 && y > 0.4 && flat(x, z) < 0.12 ? { mat: tea, tone: 0.6 } : y < 0.034 || Math.abs(y - 0.105) < 0.013 || Math.abs(y - 0.41) < 0.016 ? blue : glaze))
    .add(melted(0.03, pole([0.26, 0.15, 0], [0.4, 0.23, 0], 0.075, 0.052), pole([0.4, 0.23, 0], [0.5, 0.42, 0], 0.052, 0.034)), (x, y) => (y > 0.385 ? dark : Math.abs(x - 0.36) < 0.013 ? blue : glaze))
    .add(tipped(ring(-0.33, 0.26, 0, 0.14, 0.032), [-0.33, 0.26, 0], [1, 0, 0], Math.PI / 2), blue);
  const painted = peony(0.145);
  sprig(painted, [[0.13, 0.02], [0.22, 0.08], [0.3, 0.05]]);
  sprig(painted, [[-0.13, -0.02], [-0.22, -0.07], [-0.3, -0.02]]);
  painted.put(teapot, round(POT, 1.125, 0.25));
  scene.put(teapot, T, { yaw: turned, part: pot });
  scene.put(new Thing().add(ellipsoid(0, 0.475, 0, 0.162, 0.07, 0.162), (_x, y) => (y < 0.488 ? dark : Math.abs(y - 0.52) < 0.009 ? blue : glaze)).add(sphere(0, 0.572, 0, 0.038), blue), T, { yaw: turned, part: lid });

  const CUP: Profile = [[0.05, 0.095], [0.08, 0.105], [0.14, 0.17], [0.24, 0.205], [0.29, 0.215]];
  const [C1, C2]: Vec3[] = [[-0.42, 0, 0.9], [0.44, 0, 0.98]];
  for (const [at, k] of [[C1, 0], [C2, 1]] as const) {
    const cup = new Thing()
      .add(lathe([0, 0, 0], [[0, 0.12], [0.018, 0.2], [0.05, 0.31], [0.062, 0.315]]), (x, _y, z, _nx, up) => { const r = flat(x, z); return r > 0.3 ? blue : up > 0.5 && Math.abs(r - 0.262) < 0.014 ? mid : glaze; })
      .add(without(lathe([0, 0, 0], CUP), lathe([0, 0, 0], [[0.11, 0.07], [0.16, 0.15], [0.31, 0.196]])), (x, y, z, nx, _up, nz) => (y > 0.272 ? blue : nx * x + nz * z > 0 && Math.abs(y - 0.105) < 0.014 ? blue : glaze))
      .add(cylinder(0, 0.245, 0, 0.184, 0.012), { mat: tea, tone: 1 })
      .add(tipped(ring(0.235, 0.18, 0, 0.066, 0.021), [0.235, 0.18, 0], [1, 0, 0], Math.PI / 2), blue);
    for (const a of [-0.9, 0, 0.9]) peony(0.052).put(cup, round(CUP, 1.57 + (k ? 0.5 : -0.4) + a, 0.19));
    scene.put(cup, at, { yaw: k ? 0.5 : -0.4 });
    scene.put(kit.steam(7, 0.06), [at[0], 0.27, at[2]]);
  }
  const stream = scene.part({ away: true });
  scene.add(pole([C1[0], 0.24, C1[2]], [C1[0] - 0.012, 0.54, C1[2] - 0.006], 0.0185, 0.016), { mat: tea, tone: 1.1 }, { part: stream, shadow: false });
  const splash = scene.burst({ at: [C1[0], 0.27, C1[2]], count: 26, mat: tea, r: 0.0165, speed: 0.62, gravity: 2.4, seconds: 0.8, spread: 0.8, wide: 0.04 });
  const carp = leaper(scene, kit.fish(0.34, blue, dark, { stripes: glaze, deep: 0.46 }), [(C1[0] + C2[0]) / 2, 0.24, (C1[2] + C2[2]) / 2], (C2[0] - C1[0]) / 2, { yaw: Math.PI / 2 - 0.09 });
  const drops = [C1, C2].map((c) => scene.burst({ at: [c[0], 0.28, c[2]], count: 30, mat: [tea, pale], r: 0.018, speed: 0.95, gravity: 2.8, seconds: 0.9, spread: 0.7, wide: 0.05 }));

  // ── a ginger jar with somebody in it ──
  const JAR: Profile = [[0, 0.17], [0.04, 0.19], [0.1, 0.25], [0.25, 0.325], [0.42, 0.34], [0.55, 0.29], [0.62, 0.195], [0.69, 0.18]];
  const J: Vec3 = [1.26, 0, 0.42];
  const crackle = (x: number, y: number, z: number) => Math.abs(noise(x * 7, y * 7, z * 7)) < 0.045 || Math.abs(noise(x * 6 + 9, y * 6, z * 6)) < 0.035;
  const jar = new Thing().add(without(lathe([0, 0, 0], JAR), cylinder(0, 0.62, 0, 0.146, 0.2)), (x, y, z, _nx, up) => (up > 0.8 && y > 0.3 && flat(x, z) < 0.15 ? dark : y < 0.034 || y > 0.625 ? glaze : { mat: crackle(x, y, z) ? dark : blue, tone: 1 }));
  const MEDAL = 0.36;
  const plum = new Drawing();
    for (const [x, y] of [[-0.29, 0.12], [-0.33, -0.09], [-0.2, -0.19], [0.27, 0.15], [0.34, -0.04], [0.23, -0.17], [0.02, -0.235], [0.05, 0.22], [-0.42, 0.02], [0.44, 0.1]]) plum.fill([x - 0.07, y - 0.07], [x + 0.07, y + 0.07], (X, Y) => { const [r, a] = [flat(X - x, Y - y), Math.atan2(Y - y, X - x)]; return r > 0.042 + 0.014 * Math.cos(a * 5 + x * 20) ? null : r < 0.013 ? mid : white; });
  plum.fill([-0.2, -0.2], [0.2, 0.2], (x, y) => { const r = flat(x, y); return r > 0.178 ? null : r > 0.163 ? glaze : r > 0.148 ? dark : glaze; });
  sprig(plum, [[-0.12, -0.07], [-0.02, -0.066], [0.06, -0.075], [0.115, -0.05]]);
  plum.put(jar, round(JAR, 1.57, MEDAL));
  const facing = -0.16;
  scene.put(jar, J, { yaw: facing });
  const front: Vec3 = [J[0] + Math.sin(facing) * 0.345, MEDAL, J[2] + Math.cos(facing) * 0.345];
  const jay = scene.part({ pivot: front });
  new Drawing().rows(JAY, [0, 0.012], ink).put(scene, [front[0], front[1], front[2] + 0.02], { part: jay });
  const cap = scene.part({ pivot: [J[0], 0.7, J[2]], axis: [0, 0, 1] });
  scene.put(new Thing().add(lathe([0, 0, 0], [[0.64, 0.205], [0.7, 0.205], [0.76, 0.16], [0.8, 0.07], [0.805, 0.05]]), (_x, y) => (y < 0.668 ? glaze : y > 0.74 && y < 0.757 ? pale : blue)).add(sphere(0, 0.835, 0, 0.042), glaze), J, { part: cap });
  const mouse = scene.part({ pivot: [J[0], 0.3, J[2]], swing: 0.05, beats: 4, shown: [0, 0.36, 0], watch: { front: [0, 0, 1], most: 1.2 } });
  scene.put(mouseOf({ white: glaze, pink: rose, black: dark }, kit.mat("fur", { surface: "wood", gain: 1.25, glow: 0.3 }), { small: true, tail: 0 }), [J[0], 0.14, J[2]], { size: 1.3, part: mouse });

  // ── lemons, whole and cut ──
  const whole = () => new Thing().add(uneven(melted(0.03, ellipsoid(0, 0, 0, 0.13, 0.095, 0.095), ellipsoid(0.12, 0, 0, 0.05, 0.03, 0.03), ellipsoid(-0.12, 0, 0, 0.045, 0.034, 0.034)), 0.006, 34, 5), (x, y, z) => ({ mat: x < -0.15 ? leaf : lemon, tone: noise(x * 40, y * 40, z * 40) > 0.34 ? 0.88 : 1 }));
  const L: Vec3 = [0.0, 0.1, 1.27];
  const spins = scene.part({ pivot: L, axis: [0, 1, 0] });
  scene.put(whole(), L, { yaw: 0.35, part: spins });
  scene.put(whole().add(shape((x, y, z) => Math.max(flat((x + 0.27) / 1.9, z) - 0.05, Math.abs(y - 0.02 - 0.5 * Math.abs(z)) - 0.016) * 0.6, [-0.27, 0.03, 0], 0.12), { mat: leaf, tone: 1.1 }), [1.66, 0.095, 0.98], { yaw: 2.5 });
  const half: Vec3 = [1.06, 0.1, 1.18];
  scene.add(shape((x, y, z) => Math.max(ellipsoid(half[0], half[1], half[2] - 0.03, 0.1, 0.1, 0.12).dist(x, y, z), z - half[2]), half, 0.13), (_x, _y, _z, _nx, _ny, nz) => (nz > 0.6 ? glaze : lemon));
  new Drawing().fill([-0.1, -0.1], [0.1, 0.1], (x, y) => { const r = flat(x, y); return r > 0.097 ? null : r > 0.084 ? lemon : r > 0.072 || r < 0.011 ? glaze : Math.abs(fract((Math.atan2(y, x) / TAU) * 7 + 0.2) - 0.5) * r > 0.036 * 1 ? glaze : { mat: lemon, tone: 0.94 }; }).put(scene, [half[0], half[1], half[2] + 0.012]);

  // The lamp in the teahouse.
  scene.lamp(across(0.57, -0.1, 0.12), { reach: 0.62, power: 0.7, group: 1, halo: 0.34 });

  // ── what a touch does ──
  scene.spot("Rock the painted boat", { who: ferry, at: B }, 0.24, act.swing(boat, 2, { turn: 0.24 }));
  scene.spot("Spin the lemon on the table", L, 0.17, act.spin(spins, 2.2, 5), act.hop(spins, 0.5, 0.08));
  scene.spot("Pour tea into the cup", [[T[0], 0.2, T[2] + 0.25], [T[0] + 0.45, 0.35, T[2] + 0.25]], 0.24, ...[pot, lid].map((p) => act.go(p, 3.6, { move: [0.315, 0.47, 0.17], turn: -0.65 })), act.go(stream, 0.95, { move: [0, 0.001, 0], after: 1.32 }), act.burst(splash, 1.35), act.burst(splash, 1.8));
  scene.spot("Lift the lid off the pot", [T[0], 0.58, T[2]], 0.2, act.hop(lid, 1.1, 0.34, { turn: 0.5 }));
  scene.spot("Let a fish leap between cups", [C1, C2].map((c) => [c[0], 0.18, c[2]]) as [Vec3, Vec3], 0.24, act.spin(carp, 1.8, 1), act.burst(drops[0], 0.45), act.burst(drops[1], 1.25));
  scene.spot("Open or close the ginger jar", [J[0], 0.76, J[2]], 0.24, act.flip(cap, 0.8, { move: [0.54, -0.5, 0.06], turn: -1.28 }), act.flip(mouse, 0.7, { move: [0, 0.36, 0], after: 0.35 }));
  scene.spot("Let the bird visit the plate", front, 0.32, act.go(jay, 6, { move: [0.57 - front[0], PLATE.y + 0.19 - front[1], PLATE.z + 0.09 - front[2]] }), ...[0, 1, 2, 3].flatMap((n) => [act.hop(jay, 0.55, 0.07, { after: n * 0.55 }), act.hop(jay, 0.55, 0.07, { after: 3.75 + n * 0.55 })]));
  scene.spot("Switch the light in the teahouse", across(0.57, -0.09), 0.25, act.lamps(1));
  scene.spot("Swap the painted sun and moon", SKY, 0.17, act.flip(sun, 1, { move: [0, -0.46, 0] }), act.flip(moon, 1, { move: [0, 0.46, 0], after: 0.7 }));
  scene.spot("Send three walkers over the bridge", across(-0.1, -0.22), 0.27, ...walkers);
  scene.spot("Shake the painted willow", across(-0.52, 0.16), 0.36, ...willow.map((p, k) => act.swing(p, 2.4, { turn: k ? -0.2 : 0.2 })), act.burst(leaves));
  scene.spot("Let the dragon circle the plate", [across(-0.92, 0.5), across(0.16, 1.05)], 0.42, act.spin(runs, 7, -1));
  return scene;
}
