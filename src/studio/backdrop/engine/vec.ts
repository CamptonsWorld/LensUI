/** A little arithmetic with places and directions, for everything that stands in a world. */
import type { Vec3 } from "./color";

/** `a` and `k` times `b`. */
export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const long = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
export const unit = (v: Vec3): Vec3 => {
  const l = long(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** `v` turned around the line that runs along `axis`, by `angle` radians. */
export const around = (v: Vec3, axis: Vec3, angle: number): Vec3 => add(add(add([0, 0, 0], v, Math.cos(angle)), cross(axis, v), Math.sin(angle)), axis, dot(axis, v) * (1 - Math.cos(angle)));

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
/** The share of a way that is done after `dt` seconds. After one second, e to the minus `rate` of it is left. */
export const eased = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** From 0 to 1, slow at both ends. */
export const smooth = (t: number): number => clamp(t, 0, 1) ** 2 * (3 - 2 * clamp(t, 0, 1));
