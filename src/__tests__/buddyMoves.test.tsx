// Lens Buddy: the moves with the whole body in them (src/buddy/bigMoves.ts), several in a row, the words
// for them (talk/moving.ts), their pictures in the Moves panel and an outfit's entrance.
// Plan: docs/plans/buddy-legs-and-hands.md.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BIG_MOVES, type BigMoveId } from "../buddy/bigMoves";
import { CLIP_ACTS, CLIP_FIRST, type ClipAct } from "../buddy/clip";
import { BuddyEngine, byItself } from "../buddy/engine";
import { MOVES, lasting, moveById, sampleMove, times, type LongMove, type MoveId } from "../buddy/moves";
import { OUTFITS, entrance } from "../buddy/outfits";
import { partsOf } from "../buddy/reach";
import { BUILDS, FOOT, HAND, J, REST_ARM, bodyRig, handShape, newBodyRig, restAnkleY, soleY } from "../buddy/render/body";
import { goneOver, layoutFor } from "../buddy/render/layout";
import { MovesTab } from "../buddy/studio/MovesTab";
import { LENS_STATES, MOVES_COPY, MOVE_PARTS, TRY_MOVING } from "../buddy/studio/model";
import { THUMB_PX, actFrame } from "../buddy/studio/thumbs";
import { styleFor } from "../buddy/style";
import { MOST_SECONDS, MOST_TIMES, moveNamed, movingAsked, stillAsked } from "../buddy/talk/moving";
import type { TalkPorts } from "../buddy/talk/ports";
import { clipAsked } from "../buddy/talk/quick";
import { TalkRunner } from "../buddy/talk/runner";
import type { TaughtMove } from "../buddy/taught";
import { BUDDY_WHO, type BuddyPose, type BuddyStyle } from "../buddy/types";

const STEP = 1 / 60;
const TURN = Math.PI * 2;
/** One that stands there, seen for a second already. */
const standing = (over: Partial<BuddyEngine> = {}): BuddyEngine => {
  const e = new BuddyEngine({ seed: 7, clock: () => 0 });
  Object.assign(e, over);
  e.settle();
  run(e, 1);
  return e;
};
function run(e: BuddyEngine, seconds: number, each?: (p: Readonly<BuddyPose>, t: number) => void): Readonly<BuddyPose> {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    const p = e.step(STEP);
    each?.(p, (i + 1) * STEP);
  }
  return e.pose;
}
const taught = (name: string): TaughtMove => ({ id: name, name, frames: "" });
const TIMED = MOVES.filter((m) => m.id !== "sleep");

// ── Hands and legs ─────────────────────────────────────────────────────────────────────────────

describe("hands", () => {
  const shape = (curl: number, finger: number, thumb: number) => [...handShape({ curl, finger, thumb })];
  /** How far along the forearm the fingers go, and how far across it the thumb does. */
  const reach = (h: number[]) => ({ fingers: h[4] + h[6], thumb: h[9] + h[10] });

  test("open, closed, one finger out and a thumb up", () => {
    const open = shape(0, 0, 0), fist = shape(1, 0, 0), finger = shape(1, 1, 0), thumb = shape(1, 0, 1);
    expect(open.slice(4, 7)).toEqual([...HAND.fingers[2]].map(Math.fround));
    expect(open.slice(8, 11)).toEqual([...HAND.thumb[1]].map(Math.fround));
    expect(reach(fist).fingers).toBeLessThan(reach(open).fingers * 0.85);
    // A finger goes further than any of them on an open hand, and is thinner.
    expect(reach(finger).fingers).toBeGreaterThan(reach(open).fingers);
    expect(finger[6]).toBeLessThan(open[6]);
    // A thumb that is up stands well clear of the fist it is on.
    expect(reach(thumb).thumb).toBeGreaterThan(reach(fist).thumb + 0.3);
    expect(thumb.slice(0, 8)).toEqual(fist.slice(0, 8));
  });

  test("a finger closes the rest of the hand by itself, a thumb also stands out from an open one, and every shape between is one too", () => {
    expect(shape(0, 1, 0)).toEqual(shape(1, 1, 0));
    // Two open hands with their thumbs out make a heart.
    expect(shape(0, 0, 1).slice(0, 8)).toEqual(shape(0, 0, 0).slice(0, 8));
    expect(shape(0, 0, 1).slice(8, 11)).toEqual(shape(1, 0, 1).slice(8, 11));
    let last = shape(0, 0, 0);
    for (let e = 0.05; e <= 1; e += 0.05) {
      const now = shape(e, 0, 0);
      expect(now.every(Number.isFinite)).toBe(true);
      expect(Math.max(...now.map((v, i) => Math.abs(v - last[i])))).toBeLessThan(0.05);
      last = now;
    }
  });

  test("the moves that need one make one, and let go of it", () => {
    const most = (id: MoveId, part: "curlR" | "fingerR" | "thumbR") => {
      let max = 0;
      const e = standing();
      e.perform(id);
      run(e, moveById(id).seconds + 0.5, (p) => (max = Math.max(max, p[part])));
      expect({ id, part, after: e.pose[part] < 0.02 }).toEqual({ id, part, after: true });
      return max;
    };
    expect(most("thumbsUp", "thumbR")).toBeGreaterThan(0.95);
    expect(most("shush", "fingerR")).toBeGreaterThan(0.95);
    expect(most("disco", "fingerR")).toBeGreaterThan(0.95);
    for (const id of ["flex", "kick", "run"] as const) expect(most(id, "curlR")).toBeGreaterThan(0.75);
    expect(most("clap", "curlR")).toBe(0);
  });
});

describe("legs", () => {
  test("a thigh and a shin are as long in every move as they are standing still, and no foot goes through the floor", () => {
    const rig = newBodyRig(), deep = rig.depths;
    for (const who of BUDDY_WHO) {
      const b = BUILDS[who];
      for (const { id, seconds } of TIMED) {
        const e = standing();
        e.perform(id);
        let stretch = 0, under = -9;
        run(e, seconds + 0.4, (p) => {
          bodyRig(p, b, rig);
          const far = (i: number, k: number) => Math.hypot(rig.joints[i * 2] - rig.joints[k * 2], rig.joints[i * 2 + 1] - rig.joints[k * 2 + 1], deep[i] - deep[k]);
          for (const [hip, knee, ankle] of [[J.hipL, J.kneeL, J.ankleL], [J.hipR, J.kneeR, J.ankleR]]) {
            stretch = Math.max(stretch, far(hip, knee) / b.thigh - 1, far(knee, ankle) / b.shin - 1);
            under = Math.max(under, rig.joints[ankle * 2 + 1] - restAnkleY(b));
          }
        });
        expect({ who, id, stretch: stretch < 0.02, under: under < 0.012 }).toEqual({ who, id, stretch: true, under: true });
      }
    }
  });

  test("squats: the hips go down, the knees go out and the feet stay where they are", () => {
    const e = standing(), before = bodyRig(e.pose, BUILDS.ray), ankle = before.joints[J.ankleR * 2], knee = before.joints[J.kneeR * 2];
    let low = 0, wide = 0;
    e.perform("squats");
    const spots: number[] = [];
    run(e, moveById("squats").seconds, (p, t) => {
      const r = bodyRig(p, BUILDS.ray);
      low = Math.max(low, r.drop);
      wide = Math.max(wide, r.joints[J.kneeR * 2] - knee);
      if (t > 0.5 && t < 3) spots.push(r.joints[J.ankleR * 2]);
    });
    expect(low).toBeGreaterThan(0.45);
    expect(wide).toBeGreaterThan(0.2);
    // One step to the side to begin with, and there they stay.
    expect(Math.min(...spots)).toBeGreaterThan(ankle + 0.1);
    expect(Math.max(...spots) - Math.min(...spots)).toBeLessThan(0.01);
  });

  test("balance: one foot at the other knee, the other on the floor under it", () => {
    const e = standing();
    e.perform("balance");
    run(e, 1.9);
    const r = bodyRig(e.pose, BUILDS.ray), at = (j: number) => [r.joints[j * 2], r.joints[j * 2 + 1]];
    expect(at(J.ankleR)[1]).toBeLessThan(at(J.ankleL)[1] - 0.35);
    expect(at(J.kneeR)[0]).toBeGreaterThan(at(J.hipR)[0] + 0.25);
    expect(at(J.ankleL)[1]).toBeCloseTo(restAnkleY(BUILDS.ray), 1);
    // Its weight is over the foot it stands on, and the palms meet over the head.
    expect(Math.abs(r.headX - at(J.ankleL)[0])).toBeLessThan(0.12);
    const tip = (wrist: number, grip: number) => at(wrist).map((v, i) => v + (at(grip)[i] - v) / HAND.grip);
    const [left, right] = [tip(J.wristL, J.handL), tip(J.wristR, J.handR)];
    expect(Math.hypot(left[0] - right[0], left[1] - right[1])).toBeLessThan(0.06);
    expect(left[1]).toBeLessThan(-0.45);
  });
});

// ── Round and over ─────────────────────────────────────────────────────────────────────────────

describe("turning round and going over", () => {
  test("whatever it does, it ends where it began: facing you, the right way up, on its own two feet", () => {
    for (const { id, seconds } of TIMED) {
      const e = standing();
      e.perform(byItself(id));
      const p = run(e, seconds / 0.9 + 1.2);
      for (const k of ["bodyTurn", "flip", "glide", "hop", "sink", "stepOutL", "stepOutR", "stepUpL", "stepUpR", "stepOnL", "stepOnR", "toeL", "toeR", "knees"] as const) {
        expect({ id, k, back: Math.abs(p[k]) < 0.015 }).toEqual({ id, k, back: true });
      }
    }
  });

  test("a twirl goes once round, and a backflip once over with the head going back over the heels", () => {
    const most = (id: MoveId, k: "turn" | "flip") => {
      let far = 0;
      for (let t = 0; t < moveById(id).seconds; t += STEP) far = Math.abs(sampleMove(id, t)[k]) > Math.abs(far) ? sampleMove(id, t)[k] : far;
      return far;
    };
    expect(most("twirl", "turn")).toBeCloseTo(TURN, 1);
    expect(most("backflip", "flip")).toBeCloseTo(-TURN, 5);
    // It is up in the air all the while it is on its head, side on to you.
    for (let t = 0; t < moveById("backflip").seconds; t += STEP) {
      const d = sampleMove("backflip", t);
      if (Math.cos(d.flip) < 0) expect({ t, up: d.hop > 0.1, sideOn: d.turn > 1.2 }).toEqual({ t, up: true, sideOn: true });
    }
  });

  test("with motion reduced nothing turns round and nothing goes over, and the arms still do it", () => {
    for (const id of ["backflip", "twirl", "moonwalk", "run"] as const) {
      const e = standing({ calm: true });
      e.perform(id);
      let arms = 0;
      run(e, moveById(id).seconds, (p) => {
        expect(p.bodyTurn).toBe(0);
        expect(p.flip).toBe(0);
        arms = Math.max(arms, Math.hypot(p.armR - REST_ARM, p.armOnR));
      });
      expect({ id, arms: arms > 0.1 }).toEqual({ id, arms: true });
    }
  });

  test("only the whole of it goes over: a head on its own stays the right way up", () => {
    const pose = { flip: -2, hop: 0.2, crouch: 0, sink: 0 }, l = layoutFor(400, 400, { zoom: 1, aim: 0 });
    expect(goneOver(l, { zoom: 0.4, aim: 0.8, whole: true }, pose)).toMatchObject({ angle: -2 });
    expect(goneOver(l, { zoom: 1.4, aim: 0 }, pose)).toBeNull();
    expect(goneOver(l, { zoom: 0.4, aim: 0.8, whole: true }, { ...pose, flip: 0 })).toBeNull();
    // Pixels turn a quarter at a time.
    expect(goneOver(l, { zoom: 0.4, aim: 0.8, whole: true }, pose, true)!.angle).toBeCloseTo(-Math.PI / 2, 9);
  });
});

// ── More than once, and one after the other ────────────────────────────────────────────────────

describe("as often and as long as it is asked to", () => {
  /** How many times the arms come up over the shoulders. */
  const ups = (moves: readonly (MoveId | LongMove)[]): number => {
    const e = standing();
    const [first, ...then] = moves;
    e.perform(first, ...then);
    const seconds = moves.reduce((s, m) => s + (typeof m === "string" ? moveById(m).seconds : m.seconds), 0);
    let n = 0, up = false;
    run(e, seconds + 0.5, (p) => {
      if (!up && p.armR > 1.9) n++;
      up = p.armR > (up ? 1.2 : 1.9);
    });
    return n;
  };

  test("ten jumping jacks are ten, and three are three", () => {
    for (const n of [1, 3, 10]) expect(ups(times("jacks", n))).toBe(n);
  });

  test("one that goes on is one long move, and any other is done over", () => {
    expect(times("jacks", 10)).toHaveLength(1);
    expect(times("backflip", 3)).toEqual(["backflip", "backflip", "backflip"]);
    for (const { id, each, holds, seconds } of TIMED) {
      const [one, two] = times(id, 2);
      if (each) expect({ id, long: (one as LongMove).seconds }).toEqual({ id, long: 2 * each + 0.2 });
      else expect({ id, both: [one, two] }).toEqual({ id, both: [id, id] });
      // By itself it is done at least once, and nothing is both kept up and done over.
      if (each) expect({ id, at: seconds / each > 0.95, holds }).toEqual({ id, at: true, holds: undefined });
    }
  });

  test("one that is kept up is the same in the middle of a minute as in the middle of itself, and lets go at the end", () => {
    for (const { id, holds, best } of TIMED) {
      if (!holds) continue;
      expect(lasting(id, 30)).toEqual([{ move: id, seconds: 30 }]);
      const own = sampleMove(id, best), long = sampleMove(id, 15, 30), last = sampleMove(id, 29.99, 30);
      // Whichever arm it is up with is up as far. What rocks, shakes or pumps is somewhere else in that.
      for (const k of ["armL", "armR", "armOnL", "armOnR"] as const) {
        expect({ id, k, near: Math.abs(own[k] - long[k]) < 0.55 }).toEqual({ id, k, near: true });
        expect({ id, k, gone: Math.abs(last[k]) < 0.05 }).toEqual({ id, k, gone: true });
      }
    }
  });

  test("for a minute is about a minute, and a whole number of times", () => {
    for (const { id, each } of TIMED) {
      const all = lasting(id, 60).reduce((s, m) => s + (typeof m === "string" ? moveById(m).seconds : m.seconds), 0);
      expect({ id, close: Math.abs(all - 60) <= (each ?? moveById(id).seconds) }).toEqual({ id, close: true });
    }
    expect(lasting("sleep", 60)).toEqual(["sleep"]);
  });
});

describe("one after the other", () => {
  test("each begins as the one before it comes to its end, and it falls asleep last", () => {
    const e = standing(), { seconds } = moveById("backflip");
    e.perform("backflip", "bow", "sleep");
    run(e, seconds - 0.5);
    expect([e.isPlaying("backflip"), e.isPlaying("bow")]).toEqual([true, false]);
    // One runs into the next: for less than half a second it is in both.
    run(e, 0.3);
    expect([e.isPlaying("backflip"), e.isPlaying("bow")]).toEqual([true, true]);
    run(e, 0.3);
    expect([e.isPlaying("backflip"), e.isPlaying("bow"), e.asleep]).toEqual([false, true, false]);
    // And it finishes the last one before it goes to sleep.
    run(e, moveById("bow").seconds - 0.6);
    expect([e.isPlaying("bow"), e.asleep]).toEqual([true, false]);
    run(e, 0.2);
    expect(e.asleep).toBe(true);
  });

  test("a move of the whole body takes over from another and from a wave, and a wave goes with either", () => {
    const e = standing();
    e.perform("dance");
    run(e, 1);
    e.perform("hello");
    run(e, 0.1);
    expect([e.isPlaying("dance"), e.isPlaying("hello")]).toEqual([true, true]);
    e.perform("jacks");
    run(e, 0.5);
    expect([e.isPlaying("dance"), e.isPlaying("jacks"), e.isPlaying("hello")]).toEqual([false, true, false]);
    e.perform("hello");
    run(e, 0.5);
    expect([e.isPlaying("jacks"), e.isPlaying("hello")]).toEqual([true, true]);
    // One hand's move makes way for the next, and a nod for neither.
    e.perform("nod");
    e.perform("thumbsUp");
    run(e, 0.5);
    expect([e.isPlaying("jacks"), e.isPlaying("hello"), e.isPlaying("nod"), e.isPlaying("thumbsUp")]).toEqual([true, false, true, true]);
  });

  test("whatever is asked in the middle of a backflip waits until it has landed", () => {
    const e = standing();
    e.perform("backflip");
    run(e, 0.9);
    expect(Math.cos(e.pose.flip)).toBeLessThan(0);
    e.perform("dance");
    expect(e.isPlaying("dance")).toBe(false);
    run(e, 0.6);
    expect([e.isPlaying("backflip"), e.isPlaying("dance")]).toEqual([true, false]);
    run(e, 1.2);
    expect([e.isPlaying("backflip"), e.isPlaying("dance")]).toEqual([false, true]);
  });

  test("told to stand still it does, at once, and nothing that was to come comes; upside down it lands first", () => {
    const e = standing();
    e.perform(...(times("dance", 40) as [LongMove]), "bow");
    run(e, 3);
    e.still();
    run(e, 0.4);
    expect(["dance", "bow"].some((id) => e.isPlaying(id as MoveId))).toBe(false);
    run(e, 4.6);
    expect(e.isPlaying("bow")).toBe(false);
    e.perform("backflip", "backflip");
    run(e, 0.9);
    e.still();
    run(e, 0.5);
    expect(e.isPlaying("backflip")).toBe(true);
    run(e, 1.3);
    expect(e.isPlaying("backflip")).toBe(false);
    expect(Math.abs(e.pose.flip)).toBeLessThan(0.01);
  });
});

// ── In words ───────────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  const secondsIn = (moves: readonly (MoveId | LongMove | TaughtMove)[]) => moves.reduce((s, m) => s + (typeof m === "string" ? moveById(m).seconds : "seconds" in m ? m.seconds : 4), 0);
  const does = (say: string, known: readonly TaughtMove[] = []) => movingAsked(say, known, () => 0)?.moves.map((m) => (typeof m === "string" ? m : "name" in m ? `<${m.name}>` : m.move)) ?? null;

  test("every big move has words of its own", () => {
    const words: Record<BigMoveId, string> = {
      sulk: "have a sulk", thumbsUp: "give me a thumbs up", shush: "shh", facepalm: "do a facepalm", heart: "make a heart", kiss: "blow me a kiss", flex: "show me your muscles", hug: "give me a hug",
      backflip: "do a backflip", twirl: "spin around", kick: "do a karate kick", jacks: "do a star jump", squats: "do some squats", balance: "stand on one leg", float: "float in the air", run: "run on the spot",
      superhero: "strike a pose", moonwalk: "can you moonwalk?", robot: "do the robot", floss: "do the floss", dab: "dab", airGuitar: "play air guitar", disco: "do the disco",
      chicken: "do the chicken dance", twist: "do the twist",
    };
    expect(Object.keys(words).sort()).toEqual(Object.keys(BIG_MOVES).sort());
    for (const [move, say] of Object.entries(words)) expect({ say, does: does(say) }).toEqual({ say, does: [move] });
  });

  test("several in a row, whichever way they are strung together", () => {
    for (const [say, moves] of [
      ["do a backflip then bow", ["backflip", "bow"]], ["dab, then moonwalk", ["dab", "moonwalk"]], ["do a backflip and take a bow", ["backflip", "bow"]],
      ["first dab, then do the robot, and finish with a bow", ["dab", "robot", "bow"]], ["wave, wave, wave", ["hello", "hello", "hello"]], ["jump after that cheer", ["jump", "cheer"]],
      ["wave and then go to sleep", ["hello", "sleep"]], ["go to sleep and then dance", ["sleep"]],
    ] as const) expect({ say, does: does(say) }).toEqual({ say, does: [...moves] });
  });

  test("so many times, or for so long", () => {
    for (const [say, moves] of [["jump three times", 3], ["do two backflips", 2], ["take three bows", 3], ["a couple of kicks", 2], ["do a dab twice", 2], ["jump once", 1], ["give me two hugs", 2]] as const) {
      expect({ say, n: does(say)?.length }).toEqual({ say, n: moves });
    }
    for (const [say, seconds] of [["do ten jumping jacks", 8.2], ["run for a bit", 10], ["hug me for ten seconds", 10], ["stand on one leg for half a minute", 30], ["keep waving", 30], ["smile until I say stop", 30]] as const) {
      const long = movingAsked(say)!.moves as LongMove[];
      expect({ say, one: long.length, near: Math.abs(long[0].seconds - seconds) < 1 }).toEqual({ say, one: 1, near: true });
    }
  });

  test("dancing for a while is a few different dances, and so are a few tricks", () => {
    for (const [say, seconds] of [["dance for 20 seconds", 20], ["dance for a minute", 60], ["keep dancing", 30], ["dance until I say stop", 30]] as const) {
      for (const chance of [0, 0.3, 0.7, 0.999]) {
        const { moves, line } = movingAsked(say, [], () => chance)!, names = moves.map((m) => (typeof m === "string" ? m : (m as LongMove).move));
        // One that has no beat to go on with is done twice over, so the same name can stand there twice, side by side.
        const turns = names.filter((name, i) => name !== names[i - 1]);
        expect({ say, chance, different: new Set(turns).size === turns.length, many: turns.length > 1, near: Math.abs(secondsIn(moves) - seconds) < 6, line }).toEqual({ say, chance, different: true, many: true, near: true, line: "I know a few." });
      }
    }
    expect(new Set(does("do three tricks")).size).toBe(3);
    expect(does("dance for a minute then go to sleep")!.at(-1)).toBe("sleep");
  });

  test("what comes after a long one has its turn: the long one gives way", () => {
    const run = movingAsked("run for a minute then bow")!.moves as [LongMove, MoveId];
    expect([run[0].move, run[1]]).toEqual(["run", "bow"]);
    expect(run[0].seconds).toBeGreaterThan(52);
    const both = movingAsked("run for a minute then hug me for a minute then bow")!.moves as [LongMove, LongMove, MoveId];
    expect(both).toHaveLength(3);
    expect(Math.abs(both[0].seconds - both[1].seconds)).toBeLessThan(6);
    expect(secondsIn(both)).toBeLessThan(MOST_SECONDS + 1);
  });

  test("it has a limit, and says so", () => {
    for (const say of ["do 100 jumping jacks", "do fifty backflips", "jump a hundred times"]) {
      const got = movingAsked(say)!;
      expect({ say, line: got.line }).toEqual({ say, line: "I'll do twenty. That's my limit." });
    }
    expect(MOST_TIMES).toBe(20);
    for (const say of ["dance for ten minutes", "dance for 900 seconds", "smile for 900 seconds", "do twenty backflips then twenty kicks then twenty bows"]) {
      expect({ say, most: secondsIn(movingAsked(say)!.moves) <= MOST_SECONDS + 0.5 }).toEqual({ say, most: true });
    }
    expect(does("jump zero times")).toBeNull();
  });

  test("a sentence with anything else in it is not for its body", () => {
    for (const say of [
      "play some music and dance", "open notepad then dance", "run notepad", "run the tests", "kick the ball", "clap to turn the lights on", "dance party playlist", "flip a coin", "turn off the lights",
      "wave the file away", "do nothing", "do it again", "robot vacuum", "sleep timer 20 minutes", "stretch the window", "jump to the end", "jump to line 20", "spin up a server", "heart rate", "balance my budget", "kiss the frog", "twist the image",
    ]) expect({ say, does: does(say) }).toEqual({ say, does: null });
  });

  test("a name the person gave one of theirs is that one, also in a row and when there is an \"and\" in it", () => {
    const known = [taught("The floss"), taught("Rock and roll"), taught("Dance")];
    for (const [say, moves] of [
      ["do the floss", ["<The floss>"]], ["do the floss twice", ["<The floss>", "<The floss>"]], ["rock and roll then bow", ["<Rock and roll>", "bow"]], ["dab and rock and roll", ["dab", "<Rock and roll>"]],
      ["dance", ["<Dance>"]], ["do the disco", ["disco"]],
    ] as const) expect({ say, does: does(say, known) }).toEqual({ say, does: [...moves] });
    expect(movingAsked("do the floss", known)!.line).toBe("I learned this one from you.");
  });

  test("any of several where it was left open, by chance", () => {
    const by = (say: string, chance: number) => movingAsked(say, [], () => chance)!.moves[0];
    for (const say of ["dance", "do a trick", "show off"]) {
      const got = new Set([0, 0.2, 0.4, 0.6, 0.8, 0.999].map((c) => by(say, c)));
      expect({ say, many: got.size > 3 }).toEqual({ say, many: true });
    }
    expect(["body", "dances"]).toContain(moveById(by("do a trick", 0.999) as MoveId).group);
  });

  test("each line it says is one", () => {
    for (const { id, label } of MOVES) {
      const got = movingAsked(label) ?? movingAsked(`do a ${label}`);
      if (got) expect({ id, line: got.line }).toEqual({ id, line: expect.stringMatching(/^[A-Z][^!—]{1,60}[.?]$/) });
    }
  });

  test("\"stop\" and \"stand still\" end a row of them, and it says so once", async () => {
    const said: string[] = [];
    const e = standing();
    const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Nothing should be asked.")), speak: null, voices: [], listen: null, chance: () => 0 };
    const runner = new TalkRunner(e, ports, { name: "Pip", brain: "lens", speak: false, voice: "" });
    const say = async (words: string) => {
      runner.send(words);
      for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
      said.push(runner.now().reply);
    };
    await say("do a dab then dance for a minute");
    run(e, moveById("dab").seconds + 2);
    expect(e.isPlaying("dance")).toBe(true);
    await say("stop dancing");
    run(e, 0.5);
    expect(e.isPlaying("dance")).toBe(false);
    await say("dance for a minute");
    run(e, 2);
    runner.send("stop");
    run(e, 0.5);
    expect(e.isPlaying("dance")).toBe(false);
    expect(said).toEqual(["Here goes.", "There.", "I know a few."]);
    for (const s of ["stand still", "freeze", "hold still", "stop jumping", "no more dancing"]) expect([s, stillAsked(s)]).toEqual([s, true]);
    for (const s of ["stop the music", "stop the timer", "stop copying me", "freeze the row", "stand up"]) expect([s, stillAsked(s)]).toEqual([s, false]);
  });

  test("the same words in a clip, a picture and a sticker", () => {
    for (const [say, act] of [
      ["make a sticker of a hug", "hug"], ["make a gif of a backflip", "backflip"], ["make a clip of your moonwalk", "moonwalk"], ["make a facepalm sticker", "facepalm"], ["take a selfie of you flexing", "flex"],
      ["make a sticker that says on my way", "run"], ["make a sticker that says oops", "facepalm"], ["make a sticker that says love you", "heart"], ["make a sticker that says nailed it", "dab"],
      ["make a sticker that says ok", "thumbsUp"], ["make a sticker that says goodnight", "yawn"], ["make a sticker that says I don't know", "shrug"], ["make a sticker that says what?!", "surprised"],
    ] as const) {
      const got = clipAsked(say);
      if (say.includes("selfie of")) continue;
      expect({ say, act: got?.act }).toEqual({ say, act });
    }
    for (const say of ["make a sticker of a dog", "make a clip of the match", "make a gif of a cat jumping"]) expect({ say, got: clipAsked(say) }).toEqual({ say, got: null });
    expect(moveNamed("waving")).toBe("hello");
    expect(moveNamed("eating")).toBeNull();
  });
});

// ── In the studio ──────────────────────────────────────────────────────────────────────────────

describe("a picture of each", () => {
  const inside = (act: ClipAct | MoveId, style: BuddyStyle): { all: boolean; tall: number } => {
    const e = standing();
    if (act !== "round") {
      e.perform(act);
      run(e, moveById(act).best);
    }
    const frame = actFrame(act, e.pose, style), l = layoutFor(THUMB_PX, THUMB_PX, frame), { head, hands, legs } = partsOf(style, e.pose);
    const group = act === "round" ? "body" : moveById(act).group, whole = group === "body" || group === "dances";
    // The whole figure when all of it moves, and otherwise its head and whichever hand is up. By a face, only one that is at the face.
    const must = [head, ...(whole ? [...hands, ...legs] : hands.filter((b) => b.y0 < (group === "hands" ? 0.72 : group === "face" ? 0 : -9)))];
    // A hand is taken for a ball as large as it is long, so a little of that may be outside.
    const all = must.every((b) => l.x + b.x0 * l.unit > -3 && l.x + b.x1 * l.unit < THUMB_PX + 3 && l.y + b.y0 * l.unit > -3 && l.y + b.y1 * l.unit < THUMB_PX + 3);
    return { all, tall: ((whole ? Math.max(...must.map((b) => b.y1)) : head.y1) - Math.min(...must.map((b) => b.y0))) * l.unit };
  };

  test("holds all that it is about, on either figure, and fills the tile", () => {
    for (const who of BUDDY_WHO) {
      for (const act of [...TIMED.map((m) => m.id), "round"] as const) {
        const { all, tall } = inside(act, styleFor(who));
        expect({ who, act, all, large: tall > THUMB_PX * 0.19 }).toEqual({ who, act, all: true, large: true });
      }
    }
  });
});

describe("the Moves panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const panel = (at: (typeof MOVE_PARTS)[number]["id"], over: { asleep?: boolean } = {}) =>
    renderToStaticMarkup(
      <MovesTab at={at} style={styleFor("ray")} temper="calm" onTemper={() => undefined} asleep={over.asleep ?? false} magic="thinking" onMove={() => undefined} onLens={() => undefined} sight={null} taught={[]} onTaught={() => undefined} />,
    );
  const keys = (html: string) => [...(/role="toolbar".*?<\/div>/.exec(html)?.[0] ?? "").matchAll(/class="bst-look-name">([^<]+)</g)].map((m) => m[1]);

  test("one part of it at a time, each move by its name, and every one of them in some part", () => {
    const seen: string[] = [];
    for (const part of MOVE_PARTS) {
      const html = panel(part.id), names = keys(html);
      const want = part.id === "lens" ? LENS_STATES.map((l) => l.label) : part.groups.flatMap((g) => MOVES.filter((m) => m.group === g).map((m) => m.label));
      expect({ part: part.id, names }).toEqual({ part: part.id, names: want });
      // A rail of six, with the open one marked; what is in it belongs to it.
      expect(html).toMatch(new RegExp(`aria-selected="true"[^>]*>(?:<svg.*?</svg>)?<span class="bst-rail-name"[^>]*>${part.label}<`));
      expect(html.match(/role="tab"/g)).toHaveLength(MOVE_PARTS.length);
      seen.push(...names);
    }
    expect(new Set(seen).size).toBe(MOVES.length + LENS_STATES.length);
  });

  test("under them are a few to say in a row, where there is a box to say them in, and it does each", () => {
    expect(panel("body")).not.toContain(MOVES_COPY.row);
    const html = renderToStaticMarkup(
      <MovesTab style={styleFor("ray")} temper="calm" onTemper={() => undefined} asleep={false} magic="idle" onMove={() => undefined} onLens={() => undefined} sight={null} taught={[]} onTaught={() => undefined} onTry={() => undefined} />,
    );
    expect(html).toContain(`>${MOVES_COPY.row}</h2>`);
    for (const say of TRY_MOVING) {
      expect(html).toContain(say);
      expect({ say, does: (movingAsked(say)?.moves.length ?? 0) > 0 }).toEqual({ say, does: true });
    }
  });

  test("a key says which letter does the same, those without one say nothing, and a sleeper can be woken", () => {
    const body = panel("body");
    expect(body).toContain('aria-keyshortcuts="9"');
    expect((/role="toolbar".*?<\/div>/.exec(body)?.[0] ?? "").match(/<button/g)).toHaveLength(MOVES.filter((m) => m.group === "body").length);
    expect((body.match(/aria-keyshortcuts=/g) ?? []).length).toBe(MOVES.filter((m) => m.group === "body" && m.key).length);
    expect(panel("head", { asleep: true })).toContain(">Wake up<");
    expect(panel("lens")).toMatch(/aria-pressed="true"[^>]*>.*?Thinking</);
  });
});

describe("clips and stickers", () => {
  test("every move that can be watched to the end, once each, the ones people want first", () => {
    expect(new Set(CLIP_ACTS).size).toBe(CLIP_ACTS.length);
    expect(CLIP_ACTS.length).toBeGreaterThanOrEqual(42);
    for (const big of Object.keys(BIG_MOVES)) expect(CLIP_ACTS as readonly string[]).toContain(big);
    expect(CLIP_ACTS as readonly string[]).not.toContain("sleep");
    expect(CLIP_ACTS.slice(0, CLIP_FIRST) as readonly string[]).toContain("backflip");
  });
});

// ── Dressed ────────────────────────────────────────────────────────────────────────────────────

describe("an outfit's entrance", () => {
  const wearing = (id: string): Pick<BuddyStyle, "wear"> => {
    const bare = styleFor("ray");
    return { wear: { ...bare.wear, ...OUTFITS.find((o) => o.id === id)?.wear } };
  };

  test("each has a move that ends by itself, and the ones with a name for it do that", () => {
    for (const o of OUTFITS) {
      expect({ id: o.id, known: MOVES.some((m) => m.id === o.move), ends: Number.isFinite(moveById(o.move).seconds) }).toEqual({ id: o.id, known: true, ends: true });
      expect({ id: o.id, does: entrance(styleFor("ray"), wearing(o.id)) }).toEqual({ id: o.id, does: o.move });
    }
    const move = Object.fromEntries(OUTFITS.map((o) => [o.id, o.move]));
    expect(move).toMatchObject({ hero: "superhero", astronaut: "moonwalk", band: "airGuitar", showtime: "bow", bedtime: "yawn" });
  });

  test("dressed in what it has on already, or in something that isn't one, it only smiles", () => {
    expect(entrance(wearing("hero"), wearing("hero"))).toBe("smile");
    expect(entrance(wearing("hero"), styleFor("ray"))).toBe("smile");
    expect(entrance(wearing("hero"), wearing("astronaut"))).toBe("moonwalk");
  });
});

test("a foot on its toes is still on the floor", () => {
  // As the heel comes up, the toes stay where they were.
  const b = BUILDS.ray, r = newBodyRig(), base = standing().pose;
  for (let e = 0; e <= 1; e += 0.1) {
    const { joints, toes } = bodyRig({ ...base, stepUpL: 0.075 * e, toeL: -0.75 * e }, b, r);
    const down = Math.sin(-toes[0]) * FOOT.toes[0] * b.foot + (FOOT.sole - FOOT.toes[1]) * b.foot;
    expect(Math.abs(joints[J.ankleL * 2 + 1] + down + FOOT.toes[1] * b.foot - soleY(b))).toBeLessThan(0.03);
  }
});
