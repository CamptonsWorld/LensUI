// Lens Browser's colours come from one place, and every Appearance control changes what its name
// says (docs/plans/browser-appearance.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { browserAccentLook } from "../browser/accentLook";
import { COLOR_KEYS, contrast, MIN_TEXT_CONTRAST } from "../browser/look";
import { activeTheme, browserPalette, COLOR_LINES, mix, paletteFrom, SCHEME_TOKENS, toneOf } from "../browser/palette";
import { STOCK_THEMES } from "../browser/themes";

const read = (p: string) => readFileSync(join(import.meta.dir, "..", "..", p), "utf8");
const ratio = (a: string, b: string) => contrast(a, b) ?? 0;
const FG = ["--lens-fg", "--lens-fg-strong", "--lens-fg-secondary"] as const;
const SURFACES = ["--lb-plate", "--lens-bg-base", "--lens-bg-surface", "--lens-bg-elevated"] as const;

describe("light and dark are the browser's own", () => {
  test("following Lens with nothing set: the browser paints nothing of its own", () => {
    const p = browserPalette({ scheme: "auto" });
    expect(p.vars).toEqual({});
    expect(p.tone).toBeNull();
    expect(p.frame).toBeNull();
  });

  test("Light and Dark move the frame and the ink with the words", () => {
    for (const tone of ["light", "dark"] as const) {
      const p = browserPalette({ scheme: tone });
      expect(p.tone).toBe(tone);
      expect(p.vars).toEqual(SCHEME_TOKENS[tone]);
      // The frame is the plate. It used to stay as Lens had it, under words of the other scheme.
      expect(p.vars["--lb-plate"]).toBeTruthy();
      expect(p.vars["--lens-ink"]).toBe(tone === "dark" ? "255 255 255" : "0 0 0");
      for (const s of SURFACES) for (const f of FG) expect(ratio(p.vars[f], p.vars[s])).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      expect(ratio(p.vars["--lens-fg-muted"], p.vars["--lb-plate"])).toBeGreaterThanOrEqual(3);
    }
  });

  test("the frame writes the palette, and tells the stylesheets which scheme is the browser's", () => {
    const src = read("src/browser/BrowserSurface.tsx");
    expect(src.includes("browserPalette(appearance")).toBe(true);
    expect(src.includes("...colours.vars")).toBe(true);
    expect(src.includes('data-lb-scheme={colours.tone ?? "auto"}')).toBe(true);
    expect(src.includes("lb-own-accent")).toBe(true);
    // Light-only rules follow the browser's scheme, not just the window's.
    const css = read("src/browser/frameLook.css");
    expect(css.includes('.lb-root[data-lb-scheme="light"]')).toBe(true);
    expect(css.includes('.lb-root:not([data-lb-scheme="dark"])')).toBe(true);
  });
});

describe("a theme colours the whole browser", () => {
  test("every theme with a frame gives readable words on its frame, pages and cards", () => {
    const bad: string[] = [];
    for (const t of STOCK_THEMES) {
      if (!t.frame) continue;
      const scheme = t.patch.scheme;
      const p = browserPalette({ scheme, theme: t.id });
      if (p.vars["--lb-plate"] !== t.frame) bad.push(`${t.id}: frame not painted`);
      if (scheme !== "auto" && p.tone !== scheme) bad.push(`${t.id}: frame is ${p.tone}, theme says ${scheme}`);
      for (const s of SURFACES) for (const f of FG) if (ratio(p.vars[f], p.vars[s]) < MIN_TEXT_CONTRAST) bad.push(`${t.id}: ${f} on ${s}`);
      if (ratio(p.vars["--lens-fg-muted"], p.vars["--lb-plate"]) < 3) bad.push(`${t.id}: quiet text on the frame`);
    }
    expect(bad).toEqual([]);
  });

  test("a theme holds while its light or dark does; switching scheme lets it go", () => {
    const dusk = STOCK_THEMES.find((t) => t.id === "dusk")!;
    expect(activeTheme({ scheme: dusk.patch.scheme, theme: "dusk" })?.id).toBe("dusk");
    const other = dusk.patch.scheme === "dark" ? "light" : "dark";
    expect(activeTheme({ scheme: other, theme: "dusk" })).toBeNull();
    expect(browserPalette({ scheme: other, theme: "dusk" }).vars).toEqual(SCHEME_TOKENS[other]);
    expect(activeTheme({ scheme: "dark", theme: "nope" })).toBeNull();
  });
});

describe("your colours change what they name", () => {
  const withLook = (colors: Record<string, string>, borders?: string, scheme: "auto" | "light" | "dark" = "auto") =>
    browserPalette({ scheme, look: { colors, ...(borders ? { borders } : {}) } } as never);

  test("Frame seeds the rest: a pale frame gets dark words, a dark one light words", () => {
    expect(toneOf("#f2ead8")).toBe("light");
    expect(toneOf("#101820")).toBe("dark");
    expect(toneOf("#c0182a")).toBe("dark"); // white reads on a strong red
    for (const frame of ["#f2ead8", "#101820", "#c0182a", "#ffe100", "#000000", "#ffffff", "#7a7a7a"]) {
      const v = paletteFrom(frame);
      expect(v["--lb-plate"]).toBe(frame);
      for (const s of SURFACES) for (const f of FG) expect(ratio(v[f], v[s])).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
    const pale = withLook({ frame: "#f2ead8" }, undefined, "dark");
    expect(pale.tone).toBe("light"); // your frame decides, over the scheme switch
    expect(pale.vars["--lens-ink"]).toBe("0 0 0");
  });

  test("a black frame still shows its cards", () => {
    const v = paletteFrom("#000000");
    expect(v["--lens-bg-elevated"]).not.toBe("#000000");
  });

  test("Pages and Cards replace their own surface and nothing else", () => {
    const base = browserPalette({ scheme: "dark" }).vars;
    const p = withLook({ page: "#102030", raised: "#203040" }, undefined, "dark").vars;
    expect(p["--lens-bg-base"]).toBe("#102030");
    expect(p["--lens-pack-base"]).toBe("#102030");
    expect(p["--lens-bg-elevated"]).toBe("#203040");
    expect(p["--lb-plate"]).toBe(base["--lb-plate"]);
    expect(p["--lens-fg"]).toBe(base["--lens-fg"]);
  });

  test("Text sets every weight of text, and the ink", () => {
    const p = withLook({ text: "#ffd9a0" }, undefined, "dark").vars;
    expect(p["--lens-fg"]).toBe("#ffd9a0");
    expect(p["--lens-fg-strong"]).toBe("#ffd9a0");
    expect(p["--lens-fg-secondary"]).toBe(mix("#ffd9a0", SCHEME_TOKENS.dark["--lb-plate"], 0.2));
    expect(p["--lens-fg-muted"]).not.toBe(SCHEME_TOKENS.dark["--lens-fg-muted"]);
    expect(p["--lens-ink"]).toBe("255 217 160");
  });

  test("Text that would not read on the frame or the cards is left out", () => {
    expect(withLook({ text: "#2a2a2e" }, undefined, "dark").vars["--lens-fg"]).toBe(SCHEME_TOKENS.dark["--lens-fg"]);
    // Following Lens: judged against what Lens paints.
    const lens = { surface: "#0b0b0e", card: "#15151a" };
    expect(browserPalette({ scheme: "auto", look: { colors: { text: "#101014" } } } as never, lens).vars["--lens-fg"]).toBeUndefined();
    const ok = browserPalette({ scheme: "auto", look: { colors: { text: "#f4f4f4" } } } as never, lens).vars;
    expect(ok["--lens-fg"]).toBe("#f4f4f4");
    expect(ok["--lens-fg-secondary"]).toBe(mix("#f4f4f4", "#0b0b0e", 0.2));
  });

  test("Quiet text wins over the quiet weight Text gives", () => {
    const p = withLook({ text: "#ffffff", quiet: "#9fb4ff" }, undefined, "dark").vars;
    expect(p["--lens-fg-muted"]).toBe("#9fb4ff");
  });

  test("Lines: the style decides first", () => {
    expect(withLook({ lines: "#ff0000" }, "none").vars["--lens-border"]).toBeUndefined();
    const soft = withLook({ lines: "#ff0000" }).vars;
    expect(soft["--lens-border"]).toBe("#ff0000");
    expect(soft["--lens-border-strong"]).toBe("#ff0000");
  });

  test("every colour says what it changes", () => {
    for (const k of COLOR_KEYS) expect(COLOR_LINES[k.id].length).toBeGreaterThan(8);
    const src = read("src/browser/LayoutPanel.tsx");
    expect(src.includes("COLOR_LINES[k.id]")).toBe(true);
  });
});

describe("the accent shows on the frame", () => {
  test("its tokens are computed on the browser's own frame and cards", () => {
    const look = browserAccentLook({ accent: "#38bdf8", scheme: "dark", theme: "dusk" })!;
    const p = browserPalette({ scheme: "dark", theme: "dusk" });
    expect(look.surface).toBe(p.frame!);
    expect(look.card).toBe(p.card!);
    expect(look.scheme).toBe("dark");
  });

  test("your own accent colours the tab you're on and the loading bar", () => {
    const css = read("src/browser/frameLook.css");
    expect(/\.lb-root\.lb-own-accent \.lb-side \.lb-tab\.is-active/.test(css)).toBe(true);
    expect(/\.lb-root\.lb-own-accent \.lb-loadbar/.test(css)).toBe(true);
  });
});

describe("the tab reads simply", () => {
  const src = read("src/browser/CustomisePanel.tsx");
  test("Theme, Accent and Layout first; the rest under More options, on the same page", () => {
    const at = (s: string) => src.indexOf(s);
    const order = ['title="Theme"', 'title="Accent"', 'title="Layout"', "<MoreOptions", 'title="Your colours"', 'title="Tabs"', 'title="New tab page"', 'title="Your looks"'].map(at);
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  test("every card says what it changes, and following Lens is always one press away", () => {
    expect(src.includes("Follow Lens")).toBe(true);
    expect(src.includes("Colours the whole browser")).toBe(true);
    expect(src.includes("Colours the tab you're on")).toBe(true);
  });
  test("its stylesheet keeps to the press rules", () => {
    expect(/:active/.test(read("src/browser/appearance.css"))).toBe(false);
  });
});
