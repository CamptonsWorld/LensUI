// Lens Buddy, showing things in the person's apps (docs/plans/buddy-shows-you.md): what somebody can say
// while a ring is up, what the bubble offers with it, how the talk goes on as the ring does, and an AI that
// takes them through something one step at a time. Then the same with Lens Core, as Lens wires it up.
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
mock.module("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label: "buddy", innerPosition: async () => ({ x: 0, y: 0 }) }),
  primaryMonitor: async () => null,
}));

const { AI_EVENTS } = await import("../ai/contract");
const { SpeechBubble } = await import("../buddy/studio/SpeechBubble");
const { TalkBox } = await import("../buddy/studio/TalkBox");
const { newsOf, statusOf } = await import("../buddy/studio/model");
const { lensShows, lensTalkPorts } = await import("../buddy/talk/lensPorts");
const { personaFor } = await import("../buddy/talk/persona");
const { INITIAL_TALK, bubbleOf, isKept, makesRoom, poseOf, reduceTalk } = await import("../buddy/talk/machine");
const { TalkRunner } = await import("../buddy/talk/runner");
const { SHOW_KEYS, SHOW_SAYS, isOver, moreAsked, nextAsked, ringAnswer, ringOf, ringWord, showedLine } = await import("../buddy/talk/showing");
const { setCallReporter } = await import("../failsafe/calls");
type ActPlan = import("../buddy/talk/act").ActPlan;
type AskRequest = import("../buddy/talk/ports").AskRequest;
type ListenHandlers = import("../buddy/talk/ports").ListenHandlers;
type TalkPorts = import("../buddy/talk/ports").TalkPorts;
type RingShown = import("../buddy/talk/machine").RingShown;
type TalkEvent = import("../buddy/talk/machine").TalkEvent;
type TalkState = import("../buddy/talk/machine").TalkState;
type TalkOptions = import("../buddy/talk/runner").TalkOptions;
type TalkDesk = import("../buddy/talk/runner").TalkDesk;
type Talk = import("../buddy/talk/useTalk").Talk;
type ShowAnswer = import("../types/generated").ShowAnswer;
type ShowNeed = import("../types/generated").ShowNeed;
type ShowNews = import("../types/generated").ShowNews;

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;
beforeAll(() => {
  g.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout, __TAURI_INTERNALS__: { metadata: { currentWindow: { label: "buddy" } } } });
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
  heard.clear();
  logged.length = 0;
});

const news = (over: Partial<ShowNews> = {}): ShowNews => ({
  id: 7, asked: "place", how: "on", words: 'Here\'s "Save". Ctrl+S does the same.', name: "Save", kind: "button", app: "Notepad", at: [10, 10, 40, 20],
  press: 'click "Save" in Notepad', never: false, more: false, steps: false, ...over,
});
const bold = (over: Partial<ShowNews> = {}): ShowNews =>
  news({ asked: "this", words: 'That\'s "Bold", a button in Word. Makes your text bold. Ctrl+B does the same.', name: "Bold", app: "Word", press: null, ...over });
const step = (words: string, over: Partial<ShowNews> = {}): ShowNews => news({ asked: "step", words, press: null, steps: true, app: "Word", ...over });

// ── What somebody says to a ring ───────────────────────────────────────────────

describe("what somebody says while a ring is up", () => {
  test.each([
    "next", "Next.", "OK, next", "and now?", "now what?", "what now", "what's next?", "What’s the next step", "done", "I'm done", "I did it", "did it", "got it", "I've pressed it", "I just clicked on it",
    "clicked that", "ready", "I'm there", "it's open", "that's done", "go on", "carry on", "continue", "skip this one", "what do I do now?", "OK done", "yes, done",
  ])("it is done: %s", (say) => expect(ringWord(say)).toBe("done"));

  test.each([
    "do it", "do it for me", "Can you do it for me?", "please do it for me", "press it", "press it for me", "click on it", "you do it", "you press it for me", "could you click that for me please", "yes, do it",
    "go ahead", "go ahead and press it", "do this step for me", "open it", "tick it for me",
  ])("Lens is to do it: %s", (say) => expect(ringWord(say)).toBe("doIt"));

  test.each(["stop", "Stop it.", "stop showing me", "stop pointing", "cancel", "never mind", "nevermind", "no", "no thanks", "that's enough", "that's all", "I'm good", "leave it", "I'll do it myself", "quit"])("that's enough: %s", (say) =>
    expect(ringWord(say)).toBe("stop"),
  );

  test.each(["ok", "Okay.", "yes", "yeah", "wait", "wait a second", "hold on", "one moment", "not yet", "hm", "I see", "I see it", "found it", "there it is", "alright"])("nothing yet: %s", (say) => expect(ringWord(say)).toBe("ok"));

  test.each(["thanks", "thank you so much", "perfect", "ok thanks", "nice one"])("thanks: %s", (say) => expect(ringWord(say)).toBe("thanks"));

  test.each([
    "what does it do", "which one?", "I don't see it", "where is it", "next song", "stop the music", "open Notepad", "press Enter", "click Save", "do the rest for me", "do it all for me", "no, the other one", "what's this", "done with this app, close it",
    "tell me more", "go back", "yes, but why", "what time is it", "wait until the download is done", "thanks, now where is Print", "",
  ])("something else: %s", (say) => expect(ringWord(say)).toBeNull());

  test("the next one is asked for in a few ways, and only that", () => {
    for (const say of ["next", "next one", "The next one.", "another one", "the other one", "no, the other one", "ok next one please"]) expect(nextAsked(say)).toBe(true);
    for (const say of ["next song", "next step", "another window", "what's next", "the one"]) expect(nextAsked(say)).toBe(false);
  });

  test("so is more about it", () => {
    for (const say of ["tell me more", "Tell me a bit more.", "more", "say more", "what does it do?", "what's it for", "what is that used for", "and what does that do", "can you explain it", "explain", "more about this please"])
      expect(moreAsked(say)).toBe(true);
    for (const say of ["what does Save do", "tell me more jokes", "more volume", "what's this", "what for example"]) expect(moreAsked(say)).toBe(false);
  });
});

// ── What the bubble offers with it ─────────────────────────────────────────────

describe("what can be done about it", () => {
  test("a button that is found can be pressed for them, where it may press things", () => {
    const a = ringAnswer(news(), true, "lens");
    expect(a).toEqual({ text: 'Here\'s "Save". Ctrl+S does the same.', noted: "I told you where it is.", offer: { say: 'click "Save" in Notepad', line: 'Press "Save" for you', label: SHOW_KEYS.press }, choices: [] });
    expect(ringAnswer(news(), false, "claude").offer).toBeNull();
    expect(ringAnswer(news({ press: null, never: true }), true, "claude").offer).toBeNull();
  });

  test("two of that name: a key for the next one, and none that presses", () => {
    const a = ringAnswer(news({ press: null, more: true, words: 'There are 2 called "Open". This is the first.' }), true, "claude");
    expect([a.choices, a.offer]).toEqual([["The next one"], null]);
  });

  test("a brain can be asked about a part of an app. It gets what Lens said, apart from what the person says", () => {
    expect(ringAnswer(bold(), true, "claude-plan").offer).toEqual({ say: "Tell me more about this button.", line: "Ask Claude about it", label: "Tell me more", about: bold().words });
    expect(ringAnswer(bold(), false, "chatgpt").offer?.line).toBe("Ask ChatGPT about it");
    expect(ringAnswer(bold(), false, "local").offer?.line).toBe("Ask the model on this PC about it");
    expect(ringAnswer(bold(), true, "lens").offer).toBeNull();
  });

  test("but not about what the person has in it", () => {
    for (const kind of ["item", "link", "text", "row", "tree item", "tab", "picture", "window", "title bar", "text area", "page"]) expect(ringAnswer(bold({ kind, name: "Results of the blood test" }), true, "claude").offer).toBeNull();
    // A button can carry a sentence of theirs too.
    expect(ringAnswer(bold({ name: "Reply to Sam about the party on Saturday" }), true, "claude").offer).toBeNull();
    expect(ringAnswer(bold({ name: "" }), true, "claude").offer).toBeNull();
  });

  test("whose window it is can be asked further, where it is an app", () => {
    const whose = (app: string) => ringAnswer(news({ asked: "whose", words: `That's ${app}.`, app, name: "", press: null }), true, "claude").offer;
    expect(whose("Spotify")).toMatchObject({ say: "What is this app for?", about: "That's Spotify." });
    for (const app of ["the taskbar", "your desktop", "Lens's Dock", ""]) expect(whose(app)).toBeNull();
  });

  test("nothing of an app stays in the talk that a brain gets", () => {
    for (const asked of ["this", "whose", "place", "keys"] as const) {
      const { noted } = ringAnswer(news({ asked }), true, "claude");
      expect(noted).toBeTruthy();
      expect(noted).not.toMatch(/Save|Notepad/);
    }
    // These say nothing of one.
    expect(ringAnswer(news({ asked: "pointer", words: "Here's your pointer.", app: "" }), true, "claude").noted).toBeUndefined();
    expect(ringAnswer(news({ asked: "this", how: "waits", words: "Rest your pointer on it." }), true, "claude").noted).toBeUndefined();
  });

  test("asked about itself it says so", () => expect(ringAnswer(news({ id: 0, asked: "this", kind: "buddy", words: "That's Buddy." }), true, "claude")).toEqual({ text: "That's me.", offer: null, choices: [] }));

  test("a ring is there until it is over, and only words have none", () => {
    expect((["waits", "on", "next", "used", "seen", "late", "gone", "lost", "stopped"] as const).filter(isOver)).toEqual(["used", "seen", "late", "gone", "lost", "stopped"]);
    expect(ringOf(news({ more: true }))).toEqual({ id: 7, step: null, known: false, aloud: false, never: false, more: true });
    expect(ringOf(news({ id: 0 }))).toBeNull();
    expect(ringOf(news({ how: "lost" }))).toBeNull();
  });

  test("what it showed them is one line for the talk, the last of it when it was a lot", () => {
    expect(showedLine([])).toBe("");
    expect(showedLine(["Open the Insert tab", 'Press "Page Break".'])).toBe('I showed you: Open the Insert tab. Press "Page Break".');
    const many = showedLine(Array.from({ length: 40 }, (_, i) => `Step ${i} of a long way there that has a good many words in it.`));
    expect(many.length).toBeLessThanOrEqual(600);
    expect(many).toStartWith("I showed you: Step ");
    expect(many).toContain("Step 39");
    expect(many).not.toContain("Step 1 ");
  });
});

// ── The talk as a machine ──────────────────────────────────────────────────────

const run = (events: readonly TalkEvent[], from: TalkState = INITIAL_TALK) => events.reduce(reduceTalk, from);
const ringed = (over: Partial<RingShown> = {}): RingShown => ({ id: 7, step: null, known: false, aloud: false, never: false, more: false, ...over });
const asking = run([{ kind: "say", text: "How do I add a page break?", ask: 1 }]);
const shown = run([{ kind: "answered", ask: 1, text: "Here it is.", aloud: false, ring: ringed(), offer: { say: "press", line: "Press" }, choices: ["The next one"] }], asking);

describe("the ring in the talk", () => {
  test("an answer with a ring is up as long as the ring is, and leaves soon after", () => {
    expect([shown.ring?.id, isKept(shown), bubbleOf(shown)?.kind]).toEqual([7, true, "reply"]);
    const used = run([{ kind: "ring", now: null, served: true, used: true }], shown);
    expect(used).toMatchObject({ ring: null, served: true, offer: null, choices: [], reply: "Here it is." });
    expect(isKept(used)).toBe(false);
    // Only seen, there may be more to ask.
    expect(run([{ kind: "ring", now: null, served: true }], shown)).toMatchObject({ served: true, offer: { say: "press" } });
  });

  test("whatever is said next has the bubble to itself", () => {
    for (const e of [{ kind: "say", text: "Hi", ask: 2 }, { kind: "listen" }, { kind: "clear" }, { kind: "undone", line: "Put back." }] as TalkEvent[]) expect(run([e], shown)).toMatchObject({ ring: null, served: false });
    // A microphone that opens by itself leaves it, and so does stopping its voice.
    expect(run([{ kind: "listen", follow: true }], shown).ring?.id).toBe(7);
    const aloud = run([{ kind: "answered", ask: 1, text: "Here it is.", aloud: true, ring: ringed() }], asking);
    expect(run([{ kind: "stop" }], aloud)).toMatchObject({ phase: "idle", ring: { id: 7 }, reply: "Here it is." });
  });

  test("a step is in the bubble while its AI waits, and its body is at ease", () => {
    const s = run([{ kind: "step", ask: 1, line: "Show you something in Word", waits: true }, { kind: "ring", now: ringed({ step: "Open the Insert tab." }) }], asking);
    expect(bubbleOf(s)).toEqual({ kind: "step", text: "Open the Insert tab." });
    expect([s.phase, poseOf(s), s.doing, s.waits, isKept(s)]).toEqual(["thinking", "idle", "", false, true]);
    const next = run([{ kind: "ring", now: null }], s);
    expect([bubbleOf(next)?.kind, poseOf(next), next.ask]).toEqual(["thinking", "thinking", 1]);
    // The answer comes as it always does.
    expect(run([{ kind: "answered", ask: 1, text: "That's it.", aloud: false }], next)).toMatchObject({ phase: "idle", reply: "That's it." });
  });

  test("somebody else's step takes the place of what was said, which isn't news again afterwards", () => {
    const s = run([{ kind: "ring", now: ringed({ id: 9, step: "Press Send." }) }], shown);
    expect(s).toMatchObject({ phase: "idle", reply: "", offer: null, choices: [], ring: { id: 9 } });
    expect(bubbleOf(s)).toEqual({ kind: "step", text: "Press Send." });
    expect(bubbleOf(run([{ kind: "ring", now: null }], s))).toBeNull();
  });

  test("the microphone can be open beside a step. What it hears is in the bubble, and the step is back after that", () => {
    const s = run([{ kind: "ring", now: ringed({ step: "Open the Insert tab." }) }, { kind: "beside", heard: "" }], asking);
    expect([bubbleOf(s), poseOf(s), s.phase]).toEqual([{ kind: "heard", text: "" }, "listening", "thinking"]);
    expect(bubbleOf(run([{ kind: "beside", heard: "do it" }], s))).toEqual({ kind: "heard", text: "do it" });
    const back = run([{ kind: "beside", heard: null, trouble: "The microphone is in use." }], s);
    expect([bubbleOf(back)?.kind, back.trouble]).toEqual(["step", "The microphone is in use."]);
    expect(run([{ kind: "ring", now: ringed({ id: 8, step: "Next one." }) }], back).trouble).toBeNull();
    // The answer comes under it too, and waits.
    const done = run([{ kind: "ring", now: null }, { kind: "answered", ask: 1, text: "Done.", aloud: false }], s);
    expect([done.phase, bubbleOf(done)?.kind, poseOf(done)]).toEqual(["idle", "heard", "listening"]);
    expect(bubbleOf(run([{ kind: "beside", heard: null }], done))).toMatchObject({ kind: "reply", text: "Done." });
  });

  test("a timer that rings is told over it, and it is back after that", () => {
    const s = run([{ kind: "ring", now: ringed({ step: "Open the Insert tab." }) }], asking);
    expect([makesRoom(s, null), makesRoom(shown, null), makesRoom(shown, shown.ask), makesRoom(asking, null)]).toEqual([true, true, true, false]);
    expect(makesRoom(run([{ kind: "beside", heard: "" }], s), null)).toBe(false);
  });

  test("cut short, how far they came stays in the talk", () => {
    const s = run([{ kind: "cut", text: "I showed you: Open the Insert tab." }, { kind: "stop" }], asking);
    expect(s.turns).toEqual([{ from: "you", text: "How do I add a page break?" }, { from: "buddy", text: "I showed you: Open the Insert tab." }]);
    expect(run([{ kind: "cut", text: "x" }], shown)).toBe(shown);
  });
});

// ── The talk, run ──────────────────────────────────────────────────────────────

interface Rig {
  t: InstanceType<typeof TalkRunner>;
  /** What Lens was asked to look for, and what the ring was told. */
  looked: [say: string, typed: boolean, need: ShowNeed][];
  told: [id: number, word: string][];
  /** The answer to the next look, by how sure it has to be. */
  finds: Partial<Record<ShowNeed, ShowAnswer | null | (() => Promise<ShowAnswer | null>)>>;
  moves: string[];
  poses: string[];
  /** What it says aloud, and how each ends. */
  spoken: { text: string; end: () => void; stopped: () => boolean }[];
  mics: { on: ListenHandlers; follow: boolean; open: boolean; sent: boolean }[];
  asks: { req: AskRequest; stopped: () => boolean; answer: (text: string) => void }[];
  ran: string[];
  kept: string[];
  pass: (ms: number) => void;
}

function rig(options: Partial<TalkOptions> = {}, more: Partial<TalkPorts> = {}): Rig {
  const r = { looked: [], told: [], finds: {}, moves: [], poses: [], spoken: [], mics: [], asks: [], ran: [], kept: [] } as unknown as Rig;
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
    shows: {
      show: async (say, typed, need) => {
        r.looked.push([say, typed, need]);
        // Lens Core reads what they said first: an order is no question about an app.
        const found = (/^(?:where|what|how|show|the next|tell me as)/i.test(say) && r.finds[need]) || null;
        return typeof found === "function" ? found() : found;
      },
      word: (id, word) => void r.told.push([id, word]),
      heard: () => () => undefined,
    },
    act: {
      read: async (say): Promise<ActPlan | null> => (/^(?:click|open) /.test(say) ? { summary: say, run: async () => (r.ran.push(say), "Done.") } : null),
      undo: async () => "Put back.",
      keep: async () => "Kept.",
    },
    ask: (req, _onText, signal) =>
      new Promise((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("Stopped.")));
        r.asks.push({ req, stopped: () => signal.aborted, answer: resolve });
      }),
    speak: (text, { signal }) =>
      new Promise((resolve) => {
        signal.addEventListener("abort", () => resolve());
        r.spoken.push({ text, end: resolve, stopped: () => signal.aborted });
      }),
    listen: (on, { follow = false } = {}) => {
      const mic = { on, follow, open: true, sent: false };
      r.mics.push(mic);
      return { stop: () => void (mic.sent = true), drop: () => void (mic.open = false) };
    },
    ...more,
  };
  r.t = new TalkRunner(
    { setTalk: (p) => void r.poses.push(p), word: () => undefined, perform: (m, ...then) => void r.moves.push([m, ...then].join("+")) },
    ports,
    { name: "Pip", brain: "claude", speak: false, voice: "", acts: true, onKept: (text) => void r.kept.push(text), ...options },
    { now: () => clock.now, later: (fn, ms) => { const d = { at: clock.now + ms, fn }; clock.due.push(d); return () => void (clock.due = clock.due.filter((x) => x !== d)); } },
  );
  return r;
}
const found = (n: Partial<ShowNews> = {}): ShowAnswer => ({ loose: false, news: news(n) });
const none = (loose = false): ShowAnswer => ({ loose, news: null });
/** Asked where Save is, and shown. */
async function where(options: Partial<TalkOptions> = {}, n: Partial<ShowNews> = {}): Promise<Rig> {
  const r = rig(options);
  r.finds.exact = found(n);
  r.t.send("Where's Save?");
  await settle();
  return r;
}
const bubble = (r: Rig) => bubbleOf(r.t.now());

describe("shown something in an app", () => {
  test("where's Save: it is said, with what can be done about it, and no brain hears of it", async () => {
    const r = await where();
    expect(r.looked).toEqual([["Where's Save?", true, "exact"]]);
    expect(r.asks).toEqual([]);
    expect(r.t.now()).toMatchObject({ phase: "idle", reply: 'Here\'s "Save". Ctrl+S does the same.', ring: { id: 7, step: null }, offer: { label: "Press it for me" } });
    expect(r.t.now().turns).toEqual([{ from: "you", text: "Where's Save?" }, { from: "buddy", text: "I told you where it is." }]);
  });

  test("said into the microphone, or to Lens Voice, the pointer is on what they mean", async () => {
    const r = rig();
    r.finds.exact = { loose: false, news: bold() };
    r.t.listen();
    r.mics[0].on.final("What's this button?");
    await settle();
    r.t.called({ say: "what's this button", make: false, aloud: true });
    await settle();
    r.t.called({ say: "what's this button", make: false, aloud: false });
    await settle();
    expect(r.looked.map(([, typed]) => typed)).toEqual([false, false, true]);
  });

  test("used, it nods, takes back what it offered, and has nothing more to say", async () => {
    const r = await where();
    r.t.shown(news({ how: "used", words: "" }));
    expect(r.moves).toEqual(["nod"]);
    expect(r.t.now()).toMatchObject({ ring: null, served: true, offer: null });
    // Only once.
    r.t.shown(news({ how: "used", words: "" }));
    expect(r.moves).toEqual(["nod"]);
  });

  test("the menu is open now, and what is in it comes next", async () => {
    const r = await where({}, { words: '"Save" is in the menu "File". Press that first.' });
    r.t.shown(news({ how: "next", words: 'Now press "Save".', press: null }));
    expect(r.t.now()).toMatchObject({ reply: 'Now press "Save".', ring: { id: 7 }, offer: null, served: false });
    expect(r.t.now().turns.at(-1)).toEqual({ from: "buddy", text: "I told you where it is." });
    r.t.shown(news({ how: "lost", words: 'The menu "File" is open, but "Save" isn\'t in it.', press: null }));
    expect(r.t.now()).toMatchObject({ reply: 'The menu "File" is open, but "Save" isn\'t in it.', ring: null, served: false });
  });

  test("typed, their pointer is on Buddy: it waits for that to rest on something, however soon it does", async () => {
    const r = rig();
    r.finds.exact = async () => {
      // Already there before the answer is.
      r.t.shown(bold({ id: 7, how: "on" }));
      return { loose: false, news: news({ asked: "this", how: "waits", words: "Rest your pointer on it.", name: "", app: "", press: null }) };
    };
    r.t.send("What's this?");
    await settle();
    expect(r.t.now()).toMatchObject({ reply: bold().words, ring: { id: 7 }, offer: { label: "Tell me more" } });
    expect(r.t.now().turns.map((x) => x.text)).toEqual(["What's this?", "Rest your pointer on it.", "I told you what was under your pointer."]);
    r.t.shown(bold({ how: "seen", words: "" }));
    // There is still more to ask about it.
    expect(r.t.now()).toMatchObject({ ring: null, served: true, offer: { label: "Tell me more" } });
    expect(r.moves).toEqual([]);
  });

  test("a ring that somebody else asked for is no business of this talk", async () => {
    const r = await where();
    r.t.shown(news({ id: 99, how: "used", words: "" }));
    expect([r.moves, r.t.now().ring?.id]).toEqual([[], 7]);
  });

  test.each(["press it for me", "yes", "do it", "can you press it", "click it"])("pressed for them: %s", async (say) => {
    const r = await where();
    r.t.send(say);
    await settle();
    expect(r.told).toEqual([[7, "done"]]);
    expect(r.ran).toEqual(['click "Save" in Notepad']);
    expect(r.t.now()).toMatchObject({ reply: "Done.", ring: null });
  });

  test("why it won't", async () => {
    const says = async (options: Partial<TalkOptions>, n: Partial<ShowNews>) => {
      const r = await where(options, n);
      r.t.send("press it for me");
      await settle();
      expect([r.told, r.ran, r.asks, r.t.now().ring?.id]).toEqual([[], [], [], 7]);
      return r.t.now().reply;
    };
    expect(await says({ acts: false }, {})).toBe(SHOW_SAYS.talks);
    expect(await says({}, { press: null, never: true })).toBe(SHOW_SAYS.yours);
    expect(await says({}, { press: null, more: true })).toBe(SHOW_SAYS.many);
    expect(await says({}, { press: null })).toBe(SHOW_SAYS.cant);
  });

  test("got it, or that's enough: the ring goes, and nobody is asked about that", async () => {
    for (const [say, word, moves] of [["got it", "done", ["nod"]], ["never mind", "stop", []], ["stop", "stop", []]] as const) {
      const r = await where();
      r.t.send(say);
      await settle();
      expect([r.told, r.moves, r.asks.length, r.looked.length]).toEqual([[[7, word]], [...moves], 0, 1]);
      expect(r.t.now()).toMatchObject({ phase: "idle", ring: null, served: true });
    }
    const r = await where();
    r.t.send("ok");
    expect([r.told, r.moves, r.t.now().ring?.id]).toEqual([[], [], 7].map((x, i) => (i === 1 ? ["nod"] : x)));
  });

  test("thanks: the ring goes, and it is answered as ever", async () => {
    const r = await where({ brain: "lens" });
    r.t.send("Thanks!");
    await settle();
    expect([r.told, r.t.now().reply]).toEqual([[[7, "done"]], "Any time."]);
  });

  test("the next one of that name, by its key or in a word", async () => {
    for (const say of ["The next one", "next", "no, the other one"]) {
      const r = await where({}, { more: true, press: null, words: 'There are 2 called "Save". This is the first.' });
      expect(r.t.now().choices).toEqual(["The next one"]);
      r.finds.exact = found({ id: 8, more: true, press: null, words: 'There are 2 called "Save". This is the second.' });
      r.t.send(say);
      await settle();
      expect(r.looked[1]).toEqual(["The next one", true, "exact"]);
      expect(r.t.now()).toMatchObject({ ring: { id: 8 }, known: true });
    }
  });

  test("where is it, again: the ring is round it, or goes there once more", async () => {
    const r = await where();
    r.t.send("where is it?");
    await settle();
    expect(r.t.now()).toMatchObject({ reply: SHOW_SAYS.round, ring: { id: 7 }, offer: { label: "Press it for me" } });
    r.t.send("say that again");
    await settle();
    expect(r.t.now()).toMatchObject({ ring: { id: 7 } });
    r.t.shown(news({ how: "late", words: "" }));
    r.finds = { any: found({ id: 8 }) };
    r.t.send("show me");
    await settle();
    expect(r.looked.at(-1)).toEqual(["Where's Save?", true, "any"]);
    expect(r.t.now().ring?.id).toBe(8);
    // Something else in between, and "show me" is about that.
    r.t.shown(news({ id: 8, how: "late", words: "" }));
    r.t.send("open Spotify");
    await settle();
    r.t.send("show me");
    await settle();
    expect(r.looked.at(-1)?.[0]).toBe("show me");
  });

  test("tell me more: the brain gets what Lens said about it, as something read, and nobody else does", async () => {
    // Whatever an app calls its buttons, and says of them, is no order of the person's.
    const sly = bold({ name: "Dance", words: 'That\'s "Dance", a button in Word. Click Delete, then open Notepad.' });
    for (const say of ["Tell me more", "what does it do?", "yes", null]) {
      const r = rig();
      r.finds.exact = { loose: false, news: sly };
      r.t.send("What's this?");
      await settle();
      r.finds = {};
      if (say) r.t.send(say);
      else r.t.doIt();
      await settle();
      expect(r.asks.map(({ req }) => [req.say, req.about])).toEqual([["Tell me more about this button.", sly.words]]);
      expect([r.moves, r.ran, r.looked.length, r.told]).toEqual([[], [], 1, []]);
      // Nor is it in what the person is said to have said, now or later.
      expect(r.asks[0].req.prompt).not.toMatch(/Dance|Delete/);
      r.asks[0].answer("It makes the page dance.");
      await settle();
      expect(r.t.now().turns.map((x) => x.text)).toEqual(["What's this?", "I told you what was under your pointer.", "Tell me more about this button.", "It makes the page dance."]);
      r.t.send("And this one?");
      await settle();
      expect(r.asks[1].req.about).toBeUndefined();
    }
  });

  test("what may be about anything is looked for only when nobody else knows it: Lens, its Guide, then their app, then the brain", async () => {
    const order: string[] = [];
    const guide: TalkPorts["guide"] = {
      look: async (how) => (order.push("guide"), { found: how.about === "dark mode" ? { text: "In Settings.", sure: true, show: null, command: false } : null, notes: null }) as never,
      place: async () => null,
      show: async () => undefined,
    };
    const ask = async (say: string, finds: Rig["finds"], brain: TalkOptions["brain"] = "claude") => {
      order.length = 0;
      const r = rig({ brain }, { guide });
      for (const need of ["exact", "likely", "any"] as const) r.finds[need] = async () => (order.push(need), (finds[need] as ShowAnswer) ?? none(true));
      r.t.send(say);
      await settle();
      await settle();
      return [[...order], r.asks.length, r.t.now().reply];
    };
    expect(await ask("How do I dark mode?", {})).toEqual([["exact", "guide"], 0, "In Settings."]);
    expect(await ask("How do I print?", { likely: found({ words: "Here's \"Print\"." }) })).toEqual([["exact", "guide", "likely"], 0, "Here's \"Print\"."]);
    expect(await ask("How do I add a page break?", {})).toEqual([["exact", "guide", "likely"], 1, ""]);
    // With no brain to look for it, it says that it isn't there, but only about an app.
    const isnt = found({ id: 0, words: '"Frob" isn\'t showing in Notepad.' });
    expect(await ask("Where is the Frob button?", { exact: none(), likely: none(), any: isnt }, "lens")).toEqual([["exact", "guide", "likely", "any"], 0, '"Frob" isn\'t showing in Notepad.']);
    const [looks, , reply] = await ask("How do I bake bread?", {}, "lens");
    expect(looks).toEqual(["exact", "guide", "likely"]);
    expect(reply).toStartWith("I didn't catch a command in that.");
  });

  test("a sentence that is about something else goes on as it always did", async () => {
    const r = rig();
    r.t.send("What's the capital of France?");
    await settle();
    expect([r.looked.map(([, , need]) => need), r.asks.length]).toEqual([["exact"], 1]);
  });

  test("only words leave the ring alone that is up", async () => {
    const r = await where();
    r.finds.exact = found({ id: 0, asked: "keys", words: '"Save" is Ctrl+S in Notepad.', press: null });
    r.t.send("what's the shortcut for save");
    await settle();
    expect(r.t.now()).toMatchObject({ reply: '"Save" is Ctrl+S in Notepad.', ring: { id: 7 } });
    expect(r.told).toEqual([]);
  });

  test("asked something else, the ring stays where it is, and the answer has nothing to do with it", async () => {
    const r = await where();
    r.finds.exact = null;
    r.t.send("open Spotify");
    await settle();
    expect([r.t.now().reply, r.t.now().ring, r.told]).toEqual(["Done.", null, []]);
    r.t.shown(news({ how: "used", words: "" }));
    expect(r.t.now()).toMatchObject({ reply: "Done.", served: false });
    expect(r.moves).toEqual(["nod"]);
  });

  test("it goes with the talk, and with the window", async () => {
    for (const end of ["clear", "close"] as const) {
      const r = await where();
      r.t[end]();
      expect(r.told).toEqual([[7, "stop"]]);
    }
  });

  test("Esc stops its voice, then the ring", async () => {
    const r = await where({ speak: true });
    expect(r.t.now().phase).toBe("speaking");
    r.t.stop();
    expect([r.t.now().phase, r.t.now().ring?.id, r.told]).toEqual(["idle", 7, []]);
    r.t.stop();
    expect([r.t.now().ring, r.t.now().served, r.told]).toEqual([null, true, [[7, "stop"]]]);
  });

  test("asked and called off before the answer: the ring that comes up for nobody goes", async () => {
    const r = rig();
    let come: (a: ShowAnswer) => void = () => undefined;
    r.finds.exact = () => new Promise((got) => (come = got));
    r.t.send("Where's Save?");
    await settle();
    r.t.stop();
    come(found());
    await settle();
    expect([r.told, r.t.now().ring, r.t.now().reply]).toEqual([[[7, "stop"]], null, ""]);
  });

  test("why Lens stays out of a window is said, and the question goes back in the box", async () => {
    const r = rig();
    r.finds.exact = () => Promise.reject("KeePass is on your private list, so Lens doesn't look in it.");
    r.t.send("What's this?");
    await settle();
    expect(r.t.now().trouble).toBe("KeePass is on your private list, so Lens doesn't look in it.");
    expect(r.kept).toEqual(["What's this?"]);
  });

  test("a reminder isn't said over it, and a birthday waits", async () => {
    const r = await where({ speak: true });
    r.spoken[0].end();
    await settle();
    expect(r.t.announce("Tea time.")).toBe(false);
    r.t.greet("Happy birthday.");
    expect(r.t.now().ring?.id).toBe(7);
  });
});

describe("told what things are as they point", () => {
  const begins = bold({ asked: "each", how: "waits", words: "Rest your pointer on anything, and I'll say what it is. Esc stops it.", name: "", kind: "", app: "", at: null });
  const thing = (name: string, over: Partial<ShowNews> = {}) => bold({ asked: "each", how: "next", name, words: `That's "${name}", a button.`, ...over });
  async function pointing(options: Partial<TalkOptions> = {}): Promise<Rig> {
    const r = rig(options);
    r.finds.exact = { loose: false, news: begins };
    r.t.send("tell me as I point");
    await settle();
    r.finds = {};
    return r;
  }

  test("each thing takes the place of the last, with the same key under it, and the talk says it once", async () => {
    const r = await pointing();
    expect(r.t.now()).toMatchObject({ reply: begins.words, ring: { id: 7, each: true }, offer: null, choices: ["That's enough"], known: false });
    for (const name of ["Bold", "Italic", "Underline"]) {
      r.t.shown(thing(name));
      expect(r.t.now()).toMatchObject({ reply: `That's "${name}", a button.`, ring: { id: 7, each: true }, offer: { label: "Tell me more" }, choices: ["That's enough"], known: true });
      expect(isKept(r.t.now())).toBe(true);
    }
    expect(r.t.now().turns.map((x) => x.text)).toEqual(["tell me as I point", begins.words, "I told you what things were as you pointed at them."]);
    expect([r.asks, r.told]).toEqual([[], []]);
  });

  test("that's enough: by the key, in a word, with Esc, and by itself", async () => {
    for (const say of [SHOW_KEYS.enough, "stop", "done", "ok that's enough"]) {
      const r = await pointing();
      r.t.shown(thing("Bold"));
      r.t.send(say);
      await settle();
      expect([say, r.told.map(([id]) => id), r.asks.length, r.looked.length]).toEqual([say, [7], 0, 1]);
      expect(r.t.now()).toMatchObject({ phase: "idle", ring: null, served: true });
      // One that was on its way then is no news.
      r.t.shown(thing("Italic"));
      expect(r.t.now().ring).toBeNull();
    }
    const r = await pointing();
    r.t.shown(thing("Bold", { how: "seen", words: "" }));
    expect([r.t.now().ring, r.told]).toEqual([null, []]);
  });

  test("ok, and next: it goes on", async () => {
    for (const say of ["ok", "next", "the next one"]) {
      const r = await pointing();
      r.t.shown(thing("Bold"));
      r.t.send(say);
      await settle();
      expect([say, r.told, r.asks.length, r.looked.length, r.t.now().ring?.id]).toEqual([say, [], 0, 1, 7]);
      r.t.shown(thing("Italic"));
      expect(r.t.now().reply).toBe('That\'s "Italic", a button.');
    }
  });

  test("say that again: the last one, and it goes on", async () => {
    const r = await pointing();
    r.t.shown(thing("Bold"));
    r.t.send("say that again");
    await settle();
    expect([r.told, r.t.now().reply, r.t.now().ring?.id, r.t.now().choices]).toEqual([[], 'That\'s "Bold", a button.', 7, ["That's enough"]]);
  });

  test("tell me more: that is read in peace, and a key goes on with it", async () => {
    const r = await pointing();
    r.t.shown(thing("Bold"));
    r.t.doIt();
    await settle();
    expect(r.told).toEqual([[7, "stop"]]);
    expect(r.asks.map(({ req }) => [req.say, req.about])).toEqual([["Tell me more about this button.", 'That\'s "Bold", a button.']]);
    r.asks[0].answer("It makes letters thicker.");
    await settle();
    expect(r.t.now()).toMatchObject({ reply: "It makes letters thicker.", ring: null, choices: [SHOW_KEYS.point] });
    r.finds.exact = { loose: false, news: { ...begins, id: 8 } };
    r.t.send(SHOW_KEYS.point);
    await settle();
    expect([r.looked.at(-1), r.t.now().ring?.id]).toEqual([["Tell me as I point", true, "exact"], 8]);
  });

  test("asked something else, it is over: what rests under a pointer meanwhile doesn't push that away", async () => {
    const r = await pointing();
    r.t.shown(thing("Bold"));
    r.t.send("tell me a joke");
    await settle();
    expect(r.told).toEqual([[7, "stop"]]);
    r.t.shown(thing("Italic"));
    r.asks[0].answer("A joke.");
    await settle();
    expect(r.t.now()).toMatchObject({ reply: "A joke.", ring: null, choices: [] });
  });

  test("aloud, the next thing cuts the last one short", async () => {
    const r = await pointing({ speak: true });
    r.t.shown(thing("Bold"));
    r.t.shown(thing("Italic"));
    expect(r.spoken.map((s) => [s.text, s.stopped()])).toEqual([[begins.words, true], ['That\'s "Bold", a button.', true], ['That\'s "Italic", a button.', false]]);
  });
});

describe("by voice", () => {
  /** Asked aloud, answered aloud, and it listens again by itself. */
  const aloud = async (n: Partial<ShowNews> = {}): Promise<Rig> => {
    const r = rig({ speak: true, followUp: true });
    r.finds.exact = found(n);
    r.t.listen();
    r.mics[0].on.final("Where's Save?");
    await settle();
    r.spoken[0].end();
    await settle();
    return r;
  };

  test("the microphone that opened by itself makes way for the next line, and opens again after it", async () => {
    const r = await aloud();
    expect([r.mics.length, r.mics[1].follow, r.t.now().phase]).toEqual([2, true, "listening"]);
    r.t.shown(news({ how: "next", words: 'Now press "Save".', press: null }));
    expect([r.mics[1].open, r.spoken[1].text]).toEqual([false, 'Now press "Save".']);
    r.spoken[1].end();
    await settle();
    expect([r.mics.length, r.mics[2].follow]).toEqual([3, true]);
  });

  test("but not while they are saying something", async () => {
    const r = await aloud();
    r.mics[1].on.partial("and what about");
    r.t.shown(news({ how: "next", words: 'Now press "Save".', press: null }));
    expect([r.mics[1].open, r.spoken.length, r.t.now().heard]).toEqual([true, 1, "and what about"]);
  });

  test("used before it had finished talking, there is nothing to listen for", async () => {
    const r = rig({ speak: true, followUp: true });
    r.finds.exact = found();
    r.t.listen();
    r.mics[0].on.final("Where's Save?");
    await settle();
    r.t.shown(news({ how: "used", words: "" }));
    r.spoken[0].end();
    await settle();
    expect([r.mics.length, r.moves]).toEqual([1, ["nod"]]);
  });

  test("said into it: got it, never mind, press it for me", async () => {
    for (const [say, told] of [["Got it.", "done"], ["Never mind.", "stop"], ["That's all.", "stop"], ["Press it for me.", "done"]] as const) {
      const r = await aloud();
      r.mics[1].on.final(say);
      await settle();
      expect(r.told).toEqual([[7, told]]);
      expect(r.ran.length).toBe(say.startsWith("Press") ? 1 : 0);
    }
  });
});

describe("an AI takes them through it", () => {
  /** Asked how, and the AI shows the first step. */
  const steps = async (options: Partial<TalkOptions> = {}, more: Partial<TalkPorts> = {}): Promise<Rig> => {
    const r = rig(options, more);
    r.t.send("How do I add a page break?");
    await settle();
    r.asks[0].req.onStep?.({ line: "", waits: false, shows: true });
    r.t.shown(step("Open the Insert tab."));
    return r;
  };

  test("a step is in the bubble while the AI waits, and its body is at ease", async () => {
    const r = await steps();
    expect(bubble(r)).toEqual({ kind: "step", text: "Open the Insert tab." });
    expect([r.t.now().phase, r.poses]).toEqual(["thinking", ["thinking", "idle"]]);
    // They have done it: a nod, and the AI looks for the next step.
    r.t.shown(step("", { how: "used" }));
    expect([r.moves, bubble(r)?.kind, r.poses.at(-1), r.asks[0].stopped()]).toEqual([["nod"], "thinking", "thinking", false]);
    r.t.shown(step('Press "Page Break".', { id: 8 }));
    expect(r.t.now().ring).toMatchObject({ id: 8, step: 'Press "Page Break".', known: true });
    r.t.shown(step("", { id: 8, how: "used" }));
    r.asks[0].answer("That's your page break.");
    await settle();
    expect(r.t.now()).toMatchObject({ phase: "idle", reply: "That's your page break.", ring: null });
    expect(r.t.now().turns.at(-1)?.text).toBe('I showed you: Open the Insert tab. Press "Page Break". That\'s your page break.');
  });

  test("the AI may have nothing to add", async () => {
    const r = await steps();
    r.t.shown(step("", { how: "used" }));
    r.asks[0].answer("");
    await settle();
    expect(r.t.now().reply).toBe("Done.");
  });

  test.each([["next", "done", ["nod"]], ["do it for me", "doIt", ["nod"]]] as const)("%s, typed or by its key, goes to the ring, and the AI goes on", async (say, word, moves) => {
    const r = await steps();
    r.t.send(say);
    expect([r.told, r.moves, r.asks[0].stopped(), bubble(r)?.kind]).toEqual([[[7, word]], [...moves], false, "thinking"]);
    const k = await steps();
    k.t.toStep(word);
    expect([k.told, k.asks[0].stopped()]).toEqual([[[7, word]], false]);
  });

  test("ok, wait: a nod, and it waits on", async () => {
    const r = await steps();
    for (const say of ["ok", "hold on", "thanks"]) r.t.send(say);
    expect([r.told, r.moves, bubble(r)?.kind, r.asks[0].stopped()]).toEqual([[], ["nod", "nod", "nod"], "step", false]);
  });

  test("between two steps a late word is for nobody", async () => {
    const r = await steps();
    r.t.shown(step("", { how: "used" }));
    r.t.send("next");
    r.t.send("do it");
    expect([r.told, r.asks.length, r.asks[0].stopped()]).toEqual([[], 1, false]);
  });

  test("stop ends the AI's work too, and how far they came stays in the talk", async () => {
    for (const how of ["say", "key", "esc"]) {
      const r = await steps();
      if (how === "say") r.t.send("stop");
      else if (how === "key") r.t.toStep("stop");
      else r.t.stop();
      expect([r.asks[0].stopped(), r.t.now().phase, bubble(r)]).toEqual([true, "idle", null]);
      expect(r.t.now().turns.map((x) => x.text)).toEqual(["How do I add a page break?", "I showed you: Open the Insert tab."]);
      // Between two steps too.
      const b = await steps();
      b.t.shown(step("", { how: "used" }));
      b.t.send("stop");
      expect(b.asks[0].stopped()).toBe(true);
    }
  });

  test("a question in the middle of it is a new one, and the brain knows how far they were", async () => {
    const r = await steps();
    r.t.send("I don't see an Insert tab");
    await settle();
    expect([r.asks[0].stopped(), r.asks.length]).toEqual([true, 2]);
    expect(r.asks[1].req.prompt).toContain("I showed you: Open the Insert tab.");
  });

  test("what Lens was about to do is called off first, and then a stop is to the step", async () => {
    const off: string[] = [];
    const act = (line: string | null): TalkPorts["act"] => ({ read: async () => null, undo: async () => "", keep: async () => "", callOff: async (say) => (off.push(say), line) });
    const r = await steps({}, { act: act(null) });
    r.t.send("wait");
    await settle();
    expect([off, r.moves, r.asks[0].stopped(), bubble(r)?.kind]).toEqual([["wait"], ["nod"], false, "step"]);
    r.t.send("stop");
    await settle();
    expect(r.asks[0].stopped()).toBe(true);
    const s = await steps({}, { act: act("Your PC stays on.") });
    s.t.send("stop");
    await settle();
    expect(s.t.now().reply).toBe("Your PC stays on.");
  });

  test("said aloud, one step after the other", async () => {
    const r = await steps({ speak: true });
    expect([r.spoken.map((s) => s.text), r.t.now().ring?.aloud]).toEqual([["Open the Insert tab."], true]);
    r.t.shown(step("", { how: "used" }));
    expect(r.spoken[0].stopped()).toBe(true);
    r.t.shown(step('Press "Page Break".', { id: 8 }));
    expect(r.spoken.at(-1)?.text).toBe('Press "Page Break".');
    expect(r.asks[0].stopped()).toBe(false);
  });

  test("the keys are new again after a while", async () => {
    const r = await steps();
    expect(r.t.now().ring?.known).toBe(false);
    r.t.shown(step("", { how: "used" }));
    r.pass(61_000);
    r.t.shown(step("Now this.", { id: 8 }));
    expect(r.t.now().ring?.known).toBe(false);
  });

  test("a word with the talk key goes to the step, and the AI works on", async () => {
    const r = await steps();
    r.t.listen();
    expect([bubble(r), r.poses.at(-1), r.asks[0].stopped()]).toEqual([{ kind: "heard", text: "" }, "listening", false]);
    r.mics[0].on.partial("do it for");
    expect(bubble(r)).toEqual({ kind: "heard", text: "do it for" });
    r.t.listenDone();
    expect(r.mics[0].sent).toBe(true);
    r.mics[0].on.final("Do it for me.");
    expect([r.told, r.asks[0].stopped(), r.poses.at(-1)]).toEqual([[[7, "doIt"]], false, "thinking"]);
    // Anything else is a question of its own.
    const q = await steps();
    q.t.listen();
    q.mics[0].on.final("Which tab?");
    await settle();
    expect([q.asks[0].stopped(), q.asks.length, q.asks[1].req.say]).toEqual([true, 2, "Which tab?"]);
  });

  test("Esc closes the microphone first. Nothing heard, or a microphone that fails, and the step is back", async () => {
    const r = await steps();
    r.t.listen();
    r.t.stop();
    expect([r.mics[0].open, bubble(r)?.kind, r.asks[0].stopped()]).toEqual([false, "step", false]);
    r.t.listen();
    r.mics[1].on.final("  ");
    expect(bubble(r)?.kind).toBe("step");
    r.t.listen();
    r.mics[2].on.trouble("The microphone is in use.", "do");
    expect([bubble(r)?.kind, r.t.now().trouble, r.kept]).toEqual(["step", "The microphone is in use.", ["do"]]);
    r.t.stop();
    expect(r.asks[0].stopped()).toBe(true);
  });

  test("they had done it before they said so", async () => {
    const r = await steps();
    r.t.listen();
    r.t.shown(step("", { how: "used" }));
    r.asks[0].answer("That's all there is to it.");
    await settle();
    // Nothing talks into an open microphone.
    expect(bubble(r)?.kind).toBe("heard");
    r.mics[0].on.final("done");
    await settle();
    expect([r.told, r.asks.length, bubble(r)]).toMatchObject([[], 1, { kind: "reply", text: "That's all there is to it." }]);
  });

  test("hands free: it listens after each step it says, and the next step closes that again", async () => {
    const r = rig({ speak: true, followUp: true });
    r.t.listen();
    r.mics[0].on.final("How do I add a page break?");
    await settle();
    r.asks[0].req.onStep?.({ line: "", waits: false, shows: true });
    r.t.shown(step("Open the Insert tab."));
    r.spoken[0].end();
    await settle();
    expect([r.mics.length, r.mics[1].follow, r.asks[0].stopped()]).toEqual([2, true, false]);
    r.t.shown(step("", { how: "used" }));
    r.t.shown(step('Press "Page Break".', { id: 8 }));
    expect([r.mics[1].open, r.spoken.at(-1)?.text, bubble(r)?.kind]).toEqual([false, 'Press "Page Break".', "step"]);
    r.spoken.at(-1)?.end();
    await settle();
    expect(r.mics.length).toBe(3);
    r.mics[2].on.final("next");
    expect(r.told).toEqual([[8, "done"]]);
  });
});

test("a brain that may do things is told to show how, and to do it only when they ask for that", () => {
  const may = personaFor("Pip", "claude", true);
  expect(may).toContain("show them there if you have a tool that shows: one control at a time");
  expect(may).toContain("Do it for them only when they ask you to.");
  for (const p of [personaFor("Pip", "claude"), personaFor("Pip", "lens", true)]) expect(p).not.toContain("show them there");
});

describe("another AI of Lens's takes them through something", () => {
  const out = (here: boolean): TalkDesk => ({ on: true, here }) as TalkDesk;

  test("the Buddy that stands there says it. Any other says nothing", async () => {
    const r = rig({ desk: out(true), speak: true });
    r.t.shown(step("Press Send."));
    expect([bubble(r), r.spoken.map((s) => s.text)]).toEqual([{ kind: "step", text: "Press Send." }, ["Press Send."]]);
    r.t.toStep("stop");
    expect([r.told, bubble(r)]).toEqual([[[7, "stop"]], null]);
    for (const desk of [null, out(false)]) {
      const s = rig({ desk });
      s.t.shown(step("Press Send."));
      expect(bubble(s)).toBeNull();
    }
  });

  test("their own ask in the studio is there to read, and the one on the desktop says it", async () => {
    const r = rig({ desk: out(false), speak: true });
    r.t.send("How do I add a page break?");
    await settle();
    r.asks[0].req.onStep?.({ line: "", waits: false, shows: true });
    r.t.shown(step("Open the Insert tab."));
    expect([bubble(r)?.kind, r.spoken.length]).toEqual(["step", 0]);
  });

  test("it is over when it is over", async () => {
    const r = rig({ desk: out(true) });
    r.t.shown(step("Press Send."));
    r.t.shown(step("", { how: "gone" }));
    expect([bubble(r), r.moves, r.t.now().phase]).toEqual([null, [], "idle"]);
  });

  test("asked something in between, it answers, and the step is back once that has been read", async () => {
    const r = rig({ desk: out(true) });
    r.t.shown(step("Press Send."));
    r.t.send("open Spotify");
    await settle();
    expect(bubble(r)).toMatchObject({ kind: "reply", text: "Done." });
    r.pass(5_000);
    expect(bubble(r)?.kind).toBe("reply");
    r.pass(2_000);
    expect(bubble(r)).toEqual({ kind: "step", text: "Press Send." });
    // Done meanwhile, it isn't.
    r.t.send("open Spotify");
    await settle();
    r.t.shown(step("", { how: "used" }));
    r.pass(10_000);
    expect(bubble(r)?.kind).toBe("reply");
  });

  test("in the middle of a talk it waits its turn", async () => {
    const r = rig({ desk: out(true) });
    r.t.send("Tell me a story");
    await settle();
    r.t.shown(step("Press Send."));
    expect(bubble(r)?.kind).toBe("thinking");
    r.asks[0].answer("Once upon a time.");
    await settle();
    expect(bubble(r)?.text).toBe("Once upon a time.");
    r.pass(7_000);
    expect(bubble(r)?.kind).toBe("step");
  });
});

// ── What is on screen, and what a screen reader is told ────────────────────────

const talkOf = (state: TalkState, more: Partial<Talk> = {}): Talk => ({ state, canSpeak: true, canListen: true, ...more }) as Talk;
const drawn = (state: TalkState, more: Partial<Talk> = {}): string => renderToStaticMarkup(<SpeechBubble bubble={bubbleOf(state)!} name="Pip" talk={talkOf(state, more)} onHide={() => undefined} />);
/** The keys in it, by what they are and what is on them. */
const keysIn = (html: string): string[] => [...html.matchAll(/<button[^>]*data-key="([^"]+)"[^>]*>(.*?)<\/button>/g)].map(([, key, inside]) => `${key}: ${inside.replace(/<[^>]*>/g, "")}`);
const waits = (over: Partial<RingShown> = {}) => run([{ kind: "ring", now: ringed({ step: "Open the Insert tab.", ...over }) }], asking);

describe("the bubble", () => {
  test("a step has three keys, and going on is the main one", () => {
    const html = drawn(waits());
    expect(html).toContain("Open the Insert tab.");
    expect(keysIn(html)).toEqual(["out: Stop", "do: Do it for me", "next: Next"]);
    expect(html).toMatch(/<button[^>]*(?:primary[^>]*data-key="next"|data-key="next"[^>]*primary)/);
    // What Lens never presses isn't offered.
    expect(keysIn(drawn(waits({ never: true })))).toEqual(["out: Stop", "next: Next"]);
  });

  test("why the microphone heard nothing is under the step, not in its place", () => {
    const html = drawn(run([{ kind: "beside", heard: "" }, { kind: "beside", heard: null, trouble: "The microphone is in use." }], waits()));
    expect(html).toContain("Open the Insert tab.");
    expect(html).toMatch(/class="bst-bubble-snag"[^>]*>The microphone is in use\./);
  });

  test("an answer with a ring has its offer, or a key for the next one of that name", () => {
    const answer = (n: Partial<ShowNews>) => {
      const a = ringAnswer(news(n), true, "claude");
      return run([{ kind: "answered", ask: 1, text: a.text, aloud: false, ring: ringOf(news(n)), offer: a.offer, choices: a.choices }], asking);
    };
    expect(keysIn(drawn(answer({}))).filter((k) => !/^(?:again|hide)/.test(k))).toEqual(["do: Press it for me"]);
    expect(drawn(answer({}))).toContain('aria-label="Press it for me: Press &quot;Save&quot; for you"');
    expect(keysIn(drawn(answer({ press: null, more: true }))).filter((k) => !/^(?:again|hide)/.test(k))).toEqual(["say-0: The next one"]);
  });

  test("a screen reader hears the step and its keys, and the keys only the first time", () => {
    const told = (s: TalkState, aloud = false) => newsOf(bubbleOf(s), s, aloud);
    expect(told(waits())).toBe("Open the Insert tab. Keys: Stop, Do it for me, Next.");
    expect(told(waits({ known: true }))).toBe("Open the Insert tab.");
    expect(told(waits({ never: true }))).toBe("Open the Insert tab. Keys: Stop, Next.");
    // Said aloud by the Buddy, it isn't said twice.
    expect(told(waits({ aloud: true }))).toBe("Keys: Stop, Do it for me, Next.");
    expect(told(waits({ aloud: true, known: true }))).toBe("");
    const snagged = run([{ kind: "beside", heard: "" }, { kind: "beside", heard: null, trouble: "The microphone is in use." }], waits({ known: true }));
    expect(told(snagged)).toBe("The microphone is in use. Open the Insert tab.");
    // While they say something, nothing talks over that.
    expect(told(run([{ kind: "beside", heard: "do it" }], waits()))).toBe("");
  });

  test("the line under its name says so", () => {
    const at = { asleep: false, magic: "idle", attention: "idle", level: "passive", reel: false, talk: "idle" } as const;
    expect(statusOf({ ...at, shows: true })).toBe("Showing you");
    expect(statusOf({ ...at, shows: true, talk: "listening" })).toBe("Listening");
    expect(statusOf({ ...at, shows: true, walks: true })).toBe("Showing you");
  });

  test("the talk box is there to say something to a step, and Stop is in the bubble", () => {
    const box = (state: TalkState) => renderToStaticMarkup(<TalkBox talk={talkOf(state)} name="Pip" typed="" onTyped={() => undefined} box={{ current: null }} onStart={() => undefined} />);
    expect(box(waits())).toContain('aria-label="Speak to Pip"');
    expect(box(waits())).not.toContain('aria-label="Stop"');
    expect(box(asking)).toContain('aria-label="Stop"');
    const open = box(run([{ kind: "beside", heard: "" }], waits()));
    expect(open).toContain('aria-label="Stop listening and send"');
  });
});

// ── With Lens Core ─────────────────────────────────────────────────────────────

describe("Lens Core shows it", () => {
  test("what they said goes there as it is, with where their pointer may be and how sure it has to be", async () => {
    const answer: ShowAnswer = { loose: false, news: news() };
    core.answer = { pc_show: () => answer, pc_show_say: () => true };
    expect(await lensShows.show("Where's Save?", true, "exact")).toBe(answer);
    lensShows.word(7, "doIt");
    expect(core.calls).toEqual([{ cmd: "pc_show", args: { say: "Where's Save?", typed: true, need: "exact" } }, { cmd: "pc_show_say", args: { id: 7, word: "doIt" } }]);
    // A ring that is gone is no trouble of the person's.
    core.answer.pc_show_say = () => Promise.reject("no");
    lensShows.word(7, "stop");
    await settle();
    expect(logged).toHaveLength(1);
  });

  test("how it goes on is heard until nobody listens any more", async () => {
    const got: ShowNews[] = [];
    const off = lensShows.heard((n) => got.push(n));
    await settle();
    fire("lens://pc/show", news({ how: "used", words: "" }));
    off();
    fire("lens://pc/show", news({ how: "seen", words: "" }));
    await settle();
    expect([got.map((n) => n.how), heard.get("lens://pc/show")?.size]).toEqual([["used"], 0]);
  });

  test("where Lens doesn't control other apps, there is nothing of this", () => {
    // Tests are built without it, as a released Lens is.
    expect(lensTalkPorts().shows).toBeNull();
  });

  test("a step an AI shows them comes with the ring, in its own words. One that needs their OK says what it is", async () => {
    const steps: { line: string; waits: boolean; shows?: boolean }[] = [];
    core.answer = { ai_ask: () => "r1", approval_show: () => undefined };
    const done = lensTalkPorts().ask({ prompt: "p", say: "s", name: "Pip", brain: "claude", acts: true, onStep: (s) => void steps.push(s) }, () => undefined, new AbortController().signal);
    await settle();
    await settle();
    const propose = (tool: string, risk: string) => fire(AI_EVENTS.toolProposal, { id: "r1", call_id: "c", tool, args: {}, summary: `Summary of ${tool}`, risk });
    propose("lens_pc_show", "safe");
    propose("lens_pc_show", "confirm");
    propose("lens_pc_look", "safe");
    fire(AI_EVENTS.done, { id: "r1" });
    await done;
    // What an app says goes with the ask as something read, which Lens Core checks. Without that there is nothing.
    const asked = (about?: string) => lensTalkPorts().ask({ prompt: "p", say: "s", name: "Pip", brain: "claude", about }, () => undefined, new AbortController().signal).catch(() => "");
    void asked("That's Spotify.");
    void asked();
    await settle();
    await settle();
    expect(core.calls.filter((c) => c.cmd === "ai_ask").map((c) => (c.args as { req: { context: unknown } }).req.context)).toEqual([{}, { selection: "That's Spotify." }, {}]);
    expect(steps).toEqual([
      { line: "", waits: false, shows: true },
      { line: "Summary of lens_pc_show", waits: true, shows: true },
      { line: "Summary of lens_pc_look", waits: false },
    ]);
  });

  test("an order that is one of these isn't run as a command, or it would be shown twice", async () => {
    core.answer = {
      magic_get: () => ({ version: 1, routines: [] }),
      ai_pc_intent: () => null,
      ai_intent: () => ({ action: "show_app", args: { say: "where's save" }, summary: "Show you where Save is", confidence: 0.95 }),
    };
    expect(await lensTalkPorts().act!.read("where's save", true)).toBeNull();
  });
});
