import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { bootPaintFrom, cssColorToHex, toneOfHex } from "../browser/boot";

const read = (p: string) => readFileSync(p, "utf8");

describe("Lens Browser opens in its own colour, never white (docs/plans/smooth-first-open.md)", () => {
  test("the placeholder takes the window's colour from the page URL", () => {
    expect(bootPaintFrom("?surface=browser&paint=0A0A0B&tone=dark")).toEqual({ page: "#0a0a0b", tone: "dark" });
    expect(bootPaintFrom("?surface=browser&paint=f5f5f3")).toEqual({ page: "#f5f5f3", tone: "light" });
    expect(bootPaintFrom("?surface=browser")).toBeNull();
    expect(bootPaintFrom("?paint=red&tone=dark")).toBeNull();
    expect(bootPaintFrom("?paint=%23ffffff")).toBeNull();
  });

  test("the page reports the solid colour it painted", () => {
    expect(cssColorToHex("rgb(10, 10, 11)")).toBe("#0a0a0b");
    expect(cssColorToHex("rgba(10, 10, 11, 0.96)")).toBe("#0a0a0b");
    expect(cssColorToHex("rgb(245 245 243 / 96%)")).toBe("#f5f5f3");
    expect(cssColorToHex("#ABCDEF".toLowerCase())).toBe("#abcdef");
    expect(cssColorToHex("rgba(0, 0, 0, 0)")).toBeNull();
    expect(cssColorToHex("transparent")).toBeNull();
    expect(cssColorToHex("color-mix(in srgb, red 50%, blue)")).toBeNull();
  });

  test("light or dark is cut the same way as the backend's", () => {
    expect(toneOfHex("#ffffff")).toBe("light");
    expect(toneOfHex("#0a0a0b")).toBe("dark");
    expect(toneOfHex("#8c8c8c")).toBe("light");
    expect(toneOfHex("#8b8b8b")).toBe("dark");
    const rust = read("src-tauri/src/browser/boot_paint.rs");
    expect(rust).toContain("0.2126 * r as f64 + 0.7152 * g as f64 + 0.0722 * b as f64");
    expect(rust).toContain("if l >= 140.0");
  });

  test("the window and the web view behind the page are built in that colour", () => {
    const host = read("src-tauri/src/browser/host.rs");
    const open = host.slice(host.indexOf("pub fn open_frame("), host.indexOf("fn first_paint("));
    expect(open.match(/\.background_color\(super::boot_paint::color\(&paint\)\)/g)?.length).toBe(2);
    expect(open).toContain("boot_paint::query(&paint)");
  });

  test("the placeholder shows while the code loads and while tabs are read", () => {
    expect(read("src/main.tsx")).toContain("{ browser: <BrowserBoot /> }");
    expect(read("src/main.tsx")).toContain("<Suspense fallback={bootPlaceholder}>");
    const surface = read("src/browser/BrowserSurface.tsx");
    expect(surface).toContain("if (!view || !s) return <BrowserBoot />;");
    expect(surface).toContain("reportPaint(page, tone).catch(quiet)");
  });

  test("the loading bar waits a blink, so a quick open never flashes it", () => {
    const css = read("src/browser/browserBoot.css");
    expect(css).toMatch(/\.lbb-bar \{[^}]*animation: lbb-fade-in var\(--lens-dur-pop, 200ms\) var\(--lens-ease-open, ease-out\) 250ms forwards;/);
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
});

describe("Quick settings opens on the right tab with its last values", () => {
  test("the tab is sent before the window is shown", () => {
    const rs = read("src-tauri/src/commands/surfaces.rs");
    const open = rs.slice(rs.indexOf("fn open_quicksettings("), rs.indexOf("pub(crate) fn surface_ready_set("));
    const lastEmit = open.lastIndexOf('"lens://qs-tab"');
    const show = open.indexOf('glide_show_surface(&app, "quicksettings", !hover)');
    expect(show).toBeGreaterThan(0);
    expect(lastEmit).toBeLessThan(show);
  });

  test("a tab picked while hidden doesn't slide in; the sliders start from their last values", () => {
    const tsx = read("src/surfaces/QuickSettingsSurface.tsx");
    expect(tsx).toContain("switchTab(t, !shownRef.current)");
    expect(tsx).toContain('${quietSwitch ? " qs-quiet" : ""}');
    expect(tsx).toContain("useState<QuickState>(() => loadQuickCache() ?? QS_DEFAULTS)");
    expect(read("src/surfaces/QuickSettingsSurface.css")).toMatch(/\.qs-panel\.qs-quiet \.qs-pane \{\s*animation: none;/);
  });
});
