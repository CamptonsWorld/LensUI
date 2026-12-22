// Stability pass wave 2 (docs/plans/stability-pass.md): checks for the page-side fixes.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { configRetryDelay } from "../hooks/useLensState";

describe("F5: the first config read keeps trying", () => {
  test("quick at first, then every 10 s, never giving up", () => {
    expect([0, 1, 2, 3, 4].map(configRetryDelay)).toEqual([0, 500, 1000, 2000, 4000]);
    expect(configRetryDelay(5)).toBe(10_000);
    expect(configRetryDelay(500)).toBe(10_000);
  });

  test("the loop has no fixed number of tries, and a pushed config ends it", () => {
    const src = readFileSync(new URL("../hooks/useLensState.ts", import.meta.url), "utf8");
    expect(src).not.toContain("attempt < 2");
    expect(src).toContain("for (let attempt = 0; !read && !pushed; attempt++)");
    expect(src).toContain("pushed = pushed ?? event.payload;");
  });
});
