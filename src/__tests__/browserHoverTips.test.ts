import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { placeTip } from "../browser/HoverTips";

const win = { w: 1440, h: 860 };
const pill = { w: 80, h: 32 };

describe("Hover tooltips", () => {
  test("a pane control gets its pill below when there is room", () => {
    const r = placeTip({ left: 20, top: 120, right: 60, bottom: 160 }, pill, win, { left: 272, top: 56, right: 1440, bottom: 860 });
    expect(r.side).toBe("below");
    expect(r.y).toBe(168);
  });

  test("a top-row control never puts its pill over the page", () => {
    const page = { left: 272, top: 56, right: 1440, bottom: 860 };
    const r = placeTip({ left: 380, top: 9, right: 418, bottom: 47 }, pill, win, page);
    expect(r.side).toBe("right");
    expect(r.y + pill.h).toBeLessThanOrEqual(56);
  });

  test("a foot key at the bottom goes above, kept inside the window", () => {
    const r = placeTip({ left: 10, top: 812, right: 50, bottom: 852 }, { w: 200, h: 32 }, win, { left: 272, top: 56, right: 1440, bottom: 860 });
    expect(r.side).toBe("above");
    expect(r.x).toBeGreaterThanOrEqual(6);
  });

  test("the frame mounts one tooltip layer and never a native title", () => {
    const src = readFileSync("src/browser/BrowserSurface.tsx", "utf8");
    expect(src).toContain("<HoverTips root={rootRef} />");
    expect(readFileSync("src/browser/HoverTips.tsx", "utf8")).not.toMatch(/\btitle=/);
  });

  test("the page runs to the bottom and right edges with no frame line", () => {
    const css = readFileSync("src/browser/frameLook.css", "utf8");
    expect(css).toContain(".lb-root .lb-page { margin: 0; border-radius: 0; box-shadow: none; }");
    expect(readFileSync("src/browser/bolder.css", "utf8")).toContain("::-webkit-scrollbar-button { display: none");
  });
});
