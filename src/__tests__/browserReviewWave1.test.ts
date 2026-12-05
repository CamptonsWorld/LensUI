// Video review 2026-12-04 wave 1: the pane's "Search anything" opens the address box, and an
// imported space's name reads cleanly at the top left.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spaceLabel } from "../browser/Sidebar";

const surface = readFileSync(join(import.meta.dir, "../browser/BrowserSurface.tsx"), "utf8");

describe("Lens Browser review wave 1", () => {
  test("Search anything enters edit mode instead of focusing an input that isn't there", () => {
    expect(surface).toContain("onSearch={openAddress}");
    expect(surface).not.toContain("onSearch={() => addrRef.current?.focus()}");
    expect(surface).toMatch(/case "ctrl\+l":\s*openAddress\(\);/);
  });
  test("space names", () => {
    expect(spaceLabel("From Google Chrome")).toBe("Google Chrome");
    expect(spaceLabel("from Arc")).toBe("Arc");
    expect(spaceLabel("Personal")).toBe("Personal");
    expect(spaceLabel("  ")).toBe("Space");
    expect(spaceLabel(undefined)).toBe("Space");
  });
});
