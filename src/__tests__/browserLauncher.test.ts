// Hold + in Lens Browser: what the "Start something new" window offers and where it opens
// (src/browser/NewLauncher.tsx).
import { describe, expect, test } from "bun:test";
import { launcherAt, launcherItems } from "../browser/NewLauncher";

describe("launcherItems", () => {
  test("everything with Lens on and a page open", () => {
    expect(launcherItems({ ai: true, hasTab: true, store: true }).map((i) => i.id)).toEqual(["tab", "chat", "split", "note", "folder", "space", "reopen", "paste", "store"]);
  });
  test("no Lens chat with Lens off, no split without a page", () => {
    const ids = launcherItems({ ai: false, hasTab: false, store: false }).map((i) => i.id);
    expect(ids).not.toContain("chat");
    expect(ids).not.toContain("split");
    expect(ids).not.toContain("store");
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
