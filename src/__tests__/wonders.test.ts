// The interactive wallpapers' pure parts: cursor smoothing, the quality step-down, the music poll
// that must stop while the wallpaper is paused, and the settings every picker writes.
import { afterEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Pointer, Quality } from "../playground/wonders/gpu";
import { listenToMusic, musicPolling, stepMusic } from "../playground/wonders/music";
import { wonderSettings } from "../playground/wonders/apply";
import { WONDER_SCENES } from "../playground/wonders";
import { sceneById } from "../playground/registry";
import type { InputState } from "../playground/types";

const idle: InputState = { x: -1, y: -1, inside: false, buttons: 0, alt: false, events: [] };
const at = (x: number, y: number, events: InputState["events"] = []): InputState => ({ x, y, inside: true, buttons: 0, alt: false, events });

describe("Pointer", () => {
  test("follows the cursor with y up, and keeps clicks for a few seconds", () => {
    const p = new Pointer(3);
    for (let i = 0; i < 60; i++) p.step(1 / 30, at(150, 25), 200, 100);
    expect(p.x).toBeCloseTo(0.75, 2);
    expect(p.y).toBeCloseTo(0.75, 2);
    expect(p.presence).toBe(1);
    p.step(1 / 30, at(150, 25, [{ kind: "down", x: 150, y: 25, button: 0, buttons: 1, delta: 0, alt: false }]), 200, 100);
    expect(p.clicks).toHaveLength(1);
    for (let i = 0; i < 200; i++) p.step(1 / 30, at(150, 25), 200, 100);
    expect(p.clicks).toHaveLength(0);
  });
  test("wanders on its own when the cursor is away, so nothing looks frozen", () => {
    const p = new Pointer(5);
    const seen = new Set<string>();
    for (let i = 0; i < 600; i++) {
      p.step(1 / 30, idle, 200, 100);
      if (i % 60 === 0) seen.add(p.x.toFixed(3));
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(1);
  });
});

describe("Quality", () => {
  test("steps down after two seconds of late frames, never below the floor, never back up", () => {
    const q = new Quality(1, 30, 0.5);
    let t = 0;
    let steps = 0;
    for (let i = 0; i < 400; i++) {
      t += 80; // 12 fps against a 30 fps cap
      if (q.tick(t)) steps++;
    }
    expect(steps).toBeGreaterThan(1);
    expect(q.scale).toBe(0.5);
    for (let i = 0; i < 400; i++) q.tick((t += 33));
    expect(q.scale).toBe(0.5);
  });
  test("a pause (a long gap) is not a late frame", () => {
    const q = new Quality(1, 30);
    q.tick(0.001);
    expect(q.tick(10_000)).toBe(false);
    expect(q.scale).toBe(1);
  });
});

describe("music", () => {
  // The poll runs on window timers; bun's globals have the same functions.
  const g0 = globalThis as { window?: unknown };
  if (typeof g0.window === "undefined") g0.window = globalThis;
  afterEach(() => {
    delete (globalThis as { __lensFakeLevel?: number }).__lensFakeLevel;
  });
  test("the level poll stops by itself once frames stop (the wallpaper paused)", async () => {
    (globalThis as { __lensFakeLevel?: number }).__lensFakeLevel = 0.5;
    const stop = listenToMusic();
    expect(musicPolling()).toBe(true);
    await new Promise((r) => setTimeout(r, 700));
    expect(musicPolling()).toBe(false);
    // The next frame starts it again.
    stepMusic(1 / 30);
    expect(musicPolling()).toBe(true);
    stop();
    expect(musicPolling()).toBe(false);
  });
  test("a jump above the running level is a beat that fades", async () => {
    const g = globalThis as { __lensFakeLevel?: number };
    g.__lensFakeLevel = 0;
    const stop = listenToMusic();
    for (let i = 0; i < 30; i++) stepMusic(1 / 30);
    g.__lensFakeLevel = 0.9;
    await new Promise((r) => setTimeout(r, 120));
    const hit = stepMusic(1 / 30);
    expect(hit.beat).toBeGreaterThan(0.8);
    g.__lensFakeLevel = 0;
    await new Promise((r) => setTimeout(r, 120));
    let m = hit;
    for (let i = 0; i < 20; i++) m = stepMusic(1 / 30);
    expect(m.beat).toBeLessThan(0.1);
    stop();
  });
});

describe("pickers", () => {
  test("every picker turns the cursor input on and leaves the rest alone", () => {
    const prev = { enabled: false, scene: "backdrop", interactive: false, calm: true, file: "a.jpg" };
    expect(wonderSettings(prev, "wonder-rain")).toEqual({ ...prev, enabled: true, scene: "wonder-rain", interactive: true, calm: false });
  });
  test("each interactive wallpaper is a registered scene with a still for its card", () => {
    expect(WONDER_SCENES).toHaveLength(13);
    for (const w of WONDER_SCENES) {
      expect(sceneById(w.id)?.interactive).toBe(true);
      expect(existsSync(join(import.meta.dir, "..", "..", "public", "wallpapers", "interactive", `${w.id}.jpg`))).toBe(true);
    }
  });
});
