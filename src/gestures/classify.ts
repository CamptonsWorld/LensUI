// Camera gestures: turns hand landmarks (MediaPipe's 21 points per frame) into a few deliberate
// gestures. Pure, no camera and no DOM, so it's tested with recorded and synthetic tracks
// (src/__tests__/gestures.test.ts). docs/GESTURES.md has the reasoning; in short:
//
// * Nothing happens until you WAKE Lens with an open palm held still for 0.6 s (the "clutch",
//   so scratching your nose or reaching for a cup never does anything). It stays awake while
//   your hand is in view, and sleeps 4 s after it leaves (or 4 s after the last move).
// * Swipes need a fast, mostly straight move of a fifth of the frame; pinches must close AND
//   open again; point and fist must be held. Thresholds have hysteresis, and every action is
//   followed by a cooldown, so one move never fires twice. The hand coming back after a swipe
//   never counts as the opposite swipe.
// * The wake palm has to face the camera: a hand seen edge-on (resting on a chin, holding a
//   cup) doesn't wake Lens.
// * A pinch that stays closed is a GRAB: "grab" fires, `drag.dy` then follows the hand up and
//   down (in hand-sizes, so it feels the same near and far), and "release" ends it. A grab
//   survives a few dropped frames, so a flicker in the tracking doesn't let go. A grab that
//   never slid and lets go within 1.5 s was just a slow pinch, and counts as "pinch".
// * Directions are the person's own: the camera sees you mirrored, so moving your hand to your
//   right is "swipe_right" even though it moves left in the image.

export type Pt = [number, number, number];
export type Hand = Pt[];

export type Gesture = "wake" | "sleep" | "swipe_left" | "swipe_right" | "swipe_up" | "swipe_down" | "pinch" | "grab" | "release" | "point" | "fist";

export type Pose = "palm" | "fist" | "point" | "pinch" | "other";

/** How long the open palm is held still to wake Lens. */
export const WAKE_HOLD_MS = 600;
/** How long a point or a fist is held before it counts. */
export const HOLD_MS = 1000;

/**
 * What the hand is in the middle of, or just tried: for the on-screen cue, so a move that's
 * under way, or one that didn't count, is never met with silence.
 * - `waking`: an open palm is being held (asleep); `progress` 0..1.
 * - `holding`: a point or a fist is being held (awake); `progress` 0..1.
 * - `pinching`: thumb and finger are together (awake): let go for a pinch, hold to slide.
 * - `missed`: a move was made but didn't count. `asleep`: a swipe while Lens was asleep.
 *   `short`: a swipe that was too short, too slow or slanted.
 * - `edge`: awake, but the hand has stayed at the edge of the camera's view, where a move
 *   leaves the picture before it counts (raise it a little).
 * - `outside`: an open palm held up away from where the person sits (calibrated), so it doesn't
 *   count: said once it's clearly being held up on purpose, never for a hand passing by.
 */
export type Cue =
  | { kind: "waking"; progress: number }
  | { kind: "holding"; gesture: "point" | "fist"; progress: number }
  | { kind: "pinching" }
  | { kind: "missed"; why: "asleep" | "short" }
  | { kind: "edge" }
  | { kind: "outside" };
/** Lens sleeps this long after the last move, or after the hand leaves view. */
export const AWAKE_MS = 4000;
/** A swipe down counts once the hand is still in view this long after it (else it was lowered). */
const DOWN_WAIT_MS = 200;
/** The hand at the edge of the view this long brings up the "raise your hand" cue. */
const EDGE_MS = 1200;
/** A missed move stays on show this long. */
const MISS_SHOW_MS = 1600;

const WRIST = 0;
const TIPS = [8, 12, 16, 20];
const PIPS = [6, 10, 14, 18];

function d(a: Pt, b: Pt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Wrist to middle-finger knuckle: the hand's size in the frame, so distance doesn't matter. */
export function handSize(h: Hand): number {
  return Math.max(1e-6, d(h[WRIST], h[9]));
}

/** A finger is out when its tip is clearly further from the wrist than its middle joint. */
export function extended(h: Hand, finger: number): boolean {
  return d(h[TIPS[finger]], h[WRIST]) > d(h[PIPS[finger]], h[WRIST]) * 1.18;
}

export function pinchRatio(h: Hand): number {
  return d(h[4], h[8]) / handSize(h);
}

export function pose(h: Hand, pinched = false): Pose {
  const out = [0, 1, 2, 3].map((f) => extended(h, f));
  const n = out.filter(Boolean).length;
  const size = handSize(h);
  // A fist curls the index tip back to the knuckles; in a pinch it reaches forward. Checked
  // first, because a fist also brings the thumb and index tips together.
  const indexReach = d(h[8], h[WRIST]) / size;
  if (n === 0 && indexReach < 1.05) return "fist";
  const pr = pinchRatio(h);
  // Pinch: thumb and index tips together (with hysteresis: in below 0.28, out above 0.42).
  if (pinched ? pr < 0.42 : pr < 0.28) return "pinch";
  if (n === 4) return "palm";
  if (n === 0) return "fist";
  if (out[0] && n === 1) return "point";
  return "other";
}

/** The palm is turned to the camera: the knuckle row is seen wide, not edge-on. */
export function palmFacing(h: Hand): boolean {
  return d(h[5], h[17]) / handSize(h) > 0.5;
}

/** The middle of the palm, for swipes and for steering in games. */
export function palmCenter(h: Hand): [number, number] {
  const ids = [0, 5, 9, 13, 17];
  return [ids.reduce((s, i) => s + h[i][0], 0) / 5, ids.reduce((s, i) => s + h[i][1], 0) / 5];
}

/**
 * Where the person sits, from the setup's calibration page: the resting hand's size, the middle
 * of the palm, and how far from there a hand may be (all in the camera's own picture, 0–1).
 */
export interface Calibration {
  size: number;
  x: number;
  y: number;
  spread: number;
}

export interface Options {
  /** 1 (needs bigger, clearer moves) – 5 (reacts to smaller ones). */
  sensitivity: number;
  /** Games and practice: no wake needed, and swipes are reported straight away. */
  alwaysAwake?: boolean;
  /** Where the person sits. Without one, only the walking-past checks apply. */
  calibration?: Calibration | null;
  /** "Always looking": no wake step; a hand that counts is awake at once. */
  alwaysLooking?: boolean;
}

/** Why a hand in view doesn't count right now (null: it does). */
export type Offside = "size" | "zone" | "walking" | null;

/** A calibrated hand counts between these multiples of its calibrated size. */
export const SIZE_BAND: readonly [number, number] = [0.6, 1.7];
/** Room around the calibrated zone, as a share of the picture. */
const ZONE_MARGIN = 0.05;
/** A hand that stops counting puts Lens to sleep this soon. */
const QUICK_SLEEP_MS = 800;
/** Held outside the zone this long, an open palm gets the "bring it back" cue. */
const OUTSIDE_CUE_MS = 800;
/** Always looking: a hand must be in view this long before a swipe counts (raising it isn't one). */
const SETTLE_MS = 450;

interface Seen {
  t: number;
  size: number;
  x: number;
  y: number;
}

/**
 * Whether a hand counts, from its recent frames (oldest first, newest last). Walking past or
 * toward the camera never counts: the hand keeps going one way for over a second, or its size
 * keeps growing or shrinking. With a calibration, the hand must also be about the size it was
 * where the person sits, and in the part of the picture they use.
 */
export function offside(seen: readonly Seen[], cal: Calibration | null | undefined): Offside {
  const now = seen[seen.length - 1];
  if (!now) return null;
  if (cal && cal.size > 0) {
    const r = now.size / cal.size;
    if (r < SIZE_BAND[0] || r > SIZE_BAND[1]) return "size";
    const reach = Math.max(0.15, cal.spread) + ZONE_MARGIN;
    if (Math.abs(now.x - cal.x) > reach || Math.abs(now.y - cal.y) > reach) return "zone";
  }
  // Walking: over about a second, every third of it moves the same way (a swipe is over in a
  // third of a second and then stops), or the size changes by over 40 %.
  const from = seen.find((s) => now.t - s.t <= 1200);
  if (!from || now.t - from.t < 900) return null;
  const span = now.t - from.t;
  const at = (k: number) => seen.reduce((best, s) => (Math.abs(s.t - (from.t + span * k)) < Math.abs(best.t - (from.t + span * k)) ? s : best), from);
  const pts = [from, at(1 / 3), at(2 / 3), now];
  const dx = now.x - from.x;
  const dy = now.y - from.y;
  const net = Math.hypot(dx, dy);
  const step = Math.max(0.03, now.size * 0.25);
  let same = net > 0;
  for (let i = 1; i < pts.length; i++) {
    const sx = pts[i].x - pts[i - 1].x;
    const sy = pts[i].y - pts[i - 1].y;
    if (Math.hypot(sx, sy) < step || (sx * dx + sy * dy) / (Math.hypot(sx, sy) * net) < 0.7) same = false;
  }
  if (same) return "walking";
  const grow = now.size / Math.max(1e-6, from.size);
  const steady = pts.every((p, i) => i === 0 || (grow > 1 ? p.size >= pts[i - 1].size * 0.97 : p.size <= pts[i - 1].size * 1.03));
  if ((grow > 1.4 || grow < 0.7) && steady) return "walking";
  return null;
}

interface Sample {
  t: number;
  x: number;
  y: number;
  open: boolean;
}

/** A quick pinch opens again within this; one held longer is a grab. */
const GRAB_MS = 450;
/** A grab that never slid this far (in hand-sizes) and let go within STILL_GRAB_MS is a pinch. */
export const STILL_GRAB = 0.08;
const STILL_GRAB_MS = 1500;
/** A grab survives this long without a pinch (or a hand) being seen. */
const GRAB_DROPOUT_MS = 250;
/** After a swipe, the opposite swipe is ignored this long: it's the hand going back. */
const RETURN_MS = 1100;
/** The hand size the swipe distances were tuned at (a hand at about arm's length). */
const REF_SIZE = 0.108;

const OPPOSITE: Partial<Record<Gesture, Gesture>> = { swipe_left: "swipe_right", swipe_right: "swipe_left", swipe_up: "swipe_down", swipe_down: "swipe_up" };

export class Classifier {
  awake = false;
  private awakeUntil = 0;
  private palmSince = -1;
  private holdSince = -1;
  private holdPose: Pose = "other";
  private cooldownUntil = 0;
  private track: Sample[] = [];
  private pinched = false;
  private pinchStart = 0;
  private pinchFrom: [number, number] = [0, 0];
  private lastPose: Pose = "other";
  private lastT = 0;
  // For the cue: a missed move and when it stops showing; the furthest a swipe got (as a share
  // of what's needed); where the hand has been while asleep.
  private miss: "asleep" | "short" | null = null;
  private missUntil = 0;
  private swipePeak = 0;
  private asleepTrack: Sample[] = [];
  private handSince = -1;
  private grabbing = false;
  private grabFromY = 0;
  private grabSize = REF_SIZE;
  private grabDy = 0;
  private grabFar = 0;
  private grabStart = 0;
  private pinchSeenAt = 0;
  private blocked: Gesture | null = null;
  private blockedUntil = 0;
  private edgeSince = -1;
  private lastSize = REF_SIZE;
  // A swipe down waits a moment: if the hand then leaves the picture, it was being lowered.
  private downAt = -1;
  // Engagement: the hand's recent frames, and since when (and why) it hasn't counted.
  private seen: Seen[] = [];
  private offSince = -1;
  private offWhy: Offside = null;
  private offPalmSince = -1;
  constructor(private opts: Options) {}

  /** Forgets everything in progress (the camera closed): asleep, no grab, no half-made move. */
  reset() {
    this.awake = false;
    this.awakeUntil = 0;
    this.palmSince = -1;
    this.holdSince = -1;
    this.holdPose = "other";
    this.miss = null;
    this.missUntil = 0;
    this.swipePeak = 0;
    this.asleepTrack = [];
    this.handSince = -1;
    this.cooldownUntil = 0;
    this.track = [];
    this.pinched = false;
    this.grabbing = false;
    this.grabDy = 0;
    this.lastPose = "other";
    this.blocked = null;
    this.blockedUntil = 0;
    this.edgeSince = -1;
    this.downAt = -1;
    this.seen = [];
    this.offSince = -1;
    this.offWhy = null;
    this.offPalmSince = -1;
  }

  /** Why the hand in view doesn't count right now (null when it does, or no hand). */
  get offside(): Offside {
    return this.offSince >= 0 ? this.offWhy : null;
  }

  setOptions(o: Partial<Options>) {
    this.opts = { ...this.opts, ...o };
  }

  /**
   * How far a swipe must go, as a share of the frame: about a hand-size (1.5 hand-sizes at
   * sensitivity 1, 1.1 at 3, 0.7 at 5), so it's the same arm move near the camera and far from it.
   * Measured on a real desk, people's swipes cross about a tenth to a fifth of the picture.
   */
  private need(size: number): number {
    const k = 1.7 - 0.2 * Math.min(5, Math.max(1, this.opts.sensitivity));
    return Math.min(0.24, Math.max(0.08, size * k));
  }

  /** The current pose (for the practice view). */
  get pose(): Pose {
    return this.lastPose;
  }

  /** While waking: how far through the still-palm hold the hand is, 0..1 (0 when not holding one). */
  wakeProgress(t: number): number {
    if (this.awake || this.opts.alwaysAwake || this.palmSince < 0) return 0;
    return Math.min(1, Math.max(0, (t - this.palmSince) / WAKE_HOLD_MS));
  }

  /** What the hand is in the middle of, or just tried and missed (null: nothing to show). */
  get cue(): Cue | null {
    const awake = this.opts.alwaysAwake || this.awake;
    const hold = this.wakeProgress(this.lastT);
    // A palm held up on purpose where it doesn't count: say where it does.
    if (this.offPalmSince >= 0 && this.lastT - this.offPalmSince >= OUTSIDE_CUE_MS) return { kind: "outside" };
    // A palm being held to wake Lens answers "asleep" at once.
    if (!awake && hold > 0.15) return { kind: "waking", progress: hold };
    if (this.miss && this.lastT < this.missUntil) return { kind: "missed", why: this.miss };
    if (awake) {
      if (this.grabbing) return null;
      if (this.pinched) return { kind: "pinching" };
      if (this.holdSince >= 0 && (this.holdPose === "point" || this.holdPose === "fist") && this.lastPose === this.holdPose) {
        return { kind: "holding", gesture: this.holdPose, progress: Math.min(1, (this.lastT - this.holdSince) / HOLD_MS) };
      }
      if (this.edgeSince >= 0 && this.lastT - this.edgeSince >= EDGE_MS) return { kind: "edge" };
    }
    return null;
  }

  private missed(t: number, why: "asleep" | "short") {
    this.miss = why;
    this.missUntil = t + MISS_SHOW_MS;
  }

  /** While a grab is held: how far the hand has moved since it closed, in hand-sizes (up is positive). */
  get drag(): { active: boolean; dy: number } {
    return { active: this.grabbing, dy: this.grabbing ? this.grabDy : 0 };
  }

  private endGrab(t: number, out: Gesture[], opened = false) {
    // A pinch held a little long but never slid is a pinch, not a grab: people's natural pinch
    // often lasts more than GRAB_MS (seen in the trace on a real desk).
    const still = opened && this.grabFar < STILL_GRAB && t - this.grabStart < STILL_GRAB_MS;
    this.grabbing = false;
    this.pinched = false;
    this.grabDy = 0;
    this.track = [];
    this.cooldownUntil = t + 700;
    this.awakeUntil = t + AWAKE_MS;
    out.push(still ? "pinch" : "release");
  }

  /** Feeds one frame (`hand` null when no hand is in view). Returns the gestures it completed. */
  push(t: number, hand: Hand | null): Gesture[] {
    if (!hand) {
      this.seen = [];
      this.offSince = -1;
      this.offPalmSince = -1;
      return this.step(t, null, true);
    }
    const [x, y] = palmCenter(hand);
    this.seen.push({ t, size: handSize(hand), x, y });
    this.seen = this.seen.filter((s) => t - s.t <= 1300);
    // Games and Practice take any hand: they're being looked at.
    const why = this.opts.alwaysAwake ? null : offside(this.seen, this.opts.calibration);
    if (!why) {
      this.offSince = -1;
      this.offWhy = null;
      this.offPalmSince = -1;
      // Always looking: a hand that counts is awake at once.
      const out: Gesture[] = [];
      if (this.opts.alwaysLooking && !this.awake) {
        this.awake = true;
        this.awakeUntil = t + AWAKE_MS;
        this.miss = null;
        this.palmSince = -1;
        out.push("wake");
      }
      return [...out, ...this.step(t, hand, true)];
    }
    // A hand that doesn't count is treated as no hand: nothing fires, nothing wakes, and Lens
    // goes back to sleep soon if it was awake.
    if (this.offSince < 0) this.offSince = t;
    this.offWhy = why;
    if (this.awake) this.awakeUntil = Math.min(this.awakeUntil, t + QUICK_SLEEP_MS);
    const p = pose(hand, false);
    // Clearly trying: an open palm, facing the camera, held up where it doesn't count.
    const trying = why !== "walking" && p === "palm" && palmFacing(hand);
    if (!trying) this.offPalmSince = -1;
    else if (this.offPalmSince < 0) this.offPalmSince = t;
    const out = this.step(t, null, false);
    this.lastPose = p;
    return out;
  }

  private step(t: number, hand: Hand | null, exitOk: boolean): Gesture[] {
    const out: Gesture[] = [];
    this.lastT = t;
    const awake = this.opts.alwaysAwake || this.awake;
    if (!this.opts.alwaysAwake && this.awake && t > this.awakeUntil) {
      this.awake = false;
      out.push("sleep");
    }
    if (!hand) {
      // A grab outlives a few dropped frames.
      if (this.grabbing) {
        if (t - this.pinchSeenAt <= GRAB_DROPOUT_MS) return out;
        this.endGrab(t, out);
      }
      // A swipe down followed by no hand: the hand was lowered, not swiped.
      this.downAt = -1;
      // A fast swipe that carries the hand out of the picture still counts.
      if (exitOk && awake && !this.pinched && t >= this.cooldownUntil) {
        const g = this.exitSwipe(t);
        if (g) {
          out.push(g);
          this.afterSwipe(t, g);
        }
      }
      this.edgeSince = -1;
      this.track = [];
      this.palmSince = -1;
      this.holdSince = -1;
      this.pinched = false;
      this.lastPose = "other";
      this.asleepTrack = [];
      this.swipePeak = 0;
      this.handSince = -1;
      return out;
    }
    const p = pose(hand, this.pinched);
    this.lastPose = p;
    // Awake, a hand in view keeps Lens awake: people pause between moves longer than 4 s.
    if (this.awake) this.awakeUntil = Math.max(this.awakeUntil, t + AWAKE_MS);
    if (this.handSince < 0) this.handSince = t;
    const [cx, cy] = palmCenter(hand);
    this.lastSize = handSize(hand);
    // Wake: an open palm, held still.
    if (!awake) {
      // A swipe made while asleep doesn't count, but it's worth saying why.
      this.asleepTrack.push({ t, x: cx, y: cy, open: true });
      this.asleepTrack = this.asleepTrack.filter((s) => t - s.t <= 450);
      const far = Math.max(...this.asleepTrack.map((q) => Math.hypot(cx - q.x, cy - q.y)));
      const reach = this.need(handSize(hand));
      // (Not while the hand is still coming into view: that's it being raised.)
      if ((p === "palm" || p === "other") && t - this.handSince > 700 && far > reach && t >= this.cooldownUntil) {
        this.missed(t, "asleep");
        this.asleepTrack = [];
      }
      if (p === "palm" && palmFacing(hand)) {
        if (this.palmSince < 0) {
          this.palmSince = t;
          this.track = [];
        }
        this.track.push({ t, x: cx, y: cy, open: true });
        this.track = this.track.filter((s) => t - s.t <= 600);
        // Still means within a third of a hand: the tracker's own jitter on a real webcam (and a
        // hand held up in the air) moves the palm a little every frame.
        const room = Math.max(0.05, handSize(hand) * 0.33);
        const still = this.track.every((s) => Math.hypot(s.x - cx, s.y - cy) < room);
        if (!still) {
          this.palmSince = t;
          this.track = [{ t, x: cx, y: cy, open: true }];
        }
        if (t - this.palmSince >= 600 && t >= this.cooldownUntil) {
          this.awake = true;
          this.awakeUntil = t + AWAKE_MS;
          this.track = [];
          this.asleepTrack = [];
          this.miss = null;
          this.swipePeak = 0;
          this.palmSince = -1;
          this.cooldownUntil = t + 400;
          out.push("wake");
        }
      } else {
        this.palmSince = -1;
      }
      return out;
    }
    if (t < this.cooldownUntil) {
      this.track = [];
      // A pinch that closes during the cooldown is timed from when it closed.
      if (p === "pinch" && !this.pinched) {
        this.pinchStart = t;
        this.pinchFrom = [cx, cy];
      }
      this.pinched = p === "pinch";
      return out;
    }
    // At the edge of the view (most often the bottom): a move there leaves the picture.
    const atEdge = cy > 0.76 || cy < 0.12 || cx < 0.1 || cx > 0.9;
    if (!atEdge) this.edgeSince = -1;
    else if (this.edgeSince < 0) this.edgeSince = t;
    const fire = (g: Gesture) => {
      out.push(g);
      this.miss = null;
      this.swipePeak = 0;
      this.cooldownUntil = t + 700;
      this.awakeUntil = t + AWAKE_MS;
      this.track = [];
      this.holdSince = -1;
    };
    // A swipe down still in view a moment later counts.
    if (this.downAt >= 0) {
      if (t - this.downAt < DOWN_WAIT_MS) return out;
      this.downAt = -1;
      fire("swipe_down");
      this.afterSwipe(t, "swipe_down");
      return out;
    }
    // A grab in progress: follow the hand until the pinch opens (and stays open a moment).
    if (this.grabbing) {
      if (p === "pinch") {
        this.pinchSeenAt = t;
        this.grabDy = (this.grabFromY - cy) / this.grabSize;
        this.grabFar = Math.max(this.grabFar, Math.abs(this.grabDy));
        this.awakeUntil = t + AWAKE_MS;
      } else if (t - this.pinchSeenAt > GRAB_DROPOUT_MS) {
        // Opened into a point or a fist: the hand was forming that, not pinching.
        this.endGrab(t, out, p === "palm" || p === "other");
      }
      return out;
    }
    // Pinch: close, then open again quickly without travelling far. Held closed, it's a grab.
    if (p === "pinch" && !this.pinched) {
      this.pinched = true;
      this.pinchStart = t;
      this.pinchFrom = [cx, cy];
      this.track = [];
    } else if (p === "pinch" && this.pinched) {
      if (t - this.pinchStart >= GRAB_MS) {
        this.grabbing = true;
        this.grabFromY = cy;
        this.grabSize = handSize(hand);
        this.grabDy = 0;
        this.grabFar = 0;
        this.grabStart = t;
        this.pinchSeenAt = t;
        this.holdSince = -1;
        this.awakeUntil = t + AWAKE_MS;
        out.push("grab");
      }
      return out;
    } else if (p !== "pinch" && this.pinched) {
      this.pinched = false;
      const moved = Math.hypot(cx - this.pinchFrom[0], cy - this.pinchFrom[1]);
      // A pinch opens into an open hand. One that opens into a point or a fist was the thumb
      // brushing the finger on the way to that pose (seen in the trace: pointing played music).
      if (t - this.pinchStart < GRAB_MS && moved < 0.08 && (p === "palm" || p === "other")) {
        fire("pinch");
        return out;
      }
    }
    // Held poses: point (1 s), fist (1 s).
    if (p === "point" || p === "fist") {
      if (this.holdPose !== p || this.holdSince < 0) {
        this.holdPose = p;
        this.holdSince = t;
      } else if (t - this.holdSince >= HOLD_MS) {
        fire(p);
        return out;
      }
    } else {
      this.holdSince = -1;
    }
    // Swipes: an open hand from start to end, fast and mostly straight, within 0.45 s.
    const open = p === "palm" || p === "other";
    this.track.push({ t, x: cx, y: cy, open });
    this.track = this.track.filter((s) => t - s.t <= 450);
    // Always looking: a hand just raised into view isn't a swipe up.
    const settled = !this.opts.alwaysLooking || t - this.handSince >= SETTLE_MS;
    if (open && this.track[0].open && settled) {
      const first = this.track[0];
      const dx = cx - first.x;
      const dy = cy - first.y;
      // The distance scales with how big the hand looks, so a swipe from across the room
      // needs the same arm move as one at the desk (within sane limits).
      const need = this.need(handSize(hand));
      let g: Gesture | null = null;
      // A swipe starts from a hand that was about still: one already gliding along (someone
      // walking past, an arm drifting) isn't swiping.
      const before = this.seen.filter((q) => q.t <= first.t - 250).pop();
      const gliding = !!before && first.t - before.t <= 400 && Math.hypot(first.x - before.x, first.y - before.y) > need * 0.5;
      if (gliding) {
        // nothing
      } else if (Math.abs(dx) > need && Math.abs(dx) > 2 * Math.abs(dy)) {
        // The image is mirrored: x falling is your hand moving to your right.
        g = dx < 0 ? "swipe_right" : "swipe_left";
      } else if (Math.abs(dy) > need * 0.9 && Math.abs(dy) > 2 * Math.abs(dx)) {
        g = dy < 0 ? "swipe_up" : "swipe_down";
      }
      // A swipe that got most of the way and then stopped: say so, once.
      const share = Math.max(Math.abs(dx), Math.abs(dy)) / need;
      if (!g && !(t < this.blockedUntil)) {
        if (share > this.swipePeak) this.swipePeak = share;
        else if (this.swipePeak >= 0.55 && share < 0.25) {
          this.missed(t, "short");
          this.swipePeak = 0;
        }
      }
      if (g && g === this.blocked && t < this.blockedUntil) {
        // The hand going back to where it started (however far it goes).
        this.track = [];
        this.swipePeak = 0;
        this.blockedUntil = Math.max(this.blockedUntil, t + 500);
      } else if (g === "swipe_down") {
        this.downAt = t;
        this.track = [];
      } else if (g) {
        fire(g);
        this.afterSwipe(t, g);
      }
    }
    return out;
  }

  /** After a swipe: the hand going back the other way isn't a swipe. */
  private afterSwipe(t: number, g: Gesture) {
    this.miss = null;
    this.swipePeak = 0;
    this.cooldownUntil = t + 700;
    this.awakeUntil = t + AWAKE_MS;
    this.track = [];
    this.holdSince = -1;
    this.blocked = OPPOSITE[g] ?? null;
    this.blockedUntil = t + RETURN_MS;
  }

  /**
   * The hand just left the picture: was it a swipe that carried it out? Fast, straight, at least
   * half a swipe's distance, and ending near the edge it went through. Left, right and up only:
   * lowering a hand to rest looks just like a swipe down out of the bottom.
   */
  private exitSwipe(t: number): Gesture | null {
    const tr = this.track.filter((s) => t - s.t <= 400 && s.open);
    if (tr.length < 3) return null;
    const a = tr[0];
    const b = tr[tr.length - 1];
    if (t - b.t > 150) return null;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const need = this.need(this.lastSize) * 0.5;
    let g: Gesture | null = null;
    if (Math.abs(dx) > need && Math.abs(dx) > 2 * Math.abs(dy)) {
      if (dx < 0 && b.x < 0.2) g = "swipe_right";
      else if (dx > 0 && b.x > 0.8) g = "swipe_left";
    } else if (dy < -need && Math.abs(dy) > 2 * Math.abs(dx) && b.y < 0.2) {
      g = "swipe_up";
    }
    if (!g || (g === this.blocked && t < this.blockedUntil)) return null;
    return g;
  }
}

/** Synthetic hands for tests and the practice view's demo: a pose at a palm position. */
export function synthHand(kind: Pose, x = 0.5, y = 0.5, scale = 0.18): Hand {
  const h: Hand = [];
  const at = (dx: number, dy: number): Pt => [x + dx * scale, y + dy * scale, 0];
  h[0] = at(0, 0.55);
  // Thumb.
  const thumbIn = kind === "pinch" || kind === "fist";
  h[1] = at(-0.25, 0.4);
  h[2] = at(-0.42, 0.22);
  h[3] = at(thumbIn ? -0.3 : -0.55, thumbIn ? 0.0 : 0.05);
  h[4] = kind === "pinch" ? at(-0.24, -0.42) : thumbIn ? at(-0.12, 0.05) : at(-0.66, -0.08);
  const fx = [-0.24, -0.06, 0.1, 0.25];
  for (let f = 0; f < 4; f++) {
    const base = 5 + f * 4;
    const out = kind === "palm" || (kind === "point" && f === 0) || (kind === "pinch" && f > 0);
    h[base] = at(fx[f], -0.05);
    h[base + 1] = at(fx[f], -0.3);
    if (out) {
      h[base + 2] = at(fx[f], -0.48);
      h[base + 3] = at(fx[f], -0.62);
    } else if (kind === "pinch" && f === 0) {
      h[base + 2] = at(fx[f] - 0.01, -0.45);
      h[base + 3] = at(-0.24, -0.43);
    } else {
      h[base + 2] = at(fx[f], -0.12);
      h[base + 3] = at(fx[f], 0.02);
    }
  }
  return h;
}

/** MediaPipe's hand skeleton, for drawing the practice view (bones as point index pairs). */
export const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];
