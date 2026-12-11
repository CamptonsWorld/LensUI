// The desktop row (docs/plans/desktop-row.md): what goes in which kind, pins, and where it sits.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { countLabel, pinnedItems, pinRects, rowGroups, rowKindOf, rowOrigin, ROW_KINDS, setPinned, stalePins } from "../deskrow/model";
import { applyChoices, describeChoices } from "../setup/flow";
import type { DItem } from "../surfaces/desktop/organiseModel";

const it = (name: string, extra: Partial<DItem> = {}): DItem => {
  const dot = name.lastIndexOf(".");
  return { name, path: `C:\\Users\\me\\Desktop\\${name}`, isDir: false, isShortcut: false, ext: dot > 0 ? name.slice(dot + 1) : "", ...extra };
};

const desk: DItem[] = [
  it("Projects", { isDir: true, ext: "" }),
  it("Chrome.lnk", { isShortcut: true }),
  it("setup-tool.exe"),
  it("Holiday.jpg"),
  it("cv.pdf"),
  it("notes.md"),
  it("song.mp3"),
  it("old.zip"),
  it("Budget.xlsx"),
];

describe("desktop row kinds", () => {
  test("every item lands in one of the five kinds", () => {
    expect(rowKindOf(desk[0])).toBe("folders");
    expect(rowKindOf(desk[1])).toBe("apps");
    expect(rowKindOf(desk[2])).toBe("other"); // "setup-tool.exe" is an installer
    expect(rowKindOf(it("Blender.exe"))).toBe("apps");
    expect(rowKindOf(desk[3])).toBe("images");
    expect(rowKindOf(desk[4])).toBe("documents");
    expect(rowKindOf(desk[5])).toBe("documents");
    expect(rowKindOf(desk[6])).toBe("other");
    expect(rowKindOf(desk[7])).toBe("other");
  });

  test("the row keeps its order, sorts by name and hides empty kinds", () => {
    const g = rowGroups(desk);
    expect(g.map((x) => x.kind.id)).toEqual(["folders", "apps", "images", "documents", "other"]);
    expect(g.find((x) => x.kind.id === "apps")!.items.map((i) => i.name)).toEqual(["Chrome.lnk"]);
    expect(g.find((x) => x.kind.id === "documents")!.items.map((i) => i.name)).toEqual(["Budget.xlsx", "cv.pdf", "notes.md"]);
    expect(rowGroups([desk[3]]).map((x) => x.kind.id)).toEqual(["images"]);
    expect(rowGroups([])).toEqual([]);
  });

  test("pinned items stay on the desktop, not in the row", () => {
    const pins = [desk[3].path.toUpperCase(), desk[0].path];
    const g = rowGroups(desk, pins);
    expect(g.some((x) => x.kind.id === "images")).toBe(false);
    expect(g.some((x) => x.kind.id === "folders")).toBe(false);
    expect(pinnedItems(desk, pins).map((i) => i.name)).toEqual(["Holiday.jpg", "Projects"]);
    // A pin whose file has gone is simply not drawn.
    expect(pinnedItems(desk, ["C:\\gone.txt"])).toEqual([]);
  });

  test("pins whose file has gone are found, whatever their case", () => {
    expect(stalePins(desk, [desk[0].path.toUpperCase(), "C:\\gone.txt"])).toEqual(["C:\\gone.txt"]);
    expect(stalePins(desk, [])).toEqual([]);
  });

  test("pinning never duplicates and putting back removes it", () => {
    const a = setPinned([], "C:\\a.txt", true);
    expect(setPinned(a, "c:\\A.TXT", true)).toEqual(["c:\\A.TXT"]);
    expect(setPinned(a, "C:\\a.txt", false)).toEqual([]);
    expect(setPinned(undefined, "C:\\b", true)).toEqual(["C:\\b"]);
  });

  test("counts read naturally", () => {
    expect(countLabel(ROW_KINDS[2], 1)).toBe("1 image");
    expect(countLabel(ROW_KINDS[2], 3)).toBe("3 images");
    expect(countLabel(ROW_KINDS[4], 2)).toBe("2 items");
  });
});

describe("where the row sits", () => {
  const bar = { enabled: true, autoHide: "never", revealDelayMs: 0, hideDelayMs: 0, height: 34, floating: false };
  test("under the Top Bar, clear of a Dock on the left or top", () => {
    expect(rowOrigin({ topBar: bar, dock: { position: "bottom", iconSize: 48 } } as never)).toEqual({ x: 14, y: 48 });
    expect(rowOrigin({ topBar: { ...bar, enabled: false }, dock: { position: "bottom", iconSize: 48 } } as never)).toEqual({ x: 14, y: 14 });
    expect(rowOrigin({ topBar: bar, dock: { position: "left", iconSize: 48 } } as never).x).toBe(14 + 76);
    expect(rowOrigin({ topBar: bar, dock: { position: "top", iconSize: 48 } } as never).y).toBe(48 + 76);
    expect(rowOrigin(null)).toEqual({ x: 14, y: 14 });
  });

  test("pinned tiles stack under the row and wrap into a new column", () => {
    const r = pinRects(12, { x: 14, y: 48 }, 600);
    expect(r[0].y).toBeGreaterThan(48 + 44);
    for (const p of r) expect(p.y + p.h).toBeLessThanOrEqual(600);
    expect(new Set(r.map((p) => p.x)).size).toBeGreaterThan(1);
  });
});

describe("setup", () => {
  const base = { func: { desktopRow: false }, magicWaves: {}, dock: { pinnedApps: [] }, topBar: {}, theme: {} } as never;
  test("Finish writes the desktop row only when it was chosen", () => {
    expect(applyChoices(base, { extras: {}, desktopRow: true }, "0.6.0").func.desktopRow).toBe(true);
    expect(applyChoices(base, { extras: {} }, "0.6.0").func.desktopRow).toBe(false);
    expect(describeChoices({ extras: {}, desktopRow: true }, (x) => x, (x) => x)).toContain("Desktop row: on");
  });
});

describe("safety", () => {
  test("the row never moves, renames or deletes a file", () => {
    const src = readFileSync(new URL("../deskrow/DeskRow.tsx", import.meta.url), "utf8") + readFileSync(new URL("../deskrow/model.ts", import.meta.url), "utf8");
    const code = src.replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/organiseApply|desktop_organise|recycle|rename/i);
  });
});

describe("right-click menu", () => {
  test("is placed from its measured size, not a fixed guess", () => {
    const src = readFileSync(new URL("../deskrow/DeskRow.tsx", import.meta.url), "utf8");
    expect(src).toContain("placeMenu(menu, el.offsetWidth, el.offsetHeight");
    expect(src).not.toMatch(/innerHeight - \d+|innerWidth - 232/);
  });
});
