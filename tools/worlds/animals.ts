/** Small animals to set down in a world. Each stands at (0, 0, 0) and faces +z, as in kit.ts. */
import type { Colour, Kit } from "./kit";
import { leaning } from "./extras";
import { Thing, type Scene } from "./sculpt";
import { capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, ring, shape, sphere, tipped, together, turning, uneven, type Shape, type Vec3 } from "./shapes";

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
  /** `side` lies along x with its head on the left, `stands` along x with it on the right. */
  pose?: "sits" | "loaf" | "side" | "stands";
  /** Asleep: its eyes are shut. */
  asleep?: boolean;
}

/** What a cat's fur looks like on a part of it. */
const furOf = (kit: Kit, { coat, marks = coat, pattern = "plain", pose = "sits" }: Pick<CatOptions, "coat" | "marks" | "pattern"> & { pose?: CatOptions["pose"] | "runs" }) => {
  const [fur, mark] = [kit.mat(coat), kit.mat(marks)];
  return (where: "head" | "body" | "paw" | "tail") => (x: number, y: number, z: number, _nx = 0, up = 0): { mat: number; tone: number } => {
    const plain = { mat: fur, tone: 1 + 0.12 * up };
    if (pattern === "tabby") {
      const along = where === "head" ? Math.abs(x) * 1.5 + 0.01 : where === "tail" ? y + x : pose === "runs" ? z : pose === "side" || pose === "stands" ? x : y * 0.8 + z * 0.4;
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
};

/** A cat with a face, 0.72 tall when it sits. */
export function catOf(kit: Kit, o: CatOptions): Animal {
  const { coat, marks = coat, pattern = "plain", eyes = "lit", nose, whiskers = "white", pose = "sits", asleep = false } = o;
  const [fur, mark, eye, black, white] = [kit.mat(coat), kit.mat(marks), kit.mat(eyes), kit.mat("black"), kit.mat(whiskers)];
  const pink = nose === undefined ? kit.mat("nose", { surface: "bloom", gain: 0.9, glow: 0.46, grain: 0.03 }) : kit.mat(nose);
  const painted = furOf(kit, o);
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

/** An animal in the pieces it runs with. All of them are made where it stands; its legs turn around their hips. */
export interface Runner extends Animal {
  front: Thing;
  hind: Thing;
  hips: { front: Vec3; hind: Vec3 };
  /** Half the width and the length of its shadow. */
  shade: [number, number];
}

/** A cat that sits while it stays, and as it runs. */
export function kittenOf(kit: Kit, o: Omit<CatOptions, "pose" | "asleep">): { rest: Animal; run: Runner } {
  const rest = catOf(kit, o);
  const fur = furOf(kit, { ...o, pose: "runs" });
  const back = 0.24;
  const body = new Thing()
    .add(melted(0.06, ellipsoid(0, back, 0, 0.1, 0.095, 0.21), ellipsoid(0, back + 0.02, 0.13, 0.105, 0.11, 0.1), ellipsoid(0, back + 0.01, -0.15, 0.11, 0.11, 0.11)), fur("body"))
    .add(melted(0.02, pole([0, back + 0.05, -0.23], [0, back + 0.13, -0.36], 0.036, 0.034), pole([0, back + 0.13, -0.36], [0, back + 0.27, -0.42], 0.034, 0.034), pole([0, back + 0.27, -0.42], [0, back + 0.39, -0.36], 0.034, 0.028)), fur("tail"));
  const leg = (z: number, thigh: number) => new Thing().add(together(...[-1, 1].map((s) => melted(0.02, pole([s * 0.06, back - 0.02, z], [s * 0.062, 0.04, z + 0.01], thigh, 0.03), ellipsoid(s * 0.062, 0.028, z + 0.028, 0.038, 0.028, 0.046)))), (x, y, z2, nx, ny) => (y < 0.1 ? fur("paw") : fur("body"))(x, y, z2, nx, ny));
  return { rest, run: { body, head: rest.head, neck: [0, back + 0.09, 0.2], front: leg(0.14, 0.042), hind: leg(-0.16, 0.055), hips: { front: [0, back - 0.02, 0.14], hind: [0, back - 0.02, -0.16] }, shade: [0.14, 0.26] } };
}

interface Looks {
  yaw?: number;
  size?: number;
  /** How far it leaps in one go, for its size. */
  leap?: number;
  start?: number;
  /** What its shadow looks like, when it doesn't walk on grass. */
  shadow?: Colour;
}

export interface RunsOptions extends Looks {
  /** Two corners of the ground it runs on, and how fast it is. */
  from: Vec3;
  to: Vec3;
  /** On a hill: how much higher the ground is for every unit to the right, and for every unit to the front. */
  slope?: [number, number];
  speed: number;
  /** Where it stops, seen from the pointer. */
  beside?: Vec3;
  /** Every so many seconds it goes somewhere by itself while nobody points. */
  strolls?: number;
  /** In a row of worlds it goes from one to the next. Every place of the row needs the same animal. */
  line?: true;
}

/** For an animal that runs after somebody else, `gap` behind. */
export interface TailsOptions extends Looks {
  after: { who: number; gap: number };
}

/** Sets an animal down that comes running to the pointer, or runs after somebody who does. With `rest` it looks like that while it stays. Gives its number, for its touches, and the parts of its body and its head. */
export function running(scene: Scene, kit: Kit, { body, head, neck, front, hind, hips, shade }: Runner, at: Vec3, o: (RunsOptions | TailsOptions) & { rest?: Animal }): { who: number; body: number; head: number } {
  const { yaw = 0, size = 1, leap = 0.95, start = 0, shadow } = o;
  const there = turning([0, 1, 0], yaw);
  const place = (p: Vec3) => there(p[0] * size, p[1] * size, p[2] * size).map((v, k) => v + at[k]) as Vec3;
  const [ahead, side] = [there(0, 0, 1), there(1, 0, 0)];
  const way = "after" in o ? { after: o.after } : { from: o.from, to: o.to, speed: o.speed, ...(o.slope && { slope: o.slope }), ...(o.beside && { beside: o.beside }), ...(o.strolls && { strolls: o.strolls }), ...(o.line && { line: o.line }) };
  const who = scene.follower({ home: at, front: ahead, ...way });
  const pace = (Math.PI * 2) / (leap * size);
  const legs = (when?: "goes") => {
    for (const [thing, hip, k] of [[front, hips.front, 0], [hind, hips.hind, 1]] as const) scene.put(thing, at, { yaw, size, part: scene.part({ pivot: place(hip), axis: side, swing: 0.8, start: k * 2.5, with: { who, pace, ...(when && { when }) } }) });
  };
  const looks = (from: Vec3, when?: "stays") => scene.part({ pivot: place(from), axis: side, swing: 0.05, beats: 3, start, watch: { front: ahead, most: 0.95 }, with: { who, ...(when && { when }) } });
  if (o.rest) {
    const runs = scene.part({ pivot: place(hips.hind), axis: side, swing: 0.13, start: 1.2, with: { who, when: "goes", pace } });
    scene.put(new Thing().with(body).with(head, neck).with(shadeOn(kit, ...shade, shadow)), at, { yaw, size, part: runs });
    legs("goes");
    const sits = scene.part({ pivot: at, with: { who, when: "stays" } });
    scene.put(new Thing().with(o.rest.body).with(shadeOn(kit, 0.2, 0.2, shadow)), at, { yaw, size, part: sits });
    const turns = looks(o.rest.neck, "stays");
    scene.put(o.rest.head, place(o.rest.neck), { yaw, size, part: turns });
    return { who, body: sits, head: turns };
  }
  // It wags with its whole back, and its shadow lies under it.
  const whole = scene.part({ pivot: place(hips.front), swing: 0.09, beats: 34 + (scene.followers.length % 3) * 3, start, with: { who } });
  scene.put(new Thing().with(body).with(shadeOn(kit, ...shade, shadow)), at, { yaw, size, part: whole });
  const nod = looks(neck);
  scene.put(head, place(neck), { yaw, size, part: nod });
  legs();
  return { who, body: whole, head: nod };
}

/** A shadow on the ground for something that walks about: it is darker there, whatever the ground is. */
export function shadeOn(kit: Kit, wide: number, long: number, mat: Colour = kit.mat("shade", { surface: "grass", gain: 0.42, grain: 0, soft: true })): Thing {
  const t = new Thing();
  const step = 0.034;
  for (let x = -wide; x <= wide; x += step) for (let z = -long; z <= long; z += step) if (flat(x / wide, z / long) < 1) t.disc({ at: [x, 0.012, z], faces: [0, 1, 0], r: 0.026, mat: kit.mat(mat), light: [0.9, 0.7, 0.2, 0.2] });
  return t;
}

export interface DogOptions {
  coat: Colour;
  /** The second colour of its fur: a white front, black spots, or a dark saddle. */
  marks?: Colour;
  pattern?: "plain" | "bib" | "spots" | "saddle";
  ears?: "up" | "down";
  tail?: "curl" | "flag" | "stub" | "puff";
  /** How long its legs are (0.2 is usual), and how long it is itself, times the usual. */
  legs?: number;
  long?: number;
  /** Curls all over, clipped as a poodle's. */
  curls?: boolean;
  collar?: Colour;
}

/** A dog with a face, about 0.65 tall. It stands. */
export function dogOf(kit: Kit, o: DogOptions): Runner {
  const { coat, marks = coat, pattern = "plain", ears = "down", tail = "flag", legs = 0.2, long = 1, curls = false, collar = "cloth" } = o;
  const [fur, mark, black, white] = [kit.mat(coat), kit.mat(marks), kit.mat("black"), kit.mat("white")];
  const tongue = kit.mat("nose", { surface: "bloom", gain: 0.9, glow: 0.46, grain: 0.03 });
  const back = legs + 0.1;
  const [chest, rump] = [0.14 * long, -0.16 * long];
  type Where = "head" | "body" | "leg";
  const painted = (where: Where) => (x: number, y: number, z: number, _nx = 0, up = 0): { mat: number; tone: number } => {
    const plain = { mat: fur, tone: 1 + 0.12 * up };
    const other = { mat: mark, tone: plain.tone };
    if (pattern === "bib") {
      if (where === "head") return (z > 0.1 && y < 0.1 + 0.02 * Math.cos(x * 30)) || (Math.abs(x) < 0.024 && z > 0 && y < 0.2) ? other : plain;
      return where === "leg" ? (y < 0.1 ? other : plain) : z > chest + 0.045 || y < back - 0.05 ? other : plain;
    }
    if (pattern === "spots") return noise(x * 17 + 3, y * 15, z * 15 + (where === "head" ? 4 : 0)) > (where === "head" ? 0.42 : 0.3) ? other : plain;
    if (pattern === "saddle") return where === "body" && y > back + 0.02 + 0.02 * Math.sin(z * 20) ? other : where === "head" && y > 0.14 && z < 0.12 ? other : plain;
    return plain;
  };
  const curly = (s: Shape): Shape => (curls ? uneven(s, 0.022, 13) : s);
  const face = painted("head");
  const head = new Thing()
    .add(curly(melted(0.03, ellipsoid(0, 0.11, 0.03, 0.142, 0.13, 0.13), ellipsoid(0, 0.066, 0.17, 0.066, 0.052, 0.088))), face)
    .add(ellipsoid(0, 0.1, 0.262, 0.03, 0.022, 0.02), black, { shadow: false })
    .add(ellipsoid(0, 0.008, 0.2, 0.027, 0.014, 0.042), tongue, { shadow: false });
  for (const s of [-1, 1]) {
    head.add(sphere(s * 0.064, 0.137, 0.143, 0.022), black, { shadow: false }).disc({ at: [s * 0.058, 0.147, 0.167], faces: [s * 0.2, 0.3, 1], r: 0.0095, mat: white, light: [1, 1, 0, 0] });
    if (ears === "up") head.add(tipped(shape((x, y, z) => Math.max(Math.abs(x - s * 0.09) + (y - 0.2) * 0.42 - 0.066, 0.14 - y, Math.abs(z - 0.01) - 0.026) * 0.82, [s * 0.09, 0.26, 0.01], 0.14), [s * 0.09, 0.18, 0], [0, 0, 1], -s * 0.2), (x, y, z) => (z > 0.026 && y > 0.17 && Math.abs(Math.abs(x) - 0.11) < 0.03 && y < 0.32 ? { mat: tongue, tone: 0.86 } : { mat: fur, tone: 1.06 }));
    else head.add(curls ? uneven(sphere(s * 0.165, 0.08, 0.01, 0.075), 0.022, 13) : tipped(ellipsoid(s * 0.15, 0.085, 0.015, 0.03, 0.1, 0.058), [s * 0.13, 0.17, 0], [0, 0, 1], s * 0.24), pattern === "spots" || pattern === "saddle" ? { mat: mark, tone: 1 } : { mat: fur, tone: 0.84 });
  }
  if (curls) head.add(uneven(sphere(0, 0.255, 0.01, 0.105), 0.024, 13), { mat: fur, tone: 1.06 });

  const skin = painted("body");
  const body = new Thing()
    .add(curly(melted(0.06, ellipsoid(0, back, 0, 0.1, 0.1, 0.24 * long), ellipsoid(0, back + 0.02, chest, curls ? 0.15 : 0.118, curls ? 0.15 : 0.128, 0.115), ellipsoid(0, back + 0.005, rump, 0.11, 0.112, 0.11), pole([0, back + 0.05, chest + 0.03], [0, back + 0.17, chest + 0.09], 0.092, 0.075))), skin)
    .add(tipped(ring(0, back + 0.15, chest + 0.075, 0.082, 0.02), [0, back + 0.15, chest + 0.075], [1, 0, 0], 0.5), kit.mat(collar), { shadow: false })
    .add(sphere(0, back + 0.1, chest + 0.165, 0.022), kit.mat("brass"), { shadow: false });
  const end = [0, back + 0.06, rump - 0.08] as Vec3;
  const wags = { curl: [[0, 0.1, -0.05], [0, 0.2, -0.01], [0.02, 0.2, 0.08], [0.03, 0.13, 0.09]], flag: [[0, 0.08, -0.07], [0, 0.2, -0.13], [0, 0.29, -0.11]], stub: [[0, 0.05, -0.04]], puff: [[0, 0.09, -0.05], [0, 0.17, -0.07]] }[tail].map(([x, y, z]) => [x, y + end[1], z + end[2]] as Vec3);
  const thick = tail === "curl" ? 0.04 : tail === "stub" ? 0.045 : 0.026;
  body.add(melted(0.02, ...wags.map((to, i) => pole(i ? wags[i - 1] : end, to, thick, thick * 0.8))), (_x, y) => (pattern === "bib" && y > end[1] + 0.13 ? { mat: mark, tone: 1.05 } : pattern === "saddle" ? { mat: mark, tone: 1 } : { mat: fur, tone: 1.02 }));
  if (tail === "puff") body.add(uneven(sphere(0, end[1] + 0.21, end[2] - 0.08, 0.075), 0.022, 13), { mat: fur, tone: 1.06 });

  const leg = (z: number, thigh: number) => {
    const t = new Thing();
    for (const s of [-1, 1]) {
      t.add(melted(0.025, pole([s * 0.068, back - 0.02, z], [s * 0.07, 0.045, z + 0.005], thigh, 0.032), ellipsoid(s * 0.07, 0.03, z + 0.025, 0.042, 0.03, 0.054)), painted("leg"));
      if (curls) t.add(uneven(sphere(s * 0.07, 0.085, z, 0.06), 0.018, 14), { mat: fur, tone: 1.04 });
    }
    return t;
  };
  return { body, head, neck: [0, back + 0.17, chest + 0.09], front: leg(chest, 0.046), hind: leg(rump, 0.062), hips: { front: [0, back - 0.02, chest], hind: [0, back - 0.02, rump] }, shade: [0.14, 0.3 * long] };
}

export interface CowOptions {
  coat: Colour;
  patches: Colour;
  /** Its nose, its udder and the inside of its ears. */
  pink: Colour;
  /** A calf has none. */
  horns?: Colour;
  bell?: Colour;
  /** Another number gives it other patches. */
  seed?: number;
}

/** A cow, 0.62 tall and 0.62 long, in separate pieces so that it can run. For a cow that stays put, pass it to `stands`. */
export function cowOf(kit: Kit, o: CowOptions): Runner {
  const { seed = 0 } = o;
  const [fur, patch, pink, black] = [kit.mat(o.coat), kit.mat(o.patches), kit.mat(o.pink), kit.mat("black")];
  const back = 0.31;
  const skin = (x: number, y: number, z: number, _nx = 0, up = 0) => ({ mat: noise(x * 6.4 + seed * 3.7, y * 6.4, z * 6.4 + seed) > 0.17 ? patch : fur, tone: 1 + 0.08 * up });
  const body = new Thing()
    .add(melted(0.08, ellipsoid(0, back, -0.05, 0.158, 0.138, 0.23), ellipsoid(0, back + 0.02, 0.15, 0.132, 0.135, 0.115), pole([0, back + 0.05, 0.18], [0, back + 0.13, 0.26], 0.085, 0.072)), skin)
    .add(melted(0.02, ellipsoid(0, back - 0.14, -0.1, 0.072, 0.045, 0.075), ...[-1, 1].map((s) => pole([s * 0.035, back - 0.16, -0.08], [s * 0.037, back - 0.205, -0.08], 0.016))), pink)
    .add(together(pole([0, back + 0.09, -0.27], [0.03, back - 0.03, -0.32], 0.015), pole([0.03, back - 0.03, -0.32], [0.045, back - 0.13, -0.31], 0.014)), fur)
    .add(ellipsoid(0.048, back - 0.17, -0.31, 0.028, 0.045, 0.028), patch);
  if (o.bell !== undefined) body.add(cone(0, back - 0.02, 0.29, 0.042, 0.024, 0.032), kit.mat(o.bell), { shadow: false });
  // Its head, 0.07 above the neck, with a wide pink nose.
  const head = new Thing()
    .add(melted(0.03, ellipsoid(0, 0.075, 0.04, 0.1, 0.105, 0.105), ellipsoid(0, 0.02, 0.135, 0.082, 0.062, 0.065)), (x, y, z) => (z > 0.125 && y < 0.07 ? { mat: pink, tone: 1 } : { mat: x * (seed % 2 ? -1 : 1) > 0.022 && y > 0.05 ? patch : fur, tone: 1.03 }));
  for (const s of [-1, 1]) {
    head.add(tipped(ellipsoid(s * 0.15, 0.115, 0.0, 0.058, 0.03, 0.02), [s * 0.1, 0.12, 0], [0, 0, 1], -s * 0.2), (_x, y, z) => ({ mat: z > 0.008 && y < 0.125 ? pink : fur, tone: 0.95 }));
    if (o.horns !== undefined) head.add(melted(0.01, pole([s * 0.05, 0.16, 0.01], [s * 0.095, 0.19, 0.01], 0.021, 0.018), pole([s * 0.095, 0.19, 0.01], [s * 0.098, 0.235, 0.02], 0.018, 0.01)), { mat: kit.mat(o.horns), tone: 1.05 });
    // Its eyes are light around the dark, so that they show on a patch too.
    for (const [dx, dy, r, mat, z] of [[0, 0, 0.026, fur, 0.142], [0.002, -0.006, 0.0155, black, 0.15], [0.002, 0.006, 0.0155, black, 0.15]]) head.disc({ at: [s * (0.056 - dx), 0.1 + dy, z], faces: [s * 0.3, 0.1, 1], r, mat, light: [1, 0.9, 0, 0] });
    head.disc({ at: [s * 0.032, 0.036, 0.2], faces: [s * 0.2, 0.1, 1], r: 0.0135, mat: black, light: [1, 0.9, 0, 0] });
  }
  const leg = (z: number, thigh: number) =>
    new Thing().add(together(...[-1, 1].map((s) => pole([s * 0.088, back - 0.05, z], [s * 0.088, 0.035, z], thigh, 0.038))), (x, y, Z) => (y < 0.052 ? { mat: black, tone: 1.3 } : skin(x + 0.3, y, Z)));
  return { body, head, neck: [0, back + 0.13, 0.25], front: leg(0.14, 0.05), hind: leg(-0.17, 0.058), hips: { front: [0, back - 0.05, 0.14], hind: [0, back - 0.05, -0.17] }, shade: [0.17, 0.32] };
}

/** Turns a runner into a standing animal: its front and hind legs become part of its body. */
export const stands = ({ body, head, neck, front, hind }: Runner): Animal => ({ body: new Thing().with(body).with(front).with(hind), head, neck });
