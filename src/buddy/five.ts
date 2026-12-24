// Lens Buddy: high five, fist bump and down low. It holds up a hand and waits for yours. Met, its hand flies
// back and it grins. Left hanging, it looks at its hand and takes it down. Pure, like its other moves.
import { TURN, armRound, between, handAt, tilt, withHand, type ArmTo } from "./arms";
import { DEG, mix, smooth } from "./spring";
import { noDelta, type PoseDelta } from "./types";

export const FIVES = ["highFive", "fistBump", "downLow"] as const;
export type Five = (typeof FIVES)[number];
export const isFive = (id: string): id is Five => (FIVES as readonly string[]).includes(id);

/** Its hand is up after this long, and it holds it there for yours this long. */
export const UP_S = 0.45;
export const WAITS_S = 9;
/** In a picture, or in the middle of a row of moves, nobody waits: the hands meet this long after it begins. */
export const MEETS_S = 0.8;
/** From the moment they meet until its arm hangs again, and from when it gives up. */
export const AFTER_S = 1.5;
export const GIVES_UP_S = 2.1;

/** Beside its head, palm to you. A fist held out to the side. And low, with the palm up. */
const HELD: Record<Five, ArmTo> = {
  highFive: handAt(0.53, -0.3, 0.24, "out", [0.1, -1, 0], [0, 0, 1]),
  fistBump: handAt(0.46, 0.15, 0.46, "out", [0.6, -0.12, 1], [-0.9, 0, 0.55]),
  downLow: handAt(0.36, 0.5, 0.45, "in", [0.35, 0, 1], [-0.2, -1, 0.1]),
};
/** Where the push of your hand sends it. */
const PUSHED: Record<Exclude<Five, "downLow">, ArmTo> = {
  highFive: handAt(0.6, -0.26, -0.04, "out", [0.2, -1, -0.35], [0, -0.2, 1]),
  fistBump: handAt(0.44, 0.24, 0.24, [1, 0.5, -0.4], [0.6, -0.12, 1], [-0.9, 0, 0.55]),
};
/** Too slow: it is by its head by the time yours is there, and goes back over it. */
const AWAY = withHand({ arm: 2.05, fore: 1.72 }, [-0.7, -0.6, 0.1], [-0.5, 0.6, 0.5]), OVER_HEAD = withHand({ arm: 2.35, fore: 1.75 }, [-0.9, -0.3, -0.3], [-0.3, 0.9, 0.2]);
/** How far it turns to its side to hold that out. */
const TURNED: Record<Five, number> = { highFive: 0, fistBump: 0.5, downLow: 0.45 };

/**
 * `t` seconds after it began. `met` is how long ago the hands met, and `over` how long ago it gave up, or
 * null. While it waits its hand comes a little towards you now and then, unless it is to keep `still`.
 */
export function fiving(five: Five, t: number, met: number | null, over: number | null = null, still = false): PoseDelta {
  const d = noDelta();
  if (t <= 0 || (met ?? 0) >= AFTER_S || (over ?? 0) >= GIVES_UP_S) return d;
  const hit = met ?? -1, left = over ?? -1, slow = five === "downLow" && hit >= 0;
  // Down again: soon after the hands have met, and later for a hand that nobody came for, or that has got away.
  const down = hit >= 0 ? smooth(slow ? 0.95 : 0.6, AFTER_S - 0.05, hit) : smooth(0.95, GIVES_UP_S - 0.1, left);
  const e = smooth(0, UP_S, t) * (1 - down), waits = hit < 0 && left < 0 ? smooth(UP_S, UP_S + 0.4, t) : 0;
  const asks = still ? 0 : waits * Math.max(0, Math.sin((TURN * (t - UP_S)) / 1.9)) ** 3;
  // The push: there at once, and out of it slowly.
  const push = hit >= 0 && !slow ? smooth(0, 0.07, hit) * (1 - smooth(0.16, 0.6, hit)) : 0;

  let to: ArmTo = HELD[five];
  if (five === "downLow") to = slow ? between(between(to, AWAY, smooth(0, 0.16, hit)), OVER_HEAD, smooth(0.3, 0.75, hit)) : to;
  else to = between(to, PUSHED[five], push - 0.12 * asks);
  armRound(d, "R", to, e);
  d.stiff = 0.8 * e;
  // Quick when they meet, or it would be long over before the arm is there.
  d.brisk = hit >= 0 ? 1 - smooth(0.25, 0.5, hit) : 0;
  if (five === "fistBump") d.curlR = smooth(0.05, 0.3, t) * (1 - smooth(0.5, 1, down));
  d.turn = TURNED[five] * e * (slow ? 1 - smooth(0, 0.3, hit) : 1);
  // Its face stays with you.
  d.yaw = -0.85 * d.turn;
  tilt(d, (five === "highFive" ? 0.018 : 0) * e);
  d.sway = (five === "highFive" ? -0.012 : 0.01) * e - 0.03 * push;
  d.lift = 0.01 * e + 0.012 * asks;
  d.pitch = (3 * asks + 5 * push) * DEG;
  d.roll = -3 * DEG * e * (five === "highFive" ? 1 : 0.4);

  if (hit >= 0) {
    const glad = smooth(0, 0.12, hit) * (1 - down);
    d.smile = Math.max(0.5, glad) * (1 - down);
    d.squint = 0.45 * smooth(0.05, 0.25, hit) * (1 - down);
    d.glow = 0.7 * push + 0.25 * glad;
    d.energy = 0.6 * glad;
    if (slow) {
      // It is very pleased with itself.
      d.blinkR = smooth(0.35, 0.45, hit) * (1 - smooth(0.7, 0.82, hit));
      d.roll = 7 * DEG * glad;
      d.squint = 0.25 * glad;
    }
    return d;
  }
  // Nobody there: a look at the hand, and back.
  const sees = left >= 0 ? smooth(0.05, 0.3, left) * (1 - smooth(0.85, 1.2, left)) : 0;
  d.smile = 0.6 * e * (left >= 0 ? 1 - smooth(0, 0.3, left) : 1);
  d.wide = 0.1 * waits;
  d.glow = 0.12 * e;
  if (sees) {
    d.look = { x: 0.9, y: five === "highFive" ? 0.35 : -0.3 };
    d.lookWeight = sees;
    d.pitch -= mix(0, 4 * DEG, sees);
  }
  if (left >= 0) d.lift -= 0.012 * smooth(0.8, 1.2, left) * (1 - smooth(1.5, GIVES_UP_S, left));
  return d;
}

/** The same by itself, from start to end: nobody is waited for. */
export const FIVE_S = MEETS_S + AFTER_S;
export const fivingAlone = (five: Five, t: number): PoseDelta => fiving(five, t, t < MEETS_S ? null : t - MEETS_S);
