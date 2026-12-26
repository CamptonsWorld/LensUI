// Lens Browser sidebar: tab sections, the Lens row's plans (nothing changes before Apply), and
// sidebar preferences. Pure logic from src/browser/tabAi.ts.
import { describe, expect, test } from "bun:test";
import { DEFAULT_SIDEBAR, SIDEBAR_WIDTH, type BrowserState, type BrowserView, type Tab } from "../browser/api";
import { dropIndex, shownView, sidebarModel } from "../browser/model";
import { paneDropBefore } from "../browser/Sidebar";
import {
  applyProposal, DAY_MS, duplicateTabs, pageKey, propose, sidebarPrefs, siteGroups, startOfDay, summarisePrompt, tabSections, tidyPreview, type TabActionDeps,
} from "../browser/tabAi";

const NOW = new Date(2026, 10, 24, 15, 0, 0).getTime();
const tab = (id: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", folderId: null, url: `https://${id}.test/`, title: id.toUpperCase(), favicon: null, pinned: false, muted: false,
  audible: false, life: "live", lastActiveMs: NOW, order: 0, zoom: 1, scrollY: 0, badge: null, ...o,
});
const state = (tabs: Tab[], o: Partial<BrowserState> = {}): BrowserState => ({
  version: 1,
  spaces: [{ id: "s1", name: "Work", profile: "space-s1" }],
  folders: [{ id: "f1", spaceId: "s1", name: "Errands", collapsed: true }],
  tabs,
  activeSpace: "s1",
  activeTab: "a",
  bookmarks: [],
  settings: { sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://duckduckgo.com/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1 },
  nextId: 10,
  ...o,
});

/** Deps that record every call, so a test can prove nothing was changed. */
function spyDeps() {
  const calls: string[] = [];
  const deps: TabActionDeps = {
    tidy: async () => calls.push("tidy"),
    closeTab: async (id) => calls.push(`close:${id}`),
    addFolder: async (name) => (calls.push(`folder:${name}`), `new-${name}`),
    moveToFolder: async (id, f) => calls.push(`move:${id}->${f}`),
  };
  return { calls, deps };
}

describe("tab sections", () => {
  const today = startOfDay(NOW);
  const tabs = [
    tab("a", { order: 0, lastActiveMs: today + 1000 }),
    tab("b", { order: 1, lastActiveMs: today - 1000 }),
    tab("c", { order: 2, lastActiveMs: today + 5000 }),
  ];
  test("by time: Today and Earlier, keeping the manual order inside each", () => {
    const s = tabSections(tabs, "time", NOW);
    expect(s.map((x) => [x.label, x.tabs.map((t) => t.id)])).toEqual([["Today", ["a", "c"]], ["Earlier", ["b"]]]);
  });
  test("by time with everything from today is one unlabelled list", () => {
    expect(tabSections(tabs.filter((t) => t.id !== "b"), "time", NOW)).toEqual([{ id: "all", label: null, tabs: [tabs[0], tabs[2]] }]);
  });
  test("by site: sites with two or more tabs get a label, singles go under Other", () => {
    const s = tabSections([tab("x", { url: "https://news.test/1", order: 0 }), tab("y", { url: "https://www.news.test/2", order: 1 }), tab("z", { order: 2 })], "site", NOW);
    expect(s.map((x) => [x.label, x.tabs.map((t) => t.id)])).toEqual([["news.test", ["x", "y"]], ["Other", ["z"]]]);
  });
  test("off: one list in tab order", () => {
    expect(tabSections([tab("q", { order: 3 }), tab("p", { order: 1 })], "none", NOW)[0].tabs.map((t) => t.id)).toEqual(["p", "q"]);
  });
});

describe("reorder and folder drop (the sidebar's drag targets)", () => {
  const s = state([tab("a", { order: 0 }), tab("b", { order: 1 }), tab("c", { order: 2, folderId: "f1" })]);
  test("dropping before a tab lands at its index; on the list end lands last", () => {
    expect(dropIndex(s, "b", null)).toEqual({ index: 1, folder: null });
    expect(dropIndex(s, null, null)).toEqual({ index: 3, folder: null });
  });
  test("dropping on a folder files the tab into it", () => {
    expect(dropIndex(s, null, "f1")).toEqual({ index: 3, folder: "f1" });
  });
  test("folders stay out of the loose list, collapsed or not", () => {
    const m = sidebarModel(s);
    expect(m.loose.map((t) => t.id)).toEqual(["a", "b"]);
    expect(m.folders[0].tabs.map((t) => t.id)).toEqual(["c"]);
  });
});

describe("Lens row plans", () => {
  const dupes = state([
    tab("a", { url: "https://dup.test/page", lastActiveMs: NOW }),
    tab("b", { url: "https://dup.test/page/", lastActiveMs: NOW - 10 }),
    tab("c", { url: "https://dup.test/page#x", lastActiveMs: NOW - 20, pinned: true }),
    tab("d", { url: "https://dup.test/page", lastActiveMs: NOW - 30, busy: true }),
    tab("e", { url: "https://old.test/", lastActiveMs: NOW - 2 * DAY_MS }),
  ]);
  test("duplicates: same page ignoring # and trailing /; never pinned, busy or active", () => {
    expect(pageKey("https://x.test/a/#h")).toBe("https://x.test/a");
    expect(duplicateTabs(dupes).map((t) => t.id)).toEqual(["b"]);
  });
  test("tidy preview mirrors the backend: closes duplicates and archives tabs unused for a day", () => {
    const p = tidyPreview(dupes, NOW);
    expect(p.close.map((t) => t.id)).toEqual(["b"]);
    expect(p.archive.map((t) => t.id)).toEqual(["e"]);
  });
  test("group by site: loose, unpinned tabs on a site with two or more", () => {
    const s = state([tab("a", { url: "https://a.test/1" }), tab("b", { url: "https://a.test/2" }), tab("c", { url: "https://a.test/3", folderId: "f1" }), tab("d")]);
    expect(siteGroups(s).map((g) => [g.host, g.tabs.map((t) => t.id)])).toEqual([["a.test", ["a", "b"]]]);
  });
  test("nothing to do gives no plan", () => {
    const clean = state([tab("a"), tab("b")]);
    expect(propose("duplicates", clean, NOW)).toBeNull();
    expect(propose("tidy", clean, NOW)).toBeNull();
    expect(propose("group-site", clean, NOW)).toBeNull();
  });
  test("a plan lists every change before anything happens", () => {
    const p = propose("tidy", dupes, NOW)!;
    expect(p.title).toBe("Close 1 duplicate, archive 1 old tab");
    expect(p.lines.map((l) => [l.id, l.detail])).toEqual([["b", "close"], ["e", "archive"]]);
  });
  test("summarise sends titles and hosts only", () => {
    const text = summarisePrompt(state([tab("a", { title: "Inbox", url: "https://mail.test/secret?token=1" })]));
    expect(text).toContain("Inbox (mail.test)");
    expect(text).not.toContain("token");
  });
});

describe("nothing changes without confirmation", () => {
  const s = state([tab("a", { url: "https://x.test/" }), tab("b", { url: "https://x.test" }), tab("c", { url: "https://y.test/1" }), tab("d", { url: "https://y.test/2" })]);
  for (const kind of ["tidy", "duplicates", "group-site"] as const) {
    test(`${kind}: proposing calls nothing; applying unconfirmed calls nothing`, async () => {
      const { calls, deps } = spyDeps();
      const p = propose(kind, s, NOW);
      expect(p).not.toBeNull();
      expect(calls).toEqual([]);
      expect(await applyProposal(p!, false, deps)).toBe(false);
      expect(calls).toEqual([]);
    });
  }
  test("confirmed: duplicates close exactly the listed tabs", async () => {
    const { calls, deps } = spyDeps();
    await applyProposal(propose("duplicates", s, NOW)!, true, deps);
    expect(calls).toEqual(["close:b"]);
  });
  test("confirmed: group by site makes one folder per site and files its tabs", async () => {
    const { calls, deps } = spyDeps();
    await applyProposal(propose("group-site", s, NOW)!, true, deps);
    expect(calls).toEqual(["folder:x.test", "move:a->new-x.test", "move:b->new-x.test", "folder:y.test", "move:c->new-y.test", "move:d->new-y.test"]);
  });
  test("confirmed: tidy runs the backend's tidy once", async () => {
    const { calls, deps } = spyDeps();
    await applyProposal(propose("tidy", s, NOW)!, true, deps);
    expect(calls).toEqual(["tidy"]);
  });
});

describe("sidebar preferences", () => {
  test("missing preferences (older settings) give the defaults", () => {
    expect(sidebarPrefs(undefined, DEFAULT_SIDEBAR, SIDEBAR_WIDTH)).toEqual(DEFAULT_SIDEBAR);
  });
  test("out-of-range and unknown values are repaired", () => {
    const p = sidebarPrefs({ width: 9000, mode: "tiles" as never, side: "middle" as never, group: "colour" as never, showChats: false }, DEFAULT_SIDEBAR, SIDEBAR_WIDTH);
    expect(p).toEqual({ ...DEFAULT_SIDEBAR, width: SIDEBAR_WIDTH.max, showChats: false });
    expect(sidebarPrefs({ width: 10 }, DEFAULT_SIDEBAR, SIDEBAR_WIDTH).width).toBe(SIDEBAR_WIDTH.min);
  });
  test("Lens home is off unless turned on", () => {
    expect(DEFAULT_SIDEBAR.home).toBe(false);
    expect(sidebarPrefs({ home: true }, DEFAULT_SIDEBAR, SIDEBAR_WIDTH).home).toBe(true);
    expect(sidebarPrefs({ home: "yes" as never }, DEFAULT_SIDEBAR, SIDEBAR_WIDTH).home).toBe(false);
  });
});

describe("dragging a tab in the pane (2026-12-09)", () => {
  const order = ["a", "b", "c", "d"];
  test("the top half of a tab drops before it, the bottom half after it", () => {
    expect(paneDropBefore(order, "d", "b", false)).toBe("b");
    expect(paneDropBefore(order, "d", "b", true)).toBe("c");
  });
  test("a tab moves down by one, which a drop always before the target never allowed", () => {
    expect(paneDropBefore(order, "a", "b", true)).toBe("c");
  });
  test("below the last tab goes to the end", () => {
    expect(paneDropBefore(order, "a", "d", true)).toBeNull();
    expect(paneDropBefore(order, "d", "c", true)).toBeNull();
  });
});

// 2026-12-09, Campton: opening a pinned site made its tile vanish from the pane (YouTube). With the
// tab row on, the tile stays and lights up; it only steps aside where the pinned tab has its own tile.
describe("pinned site tiles stay when their page is open", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../browser/Sidebar.tsx"), "utf8") as string;
  test("only a pinned tab drawn as its own tile hides the bookmark tile", () => {
    expect(src).toContain("const openUrls = new Set(stack || !props.pinsInRow ? m.pinned.map((t) => t.url) : []);");
  });
  test("an open tile is lit on screen and dotted when loaded", () => {
    expect(src).toContain("active={!!open && open === s.activeTab} live={loaded}");
    expect(src).toContain('${live && !active ? " is-live" : ""}');
  });
});

// 2026-12-10, Campton: "the pinned tabs in browser, when opened, dont show in the left pane tabs",
// then: only once opened from its pin, with an X to close it. Loaded in the background isn't enough.
describe("opened pinned tabs list in the pane", () => {
  const { openPinned } = require("../browser/model") as typeof import("../browser/model");
  const tab = (id: string, life: "live" | "sleeping") => ({ id, life, pinned: true }) as unknown as import("../browser/api").Tab;
  const pins = [tab("a", "sleeping"), tab("b", "live"), tab("c", "live")];
  test("only the one on screen, or opened from its pin and still awake", () => {
    expect(openPinned(pins, null).map((t) => t.id)).toEqual([]);
    expect(openPinned(pins, "a").map((t) => t.id)).toEqual(["a"]);
    expect(openPinned(pins, null, new Set(["c"])).map((t) => t.id)).toEqual(["c"]);
  });
  test("closed (asleep again) it leaves the list", () => {
    expect(openPinned(pins, null, new Set(["a"])).map((t) => t.id)).toEqual([]);
  });
  test("the pane draws them above the other tabs with the X always showing", () => {
    const fs = require("node:fs"), path = require("node:path");
    expect(fs.readFileSync(path.join(__dirname, "../browser/Sidebar.tsx"), "utf8")).toContain("props.pinsInRow && pinnedOpen.length");
    expect(fs.readFileSync(path.join(__dirname, "../browser/Browser.css"), "utf8")).toContain(".lb-section-pinned .lb-tab-x { opacity: 1; }");
  });
});

describe("a locked space", () => {
  const view = (unlocked: string[], activeSpace = "s2"): BrowserView => ({
    state: state(
      [tab("a"), tab("b"), tab("p", { spaceId: "s2", title: "My bank", audible: true }), tab("q", { spaceId: "s2" })],
      {
        spaces: [{ id: "s1", name: "Work", profile: "p1" }, { id: "s2", name: "Private", profile: "p2", locked: true }],
        folders: [{ id: "f1", spaceId: "s1", name: "Errands", collapsed: true }, { id: "f2", spaceId: "s2", name: "Money", collapsed: false }],
        splits: [{ left: "a", right: "b", ratio: 0.5 }, { left: "p", right: "q", ratio: 0.5 }],
        activeSpace, activeTab: activeSpace === "s2" ? "p" : "a",
        closed: [{ tab: tab("c", { title: "Closed at work" }), closedMs: 1 }, { tab: tab("d", { spaceId: "s2", title: "Closed at the bank" }), closedMs: 2 }],
      },
    ),
    bookmarked: true, live: ["a"], downloads: [], unlocked, pip: "p",
  });

  test("nothing in it is shown anywhere until it is unlocked", () => {
    const v = shownView(view([]));
    expect(v.state.tabs.map((t) => t.id)).toEqual(["a", "b"]);
    expect(v.state.folders.map((f) => f.id)).toEqual(["f1"]);
    expect(v.state.splits?.map((x) => x.left)).toEqual(["a"]);
    expect([v.state.activeTab, v.pip, v.bookmarked]).toEqual([null, null, false]);
    expect(v.state.closed?.map((c) => c.tab.id)).toEqual(["c"]);
    expect(JSON.stringify(v)).not.toContain("bank");
    expect(sidebarModel(v.state).count).toBe(0);
    // The space itself stays in the list, to unlock.
    expect(v.state.spaces.map((x) => x.name)).toEqual(["Work", "Private"]);
  });

  test("it is left out from another space too, which keeps its own open tab", () => {
    const v = shownView(view([], "s1"));
    expect([v.state.activeTab, v.bookmarked, v.state.tabs.length]).toEqual(["a", true, 2]);
  });

  test("once unlocked, and with no lock anywhere, the view is the very same one", () => {
    const open = view(["s2"]);
    expect(shownView(open)).toBe(open);
  });
});
