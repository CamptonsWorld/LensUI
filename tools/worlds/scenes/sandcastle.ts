import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { crab } from "../animals";
import { burstOf, flag, roundTrip } from "../extras";
import { Kit } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";

export function sandcastle(): Scene {
  const scene = new Scene("sandcastle", "Sandcastle", { rock: "#8E7BE0", grass: "#5CCB70", wall: "#FFDD9C", roof: "#FF9838", wood: "#C48A56", water: "#25BEDC", light: "#FFE05A", pine: "#2C9E88", cloth: "#FF4A5C", bloom: "#FF9CC2", metal: "#94A6D2", snow: "#FFFFFF" });
  scene.about = "The sandcastle everyone meant to build, with a moat, a crab for a king and a tide that comes for it.";
  scene.words = "beach summer holiday vacation ocean seaside seagull shells letter";
  scene.view = { yaw: 0.5, pitch: 0.34, distance: 18.4, target: [0, 0.76, 0] };
  scene.light = "day";
  scene.key = [-0.5, 0.62, 0.6];
  scene.headroom = 0.12;
  scene.sky = skyLike("look-pixel-quest", { loop: 60, stops: ["#2E86D8", "#58B4EE", "#9AD8F6", "#FFD3DC", "#FFFFFF"] });
  const kit = new Kit(scene, 1907);
  const [sand, white, red, sun, blue, orange, pink, violet, wood, black] = [kit.mat("beach", { surface: "wall", gain: 1.24, glow: 0.5 }), kit.mat("soft white", { surface: "snow", glow: 0.45 }), kit.mat("cloth"), kit.mat("sun", { surface: "light", gain: 0.96, glow: 0.2 }), kit.mat("sea blue", { surface: "water", gain: 0.95, glow: 0.15 }), kit.mat("roof"), kit.mat("bloom"), kit.mat("rock"), kit.mat("wood"), kit.mat("black")];
  const [foam, water] = [kit.mat("foam"), kit.mat("water")];

  // ── the beach: it slopes to the sea, with a moat and a channel dug into it ──
  const [W, D] = [2.5, 1.95];
  const K: Vec3 = [-0.35, 0.14, -0.35];
  const GY = 0.35;
  const [LOW, HIGH] = [-0.035, 0.024];
  const out = (x: number, z: number) => 0.55 * x + 0.835 * z + 0.05 * noise(x * 1.6, 3, z * 1.6);
  const CA: Vec3 = [Math.sin(1.15), 0, Math.cos(1.15)];
  const wet = (x: number, z: number) => {
    const [a, b] = [x - K[0], z - K[2]];
    const along = a * CA[0] + b * CA[2];
    return Math.min(Math.abs(flat(a, b) - 1.32) - 0.18, Math.max(Math.abs(a * CA[2] - b * CA[0]) - 0.14 - 0.03 * noise(along * 3, 1, 1), 1.2 - along, along - 2.7)) + 0.02 * noise(x * 4, 2, z * 4);
  };
  const ground = (x: number, z: number) => {
    const o = out(x, z);
    const slope = o < 0.7 ? 0.07 : o < 1.5 ? 0.07 - 0.14 * (o - 0.7) : Math.max(-0.26, -0.042 - 0.5 * (o - 1.5));
    const dig = clamp(-wet(x, z) / 0.09, 0, 1);
    return mix(slope + 0.012 * noise(x * 3, 4, z * 3), Math.min(slope, -0.11), dig * dig * (3 - 2 * dig));
  };
  const grain = (x: number, y: number, z: number) => 0.95 + 0.09 * noise(x * 6, y * 6, z * 6) + 0.07 * noise(x * 21, y * 21, z * 21);
  kit.slab({
    w: W, d: D, deep: 0.62, hill: ground,
    paint: (x, z) => {
      const o = out(x, z);
      const damp = Math.max(clamp((o - 1.18) / 0.2, 0, 1), clamp((0.09 - wet(x, z)) / 0.08, 0, 1));
      return { mat: sand, tone: grain(x, 1, z) * (1.02 - 0.24 * damp) };
    },
    side: (x, y, z, below) => ({ mat: below < 0.05 ? sand : fract((y + 0.02 * noise(x * 2, 1, z * 2)) / 0.2) < 0.3 ? wood : sand, tone: 0.84 + 0.1 * noise(x * 6, y * 6, z * 6) }),
  });
  kit.pool((x, z) => Math.max(wet(x, z) + 0.02, out(x, z) - 1.56), -0.03, [0.5, 0.1], 3.1);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x) - W + 0.01, Math.abs(z) - D + 0.01, y - LOW, LOW - 0.24 - y, (1.5 - out(x, z)) * 0.9), [1.2, -0.12, 1.1], 2.2), (x, y, z, _nx, ny) => {
    if (ny < -0.2) return null;
    if (ny < 0.5) return { mat: water, tone: 1.1 - 0.9 * (LOW - y) };
    const near = out(x, z) - 1.5 + 0.03 * noise(x * 6, 2, z * 6);
    if (near < 0.05 || (near > 0.15 && near < 0.19)) return { mat: foam, tone: 1 };
    return { mat: water, tone: 0.92 + 0.3 * clamp(0.5 - near, 0, 0.5) + 0.12 * noise(x * 2, 1, z * 4) };
  }, { moves: DISC.glint, shadow: false });

  // ── the tide: a sheet of sea that waits under the sand, and climbs to the moat ──
  const tide = scene.part({ pivot: [1.4, 0, 1.2] });
  const DOWN = -0.12;
  for (let x = -W + 0.03; x < W - 0.01; x += 0.034) for (let z = -D + 0.03; z < D - 0.01; z += 0.034) {
    const o = out(x, z);
    if (o < 0.8) continue;
    const near = HIGH - ground(x, z);
    if (near < -0.012) continue;
    const line = near < 0.006 || (near > 0.026 && near < 0.034);
    scene.disc({ at: [x + kit.between(-0.008, 0.008), DOWN, z + kit.between(-0.008, 0.008)], faces: [0, 1, 0], r: 0.025, mat: line ? foam : water, tone: line ? 1 : 1.0 + 0.16 * noise(x * 2, 1, z * 4), light: [1, 1, 0, 0], part: tide });
  }

  // ── the castle: a round wall with towers, and a keep with a ramp round it ──
  const packed = kit.mat("packed sand", { surface: "wall", gain: 1.12, glow: 0.46, grain: 0.08 });
  const castle = (x: number, y: number, z: number) => ({ mat: packed, tone: grain(x, y, z) * (0.88 + 0.16 * clamp(y / 0.5, 0, 1)) });
  const at = (a: number, q: number, y = 0): Vec3 => [K[0] + Math.sin(a) * q, K[1] + y, K[2] + Math.cos(a) * q];
  const wrapped = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  scene.add(cone(K[0], 0.03, K[2], 1.12, 1.0, 0.11), castle);
  scene.add(shape((x, y, z) => {
    const [a, b, h] = [x - K[0], z - K[2], y - K[1]];
    const q = flat(a, b);
    const turn = wrapped(Math.atan2(a, b) - GY);
    const band = Math.abs(q - 0.86) - 0.08 - 0.05 * clamp(0.2 - h, 0, 0.2);
    const step = (Math.PI * 2) / 26;
    const tooth = Math.max(band, Math.abs((fract(turn / step) - 0.5) * step * q) - 0.05, h - 0.52, 0.3 - h);
    const [u, w] = [a * Math.cos(GY) - b * Math.sin(GY), a * Math.sin(GY) + b * Math.cos(GY)];
    const gate = Math.max(flat(u, Math.max(0, h - 0.2)) - 0.16, -w);
    return Math.max(Math.min(Math.max(band, h - 0.43, -0.1 - h), tooth), -gate) * 0.85;
  }, [K[0], K[1] + 0.2, K[2]], 1.15), castle);
  const lit = kit.mat("lit");
  const tower = (a: number, r: number, h: number, roof: boolean): void => {
    const [x0, y0, z0] = at(GY + a, 0.88);
    const top = y0 + h;
    const inside = (x: number, z: number) => flat(x - x0, z - z0);
    scene.add(shape((x, y, z) => {
      const q = inside(x, z);
      const wall = Math.max(q - r * (1.12 - 0.2 * ((y - y0) / h)), y - top, y0 - 0.1 - y);
      const rim = Math.max(q - r * 1.08, Math.abs(y - top + 0.03) - 0.045);
      const tooth = roof ? 9 : Math.max(Math.abs(q - r * 0.92) - 0.045, Math.abs((fract((Math.atan2(x - x0, z - z0) / 6.283) * 7) - 0.5) * 0.9 * q) - 0.045, y - top - 0.1, top - 0.02 - y);
      return Math.min(wall, rim, tooth) * 0.85;
    }, [x0, y0 + h / 2, z0], h / 2 + r + 0.15), (x, y, z) => {
      const facing = wrapped(Math.atan2(x - x0, z - z0) - 0.5);
      const v = y - top + 0.26;
      if (Math.abs(facing) * r < 0.036 && v > -0.08 && v < 0.05) return { mat: lit, tone: 0.8 };
      return castle(x, y, z);
    });
    if (roof) scene.add(cone(x0, top + 0.17, z0, r * 1.02, 0.02, 0.17), (x, y, z) => ({ mat: packed, tone: grain(x, y, z) * (fract((y - top) / 0.085) < 0.3 ? 0.8 : 1.04) }));
  };
  for (const s of [-1, 1]) tower(s * 0.32, 0.17, 0.64, false);
  tower(1.3, 0.2, 0.8, true);
  tower(-1.3, 0.2, 0.8, true);
  tower(2.5, 0.2, 0.95, false);
  tower(-2.5, 0.2, 0.95, false);

  const [CORE, LEDGE, RISE, TALL, LIFT] = [0.33, 0.48, 0.42, 1.56, 0.1];
  const ramp = (a: number) => K[1] + LIFT + (RISE * a) / (Math.PI * 2);
  scene.add(shape((x, y, z) => {
    const [a, b] = [x - K[0], z - K[2]];
    const q = flat(a, b);
    const first = ramp(Math.atan2(a, b));
    const k = Math.floor((y - first) / RISE);
    const ledge = (n: number) => { const e = y - first - n * RISE; return Math.max(q - LEDGE - 0.75 * Math.min(0, e), e, -e - 0.2); };
    const top = K[1] + TALL;
    const crown = Math.min(Math.max(q - 0.43, Math.abs(y - top) - 0.05), Math.max(Math.abs(q - 0.39) - 0.045, Math.abs((fract((Math.atan2(a, b) / 6.283) * 11) - 0.5) * 0.571 * q) - 0.055, y - top - 0.13, top - y));
    return Math.min(Math.max(q - CORE, y - top, K[1] - 0.1 - y), Math.max(Math.min(ledge(k), ledge(k + 1)), y - top + 0.12), crown) * 0.8;
  }, [K[0], K[1] + 0.85, K[2]], 1.05), (x, y, z) => {
    const [a, b] = [x - K[0], z - K[2]];
    if (flat(a, b) < CORE + 0.02) {
      const turn = Math.atan2(a, b);
      const v = (((y - ramp(turn)) % RISE) + RISE) % RISE;
      for (const w of [-0.55, 0.35, 1.25]) if (Math.abs(turn - w) * CORE < 0.052 && v < 0.2 - Math.abs(turn - w) * 0.5 && y < K[1] + TALL - 0.16 && y > K[1] + 0.5) return { mat: lit, tone: 0.85 };
    }
    return castle(x, y, z);
  });
  const TOP = K[1] + TALL;
  scene.add(cylinder(K[0], TOP + 0.16, K[2], 0.19, 0.18), (x, y, z) => (Math.abs(wrapped(Math.atan2(x - K[0], z - K[2]) - 0.5)) < 0.26 && Math.abs(y - TOP - 0.2) < 0.07 ? { mat: lit, tone: 0.9 } : castle(x, y, z)));
  scene.add(cone(K[0], TOP + 0.52, K[2], 0.235, 0.015, 0.2), (x, y, z) => ({ mat: packed, tone: grain(x, y, z) * (fract((y - TOP) / 0.09) < 0.3 ? 0.8 : 1.04) }));
  scene.put(flag(kit, 0.42, ["cloth"], { w: 0.36, tall: 0.2 }), [K[0], TOP + 0.68, K[2]], { yaw: 0.45 });
  for (const [a, m] of [[-0.32, "water"], [0.32, "water"], [2.5, "pine"], [-2.5, "bloom"]] as const) { const p = at(GY + a, 0.88, a * a > 1 ? 0.93 : 0.62); scene.put(flag(kit, 0.34, [m], { w: 0.26, tall: 0.16 }), p, { yaw: 0.4 }); }

  // Shells and weed pressed into the walls.
  const shell = (r: number, mat: number) => new Thing().add(shape((x, y, z) => { const q = flat(x, y + r * 0.5); return Math.max(q - r * 1.35, -y - r * 0.5, Math.abs(x) - r * (0.35 + 0.75 * clamp(y / r + 0.5, 0, 1)), Math.abs(z) - r * 0.3) * 0.8; }, [0, r * 0.2, 0], r * 1.7), (x, y) => ({ mat, tone: 0.82 + 0.34 * Math.abs(Math.sin(Math.atan2(x, y + r * 0.5) * 6)) }));
  scene.put(shell(0.1, pink), at(GY, 0.98, 0.36), { yaw: GY });
  for (const [a, m, r] of [[-0.62, violet, 0.07], [-0.86, white, 0.06], [0.62, white, 0.06], [0.86, violet, 0.07], [1.06, pink, 0.06], [-1.06, pink, 0.055]] as const) scene.put(shell(r, m), at(GY + a, 0.97, 0.2), { yaw: GY + a });

  // ── the bridge of ice lolly sticks ──
  const G: Vec3 = [Math.sin(GY), 0, Math.cos(GY)];
  const HINGE = at(GY, 0.99, 0.02);
  const bridge = scene.part({ pivot: HINGE, axis: [Math.cos(GY), 0, -Math.sin(GY)] });
  const stickWood = kit.mat("stick", { surface: "wood", gain: 1.35, glow: 0.15 });
  const sticks = new Thing();
  [red, blue, sun, orange, violet].forEach((tip, i) => { const x = (i - 2) * 0.066; sticks.add(tipped(box(x, 0, 0.31, 0.029, 0.016, 0.32 + (i % 2) * 0.012, 0.014), [0, 0, 0], [1, 0, 0], 0.13), (_x, _y, z) => ({ mat: z > 0.44 ? tip : stickWood, tone: 1 })); });
  sticks.add(tipped(box(0, 0.022, 0.12, 0.18, 0.012, 0.024, 0.008), [0, 0, 0], [1, 0, 0], 0.13), { mat: stickWood, tone: 0.8 });
  scene.put(sticks, HINGE, { yaw: GY, part: bridge });

  // ── the king, and the crab that slides ──
  const KING = at(GY, 0.8, 0.01);
  const king = scene.part({ pivot: KING, near: { reach: 0.4, at: [KING[0] + G[0] * 0.14, KING[1] + 0.12, KING[2] + G[2] * 0.14], move: [G[0] * 0.24, -0.02, G[2] * 0.24], stays: 1 } });
  const crowned = crab(kit, kit.mat("king red", { surface: "cloth", glow: 0.45 })).add(shape((x, y, z) => { const q = flat(x, z); return Math.max(Math.abs(q - 0.045) - 0.014, 0.115 - y, y - 0.16 - 0.03 * Math.cos(Math.atan2(x, z) * 5)) * 0.8; }, [0, 0.15, 0], 0.09), { mat: sun, tone: 1.15 });
  scene.put(crowned, KING, { yaw: GY, size: 1.5, part: king });
  const SA = 0.62;
  const SLIDE: Vec3 = [K[0], ramp(SA) + 3 * RISE, K[2]];
  const slider = scene.part({ pivot: SLIDE });
  scene.put(crab(kit, kit.mat("violet crab", { surface: "rock", glow: 0.35 })), [K[0] + Math.sin(SA) * 0.425, SLIDE[1], K[2] + Math.cos(SA) * 0.425], { yaw: SA, size: 0.95, part: slider });

  // ── a paper boat in the channel ──
  const paper = kit.mat("paper", { surface: "snow", glow: 0.55 });
  const BOAT: Vec3 = [K[0] + CA[0] * 1.42, -0.045, K[2] + CA[2] * 1.42];
  const boat = scene.part({ pivot: BOAT, near: { reach: 0.4, move: [CA[0] * 0.2, 0, CA[2] * 0.2] } });
  const folded = shape((x, y, z) => {
    const t = z / 0.23;
    const hull = Math.max(Math.abs(x) - 0.1 * (1 - t * t) - 0.012 + 0.3 * (0.1 - y) * 0.6, y - 0.095 - 0.075 * t * t, -y, Math.abs(z) - 0.23);
    const sail = Math.max(Math.abs(x) - 0.022, Math.abs(z) * 0.86 + (y - 0.27) * 0.5, 0.05 - y);
    return Math.min(hull, sail) * 0.7;
  }, [0, 0.13, 0], 0.32);
  scene.put(new Thing().add(folded, (_x, y, z) => ({ mat: y > 0.065 && y < 0.09 + 0.06 * (z / 0.23) ** 2 ? red : paper, tone: 1 })), BOAT, { yaw: 1.15, size: 1.05, part: boat });

  // ── the bucket, and the tower it leaves ──
  const [BX, BZ] = [-1.86, 0.78];
  const BK: Vec3 = [BX, ground(BX, BZ) + 0.24, BZ];
  const bucket = scene.part({ pivot: BK, axis: [0.8, 0, 0.6] });
  const star = (u: number, v: number, r: number) => flat(u, v) - r * (0.66 + 0.34 * Math.cos(Math.atan2(u, v) * 5));
  scene.add(without(cone(BK[0], BK[1], BK[2], 0.17, 0.235, 0.24), cone(BK[0], BK[1] + 0.08, BK[2], 0.16, 0.215, 0.2)), (x, y, z) => {
    const v = y - BK[1];
    if (v > 0.17) return { mat: sun, tone: 1.05 };
    const u = wrapped(Math.atan2(x - BK[0], z - BK[2]) - 0.5) * 0.2;
    return star(u, v + 0.02, 0.1) < 0 ? { mat: sun, tone: 1.1 } : { mat: red, tone: 1 };
  }, { part: bucket });
  scene.add(tipped(ring(BK[0], BK[1] + 0.2, BK[2], 0.235, 0.014), [BK[0], BK[1] + 0.2, BK[2]], [0.878, 0, -0.479], -0.55), { mat: white, tone: 1 }, { part: bucket });
  const [NX, NZ] = [-1.2, 1.32];
  const NEW: Vec3 = [NX, ground(NX, NZ), NZ];
  const SUNK = 0.62;
  const built = scene.part({ pivot: NEW, shown: [0, SUNK, 0] });
  scene.add(together(cone(NEW[0], NEW[1] + 0.22 - SUNK, NEW[2], 0.225, 0.165, 0.225), ...[0, 1, 2, 3, 4, 5].map((i) => box(NEW[0] + Math.sin(i * 1.047) * 0.125, NEW[1] + 0.47 - SUNK, NEW[2] + Math.cos(i * 1.047) * 0.125, 0.036, 0.04, 0.036, 0.006))), (x, y, z) => ({ mat: kit.mat("fresh sand", { surface: "wall", gain: 1.02, glow: 0.46, grain: 0.08 }), tone: grain(x, y, z) }), { part: built, shadow: false });

  // ── the spade, and what lies under it ──
  const SP: Vec3 = [1.42, 0.05, -1.3];
  const spade = scene.part({ pivot: SP, axis: [0.3, 0, 1] });
  scene.add(tipped(together(box(SP[0], SP[1] + 0.05, SP[2], 0.135, 0.17, 0.022, 0.02), pole([SP[0], SP[1] + 0.18, SP[2]], [SP[0], SP[1] + 0.72, SP[2]], 0.026), box(SP[0], SP[1] + 0.76, SP[2], 0.1, 0.028, 0.028, 0.014)), SP, [0.2, 0, 1], -0.2), (_x, y) => ({ mat: y > SP[1] + 0.2 && y < SP[1] + 0.7 ? sun : blue, tone: 1.05 }), { part: spade });
  const CH: Vec3 = [1.12, ground(1.12, -0.98), -0.98];
  const chest = scene.part({ pivot: CH, shown: [0, 0.6, 0] });
  const under = CH[1] - 0.6;
  const trunk = kit.mat("trunk", { surface: "wood", gain: 0.95, glow: 0.4 });
  const gold = kit.mat("gold", { surface: "light", gain: 1, glow: 0.7 });
  const box1 = new Thing()
    .add(box(0, 0.11, 0, 0.2, 0.11, 0.13, 0.012), (x, y) => ({ mat: Math.abs(Math.abs(x) - 0.13) < 0.02 || y > 0.195 ? gold : trunk, tone: fract(y / 0.07) < 0.16 ? 0.7 : 1 }))
    .add(tipped(box(0, 0.31, -0.13, 0.2, 0.11, 0.03, 0.02), [0, 0.22, -0.13], [1, 0, 0], -0.3), (x) => ({ mat: Math.abs(Math.abs(x) - 0.13) < 0.02 ? gold : trunk, tone: 0.9 }))
    .add(together(ellipsoid(0, 0.22, 0, 0.17, 0.055, 0.1), sphere(-0.07, 0.27, 0.02, 0.04), sphere(0.06, 0.27, -0.01, 0.045)), (x, y, z) => ({ mat: gold, tone: 0.9 + 0.3 * noise(x * 26, y * 26, z * 26) }))
    .add(sphere(0.01, 0.29, 0.05, 0.034), { mat: pink, tone: 1.3 });
  scene.put(box1, [CH[0], under, CH[2]], { yaw: 0.5, size: 1.12, part: chest });

  // ── a gull on a post, and an ice cream stuck in the sand ──
  const PO: Vec3 = [2.18, ground(2.18, -0.92), -0.92];
  scene.add(cylinder(PO[0], PO[1] + 0.12, PO[2], 0.065, 0.2, 0.01), (_x, y) => ({ mat: wood, tone: y > PO[1] + 0.3 ? 1.1 : 0.85 }));
  const PERCH: Vec3 = [PO[0], PO[1] + 0.33, PO[2]];
  const gull = scene.part({ pivot: PERCH });
  const grey = kit.mat("gull grey", { surface: "snow", gain: 0.84, glow: 0.45 });
  const bird = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.1, 0, 0.052, 0.054, 0.1), capsule([0, 0.13, 0.05], [0, 0.18, 0.085], 0.034), sphere(0, 0.19, 0.092, 0.042), ellipsoid(0, 0.115, -0.12, 0.036, 0.014, 0.06)), white)
    .add(tipped(cone(0, 0.18, 0.15, 0.016, 0.004, 0.032), [0, 0.18, 0.15], [1, 0, 0], Math.PI / 2 + 0.15), orange)
    .add(together(sphere(-0.034, 0.2, 0.112, 0.011), sphere(0.034, 0.2, 0.112, 0.011)), black)
    .add(together(...[-1, 1].map((s) => pole([s * 0.022, 0.06, 0], [s * 0.022, 0, 0.01], 0.01))), orange);
  for (const s of [-1, 1]) bird.add(tipped(tipped(ellipsoid(s * 0.05, 0.25, -0.01, 0.017, 0.15, 0.062), [s * 0.045, 0.13, 0], [1, 0, 0], -0.95), [s * 0.045, 0.13, 0], [0, 0, 1], -0.42 * s), (_x, _y, z) => ({ mat: z < -0.17 ? black : grey, tone: 1.05 }));
  scene.put(bird, PERCH, { yaw: -0.82, size: 1.75, part: gull, looks: 1.1 });
  const [IX, IZ] = [-0.5, 1.6];
  const ICE: Vec3 = [IX, ground(IX, IZ), IZ];
  scene.add(tipped(cone(ICE[0], ICE[1] + 0.16, ICE[2], 0.02, 0.115, 0.2), ICE, [0, 0, 1], 0.1), (x, y, z) => ({ mat: kit.mat("wafer", { surface: "wood", gain: 1.2, glow: 0.2 }), tone: (Math.floor((x + z + y) / 0.045) + Math.floor((x + z - y) / 0.045)) % 2 ? 0.86 : 1.08 }));
  scene.add(sphere(ICE[0] - 0.036, ICE[1] + 0.41, ICE[2], 0.125), (x, y, z) => ({ mat: pink, tone: 1 + 0.12 * noise(x * 16, y * 16, z * 16) }));
  const SCOOP: Vec3 = [ICE[0] - 0.05, ICE[1] + 0.55, ICE[2]];
  const scoop = scene.part({ pivot: SCOOP });
  scene.add(sphere(...SCOOP, 0.108), (x, y, z) => ({ mat: noise(x * 24, y * 24, z * 24) > 0.42 ? wood : kit.mat("vanilla", { surface: "wall", gain: 1.06, glow: 0.3 }), tone: 1 }), { part: scoop });
  scene.add(sphere(SCOOP[0], SCOOP[1] + 0.125, SCOOP[2], 0.036), { mat: red, tone: 1.1 }, { part: scoop });

  // ── a letter in a bottle, a beach ball, a starfish ──
  const BO: Vec3 = [2.16, -0.02, 0.12];
  const NECK: Vec3 = [BO[0] + 0.17, BO[1] + 0.52, BO[2] - 0.04];
  const along = (t: number): Vec3 => [mix(BO[0], NECK[0], t), mix(BO[1], NECK[1], t), mix(BO[2], NECK[2], t)];
  const glass = kit.mat("bottle", { surface: "pine", gain: 1.25, glow: 0.35 });
  scene.add(melted(0.05, capsule(along(0.05), along(0.5), 0.125), pole(along(0.5), along(0.98), 0.055, 0.045)), (x, y, z) => { const t = (y - BO[1]) / 0.52; const u = (x - along(t)[0]) * 0.878 - (z - along(t)[2]) * 0.479; return Math.abs(u) < 0.06 && t > 0.08 && t < 0.56 ? { mat: paper, tone: 0.92 } : { mat: glass, tone: u < -0.075 && t < 0.6 ? 1.5 : 1 }; });
  const cork = scene.part({ pivot: NECK, axis: [0, 0, 1] });
  scene.add(pole(along(0.96), along(1.12), 0.045, 0.05), { mat: stickWood, tone: 0.95 }, { part: cork });
  const letter = scene.part({ pivot: BO });
  for (let u = -0.17; u <= 0.171; u += 0.026) for (let v = -0.13; v <= 0.131; v += 0.026) {
    const c = along(-0.62);
    const [a, b] = [Math.abs(u - 0.0) / 0.075, (v + 0.0) / 0.075 + 0.1];
    const inHeart = (b < 0.3 ? a + Math.abs(b - 0.3) * 0.95 - 1 : flat(a - 0.48, b - 0.3) - 0.54) < 0;
    for (const s of [-1, 1]) scene.disc({ at: [c[0] + u * 0.878, c[1] + v, c[2] - u * 0.479], faces: [0.45 * s, 0.2, 0.86 * s], r: 0.02, mat: inHeart ? red : paper, tone: 1.05, light: [1, 1, 0, 0], part: letter });
  }
  const BA: Vec3 = [-2.04, 0.41, -0.98];
  const ball = scene.part({ pivot: BA, axis: [0.3, 0.9, 0.3], near: { reach: 0.6, turn: 1.3, stays: 0.5 } });
  const tilt: Vec3 = [0.35, 0.88, 0.32];
  scene.add(sphere(...BA, 0.34), (x, y, z) => {
    const n: Vec3 = [(x - BA[0]) / 0.34, (y - BA[1]) / 0.34, (z - BA[2]) / 0.34];
    const up = n[0] * tilt[0] + n[1] * tilt[1] + n[2] * tilt[2];
    if (Math.abs(up) > 0.95) return { mat: white, tone: 1 };
    const s = Math.floor((Math.atan2(n[0] - up * tilt[0], n[2] - up * tilt[2]) / 6.283 + 1) * 6) % 6;
    return { mat: [red, white, sun, white, blue, white][s], tone: 1 };
  }, { part: ball });
  const SF: Vec3 = [-1.62, ground(-1.62, 1.62) + 0.03, 1.62];
  const starfish = scene.part({ pivot: SF, swing: 0.3, beats: 30, near: { reach: 0.36, wakes: true } });
  scene.add(melted(0.03, ...[0, 1, 2, 3, 4].map((i) => capsule(SF, [SF[0] + Math.sin(i * 1.2566 + 0.2) * 0.2, SF[1] - 0.012, SF[2] + Math.cos(i * 1.2566 + 0.2) * 0.2], 0.042)), sphere(SF[0], SF[1] + 0.012, SF[2], 0.07)), (x, _y, z) => ({ mat: orange, tone: fract(flat(x - SF[0], z - SF[2]) / 0.055) < 0.35 ? 1.35 : 1 }), { part: starfish });
  scene.add(together(sphere(SF[0] - 0.02, SF[1] + 0.085, SF[2] + 0.05, 0.018), sphere(SF[0] + 0.055, SF[1] + 0.085, SF[2] + 0.02, 0.018)), black, { part: starfish });

  // ── a kite on its string ──
  const ST: Vec3 = [1.05, 0.06, -1.72];
  const KC: Vec3 = [2.05, 2.2, -1.35];
  const LONG = Math.hypot(KC[0] - ST[0], KC[1] - ST[1], KC[2] - ST[2]);
  // The wind turns the way somebody points.
  const kite = scene.part({ pivot: ST, axis: [0.15, 0.98, 0.12], swing: 0.3, beats: 1, watch: { front: [KC[0] - ST[0], KC[1] - ST[1], KC[2] - ST[2]], most: 0.45 } });
  scene.add(pole([ST[0] - 0.02, -0.1, ST[2]], [ST[0], ST[1] + 0.14, ST[2]], 0.026), wood);
  const flies = { part: kite };
  for (let t = 0.05; t < LONG; t += 0.05) { const s = t / LONG; const sag = -0.16 * Math.sin(s * Math.PI); scene.disc({ at: [mix(ST[0], KC[0], s), mix(ST[1], KC[1], s) + sag, mix(ST[2], KC[2], s)], faces: [0.4, 0.3, 0.86], r: 0.014, mat: white, tone: 1, ...flies }); }
  const side: Vec3 = [0.85, 0.2, -0.46];
  const upward: Vec3 = [-0.28, 0.95, 0.1];
  for (let u = -0.34; u <= 0.34; u += 0.026) for (let v = -0.5; v <= 0.36; v += 0.026) {
    const edge = Math.abs(u) / 0.33 + Math.abs(v) / (v > 0 ? 0.34 : 0.48);
    if (edge > 1) continue;
    const mat = edge > 0.88 ? white : Math.abs(u) < 0.016 || Math.abs(v) < 0.016 ? white : u > 0 === v > 0 ? red : sun;
    for (const s of [-1, 1]) scene.disc({ at: [KC[0] + side[0] * u + upward[0] * v, KC[1] + side[1] * u + upward[1] * v, KC[2] + side[2] * u + upward[2] * v], faces: [0.45 * s, 0.15, 0.88 * s], r: 0.021, mat, tone: 1.1, ...flies });
  }
  for (let i = 0; i < 46; i += 1) {
    const s = i / 45;
    const p: Vec3 = [KC[0] - upward[0] * 0.46 + 0.16 * Math.sin(s * 8) - 0.05 * s, KC[1] - 0.46 - s * 0.72, KC[2] - upward[2] * 0.46 - 0.06 * Math.sin(s * 8)];
    scene.disc({ at: p, faces: [0.45, 0.2, 0.87], r: 0.014, mat: white, tone: 1, ...flies });
    if (i % 11 === 10) for (const d of [-0.055, -0.03, 0.03, 0.055]) scene.disc({ at: [p[0] + d * 0.88, p[1] + Math.abs(d) * 0.3, p[2] - d * 0.48], faces: [0.45, 0.2, 0.87], r: 0.028, mat: i % 22 === 10 ? blue : red, tone: 1.1, ...flies });
  }

  // ── small things ──
  for (let i = 0; i < 46; i += 1) {
    const [x, z] = [kit.between(-W + 0.1, W - 0.1), kit.between(-D + 0.1, D - 0.1)];
    if (out(x, z) > 1.4 || wet(x, z) < 0.05 || flat(x - K[0], z - K[2]) < 1.5) continue;
    scene.add(ellipsoid(x, ground(x, z) + 0.008, z, kit.between(0.02, 0.045), 0.018, kit.between(0.02, 0.035)), { mat: [white, pink, violet, orange][i % 4], tone: 1 });
  }
  for (const [y, z, x] of [[TOP - 0.45, 0.5, 0.35], [K[1] + 0.35, 0.95, GY], [TOP + 0.2, 0.42, 0.5]] as const) scene.lamp(at(x, z, y - K[1]), { reach: 0.9, power: 0.75, halo: 0.4 });

  // ── what flies when something is touched ──
  const dug = scene.burst({ at: [CH[0], CH[1] + 0.05, CH[2]], count: 130, mat: [sand, packed], r: 0.032, speed: 1.6, gravity: 3.6, seconds: 1.4, spread: 0.8, wide: 0.2, way: [0, 1, 0.2] });
  const splash = scene.burst({ at: [0.7, 0.0, 1.35], count: 130, mat: [foam, kit.mat("splash")], r: 0.028, speed: 0.95, gravity: 2.4, seconds: 1.4, spread: 0.9, wide: 0.75, way: [0, 1, 0] });
  const patted = scene.burst({ at: [NEW[0], NEW[1] + 0.04, NEW[2]], count: 60, mat: [sand, packed], r: 0.026, speed: 0.8, gravity: 2.6, seconds: 0.9, spread: 1.4, wide: 0.24, way: [0, 0.7, 0] });
  const drips = burstOf(scene, { speed: 0.9, gravity: 2.4, seconds: 1.1 }, Array.from({ length: 14 }, (_v, i) => ({ at: [SCOOP[0], SCOOP[1], SCOOP[2]] as Vec3, faces: [Math.sin(i * 2.4) * 0.6, 0.8, Math.cos(i * 2.4) * 0.6] as Vec3, r: 0.024, mat: i % 2 ? pink : white, start: (i % 5) / 6 })));

  // ── touches ──
  scene.spot("Pop the cork off the bottle", [BO[0] + 0.09, BO[1] + 0.3, BO[2]], 0.26, act.go(cork, 3.4, { move: [0.34, -0.36, 0.3], turn: -2.4 }), act.bow(cork, 1.3, [0, 0.7, 0]), act.go(letter, 6, { move: [0.1, 1.16, 0.2], after: 0.2 }));
  scene.spot("Let the gull steal a scoop", [SCOOP[0], SCOOP[1] - 0.1, SCOOP[2]], 0.26,
    ...roundTrip(gull, 5, [SCOOP[0] - PERCH[0], SCOOP[1] + 0.1 - PERCH[1], SCOOP[2] - PERCH[2]]), act.bow(gull, 1.9, [0, 0.55, 0]), act.bow(gull, 1.9, [0, 0.75, 0], 3.1),
    act.burst(drips, 2.4), act.go(scoop, 5, { move: [PERCH[0] - SCOOP[0], PERCH[1] - 0.12 - SCOOP[1], PERCH[2] - SCOOP[2]], after: 3.1 }), act.bow(scoop, 1.9, [0, 0.75, 0], 3.1), act.bow(scoop, 1.9, [0, -1.7, 0], 6.2));
  scene.spot("Make the starfish dance", SF, 0.26, act.hop(starfish, 0.5, 0.18), act.spin(starfish, 1.6, 1), act.hop(starfish, 0.5, 0.18, { after: 0.55 }), act.hop(starfish, 0.5, 0.12, { after: 1.1 }));
  scene.spot("Make a tower with the bucket", BK, 0.3, act.go(bucket, 5, { move: [NEW[0] - BK[0], NEW[1] + 0.24 - BK[1], NEW[2] - BK[2]], turn: Math.PI }), act.bow(bucket, 1.9, [0, 0.55, 0]), act.bow(bucket, 1.9, [0, 0.55, 0], 3.1), act.burst(patted, 1.85), act.go(built, 5, { move: [0, SUNK, 0], after: 1.3 }), act.go(built, 5, { move: [0, SUNK, 0], after: 4.4 }));
  scene.spot("Slide the crab down the tower", [K[0] + Math.sin(SA) * 0.44, SLIDE[1] + 0.06, K[2] + Math.cos(SA) * 0.44], 0.24, act.go(slider, 10, { turn: -4 * Math.PI, move: [0, -2 * RISE, 0] }));
  scene.spot("Call the crab king out", [KING[0] + G[0] * 0.14, KING[1] + 0.12, KING[2] + G[2] * 0.14], 0.22, act.go(king, 5, { move: [G[0] * 0.86, -0.08, G[2] * 0.86] }), ...[0, 0.45, 0.9, 1.35].map((t) => act.hop(king, 0.42, 0.05, { after: t })), act.swing(king, 1.3, { turn: 0.3, after: 1.9 }));
  scene.spot("Raise or lower the drawbridge", [HINGE[0] + G[0] * 0.42, HINGE[1] - 0.03, HINGE[2] + G[2] * 0.42], 0.24, act.flip(bridge, 1.2, { turn: -1.42 }));
  scene.spot("Sail the paper boat to sea", [BOAT[0], BOAT[1] + 0.12, BOAT[2]], 0.28, ...roundTrip(boat, 7, [CA[0] * 1.3, 0, CA[2] * 1.3]));
  scene.spot("Dig up the treasure", [SP[0] - 0.02, SP[1] + 0.35, SP[2]], 0.4, act.swing(spade, 1.6, { turn: 0.4 }), act.burst(dug, 0.3), act.go(chest, 6, { move: [0, 0.6, 0], after: 0.5 }), act.hop(spade, 0.5, 0.14, { after: 0.2 }));
  scene.spot("Bounce the beach ball", BA, 0.36, act.hop(ball, 0.8, 0.8), act.spin(ball, 2.2, 1), act.hop(ball, 0.6, 0.42, { after: 0.8 }), act.hop(ball, 0.45, 0.18, { after: 1.4 }));
  scene.spot("Loop the kite", KC, 0.46, act.spin(kite, 2.6, 1), act.spin(kite, 2.6, 1, { after: 2.2 }));
  scene.spot("Bring the tide in or out", [1.75, 0, 1.45], 0.62, act.flip(tide, 3.2, { move: [0, HIGH - DOWN, 0] }), act.burst(splash, 1.5));
  return scene;
}
