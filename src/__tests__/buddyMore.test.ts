// Lens Buddy, the "build everything" ask: words about the talk itself, dressing it by saying so,
// a talk that carries on by itself, a window read out, and routines kept by name.
import { describe, expect, test } from "bun:test";
import { defaultSettings } from "../buddy/store";
import { type Dressing, dressAsked } from "../buddy/talk/dress";
import type { ActPlan, ActPort } from "../buddy/talk/act";
import { MAX_SAY, bubbleOf } from "../buddy/talk/machine";
import { deskAsked, keepAsked, peekAsked, sizeAsked, withoutName, wordFor } from "../buddy/talk/quick";
import type { ListenHandlers, ListenMore, TalkPorts } from "../buddy/talk/ports";
import { startWear } from "../buddy/wear";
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

describe("called by name somewhere else in Lens", () => {
  test("asked aloud it answers aloud, whatever is chosen for answers, and doesn't open its own microphone", async () => {
    const s = stage({}, { speak: false, followUp: true });
    s.runner.called({ say: "tell me a thing", make: false, aloud: true });
    await settle();
    expect(s.lines.map((l) => l.text)).toEqual(["An answer."]);
    s.lines[0].done();
    await settle();
    expect(s.mics).toHaveLength(0);
    s.runner.called({ say: "tell me another", make: false, aloud: false });
    await settle();
    expect([s.lines.length, s.asked]).toEqual([1, ["tell me a thing", "tell me another"]]);
  });

  test('"make Buddy blue" is to be blue, and "make Buddy dance" is to dance', async () => {
    const got: Dressing[] = [];
    const s = stage({}, { dress: { now, saved: [], change: (to) => void got.push(to) } });
    const made = async (say: string) => (s.runner.called({ say, make: true, aloud: false }), await settle());
    await made("blue");
    await made("a wizard");
    expect(got[1]?.style?.wear.head).toBe("wizard");
    await made("sleepy");
    expect(got[2]?.temper).toBe("sleepy");
    await made("wear a crown");
    expect(got[3]?.style?.wear.head).toBe("crown");
    await made("tell a story");
    expect(s.asked).toEqual(["tell a story"]);
  });

  test("it is Buddy by any name, and asked to in its own talk, it does it", () => {
    for (const s of ["Buddy, dance", "hey buddy dance", "ask Buddy to dance", "tell Pip to dance", "dance, buddy"]) expect(withoutName(s, "Pip")).toBe("dance");
    for (const s of ["buddy's list", "Buddy is my cat", "ask Buddy", "open Buddyfile"]) expect(withoutName(s, "Pip")).toBe(s);
  });
});

describe("words about the talk itself", () => {
  test('"stop" while it talks ends its voice, and what Lens is about to do', async () => {
    const s = stage({}, { speak: true });
    let up: string | null = "Lens won't shut down the PC.";
    s.runner.ports.act!.callOff = async () => up;
    await s.say("tell me a thing");
    expect(s.runner.now().phase).toBe("speaking");
    s.runner.send("stop");
    // Its voice stops at once. It doesn't wait for Lens Core.
    expect(s.runner.now().phase).toBe("idle");
    await settle();
    expect(s.lines.map((l) => l.text)).toEqual(["An answer.", "Lens won't shut down the PC."]);
    up = null;
    await s.say("stop");
    expect([s.runner.now().phase, s.lines.length]).toEqual(["idle", 2]);
    // What was said since is what counts.
    up = "Lens won't shut down the PC.";
    s.runner.send("stop");
    s.runner.send("tell me another");
    await settle();
    expect([s.lines.length, s.asked]).toEqual([3, ["tell me a thing", "tell me another"]]);
  });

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
    expect(bubbleOf(s.runner.now())?.text).toBe("There's nothing to put back.");
    expect(s.asked).toEqual([]);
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
    // Bare is how it came: the head and the hand go back to following Lens.
    expect(dressAsked("take everything off", dressed)?.to.style?.wear).toEqual(startWear());
    expect(dressAsked("take off the hat", now)).toEqual({ to: {}, line: "I'm not wearing one." });
  });

  test("it is what it is told to be, where there is an outfit for that", () => {
    for (const say of ["be a wizard", "become the wizard", "look like a wizard", "turn into a wizard", "turn yourself into a wizard", "make yourself a wizard"]) expect([say, wear(say)?.wear.head]).toEqual([say, "wizard"]);
    for (const say of ["be a plumber", "be cold", "be smart", "be a wizard at chess", "make a wizard"]) expect([say, dressAsked(say, now)]).toEqual([say, null]);
  });

  test("looks and a name", () => {
    expect(wear("look like chrome")).toMatchObject({ material: "chrome", palette: "mono" });
    expect(wear("change to the neon look")).toMatchObject({ material: "line", palette: "dusk" });
    expect(dressAsked("call yourself Pip", now)?.to).toEqual({ name: "Pip" });
  });

  test("what could be about Lens or an app is left alone", () => {
    for (const say of ["change to Obsidian", "switch to chrome", "open Chrome", "put on some music", "try again", "take off the filter", "wear a kilt", "hold the line", "drop the bass"]) expect(dressAsked(say, now)).toBeNull();
  });

  test("being one the person kept, by name", () => {
    const saved = [{ id: "a", name: "Pip", style: { ...now, hair: "bun" as const }, voice: "voicebox:Nova" }, { id: "b", name: "Old Max", style: now }];
    const me = { name: "Kit", voice: "", brain: "lens", temper: "calm", level: "passive", saved } as const;
    const ask = (say: string) => dressAsked(say, now, me);
    // One kept before a voice had a speed and a pitch has the usual ones, not the last Buddy's.
    const usual = { speed: "usual", pitch: "usual" };
    expect(ask("be Pip")).toEqual({ to: { name: "Pip", style: saved[0].style, voice: "voicebox:Nova", ...usual }, line: "Hello, I'm Pip." });
    // One kept with no voice of its own changes nothing about how it sounds.
    expect(ask("please switch to old max")?.to).toEqual({ name: "Old Max", style: now });
    expect(ask("who else can you be?")?.line).toBe('I can also be Pip or Old Max. Say "be Pip".');
    expect(dressAsked("who can you be", now, { ...me, saved: [] })?.line).toContain("keep yourself");
    // Not kept, or no list to look in: it is about something else.
    for (const say of ["be Zed", "switch to Chrome", "bring back the taskbar"]) expect(ask(say)).toBeNull();
    expect(dressAsked("be Pip", now)).toBeNull();
  });

  test("keeping this one, under its name or another", () => {
    const me = { name: "Kit", voice: "v", brain: "gemini", temper: "curious", level: "passive", saved: [] } as const;
    const kept = (say: string) => dressAsked(say, now, { ...me, saved: [] })?.to;
    expect(kept("keep yourself")?.saved).toMatchObject([{ name: "Kit", style: now, voice: "v", brain: "gemini", temper: "curious" }]);
    expect(kept("keep yourself")).not.toHaveProperty("name");
    expect(kept("save this look as Party Kit")).toMatchObject({ name: "Party Kit", saved: [{ name: "Party Kit" }] });
    // "Save that as morning" is a routine.
    for (const say of ["save that as morning", "keep this", "keep yourself busy"]) expect(dressAsked(say, now, { ...me, saved: [] })).toBeNull();
  });

  test("undo puts back the name, the look and the voice it had", async () => {
    const got: unknown[] = [];
    const pip = { id: "a", name: "Pip", style: { ...now, hair: "bun" as const }, voice: "voicebox:Nova" };
    const s = stage({}, { name: "Kit", voice: "", dress: { now, saved: [pip], change: (to) => void got.push(to) } });
    await s.say("be Pip");
    await s.say("undo");
    const usual = { speed: "usual", pitch: "usual" };
    expect(got).toEqual([{ name: "Pip", style: pip.style, voice: "voicebox:Nova", ...usual }, { name: "Kit", style: now, voice: "", ...usual }]);
    expect(s.asked).toEqual([]);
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

describe("called by its name", () => {
  test("the name is not part of what was asked", () => {
    for (const s of ["Pip, open Notepad", "hey Pip open Notepad", "Hey, pip: open Notepad", "open Notepad, Pip", "pip open Notepad"]) expect(withoutName(s, "Pip")).toBe("open Notepad");
    // Only its name: that is a hello, and the words stay.
    for (const s of ["Pip", "hey Pip", "Pip is my cat", "my cat is called Pip", "open Pipeline"]) expect(withoutName(s, "Pip")).toBe(s);
    // A name can hold anything a person types.
    expect(withoutName("Mr. (T), dance", "Mr. (T)")).toBe("dance");
  });

  test("the command runs, and the talk shows what was really said", async () => {
    const s = stage({ "click Save": { says: "Clicked Save." } });
    await s.say("hey Pip, click Save");
    expect(bubbleOf(s.runner.now())?.text).toBe("Clicked Save.");
    expect(s.runner.now().turns[0]).toMatchObject({ text: "hey Pip, click Save" });
    expect(s.asked).toEqual([]);
  });
});

describe("onto the desktop by saying so", () => {
  function out(on: boolean, edges: readonly string[] = ["left", "right", "bottom"]) {
    const said: string[] = [];
    const desk = {
      on, filmed: false, big: 1, side: null as string | null,
      grow: (to: number) => void (said.push(`size ${to}`), (desk.big = to)),
      peek: async (to: string | null) => {
        const goes = to ? edges.includes(to) : desk.side !== null;
        if (goes) said.push(to ?? "open"), (desk.side = to), (desk.on ||= to !== null);
        return goes;
      },
      set: (to: boolean) => void (said.push(to ? "out" : "away"), (desk.on = to)),
      rest: () => void (said.push("hour"), (desk.on = false)),
      film: (to: boolean) => void (said.push(to ? "filmed" : "unfilmed"), (desk.filmed = to)),
    };
    const s = stage({}, { desk });
    return { ...s, said, line: () => bubbleOf(s.runner.now())?.text };
  }

  test("the ways to say it", () => {
    for (const s of ["come out", "Come out on the desktop.", "come back here", "please come back", "stand on my desktop", "can you sit on the desktop"]) expect([s, deskAsked(s)]).toEqual([s, "out"]);
    for (const s of ["go away", "hide", "put yourself away", "leave the desktop", "get off my desktop"]) expect([s, deskAsked(s)]).toEqual([s, "away"]);
    for (const s of ["go away for an hour", "hide for an hour"]) expect([s, deskAsked(s)]).toEqual([s, "hour"]);
    for (const s of ["show yourself in my recordings", "show up in screenshots", "be in the video"]) expect([s, deskAsked(s)]).toEqual([s, "filmed"]);
    for (const s of ["stay out of my recordings", "hide from screenshots", "Don't show up in my screen recordings."]) expect([s, deskAsked(s)]).toEqual([s, "unfilmed"]);
    for (const s of ["hide the Dock", "come up with a name", "go to my downloads", "leave a note", "show desktop", "go away message for my email"]) expect([s, deskAsked(s)]).toEqual([s, null]);
  });

  test("it goes, it comes back, and Undo is there each time", async () => {
    const s = out(false);
    await s.say("come out");
    expect(s.said).toEqual(["out"]);
    expect(s.line()).toStartWith("I'm on your desktop now.");
    s.runner.undo();
    await settle();
    expect(s.said).toEqual(["out", "away"]);
    await s.say("come out");
    await s.say("come out");
    expect(s.line()).toBe("I'm on your desktop already.");
    await s.say("hide for an hour");
    expect(s.line()).toBe("See you in an hour.");
    await s.say("go away");
    expect(s.line()).toStartWith("I'm not on your desktop.");
    expect(s.said).toEqual(["out", "away", "out", "hour"]);
    expect(s.asked).toEqual([]);
  });

  test("the ways to have it peek out, and to come out of hiding", () => {
    for (const s of ["peek over the Dock", "Hide behind the dock.", "go and peek over my dock", "duck down behind the dock", "peek up from the bottom of the screen", "pop up from behind the dock"]) expect([s, peekAsked(s)]).toEqual([s, ["bottom"]]);
    for (const s of ["peek from the left", "peek out from the left side of my screen", "hide on the left", "come in from the left", "lean in from the left-hand side"]) expect([s, peekAsked(s)]).toEqual([s, ["left"]]);
    for (const s of ["peep out from the right edge", "hide behind the right side"]) expect([s, peekAsked(s)]).toEqual([s, ["right"]]);
    for (const s of ["peek round the corner", "peek around the edge of the screen", "hide behind the corner"]) expect([s, peekAsked(s)]).toEqual([s, ["left", "right"]]);
    for (const s of ["come out from behind the dock", "come out of hiding", "stop peeking", "step out into the open"]) expect([s, peekAsked(s)]).toEqual([s, []]);
    for (const s of ["hide the dock", "peek", "put the dock on the left", "look left", "go to the right window", "hide", "stand up desk prices", "move Notepad to the left"]) expect([s, peekAsked(s)]).toEqual([s, null]);
  });

  test("it peeks out from where it can, comes out by the same words as ever, and Undo puts it back", async () => {
    const s = out(false);
    await s.say("peek over the dock");
    expect([s.line(), s.said]).toEqual(["Peekaboo. Say \"come out\" and I will.", ["bottom"]]);
    await s.say("come out");
    expect([s.line(), s.said]).toEqual(["Here I am.", ["bottom", "open"]]);
    await s.say("come out");
    expect(s.line()).toBe("I'm on your desktop already.");
    await s.say("peek from the left");
    s.runner.undo();
    await settle();
    expect(s.said).toEqual(["bottom", "open", "left", "open"]);

    // Another screen begins on the left: round the corner is the right one then.
    const wide = out(true, ["right"]);
    await wide.say("peek round the corner");
    expect(wide.said).toEqual(["right"]);
    await wide.say("peek from the left");
    expect(wide.line()).toBe("There's nothing on that side to hide behind.");
    await wide.say("hide behind the dock");
    expect(wide.line()).toStartWith("The Dock doesn't hide me there.");
    await wide.say("stop peeking");
    expect(wide.line()).toBe("Here I am.");
    expect(wide.asked).toEqual([]);
  });

  test("the ways to ask for another size there", () => {
    for (const s of ["bigger", "Be bigger.", "get a bit bigger", "grow", "make yourself a lot larger", "can you be bigger on my desktop"]) expect([s, sizeAsked(s, 1)?.id]).toEqual([s, "large"]);
    for (const s of ["smaller", "shrink", "be a little smaller", "shrink a bit"]) expect([s, sizeAsked(s, 1)?.id]).toEqual([s, "small"]);
    for (const [s, id] of [["be huge", "huge"], ["be a giant", "giant"], ["be as big as you can", "giant"], ["be really big", "large"], ["be tiny on my desktop", "small"], ["bigger", "giant"]] as const) expect([s, sizeAsked(s, 1.9)?.id]).toEqual([s, id]);
    expect(sizeAsked("go back to your usual size", 1.9)?.id).toBe("usual");
    // Its build, its parts and everything else stay what they were (restyle.ts).
    for (const s of ["go back to your usual size", "be small", "be tiny", "make your head bigger", "have bigger hands", "grow your hair", "grow a beard", "make the text bigger", "be a wizard"]) expect([s, sizeAsked(s, 1)]).toEqual([s, null]);
  });

  test("it grows and shrinks by saying so, says when that is all, and Undo puts it back", async () => {
    const s = out(true);
    await s.say("bigger");
    expect([s.line(), s.said]).toEqual(["I'm large now.", ["size 1.4"]]);
    s.runner.undo();
    await settle();
    expect(s.said).toEqual(["size 1.4", "size 1"]);
    await s.say("be a giant");
    await s.say("bigger");
    expect(s.line()).toBe("This is as big as I get.");
    await s.say("go back to your usual size");
    expect(s.line()).toBe("Back to my usual size.");
    expect(s.asked).toEqual([]);
  });

  test("into recordings and out of them, with Undo", async () => {
    const s = out(true);
    await s.say("stay out of my recordings");
    expect(s.line()).toBe("Recordings and screenshots leave me out already.");
    await s.say("show up in my recordings");
    expect(s.line()).toBe("Recordings and screenshots show me on your desktop now.");
    s.runner.undo();
    await settle();
    expect(s.said).toEqual(["filmed", "unfilmed"]);
  });

  test("where there is no desktop to stand on, it is a question like any other", async () => {
    const s = stage();
    await s.say("come out");
    expect(s.asked).toEqual(["come out"]);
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
