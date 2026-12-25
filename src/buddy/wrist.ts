// Lens Buddy: its wrists. A hand hangs on the end of an arm, so it comes after it: it trails as the arm
// swings, tips over a little at the end of the swing and comes to rest. And it takes a moment to turn
// over. Without that a hand is a paddle, stiff on its forearm, that flips from one side to the other
// between two pictures. Pure, like the springs.
import { handWays, wristFor, wristGoes, type WristPose } from "./render/body";
import { clamp } from "./spring";

/** How quickly a loose hand follows its forearm, and how much of its swing goes on past it (1 stops dead). */
const FOLLOWS = 17, SETTLES = 0.62;
/** How quickly it turns over, and the fastest it does, in radians a second. */
const TURNS = 15, TURNS_MOST = 20;
/** A hand that isn't loose is this much quicker than one that is. */
const FIRM = 3;
/** A hand that has further to go than this to turn over goes by the front, thumb towards the viewer, and not behind its back. */
const EITHER_WAY = 2;
const STEP_S = 1 / 120;

const dot = (a: ArrayLike<number>, b: ArrayLike<number>, at = 0): number => a[0] * b[at] + a[1] * b[at + 1] + a[2] * b[at + 2];
/** Makes `a` square to `n`, and one long. */
function square(a: Float64Array, n: ArrayLike<number>): void {
  const on = dot(a, n);
  for (let k = 0; k < 3; k++) a[k] -= on * n[k];
  const long = Math.hypot(a[0], a[1], a[2]) || 1;
  for (let k = 0; k < 3; k++) a[k] /= long;
}

export class Wrist {
  /** Which way the hand points and how fast that changes, which way its thumb is, and how fast it turns over. */
  private readonly hand = new Float64Array(3);
  private readonly goes = new Float64Array(3);
  private readonly thumb = new Float64Array(3);
  private turning = 0;
  /** Where it is asked to be: the hand's way and the thumb's. */
  private readonly want = new Float64Array(6);
  private readonly was = new Float64Array(3);
  private readonly taken = new Float64Array(6);
  private readonly held: WristPose = { wrist: 0, wristOn: 0, twist: 0 };
  private there = false;

  /**
   * Where the hand is `dt` seconds later, held on its forearm: one that now points along `way`, has its
   * thumb along `thumb` and is asked to be held as `asked`. `loose` is 1 for a hand that hangs free and 0
   * for one that is stiff; `quick` hurries it.
   */
  follow(way: ArrayLike<number>, thumb: ArrayLike<number>, asked: Readonly<WristPose>, dt: number, loose: number, quick = 1): Readonly<WristPose> {
    const { hand, goes, want, was, held } = this;
    if (this.there) was.set(want.subarray(0, 3));
    handWays(way, thumb, asked, want);
    if (!this.there || loose <= 0) {
      this.there = true;
      hand.set(want.subarray(0, 3));
      this.thumb.set(want.subarray(3));
      goes.fill(0);
      this.turning = 0;
      Object.assign(held, asked);
      return held;
    }
    const n = Math.max(1, Math.ceil(dt / STEP_S)), h = dt / n, firm = quick * (1 + (FIRM - 1) * (1 - clamp(loose, 0, 1))), omega = FOLLOWS * firm;
    for (let i = 1; i <= n && h > 0; i++) {
      const k = i / n, x = hand[0], y = hand[1], z = hand[2];
      for (let a = 0; a < 3; a++) {
        const to = was[a] + (want[a] - was[a]) * k;
        goes[a] += (omega * omega * (to - hand[a]) - 2 * SETTLES * omega * goes[a]) * h;
        hand[a] += goes[a] * h;
      }
      const long = Math.hypot(hand[0], hand[1], hand[2]) || 1;
      for (let a = 0; a < 3; a++) hand[a] /= long;
      goes[0] = (hand[0] - x) / h;
      goes[1] = (hand[1] - y) / h;
      goes[2] = (hand[2] - z) / h;
      this.turnOver(h, firm);
    }
    // A wrist only goes so far: past that the hand is taken along by the arm.
    if (wristGoes(wristFor(way, thumb, hand, this.thumb, held)) > 1) {
      const now = handWays(way, thumb, held, this.taken);
      hand.set(now.subarray(0, 3));
      this.thumb.set(now.subarray(3));
      if (dt > 0) for (let a = 0; a < 3; a++) goes[a] = (want[a] - was[a]) / dt;
    }
    return held;
  }

  /** The thumb goes with the hand, and round it to where it is wanted. */
  private turnOver(h: number, firm: number): void {
    const { hand, thumb, want } = this;
    square(thumb, hand);
    const side = [thumb[1] * hand[2] - thumb[2] * hand[1], thumb[2] * hand[0] - thumb[0] * hand[2], thumb[0] * hand[1] - thumb[1] * hand[0]];
    // `side` is square to the hand and to the thumb: round the hand from the thumb, the other way than the clock seen from the fingertips.
    let left = Math.atan2(-dot(side, want, 3), dot(thumb, want, 3));
    if (Math.abs(left) > EITHER_WAY) {
      const half = left / 2, front = Math.cos(half) * thumb[2] - Math.sin(half) * side[2];
      if (front < 0) left -= Math.sign(left) * Math.PI * 2;
    }
    const omega = TURNS * firm;
    this.turning = clamp(this.turning + (omega * omega * left - 2 * omega * this.turning) * h, -TURNS_MOST * firm, TURNS_MOST * firm);
    const by = this.turning * h, cb = Math.cos(by), sb = Math.sin(by);
    for (let k = 0; k < 3; k++) thumb[k] = cb * thumb[k] - sb * side[k];
  }
}
