// Lens Buddy: keeping a talk (src/buddy/talk/asText.ts, the keys under "This talk" in the Voice panel)
// and copying it, or its last answer, by asking (quick.ts, runner.ts).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultSettings } from "../buddy/store";
import { TalkTab } from "../buddy/studio/TalkTab";
import { TALK_COPY } from "../buddy/studio/model";
import { talkAsText, talkFileName } from "../buddy/talk/asText";
import { bubbleOf, type TalkTurn } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { copyAsked } from "../buddy/talk/quick";
import { TalkRunner } from "../buddy/talk/runner";

const WHEN = new Date(2026, 11, 24, 3, 45);
const TURNS: readonly TalkTurn[] = [{ from: "you", text: "What is a prism?" }, { from: "buddy", text: "Glass that splits light." }];

describe("a talk as text", () => {
  test("who it was with and when, then who said what, with room between", () => {
    const text = talkAsText("Pip", TURNS, WHEN);
    const [top, ...said] = text.split("\n\n");
    expect(top).toMatch(/^A talk with Pip, .*2026/);
    expect(said).toEqual(["You: What is a prism?", "Pip: Glass that splits light."]);
  });

  test("a file name Windows takes, whatever the Buddy is called", () => {
    expect(talkFileName("Pip", WHEN)).toBe("Talk with Pip 2026-12-24.txt");
    expect(talkFileName('Mr. "A/B" <C>', new Date(2027, 0, 3))).toBe("Talk with Mr. A B C 2027-01-03.txt");
    expect(talkFileName("??", WHEN)).toBe("Talk with Buddy 2026-12-24.txt");
    expect(talkFileName("Zoë 星", WHEN)).toBe("Talk with Zoë 星 2026-12-24.txt");
  });
});

describe("the keys under the talk", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Not here.")), speak: null, voices: [], listen: null };
  const nothing = () => undefined;
  const page = (turns: readonly TalkTurn[]) => {
    const { brain, claude, speak, voice, speed, pitch, acts, followUp, memory } = defaultSettings();
    return renderToStaticMarkup(
      <TalkTab
        {...{ ports, name: "Pip", brain, claude, speak, sound: { voice, speed, pitch }, acts, followUp, memory, turns }}
        onBrain={nothing} onClaude={nothing} onSpeak={nothing} onSound={nothing} onActs={nothing} onFollowUp={nothing} onMemory={nothing} onTry={nothing} onForget={nothing}
      />,
    );
  };
  const key = (html: string, label: string) => new RegExp(`<button[^>]*>(?:(?!</button>).)*${label}(?:(?!</button>).)*</button>`).exec(html)?.[0] ?? "";

  test("copy, save and forget: there from the start, and usable once something has been said", () => {
    for (const label of [TALK_COPY.copy, TALK_COPY.save, TALK_COPY.forget]) {
      expect(key(page([]), label)).toContain("disabled");
      expect(key(page(TURNS), label)).not.toBe("");
      expect(key(page(TURNS), label)).not.toContain("disabled");
    }
    expect(page([])).toContain(TALK_COPY.empty);
    expect(page(TURNS).replace(/&#x27;/g, "'")).toContain(TALK_COPY.kept);
  });
});

describe("asking it to copy", () => {
  test("the talk, its answer, or saving; anything that could be about a program is not that", () => {
    for (const s of ["copy this talk", "Copy the whole conversation.", "copy our chat to the clipboard", "please copy everything we said"]) expect([s, copyAsked(s)]).toEqual([s, "talk"]);
    for (const s of ["copy your answer", "copy that answer", "Copy what you said", "copy the last reply to my clipboard"]) expect([s, copyAsked(s)]).toEqual([s, "answer"]);
    for (const s of ["save this talk", "save our chat as text", "export the conversation to a file"]) expect([s, copyAsked(s)]).toEqual([s, "save"]);
    for (const s of ["copy that", "copy", "copy this file", "copy the link", "save this", "save the file", "keep this talk short", "copy the chat window"]) expect([s, copyAsked(s)]).toEqual([s, null]);
  });

  /** A talk with a clipboard that can be shut. */
  function stage(open = true) {
    const copied: string[] = [];
    const asked: string[] = [];
    const ports: TalkPorts = {
      brains: ["claude"],
      ask: async (req) => (asked.push(req.say), "Glass that splits light."),
      speak: null, voices: [], listen: null,
      copy: async (text) => (open && copied.push(text), open),
    };
    const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, { name: "Pip", brain: "claude", speak: false, voice: "" });
    const say = async (s: string) => {
      runner.send(s);
      for (let i = 0; i < 30; i++) await Promise.resolve();
      return bubbleOf(runner.now())?.text;
    };
    return { copied, asked, say, runner };
  }

  test("its last answer, and nothing else", async () => {
    const s = stage();
    expect(await s.say("copy your answer")).toBe("There's nothing to copy yet.");
    await s.say("What is a prism?");
    expect(await s.say("copy your answer")).toBe("Copied. Paste it where you like.");
    expect(s.copied).toEqual(["Glass that splits light."]);
    expect(s.asked).toEqual(["What is a prism?"]);
  });

  test("the whole talk, up to what was asked for", async () => {
    const s = stage();
    await s.say("What is a prism?");
    expect(await s.say("copy this talk")).toBe("The whole talk is copied. Paste it where you like.");
    expect(s.copied[0].split("\n\n").slice(1)).toEqual(["You: What is a prism?", "Pip: Glass that splits light."]);
    expect(await s.say("save this talk")).toContain("Save as text is in my Voice panel");
    expect(s.copied).toHaveLength(1);
  });

  test("a clipboard out of reach is said, with the other way", async () => {
    const s = stage(false);
    await s.say("What is a prism?");
    expect(await s.say("copy your answer")).toBe("I couldn't reach the clipboard from here. My Voice panel has a Copy key under the talk.");
  });
});
