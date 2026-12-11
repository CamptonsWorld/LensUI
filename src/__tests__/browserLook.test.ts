// Lens Browser colours, key style and lines, and a look shared in a .lenstheme file
// (docs/plans/browser-layouts.md).
import { describe, expect, test } from "bun:test";
import { DEFAULT_APPEARANCE, type Appearance } from "../browser/api";
import { contrast, DEFAULT_LOOK, lookClasses, lookOf } from "../browser/look";
import { browserPalette } from "../browser/palette";
import { browserFromPart, browserPart } from "../browser/lookFile";
import { applyPreset, layoutOf } from "../browser/layout";
import { DEFAULT_SIDEBAR } from "../browser/api";
import { applyDockPart, importLensTheme, themeParts } from "../themes/lenstheme";
import { BACKDROPS, MOVING_BACKDROPS } from "../browser/themes";
import type { LensConfig } from "../types/lens";

describe("browser look", () => {
  test("nothing set keeps the theme's own look", () => {
    expect(lookOf(DEFAULT_APPEARANCE)).toEqual(DEFAULT_LOOK);
    expect(browserPalette(DEFAULT_APPEARANCE).vars).toEqual({});
    expect(lookClasses(DEFAULT_LOOK)).toBe("");
  });
  test("only real colours for known surfaces get through", () => {
    const l = lookOf({ look: { colors: { frame: "#112233", page: "red", bogus: "#000000" } as never, keys: "wobbly" as never, borders: "bold" } });
    expect(l.colors).toEqual({ frame: "#112233" });
    expect(browserPalette({ scheme: "auto", look: l }).vars["--lb-plate"]).toBe("#112233");
    expect(l.keys).toBe("raised");
    expect(lookClasses({ ...l, keys: "flat" })).toBe(" lb-keys-flat lb-borders-bold");
  });
  test("moving backdrops are real backdrops", () => {
    for (const id of MOVING_BACKDROPS) expect(BACKDROPS.some((b) => b.id === id)).toBe(true);
  });
});

describe("a browser look in a theme file", () => {
  const mine: Appearance = { ...applyPreset(DEFAULT_APPEARANCE, "sidebar", DEFAULT_SIDEBAR), accent: "#ff8800", newtabHidden: ["secret.example"], look: { colors: { frame: "#101010" }, keys: "flat", borders: "none" } };

  test("the part leaves out the sites hidden from your new tab", () => {
    expect("newtabHidden" in browserPart(mine)).toBe(false);
  });

  test("a look goes round a file unchanged, and the receiver keeps their own hidden sites", () => {
    const theirs: Appearance = { ...DEFAULT_APPEARANCE, newtabHidden: ["theirs.example"] };
    const got = browserFromPart(JSON.parse(JSON.stringify(browserPart(mine))), theirs);
    expect(got.newtabHidden).toEqual(["theirs.example"]);
    expect(got.accent).toBe("#ff8800");
    expect(layoutOf(got).addressInSidebar).toBe(true);
    expect(lookOf(got)).toEqual({ colors: { frame: "#101010" }, keys: "flat", borders: "none" });
  });

  test("hostile values fall back to the receiver's own", () => {
    const got = browserFromPart({ scheme: "neon", dither: 9999, accent: "url(x)", sidebar: { width: 5 }, backdrop: "../../x" }, DEFAULT_APPEARANCE);
    expect(got.scheme).toBe(DEFAULT_APPEARANCE.scheme);
    expect(got.dither).toBe(100);
    expect(got.accent).toBe(DEFAULT_APPEARANCE.accent);
    expect(got.sidebar?.width).toBe(200);
    expect(got.backdrop).toBe(DEFAULT_APPEARANCE.backdrop);
    expect(() => browserFromPart("nope", DEFAULT_APPEARANCE)).toThrow();
  });
});

describe("theme files carry a Dock and a browser look", () => {
  const cfg = { dock: { iconSize: 40, style: "floating", finish: "matte", pinnedApps: [{ id: "x" }], position: "bottom" }, theme: { preset: "obsidian" } } as unknown as LensConfig;

  test("parts are listed for the file's card", () => {
    expect(themeParts({ lenstheme: 1, theme: {}, dock: {}, browser: {}, backdrop: "LBG1.x" })).toEqual(["desktop", "dock", "browser", "wallpaper"]);
    expect(themeParts(null)).toEqual([]);
  });

  test("a Dock part changes shape and material, never pins or the edge it sits on", () => {
    const next = applyDockPart(cfg, { finish: "glass", iconSize: 999, style: "<script>", pinnedApps: [], position: "top" });
    expect(next.dock.finish).toBe("glass");
    expect(next.dock.iconSize).toBe(96);
    expect(next.dock.style).toBe("floating");
    expect(next.dock.pinnedApps).toEqual(cfg.dock.pinnedApps);
    expect(next.dock.position).toBe("bottom");
  });

  test("a file with only a browser or Dock look is still a theme file, and leaves the desktop alone", () => {
    expect(importLensTheme(cfg, { lenstheme: 1, name: "b", browser: {} })).toEqual(cfg);
    expect(importLensTheme(cfg, { lenstheme: 1, name: "d", dock: { finish: "glass" } }).dock.finish).toBe("glass");
    expect(() => importLensTheme(cfg, { lenstheme: 1, name: "x" })).toThrow();
  });
});

describe("look colours stay readable (Fable pass)", () => {
  test("text too close to the page colour is left out, readable text stays", () => {
    const vars = (look: unknown) => browserPalette({ scheme: "auto", look } as never).vars;
    expect(vars({ colors: { page: "#101010", text: "#141414" } })["--lens-fg"]).toBeUndefined();
    expect(vars({ colors: { page: "#101010", text: "#f0f0f0" } })["--lens-fg"]).toBe("#f0f0f0");
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 0);
  });
  test("the Lines style wins over a Lines colour", () => {
    const vars = (look: unknown) => browserPalette({ scheme: "auto", look } as never).vars;
    expect(vars({ colors: { lines: "#ff0000" }, borders: "none" })["--lens-border"]).toBeUndefined();
    const bold = vars({ colors: { lines: "#ff0000" }, borders: "bold" });
    expect(bold["--lens-border-strong"]).toBe("#ff0000");
    expect(bold["--lens-border"]).toBeUndefined();
  });
});
