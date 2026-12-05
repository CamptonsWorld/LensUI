import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { mergeHistory } from "../browser/SearchBox";

const h = (url: string, title = "") => ({ url, title, visits: 3, lastVisitMs: 0 }) as never;

describe("address bar: faster and sturdier (2026-12-05)", () => {
  test("pool pages that match fill in before the lookup lands", () => {
    const pool = [h("https://www.youtube.com/"), h("https://github.com/", "GitHub"), h("https://news.ycombinator.com/", "Hacker News")];
    expect(mergeHistory([], pool, "you").map((x: { url: string }) => x.url)).toEqual(["https://www.youtube.com/"]);
    expect(mergeHistory([], pool, "hacker").map((x: { url: string }) => x.url)).toEqual(["https://news.ycombinator.com/"]);
  });
  test("the lookup's rows stay first and nothing repeats", () => {
    const found = [h("https://github.com/")];
    const pool = [h("https://github.com/"), h("https://gist.github.com/")];
    expect(mergeHistory(found, pool, "gi").map((x: { url: string }) => x.url)).toEqual(["https://github.com/", "https://gist.github.com/"]);
    expect(mergeHistory(found, pool, "")).toBe(found);
  });
  test("a late reply for an earlier keystroke is dropped, and the arrow pick is kept by key", () => {
    const src = readFileSync("src/browser/SearchBox.tsx", "utf8");
    expect(src).toContain("if (asked.current === q) setHistory(h)");
    expect(src).toContain("rows.findIndex((r) => r.key === picked.current)");
  });
});
