// How a wallpaper behaves on a light PC, and that indexing the library keeps what you marked.
import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
mock.module("@tauri-apps/api/core", () => ({
  invoke: async () => null, convertFileSrc: (p: string) => p, transformCallback: () => 0, SERIALIZE_TO_IPC_FN: "__TAURI_TO_IPC_KEY__",
  Channel: class {}, Resource: class {}, PluginListener: class {}, addPluginListener: async () => ({}), isTauri: () => false,
}));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {}, emitTo: async () => {} }));
const { framePace } = await import("../studio/backdrop/scene");
const read = (f: string) => readFileSync(join(import.meta.dir, "..", f), "utf8");

describe("a Backdrop Lab wallpaper's pace", () => {
  test("15 frames a second on a light PC is on time, not slow", () => {
    const due = 1000 / 15;
    expect(framePace(67, due)).toBe(-1);
    expect(framePace(120, due)).toBe(1);
    expect(framePace(200, due)).toBe(8);
  });
  test("at 30 and 60 the limits are as before", () => {
    for (const due of [1000 / 30, 1000 / 60]) {
      expect(framePace(34, due)).toBe(-1);
      expect(framePace(45, due)).toBe(0);
      expect(framePace(60, due)).toBe(1);
      expect(framePace(100, due)).toBe(8);
    }
  });
  test("a pause is not a slow frame", () => expect(framePace(5000, 33)).toBe(0));
});

test("picking a picture lets a live scene go, and Calm can be switched off where it shows", () => {
  const card = read("components/WallpaperCard.tsx");
  expect(card).toContain('save({ file: name, scene: "", workspaceScenes: {} })');
  expect(card).toContain("save({ calm: !s.calm })");
});
