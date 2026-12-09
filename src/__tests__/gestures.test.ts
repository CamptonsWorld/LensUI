// Camera gestures classifier (src/gestures/classify.ts): poses, the wake clutch, swipes in the
// person's own direction, pinch, holds, cooldowns, and near-misses that must do nothing.
import { describe, expect, test } from "bun:test";
import { Classifier, handSize, offside, palmFacing, pose, synthHand, type Calibration, type Gesture, type Hand } from "../gestures/classify";

function run(c: Classifier, frames: [number, Hand | null][]): Gesture[] {
  return frames.flatMap(([t, h]) => c.push(t, h));
}
const still = (kind: Parameters<typeof synthHand>[0], from: number, to: number, x = 0.5, y = 0.5): [number, Hand][] => {
  const f: [number, Hand][] = [];
  for (let t = from; t <= to; t += 66) f.push([t, synthHand(kind, x, y)]);
  return f;
};
const move = (kind: Parameters<typeof synthHand>[0], from: number, ms: number, x0: number, y0: number, x1: number, y1: number): [number, Hand][] => {
  const f: [number, Hand][] = [];
  const n = Math.max(2, Math.round(ms / 66));
  for (let i = 0; i <= n; i++) f.push([from + (i * ms) / n, synthHand(kind, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)]);
  return f;
};
const woken = () => {
  const c = new Classifier({ sensitivity: 3 });
  expect(run(c, still("palm", 0, 700))).toEqual(["wake"]);
  return c;
};

describe("poses", () => {
  test("synthetic hands read as the pose they show", () => {
    for (const k of ["palm", "fist", "point", "pinch"] as const) expect(pose(synthHand(k))).toBe(k);
  });
  test("pose doesn't depend on how far the hand is from the camera", () => {
    expect(pose(synthHand("palm", 0.5, 0.5, 0.08))).toBe("palm");
    expect(pose(synthHand("fist", 0.5, 0.5, 0.35))).toBe("fist");
  });
});

describe("the wake clutch", () => {
  test("nothing fires before an open palm is held still", () => {
    const c = new Classifier({ sensitivity: 3 });
    expect(run(c, move("palm", 0, 300, 0.8, 0.5, 0.3, 0.5))).toEqual([]);
    expect(run(c, still("pinch", 400, 900))).toEqual([]);
    expect(c.awake).toBe(false);
  });
  test("a palm seen edge-on doesn't wake", () => {
    const c = new Classifier({ sensitivity: 3 });
    // Squeezed sideways around the wrist: the knuckle row is narrow, as from the side.
    const edge = (t: number): [number, Hand] => [t, synthHand("palm").map((p) => [0.5 + (p[0] - 0.5) * 0.3, p[1], p[2]] as [number, number, number])];
    const f: [number, Hand][] = [];
    for (let t = 0; t <= 1500; t += 66) f.push(edge(t));
    expect(palmFacing(f[0][1])).toBe(false);
    expect(run(c, f)).toEqual([]);
    expect(palmFacing(synthHand("palm"))).toBe(true);
  });
  test("a waving palm doesn't wake (it has to be still)", () => {
    const c = new Classifier({ sensitivity: 3 });
    const f: [number, Hand][] = [];
    for (let t = 0; t < 1500; t += 66) f.push([t, synthHand("palm", 0.5 + 0.08 * Math.sin(t / 80), 0.5)]);
    expect(run(c, f)).toEqual([]);
  });
  test("stays awake while the hand is in view, then sleeps 4 s after it leaves", () => {
    const c = woken();
    // A relaxed hand resting in view for 8 s between moves.
    expect(run(c, still("other", 800, 8800))).not.toContain("sleep");
    expect(c.awake).toBe(true);
    const empty: [number, null][] = [];
    for (let t = 8900; t < 13000; t += 66) empty.push([t, null]);
    expect(run(c, empty)).toContain("sleep");
  });
  test("sleeps again after 4 s", () => {
    const c = woken();
    const empty: [number, null][] = [];
    for (let t = 800; t < 4900; t += 66) empty.push([t, null]);
    expect(run(c, empty)).toContain("sleep");
    expect(c.awake).toBe(false);
  });
});

describe("gestures once awake", () => {
  test("swipes in the person's own direction (the image is mirrored)", () => {
    let c = woken();
    // Image x falls: the hand moved to the person's right.
    expect(run(c, move("palm", 1200, 300, 0.75, 0.5, 0.35, 0.5))).toEqual(["swipe_right"]);
    c = woken();
    expect(run(c, move("palm", 1200, 300, 0.3, 0.5, 0.7, 0.5))).toEqual(["swipe_left"]);
    c = woken();
    expect(run(c, move("palm", 1200, 300, 0.5, 0.75, 0.5, 0.4))).toEqual(["swipe_up"]);
  });
  test("one swipe fires once (cooldown), slow drifts never fire", () => {
    let c = woken();
    const got = run(c, [...move("palm", 1200, 300, 0.8, 0.5, 0.3, 0.5), ...move("palm", 1520, 200, 0.3, 0.5, 0.25, 0.5)]);
    expect(got).toEqual(["swipe_right"]);
    c = woken();
    // (A slow drift across the picture looks like walking past: nothing fires, and Lens sleeps.)
    expect(run(c, move("palm", 1200, 2500, 0.8, 0.5, 0.3, 0.5)).filter((g) => g !== "sleep")).toEqual([]);
  });
  test("diagonal waves are ignored", () => {
    const c = woken();
    expect(run(c, move("palm", 1200, 300, 0.7, 0.7, 0.45, 0.45))).toEqual([]);
  });
  test("pinch must close and open again", () => {
    const c = woken();
    expect(run(c, [...still("palm", 1000, 1100), ...still("pinch", 1166, 1400), ...still("palm", 1466, 1600)])).toEqual(["pinch"]);
    // Held closed for long: not a click-pinch, a grab.
    const c2 = woken();
    expect(run(c2, [...still("pinch", 1000, 2800), ...still("palm", 2866, 3300)])).toEqual(["grab", "release"]);
  });
  test("a held pinch grabs, and the slide is measured in hand-sizes, up positive", () => {
    for (const scale of [0.18, 0.09]) {
      const c = new Classifier({ sensitivity: 3 });
      expect(run(c, still("palm", 0, 700).map(([t]) => [t, synthHand("palm", 0.5, 0.5, scale)] as [number, Hand]))).toEqual(["wake"]);
      const hs = handSize(synthHand("pinch", 0.5, 0.6, scale));
      const at = (t: number, y: number): [number, Hand] => [t, synthHand("pinch", 0.5, y, scale)];
      expect(run(c, [at(1000, 0.6), at(1200, 0.6), at(1400, 0.6), at(1500, 0.6)])).toEqual(["grab"]);
      expect(c.drag).toEqual({ active: true, dy: 0 });
      // Up two hand-sizes (image y falls).
      expect(run(c, [at(1566, 0.6 - hs), at(1632, 0.6 - 2 * hs)])).toEqual([]);
      expect(c.drag.dy).toBeCloseTo(2, 5);
      // Down past the start.
      run(c, [at(1700, 0.6 + hs)]);
      expect(c.drag.dy).toBeCloseTo(-1, 5);
      expect(run(c, still("palm", 1766, 2200, 0.5, 0.6 + hs))).toEqual(["release"]);
      expect(c.drag.active).toBe(false);
    }
  });
  test("a grab survives dropped frames, and letting go never fires a swipe or a pinch", () => {
    const c = woken();
    const g = (t: number, y: number): [number, Hand] => [t, synthHand("pinch", 0.5, y)];
    const got = run(c, [g(1000, 0.5), g(1300, 0.5), g(1500, 0.5), [1566, null], [1632, null], g(1700, 0.45), [1766, synthHand("other" as never, 0.5, 0.45)], g(1832, 0.4)]);
    expect(got).toEqual(["grab"]);
    expect(c.drag.active).toBe(true);
    // The hand opens and drops fast: that's letting go, not a swipe down.
    expect(run(c, [...move("palm", 1900, 300, 0.5, 0.4, 0.5, 0.8), ...still("palm", 2266, 2500, 0.5, 0.8)])).toEqual(["release"]);
  });
  test("losing the hand for long ends a grab", () => {
    const c = woken();
    run(c, still("pinch", 1000, 1600));
    expect(c.drag.active).toBe(true);
    expect(run(c, [[1700, null], [1800, null], [2000, null]])).toEqual(["release"]);
  });
  test("the hand going back after a swipe isn't the opposite swipe", () => {
    const c = woken();
    const got = run(c, [...move("palm", 1200, 300, 0.75, 0.5, 0.35, 0.5), ...still("palm", 1566, 2200, 0.35, 0.5), ...move("palm", 2266, 300, 0.35, 0.5, 0.75, 0.5)]);
    expect(got).toEqual(["swipe_right"]);
    // Later, the same swipe works again.
    expect(run(c, [...still("palm", 2632, 3400, 0.75, 0.5), ...move("palm", 3466, 300, 0.75, 0.5, 0.35, 0.5)])).toEqual(["swipe_right"]);
  });
  test("a swipe has to start with an open hand", () => {
    const c = woken();
    const f: [number, Hand][] = [[1200, synthHand("fist", 0.75, 0.5)], ...move("palm", 1266, 250, 0.7, 0.5, 0.35, 0.5).slice(0, 3)];
    expect(run(c, f)).toEqual([]);
  });
  test("a far-away hand needs a smaller move across the picture", () => {
    const far = (x: number, t: number): [number, Hand] => [t, synthHand("palm", x, 0.5, 0.09)];
    const c = new Classifier({ sensitivity: 3, alwaysAwake: true });
    expect(run(c, [far(0.6, 0), far(0.57, 100), far(0.53, 200), far(0.5, 300)])).toEqual(["swipe_right"]);
    const near = new Classifier({ sensitivity: 3, alwaysAwake: true });
    expect(run(near, move("palm", 0, 300, 0.6, 0.5, 0.5, 0.5))).toEqual([]);
  });
  test("point and fist must be held a second", () => {
    let c = woken();
    expect(run(c, still("point", 1000, 1500))).toEqual([]);
    c = woken();
    expect(run(c, still("point", 1000, 2300))).toEqual(["point"]);
    c = woken();
    expect(run(c, still("fist", 1000, 2300))).toEqual(["fist"]);
  });
  test("losing the hand mid-move cancels it", () => {
    const c = woken();
    const f = move("palm", 1200, 200, 0.8, 0.5, 0.72, 0.5);
    expect(run(c, [...f, [1450, null], ...move("palm", 1500, 150, 0.72, 0.5, 0.64, 0.5)])).toEqual([]);
  });
  test("forming a point (the thumb brushing the finger on the way) isn't a pinch", () => {
    const c = woken();
    // As logged: the hand comes up pinched for 0.1 s, then opens straight into a point.
    expect(run(c, [...still("pinch", 1200, 1300, 0.6, 0.5), ...still("point", 1366, 1700, 0.6, 0.5)])).toEqual([]);
    const slow = woken();
    expect(run(slow, [...still("pinch", 1200, 1900, 0.6, 0.5), ...still("point", 1966, 2200, 0.6, 0.5)])).toEqual(["grab", "release"]);
  });
  test("a slow pinch that never slides still counts as a pinch", () => {
    const c = woken();
    // As logged: pinch closed about 0.6 s at the same place, then opened.
    expect(run(c, [...still("pinch", 1200, 1800, 0.3, 0.5), ...still("palm", 1866, 2100, 0.3, 0.5)])).toEqual(["grab", "pinch"]);
  });
  test("a pinch held and slid is the volume, not a pinch", () => {
    const c = woken();
    const got = run(c, [...still("pinch", 1200, 1700, 0.5, 0.5), ...move("pinch", 1766, 400, 0.5, 0.5, 0.5, 0.35), ...still("palm", 2232, 2600, 0.5, 0.35)]);
    expect(got).toEqual(["grab", "release"]);
  });
  // From the trace on a real desk (C920, hand about 0.15 of the frame, held low at y ≈ 0.8).
  test("a swipe that carries the hand out of the picture still counts", () => {
    const c = woken();
    const f = move("palm", 1200, 200, 0.32, 0.5, 0.12, 0.5);
    expect(run(c, [...f, [1466, null], [1533, null]])).toEqual(["swipe_right"]);
    const up = woken();
    expect(run(up, [...move("palm", 1200, 200, 0.5, 0.35, 0.5, 0.15), [1466, null]])).toEqual(["swipe_up"]);
  });
  test("a swipe down that stays in view counts (a moment later)", () => {
    const c = woken();
    expect(run(c, [...move("palm", 1200, 250, 0.5, 0.3, 0.5, 0.55), ...still("palm", 1516, 1900, 0.5, 0.55)])).toEqual(["swipe_down"]);
  });
  test("lowering the hand out of the bottom of the picture does nothing", () => {
    const c = woken();
    // As logged: y 0.75 → 0.87 in about 0.15 s, then no hand.
    const f = move("palm", 1200, 150, 0.3, 0.75, 0.27, 0.87);
    expect(run(c, [...still("palm", 900, 1150, 0.3, 0.75), ...f, [1400, null], [1466, null]])).toEqual([]);
  });
  test("a hand held at the bottom edge of the view gets the raise-your-hand cue", () => {
    const c = new Classifier({ sensitivity: 3 });
    expect(run(c, still("palm", 0, 700, 0.3, 0.82))).toEqual(["wake"]);
    run(c, still("palm", 766, 2700, 0.3, 0.82));
    expect(c.cue).toEqual({ kind: "edge" });
    run(c, still("palm", 2766, 3000, 0.4, 0.5));
    expect(c.cue).toBeNull();
  });
  test("games skip the wake step", () => {
    const c = new Classifier({ sensitivity: 3, alwaysAwake: true });
    expect(run(c, move("palm", 0, 300, 0.75, 0.5, 0.35, 0.5))).toEqual(["swipe_right"]);
  });
});

describe("the on-screen cue", () => {
  test("holding an open palm shows the wake hold filling, then clears once awake", () => {
    const c = new Classifier({ sensitivity: 3 });
    run(c, still("palm", 0, 330));
    const cue = c.cue;
    expect(cue?.kind).toBe("waking");
    expect(cue && "progress" in cue ? cue.progress : 0).toBeGreaterThan(0.3);
    run(c, still("palm", 396, 800));
    expect(c.awake).toBe(true);
    expect(c.cue).toBeNull();
  });

  test("a swipe made while asleep says Lens is asleep", () => {
    const c = new Classifier({ sensitivity: 3 });
    // The hand is raised (never an open palm held still, so it doesn't wake), then sweeps across.
    run(c, still("fist", 0, 800, 0.75, 0.5));
    expect(c.awake).toBe(false);
    run(c, move("palm", 866, 330, 0.75, 0.5, 0.25, 0.5));
    expect(c.awake).toBe(false);
    expect(c.cue).toEqual({ kind: "missed", why: "asleep" });
  });

  test("a point being held shows its progress while awake", () => {
    const c = new Classifier({ sensitivity: 3, alwaysAwake: true });
    run(c, still("point", 0, 500));
    const cue = c.cue;
    expect(cue?.kind).toBe("holding");
    expect(cue && "progress" in cue ? cue.progress : 0).toBeGreaterThan(0.3);
  });
});

// Where the person sits (synthetic hands at scale 0.18 are about 0.108 across, palm at 0.5, 0.5).
const CAL: Calibration = { size: 0.108, x: 0.5, y: 0.5, spread: 0.3 };

describe("only a hand where you sit counts", () => {
  test("the size band and the zone", () => {
    const at = (size: number, x: number, y: number) => [{ t: 0, size, x, y }];
    expect(offside(at(0.108, 0.5, 0.5), CAL)).toBeNull();
    expect(offside(at(0.05, 0.5, 0.5), CAL)).toBe("size"); // someone behind you
    expect(offside(at(0.2, 0.5, 0.5), CAL)).toBe("size"); // leaning right up to the camera
    expect(offside(at(0.108, 0.95, 0.5), CAL)).toBe("zone");
    // No calibration: any single frame counts (today's behaviour).
    expect(offside(at(0.05, 0.95, 0.5), null)).toBeNull();
  });
  test("walking past (one way for over a second) or toward the camera never counts", () => {
    const walk = Array.from({ length: 20 }, (_, i) => ({ t: i * 66, size: 0.1, x: 0.9 - i * 0.03, y: 0.5 }));
    expect(offside(walk, null)).toBe("walking");
    const toward = Array.from({ length: 20 }, (_, i) => ({ t: i * 66, size: 0.06 + i * 0.004, x: 0.5, y: 0.5 }));
    expect(offside(toward, null)).toBe("walking");
    // A swipe, then a still hand: not walking.
    const swipe = Array.from({ length: 20 }, (_, i) => ({ t: i * 66, size: 0.1, x: i < 5 ? 0.8 - i * 0.1 : 0.4, y: 0.5 }));
    expect(offside(swipe, null)).toBeNull();
  });
  test("a palm held up outside the zone doesn't wake Lens, and after a moment says where to hold it", () => {
    const c = new Classifier({ sensitivity: 3, calibration: CAL });
    expect(run(c, still("palm", 0, 1500, 0.92, 0.5))).toEqual([]);
    expect(c.awake).toBe(false);
    expect(c.cue).toEqual({ kind: "outside" });
    // Back where you sit, it wakes as usual.
    expect(run(c, still("palm", 1566, 2400, 0.5, 0.5))).toEqual(["wake"]);
  });
  test("walking past while awake fires nothing and puts Lens to sleep soon", () => {
    const c = new Classifier({ sensitivity: 3, calibration: CAL });
    expect(run(c, still("palm", 0, 700))).toEqual(["wake"]);
    // Drifting right to left across the picture for 2 s, as someone walking by.
    const got = run(c, move("palm", 766, 2000, 0.8, 0.5, 0.2, 0.5));
    expect(got.filter((g) => g.startsWith("swipe"))).toEqual([]);
    expect(got).toContain("sleep");
  });
  test("a swipe where you sit still works with a calibration", () => {
    const c = new Classifier({ sensitivity: 3, calibration: CAL });
    expect(run(c, still("palm", 0, 700))).toEqual(["wake"]);
    expect(run(c, [...still("palm", 766, 1200, 0.62, 0.5), ...move("palm", 1266, 250, 0.62, 0.5, 0.4, 0.5)])).toEqual(["swipe_right"]);
  });
});

describe("always looking", () => {
  test("a pinch works straight away, with no wake step", () => {
    const c = new Classifier({ sensitivity: 3, alwaysLooking: true });
    const got = run(c, [...still("palm", 0, 130), ...still("pinch", 200, 330), ...still("palm", 400, 500)]);
    expect(got).toEqual(["wake", "pinch"]);
  });
  test("raising a hand into view isn't a swipe up", () => {
    const c = new Classifier({ sensitivity: 3, alwaysLooking: true });
    const got = run(c, move("palm", 0, 300, 0.5, 0.85, 0.5, 0.5));
    expect(got.filter((g) => g.startsWith("swipe"))).toEqual([]);
  });
  test("a hand outside where you sit stays asleep", () => {
    const c = new Classifier({ sensitivity: 3, alwaysLooking: true, calibration: CAL });
    expect(run(c, still("pinch", 0, 600, 0.95, 0.5))).toEqual([]);
    expect(c.awake).toBe(false);
  });
});
