// Lens Buddy: small maths the engine is built from. Pure, no DOM.

export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 0 below `a`, 1 above `b`, eased in between. */
export function smooth(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Rises over `rise` seconds, holds, and falls over the last `fall` seconds of a clip `length` long.
 * 0 outside the clip, so layered clips never leave a residue.
 */
export function swell(t: number, length: number, rise: number, fall: number): number {
  if (t <= 0 || t >= length) return 0;
  return Math.min(smooth(0, rise, t), smooth(0, fall, length - t));
}

/** One lid closing and opening: shut by 38 % of `length`, then a slower opening. */
export function lid(t: number, at: number, length: number): number {
  const u = (t - at) / length;
  if (u <= 0 || u >= 1) return 0;
  return u < 0.38 ? smooth(0, 0.38, u) : smooth(0, 0.62, 1 - u);
}

/**
 * A critically damped spring, solved exactly for a step of any length, so it is stable at 15 fps and at
 * 240 fps and settles without ringing. `omega` is how quick it is (higher reaches the target sooner).
 */
export class Spring {
  velocity = 0;
  constructor(public value = 0) {}

  step(target: number, dt: number, omega: number): number {
    if (dt <= 0) return this.value;
    const x = this.value - target;
    const c = this.velocity + omega * x;
    const e = Math.exp(-omega * dt);
    this.value = target + (x + c * dt) * e;
    this.velocity = (c - omega * (x + c * dt)) * e;
    return this.value;
  }

  /** Jump to a value and stop. */
  set(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}

/** A small seeded generator (mulberry32), so the Buddy's idle life can be replayed in tests. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
