// The toast window (docs/audit/shell.md): two leaks found by the shell audit stay fixed.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(join(import.meta.dir, "..", "surfaces", "NotificationOverlaySurface.tsx"), "utf8");
const dismiss = src.slice(src.indexOf("const dismiss = "), src.indexOf("useEffect("));

describe("notification toasts", () => {
  test("a toast removed under the pointer stops counting as hovered", () => {
    // No mouseleave fires for a node that is removed: without this its 800 ms hover check never ends.
    expect(dismiss).toContain("hoveredRef.current.delete(id)");
    expect(dismiss.indexOf("hoveredRef.current.delete(id)")).toBeLessThan(dismiss.indexOf("setItems("));
  });

  test("the window is only hidden while no toast is showing", () => {
    // A toast that arrives during the last one's exit must not be hidden with it.
    const hide = dismiss.slice(dismiss.indexOf("window.setTimeout("));
    expect(hide).toContain('if (shownRef.current.length === 0) void hideSurface("notifications")');
    const arrive = src.slice(src.indexOf('"lens://notification"'));
    expect(arrive).toContain("shownRef.current = next");
  });
});
