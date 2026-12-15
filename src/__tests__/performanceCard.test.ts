import { describe, expect, test } from "bun:test";
import { PERF_TIERS, TIER_LINE, tierSummary } from "../components/PerformanceCard";

const info = { setting: "auto", tier: "balanced", autoPick: "balanced", ramGb: 15.9, threads: 16, softwareGpu: false };

describe("Settings › Performance", () => {
  test("offers Auto and the three tiers, Auto first", () => {
    expect(PERF_TIERS.map((t) => t.id)).toEqual(["auto", "light", "balanced", "full"]);
  });

  test("every tier says what it changes", () => {
    for (const t of ["light", "balanced", "full"]) expect(TIER_LINE[t]).toBeTruthy();
  });

  test("Auto names what it picks and why", () => {
    expect(tierSummary("auto", info)).toBe("Auto picks Balanced for this PC (15.9 GB of memory, 16 processor threads).");
  });

  test("a choice not in use yet asks for a restart", () => {
    expect(tierSummary("light", info)).toContain("In use now: Balanced.");
    expect(tierSummary("light", info)).toContain("Restart Lens to use your choice.");
    expect(tierSummary("balanced", info)).not.toContain("Restart");
  });

  test("a PC with no graphics driver says so (Auto picks Light there)", () => {
    const vm = { ...info, tier: "light", autoPick: "light", softwareGpu: true };
    expect(tierSummary("auto", vm)).toBe("Auto picks Light for this PC (15.9 GB of memory, 16 processor threads, no graphics driver).");
  });

  test("nothing is said before the PC facts arrive", () => {
    expect(tierSummary("auto", null)).toBe("");
  });
});

import { showsOnDemand } from "../components/PerformanceCard";
describe("on-demand windows switch", () => {
  test("hidden when Light is chosen or Auto picks Light, shown otherwise", () => {
    const info = (autoPick: string) => ({ tier: autoPick, autoPick } as never);
    expect(showsOnDemand("light", null)).toBe(false);
    expect(showsOnDemand("auto", info("light"))).toBe(false);
    expect(showsOnDemand("auto", info("balanced"))).toBe(true);
    expect(showsOnDemand("full", null)).toBe(true);
  });
});
