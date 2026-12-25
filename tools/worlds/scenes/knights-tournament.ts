import { shadeOn } from "../animals";
import { beast, comes, flag, person, tent } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function knightsTournament(): Scene {
  const scene = new Scene("knights-tournament", "Knights' tournament", { rock: "#8E8A84", grass: "#76B04A", wall: "#F2E2BC", roof: "#2F62B8", wood: "#9C683E", water: "#4E8FD8", light: "#FFD25E", pine: "#2F6A44", cloth: "#D63A34", bloom: "#F2A0B8", metal: "#AEB8C8", snow: "#FFFDF4" });
  scene.about = "Two knights gallop along the barrier to your pointer, for a king who is not easy to please.";
  scene.words = "medieval jousting horses castle crown bird";
  scene.view = { yaw: 0.22, pitch: 0.34, distance: 17, target: [0, 0.64, 0] };
  scene.light = "day";
  scene.sky = skyLike("look-silk-bloom", { stops: ["#1E4FA8", "#3F7FD0", "#8FC0F0", "#F6E3A8", "#FFFBEA"], brightness: 1 });
  const kit = new Kit(scene, 1412);
  const [wood, dark, cream, white, red, blue, gold, steel, black, leaf] = [kit.mat("wood"), kit.mat("dark"), kit.mat("wall"), kit.mat("white"), kit.mat("cloth"), kit.mat("roof"), kit.mat("gold", { surface: "light", gain: 0.92 }), kit.mat("metal", { gain: 1.15 }), kit.mat("black"), kit.mat("leaf")];

  const LANE = 0.62;
  const ground = kit.slab({ w: 2.45, d: 1.6, deep: 0.3, hill: (x, z) => 0.02 * noise(x * 1.6, 1, z * 1.6), paint: (x, z) => {
    const track = Math.abs(z - LANE) < 0.52 && Math.abs(x) < 2.3;
    if (track) return { mat: kit.mat("sand"), tone: 0.88 + 0.14 * noise(x * 7, 1, z * 7) - (Math.abs(Math.abs(z - LANE) - 0.28) < 0.05 ? 0.12 : 0) };
    return { mat: kit.mat("grass"), tone: (fract(x / 0.5) < 0.5 ? 1.05 : 0.92) + 0.08 * noise(x * 6, 2, z * 6) };
  } });
  const here = (x: number, z: number, up = 0): Vec3 => [x, ground(x, z) + up, z];

  // ── the barrier, in the colours of both ──
  scene.add(box(0, 0.23, LANE, 1.75, 0.085, 0.02, 0.006), (x, y) => (Math.abs(y - 0.23) > 0.065 ? gold : fract((x + (y - 0.2) * 0.8) / 0.36) < 0.5 ? red : white));
  scene.add(together(...Array.from({ length: 8 }, (_, i) => pole([-1.75 + i * 0.5, 0, LANE], [-1.75 + i * 0.5, 0.36, LANE], 0.022))), wood);
  for (let i = 0; i < 8; i++) scene.add(sphere(-1.75 + i * 0.5, 0.37, LANE, 0.032), gold);

  // ── the two riders: horse, cloth, armour, lance, all facing +z ──
  const rider = (coat: number, trim: number, hide: number, plume: number): Thing => {
    const check = (_x: number, y: number, z: number) => (z > 0 !== y > 0.3 ? coat : trim);
    return beast(kit, { coat: "white", long: 0.27, wide: 0.115, deep: 0.12, legs: 0.27, thick: 0.034, neck: [0.09, 0.24], head: 0.1, tail: "long", ears: "up", paint: (_x, y) => ({ mat: hide, tone: y < 0.1 ? 0.8 : 1 }) })
      .add(shape((x, y, z) => { const skirt = 0.13 + 0.03 * clamp((0.4 - y) / 0.24, 0, 1); return Math.max(Math.abs(flat(Math.max(0, Math.abs(x) - 0.0), Math.max(0, y - 0.4) * 1.0) - skirt) - 0.014, Math.abs(z) - 0.25, 0.17 + 0.03 * Math.abs(Math.sin(z * 16)) - y) * 0.7; }, [0, 0.35, 0], 0.4), check)
      .add(together(capsule([-0.13, 0.5, 0.02], [-0.16, 0.28, 0.06], 0.036), capsule([0.13, 0.5, 0.02], [0.16, 0.28, 0.06], 0.036)), steel)
      .add(melted(0.03, ellipsoid(0, 0.64, 0, 0.1, 0.13, 0.085), sphere(-0.1, 0.7, 0, 0.045), sphere(0.1, 0.7, 0, 0.045)), (_x, y, z) => (z > 0.05 && y < 0.7 ? coat : steel))
      .add(melted(0.015, sphere(0, 0.83, 0, 0.075), box(0, 0.81, 0.05, 0.045, 0.04, 0.04, 0.01)), (_x, y, z) => (Math.abs(y - 0.835) < 0.013 && z > 0.03 ? black : { mat: steel, tone: 1.12 }))
      .add(together(...[0, 1, 2, 3].map((i) => sphere(0, 0.92 + 0.02 * Math.sin(i), -0.01 - i * 0.055, 0.045 - i * 0.005))), plume)
      .add(capsule([-0.1, 0.68, 0.0], [-0.15, 0.58, 0.14], 0.032), steel)
      .add(shape((x, y, z) => { const [u, v] = [z - 0.12, y - 0.6]; return Math.max(Math.abs(x + 0.19) - 0.016, Math.abs(u) - 0.085 * clamp((v + 0.16) / 0.12, 0, 1), v - 0.1, -0.16 - v) * 0.8; }, [-0.19, 0.58, 0.12], 0.17), (_x, y, z) => (Math.abs(y - 0.61) < 0.02 || Math.abs(z - 0.12) < 0.016 ? trim : coat));
  };
  const lance = (coat: number): Thing => new Thing().add(capsule([0.1, 0.68, 0], [0.15, 0.57, 0.1], 0.032), steel).add(pole([0.15, 0.555, -0.16], [0.1, 0.6, 0.92], 0.026, 0.014), (_x, _y, z) => (fract(z / 0.16) < 0.5 ? coat : white)).add(cone(0.147, 0.565, 0.13, 0.05, 0.03, 0.03), gold);
  const L: Vec3 = here(-1.7, LANE + 0.3);
  const R: Vec3 = here(1.8, LANE - 0.3);
  const bay = kit.mat("bay", { surface: "wood", gain: 0.95, grain: 0.06 });
  /** Each of them gallops to the pointer along their own side of the barrier. */
  const gallops = (thing: Thing, at: Vec3, yaw: number, strolls: number) => {
    // The other one stops where they face each other.
    const { who, part } = comes(scene, thing.with(shadeOn(kit, 0.15, 0.4)), at, { yaw, size: 1.36, leaps: [0.08, 0.4], beside: [Math.sign(at[0]) * 0.62, 0, 0], from: [-1.75, 0, at[2]], to: [1.85, 0, at[2]], speed: 2.8, strolls });
    return { who, part, at, far: [-at[0], 0, at[2]] as Vec3 };
  };
  const knights = [
    gallops(rider(red, gold, kit.mat("grey", { surface: "metal", gain: 1.2 }), white).with(lance(red)), L, Math.PI / 2, 13),
    gallops(rider(blue, white, bay, red).with(lance(blue)), R, -Math.PI / 2, 17),
  ];

  // ── the royal box at the back ──
  const K: Vec3 = [0.1, 0, -0.95];
  scene.add(box(K[0], 0.2, K[2], 0.72, 0.2, 0.34, 0.01), (x, y, _z, _nx, ny, nz) => (nz > 0.5 && y > 0.12 && y < 0.34 ? { mat: fract(x / 0.24) < 0.5 ? blue : gold, tone: 0.95 } : { mat: wood, tone: ny > 0.5 && fract(x / 0.12) < 0.1 ? 0.7 : 1 }));
  for (const x of [-0.68, 0.68]) for (const z of [-0.28, 0.28]) scene.add(pole([K[0] + x, 0.4, K[2] + z], [K[0] + x, 1.28, K[2] + z], 0.026), (_X, y) => (fract(y / 0.12) < 0.5 ? white : red));
  scene.add(shape((x, y, z) => { const [u, v] = [Math.abs(x - K[0]), Math.abs(z - K[2])]; const y0 = 1.62 - 0.3 * Math.max(u / 0.78, v / 0.42); return Math.max(Math.abs(y - y0) - 0.024, u - 0.78, v - 0.42) * 0.8; }, [K[0], 1.45, K[2]], 0.95), (x) => ({ mat: fract((x - K[0]) / 0.26 + 0.25) < 0.5 ? red : cream, tone: 1 }));
  scene.add(shape((x, y, z) => Math.max(Math.abs(z - K[2] - 0.42) - 0.014, Math.abs(x - K[0]) - 0.78, y - 1.33, 1.2 + 0.05 * Math.abs(Math.cos((x - K[0]) * 12.08)) - y) * 0.8, [K[0], 1.27, K[2] + 0.42], 0.82), (x) => (fract((x - K[0]) / 0.26 + 0.25) < 0.5 ? red : cream));
  scene.add(sphere(K[0], 1.66, K[2], 0.05), gold);
  for (const x of [-0.28, 0.28]) scene.add(together(box(K[0] + x, 0.52, K[2] - 0.12, 0.12, 0.12, 0.09, 0.01), box(K[0] + x, 0.78, K[2] - 0.2, 0.12, 0.2, 0.025, 0.01)), (_x, y) => (y > 0.93 ? gold : { mat: red, tone: 0.8 }));
  const crown = (t: Thing) => t.add(shape((x, y, z) => Math.max(Math.abs(flat(x, z) - 0.052) - 0.012, Math.abs(y - 0.31 + 0.02 * Math.cos(Math.atan2(z, x) * 6)) - 0.032) * 0.8, [0, 0.31, 0], 0.09), gold);
  const king = scene.part({ pivot: [K[0] - 0.28, 0.6, K[2]] });
  const kingAt: Vec3 = [K[0] - 0.28, 0.6, K[2] - 0.02];
  scene.put(crown(person(kit, { coat: "cloth", legs: "wall", skin: "brass", hat: "none", sits: true, wave: true })).add(ellipsoid(0, 0.19, 0.05, 0.036, 0.05, 0.022), white), kingAt, { yaw: 0.12, size: 1.2, part: king, looks: 0.5 });
  scene.put(crown(person(kit, { coat: "roof", legs: "roof", skin: "brass", hat: "none", sits: true })).add(ellipsoid(0, 0.21, -0.045, 0.07, 0.1, 0.03), kit.mat("ginger")), [K[0] + 0.28, 0.6, K[2] - 0.02], { yaw: 0.05, size: 1.15, looks: 0.5 });

  // ── heralds beside the thrones, their trumpets up ──
  const horns = scene.part({ pivot: [K[0], 0.75, K[2] + 0.2], axis: [1, 0, 0] });
  const bells: Vec3[] = [];
  for (const s of [-1, 1]) {
    const at: Vec3 = [K[0] + s * 0.54, 0.4, K[2] + 0.2];
    scene.put(person(kit, { coat: s < 0 ? "roof" : "cloth", legs: "wall", hat: "cap", hatMat: s < 0 ? "cloth" : "roof" }), at, { yaw: 0.1, size: 1.15 });
    scene.put(new Thing().add(together(capsule([0.06, 0.28, 0.01], [0.05, 0.36, 0.14], 0.022), capsule([-0.06, 0.28, 0.01], [-0.02, 0.36, 0.14], 0.022)), s < 0 ? blue : red).add(together(pole([0, 0.36, 0.07], [0, 0.42, 0.42], 0.016), cone(0, 0, 0, 0.001, 0.001, 0.001), tipped(cone(0, 0.43, 0.46, 0.018, 0.062, 0.05), [0, 0.43, 0.46], [1, 0, 0], Math.PI / 2 - 0.17)), gold).add(shape((x, y, z) => Math.max(Math.abs(x) - 0.012, Math.abs(z - 0.26) - 0.08, y - 0.385, 0.2 + 0.04 * Math.abs(Math.sin(z * 39)) - y) * 0.85, [0, 0.29, 0.26], 0.14), s < 0 ? red : blue), at, { yaw: 0.1, size: 1.15, part: horns });
    bells.push([at[0] + 0.06, at[1] + 0.5, at[2] + 0.6]);
  }

  // ── tents, banners, and people along the rope ──
  const camp = (x: number, z: number, a: number, b: number, size: number) =>
    scene.put(new Thing().add(shape((X, y, Z) => { const r = flat(X, Z); const wall = y < 0.42 ? 0.36 : 0.42 * (1 - (y - 0.42) / 0.46); return Math.max((r - wall) * 0.72, -y, y - 0.86); }, [0, 0.42, 0], 0.62), (X, y, Z) => { const s = Math.atan2(X, Z); return Math.abs(s) < 0.34 - y * 0.6 && y < 0.36 ? { mat: dark, tone: 0.7 } : Math.abs(y - 0.42) < 0.03 ? gold : { mat: fract((s / 6.2832) * 12) < 0.5 ? a : b, tone: 1 }; }).add(sphere(0, 0.89, 0, 0.035), gold), here(x, z), { size, yaw: 0.2 });
  camp(-1.55, -0.95, red, cream, 1.15);
  camp(-2.08, -0.35, blue, white, 0.86);
  camp(1.75, -0.98, blue, cream, 1.15);
  scene.put(tent(kit, 0.3, 0.3, 0.46, "leaf", { stripe: "wall" }), here(2.12, -0.32), { yaw: -0.5 });
  const colours = scene.part({ near: { reach: 0.4, move: [0, 0.08, 0], at: [-0.7, 1.05, -1.42] } });
  for (const [x, z, a, b] of [[-0.86, -1.42, "cloth", "wall"], [1.05, -1.42, "roof", "wall"]] as const) {
    const at = here(x, z);
    scene.add(pole(at, [x, 1.95, z], 0.024), wood);
    scene.add(sphere(x, 1.97, z, 0.036), gold);
    scene.put(Object.assign(new Thing(), { discs: flag(kit, 1.2, [a, b, a], { w: 0.5, tall: 0.34 }).discs }), at, { part: colours });
  }
  scene.put(kit.string([-0.86, 1.86, -1.42], [1.05, 1.86, -1.42], 16, { sag: 0.24, flags: ["cloth", "brass", "roof", "wall"] }), [0, 0, 0]);
  const crowd = [0, 1].map((i) => scene.part({ move: [0, 0.03, 0], beats: 25 + i * 3, start: i * 2, near: { reach: 0.6, wakes: true, at: [-0.85, 0.3, -0.32] } }));
  const coats = ["leaf", "bloom", "brass", "water", "wall", "roof", "cloth", "ginger"] as const;
  for (let i = 0; i < 9; i++) {
    const x = i < 5 ? -1.25 + i * 0.25 : 0.95 + (i - 5) * 0.27;
    if (Math.abs(x - 0.1) < 0.8 && i > 4) continue;
    const z = i < 5 ? -0.32 : -0.34;
    if (x > -0.55 && x < 0.8) continue;
    scene.put(person(kit, { coat: coats[i % 8], legs: "dark", hat: i % 3 === 0 ? "hood" : i % 3 === 1 ? "straw" : "cap", hatMat: coats[(i * 3 + 2) % 8], wave: i % 2 === 0 }), here(x, z), { yaw: 0.05 + 0.2 * shadeOf(i, 4), size: 1.02 + 0.12 * shadeOf(i, 7), part: crowd[i % 2] });
  }

  // ── an archer and a target in front ──
  const BOW: Vec3 = here(-1.05, 1.38);
  const MARK: Vec3 = here(0.72, 1.36);
  scene.put(person(kit, { coat: "leaf", legs: "dark", hat: "hood", hatMat: "leaf" }).add(capsule([0.06, 0.28, 0.01], [0.02, 0.3, 0.16], 0.022), leaf), BOW, { yaw: Math.PI / 2 + 0.1, size: 1.15 });
  scene.add(shape((x, y, z) => { const [u, v] = [x - BOW[0] - 0.12, y - BOW[1] - 0.34]; const a = Math.atan2(v, u); return Math.max(Math.abs(flat(u, v) - 0.21) - 0.016, Math.abs(z - BOW[2] + 0.02) - 0.016, Math.abs(a) - 1.15) * 0.7; }, [BOW[0] + 0.2, BOW[1] + 0.34, BOW[2]], 0.3), { mat: wood, tone: 1.2 });
  const arrow = scene.part({ pivot: [BOW[0] + 0.2, BOW[1] + 0.35, BOW[2]], axis: [0, 0, 1] });
  scene.add(together(pole([BOW[0] + 0.06, BOW[1] + 0.35, BOW[2] - 0.02], [BOW[0] + 0.42, BOW[1] + 0.35, BOW[2] - 0.02], 0.014), box(BOW[0] + 0.08, BOW[1] + 0.35, BOW[2] - 0.02, 0.036, 0.03, 0.008)), (x) => (x < BOW[0] + 0.13 ? red : x > BOW[0] + 0.38 ? steel : cream), { part: arrow, shadow: false });
  const butt = scene.part({ pivot: MARK, axis: [0, 0, 1] });
  scene.add(tipped(cylinder(MARK[0], MARK[1] + 0.36, MARK[2], 0.25, 0.05, 0.01), [MARK[0], MARK[1] + 0.36, MARK[2]], [0.75, 0, 0.66], Math.PI / 2), (x, y, z) => { const d = flat(y - MARK[1] - 0.36, (x - MARK[0]) * 0.75 + (z - MARK[2]) * 0.66); return d < 0.05 ? gold : d < 0.105 ? red : d < 0.16 ? blue : d < 0.21 ? white : { mat: kit.mat("straw", { surface: "light", gain: 0.72, grain: 0.2 }), tone: 1 }; }, { part: butt });
  scene.add(together(pole([MARK[0] + 0.16, MARK[1], MARK[2] - 0.14], [MARK[0] + 0.03, MARK[1] + 0.6, MARK[2]], 0.02), pole([MARK[0] + 0.16, MARK[1], MARK[2] + 0.14], [MARK[0] + 0.03, MARK[1] + 0.6, MARK[2]], 0.02), pole([MARK[0] - 0.12, MARK[1], MARK[2]], [MARK[0] + 0.04, MARK[1] + 0.6, MARK[2]], 0.02)), wood, { part: butt });

  // ── a jester with a ball, a squire with a pig, a falcon ──
  const J: Vec3 = here(1.62, 1.34);
  const fool = scene.part({ pivot: [J[0], J[1] + 0.28, J[2]], axis: [0, 0, 1] });
  const half = (a: number, b: number) => (x: number) => (x < 0 ? a : b);
  scene.put(
    new Thing()
      .add(together(capsule([-0.035, 0.02, 0], [-0.03, 0.15, 0], 0.028), capsule([0.035, 0.02, 0], [0.03, 0.15, 0], 0.028)), half(blue, red))
      .add(melted(0.03, cone(0, 0.215, 0, 0.088, 0.045, 0.085), sphere(0, 0.29, 0, 0.045)), half(red, gold))
      .add(together(capsule([-0.06, 0.28, 0], [-0.14, 0.38, 0.03], 0.022), capsule([0.06, 0.28, 0], [0.14, 0.38, 0.03], 0.022)), half(gold, red))
      .add(sphere(0, 0.37, 0.005, 0.058), kit.mat("sand"))
      .add(melted(0.015, ellipsoid(0, 0.41, -0.005, 0.062, 0.03, 0.06), capsule([-0.03, 0.43, 0], [-0.13, 0.47, 0], 0.024), capsule([0.03, 0.43, 0], [0.13, 0.47, 0], 0.024), capsule([0, 0.43, 0], [0, 0.52, -0.02], 0.024)), half(red, blue))
      .add(together(sphere(-0.15, 0.455, 0, 0.022), sphere(0.15, 0.455, 0, 0.022), sphere(0, 0.545, -0.02, 0.022)), gold),
    J,
    { yaw: 0.2, size: 1.2, part: fool, looks: 0.5 }
  );
  const balls = scene.part({ pivot: [J[0], J[1] + 0.72, J[2] + 0.06], axis: [0, 0, 1], turns: 9 });
  [white, gold, kit.mat("bloom")].forEach((mat, i) => scene.add(sphere(J[0] + Math.sin(i * 2.094) * 0.17, J[1] + 0.72 + Math.cos(i * 2.094) * 0.17, J[2] + 0.06, 0.042), mat, { part: balls, shadow: false }));
  const PIG: Vec3 = here(-0.12, 1.36);
  const sow = scene.part({ pivot: [PIG[0] + 0.02, 0, PIG[2] - 0.24], near: { reach: 0.36, move: [0.2, 0, 0], at: PIG, stays: 1 } });
  scene.put(beast(kit, { coat: "bloom", long: 0.15, wide: 0.085, deep: 0.085, legs: 0.06, neck: [0.02, 0], head: 0.075, snout: "bloom", tail: "short", ears: "up", thick: 0.022 }), PIG, { yaw: Math.PI / 2, size: 1.1, part: sow });

  // ── a falcon on the roof of the box, and a post to practise on ──
  const F: Vec3 = [K[0], 1.7, K[2]];
  const falcon = scene.part({ pivot: [F[0] + 1.2, F[1], F[2] + 0.1], axis: [0, 1, 0.14], near: { reach: 0.45, move: [0, 0.2, 0], at: [F[0], F[1] + 0.1, F[2]], stays: 1 } });
  scene.put(kit.bird("white", "ginger", "brass", { flying: true }), F, { yaw: 0, size: 1.4, part: falcon });
  const Q: Vec3 = here(-2.2, 1.4);
  const post = scene.part({ pivot: Q, near: { reach: 0.36, turn: 0.9, at: [Q[0], Q[1] + 0.5, Q[2]] } });
  scene.add(together(pole(Q, [Q[0], Q[1] + 0.7, Q[2]], 0.032), box(Q[0], Q[1] + 0.02, Q[2], 0.12, 0.03, 0.12, 0.01)), wood);
  scene.add(pole([Q[0] - 0.3, Q[1] + 0.62, Q[2] + 0.02], [Q[0] + 0.3, Q[1] + 0.62, Q[2] - 0.02], 0.026), wood, { part: post });
  scene.add(shape((x, y, z) => { const [u, v] = [x - Q[0] - 0.26, y - Q[1] - 0.55]; return Math.max(Math.abs(z - Q[2] - 0.04) - 0.02, Math.abs(u) - 0.125 * clamp((v + 0.24) / 0.2, 0, 1), v - 0.13, -0.24 - v) * 0.8; }, [Q[0] + 0.26, Q[1] + 0.5, Q[2]], 0.26), (x) => (x < Q[0] + 0.26 ? white : red), { part: post });
  scene.add(together(pole([Q[0] - 0.28, Q[1] + 0.62, Q[2] + 0.02], [Q[0] - 0.28, Q[1] + 0.42, Q[2] + 0.02], 0.012), ellipsoid(Q[0] - 0.28, Q[1] + 0.34, Q[2] + 0.02, 0.07, 0.1, 0.07)), kit.mat("sand"), { part: post });

  // ── what a touch does ──
  const bang = scene.burst({ at: [0, 0.74, LANE], count: 90, mat: [wood, white, gold], r: 0.03, speed: 1.6, gravity: 2.6, seconds: 1.5, spread: 1, wide: 0.05, light: [1, 0.9, 0, 0] });
  const dust = [L, R].map((p, i) => scene.burst({ at: [p[0] + (i ? -0.2 : 0.2), 0.05, p[2]], count: 60, mat: kit.mat("dust", { surface: "wall", gain: 0.95, soft: true }), r: 0.06, speed: 0.7, gravity: -0.1, seconds: 1.5, spread: 0.9, wide: 0.12, up: 0.1, light: [1, 0.9, 0.2, 0] }));
  const notes = bells.map((at) => scene.burst({ at, count: 34, mat: [gold, white, red], r: 0.03, speed: 1.2, gravity: -0.15, seconds: 1.5, spread: 0.45, way: [0.1, 0.4, 1], wide: 0.02, light: [1, 1, 0, 0] }));
  const petals = scene.burst({ at: [K[0], 1.2, K[2] + 0.5], count: 170, mat: [kit.mat("bloom"), white, gold], r: 0.028, speed: 1.4, gravity: 0.9, seconds: 2.8, spread: 1.1, wide: 0.6, up: 0.4, light: [1, 0.9, 0, 0] });
  scene.spot("Shoot at the target", [BOW[0] + 0.12, BOW[1] + 0.3, BOW[2]], 0.28, act.go(arrow, 2.4, { move: [MARK[0] - BOW[0] - 0.36, 0.01, MARK[2] - BOW[2] + 0.02], turn: 0 }), act.bow(arrow, 2.4 * 0.38, [0, 0.16, 0]), act.swing(butt, 1.2, { turn: -0.12, after: 0.85 }), act.bow(arrow, 2.4 * 0.38, [0, -0.75, 0], 2.4 * 0.62));
  scene.spot("Make the jester flip", [J[0], J[1] + 0.3, J[2]], 0.3, act.spin(fool, 0.9, 1, { move: [0, 0.42, 0] }), act.spin(fool, 0.9, -1, { move: [0, 0.42, 0], after: 1.15 }), act.hop(balls, 2.1, 0.75));
  scene.spot("Spin the practice post", [Q[0], Q[1] + 0.5, Q[2]], 0.3, act.spin(post, 3, 4));
  scene.spot("Chase the pig", [PIG[0], PIG[1] + 0.14, PIG[2]], 0.22, act.spin(sow, 3.2, 2), ...[0, 1, 2, 3, 4, 5].map((i) => act.hop(sow, 0.4, 0.07, { after: i * 0.52 })));
  scene.spot("Blow the trumpets", bells[0], 0.34, ...[0, 0.75, 1.3].flatMap((t) => [act.burst(notes[0], t), act.burst(notes[1], t)]), act.swing(horns, 2.2, { turn: -0.1 }));
  scene.spot("Fly the falcon", [F[0], F[1] + 0.12, F[2]], 0.24, act.spin(falcon, 5, 1, { move: [0, 0.3, 0] }));
  scene.spot("Bow to the king", [kingAt[0], 0.85, kingAt[2]], 0.28, act.hop(king, 0.9, 0.16), act.burst(petals, 0.4));
  scene.spot("Cheer with the crowd", [-0.85, 0.3, -0.32], 0.42, ...[0, 1, 2].flatMap((i) => [act.hop(crowd[0], 0.45, 0.17, { after: i * 0.5 }), act.hop(crowd[1], 0.45, 0.17, { after: 0.25 + i * 0.5 })]));
  scene.spot("Raise or lower the banners", [-0.7, 1.05, -1.42], 0.34, act.flip(colours, 1.8, { move: [0, 0.62, 0] }));
  // They ride to their own ends, rear up, charge past each other and come back.
  scene.spot("Start the joust", { who: knights[0].who, at: [L[0] + 0.1, 0.6, L[2]] }, 0.5, act.burst(dust[0], 1), act.burst(dust[1], 1), act.burst(bang, 1.9), ...knights.flatMap(({ who, part, at, far }) => [act.send(who, at, 1.2), act.hop(part, 0.55, 0.05, { turn: -0.3, after: 0.6 }), act.send(who, far, 2, 1.2)]));
  return scene;
}
