import { describe, expect, test } from "bun:test";
import type { Tab } from "../browser/api";
import { cyclePick, cycleStart, cycleStep, reconcile, recentTabs, seedOrder, touch } from "../browser/tabOrder";

const tab = (id: string, lastActiveMs: number, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", url: `https://${id}.test/`, title: id, pinned: false, muted: false, audible: false, life: "live", lastActiveMs, order: 0, zoom: 1, scrollY: 0, ...o,
});

describe("last-used order", () => {
  test("starts from when each tab was last used, newest first", () => {
    expect(seedOrder([tab("a", 10), tab("b", 30), tab("c", 20)])).toEqual(["b", "c", "a"]);
  });
  test("archived tabs are left out", () => {
    expect(seedOrder([tab("a", 10), tab("b", 30, { archivedMs: 5 })])).toEqual(["a"]);
  });
  test("using a tab moves it to the front", () => {
    expect(touch(["a", "b", "c"], "c")).toEqual(["c", "a", "b"]);
    expect(touch(["a", "b"], "z")).toEqual(["z", "a", "b"]);
    expect(touch(["a", "b"], null)).toEqual(["a", "b"]);
  });
  test("closed tabs drop out and new tabs join after the known ones", () => {
    const tabs = [tab("a", 1), tab("c", 3), tab("d", 9), tab("e", 8)];
    expect(reconcile(["c", "b", "a", "c"], tabs)).toEqual(["c", "a", "d", "e"]);
  });
  test("Ctrl+Tab walks the active space only, the active tab first", () => {
    const tabs = [tab("a", 1), tab("b", 2), tab("x", 5, { spaceId: "s2" }), tab("c", 3)];
    expect(recentTabs(["b", "x", "c", "a"], tabs, "s1", "a").map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("Ctrl+Tab cycling", () => {
  const ids = ["now", "before", "older", "oldest"];
  test("a quick press goes to the tab used before this one", () => {
    const c = cycleStart(ids, 1)!;
    expect(c.shown).toBe(false);
    expect(cyclePick(c)).toBe("before");
  });
  test("two quick runs toggle the last two tabs", () => {
    const first = cyclePick(cycleStart(ids, 1));
    const after = touch(ids, first);
    expect(cyclePick(cycleStart(after, 1))).toBe("now");
  });
  test("pressing Tab again while Ctrl is held shows the list and steps on", () => {
    let c = cycleStart(ids, 1)!;
    c = cycleStep(c, 1);
    expect(c.shown).toBe(true);
    expect(cyclePick(c)).toBe("older");
    c = cycleStep(cycleStep(c, 1), 1);
    expect(cyclePick(c)).toBe(null); // wrapped back round to where it started
  });
  test("Ctrl+Shift+Tab goes the other way", () => {
    const c = cycleStart(ids, -1)!;
    expect(cyclePick(c)).toBe("oldest");
    expect(cyclePick(cycleStep(c, -1))).toBe("older");
  });
  test("one tab has nothing to cycle", () => {
    expect(cycleStart(["only"], 1)).toBe(null);
    expect(cyclePick(null)).toBe(null);
  });
  test("the list stays fixed while Ctrl is held", () => {
    const c = cycleStart(ids, 1)!;
    ids.reverse();
    expect(c.ids).toEqual(["now", "before", "older", "oldest"]);
    ids.reverse();
  });
});
