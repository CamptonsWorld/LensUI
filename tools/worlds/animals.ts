/** Small animals to set down in a world. Each stands at (0, 0, 0) and faces +z, as in kit.ts. */
import type { Colour, Kit } from "./kit";
import { leaning } from "./extras";
import { Thing, type Scene } from "./sculpt";
import { capsule, cone, ellipsoid, melted, shape, sphere, together, type Vec3 } from "./shapes";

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
