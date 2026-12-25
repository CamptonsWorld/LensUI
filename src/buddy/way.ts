// Lens Buddy: where the desktop's Buddy is on its way somewhere. Lens Core moves its window and says which
// legs the way has and when they began (src-tauri/src/buddy/way.rs). This is the same arithmetic, so its
// page knows how far it has got without asking, and gait.ts can set its feet by that. One list of
// examples holds the two together (src/__tests__/fixtures/buddyWays.json).
import { clamp } from "./spring";

export type LegKind = "wait" | "feet" | "leap" | "seat";

/** One part of a way, in seconds and px of the screen. */
export interface Leg {
  kind: LegKind;
  secs: number;
  /** How far to the right it goes, and how far down. */
  dx: number;
  dy: number;
  /** On its feet: how long it takes to get going, and to come to a stop. In a leap `up` is how long it gathers itself first. */
  up: number;
  down: number;
  /** In a leap: the highest it goes above where it takes off. */
  top: number;
  /** How large it is on that screen: its scale times how big the person has it. */
  px: number;
}

/** A way it is on, as Lens Core tells it. */
export interface Way {
  /** When it began, in ms of the clock. */
  at: number;
  legs: readonly Leg[];
}

/** How much of a leg on its feet is behind it: faster and faster, then steadily, and slower and slower at the end. */
export function gone({ secs, up, down }: Pick<Leg, "secs" | "up" | "down">, at: number): number {
  const steady = secs - (up + down) / 2, t = clamp(at, 0, secs);
  if (t < up) return (t * t) / (2 * up * steady);
  if (t < secs - down) return (t - up / 2) / steady;
  return down > 0 ? 1 - (secs - t) ** 2 / (2 * down * steady) : 1;
}

/** And how fast it goes at that moment, in legs a second. */
export function goes({ secs, up, down }: Pick<Leg, "secs" | "up" | "down">, t: number): number {
  if (t <= 0 || t >= secs) return (t <= 0 && !up) || (t >= secs && !down) ? 1 / (secs - (up + down) / 2) : 0;
  return Math.min(1, up ? t / up : 1, down ? (secs - t) / down : 1) / (secs - (up + down) / 2);
}

/** How far it has got `t` seconds into a leg: to the right, and down. */
export function moved(leg: Leg, t: number): { x: number; y: number } {
  if (leg.kind === "feet") {
    const k = gone(leg, t);
    return { x: leg.dx * k, y: leg.dy * k };
  }
  if (leg.kind === "leap") {
    // The parabola that is `top` high and ends `dy` further down.
    const q = clamp((t - leg.up) / (leg.secs - leg.up), 0, 1), rise = Math.sqrt(leg.top), z = rise + Math.sqrt(Math.max(leg.top + leg.dy, 0));
    return { x: leg.dx * q, y: -(z * q * (2 * rise - z * q)) };
  }
  const q = clamp(t / leg.secs, 0, 1);
  return { x: 0, y: leg.kind === "seat" ? leg.dy * q * q * (3 - 2 * q) : 0 };
}

/** Which leg it is on `t` seconds into the way, and how far into that. The last one, and past its end, when it is there. */
export function legAt(legs: readonly Leg[], t: number): { i: number; t: number } {
  let left = t;
  for (let i = 0; i < legs.length - 1; i++) {
    if (left < legs[i].secs) return { i, t: left };
    left -= legs[i].secs;
  }
  return { i: legs.length - 1, t: left };
}

/** Seconds for all of them. */
export const longOf = (legs: readonly Leg[]): number => legs.reduce((all, l) => all + l.secs, 0);
