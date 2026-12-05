// The search box's ranking: frecency, typos, inline completion, and the rows it builds.
import { describe, expect, test } from "bun:test";
import type { HistoryEntry, Tab } from "../browser/api";
import { defaultRow, suggestions } from "../browser/nav";
import { editDistance, frecency, fuzzyMatch, fuzzyPrefix, inlineComplete, knownSites } from "../browser/omni/rank";

const NOW = Date.UTC(2026, 11, 5, 16, 0);
const DAY = 86_400_000;
const h = (url: string, title: string, visits: number, daysAgo: number): HistoryEntry => ({ url, title, visits, lastVisitMs: NOW - daysAgo * DAY });
const tab = (id: string, url: string, title: string): Tab => ({ id, url, title, spaceId: "s1", pinned: false, order: 0 }) as unknown as Tab;

describe("frecency", () => {
  test("recent visits count for more than old ones", () => {
    expect(frecency(3, NOW - DAY, NOW)).toBe(300);
    expect(frecency(3, NOW - 100 * DAY, NOW)).toBe(30);
    expect(frecency(10, NOW - 200 * DAY, NOW)).toBeLessThan(frecency(2, NOW, NOW));
  });
});

describe("typos", () => {
  test("edit distance counts a swap as one", () => {
    expect(editDistance("youtube", "yotuube")).toBe(1);
    expect(editDistance("gogle", "google")).toBe(1);
    expect(editDistance("abc", "xyz")).toBe(3);
  });
  test("forgives a slip in longer words only", () => {
    expect(fuzzyPrefix("yotube", "youtube")).toBe(true);
    expect(fuzzyPrefix("wikipeda", "wikipedia")).toBe(true);
    expect(fuzzyPrefix("ab", "ac")).toBe(false);
    expect(fuzzyPrefix("netflx", "github")).toBe(false);
    expect(fuzzyMatch("harbr", "harborandvine.example", "")).toBe(true);
    expect(fuzzyMatch("harbor menu", "harborandvine.example", "")).toBe(false);
  });
});

describe("inline completion", () => {
  const hist = [{ url: "https://github.com/anthropics/claude", weight: 400 }, { url: "https://www.gitlab.com/x", weight: 50 }, { url: "https://news.ycombinator.com/item?id=1", weight: 200 }];
  test("completes to the site people go to most", () => {
    expect(inlineComplete("gi", hist)).toBe("github.com");
    expect(inlineComplete("gitl", hist)).toBe("gitlab.com");
    expect(inlineComplete("news", hist)).toBe("news.ycombinator.com");
  });
  test("keeps what was typed, case and www included", () => {
    expect(inlineComplete("GI", hist)).toBe("GIthub.com");
    expect(inlineComplete("www.gi", hist)).toBe("www.github.com");
    expect(inlineComplete("https://gi", hist)).toBe("https://github.com");
  });
  test("paths complete one part at a time", () => {
    expect(inlineComplete("github.com/", hist)).toBe("github.com/anthropics/");
    expect(inlineComplete("github.com/anthropics/c", hist)).toBe("github.com/anthropics/claude");
  });
  test("well-known sites from 2 letters on a fresh install", () => {
    expect(inlineComplete("y", [])).toBe("");
    expect(inlineComplete("yo", [])).toBe("youtube.com");
    expect(inlineComplete("wiki", [])).toBe("wikipedia.org");
    expect(inlineComplete("yo", [], { known: false })).toBe("");
  });
  test("never completes searches, bangs or finished text", () => {
    expect(inlineComplete("best pizza", hist)).toBe("");
    expect(inlineComplete("!yt", hist)).toBe("");
    expect(inlineComplete("github.com", hist)).toBe("");
    expect(inlineComplete("", hist)).toBe("");
  });
  test("known sites by name, nickname or near miss", () => {
    expect(knownSites("youtube")[0]).toBe("youtube.com");
    expect(knownSites("yt")[0]).toBe("youtube.com");
    expect(knownSites("yotube")[0]).toBe("youtube.com");
    expect(knownSites("twitter")[0]).toBe("x.com");
    expect(knownSites("a")).toEqual([]);
  });
});

describe("rows", () => {
  const history = [h("https://harborandvine.example/menu", "Harbor & Vine · Menu", 9, 1), h("https://harborkitchen.example/", "Harbour Kitchen", 1, 120)];
  const src = { tabs: [tab("t1", "https://maps.example/harbor", "Harbor Road – Maps"), tab("t2", "https://news.example", "News")], bookmarks: [], history, activeTab: "t2", now: NOW, here: "Europe/London", locale: "en-US" };

  test("an answer card heads the list, and Enter starts on the row below it", () => {
    const rows = suggestions("12*12", src);
    expect(rows[0]).toMatchObject({ kind: "answer", title: "144" });
    expect(rows[1]).toMatchObject({ kind: "search", value: "12*12" });
    expect(defaultRow(rows)).toBe(1);
    expect(defaultRow(suggestions("harbor", src))).toBe(0);
  });
  test("where is Peru shows the place with a map", () => {
    const rows = suggestions("where is peru", src);
    expect(rows[0].answer).toMatchObject({ kind: "place", title: "Peru" });
    expect(rows[0].url).toContain("openstreetmap.org");
  });
  test("a bang replaces the search row", () => {
    const rows = suggestions("!w oysters", src);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "url", title: "Search Wikipedia for oysters", detail: "!w" });
  });
  test("open tabs first, then frecency, typos forgiven", () => {
    const rows = suggestions("harbr", src);
    expect(rows.map((r) => r.kind)).toEqual(["search", "tab", "history", "history"]);
    expect(rows[2].title).toBe("Harbor & Vine · Menu");
    expect(rows[2].removable).toBe(true);
  });
  test("well-known sites when there is no history", () => {
    const rows = suggestions("youtube", { ...src, history: [] });
    expect(rows[1]).toMatchObject({ kind: "site", value: "https://youtube.com", title: "youtube.com" });
    expect(suggestions("youtube", { ...src, history: [], known: false }).some((r) => r.kind === "site")).toBe(false);
    // Somewhere the person goes wins over the bundled entry.
    const mine = suggestions("youtube", { ...src, history: [h("https://www.youtube.com/feed", "YouTube", 40, 0)] });
    expect(mine.filter((r) => r.kind === "site")).toHaveLength(0);
  });
  test("engine suggestions slot in after the best places", () => {
    const rows = suggestions("harbor", { ...src, engine: ["harbor", "harbor freight", "harbor breeze fans"] });
    expect(rows.map((r) => r.kind)).toEqual(["search", "history", "tab", "history", "engine", "engine"]);
    expect(rows.find((r) => r.kind === "engine")?.title).toBe("harbor freight");
  });
  test("with an inline completion, Enter goes there, and searching what was typed is next", () => {
    const yt = [h("https://www.youtube.com/watch?v=1", "Oysters – YouTube", 14, 0), h("https://yoga.example/poses", "Poses", 2, 3)];
    const rows = suggestions("youtube.com", { ...src, history: yt, typed: "yo" });
    expect(rows[0]).toMatchObject({ kind: "url", value: "https://youtube.com" });
    expect(rows[1]).toMatchObject({ kind: "search", value: "yo" });
    expect(rows.some((r) => r.url === "https://yoga.example/poses")).toBe(true);
  });
  test("question words don't stop a page matching", () => {
    const rows = suggestions("where is peru", { ...src, history: [h("https://en.wikipedia.org/wiki/Peru", "Peru – Wikipedia", 2, 1)] });
    expect(rows.map((r) => r.kind)).toEqual(["answer", "search", "history"]);
  });
});
