// Lens Home, the full-screen Dashboard the orb opens (docs/plans/lens-home.md).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { HOME_SECTIONS, HOME_WIDGETS, filterApps, heroTime, isHomeSection } from "../dashboard/home";
import { SPAN } from "../deskwidgets/grid";

const ROOT = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

describe("Lens Home: what it holds", () => {
  test("Home, Apps, Widgets and the Lens Store, in that order", () => {
    expect(HOME_SECTIONS.map((s) => s.id)).toEqual(["home", "apps", "widgets", "store"]);
    expect(isHomeSection("store")).toBe(true);
    expect(isHomeSection("browser")).toBe(false);
  });
  test("the built-in widgets are real desktop widgets and fill five cells by two rows", () => {
    const widgets = read("src/deskwidgets/Widgets.tsx");
    for (const w of HOME_WIDGETS) expect(widgets).toMatch(new RegExp(`\\b${w.kind}:\\s*\\w+Widget`));
    const cells = HOME_WIDGETS.reduce((n, w) => n + SPAN[w.size][0] * SPAN[w.size][1], 0);
    expect(cells).toBe(10);
    expect(read("src/dashboard/lensHome.css")).toContain("grid-template-columns: repeat(5, 152px);");
  });
  test("finding an app needs every word", () => {
    const apps = [{ name: "Lens Monitor" }, { name: "Startup & Uninstall" }, { name: "Notes" }];
    expect(filterApps(apps, "").length).toBe(3);
    expect(filterApps(apps, "  mon ").map((a) => a.name)).toEqual(["Lens Monitor"]);
    expect(filterApps(apps, "lens notes")).toEqual([]);
  });
  test("the header clock is 12-hour without AM/PM", () => {
    expect(heroTime(new Date(2026, 0, 1, 0, 5))).toBe("12:05");
    expect(heroTime(new Date(2026, 0, 1, 14, 3))).toBe("2:03");
  });
});

describe("Lens Home: the window", () => {
  test("flies out of the orb as a panel (or covers the monitor) in frosted Obsidian, solid when Windows says no", () => {
    const rs = read("src-tauri/src/commands/dashboard.rs");
    expect(rs).toContain("Effect::Acrylic");
    expect(rs).toContain("if full { screen_rect(m) } else { panel_rect(m, scale, room) }");
    expect(rs).toContain("flyout::reveal(");
    expect(read("src-tauri/src/config.rs")).toContain("pub home_full_screen: bool");
    expect(read("src/dashboard/DashboardWindow.tsx")).toContain("data-size={size}");
    expect(read("src/dashboard/lensHome.css")).toContain('.mdb-window.lnh-window[data-size="panel"]');
    expect(read("src-tauri/src/lib.rs")).toContain("commands::dashboard::dashboard_glass");
    const w = read("src/dashboard/DashboardWindow.tsx");
    expect(w).toContain('data-glass={glass ? "on" : "off"}');
    expect(read("src/dashboard/lensHome.css")).toContain('.lnh-window[data-glass="off"]');
  });
  test("the Lens Store opens inside the Home, in its own error boundary", () => {
    const w = read("src/dashboard/DashboardWindow.tsx");
    expect(w).toContain('<LensAppsLazy section={storeSection} onSection={setStoreSection} chrome="embedded" />');
    expect(w).toContain("<StoreBoundary>");
    const home = read("src/dashboard/LensHome.tsx");
    expect(home).toContain('onClick={() => toStore("apps")}');
    expect(home).toContain('onClick={() => toStore("plugins")}');
  });
  test("Lens Home draws nothing from Lens itself, so Lens Browser can show the same Home", () => {
    const home = read("src/dashboard/LensHome.tsx");
    expect(home).not.toContain("@tauri-apps/api");
    expect(home).not.toMatch(/\binvoke\(/);
  });
});

describe("Lens Home: the mark (DESIGN.md P11)", () => {
  test("the rail shows the website hero's art, not the CSS orb", () => {
    const home = read("src/dashboard/LensHome.tsx");
    expect(home).toContain("<LensMark size={36}");
    expect(home).not.toContain("<LensCloud");
    expect(read("src/presence/LensMark.tsx")).toContain("HERO_URL");
    expect(read("DESIGN.md")).toContain("**P11. The Lens mark is always hero quality.**");
  });
});
