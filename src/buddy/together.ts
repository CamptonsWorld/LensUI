// Lens Buddy: what it does together with the person. It breathes at a pace they can follow, floating
// with its legs crossed, goes through a few stretches with them, or looks away from the screen for as
// long as they should. Each is a plan: a row of steps with what to say, for how long, and what its body
// does. Pure: the pose is a function of the step and the time in it, so the voice, the words in its
// bubble and its body all go by one clock (talk/together.ts).
import { HANGING, HIP, OVER, TURN, arm, handAt, reach, tilt, withHand, type ArmTo } from "./arms";
import { floating } from "./bigMoves";
import { AHEAD } from "./render/body";
import { DEG, mix, smooth } from "./spring";
import { addDelta, noDelta, type PoseDelta } from "./types";

export type TogetherKind = "breathe" | "stretch" | "eyes";

/** What its body does, `t` seconds into a step of `seconds`. */
type Body = (d: PoseDelta, t: number, seconds: number) => void;

export interface Step {
  /** What to do, in a few words. */
  say: string;
  /** How, in one line more. */
  how: string;
  /** What is said aloud as it begins. "" for nothing. */
  aloud: string;
  seconds: number;
  /** What its body does, but for breathing, and the moment that shows that best, for someone who has animation off. */
  pose?: Body;
  best?: number;
  /** How full of air it is at the end of the step, 0…1, where breathing is all there is to it. */
  air?: number;
}

export interface Plan {
  kind: TogetherKind;
  /** What it says before the first step, and after the last. */
  open: string;
  close: string;
  steps: readonly Step[];
}

/** How long steps take together, in seconds. */
export const lengthOf = (steps: readonly Step[]): number => steps.reduce((all, s) => all + s.seconds, 0);

const BOTH = ["L", "R"] as const;
type Side = (typeof BOTH)[number];

// ── Breathing ───────────────────────────────────────────────────────────────────────────────────

/** From one end of a breath to the other: slow to begin and slow to end, as breathing is. */
export const airAt = (from: number, to: number, t: number, seconds: number): number => mix(from, to, 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t / seconds))));

// ── Stretches ────────────────────────────────────────────────────────────────────────────────────

/** Up as far as they go. */
const UP = withHand({ arm: 2.98, fore: 0.06 }, [-0.05, -1, 0], [-0.3, 0, 0.95]);
/** Behind its head, elbows wide. */
const BEHIND = handAt(0.09, -0.2, -0.14, [1, -0.15, -0.1], [-0.9, -0.2, 0], [0, 0, 1]);
/** Straight out in front, with the fingers up, as if to say stop, and down. */
const STOPS = withHand({ arm: 0.1, armOn: 1.5, fore: -0.05, foreOn: 0 }, [0, -1, 0.1], [0, 0.1, 1]);
const DROPS = withHand({ arm: 0.1, armOn: 1.5, fore: -0.05, foreOn: 0 }, [0, 1, 0.1], [0, 0.1, -1]);
const BROW = reach(0.17, -0.2, AHEAD, "out");
const LOOSE: ArmTo = { arm: 0.42, armOn: 0.25, fore: 0.1, foreOn: 0.35 };

/** Breathing on through a stretch: a little taller, and back, every five seconds. */
const easy = (t: number): number => 0.5 - 0.5 * Math.cos((TURN * t) / 5);
const other = (side: Side): Side => (side === "L" ? "R" : "L");
/** −1 for the left of the screen, which is the person's left too: it is their mirror. */
const way = (side: Side): number => (side === "L" ? -1 : 1);

const reaching: Body = (d, t) => {
  for (const side of BOTH) arm(d, side, UP, 1);
  const k = easy(t);
  d.hop = 0.012 + 0.03 * k;
  d.toeL = d.toeR = -0.4 * k;
  d.lift = 0.012 * k;
  d.pitch = 9 * DEG;
  d.squint = 0.35;
  d.smile = 0.3;
};
const leaning = (to: Side): Body => (d, t) => {
  const k = way(to) * (0.86 + 0.14 * easy(t));
  arm(d, other(to), OVER, 1);
  arm(d, to, HIP, 1);
  d[`curl${to}`] = 0.8;
  d.sway = 0.085 * k;
  d.hips = -0.075 * k;
  d.roll = -13 * DEG * k;
  tilt(d, -0.04 * k);
  d.squint = 0.3;
  d.smile = 0.3;
};
const earTo = (to: Side): Body => (d, t) => {
  const k = way(to) * (0.88 + 0.12 * easy(t));
  d.roll = -23 * DEG * k;
  d.yaw = 4 * DEG * k;
  // The shoulder it comes away from stays down.
  tilt(d, -0.03 * k);
  d.blinkL = d.blinkR = 1;
  d.smile = 0.3;
};
const lookingTo = (to: Side): Body => (d, t) => {
  const k = way(to) * (0.9 + 0.1 * easy(t));
  d.look = { x: 0.95 * way(to), y: 0 };
  d.lookWeight = 1;
  d.yaw = 24 * DEG * k;
  d.pitch = 2 * DEG;
};
/** Once round takes the shoulders this long. */
const ROLL_S = 2.4;
const rolling: Body = (d, t) => {
  // Forwards, up, back and down: from the front that is up quickly and down slowly, the arms going back as they come down.
  const u = (TURN * t) / ROLL_S, up = Math.sin(u), back = -Math.cos(u);
  for (const side of BOTH) {
    d[`shrug${side}`] = 0.012 + 0.05 * up;
    arm(d, side, { arm: HANGING.arm + 0.08 + 0.05 * back, armOn: -0.16 * back, fore: HANGING.fore + 0.12, foreOn: 0.2 }, 1);
  }
  d.lift = 0.008 * back;
  d.pitch = 3 * back * DEG;
  d.blinkL = d.blinkR = 0.15;
  d.smile = 0.3;
};
const opening: Body = (d, t) => {
  for (const side of BOTH) arm(d, side, BEHIND, 1);
  d.pitch = (6 + 3 * easy(t)) * DEG;
  d.lift = 0.012 * easy(t);
  d.shrugL = d.shrugR = 0.01 * easy(t);
  d.smile = 0.35;
};
const wrists = (to: ArmTo): Body => (d, t) => {
  for (const side of BOTH) arm(d, side, to, 1);
  // A little to the side, or both arms point straight at you and there is nothing to see.
  d.turn = 0.75;
  d.look = { x: 0.2, y: -0.15 };
  d.lookWeight = 0.8;
  d.stiff = 0.5;
  d.lift = 0.006 * easy(t);
};
/** Up on its toes and down again. */
const HEEL_S = 2.8;
const heels: Body = (d, t) => {
  const k = smooth(0.05, 0.95, 0.5 - 0.5 * Math.cos((TURN * t) / HEEL_S));
  d.hop = 0.075 * k;
  d.toeL = d.toeR = -0.75 * k;
  for (const side of BOTH) arm(d, side, { arm: HANGING.arm + 0.1 + 0.16 * k, fore: HANGING.fore, foreOn: 0.1 }, 1);
  d.lift = 0.01 * k;
  d.smile = 0.3;
};
const shaking: Body = (d, t, seconds) => {
  // It dies down towards the end.
  const k = 1 - smooth(seconds - 1.4, seconds, t);
  for (const [side, s] of [["L", 1], ["R", -1]] as const) {
    const at = TURN * 3.1 * t;
    arm(d, side, { ...LOOSE, arm: LOOSE.arm + 0.13 * s * Math.sin(at) * k, armOn: 0.25 + 0.1 * Math.sin(at + s) * k, fore: 0.1 + 0.3 * s * Math.sin(at - 1) * k, wrist: 0.35 * s * Math.sin(at - 1.6) * k, wristOn: 0.5 * Math.sin(at + 1.2) * k }, 1);
  }
  d.crouch = 0.1 * k * (0.5 + 0.5 * Math.sin(TURN * 3.1 * t));
  d.sway = 0.02 * Math.sin(TURN * 1.55 * t) * k;
  d.roll = 3 * DEG * Math.sin(TURN * 1.55 * t + 0.6) * k;
  d.brisk = 0.8 * k;
  d.smile = 0.7;
  d.energy = 0.3 * k;
};
const faraway: Body = (d, t) => {
  arm(d, "R", BROW, 1);
  d.look = { x: 0.8 + 0.12 * Math.sin(t * 0.5), y: 0.25 };
  d.lookWeight = 1;
  d.yaw = 14 * DEG;
  d.lift = 0.012;
  d.smile = 0.25;
};

/** What its body does in each stretch, for `talk/together.ts` to put words to. */
export const STRETCHES = {
  reach: { pose: reaching, best: 2.5 },
  leanL: { pose: leaning("L"), best: 2.5 }, leanR: { pose: leaning("R"), best: 2.5 },
  earL: { pose: earTo("L"), best: 2.5 }, earR: { pose: earTo("R"), best: 2.5 },
  lookL: { pose: lookingTo("L"), best: 2.5 }, lookR: { pose: lookingTo("R"), best: 2.5 },
  rolls: { pose: rolling, best: ROLL_S / 4 },
  chest: { pose: opening, best: 2.5 },
  wristsUp: { pose: wrists(STOPS), best: 0 }, wristsDown: { pose: wrists(DROPS), best: 0 },
  heels: { pose: heels, best: HEEL_S / 2 },
  shake: { pose: shaking, best: 0.4 },
  away: { pose: faraway, best: 0 },
} as const satisfies Record<string, Pick<Step, "pose" | "best">>;

// ── The pose at a moment ─────────────────────────────────────────────────────────────────────────

/** From one stretch into the next, in seconds, and out of one while it waits. */
const OVER_S = 1.1;
/** Up into the air and its legs crossed, and back on its feet. */
export const RISE_S = 1.9;
export const LAND_S = 1.7;
/** While it waits it breathes on by itself, a little: this full on average, this much either way, this slowly. */
const WAITING = { air: 0.3, by: 0.1, seconds: 4.5, after: 1.5 } as const;

/** All of a pose but this much (0…1) of it. */
function part(d: PoseDelta, k: number): PoseDelta {
  for (const name of Object.keys(d) as (keyof PoseDelta)[]) if (name !== "look") d[name] *= k;
  return d;
}

/** Where a plan is, all of it in seconds. */
export interface Moment {
  /** The step it is in, or −1 before the first, and how long it has been in it. That stands still while it waits. */
  step: number;
  t: number;
  /** Since it took its place. */
  since: number;
  /** How long it has waited, for the first step or for the person. Null while it goes on. */
  waits: number | null;
  /** How long it has been over, or null. */
  over: number | null;
  /** How full of air it was as this step began. Null where the step ran on from the one before it. */
  from: number | null;
}

/** How full of air it is then. */
export function airNow(steps: readonly Step[], { step: n, t, waits, over, from }: Moment): number {
  const now = n < 0 ? WAITING.air : airAt(from ?? steps[n - 1]?.air ?? 0, steps[n].air ?? 0, t, steps[n].seconds);
  const idle = waits ?? over;
  return idle === null ? now : mix(now, WAITING.air + WAITING.by * Math.sin((TURN * idle) / WAITING.seconds), smooth(0, WAITING.after, idle));
}

/** What its body does then. `calm` (reduced motion) takes each pose and stays in it, and nothing goes up and down. */
export function togetherPose(kind: TogetherKind, steps: readonly Step[], now: Moment, calm = false): PoseDelta {
  const { step: n, t, since, waits, over, from } = now, d = noDelta();
  const left = over === null ? 1 : 1 - smooth(0, LAND_S, over);
  if (kind === "breathe") {
    floating(d, smooth(0, RISE_S, since) * left, calm ? 0.5 : airNow(steps, now));
    return d;
  }
  const bodyOf = (i: number, at: number): PoseDelta => {
    const one = noDelta(), { pose, best = 0, seconds } = steps[i];
    pose?.(one, calm ? best : at, seconds);
    return one;
  };
  // Each goes over into the next, by way of the poses between the two. While it waits it stands at ease.
  const k = smooth(0, OVER_S, t);
  if (n >= 0) addDelta(d, part(bodyOf(n, t), k));
  if (n > 0 && k < 1 && from === null) {
    const last = part(bodyOf(n - 1, steps[n - 1].seconds + t), 1 - k);
    const look = d.look && last.look ? { x: mix(last.look.x, d.look.x, k), y: mix(last.look.y, d.look.y, k) } : (d.look ?? last.look);
    addDelta(d, last);
    d.look = look;
  }
  return part(d, left * (waits === null ? 1 : 1 - smooth(0, OVER_S, waits)));
}
