// Setup's wallpaper thumbnails: drawn one per idle slot by one shared renderer (src/setup/wallThumb.tsx),
// never a GPU context per tile (docs/SAFETY_STANDARDS.md S2).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createThumbQueue } from "../setup/wallThumb";

describe("setup wallpaper thumbnails", () => {
  test("one thumbnail is drawn per slot, in order", () => {
    const slots: (() => void)[] = [];
    const q = createThumbQueue((run) => slots.push(run));
    const drawn: number[] = [];
    for (let i = 0; i < 8; i++) q.add(() => drawn.push(i));
    expect(slots.length).toBe(1); // eight tiles, one slot asked for at a time
    expect(drawn).toEqual([]); // nothing is drawn while the page is being built
    slots.shift()!();
    expect(drawn).toEqual([0]);
    expect(slots.length).toBe(1);
    while (slots.length) slots.shift()!();
    expect(drawn).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(q.size).toBe(0);
  });

  test("a tile that left the page is not drawn, and one that fails does not stop the rest", () => {
    const slots: (() => void)[] = [];
    const q = createThumbQueue((run) => slots.push(run));
    const drawn: string[] = [];
    q.add(() => {
      throw new Error("lost context");
    });
    const cancel = q.add(() => drawn.push("gone"));
    q.add(() => drawn.push("kept"));
    cancel();
    expect(() => slots.shift()!()).toThrow();
    while (slots.length) slots.shift()!();
    expect(drawn).toEqual(["kept"]);
  });

  test("setup's still thumbnails never mount a scene each", () => {
    for (const file of ["setup/Tour.tsx", "setup/DesktopStudio.tsx"]) {
      const src = readFileSync(join(import.meta.dir, "..", file), "utf8");
      expect(src).toContain("<WallThumb ");
      expect(/<PlaygroundView[^>]*\bstill\b/.test(src)).toBe(false);
    }
  });
});
