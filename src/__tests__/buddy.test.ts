// Lens Buddy (src/buddy, docs/plans/lens-buddy.md): the maths, the body, the moves, the engine, the
// voice reactions and the link to what Lens is doing. All pure: no canvas, no microphone.
import { describe, expect, test } from "bun:test";
import {
  ARM_SWING, BuddyEngine, ELBOW_BEND, GAZE_JUMP, HOP_MAX, LEVEL_FEEL, LEVEL_FPS, MAX_STEP_S, MOVE_IDS, POINTER_LAPSE_S, SWAY_MAX,
} from "../buddy/engine";
import { LENS_EVENTS, stateFromEvent } from "../buddy/lensLink";
import { MOOD_LABEL, MOOD_SECONDS, MOVES, mood, moveById, moveForKey, sampleMove, sleeping, talking, type MoveId } from "../buddy/moves";
import {
  AHEAD, BUILDS, CROUCH_DROP, FOOT, HAND, HOP_HIGH, J, JOINTS, REST_ARM, REST_FORE,
  armPoseFor, armWays, bodyRig, newBodyRig, reachFor, restAnkleY, soleY, thumbWay,
  type ArmPose, type BodyPose, type BodyRig, type Build,
} from "../buddy/render/body";
import { HEAD_H } from "../buddy/render/layout";
import { DEG, Spring, lid, seeded, smooth, swell } from "../buddy/spring";
import { BUDDY_LEVELS, BUDDY_WHO, DEFAULT_RIG, addDelta, noDelta, type BuddyPose, type MagicState, type PoseDelta, type TalkPhase } from "../buddy/types";
import { SILENCE_DB, VoiceReactor, loudness } from "../buddy/voice";
import { WEAR } from "../buddy/wear";
import { AI_EVENT, MAGIC_STALE_MS, ONE_SHOT_MS, bubbleText } from "../pets/life/magicLink";

const FRAME = 1 / 60;
/** Steps the engine for `seconds` at 60 fps and hands every pose to `each`. */
function run(engine: BuddyEngine, seconds: number, each?: (p: Readonly<BuddyPose>, t: number) => void): Readonly<BuddyPose> {
  const frames = Math.round(seconds / FRAME);
  let p = engine.pose;
  for (let i = 0; i < frames; i++) {
    p = engine.step(FRAME);
    each?.(p, (i + 1) * FRAME);
  }
  return p;
}
const finite = (p: Readonly<BuddyPose>) => Object.values(p).every((v) => Number.isFinite(v));
const STATES: MagicState[] = ["idle", "thinking", "acting", "waiting", "done", "error"];
/** A delta with −0 written as 0, so "adds nothing" can be compared whole. */
const plain = <T,>(d: T): T => JSON.parse(JSON.stringify(d));

/** A body standing at rest: arms at the sides, feet on the ground. */
const standing = (): BodyPose => ({
  armL: REST_ARM, foreL: REST_FORE, armR: REST_ARM, foreR: REST_FORE, hop: 0, sway: 0, crouch: 0, bodyShift: 0, breath: 0,
});
/** The body a delta makes, on top of standing. */
const posed = (d: PoseDelta): BodyPose => ({
  ...d, bodyShift: 0, breath: 0,
  armL: REST_ARM + d.armL, foreL: REST_FORE + d.foreL, armR: REST_ARM + d.armR, foreR: REST_FORE + d.foreR, hop: Math.max(0, d.hop),
});
/** The same body with one arm held like this. */
const armed = (side: "L" | "R", a: ArmPose): BodyPose => ({ ...standing(), [`arm${side}`]: a.arm, [`armOn${side}`]: a.armOn, [`fore${side}`]: a.fore, [`foreOn${side}`]: a.foreOn });
/** One joint of a rig, as [x, y]. */
const at = (rig: { joints: Float32Array }, joint: number): [number, number] => [rig.joints[joint * 2], rig.joints[joint * 2 + 1]];
/** How far apart two joints are, and how far apart they look. */
const long = (r: BodyRig, a: number, c: number): number => Math.hypot(at(r, a)[0] - at(r, c)[0], at(r, a)[1] - at(r, c)[1], r.depths[a] - r.depths[c]);
const looks = (r: BodyRig, a: number, c: number): number => Math.hypot(at(r, a)[0] - at(r, c)[0], at(r, a)[1] - at(r, c)[1]);
/** Which way a hand's thumb is: out to its own side, down, and towards the viewer. */
const thumb = (r: BodyRig, side: "L" | "R"): [number, number, number] => (side === "L" ? [-r.palms[0], r.palms[1], r.palms[2]] : [r.palms[3], r.palms[4], r.palms[5]]);
/** Which way a hand's palm faces, the same three ways. */
const palm = (r: BodyRig, side: "L" | "R"): number[] => {
  const wrist = side === "L" ? J.wristL : J.wristR, grip = side === "L" ? J.handL : J.handR, out = side === "L" ? -1 : 1, t = thumb(r, side), k = 1 / long(r, wrist, grip);
  const w = [(at(r, grip)[0] - at(r, wrist)[0]) * out * k, (at(r, grip)[1] - at(r, wrist)[1]) * k, (r.depths[grip] - r.depths[wrist]) * k];
  return [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]];
};
/** Where a hand's fingertips are: they carry straight on from the palm, and it grips part way along. */
const tips = (rig: { joints: Float32Array }, side: "L" | "R"): [number, number] => {
  const wrist = at(rig, side === "L" ? J.wristL : J.wristR), grip = at(rig, side === "L" ? J.handL : J.handR);
  return [wrist[0] + (grip[0] - wrist[0]) / HAND.grip, wrist[1] + (grip[1] - wrist[1]) / HAND.grip];
};
/** The highest and widest a channel gets over a whole clip. */
function peak(id: MoveId, pick: (d: PoseDelta) => number): { max: number; min: number } {
  let max = -Infinity, min = Infinity;
  for (let t = 0; t <= moveById(id).seconds; t += 1 / 120) {
    const v = pick(sampleMove(id, t));
    max = Math.max(max, v);
    min = Math.min(min, v);
  }
  return { max, min };
}

describe("maths", () => {
  test("smooth, swell and lid stay inside 0…1 and are 0 outside their span", () => {
    expect(smooth(0, 1, -1)).toBe(0);
    expect(smooth(0, 1, 2)).toBe(1);
    expect(smooth(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    for (let t = -0.5; t <= 2.5; t += 0.01) {
      const s = swell(t, 2, 0.2, 0.4);
      const l = lid(t, 0.5, 0.25);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThanOrEqual(1);
    }
    expect(swell(0, 2, 0.2, 0.4)).toBe(0);
    expect(swell(2, 2, 0.2, 0.4)).toBe(0);
    expect(swell(1, 2, 0.2, 0.4)).toBe(1);
    expect(lid(0.5, 0.5, 0.25)).toBe(0);
    expect(lid(0.75, 0.5, 0.25)).toBe(0);
  });

  test("a lid shuts faster than it opens", () => {
    // Shut at 38 % of the blink; 62 % of it is the opening.
    expect(lid(0.38 * 0.2, 0, 0.2)).toBeCloseTo(1, 6);
    expect(lid(0.19 * 0.2, 0, 0.2)).toBeCloseTo(lid((0.38 + 0.31) * 0.2, 0, 0.2), 6);
  });

  test("the spring reaches its target and never rings", () => {
    const s = new Spring(0);
    let last = 0;
    for (let i = 0; i < 240; i++) {
      const v = s.step(1, FRAME, 8);
      expect(v).toBeGreaterThanOrEqual(last - 1e-9); // from rest it only ever approaches
      expect(v).toBeLessThanOrEqual(1 + 1e-9);
      last = v;
    }
    expect(last).toBeCloseTo(1, 4);
  });

  test("the spring is exact: one long step lands where many short ones do", () => {
    const a = new Spring(0.3);
    const b = new Spring(0.3);
    a.velocity = b.velocity = -2;
    a.step(1, 0.2, 6);
    for (let i = 0; i < 200; i++) b.step(1, 0.001, 6);
    expect(a.value).toBeCloseTo(b.value, 9);
    expect(a.velocity).toBeCloseTo(b.velocity, 9);
  });

  test("the spring survives a huge step and a step of nothing", () => {
    const s = new Spring(5);
    expect(s.step(1, 0, 6)).toBe(5);
    expect(s.step(1, 1e6, 6)).toBeCloseTo(1, 9);
    expect(Number.isFinite(s.velocity)).toBe(true);
  });

  test("the seeded generator repeats, and different seeds differ", () => {
    const a = seeded(7), b = seeded(7), c = seeded(8);
    const xs = Array.from({ length: 50 }, () => a());
    expect(Array.from({ length: 50 }, () => b())).toEqual(xs);
    expect(Array.from({ length: 50 }, () => c())).not.toEqual(xs);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  test("layering deltas: turns add, lids take the stronger, the firmer look wins", () => {
    const a = noDelta(), b = noDelta(), c = noDelta();
    a.yaw = 0.1; a.blinkL = 0.4; a.look = { x: 1, y: 0 }; a.lookWeight = 0.3;
    b.yaw = 0.2; b.blinkL = 0.9; b.look = { x: -1, y: 0 }; b.lookWeight = 0.8;
    c.blinkL = 0.1; c.look = { x: 0.5, y: 0.5 }; c.lookWeight = 0.2;
    const d = addDelta(addDelta(addDelta(noDelta(), a), b), c);
    expect(d.yaw).toBeCloseTo(0.3, 9);
    expect(d.blinkL).toBe(0.9);
    expect(d.look).toEqual({ x: -1, y: 0 });
    expect(d.lookWeight).toBe(0.8);
  });
});

describe("moves", () => {
  test("every move has its own id and name in plain words, and every key plays one", () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    expect(new Set(MOVES.map((m) => m.label)).size).toBe(MOVES.length);
    const keys = MOVES.flatMap((m) => m.key ?? []);
    expect(new Set(keys).size).toBe(keys.length);
    // The letters, and the digits Lens's own states and the reel leave over. There are more moves than that.
    expect([...keys].sort().join("")).toBe("6789ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    // Sentence case, no full stop, no exclamation mark (VOICE_AND_STYLE §2).
    for (const m of MOVES) expect(m.label).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/);
    expect(MOVE_IDS).toEqual(MOVES.map((m) => m.id));
  });

  test("the moment that shows a move best is inside it, and shows something", () => {
    for (const m of MOVES) {
      expect({ id: m.id, inside: m.best > 0 && m.best < m.seconds }).toEqual({ id: m.id, inside: true });
      const d = m.id === "sleep" ? sleeping(m.best) : sampleMove(m.id, m.best);
      const most = Math.max(...Object.entries(d).map(([k, v]) => (typeof v === "number" && k !== "energy" && k !== "brisk" ? Math.abs(v) : 0)));
      expect({ id: m.id, most: most > 0.1 }).toEqual({ id: m.id, most: true });
    }
  });

  test("a clip adds nothing before it starts or after it ends", () => {
    for (const m of MOVES) {
      if (!Number.isFinite(m.seconds)) continue;
      for (const t of [-1, 0, m.seconds, m.seconds + 0.001, m.seconds + 5]) {
        expect({ id: m.id, t, d: plain(sampleMove(m.id, t)) }).toEqual({ id: m.id, t, d: noDelta() });
      }
    }
  });

  test("every clip stays inside what a neck, two lids and a body can do", () => {
    for (const m of MOVES) {
      if (!Number.isFinite(m.seconds)) continue;
      for (let t = 0; t <= m.seconds; t += 1 / 120) {
        const d = sampleMove(m.id, t);
        for (const k of ["blinkL", "blinkR", "smile", "squint", "iris", "lookWeight", "crouch"] as const) {
          expect(d[k]).toBeGreaterThanOrEqual(0);
          expect(d[k]).toBeLessThanOrEqual(1);
        }
        // A neck turns and tips no more than 25 degrees. Only a bow takes the head further down.
        for (const k of ["yaw", "roll"] as const) expect(Math.abs(d[k])).toBeLessThan(25 * DEG);
        expect(Math.abs(d.pitch)).toBeLessThan((m.id === "bow" ? 30 : 25) * DEG);
        expect(Math.abs(d.lift)).toBeLessThan(0.05);
        expect(Math.abs(d.lean)).toBeLessThan(0.1);
        if (d.look) {
          expect(Math.abs(d.look.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(d.look.y)).toBeLessThanOrEqual(1);
        }
        // Feet leave the ground and come back; they never go through it.
        expect(d.hop).toBeGreaterThanOrEqual(0);
        expect(d.hop).toBeLessThanOrEqual(HOP_MAX);
        expect(Math.abs(d.sway)).toBeLessThan(SWAY_MAX);
        // An arm swings from a little across the body to nearly straight up, and an elbow bends, it never folds flat.
        for (const side of ["L", "R"] as const) {
          const arm = REST_ARM + d[`arm${side}`], fore = REST_FORE + d[`fore${side}`];
          expect(arm).toBeGreaterThan(ARM_SWING[0]);
          expect(Math.hypot(arm, d[`armOn${side}`])).toBeLessThan(ARM_SWING[1]);
          expect(Math.hypot(fore, d[`foreOn${side}`])).toBeLessThan(ELBOW_BEND);
        }
        // Every joint stays a number whichever body wears the move.
        for (const who of BUDDY_WHO) expect(bodyRig(posed(d), BUILDS[who]).joints.every((v) => Number.isFinite(v))).toBe(true);
      }
    }
  });

  test("the held poses stay inside the same limits: no mood, talk or sleep asks an arm for more than it has", () => {
    const asked: PoseDelta[] = [];
    for (let t = 0; t <= 12; t += 1 / 30) {
      for (const s of STATES) asked.push(mood(s, t));
      for (const phase of ["listening", "thinking", "speaking"] as const) asked.push(talking(phase, t), talking(phase, t, t % 0.7));
      asked.push(sleeping(t));
    }
    for (const d of asked) {
      for (const side of ["L", "R"] as const) {
        const arm = REST_ARM + d[`arm${side}`], fore = REST_FORE + d[`fore${side}`];
        expect(arm).toBeGreaterThan(ARM_SWING[0]);
        expect(Math.hypot(arm, d[`armOn${side}`])).toBeLessThan(ARM_SWING[1]);
        // What is asked is what is shown: the engine never has to stop an elbow short of a pose.
        expect(Math.hypot(fore, d[`foreOn${side}`])).toBeLessThan(ELBOW_BEND);
      }
      expect(d.hop).toBeGreaterThanOrEqual(0);
      expect(d.hop).toBeLessThanOrEqual(HOP_MAX);
      expect(Math.abs(d.sway)).toBeLessThan(SWAY_MAX);
      expect(d.crouch).toBeGreaterThanOrEqual(0);
      expect(d.crouch).toBeLessThanOrEqual(1);
    }
    // The highest anything goes is a jump, and the engine lets it get there.
    expect(HOP_MAX).toBe(HOP_HIGH);
    expect(peak("jump", (d) => d.hop).max).toBeCloseTo(HOP_HIGH, 3);
  });

  test("a blink shuts both eyes all the way; a wink shuts one", () => {
    const peak = (id: "blink" | "blinkTwice" | "winkLeft" | "winkRight", k: "blinkL" | "blinkR") => {
      let max = 0;
      for (let t = 0; t <= moveById(id).seconds; t += 1 / 240) max = Math.max(max, sampleMove(id, t)[k]);
      return max;
    };
    expect(peak("blink", "blinkL")).toBeGreaterThan(0.97);
    expect(peak("blink", "blinkR")).toBeGreaterThan(0.97);
    expect(peak("winkLeft", "blinkL")).toBeGreaterThan(0.97);
    expect(peak("winkLeft", "blinkR")).toBeLessThan(0.25);
    expect(peak("winkRight", "blinkR")).toBeGreaterThan(0.97);
    expect(peak("winkRight", "blinkL")).toBeLessThan(0.25);
  });

  test("blink twice has two shuts with open eyes between", () => {
    const at = (t: number) => sampleMove("blinkTwice", t).blinkL;
    expect(at(0.08)).toBeGreaterThan(0.9);
    expect(at(0.29)).toBeLessThan(0.1);
    expect(at(0.44)).toBeGreaterThan(0.9);
  });

  test("look around goes left, then right, then comes back", () => {
    expect(sampleMove("lookAround", 0.9).look!.x).toBeLessThan(-0.8);
    expect(sampleMove("lookAround", 2.2).look!.x).toBeGreaterThan(0.8);
    expect(Math.abs(sampleMove("lookAround", 3.15).look!.x)).toBeLessThan(0.1);
  });

  test("keys play moves, in either case, and leave Windows and Lens shortcuts alone", () => {
    expect(moveForKey("b")?.id).toBe("blink");
    expect(moveForKey("Z")?.id).toBe("sleep");
    expect(moveForKey("b", { ctrl: true })).toBeNull();
    expect(moveForKey("b", { alt: true })).toBeNull();
    expect(moveForKey("b", { meta: true })).toBeNull();
    expect(moveForKey("Enter")).toBeNull();
    expect(moveForKey("1")).toBeNull();
    for (const m of MOVES) if (m.key) expect(moveForKey(m.key)?.id).toBe(m.id);
  });

  test("sleeping settles: lids shut, head bowed, lights low", () => {
    expect(plain(sleeping(0))).toEqual(noDelta());
    const d = sleeping(6);
    expect(d.blinkL).toBe(1);
    expect(d.blinkR).toBe(1);
    expect(d.pitch).toBeLessThan(-10 * DEG);
    expect(d.glow).toBeLessThan(0);
    expect(d.energy).toBeLessThan(0);
  });
});

describe("the body", () => {
  const each = (run: (b: Build, who: string) => void) => {
    for (const who of BUDDY_WHO) run(BUILDS[who], who);
  };

  test("it stands on its feet, the same on both sides, a little under six heads tall", () => {
    each((b) => {
      const r = bodyRig(standing(), b);
      for (const [l, rt] of [[J.shoulderL, J.shoulderR], [J.elbowL, J.elbowR], [J.wristL, J.wristR], [J.hipL, J.hipR], [J.kneeL, J.kneeR], [J.ankleL, J.ankleR], [J.footL, J.footR]]) {
        expect(at(r, l)[0]).toBeCloseTo(-at(r, rt)[0], 6);
        expect(at(r, l)[1]).toBeCloseTo(at(r, rt)[1], 6);
      }
      // Top to bottom: shoulders, elbows, wrists; hips, knees, ankles, then the ground.
      for (const chain of [[J.shoulderL, J.elbowL, J.wristL, J.handL], [J.hipL, J.kneeL, J.ankleL]]) {
        for (let i = 1; i < chain.length; i++) expect(at(r, chain[i])[1]).toBeGreaterThan(at(r, chain[i - 1])[1]);
      }
      expect(at(r, J.ankleL)[1]).toBeCloseTo(restAnkleY(b), 6);
      expect(r.ground[1]).toBeCloseTo(soleY(b), 6);
      expect(soleY(b)).toBeGreaterThan(restAnkleY(b));
      expect(r.ground[3]).toBe(0);
      // The head is 0.4 tall and its chin is at 0: crown to sole, in heads. The figure it was drawn from is a little under six.
      const heads = (soleY(b) + HEAD_H) / HEAD_H;
      expect(heads).toBeGreaterThan(5.6);
      expect(heads).toBeLessThan(6);
      // The arms hang a little out from the sides: the wrists are clear of the hips.
      expect(Math.abs(at(r, J.wristL)[0]) - b.armThick[2]).toBeGreaterThan(b.hips[1]);
      // The hands are beside the thighs: they grip below the hip joints, and the fingertips reach a third to half way to the knees.
      expect(at(r, J.handL)[1]).toBeGreaterThan(at(r, J.hipL)[1]);
      const down = (tips(r, "L")[1] - at(r, J.hipL)[1]) / b.thigh;
      expect(down).toBeGreaterThan(0.25);
      expect(down).toBeLessThan(0.55);
      // Each hand mirrors the other, thumbs towards the body.
      expect(tips(r, "L")[0]).toBeCloseTo(-tips(r, "R")[0], 6);
      for (const side of ["L", "R"] as const) expect(thumb(r, side)[0]).toBeLessThan(-0.95);
      expect(r.joints.length).toBe(JOINTS * 2);
    });
  });

  test("the slender body has narrower shoulders, more of a waist, finer limbs and smaller hands and feet, and stands as tall as the broad one", () => {
    const ray = BUILDS.ray, iris = BUILDS.iris;
    expect(iris.shoulder[0]).toBeLessThan(ray.shoulder[0]);
    expect(iris.neck).toBeLessThan(ray.neck);
    expect(iris.chest[1]).toBeLessThan(ray.chest[1]);
    expect(iris.waist[1]).toBeLessThan(ray.waist[1]);
    // A waist: her middle is narrower than her hips by more than his is.
    expect(iris.hips[1] - iris.waist[1]).toBeGreaterThan(ray.hips[1] - ray.waist[1] + 0.01);
    for (let i = 0; i < 3; i++) expect(iris.armThick[i]).toBeLessThan(ray.armThick[i]);
    for (let i = 0; i < 4; i++) expect(iris.legThick[i]).toBeLessThan(ray.legThick[i]);
    expect(iris.hand).toBeLessThan(ray.hand);
    expect(iris.foot).toBeLessThan(ray.foot);
    // Her legs are as long as his, so she is as tall, but for what a smaller foot takes off.
    expect(iris.thigh + iris.shin).toBeCloseTo(ray.thigh + ray.shin, 9);
    expect(Math.abs(soleY(iris) - soleY(ray))).toBeLessThan(0.03);
  });

  test("each body is a body: every part has a size, a limb thins towards its end, and the waist is the narrowest part of the trunk", () => {
    each((b) => {
      for (const v of [b.neck, ...b.slope, ...b.shoulder, ...b.chest, ...b.waist, ...b.hips, b.upperArm, b.foreArm, ...b.armThick, b.hand, ...b.hip, b.thigh, b.shin, ...b.legThick, b.stance, b.foot]) {
        expect(Number.isFinite(v) && v > 0).toBe(true);
      }
      expect(b.armThick[0]).toBeGreaterThan(b.armThick[1]);
      expect(b.armThick[1]).toBeGreaterThan(b.armThick[2]);
      // A thigh thins to the knee, the calf swells a little below it, and the ankle is the thinnest.
      expect(b.legThick[0]).toBeGreaterThan(b.legThick[1]);
      expect(b.legThick[2]).toBeGreaterThan(b.legThick[1]);
      expect(b.legThick[3]).toBeLessThan(b.legThick[1]);
      expect(b.waist[1]).toBeLessThan(b.chest[1]);
      expect(b.waist[1]).toBeLessThan(b.hips[1]);
      // Top to bottom: the slope of the shoulders, the chest, the waist, the hips.
      expect(b.slope[0]).toBeLessThan(b.chest[0]);
      expect(b.chest[0]).toBeLessThan(b.waist[0]);
      expect(b.waist[0]).toBeLessThan(b.hips[0]);
      // The shoulders are the widest part, and the neck is much narrower than the head (0.3 across).
      expect(b.shoulder[0] + b.armThick[0]).toBeGreaterThan(b.hips[1]);
      expect(b.neck * 2).toBeLessThan(0.2);
      // The hip joints are inside the hips, and the feet stand a little wider than them.
      expect(b.hip[0]).toBeLessThan(b.hips[1]);
      expect(b.stance).toBeGreaterThan(b.hip[0]);
      // An arm, hand and all, is shorter than a leg, and a hand is about half a head long.
      expect(b.upperArm).toBeGreaterThan(b.foreArm);
      expect(b.upperArm + b.foreArm + b.hand).toBeLessThan(soleY(b) - b.hip[1]);
      expect(b.hand).toBeGreaterThan(HEAD_H * 0.4);
      expect(b.hand).toBeLessThan(HEAD_H * 0.6);
    });
  });

  test("limbs keep their length whatever the pose", () => {
    each((b) => {
      const rand = seeded(31);
      for (let i = 0; i < 200; i++) {
        const some = (most: number): number => (rand() * 2 - 1) * most;
        const pose: BodyPose = {
          armL: rand() * 3 - 0.2, armOnL: some(1.5), foreL: some(2), foreOnL: some(2), armR: rand() * 3 - 0.2, armOnR: some(1.5), foreR: some(2), foreOnR: some(2),
          hop: rand() * 0.2, sway: some(0.05), crouch: rand(), bodyShift: some(0.02), breath: some(1),
          stepOutL: some(0.3), stepUpL: rand() * 0.5, stepOnL: some(0.5), stepOutR: some(0.3), stepOnR: some(0.4), knees: rand(), sink: rand() * 0.2,
        };
        const r = bodyRig(pose, b);
        // Whichever way they point, towards you too.
        for (const [sh, el, wr, hand] of [[J.shoulderL, J.elbowL, J.wristL, J.handL], [J.shoulderR, J.elbowR, J.wristR, J.handR]]) {
          expect(long(r, sh, el)).toBeCloseTo(b.upperArm, 5);
          expect(long(r, el, wr)).toBeCloseTo(b.foreArm, 5);
          expect(long(r, wr, hand)).toBeCloseTo(b.hand * HAND.grip, 5);
        }
        for (const [hip, knee, ankle] of [[J.hipL, J.kneeL, J.ankleL], [J.hipR, J.kneeR, J.ankleR]]) {
          expect(long(r, hip, knee)).toBeCloseTo(b.thigh, 5);
          expect(long(r, knee, ankle)).toBeCloseTo(b.shin, 5);
        }
      }
    });
  });

  test("a sway and a crouch never slide a foot; the knees bend outwards", () => {
    each((b) => {
      const still = bodyRig(standing(), b);
      for (const pose of [{ sway: 0.05 }, { sway: -0.05 }, { crouch: 1 }, { crouch: 0.5, sway: 0.03 }, { bodyShift: 0.02 }]) {
        const r = bodyRig({ ...standing(), ...pose }, b);
        for (const j of [J.ankleL, J.ankleR, J.footL, J.footR]) {
          expect(at(r, j)[0]).toBeCloseTo(at(still, j)[0], 6);
          expect(at(r, j)[1]).toBeCloseTo(at(still, j)[1], 6);
        }
      }
      const low = bodyRig({ ...standing(), crouch: 1 }, b);
      expect(low.drop).toBeCloseTo(CROUCH_DROP, 6);
      expect(at(low, J.hipL)[1] - at(still, J.hipL)[1]).toBeCloseTo(CROUCH_DROP, 6);
      expect(at(low, J.shoulderL)[1] - at(still, J.shoulderL)[1]).toBeCloseTo(CROUCH_DROP, 6);
      expect(low.headY).toBeCloseTo(CROUCH_DROP, 6);
      // Bent knees stick out past where straight ones were.
      expect(at(low, J.kneeL)[0]).toBeLessThan(at(still, J.kneeL)[0] - 0.02);
      expect(at(low, J.kneeR)[0]).toBeGreaterThan(at(still, J.kneeR)[0] + 0.02);
      // The upper body leans further than the hips, and the head goes with it.
      const leant = bodyRig({ ...standing(), sway: 0.05 }, b);
      expect(leant.torso[0]).toBeGreaterThan(leant.torso[8]);
      expect(leant.torso[8]).toBeGreaterThan(0);
      expect(leant.headX).toBeCloseTo(0.05, 6);
    });
  });

  test("bent knees come towards you: a crouching leg is seen shorter, so the knees part only a little", () => {
    each((b) => {
      const still = bodyRig(standing(), b), low = bodyRig({ ...standing(), crouch: 1 }, b);
      expect(looks(still, J.hipR, J.kneeR)).toBeCloseTo(b.thigh, 3);
      expect(low.depths[J.kneeR]).toBeGreaterThan(0.2);
      expect(looks(low, J.hipR, J.kneeR)).toBeLessThan(b.thigh * 0.9);
      expect(looks(low, J.kneeR, J.ankleR)).toBeLessThan(b.shin * 0.95);
      // Legs of their full length would have to bow out more than twice as far to drop the hips this much.
      const far = Math.hypot(at(low, J.ankleR)[0] - at(low, J.hipR)[0], at(low, J.ankleR)[1] - at(low, J.hipR)[1]);
      const along = (b.thigh * b.thigh - b.shin * b.shin + far * far) / (2 * far);
      const bowed = Math.sqrt(b.thigh * b.thigh - along * along);
      const parted = at(low, J.kneeR)[0] - at(still, J.kneeR)[0];
      expect(parted).toBeGreaterThan(0.05);
      expect(parted).toBeLessThan(bowed * 0.5);
      // The more it bends, the further they part.
      let last = at(still, J.kneeR)[0];
      for (let c = 0.05; c <= 1; c += 0.05) {
        const knee = at(bodyRig({ ...standing(), crouch: c }, b), J.kneeR)[0];
        expect(knee).toBeGreaterThan(last);
        last = knee;
      }
    });
  });

  test("feet are turned out and flat on the ground: the toes further out than the heel, and nothing below the sole", () => {
    // In foot lengths from the ankle: the heel is under it, the ball and the toes run out to the side.
    expect(Math.abs(FOOT.heel[0])).toBeLessThan(0.05);
    expect(FOOT.ball[0]).toBeGreaterThan(0.2);
    expect(FOOT.toes[0]).toBeGreaterThan(FOOT.ball[0]);
    // The ball is the thicker of the two, and both lie on the sole, so the foot is flat from the ball forward.
    expect(FOOT.ball[1]).toBeGreaterThan(FOOT.toes[1]);
    // The heel is further from the viewer than the toes, so it is seen a little higher: never below the ground.
    expect(FOOT.heel[1] + FOOT.heel[2]).toBeLessThan(FOOT.sole);
    each((b) => {
      const r = bodyRig(standing(), b);
      for (const [ankle, foot, side] of [[J.ankleL, J.footL, -1], [J.ankleR, J.footR, 1]] as const) {
        // A foot's point is its toes: out from the ankle to its own side and forwards, resting on the ground.
        expect((at(r, foot)[0] - at(r, ankle)[0]) * side).toBeCloseTo(FOOT.toes[0] * b.foot * FOOT.way[0], 6);
        expect(r.depths[foot] - r.depths[ankle]).toBeCloseTo(FOOT.toes[0] * b.foot * FOOT.way[1], 6);
        expect(at(r, foot)[1] + FOOT.toes[1] * b.foot).toBeCloseTo(soleY(b), 6);
      }
      // The pool of light under the feet is wide enough for both, toes and all.
      expect(r.ground[2]).toBeGreaterThan(Math.abs(at(r, J.footR)[0]) + FOOT.toes[1] * b.foot);
      // A foot is about half a head long.
      expect(b.foot).toBeGreaterThan(HEAD_H * 0.4);
      expect(b.foot).toBeLessThan(HEAD_H * 0.6);
    });
  });

  test("a hop lifts the whole figure, feet and all, and the ground knows it has left", () => {
    each((b) => {
      const still = bodyRig(standing(), b), up = bodyRig({ ...standing(), hop: HOP_HIGH / 2 }, b);
      for (let j = 0; j < JOINTS; j++) {
        expect(at(up, j)[0]).toBeCloseTo(at(still, j)[0], 6);
        expect(at(up, j)[1]).toBeCloseTo(at(still, j)[1] - HOP_HIGH / 2, 6);
      }
      expect(up.headY).toBeCloseTo(-HOP_HIGH / 2, 6);
      // The pool of light stays on the floor, and fades as the feet rise: least at the top of a jump.
      expect(up.ground[1]).toBeCloseTo(still.ground[1], 6);
      expect(up.ground[3]).toBeCloseTo(0.5, 6);
      expect(bodyRig({ ...standing(), hop: HOP_HIGH }, b).ground[3]).toBe(1);
      expect(bodyRig({ ...standing(), hop: 5 }, b).ground[3]).toBe(1);
    });
  });

  test("arms go by their angles: down at rest, straight out at a quarter turn, up past it", () => {
    each((b) => {
      const out = bodyRig({ ...standing(), armR: Math.PI / 2, foreR: 0 }, b);
      expect(at(out, J.wristR)[1]).toBeCloseTo(at(out, J.shoulderR)[1], 5);
      expect(at(out, J.wristR)[0] - at(out, J.shoulderR)[0]).toBeCloseTo(b.upperArm + b.foreArm, 5);
      const up = bodyRig({ ...standing(), armR: 2.6, foreR: 0.2 }, b);
      expect(at(up, J.wristR)[1]).toBeLessThan(at(up, J.shoulderR)[1] - 0.3);
      // The other arm has not moved, and it mirrors: the same angles on the left go left.
      expect(at(up, J.wristL)[1]).toBeGreaterThan(at(up, J.shoulderL)[1]);
      const left = bodyRig({ ...standing(), armL: Math.PI / 2, foreL: 0 }, b);
      expect(at(left, J.wristL)[0]).toBeCloseTo(-at(out, J.wristR)[0], 5);
      // A positive bend folds the forearm up and out; a negative one brings it in across the body.
      const folded = bodyRig({ ...standing(), armR: 0.5, foreR: 1.2 }, b), across = bodyRig({ ...standing(), armR: 0.5, foreR: -1.2 }, b);
      expect(at(folded, J.wristR)[0]).toBeGreaterThan(at(folded, J.elbowR)[0]);
      expect(at(across, J.wristR)[0]).toBeLessThan(at(across, J.elbowR)[0]);
    });
  });

  test("a hand turns as a person's does: thumb towards the body while the arm hangs, towards the head when it is up, uppermost in front", () => {
    /** The thumb of a forearm that lifts out to its side by `f`, beside the body. */
    const beside = (f: number): Float64Array => thumbWay([Math.sin(f), Math.cos(f), 0], 0);
    // Hanging, and anywhere near it, the thumb is on the edge that faces the body.
    for (const f of [REST_ARM + REST_FORE, 0, -0.4]) expect(beside(f)[0]).toBeLessThan(-0.9);
    // Straight out it is on top, and up beside the head it is towards the head: palm to the viewer.
    expect(beside(Math.PI / 2)[1]).toBeLessThan(-0.9);
    expect(beside(2.8)[0]).toBeLessThan(-0.9);
    // On the way the hand turns over once and never back: which side of the forearm the thumb is on, as it
    // is seen. It is quick about it, so nobody looks at its edge.
    const seen = (f: number): number => {
      const t = beside(f);
      return Math.sin(f) * t[1] - Math.cos(f) * t[0];
    };
    let last = seen(0), turns = 0, edgeOn = 0;
    for (let f = 0.001; f <= Math.PI; f += 0.001) {
      const now = seen(f);
      if (last > 0 && now <= 0) turns++;
      if (last <= 0) expect(now).toBeLessThan(0.001);
      if (Math.abs(now) < 0.9) edgeOn += 0.001;
      last = now;
    }
    expect([seen(0) > 0.9, turns, last < -0.9]).toEqual([true, 1, true]);
    expect(edgeOn).toBeLessThan(0.1);
    // In front of the body it is uppermost, whichever way the forearm points across it.
    for (const way of [[-1, 0, 0], [-0.8, -0.6, 0], [-0.8, 0.6, 0], [0.8, -0.6, 0], [0, 0, 1]]) expect(thumbWay(way, 1)[1]).toBeLessThan(-0.55);
    // How far in front is held to 0…1. It is always one long, and square to the forearm.
    expect([...thumbWay([1, 0, 0], 7)]).toEqual([...thumbWay([1, 0, 0], 1)]);
    expect([...thumbWay([1, 0, 0], -3)]).toEqual([...thumbWay([1, 0, 0], 0)]);
    const rand = seeded(5);
    for (let i = 0; i < 400; i++) {
      const w = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1], l = Math.hypot(...w), way = w.map((v) => v / l), t = thumbWay(way, rand());
      expect(Math.hypot(...t)).toBeCloseTo(1, 6);
      expect(t[0] * way[0] + t[1] * way[1] + t[2] * way[2]).toBeCloseTo(0, 1);
    }
    // The rig hands both hands to the drawing, each the other's mirror.
    each((b) => {
      const up = bodyRig({ ...standing(), armR: 2.6, foreR: 0.2, armL: 2.6, foreL: 0.2 }, b);
      for (let k = 0; k < 3; k++) expect(thumb(up, "L")[k]).toBeCloseTo(thumb(up, "R")[k], 6);
      expect(thumb(up, "R")[0]).toBeLessThan(-0.7);
    });
  });

  test("an arm that comes forwards looks shorter and keeps its length, and says how far in front its hand is", () => {
    each((b) => {
      const ahead = reachFor(b, 1, b.shoulder[0], b.shoulder[1] + 0.1, 0.5, "in")!, r = bodyRig(armed("R", ahead), b);
      expect(long(r, J.shoulderR, J.elbowR)).toBeCloseTo(b.upperArm, 5);
      expect(looks(r, J.shoulderR, J.wristR)).toBeLessThan(0.2);
      expect(r.depths[J.handR]).toBeCloseTo(0.5, 4);
      expect([r.front[0], r.front[1]]).toEqual([0, 1]);
      // Beside the body it is not in front of anything, and behind it neither.
      expect(bodyRig({ ...standing(), armR: 0.6, foreR: 1.4 }, b).front).toEqual([0, 0]);
      expect(bodyRig({ ...standing(), armOnR: -0.8 }, b).front).toEqual([0, 0]);
    });
  });

  test("the four turns of an arm say which way its two bones point, and the other way about", () => {
    // Straight down, straight out, and bent up at the elbow: a flat figure's arm.
    const near = (got: ArrayLike<number>, want: number[]) => want.forEach((v, i) => expect(got[i]).toBeCloseTo(v, 6));
    near(armWays({ arm: 0, armOn: 0, fore: 0, foreOn: 0 }), [0, 1, 0, 0, 1, 0]);
    near(armWays({ arm: Math.PI / 2, armOn: 0, fore: 0, foreOn: 0 }), [1, 0, 0, 1, 0, 0]);
    near(armWays({ arm: Math.PI / 2, armOn: 0, fore: Math.PI / 2, foreOn: 0 }), [1, 0, 0, 0, -1, 0]);
    // Straight forwards, and an elbow at the side that bends forwards.
    near(armWays({ arm: 0, armOn: Math.PI / 2, fore: 0, foreOn: 0 }), [0, 0, 1, 0, 0, 1]);
    near(armWays({ arm: 0, armOn: 0, fore: 0, foreOn: Math.PI / 2 }), [0, 1, 0, 0, 0, 1]);
    const rand = seeded(9);
    for (let i = 0; i < 400; i++) {
      const a = { arm: rand() * 3 - 0.2, armOn: rand() * 2 - 1, fore: rand() * 3 - 1.5, foreOn: rand() * 3 - 1.5 }, w = armWays(a);
      expect(Math.hypot(w[0], w[1], w[2])).toBeCloseTo(1, 6);
      expect(Math.hypot(w[3], w[4], w[5])).toBeCloseTo(1, 6);
      near(armWays(armPoseFor(w)), [...w]);
    }
  });

  test("halfway between two poses is a pose a person passes through: an arm never folds away on its way", () => {
    // From hanging to the chin, and from there up over the head: the elbow stays on its own side, and both bones move together.
    const chin = reachFor(BUILDS.ray, 1, 0.07, 0.11, AHEAD, "in")!, up: ArmPose = { arm: 2.7, armOn: 0.2, fore: 0.2, foreOn: 0 }, rest: ArmPose = { arm: REST_ARM, armOn: 0, fore: REST_FORE, foreOn: 0 };
    for (const [a, c] of [[rest, chin], [chin, up], [up, rest]] as const) {
      let last = armWays(a);
      for (let k = 0.02; k <= 1.0001; k += 0.02) {
        const mix = (p: number, q: number) => p + (q - p) * k;
        const now = armWays({ arm: mix(a.arm, c.arm), armOn: mix(a.armOn, c.armOn), fore: mix(a.fore, c.fore), foreOn: mix(a.foreOn, c.foreOn) });
        // No bone turns more than six degrees in a fiftieth of the way.
        for (const i of [0, 3]) expect(now[i] * last[i] + now[i + 1] * last[i + 1] + now[i + 2] * last[i + 2]).toBeGreaterThan(Math.cos(6 * DEG));
        expect(now[0]).toBeGreaterThan(-0.1);
        last = now;
      }
    }
  });

  test("reaching: the angles it gives put the hand, where it grips, at the place asked for, on either side, elbow in or out", () => {
    each((b) => {
      const rand = seeded(17);
      let reached = 0;
      for (let i = 0; i < 300; i++) {
        const side = rand() < 0.5 ? -1 : 1;
        const x = side * (rand() * 0.6 - 0.05), y = rand() * 0.9 - 0.25, z = rand() < 0.5 ? 0 : rand() * 0.4;
        const elbow = rand() < 0.5 ? "out" : "in";
        const got = reachFor(b, side, x, y, z, elbow);
        if (!got) continue;
        reached++;
        const rig = bodyRig(armed(side < 0 ? "L" : "R", got), b), grip = side < 0 ? J.handL : J.handR, hand = at(rig, grip);
        expect(hand[0]).toBeCloseTo(x, 3);
        expect(hand[1]).toBeCloseTo(y, 3);
        expect(rig.depths[grip]).toBeCloseTo(z, 3);
        // The wrist is short of it by where a hand grips: part way along the palm.
        expect(long(rig, grip, side < 0 ? J.wristL : J.wristR)).toBeCloseTo(b.hand * HAND.grip, 5);
      }
      expect(reached).toBeGreaterThan(100);
      // Too far, and too close to the shoulder, are both out of reach.
      expect(reachFor(b, 1, 2, 2)).toBeNull();
      expect(reachFor(b, 1, b.shoulder[0], b.shoulder[1] + 0.001)).toBeNull();
    });
  });

  test("a rig handed in is filled and handed back, so a frame makes no new arrays", () => {
    const mine = newBodyRig();
    expect(bodyRig(standing(), BUILDS.ray, mine)).toBe(mine);
    expect(mine.joints.some((v) => v !== 0)).toBe(true);
  });
});

describe("moves of the whole body", () => {
  const ray = BUILDS.ray;
  /** Where a joint is at the moment a move is at its fullest. */
  const during = (id: MoveId, t: number) => bodyRig(posed(sampleMove(id, t)), ray);

  test("a wave lifts one hand above the shoulder and moves it side to side; the other arm stays down", () => {
    const xs: number[] = [], tipsX: number[] = [], e = new BuddyEngine({ seed: 5 });
    e.level = "resting";
    e.settle();
    e.perform("hello");
    run(e, 0.8);
    run(e, 0.8, (p) => {
      const r = bodyRig(p, ray);
      expect(at(r, J.wristR)[1]).toBeLessThan(at(r, J.shoulderR)[1]);
      expect(at(r, J.wristL)[1]).toBeGreaterThan(at(r, J.shoulderL)[1]);
      // The elbow is out to the side, about level with the shoulder, and the hand is up beside the head, palm out.
      expect(at(r, J.elbowR)[0]).toBeGreaterThan(at(r, J.shoulderR)[0] + 0.25);
      expect(Math.abs(at(r, J.elbowR)[1] - at(r, J.shoulderR)[1])).toBeLessThan(0.12);
      expect(tips(r, "R")[1]).toBeLessThan(0);
      expect(palm(r, "R")[2]).toBeGreaterThan(0.6);
      expect(thumb(r, "R")[0]).toBeLessThan(-0.6);
      xs.push(at(r, J.wristR)[0]);
      tipsX.push(tips(r, "R")[0]);
    });
    // The hand swings on its wrist as well: the fingertips go further than the forearm takes them.
    const swing = (of: number[]) => Math.max(...of) - Math.min(...of);
    expect(swing(xs)).toBeGreaterThan(0.12);
    expect(swing(tipsX)).toBeGreaterThan(swing(xs) * 1.4);
  });

  test("a cheer and a stretch lift both hands over the head", () => {
    for (const [id, t] of [["cheer", 1.1], ["stretch", 1.5]] as const) {
      const r = during(id, t);
      for (const wrist of [J.wristL, J.wristR]) expect(at(r, wrist)[1]).toBeLessThan(-0.05);
    }
  });

  test("a jump bends the knees, leaves the ground once, and lands on bent knees", () => {
    const hop = (t: number) => sampleMove("jump", t).hop, crouch = (t: number) => sampleMove("jump", t).crouch;
    expect(crouch(0.22)).toBeGreaterThan(0.6);
    expect(hop(0.22)).toBe(0);
    expect(peak("jump", (d) => d.hop).max).toBeGreaterThan(0.15);
    expect(hop(1.1)).toBe(0);
    expect(crouch(1.12)).toBeGreaterThan(0.3);
    // Up and then down: it never bounces back up.
    let risen = false, falling = false, last = 0;
    for (let t = 0; t <= 1.5; t += 1 / 240) {
      const h = hop(t);
      if (h > last + 1e-9) {
        expect(falling).toBe(false);
        risen = true;
      } else if (h < last - 1e-9) falling = true;
      last = h;
    }
    expect(risen && falling).toBe(true);
  });

  test("a bow takes the head and shoulders down with a hand on the chest; a dance sways both ways", () => {
    const bow = sampleMove("bow", 1.2);
    expect(bow.pitch).toBeLessThan(-20 * DEG);
    expect(bow.crouch).toBeGreaterThan(0.1);
    const chest = bodyRig(posed(bow), ray);
    expect(chest.front[1]).toBeGreaterThan(0.9);
    expect(Math.abs(at(chest, J.wristR)[0])).toBeLessThan(0.12);
    expect(at(chest, J.wristR)[1]).toBeGreaterThan(at(chest, J.shoulderR)[1]);
    // From the hips, and the shoulders after them.
    const sway = peak("dance", (d) => d.sway), hips = peak("dance", (d) => d.hips);
    for (const { max, min } of [sway, hips]) expect(Math.min(max, -min)).toBeGreaterThan(0.035);
    expect(hips.max).toBeGreaterThan(sway.max * 1.5);
    // The head tips against the hips.
    const mid = sampleMove("dance", 1.2);
    expect(Math.sign(mid.roll)).toBe(-Math.sign(mid.sway));
  });

  test("pointing holds an arm straight out and looks along it; a shrug opens both hands", () => {
    const point = during("point", 1.1);
    // Nearly the arm's whole length out to the side, and within twenty degrees of level.
    const out = at(point, J.wristR)[0] - at(point, J.shoulderR)[0], rise = at(point, J.shoulderR)[1] - at(point, J.wristR)[1];
    expect(out).toBeGreaterThan(0.9 * (ray.upperArm + ray.foreArm));
    expect(Math.abs(Math.atan2(rise, out))).toBeLessThan(20 * DEG);
    expect(sampleMove("point", 1.1).look!.x).toBeGreaterThan(0.5);
    const shrug = during("shrug", 0.9);
    expect(at(shrug, J.wristR)[0]).toBeGreaterThan(at(shrug, J.elbowR)[0]);
    expect(at(shrug, J.wristL)[0]).toBeLessThan(at(shrug, J.elbowL)[0]);
    // The elbows stay in by the waist, the forearms go out and up a little, and the hands turn palm up.
    for (const [elbow, wrist, hip] of [[J.elbowL, J.wristL, J.hipL], [J.elbowR, J.wristR, J.hipR]]) {
      expect(Math.abs(at(shrug, elbow)[0])).toBeLessThan(ray.shoulder[0] + 0.15);
      expect(at(shrug, elbow)[1] - at(shrug, wrist)[1]).toBeGreaterThan(0);
      expect(at(shrug, elbow)[1] - at(shrug, wrist)[1]).toBeLessThan(0.2);
      expect(at(shrug, wrist)[1]).toBeLessThan(at(shrug, hip)[1]);
    }
    for (const side of ["L", "R"] as const) expect(palm(shrug, side)[1]).toBeLessThan(-0.6);
    // The shoulders go up with them.
    expect([sampleMove("shrug", 0.9).shrugL, sampleMove("shrug", 0.9).shrugR].every((up) => up > 0.03)).toBe(true);
  });

  test("thinking brings a hand to the chin, listening to the ear, and both go in front of or beside the head", () => {
    const think = sampleMove("think", 1.5), listen = sampleMove("listen", 1.6);
    const chin = at(bodyRig(posed(think), ray), J.wristR), ear = at(bodyRig(posed(listen), ray), J.wristR);
    // The chin is at 0 and the head 0.4 tall: a hand under the chin is just below it, near the middle.
    expect(chin[1]).toBeGreaterThan(-0.05);
    expect(chin[1]).toBeLessThan(0.2);
    expect(Math.abs(chin[0])).toBeLessThan(0.2);
    expect(bodyRig(posed(think), ray).front[1]).toBeGreaterThan(0.9);
    for (const who of BUDDY_WHO) {
      const r = bodyRig(posed(think), BUILDS[who]);
      // The fingertips come up to the chin, with the rest of the hand below it.
      expect(Math.hypot(...tips(r, "R"))).toBeLessThan(0.05);
      expect(at(r, J.handR)[1]).toBeGreaterThan(0.05);
      // The elbow tucks in front of the chest, under the shoulder, and is nowhere near folded flat.
      expect(at(r, J.elbowR)[0]).toBeLessThan(at(r, J.shoulderR)[0]);
      expect(at(r, J.elbowR)[1]).toBeGreaterThan(at(r, J.shoulderR)[1] + 0.1);
    }
    expect(Math.hypot(REST_FORE + think.foreR, think.foreOnR)).toBeLessThan(ELBOW_BEND - 0.15);
    // A hand at the ear is beside the head, level with it.
    expect(ear[1]).toBeLessThan(0);
    expect(ear[0]).toBeGreaterThan(0.12);
    expect(bodyRig(posed(listen), ray).front[1]).toBe(0);
  });

  test("what Lens is doing shows on the body too: a hand at the chin, two at work, one raised, both up", () => {
    const body = (state: MagicState, t: number) => bodyRig(posed(mood(state, t)), ray);
    const thinking = body("thinking", 3);
    expect(at(thinking, J.wristR)[1]).toBeLessThan(0.2);
    expect(Math.hypot(...tips(thinking, "R"))).toBeLessThan(0.05);
    expect(thinking.front[1]).toBeGreaterThan(0.9);
    const acting = body("acting", 3);
    // Both hands in front of the belly, a hand's width either side of the middle, as over a keyboard.
    for (const [hand, side] of [[J.handL, -1], [J.handR, 1]] as const) {
      expect(at(acting, hand)[1]).toBeGreaterThan(0.45);
      expect(at(acting, hand)[1]).toBeLessThan(ray.hips[0]);
      expect(at(acting, hand)[0] * side).toBeGreaterThan(0.1);
      expect(at(acting, hand)[0] * side).toBeLessThan(0.28);
    }
    expect(acting.front[0]).toBeGreaterThan(0.9);
    // The hands keep moving while it works, from the wrist, and not both at once.
    const types = (t: number) => [mood("acting", t).wristOnL, mood("acting", t).wristOnR];
    expect(Math.abs(types(3)[0] - types(3.17)[0])).toBeGreaterThan(0.05);
    expect(Math.abs(types(3)[0] - types(3)[1])).toBeGreaterThan(0.01);
    const waiting = body("waiting", 3);
    expect(at(waiting, J.wristR)[1]).toBeLessThan(at(waiting, J.shoulderR)[1]);
    expect(at(waiting, J.wristL)[1]).toBeGreaterThan(at(waiting, J.shoulderL)[1]);
    const done = body("done", 0.5);
    for (const wrist of [J.wristL, J.wristR]) expect(at(done, wrist)[1]).toBeLessThan(at(done, J.shoulderL)[1]);
    expect(mood("done", 0.5).hop).toBeGreaterThan(0.02);
  });
});

describe("a talk, on the body", () => {
  test("nobody talking adds nothing; listening leans in with a hand to the ear; speaking opens a hand", () => {
    for (const t of [0, 1, 50]) expect(plain(talking("idle", t))).toEqual(noDelta());
    expect(plain(talking("thinking", 3))).toEqual(noDelta()); // thinking is Lens's own mood
    expect(plain(talking("listening", -1))).toEqual(noDelta());
    const l = talking("listening", 2);
    expect(l.lean).toBeGreaterThan(0.04);
    expect(l.lookWeight).toBeGreaterThan(0.6);
    expect(l.look).toEqual({ x: 0, y: 0.06 });
    const ear = at(bodyRig(posed(l), BUILDS.ray), J.wristR);
    expect(ear[1]).toBeLessThan(0);
    const s = talking("speaking", 2);
    expect(s.smile).toBeGreaterThan(0.1);
    expect(s.foreR).toBeGreaterThan(1);
    expect(s.look!.x).toBe(0);
  });

  test("it nods on each word and settles between them", () => {
    const onWord = talking("speaking", 2, 0), after = talking("speaking", 2, 0.6), never = talking("speaking", 2);
    expect(onWord.pitch).toBeLessThan(after.pitch - 2 * DEG);
    expect(onWord.glow).toBeGreaterThan(after.glow + 0.2);
    expect(after.glow).toBeCloseTo(never.glow, 2);
    expect(onWord.lift).toBeGreaterThan(0);
    // A word that has not started yet is no word.
    expect(talking("speaking", 2, -5).pitch).toBeCloseTo(onWord.pitch, 9);
  });

  test("the engine shows the talk, tells the UI, and wakes a sleeper that is spoken to", () => {
    const e = new BuddyEngine({ seed: 40 });
    e.settle();
    let calls = 0;
    e.subscribe(() => calls++);
    expect(e.talk).toBe("idle");
    e.setTalk("listening");
    e.setTalk("listening");
    expect(calls).toBe(1);
    run(e, 1.5);
    expect(e.pose.lean).toBeGreaterThan(0.03);
    expect(e.pose.foreR).toBeGreaterThan(REST_FORE + 0.5);
    e.setTalk("idle");
    run(e, 2);
    expect(e.pose.foreR).toBeCloseTo(REST_FORE, 1);
    e.perform("sleep");
    expect(e.asleep).toBe(true);
    e.setTalk("listening");
    expect(e.asleep).toBe(false);
    e.setTalk("idle");
    e.perform("sleep");
    e.setTalk("idle"); // no change, no waking
    expect(e.asleep).toBe(true);
  });

  test("while it thinks of an answer it shows Lens thinking, unless Lens is already showing something", () => {
    const e = new BuddyEngine({ seed: 41 });
    e.settle();
    e.setTalk("thinking");
    run(e, 2);
    expect(e.pose.iris).toBeGreaterThan(0.9);
    expect(e.magic).toBe("idle"); // it is the talk's thinking, not Lens's
    const busy = new BuddyEngine({ seed: 41 });
    busy.settle();
    busy.setMagic("waiting");
    busy.setTalk("thinking");
    run(busy, 2);
    expect(busy.pose.iris).toBeLessThan(0.05);
    expect(busy.pose.eyeScale).toBeGreaterThan(1.05);
  });

  test("a spoken word shows as a nod, and only while it is speaking", () => {
    const dip = (phase: TalkPhase) => {
      const e = new BuddyEngine({ seed: 42 });
      e.settle();
      e.level = "resting"; // no wander, so the only nod is the word's
      e.setTalk(phase);
      run(e, 2);
      const before = e.pose.pitch;
      e.word();
      let low = before;
      run(e, 0.3, (p) => (low = Math.min(low, p.pitch)));
      return before - low;
    };
    expect(dip("speaking")).toBeGreaterThan(0.6 * DEG);
    expect(dip("idle")).toBeLessThan(0.2 * DEG);
  });

  test("Resting keeps its hands down: the eyes and head still say what is going on", () => {
    const e = new BuddyEngine({ seed: 43 });
    e.settle();
    e.level = "resting";
    e.setMagic("thinking");
    e.setTalk("listening");
    let moved = 0;
    run(e, 3, (p) => (moved = Math.max(moved, Math.abs(p.armR - REST_ARM), Math.abs(p.foreR - REST_FORE), Math.abs(p.armOnR), Math.abs(p.foreOnR), p.hop, p.crouch)));
    expect(moved).toBeLessThan(0.02);
    expect(e.pose.iris).toBeGreaterThan(0.9);
    // A move the person asks for is still played in full.
    e.setMagic("idle");
    e.setTalk("idle");
    e.perform("cheer");
    run(e, 1);
    expect(e.pose.armR).toBeGreaterThan(2);
  });
});

describe("many things at once", () => {
  const ray = BUILDS.ray;

  test("a wave while Lens thinks is a wave, and the hand goes back to the chin afterwards", () => {
    const e = new BuddyEngine({ seed: 60, clock: () => 0 });
    e.settle();
    e.setMagic("thinking");
    run(e, 2);
    const chin = at(bodyRig(e.pose, ray), J.wristR);
    expect(chin[1]).toBeLessThan(0.22);
    expect(Math.abs(chin[0])).toBeLessThan(0.22);
    // What the engine shows is the pose as it was written: the fingertips are at the chin.
    expect(Math.hypot(...tips(bodyRig(e.pose, ray), "R"))).toBeLessThan(0.06);
    e.perform("hello");
    run(e, 1.1);
    // Alone, a wave holds the wrist up beside the head. With Lens thinking under it, it still does.
    const alone = new BuddyEngine({ seed: 60, clock: () => 0 });
    alone.settle();
    run(alone, 2);
    alone.perform("hello");
    run(alone, 1.1);
    expect(e.pose.armR).toBeCloseTo(alone.pose.armR, 1);
    const waving = bodyRig(e.pose, ray);
    expect(at(waving, J.handR)[1]).toBeLessThan(at(waving, J.shoulderR)[1] - 0.15);
    expect(at(waving, J.wristR)[0]).toBeGreaterThan(0.3);
    // The eyes still say Lens is thinking.
    expect(e.pose.iris).toBeGreaterThan(0.9);
    run(e, 3);
    const back = at(bodyRig(e.pose, ray), J.wristR);
    expect(back[0]).toBeCloseTo(chin[0], 1);
    expect(back[1]).toBeCloseTo(chin[1], 1);
  });

  test("a move that uses one arm leaves the other to what was under it", () => {
    const e = new BuddyEngine({ seed: 61, clock: () => 0 });
    e.settle();
    e.setMagic("acting"); // both hands at work
    run(e, 2);
    const leftBefore = e.pose.foreL;
    e.perform("hello"); // the right arm waves
    run(e, 1.1);
    expect(e.pose.armR).toBeGreaterThan(1.1);
    expect(e.pose.foreR).toBeGreaterThan(1);
    expect(e.pose.foreL).toBeCloseTo(leftBefore, 0);
    expect(bodyRig(e.pose, ray).front[0]).toBeGreaterThan(0.9);
  });

  test("the talk takes the arm from the mood, and the newest move from the one before it", () => {
    const e = new BuddyEngine({ seed: 62, clock: () => 0 });
    e.settle();
    e.setMagic("thinking");
    e.setTalk("listening");
    run(e, 2);
    // A hand at the ear, not half way between the ear and the chin.
    const ear = at(bodyRig(e.pose, ray), J.wristR);
    expect(ear[1]).toBeLessThan(0);
    expect(ear[0]).toBeGreaterThan(0.12);
    const two = new BuddyEngine({ seed: 62 });
    two.settle();
    two.perform("cheer");
    run(two, 0.6);
    two.perform("point");
    run(two, 1.1);
    const r = bodyRig(two.pose, ray);
    expect(Math.abs(at(r, J.wristR)[1] - at(r, J.shoulderR)[1])).toBeLessThan(0.16);
  });

  test("whatever is asked, no limb goes where a body can't", () => {
    const e = new BuddyEngine({ seed: 63 });
    e.settle();
    e.setMagic("done");
    for (const id of ["cheer", "stretch", "dance", "kick", "jump", "hello"] as const) e.perform(id);
    let high = 0;
    run(e, 1.6, (p) => {
      high = Math.max(high, p.hop);
      for (const s of ["L", "R"] as const) {
        expect(p[`arm${s}`]).toBeGreaterThanOrEqual(ARM_SWING[0] - 1e-6);
        expect(Math.hypot(p[`arm${s}`], p[`armOn${s}`])).toBeLessThanOrEqual(ARM_SWING[1] + 1e-6);
        expect(Math.hypot(p[`fore${s}`], p[`foreOn${s}`])).toBeLessThanOrEqual(ELBOW_BEND + 1e-6);
      }
      expect(Math.abs(p.sway)).toBeLessThanOrEqual(SWAY_MAX + 1e-6);
    });
    expect(high).toBeGreaterThan(0.1);
    expect(high).toBeLessThanOrEqual(HOP_MAX);
  });
});

describe("holding something", () => {
  test("the left arm holds what is in its hand, and only half joins a move, so it keeps hold", () => {
    // What it holds in both hands is in buddySign.test.tsx.
    for (const item of WEAR.filter((w) => w.slot === "hand" && !w.hold?.both)) {
      const hold = item.hold!;
      const e = new BuddyEngine({ seed: 50 });
      e.settle();
      e.hold = hold;
      run(e, 2);
      expect(e.pose.armL).toBeCloseTo(hold.arm, 1);
      expect(e.pose.foreL).toBeCloseTo(hold.fore, 1);
      expect(e.pose.armOnL).toBeCloseTo(hold.armOn, 1);
      expect(e.pose.foreOnL).toBeCloseTo(hold.foreOn, 1);
      // The right arm is free.
      expect(e.pose.armR).toBeCloseTo(REST_ARM, 1);
      e.perform("cheer");
      run(e, 1);
      const free = new BuddyEngine({ seed: 50 });
      free.settle();
      run(free, 2);
      free.perform("cheer");
      run(free, 1);
      expect(e.pose.armR).toBeCloseTo(free.pose.armR, 2);
      expect(Math.abs(e.pose.armL - hold.arm)).toBeLessThan(Math.abs(free.pose.armL - REST_ARM) * 0.4);
      // Put down, the arm goes back to its side.
      e.hold = null;
      run(e, 3);
      expect(e.pose.armL).toBeCloseTo(REST_ARM, 1);
      expect(Math.hypot(e.pose.armOnL, e.pose.foreOnL)).toBeLessThan(0.05);
    }
  });

  test("every way of holding is a pose an arm can make", () => {
    for (const item of WEAR.filter((w) => w.slot === "hand")) {
      const h = item.hold!;
      // Inside what the engine lets a shoulder and an elbow do, so the thing is held where it was drawn to be.
      expect(h.arm).toBeGreaterThan(ARM_SWING[0]);
      expect(Math.hypot(h.arm, h.armOn)).toBeLessThan(1.7);
      expect(Math.hypot(h.fore, h.foreOn)).toBeLessThan(ELBOW_BEND);
      // A handle or a string is held in a fist; a mug or a book rests on an open hand (which is which: buddyStudio.test.ts).
      expect(h.grip === 0 || h.grip === 1).toBe(true);
      for (const who of BUDDY_WHO) {
        const rig = bodyRig(armed("L", h), BUILDS[who]), hand = at(rig, J.handL);
        // All of it is beside the body or all of it in front, and what rests on an open hand is in front.
        expect(rig.front[0] === 0 || rig.front[0] === 1).toBe(true);
        if (h.grip === 0) expect(rig.front[0]).toBe(1);
        // In the hand means somewhere between the face and the hips, on the Buddy's own side or in front of it.
        expect(hand[1]).toBeGreaterThan(-0.3);
        expect(hand[1]).toBeLessThan(1);
        expect(hand[0]).toBeLessThan(0.12);
      }
    }
  });
});

describe("moods (what Lens is doing)", () => {
  test("the Buddy uses the same words and the same lengths as the pet", () => {
    for (const s of STATES) expect(MOOD_LABEL[s]).toBe(bubbleText({ state: s, at: 0 }));
    expect(MOOD_SECONDS.done * 1000).toBe(ONE_SHOT_MS.done);
    expect(MOOD_SECONDS.error * 1000).toBe(ONE_SHOT_MS.error);
  });

  test("idle adds nothing; done and a snag end by themselves; the held ones hold", () => {
    for (const t of [0, 1, 100]) expect(plain(mood("idle", t))).toEqual(noDelta());
    expect(plain(mood("done", MOOD_SECONDS.done + 0.01))).toEqual(noDelta());
    expect(plain(mood("error", MOOD_SECONDS.error + 0.01))).toEqual(noDelta());
    for (const s of ["thinking", "acting", "waiting"] as const) {
      expect(mood(s, 600).lookWeight).toBeGreaterThan(0.7);
    }
  });

  test("thinking puts the nebula in the eyes; waiting looks straight at you with wide eyes", () => {
    expect(mood("thinking", 2).iris).toBe(1);
    expect(mood("thinking", 2).energy).toBeGreaterThan(0.5);
    const w = mood("waiting", 2);
    expect(w.look!.x).toBe(0);
    expect(w.wide).toBeGreaterThan(0.1);
    expect(w.iris).toBe(0);
  });

  test("done smiles and a snag doesn't", () => {
    expect(mood("done", 0.5).smile).toBeGreaterThan(0.9);
    expect(mood("error", 0.5).smile).toBe(0);
    expect(mood("error", 0.5).squint).toBeGreaterThan(0.3);
  });

  test("Lens's events become states through the pet's own reading", () => {
    expect([...LENS_EVENTS].sort()).toEqual(Object.values(AI_EVENT).sort());
    expect(stateFromEvent(AI_EVENT.delta, {}, 0)).toBe("thinking");
    expect(stateFromEvent(AI_EVENT.toolProposal, { summary: "Book the table" }, 0)).toBe("waiting");
    expect(stateFromEvent(AI_EVENT.toolResult, { ok: true }, 0)).toBe("acting");
    expect(stateFromEvent(AI_EVENT.toolResult, { ok: false }, 0)).toBe("error");
    expect(stateFromEvent(AI_EVENT.done, {}, 0)).toBe("done");
    expect(stateFromEvent(AI_EVENT.done, { error: "Cancelled." }, 0)).toBe("idle");
    expect(stateFromEvent("lens://something/else", {}, 0)).toBeNull();
  });
});

describe("engine", () => {
  test("the same seed gives the same life", () => {
    const a = new BuddyEngine({ seed: 42 }), b = new BuddyEngine({ seed: 42 }), c = new BuddyEngine({ seed: 43 });
    const pa: number[] = [], pb: number[] = [], pc: number[] = [];
    run(a, 30, (p) => pa.push(p.blinkL, p.eyeX, p.yaw));
    run(b, 30, (p) => pb.push(p.blinkL, p.eyeX, p.yaw));
    run(c, 30, (p) => pc.push(p.blinkL, p.eyeX, p.yaw));
    expect(pb).toEqual(pa);
    expect(pc).not.toEqual(pa);
  });

  test("it blinks by itself, and its eyes are open most of the time", () => {
    const e = new BuddyEngine({ seed: 1 });
    let shut = 0, frames = 0, blinks = 0, was = false;
    run(e, 60, (p) => {
      frames++;
      const closed = p.blinkL > 0.9;
      if (closed) shut++;
      if (closed && !was) blinks++;
      was = closed;
    });
    expect(blinks).toBeGreaterThanOrEqual(8);
    expect(blinks).toBeLessThanOrEqual(40);
    expect(shut / frames).toBeLessThan(0.08);
  });

  test("it looks where the pointer is: eyes first, then the head, then the shoulders", () => {
    const e = new BuddyEngine({ seed: 2 });
    run(e, 1);
    let eyeAt = 0, headAt = 0, bodyAt = 0;
    run(e, 3, (p, t) => {
      e.attend({ x: 1, y: 0 }, "pointer");
      if (!eyeAt && p.eyeX > 0.45) eyeAt = t;
      if (!headAt && p.yaw > 16 * DEG) headAt = t;
      if (!bodyAt && p.bodyShift > 0.01) bodyAt = t;
    });
    expect(e.attention).toBe("pointer");
    expect(eyeAt).toBeGreaterThan(0);
    expect(headAt).toBeGreaterThan(eyeAt);
    expect(bodyAt).toBeGreaterThan(headAt);
    expect(e.pose.yaw).toBeGreaterThan(20 * DEG);
    // +y is up: looking up tips the head back.
    const up = new BuddyEngine({ seed: 2 });
    run(up, 2, () => up.attend({ x: 0, y: 1 }, "pointer"));
    expect(up.pose.pitch).toBeGreaterThan(12 * DEG);
    expect(up.pose.eyeY).toBeGreaterThan(0.6);
  });

  test("a pointer that stops is let go; a hand on the look pad is not", () => {
    const e = new BuddyEngine({ seed: 3 });
    e.attend({ x: -1, y: 0.2 }, "pointer");
    run(e, POINTER_LAPSE_S - 0.2);
    expect(e.attention).toBe("pointer");
    run(e, 0.5);
    expect(e.attention).toBe("idle");
    e.attend({ x: 0.5, y: 0.5 }, "pad");
    run(e, POINTER_LAPSE_S * 3);
    expect(e.attention).toBe("pad");
    e.attend(null, "pointer"); // somebody else's let-go changes nothing
    expect(e.attention).toBe("pad");
    e.attend(null, "pad");
    expect(e.attention).toBe("idle");
  });

  test("the look pad outranks a pointer passing by, and far points are pulled in", () => {
    const e = new BuddyEngine({ seed: 4 });
    e.attend({ x: 1, y: 0 }, "pad");
    e.attend({ x: -1, y: 0 }, "pointer");
    expect(e.attention).toBe("pad");
    run(e, 2);
    expect(e.pose.yaw).toBeGreaterThan(20 * DEG);
    e.attend({ x: 50, y: -50 }, "pad");
    run(e, 3);
    expect(e.pose.yaw).toBeLessThan(45 * DEG);
    expect(Math.abs(e.pose.eyeX)).toBeLessThanOrEqual(1);
    expect(Math.abs(e.pose.eyeY)).toBeLessThanOrEqual(1);
  });

  test("Resting keeps still: it doesn't follow the pointer or wander, but the look pad still steers it", () => {
    const e = new BuddyEngine({ seed: 5 });
    e.level = "resting";
    let maxYaw = 0;
    run(e, 20, (p) => {
      e.attend({ x: 1, y: 0 }, "pointer");
      maxYaw = Math.max(maxYaw, Math.abs(p.yaw));
    });
    expect(e.attention).toBe("idle");
    expect(maxYaw).toBeLessThan(1 * DEG);
    e.attend({ x: 1, y: 0 }, "pad");
    run(e, 2);
    expect(e.pose.yaw).toBeGreaterThan(20 * DEG);
  });

  test("the ladder: each step up moves more, and only Lively and Showtime act by themselves", () => {
    for (let i = 1; i < BUDDY_LEVELS.length; i++) {
      expect(LEVEL_FEEL[BUDDY_LEVELS[i]].motion).toBeGreaterThan(LEVEL_FEEL[BUDDY_LEVELS[i - 1]].motion);
      expect(LEVEL_FPS[BUDDY_LEVELS[i]]).toBeGreaterThanOrEqual(LEVEL_FPS[BUDDY_LEVELS[i - 1]]);
    }
    expect(LEVEL_FEEL.resting.whim).toBeNull();
    expect(LEVEL_FEEL.passive.whim).toBeNull();
    const whims = (level: (typeof BUDDY_LEVELS)[number]) => {
      const e = new BuddyEngine({ seed: 6 });
      e.level = level;
      let n = 0, was = false;
      run(e, 120, () => {
        const now = (["tilt", "lookAround", "smile", "nod", "stretch", "hello", "dance"] as const).some((id) => e.isPlaying(id));
        if (now && !was) n++;
        was = now;
      });
      return n;
    };
    expect(whims("passive")).toBe(0);
    expect(whims("lively")).toBeGreaterThan(0);
    expect(whims("showtime")).toBeGreaterThan(whims("lively"));
  });

  test("a move plays, and asking again starts it over instead of stacking", () => {
    const e = new BuddyEngine({ seed: 7 });
    e.settle();
    e.perform("smile");
    run(e, 0.6);
    expect(e.isPlaying("smile")).toBe(true);
    expect(e.pose.smile).toBeGreaterThan(0.8);
    e.perform("smile");
    run(e, 1.7);
    expect(e.isPlaying("smile")).toBe(true); // the first one would have ended by now
    run(e, 0.5);
    expect(e.isPlaying("smile")).toBe(false);
    run(e, 1);
    expect(e.pose.smile).toBeLessThan(0.02);
  });

  test("sleep toggles; a move or the look pad wakes it; the pointer passing by doesn't", () => {
    const e = new BuddyEngine({ seed: 8 });
    let calls = 0;
    const off = e.subscribe(() => calls++);
    e.perform("sleep");
    expect(e.asleep).toBe(true);
    expect(calls).toBe(1);
    run(e, 4);
    expect(e.pose.blinkL).toBe(1);
    expect(e.pose.blinkR).toBe(1);
    expect(e.pose.pitch).toBeLessThan(-8 * DEG);
    e.attend({ x: 1, y: 1 }, "pointer");
    expect(e.asleep).toBe(true);
    expect(e.attention).toBe("idle");
    e.perform("smile"); // wakes; doesn't smile in its sleep
    expect(e.asleep).toBe(false);
    expect(e.isPlaying("smile")).toBe(false);
    expect(e.isPlaying("surprised")).toBe(true);
    expect(calls).toBe(2);
    e.perform("sleep");
    e.perform("sleep");
    expect(e.asleep).toBe(false);
    e.perform("sleep");
    e.attend({ x: 0, y: 0.5 }, "pad");
    expect(e.asleep).toBe(false);
    off();
    e.perform("sleep");
    expect(calls).toBe(6);
  });

  test("it never blinks in its sleep and its eyes stay shut the whole time", () => {
    const e = new BuddyEngine({ seed: 9 });
    e.perform("sleep");
    run(e, 3);
    run(e, 40, (p) => expect(p.blinkL).toBe(1));
  });

  test("what Lens is doing shows, ends when it should, and tells the UI", () => {
    let now = 1_000_000;
    const e = new BuddyEngine({ seed: 10, clock: () => now });
    const seen: MagicState[] = [];
    e.subscribe(() => seen.push(e.magic));
    e.setMagic("thinking");
    run(e, 2);
    expect(e.pose.iris).toBeGreaterThan(0.9);
    expect(e.pose.eyeY).toBeGreaterThan(0.3);
    e.setMagic("done");
    run(e, 0.5);
    expect(e.pose.smile).toBeGreaterThan(0.6);
    run(e, MOOD_SECONDS.done);
    expect(e.magic).toBe("idle");
    expect(seen).toEqual(["thinking", "done", "idle"]);
    const v = e.version;
    e.setMagic("idle");
    expect(e.version).toBe(v); // nothing changed, nobody is told
  });

  test("a stuck 'thinking' lets go after a minute; hearing it again keeps it; 'needs your OK' never times out", () => {
    let now = 0;
    const e = new BuddyEngine({ seed: 11, clock: () => now });
    e.setMagic("thinking");
    run(e, 1);
    const pitchBefore = e.pose.eyeY;
    now += MAGIC_STALE_MS - 1000;
    e.setMagic("thinking"); // still streaming: keeps it alive and doesn't start the pose over
    run(e, 0.1);
    expect(e.magic).toBe("thinking");
    expect(e.pose.eyeY).toBeGreaterThan(pitchBefore * 0.9);
    now += MAGIC_STALE_MS - 1000;
    run(e, 0.1);
    expect(e.magic).toBe("thinking");
    now += 2000;
    run(e, 0.1);
    expect(e.magic).toBe("idle");
    e.setMagic("waiting");
    now += MAGIC_STALE_MS * 100;
    run(e, 5);
    expect(e.magic).toBe("waiting");
  });

  test("Lens needing you wakes a sleeping Buddy; Lens thinking doesn't", () => {
    const e = new BuddyEngine({ seed: 12 });
    e.perform("sleep");
    e.setMagic("thinking");
    run(e, 3);
    expect(e.asleep).toBe(true);
    expect(e.pose.iris).toBeLessThan(0.01);
    e.setMagic("waiting");
    expect(e.asleep).toBe(false);
  });

  test("a gaze that jumps gets a blink; a gaze that drifts doesn't", () => {
    const e = new BuddyEngine({ seed: 13 });
    e.settle();
    run(e, 0.2);
    expect(e.isPlaying("blink")).toBe(false);
    e.attend({ x: GAZE_JUMP + 0.4, y: 0 }, "pad");
    run(e, 2 * FRAME);
    expect(e.isPlaying("blink")).toBe(true);
    const drift = new BuddyEngine({ seed: 13 });
    let blinked = false;
    let x = 0;
    run(drift, 0.6, () => {
      x += 0.01;
      drift.attend({ x, y: 0 }, "pad");
      blinked = blinked || drift.isPlaying("blink");
    });
    expect(blinked).toBe(false);
  });

  test("reduced motion: the nebula holds still and nothing loops, but it still blinks and still looks", () => {
    const e = new BuddyEngine({ seed: 14 });
    e.level = "showtime";
    e.calm = true;
    let blinked = false, whim = false, maxYaw = 0, stir = 0;
    run(e, 60, (p) => {
      blinked = blinked || p.blinkL > 0.9;
      whim = whim || e.isPlaying("tilt") || e.isPlaying("lookAround") || e.isPlaying("nod");
      maxYaw = Math.max(maxYaw, Math.abs(p.yaw));
      // Head, shoulders, arms and feet: none of them drifts by itself. Only the lids move.
      stir = Math.max(stir, Math.abs(p.roll), Math.abs(p.pitch), Math.abs(p.sway), Math.abs(p.lift), Math.abs(p.lean), Math.abs(p.bodyShift), Math.abs(p.hop));
      expect(p.breath).toBeCloseTo(0, 12); // +0 or -0
    });
    expect(e.pose.cloud).toBe(0);
    expect(blinked).toBe(true);
    expect(whim).toBe(false);
    expect(maxYaw).toBeLessThan(1 * DEG);
    expect(stir).toBeLessThan(1e-9);
    e.attend({ x: 1, y: 0 }, "pad");
    run(e, 2);
    expect(e.pose.yaw).toBeGreaterThan(20 * DEG);
  });

  test("the billow runs faster while Lens works and slower asleep, and never runs backwards", () => {
    const rate = (prep: (e: BuddyEngine) => void) => {
      const e = new BuddyEngine({ seed: 15 });
      prep(e);
      run(e, 6);
      const a = e.pose.cloud;
      let last = a;
      run(e, 4, (p) => {
        expect(p.cloud).toBeGreaterThanOrEqual(last);
        last = p.cloud;
      });
      return (e.pose.cloud - a) / 4;
    };
    const idle = rate(() => {});
    const working = rate((e) => e.setMagic("acting"));
    const asleep = rate((e) => e.perform("sleep"));
    expect(idle).toBeGreaterThan(0.9);
    expect(idle).toBeLessThan(1.1);
    expect(working).toBeGreaterThan(idle * 1.5);
    expect(asleep).toBeLessThan(idle * 0.7);
  });

  test("it rises into the frame, and sinks back out", () => {
    const e = new BuddyEngine({ seed: 16 });
    expect(e.pose.presence).toBe(0);
    e.enter();
    run(e, 0.3);
    expect(e.pose.presence).toBeGreaterThan(0.2);
    expect(e.pose.presence).toBeLessThan(0.9);
    run(e, 1.7);
    expect(e.pose.presence).toBeGreaterThan(0.99);
    e.leave();
    run(e, 1.5);
    expect(e.pose.presence).toBeLessThan(0.01);
    e.settle();
    expect(e.pose.presence).toBe(1);
  });

  test("the rig adds on top: held lids, a held smile, brighter eyes", () => {
    const e = new BuddyEngine({ seed: 17 });
    e.rig.leftEye = 1;
    e.rig.smile = 1;
    e.rig.glow = 1;
    e.rig.glowWidth = 0.9;
    run(e, 2);
    expect(e.pose.blinkL).toBe(1);
    expect(e.pose.blinkR).toBeLessThan(1);
    expect(e.pose.smile).toBeGreaterThan(0.98);
    expect(e.pose.glow).toBeGreaterThan(0.98);
    expect(e.pose.glowWidth).toBe(0.9);
    expect(DEFAULT_RIG.leftEye).toBe(0);
    expect(new BuddyEngine().rig).toEqual({ ...DEFAULT_RIG });
  });

  test("a long frame is cut short, and bad frames are ignored", () => {
    const e = new BuddyEngine({ seed: 18 });
    e.step(60);
    expect(e.pose.time).toBeCloseTo(MAX_STEP_S, 9);
    e.step(Number.NaN);
    e.step(-5);
    e.step(Number.POSITIVE_INFINITY);
    expect(e.pose.time).toBeCloseTo(MAX_STEP_S, 9);
    expect(finite(e.pose)).toBe(true);
  });

  test("five minutes of anything: every value stays finite and inside its range", () => {
    const TALKS: TalkPhase[] = ["idle", "listening", "thinking", "speaking"];
    const HOLDS = WEAR.filter((w) => w.slot === "hand").map((w) => w.hold!);
    for (const seed of [21, 22, 23]) {
      const e = new BuddyEngine({ seed });
      const rand = seeded(seed * 7);
      const reactor = new VoiceReactor();
      e.enter();
      for (let i = 0; i < 5 * 60 * 30; i++) {
        const r = rand();
        if (r < 0.01) e.perform(MOVE_IDS[Math.floor(rand() * MOVE_IDS.length)]);
        else if (r < 0.03) e.attend({ x: rand() * 6 - 3, y: rand() * 6 - 3 }, rand() < 0.5 ? "pointer" : "pad");
        else if (r < 0.035) e.attend(null, rand() < 0.5 ? "pointer" : "pad");
        else if (r < 0.04) e.setMagic(STATES[Math.floor(rand() * STATES.length)]);
        else if (r < 0.045) e.level = BUDDY_LEVELS[Math.floor(rand() * BUDDY_LEVELS.length)];
        else if (r < 0.05) e.calm = rand() < 0.5;
        else if (r < 0.06) e.hear(rand() < 0.3 ? null : reactor.sample(-80 + rand() * 80, 1 / 30));
        else if (r < 0.065) e.setTalk(TALKS[Math.floor(rand() * TALKS.length)]);
        else if (r < 0.075) e.word();
        else if (r < 0.08) e.hold = rand() < 0.5 ? null : HOLDS[Math.floor(rand() * HOLDS.length)];
        const p = e.step(rand() < 0.02 ? rand() * 3 : 1 / 30);
        expect(finite(p)).toBe(true);
        expect(bodyRig(p, BUILDS[seed % 2 ? "ray" : "iris"]).joints.every((v) => Number.isFinite(v))).toBe(true);
        // However many things ask at once, no limb goes where a body can't.
        expect(p.hop).toBeGreaterThanOrEqual(0);
        expect(p.hop).toBeLessThanOrEqual(HOP_MAX);
        expect(Math.abs(p.sway)).toBeLessThanOrEqual(SWAY_MAX + 1e-6);
        for (const s of ["L", "R"] as const) {
          expect(p[`arm${s}`]).toBeGreaterThanOrEqual(ARM_SWING[0] - 1e-6);
          expect(Math.hypot(p[`arm${s}`], p[`armOn${s}`])).toBeLessThanOrEqual(ARM_SWING[1] + 1e-6);
          expect(Math.hypot(p[`fore${s}`], p[`foreOn${s}`])).toBeLessThanOrEqual(ELBOW_BEND + 1e-6);
        }
        for (const k of ["blinkL", "blinkR", "iris", "presence", "crouch"] as const) {
          expect(p[k]).toBeGreaterThanOrEqual(0);
          expect(p[k]).toBeLessThanOrEqual(1);
        }
        expect(Math.abs(p.eyeX)).toBeLessThanOrEqual(1.0001);
        expect(Math.abs(p.eyeY)).toBeLessThanOrEqual(1.0001);
        // The head on its neck. A move can turn all of it once round, and over.
        expect(Math.abs(p.yaw - p.bodyTurn)).toBeLessThan(75 * DEG);
        expect(Math.abs(p.bodyTurn)).toBeLessThan(400 * DEG);
        expect(Math.abs(p.flip)).toBeLessThan(400 * DEG);
        for (const k of ["curlL", "curlR", "fingerL", "fingerR", "thumbL", "thumbR", "knees"] as const) {
          expect(p[k]).toBeGreaterThanOrEqual(0);
          expect(p[k]).toBeLessThanOrEqual(1);
        }
        for (const k of ["stepUpL", "stepUpR", "sink"] as const) expect(p[k]).toBeGreaterThanOrEqual(0);
        expect(Math.abs(p.pitch)).toBeLessThan(60 * DEG);
        expect(Math.abs(p.roll)).toBeLessThan(45 * DEG);
        expect(p.eyeScale).toBeGreaterThan(0.5);
        expect(p.eyeScale).toBeLessThan(2);
        expect(p.glow).toBeGreaterThanOrEqual(-0.01);
        expect(p.glow).toBeLessThan(1.7);
        expect(p.energy).toBeGreaterThanOrEqual(-0.01);
        expect(p.energy).toBeLessThan(1.7);
      }
    }
  });
});

describe("voice", () => {
  /** Feeds `seconds` of one level at 30 samples a second; returns every reaction. */
  const feed = (r: VoiceReactor, db: number, seconds: number) => {
    const out = [];
    for (let i = 0; i < Math.round(seconds * 30); i++) out.push(r.sample(db, 1 / 30));
    return out;
  };

  test("loudness: full-scale sine is about −3 dBFS, half of it 6 dB less, nothing is silence", () => {
    const sine = Float32Array.from({ length: 1024 }, (_, i) => Math.sin((i / 1024) * Math.PI * 16));
    expect(loudness(sine)).toBeCloseTo(-3.01, 1);
    expect(loudness(sine.map((v) => v / 2))).toBeCloseTo(-9.03, 1);
    expect(loudness(new Float32Array(256))).toBe(SILENCE_DB);
    expect(loudness([])).toBe(SILENCE_DB);
  });

  test("a quiet room gets no reaction", () => {
    const r = new VoiceReactor();
    for (const d of feed(r, -60, 5)) {
      expect(d.glow).toBe(0);
      expect(d.wide).toBeCloseTo(0, 6);
      expect(d.lean).toBeCloseTo(0, 6);
    }
  });

  test("soft speech draws it in; loud speech widens its eyes and pushes it back", () => {
    const soft = new VoiceReactor();
    feed(soft, -60, 3);
    const s = feed(soft, -40, 0.8).at(-1)!;
    expect(s.glow).toBeGreaterThan(0.15);
    expect(s.lean).toBeGreaterThan(0.03);
    expect(s.squint).toBeGreaterThan(0.1);
    expect(s.wide).toBeLessThan(0.1);
    const loud = new VoiceReactor();
    feed(loud, -60, 3);
    const l = feed(loud, -10, 0.8).at(-1)!;
    expect(l.wide).toBeGreaterThan(0.2);
    expect(l.lean).toBeLessThan(0);
    expect(l.energy).toBeGreaterThan(0.3);
  });

  test("it nods when a phrase ends, and not after a blip", () => {
    const dips = (speech: number) => {
      const r = new VoiceReactor();
      feed(r, -60, 3);
      feed(r, -38, speech);
      return Math.min(...feed(r, -60, 1.2).map((d) => d.pitch));
    };
    expect(dips(1.5)).toBeLessThan(-0.08);
    expect(dips(0.2)).toBeGreaterThan(-0.01);
  });

  test("a sudden sound makes it start, then it settles", () => {
    const r = new VoiceReactor();
    feed(r, -55, 3);
    const hit = r.sample(-12, 1 / 30);
    expect(hit.lift).toBeGreaterThan(0.01);
    const after = feed(r, -55, 3).at(-1)!;
    expect(after.lift).toBeLessThan(0.001);
  });

  test("it gets used to a steady hum instead of reacting to it for ever", () => {
    const r = new VoiceReactor();
    feed(r, -60, 2);
    const first = feed(r, -44, 1).at(-1)!.glow;
    const later = feed(r, -44, 90).at(-1)!.glow;
    expect(first).toBeGreaterThan(0.1);
    expect(later).toBeLessThan(first * 0.5);
  });

  test("bad samples are silence, never a jump", () => {
    const r = new VoiceReactor();
    feed(r, -60, 2);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 400]) {
      const d = r.sample(bad, 1 / 30);
      for (const v of Object.values(d)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
    }
    expect(Object.values(r.sample(-60, Number.NaN)).every((v) => typeof v !== "number" || Number.isFinite(v))).toBe(true);
  });
});
