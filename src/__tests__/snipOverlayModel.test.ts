// The Snip window: a snip that finished while the page was loading opens, a failed new snip does
// not take an open editor's work, and each snip gets its own editor and its own text reading.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterNoSession, errorTakesTheScreen, readingIsCurrent } from "../snip/overlayModel";

describe("the Snip window with nothing to select", () => {
  test("opens a snip that finished meanwhile", () => {
    expect(afterNoSession("idle", { id: "a" })).toEqual({ do: "open", snip: { id: "a" } });
  });

  test("closes when it shows nothing and nothing waits", () => {
    expect(afterNoSession("idle", null)).toEqual({ do: "close" });
  });

  test("leaves a window that already shows something", () => {
    for (const phase of ["studio", "select", "busy", "error"] as const) {
      expect(afterNoSession(phase, null)).toEqual({ do: "stay" });
      expect(afterNoSession(phase, { id: "a" })).toEqual({ do: "stay" });
    }
  });
});

describe("a snip that fails", () => {
  test("does not take the screen from an open editor", () => {
    expect(errorTakesTheScreen("studio")).toBe(false);
  });

  test("says so everywhere else", () => {
    for (const phase of ["idle", "select", "busy", "error"] as const) expect(errorTakesTheScreen(phase)).toBe(true);
  });
});

describe("one snip, one editor", () => {
  test("a text reading of the snip before is not shown on this one", () => {
    expect(readingIsCurrent("a", "a")).toBe(true);
    expect(readingIsCurrent("a", "b")).toBe(false);
    expect(readingIsCurrent("a", null)).toBe(false);
  });

  test("the editor is made new for each snip", () => {
    const src = readFileSync(join(import.meta.dir, "..", "snip", "Overlay.tsx"), "utf8");
    expect(src).toMatch(/<Studio\s+key=\{phase\.info\.id/);
  });
});
