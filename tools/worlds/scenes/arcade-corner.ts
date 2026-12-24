import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, written } from "../extras";
import { Kit, shadeOf } from "../kit";
import { LINE } from "../line";
import { act, Scene, Thing } from "../sculpt";
import { box, capsule, clamp, cylinder, ellipsoid, flat, fract, length, melted, mix, pole, shape, sphere, together, type Vec3 } from "../shapes";
import { COLOURS, DEEP, ROAD, block, folk, lantern, neon, neonStreet, openRoom, oval, picture, reel, skyline, type Passers } from "../street";

/** What the machines show: bricks and a ball, a snake, a rocket among stones, a climber, a road. */
const SCREENS = [
  ["rrrrrrrrrr", "oooooooooo", "ggg ggg gg", "g   g     ", "      w   ", "          ", "    cccc  "],
  ["  gggg    ", "  g  g   r", "     g    ", " ggggg    ", " g        ", " gggg     ", "          "],
  [" oo     w ", " oo  w    ", "       ooo", "  w    ooo", "    c     ", "   ccc  w ", "   r r    "],
  ["ppppppp   ", "   h    y ", "   hpppppp", "   h   h  ", "pppppp h  ", " c     h  ", "pppppppppp"],
  ["   yyyy   ", "gggwwwwggg", "gggwppwggg", "ggwppppwgg", "ggwpppp gg", "gwpprrppwg", "gwpprrppwg"],
];
const DRAGON = [
  "           o  o     ",
  "           gggg     ",
  "    p     ggwbgg    ",
  "   ppp    gggggggg  ",
  "  ppppp  ogggggggg  ",
  "  pppppp ggggrrr    ",
  "   pppp oggggggg    ",
  "o    ppggggyyg      ",
  "gg   ogggggyyyg     ",
  " ggo ggggggyyyg     ",
  "  gggggggggyyyg     ",
  "   ggggg ggyyg      ",
  "     gg   gg        ",
  "     ooo  ooo       ",
];
const DINO = ["   ggg ", "   gbgg", "   gggg", "g ggg  ", "ggggg  ", " gggg  ", " g  g  "];
const NOTE = ["0011", "0010", "0010", "1110", "1110"];

export function arcadeCorner(): Scene {
  const scene = new Scene("arcade-corner", "Arcade corner", { ...COLOURS, grass: "#7FE07A", roof: "#FF9440", wood: "#9A5B86", pine: "#5F3FC4" });
  scene.about = "A games arcade on a neon corner, with an enormous claw machine and a robot DJ in its basement club.";
  scene.words = "neon city night video games arcade claw machine plush toys dance club robot dj disco mirror ball karaoke singing dragon pixel joystick photo booth cyberpunk";
  const kit = new Kit(scene, 1217);

  // ── the street, with a club under it ──
  const violet = kit.mat("violet wall", { surface: "pine", gain: 0.84, glow: 0.26, grain: 0.07 });
  const CLUB = { x: 0.3, w: 1.78, low: -1.04, high: -0.13, back: 0.8 };
  const club = (x: number, y: number, z: number) => Math.max(Math.abs(x - CLUB.x) - CLUB.w, CLUB.low - y, y - CLUB.high, CLUB.back - z);
  const street: Passers = neonStreet(scene, kit, {
    mirrors: [[-1.35, 1.0, "pink"], [1.35, 0.95, "amber"], [-3.3, 0.4, "amber"], [0.05, 0.24, "cyan"], [3.3, 0.45, "cyan"], [-4.7, 0.5, "cyan"], [4.9, 0.5, "pink"]],
    cut: club,
    deep: (x) => DEEP + 0.42 * clamp((CLUB.w + 0.42 - Math.abs(x - CLUB.x)) * 3, 0, 1),
    lining: (x, _y, z, up) => {
      if (up < 0.5) return { mat: violet, tone: 0.62 };
      const [i, j] = [Math.floor(x / 0.23), Math.floor(z / 0.2)];
      return (i + j) % 2 ? { mat: violet, tone: 1 } : { mat: (i - j) % 4 ? street.pink : street.cyan, tone: 0.8 };
    },
    covers: [[-2.3, 0.9], [2.75, 0.55]],
  });
  const { asphalt, paving, red, pale, black, iron, paper, amber, scarlet, pink, cyan, room, tan } = street;
  const [orange, plum, lime] = [
    kit.mat("orange", { surface: "roof", gain: 1.04, glow: 0.5, grain: 0.05 }),
    kit.mat("plum", { surface: "wood", gain: 1.06, glow: 0.36, grain: 0.06 }),
    kit.mat("lime", { surface: "grass", gain: 1.02, glow: 0.6, grain: 0.04 }),
  ];
  const FLOOR = ROAD.kerb;
  const dots = { r: scarlet, o: orange, g: lime, w: paper, c: cyan, p: pink, y: amber, h: room, b: black };

  // ── the houses behind ──
  block(scene, street, { x: -1.35, z: -0.68, w: 1.16, from: 1.1, high: 2.02, mat: violet, rows: [1.72], across: 6, lit: 0.45 });
  block(scene, street, { x: 1.35, z: -0.68, w: 1.02, from: 1.2, high: 2.3, mat: asphalt, rows: [2.12], across: 5, lit: 0.6 });
  block(scene, street, { x: -3.55, z: -0.52, w: 0.86, high: 2.36, mat: asphalt, rows: [1.98], across: 4, lit: 0.6 });
  block(scene, street, { x: -5.15, z: -0.42, w: 0.65, high: 1.9, mat: violet, rows: [0.42, 0.95, 1.5], across: 3, lit: 0.7 });
  block(scene, street, { x: 3.42, z: -0.54, w: 0.8, high: 2.0, mat: violet, rows: [1.24, 1.68], across: 3, lit: 0.6 });
  block(scene, street, { x: 5.05, z: -0.42, w: 0.75, high: 2.42, mat: asphalt, rows: [0.4, 0.9, 1.42, 1.92], across: 3 });
  skyline(scene, street, [[-4.5, 0.36, 1.5, 2.7], [-2.5, 0.34, 1.6, 2.9], [0.1, 0.36, 1.5, 2.55], [2.5, 0.3, 1.5, 2.85], [4.3, 0.36, 1.6, 2.6]]);

  // ── the game hall ──
  const HALL = { x: -1.35, w: 1.1, high: 1.06, back: -1.08, front: -0.36 };
  openRoom(scene, HALL, violet, plum);
  scene.lamp([HALL.x - 0.5, 0.9, -0.6], { reach: 0.95, power: 0.9, group: 1 });
  scene.lamp([HALL.x + 0.5, 0.9, -0.6], { reach: 0.95, power: 0.9, group: 1 });
  neon(scene, cyan, [[HALL.x - HALL.w - 0.02, 0.08, -0.345], [HALL.x - HALL.w - 0.02, HALL.high + 0.02, -0.345], [HALL.x + HALL.w + 0.02, HALL.high + 0.02, -0.345], [HALL.x + HALL.w + 0.02, 0.08, -0.345]]);
  for (let i = 0; i < 5; i++) {
    const x = HALL.x - 0.86 + i * 0.43;
    const mat = [red, cyan, lime, orange, pink][i];
    scene.add(together(box(x, 0.4, -0.92, 0.165, 0.36, 0.1, 0.01), box(x, 0.225, -0.8, 0.165, 0.185, 0.05, 0.01)), { mat, tone: 0.62 });
    scene.add(box(x, 0.565, -0.815, 0.142, 0.098, 0.008, 0.003), { mat: black, tone: 0.9 });
    picture(scene, SCREENS[i], [x, 0.565, -0.8], dots, { size: 0.025, n: 2 });
    for (let k = 0; k < 18; k++) for (let j = 0; j < 3; j++) scene.disc({ at: [x - 0.133 + k * 0.0156, 0.71 + j * 0.0156, -0.805], faces: [0, 0.1, 1], r: 0.0125, mat: (k + i) % 6 < 3 ? room : mat, light: [1, 0.3, 0, 0] });
    scene.add(box(x, 0.425, -0.74, 0.155, 0.012, 0.055, 0.004), { mat: black, tone: 1.7 });
    scene.add(together(pole([x - 0.07, 0.43, -0.73], [x - 0.07, 0.48, -0.72], 0.01), sphere(x - 0.07, 0.49, -0.72, 0.02)), scarlet, { shadow: false });
  }
  // Those who play, from behind. A child stands on a box.
  for (const [i, coat, hair, tall] of [[0, lime, undefined, 1], [2, pale, tan, 0.82], [3, cyan, undefined, 1.02], [4, orange, undefined, 0.96]] as const) {
    const x = HALL.x - 0.86 + i * 0.43;
    if (tall < 0.9) scene.add(box(x, 0.08, -0.5, 0.1, 0.035, 0.08, 0.005), { mat: iron, tone: 1.6 });
    scene.put(folk(kit, street, { coat, hair, legs: i % 2 ? iron : asphalt, left: "front", right: "front", skin: i === 3 ? tan : undefined }), [x, tall < 0.9 ? 0.11 : FLOOR, -0.5], { yaw: Math.PI + (i - 2) * 0.12, size: tall });
  }
  const coins = scene.burst({ at: [HALL.x, 0.62, -0.55], count: 46, mat: [amber, room], r: 0.02, speed: 1.3, gravity: 2.6, seconds: 1.5, spread: 1, wide: 0.75, light: [1, 0.8, 0.1, 0] });
  scene.add(box(HALL.x, 1.075, -0.222, 0.36, 0.11, 0.014, 0.005), { mat: black, tone: 1.2 });
  written(scene, "PLAY", { at: [HALL.x, 0.992, -0.204], size: 0.034, mat: pink });

  // On its roof a joystick as big as a car, which leans to where you point, and two buttons.
  const STICK: Vec3 = [HALL.x - 0.12, 1.24, -0.42];
  scene.add(box(HALL.x, 1.175, -0.44, 0.74, 0.05, 0.2, 0.03), (_x, _y, _z, _nx, up) => ({ mat: up > 0.6 ? black : red, tone: up > 0.6 ? 2 : 1 }));
  for (let k = 0; k < 3 * 96; k++) scene.disc({ at: [HALL.x - 0.72 + (k % 96) * 0.0152, 1.15 + Math.floor(k / 96) * 0.0152, -0.232], faces: [0, 0, 1], r: 0.0122, mat: red, tone: 1 });
  for (const [dx, mat] of [[0.34, cyan], [0.56, amber]] as const) scene.add(cylinder(HALL.x + dx, 1.245, -0.38, 0.08, 0.03, 0.014), { mat, tone: 0.95 });
  scene.add(ellipsoid(STICK[0], 1.225, STICK[2], 0.17, 0.06, 0.13), { mat: black, tone: 2.6 });
  const stick = scene.part({ pivot: STICK, axis: [0, 0, 1], swing: 0.035, beats: 3, watch: { front: [0, 0.86, 0.5], most: 0.5 } });
  scene.put(new Thing().add(pole([0, 0, 0], [0, 0.42, 0], 0.034), { mat: iron, tone: 2.3 }).add(sphere(0, 0.54, 0, 0.165), (x, y, z) => ({ mat: scarlet, tone: flat(x + 0.06, flat(y - 0.6, z - 0.12)) < 0.05 ? 1.7 : 0.96 })), STICK, { part: stick });

  // ── the dance machine between the two houses ──
  const DANCE = 0.06;
  scene.add(box(DANCE, 0.5, -0.56, 0.21, 0.46, 0.08, 0.012), { mat: black, tone: 1.6 });
  picture(scene, ["  p    c  ", " ppp   c  ", "p p p  c  ", "  p  c c c", "  p   ccc ", "  p    c  ", "          ", "  y    g  ", " y     gg ", "yyyyy ggggg", " y     gg ", "  y    g  "], [DANCE, 0.72, -0.47], dots, { size: 0.031, n: 2 });
  for (const s of [-1, 1]) for (const r of [0.028, 0.05]) neon(scene, s > 0 ? pink : cyan, oval(DANCE + s * 0.1, 0.36, -0.47, r), 0.0115);
  scene.add(box(DANCE, 0.075, -0.13, 0.25, 0.03, 0.19, 0.008), { mat: iron, tone: 1.3 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) for (let k = 0; k < 30; k++) scene.disc({ at: [DANCE + (i - 1) * 0.155 + ((k % 10) - 4.5) * 0.0135, 0.109, -0.13 + (j - 1) * 0.115 + (Math.floor(k / 10) - 1) * 0.034], faces: [0, 1, 0.3], r: 0.0125, mat: i === 1 ? pink : cyan, light: [1, 0.4, 0, 0] });
  const dancer = scene.part({ pivot: [DANCE, 0.12, -0.1], swing: 0.55, move: [0.03, 0.022, 0], beats: 20 });
  scene.put(folk(kit, street, { coat: lime, legs: plum, hair: orange, left: "up", right: "side" }), [DANCE, 0.115, -0.1], { part: dancer });
  const arrows = burstOf(scene, { speed: 0.75, gravity: 0, seconds: 1.7 }, [[-0.3, pink, 0], [0, amber, 0.3], [0.3, cyan, 0.6]].flatMap(([dx, mat, start]) => ["  ##  ", " #### ", "######", "  ##  ", "  ##  "].flatMap((row, j) => [...row].flatMap((c, i) => (c === "#" ? [{ at: [DANCE + dx * 0.7 + (i - 2.5) * 0.024, 0.86 - j * 0.024, -0.2] as Vec3, faces: [dx * 0.7, 1, 0.1] as Vec3, r: 0.019, mat, start }] : [])))));

  // ── a claw machine as big as a shop ──
  const SHOP = { x: 1.35, w: 0.94, high: 1.2, back: -1.04, front: -0.36 };
  openRoom(scene, SHOP, asphalt, red);
  scene.lamp([SHOP.x - 0.4, 1.05, -0.62], { reach: 0.95, power: 1.1, group: 1 });
  scene.lamp([SHOP.x + 0.45, 1.05, -0.62], { reach: 0.95, power: 1.1, group: 1 });
  for (let k = 0; k < 42; k++) {
    const [up, wide] = [SHOP.high - 0.2, SHOP.w * 2 + 0.05];
    const u = (k / 41) * (up * 2 + wide);
    const at: [number, number] = u < up ? [-wide / 2, 0.2 + u] : u < up + wide ? [u - up - wide / 2, SHOP.high + 0.022] : [wide / 2, SHOP.high - (u - up - wide)];
    scene.disc({ at: [SHOP.x + at[0], at[1], -0.34], faces: [0, 0, 1], r: 0.026, mat: k % 2 ? room : paper, moves: k % 2 ? DISC.twinkle : DISC.still, start: shadeOf(k), light: [1, 0.4, 0, 0] });
  }
  scene.add(box(SHOP.x, 0.15, -0.375, SHOP.w, 0.1, 0.02, 0.006), { mat: red, tone: 0.8 });
  scene.add(box(SHOP.x + 0.42, 0.22, -0.31, 0.16, 0.02, 0.07, 0.006), { mat: black, tone: 1.8 });
  scene.add(together(pole([SHOP.x + 0.36, 0.23, -0.3], [SHOP.x + 0.35, 0.31, -0.29], 0.012), sphere(SHOP.x + 0.35, 0.325, -0.29, 0.03)), scarlet, { shadow: false });
  scene.add(cylinder(SHOP.x + 0.49, 0.245, -0.29, 0.032, 0.012, 0.004), amber, { shadow: false });
  // A pit of balls with toys of cloth in it.
  const [CELL, BALLS] = [0.125, 0.235];
  scene.add(
    shape((x, y, z) => {
      let d = y - BALLS + 0.05;
      const [i, j] = [Math.round(x / CELL), Math.round(z / CELL)];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) d = Math.min(d, length(x - (i + a) * CELL, y - BALLS - 0.03 * (shadeOf(i + a, j + b) - 0.5), z - (j + b) * CELL) - 0.066);
      return Math.max(d, Math.abs(x - SHOP.x) - SHOP.w, SHOP.back - z, z + 0.4, 0.1 - y);
    }, [SHOP.x, 0.2, -0.72], 1.05),
    (x, _y, z) => { const which = Math.floor(shadeOf(Math.round(x / CELL) + 3, Math.round(z / CELL) + 40) * 5); return { mat: [pink, cyan, amber, lime, scarlet][which], tone: 0.62 }; }
  );
  /** A toy of cloth that sits, 0.36 tall without its ears. */
  const toy = (coat: number, belly: number, ears: "round" | "long" | "eyes" | "beak" | "none"): Thing => {
    const t = new Thing()
      .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.115, 0.11, 0.1), ellipsoid(0, 0.255, 0.01, 0.112, 0.1, 0.095)), (x, y, z) => ({ mat: z > 0.05 && flat(x / 0.8, y - 0.095) < 0.07 ? belly : coat, tone: 1 }))
      .add(together(sphere(-0.1, 0.12, 0.06, 0.036), sphere(0.1, 0.12, 0.06, 0.036), sphere(-0.07, 0.025, 0.09, 0.042), sphere(0.07, 0.025, 0.09, 0.042)), coat);
    if (ears === "round") t.add(together(sphere(-0.085, 0.345, 0, 0.042), sphere(0.085, 0.345, 0, 0.042)), coat);
    if (ears === "long") t.add(together(ellipsoid(-0.05, 0.42, 0, 0.03, 0.11, 0.022), ellipsoid(0.055, 0.41, 0, 0.03, 0.11, 0.022)), (x, _y, z) => (z > 0.012 && Math.abs(Math.abs(x) - 0.052) < 0.014 ? pink : coat));
    if (ears === "eyes") t.add(together(sphere(-0.06, 0.345, 0.03, 0.042), sphere(0.06, 0.345, 0.03, 0.042)), coat);
    if (ears === "beak") t.add(ellipsoid(0, 0.235, 0.115, 0.045, 0.02, 0.04), orange);
    const eye = ears === "eyes" ? [0.06, 0.35, 0.078] : [0.042, 0.268, 0.106];
    for (const s of [-1, 1]) for (const dy of [0, 0.012]) t.disc({ at: [s * eye[0], eye[1] + dy, eye[2]], faces: [0, 0, 1], r: 0.0135, mat: black, light: [1, 1, 0, 0] });
    if (ears !== "beak") for (let i = -2; i <= 2; i++) t.disc({ at: [i * 0.0105, 0.214 + 0.0024 * i * i, 0.107], faces: [0, 0, 1], r: 0.0085, mat: black, light: [1, 1, 0, 0] });
    return t;
  };
  for (const [x, y, z, yaw, coat, belly, ears, size] of [
    [0.62, 0.2, -0.86, 0.4, paper, pale, "long", 1], [0.98, 0.24, -0.92, 0.1, lime, amber, "eyes", 1.05], [1.72, 0.22, -0.92, -0.15, amber, paper, "beak", 1.05], [2.08, 0.2, -0.84, -0.45, scarlet, pale, "round", 1],
    [0.72, 0.1, -0.52, 0.3, cyan, paper, "round", 0.86], [1.06, 0.08, -0.5, 0.05, orange, amber, "none", 0.8], [1.68, 0.08, -0.5, -0.1, pink, paper, "long", 0.8], [2.0, 0.1, -0.52, -0.3, lime, paper, "none", 0.86],
  ] as const) scene.put(toy(coat, belly, ears), [x, y, z], { yaw, size });
  const PRIZE: Vec3 = [1.37, 0.17, -0.68];
  const [LONG, LIFT] = [4, 0.34];
  const prize = scene.part({ pivot: [PRIZE[0], PRIZE[1] + 0.4, PRIZE[2]], axis: [0, 0, 1], shown: [0, 0.2, 0] });
  scene.put(toy(tan, paper, "round"), PRIZE, { part: prize, size: 1.12 });
  const claw = scene.part({ pivot: [PRIZE[0], 1.3, PRIZE[2]], axis: [0, 0, 1], swing: 0.045, beats: 5, shown: [0, -LIFT, 0] });
  const grab = new Thing().add(pole([0, 0.05, 0], [0, 0.75, 0], 0.014), { mat: iron, tone: 1.9 }).add(melted(0.02, cylinder(0, 0.03, 0, 0.075, 0.035, 0.012), sphere(0, 0.08, 0, 0.045)), { mat: iron, tone: 2.5 });
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; const [c, d] = [Math.cos(a), Math.sin(a)]; grab.add(together(pole([c * 0.05, 0.01, d * 0.05], [c * 0.155, -0.07, d * 0.155], 0.02), pole([c * 0.155, -0.07, d * 0.155], [c * 0.105, -0.2, d * 0.105], 0.018, 0.012)), { mat: paving, tone: 1.6 }); }
  scene.put(grab, [PRIZE[0], 0.98, PRIZE[2]], { part: claw });
  scene.add(box(SHOP.x, 1.16, PRIZE[2], SHOP.w, 0.02, 0.05, 0.004), { mat: iron, tone: 1.4 });
  const won = scene.burst({ at: [PRIZE[0], 0.82, PRIZE[2] + 0.36], count: 54, mat: [pink, amber, cyan, paper], r: 0.021, speed: 1.1, gravity: 1, seconds: 2, ball: true, wide: 0.12, light: [1, 0.6, 0, 0] });
  scene.add(box(SHOP.x, 1.26, -0.335, 0.27, 0.1, 0.014, 0.005), { mat: black, tone: 1.2 });
  written(scene, "WIN", { at: [SHOP.x, 1.183, -0.318], size: 0.0305, mat: amber });

  // Over it a dragon made of squares on a wall of lights. It breathes fire.
  const WALL: Vec3 = [1.35, 1.66, -0.66];
  scene.add(box(WALL[0], WALL[1], WALL[2], 0.9, 0.285, 0.016, 0.006), { mat: black, tone: 0.8 });
  neon(scene, pink, [[WALL[0] - 0.9, WALL[1] - 0.285, WALL[2] + 0.022], [WALL[0] + 0.9, WALL[1] - 0.285, WALL[2] + 0.022], [WALL[0] + 0.9, WALL[1] + 0.285, WALL[2] + 0.022], [WALL[0] - 0.9, WALL[1] + 0.285, WALL[2] + 0.022], [WALL[0] - 0.9, WALL[1] - 0.285, WALL[2] + 0.022]]);
  const dragon = scene.part({ pivot: [WALL[0] - 0.4, WALL[1], WALL[2] + 0.04], axis: [0, 0, 1], move: [0, 0.024, 0], beats: 10 });
  picture(scene, DRAGON, [WALL[0] - 0.42, WALL[1] - 0.005, WALL[2] + 0.035], dots, { size: 0.0335, n: 2, part: dragon });
  for (const [dx, dy] of [[0.3, 0.17], [0.62, -0.02], [0.44, -0.17], [0.78, 0.18]]) picture(scene, [" y ", "yyy", " y "], [WALL[0] + dx, WALL[1] + dy, WALL[2] + 0.026], dots, { size: 0.0152 });
  picture(scene, ["pp pp", "ppppp", "ppppp", " ppp ", "  p  "], [WALL[0] + 0.16, WALL[1] - 0.19, WALL[2] + 0.026], dots, { size: 0.0305, n: 2 });
  const fire = scene.burst({ at: [WALL[0] - 0.19, WALL[1] + 0.035, WALL[2] + 0.07], count: 110, mat: [amber, orange, scarlet], r: 0.036, speed: 0.85, gravity: -0.08, seconds: 2.4, spread: 0.2, wide: 0.012, way: [1, -0.05, 0.02], light: [1, 0.5, 0, 0] });

  // ── two singers on a balcony ──
  const HIGH: Vec3 = [-3.3, 1.16, -0.36];
  scene.add(box(HIGH[0], HIGH[1], HIGH[2], 0.44, 0.025, 0.16, 0.006), { mat: plum, tone: 1.1 });
  for (let i = 0; i < 34; i++) for (let j = 0; j < 32; j++) scene.disc({ at: [HIGH[0] - 0.26 + i * 0.0156, HIGH[1] + 0.05 + j * 0.0156, -0.5], faces: [0, 0, 1], r: 0.0125, mat: room, tone: 0.9, light: [1, 0.3, 0, 0] });
  neon(scene, pink, [[HIGH[0] - 0.28, HIGH[1] + 0.03, -0.49], [HIGH[0] - 0.28, HIGH[1] + 0.56, -0.49], [HIGH[0] + 0.28, HIGH[1] + 0.56, -0.49], [HIGH[0] + 0.28, HIGH[1] + 0.03, -0.49]]);
  const singers = scene.part({ pivot: HIGH, axis: [0, 0, 1], swing: 0.07, beats: 12 });
  for (const [x, coat, hair, skin, up] of [[-0.14, scarlet, undefined, tan, "up"], [0.15, cyan, orange, undefined, "side"]] as const) {
    scene.put(folk(kit, street, { coat, hair, skin, legs: black, left: x < 0 ? up : "front", right: x < 0 ? "front" : up }), [HIGH[0] + x, HIGH[1] + 0.025, HIGH[2] - 0.04], { part: singers, size: 0.94, yaw: -x * 1.4 });
    // A microphone in the hand, and an open mouth.
    scene.put(new Thing().add(pole([0, 0, 0], [0.01, 0.06, 0], 0.012), black).add(sphere(0.012, 0.078, 0, 0.024), iron), [HIGH[0] + x + (x < 0 ? -0.045 : 0.045), HIGH[1] + 0.29, HIGH[2] + 0.1], { part: singers });
  }
  for (let k = 0; k < 11; k++) scene.add(pole([HIGH[0] - 0.43 + k * 0.086, HIGH[1] + 0.02, HIGH[2] + 0.15], [HIGH[0] - 0.43 + k * 0.086, HIGH[1] + 0.17, HIGH[2] + 0.15], 0.0115), { mat: iron, tone: 1.8 }, { shadow: false });
  neon(scene, cyan, [[HIGH[0] - 0.44, HIGH[1] + 0.175, HIGH[2] + 0.152], [HIGH[0] + 0.44, HIGH[1] + 0.175, HIGH[2] + 0.152]]);
  const notes = burstOf(scene, { speed: 0.62, gravity: -0.12, seconds: 2.6 }, [[-0.3, pink, 0], [0.05, cyan, 0.45], [0.3, amber, 0.9]].flatMap(([dx, mat, start]) => NOTE.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [HIGH[0] + dx * 0.4 + i * 0.027, HIGH[1] + 0.56 - j * 0.027, HIGH[2] + 0.2] as Vec3, faces: [dx, 0.8, 0.1] as Vec3, r: 0.021, mat, start }] : [])))));

  // ── a machine full of capsules, with a very small dinosaur in one of them ──
  const GUM: Vec3 = [-3.28, FLOOR, -0.18];
  scene.add(together(box(GUM[0], 0.24, GUM[2], 0.17, 0.19, 0.13, 0.02), cylinder(GUM[0], 0.78, GUM[2], 0.13, 0.03, 0.01), sphere(GUM[0], 0.83, GUM[2], 0.035)), (_x, y) => ({ mat: scarlet, tone: y > 0.7 ? 1 : 0.84 }));
  scene.add(sphere(GUM[0], 0.595, GUM[2], 0.2), (x, y) => { const [i, j] = [Math.round(x / 0.062 + (Math.round(y / 0.055) % 2) * 0.5), Math.round(y / 0.055)]; const off = flat(x / 0.062 + (j % 2) * 0.5 - i, (y / 0.055 - j) * 0.9); return y > 0.72 ? { mat: paper, tone: 0.7 } : off > 0.42 ? { mat: black, tone: 1.6 } : { mat: [pink, cyan, amber, lime, orange][Math.floor(shadeOf(i, j) * 5)], tone: 0.9 }; });
  scene.add(box(GUM[0], 0.15, GUM[2] + 0.13, 0.062, 0.05, 0.012, 0.004), { mat: black, tone: 1.3 });
  neon(scene, amber, oval(GUM[0], 0.31, GUM[2] + 0.145, 0.045), 0.012);
  const capsuleOut = scene.part({ pivot: [GUM[0], 0.14, GUM[2] + 0.06], axis: [0, 0, 1], shown: [0, 0, 0.16] });
  scene.put(new Thing().add(sphere(0, 0, 0, 0.055), (_x, y) => (y > 0 ? paper : lime)), [GUM[0], 0.14, GUM[2] + 0.02], { part: capsuleOut });
  const dino = burstOf(scene, { speed: 0.16, gravity: 0, seconds: 3.2 }, DINO.flatMap((row, j) => [...row].flatMap((c, i) => (c === " " ? [] : [{ at: [GUM[0] + 0.06 + i * 0.03, 0.44 - j * 0.03, GUM[2] + 0.42] as Vec3, faces: [0, 1, 0.1] as Vec3, r: 0.024, mat: c === "b" ? black : lime, start: 0.1 }]))));

  // ── a photo booth ──
  const BOOTH: Vec3 = [3.3, FLOOR, -0.3];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - BOOTH[0]) - 0.33, y - 0.98, 0.02 - y, Math.abs(z - BOOTH[2]) - 0.2, -Math.max(Math.abs(x - BOOTH[0] + 0.08) - 0.2, y - 0.72, -0.4 - z)), [BOOTH[0], 0.5, BOOTH[2]], 0.65), (_x, y, z) => (z < -0.36 && y < 0.72 ? { mat: room, tone: 0.7 } : { mat: y > 0.78 ? pale : cyan, tone: y > 0.78 ? 0.9 : 0.62 }));
  for (const [x, legs, coat] of [[-0.15, iron, red], [0.0, plum, amber]] as const) scene.put(folk(kit, street, { coat, legs, hair: coat === amber ? tan : undefined }), [BOOTH[0] + x, FLOOR, BOOTH[2] - 0.02], { size: 0.92 });
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - BOOTH[0] + 0.08) - 0.2, y - 0.72, 0.34 - y, Math.abs(z - BOOTH[2] - 0.17 - 0.016 * Math.sin(x * 60)) - 0.01) * 0.7, [BOOTH[0] - 0.08, 0.5, BOOTH[2] + 0.17], 0.34), (x) => ({ mat: red, tone: 0.86 + 0.2 * Math.sin(x * 60) }), { sway: (_x, y) => clamp((0.7 - y) * 0.5, 0, 0.2) });
  picture(scene, ["   www    ", " wwwwwwww ", "www    www", "ww  cc  ww", "ww  cc  ww", "www    www", " wwwwwwww "], [BOOTH[0] - 0.02, 0.87, BOOTH[2] + 0.21], { w: black, c: scarlet }, { size: 0.02 });
  const strip = scene.part({ pivot: [BOOTH[0] + 0.23, 0.5, BOOTH[2] + 0.2], axis: [0, 0, 1], shown: [0, 0, 0.1] });
  const photos = new Thing().add(box(0, 0, 0, 0.042, 0.13, 0.006, 0.002), pale);
  for (let k = 0; k < 3; k++) picture(photos, ["bbb", "tbt", "ryr"], [0, 0.082 - k * 0.082, 0.012], { b: black, t: tan, r: red, y: amber }, { size: 0.02 });
  scene.put(photos, [BOOTH[0] + 0.23, 0.5, BOOTH[2] + 0.12], { part: strip });
  const flash = scene.burst({ at: [BOOTH[0] - 0.08, 0.5, BOOTH[2] + 0.24], count: 60, mat: paper, r: 0.07, speed: 0.7, gravity: 0, seconds: 0.55, ball: true, wide: 0.16, light: [1, 0, 0, 0] });

  // ── the club under the road: a robot with two records, and those who dance ──
  for (let i = 0; i < 24; i++) {
    const [x, high] = [CLUB.x - 1.62 + i * 0.141, 2 + Math.round(6 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)))];
    if (Math.abs(x - CLUB.x) < 0.26) continue;
    for (let j = 0; j < high; j++) for (let k = 0; k < 14; k++) scene.disc({ at: [x - 0.047 + (k % 7) * 0.0156, -0.94 + j * 0.07 + Math.floor(k / 7) * 0.0156, CLUB.back + 0.02], faces: [0, 0, 1], r: 0.0125, mat: j > 5 ? pink : j > 3 ? street.pinkWet : cyan, tone: 0.8, moves: j >= high - 2 ? DISC.twinkle : DISC.still, start: shadeOf(i, j), light: [1, 0.3, 0, 0] });
  }
  scene.lamp([CLUB.x - 0.7, -0.3, 1.3], { reach: 0.8, power: 0.9, group: 0 });
  scene.lamp([CLUB.x + 0.7, -0.3, 1.3], { reach: 0.8, power: 0.9, group: 0 });
  const DJ: Vec3 = [CLUB.x, -0.92, 0.98];
  scene.add(box(DJ[0], -0.87, 1.12, 0.36, 0.13, 0.07, 0.01), { mat: black, tone: 1.7 });
  neon(scene, cyan, Array.from({ length: 13 }, (_, k) => [DJ[0] - 0.33 + k * 0.055, -0.87 + (k % 2 ? 0.055 : -0.055) * Math.sin(k * 0.6 + 0.6), 1.2] as Vec3));
  for (const s of [-1, 1]) scene.add(cylinder(DJ[0] + s * 0.2, -0.732, 1.12, 0.105, 0.008, 0.003), (x, _y, z) => { const r = flat(x - DJ[0] - s * 0.2, z - 1.12); return { mat: r < 0.036 ? (s > 0 ? scarlet : amber) : black, tone: r < 0.036 ? 1 : fract(r / 0.03) < 0.4 ? 2.4 : 1.2 }; });
  scene.put(new Thing()
    .add(melted(0.03, cylinder(0, 0.2, 0, 0.1, 0.1, 0.03), ellipsoid(0, 0.3, 0, 0.1, 0.04, 0.08)), pale)
    .add(together(capsule([-0.1, 0.28, 0.01], [-0.18, 0.2, 0.12], 0.024), capsule([0.1, 0.28, 0.01], [0.18, 0.2, 0.12], 0.024)), { mat: iron, tone: 1.8 }), DJ);
  const dj = scene.part({ pivot: [DJ[0], DJ[1] + 0.33, DJ[2]], axis: [1, 0, 0], swing: 0.13, beats: 40, watch: { front: [0, 0, 1], most: 0.7 } });
  const head = new Thing()
    .add(box(0, 0.105, 0, 0.13, 0.095, 0.09, 0.04), pale)
    .add(together(...[-1, 1].map((s) => shape((x, y, z) => Math.max(flat(y - 0.1, z) - 0.065, Math.abs(x - s * 0.14) - 0.026), [s * 0.14, 0.1, 0], 0.08))), scarlet)
    .add(shape((x, y, z) => flat(flat(x, y - 0.1) - 0.15, z) - 0.018 + (y < 0.12 ? 0.05 : 0), [0, 0.1, 0], 0.19), scarlet);
  picture(head, [" ############# ", "###############", "###cc#####cc###", "##c##c###c##c##", "##c##c###c##c##", " ############# "], [0, 0.112, 0.1], { "#": black, c: cyan }, {});
  scene.put(head, [DJ[0], DJ[1] + 0.33, DJ[2]], { part: dj });
  const jump = [0, Math.PI].map((start) => scene.part({ pivot: [CLUB.x, CLUB.low, 1.3], move: [0, 0.045, 0], beats: 40, start }));
  for (const [i, [x, z, coat, hair, skin, yaw]] of ([
    [-1.2, 1.24, lime, undefined, tan, 0.4], [-0.94, 1.36, pink, tan, undefined, -0.3], [-0.68, 1.22, amber, undefined, undefined, 2.6], [-0.42, 1.36, cyan, orange, undefined, 0.5], [-0.17, 1.24, red, undefined, tan, 2.9],
    [0.78, 1.24, pale, undefined, undefined, -2.8], [1.02, 1.36, orange, undefined, tan, -0.4], [1.27, 1.22, pink, tan, undefined, -2.5], [1.5, 1.36, lime, undefined, undefined, 0.2], [1.76, 1.24, cyan, undefined, tan, -0.5],
  ] as const).entries()) scene.put(folk(kit, street, { coat, hair, skin, legs: i % 3 ? asphalt : plum, left: i % 3 === 1 ? "side" : "up", right: i % 2 ? "up" : "side" }), [x, CLUB.low + 0.045, z], { size: 0.78, yaw, part: jump[i % 2] });
  const BALL: Vec3 = [CLUB.x - 0.62, -0.37, 1.16];
  const mirror = scene.part({ pivot: BALL, turns: 2 });
  scene.put(new Thing().add(sphere(0, 0, 0, 0.115), (x, y, z) => { const [i, j] = [Math.floor(Math.atan2(x, z) * 3.2), Math.floor(y / 0.036)]; const v = shadeOf(i, j); return { mat: v > 0.8 ? pink : v > 0.6 ? cyan : v > 0.35 ? paper : paving, tone: 0.7 + 0.5 * v }; }), BALL, { part: mirror });
  scene.add(pole([BALL[0], -0.13, BALL[2]], [BALL[0], -0.27, BALL[2]], 0.012), iron, { shadow: false });
  for (let i = 0; i < 46; i++) scene.disc({ at: [CLUB.x - 1.7 + 3.4 * shadeOf(i, 11), mix(-0.9, -0.2, shadeOf(i, 12)), CLUB.back + 0.035], faces: [0, 0, 1], r: 0.02 + 0.012 * shadeOf(i, 13), mat: i % 3 ? paper : amber, moves: DISC.twinkle, start: shadeOf(i, 14), light: [1, 0.3, 0, 0] });
  for (const s of [-1, 1]) {
    const x = CLUB.x + s * 1.6;
    scene.add(box(x, -0.72, 1.0, 0.15, 0.31, 0.12, 0.012), { mat: black, tone: 1.6 });
    for (const [y, r] of [[-0.84, 0.1], [-0.58, 0.066]]) scene.add(reel(x, y, 1.125, r, 0.012), (X, Y) => ({ mat: flat(X - x, Y - y) > r * 0.8 ? paving : flat(X - x, Y - y) < r * 0.3 ? iron : black, tone: 1.8 }));
  }
  const glitter = scene.burst({ at: [BALL[0], BALL[1], BALL[2] + 0.16], count: 60, mat: [paper, pink, cyan, amber], r: 0.02, speed: 1.0, gravity: 0.35, seconds: 2.2, ball: true, wide: 0.05, light: [1, 0.4, 0, 0] });

  // ── small things: lanterns over the hall, bones in the earth ──
  for (let k = 0; k < 4; k++) scene.put(lantern(street, { r: 0.05, cord: 0.02, mat: k % 2 ? amber : scarlet }), [2.52 + k * 0.03, 1.5 - k * 0.2, -0.3 - (k % 2) * 0.05]);
  const OLD = LINE.front + 0.012;
  picture(scene, ["  ##    ##  ", " #  #  #  # ", " #  ####  # ", "## ##  ## ##", "#          #", "# #      # #", "##  ####  ##"], [-2.75, -0.55, OLD], { "#": paving }, { size: 0.0305, n: 2, tone: 1.6 });
  picture(scene, ["  ######  ", " ######## ", " #  ##  # ", " #  ##  # ", " ######## ", "  ##  ##  ", "   ####   ", "   # # #  "], [3.0, -0.55, OLD], { "#": paving }, { size: 0.0305, n: 2, tone: 1.6 });

  // ── what answers ──
  scene.spot("Take a photo in the booth", [BOOTH[0], 0.5, BOOTH[2] + 0.2], 0.34, act.burst(flash, 0.3), act.go(strip, 6, { move: [0, -0.16, 0.14], after: 0.9 }));
  scene.spot("Turn the crank for a capsule", [GUM[0], 0.42, GUM[2] + 0.14], 0.3, act.go(capsuleOut, 6, { move: [0.06, -0.035, 0.36] }), act.spin(capsuleOut, 1.6, -1), act.burst(dino, 1.9));
  scene.spot("Cheer for the karaoke singers", [HIGH[0], HIGH[1] + 0.34, HIGH[2]], 0.38, act.swing(singers, 2.8, { turn: 0.2 }), act.hop(singers, 0.8, 0.07, { after: 0.1 }), act.burst(notes, 0.15));
  scene.spot("Start a dance on the machine", [DANCE, 0.42, -0.2], 0.3, act.spin(dancer, 1.5, 2), act.hop(dancer, 0.9, 0.16, { after: 1.4 }), act.burst(arrows, 0.1));
  scene.spot("Try your luck with the claw", [SHOP.x, 0.68, -0.4], 0.5, act.go(claw, LONG, { move: [0, -LIFT, 0] }), act.go(prize, LONG, { move: [0, LIFT, 0], after: LONG * 0.62 }), act.swing(prize, 1.6, { turn: 0.14, after: LONG }), act.burst(won, LONG * 0.96));
  scene.spot("Make the pixel dragon breathe fire", [WALL[0] - 0.1, WALL[1], WALL[2] + 0.1], 0.5, act.bow(dragon, 1.6, [-0.07, 0.03, 0]), act.burst(fire, 0.25));
  scene.spot("Rattle the giant joystick", [STICK[0], STICK[1] + 0.42, STICK[2] + 0.1], 0.34, act.swing(stick, 2.2, { turn: 0.7 }), act.burst(coins, 0.25), act.dim(1, 0.25, 0.3));
  scene.spot("Spin the mirror ball", BALL, 0.2, act.spin(mirror, 3.2, 4), act.burst(glitter, 0.2));
  scene.spot("Turn up the music downstairs", [DJ[0], -0.6, 1.2], 0.6, ...jump.map((part, k) => act.hop(part, 0.8, 0.12, { after: 0.1 + k * 0.25 })), act.swing(dj, 2.4, { turn: 0.3 }), act.dim(0, 0.2, 0.15), act.burst(glitter, 0.3));
  scene.spot("Switch the neon signs", [HALL.x, 1.12, -0.3], 0.3, act.lamps(0));
  street.calls([act.swing(stick, 1.8, { turn: 0.4, after: street.trainAt(-1.4) }), act.bow(dragon, 1.4, [-0.05, 0, 0], street.trainAt(1.2))], [act.burst(notes, street.paradeAt(-2.6)), act.swing(singers, 2.4, { turn: 0.16, after: street.paradeAt(-2.8) }), act.hop(dancer, 0.8, 0.12, { after: street.paradeAt(0.1) })]);
  return scene;
}
