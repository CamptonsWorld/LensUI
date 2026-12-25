import { DISC } from "../../../src/studio/backdrop/engine/world-file";
import { burstOf, comes, lathe } from "../extras";
import { Kit, shadeOf } from "../kit";
import { act, Scene, Thing, type Paint } from "../sculpt";
import { skyLike } from "../skies";
import { box, capsule, clamp, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, uneven, type Vec3 } from "../shapes";

/** The bed: half its length and width, the underside of its slats, and the top of its mattress. */
const [LONG, WIDE, SLATS, TOP] = [1.5, 0.82, 1.2, 1.55];

export function underTheBed(): Scene {
  const scene = new Scene("under-the-bed", "Under the bed", { rock: "#8E88A8", grass: "#4FC6A2", wall: "#F2D9A8", roof: "#EE8A3A", wood: "#A8683C", water: "#4FB8E0", light: "#FFE3A0", pine: "#3C4C9A", cloth: "#DB4468", bloom: "#F6A0C0", metal: "#B4C0D6", snow: "#FFF9EE" });
  scene.about = "The monster under this bed knits and takes in lost socks. Its dust bunnies hop over to your pointer.";
  scene.words = "bedroom child asleep dream teddy bear cat quilt socks knitting wool robot dust bunny torch cosy night scary cute friendly";
  scene.view = { yaw: 0.3, pitch: 0.14, distance: 17, target: [0, 1.1, 0] };
  scene.headroom = 0.12;
  scene.light = "night";
  scene.key = [-0.3, 0.72, 0.62];
  scene.lampColour = "#FFD79A";
  scene.sky = skyLike("pack-midnight", { loop: 40 });
  const kit = new Kit(scene, 1313);
  const [wood, white, black, red, navy, mint, pink, gold, orange, grey, steel, lit, lit2, cream, sky] = [
    kit.mat("wood", { gain: 1.1, glow: 0.38 }), kit.mat("white", { glow: 0.6 }), kit.mat("black"), kit.mat("cloth", { glow: 0.42 }), kit.mat("navy", { surface: "pine", gain: 1.08, glow: 0.42 }),
    kit.mat("fur", { surface: "grass", gain: 0.94, glow: 0.5, grain: 0.1 }), kit.mat("bloom", { glow: 0.55 }), kit.mat("mustard", { surface: "light", gain: 0.8, glow: 0.42 }), kit.mat("roof", { glow: 0.45 }), kit.mat("dust", { surface: "metal", gain: 1.3, glow: 0.7 }),
    kit.mat("metal", { glow: 0.45 }), kit.mat("lit"), kit.mat("lit2"), kit.mat("cream", { surface: "wall", gain: 1.05, glow: 0.5 }), kit.mat("blue", { surface: "water", gain: 1, glow: 0.45 }),
  ];
  const skin = kit.mat("skin", { surface: "wall", gain: 1.02, glow: 0.72 });
  const hair = kit.mat("hair", { surface: "wood", gain: 0.62, glow: 0.4 });

  // ── the floor, and the rug by the bed ──
  scene.add(shape((x, y, z) => Math.max((flat(x / 2.2, z / 1.58) - 1) * 1.3, Math.abs(y + 0.09) - 0.09) * 0.9, [0, -0.09, 0], 2.3), (x, _y, z, _nx, ny): Paint => {
    if (ny < 0.5) return { mat: wood, tone: 0.66 };
    const rug = flat((x - 0.1) / 1.5, (z - 0.8) / 0.5);
    if (rug < 1) return { mat: rug > 0.9 ? red : rug > 0.8 ? cream : navy, tone: rug > 0.8 ? 1 : 0.9 };
    const row = Math.floor((z + 9) / 0.19);
    const seam = fract((z + 9) / 0.19) < 0.09 || fract((x + 9) / 1.2 + row * 0.37) < 0.016;
    return { mat: wood, tone: seam ? 0.62 : 0.84 + 0.16 * shadeOf(row, Math.floor((x + 9) / 1.2 + row * 0.37)) + 0.05 * noise(x * 3, row, z * 9) };
  });

  // ── the bed ──
  const post = (x: number, z: number, h: number) => scene.add(together(cylinder(x, h / 2, z, 0.062, h / 2, 0.012), sphere(x, h + 0.05, z, 0.085)), (_a, y) => ({ mat: wood, tone: y > h - 0.04 ? 1.12 : fract(y / 0.36) < 0.14 ? 0.78 : 1 }));
  for (const z of [-1, 1]) {
    post(-LONG - 0.06, z * WIDE, 2.2);
    post(LONG + 0.06, z * WIDE, 1.86);
  }
  // The headboard has a moon and stars cut out of it.
  scene.add(shape((x, y, z) => {
    const arch = y - 2.12 - 0.34 * Math.cos((z / WIDE) * 1.5);
    const moon = Math.max(flat(z, y - 2.06) - 0.17, 0.15 - flat(z - 0.075, y - 2.1));
    return Math.max(Math.abs(x + LONG + 0.06) - 0.035, arch * 0.8, 1.2 - y, Math.abs(z) - WIDE, -moon) * 0.9;
  }, [-LONG - 0.06, 1.85, 0], 1.1), (_x, y, z) => ({ mat: wood, tone: 0.95 + 0.08 * noise(z * 2, y * 9, 1) }));
  scene.add(box(LONG + 0.06, 1.5, 0, 0.03, 0.22, WIDE, 0.012), { mat: wood, tone: 0.95 });
  scene.add(together(...[-1, 1].map((s) => box(0, SLATS + 0.07, s * WIDE, LONG, 0.09, 0.03, 0.012))), (x, y) => ({ mat: wood, tone: 1 + 0.08 * noise(x * 2, y * 14, 2) }));
  for (let x = -1.3; x <= 1.31; x += 0.325) scene.add(box(x, SLATS + 0.02, 0, 0.055, 0.02, WIDE, 0.006), { mat: wood, tone: 0.8 });
  scene.add(box(0, TOP - 0.13, 0, LONG - 0.02, 0.12, WIDE - 0.02, 0.05), white);
  scene.add(uneven(ellipsoid(-1.17, TOP + 0.06, 0.05, 0.26, 0.105, 0.5), 0.02, 3, 4), white);

  // ── the quilt: it breathes, and hangs down behind like a wall ──
  const PATCH = [red, gold, navy, cream, sky, orange, pink];
  const quilted = (u: number, v: number): Paint => {
    const s = 0.27;
    const [i, j] = [Math.floor((u + 9) / s), Math.floor((v + 9) / s)];
    const [a, b] = [fract((u + 9) / s) - 0.5, fract((v + 9) / s) - 0.5];
    const mat = PATCH[Math.floor(shadeOf(i, j) * 6.999)];
    const seam = Math.max(Math.abs(a), Math.abs(b)) > 0.44;
    const mark = (i + j) % 3 === 0 && Math.abs(a) + Math.abs(b) < 0.2;
    return mark ? { mat: white, tone: 1 } : { mat, tone: seam ? 0.78 : 1.04 };
  };
  scene.add(shape((x, y, z) => Math.max(Math.abs(z + WIDE + 0.045 + 0.02 * Math.sin(x * 13)) - 0.022, Math.abs(x) - LONG - 0.02, y - TOP - 0.02, 0.0 - y) * 0.85, [0, 0.8, -WIDE - 0.05], 1.75), (x, y, z) => {
    if (z < -WIDE - 0.045) return quilted(x, y);
    // Its lining, stitched in diamonds, is the wallpaper down here.
    const [a, b] = [fract((x + y) / 0.32), fract((x - y + 9) / 0.32)];
    return Math.min(a, b) < 0.09 ? { mat: red, tone: 1.02 } : Math.max(Math.abs(a - 0.545), Math.abs(b - 0.545)) < 0.09 ? { mat: gold, tone: 0.95 } : { mat: red, tone: 0.72 };
  });
  const breath = scene.part({ pivot: [0, TOP, 0], move: [0, 0.028, 0], beats: 5 });
  const lump = (x: number, z: number) => {
    const body = 0.27 * Math.exp(-(((z - 0.02) / 0.27) ** 2)) * clamp((x + 1.0) / 0.2, 0, 1) * clamp((0.75 - x) / 0.5, 0, 1);
    const feet = 0.24 * Math.exp(-(((x - 0.62) / 0.12) ** 2)) * (Math.exp(-(((z - 0.13) / 0.1) ** 2)) + Math.exp(-(((z + 0.09) / 0.1) ** 2)));
    return Math.max(body * (0.82 + 0.18 * Math.cos((x + 0.3) * 4)), feet);
  };
  scene.add(shape((x, y, z) => {
    const up = TOP + 0.04 + lump(x, z);
    const top = Math.max(y - up, up - 0.075 - y, Math.abs(z) - WIDE - 0.03);
    const hem = SLATS + 0.09 + 0.05 * Math.sin(x * 11.6);
    const front = Math.max(Math.abs(z - WIDE - 0.055 - 0.018 * Math.sin(x * 17)) - 0.03, y - up, hem - y);
    return Math.max(Math.min(top, front), -0.93 - x, x - LONG + 0.01) * 0.72;
  }, [0.28, TOP - 0.02, 0.05], 1.6), (x, y, z): Paint => (x < -0.78 ? { mat: white, tone: 1.03 } : z > WIDE + 0.015 ? quilted(x, WIDE + TOP - y) : quilted(x, z)), { part: breath });

  // ── who sleeps in it ──
  const H: Vec3 = [-1.12, TOP + 0.235, 0.1];
  const face = new Thing()
    .add(melted(0.02, sphere(0, 0, 0, 0.17), sphere(0, -0.03, 0.17, 0.03), sphere(0.165, -0.02, 0.02, 0.034)), skin)
    .add(uneven(together(ellipsoid(-0.03, 0.055, -0.05, 0.182, 0.165, 0.17), ellipsoid(0, 0.135, 0.07, 0.13, 0.055, 0.09), sphere(-0.1, 0.17, 0.02, 0.055)), 0.03, 15, 8), hair)
    .add(together(...[-1, 1].flatMap((s) => [capsule([s * 0.078 - 0.036, 0.016, 0.148], [s * 0.078, -0.002, 0.154], 0.0145), capsule([s * 0.078, -0.002, 0.154], [s * 0.078 + 0.036, 0.016, 0.148], 0.0145)])), { mat: hair, tone: 0.6 }, { shadow: false })
    .add(together(...[-1, 1].map((s) => sphere(s * 0.105, -0.055, 0.115, 0.032))), pink, { shadow: false })
    .add(ellipsoid(0, -0.095, 0.142, 0.024, 0.018, 0.02), { mat: red, tone: 0.8 }, { shadow: false });
  scene.put(face, H, { yaw: 0.42 });
  scene.add(capsule([-0.86, TOP + 0.24, 0.2], [-0.62, TOP + 0.27, 0.36], 0.05), (x) => (x > -0.66 ? skin : { mat: sky, tone: fract(x / 0.07) < 0.5 ? 1.1 : 0.9 }), { part: breath });

  // ── the cat at the foot, and a teddy on the edge ──
  const CAT: Vec3 = [1.12, TOP + 0.045, 0.1];
  const cat = scene.part({ pivot: CAT, axis: [0, 0, 1], near: { reach: 0.36, turn: 0.07, move: [0, 0.02, 0], stays: 0.6 } });
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0.11, 0, 0.23, 0.12, 0.18), sphere(0.13, 0.13, 0.13, 0.1), capsule([-0.18, 0.06, 0.12], [0.06, 0.05, 0.215], 0.04)), (x, y, z) => ({ mat: orange, tone: flat(x - 0.13, z - 0.13) > 0.1 && fract((x + z * 0.4 + 5) / 0.1) < 0.4 && y > 0.09 ? 0.74 : 1.04 }))
    .add(together(...[-1, 1].map((s) => tipped(cone(0.13 + s * 0.062, 0.25, 0.12, 0.04, 0.004, 0.05), [0.13, 0.2, 0.12], [0, 0, 1], -s * 0.2))), orange)
    .add(ellipsoid(0.13, 0.105, 0.215, 0.045, 0.034, 0.03), white)
    .add(sphere(0.13, 0.125, 0.242, 0.015), pink, { shadow: false })
    .add(together(...[-1, 1].map((s) => capsule([0.13 + s * 0.065, 0.155, 0.208], [0.13 + s * 0.03, 0.15, 0.224], 0.009))), black, { shadow: false }), CAT, { yaw: 0.25, part: cat });
  const TED: Vec3 = [0.32, TOP + 0.06, WIDE - 0.02];
  const teddy = scene.part({ pivot: [TED[0], TED[1] + 0.12, TED[2]] });
  scene.put(new Thing()
    .add(together(capsule([-0.06, 0.05, 0.06], [-0.075, -0.09, 0.15], 0.044), capsule([0.06, 0.05, 0.06], [0.075, -0.09, 0.15], 0.044)), { mat: wood, tone: 1.24 })
    .add(together(sphere(-0.077, -0.1, 0.185, 0.032), sphere(0.077, -0.1, 0.185, 0.032)), cream)
    .add(melted(0.02, ellipsoid(0, 0.13, 0.03, 0.105, 0.125, 0.09), capsule([-0.09, 0.2, 0.04], [-0.17, 0.1, 0.1], 0.04), capsule([0.09, 0.2, 0.04], [0.17, 0.26, 0.09], 0.04)), (x, y, z) => (z > 0.09 && flat(x, y - 0.12) < 0.07 ? cream : { mat: wood, tone: 1.24 }))
    .add(together(sphere(0, 0.33, 0.04, 0.115), sphere(-0.09, 0.43, 0.02, 0.045), sphere(0.09, 0.43, 0.02, 0.045)), { mat: wood, tone: 1.24 })
    .add(ellipsoid(0, 0.295, 0.14, 0.06, 0.046, 0.04), cream).add(sphere(0, 0.308, 0.182, 0.019), black, { shadow: false })
    .add(together(sphere(-0.058, 0.375, 0.13, 0.016), sphere(0.058, 0.375, 0.13, 0.016)), black, { shadow: false })
    .add(together(pole([0.17, 0.22, 0.1], [0.2, 0.62, 0.12], 0.016), box(0.178, 0.32, 0.105, 0.05, 0.012, 0.014, 0.004)), gold)
    .add(shape((x, y, z) => Math.max(Math.abs(z - 0.03) - 0.05 * (1 - (y - 0.4) / 0.17), Math.abs(x) - 0.13 * (1 - (y - 0.4) / 0.17), 0.41 - y) * 0.7, [0, 0.47, 0.03], 0.16), cream), TED, { yaw: 0.25, size: 1.16, part: teddy, looks: 0.5 });

  // ── the monster in its armchair, which is a lost baseball glove ──
  const M: Vec3 = [-0.22, 0, -0.06];
  scene.put(new Thing()
    .add(melted(0.05, ellipsoid(0, 0.14, 0.02, 0.4, 0.13, 0.3), ...[-0.27, -0.09, 0.09, 0.27].map((x, i) => capsule([x, 0.2, -0.17], [x * 1.12, 0.66 + (i === 1 || i === 2 ? 0.1 : 0), -0.28], 0.088)), capsule([-0.36, 0.2, 0.06], [-0.42, 0.42, 0.12], 0.09)), (x, y, z) => ({ mat: orange, tone: Math.abs(z - 0.12) < 0.02 || fract((y + x * 0.2) / 0.14) < 0.1 ? 0.5 : 0.72 + 0.08 * noise(x * 6, y * 6, z * 6) })), M, { yaw: 0.12, size: 1.08 });
  const body = scene.part({ pivot: [M[0], 0.12, M[2]], axis: [Math.sin(0.3), 0, Math.cos(0.3)], move: [0, 0.012, 0], beats: 6 });
  const arms = scene.part({ pivot: [M[0], 0.5, M[2] + 0.1], axis: [1, 0, 0], swing: 0.05, beats: 12 });
  const furry = (f: ReturnType<typeof sphere>, deep = 0.026) => uneven(f, deep, 11, 6);
  const monster = new Thing()
    .add(furry(melted(0.1, ellipsoid(0, 0.36, 0, 0.27, 0.28, 0.21), ellipsoid(0, 0.58, 0.02, 0.24, 0.21, 0.19))), (x, y, z) => (z > 0.05 && flat(x, (y - 0.32) * 1.05) < 0.17 ? { mat: cream, tone: 0.98 } : { mat: mint, tone: 0.84 + 0.18 * noise(x * 10, y * 5, z * 10) }))
    // Long ears, a tuft, and two small horns.
    .add(furry(together(...[-1, 1].map((s) => melted(0.03, capsule([s * 0.19, 0.7, 0], [s * 0.36, 0.62, 0.02], 0.055), ellipsoid(s * 0.39, 0.5, 0.03, 0.065, 0.13, 0.045)))), 0.016), { mat: mint, tone: 0.68 })
    .add(together(...[-1, 1].map((s) => tipped(cone(s * 0.105, 0.85, 0, 0.042, 0.006, 0.075), [s * 0.105, 0.78, 0], [0, 0, 1], -s * 0.35))), gold)
    .add(together(capsule([0, 0.77, 0.02], [-0.03, 0.86, 0.04], 0.022), capsule([0, 0.77, 0.02], [0.04, 0.88, 0.02], 0.02)), { mat: pink, tone: 1 })
    // Eyes of two sizes, and a smile with one tooth.
    .add(together(sphere(-0.095, 0.672, 0.15, 0.086), sphere(0.1, 0.672, 0.15, 0.1)), white)
    .add(together(sphere(-0.082, 0.652, 0.212, 0.041), sphere(0.086, 0.65, 0.224, 0.046)), black, { shadow: false })
    .add(together(sphere(-0.098, 0.672, 0.246, 0.013), sphere(0.07, 0.674, 0.262, 0.014)), white, { shadow: false })
    .add(together(capsule([-0.105, 0.56, 0.185], [-0.05, 0.528, 0.215], 0.018), capsule([-0.05, 0.528, 0.215], [0.05, 0.528, 0.215], 0.018), capsule([0.05, 0.528, 0.215], [0.105, 0.56, 0.185], 0.018)), black, { shadow: false })
    .add(box(0.04, 0.505, 0.226, 0.02, 0.024, 0.012, 0.004), white, { shadow: false })
    // Its feet, in one striped sock and one spotted one.
    .add(melted(0.03, capsule([-0.13, 0.17, 0.14], [-0.16, 0.15, 0.36], 0.075), ellipsoid(-0.16, 0.2, 0.42, 0.075, 0.11, 0.06)), (_x, y) => ({ mat: fract((y + 0.02) / 0.085) < 0.5 ? red : white, tone: 1 }))
    .add(melted(0.03, capsule([0.13, 0.17, 0.14], [0.16, 0.15, 0.36], 0.075), ellipsoid(0.16, 0.2, 0.42, 0.075, 0.11, 0.06)), (x, y, z) => ({ mat: noise(x * 22, y * 22, z * 22) > 0.32 ? gold : navy, tone: 1.05 }));
  scene.put(monster, [M[0], 0.13, M[2] + 0.02], { yaw: 0.22, size: 0.98, part: body, looks: 0.3 });
  // Its arms and the knitting go up and down.
  const knit = new Thing()
    .add(furry(together(...[-1, 1].map((s) => melted(0.02, capsule([s * 0.24, 0.46, 0.05], [s * 0.29, 0.32, 0.2], 0.058), capsule([s * 0.29, 0.32, 0.2], [s * 0.1, 0.31, 0.33], 0.052)))), 0.014), { mat: mint, tone: 0.92 })
    .add(together(pole([-0.2, 0.25, 0.36], [0.08, 0.41, 0.38], 0.014), pole([0.2, 0.25, 0.36], [-0.08, 0.41, 0.38], 0.014), sphere(0.085, 0.415, 0.38, 0.024), sphere(-0.085, 0.415, 0.38, 0.024)), steel);
  scene.put(knit, [M[0], 0.13, M[2] + 0.02], { yaw: 0.22, size: 0.98, part: arms });
  scene.watches(arms, [M[0], 0, M[2] + 0.1], 0.22, 0.3);
  // The scarf is already far too long: out of its lap, over the floor, and round a leg of the bed.
  const path: Vec3[] = [[-0.16, 0.44, 0.3], [0.04, 0.39, 0.27], [0.19, 0.32, 0.24], [0.27, 0.03, 0.42], [0.5, 0.03, 0.5], [0.76, 0.03, 0.42], [1.0, 0.03, 0.52], [1.25, 0.03, 0.46], [1.44, 0.03, 0.6]];
  const scarf = new Thing();
  let run = 0;
  path.slice(1).forEach((b, i) => {
    const a = path[i];
    const step = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const from = run;
    scarf.add(shape((x, y, z) => {
      const t = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / (step * step), 0, 1);
      const [px, py, pz] = [x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1]), z - a[2] - t * (b[2] - a[2])];
      return i < 2 ? Math.max(Math.abs(pz) - 0.09, flat(px, py) - 0.024) : i < 3 ? Math.max(Math.abs(pz) - 0.095, flat(px, py) - 0.024) : Math.max(flat(px, pz) - 0.095, Math.abs(py) - 0.022);
    }, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], step / 2 + 0.12), (x, y, z): Paint => {
      const s = from + clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1]) + (z - a[2]) * (b[2] - a[2])) / step, 0, step);
      return { mat: [red, cream, sky, gold][Math.floor(s / 0.11) % 4], tone: 1.04 };
    });
    run += step;
  });
  scene.put(scarf, [0, 0, 0]);
  scene.put(new Thing().add(uneven(sphere(0, 0.1, 0, 0.105), 0.012, 20, 2), (x, y, z) => ({ mat: red, tone: fract((x * 0.7 + y + z * 0.5) / 0.05) < 0.3 ? 0.78 : 1.05 })), [-0.52, 0, 0.42]);

  // ── the baby, asleep in a slipper ──
  const S: Vec3 = [-1.06, 0, 0.2];
  const cradle = scene.part({ pivot: [S[0], 0.02, S[2]], axis: [Math.sin(0.75), 0, Math.cos(0.75)], swing: 0.045, beats: 5 });
  scene.put(new Thing()
    .add(shape((x, y, z) => {
      const wide = 0.17 + 0.03 * Math.cos((z - 0.1) * 6);
      const foot = Math.max(flat(x / wide, z / 0.36) - 1, 0) * 0.16 + (flat(x / wide, z / 0.36) < 1 ? 0 : 0.0001);
      const high = z > 0.02 ? 0.2 - 0.32 * (z - 0.02) : 0.13;
      const wall = Math.max(flat(x / wide, z / 0.36) - 1, -9) * 0.16;
      const hollow = Math.max((flat(x / (wide - 0.035), (z + 0.09) / 0.23) - 1) * 0.12, 0.05 - y);
      return Math.max(wall + foot * 0, y - high, 0.0 - y, -hollow) * 0.8;
    }, [0, 0.1, 0], 0.42), (_x, y) => (y < 0.035 ? { mat: cream, tone: 0.86 } : { mat: red, tone: 1 }))
    .add(uneven(shape((x, y, z) => Math.max(Math.abs(flat(x / 0.15, (z + 0.09) / 0.215) - 1) * 0.15 - 0.026, Math.abs(y - (z > 0 ? 0.19 : 0.145)) - 0.03) * 0.8, [0, 0.15, -0.09], 0.27), 0.02, 18, 3), white)
    .add(sphere(0, 0.27, 0.2, 0.05), white)
    .add(furry(ellipsoid(0, 0.2, -0.13, 0.115, 0.1, 0.1), 0.014), (x, y, z) => ({ mat: pink, tone: 0.95 + 0.14 * noise(x * 12, y * 12, z * 12) }))
    .add(together(...[-1, 1].map((s) => tipped(cone(s * 0.055, 0.32, -0.13, 0.024, 0.004, 0.04), [s * 0.055, 0.28, -0.13], [0, 0, 1], -s * 0.4))), gold)
    .add(capsule([-0.045, 0.215, -0.035], [0.045, 0.215, -0.035], 0.012), black, { shadow: false })
    .add(sphere(0, 0.172, -0.028, 0.026), sky, { shadow: false })
    .add(box(0, 0.14, 0.02, 0.105, 0.03, 0.09, 0.02), (x, _y, z) => ({ mat: (Math.floor((x + 5) / 0.07) + Math.floor((z + 5) / 0.07)) & 1 ? gold : navy, tone: 1.05 })), S, { yaw: 0.75, size: 1.06, part: cradle });

  // ── a wristwatch for a clock, showing the time ──
  const W: Vec3 = [-1.06, 0.64, -0.5];
  scene.add(shape((x, y, z) => Math.max(Math.abs(x - W[0]) - 0.1 + 0.03 * clamp(Math.abs(y - W[1]) - 0.2, 0, 1), Math.abs(z - W[2] + 0.05 + 0.1 * (y - W[1]) ** 2) - 0.022, y - 1.12, 0.02 - y), [W[0], 0.57, W[2] - 0.05], 0.6), (x, y) => ({ mat: wood, tone: Math.abs(Math.abs(x - W[0]) - 0.075) < 0.01 ? 0.95 : flat(x - W[0], fract(y / 0.09) * 0.09 - 0.045) < 0.016 && Math.abs(y - W[1]) > 0.27 ? 0.3 : 0.56 }));
  scene.add(tipped(cylinder(W[0], W[1], W[2], 0.2, 0.045, 0.014), W, [1, 0, 0], Math.PI / 2), (x, y, _z, _nx, _ny, nz) => {
    const [u, v] = [x - W[0], y - W[1]];
    const far = flat(u, v);
    if (nz < 0.5 || far > 0.165) return { mat: gold, tone: 1.08 };
    return far > 0.115 && Math.abs(Math.sin(Math.atan2(v, u) * 2)) < 0.24 ? { mat: navy, tone: 0.9 } : { mat: white, tone: 1.05 };
  });
  const hand = (kind: "hour" | "minute", long: number, thick: number) => scene.add(pole([W[0], W[1] - 0.02, W[2] + 0.056], [W[0], W[1] + long, W[2] + 0.056], thick), kind === "hour" ? black : red, { part: scene.part({ pivot: [W[0], W[1], W[2] + 0.056], axis: [0, 0, 1], hand: kind }), shadow: false });
  hand("hour", 0.085, 0.017);
  hand("minute", 0.135, 0.012);
  scene.add(cylinder(W[0] + 0.21, W[1], W[2], 0.02, 0.03, 0.008), gold);

  // ── a ruler for a shelf, on two reels, with things nobody could find ──
  const Q: Vec3 = [0.86, 0, -0.52];
  const reel = (h: number, r: number, thread: number) => new Thing().add(together(cylinder(0, 0.02, 0, r, 0.02, 0.008), cylinder(0, h - 0.02, 0, r, 0.02, 0.008)), { mat: wood, tone: 1.2 }).add(cylinder(0, h / 2, 0, r * 0.76, h / 2 - 0.03), (_x, y) => ({ mat: thread, tone: fract(y / 0.036) < 0.3 ? 0.8 : 1.02 }));
  scene.put(reel(0.42, 0.12, sky), [Q[0] - 0.36, 0, Q[2]]);
  scene.put(reel(0.42, 0.12, pink), [Q[0] + 0.36, 0, Q[2]]);
  scene.add(box(Q[0], 0.445, Q[2], 0.56, 0.02, 0.13, 0.006), (x, _y, z) => ({ mat: gold, tone: z > Q[2] + 0.05 && fract((x + 9) / 0.075) < 0.24 ? 0.4 : 1.02 }));
  const books = [[0.075, 0.27, red], [0.055, 0.32, navy], [0.085, 0.24, mint], [0.06, 0.3, cream]] as const;
  let left = Q[0] - 0.5;
  for (const [thick, high, mat] of books) {
    scene.add(box(left + thick / 2, 0.465 + high / 2, Q[2], thick / 2 - 0.004, high / 2, 0.1, 0.008), (_x, y) => ({ mat, tone: fract((y - 0.465) / high) > 0.74 && fract((y - 0.465) / high) < 0.84 ? 1.3 : 0.96 }));
    left += thick;
  }
  scene.put(new Thing().add(box(0, 0.075, 0, 0.075, 0.075, 0.075, 0.016), (x, y, z, _nx, ny, nz) => ({ mat: ny > 0.6 ? (flat(x, z) < 0.022 ? black : white) : nz > 0.6 && Math.min(flat(x - 0.036, y - 0.11), flat(x + 0.036, y - 0.04)) < 0.02 ? black : white, tone: 1 })), [Q[0] - 0.08, 0.465, Q[2] + 0.02], { yaw: 0.4 });
  scene.add(sphere(Q[0] + 0.14, 0.545, Q[2] + 0.02, 0.08), (x, y, z) => ({ mat: Math.sin(x * 26 + y * 34 + z * 12) > 0.1 ? sky : white, tone: 1.1 }));
  scene.put(new Thing().add(together(shape((x, y, z) => flat(flat(x, y - 0.24) - 0.06, z) - 0.018, [0, 0.24, 0], 0.09), pole([0, 0.18, 0], [0, 0.0, 0], 0.016), box(0.035, 0.025, 0, 0.03, 0.012, 0.012), box(0.03, 0.07, 0, 0.025, 0.012, 0.012)), steel), [Q[0] + 0.37, 0.465, Q[2]], { yaw: 0.2 });
  // A playing card and a stamp are the pictures on the wall.
  scene.add(tipped(box(0.24, 0.86, -WIDE + 0.03, 0.11, 0.155, 0.01, 0.01), [0.24, 0.86, 0], [0, 0, 1], 0.08), (x, y) => {
    const [u, v] = [(x - 0.24) / 0.055, (y - 0.86) / 0.055];
    return (u * u + v * v - 1) ** 3 - u * u * v ** 3 < 0 ? { mat: red, tone: 1.1 } : { mat: white, tone: 1 };
  });

  // ── tea on a button ──
  const T: Vec3 = [0.5, 0, 0.12];
  scene.put(reel(0.27, 0.11, gold), T);
  scene.add(cylinder(T[0], 0.29, T[2], 0.24, 0.02, 0.01), (x, _y, z) => ({ mat: navy, tone: flat(Math.abs(x - T[0]) - 0.045, Math.abs(z - T[2]) - 0.045) < 0.022 ? 0.4 : flat(x - T[0], z - T[2]) > 0.2 ? 1.3 : 1.05 }));
  const POT: Vec3 = [T[0] + 0.07, 0.31, T[2] - 0.05];
  const pot = scene.part({ pivot: [POT[0] - 0.12, POT[1] + 0.12, POT[2]], axis: [0, 0, 1], near: { reach: 0.22, turn: 0.16, move: [0, 0.03, 0] } });
  scene.put(new Thing()
    .add(together(ellipsoid(0, 0.1, 0, 0.115, 0.095, 0.115), sphere(0, 0.21, 0, 0.022), pole([-0.09, 0.09, 0], [-0.19, 0.17, 0], 0.028, 0.018), shape((x, y, z) => flat(flat(x - 0.12, y - 0.11) - 0.055, z) - 0.014, [0.12, 0.11, 0], 0.08)), (x, y, z) => ({ mat: noise(x * 17, y * 17, z * 17) > 0.36 ? red : white, tone: 1.02 })), POT, { yaw: 0, part: pot });
  for (const [x, z] of [[-0.14, 0.05], [0.02, 0.15]]) scene.put(new Thing().add(lathe([0, 0, 0], [[0, 0.036], [0.075, 0.05]]), (_x, y) => (y > 0.07 ? { mat: orange, tone: 0.55 } : { mat: steel, tone: fract(y / 0.03) < 0.4 ? 0.82 : 1.12 })), [T[0] + x, 0.31, T[2] + z], {});
  const tea = scene.burst({ at: [T[0] - 0.14, 0.4, T[2] + 0.05], count: 46, mat: [kit.mat("mist"), white], r: 0.022, speed: 0.36, gravity: -0.12, seconds: 2.2, spread: 0.5, wide: 0.03 });

  // ── a washing line of socks that never came back in pairs ──
  const line = (x: number) => 1.04 - 0.08 * (1 - ((x + 0.05) / 1.4) ** 2);
  for (let x = -1.42; x < 1.42; x += 0.05) scene.add(pole([x, line(x), -0.3], [x + 0.05, line(x + 0.05), -0.3], 0.008), cream, { shadow: false });
  ([[-0.68, red, white, 0], [-0.02 + 0.42, sky, gold, 1], [0.68, orange, navy, 0], [0.95, white, pink, 2], [1.22, navy, red, 1]] as const).forEach(([x, a, b, kind], i) => {
    const y = line(x) - 0.01;
    scene.add(melted(0.02, capsule([x, y - 0.03, -0.3], [x, y - 0.17, -0.3], 0.042), capsule([x, y - 0.19, -0.3], [x + (i % 2 ? -0.07 : 0.07), y - 0.215, -0.28], 0.04)), (px, py) => ({ mat: kind === 0 ? (fract(py / 0.07) < 0.5 ? a : b) : kind === 1 ? (py < y - 0.17 || py > y - 0.04 ? b : a) : noise(px * 30, py * 30, 1) > 0.25 ? b : a, tone: 1 }), { sway: (_px, py) => 0.2 * Math.max(0, y - py), shadow: false });
    scene.add(box(x, y + 0.015, -0.3, 0.014, 0.034, 0.016, 0.004), { mat: wood, tone: 1.3 }, { shadow: false });
  });

  // ── light: a torch on a string, and a row of small bulbs along the slats ──
  const L: Vec3 = [0.52, 1.0, 0.3];
  scene.add(pole([L[0], SLATS, L[2]], [L[0], L[1] + 0.1, L[2]], 0.008), black);
  scene.add(together(cylinder(L[0], L[1] + 0.02, L[2], 0.042, 0.09, 0.01), cone(L[0], L[1] - 0.1, L[2], 0.078, 0.045, 0.035)), (_x, y) => ({ mat: y < L[1] - 0.06 ? steel : red, tone: 1.05 }));
  scene.add(cylinder(L[0], L[1] - 0.137, L[2], 0.066, 0.006), lit, { shadow: false });
  scene.lamp([L[0], L[1] - 0.24, L[2] + 0.1], { reach: 1.5, power: 1.25, group: 0, halo: 0.5 });
  scene.lamp([-0.85, 0.9, 0.6], { reach: 1.2, power: 0.9, group: 0 });
  scene.lamp([1.0, 0.9, 0.2], { reach: 1.1, power: 1.0, group: 0 });
  for (let k = 0; k < 17; k += 1) {
    const x = -1.4 + k * 0.175;
    scene.disc({ at: [x, SLATS - 0.05 - 0.05 * Math.abs(Math.sin(k * 1.571)), WIDE + 0.03], faces: [0, 0, 1], r: 0.028, mat: lit, moves: DISC.twinkle, start: fract(k * 0.37), light: [1, 1, 0, 0] });
  }

  // ── a lamp over the pillow ──
  const N: Vec3 = [-1.2, 2.3, -0.5];
  scene.add(together(pole([-LONG - 0.05, 2.2, -0.72], [-LONG + 0.06, 2.5, -0.64], 0.016), pole([-LONG + 0.06, 2.5, -0.64], [N[0], 2.37, N[2]], 0.016)), steel);
  scene.add(tipped(cone(N[0], N[1], N[2], 0.13, 0.05, 0.075), N, [0, 0, 1], 0.3), { mat: gold, tone: 1.1 });
  scene.add(sphere(N[0] + 0.02, N[1] - 0.07, N[2], 0.045), lit2, { shadow: false });
  scene.lamp([N[0] + 0.05, N[1] - 0.14, N[2]], { reach: 1.1, power: 1.1, group: 1, halo: 0.6 });

  // ── the small monster on a ladder of matches ──
  const F: Vec3 = [1.86, 0, 0.62];
  const lean = 0.13;
  scene.add(together(...[-1, 1].map((s) => pole([F[0] + 0.04, 0, F[2] + s * 0.09], [F[0] - lean, 1.62, F[2] + s * 0.09], 0.016)), ...Array.from({ length: 9 }, (_, k) => pole([F[0] + 0.03 - (lean * (k + 1)) / 9.4, 0.12 + k * 0.175, F[2] - 0.09], [F[0] + 0.03 - (lean * (k + 1)) / 9.4, 0.12 + k * 0.175, F[2] + 0.09], 0.013))), (_x, y) => ({ mat: y > 1.52 ? red : wood, tone: 1.35 }));
  const scout = scene.part({ pivot: [F[0], 0.2, F[2]], axis: [1, 0, 0] });
  scene.put(new Thing()
    .add(furry(melted(0.04, ellipsoid(0, 0.17, 0, 0.125, 0.14, 0.11), capsule([-0.09, 0.22, 0.03], [-0.09, 0.31, 0.13], 0.032), capsule([0.09, 0.2, 0.03], [0.09, 0.17, 0.14], 0.032), capsule([-0.05, 0.06, 0.02], [-0.06, 0.01, 0.1], 0.034), capsule([0.05, 0.06, 0.02], [0.06, 0.09, 0.12], 0.034)), 0.016), (x, y, z) => ({ mat: orange, tone: 0.98 + 0.16 * noise(x * 11, y * 11, z * 11) }))
    .add(sphere(0, 0.225, 0.075, 0.066), white).add(sphere(0, 0.225, 0.13, 0.03), black, { shadow: false })
    .add(together(capsule([-0.05, 0.29, 0], [-0.09, 0.38, 0], 0.012), capsule([0.05, 0.29, 0], [0.09, 0.38, 0], 0.012), sphere(-0.092, 0.39, 0, 0.026), sphere(0.092, 0.39, 0, 0.026)), gold), [F[0] + 0.11, 0.02, F[2]], { yaw: -Math.PI / 2 + 0.75, size: 1.02, part: scout });
    scene.watches(scout, [F[0], 0, F[2]], -Math.PI / 2 + 0.75, 0.8);

  // ── a tin robot that was lost last winter ──
  const ROBOT: Vec3 = [1.18, 0, 0.92];
  const robot = scene.part({ pivot: ROBOT, axis: [0, 0, 1] });
  scene.put(new Thing()
    .add(together(box(-0.055, 0.045, 0.01, 0.038, 0.045, 0.055, 0.01), box(0.055, 0.045, 0.01, 0.038, 0.045, 0.055, 0.01)), red)
    .add(box(0, 0.175, 0, 0.105, 0.09, 0.075, 0.014), (x, y, z) => (z > 0.06 && flat(x, y - 0.175) < 0.05 ? { mat: flat(x, y - 0.175) < 0.03 ? red : white, tone: 1 } : { mat: steel, tone: 1.05 }))
    .add(together(capsule([-0.125, 0.22, 0], [-0.15, 0.12, 0.06], 0.024), capsule([0.125, 0.22, 0], [0.15, 0.12, 0.06], 0.024)), { mat: steel, tone: 0.9 })
    .add(box(0, 0.335, 0, 0.08, 0.065, 0.065, 0.014), sky)
    .add(together(sphere(-0.035, 0.345, 0.065, 0.02), sphere(0.035, 0.345, 0.065, 0.02)), lit, { shadow: false })
    .add(together(pole([0, 0.4, 0], [0, 0.46, 0], 0.008), sphere(0, 0.47, 0, 0.02)), red)
    .add(together(pole([0, 0.18, -0.07], [0, 0.18, -0.13], 0.012), shape((x, y, z) => Math.max(Math.abs(flat(Math.abs(x) - 0.035, y - 0.18) - 0.028) - 0.01, Math.abs(z + 0.14) - 0.01), [0, 0.18, -0.14], 0.08)), gold), ROBOT, { yaw: -0.5, size: 1.05, part: robot, looks: 1.0 });

  // ── dust bunnies, which are real ──
  const bunny = () => new Thing()
    .add(uneven(melted(0.03, ellipsoid(0, 0.075, 0, 0.085, 0.07, 0.1), sphere(0, 0.14, 0.075, 0.058)), 0.03, 16, 5), (x, y, z) => ({ mat: grey, tone: 1 + 0.2 * noise(x * 18, y * 18, z * 18) }))
    .add(together(capsule([-0.028, 0.18, 0.06], [-0.05, 0.27, 0.03], 0.018), capsule([0.028, 0.18, 0.06], [0.05, 0.27, 0.03], 0.018)), { mat: grey, tone: 1.1 })
    .add(sphere(0, 0.09, -0.1, 0.035), white)
    .add(together(sphere(-0.032, 0.155, 0.12, 0.014), sphere(0.032, 0.155, 0.12, 0.014)), black, { shadow: false });
  const first = scene.followers.length;
  const warren = ([[-0.4, 1.17, 1.2, 1.2], [-0.76, 1.12, 1.0, 1], [-1.08, 1.04, 0.8, 0.94]] as const).map(([x, z, yaw, size], i) =>
    comes(scene, bunny(), [x, 0, z], { yaw, size, leaps: [0.19, 0.4], ...(i ? { after: { who: first, gap: i * 0.34 } } : { from: [-1.4, 0, 1.14], to: [1.42, 0, 1.19], speed: 1.7 }) })
  );
  const fluff = scene.burst({ who: first, at: [-0.4, 0.08, 1.17], count: 60, mat: [grey, white], r: 0.024, speed: 0.6, gravity: 0.25, seconds: 1.8, spread: 1.4, wide: 0.3 });

  // ── what a touch does ──
  const zed = (at: Vec3, start: number, size = 0.03) => ["111", "001", "010", "100", "111"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 1) * size, at[1] + (2 - j) * size, at[2]] as Vec3, faces: [0.2, 0.1, 1] as Vec3, r: size * 0.72, mat: cream, start }] : [])));
  const heart = (at: Vec3, start: number, mat: number) => ["01010", "11111", "11111", "01110", "00100"].flatMap((row, j) => [...row].flatMap((c, i) => (c === "1" ? [{ at: [at[0] + (i - 2) * 0.032, at[1] + (2 - j) * 0.032, at[2]] as Vec3, faces: [0.2, 0.1, 1] as Vec3, r: 0.023, mat, start }] : [])));
  const lullaby = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.6 }, [...zed([S[0] - 0.05, 0.5, S[2] + 0.2], 0), ...zed([S[0] + 0.12, 0.42, S[2] + 0.22], 1, 0.024)]);
  const purr = burstOf(scene, { speed: 0.02, gravity: -0.2, seconds: 2.4 }, [...heart([CAT[0] - 0.05, CAT[1] + 0.42, CAT[2] + 0.2], 0, pink), ...heart([CAT[0] + 0.2, CAT[1] + 0.38, CAT[2] + 0.2], 1, pink)]);
  const giggle = scene.burst({ at: [M[0], 0.95, M[2] + 0.2], count: 40, mat: [gold, pink, white], r: 0.028, speed: 1.0, gravity: 0.9, seconds: 1.3, spread: 1.3, wide: 0.16 });
  // The child dreams of the monster, and the monster has a heart in its hand.
  const DREAM = [
    "...wwwwwwwwwww....",
    ".wwwwwwwwwwwwwww..",
    "wwwwyggggywwwwwwww",
    "wwwggggggggwwrwrww",
    "wwwgwwggwwgwrrrrrw",
    "wwwgwkggwkgwrrrrrw",
    "wwwggggggggwwrrrww",
    "wwwgkggggkgwwwrwww",
    ".wwggkkkkgggggwww.",
    "..wwggggggwwwwww..",
    "....wwwwwwwwww....",
  ];
  const paints: Record<string, number> = { w: white, y: gold, g: mint, k: black, r: red };
  const D: Vec3 = [-0.36, 2.36, 0.3];
  const right: Vec3 = [Math.cos(0.3), 0, -Math.sin(0.3)];
  const cloud = DREAM.flatMap((row, j) => [...row].flatMap((c, i) => (c === "." ? [] : [{ at: [D[0] + right[0] * (i - 8.5) * 0.044, D[1] + (5 - j) * 0.044, D[2] + right[2] * (i - 8.5) * 0.044] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.034, mat: paints[c], start: 0.4 + 0.3 * shadeOf(i, j) }])));
  const small = [[-0.95, 2.05, 0.04], [-0.84, 2.15, 0.055]].flatMap(([x, y, r]) => Array.from({ length: 12 }, (_, k) => ({ at: [x + r * 0.7 * Math.cos(k * 2.4) * Math.sqrt(k / 12), y + r * 0.7 * Math.sin(k * 2.4) * Math.sqrt(k / 12), 0.3] as Vec3, faces: [0.3, 0.1, 1] as Vec3, r: 0.024, mat: white, start: 0 })));
  const dream = burstOf(scene, { speed: 0.01, gravity: -0.012, seconds: 6 }, [...small, ...cloud]);

  scene.spot("Pour tea into the thimbles", [POT[0], POT[1] + 0.1, POT[2]], 0.2, act.go(pot, 3, { turn: 0.62, move: [-0.02, 0.09, 0.05] }), act.burst(tea, 0.8));
  scene.spot("Rock the baby monster", [S[0], 0.2, S[2]], 0.32, act.swing(cradle, 3.2, { turn: 0.3 }), act.burst(lullaby, 0.3));
  scene.spot("Let the dust bunnies hop", { who: first, at: [-0.4, 0.14, 1.17] }, 0.34, ...warren.flatMap(({ part }, i) => [0, 0.42, 0.84, 1.26].map((t) => act.hop(part, 0.42, 0.2, { after: t + i * 0.13, turn: i % 2 ? 0.2 : -0.2 }))), act.burst(fluff, 0.1), act.burst(fluff, 1.0));
  scene.spot("Wind up the tin robot", [ROBOT[0], 0.24, ROBOT[2]], 0.26, act.go(robot, 7, { move: [-1.0, 0, 0.12] }), act.swing(robot, 2.6, { turn: 0.16 }), act.swing(robot, 2.6, { turn: 0.16, after: 4.4 }));
  scene.spot("Switch the torch on the string", [L[0], L[1], L[2]], 0.17, act.lamps(0));
  scene.spot("Tickle the monster's feet", [M[0] + 0.12, 0.34, M[2] + 0.36], 0.24, ...[0, 0.3, 0.6, 0.9].flatMap((t, i) => [act.hop(body, 0.3, 0.05, { after: t, turn: i % 2 ? 0.07 : -0.07 }), act.hop(arms, 0.3, 0.05, { after: t })]), act.burst(giggle, 0.2));
  scene.spot("Knit the scarf faster", [M[0], 0.7, M[2] + 0.1], 0.28, ...[0, 0.22, 0.44, 0.66, 0.88, 1.1, 1.32, 1.54].map((t, i) => act.hop(arms, 0.22, 0.03, { after: t, turn: i % 2 ? 0.16 : -0.16 })));
  scene.spot("Send a small monster for socks", [F[0] + 0.04, 0.24, F[2]], 0.28, act.go(scout, 7, { move: [-0.1, 1.42, 0] }), ...[0, 0.4, 0.8, 1.2, 1.6, 2.0].map((t, i) => act.hop(scout, 0.4, 0, { after: t, turn: i % 2 ? 0.2 : -0.2 })), act.hop(scout, 0.5, 0.12, { after: 3.0 }));
  scene.spot("Let the teddy stand guard", [TED[0], TED[1] + 0.24, TED[2] + 0.08], 0.24, act.spin(teddy, 1.2, 1, { move: [0, 0.3, 0] }), act.hop(teddy, 0.4, 0.08, { after: 1.3 }));
  scene.spot("Stroke the cat on the quilt", [CAT[0], CAT[1] + 0.12, CAT[2] + 0.08], 0.27, act.swing(cat, 1.6, { turn: 0.09, move: [0, 0.03, 0] }), act.burst(purr, 0.2));
  scene.spot("Look into the child's dream", [H[0], H[1], H[2] + 0.06], 0.25, act.burst(dream));
  scene.spot("Switch the lamp over the pillow", N, 0.2, act.lamps(1));
  return scene;
}
