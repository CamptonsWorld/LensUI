import { describe, expect, test } from "bun:test";
import { canJoin, clampRatio, dropSide, moveAfter, pairFor, pairOnRow, paneRows, partnerOf, placeAfter, rowZone, tabAfter, tilePlace, tileStep, keepPairsTogether, ratioAt, ratioKey, splitOf, splitRects, SPLIT_GAP, SPLIT_MAX, SPLIT_MIN } from "../browser/split";
import { addIcons, clearIcons, iconFor, rawHost } from "../browser/icons";
import type { BrowserState } from "../browser/api";

const state = (splits: BrowserState["splits"]) => ({ splits } as unknown as BrowserState);

describe("split view model", () => {
  test("rects mirror the core: whole pixels, a gap, the right edge reaches the end", () => {
    for (const [w, r] of [[900, 0.5], [1001, 0.33], [733.5, 0.8], [300, 0.2], [1440, 0.61]] as const) {
      const [a, b] = splitRects({ x: 264, y: 52, w, h: 700 }, r);
      expect(a.x).toBe(264);
      expect(Number.isInteger(a.w)).toBe(true);
      expect(b.x).toBeGreaterThanOrEqual(a.x + a.w + SPLIT_GAP - 0.5);
      expect(Math.abs(b.x + b.w - (264 + w))).toBeLessThan(1);
    }
  });
  test("ratios are clamped and NaN centres", () => {
    expect(clampRatio(0)).toBe(SPLIT_MIN);
    expect(clampRatio(1)).toBe(SPLIT_MAX);
    expect(clampRatio(Number.NaN)).toBe(0.5);
  });
  test("dropping a tab picks the side under the pointer", () => {
    const area = { x: 100, y: 0, w: 800, h: 600 };
    expect(dropSide(120, area)).toBe("left");
    expect(dropSide(880, area)).toBe("right");
    expect(pairFor("left", "a", "b")).toEqual({ left: "b", right: "a" });
    expect(pairFor("right", "a", "b")).toEqual({ left: "a", right: "b" });
    expect(pairFor("right", "a", "a")).toBeNull();
  });
  test("divider follows the pointer and the keyboard", () => {
    const area = { x: 0, y: 0, w: 1006, h: 600 };
    expect(ratioAt(503, area)).toBeCloseTo(0.5, 2);
    expect(ratioAt(-50, area)).toBe(SPLIT_MIN);
    expect(ratioKey("ArrowRight", 0.5)).toBeCloseTo(0.52);
    expect(ratioKey("Home", 0.5)).toBe(SPLIT_MIN);
    expect(ratioKey("5", 0.7)).toBe(0.5);
    expect(ratioKey("x", 0.5)).toBeNull();
  });
  test("finding a tab's split and its partner", () => {
    const s = state([{ left: "a", right: "b", ratio: 0.5 }]);
    expect(splitOf(s, "b")?.left).toBe("a");
    expect(partnerOf(s, "a")).toBe("b");
    expect(partnerOf(s, "c")).toBeNull();
    expect(splitOf(state(undefined), "a")).toBeNull();
  });
});

describe("favicons in the frame", () => {
  test("only data:image URLs are kept, looked up with and without www", () => {
    clearIcons();
    addIcons({ "www.news.example": "data:image/png;base64,AAAA", "evil.example": "https://evil.example/x.png", "js.example": "data:text/html;base64,PHNjcmlwdD4=" });
    expect(iconFor("https://news.example/a")).toBe("data:image/png;base64,AAAA");
    expect(iconFor("https://www.news.example/a")).toBe("data:image/png;base64,AAAA");
    expect(iconFor("https://evil.example/")).toBeNull();
    expect(iconFor("https://js.example/")).toBeNull();
    expect(rawHost("https://User@WWW.A.test:8080/x")).toBe("www.a.test");
    clearIcons();
    expect(iconFor("https://news.example/a")).toBeNull();
  });
});

import { spacesLine } from "../browser/ImportPanel";
describe("import preview line", () => {
  test("names only what the import has", () => {
    expect(spacesLine({ bookmarks: 0, history: 0, openTabs: 0, pinnedTabs: 0, spaces: 3, folders: 12, splits: 2, rules: 1, notes: [] })).toBe("3 spaces · 12 folders · 2 split views · 1 link rule · colours and icons kept");
    expect(spacesLine({ bookmarks: 0, history: 0, openTabs: 0, pinnedTabs: 0, spaces: 0, notes: [] })).toBe("0 spaces");
  });
});

describe("pairing tabs in the left pane", () => {
  test("the edges of a row reorder, the middle pairs", () => {
    expect(rowZone(101, 100, 28)).toBe("before");
    expect(rowZone(114, 100, 28)).toBe("pair");
    expect(rowZone(127, 100, 28)).toBe("after");
    // Thin rows keep a usable 6 px edge.
    expect(rowZone(105, 100, 16)).toBe("before");
    expect(rowZone(108, 100, 16)).toBe("pair");
  });
  test("the half you drop on is the side the dragged tab takes", () => {
    expect(pairOnRow("a", "b", "left")).toEqual({ left: "a", right: "b" });
    expect(pairOnRow("a", "b", "right")).toEqual({ left: "b", right: "a" });
    expect(pairOnRow("a", "a", "left")).toBeNull();
  });
  test("a split becomes one row where its earlier tab sits", () => {
    const tabs = ["a", "b", "c", "d"].map((id) => ({ id }));
    const rows = paneRows(tabs, [{ left: "d", right: "b", ratio: 0.5 }]);
    expect(rows.map((r) => (r.kind === "split" ? r.tabs.map((t) => t.id).join("|") : r.tab.id))).toEqual(["a", "d|b", "c"]);
  });
  test("a partner in another list leaves the tab on its own", () => {
    const rows = paneRows([{ id: "a" }, { id: "b" }], [{ left: "a", right: "z", ratio: 0.5 }]);
    expect(rows.map((r) => r.kind)).toEqual(["tab", "tab"]);
    expect(paneRows([{ id: "a" }], undefined)).toEqual([{ kind: "tab", tab: { id: "a" } }]);
  });
  test("the tab after another, in its space's order", () => {
    const st = { tabs: [
      { id: "a", spaceId: "s", order: 2 }, { id: "b", spaceId: "s", order: 0 }, { id: "x", spaceId: "o", order: 1 }, { id: "c", spaceId: "s", order: 5 },
    ] } as unknown as BrowserState;
    expect(tabAfter(st, "b")).toBe("a");
    expect(tabAfter(st, "a")).toBe("c");
    expect(tabAfter(st, "c")).toBeNull();
    expect(tabAfter(st, "nope")).toBeNull();
  });
  test("the icons-only pane and full rows only reorder: no middle zone", () => {
    expect(rowZone(110, 100, 28, false)).toBe("before");
    expect(rowZone(114, 100, 28, false)).toBe("after");
    expect(rowZone(127, 100, 28, false)).toBe("after");
  });
  test("a tab joins a side by side row while it has room", () => {
    expect(canJoin("e", ["a", "b"])).toBe(true);
    expect(canJoin("e", ["a", "b", "c"])).toBe(true);
    expect(canJoin("e", ["a", "b", "c", "d"])).toBe(false);
    expect(canJoin("a", ["a", "b"])).toBe(false);
  });
  test("dropping a tab just below the row it already follows moves nothing", () => {
    expect(moveAfter("b", "b")).toBeNull();
    expect(moveAfter("b", "c")).toEqual({ before: "c" });
    expect(moveAfter("b", null)).toEqual({ before: null });
    const st = { tabs: [
      { id: "a", spaceId: "s", order: 0 }, { id: "b", spaceId: "s", order: 1 }, { id: "c", spaceId: "s", order: 2, folderId: "f" },
    ] } as unknown as BrowserState;
    // b already sits right after a: pairing it on a's right half leaves the order alone.
    expect(placeAfter(st, "b", "a", null)).toBeNull();
    // Going into another folder it still moves, before the tab after it.
    expect(placeAfter(st, "b", "a", "f")).toEqual({ before: "c" });
    expect(placeAfter(st, "c", "a", null)).toEqual({ before: "b" });
    expect(placeAfter(st, "a", "c", null)).toEqual({ before: null });
  });
  test("three or four tabs of one split are one row, in the split's order", () => {
    const tabs = ["a", "b", "c", "d", "e"].map((id) => ({ id }));
    const ids = (rows: ReturnType<typeof paneRows<{ id: string }>>) => rows.map((r) => (r.kind === "split" ? r.tabs.map((t) => t.id).join("|") : r.tab.id));
    expect(ids(paneRows(tabs, [{ left: "c", right: "a", ratio: 0.5, more: ["e"] }]))).toEqual(["c|a|e", "b", "d"]);
    expect(ids(paneRows(tabs, [{ left: "b", right: "a", ratio: 0.5, more: ["e", "d"] }]))).toEqual(["b|a|e|d", "c"]);
    // A member in another list: the rest still make one row.
    expect(ids(paneRows(tabs, [{ left: "a", right: "z", ratio: 0.5, more: ["c"] }]))).toEqual(["a|c", "b", "d", "e"]);
    // Only one here: a row of its own.
    expect(ids(paneRows(tabs, [{ left: "a", right: "y", ratio: 0.5, more: ["z"] }]))).toEqual(["a", "b", "c", "d", "e"]);
  });
  test("grouping keeps three or four together", () => {
    const g = (id: string, ids: string[]) => ({ id, tabs: ids.map((x) => ({ id: x })) });
    const out = keepPairsTogether([g("one", ["a", "b"]), g("two", ["c", "d"]), g("three", ["e"])], [{ left: "e", right: "a", ratio: 0.5, more: ["d"] }]);
    expect(out.map((x) => `${x.id}:${x.tabs.map((t) => t.id).join("")}`)).toEqual(["one:aedb", "two:c"]);
  });
  test("each part of a split row is named by its place on the page, and arrows move through it", () => {
    expect([0, 1].map((i) => tilePlace(2, i))).toEqual(["left", "right"]);
    expect([0, 1, 2].map((i) => tilePlace(3, i))).toEqual(["left", "top right", "bottom right"]);
    expect([0, 1, 2, 3].map((i) => tilePlace(4, i))).toEqual(["top left", "top right", "bottom left", "bottom right"]);
    expect(tileStep(4, 0, "ArrowDown")).toBe(2);
    expect(tileStep(4, 3, "ArrowUp")).toBe(1);
    expect(tileStep(4, 2, "ArrowDown")).toBeNull();
    expect(tileStep(3, 1, "ArrowDown")).toBe(2);
    expect(tileStep(3, 0, "ArrowDown")).toBeNull();
    expect(tileStep(2, 0, "ArrowDown")).toBeNull();
    expect(tileStep(4, 0, "ArrowRight")).toBeNull();
  });
  test("grouping never pulls a pair apart", () => {
    const g = (id: string, ids: string[]) => ({ id, tabs: ids.map((x) => ({ id: x })) });
    const out = keepPairsTogether([g("today", ["a", "b"]), g("older", ["c", "d"])], [{ left: "d", right: "a", ratio: 0.5 }]);
    expect(out.map((x) => `${x.id}:${x.tabs.map((t) => t.id).join("")}`)).toEqual(["today:adb", "older:c"]);
    const gone = keepPairsTogether([g("today", ["a"]), g("older", ["d"])], [{ left: "a", right: "d", ratio: 0.5 }]);
    expect(gone.map((x) => x.id)).toEqual(["today"]);
    expect(keepPairsTogether([g("x", ["a"])], undefined)[0].tabs.length).toBe(1);
  });
});

describe("split view with up to four tabs (2026-12-07, Campton: several tabs on one page)", () => {
  const { members, splitTiles, SPLIT_MAX_TABS } = require("../browser/split");
  const area = { x: 0, y: 0, w: 1000, h: 600 };
  test("members lists left, right, then the extras", () => {
    expect(members({ left: "a", right: "b", ratio: 0.5 })).toEqual(["a", "b"]);
    expect(members({ left: "a", right: "b", ratio: 0.5, more: ["c", "d"] })).toEqual(["a", "b", "c", "d"]);
    expect(SPLIT_MAX_TABS).toBe(4);
  });
  test("three tabs: one on the left, two stacked on the right; four: a grid; none overlap", () => {
    for (const n of [2, 3, 4]) {
      const tiles = splitTiles(area, 0.5, n);
      expect(tiles.length).toBe(n);
      for (const a of tiles) for (const b of tiles) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap).toBe(false);
      }
    }
    const [l, rt, rb] = splitTiles(area, 0.5, 3);
    expect(l.h).toBe(600);
    expect(rt.x).toBe(rb.x);
    expect(rb.y).toBeGreaterThan(rt.y);
  });
});
