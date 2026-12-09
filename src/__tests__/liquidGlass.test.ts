import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NO_STILL_SCRIM, SHEEN_MAX, glassScrim, over, scrimColor } from "../themes/glass/liquid";
import { contrastRatio } from "../themes/packs";
import { DOCK_FINISHES } from "../dock/finishes";
import { DOCK_PRESETS } from "../dock/presets";

const DARK_INKS = ["#FAFAFA", "#A1A1AA"];
const LIGHT_INKS = ["#18181B", "#52525B"];
const grid = (c: string) => Array.from({ length: 144 }, () => c);

describe("Liquid glass", () => {
  test("is a glass finish that follows the theme's ink, and the Glass quick look wears it", () => {
    const f = DOCK_FINISHES.find((x) => x.id === "liquid");
    expect(f?.family).toBe("glass");
    expect(f?.ink).toBe("theme");
    expect(DOCK_PRESETS.find((p) => p.id === "glass")?.finish).toBe("liquid");
  });

  test("over() composites like the screen does", () => {
    expect(over("#000000", 0.5, "#FFFFFF")).toBe("#808080");
    expect(over("#FF0000", 1, "#00FF00")).toBe("#FF0000");
    expect(over("#FF0000", 0, "#00FF00")).toBe("#00FF00");
  });

  test("the tint is the least that keeps 4.5:1 for body and secondary text, sheen included", () => {
    const cases: [string[], string, string[], "dark" | "light"][] = [
      [grid("#FFFFFF"), "#09090B", DARK_INKS, "dark"],
      [grid("#3A6EA5"), "#09090B", DARK_INKS, "dark"],
      [grid("#101418"), "#09090B", DARK_INKS, "dark"],
      [grid("#000000"), "#F4F4F5", LIGHT_INKS, "light"],
      [grid("#E8D8C0"), "#F4F4F5", LIGHT_INKS, "light"],
      [[...grid("#0A0A0A").slice(0, 143), "#FFF6E0"], "#1E1B2E", DARK_INKS, "dark"],
    ];
    for (const [cells, base, inks, scheme] of cases) {
      const { alpha: a, sheen } = glassScrim(cells, base, inks, scheme);
      expect(sheen).toBeLessThanOrEqual(SHEEN_MAX[scheme]);
      for (const cell of cells) {
        const under = over(base, a, cell);
        const lit = over("#FFFFFF", sheen, under);
        for (const ink of inks) {
          expect(contrastRatio(ink, under)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(ink, lit)).toBeGreaterThanOrEqual(4.5);
        }
      }
      // The least: one step less fails somewhere (unless it is already clear).
      if (a > 0) {
        const less = Math.round((a - 0.02) * 100) / 100;
        const fails = cells.some((cell) => {
          const under = over(base, less, cell);
          const lit = over("#FFFFFF", sheen, under);
          return inks.some((ink) => Math.min(contrastRatio(ink, under), contrastRatio(ink, lit)) < 4.5);
        });
        expect(fails).toBe(true);
      }
    }
  });

  test("a dark calm wallpaper gives clearer glass than a bright busy one", () => {
    expect(glassScrim(grid("#101418"), "#09090B", DARK_INKS).alpha).toBeLessThan(glassScrim(grid("#F0F0F0"), "#09090B", DARK_INKS).alpha);
  });

  test("no readable cells means a frosted solid, never a see-through pane", () => {
    expect(glassScrim([], "#09090B", DARK_INKS).alpha).toBe(NO_STILL_SCRIM);
    expect(glassScrim(["nope"], "#09090B", DARK_INKS).alpha).toBe(NO_STILL_SCRIM);
    expect(scrimColor("#09090B", 0.5)).toBe("rgb(9 9 11 / 0.5)");
  });

  test("the sheen in the stylesheet never exceeds what the scrim allows for", () => {
    // radial peak + 0.6 × it in the top gradient (finishes.css .df-liquid): dark 0.08, light 0.15.
    expect(0.08 * 1.6).toBeLessThanOrEqual(SHEEN_MAX.dark);
    expect(0.15 * 1.6).toBeLessThanOrEqual(SHEEN_MAX.light);
  });

  test("the finish paints a still and gradients only: no backdrop blur, no filters", () => {
    const css = readFileSync(join(import.meta.dir, "../dock/finishes.css"), "utf8");
    const block = css.slice(css.indexOf(".df-liquid {"), css.indexOf(':root[data-scheme="light"] .df-liquid'));
    expect(block).toContain("var(--lg-wall");
    expect(block).toContain("var(--lg-scrim");
    expect(block).toMatch(/--df-plate-blur:\s*none/);
    expect(block).not.toMatch(/backdrop-filter|filter:\s*blur/);
  });
});
