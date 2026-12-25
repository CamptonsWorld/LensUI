import { beast, burstOf, person } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function clawMachine(): Scene {
  const scene = new Scene("claw-machine", "Claw machine", { rock: "#7D6BE0", grass: "#56C96E", wall: "#FFF1D8", roof: "#FF8A34", wood: "#B46E42", water: "#33C2DC", light: "#FFDD48", pine: "#2A9C86", cloth: "#FF3B7C", bloom: "#FFA2CC", metal: "#98A4DC", snow: "#FFFFFF" });
  scene.about = "Prizes behind glass, as big as they looked when you were eight. The claw follows your pointer and wins what you click.";
  scene.words = "arcade crane game teddy bear bunny penguin plush prize gacha retro children follow";
  scene.view = { yaw: 0.36, pitch: 0.2, distance: 17.4, target: [0, 1.15, 0] };
  scene.light = "dusk";
  scene.headroom = 0.1;
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("look-riso-bloom", { stops: ["#FFB21E", "#FFC83C", "#FFDC6E", "#FFEFB0", "#FFFBEA"] });
  const kit = new Kit(scene, 88);
  const [pink, cream, white, chrome, black, sun, cyan, orange, green, violet, rose, brown] = [kit.mat("cloth"), kit.mat("cream", { surface: "wall", glow: 0.42 }), kit.mat("soft white", { surface: "snow", glow: 0.45 }), kit.mat("metal"), kit.mat("black"), kit.mat("sun", { surface: "light", gain: 0.95, glow: 0.25 }), kit.mat("water"), kit.mat("roof"), kit.mat("leaf"), kit.mat("rock"), kit.mat("bloom"), kit.mat("wood")];
  const bulb = kit.mat("lit2");

  // ── the floor: a round of tiles ──
  const FLOOR = 2.36;
  scene.add(cylinder(0, -0.14, 0, FLOOR, 0.14, 0.03), (x, y, z, _nx, ny) => {
    if (ny < 0.5) return y > -0.08 ? { mat: pink, tone: 0.95 } : { mat: violet, tone: 0.7 };
    if (flat(x, z) > FLOOR - 0.09) return { mat: pink, tone: 1 };
    return (Math.floor((x + z) / 0.42 + 40) + Math.floor((x - z) / 0.42 + 40)) % 2 ? { mat: violet, tone: 0.95 } : { mat: cream, tone: 0.98 };
  });

  // ── the machine: a base with a door for prizes, posts, a sign ──
  const C: Vec3 = [-0.2, 0, -0.34];
  const [CW, CD, BASE, GLASS, TOP] = [1.04, 0.74, 0.92, 2.3, 2.78];
  const front = C[2] + CD;
  const DOOR: Vec3 = [C[0] - 0.56, 0.36, front];
  const heart = (u: number, v: number, r: number) => { const [a, b] = [Math.abs(u) / r, v / r + 0.15]; return b < 0.35 ? (a + Math.abs(b - 0.35) * 0.95 - 1.02) * 0.7 : flat(a - 0.48, b - 0.35) - 0.54; };
  const starred = (u: number, v: number, r: number) => flat(u, v) - r * (0.68 + 0.32 * Math.cos(Math.atan2(u, v) * 5));
  scene.add(without(box(C[0], BASE / 2, C[2], CW, BASE / 2, CD, 0.03), box(DOOR[0], DOOR[1], front, 0.3, 0.22, 0.42)), (x, y, z, nx, ny, nz) => {
    if (nz > 0.5 && z > front - 0.06) {
      const [u, v] = [x - C[0], y];
      if (Math.max(Math.abs(x - DOOR[0]) - 0.35, Math.abs(y - DOOR[1]) - 0.27) < 0) return { mat: chrome, tone: 1.05 };
      if (v < 0.09 || v > BASE - 0.06) return { mat: cream, tone: 1 };
      for (const [a, b, r] of [[-0.06, 0.2, 0.09], [0.32, 0.24, 0.12], [0.46, 0.6, 0.1], [0.7, 0.32, 0.11], [0.9, 0.62, 0.08]] as const) if (starred(u - a, v - b, r) < 0) return { mat: sun, tone: 1 };
      return { mat: pink, tone: 0.98 };
    }
    if (z < front - 0.03 && Math.abs(x - DOOR[0]) < 0.32 && Math.abs(y - DOOR[1]) < 0.24) return { mat: violet, tone: 0.5 };
    if (Math.abs(nx) > 0.5) return y < 0.09 || y > BASE - 0.06 ? { mat: cream, tone: 1 } : { mat: fract((z + y) / 0.34) < 0.5 ? pink : rose, tone: 0.95 };
    return ny > 0.5 ? { mat: cyan, tone: 0.8 } : { mat: pink, tone: 0.8 };
  });
  for (const a of [-1, 1]) for (const b of [-1, 1]) scene.add(box(C[0] + a * (CW - 0.045), (BASE + GLASS) / 2, C[2] + b * (CD - 0.045), 0.05, (GLASS - BASE) / 2 + 0.02, 0.05, 0.012), (_x, y) => (b > 0 && fract(y / 0.16) < 0.34 ? { mat: bulb, tone: 1 } : { mat: chrome, tone: 1.1 }));
  scene.add(box(C[0], (BASE + GLASS) / 2, C[2] - CD + 0.03, CW - 0.08, (GLASS - BASE) / 2, 0.02), (x, y) => ({ mat: (Math.floor((x + y) / 0.3 + 40) + Math.floor((x - y) / 0.3 + 40)) % 2 ? cyan : kit.mat("mint", { surface: "water", gain: 1.5, glow: 0.12 }), tone: 0.95 }));
  scene.add(box(C[0], (GLASS + TOP) / 2, C[2], CW + 0.09, (TOP - GLASS) / 2, CD + 0.09, 0.05), (x, y, z, nx, ny, nz) => {
    if (ny < -0.5) return { mat: cream, tone: 1.1 };
    if (nz > 0.5 || nx > 0.5) {
      const [u, v] = [nz > 0.5 ? x - C[0] : z - C[2], y - (GLASS + TOP) / 2];
      const wide = nz > 0.5 ? CW + 0.09 : CD + 0.09;
      const rim = Math.max(Math.abs(u) - wide, Math.abs(v) - (TOP - GLASS) / 2);
      if (rim > -0.075) return fract((Math.abs(u) > wide - 0.075 ? v : u) / 0.13 + 0.25) < 0.5 ? { mat: bulb, tone: 1 } : { mat: sun, tone: 0.8 };
      if (nz > 0.5) {
        if (heart(u - 0.55, v, 0.13) < 0 || heart(u + 0.55, v, 0.13) < 0) return { mat: kit.mat("neon pink", { surface: "cloth", gain: 1, glow: 0.95, group: 1 }), tone: 1 };
        if (starred(u, v, 0.17) < 0) return { mat: bulb, tone: 1 };
        if (Math.abs(Math.abs(u) - 0.29) < 0.036 && Math.abs(v) < 0.036) return { mat: bulb, tone: 1 };
      }
      return { mat: kit.mat("board", { surface: "rock", gain: 0.72, glow: 0.18 }), tone: 1 };
    }
    return { mat: pink, tone: 0.95 };
  });
  const CROWN: Vec3 = [C[0], TOP + 0.3, C[2] + 0.2];
  const spinner = scene.part({ pivot: CROWN, axis: [0, 1, 0], swing: 0.3, beats: 1 });
  scene.add(shape((x, y, z) => Math.max(starred(x - CROWN[0], y - CROWN[1], 0.27) * 0.75, Math.abs(z - CROWN[2]) - 0.05), CROWN, 0.32), (x, y) => ({ mat: starred(x - CROWN[0], y - CROWN[1], 0.18) < 0 ? bulb : sun, tone: 1.05 }), { part: spinner });
  scene.add(cylinder(CROWN[0], TOP + 0.03, CROWN[2], 0.07, 0.05), chrome);
  // Light that slides over the glass.
  for (const [x0, y0, long, z] of [[C[0] - 0.62, 1.2, 0.86, front], [C[0] - 0.46, 1.16, 0.6, front], [C[0] + 0.58, 1.72, 0.44, front]] as const) for (let t = 0; t < long; t += 0.024) scene.disc({ at: [x0 + t * 0.5, y0 + t, z], faces: [0, 0, 1], r: 0.015, mat: kit.mat("mist"), tone: 1.2 });

  // ── the panel: a stick, two buttons, a slot for coins ──
  const PZ = front + 0.13;
  scene.add(tipped(box(C[0] + 0.32, BASE - 0.02, PZ, 0.66, 0.05, 0.17, 0.02), [C[0], BASE - 0.02, PZ], [1, 0, 0], 0.22), (_x, y, _z, _nx, ny) => ({ mat: ny > 0.5 ? black : chrome, tone: ny > 0.5 ? 1.5 : 1 + y * 0.01 }));
  const STICK: Vec3 = [C[0] + 0.02, BASE + 0.03, PZ + 0.02];
  const stick = scene.part({ pivot: STICK, axis: [0, 0, 1] });
  scene.add(cylinder(STICK[0], STICK[1], STICK[2], 0.075, 0.018, 0.008), chrome);
  scene.add(pole(STICK, [STICK[0], STICK[1] + 0.16, STICK[2] + 0.02], 0.02), chrome, { part: stick });
  scene.add(sphere(STICK[0], STICK[1] + 0.2, STICK[2] + 0.024, 0.062), { mat: pink, tone: 1.1 }, { part: stick });
  for (const [x, m] of [[0.36, sun], [0.58, cyan]] as const) { scene.add(cylinder(C[0] + x, BASE + 0.026, PZ + 0.02, 0.082, 0.014, 0.008), white); scene.add(ellipsoid(C[0] + x, BASE + 0.045, PZ + 0.02, 0.06, 0.036, 0.06), { mat: m, tone: 1.05 }); }
  const SLOT: Vec3 = [C[0] + 0.1, BASE - 0.36, front + 0.02];
  scene.add(box(SLOT[0], SLOT[1], SLOT[2], 0.09, 0.13, 0.022, 0.01), (x, y) => (Math.abs(x - SLOT[0]) < 0.018 && Math.abs(y - SLOT[1] - 0.03) < 0.06 ? { mat: black, tone: 1 } : { mat: chrome, tone: 1.15 }));

  // ── soft toys ──
  const eyes = (t: Thing, y: number, z: number, apart: number, r = 0.016) => { for (const s of [-1, 1]) t.add(sphere(s * apart, y, z, r), black); return t; };
  const bear = (coat: number, belly: number): Thing =>
    eyes(new Thing()
      .add(melted(0.02, ellipsoid(0, 0.14, 0, 0.115, 0.135, 0.1), sphere(0, 0.325, 0.01, 0.105), sphere(-0.085, 0.415, 0, 0.042), sphere(0.085, 0.415, 0, 0.042), capsule([-0.09, 0.21, 0.02], [-0.16, 0.12, 0.08], 0.04), capsule([0.09, 0.21, 0.02], [0.16, 0.12, 0.08], 0.04), capsule([-0.06, 0.05, 0.05], [-0.09, 0.045, 0.15], 0.05), capsule([0.06, 0.05, 0.05], [0.09, 0.045, 0.15], 0.05)), (x, y, z) => ({ mat: (flat(x, y - 0.14) < 0.075 && z > 0.05 && y > 0.07) || (y < 0.1 && z > 0.17) ? belly : coat, tone: 1 }))
      .add(ellipsoid(0, 0.3, 0.095, 0.046, 0.036, 0.034), belly).add(sphere(0, 0.312, 0.13, 0.017), black), 0.352, 0.1, 0.042);
  const bunny = (coat: number): Thing =>
    eyes(new Thing()
      .add(melted(0.02, ellipsoid(0, 0.13, 0, 0.1, 0.125, 0.09), sphere(0, 0.305, 0.01, 0.095), capsule([-0.045, 0.38, 0], [-0.075, 0.55, -0.01], 0.034), capsule([0.045, 0.38, 0], [0.09, 0.53, 0.02], 0.034), capsule([-0.05, 0.045, 0.05], [-0.07, 0.04, 0.14], 0.044), capsule([0.05, 0.045, 0.05], [0.07, 0.04, 0.14], 0.044)), (x, y, z) => ({ mat: y > 0.42 && z > 0.012 && Math.abs(Math.abs(x) - 0.066) < 0.018 ? rose : coat, tone: 1 }))
      .add(sphere(0, 0.29, 0.1, 0.018), rose), 0.322, 0.092, 0.04);
  const duck = (): Thing =>
    eyes(new Thing().add(melted(0.03, ellipsoid(0, 0.1, -0.02, 0.12, 0.1, 0.15), sphere(0, 0.25, 0.06, 0.088), capsule([0, 0.13, -0.14], [0, 0.2, -0.19], 0.024)), sun).add(ellipsoid(0, 0.235, 0.155, 0.042, 0.018, 0.04), orange), 0.275, 0.135, 0.036);
  const frog = (): Thing =>
    new Thing().add(melted(0.02, ellipsoid(0, 0.11, 0, 0.14, 0.11, 0.11), sphere(-0.07, 0.225, 0.03, 0.05), sphere(0.07, 0.225, 0.03, 0.05), capsule([-0.1, 0.04, 0.05], [-0.16, 0.03, 0.12], 0.036), capsule([0.1, 0.04, 0.05], [0.16, 0.03, 0.12], 0.036)), (x, y, z) => ({ mat: Math.abs(y - 0.105 - x * x * 3) < 0.014 && z > 0.06 ? black : green, tone: 1.05 }))
      .add(together(sphere(-0.07, 0.24, 0.07, 0.03), sphere(0.07, 0.24, 0.07, 0.03)), white).add(together(sphere(-0.07, 0.24, 0.096, 0.015), sphere(0.07, 0.24, 0.096, 0.015)), black);
  const octopus = (coat: number): Thing =>
    eyes(new Thing().add(melted(0.03, ellipsoid(0, 0.2, 0, 0.125, 0.14, 0.12), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.047 + 0.3; return capsule([Math.cos(a) * 0.08, 0.09, Math.sin(a) * 0.08], [Math.cos(a) * 0.175, 0.035, Math.sin(a) * 0.175], 0.034); })), coat).add(together(sphere(-0.062, 0.175, 0.105, 0.018), sphere(0.062, 0.175, 0.105, 0.018)), rose), 0.215, 0.115, 0.042);
  const penguin = (): Thing =>
    eyes(new Thing().add(melted(0.02, ellipsoid(0, 0.17, 0, 0.115, 0.17, 0.1), capsule([-0.1, 0.24, 0], [-0.155, 0.12, 0.02], 0.026), capsule([0.1, 0.24, 0], [0.155, 0.12, 0.02], 0.026)), (x, y, z) => ({ mat: z > 0.02 && flat(x, (y - 0.14) * 0.8) < 0.082 ? white : violet, tone: 0.85 })).add(cone(0, 0.24, 0.115, 0.024, 0.01, 0.02), orange).add(together(ellipsoid(-0.045, 0.012, 0.06, 0.04, 0.02, 0.055), ellipsoid(0.045, 0.012, 0.06, 0.04, 0.02, 0.055)), orange), 0.28, 0.085, 0.036);
  const heap: [Thing, number, number, number, number, number, number][] = [
    [bunny(white), -0.02, 0, -0.38, 0.3, 1.0, 0], [bear(rose, white), 0.4, 0, -0.42, 0.1, 1.0, 0], [octopus(cyan), 0.76, 0, -0.38, -0.2, 1.05, 0], [penguin(), -0.42, 0, -0.42, 0.5, 1.0, 0], [frog(), -0.8, 0, -0.42, 0.4, 1.05, 0],
    [frog(), 0.76, 0, 0.42, 0.3, 1.1, 0], [duck(), 0.42, 0, 0.46, 0.7, 1.05, 1], [octopus(orange), 0.08, 0, 0.44, 0.2, 1.0, 2],
  ];
  const jumpers = [scene.part(), scene.part()];
  for (const [t, x, y, z, yaw, size, who] of heap) scene.put(t, [C[0] + x, BASE + 0.005 + y, C[2] + z], { yaw: yaw + 0.2, size, ...(who ? { part: jumpers[who - 1] } : {}) });

  // ── the way out for a prize, the claw on its rails, and the toys it wins ──
  const HOLE: Vec3 = [C[0] - 0.62, BASE, C[2] + 0.42];
  scene.add(without(box(HOLE[0], BASE + 0.1, HOLE[2], 0.3, 0.1, 0.24, 0.008), box(HOLE[0], BASE + 0.1, HOLE[2], 0.265, 0.2, 0.205)), { mat: kit.mat("mint", { surface: "water", gain: 1.5, glow: 0.12 }), tone: 1.1 });
  scene.add(box(HOLE[0], BASE + 0.008, HOLE[2], 0.265, 0.012, 0.205), { mat: black, tone: 0.8 });
  const RAIL = GLASS - 0.09;
  for (const z of [-0.5, 0.52]) scene.add(box(C[0], RAIL, C[2] + z, CW - 0.1, 0.022, 0.022), chrome);
  const HAND: Vec3 = [C[0] + 0.14, RAIL - 0.34, C[2] + 0.06];
  // It slides along its rails after the pointer, and no further than the glass.
  const slides = scene.follower({ home: HAND, from: [C[0] - 0.68, HAND[1], HAND[2]], to: [C[0] + 0.82, HAND[1], HAND[2]], speed: 1.7 });
  const trolley = scene.part({ pivot: HAND, with: { who: slides } });
  scene.add(together(box(HAND[0], RAIL - 0.02, C[2], 0.05, 0.03, 0.54, 0.006), box(HAND[0], RAIL - 0.07, HAND[2], 0.13, 0.045, 0.12, 0.012)), { mat: sun, tone: 0.95 }, { part: trolley });
  const claw = scene.part({ pivot: [HAND[0], RAIL, HAND[2]], axis: [0, 0, 1], swing: 0.03, beats: 1, with: { who: slides } });
  const steel = kit.mat("steel", { surface: "metal", gain: 1.15, glow: 0.2 });
  scene.add(together(pole([HAND[0], HAND[1], HAND[2]], [HAND[0], HAND[1] + 0.8, HAND[2]], 0.015), cylinder(HAND[0], HAND[1], HAND[2], 0.085, 0.045, 0.014), cylinder(HAND[0], HAND[1] - 0.05, HAND[2], 0.05, 0.02, 0.008)), (_x, y) => (Math.abs(y - HAND[1]) < 0.02 ? { mat: pink, tone: 1 } : { mat: steel, tone: 1 }), { part: claw });
  scene.add(together(pole([HAND[0], HAND[1] - 0.05, HAND[2] + 0.04], [HAND[0], HAND[1] - 0.14, HAND[2] + 0.14], 0.02), pole([HAND[0], HAND[1] - 0.14, HAND[2] + 0.14], [HAND[0], HAND[1] - 0.27, HAND[2] + 0.07], 0.018)), steel, { part: claw });
  const fingers = [-1, 1].map((s) => {
    const part = scene.part({ pivot: [HAND[0] + s * 0.05, HAND[1] - 0.04, HAND[2]], axis: [0, 0, 1], with: { who: slides } });
    const p = (x: number, y: number): Vec3 => [HAND[0] + s * x, HAND[1] - y, HAND[2] - 0.02];
    scene.add(together(pole(p(0.05, 0.04), p(0.2, 0.12), 0.022), pole(p(0.2, 0.12), p(0.17, 0.27), 0.02), pole(p(0.17, 0.27), p(0.11, 0.3), 0.017)), steel, { part });
    return part;
  });
  // Each toy it can win has a twin behind the door, which is only there when it comes out.
  const PRIZES: { name: string; toy: () => Thing; along: number; up: number; tall: number; yaw: number }[] = [
    { name: "Win the brown bear", toy: () => bear(brown, cream), along: 0.12, up: 0.14, tall: 0.42, yaw: 0.36 },
    { name: "Catch the pink bunny", toy: () => bunny(rose), along: 0.46, up: 0.02, tall: 0.42, yaw: 0.2 },
    { name: "Fish out the penguin", toy: penguin, along: 0.8, up: 0.005, tall: 0.37, yaw: 0.1 },
    { name: "Lift the purple bear out", toy: () => bear(violet, cream), along: -0.52, up: 0.005, tall: 0.42, yaw: 0.8 },
  ];
  const prizes = PRIZES.map(({ toy, along, up, yaw }) => {
    const at: Vec3 = [C[0] + along, BASE + up, HAND[2]];
    const part = scene.part({ pivot: at, axis: [0, 1, 0] });
    scene.put(toy(), at, { yaw, size: 1.02, part });
    const twin = scene.part({ pivot: DOOR, shown: [0, 0, 0.5], away: true });
    scene.put(toy(), [DOOR[0], 0.17, front - 0.24], { yaw: 0.2, size: 0.86, part: twin });
    return { at, part, twin };
  });
  const flap = scene.part({ pivot: [DOOR[0], DOOR[1] + 0.22, front + 0.01], axis: [1, 0, 0] });
  scene.add(box(DOOR[0], DOOR[1], front + 0.012, 0.29, 0.215, 0.018, 0.006), (x, y) => (heart(x - DOOR[0], y - DOOR[1], 0.12) < 0 ? { mat: pink, tone: 1 } : { mat: cream, tone: 1.02 }), { part: flap });

  // ── a girl with her stacks of coins, and her dog ──
  const KID: Vec3 = [-1.72, 0, 0.82];
  const kid = scene.part({ pivot: KID });
  scene.put(person(kit, { coat: green, legs: violet, hat: "none", wave: true }).add(melted(0.02, ellipsoid(0, 0.4, -0.014, 0.066, 0.05, 0.062), sphere(-0.075, 0.4, -0.03, 0.036), sphere(0.075, 0.4, -0.03, 0.036)), brown).add(together(sphere(-0.05, 0.42, -0.03, 0.02), sphere(0.05, 0.42, -0.03, 0.02)), pink), KID, { yaw: 1.7, size: 1.72, part: kid });
  const CUP: Vec3 = [-1.28, 0, 1.24];
  for (const [x, z, n] of [[0, 0, 6], [0.2, 0.05, 3], [-0.1, 0.2, 4]] as const) for (let i = 0; i < n; i += 1) scene.add(cylinder(CUP[0] + x + kit.between(-0.012, 0.012), 0.022 + i * 0.046, CUP[2] + z, 0.09, 0.021, 0.006), { mat: sun, tone: i % 2 ? 0.8 : 1.12 });
  const COIN: Vec3 = [CUP[0], 0.3, CUP[2]];
  const coin = scene.part({ pivot: COIN, axis: [1, 0, 0], shown: [0, 1, 0.3] });
  scene.add(cylinder(...COIN, 0.09, 0.021, 0.006), (x, _y, z) => ({ mat: starred(x - COIN[0], COIN[2] - z, 0.055) < 0 ? orange : sun, tone: 1.12 }), { part: coin });
  const PUP: Vec3 = [0.16, 0, 1.84];
  const pup = scene.part({ pivot: PUP });
  scene.put(beast(kit, { coat: kit.mat("fox", { surface: "wood", gain: 1.3, glow: 0.4 }), long: 0.17, wide: 0.085, deep: 0.085, legs: 0.09, neck: [0.06, 0.09], head: 0.105, snout: cream, tail: "long", ears: "side", thick: 0.034 }), PUP, { yaw: -1.35, size: 1.2, part: pup });

  // ── capsules in a globe, one on its way out ──
  const G: Vec3 = [1.5, 0, 0.1];
  scene.add(together(cylinder(G[0], 0.05, G[2], 0.24, 0.05, 0.012), cylinder(G[0], 0.26, G[2], 0.08, 0.2)), chrome);
  scene.add(box(G[0], 0.66, G[2], 0.23, 0.22, 0.21, 0.03), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.max(Math.abs(x - G[0]) - 0.1, Math.abs(y - 0.56) - 0.075) < 0 ? { mat: black, tone: 1 } : { mat: cyan, tone: 1 }));
  const KNOB: Vec3 = [G[0], 0.76, G[2] + 0.23];
  scene.add(together(tipped(cylinder(...KNOB, 0.075, 0.018, 0.006), KNOB, [1, 0, 0], Math.PI / 2), box(KNOB[0], KNOB[1], KNOB[2] + 0.03, 0.07, 0.02, 0.022, 0.006)), { mat: chrome, tone: 1.2 });
  const GL: Vec3 = [G[0], 1.18, G[2]];
  const colours = [pink, sun, green, orange, violet, white, rose];
  for (let i = 0; i < 38; i += 1) { const u = 0.92 - (i / 37) * 1.75; const [a, q] = [i * 2.4, Math.sqrt(Math.max(0, 1 - u * u)) * 0.245]; const at: Vec3 = [GL[0] + Math.sin(a) * q, GL[1] + u * 0.245, GL[2] + Math.cos(a) * q]; scene.add(sphere(...at, 0.072), (_x, y) => ({ mat: y > at[1] ? colours[i % 7] : white, tone: 1 })); }
  for (let i = 0; i < 120; i += 1) { const [u, a] = [1 - i / 110, i * 2.4]; if (u < -0.4) continue; const q = Math.sqrt(1 - u * u); const n: Vec3 = [Math.sin(a) * q, u, Math.cos(a) * q]; if (n[0] < -0.1 && n[1] > 0.1) scene.disc({ at: [GL[0] + n[0] * 0.32, GL[1] + n[1] * 0.32, GL[2] + n[2] * 0.32], faces: n, r: 0.018, mat: kit.mat("mist"), tone: 1.2 }); }
  scene.add(together(ring(GL[0], GL[1] - 0.27, GL[2], 0.2, 0.03), cylinder(GL[0], GL[1] + 0.33, GL[2], 0.12, 0.03, 0.012), sphere(GL[0], GL[1] + 0.39, GL[2], 0.045)), { mat: cyan, tone: 1.05 });
  const OUT: Vec3 = [G[0], 0.56, G[2] + 0.12];
  const capsuleBall = scene.part({ pivot: OUT, axis: [1, 0, 0], shown: [0, -0.2, 0.4] });
  scene.add(sphere(...OUT, 0.085), (_x, y) => ({ mat: y > OUT[1] ? pink : white, tone: 1.05 }), { part: capsuleBall });

  // ── the teddy that already got out ──
  const TED: Vec3 = [1.18, 0, 1.18];
  const teddy = scene.part({ pivot: TED, axis: [0, 0, 1] });
  scene.put(bear(orange, cream), TED, { yaw: 0.3, size: 2.15, part: teddy });
  scene.add(together(tipped(cone(TED[0] - 0.075, 0.53, TED[2] + 0.27, 0.01, 0.05, 0.05), [TED[0] - 0.075, 0.53, TED[2] + 0.27], [0, 0, 1], 1.571), tipped(cone(TED[0] + 0.155, 0.53, TED[2] + 0.23, 0.01, 0.05, 0.05), [TED[0] + 0.155, 0.53, TED[2] + 0.23], [0, 0, 1], -1.571), sphere(TED[0] + 0.04, 0.53, TED[2] + 0.255, 0.03)), { mat: cyan, tone: 1.1 }, { part: teddy });

  // ── lamps ──
  scene.lamp([C[0] - 0.4, GLASS - 0.2, front - 0.2], { reach: 1.6, power: 0.7, halo: 0 });
  scene.lamp([C[0] + 0.5, GLASS - 0.2, front - 0.2], { reach: 1.6, power: 0.7, halo: 0 });
  scene.add(together(...[-0.4, 0.5].map((x) => box(C[0] + x, GLASS - 0.012, C[2] + 0.62, 0.3, 0.016, 0.05, 0.006))), kit.mat("lit"), { shadow: false });
  scene.lamp([C[0], (GLASS + TOP) / 2, front + 0.5], { reach: 1.3, power: 0.6, group: 1, halo: 0.55 });
  scene.lamp([CROWN[0], CROWN[1], CROWN[2] + 0.2], { reach: 0.9, power: 0.4, group: 1, halo: 0.4 });

  // ── what flies when something is touched ──
  const glowing = kit.mat("glow");
  const cheer = scene.burst({ at: [C[0], TOP + 0.1, front], count: 150, mat: [pink, glowing, cyan, white, green], r: 0.028, speed: 1.6, gravity: 1.7, seconds: 2.4, spread: 1.2, wide: 0.5, way: [0, 1, 0.5], light: [1, 1, 0.5, 0.5] });
  const clink = scene.burst({ at: [SLOT[0], SLOT[1] + 0.03, SLOT[2] + 0.06], count: 40, mat: [glowing, white], r: 0.022, speed: 0.9, gravity: 1.2, seconds: 0.8, spread: 1, wide: 0.03, way: [0, 0.6, 1], light: [1, 1, 1, 0.5] });
  const HEART = ["01010", "11111", "11111", "01110", "00100"];
  const love = burstOf(scene, { speed: 0.02, gravity: -0.34, seconds: 3 }, [[-0.24, 0.98, 0], [0.06, 1.08, 0.4], [0.34, 0.96, 0.8]].flatMap(([x, y, start]) => HEART.flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [TED[0] + x + (i - 2) * 0.036, y - j * 0.036, TED[2] + 0.2] as Vec3, faces: [0.35, 0.1, 1] as Vec3, r: 0.025, mat: kit.mat("neon pink", { surface: "cloth", gain: 1, glow: 0.95, group: 1 }), start }] : [])))));

  // It goes above the toy, down and up again, over to the way out, and lets go.
  const THERE = 0.95;
  PRIZES.forEach(({ name, tall }, k) => {
    const { at, part, twin } = prizes[k];
    const low = HAND[1] - 0.12 - (at[1] + tall);
    const [hx, hz] = [HOLE[0] - at[0], HOLE[2] - at[2]];
    const dips = (p: number) => [act.go(p, 4, { move: [0, -low, 0], after: THERE }), act.go(p, 2.6, { move: [hx, 0, hz], after: THERE + 4 })];
    const grip = (p: number, turn: number) => [act.go(p, 3, { turn, after: THERE + 1.4 }), act.go(p, 3, { turn, after: THERE + 3.26 })];
    scene.spot(name, [at[0], at[1] + 0.24, at[2]], 0.18,
      act.send(slides, [at[0], HAND[1], HAND[2]], THERE + 6.6), ...dips(claw), act.go(trolley, 2.6, { move: [hx, 0, 0], after: THERE + 4 }), ...dips(fingers[0]), ...grip(fingers[0], 0.42), ...dips(fingers[1]), ...grip(fingers[1], -0.42),
      act.go(part, 4, { move: [0, low, 0], after: THERE + 2.48 }), act.go(part, 2.6, { move: [hx, 0, hz], after: THERE + 4 }), act.go(part, 2.3, { move: [0, -1.05, 0], after: THERE + 4.9 }),
      act.go(flap, 7, { turn: -1.35, after: THERE + 4.6 }), act.go(twin, 5, { move: [0.03, -0.12, 0.74], after: THERE + 6.2 }), act.bow(twin, 1.1, [0, 0.12, 0], THERE + 6.9), act.burst(cheer, THERE + 6.4), act.hop(kid, 0.7, 0.26, { after: THERE + 6.8 }));
  });
  scene.spot("Push the joystick", [STICK[0], STICK[1] + 0.14, STICK[2]], 0.17, act.swing(stick, 1.8, { turn: 0.85 }), act.swing(claw, 2.6, { turn: 0.16 }), act.swing(trolley, 2.6, { move: [0.04, 0, 0] }), ...fingers.map((f) => act.swing(f, 2.6, { move: [0.06, 0, 0] })));
  scene.spot("Drop a coin in the slot", [CUP[0], 0.24, CUP[2]], 0.22, act.go(coin, 3.6, { move: [SLOT[0] - COIN[0], SLOT[1] + 0.03 - COIN[1], SLOT[2] - COIN[2] - 0.12] }), act.bow(coin, 1.37, [0, 0.8, 0.5]), act.go(coin, 3.6, { turn: 7.854 }), act.bow(coin, 1.37, [0, -0.95, 0], 2.23), act.burst(clink, 1.3));
  scene.spot("Make the toys dance", [C[0] + 0.5, BASE + 0.3, C[2] + 0.3], 0.34, ...[0, 0.5, 1].flatMap((t) => [...jumpers, ...prizes.map((p) => p.part)].map((p, k) => act.hop(p, 0.45, 0.18 + 0.04 * (k % 3), { after: t + (k % 2) * 0.22 }))));
  scene.spot("Turn the capsule machine", [G[0], 0.7, G[2] + 0.2], 0.24, act.go(capsuleBall, 6, { move: [0.36, -0.475, 0.6], after: 0.7 }), act.bow(capsuleBall, 1.2, [0, 0.12, 0], 0.9), act.go(capsuleBall, 6, { turn: 6.4, after: 0.7 }));
  scene.spot("Hug the big teddy", [TED[0], 0.5, TED[2]], 0.46, act.swing(teddy, 1.8, { turn: 0.14 }), act.hop(teddy, 0.5, 0.1), act.burst(love, 0.2));
  scene.spot("Call the dog", [PUP[0], 0.24, PUP[2]], 0.24, ...[0, 0.42, 0.84, 1.26].map((t) => act.hop(pup, 0.4, 0.16, { after: t })), act.go(pup, 4.4, { move: [-0.98, 0, -0.16] }));
  scene.spot("Spin the star", CROWN, 0.3, act.spin(spinner, 2.6, 3));
  scene.spot("Switch the lights of the machine", [C[0], (GLASS + TOP) / 2, front + 0.08], 0.44, act.lamps(0), act.lamps(1));
  return scene;
}
