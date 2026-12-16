// Lens Buddy on the desktop (tools/parity/buddy/desk.tsx): the mock-up's script is in order, names
// real moves and things to wear, and talks only in Lens's own sample lines.
import { describe, expect, test } from "bun:test";
import { MOVES } from "../buddy/moves";
import { stockReply } from "../buddy/talk/samples";
import { WEAR, wearById } from "../buddy/wear";
import { DESK, DESK_SECONDS, deskCuesBetween, deskShownAt, deskWearAt } from "../../tools/parity/buddy/desk/script";

const slotOf = (id: string) => wearById(id)?.slot ?? null;

describe("the desktop mock-up's script", () => {
  test("cues are in order and inside the run", () => {
    for (let i = 1; i < DESK.length; i++) expect(DESK[i].at).toBeGreaterThanOrEqual(DESK[i - 1].at);
    expect(DESK[DESK.length - 1].at).toBeLessThan(DESK_SECONDS);
  });
  test("every move and thing to wear is real", () => {
    const moves = new Set(MOVES.map((m) => m.id));
    const wear = new Set(WEAR.map((w) => w.id));
    for (const c of DESK) {
      if (c.move) expect(moves.has(c.move)).toBe(true);
      for (const id of c.on ?? []) if (!id.startsWith("-") && id !== "auto") expect(wear.has(id)).toBe(true);
    }
  });
  test("talks are Lens's sample lines, never written answers", () => {
    for (const c of DESK) if (c.talk) expect(c.talk.reply).toBe(stockReply(c.talk.heard, "Buddy"));
  });
  test("what shows and what it wears follow the cues", () => {
    expect(deskShownAt(12).music).toBe(true);
    expect(deskShownAt(19).toast).toBe(true);
    expect(deskShownAt(31).approval).toBe(true);
    expect(deskShownAt(66).approval).toBe(false);
    expect(deskWearAt(12, slotOf).head).toBe("headphones");
    expect(deskWearAt(30, slotOf).head).toBe("tophat");
    expect(deskWearAt(50, slotOf).hand).toBe("mug");
    expect(deskCuesBetween(-1, DESK_SECONDS).length).toBe(DESK.length);
  });
  test("each scene names the plan's features it shows", () => {
    for (const c of DESK) if (c.caption) expect(c.features?.length ?? 0).toBeGreaterThan(0);
  });
});
