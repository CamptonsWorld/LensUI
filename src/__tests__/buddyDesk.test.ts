// Desk Buddy (docs/plans/lens-buddy.md): where it points while Lens works in an app, its choices
// kept by Lens Core, and the window it stands in.
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const calls: { cmd: string; args?: Record<string, unknown> }[] = [];
let note = "";
/** A backup put that note there, and no page has read it yet. */
let putBack = false;
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => (calls.push({ cmd, args }), cmd === "buddy_note" ? note : cmd === "buddy_note_set" ? !putBack : null),
}));

const { HOLD_S, Pointer, pointing, wayTo } = await import("../buddy/pointing");
const { DeskLife, GROOVE, alongWith, carried, peeking, timerLine, toldLine, voicePhase } = await import("../buddy/deskLife");
const { landing } = await import("../buddy/gait");
import type { DeskPc } from "../buddy/deskLife";
import type { Leg } from "../buddy/way";
const { grooving } = await import("../buddy/groove");
const { BuddyEngine } = await import("../buddy/engine");
const { restoreNote } = await import("../buddy/keepNote");
const { SETTINGS_KEY, defaultSettings, loadSettings, writeSettings } = await import("../buddy/store");
const { DESK_BOX, DESK_SIZES, deskSpots, nextSize, sizeOf } = await import("../buddy/deskSize");
const { putOn, wearNow } = await import("../buddy/wear");
const { GONE_MS, watchKeyboard } = await import("../buddy/keyboard");
const { DESK_COPY, deskMenu } = await import("../buddy/studio/model");
import type { PresenceEvent } from "../presence/types";

const read = (rel: string) => readFileSync(join(import.meta.dir, "..", "..", rel), "utf8");
const step = (over: Partial<PresenceEvent>): PresenceEvent =>
  ({
    kind: "click",
    target: { x: 100, y: 50, w: 40, h: 20 },
    dest: null,
    monitor: { rect: { x: 1920, y: 0, w: 2560, h: 1440 }, scale: 1.5 },
    ...over,
  }) as PresenceEvent;

describe("where it points", () => {
  test("with the arm on that side, looking the same way, and nothing at all when there is nowhere to point", () => {
    const left = pointing({ x: -1, y: 0 }, 1), right = pointing({ x: 1, y: 0 }, 1);
    expect(left.armL).toBeGreaterThan(1);
    expect(left.armR).toBe(0);
    expect(right.armR).toBeCloseTo(left.armL, 6);
    expect(right.armL).toBe(0);
    expect(left.look!.x).toBeLessThan(0);
    expect(right.look!.x).toBeGreaterThan(0);
    // Up on the screen is up for the arm and the eyes.
    expect(pointing({ x: 1, y: -1 }, 1).armR).toBeGreaterThan(right.armR);
    expect(pointing({ x: 1, y: -1 }, 1).look!.y).toBeGreaterThan(0);
    const none = pointing({ x: 0, y: 0 }, 1);
    expect([none.armL, none.armR, none.look]).toEqual([0, 0, null]);
  });

  test("it raises the arm, holds it, and lets it down by itself", () => {
    const p = new Pointer();
    expect(p.sample(0.016)).toBeNull();
    p.at({ x: 1, y: 0 });
    let top = 0, t = 0;
    for (; t < 10; t += 1 / 60) {
      const d = p.sample(1 / 60);
      if (!d) break;
      top = Math.max(top, d.lookWeight);
    }
    expect(top).toBe(1);
    expect(t).toBeGreaterThan(HOLD_S);
    expect(t).toBeLessThan(HOLD_S + 1);
    // A second step before the arm is down carries on from where the arm is, with no jump.
    p.at({ x: 1, y: 0 });
    for (let i = 0; i < 30; i++) p.sample(1 / 60);
    p.at({ x: 1, y: 0.2 });
    expect(p.sample(1 / 60)!.lookWeight).toBe(1);
  });

  /** Its arms and how much it looks there, picture by picture, for `s` seconds. */
  const watch = (p: InstanceType<typeof Pointer>, s: number, still = false) =>
    Array.from({ length: Math.round(s * 60) }, () => p.sample(1 / 60, still)).map((d) => ({ L: d?.armL ?? 0, R: d?.armR ?? 0, fore: d?.foreR ?? 0, looks: d?.lookWeight ?? 0 }));

  test("for as long as the ring is there it holds the arm up, turns it with the thing, and lets it down after that", () => {
    const p = new Pointer();
    p.at({ x: 300, y: 0 }, Infinity);
    expect(watch(p, 60, true).at(-1)).toMatchObject({ L: 0, looks: 1 });
    // The window it is in is moved: up, on the same side. The arm goes there without a jump.
    p.at({ x: 300, y: 0 }, 0);
    watch(p, 1);
    p.at({ x: 300, y: 0 }, Infinity);
    const was = watch(p, 0.6).at(-1)!.R;
    p.at({ x: 100, y: -300 }, Infinity);
    const goes = watch(p, 1).map((d) => d.R);
    expect(goes[0]).toBeGreaterThan(was);
    expect(Math.max(...goes.map((a, i) => Math.abs(a - (goes[i - 1] ?? was))))).toBeLessThan(0.25);
    expect(goes.at(-1)!).toBeCloseTo(pointing({ x: 100, y: -300 }, 1).armR, 3);
    p.down();
    watch(p, 1);
    expect(p.sample(1 / 60)).toBeNull();
  });

  test("on its other side the other arm goes up, once this one is down, and one straight over its head stays with the arm that is up", () => {
    const p = new Pointer();
    p.at({ x: 300, y: -50 }, Infinity);
    watch(p, 1);
    p.at({ x: -300, y: -50 }, Infinity);
    const all = watch(p, 1);
    expect(all.every((d) => d.L === 0 || d.R === 0)).toBe(true);
    expect([all.at(-1)!.R, all.at(-1)!.looks]).toEqual([0, 1]);
    expect(all.at(-1)!.L).toBeGreaterThan(1);
    p.at({ x: 9, y: -400 }, Infinity);
    const over = watch(p, 1);
    expect(over.every((d) => d.R === 0 && d.looks === 1)).toBe(true);
    expect(over.at(-1)!.L, "past its head").toBeGreaterThan(pointing({ x: 0, y: -1 }, 1, true).armL);
  });

  test("held for long it looks up to see whether you are with it, and taps the air towards the thing; with motion reduced it only points", () => {
    const p = new Pointer(), still = new Pointer();
    p.at({ x: 1, y: 0.2 }, Infinity);
    still.at({ x: 1, y: 0.2 }, Infinity);
    const all = watch(p, 14).slice(60), calm = watch(still, 14, true).slice(60);
    expect(Math.min(...all.map((d) => d.looks))).toBe(0);
    expect(all.filter((d) => d.looks === 1).length).toBeGreaterThan(all.length * 0.7);
    expect(Math.max(...all.map((d) => d.fore)) - Math.min(...all.map((d) => d.fore))).toBeGreaterThan(0.25);
    expect(new Set(calm.map((d) => `${d.fore} ${d.looks}`)).size).toBe(1);
    // Never a jump from one picture to the next.
    expect(Math.max(...all.slice(1).map((d, i) => Math.abs(d.fore - all[i].fore)))).toBeLessThan(0.09);
  });

  test("the ring has a place like a step has", () => {
    const ring = { target: { x: 100, y: 50, w: 40, h: 20 }, monitor: { rect: { x: 1920, y: 0, w: 2560, h: 1440 }, work: { x: 1920, y: 0, w: 2560, h: 1400 }, scale: 1.5 } };
    expect(wayTo(ring, { x: 0, y: 0 })).toEqual({ x: 1920 + 120 * 1.5, y: 60 * 1.5 });
    expect(wayTo({ target: null, monitor: null }, { x: 0, y: 0 })).toBeNull();
  });

  test("the middle of what the step is on, across displays and their scales", () => {
    expect(wayTo(step({}), { x: 0, y: 0 })).toEqual({ x: 1920 + 120 * 1.5, y: 60 * 1.5 });
    expect(wayTo(step({ dest: { x: 0, y: 0, w: 10, h: 10 } }), { x: 1920, y: 0 })).toEqual({ x: 7.5, y: 7.5 });
    expect(wayTo(step({ target: null }), { x: 0, y: 0 })).toBeNull();
    expect(wayTo(step({ monitor: null }), { x: 0, y: 0 })).toBeNull();
    expect(wayTo(step({ kind: "done" }), { x: 0, y: 0 })).toBeNull();
  });
});

describe("its life on the desktop", () => {
  const CALM = { shown: true, away: false, quiet: false };
  function stand(level: "resting" | "passive" | "lively" | "showtime" = "lively", calm = false) {
    const did: string[] = [];
    let asked: ReturnType<typeof grooving> | null = null;
    const body = {
      level, calm, asleep: false,
      seated: null as "floor" | "edge" | null,
      sit: (on: "floor" | "edge" | null) => {
        if (body.seated !== on) did.push(on ? `sits on the ${on}` : "gets up");
        body.seated = on;
      },
      setOff: () => {
        did.push("sets off");
        body.seated = null;
      },
      react: (id: string) => void did.push(id),
      nap: (on: boolean) => {
        if (body.asleep !== on) did.push(on ? "asleep" : "awake");
        body.asleep = on;
      },
      desk: (d: typeof asked) => void (asked = d),
    };
    /** The clock that Lens Core has too, in ms. */
    const clock = { now: 1_000_000 };
    const life = new DeskLife(body, () => clock.now);
    const run = (s: number) => {
      const seen: NonNullable<typeof asked>[] = [];
      for (let t = 0; t < s; t += 1 / 30) {
        clock.now += 1000 / 30;
        life.frame(1 / 30);
        if (asked) seen.push(asked);
      }
      return seen;
    };
    return { life, body, did, run, clock, asks: () => asked };
  }
  const most = (all: { sway: number }[]) => Math.max(0, ...all.map((d) => Math.abs(d.sway)));

  test("it moves to music as much as the person lets it, and stops when the music does", () => {
    const sways = (["resting", "passive", "lively", "showtime"] as const).map((level) => {
      const s = stand(level);
      s.life.music(true);
      return most(s.run(4));
    });
    expect(sways[0]).toBe(0);
    expect(sways[1]).toBeGreaterThan(0);
    expect(sways[2]).toBeGreaterThan(sways[1]);
    expect(sways[3]).toBeGreaterThan(sways[2]);
    expect(GROOVE.resting).toBe(0);
    const s = stand();
    s.life.music(true);
    s.run(2);
    s.life.music(false);
    s.run(1);
    expect(s.asks()).toBeNull();
  });

  test("not in quiet hours, and not with animations off", () => {
    const quiet = stand();
    quiet.life.music(true);
    quiet.life.pc({ ...CALM, quiet: true });
    expect(most(quiet.run(3))).toBe(0);
    const still = stand("lively", true);
    still.life.music(true);
    expect(most(still.run(3))).toBe(0);
  });

  test("it says when something long is done: at once, or when you are back; never in quiet hours", () => {
    const s = stand();
    expect(s.life.hushed).toBe(false);
    expect(s.life.done("download")).toBe("Your download is done.");
    // While you are away it keeps the last one, and says it once.
    expect(s.life.pc({ ...CALM, away: true })).toBeNull();
    expect(s.life.hushed).toBe(true);
    expect([s.life.done("app"), s.life.done("transcript")]).toEqual([null, null]);
    expect(s.life.pc(CALM)).toBe("Your transcript is ready.");
    s.life.pc({ ...CALM, away: true });
    expect(s.life.pc(CALM)).toBeNull();
    // Do Not Disturb, a meeting or Battery saver: not a word, then or later.
    s.life.pc({ ...CALM, quiet: true });
    expect(s.life.hushed).toBe(true);
    expect(s.life.done("answer")).toBeNull();
    expect(s.life.pc(CALM)).toBeNull();
    s.life.pc({ ...CALM, away: true });
    s.life.done("move");
    expect(s.life.pc({ ...CALM, quiet: true })).toBeNull();
    expect(s.life.pc(CALM)).toBeNull();
  });

  test("it sleeps when you step away, wakes when you are back, and waves if you were gone a while", () => {
    const s = stand();
    s.life.pc({ ...CALM, away: true });
    s.run(60);
    s.life.pc(CALM);
    expect(s.did).toEqual(["asleep", "awake"]);
    s.life.pc({ ...CALM, away: true });
    for (let i = 0; i < 10 * 60 + 5; i++) s.life.frame(1);
    s.life.pc(CALM);
    expect(s.did.slice(2)).toEqual(["asleep", "awake", "hello"]);
  });

  test("back after a moment, or from a locked screen: its sign that they are away is over, and it never slept", () => {
    const s = stand(), back = (pc: DeskPc) => (s.life.pc(pc), s.life.back);
    expect([{ ...CALM, idle: true }, { ...CALM, idle: true, quiet: true }, CALM, CALM].map(back)).toEqual([false, false, true, false]);
    expect([{ ...CALM, shown: false }, CALM].map(back)).toEqual([false, true]);
    expect(s.did).toEqual([]);
  });

  test("a timer that rings gets a jump and one line, once; one that rang before it was looking does not", () => {
    const s = stand();
    const tea = { id: 1, label: "Tea", done: true }, eggs = { id: 2, label: "Eggs", done: false };
    expect(s.life.timers([tea, eggs])).toBeNull();
    expect(s.life.timers([tea, { ...eggs, done: true }])).toBe("Eggs: time's up.");
    expect(s.life.timers([tea, { ...eggs, done: true }])).toBeNull();
    expect(s.did).toEqual(["jump"]);
    // "Remind me to stretch in ten minutes" names its timer by what was said.
    expect(timerLine("stretch")).toBe("Stretch: time's up.");
    expect(timerLine("Timer")).toBe("Time's up.");
    expect(timerLine("")).toBe("Time's up.");
  });

  test("what you asked to be told gets a jump and its line; away, it keeps the last three for you", () => {
    const s = stand();
    expect(s.life.told("Blender has closed")).toBe("Blender has closed.");
    expect(s.did).toEqual(["jump"]);
    s.life.pc({ ...CALM, away: true });
    for (const title of ["You're back online", "The battery is full", "Edge says \"ready\"", "cat.zip is in Downloads"]) expect(s.life.told(title)).toBeNull();
    // Yours stand before what is only news, and each is said once.
    expect(s.life.done("download")).toBeNull();
    expect(s.did).toEqual(["jump", "asleep"]);
    expect(s.life.pc(CALM)).toBe('The battery is full. Edge says "ready". cat.zip is in Downloads.');
    s.life.pc({ ...CALM, away: true });
    expect(s.life.pc(CALM)).toBeNull();
    // You asked for it, so quiet hours don't hold it back. Its body stays still.
    const q = stand();
    q.life.pc({ ...CALM, quiet: true });
    expect(q.life.told("The PC looks done")).toBe("The PC looks done.");
    expect(q.did).toEqual(["blinkTwice"]);
    expect(q.life.told("  ")).toBeNull();
    expect(toldLine("Is that it?")).toBe("Is that it?");
  });

  test("a reminder to stretch is stretched along with, and one to look away has it look about", () => {
    const s = stand();
    for (const line of ["Time to stretch", "Time to look away from the screen", "Time to take a break", "Time to drink water"]) expect(s.life.told(line)).toBe(`${line}.`);
    expect(s.did).toEqual(["stretch", "lookAround", "stretch", "jump"]);
    // Only a reminder: an app can be called anything.
    expect(alongWith("Stretch has closed.")).toBeNull();
    const q = stand();
    q.life.pc({ ...CALM, quiet: true });
    q.life.told("Time to stretch");
    expect(q.did).toEqual(["blinkTwice"]);
  });

  test("a minute's notice isn't kept for later, and what was done is said in whole sentences", () => {
    const s = stand();
    expect(s.life.told("Shutting down in a minute. An app with unsaved work asks you first.", true)).toBe("Shutting down in a minute. An app with unsaved work asks you first.");
    s.life.pc({ ...CALM, away: true });
    expect(s.life.told("Going to sleep in a minute.", true)).toBeNull();
    expect(s.life.told("Blender has closed. Paused Spotify.")).toBeNull();
    expect(s.life.pc(CALM)).toBe("Blender has closed. Paused Spotify.");
    const long = `Notepad has closed. ${"The Dock hides itself now. ".repeat(8)}`;
    expect(toldLine(long).length).toBeLessThanOrEqual(160);
    expect(toldLine(long).endsWith("now.")).toBe(true);
  });

  test("a new notification gets a glance that way, and nothing else does", () => {
    const s = stand();
    s.life.notices(["a"], { x: 1, y: 0.5 });
    expect(s.run(0.5)).toEqual([]);
    s.life.notices(["b", "a"], { x: 1, y: 0.5 });
    const looked = s.run(2);
    expect(Math.max(...looked.map((d) => d.look?.x ?? 0))).toBeGreaterThan(0.7);
    expect(Math.min(...looked.map((d) => d.look?.y ?? 0))).toBeLessThan(0);
    s.life.notices(["b"], { x: 1, y: 0.5 }); // one was dismissed
    expect(s.run(0.5)).toEqual([]);
  });

  test("picked up it holds its arms out, and put down its knees take it", () => {
    const s = stand();
    s.life.pickUp();
    for (let i = 0; i < 15; i++) {
      s.life.moved(30, 0);
      s.life.frame(1 / 30);
    }
    const up = s.asks()!;
    expect(up.hop).toBeGreaterThan(0.03);
    // Both arms are out, elbows bent, and the one it is pulled away from is flung the higher.
    expect(up.armR).toBeGreaterThan(0.2);
    expect(up.armL).toBeGreaterThan(up.armR + 0.4);
    expect(Math.min(up.foreL, up.foreR)).toBeGreaterThan(0.2);
    s.life.drop();
    const down = s.run(1);
    expect(Math.max(...down.map((d) => d.crouch))).toBeGreaterThan(0.3);
    expect(s.asks()).toBeNull();
    // Nobody said it was put down: it settles by itself.
    s.life.pickUp();
    s.run(4);
    expect(s.asks()).toBeNull();
    expect(carried(0, { x: 0, y: 0 }, 0).hop).toBe(0);
    expect(landing(5).crouch).toBe(0);
  });

  test("behind the Dock both hands are on its rim, and from the side it looks and leans into the screen", () => {
    const over = peeking("bottom", 0, 1), left = peeking("left", 0, 1), right = peeking("right", 0, 1);
    expect(over.armL).toBeCloseTo(over.armR, 6);
    expect(over.armL).toBeGreaterThan(0.3);
    expect(over.foreL).toBeCloseTo(over.foreR, 6);
    expect(left.look!.x).toBeGreaterThan(0.3);
    expect([left.look!.x + right.look!.x, left.sway + right.sway, left.roll + right.roll].map((n) => Math.abs(n))).toEqual([0, 0, 0]);
    expect([left.armL, left.armR]).toEqual([0, 0]);
    expect(peeking("bottom", 3, 0).armL).toBe(0);
  });

  test("it ducks out of sight now and then, comes out with no jump, and keeps still when it should", () => {
    const s = stand();
    s.life.pc(CALM);
    s.life.peek("bottom");
    const crouch = s.run(20).map((d) => d.crouch);
    expect(Math.max(...crouch)).toBeGreaterThan(0.95);
    expect(crouch.filter((c) => c > 0.05).length / crouch.length).toBeLessThan(0.15);
    // Out for a talk or a hand near it, and gone from the edge: its arms come down over a few frames.
    for (const away of [() => s.life.peek("bottom", true), () => s.life.peek(null)]) {
      s.life.peek("bottom");
      const up = s.run(1).at(-1)!.armL;
      away();
      const arms = s.run(0.5).map((d) => d.armL);
      expect(arms.length).toBeGreaterThan(3);
      let last = up;
      for (const a of arms) expect(last - a).toBeLessThan(up * 0.35), (last = a);
      expect(s.asks()).toBeNull();
    }
    // One hand points, and lets go of the rim for it.
    s.life.peek("bottom");
    s.run(1);
    s.life.at({ x: 1, y: 0 });
    const d = s.run(1).at(-1)!;
    expect(d.armL).toBe(0);
    expect(d.armR).toBeGreaterThan(1);
    for (const still of [stand("lively", true), stand()]) {
      if (!still.body.calm) still.life.pc({ ...CALM, quiet: true });
      still.life.peek("left");
      expect(Math.max(...still.run(20).map((d) => d.crouch))).toBe(0);
    }
  });

  // ── Sent somewhere (src-tauri/src/buddy/desk/going.rs takes its window there) ──
  const walks = (dx: number, secs = 2): Leg => ({ kind: "feet", secs, dx, dy: 0, up: 0.35, down: 0.35, top: 0, px: 1 });
  const sits: Leg = { kind: "seat", secs: 1.15, dx: 0, dy: 39, up: 0, down: 0, top: 0, px: 1 };
  const UNIT = 65;

  test("sent somewhere it goes on its own feet, and there it is itself again", () => {
    const s = stand();
    s.life.goes({ at: s.clock.now, legs: [walks(300)] }, UNIT);
    expect([s.did, s.life.onItsWay, s.life.moves]).toEqual([["sets off"], true, true]);
    const way = s.run(1.9);
    // Its legs are where the way says, to the frame, and it faces that way.
    expect(way.every((d) => d.sure === 1)).toBe(true);
    expect(Math.max(...way.map((d) => d.turn))).toBeGreaterThan(1.1);
    s.run(0.15);
    expect([s.life.onItsWay, s.life.moves]).toEqual([false, true]);
    s.run(1);
    expect([s.life.moves, s.asks(), s.did]).toEqual([false, null, ["sets off"]]);
    s.life.goes(null, UNIT);
    expect(s.life.moves).toBe(false);
  });

  test("on the way nothing else has its body, and after it the music does again", () => {
    const plain = stand(), music = stand();
    music.life.music(true);
    music.run(3);
    for (const s of [plain, music]) s.life.goes({ at: s.clock.now, legs: [walks(-400)] }, UNIT);
    plain.run(0.5);
    music.run(0.5);
    const [a, b] = [plain.run(1), music.run(1)];
    expect(a.length).toBeGreaterThan(25);
    for (const [i, d] of a.entries()) for (const part of ["sway", "turn", "stepOnL", "stepUpR", "armL"] as const) expect(b[i][part]).toBeCloseTo(d[part], 6);
    expect(most(music.run(4).slice(-60))).toBeGreaterThan(0.01);
    // An arm that points comes down as it sets off, and up again there.
    const points = stand();
    points.life.at({ x: 1, y: 0 }, 9);
    points.run(1);
    const out = points.asks()!.armR;
    points.life.goes({ at: points.clock.now, legs: [walks(-400)] }, UNIT);
    points.run(1);
    expect(points.asks()!.armR).toBeLessThan(out * 0.6);
  });

  test("onto the Dock it sits down once it is on it, and not a moment before", () => {
    const s = stand(), leap: Leg = { kind: "leap", secs: 0.8, dx: 200, dy: 100, up: 0, down: 0, top: 60, px: 1 };
    s.life.goes({ at: s.clock.now, legs: [leap, sits] }, UNIT);
    s.run(0.75);
    expect(s.did).toEqual(["sets off"]);
    s.run(0.1);
    expect(s.did).toEqual(["sets off", "sits on the edge"]);
    s.run(3);
    expect([s.did.length, s.body.seated, s.life.moves]).toEqual([2, "edge", false]);
    // Up from it, it only gets up: that is no way to anywhere.
    s.life.goes({ at: s.clock.now, legs: [{ ...sits, secs: 0.85, dy: -39 }] }, UNIT);
    expect([s.did.at(-1), s.life.onItsWay]).toEqual(["gets up", false]);
  });

  test("stopped on the way, or sent somewhere else, it goes over from one into the other", () => {
    const s = stand(), jump = (all: { stepOnL: number; turn: number }[]) => Math.max(0, ...all.map((d, i) => (i ? Math.abs(d.stepOnL - all[i - 1].stepOnL) : 0)));
    s.life.goes({ at: s.clock.now, legs: [walks(800), sits] }, UNIT);
    const first = s.run(1);
    // Lens Core has it brake: other legs, that began this moment.
    s.life.goes({ at: s.clock.now, legs: [{ ...walks(30, 0.3), up: 0, down: 0.3 }] }, UNIT);
    const brakes = s.run(0.25);
    expect(jump([first.at(-1)!, ...brakes])).toBeLessThan(jump(first));
    s.run(0.1);
    expect(s.life.onItsWay).toBe(false);
    s.life.goes(null, UNIT);
    s.run(3);
    // It never got to the Dock, so it doesn't sit down.
    expect([s.did.filter((d) => d.startsWith("sits")), s.life.moves]).toEqual([[], false]);
  });

  test("picked up on the way, or off the Dock, that is over", () => {
    const s = stand();
    s.life.goes({ at: s.clock.now, legs: [walks(800), sits] }, UNIT);
    s.run(0.5);
    s.life.pickUp();
    expect(s.life.onItsWay).toBe(false);
    s.run(0.6);
    expect([s.asks()!.aloft > 0.95, s.asks()!.sure, s.life.moves]).toEqual([true, 0, false]);
    s.life.drop();
    s.run(4);
    expect(s.did).toEqual(["sets off"]);
    s.body.seated = "edge";
    s.life.pickUp();
    expect(s.did.at(-1)).toBe("gets up");
    // On the floor it sits down again where it is put.
    s.body.seated = "floor";
    s.life.pickUp();
    expect(s.body.seated).toBe("floor");
  });

  test("a clock that is hours off doesn't lose it on the way", () => {
    const s = stand();
    s.life.goes({ at: s.clock.now - 7_200_000, legs: [walks(300)] }, UNIT);
    expect(s.life.onItsWay).toBe(true);
    s.run(1);
    expect(s.asks()!.sure).toBe(1);
  });

  test("pointing keeps the arm steady while music plays", () => {
    const s = stand("showtime");
    s.life.music(true);
    s.run(2);
    s.life.at({ x: 1, y: 0 });
    const d = s.run(1).at(-1)!;
    expect(d.armR).toBeGreaterThan(1);
    expect(d.look!.x).toBeGreaterThan(0.5);
  });

  test("it looks up when Lens Voice is listening for you anywhere in Lens", () => {
    expect(voicePhase({ phase: "listening", armed: true })).toBe("listening");
    // Waiting for its wake phrase is not listening to you.
    expect(voicePhase({ phase: "listening", armed: false })).toBe("idle");
    expect(voicePhase({ phase: "thinking" })).toBe("thinking");
    expect(voicePhase({ phase: "idle", speaking: true })).toBe("speaking");
    expect(voicePhase({ phase: "idle" })).toBe("idle");
  });

  test("the engine takes all of it: asleep it does nothing else, and waking is by the same switch", () => {
    const e = new BuddyEngine();
    e.settle();
    e.nap(true);
    e.nap(true);
    expect(e.asleep).toBe(true);
    e.nap(false);
    expect(e.asleep).toBe(false);
    e.desk(carried(0.1, { x: 0, y: 0 }, 1));
    for (let i = 0; i < 60; i++) e.step(1 / 60);
    expect(e.pose.hop).toBeGreaterThan(0.03);
    expect(Math.min(e.pose.armL, e.pose.armR)).toBeGreaterThan(0.7);
    e.desk(null);
    for (let i = 0; i < 90; i++) e.step(1 / 60);
    expect(e.pose.hop).toBeLessThan(0.01);
  });
});

describe("its choices, kept by Lens Core", () => {
  const g = globalThis as Record<string, unknown>;
  const before = { window: Object.getOwnPropertyDescriptor(globalThis, "window"), StorageEvent: Object.getOwnPropertyDescriptor(globalThis, "StorageEvent") };
  const stored = new Map<string, string>();
  const sent: { type: string; key?: string }[] = [];
  beforeAll(() => {
    g.window = {
      localStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
      dispatchEvent: (e: { type: string; key?: string }) => (sent.push({ type: e.type, key: e.key }), true),
    };
    g.StorageEvent = class {
      type: string;
      key?: string;
      constructor(type: string, init: { key?: string }) {
        this.type = type;
        this.key = init.key;
      }
    };
  });
  afterAll(() => {
    for (const [k, was] of Object.entries(before)) {
      if (was) Object.defineProperty(globalThis, k, was);
      else delete g[k];
    }
  });
  const fresh = () => (calls.splice(0), sent.splice(0), stored.clear());

  test("with the window's storage cleared, they come back, and the open window hears of it", async () => {
    fresh();
    note = writeSettings({ ...defaultSettings(), name: "Pip", speak: true });
    await restoreNote();
    expect(loadSettings().name).toBe("Pip");
    expect(loadSettings().speak).toBe(true);
    expect(sent).toContainEqual({ type: "storage", key: SETTINGS_KEY });
  });

  test("what this PC has wins, and is handed over to be kept", async () => {
    fresh();
    note = writeSettings({ ...defaultSettings(), name: "Old" });
    stored.set(SETTINGS_KEY, writeSettings({ ...defaultSettings(), name: "New" }));
    await restoreNote();
    expect(loadSettings().name).toBe("New");
    expect(calls.map((c) => c.cmd)).toEqual(["buddy_note_set"]);
    expect(JSON.parse(calls[0].args!.note as string).name).toBe("New");
  });

  test("one a backup put back goes before what this PC has, and is taken once", async () => {
    fresh();
    note = writeSettings({ ...defaultSettings(), name: "Pip" });
    stored.set(SETTINGS_KEY, writeSettings({ ...defaultSettings(), name: "Max" }));
    putBack = true;
    await restoreNote();
    putBack = false;
    expect(calls.map((c) => c.cmd)).toEqual(["buddy_note_set", "buddy_note"]);
    expect(loadSettings().name).toBe("Pip");
    expect(sent).toContainEqual({ type: "storage", key: SETTINGS_KEY });
    await restoreNote();
    expect(JSON.parse(calls.at(-1)!.args!.note as string).name).toBe("Pip");
    // Open pages hear of it at once, by the same name in both places.
    const [, heard] = /const EVT_NOTE: &str = "([^"]+)";/.exec(read("src-tauri/src/buddy/keep.rs"))!;
    expect(read("src/buddy/keepNote.ts")).toContain(`listen("${heard}", `);
  });

  test("a first run has nothing to bring back and writes nothing", async () => {
    fresh();
    note = "";
    await restoreNote();
    expect(stored.size).toBe(0);
    expect(calls.map((c) => c.cmd)).toEqual(["buddy_note"]);
  });
});

describe("the window it stands in", () => {
  const conf = JSON.parse(read("src-tauri/tauri.conf.json")) as { app: { windows: Record<string, unknown>[] } };
  const win = conf.app.windows.find((w) => w.label === "deskbuddy")!;

  test("small, see-through, over other windows, off the taskbar, and never built until it is put out", () => {
    expect({ url: win.url, create: win.create, visible: win.visible, focus: win.focus }).toEqual({ url: "index.html?surface=deskbuddy", create: false, visible: false, focus: false });
    expect({ clear: win.transparent, top: win.alwaysOnTop, off: win.skipTaskbar, frame: win.decorations }).toEqual({ clear: true, top: true, off: true, frame: false });
    // Lens Core places it by the size the page was drawn for.
    expect(read("src-tauri/src/buddy/edge.rs")).toContain(`pub const WINDOW: (f64, f64) = (${win.width}.0, ${win.height}.0);`);
  });

  test("Lens Core and the page mean the same sizes, and the figure in the window is as big as Lens Core thinks", () => {
    const edge = read("src-tauri/src/buddy/edge.rs");
    const steps = [...edge.matchAll(/\("(\w+)", ([\d.]+)\)/g)].map(([, id, big]) => ({ id, big: Number(big) }));
    expect(steps).toEqual(DESK_SIZES.map(({ id, big }) => ({ id, big })));
    const [, w, h] = /const FIGURE: \(f64, f64\) = \(([\d.]+), ([\d.]+)\);/.exec(edge)!;
    const css = read("src/surfaces/deskBuddy.css");
    expect(css).toContain(`width: calc(${Number(w)}px * var(--dbd-size, 1));`);
    expect(css).toContain(`height: calc(${Number(h)}px * var(--dbd-size, 1));`);
    // It is out of sight before its window changes size, however late the page hears of it.
    const [, fade] = /const FADE: Duration = Duration::from_millis\((\d+)\);/.exec(read("src-tauri/src/buddy/desk.rs"))!;
    const [, gone] = /opacity (\d+)ms linear;/.exec(css)!;
    expect(Number(fade)).toBeGreaterThan(Number(gone));
    expect(css).toMatch(/\.dbd\[data-sizing\] \.dbd-figure \{\s*opacity: 0;/);
  });

  test("one size up, one down, and no further than the last", () => {
    const names = (from: number, up: boolean) => {
      const all = [sizeOf(from)];
      for (let i = 0; i < 5; i++) all.push(nextSize(all.at(-1)!.big, up));
      return all.map((s) => s.id);
    };
    expect(names(0.75, true)).toEqual(["small", "usual", "large", "huge", "giant", "giant"]);
    expect(names(2.5, false)).toEqual(["giant", "huge", "large", "usual", "small", "small"]);
    expect(sizeOf(1.5).id).toBe("large");
  });

  /** One that has done this for `s` seconds, and whether a click at a place in its box is one on it. */
  const clicked = (s: number, does: (e: InstanceType<typeof BuddyEngine>) => void = () => undefined, style = defaultSettings().style) => {
    const e = new BuddyEngine();
    e.enter();
    for (let i = 0; i < 90; i++) e.step(1 / 30);
    does(e);
    for (let i = 0; i < s * 30; i++) e.step(1 / 30);
    const spots = deskSpots(wearNow(style, e), e.pose, e, e.rig.size);
    return { spots, on: (x: number, y: number) => spots.some(([l, t, w, h]) => x >= l && x <= l + w && y >= t && y <= t + h) };
  };
  const mid = DESK_BOX.w / 2;

  test("a click is one on it where there is something of it, and not beside its arms and legs", () => {
    const { on, spots } = clicked(0);
    // Its head, its chest, its belly, each arm and each shin.
    for (const [x, y] of [[mid, 40], [mid, 72], [mid, 100], [mid - 20, 85], [mid + 20, 85], [mid - 9, 150], [mid + 9, 150]]) expect([x, y, on(x, y)]).toEqual([x, y, true]);
    // The corners of its box, beside its head, and beside its legs: whatever is behind it.
    for (const [x, y] of [[4, 4], [mid - 40, 40], [mid + 40, 40], [mid - 45, 150], [mid + 45, 150], [mid, 200]]) expect([x, y, on(x, y)]).toEqual([x, y, false]);
    expect(spots.length).toBeLessThanOrEqual(11);
  });

  test("its places go along with it: an arm that points, a body that sits, a sign in its hands", () => {
    const hand: [number, number] = [mid + 50, 68];
    expect(clicked(0).on(...hand)).toBe(false);
    const points = new Pointer();
    points.at({ x: 1, y: 0 }, Infinity);
    for (let i = 0; i < 40; i++) points.sample(1 / 30);
    expect(clicked(1, (e) => e.desk(points.sample(1 / 30))).on(...hand)).toBe(true);
    const sits = clicked(3, (e) => e.sit("floor", Infinity, true));
    expect([sits.on(mid, 40), sits.on(mid, 120)]).toEqual([false, true]);
    const own = defaultSettings().style, holds = { ...putOn(own, "hand", "sign"), sign: { ...own.sign, shows: "words" as const, words: "Hello" } };
    expect(clicked(1, undefined, holds).spots.length).toBe(clicked(1).spots.length + 1);
  });

  test("where it is on the Dock and on the floor, its page and Lens Core say by the same words", () => {
    const page = read("src/surfaces/DeskBuddySurface.tsx"), going = read("src-tauri/src/buddy/desk/going.rs");
    const [, way] = /const EVT_WAY: &str = "([^"]+)";/.exec(going)!;
    expect(page).toContain(`listen<Way | null>("${way}"`);
    // On the Dock it takes no clicks under its seat: those are for the apps there. On its feet, none under its soles.
    expect(page).toContain("(onDock ? seat : Math.max(0, soles - TOES_PX)) * big");
    // Lens Core keeps as many places as there can be: its menu or its bubble with its talk box, ten of its own, and what it holds.
    expect(Number(/const PLACES: usize = (\d+);/.exec(read("src-tauri/src/buddy/desk.rs"))![1])).toBeGreaterThanOrEqual(2 + 10 + 1);
    expect(page).toContain("const body = { soles, seat, sits: engine.seated === \"floor\" }");
  });

  test("at an edge the window and the figure in it move as one", () => {
    const desk = read("src-tauri/src/buddy/desk.rs"), css = read("src/surfaces/deskBuddy.css");
    const [, ms] = /const GLIDE: Duration = Duration::from_millis\((\d+)\);/.exec(desk)!;
    expect(css).toContain(`transition: transform ${ms}ms cubic-bezier(0.33, 1, 0.68, 1), `);
    // The same curve in Lens Core: what is left of the way, cubed.
    expect(desk).toContain(".clamp(0.0, 1.0).powi(3)");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.dbd-figure \{\s*transition: none;/);
    // Mirrored, and further out for a talk than for a look.
    // How far the figure's middle goes, in px at each size: the numbers of the stylesheet, worked out.
    const at = (side: string, out: boolean, size: number) => {
      const rule = new RegExp(`\\[data-side="${side}"\\]${out ? "\\[data-out\\]" : ""} \\.dbd-figure \\{\\s*transform: translate[XY]\\((.+?)\\)(?: rotate\\([^)]*\\))?;`).exec(css)![1];
      const sum = rule.replace(/var\(--edge\)/g, String(Math.max(300, 150 * size + 16) / 2)).replace(/var\(--dbd-size, 1\)/g, String(size)).replace(/calc|px/g, "");
      return new Function(`return ${sum}`)() as number;
    };
    for (const { big } of DESK_SIZES) {
      const [behind, out] = [at("right", false, big), at("right", true, big)];
      expect([at("left", false, big), at("left", true, big)]).toEqual([-behind, -out]);
      // Its middle is past the edge, and out for a talk all of it is on the screen.
      const edge = Math.max(300, 150 * big + 16) / 2;
      expect(behind).toBeCloseTo(edge + 31 * big, 6);
      expect(out).toBeCloseTo(edge - 75 * big, 6);
      expect(at("bottom", false, big)).toBeGreaterThan(204 * big * 0.7);
      expect(at("bottom", true, big)).toBe(8);
    }
  });

  test("its box stays open while Windows hands it the keyboard, and closes once that is in another window", async () => {
    let has = true;
    const said: string[] = [];
    const page = Object.assign(new EventTarget(), { document: { hasFocus: () => has }, setTimeout: globalThis.setTimeout.bind(globalThis), clearTimeout: globalThis.clearTimeout.bind(globalThis) });
    const stop = watchKeyboard(() => said.push("gone"), () => said.push("back"), page as never);
    const goes = (kind: "blur" | "focus") => ((has = kind === "focus"), page.dispatchEvent(new Event(kind)));
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    // A click gives its page the keyboard, the window comes to the front and takes it, and hands it on to the page.
    for (const kind of ["focus", "blur", "focus"] as const) goes(kind);
    await wait(GONE_MS + 60);
    expect(said).toEqual(["back", "back"]);
    // The page has it again and nothing said so.
    goes("blur");
    has = true;
    await wait(GONE_MS + 60);
    expect(said).toEqual(["back", "back"]);
    goes("blur");
    await wait(GONE_MS + 60);
    expect(said).toEqual(["back", "back", "gone"]);
    goes("focus");
    goes("blur");
    stop();
    await wait(GONE_MS + 60);
    expect(said).toEqual(["back", "back", "gone", "back"]);
  });

  test("compiled in only behind the flag, and it asks for no microphone of its own", () => {
    const main = read("src/main.tsx");
    const at = main.indexOf("deskbuddy: lazy(");
    expect(at).toBeGreaterThan(0);
    expect(main.slice(Math.max(0, at - 420), at)).toContain('typeof __LENS_BUDDY__ !== "undefined" && __LENS_BUDDY__');
    expect(read("src/surfaces/DeskBuddySurface.tsx")).not.toMatch(/openMic|getUserMedia/);
  });

  test("putting it away names the way back, and the way back is there", () => {
    expect(deskMenu({ filmed: false }).find((m) => m.id === "away")!.line).toBe("Bring it back in Settings › Lens Buddy.");
    expect(deskMenu({ filmed: false }).map((m) => m.id)).toEqual(["studio", "peek", "size", "film", "hour", "away"]);
    // The ones that turn something on or off say what a press does.
    expect([false, true].map((filmed) => deskMenu({ filmed })[3].label)).toEqual(["Show in recordings", "Leave out of recordings"]);
    expect([false, true].map((peeks) => deskMenu({ filmed: false, peeks })[1].label)).toEqual(["Peek over the Dock", "Stand in the open"]);
    // While it comes along with the pointer, the way out of that is there instead, so the menu stays as long as it was.
    expect(deskMenu({ filmed: false, follows: true }).map((m) => m.id)).toEqual(["studio", "stay", "size", "film", "hour", "away"]);
    for (const place of ["src/settings/pages/BuddyPage.tsx", "src/buddy/studio/MoreTab.tsx"]) expect(read(place)).toContain("DESK_COPY");
    expect(DESK_COPY.out).toBe("Stand on my desktop");
  });
});
