// Files dropped on a Dock icon open with that app (src/dock/hooks/useFileDrop.ts). The hook used
// a bare `listen`, whose target is every window: a file dropped on Settings, the Launcher or
// another display's Dock was measured against each Dock page too and opened with whichever icon
// sat at the same spot there, once per Dock.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ownDropEvents } from "../dock/hooks/useFileDrop";

describe("Dock file drop", () => {
  test("listens for its own window's drag events only", () => {
    // Tauri sends a window's drag events to listeners on its webview (Webview or WebviewWindow
    // with that label); a "Window" target never gets them and "Any" gets every window's.
    expect(ownDropEvents("dock")).toEqual({ target: { kind: "WebviewWindow", label: "dock" } });
    expect(ownDropEvents("dock-1920_0")).toEqual({ target: { kind: "WebviewWindow", label: "dock-1920_0" } });
  });

  test("every drag listener passes that target", () => {
    const src = readFileSync(join(import.meta.dir, "../dock/hooks/useFileDrop.ts"), "utf8");
    const calls = src.match(/listen<DragDropPayload>\("tauri:\/\/drag-[a-z]+"/g) ?? [];
    expect(calls.length).toBe(3);
    expect(src.match(/, own\),/g)?.length).toBe(calls.length);
  });
});
