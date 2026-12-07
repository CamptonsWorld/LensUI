// The store's small pure helpers: deep links into Apps, Plugins and the Library, the plugin icon
// fallback (never a letter tile), the words for what a plugin can reach, and plain errors.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { viewParam } from "../apps/libraryModel";
import { LENS_APP_STROKE, LENS_APP_TILE, TILE_CLOSE, TILE_OPEN } from "../icons/lensApps";
import { PLUGIN_GLYPHS, pluginGlyph, pluginIconSvg } from "../store/glyphs";
import { accessLines } from "../store/model";
import { asksAgain, fixText, MAKER_LINE, plainError, REACHES_NOTHING, storeParams } from "../store/storeUi";
import type { PluginManifest } from "../plugins/types";

const ROOT = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const manifest = (permissions: PluginManifest["permissions"]): PluginManifest => ({
  id: "x",
  name: "X",
  version: "1.0.0",
  author: "Campton",
  description: "",
  slot: "dock",
  entry: "index.html",
  permissions,
  refreshIntervalMs: 1000,
});

describe("deep links", () => {
  test("view=plugins opens the Plugins tab; library and updates the Library; anything else Apps", () => {
    expect(viewParam("plugins")).toBe("plugins");
    expect(viewParam("library")).toBe("library");
    expect(viewParam("updates")).toBe("library");
    expect(viewParam("discover")).toBeUndefined();
    expect(viewParam(null)).toBeUndefined();
  });

  test("plugin=<id> alone is enough to land on that plugin's page in the Plugins tab", () => {
    expect(storeParams("?surface=apps&plugin=clock")).toEqual({ view: "plugins", app: undefined, plugin: "clock", query: "" });
    expect(storeParams("?surface=apps&view=library&plugin=clock").view).toBe("library");
  });

  test("app=<id> and q= keep working as before; a plugin link wins over an app link", () => {
    expect(storeParams("?surface=apps&app=krita&q=paint")).toEqual({ view: undefined, app: "krita", plugin: undefined, query: "paint" });
    expect(storeParams("?app=krita&plugin=clock")).toMatchObject({ app: undefined, plugin: "clock" });
  });

  test("ids that aren't ids are ignored", () => {
    expect(storeParams("?plugin=../../etc").plugin).toBeUndefined();
    expect(storeParams("?app=%3Cscript%3E").app).toBeUndefined();
    expect(storeParams(new URLSearchParams("plugin=world-clock")).plugin).toBe("world-clock");
  });

  test("the standalone window reads them through storeParams", () => {
    const surface = read("src/apps/AppsSurface.tsx");
    expect(surface).toContain("storeParams(window.location.search)");
    expect(surface).toContain("initialPlugin={p.plugin}");
  });
});

describe("plugin icons are Lens app icons, never letters", () => {
  test("every glyph id the brief names exists", () => {
    for (const id of ["clock", "activity", "timer", "music", "note", "globe", "hourglass", "sun", "plugin"]) expect(PLUGIN_GLYPHS).toHaveProperty(id);
  });

  test("an unknown or missing id falls back to the plugin glyph", () => {
    expect(pluginGlyph("clock")).toBe("clock");
    expect(pluginGlyph("rocket")).toBe("plugin");
    expect(pluginGlyph("")).toBe("plugin");
    expect(pluginGlyph(undefined)).toBe("plugin");
    expect(pluginGlyph("toString")).toBe("plugin");
    expect(pluginIconSvg("rocket")).toBe(pluginIconSvg("plugin"));
  });

  test("drawn on the shared tile: #18181B, stroke 2.5, no text", () => {
    const svg = pluginIconSvg("sun");
    expect(svg.startsWith(TILE_OPEN)).toBe(true);
    expect(svg.endsWith(TILE_CLOSE)).toBe(true);
    expect(svg).toContain(LENS_APP_TILE);
    expect(svg).toContain(`stroke-width='${LENS_APP_STROKE}'`);
    expect(svg).not.toMatch(/<text/);
  });

  test("glyph paths stay on the 24 px grid", () => {
    for (const [id, d] of Object.entries(PLUGIN_GLYPHS)) {
      const nums = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
      expect({ id, ok: nums.every((n) => n >= -24 && n <= 24) }).toEqual({ id, ok: true });
    }
  });
});

describe("words", () => {
  test("sensitive reach asks again, per app or per site; the rest says nothing extra", () => {
    const [apps, urls, storage] = accessLines(manifest(["launch-apps", "open-urls", "storage"]));
    expect(asksAgain(apps)).toBe("Asks again for each app");
    expect(asksAgain(urls)).toBe("Asks again for each site");
    expect(asksAgain(storage)).toBeNull();
  });

  test("maker lines are plain text and none says plugin words we don't use", () => {
    expect(MAKER_LINE.campton).toBe("Made by Campton");
    expect(MAKER_LINE.file).toBe("From a file");
    const all = [...Object.values(MAKER_LINE), REACHES_NOTHING, fixText(null), fixText("bad", true)].join(" ");
    expect(all).not.toMatch(/extension|sandbox|manifest|permission|!|—/i);
  });

  test("errors keep a short plain reason and replace technical ones", () => {
    expect(plainError("add", "Clock", new Error("The plugins folder is full."))).toBe("Couldn't add Clock. The plugins folder is full.");
    expect(plainError("turnOn", "Clock", "Error: os error 5 at C:\\x\\y")).toBe("Couldn't turn on Clock. Try again, or restart Lens if it keeps happening.");
  });

  test("a broken plugin says what is wrong, then what to do", () => {
    expect(fixText("index.html changed after it was added")).toBe("index.html changed after it was added. Press Fix to get a fresh copy.");
    expect(fixText("", true)).toContain("add it again from its file");
  });
});

describe("the store's screens", () => {
  test("one way to move between sections: the rail in the window, no tab strip", () => {
    const page = read("src/apps/LensApps.tsx");
    expect(page).toContain("<StoreNav");
    expect(page).not.toMatch(/role="tablist"|la-tabs/);
    expect(read("src/apps/library.css")).not.toContain(".la-tabs");
    // Below 760 px the rail lies in one scrollable row on top.
    expect(read("src/apps/sections.css")).toMatch(/@container la-frame \(max-width: 759px\)[\s\S]*grid-template-columns: minmax\(0, 1fr\)/);
    expect(read("src/store/store-nav.css")).toMatch(/@container la-frame \(max-width: 759px\)[\s\S]*flex-direction: row/);
  });

  test("full-strength text: no muted, secondary or faded text colours in the store's styles", () => {
    for (const f of ["src/apps/apps.css", "src/apps/library.css", "src/apps/apps-settings.css", "src/apps/plugins-store.css", "src/apps/sections.css", "src/store/store-nav.css"]) {
      const css = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
      // Placeholders may stay quieter; everything else that colours text uses --lens-fg or an ink token.
      const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, sel]) => !/placeholder/.test(sel));
      const bad = rules.filter(([, , body]) => /color:\s*var\(--lens-fg-(muted|secondary|2|3)/.test(body)).map(([, sel]) => `${f}: ${sel.trim()}`);
      expect(bad).toEqual([]);
    }
  });

  test("the ArtCraft suite credits storytold, and ArtCraft and WordCraft aren't on Campton's shelf", () => {
    const page = read("src/apps/LensApps.tsx");
    expect(page).toContain("Native creative and office apps by storytold, one launcher");
    // Campton's shelf is the Overview's showcase: ThumbDesk first, marked as ours; ArtCraft is storytold's.
    const showcase = read("src/apps/Showcase.tsx");
    expect(read("src/apps/Overview.tsx")).toContain("<Showcase ");
    expect(showcase).toContain('appSlide(app("thumbdesk"), { id: "thumbdesk", kicker: "Made by Campton"');
    expect(showcase).toContain('appSlide(app("artcraft"), { id: "artcraft", kicker: "Made by storytold"');
    expect(page).not.toContain("Made by Campton");
    const cat = JSON.parse(read("catalog/apps/catalog.json")) as { apps: { id: string; author?: string; collections: string[] }[] };
    for (const a of cat.apps.filter((x) => x.collections.includes("artcraft-suite"))) expect({ id: a.id, author: a.author }).toEqual({ id: a.id, author: "storytold" });
  });
});
