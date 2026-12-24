// Lens Buddy: high five, fist bump, and down low, too slow (src/buddy/five.ts). Its hand goes up and waits
// for yours: a click on it, a key or a word. Plan: docs/plans/buddy-comes-here.md.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CLIP_ACTS } from "../buddy/clip";
import { BuddyEngine, byItself, type Playable } from "../buddy/engine";
import { AFTER_S, FIVES, FIVE_S, GIVES_UP_S, MEETS_S, UP_S, WAITS_S, fiving, fivingAlone, isFive, type Five } from "../buddy/five";
import { moveById, sampleMove } from "../buddy/moves";
import { BUILDS, HAND, J, bodyRig, newBodyRig, soleY } from "../buddy/render/body";
import { SHOTS, fitFigure, layoutFor } from "../buddy/render/layout";
import { buildFor, noShape } from "../buddy/render/shape";
import { hintFor, statusOf } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { FIVE_SAYS, handUp, meet } from "../buddy/talk/fives";
import { bubbleOf, type Offer } from "../buddy/talk/machine";
import { movingAsked } from "../buddy/talk/moving";
import type { TalkPorts } from "../buddy/talk/ports";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { BUDDY_WHO, NOTHING_AROUND, noDelta, type BuddyPose, type PoseDelta } from "../buddy/types";
import { NO_WEAR, SIGN, WEAR, wearNow } from "../buddy/wear";

const STEP = 1 / 60;
const standing = (over: Partial<BuddyEngine> = {}): BuddyEngine => {
  const e = new BuddyEngine({ seed: 7, clock: () => 0 });
  Object.assign(e, over);
  e.settle();
  run(e, 1);
  return e;
};
function run(e: BuddyEngine, seconds: number, each?: (p: Readonly<BuddyPose>, t: number) => void): Readonly<BuddyPose> {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    const p = e.step(STEP);
    each?.(p, (i + 1) * STEP);
  }
  return e.pose;
}
const settle = async () => {
  for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
};
/** Its hand of these three, where the viewer sees it, for a body. */
const handOf = (p: Readonly<BuddyPose>, b = BUILDS.ray) => {
  const rig = bodyRig(p, b, newBodyRig());
  // Which way its thumb is tells which way the palm is: to you with the thumb by its face, up with the thumb out to its side.
  return { x: rig.joints[J.handR * 2], y: rig.joints[J.handR * 2 + 1], z: rig.depths[J.handR], thumb: [...rig.palms.subarray(3, 6)] };
};

// ── The moves ──────────────────────────────────────────────────────────────────────────────────

describe("a hand for yours", () => {
  test("up beside its head with the palm to you, a fist at chest height, and low with the palm up", () => {
    for (const who of BUDDY_WHO) {
      for (const shape of [noShape(), { ...noShape(), arms: -1 }, { ...noShape(), arms: 1 }]) {
        const b = buildFor(who, shape), at = (five: Five) => {
          const e = standing();
          e.perform(five);
          run(e, UP_S + 1);
          return { pose: { ...e.pose }, ...handOf(e.pose, b) };
        };
        const high = at("highFive"), fist = at("fistBump"), low = at("downLow"), shoulder = b.shoulder[1];
        // By its face and clear of it, in front of it, on the right of the picture.
        expect({ who, over: high.y < shoulder - 0.3, clear: high.x > 0.32, front: high.z > 0.1, open: high.pose.curlR < 0.05, toYou: high.thumb[0] < -0.9 }).toEqual({ who, over: true, clear: true, front: true, open: true, toYou: true });
        expect({ who, chest: Math.abs(fist.y - shoulder) < 0.2, out: fist.z > 0.25, shut: fist.pose.curlR > 0.95, side: fist.thumb[1] < -0.9 }).toEqual({ who, chest: true, out: true, shut: true, side: true });
        expect({ who, low: low.y > shoulder + 0.12 && low.y < soleY(b) - 1, out: low.z > 0.25, open: low.pose.curlR < 0.05, up: low.thumb[0] > 0.8 }).toEqual({ who, low: true, out: true, open: true, up: true });
        // It looks at you all the while: its head is not turned away with its body.
        for (const one of [high, fist, low]) expect(Math.abs(one.pose.yaw)).toBeLessThan(0.2);
      }
    }
  });

  test("met, the hand flies back with yours and it grins; a hand down low is gone by the time yours is there", () => {
    const met = (five: Five, after: number) => {
      const e = standing();
      e.perform(five);
      run(e, 1.5);
      const was = handOf(e.pose);
      e.perform(five);
      run(e, after);
      return { was, now: handOf(e.pose), pose: { ...e.pose } };
    };
    for (const five of ["highFive", "fistBump"] as const) {
      const { was, now, pose } = met(five, 0.14);
      expect({ five, back: was.z - now.z > 0.06, grins: pose.smile > 0.3 }).toEqual({ five, back: true, grins: true });
    }
    const slow = met("downLow", 0.35);
    // From its waist to beside its head, and very pleased with itself.
    expect(slow.was.y - slow.now.y).toBeGreaterThan(0.5);
    expect(met("downLow", 0.6).pose.blinkR).toBeGreaterThan(0.9);
  });

  test("the bust steps back for it, so that the hand is in the picture", () => {
    const outside = new Set<Five>();
    for (const who of BUDDY_WHO)
      for (const five of FIVES) {
        const e = standing(), b = BUILDS[who];
        const inPicture = (hands: boolean) => {
          const l = layoutFor(800, 800, fitFigure("bust", SHOTS.bust, soleY(b), hands)), { x, y } = handOf(e.pose, b), hand = 0.16 * l.unit;
          return l.x + x * l.unit + hand < 800 && l.y + y * l.unit - hand > 0 && l.y + y * l.unit + hand < 800;
        };
        e.perform(five);
        run(e, 1.5);
        expect({ who, five, all: inPicture(e.fives) }).toEqual({ who, five, all: true });
        if (!inPicture(false)) outside.add(five);
      }
    // From where the bust usually is, this would have been in vain.
    expect([...outside]).toContain("fistBump");
    for (const f of ["../buddy/BuddyView.tsx", "../buddy/embed.ts"]) expect(readFileSync(new URL(f, import.meta.url), "utf8")).toContain("?.hold?.both || engine.fives");
  });

  test("nobody there: it looks at its hand and takes it down", () => {
    const e = standing();
    e.perform("highFive");
    run(e, WAITS_S + 0.45);
    // Its eyes go to its hand, up on the right of the picture.
    expect([e.pose.eyeX > 0.5, e.pose.eyeY > 0.1]).toEqual([true, true]);
    run(e, GIVES_UP_S + 0.5);
    expect([e.fives, e.pose.armR < 0.4]).toEqual([false, true]);
  });

  test("each begins and ends with nothing asked of it, and holds nothing that isn't a number", () => {
    for (const five of FIVES) {
      for (const at of [fiving(five, 0, null), fiving(five, 5, AFTER_S), fiving(five, 15, null, GIVES_UP_S), fivingAlone(five, FIVE_S)]) expect(JSON.stringify(at)).toBe(JSON.stringify(noDelta()));
      const all: PoseDelta[] = [];
      for (let t = 0; t < FIVE_S; t += 0.05) all.push(fivingAlone(five, t), fiving(five, 3 + t, t), fiving(five, 9 + t, null, t));
      for (const d of all) for (const v of Object.values(d)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      expect(moveById(five).seconds).toBe(FIVE_S);
      expect(sampleMove(five, 1)).toEqual(fivingAlone(five, 1));
      // A clip or a sticker of one is short enough to send, and is on the list.
      expect(CLIP_ACTS).toContain(five);
      expect(FIVE_S).toBeLessThan(6);
    }
    expect([isFive("downLow"), isFive("hello")]).toEqual([true, false]);
  });

  test("with motion reduced it holds its hand still, and a fist is still seen from the side", () => {
    const spread = (calm: boolean) => {
      const e = standing({ calm } as Partial<BuddyEngine>);
      e.perform("highFive");
      run(e, 1.5);
      const zs: number[] = [];
      run(e, 3, () => zs.push(e.pose.armOnR));
      return Math.max(...zs) - Math.min(...zs);
    };
    expect(spread(true)).toBeLessThan(0.001);
    expect(spread(false)).toBeGreaterThan(0.004);
    const e = standing({ calm: true } as Partial<BuddyEngine>);
    e.perform("fistBump");
    run(e, 1.5);
    expect(e.pose.bodyTurn).toBeGreaterThan(0.4);
    // Round and round is still left out.
    const twirls = standing({ calm: true } as Partial<BuddyEngine>);
    twirls.perform("twirl");
    let most = 0;
    run(twirls, 2, (p) => (most = Math.max(most, Math.abs(p.bodyTurn))));
    expect(most).toBeLessThan(0.05);
  });
});

// ── In the engine ──────────────────────────────────────────────────────────────────────────────

describe("it waits for you", () => {
  const changes = (e: BuddyEngine) => {
    const seen: string[] = [];
    e.subscribe(() => seen.push(`${e.offers ?? "-"} ${e.fives}`));
    return seen;
  };

  test("asked for, it holds up its hand until the same is asked again", () => {
    for (const five of FIVES) {
      const e = standing(), seen = changes(e);
      e.perform(five);
      run(e, 5);
      expect([e.offers, e.fives]).toEqual([five, true]);
      // Something else on top of it doesn't take the hand away.
      e.perform("nod");
      run(e, 1);
      expect(e.offers).toBe(five);
      e.perform(five);
      expect(e.offers).toBeNull();
      run(e, AFTER_S + 0.2);
      expect([e.offers, e.fives]).toEqual([null, false]);
      // Whoever shows it hears of each: a hand up, met, and down.
      expect(seen.filter((s, i) => s !== seen[i - 1])).toEqual([`${five} true`, "- true", "- false"]);
    }
  });

  test("it gives up after a while, and the next one is a new one", () => {
    const e = standing();
    e.perform("highFive");
    run(e, WAITS_S - 0.1);
    expect(e.offers).toBe("highFive");
    run(e, 0.3);
    expect([e.offers, e.fives]).toEqual([null, true]);
    run(e, GIVES_UP_S);
    expect(e.fives).toBe(false);
    e.perform("highFive");
    run(e, 1);
    expect(e.offers).toBe("highFive");
  });

  test("in the middle of a row nobody is waited for; at the end of one you are", () => {
    const e = standing(), offered: (Five | null)[] = [];
    e.perform("fistBump", "hello", "highFive");
    run(e, 2, () => offered.push(e.offers));
    expect(offered.every((o) => o === null)).toBe(true);
    run(e, 5);
    expect(e.offers).toBe("highFive");
    // Met, it goes straight on.
    e.perform("highFive", "dance");
    let dances = Infinity;
    run(e, 3, (_, t) => e.isPlaying("dance") && (dances = Math.min(dances, t)));
    expect(dances).toBeLessThan(AFTER_S);
  });

  test("another move takes its hand, told to stop it is down at once, and by itself it is a clip", () => {
    const e = standing();
    e.perform("highFive");
    run(e, 1);
    e.still();
    run(e, 0.6);
    expect([e.offers, e.fives]).toEqual([null, false]);
    expect(byItself("highFive")).toEqual({ move: "highFive", seconds: FIVE_S });
    e.perform(byItself("highFive"));
    let asked = false;
    run(e, FIVE_S + 0.3, () => (asked ||= e.offers !== null));
    expect([asked, e.fives]).toEqual([false, false]);
  });

  test("it can do it sitting, with something in the other hand, and in its sleep it wakes up first", () => {
    const e = standing();
    e.perform("sit", "highFive");
    run(e, 3);
    expect([e.seated, e.offers]).toEqual(["floor", "highFive"]);
    expect(handOf(e.pose).y).toBeGreaterThan(0.3);
    const asleep = standing();
    asleep.nap(true);
    run(asleep, 1);
    asleep.perform("highFive");
    expect(asleep.asleep).toBe(false);
  });

  test("what takes both its hands is put away for it, and what is in one stays", () => {
    const at = (hand: string, fives: boolean) => {
      const style = styleFor("ray");
      return wearNow({ ...style, wear: { ...style.wear, hand }, sign: { ...style.sign, says: "Back in five", shows: "words" } } as never, { magic: "idle", asleep: false, around: NOTHING_AROUND, fives }).wear.hand;
    };
    expect(at(SIGN, false)).toBe(SIGN);
    expect(at(SIGN, true)).toBe(NO_WEAR);
    for (const { id, hold } of WEAR.filter((w) => w.slot === "hand" && !w.hold?.both)) expect({ id, both: !!hold?.both, hand: at(id, true) }).toEqual({ id, both: false, hand: id });
    // It holds things in its other hand.
    expect(HAND.grip).toBeGreaterThan(0);
  });
});

// ── In words ───────────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  const moves = (say: string) => movingAsked(say, [], () => 0)?.moves ?? null;

  test("however it is said", () => {
    const say: Record<Five, string[]> = {
      highFive: ["high five", "High five!", "high-five", "hi five", "high 5", "give me five", "gimme five", "give me a high five", "can I have a high five", "can we high five?", "let's high five", "up top", "up high", "another high five"],
      fistBump: ["fist bump", "fistbump", "give me a fist bump", "bump fists", "let's fist bump", "pound it", "give me some knuckles", "another fist bump"],
      downLow: ["down low"],
    };
    for (const [five, all] of Object.entries(say)) for (const s of all) expect({ s, moves: moves(s) }).toEqual({ s, moves: [five as Five] });
    for (const s of ["what is a high five", "five", "give me five minutes", "turn it down low", "who invented the high five", "remind me to high five Sam", "high five hundred"]) expect({ s, moves: moves(s) }).toEqual({ s, moves: null });
  });

  function talkWith(options: Partial<TalkOptions> = {}) {
    const engine = standing();
    const ports = { brains: ["lens", "claude"], speak: null, voices: [], listen: null, ask: async () => "From the brain." } as unknown as TalkPorts;
    const runner = new TalkRunner(engine, ports, { name: "Pip", brain: "claude", speak: false, voice: "", ...options } as TalkOptions);
    const said = async (text: string) => {
      runner.send(text);
      await settle();
      run(engine, 1);
      return { text: bubbleOf(runner.now())?.text ?? "", key: runner.now().offer?.label ?? null, offers: engine.offers };
    };
    return { engine, runner, said };
  }

  test("up top, down low, too slow: a whole game with nothing but the keys in its bubble", async () => {
    const { runner, said } = talkWith();
    expect(await said("high five")).toEqual({ text: "Up top.", key: "High five", offers: "highFive" });
    const press = async () => said((runner.now().offer as Offer).say);
    expect(await press()).toEqual({ text: "Nice one.", key: "Down low", offers: null });
    expect(await press()).toEqual({ text: "Down low.", key: "Down low", offers: "downLow" });
    expect(await press()).toEqual({ text: "Too slow.", key: "Up top", offers: null });
    expect(await press()).toEqual({ text: "Up top.", key: "High five", offers: "highFive" });
    expect(await said("fist bump")).toEqual({ text: "Right here.", key: "Fist bump", offers: "fistBump" });
    expect(await said("fist bump")).toEqual({ text: "Boom.", key: null, offers: null });
  });

  test("a yes is a hand too", async () => {
    const { said } = talkWith();
    await said("high five");
    expect((await said("yes")).text).toBe("Nice one.");
  });

  test("at the end of a row the key is there as well, and what comes after a hand that was met is said", async () => {
    const { said } = talkWith();
    expect(await said("nod, then high five")).toMatchObject({ key: "High five" });
    expect(await said("high five, then dance")).toMatchObject({ key: null });
  });

  test("a click on its hand is the key in its bubble; where the bubble is about something else, it stays", async () => {
    const { engine, runner, said } = talkWith();
    await said("high five");
    const sent: string[] = [], talk = { state: runner.now(), send: (s: string) => void sent.push(s) }, did: Playable[] = [];
    meet("highFive", { perform: (m) => void did.push(m) }, talk);
    expect([sent, did]).toEqual([["high five"], []]);
    meet("highFive", { perform: (m) => void did.push(m) }, { state: { offer: { say: "teach me Voice", line: "", label: "Next lesson" } }, send: (s) => void sent.push(s) });
    expect([sent.length, did]).toEqual([1, ["highFive"]]);
    meet("highFive", engine, { state: { offer: null }, send: (s) => void sent.push(s) });
    run(engine, 0.1);
    expect([sent.length, engine.offers, engine.fives]).toEqual([1, null, true]);
  });

  test("its lines are short and its keys say sentences it understands", () => {
    for (const five of FIVES) {
      const { up, key, met, next } = FIVE_SAYS[five];
      for (const line of [up, met]) expect({ line, ok: /^[A-Z][a-z ]+\.$/.test(line) && line.length < 20 }).toEqual({ line, ok: true });
      expect(moves(key.say)).toEqual([five]);
      if (next) expect(handUp(moves(next.say)!)).not.toBeNull();
    }
    expect([handUp(["hello", "highFive"]), handUp(["highFive", "hello"]), handUp([]), handUp([{ move: "highFive", seconds: 3 }])]).toEqual(["highFive", null, null, null]);
  });
});

// ── On screen ──────────────────────────────────────────────────────────────────────────────────

describe("what a view says about it", () => {
  const base = { asleep: false, magic: "idle", attention: "idle", level: "passive", reel: false, talk: "idle" } as const;

  test("the line over it and the hint under it name the hand and what to do", () => {
    const seen = FIVES.map((offers) => [statusOf({ ...base, offers }), hintFor({ reel: false, asleep: false, level: "passive", follow: true, talk: "idle", offers })]);
    expect(seen).toEqual([
      ["Holding up a hand for yours", "Click it to high five."],
      ["Holding out a fist for yours", "Click it to bump fists."],
      ["Holding out a hand for yours", "Click it, if you're quick enough."],
    ]);
    // In a talk the hint makes room, and Lens's own states go first.
    expect(hintFor({ reel: false, asleep: false, level: "passive", follow: true, talk: "speaking", offers: "highFive" })).toBe("");
    expect(statusOf({ ...base, talk: "speaking", offers: "highFive" })).toBe("Speaking");
  });

  test("a click anywhere on the picture is your hand, on the desktop too, where it doesn't open the talk box then", () => {
    const view = readFileSync("src/buddy/BuddyView.tsx", "utf8"), desk = readFileSync("src/surfaces/DeskBuddySurface.tsx", "utf8"), studio = readFileSync("src/buddy/studio/BuddyStudio.tsx", "utf8"), phone = readFileSync("src/buddy/embed.ts", "utf8");
    expect(view).toMatch(/const \{ offers \} = engine;\s*if \(offers\) \{\s*if \(onMeet\) onMeet\(offers\);\s*else engine\.perform\(offers\);\s*return;/);
    for (const page of [desk, studio]) expect(page).toContain("onMeet={(five) => meet(five, engine, talk)}");
    expect(desk).toContain("if (!engine.offers) toggle(!open);");
    expect(phone).toContain("if (offers) engine.perform(offers);");
  });

  test("the hands meet as soon as they are asked to: no picture shows one that is still waiting after that", () => {
    expect(MEETS_S).toBeGreaterThan(UP_S);
    const e = standing();
    e.perform("highFive");
    run(e, 1);
    e.perform("highFive");
    e.step(STEP);
    expect(e.offers).toBeNull();
  });
});
