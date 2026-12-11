// ORION, 11 Dec 2026: "Right-clicking something on the dock and moving up through the window
// closes the dock." A right-click activates the Dock for a moment and Windows hands the front
// straight back to the app you were in; the page's blur closed the menu on the way up to it.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("Dock right-click menu", () => {
  test("losing focus does not close the open menu (the watcher decides)", () => {
    const src = readFileSync(join(import.meta.dir, "../surfaces/DockSurface.tsx"), "utf8");
    const start = src.indexOf("const onBlur = () => {");
    expect(start).toBeGreaterThan(0);
    const blur = src.slice(start, src.indexOf("window.setTimeout(check, 160);", start));
    expect(blur).not.toMatch(/\bcloseMenu\(\)/);
    // The watcher's dismiss still closes it everywhere.
    const dismiss = src.slice(src.indexOf('me.listen("lens://dock-dismiss-menus"'), src.indexOf("closeInDockLauncher();", src.indexOf('me.listen("lens://dock-dismiss-menus"')));
    expect(dismiss).toContain("closeMenu();");
  });
});
