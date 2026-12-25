import { beast, burstOf, comes, person, upright } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cylinder, flat, fract, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function skatePark(): Scene {
  const scene = new Scene("skate-park", "Skate park", { rock: "#B9AEC4", grass: "#7CC08A", wall: "#F7E6D4", roof: "#E8502F", wood: "#D0935F", water: "#35B6CC", light: "#FFC94A", pine: "#4B4F8A", cloth: "#FF6A5E", bloom: "#FFB0CB", metal: "#A6A9CC", snow: "#FFFFFF" });
  scene.about = "A half-pipe, a rail, a wall waiting for a new picture, and a dog with a board of its own.";
  scene.words = "skateboard skateboarding graffiti sport city street bicycle basketball music sunset";
  scene.view = { yaw: 0.34, pitch: 0.36, distance: 17, target: [0, 0.62, 0] };
  scene.light = "dusk";
  scene.lampColour = "#FFD9A0";
  scene.sky = skyLike("look-print-wave", { stops: ["#4A2A78", "#9A4A9C", "#EE7A8E", "#FFB08A", "#FFE9C8"] });
  const kit = new Kit(scene, 720);
  const [concrete, ply, red, teal, gold, pink, white, black, steel, violet, green, skin] = [kit.mat("concrete", { surface: "rock", gain: 1.2 }), kit.mat("ply", { surface: "wood", gain: 1.05 }), kit.mat("roof"), kit.mat("teal", { surface: "water", gain: 1, glow: 0.12 }), kit.mat("gold", { surface: "light", gain: 0.92, glow: 0.12 }), kit.mat("bloom"), kit.mat("white"), kit.mat("black"), kit.mat("metal", { gain: 1.1 }), kit.mat("violet", { surface: "pine", gain: 1.05, glow: 0.12 }), kit.mat("grass"), kit.mat("sand")];

  // ── concrete with a painted court in it ──
  kit.slab({ w: 2.7, d: 1.95, deep: 0.5, paint: (x, z) => {
    if (Math.abs(x) > 2.52 || Math.abs(z) > 1.78) return { mat: green, tone: 0.95 + 0.14 * noise(x * 6, 1, z * 6) };
    const [u, v] = [x - 1.45, z - 0.35];
    const r = flat(u, v);
    if (Math.abs(r - 0.82) < 0.03) return { mat: white, tone: 0.95 };
    if (r < 0.79) return { mat: r < 0.3 ? gold : teal, tone: 0.95 };
    const stripe = fract((x + z) / 1.5);
    if (x < 0.4 && z > 0.05 && stripe < 0.16) return { mat: pink, tone: 0.95 };
    return { mat: concrete, tone: 0.94 + 0.1 * noise(x * 4, 2, z * 4) - (fract((x + 8) / 0.9) < 0.03 || fract((z + 8) / 0.9) < 0.03 ? 0.2 : 0) };
  } });

  // ── the half-pipe ──
  const [CX, CY, CZ, R] = [-0.72, 1.0, -1.02, 0.9];
  const pipe = without(box(CX, 0.45, CZ, 1.52, 0.47, 0.52, 0.01), tipped(cylinder(CX, CY, CZ, R, 1), [CX, CY, CZ], [1, 0, 0], Math.PI / 2));
  scene.add(pipe, (x, y, _z, _nx, _ny, nz) => {
    if (Math.abs(nz) > 0.6) { const up = fract((x + 8) / 0.24) < 0.14; return { mat: ply, tone: up ? 0.62 : 0.82 + 0.1 * noise(x * 3, y * 9, 1) }; }
    if (y > 0.885) return { mat: ply, tone: fract((x + 8) / 0.13) < 0.14 ? 0.7 : 1 };
    const a = Math.atan2(x - CX, CY - y);
    return Math.abs(a) < 0.2 ? { mat: teal, tone: 1 } : { mat: pink, tone: fract((a + 4) / 0.32) < 0.08 ? 0.75 : 1 };
  });
  for (const s of [-1, 1]) scene.add(pole([CX + s * (R - 0.02), 0.95, CZ - 0.52], [CX + s * (R - 0.02), 0.95, CZ + 0.52], 0.03), { mat: steel, tone: 1.3 });
  scene.put(kit.fence([[CX - 1.48, 0.92, CZ + 0.46], [CX - 1.48, 0.92, CZ - 0.48], [CX - 1.0, 0.92, CZ - 0.48]], { h: 0.3, rails: [0.14, 0.28], mat: "metal" }), [0, 0, 0]);

  const board = (deck: number): Thing => new Thing().add(shape((x, y, z) => Math.max(Math.abs(z) - 0.052, Math.abs(y - 0.045 - 1.4 * Math.max(0, Math.abs(x) - 0.13) ** 2 * 3) - 0.013, Math.abs(x) - 0.2) * 0.8, [0, 0.05, 0], 0.22), deck).add(together(...[-0.11, 0.11].flatMap((x) => [-0.035, 0.035].map((z) => sphere(x, 0.018, z, 0.022)))), white);
  const helmet = (coat: number, mat: number, wave = false): Thing => person(kit, { coat, legs: violet, skin, hat: "none", wave }).add(shape((x, y, z) => Math.max(flat(flat(x, z), y - 0.385) - 0.07, 0.38 - y) * 0.9, [0, 0.41, 0], 0.09), mat);
  // The skater hangs from the pipe's own middle, so the wheels never leave the wood.
  const drop = scene.part({ pivot: [CX, CY, CZ], axis: [0, 0, 1], swing: 0.05, beats: 2, near: { reach: 0.5, at: [CX, 0.4, CZ], turn: 0.62 } });
  scene.put(new Thing().with(board(gold), [0, 0, 0]).with(helmet(red, teal, true), [0, 0.055, 0], 0.35), [CX, CY - R + 0.012, CZ + 0.05], { size: 1.12, part: drop });
  const dust = scene.burst({ at: [CX, 0.2, CZ + 0.1], count: 40, mat: [kit.mat("mist"), white], r: 0.032, speed: 0.6, gravity: 0.4, seconds: 1.3, spread: 1, wide: 0.5 });

  // ── somebody on the deck flips a board ──
  const T: Vec3 = [CX + 1.2, 0.92, CZ + 0.1];
  const flipper = scene.part();
  scene.put(helmet(teal, gold), T, { yaw: 0.25, size: 1.08, part: flipper });
  const flipped = scene.part({ pivot: [T[0], T[1] + 0.06, T[2] + 0.17], axis: [1, 0, 0] });
  scene.put(board(red), [T[0], T[1], T[2] + 0.17], { size: 1.05, part: flipped });

  // ── a rail to grind, and who grinds it ──
  const [gx, gz] = [-0.95, 0.52];
  scene.add(together(capsule([gx - 0.7, 0.24, gz], [gx + 0.7, 0.24, gz], 0.026), ...[-0.6, 0, 0.6].map((x) => pole([gx + x, 0, gz], [gx + x, 0.23, gz], 0.018))), { mat: steel, tone: 1.35 });
  const G: Vec3 = [gx - 1.3, 0, gz];
  const grinder = scene.part({ pivot: G });
  scene.put(new Thing().with(board(violet), [0, 0, 0]).with(helmet(gold, red), [0, 0.055, 0], 0.4), G, { size: 1.1, part: grinder });
  const sparks = burstOf(scene, { speed: 0.55, gravity: 1.4, seconds: 1.1 }, Array.from({ length: 90 }, (_, i) => ({ at: [gx - 0.62 + (i / 90) * 1.25, 0.27, gz + 0.02] as Vec3, faces: [-0.6, kit.between(0.2, 0.9), kit.between(-0.3, 0.8)] as Vec3, r: 0.02, mat: kit.mat(i % 3 ? "ember" : "glow"), start: i / 90, light: [1, 1, 0, 0] as [number, number, number, number] })));

  // ── a wall with a picture, and another one waiting in the plaster ──
  const [WX, WZ, WW, WH] = [1.55, -1.5, 0.95, 1.18];
  scene.add(box(WX, WH / 2, WZ, WW, WH / 2, 0.07, 0.01), (x, y, _z, _nx, _ny, nz) => (nz < 0.5 ? { mat: concrete, tone: 0.9 } : picture(x - WX, y - WH / 2)));
  function picture(u: number, v: number): { mat: number; tone: number } | number {
    // A wave with a sun: teal and white over peach.
    const crest = -0.12 + 0.24 * Math.sin(u * 3.4 + 0.6);
    if (Math.abs(v - crest) < 0.04) return white;
    if (v < crest) return { mat: teal, tone: fract((v - crest) / 0.13) < 0.25 ? 1.3 : 0.95 };
    return flat(u - 0.42, v - 0.26) < 0.2 ? gold : { mat: kit.mat("cloth"), tone: 0.95 };
  }
  const fresh = scene.part({ shown: [0, 0, 0.1] });
  // The second one: a cat with a crown on violet, in front of the wall once it is painted.
  scene.add(box(WX, WH / 2, WZ, WW - 0.02, WH / 2 - 0.02, 0.05, 0.004), (x, y) => {
    const [u, v] = [x - WX, y - WH / 2 + 0.04];
    const face = Math.min(flat(u, v * 1.12) - 0.33, Math.max(Math.abs(Math.abs(u) - 0.22) + (v - 0.44) * 0.6, 0.12 - v) * 0.8);
    if (Math.max(Math.abs(u) - 0.17, 0.4 - v - 0.06 * Math.abs(Math.sin(u * 27)), v - 0.52) < 0) return gold;
    if (face < 0) {
      if (Math.min(flat(Math.abs(u) - 0.13, (v - 0.04) * 0.8)) < 0.055) return black;
      if (Math.abs(v + 0.12 - 0.05 * Math.abs(Math.sin(u * 13))) < 0.02 && Math.abs(u) < 0.13) return black;
      return pink;
    }
    return face < 0.045 ? white : { mat: violet, tone: fract((u + v) / 0.24) < 0.3 ? 1.3 : 1 };
  }, { part: fresh, shadow: false });
  const S: Vec3 = [WX - 0.62, 0, WZ + 0.42];
  const sprayer = scene.part({ pivot: S });
  scene.put(person(kit, { coat: violet, legs: "dark", skin, hat: "hood", hatMat: violet, wave: true }).add(cylinder(0.13, 0.45, 0.03, 0.02, 0.035), red), S, { yaw: 2.6, size: 1.12, part: sprayer, looks: 0.7 });
  const paint = burstOf(scene, { speed: 0.4, gravity: 0.15, seconds: 1.7 }, Array.from({ length: 130 }, (_, i) => ({ at: [WX - 0.8 + kit.rnd() * 1.6, 0.15 + kit.rnd() * 0.95, WZ + 0.13] as Vec3, faces: [kit.between(-0.5, 0.5), kit.between(-0.3, 0.6), 1] as Vec3, r: kit.between(0.03, 0.08), mat: [pink, violet, gold, white][i % 4], start: kit.rnd(), light: [1, 0.9, 0, 0] as [number, number, number, number] })));

  // ── a boom box as large as a bench ──
  const B: Vec3 = [0.42, 0, -0.18];
  const box1 = scene.part({ pivot: [B[0], 0, B[2]], axis: [0, 0, 1], near: { reach: 0.36, at: [B[0], 0.25, B[2]], wakes: true }, swing: 0.05, beats: 40 });
  scene.add(box(B[0], 0.19, B[2], 0.36, 0.18, 0.1, 0.03), (x, y, _z, _nx, ny, nz) => {
    const [u, v] = [x - B[0], y - 0.19];
    if (nz < 0.5) return { mat: red, tone: ny > 0.5 ? 1.15 : 0.95 };
    const cone = flat(Math.abs(u) - 0.225, v + 0.02);
    if (cone < 0.115) return cone < 0.035 ? steel : cone < 0.085 ? black : { mat: steel, tone: 1.2 };
    if (Math.abs(u) < 0.09 && Math.abs(v + 0.05) < 0.05) return { mat: teal, tone: fract((u + 1) / 0.036) < 0.5 ? 1.3 : 0.8 };
    if (v > 0.115 && Math.abs(u) < 0.3) return fract((u + 1) / 0.075) < 0.55 ? gold : { mat: red, tone: 0.7 };
    return red;
  }, { part: box1 });
  scene.add(together(capsule([B[0] - 0.24, 0.36, B[2]], [B[0] - 0.2, 0.47, B[2]], 0.018), capsule([B[0] + 0.24, 0.36, B[2]], [B[0] + 0.2, 0.47, B[2]], 0.018), capsule([B[0] - 0.2, 0.47, B[2]], [B[0] + 0.2, 0.47, B[2]], 0.022), pole([B[0] + 0.3, 0.36, B[2]], [B[0] + 0.52, 0.78, B[2]], 0.01)), steel, { part: box1 });
  const note = (c: Vec3, goes: Vec3, mat: number, start: number) => [0, 1, 2, 3, 4, 5].map((k) => ({ at: [c[0] + (k ? 0.05 : 0) + (k === 5 ? 0.05 : 0), c[1] + (k === 5 ? 0.2 : k * 0.052), c[2]] as Vec3, faces: goes, r: k ? 0.024 : 0.055, mat, start, light: [1, 1, 0, 0] as [number, number, number, number] }));
  const music = burstOf(scene, { speed: 0.02, gravity: -0.4, seconds: 2.8 }, Array.from({ length: 9 }, (_, i) => note([B[0] - 0.3 + (i % 4) * 0.2, 0.5 + (i % 3) * 0.08, B[2] + 0.1], [-0.4 + 0.1 * i, 1, 0.1], [white, gold, pink][i % 3], i / 10)).flat());

  // ── somebody on a small bike, round and round the painted court ──
  const [ox, oz, or] = [1.45, 0.35, 0.8];
  const A = 0.35;
  const ride = scene.part({ pivot: [ox, 0, oz] });
  const wheels = together(...[-0.17, 0.17].map((z) => tipped(ring(0, 0.1, z, 0.085, 0.02), [0, 0.1, z], [0, 0, 1], Math.PI / 2)));
  scene.put(new Thing().add(wheels, black).add(together(upright(0, 0.1, 0.17, 0.02, 0.03), upright(0, 0.1, -0.17, 0.02, 0.03)), steel).add(together(pole([0, 0.1, -0.17], [0, 0.23, -0.07], 0.014), pole([0, 0.23, -0.07], [0, 0.23, 0.12], 0.016), pole([0, 0.1, 0.17], [0, 0.34, 0.11], 0.014), pole([0, 0.12, 0], [0, 0.23, -0.07], 0.014), pole([-0.09, 0.35, 0.1], [0.09, 0.35, 0.1], 0.013)), pink).with(person(kit, { coat: teal, legs: "dark", skin, sits: true, hat: "none" }).add(shape((x, y, z) => Math.max(flat(flat(x, z), y - 0.255) - 0.072, 0.25 - y) * 0.9, [0, 0.28, 0], 0.09), white), [0, 0.22, -0.07]), [ox + Math.sin(A) * or, 0, oz + Math.cos(A) * or], { yaw: A + Math.PI / 2, size: 1.15, part: ride });

  // ── a dog that rolls along the front ──
  const D: Vec3 = [-2.0, 0, 1.42];
  const { who: dog } = comes(scene, new Thing().with(board(teal), [0, 0, 0], -Math.PI / 2, 1.25).with(beast(kit, { coat: "ginger", long: 0.13, wide: 0.062, deep: 0.066, legs: 0.1, neck: [0.03, 0.07], head: 0.07, snout: "wall", tail: "long", ears: "side", thick: 0.022 }), [0, 0.06, 0]), D, { yaw: Math.PI / 2, size: 1.25, rocks: 0.07, beats: 7, from: [-2.1, 0, 1.42], to: [1.85, 0, 1.47], speed: 2.1, strolls: 6 });

  // ── a hoop and a ball ──
  const H: Vec3 = [2.3, 1.12, -0.82];
  scene.add(together(pole([H[0] + 0.12, 0, H[2] - 0.14], [H[0] + 0.12, 1.2, H[2] - 0.14], 0.035)), steel);
  scene.add(tipped(box(H[0] + 0.02, 1.32, H[2] - 0.1, 0.27, 0.19, 0.02, 0.008), [H[0], 1.3, H[2]], [0, 1, 0], -0.25), (x, y, _z, _nx, _ny, nz) => (nz > 0.5 && Math.abs(Math.max(Math.abs(x - H[0] - 0.02) - 0.09, Math.abs(y - 1.28) - 0.065)) < 0.016 ? red : white));
  scene.add(ring(H[0] - 0.02, 1.18, H[2] + 0.08, 0.12, 0.018), kit.mat("cloth"));
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; for (let k = 0; k < 4; k++) if ((i + k) % 2) scene.disc({ at: [H[0] - 0.02 + Math.cos(a) * (0.115 - k * 0.012), 1.14 - k * 0.04, H[2] + 0.08 + Math.sin(a) * (0.115 - k * 0.012)], faces: [Math.cos(a), 0, Math.sin(a)], r: 0.018, mat: white }); }
  const P: Vec3 = [2.3, 0.1, 1.3];
  const ball = scene.part({ pivot: P, axis: [1, 0, 0], near: { reach: 0.26, move: [0, 0, -0.17], turn: -1.7 } });
  scene.add(sphere(P[0], P[1], P[2], 0.1), (x, y, z) => (Math.abs(x - P[0]) < 0.016 || Math.abs(y - P[1]) < 0.016 || Math.abs(Math.abs(z - P[2]) - 0.05) < 0.012 ? black : kit.mat("ball", { surface: "roof", gain: 1.12, glow: 0.12 })), { part: ball });

  // ── floodlights, a bench, bins, pigeons ──
  for (const [x, z] of [[-2.45, 0.9], [0.75, -1.62]] as const) {
    scene.add(together(pole([x, 0, z], [x, 2.05, z], 0.032), box(x, 2.1, z + 0.03, 0.2, 0.075, 0.03, 0.01)), (_px, y, _pz, _nx, _ny, nz) => (y > 2.0 && nz > 0.5 ? kit.mat("lit") : steel), { shadow: false });
    scene.lamp([x + 0.1, 1.5, z + 0.4], { reach: 1.8, power: 0.7, halo: 0 });
    scene.lamp([x, 2.1, z + 0.1], { reach: 0.4, power: 0.5, halo: 0.5 });
  }
  scene.put(kit.bench(0.36), [-0.3, 0, 1.66], { yaw: Math.PI });
  // They hop aside for a pointer, and for the dog.
  const pigeons = [-0.12, 0.14].map((x) => scene.part({ near: { reach: 0.34, at: [0.42, 0.1, 1.22], of: [dog], move: [x, 0.16, -0.06], stays: 0.4 } }));
  for (let i = 0; i < 5; i++) scene.put(kit.bird("metal", "rock", "brass"), [0.15 + (i % 3) * 0.2 + (i > 2 ? 0.1 : 0), 0, 1.15 + (i > 2 ? 0.17 : 0)], { yaw: -0.8 + i * 0.6, size: 1.05, part: pigeons[i % 2] });
  const feathers = scene.burst({ at: [0.4, 0.3, 1.2], count: 34, mat: [white, steel], r: 0.028, speed: 0.6, gravity: 0.5, seconds: 2, spread: 1.2, wide: 0.25 });

  // ── what a touch does ──
  scene.spot("Drop into the half-pipe", [CX, 0.4, CZ + 0.1], 0.42, act.swing(drop, 5.4, { turn: 1.5 }), act.burst(dust, 0.3), act.burst(dust, 1.7));
  scene.spot("Flip the board", [T[0], T[1] + 0.25, T[2] + 0.05], 0.3, act.hop(flipper, 0.75, 0.3), act.spin(flipped, 0.75, 2, { move: [0, 0.24, 0] }), act.hop(flipper, 0.75, 0.34, { after: 1.2 }), act.spin(flipped, 0.75, -3, { move: [0, 0.28, 0], after: 1.2 }));
  scene.spot("Grind the rail", [G[0], 0.3, G[2]], 0.34, act.go(grinder, 5, { move: [2.6, 0, 0] }), act.bow(grinder, 1.75, [0, 0.27, 0], 0.1), act.bow(grinder, 1.75, [0, 0.27, 0], 3.15), act.burst(sparks, 0.6), act.burst(sparks, 3.6));
  scene.spot("Swap the picture on the wall", [WX, 0.6, WZ + 0.1], 0.66, act.flip(fresh, 1.3, { move: [0, 0, 0.045], after: 0.35 }), act.burst(paint), act.swing(sprayer, 1.8, { turn: 0.5 }));
  scene.spot("Play the boom box", [B[0], 0.25, B[2] + 0.08], 0.34, ...[0, 1, 2, 3, 4, 5].map((i) => act.hop(box1, 0.38, 0.07, { turn: i % 2 ? 0.08 : -0.08, after: i * 0.5 })), act.burst(music));
  scene.spot("Ride the bike round", [ox + Math.sin(A) * or, 0.32, oz + Math.cos(A) * or], 0.32, act.spin(ride, 6, 2));
  scene.spot("Make the dog jump and spin", { who: dog, at: [D[0], 0.25, D[2]] }, 0.34, act.spin({ who: dog, through: D, along: [0, 1, 0] }, 0.8, 1, { move: [0, 0.42, 0] }), act.spin({ who: dog, through: [D[0], 0.2, D[2]], along: [0, 0, 1] }, 0.9, -1, { move: [0, 0.5, 0], after: 1.1 }));
  scene.spot("Shoot the ball at the hoop", [P[0], 0.12, P[2]], 0.24, act.go(ball, 3.4, { move: [H[0] - 0.02 - P[0], 0.98, H[2] + 0.08 - P[2]], turn: -Math.PI * 4 }), act.bow(ball, 1.3, [0, 0.62, 0]));
  scene.spot("Scare the pigeons", [0.42, 0.12, 1.22], 0.3, act.go(pigeons[0], 5.2, { move: [-0.8, 1.7, -0.6], turn: 1 }), act.go(pigeons[1], 5.4, { move: [0.7, 1.9, -0.3], turn: -1, after: 0.12 }), act.burst(feathers));
  scene.spot("Switch the floodlights", [-2.45, 2.0, 0.92], 0.36, act.lamps(0));
  return scene;
}
