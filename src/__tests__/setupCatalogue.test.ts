// The setup names everything Lens offers (docs/SETUP_PATTERN.md), tags every choice, starts
// only Recommended ones ticked, and queues features with a setup of their own.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COVERED_ELSEWHERE, FEATURES, FIND_LATER, GROUPS, LENS_MAP, applyFeatures, describeFeatures, featureIsOn, featuresFor, laterSteps, startingTicks } from "../setup/catalogue";
import { applyChoices, compareVersions, describeChoices, NO_CHOICES } from "../setup/flow";
import { readQueue, shiftQueue, writeQueue } from "../setup/queue";
import { applyLayout } from "../themes/layouts";
import { sampleConfig } from "./fixtures";

const guide = JSON.parse(readFileSync(join(import.meta.dir, "../../guide/features.json"), "utf8")) as { features: { id: string }[] };

describe("the setup names everything Lens offers", () => {
  test("every feature in guide/features.json has a place: a choice, a where-to-find line, or a page that covers it", () => {
    const placed = new Set([...FEATURES.map((f) => f.guide), ...FIND_LATER.map((f) => f.guide), ...Object.keys(COVERED_ELSEWHERE)]);
    const missing = guide.features.map((f) => f.id).filter((id) => !placed.has(id));
    // A new feature in features.json needs a line in src/setup/catalogue.ts.
    expect(missing).toEqual([]);
  });

  test("nothing points at a feature that no longer exists", () => {
    const ids = new Set(guide.features.map((f) => f.id));
    for (const g of [...FEATURES.map((f) => f.guide), ...FIND_LATER.map((f) => f.guide), ...Object.keys(COVERED_ELSEWHERE)]) expect(ids.has(g)).toBe(true);
  });

  test("hidden Desktop Pets are never offered", () => {
    expect(FEATURES.some((f) => /pet/i.test(f.id + f.label + f.guide))).toBe(false);
    expect(FIND_LATER.some((f) => /pet/i.test(f.label + f.guide))).toBe(false);
  });

  test("every choice has a tag group, a where line and a version", () => {
    const tags = new Set(GROUPS.map((g) => g.tag));
    for (const f of FEATURES) {
      expect(tags.has(f.tag)).toBe(true);
      expect(f.where.length).toBeGreaterThan(5);
      expect(f.since).toMatch(/^\d+\.\d+\.\d+$/);
      if (f.tag === "windows") expect(f.windows?.length ?? 0).toBeGreaterThan(10);
      if (f.tag === "own-setup") expect(f.later).toBeDefined();
    }
  });

  test("How Lens works names the Guide, Settings and Help & Feedback", () => {
    for (const id of ["guide", "settings", "help"]) expect(LENS_MAP.some((m) => m.id === id)).toBe(true);
  });
});

describe("Recommended, Optional, Changes Windows, Its own setup", () => {
  const base = sampleConfig();
  const offered = featuresFor("first", "", base, [], compareVersions);

  test("only Recommended ones start ticked, and only on the very first setup", () => {
    const ticks = startingTicks(offered, true);
    for (const f of offered) expect(!!ticks[f.id]).toBe(f.tag === "recommended");
    expect(startingTicks(offered, false)).toEqual({});
  });

  test("nothing that touches the camera, microphone, network or a Windows key is Recommended", () => {
    for (const id of ["gestures", "voice", "ai", "mobile", "magicStart", "windowStyling"] as const) expect(FEATURES.find((f) => f.id === id)?.tag).not.toBe("recommended");
  });

  test("a feature that is already on isn't offered again", () => {
    const on = { ...base, command: { ...base.command, enabled: true } };
    expect(featuresFor("first", "", on, [], compareVersions).some((f) => f.id === "command")).toBe(false);
    expect(featuresFor("first", "", base, ["music"], compareVersions).some((f) => f.id === "music")).toBe(false);
  });

  test("after an update only features added since the last setup are offered", () => {
    expect(featuresFor("update", "0.7.0", base, [], compareVersions)).toEqual([]);
    expect(featuresFor("update", "0.6.0", base, [], compareVersions).length).toBe(FEATURES.filter((f) => !featureIsOn(base, f.id)).length);
  });

  test("Finish writes only the ticked switches", () => {
    const next = applyFeatures(base, { command: true, hotCorners: true });
    expect(next.command?.enabled).toBe(true);
    expect(next.hotCorners?.enabled).toBe(true);
    expect(next.hotCorners?.topLeft).toBe("overview");
    expect(next.magicWaves?.mouse ?? false).toBe(base.magicWaves?.mouse ?? false);
    expect(applyFeatures(base, {})).toBe(base);
    // Unticking is "leave it as it is", never "turn it off".
    expect(applyFeatures(base, { command: false })).toBe(base);
  });

  test("own-setup features turn nothing on; they queue their setup, flows first", () => {
    const next = applyFeatures(base, { gestures: true, voice: true, ai: true });
    expect(next).toBe(base);
    expect(laterSteps({ ai: true, gestures: true, voice: true })).toEqual([
      { kind: "flow", flow: "gestures" },
      { kind: "flow", flow: "voice" },
      { kind: "settings", target: "ai#engine" },
    ]);
    expect(describeFeatures({ gestures: true, ai: true, mobile: true })).toEqual([
      "Camera gestures: its setup opens next",
      "Lens Magic AI: Settings opens there next",
      "Lens Mobile: its setup opens next",
    ]);
    expect(laterSteps({ mobile: true })).toEqual([{ kind: "flow", flow: "mobile" }]);
  });

  test("features ride along with the rest of setup's choices", () => {
    const next = applyChoices(base, { ...NO_CHOICES, features: { selectionBar: true } }, "0.7.0");
    expect((next as { selectionBar?: { enabled?: boolean } }).selectionBar?.enabled).toBe(true);
    expect(
      describeChoices(
        { ...NO_CHOICES, features: { selectionBar: true } },
        (x) => x,
        (x) => x,
      ),
    ).toContain("Selection bar: on");
  });
});

describe("the layout step", () => {
  const base = sampleConfig();
  test("a layout applies as a whole, and single Dock picks still win over it", () => {
    expect(applyChoices(base, { ...NO_CHOICES, layout: "windows" }, "0.7.0").dock.style).toBe(applyLayout(base, "windows").dock.style);
    const both = applyChoices(base, { ...NO_CHOICES, layout: "windows", dockEdge: "left" }, "0.7.0");
    expect(both.dock.position).toBe("left");
    expect(both.topBar.enabled).toBe(false);
    expect(
      describeChoices(
        { ...NO_CHOICES, layout: "mac" },
        (x) => x,
        (x) => x,
      ),
    ).toContain("Layout: Mac-style");
  });
});

describe("the queue of setups after Finish", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  test("steps come off in order and the queue empties", () => {
    const st = mem();
    writeQueue(
      [
        { kind: "flow", flow: "gestures" },
        { kind: "settings", target: "ai#engine" },
      ],
      1000,
      st,
    );
    expect(shiftQueue(1000, st)).toEqual({ kind: "flow", flow: "gestures" });
    expect(shiftQueue(1000, st)).toEqual({ kind: "settings", target: "ai#engine" });
    expect(shiftQueue(1000, st)).toBeNull();
  });
  test("a queue older than an hour, or with junk in it, opens nothing", () => {
    const st = mem();
    writeQueue([{ kind: "flow", flow: "voice" }], 0, st);
    expect(readQueue(2 * 60 * 60 * 1000, st)).toEqual([]);
    st.setItem(
      "lens.setupLater.v1",
      JSON.stringify({
        at: 0,
        steps: [
          { kind: "flow", flow: "rm -rf" },
          { kind: "settings", target: "ai" },
        ],
      }),
    );
    expect(readQueue(10, st)).toEqual([{ kind: "settings", target: "ai" }]);
  });
});
