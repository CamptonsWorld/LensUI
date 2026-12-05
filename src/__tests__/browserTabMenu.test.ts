import { describe, expect, test } from "bun:test";
import { menuItems, menuSpot } from "../browser/TabMenu";

const tab = (o: object = {}) => ({ id: "t1", url: "https://a.example/", title: "A", pinned: false, muted: false, life: "live", ...o }) as never;

describe("tab and folder menus", () => {
  test("a background tab offers sleep and close others; the open one doesn't sleep", () => {
    const ids = (t: object) => menuItems(t as never).filter(Boolean).map((i) => i!.id);
    expect(ids({ kind: "tab", tab: tab(), active: false, others: 3 })).toEqual(["duplicate", "pin", "mute", "sleep", "copy", "reopen", "close-others", "close"]);
    expect(ids({ kind: "tab", tab: tab({ pinned: true, muted: true }), active: true, others: 0 })).toEqual(["duplicate", "unpin", "unmute", "copy", "reopen", "close"]);
  });
  test("a folder can be removed and keeps its tabs", () => {
    const [it] = menuItems({ kind: "folder", id: "f", name: "Errands" });
    expect(it!.id).toBe("ungroup");
    expect(it!.label).toContain("keeps its tabs");
  });
  test("the menu flips and stays inside the window", () => {
    expect(menuSpot(100, 100, 300, { w: 1440, h: 860 })).toEqual({ x: 100, y: 100 });
    expect(menuSpot(1400, 800, 300, { w: 1440, h: 860 })).toEqual({ x: 1168, y: 552 });
  });
});
