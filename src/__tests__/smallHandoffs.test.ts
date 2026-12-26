// Small rules that several pages share: files dropped on a page, a list under a resting mouse, an
// Undo pressed after the settings moved on, and Escape inside Settings.
import { afterEach, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { filePaths, unsavedNote } from "../shell/droppedFiles";
import { pointerMoved } from "../ui/pointerMoved";

const src = join(import.meta.dir, "..");
const read = (f: string) => readFileSync(join(src, f), "utf8");
const file = (name: string) => ({ name }) as File;

describe("files dropped on a page", () => {
  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const before = g.window;
  afterEach(() => {
    g.window = before;
  });
  const withHost = (reply: (id: number, n: number) => unknown) => {
    const heard = new Set<(e: { data: unknown }) => void>();
    const webview = {
      postMessageWithAdditionalObjects: (m: { lensFiles: number }, files: ArrayLike<unknown>) =>
        queueMicrotask(() => heard.forEach((fn) => fn({ data: reply(m.lensFiles, files.length) }))),
      addEventListener: (_: string, fn: (e: { data: unknown }) => void) => heard.add(fn),
      removeEventListener: (_: string, fn: (e: { data: unknown }) => void) => heard.delete(fn),
    };
    g.window = { ...(before ?? {}), setTimeout, clearTimeout, chrome: { webview } } as Record<string, unknown>;
    return heard;
  };

  test("each file gets its own path, and the listener goes", async () => {
    const heard = withHost((id) => ({ lensFiles: id, paths: ["C:\\a.txt", null] }));
    expect(await filePaths([file("a.txt"), file("b.png")])).toEqual(["C:\\a.txt", null]);
    expect(heard.size).toBe(0);
  });

  test("an answer to another question is not taken, and no answer means no paths", async () => {
    withHost((id) => ({ lensFiles: id + 100, paths: ["C:\\other.txt"] }));
    expect(await filePaths([file("a.txt")], 20)).toEqual([null]);
  });

  test("a file that isn't on this PC is named", () => {
    expect(unsavedNote([file("a.txt")], ["C:\\a.txt"])).toBeNull();
    expect(unsavedNote([file("a.txt"), file("b.png")], ["C:\\a.txt", null])).toContain("b.png");
  });
});

test("a row that slides under a resting mouse is not pointed at", () => {
  pointerMoved({ screenX: 10, screenY: 10 });
  expect(pointerMoved({ screenX: 10, screenY: 10 })).toBe(false);
  expect(pointerMoved({ screenX: 11, screenY: 10 })).toBe(true);
});

test("an Undo never hands back the settings copy from before the change", () => {
  // `updateConfig(old copy)` changes nothing (configPatch.test.ts): every Undo goes through undoEdit.
  const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
  const wrong = files.filter((f) => /(updateConfig|onApplyConfig|onApplyPack|saveGroups)\((undo|before|prev|r\.prevConfig|res\.prevConfig|prevConfig)\)/.test(read(f)));
  expect(wrong).toEqual([]);
});

test("Escape in a part of Settings closes that part, not Settings", () => {
  expect(read("surfaces/ControlCenterSurface.tsx")).toContain("escapeIsForWindow(e.key, e.defaultPrevented)");
  for (const f of ["components/ShortcutsCard.tsx", "components/WindowRulesCard.tsx", "themeux/ThemeTab.tsx"]) {
    const s = read(f);
    expect(s.slice(s.indexOf('"Escape"'), s.indexOf('"Escape"') + 160)).toContain("preventDefault()");
  }
});
