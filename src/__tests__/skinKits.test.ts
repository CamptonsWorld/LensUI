import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LOOK_KITS, lookRootState, validateLook } from "../themes/looks/look";
import { LOOK_PACKS } from "../themes/looks/packs";

const css = readFileSync(join(import.meta.dir, "../themes/kits/kits.css"), "utf8");

describe("skin kits (docs/plans/skin-kits.md)", () => {
  test("each kit belongs to one built-in look, and the look keeps it through its validator", () => {
    for (const kit of LOOK_KITS) {
      const owners = LOOK_PACKS.filter((p) => p.look?.kit === kit);
      expect(owners.length).toBe(1);
      expect(validateLook(owners[0].look).kit).toBe(kit);
    }
  });

  test("a kit is an id from the list, never anything else", () => {
    expect(validateLook({ kit: "bevel-95" }).kit).toBe("bevel-95");
    expect(validateLook({ kit: "url(evil)" } as never).kit).toBeUndefined();
    expect(validateLook({ kit: 95 } as never).kit).toBeUndefined();
  });

  test("the kit reaches <html> as data-look-kit", () => {
    expect(lookRootState({ kit: "sky-glass", edge: "solid" }, "#3366FF").attrs.lookKit).toBe("sky-glass");
    expect(lookRootState({ edge: "solid" }, "#3366FF").attrs.lookKit).toBeUndefined();
  });

  test("the stylesheet draws every kit, stays off in high contrast, and loads nothing", () => {
    for (const kit of LOOK_KITS) expect(css).toContain(`[data-look-kit="${kit}"]`);
    for (const m of css.matchAll(/:root[^\s{,]*\[data-look-kit="/g)) expect(m[0]).toContain(':not([data-contrast="high"])');
    expect(css).not.toMatch(/url\(|@import|expression\(/i);
  });
});
