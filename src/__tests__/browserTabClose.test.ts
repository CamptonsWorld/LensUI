// Which tab shows after a close, pinned tabs' × and where pinned tabs and bookmarks show
// (2026-12-11, ORION: "closing a browser tab opens a pinned tab accidently", "an opened pinned tab
// doesnt have the x", "make sure people have where pinned tabs are / bookmarks etc or off").
// The core's own rules are tested in src-tauri/src/browser/tests.rs; these keep the TS mirror
// (website demo, harness) and the layout choices honest.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_APPEARANCE, type Appearance, type Bookmark, type BrowserState, type BrowserView, type Tab } from "../browser/api";
import { barBookmarks, nextAfterClose } from "../browser/model";
import { bookmarksBarOn, DEFAULT_LAYOUT, layoutOf, pinsWhere } from "../browser/layout";
import { pinChoices, pinsShown } from "../browser/LayoutPanel";
import { stripModel } from "../browser/TabStrip";
import { demoCommands } from "../../tools/parity/browser/demoCore";

const tab = (id: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", folderId: null, url: `https://${id}.test/`, title: id, favicon: null, pinned: false, muted: false,
  audible: false, life: "live", lastActiveMs: 0, order: 0, zoom: 1, scrollY: 0, badge: null, ...o,
});
const state = (tabs: Tab[], o: Partial<BrowserState> = {}): BrowserState => ({
  version: 1,
  spaces: [{ id: "s1", name: "Work", profile: "space-s1" }, { id: "s2", name: "Home", profile: "space-s2" }],
  folders: [],
  tabs,
  activeSpace: "s1",
  activeTab: null,
  bookmarks: [],
  settings: { sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://duckduckgo.com/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1 },
  nextId: 10,
  ...o,
});
const byId = (s: BrowserState, id: string) => s.tabs.find((t) => t.id === id)!;

describe("after a close", () => {
  test("never jumps to a pinned tab, even the one used last", () => {
    const s = state([tab("mail", { pinned: true, order: 0, lastActiveMs: 99, life: "sleeping" }), tab("a", { order: 1, lastActiveMs: 10 }), tab("b", { order: 2, lastActiveMs: 20 })]);
    expect(nextAfterClose(s, byId(s, "b"))).toBe("a");
    const only = state([tab("mail", { pinned: true, order: 0, lastActiveMs: 99 }), tab("a", { order: 1 })]);
    expect(nextAfterClose(only, byId(only, "a"))).toBeNull();
  });

  test("the next tab, else the one before", () => {
    const s = state([tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2 })]);
    expect(nextAfterClose(s, byId(s, "b"))).toBe("c");
    expect(nextAfterClose(s, byId(s, "c"))).toBe("b");
  });

  test("back to the tab it was opened from, even a pinned one you were on", () => {
    const s = state([tab("mail", { pinned: true, order: 0 }), tab("x", { order: 1 }), tab("y", { order: 2 })]);
    expect(nextAfterClose(s, byId(s, "x"), "mail")).toBe("mail");
  });

  test("'recent' picks the tab used last, still never a pinned one", () => {
    const s = state([tab("mail", { pinned: true, lastActiveMs: 99 }), tab("a", { order: 0, lastActiveMs: 50 }), tab("b", { order: 1, lastActiveMs: 10 }), tab("c", { order: 2, lastActiveMs: 5 })]);
    s.settings.afterClose = "recent";
    expect(nextAfterClose(s, byId(s, "c"))).toBe("a");
  });

  test("stays in the folder, skips closed folders and other spaces", () => {
    const s = state(
      [tab("a", { order: 0 }), tab("w1", { order: 1, folderId: "work" }), tab("w2", { order: 2, folderId: "work" }), tab("later", { order: 3, folderId: "later" }), tab("z", { order: 4, spaceId: "s2" })],
      { folders: [{ id: "work", spaceId: "s1", name: "Work", collapsed: false }, { id: "later", spaceId: "s1", name: "Later", collapsed: true }] },
    );
    expect(nextAfterClose(s, byId(s, "w2"))).toBe("w1");
    expect(nextAfterClose(s, byId(s, "a"))).toBe("w1");
    const lone = state([tab("a", { order: 0 }), tab("later", { order: 1, folderId: "later" })], { folders: s.folders });
    expect(nextAfterClose(lone, byId(lone, "a"))).toBeNull();
  });

  test("a split's other side takes over first", () => {
    const s = state([tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2 })], { splits: [{ left: "a", right: "c", ratio: 0.5 }] } as Partial<BrowserState>);
    expect(nextAfterClose(s, byId(s, "a"))).toBe("c");
  });
});

describe("the website demo and harness close like Lens", () => {
  const view = (s: BrowserState): BrowserView => ({ state: s, live: s.tabs.filter((t) => t.life === "live").map((t) => t.id) } as unknown as BrowserView);

  test("closing the open tab doesn't wake the pinned one", () => {
    const s = state([tab("mail", { pinned: true, order: 0, lastActiveMs: 99, life: "sleeping", pinUrl: "https://mail.test/" } as Partial<Tab>), tab("a", { order: 1, lastActiveMs: 1 }), tab("b", { order: 2, lastActiveMs: 2 })], { activeTab: "b" });
    const next = demoCommands.browser_tab_close(view(s), { id: "b" });
    expect(next.state.activeTab).toBe("a");
    expect(byId(next.state, "mail").life).toBe("sleeping");
  });

  test("a tab opened and closed straight away goes back to where you were", () => {
    let v = view(state([tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2 })], { activeTab: "a" }));
    v = demoCommands.browser_open(v, { url: "https://new.test/" });
    const fresh = v.state.activeTab!;
    v = demoCommands.browser_tab_close(v, { id: fresh });
    expect(v.state.activeTab).toBe("a");
  });

  test("closing a pinned tab can keep its page", () => {
    const s = state([tab("mail", { pinned: true, url: "https://mail.test/thread", pinUrl: "https://mail.test/" } as Partial<Tab>), tab("a", { order: 1 })], { activeTab: "mail" });
    expect(byId(demoCommands.browser_tab_close(view(s), { id: "mail" }).state, "mail").url).toBe("https://mail.test/");
    s.settings.pinCloseResets = false;
    expect(byId(demoCommands.browser_tab_close(view(s), { id: "mail" }).state, "mail").url).toBe("https://mail.test/thread");
  });
});

describe("where pinned tabs and bookmarks show", () => {
  const look = (o: Partial<Appearance>, layout: Record<string, unknown> = {}): Appearance => ({ ...DEFAULT_APPEARANCE, ...o, layout: { ...DEFAULT_LAYOUT, ...layout } } as Appearance);

  test("saved choices read back, odd ones fall back", () => {
    expect(layoutOf(look({}, { pins: "hidden", bookmarksBar: "newtab", pinSide: "end" }))).toMatchObject({ pins: "hidden", bookmarksBar: "newtab", pinSide: "end" });
    expect(layoutOf(look({}, { pins: "nowhere", bookmarksBar: "sometimes" }))).toMatchObject({ pins: "row", bookmarksBar: "off" });
  });

  test("each layout offers only the places it has, and Hidden", () => {
    expect(pinChoices(look({ tabsLayout: "vertical", tabRow: true })).map(([v]) => v)).toEqual(["row", "pane", "hidden"]);
    expect(pinChoices(look({ tabsLayout: "vertical", tabRow: false })).map(([v]) => v)).toEqual(["pane", "hidden"]);
    expect(pinChoices(look({ tabsLayout: "horizontal" })).map(([v]) => v)).toEqual(["row", "hidden"]);
    expect(pinsShown(look({ tabsLayout: "vertical", tabRow: false }, { pins: "row" }))).toBe("pane");
    expect(pinsShown(look({ tabsLayout: "horizontal" }, { pins: "pane" }))).toBe("row");
  });

  test("hidden pinned tabs leave the row but the open one stays", () => {
    const s = state([tab("mail", { pinned: true, order: 0 }), tab("music", { pinned: true, order: 1 }), tab("a", { order: 2 })], { activeTab: "music" });
    const at = pinsWhere(layoutOf(look({ tabsLayout: "horizontal" }, { pins: "hidden" })), { horizontal: true, tabRow: false });
    expect(at).toEqual({ inRow: false, hidden: true, stripHides: true });
    expect(stripModel(s, at.stripHides).loose.map((t) => t.id)).toEqual(["music", "a"]);
    expect(pinsWhere(layoutOf(look({})), { horizontal: false, tabRow: true })).toEqual({ inRow: true, hidden: false, stripHides: false });
    expect(pinsWhere(layoutOf(look({}, { pins: "pane" })), { horizontal: false, tabRow: true }).stripHides).toBe(true);
  });

  test("the bookmarks bar: off, always, or new tabs only", () => {
    expect(bookmarksBarOn(layoutOf(look({})), true)).toBe(false);
    expect(bookmarksBarOn(layoutOf(look({}, { bookmarksBar: "always" })), false)).toBe(true);
    expect(bookmarksBarOn(layoutOf(look({}, { bookmarksBar: "newtab" })), false)).toBe(false);
    expect(bookmarksBarOn(layoutOf(look({}, { bookmarksBar: "newtab" })), true)).toBe(true);
  });

  test("the bar shows your own and another browser's bar bookmarks, in the order saved", () => {
    const b = (id: string, createdMs: number, folder?: string): Bookmark => ({ id, url: `https://${id}.test/`, title: id, createdMs, folder });
    expect(barBookmarks([b("deep", 1, "Bookmarks bar / Recipes"), b("two", 3), b("one", 2, "Favorites bar"), b("menu", 0, "Other bookmarks")]).map((x) => x.id)).toEqual(["one", "two"]);
    expect(barBookmarks([b("x", 2, "Other bookmarks"), b("y", 1, "Other bookmarks")]).map((x) => x.id)).toEqual(["y", "x"]);
  });

  test("an open pinned tab has its × in the row and on its tile; the rail's middle click closes, not unpins", () => {
    const strip = readFileSync(join(import.meta.dir, "../browser/TabStrip.tsx"), "utf8");
    expect(strip).toContain('compactIcon || (t.pinned && !active && t.life === "sleeping") ? null');
    const side = readFileSync(join(import.meta.dir, "../browser/Sidebar.tsx"), "utf8");
    expect(side).toContain("lb-htile-x");
    expect(side).not.toContain("onAuxClick={(e) => e.button === 1 && p.onPin(t.id, false)}");
  });

  test("the core keeps every layout field the frame saves (pinSide was dropped on every save)", () => {
    const rs = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/model.rs"), "utf8");
    const body = rs.slice(rs.indexOf("pub struct LayoutPrefs {"), rs.indexOf("impl Default for LayoutPrefs"));
    const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
    const missing = Object.keys(DEFAULT_LAYOUT).filter((k) => !body.includes(`pub ${snake(k)}:`));
    expect(missing).toEqual([]);
  });
});
