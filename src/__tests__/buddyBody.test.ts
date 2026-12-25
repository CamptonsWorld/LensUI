// Lens Buddy: the body pass (docs/plans/buddy-body-pass.md). ORION: "too thick of a white outline", "some
// of his arms and legs movement look wonky". What makes the outline thin at every size, what keeps the arms
// and legs those of a body, and which of its two bodies is drawn when, held here.
import { describe, expect, test } from "bun:test";
import { APART, EAR, HEART, KEYS, MIDDLE, MOUTH, TOGETHER, handAt, reach, withHand } from "../buddy/arms";
import { BuddyEngine } from "../buddy/engine";
import { BEAT, grooving } from "../buddy/groove";
import { LOOKS, brightness, paintFor } from "../buddy/looks";
import { MOVES, moveById, sampleMove } from "../buddy/moves";
import { lineWide } from "../buddy/render/byHand";
import { BUILDS, HAND, J, armWays, bodyRig, handWays, newBodyRig, newSeen, seenFrom, thumbOn, wristFor, wristGoes, type BodyRig } from "../buddy/render/body";
import { GOES_MS, HandOver, STAYS_MS, litAcross } from "../buddy/render/handOver";
import { SHOTS, layoutFor } from "../buddy/render/layout";
import { Paper } from "../buddy/render/paper";
import { RIM, RIM_KEPT, RIM_LIGHTER, RIM_OWN, rimAt } from "../buddy/render/rim";
import { BODY_FRAGMENT, roundFragment } from "../buddy/render/shaders";
import { styleFor } from "../buddy/style";
import { BUDDY_WHO } from "../buddy/types";
import { Wrist } from "../buddy/wrist";

/** Block units in pixels: a 160 px sticker, the desktop's sizes on its smallest and its sharpest screen, and Lens Studio's stage. */
const SIZES = [40, 97, 129, 226, 323, 560];

describe("the light on its edge", () => {
  /** How many pixels in from the outline it is still half as bright as at the edge. */
  const half = (unit: number): number => {
    for (let px = 0; px < 40; px += 0.05) if (rimAt(px / unit, unit) < 0.5) return px;
    return 40;
  };

  test("is a hair's breadth at every size: it no longer grows with the Buddy", () => {
    for (const unit of SIZES) {
      expect({ unit, half: half(unit) < 0.9 }).toEqual({ unit, half: true });
      // Nothing of it is left further in than this.
      expect(rimAt(RIM.most / unit, unit)).toBe(0);
      expect(rimAt(0, unit)).toBe(1);
    }
    // Small, it is a share of the body, and thinner still.
    expect(half(40)).toBeLessThan(half(560));
  });

  test("and more than half of it is the body's own colour, not silver", () => {
    expect(RIM_OWN).toBeGreaterThan(0.5);
    expect(RIM_LIGHTER).toBeLessThan(0.3);
    expect(RIM_KEPT).toBeLessThanOrEqual(0.75);
    // Both programs draw it by these numbers.
    for (const s of [BODY_FRAGMENT, roundFragment()]) {
      expect(s).toContain(`float edge = pow(1.0 - clamp(inside * max(${(1 / RIM.wide).toFixed(4)}, uBlock.z / ${RIM.most.toFixed(4)}), 0.0, 1.0), 3.0);`);
      for (const v of [RIM_OWN, RIM_LIGHTER, RIM_KEPT]) expect(s).toContain(v.toFixed(4));
    }
  });

  test("a line drawn by hand is a pixel or two on the desktop, at every size, and chalk is not white", () => {
    for (const { material, palette } of LOOKS) {
      for (const light of [false, true]) {
        const p = paintFor({ material, palette }, light, [0.98, 0.98, 0.98]);
        if (!p.cel || !p.line) continue;
        for (const unit of SIZES.slice(0, 5)) expect({ material, unit, wide: lineWide(p, unit) <= 3.2 }).toEqual({ material, unit, wide: true });
        if (material === "pencil" && !light) expect(brightness(p.rim)).toBeLessThan(0.92);
      }
    }
  });
});

describe("arms and legs that are one body's", () => {
  const DT = 1 / 60;
  /** Everything a move does to it, a sixtieth of a second at a time, from standing there to standing there. */
  const through = (id: (typeof MOVES)[number]["id"], look: (rig: ReturnType<typeof newBodyRig>, e: BuddyEngine, t: number) => void): void => {
    const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig(), seconds = Math.min(moveById(id).seconds, 9);
    e.level = "resting";
    e.settle();
    for (let i = 0; i < 30; i++) e.step(DT);
    e.perform(id);
    for (let t = 0; t < seconds + 0.6; t += DT) {
      e.step(DT);
      look(bodyRig(e.pose, BUILDS.ray, rig), e, t);
    }
  };

  test("in every move both bones of an arm keep their length, and an elbow only bends the way elbows do", () => {
    const b = BUILDS.ray;
    for (const { id } of MOVES) {
      let off = 0, fold = 0;
      through(id, (rig, e) => {
        const p = e.pose, at = (k: number): number[] => [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]];
        const far = (i: number, k: number): number => Math.hypot(...at(i).map((v, n) => v - at(k)[n]));
        for (const [s, el, wr] of [[J.shoulderL, J.elbowL, J.wristL], [J.shoulderR, J.elbowR, J.wristR]]) off = Math.max(off, Math.abs(far(s, el) / b.upperArm - 1), Math.abs(far(el, wr) / b.foreArm - 1));
        for (const side of ["L", "R"] as const) fold = Math.max(fold, Math.hypot(p[`fore${side}`], p[`foreOn${side}`]));
      });
      // Bent as far as an elbow goes and no further: the forearm never passes through the upper arm.
      expect({ id, long: off < 0.02, folds: fold < 2.75 }).toEqual({ id, long: true, folds: true });
    }
  }, 20_000);

  test("no hand, elbow, knee or foot jumps: each gathers speed and loses it again, in every move", () => {
    for (const { id } of MOVES) {
      const parts = [J.handL, J.handR, J.elbowL, J.elbowR, J.kneeL, J.kneeR, J.ankleL, J.ankleR];
      const was = parts.map(() => [0, 0, 0]), went = parts.map(() => [0, 0, 0]);
      let n = 0, fast = 0, jolt = 0;
      through(id, (rig) => {
        parts.forEach((k, i) => {
          const now = [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]], goes = now.map((v, a) => (v - was[i][a]) / DT);
          if (n > 0) fast = Math.max(fast, Math.hypot(...goes));
          if (n > 1) jolt = Math.max(jolt, Math.hypot(...goes.map((v, a) => v - went[i][a])));
          was[i] = now;
          went[i] = goes;
        });
        n++;
      });
      // Block units a second, and how much of that changes from one picture to the next. An arm is 0.7 long:
      // the fastest are the arms thrown up for a backflip and the last big strum of an air guitar.
      expect({ id, fast: fast < 15 || fast, jolt: jolt < 5.5 || jolt }).toEqual({ id, fast: true, jolt: true });
    }
  }, 20_000);

  test("a run swings each arm with the other leg, forwards and back", () => {
    let arms = 0, legs = 0, both = 0, back = 0, on = 0;
    for (let t = 0.5; t < moveById("run").seconds - 0.5; t += DT) {
      const d = sampleMove("run", t), a = d.armOnR - d.armOnL, l = d.stepOnR - d.stepOnL;
      arms += a * a;
      legs += l * l;
      both += a * l;
      back = Math.min(back, d.armOnR);
      on = Math.max(on, d.armOnR);
    }
    expect(both / Math.sqrt(arms * legs)).toBeLessThan(-0.7);
    expect([back < -0.4, on > 0.4]).toEqual([true, true]);
  });

  test("as it moves to music its weight changes feet on the beat, and its arms dance, rest and dance another way", () => {
    // Turned down it only sways; livelier the hands come up off its sides, and not all the time.
    const high = (k: number, from: number, to: number): number => {
      let most = 0;
      for (let t = from; t < to; t += DT) {
        const d = grooving(t, k), w = armWays({ arm: 0.17 + d.armR, armOn: d.armOnR, fore: -0.05 + d.foreR, foreOn: d.foreOnR });
        most = Math.max(most, -w[4]);
      }
      return most;
    };
    expect(high(0.45, 0, 60)).toBe(0);
    const bars = Array.from({ length: 12 }, (_, i) => high(0.8, i * (8 / BEAT) + 1, (i + 1) * (8 / BEAT) - 1) > 0.05);
    expect([bars.includes(true), bars.includes(false)]).toEqual([true, true]);
    // Its feet: one and then the other, two beats for both.
    const d0 = grooving(10, 0.8), d1 = grooving(10 + 1 / BEAT, 0.8), d2 = grooving(10 + 2 / BEAT, 0.8);
    expect(d1.sway).toBeCloseTo(-d0.sway, 5);
    expect(d2.sway).toBeCloseTo(d0.sway, 5);
    expect(grooving(3, 0).sway).toBe(0);
  });
});

/** Where a joint is, in all three directions, and how far apart two are. */
const place = (rig: BodyRig, k: number): number[] => [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]];
const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((v, i) => v - b[i]));
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** The four turns of an arm that a pose leaves out are none. */
const turns = (a: { arm: number; fore: number; armOn?: number; foreOn?: number }) => ({ arm: a.arm, armOn: a.armOn ?? 0, fore: a.fore, foreOn: a.foreOn ?? 0 });

describe("a hand on its wrist", () => {
  const b = BUILDS.ray;
  /** Which way a hand held like that points, and which way its palm faces. */
  const held = (to: ReturnType<typeof withHand>) => {
    const ways = armWays(turns(to)), w = handWays(ways.subarray(3), thumbOn(b, ways), to), hand = [...w.subarray(0, 3)], t = w.subarray(3);
    return { hand, palm: [t[1] * hand[2] - t[2] * hand[1], t[2] * hand[0] - t[0] * hand[2], t[0] * hand[1] - t[1] * hand[0]] };
  };

  test("goes both ways about: how it is held gives where it points, and where it points how it is held", () => {
    for (const arm of [{ arm: 0.17, armOn: 0, fore: -0.05, foreOn: 0 }, { arm: 1.6, armOn: 0.4, fore: 1.2, foreOn: 0.3 }, KEYS, HEART]) {
      const ways = armWays(turns(arm)), way = ways.subarray(3), thumb = thumbOn(b, ways);
      for (const pose of [{ wrist: 0, wristOn: 0, twist: 0 }, { wrist: 0.4, wristOn: -0.7, twist: 1.1 }, { wrist: -0.6, wristOn: 0.3, twist: -2.4 }]) {
        const w = handWays(way, thumb, pose), hand = w.slice(0, 3), to = w.slice(3), back = wristFor(way, thumb, hand, to);
        expect([Math.hypot(...hand), Math.hypot(...to), dot(hand, to)].map((v) => Math.round(v * 1e6) / 1e6 + 0)).toEqual([1, 1, 0]);
        for (const k of ["wrist", "wristOn", "twist"] as const) expect(back[k]).toBeCloseTo(pose[k], 5);
      }
    }
    // It bends as far as a wrist does and no further, towards the palm more than towards the thumb.
    const far = (wrist: number, wristOn: number): number => {
      const w = { wrist, wristOn, twist: 0 };
      expect(wristGoes(w)).toBeGreaterThan(1);
      return Math.hypot(w.wrist, w.wristOn);
    };
    expect(far(0, 9)).toBeGreaterThan(far(9, 0) * 2);
    for (const [x, y] of [[9, 0], [-9, 0], [0, 9], [0, -9], [5, 5], [-5, -5]]) expect(far(x, y)).toBeLessThan(1.3);
  });

  test("is held the way each place asks: palm to palm, flat on the chest, cupped at the ear, over the keys", () => {
    // Out to its own side, down, and towards you.
    for (const to of [APART, TOGETHER]) expect(held(to).palm[0]).toBeLessThan(-0.75);
    for (const to of [HEART, MIDDLE, MOUTH]) expect(held(to).palm[2]).toBeLessThan(-0.75);
    expect(held(EAR).palm[2]).toBeGreaterThan(0.3);
    expect(held(EAR).hand[1]).toBeLessThan(-0.8);
    expect(held(KEYS).palm[1]).toBeGreaterThan(0.6);
    expect(held(KEYS).hand[2]).toBeGreaterThan(0.6);
  });

  test("bent or not, it still grips the place it was sent to", () => {
    for (const [x, y, z] of [[0.05, 0.5, 0.235], [0.2, 0.34, 0.235], [0.4, 0.5, 0.2]]) {
      for (const points of [[-1, 0, 0.1], [0, -1, 0.3], [0, 0.3, 1]] as const) {
        const to = handAt(x, y, z, "in", points, [0, 0, -1]), ways = armWays(turns(to)), hand = held(to).hand;
        const grip = [0, 1, 2].map((k) => (k === 0 ? b.shoulder[0] : k === 1 ? b.shoulder[1] : 0) + ways[k] * b.upperArm + ways[3 + k] * b.foreArm + hand[k] * b.hand * HAND.grip);
        expect(apart(grip, [x, y, z])).toBeLessThan(0.012);
      }
    }
    // Asked for more than a wrist has, it goes that way as far as it can.
    const over = withHand(reach(0.2, 0.34, 0.235, "in"), [0, 1, 0], [0, 0, 1]);
    expect(wristGoes({ ...over })).toBeLessThanOrEqual(1 + 1e-9);
  });

  test("comes after its arm, goes on a little past the end of the swing, and comes to rest where it is held", () => {
    const wrist = new Wrist(), asked = { wrist: 0, wristOn: 0, twist: 0 }, way = new Float64Array(3), thumb = new Float64Array(3);
    /** An arm that swings across the picture through a right angle in a quarter of a second, and how far the hand is ahead of it. */
    const swing = (t: number, loose: number): number => {
      const k = Math.min(1, Math.max(0, t / 0.25)), a = (k * k * (3 - 2 * k) * Math.PI) / 2;
      way.set([Math.cos(a), Math.sin(a), 0]);
      thumb.set([-Math.sin(a), Math.cos(a), 0]);
      return wrist.follow(way, thumb, asked, 1 / 60, loose).wrist;
    };
    let behind = 0, past = 0;
    for (let t = -0.1; t < 1.5; t += 1 / 60) {
      const ahead = swing(t, 1);
      if (t < 0.25) behind = Math.min(behind, ahead);
      else past = Math.max(past, ahead);
    }
    expect(behind).toBeLessThan(-0.25);
    expect(past).toBeGreaterThan(0.02);
    expect(past).toBeLessThan(-behind / 2);
    expect(Math.abs(swing(1.6, 1))).toBeLessThan(0.001);
    // With motion reduced a hand has no life of its own: it is where it is asked to be, at once.
    for (let t = 0; t < 0.4; t += 1 / 60) expect(swing(t, 0)).toBe(0);
  });

  test("turns over by the front, thumb towards you, and takes its time over it", () => {
    const wrist = new Wrist(), way = [0, 1, 0], thumb = [-1, 0, 0];
    wrist.follow(way, thumb, { wrist: 0, wristOn: 0, twist: 0 }, 1 / 60, 1);
    let last = [-1, 0, 0], front = 0, fastest = 0, took = 0;
    for (let i = 1; i < 90; i++) {
      const w = handWays(way, thumb, wrist.follow(way, thumb, { wrist: 0, wristOn: 0, twist: 3.1 }, 1 / 60, 1)), now = [...w.subarray(3)];
      front = Math.max(front, now[2]);
      fastest = Math.max(fastest, Math.acos(Math.min(1, dot(last, now))));
      if (!took && now[0] > 0.99) took = i / 60;
      last = now;
    }
    expect(last[0]).toBeGreaterThan(0.999);
    expect(front).toBeGreaterThan(0.95);
    expect([took > 0.2, took < 0.6]).toEqual([true, true]);
    // No more than a third of a radian from one picture to the next: it is seen to turn.
    expect(fastest).toBeLessThan(0.36);
  });

  test("never goes through the other one, in any move, and never through the head", () => {
    for (const { id, holds } of MOVES) {
      if (id === "sleep") continue;
      const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig(), seconds = Math.min(moveById(id).seconds, 6);
      e.level = "resting";
      e.settle();
      e.perform(id);
      let near = 9, inHead = 9;
      for (let i = 0; i < (seconds + 0.3) * 60; i++) {
        bodyRig(e.step(1 / 60), b, rig);
        near = Math.min(near, apart(place(rig, J.handL), place(rig, J.handR)));
        for (const k of [J.handL, J.handR]) inHead = Math.min(inHead, Math.hypot((rig.joints[k * 2] - rig.headX) / 0.135, (rig.joints[k * 2 + 1] - rig.headY + 0.2) / 0.2, rig.depths[k] / 0.15));
      }
      // Two palms are 0.05 thick between them.
      expect({ id, holds, near: near > 0.05 || near, clear: inHead > 1 || inHead }).toEqual({ id, holds, near: true, clear: true });
    }
  });

  test("with something in one hand, the other claps on its thigh and goes to its heart", () => {
    for (const [id, t] of [["clap", 0.96], ["heart", 1.3]] as const) {
      const e = new BuddyEngine({ seed: 7 });
      e.hold = { arm: 0.3, fore: 0.34, front: 0, curl: 1 } as NonNullable<BuddyEngine["hold"]>;
      e.settle();
      e.perform(id);
      for (let i = 0; i < t * 60; i++) e.step(1 / 60);
      const [x, y, z] = place(bodyRig(e.pose, b), J.handR);
      if (id === "clap") expect([y > 0.8, x > 0.2, z > 0]).toEqual([true, true, true]);
      else expect([Math.abs(x) < 0.1, y > 0.25, y < 0.5, z > 0.18]).toEqual([true, true, true, true]);
    }
  });
});

describe("a spine that bends", () => {
  const standing = () => {
    const e = new BuddyEngine({ seed: 7 });
    e.settle();
    e.level = "resting";
    e.step(1 / 60);
    return { ...e.pose, sway: 0, hips: 0, shrugL: 0, shrugR: 0, bodyShift: 0 };
  };

  test("hips go out to a side with the feet and the head where they were, and a shoulder goes up by itself", () => {
    for (const who of BUDDY_WHO) {
      const b = BUILDS[who], still = bodyRig(standing(), b), out = bodyRig({ ...standing(), hips: 0.08 }, b), up = bodyRig({ ...standing(), shrugR: 0.05 }, b);
      for (const k of [J.hipL, J.hipR]) expect(place(out, k)[0] - place(still, k)[0]).toBeCloseTo(0.08, 5);
      for (const k of [J.ankleL, J.ankleR]) expect(apart(place(out, k), place(still, k))).toBeLessThan(0.0001);
      // The legs are as long as they are, so it comes down a hair with them.
      for (const k of [J.shoulderL, J.shoulderR]) expect([place(out, k)[0] - place(still, k)[0], place(out, k)[1] - place(still, k)[1] < 0.02]).toEqual([0, true]);
      expect(out.headX).toBeCloseTo(still.headX, 6);
      // The waist goes part of the way: the trunk is one curve, and not two pieces.
      const waist = out.torso[4] - still.torso[4];
      expect([waist > 0.03, waist < 0.07]).toEqual([true, true]);
      expect(place(up, J.shoulderR)[1] - place(still, J.shoulderR)[1]).toBeCloseTo(-0.05, 5);
      expect(apart(place(up, J.shoulderL), place(still, J.shoulderL))).toBeLessThan(0.0001);
    }
  });

  test("a stretch bends to one side and then the other, the arm on the outside over the head", () => {
    const e = new BuddyEngine({ seed: 7 }), b = BUILDS.ray, rig = newBodyRig();
    e.level = "resting";
    e.settle();
    e.perform("stretch");
    let right = 0, left = 0, overL = -9, overR = 9;
    for (let i = 0; i < 3 * 60; i++) {
      bodyRig(e.step(1 / 60), b, rig);
      // How far the shoulders are off the hips.
      const over = rig.shoulderX - (rig.joints[J.hipL * 2] + rig.joints[J.hipR * 2]) / 2;
      right = Math.max(right, over);
      left = Math.min(left, over);
      if (over > 0.08) overL = Math.max(overL, rig.joints[J.handL * 2]);
      if (over < -0.08) overR = Math.min(overR, rig.joints[J.handR * 2]);
    }
    expect([right > 0.08, left < -0.08]).toEqual([true, true]);
    // The hand of that arm comes in over the head: a shoulder is 0.25 from the middle.
    expect([Math.abs(overL) < 0.15, Math.abs(overR) < 0.15]).toEqual([true, true]);
  });

  test("just standing there it puts its weight on one foot and then the other, and not with motion reduced, asleep or in a move", () => {
    const hips = (set: (e: BuddyEngine) => void, seconds = 60): number[] => {
      const e = new BuddyEngine({ seed: 7 }), all: number[] = [];
      e.settle();
      set(e);
      for (let i = 0; i < seconds * 60; i++) all.push(e.step(1 / 60).hips);
      return all;
    };
    const free = hips(() => {});
    expect([Math.max(...free) > 0.015, Math.min(...free) < -0.015]).toEqual([true, true]);
    // Slowly: it is never seen to jump.
    expect(Math.max(...free.map((v, i) => (i ? Math.abs(v - free[i - 1]) : 0)))).toBeLessThan(0.001);
    const calm = hips((e) => {
      e.calm = true;
    });
    const asleep = hips((e) => e.perform("sleep"));
    for (const all of [calm, asleep]) expect(Math.max(...all.map(Math.abs))).toBeLessThan(0.0001);
  });
});

describe("one thing runs into the next", () => {
  const b = BUILDS.ray;
  /** The lowest either hand gets between the middle of one move and the middle of the one behind it, and the fastest. */
  const between = (first: (typeof MOVES)[number]["id"], then: (typeof MOVES)[number]["id"]): { low: number; fast: number } => {
    const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig();
    e.level = "resting";
    e.settle();
    e.perform(first, then);
    const from = moveById(first).best, to = moveById(first).seconds + moveById(then).best;
    let low = -9, fast = 0, was: number[] | null = null;
    for (let t = 0; t < to; t += 1 / 60) {
      bodyRig(e.step(1 / 60), b, rig);
      const now = [...place(rig, J.handL), ...place(rig, J.handR)];
      if (t > from) {
        low = Math.max(low, now[1], now[4]);
        if (was) fast = Math.max(fast, apart(now.slice(0, 3), was.slice(0, 3)) * 60, apart(now.slice(3), was.slice(3)) * 60);
      }
      was = now;
    }
    return { low, fast };
  };

  test("two moves in a row keep the arms up between them, instead of dropping them to the sides", () => {
    // Hands that hang are at 1.04.
    for (const [first, then] of [["flex", "heart"], ["heart", "cheer"], ["hug", "heart"], ["cheer", "clap"]] as const) {
      const { low, fast } = between(first, then);
      expect({ first, then, low: low < 0.7 || low, fast: fast < 12 || fast }).toEqual({ first, then, low: true, fast: true });
    }
  });

  test("and what Lens is doing fades into what it does next: the hand at the chin opens as it starts to speak", () => {
    const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig();
    e.settle();
    e.setMagic("thinking");
    for (let i = 0; i < 180; i++) e.step(1 / 60);
    const chin = place(bodyRig(e.pose, b, rig), J.handR);
    expect(chin[1]).toBeLessThan(0.2);
    e.setMagic("idle");
    e.setTalk("speaking");
    let low = 0, fast = 0, was = chin;
    for (let i = 0; i < 120; i++) {
      e.step(1 / 60);
      if (i % 20 === 0) e.word();
      const now = place(bodyRig(e.pose, b, rig), J.handR);
      low = Math.max(low, now[1]);
      fast = Math.max(fast, apart(now, was) * 60);
      was = now;
    }
    // From the chin to an open hand at its side, never down by the hip first.
    expect(low).toBeLessThan(0.8);
    expect(fast).toBeLessThan(6);
  });
});

describe("which of its two bodies is drawn", () => {
  test("facing you the flat one, turned the round one, and clay and metal are round throughout", () => {
    const h = new HandOver();
    expect(h.at(0, false, 0)).toBe(0);
    expect(h.at(0.05, false, 10)).toBe(0);
    expect(h.at(0.5, false, 20)).toBe(1);
    expect(new HandOver().at(Math.PI, false, 0)).toBe(1);
    expect(new HandOver().at(0, true, 0)).toBe(1);
    const lit = LOOKS.filter((l) => litAcross(paintFor({ material: l.material, palette: l.palette }, false), 0)).map((l) => l.id);
    expect(lit).toEqual(expect.arrayContaining(["petal", "fern", "honey", "chrome", "gilded", "rosegold"]));
    for (const id of ["comic", "sketch", "candy", "neon", "blueprint"]) expect(lit).not.toContain(id);
  });

  test("a twirl that passes the front shows one body: it goes back to the flat one slowly, and only when it stays there", () => {
    const h = new HandOver();
    let now = 0, last = h.at(1, false, now), changes = 0, way = 0;
    // Three times round in 1.2 seconds each, then it stops, facing you.
    for (; now < 3600; now += 16) {
      const k = h.at((now / 1200) * Math.PI * 2 + 1, false, now), step = Math.sign(k - last);
      if (step && step !== way) {
        way = step;
        changes++;
      }
      last = k;
    }
    expect([changes, last]).toEqual([0, 1]);
    let gone = 0;
    for (const from = now; now < from + 2000; now += 16) {
      const k = h.at(0, false, now);
      // Down in small steps, never up again.
      expect(k).toBeLessThanOrEqual(last);
      expect(last - k).toBeLessThan(0.06);
      last = k;
      if (k === 0 && !gone) gone = now - from;
    }
    expect(gone).toBeGreaterThan(STAYS_MS);
    expect(gone).toBeLessThan(STAYS_MS + GOES_MS + 60);
  });

  test("the two put every joint in the same place, from every side", () => {
    // How the round body's program turns a place for the viewer, against what the flat figure is handed.
    for (const who of BUDDY_WHO) {
      const b = BUILDS[who], e = new BuddyEngine({ seed: 3 }), seen = newSeen();
      e.settle();
      e.perform("run");
      for (let i = 0; i < 50; i++) e.step(1 / 60);
      const rig = bodyRig(e.pose, b);
      for (let turn = -3; turn < 3.2; turn += 0.4) {
        const c = Math.cos(turn), s = Math.sin(turn);
        seenFrom(b, rig, turn, seen);
        for (let k = 0; k < 16; k++) {
          const x = rig.joints[k * 2] - rig.shoulderX, z = rig.depths[k];
          expect(seen.joints[k * 2]).toBeCloseTo(rig.shoulderX + c * x + s * z, 5);
          expect(seen.joints[k * 2 + 1]).toBeCloseTo(rig.joints[k * 2 + 1], 6);
          expect(seen.near[k]).toBeCloseTo(c * z - s * x, 5);
        }
      }
    }
  });
});

test("in every look its face can be seen, also in the middle of a dance", () => {
  // Grey mist in dark glass went white all over as it danced, and its eyes are white.
  const paper = new Paper(), W = 200, H = 240, e = new BuddyEngine({ seed: 7 });
  e.settle();
  e.perform("floss");
  for (let i = 0; i < 84; i++) e.step(1 / 60);
  const pose = { ...e.pose, blinkL: 0, blinkR: 0 }, rig = bodyRig(pose, BUILDS.ray), l = layoutFor(W, H, SHOTS.full, 1, 1);
  for (const { id, material, palette } of LOOKS) {
    for (const light of [false, true]) {
      const style = { ...styleFor("ray"), material, palette };
      paper.draw({ pose, rig: e.rig, style, paint: paintFor(style, light, [0.98, 0.98, 0.98]), light, frame: SHOTS.full, held: null }, W, H);
      // The middle of the face, eyes and all: how far apart the brightest and the darkest places in it are.
      let least = 1, most = 0;
      for (let y = -0.26; y < -0.1; y += 0.008) {
        for (let x = -0.085; x < 0.085; x += 0.008) {
          const k = (Math.round(l.y + (rig.headY + y) * l.unit) * W + Math.round(l.x + (rig.headX + x) * l.unit)) * 4, [r, g, b, a] = paper.pixels.subarray(k, k + 4);
          const shown = brightness([r / 255, g / 255, b / 255]) + (1 - a / 255) * (light ? 0.9 : 0.08);
          least = Math.min(least, shown);
          most = Math.max(most, shown);
        }
      }
      expect({ id, light, seen: most - least > 0.2 || most - least }).toEqual({ id, light, seen: true });
    }
  }
}, 20_000);

test("a hand is flat, and both bodies know it", () => {
  expect(HAND.flat).toBeGreaterThan(1.4);
  expect(roundFragment()).toContain(`* ${HAND.flat.toFixed(4)}) / uArm.w`);
});
