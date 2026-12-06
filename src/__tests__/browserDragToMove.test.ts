import { describe, expect, test } from "bun:test";
import { DRAG_SLOP, isDrag } from "../browser/dragToMove";

describe("address bar drag to move", () => {
  test("a click with a little wobble stays a click", () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(3, 3)).toBe(false);
    expect(isDrag(DRAG_SLOP, 0)).toBe(false);
  });
  test("moving past the slop with the button held is a drag", () => {
    expect(isDrag(DRAG_SLOP + 1, 0)).toBe(true);
    expect(isDrag(-4, 4)).toBe(true);
  });
});

describe("the bare space of a tab list moves the window", () => {
  const { readFileSync } = require("node:fs");
  test("the pane's list and the tab strip take the bare-space drag; tabs and keys keep theirs", () => {
    const { BARE_TAB_SPACE } = require("../browser/dragToMove");
    expect(BARE_TAB_SPACE).toContain(".lb-scroll");
    expect(BARE_TAB_SPACE).toContain(".lb-strip-tabs");
    expect(BARE_TAB_SPACE).not.toContain(".lb-tab,");
    expect(readFileSync("src/browser/Sidebar.tsx", "utf8")).toContain('aria-label="Open tabs" {...bareDrag}>');
    expect(readFileSync("src/browser/TabStrip.tsx", "utf8")).toContain("{...bareDrag}>");
  });
});
