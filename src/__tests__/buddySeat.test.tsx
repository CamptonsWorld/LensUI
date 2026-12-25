// Lens Buddy sits down (src/buddy/seat.ts): on the floor with its legs crossed. What it does up there goes
// on, what needs its legs gets it up, what it wears stays off the floor, and every view goes down with it.
// Plan: docs/plans/buddy-comes-here.md.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { carried, peeking } from "../buddy/deskLife";
import { BuddyEngine, byItself } from "../buddy/engine";
import { paintFor } from "../buddy/looks";
import { MOVES, moveById, type MoveId } from "../buddy/moves";
import { arrange } from "../buddy/render/arrange";
import { BUILDS, J, bodyRig, legsOf, newBodyRig, restAnkleY, soleY, type Build } from "../buddy/render/body";
import { graspBox, graspOf } from "../buddy/render/grasp";
import { DESK_BOX, deskLines } from "../buddy/deskSize";
import { SHOTS, fitFigure, headIn, layoutFor, onHead, seatedFrame, standsIn } from "../buddy/render/layout";
import { NO_FLOOR, WEAR_LOOSE } from "../buddy/render/loose";
import { Paper } from "../buddy/render/paper";
import { buildFor, noShape } from "../buddy/render/shape";
import { buildBodyWear } from "../buddy/render/wearMeshes";
import { SIT_S, UP_S, edgeY, offItsFeet, seatDrop, sitting } from "../buddy/seat";
import { MovesTab } from "../buddy/studio/MovesTab";
import { hintFor, statusOf } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { movingAsked } from "../buddy/talk/moving";
import type { TalkPorts } from "../buddy/talk/ports";
import { TalkRunner } from "../buddy/talk/runner";
import { BUDDY_WHO, noDelta, type BuddyPose, type BuddyShape, type BuddyStyle } from "../buddy/types";
import { WEAR, inHand } from "../buddy/wear";

const STEP = 1 / 60;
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
const seated = (over: Partial<BuddyEngine> = {}): BuddyEngine => {
  const e = standing(over);
  e.perform("sit");
  run(e, 2.5);
  return e;
};
const NO_SHAPE = noShape();
/** Both ends of every slider that changes how tall it is or how far its limbs go, and the body as it is drawn. */
const SHAPES: readonly BuddyShape[] = [
  NO_SHAPE, { ...NO_SHAPE, legs: -1 }, { ...NO_SHAPE, legs: 1 }, { ...NO_SHAPE, torso: -1 }, { ...NO_SHAPE, torso: 1 }, { ...NO_SHAPE, arms: 1, hands: 1 }, { ...NO_SHAPE, limbs: 1, hips: 1 },
];
const builds = (): { name: string; b: Build }[] => BUDDY_WHO.flatMap((who) => SHAPES.map((s, i) => ({ name: `${who} ${i}`, b: buildFor(who, s) })));

// ── How it sits ────────────────────────────────────────────────────────────────────────────────

describe("sitting down on the floor", () => {
  test("its feet cross, its hips come down to them and its hands lie on its shins, on every body", () => {
    const pose = seated().pose, rig = newBodyRig();
    for (const { name, b } of builds()) {
      bodyRig(pose, b, rig);
      const at = (j: number) => ({ x: rig.joints[j * 2], y: rig.joints[j * 2 + 1], z: rig.depths[j] });
      const floor = soleY(b), hips = at(J.hipL).y, knees = [at(J.kneeL), at(J.kneeR)], feet = [at(J.ankleL), at(J.ankleR)], hands = [at(J.handL), at(J.handR)];
      expect({
        name,
        // Its hips are nearly on the floor, and nothing of it is under it.
        low: floor - hips < 0.24 && floor - hips > 0.08,
        above: [...knees, ...feet, ...hands].every((p) => p.y < floor),
        // Knees out to their own sides, and each foot under the other leg, in front of it.
        knees: knees[0].x < at(J.hipL).x - 0.15 && knees[1].x > at(J.hipR).x + 0.15,
        crossed: feet[0].x > -0.06 && feet[1].x < 0.06 && feet.every((f) => f.z > 0.08),
        // Its hands are over its legs and not in the air.
        hands: hands.every((h) => floor - h.y < 0.4 && h.z > 0.15),
      }).toEqual({ name, low: true, above: true, knees: true, crossed: true, hands: true });
    }
  });

  test("on the way down and up again no foot goes through the floor, and its head never jumps", () => {
    const e = standing(), rig = newBodyRig();
    for (const go of ["sit", "stand"] as const) {
      e.perform(go);
      let last = e.pose.sink, jump = 0, under = -9;
      run(e, 2, (p) => {
        jump = Math.max(jump, Math.abs(p.sink - last));
        last = p.sink;
        for (const b of [BUILDS.ray, BUILDS.iris]) {
          bodyRig(p, b, rig);
          under = Math.max(under, rig.joints[J.ankleL * 2 + 1] - restAnkleY(b), rig.joints[J.ankleR * 2 + 1] - restAnkleY(b));
        }
      });
      expect({ go, smooth: jump < 0.04, under: under < 0.012 }).toEqual({ go, smooth: true, under: true });
    }
    expect(e.pose.sink).toBeLessThan(0.01);
  });

  test("how far its head comes down is known all the way", () => {
    const e = standing();
    e.perform("sit");
    let off = 0;
    run(e, 2, (p) => (off = Math.max(off, Math.abs(p.sink - e.lower))));
    e.perform("stand");
    run(e, 2, (p) => (off = Math.max(off, e.lower - p.sink)));
    e.perform("sit");
    run(e, 2.5);
    // The view and its talk box go by this. They are never under its head on the way down, and no more than a little over it.
    expect(off).toBeLessThan(0.01);
    expect(e.lower).toBeCloseTo(seatDrop("floor"), 5);
    expect(e.pose.sink).toBeCloseTo(e.lower, 2);
  });

  test("a move on top of it can't use its legs, and the same move on its feet is as it was", () => {
    const d = { ...noDelta(), hop: 0.2, stepOutL: 0.3, knees: 1, turn: 0.4, armR: 1.2 };
    expect(offItsFeet(d, 0)).toBe(d);
    expect(offItsFeet(d, 1)).toMatchObject({ hop: 0, stepOutL: 0, knees: 0, turn: 0.4, armR: 1.2 });
    const none = noDelta();
    sitting(none, "floor", 0);
    expect(none).toEqual(noDelta());
  });
});

/** On the Dock (src/surfaces/DeskBuddySurface.tsx). */
const onEdge = (over: Partial<BuddyEngine> = {}): BuddyEngine => {
  const e = standing(over);
  e.sit("edge");
  run(e, 2.5);
  return e;
};

describe("sitting on an edge", () => {
  test("its thighs lie on it, its legs hang over it and its hands are on it beside it, on every body", () => {
    const rig = newBodyRig();
    for (const { name, b } of builds()) {
      const line = edgeY(b), hang: boolean[] = [];
      const e = onEdge();
      // Its feet swing now and then: they hang there all the while.
      run(e, 14, (p) => {
        bodyRig(p, b, rig);
        const at = (j: number) => ({ x: rig.joints[j * 2], y: rig.joints[j * 2 + 1], z: rig.depths[j] });
        const over = [at(J.kneeL), at(J.kneeR)].every((k) => k.z > 0.25), down = [at(J.ankleL), at(J.ankleR)].every((a) => a.y > line + 0.2 && a.y < soleY(b) + 0.02);
        const seat = [at(J.hipL), at(J.hipR)].every((h) => line - h.y > 0.04 && line - h.y < 0.13);
        const hands = Math.abs(at(J.handL).y - line) < 0.19 && Math.abs(at(J.handR).y - line) < 0.19 && at(J.handL).x < at(J.hipL).x - 0.1 && at(J.handR).x > at(J.hipR).x + 0.1;
        hang.push(over && down && seat && hands);
      });
      expect({ name, hangs: hang.every(Boolean) }).toEqual({ name, hangs: true });
    }
  }, 20_000);

  test("put down there it only has to let go, and on its way off it takes its time", () => {
    const takes = (on: "edge" | null, quick: boolean): number => {
      const e = on ? standing() : onEdge();
      let long = 0;
      e.sit(on, Infinity, quick);
      run(e, 2, (p, t) => Math.abs(p.sink - (on ? seatDrop("edge") : 0)) > 0.02 && (long = t));
      return long;
    };
    expect(takes("edge", true)).toBeLessThan(0.65);
    expect(takes("edge", false)).toBeGreaterThan(0.75);
    expect(takes(null, false)).toBeGreaterThan(0.45);
  });

  test("there is no floor under its feet there, in a hand or in a leap", () => {
    const e = standing();
    expect([e.pose.aloft, e.pose.edge]).toEqual([0, 0]);
    expect([onEdge().pose.aloft, onEdge().pose.edge]).toEqual([1, 1]);
    // On the floor its light is under it.
    expect([seated().pose.aloft, seated().pose.edge]).toEqual([0, 0]);
    e.desk(carried(1, { x: 0, y: 0 }, 1));
    run(e, 0.1);
    expect([e.pose.aloft, e.pose.edge]).toEqual([1, 0]);
    const light = (engine: BuddyEngine) => {
      const style = styleFor("ray");
      return arrange({ pose: { ...engine.pose }, rig: { ...engine.rig }, style, paint: paintFor(style, false, [0.4, 0.5, 1]), light: false, frame: { zoom: 0.4, aim: 0.95, whole: true }, held: null }, 200, 240).floor;
    };
    expect(light(standing())).toBeGreaterThan(0);
    expect([light(onEdge()), light(e)]).toEqual([0, 0]);
  });

  test("Lens Core stands and seats it by the same lines, before its page has said which body it has", () => {
    const [, soles, seat] = /pub const LINES: Lines = Lines \{ soles: ([\d.]+), seat: ([\d.]+) \};/.exec(readFileSync("src-tauri/src/buddy/edge.rs", "utf8"))!;
    const ray = deskLines(BUILDS.ray);
    expect(ray.soles).toBeCloseTo(Number(soles), 0);
    expect(ray.seat).toBeCloseTo(Number(seat), 0);
    for (const { name, b } of builds()) {
      const { soles, seat } = deskLines(b);
      // Its soles are in its box, and it sits a good way over them.
      expect({ name, in: soles > 15 && seat - soles > 25 && seat < DESK_BOX.h / 2 }).toEqual({ name, in: true });
    }
  });
});

// ── In the engine ──────────────────────────────────────────────────────────────────────────────

describe("sitting is how it is from then on", () => {
  test("told to sit it stays there, told again too, and it says so once", () => {
    const e = standing();
    let told = 0;
    e.subscribe(() => told++);
    e.perform("sit");
    run(e, 30);
    expect([e.seated, told, e.pose.sink > 0.85]).toEqual(["floor", 1, true]);
    e.perform("sit");
    run(e, 1);
    expect([e.seated, told]).toEqual(["floor", 1]);
    e.perform("stand");
    run(e, UP_S + 0.5);
    expect([e.seated, told, e.pose.sink < 0.01]).toEqual([null, 2, true]);
  });

  test("it waves, cheers, bows and stretches without getting up", () => {
    for (const id of ["hello", "cheer", "bow", "stretch", "highFive", "heart", "point"] as const) {
      const e = seated();
      e.perform(id);
      let low = 9;
      run(e, moveById(id).seconds + 0.3, (p) => (low = Math.min(low, p.sink)));
      expect({ id, seated: e.seated, stays: low > 0.86 }).toEqual({ id, seated: "floor", stays: true });
    }
  });

  test("for a dance or a jump it gets up first, and is on its feet from then on", () => {
    for (const id of ["dance", "jump", "backflip", "squats", "moonwalk"] as const) {
      const e = seated();
      e.perform(id);
      let early = false;
      run(e, 5, (p) => (early ||= e.isPlaying(id) && p.sink > 0.6 && id !== "squats"));
      expect({ id, early, seated: e.seated }).toEqual({ id, early: false, seated: null });
    }
  });

  test("something that happens doesn't get it up: it cheers instead of jumping", () => {
    const e = seated();
    e.react("jump");
    run(e, 0.5);
    expect([e.isPlaying("cheer"), e.isPlaying("jump"), e.seated]).toEqual([true, false, "floor"]);
    run(e, 3);
    e.react("dance");
    run(e, 0.5);
    expect([e.isPlaying("smile"), e.seated]).toEqual([true, "floor"]);
  });

  test("in a row it sits, waves from there, and is up again for the dance", () => {
    const e = standing(), did: string[] = [];
    const note = () => {
      const now = (["hello", "dance"] as const).filter((m) => e.isPlaying(m)).join("+") + (e.seated ? " seated" : "");
      if (now !== did[did.length - 1]) did.push(now);
    };
    e.perform("sit", "hello", "dance");
    run(e, 9, note);
    expect(did).toEqual([" seated", "hello seated", "hello", "", "dance", ""].filter((s, i, all) => did.includes(s) || all[i] === s));
    expect(did.indexOf("hello seated")).toBeGreaterThan(did.indexOf(" seated"));
    expect(did.indexOf("dance")).toBeGreaterThan(did.indexOf("hello seated"));
    expect(did).not.toContain("dance seated");
  });

  test("for so many seconds it gets up by itself, and so does the picture of it", () => {
    const e = standing();
    e.perform({ move: "sit", seconds: 4 });
    run(e, 2.5);
    expect(e.seated).toBe("floor");
    run(e, 2);
    expect([e.seated, e.pose.sink < 0.02]).toEqual([null, true]);
    expect(byItself("sit")).toEqual({ move: "sit", seconds: moveById("sit").seconds });
    expect(byItself("hello")).toBe("hello");
  });

  test("it can nod off there, and wakes up there", () => {
    const e = seated();
    e.nap(true);
    run(e, 4);
    expect([e.asleep, e.seated, e.pose.sink > 0.8]).toEqual([true, "floor", true]);
    e.nap(false);
    run(e, 2);
    expect([e.asleep, e.seated]).toEqual([false, "floor"]);
  });

  test("picked up its legs hang, behind an edge it stands, and after either it sits down again", () => {
    for (const held of [carried(1, { x: 0, y: 0 }, 1), peeking("left", 1, 1)]) {
      const e = seated();
      e.desk(held);
      run(e, 1.5);
      expect([e.lower, e.seated]).toEqual([0, "floor"]);
      e.desk(null);
      run(e, 2);
      expect(e.lower).toBeCloseTo(seatDrop("floor"), 5);
    }
  });

  test("by itself it does nothing up there that needs its legs, not even on stage", () => {
    const legs: MoveId[] = MOVES.filter((m) => ["body", "dances"].includes(m.group) && !["sit", "cheer", "bow", "stretch"].includes(m.id)).map((m) => m.id);
    for (const [level, temper] of [["lively", "playful"], ["showtime", "playful"], ["showtime", "calm"]] as const) {
      const e = seated({ level, temper } as Partial<BuddyEngine>);
      const did = new Set<string>();
      run(e, 120, () => legs.forEach((id) => e.isPlaying(id) && did.add(id)));
      expect({ level, temper, did: [...did], seated: e.seated }).toEqual({ level, temper, did: [], seated: "floor" });
    }
  }, 20_000);

  test("told to set off it is awake and up, and done with what took all of it. A wave goes on", () => {
    const e = seated();
    e.nap(true);
    run(e, 3);
    e.setOff();
    expect([e.asleep, e.seated]).toEqual([false, null]);
    for (const [move, whole] of [["dance", true], ["squats", true], ["hello", false], ["nod", false]] as const) {
      const d = standing();
      d.perform(move);
      run(d, 0.8);
      expect({ move, whole: d.whole }).toEqual({ move, whole });
      d.setOff();
      expect({ move, whole: d.whole }).toEqual({ move, whole: false });
      run(d, 0.5);
      expect({ move, goesOn: d.isPlaying(move) }).toEqual({ move, goesOn: !whole });
    }
    const joined = standing();
    joined.join(() => noDelta());
    joined.setOff();
    expect(joined.joined).toBe(false);
  });

  test("on its way it is drawn at full speed, and once it sits it rests like any other", () => {
    const e = standing({ level: "passive" } as Partial<BuddyEngine>);
    e.perform("sit");
    run(e, 0.5);
    expect(e.resting).toBe(false);
    run(e, SIT_S + 1);
    expect(e.resting).toBe(true);
  });

  test("something they do together gets it up, and ends when it is told to sit", () => {
    const e = seated();
    e.join(() => noDelta());
    run(e, 1.5);
    expect(e.lower).toBe(0);
    e.perform("sit");
    run(e, 2);
    expect([e.joined, e.seated, e.lower > 0.85]).toEqual([false, "floor", true]);
  });
});

// ── What it wears ──────────────────────────────────────────────────────────────────────────────

describe("what it wears stays off the floor", () => {
  const paper = new Paper();
  const sceneOf = (wear: Partial<BuddyStyle["wear"]>, who: "ray" | "iris", shape: BuddyShape, engine: BuddyEngine) => {
    const base = styleFor(who), style: BuddyStyle = { ...base, shape, material: "comic", wear: { ...base.wear, head: "none", face: "none", neck: "none", hand: "none", ...wear } }, held = inHand(style);
    engine.hold = held?.hold ?? null;
    return { pose: { ...run(engine, 1.5) }, rig: { ...engine.rig }, style, paint: paintFor(style, false, [0.4, 0.5, 1]), light: false, frame: { zoom: 0.4, aim: 0.95, whole: true }, held };
  };

  test("a cape lies down on it, however long the body is, and what is stiff ends there", () => {
    for (const who of BUDDY_WHO) {
      for (const shape of SHAPES) {
        for (const id of ["cape", "skis", "surfboard", "tail", "satchel"]) {
          const scene = sceneOf({ back: id }, who, shape, seated()), a = arrange(scene, 200, 240), floor = a.l.y + soleY(a.build) * a.l.unit;
          expect(a.ground).toBeGreaterThan(floor);
          expect(a.ground).toBeLessThan(floor + 0.04 * a.l.unit);
          expect({ who, id, lies: a.back!.floor > NO_FLOOR }).toEqual({ who, id, lies: id === "cape" });
          paper.draw(scene, 200, 240);
          // Under the floor there is only the light on it: nothing as solid as a cape.
          let solid = 0;
          for (let i = Math.ceil(a.ground + 1) * 200 * 4; i < paper.pixels.length; i += 4) if (paper.pixels[i + 3] > 160) solid++;
          expect({ who, id, shape, solid }).toEqual({ who, id, shape, solid: 0 });
        }
      }
    }
  }, 20_000);

  test("on an edge it lies on that, and nothing on its back hangs in front of what is under it", () => {
    for (const who of BUDDY_WHO) {
      for (const id of WEAR.filter((w) => w.slot === "back").map((w) => w.id)) {
        const scene = sceneOf({ back: id }, who, NO_SHAPE, onEdge()), a = arrange(scene, 200, 240);
        expect(a.ground).toBeCloseTo(a.l.y + edgeY(a.build) * a.l.unit, 3);
      }
      // Its own light is not on it either.
      const bare = sceneOf({}, who, NO_SHAPE, onEdge()), caped = sceneOf({ back: "cape" }, who, NO_SHAPE, onEdge()), { ground } = arrange(bare, 200, 240);
      const under = (scene: typeof bare) => {
        paper.draw(scene, 200, 240);
        let some = 0;
        for (let i = Math.ceil(ground + 1) * 200 * 4; i < paper.pixels.length; i += 4) if (paper.pixels[i + 3] > 40) some++;
        return some;
      };
      expect(Math.abs(under(caped) - under(bare))).toBeLessThan(12);
    }
  }, 20_000);

  test("standing, a cape hangs as it always did, and in a flip nothing ends at a floor that isn't there", () => {
    const at = arrange(sceneOf({ back: "cape" }, "ray", NO_SHAPE, standing()), 200, 240), mesh = buildBodyWear("cape")!;
    let low = 0;
    for (let i = 1; i < mesh.positions.length; i += 3) low = Math.min(low, mesh.positions[i]);
    expect(at.back!.floor).toBeLessThan(low - 0.1);
    const e = standing();
    e.perform("backflip");
    run(e, moveById("backflip").best);
    const scene = { ...sceneOf({ back: "cape" }, "ray", NO_SHAPE, standing()), pose: { ...e.pose } }, over = arrange(scene, 200, 240);
    expect(Math.abs(e.pose.flip)).toBeGreaterThan(0.5);
    expect([over.ground, over.back!.floor]).toEqual([Infinity, NO_FLOOR]);
  });

  test("what hangs from its hand is held up, clear of the floor", () => {
    for (const { id, hold } of WEAR.filter((w) => w.slot === "hand")) {
      const loose = WEAR_LOOSE[id], hangs = loose?.way[1] === -1;
      expect({ id, sitting: !!hold?.sitting }).toEqual({ id, sitting: hangs });
      if (!hangs) continue;
      for (const { name, b } of builds()) {
        const e = seated();
        e.hold = hold!;
        const under = graspBox(id, graspOf(hold, b, bodyRig(run(e, 1.5), b))).y1;
        expect({ id, name, clear: under < soleY(b) - 0.04 }).toEqual({ id, name, clear: true });
      }
    }
  });
});

// ── In a view ──────────────────────────────────────────────────────────────────────────────────

describe("the view goes down with it", () => {
  test("close in by as much as its head, and the whole of it is seen from nearer, on the same floor", () => {
    for (const { b } of builds()) {
      const drop = seatDrop("floor") * legsOf(b), sole = soleY(b);
      for (const shot of ["bust", "close"] as const) expect(seatedFrame(shot, SHOTS[shot], drop, sole).aim).toBeCloseTo(SHOTS[shot].aim + drop, 6);
      const full = fitFigure("full", SHOTS.full, sole), sat = seatedFrame("full", full, drop, sole);
      expect(sat.zoom).toBeGreaterThan(full.zoom * 1.3);
      const floorAt = (f: typeof full) => ((l) => l.y + sole * l.unit)(layoutFor(600, 800, f));
      expect(floorAt(sat)).toBeCloseTo(floorAt(full), 3);
      // Its head is in the picture, and the whole of it is about as tall there as it was.
      const l = layoutFor(600, 800, sat), top = l.y + (drop - 0.4) * l.unit, was = layoutFor(600, 800, full);
      expect(top).toBeCloseTo(was.y - 0.4 * was.unit, 3);
      expect(seatedFrame("full", full, 0, sole)).toBe(full);
    }
  });

  test("a click on its head is one wherever its head is", () => {
    for (const { b } of builds()) {
      const pose = seated().pose, l = layoutFor(150, 204, SHOTS.full), down = headIn(l, pose, b), head = bodyRig(pose, b).headY - 0.2;
      expect(onHead(down, l.x, l.y + head * l.unit)).toBe(true);
      expect(onHead(down, l.headX, l.headY)).toBe(false);
      expect(onHead(headIn(l, standing().pose, b), l.headX, l.headY)).toBe(true);
    }
  });

  test("on the desktop its talk box comes down with it: as many px as its head", () => {
    for (const { b } of builds()) {
      const { unit } = standsIn(DESK_BOX.w, DESK_BOX.h, b), e = seated();
      expect(e.lower * unit * legsOf(b)).toBeCloseTo((bodyRig(e.pose, b).headY - bodyRig(standing().pose, b).headY) * unit, 0);
    }
    const css = readFileSync("src/surfaces/deskBuddy.css", "utf8"), page = readFileSync("src/surfaces/DeskBuddySurface.tsx", "utf8");
    // The page measures the figure's box as the stylesheet has it.
    expect(css).toContain(`width: calc(${DESK_BOX.w}px * var(--dbd-size, 1));`);
    expect(css).toContain(`height: calc(${DESK_BOX.h}px * var(--dbd-size, 1));`);
    expect(page).toContain("standsIn(DESK_BOX.w, DESK_BOX.h, build).unit");
    expect(page).toContain("unit.current * big * legsOf(build)");
    expect(css).toMatch(/\.dbd-panel \{[^}]*z-index: 1;\s*translate: 0 var\(--dbd-lower, 0px\);/);
    expect(page).toContain('setProperty("--dbd-lower"');
  });
});

// ── In words, and in the studio ────────────────────────────────────────────────────────────────

describe("asked to", () => {
  const moves = (say: string, sits = false) => movingAsked(say, [], () => 0, sits)?.moves ?? null;

  test("sit down and stand up are heard however they are said", () => {
    for (const say of ["sit", "sit down", "take a seat", "sit on the floor", "sit cross-legged", "have a seat", "please sit down", "can you sit down?", "Sit yourself down."]) expect({ say, moves: moves(say) }).toEqual({ say, moves: ["sit"] });
    for (const say of ["stand up", "stand back up", "on your feet", "get back on your feet", "stop sitting"]) expect({ say, moves: moves(say, true) }).toEqual({ say, moves: ["stand"] });
    expect(moves("sit down, then wave")).toEqual(["sit", "hello"]);
    expect(moves("sit down and give me a high five")).toEqual(["sit", "highFive"]);
    expect(moves("sit for ten seconds")).toEqual([{ move: "sit", seconds: 10 }]);
    // Out of a chair, or a stretch: it depends on where it is.
    expect(moves("get up", true)).toEqual(["stand"]);
    expect(moves("get up", false)).not.toEqual(["stand"]);
    // Not about it at all.
    for (const say of ["sit rep", "what does sit down mean", "who sat down", "stand up comedy", "find the sit down meeting"]) expect({ say, moves: moves(say) }).toEqual({ say, moves: null });
  });

  const talkTo = (body: { seated?: "floor" | null }) => {
    const did: unknown[] = [];
    const ports = { brains: ["lens"], speak: null, voices: [], listen: null, ask: async () => "" } as unknown as TalkPorts;
    const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined, perform: (...m: unknown[]) => void did.push(...m), ...body } as never, ports, { name: "Pip", brain: "lens", speak: false, voice: "" } as never);
    return { did, say: async (text: string) => {
      runner.send(text);
      await new Promise((r) => setTimeout(r, 5));
      return runner.now().reply;
    } };
  };

  test("it says that it does, or that it is already", async () => {
    const up = talkTo({ seated: null }), down = talkTo({ seated: "floor" });
    expect(await up.say("sit down")).toBe("That's better.");
    expect(await up.say("stand up")).toBe("I'm on my feet already.");
    expect(await down.say("sit down")).toBe("I'm sitting already.");
    expect(await down.say("get up")).toBe("Up I get.");
    expect([up.did, down.did]).toEqual([["sit"], ["stand"]]);
  });

  test("the line over it says that it sits, and Lens's own states go before that", () => {
    const base = { asleep: false, magic: "idle", attention: "idle", level: "passive", reel: false, talk: "idle", seated: "floor" } as const;
    expect(statusOf(base)).toBe("Sitting");
    expect(statusOf({ ...base, level: "resting" })).toBe("Sitting");
    expect(statusOf({ ...base, asleep: true })).toBe("Asleep");
    expect(statusOf({ ...base, talk: "listening" })).toBe("Listening");
    expect(statusOf({ ...base, seated: null })).toBe("Awake");
    expect(hintFor({ reel: false, asleep: false, level: "passive", follow: true, talk: "idle" })).not.toBe("");
  });

  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  test("its tile gets it up again", () => {
    const none = () => undefined;
    const tab = (sits: boolean) =>
      renderToStaticMarkup(<MovesTab at="body" style={styleFor("ray")} temper="calm" onTemper={none} asleep={false} seated={sits} magic="idle" onMove={none} onLens={none} sight={null} taught={[]} onTaught={none} />);
    expect(tab(false)).toContain(">Sit down<");
    expect(tab(true)).toContain(">Stand up<");
    expect(tab(true)).not.toContain(">Sit down<");
  });
});
