import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { along, burstOf, cross, lathe, leaning, standing, streak } from "../extras";
import { Kit, type Colour } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, unit, type Vec3 } from "../shapes";

const TAU = Math.PI * 2;
const YAW = 0.3;
const R = 1.62;
const C: Vec3 = [0, 0.06, 0];
/** A direction from the middle of the moon, by how far it is turned to the right of the eye and how far up. */
const way = (a: number, up: number): Vec3 => [Math.sin(YAW + a) * Math.cos(up), Math.sin(up), Math.cos(YAW + a) * Math.cos(up)];
const on = (n: Vec3, up = 0): Vec3 => [C[0] + n[0] * (R + up), C[1] + n[1] * (R + up), C[2] + n[2] * (R + up)];

/** The rooms in the cheese: which way, how wide, and how far their middle lies below the skin. */
const MINE = { n: way(-0.62, 0.0), r: 0.62, in: 0.3, floor: 0.34 };
const NURSERY = { n: way(0.14, -0.5), r: 0.54, in: 0.26, floor: 0.27 };
const DOOR = { n: way(0.52, 0.06), r: 0.27, in: 0.06, floor: 9 };
/** Where the red wax is still on. */
const WAX = unit([-0.5, -0.82, -0.12]);
const ROAD = 0.5;
const EYE = way(0, 0.16);
const RIGHT: Vec3 = [Math.cos(YAW), 0, -Math.sin(YAW)];
const UP = cross(EYE, RIGHT);

/** Somebody has had a bite: three teeth, cut from front to back and wider in front, so that the cut shows. */
function bitten(x: number, y: number, z: number): number {
  const p: Vec3 = [x - C[0], y - C[1], z - C[2]];
  const [a, b, deep] = [along(p, RIGHT), along(p, UP), along(p, EYE)];
  return Math.min(...[-0.2, -0.52, -0.84].map((turn) => flat(a - 1.68 * Math.cos(turn), b - 1.68 * Math.sin(turn)) - 0.42 - 0.12 * deep));
}

export function cheeseMoon(): Scene {
  const scene = new Scene("cheese-moon", "Cheese moon", { rock: "#8288A6", grass: "#7ED957", wall: "#FFC640", roof: "#F28A2C", wood: "#A8714A", water: "#5CCBEA", light: "#FFF1B8", pine: "#3D4B9A", cloth: "#E53946", bloom: "#FF9DB4", metal: "#C4CEE4", snow: "#FFFFFF" });
  scene.about = "The moon really is made of cheese, and the mice got there first. A cat in a flying saucer isn't far behind.";
  scene.words = "space mouse mice astronaut rocket grater fondue cat ufo flying saucer rover crater telescope shooting star satellite cracker funny";
  scene.view = { yaw: YAW, pitch: 0.16, distance: 17, target: [0, 0.2, 0] };
  scene.light = "night";
  scene.key = [-0.34, 0.52, 0.8];
  scene.lampColour = "#FFE7A8";
  scene.sky = skyLike("pack-solarized-matte", { stops: ["#0B0A2C", "#241A66", "#5638A8", "#B266D2", "#FFD0A0"], loop: 40 });
  const kit = new Kit(scene, 1969);
  const [cheese, inner, wax, white, grey, brown, pink, black, glass, gold, lit, steel, wood, navy, green, brass] = [
    kit.mat("cheese", { surface: "wall", gain: 1.2, glow: 0.62, grain: 0.05 }), kit.mat("inside", { surface: "roof", gain: 1.18, glow: 0.5, grain: 0.06 }), kit.mat("cloth", { glow: 0.42 }), kit.mat("white", { glow: 0.84 }),
    kit.mat("grey fur", { surface: "metal", gain: 0.78, glow: 0.62 }), kit.mat("brown fur", { surface: "wood", gain: 1.26, glow: 0.66 }), kit.mat("bloom", { glow: 0.6 }), kit.mat("black"), kit.mat("glass", { surface: "water", gain: 1.4, glow: 0.8, soft: true }),
    kit.mat("melted", { surface: "wall", gain: 1.2, glow: 0.95 }), kit.mat("lit"), kit.mat("metal", { glow: 0.42 }), kit.mat("wood", { glow: 0.45 }), kit.mat("navy", { surface: "pine", gain: 1.1, glow: 0.45 }), kit.mat("lamp green", { surface: "grass", gain: 1.2, glow: 0.9 }), kit.mat("brass", { glow: 0.55 }),
  ];

  // ── the moon ──
  const rooms = [MINE, NURSERY, DOOR].map(({ n, r, in: deep, floor }) => ({ at: on(n, -deep), r, floor }));
  const taken = (n: Vec3, near: number) => bitten(...on(n)) < 0.12 || [MINE, NURSERY, DOOR].some((h) => along(h.n, n) > Math.cos(h.r / R + near)) || Math.abs(Math.asin(n[1]) - ROAD) < 0.13 + near || n[1] > 0.8;
  const dents: { at: Vec3; r: number }[] = [];
  for (let i = 0; i < 260 && dents.length < 58; i += 1) {
    const y = 1 - 2 * kit.rnd();
    const a = kit.rnd() * TAU;
    const n: Vec3 = [Math.sqrt(1 - y * y) * Math.sin(a), y, Math.sqrt(1 - y * y) * Math.cos(a)];
    const r = kit.between(0.05, 0.19);
    if (taken(n, r / R + 0.02) || dents.some((d) => Math.hypot(...on(n).map((v, k) => v - d.at[k])) < d.r + r + 0.05)) continue;
    dents.push({ at: on(n, r * 0.35), r });
  }
  const waxed = (n: Vec3) => along(n, WAX) - 0.34 + 0.07 * noise(n[0] * 3, n[1] * 3, n[2] * 3) + 0.03 * noise(n[0] * 9, n[1] * 9, n[2] * 9);
  scene.add(shape((x, y, z) => {
    const p: Vec3 = [x - C[0], y - C[1], z - C[2]];
    const far = Math.hypot(...p) || 1;
    const n: Vec3 = [p[0] / far, p[1] / far, p[2] / far];
    const rind = 0.07 * clamp(waxed(n) / 0.02, 0, 1);
    let hole = bitten(x, y, z);
    for (const h of rooms) hole = Math.min(hole, Math.max(Math.hypot(x - h.at[0], y - h.at[1], z - h.at[2]) - h.r, h.at[1] - h.floor - y));
    if (rind === 0) for (const h of dents) hole = Math.min(hole, Math.hypot(x - h.at[0], y - h.at[1], z - h.at[2]) - h.r);
    return Math.max(far - R - rind - 0.012 * noise(x * 2.4, y * 2.4, z * 2.4), -hole) * 0.8;
  }, C, R + 0.12), (x, y, z): Paint => {
    const p: Vec3 = [x - C[0], y - C[1], z - C[2]];
    const far = Math.hypot(...p);
    const n: Vec3 = [p[0] / far, p[1] / far, p[2] / far];
    if (bitten(x, y, z) < 0.03 && far < R + 0.05) return { mat: cheese, tone: 1.14 + 0.05 * noise(x * 9, y * 9, z * 9) };
    if (waxed(n) > 0 && far > R - 0.02) return { mat: wax, tone: 0.96 + 0.06 * noise(x * 6, y * 6, z * 6) };
    if (far < R - 0.03) return { mat: inner, tone: 0.92 + 0.08 * noise(x * 7, y * 7, z * 7) };
    const track = Math.abs(Math.asin(n[1]) - ROAD);
    if (track < 0.075) return { mat: inner, tone: track > 0.055 ? 0.8 : 1.12 };
    return { mat: cheese, tone: 0.95 + 0.07 * noise(x * 3, y * 3, z * 3) };
  });
  const place = (n: Vec3, t: Thing, o: { yaw?: number; ahead?: Vec3; size?: number; up?: number; part?: number } = {}) => scene.put(standing(t, n, o), on(n, (o.up ?? 0) - 0.012), { size: o.size, part: o.part });

  // ── the mice ──
  const mouse = (o: { fur?: number; suit?: Colour; bare?: boolean; up?: "left" | "right" | "both" | "none"; ahead?: boolean; hat?: number } = {}): Thing => {
    const [fur, suit] = [o.fur ?? grey, kit.mat(o.suit ?? white)];
    const arm = (s: number): Vec3 => (o.ahead ? [s * 0.05, 0.2, 0.16] : o.up === "both" || o.up === (s < 0 ? "left" : "right") ? [s * 0.2, 0.35, 0.05] : [s * 0.125, 0.13, 0.05]);
    const t = new Thing()
      .add(together(capsule([-0.04, 0.03, 0], [-0.038, 0.1, 0], 0.034), capsule([0.04, 0.03, 0], [0.038, 0.1, 0], 0.034), ellipsoid(-0.044, 0.022, 0.02, 0.04, 0.024, 0.058), ellipsoid(0.044, 0.022, 0.02, 0.04, 0.024, 0.058)), suit)
      .add(melted(0.03, ellipsoid(0, 0.17, 0, 0.085, 0.095, 0.075), capsule([-0.07, 0.225, 0], arm(-1), 0.028), capsule([0.07, 0.225, 0], arm(1), 0.028)), (_x, y) => (!o.bare && Math.abs(y - 0.125) < 0.014 ? wax : suit))
      .add(melted(0.03, sphere(0, 0.358, 0, 0.108), ellipsoid(0, 0.332, 0.1, 0.046, 0.041, 0.064)), fur)
      .add(together(...[-1, 1].map((s) => tipped(ellipsoid(s * 0.113, 0.479, -0.015, 0.082, 0.082, 0.026), [s * 0.113, 0.479, -0.015], [0, 1, 0], s * -0.2))), (x, y, z, _nx, _ny, nz) => (nz > 0.5 && flat(Math.abs(x) - 0.113, y - 0.479) < 0.054 && z > -0.025 ? pink : { mat: fur, tone: 0.95 }))
      .add(sphere(0, 0.342, 0.164, 0.022), pink, { shadow: false })
      .add(together(sphere(-0.047, 0.394, 0.088, 0.02), sphere(0.047, 0.394, 0.088, 0.02)), black, { shadow: false })
      .add(together(capsule([0, 0.09, -0.07], [0.08, 0.05, -0.17], 0.013), capsule([0.08, 0.05, -0.17], [0.19, 0.1, -0.19], 0.011), capsule([0.19, 0.1, -0.19], [0.21, 0.2, -0.17], 0.009)), pink);
    if (!o.bare) {
      t.add(shape((x, y, z) => flat(flat(x, z) - 0.088, y - 0.262) - 0.018, [0, 0.262, 0], 0.115), steel);
      t.add(box(0, 0.19, -0.098, 0.055, 0.07, 0.03, 0.012), steel);
      // The glass of a helmet is a thin ring round the head, thicker where it shines.
      for (let k = 0; k < 54; k += 1) {
        const a = (k / 54) * TAU;
        t.disc({ at: [Math.cos(a) * 0.236, 0.412 + Math.sin(a) * 0.212, 0.03], faces: [Math.cos(a), Math.sin(a), 1], r: a > 1.9 && a < 3.0 ? 0.017 : 0.0095, mat: glass });
      }
    }
    if (o.hat !== undefined) t.add(melted(0.02, cone(0, 0.5, -0.01, 0.09, 0.012, 0.08), sphere(0.05, 0.58, 0.01, 0.028)), o.hat);
    return t;
  };

  // ── a rocket that used to be a grater ──
  const PAD = way(-0.62, 0.92);
  const rocket = scene.part({ pivot: on(PAD), axis: EYE });
  const [LOW, HIGH] = [0.21, 0.135];
  const side = (y: number) => LOW + (HIGH - LOW) * clamp((y - 0.12) / 0.6, 0, 1);
  const grater = new Thing()
    .add(shape((x, y, z) => Math.max(Math.abs(x) - side(y), Math.abs(z) - side(y) * 0.8, 0.12 - y, y - 0.72) * 0.9, [0, 0.42, 0], 0.42), (x, y, z, nx, _ny, nz) => {
      const u = Math.abs(nx) > Math.abs(nz) ? z : x;
      const row = Math.floor(y / 0.068);
      const slot = Math.abs(fract((u + 9) / 0.082 + (row & 1) * 0.5) - 0.5) < 0.2 && Math.abs(fract(y / 0.068) - 0.5) < 0.24;
      if (y > 0.67 || y < 0.16) return { mat: wax, tone: 1 };
      if (nz > 0.5 && flat(x, y - 0.5) < 0.082) return flat(x, y - 0.5) < 0.055 ? { mat: lit, tone: 1 } : { mat: wax, tone: 1.1 };
      return slot && Math.abs(u) < side(y) - 0.035 ? { mat: black, tone: 1.6 } : { mat: steel, tone: 0.98 };
    })
    .add(shape((x, y, z) => Math.max(Math.abs(flat(x, (y - 0.72) * 0.9) - 0.095) - 0.026, 0.72 - y, Math.abs(z) - 0.032), [0, 0.77, 0], 0.16), wax)
    .add(together(...[0, 1, 2, 3].map((k) => {
      const [c, s] = [Math.cos(k * 1.5708 + 0.7854), Math.sin(k * 1.5708 + 0.7854)];
      return shape((x, y, z) => {
        const [u, v] = [x * c + z * s, -x * s + z * c];
        return Math.max(Math.abs(v) - 0.018, u - 0.33 + 0.5 * Math.max(0, y - 0.06), 0.16 - u, y - 0.34 + 0.7 * Math.max(0, u - 0.2), -y) * 0.8;
      }, [c * 0.25, 0.16, s * 0.25], 0.26);
    })), wax)
    .add(cone(0, 0.08, 0, 0.1, 0.07, 0.045), { mat: black, tone: 1.6 })
    .lamp([0, 0.5, 0.28], { reach: 0.6, power: 0.6, group: 0 });
  place(PAD, grater, { ahead: EYE, size: 1.0, part: rocket });
  // Its fire waits under the cheese and shows once the rocket is off the ground.
  const jet = new Thing();
  for (let k = 0; k < 150; k += 1) {
    const far = (k + 0.5) / 150;
    const [a, wide] = [k * 2.39996, (0.12 * (1 - far) ** 0.6 + 0.014) * Math.sqrt(fract(k * 0.618))];
    jet.disc({ at: [Math.cos(a) * wide, 0.04 - far * 0.62, Math.sin(a) * wide], faces: [0, 0.3, 1], r: 0.046 * (1 - far * 0.4), mat: far < 0.3 ? gold : far < 0.7 ? kit.mat("fire") : kit.mat("ember"), light: [1, 1, 0, 0] });
  }
  place(PAD, jet, { ahead: EYE, part: rocket });
  const blaze = scene.burst({ at: on(PAD, 0.06), count: 130, mat: [white, kit.mat("smoke"), kit.mat("fire"), white], r: 0.06, speed: 1.0, gravity: 0.1, seconds: 1.7, spread: 1.45, wide: 0.12, light: [1, 1, 0, 1], way: PAD });

  // ── a pot of fondue as wide as a crater, and a mouse with a long fork ──
  const POT = way(-1.22, 0.62);
  place(POT, new Thing()
    .add(lathe([0, 0, 0], [[-0.1, 0.42], [0.06, 0.33], [0.2, 0.24], [0.27, 0.215]]), (x, y, z) => ({ mat: noise(Math.atan2(z, x) * 1.6, 2, 1) > y * 2.6 - 0.35 ? gold : inner, tone: 1 }))
    .add(cylinder(0, 0.262, 0, 0.17, 0.014, 0.006), { mat: gold, tone: 1.1 })
    .lamp([0, 0.42, 0], { reach: 0.7, power: 0.9, group: 1, halo: 0.4 }), { ahead: EYE });
  const boil = scene.burst({ at: on(POT, 0.3), count: 90, mat: [gold, cheese, inner], r: 0.05, speed: 1.7, gravity: 1.7, seconds: 1.9, spread: 0.42, wide: 0.09, way: POT });
  const COOK = way(-1.0, 0.82);
  const cook = scene.part({ pivot: on(COOK), axis: EYE });
  const fork = new Thing()
    .add(capsule([0.02, 0.24, 0.15], [-0.36, 0.44, 0.17], 0.011), steel)
    .add(box(-0.41, 0.465, 0.17, 0.052, 0.046, 0.046, 0.01), (_x, _y, _z, nx) => (nx > -0.4 ? { mat: cheese, tone: 1.05 } : { mat: inner, tone: 1 }));
  place(COOK, mouse({ fur: brown, suit: white, ahead: true, hat: wax }).with(fork), { ahead: EYE, size: 0.96, part: cook });

  // ── the flag, and the captain who salutes it ──
  const POLE = way(0.3, 1.2);
  const pennant = new Thing().add(pole([0, -0.05, 0], [0, 0.8, 0], 0.018, 0.012), steel).add(sphere(0, 0.815, 0, 0.024), wax);
  for (let x = 0; x < 0.5; x += 0.03)
    for (let y = -0.15; y <= 0.15; y += 0.03) {
      const u = x / 0.5;
      if (Math.abs(y) > 0.16 * (1 - u) + 0.01) continue;
      const hole = [[0.1, 0.05, 0.045], [0.2, -0.045, 0.04], [0.06, -0.08, 0.03], [0.3, 0.02, 0.028]].some(([a, b, r]) => flat(x - a, y - b) < r);
      for (const face of [-1, 1]) pennant.disc({ at: [0.02 + x, 0.62 + y, 0.05 * Math.sin(u * 7) * u], faces: [-0.35 * Math.cos(u * 7), 0.15, face], r: 0.023, mat: hole ? inner : cheese, moves: DISC.sway, start: u, tone: hole ? 0.9 : 1.05 + 0.1 * Math.cos(u * 7) * face });
    }
  place(POLE, pennant, { ahead: EYE });
  const CAPTAIN = way(-0.12, 1.1);
  const captain = scene.part({ pivot: on(CAPTAIN) });
  place(CAPTAIN, mouse({ fur: brown, up: "right" }), { ahead: EYE, size: 1.1, part: captain });
  const paper = scene.burst({ at: on(POLE, 0.8), count: 70, mat: [wax, white, glass, gold], r: 0.026, speed: 0.95, gravity: 0.35, seconds: 2.6, spread: 1.4, wide: 0.08 });

  // ── a mousetrap that throws cheese ──
  const TRAP = way(0.44, 0.74);
  const AIM = unit([0.9, 0, 0.44]);
  const board = new Thing()
    .add(box(0, 0.03, 0, 0.13, 0.025, 0.24, 0.01), (x, _y, z) => ({ mat: wood, tone: fract((x + z + 9) / 0.09) < 0.12 ? 0.84 : 1 }))
    .add(together(capsule([-0.1, 0.075, 0], [0.1, 0.075, 0], 0.026), box(0, 0.06, 0.15, 0.04, 0.01, 0.03, 0.004)), steel);
  place(TRAP, board, { ahead: AIM });
  // The bar turns round the spring, across the board.
  const off = along(AIM, TRAP);
  const front = unit([AIM[0] - TRAP[0] * off, AIM[1] - TRAP[1] * off, AIM[2] - TRAP[2] * off]);
  const hinge = cross(TRAP, front);
  const SPRING = on(TRAP, 0.065);
  const snap = scene.part({ pivot: SPRING, axis: hinge });
  const bar = new Thing().add(together(capsule([-0.1, 0.075, 0], [-0.1, 0.085, -0.2], 0.014), capsule([0.1, 0.075, 0], [0.1, 0.085, -0.2], 0.014), capsule([-0.1, 0.085, -0.2], [0.1, 0.085, -0.2], 0.014)), { mat: steel, tone: 1.15 });
  place(TRAP, bar, { ahead: AIM, part: snap });
  const BALL: Vec3 = [0, 1, 2].map((k) => on(TRAP, 0.16)[k] - front[k] * 0.17) as Vec3;
  const orbit = scene.part({ pivot: C, axis: cross(TRAP, front) });
  scene.add(sphere(...BALL, 0.078), (x, y, z) => ({ mat: noise(x * 18, y * 18, z * 18) > 0.4 ? inner : wax, tone: 1.05 }), { part: orbit });

  // ── a rover with crackers for wheels ──
  const START = way(-0.72, ROAD);
  const ahead = unit(cross([0, 1, 0], START));
  const rover = scene.part({ pivot: C });
  const cracker = (x: number, z: number) => shape((X, y, Z) => {
    const [u, v] = [Z - z, y - 0.085];
    const a = Math.atan2(v, u);
    return Math.max(flat(u, v) - 0.082 - 0.006 * Math.cos(a * 12), Math.abs(X - x) - 0.024);
  }, [x, 0.085, z], 0.11);
  place(START, new Thing()
    .add(together(...[-1, 1].flatMap((s) => [-0.15, 0.02, 0.19].map((z) => cracker(s * 0.14, z)))), (_x, y, z) => ({ mat: inner, tone: flat(fract((z + 9) / 0.055) - 0.5, fract((y + 9) / 0.055) - 0.5) < 0.22 ? 0.72 : 1.15 }))
    .add(shape((x, y, z) => Math.max(Math.abs(y - 0.155) - 0.055, flat(Math.max(0, Math.abs(x) - 0.03), Math.max(0, Math.abs(z) - 0.12)) - 0.09), [0, 0.155, 0], 0.27), (_x, y, _z, _nx, ny) => (ny > 0.6 ? { mat: steel, tone: 0.8 } : Math.abs(y - 0.155) < 0.022 ? white : navy))
    .add(together(pole([0.05, 0.2, -0.16], [0.05, 0.42, -0.19], 0.009), sphere(0.05, 0.435, -0.19, 0.022)), wax)
    .add(together(sphere(-0.06, 0.16, 0.215, 0.026), sphere(0.06, 0.16, 0.215, 0.026)), lit, { shadow: false })
    .with(mouse({ fur: brown, ahead: true }), [0, 0.1, -0.02], 0, 0.8), { ahead, size: 1.1, part: rover });

  // ── a mouse that jumps, and one that watches the stars ──
  const HOP = way(1.08, 0.72);
  const jumper = scene.part({ pivot: on(HOP, 0.22), axis: EYE });
  place(HOP, mouse({ up: "both" }), { ahead: EYE, size: 1.05, part: jumper });
  const WATCH = way(1.3, 0.22);
  const watcher = scene.part({ pivot: on(WATCH) });
  const scope = new Thing()
    .add(together(pole([-0.09, 0, 0.17], [0, 0.3, 0.2], 0.012), pole([0.09, 0, 0.17], [0, 0.3, 0.2], 0.012), pole([0, 0, 0.3], [0, 0.3, 0.2], 0.012)), wood)
    .add(together(pole([0, 0.29, 0.13], [0, 0.45, 0.34], 0.03, 0.04), pole([0, 0.43, 0.315], [0, 0.475, 0.375], 0.052, 0.052)), (_x, y) => (y > 0.43 ? { mat: brass, tone: 1.1 } : { mat: wax, tone: 1 }));
  place(WATCH, mouse({ fur: brown, ahead: true }).with(scope), { ahead: unit([0.1, 1, 0.35]), size: 1.12, part: watcher });

  // ── the mine: a mouse with a drill, and what it has cut so far ──
  const hall = (h: typeof MINE) => on(h.n, -h.in);
  const floorOf = (h: typeof MINE, x: number, out: number): Vec3 => {
    const at = hall(h);
    const right: Vec3 = [Math.cos(YAW), 0, -Math.sin(YAW)];
    const p: Vec3 = [at[0] + right[0] * x + h.n[0] * out, 0, at[2] + right[2] * x + h.n[2] * out];
    return [p[0], at[1] - h.floor + 0.005, p[2]];
  };
  const DIG = floorOf(MINE, -0.14, 0.16);
  const digger = scene.part({ pivot: DIG, axis: [0, 0, 1] });
  scene.put(mouse({ ahead: true, suit: white }).with(new Thing()
    .add(together(capsule([-0.07, 0.24, 0.17], [0.07, 0.24, 0.17], 0.014), box(0, 0.17, 0.17, 0.034, 0.06, 0.034, 0.008)), wax)
    .add(pole([0, 0.12, 0.17], [0, -0.01, 0.17], 0.018, 0.008), steel)), DIG, { yaw: YAW - 0.35, size: 1.02, part: digger });
  const HEAP = floorOf(MINE, 0.22, 0.1);
  for (const [dx, dy, dz, s, k] of [[0, 0.05, 0, 0.055, 0], [0.115, 0.06, -0.03, 0.05, 1], [0.05, 0.145, -0.02, 0.05, 2], [-0.09, 0.05, 0.05, 0.04, 3]]) scene.put(new Thing().add(box(0, 0, 0, s, s, s, 0.012), (x, y, z) => ({ mat: cheese, tone: noise(x * 22, y * 22, z * 22) > 0.34 ? 0.78 : 1.06 })), [HEAP[0] + dx, HEAP[1] + dy, HEAP[2] + dz], { yaw: k * 0.7 });
  const crumbs = scene.burst({ at: [DIG[0] + 0.12, DIG[1] + 0.06, DIG[2] + 0.16], count: 70, mat: [cheese, gold], r: 0.042, speed: 1.15, gravity: 2.1, seconds: 0.95, spread: 0.9, wide: 0.05 });
  const bulb = (h: typeof MINE, x: number, power: number) => {
    const at = hall(h);
    const top: Vec3 = [at[0] + Math.cos(YAW) * x + h.n[0] * 0.05, at[1] + h.r * 0.93, at[2] - Math.sin(YAW) * x + h.n[2] * 0.05];
    scene.add(pole(top, [top[0], top[1] - 0.14, top[2]], 0.008), black);
    scene.add(sphere(top[0], top[1] - 0.17, top[2], 0.04), lit, { shadow: false });
    scene.lamp([top[0], top[1] - 0.2, top[2]], { reach: 0.85, power, halo: 0.45 });
  };
  bulb(MINE, 0.1, 1.5);

  // ── a sardine tin full of baby mice ──
  const BED = floorOf(NURSERY, 0.0, 0.2);
  const cradle = scene.part({ pivot: [BED[0], BED[1] + 0.03, BED[2]], axis: [Math.sin(YAW), 0, Math.cos(YAW)], swing: 0.06, beats: 5 });
  const tin = new Thing()
    .add(shape((x, y, z) => {
      const r = flat(Math.max(0, Math.abs(x) - 0.13), Math.max(0, Math.abs(z) - 0.05)) - 0.1;
      return Math.max(r, 0.02 - y, y - 0.13, -Math.max(r + 0.022, 0.05 - y)) * 0.9;
    }, [0, 0.07, 0], 0.3), (_x, y) => (y > 0.11 ? { mat: brass, tone: 1.1 } : { mat: navy, tone: 1.15 }))
    .add(together(...[-1, 1].map((s) => capsule([s * 0.17, 0.012, -0.13], [s * 0.17, 0.012, 0.13], 0.014))), wood)
    .add(shape((x, y, z) => Math.max(Math.abs(x) - 0.2, Math.abs(z - 0.045) - 0.08, Math.abs(y - 0.125 - 0.016 * Math.cos(x * 31)) - 0.024) * 0.8, [0, 0.125, 0.045], 0.25), (x) => ({ mat: fract((x + 9) / 0.09) < 0.5 ? pink : white, tone: 1 }));
  tin.add(together(capsule([-0.19, 0.2, -0.16], [0.19, 0.2, -0.16], 0.036), capsule([-0.19, 0.11, -0.14], [0.19, 0.17, -0.15], 0.014)), steel);
  [-0.1, 0.1].forEach((x, i) => tin
    .add(ellipsoid(x, 0.215, -0.04, 0.084, 0.076, 0.07), i ? brown : grey)
    .add(together(ellipsoid(x - 0.066, 0.29, -0.06, 0.046, 0.046, 0.018), ellipsoid(x + 0.066, 0.29, -0.06, 0.046, 0.046, 0.018)), pink)
    .add(sphere(x, 0.2, 0.034, 0.02), pink, { shadow: false })
    .add(together(capsule([x - 0.05, 0.226, 0.018], [x - 0.024, 0.222, 0.026], 0.011), capsule([x + 0.024, 0.222, 0.026], [x + 0.05, 0.226, 0.018], 0.011)), black, { shadow: false }));
  scene.put(tin, BED, { yaw: YAW, size: 1.12, part: cradle });
  bulb(NURSERY, 0.14, 1.1);
  const dream = (at: Vec3, start: number) => ["01010", "11111", "11111", "01110", "00100"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 2) * 0.034, at[1] + (2 - j) * 0.034, at[2]] as Vec3, faces: [0.1, 1, 0.1] as Vec3, r: 0.025, mat: white, start }] : [])));
  const hearts = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.4 }, [...dream([BED[0] - 0.12, BED[1] + 0.42, BED[2] + 0.2], 0), ...dream([BED[0] + 0.14, BED[1] + 0.38, BED[2] + 0.2], 1)]);

  // ── a round door, and who opens it ──
  const N = DOOR.n;
  const right: Vec3 = unit(cross([0, 1, 0], N));
  const lid = scene.part({ pivot: [0, 1, 2].map((k) => on(N, 0.02)[k] + right[k] * 0.25) as Vec3 });
  const facing = (t: Thing) => leaning(t, right, -Math.asin(N[1]));
  scene.put(facing(new Thing()
    .add(tipped(cylinder(0, 0, 0, 0.235, 0.028, 0.012), [0, 0, 0], [1, 0, 0], Math.PI / 2), (x, y) => (flat(x, y) > 0.19 ? { mat: wax, tone: 0.86 } : { mat: wax, tone: fract((x + 9) / 0.1) < 0.12 ? 0.78 : 1.08 }))
    .add(together(sphere(-0.13, 0.0, 0.045, 0.03), shape((x, y, z) => flat(flat(x, y - 0.07) - 0.042, z - 0.04) - 0.013, [0, 0.07, 0.04], 0.06)), gold)), on(N, 0.02), { yaw: Math.atan2(N[0], N[2]), part: lid });
  const frame = new Thing();
  for (let k = 0; k < 90; k += 1) {
    const a = (k / 90) * TAU;
    for (const [r, f] of [[0.262, 0], [0.285, 1]]) frame.disc({ at: [Math.cos(a) * r, Math.sin(a) * r, 0.02 - f * 0.02], faces: [Math.cos(a) * f, Math.sin(a) * f, 1], r: 0.024, mat: wood, tone: 1.05 });
  }
  scene.put(facing(frame), on(N, 0.02), { yaw: Math.atan2(N[0], N[2]) });
  const HOME = on(N, -0.2);
  const sleepy = scene.part({ pivot: HOME });
  scene.put(mouse({ fur: brown, suit: kit.mat("pyjamas", { surface: "water", gain: 1.12, glow: 0.55 }), bare: true, up: "right", hat: navy }), [HOME[0], HOME[1] - 0.2, HOME[2]], { yaw: Math.atan2(N[0], N[2]) - 0.1, size: 0.78, part: sleepy });
  scene.lamp(on(N, 0.02), { reach: 0.5, power: 0.6 });

  // ── a cat in a saucer, waiting behind the moon ──
  const HIDE: Vec3 = [C[0] - EYE[0] * 2.1, C[1] - 0.1, C[2] - EYE[2] * 2.1];
  const SHOW: Vec3 = [RIGHT[0] * 1.5 + EYE[0] * 0.5, 1.84, RIGHT[2] * 1.5 + EYE[2] * 0.5];
  const saucer = scene.part({ pivot: HIDE, axis: EYE, shown: SHOW });
  const ginger = kit.mat("tabby", { surface: "roof", gain: 1.05, glow: 0.6 });
  const craft = new Thing()
    .add(lathe([0, 0, 0], [[-0.09, 0.1], [-0.05, 0.28], [0, 0.42], [0.035, 0.42], [0.09, 0.22], [0.1, 0.16]]), (_x, y) => ({ mat: steel, tone: y > 0.035 ? 1.08 : y > -0.01 ? 0.72 : 0.92 }))
    .add(melted(0.03, sphere(0, 0.24, 0, 0.14), ellipsoid(0, 0.215, 0.11, 0.06, 0.042, 0.045)), (x, y, z) => (z > 0.08 && y < 0.245 && Math.abs(x) < 0.07 ? white : { mat: ginger, tone: y > 0.29 && Math.abs(fract((x + 9) / 0.05) - 0.5) < 0.16 ? 0.72 : 1 }))
    .add(together(...[-1, 1].map((s) => tipped(cone(s * 0.09, 0.38, 0, 0.055, 0.005, 0.062), [s * 0.09, 0.33, 0], [0, 0, 1], -s * 0.22))), (_x, _y, z, _nx, _ny, nz) => (nz > 0.3 && z > 0.01 ? pink : ginger))
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.056, 0.275, 0.125, 0.026, 0.032, 0.016))), green, { shadow: false })
    .add(together(...[-1, 1].map((s) => ellipsoid(s * 0.056, 0.275, 0.139, 0.009, 0.026, 0.01))), black, { shadow: false })
    .add(sphere(0, 0.236, 0.156, 0.015), pink, { shadow: false })
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.16, 0.12, 0.1], [s * 0.19, 0.1, 0.2], 0.035), sphere(s * 0.19, 0.1, 0.21, 0.04)))), ginger);
  for (let k = 0; k < 12; k += 1) craft.disc({ at: [Math.sin(k * 0.5236) * 0.432, 0.017, Math.cos(k * 0.5236) * 0.432], faces: [Math.sin(k * 0.5236), 0.1, Math.cos(k * 0.5236)], r: 0.027, mat: k % 2 ? green : gold });
  for (let k = 0; k < 13; k += 1) {
    const a = 0.75 + k * 0.13;
    craft.disc({ at: [Math.cos(a) * 0.235, 0.22 + Math.sin(a) * 0.235, 0.05], faces: [Math.cos(a), Math.sin(a), 1], r: 0.014, mat: glass });
  }
  // Its beam, which looks for mice.
  for (let k = 0; k < 130; k += 1) {
    const far = Math.sqrt((k + 0.5) / 130);
    const a = k * 2.39996;
    const wide = (0.09 + 0.24 * far) * Math.sqrt(fract(k * 0.618));
    craft.disc({ at: [Math.cos(a) * wide - 0.36 * far, -0.1 - 0.62 * far, Math.sin(a) * wide], faces: [0, 0.2, 1], r: 0.0155, mat: green, light: [1, 1, 0, 0] });
  }
  scene.put(craft, HIDE, { yaw: YAW - 0.25, size: 1.1, part: saucer });

  // ── a satellite from the biscuit tin ──
  const moonlet = scene.part({ pivot: C, axis: unit([0.42, 1, -0.2]), turns: -2 });
  scene.put(leaning(new Thing()
    .add(box(0, 0, 0, 0.07, 0.07, 0.07, 0.012), (x, y, z) => ({ mat: steel, tone: fract((x + y + z + 9) / 0.05) < 0.2 ? 0.8 : 1 }))
    .add(together(...[-1, 1].map((s) => box(s * 0.24, 0, 0, 0.13, 0.095, 0.014, 0.01))), (x, y) => ({ mat: inner, tone: flat(fract((x + 9) / 0.064) - 0.5, fract((y + 9) / 0.064) - 0.5) < 0.2 ? 0.72 : 1.15 }))
    .add(pole([0, 0.07, 0], [0, 0.17, 0], 0.008), steel).add(sphere(0, 0.185, 0, 0.022), wax), [0.3, 0, 1], 0.4), [C[0] - 1.72, C[1] + 1.16, C[2] + 0.75], { part: moonlet });

  // ── stars, near enough to touch ──
  for (let k = 0; k < 46; k += 1) {
    const [x, y] = [kit.between(1.9, 3.1) * (k % 2 ? 1 : -1), kit.between(-1.35, 1.9)];
    scene.disc({ at: [RIGHT[0] * x - EYE[0] * 0.6, y, RIGHT[2] * x - EYE[2] * 0.6], faces: EYE, r: kit.between(0.014, 0.032), mat: k % 4 ? glass : gold, moves: DISC.twinkle, start: kit.rnd(), light: [1, 1, 0, 0] });
  }

  // ── what a touch does ──
  const star = streak(scene, [2.3, 2.0, -1.0], [-1.9, 1.35, -1.0], [gold, lit, glass], { seconds: 2.4, count: 130, r: 0.06 });
  const up = (n: Vec3, k: number): Vec3 => [n[0] * k, n[1] * k, n[2] * k];
  scene.spot("Look for a shooting star", on(WATCH, 0.24), 0.26, act.burst(star, 0.15), act.hop(watcher, 0.5, 0.08, { after: 0.7 }), act.hop(watcher, 0.5, 0.08, { after: 1.25 }));
  scene.spot("Salute the cheese flag", on(CAPTAIN, 0.2), 0.2, act.hop(captain, 0.5, 0.1), act.spin(captain, 1.2, 1, { after: 0.6 }), act.burst(paper, 0.3));
  scene.spot("Launch the grater", on(PAD, 0.42), 0.32, act.burst(blaze), act.go(rocket, 7, { move: [RIGHT[0] * -1.35, 0.5, RIGHT[2] * -1.35], turn: 0.8 }), act.burst(blaze, 5.2));
  scene.spot("Dip the bread in the fondue", on(COOK, 0.24), 0.21, act.go(cook, 3, { turn: 0.62 }), act.burst(boil, 1.05));
  scene.spot("Let the fondue boil over", on(POT, 0.2), 0.27, act.burst(boil), act.swing(cook, 1.6, { turn: -0.3, after: 0.15 }), act.hop(cook, 0.5, 0.1, { after: 0.2 }));
  scene.spot("Shoot a cheese into orbit", on(TRAP, 0.12), 0.24, act.go(snap, 6, { turn: 2.5 }), act.spin(orbit, 6, 1));
  scene.spot("Let the mouse jump high", on(HOP, 0.22), 0.22, act.bow(jumper, 3.4, up(HOP, 0.95)), act.spin(jumper, 3.4, 1));
  scene.spot("Race the rover round the moon", on(START, 0.22), 0.3, act.spin(rover, 6, 1));
  scene.spot("Knock at the round door", on(N, 0.04), 0.24, act.go(lid, 4.4, { turn: 1.85 }), act.go(sleepy, 4.4, { move: up(N, 0.24) }), act.swing(sleepy, 1.3, { turn: 0.3, after: 1.6 }));
  scene.spot("Rock the baby mice", [BED[0], BED[1] + 0.16, BED[2] + 0.04], 0.28, act.swing(cradle, 3, { turn: 0.32 }), act.burst(hearts, 0.3));
  scene.spot("Drill for older cheese", [DIG[0] + 0.02, DIG[1] + 0.24, DIG[2] + 0.04], 0.3, ...[0, 0.32, 0.64, 0.96, 1.28].map((t) => act.hop(digger, 0.3, 0.04, { after: t, turn: 0.05 })), act.burst(crumbs, 0.1), act.burst(crumbs, 1.05));
  scene.spot("Call the cat in the saucer", on(way(0.9, 0.62), 0.05), 0.24, act.go(saucer, 7, { move: SHOW }), act.bow(saucer, 2.66, [RIGHT[0] * 0.9, 0.3, RIGHT[2] * 0.9]), act.bow(saucer, 2.66, [RIGHT[0] * 0.9, 0.3, RIGHT[2] * 0.9], 4.34), act.swing(saucer, 1.7, { turn: 0.2, after: 2.6 }), act.bow(jumper, 2.6, up(HOP, 0.3), 2.3), act.swing(jumper, 2.6, { turn: 0.4, after: 2.3 }), act.hop(captain, 0.5, 0.12, { after: 2.6 }), act.hop(watcher, 0.5, 0.12, { after: 2.5 }), act.hop(cook, 0.5, 0.1, { after: 2.8 }));
  return scene;
}
