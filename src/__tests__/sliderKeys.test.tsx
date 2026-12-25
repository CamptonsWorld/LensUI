// The keys a slider and a dial share (src/ui/sliderKeys.ts).
import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RotaryDial } from "../components/RotaryDial";
import { sliderKey } from "../ui/sliderKeys";

describe("slider keys", () => {
  const range = { min: 0, max: 100, step: 5 };

  test("arrows go one step, Page Up and Page Down a tenth, Home and End to the ends", () => {
    expect(["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown"].map((k) => sliderKey(k, 40, range))).toEqual([45, 45, 35, 35]);
    expect(["PageUp", "PageDown", "Home", "End"].map((k) => sliderKey(k, 40, range))).toEqual([50, 30, 0, 100]);
  });

  test("a leap is whole steps, and never less than one", () => {
    expect(sliderKey("PageUp", 0, { min: 0, max: 30, step: 2 })).toBe(4);
    expect(sliderKey("PageUp", 1, { min: 0.8, max: 1.4, step: 0.2 })).toBeCloseTo(1.2);
  });

  test("any other key is left alone", () => {
    for (const key of ["Tab", "Enter", " ", "a", "Escape"]) expect(sliderKey(key, 40, range)).toBeNull();
  });

  test("a dial can be reached with Tab, and says its value the way it shows it", () => {
    const html = renderToStaticMarkup(<RotaryDial label="Speed" value={1.2} min={0.8} max={1.4} step={0.1} format={(v) => `${v}x`} onChange={() => {}} />);
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-valuetext="1.2x"');
  });
});
