import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseInset, shelfPoses, SHELF_SETTLE } from "../dock/shelf";

// Pop-outs joined to the Dock open like a shelf (DESIGN.md §5.0.2).
describe("Dock shelf", () => {
  test("parses computed clip-path insets", () => {
    expect(parseInset("none")).toEqual([0, 0, 0, 0]);
    expect(parseInset("inset(-48px -48px 0px -48px)")).toEqual([-48, -48, 0, -48]);
    expect(parseInset("inset(2px -48px)")).toEqual([2, -48, 2, -48]);
    expect(parseInset("inset(0px round 12px)")).toEqual([0, 0, 0, 0]);
  });

  test("rises from the Dock's edge: far side clipped to the Dock, settles a few px, never scales", () => {
    const size = { width: 760, height: 520 };
    const bottom = shelfPoses("bottom", size, [-48, -48, 0, -48]);
    expect(bottom.closed).toEqual({ clip: [520, 0, 0, 0], y: SHELF_SETTLE });
    expect(bottom.open).toEqual({ clip: [-48, -48, 0, -48] });
    expect(shelfPoses("top", size, [2, -48, -48, -48]).closed).toEqual({ clip: [2, 0, 520, 0], y: -SHELF_SETTLE });
    expect(shelfPoses("left", size, [-48, -48, -48, 0]).closed).toEqual({ clip: [0, 760, 0, 0], x: -SHELF_SETTLE });
    expect(shelfPoses("right", size, [-48, 0, -48, -48]).closed).toEqual({ clip: [0, 0, 0, 760], x: SHELF_SETTLE });
    for (const e of ["bottom", "top", "left", "right"] as const) {
      const p = shelfPoses(e, size, [0, 0, 0, 0]);
      expect(p.closed.scale).toBeUndefined();
      expect(Math.abs(p.closed.x ?? p.closed.y ?? 0)).toBeLessThanOrEqual(12);
    }
  });

  test("search keeps the Dock as it is and opens as a shelf", () => {
    const src = readFileSync(join(import.meta.dir, "../surfaces/DockSurface.tsx"), "utf8");
    expect(src).not.toContain("lockedDockWidth");
    expect(src).not.toContain("searchIconSize");
    expect(src).toContain('shelfOpen(pillRef.current?.querySelector(".dock-launcher-drawer"), shelfEdgeRef.current)');
    expect(src).toContain("createSearchCloseGlide((el) => shelfClose(el, shelfEdgeRef.current))");
  });

  test("Settings joined to the Dock rises as a shelf instead of growing from the gear", () => {
    const cc = readFileSync(join(import.meta.dir, "../surfaces/ControlCenterSurface.tsx"), "utf8");
    expect(cc).toContain('useGrowFromTrigger("settings", shellRef, shelfOn)');
    expect(cc).toContain("data-shelf={shelfEdge ?? undefined}");
    const css = readFileSync(join(import.meta.dir, "../styles/global.css"), "utf8");
    for (const e of ["bottom", "top", "left", "right"]) expect(css).toContain(`html:root .lens-glide-dock[data-shelf="${e}"]:not(.ov-shell):is(.is-pre-open, .is-closing)`);
    // Open on the spring, close softly (DESIGN.md §5.0).
    expect(css).toMatch(/\[data-shelf\]:not\(\.ov-shell\) \{\s+transform-origin: center;\s+transition:\s+transform var\(--lens-dur-open\) var\(--lens-ease-open\),\s+clip-path var\(--lens-dur-open\) var\(--lens-ease-open\);/);
    expect(css).toMatch(/\[data-shelf\]:not\(\.ov-shell\)\.is-closing \{\s+transition:\s+transform var\(--lens-dur-close\) var\(--lens-ease-close\),\s+clip-path var\(--lens-dur-close\) var\(--lens-ease-close\);/);
  });
});
