// The store's sections (src/store/sections.ts), the Overview's Picks (src/store/picks.ts) and the
// Games, Themes and Wallpapers lists (src/store/extras.ts): every list is built from what Lens
// really ships, every id exists, and the words follow VOICE_AND_STYLE.md.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import appsCatalog from "../../catalog/apps/catalog.json";
import pluginsCatalog from "../../catalog/plugins/catalog.json";
import { ARCADE_GAMES } from "../arcade/games";
import { ARCADE_ON } from "../features";
import { LIVING_PAINTERS } from "../playground/living/themes";
import { PRESETS } from "../studio/backdrop/engine/presets";
import { extrasCounts, storeBackdrops, storeGames, storeLivingWallpapers, storeLooks } from "../store/extras";
import { PICKS } from "../store/picks";
import {
  isStoreSection,
  publishStoreBadges,
  sectionDirection,
  sectionFromView,
  sectionLabel,
  startSection,
  stepSection,
  storeBadges,
  STORE_SECTIONS,
} from "../store/sections";
import { storeParams } from "../store/storeUi";
import { FEATURED_LOOKS } from "../themes/featured";
import { packById } from "../themes/packs";

const ROOT = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const BANNED = /extension|sandbox|manifest|permission|trending|popular|!|—/i;

describe("sections", () => {
  test("seven, in order, each with a label and a real icon (Games only with the Arcade)", () => {
    const withGames = <T,>(a: T[], games: T) => (ARCADE_ON ? [...a.slice(0, 3), games, ...a.slice(3)] : a);
    expect(STORE_SECTIONS.map((s) => s.id)).toEqual(withGames(["overview", "apps", "plugins", "wallpapers", "themes", "library"], "games"));
    expect(STORE_SECTIONS.map((s) => s.label)).toEqual(withGames(["Overview", "Apps", "Plugins", "Wallpapers", "Themes", "Library"], "Games"));
    for (const s of STORE_SECTIONS) {
      expect(s.Icon).toBeTruthy();
      expect(s.icon).toMatch(/^[a-z0-9-]+$/);
    }
    expect(sectionLabel("games")).toBe(ARCADE_ON ? "Games" : "Lens Apps");
  });

  test("old view names and URL values map to a section", () => {
    expect(sectionFromView("discover")).toBe("apps");
    expect(sectionFromView("home")).toBe("apps");
    expect(sectionFromView("updates")).toBe("library");
    expect(sectionFromView("library")).toBe("library");
    expect(sectionFromView("plugins")).toBe("plugins");
    expect(sectionFromView("Themes")).toBe("themes");
    expect(sectionFromView("arcade")).toBe(ARCADE_ON ? "games" : undefined);
    expect(sectionFromView("nope")).toBeUndefined();
    expect(sectionFromView(null)).toBeUndefined();
    for (const s of STORE_SECTIONS) expect(sectionFromView(s.id)).toBe(s.id);
    expect(isStoreSection("wallpapers")).toBe(true);
    expect(isStoreSection("discover")).toBe(false);
  });

  test("where a store opens when nothing names a section", () => {
    expect(startSection({})).toBe("overview");
    expect(startSection({ plugin: "clock" })).toBe("plugins");
    expect(startSection({ app: "krita" })).toBe("apps");
    expect(startSection({ view: "discover" })).toBe("apps");
    expect(startSection({ view: "library", plugin: "clock" })).toBe("library");
  });

  test("the deep link takes every section and the old names", () => {
    expect(storeParams("?surface=apps&view=games").view).toBe(ARCADE_ON ? "games" : undefined);
    expect(storeParams("?surface=apps&view=discover").view).toBe("apps");
    expect(storeParams("?surface=apps&view=updates").view).toBe("library");
    expect(storeParams("?surface=apps").view).toBeUndefined();
  });

  test("arrow keys wrap at both ends; content moves the way you went", () => {
    expect(stepSection("overview", 1)).toBe("apps");
    expect(stepSection("overview", -1)).toBe("library");
    expect(stepSection("library", 1)).toBe("overview");
    expect(sectionDirection("apps", "themes")).toBe("fwd");
    expect(sectionDirection("themes", "apps")).toBe("back");
  });

  test("the Library's count is published for a host's own nav", () => {
    publishStoreBadges({ library: 3 });
    expect(storeBadges()).toEqual({ library: 3 });
    const same = storeBadges();
    publishStoreBadges({ library: 3 });
    expect(storeBadges()).toBe(same);
    publishStoreBadges({ library: 0 });
    expect(storeBadges().library).toBe(0);
  });

  test("LensApps takes section, onSection and chrome, and the embedded store draws no rail", () => {
    const page = read("src/apps/LensApps.tsx");
    expect(page).toContain("section?: StoreSectionId;");
    expect(page).toContain("onSection?: (id: StoreSectionId) => void;");
    expect(page).toContain('chrome?: "window" | "embedded";');
    const embedded = page.slice(page.indexOf('if (chrome === "embedded")'), page.indexOf('data-chrome="window"'));
    expect(embedded).toContain('data-chrome="embedded"');
    expect(embedded.split("return (")[1].split(");")[0]).not.toContain("StoreNav");
    // Every rail row is weighted and the selected one says so.
    const nav = read("src/store/StoreNav.tsx");
    expect(nav).toContain('data-weight="light"');
    expect(nav).toContain('aria-current={on ? "page" : undefined}');
    expect(nav).not.toMatch(/\btitle=/);
  });
});

describe("picks", () => {
  test("about five, mixing apps and plugins, every id real", () => {
    expect(PICKS.length).toBeGreaterThanOrEqual(4);
    expect(PICKS.length).toBeLessThanOrEqual(6);
    expect(PICKS.some((p) => p.kind === "app")).toBe(true);
    expect(PICKS.some((p) => p.kind === "plugin")).toBe(true);
    const apps = new Set((appsCatalog as { apps: { id: string }[] }).apps.map((a) => a.id));
    const plugins = new Set((pluginsCatalog as { plugins: { id: string }[] }).plugins.map((p) => p.id));
    for (const p of PICKS) expect({ id: p.id, exists: p.kind === "app" ? apps.has(p.id) : plugins.has(p.id) }).toEqual({ id: p.id, exists: true });
    expect(new Set(PICKS.map((p) => `${p.kind}:${p.id}`)).size).toBe(PICKS.length);
  });

  test("short labels in plain words; ArtCraft credits storytold", () => {
    for (const p of PICKS) {
      expect(p.line.length).toBeLessThanOrEqual(30);
      expect(p.line).not.toMatch(/[.!]$/);
      expect(p.line).not.toMatch(BANNED);
    }
    expect(PICKS.find((p) => p.id === "artcraft")?.line).toContain("storytold");
  });
});

describe("games, themes and wallpapers come from what Lens ships", () => {
  test("games are the Arcade's own, in its words", () => {
    const games = storeGames();
    expect(games.length).toBeGreaterThan(0);
    expect(games.map((g) => g.id)).toEqual(ARCADE_GAMES.map((g) => g.id));
    expect(games.map((g) => g.name)).toEqual(["Star Catcher", "Paddle Duel", "Lens Says"]);
    // The Arcade's picker and the store read the same list.
    expect(read("src/arcade/ArcadeSurface.tsx")).toContain("ARCADE_GAMES as GAMES");
    // Play opens the Arcade the way Settings › Lens Mobile does.
    expect(read("src/apps/Games.tsx")).toContain("mobile.openArcade(id)");
  });

  test("themes are the featured looks, each with its own pack", () => {
    const looks = storeLooks();
    expect(looks.length).toBe(FEATURED_LOOKS.length);
    for (const l of looks) {
      expect(packById(l.id)).toBeTruthy();
      expect(l.line).toBe(FEATURED_LOOKS.find((f) => f.id === l.id)!.character);
      expect(l.pack.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
    // No second way to write settings: the button opens Settings › Appearance.
    const themes = read("src/apps/Themes.tsx").replace(/^\s*\/\/.*$/gm, "");
    expect(themes).toContain('openSettingsAt("appearance#choose")');
    expect(themes).not.toMatch(/applyFeaturedLook|applyThemePack|updateConfig|set_config/);
  });

  test("wallpapers are the living wallpapers and Backdrop Lab's presets", () => {
    const living = storeLivingWallpapers();
    expect(living.length).toBe(LIVING_PAINTERS.length);
    expect(living.length).toBeGreaterThan(0);
    const backdrops = storeBackdrops();
    expect(backdrops.length).toBeGreaterThan(0);
    for (const b of backdrops) {
      const p = PRESETS.find((x) => x.id === b.id);
      expect(p?.name).toBe(b.name);
      expect(b.colours.length).toBeGreaterThanOrEqual(2);
    }
    expect(backdrops.some((b) => b.group === "Lens")).toBe(true);
    // Wallpapers opens the picker, Backdrop Lab and Settings; it never applies one itself.
    const page = read("src/apps/Wallpapers.tsx");
    expect(page).toContain("openWallpaperPicker");
    expect(page).toContain('setPendingStudioView("backdrop")');
    expect(page).not.toMatch(/setHost|setLiveWallpaper|set_wallpaper/);
  });

  test("the Browse counts match the lists", () => {
    const c = extrasCounts();
    expect(c.games).toBe(storeGames().length);
    expect(c.themes).toBe(storeLooks().length);
    expect(c.wallpapers).toBe(storeLivingWallpapers().length + storeBackdrops().length);
  });
});

describe("the new sections keep the store's rules", () => {
  const files = ["src/apps/Overview.tsx", "src/apps/Games.tsx", "src/apps/Themes.tsx", "src/apps/Wallpapers.tsx", "src/store/StoreNav.tsx"];

  test("every button is weighted, no native tooltips, no inline style objects", () => {
    for (const f of files) {
      const text = read(f);
      const bare = (text.match(/<button\b[^>]*>/gs) ?? []).filter((b) => !b.includes("data-weight"));
      expect({ f, bare }).toEqual({ f, bare: [] });
      // A native tooltip is a title on a DOM element (Section's title prop is its heading).
      expect(text).not.toMatch(/<[a-z][a-z0-9]*\b[^>]*\stitle=/);
      expect(text).not.toContain("style={{");
    }
  });

  test("visible words: sentence case buttons of three words or fewer, nothing banned", () => {
    for (const f of files) {
      const text = read(f);
      // The text right before </button> (an icon after the words is allowed).
      for (const m of text.matchAll(/>\s*([^<>{}]+?)\s*(?:<[A-Z][^<]*?\/>\s*)?<\/button>/gs)) {
        const label = m[1].trim();
        if (!label) continue;
        expect({ f, label, words: label.split(/\s+/).length <= 3 }).toEqual({ f, label, words: true });
      }
      // JSX text only: chunks between tags that aren't code (no brackets, arrows or operators).
      const strings = [...text.matchAll(/>([^<>{}]+)</g)]
        .map((m) => m[1])
        .filter((t) => !/[()=;&|]/.test(t))
        .join(" ");
      expect({ f, banned: strings.match(BANNED)?.[0] ?? null }).toEqual({ f, banned: null });
    }
  });

  test("the sections' styles are flat: no gradients, glows or blur, motion on tokens only", () => {
    for (const f of ["src/apps/sections.css", "src/store/store-nav.css"]) {
      const css = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
      expect(css).not.toMatch(/gradient\(|backdrop-filter|filter:\s*blur|text-shadow/);
      expect(css).not.toMatch(/\b\d+m?s\b/);
      expect(css).not.toMatch(/transition:[^;]*\b(width|height|top|left|margin|padding)\b/);
      expect(css).not.toMatch(/color:\s*var\(--lens-fg-(muted|secondary)/);
    }
  });
});
