// Hold + in Lens Browser: what the "Start something new" window offers and where it opens
// (src/browser/NewLauncher.tsx).
import { describe, expect, test } from "bun:test";
import { installedLaunchApps, launcherAt, launcherItems, LENS_LAUNCH_APPS, nearLauncher } from "../browser/NewLauncher";

describe("launcherItems", () => {
  test("everything with Lens on and a page open", () => {
    expect(launcherItems({ ai: true, hasTab: true, store: true }).map((i) => i.id)).toEqual(["tab", "chat", "store", "note", "split", "reader", "paste", "reopen", "folder", "space", "find"]);
  });
  test("no Lens chat with Lens off, no split without a page", () => {
    const ids = launcherItems({ ai: false, hasTab: false, store: false }).map((i) => i.id);
    expect(ids).not.toContain("chat");
    expect(ids).not.toContain("split");
    expect(ids).not.toContain("store");
    expect(ids).not.toContain("reader");
    expect(ids).not.toContain("note");
    expect(ids[0]).toBe("tab");
  });
});

describe("launcherAt: it unfolds from the + (2026-12-07, Campton)", () => {
  test("under the button, hanging from its left edge", () => {
    expect(launcherAt({ left: 100, right: 124, top: 60, bottom: 84 }, 1440, 900)).toEqual({ x: 100, y: 90, maxH: 380, from: "left" });
  });
  test("near the right edge it hangs from the button's right edge instead", () => {
    const at = launcherAt({ left: 1400, right: 1424, top: 60, bottom: 84 }, 1440, 900);
    expect(at.x).toBe(1424 - 260);
    expect(at.from).toBe("right");
  });
  test("never flips above the button: it scrolls in the room below", () => {
    const at = launcherAt({ left: 10, right: 30, top: 600, bottom: 624 }, 1440, 900, 260, 700);
    expect(at.y).toBe(630);
    expect(at.maxH).toBe(900 - 630 - 8);
  });
});

test("with a split open, the item closes it", () => {
  expect(launcherItems({ ai: false, hasTab: true, store: false, split: true }).find((i) => i.id === "split")?.label).toBe("Close split view");
});

test("your apps: up to six, pinned tabs keep their tab", () => {
  const apps = Array.from({ length: 8 }, (_, i) => ({ title: `App ${i}`, url: `https://a${i}.example`, tabId: i === 0 ? "t0" : undefined }));
  const rows = launcherItems({ ai: false, hasTab: false, store: true, apps }).filter((i) => i.id === "app");
  expect(rows.length).toBe(6);
  expect(rows[0].tabId).toBe("t0");
  expect(new Set(rows.map((r) => r.key)).size).toBe(6);
});

test("installed store apps: web apps in a tab, desktop apps in their own window", () => {
  const catalog = { apps: [
    { id: "excalidraw", name: "Excalidraw", homepage: "https://excalidraw.com", install: { method: "web", url: "https://excalidraw.com" } },
    { id: "artcraft", name: "ArtCraft", homepage: "https://example.com/artcraft", install: { method: "githubRelease" } },
  ] };
  const rows = installedLaunchApps(["artcraft", "excalidraw", "gone"], catalog);
  expect(rows).toEqual([
    { title: "ArtCraft", url: "https://example.com/artcraft", appId: "artcraft", window: true },
    { title: "Excalidraw", url: "https://excalidraw.com", appId: "excalidraw", window: false },
  ]);
  const items = launcherItems({ ai: false, hasTab: false, store: false, apps: rows });
  expect(items.find((i) => i.appId === "artcraft")?.line).toBe("Opens in its own window");
});

test("Lens apps come right after New tab and Chat, as tiles, the Store last (2026-12-07, Campton)", () => {
  const lens = LENS_LAUNCH_APPS.map((id) => ({ id, short: id, blurb: "" }));
  const items = launcherItems({ ai: true, hasTab: false, store: true, lens });
  expect(items.slice(0, 2).map((i) => i.id)).toEqual(["tab", "chat"]);
  const tiles = items.filter((i) => i.group === 1);
  expect(tiles.map((i) => i.coreId ?? i.id)).toEqual([...LENS_LAUNCH_APPS, "store"]);
});

test("the list stays while the pointer is on it, on its +, or crossing between", () => {
  const anchor = { left: 100, right: 124, top: 60, bottom: 84 };
  const box = { left: 100, right: 380, top: 90, bottom: 500, x: 100, y: 90, width: 280, height: 410, toJSON() {} } as DOMRect;
  expect(nearLauncher(110, 70, box, anchor)).toBe(true);
  expect(nearLauncher(110, 87, box, anchor)).toBe(true);
  expect(nearLauncher(300, 300, box, anchor)).toBe(true);
  expect(nearLauncher(700, 300, box, anchor)).toBe(false);
});
