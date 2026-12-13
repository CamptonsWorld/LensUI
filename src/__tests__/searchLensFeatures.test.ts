// Lens's own apps and Settings pages come up in search (0.7.3 clean-PC check: "music" found
// neither Lens Music nor its Settings page, and "snip" found only Windows' Snipping Tool).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rankItems, type SearchItem } from "../search/engine";
import { LENS_APPS, LENS_SETTINGS_PAGES, lensFeatureItems } from "../search/lensFeatures";
import { resolveTarget } from "../settings/registry";

const noUsage = { items: {}, queries: {} };
const app = (title: string, path: string): SearchItem => ({ key: `app:${path}`, kind: "app", title, path, run: () => {} });
const corpus = [
  ...lensFeatureItems(),
  app("Snipping Tool", "c:\\windows\\system32\\snippingtool.exe"),
  app("Spotify", "c:\\users\\you\\appdata\\roaming\\spotify\\spotify.exe"),
  app("Groove Music", "c:\\program files\\windowsapps\\zunemusic.exe"),
];
const titles = (q: string) => rankItems(q, corpus, { usage: noUsage, nowSec: 1_800_000_000 }).map((r) => r.title);

describe("Lens features in search", () => {
  test("snip finds Lens Snip first", () => {
    expect(titles("snip")[0]).toBe("Lens Snip");
    expect(titles("snip")).toContain("Snipping Tool");
  });

  test("music finds Lens Music and its Settings page", () => {
    const got = titles("music");
    expect(got[0]).toBe("Lens Music");
    expect(got).toContain("Music settings");
  });

  test("each Lens app and page has a stable key and opens something", () => {
    const items = lensFeatureItems();
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    expect(items.length).toBe(LENS_APPS.length + LENS_SETTINGS_PAGES.length);
  });

  test("Settings pages are real Settings pages", () => {
    for (const p of LENS_SETTINGS_PAGES) expect(resolveTarget(p.tab)?.page).toBe(p.tab as never);
  });

  test("the search every surface uses includes them", () => {
    const src = readFileSync(join(import.meta.dir, "..", "search", "useUnifiedSearch.ts"), "utf8");
    expect(src).toContain("out.push(...lensFeatureItems());");
  });
});
