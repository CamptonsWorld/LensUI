// Lens Arcade is hidden for now (src/features.ts, ARCADE_ON; docs/plans/lens-mobile-control.md §7).
// Tests run without the Vite define, so they see the build people get: no Arcade anywhere.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARCADE_ON } from "../features";
import { ARCADE_PHRASES, withoutHidden } from "../guide/hidden";
import { GUIDE_INDEX } from "../guide/indexData";
import type { GuideIndex } from "../guide/types";
import { PAGES } from "../settings/registry";
import { COVERED_ELSEWHERE, FIND_LATER } from "../setup/catalogue";
import { WHEN_CHOICES } from "../setup/feature/flows";
import { STORE_SECTIONS, isStoreSection, sectionFromView } from "../store/sections";

const root = join(import.meta.dir, "../..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const raw = JSON.parse(read("src/guide/index.json")) as GuideIndex;

describe("Lens Arcade stays hidden without LENS_ARCADE=1", () => {
  test("the flag is off in this build", () => {
    expect(ARCADE_ON).toBe(false);
  });

  test("Settings › Lens Mobile has no Arcade section, control or search words", () => {
    const m = PAGES.find((p) => p.id === "mobile")!;
    expect(JSON.stringify(m).toLowerCase()).not.toContain("arcade");
    expect(m.keywords).not.toContain("games");
    const page = read("src/settings/pages/MobilePage.tsx");
    expect(page).toContain("{ARCADE_ON && <HeroTile");
    expect(page).toContain("{ARCADE_ON && (\n      <Section id=\"arcade\"");
  });

  test("Lens Apps has no Games section, and old links land elsewhere", () => {
    expect(STORE_SECTIONS.some((s) => s.id === "games")).toBe(false);
    expect(isStoreSection("games")).toBe(false);
    expect(sectionFromView("arcade")).toBeUndefined();
    expect(sectionFromView("games")).toBeUndefined();
    expect(read("src/apps/Overview.tsx")).toContain("{ARCADE_ON && <ArcadeCard");
  });

  test("setup doesn't list it, and says why", () => {
    expect(FIND_LATER.some((f) => f.guide === "arcade")).toBe(false);
    expect(COVERED_ELSEWHERE.arcade).toContain("LENS_ARCADE=1");
    expect(JSON.stringify(WHEN_CHOICES)).not.toContain("Arcade");
  });

  test("the Guide and Lens Magic's offline answers never mention it", () => {
    expect(JSON.stringify(GUIDE_INDEX).toLowerCase()).not.toMatch(/arcade/);
    const lesson = GUIDE_INDEX.lessons.find((l) => l.id === "phone-and-gestures")!;
    expect(lesson.steps.map((s) => s.n)).toEqual(lesson.steps.map((_, i) => i + 1));
    // Every phrase still matches the raw index, so a reworded doc fails here instead of leaking.
    const all = JSON.stringify(raw);
    for (const [from] of ARCADE_PHRASES) expect(all).toContain(JSON.stringify(from).slice(1, -1));
    // With the flag on, everything comes back.
    expect(withoutHidden(raw, true, true, true, true, true)).toBe(raw);
  });

  test("the PC and the phone close their doors too", () => {
    const rs = read("src-tauri/src/commands/mobile.rs");
    expect(rs).toContain('option_env!("LENS_ARCADE")');
    expect(rs).toMatch(/fn open_arcade\([^)]*\) \{\n\s+if !arcade_available\(\) \{\n\s+return;/);
    expect(read("src-tauri/src/mobile/mod.rs")).toContain('"arcade":{}');
    expect(read("src-tauri/src/ai/mod.rs")).toContain('!l.starts_with("- Lens Arcade:")');
    const js = read("src-tauri/src/mobile/page/mobile.js");
    expect(js).toContain("setArcade(m.arcade !== false)");
    expect(js).toContain("TOUR_NO_ARCADE");
  });
});
