// Lens Browser setup: nothing changes until Done; Skip writes only "seen"; the summary is plain.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyDraft, draftAppearance, draftFrom, initialDraft, withTheme, previewAppearance, SEARCH_ENGINES, SENDS, skipSettings, stepAfter, STEPS, summary } from "../browser/setupFlow";
import type { BrowserSettings } from "../browser/api";

const base: BrowserSettings = { sleepAfterMin: 15, maxLiveTabs: 6, searchUrl: "https://duckduckgo.com/?q={q}", blockTrackers: true, lensContextMenu: true, defaultZoom: 1, pageMarks: true, setupSeen: false };

describe("browser setup", () => {
  test("the draft starts from the current settings", () => {
    const d = initialDraft(base);
    expect(d).toEqual({ importFrom: null, tabsLayout: "vertical", tabStyle: "dynamic", tabRow: "below", blockTrackers: true, searchUrl: base.searchUrl, aiEnabled: true, theme: "lens", passwordsFile: null, googleApps: false, extra: {} });
  });
  test("skip changes nothing but seen", () => {
    const next = skipSettings(base);
    expect(next).toEqual({ ...base, setupSeen: true });
  });
  test("done writes exactly the choices, and keeps everything else", () => {
    const d = { ...initialDraft(base), tabsLayout: "horizontal" as const, tabStyle: "compact" as const, blockTrackers: false, searchUrl: "https://www.startpage.com/do/search?q={q}", aiEnabled: false };
    const next = applyDraft(base, d);
    expect(next.setupSeen).toBe(true);
    expect(next.appearance?.tabsLayout).toBe("horizontal");
    expect(next.appearance?.tabStyle).toBe("compact");
    expect(next.blockTrackers).toBe(false);
    expect(next.searchUrl).toBe("https://www.startpage.com/do/search?q={q}");
    expect(next.ai?.enabled).toBe(false);
    expect(next.pageMarks).toBe(true);
    expect(next.sleepAfterMin).toBe(15);
    // An unknown engine is never written.
    expect(applyDraft(base, { ...d, searchUrl: "https://evil.example/?q={q}" }).searchUrl).toBe(base.searchUrl);
  });
  test("engines are listed alphabetically, none recommended", () => {
    const names = SEARCH_ENGINES.map((e) => e.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(SEARCH_ENGINES.every((e) => e.url.includes("{q}") && e.url.startsWith("https://"))).toBe(true);
    expect(SEARCH_ENGINES.some((e) => /recommend/i.test(e.note))).toBe(false);
  });
  test("steps go forward and back, clamped; one choice per screen and a summary", () => {
    expect(STEPS).toEqual(["welcome", "import", "look", "theme", "newtab", "privacy", "ai", "done"]);
    expect(stepAfter("welcome", -1)).toBe("welcome");
    expect(stepAfter("ai", 1)).toBe("done");
    expect(stepAfter("done", 1)).toBe("done");
    const lines = summary({ ...initialDraft(base), importFrom: { browser: "arc", profile: "arc", label: "Arc" } }, base);
    expect(lines[0]).toContain("Arc");
    expect(lines.some((l) => /unchanged/.test(l))).toBe(true);
  });
  test("a picked theme shows at once, and only the theme's own fields change", () => {
    const d = { ...initialDraft(base), theme: "aurora", tabsLayout: "horizontal" as const };
    const a = previewAppearance(base, d);
    expect(a.theme).toBe("aurora");
    expect(a.scheme).toBe("dark");
    expect(a.backdrop).toBe("aurora");
    expect(a.tabsLayout).toBe("vertical"); // tabs change on Done, not behind the setup
    expect(previewAppearance(base, initialDraft(base)).theme).toBe("lens");
  });
  test("no letter tiles in the setup (VOICE_AND_STYLE §6)", () => {
    const css = readFileSync(join(import.meta.dir, "../browser/Browser.css"), "utf8");
    const tsx = readFileSync(join(import.meta.dir, "../browser/BrowserSetup.tsx"), "utf8");
    expect(css).not.toContain("data-letter");
    expect(css).not.toContain(".lb-engine-mark[data-engine");
    expect(tsx).not.toContain("label.slice(0, 1)");
    for (const e of SEARCH_ENGINES) expect("letter" in e).toBe(false);
  });
  test("what Lens Browser sends is spelled out", () => {
    expect(SENDS.map((s) => s.to)).toEqual(["easylist.to", "the site you visited", "Microsoft", "github.com (Lens releases)"]);
  });
  test("everything that shapes the look can be set in setup and lands on Done (2026-12-07, Campton)", () => {
    const d0 = initialDraft(base);
    const a = draftAppearance(base, d0);
    const edited = draftFrom(d0, { ...a, tabsLayout: "horizontal", tabStyle: "compact", backdrop: "tide", layout: { ...(a.layout as object), pins: "pane", pageFrame: true } as never, look: { colors: {}, keys: "flat", borders: "none" } as never });
    expect(edited.tabsLayout).toBe("horizontal");
    const out = applyDraft(base, edited).appearance!;
    expect(out.tabStyle).toBe("compact");
    expect(out.backdrop).toBe("tide");
    expect((out.layout as { pins: string; pageFrame: boolean }).pins).toBe("pane");
    expect((out.layout as { pageFrame: boolean }).pageFrame).toBe(true);
    // Colours and backdrop show at once; the layout waits for Done.
    expect(previewAppearance(base, edited).backdrop).toBe("tide");
    expect(previewAppearance(base, edited).tabsLayout).not.toBe("horizontal");
    // A new theme brings its own backdrop back and keeps the rest.
    const themed = withTheme(edited, "aurora");
    expect(applyDraft(base, themed).appearance!.backdrop).toBe("aurora");
    expect((applyDraft(base, themed).appearance!.layout as { pins: string }).pins).toBe("pane");
    expect(summary(edited, base).some((l) => /layout, colours and new tab/.test(l))).toBe(true);
  });
});
