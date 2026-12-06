import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ArchivedTab, BrowserState, HistoryEntry, Tab } from "../browser/api";
import {
  actionScore, available, closeBelowIds, COMMANDS, commandCtx, liveActions, outcomeFor, openTabFor, PANE_COMMANDS, paletteRows, parseScope, planCommand, shortcutGroups,
  type PaletteSource,
} from "../browser/commands";
import { PANES } from "../browser/settings/panes";

const NOW = 1_763_830_000_000;
const tab = (id: string, url: string, title: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", url, title, pinned: false, muted: false, audible: false, life: "live", lastActiveMs: NOW - 60_000, order: 0, zoom: 1, scrollY: 0, ...o,
});
const base = (): BrowserState => ({
  version: 1,
  spaces: [
    { id: "s1", name: "Work", profile: "p1" },
    { id: "s2", name: "Home", profile: "p2" },
    { id: "s3", name: "Private", profile: "p3", locked: true },
  ],
  folders: [],
  tabs: [
    tab("t1", "https://mail.example/", "Inbox", { order: 0, pinned: true }),
    tab("t2", "https://github.com/lens/pulls", "Pull requests", { order: 1 }),
    tab("t3", "https://tables.example/harbor", "Harbor & Vine", { order: 2 }),
    tab("t4", "https://news.ycombinator.com/", "Hacker News", { order: 3, audible: true }),
    tab("t5", "https://docs.example/plan", "Weekly plan", { order: 4, life: "sleeping" }),
    tab("h1", "https://recipes.example/pie", "Apple pie", { spaceId: "s2", order: 0 }),
    tab("p1", "https://bank.example/", "Bank", { spaceId: "s3", order: 0 }),
  ],
  activeSpace: "s1",
  activeTab: "t3",
  bookmarks: [
    { id: "b1", url: "https://calendar.example/", title: "Calendar", createdMs: NOW - 10 },
    { id: "b2", url: "https://github.com/lens/pulls", title: "PRs", createdMs: NOW },
  ],
  settings: { sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://d.test/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1 },
  nextId: 9,
  closed: [{ tab: tab("c1", "https://weather.example/", "Weather"), closedMs: NOW - 5 }],
});
const history: HistoryEntry[] = [
  { url: "https://harbor.example/menu", title: "Harbor menu", visits: 4, lastVisitMs: NOW - 1000 } as HistoryEntry,
  { url: "https://github.com/lens/pulls", title: "Pull requests", visits: 20, lastVisitMs: NOW - 1000 } as HistoryEntry,
];
const archived: ArchivedTab[] = [{ id: "a1", url: "https://archive.example/old", title: "Old harbor notes", archivedMs: NOW - 9, space: "s1" }];
const src = (s = base(), o: Partial<PaletteSource> = {}): PaletteSource => ({ state: s, history, archived, ctx: commandCtx(s, { aiOn: true, lastUsed: "t2" }), now: NOW, ...o });

describe("the catalogue", () => {
  test("ids are unique and every row has a label and a group", () => {
    const ids = [...COMMANDS, ...PANE_COMMANDS].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COMMANDS) expect(c.label.length).toBeGreaterThan(0);
  });
  test("about 40 actions, plus one row per Settings pane", () => {
    expect(COMMANDS.filter((c) => !c.listOnly).length).toBeGreaterThanOrEqual(35);
    expect(PANE_COMMANDS.length).toBe(PANES.length);
    expect(PANE_COMMANDS.find((c) => c.id === "settings:privacy")?.label).toBe("Settings › Privacy");
  });
  test("labels follow the voice: sentence case, no exclamation marks, no em dashes", () => {
    for (const c of [...COMMANDS, ...PANE_COMMANDS]) {
      expect(c.label).not.toMatch(/[!—]/);
      const words = c.label.replace(/^Settings › /, "").split(" ").slice(1);
      for (const w of words) if (!["Lens", "Settings", "PgUp", "PgDn"].includes(w)) expect(w).toBe(w === w.toUpperCase() && w.length > 1 ? w : w.toLowerCase());
    }
  });
  test("every shortcut the frame handles is the same key in the catalogue", () => {
    const surface = readFileSync(join(import.meta.dir, "../browser/BrowserSurface.tsx"), "utf8");
    const frame = new Set([...surface.matchAll(/"((?:ctrl|alt)\+[^"]+|f\d+)"/g)].map((m) => m[1]));
    for (const c of COMMANDS) if (c.combo) expect(frame.has(c.combo)).toBe(true);
  });
  test("the page agent forwards the palette keys and Ctrl releasing", () => {
    const agent = readFileSync(join(import.meta.dir, "../../src-tauri/src/browser/page_agent.js"), "utf8");
    for (const k of ["ctrl+k", "ctrl+e", "ctrl+/"]) expect(agent).toContain(`"${k}": 1`);
    expect(agent).toContain('"ctrl-up"');
  });
});

describe("what can run now", () => {
  test("mute or unmute, pin or unpin, never both", () => {
    const s = base();
    let ctx = commandCtx(s);
    expect(available(COMMANDS.find((c) => c.id === "mute")!, ctx)).toBe(true);
    expect(available(COMMANDS.find((c) => c.id === "unmute")!, ctx)).toBe(false);
    s.tabs = s.tabs.map((t) => (t.id === "t3" ? { ...t, muted: true, pinned: true } : t));
    ctx = commandCtx(s);
    expect(available(COMMANDS.find((c) => c.id === "unmute")!, ctx)).toBe(true);
    expect(available(COMMANDS.find((c) => c.id === "unpin")!, ctx)).toBe(true);
    expect(available(COMMANDS.find((c) => c.id === "pin")!, ctx)).toBe(false);
  });
  test("Ask Lens only when the AI is on", () => {
    const s = base();
    expect(liveActions(s, commandCtx(s, { aiOn: false })).some((c) => c.id === "ask")).toBe(false);
    expect(liveActions(s, commandCtx(s, { aiOn: true })).some((c) => c.id === "ask")).toBe(true);
  });
  test("close tabs below skips pinned tabs and counts the row from the active tab", () => {
    expect(closeBelowIds(base())).toEqual(["t4", "t5"]);
    expect(commandCtx(base()).below).toBe(2);
  });
  test("each space but the active one gets a Go to row", () => {
    const ids = liveActions(base(), commandCtx(base())).map((c) => c.id);
    expect(ids).toContain("space:s2");
    expect(ids).not.toContain("space:s1");
  });
});

describe("what an action does", () => {
  const s = base();
  const ctx = commandCtx(s, { lastUsed: "t2" });
  test("shortcut actions go through the frame's own handler", () => {
    expect(planCommand("new-tab", s, ctx)).toEqual([{ do: "combo", key: "ctrl+t" }]);
    expect(planCommand("zoom-in", s, ctx)).toEqual([{ do: "combo", key: "ctrl+=" }]);
  });
  test("mute other tabs mutes only the ones playing", () => {
    expect(planCommand("mute-others", s, ctx)).toEqual([{ do: "tab", op: "mute", ids: ["t4"] }]);
  });
  test("putting this tab to sleep goes to the last used tab first", () => {
    expect(planCommand("sleep", s, ctx)).toEqual([{ do: "tab", op: "activate", ids: ["t2"] }, { do: "tab", op: "sleep", ids: ["t3"] }]);
  });
  test("close other tabs keeps pinned tabs", () => {
    expect(planCommand("close-others", s, ctx)).toEqual([{ do: "tab", op: "close", ids: ["t2", "t4", "t5"] }]);
  });
  test("settings panes, spaces and the side-by-side picker", () => {
    expect(planCommand("settings:privacy", s, ctx)).toEqual([{ do: "settings", pane: "privacy" }]);
    expect(planCommand("space:s2", s, ctx)).toEqual([{ do: "space", id: "s2" }]);
    expect(planCommand("split-with", s, ctx)).toEqual([{ do: "pick", mode: "split" }]);
  });
  test("an action that can't run does nothing", () => {
    expect(planCommand("unmute", s, ctx)).toEqual([]);
    expect(planCommand("nope", s, ctx)).toEqual([]);
  });
});

describe("scopes", () => {
  test("@tabs, @bookmarks, @history and > for actions", () => {
    expect(parseScope("@tabs harbor")).toEqual({ scope: "tabs", rest: "harbor" });
    expect(parseScope("@bookmarks ")).toEqual({ scope: "bookmarks", rest: "" });
    expect(parseScope("@h pie")).toEqual({ scope: "history", rest: "pie" });
    expect(parseScope("> mute")).toEqual({ scope: "actions", rest: "mute" });
    expect(parseScope(">zoom")).toEqual({ scope: "actions", rest: "zoom" });
  });
  test("not a scope until it is finished with a space", () => {
    expect(parseScope("@tabs")).toBe(null);
    expect(parseScope("@nope x")).toBe(null);
    expect(parseScope("harbor")).toBe(null);
  });
  test("typing @ offers the scopes", () => {
    expect(paletteRows("@", "all", src()).map((r) => r.id)).toEqual(["tabs", "bookmarks", "history"]);
    expect(paletteRows("@b", "all", src()).map((r) => r.id)).toEqual(["bookmarks"]);
  });
});

describe("rows", () => {
  test("nothing typed: recent tabs, recently closed, then actions", () => {
    const rows = paletteRows("", "all", src(base(), { recent: ["t3", "t4", "t2"] }));
    expect(rows[0]).toMatchObject({ kind: "tab", id: "t4", section: "Recent tabs" });
    expect(rows.find((r) => r.kind === "closed")?.section).toBe("Recently closed");
    expect(rows.some((r) => r.kind === "action" && r.id === "new-tab")).toBe(true);
    expect(rows.some((r) => r.id === "t3")).toBe(false); // the tab you're on
  });
  test("tabs in other spaces are found and say where they are; locked spaces stay hidden", () => {
    const rows = paletteRows("pie", "all", src());
    expect(rows[0]).toMatchObject({ kind: "tab", id: "h1", spaceId: "s2", detail: "Switch to tab in Home" });
    expect(paletteRows("bank", "all", src()).some((r) => r.kind === "tab")).toBe(false);
    expect(paletteRows("bank", "all", src(base(), { unlocked: ["s3"] }))[0]).toMatchObject({ kind: "tab", id: "p1" });
  });
  test("an open tab beats the bookmark and history row for the same page", () => {
    const rows = paletteRows("pull", "all", src());
    expect(rows[0]).toMatchObject({ kind: "tab", id: "t2" });
    expect(rows.filter((r) => r.url === "https://github.com/lens/pulls").length).toBe(1);
  });
  test("actions are found by label and by the words people use", () => {
    expect(paletteRows("mute", "all", src())[0]).toMatchObject({ kind: "action", id: "mute" });
    expect(paletteRows("silence", "actions", src()).map((r) => r.id)).toContain("mute-others");
    expect(paletteRows("privacy", "actions", src())[0]).toMatchObject({ id: "settings:privacy" });
    expect(actionScore("sid", { label: "Side by side with…" })).toBe(3);
    expect(actionScore("by side", { label: "Side by side with…" })).toBe(2.5);
    expect(actionScore("zzz", { label: "Zoom in" })).toBe(0);
  });
  test("closed and archived tabs, history and bookmarks all answer", () => {
    expect(paletteRows("weather", "all", src()).some((r) => r.kind === "closed")).toBe(true);
    expect(paletteRows("old harbor", "tabs", src()).some((r) => r.kind === "archived")).toBe(true);
    expect(paletteRows("menu", "history", src())[0]).toMatchObject({ kind: "history" });
    expect(paletteRows("calendar", "bookmarks", src())[0]).toMatchObject({ kind: "bookmark", id: "b1" });
  });
  test("a scope keeps other kinds out", () => {
    expect(paletteRows("harbor", "history", src()).every((r) => r.kind === "history")).toBe(true);
    expect(paletteRows("mute", "tabs", src()).some((r) => r.kind === "action")).toBe(false);
  });
  test("the text itself: Go to for an address, Search at the end otherwise", () => {
    expect(paletteRows("example.org", "all", src())[0]).toMatchObject({ kind: "go", id: "https://example.org", detail: "Go to site" });
    const rows = paletteRows("harbor", "all", src());
    expect(rows[rows.length - 1]).toMatchObject({ kind: "go", id: "harbor", detail: "Search the web" });
  });
  test("side-by-side picking lists this space's other tabs", () => {
    const rows = paletteRows("", "all", src(base(), { mode: "split" }));
    expect(rows.every((r) => r.kind === "tab" && !r.spaceId)).toBe(true);
    expect(rows.some((r) => r.id === "t3")).toBe(false);
  });
});

describe("picking", () => {
  test("Enter switches to a tab, opens a page, or runs an action", () => {
    expect(outcomeFor({ kind: "tab", key: "", title: "", detail: "", id: "h1", spaceId: "s2" }, src())).toEqual({ type: "tab", id: "h1", spaceId: "s2" });
    expect(outcomeFor({ kind: "history", key: "", title: "", detail: "", id: "x", url: "https://harbor.example/menu" }, src())).toEqual({ type: "open", text: "https://harbor.example/menu" });
    expect(outcomeFor({ kind: "archived", key: "", title: "", detail: "", id: "a1" }, src())).toEqual({ type: "unarchive", id: "a1" });
    expect(outcomeFor({ kind: "action", key: "", title: "", detail: "", id: "new-tab" }, src())).toEqual({ type: "steps", steps: [{ do: "combo", key: "ctrl+t" }] });
    expect(outcomeFor(undefined, src())).toEqual({ type: "none" });
  });
  test("Ctrl+Enter on a bookmark switches to the tab already showing it", () => {
    const row = paletteRows("prs", "bookmarks", src())[0];
    expect(outcomeFor(row, src())).toEqual({ type: "open", text: "https://github.com/lens/pulls" });
    expect(outcomeFor(row, src(), { switchTab: true })).toEqual({ type: "tab", id: "t2" });
    expect(openTabFor({ kind: "history", key: "", title: "", detail: "", id: "", url: "https://nowhere.example/" }, src())).toBe(null);
  });
  test("in the side-by-side picker, a tab goes beside this one", () => {
    expect(outcomeFor({ kind: "tab", key: "", title: "", detail: "", id: "t2" }, src(base(), { mode: "split" }))).toEqual({ type: "split", other: "t2" });
  });
});

describe("the keyboard shortcuts list", () => {
  test("drawn from the catalogue, grouped, each key once", () => {
    const groups = shortcutGroups();
    expect(groups[0].group).toBe("Tabs");
    const all = groups.flatMap((g) => g.items);
    expect(all.find((i) => i.id === "palette")?.keys).toEqual(["Ctrl+K", "Ctrl+E"]);
    expect(all.find((i) => i.id === "shortcuts")?.keys).toEqual(["Ctrl+/"]);
    expect(all.some((i) => i.id === "unbookmark" || i.id === "split-close")).toBe(false);
  });
  test("filters by label, words or key", () => {
    expect(shortcutGroups("zoom").flatMap((g) => g.items.map((i) => i.id))).toEqual(["zoom-in", "zoom-out", "zoom-reset"]);
    expect(shortcutGroups("ctrl+j").flatMap((g) => g.items.map((i) => i.id))).toEqual(["downloads"]);
  });
});

describe("ranking details", () => {
  test("the page you're on isn't offered again as history", () => {
    expect(paletteRows("harbor", "all", src()).some((r) => r.url === "https://tables.example/harbor")).toBe(false);
  });
  test("an open tab outranks a page visited often", () => {
    const s = base();
    const hist: HistoryEntry[] = [{ url: "https://hackaday.example/", title: "Hackaday", visits: 99, lastVisitMs: NOW } as HistoryEntry];
    const rows = paletteRows("hack", "all", { ...src(s), history: hist });
    expect(rows[0]).toMatchObject({ kind: "tab", id: "t4" });
  });
});
