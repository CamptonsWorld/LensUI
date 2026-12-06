// The feature manifest (guide/features.json) claims every surface, Settings page, Guide anchor,
// core app and lens_* tool; Lens Magic's feature map is current; tours are well formed and the
// tour layer places its card on screen. docs/plans/guide-and-tutorial.md.
import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

mock.module("@tauri-apps/api/core", () => ({ invoke: async () => { throw new Error("no backend"); }, transformCallback: () => 0, convertFileSrc: (p: string) => p }));
mock.module("@tauri-apps/api/event", () => ({ listen: async () => () => {}, emit: async () => {} }));

const ROOT = join(import.meta.dir, "../..");
// @ts-ignore plain JS build tool
const { checkFeatures, featureMap, loadFeatures, surfaceNames, MAP_PATH, anchorSurface } = await import("../../tools/guide/features.mjs");
// @ts-ignore plain JS build tool
const { buildIndex } = await import("../../tools/guide/extract.mjs");
const { tourFromLesson, moveTour, withTourSeen } = await import("../guide/tour");
const { placeCard, clampHole } = await import("../guide/TourLayer");
import { EMPTY_PROGRESS, type Lesson } from "../guide/types";

describe("feature manifest", () => {
  test("claims every surface, Settings page, anchor, core app and tool (run node tools/guide/features.mjs --check)", () => {
    expect(checkFeatures(ROOT)).toEqual([]);
  });

  test("Lens Magic's feature map is current", () => {
    expect(readFileSync(join(ROOT, MAP_PATH), "utf8")).toBe(featureMap(ROOT));
  });

  test("Lens Magic's system prompt carries the feature map", () => {
    const rs = readFileSync(join(ROOT, "src-tauri/src/ai/mod.rs"), "utf8");
    expect(rs).toContain('include_str!("feature_map.md")');
  });

  test("the map stays small enough for a local model", () => {
    expect(featureMap(ROOT).length).toBeLessThan(9000);
  });

  test("reads the surfaces from main.tsx", () => {
    const s = surfaceNames(ROOT);
    for (const n of ["dock", "topbar", "settings", "dashboard", "browser"]) expect(s).toContain(n);
  });

  test("every feature becomes a Guide entry with somewhere to go", () => {
    const idx = buildIndex(ROOT);
    const features = idx.entries.filter((e: { kind: string }) => e.kind === "feature");
    expect(features.length).toBe(loadFeatures(ROOT).features.length);
    for (const f of features) expect(f.target).toBeTruthy();
  });

  test("anchors map to their window", () => {
    expect(anchorSurface("topbar.orb")).toBe("topbar");
    expect(anchorSurface("dashboard.ask")).toBe("dashboard");
    expect(anchorSurface("music.card")).toBe("settings");
  });
});

describe("tours", () => {
  const idx = buildIndex(ROOT);
  const tours: Lesson[] = idx.lessons.filter((l: Lesson) => l.tour);

  test("the Dashboard and Settings tours exist, 3 to 6 steps each, every step with an anchor", () => {
    expect(tours.map((t) => t.id).sort()).toEqual(["dashboard-tour", "settings-tour"]);
    for (const t of tours) {
      expect(t.steps.length).toBeGreaterThanOrEqual(3);
      expect(t.steps.length).toBeLessThanOrEqual(6);
      for (const s of t.steps) {
        expect(s.anchor).toBeTruthy();
        expect(s.text.length).toBeLessThan(200);
      }
    }
  });

  test("a tour starts at step 1, ends past either end, and is remembered once", () => {
    const t = tourFromLesson(tours[0])!;
    expect(t.index).toBe(0);
    expect(t.surface).toBe(tours[0].tour);
    expect(moveTour(t, 1).index).toBe(1);
    expect(moveTour(t, t.steps.length).index).toBe(-1);
    expect(moveTour(t, -1).index).toBe(-1);
    const p = withTourSeen({ ...EMPTY_PROGRESS }, t.id);
    expect(p.completed).toEqual([t.id]);
    expect(p.dismissedTips).toEqual([`hint:${t.id}`]);
    expect(withTourSeen(p, t.id).completed).toEqual([t.id]);
  });

  test("the lit area stays inside the window", () => {
    expect(clampHole({ top: -8, left: -8, width: 340, height: 60 }, 1100, 720)).toEqual({ top: 2, left: 2, width: 330, height: 50 });
  });

  test("a plain lesson isn't a tour", () => {
    expect(tourFromLesson(idx.lessons.find((l: Lesson) => !l.tour)!)).toBeNull();
  });

  test("the card sits under, above or beside the lit area and always on screen", () => {
    const vw = 1440, vh = 900, h = 150;
    const under = placeCard({ top: 100, left: 200, width: 300, height: 60 }, vw, vh, h);
    expect(under.top).toBe(174);
    const above = placeCard({ top: 700, left: 200, width: 300, height: 150 }, vw, vh, h);
    expect(above.top + h).toBeLessThanOrEqual(700);
    const beside = placeCard({ top: 20, left: 20, width: 240, height: 860 }, vw, vh, h);
    expect(beside.left).toBeGreaterThanOrEqual(260);
    const centred = placeCard(null, vw, vh, h);
    expect(centred.left).toBe((vw - 320) / 2);
    for (const c of [under, above, beside, centred]) {
      expect(c.left).toBeGreaterThanOrEqual(12);
      expect(c.left + 320).toBeLessThanOrEqual(vw - 12);
      expect(c.top).toBeGreaterThanOrEqual(12);
    }
  });
});
