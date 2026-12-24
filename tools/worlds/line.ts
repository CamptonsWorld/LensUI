/**
 * A line that runs across several screens (docs/plans/splat-worlds.md, "Across your screens").
 *
 * Each place on it is a world of its own. All places on a line have the same camera and the same sky, and
 * are flat where they begin and end, so any of them fits next to any other. What passes through them is
 * the same too: the trains of the railway (railway.ts), the whale and the submarine (sea-floor.ts).
 */
import type { Paint, Scene } from "./sculpt";
import { noise, shape } from "./shapes";

/** Half of a place from end to end, and its back and front edge. */
export const LINE = { half: 5.8, back: -1.9, front: 1.5 } as const;

/** The camera of a line, `pitch` looking down on it. Every place shows as much of itself as the next. */
export function stage(scene: Scene, pitch: number): void {
  scene.view = { yaw: 0, pitch, distance: 17, target: [0, 0.32, 0] };
  scene.shows = { below: 1.3, above: 1.9 };
  scene.turn = 0.16;
}

export interface LandOptions {
  /** How high the land is. */
  hill?: (x: number, z: number) => number;
  /** How far down its front goes. At both ends of a place that is half a unit, so that it fits the next one. */
  deep?: (x: number) => number;
  /** What is taken out of it: below 0 there is nothing. */
  cut?: (x: number, y: number, z: number) => number;
  /** `up` is 1 where it faces the sky, `below` how far a point lies under the top. */
  paint: (x: number, y: number, z: number, up: number, below: number) => Paint | null;
}

/** The land of a place: a long block, open at the front. Gives back how high it is. */
export function land(scene: Scene, { hill = () => 0, deep = () => 0.5, cut = () => 9, paint }: LandOptions): (x: number, z: number) => number {
  const { half, back, front } = LINE;
  const middle = (back + front) / 2;
  scene.add(
    shape(
      (x, y, z) => Math.max(Math.abs(x) - half, (Math.abs(z - middle) - (front - back) / 2), (y - hill(x, z)) * 0.55, (-deep(x) - 0.08 * noise(x * 1.6, 0, z * 1.6) - y) * 0.8, -cut(x, y, z)),
      [0, 0, middle],
      half + 2
    ),
    (x, y, z, _nx, up) => paint(x, y, z, up, hill(x, z) - y)
  );
  return hill;
}
