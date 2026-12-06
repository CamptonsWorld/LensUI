import { describe, expect, test } from "bun:test";
import { ownScene } from "../surfaces/wallpaperScene";
import { readFileSync } from "node:fs";

// docs/plans/follow-through.md: a wallpaper chosen in a newer or dev build still shows the
// person's own wallpaper in a build that lacks that scene, never an empty desktop.
describe("the wallpaper follows the person across builds", () => {
  test("a scene this build has is shown as it is", () => {
    expect(ownScene({ scene: "backdrop", recentScenes: ["sand"], sceneOptions: {} })).toBe("backdrop");
  });

  test("a scene from a newer build falls back to the last one this build has", () => {
    expect(ownScene({ scene: "comet-dev", recentScenes: ["galaxy-dust", "sand", "backdrop"], sceneOptions: {} })).toBe("sand");
  });

  test("with no history it falls back to the person's Backdrop Lab look", () => {
    // Campton's wallpaper.json on 2026-12-04 had "space" from a dev build (now a real scene) and Moon Sea in options.
    expect(ownScene({ scene: "comet-dev", sceneOptions: { backdrop: { preset: "custom", code: "LBG1.x" } } })).toBe("backdrop");
  });

  test("Space is a scene this build has, so a dev build's Space wallpaper keeps showing", () => {
    expect(ownScene({ scene: "space", sceneOptions: { backdrop: { preset: "custom", code: "LBG1.x" } } })).toBe("space");
  });

  test("no scene means the picture or video file", () => {
    expect(ownScene({ scene: "", recentScenes: ["sand"], sceneOptions: {} })).toBe("");
  });
});

describe("what would quietly move every saved choice", () => {
  const conf = JSON.parse(readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
  test("the app identifier never changes (it names the WebView data folder and the install)", () => {
    expect(conf.identifier).toBe("com.lens.ui");
  });
  test("windows keep the http scheme (https would give every page a new origin and empty storage)", () => {
    const windows: { useHttpsScheme?: boolean }[] = conf.app?.windows ?? [];
    expect(windows.some((w) => w.useHttpsScheme === true)).toBe(false);
  });
});
