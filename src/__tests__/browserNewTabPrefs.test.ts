// The Lens Browser new tab page made yours: sections, order, Clock and Note (docs/plans/browser-layouts.md).
import { describe, expect, test } from "bun:test";
import { clockSuffix, clockText, DEFAULT_NEWTAB, DEFAULT_ORDER, greeting, handAngles, moveSection, newTabOf, toggleSection, weatherEmoji } from "../browser/newTabPrefs";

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

describe("clock face and weather (2026-12-05)", () => {
  test("defaults: face and weather on, note on the plain Obsidian panel", () => {
    const n = newTabOf({});
    expect(n.clockFace).toBe(true);
    expect(n.clockWeather).toBe(true);
    expect(n.noteTint).toBe("plain");
  });
  test("weather emoji by code, night for clear skies after dark", () => {
    expect(weatherEmoji(0, 12)).toBe("☀️");
    expect(weatherEmoji(0, 22)).toBe("🌙");
    expect(weatherEmoji(63, 12)).toBe("🌧️");
    expect(weatherEmoji(96, 3)).toBe("⛈️");
  });
  test("hands: 3:30 puts the hour hand between 3 and 4", () => {
    const a = handAngles(new Date(2026, 0, 1, 15, 30, 0));
    expect(a.h).toBe(105);
    expect(a.m).toBe(180);
  });
});
