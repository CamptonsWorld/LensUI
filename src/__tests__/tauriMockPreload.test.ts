// Guardrail for tools/test/tauri-mock-preload.ts. bun's mock.module replaces a module for the
// whole run, so a test that mocks "@tauri-apps/api/core" with only `invoke` used to break any
// later file that loads a real surface ("Export named 'SERIALIZE_TO_IPC_FN' not found", "Export
// named 'Window' not found"), depending on file order. The preload lays every such mock over the
// real exports. These tests fail if the preload is unhooked or stops covering a module.
import { afterAll, describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { realTauriExports } from "../../tools/test/tauri-mock-preload";

const ROOT = join(import.meta.dir, "../..");

// Mocks outlive the file, so hand the next file the real modules back.
afterAll(() => {
  for (const name of ["core", "event", "window", "app"]) mock.module(`@tauri-apps/api/${name}`, () => ({}));
});

describe("a small Tauri mock can't break the files that run after it", () => {
  test("bun loads the preload before every test file", () => {
    const bunfig = readFileSync(join(ROOT, "bunfig.toml"), "utf8");
    expect(bunfig).toMatch(/\[test\][^[]*preload\s*=\s*\[[^\]]*tools\/test\/tauri-mock-preload\.ts/);
  });

  test("the preload knows the real modules Lens imports", () => {
    for (const name of ["core", "event", "window", "webview", "webviewWindow", "app", "dpi"]) {
      expect(realTauriExports(`@tauri-apps/api/${name}`).length).toBeGreaterThan(0);
    }
    expect(realTauriExports("@tauri-apps/api/core")).toContain("SERIALIZE_TO_IPC_FN");
    expect(realTauriExports("@tauri-apps/api/window")).toContain("Window");
  });

  test("a mock with one function keeps every other export, and the test's function wins", async () => {
    mock.module("@tauri-apps/api/core", () => ({ invoke: async () => "from the test" }));
    mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
    mock.module("@tauri-apps/api/window", () => ({ getCurrentWindow: () => ({ label: "test" }) }));

    const core = (await import("@tauri-apps/api/core")) as Record<string, unknown>;
    const event = (await import("@tauri-apps/api/event")) as Record<string, unknown>;
    const win = (await import("@tauri-apps/api/window")) as Record<string, unknown>;

    for (const [spec, mod] of [["core", core], ["event", event], ["window", win]] as const) {
      for (const name of realTauriExports(`@tauri-apps/api/${spec}`)) expect(mod).toHaveProperty(name);
    }
    expect(await (core.invoke as (c: string) => Promise<unknown>)("anything")).toBe("from the test");
    expect((win.getCurrentWindow as () => { label: string })().label).toBe("test");
    // The two names CI tripped on.
    expect(typeof core.SERIALIZE_TO_IPC_FN).toBe("string");
    expect(typeof win.Window).toBe("function");
  });

  test("a real surface module still loads after the small mocks above", async () => {
    // webviewWindow imports Window, Webview and SERIALIZE_TO_IPC_FN by name: the exact chain that failed.
    const mod = await import("@tauri-apps/api/webviewWindow");
    expect(typeof mod.WebviewWindow).toBe("function");
  });

  test("a later mock replaces an earlier one instead of stacking on it", async () => {
    mock.module("@tauri-apps/api/core", () => ({ invoke: async () => 1, convertFileSrc: () => "first" }));
    mock.module("@tauri-apps/api/core", () => ({ invoke: async () => 2 }));
    const core = (await import("@tauri-apps/api/core")) as Record<string, (...a: unknown[]) => unknown>;
    expect(await core.invoke("x")).toBe(2);
    expect(core.convertFileSrc).not.toBeUndefined();
    expect(core.convertFileSrc.toString()).not.toContain("first");
  });

  test("an async factory is merged too", async () => {
    mock.module("@tauri-apps/api/app", async () => ({ getVersion: async () => "9.9.9" }));
    const app = (await import("@tauri-apps/api/app")) as Record<string, unknown>;
    expect(await (app.getVersion as () => Promise<string>)()).toBe("9.9.9");
    for (const name of realTauriExports("@tauri-apps/api/app")) expect(app).toHaveProperty(name);
  });
});
