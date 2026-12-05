// Store pictures and keys (Campton 2026-12-05): real screenshots or a picture you chose, and the
// store's buttons in the left pane's key style.
import { describe, expect, test, beforeEach } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { clearPicture, fitSize, readPicture, savePicture } from "../apps/pictures";

const ROOT = join(import.meta.dir, "..", "..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

describe("your own picture for an app", () => {
  test("shrinks to 1600 px on the long side, never grows", () => {
    expect(fitSize(3200, 1600)).toEqual({ w: 1600, h: 800 });
    expect(fitSize(900, 1800)).toEqual({ w: 800, h: 1600 });
    expect(fitSize(640, 480)).toEqual({ w: 640, h: 480 });
    expect(fitSize(0, 10)).toEqual({ w: 0, h: 0 });
  });
  test("kept per app, only pictures, and removable", () => {
    savePicture("krita", "data:image/jpeg;base64,AAAA");
    expect(readPicture("krita")).toBe("data:image/jpeg;base64,AAAA");
    expect(readPicture("blender")).toBeNull();
    expect(() => savePicture("krita", "javascript:alert(1)")).toThrow();
    clearPicture("krita");
    expect(readPicture("krita")).toBeNull();
  });
  test("cards, the gallery and the app's page all show it", () => {
    expect(read("src/apps/visuals.tsx")).toContain("const mine = usePicture(app.id);");
    expect(read("src/apps/Gallery.tsx")).toContain("const items = mine ? [MINE, ...official] : official;");
    expect(read("src/apps/Detail.tsx")).toContain("<PicturePicker app={app} />");
  });
});

describe("store buttons are pane keys (DESIGN.md §4.2)", () => {
  test("Get/Add and the Browse tiles wear the key face; the standard is written down", () => {
    const keys = read("src/apps/keys.css");
    expect(keys).toContain(".la-browse-tile {");
    expect(keys).toMatch(/\.la-pill:not\(\.la-pill-run\)[^{]*\{\s*border-radius: 10px;\s*background: var\(--la-key-face\)/);
    expect(read("src/apps/LensApps.tsx")).toContain('import "./keys.css";');
    expect(read("src/styles/raised.css")).toContain(".lens-key {");
    expect(read("DESIGN.md")).toContain("| **Pane key** | `.lens-key` |");
  });
});
