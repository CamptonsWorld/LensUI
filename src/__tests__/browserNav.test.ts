import { describe, expect, test } from "bun:test";
import type { BrowserState, Tab } from "../browser/api";
import { cycleTab, errorInfo, fileName, groupByDay, matchScore, mostUsed, navFromStatus, shortHost, statusEvery, suggestions, tabAt, topSites, zoomStep } from "../browser/nav";

const tab = (id: string, url: string, title: string, o: Partial<Tab> = {}): Tab => ({
  id, spaceId: "s1", url, title, pinned: false, muted: false, audible: false, life: "live", lastActiveMs: 0, order: 0, zoom: 1, scrollY: 0, ...o,
});
const state = (tabs: Tab[], activeTab: string | null): BrowserState => ({
  version: 1, spaces: [{ id: "s1", name: "A", profile: "p" }], folders: [], tabs, activeSpace: "s1", activeTab, bookmarks: [],
  settings: { sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://d.test/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1 }, nextId: 9,
});

describe("toolbar state", () => {
  test("no status means nothing is enabled", () => {
    expect(navFromStatus(null)).toEqual({ canBack: false, canForward: false, loading: false, error: "", hasVideo: false, hasLogin: false, videoPlaying: false });
  });
  test("loading until the document is complete", () => {
    expect(navFromStatus({ ready: "loading" }).loading).toBe(true);
    expect(navFromStatus({ ready: "interactive", canBack: true }).canBack).toBe(true);
    expect(navFromStatus({ ready: "complete" }).loading).toBe(false);
  });
  test("an error page is not 'loading'", () => {
    const n = navFromStatus({ ready: "loading", error: " ERR_NAME_NOT_RESOLVED " });
    expect(n.loading).toBe(false);
    expect(n.error).toBe("ERR_NAME_NOT_RESOLVED");
  });
});

describe("error pages", () => {
  test("each family gets its own words", () => {
    expect(errorInfo("ERR_INTERNET_DISCONNECTED", "https://a.test").kind).toBe("offline");
    expect(errorInfo("ERR_NAME_NOT_RESOLVED", "https://a.test").kind).toBe("dns");
    expect(errorInfo("ERR_CONNECTION_REFUSED", "https://a.test").kind).toBe("refused");
    expect(errorInfo("ERR_TIMED_OUT", "https://a.test").kind).toBe("timeout");
    expect(errorInfo("ERR_BLOCKED_BY_CLIENT", "https://a.test").kind).toBe("blocked");
    expect(errorInfo("ERR_SOMETHING_NEW", "https://a.test").kind).toBe("other");
  });
  test("certificate problems are marked unsafe and name the site", () => {
    const e = errorInfo("ERR_CERT_DATE_INVALID", "https://www.bank.test/login");
    expect(e.unsafe).toBe(true);
    expect(e.body).toContain("bank.test");
  });
  test("being offline wins over the code", () => {
    expect(errorInfo("ERR_NAME_NOT_RESOLVED", "https://a.test", false).kind).toBe("offline");
  });
});

describe("address suggestions", () => {
  const src = {
    tabs: [tab("t1", "https://tables.example/harbor", "Harbor & Vine"), tab("t2", "https://news.test/", "News")],
    bookmarks: [{ id: "b1", url: "https://harborkitchen.example/", title: "Harbour Kitchen", createdMs: 1 }],
    history: [
      { url: "https://tables.example/harbor", title: "Harbor & Vine", lastVisitMs: 1, visits: 3 },
      { url: "https://maps.test/harbor-road", title: "Harbor Road", lastVisitMs: 1, visits: 1 },
    ],
    activeTab: "t2",
  };
  test("first row is what Enter does", () => {
    expect(suggestions("harbor", src)[0]).toMatchObject({ kind: "search", value: "harbor" });
    expect(suggestions("example.com", src)[0]).toMatchObject({ kind: "url", value: "https://example.com" });
  });
  test("an open tab is offered once, as a switch, ahead of history", () => {
    const rows = suggestions("harbor", src);
    expect(rows[1]).toMatchObject({ kind: "tab", value: "t1" });
    expect(rows.filter((r) => r.url === "https://tables.example/harbor").length).toBe(1);
    expect(rows.map((r) => r.kind)).toEqual(["search", "tab", "bookmark", "history"]);
  });
  test("the active tab is never suggested", () => {
    expect(suggestions("news", src).some((r) => r.kind === "tab")).toBe(false);
  });
  test("ask only when the AI helper allows it", () => {
    expect(suggestions("ask what is this", { ...src, ask: true })[0].kind).toBe("ask");
    expect(suggestions("ask what is this", src)[0]).toMatchObject({ kind: "search", value: "ask what is this" });
  });
  test("empty input gives nothing; the limit holds", () => {
    expect(suggestions("  ", src)).toEqual([]);
    expect(suggestions("e", { ...src, limit: 2 }).length).toBe(2);
  });
  test("host prefix beats a title word beats a substring", () => {
    expect(matchScore("tab", "https://www.tables.example/", "x")).toBe(3);
    expect(matchScore("vine", "https://a.test/", "Harbor & Vine")).toBe(2);
    expect(matchScore("arb", "https://a.test/", "Harbor")).toBe(1);
    expect(matchScore("zzz", "https://a.test/", "Harbor")).toBe(0);
  });
});

describe("tabs by keyboard", () => {
  const s = state([tab("a", "https://a.test", "A", { order: 2 }), tab("b", "https://b.test", "B", { order: 1 }), tab("p", "https://p.test", "P", { order: 9, pinned: true }), tab("z", "https://z.test", "Z", { order: 0, archivedMs: 5 })], "b");
  test("order is pinned first, then by position; archived tabs are skipped", () => {
    expect(cycleTab(s, 1)).toBe("a");
    expect(cycleTab(s, -1)).toBe("p");
    expect(cycleTab({ ...s, activeTab: "a" }, 1)).toBe("p");
  });
  test("Ctrl+1 is the first tab, Ctrl+9 the last, the current tab is a no-op", () => {
    expect(tabAt(s, 1)).toBe("p");
    expect(tabAt(s, 2)).toBe(null);
    expect(tabAt(s, 9)).toBe("a");
    expect(tabAt(s, 7)).toBe(null);
  });
  test("one tab has nowhere to cycle", () => {
    expect(cycleTab(state([tab("a", "https://a.test", "A")], "a"), 1)).toBe(null);
  });
});

describe("zoom, history, downloads", () => {
  test("zoom walks the usual browser steps and stops at the ends", () => {
    expect(zoomStep(1, 1)).toBe(1.1);
    expect(zoomStep(1, -1)).toBe(0.9);
    expect(zoomStep(1.2, 1)).toBe(1.25);
    expect(zoomStep(5, 1)).toBe(5);
    expect(zoomStep(0.25, -1)).toBe(0.25);
  });
  test("history groups by day, newest first", () => {
    const now = new Date(2026, 10, 23, 15).getTime();
    const g = groupByDay([
      { url: "https://a.test", title: "A", lastVisitMs: now - 3600_000, visits: 1 },
      { url: "https://b.test", title: "B", lastVisitMs: now - 26 * 3600_000, visits: 1 },
      { url: "https://c.test", title: "C", lastVisitMs: now - 60_000, visits: 1 },
    ], now);
    expect(g.map((x) => x.label)).toEqual(["Today", "Yesterday"]);
    expect(g[0].items.map((x) => x.title)).toEqual(["C", "A"]);
  });
  test("top sites: one per host, the most visited page stands for it", () => {
    const t = topSites([
      { url: "https://www.a.test/x", title: "X", lastVisitMs: 1, visits: 2 },
      { url: "https://a.test/y", title: "Y", lastVisitMs: 1, visits: 5 },
      { url: "https://b.test/", title: "B", lastVisitMs: 1, visits: 6 },
    ]);
    expect(t).toEqual([{ host: "a.test", url: "https://a.test/y", title: "Y", visits: 7 }, { host: "b.test", url: "https://b.test/", title: "B", visits: 6 }]);
  });
  test("most used: top sites first, bookmarks fill the row, each site once", () => {
    const hist = [
      { url: "https://a.test/", title: "A", lastVisitMs: 1, visits: 9 },
      { url: "https://github.com/x", title: "GH", lastVisitMs: 1, visits: 4 },
    ];
    const marks = [
      { id: "b1", url: "https://www.a.test/inbox", title: "Mail", createdMs: 0 },
      { id: "b2", url: "https://c.test/", title: "Calendar", createdMs: 0 },
      { id: "b3", url: "https://c.test/other", title: "Calendar 2", createdMs: 0 },
      { id: "b4", url: "https://d.test/", title: "", createdMs: 0 },
    ];
    const m = mostUsed(hist, marks);
    expect(m.map((s) => [s.key, s.name, s.bookmarked])).toEqual([["a.test", "Mail", true], ["github.com", "github", false], ["c.test", "Calendar", true], ["d.test", "d.test", true]]);
    expect(mostUsed(hist, marks, [], 2).map((s) => s.key)).toEqual(["a.test", "github.com"]);
  });
  test("most used: hidden sites stay out and the next one takes the spot", () => {
    const hist = [1, 2, 3].map((i) => ({ url: `https://s${i}.test/`, title: "", lastVisitMs: 1, visits: 10 - i }));
    expect(mostUsed(hist, [], ["s1.test"], 2).map((s) => s.key)).toEqual(["s2.test", "s3.test"]);
    expect(mostUsed([], [], ["x"])).toEqual([]);
  });
  test("short host names drop the common endings only", () => {
    expect([shortHost("github.com"), shortHost("docs.rs"), shortHost("localhost")]).toEqual(["github", "docs.rs", "localhost"]);
    expect([shortHost("news.ycombinator.com"), shortHost("dashboard.stripe.com"), shortHost("www.figma.com")]).toEqual(["ycombinator", "stripe", "figma"]);
  });
  test("short host names keep different sites apart", () => {
    const hosts = ["mail.google.com", "docs.google.com", "calendar.google.com", "lens.github.io", "camp.github.io", "lens-ui.vercel.app", "blog.pages.dev", "shop.netlify.app"];
    const names = hosts.map(shortHost);
    expect(names).toEqual(["mail.google", "docs.google", "calendar.google", "lens", "camp", "lens-ui", "blog", "shop"]);
    expect(new Set(names).size).toBe(hosts.length);
    expect([shortHost("app.slack.com"), shortHost("m.youtube.com"), shortHost("github.io")]).toEqual(["slack", "youtube", "github"]);
  });
  test("most used: two tiles with the same short name show their full hosts", () => {
    const hist = ["https://lens.github.io/", "https://lens.vercel.app/", "https://mail.google.com/", "https://docs.google.com/"].map((url, i) => ({ url, title: "", lastVisitMs: 1, visits: 10 - i }));
    expect(mostUsed(hist, []).map((s) => s.name)).toEqual(["lens.github.io", "lens.vercel.app", "mail.google", "docs.google"]);
  });
  test("file names come from Windows paths and URLs", () => {
    expect(fileName("C:\\Users\\me\\Downloads\\report final.pdf")).toBe("report final.pdf");
    expect(fileName("https://a.test/files/My%20File.zip?token=1")).toBe("My File.zip");
  });
});

test("a page that only sits there is asked for its status less often", () => {
  expect(statusEvery(0)).toBe(600);
  expect(statusEvery(9_999)).toBe(600);
  expect(statusEvery(10_000)).toBe(1500);
});
