// How a Buddy is (src/buddy/temper.ts): what it changes in how it moves, how it talks and what is
// kept with it, where it is chosen (the Moves panel), and asking for it in words. And its newest moves.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BuddyEngine } from "../buddy/engine";
import { MOVES, moveById, sampleMove, type MoveId } from "../buddy/moves";
import { buddyCode, writeBuddyFile } from "../buddy/share";
import { DEG } from "../buddy/spring";
import { defaultSettings, readSettings, withKept, withSaved, writeSettings } from "../buddy/store";
import { MOVES_COPY, TEMPER_COPY } from "../buddy/studio/model";
import { MovesTab } from "../buddy/studio/MovesTab";
import { ShareTab } from "../buddy/studio/ShareTab";
import { styleFor } from "../buddy/style";
import { BUDDY_BRAINS } from "../buddy/talk/brains";
import { dressAsked } from "../buddy/talk/dress";
import { mannerAsked } from "../buddy/talk/manner";
import { personaFor, promptFor } from "../buddy/talk/persona";
import type { TalkPorts } from "../buddy/talk/ports";
import { moveAsked } from "../buddy/talk/moving";
import { goodNight } from "../buddy/talk/quick";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { TEMPER_FEEL, TEMPER_HELLO, TEMPER_TALK } from "../buddy/temper";
import { BUDDY_LEVELS, BUDDY_TEMPERS, type BuddyLevel, type BuddyTemper, type TalkPhase } from "../buddy/types";

const NEW_MOVES: readonly MoveId[] = ["laugh", "yawn", "peek", "clap", "salute", "doze"];
const FRAME = 1 / 60;

/** A Buddy that has stood for a while, so everything about it has settled. */
function standing(temper: BuddyTemper, level: BuddyLevel = "passive", seconds = 3): BuddyEngine {
  const e = new BuddyEngine({ seed: 11 });
  e.level = level;
  e.temper = temper;
  e.settle();
  run(e, seconds);
  return e;
}
function run(e: BuddyEngine, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += FRAME) {
    e.step(FRAME);
    each?.();
  }
}
/** The lids at their most open over a few seconds: blinks come and go, how low they hang does not. */
function lids(e: BuddyEngine, seconds = 1.5): number {
  let least = 1;
  run(e, seconds, () => (least = Math.min(least, Math.max(e.pose.blinkL, e.pose.blinkR))));
  return least;
}

describe("how it is", () => {
  test("each temper only does things it can do, and calm changes nothing", () => {
    for (const t of BUDDY_TEMPERS) {
      const f = TEMPER_FEEL[t];
      for (const id of [...f.whims, ...f.show, TEMPER_HELLO[t]]) {
        expect({ t, id, ok: MOVES.some((m) => m.id === id) && id !== "sleep" }).toEqual({ t, id, ok: true });
      }
      expect(new Set(f.whims).size).toBe(f.whims.length);
      expect(new Set(f.show).size).toBe(f.show.length);
      expect(f.show.length).toBeGreaterThanOrEqual(f.whims.length);
      for (const v of [f.roam, f.pace, f.dart, f.blink, f.quick, f.tempo]) expect(v).toBeGreaterThan(0.4), expect(v).toBeLessThan(2.5);
      for (const v of [f.lids, f.smile]) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(0.5);
      expect(f.darts[0]).toBeLessThan(f.darts[1]);
      expect(f.breath).toBeGreaterThan(3);
      expect(TEMPER_TALK[t]).toMatch(/kind friend/);
    }
    const { roam, pace, dart, blink, lids: low, smile, wide, quick, tempo } = TEMPER_FEEL.calm;
    expect([roam, pace, dart, blink, low, smile, wide, quick, tempo]).toEqual([1, 1, 1, 1, 0, 0, 0, 1, 1]);
    expect(new BuddyEngine().temper).toBe("calm");
  });

  test("a sleepy one's lids hang, and lift for someone", () => {
    const e = standing("sleepy");
    expect(lids(e)).toBeCloseTo(TEMPER_FEEL.sleepy.lids, 1);
    e.attend({ x: 0.2, y: 0.1 }, "pointer");
    run(e, 1.2, () => e.attend({ x: 0.2, y: 0.1 }, "pointer"));
    let open = 1;
    run(e, 1.5, () => (e.attend({ x: 0.2, y: 0.1 }, "pointer"), (open = Math.min(open, e.pose.blinkL))));
    expect(open).toBeLessThan(0.2);
    // Spoken to, and when Lens needs an answer.
    const talked = standing("sleepy");
    talked.setTalk("listening");
    run(talked, 1.5);
    expect(lids(talked)).toBeLessThan(0.2);
    const needed = standing("sleepy");
    needed.setMagic("waiting");
    run(needed, 1.5);
    expect(lids(needed)).toBeLessThan(0.2);
    // The others look at you with their eyes open.
    for (const t of ["calm", "curious", "playful"] as const) expect(lids(standing(t))).toBeLessThan(0.02);
  });

  test("a playful one smiles at rest, and not in its sleep", () => {
    const e = standing("playful");
    expect(e.pose.smile).toBeGreaterThan(0.25);
    expect(standing("calm").pose.smile).toBeLessThan(0.02);
    e.nap(true);
    run(e, 3);
    expect(e.pose.smile).toBeLessThan(0.05);
    // Asleep it is as still as any other: nothing rocks its head.
    const roll = e.pose.roll;
    let stir = 0;
    run(e, 4, () => (stir = Math.max(stir, Math.abs(e.pose.roll - roll))));
    expect(stir).toBeLessThan(0.5 * DEG);
  });

  test("a curious one's eyes go further than a calm one's, and a sleepy one's less far", () => {
    const roams = (t: BuddyTemper): number => {
      const e = standing(t);
      let far = 0, n = 0;
      run(e, 40, () => ((far += Math.hypot(e.pose.eyeX, e.pose.eyeY)), n++));
      return far / n;
    };
    const [calm, curious, sleepy] = [roams("calm"), roams("curious"), roams("sleepy")];
    expect(curious).toBeGreaterThan(calm * 1.4);
    expect(sleepy).toBeLessThan(calm * 0.8);
  });

  test("a move takes a sleepy one longer, and a playful one less", () => {
    const lasts = (t: BuddyTemper): number => {
      const e = standing(t);
      e.perform("dance");
      let s = 0;
      while (e.isPlaying("dance") && s < 20) (e.step(FRAME), (s += FRAME));
      return s;
    };
    const length = moveById("dance").seconds;
    expect(lasts("calm")).toBeCloseTo(length, 1);
    expect(lasts("sleepy")).toBeCloseTo(length / TEMPER_FEEL.sleepy.tempo, 1);
    expect(lasts("playful")).toBeCloseTo(length / TEMPER_FEEL.playful.tempo, 1);
  });

  test("it does things by itself only when it is lively enough, and then things that are like it", () => {
    for (const t of BUDDY_TEMPERS) {
      const seen = (level: BuddyLevel): Set<MoveId> => {
        const e = standing(t, level, 0);
        const out = new Set<MoveId>();
        run(e, 150, () => {
          for (const m of MOVES) if (m.group !== "eyes" && e.isPlaying(m.id)) out.add(m.id);
        });
        return out;
      };
      expect({ t, passive: [...seen("passive")] }).toEqual({ t, passive: [] });
      const lively = seen("lively");
      expect(lively.size).toBeGreaterThan(0);
      for (const id of lively) expect(TEMPER_FEEL[t].whims).toContain(id);
      for (const id of seen("showtime")) expect(TEMPER_FEEL[t].show).toContain(id);
    }
  });

  test("changing how it is eases over: nothing jumps", () => {
    const e = standing("calm");
    let last = { ...e.pose };
    for (const t of ["sleepy", "playful", "curious", "calm"] as const) {
      e.temper = t;
      run(e, 1.4, () => {
        const p = e.pose;
        // The lids blink as quickly as they like; the rest moves a little at a time.
        for (const k of ["yaw", "pitch", "roll", "smile", "eyeScale", "lift", "lean", "breath"] as const) expect({ t, k, step: Math.abs(p[k] - last[k]) < 0.09 }).toEqual({ t, k, step: true });
        last = { ...p };
      });
    }
  });

  test("under reduced motion none of them stirs by itself", () => {
    for (const t of BUDDY_TEMPERS) {
      const e = new BuddyEngine({ seed: 5 });
      e.calm = true;
      e.level = "showtime";
      e.temper = t;
      e.settle();
      run(e, 3);
      const at = { ...e.pose };
      let stir = 0;
      run(e, 20, () => (stir = Math.max(stir, Math.abs(e.pose.yaw - at.yaw), Math.abs(e.pose.roll - at.roll), Math.abs(e.pose.lift - at.lift))));
      expect({ t, still: stir < 0.002 }).toEqual({ t, still: true });
    }
  });
});

describe("its newest moves", () => {
  test("each starts and ends at rest, and the hands go where they are meant to", () => {
    for (const id of NEW_MOVES) {
      const { seconds } = moveById(id);
      const nothing = sampleMove(id, 0), over = sampleMove(id, seconds);
      for (const d of [nothing, over]) {
        for (const [k, v] of Object.entries(d)) if (typeof v === "number") expect({ id, k, v: Math.abs(v) < 0.02 }).toEqual({ id, k, v: true });
      }
    }
    // A yawn opens its mouth wide with its eyes closed, and only one hand comes up.
    const yawn = sampleMove("yawn", 1.6);
    expect(yawn.mouth).toBeGreaterThan(0.9);
    expect(yawn.blinkL).toBeGreaterThan(0.75);
    expect(yawn.armR !== 0 && yawn.armL === 0).toBe(true);
    // A clap is both hands alike; a salute is one.
    const clap = sampleMove("clap", 1);
    expect([clap.armL, clap.armOnL, clap.foreL, clap.foreOnL]).toEqual([clap.armR, clap.armOnR, clap.foreR, clap.foreOnR]);
    const salute = sampleMove("salute", 0.9);
    expect(Math.hypot(salute.armR, salute.armOnR)).toBeGreaterThan(1);
    expect(salute.armL).toBe(0);
    // Dozing off, its eyes go before its head does, and it is awake again by itself.
    for (let t = 0.1; t < 1.7; t += 0.1) {
      const d = sampleMove("doze", t);
      expect({ t, eyesFirst: d.blinkL >= d.pitch / (-15 * DEG) }).toEqual({ t, eyesFirst: true });
    }
    expect(sampleMove("doze", 2.4).pitch).toBeLessThan(-12 * DEG);
    expect(sampleMove("doze", 3.6).wide).toBeGreaterThan(0.1);
  });

  test("a yawn and a laugh open its mouth, with nothing said", () => {
    for (const id of ["yawn", "laugh"] as const) {
      const e = standing("calm");
      e.perform(id);
      let widest = 0;
      run(e, moveById(id).seconds, () => (widest = Math.max(widest, e.pose.mouth)));
      expect(widest).toBeGreaterThan(0.5);
      run(e, 1);
      expect(e.pose.mouth).toBeLessThan(0.02);
    }
  });

  test("each can be asked for in words", () => {
    const asked: Record<string, MoveId> = {
      clap: "clap", "give me a round of applause": "clap", salute: "salute", "please laugh": "laugh", yawn: "yawn", "have a peek": "peek", "take a nap": "doze", "nod off": "doze",
      "go to sleep": "sleep", "you can sleep now": "sleep", "time for bed": "sleep", "wake up": "stretch",
    };
    for (const [say, move] of Object.entries(asked)) expect({ say, move: moveAsked(say)?.move }).toEqual({ say, move });
    for (const m of ["clap", "salute", "laugh", "yawn", "go to sleep"]) expect(moveAsked(m)?.line).toMatch(/^[A-Z][^!—]*\.$/);
    // Said of something else.
    for (const say of ["put the PC to sleep", "clap to turn the lights on", "peek at my calendar", "sleep timer 20 minutes", "nap at 3pm", "laugh track"]) expect(moveAsked(say)).toBeNull();
    for (const say of ["good night", "Goodnight!", "sleep well"]) expect(goodNight(say)).toBe(true);
    expect(goodNight("good night mode")).toBe(false);
  });
});

/** A talk with a body that remembers what it was asked to do, and nothing to act with. */
function stage(options: Partial<TalkOptions> = {}, ports: Partial<TalkPorts> = {}) {
  const did: string[] = [];
  const said: { text: string; done: () => void }[] = [];
  const prompts: string[] = [];
  const body = { setTalk: (p: TalkPhase) => void did.push(p), word: () => undefined, perform: (id: MoveId) => void did.push(`move:${id}`) };
  const all: TalkPorts = {
    brains: BUDDY_BRAINS,
    ask: async (req) => (prompts.push(req.prompt), "An answer."),
    speak: (text) => new Promise<void>((done) => void said.push({ text, done })),
    voices: [],
    listen: null,
    ...ports,
  };
  const runner = new TalkRunner(body, all, { name: "Kit", brain: "claude", speak: false, voice: "", acts: true, ...options });
  const settle = async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };
  return { runner, did, said, prompts, settle, say: async (text: string) => (runner.send(text), await settle()) };
}

describe("falling asleep when told to", () => {
  test("it says good night first, and only then closes its eyes", async () => {
    const s = stage({ speak: true });
    await s.say("go to sleep");
    expect(s.said[0].text).toMatch(/^Good night\./);
    expect(s.did).not.toContain("move:sleep");
    s.said[0].done();
    await s.settle();
    expect(s.did.slice(-2)).toEqual(["idle", "move:sleep"]);
    expect(s.prompts).toEqual([]);
  });

  test("with its answers only shown, it falls asleep at once, and Good night works too", async () => {
    const s = stage();
    await s.say("good night");
    expect(s.runner.now().reply).toBe("Good night.");
    expect(s.did.at(-1)).toBe("move:sleep");
  });

  test("a routine called good night still runs", async () => {
    const ran: string[] = [];
    const s = stage({}, { act: { read: async (say) => ({ summary: say, run: async () => (ran.push(say), "Did Good night.") }), undo: async () => "", keep: async () => "" } });
    await s.say("good night");
    expect(ran).toEqual(["good night"]);
    expect(s.did).not.toContain("move:sleep");
  });

  test("a real Buddy told to sleep is asleep, and talking to it wakes it", async () => {
    const e = standing("calm");
    const runner = new TalkRunner(e, { brains: ["lens"], ask: async () => "An answer.", speak: null, voices: [], listen: null }, { name: "Kit", brain: "lens", speak: false, voice: "", acts: false });
    runner.send("go to sleep");
    for (let i = 0; i < 12; i++) await Promise.resolve();
    expect(e.asleep).toBe(true);
    runner.send("wake up");
    for (let i = 0; i < 12; i++) await Promise.resolve();
    expect(e.asleep).toBe(false);
    expect(runner.now().reply).toBe("I'm up.");
  });
});

describe("how it talks", () => {
  test("each temper is one line of its own, and the rules after it are the same", () => {
    const rules = (t: BuddyTemper) => personaFor("Kit", "claude", true, t).replace(TEMPER_TALK[t], "");
    for (const t of BUDDY_TEMPERS) {
      expect(personaFor("Kit", "claude", true, t)).toContain(TEMPER_TALK[t]);
      expect(rules(t)).toBe(rules("calm"));
    }
    expect(personaFor("Kit", "claude")).toBe(personaFor("Kit", "claude", false, "calm"));
    expect(new Set(Object.values(TEMPER_TALK)).size).toBe(4);
    expect(promptFor({ name: "Kit", brain: "claude", turns: [], say: "Hi", temper: "playful" })).toContain(TEMPER_TALK.playful);
  });

  test("the AI is told how it is", async () => {
    const s = stage({ temper: "sleepy" });
    await s.say("what is a rainbow");
    expect(s.prompts[0]).toContain(TEMPER_TALK.sleepy);
  });
});

describe("saying how it should be", () => {
  const now = { temper: "calm", level: "passive" } as const;
  const to = (say: string, at: { temper: BuddyTemper; level: BuddyLevel } = now) => mannerAsked(say, at)?.to;

  test("each temper, in the words people use", () => {
    const words: Record<string, BuddyTemper> = {
      "be more playful": "playful", "be silly": "playful", "be funnier": "playful", "have a playful personality": "playful",
      "be curious": "curious", "be a bit more curious": "curious", "change your personality to curious": "curious",
      "be sleepy": "sleepy", "act tired": "sleepy", "set your mood to sleepy": "sleepy",
    };
    for (const [say, temper] of Object.entries(words)) expect({ say, to: to(say) }).toEqual({ say, to: { temper } });
    const playful = { temper: "playful", level: "passive" } as const;
    for (const say of ["calm down", "be calm", "be less silly", "be serious", "settle down"]) expect({ say, to: to(say, playful) }).toEqual({ say, to: { temper: "calm" } });
    expect(to("change your personality")).toEqual({ temper: "curious" });
    expect(to("change your personality", playful)).toEqual({ temper: "calm" });
  });

  test("how much it moves about", () => {
    expect(to("liven up")).toEqual({ level: "lively" });
    expect(to("showtime")).toEqual({ level: "showtime" });
    expect(to("keep still")).toEqual({ level: "resting" });
    expect(to("stop fidgeting")).toEqual({ level: "resting" });
    expect(to("move less", { temper: "calm", level: "showtime" })).toEqual({ level: "lively" });
    // Calm already: it moves about less.
    expect(to("calm down", { temper: "calm", level: "showtime" })).toEqual({ level: "lively" });
  });

  test("what it is already changes nothing, and it says so", () => {
    expect(mannerAsked("be calm", now)).toEqual({ to: {}, line: "I'm calm as it is." });
    expect(mannerAsked("liven up", { temper: "calm", level: "showtime" })).toEqual({ to: {}, line: "This is as lively as I get." });
    expect(mannerAsked("keep still", { temper: "calm", level: "resting" })?.to).toEqual({});
    const asked = mannerAsked("what's your personality", { temper: "sleepy", level: "passive" });
    expect(asked?.to).toEqual({});
    expect(asked?.line).toBe(`I'm sleepy. I can be calm, curious or playful too: say "be playful".`);
  });

  test("every answer is a short plain line", () => {
    for (const temper of BUDDY_TEMPERS) for (const level of BUDDY_LEVELS) {
      for (const say of ["be calm", "be curious", "be sleepy", "be playful", "liven up", "move less", "keep still", "showtime", "change your personality", "what are you like"]) {
        const line = mannerAsked(say, { temper, level })?.line ?? "";
        expect(line).toMatch(/^[A-Z][^!—]*[.?]$/);
        expect(line.length).toBeLessThan(90);
      }
    }
  });

  test("what could be about something else is left alone", () => {
    for (const say of [
      "be quiet", "be careful", "be right back", "play something calm", "make the Dock calmer", "open Calm", "calm", "relax the rules", "stop moving the window", "keep the window still",
      "change your name", "set the mood to party", "be in dark mode", "what's your name", "set mood lighting", "be fun to use", "switch to playful colours",
    ]) expect({ say, got: mannerAsked(say.toLowerCase(), now) }).toEqual({ say, got: null });
  });

  test("said in a talk, it changes with no AI, and undo puts it back", async () => {
    const got: unknown[] = [];
    const s = stage({ temper: "calm", dress: { now: styleFor("ray"), saved: [], level: "lively", change: (d) => void got.push(d) } });
    await s.say("be more playful, please");
    await s.say("undo");
    await s.say("keep still");
    await s.say("undo");
    expect(got).toEqual([{ temper: "playful" }, { temper: "calm" }, { level: "resting" }, { level: "lively" }]);
    expect(s.prompts).toEqual([]);
  });
});

describe("what is kept with a Buddy", () => {
  test("a kept one comes back with its AI and how it was", () => {
    const pip = { ...defaultSettings(), name: "Pip", brain: "claude", temper: "playful", voice: "airy" } as const;
    let s = withSaved(pip, "a1");
    s = readSettings(writeSettings({ ...s, name: "Kit", brain: "lens", temper: "calm", voice: "" }));
    expect(withKept(s, s.saved[0])).toMatchObject({ name: "Pip", brain: "claude", temper: "playful", voice: "airy" });
    // One kept before these were: it answers, and is, the way the last one did.
    const { brain: _b, temper: _t, ...older } = s.saved[0];
    expect(withKept({ ...s, brain: "gemini", temper: "sleepy" }, older)).toMatchObject({ name: "Pip", brain: "gemini", temper: "sleepy" });
    // A note with an AI or a temper Lens doesn't know loses that, and nothing else.
    const odd = readSettings(JSON.stringify({ edition: 3, temper: "grumpy", saved: [{ id: "a1", name: "Pip", style: {}, brain: "hal", temper: "grumpy" }] }));
    expect(odd.temper).toBe("calm");
    expect(odd.saved).toEqual([{ id: "a1", name: "Pip", style: styleFor("ray") }]);
  });

  test("it says which AI answers when that changes, and undo puts all of it back", async () => {
    const pip = { id: "a1", name: "Pip", style: { ...styleFor("ray"), hair: "bun" as const }, voice: "airy", brain: "chatgpt" as const, temper: "curious" as const };
    const me = { name: "Kit", voice: "", brain: "claude", temper: "calm", level: "passive", saved: [pip] } as const;
    const ask = (brain: (typeof BUDDY_BRAINS)[number]) => dressAsked("be Pip", styleFor("ray"), { ...me, brain, saved: [pip] })?.line;
    expect(ask("claude")).toBe("Hello, I'm Pip. ChatGPT answers for me.");
    expect(ask("chatgpt")).toBe("Hello, I'm Pip.");
    const got: unknown[] = [];
    const s = stage({ temper: "calm", dress: { now: styleFor("ray"), saved: [pip], change: (d) => void got.push(d) } });
    await s.say("be Pip");
    await s.say("undo");
    expect(got).toEqual([
      { name: "Pip", style: pip.style, voice: "airy", speed: "usual", pitch: "usual", brain: "chatgpt", temper: "curious" },
      { name: "Kit", style: styleFor("ray"), voice: "", speed: "usual", pitch: "usual", brain: "claude", temper: "calm" },
    ]);
  });

  test("a shared Buddy carries neither", () => {
    const { name, style } = { ...defaultSettings(), name: "Pip" };
    for (const text of [writeBuddyFile(name, style), buddyCode(name, style)]) expect(text).not.toMatch(/temper|brain|playful|claude/i);
    expect(Object.keys(JSON.parse(writeBuddyFile(name, style)))).toEqual(["lensBuddy", "name", "style"]);
  });
});

describe("the panels", () => {
  const had = (globalThis as { document?: unknown }).document;
  beforeAll(() => void ((globalThis as { document?: unknown }).document = { documentElement: { dataset: { scheme: "dark" } } }));
  afterAll(() => void ((globalThis as { document?: unknown }).document = had));

  test("Moves opens with the four, each named with what it is like, and the one in use marked", () => {
    const html = renderToStaticMarkup(
      <MovesTab style={styleFor("ray")} temper="sleepy" onTemper={() => undefined} asleep={false} magic="idle" onMove={() => undefined} onLens={() => undefined} sight={null} taught={[]} onTaught={() => undefined} />,
    );
    expect(html.indexOf("Personality")).toBeGreaterThan(-1);
    expect(html.indexOf("Personality")).toBeLessThan(html.indexOf(MOVES_COPY.all));
    for (const t of BUDDY_TEMPERS) {
      expect(html).toContain(`>${TEMPER_COPY[t].label}<`);
      expect(html).toContain(`aria-label="${TEMPER_COPY[t].label}. ${TEMPER_COPY[t].line}"`);
      expect(TEMPER_COPY[t].line).toMatch(/^[A-Z][^!—]*\.$/);
      expect(TEMPER_COPY[t].line.length).toBeLessThan(80);
    }
    const on = html.match(/aria-checked="true"[^>]*aria-label="([^"]+)"|aria-label="([^"]+)"[^>]*aria-checked="true"/);
    expect(on?.[1] ?? on?.[2]).toStartWith("Sleepy.");
    expect(html).toContain(`<p class="bst-line">${TEMPER_COPY.sleepy.line}</p>`);
  });

  test("Share names the AI that answers for each kept Buddy", () => {
    const s = withSaved({ ...defaultSettings(), name: "Pip", brain: "claude", temper: "playful" }, "a1");
    const html = renderToStaticMarkup(<ShareTab settings={s} onSettings={() => undefined} />);
    expect(html).toContain('aria-label="Bring out Pip. Claude answers. Playful"');
    expect(html).toContain('<span class="bst-kept-ai">Claude</span>');
    expect(html).toContain("each with its own voice, AI and personality");
    // One kept before an AI was kept with it says nothing about one.
    const { brain: _b, temper: _t, ...older } = s.saved[0];
    const old = renderToStaticMarkup(<ShareTab settings={{ ...s, saved: [older] }} onSettings={() => undefined} />);
    expect(old).toContain('aria-label="Bring out Pip"');
    expect(old).not.toContain("bst-kept-ai");
  });
});
