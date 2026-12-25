// Lens Buddy: small games with no AI (src/buddy/talk/games.ts), what it holds up to show how they went
// (wear.ts PROPS, render/props.ts), and the throw of a coin or a die (engine.ts holdUp).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BuddyEngine, PROP_S, TOSS_S, WIND_UP_S } from "../buddy/engine";
import { MOVES, type MoveId } from "../buddy/moves";
import { SLOT, meshProblems, spin } from "../buddy/render/mesh";
import { HELD_UP } from "../buddy/render/props";
import { buildBodyWear } from "../buddy/render/wearMeshes";
import { SpeechBubble } from "../buddy/studio/SpeechBubble";
import { TRY_PLAYING, newsOf } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { SIMON_MOST, numberSaid, playAsked, type Game, type Played } from "../buddy/talk/games";
import { INITIAL_TALK, bubbleOf } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { TalkRunner, type TalkBody, type TalkOptions } from "../buddy/talk/runner";
import type { Talk } from "../buddy/talk/useTalk";
import { NOTHING_AROUND } from "../buddy/types";
import { PROPS, WEAR, inHand, isThing, noWear, noWearColour, propById, wearById, wearNow, wearable } from "../buddy/wear";

// The panels ask the page whether it is dark. Taken away again: other tests share this process.
const had = Object.getOwnPropertyDescriptor(globalThis, "document");
beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true, writable: true }));
afterAll(() => {
  if (had) Object.defineProperty(globalThis, "document", had);
  else Reflect.deleteProperty(globalThis, "document");
});

/** The same chances every time. */
const chances = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** One chance after the other, over and over. */
const fixed = (...all: number[]) => {
  let i = 0;
  return () => all[i++ % all.length];
};
const play = (say: string, game: Game | null = null, rand = chances(), jokes = false): Played | null => playAsked(say, game, rand, jokes);

describe("what is a game", () => {
  test("only a whole sentence that is one", () => {
    for (const say of [
      "flip a coin", "Toss a coin for me", "heads or tails?", "roll a die", "roll the dice", "can you roll two dice please", "roll 2d6", "roll a 20-sided die", "pick a number between 1 and 10",
      "random number", "pick between tea and coffee", "choose pizza, pasta or sushi", "rock paper scissors", "let's play rock, paper, scissors", "guess the number", "think of a number",
      "guess my number", "I'm thinking of a number", "simon says", "play a memory game", "play a game", "I'm bored", "yes or no", "magic 8 ball, will it work", "count to ten", "count down from 5",
    ]) expect({ say, game: play(say) !== null }).toEqual({ say, game: true });
    for (const say of [
      "flip the table", "flip a coin shop open", "roll up the window", "roll down the volume", "roll 40 dice", "roll a d0", "pick a colour", "pick another outfit", "pick up milk or bread", "choose Save",
      "decide if I should have tea or coffee", "should I buy a Mac or a PC", "tea or coffee", "rock", "paper", "50", "yes", "higher", "wave", "again", "play", "play music", "play something", "count the files",
      "count to blue", "how many coins are there", "what is a dice", "tell me a joke",
    ]) expect({ say, game: play(say) !== null }).toEqual({ say, game: false });
  });

  test("a number is heard as figures and as words", () => {
    expect(["42", "forty two", "forty-two", "a hundred", "seventeen", "twenty", "zero"].map(numberSaid)).toEqual([42, 42, 42, 100, 17, 20, 0]);
    expect(["blue", "twenty eleven", "two forty", "forty two three", ""].map(numberSaid)).toEqual([null, null, null, null, null]);
  });

  test("the games listed in the Voice panel are all games", () => {
    for (const say of TRY_PLAYING) expect({ say, game: play(say) !== null }).toEqual({ say, game: true });
  });
});

describe("a coin, dice and a choice", () => {
  test("what it says is what it holds up", () => {
    expect(play("flip a coin", null, fixed(0.2))).toMatchObject({ text: "Heads.", prop: "heads", choices: ["Flip again"] });
    expect(play("flip a coin", null, fixed(0.7))).toMatchObject({ text: "Tails.", prop: "tails" });
    expect(play("toss three coins", null, fixed(0.2, 0.7, 0.7))?.text).toBe("Heads, tails and tails.");
    expect(play("flip 5 coins", null, fixed(0.7))?.text).toBe("All 5 are tails.");
    expect(play("flip 8 coins", null, fixed(0.7, 0.2))?.text).toBe("4 heads and 4 tails.");
    expect(play("roll a die", null, fixed(0.99))).toMatchObject({ text: "A 6.", prop: "dice6" });
    expect(play("roll two dice", null, fixed(0.7, 0.2))).toMatchObject({ text: "5 and 2. That's 7.", prop: "dice25" });
    expect(play("roll the dice", null, fixed(0.5))).toMatchObject({ text: "4 and 4, a double. That's 8.", prop: "dice44" });
    // Dice nobody has a picture of are only read out.
    expect(play("roll a d20", null, fixed(0.37))).toMatchObject({ text: "An 8." });
    expect(play("roll a d20", null, fixed(0.37))?.prop).toBeUndefined();
    expect(play("roll a d20", null, fixed(0.999))?.text).toBe("A 20. It doesn't get better than that.");
  });

  test("a coin that is called first", () => {
    const { game } = play("flip a coin")!;
    expect(play("heads", game, fixed(0.2))).toMatchObject({ text: "Heads. You called it.", moves: ["cheer"] });
    expect(play("tails", game, fixed(0.2))).toMatchObject({ text: "Heads. Not this time.", moves: ["smile"] });
    // After dice, "heads" is nothing.
    expect(play("heads", play("roll a die")!.game)).toBeNull();
  });

  test("again does the last one again", () => {
    for (const [say, more, like] of [["roll a d8", "again", /^An? \d\.$/], ["pick between tea and coffee", "Pick again", /^(Tea|Coffee)/], ["pick a number between 3 and 5", "another one", /^[345]\.$/]] as const) {
      const once = play(say)!;
      expect(once.text).toMatch(like);
      expect(play(more, once.game, chances(99))?.text).toMatch(like);
    }
  });

  test("every side of a coin, a die and a choice comes up about as often", () => {
    const rand = chances(3), n = 6000;
    const share = (say: string, of: (p: Played) => string): number[] => {
      const seen: Record<string, number> = {};
      for (let i = 0; i < n; i++) {
        const it = of(playAsked(say, null, rand)!);
        seen[it] = (seen[it] ?? 0) + 1;
      }
      return Object.values(seen).map((v) => v / n);
    };
    const evenly = (got: number[], ways: number) => {
      expect(got).toHaveLength(ways);
      for (const s of got) expect(Math.abs(s - 1 / ways)).toBeLessThan(0.03);
    };
    evenly(share("flip a coin", (p) => p.prop!), 2);
    evenly(share("roll a die", (p) => p.prop!), 6);
    evenly(share("pick between tea, coffee and water", (p) => /^\w+/.exec(p.text)![0]), 3);
    evenly(share("pick a number between 8 and 11", (p) => p.text), 4);
  });

  test("it says back what was said, with its capitals", () => {
    const words = new Set(Array.from({ length: 40 }, (_, i) => play("Pick between Paris, the Isle of Skye and home", null, chances((i + 1) * 99_991))!.text.replace(/[.,].*/, "")));
    expect([...words].sort()).toEqual(["Home", "Paris", "The Isle of Skye"]);
  });

  test("counting, up and down, and not all day", () => {
    expect(play("count to 5")).toMatchObject({ text: "1, 2, 3, 4, 5.", late: true });
    expect(play("count from 3 to 6")?.text).toBe("3, 4, 5, 6.");
    expect(play("count down from three")).toMatchObject({ text: "3, 2, 1. Go.", moves: ["jump"], late: true });
    expect(play("countdown")?.text).toBe("10, 9, 8, 7, 6, 5, 4, 3, 2, 1. Go.");
    expect(play("count to 1000")?.text).toBe("That's a long way. I can count 30 at a time.");
  });
});

describe("rock paper scissors", () => {
  const start = play("rock paper scissors")!;
  /** The chance that makes it pick each. */
  const PICKS = { rock: 0.1, paper: 0.5, scissors: 0.9 };

  test("who wins, all nine ways", () => {
    const won = { rock: "scissors", paper: "rock", scissors: "paper" } as const;
    for (const you of ["rock", "paper", "scissors"] as const) {
      for (const me of ["rock", "paper", "scissors"] as const) {
        const p = play(you, start.game, fixed(PICKS[me]))!;
        expect(p.prop).toBe(me);
        const score = p.game as Extract<Game, { kind: "throws" }>;
        expect([you, me, score.you, score.me]).toEqual([you, me, won[you] === me ? 1 : 0, won[me] === you ? 1 : 0]);
        expect(p.choices).toEqual(["Rock", "Paper", "Scissors"]);
      }
    }
    expect(play("I pick scissors", start.game, fixed(PICKS.paper))?.text).toBe("Paper. Scissors cut paper. 1 to you, 0 to me.");
    expect(play("stone", start.game, fixed(PICKS.paper))?.text).toBe("Paper. Paper covers rock. 0 to you, 1 to me.");
  });

  test("the first to three has it, and then it starts over", () => {
    let game = start.game, text = "";
    for (let i = 0; i < 3; i++) ({ game, text } = play("rock", game, fixed(PICKS.scissors))!);
    expect(text).toBe("Scissors. Rock blunts scissors. You win, 3 to 0.");
    expect(play("rock", game)).toBeNull();
    expect(play("Play again", game)?.game).toEqual(start.game);
    game = start.game;
    for (let i = 0; i < 3; i++) ({ game, text } = play("paper", game, fixed(PICKS.scissors))!);
    expect(text).toBe("Scissors. Scissors cut paper. I win, 3 to 0. Good game.");
  });

  test("stopping says how it stood", () => {
    expect(play("stop", start.game)).toMatchObject({ text: "Good game.", game: null });
    const { game } = play("rock", start.game, fixed(PICKS.scissors))!;
    expect(play("I give up", game)?.text).toBe("Good game. 1 to you, 0 to me.");
  });
});

describe("a number to guess", () => {
  test("higher, lower, and there it is", () => {
    let { game } = play("guess the number", null, fixed(0.42))!;
    expect(game).toMatchObject({ kind: "guess", number: 43 });
    const say = (words: string): string => {
      const p = play(words, game)!;
      ({ game } = p);
      return p.text;
    };
    expect(say("fifty")).toBe("Lower than 50.");
    expect(say("is it 20")).toBe("Higher than 20.");
    // Out of reach is no guess.
    expect(say("300")).toBe("It's from 1 to 100.");
    expect(say("how about forty three?")).toBe("That's it. 43, in 3 guesses.");
    expect(play("50", game)).toBeNull();
  });

  test("giving up shows it", () => {
    const { game } = play("think of a number", null, fixed(0.42))!;
    for (const say of ["I give up", "stop", "what is it?", "tell me"]) expect(play(say, game)?.text).toBe("It was 43.");
  });

  test("it finds any number in seven guesses or fewer", () => {
    for (let secret = 1; secret <= 100; secret++) {
      let p = play("guess my number")!, asked = 1;
      while (p.game?.kind === "ask" && p.game.now !== secret) {
        const { now } = p.game;
        p = play(secret > now ? "higher" : "too high", p.game)!;
        if (p.game?.kind === "ask") asked++;
      }
      const end = p.game?.kind === "ask" ? play("yes", p.game)!.text : p.text;
      expect(end).toMatch(p.game?.kind === "ask" ? new RegExp(`^Got it, in ${asked}\\.$`) : new RegExp(`^Then it's ${secret}\\.`));
      expect(asked).toBeLessThanOrEqual(7);
    }
  });

  test("answers that can't all be true, and a plain no", () => {
    let p = play("guess my number")!;
    expect(play("no", p.game)?.text).toBe("Is it higher, or lower?");
    p = play("higher", { kind: "ask", low: 99, high: 100, now: 99, tries: 5 })!;
    expect(p.text).toBe("Then it's 100. That took me 6.");
    p = play("lower", { kind: "ask", low: 7, high: 9, now: 7, tries: 5 })!;
    expect(p.text).toBe("Then there's no number left. I think one of us lost count.");
  });
});

describe("Simon says", () => {
  test("one more each time, up to eight", () => {
    const rand = chances(11);
    let p = playAsked("simon says", null, rand)!;
    for (let round = 1; round <= SIMON_MOST; round++) {
      const { moves, at } = p.game as Extract<Game, { kind: "copy" }>;
      expect([moves.length, at, p.moves?.length]).toEqual([round, 0, round]);
      expect(p.text).toContain(`Simon says ${moves.join(", ")}.`);
      // Never the same one three times running.
      for (let i = 2; i < moves.length; i++) expect(new Set(moves.slice(i - 2, i + 1)).size).toBeGreaterThan(1);
      // One key at a time, or all of it in one go.
      if (round % 2) for (const [i, m] of moves.entries()) {
        p = playAsked(m, p.game, rand)!;
        if (i + 1 < moves.length) expect(p.text).toMatch(/And then\?$/);
      }
      else p = playAsked(moves.join(" and then "), p.game, rand)!;
    }
    expect(p.text).toBe("That's 8 in a row. You win.");
  });

  test("the wrong one ends it, and says what it was", () => {
    const game: Game = { kind: "copy", moves: ["wave", "nod", "clap"], at: 0 };
    expect(play("wave, jump", game)).toMatchObject({ text: "It was nod. You copied 2.", moves: ["shrug"], choices: ["Play again"] });
    // Something else said is no try.
    expect(play("open Notepad", game)).toBeNull();
    expect(play("stop", game)?.text).toBe("Good game. You copied 2.");
  });
});

describe("jokes, for the brain that has none", () => {
  test("a new one each time", () => {
    const rand = chances(5);
    let p = playAsked("tell me a joke", null, rand, true)!, before = "";
    for (let i = 0; i < 60; i++) {
      expect(p.text).not.toBe(before);
      expect(p).toMatchObject({ moves: ["laugh"], late: true });
      before = p.text;
      p = playAsked(i % 2 ? "another one" : "tell me a joke", p.game, rand, true)!;
    }
  });

  test("every line fits a bubble and keeps the voice", () => {
    const all = new Set<string>();
    const rand = chances(17);
    for (let i = 0; i < 400; i++) {
      for (const say of ["tell me a joke", "yes or no", "play a game", "flip a coin", "roll two dice", "roll a d20", "count to 30"]) all.add(playAsked(say, null, rand, true)!.text);
      for (const start of ["rock paper scissors", "guess the number", "guess my number", "simon says"]) {
        let p: Played | null = playAsked(start, null, rand)!;
        for (let turn = 0; p && turn < 12; turn++) {
          all.add(p.text);
          const next: string = p.game?.kind === "copy" ? p.game.moves[p.game.at] : p.game?.kind === "guess" ? String(1 + Math.floor(rand() * 100)) : p.choices?.[Math.floor(rand() * (p.choices.length || 1))] ?? "stop";
          p = playAsked(next, p.game, rand);
        }
      }
    }
    expect(all.size).toBeGreaterThan(200);
    for (const line of all) {
      expect(line.length).toBeLessThan(130);
      expect(line).not.toMatch(/!|—|undefined|NaN|\b(please|simply|just|oops|assistant|companion)\b/i);
    }
  });
});

// ── What it holds up ───────────────────────────────────────────────────────────────────────────

describe("what it holds up", () => {
  const still = { magic: "idle", asleep: false, around: NOTHING_AROUND } as const;

  test("everything a game can show is there, as a mesh, and is nothing to wear", () => {
    expect(PROPS.map((p) => p.id).sort()).toEqual(Object.keys(HELD_UP).sort());
    for (const p of PROPS) {
      expect(p.hold).toBeDefined();
      const m = buildBodyWear(p.id)!;
      expect({ id: p.id, problems: meshProblems(m) }).toEqual({ id: p.id, problems: [] });
      expect(m.positions.length / 3).toBeLessThan(12_000);
      // It fits beside the head, over the hand.
      const across = m.positions.filter((_, i) => i % 3 === 0), up = m.positions.filter((_, i) => i % 3 === 1);
      expect(Math.max(...across.map(Math.abs))).toBeLessThan(0.26);
      expect([Math.min(...up) > -0.05, Math.max(...up) < 0.47]).toEqual([true, true]);
      expect(isThing(p.id)).toBe(true);
      expect(wearById(p.id)).toBeNull();
      expect(wearable("hand", p.id)).toBe(false);
      expect(WEAR.some((w) => w.id === p.id)).toBe(false);
    }
  });

  test("the side of a die towards you has as many pips as was rolled", () => {
    const PIP = 7 * 15; // corners in one pip
    const count = (id: string, rot: readonly [number, number, number], from: number, pips: number): number => {
      const { positions: p, extra } = buildBodyWear(id)!;
      const middles: [number, number, number][] = [];
      const dark = [...extra].flatMap((slot, i) => (slot === SLOT.dark ? [i] : [])).slice(from * PIP, (from + 21) * PIP);
      expect(dark).toHaveLength(21 * PIP);
      for (let i = 0; i < 21; i++) middles.push([0, 1, 2].map((k) => dark.slice(i * PIP, (i + 1) * PIP).reduce((sum, v) => sum + p[v * 3 + k], 0) / PIP) as [number, number, number]);
      const facing = spin([0, 0, 1], rot as [number, number, number]);
      const along = middles.map((m) => m[0] * facing[0] + m[1] * facing[1] + m[2] * facing[2]);
      const nearest = Math.max(...along);
      const seen = along.filter((a) => a > nearest - 0.004).length;
      expect(seen).toBe(pips);
      return seen;
    };
    for (let n = 1; n <= 6; n++) count(`dice${n}`, [0.16, -0.24, 0.05], 0, n);
    count("dice25", [0.16, -0.2, 0.09], 0, 2);
    count("dice25", [0.16, -0.3, -0.07], 21, 5);
  });

  test("it takes the hand over whatever is in it, in a colour of its own", () => {
    const style = { ...styleFor("ray"), wear: { ...noWear(), hand: "mug", head: "cap" }, wearColour: { ...noWearColour(), hand: "red" as const, head: "blue" as const } };
    const up = wearNow(style, { ...still, prop: "heads" });
    expect(up.wear).toEqual({ ...style.wear, hand: "heads" });
    expect(up.wearColour).toEqual({ ...style.wearColour, hand: "gold" });
    expect(inHand(up)?.id).toBe("heads");
    expect(wearNow(style, { ...still, prop: "paper" }).wearColour.hand).toBe("look");
    for (const prop of ["", "no such thing", undefined]) expect(wearNow(style, { ...still, prop })).toEqual(style);
    expect(propById("mug")).toBeNull();
  });
});

describe("a throw", () => {
  const DT = 1 / 60;
  const awake = () => {
    const engine = new BuddyEngine({ seed: 3 });
    engine.settle();
    for (let i = 0; i < 30; i++) engine.step(DT);
    return engine;
  };

  test("a coin goes up, round, and is back in the hand when it said it would be", () => {
    const engine = awake();
    const air = engine.holdUp("tails");
    expect(air).toBeCloseTo((WIND_UP_S + TOSS_S) * 1000, 6);
    expect(engine.prop).toBe("tails");
    let top = 0, looksUp = -1;
    for (let t = 0; t < air / 1000 - DT; t += DT) {
      const p = engine.step(DT);
      top = Math.max(top, p.tossUp);
      looksUp = Math.max(looksUp, p.eyeY);
    }
    expect(top).toBeGreaterThan(0.3);
    // Its eyes go up with it.
    expect(looksUp).toBeGreaterThan(0.5);
    engine.step(DT);
    engine.step(DT);
    expect([engine.pose.tossUp, engine.pose.tossTurn]).toEqual([0, 0]);
  });

  test("it turns a whole number of times, so it lands on the side it shows", () => {
    const engine = awake();
    engine.holdUp("heads");
    let last = 0;
    for (let i = 0; i < 90; i++) last = Math.max(last, engine.step(1 / 240).tossTurn);
    for (let i = 0; i < 200; i++) last = Math.max(last, engine.step(1 / 240).tossTurn);
    const rounds = last / (Math.PI * 2);
    expect(Math.abs(rounds - Math.round(rounds))).toBeLessThan(0.05);
  });

  test("a rock is only held up, and with motion reduced so is a coin", () => {
    const engine = awake();
    expect(engine.holdUp("rock")).toBe(0);
    engine.calm = true;
    expect(engine.holdUp("heads")).toBe(0);
    for (let i = 0; i < 60; i++) expect(engine.step(DT).tossUp).toBe(0);
  });

  test("it puts it away after a while, asleep, and when it is told to", () => {
    const engine = awake();
    engine.holdUp("rock");
    for (let t = 0; t < PROP_S + 0.5; t += DT) engine.step(DT);
    expect(engine.prop).toBe("");
    engine.holdUp("rock");
    engine.perform("sleep");
    expect(engine.prop).toBe("");
    const { version } = engine;
    // Nothing up, nothing to put away.
    expect(engine.holdUp("")).toBe(0);
    expect(engine.version).toBe(version);
    engine.holdUp("paper");
    expect([engine.prop, engine.asleep]).toEqual(["paper", false]);
    engine.holdUp("");
    expect(engine.prop).toBe("");
  });

  test("several moves play one after the other, and a new one drops what was still to come", () => {
    const engine = awake();
    engine.perform("nod", "clap", "nod");
    const seen: MoveId[] = [], on = new Set<MoveId>();
    const long = (["nod", "clap", "nod"] as const).reduce((sum, id) => sum + MOVES.find((m) => m.id === id)!.seconds, 0);
    for (let t = 0; t < long * 1.4; t += DT) {
      engine.step(DT);
      for (const id of ["nod", "clap"] as const) {
        if (!engine.isPlaying(id)) on.delete(id);
        else if (!on.has(id)) seen.push(id) && on.add(id);
      }
    }
    expect(seen).toEqual(["nod", "clap", "nod"]);
    engine.perform("nod", "clap");
    engine.step(DT);
    engine.perform("shrug");
    for (let t = 0; t < 4; t += DT) {
      engine.step(DT);
      expect(engine.isPlaying("clap")).toBe(false);
    }
  });
});

// ── In a talk ──────────────────────────────────────────────────────────────────────────────────

/** A body that writes down what it was asked, and a coin that takes `air` ms to land. */
function stage(more: Partial<TalkOptions> = {}, chance = chances(), air = 0) {
  const did: string[] = [], asked: string[] = [];
  const body: TalkBody = {
    setTalk: () => {},
    word: () => {},
    perform: (id, ...then) => void did.push([id, ...then].join(" ")),
    holdUp: (id) => {
      did.push(`holds ${id || "nothing"}`);
      return /^(?:heads|tails|dice)/.test(id) ? air : 0;
    },
  };
  const ports = {
    brains: ["lens", "claude"], speak: null, listen: null, voices: [], chance,
    act: { read: async () => null, undo: async () => "Put back.", keep: async () => "" },
    ask: async ({ say }: { say: string }) => {
      asked.push(say);
      return `About ${say}.`;
    },
  } as unknown as TalkPorts;
  const runner = new TalkRunner(body, ports, { name: "Pip", brain: "lens", speak: false, voice: "", acts: true, ...more });
  const said = () => bubbleOf(runner.now())?.text;
  const say = async (text: string) => {
    runner.send(text);
    for (let i = 0; i < 40 && runner.now().phase !== "idle"; i++) await new Promise((r) => setTimeout(r, 1));
    return said();
  };
  return { runner, say, said, did, asked };
}

describe("a game in the talk", () => {
  test("a coin: what it holds up, what it says, and a key to do it again", async () => {
    const { runner, say, did } = stage({}, fixed(0.2));
    expect(await say("flip a coin")).toBe("Heads.");
    expect(did).toEqual(["holds heads", "smile"]);
    expect(runner.now()).toMatchObject({ choices: ["Flip again"], known: false });
    expect(await say("Flip again")).toBe("Heads.");
    expect(runner.now()).toMatchObject({ choices: ["Flip again"], known: true });
  });

  test("nobody knows how it falls until it has landed", async () => {
    const { runner, said, did } = stage({}, fixed(0.2), 40);
    runner.send("flip a coin");
    await new Promise((r) => setTimeout(r, 10));
    expect([runner.now().phase, said()]).toEqual(["thinking", "Flipping"]);
    expect(did).toEqual(["holds heads"]);
    await new Promise((r) => setTimeout(r, 60));
    expect([runner.now().phase, said()]).toEqual(["idle", "Heads."]);
    // Stopped while it is in the air, nothing more is said.
    runner.send("flip a coin");
    await new Promise((r) => setTimeout(r, 10));
    runner.stop();
    await new Promise((r) => setTimeout(r, 60));
    expect(said()).toBeUndefined();
  });

  test("a turn is a turn only while its game is on, and anything else ends it", async () => {
    const { runner, say, did, asked } = stage({ brain: "claude" }, fixed(0.5));
    expect(await say("rock")).toBe("About rock.");
    expect(await say("rock paper scissors")).toBe("Rock, paper or scissors? First to 3.");
    expect(await say("Rock")).toBe("Paper. Paper covers rock. 0 to you, 1 to me.");
    expect(did.at(-2)).toBe("holds paper");
    expect(await say("why is the sky blue")).toBe("About why is the sky blue.");
    expect(did.at(-1)).toBe("holds nothing");
    expect(runner.now().choices).toEqual([]);
    expect(await say("rock")).toBe("About rock.");
    expect(asked).toEqual(["rock", "why is the sky blue", "rock"]);
  });

  test("yes, no and stop are the game's while it is on", async () => {
    const { runner, say } = stage();
    expect(await say("guess my number")).toBe("From 1 to 100? Is it 50?");
    expect(await say("no")).toBe("Is it higher, or lower?");
    expect(await say("higher")).toBe("Is it 75?");
    expect(await say("yes")).toBe("Got it, in 2.");
    await say("guess the number");
    expect(await say("that's all")).toMatch(/^It was \d+\.$/);
    // With no game on, stop is only that.
    await say("stop");
    expect(runner.now().reply).toMatch(/^It was \d+\.$/);
  });

  test("Simon does all of it, one after the other", async () => {
    const { runner, say, did } = stage({}, chances(4));
    await say("simon says");
    for (let i = 0; i < 2; i++) {
      const list = /Simon says ([^.]+)\./.exec(runner.now().reply)![1];
      expect(did.at(-1)!.split(" ")).toHaveLength(list.split(", ").length);
      await say(list);
    }
    expect(did.at(-1)!.split(" ")).toHaveLength(3);
  });

  test("a joke is the built-in brain's, and it laughs once it has told it", async () => {
    const lens = stage();
    expect(await lens.say("tell me a joke")).toBeDefined();
    expect(lens.did).toEqual(["holds nothing", "laugh"]);
    const claude = stage({ brain: "claude" });
    expect(await claude.say("tell me a joke")).toBe("About tell me a joke.");
  });

  test("forgetting the talk forgets the game", async () => {
    const { runner, say } = stage({ brain: "claude" });
    await say("rock paper scissors");
    runner.clear();
    expect(runner.now().choices).toEqual([]);
    expect(await say("rock")).toBe("About rock.");
  });

  test("the bubble has a key for each thing to say, and a screen reader hears of them once", async () => {
    const { runner, say } = stage({}, fixed(0.5));
    await say("rock paper scissors");
    const talk = { state: runner.now(), send: () => {}, canSpeak: false } as unknown as Talk;
    const html = renderToStaticMarkup(<SpeechBubble bubble={bubbleOf(runner.now())!} name="Pip" talk={talk} onHide={() => {}} />);
    for (const [i, key] of ["Rock", "Paper", "Scissors"].entries()) expect(html).toMatch(new RegExp(`data-key="say-${i}"[^>]*>(?:<[^>]+>)*${key}`));
    const told = () => newsOf(bubbleOf(runner.now()), runner.now(), false);
    expect(told()).toBe("Rock, paper or scissors? First to 3. Keys: Rock, Paper, Scissors.");
    await say("Rock");
    expect(told()).toBe("Paper. Paper covers rock. 0 to you, 1 to me.");
    expect(INITIAL_TALK.choices).toEqual([]);
  });
});
