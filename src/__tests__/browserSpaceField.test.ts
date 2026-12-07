import { describe, expect, test } from "bun:test";
import { leanOf, rgbOf, seeded } from "../browser/SpaceField";
import { newTabOf } from "../browser/newTabPrefs";

describe("new tab space", () => {
  test("the pointer leans the field -0.5..0.5, centre is still", () => {
    expect(leanOf(500, 300, 1000, 600)).toEqual([0, 0]);
    expect(leanOf(0, 0, 1000, 600)).toEqual([-0.5, -0.5]);
    expect(leanOf(2000, -50, 1000, 600)).toEqual([0.5, -0.5]);
    expect(leanOf(10, 10, 0, 0)).toEqual([0, 0]);
  });
  test("the same seed draws the same sky", () => {
    const a = seeded(7);
    const b = seeded(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  test("accent hex to canvas rgb, anything else falls back", () => {
    expect(rgbOf("#8b7cf0")).toBe("139 124 240");
    expect(rgbOf(" #fff ")).toBe("255 255 255");
    expect(rgbOf("var(--x)")).toBe("139 124 240");
  });
  test("stars are on by default and can be turned off", () => {
    expect(newTabOf({}).space).toBe(true);
    expect(newTabOf({ newtab: { space: false } }).space).toBe(false);
  });
});

import { EXTRAS, PANES } from "../browser/settings/panes";
describe("extras", () => {
  test("Extras is a settings section, and only working extras get a switch", () => {
    expect(PANES.some((p) => p.id === "extras")).toBe(true);
    expect(EXTRAS.filter((x) => x.setting).map((x) => x.setting)).toEqual(["blockTrackers", "siteButtons", "autoPip"]);
  });
  test("anything that sends data says what it sends", () => {
    for (const id of ["sponsors", "dislikes"]) expect(EXTRAS.find((x) => x.id === id)?.sends).toBeTruthy();
  });
});
