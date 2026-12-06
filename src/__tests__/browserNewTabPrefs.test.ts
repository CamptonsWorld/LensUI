// The Lens Browser new tab page made yours: sections, order, Clock and Note (docs/plans/browser-layouts.md).
import { describe, expect, test } from "bun:test";
import { clockSuffix, clockText, DEFAULT_NEWTAB, DEFAULT_ORDER, greeting, moveSection, newTabOf, toggleSection } from "../browser/newTabPrefs";

describe("new tab prefs", () => {
  test("missing settings show every section in the usual order", () => {
    expect(newTabOf(null)).toEqual(DEFAULT_NEWTAB);
    expect(newTabOf({}).order).toEqual(DEFAULT_ORDER);
  });

  test("the older Widgets switch still hides the Dashboard widgets", () => {
    expect(newTabOf({ newtabWidgets: false }).order).not.toContain("widgets");
  });

  test("unknown and repeated sections are dropped; numbers clamp", () => {
    const n = newTabOf({ newtab: { order: ["clock", "clock", "bogus" as never, "used"], tiles: 99, markSize: 1, width: "huge" as never } });
    expect(n.order).toEqual(["clock", "used"]);
    expect(n.tiles).toBe(16);
    expect(n.markSize).toBe(48);
    expect(n.width).toBe("medium");
  });

  test("a section shown again goes back to its usual place", () => {
    const off = toggleSection(DEFAULT_ORDER, "note", false);
    expect(off).not.toContain("note");
    expect(toggleSection(off, "note", true)).toEqual(DEFAULT_ORDER);
    expect(toggleSection(["used"], "mark", true)).toEqual(["mark", "used"]);
  });

  test("moving stops at the ends", () => {
    expect(moveSection(["a", "b", "c"] as never, "a" as never, -1)).toEqual(["a", "b", "c"]);
    expect(moveSection(["mark", "search"], "search", -1)).toEqual(["search", "mark"]);
  });

  test("clock text and greeting", () => {
    const d = new Date(2026, 11, 6, 21, 5, 9);
    expect(clockText(d, false, false)).toBe("9:05");
    expect(clockText(d, true, true)).toBe("21:05:09");
    expect(clockSuffix(d, false)).toBe("PM");
    expect(clockSuffix(d, true)).toBe("");
    expect([greeting(3), greeting(9), greeting(14), greeting(20)]).toEqual(["Good night", "Good morning", "Good afternoon", "Good evening"]);
  });
});
