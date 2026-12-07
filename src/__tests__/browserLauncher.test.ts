// Hold + in Lens Browser: what the "Start something new" window offers and where it opens
// (src/browser/NewLauncher.tsx).
import { describe, expect, test } from "bun:test";
import { installedLaunchApps, launcherAt, launcherItems } from "../browser/NewLauncher";

describe("launcherItems", () => {
  test("everything with Lens on and a page open", () => {
    expect(launcherItems({ ai: true, hasTab: true, store: true }).map((i) => i.id)).toEqual(["tab", "chat", "paste", "reopen", "note", "split", "reader", "folder", "space", "find", "store"]);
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

describe("launcherAt", () => {
  test("under the button", () => {
    expect(launcherAt({ left: 100, right: 124, top: 60, bottom: 84 }, 1440, 900)).toEqual({ x: 100, y: 90 });
  });
  test("kept inside the window at the right edge", () => {
    expect(launcherAt({ left: 1420, right: 1440, top: 60, bottom: 84 }, 1440, 900).x).toBe(1440 - 260 - 8);
  });
  test("above the button when there's no room below", () => {
    expect(launcherAt({ left: 10, right: 30, top: 860, bottom: 884 }, 1440, 900).y).toBe(860 - 380 - 6);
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
