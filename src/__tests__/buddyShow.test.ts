// Lens Buddy: the show (tools/parity/buddy/show.tsx), the scripted full-screen run recorded for
// videos and clips. Every cue must be something the studio can do, in order, inside the show, and
// the talk must be one of Lens's own sample lines, never a written answer passed off as a live AI's.
import { describe, expect, test } from "bun:test";
import { HELD_MATERIALS, SHOWN_LOOKS, SHOWN_MATERIALS, lookById } from "../buddy/looks";
import { rollStyle } from "../buddy/share";
import { seeded } from "../buddy/spring";
import { MOVES } from "../buddy/moves";
import { stockReply } from "../buddy/talk/samples";
import { styleFor } from "../buddy/style";
import { BUDDY_SHOTS } from "../buddy/types";
import { wearById } from "../buddy/wear";
import { SHOW, SHOW_SECONDS, dressed, showCuesBetween, talkAt, talkSeconds } from "../../tools/parity/buddy/show/script";

const looks = (id: string) => lookById(id);
const slotOf = (id: string) => wearById(id)?.slot ?? null;

describe("the show", () => {
  test("cues run in order, inside the show", () => {
    for (let i = 1; i < SHOW.length; i++) expect(SHOW[i].at).toBeGreaterThanOrEqual(SHOW[i - 1].at);
    expect(SHOW[0].at).toBe(0);
    expect(SHOW[SHOW.length - 1].at).toBeLessThan(SHOW_SECONDS);
  });

  test("every cue is something the studio has", () => {
    const moves = new Set(MOVES.map((m) => m.id));
    for (const cue of SHOW) {
      if (cue.move) expect(moves.has(cue.move)).toBe(true);
      if (cue.look) expect(lookById(cue.look)).not.toBeNull();
      if (cue.shot) expect(BUDDY_SHOTS).toContain(cue.shot);
      for (const id of cue.on ?? []) {
        if (id.startsWith("-") || id === "auto") continue;
        expect(wearById(id)).not.toBeNull();
      }
    }
  });

  test("a talk is a sample line, and ends before the next talk or the end", () => {
    const talks = SHOW.filter((c) => c.talk);
    expect(talks.length).toBeGreaterThan(0);
    talks.forEach((cue, i) => {
      expect(cue.talk!.reply).toBe(stockReply(cue.talk!.heard, "Buddy"));
      const end = cue.at + talkSeconds(cue.talk!);
      expect(end).toBeLessThan(talks[i + 1]?.at ?? SHOW_SECONDS);
    });
  });

  test("a talk listens, thinks, says each word, then lets go", () => {
    const talk = SHOW.find((c) => c.talk)!.talk!;
    expect(talkAt(talk, 0.1).phase).toBe("listening");
    expect(talkAt(talk, 2).phase).toBe("thinking");
    const mid = talkAt(talk, 4);
    expect(mid.phase).toBe("speaking");
    expect(mid.said).toBeGreaterThan(0);
    expect(mid.said).toBeLessThan(mid.words);
    expect(talkAt(talk, talkSeconds(talk) + 0.1).said).toBe(-1);
  });

  test("cues between two times are the ones after the first, up to the second", () => {
    const all = showCuesBetween(-1, SHOW_SECONDS);
    expect(all.length).toBe(SHOW.length);
    const some = showCuesBetween(5, 10);
    expect(some.every((c) => c.at > 5 && c.at <= 10)).toBe(true);
  });

  test("dressing puts on, takes off and follows Lens", () => {
    let style = styleFor("ray");
    style = dressed(style, { at: 0, look: "gilded", on: ["crown", "mug"] }, looks, slotOf);
    expect(style.material).toBe("chrome");
    expect(style.wear.head).toBe("crown");
    expect(style.wear.hand).toBe("mug");
    style = dressed(style, { at: 1, on: ["-head", "auto"] }, looks, slotOf);
    expect(style.wear.head).toBe("none");
    expect(style.wear.hand).toBe("auto");
    // The style it came from is left as it was.
    expect(styleFor("ray").wear.head).toBe("none");
  });

  test("the whole show, dressed up to the end, is a style Lens can read", () => {
    let style = styleFor("ray");
    for (const cue of SHOW) style = dressed(style, cue, looks, slotOf);
    expect(style.wear.head).toBe("crown");
    expect(style.wear.back).toBe("cape");
  });
});

describe("held looks", () => {
  test("clay is held back from the pickers, Surprise me and the show until it is fixed", () => {
    expect(HELD_MATERIALS).toContain("clay");
    expect(SHOWN_MATERIALS).not.toContain("clay");
    expect(SHOWN_LOOKS.some((l) => HELD_MATERIALS.includes(l.material))).toBe(false);
    expect(SHOWN_LOOKS.map((l) => l.id)).toContain("nebula");
    expect(SHOWN_LOOKS.map((l) => l.id)).toContain("hologram");
    const rand = seeded(11);
    for (let i = 0; i < 300; i++) expect(HELD_MATERIALS).not.toContain(rollStyle(rand).material);
    for (const cue of SHOW) if (cue.look) expect(HELD_MATERIALS).not.toContain(lookById(cue.look)!.material);
  });
});
