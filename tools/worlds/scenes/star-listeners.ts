import { beast, burstOf, lathe, leaning, person, pictures, streak } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, cone, cylinder, ellipsoid, flat, fract, melted, mix, noise, pole, ring, shape, sphere, tipped, together, without, type Vec3 } from "../shapes";
import { picture } from "../street";

/** What the big screen has heard so far, 17 by 11. */
const HEARD = [
  ["                 ", "   xxx     xxx   ", "  xxxxx   xxxxx  ", "  xxxxxx xxxxxx  ", "  xxxxxxxxxxxxx  ", "   xxxxxxxxxxx   ", "    xxxxxxxxx    ", "     xxxxxxx     ", "      xxxxx      ", "       xxx       ", "        x        "],
  ["   x         x   ", "   xx       xx   ", "   xxx     xxx   ", "   xxxxxxxxxxx   ", "   xxxxxxxxxxx   ", "   xx  xxx  xx   ", "   xx  xxx  xx   ", "x xxxxxxxxxxxxx x", "   xxxxx xxxxx   ", "x xxxx x x xxxx x", "     xxxxxxx     "],
  ["     xxxxxxx     ", "   xxxxxxxxxxx   ", "  xxxxxxxxxxxxx  ", "  xx   xxx   xx  ", "  xx    x    xx  ", "  xxx   x   xxx  ", "   xxxxxxxxxxx   ", "     xxxxxxx     ", "      x x x      ", "       xxx       ", "        x        "],
  ["     x   x       ", "      x   x      ", "     x   x       ", "                 ", "  xxxxxxxxxxx    ", "  xxxxxxxxxxxxxx ", "  xxxxxxxxxxx  x ", "  xxxxxxxxxxx  x ", "  xxxxxxxxxxxxx  ", "   xxxxxxxxx     ", " xxxxxxxxxxxxx   "],
  ["        x        ", "       xxx       ", "       xxx       ", "xxxxxxxxxxxxxxxxx", "  xxxxxxxxxxxxx  ", "    xxxxxxxxx    ", "    xxxxxxxxx    ", "   xxxxx xxxxx   ", "   xxxx   xxxx   ", "  xxx       xxx  ", "  x           x  "],
];

export function starListeners(): Scene {
  const scene = new Scene("star-listeners", "Listening to the stars", { rock: "#7C6A78", grass: "#6FE3A0", wall: "#EFE6DA", roof: "#C24B43", wood: "#B07A55", water: "#58B7E0", light: "#FFD07A", pine: "#2C3654", cloth: "#E8604C", bloom: "#F29AB0", metal: "#8F9BB8", snow: "#F6F8FF" });
  scene.about = "Ten radio dishes on a high plain, and all of them turn to your pointer. The big screen shows what they hear.";
  scene.words = "radio telescope dish dishes antenna space stars science astronomy signal alien ufo desert night mountain llama observatory";
  scene.view = { yaw: -0.12, pitch: 0.24, distance: 17, target: [0, 1.05, 0] };
  scene.light = "night";
  scene.key = [0.5, 0.66, 0.56];
  scene.lampColour = "#FFC98F";
  scene.sky = skyLike("lens-cloud", { stops: ["#070A1E", "#141F4C", "#353A86", "#8A5FB0", "#F0B6C8"], loop: 40 });
  const kit = new Kit(scene, 1420);
  const [white, black, iron, brass, red] = [kit.mat("white", { gain: 0.98, glow: 0.16 }), kit.mat("black"), kit.mat("iron", { gain: 0.8 }), kit.mat("brass"), kit.mat("cloth", { gain: 1, glow: 0.12 })];
  const panel = kit.mat("panel", { surface: "snow", gain: 0.92, glow: 0.22, grain: 0.02 });
  const steel = kit.mat("steel", { surface: "metal", gain: 1.02, grain: 0.04 });
  const [dust, cliff] = [kit.mat("dust", { surface: "wood", gain: 0.82, grain: 0.09 }), kit.mat("cliff", { surface: "rock", gain: 0.8, grain: 0.12 })];
  const signal = kit.mat("signal", { surface: "grass", gain: 1.1, glow: 0.74, grain: 0, soft: true });
  const beacon = kit.mat("beacon", { surface: "cloth", gain: 1.1, glow: 0.62, grain: 0, soft: true });
  const room = kit.mat("room", { surface: "light", gain: 0.62, glow: 0.42, group: 1, grain: 0.02 });
  const wool = kit.mat("wool", { surface: "wall", gain: 0.98, glow: 0.26, grain: 0.07 });

  // ── a high plain that breaks off in front ──
  const [W, D] = [2.95, 1.3];
  const rim = (x: number, z: number) => flat(x / W, z / D) - 1 - 0.05 * noise(x * 1.6, 2, z * 1.6);
  const lie = (x: number, z: number) => 0.06 * noise(x * 0.9, 3, z) + 0.02 * noise(x * 3, 1, z * 3) + 0.3 * Math.max(0, -z - 0.7) - 0.16 * Math.max(0, rim(x, z) + 0.16);
  scene.add(shape((x, y, z) => Math.max(rim(x * (1 + 0.35 * Math.max(0, -y)), z * (1 + 0.5 * Math.max(0, -y))) * D * 0.7, y - lie(x, z), -0.62 + 0.14 * noise(x * 1.6, 5, z * 2) - 0.1 * Math.abs(x) - y) * 0.72 + 0.035 * noise(x * 3.4, y * 3.4, z * 3.4) * Math.min(1, Math.max(0, (lie(x, z) - y) * 6)), [0, -0.2, 0], 3.3), (x, y, z, _nx, ny, nz) => (nz < -0.5 && ny < 0.4 ? null : ny > 0.55 ? { mat: dust, tone: 0.86 + 0.12 * noise(x * 1.8, 1, z * 4) } : { mat: cliff, tone: 0.8 + 0.34 * (fract(y * 5.5 + 0.4 * noise(x * 2, y, z * 2)) < 0.5 ? 0.6 : 0.1) + 0.1 * noise(x * 6, y * 6, z * 6) }));
  for (let i = 0; i < 26; i++) { const [x, z] = [mix(-2.7, 2.7, shadeOf(i, 1)), mix(-1, 1.05, shadeOf(i, 2))]; if (rim(x, z) > -0.12) continue; const r = 0.025 + 0.05 * shadeOf(i, 3); scene.add(ellipsoid(x, lie(x, z) + r * 0.3, z, r * 1.3, r * 0.8, r), { mat: cliff, tone: 1 }); }

  // ── the dishes ──
  /** A bowl that opens towards +z, `r` wide on each side of the middle, with what holds it behind. */
  function bowl(r: number, fine: boolean): Thing {
    const k = 0.36 / r;
    const t = new Thing();
    t.add(shape((x, y, z) => { const p = flat(x, y); return Math.max((Math.abs(z - k * p * p) - 0.016) / Math.hypot(1, 2 * k * Math.min(p, r)), p - r) * 0.9; }, [0, 0, 0.18 * r], r * 1.12), (x, y, _z, _nx, _ny, nz) => {
      const [p, a] = [flat(x, y), Math.atan2(y, x)];
      const spokes = fine ? 24 : 12;
      if (nz < 0) return { mat: steel, tone: fract((a / Math.PI) * 6 + 0.5) < 0.24 || fract(p / (r / 3)) < 0.2 ? 0.6 : 0.95 };
      if (p > r * 0.95) return { mat: fine && Math.floor((a / Math.PI) * 9 + 20) % 2 ? red : white, tone: 1 };
      const seam = fine && (Math.abs(fract((a / (2 * Math.PI)) * spokes + 0.5) - 0.5) * ((2 * Math.PI) / spokes) * p < 0.009 || Math.abs(p - r * 0.4) < 0.009 || Math.abs(p - r * 0.7) < 0.009);
      return { mat: panel, tone: seam ? 0.7 : 1.02 - 0.1 * (p / r) };
    });
    const focus: Vec3 = [0, 0, r * 0.68];
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + Math.PI / 2; t.add(pole([Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, 0.26 * r], focus, fine ? 0.016 : 0.012), { mat: steel, tone: 1.15 }, { shadow: false }); }
    t.add(together(ellipsoid(...focus, r * 0.11, r * 0.11, r * 0.05), tipped(cone(0, 0, 0.09 * r, r * 0.12, r * 0.05, r * 0.1), [0, 0, 0.09 * r], [1, 0, 0], Math.PI / 2)), { mat: iron, tone: 1.2 });
    t.add(together(tipped(cylinder(0, 0, -0.12 * r, 0.2 * r, 0.14 * r), [0, 0, -0.12 * r], [1, 0, 0], Math.PI / 2), box(0, -0.16 * r, -0.3 * r, 0.16 * r, 0.12 * r, 0.1 * r, 0.02)), { mat: iron, tone: 1 });
    return t;
  }
  interface Dish { at: Vec3; r: number; tilt: number; yaw?: number; stand?: number }
  const dishes: Dish[] = [
    { at: [0.12, 1.68, -0.35], r: 0.92, tilt: 0.5, yaw: 0.1 },
    { at: [-1.72, 1.16, -0.25], r: 0.5, tilt: 0.7, yaw: -0.35 },
    { at: [1.82, 1.14, -0.3], r: 0.5, tilt: 0.8, yaw: 0.4 },
    { at: [-2.42, 0.9, -0.62], r: 0.27, tilt: 0.75, yaw: -0.2 },
    { at: [-1.0, 1.02, -0.92], r: 0.27, tilt: 0.75, yaw: -0.2 },
    { at: [1.2, 1.0, -0.94], r: 0.27, tilt: 0.75, yaw: 0.3 },
    { at: [2.5, 0.86, -0.42], r: 0.25, tilt: 0.75, yaw: 0.3 },
    { at: [-2.28, 0.4, 0.46], r: 0.19, tilt: 0.6, yaw: -0.3 },
    { at: [1.06, 0.42, 0.34], r: 0.19, tilt: 0.6, yaw: 0.1 },
    { at: [2.2, 0.38, 0.5], r: 0.19, tilt: 0.6, yaw: 0.35 },
  ];
  const [near, far] = [bowl(0.92, true), new Map<number, Thing>()];
  const roll = scene.part({ pivot: [1.82, 0.5, -0.3] });
  const turning = dishes.map(({ at, r, tilt, yaw = 0 }, i) => {
    const front: Vec3 = [Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)];
    const moves = { pivot: at, axis: [Math.cos(yaw), 0, -Math.sin(yaw)] as Vec3, swing: 0.03, beats: 2, start: (i * 1.3) % 6, watch: { front, most: 1.1 } };
    const part = scene.part(moves);
    if (i && !far.has(r)) far.set(r, bowl(r, r > 0.4));
    scene.put(leaning(i ? far.get(r)! : near, [1, 0, 0], -tilt), at, { yaw, part });
    // Its lamp is red until it hears somebody.
    const lamp = (mat: number, out: number) => leaning(new Thing().add(sphere(0, 0, r * 0.68 + 0.05, Math.max(0.032, r * 0.06) + out), { mat, tone: 1 }, { shadow: false }), [1, 0, 0], -tilt);
    scene.put(lamp(beacon, 0), at, { yaw, part });
    const hears = scene.part({ ...moves, near: { reach: r * 1.6 + 0.2, at, when: "near", stays: 0.8 } });
    const halo = lamp(signal, 0.008);
    const glow = new Thing();
    for (let k = 0; k < Math.round(r * 260); k++) { const a = (k / Math.round(r * 260)) * Math.PI * 2; glow.disc({ at: [Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, 0.38 * r], faces: [0, 0, 1], r: 0.017, mat: signal, light: [1, 1, 0, 0] }); }
    scene.put(new Thing().with(halo).with(leaning(glow, [1, 0, 0], -tilt)), at, { yaw, part: hears });
    // What it stands on.
    const foot = lie(at[0], at[2]);
    const stand = new Thing();
    const high = at[1] - foot;
    if (r > 0.4) {
      const w = r * 0.42;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) stand.add(pole([a * w * 1.25, 0.06, b * w], [a * w * 0.5, high - r * 0.24, b * w * 0.36], 0.026), { mat: white, tone: 0.92 });
      for (const [a, b] of [[-1, 1], [1, -1]]) for (const s of [-1, 1]) stand.add(pole([a * w * 1.15, high * 0.16, s * w * 0.94], [b * w * 0.72, high * 0.52, s * w * 0.6], 0.016), { mat: steel, tone: 1 });
      stand.add(together(box(0, 0.05, 0, w * 1.5, 0.035, w * 1.2, 0.015), cylinder(0, high - r * 0.28, 0, w * 0.8, 0.04, 0.01), box(-w * 0.62, high - r * 0.1, 0, 0.03, r * 0.2, 0.06, 0.01), box(w * 0.62, high - r * 0.1, 0, 0.03, r * 0.2, 0.06, 0.01)), { mat: iron, tone: 1.05 });
      for (const s of [-1, 1]) stand.add(together(...[-1, 1].map((q) => tipped(cylinder(s * w * 1.2, 0.03, q * w * 0.9, 0.045, 0.03), [s * w * 1.2, 0.03, q * w * 0.9], [1, 0, 0], Math.PI / 2))), { mat: black, tone: 1.4 });
    } else stand.add(lathe([0, 0, 0], [[0, r * 0.7], [0.03, r * 0.66], [0.05, r * 0.26], [high * 0.8, r * 0.18], [high, r * 0.24]]), { mat: white, tone: 0.92 });
    scene.put(stand, [at[0], foot, at[2]], { yaw, ...(i === 2 && { part: roll }) });
    return part;
  });
  // The rails under the two in the second row.
  for (const z of [-0.52, -0.08]) scene.add(shape((x, y, zz) => Math.max(Math.abs(x) - 2.5, Math.abs(y - lie(x, z) - 0.014) - 0.016, Math.abs(zz - z) - 0.02), [0, 0.02, z], 2.6), { mat: steel, tone: 1.1 });
  for (let x = -2.45; x < 2.5; x += 0.17) scene.add(box(x, lie(x, -0.3) + 0.002, -0.3, 0.03, 0.012, 0.3, 0.005), { mat: kit.mat("wood"), tone: 0.6 });

  // ── the hut where they listen ──
  const H: Vec3 = [-1.2, lie(-1.2, 0.62), 0.62];
  const hut = new Thing();
  hut.add(without(box(0, 0.24, 0, 0.42, 0.24, 0.24, 0.02), box(-0.08, 0.27, 0.2, 0.26, 0.12, 0.3)), (x, y, z, _nx, ny, nz) => (nz < -0.5 && z < -0.2 ? null : z < 0.22 && Math.abs(x + 0.08) < 0.27 && Math.abs(y - 0.27) < 0.13 ? { mat: room, tone: 1 } : { mat: y < 0.07 ? red : white, tone: ny > 0.5 ? 0.8 : fract(x / 0.105) < 0.12 ? 0.82 : 1 }));
  hut.add(box(0, 0.5, 0, 0.46, 0.025, 0.28, 0.01), { mat: red, tone: 1 });
  hut.add(box(0.3, 0.17, 0.243, 0.065, 0.16, 0.008), { mat: iron, tone: 1.2 });
  scene.put(hut, H, { yaw: 0.12 });
  scene.lamp([H[0] - 0.05, H[1] + 0.36, H[2] + 0.12], { reach: 1.1, power: 0.45, group: 1, halo: 0.18 });
  const listens = scene.part({ pivot: [H[0] - 0.1, H[1] + 0.12, H[2] + 0.02], axis: [0, 0, 1], swing: 0.06, beats: 7 });
  const listener = person(kit, { coat: "cloth", legs: "dark", hat: "none", sits: true });
  listener.add(ring(0, 0.27, 0, 0.066, 0.016), { mat: black, tone: 1.4 });
  listener.add(together(sphere(-0.064, 0.232, 0.01, 0.026), sphere(0.064, 0.232, 0.01, 0.026)), signal);
  scene.put(listener, [H[0] - 0.1, H[1] + 0.12, H[2] + 0.02], { size: 1, part: listens });
  scene.add(box(H[0] - 0.1, H[1] + 0.165, H[2] + 0.17, 0.2, 0.012, 0.05), { mat: kit.mat("wood"), tone: 1 });
  const radar = scene.part({ pivot: [H[0] + 0.2, H[1] + 0.62, H[2]], turns: 4 });
  scene.add(pole([H[0] + 0.2, H[1] + 0.5, H[2]], [H[0] + 0.2, H[1] + 0.66, H[2]], 0.017), steel);
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - H[0] - 0.2) - 0.17, Math.abs(y - H[1] - 0.7) - 0.05, Math.abs(z - H[2] - 0.9 * (x - H[0] - 0.2) ** 2) - 0.014) * 0.9, [H[0] + 0.2, H[1] + 0.7, H[2]], 0.24), { mat: red, tone: 1.1 }, { part: radar });

  // ── the big screen ──
  const S: Vec3 = [0.2, lie(0.2, 0.86) + 0.5, 0.86];
  for (const s of [-1, 1]) scene.add(pole([S[0] + s * 0.38, S[1] - 0.52, S[2] - 0.05], [S[0] + s * 0.38, S[1], S[2] - 0.05], 0.024), steel);
  scene.add(box(...S, 0.56, 0.37, 0.035, 0.015), (x, y, z, _nx, _ny, nz) => ({ mat: nz > 0.5 && Math.abs(x - S[0]) < 0.525 && Math.abs(y - S[1]) < 0.335 && z > S[2] ? black : iron, tone: 1 }));
  const shown = HEARD.map((rows) => {
    const part = scene.part({ pivot: S });
    picture(scene, rows, [S[0], S[1], S[2] + 0.045], { x: signal }, { size: 0.0575, n: 4, part });
    return part;
  });

  // ── who lives up here ──
  const llamas = ([[1.5, 0.86, -0.5, red], [1.86, 0.98, 0.45, brass]] as [number, number, number, number][]).map(([x, z, yaw, scarf], i) => {
    const part = scene.part({ pivot: [x, lie(x, z), z], axis: [0, 0, 1], swing: 0.03, beats: 4, start: i * 2 });
    const body = beast(kit, { coat: wool, long: 0.21, wide: 0.12, deep: 0.115, legs: 0.17, thick: 0.03, neck: [0.07, 0.26], head: 0.075, ears: "up", tail: "short", wool: true });
    body.add(ring(0, 0.5, 0.2, 0.062, 0.026), scarf);
    scene.put(body, [x, lie(x, z) - 0.01, z], { yaw, size: 1.05, part });
    return part;
  });
  const K: Vec3 = [-0.62, lie(-0.62, 0.98), 0.98];
  const stargazer = scene.part({ pivot: K, axis: [0, 0, 1], swing: 0.03, beats: 5 });
  scene.put(person(kit, { coat: "brass", legs: "dark", hat: "cap", hatMat: "cloth" }), K, { yaw: 0.9, size: 0.95, part: stargazer });
  const tube = scene.part({ pivot: [K[0] + 0.24, K[1] + 0.34, K[2]], axis: [0, 0, 1] });
  scene.add(capsule([K[0] + 0.12, K[1] + 0.29, K[2]], [K[0] + 0.4, K[1] + 0.5, K[2]], 0.034), (x) => ({ mat: x > K[0] + 0.33 ? brass : white, tone: 1.05 }), { part: tube });
  for (const a of [-1, 0, 1]) scene.add(pole([K[0] + 0.24, K[1] + 0.33, K[2]], [K[0] + 0.24 + a * 0.1, K[1], K[2] + (a ? -0.04 : 0.1)], 0.013), kit.mat("wood"));
  // Somebody green who hides behind the screen until you come close.
  const G: Vec3 = [0.46, lie(0.46, 0.7), 0.7];
  const hides = scene.part({ pivot: G, axis: [0, 0, 1], swing: 0.08, beats: 10, shown: [0, 0.62, 0], near: { reach: 0.9, at: [G[0], S[1] + 0.35, S[2]], move: [0, 0.62, 0], stays: 1.2 } });
  const visitor = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.13, 0, 0.055, 0.1, 0.05), ellipsoid(0, 0.28, 0, 0.1, 0.085, 0.08)), { mat: signal, tone: 0.78 })
    .add(together(pole([-0.04, 0.35, 0], [-0.07, 0.44, 0], 0.012), pole([0.04, 0.35, 0], [0.07, 0.44, 0], 0.012), sphere(-0.07, 0.45, 0, 0.022), sphere(0.07, 0.45, 0, 0.022)), { mat: signal, tone: 1 });
  for (const s of [-1, 1]) for (const [a, b] of [[0, 0], [0.012, 0.006], [-0.012, -0.006]]) visitor.disc({ at: [s * (0.042 + a), 0.285 + b * s, 0.079], faces: [0, 0, 1], r: 0.019, mat: black, light: [1, 0.9, 0, 0] });
  scene.put(visitor, G, { size: 1.5, part: hides });

  // ── what goes up, and what comes back ──
  const wave = ["   xxxxxxxxx   ", " xxx       xxx ", "xx           xx"];
  const up = burstOf(scene, { speed: 1.5, gravity: 0, seconds: 2.6, whole: true }, pictures(wave, { x: signal }, [0, 1, 2, 3].map((k) => ({ at: [0.14, 2.24, 0.1] as Vec3, way: [0.02, 1, 0.02] as Vec3, start: k * 0.3 })), 0.034));
  const falls = streak(scene, [2.7, 3.1, -1.2], [-0.4, 2.2, -1.2], [white, brass], { seconds: 1.5, count: 70, r: 0.02 });
  const U: Vec3 = [0.1, 2.72, 0.35];
  const saucer = scene.part({ pivot: U, axis: [0, 0, 1], away: true });
  scene.add(melted(0.02, ellipsoid(U[0], U[1], U[2], 0.36, 0.07, 0.3), ellipsoid(U[0], U[1] + 0.03, U[2], 0.2, 0.09, 0.17)), (x, y) => ({ mat: steel, tone: Math.abs(y - U[1]) < 0.018 && fract((x - U[0]) / 0.09) < 0.5 ? 1.5 : 1.05 }), { part: saucer });
  scene.add(ellipsoid(U[0], U[1] + 0.1, U[2], 0.13, 0.11, 0.12), (_x, y) => ({ mat: y > U[1] + 0.09 ? signal : steel, tone: 1.1 }), { part: saucer });
  for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI; scene.add(sphere(U[0] + Math.cos(a) * 0.32, U[1] - 0.02, U[2] + Math.sin(a) * 0.27, 0.024), { mat: k % 2 ? beacon : brass, tone: 1.3 }, { part: saucer, shadow: false }); }

  // ── what a touch does ──
  scene.spot("Send a message to the stars", [0.12, 1.75, -0.2], 0.8, act.burst(up), act.pass(saucer, 5.4, [-3.2, 0.12, 0], 2.6), act.swing(saucer, 5, { turn: 0.2, after: 2.6 }), act.show(shown, 5));
  scene.spot("Show the next picture", S, 0.42, act.show(shown));
  scene.spot("Point the dishes at the sky", [-1.72, 1.2, -0.1], 0.46, ...turning.flatMap((p, i) => [p, p + 1].map((q) => act.go(q, 3.4, { turn: -0.55, after: 0.09 * ((i * 7) % 10) }))));
  scene.spot("Roll a dish along the rails", [1.82, 1.0, -0.2], 0.46, ...[roll, turning[2]].map((p) => act.go(p, 4.2, { move: [-0.62, 0, 0] })), act.go(turning[2] + 1, 4.2, { move: [-0.62, 0, 0] }));
  scene.spot("Switch the hut's light", [H[0], H[1] + 0.26, H[2] + 0.2], 0.34, act.lamps(1));
  scene.spot("Let the listener jump up", [H[0] - 0.1, H[1] + 0.34, H[2] + 0.1], 0.14, act.hop(listens, 0.6, 0.1));
  scene.spot("Spin the radar on the roof", [H[0] + 0.2, H[1] + 0.7, H[2]], 0.17, act.spin(radar, 2, 3));
  scene.spot("Look for a falling star", [K[0] + 0.16, K[1] + 0.3, K[2]], 0.28, act.go(tube, 2.2, { turn: 0.3 }), act.burst(falls, 0.5), act.hop(stargazer, 0.4, 0.07, { after: 1 }));
  scene.spot("Let the llamas hop", [[1.5, 0.34, 0.86], [1.86, 0.36, 0.98]], 0.3, ...llamas.flatMap((p, i) => [act.hop(p, 0.45, 0.14, { after: 0.12 * i }), act.hop(p, 0.45, 0.1, { after: 0.6 + 0.12 * i })]));
  scene.spot("Wave to the green visitor", [G[0], S[1] + 0.5, S[2]], 0.24, act.swing(hides, 1.6, { turn: 0.4 }));
  return scene;
}
