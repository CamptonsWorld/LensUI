// Drag a pane's edge to size it: the maths behind the grip (src/ui/PaneGrip.tsx).
import { describe, expect, test } from "bun:test";
import { clampWidth, dragWidth, keyWidth } from "../ui/PaneGrip";

const r = { min: 200, max: 380 };

describe("pane grip", () => {
  test("drags clamp to the pane's range", () => {
    expect(dragWidth(272, 40, "right", r)).toBe(312);
    expect(dragWidth(272, 400, "right", r)).toBe(380);
    expect(dragWidth(272, -400, "right", r)).toBe(200);
  });
  test("a pane on the right grows as the pointer moves left", () => {
    expect(dragWidth(300, -20, "left", r)).toBe(320);
  });
  test("arrow keys step 8, Shift 32; Home and End jump to the ends; other keys do nothing", () => {
    expect(keyWidth(272, "ArrowRight", false, "right", r)).toBe(280);
    expect(keyWidth(272, "ArrowLeft", true, "right", r)).toBe(240);
    expect(keyWidth(272, "ArrowLeft", false, "left", r)).toBe(280);
    expect(keyWidth(272, "Home", false, "right", r)).toBe(200);
    expect(keyWidth(272, "End", false, "right", r)).toBe(380);
    expect(keyWidth(272, "a", false, "right", r)).toBeNull();
    expect(clampWidth(250.6, r)).toBe(251);
  });
});
