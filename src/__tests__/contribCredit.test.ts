import { describe, expect, test } from "bun:test";
import { creditFields, creditLine, readCredit } from "../contrib/credit";
import { parseGalleryIndex } from "../plugins/gallery";
import { importLensTheme, exportLensTheme } from "../themes/lenstheme";
import { sampleConfig } from "./fixtures";

const ID = "did:key:z6MkhaXgBZDvotDkL5257faiztiGiC2QtKLGpbnnEGta2doK";

describe("maker credit in shared files", () => {
  test("reads a full credit", () => {
    const c = readCredit({ by: { name: "Ada", lensId: ID, url: "https://github.com/ada" }, licence: "mit", madeWith: "Claude Code" });
    expect(c.by).toEqual({ name: "Ada", lensId: ID, url: "https://github.com/ada" });
    expect(c.licence).toBe("MIT");
    expect(c.licenceStated).toBe(true);
    expect(c.madeWith).toBe("Claude Code");
    expect(c.verified).toBe(false);
    expect(creditLine(c)).toBe("By Ada · MIT · made with Claude Code");
  });

  test("a plain name, or the old author field, counts", () => {
    expect(readCredit({ by: "Ada" }).by?.name).toBe("Ada");
    expect(readCredit({ author: "Grace" }).by?.name).toBe("Grace");
  });

  test("no credit: unknown maker under MIT", () => {
    const c = readCredit(null);
    expect(c.by).toBeNull();
    expect(c.licence).toBe("MIT");
    expect(c.licenceStated).toBe(false);
    expect(creditLine(c)).toBe("Unknown maker · MIT");
  });

  test("drops what doesn't fit", () => {
    const c = readCredit({
      by: { name: "A\u202eda\u0000 " + "x".repeat(200), lensId: "did:key:nope", url: "javascript:alert(1)" },
      licence: "All rights reserved",
      madeWith: 42,
    });
    expect(c.by?.name.startsWith("Ada x")).toBe(true);
    expect(c.by?.name.length).toBeLessThanOrEqual(60);
    expect(c.by?.lensId).toBeNull();
    expect(c.by?.url).toBeNull();
    expect(c.licence).toBe("MIT");
    expect(c.licenceStated).toBe(false);
    expect(c.madeWith).toBeNull();
  });

  test("a Lens ID alone still names the maker", () => {
    expect(readCredit({ by: { lensId: ID } }).by?.name).toBe("Lens ID " + ID.slice(-6));
  });

  test("creditFields writes only clean, filled parts", () => {
    expect(creditFields({ name: " Ada ", licence: "Apache-2.0", madeWith: "" })).toEqual({ by: { name: "Ada" }, licence: "Apache-2.0" });
    expect(creditFields({})).toEqual({ licence: "MIT" });
  });

  test("gallery entries carry credit, falling back to the inline theme", () => {
    const g = parseGalleryIndex({
      lensGallery: 1,
      themes: [
        { id: "a", name: "A", by: { name: "Ada" }, licence: "CC0-1.0" },
        { id: "b", name: "B", theme: { lenstheme: 1, name: "B", by: "Grace", madeWith: "Cursor" } },
        { id: "c", name: "C" },
      ],
    });
    expect(creditLine(g.themes[0].credit)).toBe("By Ada · CC0-1.0");
    expect(creditLine(g.themes[1].credit)).toBe("By Grace · MIT · made with Cursor");
    expect(g.themes[2].credit.by).toBeNull();
  });

  test("credit fields never change settings on import", () => {
    const base = sampleConfig();
    const file = exportLensTheme(base, "x");
    const withCredit = { ...file, by: { name: "Ada" }, licence: "MIT", madeWith: "Claude Code" };
    expect(importLensTheme(base, withCredit)).toEqual(importLensTheme(base, file));
  });
});
