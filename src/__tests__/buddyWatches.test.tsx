// Lens Buddy, learning something by watching it done once (docs/plans/buddy-watches-you.md): what it says about that, how the
// talk goes from "watch me" to "keep it", the list in its bubble, and the same with Lens Core, as Lens wires it up.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const core = { calls: [] as { cmd: string; args?: Record<string, unknown> }[], answer: {} as Record<string, (args?: Record<string, unknown>) => unknown> };
const heard = new Map<string, Set<(e: { payload: unknown }) => void>>();
const fire = (name: string, payload: unknown) => [...(heard.get(name) ?? [])].forEach((fn) => fn({ payload }));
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
  listen: async (name: string, fn: (e: { payload: unknown }) => void) => {
    if (!heard.has(name)) heard.set(name, new Set());
    heard.get(name)!.add(fn);
    return () => void heard.get(name)!.delete(fn);
  },
  emit: async () => undefined,
  emitTo: async () => undefined,
}));

const { AI_EVENTS } = await import("../ai/contract");
const { BuddyEngine } = await import("../buddy/engine");
const { SpeechBubble } = await import("../buddy/studio/SpeechBubble");
const { newsOf } = await import("../buddy/studio/model");
const { COPY_SAYS } = await import("../buddy/talk/copying");
const { lensWatches, lensTalkPorts } = await import("../buddy/talk/lensPorts");
const { INITIAL_TALK, bubbleOf, isKept, makesRoom, reduceTalk } = await import("../buddy/talk/machine");
const { TalkRunner } = await import("../buddy/talk/runner");
const { WATCH_KEYS, WATCH_SAYS, asksAbout, watchSays } = await import("../buddy/talk/watching");
const { DeskLife } = await import("../buddy/deskLife");
const { isMark } = await import("../presence/types");
const { startWear, wearNow } = await import("../buddy/wear");
const { NOTHING_AROUND } = await import("../buddy/types");
const { setCallReporter } = await import("../failsafe/calls");
type ActPlan = import("../buddy/talk/act").ActPlan;
type AskRequest = import("../buddy/talk/ports").AskRequest;
type ListenHandlers = import("../buddy/talk/ports").ListenHandlers;
type TalkPorts = import("../buddy/talk/ports").TalkPorts;
type TalkOptions = import("../buddy/talk/runner").TalkOptions;
type TalkDesk = import("../buddy/talk/runner").TalkDesk;
type Talk = import("../buddy/talk/useTalk").Talk;
type WatchAnswer = import("../types/generated").WatchAnswer;
type WatchCame = import("../types/generated").WatchCame;
type WatchHow = import("../types/generated").WatchHow;
type WatchNews = import("../types/generated").WatchNews;

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;
beforeAll(() => {
  reporterBefore = setCallReporter((_level, error) => void logged.push(String(error)));
});
afterAll(() => {
  setCallReporter(reporterBefore);
});
afterEach(() => {
  core.calls.length = 0;
  core.answer = {};
  heard.clear();
  logged.length = 0;
});

const STEPS = ["go to Notepad", 'click "Format"', 'click "Word Wrap"'];
const SHOWN = ["Go to Notepad", 'Click "Format"', 'Click "Word Wrap"'];
const news = (how: WatchHow, over: Partial<WatchNews> = {}): WatchNews => ({ id: 5, how, name: null, named: false, steps: STEPS, line: "", said: false, ...over });
const answer = (came: WatchCame, text = "", learned: WatchNews | null = null): WatchAnswer => ({ came, text, learned });
const GO = "Go ahead, I'm watching. Press Done when that's all.";
const KEYS = { offer: { say: "keep it", line: "Keep it as a routine", label: "Keep it" }, choices: ["Do it now", "Forget it"], learned: { id: 5, steps: SHOWN } };

describe("what it says about something it learned", () => {
  test("asks whether to keep it, with the steps in a list", () => {
    expect(asksAbout(news("done"))).toEqual({ text: "That's 3 steps. Keep them?", ...KEYS });
    expect(asksAbout(news("done", { name: "Weekly report", steps: [STEPS[0]] })).text).toBe(`That's one step. Keep it as "Weekly report"?`);
  });

  test("why it ended comes first, when they didn't end it", () => {
    const said = asksAbout(news("ended", { line: "The PC was locked, so I stopped watching." }));
    expect([said.text, said.noted]).toEqual(["The PC was locked, so I stopped watching. That's 3 steps. Keep them?", undefined]);
  });

  test("what they did in their apps stays out of the talk, which a brain is sent", () => {
    const less = asksAbout(news("changed", { steps: STEPS.slice(0, 2), line: 'Left out: click "Word Wrap"' }));
    expect(less).toMatchObject({ text: `Left out: click "Word Wrap". That's 2 steps. Keep them?`, noted: "That's 2 steps. Keep them?" });
    const miss = asksAbout(news("done"), { did: 2, of: 3, missed: 'Nothing called "Word Wrap" is showing in Notepad right now.' });
    expect(miss).toMatchObject({ text: `Did 2 of 3 steps. Nothing called "Word Wrap" is showing in Notepad right now. Keep them?`, noted: "Did 2 of 3 steps. Keep them?", choices: ["Do it again", "Forget it"] });
    expect(asksAbout(news("done"), { did: 3, of: 3, missed: "" })).toMatchObject({ text: "Did all 3 steps. Keep them?", noted: "Did all 3 steps. Keep them?" });
    const all = watchSays(answer("listed", "1. …", news("done")));
    expect(all).toMatchObject({ text: 'Go to Notepad, click "Format", click "Word Wrap".', noted: WATCH_SAYS.told, learned: { id: 5, steps: [] } });
  });

  test("what came of something they said about it", () => {
    expect(watchSays(answer("watches", GO))).toEqual({ text: GO, offer: null, choices: [], learned: null });
    expect(watchSays(answer("watches", GO), true).choices).toEqual([WATCH_KEYS.move]);
    expect(watchSays(answer("learned", "…", news("done")))).toEqual({ text: "That's 3 steps. Keep them?", ...KEYS });
    expect(watchSays(answer("said", "Forgotten."))).toMatchObject({ text: "Forgotten.", offer: null, learned: null });
    expect(watchSays(answer("said", "There's no such step", news("done")))).toMatchObject({ text: "There's no such step. Keep them?", learned: { id: 5 } });
    const taken = watchSays(answer("taken", 'You have a routine called "Weekly report" already. Replace it, keep both, or give this one another name?', news("done", { name: "Weekly report", named: true })));
    expect(taken).toMatchObject({ offer: { say: "keep both", label: "Keep both" }, choices: ["Replace it", "Forget it"], learned: { id: 5 } });
    expect(taken.text).toStartWith('You have a routine called "Weekly report" already.');
    expect(watchSays(answer("kept", 'Kept as "Weekly report".', news("done")))).toMatchObject({ text: 'Kept as "Weekly report".', offer: null, choices: [], learned: null });
  });
});

describe("the talk's state", () => {
  const asked = [
    { kind: "say", text: "done", ask: 1 } as const,
    { kind: "answered", ask: 1, aloud: false, ...asksAbout(news("done")) } as const,
  ].reduce(reduceTalk, INITIAL_TALK);

  test("the question stays until they have an answer, and a timer that rings has room over it", () => {
    expect([asked.learned?.steps.length, isKept(asked), bubbleOf(asked)?.kind]).toEqual([3, true, "reply"]);
    expect([makesRoom(asked, asked.ask), makesRoom(asked, asked.ask - 1)]).toEqual([true, false]);
  });

  test("whatever they say next takes it away", () => {
    expect(reduceTalk(asked, { kind: "say", text: "what time is it", ask: 2 }).learned).toBeNull();
    expect(reduceTalk(asked, { kind: "undone", line: "Forgotten." })).toMatchObject({ learned: null, reply: "Forgotten.", offer: null, choices: [] });
  });
});

// ── The talk, run ──────────────────────────────────────────────────────────────

interface Rig {
  t: InstanceType<typeof TalkRunner>;
  /** What Lens Core was asked about, and what it says to that. What isn't in here is about something else. */
  asked: string[];
  says: Record<string, WatchAnswer | (() => Promise<WatchAnswer | null>)>;
  runs: { step: (line: string, waits?: boolean) => void; end: (text: string) => void; fail: (why: string) => void; stopped: () => boolean }[];
  asks: { req: AskRequest; answer: (text: string) => void }[];
  spoken: string[];
  mics: { on: ListenHandlers; open: boolean }[];
  joined: (object | null)[];
  offs: string[];
  pass: (ms: number) => void;
}

function rig(options: Partial<TalkOptions> = {}, more: Partial<TalkPorts> = {}): Rig {
  const r = { asked: [], says: {}, runs: [], asks: [], spoken: [], mics: [], joined: [], offs: [] } as unknown as Rig;
  const clock = { now: 100_000, due: [] as { at: number; fn: () => void }[] };
  r.pass = (ms) => {
    clock.now += ms;
    const due = clock.due.filter((d) => d.at <= clock.now);
    clock.due = clock.due.filter((d) => d.at > clock.now);
    for (const d of due) d.fn();
  };
  const ports: TalkPorts = {
    brains: ["lens", "claude", "claude-plan"],
    voices: [],
    watches: {
      watch: async (say) => {
        r.asked.push(say);
        const said = r.says[say.toLowerCase().replace(/[.!?]+$/, "")] ?? null;
        return typeof said === "function" ? said() : said;
      },
      run: (onStep, signal) =>
        new Promise((resolve, reject) => {
          signal.addEventListener("abort", () => reject(new Error("Stopped.")));
          r.runs.push({ step: (line, waits = false) => onStep({ line, waits }), end: resolve, fail: (why) => reject(new Error(why)), stopped: () => signal.aborted });
        }),
      heard: () => () => undefined,
    },
    act: {
      read: async (say): Promise<ActPlan | null> => (/^open /.test(say) ? { summary: say, run: async () => "Opened." } : null),
      undo: async () => "Put back.",
      keep: async () => "Kept.",
      callOff: async (say) => (r.offs.push(say), null),
    },
    ask: (req, _onText, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("Stopped.")));
        r.asks.push({ req, answer: resolve });
      }),
    speak: async (text) => void r.spoken.push(text),
    listen: (on) => {
      const mic = { on, open: true };
      r.mics.push(mic);
      return { stop: () => undefined, drop: () => void (mic.open = false) };
    },
    ...more,
  };
  r.t = new TalkRunner(
    { setTalk: () => undefined, word: () => undefined, perform: () => undefined, join: (pose) => void r.joined.push(pose) },
    ports,
    { name: "Pip", brain: "claude", speak: false, voice: "", acts: true, ...options },
    { now: () => clock.now, later: (fn, ms) => { const d = { at: clock.now + ms, fn }; clock.due.push(d); return () => void (clock.due = clock.due.filter((x) => x !== d)); } },
  );
  return r;
}
const desk = (here: boolean): TalkDesk => ({ on: true, big: 1, set: () => undefined, rest: () => undefined, filmed: false, film: () => undefined, grow: () => undefined, follows: false, go: async () => null, peek: async () => false, here }) as unknown as TalkDesk;
const send = async (r: Rig, say: string) => {
  r.t.send(say);
  await settle();
  await settle();
};
const line = (r: Rig) => bubbleOf(r.t.now())?.text;
const DONE = answer("learned", "That's 3 steps. Keep them?", news("done"));
/** They have shown it something, and are asked about it. */
async function shown(options: Partial<TalkOptions> = {}, more: Partial<TalkPorts> = {}): Promise<Rig> {
  const r = rig(options, more);
  r.says = { "watch me": answer("watches", GO), done: DONE, "keep it": answer("kept", 'Kept as "What you showed me".'), "forget it": answer("said", "Forgotten."), "do it now": answer("try", "", news("done")) };
  await send(r, "watch me");
  r.t.learns(news("noted"));
  await send(r, "done");
  return r;
}

describe("from “watch me” to a routine", () => {
  test("it begins from what they say, and no brain and no camera hears of it", async () => {
    const r = rig();
    r.says["watch me"] = answer("watches", GO);
    await send(r, "Watch me");
    expect([r.asked, line(r), r.asks, r.t.now().choices]).toEqual([["Watch me"], GO, [], []]);
    expect(r.t.now().turns).toEqual([{ from: "you", text: "Watch me" }, { from: "buddy", text: GO }]);
  });

  test("shown a trick, they may mean one of its own moves: there is a key for that", async () => {
    const taught: string[] = [];
    const camera = { on: false, sees: false, copy: () => undefined, teach: (name: string) => void taught.push(name) };
    const r = rig({ copying: camera, taught: { now: [], change: () => undefined } });
    r.says["let me teach you a trick"] = answer("watches", GO);
    await send(r, "Let me teach you a trick");
    expect(r.t.now().choices).toEqual(["Let me teach you a move"]);
    r.t.learns(news("on", { steps: [] }));
    r.asked.length = 0;
    await send(r, "Let me teach you a move");
    // The camera opens, and Lens watches their apps no longer.
    expect([line(r), taught.length, r.asked.at(-1)]).toEqual([COPY_SAYS.teach, 1, "never mind"]);
  });

  test("with what they had done by then, that waits for them", async () => {
    const r = rig({ copying: { on: false, sees: false, copy: () => undefined, teach: () => undefined }, taught: { now: [], change: () => undefined } });
    r.t.learns(news("noted"));
    await send(r, "let me teach you a dance");
    expect(r.asked.at(-1)).toBe("stop");
  });

  test("while it copies them, or may do nothing on this PC, “watch me” is about them", async () => {
    const copying = rig({ copying: { on: true, sees: true, copy: () => undefined, teach: () => undefined } });
    await send(copying, "watch me");
    expect([copying.asked, line(copying)]).toEqual([[], COPY_SAYS.already]);
    const talks = rig({ acts: false, copying: "studio" });
    await send(talks, "watch me");
    expect([talks.asked, line(talks)]).toEqual([[], COPY_SAYS.studio]);
  });

  test("what they did together is over, and a lesson waits", async () => {
    const r = rig();
    r.says["watch me"] = answer("watches", GO);
    await send(r, "breathe with me");
    expect(r.t.now().together).not.toBeNull();
    await send(r, "watch me");
    expect(r.t.now().together).toBeNull();
  });

  test("“done” is to that, and asks whether to keep it", async () => {
    const r = await shown();
    expect(r.asked).toEqual(["watch me", "done"]);
    expect(r.t.now()).toMatchObject({ phase: "idle", reply: "That's 3 steps. Keep them?", ...KEYS });
  });

  test.each(["yes", "Yes please", "sure", "do that"])("“%s” is to its question", async (say) => {
    const r = await shown();
    await send(r, say);
    // Lens Core is asked about the word first: there it could be about the steps.
    expect(r.asked.slice(2)).toEqual([say, "keep it"]);
    expect(r.t.now()).toMatchObject({ reply: 'Kept as "What you showed me".', offer: null, learned: null });
  });

  test("its keys say the same", async () => {
    const kept = await shown();
    kept.t.doIt();
    await settle();
    await settle();
    expect([kept.asked.at(-1), line(kept)]).toEqual(["keep it", 'Kept as "What you showed me".']);
    const gone = await shown();
    await send(gone, gone.t.now().choices[1]);
    expect([gone.asked.at(-1), line(gone), gone.t.now().learned]).toEqual(["Forget it", "Forgotten.", null]);
  });

  test("anything else is said to it as ever, and what it learned waits", async () => {
    const r = await shown();
    await send(r, "what is a capybara?");
    expect(r.asks).toHaveLength(1);
    expect(r.asks[0].req.prompt).not.toContain("Notepad");
    r.asks[0].answer("A large rodent.");
    await settle();
    expect([line(r), r.t.now().learned]).toEqual(["A large rodent.", null]);
    await send(r, "keep it");
    expect(line(r)).toBe('Kept as "What you showed me".');
  });

  test("“stop” is to what Lens is about to do before it is to this", async () => {
    const r = await shown();
    r.says.stop = answer("said", "There's nothing to keep any more.");
    await send(r, "stop");
    expect([r.offs, r.asked.at(-1)]).toEqual([["stop"], "stop"]);
  });

  test("what goes wrong is told, and the question stands", async () => {
    const r = await shown();
    r.says["keep it"] = async () => {
      throw new Error("You have 30 routines. Delete one in Settings › Lens Magic first.");
    };
    r.t.learns(news("done"));
    await send(r, "keep it");
    expect(r.t.now()).toMatchObject({ trouble: null, reply: "You have 30 routines. Delete one in Settings › Lens Magic first. Keep them?", offer: { label: "Keep it" }, learned: { id: 5 } });
    expect(logged).toHaveLength(1);
  });
});

describe("doing it once, to see whether it works", () => {
  test("its steps show as they run, and it asks again with how that went", async () => {
    const r = await shown();
    await send(r, "Do it now");
    r.runs[0].step('Click "Format" in Notepad');
    expect(bubbleOf(r.t.now())).toEqual({ kind: "thinking", text: 'Click "Format" in Notepad' });
    r.runs[0].step('Type into "Subject"', true);
    expect(r.t.now().waits).toBe(true);
    r.runs[0].end('Running What you showed me.\n✓ Notepad is in front.\n✓ Clicked "Format"\n✗ Nothing called "Word Wrap" is showing in Notepad right now.\n');
    await settle();
    expect(r.t.now()).toMatchObject({ reply: 'Did 2 of 3 steps. Nothing called "Word Wrap" is showing in Notepad right now. Keep them?', choices: ["Do it again", "Forget it"], learned: { id: 5 } });
    expect(r.t.now().turns.at(-1)?.text).toBe("Did 2 of 3 steps. Keep them?");
  });

  test("stopped on the way, it asks again a moment later", async () => {
    const r = await shown();
    await send(r, "Do it now");
    r.t.stop();
    await settle();
    expect([r.runs[0].stopped(), line(r)]).toEqual([true, undefined]);
    r.pass(6_000);
    expect(r.t.now()).toMatchObject({ reply: "That's 3 steps. Keep them?", learned: { id: 5 } });
  });

  test("so it does when that couldn't be done at all", async () => {
    const r = await shown();
    await send(r, "Do it now");
    r.runs[0].fail("Lens is paused.");
    await settle();
    expect(bubbleOf(r.t.now())).toEqual({ kind: "trouble", text: "Lens is paused." });
    r.pass(6_000);
    expect(r.t.now()).toMatchObject({ reply: "That's 3 steps. Keep them?", trouble: null });
  });
});

describe("what comes of it elsewhere, at the bar or in Lens search", () => {
  test("the Buddy on the desktop asks. The one in the studio doesn't: that one does, or the bar", async () => {
    const here = rig({ desk: desk(true) }), studio = rig({ desk: desk(false) });
    for (const r of [here, studio]) for (const n of [news("on", { steps: [] }), news("noted"), news("done", { said: true })]) r.t.learns(n);
    expect(here.t.now()).toMatchObject({ reply: "That's 3 steps. Keep them?", ...KEYS });
    expect(studio.t.now()).toEqual(INITIAL_TALK);
    // Both know that "keep it" is about that.
    for (const r of [here, studio]) {
      await send(r, "keep it");
      expect(r.asked).toEqual(["keep it", "keep it"].slice(0, r.asked.length));
    }
  });

  test("while it watches it only says what can't be noted", () => {
    const r = rig({ desk: desk(true) });
    r.t.learns(news("on", { steps: [] }));
    r.t.learns(news("noted", { line: 'Clicked "Format"' }));
    r.t.learns(news("back", { line: 'Left out: click "Format"' }));
    expect(line(r)).toBeUndefined();
    r.t.learns(news("not", { line: "I left the password out. You type it each time." }));
    expect(line(r)).toBe("I left the password out. You type it each time.");
    expect(r.t.now().learned).toBeNull();
  });

  test("kept, forgotten or shorter elsewhere: its question goes along", async () => {
    const r = await shown();
    r.t.learns(news("changed", { steps: STEPS.slice(0, 2), line: 'Left out: click "Word Wrap"' }));
    expect(r.t.now()).toMatchObject({ reply: `Left out: click "Word Wrap". That's 2 steps. Keep them?`, learned: { steps: SHOWN.slice(0, 2) } });
    r.t.learns(news("kept", { name: "Weekly report", line: 'Kept as "Weekly report".' }));
    expect(r.t.now()).toMatchObject({ reply: 'Kept as "Weekly report".', offer: null, learned: null });
    // Then "keep it" is about nothing of that any more.
    r.asked.length = 0;
    await send(r, "open Notepad");
    expect(line(r)).toBe("Opened.");

    const gone = await shown();
    gone.t.learns(news("dropped", { steps: [] }));
    expect(gone.t.now()).toMatchObject({ reply: "Forgotten.", offer: null, choices: [], learned: null });
  });

  test("dropped before it had asked, there is nothing to say", () => {
    const r = rig({ desk: desk(true) });
    r.t.learns(news("noted"));
    r.t.learns(news("dropped", { steps: [] }));
    expect(line(r)).toBeUndefined();
  });

  test("nothing noted, it says so", () => {
    const r = rig({ desk: desk(true) });
    r.t.learns(news("ended", { steps: [], line: "Nothing happened for five minutes, so I stopped watching." }));
    expect(r.t.now()).toMatchObject({ reply: "Nothing happened for five minutes, so I stopped watching.", learned: null });
    r.t.learns(news("done", { steps: [] }));
    expect(line(r)).toBe(WATCH_SAYS.nothing);
  });

  test("in the middle of another question, it asks once that has been read", async () => {
    const r = rig({ desk: desk(true) });
    await send(r, "what is a capybara?");
    r.t.learns(news("ended", { line: "The PC was locked, so I stopped watching." }));
    expect(r.t.now().phase).toBe("thinking");
    r.asks[0].answer("A large rodent.");
    await settle();
    expect(line(r)).toBe("A large rodent.");
    r.pass(6_000);
    expect(r.t.now()).toMatchObject({ reply: "The PC was locked, so I stopped watching. That's 3 steps. Keep them?", learned: { id: 5 } });
  });

  test("“done” said here is answered once, though every window hears that it is over", async () => {
    const r = rig({ desk: desk(true) });
    r.t.learns(news("noted"));
    r.says.done = async () => {
      r.t.learns(news("done", { said: true }));
      return DONE;
    };
    await send(r, "done");
    expect(r.t.now().turns.map((x) => x.text)).toEqual(["done", "That's 3 steps. Keep them?"]);
    expect(r.t.now().learned).not.toBeNull();
  });

  test("the microphone that opened by itself makes way for the question, one that hears something doesn't", () => {
    const r = rig({ desk: desk(true) });
    r.t.listen();
    r.mics[0].on.partial("what is");
    r.t.learns(news("done"));
    expect([r.t.now().phase, r.mics[0].open]).toEqual(["listening", true]);
    const quiet = rig({ desk: desk(true) });
    quiet.t.listen();
    quiet.t.learns(news("done"));
    expect([quiet.t.now().phase, quiet.mics[0].open, line(quiet)]).toEqual(["idle", false, "That's 3 steps. Keep them?"]);
  });

  test("it is asked aloud where answers are, and a timer never talks over it", () => {
    const r = rig({ desk: desk(true), speak: true });
    r.t.learns(news("done"));
    expect(r.spoken).toEqual(["That's 3 steps. Keep them?"]);
    expect(r.t.announce("Tea: time's up.")).toBe(false);
  });
});

// ── In the bubble, to a screen reader, and on its body ─────────────────────────

describe("how it looks", () => {
  const state = [{ kind: "say", text: "done", ask: 1 } as const, { kind: "answered", ask: 1, aloud: false, ...asksAbout(news("done", { name: "Weekly report" })) } as const].reduce(reduceTalk, INITIAL_TALK);

  test("the bubble has a line for each step, and Keep it first", () => {
    const html = renderToStaticMarkup(<SpeechBubble bubble={bubbleOf(state)!} name="Pip" talk={{ state, canSpeak: true } as unknown as Talk} onHide={() => undefined} />);
    expect(html).toContain('<ol class="bst-bubble-steps"><li>Go to Notepad</li><li>Click &quot;Format&quot;</li><li>Click &quot;Word Wrap&quot;</li></ol>');
    const keys = [...html.matchAll(/data-key="([^"]+)"/g)].map((m) => m[1]);
    expect(keys.slice(-3)).toEqual(["do", "say-0", "say-1"]);
    expect(html).toContain('aria-label="Keep it: Keep it as a routine"');
  });

  test("a screen reader hears the question, the steps and the keys", () => {
    expect(newsOf(bubbleOf(state), state, false)).toBe(
      `That's 3 steps. Keep them as "Weekly report"? 1, Go to Notepad. 2, Click "Format". 3, Click "Word Wrap". Keys: Keep it, Do it now, Forget it.`,
    );
  });

  test("glasses on and a pencil out while Lens watches, unless its face and hand are taken", () => {
    const style = { wear: startWear(), wearColour: {}, sign: {} } as unknown as Parameters<typeof wearNow>[0];
    const on = (learns: boolean, magic: "idle" | "acting" = "idle", asleep = false) => {
      const { face, hand } = wearNow(style, { magic, asleep, around: { ...NOTHING_AROUND, learns, air: "hot", guide: true } }).wear;
      return [face, hand];
    };
    expect([on(true), on(false), on(true, "acting"), on(true, "idle", true)]).toEqual([["glasses", "pencil"], ["shades", "book"], ["glasses", "wand"], ["none", "none"]]);
    const engine = new BuddyEngine(), before = engine.version;
    engine.notice({ learns: true });
    expect(engine.version).not.toBe(before);
  });

  test("on the desktop it looks where they pressed, with its hands at rest", () => {
    const ring = { show: 1, step: 0, target: { x: 0, y: 0, w: 9, h: 9 }, monitor: null, words: null, round: false, many: true };
    expect([isMark(ring), isMark({ ...ring, words: "Bold" }), isMark({ ...ring, many: false }), isMark({ ...ring, target: null })]).toEqual([true, false, false, false]);
    const poses: (import("../buddy/types").PoseDelta | null)[] = [];
    const life = new DeskLife({ calm: false, asleep: false, level: "lively", desk: (d) => void poses.push(d && structuredClone(d)), react: () => undefined, nap: () => undefined } as unknown as ConstructorParameters<typeof DeskLife>[0]);
    life.frame(0.016);
    life.looks({ x: 400, y: 0 });
    for (let i = 0; i < 30; i++) life.frame(0.016);
    const at = poses.at(-1)!;
    expect([at.look!.x > 0.8, at.lookWeight > 0.9, at.arms]).toEqual([true, true, poses[0]?.arms ?? at.arms]);
    for (let i = 0; i < 90; i++) life.frame(0.016);
    expect(poses.at(-1)).toBeNull();
  });
});

// ── As Lens wires it up ────────────────────────────────────────────────────────

describe("with Lens Core", () => {
  test("a sentence is read there, and how it goes is told to every window", async () => {
    core.answer.pc_watch = () => answer("watches", GO);
    expect(await lensWatches.watch("watch me")).toEqual(answer("watches", GO));
    expect(core.calls).toEqual([{ cmd: "pc_watch", args: { say: "watch me" } }]);
    core.answer.pc_watch_now = () => news("noted");
    const got: WatchNews[] = [];
    const off = lensWatches.heard((n) => got.push(n));
    await settle();
    await settle();
    // It had begun before this window was there.
    expect(got).toEqual([news("noted")]);
    fire("lens://pc/watch", news("done"));
    off();
    fire("lens://pc/watch", news("dropped"));
    expect(got.map((n) => n.how)).toEqual(["noted", "done"]);
  });

  test("news that came first is newer than how it stood", async () => {
    let later: (n: WatchNews) => void = () => undefined;
    core.answer.pc_watch_now = () => new Promise<WatchNews>((r) => (later = r));
    const got: string[] = [];
    lensWatches.heard((n) => got.push(n.how));
    await settle();
    fire("lens://pc/watch", news("done"));
    later(news("noted"));
    await settle();
    expect(got).toEqual(["done"]);
  });

  test("doing it once tells what became of each step, also when none of them worked", async () => {
    core.answer.ai_intent = () => ({ action: "watch_me", args: { say: "do it now", shows: false }, confidence: 0.95, summary: "Do the steps" });
    core.answer.ai_run_intent = () => "q1";
    const steps: string[] = [];
    const run = lensWatches.run((s) => void steps.push(s.line), new AbortController().signal);
    await settle();
    fire(AI_EVENTS.toolProposal, { id: "q1", call_id: "c", tool: "lens_pc_do", summary: 'Click "Format"', args: {}, risk: "auto" });
    fire(AI_EVENTS.delta, { id: "q1", text: "Running X.\n" });
    fire(AI_EVENTS.delta, { id: "q1", text: '✗ Nothing called "Format" is showing.\n' });
    fire(AI_EVENTS.done, { id: "q1", provider: "script", model: "", usage: null, error: "None of X's steps ran." });
    expect([await run, steps]).toEqual(['Running X.\n✗ Nothing called "Format" is showing.\n', ['Click "Format"']]);
    core.answer.ai_intent = () => null;
    expect(lensWatches.run(() => undefined, new AbortController().signal)).rejects.toThrow("There's nothing to do any more.");
  });

  test("a plain command is never taken for one: watching is asked for by itself", async () => {
    const { act } = lensTalkPorts();
    core.answer.magic_get = () => ({ version: 1, routines: [], skills: [], saved_runs: [] });
    core.answer.ai_pc_intent = () => ({ action: "watch_me", args: { say: "watch me", shows: true }, confidence: 0.95, summary: "Watch what you do, and learn it" });
    core.answer.ai_intent = core.answer.ai_pc_intent;
    expect(await act!.read("watch me", true)).toBeNull();
  });
});
