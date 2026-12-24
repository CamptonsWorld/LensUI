// Lens Buddy copies the person, and learns a move from them (docs/plans/buddy-copies-you.md): the numbers
// of a face to a pose, the camera from the press to the last frame, a taught move from the lesson to the
// note, and the words for all of it. What the page may do with a frame is held in buddyStudio.test.ts.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { Mirror, faceOf, mirrorDelta, type FaceSeen } from "../buddy/mirror";
import { BUILDS, HOP_HIGH, REST_ARM, REST_FORE, bodyRig } from "../buddy/render/body";
import { NO_SIGHT, SightError, WHY_OFF } from "../buddy/sense";
import { openSight, type Look } from "../buddy/sight";
import { defaultSettings, readSettings, writeSettings } from "../buddy/store";
import { CopyMe } from "../buddy/studio/CopyMe";
import { KeyPad } from "../buddy/studio/KeyPad";
import { LessonCard } from "../buddy/studio/LessonCard";
import { SIGHT_COPY, freeMoveName, moveNameTaken, sightLine, sightNews, statusOf } from "../buddy/studio/model";
import type { Sight } from "../buddy/studio/useSight";
import { COPY_SAYS, copyingAsked, movesAsked, taughtAsked, untaughtAsked, type CopyPort } from "../buddy/talk/copying";
import type { TalkPorts } from "../buddy/talk/ports";
import { TalkRunner } from "../buddy/talk/runner";
import { Lesson, TAUGHT_MAX, TAUGHT_NAME_MAX, TAUGHT_PARTS, TAUGHT_RATE, TAUGHT_SECONDS, readTaught, sampleTaught, withTaught, type TaughtMove } from "../buddy/taught";
import { GAZE_TURN, noDelta, type PoseDelta } from "../buddy/types";

const DT = 1 / 30;
const DEG = Math.PI / 180;
/** A face that does nothing: looking straight in, eyes open. */
const face = (over: Partial<FaceSeen> = {}, shapes: Record<string, number> = {}): FaceSeen => ({
  yaw: 0, pitch: 0, roll: 0, x: 0.5, y: 0.45, far: 50, ...over,
  shapes: { eyeBlinkLeft: 0.12, eyeBlinkRight: 0.12, ...shapes },
});
/** The Mirror after watching a face at rest for a while, and then this one for half a second. */
function copied(then: FaceSeen, before: FaceSeen = face(), seconds = 2): PoseDelta {
  const m = new Mirror();
  for (let t = 0; t < seconds; t += DT) m.see(DT, { face: before });
  let d = noDelta();
  for (let t = 0; t < 0.5; t += DT) d = m.see(DT, { face: then })!.delta;
  return d;
}

describe("a face, mirrored", () => {
  test("turning towards the right of the picture turns the Buddy to the left of the screen, and up is up", () => {
    expect(copied(face({ yaw: 20 * DEG })).yaw).toBeLessThan(-15 * DEG);
    expect(copied(face({ yaw: -20 * DEG })).yaw).toBeGreaterThan(15 * DEG);
    expect(copied(face({ pitch: 12 * DEG })).pitch).toBeGreaterThan(9 * DEG);
    expect(copied(face({ roll: 15 * DEG })).roll).toBeLessThan(-12 * DEG);
  });

  test("a wink stays on the person's own side, and both eyes shut are both shut", () => {
    const left = copied(face({}, { eyeBlinkLeft: 0.6, eyeBlinkRight: 0.22 }));
    expect(left.blinkL).toBeGreaterThan(0.8);
    expect(left.blinkR).toBeLessThan(0.15);
    const right = copied(face({}, { eyeBlinkLeft: 0.22, eyeBlinkRight: 0.6 }));
    expect([right.blinkL < 0.15, right.blinkR > 0.8]).toEqual([true, true]);
    const both = copied(face({}, { eyeBlinkLeft: 0.7, eyeBlinkRight: 0.7 }));
    expect(Math.min(both.blinkL, both.blinkR)).toBeGreaterThan(0.95);
  });

  test("it learns a face that is narrow-eyed or half smiling by nature, with nobody asked to hold still", () => {
    const narrow = face({}, { eyeBlinkLeft: 0.4, eyeBlinkRight: 0.4, mouthSmileLeft: 0.3, mouthSmileRight: 0.3 });
    const rest = copied(narrow, narrow, 40);
    expect([rest.blinkL, rest.blinkR, rest.smile]).toEqual([0, 0, 0]);
    // From the first moment on it doesn't take narrow eyes for shut ones.
    expect(copied(narrow, narrow).blinkL).toBeLessThan(0.15);
    const shut = copied(face({}, { eyeBlinkLeft: 0.85, eyeBlinkRight: 0.85 }), narrow, 40);
    expect(Math.min(shut.blinkL, shut.blinkR)).toBeGreaterThan(0.85);
  });

  test("a smile, an open mouth, raised brows and eyes to the side come over", () => {
    expect(copied(face({}, { mouthSmileLeft: 0.8, mouthSmileRight: 0.8 })).smile).toBeGreaterThan(0.9);
    expect(copied(face({}, { jawOpen: 0.5 })).mouth).toBeGreaterThan(0.9);
    expect(copied(face({}, { browOuterUpLeft: 0.8, browOuterUpRight: 0.8 })).wide).toBeGreaterThan(0.15);
    // Their eyes go towards their own left, which is the left of a mirror.
    const aside = copied(face({}, { eyeLookOutLeft: 0.9, eyeLookInRight: 0.9 }));
    expect(aside.look!.x).toBeLessThan(-0.8);
    // The head goes along with where it looks by itself, so that is taken off what it copies.
    expect(aside.yaw).toBeCloseTo(-GAZE_TURN.yaw * aside.look!.x, 5);
  });

  test("a camera above or beside the screen doesn't leave the Buddy looking away", () => {
    const off = face({ yaw: 18 * DEG, pitch: -14 * DEG, x: 0.7 });
    const d = copied(off, off);
    expect(Math.abs(d.yaw) + Math.abs(d.pitch) + Math.abs(d.sway)).toBeLessThan(0.02);
  });

  test("coming closer leans in, ducking crouches, and a quick rise is a jump that sitting up straight is not", () => {
    expect(copied(face({ far: 38 })).lean).toBeGreaterThan(0.05);
    expect(copied(face({ y: 0.85 })).crouch).toBeGreaterThan(0.5);
    const m = new Mirror();
    const run = (y: (t: number) => number, seconds: number): number => {
      let most = 0;
      for (let t = 0; t < seconds; t += DT) most = Math.max(most, m.see(DT, { face: face({ y: y(t) }) })!.delta.hop);
      return most;
    };
    run(() => 0.5, 2);
    expect(run((t) => 0.5 - 0.24 * Math.sin(Math.min(1, t / 0.5) * Math.PI), 0.6)).toBeGreaterThan(0.25 * HOP_HIGH);
    run(() => 0.5, 2);
    expect(run((t) => 0.5 - 0.12 * Math.min(1, t / 1.5), 3)).toBeLessThan(0.15 * HOP_HIGH);
    // However high, its feet come back to the floor.
    expect(run(() => 0.2, 4) >= 0 && m.see(DT, { face: face({ y: 0.2 }) })!.delta.hop).toBeLessThan(0.02 * HOP_HIGH);
  });

  test("what was lost for a moment is held, and after that it is nobody", () => {
    const m = new Mirror();
    for (let t = 0; t < 1; t += DT) m.see(DT, { face: face({ yaw: 0.3 }) });
    expect(m.see(0.2, { face: null })).toMatchObject({ face: true });
    expect(m.see(0.2, { face: null })).not.toBeNull();
    expect([m.see(0.25, { face: null }), m.see(DT, { body: null })]).toEqual([null, null]);
  });

  test("the numbers are read out of the model's answer, and half an answer is none", () => {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    points[234] = { x: 0.4, y: 0.5 };
    points[454] = { x: 0.62, y: 0.5 };
    points[10] = { x: 0.5, y: 0.3 };
    points[152] = { x: 0.5, y: 0.7 };
    const [c, s] = [Math.cos(0.5), Math.sin(0.5)];
    // Turned about the upright: column by column.
    const data = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, -44, 1];
    const got = faceOf({ faceLandmarks: [points], faceBlendshapes: [{ categories: [{ categoryName: "jawOpen", score: 0.4 }] }], facialTransformationMatrixes: [{ data }] })!;
    expect([got.yaw, got.pitch, got.roll, got.x, got.y, got.far].map((v) => Number(v.toFixed(3)))).toEqual([0.5, 0, 0, 0.51, 0.5, 44]);
    expect(got.shapes.jawOpen).toBe(0.4);
    expect(faceOf({ faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] })).toBeNull();
    expect(faceOf({ faceLandmarks: [points], faceBlendshapes: [], facialTransformationMatrixes: [{ data }] })).toBeNull();
  });
});

describe("the arms, at a desk", () => {
  /** A person from the chest up, mirrored. Elbows are out of the picture unless they are put in it. */
  const body = (put: Record<number, [number, number]>): number[][] => {
    const b = Array.from({ length: 33 }, () => [0.5, 0.5, 0]);
    for (const [i, [x, y]] of Object.entries({ 11: [0.36, 0.72], 12: [0.64, 0.72], ...put })) b[Number(i)] = [x, y, 0.99];
    return b;
  };

  test("a hand held up with its elbow out of the picture lifts the arm on that side", () => {
    const d = mirrorDelta(body({ 15: [0.2, 0.35] }), null, 4 / 3)!;
    expect(d.armL).toBeGreaterThan(0.8);
    expect(d.armR).toBe(0);
  });

  test("a wider picture doesn't bend an arm that is straight out to the side", () => {
    const d = mirrorDelta(body({ 14: [0.8, 0.72], 16: [0.95, 0.72] }), null, 16 / 9)!;
    expect(Math.abs(d.foreR + 0)).toBeLessThan(0.35);
    expect(d.armR).toBeGreaterThan(1);
  });

  test("a hand in front of the body comes in front of the Buddy's", () => {
    /** How far in front of its body the Buddy's hand on the left of the screen is, 0…1. */
    const ahead = (put: Record<number, [number, number]>): number => {
      const e = new BuddyEngine({ seed: 1 });
      e.settle();
      for (let i = 0; i < 90; i++) {
        e.mirror(mirrorDelta(body(put), null, 4 / 3), true);
        e.step(1 / 60);
      }
      return bodyRig(e.pose, BUILDS.ray).front[0];
    };
    expect(ahead({ 13: [0.33, 0.95], 15: [0.55, 0.8] })).toBeGreaterThan(0.8);
    expect(ahead({ 13: [0.3, 0.95], 15: [0.25, 0.7] })).toBeLessThan(0.1);
  });
});

/** A move of someone nodding their head sideways with an arm up. */
const nodding = (t: number): PoseDelta => ({ ...noDelta(), yaw: 0.5 * Math.sin(t * 4), armR: 2, foreR: 0.6, smile: 0.8, hop: t > 2 && t < 2.3 ? 0.1 : 0, look: { x: 0.6, y: -0.4 }, lookWeight: 1 });
function lesson(of: (t: number) => PoseDelta | null, dt = DT): Lesson {
  const l = new Lesson();
  for (let t = 0; !l.add(of(t), dt); t += dt) if (t > 9) throw new Error("the lesson never ends");
  return l;
}
const move = (name: string, id = name.toLowerCase().replace(/[^a-z0-9]/g, "")): TaughtMove => ({ id, name, frames: lesson(nodding).frames() });

describe("a move it was taught", () => {
  test("plays back what it saw, eased in and out, and is nothing before and after", () => {
    const m = move("The floss");
    for (const t of [1, 1.63, 2.15, 3]) {
      const d = sampleTaught(m, t), was = nodding(t);
      for (const part of ["yaw", "armR", "foreR", "smile", "hop"] as const) expect(Math.abs(d[part] - was[part])).toBeLessThan(0.09);
      expect([Math.abs(d.look!.x - 0.6) < 0.01, Math.abs(d.look!.y + 0.4) < 0.01, d.lookWeight]).toEqual([true, true, 1]);
    }
    expect(sampleTaught(m, 0.05).armR).toBeLessThan(0.3);
    expect(sampleTaught(m, TAUGHT_SECONDS - 0.05).armR).toBeLessThan(0.3);
    for (const t of [-1, 0, TAUGHT_SECONDS, 9]) expect(sampleTaught(m, t)).toEqual(noDelta());
  });

  test("a slow PC learns the same move, and someone who steps out for a moment holds still in it", () => {
    const slow: TaughtMove = { id: "s", name: "Slow", frames: lesson(nodding, 0.2).frames() };
    expect(Math.abs(sampleTaught(slow, 2).armR - 2)).toBeLessThan(0.05);
    const gap: TaughtMove = { id: "g", name: "Gap", frames: lesson((t) => (t > 1 && t < 2 ? null : { ...noDelta(), armL: 1.5 })).frames() };
    expect(sampleTaught(gap, 1.6).armL).toBeCloseTo(1.5, 1);
  });

  test("it is joints and nothing else: 23 bytes, fifteen times a second", () => {
    const { frames } = move("x");
    expect(atob(frames).length).toBe((TAUGHT_PARTS.length + 2) * TAUGHT_RATE * TAUGHT_SECONDS);
    expect(TAUGHT_PARTS.length + 2).toBe(23);
    // Eight of them are a small part of the 64 KB the note may be.
    expect(JSON.stringify(Array.from({ length: TAUGHT_MAX }, (_, i) => move(`Move ${i}`))).length).toBeLessThan(16_000);
  });

  test("one kept when its arms were flat still plays, with the same arms and with elbows that bend", () => {
    // 21 bytes a frame: the same first parts, both bones of each arm as they looked from the front, how far
    // in front each hand was, and where it looked.
    const arms = TAUGHT_PARTS.findIndex(([part]) => part === "armL"), wide = arms + 8, count = TAUGHT_RATE * TAUGHT_SECONDS;
    const byte = (v: number, most = 1) => 128 + Math.round((v / most) * 127);
    const old = new Uint8Array(count * wide).fill(128);
    for (let i = 0; i < count; i++) {
      const at = i * wide;
      old[at] = byte(0.5, 1.4); // yaw
      old.set([byte(1.2, 3.6), byte(0.4, 3.6), byte(0.5, 3.6), byte(-1.9, 3.6), byte(0), byte(1), byte(0.6), byte(-0.4)], at + arms);
    }
    const kept: TaughtMove = { id: "old", name: "An old one", frames: btoa(String.fromCharCode(...old)) };
    expect(readTaught([kept])).toEqual([kept]);
    const d = sampleTaught(kept, 2), rig = bodyRig({ ...new BuddyEngine({ seed: 1 }).pose, armL: REST_ARM + d.armL, armOnL: d.armOnL, foreL: REST_FORE + d.foreL, foreOnL: d.foreOnL, armR: REST_ARM + d.armR, armOnR: d.armOnR, foreR: REST_FORE + d.foreR, foreOnR: d.foreOnR }, BUILDS.ray);
    expect(d.yaw).toBeCloseTo(0.5, 1);
    expect([d.look!.x, d.look!.y].map((v) => Number(v.toFixed(1)))).toEqual([0.6, -0.4]);
    // The left arm is out to the side as it was, and the right hand is in front of the chest.
    expect(rig.raised[0]).toBeGreaterThan(rig.raised[1]);
    expect(rig.front[0]).toBeLessThan(0.1);
    expect(rig.front[1]).toBeGreaterThan(0.8);
  });

  test("kept in the note, read back, and a damaged one is left out", () => {
    const kept = [move("The floss"), move("Silly wave")];
    expect(readSettings(writeSettings({ ...defaultSettings(), taught: kept })).taught).toEqual(kept);
    expect(defaultSettings().taught).toEqual([]);
    const bad: unknown[] = [null, 3, { ...kept[0], frames: "x" }, { ...kept[0], frames: kept[0].frames.slice(4) }, { ...kept[0], id: "../up" }, { ...kept[0], name: "  " }, { id: "a", name: "A" }];
    expect(readTaught([...bad, kept[1]].slice(0, 8))).toEqual([kept[1]]);
    expect(readTaught([kept[0], { ...kept[1], name: "the FLOSS" }, { ...kept[1], id: kept[0].id }])).toEqual([kept[0]]);
    expect(readTaught("no")).toEqual([]);
    expect(readTaught([{ ...kept[0], name: `  a  ${"very ".repeat(9)}long name` }])[0].name.length).toBeLessThanOrEqual(TAUGHT_NAME_MAX);
  });

  test("a new one by an old name takes its place, and no more than eight are kept", () => {
    const a = move("The floss", "a"), b = move("the Floss", "b");
    expect(withTaught([a], b)).toEqual([b]);
    const many = Array.from({ length: TAUGHT_MAX }, (_, i) => move(`Move ${i}`, `m${i}`));
    expect(withTaught(many, a).map((m) => m.id)).toEqual(["a", ...many.slice(0, -1).map((m) => m.id)]);
  });

  test("the Buddy does it like any other move, at the pace it was shown at, and in place of copying", () => {
    const e = new BuddyEngine({ seed: 3 });
    e.settle();
    e.temper = "sleepy";
    const m = move("The floss");
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 60) {
        e.mirror({ ...noDelta(), armL: 2 }, true);
        e.step(1 / 60);
      }
    };
    run(1);
    expect(e.pose.armL).toBeGreaterThan(1.5);
    e.perform(m, "nod");
    run(2);
    expect(e.isPlaying(m)).toBe(true);
    expect([e.pose.armL < 0.6, e.pose.armR > 1.5]).toEqual([true, true]);
    run(2.1);
    expect([e.isPlaying(m), e.isPlaying("nod")]).toEqual([false, true]);
    run(2);
    expect(e.pose.armL).toBeGreaterThan(1.5);
  });
});

describe("copying, in the engine", () => {
  test("it blinks when the person does and not by itself, starts nothing of its own, and its lids lift", () => {
    const e = new BuddyEngine({ seed: 5 });
    e.settle();
    e.level = "showtime";
    e.temper = "sleepy";
    let shut = 0, busy = 0;
    for (let t = 0; t < 30; t += 1 / 60) {
      e.mirror(noDelta(), true);
      e.step(1 / 60);
      if (t > 1 && e.pose.blinkL > 0.5) shut++;
      if (["hello", "dance", "stretch", "yawn", "lookAround", "doze"].some((id) => e.isPlaying(id as "hello"))) busy++;
    }
    expect([shut, busy]).toEqual([0, 0]);
    e.mirror({ ...noDelta(), blinkL: 1 }, true);
    e.step(1 / 60);
    expect([e.pose.blinkL, e.pose.blinkR < 0.5]).toEqual([1, true]);
    // Let go of, it is itself again.
    e.mirror(null);
    let own = 0;
    for (let t = 0; t < 12; t += 1 / 60) if (e.step(1 / 60).blinkL > 0.9) own++;
    expect(own).toBeGreaterThan(0);
  });
});

// ── The camera, with none here: made-up devices, models and frames ──────────────────────────────

interface Track {
  readyState: "live" | "ended";
  stop: () => void;
  getSettings: () => { deviceId: string };
}
const real: { navigator?: unknown; window?: unknown } = {};
let cameras: { kind: string; deviceId: string; label: string }[] = [];
let refuses: Record<string, string> = {};
let asked: string[] = [];
let tracks: Track[] = [];
let push: ((frame: { displayWidth: number; displayHeight: number; close: () => void } | null) => void) | null = null;

const named = (name: string): Error => Object.assign(new Error(name), { name });
beforeAll(() => {
  real.navigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  real.window = Object.getOwnPropertyDescriptor(globalThis, "window");
  const mediaDevices = {
    enumerateDevices: async () => cameras,
    getUserMedia: async ({ video }: { video: { deviceId?: { exact: string } } }) => {
      const id = video.deviceId?.exact ?? cameras.find((c) => c.kind === "videoinput")?.deviceId ?? "";
      asked.push(video.deviceId?.exact ?? "any");
      if (refuses[id]) throw named(refuses[id]);
      const track: Track = { readyState: "live", stop: () => void (track.readyState = "ended"), getSettings: () => ({ deviceId: id }) };
      tracks.push(track);
      return { getTracks: () => [track], getVideoTracks: () => [track] };
    },
  };
  class Processor {
    readable: { getReader: () => unknown };
    constructor() {
      const waiting: ((r: { value?: unknown; done: boolean }) => void)[] = [], ready: { value?: unknown; done: boolean }[] = [];
      push = (frame) => {
        const r = frame ? { value: frame, done: false } : { done: true };
        const next = waiting.shift();
        if (next) next(r);
        else ready.push(r);
      };
      this.readable = {
        getReader: () => ({
          read: () => new Promise((go) => (ready.length ? go(ready.shift()!) : waiting.push(go))),
          cancel: async () => push?.(null),
        }),
      };
    }
  }
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { setTimeout, clearTimeout, MediaStreamTrackProcessor: Processor } });
});
afterAll(() => {
  for (const key of ["navigator", "window"] as const) {
    if (real[key]) Object.defineProperty(globalThis, key, real[key] as PropertyDescriptor);
    else delete (globalThis as Record<string, unknown>)[key];
  }
});

const settle = () => new Promise((r) => setTimeout(r, 5));
function opened({ fail = false, camera = "", broken = false } = {}) {
  asked = [];
  tracks = [];
  const looks: Look[] = [], lost: string[] = [], closed: string[] = [], order: string[] = [];
  const stop = new AbortController();
  const model = (name: string, answer: unknown) => ({
    detectForVideo: () => {
      if (broken) throw new Error("no");
      return answer;
    },
    close: () => void closed.push(name),
  });
  const load = async () => {
    order.push(`models before ${asked.length} cameras`);
    if (fail) throw new Error("missing");
    return {
      face: model("face", { faceLandmarks: [], faceBlendshapes: [], facialTransformationMatrixes: [] }),
      body: model("body", { landmarks: [[{ x: 0.2, y: 0.4, visibility: 0.9 }]] }),
      card: false,
    } as never;
  };
  const ready = openSight({ see: (l) => looks.push(l), lost: (why) => lost.push(why), signal: stop.signal, camera }, load);
  return { ready, looks, lost, closed, order, stop };
}
const frame = () => {
  const f = { displayWidth: 640, displayHeight: 480, closed: false, close: () => void (f.closed = true) };
  return f;
};
const why = (p: Promise<unknown>): Promise<string> => p.then(() => "opened", (e) => (e instanceof SightError ? e.why : `not told why: ${e}`));

describe("the camera", () => {
  const usb = { kind: "videoinput", deviceId: "usb", label: "Logitech USB camera" };

  test("the models come first, so its light goes on when there is something to look with", async () => {
    cameras = [usb];
    refuses = {};
    const s = opened();
    await s.ready;
    expect([s.order, asked]).toEqual([["models before 0 cameras"], ["any"]]);
    s.stop.abort();
  });

  test("every frame is closed, two in three look for the face and one for the body, mirrored", async () => {
    cameras = [usb];
    const s = opened();
    await s.ready;
    const frames = [];
    for (let i = 0; i < 6; i++) {
      const f = frame();
      frames.push(f);
      push!(f);
      await settle();
    }
    expect(frames.every((f) => f.closed)).toBe(true);
    expect(s.looks.map((l) => ("body" in l ? "body" : "face"))).toEqual(["face", "face", "body", "face", "face", "body"]);
    expect(s.looks[2].body).toEqual([[0.8, 0.4, 0.9]]);
    expect(s.looks[0]).toMatchObject({ face: null, wide: 640 / 480 });
    expect(Object.keys(s.looks[0]).sort()).toEqual(["dt", "face", "wide"]);
    s.stop.abort();
    await settle();
    expect([tracks.map((t) => t.readyState), s.closed.sort(), s.lost]).toEqual([["ended"], ["body", "face"], []]);
  });

  test("called off while it was still opening, it is closed again", async () => {
    cameras = [usb];
    const s = opened();
    s.stop.abort();
    await s.ready;
    await settle();
    expect([asked, s.closed.sort(), s.looks]).toEqual([[], ["body", "face"], []]);
  });

  test("it says why there is no picture, and lets go of the models", async () => {
    cameras = [{ ...usb, kind: "audioinput" }];
    expect(await why(opened().ready)).toBe("none");
    cameras = [usb];
    expect(await why(opened({ fail: true }).ready)).toBe("model");
    expect(asked).toEqual([]);
    for (const [name, want] of [["NotAllowedError", "blocked"], ["NotReadableError", "taken"], ["NotFoundError", "none"], ["AbortError", "taken"]] as const) {
      refuses = { usb: name };
      const s = opened();
      expect([name, await why(s.ready), s.closed.length]).toEqual([name, want, 2]);
    }
    refuses = {};
  });

  test("unplugged, or models that can't look here, it is lost with a reason", async () => {
    cameras = [usb];
    const s = opened();
    await s.ready;
    push!(null);
    await settle();
    expect([s.lost, tracks[0].readyState]).toEqual([["gone"], "ended"]);
    const b = opened({ broken: true });
    await b.ready;
    for (let i = 0; i < 46; i++) push!(frame());
    await settle();
    // Its picture has ended, and a camera that has ended gives no more frames.
    push!(null);
    await settle();
    expect([b.lost, b.looks.length, tracks[0].readyState]).toEqual([["blind"], 0, "ended"]);
  });

  test("the camera picked for gestures is the one, else a real one over one a program makes up", async () => {
    cameras = [{ kind: "videoinput", deviceId: "obs", label: "OBS Virtual Camera" }, usb];
    const picked = opened({ camera: "obs" });
    await picked.ready;
    expect(asked).toEqual(["obs"]);
    picked.stop.abort();
    const left = opened();
    await left.ready;
    expect(asked).toEqual(["any", "usb"]);
    expect(tracks.map((t) => t.readyState)).toEqual(["ended", "live"]);
    left.stop.abort();
    // The one that was picked is unplugged today.
    refuses = { gone: "OverconstrainedError" };
    const away = opened({ camera: "gone" });
    await away.ready;
    expect(asked).toEqual(["gone", "any", "usb"]);
    away.stop.abort();
    refuses = {};
  });
});

// ── What it says and shows ─────────────────────────────────────────────────────────────────────

const sight = (over: Partial<Sight> = {}): Sight => ({ phase: "off", why: "", lesson: null, copy: () => undefined, teach: () => undefined, over: () => undefined, ...over });

describe("the studio's words about it", () => {
  test("one line while it is on, nothing while it is off, and the card has the word in a lesson", () => {
    expect(sightLine(sight())).toBe("");
    expect(sightLine(sight({ phase: "starting" }))).toBe(SIGHT_COPY.starting);
    expect(sightLine(sight({ phase: "looking" }))).toBe(SIGHT_COPY.looking);
    expect(sightLine(sight({ phase: "looking", lesson: { at: "wait", name: "" } }))).toBe(SIGHT_COPY.waits);
    expect(sightLine(sight({ phase: "copying" }))).toBe(SIGHT_COPY.copying);
    for (const at of ["count", "show"] as const) expect(sightLine(sight({ phase: "copying", lesson: { at, name: "", left: 2 } }))).toBe("");
  });

  test("a screen reader hears each thing once, and no countdown", () => {
    const count = [3, 2, 1].map((left) => sightNews(sight({ phase: "copying", lesson: { at: "count", name: "", left } })));
    expect(new Set(count)).toEqual(new Set(["Get ready."]));
    expect(sightNews(sight({ phase: "copying", lesson: { at: "show", name: "", left: 4 } }))).toBe("Show it now. You have 4 seconds.");
    expect(sightNews(sight({ why: NO_SIGHT.none }))).toBe(NO_SIGHT.none);
    expect(statusOf({ asleep: false, magic: "idle", attention: "pointer", level: "passive", reel: false, talk: "idle", copying: true })).toBe("Copying you");
  });

  test("the words are Lens's: whole sentences, no hurrahs, none of the words Lens doesn't use", () => {
    const said = (v: unknown): string[] => (typeof v === "string" ? [v] : typeof v === "function" ? [(v as (n: unknown) => string)(v === COPY_SAYS.list ? ["The floss"] : "The floss")] : []);
    const lines = [NO_SIGHT, WHY_OFF, SIGHT_COPY, COPY_SAYS].flatMap((o) => Object.values(o).flatMap(said));
    expect(lines.length).toBeGreaterThan(40);
    for (const l of lines) {
      expect(l).not.toMatch(/!|\u2014|\b(please|simply|just|oops|seamless|companion|assistant|helper|powerful|magical|smart)\b/i);
      expect([l, l.length <= 150, /^[A-Z]/.test(l)]).toEqual([l, true, true]);
    }
  });

  test("a move gets a name of its own when it is given none, and may have one of the Buddy's", () => {
    expect(freeMoveName([])).toBe("My move");
    expect(freeMoveName([move("my move"), move("My move 2")])).toBe("My move 3");
    for (const its of ["Dance", "wave", "Take a bow", "Cheer", "jump"]) expect([its, moveNameTaken(its, [])]).toEqual([its, false]);
    expect(moveNameTaken("The floss", [])).toBe(false);
    expect(moveNameTaken("the floss", [move("The floss")])).toBe(true);
  });
});

/** Words as they stand in the page's HTML. */
const inHtml = (words: string): string => words.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

describe("the person's corner of the Moves panel", () => {
  const html = (props: Partial<Parameters<typeof CopyMe>[0]>): string => renderToStaticMarkup(createElement(CopyMe, { sight: sight(), taught: [], onTaught: () => undefined, onMove: () => undefined, ...props }));

  test("two keys, what happens to the picture, and the moves", () => {
    const at = html({ taught: [move("The floss")] });
    expect(at).toContain('aria-pressed="false"');
    expect(at).toContain(inHtml(SIGHT_COPY.line));
    expect(at).toContain("The floss");
    expect(html({ sight: sight({ phase: "copying" }) })).toContain('aria-pressed="true"');
    expect(html({ sight: sight({ why: NO_SIGHT.blocked }) })).toContain(inHtml(NO_SIGHT.blocked));
  });

  test("where there is no camera to be had, there is no key for one, and with no moves either, nothing", () => {
    expect(html({ sight: null })).toBe("");
    const at = html({ sight: null, taught: [move("The floss")] });
    expect([at.includes("The floss"), at.includes(SIGHT_COPY.copy), at.includes(inHtml(SIGHT_COPY.line))]).toEqual([true, false, false]);
  });

  test("with eight kept it says that no more fit, and the key for another is off", () => {
    const at = html({ taught: Array.from({ length: TAUGHT_MAX }, (_, i) => move(`Move ${i}`)) });
    expect(at).toContain(inHtml(SIGHT_COPY.full));
    expect(at).toMatch(/id="bst-teach"[^>]*disabled=""/);
  });

  test("a pad of keys is one stop for the Tab key, and its keys say which one does the same", () => {
    const pad = (keys: Parameters<typeof KeyPad>[0]["keys"]): string => renderToStaticMarkup(createElement(KeyPad, { keys, labelledBy: "x" }));
    const at = pad(["a", "b", "c"].map((id) => ({ id, label: id, shortcut: id.toUpperCase(), onPress: () => undefined })));
    expect(at.match(/tabindex="0"/g)!.length).toBe(1);
    expect(at.match(/tabindex="-1"/g)!.length).toBe(2);
    expect(at).toContain('role="toolbar" aria-labelledby="x"');
    expect(at).toContain('aria-keyshortcuts="B"');
    expect(at).not.toContain("aria-pressed");
  });

  test("the bar over the stage empties in the time a move takes", () => {
    const css = readFileSync("src/buddy/studio/studio.css", "utf8");
    expect(css).toMatch(new RegExp(`\\.bst-lesson\\.is-show i[^{]*\\{[^}]*animation: [\\w-]+ ${TAUGHT_SECONDS}s linear`));
  });

  test("the lesson counts, shows how long is left and asks for a name; its news is there before the words", () => {
    const card = (s: Sight): string => renderToStaticMarkup(createElement(LessonCard, { sight: s, taught: [move("The floss")], onPlay: () => undefined, onKeep: () => undefined, onLeave: () => undefined }));
    expect(card(sight())).toBe('<p class="lens-sr-only" role="status"></p>');
    expect(card(sight({ phase: "copying", lesson: { at: "count", name: "", left: 2 } }))).toContain("<b>2</b>");
    expect(card(sight({ phase: "copying", lesson: { at: "show", name: "", left: 4 } }))).toContain(inHtml(SIGHT_COPY.show));
    const name = card(sight({ phase: "copying", lesson: { at: "name", name: "The floss", move: move("The floss", "n") } }));
    for (const words of [SIGHT_COPY.name, SIGHT_COPY.keep, SIGHT_COPY.again, SIGHT_COPY.replaces]) expect(name).toContain(inHtml(words));
    // One of its own by that name stays: said by name, the person's is the one it does.
    for (const its of ["Dance", "The robot"]) {
      const at = card(sight({ phase: "copying", lesson: { at: "name", name: its, move: move(its, "n") } }));
      expect(at).toContain(inHtml(SIGHT_COPY.ours));
      expect(at).not.toContain("disabled");
    }
    expect(card(sight({ phase: "copying", lesson: { at: "name", name: "Zigzag", move: move("Zigzag", "n") } }))).not.toContain(inHtml(SIGHT_COPY.ours));
  });
});

describe("what is said to it", () => {
  test("only a sentence that can mean nothing else opens the camera", () => {
    for (const s of ["copy me", "Copy me.", "mirror me", "can you copy me", "do what I do", "do as I do", "copy my moves", "start copying me", "be my mirror", "look at me", "turn your camera on"])
      expect([s, copyingAsked(s, false)]).toEqual([s, { ask: "copy" }]);
    for (const s of ["copy this", "copy that", "copy me the file", "copy my document", "look at this", "watch the video", "mirror my screen", "do it", "look at my screen", "turn on the camera"])
      expect([s, copyingAsked(s, false)]).toEqual([s, null]);
  });

  test("stopping it, and \"the camera\" is its own while that is on", () => {
    for (const s of ["stop copying me", "stop mirroring me", "don't copy me", "stop watching me", "turn off your camera"]) expect([s, copyingAsked(s, false)]).toEqual([s, { ask: "stop" }]);
    expect(copyingAsked("turn off the camera", false)).toBeNull();
    expect(copyingAsked("turn off the camera", true)).toEqual({ ask: "stop" });
  });

  test("whether it can see them is answered, and never opens the camera", async () => {
    for (const s of ["can you see me?", "Do you see me", "are you watching me?", "is your camera on?", "is the camera off"]) expect([s, copyingAsked(s, false)]).toEqual([s, { ask: "sees" }]);
    const { port, did } = camera();
    const t = talk({ copying: port });
    expect(await t.say("can you see me?")).toBe(COPY_SAYS.blind);
    port.on = true;
    expect(await t.say("can you see me?")).toBe(COPY_SAYS.looks);
    port.sees = true;
    expect(await t.say("can you see me?")).toBe(COPY_SAYS.sees);
    expect(await talk({ copying: "studio" }).say("are you watching me?")).toBe(COPY_SAYS.elsewhere);
    expect(did).toEqual([]);
  });

  test("a lesson, with a name where one was said, and asked back where it could be something else", () => {
    const sure = (name: string) => ({ ask: "teach" as const, name, sure: true });
    for (const [s, want] of [
      ["let me teach you a move", sure("")], ["I'll teach you a new dance", sure("")], ["let me teach you a move called the floss", sure("The floss")], ["I want to show you my silly wave", sure("")],
      ["learn a new move", sure("")], ["learn my dance called \"zap\"", sure("Zap")], ["copy this move", sure("")],
      ["watch this", { ask: "teach", name: "", sure: false }], ["let me teach you the floss", { ask: "teach", name: "The floss", sure: false }], ["let me teach you how to do the robot", { ask: "teach", name: "The robot", sure: false }],
    ] as const) expect([s, copyingAsked(s, false)]).toEqual([s, want]);
    for (const s of ["teach me voice control", "let me teach you something about cats", "let me teach you about cats", "let me show you what I mean", "let me show you my screen", "learn Spanish", "I'll teach them a dance"])
      expect([s, copyingAsked(s, false)]).toEqual([s, null]);
  });

  test("a move of theirs by its name, and out of its head", () => {
    const moves = [move("The floss"), move("Silly wave"), move("My best robot dance")];
    for (const [s, name] of [["do the floss", "The floss"], ["floss", "The floss"], ["The floss!", "The floss"], ["show me your silly wave", "Silly wave"], ["do the floss dance", "The floss"], ["let's do the best robot dance", "My best robot dance"]])
      expect([s, taughtAsked(s, moves)?.name]).toEqual([s, name]);
    for (const s of ["do the dishes", "what is the floss", "wave", "do it"]) expect([s, taughtAsked(s, moves)]).toEqual([s, null]);
    expect(untaughtAsked("forget the floss", moves)?.name).toBe("The floss");
    expect(untaughtAsked("forget that", moves)).toBeNull();
    expect(untaughtAsked("forget that I like the floss", moves)).toBeNull();
    expect([movesAsked("what moves do you know"), movesAsked("which moves did I teach you"), movesAsked("what do you know")]).toEqual([true, true, false]);
  });

  const ports = { brains: ["lens"], ask: async () => "", listen: null, speak: null, voices: [] } as unknown as TalkPorts;
  function talk(options: { copying?: CopyPort; taught?: TaughtMove[] } = {}) {
    const did: string[] = [];
    let kept: readonly TaughtMove[] = options.taught ?? [];
    const body = { setTalk: () => undefined, word: () => undefined, perform: (m: string | TaughtMove) => void did.push(typeof m === "string" ? m : m.name) };
    const runner = new TalkRunner(body, ports, { name: "Pip", brain: "lens", speak: false, voice: "", copying: options.copying, taught: { get now() { return kept; }, change: (to) => void (kept = to) } });
    const say = async (text: string) => {
      runner.send(text);
      await settle();
      return runner.now().reply;
    };
    return { runner, say, did, moves: () => kept.map((m) => m.name) };
  }
  const camera = () => {
    const did: string[] = [];
    const port = { on: false, sees: false, copy: (on: boolean) => (did.push(`copy ${on}`), (port.on = on), undefined), teach: (name: string) => void did.push(`teach ${name}`) };
    return { port, did };
  };

  test("in the studio it copies, stops on \"stop\" alone, and says so when it does already", async () => {
    const { port, did } = camera();
    const t = talk({ copying: port });
    expect(await t.say("copy me")).toBe(COPY_SAYS.copy);
    expect(await t.say("copy me")).toBe(COPY_SAYS.already);
    expect(await t.say("stop")).toBe(COPY_SAYS.stop);
    expect(did).toEqual(["copy true", "copy false"]);
    expect(await t.say("stop copying me")).toBe(COPY_SAYS.off);
  });

  test("a lesson: a sure one starts, an unsure one is offered on a key, and a full head says what to do", async () => {
    const { port, did } = camera();
    const t = talk({ copying: port });
    expect(await t.say("let me teach you a move called zap")).toBe(COPY_SAYS.teach);
    expect(did).toEqual(["teach Zap"]);
    expect(await t.say("let me teach you the floss")).toBe(COPY_SAYS.maybe);
    expect(did.length).toBe(1);
    expect(t.runner.now().offer?.label).toBe("Show it");
    expect(await t.say("yes")).toBe(COPY_SAYS.teach);
    expect(did[1]).toBe("teach The floss");
    const full = talk({ copying: port, taught: Array.from({ length: TAUGHT_MAX }, (_, i) => move(`Move ${i}`)) });
    expect(await full.say("let me teach you a move")).toContain('"forget move 7"');
    expect(did.length).toBe(2);
  });

  test("on the desktop it says where it can, and where there is no camera at all it says that", async () => {
    const desk = talk({ copying: "studio" });
    expect(await desk.say("copy me")).toBe(COPY_SAYS.studio);
    expect(await desk.say("let me teach you a move")).toBe(COPY_SAYS.studio);
    expect(await talk().say("copy me")).toBe(COPY_SAYS.none);
  });

  test("a move of theirs plays by name, is forgotten by name, and comes back with Undo", async () => {
    const t = talk({ taught: [move("The floss"), move("Silly wave")] });
    expect(await t.say("do the floss")).toBe(COPY_SAYS.yours);
    expect(t.did).toEqual(["The floss"]);
    expect(await t.say("what moves do you know")).toStartWith("You taught me The floss and Silly wave.");
    expect(await t.say("forget the floss")).toBe("I've forgotten The floss.");
    expect(t.moves()).toEqual(["Silly wave"]);
    t.runner.undo();
    await settle();
    expect([t.runner.now().reply, t.moves()]).toEqual(["I know The floss again.", ["The floss", "Silly wave"]]);
  });
});
