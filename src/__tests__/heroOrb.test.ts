import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { HERO_NEBULA_URL, HERO_SVG, heroOverlay } from "../browser/heroLogo";

// The browser's live orb (HeroOrb.tsx) splits the hero art the way the website does (tools/site/lib/logo.mjs).
describe("hero orb layers", () => {
  test("the overlay keeps the bezel, glare and stars but not the nebula, with its own ids", () => {
    const o = heroOverlay("x1-");
    expect(o).toContain('class="lb-orb-overlay"');
    expect(o).not.toContain('url(#x1-f)');
    expect(o).not.toContain('id="x1-f"');
    expect(o).toContain('filter="url(#x1-drop)"');
    expect(o).not.toContain("feTurbulence");
    expect(o).not.toContain('fill="#050507"/>');
    expect(o).toContain('id="x1-glare"');
    expect(o).not.toMatch(/id="(?!x1-)/);
    expect((o.match(/class="tw"/g) ?? []).length).toBeGreaterThan(3);
  });
  test("the nebula texture is the master's nebula on black", () => {
    const n = decodeURIComponent(HERO_NEBULA_URL.slice(HERO_NEBULA_URL.indexOf(",") + 1));
    expect(n).toContain('<g filter="url(#f)">');
    expect(n).not.toContain('fill="url(#vig)"');
    expect(HERO_SVG).toBe(readFileSync("docs/brand/lens-logo.svg", "utf8").replace(/\n/g, "").trim());
  });
  test("small logos stay a plain image and big ones are the live orb", () => {
    const src = readFileSync("src/browser/LensLogo.tsx", "utf8");
    expect(src).toContain("size > 48");
    expect(src).toContain("<HeroOrb");
    const orb = readFileSync("src/browser/HeroOrb.tsx", "utf8");
    for (const guard of ["document.hidden", "IntersectionObserver", "reducedMotion()", "requestIdleCallback", "loseContext"]) expect(orb).toContain(guard);
  });
});
