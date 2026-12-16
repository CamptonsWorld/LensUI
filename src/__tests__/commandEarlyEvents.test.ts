import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EarlyEvents } from "../command/thread";

describe("Lens Command keeps events that come before their card", () => {
  test("a sum's answer and done wait for the card, in order", () => {
    const early = new EarlyEvents<string>();
    early.hold("r1", "delta 84");
    early.hold("r1", "done");
    expect(early.take("r1")).toEqual(["delta 84", "done"]);
    expect(early.take("r1")).toEqual([]);
  });

  test("only the last few ids are kept: other pages' requests are never claimed", () => {
    const early = new EarlyEvents<number>(3);
    for (let i = 0; i < 6; i++) early.hold(`r${i}`, i);
    expect(early.take("r0")).toEqual([]);
    expect(early.take("r5")).toEqual([5]);
    expect(early.take("r3")).toEqual([3]);
  });

  test("every answer card gets its id through attach, which hands over held events", () => {
    const src = readFileSync(join(import.meta.dir, "..", "command", "CommandSurface.tsx"), "utf8").replace(/\r\n/g, "\n");
    expect(src.split('dispatch({ type: "attachReq"').length - 1).toBe(1);
    expect(src).toContain('dispatch({ type: "attachReq", key, reqId });');
    expect(src).toContain("attachedIds.current.has(d.id) ? onAiDelta(d) : early.current.hold(d.id, { delta: d })");
    expect(src).toContain("for (const e of early.current.take(reqId))");
  });

  test("the Dock's search lists Lens Browser; only its icons leave Lens's windows out", () => {
    const src = readFileSync(join(import.meta.dir, "..", "surfaces", "DockSurface.tsx"), "utf8").replace(/\r\n/g, "\n");
    expect(src).toContain('onDone: () => closeInDockLauncher(),\n    windows: allWindows,');
    expect(src).toContain("const searchSources = {\n    windows: allWindows,");
  });

  test("the Top Bar's window view lists Lens's app windows, each under its own name", () => {
    const src = readFileSync(join(import.meta.dir, "..", "surfaces", "OverviewSurface.tsx"), "utf8").replace(/\r\n/g, "\n");
    expect(src).toContain("const lensSurface = (w: RunningWindow): boolean => !w.lens && /^lens-ui(\\.exe)?$/i.test(w.processName);");
    expect(src).toContain("if (lensSurface(w)) continue;");
    expect(src).toContain("running.filter((w) => !lensSurface(w) && !closeRequested.has(w.hwnd))");
    expect(src).not.toContain('if (proc === "lens-ui.exe" || proc === "lens-ui") continue;');
  });

  test("Command stays compact until it is opened, and Do shows the first-time tip", () => {
    const src = readFileSync(join(import.meta.dir, "..", "command", "CommandSurface.tsx"), "utf8").replace(/\r\n/g, "\n");
    expect(src).toContain("setMode(openedOnce.current ? startMode : settings.defaultMode);");
    expect(src).toContain("openedOnce.current = true;");
    expect(src.split('<Hint id="command-intro"').length - 1).toBe(2);
  });
});
