// Lens Browser's window frame: Lens's traffic lights in one top row by default, placed in the row
// that owns the window's top-right corner.
import { describe, expect, test } from "bun:test";
import { buttonOrder, buttonsHost, DEFAULT_FRAME, frameOf } from "../browser/windowFrame";
import { DEFAULT_APPEARANCE } from "../browser/api";

const at = (o: Partial<Parameters<typeof buttonsHost>[0]>) =>
  buttonsHost({ frame: "unified", sideOpen: true, horizontal: false, sideMode: "full", side: "left", panel: false, firstRow: "toolbar", ...o });

describe("browser window frame", () => {
  test("unified is the default, also for settings saved before it existed", () => {
    expect(DEFAULT_FRAME).toBe("unified");
    expect(DEFAULT_APPEARANCE.frame).toBe("unified");
    expect(frameOf({})).toBe("unified");
    expect(frameOf(null)).toBe("unified");
    expect(frameOf({ frame: "windows" })).toBe("windows");
  });
  test("the Windows title bar draws no buttons of Lens's own", () => {
    expect(at({ frame: "windows" })).toBe("none");
  });
  test("the buttons go where the top-right corner is", () => {
    expect(at({})).toBe("top");
    expect(at({ panel: true })).toBe("panel");
    expect(at({ side: "right" })).toBe("side");
    expect(at({ side: "right", panel: true })).toBe("side");
    expect(at({ side: "right", sideMode: "stack" })).toBe("top");
    expect(at({ side: "right", sideOpen: false, panel: true })).toBe("panel");
    expect(at({ horizontal: true, firstRow: "strip" })).toBe("strip");
    expect(at({ horizontal: true, firstRow: "toolbar" })).toBe("top");
  });
  test("they follow Lens's button order, close in the far corner by default", () => {
    expect(buttonOrder(undefined)).toBe("yellow-green-red");
    expect(buttonOrder("red-yellow-green")).toBe("red-yellow-green");
    expect(buttonOrder("nonsense")).toBe("yellow-green-red");
  });
});
