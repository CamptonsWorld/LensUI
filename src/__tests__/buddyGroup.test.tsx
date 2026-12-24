// Lens Buddy: a picture, and a picture or a clip of everyone who is kept (src/buddy/group.ts, clip.ts,
// the panel ClipMaker.tsx).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CLIP_ACTS, CLIP_FIRST, CLIP_SIZE, MELT, Take, clipFrame, groupSpots, pictureSize, shutsAnEye, stillFrame, type ClipAct, type ClipAsk, type ClipShape, type ClipWish } from "../buddy/clip";
import { standing, type Hands } from "../buddy/group";
import { J, bodyRig } from "../buddy/render/body";
import { HEAD_Y, layoutFor } from "../buddy/render/layout";
import { buildFor } from "../buddy/render/shape";
import { SAVED_MAX, defaultSettings, type BuddySettings, type SavedBuddy } from "../buddy/store";
import { ClipMaker } from "../buddy/studio/ClipMaker";
import { ShareTab } from "../buddy/studio/ShareTab";
import { CLIP_COPY, actLabel, clipFileName, clipName, pictureLine } from "../buddy/studio/model";
import { styleFor } from "../buddy/style";
import { bubbleOf } from "../buddy/talk/machine";
import type { TalkPorts } from "../buddy/talk/ports";
import { clipAsked, clipLineFor } from "../buddy/talk/quick";
import { TalkRunner, type TalkOptions } from "../buddy/talk/runner";
import { TEMPER_FEEL } from "../buddy/temper";
import { BUDDY_TEMPERS } from "../buddy/types";

const SHAPES = Object.keys(CLIP_SIZE) as ClipShape[];
/** The one that is out and all that can be kept. */
const MOST = 1 + SAVED_MAX;
const one = (i: number, wear = {}) => {
  const style = styleFor(i % 3 === 1 ? "iris" : "ray");
  return { style: { ...style, wear: { ...style.wear, ...wear } }, temper: BUDDY_TEMPERS[i % BUDDY_TEMPERS.length] };
};
const ask = (n: number, over: Partial<ClipAsk> = {}): ClipAsk => ({
  ...one(0), others: Array.from({ length: n - 1 }, (_, i) => one(i + 1)), act: "hello", behind: "dark", accent: [0.49, 0.55, 1], ...over,
});

// ── Where everyone stands ──────────────────────────────────────────────────────────────────────

describe("where everyone stands", () => {
  const POSES: Record<string, Hands | undefined> = { hanging: undefined, waving: { aside: 0.74, over: -0.05 }, raised: { aside: 0.45, over: 0.25 }, wide: { aside: 0.95, over: 0.1 } };
  const each = (go: (where: string, all: ReturnType<typeof standing>, n: number) => void) => {
    for (const [pose, hands] of Object.entries(POSES)) {
      for (const shape of SHAPES) for (let n = 1; n <= MOST; n++) go(`${n} ${pose} in a ${shape} one`, standing(n, ...CLIP_SIZE[shape], hands), n);
    }
  };

  test("the one that is out is in the middle of the front, and everyone else has a place", () => {
    each((where, all, n) => {
      expect({ where, n: all.length }).toEqual({ where, n });
      expect({ where, places: new Set(all.map((s) => `${s.x.toFixed(3)} ${s.up.toFixed(3)}`)).size }).toEqual({ where, places: n });
      const front = all.filter((s) => s.row === 0), xs = all.map((s) => s.x), middle = (Math.min(...xs) + Math.max(...xs)) / 2;
      expect(all[0].row).toBe(0);
      expect({ where, middle: front.every((s) => Math.abs(s.x - middle) >= Math.abs(all[0].x - middle) - 1e-9) }).toEqual({ where, middle: true });
      // They are drawn from the last to the first, so nobody further back may come before anyone nearer.
      expect({ where, order: all.every((s, i) => !i || s.row >= all[i - 1].row) }).toEqual({ where, order: true });
    });
  });

  test("side by side with room for their arms, and never right behind the one in front", () => {
    each((where, all) => {
      for (const a of all) {
        for (const b of all) {
          if (a === b) continue;
          if (a.row === b.row) expect({ where, room: Math.abs(a.x - b.x) >= 0.84 - 1e-9 }).toEqual({ where, room: true });
          if (b.row === a.row + 1) expect({ where, gap: Math.abs(a.x - b.x) > 0.4 }).toEqual({ where, gap: true });
        }
      }
    });
  });

  test("further back is further up and a little smaller", () => {
    each((where, all) => {
      const rows = [...new Set(all.map((s) => s.row))].map((r) => all.find((s) => s.row === r)!);
      rows.slice(1).forEach((s, i) => {
        expect({ where, up: s.up - rows[i].up >= 0.42 - 1e-9 && s.up - rows[i].up <= 1 + 1e-9 }).toEqual({ where, up: true });
        expect(s.k).toBeLessThan(rows[i].k);
      });
    });
  });

  test("more rows in a tall picture and fewer in a wide one, and two stand side by side in any", () => {
    const rows = (n: number, shape: ClipShape) => 1 + Math.max(...standing(n, ...CLIP_SIZE[shape]).map((s) => s.row));
    for (const shape of SHAPES) expect(rows(2, shape)).toBe(1);
    for (let n = 3; n <= MOST; n++) {
      expect(rows(n, "tall")).toBeGreaterThanOrEqual(rows(n, "square"));
      expect(rows(n, "square")).toBeGreaterThanOrEqual(rows(n, "wide"));
    }
    expect(rows(MOST, "tall")).toBeGreaterThan(rows(MOST, "wide"));
  });
});

// ── The take ───────────────────────────────────────────────────────────────────────────────────

describe("a take with others in it", () => {
  test("lasts as long as the slowest of them, and goes round without a jump for each", () => {
    for (const act of CLIP_ACTS) {
      const take = new Take(ask(5, { act }));
      expect(take.others.length).toBe(4);
      for (const other of take.others) expect(other.frames).toBe(take.frames);
      take.seek(0);
      const first = [take, ...take.others].map((t) => ({ ...t.cast[0].pose }));
      take.seek(take.frames - MELT - 1);
      [take, ...take.others].forEach((t, i) => {
        expect(t.cast.length).toBe(1);
        expect(Math.abs(t.cast[0].pose.armR - first[i].armR)).toBeLessThan(0.12);
      });
      take.seek(take.frames - 1);
      [take, ...take.others].forEach((t, i) => {
        const [ends, begins] = t.cast;
        expect(ends.share + begins.share).toBeCloseTo(1, 6);
        expect(Math.abs(begins.pose.armR - first[i].armR)).toBeLessThan(0.06);
      });
    }
  });

  test("the move goes through them one after another", () => {
    const calm = { ...one(0), temper: "calm" as const };
    const take = new Take({ ...ask(1), ...calm, others: [calm, calm, calm] });
    const raised = [take, ...take.others].map(() => -1);
    for (let i = 0; i < take.frames; i++) {
      take.seek(i);
      [take, ...take.others].forEach((t, k) => void (raised[k] < 0 && Math.abs(t.cast[0].pose.armR) > 0.5 && (raised[k] = i)));
    }
    expect(raised[0]).toBeGreaterThan(0);
    raised.slice(1).forEach((at, i) => expect(at).toBeGreaterThan(raised[i]));
  });

  test("one Buddy alone is what it was: the same take with nobody in the list", () => {
    const alone = new Take({ ...ask(1), others: undefined }), empty = new Take(ask(1));
    alone.seek(50);
    empty.seek(50);
    expect(empty.cast[0].pose).toEqual(alone.cast[0].pose);
    expect(empty.reach).toEqual(alone.reach);
  });
});

// ── The picture ────────────────────────────────────────────────────────────────────────────────

/** Where a picture has everyone's face, hands and outermost edges, in px, and how large each is. */
function inPicture(take: Take, shape: ClipShape) {
  const [w, h] = CLIP_SIZE[shape];
  const everyone = [take, ...take.others];
  const spots = everyone.length > 1 ? groupSpots(take, w, h) : [{ x: 0, y: 0, w, h, frame: clipFrame(take, w, h) }];
  return everyone.map((t, i) => {
    const s = spots[i], l = layoutFor(s.w, s.h, s.frame);
    const { joints } = bodyRig(t.cast[0].pose, buildFor(t.ask.style.who, t.ask.style.shape));
    const at = (x: number, y: number) => ({ x: s.x + l.x + x * l.unit, y: s.y + l.y + y * l.unit });
    return {
      unit: l.unit, face: at(0, HEAD_Y), hands: [J.handL, J.handR].map((j) => at(joints[j * 2], joints[j * 2 + 1])),
      from: at(t.reach.x0, t.reach.y0), to: at(t.reach.x1, t.reach.y1), spot: s,
    };
  });
}

describe("a picture", () => {
  test("is taken at the best moment of the move, with everyone's eyes open", () => {
    for (const act of CLIP_ACTS) {
      const take = new Take(ask(MOST, { act }));
      take.pose();
      for (const t of [take, ...take.others]) {
        const { pose } = t.cast[0];
        expect(t.cast.length).toBe(1);
        // A sleepy one's lids always hang low, who bows looks down, and some moves are made with the eyes shut.
        const open = shutsAnEye(act) ? 1 : TEMPER_FEEL[t.ask.temper].lids + 0.2;
        expect({ act, shut: Math.max(pose.blinkL, pose.blinkR) > open }).toEqual({ act, shut: false });
      }
    }
    // A wave has its hand up, a jump is off the ground, a cheer has both arms over its head.
    const at = (act: ClipAct) => {
      const take = new Take(ask(1, { act }));
      take.pose();
      return take;
    };
    expect(at("jump").cast[0].pose.hop).toBeGreaterThan(0.05);
    expect(at("hello").reach.hands).toBeLessThan(0);
    expect(at("cheer").reach.hands).toBeLessThan(-0.4);
    expect(stillFrame({ act: "round", temper: "calm" })).toBe(0);
    // An eye that a move shuts is what the picture is of. A blink is waited for.
    for (const temper of BUDDY_TEMPERS) {
      const wink = new Take({ ...ask(1, { act: "winkRight" }), temper });
      wink.pose();
      expect({ temper, shut: wink.cast[0].pose.blinkR > 0.9 }).toEqual({ temper, shut: true });
    }
    expect(CLIP_ACTS.filter(shutsAnEye)).toEqual(["thumbsUp", "dab", "bow", "hug", "facepalm", "winkRight", "yawn", "sulk", "airGuitar", "balance", "float"]);
  });

  test("comes closer than a clip does, which has to leave room for the whole move", () => {
    for (const act of ["cheer", "hello", "jump"] as const) {
      for (const n of [1, 5]) {
        const clip = new Take(ask(n, { act })), still = new Take(ask(n, { act }));
        still.pose();
        for (const shape of SHAPES) expect(inPicture(still, shape)[0].unit).toBeGreaterThanOrEqual(inPicture(clip, shape)[0].unit * 0.999);
      }
    }
  });

  test("everything everyone reaches is in it, in every shape, with words and without", () => {
    const hats = [{ head: "wizard" }, { hand: "balloon" }, { hand: "umbrella", head: "tophat" }, {}];
    for (const [i, act] of CLIP_ACTS.entries()) {
      // All of them for the first ones, and each of the others for one number of them.
      for (const n of i < CLIP_FIRST ? [2, 5, MOST] : [[2, 5, MOST][i % 3]]) {
        for (const words of i < CLIP_FIRST ? [undefined, "Happy birthday, Sam"] : [i % 2 ? "Happy birthday, Sam" : undefined]) {
          const take = new Take({ ...ask(n, { act, words }), others: Array.from({ length: n - 1 }, (_, i) => one(i + 1, hats[i % 4])) });
          for (const held of [false, true]) {
            if (held) take.pose();
            for (const shape of SHAPES) {
              const [w, h] = CLIP_SIZE[shape], where = { act, n, words, held, shape };
              for (const p of inPicture(take, shape)) {
                expect({ ...where, top: p.from.y >= h * (words ? 0.2 : 0.07) - 2 }).toEqual({ ...where, top: true });
                expect({ ...where, in: p.from.x >= 0 && p.to.x <= w && p.to.y <= h * 0.94 }).toEqual({ ...where, in: true });
                // Its own part of the picture holds all of it, and the light round it.
                expect({ ...where, whole: p.from.x > p.spot.x && p.to.x < p.spot.x + p.spot.w && p.from.y > p.spot.y && p.to.y < p.spot.y + p.spot.h }).toEqual({ ...where, whole: true });
              }
            }
          }
        }
      }
    }
  }, 20_000);

  test("every face can be seen: no hand and no head is in front of one", () => {
    const posed = (n: number, act: ClipAct) => {
      const take = new Take(ask(n, { act }));
      take.pose();
      return take;
    };
    const covered = (take: Take, shape: ClipShape, near = 1) => {
      const all = inPicture(take, shape);
      return all.some((back, j) =>
        all.slice(0, j).some((front) =>
          [...front.hands, front.face].some(({ x, y }) => Math.abs(x - back.face.x) < 0.2 * near * back.unit && Math.abs(y - back.face.y) < 0.24 * near * back.unit),
        ),
      );
    };
    // Posing them is what takes long, and is the same in every shape of picture. The first ones in every number, the others in two.
    for (const [i, act] of CLIP_ACTS.entries())
      for (let n = 2; n <= MOST; n++) {
        if (i >= CLIP_FIRST && n !== MOST && n !== 2 + (i % (MOST - 2))) continue;
        const take = posed(n, act);
        for (const shape of SHAPES) expect({ act, shape, n, covered: covered(take, shape) }).toEqual({ act, shape, n, covered: false });
      }
    // The check itself notices: with faces twice as large, some would be.
    expect(covered(posed(5, "cheer"), "square", 2.4)).toBe(true);
  }, 20_000);

  test("is twice the size of a clip each way", () => {
    for (const shape of SHAPES) expect(pictureSize(shape)).toEqual([CLIP_SIZE[shape][0] * 2, CLIP_SIZE[shape][1] * 2]);
  });
});

// ── The panel ──────────────────────────────────────────────────────────────────────────────────

const kept = (...names: string[]): SavedBuddy[] => names.map((name, i) => ({ id: `k${i}`, name, style: styleFor(i % 2 ? "iris" : "ray"), voice: "", brain: "lens", temper: "playful" }));
const GROUP: ClipWish = { kind: "picture", act: null, everyone: true };

describe("the panel", () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, "document");
  beforeAll(() => void Object.defineProperty(globalThis, "document", { value: { documentElement: { dataset: { scheme: "dark" } } }, configurable: true }));
  afterAll(() => {
    if (had) Object.defineProperty(globalThis, "document", had);
    else Reflect.deleteProperty(globalThis, "document");
  });
  const maker = (others: SavedBuddy[], asked: ClipWish | null = null) =>
    renderToStaticMarkup(<ClipMaker name="Pip" style={styleFor("ray")} temper="calm" others={others} asked={asked} onBack={() => undefined} />);
  const share = (saved: SavedBuddy[], over: Partial<BuddySettings> = {}) =>
    renderToStaticMarkup(<ShareTab settings={{ ...defaultSettings(), name: "Pip", saved, ...over }} onSettings={() => undefined} />);
  const pressed = (html: string) => [...html.matchAll(/aria-label="([^"]+)" aria-pressed="(true|false)"/g)].map((m) => [m[1], m[2] === "true"]);

  test("asks who is in it only where there is someone else", () => {
    expect(maker([])).not.toContain(CLIP_COPY.who);
    const html = maker(kept("Nova", "Mochi"));
    expect(html).toContain(CLIP_COPY.who);
    expect(pressed(html)).toEqual([["Nova", false], ["Mochi", false]]);
    expect(html).toContain(`>${CLIP_COPY.everyone}</button>`);
    expect(html).toContain('aria-label="Pip: Wave hello"');
    expect(html).toContain(CLIP_COPY.act(false));
    expect(html).not.toContain(" title=");
  });

  test("a group picture opens with everyone in it, and says who they are", () => {
    const html = maker(kept("Nova", "Mochi"), GROUP);
    expect(pressed(html)).toEqual([["Nova", true], ["Mochi", true]]);
    expect(html).toContain(">Only Pip</button>");
    expect(html).toContain('aria-label="Pip, Nova and Mochi: Wave hello"');
    expect(html).toContain(`>${CLIP_COPY.make.picture}</h2>`);
    expect(html).toContain(`>${CLIP_COPY.save}</button>`);
    // A picture goes on the clipboard from the page itself, so there is always a key for it, and it can have nothing behind it.
    expect(html).toContain(`>${CLIP_COPY.copy}</button>`);
    expect(html).toContain('data-choice="none"');
    expect(html).toContain(CLIP_COPY.act(true));
    expect(html).toContain("2160 × 2160");
    // Once round shows it from every side in a clip. A picture has one side.
    expect(html).toContain("Stand still");
    expect(html).not.toContain("Turn round");
  });

  test("the Share panel has a key for it once another one is kept", () => {
    expect(share([])).not.toContain(CLIP_COPY.group);
    expect(share(kept("Nova"))).toContain(CLIP_COPY.group);
    // The one that is out, kept as it is, is not another one.
    expect(share(kept("pip"))).not.toContain(CLIP_COPY.group);
    expect(share(kept("Pip", "Nova"))).toContain(CLIP_COPY.group);
  });

  test("its words", () => {
    expect(clipName(["Pip"], "hello")).toBe("Pip: Wave hello");
    expect(clipName(["Pip", "Nova"], "round", true)).toBe("Pip and Nova: Stand still");
    expect(clipFileName("Pip", "cheer", { kind: "picture", others: true })).toBe("pip-and-friends-cheer.png");
    expect(clipFileName("Pip", "round", { kind: "picture" })).toBe("pip-stand-still.png");
    expect(clipFileName("Pip", "round", { others: true })).toBe("pip-and-friends-turn-round.mp4");
    expect(pictureLine([2160, 3840], "dance")).toBe("2160 × 3840, at the best moment of the move.");
    expect(pictureLine([2160, 3840], "round")).toBe("2160 × 3840.");
    expect(new Set(CLIP_ACTS.map((a) => actLabel(a, true))).size).toBe(CLIP_ACTS.length);
    const said = [CLIP_COPY.who, CLIP_COPY.group, CLIP_COPY.only("Pip"), CLIP_COPY.failed.picture, CLIP_COPY.make.picture, ...[true, false].flatMap((m) => [CLIP_COPY.act(m), CLIP_COPY.behind(m)])].join(" ");
    expect(said).not.toMatch(/[!—]|\b(please|simply|just|oops|seamless|companion|assistant|helper|powerful|magical|smart)\b/i);
  });
});

// ── In words ───────────────────────────────────────────────────────────────────────────────────

describe("asked for in words", () => {
  test("a picture of it, a picture of everyone, a clip of everyone", () => {
    for (const [say, act, picture, everyone] of [
      ["take a group picture", null, true, true], ["Group photo!", null, true, true], ["can you take a group photo of you all jumping", "jump", true, true],
      ["take a picture of everyone", null, true, true], ["make a photo of all of you cheering", "cheer", true, true], ["take a picture of you and your friends", null, true, true],
      ["take a photo of all my buddies", null, true, true], ["take a group selfie", null, true, true], ["take a selfie with everyone", null, true, true],
      ["take a selfie", null, true, false], ["take a picture of yourself", null, true, false], ["save a picture of you waving", "hello", true, false],
      ["make a group clip", null, false, true], ["make a clip of all of you dancing", "dance", false, true], ["make a clip of everyone taking a bow", "bow", false, true],
      ["film yourselves dancing", "dance", false, true], ["make a video of you all clapping", "clap", false, true], ["make a group video of you", null, false, true],
    ] as const) expect({ say, got: clipAsked(say) }).toEqual({ say, got: { kind: picture ? "picture" : "clip", act, everyone } });
  });

  test("a picture of anything else is not for it", () => {
    for (const say of ["take a picture", "take a photo", "take a picture of my screen", "take a picture of my friends", "draw a picture of you", "make a picture of a cat", "take a selfie with me", "show me a group picture", "join a group", "make a group", "make a group chat", "photo", "record everyone"]) {
      expect({ say, got: clipAsked(say) }).toEqual({ say, got: null });
    }
  });

  test("it says who will be in it, and where the panel is on the desktop", async () => {
    const ports: TalkPorts = { brains: ["lens"], ask: () => Promise.reject(new Error("Nothing should be asked.")), speak: null, voices: [], listen: null };
    const opened: ClipWish[] = [];
    const say = async (text: string, saved: SavedBuddy[], over: Partial<TalkOptions>) => {
      const runner = new TalkRunner({ setTalk: () => undefined, word: () => undefined }, ports, {
        name: "Pip", brain: "lens", speak: false, voice: "", dress: { now: styleFor("ray"), saved, change: () => undefined }, ...over,
      });
      runner.send(text);
      for (let i = 0; i < 30; i++) await Promise.resolve();
      return bubbleOf(runner.now())?.text;
    };
    const clip = (wish: ClipWish) => void opened.push(wish);
    expect(await say("take a group picture", kept("Pip", "Nova"), { clip })).toBe("Here we all are. Pick what's behind us, then save it.");
    expect(await say("take a group picture", kept("Pip"), { clip })).toBe("It's only me so far. Keep another Buddy, and we'll both be in it.");
    expect(opened).toEqual([GROUP, GROUP]);
    expect(await say("take a group picture", kept("Nova"), {})).toContain("Your Buddies and sharing › Group picture.");
    expect(await say("take a picture of yourself", [], {})).toContain("Your Buddies and sharing › Save a picture.");
    for (const kind of ["clip", "picture", "sticker"] as const) {
      for (const everyone of [true, false]) {
        for (const others of [true, false]) for (const here of [true, false]) expect(clipLineFor({ kind, act: null, everyone }, others, here)).not.toMatch(/[!—]|\b(please|just|simply)\b/i);
      }
    }
  });
});
