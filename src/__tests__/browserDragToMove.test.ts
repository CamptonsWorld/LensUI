import { describe, expect, test } from "bun:test";
import { DRAG_SLOP, isDrag } from "../browser/dragToMove";

describe("address bar drag to move", () => {
  test("a click with a little wobble stays a click", () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(3, 3)).toBe(false);
    expect(isDrag(DRAG_SLOP, 0)).toBe(false);
  });
  test("moving past the slop with the button held is a drag", () => {
    expect(isDrag(DRAG_SLOP + 1, 0)).toBe(true);
    expect(isDrag(-4, 4)).toBe(true);
  });
});
