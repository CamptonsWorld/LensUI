// Lens Buddy with a brain that remembers the talk by itself: Claude on the person's Claude plan, whose
// Claude Code stays open for as long as the talk lasts (docs/plans/claude-plan-chat.md, "A talk that
// stays open, and that can act"). What it is told, when it is started early, and when it forgets.
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import type { AiTalkPart } from "../ai/contract";
import { PlanSteps } from "../buddy/studio/PlanSteps";
import { ACTING_BRAINS, type ActPort } from "../buddy/talk/act";
import { BUDDY_BRAINS, CLAUDE_COPY, CLAUDE_WHICH, KEEPING_BRAINS } from "../buddy/talk/brains";
import { moreFor, personaFor } from "../buddy/talk/persona";
import { PLAN_COPY } from "../buddy/talk/plan";
import type { AskRequest, TalkPorts } from "../buddy/talk/ports";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";

const settle = () => new Promise<void>((r) => setTimeout(r, 0));

/** A talk with a Claude Code that writes down what it is told. */
function stage(over: Partial<TalkOptions> = {}) {
  const asked: AskRequest[] = [];
  const ready: { talk: AiTalkPart; acts: boolean }[] = [];
  const over_: string[] = [];
  let reply = "Yes.";
  const act: ActPort = { read: async () => null, undo: async () => "Undone.", keep: async () => "Kept." };
  const ports: TalkPorts = {
    brains: BUDDY_BRAINS,
    ask: async (req) => (asked.push(req), reply),
    keep: { ready: (talk, acts) => void ready.push({ talk, acts }), over: (id) => void over_.push(id) },
    act,
    speak: null,
    voices: [],
    listen: () => ({ stop: () => undefined, drop: () => undefined }),
  };
  const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, {
    name: "Pip", brain: "claude-plan", claude: "balanced", speak: false, voice: "", acts: true, temper: "calm",
    memory: { now: [], change: (now) => void (runner.options = { ...runner.options, memory: { ...runner.options.memory!, now } }) },
    ...over,
  });
  const say = async (text: string, answer = "Yes.") => {
    reply = answer;
    runner.send(text);
    for (let i = 0; i < 4; i++) await settle();
    return asked[asked.length - 1];
  };
  return { runner, ports, asked, ready, over: over_, say };
}

let clock: ReturnType<typeof spyOn> | null = null;
afterEach(() => {
  clock?.mockRestore();
  clock = null;
});

describe("what a brain that remembers is told", () => {
  test("only what is new: the time, the Guide's notes, what Lens answered itself, and the ask", () => {
    const more = moreFor({ name: "Pip", now: "Thursday, 9:41 AM", guide: "[1] The Dock hides itself.", say: "and on the left?", turns: [{ from: "you", text: "flip a coin" }, { from: "buddy", text: "Tails." }] });
    expect(more).toBe(
      [
        "It is Thursday, 9:41 AM.",
        more.split("\n\n")[1],
        "Said since your last answer. Lens answered these for you:\nPerson: flip a coin\nPip: Tails.",
        "Person: and on the left?",
      ].join("\n\n"),
    );
    expect(more.split("\n\n")[1]).toContain("[1] The Dock hides itself.");
    expect(moreFor({ name: "Pip", say: "hi", turns: [] })).toBe("Person: hi");
  });

  test("who it is goes with the first ask only, and it answers in the person's language", () => {
    const persona = personaFor("Pip", "claude-plan", true);
    expect(persona).toContain("Answer in the language the person uses.");
    expect(persona).toContain("You can do things on this PC");
    expect(moreFor({ name: "Pip", say: "hi", turns: [] })).not.toContain("You are Pip");
  });

  test("an ask names the talk, and carries everything as well for a Claude Code that had to start again", async () => {
    const s = stage();
    const first = await s.say("tell me about otters in rivers", "They hold hands.");
    expect(first.talk).toEqual({ id: expect.any(String), more: "Person: tell me about otters in rivers", which: "balanced" });
    expect(first.acts).toBe(true);
    const second = await s.say("where do they sleep then", "On their backs.");
    expect(second.talk!.id).toBe(first.talk!.id);
    expect(second.talk!.more).toBe("Person: where do they sleep then");
    expect(second.prompt).toContain("Pip: They hold hands.");
    expect(s.over).toEqual([]);
  });

  test("what the Buddy answered without it is told with the next ask, once", async () => {
    const s = stage();
    const { talk } = await s.say("tell me about otters in rivers", "They hold hands.");
    await s.say("flip a coin");
    expect(s.asked).toHaveLength(1);
    const next = await s.say("was that heads then");
    expect(next.talk!.id).toBe(talk!.id);
    expect(next.talk!.more).toMatch(/^Said since your last answer\. Lens answered these for you:\nPerson: flip a coin\nPip: (Heads|Tails)\.\n\nPerson: was that heads then$/);
    expect((await s.say("and before that")).talk!.more).toBe("Person: and before that");
  });

  test("something new to remember is another talk: it is told everything again", async () => {
    const s = stage();
    const before = await s.say("tell me about otters in rivers", "They hold hands.");
    await s.say("call me Sam");
    const next = await s.say("where do otters sleep then");
    expect(next.talk!.id).not.toBe(before.talk!.id);
    expect(next.talk!.more).toContain("Person: tell me about otters in rivers");
    expect(next.prompt).toContain("Sam");
    const after = await s.say("and what do otters eat");
    expect(after.talk!.id).toBe(next.talk!.id);
    expect(after.talk!.more).toBe("Person: and what do otters eat");
  });

  test("a different Claude, name, manner or switch is another talk, and the one before is over", async () => {
    for (const change of [{ claude: "careful" }, { name: "Sol" }, { temper: "playful" }, { acts: false }] as Partial<TalkOptions>[]) {
      const s = stage();
      const a = await s.say("tell me about otters in rivers");
      s.runner.options = { ...s.runner.options, ...change };
      const b = await s.say("where do they sleep then");
      expect([change, b.talk!.id === a.talk!.id]).toEqual([change, false]);
      expect(s.over).toEqual([a.talk!.id]);
      expect(b.talk!.which).toBe(change.claude ?? "balanced");
      expect(b.acts).toBe(change.acts === false ? undefined : true);
    }
  });

  test("forgetting the talk, something private, and the window closing all end it", async () => {
    for (const end of ["clear", "close"] as const) {
      const s = stage();
      const { talk } = await s.say("tell me about otters in rivers");
      s.runner[end]();
      expect([end, s.over]).toEqual([end, [talk!.id]]);
      const again = await s.say("where do they sleep then");
      expect(again.talk!.id).not.toBe(talk!.id);
    }
    // "Forget that" about something it remembers: the words leave the talk, so they leave Claude too.
    const s = stage({ memory: { now: ["You like tea"], change: () => undefined } });
    const { talk } = await s.say("tell me about otters in rivers");
    await s.say("forget that I like tea");
    expect(s.over).toEqual([talk!.id]);
  });

  test("a brain that remembers nothing gets no talk to remember", async () => {
    for (const brain of BUDDY_BRAINS.filter((b) => b !== "lens" && !KEEPING_BRAINS.includes(b))) {
      const s = stage({ brain });
      const req = await s.say("tell me about otters in rivers");
      expect([brain, "talk" in req]).toEqual([brain, false]);
      s.runner.ready();
      s.runner.clear();
      expect([brain, s.ready, s.over]).toEqual([brain, [], []]);
    }
  });
});

describe("starting it early", () => {
  test("typing or opening the microphone starts it, told nothing, and at most once a minute", async () => {
    let now = 1000;
    clock = spyOn(performance, "now").mockImplementation(() => now);
    const s = stage();
    s.runner.ready();
    s.runner.ready();
    s.runner.listen();
    expect(s.ready).toEqual([{ talk: { id: expect.any(String), more: "", which: "balanced" }, acts: true }]);
    now += 60_001;
    s.runner.ready();
    expect(s.ready).toHaveLength(2);
    // The talk it was started for is the one that is asked in.
    const { talk } = await s.say("tell me about otters in rivers");
    expect(talk!.id).toBe(s.ready[0].talk.id);
    // Forgotten, the next talk starts its own at once.
    s.runner.clear();
    s.runner.ready();
    expect(s.ready).toHaveLength(3);
    expect(s.ready[2].talk.id).not.toBe(talk!.id);
  });

  test("the microphone alone starts it too", () => {
    const s = stage({ acts: false });
    s.runner.listen();
    expect(s.ready.map((r) => r.acts)).toEqual([false]);
  });

  test("the talk box asks for it once what is typed is longer than a plain command", () => {
    const box = readFileSync(new URL("../buddy/studio/TalkBox.tsx", import.meta.url), "utf8");
    expect(box).toContain("if (e.target.value.length >= LONG_SAY) talk.ready();");
  });
});

describe("which Claude answers", () => {
  test("each has a short name and one plain line, and they are the ones Lens Core knows", () => {
    const rust = readFileSync(new URL("../../src-tauri/src/ai/providers/claude_talk.rs", import.meta.url), "utf8");
    for (const which of CLAUDE_WHICH) {
      const { label, line } = CLAUDE_COPY[which];
      expect(label.split(" ")).toHaveLength(1);
      expect([which, line.length < 90 && !/[!—]/.test(line)]).toEqual([which, true]);
      // "balanced" is what anything else is taken for.
      if (which !== "balanced") expect([which, rust.includes(`        "${which}" => &[`)]).toEqual([which, true]);
    }
  });

  test("it is only asked once Claude Code is there to answer", () => {
    const port = { status: async () => null, signIn: async () => undefined, copy: async () => undefined };
    const page = renderToStaticMarkup(<PlanSteps port={port} which="balanced" onWhich={() => undefined} />);
    expect(page).toContain(PLAN_COPY.checking);
    expect(page).not.toContain(PLAN_COPY.which);
    const steps = readFileSync(new URL("../buddy/studio/PlanSteps.tsx", import.meta.url), "utf8");
    expect(steps).toContain('{ready || step === "unknown" ? (\n        <>\n          <Segmented<ClaudeWhich>');
  });

  test("Claude on a Claude plan can use Lens's tools, like the others; Lens by itself needs none", () => {
    expect(BUDDY_BRAINS.filter((b) => !ACTING_BRAINS.includes(b))).toEqual(["lens"]);
  });
});
