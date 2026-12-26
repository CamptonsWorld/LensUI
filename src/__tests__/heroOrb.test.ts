import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { twinkles } from "../browser/HeroOrb";
import { HERO_NEBULA_URL, HERO_SVG, HERO_TWINKLES, heroOverlay } from "../browser/heroLogo";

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
  });
  test("the stars that twinkle are drawn with the nebula, and the layer on top is painted once", () => {
    const stars = (s: string) => (s.match(/<circle cx="\d+" cy="\d+" r="(1\.4|1|0\.7)" fill="#fff"/g) ?? []).length;
    expect(HERO_TWINKLES.length).toBeGreaterThan(3);
    expect(stars(heroOverlay("x1-"))).toBe(stars(HERO_SVG) - HERO_TWINKLES.length);
    expect(readFileSync("src/browser/heroOrb.css", "utf8")).not.toContain("animation");
    const { x, y, r, o, d } = HERO_TWINKLES[0];
    const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-5);
    const at = (s: number) => twinkles(s).slice(0, 4);
    near(at(0)[0], (x - 56) / 400);
    near(at(0)[1], 1 - (y - 56) / 400);
    near(at(0)[2], r / 400);
    near(at(0)[3], o); // as in the art, down to almost nothing, and back
    near(at(d)[3], 0.08);
    near(at(2 * d)[3], o);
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
    for (const guard of ["document.hidden", "IntersectionObserver", "reducedMotion()", "requestIdleCallback", "loseContext", "checkVisibility"]) expect(orb).toContain(guard);
  });
});
