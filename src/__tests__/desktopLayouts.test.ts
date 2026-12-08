import { describe, expect, test } from "bun:test";
import { DESKTOP_LAYOUTS, LAYOUT_KEYS, activeLayout, applyLayout, layoutById } from "../themes/layouts";
import { DOCK_STYLES } from "../dock/styles";
import { LOOK_PACKS } from "../themes/looks/packs";
import { THEME_PACKS, applyThemePack } from "../themes/packs";
import { sampleConfig } from "./fixtures";

const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], o);

describe("Desktop layouts", () => {
  test("six layouts, unique ids, each naming a real Dock style", () => {
    expect(DESKTOP_LAYOUTS.map((l) => l.id)).toEqual(["lens", "mac", "windows", "windows-classic", "linux", "linux-panel"]);
    for (const l of DESKTOP_LAYOUTS) expect(DOCK_STYLES.some((s) => s.id === l.dock.style)).toBe(true);
  });

  test("applying one sets its keys, is recognised, and changes nothing else", () => {
    const c = sampleConfig();
    for (const l of DESKTOP_LAYOUTS) {
      const next = applyLayout(c, l.id);
      expect(activeLayout(next)).toBe(l.id);
      expect(next.theme).toEqual(c.theme);
      expect(next.dock.pinnedApps).toEqual(c.dock.pinnedApps);
      expect(next.dock.finish).toBe(c.dock.finish);
      expect(next.windowControls.style).toBe(c.windowControls.style);
      expect(next.topBar.height).toBe(c.topBar.height);
      // Only the layout's own keys (and the style's icon size) differ.
      const changed = new Set<string>();
      for (const top of ["topBar", "dock", "windowControls"] as const) {
        for (const k of Object.keys({ ...(c[top] as object), ...(next[top] as object) })) {
          if (JSON.stringify(get(c, `${top}.${k}`)) !== JSON.stringify(get(next, `${top}.${k}`))) changed.add(`${top}.${k}`);
        }
      }
      for (const k of changed) expect([...LAYOUT_KEYS, "dock.iconSize"]).toContain(k);
    }
  });

  test("every pair of layouts differs, so the active one is never ambiguous", () => {
    const c = sampleConfig();
    for (const l of DESKTOP_LAYOUTS) {
      const others = DESKTOP_LAYOUTS.filter((o) => o.id !== l.id && activeLayout(applyLayout(c, o.id)) === l.id);
      expect(others).toEqual([]);
    }
  });

  test("a hand-arranged desk matches none; an unknown id changes nothing", () => {
    const c = applyLayout(sampleConfig(), "mac");
    expect(activeLayout({ ...c, dock: { ...c.dock, position: "left" } })).toBe(null);
    expect(applyLayout(c, "nope")).toBe(c);
  });

  test("Mac-style puts the buttons on the left, close first; Windows layouts have no top bar", () => {
    const mac = applyLayout(sampleConfig(), "mac");
    expect(mac.windowControls.position).toBe("top-left");
    expect(mac.windowControls.order).toBe("red-yellow-green");
    for (const id of ["windows", "windows-classic"]) {
      const w = applyLayout(sampleConfig(), id);
      expect(w.topBar.enabled).toBe(false);
      expect(w.dock.systemArea).toBe("dock");
    }
    expect(applyLayout(sampleConfig(), "windows-classic").dock.alignment).toBe("left");
  });

  test("a theme never moves anything; looks only name a layout that exists", () => {
    const c = applyLayout(sampleConfig(), "lens");
    for (const p of [...THEME_PACKS, ...LOOK_PACKS]) {
      if (p.layout) expect(layoutById(p.layout)).toBeDefined();
      const next = applyThemePack(c, p.id);
      expect(activeLayout(next)).toBe("lens");
    }
  });

  test("Windows and 90s looks use Windows-style buttons; Mac looks keep traffic lights", () => {
    for (const p of LOOK_PACKS) {
      if (p.family === "Windows" || p.id === "look-bevel-95") expect(p.controlStyle).toBe("caption");
      if (p.family === "Mac") expect(p.controlStyle.startsWith("traffic")).toBe(true);
    }
  });
});
