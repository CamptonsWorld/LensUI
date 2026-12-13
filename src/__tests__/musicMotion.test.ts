// How much the music mini player moves, by Performance tier and window (src/music/motion.ts). Every
// display's Dock ran its own moving copy: about 8% of a processor core per Dock on a three-screen
// PC while music played (0.7.2 measure).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isMainBar, musicMotion } from "../music/motion";

const ROOT = join(import.meta.dir, "..", "..");

describe("music player motion", () => {
  test("the main display's Dock and Top Bar are main; other displays' copies are not", () => {
    expect(isMainBar("dock")).toBe(true);
    expect(isMainBar("topbar")).toBe(true);
    expect(isMainBar("")).toBe(true);
    expect(isMainBar("dock-1920_0")).toBe(false);
    expect(isMainBar("dock-m2560_m517")).toBe(false);
    expect(isMainBar("topbar-1")).toBe(false);
  });

  test("Full moves everywhere, Balanced on the main display only, Light holds still", () => {
    expect(musicMotion("full", "dock-1920_0")).toEqual({ visualizer: true, marqueeLoops: true });
    expect(musicMotion("balanced", "dock")).toEqual({ visualizer: true, marqueeLoops: false });
    expect(musicMotion("balanced", "dock-1920_0")).toEqual({ visualizer: false, marqueeLoops: false });
    expect(musicMotion("light", "dock")).toEqual({ visualizer: false, marqueeLoops: false });
    // Unknown or not yet known: Balanced.
    expect(musicMotion(null, "dock-1920_0")).toEqual(musicMotion("balanced", "dock-1920_0"));
    expect(musicMotion("FULL", "dock")).toEqual(musicMotion("full", "dock"));
  });

  test("the mini player follows it: visualizer timer and the title that scrolls once", () => {
    const src = readFileSync(join(ROOT, "src", "music", "MiniPlayer.tsx"), "utf8");
    expect(src).toContain("musicMotion(usePerfTier(), windowLabel)");
    expect(src).toContain("|| !motion.visualizer) return;");
    expect(src).toContain('motion.marqueeLoops ? "" : " is-once"');
    expect(src).toContain("key={s.label}");
    const css = readFileSync(join(ROOT, "src", "music", "music.css"), "utf8");
    expect(css).toContain(".lm-mini-label.lm-marquee.is-once > span { animation-iteration-count: 1; }");
  });
});
