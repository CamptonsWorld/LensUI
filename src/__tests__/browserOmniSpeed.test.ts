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

import { classifyAddress } from "../browser/model";
describe("what Enter does with typed text", () => {
  test("file names and version numbers are searches", () => {
    for (const t of ["readme.md", "node.js", "notes.txt", "3.14", "v1.2.3", "1.2.3"]) expect(classifyAddress(t)?.kind).toBe("search");
  });
  test("real sites still open, with a path or port a file-looking name opens too", () => {
    expect(classifyAddress("example.com")).toEqual({ kind: "url", value: "https://example.com" });
    expect(classifyAddress("docs.rs")).toEqual({ kind: "url", value: "https://docs.rs" });
    expect(classifyAddress("docs.rs/serde")).toEqual({ kind: "url", value: "https://docs.rs/serde" });
    expect(classifyAddress("8.8.8.8")).toEqual({ kind: "url", value: "https://8.8.8.8" });
  });
  test("home network and this PC open over http", () => {
    expect(classifyAddress("192.168.1.1")).toEqual({ kind: "url", value: "http://192.168.1.1" });
    expect(classifyAddress("10.0.0.5:8080/admin")).toEqual({ kind: "url", value: "http://10.0.0.5:8080/admin" });
    expect(classifyAddress("nas.local")).toEqual({ kind: "url", value: "http://nas.local" });
    expect(classifyAddress("localhost:3000")).toEqual({ kind: "url", value: "http://localhost:3000" });
    expect(classifyAddress("172.32.0.1")).toEqual({ kind: "url", value: "https://172.32.0.1" });
  });
});
