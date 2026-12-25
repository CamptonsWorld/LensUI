// Lens Buddy, talking (src/buddy/talk, docs/plans/lens-buddy.md): the talk as a state machine, the
// runner that joins it to a brain, a voice and a microphone, who the Buddy is when it answers, how
// each brain is reached, and the two places a talk runs: inside Lens (Lens Magic and Lens Voice,
// mocked here) and the browser preview (its stand-ins). No model, no sound and no window are used.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";

// ── Lens Core, mocked ──────────────────────────────────────────────────────────────────────────
// A call that no test has scripted fails the way it does with no Lens behind the page.
type Handler = (e: { payload: unknown }) => void;
const core = {
  calls: [] as { cmd: string; args?: Record<string, unknown> }[],
  answer: {} as Record<string, (args?: Record<string, unknown>) => unknown>,
};
const bus = new Map<string, Set<Handler>>();
/** The window a listener is for. One with none hears what was sent to any window, as in Tauri. */
const forWindow = new WeakMap<Handler, string>();
mock.module("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args?: Record<string, unknown>) => {
    core.calls.push(args === undefined ? { cmd } : { cmd, args });
    const answer = core.answer[cmd];
    if (!answer) throw new Error("no backend");
    return answer(args);
  },
  transformCallback: () => 0,
  convertFileSrc: (p: string) => p,
  isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({
  listen: async (name: string, handler: Handler, options?: { target?: string }) => {
    if (options?.target) forWindow.set(handler, options.target);
    let set = bus.get(name);
    if (!set) bus.set(name, (set = new Set()));
    set.add(handler);
    return () => void set.delete(handler);
  },
  emit: async () => {},
  emitTo: async () => {},
}));

import { AI_EVENTS } from "../ai/contract";
import { BRAIN_COPY, BRAIN_ROUTE, BUDDY_BRAINS, brainAi, brainFor, type BuddyBrain } from "../buddy/talk/brains";
import { SPEECH_WAIT_MS, lensTalkPorts } from "../buddy/talk/lensPorts";
import {
  INITIAL_TALK, MAX_SAY, MAX_TURNS, bubbleOf, reduceTalk, tidyReply, wordAt, wordMs, wordsOf, type TalkEvent, type TalkState,
} from "../buddy/talk/machine";
import { TURNS_SENT, personaFor, promptFor } from "../buddy/talk/persona";
import { CLAUDE_CODE_INSTALL, PLAN_COPY, PlanWatch, planReady, planStep, readPlan, type PlanState } from "../buddy/talk/plan";
import { lensPlanPort } from "../buddy/talk/planPort";
import type { AskRequest, ListenHandlers, SpeakOptions, TalkPorts } from "../buddy/talk/ports";
import { TalkRunner, troubleLine, type TalkOptions } from "../buddy/talk/runner";
import type { TalkPhase } from "../buddy/types";
import { planReady as chatPlanReady } from "../browser/brain";
import { engineOf, engineRequest } from "../browser/hookups";
import { PROVIDER } from "../chat/agents";
import { AI_NAMES, type AgentAi } from "../chat/model";
import { setCallReporter } from "../failsafe/calls";
import { VOICE_EVENTS } from "../voice/contract";
import { estimateWordMs } from "../voice/convoState";
import {
  CLAUDE_GONE, NO_CAPABILITIES, PLAN_NOT_HERE, PREVIEW_BRAIN_LINES, PREVIEW_VOICES, claudeLine, micLine, previewTalkPorts, stockReply,
  type Capabilities, type Dictation, type Sample, type Tts,
} from "../../tools/parity/buddy/previewPorts";
import { readFileSync } from "node:fs";
import { seeded } from "../buddy/spring";

// ── A clock the tests hold, in place of the window's timers ────────────────────────────────────
/** Lets every promise that is ready run. */
const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const clock = {
  now: 0,
  seq: 0,
  timers: [] as { id: number; at: number; fn: () => void }[],
  setTimeout(fn: () => void, ms = 0): number {
    const id = ++clock.seq;
    clock.timers.push({ id, at: clock.now + ms, fn });
    return id;
  },
  clearTimeout(id?: number): void {
    clock.timers = clock.timers.filter((t) => t.id !== id);
  },
  /** Lets `ms` pass: every timer due in that time runs, in order. */
  async pass(ms: number): Promise<void> {
    const end = clock.now + ms;
    for (;;) {
      const due = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      clock.timers = clock.timers.filter((t) => t !== due);
      clock.now = due.at;
      due.fn();
      await settle();
    }
    clock.now = end;
  },
};

const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
/** What the Buddy logged when something failed, in place of Lens's session log. */
const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;

beforeAll(() => {
  g.window = { setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, __TAURI_INTERNALS__: { metadata: { currentWindow: { label: "buddy" } } } };
  reporterBefore = setCallReporter((_level, error) => void logged.push(String(error)));
});
afterAll(() => {
  if (windowBefore) Object.defineProperty(globalThis, "window", windowBefore);
  else delete g.window;
  setCallReporter(reporterBefore);
});
afterEach(() => {
  core.calls.length = 0;
  core.answer = {};
  bus.clear();
  clock.timers = [];
  logged.length = 0;
});

const fire = (name: string, payload: unknown, to = "buddy") => {
  for (const h of [...(bus.get(name) ?? [])]) if ((forWindow.get(h) ?? to) === to) h({ payload });
};
const listeners = () => [...bus.values()].reduce((n, set) => n + set.size, 0);
const run = (events: readonly TalkEvent[], from: TalkState = INITIAL_TALK) => events.reduce(reduceTalk, from);
const PHASES: readonly TalkPhase[] = ["idle", "listening", "thinking", "speaking"];

// ── The talk, as a machine ─────────────────────────────────────────────────────────────────────

describe("a talk, step by step", () => {
  test("it starts with nobody talking and nothing to show", () => {
    expect(INITIAL_TALK).toEqual({ phase: "idle", turns: [], heard: "", reply: "", said: 0, trouble: null, ask: 0, doing: "", waits: false, undo: [], show: null, offer: null, choices: [], known: false, walk: null, together: null, stays: false, ring: null, learned: null, served: false, beside: null });
    expect(Object.isFrozen(INITIAL_TALK)).toBe(true);
    expect(bubbleOf(INITIAL_TALK)).toBeNull();
  });

  test("typed: said, thought about, answered and shown", () => {
    let s = reduceTalk(INITIAL_TALK, { kind: "say", text: "  What's   the weather?  ", ask: 1 });
    expect(s).toMatchObject({ phase: "thinking", turns: [{ from: "you", text: "What's the weather?" }], reply: "", ask: 1 });
    expect(bubbleOf(s)).toEqual({ kind: "thinking", text: "" });
    s = reduceTalk(s, { kind: "delta", ask: 1, text: "I can't" });
    expect(bubbleOf(s)).toEqual({ kind: "thinking", text: "I can't" });
    s = reduceTalk(s, { kind: "answered", ask: 1, text: "I can't see outside. Sorry.", aloud: false });
    expect(s.phase).toBe("idle");
    expect(s.turns).toEqual([{ from: "you", text: "What's the weather?" }, { from: "buddy", text: "I can't see outside. Sorry." }]);
    // Not spoken: every word is already "said", so the bubble shows them all.
    expect(bubbleOf(s)).toEqual({ kind: "reply", text: "I can't see outside. Sorry.", said: 5 });
  });

  test("aloud: words are counted as they are said, never backwards and never past the end", () => {
    let s = run([{ kind: "say", text: "Hi", ask: 1 }, { kind: "answered", ask: 1, text: "Hello there, friend.", aloud: true }]);
    expect(s).toMatchObject({ phase: "speaking", reply: "Hello there, friend.", said: 0 });
    s = reduceTalk(s, { kind: "word", index: 0 });
    expect(s.said).toBe(1);
    s = reduceTalk(s, { kind: "word", index: 2 });
    expect(s.said).toBe(3);
    // A word reported late does not take words back.
    const same = reduceTalk(s, { kind: "word", index: 1 });
    expect(same).toBe(s);
    // A voice that counts differently can't run past the end, and a count that is no number is ignored.
    expect(reduceTalk(s, { kind: "word", index: 40 }).said).toBe(3);
    expect(reduceTalk(s, { kind: "word", index: Number.NaN })).toBe(s);
    expect(reduceTalk(s, { kind: "word", index: -1 })).toBe(s);
    s = reduceTalk({ ...s, said: 1 }, { kind: "spoken" });
    expect(s).toMatchObject({ phase: "idle", said: 3 });
    // Words only count while it is speaking.
    expect(reduceTalk(s, { kind: "word", index: 0 })).toBe(s);
    expect(reduceTalk(s, { kind: "spoken" })).toBe(s);
  });

  test("an answer to an earlier question is never taken for the one being asked", () => {
    const s = run([{ kind: "say", text: "First", ask: 1 }, { kind: "say", text: "Second", ask: 2 }]);
    expect(s.turns.map((t) => t.text)).toEqual(["First", "Second"]);
    expect(reduceTalk(s, { kind: "delta", ask: 1, text: "late" })).toBe(s);
    expect(reduceTalk(s, { kind: "answered", ask: 1, text: "late", aloud: true })).toBe(s);
    expect(reduceTalk(s, { kind: "failed", ask: 1, line: "late" })).toBe(s);
    expect(reduceTalk(s, { kind: "answered", ask: 2, text: "On time.", aloud: false }).turns).toHaveLength(3);
  });

  test("stopped while thinking: the question stays and the half answer goes", () => {
    const thinking = run([{ kind: "say", text: "Tell me a long story", ask: 1 }, { kind: "delta", ask: 1, text: "Once upon" }]);
    const s = reduceTalk(thinking, { kind: "stop" });
    expect(s).toMatchObject({ phase: "idle", reply: "", said: 0, trouble: null });
    expect(s.turns).toEqual([{ from: "you", text: "Tell me a long story" }]);
    expect(bubbleOf(s)).toBeNull();
    // The answer that was on its way is not shown when it lands.
    expect(reduceTalk(s, { kind: "answered", ask: 1, text: "Once upon a time.", aloud: false })).toBe(s);
    expect(reduceTalk(s, { kind: "delta", ask: 1, text: "Once upon a" })).toBe(s);
  });

  test("stopped while speaking: the whole answer stays to read", () => {
    const speaking = run([{ kind: "say", text: "Hi", ask: 1 }, { kind: "answered", ask: 1, text: "Hello there, friend.", aloud: true }, { kind: "word", index: 0 }]);
    const s = reduceTalk(speaking, { kind: "stop" });
    expect(s).toMatchObject({ phase: "idle", reply: "Hello there, friend.", said: 3 });
    expect(s.turns).toHaveLength(2);
    // Nothing to stop: nothing changes.
    expect(reduceTalk(s, { kind: "stop" })).toBe(s);
    expect(reduceTalk(INITIAL_TALK, { kind: "stop" })).toBe(INITIAL_TALK);
  });

  test("listening: what is heard replaces the last guess, and closing with nothing asks nothing", () => {
    let s = reduceTalk(INITIAL_TALK, { kind: "listen" });
    expect(s).toMatchObject({ phase: "listening", heard: "", ask: 1 });
    expect(bubbleOf(s)).toEqual({ kind: "heard", text: "" });
    s = reduceTalk(s, { kind: "heard", text: "what is" });
    s = reduceTalk(s, { kind: "heard", text: "what   is the time" });
    expect(bubbleOf(s)).toEqual({ kind: "heard", text: "what is the time" });
    const closed = reduceTalk(s, { kind: "unheard" });
    expect(closed).toMatchObject({ phase: "idle", heard: "", trouble: null, turns: [] });
    expect(bubbleOf(closed)).toBeNull();
    // Closed because it could not be used: one plain line says so.
    const failed = reduceTalk(s, { kind: "unheard", trouble: "The microphone couldn't be used just now. Type to it." });
    expect(bubbleOf(failed)).toEqual({ kind: "trouble", text: "The microphone couldn't be used just now. Type to it." });
    // Words only count while it is listening.
    expect(reduceTalk(closed, { kind: "heard", text: "late" })).toBe(closed);
    expect(reduceTalk(closed, { kind: "unheard" })).toBe(closed);
    // What was heard is sent like anything typed. Silence asks nothing.
    expect(reduceTalk(s, { kind: "say", text: "what is the time", ask: 2 })).toMatchObject({ phase: "thinking", heard: "", turns: [{ from: "you", text: "what is the time" }] });
    expect(reduceTalk(s, { kind: "say", text: "   ", ask: 2 })).toMatchObject({ phase: "idle", heard: "", turns: [] });
    expect(reduceTalk(INITIAL_TALK, { kind: "say", text: "  ", ask: 2 })).toBe(INITIAL_TALK);
  });

  test("opening the microphone drops an answer that was on its way", () => {
    const thinking = reduceTalk(INITIAL_TALK, { kind: "say", text: "Hi", ask: 1 });
    const s = reduceTalk(thinking, { kind: "listen" });
    expect(s.phase).toBe("listening");
    expect(reduceTalk(s, { kind: "answered", ask: 1, text: "Hello.", aloud: true })).toBe(s);
    expect(reduceTalk(s, { kind: "failed", ask: 1, line: "It broke." })).toBe(s);
  });

  test("when something goes wrong one plain line says so, until the next thing is said", () => {
    const failed = run([{ kind: "say", text: "Hi", ask: 1 }, { kind: "delta", ask: 1, text: "He" }, { kind: "failed", ask: 1, line: "Add a Claude key in Settings, Lens Magic." }]);
    expect(failed).toMatchObject({ phase: "idle", reply: "", said: 0, trouble: "Add a Claude key in Settings, Lens Magic." });
    expect(bubbleOf(failed)).toEqual({ kind: "trouble", text: "Add a Claude key in Settings, Lens Magic." });
    // The question got no answer, so it leaves the talk: it is handed back to be asked again.
    expect(failed.turns).toEqual([]);
    expect(reduceTalk(failed, { kind: "say", text: "Again", ask: 2 }).trouble).toBeNull();
    expect(reduceTalk(failed, { kind: "listen" }).trouble).toBeNull();
    // Only the unanswered question goes. What was said and answered before it stays.
    const later = run([
      { kind: "say", text: "Hi", ask: 1 },
      { kind: "answered", ask: 1, text: "Hello.", aloud: false },
      { kind: "say", text: "And now?", ask: 2 },
      { kind: "failed", ask: 2, line: "It broke." },
    ]);
    expect(later.turns).toEqual([{ from: "you", text: "Hi" }, { from: "buddy", text: "Hello." }]);
  });

  test("an answer with nothing in it is said plainly, and is not kept as a turn", () => {
    const s = run([{ kind: "say", text: "Hi", ask: 1 }, { kind: "answered", ask: 1, text: "   ", aloud: true }]);
    expect(s).toMatchObject({ phase: "idle", reply: "", trouble: "It had nothing to say. Try asking another way." });
    expect(s.turns).toHaveLength(1);
  });

  test("the last answer can be said again, and only when there is one and nothing else is going on", () => {
    const answered = run([{ kind: "say", text: "Hi", ask: 1 }, { kind: "answered", ask: 1, text: "Hello there.", aloud: false }]);
    const again = reduceTalk(answered, { kind: "again" });
    expect(again).toMatchObject({ phase: "speaking", reply: "Hello there.", said: 0, ask: 2 });
    // It is not said twice into the talk.
    expect(again.turns).toBe(answered.turns);
    expect(reduceTalk(INITIAL_TALK, { kind: "again" })).toBe(INITIAL_TALK);
    expect(reduceTalk(again, { kind: "again" })).toBe(again);
    const failed = run([{ kind: "say", text: "Hi", ask: 3 }, { kind: "failed", ask: 3, line: "No." }], answered);
    expect(reduceTalk(failed, { kind: "again" })).toBe(failed);
    const thinking = reduceTalk(answered, { kind: "say", text: "More", ask: 3 });
    expect(reduceTalk(thinking, { kind: "again" })).toBe(thinking);
  });

  test("forgetting the talk starts over, and a late answer does not bring it back", () => {
    const thinking = run([
      { kind: "say", text: "Hi", ask: 1 }, { kind: "answered", ask: 1, text: "Hello.", aloud: false }, { kind: "say", text: "More", ask: 2 },
    ]);
    const s = reduceTalk(thinking, { kind: "clear" });
    expect(s).toEqual({ ...INITIAL_TALK, ask: 3 });
    expect(reduceTalk(s, { kind: "answered", ask: 2, text: "Late.", aloud: false })).toBe(s);
  });

  test("only so much is kept: the last turns of the talk, and a short thing said", () => {
    let s = INITIAL_TALK;
    for (let i = 1; i <= 20; i++) {
      s = run([{ kind: "say", text: `Question ${i}`, ask: i }, { kind: "answered", ask: i, text: `Answer ${i}.`, aloud: false }], s);
    }
    expect(s.turns).toHaveLength(MAX_TURNS);
    expect(s.turns[0]).toEqual({ from: "you", text: "Question 9" });
    expect(s.turns[MAX_TURNS - 1]).toEqual({ from: "buddy", text: "Answer 20." });
    const long = reduceTalk(INITIAL_TALK, { kind: "say", text: "word ".repeat(400), ask: 1 });
    expect(long.turns[0].text.length).toBeLessThanOrEqual(MAX_SAY);
    const heard = run([{ kind: "listen" }, { kind: "heard", text: "word ".repeat(400) }]);
    expect(heard.heard.length).toBeLessThanOrEqual(MAX_SAY);
  });

  test("the bubble shows whose words they are", () => {
    expect(bubbleOf({ ...INITIAL_TALK, phase: "listening", heard: "hello" })).toEqual({ kind: "heard", text: "hello" });
    expect(bubbleOf({ ...INITIAL_TALK, phase: "thinking", reply: "Hel" })).toEqual({ kind: "thinking", text: "Hel" });
    expect(bubbleOf({ ...INITIAL_TALK, phase: "speaking", reply: "Hello there.", said: 1 })).toEqual({ kind: "reply", text: "Hello there.", said: 1 });
    expect(bubbleOf({ ...INITIAL_TALK, reply: "Hello there.", said: 2 })).toEqual({ kind: "reply", text: "Hello there.", said: 2 });
    // Trouble is shown before an older answer.
    expect(bubbleOf({ ...INITIAL_TALK, reply: "Hello.", trouble: "No." })).toEqual({ kind: "trouble", text: "No." });
  });

  test("ten thousand things in any order never leave the talk in a state that can't be shown", () => {
    const rnd = seeded(20261209);
    const pick = <T,>(of: readonly T[]): T => of[Math.floor(rnd() * of.length)];
    const texts = ["", "  ", "Hi", "Tell me more, please.", "One two three four five six.", "word ".repeat(300)];
    let s = INITIAL_TALK;
    let ticket = 0;
    for (let i = 0; i < 10_000; i++) {
      // Now and then the answer is for the ask before, as a slow brain's would be.
      const ask = rnd() < 0.8 ? s.ask : s.ask - 1;
      const events: TalkEvent[] = [
        { kind: "listen" }, { kind: "heard", text: pick(texts) }, { kind: "unheard" }, { kind: "unheard", trouble: "No microphone." },
        { kind: "say", text: pick(texts), ask: (ticket = Math.max(ticket, s.ask) + 1) }, { kind: "delta", ask, text: pick(texts) },
        { kind: "answered", ask, text: pick(texts).slice(0, MAX_SAY), aloud: rnd() < 0.5 }, { kind: "failed", ask, line: "It broke." },
        { kind: "word", index: Math.floor(rnd() * 12) - 2 }, { kind: "spoken" }, { kind: "again" }, { kind: "stop" }, { kind: "clear" },
      ];
      const before = s;
      s = reduceTalk(s, pick(events));
      expect(PHASES).toContain(s.phase);
      expect(s.ask).toBeGreaterThanOrEqual(before.ask);
      expect(s.turns.length).toBeLessThanOrEqual(MAX_TURNS);
      for (const t of s.turns) {
        expect(t.text.length).toBeGreaterThan(0);
        expect(t.text.length).toBeLessThanOrEqual(MAX_SAY);
      }
      const all = wordsOf(s.reply).length;
      expect(s.said).toBeGreaterThanOrEqual(0);
      expect(s.said).toBeLessThanOrEqual(all);
      if (s.phase !== "listening") expect(s.heard).toBe("");
      if (s.phase === "listening") expect({ reply: s.reply, said: s.said }).toEqual({ reply: "", said: 0 });
      if (s.phase === "thinking") expect(s.said).toBe(0);
      if (s.phase === "speaking") expect(all).toBeGreaterThan(0);
      if (s.trouble !== null) expect(s.phase).toBe("idle");
      // A bubble can always be made, and a spoken one never claims more words than it has.
      const b = bubbleOf(s);
      if (b?.kind === "reply") expect(b.said).toBeLessThanOrEqual(wordsOf(b.text).length);
    }
  });
});

describe("an answer, made fit for a small bubble and a voice", () => {
  test("marks, bullets, headings, links and code are taken out, and it is one paragraph", () => {
    expect(tidyReply("**Hello** there, `friend`.")).toBe("Hello there, friend.");
    expect(tidyReply("# A heading\n\nSome *words* here.\n\n- one\n- two\n* three")).toBe("A heading Some words here. one two three");
    expect(tidyReply("Two things:\n1. Wave\n2) Dance")).toBe("Two things: Wave Dance");
    // A number that only looks like a list mark is part of the answer.
    expect(tidyReply("2026. At least I think so.")).toBe("2026. At least I think so.");
    expect(tidyReply("42.")).toBe("42.");
    expect(tidyReply("See [the Guide](https://example.test/guide) for more.")).toBe("See the Guide for more.");
    expect(tidyReply("Like this:\n```js\nconst a = 1;\n```\nDone.")).toBe("Like this: Done.");
    // Code still being written is not shown half-made.
    expect(tidyReply("Like this:\n```js\nconst a")).toBe("Like this:");
    expect(tidyReply("  spaced \n\n out\ttext  ")).toBe("spaced out text");
    expect(tidyReply("~~gone~~ and __kept__ and _this_ too")).toBe("gone and kept and this too");
    expect(tidyReply("")).toBe("");
  });

  test("an underscore inside a word is part of the word", () => {
    expect(tidyReply("Open the file my_notes_2026.txt, _then_ read it.")).toBe("Open the file my_notes_2026.txt, then read it.");
    expect(tidyReply("_underlined at the start_ and the_end_")).toBe("underlined at the start and the_end");
  });

  test("a brain that answers the way the talk was written down has its own name taken off", () => {
    expect(tidyReply("Pip: Hello there.", "Pip")).toBe("Hello there.");
    expect(tidyReply("**pip:** Hello there.", "Pip")).toBe("Hello there.");
    // Only its own name, only at the start, and only when asked.
    expect(tidyReply("Person: Hello there.", "Pip")).toBe("Person: Hello there.");
    expect(tidyReply("I told Pip: hello.", "Pip")).toBe("I told Pip: hello.");
    expect(tidyReply("Pip: Hello there.")).toBe("Pip: Hello there.");
    expect(tidyReply("Pip: Hello there.", "  ")).toBe("Pip: Hello there.");
  });

  test("a long answer is cut at the end of a sentence, never mid-word, and never over the limit", () => {
    const sentence = "This is one plain sentence of the answer. ";
    const long = tidyReply(sentence.repeat(40));
    expect(long.length).toBeLessThanOrEqual(MAX_SAY);
    expect(long.endsWith("answer.")).toBe(true);
    // No sentence end to cut at: the last whole word, and a mark that says there was more.
    const run = tidyReply("word ".repeat(400));
    expect(run.length).toBeLessThanOrEqual(MAX_SAY);
    expect(run.endsWith("word…")).toBe(true);
    // Not even a space to cut at.
    const solid = tidyReply("x".repeat(900));
    expect(solid).toBe(`${"x".repeat(MAX_SAY - 1)}…`);
    // Short answers are left whole.
    expect(tidyReply("Short. And sweet.")).toBe("Short. And sweet.");
  });

  test("tidying twice changes nothing more", () => {
    const rnd = seeded(7);
    const bits = ["**bold** ", "_em_ ", "`code` ", "- item\n", "# head\n", "[link](https://example.test) ", "plain words. ", "snake_case ", "Pip: ", "\n\n", "? ", "! "];
    for (let i = 0; i < 300; i++) {
      let text = "";
      const n = 1 + Math.floor(rnd() * 60);
      for (let k = 0; k < n; k++) text += bits[Math.floor(rnd() * bits.length)];
      const once = tidyReply(text, "Pip");
      expect(once.length).toBeLessThanOrEqual(MAX_SAY);
      expect(once).not.toMatch(/[*`]|\s{2,}|\n/);
      expect(tidyReply(once)).toBe(once);
    }
  });
});

describe("words, timed by a guess", () => {
  const line = wordsOf("Hello there, my friend. How are you?");

  test("the guess is the one Lens Voice makes, so the Buddy and Lens Voice keep the same pace", () => {
    for (const w of ["a", "Hello", "there,", "friend.", "extraordinarily", "you?", "wait;", "so:", "x".repeat(40)]) expect(wordMs(w)).toBe(estimateWordMs(w));
    expect(wordMs("friend.")).toBeGreaterThan(wordMs("friends"));
    expect(wordMs("there,")).toBeGreaterThan(wordMs("theres"));
    expect(wordMs("extraordinarily")).toBe(wordMs("x".repeat(12)));
  });

  test("words are counted the way Lens Voice counts them: by the spaces", () => {
    expect(wordsOf("  Hello   there,\nmy\tfriend. ")).toEqual(["Hello", "there,", "my", "friend."]);
    expect(wordsOf("   ")).toEqual([]);
  });

  test("which word is being said moves forward with time and stops at the last one", () => {
    expect(wordAt(line, 0)).toBe(0);
    expect(wordAt(line, wordMs(line[0]) - 1)).toBe(0);
    expect(wordAt(line, wordMs(line[0]))).toBe(1);
    let last = 0;
    for (let ms = 0; ms < 20_000; ms += 37) {
      const at = wordAt(line, ms);
      expect(at).toBeGreaterThanOrEqual(last);
      expect(at).toBeLessThan(line.length);
      last = at;
    }
    expect(last).toBe(line.length - 1);
    // Said faster, it is further along at the same moment.
    expect(wordAt(line, 1500, 2)).toBeGreaterThan(wordAt(line, 1500, 1));
    expect(wordAt([], 500)).toBe(0);
  });
});

// ── Who it is, and who answers ─────────────────────────────────────────────────────────────────

describe("who the Buddy is when it talks", () => {
  test("it knows its name, where it lives and which AI it is speaking through", () => {
    for (const brain of BUDDY_BRAINS) {
      const p = personaFor("Juno", brain);
      expect(p).toContain("You are Juno, a Lens Buddy");
      expect(p).toContain(`You are talking through ${brainAi(brain)}.`);
      expect(p).toContain("Lens, the everything desktop for Windows");
    }
  });

  test("it is told to keep Lens's voice, to be honest, and that it can't do anything on the PC", () => {
    const p = personaFor("Pip", "claude");
    expect(p).toContain("No exclamation marks and no emoji");
    expect(p).toContain("One to three short sentences");
    expect(p).toContain("no lists, no headings, no code and no markdown");
    expect(p).toContain("If you don't know something, say so");
    expect(p).toContain("You can't see the screen, and you can't open, click or change anything on this PC");
    // Doing things is Lens Magic's, through the door it already has.
    expect(p).toContain("Lens Magic can do it, and that the Lens orb in the Top Bar opens it");
    expect(p).toContain("Never ask for passwords, keys or payment details");
    // The persona itself keeps the rules it gives.
    expect(p).not.toContain("!");
    expect(p).not.toMatch(/\b(assistant|helper|companion|copilot)\b/i);
  });

  test("an ask carries the persona, the talk so far and what was just said, in that order", () => {
    const first = promptFor({ name: "Pip", brain: "lens", turns: [], say: "Hello" });
    expect(first).not.toContain("The talk so far");
    expect(first.startsWith(personaFor("Pip", "lens"))).toBe(true);
    expect(first.endsWith("Person: Hello\n\nAnswer as Pip, with only the words Pip says.")).toBe(true);
    const turns = [{ from: "you" as const, text: "Hello" }, { from: "buddy" as const, text: "Hello. I'm Pip." }];
    const second = promptFor({ name: "Pip", brain: "lens", turns, say: "What can you do?" });
    expect(second).toContain("The talk so far:\nPerson: Hello\nPip: Hello. I'm Pip.\n\nPerson: What can you do?");
    // A renamed Buddy's earlier lines carry its new name.
    expect(promptFor({ name: "Luma", brain: "lens", turns, say: "Hi" })).toContain("Luma: Hello. I'm Pip.");
  });

  test("only the last few turns go with an ask", () => {
    const turns = Array.from({ length: 40 }, (_, i) => ({ from: i % 2 ? ("buddy" as const) : ("you" as const), text: `turn ${i}` }));
    const p = promptFor({ name: "Pip", brain: "lens", turns, say: "now" });
    const sent = p.split("\n").filter((l) => /^(Person|Pip): turn \d+$/.test(l));
    expect(sent).toHaveLength(TURNS_SENT);
    expect(sent[0]).toBe(`Person: turn ${40 - TURNS_SENT}`);
    expect(sent[TURNS_SENT - 1]).toBe("Pip: turn 39");
    expect(TURNS_SENT).toBeLessThanOrEqual(MAX_TURNS);
  });
});

describe("the brain", () => {
  /** The five Lens Chat gives an agent. The sixth, Claude on a Claude plan, is Lens chat's. */
  const fromLensChat = BUDDY_BRAINS.filter((b): b is AgentAi => b !== "claude-plan");

  test("the choices are the ones Lens Chat gives an agent, under the same names, and Claude on your Claude plan", () => {
    expect([...fromLensChat].sort()).toEqual(Object.keys(PROVIDER).sort());
    expect(BUDDY_BRAINS).toHaveLength(fromLensChat.length + 1);
    expect(Object.keys(BRAIN_COPY).sort()).toEqual([...BUDDY_BRAINS].sort());
    expect(Object.keys(BRAIN_ROUTE).sort()).toEqual([...BUDDY_BRAINS].sort());
    expect(new Set(BUDDY_BRAINS).size).toBe(BUDDY_BRAINS.length);
    for (const b of fromLensChat) expect(BRAIN_COPY[b].label).toBe(AI_NAMES[b]);
    // The plan brain carries the name Lens chat gives the same route.
    expect(BRAIN_COPY["claude-plan"].label).toBe(engineOf("claude-code").name);
    for (const b of BUDDY_BRAINS) {
      expect(BRAIN_COPY[b].line.length).toBeGreaterThan(8);
      expect(BRAIN_COPY[b].line).not.toContain("!");
      expect(BRAIN_COPY[b].line).not.toContain("—");
    }
    // Lens, built in, comes first: it is the one that needs no setup. Then the two ways to Claude.
    expect(BUDDY_BRAINS.slice(0, 3)).toEqual(["lens", "claude-plan", "claude"]);
  });

  test("each is reached the way Lens Chat reaches it, so Lens has one way to pick an AI", () => {
    for (const b of fromLensChat) {
      const { claude_via, ...route } = BRAIN_ROUTE[b];
      expect({ b, route }).toEqual({ b, route: PROVIDER[b] });
      // Claude with a key is the way that answers inside Lens.
      expect({ b, claude_via }).toEqual({ b, claude_via: b === "claude" ? "key" : undefined });
    }
  });

  test("both ways to Claude are the two Lens chat has: your key, or your Claude plan through your own Claude Code", () => {
    expect(BRAIN_ROUTE.claude).toEqual(engineRequest("claude") as typeof BRAIN_ROUTE.claude);
    expect(BRAIN_ROUTE["claude-plan"]).toEqual(engineRequest("claude-code") as typeof BRAIN_ROUTE.claude);
    expect(BRAIN_ROUTE["claude-plan"]).toEqual({ provider: "claude", claude_via: "plan" });
    expect(engineOf("claude-code").plan).toBe(true);
    // Neither opens another app with the question typed: Lens Core only knows these four ways.
    for (const b of ["claude", "claude-plan"] as const) expect(["key", "plan"]).toContain(BRAIN_ROUTE[b].claude_via!);
    // Whichever way, the Buddy is told it is talking through Claude.
    expect(brainAi("claude-plan")).toBe("Claude");
    expect(brainAi("claude")).toBe("Claude");
    expect(brainAi("local")).toBe("On this PC");
    expect(BRAIN_COPY["claude-plan"].line).toContain("your own Claude Code");
  });

  test("where only some can answer, a brain that isn't offered falls back to the first that is", () => {
    expect(brainFor("claude", BUDDY_BRAINS)).toBe("claude");
    expect(brainFor("gemini", ["claude", "lens"])).toBe("claude");
    expect(brainFor("gemini", ["lens"])).toBe("lens");
    expect(brainFor("claude", [])).toBe("lens");
  });

  test("one plain line for an answer that never came", () => {
    expect(troubleLine(new Error("Add a Claude key in Settings › Lens Magic."))).toBe("Add a Claude key in Settings › Lens Magic.");
    expect(troubleLine("  the\n model   is busy ")).toBe("the model is busy");
    expect(troubleLine(new Error("x".repeat(900)))).toHaveLength(220);
    for (const nothing of [new Error(""), "", null, undefined, 42, {}]) expect(troubleLine(nothing)).toBe("That didn't work. Try again in a moment.");
  });
});

// ── The runner: the whole talk, with stand-ins it can be watched through ───────────────────────

interface FakeAsk {
  req: AskRequest;
  onText: (soFar: string) => void;
  signal: AbortSignal;
  resolve: (whole: string) => void;
  reject: (e: unknown) => void;
}
interface FakeLine {
  text: string;
  opts: SpeakOptions;
  resolve: () => void;
  reject: (e: unknown) => void;
}
interface FakeMic {
  on: ListenHandlers;
  stopped: number;
  dropped: number;
}

function stage(over: Partial<TalkPorts> = {}, options: Partial<TalkOptions> = {}) {
  const asks: FakeAsk[] = [];
  const lines: FakeLine[] = [];
  const mics: FakeMic[] = [];
  /** Words that go back in the box: those that got no answer, and those that the microphone had heard. */
  const kept: string[] = [], heardToo: string[] = [];
  const ports: TalkPorts = {
    brains: BUDDY_BRAINS,
    ask: (req, onText, signal) => new Promise<string>((resolve, reject) => void asks.push({ req, onText, signal, resolve, reject })),
    speak: (text, opts) => new Promise<void>((resolve, reject) => void lines.push({ text, opts, resolve, reject })),
    voices: [],
    listen: (on) => {
      const mic: FakeMic = { on, stopped: 0, dropped: 0 };
      mics.push(mic);
      return { stop: () => void mic.stopped++, drop: () => void mic.dropped++ };
    },
    ...over,
  };
  const body = { phases: [] as TalkPhase[], words: 0, setTalk: (p: TalkPhase) => void body.phases.push(p), word: () => void body.words++ };
  const runner = new TalkRunner(body, ports, { name: "Pip", brain: "claude", speak: true, voice: "", onKept: (t, heard) => void (heard ? heardToo : kept).push(t), ...options });
  let changes = 0;
  const unwatch = runner.watch(() => void changes++);
  return { runner, ports, asks, lines, mics, kept, heardToo, body, unwatch, get changes() { return changes; } };
}

describe("a talk, run", () => {
  test("typed and answered aloud: the Buddy thinks, speaks word by word, and rests", async () => {
    const s = stage({}, { voice: "airy" });
    s.runner.send("  Hello   there ");
    expect(s.runner.now()).toMatchObject({ phase: "thinking", turns: [{ from: "you", text: "Hello there" }] });
    expect(s.asks).toHaveLength(1);
    expect(s.asks[0].req).toMatchObject({ say: "Hello there", name: "Pip", brain: "claude" });
    expect(s.asks[0].req.prompt).toBe(promptFor({ name: "Pip", brain: "claude", turns: [], say: "Hello there" }));
    // The answer shows as it arrives, already tidied.
    s.asks[0].onText("**Hello");
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "thinking", text: "Hello" });
    s.asks[0].resolve("**Hello.** Good to see you.");
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "speaking", reply: "Hello. Good to see you.", said: 0 });
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0].text).toBe("Hello. Good to see you.");
    expect(s.lines[0].opts.voice).toBe("airy");
    s.lines[0].opts.onWord(0);
    s.lines[0].opts.onWord(1);
    expect(s.runner.now().said).toBe(2);
    expect(s.body.words).toBe(2);
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", said: 5 });
    expect(s.runner.now().turns).toEqual([{ from: "you", text: "Hello there" }, { from: "buddy", text: "Hello. Good to see you." }]);
    // The body followed the talk, one phase at a time.
    expect(s.body.phases).toEqual(["thinking", "speaking", "idle"]);
    // Nothing was stopped along the way.
    expect(s.asks[0].signal.aborted).toBe(false);
  });

  test("with speaking off, or no voice in this place, the answer is shown and the voice is not asked", async () => {
    const quiet = stage({}, { speak: false });
    quiet.runner.send("Hi");
    quiet.asks[0].resolve("Hello.");
    await settle();
    expect(quiet.runner.now()).toMatchObject({ phase: "idle", reply: "Hello.", said: 1 });
    expect(quiet.lines).toHaveLength(0);
    expect(quiet.body.phases).toEqual(["thinking", "idle"]);

    const mute = stage({ speak: null });
    mute.runner.send("Hi");
    mute.asks[0].resolve("Hello.");
    await settle();
    expect(mute.runner.now()).toMatchObject({ phase: "idle", reply: "Hello." });
    // Nothing to say again with.
    mute.runner.again();
    expect(mute.runner.now().phase).toBe("idle");
  });

  test("a second ask carries the talk so far, and each thing is said once", async () => {
    const s = stage({}, { speak: false });
    s.runner.send("Hello");
    s.asks[0].resolve("Hello. I'm Pip.");
    await settle();
    s.runner.send("What can you do?");
    expect(s.asks[1].req.prompt).toBe(
      promptFor({ name: "Pip", brain: "claude", turns: [{ from: "you", text: "Hello" }, { from: "buddy", text: "Hello. I'm Pip." }], say: "What can you do?" }),
    );
    expect(s.asks[1].req.prompt.match(/What can you do\?/g)).toHaveLength(1);
  });

  test("a question the brain could not answer is handed back, and the brain sees it once when it is asked again", async () => {
    const s = stage({}, { speak: false });
    s.runner.send("Hello");
    s.asks[0].resolve("Hello. I'm Pip.");
    await settle();
    s.runner.send("What can you do?");
    s.asks[1].onText("I can");
    s.asks[1].reject(new Error("Claude is busy just now. Wait a moment, then ask again."));
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "", trouble: "Claude is busy just now. Wait a moment, then ask again." });
    expect(s.kept).toEqual(["What can you do?"]);
    expect(s.runner.now().turns).toEqual([{ from: "you", text: "Hello" }, { from: "buddy", text: "Hello. I'm Pip." }]);
    expect(s.body.phases.at(-1)).toBe("idle");
    // Asked again: the talk so far holds the question once, not twice.
    s.runner.send("What can you do?");
    expect(s.asks[2].req.prompt.match(/What can you do\?/g)).toHaveLength(1);
    s.asks[2].resolve("I can talk.");
    await settle();
    expect(s.runner.now().turns.map((t) => t.text)).toEqual(["Hello", "Hello. I'm Pip.", "What can you do?", "I can talk."]);
    expect(s.kept).toEqual(["What can you do?"]);
  });

  test("what you asked to be told is said aloud by itself, and never in the middle of something else", async () => {
    const s = stage();
    expect(s.runner.announce("Blender has closed.")).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "speaking", reply: "Blender has closed." });
    // Two things at once: the second is shown another way.
    expect(s.runner.announce("The download is done.")).toBe(false);
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Blender has closed." });
    s.runner.send("Hello");
    expect(s.runner.announce("The download is done.")).toBe(false);
    expect(s.runner.now().phase).toBe("thinking");
    // One that doesn't speak its answers doesn't start with this one.
    const silent = stage({}, { speak: false });
    expect(silent.runner.announce("Blender has closed.")).toBe(false);
    expect(silent.runner.now()).toMatchObject({ phase: "idle", reply: "" });
  });

  test("stopping an ask is not a failure: nothing is handed back, and the question stays in the talk", async () => {
    const s = stage({}, { speak: false });
    s.runner.send("Hello");
    s.runner.stop();
    s.asks[0].reject(new Error("Stopped."));
    await settle();
    expect(s.kept).toEqual([]);
    expect(s.runner.now()).toMatchObject({ phase: "idle", trouble: null });
    expect(s.runner.now().turns).toEqual([{ from: "you", text: "Hello" }]);
  });

  test("an answer that is already on screen is never taken back, whatever fails after it", async () => {
    const s = stage();
    s.runner.send("Hello");
    s.asks[0].resolve("Hello.");
    await settle();
    s.lines[0].reject(new Error("no voice"));
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Hello.", trouble: null });
    expect(s.runner.now().turns).toEqual([{ from: "you", text: "Hello" }, { from: "buddy", text: "Hello." }]);
    expect(s.kept).toEqual([]);
  });

  test("a brain that answers with its own name in front has it taken off", async () => {
    const s = stage({}, { speak: false, name: "Juno" });
    s.runner.send("Hi");
    s.asks[0].onText("Juno: Hel");
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "thinking", text: "Hel" });
    s.asks[0].resolve("Juno: Hello.");
    await settle();
    expect(s.runner.now().reply).toBe("Hello.");
  });

  test("it can be talked over while it thinks: the first ask is stopped and its late answer is not shown", async () => {
    const s = stage({}, { speak: false });
    s.runner.send("First");
    s.runner.send("Second");
    expect(s.asks[0].signal.aborted).toBe(true);
    expect(s.asks[1].signal.aborted).toBe(false);
    s.asks[0].onText("Late");
    s.asks[0].resolve("Late answer.");
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "thinking", reply: "" });
    s.asks[1].resolve("On time.");
    await settle();
    expect(s.runner.now().turns.map((t) => t.text)).toEqual(["First", "Second", "On time."]);
  });

  test("it can be talked over while it speaks: the voice is stopped and the new thing is asked", async () => {
    const s = stage();
    s.runner.send("First");
    s.asks[0].resolve("A long answer that is still being said.");
    await settle();
    expect(s.runner.now().phase).toBe("speaking");
    s.runner.send("Second");
    expect(s.lines[0].opts.signal.aborted).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "thinking", reply: "" });
    // The stopped voice settles later, and its last word arrives late: neither moves the new ask.
    s.lines[0].opts.onWord(3);
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "thinking", said: 0 });
    expect(s.body.words).toBe(0);
    expect(s.runner.now().turns.map((t) => t.text)).toEqual(["First", "A long answer that is still being said.", "Second"]);
  });

  test("stop, while it thinks: the ask is cancelled, the question stays and nothing arrives later", async () => {
    const s = stage();
    s.runner.send("Tell me a story");
    s.asks[0].onText("Once");
    s.runner.stop();
    expect(s.asks[0].signal.aborted).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "", trouble: null });
    // A brain that was stopped rejects. That is not shown as something going wrong.
    s.asks[0].reject(new Error("Stopped."));
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", trouble: null, turns: [{ from: "you", text: "Tell me a story" }] });
    expect(s.body.phases).toEqual(["thinking", "idle"]);
    // Stopping with nothing going on tells nobody anything.
    const changes = s.changes;
    s.runner.stop();
    expect(s.changes).toBe(changes);
  });

  test("stop, while it speaks: the voice is cut and the whole answer stays to read", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].resolve("Hello there, friend.");
    await settle();
    s.lines[0].opts.onWord(0);
    s.runner.stop();
    expect(s.lines[0].opts.signal.aborted).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Hello there, friend.", said: 3 });
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Hello there, friend.", said: 3, trouble: null });
  });

  test("a brain that fails says why in one line, and the next thing said clears it", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].reject(new Error("Add a Claude key in Settings › Lens Magic."));
    await settle();
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "trouble", text: "Add a Claude key in Settings › Lens Magic." });
    expect(s.body.phases).toEqual(["thinking", "idle"]);
    expect(s.lines).toHaveLength(0);
    s.runner.send("Hi again");
    expect(s.runner.now().trouble).toBeNull();
    // A brain that throws on the spot is the same as one that fails later.
    const broken = stage({ ask: () => { throw new Error("No brain here."); } });
    broken.runner.send("Hi");
    await settle();
    expect(broken.runner.now()).toMatchObject({ phase: "idle", trouble: "No brain here." });
  });

  test("a voice that fails does not lose the answer: it stays on screen in full, and the failure is logged", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].resolve("Hello there, friend.");
    await settle();
    s.lines[0].opts.onWord(0);
    s.lines[0].reject(new Error("no voice installed"));
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Hello there, friend.", said: 3, trouble: null });
    expect(s.runner.now().turns).toHaveLength(2);
    expect(logged).toEqual(["Lens Buddy: couldn't say the answer (no voice installed)."]);
  });

  test("an answer with nothing in it is not spoken", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].resolve("  ```\ncode only\n```  ");
    await settle();
    expect(s.lines).toHaveLength(0);
    expect(s.runner.now()).toMatchObject({ phase: "idle", trouble: "It had nothing to say. Try asking another way." });
  });

  test("the brain asked is one this place offers", () => {
    const s = stage({ brains: ["claude", "lens"] }, { brain: "gemini" });
    s.runner.send("Hi");
    expect(s.asks[0].req.brain).toBe("claude");
    expect(s.asks[0].req.prompt).toContain("You are talking through Claude.");
  });

  test("by voice: it listens, shows what it hears, and sends it when the person closes the microphone", async () => {
    const s = stage({}, { speak: false });
    s.runner.listen();
    expect(s.runner.now().phase).toBe("listening");
    expect(s.mics).toHaveLength(1);
    s.mics[0].on.partial("what is");
    s.mics[0].on.partial("what is the time");
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "heard", text: "what is the time" });
    s.runner.listenDone();
    expect(s.mics[0].stopped).toBe(1);
    // The microphone hands over the last words once it has closed.
    s.mics[0].on.final("what is the time please");
    expect(s.runner.now()).toMatchObject({ phase: "thinking", heard: "", turns: [{ from: "you", text: "what is the time please" }] });
    expect(s.asks[0].req.say).toBe("what is the time please");
    // It closed by itself: it is not also thrown away.
    expect(s.mics[0].dropped).toBe(0);
    s.asks[0].resolve("I can't see a clock.");
    await settle();
    expect(s.body.phases).toEqual(["listening", "thinking", "idle"]);
  });

  test("a microphone closed on silence asks nothing", () => {
    const s = stage();
    s.runner.listen();
    s.runner.listenDone();
    s.mics[0].on.final("   ");
    expect(s.runner.now()).toMatchObject({ phase: "idle", turns: [] });
    expect(s.asks).toHaveLength(0);
    // Done with nothing open does nothing.
    s.runner.listenDone();
    expect(s.mics[0].stopped).toBe(1);
  });

  test("a microphone closed by something else hands back what it heard, and nothing is sent", () => {
    const s = stage();
    s.runner.listen();
    s.mics[0].on.partial("remind me to");
    s.mics[0].on.kept("  remind me to  ");
    expect(s.runner.now()).toMatchObject({ phase: "idle", turns: [] });
    expect(s.asks).toHaveLength(0);
    expect(s.heardToo).toEqual(["remind me to"]);
    // Nothing heard: nothing to hand back.
    s.runner.listen();
    s.mics[1].on.kept("");
    expect(s.heardToo).toEqual(["remind me to"]);
  });

  test("a microphone that can't be used says so in one line, even when it says so at once", () => {
    const s = stage();
    s.runner.listen();
    s.mics[0].on.trouble("The microphone isn't allowed for this page, so type to it.");
    expect(bubbleOf(s.runner.now())).toEqual({ kind: "trouble", text: "The microphone isn't allowed for this page, so type to it." });
    // One that fails before it has even been handed over.
    let dropped = 0;
    const atOnce = stage({
      listen: (on) => {
        on.trouble("No microphone was found.");
        return { stop: () => undefined, drop: () => void dropped++ };
      },
    });
    atOnce.runner.listen();
    expect(atOnce.runner.now()).toMatchObject({ phase: "idle", trouble: "No microphone was found." });
    // It is not kept as open: the next thing said has nothing to close.
    atOnce.runner.send("Typed, then");
    expect(dropped).toBe(0);
    expect(atOnce.runner.now().phase).toBe("thinking");
  });

  test("a microphone that fails part-way hands back what it had heard, and sends nothing", () => {
    const s = stage();
    s.runner.listen();
    s.mics[0].on.partial("book a table for");
    s.mics[0].on.trouble("The microphone couldn't be used just now. Type to it.", "  book a table for  ");
    expect(s.runner.now()).toMatchObject({ phase: "idle", trouble: "The microphone couldn't be used just now. Type to it." });
    expect(s.heardToo).toEqual(["book a table for"]);
    expect(s.asks).toEqual([]);
    // One that had heard nothing hands nothing back.
    s.runner.listen();
    s.mics[1].on.trouble("The microphone is busy just now. Try again in a moment.", "");
    s.runner.listen();
    s.mics[2].on.trouble("The microphone is busy just now. Try again in a moment.");
    expect(s.heardToo).toEqual(["book a table for"]);
    // A late failure from a microphone that is no longer the open one changes nothing.
    s.runner.send("typed instead");
    s.mics[2].on.trouble("late", "late words");
    expect(s.heardToo).toEqual(["book a table for"]);
    expect(s.runner.now().phase).toBe("thinking");
  });

  test("opening the microphone stops the answer being spoken, so the Buddy can be talked over", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].resolve("A long answer that is still being said.");
    await settle();
    s.runner.listen();
    expect(s.lines[0].opts.signal.aborted).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "listening", reply: "" });
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now().phase).toBe("listening");
    // And typing closes the microphone without sending what it had.
    s.mics[0].on.partial("never mind");
    s.runner.send("Typed instead");
    expect(s.mics[0].dropped).toBe(1);
    // Its late words go nowhere.
    s.mics[0].on.partial("late");
    s.mics[0].on.final("late words");
    expect(s.runner.now().turns.map((t) => t.text)).toEqual(["Hi", "A long answer that is still being said.", "Typed instead"]);
    expect(s.asks).toHaveLength(2);
  });

  test("an earlier opening of the microphone can't speak for a later one", () => {
    const s = stage();
    s.runner.listen();
    s.runner.listen();
    expect(s.mics).toHaveLength(2);
    expect(s.mics[0].dropped).toBe(1);
    s.mics[0].on.partial("old");
    s.mics[0].on.trouble("old trouble");
    s.mics[0].on.kept("old words");
    expect(s.runner.now()).toMatchObject({ phase: "listening", heard: "", trouble: null });
    expect([...s.kept, ...s.heardToo]).toEqual([]);
    s.runner.stop();
    expect(s.mics[1].dropped).toBe(1);
    expect(s.runner.now().phase).toBe("idle");
  });

  test("where there is no microphone, listening does nothing", () => {
    const s = stage({ listen: null });
    s.runner.listen();
    expect(s.runner.now()).toBe(INITIAL_TALK);
    expect(s.changes).toBe(0);
  });

  test("the last answer can be said again", async () => {
    const s = stage({}, { speak: false, voice: "glassy" });
    // Nothing to say yet.
    s.runner.again();
    expect(s.lines).toHaveLength(0);
    s.runner.send("Hi");
    // Not while it thinks.
    s.runner.again();
    expect(s.lines).toHaveLength(0);
    s.asks[0].resolve("Hello there.");
    await settle();
    s.runner.again();
    expect(s.runner.now()).toMatchObject({ phase: "speaking", said: 0 });
    expect(s.lines[0].text).toBe("Hello there.");
    expect(s.lines[0].opts.voice).toBe("glassy");
    s.lines[0].opts.onWord(0);
    expect(s.runner.now().said).toBe(1);
    expect(s.body.words).toBe(1);
    s.lines[0].resolve();
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", said: 2 });
    // It was said again, not answered again.
    expect(s.runner.now().turns).toHaveLength(2);
    expect(s.asks).toHaveLength(1);
    // A voice that fails this time is logged, and the answer is still there.
    s.runner.again();
    s.lines[1].reject(new Error("the voice went away"));
    await settle();
    expect(s.runner.now()).toMatchObject({ phase: "idle", reply: "Hello there.", said: 2, trouble: null });
    expect(logged).toEqual(["Lens Buddy: couldn't say it aloud (the voice went away)."]);
  });

  test("forgetting the talk stops what is going on and leaves nothing behind", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.asks[0].resolve("Hello.");
    await settle();
    s.runner.send("More");
    s.runner.clear();
    expect(s.asks[1].signal.aborted).toBe(true);
    expect(s.runner.now()).toMatchObject({ phase: "idle", turns: [], reply: "", trouble: null });
    s.asks[1].resolve("Late.");
    await settle();
    expect(s.runner.now().turns).toEqual([]);
    expect(bubbleOf(s.runner.now())).toBeNull();
  });

  test("closing the window ends whatever is under way and rests the body; the talk can be picked up again", async () => {
    const s = stage();
    s.runner.send("Hi");
    s.runner.close();
    expect(s.asks[0].signal.aborted).toBe(true);
    expect(s.runner.now().phase).toBe("idle");
    expect(s.body.phases[s.body.phases.length - 1]).toBe("idle");
    s.runner.listen();
    s.runner.close();
    expect(s.mics[0].dropped).toBe(1);
    // What was said is kept, and it still answers.
    expect(s.runner.now().turns).toEqual([{ from: "you", text: "Hi" }]);
    s.runner.send("Still there?");
    s.asks[1].resolve("Still here.");
    await settle();
    expect(s.runner.now().phase).toBe("speaking");
  });

  test("a new voice, brain or name mid-talk is used from the next thing said, and the talk carries on", async () => {
    const s = stage({ speak: null });
    s.runner.send("Hi");
    s.asks[0].resolve("Hello.");
    await settle();
    expect(s.lines).toHaveLength(0);
    // A voice arrives a moment after the window did.
    const lines: FakeLine[] = [];
    s.runner.ports = { ...s.ports, speak: (text, opts) => new Promise<void>((resolve, reject) => void lines.push({ text, opts, resolve, reject })) };
    s.runner.options = { ...s.runner.options, name: "Luma", brain: "local" };
    s.runner.send("And now?");
    expect(s.asks[1].req).toMatchObject({ name: "Luma", brain: "local" });
    expect(s.asks[1].req.prompt).toContain("Person: Hi\nLuma: Hello.");
    s.asks[1].resolve("Now I have a voice.");
    await settle();
    expect(lines).toHaveLength(1);
    expect(s.runner.now().turns).toHaveLength(4);
  });

  test("it tells whoever is watching about each change, and only while they watch", async () => {
    const s = stage({}, { speak: false });
    const before = s.runner.now();
    expect(s.runner.now()).toBe(before);
    s.runner.send("Hi");
    expect(s.changes).toBe(1);
    expect(s.runner.now()).not.toBe(before);
    s.asks[0].onText("He");
    s.asks[0].onText("He");
    // The same words again are a change of nothing... the bubble holds the same text, but it is a new report.
    expect(s.changes).toBe(3);
    s.unwatch();
    s.asks[0].resolve("Hello.");
    await settle();
    expect(s.changes).toBe(3);
    expect(s.runner.now().phase).toBe("idle");
  });

  test("an empty thing said asks nothing and stops nothing", () => {
    const s = stage();
    s.runner.send("Hi");
    s.runner.send("   ");
    expect(s.asks).toHaveLength(1);
    expect(s.asks[0].signal.aborted).toBe(false);
    expect(s.runner.now().phase).toBe("thinking");
  });
});

// ── Inside Lens: Lens Magic answers, Lens Voice speaks ─────────────────────────────────────────

const req = (brain: BuddyBrain, prompt = "PROMPT"): AskRequest => ({ prompt, say: "hi", name: "Pip", brain });

/** Writes down everything a microphone hands over. */
const hears = (got: string[]): ListenHandlers => ({
  partial: (t) => void got.push(`partial ${t}`),
  final: (t) => void got.push(`final ${t}`),
  kept: (t) => void got.push(`kept ${t}`),
  trouble: (l) => void got.push(`trouble ${l}`),
});

describe("inside Lens: asking the brain the person picked", () => {
  test("all six brains are offered, the voice is the one chosen in Settings, and it listens through Lens Voice", () => {
    const ports = lensTalkPorts();
    expect(ports.brains).toEqual(BUDDY_BRAINS);
    expect(ports.brains).toHaveLength(6);
    // The Claude plan brain's setup can be checked from here.
    expect(ports.plan).toBeTruthy();
    expect(ports.speak).not.toBeNull();
    expect(ports.voices).toEqual([]);
    expect(ports.voiceLine).toBe("Lens Voice is the voice chosen in Settings › Hands-free › Voice.");
    expect(ports.listen).not.toBeNull();
  });

  test("listening: Lens Voice's words come here, and only this sentence's", async () => {
    core.answer.voice_dictate = () => null;
    const got: string[] = [];
    const mic = lensTalkPorts().listen!(hears(got));
    await settle();
    const { turn, step } = core.calls[0].args as { turn: number; step: string };
    expect(step).toBe("start");
    const say = (kind: string, text: string, t = turn) => fire(VOICE_EVENTS.dictation, { turn: t, kind, text, line: "" });
    say("partial", "open note");
    say("final", "somebody else", turn - 1);
    // The Buddy on the desktop counts its own turns, so the same number can be somebody else's too.
    fire(VOICE_EVENTS.dictation, { turn, kind: "final", text: "said to the other window", line: "" }, "deskbuddy");
    mic.stop();
    await settle();
    expect(core.calls[1].args).toEqual({ turn, step: "send" });
    say("final", "open notepad");
    say("final", "twice");
    expect(got).toEqual(["partial open note", "final open notepad"]);
    expect(listeners()).toBe(0);
    // Closed for good: nothing more is asked of Lens Voice.
    mic.stop();
    mic.drop();
    await settle();
    expect(core.calls).toHaveLength(2);
  });

  test("listening: a quick press closes what it opened, in order, and dropping forgets the words", async () => {
    core.answer.voice_dictate = () => null;
    lensTalkPorts().listen!(hears([])).stop();
    await settle();
    expect(core.calls.map((c) => c.args?.step)).toEqual(["start", "send"]);
    core.calls.length = 0;
    const mic = lensTalkPorts().listen!(hears([]));
    await settle();
    mic.drop();
    await settle();
    expect(core.calls.map((c) => c.args?.step)).toEqual(["start", "drop"]);
  });

  test("listening: Lens Voice being off, or hearing nothing, is said in one plain line", async () => {
    const got: string[] = [];
    core.answer.voice_dictate = () => Promise.reject("Lens Voice is off.");
    lensTalkPorts().listen!(hears(got));
    await settle();
    core.answer.voice_dictate = () => null;
    core.calls.length = 0;
    lensTalkPorts().listen!(hears(got));
    await settle();
    fire(VOICE_EVENTS.dictation, { turn: core.calls[0].args?.turn, kind: "final", text: "", line: "" });
    expect(got).toEqual(["trouble Lens Voice is off.", "trouble I didn't catch that. Try again."]);
    expect(listeners()).toBe(0);
  });

  test("the voice key talks to the Buddy while Lens Core sends it here", async () => {
    const acts: string[] = [];
    const off = lensTalkPorts().holdKey!({ start: () => void acts.push("start"), send: () => void acts.push("send"), cancel: () => void acts.push("cancel") });
    await settle();
    for (const a of ["start", "latched", "send", "cancel"]) fire(VOICE_EVENTS.key, a);
    fire(VOICE_EVENTS.key, "start", "deskbuddy");
    expect(acts).toEqual(["start", "send", "cancel"]);
    off();
    expect(listeners()).toBe(0);
  });

  test("called by name somewhere else in Lens, the window it is for fetches what was said, also one that has only just opened", async () => {
    const waiting = [{ say: "dance", make: false, aloud: true }];
    core.answer.buddy_called = () => waiting.shift() ?? null;
    const got: unknown[] = [];
    const off = lensTalkPorts().called!((c) => void got.push(c.say));
    await settle();
    expect(got).toEqual(["dance"]);
    fire("lens://buddy/called", null);
    await settle();
    expect(got).toEqual(["dance"]);
    waiting.push({ say: "wave", make: false, aloud: false });
    fire("lens://buddy/called", null, "deskbuddy");
    await settle();
    expect(got).toEqual(["dance"]);
    fire("lens://buddy/called", null);
    await settle();
    expect(got).toEqual(["dance", "wave"]);
    off();
    await settle();
    expect(listeners()).toBe(0);
  });

  test("Claude answers inside Lens: asked with the person's key, tools off and no hand-off to another app", async () => {
    core.answer.ai_ask = () => "a1";
    const texts: string[] = [];
    const answer = lensTalkPorts().ask(req("claude"), (t) => void texts.push(t), new AbortController().signal);
    await settle();
    expect(core.calls).toEqual([{ cmd: "ai_ask", args: { req: { prompt: "PROMPT", context: {}, provider: "claude", claude_via: "key", allow_tools: false, handoff: false } } }]);
    fire(AI_EVENTS.delta, { id: "a1", text: "Hel" });
    // Another window's answer is streaming at the same time.
    fire(AI_EVENTS.delta, { id: "zz", text: "NOT MINE" });
    fire(AI_EVENTS.delta, { id: "a1", text: "lo." });
    expect(texts).toEqual(["Hel", "Hello."]);
    fire(AI_EVENTS.done, { id: "zz", provider: "cloud", model: "m" });
    expect(listeners()).toBe(2);
    fire(AI_EVENTS.done, { id: "a1", provider: "claude", model: "m" });
    expect(await answer).toBe("Hello.");
    // Nothing is left listening.
    expect(listeners()).toBe(0);
  });

  test("Claude on your Claude plan answers inside Lens too: asked through your own Claude Code, headless, tools off, no hand-off", async () => {
    core.answer.ai_ask = () => "p1";
    const texts: string[] = [];
    const answer = lensTalkPorts().ask(req("claude-plan"), (t) => void texts.push(t), new AbortController().signal);
    await settle();
    expect(core.calls).toEqual([{ cmd: "ai_ask", args: { req: { prompt: "PROMPT", context: {}, provider: "claude", claude_via: "plan", allow_tools: false, handoff: false } } }]);
    fire(AI_EVENTS.delta, { id: "p1", text: "Hi." });
    fire(AI_EVENTS.done, { id: "p1", provider: "claude", model: "claude-plan" });
    expect(await answer).toBe("Hi.");
    expect(texts).toEqual(["Hi."]);
    expect(listeners()).toBe(0);
  });

  test("with no Claude Code on the PC, or no sign-in, Lens Core's own line is shown whole and the question is handed back", async () => {
    // The two lines Lens Core answers with on this route (src-tauri/src/ai/providers/claude_plan.rs).
    const rust = readFileSync(new URL("../../src-tauri/src/ai/providers/claude_plan.rs", import.meta.url), "utf8");
    const lines = ["NOT_INSTALLED", "SIGN_IN"].map((name) => rust.match(new RegExp(`pub const ${name}: &str = "(.+)";`))?.[1] ?? "");
    for (const line of lines) {
      expect(line.length).toBeGreaterThan(20);
      // It fits the bubble's one line, so nothing of it is cut off.
      expect(troubleLine(new Error(line))).toBe(line);
      core.calls.length = 0;
      core.answer.ai_ask = () => "p2";
      const kept: string[] = [];
      const body = { setTalk: () => undefined, word: () => undefined };
      const runner = new TalkRunner(body, lensTalkPorts(), { name: "Pip", brain: "claude-plan", speak: false, voice: "", onKept: (t) => void kept.push(t) });
      runner.send("are you there");
      await settle();
      expect(runner.now().phase).toBe("thinking");
      fire(AI_EVENTS.done, { id: "p2", provider: "claude", model: "claude-plan", error: line });
      await settle();
      expect(runner.now().phase).toBe("idle");
      expect(runner.now().trouble).toBe(line);
      // Nothing is left in the talk, and the words are back with the person to ask again.
      expect(runner.now().turns).toEqual([]);
      expect(kept).toEqual(["are you there"]);
      expect(listeners()).toBe(0);
    }
  });

  test("unless the person lets it do things, every brain is asked with tools off, so none can click, type, open or change anything through the Buddy", async () => {
    core.answer.ai_ask = () => "a";
    for (const brain of BUDDY_BRAINS) {
      core.calls.length = 0;
      const answer = lensTalkPorts().ask(req(brain), () => undefined, new AbortController().signal);
      await settle();
      const sent = core.calls[0].args!.req as Record<string, unknown>;
      expect(sent).toEqual({ prompt: "PROMPT", context: {}, ...BRAIN_ROUTE[brain], allow_tools: false, handoff: false });
      fire(AI_EVENTS.done, { id: "a", provider: "p", model: "m" });
      expect(await answer).toBe("");
    }
    expect(listeners()).toBe(0);
  });

  // ── Doing things on the PC (src/buddy/talk/act.ts) ──
  const doer = (brain: BuddyBrain, acts = true) => {
    const moves: string[] = [], kept: string[] = [];
    const body = { setTalk: () => undefined, word: () => undefined, perform: (id: string) => void moves.push(id) };
    const runner = new TalkRunner(body, lensTalkPorts(), { name: "Pip", brain, speak: false, voice: "", acts, onKept: (t) => void kept.push(t) });
    return { runner, moves, kept };
  };
  const cmds = () => core.calls.map((c) => c.cmd);
  const CLICK = { action: "use_app", args: { say: "click Save" }, confidence: 0.95, summary: 'Click "Save"' };

  test("a plain command runs at once with no model, shows its step, and can be undone", async () => {
    core.calls.length = 0;
    core.answer.ai_pc_intent = () => CLICK;
    core.answer.ai_run_intent = () => "r1";
    core.answer.control_undo_all = () => ({ undone: ["u1"], text: "Undid it." });
    const { runner } = doer("claude");
    runner.send("click Save");
    await settle();
    expect(cmds()).toEqual(["magic_get", "ai_pc_intent", "ai_run_intent"]);
    expect(core.calls[2].args).toEqual({ intent: CLICK });
    fire(AI_EVENTS.toolProposal, { id: "r1", call_id: "c", tool: "lens_pc_do", args: {}, summary: "Do 1 step in Notepad", risk: "confirm" });
    expect(bubbleOf(runner.now())).toEqual({ kind: "thinking", text: "Needs your OK: Do 1 step in Notepad" });
    fire(AI_EVENTS.toolResult, { id: "r1", call_id: "c", ok: true, message: "Done", undo_id: "u1" });
    expect(runner.now().waits).toBe(false);
    fire(AI_EVENTS.delta, { id: "r1", text: 'Clicked "Save" in Notepad.' });
    fire(AI_EVENTS.done, { id: "r1", provider: "script", model: "" });
    await settle();
    expect(bubbleOf(runner.now())?.text).toBe('Clicked "Save" in Notepad.');
    expect(runner.now().undo).toEqual(["u1"]);
    runner.undo();
    await settle();
    expect(core.calls.at(-1)).toEqual({ cmd: "control_undo_all", args: { ids: ["u1"] } });
    expect(bubbleOf(runner.now())?.text).toBe("Undid it.");
    expect(runner.now().undo).toEqual([]);
    expect(listeners()).toBe(0);
  });

  test("a command that fails says why, hands the words back and is cancelled by Stop", async () => {
    core.answer.ai_pc_intent = () => CLICK;
    core.answer.ai_run_intent = () => "r2";
    const a = doer("lens");
    a.runner.send("click Save");
    await settle();
    fire(AI_EVENTS.done, { id: "r2", provider: "script", model: "", error: 'Nothing called "Save" is showing.' });
    await settle();
    expect(a.runner.now().trouble).toBe('Nothing called "Save" is showing.');
    expect(a.kept).toEqual(["click Save"]);
    core.calls.length = 0;
    a.runner.send("click Save");
    await settle();
    a.runner.stop();
    await settle();
    expect(cmds()).toContain("ai_cancel");
    expect(listeners()).toBe(0);
  });

  test("anything longer goes to the brain, with Lens's tools where it can use them", async () => {
    core.answer.ai_pc_intent = () => null;
    // Lens Core read only half of it, so it is a guess (src-tauri/src/ai/mod.rs GUESS).
    core.answer.ai_intent = () => ({ action: "open_app", args: { name: "Spotify" }, confidence: 0.6, summary: "Open Spotify" });
    core.answer.ai_ask = () => "m1";
    for (const brain of ["claude", "chatgpt", "gemini", "local", "claude-plan"] as const) {
      core.calls.length = 0;
      const { runner } = doer(brain);
      runner.send("open Spotify and find something calm");
      await settle();
      const sent = core.calls.find((c) => c.cmd === "ai_ask")!.args!.req as { allow_tools: boolean; prompt: string };
      expect(sent.allow_tools).toBe(true);
      expect(sent.prompt).toContain("You can do things on this PC");
      fire(AI_EVENTS.toolProposal, { id: "m1", call_id: "c", tool: "launch_app", args: {}, summary: "Open Spotify", risk: "low" });
      expect(runner.now().doing).toBe("Open Spotify");
      expect(runner.now().waits).toBe(false);
      fire(AI_EVENTS.done, { id: "m1", provider: "p", model: "m" });
      await settle();
      // It did as it was asked and added nothing: that is an answer, not a fault.
      expect(bubbleOf(runner.now())?.text).toBe("Done.");
    }
    // Nothing waited for an OK, so no card was brought up.
    expect(cmds()).not.toContain("approval_show");
  });

  test("a step that waits for an OK brings up its card, whoever answers, because no window the Buddy is in draws one", async () => {
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => null;
    core.answer.approval_show = () => null;
    core.answer.ai_ask = () => "w1";
    for (const acts of [true, false]) {
      core.calls.length = 0;
      const { runner } = doer("claude", acts);
      runner.send("write to Sam that I am late");
      await settle();
      // With the switch off, sending the talk to Claude is itself a step that can wait.
      fire(AI_EVENTS.toolProposal, { id: "w1", call_id: "c", tool: "x", args: {}, summary: "Send 2 messages to Claude", risk: "confirm" });
      await settle();
      expect(cmds().filter((c) => c === "approval_show")).toHaveLength(1);
      expect(bubbleOf(runner.now())).toEqual({ kind: "thinking", text: "Needs your OK: Send 2 messages to Claude" });
      fire(AI_EVENTS.toolResult, { id: "w1", call_id: "c", ok: true, message: "" });
      fire(AI_EVENTS.delta, { id: "w1", text: "Written." });
      fire(AI_EVENTS.done, { id: "w1", provider: "claude", model: "m" });
      await settle();
      expect(bubbleOf(runner.now())?.text).toBe("Written.");
    }
  });

  test("Claude on a Claude plan keeps one Claude Code open for a talk, and is told only what is new", async () => {
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => null;
    core.answer.ai_talk_ready = () => null;
    core.answer.ai_talk_over = () => null;
    core.answer.ai_ask = () => "k1";
    core.calls.length = 0;
    const { runner } = doer("claude-plan");
    const asked = () => core.calls.filter((c) => c.cmd === "ai_ask").map((c) => c.args!.req as { prompt: string; talk: { id: string; more: string; which: string } });
    const say = async (text: string, reply: string) => {
      const before = asked().length;
      runner.send(text);
      // The first question loads the Guide, which takes as long as it takes.
      for (let i = 0; i < 200 && asked().length === before; i++) await settle();
      fire(AI_EVENTS.delta, { id: "k1", text: reply });
      fire(AI_EVENTS.done, { id: "k1", provider: "claude", model: "claude-plan" });
      await settle();
    };
    runner.ready();
    await settle();
    expect(core.calls).toEqual([{ cmd: "ai_talk_ready", args: { talk: { id: expect.any(String), more: "", which: "balanced" }, allowTools: true } }]);
    const { id } = core.calls[0].args!.talk as { id: string };
    await say("tell me about otters in rivers", "They hold hands.");
    await say("and where do they sleep then", "On their backs.");
    expect(asked().map((a) => [a.talk.id, a.talk.which])).toEqual([[id, "balanced"], [id, "balanced"]]);
    expect(asked()[1].talk.more).toContain("Person: and where do they sleep then");
    expect(asked()[1].talk.more).not.toContain("They hold hands.");
    // The whole talk goes along too, for a Claude Code that had to start again.
    expect(asked()[1].prompt).toContain("Pip: They hold hands.");
    runner.clear();
    await settle();
    expect(core.calls.at(-1)).toEqual({ cmd: "ai_talk_over", args: { id } });
  });

  test("several things Lens can do run at once, with no brain", async () => {
    core.calls.length = 0;
    const ROW = { action: "several", args: { say: "mute Spotify and hide the Dock", steps: ["app_volume", "change_setting"] }, confidence: 0.88, summary: "Mute Spotify, then hide the Dock" };
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => ROW;
    core.answer.ai_run_intent = () => "r3";
    const { runner } = doer("claude");
    runner.send("mute Spotify and hide the Dock");
    await settle();
    expect(core.calls.at(-1)).toEqual({ cmd: "ai_run_intent", args: { intent: ROW } });
    fire(AI_EVENTS.delta, { id: "r3", text: "Muted Spotify. The Dock hides itself now." });
    fire(AI_EVENTS.done, { id: "r3", provider: "script", model: "" });
    await settle();
    expect(bubbleOf(runner.now())?.text).toBe("Muted Spotify. The Dock hides itself now.");
  });

  test("an app this PC hasn't got: a brain is asked, and with none Lens says it isn't there", async () => {
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => ({ action: "open_app", args: { name: "photoshop", _not_here: true }, confidence: 0.6, summary: "Open Photoshop" });
    core.answer.ai_run_intent = () => "r4";
    core.answer.ai_ask = () => "m2";
    core.calls.length = 0;
    const asks = doer("claude");
    asks.runner.send("open Photoshop");
    await settle();
    expect(cmds()).toContain("ai_ask");
    expect(cmds()).not.toContain("ai_run_intent");
    asks.runner.stop();
    core.calls.length = 0;
    const alone = doer("lens");
    alone.runner.send("open Photoshop");
    await settle();
    fire(AI_EVENTS.done, { id: "r4", provider: "script", model: "", error: 'No installed app called "photoshop".' });
    await settle();
    expect(alone.runner.now().trouble).toBe('No installed app called "photoshop".');
    // Half of a sentence is never tried on its own.
    core.answer.ai_intent = () => ({ action: "open_app", args: { name: "notepad" }, confidence: 0.6, summary: "Open Notepad" });
    core.calls.length = 0;
    alone.runner.send("open Notepad and write a poem");
    await settle();
    expect(cmds()).not.toContain("ai_run_intent");
    expect(listeners()).toBe(0);
  });

  test("switched off, it only talks and adds up, and never looks for a command in another app", async () => {
    core.calls.length = 0;
    core.answer.ai_pc_intent = () => CLICK;
    core.answer.ai_intent = () => ({ action: "set_volume", args: { level: 30 }, confidence: 0.95, summary: "Volume 30" });
    const { runner } = doer("lens", false);
    runner.send("volume 30");
    await settle();
    expect(cmds()).toEqual(["ai_intent"]);
    core.answer.ai_intent = () => ({ action: "calculate", args: { result: 4 }, confidence: 0.97, summary: "2+2 = 4" });
    core.answer.ai_run_intent = () => "s1";
    runner.send("2+2");
    await settle();
    expect(cmds()).toContain("ai_run_intent");
    runner.stop();
  });

  test("asked to say when something has happened, it hands the whole sentence to Lens", async () => {
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => null;
    for (const say of [
      "tell me when Blender closes", "Let me know when the download is done.", "tell me when it's finished", "when the battery is at 80%, tell me", "wait for Blender to finish and let me know",
      "keep an eye on the render and tell me when it's done", "tell me when I'm back online", "tell me when this song is over", "what are you waiting for?", "stop waiting", "stop waiting for Blender", "never mind the download",
      "don't tell me when Blender closes", "wake me when the download is done",
    ]) {
      core.calls.length = 0;
      const { runner, moves } = doer("lens");
      runner.send(say);
      for (let i = 0; i < 200 && runner.now().phase === "thinking"; i++) await settle();
      const read = core.calls.find((c) => c.cmd === "ai_intent" || c.cmd === "ai_pc_intent");
      expect([say, read?.args]).toMatchObject([say, { text: say }]);
      expect([say, moves]).toEqual([say, []]);
    }
  });

  test('"stop" is first of all to what Lens is about to do, whatever the Buddy may do itself', async () => {
    const LINE = "Lens won't close Notepad when it is 14:05.";
    const STOP = { action: "waiting", args: { do: "stop", for: "the notice that is up" }, confidence: 1, summary: "Don't close Notepad" };
    core.answer.ai_run_intent = () => "n1";
    for (const say of ["stop", "Stop!", "Pip, stop it", "cancel that", "no", "wait", "never mind"]) {
      core.answer.ai_intent = () => STOP;
      core.calls.length = 0;
      const { runner } = doer("lens", false);
      runner.send(say);
      await settle();
      expect(cmds()).toEqual(["ai_intent", "ai_run_intent"]);
      fire(AI_EVENTS.delta, { id: "n1", text: LINE });
      fire(AI_EVENTS.done, { id: "n1", provider: "script", model: "" });
      await settle();
      expect([say, runner.now().reply]).toEqual([say, LINE]);
      expect(runner.now().turns.map((t) => t.text)).toEqual([say, LINE]);
    }
    // With nothing up it is to the Buddy, which is doing nothing.
    core.answer.ai_intent = () => null;
    core.calls.length = 0;
    const { runner } = doer("lens", false);
    runner.send("stop");
    await settle();
    expect(cmds()).toEqual(["ai_intent"]);
    expect(runner.now()).toMatchObject({ phase: "idle", reply: "", turns: [] });
    expect(listeners()).toBe(0);
  });

  test("its own moves need no brain, and the built-in brain answers a greeting instead of a help text", async () => {
    core.calls.length = 0;
    core.answer.ai_pc_intent = () => null;
    core.answer.ai_intent = () => null;
    const { runner, moves } = doer("lens");
    runner.send("Can you wave for me?");
    await settle();
    expect(moves).toEqual(["hello"]);
    expect(core.calls).toEqual([]);
    runner.send("hello");
    await settle();
    expect(bubbleOf(runner.now())?.text).toBe("Hello. I'm Pip. Tell me what to do.");
    expect(cmds()).not.toContain("ai_ask");
  });

  test("words that arrive before Lens Core has named the request are not lost, and other requests' are not taken", async () => {
    let name = (_id: string) => {};
    core.answer.ai_ask = () => new Promise<string>((r) => void (name = r));
    const texts: string[] = [];
    const answer = lensTalkPorts().ask(req("lens"), (t) => void texts.push(t), new AbortController().signal);
    await settle();
    fire(AI_EVENTS.delta, { id: "other", text: "NOT MINE" });
    fire(AI_EVENTS.delta, { id: "a2", text: "Quick " });
    fire(AI_EVENTS.done, { id: "a2", provider: "script", model: "" });
    // Another request finishes in the same moment. It must not hide this one's ending.
    fire(AI_EVENTS.done, { id: "other", provider: "cloud", model: "m" });
    fire(AI_EVENTS.delta, { id: "a2", text: "ignored: it came after the end" });
    expect(texts).toEqual([]);
    name("a2");
    expect(await answer).toBe("Quick ignored: it came after the end");
    expect(listeners()).toBe(0);
  });

  test("an answer that fails in Lens Core says why", async () => {
    core.answer.ai_ask = () => "a3";
    const answer = lensTalkPorts().ask(req("claude"), () => undefined, new AbortController().signal);
    await settle();
    fire(AI_EVENTS.delta, { id: "a3", text: "Hal" });
    fire(AI_EVENTS.done, { id: "a3", provider: "claude", model: "m", error: "Add a Claude key in Settings › Lens Magic." });
    await expect(answer).rejects.toThrow("Add a Claude key in Settings › Lens Magic.");
    expect(listeners()).toBe(0);
  });

  test("with no Lens behind it, the ask fails plainly and leaves nothing listening", async () => {
    const answer = lensTalkPorts().ask(req("claude"), () => undefined, new AbortController().signal);
    await expect(answer).rejects.toThrow("no backend");
    expect(listeners()).toBe(0);
  });

  test("stopping cancels the request in Lens Core", async () => {
    core.answer.ai_ask = () => "a4";
    core.answer.ai_cancel = () => true;
    const stopper = new AbortController();
    const texts: string[] = [];
    const answer = lensTalkPorts().ask(req("claude"), (t) => void texts.push(t), stopper.signal);
    await settle();
    fire(AI_EVENTS.delta, { id: "a4", text: "Once" });
    stopper.abort();
    await expect(answer).rejects.toThrow("Stopped.");
    expect(core.calls.filter((c) => c.cmd === "ai_cancel")).toEqual([{ cmd: "ai_cancel", args: { id: "a4" } }]);
    expect(listeners()).toBe(0);
    // Words still on their way are dropped.
    fire(AI_EVENTS.delta, { id: "a4", text: " upon" });
    expect(texts).toEqual(["Once"]);
  });

  test("stopped before Lens Core has named the request: it is cancelled as soon as it has a name", async () => {
    let name = (_id: string) => {};
    core.answer.ai_ask = () => new Promise<string>((r) => void (name = r));
    core.answer.ai_cancel = () => true;
    const stopper = new AbortController();
    const answer = lensTalkPorts().ask(req("claude"), () => undefined, stopper.signal);
    await settle();
    stopper.abort();
    await expect(answer).rejects.toThrow("Stopped.");
    expect(core.calls.map((c) => c.cmd)).toEqual(["ai_ask"]);
    name("a5");
    await settle();
    expect(core.calls.filter((c) => c.cmd === "ai_cancel")).toEqual([{ cmd: "ai_cancel", args: { id: "a5" } }]);
    expect(listeners()).toBe(0);
  });

  test("stopped before it began: Lens Core is never asked", async () => {
    core.answer.ai_ask = () => "never";
    // Stopped in the same breath, before anything was listening.
    const stopper = new AbortController();
    const answer = lensTalkPorts().ask(req("claude"), () => undefined, stopper.signal);
    stopper.abort();
    await expect(answer).rejects.toThrow("Stopped.");
    await settle();
    // Stopped before it was even called.
    const already = new AbortController();
    already.abort();
    await expect(lensTalkPorts().ask(req("claude"), () => undefined, already.signal)).rejects.toThrow("Stopped.");
    await settle();
    expect(core.calls).toEqual([]);
    expect(listeners()).toBe(0);
  });

  test("a stop after the answer is whole asks Lens Core for nothing", async () => {
    core.answer.ai_ask = () => "a6";
    core.answer.ai_cancel = () => true;
    const stopper = new AbortController();
    const answer = lensTalkPorts().ask(req("claude"), () => undefined, stopper.signal);
    await settle();
    fire(AI_EVENTS.delta, { id: "a6", text: "Done." });
    fire(AI_EVENTS.done, { id: "a6", provider: "claude", model: "m" });
    expect(await answer).toBe("Done.");
    // The same stop is later used to cut the voice short.
    stopper.abort();
    await settle();
    expect(core.calls.map((c) => c.cmd)).toEqual(["ai_ask"]);
    expect(logged).toEqual([]);
  });
});

// ── The Claude plan brain: your own Claude Code, headless ──────────────────────────────────────

describe("the Claude plan brain's setup", () => {
  const state = (over: Partial<PlanState> = {}): PlanState => ({ installed: false, npmOnly: false, signedIn: false, otherSignIn: false, ...over });

  test("what Lens Core hands back is read as a state, and anything else as not known", () => {
    expect(readPlan({ installed: true, npmOnly: false, signedIn: true, otherSignIn: false })).toEqual(state({ installed: true, signedIn: true }));
    expect(readPlan({ installed: false })).toEqual(state());
    for (const odd of [null, undefined, "", "ready", 3, [], {}, { installed: "yes" }]) expect(readPlan(odd)).toBeNull();
    // Only a plain true counts.
    expect(readPlan({ installed: true, signedIn: "true", otherSignIn: 1, npmOnly: null })).toEqual(state({ installed: true }));
  });

  test("ready means Claude Code is there and signed in, by the same rule Lens chat uses", () => {
    for (const installed of [false, true]) for (const npmOnly of [false, true]) for (const signedIn of [false, true]) for (const otherSignIn of [false, true]) {
      const s = { installed, npmOnly, signedIn, otherSignIn };
      expect({ s, ready: planReady(s) }).toEqual({ s, ready: chatPlanReady(s) });
    }
    expect(planReady(null)).toBe(false);
    expect(planReady(undefined)).toBe(false);
  });

  test("the step to show: checking, get it, sign in, ready, or couldn't find out", () => {
    expect(planStep(false, null)).toBe("checking");
    expect(planStep(false, state({ installed: true, signedIn: true }))).toBe("checking");
    expect(planStep(true, null)).toBe("unknown");
    expect(planStep(true, state())).toBe("get");
    expect(planStep(true, state({ npmOnly: true }))).toBe("get");
    expect(planStep(true, state({ installed: true }))).toBe("sign-in");
    expect(planStep(true, state({ installed: true, signedIn: true }))).toBe("ready");
    expect(planStep(true, state({ installed: true, otherSignIn: true }))).toBe("ready");
    // A sign-in means nothing while the program isn't there.
    expect(planStep(true, state({ signedIn: true }))).toBe("get");
  });

  test("the install command is the one Lens chat's setup gives", () => {
    const chat = readFileSync(new URL("../browser/ChatPage.tsx", import.meta.url), "utf8");
    expect(chat).toContain(`export const CLAUDE_CODE_WINGET = ${JSON.stringify(CLAUDE_CODE_INSTALL)};`);
  });

  test("its words are plain, and say what Lens does and what it never sees", () => {
    for (const [key, line] of Object.entries(PLAN_COPY)) {
      expect({ key, ok: line.length > 0 && line.trim() === line && !/[!—]/.test(line) }).toEqual({ key, ok: true });
    }
    expect(PLAN_COPY.what).toContain("your own Claude Code");
    // Claude Code's own tools (files, a terminal) are never on. Lens's are, when the person lets it do things.
    expect(PLAN_COPY.what).toContain("with Lens's tools in place of its own");
    expect(PLAN_COPY.what).toContain("Lens never sees your sign-in");
    // Keys are short verbs.
    for (const key of [PLAN_COPY.copy, PLAN_COPY.copied, PLAN_COPY.signInKey, PLAN_COPY.again]) expect(key.split(" ").length).toBeLessThanOrEqual(3);
  });

  test("the setup starts by checking, then shows what Claude Code said", async () => {
    let answer: PlanState | null = state();
    let asks = 0;
    const watch = new PlanWatch({ status: async () => (asks++, answer) });
    expect(watch.now()).toEqual({ step: "checking", state: null, checking: false });
    const first = watch.check();
    expect(watch.now()).toEqual({ step: "checking", state: null, checking: true });
    await first;
    expect(watch.now()).toEqual({ step: "get", state: state(), checking: false });
    // The person installs it and comes back: the first step is ticked and the second is next.
    answer = state({ installed: true });
    await watch.check();
    expect(watch.now().step).toBe("sign-in");
    answer = state({ installed: true, signedIn: true });
    await watch.check();
    expect(watch.now()).toEqual({ step: "ready", state: answer, checking: false });
    expect(asks).toBe(3);
  });

  test("one check runs at a time: a second ask while one is on its way waits for the same answer", async () => {
    let asks = 0;
    let land: (s: PlanState | null) => void = () => undefined;
    const watch = new PlanWatch({ status: () => (asks++, new Promise<PlanState | null>((r) => (land = r))) });
    const a = watch.check();
    const b = watch.check();
    const c = watch.check();
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(asks).toBe(1);
    land(state({ installed: true, otherSignIn: true }));
    await a;
    expect(watch.now().step).toBe("ready");
    // Once that one is home, the next ask is a new one.
    const d = watch.check();
    expect(d).not.toBe(a);
    expect(asks).toBe(2);
    land(null);
    await d;
    expect(watch.now()).toEqual({ step: "unknown", state: null, checking: false });
  });

  test("a check that fails is told once, shows that Lens couldn't find out, and can be tried again", async () => {
    const failed: unknown[] = [];
    let fail = true;
    const watch = new PlanWatch(
      {
        status: async () => {
          if (fail) throw new Error("no backend");
          return state({ installed: true, signedIn: true });
        },
      },
      (e) => void failed.push(e),
    );
    await watch.check();
    expect(watch.now()).toEqual({ step: "unknown", state: null, checking: false });
    expect(failed.map(String)).toEqual(["Error: no backend"]);
    fail = false;
    await watch.check();
    expect(watch.now().step).toBe("ready");
    expect(failed).toHaveLength(1);
    // A port that throws before it even returns a promise is the same failure, not a crash.
    const broken = new PlanWatch({ status: () => { throw new Error("gone"); } }, (e) => void failed.push(e));
    await broken.check();
    expect(broken.now().step).toBe("unknown");
    expect(failed).toHaveLength(2);
  });

  test("whoever is watching is told about each change, and what they read stays the same object in between", async () => {
    const watch = new PlanWatch({ status: async () => state() });
    let told = 0;
    const stop = watch.watch(() => void told++);
    const before = watch.now();
    expect(watch.now()).toBe(before);
    await watch.check();
    // Once for "checking", once for the answer.
    expect(told).toBe(2);
    const after = watch.now();
    expect(after).not.toBe(before);
    expect(watch.now()).toBe(after);
    stop();
    await watch.check();
    expect(told).toBe(2);
  });

  test("inside Lens it asks Lens Core, which asks Claude Code; the sign-in is Claude Code's own", async () => {
    core.answer.claude_plan_status = () => ({ installed: true, npmOnly: false, signedIn: false, otherSignIn: false });
    core.answer.claude_plan_sign_in = () => null;
    const port = lensPlanPort();
    expect(await port.status()).toEqual(state({ installed: true }));
    await port.signIn();
    expect(core.calls).toEqual([{ cmd: "claude_plan_status" }, { cmd: "claude_plan_sign_in" }]);
    // A Lens Core that answers nothing: the state is not known, and none is made up.
    core.answer.claude_plan_status = () => null;
    expect(await port.status()).toBeNull();
    // No Lens Core at all: the check fails, and whoever asked decides what to show.
    delete core.answer.claude_plan_status;
    await expect(port.status()).rejects.toThrow("no backend");
  });

  test("Copy writes the command and nothing else, and a window with no clipboard refuses without throwing", async () => {
    const port = lensPlanPort();
    const had = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const written: string[] = [];
    const give = (clipboard: unknown) => Object.defineProperty(navigator, "clipboard", { configurable: true, value: clipboard });
    try {
      give({ writeText: (text: string) => (written.push(text), Promise.resolve()) });
      await port.copy(CLAUDE_CODE_INSTALL);
      expect(written).toEqual([CLAUDE_CODE_INSTALL]);
      // Denied by the window: the refusal reaches whoever asked.
      give({ writeText: () => Promise.reject(new Error("denied")) });
      await expect(port.copy(CLAUDE_CODE_INSTALL)).rejects.toThrow("denied");
      // No clipboard at all: still a refusal, never an error thrown at the key that was pressed.
      give(undefined);
      let asked: Promise<void> | null = null;
      expect(() => void (asked = port.copy(CLAUDE_CODE_INSTALL))).not.toThrow();
      await expect(asked!).rejects.toBeDefined();
    } finally {
      if (had) Object.defineProperty(navigator, "clipboard", had);
      else delete (navigator as unknown as { clipboard?: unknown }).clipboard;
    }
  });
});

describe("inside Lens: speaking through Lens Voice", () => {
  const speak = lensTalkPorts().speak!;
  const say = (text: string, signal: AbortSignal = new AbortController().signal) => {
    const words: number[] = [];
    let over = false;
    const done = speak(text, { voice: "", onWord: (i) => void words.push(i), signal }).then(() => void (over = true));
    return { words, done, get over() { return over; } };
  };

  test("it says the line and follows that line's words, and nothing is left listening afterwards", async () => {
    core.answer.voice_say = () => 7;
    const line = say("Hello there, friend.");
    await settle();
    expect(core.calls).toEqual([{ cmd: "voice_say", args: { text: "Hello there, friend." } }]);
    fire(VOICE_EVENTS.speech, { id: 7, word: 0, done: false, interrupted: false });
    fire(VOICE_EVENTS.speech, { id: 7, word: 1, done: false, interrupted: false });
    fire(VOICE_EVENTS.speech, { id: 7, word: 2, done: false, interrupted: false });
    expect(line.words).toEqual([0, 1, 2]);
    expect(line.over).toBe(false);
    fire(VOICE_EVENTS.speech, { id: 7, word: 2, done: true, interrupted: false });
    await line.done;
    expect(listeners()).toBe(0);
    // Real words were reported, so no guess was left running.
    expect(clock.timers).toEqual([]);
  });

  test("another line Lens is saying does not move the Buddy's mouth or end its turn", async () => {
    core.answer.voice_say = () => 7;
    const line = say("Hello there, friend.");
    await settle();
    fire(VOICE_EVENTS.speech, { id: 6, word: 4, done: false, interrupted: false });
    fire(VOICE_EVENTS.speech, { id: 6, word: 5, done: true, interrupted: false });
    await settle();
    expect(line.words).toEqual([]);
    expect(line.over).toBe(false);
    fire(VOICE_EVENTS.speech, { id: 7, word: 0, done: false, interrupted: false });
    expect(line.words).toEqual([0]);
    // A stop names no line: it ends whichever one was being said, and by now that is this one.
    fire(VOICE_EVENTS.speech, { id: 0, word: 0, done: true, interrupted: true });
    await line.done;
    expect(listeners()).toBe(0);
  });

  test("words that arrive before the line has its number wait for it; the stop of the line before is not kept", async () => {
    let number = (_id: number) => {};
    core.answer.voice_say = () => new Promise<number>((r) => void (number = r));
    const line = say("Hello there, friend.");
    await settle();
    // Saying a new line stops the one before it. That stop is the old line's, not this one's.
    fire(VOICE_EVENTS.speech, { id: 0, word: 0, done: true, interrupted: true });
    fire(VOICE_EVENTS.speech, { id: 9, word: 0, done: false, interrupted: false });
    fire(VOICE_EVENTS.speech, { id: 8, word: 3, done: false, interrupted: false });
    expect(line.words).toEqual([]);
    number(9);
    await settle();
    expect(line.words).toEqual([0]);
    expect(line.over).toBe(false);
    fire(VOICE_EVENTS.speech, { id: 9, word: 0, done: true, interrupted: false });
    await line.done;
  });

  test("stopping cuts Lens's voice at once", async () => {
    core.answer.voice_say = () => 7;
    core.answer.voice_stop_speaking = () => undefined;
    const stopper = new AbortController();
    const line = say("Hello there, friend.", stopper.signal);
    await settle();
    fire(VOICE_EVENTS.speech, { id: 7, word: 0, done: false, interrupted: false });
    stopper.abort();
    await line.done;
    expect(core.calls.map((c) => c.cmd)).toEqual(["voice_say", "voice_stop_speaking"]);
    expect(listeners()).toBe(0);
    // Its last word arrives late and goes nowhere.
    fire(VOICE_EVENTS.speech, { id: 7, word: 1, done: false, interrupted: false });
    expect(line.words).toEqual([0]);
  });

  test("a stop after the line is over does not cut off whatever Lens says next", async () => {
    core.answer.voice_say = () => 7;
    core.answer.voice_stop_speaking = () => undefined;
    const stopper = new AbortController();
    const line = say("Hello.", stopper.signal);
    await settle();
    fire(VOICE_EVENTS.speech, { id: 7, word: 0, done: true, interrupted: false });
    await line.done;
    stopper.abort();
    await settle();
    expect(core.calls.map((c) => c.cmd)).toEqual(["voice_say"]);
  });

  test("stopped before it began: nothing is said and nobody is left waiting", async () => {
    core.answer.voice_say = () => 7;
    const already = new AbortController();
    already.abort();
    const line = say("Hello.", already.signal);
    await line.done;
    await settle();
    expect(core.calls).toEqual([]);
    expect(listeners()).toBe(0);
    expect(line.words).toEqual([]);
  });

  test("with no voice on this PC the words still appear, at a reading pace, and it is logged once", async () => {
    const text = "One two three.";
    const all = wordsOf(text);
    const line = say(text);
    await settle();
    expect(line.words).toEqual([0]);
    await clock.pass(wordMs(all[0]) - 1);
    expect(line.words).toEqual([0]);
    await clock.pass(1);
    expect(line.words).toEqual([0, 1]);
    await clock.pass(wordMs(all[1]));
    expect(line.words).toEqual([0, 1, 2]);
    expect(line.over).toBe(false);
    await clock.pass(wordMs(all[2]));
    await line.done;
    expect(logged).toEqual(["Lens Buddy: couldn't speak the answer (no backend)."]);
    expect(listeners()).toBe(0);
    expect(clock.timers).toEqual([]);
  });

  test("a voice that says the line but reports no words: they are shown by a guess after a short wait", async () => {
    core.answer.voice_say = () => 5;
    const line = say("One two three four.");
    await settle();
    await clock.pass(SPEECH_WAIT_MS - 1);
    expect(line.words).toEqual([]);
    await clock.pass(1);
    expect(line.words).toEqual([0]);
    await clock.pass(wordMs("One"));
    expect(line.words).toEqual([0, 1]);
    // The voice reports a word after all: from here it is followed, and the guess stops.
    fire(VOICE_EVENTS.speech, { id: 5, word: 3, done: false, interrupted: false });
    expect(line.words).toEqual([0, 1, 3]);
    await clock.pass(60_000);
    expect(line.words).toEqual([0, 1, 3]);
    expect(line.over).toBe(false);
    fire(VOICE_EVENTS.speech, { id: 5, word: 3, done: true, interrupted: false });
    await line.done;
    expect(clock.timers).toEqual([]);
  });

  test("a guess that is stopped stops", async () => {
    const stopper = new AbortController();
    core.answer.voice_stop_speaking = () => undefined;
    const line = say("One two three four five six.", stopper.signal);
    await settle();
    await clock.pass(wordMs("One"));
    expect(line.words).toEqual([0, 1]);
    stopper.abort();
    await line.done;
    await clock.pass(60_000);
    expect(line.words).toEqual([0, 1]);
    expect(clock.timers).toEqual([]);
  });
});

// ── The browser preview: stand-ins for the brain, the voice and the microphone ─────────────────

function fakeTts() {
  const said: { text: string; opts?: { voice?: string }; resolve: (v: { playedMs: number }) => void; reject: (e: unknown) => void }[] = [];
  let position: ((e: { ms: number; line: number }) => void) | null = null;
  const fake = {
    said,
    stops: 0,
    at: (ms: number) => position?.({ ms, line: 0 }),
    following: () => position !== null,
    tts: {
      speak: (text, opts) => new Promise((resolve, reject) => void said.push({ text, opts, resolve, reject })),
      stop: async () => void fake.stops++,
      onPosition: (h) => {
        position = h;
        return () => {
          if (position === h) position = null;
        };
      },
    } as Tts,
  };
  return fake;
}

function fakeDictation(start: () => Promise<void> = async () => {}) {
  const on = { partial: new Set<(e: { text: string }) => void>(), final: new Set<(e: { text: string }) => void>(), state: new Set<(e: { state: string; reason?: string }) => void>() };
  const fake = {
    starts: 0,
    stops: 0,
    /** What the platform still has to say when it is asked to stop. */
    lastWords: "",
    partial: (text: string) => on.partial.forEach((h) => h({ text })),
    final: (text: string) => on.final.forEach((h) => h({ text })),
    state: (state: string, reason?: string) => on.state.forEach((h) => h({ state, reason })),
    listeners: () => on.partial.size + on.final.size + on.state.size,
    d: {
      start: () => {
        fake.starts++;
        return start();
      },
      stop: async () => {
        fake.stops++;
        if (fake.lastWords) fake.final(fake.lastWords);
      },
      onPartial: (h) => (on.partial.add(h), () => void on.partial.delete(h)),
      onFinal: (h) => (on.final.add(h), () => void on.final.delete(h)),
      onState: (h) => (on.state.add(h), () => void on.state.delete(h)),
    } as Dictation,
  };
  return fake;
}

const coded = (code: string) => Object.assign(new Error(code), { code });
function hearing() {
  const heard = { partial: [] as string[], final: [] as string[], kept: [] as string[], trouble: [] as string[], back: [] as string[] };
  const on: ListenHandlers = {
    partial: (t) => void heard.partial.push(t),
    final: (t) => void heard.final.push(t),
    kept: (t) => void heard.kept.push(t),
    trouble: (t, had) => {
      heard.trouble.push(t);
      heard.back.push(had ?? "");
    },
  };
  return { heard, on };
}

describe("the preview: a talk without Lens", () => {
  test("with nothing to lean on it still talks: Lens answers with a few stock lines, typed, shown and not spoken", async () => {
    const gone: string[] = [];
    const ports = previewTalkPorts(NO_CAPABILITIES, (what) => void gone.push(what));
    expect(ports.brains).toEqual(["lens"]);
    expect(ports.speak).toBeNull();
    expect(ports.listen).toBeNull();
    expect(ports.voices).toEqual([]);
    const texts: string[] = [];
    let whole = "";
    void ports.ask(req("lens"), (t) => void texts.push(t), new AbortController().signal).then((t) => void (whole = t));
    // A short pause first, so thinking can be seen.
    await clock.pass(400);
    expect(texts).toEqual([]);
    await clock.pass(5000);
    expect(whole).toBe(stockReply("hi", "Pip"));
    // It arrived a couple of words at a time, each report holding everything so far.
    expect(texts.length).toBeGreaterThan(2);
    texts.forEach((t, i) => expect(t.startsWith(texts[Math.max(0, i - 1)]) || i === 0).toBe(true));
    expect(texts[texts.length - 1]).toBe(whole);
    expect(gone).toEqual([]);
    expect(clock.timers).toEqual([]);
  });

  test("a stock answer can be stopped, and then nothing more arrives", async () => {
    const ports = previewTalkPorts(NO_CAPABILITIES, () => undefined);
    const stopper = new AbortController();
    const texts: string[] = [];
    const answer = ports.ask(req("lens"), (t) => void texts.push(t), stopper.signal);
    const failed = answer.then(() => "", (e: Error) => e.message);
    await clock.pass(500);
    stopper.abort();
    expect(await failed).toBe("Stopped.");
    const sofar = texts.length;
    await clock.pass(5000);
    expect(texts).toHaveLength(sofar);
    expect(clock.timers).toEqual([]);
  });

  test("the stock lines are plain, say who is speaking, and own up to being only a few", () => {
    expect(stockReply("Hello", "Juno")).toBe("Hello. I'm Juno. It's good to see you.");
    expect(stockReply("who are you?", "Juno")).toContain("I'm Juno, a Lens Buddy");
    expect(stockReply("What can you do", "Pip")).toContain("Lens Magic is the one to ask");
    expect(stockReply("can you dance", "Pip")).toContain("Moves panel");
    expect(stockReply("thanks", "Pip")).toBe("Any time.");
    expect(stockReply("what is the capital of France", "Pip")).toBe("In this preview, Lens only knows a few lines. Pick Claude in the Talk panel and I'll answer properly.");
    for (const say of ["hello", "who are you", "help", "wave", "thank you", "anything else"]) {
      const line = stockReply(say, "Pip");
      expect(line).not.toContain("!");
      expect(line).not.toContain("—");
      expect(tidyReply(line, "Pip")).toBe(line);
      expect(wordsOf(line).length).toBeLessThan(30);
    }
  });

  test("where the page can ask Claude, Claude answers for real, and comes first", async () => {
    const calls: { input: string; opts: Parameters<Sample>[1] }[] = [];
    const sample: Sample = async (input, opts) => {
      calls.push({ input, opts });
      opts?.onText?.({ text: "Hel" });
      opts?.onText?.({ text: "Hello." });
      return { text: "Hello.", truncated: false };
    };
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, sample }, () => undefined);
    expect(ports.brains).toEqual(["claude", "lens"]);
    expect(ports.brainLine?.("claude")).toBe("Answers for real, right here in the preview.");
    expect(ports.brainLine?.("lens")).toBe("A few stock lines in this preview. In Lens it gives quick answers with no setup.");
    // A brain the preview has no words of its own for keeps its usual line.
    expect(ports.brainLine?.("gemini")).toBeNull();
    const stopper = new AbortController();
    const texts: string[] = [];
    expect(await ports.ask(req("claude", "THE PROMPT"), (t) => void texts.push(t), stopper.signal)).toBe("Hello.");
    expect(texts).toEqual(["Hel", "Hello."]);
    expect(calls).toHaveLength(1);
    expect(calls[0].input).toBe("THE PROMPT");
    // A quick model, a fresh answer each time, and the same stop.
    expect(calls[0].opts).toMatchObject({ modelTier: "quick", cache: false });
    expect(calls[0].opts?.signal).toBe(stopper.signal);
    // Lens is still the stock lines here, even with Claude to hand.
    void ports.ask(req("lens"), () => undefined, new AbortController().signal);
    await clock.pass(6000);
    expect(calls).toHaveLength(1);
  });

  test("the Claude plan brain is listed last, with its setup, says a browser can't start it, and never pretends to answer", async () => {
    const plan = { status: async () => null, signIn: async () => undefined, copy: async () => undefined };
    let asked = 0;
    const sample: Sample = async () => {
      asked++;
      return { text: "Hello.", truncated: false };
    };
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, sample }, () => undefined, plan);
    expect(ports.brains).toEqual(["claude", "lens", "claude-plan"]);
    expect(ports.plan).toBe(plan);
    expect(ports.brainLine?.("claude-plan")).toBe(PREVIEW_BRAIN_LINES["claude-plan"]!);
    expect(PREVIEW_BRAIN_LINES["claude-plan"]).toContain("can't start it");
    const texts: string[] = [];
    await expect(ports.ask(req("claude-plan"), (t) => void texts.push(t), new AbortController().signal)).rejects.toThrow(PLAN_NOT_HERE);
    // Claude through the page is not asked in its place, and no stock line stands in.
    expect(asked).toBe(0);
    expect(texts).toEqual([]);
    expect(troubleLine(new Error(PLAN_NOT_HERE))).toBe(PLAN_NOT_HERE);
    expect(previewTalkPorts(NO_CAPABILITIES, () => undefined, plan).brains).toEqual(["lens", "claude-plan"]);
    // Where the page has no setup to show, the brain isn't listed at all.
    expect(previewTalkPorts(NO_CAPABILITIES, () => undefined).brains).toEqual(["lens"]);
    expect(previewTalkPorts(NO_CAPABILITIES, () => undefined).plan).toBeNull();

    // Through a whole talk: the line is shown and the words go back to the person.
    const kept: string[] = [];
    const body = { setTalk: () => undefined, word: () => undefined };
    const runner = new TalkRunner(body, ports, { name: "Pip", brain: "claude-plan", speak: false, voice: "", onKept: (t) => void kept.push(t) });
    runner.send("hello");
    await settle();
    expect(runner.now().phase).toBe("idle");
    expect(runner.now().trouble).toBe(PLAN_NOT_HERE);
    expect(runner.now().turns).toEqual([]);
    expect(kept).toEqual(["hello"]);
  });

  test("when Claude can't answer, one plain line says why", async () => {
    const failing = (code: string, reason?: string): Sample => async () => {
      throw { code, message: "for developers, never shown", ...(reason ? { reason } : {}) };
    };
    const gone: string[] = [];
    const line = (code: string, reason?: string) =>
      previewTalkPorts({ ...NO_CAPABILITIES, sample: failing(code, reason) }, (what) => void gone.push(`${code}:${what}`))
        .ask(req("claude"), () => undefined, new AbortController().signal)
        .then(() => "", (e: Error) => e.message);
    expect(await line("not_granted")).toBe("Claude isn't allowed for this page, so Lens answers here. To change that, allow it in the page's permissions and open the page again.");
    expect(await line("sampling_disabled")).toBe("Claude can't be reached from this page, so Lens answers here.");
    expect(await line("rate_limited")).toBe("Claude is busy just now. Wait a moment, then ask again.");
    expect(await line("rate_limited", "usage_limit")).toBe("You've reached your Claude usage limit for now. Lens can still answer.");
    expect(await line("session_expired")).toBe("Sign in to Claude again, then ask once more.");
    expect(await line("refused")).toBe("Claude won't answer that one. Ask it another way.");
    expect(await line("upstream_error")).toBe("Claude couldn't answer just now. Try again in a moment.");
    expect(await line("anything_else")).toBe("Claude couldn't answer just now. Try again in a moment.");
    // What the capability says to developers is never shown to the person.
    for (const code of [...CLAUDE_GONE, "rate_limited", "session_expired", "refused", "x"]) {
      const said = await line(code);
      expect(said).not.toContain("!");
      expect(said).not.toContain("developers");
      expect(said.length).toBeLessThan(160);
    }
    // An Error that is not the capability's own shape reads the same as any other failure.
    expect(claudeLine(new Error("boom"))).toBe("Claude couldn't answer just now. Try again in a moment.");
    expect(claudeLine(undefined)).toBe("Claude couldn't answer just now. Try again in a moment.");
  });

  test("where Claude is not to be had in this view, it stops being offered and is never asked again", async () => {
    expect([...CLAUDE_GONE]).toEqual(["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed"]);
    for (const code of [...CLAUDE_GONE, "rate_limited", "session_expired", "refused", "upstream_error", "cancelled"]) {
      const gone: string[] = [];
      let calls = 0;
      const sample: Sample = async () => {
        calls++;
        throw { code, message: "" };
      };
      const ports = previewTalkPorts({ ...NO_CAPABILITIES, sample }, (what) => void gone.push(what));
      await ports.ask(req("claude"), () => undefined, new AbortController().signal).catch(() => undefined);
      expect({ code, gone }).toEqual({ code, gone: CLAUDE_GONE.includes(code) ? ["sample"] : [] });
      // The page does not try again by itself, whatever the fault.
      expect(calls).toBe(1);
    }
    // Once it is gone, the ports the studio is handed offer Lens alone, and Lens answers.
    const without = previewTalkPorts(NO_CAPABILITIES, () => undefined);
    expect(without.brains).toEqual(["lens"]);
    expect(brainFor("claude", without.brains)).toBe("lens");
  });

  test("a talk that loses Claude part-way goes on with Lens: the line says why, and the next thing said is answered", async () => {
    let caps: Capabilities = {
      ...NO_CAPABILITIES,
      sample: async () => {
        throw { code: "not_granted", message: "" };
      },
    };
    const body = { setTalk: () => undefined, word: () => undefined };
    const runner = new TalkRunner(body, previewTalkPorts(caps, (what) => void (caps = { ...caps, [what]: null })), { name: "Pip", brain: "claude", speak: false, voice: "" });
    runner.send("hello");
    await settle();
    expect(runner.now()).toMatchObject({ phase: "idle", trouble: "Claude isn't allowed for this page, so Lens answers here. To change that, allow it in the page's permissions and open the page again." });
    expect(caps.sample).toBeNull();
    // The studio hands the runner the ports made from what is left.
    runner.ports = previewTalkPorts(caps, () => undefined);
    runner.send("hello");
    await clock.pass(6000);
    expect(runner.now()).toMatchObject({ phase: "idle", trouble: null, reply: stockReply("hello", "Pip") });
  });

  test("the voice: the line is read aloud in the chosen voice, and the words follow the time heard", async () => {
    const t = fakeTts();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, tts: t.tts }, () => undefined);
    expect(ports.voices).toEqual(PREVIEW_VOICES);
    expect(PREVIEW_VOICES.map((v) => v.id)).toEqual(["buttery", "airy", "glassy", "rounded"]);
    const text = "Hello there, my friend.";
    const words: number[] = [];
    let over = false;
    void ports.speak!(text, { voice: "glassy", onWord: (i) => void words.push(i), signal: new AbortController().signal }).then(() => void (over = true));
    expect(t.said).toHaveLength(1);
    expect(t.said[0].text).toBe(text);
    expect(t.said[0].opts).toEqual({ voice: "glassy" });
    t.at(0);
    t.at(wordMs("Hello"));
    t.at(60_000);
    expect(words).toEqual([0, 1, 3]);
    expect(over).toBe(false);
    t.said[0].resolve({ playedMs: 1800 });
    await settle();
    expect(over).toBe(true);
    expect(t.following()).toBe(false);
    expect(t.stops).toBe(0);
  });

  test("the voice: a voice it doesn't know is left to the page's own choice", () => {
    const t = fakeTts();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, tts: t.tts }, () => undefined);
    void ports.speak!("Hello.", { voice: "", onWord: () => undefined, signal: new AbortController().signal });
    void ports.speak!("Hello.", { voice: "someone-else", onWord: () => undefined, signal: new AbortController().signal });
    expect(t.said.map((s) => s.opts)).toEqual([{}, {}]);
  });

  test("the voice: stopping stops it, and a stop after the line is over does nothing", async () => {
    const t = fakeTts();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, tts: t.tts }, () => undefined);
    const stopper = new AbortController();
    let over = false;
    void ports.speak!("Hello there.", { voice: "", onWord: () => undefined, signal: stopper.signal }).then(() => void (over = true));
    stopper.abort();
    expect(t.stops).toBe(1);
    // The platform ends the line when it is stopped.
    t.said[0].reject(coded("stopped"));
    await settle();
    expect(over).toBe(true);
    const later = new AbortController();
    void ports.speak!("Again.", { voice: "", onWord: () => undefined, signal: later.signal });
    t.said[1].resolve({ playedMs: 400 });
    await settle();
    later.abort();
    expect(t.stops).toBe(1);
  });

  test("the voice: turned off by the viewer, it is not offered again and nothing else speaks in its place", async () => {
    const t = fakeTts();
    const gone: string[] = [];
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, tts: t.tts }, (what) => void gone.push(what));
    let over = false;
    void ports.speak!("Hello.", { voice: "", onWord: () => undefined, signal: new AbortController().signal }).then(() => void (over = true));
    t.said[0].reject(coded("not_granted"));
    await settle();
    // The line still ends, so the answer is left on screen and the talk goes on.
    expect(over).toBe(true);
    expect(gone).toEqual(["tts"]);
    // There is no other voice in the page for it to fall back to.
    expect(previewTalkPorts(NO_CAPABILITIES, () => undefined).speak).toBeNull();
  });

  test("the microphone: it opens at once on the press, and what it hears builds up", () => {
    const d = fakeDictation();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, () => undefined);
    const { heard, on } = hearing();
    ports.listen!(on);
    // Straight away, inside the press: a browser only opens a microphone for the person's own gesture.
    expect(d.starts).toBe(1);
    d.partial("what is");
    d.partial("what is the");
    d.final("what is the time ");
    d.partial("in");
    d.final("in Tokyo");
    expect(heard.partial).toEqual(["what is", "what is the", "what is the time", "what is the time in", "what is the time in Tokyo"]);
    expect(heard.final).toEqual([]);
  });

  test("the microphone: closed by the person, the last words arrive first and then it is sent", async () => {
    const d = fakeDictation();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, () => undefined);
    const { heard, on } = hearing();
    const mic = ports.listen!(on);
    d.partial("what is the");
    d.lastWords = "what is the time";
    mic.stop();
    await settle();
    expect(d.stops).toBe(1);
    expect(heard.final).toEqual(["what is the time"]);
    expect(heard.kept).toEqual([]);
    expect(d.listeners()).toBe(0);
    // The platform then says it is idle. That is this page's own stop, not something to hand back.
    d.state("idle");
    expect(heard.kept).toEqual([]);
  });

  test("the microphone: thrown away, nothing is sent and nothing is handed back", async () => {
    const d = fakeDictation();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, () => undefined);
    const { heard, on } = hearing();
    const mic = ports.listen!(on);
    d.partial("never mind");
    mic.drop();
    await settle();
    expect(d.stops).toBe(1);
    expect(d.listeners()).toBe(0);
    d.partial("late");
    d.state("idle");
    expect(heard).toEqual({ partial: ["never mind"], final: [], kept: [], trouble: [], back: [] });
  });

  test("the microphone: closed by the viewer's own Stop, what was heard is handed back and not sent", () => {
    const d = fakeDictation();
    const ports = previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, () => undefined);
    const { heard, on } = hearing();
    ports.listen!(on);
    d.state("listening");
    d.final("remind me to ");
    d.partial("call");
    d.state("idle", "viewer_stopped");
    expect(heard.kept).toEqual(["remind me to call"]);
    expect(heard.final).toEqual([]);
    expect(heard.trouble).toEqual([]);
    expect(d.listeners()).toBe(0);
    // A page that was hidden, the hour's limit, or no reason given: the same, and never a fault.
    for (const reason of ["hidden", "time_limit", undefined]) {
      const again = fakeDictation();
      const got = hearing();
      previewTalkPorts({ ...NO_CAPABILITIES, dictation: again.d }, () => undefined).listen!(got.on);
      again.final("two words");
      again.state("idle", reason);
      expect({ reason, kept: got.heard.kept, trouble: got.heard.trouble }).toEqual({ reason, kept: ["two words"], trouble: [] });
    }
  });

  test("the microphone: when it can't be used, one plain line says what to do", async () => {
    const lines: Record<string, string> = {};
    const gone: string[] = [];
    for (const code of ["not_granted", "dismissed", "rate_limited", "unavailable", "upstream_error", "anything_else"]) {
      const d = fakeDictation(async () => {
        throw { code, message: "" };
      });
      const ports = previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, (what) => void gone.push(`${code}:${what}`));
      const { heard, on } = hearing();
      ports.listen!(on);
      await settle();
      expect(heard.trouble).toHaveLength(1);
      expect(heard.kept).toEqual([]);
      expect(d.listeners()).toBe(0);
      lines[code] = heard.trouble[0];
      expect(micLine(code)).toBe(lines[code]);
    }
    expect(lines.not_granted).toBe("The microphone isn't allowed for this page, so type to it.");
    expect(lines.dismissed).toBe("The microphone wasn't turned on. Press it again to be asked once more.");
    expect(lines.rate_limited).toBe("The microphone is busy just now. Try again in a moment.");
    expect(lines.unavailable).toBe("The microphone can't be used here, so type to it.");
    expect(lines.upstream_error).toBe("The microphone couldn't be used just now. Type to it.");
    expect(lines.anything_else).toBe("The microphone couldn't be used just now. Type to it.");
    for (const line of Object.values(lines)) expect(line).not.toContain("!");
    // Only where it is gone for good does the key go away.
    expect(gone).toEqual(["not_granted:dictation", "unavailable:dictation"]);
  });

  test("the microphone: a fault the platform reports twice, as a state and as a refused start, is told once, in either order", async () => {
    for (const first of ["state", "start"] as const) {
      let refuse: (e: unknown) => void = () => undefined;
      const d = fakeDictation(() => new Promise<void>((_, reject) => void (refuse = reject)));
      const gone: string[] = [];
      const { heard, on } = hearing();
      previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, (what) => void gone.push(what)).listen!(on);
      d.state("starting");
      if (first === "state") d.state("idle", "not_granted");
      refuse({ code: "not_granted", message: "" });
      await settle();
      if (first === "start") d.state("idle", "not_granted");
      expect({ first, trouble: heard.trouble, kept: heard.kept, gone }).toEqual({
        first, trouble: ["The microphone isn't allowed for this page, so type to it."], kept: [], gone: ["dictation"],
      });
      expect(d.listeners()).toBe(0);
    }
  });

  test("the microphone: a fault part-way through says so and hands back what it had heard", () => {
    const d = fakeDictation();
    const gone: string[] = [];
    const { heard, on } = hearing();
    previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, (what) => void gone.push(what)).listen!(on);
    d.state("listening");
    d.final("call the ");
    d.partial("dentist");
    d.state("idle", "upstream_error");
    expect(heard.trouble).toEqual(["The microphone couldn't be used just now. Type to it."]);
    expect(heard.back).toEqual(["call the dentist"]);
    expect(heard.kept).toEqual([]);
    expect(heard.final).toEqual([]);
    // A passing fault does not take the key away.
    expect(gone).toEqual([]);
    expect(d.listeners()).toBe(0);
  });

  test("the microphone: stopped before it was listening is not trouble, whoever stopped it", async () => {
    // The viewer's own Stop, or a hidden page: the start is refused as "stopped".
    const d = fakeDictation(async () => {
      throw { code: "stopped", message: "" };
    });
    const { heard, on } = hearing();
    previewTalkPorts({ ...NO_CAPABILITIES, dictation: d.d }, () => undefined).listen!(on);
    await settle();
    expect(heard).toEqual({ partial: [], final: [], kept: [""], trouble: [], back: [] });
    expect(d.listeners()).toBe(0);
    // This page's own stop, while the platform was still asking: the words (none) are sent on, once.
    let refuse: (e: unknown) => void = () => undefined;
    const slow = fakeDictation(() => new Promise<void>((_, reject) => void (refuse = reject)));
    const mine = hearing();
    const mic = previewTalkPorts({ ...NO_CAPABILITIES, dictation: slow.d }, () => undefined).listen!(mine.on);
    mic.stop();
    refuse({ code: "stopped", message: "" });
    slow.state("idle", "stopped");
    await settle();
    expect(mine.heard).toEqual({ partial: [], final: [""], kept: [], trouble: [], back: [] });
    expect(slow.listeners()).toBe(0);
  });

  test("a whole spoken exchange on the preview's stand-ins: asked by voice, answered by Claude, said aloud", async () => {
    const t = fakeTts();
    const d = fakeDictation();
    const sample: Sample = async (_input, opts) => {
      opts?.onText?.({ text: "Pip: It is" });
      return { text: "Pip: It is **late**. Time to rest.", truncated: false };
    };
    const caps: Capabilities = { sample, tts: t.tts, dictation: d.d };
    const body = { phases: [] as TalkPhase[], words: 0, setTalk: (p: TalkPhase) => void body.phases.push(p), word: () => void body.words++ };
    const runner = new TalkRunner(body, previewTalkPorts(caps, () => undefined), { name: "Pip", brain: "claude", speak: true, voice: "airy" });
    runner.listen();
    d.partial("what time");
    expect(bubbleOf(runner.now())).toEqual({ kind: "heard", text: "what time" });
    d.lastWords = "what time is it";
    runner.listenDone();
    await settle();
    await settle();
    expect(runner.now()).toMatchObject({ phase: "speaking", reply: "It is late. Time to rest." });
    expect(t.said[0]).toMatchObject({ text: "It is late. Time to rest.", opts: { voice: "airy" } });
    t.at(0);
    t.at(wordMs("It") + wordMs("is"));
    expect(runner.now().said).toBe(3);
    t.said[0].resolve({ playedMs: 2000 });
    await settle();
    expect(runner.now()).toMatchObject({ phase: "idle", said: 6 });
    expect(runner.now().turns).toEqual([{ from: "you", text: "what time is it" }, { from: "buddy", text: "It is late. Time to rest." }]);
    expect(body.phases).toEqual(["listening", "thinking", "speaking", "idle"]);
    expect(body.words).toBe(2);
  });
});
