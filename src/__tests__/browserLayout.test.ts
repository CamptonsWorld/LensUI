// Lens Browser layouts: presets for the common browser shapes, each part its own switch, and the
// default look untouched (docs/plans/browser-layouts.md).
import { describe, expect, test } from "bun:test";
import { DEFAULT_APPEARANCE, DEFAULT_SIDEBAR, type Appearance } from "../browser/api";
import { addressInPane, applyPreset, DEFAULT_LAYOUT, frameBox, frameVars, layoutOf, matchingPreset, PANE_ADDRESS_MIN, paneWidth, PRESETS, setLayout } from "../browser/layout";
import { buttonsHost } from "../browser/windowFrame";

const base: Appearance = { ...DEFAULT_APPEARANCE };

describe("layout model", () => {
  test("settings saved before layouts existed read as today's layout", () => {
    expect(layoutOf(base)).toEqual(DEFAULT_LAYOUT);
    expect(layoutOf(null)).toEqual(DEFAULT_LAYOUT);
    expect(matchingPreset(base)).toBe("lens");
  });

  test("odd saved values fall back or clamp", () => {
    const l = layoutOf({ layout: { preset: "nope" as never, frameGap: 999, frameRadius: -4, lights: "middle" as never, showBack: "yes" as never } });
    expect(l.preset).toBe("lens");
    expect(l.frameGap).toBe(20);
    expect(l.frameRadius).toBe(0);
    expect(l.lights).toBe("end");
    expect(l.showBack).toBe(true);
  });

  test("every preset applies and is then recognised as itself", () => {
    for (const p of PRESETS) {
      const a = applyPreset(base, p.id, DEFAULT_SIDEBAR);
      expect(matchingPreset(a)).toBe(p.id);
      expect(layoutOf(a).preset).toBe(p.id);
    }
  });

  test("a preset never changes colours, type or the Advanced keys", () => {
    const tuned: Appearance = { ...base, accent: "#ff0066", scheme: "dark", typeface: "serif", layout: { ...DEFAULT_LAYOUT, showReload: false } };
    const a = applyPreset(tuned, "sidebar", DEFAULT_SIDEBAR);
    expect(a.accent).toBe("#ff0066");
    expect(a.scheme).toBe("dark");
    expect(a.typeface).toBe("serif");
    expect(layoutOf(a).showReload).toBe(false);
  });

  test("the Sidebar preset is the reference: address in the pane, a framed page, the + menu, no tab row", () => {
    const a = applyPreset(base, "sidebar", DEFAULT_SIDEBAR);
    const l = layoutOf(a);
    expect([l.addressInSidebar, l.pageFrame, l.newMenu, a.tabRow, a.tabsLayout]).toEqual([true, true, true, false, "vertical"]);
  });

  test("changing a part by hand makes the layout custom, and back to a preset when it matches again", () => {
    const side = applyPreset(base, "sidebar", DEFAULT_SIDEBAR);
    const off = setLayout(side, { pageFrame: false });
    expect(layoutOf(off).preset).toBe("custom");
    expect(layoutOf(setLayout(off, { pageFrame: true })).preset).toBe("sidebar");
  });

  test("the address moves into the pane only with the full pane open and tabs vertical", () => {
    const a = applyPreset(base, "sidebar", DEFAULT_SIDEBAR);
    expect(addressInPane(a, { sideOpen: true, horizontal: false, stack: false })).toBe(true);
    expect(addressInPane(a, { sideOpen: false, horizontal: false, stack: false })).toBe(false);
    expect(addressInPane(a, { sideOpen: true, horizontal: false, stack: true })).toBe(false);
    expect(addressInPane(base, { sideOpen: true, horizontal: false, stack: false })).toBe(false);
  });

  test("the window buttons follow the address into the pane", () => {
    const at = (paneTop: boolean) => buttonsHost({ frame: "unified", sideOpen: true, horizontal: false, sideMode: "full", side: "left", firstRow: "toolbar", paneTop });
    expect(at(false)).toBe("top");
    expect(at(true)).toBe("side");
  });

  test("the framed page clears its rounded corners", () => {
    expect(frameBox(DEFAULT_LAYOUT)).toBeNull();
    expect(frameVars(DEFAULT_LAYOUT)).toEqual({});
    const f = frameBox({ ...DEFAULT_LAYOUT, pageFrame: true, frameRadius: 10 })!;
    // A square corner inside a radius-r curve clears it at r(1 - 1/√2) ≈ 0.29r, plus the 1 px border.
    expect(f.inset).toBeGreaterThanOrEqual(1 + 10 * (1 - Math.SQRT1_2));
    expect(frameBox({ ...DEFAULT_LAYOUT, pageFrame: true, frameRadius: 0 })!.inset).toBe(1);
  });
});

describe("the address in the pane", () => {
  test("the pane never squeezes the address below the Search anything box it replaces", () => {
    expect(paneWidth(DEFAULT_SIDEBAR.width, true)).toBe(PANE_ADDRESS_MIN);
    expect(paneWidth(200, true)).toBe(PANE_ADDRESS_MIN);
    expect(paneWidth(400, true)).toBe(400);
  });
  test("without the address the saved width stands", () => {
    expect(paneWidth(200, false)).toBe(200);
    expect(paneWidth(DEFAULT_SIDEBAR.width, false)).toBe(DEFAULT_SIDEBAR.width);
  });
});

describe("pinned side", () => {
  test("pinned tabs sit at the start of the row unless you pick the end", () => {
    expect(layoutOf(base).pinSide).toBe("start");
    expect(layoutOf({ layout: { pinSide: "end" } as never }).pinSide).toBe("end");
    expect(layoutOf({ layout: { pinSide: "middle" } as never }).pinSide).toBe("start");
  });
});
