// Lens Browser's window frame: Lens's traffic lights in one top row by default, placed in the row
// that owns the window's top-left corner.
import { describe, expect, test } from "bun:test";
import { buttonsHost, BUTTON_ORDER, DEFAULT_FRAME, frameOf } from "../browser/windowFrame";
import { DEFAULT_APPEARANCE } from "../browser/api";

const at = (o: Partial<Parameters<typeof buttonsHost>[0]>) =>
  buttonsHost({ frame: "unified", sideOpen: true, horizontal: false, sideMode: "full", side: "left", firstRow: "toolbar", ...o });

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
  test("the buttons go where the top-left corner is", () => {
    expect(at({})).toBe("side");
    expect(at({ sideOpen: false })).toBe("top");
    expect(at({ sideMode: "stack" })).toBe("top");
    expect(at({ side: "right" })).toBe("top");
    expect(at({ horizontal: true, firstRow: "strip" })).toBe("strip");
    expect(at({ horizontal: true, firstRow: "toolbar" })).toBe("top");
  });
  test("top-left reads close, minimise, zoom", () => {
    expect(BUTTON_ORDER).toBe("red-yellow-green");
  });
});
