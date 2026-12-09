// Lens Music's appearance (src/music/looks.ts): each choice is a root attribute; the default look sets none.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { LOOK_CHOICES, LOOK_DEFAULT, lookAttrs, lookValue } from "../music/looks";

describe("Lens Music appearance", () => {
  test("the default look changes nothing", () => {
    expect(lookAttrs(null)).toEqual({});
    expect(lookAttrs({ lookBackground: "art", lookSize: "normal", lookFont: "lens", lookCover: "rounded", lookRows: "comfortable" })).toEqual({});
  });
  test("choices become attributes; unknown values fall back to the default", () => {
    expect(lookAttrs({ lookBackground: "plain", lookSize: "large", lookCover: "round" })).toEqual({ "data-bg": "plain", "data-size": "large", "data-cover": "round" });
    expect(lookValue({ lookSize: "huge" }, "lookSize")).toBe("normal");
  });
  test("every choice except the default has CSS that does what it names", () => {
    const css = readFileSync("src/music/looks.css", "utf8");
    const attr = { lookBackground: "data-bg", lookSize: "data-size", lookFont: "data-font", lookCover: "data-cover", lookRows: "data-rows" } as const;
    for (const [k, list] of Object.entries(LOOK_CHOICES)) {
      for (const [id] of list.filter(([x]) => x !== LOOK_DEFAULT[k as keyof typeof LOOK_DEFAULT])) expect(css).toContain(`[${attr[k as keyof typeof attr]}="${id}"]`);
    }
  });
});
