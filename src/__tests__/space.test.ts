// Space scene: the particle galaxy wallpaper (docs/plans/particle-galaxy.md).
import { describe, expect, test } from "bun:test";
import { sceneById } from "../playground/registry";
import { normaliseOptions } from "../playground/types";
import { FrameBudget, spaceOptionsOf, spaceQualityOf, spaceScene, SPACE_SCENE_ID } from "../studio/zen/space/scene";
import { spaceLiveSettings } from "../studio/zen/apply";
import type { WallpaperSettings } from "../surfaces/wallpaperTypes";

describe("space scene", () => {
  test("is a wallpaper scene with a frame budget", () => {
    expect(sceneById(SPACE_SCENE_ID)).toBe(spaceScene);
    expect(spaceScene.interactive).toBe(false);
    expect(spaceScene.calm).toBe(true);
    expect(spaceScene.maxFps).toBeLessThanOrEqual(24);
  });

  test("options map to the renderer and stay in range", () => {
    const o = normaliseOptions(spaceScene, {});
    expect(spaceOptionsOf(o)).toEqual({ motion: 1, stars: 1, meteors: 1, bloom: 0.3 });
    const wild = spaceOptionsOf({ motion: 9, meteors: -3, glow: 5, stars: false });
    expect(wild.motion).toBe(2);
    expect(wild.meteors).toBe(0);
    expect(wild.bloom).toBeCloseTo(0.6);
    expect(wild.stars).toBe(0);
  });

  test("old layered-picture settings still load", () => {
    // The previous Space scene kept a "pixel" look; it has no meaning now and must not break anything.
    const o = normaliseOptions(spaceScene, { pixel: "3", motion: 1.5, quality: "low" });
    expect(spaceQualityOf(o)).toBe("low");
    expect(spaceOptionsOf(o).motion).toBe(1.5);
    expect(spaceQualityOf({ quality: "ultra" })).toBe("balanced");
  });

  test("the frame budget steps the drawing size down when frames run late, and back up slowly", () => {
    const b = new FrameBudget();
    const target = 1000 / 24;
    let t = 1000;
    let scale: number | null = null;
    for (let i = 0; i < 60 && scale === null; i++) scale = b.tick((t += target * 2), target);
    expect(scale).toBeCloseTo(0.9);
    // a paused gap is not counted
    expect(b.tick((t += 5000), target)).toBeNull();
    for (let i = 0; i < 2000; i++) b.tick((t += target), target);
    expect(b.scale).toBe(1);
    // never below half size
    for (let i = 0; i < 2000; i++) b.tick((t += target * 3), target);
    expect(b.scale).toBe(0.5);
  });

  test("Set as live wallpaper keeps the other scenes' settings", () => {
    const prev = { enabled: false, scene: "zen", calm: true, sceneOptions: { zen: { preset: "isles" } } } as unknown as WallpaperSettings;
    const next = spaceLiveSettings(prev, { motion: 0.5 });
    expect(next.enabled).toBe(true);
    expect(next.scene).toBe(SPACE_SCENE_ID);
    expect(next.calm).toBe(false);
    expect(next.sceneOptions?.zen).toEqual({ preset: "isles" });
    expect(next.sceneOptions?.[SPACE_SCENE_ID]).toEqual({ motion: 0.5 });
  });
});
