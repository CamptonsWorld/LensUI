/** Small animals to set down in a world. Each stands at (0, 0, 0) and faces +z, as in kit.ts. */
import type { Colour, Kit } from "./kit";
import { leaning } from "./extras";
import { Thing, type Scene } from "./sculpt";
import { capsule, cone, cylinder, ellipsoid, flat, fract, melted, noise, pole, shape, sphere, together, type Vec3 } from "./shapes";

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
