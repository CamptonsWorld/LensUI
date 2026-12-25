// Lens Buddy, taking someone through a lesson of Lens's Guide: "show me around", "teach me voice
// control", Next and Back, noticing when a step is done, leaving and coming back. Then the same with
// the Guide's own ring and record, as Lens wires them up.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const core = { calls: [] as { cmd: string; args?: Record<string, unknown> }[], answer: {} as Record<string, (args?: Record<string, unknown>) => unknown> };
const sent: { name: string; payload: unknown }[] = [];
const heard = new Map<string, Set<(e: { payload: unknown }) => void>>();
const fire = (name: string, payload: unknown) => [...(heard.get(name) ?? [])].forEach((fn) => fn({ payload }));
let label = "buddy";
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
  emit: async (name: string, payload: unknown) => void sent.push({ name, payload }),
  emitTo: async () => undefined,
}));
mock.module("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ label, innerPosition: async () => ({ x: 0, y: 0 }) }),
  primaryMonitor: async () => null,
}));

const { defaultSettings } = await import("../buddy/store");
const { TRY_LEARNING } = await import("../buddy/studio/model");
const { SpeechBubble } = await import("../buddy/studio/SpeechBubble");
const { TalkTab } = await import("../buddy/studio/TalkTab");
const { lensWalk } = await import("../buddy/talk/lensWalk");
const { bubbleOf } = await import("../buddy/talk/machine");
const { quickReply } = await import("../buddy/talk/quick");
const { TalkRunner } = await import("../buddy/talk/runner");
const { LEFT_LINE, allLine, inOrder, lessonAfter, lessonOn, shortName, stepLine, walkAsked, walkOf, walkWord } = await import("../buddy/talk/walk");
const { setCallReporter } = await import("../failsafe/calls");
const { GUIDE_EVENTS } = await import("../guide/coach");
const { GUIDE_INDEX } = await import("../guide/indexData");
const { GUIDE_ANCHORS } = await import("../guide/anchors");
type TalkPorts = import("../buddy/talk/ports").TalkPorts;
type WalkPort = import("../buddy/talk/ports").WalkPort;
type TalkOptions = import("../buddy/talk/runner").TalkOptions;
type Talk = import("../buddy/talk/useTalk").Talk;

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const g = globalThis as Record<string, unknown>;
const windowBefore = Object.getOwnPropertyDescriptor(globalThis, "window");
const logged: string[] = [];
let reporterBefore: ReturnType<typeof setCallReporter>;
beforeAll(() => {
  g.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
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
  sent.length = 0;
  logged.length = 0;
  heard.clear();
  label = "buddy";
});

const { lessons } = GUIDE_INDEX;
const lesson = (id: string) => lessons.find((l) => l.id === id)!;

// ── What was asked for ─────────────────────────────────────────────────────────────────────────

describe("asking to be shown around", () => {
  test.each([
    "show me around", "Show me around Lens.", "can you show me around please", "take me on a tour", "give me a quick tour", "I'd like a tour", "tour", "start the tour", "I'm new here", "I’m new to Lens",
    "where do I start?", "how do I get started", "show me the ropes", "walk me around the desktop", "a tour of my desktop",
  ])("%s", (say) => expect(walkAsked(say)).toEqual({ about: "" }));

  test.each([
    ["show me around Settings", "settings"],
    ["take a tour of Settings", "settings"],
    ["teach me voice control", "voice control"],
    ["walk me through the keyboard shortcuts", "keyboard shortcuts"],
    ["could you teach me how to use the browser", "browser"],
    ["give me a lesson on privacy", "privacy"],
    ["start the voice control lesson", "voice control"],
    ["I want to learn about workspaces", "workspaces"],
  ])("%s", (say, about) => expect(walkAsked(say)).toEqual({ about }));

  test.each(["what can you teach me", "what lessons are there?", "teach me something", "list the lessons", "what else can I learn"])("%s", (say) => expect(walkAsked(say)).toBe("all"));

  test.each(["show me how to hide the Dock", "teach me how to hide the Dock", "show me the theme settings", "what is the Dock", "open Notepad", "show me", "look around", "dance"])("not: %s", (say) =>
    expect(walkAsked(say)).toBeNull(),
  );

  test("a word on the way is only a word on the way while there is one", () => {
    for (const say of ["next", "Next.", "ok", "got it", "go on", "I did it", "yes", "skip this one", "what's next?", "done"]) expect(walkWord(say, true)).toBe("next");
    for (const say of ["back", "go back", "the previous one"]) expect(walkWord(say, true)).toBe("back");
    for (const say of ["Skip tour", "skip lesson", "that's enough", "stop the tour", "not now"]) expect(walkWord(say, true)).toBe("end");
    for (const say of ["next", "ok", "back", "done", "that's enough"]) expect(walkWord(say, false)).toBeNull();
    for (const say of ["go on", "carry on with the tour", "where were we"]) expect(walkWord(say, false)).toBe("resume");
    for (const say of ["open Notepad", "what is the Dock", "next song", "next track", "go back to dark mode"]) expect(walkWord(say, true)).toBeNull();
  });
});

describe("which lesson it is", () => {
  test.each([
    ["", "desktop-tour"], ["settings", "settings-tour"], ["voice control", "voice-control"], ["voice", "voice-control"], ["keyboard shortcuts", "keyboard-map"], ["privacy", "ai-privacy"], ["themes", "make-it-yours"],
    ["browser", "browser-and-approvals"], ["lens browser", "browser-and-approvals"], ["gestures", "phone-and-gestures"], ["my phone", "phone-and-gestures"], ["free up space", "free-up-space"], ["make it yours", "make-it-yours"],
    ["undo", "undo-anything"], ["snapping", "windows-like-a-pro"], ["wallpaper", "living-desktop"],
  ])("%s", (about, id) => expect(lessonOn(lessons, about)?.id ?? null).toBe(id));

  test.each(["pasta", "the piano", "dock", "lens magic"])("none: %s", (about) => expect(lessonOn(lessons, about)).toBeNull());

  test("every lesson can be asked for by its own name, and by the name the list gives", () => {
    for (const l of lessons) {
      for (const name of [l.title, shortName(l.title)]) {
        const asked = walkAsked(`teach me ${name}`);
        expect(asked && asked !== "all" ? lessonOn(lessons, asked.about)?.id : null).toBe(l.id);
      }
    }
  });
});

describe("a lesson as something to go through", () => {
  test("every step of every lesson says something, and has a place only where one can be shown", () => {
    for (const l of lessons) {
      const walk = walkOf(l);
      expect(walk.steps.length).toBe(l.steps.length);
      for (const [i, s] of walk.steps.entries()) {
        expect(stepLine(walk, i).startsWith(s.title)).toBe(true);
        expect(stepLine(walk, i)).not.toContain("..");
        if (s.opens) expect(s.place).not.toBeNull();
        // Nothing that takes the keyboard opens by itself.
        if (["command", "palette", "mini"].includes(s.place?.target.surface ?? "")) expect(s.opens).toBe(false);
      }
    }
  });

  test("each stop of a tour is a place of its own", () => {
    for (const id of ["desktop-tour", "settings-tour"]) {
      for (const s of walkOf(lesson(id)).steps) {
        expect(s.opens).toBe(true);
        const { anchor = "" } = s.place!.target;
        expect(anchor in GUIDE_ANCHORS || anchor.startsWith("settings.nav.")).toBe(true);
      }
    }
  });

  test("the first line says what this is, and where it picks up", () => {
    expect(stepLine(walkOf(lesson("desktop-tour")), 0, true)).toStartWith("A tour of your desktop, in 5 stops. The Lens orb. ");
    expect(stepLine(walkOf(lesson("make-it-yours")), 0, true)).toStartWith("Make it yours, in 4 steps. Choose a theme pack. ");
    expect(stepLine(walkOf(lesson("make-it-yours")), 2, true)).toStartWith("Make it yours, from step 3 of 4. ");
    expect(stepLine(walkOf(lesson("make-it-yours")), 2)).toStartWith("Pick a dock style. ");
  });

  test("one leads to the next, in the Guide's order", () => {
    expect(inOrder(lessons).slice(0, 2).every((l) => l.tour)).toBe(true);
    expect(lessonAfter(lessons, "first-five-minutes")?.id).toBe("make-it-yours");
    expect(lessonAfter(lessons, inOrder(lessons).at(-1)!.id)).toBeNull();
    expect(lessonAfter(lessons, "desktop-tour")).toBeNull();
    expect(allLine(["Make it yours: themes, accents, dock and pointers", "Voice control"])).toContain("Make it yours, Voice control.");
  });
});

// ── Through a whole talk ───────────────────────────────────────────────────────────────────────

interface Stand extends WalkPort {
  marks: string[];
  records: string[];
  key: ((key: "next" | "back" | "end") => void) | null;
  done: (() => void) | null;
  shown: string[];
}
const stand = (over: Partial<Record<string, { at?: number; blocked?: string }>> = {}): Stand => {
  const port: Stand = {
    marks: [], records: [], key: null, done: null, shown: [],
    find: async (about) => {
      const l = lessonOn(lessons, about);
      return l && { walk: walkOf(l), at: over[l.id]?.at ?? 0, next: lessonAfter(lessons, l.id)?.title ?? null, blocked: over[l.id]?.blocked ?? "" };
    },
    names: async () => inOrder(lessons).filter((l) => !l.tour).map((l) => l.title),
    mark: (walk, at, keyed) => {
      port.marks.push(`${walk.id} ${at}`);
      port.key = keyed;
      return () => {
        port.marks.push("gone");
        port.key = null;
      };
    },
    show: async (step) => void port.shown.push(step.title),
    until: (_check, done) => {
      port.done = done;
      return () => {
        port.done = null;
      };
    },
    record: (walk, at, did) => void port.records.push(`${walk.id} ${at} ${did ? "done" : "skipped"}`),
  };
  return port;
};
const talkWith = (walk: Stand | WalkPort, options: Partial<TalkOptions> = {}, more: Partial<TalkPorts> = {}) => {
  const body = { moves: [] as string[], setTalk: () => undefined, word: () => undefined, perform: (id: string) => void body.moves.push(id) };
  const asked: string[] = [];
  const ports: TalkPorts = {
    brains: ["lens", "claude"], speak: null, voices: [], listen: null, walk,
    ask: async (req) => {
      asked.push(req.say);
      return "From the brain.";
    },
    ...more,
  };
  const runner = new TalkRunner(body, ports, { name: "Pip", brain: "claude", speak: false, voice: "", ...options });
  const said = async (text: string) => {
    runner.send(text);
    await settle();
    return bubbleOf(runner.now())?.text ?? "";
  };
  return { runner, body, asked, said };
};

describe("through the talk", () => {
  test("round the desktop, stop by stop, to the end", async () => {
    const port = stand();
    const { runner, said, body, asked } = talkWith(port);
    expect(await said("show me around")).toStartWith("A tour of your desktop, in 5 stops. The Lens orb.");
    expect(runner.now().walk).toEqual({ at: 0, of: 5, out: "Skip tour", here: true });
    expect(await said("next")).toStartWith("Quick settings. ");
    expect(await said("ok")).toStartWith("Your Dock. ");
    expect(await said("go back")).toStartWith("Quick settings. ");
    for (let i = 0; i < 3; i++) await said("next");
    expect(runner.now().walk).toMatchObject({ at: 4, of: 5 });
    // The ring of a step goes before the next one comes.
    expect(port.marks.filter((m) => m !== "gone")).toEqual([0, 1, 2, 1, 2, 3, 4].map((n) => `desktop-tour ${n}`));
    expect(await said("next")).toBe("That's your desktop. There's a tour of Settings too.");
    expect(port.marks.at(-1)).toBe("gone");
    expect(runner.now()).toMatchObject({ walk: null, offer: { label: "Tour Settings" } });
    // "Yes" is to what it has just offered.
    expect(await said("yes")).toStartWith("A tour of Settings, in 5 stops.");
    expect(asked).toEqual([]);
    expect(body.moves).toEqual([]);
  });

  test("the keys beside the ring do the same as the words", async () => {
    const port = stand();
    const { runner } = talkWith(port);
    runner.send("show me around");
    await settle();
    port.key!("next");
    await settle();
    expect(runner.now().walk?.at).toBe(1);
    port.key!("back");
    await settle();
    expect(runner.now().walk?.at).toBe(0);
    port.key!("end");
    await settle();
    expect(runner.now()).toMatchObject({ walk: null, reply: LEFT_LINE });
    expect(port.key).toBeNull();
    expect(port.records).toEqual(["desktop-tour 0 done", "desktop-tour 0 skipped"]);
  });

  test("something else asked in between is answered, and the tour waits", async () => {
    const { runner, said, asked } = talkWith(stand());
    await said("show me around");
    expect(await said("what is a penguin")).toBe("From the brain.");
    expect(asked).toEqual(["what is a penguin"]);
    expect(runner.now().walk).toEqual({ at: 0, of: 5, out: "Skip tour", here: false });
    expect(await said("go on")).toStartWith("Quick settings. ");
  });

  test("left half way, it can be picked up where it was", async () => {
    const port = stand();
    const { runner, said } = talkWith(port);
    await said("show me around");
    await said("next");
    expect(await said("that's enough")).toBe(LEFT_LINE);
    expect(runner.now().walk).toBeNull();
    expect(port.marks.at(-1)).toBe("gone");
    // Left, "next" is for the brain again.
    expect(await said("next")).toBe("From the brain.");
    expect(await said("go on")).toStartWith("A tour of your desktop, from step 2 of 5. Quick settings.");
    // "Stop" with nothing being said is to the tour too.
    expect(await said("stop")).toBe(LEFT_LINE);
    runner.clear();
    expect(await said("go on")).toBe("From the brain.");
  });

  test("a lesson notices when a step is done, and waits for the person all the same", async () => {
    const port = stand();
    const { runner, said, body } = talkWith(port);
    expect(await said("teach me make it yours")).toStartWith("Make it yours, in 4 steps. Choose a theme pack.");
    port.done!();
    expect(bubbleOf(runner.now())?.text).toBe('New look applied. You can always return with "Reset to" in the hero. Say "next" when you\'re ready.');
    expect(runner.now().walk).toMatchObject({ at: 0, here: true });
    expect(body.moves).toEqual(["nod"]);
    await said("next");
    // Not done, and it can tell: skipped, not done.
    await said("next");
    await said("next");
    expect(await said("done")).toBe('That\'s all of it. Next there\'s "Windows like a pro".');
    expect(port.records).toEqual(["make-it-yours 0 done", "make-it-yours 1 skipped", "make-it-yours 2 skipped", "make-it-yours 3 done"]);
    expect(runner.now().offer).toEqual({ say: "teach me Windows like a pro", line: "Go on to Windows like a pro", label: "Next lesson" });
    // Its hand is up for theirs.
    expect(body.moves).toEqual(["nod", "highFive"]);
    expect(await said("yes")).toStartWith("Windows like a pro, in 5 steps.");
  });

  test("done in the middle of something else, it is remembered and nothing is cut off", async () => {
    const port = stand();
    const { runner, said } = talkWith(port);
    await said("teach me make it yours");
    await said("what is a penguin");
    port.done!();
    expect(bubbleOf(runner.now())?.text).toBe("From the brain.");
    await said("next");
    expect(port.records).toEqual(["make-it-yours 0 done"]);
  });

  test("a place that takes the keyboard is shown when it is asked for", async () => {
    const port = stand();
    const { runner, said } = talkWith(port);
    await said("teach me windows like a pro");
    expect(runner.now().show?.target.surface).toBe("command");
    expect(await said("show me")).toBe("Here it is.");
    expect(port.shown).toEqual(["Snap and arrange"]);
    expect(runner.now().walk).toMatchObject({ at: 0, here: true });
    await said("next");
    expect(runner.now().show).toBeNull();
  });

  test("a lesson that was begun before goes on from there, and one that can't be done says why", async () => {
    const { said, runner } = talkWith(stand({ "keyboard-map": { at: 2 }, "voice-control": { blocked: "Voice control isn't in this build yet." } }));
    expect(await said("teach me the keyboard")).toStartWith("Keyboard map, from step 3 of 5. Windows.");
    expect(await said("teach me voice control")).toBe("Voice control isn't in this build yet.");
    expect(runner.now().walk).toMatchObject({ here: false });
  });

  test("all it can teach, by name", async () => {
    const { said, runner } = talkWith(stand());
    const line = await said("what can you teach me");
    for (const l of lessons.filter((x) => !x.tour)) expect(line).toContain(shortName(l.title));
    expect(runner.now().turns.at(-1)?.text).toBe("What I can teach you.");
    expect(line.length).toBeLessThan(600);
  });

  test("where there is no Lens to go round, it is something to say to the brain", async () => {
    const { said, asked } = talkWith(null as unknown as WalkPort);
    expect(await said("show me around")).toBe("From the brain.");
    expect(asked).toEqual(["show me around"]);
  });

  test("said aloud, Next cuts in, and a talk by voice goes on by voice", async () => {
    const port = stand();
    const spoken: string[] = [];
    const mics: ((text: string) => void)[] = [];
    let finish: () => void = () => undefined;
    const { runner } = talkWith(port, { speak: true, followUp: true }, {
      speak: (text, { signal }) => {
        spoken.push(text);
        return new Promise<void>((resolve) => {
          finish = resolve;
          signal.addEventListener("abort", () => resolve());
        });
      },
      listen: (on) => {
        mics.push(on.final);
        return { stop: () => undefined, drop: () => undefined };
      },
    });
    runner.listen();
    mics[0]("show me around");
    await settle();
    expect(runner.now().phase).toBe("speaking");
    // Pressed while it still talks.
    port.key!("next");
    await settle();
    expect(spoken).toHaveLength(2);
    expect(runner.now()).toMatchObject({ phase: "speaking", walk: { at: 1 } });
    finish();
    await settle();
    await settle();
    expect(runner.now().phase).toBe("listening");
    expect(mics).toHaveLength(2);
    // The step stays in the bubble while it listens.
    expect(bubbleOf(runner.now())?.kind).toBe("reply");
    mics[1]("next");
    await settle();
    expect(runner.now().walk).toMatchObject({ at: 2 });
    // "Stop" while it talks is to its voice, and the tour stays.
    runner.stop();
    expect(runner.now()).toMatchObject({ phase: "idle", walk: { at: 2, here: true } });
  });

  test("closing the window takes the ring with it", async () => {
    const port = stand();
    const { runner, said } = talkWith(port);
    await said("show me around");
    runner.close();
    expect(port.marks.at(-1)).toBe("gone");
  });
});

// ── In the bubble ──────────────────────────────────────────────────────────────────────────────

describe("the keys in the bubble", () => {
  const draw = (state: Partial<Talk["state"]>) => {
    const base = talkWith(stand()).runner.now();
    const talk = { state: { ...base, ...state }, canSpeak: false, canListen: false } as unknown as Talk;
    return renderToStaticMarkup(<SpeechBubble bubble={{ kind: "reply", text: "Quick settings." }} name="Pip" talk={talk} onHide={() => undefined} />);
  };
  const keys = (html: string) => [...html.matchAll(/<button[^>]*>(?:<span[^>]*>)?([^<]+)/g)].map((m) => m[1]).filter((t) => /[a-z]/.test(t));

  test("Skip tour, Back and Next, and Done at the last one", () => {
    expect(keys(draw({ walk: { at: 0, of: 5, out: "Skip tour", here: true } }))).toEqual(["Skip tour", "Next"]);
    const middle = draw({ walk: { at: 1, of: 5, out: "Skip tour", here: true } });
    expect(keys(middle)).toEqual(["Skip tour", "Back", "Next"]);
    expect(middle).toContain("2 of 5");
    expect(keys(draw({ walk: { at: 4, of: 5, out: "Skip tour", here: true } }))).toEqual(["Skip tour", "Back", "Done"]);
  });

  test("beside another answer there is only the way back to it", () => {
    const html = draw({ walk: { at: 1, of: 5, out: "Skip tour", here: false } });
    expect(keys(html)).toEqual(["Go on"]);
    expect(html).not.toContain("2 of 5");
  });

  test("an offer has its own words where it has some", () => {
    expect(keys(draw({ offer: { say: "x", line: "Take the tour of Settings", label: "Tour Settings" } }))).toEqual(["Tour Settings"]);
    expect(keys(draw({ offer: { say: "x", line: "Hide the Dock" } }))).toEqual(["Do it for me"]);
  });
});

// ── As Lens wires it up ────────────────────────────────────────────────────────────────────────

describe("finding it", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const page = (walk?: WalkPort) => {
    const { brain, claude, speak, voice, speed, pitch, followUp, memory } = defaultSettings();
    const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Not here.")), speak: null, voices: [], listen: null, walk };
    const nothing = () => undefined;
    return renderToStaticMarkup(
      <TalkTab
        {...{ ports, name: "Pip", brain, claude, speak, sound: { voice, speed, pitch }, acts: false, followUp, memory, turns: [] }}
        onBrain={nothing} onClaude={nothing} onSpeak={nothing} onSound={nothing} onActs={nothing} onFollowUp={nothing} onMemory={nothing} onTry={nothing} onForget={nothing}
      />,
    );
  };

  test("the Voice panel offers it inside Lens, with or without the switch for the PC", () => {
    for (const say of TRY_LEARNING) expect(page(lensWalk)).toContain(`>${say}</button>`);
    expect(page()).not.toContain(TRY_LEARNING[0]);
  });

  test("each of them is one it knows, and it names the tour when asked what it can do", () => {
    for (const say of TRY_LEARNING) expect([say, walkAsked(say)]).not.toEqual([say, null]);
    expect(quickReply("what can you do", "Pip", true)).toContain(`"${TRY_LEARNING[0]}"`);
  });
});

describe("with the Guide's own ring and record", () => {
  const progress = (over: object = {}) => ({ enabled: true, steps: {}, current: {}, completed: [], dismissedTips: [], tipOfTheDay: false, used: [], ...over });
  const highlights = () => sent.filter((s) => s.name === GUIDE_EVENTS.highlight).map((s) => s.payload as { target: { anchor?: string }; note?: string; title: string; walk?: { id: string; at: number; of: number; out?: string } } | null);

  test("a stop is marked in whichever window has it, with the keys beside it", async () => {
    core.answer = { guide_progress_get: () => progress() };
    const { walk } = (await lensWalk.find(""))!;
    const pressed: string[] = [];
    const off = lensWalk.mark(walk, 2, (key) => void pressed.push(key));
    await settle();
    expect(highlights()).toEqual([
      { target: { surface: "dock", anchor: "dock" }, title: "Your Dock", note: walk.steps[2].text, ts: expect.any(Number), walk: { id: expect.any(String), at: 2, of: 5, out: "Skip tour" } },
    ] as never);
    const { id } = highlights()[0]!.walk!;
    fire(GUIDE_EVENTS.walk, { id: "someone-else", key: "next" });
    fire(GUIDE_EVENTS.walk, { id, key: "next" });
    expect(pressed).toEqual(["next"]);
    off();
    await settle();
    expect(highlights().at(-1)).toBeNull();
    fire(GUIDE_EVENTS.walk, { id, key: "next" });
    expect(pressed).toEqual(["next"]);
  });

  test("the Buddy on the desktop is always in sight, so its bubble has the words and the keys", async () => {
    label = "deskbuddy";
    core.answer = { guide_progress_get: () => progress() };
    const { walk } = (await lensWalk.find(""))!;
    lensWalk.mark(walk, 0, () => undefined)();
    await settle();
    expect(highlights()[0]).toMatchObject({ title: "The Lens orb", note: "", walk: { at: 0, of: 5 } });
    expect(highlights()[0]!.walk).not.toHaveProperty("out");
  });

  test("where the Guide says they got to is where it begins", async () => {
    core.answer = { guide_progress_get: () => progress({ steps: { "keyboard-map": [1, 2] }, current: { "keyboard-map": 3 } }), get_config: () => ({}) };
    expect((await lensWalk.find("keyboard map"))!).toMatchObject({ at: 2, next: "Free up space safely", blocked: "" });
    core.answer.guide_progress_get = () => progress({ steps: { "keyboard-map": [1, 2, 3, 4, 5] }, completed: ["keyboard-map"] });
    expect((await lensWalk.find("keyboard map"))!.at).toBe(0);
    expect(await lensWalk.find("pasta")).toBeNull();
  });

  test("a lesson on something this version doesn't have says so", async () => {
    core.answer = { guide_progress_get: () => progress(), get_config: () => ({}) };
    expect((await lensWalk.find("voice control"))!.blocked).toContain("isn't in this build yet");
    core.answer.get_config = () => ({ voice: { enabled: false } });
    expect((await lensWalk.find("voice control"))!.blocked).toBe("");
  });

  test("it notices a setting that changes, and an event, once", async () => {
    let done = 0;
    core.answer = { get_config: () => ({ theme: { preset: "obsidian" } }) };
    lensWalk.until("config.theme.preset != obsidian", () => done++);
    await settle();
    fire("lens://config-updated", { theme: { preset: "obsidian" } });
    expect(done).toBe(0);
    fire("lens://config-updated", { theme: { preset: "aurora" } });
    fire("lens://config-updated", { theme: { preset: "ember" } });
    expect(done).toBe(1);
    lensWalk.until("event:phone-paired", () => done++);
    await settle();
    fire(GUIDE_EVENTS.event, "arcade-played");
    expect(done).toBe(1);
    fire(GUIDE_EVENTS.event, "phone-paired");
    expect(done).toBe(2);
  });

  test("what was so already, and a page it opens itself, are nothing to wait for", async () => {
    let done = 0;
    core.answer = { get_config: () => ({ altDrag: { enabled: true } }) };
    lensWalk.until("config.altDrag.enabled == true", () => done++);
    await settle();
    fire("lens://config-updated", { altDrag: { enabled: true } });
    lensWalk.until("ui.tab == theme", () => done++);
    await settle();
    fire("lens://config-updated", { altDrag: { enabled: false } });
    fire("lens://config-updated", { altDrag: { enabled: true } });
    expect(done).toBe(0);
    // Nothing is left listening once the waiting is over.
    const stop = lensWalk.until("config.dock.style != floating", () => done++);
    await settle();
    stop();
    await settle();
    expect(heard.get("lens://config-updated")?.size ?? 0).toBe(0);
  });

  test("the Guide is told what was done, what was skipped, and which tour was seen", async () => {
    let kept = progress();
    core.answer = { guide_progress_get: () => kept, guide_progress_set: (a) => void (kept = (a as { progress: typeof kept }).progress) };
    const walk = walkOf(lesson("make-it-yours"));
    lensWalk.record(walk, 0, true);
    lensWalk.record(walk, 1, false);
    await settle();
    await settle();
    await settle();
    expect(kept).toMatchObject({ steps: { "make-it-yours": [1] }, current: { "make-it-yours": 3 } });
    lensWalk.record(walkOf(lesson("desktop-tour")), 0, false);
    await settle();
    await settle();
    expect(kept.completed).toEqual(["desktop-tour"] as never);
    expect(logged).toEqual([]);
  });
});
