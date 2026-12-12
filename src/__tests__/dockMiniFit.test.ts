import { describe, expect, it } from "bun:test";
import { isTight, nextFit } from "../dock/miniFit";

describe("Dock music player fit", () => {
  it("is tight when the player overlaps the apps", () => {
    expect(isTight([{ start: 300, end: 620 }, { start: 492, end: 802 }, { start: 810, end: 1110 }], 1120)).toBe(true);
  });
  it("is tight when a part runs off the screen", () => {
    expect(isTight([{ start: 10, end: 400 }, { start: 410, end: 1130 }], 1120)).toBe(true);
    expect(isTight([{ start: -40, end: 400 }], 1120)).toBe(true);
  });
  it("is not tight when the parts sit side by side", () => {
    expect(isTight([{ start: 400, end: 700 }, { start: 13, end: 323 }, { start: 860, end: 1112 }], 1120)).toBe(false);
  });
  it("ignores parts that are not drawn", () => {
    expect(isTight([{ start: 400, end: 700 }, { start: 500, end: 501 }], 1120)).toBe(false);
  });
  it("steps down: other side of a centred bar, short pill, one key", () => {
    expect(nextFit(0, true, false)).toBe(1);
    expect(nextFit(1, true, false)).toBe(2);
    expect(nextFit(0, false, false)).toBe(2);
    expect(nextFit(2, false, false)).toBe(3);
    expect(nextFit(0, false, true)).toBe(3);
  });
});
