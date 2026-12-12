// 2026-12-10, Campton: "allow adding a custom picture to background of newtabs in browser".
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fitSize, pictureCss } from "../browser/newTabPicture";
import { BACKDROP_IDS } from "../browser/themes";

describe("your own new tab picture", () => {
  test("shrinks to fit, never grows", () => {
    expect(fitSize(5120, 2880, 2560)).toEqual({ w: 2560, h: 1440 });
    expect(fitSize(1000, 3000, 1920)).toEqual({ w: 640, h: 1920 });
    expect(fitSize(800, 600, 2560)).toEqual({ w: 800, h: 600 });
  });
  test("fills the page under a light veil, and a quote can't break out of url()", () => {
    const css = pictureCss('data:image/jpeg;base64,AAA"x');
    expect(css).toContain("center / cover no-repeat");
    expect(css).toContain('url("data:image/jpeg;base64,AAA%22x")');
    expect(css).toContain("var(--lens-bg-base) 28%");
  });
  test("is a backdrop, with an add tile and a way back (Remove)", () => {
    expect(BACKDROP_IDS).toContain("picture");
    const src = readFileSync(join(__dirname, "../browser/CustomisePanel.tsx"), "utf8");
    expect(src).toContain('"Add your own picture"');
    expect(src).toContain("clearPicture(); onChange(\"halo\")");
  });
  test("with no picture kept, the page reads as Plain", () => {
    const src = readFileSync(join(__dirname, "../browser/Pages.tsx"), "utf8");
    expect(src).toContain('p.backdrop === "picture" && !picture ? "none"');
  });
});
