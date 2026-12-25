// Lens Buddy, going somewhere by saying so: which words send it where, what it answers, and what it
// does once it is there.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Playable } from "../buddy/engine";
import { MovesTab } from "../buddy/studio/MovesTab";
import { DESK_COPY, TRY_GOING } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { type GoesOn, STAY_HERE, goAsked, goLine } from "../buddy/talk/going";
import { bubbleOf } from "../buddy/talk/machine";
import { movingAsked } from "../buddy/talk/moving";
import { personaFor } from "../buddy/talk/persona";
import type { TalkPorts } from "../buddy/talk/ports";
import { deskAsked } from "../buddy/talk/quick";
import { TalkRunner, type TalkDesk } from "../buddy/talk/runner";
import type { Goal, Went } from "../types/generated";

const OUT: GoesOn = { on: true, here: true }, IN: GoesOn = { on: false };
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

/** "part −1 1 then wave", or "" when the words mean something else. */
const read = (say: string, desk: GoesOn): string => {
  const go = goAsked(say, desk);
  return go ? [go.to, go.x ?? "·", go.y ?? "·", ...(go.then ? [`then ${go.then}`] : [])].join(" ").replace(/( ·)+(?= then|$)/, "") : "";
};

describe("the words", () => {
  const SAYS: Record<string, readonly string[]> = {
    pointer: ["come here", "Hey, come over here!", "Can you come here please", "come to me", "come closer", "get over here", "run to my mouse", "come back", "here", "stand next to me"],
    follow: ["follow me", "follow my mouse around", "come along", "come with me", "stay close to me", "heel"],
    stay: ["stay", "stay there", "wait", "wait here", "stop following me", "don't follow me", "stop walking", "whoa"],
    "part -1": ["go left", "walk to the left", "go to the left side of the screen", "run over to the left edge"],
    "part 1 -1": ["go to the top right", "climb up to the top right corner", "go to the upper right-hand corner"],
    "part 0": ["stand in the middle", "go to the centre of the screen"],
    "part · -1": ["go up", "go to the top", "fly all the way up"],
    "part · 1": ["go down", "come down", "get down from there", "go back to the floor"],
    "bit -1": ["move left", "a bit to the left", "left a bit", "two steps to the left", "scoot over to the left", "jump to the left"],
    "bit 1": ["move a little more to the right", "take a step to the right", "slide to the right"],
    "bit · -1": ["go up a bit", "a little higher", "higher"],
    screen: ["go to the other screen", "switch screens", "go to my next monitor"],
    "screen 1": ["go to the right screen", "walk to the screen on the right"],
    "screen 0": ["go to my main screen"],
    corner: ["go back to your corner", "go to your spot", "back where you were", "get off the Dock", "jump down from my dock"],
    walk: ["go for a walk", "take a little stroll", "walk around", "stretch your legs", "show me how you walk"],
    run: ["go for a run", "run around", "Run, Forrest, run!"],
    aside: ["you're in the way", "get out of my way", "move over", "step aside", "make some room", "I can't see the clock behind you", "you're covering my text"],
    dock: ["sit on the Dock", "hop up on my dock", "sit on the edge of the taskbar", "dangle your legs"],
    "dock then stand up": ["stand on the Dock"],
    "pointer then sit down": ["sit next to me", "come over and sit with me"],
    "pointer then wave": ["come here and wave", "come here, then wave"],
    "part -1 then turn around and wave": ["go to the left, then turn around and wave"],
    "dock then stand up, then wave": ["stand on the Dock and wave"],
  };
  test("which send it where, on the desktop", () => {
    for (const [to, says] of Object.entries(SAYS)) for (const s of says) expect([s, read(s, OUT)]).toEqual([s, to]);
  });

  test("not out yet, it comes out for some of them, and is in nobody's way", () => {
    for (const [s, to] of [["come here", "pointer"], ["follow me", "follow"], ["sit on the Dock", "dock"], ["go for a walk", "walk"], ["go to the left screen", "screen -1"], ["stand in the middle", "part 0"]]) expect([s, read(s, IN)]).toEqual([s, to]);
    // A run is one on the spot there, and "sit with me" is to sit down where it stands.
    for (const s of ["stay", "move", "go up", "a bit to the left", "step to the right", "get off the Dock", "go for a run", "sit with me", "come back"]) expect([s, read(s, IN)]).toEqual([s, ""]);
  });

  test("and which mean something else", () => {
    const others = [
      "come on", "come up with a name", "go to sleep", "go away", "go to my downloads", "go to the next tab", "go back", "go on", "move the Dock to the left", "move this window to the left",
      "go to the bottom of the page", "walk the dog", "run the backup", "take a break", "what is to the left of the Dock", "I can't see", "get to the top of the list", "sit down", "stand up",
      "jump", "turn left", "look left", "here is the thing", "stay on my desktop", "follow up on that email", "wait for the download", "stop the music", "go left on the map", "run Notepad",
    ];
    for (const desk of [OUT, IN]) for (const s of others) expect([s, read(s, desk)]).toEqual([s, ""]);
  });

  test('"bring Buddy here", said to Lens, reaches it in words that it knows', () => {
    const rust = readFileSync("src-tauri/src/buddy/called.rs", "utf8"), sent = rust.slice(rust.indexOf("fn sent("), rust.indexOf("pub fn read("));
    const says = [...sent.matchAll(/(?:Some\(|=> )"([^"]+)"/g)].map(([, say]) => say);
    expect(says).toEqual(expect.arrayContaining(["come here", "sit on the Dock", "get off the Dock", "go for a walk", "get out of the way"]));
    for (const say of says) expect({ say, known: read(say, OUT) !== "" || movingAsked(say, undefined, Math.random) !== null }).toEqual({ say, known: true });
    // And the examples of places that Lens Core's own test sends it to.
    for (const [, say] of rust.matchAll(/\("[^"]*Buddy[^"]*", "(go [^"]+)"\)/g)) expect({ say, known: read(say, OUT) !== "" }).toEqual({ say, known: true });
  });

  test("coming out and going away stay what they were", () => {
    for (const s of ["come out", "come out on my desktop", "come back"]) expect([s, deskAsked(s), read(s, IN)]).toEqual([s, "out", ""]);
    for (const s of ["go away", "go home", "hide"]) expect([s, deskAsked(s), read(s, OUT)]).toEqual([s, "away", ""]);
  });
});

const GOALS: readonly Goal[] = ["pointer", "follow", "stay", "part", "bit", "screen", "corner", "walk", "run", "aside", "dock", "off"];
const WENT: readonly Went[] = ["goes", "here", "waits", "no", "one", "side", "small", "nodock"];

test("it has a line for whatever comes of it, in the voice of the rest of Lens", () => {
  const lines = GOALS.flatMap((to) => [...WENT, null].map((went) => goLine(to, went)));
  for (const line of [...lines, STAY_HERE.line]) {
    expect(line).toMatch(/^[A-Z]/);
    expect(line).not.toMatch(/[!—]|\b(?:please|simply|just|oops|sorry)\b/i);
    expect(line.length).toBeLessThan(80);
  }
  expect(goLine("screen", "one")).toBe("There's only one screen here.");
  expect(goLine("dock", "side")).toContain("bottom of the screen");
  expect(goLine("pointer", null)).toBe("I can't get there from here.");
});

describe("in the talk", () => {
  /** `here`: the Buddy that talks stands on the desktop, and hears when it is there. */
  function stage({ on = true, here = true, went = "goes" as Went | null, seated = null as "floor" | "edge" | null } = {}) {
    const sent: string[] = [], did: string[] = [], asked: string[] = [], waiting: (() => void)[] = [];
    let now = went;
    const desk: TalkDesk = {
      on, filmed: false, big: 1, follows: false, here,
      grow: () => undefined, rest: () => undefined, film: () => undefined, peek: async () => false,
      set: (to) => void (sent.push(to ? "out" : "away"), (desk.on = to)),
      go: async (to, x, y) => {
        sent.push([to, x ?? "·", y ?? "·"].join(" ").replace(/( ·)+$/, ""));
        if (now === "goes") desk.on = true;
        return now;
      },
      ...(here ? { once: (does: () => void) => void waiting.push(does) } : {}),
    };
    const body = {
      setTalk: () => undefined, word: () => undefined, seated,
      still: () => void did.push("still"),
      perform: (...moves: Playable[]) => void did.push(moves.map((m) => (typeof m === "string" ? m : "long")).join("+")),
    };
    const ports: TalkPorts = { brains: ["claude"], ask: async ({ say }) => (asked.push(say), "An answer."), speak: null, voices: [], listen: null };
    const runner = new TalkRunner(body, ports, { name: "Pip", brain: "claude", speak: false, voice: "", desk });
    const say = async (text: string) => (runner.send(text), await settle());
    /** It is where it was sent. */
    const there = async () => (waiting.shift()?.(), await settle());
    const line = () => bubbleOf(runner.now())?.text;
    return { runner, say, there, line, sent, did, asked, waiting, desk, answers: (to: Went | null) => void (now = to) };
  }

  test("it goes, says so, and nobody else is asked", async () => {
    const s = stage();
    for (const [say, line] of [["come here", "On my way."], ["Pip, go for a walk", "I won't be long."], ["sit on the Dock", "Best seat in the house."], ["go to my main screen", "See you over there."]]) {
      await s.say(say);
      expect([say, s.line()]).toEqual([say, line]);
    }
    expect(s.sent).toEqual(["pointer", "walk", "dock", "screen 0"]);
    expect([s.did, s.asked]).toEqual([[], []]);
  });

  test("it says why it stays", async () => {
    const s = stage({ went: "nodock" });
    await s.say("sit on the Dock");
    expect(s.line()).toBe("There's no Dock to sit on.");
    s.answers("waits");
    await s.say("come here");
    expect(s.line()).toBe("Rest your pointer where you want me.");
  });

  test('"follow me" has its way out on a key, and "stop" is one too', async () => {
    const s = stage();
    await s.say("follow me");
    expect([s.line(), s.runner.now().offer]).toEqual(["After you.", STAY_HERE]);
    await s.say("yes");
    expect(s.sent).toEqual(["follow", "stay"]);
    expect(s.line()).toBe("I'll stay here.");
    await s.say("stop");
    expect(s.sent).toEqual(["follow", "stay", "stay"]);
    expect(s.asked).toEqual([]);
  });

  test("the page knows which question that was, before React has drawn it", async () => {
    // Its talk box closes by itself after "follow me", unless something else was asked since.
    const s = stage(), { go } = s.desk, during: number[] = [];
    s.desk.go = (...where) => (during.push(s.runner.now().ask), go(...where));
    await s.say("come here");
    await s.say("follow me");
    expect(during).toEqual([1, 2]);
    expect(s.runner.now().ask).toBe(2);
    expect(readFileSync("src/surfaces/DeskBuddySurface.tsx", "utf8").match(/const \{ ask \} = talkNow\.current\.now\(\), went = /g)).toHaveLength(2);
  });

  test("what comes after that waits until it is there", async () => {
    const s = stage();
    await s.say("go to the left, then wave");
    expect([s.sent, s.did, s.line()]).toEqual([["part -1"], [], "On my way."]);
    await s.there();
    expect(s.did).toEqual(["hello"]);
    // Another place is one more thing to do there.
    await s.say("walk to the right, then come back and take a bow");
    await s.there();
    expect([s.sent.slice(1), s.did]).toEqual([["part 1", "pointer"], ["hello"]]);
    await s.there();
    expect(s.did).toEqual(["hello", "bow"]);
    expect([s.waiting.length, s.asked.length]).toEqual([0, 0]);
  });

  test("there already, it does the rest at once", async () => {
    const s = stage({ went: "here" });
    await s.say("come here and wave");
    expect([s.did, s.line()]).toEqual([["hello"], "Hello."]);
  });

  test("called over for something else, it comes and answers that", async () => {
    const s = stage();
    await s.say("Come here and tell me about Lens Magic");
    expect([s.sent, s.asked, s.line()]).toEqual([["pointer"], ["tell me about Lens Magic"], "An answer."]);
    // Anything else it was told to do first is for whoever answers.
    await s.say("go left and tell me a joke");
    expect([s.sent.length, s.asked[1]]).toEqual([1, "go left and tell me a joke"]);
  });

  test("not out yet, it comes out for that, and Undo puts it away again", async () => {
    const s = stage({ on: false, here: false });
    await s.say("go for a walk");
    expect([s.sent, s.line()]).toEqual([["walk"], "I won't be long."]);
    s.runner.undo();
    await settle();
    expect(s.sent).toEqual(["walk", "away"]);
    // In the studio it runs on the spot, and does the rest of a sentence there.
    const studio = stage({ here: false });
    await studio.say("go for a run");
    expect([studio.sent, studio.did]).toEqual([[], ["run"]]);
    await studio.say("come here and wave");
    expect([studio.sent, studio.did]).toEqual([["pointer"], ["run", "hello"]]);
  });
});

describe("where it is offered", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const none = () => undefined;
  const panel = (more: Partial<React.ComponentProps<typeof MovesTab>>) =>
    renderToStaticMarkup(<MovesTab style={styleFor("ray")} temper="calm" onTemper={none} sight={null} taught={[]} onTaught={none} asleep={false} seated={false} magic="idle" onMove={none} onLens={none} onTry={none} onSay={none} at="body" {...more} />);

  test("four pictures in the Moves panel, and the second is the way out of it while it comes along", () => {
    const html = panel({ desk: { follows: false } });
    for (const words of [DESK_COPY.title, DESK_COPY.goesLine, ...Object.values(DESK_COPY.places), ...TRY_GOING]) expect(html).toContain(words);
    expect(html).not.toContain(STAY_HERE.label!);
    const along = panel({ desk: { follows: true } });
    expect(along).toContain(STAY_HERE.label!);
    expect(along).not.toContain(DESK_COPY.places.follow);
    // On the site and the phone there is no desktop to go to.
    for (const desk of [null, undefined]) for (const words of [DESK_COPY.goesLine, DESK_COPY.places.walk, TRY_GOING[0]]) expect(panel({ desk })).not.toContain(words);
  });

  test("what a press says is a sentence it understands, wherever it is", () => {
    const { pointer, follow, walk } = DESK_COPY.places;
    for (const [say, to] of [[pointer, "pointer"], [follow, "follow"], [DESK_COPY.dockSay, "dock"], [walk, "walk"]]) for (const desk of [OUT, IN]) expect([say, read(say, desk)]).toEqual([say, to]);
    expect(read(STAY_HERE.label!, OUT)).toBe("stay");
    expect(read(STAY_HERE.say, OUT)).toBe("stay");
    for (const say of TRY_GOING) expect({ say, known: read(say, IN) !== "" }).toEqual({ say, known: true });
  });

  test("an AI that answers for it knows those words, and doesn't make it up", () => {
    for (const say of ["come here", "follow me", "sit on the Dock", "go for a walk"]) expect(personaFor("Pip", "claude")).toContain(`"${say}"`);
    expect(personaFor("Pip", "claude")).toContain("Never say that you moved.");
  });
});
