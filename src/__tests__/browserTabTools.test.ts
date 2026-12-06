import { describe, expect, test } from "bun:test";
import { inSpaceOrder, isMulti, NO_SELECTION, pickHow, pruneSelection, rangeTo, toggleTab } from "../browser/tabSelect";
import { clampVolume, dueReloads, savedFolderName, savedIn, setReloadEvery, spaceTabIds, splitPartners, tabsBelow, volumeLabel, volumeMark } from "../browser/tabTools";
import { tabLabel } from "../browser/model";
import type { BrowserState, Tab } from "../browser/api";

const t = (id: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", url: `https://${id}.example/`, title: id.toUpperCase(), pinned: false, muted: false, audible: false, life: "live", lastActiveMs: 0, order: 0, zoom: 1, scrollY: 0, ...o,
});
const state = (tabs: Tab[], o: Partial<BrowserState> = {}): BrowserState => ({ version: 1, spaces: [{ id: "s1", name: "Work", profile: "p1" }], folders: [], tabs, activeSpace: "s1", activeTab: tabs[0]?.id, bookmarks: [], settings: {} as never, nextId: 1, ...o });

describe("picking several tabs", () => {
  test("Ctrl toggles, Shift takes a run, anything else is a plain click", () => {
    expect(pickHow({ ctrlKey: true })).toBe("toggle");
    expect(pickHow({ metaKey: true })).toBe("toggle");
    expect(pickHow({ shiftKey: true, ctrlKey: true })).toBe("range");
    expect(pickHow({})).toBe("plain");
  });
  test("the first Ctrl+click takes in the open tab too; a second one on a picked tab drops it", () => {
    let s = toggleTab(NO_SELECTION, "b", "a");
    expect(s).toEqual({ ids: ["a", "b"], anchor: "b" });
    s = toggleTab(s, "c", "a");
    expect(s.ids).toEqual(["a", "b", "c"]);
    s = toggleTab(s, "b", "a");
    expect(s.ids).toEqual(["a", "c"]);
    expect(isMulti(s)).toBe(true);
    // Ctrl+click on the open tab alone picks just that one.
    expect(toggleTab(NO_SELECTION, "a", "a").ids).toEqual(["a"]);
    expect(toggleTab({ ids: ["a"], anchor: "a" }, "a", "a")).toEqual(NO_SELECTION);
  });
  test("Shift+click takes every tab between the anchor and the click, as drawn, either way", () => {
    const order = ["a", "b", "c", "d", "e"];
    expect(rangeTo(NO_SELECTION, "d", order, "b").ids).toEqual(["b", "c", "d"]);
    const s = rangeTo({ ids: ["d"], anchor: "d" }, "a", order, "b");
    expect(s).toEqual({ ids: ["a", "b", "c", "d"], anchor: "d" });
    expect(rangeTo(NO_SELECTION, "x", order, "b")).toEqual({ ids: ["x"], anchor: "x" });
  });
  test("closed tabs drop out, and one tab left is no selection", () => {
    const s = { ids: ["a", "b", "c"], anchor: "c" };
    expect(pruneSelection(s, ["a", "b", "c", "d"])).toBe(s);
    expect(pruneSelection(s, ["a", "b"])).toEqual({ ids: ["a", "b"], anchor: "b" });
    expect(pruneSelection(s, ["a"])).toEqual(NO_SELECTION);
  });
  test("picked tabs act in space order, whatever order they were picked in", () => {
    const tabs = [t("a", { order: 2 }), t("b", { order: 0 }), t("c", { order: 1 })];
    expect(inSpaceOrder(tabs, ["a", "b"]).map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("Reload every", () => {
  test("a due tab that's awake reloads and waits again; sleeping, busy and archived ones only wait", () => {
    let timers = setReloadEvery({}, "a", 5, 0);
    timers = setReloadEvery(timers, "b", 15, 0);
    timers = setReloadEvery(timers, "c", 5, 0);
    timers = setReloadEvery(timers, "d", 5, 0);
    timers = setReloadEvery(timers, "gone", 5, 0);
    expect(timers.a).toEqual({ every: 5, next: 300_000 });
    const tabs = [t("a"), t("b"), t("c", { life: "sleeping" }), t("d", { busy: true })];
    const r = dueReloads(timers, tabs, ["a", "b", "d"], 300_000);
    expect(r.reload).toEqual(["a"]);
    expect(r.timers.a.next).toBe(600_000);
    expect(r.timers.b.next).toBe(900_000);
    expect(r.timers.c.next).toBe(600_000);
    expect(r.timers.gone).toBeUndefined();
    expect(setReloadEvery(r.timers, "a", 0, 0).a).toBeUndefined();
  });
});

describe("volume", () => {
  test("whole percent, kept to 0–300, written the way Settings writes it", () => {
    expect(clampVolume(150.4)).toBe(150);
    expect(clampVolume(-20)).toBe(0);
    expect(clampVolume(999)).toBe(300);
    expect(clampVolume("x")).toBe(100);
    expect(volumeLabel(120)).toBe("120 %");
  });
  test("the mark on a tab shows only when the volume isn't 100 %", () => {
    expect(volumeMark(t("a"))).toBeNull();
    expect(volumeMark(t("a", { volume: 100 }))).toBeNull();
    expect(volumeMark(t("a", { volume: 250 }))).toBe("250%");
    expect(volumeMark(t("a", { volume: 0 }))).toBe("0%");
  });
});

describe("save as a folder, close below, rename", () => {
  test("the folder takes the site most tabs share, else Saved tabs, never a name already used", () => {
    const docs = (n: number) => t(`d${n}`, { url: `https://docs.example/${n}` });
    expect(savedFolderName([docs(1), docs(2), t("x")], [])).toBe("docs.example");
    expect(savedFolderName([docs(1), t("x")], [])).toBe("Saved tabs");
    expect(savedFolderName([t("x"), t("y")], ["Saved tabs", "saved tabs 2"])).toBe("Saved tabs 3");
  });
  test("all tabs in the space, and the saved tabs a folder holds", () => {
    const s = state([t("a", { order: 1 }), t("b", { order: 0 }), t("c", { spaceId: "s2" }), t("z", { archivedMs: 5, folderId: "f1" })]);
    expect(spaceTabIds(s)).toEqual(["b", "a"]);
    expect(savedIn(s, "f1").map((x) => x.id)).toEqual(["z"]);
  });
  test("close tabs below skips pinned and archived tabs and other spaces", () => {
    const s = state([t("a", { order: 0 }), t("b", { order: 1 }), t("p", { order: 2, pinned: true }), t("c", { order: 3 }), t("z", { order: 4, archivedMs: 1 }), t("o", { order: 5, spaceId: "s2" })]);
    expect(tabsBelow(s, "a")).toEqual(["b", "c"]);
    expect(tabsBelow(s, "c")).toEqual([]);
    expect(splitPartners(s, "a").map((x) => x.id).sort()).toEqual(["b", "c", "p"]);
  });
  test("a renamed tab shows its own name; clearing it shows the page's title", () => {
    expect(tabLabel(t("a", { customTitle: "Taxes" }))).toBe("Taxes");
    expect(tabLabel(t("a", { customTitle: "  " }))).toBe("A");
    expect(tabLabel(t("a", { customTitle: null }))).toBe("A");
  });
});
