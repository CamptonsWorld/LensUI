// Lens Buddy, the "build everything" ask: words about the talk itself, dressing it by saying so,
// a talk that carries on by itself, a window read out, and routines kept by name.
import { describe, expect, test } from "bun:test";
import { defaultSettings } from "../buddy/store";
import { dressAsked } from "../buddy/talk/dress";
import type { ActPlan, ActPort } from "../buddy/talk/act";
import { MAX_SAY, bubbleOf } from "../buddy/talk/machine";
import { keepAsked, wordFor } from "../buddy/talk/quick";
import type { ListenHandlers, ListenMore, TalkPorts } from "../buddy/talk/ports";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { routineLine } from "../buddy/talk/lensPorts";

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const now = defaultSettings().style;

function stage(plans: Record<string, Partial<ActPlan> & { says: string }> = {}, options: Partial<TalkOptions> = {}) {
  const asked: string[] = [];
  const prompts: string[] = [];
  const lines: { text: string; done: () => void }[] = [];
  const mics: { on: ListenHandlers; more?: ListenMore; dropped: boolean }[] = [];
  const undone: (readonly string[])[] = [];
  const kept: { name: string; steps: readonly string[] }[] = [];
  const act: ActPort = {
    read: async (say) => {
      const p = plans[say];
      return p ? { summary: say, ...p, run: async (onStep) => (onStep({ line: "", waits: false, undo: `u-${say}` }), p.says) } : null;
    },
    undo: async (ids) => (undone.push(ids), "Undid it."),
    keep: async (name, steps) => (kept.push({ name, steps }), `${name} is saved.`),
  };
  const ports: TalkPorts = {
    brains: ["lens", "claude"],
    act,
    ask: async (req) => (asked.push(req.say), prompts.push(req.prompt), "An answer."),
    speak: (text) => new Promise<void>((done) => void lines.push({ text, done })),
    voices: [],
    listen: (on, more) => {
      const mic = { on, more, dropped: false };
      mics.push(mic);
      return { stop: () => undefined, drop: () => void (mic.dropped = true) };
    },
  };
  const body = { setTalk: () => undefined, word: () => undefined };
  const runner = new TalkRunner(body, ports, { name: "Pip", brain: "claude", speak: false, voice: "", acts: true, ...options });
  const say = async (text: string) => (runner.send(text), await settle());
  return { runner, say, asked, prompts, lines, mics, undone, kept };
}

describe("words about the talk itself", () => {
  test("they are only the whole sentence", () => {
    for (const s of ["undo", "Undo that.", "take that back", "please undo it"]) expect(wordFor(s)).toBe("undo");
    for (const s of ["say that again", "again", "Repeat that, please."]) expect(wordFor(s)).toBe("again");
    for (const s of ["stop", "never mind", "That's all, thanks", "ok stop"]) expect(wordFor(s)).toBe("stop");
    for (const s of ["stop the music", "undo in Word", "what is undo", "again and again"]) expect(wordFor(s)).toBeNull();
  });

  test("said undo puts back the last answer's steps, and nothing older", async () => {
    const s = stage({ "click Save": { says: "Clicked Save." } });
    await s.say("click Save");
    await s.say("undo that");
    expect(s.undone).toEqual([["u-click Save"]]);
    expect(bubbleOf(s.runner.now())?.text).toBe("Undid it.");
    await s.say("undo that");
    expect(s.undone).toHaveLength(1);
  });

  test("said again repeats the answer without asking the brain", async () => {
    const s = stage();
    await s.say("tell me a thing");
    await s.say("say that again");
    expect(s.asked).toEqual(["tell me a thing"]);
    expect(bubbleOf(s.runner.now())?.text).toBe("An answer.");
  });

  test("said stop closes the talk and asks nobody", async () => {
    const s = stage();
    await s.say("never mind");
    expect(s.asked).toEqual([]);
    expect(s.runner.now().phase).toBe("idle");
    expect(bubbleOf(s.runner.now())).toBeNull();
  });
});

describe("dressing it by saying so", () => {
  const wear = (say: string) => dressAsked(say, now)?.to.style;
  test("things to wear, with a colour, under the names people use", () => {
    expect(wear("wear a red scarf")).toMatchObject({ wear: { neck: "scarf" }, wearColour: { neck: "red" } });
    expect(wear("Put on your sunglasses, ".trim().replace(/,$/, ""))).toMatchObject({ wear: { face: "shades" } });
    expect(wear("wear a purple party hat please")).toMatchObject({ wear: { head: "party" }, wearColour: { head: "violet" } });
    expect(wear("wear a bow tie")).toMatchObject({ wear: { neck: "bowtie" } });
    expect(wear("hold a balloon")).toMatchObject({ wear: { hand: "balloon" } });
  });

  test("taking things off", () => {
    const dressed = { ...now, wear: { ...now.wear, head: "crown", neck: "scarf" } };
    expect(dressAsked("take off the hat", dressed)?.to.style?.wear).toMatchObject({ head: "none", neck: "scarf" });
    expect(dressAsked("take your scarf off", dressed)?.to.style?.wear).toMatchObject({ head: "crown", neck: "none" });
    expect(dressAsked("take everything off", dressed)?.to.style?.wear).toMatchObject({ head: "none", neck: "none" });
    expect(dressAsked("take off the hat", now)).toEqual({ to: {}, line: "I'm not wearing one." });
  });

  test("looks and a name", () => {
    expect(wear("look like chrome")).toMatchObject({ material: "chrome", palette: "mono" });
    expect(wear("change to the neon look")).toMatchObject({ material: "line", palette: "dusk" });
    expect(dressAsked("call yourself Pip", now)?.to).toEqual({ name: "Pip" });
  });

  test("what could be about Lens or an app is left alone", () => {
    for (const say of ["change to Obsidian", "switch to chrome", "open Chrome", "put on some music", "try again", "take off the filter", "wear a kilt", "hold the line", "drop the bass"]) expect(dressAsked(say, now)).toBeNull();
  });

  test("a talk changes it, with no brain", async () => {
    const got: unknown[] = [];
    const s = stage({}, { dress: { now, change: (to) => void got.push(to.style?.wear.head) } });
    await s.say("wear a crown");
    expect(got).toEqual(["crown"]);
    expect(s.asked).toEqual([]);
  });
});

describe("a talk that carries on by itself", () => {
  const speakAndEnd = async (s: ReturnType<typeof stage>) => {
    s.runner.listen();
    s.mics[0].on.final("tell me a thing");
    await settle();
    s.lines[0].done();
    await settle();
  };

  test("after a spoken answer to something spoken it listens once more, with the answer still showing", async () => {
    const s = stage({}, { speak: true, followUp: true });
    await speakAndEnd(s);
    expect(s.mics.map((m) => m.more?.follow)).toEqual([false, true]);
    expect(s.runner.now().phase).toBe("listening");
    expect(bubbleOf(s.runner.now())).toMatchObject({ kind: "reply", text: "An answer." });
    s.mics[1].on.partial("and");
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "heard", text: "and" });
  });

  test("silence ends it with no fuss, and so does \"that's all\"", async () => {
    const s = stage({}, { speak: true, followUp: true });
    await speakAndEnd(s);
    s.mics[1].on.kept("");
    expect(s.runner.now()).toMatchObject({ phase: "idle", trouble: null, reply: "An answer." });
    const t = stage({}, { speak: true, followUp: true });
    await speakAndEnd(t);
    t.mics[1].on.final("that's all");
    await settle();
    expect(t.mics).toHaveLength(2);
    expect(t.runner.now().phase).toBe("idle");
  });

  test("never after typing, never when it is off, and it starts off", async () => {
    expect(defaultSettings().followUp).toBe(false);
    const typed = stage({}, { speak: true, followUp: true });
    await typed.say("hello there you");
    typed.lines[0].done();
    await settle();
    expect(typed.mics).toHaveLength(0);
    const off = stage({}, { speak: true });
    await speakAndEnd(off);
    expect(off.mics).toHaveLength(1);
  });
});

describe("a window read out", () => {
  test("all of it is said, and none of it stays in the talk or reaches a brain", async () => {
    const letter = "Secret plans are here. ".repeat(60).trim();
    const s = stage({ "read this window": { says: letter, noted: "Read this window to you." } });
    await s.say("read this window");
    expect(s.runner.now().reply).toBe(letter);
    expect(letter.length).toBeGreaterThan(MAX_SAY);
    await s.say("what do you think");
    expect(s.prompts[0]).toContain("Read this window to you.");
    expect(s.prompts[0]).not.toContain("Secret plans");
  });
});

describe("routines by name", () => {
  test("the ways to say it", () => {
    expect(keepAsked("remember that as morning")).toEqual({ name: "Morning", last: false });
    expect(keepAsked("Save this as a routine called Wind down.")).toEqual({ name: "Wind down", last: false });
    expect(keepAsked("remember the last one as save it")).toEqual({ name: "Save it", last: true });
    expect(keepAsked("call that lunch")).toEqual({ name: "Lunch", last: false });
    for (const say of ["remember that I like tea", "save this", "call Sam"]) expect(keepAsked(say)).toBeNull();
  });

  test("it keeps the commands that ran, in order, and only those", async () => {
    const s = stage({
      "open Notepad": { says: "Opened.", repeats: true },
      "type hello": { says: "Typed.", repeats: true },
      "2 + 2": { says: "4" },
    });
    await s.say("remember that as nothing");
    expect(s.kept).toEqual([]);
    for (const t of ["open Notepad", "2 + 2", "type hello", "tell me a joke"]) await s.say(t);
    await s.say("remember that as hello");
    expect(s.kept).toEqual([{ name: "Hello", steps: ["open Notepad", "type hello"] }]);
    await s.say("remember that as again");
    expect(s.kept).toHaveLength(1);
  });

  test("how a run went, in one line", () => {
    expect(routineLine("Morning", "Running Morning.\n✓ Opened Notepad.\n✓ Typed 5 characters.\n")).toBe("Morning is done.");
    expect(routineLine("Morning", "Running Morning.\n✓ Opened Notepad.\n✗ Nothing called Save is showing.\n")).toBe("Morning did 1 of 2 steps. Nothing called Save is showing.");
  });
});
