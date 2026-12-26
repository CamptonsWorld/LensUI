import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { frameRest, outOfSight } from "../surfaces/wallpaperTypes";

// The script that runs first in a web page used as the wallpaper (src-tauri/src/app/wallpaper_frame.js),
// against a window with a clock and a screen we turn by hand.
const SCRIPT = readFileSync("src-tauri/src/app/wallpaper_frame.js", "utf8");

type Rest = { fps: number; still: boolean };

function frame(hz: number) {
  let now = 1;
  let ids = 0;
  const jobs = new Map<number, { at: number; every: number; run: () => void }>();
  let frames: Array<(t: number) => void> = [];
  const heard: unknown[] = [];
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const parent = { postMessage: (m: unknown) => heard.push(m) };
  const media = { paused: false, pause() { this.paused = true; }, play() { this.paused = false; } };
  const add = (every: boolean) => (run: () => void, ms = 0) => {
    jobs.set(++ids, { at: now + ms, every: every ? Math.max(1, ms) : 0, run });
    return ids;
  };
  const win: Record<string, unknown> = {
    top: {}, parent, frames: [], performance: { now: () => now },
    document: { readyState: "complete", querySelectorAll: () => [media], getAnimations: () => [] },
    requestAnimationFrame: (cb: (t: number) => void) => { frames.push(cb); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: add(false), setInterval: add(true),
    clearTimeout: (id: number) => void jobs.delete(id), clearInterval: (id: number) => void jobs.delete(id),
    addEventListener: (n: string, f: (e: unknown) => void) => void (listeners[n] ??= []).push(f),
  };
  win.window = win;
  new Function("window", SCRIPT)(win);
  const send = (n: string, e: object = {}) => {
    let stopped = false;
    for (const f of listeners[n] ?? []) f({ ...e, stopImmediatePropagation: () => { stopped = true; } });
    return stopped;
  };
  let shown = now;
  return {
    win: win as unknown as Window & typeof globalThis,
    media, heard,
    load: () => send("load"),
    size: () => send("resize"),
    tell: (rest: Rest, source: unknown = parent) => send("message", { data: { lensWallpaper: rest }, source }),
    /** Lets `ms` pass, one ms at a time, with the screen refreshing at `hz`. */
    pass(ms: number) {
      for (const end = now + ms; now < end; ) {
        now += 1;
        for (const [id, j] of [...jobs]) {
          if (j.at > now) continue;
          if (j.every) j.at = now + j.every;
          else jobs.delete(id);
          j.run();
        }
        if (now - shown >= 1000 / hz) {
          shown += 1000 / hz;
          const due = frames;
          frames = [];
          for (const cb of due) cb(shown);
        }
      }
    },
  };
}

/** A page that draws every frame it gets and ticks every 50 ms, and how often it did. */
function drawingPage(hz: number) {
  const f = frame(hz);
  const seen = { frames: 0, ticks: 0, waits: 0 };
  const draw = () => { seen.frames++; f.win.requestAnimationFrame(draw); };
  f.win.requestAnimationFrame(draw);
  f.win.setInterval(() => seen.ticks++, 50);
  const wait = () => { seen.waits++; f.win.setTimeout(wait, 50); };
  f.win.setTimeout(wait, 50);
  return { ...f, seen };
}

describe("a web page as the wallpaper", () => {
  for (const hz of [60, 144]) for (const fps of [15, 30, 60]) {
    test(`draws at ${fps} fps on a ${hz} Hz screen`, () => {
      const p = drawingPage(hz);
      p.tell({ fps, still: false });
      p.pass(500);
      const from = p.seen.frames;
      p.pass(4000);
      expect(Math.abs((p.seen.frames - from) / 4 - fps)).toBeLessThanOrEqual(fps * 0.07);
    });
  }

  test("draws its first picture, then holds still, and picks up where it was", () => {
    const p = drawingPage(60);
    p.tell({ fps: 30, still: true });
    p.pass(200);
    p.load();
    p.pass(1000);
    expect(p.seen.frames).toBeGreaterThan(20);
    p.pass(4000);
    const rest = { ...p.seen };
    p.pass(5000);
    expect(p.seen).toEqual(rest);
    expect(p.media.paused).toBe(true);
    p.tell({ fps: 30, still: false });
    p.pass(1000);
    expect(p.media.paused).toBe(false);
    expect(p.seen.frames - rest.frames).toBeGreaterThanOrEqual(28);
    expect(p.seen.ticks - rest.ticks).toBeGreaterThanOrEqual(19);
    expect(p.seen.waits - rest.waits).toBeGreaterThanOrEqual(17);
  });

  test("a held page may draw again after its size changes", () => {
    const p = drawingPage(60);
    p.tell({ fps: 30, still: true });
    p.load();
    p.pass(5000);
    const rest = p.seen.frames;
    p.size();
    p.pass(5000);
    expect(p.seen.frames).toBeGreaterThan(rest + 20);
    const again = p.seen.frames;
    p.pass(5000);
    expect(p.seen.frames).toBe(again);
  });

  test("a frame or timer the page called off never runs", () => {
    const p = frame(60);
    let ran = 0;
    p.win.cancelAnimationFrame(p.win.requestAnimationFrame(() => ran++));
    p.win.clearTimeout(p.win.setTimeout(() => ran++, 20));
    p.win.clearInterval(p.win.setInterval(() => ran++, 20));
    // Called off by an earlier callback of the same frame.
    let second = 0;
    p.win.requestAnimationFrame(() => p.win.cancelAnimationFrame(second));
    second = p.win.requestAnimationFrame(() => ran++);
    p.pass(500);
    expect(ran).toBe(0);
  });

  test("asks as it starts, listens only to the window around it, and keeps the talk from the page", () => {
    const p = drawingPage(60);
    expect(p.heard).toEqual([{ lensWallpaper: "ask" }]);
    p.pass(100);
    p.load();
    p.pass(4000);
    expect(p.tell({ fps: 30, still: true }, {})).toBe(true);
    const from = p.seen.frames;
    p.pass(1000);
    expect(p.seen.frames).toBeGreaterThan(from + 50);
  });
});

describe("what the wallpaper window tells it", () => {
  test("any pause holds it still, and only an unseen one hides it", () => {
    expect(frameRest(30, null)).toEqual({ fps: 30, still: false });
    for (const why of ["calm", "battery", "battery-saver", "idle", "covered", "locked"]) expect(frameRest(60, why)).toEqual({ fps: 60, still: true });
    expect(["calm", "battery", "battery-saver", "idle", null].some(outOfSight)).toBe(false);
    expect(outOfSight("covered") && outOfSight("locked")).toBe(true);
  });
  test("both ways a wallpaper window is built give its frames the script", () => {
    expect(readFileSync("src-tauri/src/app/setup.rs", "utf8")).toContain("frame_rules(b.lens_engine(label), label).build()");
    expect(readFileSync("src-tauri/src/commands/wallpaper.rs", "utf8")).toContain("frame_rules(b, &label).build()");
  });
});
