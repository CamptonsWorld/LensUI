// Zen scenes (docs/plans/zen-creator.md, docs/ZEN_SCENE_FORMAT.md): the format never trusts input,
// the same seed builds the same world, and every built-in scene is valid and within budget.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_SCENE, LIMITS, MAX_SCENE_BYTES, SCENE_FORMAT, decodeScene, encodeScene, normaliseScene } from "../studio/zen/engine/spec";
import { cameraAt, planScene, rng, sunDirection } from "../studio/zen/engine/generate";
import { ZEN_PRESETS, zenPresetById } from "../studio/zen/engine/presets";
import { shuffle, timeOf, withIslandCount, withTime, withTreeAmount } from "../studio/zen/engine/edit";
import { resolveZen, zenScene, ZEN_SCENE_ID } from "../studio/zen/scene";
import { zenLiveSettings } from "../studio/zen/apply";
import { sceneById } from "../playground/registry";

describe("format", () => {
  test("anything becomes a valid scene", () => {
    for (const raw of [null, 3, "x", [], {}, { islands: "no" }, { sky: { top: "red" } }]) {
      const s = normaliseScene(raw);
      expect(s.format).toBe(SCENE_FORMAT);
      expect(s.islands.length).toBeGreaterThanOrEqual(0);
      expect(s.sky.top).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  test("numbers are clamped, colours checked, lists capped, unknown fields dropped", () => {
    const s = normaliseScene({
      seed: -5,
      fog: 9,
      sky: { top: "#ABCDEF", horizon: "url(x)" },
      camera: { distance: 1e9, fov: Number.NaN },
      islands: Array.from({ length: 40 }, () => ({ radius: 99, trees: { count: 999, style: "oak" }, rocks: 999 })),
      particles: { kind: "fireworks", count: 999 },
      evil: "<script>",
    } as unknown);
    expect(s.seed).toBe(0);
    expect(s.fog).toBe(1);
    expect(s.sky.top).toBe("#abcdef");
    expect(s.sky.horizon).toBe(DEFAULT_SCENE.sky.horizon);
    expect(s.camera.distance).toBe(120);
    expect(s.camera.fov).toBe(DEFAULT_SCENE.camera.fov);
    expect(s.islands.length).toBe(LIMITS.islands);
    expect(s.islands[0].radius).toBe(20);
    expect(s.islands[0].trees.count).toBe(LIMITS.trees);
    expect(s.islands[0].trees.style).toBe("pine");
    expect(s.islands[0].rocks).toBe(LIMITS.rocks);
    expect(s.particles.kind).toBe("none");
    expect(s.particles.count).toBe(0);
    expect("evil" in s).toBe(false);
  });

  test("names are plain words", () => {
    expect(normaliseScene({ name: "<b>Isle</b>\u0007" }).name).toBe("bIsle/b");
    expect(normaliseScene({ name: "x".repeat(200) }).name.length).toBe(LIMITS.nameLength);
  });

  test("encode and decode round-trip; code fences and a wrapper are accepted", () => {
    const s = ZEN_PRESETS[1].scene;
    expect(decodeScene(encodeScene(s))).toEqual(s);
    expect(decodeScene("```json\n" + JSON.stringify(s) + "\n```")).toEqual(s);
    expect(decodeScene(JSON.stringify({ scene: s }))).toEqual(s);
  });

  test("not a scene, a different format or too big is refused", () => {
    expect(decodeScene("hello")).toBeNull();
    expect(decodeScene("{}")).toBeNull();
    expect(decodeScene(JSON.stringify({ ...DEFAULT_SCENE, format: "lens-scene/9" }))).toBeNull();
    expect(decodeScene(JSON.stringify({ ...DEFAULT_SCENE, name: "x".repeat(MAX_SCENE_BYTES) }))).toBeNull();
  });
});

describe("generator", () => {
  test("rng is deterministic and in range", () => {
    const a = rng(42);
    const b = rng(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  test("same scene, same world; another seed, another world", () => {
    const s = ZEN_PRESETS[0].scene;
    const p1 = planScene(s);
    const p2 = planScene(s);
    expect(Array.from(p1.islands[0].positions)).toEqual(Array.from(p2.islands[0].positions));
    const p3 = planScene({ ...s, seed: s.seed + 1 });
    expect(Array.from(p3.islands[0].positions)).not.toEqual(Array.from(p1.islands[0].positions));
  });

  test("islands are finite triangles with a colour per vertex", () => {
    for (const p of ZEN_PRESETS) {
      const plan = planScene(p.scene);
      for (const isl of plan.islands) {
        expect(isl.positions.length % 9).toBe(0);
        expect(isl.colors.length).toBe(isl.positions.length);
        expect(isl.positions.every(Number.isFinite)).toBe(true);
        expect(isl.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
      }
    }
  });

  test("trees stand on their island and keep clear of the pond", () => {
    const s = zenPresetById("floating-isles")!.scene;
    const plan = planScene(s);
    const main = plan.islands[0];
    expect(main.trees.items.length).toBeGreaterThan(4);
    for (const t of main.trees.items) {
      expect(Math.hypot(t.x, t.z)).toBeLessThan(s.islands[0].radius * 1.2);
      if (main.pond) expect(Math.hypot(t.x - main.pond.x, t.z - main.pond.z)).toBeGreaterThan(main.pond.radius);
    }
  });

  test("clouds near the camera's circle are moved off it", () => {
    for (const p of ZEN_PRESETS) {
      for (const c of planScene(p.scene).clouds.clusters) expect(Math.abs(c.dist - p.scene.camera.distance)).toBeGreaterThanOrEqual(8.9);
    }
  });

  test("the sun points up at noon and the camera orbits at its distance", () => {
    const d = sunDirection(90, 0);
    expect(d[1]).toBeCloseTo(1, 5);
    const s = { ...DEFAULT_SCENE, camera: { ...DEFAULT_SCENE.camera, sway: 0 } };
    const [x, , z] = cameraAt(s, [0, 0, 0], 10);
    expect(Math.hypot(x, z)).toBeCloseTo(s.camera.distance, 5);
  });

  test("every built-in scene stays within budget (triangles, instances)", () => {
    for (const p of ZEN_PRESETS) {
      const plan = planScene(p.scene);
      expect(plan.triangles).toBeLessThan(6000);
      expect(plan.clouds.puffs.length).toBeLessThanOrEqual(LIMITS.clouds * 6);
      expect(plan.particles.positions.length / 3).toBeLessThanOrEqual(LIMITS.particles);
    }
    // The biggest possible scene is still bounded.
    const worst = normaliseScene({ islands: Array.from({ length: 99 }, () => ({ trees: { count: 99 }, rocks: 99 })), clouds: { count: 99 }, particles: { kind: "snow", count: 999 } });
    expect(planScene(worst).triangles).toBeLessThan(LIMITS.islands * 1000);
  });
});

describe("presets and edits", () => {
  test("six built-in scenes with unique ids, each already normalised", () => {
    expect(ZEN_PRESETS.length).toBe(6);
    expect(new Set(ZEN_PRESETS.map((p) => p.id)).size).toBe(6);
    for (const p of ZEN_PRESETS) expect(normaliseScene(p.scene)).toEqual(p.scene);
  });

  test("time of day round-trips through the segmented control", () => {
    for (const t of ["dawn", "day", "dusk", "night"] as const) expect(timeOf(withTime(DEFAULT_SCENE, t))).toBe(t);
  });

  test("island count, tree amount and shuffle", () => {
    const s = zenPresetById("night-isle")!.scene;
    expect(withIslandCount(s, 4).islands.length).toBe(4);
    expect(withIslandCount(s, 99).islands.length).toBe(LIMITS.islands);
    expect(withIslandCount(withIslandCount(s, 4), 1).islands[0]).toEqual(s.islands[0]);
    expect(withTreeAmount(s, s, 0).islands[0].trees.count).toBe(0);
    expect(withTreeAmount(s, s, 2).islands[0].trees.count).toBe(Math.min(LIMITS.trees, s.islands[0].trees.count * 2));
    const sh = shuffle(s, 123);
    expect(sh.seed).toBe(123);
    expect(sh.sky).toEqual(s.sky);
  });
});

describe("wallpaper", () => {
  test("registered as a calm, non-interactive scene capped at 30 fps", () => {
    expect(sceneById(ZEN_SCENE_ID)).toBe(zenScene);
    expect(zenScene.interactive).toBe(false);
    expect(zenScene.maxFps).toBe(30);
  });

  test("options resolve to a preset, a custom scene, or the default when broken", () => {
    expect(resolveZen({ preset: "lagoon" }).name).toBe("Lagoon");
    const custom = { ...DEFAULT_SCENE, name: "Mine" };
    expect(resolveZen({ preset: "custom", code: encodeScene(custom) }).name).toBe("Mine");
    expect(resolveZen({ preset: "custom", code: "nonsense" }).name).toBe("Floating isles");
    expect(resolveZen({ preset: "nope" }).name).toBe("Floating isles");
  });

  test("Set as live wallpaper keeps other scenes' options and fits the 32 KB settings cap", () => {
    const prev = { enabled: false, scene: "backdrop", sceneOptions: { backdrop: { preset: "lens-nebula" } } } as never;
    const next = zenLiveSettings(prev, ZEN_PRESETS[0].scene);
    expect(next.scene).toBe(ZEN_SCENE_ID);
    expect(next.enabled).toBe(true);
    expect((next.sceneOptions as Record<string, unknown>).backdrop).toEqual({ preset: "lens-nebula" });
    expect(JSON.stringify(next.sceneOptions).length).toBeLessThan(32 * 1024);
  });
});

describe("docs", () => {
  test("the format doc names every field the normaliser keeps", () => {
    const doc = readFileSync(join(import.meta.dir, "../../docs/ZEN_SCENE_FORMAT.md"), "utf8");
    const keys = new Set<string>();
    const walk = (o: unknown) => {
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o)) {
        if (!/^\d+$/.test(k)) keys.add(k);
        walk(v);
      }
    };
    walk(DEFAULT_SCENE);
    for (const k of keys) expect(doc).toContain(`\`${k}\``);
    expect(doc).toContain(SCENE_FORMAT);
  });
});
