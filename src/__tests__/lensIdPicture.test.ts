// Lens ID pictures (src/identity/picture.ts): a colour or a small bitmap, checked the same way in
// the app and on the server. Docs: docs/LENS_ID.md.
import { describe, expect, test } from "bun:test";
import { PICTURE_COLORS, PICTURE_MAX, centreSquare, cleanPicture, colorFor, initialsOf } from "../identity/picture";
import { contrastRatio } from "../themes/packs";
// @ts-ignore plain JS shared with the Worker
import { cardPicture } from "../../tools/lens-server/src/lensid.mjs";

const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

describe("a Lens ID picture", () => {
  test("is a colour or a small bitmap, from an object or its JSON text", () => {
    expect(cleanPicture({ kind: "color", color: "#2563EB" })).toEqual({ kind: "color", color: "#2563eb" });
    expect(cleanPicture(JSON.stringify({ kind: "photo", data: JPEG }))).toEqual({ kind: "photo", data: JPEG });
  });

  test("never an SVG, a link, script, or something huge", () => {
    for (const bad of [null, undefined, 5, "nope", { kind: "photo", data: "data:image/svg+xml;base64,PHN2Zz4=" }, { kind: "photo", data: "https://example.com/me.png" }, { kind: "photo", data: "javascript:alert(1)" }, { kind: "photo", data: "data:image/png;base64,AAAA\" onerror=\"x" }, { kind: "photo", data: "data:image/png;base64," + "A".repeat(PICTURE_MAX) }, { kind: "color", color: "red" }, { kind: "pet", id: "x" }]) {
      expect(cleanPicture(bad)).toBeNull();
    }
  });

  test("the app and the server agree on every case", () => {
    const cases: unknown[] = [{ kind: "color", color: "#0E7490" }, { kind: "photo", data: JPEG }, { kind: "photo", data: "data:image/gif;base64,AAAA" }, { kind: "color", color: "#12" }, { kind: "photo", data: "data:image/webp;base64,AAAA==" }, "text"];
    for (const picture of cases) {
      const server = cardPicture({ profile: { picture } });
      expect(server ? JSON.parse(server) : null).toEqual(cleanPicture(typeof picture === "string" ? null : picture));
    }
  });

  test("with no picture a name gets initials on a colour that is the same every time, and white reads on every colour", () => {
    expect(initialsOf("Rhea Okafor")).toBe("RO");
    expect(initialsOf("  mori ")).toBe("M");
    expect(initialsOf("")).toBe("?");
    expect(colorFor("Juno Park")).toBe(colorFor("Juno Park"));
    expect(PICTURE_COLORS as readonly string[]).toContain(colorFor("Tal"));
    for (const c of PICTURE_COLORS) expect(contrastRatio("#ffffff", c)).toBeGreaterThanOrEqual(4.5);
  });

  test("a photo is cut to its centre square", () => {
    expect(centreSquare(400, 300)).toEqual([50, 0, 300]);
    expect(centreSquare(300, 400)).toEqual([0, 50, 300]);
    expect(centreSquare(96, 96)).toEqual([0, 0, 96]);
  });
});
