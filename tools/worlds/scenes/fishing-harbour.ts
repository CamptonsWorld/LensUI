import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { person } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, type Vec3 } from "../shapes";

export function fishingHarbour(): Scene {
  const scene = new Scene("fishing-harbour", "Fishing harbour", { rock: "#8C97A6", grass: "#7CC070", wall: "#FFF4E0", roof: "#F0764A", wood: "#9E6C48", water: "#2C9FD6", light: "#FFDC78", pine: "#2F7C86", cloth: "#E4384A", bloom: "#F7A79A", metal: "#8E9DB0", snow: "#FFFFFF" });
  scene.about = "Tall painted houses on a stone quay, boats that rock, and a seal that comes up to look.";
  scene.words = "harbor port ocean dock pier town village ships trawler seagull";
  scene.view = { yaw: 0.4, pitch: 0.38, distance: 17, target: [0, 0.45, 0] };
  scene.light = "day";
  scene.key = [-0.4, 0.66, 0.64];
  scene.sky = skyLike("soft-tidal-bands", { stops: ["#5FA9D6", "#8CC6E6", "#B9DEF0", "#DDF0F8", "#FFFFFF"] });
  scene.air.wave = 0.035;
  const kit = new Kit(scene, 2003);
  const [stone, white, red, yellow, salmon, teal, blue, wood, iron, metal, black, glass] = [kit.mat("stone"), kit.mat("white"), kit.mat("cloth"), kit.mat("brass", { gain: 0.98 }), kit.mat("bloom"), kit.mat("pine", { gain: 1.2 }), kit.mat("water"), kit.mat("wood"), kit.mat("iron"), kit.mat("metal"), kit.mat("black"), kit.mat("glass", { surface: "pine", gain: 0.62, grain: 0.03 })];

  // ── the sea, the quay of stone blocks and a pier of planks ──
  const [W, D] = [2.75, 2.0];
  const Q = 0.3;
  const EDGE = -0.32;
  kit.sea({ w: W, d: D, y: 0, deep: 0.8, shore: (_x, z) => z - EDGE });
  const slabs = (x: number, y: number, z: number, ny: number): Paint => {
    if (ny > 0.5) { if (z > EDGE - 0.14) return { mat: stone, tone: fract((x + 9) / 0.42) < 0.05 ? 0.7 : 1.2 }; const row = Math.floor((z + 9) / 0.16); return fract((x + 9) / 0.22 + (row & 1) * 0.5) < 0.09 || fract((z + 9) / 0.16) < 0.12 ? { mat: stone, tone: 0.75 } : { mat: stone, tone: 0.95 + 0.16 * shadeOf(Math.floor((x + 9) / 0.22 + (row & 1) * 0.5), row) }; }
    if (y < 0.05) return { mat: kit.mat("leaf", { gain: 0.6 }), tone: 0.9 + 0.2 * noise(x * 6, y * 6, z * 6) };
    return kit.masonry("stone", stone)(Math.abs(x) > W - 0.08 ? z : x, y, x, y, z);
  };
  scene.add(box(0, Q / 2 - 0.3, (EDGE - D) / 2, W - 0.02, Q / 2 + 0.3, (D + EDGE) / 2 - 0.02, 0.01), (x, y, z, _nx, ny) => slabs(x, y, z, ny));
  const PX = 1.72;
  scene.add(box(PX, Q - 0.045, 0.62, 0.3, 0.03, 0.98, 0.005), (_x, _y, z) => ({ mat: wood, tone: fract((z + 9) / 0.1) < 0.13 ? 0.62 : 1.0 + 0.2 * shadeOf(Math.floor((z + 9) / 0.1)) }));
  scene.add(together(...[-0.24, 0.24].flatMap((x) => [0, 0.5, 1.0, 1.5].map((z) => pole([PX + x, -0.6, z], [PX + x, Q + (z > 0.9 ? 0.16 : 0.02), z], 0.04)))), { mat: wood, tone: 0.8 });

  const slate = kit.mat("slate", { surface: "rock", gain: 0.62, grain: 0.1 });

  // ── five houses, each its own colour, with gables that face the water ──
  const house = (x: number, w: number, h: number, wall: number, floors: number, look: number): void => {
    const front = -0.98;
    const back = -1.82;
    const top = Q + h;
    const peak = 0.34 + w * 0.5;
    const plain = (X: number, y: number) => Math.max(Math.abs(X - x) - w, (Math.abs(X - x) * peak + (y - top - peak) * w) / Math.hypot(peak, w));
    // A stepped gable is a wall in front of the roof, a little higher than it.
    const steps = (X: number, y: number) => Math.max(Math.abs(X - x) - (y < top + 0.06 ? w : y < top + peak * 0.45 ? w * 0.72 : y < top + peak * 0.8 ? w * 0.44 : w * 0.18), y - top - peak * 1.08);
    const gableAt = look === 1 ? steps : plain;
    const body = shape((X, y, z) => Math.max(Math.min(plain(X, y), Math.max(gableAt(X, y), front - 0.09 - z)), Q - y, z - front, back - z) * 0.9, [x, Q + (h + peak) / 2, (front + back) / 2], Math.hypot(w, (h + peak) / 2, 0.45) + 0.1);
    scene.add(body, (X, y, _z, _nx, _ny, nz) => {
      if (nz < 0.5) return { mat: wall, tone: 0.9 };
      const u = X - x;
      if (gableAt(X, y) > -0.035) return { mat: white, tone: 1 };
      if (y < Q + 0.09) return { mat: stone, tone: 0.8 };
      // A door on the left, windows above and beside it.
      const du = u + w * 0.48;
      if (y < Q + 0.44 && Math.abs(du) < 0.1) return Math.abs(du) > 0.075 || y > Q + 0.415 ? white : { mat: look === 2 ? teal : wood, tone: Math.abs(du) < 0.012 ? 0.6 : 0.95 };
      for (let f = 0; f < floors; f++) for (const s of f === 0 ? [0.42] : w > 0.3 ? [-0.5, 0.5] : [0]) {
        const [a, b] = [Math.abs(u - s * w), Math.abs(y - (Q + 0.32 + f * 0.42))];
        if (a < 0.095 && b < 0.125) return a > 0.072 || b > 0.1 || a < 0.012 || b < 0.012 ? white : glass;
        if (f > 0 && a < 0.15 && b < 0.125) return { mat: look === 0 ? teal : wood, tone: fract(y / 0.045) < 0.3 ? 0.75 : 1 };
      }
      if (flat(u, y - top - peak * 0.28) < 0.062) return flat(u, y - top - peak * 0.28) > 0.042 ? white : glass;
      return { mat: wall, tone: fract((y - Q) / 0.07) < 0.13 ? 0.88 : 1.02 };
    });
    const slope = shape((X, y, z) => Math.max(Math.abs((Math.abs(X - x) * peak + (y - top - peak) * w) / Math.hypot(peak, w) - 0.035) - 0.035, Math.abs(X - x) - w - 0.07, z - front - (look === 1 ? -0.09 : 0.06), back - 0.04 - z), [x, top + peak / 2, (front + back) / 2], Math.hypot(w + 0.1, peak / 2 + 0.1, 0.55));
    scene.add(slope, (X, y, z) => kit.tiles(look === 0 ? slate : kit.mat("roof"), flat(X - x, y - top - peak), z));
    // Boxes of flowers under the windows of the first floor.
    for (const s of w > 0.3 ? [-0.5, 0.5] : [0]) if (floors > 1) { scene.add(box(x + s * w, Q + 0.6, front + 0.04, 0.1, 0.022, 0.03), wood); for (let i = 0; i < 7; i++) scene.disc({ at: [x + s * w - 0.085 + i * 0.028, Q + 0.645, front + 0.055], faces: [0, 0.5, 0.8], r: 0.026, mat: i % 2 ? red : kit.mat("leaf"), moves: DISC.sway, start: 0.1 }); }
  };
  house(-2.2, 0.4, 0.92, red, 2, 2);
  house(-1.42, 0.34, 1.22, yellow, 3, 1);
  house(-0.7, 0.36, 0.98, white, 2, 0);
  house(0.06, 0.37, 1.3, salmon, 3, 2);
  house(0.8, 0.34, 1.0, blue, 2, 1);
  scene.put(kit.tree(1.15, 0.42), [1.52, Q, -1.45]);
  // A shed for nets, open at the front.
  scene.put(kit.house({ w: 0.36, d: 0.28, h: 0.42, roof: 0.26, eave: 0.07, walls: "planks", door: 0, roofMat: slate, lit: null }), [2.24, Q, -1.32], { yaw: -0.15 });

  // ── the crane: it turns on its foot with a crate on the hook ──
  const K: Vec3 = [2.42, Q, -0.62];
  scene.add(cylinder(K[0], Q + 0.07, K[2], 0.17, 0.07, 0.01), { mat: stone, tone: 0.8 });
  const crane = scene.part({ pivot: [K[0], Q, K[2]], swing: 0.05, beats: 1 });
  scene.put(
    new Thing()
      .add(together(pole([0, 0.1, 0], [0, 1.02, 0], 0.045, 0.035), pole([0, 0.32, 0], [0, 1.18, 0.86], 0.036, 0.026), pole([0, 1.02, 0], [0, 1.18, 0.86], 0.014), pole([0, 0.98, 0], [0, 0.5, -0.26], 0.018)), (_x, y) => (y < 0.3 ? iron : yellow))
      .add(box(0, 0.4, -0.2, 0.09, 0.1, 0.09, 0.02), iron)
      .add(tipped(cylinder(0, 1.18, 0.87, 0.055, 0.02), [0, 1.18, 0.87], [0, 0, 1], Math.PI / 2), iron)
      .add(pole([0, 1.16, 0.92], [0, 0.72, 0.92], 0.01), black)
      .add(together(pole([0, 0.74, 0.92], [-0.12, 0.6, 0.92], 0.009), pole([0, 0.74, 0.92], [0.12, 0.6, 0.92], 0.009)), black)
      .with(kit.crate(0.24), [0, 0.36, 0.92])
      .with(kit.fish(0.24, metal, metal), [0.02, 0.63, 0.92], 1.2)
      .with(kit.fish(0.22, metal, metal), [-0.05, 0.62, 0.95], -0.6),
    K,
    { yaw: 0.15, size: 1.1, part: crane, looks: 1.5 }
  );

  // ── boats: a red trawler, a small sailing boat and a rowing boat ──
  const A: Vec3 = [-1.42, 0.0, 0.62];
  const trawler = scene.part({ pivot: A, axis: [0.35, 0, 1], swing: 0.05, move: [0, 0.022, 0], beats: 2 });
  scene.put(
    kit.boat(1.5, { hull: "cloth", stripe: "white", oars: false })
      .add(box(0, 0.36, -0.28, 0.17, 0.19, 0.2, 0.02), (x, y, z) => (y > 0.4 && y < 0.5 && (Math.abs(x) < 0.13 || Math.abs(z + 0.28) < 0.15) ? glass : white))
      .add(box(0, 0.565, -0.28, 0.21, 0.022, 0.24, 0.01), red)
      .add(together(pole([0, 0.2, 0.08], [0, 1.12, 0.08], 0.022, 0.014), pole([0, 0.42, 0.1], [0, 0.86, 0.62], 0.014)), wood)
      .add(together(...[[0, 1.1, 0.08, 0, 0.38, 0.72], [0, 1.1, 0.08, 0, 0.6, -0.4], [0, 0.86, 0.62, 0, 1.1, 0.08]].map((l) => pole([l[0], l[1], l[2]], [l[3], l[4], l[5]], 0.008))), black)
      .add(together(cylinder(0.07, 0.66, -0.36, 0.035, 0.085)), { mat: black, tone: 1.5 })
      .with(kit.barrel(0.17), [0.08, 0.1, 0.24])
      .with(kit.crate(0.15), [-0.1, 0.1, 0.3], 0.3)
      .with(person(kit, { coat: "brass", legs: "pine", hat: "hood", hatMat: "brass", wave: true }), [0.02, 0.1, 0.02], 0.6),
    A,
    { yaw: 1.05, size: 1.12, part: trawler }
  );
  for (let i = 0; i < 3; i++) for (let y = 0; y < 3 - i; y++) for (const f of [-1, 1]) scene.disc({ at: [A[0] + 0.07 + i * 0.04, A[1] + 1.2 - y * 0.03 - i * 0.012, A[2] + 0.04], faces: [0, 0.1, f], r: 0.024, mat: yellow, part: trawler });
  const puffs = scene.burst({ at: [A[0] - 0.32, 0.9, A[2] - 0.14], count: 60, mat: kit.mat("smoke"), r: 0.055, speed: 0.6, gravity: -0.12, seconds: 1.9, spread: 0.35, wide: 0.02, light: [0.95, 0.7, 0.1, 0] });
  const E: Vec3 = [0.86, 0.0, 0.5];
  const sail = scene.part({ pivot: E, axis: [0.2, 0, 1], swing: 0.07, move: [0, 0.02, 0], beats: 2, start: 2 });
  const canvas = new Thing();
  for (let v = 0; v < 1; v += 0.034) for (let u = 0; u < 1 - v; u += 0.036) for (const f of [-1, 1]) {
    canvas.disc({ at: [0.05 * Math.sin(u * 3), 0.3 + v * 0.92, -0.05 - u * 0.56], faces: [f, 0.1, 0.1], r: 0.024, mat: Math.abs(v - 0.4) < 0.07 ? red : white, tone: 1 + 0.06 * f, light: [0.95, 0.95, 0.1, 0] });
    if (u < 0.62 - v * 0.62) canvas.disc({ at: [0.04 * Math.sin(u * 4), 0.26 + v * 0.8, 0.05 + u * 0.72], faces: [f, 0.1, -0.1], r: 0.024, mat: white, tone: 1.04, light: [0.95, 0.95, 0.1, 0] });
  }
  scene.put(kit.boat(1.0, { hull: "wall", stripe: "pine", oars: false }).add(pole([0, 0.05, 0], [0, 1.28, 0], 0.018, 0.012), wood).add(pole([0, 0.27, 0], [0, 0.27, -0.62], 0.014), wood).with(canvas), E, { yaw: 1.0, size: 1.05, part: sail });
  const U: Vec3 = [1.14, 0, 1.5];
  const rowing = scene.part({ pivot: U, axis: [0, 0, 1], swing: 0.06, move: [0, 0.02, 0], beats: 2, start: 4 });
  scene.put(kit.boat(0.78, { hull: "water", stripe: "white" }), U, { yaw: 1.2, part: rowing });
  for (const [x, z, y0] of [[-2.42, 1.0, 0], [-1.95, 1.62, 2]]) {
    const buoy = scene.part({ pivot: [x, 0, z], axis: [1, 0, 0.4], swing: 0.16, move: [0, 0.022, 0], beats: 2, start: y0 });
    scene.add(together(ellipsoid(x, 0.05, z, 0.12, 0.09, 0.12), cone(x, 0.24, z, 0.075, 0.03, 0.13)), (_x, y) => (y > 0.14 && y < 0.24 ? white : red), { part: buoy });
    scene.add(sphere(x, 0.4, z, 0.036), yellow, { part: buoy });
    kit.surf([x, z], 0.15, 0.0, 26);
  }

  // ── on the quay: pots, barrels, a rack of nets, a bell, somebody with a rod ──
  const pot = (): Thing => new Thing().add(shape((x, y, z) => Math.max(flat(x * 0.8, y * 1.1) - 0.1, Math.abs(z) - 0.15, -y), [0, 0.05, 0], 0.22), (x, y, z) => (fract((z + 1) / 0.075) < 0.36 || y < 0.022 ? { mat: wood, tone: 1 } : fract((x + y + 1) / 0.05) < 0.4 ? { mat: teal, tone: 0.9 } : black));
  for (const [x, y, z, yaw] of [[-0.34, 0, -0.52, 0.1], [-0.07, 0, -0.56, -0.1], [-0.21, 0.1, -0.54, 0.15], [0.55, 0, -0.56, 1.4]]) scene.put(pot(), [x, Q + y, z], { yaw, size: 1.1 });
  for (const [x, z] of [[0.95, -0.62], [1.14, -0.72], [-1.0, -0.76]]) scene.put(kit.barrel(0.24), [x, Q, z]);
  scene.put(kit.crate(0.2), [0.28, Q, -0.62], { yaw: 0.3 });
  // A box of ice with fish on it.
  scene.put(new Thing().add(box(0, 0.09, 0, 0.17, 0.09, 0.11, 0.01), (_x, y) => (y > 0.165 ? white : { mat: blue, tone: 0.9 })).with(kit.fish(0.2, metal, metal), [-0.05, 0.2, 0.02], 1.4).with(kit.fish(0.2, salmon, salmon), [0.05, 0.2, -0.03], 1.8), [-0.82, Q, -0.5], { yaw: 0.15 });
  const N: Vec3 = [-2.22, Q, -0.55];
  scene.add(together(pole([N[0] - 0.32, Q, N[2]], [N[0] - 0.32, Q + 0.52, N[2]], 0.022), pole([N[0] + 0.32, Q, N[2]], [N[0] + 0.32, Q + 0.52, N[2]], 0.022), pole([N[0] - 0.36, Q + 0.5, N[2]], [N[0] + 0.36, Q + 0.5, N[2]], 0.02)), wood);
  for (let i = 0; i <= 18; i++) for (let j = 0; j < 12; j++) if ((i + j) % 2) scene.disc({ at: [N[0] - 0.3 + i * 0.034, Q + 0.48 - j * 0.034, N[2] + 0.03 + 0.03 * Math.sin(i * 0.8)], faces: [0, 0.2, 1], r: 0.019, mat: teal, moves: DISC.sway, start: 0.1 + j * 0.04 });
  for (let i = 0; i < 5; i++) scene.add(sphere(N[0] - 0.26 + i * 0.13, Q + 0.05, N[2] + 0.07, 0.036), i % 2 ? red : yellow);
  const B: Vec3 = [1.36, Q + 0.62, -0.46];
  scene.add(together(pole([B[0] - 0.13, Q, B[2]], [B[0] - 0.13, Q + 0.7, B[2]], 0.026), pole([B[0] + 0.13, Q, B[2]], [B[0] + 0.13, Q + 0.7, B[2]], 0.026), box(B[0], Q + 0.72, B[2], 0.2, 0.026, 0.05, 0.01)), white);
  const bell = scene.part({ pivot: B, axis: [1, 0, 0.2] });
  scene.add(melted(0.02, cone(B[0], B[1] - 0.09, B[2], 0.09, 0.045, 0.075), sphere(B[0], B[1] - 0.02, B[2], 0.046)), { mat: yellow, tone: 0.85 }, { part: bell });
  scene.add(sphere(B[0], B[1] - 0.18, B[2], 0.024), iron, { part: bell });
  const rod = [PX - 0.14, Q, 1.34] as Vec3;
  scene.put(person(kit, { coat: "pine", legs: "dark", hat: "straw", sits: true }), [rod[0], rod[1] - 0.02, rod[2]], { yaw: -0.55, size: 1.1, looks: 0.4 });
  scene.add(pole([rod[0] - 0.06, Q + 0.2, rod[2] + 0.1], [rod[0] - 0.52, Q + 0.62, rod[2] + 0.36], 0.013, 0.007), wood);
  const hook: Vec3 = [rod[0] - 0.52, 0, rod[2] + 0.36];
  scene.add(pole([hook[0], Q + 0.6, hook[2]], [hook[0], 0, hook[2]], 0.006), white);
  scene.put(kit.cat("ginger", {}), [PX + 0.14, Q, 1.42], { yaw: -0.5, size: 0.95, looks: 0.9 });
  scene.put(new Thing().add(cone(0, 0.075, 0, 0.055, 0.075, 0.075), { mat: metal, tone: 1.1 }), [PX + 0.02, Q, 1.12]);

  // ── what lives here: gulls, a fish for the rod, a seal ──
  const gulls = [[PX - 0.24, Q + 0.17, 1.0, -0.9], [-1.42, Q + 1.72, -0.98, 0.2], [0.8, Q + 1.5, -1.0, -0.3]].map(([x, y, z, yaw]) => {
    const part = scene.part({ pivot: [x, y, z], near: { reach: 0.34, move: [0.05, 0.2, 0.05], stays: 0.4 } });
    scene.put(kit.bird("white", "metal", "brass"), [x, y, z], { yaw, size: 1.15, part, looks: 1.1 });
    return part;
  });
  const round = scene.part({ pivot: [0.1, 1.95, 0.25], turns: -1 });
  for (const a of [0.4, 2.6, 4.5]) scene.put(kit.bird("white", "white", "brass", { flying: true }), [0.1 + Math.cos(a) * 1.75, 1.95 + 0.14 * Math.sin(a * 3), 0.25 + Math.sin(a) * 1.3], { yaw: -a + Math.PI, size: 1.15, part: round });
  const F: Vec3 = [hook[0], -0.32, hook[2]];
  const fish = scene.part({ pivot: F, axis: [0, 0, 1] });
  scene.put(kit.fish(0.36, "bloom", "roof"), F, { yaw: 1.2, part: fish });
  const Y: Vec3 = [0.12, -0.42, 1.52];
  const seal = scene.part({ pivot: Y, near: { reach: 0.6, at: [Y[0], 0.05, Y[2]], move: [0, 0.3, 0], stays: 1.2 } });
  scene.put(new Thing().add(melted(0.05, capsule([0, 0, 0], [0, 0.26, 0.02], 0.12), sphere(0, 0.36, 0.05, 0.095), ellipsoid(0, 0.33, 0.13, 0.05, 0.036, 0.045)), (_x, y, z) => (y > 0.345 && z > 0.16 ? black : { mat: metal, tone: z > 0.06 && y < 0.24 ? 1.25 : 0.82 })).add(together(sphere(-0.042, 0.39, 0.125, 0.017), sphere(0.042, 0.39, 0.125, 0.017)), black, { shadow: false }).add(together(ellipsoid(-0.13, 0.1, 0.04, 0.03, 0.11, 0.05), ellipsoid(0.13, 0.1, 0.04, 0.03, 0.11, 0.05)), { mat: metal, tone: 0.7 }), Y, { yaw: 0.35, part: seal, looks: 1.1 });

  const drops = [kit.mat("splash"), white, kit.mat("splash")];
  const up = (x: number, z: number, count: number) => scene.burst({ at: [x, 0.02, z], count, mat: drops, r: 0.032, speed: 1.35, gravity: 3.4, seconds: 1.0, spread: 0.8, wide: 0.08 });
  const [splash, plop] = [up(hook[0], hook[2], 80), up(Y[0], Y[2], 100)];
  const ring0 = scene.burst({ at: [B[0], B[1], B[2]], count: 16, mat: kit.mat("note", { surface: "light", gain: 1.2, glow: 0.5, soft: true }), r: 0.034, speed: 0.75, gravity: -0.05, seconds: 1.5, ball: true, light: [1, 1, 0, 0] });
  const bread = scene.burst({ at: [PX - 0.14, Q + 0.45, 1.3], count: 40, mat: [kit.mat("sand"), white], r: 0.03, speed: 1.6, gravity: 2.4, seconds: 1.25, spread: 0.6, way: [-0.5, 1, 0.1] });
  scene.spot("Sail the red boat out", [A[0], 0.45, A[2]], 0.6, act.go(trawler, 8, { move: [0.86, 0, 0.5], turn: 0.05 }), act.burst(puffs), act.burst(puffs, 0.8), act.burst(puffs, 1.6));
  scene.spot("Swing the crane", [K[0], Q + 0.8, K[2] + 0.2], 0.48, act.go(crane, 6, { turn: -1.5 }));
  scene.spot("Ring the harbour bell", [B[0], B[1], B[2]], 0.26, act.swing(bell, 2.4, { turn: 0.7 }), act.burst(ring0, 0.1), act.burst(ring0, 0.7), act.burst(ring0, 1.3));
  scene.spot("Reel in a fish", [hook[0], 0.2, hook[2]], 0.3, act.hop(fish, 1.5, 0.95, { turn: 5 }), act.burst(splash, 0.35), act.burst(splash, 1.15));
  scene.spot("Feed the gulls", [PX - 0.05, Q + 0.2, 0.95], 0.3, act.burst(bread), ...gulls.map((g, i) => act.hop(g, 1.6, 0.5 + 0.2 * i, { turn: 6.2832, after: 0.15 * i })), act.spin(round, 5, 1));
  scene.spot("Call the seal", [Y[0], 0.12, Y[2]], 0.34, act.go(seal, 4.5, { move: [0, 0.34, 0], turn: 1.2 }), act.burst(plop, 0.25), act.burst(plop, 2.9));
  return scene;
}
