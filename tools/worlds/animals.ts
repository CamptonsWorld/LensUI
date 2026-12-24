/** Small animals to set down in a world. Each stands at (0, 0, 0) and faces +z, as in kit.ts. */
import type { Colour, Kit } from "./kit";
import { leaning } from "./extras";
import { Thing, type Scene } from "./sculpt";
import { capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, tipped, together, turning, type Vec3 } from "./shapes";

/** A fin standing up, `h` high and `w` long, with its point towards the back. */
const fin = (x: number, y: number, z: number, h: number, w: number) =>
  shape(
    (px, py, pz) => {
      const [u, v] = [pz - z, (py - y) / h];
      return Math.max(Math.abs(px - x) - 0.017, -v * h, (v - 1) * h, u - w * (0.5 - 0.9 * v), -w * (0.5 + 0.62 * v * v) - u) * 0.7;
    },
    [x, y + h / 2, z - w * 0.3],
    Math.max(h, w)
  );

/** A dolphin, about 0.6 long. */
export function dolphin(kit: Kit, back: Colour, belly: Colour = "white"): Thing {
  const [grey, pale] = [kit.mat(back), kit.mat(belly)];
  return new Thing()
    .add(melted(0.05, ellipsoid(0, 0, 0.02, 0.085, 0.09, 0.23), ellipsoid(0, 0.01, -0.21, 0.035, 0.045, 0.15), capsule([0, -0.02, 0.2], [0, -0.025, 0.33], 0.026)), (_x, y) => ({ mat: y < -0.03 ? pale : grey, tone: 1 }))
    .add(together(fin(0, 0.06, 0, 0.11, 0.13), ellipsoid(-0.07, 0.03, -0.36, 0.09, 0.016, 0.045), ellipsoid(0.07, 0.03, -0.36, 0.09, 0.016, 0.045), ellipsoid(-0.12, -0.05, 0.06, 0.07, 0.014, 0.035), ellipsoid(0.12, -0.05, 0.06, 0.07, 0.014, 0.035)), grey)
    .add(together(sphere(-0.066, 0.02, 0.17, 0.015), sphere(0.066, 0.02, 0.17, 0.015)), kit.mat("black"));
}

/**
 * Something that leaps out of the water and dives back in, `r` high, along `yaw`. It waits below, on its back at the
 * foot of a circle around `at`, so that it comes up the right way round. `act.spin(part, seconds, 1)` plays it.
 */
export function leaper(scene: Scene, animal: Thing, at: Vec3, r: number, o: { yaw?: number; size?: number } = {}): number {
  const { yaw = Math.PI / 2, size = 1 } = o;
  const part = scene.part({ pivot: at, axis: [Math.cos(yaw), 0, -Math.sin(yaw)], shown: [0, r * 2, 0] });
  scene.put(leaning(animal, [0, 0, 1], Math.PI), [at[0], at[1] - r, at[2]], { yaw: yaw + Math.PI, size, part });
  return part;
}

/** A crab, 0.3 wide with its legs, holding up its claws. */
export function crab(kit: Kit, shell: Colour): Thing {
  const mat = kit.mat(shell);
  return new Thing()
    .add(ellipsoid(0, 0.07, 0, 0.1, 0.055, 0.075), mat)
    .add(together(...[-1, 1].flatMap((s) => [-0.05, 0, 0.05].map((z) => capsule([s * 0.08, 0.06, z], [s * 0.15, 0.01, z * 1.4], 0.013)))), { mat, tone: 0.8 })
    .add(together(...[-1, 1].map((s) => melted(0.01, capsule([s * 0.08, 0.08, 0.05], [s * 0.13, 0.12, 0.1], 0.016), sphere(s * 0.12, 0.15, 0.11, 0.036)))), { mat, tone: 1.15 })
    .add(together(sphere(-0.03, 0.14, 0.05, 0.017), sphere(0.03, 0.14, 0.05, 0.017)), kit.mat("black"));
}

/** A penguin chick, a duckling, any small round bird without its legs: about 0.2 high. */
export function chick(kit: Kit, down: Colour, beak: Colour = "brass"): Thing {
  const mat = kit.mat(down);
  return new Thing()
    .add(melted(0.03, ellipsoid(0, 0.06, 0, 0.07, 0.07, 0.065), sphere(0, 0.15, 0.01, 0.052)), mat)
    .add(cone(0, 0.148, 0.07, 0.016, 0.002, 0.02), kit.mat(beak))
    .add(together(sphere(-0.024, 0.165, 0.052, 0.011), sphere(0.024, 0.165, 0.052, 0.011)), kit.mat("black"), { shadow: false });
}

/** A goat, an ibex: about 0.42 tall with its horns, which bend back. */
export function goat(kit: Kit, coat: Colour, horn: Colour = "dark"): Thing {
  const [fur, horns] = [kit.mat(coat), kit.mat(horn)];
  return new Thing()
    .add(melted(0.03, ellipsoid(0, 0.17, 0, 0.055, 0.055, 0.1), capsule([0, 0.19, 0.08], [0, 0.28, 0.13], 0.032), ellipsoid(0, 0.3, 0.17, 0.028, 0.03, 0.05)), { mat: fur, tone: 0.95 })
    .add(together(...[[-1, 0.07], [1, 0.07], [-1, -0.07], [1, -0.07]].map(([s, z]) => capsule([s * 0.03, 0.14, z], [s * 0.032, 0, z * 1.1], 0.015))), { mat: fur, tone: 0.78 })
    .add(together(...[-1, 1].flatMap((s) => [pole([s * 0.018, 0.32, 0.14], [s * 0.03, 0.41, 0.08], 0.014, 0.012), pole([s * 0.03, 0.41, 0.08], [s * 0.036, 0.4, 0], 0.012, 0.006)])), { mat: horns, tone: 1.2 });
}

/** A frog that sits, about 0.2 high. */
export function frog(kit: Kit, skin: Colour, belly: Colour = "white"): Thing {
  const [green, pale] = [kit.mat(skin), kit.mat(belly)];
  return new Thing()
    .add(melted(0.03, ellipsoid(0, 0.085, 0, 0.098, 0.072, 0.105), ellipsoid(0, 0.125, 0.06, 0.082, 0.055, 0.066), sphere(-0.05, 0.178, 0.055, 0.034), sphere(0.05, 0.178, 0.055, 0.034), ellipsoid(-0.105, 0.05, -0.03, 0.05, 0.045, 0.08), ellipsoid(0.105, 0.05, -0.03, 0.05, 0.045, 0.08)), (x, y, z) => ({ mat: z > 0.06 && y < 0.112 && Math.abs(x) < 0.07 ? pale : green, tone: z > 0.1 && Math.abs(y - 0.12) < 0.01 ? 0.45 : noise(x * 22, y * 22, z * 22) > 0.62 && y > 0.09 ? 0.7 : 1 }))
    .add(together(capsule([-0.06, 0.06, 0.08], [-0.085, 0.012, 0.13], 0.017), capsule([0.06, 0.06, 0.08], [0.085, 0.012, 0.13], 0.017), ellipsoid(-0.13, 0.012, 0.05, 0.03, 0.012, 0.05), ellipsoid(0.13, 0.012, 0.05, 0.03, 0.012, 0.05)), green)
    .add(together(sphere(-0.05, 0.188, 0.08, 0.018), sphere(0.05, 0.188, 0.08, 0.018)), kit.mat("black"), { shadow: false });
}

export interface MouseOptions {
  hat?: boolean;
  apron?: boolean;
  /** What it is made of. */
  scarf?: number;
  /** The colour of the stripes on its night cap. */
  cap?: number;
  /** The side its tail lies on: 1, -1, or 0 for none to be seen. */
  tail?: number;
  /** Flat eyes and a pink nose, for a mouse that is only a few pixels tall. */
  small?: boolean;
}

/** A mouse on its hind legs, 0.35 tall with its ears. */
export function mouseOf({ white, pink, black }: { white: number; pink: number; black: number }, coat: number, o: MouseOptions = {}): Thing {
  const t = new Thing()
    .add(melted(0.02, ellipsoid(0, 0.105, 0, 0.074, 0.1, 0.068), ellipsoid(0, 0.235, 0.015, 0.06, 0.056, 0.062), ellipsoid(0, 0.222, 0.078, 0.028, 0.024, 0.036), capsule([-0.06, 0.15, 0.03], [-0.045, 0.125, 0.1], 0.019), capsule([0.06, 0.15, 0.03], [0.045, 0.125, 0.1], 0.019)), (x, y, z) => {
      if (o.scarf !== undefined && Math.abs(y - 0.185) < 0.02) return { mat: o.scarf, tone: 1.1 };
      if (o.apron && z > 0.02 && y < 0.17 && Math.abs(x) < 0.056) return { mat: white, tone: 1 };
      return { mat: coat, tone: !o.apron && z > 0.045 && y < 0.16 && Math.abs(x) < 0.04 ? 1.35 : 1 };
    })
    .add(together(ellipsoid(-0.062, 0.302, -0.01, 0.048, 0.05, 0.018), ellipsoid(0.062, 0.302, -0.01, 0.048, 0.05, 0.018)), (x, y, z) => ({ mat: z > -0.004 && flat(Math.abs(x) - 0.062, y - 0.302) < 0.032 ? pink : coat, tone: 1 }));
  if (o.small) {
    for (const s of [-1, 1]) for (const dy of [-0.006, 0.006]) t.disc({ at: [s * 0.029, 0.252 + dy, 0.079], faces: [s * 0.2, 0.1, 1], r: 0.0105, mat: black, light: [1, 1, 0, 0] });
    t.disc({ at: [0, 0.232, 0.118], faces: [0, 0.2, 1], r: 0.013, mat: pink, light: [1, 0.8, 0, 0] });
  } else t.add(together(sphere(-0.031, 0.25, 0.068, 0.015), sphere(0.031, 0.25, 0.068, 0.015), sphere(0, 0.226, 0.116, 0.014)), black);
  t.add(together(ellipsoid(-0.036, 0.013, 0.03, 0.026, 0.016, 0.044), ellipsoid(0.036, 0.013, 0.03, 0.026, 0.016, 0.044)), pink);
  const s = o.tail ?? 1;
  if (s) t.add(together(capsule([0, 0.04, -0.06], [s * 0.05, 0.03, -0.14], 0.014), capsule([s * 0.05, 0.03, -0.14], [s * 0.13, 0.05, -0.17], 0.013), capsule([s * 0.13, 0.05, -0.17], [s * 0.17, 0.11, -0.17], 0.012)), pink);
  if (o.hat) t.add(cylinder(0, 0.312, 0, 0.04, 0.03), white).add(melted(0.02, sphere(-0.025, 0.37, 0, 0.038), sphere(0.028, 0.366, 0.01, 0.038), sphere(0, 0.385, -0.01, 0.038)), { mat: white, tone: 1.1 });
  if (o.cap !== undefined) t.add(cone(0, 0.33, -0.01, 0.062, 0.012, 0.06), (_x, y) => ({ mat: fract(y / 0.05) < 0.5 ? o.cap! : white, tone: 1 })).add(sphere(0, 0.4, -0.01, 0.022), white);
  return t;
}

/** An animal in two pieces, so that its head can turn: `head` is made around the neck, which is at `neck` on the body. */
export interface Animal {
  body: Thing;
  head: Thing;
  neck: Vec3;
}

/** Sets an animal down whose head turns to the pointer, up to `most` radians, and tilts a little by itself. Gives the part of its head. */
export function watching(scene: Scene, { body, head, neck }: Animal, at: Vec3, o: { yaw?: number; size?: number; most?: number; start?: number } = {}): number {
  const { yaw = 0, size = 1, most = 0.85, start = 0 } = o;
  const there = turning([0, 1, 0], yaw);
  const pivot = there(neck[0] * size, neck[1] * size, neck[2] * size).map((v, k) => v + at[k]) as Vec3;
  const front = there(0, 0, 1);
  const part = scene.part({ pivot, axis: front, swing: 0.07, beats: 3, start, watch: { front, most } });
  scene.put(body, at, { yaw, size });
  scene.put(head, pivot, { yaw, size, part });
  return part;
}

export interface CatOptions {
  coat: Colour;
  /** The second colour of its fur: stripes, socks, patches or a dark face. */
  marks?: Colour;
  pattern?: "plain" | "tabby" | "socks" | "patches" | "points";
  eyes?: Colour;
  nose?: Colour;
  whiskers?: Colour;
  /** `side` lies along x with its head on the left. */
  pose?: "sits" | "loaf" | "side" | "stands";
  /** Asleep: its eyes are shut. */
  asleep?: boolean;
}

/** A cat with a face, 0.72 tall when it sits. */
export function catOf(kit: Kit, { coat, marks = coat, pattern = "plain", eyes = "lit", nose, whiskers = "white", pose = "sits", asleep = false }: CatOptions): Animal {
  const [fur, mark, eye, black, white] = [kit.mat(coat), kit.mat(marks), kit.mat(eyes), kit.mat("black"), kit.mat(whiskers)];
  const pink = nose === undefined ? kit.mat("nose", { surface: "bloom", gain: 0.9, glow: 0.46, grain: 0.03 }) : kit.mat(nose);
  type Where = "head" | "body" | "paw" | "tail";
  const painted = (where: Where) => (x: number, y: number, z: number, _nx = 0, up = 0): { mat: number; tone: number } => {
    const plain = { mat: fur, tone: 1 + 0.12 * up };
    if (pattern === "tabby") {
      const along = where === "head" ? Math.abs(x) * 1.5 + 0.01 : where === "tail" ? y + x : pose === "side" || pose === "stands" ? x : y * 0.8 + z * 0.4;
      const striped = where === "head" ? y > 0.13 || (y > 0.02 && Math.abs(x) > 0.12) : where !== "paw";
      return striped && fract(along / (where === "head" ? 0.062 : 0.085)) < 0.36 ? { mat: mark, tone: plain.tone } : plain;
    }
    if (pattern === "socks") {
      const pale = where === "paw" || (where === "head" ? z > 0.03 && y < 0.05 + 0.05 * (1 - Math.abs(x) * 9) : where === "body" && pose === "sits" && z > 0.08 && Math.abs(x) < 0.07 + 0.1 * (0.36 - y) && y > 0.1);
      return pale ? { mat: mark, tone: plain.tone } : plain;
    }
    if (pattern === "patches") return noise(x * 6.5 + 3, y * 5.5 + (where === "head" ? 2.6 : 0), z * 5 + 1) > 0.05 ? { mat: mark, tone: plain.tone } : plain;
    if (pattern === "points") return where === "paw" || where === "tail" || (where === "head" && z > 0.1 && flat(x, y - 0.045) < 0.085) ? { mat: mark, tone: plain.tone } : plain;
    return plain;
  };
  // The head, 0.1 above the neck and a little in front of it.
  const [Y, Z] = [0.1, 0.045];
  const ear = (s: number) => tipped(shape((x, y, z) => Math.max(Math.abs(x - s * 0.1) + (y - Y - 0.09) * 0.52 - 0.066, Y + 0.04 - y, Math.abs(z - Z + 0.01) - 0.03) * 0.8, [s * 0.1, Y + 0.13, Z], 0.11), [s * 0.1, Y + 0.06, Z], [0, 0, 1], -s * 0.28);
  const face = painted("head");
  const head = new Thing()
    .add(melted(0.03, ellipsoid(0, Y, Z, 0.17, 0.146, 0.142), ellipsoid(0, Y - 0.052, Z + 0.1, 0.088, 0.06, 0.066)), (x, y, z, nx, ny) => face(x, y - Y + 0.05, z - Z, nx, ny))
    .add(together(ear(-1), ear(1)), (x, y, z) => (z > Z + 0.01 && y > Y + 0.09 && Math.abs(Math.abs(x) - 0.126) < 0.026 && y < Y + 0.2 ? { mat: pink, tone: 0.9 } : pattern === "points" || pattern === "patches" ? { mat: mark, tone: 1 } : { mat: fur, tone: 1.1 }))
    .add(ellipsoid(0, Y - 0.02, Z + 0.166, 0.021, 0.014, 0.012), pink, { shadow: false });
  const dot = (x: number, y: number, z: number, r: number, mat: number, faces: Vec3 = [0, 0.05, 1]) => head.disc({ at: [x, Y + y, Z + z], faces, r, mat, light: [1, 1, 0, 0] });
  for (const s of [-1, 1]) {
    if (asleep) for (let k = -3; k <= 3; k++) dot(s * 0.074 + k * 0.012, 0.006 + 0.0018 * k * k, 0.14 - 0.1 * Math.abs(s * 0.074 + k * 0.012) + 0.008, 0.0105, black);
    else {
      for (const [dx, dy, r] of [[0, 0, 0.036], [s * 0.022, 0.006, 0.028], [-s * 0.021, -0.003, 0.027]]) dot(s * 0.074 + dx, 0.024 + dy, 0.139 - 0.12 * Math.abs(dx), r, eye, [s * 0.25, 0.05, 1]);
      for (const dy of [-0.016, 0.004, 0.024]) dot(s * 0.071, 0.02 + dy, 0.155, 0.0145, black, [s * 0.2, 0, 1]);
    }
    for (const up of [0.24, -0.06]) for (let i = 0; i < 9; i++) dot(s * (0.078 + i * 0.0155), -0.052 + up * i * 0.0165, 0.148 - i * 0.006, 0.0065, white);
  }
  const body = new Thing();
  const [skin, paw, tail] = [painted("body"), painted("paw"), painted("tail")];
  const long = (r: number, ...way: Vec3[]) => melted(0.02, ...way.slice(1).map((to, i) => pole(way[i], to, r, r * 0.95)));
  if (pose === "sits") {
    body
      .add(melted(0.07, ellipsoid(0, 0.2, -0.03, 0.135, 0.2, 0.135), ellipsoid(-0.1, 0.09, 0.0, 0.075, 0.09, 0.125), ellipsoid(0.1, 0.09, 0.0, 0.075, 0.09, 0.125), ellipsoid(0, 0.33, 0.02, 0.095, 0.09, 0.085)), skin)
      .add(together(pole([-0.055, 0.25, 0.08], [-0.052, 0.04, 0.125], 0.042, 0.036), pole([0.055, 0.25, 0.08], [0.052, 0.04, 0.125], 0.042, 0.036), ellipsoid(-0.054, 0.032, 0.15, 0.042, 0.032, 0.054), ellipsoid(0.054, 0.032, 0.15, 0.042, 0.032, 0.054)), (x, y, z, nx, ny) => (y < 0.12 ? paw(x, y, z, nx, ny) : skin(x, y, z, nx, ny)))
      .add(long(0.036, [0.08, 0.045, -0.13], [0.2, 0.04, -0.05], [0.215, 0.04, 0.08], [0.14, 0.038, 0.18]), tail);
    return { body, head, neck: [0, 0.38, 0.03] };
  }
  if (pose === "loaf") {
    body
      .add(melted(0.06, ellipsoid(0, 0.125, -0.09, 0.185, 0.125, 0.25), ellipsoid(0, 0.17, 0.08, 0.12, 0.115, 0.1)), skin)
      .add(together(ellipsoid(-0.065, 0.035, 0.16, 0.05, 0.035, 0.055), ellipsoid(0.065, 0.035, 0.16, 0.05, 0.035, 0.055)), paw)
      .add(long(0.034, [0.09, 0.05, -0.3], [0.21, 0.04, -0.18], [0.23, 0.036, 0.02]), tail);
    return { body, head, neck: [0, 0.22, 0.11] };
  }
  if (pose === "side") {
    body
      .add(melted(0.07, ellipsoid(0.02, 0.12, -0.02, 0.3, 0.118, 0.13), ellipsoid(0.22, 0.12, 0.02, 0.13, 0.125, 0.13), ellipsoid(-0.24, 0.15, 0.02, 0.11, 0.11, 0.1)), skin)
      .add(together(long(0.034, [-0.2, 0.06, 0.09], [-0.17, 0.035, 0.2], [-0.16, 0.03, 0.26]), long(0.034, [-0.31, 0.06, 0.08], [-0.31, 0.035, 0.2], [-0.3, 0.03, 0.25]), long(0.036, [0.2, 0.05, 0.12], [0.1, 0.035, 0.18])), paw)
      .add(long(0.032, [0.33, 0.1, -0.02], [0.43, 0.04, 0.06], [0.47, -0.08, 0.13], [0.44, -0.2, 0.15]), tail);
    return { body, head, neck: [-0.27, 0.22, 0.05] };
  }
  body.add(melted(0.07, ellipsoid(0, 0.33, 0, 0.27, 0.115, 0.11), ellipsoid(0.2, 0.35, 0, 0.11, 0.12, 0.1), ellipsoid(-0.2, 0.33, 0, 0.12, 0.125, 0.11)), skin);
  for (const [x, z] of [[0.21, 0.06], [0.17, -0.06], [-0.19, 0.065], [-0.24, -0.06]]) body.add(melted(0.02, pole([x, 0.3, z], [x + 0.01, 0.05, z], 0.05, 0.034), ellipsoid(x + 0.03, 0.03, z + 0.01, 0.05, 0.03, 0.038)), (X, y, Z2, nx, ny) => (y < 0.12 ? paw(X, y, Z2, nx, ny) : skin(X, y, Z2, nx, ny)));
  body.add(long(0.032, [-0.29, 0.38, 0], [-0.38, 0.5, 0], [-0.4, 0.66, 0.01], [-0.34, 0.76, 0.02]), tail);
  return { body, head, neck: [0.27, 0.42, 0.04] };
}
