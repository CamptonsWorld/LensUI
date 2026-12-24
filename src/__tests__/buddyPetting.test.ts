// Lens Buddy: a hand on its head (src/buddy/petting.ts), what the engine makes of it, and the same
// thing from a key and in words.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BuddyEngine, PET_LAPSE_S, PET_LONG_S } from "../buddy/engine";
import { MOVES, moveById, moveForKey, sampleMove, stroked } from "../buddy/moves";
import { Petting } from "../buddy/petting";
import { SHOTS, headPoint, layoutFor, onHead } from "../buddy/render/layout";
import { hintFor } from "../buddy/studio/model";
import { moveAsked } from "../buddy/talk/moving";
import { BUDDY_TEMPERS, type BuddyTemper, type Vec2 } from "../buddy/types";

/** The pointer along `path` for `seconds`, sixty times a second: when it is first taken for petting, or null. */
function petted(path: (t: number) => Vec2, seconds: number, hand = new Petting(), from = 0): number | null {
  let first: number | null = null;
  for (let t = 0; t < seconds; t += 1 / 60) if (hand.move(path(t), from + t)) first ??= t;
  return first;
}
const across = (hz: number, wide = 0.8) => (t: number): Vec2 => ({ x: wide * Math.sin(t * Math.PI * 2 * hz), y: 0.2 });

describe("a hand on its head", () => {
  test("goes back and forth over it: across, up and down, or round", () => {
    for (const hz of [0.8, 1.5, 3]) expect(petted(across(hz), 4)).not.toBeNull();
    expect(petted(across(1.5), 4)!).toBeLessThan(1.2);
    expect(petted((t) => ({ x: 0.1, y: 0.7 * Math.sin(t * 8) }), 3)).not.toBeNull();
    expect(petted((t) => ({ x: 0.6 * Math.cos(t * 7), y: 0.6 * Math.sin(t * 7) }), 3)).not.toBeNull();
    // Strokes that run off both sides of it count as well.
    expect(petted(across(1.5, 1.6), 4)).not.toBeNull();
  });

  test("is not a pointer on its way somewhere, one that rests, or one that only shakes", () => {
    expect(petted((t) => ({ x: -3 + 6 * t, y: 0 }), 1)).toBeNull();
    // There and back again.
    expect(petted((t) => ({ x: t < 1 ? -3 + 6 * t : 9 - 6 * t, y: 0 }), 2)).toBeNull();
    expect(petted(() => ({ x: 0.2, y: 0.1 }), 5)).toBeNull();
    expect(petted(across(6, 0.2), 5)).toBeNull();
    // A slow look over it, a stroke every two seconds.
    expect(petted(across(0.25), 12)).toBeNull();
    // Beside it.
    expect(petted((t) => ({ x: 2.5 + across(2)(t).x, y: 0 }), 4)).toBeNull();
  });

  test("has gone once it stops for a moment, and may slip off the edge before that", () => {
    const hand = new Petting();
    expect(petted(across(1.5), 2, hand)).not.toBeNull();
    expect(hand.move({ x: 1.2, y: 0 }, 2.05)).toBe(true);
    expect(hand.move({ x: 1.6, y: 0 }, 2.1)).toBe(false);
    expect(hand.move({ x: 0.4, y: 0 }, 2.5)).toBe(true);
    expect(hand.move({ x: 0.4, y: 0 }, 4)).toBe(false);
  });

  test("a place on the head: 0 in the middle, 1 at the edge, up is up", () => {
    const l = layoutFor(800, 600, SHOTS.bust);
    expect(headPoint(l, l.headX, l.headY)).toEqual({ x: 0, y: 0 });
    expect(headPoint(l, l.headX + 0.15 * l.unit, l.headY).x).toBeCloseTo(1);
    expect(headPoint(l, l.headX, l.headY - 0.215 * l.unit).y).toBeCloseTo(1);
    for (const [x, y] of [[0.1, 0.1], [0.14, 0.2], [-0.12, -0.05], [0.2, 0]]) {
      const p = headPoint(l, l.headX + x * l.unit, l.headY + y * l.unit, 1.1);
      expect(onHead(l, l.headX + x * l.unit, l.headY + y * l.unit, 1.1)).toBe(Math.hypot(p.x, p.y) <= 1);
    }
  });
});

const standing = (temper: BuddyTemper = "calm"): BuddyEngine => {
  const e = new BuddyEngine({ seed: 5 });
  e.settle();
  e.temper = temper;
  for (let i = 0; i < 60; i++) e.step(1 / 60);
  return e;
};
/** Stroked for `seconds` on one side of its head (`side`), looking in on every frame. */
function stroke(e: BuddyEngine, seconds: number, side = 0.6, each: () => void = () => undefined): void {
  for (let t = 0; t < seconds; t += 1 / 60) {
    e.pet(side);
    e.step(1 / 60);
    each();
  }
}
const run = (e: BuddyEngine, seconds: number): void => {
  for (let t = 0; t < seconds; t += 1 / 60) e.step(1 / 60);
};

describe("what it makes of it", () => {
  test("its eyes close, it smiles, and it leans into the hand; then it is as it was", () => {
    const e = standing();
    // The pointer that strokes it is also the one it looks at. Its eyes don't chase it.
    e.attend({ x: 0.9, y: 0.8 }, "pointer");
    stroke(e, 1.5);
    expect(e.petted).toBe(true);
    expect(e.pose.smile).toBeGreaterThan(0.9);
    expect(e.pose.roll).toBeLessThan(-0.08);
    expect(Math.abs(e.pose.eyeY)).toBeLessThan(0.35);
    const other = standing();
    stroke(other, 1.5, -0.6);
    expect(other.pose.roll).toBeGreaterThan(0.08);
    run(e, PET_LAPSE_S + 3);
    expect(e.petted).toBe(false);
    expect(e.pose.smile).toBeLessThan(0.05);
  });

  test("a sleeping one sleeps on, with a smile", () => {
    const e = standing();
    e.nap(true);
    run(e, 2);
    const before = e.pose.smile;
    stroke(e, 2);
    expect(e.asleep).toBe(true);
    expect(e.pose.blinkL).toBeGreaterThan(0.95);
    expect(e.pose.smile).toBeGreaterThan(before + 0.3);
  });

  test("what Lens is doing and a talk show as they always do", () => {
    for (const busy of [(e: BuddyEngine) => e.setMagic("waiting"), (e: BuddyEngine) => e.setTalk("listening")]) {
      const plain = standing(), stroking = standing();
      for (const e of [plain, stroking]) busy(e);
      for (let i = 0; i < 90; i++) {
        stroking.pet(0.7);
        plain.step(1 / 60);
        stroking.step(1 / 60);
      }
      expect(stroking.pose.roll).toBeCloseTo(plain.pose.roll, 6);
      expect(stroking.pose.smile).toBeCloseTo(plain.pose.smile, 6);
    }
  });

  test("a long while of it brings out its personality, once every so often", () => {
    const seen = (temper: BuddyTemper): string[] => {
      const e = standing(temper), out = new Set<string>();
      stroke(e, PET_LONG_S + 1.5, 0.4, () => {
        for (const id of ["laugh", "winkLeft"] as const) if (e.isPlaying(id)) out.add(id);
        if (e.asleep) out.add("asleep");
      });
      return [...out];
    };
    // Its own blinks and winks go on, so only what is meant to come of it is looked for.
    expect(seen("playful")).toContain("laugh");
    expect(seen("curious")).toContain("winkLeft");
    expect(seen("sleepy")).toContain("asleep");
    for (const calm of BUDDY_TEMPERS.filter((t) => t !== "playful")) expect(seen(calm)).not.toContain("laugh");
    expect(seen("calm")).not.toContain("asleep");
  });

  test("a move asked for in the middle of it is still seen", () => {
    const e = standing();
    stroke(e, 1);
    e.perform("hello");
    stroke(e, 1.2);
    expect(e.pose.armR).toBeGreaterThan(1);
  });

  test("lively, it makes no small moves of its own while a hand is there", () => {
    const e = standing("playful");
    e.level = "showtime";
    stroke(e, PET_LONG_S - 0.5, 0.3, () => expect(["dance", "jump", "clap", "peek", "hello", "cheer"].some((id) => e.isPlaying(id as "dance"))).toBe(false));
  });
});

describe("without a pointer", () => {
  test("Head pat is a key among the head's moves, and leaves nothing behind", () => {
    expect(moveById("pat")).toMatchObject({ label: "Head pat", group: "head" });
    expect(moveForKey(moveById("pat").key)?.id).toBe("pat");
    expect(MOVES.filter((m) => m.group === "head")).toHaveLength(6);
    const mid = sampleMove("pat", 1.2);
    expect(mid.smile).toBeGreaterThan(0.9);
    expect(sampleMove("pat", moveById("pat").seconds - 0.001).smile).toBeLessThan(0.01);
    // The same thing a hand brings out.
    expect(Object.keys(mid).sort()).toEqual(Object.keys(stroked(0.5, 1)).sort());
  });

  test("and it can be said", () => {
    for (const say of ["pat pat", "head pats", "Good boy.", "good girl", "good buddy", "who's a good buddy?", "here's a pat on the head", "can I pet you?", "let me stroke your head", "pat"]) {
      expect({ say, move: moveAsked(say)?.move }).toEqual({ say, move: "pat" });
    }
    for (const say of ["good job", "well done", "Nice work!", "great job"]) expect(moveAsked(say)).toEqual({ move: "smile", line: "Thank you." });
    for (const say of ["good boy scouts near me", "pat the dog", "nice work music", "open pet shop", "rub"]) expect(moveAsked(say)).toBeNull();
  });

  test("the line under it says so, and both views listen for it", () => {
    for (const follow of [true, false]) expect(hintFor({ reel: false, asleep: false, level: "passive", follow, talk: "idle" })).toContain("stroke its head");
    for (const file of ["src/buddy/BuddyView.tsx", "src/buddy/embed.ts"]) {
      const view = readFileSync(file, "utf8");
      expect(view).toContain("new Petting()");
      expect(view).toContain("engine.pet(hand.x)");
    }
  });
});
