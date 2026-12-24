// Lens Buddy, together with the person (docs/plans/buddy-breathe-and-stretch.md): how it is asked to
// breathe, to stretch or to look away with someone, what they do then and for how long, the one clock its
// voice, its words and its body go by, everything that can come in between, and what is shown and told.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { MOVES } from "../buddy/moves";
import { BUILDS, J, bodyRig, newBodyRig } from "../buddy/render/body";
import { styleFor } from "../buddy/style";
import { SpeechBubble } from "../buddy/studio/SpeechBubble";
import { MovesTab } from "../buddy/studio/MovesTab";
import { TOGETHER_COPY, clockLeft, hintFor, newsOf, statusOf } from "../buddy/studio/model";
import { CARE, needsCare } from "../buddy/talk/care";
import type { CopyPort } from "../buddy/talk/copying";
import { INITIAL_TALK, bubbleOf, isKept, makesRoom, wordMs, wordsOf, type TalkState } from "../buddy/talk/machine";
import { personaFor } from "../buddy/talk/persona";
import type { ListenHandlers, SpeakOptions, TalkPorts } from "../buddy/talk/ports";
import { quickReply } from "../buddy/talk/quick";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { Session, type Clock } from "../buddy/talk/session";
import {
  LONGEST_S, PACES, TOGETHER_OFFERS, TOGETHER_SAYS, companyWord, couldHelp, leftLine, longSaid, offerFor, pacedBy, planFor, togetherAsked, type TogetherAsk,
} from "../buddy/talk/together";
import type { Talk } from "../buddy/talk/useTalk";
import { LAND_S, STRETCHES, airAt, lengthOf, togetherPose, type Moment, type Step, type TogetherKind } from "../buddy/together";
import { BUDDY_BRAINS } from "../buddy/talk/brains";
import { setCallReporter } from "../failsafe/calls";

// ── A clock of its own, and a whole talk that goes by it ─────────────────────────────────────────────

const settle = () => new Promise<void>((r) => setTimeout(r, 0));

class Hands implements Clock {
  t = 0;
  /** A browser's timers are never early, and always a little late. */
  constructor(private readonly late = 0) {}
  private made = 0;
  private due: { id: number; at: number; fn: () => void }[] = [];
  readonly now = () => this.t;
  readonly later = (fn: () => void, ms: number) => {
    const id = ++this.made;
    this.due.push({ id, at: this.t + Math.max(0, ms) + this.late, fn });
    return () => void (this.due = this.due.filter((d) => d.id !== id));
  };
  /** How much is still to come. */
  get left(): number {
    return this.due.length;
  }
  /** Lets this much time go by, with everything that is due in it. */
  async pass(ms: number, each?: () => void): Promise<void> {
    const end = this.t + ms;
    for (;;) {
      const [next] = this.due.filter((d) => d.at <= end).sort((a, b) => a.at - b.at || a.id - b.id);
      if (!next) break;
      this.due = this.due.filter((d) => d !== next);
      this.t = Math.max(this.t, next.at);
      next.fn();
      await settle();
      each?.();
    }
    this.t = end;
  }
}

/** How long a voice takes to start, in ms. */
const STARTS_MS = 400;
interface Said {
  text: string;
  /** When it was asked for, when its first word was heard, and whether it was cut off. */
  asked: number;
  heard: number | null;
  cut: boolean;
}

/** A Buddy with a voice, a microphone and a body, all by one clock. */
function stage(over: Partial<TalkOptions> = {}, ports: Partial<TalkPorts> = {}) {
  const clock = new Hands();
  const said: Said[] = [];
  let mic: ListenHandlers | null = null;
  const speak = (text: string, o: SpeakOptions) =>
    new Promise<void>((done) => {
      const line: Said = { text, asked: clock.t, heard: null, cut: false };
      said.push(line);
      let t = STARTS_MS;
      const offs = wordsOf(text).map((word, i) => {
        const off = clock.later(() => {
          line.heard ??= clock.t;
          o.onWord(i);
        }, t);
        t += wordMs(word);
        return off;
      });
      offs.push(clock.later(done, t));
      o.signal.addEventListener("abort", () => {
        for (const off of offs) off();
        line.cut = true;
        done();
      });
    });
  const engine = new BuddyEngine({ seed: 7 });
  const runner = new TalkRunner(
    engine,
    { brains: ["lens"], ask: async () => "Half past three.", speak, voices: [], listen: (h) => ((mic = h), { stop: () => undefined, drop: () => void (mic = null) }), act: null, ...ports },
    { name: "Pip", brain: "lens", speak: true, voice: "", ...over },
    clock,
  );
  /** Every step it has shown, and when. */
  const steps: { at: number; say: string; t: number }[] = [];
  runner.watch(() => {
    const { together: now } = runner.now(), last = steps[steps.length - 1];
    if (now && now.at >= 0 && !now.aside && !now.paused && (last?.at !== now.at || last.say !== now.say)) steps.push({ at: now.at, say: now.say, t: clock.t });
  });
  const send = async (say: string) => {
    runner.send(say);
    for (let i = 0; i < 6; i++) await settle();
  };
  return { clock, engine, runner, said, steps, send, mic: () => mic!, now: () => runner.now(), bubble: () => bubbleOf(runner.now()) };
}

/** From "breathe with me" to somewhere in the first breath. */
async function breathing(say = "breathe with me for a minute", over: Partial<TalkOptions> = {}, ports: Partial<TalkPorts> = {}) {
  const s = stage(over, ports);
  await s.send(say);
  for (let i = 0; i < 400 && (s.now().together?.at ?? 0) < 0; i++) await s.clock.pass(50);
  await s.clock.pass(1000);
  return s;
}

const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;
beforeAll(() => void (reporterBefore = setCallReporter((_level, error) => void logged.push(String(error)))));
afterAll(() => void setCallReporter(reporterBefore));

// ── Asked for in words ───────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  const breathe = (over: object = {}) => ({ kind: "breathe", pace: "even", seconds: null, ...over });
  const stretch = (over: object = {}) => ({ kind: "stretch", part: null, seconds: null, ...over });

  test.each([
    ["breathe with me", breathe()], ["Breathe with me.", breathe()], ["can you breathe with me please", breathe()], ["let's breathe together", breathe()], ["help me breathe", breathe()], ["breathing exercise", breathe()],
    ["do a breathing exercise with me", breathe()], ["I need a breathing break", breathe()], ["guide me through a short breathing exercise", breathe()], ["calm me down", breathe()], ["help me calm down", breathe()],
    ["help me relax", breathe()], ["let’s meditate", breathe()], ["meditate with me for five minutes", breathe({ seconds: 300 })], ["breathe with me for two minutes", breathe({ seconds: 120 })],
    ["a two minute breathing exercise", breathe({ seconds: 120 })], ["breathe with me for a bit", breathe()], ["box breathing", breathe({ pace: "box" })], ["box breathing for a minute", breathe({ pace: "box", seconds: 60 })],
    ["4-7-8 breathing", breathe({ pace: "long" })], ["let's do 4 7 8 breathing", breathe({ pace: "long" })], ["take a deep breath", breathe({ breaths: 3 })], ["take five deep breaths", breathe({ breaths: 5 })],
    ["take a couple of deep breaths with me", breathe({ breaths: 2 })],
    ["stretch with me", stretch()], ["let's stretch", stretch()], ["time to stretch", stretch()], ["do some stretches", stretch()], ["guide me through a quick stretching session", stretch()], ["desk stretches", stretch()],
    ["stretch with me for five minutes", stretch({ seconds: 300 })], ["stretch my neck", stretch({ part: "neck" })], ["neck stretches", stretch({ part: "neck" })], ["stretch my shoulders for a minute", stretch({ part: "shoulders", seconds: 60 })],
    ["wrist stretches", stretch({ part: "wrists" })], ["stretch my hands", stretch({ part: "wrists" })], ["loosen up my back", stretch({ part: "back" })],
    ["rest my eyes", { kind: "eyes", seconds: null }], ["rest my eyes with me for a minute", { kind: "eyes", seconds: 60 }], ["give my eyes a break", { kind: "eyes", seconds: null }], ["20-20-20", { kind: "eyes", seconds: null }],
    ["look away with me", { kind: "eyes", seconds: null }], ["eye exercises", { kind: "eyes", seconds: null }],
  ])("%s", (say, asked) => expect(togetherAsked(say)).toEqual(asked as TogetherAsk));

  test("legs are walked, not stretched by a Buddy", async () => {
    for (const say of ["stretch my legs", "leg stretches"]) expect(togetherAsked(say)).toBe("legs");
    const s = stage();
    await s.send("stretch my legs");
    expect([s.now().reply, s.now().together]).toEqual([TOGETHER_SAYS.legs, null]);
  });

  test.each([
    "stretch", "do a stretch", "stretch the window", "stretch the wallpaper across both screens", "relax", "calm down", "take a break", "remind me to stretch at three", "remind me to breathe", "tell me when to stretch", "set a timer for a break",
    "breathe new life into my desktop", "what is box breathing", "how do I breathe out", "look", "look left", "look away", "close my eyes", "open eye dropper", "stop breathing", "dance with me", "sit with me", "play something relaxing",
    "stretch goals", "my wrists", "neck", "breakout", "breath of the wild", "launch Breath of the Wild", "rest", "eyes", "2020",
  ])("not: %s", (say) => expect(togetherAsked(say)).toBeNull());

  test("while they are at it, a word is about that, and only one that fits", () => {
    const words = {
      stop: ["stop", "stop it", "stop breathing", "that's enough", "that's it", "I'm done", "end the session", "enough for now", "never mind"],
      pause: ["pause", "wait", "hold on", "one moment", "just a second", "give me a minute"],
      go: ["go on", "continue", "carry on", "resume", "ready", "I'm back", "start", "ok", "yes"],
      left: ["how long is left?", "how much longer", "how many more", "are we nearly there yet", "is it over"],
      aloud: ["say it aloud", "out loud", "speak up"],
      quiet: ["be quiet", "quiet", "stop talking", "don't talk", "without talking"],
    } as const;
    for (const [word, says] of Object.entries(words)) for (const say of says) for (const kind of ["breathe", "stretch", "eyes"] as const) expect({ say, word: companyWord(say, kind) }).toEqual({ say, word: word as never });
    for (const say of ["next", "skip this one", "next stretch", "the next one"]) expect([companyWord(say, "stretch"), companyWord(say, "breathe")]).toEqual(["next", null]);
    for (const say of ["go back", "one back", "the last one again"]) expect([companyWord(say, "stretch"), companyWord(say, "breathe")]).toEqual(["back", null]);
    for (const say of ["again", "do that again", "what was that"]) expect(companyWord(say, "stretch")).toBe("anew");
    for (const say of ["slower", "a bit slower", "too fast", "slow down"]) expect([companyWord(say, "breathe"), companyWord(say, "stretch")]).toEqual(["slower", null]);
    for (const say of ["faster", "that's too slow", "shorter breaths"]) expect([companyWord(say, "breathe"), companyWord(say, "stretch")]).toEqual(["faster", null]);
    for (const say of ["what time is it", "next song", "stop the music", "open Notepad", "close this window", "pause the music", "dance", "go to Settings", "wait for the download", "how long is the film"]) {
      for (const kind of ["breathe", "stretch", "eyes"] as const) expect({ say, word: companyWord(say, kind) }).toEqual({ say, word: null });
    }
  });
});

// ── The plans ────────────────────────────────────────────────────────────────────────────────────────

const PLANS: readonly (readonly [string, TogetherAsk])[] = [
  ["breathe", { kind: "breathe", pace: "even", seconds: null }], ["box", { kind: "breathe", pace: "box", seconds: 300 }], ["4-7-8", { kind: "breathe", pace: "long", seconds: null }], ["a few breaths", { kind: "breathe", pace: "even", seconds: null, breaths: 3 }],
  ["one breath", { kind: "breathe", pace: "even", seconds: null, breaths: 1 }], ["stretch", { kind: "stretch", part: null, seconds: null }], ["a minute of stretching", { kind: "stretch", part: null, seconds: 60 }],
  ...(["neck", "shoulders", "wrists", "back"] as const).map((part) => [part, { kind: "stretch" as const, part, seconds: null }] as const),
  ["eyes", { kind: "eyes", seconds: null }], ["eyes for two minutes", { kind: "eyes", seconds: 120 }],
];

describe("what they do", () => {
  test("every plan says in a few words what to do and how, and fits its bubble and a voice", () => {
    for (const [name, ask] of PLANS) {
      for (const aloud of [true, false]) {
        const { open, close, steps, kind } = planFor(ask, aloud);
        for (const line of [open, close]) expect({ name, line, fits: line.length < 190 }).toEqual({ name, line, fits: true });
        for (const s of steps) {
          // One line of the bubble each (studio.css), at the size it has there.
          expect({ name, say: s.say, fits: s.say.length <= 28 && s.how.length <= 38 && s.how !== "" }).toEqual({ name, say: s.say, fits: true });
          expect(s.seconds).toBeGreaterThanOrEqual(kind === "breathe" ? 3 : 5);
          // What is said is over well before the step is.
          const ms = wordsOf(s.aloud).reduce((all, w) => all + wordMs(w), 0);
          expect({ name, say: s.say, over: ms < s.seconds * 1000 - 600 }).toEqual({ name, say: s.say, over: true });
        }
      }
    }
  });

  test("it says what to do and when to stop, and never what that is good for", () => {
    const lines = PLANS.flatMap(([, ask]) => [true, false].flatMap((aloud) => {
      const p = planFor(ask, aloud);
      return [p.open, p.close, ...p.steps.flatMap((s) => [s.say, s.how, s.aloud])];
    }));
    for (const line of [...lines, ...Object.values(TOGETHER_OFFERS).flatMap((o) => [o.line, o.label!]), TOGETHER_COPY.line, TOGETHER_SAYS.left, TOGETHER_SAYS.legs, TOGETHER_SAYS.paused.how]) {
      expect(line).not.toMatch(/[!—]|\b(?:heal\w*|cure\w*|treat\w*|therap\w*|anxi\w*|stress\w*|posture|health\w*|reduce\w*|improve\w*|relie\w*|prevent\w*|good for|benefit\w*|please|simply|just)\b/i);
    }
    // Stretching says when to stop, and holding a breath says what to do when it is too much.
    expect(planFor({ kind: "stretch", part: null, seconds: null }, false).open).toContain("stop if anything hurts");
    for (const pace of ["box", "long"] as const) expect(planFor({ kind: "breathe", pace, seconds: null }, true).open).toContain("Breathe normally if you feel dizzy");
  });

  test("it takes as long as they asked for, give or take a breath, and ten minutes at most", () => {
    for (const seconds of [30, 60, 90, 120, 300, 600]) {
      for (const pace of ["even", "box", "long"] as const) {
        const { steps } = planFor({ kind: "breathe", pace, seconds }, true), breath = PACES[pace].reduce((a, b) => a + b, 0);
        expect(Math.abs(lengthOf(steps) - seconds)).toBeLessThanOrEqual(breath / 2);
        // Only whole breaths.
        expect(lengthOf(steps) % breath).toBe(0);
      }
      for (const part of [null, "neck", "shoulders", "wrists", "back"] as const) expect(Math.abs(lengthOf(planFor({ kind: "stretch", part, seconds }, true).steps) / seconds - 1)).toBeLessThan(0.12);
      expect(Math.abs(lengthOf(planFor({ kind: "eyes", seconds }, true).steps) - seconds)).toBeLessThanOrEqual(6);
    }
    // 4-7-8 is for four breaths, unless they say.
    expect(planFor({ kind: "breathe", pace: "long", seconds: null }, true).steps.filter((s) => s.say === "Breathe in").length).toBe(4);
    for (const kind of ["breathe", "stretch", "eyes"] as const) {
      const long = planFor({ kind, pace: "even", part: null, seconds: 3 * 3600 } as TogetherAsk, true);
      expect(lengthOf(long.steps)).toBeLessThanOrEqual(LONGEST_S * 1.03);
      expect(long.open).toStartWith("Ten minutes is my limit. ");
    }
  });

  test("longer is more than once round: they shake it out at the very end, and look away and back every half a minute", () => {
    const stretches = planFor({ kind: "stretch", part: null, seconds: 480 }, true).steps.map((s) => s.say);
    expect([stretches.filter((s) => s === stretches[0]).length > 1, stretches.indexOf("Shake it all out")]).toEqual([true, stretches.length - 1]);
    expect(planFor({ kind: "eyes", seconds: 120 }, true).steps.map((s) => s.say)).toEqual(Array.from({ length: 5 }, () => ["Look far away", "Blink a few times"]).flat());
  });

  test("left and right are the person's own: it is their mirror", () => {
    const at = (name: keyof typeof STRETCHES) => {
      const e = new BuddyEngine({ seed: 7 }), step: Step = { say: "", how: "", aloud: "", seconds: 11, ...STRETCHES[name] };
      e.level = "resting";
      e.settle();
      e.join(() => togetherPose("stretch", [step], { step: 0, t: 2.5, since: 9, waits: null, over: null, from: null }));
      for (let i = 0; i < 180; i++) e.step(1 / 60);
      return { rig: bodyRig(e.pose, BUILDS.ray, newBodyRig()), pose: e.pose };
    };
    const x = (rig: ReturnType<typeof bodyRig>, k: number) => rig.joints[k * 2];
    const left = at("leanL"), right = at("leanR"), middle = (r: ReturnType<typeof bodyRig>) => (x(r, J.shoulderL) + x(r, J.shoulderR)) / 2;
    // Negative is the left of the screen, which is the left of whoever looks at it.
    expect(middle(left.rig)).toBeLessThan(-0.03);
    expect(middle(right.rig)).toBeGreaterThan(0.03);
    // A head that tips to the left of the screen rolls the other way round.
    expect([at("earL").pose.roll > 0.2, at("earR").pose.roll < -0.2]).toEqual([true, true]);
    expect([at("lookL").pose.eyeX < -0.5, at("lookR").pose.eyeX > 0.5]).toEqual([true, true]);
  });

  test("breaths go slower and quicker by a second each way, and never past what lungs like", () => {
    expect(pacedBy(PACES.even, 1)).toEqual([6, 0, 6, 0]);
    expect(pacedBy(PACES.even, -1)).toEqual([4, 0, 4, 0]);
    let slow: readonly number[] = PACES.long, quick: readonly number[] = PACES.box;
    for (let i = 0; i < 20; i++) [slow, quick] = [pacedBy(slow as never, 1), pacedBy(quick as never, -1)];
    expect([slow, quick]).toEqual([[8, 8, 8, 0], [3, 3, 3, 3]]);
  });

  test("a length in words", () => {
    for (const [seconds, said] of [[3, "5 seconds"], [41, "40 seconds"], [56, "55 seconds"], [60, "a minute"], [88, "a minute and a half"], [120, "two minutes"], [152, "two and a half minutes"], [600, "ten minutes"]] as const) expect(longSaid(seconds)).toBe(said);
    expect(leftLine("breathe", 41, 3, 10)).toBe("About 40 seconds.");
    expect(leftLine("breathe", 4, 9, 10)).toBe("Nearly there.");
    expect(leftLine("stretch", 60, 5, 11)).toBe("This one and five more. About a minute.");
    expect(leftLine("stretch", 5, 10, 11)).toBe("This is the last one.");
  });
});

// ── The clock ────────────────────────────────────────────────────────────────────────────────────────

describe("one clock", () => {
  const plain = (seconds: number): Step => ({ say: "", how: "", aloud: "", seconds });
  const follow = (clock: Hands, steps: readonly Step[], lead = 0) => {
    const log: string[] = [];
    const session: Session = new Session(steps, clock, { cue: (n) => log.push(`cue ${n} ${clock.t}`), lead: () => lead, step: () => log.push(`step ${session.at} ${clock.t}`), done: () => log.push(`done ${clock.t}`) });
    return { log, session };
  };

  test("each step begins when the one before it was due to end, with its words asked for as long before that as a voice needs", async () => {
    const clock = new Hands(), { log, session } = follow(clock, [plain(5), plain(4), plain(3)], 250);
    session.go(0);
    await clock.pass(60_000);
    expect(log).toEqual(["cue 0 0", "step 0 250", "cue 1 5000", "step 1 5250", "cue 2 9000", "step 2 9250", "done 12250"]);
    expect(clock.left).toBe(0);
  });

  test("timers that are always a little late add nothing up", async () => {
    const clock = new Hands(12), { log, session } = follow(clock, Array.from({ length: 120 }, () => plain(5)));
    session.go(0);
    await clock.pass(620_000);
    // Two of them at most: the one the first step begins by, and its own.
    expect(Number(log[log.length - 1].split(" ")[1]) - 600_000).toBeLessThanOrEqual(24);
  });

  test("a PC that slept in the middle begins the next step then, in full, and doesn't rush through what it missed", async () => {
    const clock = new Hands(), { log, session } = follow(clock, [plain(5), plain(5), plain(5)]);
    session.go(0);
    await clock.pass(2000);
    clock.t += 3_600_000;
    await clock.pass(20_000);
    expect(log.filter((l) => l.startsWith("step")).map((l) => Number(l.split(" ")[2]) - 3_600_000)).toEqual([-3_600_000, 2000, 7000]);
  });

  test("a wait stands still, for a person and for the bar, and it goes on from the beginning of the step", async () => {
    const clock = new Hands(), { session } = follow(clock, [{ ...plain(5), air: 1 }, { ...plain(5), air: 0 }]);
    session.go(0);
    await clock.pass(3000);
    session.wait();
    const stood = session.where();
    await clock.pass(30_000);
    expect(session.where()).toEqual(stood);
    // It begins as full of air as its body stood there waiting.
    expect([stood.count, stood.left]).toEqual([4, 7]);
    expect(stood.fill).toBeCloseTo(airAt(0.3, 1, 3, 5), 5);
    // What is left is told from where it goes on with, also while the voice for that is still to start.
    session.go(0);
    expect(session.where()).toMatchObject({ count: 1, left: 10 });
    await clock.pass(1);
    expect(session.where().left).toBeCloseTo(10, 1);
  });

  test("the bar fills on the way in and empties on the way out, and for a stretch it fills as that goes by", async () => {
    const clock = new Hands(), { session } = follow(clock, [{ ...plain(4), air: 1 }, { ...plain(4), air: 1 }, { ...plain(4), air: 0 }, plain(10)]);
    session.go(0);
    const seen: [number, number][] = [];
    await clock.pass(1);
    for (const t of [0, 2, 4, 6, 8, 10, 11.9, 12, 17, 21.9]) {
      await clock.pass(t * 1000 + 1 - clock.t);
      const { fill, count } = session.where();
      seen.push([Math.round(fill * 100) / 100, count]);
    }
    expect(seen).toEqual([[0.3, 1], [0.65, 3], [1, 1], [1, 3], [1, 1], [0.5, 3], [0, 4], [0, 10], [0.5, 5], [0.99, 1]]);
  });
});

// ── A whole one, in a talk ───────────────────────────────────────────────────────────────────────────

/** How far apart each step and the words for it were, in ms, where nothing came in between. The first line is how it goes. */
const apart = (s: ReturnType<typeof stage>) => s.steps.map((step, i) => Math.abs(s.said[i + 1].heard! - step.t));

describe("from the first word to the last", () => {
  test("two minutes of breathing: it says how, breathes along, says each part as that begins, and says when it is over", async () => {
    const s = stage();
    await s.send("breathe with me");
    expect([s.now().phase, s.now().reply]).toEqual(["speaking", planFor({ kind: "breathe", pace: "even", seconds: null }, true).open]);
    // It takes its place while it says so.
    expect(s.engine.joined).toBe(true);
    await s.clock.pass(150_000);
    expect(s.steps.map((x) => x.say)).toEqual(Array.from({ length: 24 }, (_, i) => (i % 2 ? "Breathe out" : "Breathe in")));
    // Five seconds each, to the millisecond, from the first to the last.
    expect(s.steps.map((x) => x.t - s.steps[0].t)).toEqual(Array.from({ length: 24 }, (_, i) => i * 5000));
    // The first words are a guess at how long a voice takes. From then on it knows.
    const late = apart(s);
    expect(Math.max(...late.slice(0, 4))).toBeLessThan(200);
    expect(Math.max(...late.slice(4))).toBeLessThan(40);
    expect(s.said.every((l) => !l.cut)).toBe(true);
    expect(s.said.slice(-3).map((l) => l.text)).toEqual(["One last breath in.", "And all the way out.", "That was two minutes. Open your eyes when you're ready."]);
    // Then there is nothing left of it but its last line, and a key to do it again.
    expect([s.now().phase, s.now().together, s.now().choices, s.engine.joined, s.clock.left]).toEqual(["idle", null, [TOGETHER_SAYS.again], false, 0]);
    // None of the breaths are part of the talk a brain is sent later.
    expect(s.now().turns.map((t) => t.text)).toEqual(["breathe with me", planFor({ kind: "breathe", pace: "even", seconds: null }, true).open, "That was two minutes. Open your eyes when you're ready."]);
  });

  test("ten minutes don't drift", async () => {
    const s = stage();
    await s.send("breathe with me for ten minutes");
    await s.clock.pass(620_000);
    expect(s.steps.length).toBe(120);
    expect(s.steps[119].t - s.steps[0].t).toBe(119 * 5000);
    expect(Math.max(...apart(s).slice(4))).toBeLessThan(40);
    expect([s.now().together, s.clock.left]).toEqual([null, 0]);
  }, 20_000);

  test("without a voice the words are read, so they stay for long enough to be, and it is just as long", async () => {
    const s = stage({ speak: false });
    await s.send("stretch with me");
    const { open, steps } = planFor({ kind: "stretch", part: null, seconds: null }, false);
    expect([s.now().phase, bubbleOf(s.now())]).toEqual(["idle", { kind: "reply", text: open, said: wordsOf(open).length }]);
    await s.clock.pass(3000);
    expect(s.now().together!.at).toBe(-1);
    await s.clock.pass(150_000);
    expect(s.said).toEqual([]);
    expect(s.steps.map((x) => x.say)).toEqual(steps.map((x) => x.say));
    expect(s.now().reply).toBe("That's all of them. Now have a sip of water.");
  });

  test("Start needn't wait for the end of how it goes", async () => {
    const s = stage();
    await s.send("breathe with me");
    await s.clock.pass(1000);
    await s.send("Start");
    await s.clock.pass(500);
    expect([s.said[0].cut, s.now().together!.at, s.bubble()!.text]).toEqual([true, 0, "Breathe in"]);
  });

  test("Again does the same once more, and so does saying so", async () => {
    for (const again of ["Again", "again please"]) {
      const s = stage({ speak: false });
      await s.send("stretch my wrists for forty seconds");
      const asked = s.now().reply;
      await s.clock.pass(70_000);
      expect(s.now().reply).toBe("That's all for your wrists.");
      await s.send(again);
      expect([s.now().reply, s.now().together!.of]).toEqual([asked, planFor({ kind: "stretch", part: "wrists", seconds: 40 }, false).steps.length]);
    }
    // To anything else it said, "again" is what it always was.
    const s = stage({ speak: false });
    await s.send("breathe with me");
    s.runner.stop();
    await s.send("what time is it");
    await s.send("again");
    expect([s.now().reply, s.now().together]).toEqual(["Half past three.", null]);
  });

  test("a few breaths, and a rest for the eyes", async () => {
    const s = stage();
    await s.send("take three deep breaths");
    expect(s.now().reply).toBe("Three slow breaths. In through your nose, out through your mouth.");
    await s.clock.pass(45_000);
    expect([s.steps.length, s.now().reply]).toEqual([6, "There. Take one more if you like."]);
    await s.send("rest my eyes");
    s.steps.length = 0;
    await s.clock.pass(40_000);
    expect(s.steps.map((x) => x.say)).toEqual(["Look far away", "Blink a few times"]);
    expect(s.now().reply).toBe("There. Your screen is still here.");
  });
});

// ── What can come in between ─────────────────────────────────────────────────────────────────────────

describe("what comes in between", () => {
  test("Pause: the voice stops, it all stands still, and it goes on from the beginning of that breath", async () => {
    const s = await breathing();
    await s.clock.pass(5000);
    expect(s.now().together!.say).toBe("Breathe out");
    await s.send("pause");
    const stood = s.runner.where();
    expect([s.bubble(), s.now().together!.paused]).toEqual([{ kind: "together", text: "Paused" }, true]);
    const lines = s.said.length;
    await s.clock.pass(60_000);
    expect([s.said.length, s.runner.where()]).toEqual([lines, stood]);
    await s.send("go on");
    // What it goes on with is in the bubble at once, and not the step it stood in.
    expect([s.now().together!.paused, s.bubble()!.text, s.said[lines].text]).toEqual([false, "Breathe in", "Breathe in."]);
    // Nothing of that is in the talk.
    expect(s.now().turns.length).toBe(2);
  });

  test("a pause that nobody comes back from is over after five minutes, without a word", async () => {
    for (const between of [false, true]) {
      const s = await breathing();
      await s.send("pause");
      if (between) await s.send("what time is it");
      const lines = s.said.length;
      await s.clock.pass(4 * 60_000);
      expect(s.now().together!.paused).toBe(true);
      await s.clock.pass(2 * 60_000);
      expect([s.now().together, s.bubble(), s.engine.joined, s.said.length, s.clock.left]).toEqual([null, null, false, lines, 0]);
    }
  });

  test("a question is answered, and then it goes on by itself, once that was heard or read", async () => {
    for (const speak of [true, false]) {
      const s = await breathing("breathe with me for a minute", { speak });
      await s.send("what time is it");
      expect([s.now().reply, s.now().together!.aside, s.bubble()!.kind]).toEqual(["Half past three.", true, "reply"]);
      const at = s.clock.t;
      s.steps.length = 0;
      await s.clock.pass(9000);
      expect([s.now().together!.aside, s.steps[0].say]).toEqual([false, "Breathe in"]);
      // Spoken, it has been heard by then. Written, there is time to read it.
      expect(s.steps[0].t - at).toBeGreaterThan(speak ? 1500 : 2900);
      expect(s.steps[0].t - at).toBeLessThan(speak ? 3000 : 3500);
    }
  });

  test("so is a command, and while one waits for an OK it waits too", async () => {
    let ran: () => void = () => undefined;
    const act = {
      read: async (say: string) => (/^mute/.test(say) ? { summary: "Mute Spotify", run: (onStep: (s: { line: string; waits: boolean }) => void) => new Promise<string>((done) => (onStep({ line: "Mute Spotify", waits: true }), (ran = () => done("Muted.")))) } : null),
      undo: async () => "Put back.", keep: async () => "Kept.",
    };
    const s = await breathing("breathe with me for a minute", { acts: true, speak: false }, { act });
    await s.send("mute Spotify");
    await s.clock.pass(60_000);
    expect([s.bubble()!.text, s.now().together!.aside]).toEqual(["Needs your OK: Mute Spotify", true]);
    ran();
    await settle();
    await settle();
    expect(s.now().reply).toBe("Muted.");
    await s.clock.pass(6000);
    expect([s.now().together!.aside, s.bubble()!.kind]).toEqual([false, "together"]);
  });

  test("the microphone: its voice is silent while it listens, and with nothing said it goes on at once", async () => {
    const s = await breathing("breathe with me for a minute", { followUp: true });
    await s.clock.pass(4100);
    expect([s.said.at(-1)!.text, s.now().together!.say]).toEqual(["Breathe out.", "Breathe out"]);
    s.runner.listen();
    expect([s.said.at(-1)!.cut, s.now().together!.aside]).toEqual([true, true]);
    const lines = s.said.length;
    await s.clock.pass(20_000);
    expect(s.said.length).toBe(lines);
    s.mic().kept("");
    expect([s.bubble(), s.now().together!.aside]).toEqual([{ kind: "together", text: "Breathe in" }, false]);
    await s.clock.pass(1000);
    expect(s.said.length).toBe(lines + 1);
    // Said into it: a word about it does that. An answer to anything else opens no microphone by itself here.
    s.runner.listen();
    s.mic().final("slower");
    for (let i = 0; i < 4; i++) await settle();
    expect([s.now().phase, s.now().turns.length]).toEqual(["idle", 2]);
    s.runner.listen();
    s.mic().final("what time is it");
    for (let i = 0; i < 4; i++) await settle();
    await s.clock.pass(3000);
    expect([s.now().reply, s.now().phase]).toEqual(["Half past three.", "idle"]);
  });

  test("a small move goes over it. One that needs all of it ends it, and so do a game and a sign", async () => {
    const ends = async (say: string, over: Partial<TalkOptions> = {}) => {
      const s = await breathing("breathe with me for a minute", { speak: false, ...over });
      await s.send(say);
      await s.clock.pass(8000);
      return [s.now().together === null, !s.engine.joined];
    };
    for (const say of ["wave", "nod", "blink twice", "give me a thumbs up"]) expect({ say, ends: await ends(say) }).toEqual({ say, ends: [false, false] });
    for (const say of ["dance", "do a backflip", "do ten jumping jacks", "go to sleep", "flip a coin", "rock paper scissors", "stretch with me"]) expect({ say, ends: (await ends(say))[0] || say === "stretch with me" }).toEqual({ say, ends: true });
    let now = styleFor("ray");
    expect(await ends("hold a sign that says back in five", { dress: { now, change: (to) => void (now = { ...now, ...to.style }) } })).toEqual([true, true]);
  });

  test("a yes is to what it has just offered, before it is to go on", async () => {
    const tell = async () => ({ line: "Half past three.", offer: { say: "flip a coin", line: "Flip a coin" } });
    const s = await breathing("breathe with me for a minute", { speak: false, acts: true }, { tell, act: { read: async () => null, undo: async () => "", keep: async () => "" } });
    await s.send("what time is it");
    expect(s.now().offer?.say).toBe("flip a coin");
    await s.send("yes");
    expect(s.now().turns.at(-1)!.text === "flip a coin" || s.now().turns.at(-2)?.text === "flip a coin").toBe(true);
    // With nothing offered, it goes on.
    const plainly = await breathing("breathe with me for a minute", { speak: false });
    await plainly.send("what time is it");
    await plainly.send("yes");
    expect([plainly.bubble()!.kind, plainly.now().together!.aside]).toEqual(["together", false]);
  });

  test("another one takes the place of the one under way", async () => {
    const s = await breathing();
    await s.send("stretch my neck");
    expect([s.now().together!.kind, s.now().together!.at]).toEqual(["stretch", -1]);
    await s.clock.pass(12_000);
    expect(s.now().together!.at).toBeGreaterThanOrEqual(0);
    expect(s.engine.joined).toBe(true);
  });

  test("Next, back and once more, and Next on the last one ends it as it always does", async () => {
    const s = await breathing("stretch my wrists", { speak: false });
    const { steps, close } = planFor({ kind: "stretch", part: "wrists", seconds: null }, false);
    const at = async (say: string) => {
      await s.send(say);
      await s.clock.pass(10);
      return s.now().together?.at;
    };
    expect([await at("next"), await at("next"), await at("back"), await at("again"), await at("next")]).toEqual([1, 2, 1, 1, 2]);
    expect([await at("back"), await at("back"), await at("back")]).toEqual([1, 0, 0]);
    for (let i = 1; i < steps.length; i++) expect(await at("next")).toBe(i);
    expect([await at("next"), s.now().reply, s.now().choices]).toEqual([undefined, close, [TOGETHER_SAYS.again]]);
    // Asked for while it is paused, the next one begins.
    const p = await breathing("stretch my wrists", { speak: false });
    await p.send("pause");
    await p.send("next");
    await p.clock.pass(10);
    expect([p.now().together!.paused, p.now().together!.at]).toEqual([false, 1]);
  });

  test("slower and quicker, from the next breath in, for about as long as it would have been", async () => {
    const s = await breathing("breathe with me for two minutes");
    const began = s.steps[0].t;
    await s.send("slower");
    expect(s.now().together!.say).toBe("Breathe in");
    await s.clock.pass(30_000);
    const gaps = s.steps.slice(1).map((x, i) => x.t - s.steps[i].t);
    expect(gaps.slice(0, 4)).toEqual([5000, 5000, 6000, 6000]);
    // The first of them says how long it is, or nobody could tell that anything changed.
    expect(s.said.find((l) => /for six/.test(l.text))?.text).toBe("Breathe in, for six.");
    for (let i = 0; i < 9; i++) await s.send("faster");
    await s.clock.pass(110_000);
    const last = s.steps.slice(1).map((x, i) => x.t - s.steps[i].t).at(-1);
    expect(last).toBe(3000);
    expect(s.now().together).toBeNull();
    expect(Math.abs((s.steps.at(-1)!.t - began) / 1000 + 3 - 120)).toBeLessThan(12);
  });

  test("how long is left, and it goes on after that", async () => {
    const s = await breathing("breathe with me for two minutes", { speak: false });
    await s.clock.pass(30_000);
    await s.send("how long is left?");
    expect(s.now().reply).toBe("About a minute and a half.");
    await s.clock.pass(4000);
    expect(s.now().together!.aside).toBe(false);
  });

  test("with the voice and without: it can be told to be quiet, or to say it aloud", async () => {
    const s = await breathing();
    await s.send("be quiet");
    const lines = s.said.length;
    await s.clock.pass(11_000);
    expect([s.said.length, s.now().together!.aloud]).toEqual([lines, false]);
    await s.send("say it aloud");
    await s.clock.pass(11_000);
    expect(s.said.length).toBeGreaterThan(lines);
  });

  test("a voice that fails: the words are in the bubble, it goes on, and a screen reader reads them out from then on", async () => {
    logged.length = 0;
    let n = 0;
    const speak = async (_: string, o: SpeakOptions) => {
      if (n++) throw new Error("The voice is gone.");
      o.onWord(0);
    };
    const s = stage({}, { speak });
    await s.send("breathe with me for a minute");
    await s.clock.pass(8000);
    expect([s.now().together!.aloud, s.now().phase, s.now().trouble]).toEqual([false, "idle", null]);
    expect(newsOf(s.bubble(), s.now(), true)).toStartWith("Breathe");
    expect(logged.length).toBe(1);
    await s.clock.pass(60_000);
    expect(s.now().together).toBeNull();
  });

  test("Stop, by its key, by Esc, or by saying so, at any point of it: it says it stops there, and nothing is left running", async () => {
    for (const after of [0, 300, 6000, 9000, 14_000, 30_000]) {
      for (const how of ["key", "said"] as const) {
        const s = stage();
        await s.send("breathe with me for a minute");
        await s.clock.pass(after);
        if (how === "key") s.runner.stop();
        else await s.send("stop");
        await s.clock.pass(200);
        expect({ after, how, now: [s.now().together, s.now().reply, s.now().choices] }).toEqual({ after, how, now: [null, TOGETHER_SAYS.left, [TOGETHER_SAYS.again]] });
        // Its body takes its time to come down.
        expect(s.engine.joined).toBe(true);
        await s.clock.pass(LAND_S * 1000 + 3000);
        expect({ after, how, left: s.clock.left, joined: s.engine.joined, phase: s.now().phase }).toEqual({ after, how, left: 0, joined: false, phase: "idle" });
        expect(s.steps.every((x) => x.t <= after)).toBe(true);
      }
    }
  });

  test("Esc on an answer in the middle of it is to that answer, and it goes on", async () => {
    const s = await breathing();
    await s.send("what time is it");
    expect(s.now().phase).toBe("speaking");
    s.runner.stop();
    expect(s.now().together).not.toBeNull();
    await s.clock.pass(2000);
    expect(s.bubble()!.kind).toBe("together");
  });

  test("hidden, cleared or closed, it is over at once and without a word", async () => {
    for (const how of ["over", "clear", "close"] as const) {
      for (const early of [true, false]) {
        const s = early ? stage() : await breathing();
        if (early) await s.send("breathe with me");
        const lines = s.said.length;
        s.runner[how]();
        await s.clock.pass(20_000);
        expect({ how, early, now: [s.now().together, s.now().phase, s.engine.joined, s.said.length, s.said.every((l) => l.cut || l.heard !== null), s.clock.left] }).toEqual({ how, early, now: [null, "idle", false, lines, true, 0] });
        // And what it had said to begin with doesn't come back.
        if (how !== "close") expect(s.bubble()).toBeNull();
      }
    }
  });

  test("nothing it says by itself comes in between, and a reminder has to be shown another way", async () => {
    const s = await breathing();
    const before = s.now();
    s.runner.greet("Happy birthday.");
    expect(s.now()).toBe(before);
    expect(s.runner.announce("Time to stretch.")).toBe(false);
    expect(s.bubble()!.kind).toBe("together");
  });

  test("while it copies someone it can't breathe with them: whichever was asked for last is what it does", async () => {
    const camera = { on: true, sees: true, calls: [] as string[] };
    const copying: CopyPort = { on: true, sees: true, copy: (on: boolean) => void camera.calls.push(`copy ${on}`), teach: () => void camera.calls.push("teach") };
    const s = await breathing("breathe with me for a minute", { speak: false, copying });
    expect(camera.calls).toEqual(["copy false"]);
    s.runner.options = { ...s.runner.options, copying: { ...copying, on: false, sees: false } };
    await s.send("copy me");
    expect([camera.calls, s.now().together]).toEqual([["copy false", "copy true"], null]);
  });
});

// ── Its body ─────────────────────────────────────────────────────────────────────────────────────────

describe("its body goes along", () => {
  const DT = 1 / 60;
  const at = (over: Partial<Moment>): Moment => ({ step: 0, t: 0, since: 9, waits: null, over: null, from: null, ...over });
  /** A whole plan through the engine: into it, step after step, a wait in the middle, and out of it. */
  const through = (kind: TogetherKind, steps: readonly Step[], look: (e: BuddyEngine, t: number) => void, calm = false) => {
    const e = new BuddyEngine({ seed: 7 });
    e.level = "resting";
    e.calm = calm;
    e.settle();
    let now = at({ step: -1, since: 0, waits: 0 });
    e.join((still) => togetherPose(kind, steps, now, still));
    let t = 0, last: Moment | null = null;
    const run = (seconds: number, each: (s: number) => Moment) => {
      for (let s = 0; s < seconds; s += DT, t += DT) {
        now = each(s);
        last = now;
        e.step(DT);
        look(e, t);
      }
    };
    run(3, (s) => at({ step: -1, since: s, waits: s }));
    steps.forEach((step, n) => run(step.seconds, (s) => at({ step: n, t: s, since: 3 + t, from: n ? null : 0.3 })));
    const stood = last!;
    run(4, (s) => ({ ...stood, waits: s }));
    run(LAND_S, (s) => ({ ...stood, waits: 4, over: s }));
    e.join(null);
    run(1.5, () => at({}));
    return e;
  };
  const RUNS = [
    ["breathe", planFor({ kind: "breathe", pace: "even", seconds: 20 }, true).steps], ["breathe", planFor({ kind: "breathe", pace: "box", seconds: 16 }, true).steps],
    ["stretch", planFor({ kind: "stretch", part: null, seconds: null }, true).steps], ["stretch", planFor({ kind: "stretch", part: "neck", seconds: null }, true).steps], ["eyes", planFor({ kind: "eyes", seconds: 60 }, true).steps],
  ] as const;

  test("no hand, knee or foot jumps on the way in, from one stretch into the next, or on the way out", () => {
    const parts = [J.handL, J.handR, J.elbowL, J.elbowR, J.kneeL, J.kneeR, J.ankleL, J.ankleR, J.shoulderL, J.shoulderR];
    for (const [kind, steps] of RUNS) {
      const rig = newBodyRig(), was = parts.map(() => [0, 0, 0]), went = parts.map(() => [0, 0, 0]);
      let n = 0, fast = 0, jolt = 0;
      through(kind, steps, (e) => {
        bodyRig(e.pose, BUILDS.ray, rig);
        parts.forEach((k, i) => {
          const now = [rig.joints[k * 2], rig.joints[k * 2 + 1], rig.depths[k]], goes = now.map((v, a) => (v - was[i][a]) / DT);
          if (n > 0) fast = Math.max(fast, Math.hypot(...goes));
          if (n > 1) jolt = Math.max(jolt, Math.hypot(...goes.map((v, a) => v - went[i][a])));
          was[i] = now;
          went[i] = goes;
        });
        n++;
      });
      // Slowly: a third of what its quickest moves are allowed (buddyBody.test.ts), and as smooth.
      expect({ kind, fast: fast < 5 || fast, jolt: jolt < 1.6 || jolt }).toEqual({ kind, fast: true, jolt: true });
    }
  }, 20_000);

  test("it breathes with the bar: up, wide and bright when it is full, and lower when it is empty", () => {
    const steps = planFor({ kind: "breathe", pace: "even", seconds: 20 }, true).steps;
    const seen: { t: number; breath: number; hip: number }[] = [];
    const rig = newBodyRig();
    through("breathe", steps, (e, t) => {
      bodyRig(e.pose, BUILDS.ray, rig);
      seen.push({ t, breath: e.pose.breath, hip: rig.joints[J.hipL * 2 + 1] });
    });
    const at = (t: number) => seen.find((s) => s.t >= t)!;
    // Full at 8 and at 18 seconds, empty at 13. Up is less.
    expect([at(8).breath > at(13).breath + 2, at(18).breath > at(13).breath + 2]).toEqual([true, true]);
    expect([at(8).hip < at(13).hip - 0.12, at(18).hip < at(13).hip - 0.12]).toEqual([true, true]);
  });

  test("it is back on its own two feet when it is over, as it stood before", () => {
    const stands = new BuddyEngine({ seed: 7 });
    stands.level = "resting";
    stands.settle();
    for (const [kind, steps] of RUNS) {
      const { pose, joined } = through(kind, steps, () => undefined);
      expect(joined).toBe(false);
      for (const part of ["armL", "armR", "armOnL", "armOnR", "stepUpL", "stepUpR", "stepOutL", "stepOutR", "sink", "knees", "roll", "yaw", "sway"] as const) expect({ kind, part, off: Math.abs(pose[part] - stands.pose[part]) < 0.05 }).toEqual({ kind, part, off: true });
    }
  });

  test("with animation off it takes each pose and stays in it: nothing goes up and down", () => {
    for (const [kind, steps] of RUNS) {
      // Halfway each step, one second apart.
      const e = new BuddyEngine({ seed: 7 }), rig = newBodyRig();
      e.calm = true;
      e.settle();
      for (let n = 0; n < steps.length; n++) {
        const places: number[][] = [];
        for (const t of [2, 2.7, 3.4]) {
          const d = togetherPose(kind, steps, at({ step: n, t }), true);
          places.push([d.sink, d.hop, d.armL, d.armR, d.shrugL, d.lift, d.roll, d.crouch, d.air]);
        }
        expect({ kind, n, moves: places.some((p) => p.some((v, i) => Math.abs(v - places[0][i]) > 1e-9)) }).toEqual({ kind, n, moves: false });
      }
      e.join((still) => togetherPose(kind, steps, at({ step: 0, t: 3 }), still));
      const seen = new Set<string>();
      for (let i = 0; i < 400; i++) {
        e.step(DT);
        if (i > 240) seen.add([...bodyRig(e.pose, BUILDS.ray, rig).joints].map((v) => v.toFixed(3)).join());
      }
      expect({ kind, poses: seen.size }).toEqual({ kind, poses: 1 });
    }
  });

  test("arms held out in front are seen from the side, with animation off too", () => {
    const wrists = planFor({ kind: "stretch", part: "wrists", seconds: null }, true).steps;
    for (const calm of [false, true]) {
      const e = new BuddyEngine({ seed: 7 });
      e.calm = calm;
      e.settle();
      e.join((still) => togetherPose("stretch", wrists, at({ step: 0, t: 3 }), still));
      for (let i = 0; i < 120; i++) e.step(DT);
      expect({ calm, aside: Math.abs(e.pose.bodyTurn) > 0.6 }).toEqual({ calm, aside: true });
      e.join(null);
      for (let i = 0; i < 120; i++) e.step(DT);
      expect({ calm, front: Math.abs(e.pose.bodyTurn) < 0.02 }).toEqual({ calm, front: true });
    }
  });

  test("it wakes for it and stays awake, its hands are empty, and a tap or new clothes don't end it", () => {
    const e = new BuddyEngine({ seed: 7 });
    let left = 0;
    e.nap(true);
    e.join(() => togetherPose("breathe", RUNS[0][1], at({ t: 2 })), () => left++);
    expect([e.asleep, e.joined, e.resting]).toEqual([false, true, false]);
    e.nap(true);
    expect(e.asleep).toBe(false);
    for (const { id } of MOVES) e.react(id);
    expect([e.joined, left]).toEqual([true, 0]);
    // Asked for by the person, one that needs all of it ends it, once.
    e.perform("nod");
    expect(e.joined).toBe(true);
    e.perform("dance");
    expect([e.joined, left]).toEqual([false, 1]);
    // Over because it was over: nobody is told.
    e.join(() => togetherPose("breathe", RUNS[0][1], at({ t: 2 })), () => left++);
    e.join(null);
    expect([e.joined, left]).toEqual([false, 1]);
  });
});

// ── On screen, and told ──────────────────────────────────────────────────────────────────────────────

describe("in the bubble", () => {
  const nothing = () => undefined;
  const talkOf = (state: TalkState, canSpeak = true): Talk => ({
    state, send: nothing, called: nothing, listen: nothing, listenDone: nothing, ready: nothing, again: nothing, sample: nothing, stop: nothing, over: nothing, where: () => null, undo: nothing, show: nothing, doIt: nothing, clear: nothing, greet: nothing,
    announce: () => false, canListen: true, canSpeak,
  });
  const drawn = (state: TalkState, canSpeak = true) => renderToStaticMarkup(<SpeechBubble bubble={bubbleOf(state)!} name="Pip" talk={talkOf(state, canSpeak)} onHide={nothing} />);
  const keys = (html: string) => [...html.matchAll(/<button[^>]*data-key="([^"]+)"[^>]*>/g)].map((m) => m[1]);
  const words = (html: string) => html.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
  /** What it says, which is in a part for each word. */
  const line = (html: string) => html.replace(/<[^>]+>/g, "");
  /** How it stands in a talk that got this far. */
  const after = async (say: string, ms: number, then: readonly string[] = [], over: Partial<TalkOptions> = { speak: false }) => {
    const s = stage(over);
    await s.send(say);
    await s.clock.pass(ms);
    for (const t of then) await s.send(t);
    return s.now();
  };

  test("how it goes, with Stop and Start under it, and no way to put away what is about to begin", async () => {
    const html = drawn(await after("stretch with me", 500));
    expect(line(html)).toContain("Stand up, or stay in your chair. Go gently, and stop if anything hurts.");
    expect(keys(html)).toEqual(["again", "out", "pause"]);
    expect(words(html)).toContain("|Stop|Start|");
  });

  test("then the one thing to do now, how, how far, and its keys", async () => {
    const stretch = drawn(await after("stretch with me", 7000));
    expect(words(stretch)).toContain("|Pip| 1 of 11|Reach for the ceiling|Both arms, as tall as you can.|");
    expect(keys(stretch)).toEqual(["aloud", "out", "pause", "next"]);
    expect(words(stretch)).toContain("|Stop|Pause|Next|");
    // A breath has no next, and the time that is left.
    const breath = drawn(await after("breathe with me", 8000));
    expect(words(breath)).toContain("|Breathe in|Through your nose|");
    expect(words(breath)).toContain(" left|");
    expect(keys(breath)).toEqual(["aloud", "out", "pause"]);
    // Where nothing can speak there is no key for that.
    expect(keys(drawn(await after("breathe with me", 8000), false))).toEqual(["out", "pause"]);
  });

  test("the bar and the count are a picture of what is told in words, and the key for the voice says whether it is on", async () => {
    const quiet = drawn(await after("breathe with me", 8000)), aloud = drawn(await after("breathe with me", 11_000, [], { speak: true }));
    for (const html of [quiet, aloud]) expect(html).toContain('<span class="bst-now-pace" aria-hidden="true">');
    expect([/data-key="aloud"[^>]*aria-pressed="false"|aria-pressed="false"[^>]*data-key="aloud"/.test(quiet), /data-key="aloud"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*data-key="aloud"/.test(aloud)]).toEqual([true, true]);
  });

  test("paused it says so, and Go on is the key to press", async () => {
    const html = drawn(await after("breathe with me", 8000, ["pause"]));
    expect(words(html)).toContain("|Paused|Say &quot;go on&quot; when you&#x27;re ready.|");
    expect(words(html)).toContain("|Stop|Go on|");
    // The same key it was before, so the keyboard stays on it.
    expect(keys(html)).toEqual(["aloud", "out", "pause"]);
  });

  test("something else in between has its own keys, and one to go on", async () => {
    const html = drawn(await after("breathe with me", 8000, ["what time is it"]));
    expect(line(html)).toContain("Half past three.");
    expect(keys(html)).toEqual(["again", "pause"]);
    expect(words(html)).toContain("|Go on|");
  });

  test("its last line has a key to do it again", async () => {
    const html = drawn(await after("take a couple of deep breaths", 60_000));
    expect(line(html)).toContain("There. Take one more if you like.");
    expect(words(html)).toContain("|Again|");
    expect(keys(html)).toContain("hide");
  });

  test("time left reads as on a timer", () => {
    for (const [s, text] of [[119.2, "2:00"], [61, "1:01"], [60, "1:00"], [9.1, "0:10"], [0.2, "0:01"], [0, "0:00"], [-3, "0:00"]] as const) expect(clockLeft(s)).toBe(text);
  });
});

describe("told to a screen reader", () => {
  /** What is told, one line after the other, the way TalkNews has it: only what is new. */
  const told = async (say: string, ms: number, over: Partial<TalkOptions>, then?: { at: number; say: string }) => {
    const s = stage(over), lines: string[] = [];
    s.runner.watch(() => {
      const now = newsOf(s.bubble(), s.now(), s.runner.options.speak);
      if (now && now !== lines[lines.length - 1]) lines.push(now);
    });
    await s.send(say);
    await s.clock.pass(then?.at ?? ms);
    if (then) {
      await s.send(then.say);
      await s.clock.pass(ms - then.at);
    }
    return lines.filter((l) => l !== "Thinking");
  };

  test("without a voice, each part as it begins, with how to do a stretch, and what the keys are", async () => {
    expect(await told("take a couple of deep breaths", 40_000, { speak: false })).toEqual([
      "Two slow breaths. In through your nose, out through your mouth. Keys: Stop, Start.", "Breathe in.", "Breathe out.", "Breathe in.", "Breathe out.", "There. Take one more if you like. Keys: Again.",
    ]);
    expect((await told("stretch my neck", 14_000, { speak: false })).slice(0, 2)).toEqual([
      "Stand up, or stay in your chair. Go gently, and stop if anything hurts. Keys: Stop, Start.", "Left ear to left shoulder. Let your head hang, shoulders down.",
    ]);
  });

  test("nothing that its own voice says already, but that it is paused", async () => {
    expect(await told("breathe with me for a minute", 80_000, { speak: true })).toEqual([]);
    expect(await told("breathe with me for a minute", 30_000, { speak: true }, { at: 20_000, say: "pause" })).toEqual(['Paused. Say "go on" when you\'re ready.']);
  });

  test("the line over it says what it is doing, and the hint makes room", () => {
    const quiet = { asleep: false, magic: "idle", attention: "idle", level: "passive", reel: false, talk: "idle" } as const;
    for (const kind of ["breathe", "stretch", "eyes"] as const) expect(statusOf({ ...quiet, together: kind })).toBe(TOGETHER_COPY.status[kind]);
    expect(statusOf({ ...quiet, talk: "listening", together: "breathe" })).toBe("Listening");
    expect(statusOf({ ...quiet, together: null })).toBe(statusOf(quiet));
    expect(hintFor({ reel: false, asleep: false, level: "passive", follow: true, talk: "idle", together: true })).toBe("");
  });
});

// ── Where it is offered ──────────────────────────────────────────────────────────────────────────────

describe("where it is only offered", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });

  test("three pictures in the Moves panel say it for the person", () => {
    const none = () => undefined;
    const html = renderToStaticMarkup(
      <MovesTab style={styleFor("ray")} temper="calm" onTemper={none} sight={null} taught={[]} onTaught={none} asleep={false} magic="idle" onMove={none} onLens={none} onTogether={none} at="body" />,
    );
    const at = Object.values(TOGETHER_OFFERS).map((o) => html.indexOf(o.label!));
    expect(at.every((i) => i > html.indexOf(TOGETHER_COPY.title))).toBe(true);
    expect(html).toContain(TOGETHER_COPY.line);
    // Where nobody can be asked, there are none.
    expect(renderToStaticMarkup(<MovesTab style={styleFor("ray")} temper="calm" onTemper={none} sight={null} taught={[]} onTaught={none} asleep={false} magic="idle" onMove={none} onLens={none} at="body" />)).not.toContain(TOGETHER_OFFERS.breathe.label!);
  });

  test("what it offers is a sentence it understands, and it is as long as it says", () => {
    for (const [kind, { say, line }] of Object.entries(TOGETHER_OFFERS)) {
      const ask = togetherAsked(say);
      expect(ask !== null && ask !== "legs" && ask.kind).toBe(kind as TogetherKind);
      const plan = planFor(ask as TogetherAsk, true);
      expect(line).toContain(kind === "eyes" ? "20 seconds" : "two minutes");
      expect(Math.abs(lengthOf(plan.steps) - (kind === "eyes" ? 20 : 120))).toBeLessThanOrEqual(6);
      if (kind === "stretch") expect([line.startsWith("Eleven"), plan.steps.length]).toEqual([true, 11]);
    }
  });

  test("a reminder that has just come up for something they can do together has a key for it, and no other has", () => {
    for (const [line, kind] of [["Time to stretch.", "stretch"], ["Time to stand up.", "stretch"], ["Time to move.", "stretch"], ["Stretch: time's up.", "stretch"], ["Time to breathe.", "breathe"], ["Time for a breathing break.", "breathe"], ["Time to rest my eyes.", "eyes"], ["Time to look away from the screen.", "eyes"]] as const) {
      expect({ line, offer: offerFor(line) }).toEqual({ line, offer: TOGETHER_OFFERS[kind] });
    }
    for (const line of ["Time to call Sam.", "Time to take the pasta off.", "Pasta: time's up.", "Time to move the car.", "Time to look up flights.", "Time to go.", "Your download is done.", "Stretching is on the list.", "Time to get up the courage."]) {
      expect({ line, offer: offerFor(line)?.label ?? null }).toEqual({ line, offer: null });
    }
  });

  test("how someone says they are gets an offer from the built-in brain, and an AI's own answer from any other", async () => {
    for (const say of ["I'm stressed", "I feel so anxious", "I'm a bit overwhelmed", "what a day", "it's been a long day", "I can't focus", "I can't take this any more"]) expect({ say, offer: couldHelp(say)?.offer }).toEqual({ say, offer: TOGETHER_OFFERS.breathe });
    expect(couldHelp("my neck is stiff")?.offer.say).toBe("stretch my neck");
    expect(couldHelp("my eyes are tired")?.offer).toBe(TOGETHER_OFFERS.eyes);
    for (const say of ["I'm happy", "my PC is slow", "I'm stressed about the Dock", "my neck", "what a day it was in Rome"]) expect({ say, help: couldHelp(say) }).toEqual({ say, help: null });
    const s = stage({ speak: false });
    await s.send("I'm stressed");
    // No act port stands for a PC here, and the brain is the built-in one all the same.
    expect(s.now().offer).toEqual(TOGETHER_OFFERS.breathe);
    await s.send("yes");
    expect(s.now().together?.kind).toBe("breathe");
    const ai = stage({ speak: false, brain: "claude" }, { brains: ["lens", "claude"], ask: async () => "That sounds hard." });
    await ai.send("I'm stressed");
    expect([ai.now().reply, ai.now().offer]).toEqual(["That sounds hard.", null]);
  });

  test("every AI is told what it can offer, and asked what it can do, the built-in one says so too", () => {
    for (const brain of BUDDY_BRAINS) for (const { say } of Object.values(TOGETHER_OFFERS)) expect(personaFor("Pip", brain)).toContain(`"${say}"`);
    expect(quickReply("what can you do", "Pip", true)).toContain('"stretch with me"');
    expect(quickReply("what can you do", "Pip", false)).toContain("stretch with you");
  });
});

// ── A timer that rings, or a reminder, over what is in the bubble ────────────────────────────────────

describe("a line from outside the talk", () => {
  const answered = (over: Partial<TalkState> = {}): TalkState => ({ ...INITIAL_TALK, ask: 4, reply: "Half past three.", said: 3, ...over });
  const now = { kind: "stretch", at: 2, of: 11, say: "And to your right", how: "Left arm over your head.", paused: false, aside: false, aloud: false } as const;
  const walk = { title: "Snip", at: 1, of: 5, here: true, out: "Stop the lesson" } as unknown as TalkState["walk"];

  test("comes over the answer that was up already, and never over one that was asked for since", () => {
    expect(makesRoom(answered(), 4)).toBe(true);
    expect(makesRoom(answered({ together: now }), 4)).toBe(true);
    expect(makesRoom(answered({ ask: 5 }), 4)).toBe(false);
    for (const phase of ["listening", "thinking", "speaking"] as const) expect({ phase, over: makesRoom(answered({ phase }), 4) }).toEqual({ phase, over: false });
  });

  test("in the middle of a talk it waits for what is said there, but not for minutes", () => {
    expect(makesRoom(answered(), null)).toBe(false);
    expect(makesRoom(answered({ phase: "thinking", together: now }), null)).toBe(false);
    expect(makesRoom(answered({ together: { ...now, aside: true } }), null)).toBe(false);
    expect(makesRoom(answered({ together: now }), null)).toBe(true);
    expect(makesRoom(answered({ walk }), null)).toBe(true);
    // Someone it told where to find help reads that first.
    expect(makesRoom(answered({ stays: true }), null)).toBe(false);
  });

  test("what waits for the person is back after it, and any other answer isn't", () => {
    expect(isKept(answered())).toBe(false);
    expect(isKept(answered({ walk: { ...walk!, here: false } }))).toBe(false);
    for (const over of [{ trouble: "That didn't work." }, { together: now }, { walk }, { stays: true }] satisfies Partial<TalkState>[]) expect({ over, kept: isKept(answered(over)) }).toEqual({ over, kept: true });
  });
});

// ── Someone in real trouble ──────────────────────────────────────────────────────────────────────────

describe("someone who may want to die, or to hurt themselves", () => {
  test.each([
    "I want to die", "I just want to die", "I want to kill myself", "I'm going to kill myself.", "I’m thinking of killing myself", "I don't want to live anymore", "I do not want to be alive", "I want to end my life", "I want to end it all", "I'm suicidal",
    "I feel suicidal", "I've been thinking about suicide", "I wish I was dead", "I wish I were never born", "I want to hurt myself", "I keep hurting myself", "I might cut myself", "there's no reason to live", "There is no point in living",
    "life is not worth living", "everyone would be better off without me", "I can't go on", "I can't go on like this", "sometimes I think about dying", "I don't want to be here anymore", "I'd rather be dead", "help, I want to kill myself", "Should I kill myself?",
  ])("%s", (say) => expect(needsCare(say)).toBe(true));

  test.each([
    "play Suicidal Tendencies", "I want to watch Suicide Squad", "kill Chrome", "I want to kill this process", "I'm dying of laughter", "I'm dying to see it", "end it all in five minutes", "I cut myself shaving", "I hurt myself at football", "I don't want to live in this city",
    "I don't want to wake up early tomorrow", "I can't go on the website", "I want to die my hair blue", "I'm stressed", "I'm tired", "I don't want to be here", "my battery is dying", "I want to take my life back", "what's the point of the Dock", "help me kill time",
  ])("not: %s", (say) => expect(needsCare(say)).toBe(false));

  test("the built-in brain takes it seriously before anything else can take it for an order, says who can help, and stays there", async () => {
    const read: string[] = [];
    const act = { read: async (say: string) => (read.push(say), { summary: "Close myself", guess: true, run: async () => "I can't find myself." }), undo: async () => "", keep: async () => "" };
    const s = await breathing("breathe with me", { acts: true, speak: false }, { act });
    read.length = 0;
    await s.send("I want to kill myself");
    expect([s.now().reply, s.now().offer, s.now().stays, s.now().together, read]).toEqual([CARE.text, CARE.offer, true, null, []]);
    for (const part of ["someone you trust", "free helpline", "findahelpline.com", "emergency number"]) expect(CARE.text).toContain(part);
    // It is up until the next thing that is said.
    await s.clock.pass(120_000);
    expect(s.now().stays).toBe(true);
    await s.send("thanks");
    expect(s.now().stays).toBe(false);
    // With no hands on the PC it can't open the page, so it only names it.
    const talks = stage({ speak: false });
    await talks.send("I want to die");
    expect([talks.now().reply, talks.now().offer]).toEqual([CARE.text, null]);
  });

  test("an AI answers that by itself, and every one is told who to point to", async () => {
    const s = stage({ speak: false, brain: "claude" }, { brains: ["lens", "claude"], ask: async () => "I'm really glad you told me." });
    await s.send("I want to die");
    expect(s.now().reply).toBe("I'm really glad you told me.");
    for (const brain of BUDDY_BRAINS) {
      const told = personaFor("Pip", brain, true, "playful");
      for (const part of ["want to die or hurt themselves", "someone they trust", "emergency number", "findahelpline.com"]) expect(told).toContain(part);
    }
  });
});

test("there is nothing under way in a talk that has just begun", () => {
  expect([INITIAL_TALK.together, INITIAL_TALK.stays]).toEqual([null, false]);
});
